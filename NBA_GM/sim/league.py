"""MVP 3단계(역할 엔진) + 5단계(시즌 루프). 로스터는 미수집 → 가상 리그를 번인(burn-in)으로 생성."""
import random, math
from params import *
from core import *

def ppg(mpg, usg, ts): return (mpg / 48) * 100 * usg * (0.96 + (ts - 0.50) * 3.3)

class League:
    def __init__(self, seed=1):
        self.rng = random.Random(seed); self.year = 0
        self.teams = {t: [] for t in range(30)}; self.fa = []; self.retired = []
        self.drafted = []; self.log = []; self.wins = {t: 41 for t in range(30)}
        self.coach_new = set()
        self.user = None; self.pending = []; self.news = []; self.champs = []; self.mle_used = False
        rng = self.rng
        for t in self.teams:                         # 초기 필러 (번인으로 씻겨 나감)
            for _ in range(15):
                p = Player(id=next(core_id()), name=name(rng), age=rng.randint(21, 31), ovr=rng.uniform(66, 80), peak=0,
                           dp='-', arch='RP-13', arch2=None, est=0, est_ceil=0, board=0, usg_vis=0, latent=0,
                           ts=.55, pick=None, draft_year=-1, team=t, sal=0, years=rng.randint(1, 4), rookie=False,
                           hist=[], flag=set(), avail=1, overseas=False, max_ovr=0)
                p.peak = p.ovr; p.max_ovr = p.ovr; p.est = p.ovr
                p.usg_vis = usg_ciel(p, rng); p.sal = market_offer(p, rng, 0)[0]
                self.teams[t].append(p)
        for t in self.teams: self.assign_roles(t, first=True)

    # ── 3단계: 역할/USG 배분 ──
    def assign_roles(self, t, first=False):
        rng = self.rng; R = sorted(self.teams[t], key=lambda p: -p.est)
        coach = t in self.coach_new
        for i, p in enumerate(R):
            p.mpg = MPG[i] if i < len(MPG) else 0
            # 코칭스태프가 인식하는 상한 = 보이는 상한 (+ 새 감독은 재평가 노이즈)
            p.usg = p.usg_vis + (rng.gauss(0, 0.025) if coach else 0)
        rot = [p for p in R if p.mpg > 0]
        # 팀 점유 100%: Σ usg×mpg = 48 이 되도록 상한 비례 정규화
        raw = {p.id: max(0.10, p.usg) ** 2 for p in rot}
        k = 48 / sum(raw[p.id] * p.mpg for p in rot)   # 코트 5명 USG 합 = 100%
        for p in rot: p.usg = raw[p.id] * k
        # 상한 초과분 재분배 (스타 부재 팀에서 75% 주전 / 25% 벤치 → 거품 발생 지점)
        for _ in range(3):
            over = 0
            for p in rot:
                cap = p.usg_vis + 0.03   # 코치는 인식 상한을 3%p까지 넘겨 맡김
                if p.usg > cap: over += (p.usg - cap) * p.mpg; p.usg = cap
            if over <= 0.01: break
            st = [p for p in rot[:5]]; bn = [p for p in rot[5:]]
            w = sum(max(.005, p.usg_vis + .03 - p.usg) * 1.2 * p.mpg for p in st)
            for p in st: p.usg += over * .75 * max(.005, p.usg_vis + .03 - p.usg) * 1.2 / w
            for p in bn: p.usg += over * .25 / sum(q.mpg for q in bn)
        for p in R:
            if p.mpg == 0: p.usg = 0

    # ── 3단계: 역할 판정 (§ROLE-OPP 마진 표) ──
    def judge_roles(self):
        rng = self.rng; out = []
        for t, R in self.teams.items():
            for p in R:
                p.ts_eff = None
                if not p.mpg: p.ppg = 0; continue
                true_ceil = p.usg_vis + p.latent
                ts = max(.45, p.ts - max(0, p.usg - true_ceil) * 0.6)
                p.ppg = ppg(p.mpg, p.usg, ts)
                if p.last_usg is None or p.last_ppg is None or (p.last_mpg or 0) < 8: continue   # 전 시즌 로테이션 선수만
                d_usg = p.usg - p.last_usg
                if d_usg < 0.025: continue
                margin = (true_ceil - p.usg) * 100
                ps = .75 if margin >= 2 else .50 if margin >= 0 else .25 if margin >= -2 else .08
                gain = p.ppg - p.last_ppg
                if rng.random() < ps:
                    kind = '폭발' if gain >= 5 else '부분성공'
                    boost = rng.uniform(1, 3) if kind == '폭발' else rng.uniform(0, 1)
                elif margin < -2 and rng.random() < .8:      # §ROLE-OPP: 마진 −2 미만 실패 → 80% 볼륨 거품
                    ts -= max(0.02, (p.usg - true_ceil + 0.04) * 0.65)
                    p.ppg = ppg(p.mpg, p.usg, ts); gain = p.ppg - p.last_ppg
                    kind = '거품' if gain >= 3 else '정체'
                    boost = -rng.uniform(0, 1)
                else:                                        # 정체: 기회는 늘었으나 생산 증가분 30%만 실현
                    p.ppg = p.last_ppg + gain * 0.3; gain *= 0.3
                    kind = '정체'; boost = 0
                p.flag.add(kind)
                out.append((kind, p, gain, ts - p.ts, t, p.last_ppg, p.ppg, p.age, p.last_mpg, p.mpg))
                p.role_boost = boost
        return out

    def team_rating(self, t):
        return sum((p.ovr - 70) * p.mpg * p.avail for p in self.teams[t]) / 240

    # ── 5단계: 시즌 1회 ──
    def begin_season(self):
        self.normalize_user()
        for R in self.teams.values():
            for p in R: p.role_boost = 0; p.ss = None
        self.mle_used = False
        return self.judge_roles()

    def season(self, roles=None, wins=None):
        rng = self.rng; Y = self.year
        if roles is None: roles = self.begin_season()
        if wins is None:
            r = {t: self.team_rating(t) for t in self.teams}
            m = sum(r.values()) / 30; s = (sum((v - m) ** 2 for v in r.values()) / 30) ** .5 or 1
            for t in self.teams:
                pw = min(.82, max(.18, .5 + .135 * (r[t] - m) / s))
                self.wins[t] = sum(rng.random() < pw for _ in range(82))
        else: self.wins = dict(wins)
        labels = {}
        for t, R in self.teams.items():
            for p in R:
                L = label(p, Y)
                if L: labels[L] = labels.get(L, 0) + 1
                p.hist.append((Y, round(p.ovr, 1), round(p.ppg or 0, 1), t, L))
        rec = dict(year=Y, roles=roles, labels=labels, wins=dict(self.wins))
        self.offseason(rec)
        self.log.append(rec); self.year += 1
        return rec

    def offseason(self, rec):
        rng = self.rng; Y = self.year
        for p in [p for R in self.teams.values() for p in R]:
            p.last_usg, p.last_ppg, p.last_mpg = p.usg, p.ppg, p.mpg
        # 드래프트 (역순 + 하위 14팀 상위 4픽 로터리)
        order = sorted(self.teams, key=lambda t: self.wins[t] + rng.random())
        lot = order[:14]; top4 = []
        w = [14, 14, 14, 12.5, 10.5, 9, 7.5, 6, 4.5, 3, 2, 1.5, 1, .5]
        while len(top4) < 4:
            c = rng.choices(lot, w)[0]
            if c not in top4: top4.append(c)
        o1 = top4 + [t for t in order if t not in top4]
        cls = make_class(rng, Y); seq = o1 + order
        for i, p in enumerate(cls[:PICKS]):
            t = seq[i]; p.team = t; p.rookie = True
            p.sal = rookie_salary(i + 1, Y); p.years = 4 if i < 30 else 2
            self.teams[t].append(p)
        self.drafted.append(cls)
        self.fa.extend(cls[PICKS:])
        # 성장 + 계약 연차 감소 + 은퇴
        for t, R in self.teams.items():
            for p in list(R):
                grow(p, rng, getattr(p, 'role_boost', 0) or 0)
                if p.draft_year != Y:
                    p.years -= 1
                    if p.years > 0 and not p.rookie: p.sal *= 1.05   # 연 5% 인상
                if (p.age >= 39) or (p.age >= 31 and p.ovr < 69) or (p.age >= 35 and rng.random() < .25):
                    R.remove(p); self.retired.append(p)
        for p in list(self.fa):
            grow(p, rng)
            if p.age >= 30 and p.ovr < 72 or p.ovr < 60: self.fa.remove(p)
        # 만료 계약: 재계약 or FA (거품 선수는 시장이 과대평가)
        moved = []
        for t, R in self.teams.items():
            core_line = sorted((q.est for q in R), reverse=True)[4] if len(R) > 5 else 0
            for p in list(R):
                if p.years > 0: continue
                bub = rng.uniform(1.5, 4) if '거품' in p.flag else rng.uniform(.5, 2) if '폭발' in p.flag else 0
                sal, yrs, est = market_offer(p, rng, Y + 1, bub)
                if t == self.user:
                    R.remove(p); p.team = None; p.sal, p.years = sal, yrs; p.rookie = False; self.pending.append(p); continue
                keep = p.est >= core_line and rng.random() < .7 or rng.random() < .25
                p.rookie = False; p.flag.discard('거품'); p.flag.discard('폭발')
                if keep: p.sal, p.years = sal, yrs
                else:
                    R.remove(p); p.team = None; p.sal, p.years = sal, yrs; self.fa.append(p); moved.append(p)
        # 감독 교체
        self.coach_new = {t for t in self.teams if rng.random() < COACH_CHANGE_P or self.wins[t] < 25 and rng.random() < .3}
        # FA 시장: 하위 팀부터 최고 추정치 선수 영입, 로스터 15 맞춤
        self.fa.sort(key=lambda p: -p.est)
        for _ in range(3):
            for t in sorted(self.teams, key=lambda t: self.wins[t]):
                R = self.teams[t]
                if len(R) >= 15 or not self.fa or t == self.user: continue
                payroll = sum(q.sal for q in R)
                for p in self.fa:
                    if p.sal <= 0 or payroll + p.sal <= APRON1 * CAP_GROWTH ** (Y + 1) or p.sal <= 3 * CAP_GROWTH ** (Y + 1):
                        if p.sal <= 0: p.sal, p.years, _ = market_offer(p, rng, Y + 1)
                        room = CAP * CAP_GROWTH ** (Y + 1) - payroll
                        if room > p.sal and p.est >= 76: p.sal *= 1.12   # 캡스페이스 경쟁 프리미엄 (오버페이 원천)
                        self.fa.remove(p); p.team = t; R.append(p); break
        for t, R in self.teams.items():
            if t == self.user: continue
            while len(R) > 15:
                cut = min(R, key=lambda p: p.est + (5 if p.rookie and p.pick and p.pick <= 30 else 0))
                R.remove(cut); cut.team = None; cut.sal = 0; self.fa.append(cut)
            while len(R) < 13:
                p = Player(id=next(core_id()), name=name(rng), age=rng.randint(23, 29), ovr=rng.uniform(67, 72), peak=0, dp='-',
                           arch='RP-13', arch2=None, est=0, est_ceil=0, board=0, usg_vis=0, latent=0, ts=.54, pick=None,
                           draft_year=-1, team=t, sal=MIN_SAL * CAP_GROWTH ** Y, years=1, rookie=False, hist=[], flag=set(),
                           avail=1, overseas=False, max_ovr=0)
                p.peak = p.ovr; p.est = p.ovr; p.max_ovr = p.ovr; p.usg_vis = usg_ciel(p, rng); R.append(p)
        self.fa = [p for p in self.fa if p.age < 34][:400]
        for t in self.teams: self.assign_roles(t)


    # ── GM 조작 / 시계 ──
    def filler(self, t, ovr=None):
        rng = self.rng; Y = self.year
        p = Player(id=next(core_id()), name=name(rng), age=rng.randint(23, 29), ovr=ovr or rng.uniform(67, 72), peak=0, dp='-',
                   arch='RP-13', arch2=None, est=0, est_ceil=0, board=0, usg_vis=0, latent=0, ts=.54, pick=None,
                   draft_year=-1, team=t, sal=MIN_SAL * CAP_GROWTH ** Y, years=1, rookie=False, hist=[], flag=set(),
                   avail=1, overseas=False, max_ovr=0)
        p.peak = p.ovr; p.est = p.ovr; p.max_ovr = p.ovr; p.usg_vis = usg_ciel(p, rng)
        return p
    def cap(self): return CAP * CAP_GROWTH ** self.year
    def payroll(self, t): return sum(p.sal for p in self.teams[t])
    def normalize_user(self):
        t = self.user
        if t is None: return
        R = self.teams[t]
        for p in self.pending:                       # 미결정 재계약 → FA 시장
            self.fa.append(p)
        self.pending = []
        while len(R) > 15:
            c = min(R, key=lambda p: p.est); R.remove(c); c.team = None; self.fa.append(c)
        while len(R) < 13: R.append(self.filler(t))
        self.assign_roles(t)
    def sign(self, t, pid):
        p = next((q for q in self.fa if q.id == pid), None)
        if p is None: return '그런 FA가 없습니다.'
        R = self.teams[t]
        if len(R) >= 15: return '로스터가 가득 찼습니다(15명). 먼저 방출하세요.'
        if p.sal <= 0: p.sal, p.years, _ = market_offer(p, self.rng, self.year)
        pay = self.payroll(t); capn = self.cap(); how = None
        if pay + p.sal <= capn: how = '캡 공간'
        elif p.sal <= MIN_SAL * 1.25 * CAP_GROWTH ** self.year: how = '베테랑 미니멈'
        elif p.sal <= 15.094 * CAP_GROWTH ** self.year and pay < APRON1 * CAP_GROWTH ** self.year and not self.mle_used:
            how = 'NT-MLE'; self.mle_used = True
        if how is None: return '연봉 $%.1fM: 캡 공간·미니멈·MLE 어느 것으로도 영입 불가 (페이롤 $%.1fM / 캡 $%.1fM)' % (p.sal, pay, capn)
        self.fa.remove(p); p.team = t; R.append(p); self.assign_roles(t)
        return '%s 영입 완료 (%s, $%.1fM × %d년)' % (p.name, how, p.sal, p.years)
    def resign(self, t, pid):
        p = next((q for q in self.pending if q.id == pid), None)
        if p is None: return '재계약 대기 명단에 없습니다.'
        if len(self.teams[t]) >= 15: return '로스터가 가득 찼습니다.'
        self.pending.remove(p); p.team = t; self.teams[t].append(p); self.assign_roles(t)
        return '%s 재계약 (바드 권리: 캡 초과 가능) $%.1fM × %d년' % (p.name, p.sal, p.years)
    def waive(self, t, pid):
        R = self.teams[t]; p = next((q for q in R if q.id == pid), None)
        if p is None: return '우리 팀 선수가 아닙니다.'
        if len(R) <= 13: return '로스터 최소 13명입니다.'
        R.remove(p); p.team = None; p.years = 0; p.sal = 0; self.fa.append(p); self.assign_roles(t)
        return '%s 방출 (잔여 연봉 데드캡은 MVP에서 미반영)' % p.name
    def reset_clock(self):
        """번인 종료: 현재 시점을 2026-27(인덱스 0), 물가 1.0으로 정규화."""
        n = self.year; D = CAP_GROWTH ** n
        allp = [p for R in self.teams.values() for p in R] + self.fa + self.pending
        for p in allp:
            p.sal /= D; p.draft_year -= n; p.hist = []
        for c in self.drafted:
            for p in c:
                if p not in allp: p.draft_year -= n if p.draft_year >= 0 else 0
        self.year = 0; self.log = []; self.news = []

def core_id():
    import core; return core._id
def usg_ciel(p, rng): return usg_ceiling(p.ovr, p.arch, rng)
