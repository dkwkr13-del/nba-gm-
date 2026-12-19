#!/usr/bin/env python3
"""실제 선수 경력 수상·통산 득점·구단별 시즌 수(web/realhist.js → web/realhon.js, 엔진용).
realhist.js는 화면 표시 전용이라 엔진(nba_core.js)에 들어가지 않는다. 명예의 전당 점수·은퇴 행사·영구결번 판정에 필요한 요약만 엔진 파일로 뽑는다.
대상: 게임 시작(2026-27) 전 시즌(시즌 끝 연도 ≤ 2026). 수상 키는 게임 p.hon 키로 바꾼다(올NBA a1~a3, 올디펜시브 ad1·ad2, 올루키 ar1·ar2).
사용: python3 NBA_GM/data/tools/build_realhon.py"""
import json, os, re
W = os.path.join(os.path.dirname(__file__), '..', '..', 'web')
s = open(os.path.join(W, 'realhist.js'), encoding='utf8').read()
R = json.loads(s[s.index('{'):s.rindex('}') + 1])
AB = {'CHO': 'CHA', 'CHH': 'CHA', 'BRK': 'BKN', 'NJN': 'BKN', 'PHO': 'PHX', 'NOH': 'NOP', 'NOK': 'NOP', 'SEA': 'OKC', 'VAN': 'MEM', 'WSB': 'WAS', 'KCK': 'SAC', 'SDC': 'LAC'}
TM = {'1st': 1, '2nd': 2, '3rd': 3}
out = {}
for bid, r in R.items():
    S = [x for x in r.get('s', []) if x[0] <= 2026]
    pts = round(sum((x[2] or 0) * (x[5] or 0) for x in S))
    ten = {}
    for x in S:
        for t in str(x[1]).split('/'):
            t = AB.get(t, t); ten[t] = ten.get(t, 0) + 1
    a = r.get('a', {}); h = {}
    def add(k, n=1):
        if n: h[k] = h.get(k, 0) + n
    for k, hk in [('mvp', 'mvp'), ('fmvp', 'fmvp'), ('dpoy', 'dpoy'), ('as', 'as'), ('roy', 'roy'), ('ring', 'ring'), ('scor', 'scor'), ('smoy', 'smoy'), ('mip', 'mip'), ('clutch', 'cpoy')]:
        add(hk, len([y for y in a.get(k, []) if y <= 2026]))
    for k, pre in [('nba', 'a'), ('def', 'ad'), ('rook', 'ar')]:
        for y, tm in a.get(k, []):
            if y <= 2026: add(pre + str(TM.get(tm, 3)))
    if not h and len(S) < 8: continue
    o = {'pts': pts, 'ten': ten}
    if h: o['h'] = h
    out[bid] = o
js = ('// 자동 생성: data/tools/build_realhon.py — 실제 선수 경력 수상·통산 득점·구단별 시즌 수(2025-26 시즌까지, B-Ref 기반 realhist.js 요약). 명예의 전당 점수·은퇴 행사용(엔진)\n'
      'const REALHON = ' + json.dumps(out, ensure_ascii=False, separators=(',', ':')) + ';\n')
open(os.path.join(W, 'realhon.js'), 'w', encoding='utf8').write(js)
print(len(out), 'players', len(js), 'bytes')
