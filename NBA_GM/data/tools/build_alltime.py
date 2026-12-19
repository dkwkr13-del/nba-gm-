# -*- coding: utf-8 -*-
"""실제 역대 통산 기록·한 시즌 최고 기록·GOAT 점수 재료 → web/alltime.js (2026-12-19)
입력: github.com/sumitrodatta/bball-reference-datasets Data/ (Basketball-Reference 기반, 2026-12 갱신)
  Player Totals.csv(정규시즌 합계, BAA·NBA·ABA) · Advanced.csv(WS·VORP) · Player Career Info.csv(이름·명예의 전당)
  All-Star Selections.csv · End of Season Teams.csv(올-NBA·올-디펜시브) · Player Award Shares.csv(MVP 득표 점유율·수상)
  우승 구단: 아래 CHAMP(NBA 1947~2025, ABA 1968~1976) · 파이널 MVP: FMVP(1969~2025) — 공개 기록.
  기간: 2025-26 시즌까지(2026-27은 게임에서 이어 간다). 원자료 수상은 2024-25까지라 2025-26 수상(MVP 득표·올-NBA·올-디펜시브·개인상)과 2026 우승(뉴욕)·파이널 MVP(브런슨)는 NBA 공식 발표로 손으로 넣었다.
  플레이오프 기록: 원자료에 없어 넣지 못했다.
  기록 집계(공식): NBA(BAA 포함)만. ABA는 따로 둔다(GOAT 점수에는 넣는다).
  통계 집계 시작: 리바운드 1951 · 출전 시간 1952 · 스틸·블록 1974 · 턴오버 1978 · 3점 1980 — 그 전 시즌은 그 항목이 없다(B-Ref와 같다).
실행: python3 data/tools/build_alltime.py <Data 폴더>"""
import csv, json, os, sys, collections
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(D)); S = sys.argv[1].rstrip('/') + '/'
LAST = 2026
CHAMP = {1947: 'PHW', 1948: 'BLB', 1949: 'MNL', 1950: 'MNL', 1951: 'ROC', 1952: 'MNL', 1953: 'MNL', 1954: 'MNL', 1955: 'SYR', 1956: 'PHW', 1957: 'BOS', 1958: 'STL',
         **{y: 'BOS' for y in range(1959, 1967)}, 1967: 'PHI', 1968: 'BOS', 1969: 'BOS', 1970: 'NYK', 1971: 'MIL', 1972: 'LAL', 1973: 'NYK', 1974: 'BOS', 1975: 'GSW', 1976: 'BOS',
         1977: 'POR', 1978: 'WSB', 1979: 'SEA', 1980: 'LAL', 1981: 'BOS', 1982: 'LAL', 1983: 'PHI', 1984: 'BOS', 1985: 'LAL', 1986: 'BOS', 1987: 'LAL', 1988: 'LAL', 1989: 'DET', 1990: 'DET',
         1991: 'CHI', 1992: 'CHI', 1993: 'CHI', 1994: 'HOU', 1995: 'HOU', 1996: 'CHI', 1997: 'CHI', 1998: 'CHI', 1999: 'SAS', 2000: 'LAL', 2001: 'LAL', 2002: 'LAL', 2003: 'SAS', 2004: 'DET',
         2005: 'SAS', 2006: 'MIA', 2007: 'SAS', 2008: 'BOS', 2009: 'LAL', 2010: 'LAL', 2011: 'DAL', 2012: 'MIA', 2013: 'MIA', 2014: 'SAS', 2015: 'GSW', 2016: 'CLE', 2017: 'GSW', 2018: 'GSW',
         2019: 'TOR', 2020: 'LAL', 2021: 'MIL', 2022: 'GSW', 2023: 'DEN', 2024: 'BOS', 2025: 'OKC', 2026: 'NYK'}
ACHAMP = {1968: 'PTP', 1969: 'OAK', 1970: 'INA', 1971: 'UTS', 1972: 'INA', 1973: 'INA', 1974: 'NYA', 1975: 'KEN', 1976: 'NYA'}
FMVP = {1969: 'westje01', 1970: 'reedwi01', 1971: 'abdulka01', 1972: 'chambwi01', 1973: 'reedwi01', 1974: 'havlijo01', 1975: 'barryri01', 1976: 'whitejo01', 1977: 'waltobi01', 1978: 'unselwe01',
        1979: 'johnsde01', 1980: 'johnsma02', 1981: 'maxwece01', 1982: 'johnsma02', 1983: 'malonmo01', 1984: 'birdla01', 1985: 'abdulka01', 1986: 'birdla01', 1987: 'johnsma02', 1988: 'worthja01',
        1989: 'dumarjo01', 1990: 'thomais01', 1991: 'jordami01', 1992: 'jordami01', 1993: 'jordami01', 1994: 'olajuha01', 1995: 'olajuha01', 1996: 'jordami01', 1997: 'jordami01', 1998: 'jordami01',
        1999: 'duncati01', 2000: 'onealsh01', 2001: 'onealsh01', 2002: 'onealsh01', 2003: 'duncati01', 2004: 'billuch01', 2005: 'duncati01', 2006: 'wadedw01', 2007: 'parketo01', 2008: 'piercpa01',
        2009: 'bryanko01', 2010: 'bryanko01', 2011: 'nowitdi01', 2012: 'jamesle01', 2013: 'jamesle01', 2014: 'leonaka01', 2015: 'iguodan01', 2016: 'jamesle01', 2017: 'duranke01', 2018: 'duranke01',
        2019: 'leonaka01', 2020: 'jamesle01', 2021: 'antetgi01', 2022: 'curryst01', 2023: 'jokicni01', 2024: 'brownja02', 2025: 'gilgesh01', 2026: 'brunsja01'}
f = lambda x: float(x) if x not in ('', 'NA', None) else None
NUM = ['g', 'mp', 'pts', 'trb', 'ast', 'stl', 'blk', 'tov', 'x3p', 'fg', 'fga', 'ft', 'fta', 'x3pa', 'gs']
LG = lambda lg: 'A' if lg == 'ABA' else 'N'
# 시즌 줄: (선수, 시즌, 리그) → 합계 줄(여러 팀이면 nTM 줄), 마지막 소속
rows = collections.defaultdict(list)
for r in csv.DictReader(open(S + 'Player Totals.csv', encoding='utf-8')):
    y = int(r['season'])
    if y <= LAST: rows[(r['player_id'], y, LG(r['lg']))].append(r)
adv = {}
for r in csv.DictReader(open(S + 'Advanced.csv', encoding='utf-8')):
    y = int(r['season'])
    if y > LAST: continue
    k = (r['player_id'], y, LG(r['lg']))
    if k not in adv or r['team'].endswith('TM'): adv[k] = r
SEA = {}   # (pid, y, lg) → dict
for k, L in rows.items():
    tot = next((x for x in L if x['team'].endswith('TM') or x['team'] == 'TOT'), None); r = tot or L[0]
    tms = [x['team'] for x in L if not (x['team'].endswith('TM') or x['team'] == 'TOT')]
    d = {n: f(r[n]) for n in NUM}; a = adv.get(k); d['ws'] = f(a['ws']) if a else None; d['vorp'] = f(a['vorp']) if a else None; d['bpm'] = f(a['bpm']) if a else None
    d['tm'] = tms[-1] if tms else r['team']; d['tms'] = tms or [r['team']]; d['name'] = r['player']; SEA[k] = d
CI = {r['player_id']: r for r in csv.DictReader(open(S + 'Player Career Info.csv', encoding='utf-8'))}
P = collections.defaultdict(lambda: {'N': [0] * len(NUM), 'A': [0] * len(NUM), 'ws': 0.0, 'wsA': 0.0, 'vorp': 0.0, 'seas': [], 'x': collections.Counter(), 'ms': 0.0, 'rw': 0.0, 'yrs': set()})
for (pid, y, lg), d in SEA.items():
    o = P[pid]; arr = o[lg]
    for i, n in enumerate(NUM): arr[i] += d[n] or 0
    if d['ws'] is not None:
        o['ws'] += d['ws']
        if lg == 'A': o['wsA'] += d['ws']
    if d['vorp'] is not None: o['vorp'] += d['vorp']
    o['seas'].append((y, lg, d['ws'] or 0, d['g'] or 0, d['bpm'])); o['yrs'].add(y); o['name'] = d['name']
# 우승: 그 시즌 마지막 소속이 우승팀. 반지 무게 = 그 시즌 WS / (그 팀 최고 WS의 70%)(주역·2옵션 1, 벤치는 작게)
for champ, lg in ((CHAMP, 'N'), (ACHAMP, 'A')):
    for y, tm in champ.items():
        team = [(pid, d) for (pid, yy, l), d in SEA.items() if yy == y and l == lg and d['tm'] == tm]
        top = max((d['ws'] or 0) for _, d in team) or 1
        for pid, d in team:
            P[pid]['x']['ring' if lg == 'N' else 'aring'] += 1; P[pid]['rw'] += (1 if lg == 'N' else .6) * max(0, min(1, (d['ws'] or 0) / (.7 * top)))
for y, pid in FMVP.items(): P[pid]['x']['fmvp'] += 1
for r in csv.DictReader(open(S + 'All-Star Selections.csv', encoding='utf-8')):
    if int(r['season']) <= LAST: P[r['player_id']]['x']['as' if r['lg'] == 'NBA' else 'aas'] += 1
for r in csv.DictReader(open(S + 'End of Season Teams.csv', encoding='utf-8')):
    if int(r['season']) > LAST: continue
    k = {'All-NBA': 'a', 'All-Defense': 'd', 'All-ABA': 'aa'}.get(r['type'])
    if k is None or (k == 'a' and r['lg'] != 'NBA') or (k == 'd' and r['lg'] != 'NBA'): continue
    n = {'1st': 1, '2nd': 2, '3rd': 3}.get(r['number_tm'])
    if n: P[r['player_id']]['x'][k + str(n)] += 1
AW = {'nba mvp': 'mvp', 'nba dpoy': 'dpoy', 'nba roy': 'roy', 'baa roy': 'roy', 'nba smoy': 'smoy', 'nba mip': 'mip', 'aba mvp': 'amvp', 'aba roy': 'roy'}
for r in csv.DictReader(open(S + 'Player Award Shares.csv', encoding='utf-8')):
    if r['award'] not in AW or int(r['season']) > LAST: continue
    if r['award'] == 'nba mvp': P[r['player_id']]['ms'] += f(r['share']) or 0
    if r['award'] == 'aba mvp': P[r['player_id']]['ms'] += .6 * (f(r['share']) or 0)
    if r['winner'] == 'TRUE': P[r['player_id']]['x'][AW[r['award']]] += 1
# 득점왕: 1969-70 전에는 총득점 1위, 그 뒤 경기당 1위(출전 자격: 2024~ 65경기, 그 전 70경기 또는 1400점 — 단축 시즌 비례)
by = collections.defaultdict(list); maxg = collections.defaultdict(float)
for (pid, y, lg), d in SEA.items():
    if lg == 'N' and d['g']: by[y].append((pid, d['g'], d['pts'] or 0)); maxg[y] = max(maxg[y], d['g'])
SCOR = {}
for y, L in by.items():
    if y < 1970: SCOR[y] = max(L, key=lambda x: x[2])[0]; continue
    k = maxg[y] / 82; q = [x for x in L if (x[1] >= 65 * k if y >= 2024 else (x[1] >= 70 * k or x[2] >= 1400 * k))]
    if q: SCOR[y] = max(q, key=lambda x: x[2] / x[1])[0]
for y, pid in SCOR.items(): P[pid]['x']['scor'] += 1
# 2025-26 수상(원자료에 아직 없음): NBA 공식 발표(pr.nba.com 2026-05) · MVP 득표(100명, si.com 정리 — SGA 939·요키치 634·웸반야마 569·돈치치 250·커닝햄 117·브라운 89·레너드 1·미첼 1)
for pid, pts in (('gilgesh01', 939), ('jokicni01', 634), ('wembavi01', 569), ('doncilu01', 250), ('cunnica01', 117), ('brownja02', 89), ('leonaka01', 1), ('mitchdo01', 1)): P[pid]['ms'] += pts / 1000
for k, pid in (('mvp', 'gilgesh01'), ('dpoy', 'wembavi01'), ('roy', 'flaggco01'), ('smoy', 'johnske04'), ('mip', 'alexani01')): P[pid]['x'][k] += 1
for k, L in (('a1', 'cunnica01 doncilu01 gilgesh01 jokicni01 wembavi01'), ('a2', 'brownja02 brunsja01 duranke01 leonaka01 mitchdo01'), ('a3', 'durenja01 holmgch01 johnsja05 maxeyty01 murraja01'),
             ('d1', 'goberru01 holmgch01 thompau01 wembavi01 whitede01'), ('d2', 'adebaba01 anunoog01 barnesc01 daniedy01 wallaca01')):
    for pid in L.split(): P[pid]['x'][k] += 1
# 대상: 통산 8000점·WS 40·올스타·올-NBA·수상·명예의 전당·부문별 상위 100 · 게임 속 실존 선수 전원
src = open(os.path.join(ROOT, 'web/realdata.js'), encoding='utf-8').read(); RD = json.loads(src[src.index('{'):src.rindex('};') + 1])
WANT = {p['bbr'] for t in RD['teams'].values() for p in t['players'] if p.get('bbr')} | {p['bbr'] for p in RD['fa'] if p.get('bbr')}
keep = set(pid for pid in P if pid in WANT)
for pid, o in P.items():
    tot = [a + b for a, b in zip(o['N'], o['A'])]
    if tot[2] >= 8000 or o['ws'] >= 40 or any(o['x'][k] for k in ('as', 'aas', 'a1', 'a2', 'a3', 'mvp', 'amvp', 'fmvp', 'dpoy', 'scor')) or o['rw'] >= 1.5 or (CI.get(pid, {}).get('hof') == 'TRUE'): keep.add(pid)
for i in range(len(NUM) - 1):
    for pid in sorted(P, key=lambda q: -P[q]['N'][i])[:100]: keep.add(pid)
def peak(o):   # 전성기: 시즌 WS 상위 5개(82경기 기준으로 맞춤 — 짧은 시즌·초창기 60~75경기 보정)
    L = sorted(((w * min(1.25, 82 / max(1, (maxg.get(y) or 82))) if lg == 'N' else w) for y, lg, w, g, b in o['seas']), reverse=True)[:5]
    return [round(v, 1) for v in L]
out = {}
for pid in keep:
    o = P[pid]; ci = CI.get(pid, {})
    if not o['yrs']: continue
    r = {'n': ci.get('player') or o.get('name'), 'f': min(o['yrs']), 't': max(o['yrs']), 'N': [int(v) for v in o['N']], 'w': round(o['ws'], 1), 'v': round(o['vorp'], 1),
         'pk': peak(o), 'm': round(o['ms'], 3), 'rw': round(o['rw'], 2)}
    if any(o['A']): r['A'] = [int(v) for v in o['A']]; r['wa'] = round(o['wsA'], 1)
    if ci.get('hof') == 'TRUE': r['h'] = 1
    if o['x']: r['x'] = dict(o['x'])
    out[pid] = r
# 한 시즌 기록(NBA·BAA): 합계 상위 25 · 경기당 상위 25(출전 자격: 그 시즌 최다 경기 수의 70% 이상)
SS = {}
for i, n in enumerate(NUM[:9]):
    if n in ('g', 'tov'): continue
    L = [(d[n], pid, y, d['tm'], d['g']) for (pid, y, lg), d in SEA.items() if lg == 'N' and d[n]]
    SS[n] = [[pid, y, int(v), tm] for v, pid, y, tm, g in sorted(L, reverse=True)[:25]]
    if n != 'mp':
        Q = [(d[n] / d['g'], pid, y, d['tm']) for (pid, y, lg), d in SEA.items() if lg == 'N' and d[n] and d['g'] and d['g'] >= .7 * maxg[y]]
        SS[n + '_g'] = [[pid, y, round(v, 1), tm] for v, pid, y, tm in sorted(Q, reverse=True)[:25]]
for (pid, y, lg), d in SEA.items():
    pass
for L in SS.values():
    for e in L:
        if e[0] not in out:
            o = P[e[0]]; out[e[0]] = {'n': CI.get(e[0], {}).get('player') or o.get('name'), 'f': min(o['yrs']), 't': max(o['yrs']), 'N': [int(v) for v in o['N']], 'w': round(o['ws'], 1), 'v': round(o['vorp'], 1), 'pk': peak(o), 'm': round(o['ms'], 3), 'rw': round(o['rw'], 2)}
dst = os.path.join(ROOT, 'web/alltime.js')
js = ('// 자동 생성: data/tools/build_alltime.py — 실제 역대 정규시즌 통산·한 시즌 기록·수상(Basketball-Reference 기반 sumitrodatta/bball-reference-datasets, 1946-47~2025-26).'
      ' N/A = [' + ','.join(NUM) + '] 합계(N: NBA·BAA, A: ABA) · w WS · v VORP · pk 시즌 WS 상위 5 · m MVP 득표 점유율 합 · rw 반지 무게 · x 수상 횟수. 플레이오프 기록 없음\n'
      'const ATD = ' + json.dumps({'last': LAST, 'f': NUM, 'p': out, 'ss': SS, 'scor': {str(k): v for k, v in SCOR.items()}}, ensure_ascii=False, separators=(',', ':')) + ';\n'
      "if (typeof module !== 'undefined') module.exports = { ATD };\n")
open(dst, 'w', encoding='utf-8').write(js)
print(len(out), 'players', len(js) // 1024, 'KB')
