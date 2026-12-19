# -*- coding: utf-8 -*-
"""실제 선수 시즌별 정규시즌 기록·수상 → web/realhist.js (2026-12-19, 화면 표시 전용 — 능력치·결과에 쓰지 않는다)
입력: github.com/sumitrodatta/bball-reference-datasets Data/ (Basketball-Reference 기반, 2026-12-01 갱신)
  Player Per Game.csv · Advanced.csv(TS%) · All-Star Selections.csv · End of Season Teams.csv(All-NBA·All-Defense·All-Rookie) · Player Award Shares.csv(MVP·ROY·DPOY·6MOY·MIP·클러치, winner)
  우승·파이널 MVP: 아래 CHAMPS 표(2004~2025, 공개 기록). 시즌 수상(MVP·All-NBA 등)은 원자료가 2024-25까지라 2025-26 수상·2026 파이널은 비어 있다(올스타 2026·득점왕 2026은 있음). 득점왕: 시즌 출전 자격(2024~ 65경기, 그 전 70경기 또는 1400점, 단축 시즌은 비례) 안의 경기당 득점 1위.
  플레이오프 시즌 기록: 이 자료에 없어 넣지 못했다.
실행: python3 data/tools/build_realhist.py <Data 폴더>"""
import csv, json, os, sys, collections
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(D)); S = sys.argv[1].rstrip('/') + '/'
CHAMPS = {2004: ('DET', 'billuch01'), 2005: ('SAS', 'duncati01'), 2006: ('MIA', 'wadedw01'), 2007: ('SAS', 'parketo01'), 2008: ('BOS', 'piercpa01'), 2009: ('LAL', 'bryanko01'),
          2010: ('LAL', 'bryanko01'), 2011: ('DAL', 'nowitdi01'), 2012: ('MIA', 'jamesle01'), 2013: ('MIA', 'jamesle01'), 2014: ('SAS', 'leonaka01'), 2015: ('GSW', 'iguodan01'),
          2016: ('CLE', 'jamesle01'), 2017: ('GSW', 'duranke01'), 2018: ('GSW', 'duranke01'), 2019: ('TOR', 'leonaka01'), 2020: ('LAL', 'jamesle01'), 2021: ('MIL', 'antetgi01'),
          2022: ('GSW', 'curryst01'), 2023: ('DEN', 'jokicni01'), 2024: ('BOS', 'brownja02'), 2025: ('OKC', 'gilgesh01')}
src = open(os.path.join(ROOT, 'web/realdata.js'), encoding='utf-8').read(); RD = json.loads(src[src.index('{'):src.rindex('};') + 1])
WANT = {p['bbr'] for t in RD['teams'].values() for p in t['players'] if p.get('bbr')} | {p['bbr'] for p in RD['fa'] if p.get('bbr')}
f = lambda x: float(x) if x not in ('', 'NA', None) else None
PG = collections.defaultdict(list)
for r in csv.DictReader(open(S + 'Player Per Game.csv', encoding='utf-8')):
    if r['lg'] == 'NBA': PG[(r['player_id'], int(r['season']))].append(r)
TS = {}
for r in csv.DictReader(open(S + 'Advanced.csv', encoding='utf-8')):
    if r['lg'] == 'NBA':
        k = (r['player_id'], int(r['season']))
        if k not in TS or r['team'].endswith('TM'): TS[k] = f(r['ts_percent'])
# 득점왕
maxg = collections.defaultdict(int); bys = collections.defaultdict(list)
for (pid, y), rows in PG.items():
    r = next((x for x in rows if x['team'].endswith('TM')), rows[0]); g = f(r['g']) or 0; bys[y].append((pid, g, f(r['pts_per_game']) or 0)); maxg[y] = max(maxg[y], g)
SCOR = {}
for y, L in bys.items():
    if y >= 2027: continue   # 2026-27은 진행 중
    k = maxg[y] / 82; q = [x for x in L if (x[1] >= 65 * k if y >= 2024 else (x[1] >= 70 * k or x[1] * x[2] >= 1400 * k))]
    if q: SCOR[y] = max(q, key=lambda x: x[2])[0]
out = {}
for pid in WANT:
    seas = sorted(y for (p, y) in PG if p == pid)
    if not seas: continue
    rows = []
    for y in seas:
        L = PG[(pid, y)]; tot = next((x for x in L if x['team'].endswith('TM')), None); r = tot or L[0]; tms = [x['team'] for x in L if not x['team'].endswith('TM')]
        v = lambda k, d=1: (round(f(r[k]), d) if f(r[k]) is not None else None)
        rows.append([y, '/'.join(tms) or r['team'], int(f(r['g']) or 0), int(f(r['gs']) or 0), v('mp_per_game'), v('pts_per_game'), v('trb_per_game'), v('ast_per_game'), v('stl_per_game'), v('blk_per_game'),
                     v('fg_percent', 3), v('x3p_percent', 3), v('ft_percent', 3), round(TS[(pid, y)], 3) if TS.get((pid, y)) is not None else None])
    out[pid] = {'s': rows, 'a': collections.defaultdict(list)}
for r in csv.DictReader(open(S + 'All-Star Selections.csv', encoding='utf-8')):
    if r['player_id'] in out and r['lg'] == 'NBA': out[r['player_id']]['a']['as'].append(int(r['season']))
for r in csv.DictReader(open(S + 'End of Season Teams.csv', encoding='utf-8')):
    if r['player_id'] in out and r['lg'] == 'NBA':
        k = {'All-NBA': 'nba', 'All-Defense': 'def', 'All-Rookie': 'rook'}.get(r['type'])
        if k: out[r['player_id']]['a'][k].append([int(r['season']), r['number_tm']])
AW = {'nba mvp': 'mvp', 'nba roy': 'roy', 'nba dpoy': 'dpoy', 'nba smoy': 'smoy', 'nba mip': 'mip', 'nba clutch_poy': 'clutch'}
for r in csv.DictReader(open(S + 'Player Award Shares.csv', encoding='utf-8')):
    if r['player_id'] in out and r['winner'] == 'TRUE' and r['award'] in AW: out[r['player_id']]['a'][AW[r['award']]].append(int(r['season']))
for y, (tm, fm) in CHAMPS.items():
    if fm in out: out[fm]['a']['fmvp'].append(y)
    for pid, o in out.items():
        L = PG.get((pid, y)); tms = [x['team'] for x in (L or []) if not x['team'].endswith('TM')]
        if tms and tms[-1] == tm: o['a']['ring'].append(y)   # 그 시즌 마지막 소속이 우승팀
for y, pid in SCOR.items():
    if pid in out: out[pid]['a']['scor'].append(y)
for o in out.values():
    o['a'] = {k: sorted(v) for k, v in o['a'].items() if v}
    if not o['a']: del o['a']
js = '// 자동 생성: data/tools/build_realhist.py — 실제 선수 시즌별 정규시즌 기록·수상(Basketball-Reference 기반 sumitrodatta/bball-reference-datasets 2026-12-01). 화면 표시 전용\nconst REALHIST = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\nif (typeof module !== \'undefined\') module.exports = REALHIST;\n'
open(os.path.join(ROOT, 'web/realhist.js'), 'w', encoding='utf-8').write(js)
print('players', len(out), 'of', len(WANT), 'seasons', sum(len(o['s']) for o in out.values()), 'bytes', len(js))
for pid in ('jamesle01', 'curryst01', 'jokicni01', 'gilgesh01'):
    o = out.get(pid); print(pid, len(o['s']) if o else None, o and o.get('a'))
