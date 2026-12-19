#!/usr/bin/env python3
"""세부 능력치 30종 재구성 (2026-12-19, 사용자: "능력치 성향 다시 구성", "운동능력이랑 히든도 다시 조사해")

원자료
  B-Ref(sumitrodatta/bball-reference-datasets): Player Totals · Advanced · Per 100 · Player Shooting · Player Play By Play, 2024-25~2026-27
  NBA.com 트래킹·허슬·수비·플레이타입·LEBRON: source/ext/tracking_2026-12-19.json (build_tracking.py)
  NBA 드래프트 컴바인 운동능력 실측: 2009~2017(공개 정리본 nba_draft_combine_all_years.csv) + 2018·2019·2022(NBA.com, source/ext/combine_drills_nbacom_2018_2022.csv)
시즌 가중: 2024-25 0.6 · 2025-26 1.0 · 2026-27 1.5 × 출전분 (기존 능력치 원자료와 같음)

방법
  1) 능력치마다 실제 기록 지표 몇 개를 리그 z점수로 묶는다(아래 F). 표본이 적으면 0 쪽으로 줄인다(출전분 / (출전분 + 600)).
  2) 운동능력(스피드·가속·횡이동·점프)은 컴바인 실측을 '데뷔 나이 기준값'으로만 쓰고, 지금 나이까지 실제 운동능력 하락 곡선으로 옮긴 뒤
     최근 시즌 경기 지표(속공 공격 수·드라이브·드라이브 자유투·덩크·림 시도 중 덩크 비율·블록·디플렉션·스틸, 같은 포지션 묶음 안에서 비교)와 섞는다.
     트래킹 평균 이동 속도는 공격 쪽만 쓴다(0.2~0.3): 수비 이동 속도는 스타가 힘을 아껴 낮게 나와 운동능력이 아니라 역할·노력을 잰다. 컴바인 뒤 시간이 지날수록 경기 지표 비중이 커진다.
     컴바인 기록이 없으면 경기 지표 + 나이 곡선만 쓰고 'est'로 표시한다.
  3) 힘은 체중·키를 쓰지 않고 경기 지표(앤드원·슈팅 파울 유도·포스트업·박스아웃·드라이브 자유투)로만 정한다(체격은 OVR에 넣지 않는다는 원칙).
  4) z점수 → 능력치는 기존 능력치 분포의 같은 분위로 옮긴다(엔진이 기대하는 척도 유지, 순서만 실제 근거로 바꿈).
사용: python3 build_ratings2.py <bbr Data 폴더> <combine_all_years.csv> <출력 json>
"""
import csv, json, sys, math, collections, statistics as st, unicodedata, re, os

BBR, CMB_OLD, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'source')
W = {'2025': .6, '2026': 1.0, '2027': 1.5}
AT = ['three','mid','ft','close','layup','dunk','sdunk','hook','postc','pass','handle','spdball','offball','perim','lat','diq','intd','blk','stl','spd','acc','vert','str','sta','hus','biq','siq','clutch','oreb','dreb']


def fl(x):
    try:
        v = float(x); return v if v == v else None
    except (TypeError, ValueError):
        return None


def rows(name):
    best = {}
    for r in csv.DictReader(open(f'{BBR}/{name}.csv', encoding='utf-8')):
        if r.get('lg') != 'NBA' or r['season'] not in W: continue
        k = (r['player_id'], r['season']); g = fl(r['g']) or 0
        if k not in best or g > (fl(best[k]['g']) or 0): best[k] = r   # 이적 시즌은 합계 줄(경기 수가 가장 많은 줄)
    return best


TOT, ADV, SHO, PBP, P100 = rows('Player Totals'), rows('Advanced'), rows('Player Shooting'), rows('Player Play By Play'), rows('Per 100 Poss')
TRK = json.load(open(os.path.join(SRC, 'ext', 'tracking_2026-12-19.json')))['p']

# ── 포지션: B-Ref 플레이바이플레이의 포지션별 출전 시간 비율(시즌 가중 × 출전 시간) ──
POSN = ['PG', 'SG', 'SF', 'PF', 'C']
PP = {}
for (pid, s), r in PBP.items():
    mp = fl(r['mp']) or 0
    if mp <= 0: continue
    v = [fl(r[k + '_percent']) or 0 for k in ('pg', 'sg', 'sf', 'pf', 'c')]
    if sum(v) <= 0: continue
    d = PP.setdefault(pid, [0.0] * 6)
    for i in range(5): d[i] += v[i] * mp * W[s]
    d[5] += mp
PPCT = {pid: ([round(x / sum(d[:5]) * 100) for x in d[:5]], round(d[5])) for pid, d in PP.items() if sum(d[:5]) > 0}

# ── 선수별 가중 합 ──
P = collections.defaultdict(lambda: collections.defaultdict(float))
GRP = {}
for (pid, s), r in TOT.items():
    mp = fl(r['mp']) or 0
    if mp <= 0: continue
    w = W[s]; d = P[pid]; d['mp'] += mp * w; d['mp25'] += mp if s == '2025' else 0; d['g'] += (fl(r['g']) or 0) * w; d['raw_mp'] += mp; d['raw_g'] += fl(r['g']) or 0
    d['age'] = max(d['age'], fl(r['age']) or 0)
    if s >= d.get('_ps', ''): d['_ps'] = s; GRP[pid] = 'G' if r['pos'][:2] in ('PG', 'SG') else 'W' if r['pos'][:2] == 'SF' else 'B'
    for c in ('fg','fga','x3p','x3pa','x2p','x2pa','ft','fta','orb','drb','ast','stl','blk','tov','pf','pts'):
        d[c] += (fl(r[c]) or 0) * w
    a = ADV.get((pid, s))
    if a:
        for c in ('orb_percent','drb_percent','ast_percent','stl_percent','blk_percent','tov_percent','usg_percent','ts_percent','ows','dws','obpm','dbpm','bpm'):
            v = fl(a[c])
            if v is not None: d['A_' + c] += v * mp * w
        d['A_w'] += mp * w
    sh = SHO.get((pid, s))
    if sh:
        fga = fl(r['fga']) or 0
        for z in ('x0_3','x3_10','x10_16','x16_3p'):
            pa, pc = fl(sh[f'percent_fga_from_{z}_range']), fl(sh[f'fg_percent_from_{z}_range'])
            if pa is None: continue
            att = pa * fga; d[f'Z{z}_a'] += att * w
            if pc is not None: d[f'Z{z}_m'] += pc * att * w
        dk = fl(sh['num_of_dunks']) or 0; d['dunks'] += dk * w
        c3a = (fl(sh['percent_corner_3s_of_3pa']) or 0) * (fl(r['x3pa']) or 0); c3p = fl(sh['corner_3_point_percent'])
        d['c3a'] += c3a * w
        if c3p is not None: d['c3m'] += c3p * c3a * w
        for c in ('percent_assisted_x2p_fg','percent_assisted_x3p_fg','percent_corner_3s_of_3pa'):
            v = fl(sh[c])
            if v is not None: d['S_' + c] += v * mp * w
        d['S_w'] += mp * w
    pb = PBP.get((pid, s))
    if pb:
        for c in ('bad_pass_turnover','lost_ball_turnover','shooting_foul_drawn','offensive_foul_drawn','and1','points_generated_by_assists','offensive_foul_committed','shooting_foul_committed'):
            d['B_' + c] += (fl(pb[c]) or 0) * w
        for c in ('on_court_plus_minus_per_100_poss','net_plus_minus_per_100_poss'):
            v = fl(pb[c])
            if v is not None: d['B_' + c] += v * mp * w
        d['B_w'] += mp * w
for pid, (pc, mpp) in PPCT.items():   # 실제 뛴 포지션이 있으면 그걸로 묶음(명단 표기보다 우선)
    if mpp >= 200 and pid in GRP:
        top = POSN[max(range(5), key=lambda i: pc[i])]; GRP[pid] = 'G' if top in ('PG', 'SG') else 'W' if top == 'SF' else 'B'


def per36(d, c): return d[c] / d['mp'] * 36 if d['mp'] else None
def avgA(d, c, pre='A_'): return d[pre + c] / d[pre + 'w'] if d.get(pre + 'w') else None
def shrink(m, a, prior, k): return (m + prior * k) / (a + k) if a + k > 0 else prior


def zone(d, z, prior, k=80):
    a = d[f'Z{z}_a']; return shrink(d[f'Z{z}_m'], a, prior, k)


# ── 원시 지표 ──
F = {}
for pid, d in P.items():
    if d['mp'] < 150 * .6: continue
    t = TRK.get(pid, {})
    m = d['mp']; age = d['age']
    x = {}
    x['p3'] = shrink(d['x3p'], d['x3pa'], .355 * 1, 120); x['v3'] = math.log1p(per36(d, 'x3pa'))
    x['ftp'] = shrink(d['ft'], d['fta'], .77, 40); x['vft'] = math.log1p(per36(d, 'fta'))
    x['p_mid'] = (zone(d, 'x10_16', .42) + zone(d, 'x16_3p', .40)) / 2; x['v_mid'] = math.log1p((d['Zx10_16_a'] + d['Zx16_3p_a']) / m * 36)
    x['p_cl'] = zone(d, 'x3_10', .43); x['v_cl'] = math.log1p(d['Zx3_10_a'] / m * 36)
    ra, rm = d['Zx0_3_a'], d['Zx0_3_m']; dk = d['dunks']
    x['p_lay'] = shrink(max(0, rm - dk), max(1, ra - dk), .60, 60); x['v_rim'] = math.log1p(ra / m * 36)
    x['dk36'] = math.log1p(dk / m * 36); x['and1'] = math.log1p(d['B_and1'] / m * 36)
    x['sfd'] = math.log1p(d['B_shooting_foul_drawn'] / m * 36)
    for c in ('orb_percent','drb_percent','ast_percent','stl_percent','blk_percent','tov_percent','usg_percent','ts_percent','obpm','dbpm'):
        x[c] = avgA(d, c)
    x['dws48'] = d['A_dws'] / (d['mp'] / .6) * 48 if d['mp'] else 0   # A_dws는 시즌 합 × 출전분 가중이라 대략값
    x['pf100'] = d['pf'] / m * 36
    x['bad'] = d['B_bad_pass_turnover'] / max(1, d['ast'] + d['B_bad_pass_turnover'])
    x['lost'] = d['B_lost_ball_turnover'] / m * 36
    x['offf'] = d['B_offensive_foul_committed'] / m * 36
    x['onoff'] = avgA(d, 'net_plus_minus_per_100_poss', 'B_') or 0
    x['astd2'] = avgA(d, 'percent_assisted_x2p_fg', 'S_'); x['astd3'] = avgA(d, 'percent_assisted_x3p_fg', 'S_')
    x['mpg'] = d['raw_mp'] / max(1, d['raw_g']); x['gshare'] = d['raw_g'] / 3   # 3시즌 경기 수(올 시즌 진행 중)
    x['rim_share'] = ra / max(1, d['fga']); x['three_share'] = d['x3pa'] / max(1, d['fga']); x['long2'] = d['Zx16_3p_a'] / max(1, d['fga'])
    x['ast_tov'] = math.log((d['ast'] + 5) / (d['tov'] + 5))
    # 트래킹
    def tg(k, i, dflt=None):
        v = t.get(k); return v[i] if v and len(v) > i and v[i] is not None else dflt
    x['drv'] = math.log1p(tg('dr', 0, 0)); x['drv_fg'] = tg('dr', 1); x['drv_fta'] = tg('dr', 4); x['drv_pass'] = tg('dr', 2)
    x['cs_a'] = math.log1p(tg('cs', 0, 0)); x['cs_p3'] = tg('cs', 2); x['cs_3a'] = tg('cs', 4, 0)
    x['pu_a'] = math.log1p(tg('pu', 0, 0)); x['pu_p3'] = tg('pu', 2); x['pu_3a'] = tg('pu', 5, 0)
    pf, p3a, p3, pfg = tg('pu', 0, 0), tg('pu', 1, 0), tg('pu', 2), tg('pu', 4)
    x['pu_p2'] = (pfg * pf - (p3 or 0) * p3a) / (pf - p3a) if pfg is not None and pf - p3a > .3 else None
    x['post'] = math.log1p(tg('po', 0, 0)); x['post_ppt'] = tg('po', 1); x['post_fg'] = tg('po', 2)
    x['paint_fg'] = tg('pn', 2)
    x['top'] = math.log1p(tg('to', 1, 0)); x['touch'] = math.log1p(tg('to', 0, 0))
    x['potast'] = math.log1p(tg('pa', 1, 0)); x['apc'] = math.log1p(tg('pa', 2, 0)); x['prec'] = math.log1p(tg('pa', 4, 0))
    hu = t.get('hu')
    if hu:
        x['con2'], x['con3'], x['defl'], x['chg'], x['scr'], x['loose'], x['obox'], x['dbox'], x['miles'] = hu
    sp = t.get('sp')
    if sp: x['sp_off'], x['sp_def'] = sp[0], sp[1]
    dfv = t.get('df'); x['dfg_diff'] = dfv[1] if dfv else None; x['dfg_n'] = dfv[0] * dfv[2] if dfv else 0
    rdv = t.get('rd'); x['rim_diff'] = rdv[1] if rdv else None; x['rim_a'] = rdv[0] if rdv else None; x['rim_n'] = rdv[0] * rdv[2] if rdv else 0
    rav = t.get('ra'); x['rim_onoff'] = rav[0] if rav else None
    lb = t.get('lb'); x['olb'], x['dlb'] = (lb[0], lb[1]) if lb else (None, None)
    pt = t.get('pt', {})
    tot_poss = sum(v[0] for v in pt.values()) or 0
    def share(*ks): return sum(pt[k][0] for k in ks if k in pt) / tot_poss if tot_poss > 30 else None
    def ppp(*ks):
        n = sum(pt[k][0] for k in ks if k in pt); return sum(pt[k][0] * (pt[k][1] or 0) for k in ks if k in pt) / n if n > 15 else None
    x['tr_sh'] = share('Transition'); x['iso_sh'] = share('Isolation'); x['pnr_sh'] = share('PRBallHandler'); x['offb_sh'] = share('Cut', 'OffScreen', 'Handoff')
    x['offb_ppp'] = ppp('Cut', 'OffScreen', 'Handoff', 'Spotup'); x['post_ppp'] = ppp('Postup'); x['iso_ppp'] = ppp('Isolation'); x['pnr_ppp'] = ppp('PRBallHandler')
    for nm_, ks_ in (('spot', ('Spotup',)), ('offs', ('OffScreen',)), ('cut', ('Cut',)), ('putb', ('OffRebound',)), ('roll', ('PRRollMan',)), ('trn', ('Transition',)), ('pnr', ('PRBallHandler',)), ('iso', ('Isolation',)), ('postu', ('Postup',))):
        n_ = sum(pt[k][0] for k in ks_ if k in pt); x[nm_ + '_n'] = n_; x[nm_ + '_ppp'] = ppp(*ks_) if n_ >= 15 else None
    x['tr36'] = math.log1p(x['trn_n'] / d['mp25'] * 36) if d['mp25'] > 300 else None   # 2024-25 속공 공격 수/36분(플레이타입 원자료가 그 시즌만 있음)
    x['dk_rim'] = dk / max(20, ra)   # 림 시도 중 덩크 비율(드라이브가 많아도 점프가 낮으면 레이업)
    x['c3p'] = shrink(d['c3m'], d['c3a'], .38, 40); x['c3n'] = d['c3a'] / .6
    x['rim_fg'] = shrink(rm, ra, .66, 60); x['rim_n'] = ra; x['mid_n'] = d['Zx10_16_a'] + d['Zx16_3p_a']; x['cl_n'] = d['Zx3_10_a']
    x['dk_n'] = dk; x['and1_n'] = d['B_and1']; x['fta_n'] = d['fta']; x['fga_n'] = d['fga']; x['ftr'] = d['fta'] / max(1, d['fga'])
    x['drv36'] = tg('dr', 0, 0); x['cs3n'] = x['cs_3a']; x['pu3n'] = x['pu_3a']; x['pu3a36'] = tg('pu', 1, 0)
    x['ast_tov_pct'] = (x['ast_percent'] or 0) - .5 * (x['tov_percent'] or 0)
    x['cont36'] = (x.get('con2') or 0) + (x.get('con3') or 0) if 'con2' in x else None
    x['box36'] = (x.get('obox') or 0) + (x.get('dbox') or 0) if 'obox' in x else None
    x['iron'] = x['gshare'] * x['mpg'] if x['gshare'] else None
    x['_rel'] = m / (m + 600); x['_mp'] = d['raw_mp']; x['_age'] = age
    F[pid] = x

# 사용률 보정 이동 속도: 공격 이동 속도 ~ 사용률 직선의 잔차(출전 800분+). 기울기는 작지만(사용률 1%p당 −0.0015) 남겨 둔다.
# 평균 이동 속도는 스타(르브론·듀랜트·하든·돈치치·에드워즈)가 일괄 최하위로 나와 '얼마나 뛰나'에 가깝다 → 스피드·가속에서는 비중 0.2로 낮추고 속공·덩크·드라이브(할 수 있는 능력)를 높였다
_sp = [(f['sp_off'], f['usg_percent']) for f in F.values() if f.get('sp_off') is not None and f.get('usg_percent') is not None and f['_mp'] >= 800]
_mx = st.mean(u for _, u in _sp); _my = st.mean(v for v, _ in _sp)
_b = sum((u - _mx) * (v - _my) for v, u in _sp) / sum((u - _mx) ** 2 for _, u in _sp)
for f in F.values():
    f['sp_res'] = f['sp_off'] - (_my + _b * (f['usg_percent'] - _mx)) if f.get('sp_off') is not None and f.get('usg_percent') is not None else None
print('speed~usage slope', round(_b, 4), 'n', len(_sp))

# ── z점수 ──
def zcol(k):
    v = [f[k] for f in F.values() if f.get(k) is not None]
    if len(v) < 30: return {}
    mu, sd = st.mean(v), st.pstdev(v) or 1
    return {pid: (f[k] - mu) / sd for pid, f in F.items() if f.get(k) is not None}
Z = {}
def z(pid, k, sign=1):
    if k not in Z: Z[k] = zcol(k)
    v = Z[k].get(pid); return None if v is None else sign * max(-3, min(3, v))


ZG = {}
def zg(pid, k, sign=1):
    g = GRP.get(pid, 'W')
    if (k, g) not in ZG:
        v = [f[k] for q, f in F.items() if f.get(k) is not None and GRP.get(q) == g]
        if len(v) < 20: ZG[(k, g)] = None
        else:
            mu, sd = st.mean(v), st.pstdev(v) or 1; ZG[(k, g)] = (mu, sd)
    m = ZG[(k, g)]; v = F[pid].get(k)
    if m is None or v is None: return None
    return sign * max(-3, min(3, (v - m[0]) / m[1]))


def comb_g(pid, parts):
    s = tw = 0
    for p in parts:
        k, w = p[0], p[1]; sg = p[2] if len(p) > 2 else 1
        v = zg(pid, k, sg)
        if v is None: continue
        s += v * w; tw += w
    return s / tw * min(1, tw / sum(p[1] for p in parts) + .25) if tw else 0


def comb(pid, parts):
    """parts: [(key, weight[, sign])] — 빈 지표는 빼고 남은 가중으로 다시 나눈다"""
    s = tw = 0
    for p in parts:
        k, w = p[0], p[1]; sg = p[2] if len(p) > 2 else 1
        v = z(pid, k, sg)
        if v is None: continue
        s += v * w; tw += w
    return s / tw * min(1, tw / sum(p[1] for p in parts) + .25) if tw else 0   # 근거가 반 이하면 0 쪽으로


# ── 컴바인(데뷔 기준값) ──
def nm(n):
    n = unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv)\b\.?', '', n))
CMB = {}
CMB_CACHE = os.path.join(SRC, 'ext', 'combine_ath_z_2026-12-19.json')   # 컴바인 z 보관본(원본 정리본이 저장소에 없을 때 쓴다 — 같은 값)
USE_CACHE = not os.path.exists(CMB_OLD)
CC = json.load(open(CMB_CACHE, encoding='utf-8')) if USE_CACHE else None
POS_OLD = {}   # 2009~2017 정리본엔 포지션이 없어 B-Ref 포지션으로
for (pid0, s0), r0 in TOT.items(): POS_OLD[nm(r0['player'])] = r0['pos']
for r in ([] if USE_CACHE else csv.DictReader(open(CMB_OLD, encoding='utf-8'))):
    CMB[nm(r['Player'])] = {'pos': POS_OLD.get(nm(r['Player'])), 'y': int(r['Year']), 'lane': fl(r['Agility']), 'sprint': fl(r['Sprint']), 'mvert': fl(r['Vertical (Max)']), 'svert': fl(r['Vertical (No Step)'])}
for r in ([] if USE_CACHE else csv.DictReader((l for l in open(os.path.join(SRC, 'ext', 'combine_drills_nbacom_2018_2022.csv'), encoding='utf-8') if not l.startswith('#')))):
    CMB[nm(r['name'])] = {'pos': r['pos'], 'y': int(r['year']), 'lane': fl(r['lane']), 'sprint': fl(r['sprint']), 'mvert': fl(r['mvert']), 'svert': fl(r['svert']), 'shuttle': fl(r['shuttle'])}
CZ = {}
for k, sg in (('lane', -1), ('sprint', -1), ('mvert', 1), ('svert', 1), ('shuttle', -1)):
    v = [c[k] for c in CMB.values() if c.get(k)]
    mu, sd = (st.mean(v), st.pstdev(v)) if v else (0, 1)
    CZ[k] = (mu, sd, sg)
def cz(c, k):
    if not c.get(k): return None
    mu, sd, sg = CZ[k]; return sg * (c[k] - mu) / sd


def _cpos(c):
    p = (c.get('pos') or '')[:2]
    return 'G' if p in ('PG', 'SG') else 'W' if p in ('SF',) else 'B' if p in ('PF', 'C', 'C-') else None
POSOFF = {g: {} for g in 'GWB'}
for k, tests in (('spd', ['sprint']), ('acc', ['lane', 'shuttle']), ('lat', ['lane', 'shuttle']), ('vert', ['mvert', 'svert'])):
    for g in 'GWB':
        v = [st.mean(x) for c in CMB.values() if _cpos(c) == g for x in [[cz(c, t) for t in tests if cz(c, t) is not None]] if x]
        POSOFF[g][k] = round(st.mean(v), 3) if v else 0
if USE_CACHE: POSOFF = CC['posoff']
print('posoff', POSOFF)


def age_ath(a):
    """운동능력 나이 곡선(리그 z 단위 누적): 23세까지 조금 오르고 27세까지 유지, 28~31세 해마다 −0.10, 32세부터 −0.18 (스프린트·점프 실측 연구의 하락 폭을 리그 분포로 옮긴 설계값)"""
    v = 0
    for y in range(19, int(a)):
        v += .06 if y < 23 else 0 if y < 27 else -.10 if y < 31 else -.18
    return v


# 이름 대응: B-Ref id ↔ 이름(로스터 원자료)
NAME = {}
for (pid, s), r in TOT.items(): NAME[pid] = r['player']

OUTD = {}
for pid, f in F.items():
    age = f['_age']; rel = f['_rel']
    c = CMB.get(nm(NAME.get(pid, ''))) if not USE_CACHE else CC['p'].get(pid)
    cage = None
    if c and USE_CACHE: cage = c['age']
    elif c:
        # 컴바인 나이 ≈ 지금 나이 − (현재 시즌 2027 − 컴바인 해) + 0.3 (6월 측정, 시즌 나이는 2월 1일 기준)
        cage = age - (2027 - c['y']) + .3
    ath = {}
    g = GRP.get(pid, 'W')
    perf = {   # 같은 포지션 묶음 안에서 비교(덩크·블록은 빅맨이 많은 게 당연하므로) + 포지션 평균 차(컴바인 실측의 포지션별 평균)
        'spd': POSOFF[g]['spd'] + comb_g(pid, [('tr36', .5), ('sp_res', .35), ('stl_percent', .15)]),   # 2026-12-20 겹침 정리: 최고 속도 = 속공 빈도·이동 속도(가속과 같은 지표를 나눠 쓰지 않음)
        'acc': POSOFF[g]['acc'] + comb_g(pid, [('drv', .3), ('drv_fta', .25), ('drv_fg', .1), ('dk36', .15), ('sp_res', .1), ('stl_percent', .1)]),   # 첫걸음 = 드라이브 빈도·드라이브 자유투·마무리
        'lat': POSOFF[g]['lat'] + comb_g(pid, [('defl', .1), ('stl_percent', .1), ('con3', .1), ('dfg_diff', .2, -1), ('sp_res', .3), ('dlb', .2)]),
        'vert': POSOFF[g]['vert'] + comb_g(pid, [('dk36', .4), ('dk_rim', .1), ('blk_percent', .15), ('orb_percent', .2), ('tr36', .15)]),
    }
    cmbz = None
    if c and USE_CACHE: cmbz = {k: c[k] for k in ('spd', 'acc', 'lat', 'vert')}
    elif c:
        cmbz = {'spd': cz(c, 'sprint'), 'acc': (lambda a, b: a if b is None else b if a is None else (a + b) / 2)(cz(c, 'lane'), cz(c, 'shuttle')),
                'lat': (lambda a, b: a if b is None else b if a is None else (a + b) / 2)(cz(c, 'lane'), cz(c, 'shuttle')), 'vert': (lambda a, b: a if b is None else b if a is None else .7 * a + .3 * b)(cz(c, 'mvert'), cz(c, 'svert'))}
    src = {}
    for k in ('spd', 'acc', 'lat', 'vert'):
        p = perf[k] * rel   # 경기 지표(표본 신뢰도 반영)
        a_now = age_ath(age)
        if cmbz and cmbz[k] is not None:
            yrs = max(0, age - cage)
            wc = max(.1, .65 - .06 * yrs) * (.5 + .5 * (1 - rel))   # 컴바인 직후 0.65 → 해마다 줄어 최소 0.1, 최근 경기 표본이 많을수록 더 줄임
            cval = cmbz[k] * .8 + (a_now - age_ath(cage))   # 데뷔 기준값을 지금 나이까지 하락 곡선으로 옮김(컴바인 집단은 리그보다 평균이 낮아 0.8배)
            ath[k] = wc * cval + (1 - wc) * (p + (1 - rel) * .5 * a_now)
            src[k] = 'cmb'
        else:
            ath[k] = p + (1 - rel) * .5 * a_now   # 최근 경기 지표가 이미 지금 나이의 운동능력이라 나이를 또 깎지 않음(표본이 적을 때만 나이 곡선으로 채움)
            src[k] = 'est'
    r = {}
    r['three'] = comb(pid, [('p3', .45), ('cs_p3', .15), ('v3', .2), ('ftp', .2)])
    r['mid'] = comb(pid, [('p_mid', .45), ('pu_p2', .2), ('v_mid', .15), ('ftp', .2)])
    r['ft'] = comb(pid, [('ftp', 1)])
    r['close'] = comb(pid, [('p_cl', .55), ('paint_fg', .3), ('v_cl', .15)])
    r['layup'] = comb(pid, [('p_lay', .55), ('drv_fg', .3), ('v_rim', .15)])
    r['dunk'] = comb(pid, [('dk36', 1)])
    r['sdunk'] = comb(pid, [('dk_rim', .5), ('and1', .5)])   # 림 시도 중 덩크 비율·접촉 마무리(덩크 빈도만이면 덩크와 같은 값)
    r['hook'] = comb(pid, [('post_fg', .35), ('p_cl', .3), ('post', .2), ('v_cl', .15)])   # 포스트업 빈도·성공률 비중↑(근거리와 같은 값이던 것)
    r['postc'] = comb(pid, [('post', .45), ('post_ppt', .25), ('post_ppp', .3)])
    r['pass'] = comb(pid, [('ast_percent', .35), ('potast', .25), ('apc', .2), ('bad', .2, -1)])
    r['handle'] = comb(pid, [('top', .3), ('drv', .15), ('pu_a', .2), ('lost', .2, -1), ('iso_sh', .15)])
    r['offball'] = comb(pid, [('cs_a', .3), ('astd3', .15), ('offb_sh', .25), ('offb_ppp', .15), ('prec', .15)])
    r['perim'] = comb(pid, [('dfg_diff', .35, -1), ('con3', .2), ('defl', .2), ('stl_percent', .1), ('dlb', .15)])   # 맞대결 지표 중심(D-LEBRON은 수비 IQ 쪽)
    r['diq'] = comb(pid, [('dlb', .45), ('chg', .2), ('pf100', .2, -1), ('dbpm', .15)])
    r['intd'] = comb(pid, [('rim_diff', .3, -1), ('rim_a', .2), ('blk_percent', .2), ('rim_onoff', .15, -1), ('dlb', .15)])
    r['blk'] = comb(pid, [('blk_percent', 1)])
    r['stl'] = comb(pid, [('stl_percent', 1)])
    r['str'] = comb(pid, [('and1', .25), ('sfd', .2), ('post', .15), ('dbox', .15), ('obox', .1), ('drv_fta', .15)])
    r['sta'] = comb(pid, [('mpg', .5), ('miles', .3), ('gshare', .2)])
    r['hus'] = comb(pid, [('loose', .3), ('defl', .2), ('chg', .15), ('dbox', .2), ('con2', .15)])
    r['biq'] = comb(pid, [('ast_tov', .3), ('bad', .15, -1), ('olb', .25), ('offf', .1, -1), ('onoff', .1), ('ts_percent', .1)])   # 판단(어시스트/턴오버·나쁜 패스·공격자 파울) 중심, 영향력 지표 비중↓ — 두 번째 OVR이 되지 않게
    r['clutch'] = comb(pid, [('iso_ppp', .3), ('pu_p2', .25), ('pu_p3', .15), ('ftp', .15), ('pu_a', .15)])   # 2026-12-20: 막판 접전 득점은 주로 스스로 만드는 슛(아이솔·풀업)과 자유투에서 나온다 — 클러치 전용 공개 기록이 없어 그 구성 요소로 잰다
    r['siq'] = comb(pid, [('ts_percent', .5), ('rim_share', .15), ('three_share', .1), ('tov_percent', .15, -1), ('p_mid', .1)])   # 긴 2점 비중을 깎지 않음(중거리가 주무기인 선수는 효율로 판단)
    r['oreb'] = comb(pid, [('orb_percent', 1)])
    r['dreb'] = comb(pid, [('drb_percent', 1)])
    for k in ('spd', 'acc', 'lat', 'vert'): r[k] = ath[k]
    r['spdball'] = .2 * ath['spd'] + .3 * (z(pid, 'drv') or 0) + .25 * (z(pid, 'tr_sh') or 0) + .25 * (z(pid, 'top') or 0)   # 공을 갖고: 드라이브·속공 비중·공 소유 시간
    for k in r:
        if k not in ('spd', 'acc', 'lat', 'vert'): r[k] *= .35 + .65 * rel   # 표본이 적으면 평균 쪽으로
    OUTD[pid] = {'nm': NAME.get(pid), 'z': {k: round(v, 3) for k, v in r.items()}, 'ath_src': src, 'cmb': c and {'y': c['y'], 'age': round(cage, 1)}, 'mp': round(f['_mp'])}

# ── 내구성(숨은 값, 2026-12-19): 최근 4개 완료 시즌(2022-23~2025-26) 중 경기당 18분 이상 뛴 시즌의 출전 경기 비율.
#    결장이 잦던 선수는 앞으로도 잦다는 실제 경향을 반만 반영(평균 쪽으로 50% 회귀) → 부상 확률 배수 durM(0.75~1.4).
DUR = {}
_gm = collections.defaultdict(list)
for r in csv.DictReader(open(f'{BBR}/Player Totals.csv', encoding='utf-8')):
    if r.get('lg') != 'NBA' or r['season'] not in ('2023', '2024', '2025', '2026'): continue
    g, mp = fl(r['g']) or 0, fl(r['mp']) or 0
    if g and mp / g >= 18: _gm[(r['player_id'], r['season'])].append(g)
_sh = collections.defaultdict(list)
for (pid, ss), L in _gm.items(): _sh[pid].append(min(1, max(L) / 82))
_lg = st.mean(1 - x for v in _sh.values() for x in v)
for pid, v in _sh.items():
    miss = (sum(1 - x for x in v) + _lg * 1) / (len(v) + 1)   # 한 시즌 몫만큼 리그 평균 쪽으로
    DUR[pid] = [round(max(.75, min(1.4, 1 + .5 * (miss / _lg - 1))), 3), len(v), round(st.mean(v) * 82, 1)]
print('durability', len(DUR), 'league miss rate', round(_lg, 3))
for pid in OUTD:
    if pid in DUR: OUTD[pid]['dur'] = DUR[pid]
    if pid in PPCT: OUTD[pid]['pp'] = PPCT[pid][0]; OUTD[pid]['ppm'] = PPCT[pid][1]

# ── 특기(2026-12-19): 실제 기록 기준을 넘은 선수에게. 기준은 자격(시도량·출전) 있는 선수 중 상위 25% 능숙(1) · 10% 뛰어남(2) · 3% 리그 정상급(3) ──
SK = [  # code, 묶음, 이름, 지표, 자격 조건, 근거 표시
 ('S1','sht','캐치앤슛 저격수','cs_p3',lambda f: f['cs3n'] >= 150, [('캐치앤슛 3P%','cs_p3','%'),('캐치앤슛 3PA/36','cs_a','e')]),
 ('S2','sht','풀업 슈터','pu_p3',lambda f: f['pu3n'] >= 80, [('풀업 3P%','pu_p3','%'),('풀업 3PA/36','pu3a36','')]),
 ('S3','sht','3점 볼륨 슈터','v3',lambda f: f['p3'] >= .355, [('3PA/36','v3','e'),('3P%','p3','%')]),
 ('S4','sht','코너 스페셜리스트','c3p',lambda f: f['c3n'] >= 60, [('코너 3P%','c3p','%')]),
 ('S5','sht','중거리 장인','p_mid',lambda f: f['mid_n'] / max(1, f['_mp']) * 36 >= 2.0, [('10ft~3점 안 야투율','p_mid','%')]),
 ('S6','sht','자유투 명사수','ftp',lambda f: f['fta_n'] >= 150, [('자유투%','ftp','%')]),
 ('S7','sht','스팟업 슈터','spot_ppp',lambda f: f['spot_n'] >= 100, [('스팟업 득점/공격','spot_ppp','')]),
 ('S8','sht','오프스크린 슈터','offs_ppp',lambda f: f['offs_n'] >= 40, [('오프스크린 득점/공격','offs_ppp','')]),
 ('F1','fin','림 마무리','rim_fg',lambda f: f['rim_n'] >= 150, [('림 근처(0~3ft) 야투율','rim_fg','%')]),
 ('F2','fin','덩커','dk36',lambda f: f['dk_n'] >= 40, [('덩크/36분','dk36','e')]),
 ('F3','fin','앤드원 메이커','and1',lambda f: f['and1_n'] >= 15, [('앤드원/36분','and1','e')]),
 ('F4','fin','드라이브 마무리','drv_fg',lambda f: f['drv36'] >= 6, [('드라이브 야투율','drv_fg','%'),('드라이브/36분','drv36','')]),
 ('F5','fin','파울 유도','ftr',lambda f: f['fga_n'] >= 400, [('자유투 시도/야투 시도','ftr','')]),
 ('F6','fin','포스트 장인','postu_ppp',lambda f: f['postu_n'] >= 50, [('포스트업 득점/공격','postu_ppp','')]),
 ('F7','fin','근거리 터치','p_cl',lambda f: f['cl_n'] >= 120, [('3~10ft 야투율','p_cl','%')]),
 ('F8','fin','컷 마무리','cut_ppp',lambda f: f['cut_n'] >= 50, [('컷 득점/공격','cut_ppp','')]),
 ('F9','fin','풋백','putb_ppp',lambda f: f['putb_n'] >= 30, [('풋백 득점/공격','putb_ppp','')]),
 ('P1','pm','플로어 제너럴','ast_tov_pct',lambda f: f['_mp'] >= 800, [('AST%','ast_percent',''),('TOV%','tov_percent','')]),
 ('P2','pm','픽앤롤 지휘관','pnr_ppp',lambda f: f['pnr_n'] >= 150, [('픽앤롤 볼 핸들러 득점/공격','pnr_ppp','')]),
 ('P3','pm','아이솔레이션 해결사','iso_ppp',lambda f: f['iso_n'] >= 80, [('아이솔레이션 득점/공격','iso_ppp','')]),
 ('P4','pm','드라이브 앤 킥','drv_pass',lambda f: f['drv36'] >= 6, [('드라이브 중 패스 비율','drv_pass','%'),('드라이브/36분','drv36','')]),
 ('P5','pm','볼 안전','tov_percent',lambda f: (f['usg_percent'] or 0) >= 20 and f['_mp'] >= 800, [('TOV%','tov_percent',''),('USG%','usg_percent','')], -1),
 ('P6','pm','롤맨','roll_ppp',lambda f: f['roll_n'] >= 60, [('롤맨 득점/공격','roll_ppp','')]),
 ('P7','pm','속공 엔진','trn_ppp',lambda f: f['trn_n'] >= 80, [('속공 득점/공격','trn_ppp','')]),
 ('P8','pm','찬스 메이커','potast',lambda f: f['_mp'] >= 800, [('잠재 어시스트/36분','potast','e')]),
 ('D1','def','림 프로텍터','rim_diff',lambda f: f['rim_n_d'] >= 150, [('림 근처 상대 야투율 차(기대 대비)','rim_diff','pp')], -1),
 ('D2','def','블록 장인','blk_percent',lambda f: f['_mp'] >= 800, [('BLK%','blk_percent','')]),
 ('D3','def','스틸 사냥꾼','stl_percent',lambda f: f['_mp'] >= 800, [('STL%','stl_percent','')]),
 ('D4','def','손질 장인','defl',lambda f: f['_mp'] >= 800 and f.get('defl') is not None, [('디플렉션/36분','defl','')]),
 ('D5','def','락다운 수비수','dfg_diff',lambda f: f['dfg_n'] >= 600 and f['_grp'] != 'B', [('상대 야투율 차(기대 대비)','dfg_diff','pp')], -1),
 ('D6','def','슛 견제','cont36',lambda f: f['_mp'] >= 800 and f.get('cont36') is not None, [('슛 견제/36분','cont36','')]),
 ('D7','def','차지 유도','chg',lambda f: f['_mp'] >= 800 and f.get('chg') is not None, [('차지 유도/36분','chg','')]),
 ('D8','def','공격 리바운더','orb_percent',lambda f: f['_mp'] >= 800, [('ORB%','orb_percent','')]),
 ('D9','def','수비 리바운더','drb_percent',lambda f: f['_mp'] >= 800, [('DRB%','drb_percent','')]),
 ('D10','def','박스아웃','box36',lambda f: f['_mp'] >= 800 and f.get('box36') is not None, [('박스아웃/36분','box36','')]),
 ('M1','men','철인','iron',lambda f: f['_mp'] >= 1500, [('최근 3시즌 경기 수','gshare3',''),('경기당 출전','mpg','')]),
 ('M2','men','허슬','loose',lambda f: f['_mp'] >= 800 and f.get('loose') is not None, [('루즈볼 확보/36분','loose','')]),
 ('M3','men','수비 지휘관','dlb',lambda f: f['_mp'] >= 1000 and f.get('dlb') is not None, [('D-LEBRON','dlb','')]),
 ('M4','men','공격 엔진','olb',lambda f: f['_mp'] >= 1000 and f.get('olb') is not None, [('O-LEBRON','olb','')]),
 ('M5','men','승리 기여','onoff',lambda f: f['_mp'] >= 1500, [('온·오프 득실차/100','onoff','')]),
]
for pid, f in F.items():
    f['_grp'] = GRP.get(pid, 'W'); f['rim_n_d'] = (f.get('rim_n') or 0) if False else (F[pid].get('rim_a') or 0) * 46; f['gshare3'] = f['gshare'] * 3
for pid, f in F.items():   # rd = [opp rim FGA/g, diff, games(w)] — 자격은 상대 시도 합
    t = TRK.get(pid, {}).get('rd'); f['rim_n_d'] = t[0] * t[2] / .6 if t else 0
SKD = collections.defaultdict(dict)
for rule in SK:
    code, grp_, name, key, qual, ev = rule[:6]; sg = rule[6] if len(rule) > 6 else 1
    Q = [(pid, f[key] * sg) for pid, f in F.items() if f.get(key) is not None and qual(f)]
    if len(Q) < 20: print('skill few', code, len(Q)); continue
    vals = sorted(v for _, v in Q); n = len(vals)
    for pid, v in Q:
        pc = sum(1 for u in vals if u < v) / n
        tier = 3 if pc >= .97 else 2 if pc >= .90 else 1 if pc >= .75 else 0
        if tier:
            f = F[pid]
            def fmt(k, kind):
                val = f.get(k)
                if val is None: return None
                if kind == 'e': val = math.expm1(val)
                return round(val * 100, 1) if kind == '%' else round(val, 2)
            SKD[pid][code] = [tier, [[lab, fmt(k, kind), kind] for lab, k, kind in ev], round(pc * 100)]
SKMETA = {r[0]: [r[1], r[2]] for r in SK}
cnt = collections.Counter(len(v) for v in SKD.values())
print('skills per player', sorted(cnt.items()))
for pid in OUTD:
    if pid in SKD: OUTD[pid]['sk'] = SKD[pid]

json.dump({'_src': 'B-Ref(sumitrodatta) 2024-25~2026-27 + NBA.com 트래킹/허슬/수비/플레이타입·LEBRON(site_Data) + 컴바인(2009~2017 정리본, 2018·2019·2022 NBA.com)',
           '_note': 'z = 리그 z점수(표본 수축). clutch는 전용 공개 기록이 없어 자유투%·아이솔레이션·풀업 기록으로 잰다(2026-12-20). 운동능력 src: cmb=컴바인 기준값+나이 하락+경기 지표, est=경기 지표+나이 곡선',
           'skmeta': SKMETA, 'p': OUTD}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('players', len(OUTD), 'combine', sum(1 for v in OUTD.values() if v['cmb']))
