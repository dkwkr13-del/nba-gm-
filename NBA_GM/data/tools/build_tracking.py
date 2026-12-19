#!/usr/bin/env python3
"""NBA.com 트래킹·허슬·플레이타입·수비·LEBRON → 선수별 요약 (2026-12-19)

원자료: gabriel1200/site_Data (GitHub, NBA.com stats API를 시즌별로 받아 둔 공개 CSV, bball-index LEBRON 포함).
  tracking/{drives,catchshoot,pullup,post,paint,elbow,touches,passing}.csv  2024-25~2026-27
  hustle.csv(속도·이동거리·디플렉션·견제·박스아웃)  2024-25~2026-27
  dfg.csv(전체 상대 야투 차이) 2024~2027 · rimdfg.csv(림 근처 상대 야투) ~2024-25 · rim_acc.csv·rimfreq.csv(림 야투율·빈도 온오프)
  2025_playtype.csv(선수별 플레이타입 2024-25, 공격) · lebron.csv(LEBRON·WAR·공격 아키타입·수비 역할, NBA ID ↔ bref_id 대응)
시즌 가중: 2024-25 0.6 · 2025-26 1.0 · 2026-27 1.5 × 출전분 (능력치 원자료와 같은 가중)
사용: python3 build_tracking.py <site_Data 폴더> <출력 json>
"""
import csv, json, sys, collections, unicodedata, re

SD, OUT = sys.argv[1], sys.argv[2]
W = {'2025': .6, '2026': 1.0, '2027': 1.5}
S2Y = {'2024-25': '2025', '2025-26': '2026', '2026-27': '2027'}


def rd(f):
    return list(csv.DictReader(open(f'{SD}/{f}', encoding='utf-8')))


def fl(x):
    try:
        v = float(x)
        return v if v == v else None
    except (TypeError, ValueError):
        return None


def yr(r):
    y = r.get('year') or ''
    if y in W: return y
    s = r.get('Season') or r.get('SEASON') or ''
    return S2Y.get(s, y)


def norm(n):
    n = unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z]', '', re.sub(r'\b(jr|sr|ii|iii|iv)\b', '', n))


# NBA ID ↔ bref_id
X = {}
NM = {}
for r in rd('lebron.csv'):
    nid = r.get('NBA ID') or ''
    if nid and r.get('bref_id'):
        X[str(int(float(nid)))] = r['bref_id']
P = collections.defaultdict(lambda: collections.defaultdict(lambda: collections.defaultdict(float)))


def pid(r):
    v = r.get('PLAYER_ID') or r.get('NBA ID') or ''
    try:
        v = str(int(float(v)))
    except ValueError:
        return None
    nm = r.get('PLAYER_NAME') or r.get('PLAYER') or r.get('Player') or r.get('Name') or ''
    if nm: NM[v] = nm
    return v


def acc(key, f, cols, per='min'):
    """시즌 가중 합: 개수형은 출전분 합으로 나눠 36분당, 비율형은 시도로 가중"""
    for r in rd(f):
        y = yr(r)
        if y not in W: continue
        i = pid(r)
        if not i: continue
        mn = fl(r.get('MIN'))
        g = fl(r.get('GP') or r.get('G')) or 0
        if mn is None: continue
        tot = mn * g if mn < 60 else mn   # 경기당 분이면 총 분으로
        if tot < 50: continue
        w = W[y]
        d = P[i][key]
        d['_m'] += tot * w
        for c in cols:
            v = fl(r.get(c))
            if v is None: continue
            d[c] += (v * g if mn < 60 else v) * w   # 경기당 값 → 시즌 합
    return key


acc('dr', 'tracking/drives.csv', ['DRIVES', 'DRIVE_FGM', 'DRIVE_FGA', 'DRIVE_FTA', 'DRIVE_PASSES', 'DRIVE_AST', 'DRIVE_TOV', 'DRIVE_PTS'])
acc('cs', 'tracking/catchshoot.csv', ['CATCH_SHOOT_FGM', 'CATCH_SHOOT_FGA', 'CATCH_SHOOT_FG3M', 'CATCH_SHOOT_FG3A', 'CATCH_SHOOT_PTS'])
acc('pu', 'tracking/pullup.csv', ['PULL_UP_FGM', 'PULL_UP_FGA', 'PULL_UP_FG3M', 'PULL_UP_FG3A', 'PULL_UP_PTS'])
acc('po', 'tracking/post.csv', ['POST_TOUCHES', 'POST_TOUCH_FGM', 'POST_TOUCH_FGA', 'POST_TOUCH_PTS', 'POST_TOUCH_PASSES', 'POST_TOUCH_AST', 'POST_TOUCH_TOV', 'POST_TOUCH_FTA'])
acc('pn', 'tracking/paint.csv', ['PAINT_TOUCHES', 'PAINT_TOUCH_FGM', 'PAINT_TOUCH_FGA', 'PAINT_TOUCH_PTS', 'PAINT_TOUCH_FTA'])
acc('el', 'tracking/elbow.csv', ['ELBOW_TOUCHES', 'ELBOW_TOUCH_FGM', 'ELBOW_TOUCH_FGA', 'ELBOW_TOUCH_PTS'])
acc('to', 'tracking/touches.csv', ['TOUCHES', 'FRONT_CT_TOUCHES', 'TIME_OF_POSS', 'POINTS'])
acc('pa', 'tracking/passing.csv', ['PASSES_MADE', 'PASSES_RECEIVED', 'AST', 'SECONDARY_AST', 'POTENTIAL_AST', 'AST_PTS_CREATED'])

# 허슬·속도 (G = 경기 수, 값은 시즌 합 / 속도는 평균)
for r in rd('hustle.csv'):
    y = r.get('year')
    if y not in W: continue
    i = pid(r)
    mn = fl(r.get('MIN'))
    g = fl(r.get('G') or r.get('GP')) or 0
    if not i or mn is None: continue
    tot = mn * g if mn < 60 else mn
    if tot < 50: continue
    w = W[y]
    d = P[i]['hu']
    d['_m'] += tot * w
    for c in ['CONTESTED_SHOTS_2PT', 'CONTESTED_SHOTS_3PT', 'DEFLECTIONS', 'CHARGES_DRAWN', 'SCREEN_ASSISTS', 'LOOSE_BALLS_RECOVERED', 'OFF_BOXOUTS', 'DEF_BOXOUTS', 'DIST_MILES', 'DIST_MILES_OFF', 'DIST_MILES_DEF']:
        v = fl(r.get(c))
        if v is not None: d[c] += v * w   # hustle.csv 값은 시즌 합계
    for c in ['AVG_SPEED_OFF', 'AVG_SPEED_DEF']:
        v = fl(r.get(c))
        if v is not None: d[c] += v * tot * w

# 상대 야투(전체·림)
for f, key in [('dfg.csv', 'df'), ('rimdfg.csv', 'rd')]:
    for r in rd(f):
        y = r.get('year')
        if y not in W: continue
        i = pid(r)
        a = fl(r.get('DFGA'))
        g = fl(r.get('GP')) or 0
        dif = fl(r.get('DIFF%') or r.get('Diff%'))
        if not i or a is None or dif is None or g < 5: continue
        w = W[y]                 # DFGA는 시즌 합계, DIFF%는 %p(기대 대비 상대 야투율 차)
        d = P[i][key]
        d['_g'] += g * w
        d['a'] += a * w
        d['dif'] += dif * a * w
for f, key in [('rim_acc.csv', 'ra'), ('rimfreq.csv', 'rf')]:
    for r in rd(f):
        y = S2Y.get(r.get('Season') or '', '')
        if y not in W: continue
        i = pid(r)
        oo = fl(r.get('On-Off'))
        mon = fl(r.get('MinutesOn')) or 0
        if not i or oo is None or mon < 100: continue
        w = W[y]
        d = P[i][key]
        d['_m'] += mon * w
        d['oo'] += oo * mon * w

# 플레이타입 2024-25 (공격)
PT = collections.defaultdict(dict)
for r in rd('2025_playtype.csv'):
    i = pid(r)
    if not i: continue
    t = r.get('PLAY_TYPE')
    poss, ppp, pc, gp = fl(r.get('Poss')), fl(r.get('PPP')), fl(r.get('Percentile')), fl(r.get('GP'))
    if poss is None: continue
    PT[i][t] = [round(poss), ppp, pc]

# LEBRON (가중 평균) + 최근 아키타입
LB = {}
for r in rd('lebron.csv'):
    y = r.get('year')
    if y not in W: continue
    nid = r.get('NBA ID') or ''
    if not nid: continue
    i = str(int(float(nid)))
    mn = fl(r.get('Minutes')) or 0
    if mn < 50: continue
    w = W[y] * mn
    d = LB.setdefault(i, {'w': 0, 'o': 0, 'd': 0, 'war': 0, 'y': '0'})
    d['w'] += w
    d['o'] += (fl(r.get('O-LEBRON')) or 0) * w
    d['d'] += (fl(r.get('D-LEBRON')) or 0) * w
    d['war'] += (fl(r.get('WAR')) or 0) * W[y]
    if y >= d['y']:
        d['y'], d['oa'], d['dr'] = y, r.get('Offensive Archetype'), r.get('Defensive Role')


def per36(d, c):
    m = d.get('_m') or 0
    return round(d.get(c, 0) / m * 36, 3) if m else None


def pct(d, a, b):
    return round(d[a] / d[b], 3) if d.get(b) else None


out = {}
for i in set(P) | set(PT) | set(LB):
    b = X.get(i)
    if not b: continue
    p = P.get(i, {})
    o = {'nid': int(i), 'nm': NM.get(i)}
    if 'dr' in p:
        d = p['dr']; o['dr'] = [per36(d, 'DRIVES'), pct(d, 'DRIVE_FGM', 'DRIVE_FGA'), pct(d, 'DRIVE_PASSES', 'DRIVES'), pct(d, 'DRIVE_TOV', 'DRIVES'), pct(d, 'DRIVE_FTA', 'DRIVES'), pct(d, 'DRIVE_PTS', 'DRIVES')]
    if 'cs' in p:
        d = p['cs']; o['cs'] = [per36(d, 'CATCH_SHOOT_FGA'), per36(d, 'CATCH_SHOOT_FG3A'), pct(d, 'CATCH_SHOOT_FG3M', 'CATCH_SHOOT_FG3A'), pct(d, 'CATCH_SHOOT_PTS', 'CATCH_SHOOT_FGA'), round(d.get('CATCH_SHOOT_FG3A', 0))]
    if 'pu' in p:
        d = p['pu']; o['pu'] = [per36(d, 'PULL_UP_FGA'), per36(d, 'PULL_UP_FG3A'), pct(d, 'PULL_UP_FG3M', 'PULL_UP_FG3A'), pct(d, 'PULL_UP_PTS', 'PULL_UP_FGA'), pct(d, 'PULL_UP_FGM', 'PULL_UP_FGA'), round(d.get('PULL_UP_FG3A', 0))]
    if 'po' in p:
        d = p['po']; o['po'] = [per36(d, 'POST_TOUCHES'), pct(d, 'POST_TOUCH_PTS', 'POST_TOUCHES'), pct(d, 'POST_TOUCH_FGM', 'POST_TOUCH_FGA'), pct(d, 'POST_TOUCH_PASSES', 'POST_TOUCHES'), pct(d, 'POST_TOUCH_TOV', 'POST_TOUCHES')]
    if 'pn' in p:
        d = p['pn']; o['pn'] = [per36(d, 'PAINT_TOUCHES'), pct(d, 'PAINT_TOUCH_PTS', 'PAINT_TOUCHES'), pct(d, 'PAINT_TOUCH_FGM', 'PAINT_TOUCH_FGA')]
    if 'el' in p:
        d = p['el']; o['el'] = [per36(d, 'ELBOW_TOUCHES'), pct(d, 'ELBOW_TOUCH_PTS', 'ELBOW_TOUCHES')]
    if 'to' in p:
        d = p['to']; o['to'] = [per36(d, 'TOUCHES'), per36(d, 'TIME_OF_POSS'), pct(d, 'TIME_OF_POSS', 'TOUCHES'), pct(d, 'POINTS', 'TOUCHES')]
        o['to'][2] = round(o['to'][2] * 60, 2) if o['to'][2] else None   # 터치당 초
    if 'pa' in p:
        d = p['pa']; o['pa'] = [per36(d, 'PASSES_MADE'), per36(d, 'POTENTIAL_AST'), per36(d, 'AST_PTS_CREATED'), per36(d, 'SECONDARY_AST'), per36(d, 'PASSES_RECEIVED')]
    if 'hu' in p:
        d = p['hu']; m = d['_m']
        o['hu'] = [per36(d, 'CONTESTED_SHOTS_2PT'), per36(d, 'CONTESTED_SHOTS_3PT'), per36(d, 'DEFLECTIONS'), per36(d, 'CHARGES_DRAWN'), per36(d, 'SCREEN_ASSISTS'), per36(d, 'LOOSE_BALLS_RECOVERED'), per36(d, 'OFF_BOXOUTS'), per36(d, 'DEF_BOXOUTS'), per36(d, 'DIST_MILES')]
        o['sp'] = [round(d['AVG_SPEED_OFF'] / m, 3) if d.get('AVG_SPEED_OFF') else None, round(d['AVG_SPEED_DEF'] / m, 3) if d.get('AVG_SPEED_DEF') else None, round(m)]
    for k in ('df', 'rd'):
        if k in p and p[k]['a']:
            d = p[k]; o[k] = [round(d['a'] / d['_g'], 2), round(d['dif'] / d['a'], 2), round(d['_g'])]
    for k in ('ra', 'rf'):
        if k in p and p[k]['_m']:
            d = p[k]; o[k] = [round(d['oo'] / d['_m'], 4), round(d['_m'])]
    if i in PT: o['pt'] = PT[i]
    if i in LB:
        d = LB[i]; o['lb'] = [round(d['o'] / d['w'], 2), round(d['d'] / d['w'], 2), round(d['war'], 2), d.get('oa'), d.get('dr')]
    out[b] = o

json.dump({'_src': 'gabriel1200/site_Data (NBA.com stats tracking/hustle/playtype/defense, bball-index LEBRON), 2026-12-19 수집',
           '_cols': {'dr': 'drives/36, FG%, pass%, TOV%, FTA/drive, PTS/drive', 'cs': 'C&S FGA/36, 3PA/36, 3P%, PTS/FGA, 3PA total(w)',
                     'pu': 'pull-up FGA/36, 3PA/36, 3P%, PTS/FGA, FG%, 3PA total(w)', 'po': 'post touches/36, PTS/touch, FG%, pass%, TOV%',
                     'pn': 'paint touches/36, PTS/touch, FG%', 'el': 'elbow touches/36, PTS/touch', 'to': 'touches/36, poss min/36, sec/touch, PTS/touch',
                     'pa': 'passes/36, potential ast/36, ast pts created/36, secondary ast/36, passes received/36',
                     'hu': 'contest2/36, contest3/36, deflections/36, charges/36, screen ast/36, loose balls/36, off boxouts/36, def boxouts/36, miles/36',
                     'sp': 'avg speed off, def (mph), weighted minutes', 'df': 'opp FGA/g, diff% vs expected, games(w)', 'rd': 'rim (<6ft) opp FGA/g, diff%, games(w) (to 2024-25)',
                     'ra': 'team opp rim FG% on-off', 'rf': 'team opp rim freq on-off', 'pt': '2024-25 playtype {type: [poss, PPP, percentile]}',
                     'lb': 'O-LEBRON, D-LEBRON, WAR(w sum), offensive archetype, defensive role'},
           'p': out}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('players', len(out), 'with speed', sum(1 for v in out.values() if 'sp' in v), 'playtype', sum(1 for v in out.values() if 'pt' in v))
