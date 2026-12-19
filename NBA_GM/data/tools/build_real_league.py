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
# 생년월일·키·몸무게·윙스팬(2026-12-19, data/tools/build_bio.py): 로스터 = seed(B-Ref) 생년월일 + 컴바인·실측·보도 윙스팬, FA = B-Ref 명부, 2027 후보 = RealGM 등
TRAITS = json.load(open(os.path.join(D, '../source/ext/traits_real_2026-12-19.json'), encoding='utf-8'))['players']   # 실제 성격 근거(2026-12-19)
def tr_fields(n):
    x = TRAITS.get(n)
    return {'tr': dict(x['traits'], _c=1 if x['checked'] else 0)} if x else {}
BIO = json.load(open(os.path.join(D, '../source/bio_2026-12-19.json'), encoding='utf-8'))
def season_age(bd, y=2027):   # NBA 시즌 나이 = 그 시즌 2월 1일 나이(B-Ref 표기, seed 나이와 530명 모두 일치)
    Y, M, Dd = map(int, bd.split('-')); return y - Y - ((2, 1) < (M, Dd))
# 포지션 상한 → 키·윙스팬·몸무게 상한(2026-12-19, 룰: 사용자 '전부 실제로'). 원자료(build-ratings.py)는 신체 자료가 없어 포지션별 상한을 뒀다(가드 골밑 수비 ≤62 등).
# 상한에 걸렸던 값은 B-Ref 표에서 같은 특징식으로 다시 낸 상한 없는 값(source/ext/attrs_uncapped, 상한 안 선수 재현 오차 MAE 0.2~0.8)으로 되돌리고,
# 새 상한은 신체로 잡는다: 옛 포지션 상한을 그 포지션 실제 로스터 평균 신체에 놓고 사이를 선형으로 잇는다(리그 전체 상한 수준은 그대로, 같은 포지션 안에서 큰 선수는 높게·작은 선수는 낮게).
#   골밑·포스트·리바운드·블록·점프 덩크 = 길이 L = (등록 키 + 윙스팬)/2 · 힘 = 몸무게 · 외곽 수비·횡 이동·스피드·가속 = 덩치 B = 키 + 몸무게(C 평균 아래 6점까지만 더 낮춤).
#   센터 볼 핸들링·볼 운반 상한(88·80)은 없앤다: 둘 다 AST%·USG%·TOV%(실제 공 소유 기록)에서 나와 신체로 막을 근거가 없다(요키치 91).
UNCAP = json.load(open(os.path.join(D, '../source/ext/attrs_uncapped_2026-12-19.json'), encoding='utf-8'))['players']
OLD_CAPS = {'PG': dict(intd=62, blk=72, postc=60, hook=58, sdunk=60, oreb=70, dreb=72, str=72), 'SG': dict(intd=66, blk=76, postc=64, hook=62, sdunk=66, oreb=74, dreb=76, str=76),
            'SF': dict(intd=76, postc=74, hook=72), 'C': dict(perim=78, lat=76, spd=80, acc=80), 'PF': dict(perim=84, lat=82)}
WS_D = {'PG': 8.5, 'SG': 9.0, 'SF': 9.4, 'PF': 11.3, 'C': 12.0}   # 윙스팬 − 등록 키 평균(컴바인 실측 로스터 353명) — 윙스팬 없는 선수의 기대값
def _body(name, pos):
    b = BIO['roster'].get(name) or BIO['fa'].get(name) or {}
    ht, wt = b.get('ht'), b.get('wt')
    if not ht: return None
    ws = b.get('ws') or ht + WS_D.get(pos, 9.4)
    return {'L': (ht + ws) / 2, 'W': wt or None, 'B': ht + (wt or 0) if wt else None}
_AV = collections.defaultdict(lambda: collections.defaultdict(list))
for _t in S['teams']:
    for _p in _t['players']:
        _ps = (_p.get('pos') or 'SF').split('/')[0].strip().split('-')[0]; _b = _body(_p['name'], _ps)
        if _b:
            for _k, _v in _b.items():
                if _v: _AV[_ps][_k].append(_v)
POS_MEAN = {ps: {k: sum(v) / len(v) for k, v in d.items()} for ps, d in _AV.items()}
SIZE_VAR = {a: 'L' for a in ('intd', 'blk', 'postc', 'hook', 'sdunk', 'oreb', 'dreb')}; SIZE_VAR['str'] = 'W'
for a in ('perim', 'lat', 'spd', 'acc'): SIZE_VAR[a] = 'B'
def size_cap(a, body):
    v = body.get(SIZE_VAR[a]) if body else None
    if v is None: return None
    order = ['PG', 'SG', 'SF', 'PF', 'C'] if SIZE_VAR[a] != 'B' else ['SF', 'PF', 'C']
    pts = sorted((POS_MEAN[ps][SIZE_VAR[a]], OLD_CAPS.get(ps, {}).get(a, 99)) for ps in order)
    if SIZE_VAR[a] != 'B':   # 작은 쪽 → 큰 쪽으로 상한이 올라간다: 상한 없는 포지션 첫 평균에서 99
        if v <= pts[0][0]: return pts[0][1] - (pts[0][0] - v) * (pts[1][1] - pts[0][1]) / max(1e-6, pts[1][0] - pts[0][0])
    else:
        if v >= pts[-1][0]: return max(pts[-1][1] - 6, pts[-1][1] - (v - pts[-1][0]) * (pts[-2][1] - pts[-1][1]) / max(1e-6, pts[-1][0] - pts[-2][0]))
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        if x0 <= v <= x1: return y0 + (y1 - y0) * (v - x0) / max(1e-6, x1 - x0)
    return 99 if SIZE_VAR[a] != 'B' else pts[0][1]
# ── 세부 능력치 재구성(2026-12-19, data/tools/build_ratings2.py): B-Ref·NBA.com 트래킹·컴바인 근거 z점수를 기존 능력치 분포의 같은 분위로 옮긴다(클러치는 2026-12-20부터 자유투·아이솔레이션·풀업 기록으로) ──
R2 = json.load(open(os.path.join(D, '../source/ext/ratings2_2026-12-19.json'), encoding='utf-8'))['p']
TRK = json.load(open(os.path.join(D, '../source/ext/tracking_2026-12-19.json'), encoding='utf-8'))['p']
def _nn(n):
    n = unicodedata.normalize('NFKD', n); n = ''.join(c for c in n if not unicodedata.combining(c)).lower()
    n = re.sub(r' (jr|sr)\.?$', '', n); n = re.sub(r' (iii|ii|iv)$', '', n); return re.sub(r'[^a-z]', '', n)
R2N = {_nn(v['nm']): (b, v) for b, v in R2.items() if v.get('nm')}
R2_HIT = [k for k in R if k in R2N]; R2_SET = set(R2_HIT)
for _a in [a for a in ('three','mid','ft','close','layup','dunk','sdunk','hook','postc','pass','handle','spdball','offball','perim','lat','diq','intd','blk','stl','spd','acc','vert','str','sta','hus','biq','siq','clutch','oreb','dreb')]:   # 2026-12-20: 클러치도 실제 근거(자유투·아이솔·풀업)로
    _vals = sorted(R[k]['attrs'][_a] for k in R2_HIT)
    _ord = sorted(R2_HIT, key=lambda k: R2N[k][1]['z'][_a])
    for _i, k in enumerate(_ord): R[k]['attrs'][_a] = _vals[_i]
for k in R2_HIT:
    _b, _v = R2N[k]; R[k]['bbr2'] = _b; R[k]['athS'] = ''.join('c' if _v['ath_src'][x] == 'cmb' else 'e' for x in ('spd', 'acc', 'lat', 'vert'))
    _lb = TRK.get(_b, {}).get('lb'); R[k]['lb'] = (_lb[0] + _lb[1]) if _lb else None
    if _v.get('pp') and _v.get('ppm', 0) >= 200: R[k]['pp'] = _v['pp']   # 실제 포지션 출전 비율 [PG,SG,SF,PF,C] %(B-Ref 플레이바이플레이, 시즌 가중)
    if _v.get('dur'): R[k]['dur'] = _v['dur'][0]   # 내구성: 부상 확률 배수(최근 4시즌 결장 비율, 평균 쪽 50% 회귀)
    if _v.get('sk'): R[k]['sk'] = {c: [t[0], t[2]] + [e[1] for e in t[1]] for c, t in _v['sk'].items()}   # 특기: [등급, 백분위, 근거 값…] (이름·라벨은 web/skills.js)
print('ratings2 remap', len(R2_HIT), 'of', len(R))
SIZE_LOG = collections.Counter()
for _k, _rr in R.items():
    _rr['attrs0'] = dict(_rr['attrs']); _ps = (_rr.get('pos') or 'SF').split('-')[0]; _bd = _body(_rr['name'], _ps); _u = UNCAP.get(_rr['name'], {}) if _k not in R2_SET else {}   # 2026-12-20: 상한 없는 옛 특징값(UNCAP)은 재구성 근거가 없는 선수에게만 — 전에는 재구성된 값을 90명 덮어썼다
    for _a in SIZE_VAR:
        _v0 = _rr['attrs'][_a]; _v = _u.get(_a, _v0); _c = size_cap(_a, _bd)
        if _c is None: _c = OLD_CAPS.get(_ps, {}).get(_a, 99)   # 신체 자료 없음: 옛 포지션 상한
        _v = int(min(_v, round(_c)))
        if _v != _v0: SIZE_LOG[(_a, 'up' if _v > _v0 else 'down')] += 1; _rr['attrs'][_a] = _v
    for _a in ('handle', 'spdball'):   # 센터 상한 해제
        if _a in _u and _u[_a] > _rr['attrs'][_a]: SIZE_LOG[(_a, 'up')] += 1; _rr['attrs'][_a] = _u[_a]
def bio_fields(b):
    o = {'bd': b.get('bd')}
    if b.get('ws'): o['ws'] = b['ws']; o['wsS'] = b['wsS']
    if b.get('wsY'): o['wsY'] = b['wsY']
    return o
# 원자료(2026-12-05) 뒤 확인한 이동(2026-12-14 보정): 2026-12-03 PHX↔NOP 트레이드(AP 보도) — Jalen Green → NOP, Dejounte Murray → PHX, NOP 2033 2R → PHX
# (같은 거래의 2032 2R 스왑 권리와 NOP가 받은 현금 $3M은 게임 원장에 2라운드 스왑이 없어 넣지 않는다)
def _team(ab): return next(t for t in S['teams'] if t['abbr'] == ab)
for _n, _fr, _to in [('Jalen Green', 'PHX', 'NOP'), ('Dejounte Murray', 'NOP', 'PHX')]:
    _f, _t = _team(_fr), _team(_to); _p = next((x for x in _f['players'] if x['name'] == _n), None)
    if _p:
        _f['players'].remove(_p); _t['players'].append(_p); _amt = (_p['contract']['salaries'] or [0])[0]
        if _f.get('payroll') is not None: _f['payroll'] -= _amt
        if _t.get('payroll') is not None: _t['payroll'] += _amt
for _t in S['teams']:
    for _k in _t['picks']:
        if _k.get('year') == 2033 and _k.get('round') == 2 and _k.get('original') == 'NOP' and _k.get('owner') == 'NOP':
            _t['picks'].remove(_k); _k['owner'] = 'PHX'; _k['note'] = 'NOP 2R (2026-12-03 Murray-Green 트레이드)'; _team('PHX')['picks'].append(_k); break
else:
    if not any(k.get('year') == 2033 and k.get('round') == 2 and k.get('original') == 'NOP' for t in S['teams'] for k in t['picks']):
        _team('PHX')['picks'].append({'year': 2033, 'round': 2, 'original': 'NOP', 'owner': 'PHX', 'protection': None, 'note': 'NOP 2R (2026-12-03 Murray-Green 트레이드)', 'certain': True})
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
def impact(rr):  # 기록 영향력 점수(순위만 쓴다) — 위 1) 참조. 2026-12-19: LEBRON(박스+RAPM 공개 영향력 지표) 추가, 출전 시간 비중 0.40→0.25
    m = rr['mp']; b = rr['basis']; w = m / (m + 2500); lb = rr.get('lb')
    if lb is None: return 2.15 * (b.get('bpm') or 0) * w + .40 * (rr['role']['mpg'] - 22) + .12 * ((b.get('usg') or 20) - 20) + 80 * (b.get('ws48') or 0) * w
    return 1.9 * lb * w + 1.0 * (b.get('bpm') or 0) * w + .25 * (rr['role']['mpg'] - 22) + .08 * ((b.get('usg') or 20) - 20) + 45 * (b.get('ws48') or 0) * w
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
            'usg': t['usg'], 'ast': t['ast'], 'rim': t['rim'] * 100, 'th3': t['three'] * 100,
            'v3': t['usg'] * t['three'], 'pst': (a['postc'] + a['hook']) / 2, 'sho': t['short'] * 100}   # sho = 3~10피트 슛 비중(포스트·훅·플로터)   # v3 = 포제션당 3점 시도 비중(사용률 × 3점 시도 비율) — 수비를 끌어내는 3점 볼륨
W = {
 'SS-01': {'usg': 2, 'sht': 1, 'fin': 1}, 'SS-02': {'ast': 2, 'ply': 1.5}, 'SS-03': {'rd': 1.5, 'pas': 1, 'ast': 1}, 'SS-04': {'usg': 1.5, 'fin': 1.5, 'rim': .5},
 'SS-06': {'fin': 1.5, 'str': 1.5, 'usg': 1}, 'SS-07': {'sht': 1, 'mid': 1, 'fin': 1, 'usg': .5}, 'SS-08': {'pd': 1.5, 'sht': 1, 'fin': 1},
 'SS-09': {'thr': 1.5, 'v3': 2, 'usg': .5}, 'SS-10': {'hnd': 1.5, 'mid': 1, 'usg': 1}, 'SS-11': {'rd': 1.5, 'fin': 1, 'reb': 1}, 'SS-12': {'pas': 1.5, 'reb': .5, 'ast': 1},
 'SS-13': {'ast': 1.5, 'reb': 1.5}, 'SS-14': {'usg': 1.5, 'sht': 1, 'pd': -1}, 'SS-15': {'pd': 1.5, 'rd': 1, 'usg': -1},
 'AS-01': {'thr': 1.5, 'pd': 1.5, 'usg': -.5}, 'AS-02': {'usg': 1.5, 'hnd': 1, 'ast': .5}, 'AS-03': {'thr': 2, 'reb': .5}, 'AS-04': {'fin': 1.5, 'ath': 1.5, 'rim': .5},
 'AS-05': {'pd': 2, 'usg': -.5}, 'AS-06': {'mid': 2, 'usg': .5}, 'AS-07': {'pas': 1, 'hnd': 1, 'ast': 1}, 'AS-08': {'pas': 1.5, 'ast': 1, 'str': .5},
 'AS-09': {'rd': 2, 'reb': .5, 'usg': -.5}, 'AS-10': {'pd': 1.5, 'rd': 1}, 'AS-11': {'hnd': 1, 'usg': 1, 'sht': 1}, 'AS-12': {'thr': 2, 'th3': 1.25, 'usg': -.5},
 'AS-13': {'reb': 1.5, 'hus': 1, 'ath': .5}, 'AS-14': {'pas': 1, 'ast': 1, 'sht': .5},
 'AS-16': {'pd': 1.5, 'ply': 1, 'ast': .5}, 'AS-18': {'pas': 1.5, 'ast': 1.5, 'reb': .5}, 'AS-17': {'usg': 1.5, 'sho': 1.5, 'pst': .5, 'thr': -.75}, 'AS-19': {'rd': 2, 'usg': 1.5},
 'RP-01': {'thr': 1, 'pd': 1, 'usg': -1}, 'RP-02': {'hnd': 1, 'ast': 1}, 'RP-03': {'orb': 2, 'usg': -.5}, 'RP-04': {'pd': 1.5, 'rd': .5, 'usg': -1}, 'RP-05': {'hus': 1, 'reb': 1, 'ath': .5},
 'RP-06': {'th3': 2, 'thr': 1, 'usg': -1}, 'RP-07': {'usg': 1.5, 'sht': 1}, 'RP-08': {'ath': 2, 'fin': .5}, 'RP-09': {'str': 1.5, 'usg': -1}, 'RP-10': {'rim': 1.5, 'ath': 1, 'fin': .5},
 'RP-11': {'pd': 1.5, 'ath': .5}, 'RP-12': {'thr': 1.5, 'rd': .5}, 'RP-13': {'hus': 1.5, 'iq': 1}, 'RP-14': {'iq': 1.5, 'usg': -.5}, 'RP-15': {'ath': 2, 'iq': -1}, 'RP-16': {'usg': 2, 'ast': -.5},
 'RP-17': {'ath': 1.5, 'hnd': 1, 'ast': 1, 'thr': -.5}, 'RP-18': {'mid': 1.5, 'fin': .5, 'usg': 1, 'ath': -1}}
CENTERS = {'SS-06', 'SS-11', 'SS-12', 'AS-09', 'AS-13', 'AS-18', 'AS-17', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12'}
BIGS = {'AS-03', 'AS-09', 'AS-13', 'AS-18', 'AS-17', 'AS-19', 'SS-04', 'SS-06', 'SS-11', 'SS-12', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12'}
GUARDS = {'SS-02', 'SS-07', 'SS-10', 'SS-13', 'AS-02', 'AS-07', 'AS-14', 'RP-02', 'RP-07', 'RP-14', 'RP-16', 'RP-17', 'RP-18'}
SGS = {'AS-11', 'AS-12', 'AS-16', 'SS-09', 'RP-06', 'RP-08', 'RP-11', 'RP-15'}
def pos_of(c): return 'C' if c in CENTERS else 'PF' if c in BIGS else 'PG' if c in GUARDS else 'SG' if c in SGS else 'SF'
# 아키타입별 주 포지션(룰_드래프트 아키타입 전체 목록 표, 2026-12-12) — 실제 선수는 자기 포지션이 들어간 코드 중에서 고른다
ARCH_POS = {'SS-01': 'SG/SF', 'SS-02': 'PG', 'SS-03': 'PF/SF/PG', 'SS-04': 'SF/PF/C', 'SS-06': 'C/PF', 'SS-07': 'SF/SG', 'SS-08': 'SF/PF', 'SS-09': 'PG/SG',
            'SS-10': 'SG/PG', 'SS-11': 'PF/C', 'SS-12': 'C/PF', 'SS-13': 'PG/SF/PF/C', 'SS-14': 'SG/SF/PG', 'SS-15': 'SF/PF/SG',
            'AS-01': 'SG/SF', 'AS-02': 'PG', 'AS-03': 'PF/C', 'AS-04': 'SG/SF', 'AS-05': 'SG/SF', 'AS-06': 'SF/PF', 'AS-07': 'PG', 'AS-08': 'SF/PF', 'AS-09': 'C/PF',
            'AS-10': 'SF/PF', 'AS-11': 'SG/PG', 'AS-12': 'SG/SF', 'AS-13': 'PF/C', 'AS-14': 'PG/SG', 'AS-16': 'PG/SG/SF', 'AS-17': 'C/PF', 'AS-18': 'C/PF', 'AS-19': 'PF/C',
            'RP-01': 'SG/SF', 'RP-02': 'PG', 'RP-03': 'PF/C', 'RP-04': 'SG/SF', 'RP-05': 'PF/C', 'RP-06': 'SG/SF', 'RP-07': 'SG/PG', 'RP-08': 'SG/SF', 'RP-09': 'PF/C',
            'RP-10': 'PF/C', 'RP-11': 'PG/SG', 'RP-12': 'C', 'RP-13': 'SF/PF', 'RP-14': 'PG/SG/SF', 'RP-15': 'SG/SF/PF', 'RP-16': 'SG/PG/SF', 'RP-17': 'PG/SG', 'RP-18': 'PG/SG'}
ARCH_POS = {k: set(v.split('/')) for k, v in ARCH_POS.items()}
COMPAT = {'PG': {'PG', 'SG'}, 'SG': {'SG', 'PG', 'SF'}, 'SF': {'SF', 'SG'}, 'PF': {'PF', 'SF', 'C'}, 'C': {'C', 'PF'}}
FB = {'PG': {'SS': 'SS-02', 'AS': 'AS-02', 'RP': 'RP-02'}, 'SG': {'SS': 'SS-09', 'AS': 'AS-12', 'RP': 'RP-06'}, 'SF': {'SS': 'SS-08', 'AS': 'AS-01', 'RP': 'RP-01'},
      'PF': {'SS': 'SS-04', 'AS': 'AS-03', 'RP': 'RP-05'}, 'C': {'SS': 'SS-11', 'AS': 'AS-09', 'RP': 'RP-10'}}
FS = [feats(R[k].get('attrs0', R[k]['attrs']), R[k]['tend']) for k in R]
MU = {f: sum(x[f] for x in FS) / len(FS) for f in FS[0]}; SD = {f: (sum((x[f] - MU[f]) ** 2 for x in FS) / len(FS)) ** .5 or 1 for f in FS[0]}
SCORES = {}   # 선수별 후보 점수(빈 아키타입 채우기용)
YOUNG_ONLY = {'RP-15'}   # 미완의 운동능력은 22세 이하만(2026-12-12)
def tier(o): return 'SS' if o >= 86 else 'AS' if o >= 77 else 'RP'
def arch_of(rr, pos, est, age=25):
    tr = tier(est); pos = pos if pos in COMPAT else {'G': 'SG', 'G-F': 'SG', 'F-G': 'SF', 'F': 'SF', 'F-C': 'PF', 'C-F': 'C'}.get(pos, 'SF')
    if not rr: return FB[pos][tr], None
    f = feats(rr.get('attrs0', rr['attrs']), rr['tend']); z = {k: (f[k] - MU[k]) / SD[k] for k in f}   # 아키타입은 신체 상한 전 능력치로(체격이 아키타입·OVR 경로에 닿지 않게, 2026-12-19 사용자 규칙)
    sc = sorted(((sum(w * z[k] for k, w in W[c].items()) / sum(abs(w) for w in W[c].values()), c) for c in W if c.startswith(tr) and pos in ARCH_POS[c] and not (c in YOUNG_ONLY and age > 22)), reverse=True)
    SCORES[id(rr)] = sc
    return (sc[0][1], sc[1][1] if len(sc) > 1 and sc[0][0] - sc[1][0] < .15 else None) if sc else (FB[pos][tr], None)

def mainpos(p): return p.split('/')[0].strip() if p else 'SF'
POSN = ['PG', 'SG', 'SF', 'PF', 'C']
POS_LOG = []
def realpos(rr, listed, name):
    """실제 뛴 포지션(출전 시간 비율 최다) → 주 포지션, 20% 이상인 두 번째 → 부 포지션. 기록이 없으면 명단 표기."""
    pp = rr.get('pp') if rr else None
    if not pp: return listed, listed
    o = sorted(range(5), key=lambda i: -pp[i])
    if listed in POSN and pp[POSN.index(listed)] >= pp[o[0]] - 5: o.remove(POSN.index(listed)); o.insert(0, POSN.index(listed))   # 거의 반반이면 명단 표기 유지
    p1 = POSN[o[0]]
    p2 = POSN[o[1]] if pp[o[1]] >= 20 else None
    if p1 != listed: POS_LOG.append((name, listed, p1, pp))
    return p1, p1 + ('/' + p2 if p2 else '')
def conv(p, team):
    k = nn(p['name']); rr = R.get(k); c = p['contract']; typ = c['type']
    sal = [round(x / 1e6, 3) for x in c['salaries']] or [0]
    has = rr is not None and rr['mp'] >= MIN_MP; dr = p.get('draft') or {}
    if has: est, src = stat_est(rr, p['age']), 'stats'
    elif typ == 'twoway': est, src = 63 - .5 * max(0, p['age'] - 22), 'twoway'
    elif typ == 'rookie' and dr.get('round') == 1 and dr.get('pick'): est, src = clamp(76 - .22 * (dr['pick'] - 1) - 1.0 * (p['age'] - 19), 62, 77), 'draft'
    else: est, src = clamp(inv_fv(sal[0]), 64, 82), 'salary'
    pos, pos2 = realpos(rr if has else None, mainpos(p.get('pos')), p['name']); a1, a2 = arch_of(rr if has else None, pos, est, p['age'])
    opts = [[o['season'] - 2027, o['kind']] for o in c.get('options', [])]
    out = {'n': p['name'], 'pos': pos, 'pos2': pos2, 'posL': p.get('pos'), 'age': p['age'], 'born': p.get('born'), 'ht': p.get('ht'), 'wt': p.get('wt'), 'cty': p.get('country'), 'cc': p.get('countryCode'),
           'col': p.get('college'), 'yos': p.get('yos'), 'num': p.get('number'), 'dr': [dr.get('year'), dr.get('round'), dr.get('pick')] if dr else None, 'sal': sal, 'opt': opts, 'ty': typ,
           'ng': c.get('notGuaranteed', []), 'inj': p.get('injury'), 'est': round(est, 1), 'src': src, 'a': a1, 'a2': a2, 'bbr': p.get('bbr'), **bio_fields(BIO['roster'].get(p['name'], {})), **tr_fields(p['name'])}
    if has and id(rr) in SCORES: out['_sc'] = SCORES[id(rr)]
    if rr:
        out['mp'] = rr['mp']; out['g'] = rr['g']; out['ss'] = rr['seasons']; out['usg'] = round(rr['tend']['usg'] / 100, 3); out['ts'] = rr['basis']['ts']
        out['b'] = {k: rr['basis'][k] for k in ('pts', 'trb', 'ast', 'ts', 'usg', 'bpm', 'per', 'fg3') if k in rr['basis']}
        out.update(rt_fields(rr))
        if rr.get('sk'): out['sk'] = rr['sk']
        if rr.get('athS'): out['athS'] = rr['athS']
        if rr.get('dur'): out['dur'] = rr['dur']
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
# 빈 아키타입 채우기(2026-12-12): 기록 기반 로스터 선수 중 아무도 없는 코드는, 그 코드 점수가 자기 1순위와 가장 가까운 선수(1순위 코드에 2명 이상 남을 때)로 옮긴다
ROS = [p for t in teams.values() for p in t['players']]
while True:
    cnt = collections.Counter(p['a'] for p in ROS); empty = [c for c in W if cnt[c] == 0]; best = None
    for c in empty:
        for p in ROS:
            sc = p.get('_sc'); d = dict((k, v) for v, k in sc) if sc else {}
            if c not in d or cnt[p['a']] < 2: continue
            gap = sc[0][0] - d[c]
            if best is None or gap < best[0]: best = (gap, c, p)
    if not best: break
    gap, c, p = best; print('fill', c, '<-', p['n'], p['a'], 'gap %.2f' % gap); p['a2'] = p['a']; p['a'] = c
for t in teams.values():
    for p in t['players']: p.pop('_sc', None)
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
# ESPN 2026-27 연봉표 대조(2026-12-14): Basketball-Reference는 2026년 새 계약을 '총액'만 보여 주어 원자료가 해마다 같은 폭으로 오르도록 나눠 두었다.
# 2026년에 맺은 계약(연도별 액수가 같은 폭)과 최저 연봉 추정치(salEst)는 ESPN의 실제 2026-27 연봉을 첫해로 쓰고, 총액은 유지한 채 남은 해를 같은 폭으로 다시 나눈다.
# 같은 선수가 ESPN 표에 두 번 나오면(액수 다름) 건드리지 않는다. 투웨이는 일반 캡 밖이라 제외.
ESPN = json.load(open(os.path.join(D, '../source/espn_salary_2026-27.json'), encoding='utf-8'))
_E = collections.defaultdict(set)
for _n, _tm, _a in ESPN['rows']: _E[(nn(_n), _tm)].add(_a)
ESPN_FIX = []
_RAW = {nn(x['name']): x['contract'].get('raw', '') for _, x in allp}
_NEW26 = lambda n: bool(re.search(r'Signed \d+-yr/\$[\d.]+M [^.]*2026', _RAW.get(nn(n), '')))
for ab, t in teams.items():
    for p in t['players']:
        if p['ty'] == 'twoway': continue
        e = _E.get((nn(p['n']), ab))
        if not e or len(e) != 1: continue
        e = next(iter(e)) / 1e6; old = p['sal'][:]; n = len(old)
        if abs(old[0] - e) / e < .03: continue
        even = n >= 2 and _NEW26(p['n']) and all(abs((old[i + 1] - old[i]) - (old[1] - old[0])) < .01 for i in range(n - 1))
        raw = p.get('salEst') or ''
        if not (p.get('salEst') or even): continue
        tot = sum(old)
        if p.get('salEst') or n == 1: new = [round(e, 3)] + old[1:]
        else:
            d = (n * e - tot) / (n * (n - 1) / 2); new = [round(e - i * d, 3) for i in range(n)]
            if min(new) < .5 * e: continue   # 총액과 ESPN 첫해가 맞지 않는 계약(부분 시즌 등)은 그대로 둔다
        p['sal'] = new; p.pop('salEst', None); p['salSrc'] = 'ESPN 2026-27 연봉표(2026-12) 첫해 반영' + ('' if n == 1 else ', 총액 유지')
        if t.get('payroll') is not None: t['payroll'] = round(t['payroll'] + (new[0] - old[0]) * 1e6)
        ESPN_FIX.append((ab, p['n'], old, new)); print('espn', ab, p['n'], old, '->', new)
ros = {nn(p['name']) for _, p in allp}
fa = []
for k, rr in R.items():
    if k in ros or rr['mp'] < MIN_MP or rr['age'] >= 37 or not (set(rr['seasons']) & {'2026', '2027'}): continue
    b = BIO['fa'].get(rr['name'], {}); age = season_age(b['bd']) if b.get('bd') else int(rr['age'])   # 원자료 나이는 한 시즌 전(2025-26) 값 → 생년월일로 2026-27 시즌 나이
    est = stat_est(rr, age); pos, pos2 = realpos(rr, mainpos(rr.get('pos', 'SF')).split('-')[0], rr['name']); a1, a2 = arch_of(rr, pos, est, age)
    fa.append({'n': rr['name'], 'pos': pos, 'pos2': pos2, 'age': age, 'ht': b.get('ht'), 'wt': b.get('wt'), 'bbr': b.get('bbr'), **bio_fields(b), **tr_fields(rr['name']), 'est': round(est, 1), 'src': 'stats', 'a': a1, 'a2': a2, 'mp': rr['mp'], 'g': rr['g'], 'ss': rr['seasons'],
               'usg': round(rr['tend']['usg'] / 100, 3), 'ts': rr['basis']['ts'], 'b': {x: rr['basis'][x] for x in ('pts', 'trb', 'ast', 'ts', 'usg', 'bpm', 'per', 'fg3') if x in rr['basis']}, 'ty': 'fa', **rt_fields(rr), **({'sk': rr['sk']} if rr.get('sk') else {}), **({'athS': rr['athS']} if rr.get('athS') else {}), **({'dur': rr['dur']} if rr.get('dur') else {})})
meta = {'roster_source': S['source'], 'ratings_source': 'Basketball-Reference NBA_2025~2027 + NBA.com 트래킹·허슬·수비·플레이타입·LEBRON + 컴바인 실측(데뷔 기준값, 나이 하락 반영) — data/tools/build_ratings2.py, 2026-12-19 재구성',
        'est_method': '공개 추정 OVR: 기록 영향력 점수(LEBRON·BPM·WS/48·출전·사용률) 순위→엔진 분포 분위수 매핑(COVER=%.3f) + 나이 보정 0.5×정본 성장표, 기록 부족은 지명순위/연봉(FV 역함수)/투웨이 규칙 — data/README.md 참조' % COVER,
        'fa_note': '로스터에 없는 최근(2026·2027 시즌 기록) 선수를 FA로 둔다. 실제 계약·은퇴 여부는 확인하지 않았다(소속 미확인).',
        'cap2027': S.get('cap2027'), 'pickDeals': S.get('pickDeals'), 'built_by': 'data/tools/build_real_league.py'}
# 아키타입별 신체 분포(2026-12-19, 사용자: 드래프트 후보 신체는 아키타입별로 생성 + 가끔 돌연변이·포지션 틀을 깨는 선수):
# 실제 로스터·FA 선수(아키타입 a)의 등록 키·몸무게·(윙스팬 − 키, 컴바인·실측만) 평균·표준편차. 인원이 적은 아키타입은 같은 포지션군(가드·윙·빅) 값으로 n/(n+10) 수축.
# 개인차는 실제 선수의 아키타입 대비 z점수 묶음(키·몸무게·윙스팬 차 함께)에서 하나를 뽑는다 → 돌연변이(|z| ≥ 2)의 빈도·상관이 실제 그대로.
import statistics as _st
_GRP = lambda c: 'B' if c in BIGS or c in CENTERS else 'G' if c in GUARDS or c in SGS else 'W'
_rows = []
for _t in teams.values():
    for _p in _t['players']: _rows.append((_p['a'], _p.get('ht'), _p.get('wt'), _p.get('ws') if _p.get('wsS') in ('cmb', 'meas') else None))
for _p in fa: _rows.append((_p['a'], _p.get('ht'), _p.get('wt'), _p.get('ws') if _p.get('wsS') in ('cmb', 'meas') else None))
def _ms(v): return (_st.mean(v), _st.pstdev(v)) if len(v) >= 2 else (None, None)
_byA, _byG = collections.defaultdict(list), collections.defaultdict(list)
for _r in _rows:
    if _r[1]: _byA[_r[0]].append(_r); _byG[_GRP(_r[0])].append(_r)
def _stat(L, i, d=False):
    v = [(r[3] - r[1]) if d else r[i] for r in L if (r[3] and r[1]) or (not d and r[i])]
    return len(v), _ms(v)
ARCHB = {}
for _c in W:
    g = _byG[_GRP(_c)]; out = []
    for i, d in ((1, False), (2, False), (3, True)):
        n, (m, sd) = _stat(_byA.get(_c, []), i, d); _, (gm, gsd) = _stat(g, i, d); k = n / (n + 10) if m is not None else 0
        out += [round(k * (m or 0) + (1 - k) * gm, 1), round(k * (sd or 0) + (1 - k) * gsd, 2)]
    ARCHB[_c] = out
_Z = []
for _r in _rows:
    b = ARCHB.get(_r[0])
    if not (b and _r[1] and _r[2]): continue
    zd = round(((_r[3] - _r[1]) - b[4]) / max(.5, b[5]), 2) if _r[3] else None
    _Z.append([round((_r[1] - b[0]) / max(.5, b[1]), 2), round((_r[2] - b[2]) / max(.5, b[3]), 2), zd])
print('archbody', len(ARCHB), 'z rows', len(_Z), 'ht |z|>=2', sum(abs(z[0]) >= 2 for z in _Z), 'ws |z|>=2', sum(z[2] is not None and abs(z[2]) >= 2 for z in _Z), 'with ws', sum(z[2] is not None for z in _Z))
meta['archBody'] = {'cols': 'ht, sd, wt, sd, ws-ht, sd', 'by': ARCHB, 'z': _Z}
js = '// 자동 생성: data/tools/build_real_league.py — 직접 수정하지 말 것\nconst REALDATA = ' + json.dumps({'meta': meta, 'teams': teams, 'fa': fa, 'd27': {k: {x: v[x] for x in ('bd', 'ht', 'ws', 'wsS', 'bf') if v.get(x)} for k, v in BIO['d27'].items()}}, ensure_ascii=False, separators=(',', ':')) + ';\nif (typeof module !== \'undefined\') module.exports = REALDATA;\n'
open(os.path.join(ROOT, 'web/realdata.js'), 'w', encoding='utf-8').write(js)
# 요약
est_all = sorted([p['est'] for t in teams.values() for p in t['players'] if p['ty'] != 'twoway'], reverse=True)
print('size caps', sorted(SIZE_LOG.items()))
print('COVER', round(COVER, 3), 'players', len(allp), 'fa', len(fa), 'bytes', len(js))
print('src', collections.Counter(p['src'] for t in teams.values() for p in t['players']))
print('top', est_all[:8], '84+', sum(x >= 84 for x in est_all), '78+', sum(x >= 78 for x in est_all), 'median', est_all[len(est_all) // 2])
top = sorted(((p['est'], p['n'], t, p['a']) for t, d in teams.items() for p in d['players']), reverse=True)[:15]; print(top)
print(collections.Counter(p['a'] for t in teams.values() for p in t['players']).most_common(12))

print('position changes', len(POS_LOG)); json.dump(POS_LOG, open('/tmp/work/poslog.json', 'w'), ensure_ascii=False)
