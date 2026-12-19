#!/usr/bin/env python3
"""능력치별 나이 변화 곡선(2026-12-20, 사용자: "능력치별 성장·쇠퇴") — B-Ref 2001~2026 실제 기록의 '같은 선수 다음 시즌' 변화(델타 방식)
원자료: sumitrodatta/bball-reference-datasets (Player Totals · Advanced · Player Shooting), 정규시즌 NBA, 두 시즌 모두 500분+ 선수, 가중 = 두 시즌 출전분의 조화평균.
지표마다 델타를 그 지표의 선수 간 표준편차로 나눠 z/년으로 두고, 능력치마다 관련 지표를 섞는다(아래 MAP). 힘·체력은 기록 근거가 없어 설계 추정(표시).
살아남은 선수만 다음 시즌이 있어(생존 편향) 노장 하락은 실제보다 약간 덜 나온다 — 알려진 한계.
사용: python3 build_aging.py <bbr Data 폴더> <web/realdata.js> → 표준출력에 web/ratings.js RT_AGEV 상수(단면 기울기)
"""
import csv, sys, math, collections, statistics as st
D = sys.argv[1]
def fl(x):
    try: v = float(x); return v if v == v else None
    except (TypeError, ValueError): return None
def load(name):
    best = {}
    for r in csv.DictReader(open(f'{D}/{name}.csv', encoding='utf-8')):
        if r.get('lg') != 'NBA': continue
        s = int(r['season'])
        if s < 2001 or s > 2026: continue
        k = (r['player_id'], s); g = fl(r['g']) or 0
        if k not in best or g > (fl(best[k]['g']) or 0): best[k] = r
    return best
TOT, ADV, SHO = load('Player Totals'), load('Advanced'), load('Player Shooting')
M = {}
for k, r in TOT.items():
    mp = fl(r['mp']) or 0
    if mp < 500: continue
    a, sh = ADV.get(k), SHO.get(k); x = {'mp': mp, 'age': fl(r['age'])}
    tpa, fta, fga = fl(r['x3pa']) or 0, fl(r['fta']) or 0, fl(r['fga']) or 0
    if tpa >= 60: x['p3'] = (fl(r['x3p']) or 0) / tpa
    if fta >= 60: x['ftp'] = (fl(r['ft']) or 0) / fta
    if fga >= 100: x['ftr'] = fta / fga; x['tar'] = tpa / fga
    ast, tov = fl(r['ast']) or 0, fl(r['tov']) or 0; x['atr'] = math.log((ast + 5) / (tov + 5))
    if a:
        for c in ('ast_percent', 'tov_percent', 'orb_percent', 'drb_percent', 'stl_percent', 'blk_percent', 'ts_percent', 'dbpm'):
            v = fl(a[c])
            if v is not None: x[c] = v
    if sh and fga >= 100:
        def zf(z):
            pa, pc = fl(sh[f'percent_fga_from_{z}_range']), fl(sh[f'fg_percent_from_{z}_range']); return (pa * fga, pc) if pa is not None and pc is not None else (0, None)
        a1, p1 = zf('x10_16'); a2, p2 = zf('x16_3p')
        if a1 + a2 >= 60 and p1 is not None and p2 is not None: x['pmid'] = (a1 * p1 + a2 * p2) / (a1 + a2)
        a3, p3_ = zf('x3_10')
        if a3 >= 50: x['pcl'] = p3_
        a0, p0 = zf('x0_3')
        if a0 >= 80: x['prim'] = p0
        dk = fl(sh['num_of_dunks'])
        if dk is not None: x['dk36'] = math.log1p(dk / mp * 36)
    M[k] = x
KEYS = ['p3', 'ftp', 'ftr', 'tar', 'atr', 'ast_percent', 'tov_percent', 'orb_percent', 'drb_percent', 'stl_percent', 'blk_percent', 'ts_percent', 'dbpm', 'pmid', 'pcl', 'prim', 'dk36']
SD = {k: st.pstdev([x[k] for x in M.values() if k in x]) for k in KEYS}
acc = collections.defaultdict(lambda: [0.0, 0.0])
for (pid, s), x in M.items():
    y = M.get((pid, s + 1))
    if not y or x['age'] is None: continue
    w = 2 / (1 / x['mp'] + 1 / y['mp']); a = int(x['age'])
    for k in KEYS:
        if k in x and k in y: c = acc[(k, a)]; c[0] += (y[k] - x[k]) / SD[k] * w; c[1] += w
AGES = list(range(19, 36))   # 36세 이후는 표본이 적고 생존 편향이 커서 35세 값을 쓴다
def cur(k):
    raw = {a: (acc[(k, a)][0] / acc[(k, a)][1] if acc[(k, a)][1] > 2000 else None) for a in AGES}
    # 표본 적은 끝 나이는 가장 가까운 값, 3년 이동 평균
    known = [a for a in AGES if raw[a] is not None]
    for a in AGES:
        if raw[a] is None: raw[a] = raw[min(known, key=lambda b: abs(b - a))]
    return {a: st.mean(raw[b] for b in (a - 1, a, a + 1) if b in raw) for a in AGES}
C = {k: cur(k) for k in KEYS}
C['tov_percent'] = {a: -v for a, v in C['tov_percent'].items()}   # 턴오버는 줄수록 좋음
ATH = {a: .45 * C['dk36'][a] + .3 * C['stl_percent'][a] + .25 * C['ftr'][a] for a in AGES}
STR = {a: .15 if a <= 24 else .06 if a <= 27 else 0 if a <= 31 else -.08 for a in AGES}   # 설계 추정(근력은 20대 중반까지 늘고 30대 초부터 줄어든다는 일반적 근력 노화)
def mix(parts): return {a: sum(w * (C[k][a] if isinstance(k, str) else k[a]) for k, w in parts) for a in AGES}
MAP = {'three': [('p3', .6), ('tar', .4)], 'mid': [('pmid', 1)], 'ft': [('ftp', 1)], 'close': [('pcl', 1)], 'layup': [('prim', 1)], 'dunk': [('dk36', 1)], 'sdunk': [('dk36', 1)],
       'hook': [('pcl', .7), ('ftr', .3)], 'postc': [('pcl', .5), ('ftr', .5)], 'pass': [('ast_percent', 1)], 'handle': [('tov_percent', .5), ('atr', .5)], 'spdball': [(ATH, 1)],
       'offball': [('p3', .5), (ATH, .5)], 'perim': [('stl_percent', .5), ('dbpm', .5)], 'lat': [('stl_percent', .5), (ATH, .5)], 'diq': [('dbpm', 1)], 'intd': [('blk_percent', .6), ('dbpm', .4)],
       'blk': [('blk_percent', 1)], 'stl': [('stl_percent', 1)], 'spd': [(ATH, 1)], 'acc': [(ATH, 1)], 'vert': [('dk36', .6), ('blk_percent', .4)], 'str': [(STR, 1)], 'sta': [(ATH, .5)],
       'hus': [(ATH, .5), ('dbpm', .5)], 'biq': [('atr', .6), ('tov_percent', .4)], 'siq': [('ts_percent', 1)], 'clutch': [('pmid', .4), ('ftp', .3), ('ts_percent', .3)], 'oreb': [('orb_percent', 1)], 'dreb': [('drb_percent', 1)]}
AT = ['three','mid','ft','close','layup','dunk','sdunk','hook','postc','pass','handle','spdball','offball','perim','lat','diq','intd','blk','stl','spd','acc','vert','str','sta','hus','biq','siq','clutch','oreb','dreb']
OUT = {k: mix(MAP[k]) for k in AT}
# 리그 기준으로: 능력치는 리그 안 순위(백분위)라 리그 전체 평균은 해마다 그대로여야 한다. 실제 리그 출전 시간의 나이 분포(2016~2026)로 가중한 평균 변화를 빼서
# '같은 나이 또래보다 얼마나 오르내리나'로 바꾼다(젊을 때 운동능력이 리그 대비 오르고 노장은 내린다). 이걸 빼지 않으면 게임 속 리그 전체가 해마다 한쪽으로 쏠린다(6시즌 운동능력 −3.6).
AW = collections.Counter()
for (pid, s_), x in M.items():
    if s_ >= 2016 and x['age'] is not None: AW[max(19, min(35, int(x['age'])))] += x['mp']
_t = sum(AW.values())
for k in AT:
    mu = sum(OUT[k][a] * AW[a] / _t for a in AGES); OUT[k] = {a: OUT[k][a] - mu for a in AGES}
# ── 나이대별 능력치 모양(단면): 실제 로스터의 나이별 능력치(출전분 가중, 리그 대비) — 해마다 이 모양의 기울기만큼 옮겨야 게임 속 리그의 나이별 모양이 실제와 같게 유지된다.
#    위 '같은 선수 다음 시즌' 변화만 쓰면 신인·은퇴 선수의 들고 남이 맞지 않아 리그가 한쪽으로 쏠린다(6시즌 시험: 운동능력 −3.6, 평균을 빼면 노장 운동능력이 오히려 오름).
#    그래서 해마다의 모양 이동은 단면 기울기로, 위 델타 곡선은 방향 확인용으로 둔다(둘 다 실제 기록).
import json as _j, re as _re
XS = None
if len(sys.argv) > 2:
    _s = open(sys.argv[2], encoding='utf-8').read(); RD = _j.loads(_s[_s.index('{'):_s.rindex('}') + 1])
    PL = [p for t in RD['teams'].values() for p in t['players'] if p.get('at') and p.get('mp', 0) >= 500] + [p for p in RD['fa'] if p.get('at') and p.get('mp', 0) >= 500]
    XS = {}
    for i, k in enumerate(AT):
        mu = sum(p['at'][i] * p['mp'] for p in PL) / sum(p['mp'] for p in PL)
        def sm(a0, bw=2.5):   # 가우스 커널 국소 선형(나이) — 나이별 표본이 30~60명이라 매끈하게
            sw = sx = sy = sxx = sxy = 0
            for p in PL:
                w = p['mp'] * math.exp(-.5 * ((p['age'] - a0) / bw) ** 2); x = p['age'] - a0; y = p['at'][i] - mu
                sw += w; sx += w * x; sy += w * y; sxx += w * x * x; sxy += w * x * y
            b = (sw * sxy - sx * sy) / (sw * sxx - sx * sx); return (sy - b * sx) / sw
        L = {a: sm(min(max(a, 20), 36)) for a in range(19, 37)}
        XS[k] = {a: L[a + 1] - L[a] for a in AGES}
    print('// 단면 표본', len(PL), '명 · 19세→35세 누적:', ' '.join(f"{k}:{sum(XS[k].values()):+.1f}" for k in AT))
n = sum(1 for (pid, s) in M if (pid, s + 1) in M)
print(f'// pairs {n}; z/년 (능력치 단위 = z × 능력치 표준편차, 런타임에서 곱함), 리그 출전 나이 분포로 가중한 평균을 뺀 값')
for k in ('p3', 'ftp', 'dk36', 'stl_percent', 'blk_percent', 'ast_percent', 'orb_percent', 'dbpm', 'ts_percent'):
    print('//', k, ' '.join(f'{a}:{C[k][a]:+.2f}' for a in range(20, 36, 2)))
print('// 델타 곡선(z/년, 방향 확인용) 19→35 누적:', ' '.join(f"{k}:{sum(OUT[k].values()):+.2f}" for k in AT))
if XS: print('const RT_AGEV = [' + ', '.join('[' + ', '.join(f'{XS[k][a]:.2f}'.rstrip('0').rstrip('.') if round(XS[k][a], 2) else '0' for k in AT) + ']' for a in AGES) + '];   // 능력치 단위/년, 나이 19~35(그 위는 35세 값), RT_AT 순서')
