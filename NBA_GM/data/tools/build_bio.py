# -*- coding: utf-8 -*-
"""선수 신체·생년월일 원자료 → data/source/bio_2026-12-19.json (2026-12-19)

입력:
  data/source/seed_bbr_2026-12-05.json      로스터 530명 born·ht·wt (Basketball-Reference)
  web/realdata.js                           FA 82명 이름(현재 빌드 결과)
  <anthro_csv>  NBA 공식 드래프트 컴바인 신체 측정 2001~2026 (stats.nba.com draftcombineplayeranthro, github.com/sdhutchins/nba-draft-combine-anthro data/anthro_data.csv, 2026-09-11 갱신)
  <bbr_csv>     Basketball-Reference 선수 명부 'Player Career Info.csv' (github.com/sumitrodatta/bball-reference-datasets, 2026-12-01 갱신) — FA 생년월일·키·몸무게
  data/source/ext/ws_reported_2026-12-19.json  컴바인에 없는 주요 선수 65명 윙스팬(다른 실측·보도치, 출처 URL)
  data/source/ext/d27_bio_2026-12-19.json      2027 드래프트 후보 60명 생년월일·학교 등록 키(RealGM 등)·공개 실측 윙스팬
실행: python3 data/tools/build_bio.py <anthro_csv> <bbr_csv>
윙스팬 우선순위: 컴바인 실측(ws_src='cmb') > 다른 실측('meas') > 보도치('rep') > 없음(게임이 키·포지션 실측 분포로 추정, 'est').
"""
import csv, json, os, re, sys, unicodedata, datetime
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(D))
def norm(s):
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"[.'\-]", '', s); s = re.sub(r'\b(jr|sr|ii|iii|iv|v)\b', '', s); return ' '.join(s.split())
def ftin(s):
    m = re.match(r"(\d+)' ?([\d.]+)''", (s or '').strip())
    return round((int(m.group(1)) * 12 + float(m.group(2))) * 2.54, 1) if m else None
ALIAS = {'bam adebayo': 'edrice adebayo', 'alex sarr': 'alexandre sarr', 'bones hyland': 'nahshon hyland'}
A = {}
for r in csv.DictReader(open(sys.argv[1], encoding='utf-8')):
    ws = ftin(r['WINGSPAN_FT_IN'])
    if not ws: continue
    A.setdefault(norm(r['FIRST_NAME'] + ' ' + r['LAST_NAME']), []).append({'y': int(r['SEASON_YEAR']), 'ws': ws, 'hb': ftin(r['HEIGHT_WO_SHOES_FT_IN']), 'reach': ftin(r['STANDING_REACH_FT_IN'])})
def cmb(name, dy=None, by=None):
    k = ALIAS.get(norm(name), norm(name)); L = [x for x in A.get(k, []) if by is None or 17 <= x['y'] - by <= 25]   # 같은 이름 다른 선수 거르기: 측정 나이 17~25세
    if dy: L = [x for x in L if dy - 3 <= x['y'] <= dy] or L
    return max(L, key=lambda x: x['y']) if L else None   # 여러 해 참가: 가장 늦은 측정
B = {}
for r in csv.DictReader(open(sys.argv[2], encoding='utf-8')):
    if r['to'] and int(r['to']) >= 2024: B.setdefault(norm(r['player']), []).append(r)
REP = {x['name']: x for x in json.load(open(os.path.join(D, '../source/ext/ws_reported_2026-12-19.json'), encoding='utf-8'))}
S = json.load(open(os.path.join(D, '../source/seed_bbr_2026-12-05.json'), encoding='utf-8'))
src = open(os.path.join(ROOT, 'web/realdata.js'), encoding='utf-8').read(); RD = json.loads(src[src.index('{'):src.rindex('};') + 1])
def wsrec(name, dy, bd):
    c = cmb(name, dy, int(bd[:4]))
    if c: return {'ws': c['ws'], 'wsS': 'cmb', 'wsY': c['y'], 'hb': c['hb'], 'reach': c['reach']}
    r = REP.get(name)
    if r and r.get('ws_cm') and r.get('quality') in ('measured', 'reported'):
        return {'ws': r['ws_cm'], 'wsS': 'meas' if r['quality'] == 'measured' else 'rep', 'wsE': r.get('event'), 'wsU': r.get('src')}
    return {}
out = {'meta': {'built': '2026-12-19', 'by': 'data/tools/build_bio.py'}, 'roster': {}, 'fa': {}, 'd27': {}}
for t in S['teams']:
    for p in t['players']:
        b = datetime.datetime.strptime(p['born'], '%B %d, %Y').date().isoformat()
        out['roster'][p['name']] = {'bd': b, 'ht': p['ht'], 'wt': p['wt'], **wsrec(p['name'], (p.get('draft') or {}).get('year'), b)}
for p in RD['fa']:
    c = B.get(norm(p['n']), [])
    if len(c) != 1: print('FA 명부 불일치', p['n'], len(c)); continue
    c = c[0]; out['fa'][p['n']] = {'bd': c['birth_date'], 'ht': round(int(c['ht_in_in']) * 2.54) if c['ht_in_in'] not in ('', 'NA') else None,
                                   'wt': round(int(c['wt']) * .4536) if c['wt'] not in ('', 'NA') else None, 'bbr': c['player_id'], **wsrec(p['n'], None, c['birth_date'])}
for x in json.load(open(os.path.join(D, '../source/ext/d27_bio_2026-12-19.json'), encoding='utf-8')):
    r = {'bd': x.get('born'), 'ht': x.get('ht_cm')}
    if x.get('ws_cm'): r.update({'ws': x['ws_cm'], 'wsS': 'cmb' if 'Combine' in (x.get('ws_event') or '') else 'meas', 'wsE': x.get('ws_event'), 'wsU': x.get('ws_src')})
    m = re.search(r'bare height (\d)-([\d.]+)', x.get('ws_event') or '')   # 2026 컴바인 맨발 키(학교로 돌아온 선수)
    if m: r['bf'] = round((int(m.group(1)) * 12 + float(m.group(2))) * 2.54, 1)
    out['d27'][x['name']] = r
from collections import Counter
for k in ('roster', 'fa', 'd27'): print(k, len(out[k]), Counter(v.get('wsS', 'none') for v in out[k].values()))
json.dump(out, open(os.path.join(D, '../source/bio_2026-12-19.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
