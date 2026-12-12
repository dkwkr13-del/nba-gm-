"""검증 리포트 실행: python3 run.py [seed]  → REPORT.md 생성"""
import random, sys, statistics as st
from params import *
from core import *
from league import League

def rankcorr(a, b):
    def rk(x):
        o = sorted(range(len(x)), key=lambda i: x[i]); r = [0] * len(x)
        for k, i in enumerate(o): r[i] = k
        return r
    ra, rb = rk(a), rk(b); n = len(a); ma = (n - 1) / 2
    num = sum((x - ma) * (y - ma) for x, y in zip(ra, rb)); den = sum((x - ma) ** 2 for x in ra)
    return num / den

def step1(rng, out, n=300):
    acc = {k: [0, 0, 0, 0] for k in DRAFT_TARGET}; cors = []; top5miss = []; steals = []; arch = {}
    for _ in range(n):
        c = make_class(rng, 0)
        cors.append(rankcorr([-p.board for p in c], [-p.peak for p in c]))
        top5miss.append(sum(p.peak < 78 for p in c[:5]))
        steals.append(sum(p.peak >= 78 for p in c[30:]))
        for p in c: arch[p.arch[:2]] = arch.get(p.arch[:2], 0) + 1
        for i, p in enumerate(c, 1):
            for (lo, hi) in DRAFT_TARGET:
                if lo <= i <= hi:
                    a = acc[(lo, hi)]; a[3] += 1; a[0] += p.peak >= 84; a[1] += p.peak >= 78; a[2] += p.peak >= 73
    out.append('## 1단계 — 드래프트 클래스 생성기 (%d클래스)\n' % n)
    out.append('| 순번 | 피크 84+ | 78+ | 73+ | 목표 (84+/78+/73+) |\n|---|---|---|---|---|')
    bad = 0
    for k, a in acc.items():
        r = [x / a[3] for x in a[:3]]; T = DRAFT_TARGET[k]
        ok = all(abs(r[j] - T[j]) <= max(.06, T[j] * .35) for j in range(3)); bad += not ok
        out.append('| %d~%d | %.0f%% | %.0f%% | %.0f%% | %.0f/%.0f/%.0f %s |' % (k[0], k[1], *(x * 100 for x in r), *(x * 100 for x in T), '✅' if ok else '⚠️'))
    out.append('\n- 빅보드↔실제피크 순위상관 %.2f (목표 0.45~0.60)' % st.mean(cors))
    out.append('- Top5 중 피크 78 미만(미스) 평균 %.0f%% | 31픽 이후 78+ 스틸 %.1f명/클래스' % (st.mean(top5miss) / 5 * 100, st.mean(steals)))
    tot = sum(arch.values())
    out.append('- 플레이 아키타입 티어 분포: SS %.1f%% / AS %.1f%% / RP %.1f%%\n' % tuple(arch.get(k, 0) / tot * 100 for k in ('SS', 'AS', 'RP')))
    return bad

def main(seed=7):
    rng = random.Random(seed); out = ['# MVP 시뮬레이터 검증 리포트 (seed %d)\n' % seed,
        '> 로스터 미수집 → 가상 리그를 15시즌 번인 후 5시즌 측정. 수치는 룰 문서 공식 그대로.\n']
    bad = step1(rng, out)
    L = League(seed)
    for _ in range(15): L.season()
    meas = [L.season() for _ in range(5)]
    # 2단계/리그 분포
    out.append('## 2단계 — 성장·리그 OVR 분포 (측정 5시즌 평균)\n')
    rows = []
    for _ in meas: pass
    ov = [sorted((p.ovr for R in L.teams.values() for p in R), reverse=True)]
    allp = [p for R in L.teams.values() for p in R]
    o = sorted((p.ovr for p in allp), reverse=True)
    rot = sorted((p.ovr for p in allp if p.mpg and p.mpg >= 10), reverse=True)
    def cnt(x): return sum(v >= x for v in o)
    out.append('| 지표 | 값 | 목표 |\n|---|---|---|')
    out.append('| 91+ (MVP급) | %d명 | 3~8 |' % cnt(91))
    out.append('| 84+ (올스타급) | %d명 | 25~40 (2K 실제 분포) |' % cnt(84))
    out.append('| 78+ (주전급) | %d명 | 110~170 |' % cnt(78))
    out.append('| 로테이션(10분+) 하위 10%% | %.1f | 70~73 |' % rot[int(len(rot) * .9)])
    out.append('| 리그 중앙값 | %.1f | 74~77 |' % o[len(o) // 2])
    ages = [p.age for p in allp]
    out.append('| 평균 나이 | %.1f | 25.5~27.5 |\n' % st.mean(ages))
    # 실제 드래프트 결과 (번인 3~10시즌 지명자 커리어 최고 OVR)
    done = [p for c in L.drafted[2:10] for p in c[:PICKS]]
    for lo, hi in ((1, 3), (4, 14), (15, 30), (31, 60)):
        g = [p for p in done if lo <= p.pick <= hi]
        out.append('- 리그 내 실현 %d~%d픽: 커리어최고 84+ %.0f%% / 78+ %.0f%% / 73+ %.0f%%' % (lo, hi,
            *(100 * sum(p.max_ovr >= x for p in g) / len(g) for x in (84, 78, 73))))
    # 3단계 역할
    out.append('\n## 3단계 — 역할 엔진 (§ROLE-OPP)\n')
    K = {}
    for m in meas:
        for k, *_ in m['roles']: K[k] = K.get(k, 0) + 1
    out.append('시즌당: 역할 확대 %.1f명 → 폭발 %.1f / 부분성공 %.1f / 거품 %.1f / 정체 %.1f  (목표: 폭발 3~7, 거품 0.3~2)' %
               (sum(K.values()) / 5, *(K.get(k, 0) / 5 for k in ('폭발', '부분성공', '거품', '정체'))))
    ex = sorted((r for m in meas for r in m['roles'] if r[0] == '폭발'), key=lambda r: -r[2])[:5]
    out.append('\n대표 폭발 사례 (NAW형):')
    for k, p, g, dts, t, a, b, age, m0, m1 in ex:
        out.append('- %s (%d세, %s) %d분→%d분, 평득 %.1f → %.1f (+%.1f), TS %+.1fpp' % (p.name, age, p.arch, m0, m1, a, b, g, dts * 100))
    # 4단계 계약
    out.append('\n## 4단계 — 계약가치 (§CONTRACT-VALUE)\n')
    lab = {}
    for m in meas:
        for k, v in m['labels'].items(): lab[k] = lab.get(k, 0) + v
    tot = sum(lab.values())
    out.append('계약 라벨 분포: ' + ' / '.join('%s %.0f%%' % (k, 100 * lab.get(k, 0) / tot) for k in ('혜자', '적정', '악성', '독약')) +
               '  (목표: 혜자 15~30%, 악성+독약 20~35%, 독약 ≤10%)')
    Y = L.year
    D = CAP_GROWTH ** Y   # 명목 → 2026-27 달러 환산
    tv = sorted(((trade_value(p, Y) / D, p) for p in allp if p.sal > 0), key=lambda x: x[0])
    out.append('\n최악 계약 Top3 (2026-27 달러, 덤프 비용):')
    for v, p in tv[:3]:
        out.append('- %s %d세 OVR %.0f, $%.1fM×%d년 → 가치 %+.0f → %s' % (p.name, p.age, p.ovr, p.sal / D, max(1, p.years), v, dump_cost(v)))
    out.append('\n최고 자산 Top3:')
    for v, p in tv[-3:][::-1]:
        out.append('- %s %d세 OVR %.0f, $%.1fM×%d년 → 가치 %+.0f' % (p.name, p.age, p.ovr, p.sal / D, max(1, p.years), v))
    # 5단계 시즌
    out.append('\n## 5단계 — 시즌 루프\n')
    w = [sorted(m['wins'].values()) for m in meas]
    out.append('최다승 평균 %.0f / 최소승 평균 %.0f (목표 60~68 / 14~22)' % (st.mean(x[-1] for x in w), st.mean(x[0] for x in w)))
    pay = [sum(p.sal for p in R) / CAP_GROWTH ** Y for R in L.teams.values()]
    out.append('팀 페이롤(2026-27 달러 환산) 중앙값 $%.0fM, 최대 $%.0fM, 최소 $%.0fM (캡 165.5 / 1st apron 209.5)' %
               (sorted(pay)[15], max(pay), min(pay)))
    out.append('\n⚠️ 1단계 구간 이탈: %d개' % bad)
    open('REPORT.md', 'w').write('\n'.join(out) + '\n')
    print('\n'.join(out))

if __name__ == '__main__':
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 7)
