"""MVP 1~4단계: 선수/클래스 생성, 성장 판정, 계약가치. (룰 문서의 공식을 그대로 코드화)"""
import random, itertools
from params import *
from profiles import DP, TIER, MEAN_BUST, MEAN_STEAL, usg_bonus

_id = itertools.count(1)
SYL = ['ka', 'ri', 'mo', 'ton', 'jay', 'de', 'ma', 'lo', 'vin', 'ar', 'el', 'zo', 'ny', 'que', 'bran', 'dar',
       'ken', 'lu', 'sa', 'ti', 'ro', 'mi', 'ja', 'ce', 'dre', 'on', 'is', 'van', 'ko', 'le']
def name(rng):
    f = ''.join(rng.choice(SYL) for _ in range(rng.randint(2, 3))).capitalize()
    l = ''.join(rng.choice(SYL) for _ in range(rng.randint(2, 3))).capitalize()
    return f + ' ' + l

def interp(pts, x):
    if x <= pts[0][0]: return pts[0][1]
    for (a, y1), (b, y2) in zip(pts, pts[1:]):
        if a <= x <= b: return y1 + (y2 - y1) * (x - a) / (b - a)
    return pts[-1][1]
def to_v2(old): return interp(SCALE_V2, old)

class Player:
    __slots__ = ('id', 'name', 'age', 'ovr', 'peak', 'dp', 'arch', 'arch2', 'est', 'est_ceil', 'board',
                 'usg_vis', 'latent', 'ts', 'pick', 'draft_year', 'team', 'sal', 'years', 'rookie',
                 'hist', 'usg', 'mpg', 'ppg', 'last_ppg', 'last_usg', 'flag', 'avail', 'overseas', 'max_ovr', 'role_boost', 'ts_eff', 'last_mpg', 'ss')
    def __init__(self, **k):
        for s in self.__slots__: setattr(self, s, k.get(s))
    @property
    def usg_ceil(self): return self.usg_vis + self.latent

def usg_ceiling(ovr, arch, rng):
    """§ROLE-OPP USG_Ceil = 15 + (공격지표 − 45)×0.35 → OVR로 근사, 14~36% 클립."""
    base = 0.175 + (ovr - 70) * 0.006 + usg_bonus(arch) + rng.gauss(0, 0.02)
    return min(0.36, max(0.14, base))

# ── 1단계: 클래스 생성 ──
def make_class(rng, year):
    shock = rng.gauss(0, CLASS_SD)
    pool = []
    for _ in range(POOL):
        age = rng.choices(AGE_P, AGE_W)[0]
        ceil = CEIL_BASE + CEIL_SCALE * rng.betavariate(BETA_A, BETA_B) + (21 - age) * AGE_B + shock
        if rng.random() < HID_P: ceil += rng.choice((-1, 1)) * rng.uniform(*HID_RNG)
        tier = 'SS' if ceil >= 86 else 'AS' if ceil >= 77 else 'RP'
        dp = rng.choice(TIER[tier])
        _, bust, steal, pos, cands = DP[dp]
        arch = rng.choices(cands, (.55, .30, .15))[0]
        rest = [c for c in cands if c != arch]
        arch2 = rng.choice(rest) if rng.random() < 0.4 else None
        # 3단계 성장 판정 (§86 통합: DP 버스트/스틸율 → 부상꼬리/개화 확률)
        inj_p = INJ_P * bust / MEAN_BUST; bloom_p = BLOOM_P * steal / MEAN_STEAL
        loss = max(0, rng.gauss(LOSS_M, LOSS_S)); r = rng.random()
        if r < inj_p: loss += rng.uniform(5, 14)
        elif r < inj_p + bloom_p: loss -= rng.uniform(3, 9)
        peak = ceil - loss
        now = ceil - AGE_GAP[age] + rng.gauss(0, 2)
        overseas = rng.random() < 0.15
        sig = EST_SIG[age] + (OVERSEAS_SIG if overseas else 0)
        ec = ceil + rng.gauss(0, sig) + rng.gauss(0, HYPE_SD)
        en = now + rng.gauss(0, sig * 0.6)
        board = 0.5 * ec + 0.35 * en + 0.15 * (en + (age - 20) * 2.5)
        lat = rng.uniform(*LATENT_RNG) if rng.random() < LATENT_P else 0.0
        pool.append(Player(id=next(_id), name=name(rng), age=age, ovr=now, peak=peak, dp=dp, arch=arch, arch2=arch2,
                           est=en, est_ceil=ec, board=board, usg_vis=usg_ceiling(peak, arch, rng) - lat * 0.3,
                           latent=lat, ts=0.555 + (peak - 78) * 0.002 + rng.gauss(0, 0.02), draft_year=year,
                           hist=[], flag=set(), avail=1.0, overseas=overseas, max_ovr=now, sal=0, years=0, rookie=False))
    pool.sort(key=lambda p: -p.board)
    for i, p in enumerate(pool, 1): p.pick = i if i <= PICKS else None
    return pool

# ── 2단계: 성장 판정 (매 오프시즌) ──
def grow(p, rng, role_boost=0.0):
    """피크 나이 ~26.5까지 PEAK로 수렴, 29+ 쇠퇴. 부상 이벤트·역할 성장 반영."""
    a = p.age
    if a <= 26:
        gap = p.peak - p.ovr
        step = gap / max(1, 27 - a) + rng.gauss(0, 1.0)
    elif a <= 29: step = rng.gauss(-0.3, 0.8)
    elif a <= 31: step = rng.gauss(-1.4, 1.2)
    elif a <= 34: step = rng.gauss(-2.5, 1.5)
    else: step = rng.gauss(-4.0, 1.8)
    r = rng.random()
    if r < 0.02: step -= 6; p.flag.add('major_inj')
    elif r < 0.09: step -= 2
    step += role_boost
    if role_boost > 0 and a <= 28: p.peak += role_boost * 0.6     # 역할 확대가 천장 자체를 올림
    p.ovr = min(99, p.ovr + step); p.age += 1
    p.max_ovr = max(p.max_ovr, p.ovr)
    p.avail = rng.uniform(.3, .8) if rng.random() < .12 else 0.1 if rng.random() < .015 else 1.0
    # 공개 추정치: 연차가 쌓일수록 정확 (σ 3.5 → 1.4)
    yrs = max(0, p.age - 21)
    p.est = p.ovr + rng.gauss(0, max(1.4, 3.5 - 0.5 * yrs))

# ── 4단계: 계약가치 ──
def FV(o):
    o = max(70, min(99, o))
    for (a, x), (b, y) in zip(FV_PTS, FV_PTS[1:]):
        if a <= o <= b: return x * (y / x) ** ((o - a) / (b - a))
def agecoef(a): return 1.10 if a <= 24 else 1.05 if a <= 27 else 1.0 if a <= 30 else .92 if a <= 33 else .82 if a <= 36 else .7
def value(p, t=0, ovr=None):
    o = p.ovr if ovr is None else ovr
    v = FV(o) if o >= 70 else FV(70) * 0.6
    return v * CAP_GROWTH ** t * p.avail ** 0.9
def label(p, t=0):
    if p.sal <= 0: return None
    d = value(p, t) - p.sal
    if d >= max(.25 * p.sal, .01 * CAP * CAP_GROWTH ** t): return '혜자'
    if p.years >= 2 and d <= -max(.40 * p.sal, .03 * CAP * CAP_GROWTH ** t): return '독약'
    if d <= -max(.15 * p.sal, .01 * CAP * CAP_GROWTH ** t): return '악성'
    return '적정'
def exp_drift(a):
    return 2.2 if a <= 22 else 1.0 if a <= 25 else -0.3 if a <= 29 else -1.4 if a <= 31 else -2.5 if a <= 34 else -4.0
def market_offer(p, rng, t, bubble_bonus=0.0):
    """시장 추정 OVR(노이즈+거품) → 기대 경로 평균가치로 첫해 연봉 산정 (연 5% 인상 전제)."""
    est = p.ovr + rng.gauss(0, MARKET_SD) + bubble_bonus + (rng.uniform(2, 5) if rng.random() < MARKET_BUBBLE_P else 0)
    yrs = rng.choice((4, 5)) if p.age <= 27 else rng.choice((3, 4)) if p.age <= 31 else rng.choice((1, 2))
    if est < 73: yrs = min(yrs, 2)
    o = est; num = den = 0.0
    for k in range(yrs):
        num += FV(o) * CAP_GROWTH ** k * 0.92 ** k; den += 1.05 ** k * 0.92 ** k
        o += exp_drift(p.age + k)
    sal = num / den * (1 + rng.gauss(0, .07)) * CAP_GROWTH ** t
    sal = max(MIN_SAL * CAP_GROWTH ** t, min(MAX_SAL * CAP_GROWTH ** t, sal))
    return sal, yrs, est
def rookie_salary(pick, t):
    s = interp(ROOKIE_SLOT, pick) if pick <= 30 else 1.9 if pick <= 45 else 1.5
    return s * CAP_GROWTH ** t
def trade_value(p, t):
    """잔여 계약 잉여 합계(연 10% 할인) + 젊은 선수 잠재 프리미엄. 음수 = 덤프 비용."""
    tv = 0.0; o = p.ovr
    for k in range(max(1, p.years)):
        tv += (value(p, t + k, o) - p.sal * 1.05 ** k) * 0.9 ** k
        o += 1.5 if p.age + k <= 25 else 0 if p.age + k <= 29 else -2
    if p.age <= 23: tv += max(0, p.peak - p.ovr) * 1.5
    return tv
def dump_cost(tv):
    """§CONTRACT-VALUE 덤프 환산: −$10M ≈ 2라 1장, −$25M ≈ 1라 후순위."""
    if tv >= -3: return '부담 없음'
    if tv > -15: return '2라운드 1장'
    if tv > -30: return '1라운드 후순위 1장'
    if tv > -50: return '1라운드 1장 + 2라운드'
    return '1라운드 2장 이상'
