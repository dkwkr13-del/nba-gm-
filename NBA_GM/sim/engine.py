"""MVP 6단계: 경기 단위 엔진 + 시즌 진행 + 이벤트 트리거 (룰_경기엔진 §57-USG 구현)."""
import math, random
from params import *
from core import *

TEAMS = [('ATL', '애틀랜타'), ('BOS', '보스턴'), ('BKN', '브루클린'), ('CHA', '샬럿'), ('CHI', '시카고'), ('CLE', '클리블랜드'),
         ('DET', '디트로이트'), ('IND', '인디애나'), ('MIA', '마이애미'), ('MIL', '밀워키'), ('NYK', '뉴욕'), ('ORL', '올랜도'),
         ('PHI', '필라델피아'), ('TOR', '토론토'), ('WAS', '워싱턴'),
         ('DAL', '댈러스'), ('DEN', '덴버'), ('GSW', '골든스테이트'), ('HOU', '휴스턴'), ('LAC', 'LA 클리퍼스'), ('LAL', 'LA 레이커스'),
         ('MEM', '멤피스'), ('MIN', '미네소타'), ('NOP', '뉴올리언스'), ('OKC', '오클라호마시티'), ('PHX', '피닉스'), ('POR', '포틀랜드'),
         ('SAC', '새크라멘토'), ('SAS', '샌안토니오'), ('UTA', '유타')]
ABBR = [a for a, _ in TEAMS]
def conf(t): return 'E' if t < 15 else 'W'
GMPG = [34, 32, 30, 28, 26, 24, 22, 18, 14, 12]
BIGS = {'AS-03', 'AS-09', 'AS-13', 'SS-04', 'SS-06', 'SS-11', 'SS-12', 'AS-06', 'RP-03', 'RP-05', 'RP-09', 'RP-10', 'RP-12'}
GUARDS = {'SS-02', 'SS-07', 'SS-10', 'SS-13', 'AS-02', 'AS-07', 'AS-14', 'RP-02', 'RP-07', 'RP-14', 'RP-16', 'SS-05'}
INJ_TXT = ['발목 염좌', '무릎 타박상', '햄스트링 긴장', '허리 통증', '손가락 골절', '어깨 부상', '종아리 근육 파열', '안면 타박']

def alloc(total, w, rng, noise):
    w = [max(1e-6, x * max(.3, rng.gauss(1, noise))) for x in w]; s = sum(w)
    raw = [total * x / s for x in w]; fl = [int(x) for x in raw]
    for i in sorted(range(len(w)), key=lambda i: -(raw[i] - fl[i]))[:total - sum(fl)]: fl[i] += 1
    return fl

class Season:
    def __init__(self, L, roles):
        self.L = L; self.rng = L.rng; self.roles = roles; self.day = 0; self.inj = {}; self.news = []
        self.rec = {t: [0, 0] for t in L.teams}; self.streak = {t: 0 for t in L.teams}; self.done = False
        self.schedule = []
        for _ in range(82):
            ts = list(L.teams); self.rng.shuffle(ts)
            self.schedule.append([(ts[i], ts[i + 1]) for i in range(0, 30, 2)])
        st = [self.strength(t) for t in L.teams]; m = sum(st) / 30
        self.mu = m; self.sd = (sum((x - m) ** 2 for x in st) / 30) ** .5 or 1
        self.allstar = None; self.deadline_done = False; self.checked20 = False
        for p in L.fa: p.ss = None
        self.note('시즌 개막! (%d-%02d)' % (2026 + L.year, (27 + L.year) % 100))

    # ── 도우미 ──
    def label(self): return '%d-%02d' % (2026 + self.L.year, (27 + self.L.year) % 100)
    def note(self, s): self.news.append('[%2d일차] %s' % (self.day, s)); self.L.news.append(self.news[-1])
    def active(self, t): return [p for p in self.L.teams[t] if p.id not in self.inj]
    def strength(self, t):
        act = sorted(self.active(t), key=lambda p: -p.ovr)
        return sum((p.ovr - 70) * m for p, m in zip(act, GMPG)) / 240

    # ── 한 경기 ──
    def play(self, h, a, box=True):
        rng = self.rng
        zh = (self.strength(h) - self.mu) / self.sd; za = (self.strength(a) - self.mu) / self.sd
        margin = 3.5 * (zh - za) + 2.3
        base = rng.gauss(99, 3) * 1.14
        ph = round(base + margin / 2 + rng.gauss(0, 6)); pa = round(base - margin / 2 + rng.gauss(0, 6))
        if ph == pa:
            if rng.random() < .5: ph += rng.randint(1, 8)
            else: pa += rng.randint(1, 8)
        if not box: return ph, pa, None
        return ph, pa, (self.box(h, ph), self.box(a, pa))

    def box(self, t, pts):
        rng = self.rng; act = sorted(self.active(t), key=lambda p: -p.est)[:10]
        mins = [GMPG[i] * max(.6, rng.gauss(1, .1)) for i in range(len(act))]
        k = 240 / sum(mins); mins = [min(42, m * k) for m in mins]
        w = []; wr = []; wa = []
        for p, m in zip(act, mins):
            usg = p.usg if p.usg else max(.12, p.usg_vis * .8)
            ts = p.ts - max(0, usg - p.usg_ceil) * .6
            w.append(usg * m * (.96 + (ts - .5) * 3.3))
            big = p.arch in BIGS; gd = p.arch in GUARDS
            wr.append(m * (3 if big else .7 if gd else 1.2)); wa.append(m * (.8 if big else 3 if gd else 1.2) * (.6 + usg * 2))
        P = alloc(pts, w, rng, .18); Rb = alloc(round(rng.gauss(44, 4)), wr, rng, .3); A = alloc(round(pts * .235 + rng.gauss(0, 2.5)), wa, rng, .3)
        lines = []
        for p, m, x, r, s in zip(act, mins, P, Rb, A):
            ss = p.ss
            if ss is None: ss = p.ss = dict(g=0, min=0., pts=0, reb=0, ast=0, hi=0)
            ss['g'] += 1; ss['min'] += m; ss['pts'] += x; ss['reb'] += r; ss['ast'] += s; ss['hi'] = max(ss['hi'], x)
            lines.append((p, round(m), x, r, s))
            if x >= 40: self.note('%s(%s) %d점 폭발!' % (p.name, ABBR[t], x))
            elif x >= 10 and r >= 10 and s >= 10: self.note('%s(%s) 트리플더블 %d-%d-%d' % (p.name, ABBR[t], x, r, s))
        return lines

    # ── 하루(라운드) ──
    def play_day(self):
        L = self.L; rng = self.rng
        if self.day >= 82: return False
        # 부상 회복/발생 (경기 전)
        for pid in list(self.inj):
            self.inj[pid][0] -= 1
            if self.inj[pid][0] <= 0:
                p = next((q for R in L.teams.values() for q in R if q.id == pid), None)
                if p and p.ovr >= 78: self.note('%s 부상 복귀' % p.name)
                del self.inj[pid]
        for t, R in L.teams.items():
            for p in R:
                if p.id in self.inj or rng.random() > .0045: continue
                r = rng.random()
                g = rng.randint(1, 3) if r < .6 else rng.randint(4, 15) if r < .9 else rng.randint(16, 45) if r < .98 else 999
                txt = '전방십자인대 파열 (시즌 아웃)' if g == 999 else '피로골절' if g > 15 else rng.choice(INJ_TXT)
                self.inj[p.id] = [g, txt]
                if p.ovr >= 80 or g > 15:
                    self.note('%s(%s, OVR %d) 부상: %s — %s' % (p.name, ABBR[t], p.ovr, txt, '시즌 아웃' if g == 999 else '약 %d경기 결장' % g))
        self.box_last = []
        for h, a in self.schedule[self.day]:
            ph, pa, bx = self.play(h, a)
            self.box_last.append((h, a, ph, pa, bx))
            w, l = (h, a) if ph > pa else (a, h)
            self.rec[w][0] += 1; self.rec[l][1] += 1
            self.streak[w] = max(0, self.streak[w]) + 1; self.streak[l] = min(0, self.streak[l]) - 1
            if self.streak[w] == 10: self.note('%s 10연승!' % ABBR[w])
            if self.streak[l] == -10: self.note('%s 10연패...' % ABBR[l])
        self.day += 1
        if self.day == 20 and not self.checked20: self.role_check()
        if self.day == 47 and not self.deadline_done: self.deadline()
        if self.day == 52 and not self.allstar: self.pick_allstar()
        return True

    # ── 이벤트 트리거 ──
    def role_check(self):
        self.checked20 = True; found = 0
        for t, R in self.L.teams.items():
            for p in R:
                ss = p.ss
                if not ss or ss['g'] < 12 or p.last_ppg is None: continue
                ppg = ss['pts'] / ss['g']
                if ppg - p.last_ppg >= 6 and (p.last_mpg or 0) >= 8 and found < 6:
                    found += 1; self.note('20경기 점검: %s(%s) 평득 %.1f → %.1f — 역할 확대로 폭발 중' % (p.name, ABBR[t], p.last_ppg, ppg))

    def deadline(self):
        self.deadline_done = True; L = self.L; rng = self.rng
        order = sorted(L.teams, key=lambda t: self.rec[t][0] + rng.random())
        sellers = [t for t in order[:8] if t != L.user]; buyers = [t for t in order[-10:] if t != L.user]
        n = 0
        for s in rng.sample(sellers, min(4, len(sellers))):
            cand = [p for p in L.teams[s] if p.age >= 26 and p.years <= 1 and p.ovr >= 74 and p.id not in self.inj]
            if not cand: continue
            p = max(cand, key=lambda q: q.ovr); b = rng.choice(buyers)
            back = min((q for q in L.teams[b] if q.id not in self.inj), key=lambda q: q.est)
            L.teams[s].remove(p); L.teams[b].remove(back); p.team = b; back.team = s
            L.teams[b].append(p); L.teams[s].append(back)
            L.assign_roles(s); L.assign_roles(b); n += 1
            self.note('트레이드 데드라인: %s → %s  %s(OVR %d, %d세) 이적 (대가: %s)' % (ABBR[s], ABBR[b], p.name, p.ovr, p.age, back.name))
        self.note('트레이드 데드라인 마감 — 성사 %d건' % n)

    def pick_allstar(self):
        L = self.L; sel = {'E': [], 'W': []}
        pl = sorted((p for R in L.teams.values() for p in R if p.ss and p.ss['g'] >= 20),
                    key=lambda p: -(p.ss['pts'] / p.ss['g'] + (p.ovr - 70) * .9))
        for p in pl:
            c = conf(p.team)
            if len(sel[c]) < 12: sel[c].append(p)
        self.allstar = sel
        self.note('올스타 선정: 동부 %s ... / 서부 %s ...' % (', '.join(p.name for p in sel['E'][:3]), ', '.join(p.name for p in sel['W'][:3])))

    # ── 진행 ──
    def sim_days(self, n):
        k = 0
        while k < n and self.play_day(): k += 1
        return k
    def standings(self, c=None):
        ts = [t for t in self.L.teams if c is None or conf(t) == c]
        return sorted(ts, key=lambda t: (-self.rec[t][0], self.rec[t][1]))

    def playoffs(self):
        L = self.L; rng = self.rng; out = []
        seeds = {c: self.standings(c)[:8] for c in 'EW'}
        def series(a, b):                       # a = 상위 시드 (홈 2-2-1-1-1)
            wa = wb = 0; g = 0
            while wa < 4 and wb < 4:
                home = a if g in (0, 1, 4, 6) else b
                ph, pa, _ = self.play(home, b if home == a else a, box=False)
                if (ph > pa) == (home == a): wa += 1
                else: wb += 1
                g += 1
            return (a, wa, wb) if wa == 4 else (b, wb, wa)
        finals = []
        for c in 'EW':
            rd = [(seeds[c][i], seeds[c][7 - i]) for i in range(4)]
            names = ['1라운드', '컨퍼런스 세미', '컨퍼런스 파이널']
            for nm in names:
                nxt = []
                for a, b in rd:
                    w, x, y = series(a, b); nxt.append(w)
                    out.append('%s %s: %s def. %s %d-%d' % (c, nm, ABBR[w], ABBR[b if w == a else a], x, y))
                rd = [(nxt[i], nxt[i + 1]) for i in range(0, len(nxt) - 1, 2)] if len(nxt) > 1 else nxt
            finals.append(nxt[0] if nxt else rd[0])
        e, w_ = finals; hi, lo = (e, w_) if self.rec[e][0] >= self.rec[w_][0] else (w_, e)
        champ, x, y = series(hi, lo)
        out.append('파이널: %s def. %s %d-%d' % (ABBR[champ], ABBR[lo if champ == hi else hi], x, y))
        return champ, out

    def awards(self):
        L = self.L; pl = [p for R in L.teams.values() for p in R if p.ss and p.ss['g'] >= 40]
        def ppg(p): return p.ss['pts'] / p.ss['g']
        mvp = max(pl, key=lambda p: ppg(p) + (p.ovr - 70) * .9 + self.rec[p.team][0] * .12)
        DEF = {'AS-05', 'AS-09', 'AS-10', 'AS-13', 'SS-15', 'SS-03', 'RP-04', 'RP-11', 'RP-01', 'RP-03', 'RP-05', 'AS-03', 'SS-06'}
        dc = [p for p in pl if p.arch in DEF] or pl
        dpoy = max(dc, key=lambda p: p.ovr - ppg(p) * .3 + L.rng.gauss(0, 1.5))
        rk = [p for p in pl if p.draft_year == L.year - 1]
        roy = max(rk, key=ppg) if rk else None
        mi = [p for p in pl if p.last_ppg is not None and (p.last_mpg or 0) >= 8]
        mip = max(mi, key=lambda p: ppg(p) - p.last_ppg) if mi else None
        scor = max(pl, key=ppg)
        return dict(MVP=mvp, 득점왕=scor, 올해의수비수=dpoy, 신인왕=roy, 기량발전상=mip)

    def finish(self):
        L = self.L; rng = self.rng; self.final_label = self.label()
        while self.day < 82: self.play_day()
        wins = {t: self.rec[t][0] for t in L.teams}
        champ, series = self.playoffs(); aw = self.awards()
        for R in L.teams.values():
            for p in R:
                if p.ss and p.ss['g'] >= 10: p.ppg = p.ss['pts'] / p.ss['g']; p.mpg = p.ss['min'] / p.ss['g']
                if self.inj.get(p.id, [0])[0] >= 60: p.ovr = max(60, p.ovr - rng.uniform(1, 4)); p.flag.add('major_inj')
        rec = L.season(self.roles, wins)
        L.champs.append((2026 + L.year - 1, champ))
        return champ, series, aw, rec
