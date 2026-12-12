# -*- coding: utf-8 -*-
"""실제 로스터·계약·기록 → 웹 엔진용 web/realdata.js 생성.

입력 (data/source/):
  seed_bbr_2026-12-05.json        30구단 로스터·계약·지명권 (Basketball-Reference, 2026-12-05 수집)
  real_ratings_bbr_2026-11-27.json 선수 662명 기록 기반 능력치·성향·target (B-Ref 2025~2027 per_game/advanced, 2026-11-27 수집)
  ../tools/engine_quantiles.json  엔진 균형 분포 분위수 (engine_quantiles.js 로 생성)

공개 추정 OVR(est) 산출식 — 모두 '관측 추정치'이며 숨은 실제 OVR은 게임 시작 때 시드로 따로 만든다(engine: newRealLeague).
  1) 기록 기반(src='stats', 출전 150분 이상): 영향력 점수 impact() 순위를 엔진 분포 분위수에 맞춘다(rank → quantile mapping).
     로스터 선수 중 기록 보유자 비율을 감안해 분위 p 를 p×COVER 로 압축(기록 없는 선수는 대체로 하위권).
     impact = 2.15·BPM·w + 0.40·(역할 출전 − 22) + 0.12·(USG% − 20) + 80·WS/48·w,  w = 출전분/(출전분 + 2500)   (2026-12-12 재보정)
       종전 target(76.5 + 2.15·BPM·출전분/(출전분+600) + 0.22·(출전−22) + 0.12·(USG−20))은 박스 기록만 봐서 수비 강팀(SAS·OKC·NYK) 선수를 낮게,
       표본 적은 고효율 선수를 높게 잡았다. WS/48(팀 수비 성적을 나눠 받는 지표)·출전 시간(감독 평가) 비중을 올리고 표본 축소를 강하게 했다.
       기준: 2026-27 개막 시장 승수(DraftKings, SI 2026-10-15 30팀) 대비 팀 상위 10명 가중 est의 상관 0.847 → 0.907, 평균 오차 4.4 → 3.6승(팀 1개 빼고 맞추기 4.7 → 3.9).
     + 나이 보정 0.5 × driftExp(나이−1): 기록 가중 중심이 지금보다 약 1시즌 앞이라, 그 사이 나이 변화를 엔진 성장·쇠퇴 정본표(§55, PMC6690864)의 절반만 더한다.
  2) 1라운드 루키 계약·기록 부족(src='draft'): 76 − 0.22×(픽−1) − 1.0×(나이−19), 62~77
  3) 그 외 기록 부족(src='salary'): 엔진 시장가치 FV(ovr)의 역함수로 2026-27 연봉 → ovr, 64~82
  4) 투웨이·기록 부족(src='twoway'): 63 − 0.5×max(0, 나이−22)
"""
import collections, json, re, unicodedata, os, math
D = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(D))
S = json.load(open(os.path.join(D, '../source/seed_bbr_2026-12-05.json'), encoding='utf-8'))
R = json.load(open(os.path.join(D, '../source/real_ratings_bbr_2026-11-27.json'), encoding='utf-8'))['players']
Q = json.load(open(os.path.join(D, 'engine_quantiles.json')))['q']
FV = [[70, 1.2], [72, 2.2], [74, 4.5], [76, 8], [78, 13], [80, 18], [82, 23], [84, 28], [86, 33], [88, 38], [90, 44], [93, 50], [96, 56], [99, 62]]
MIN_MP = 150

def nn(n):
    n = unicodedata.normalize('NFKD', n); n = ''.join(c for c in n if not unicodedata.combining(c)).lower()
    n = re.sub(r' (jr|sr)\.?$', '', n); n = re.sub(r' (iii|ii|iv)$', '', n); return re.sub(r'[^a-z]', '', n)
def clamp(x, a, b): return max(a, min(b, x))
def qmap(p):  # p: 0(최고)~1 → 엔진 OVR
    x = p * (len(Q) - 1); i = int(x); f = x - i
    return Q[i] if i >= len(Q) - 1 else Q[i] * (1 - f) + Q[i + 1] * f
def inv_fv(sal):  # $M(2026-27) → ovr (FV 역함수, 로그 보간)
    if sal <= FV[0][1]: return 66.0
    for (a, va), (b, vb) in zip(FV, FV[1:]):
        if sal <= vb: return a + (b - a) * (math.log(sal) - math.log(va)) / (math.log(vb) - math.log(va))
    return 99.0

allp = [(t, p) for t in S['teams'] for p in t['players']]
stat = [(t, p) for t, p in allp if p['contract']['type'] != 'twoway' and nn(p['name']) in R and R[nn(p['name'])]['mp'] >= MIN_MP]
std = [x for x in allp if x[1]['contract']['type'] != 'twoway']
COVER = len(stat) / len(std)
def impact(rr):  # 기록 영향력 점수(순위만 쓴다) — 위 1) 참조
    m = rr['mp']; b = rr['basis']; w = m / (m + 2500)
    return 2.15 * (b.get('bpm') or 0) * w + .40 * (rr['role']['mpg'] - 22) + .12 * ((b.get('usg') or 20) - 20) + 80 * (b.get('ws48') or 0) * w
def drift(a):  # engine.js driftExp(정본 성장·쇠퇴표)와 같은 값
    return 2.2 if a <= 22 else 1.0 if a <= 25 else .5 if a <= 26 else 0 if a <= 28 else -.5 if a <= 29 else -1.3 if a <= 31 else -2.0 if a <= 32 else -3.0 if a <= 33 else -3.3 if a <= 34 else -4.0 if a <= 35 else -5.5
tq = sorted(impact(R[nn(p['name'])]) for _, p in stat)  # 오름차순, 순위 보간용
def stat_est(rr, age):
    # impact 이하 비율 → 상위 분위 p, 그 뒤 나이 보정
    v = impact(rr); below = sum(1 for x in tq if x < v) + .5 * sum(1 for x in tq if x == v)
    p = 1 - below / len(tq)
    return qmap(clamp(p * COVER, 0, 1)) + .5 * drift(age - 1)

# ── 아키타입: 기록 기반 능력치 특징 z점수 × 코드별 가중치, 포지션 호환 코드 중 최댓값 ──
def feats(a, t):
    return {'sht': (2 * a['three'] + a['mid']) / 3, 'thr': a['three'], 'mid': a['mid'], 'fin': (a['layup'] + a['dunk'] + a['close']) / 3, 'ply': (a['pass'] + a['handle']) / 2,
            'pas': a['pass'], 'hnd': a['handle'], 'pd': (a['perim'] + a['lat'] + a['stl']) / 3, 'rd': (a['intd'] + a['blk']) / 2, 'reb': (a['oreb'] + a['dreb']) / 2,
            'orb': a['oreb'], 'ath': (a['spd'] + a['vert'] + a['acc']) / 3, 'str': a['str'], 'clu': a['clutch'], 'hus': a['hus'], 'iq': (a['biq'] + a['siq']) / 2,
            'usg': t['usg'], 'ast': t['ast'], 'rim': t['rim'] * 100, 'th3': t['three'] * 100}
W = {
 'SS-01': {'usg': 2, 'sht': 1, 'fin': 1}, 'SS-02': {'ast': 2, 'ply': 1.5}, 'SS-03': {'rd': 1.5, 'pas': 1, 'ast': 1}, 'SS-04': {'usg': 1.5, 'fin': 1.5, 'rim': .5},
 'SS-05': {'clu': 2, 'sht': 1, 'usg': .5}, 'SS-06': {'fin': 1.5, 'str': 1.5, 'usg': 1}, 'SS-07': {'sht': 1, 'mid': 1, 'fin': 1, 'usg': .5}, 'SS-08': {'pd': 1.5, 'sht': 1, 'fin': 1},
 'SS-09': {'thr': 2, 'th3': 1, 'usg': .5}, 'SS-10': {'hnd': 1.5, 'mid': 1, 'usg': 1}, 'SS-11': {'rd': 1.5, 'fin': 1, 'reb': 1}, 'SS-12': {'pas': 1.5, 'reb': .5, 'ast': 1},
 'SS-13': {'ast': 1.5, 'reb': 1.5}, 'SS-14': {'usg': 1.5, 'sht': 1, 'pd': -1}, 'SS-15': {'pd': 1.5, 'rd': 1, 'usg': -1},
 'AS-01': {'thr': 1.5, 'pd': 1.5, 'usg': -.5}, 'AS-02': {'usg': 1.5, 'hnd': 1, 'ast': .5}, 'AS-03': {'thr': 2, 'reb': .5}, 'AS-04': {'fin': 1.5, 'ath': 1.5, 'rim': .5},
 'AS-05': {'pd': 2, 'usg': -.5}, 'AS-06': {'mid': 2, 'usg': .5}, 'AS-07': {'pas': 1, 'hnd': 1, 'ast': 1}, 'AS-08': {'pas': 1.5, 'ast': 1, 'str': .5},
 'AS-09': {'rd': 2, 'reb': .5, 'usg': -.5}, 'AS-10': {'pd': 1.5, 'rd': 1}, 'AS-11': {'hnd': 1, 'usg': 1, 'sht': 1}, 'AS-12': {'thr': 2, 'th3': 1, 'usg': -.5},
 'AS-13': {'reb': 1.5, 'hus': 1, 'ath': .5}, 'AS-14': {'pas': 1, 'ast': 1, 'sht': .5}, 'AS-15': {'thr': 2, 'th3': 1.5, 'hnd': -.5},
 'RP-01': {'thr': 1, 'pd': 1, 'usg': -1}, 'RP-02': {'hnd': 1, 'ast': 1}, 'RP-03': {'orb': 2, 'usg': -.5}, 'RP-04': {'pd': 1.5, 'rd': .5, 'usg': -1}, 'RP-05': {'hus': 1, 'reb': 1, 'ath': .5},
 'RP-06': {'th3': 2, 'thr': 1, 'usg': -1}, 'RP-07': {'usg': 1.5, 'sht': 1}, 'RP-08': {'ath': 2, 'fin': .5}, 'RP-09': {'str': 1.5, 'usg': -1}, 'RP-10': {'rim': 1.5, 'ath': 1, 'fin': .5},
 'RP-11': {'pd': 1.5, 'ath': .5}, 'RP-12': {'thr': 1.5, 'rd': .5}, 'RP-13': {'hus': 1.5, 'iq': 1}, 'RP-14': {'iq': 1.5, 'usg': -.5}, 'RP-15': {'ath': 2, 'iq': -1}, 'RP-16': {'usg': 2, 'ast': -.5}}
CENTERS = {'SS-06', 'SS-11', 'SS-12', 'AS-09', 'AS-13', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12'}
BIGS = {'AS-03', 'AS-09', 'AS-13', 'SS-04', 'SS-06', 'SS-11', 'SS-12', 'AS-06', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12'}
GUARDS = {'SS-02', 'SS-07', 'SS-10', 'SS-13', 'AS-02', 'AS-07', 'AS-14', 'RP-02', 'RP-07', 'RP-14', 'RP-16', 'SS-05'}
SGS = {'AS-06', 'AS-11', 'AS-12', 'AS-15', 'SS-09', 'RP-06', 'RP-08', 'RP-11', 'RP-15'}
def pos_of(c): return 'C' if c in CENTERS else 'PF' if c in BIGS else 'PG' if c in GUARDS else 'SG' if c in SGS else 'SF'
COMPAT = {'PG': {'PG', 'SG'}, 'SG': {'SG', 'PG', 'SF'}, 'SF': {'SF', 'SG', 'PF'}, 'PF': {'PF', 'SF', 'C'}, 'C': {'C', 'PF'}}
FB = {'PG': {'SS': 'SS-02', 'AS': 'AS-02', 'RP': 'RP-02'}, 'SG': {'SS': 'SS-09', 'AS': 'AS-15', 'RP': 'RP-06'}, 'SF': {'SS': 'SS-08', 'AS': 'AS-01', 'RP': 'RP-01'},
      'PF': {'SS': 'SS-04', 'AS': 'AS-03', 'RP': 'RP-05'}, 'C': {'SS': 'SS-11', 'AS': 'AS-09', 'RP': 'RP-10'}}
FS = [feats(R[k]['attrs'], R[k]['tend']) for k in R]
MU = {f: sum(x[f] for x in FS) / len(FS) for f in FS[0]}; SD = {f: (sum((x[f] - MU[f]) ** 2 for x in FS) / len(FS)) ** .5 or 1 for f in FS[0]}
def tier(o): return 'SS' if o >= 86 else 'AS' if o >= 77 else 'RP'
def arch_of(rr, pos, est):
    tr = tier(est); pos = pos if pos in COMPAT else 'SF'
    if not rr: return FB[pos][tr], None
    f = feats(rr['attrs'], rr['tend']); z = {k: (f[k] - MU[k]) / SD[k] for k in f}
    sc = sorted(((sum(w * z[k] for k, w in W[c].items()) / sum(abs(w) for w in W[c].values()), c) for c in W if c.startswith(tr) and pos_of(c) in COMPAT[pos]), reverse=True)
    return (sc[0][1], sc[1][1] if len(sc) > 1 and sc[0][0] - sc[1][0] < .15 else None) if sc else (FB[pos][tr], None)

def mainpos(p): return p.split('/')[0].strip() if p else 'SF'
def conv(p, team):
    k = nn(p['name']); rr = R.get(k); c = p['contract']; typ = c['type']
    sal = [round(x / 1e6, 3) for x in c['salaries']] or [0]
    has = rr is not None and rr['mp'] >= MIN_MP; dr = p.get('draft') or {}
    if has: est, src = stat_est(rr, p['age']), 'stats'
    elif typ == 'twoway': est, src = 63 - .5 * max(0, p['age'] - 22), 'twoway'
    elif typ == 'rookie' and dr.get('round') == 1 and dr.get('pick'): est, src = clamp(76 - .22 * (dr['pick'] - 1) - 1.0 * (p['age'] - 19), 62, 77), 'draft'
    else: est, src = clamp(inv_fv(sal[0]), 64, 82), 'salary'
    pos = mainpos(p.get('pos')); a1, a2 = arch_of(rr if has else None, pos, est)
    opts = [[o['season'] - 2027, o['kind']] for o in c.get('options', [])]
    out = {'n': p['name'], 'pos': pos, 'pos2': p.get('pos'), 'age': p['age'], 'born': p.get('born'), 'ht': p.get('ht'), 'wt': p.get('wt'), 'cty': p.get('country'), 'cc': p.get('countryCode'),
           'col': p.get('college'), 'yos': p.get('yos'), 'num': p.get('number'), 'dr': [dr.get('year'), dr.get('round'), dr.get('pick')] if dr else None, 'sal': sal, 'opt': opts, 'ty': typ,
           'ng': c.get('notGuaranteed', []), 'inj': p.get('injury'), 'est': round(est, 1), 'src': src, 'a': a1, 'a2': a2, 'bbr': p.get('bbr')}
    if rr:
        out['mp'] = rr['mp']; out['g'] = rr['g']; out['ss'] = rr['seasons']; out['usg'] = round(rr['tend']['usg'] / 100, 3); out['ts'] = rr['basis']['ts']
        out['b'] = {k: rr['basis'][k] for k in ('pts', 'trb', 'ast', 'ts', 'usg', 'bpm', 'per', 'fg3') if k in rr['basis']}
        out.update(rt_fields(rr))
    return out


AT_KEYS = ['three','mid','ft','close','layup','dunk','sdunk','hook','postc','pass','handle','spdball','offball','perim','lat','diq','intd','blk','stl','spd','acc','vert','str','sta','hus','biq','siq','clutch','oreb','dreb']   # 세부 능력치 30종 순서(web/ratings.js RT_AT와 같아야 함)
TN_KEYS = ['three','rim','short','mid','usg','ast','tov','ftr','dunk','orb','drb','stl','blk','pf','astd3']   # 성향(실제 기록 비율) 순서(web/ratings.js RT_TN과 같아야 함)
def rt_fields(rr):
    # 3점 성공률 추정: basis.fg3 = 축소 3P% + 0.065·ln(1+36분당 3PA)(build-ratings.py 특징식) → 거꾸로 풀어 3P%만 남긴다. 36분당 3PA = 3PA 비중 × FGA(득점·TS·FTr로 역산)
    b, m = rr['basis'], max(1.0, rr['role']['mpg'] or 1.0); ts = max(.35, b['ts']); fga = b['pts'] / (2 * ts * (1 + .44 * rr['tend']['ftr'])) if b['pts'] > 0 else 0
    p3 = clamp(b['fg3'] - .065 * math.log1p(rr['tend']['three'] * fga / m * 36), .22, .46)
    return {'at': [rr['attrs'][k] for k in AT_KEYS], 'tn': [round(rr['tend'][k], 3) for k in TN_KEYS], 'rl': [rr['role']['mpg'], rr['role']['start']], 'tg': rr['target'], 'p3': round(p3, 3)}

teams = {}
for t in S['teams']:
    teams[t['abbr']] = {'name': t['name'], 'conf': t['conf'], 'div': t['division'], 'market': t.get('market'), 'payroll': t.get('payroll'),
                        'players': [conv(p, t['abbr']) for p in t['players']], 'picks': t.get('picks', [])}
# 계약액이 비어 있는 최저 연봉 계약(ty=min, sal=[0]): 같은 데이터의 최저 연봉 계약 중 경력(yos)이 같은(없으면 가장 가까운) 선수들의 1년차 연봉 중앙값으로 채우고 추정 표시
mins = collections.defaultdict(list)
for t in teams.values():
    for p in t['players']:
        if p['ty'] == 'min' and p['sal'][0] > 0: mins[min(p['yos'] or 0, 10)].append(p['sal'][0])
for t in teams.values():
    for p in t['players']:
        if p['ty'] != 'twoway' and not p['sal'][0] > 0:
            y = min(p['yos'] or 0, 10); k = min(mins, key=lambda x: (abs(x - y), -x)); v = sorted(mins[k])[len(mins[k]) // 2]
            p['sal'] = [v]; p['salEst'] = f'계약액 원자료 없음 — 같은 데이터의 경력 {k}년 최저 연봉 계약 중앙값 ${v}M로 추정(1년)'
            print('salEst', p['n'], v, 'yos', p['yos'])
ros = {nn(p['name']) for _, p in allp}
fa = []
for k, rr in R.items():
    if k in ros or rr['mp'] < MIN_MP or rr['age'] >= 37 or not (set(rr['seasons']) & {'2026', '2027'}): continue
    est = stat_est(rr, int(rr['age'])); pos = rr.get('pos', 'SF'); a1, a2 = arch_of(rr, pos, est)
    fa.append({'n': rr['name'], 'pos': pos, 'age': int(rr['age']), 'est': round(est, 1), 'src': 'stats', 'a': a1, 'a2': a2, 'mp': rr['mp'], 'g': rr['g'], 'ss': rr['seasons'],
               'usg': round(rr['tend']['usg'] / 100, 3), 'ts': rr['basis']['ts'], 'b': {x: rr['basis'][x] for x in ('pts', 'trb', 'ast', 'ts', 'usg', 'bpm', 'per', 'fg3') if x in rr['basis']}, 'ty': 'fa', **rt_fields(rr)})
meta = {'roster_source': S['source'], 'ratings_source': 'Basketball-Reference NBA_2025~2027 per_game/advanced/shooting/per_poss (가중 0.6/1.0/1.5×출전분), 2026-11-27 수집',
        'est_method': '공개 추정 OVR: 기록 영향력 점수(BPM·WS/48·출전·사용률) 순위→엔진 분포 분위수 매핑(COVER=%.3f) + 나이 보정 0.5×정본 성장표, 기록 부족은 지명순위/연봉(FV 역함수)/투웨이 규칙 — data/README.md 참조' % COVER,
        'fa_note': '로스터에 없는 최근(2026·2027 시즌 기록) 선수를 FA로 둔다. 실제 계약·은퇴 여부는 확인하지 않았다(소속 미확인).',
        'cap2027': S.get('cap2027'), 'pickDeals': S.get('pickDeals'), 'built_by': 'data/tools/build_real_league.py'}
js = '// 자동 생성: data/tools/build_real_league.py — 직접 수정하지 말 것\nconst REALDATA = ' + json.dumps({'meta': meta, 'teams': teams, 'fa': fa}, ensure_ascii=False, separators=(',', ':')) + ';\nif (typeof module !== \'undefined\') module.exports = REALDATA;\n'
open(os.path.join(ROOT, 'web/realdata.js'), 'w', encoding='utf-8').write(js)
# 요약
est_all = sorted([p['est'] for t in teams.values() for p in t['players'] if p['ty'] != 'twoway'], reverse=True)
print('COVER', round(COVER, 3), 'players', len(allp), 'fa', len(fa), 'bytes', len(js))
print('src', collections.Counter(p['src'] for t in teams.values() for p in t['players']))
print('top', est_all[:8], '84+', sum(x >= 84 for x in est_all), '78+', sum(x >= 78 for x in est_all), 'median', est_all[len(est_all) // 2])
top = sorted(((p['est'], p['n'], t, p['a']) for t, d in teams.items() for p in d['players']), reverse=True)[:15]; print(top)
print(collections.Counter(p['a'] for t in teams.values() for p in t['players']).most_common(12))
