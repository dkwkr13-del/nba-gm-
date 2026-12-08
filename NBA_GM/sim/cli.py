"""터미널 UI — python3 cli.py   (도움말: help)"""
import sys, os
from params import *
from core import *
from league import League
from engine import Season, ABBR, TEAMS, conf
import save as sv

class Game:
    def __init__(self): self.L = None; self.S = None
    def new(self, abbr, seed):
        print('가상 리그 생성 중... (로스터 미수집 → 15시즌 번인)')
        L = League(seed)
        for _ in range(15): L.season()
        L.reset_clock(); L.user = ABBR.index(abbr); self.L = L; self.S = None
        print('시작: 2026-27 프리시즌 전. 당신은 %s GM입니다.' % TEAMS[L.user][1]); self.team()

    # 표시 도우미
    def money(self, x): return '$%.1fM' % x
    def me(self): return self.L.user
    def find(self, q):
        q = q.lower(); r = []
        for t, R in self.L.teams.items():
            r += [p for p in R if q in p.name.lower() or q == str(p.id)]
        r += [p for p in self.L.fa + self.L.pending if q in p.name.lower() or q == str(p.id)]
        return r
    def line(self, p):
        ss = p.ss; g = ss['g'] if ss else 0
        st = '%4.1f/%3.1f/%3.1f' % (ss['pts'] / g, ss['reb'] / g, ss['ast'] / g) if g else '   -   '
        lb = label(p, self.L.year) or ''
        inj = self.S.inj.get(p.id) if self.S else None
        return '%5d %-18s %2d세 OVR %2d %-6s %s  %s×%d년 %s %s' % (p.id, p.name, p.age, round(p.ovr), p.arch, st,
            self.money(p.sal), p.years, lb, ('🩹' + inj[1]) if inj else '')

    # 명령
    def team(self, a=None):
        t = ABBR.index(a.upper()) if a else self.me(); L = self.L
        print('== %s %s | 페이롤 %s / 캡 %s / 택스 %s ==' % (ABBR[t], TEAMS[t][1], self.money(L.payroll(t)), self.money(L.cap()), self.money(TAX * CAP_GROWTH ** L.year)))
        for p in sorted(L.teams[t], key=lambda p: -p.est): print(self.line(p))
        if t == L.user and L.pending: print('-- 재계약 대기 (resign <id>, 시즌 시작 시 FA로 풀림) --'); [print(self.line(p)) for p in L.pending]
    def standings(self):
        S = self.S
        if not S: return print('시즌 시작 전입니다. sim 으로 시즌을 시작하세요.')
        for c, nm in (('E', '동부'), ('W', '서부')):
            print('== %s ==' % nm)
            for i, t in enumerate(S.standings(c), 1): print('%2d %s %-8s %2d-%2d %s' % (i, ABBR[t], TEAMS[t][1], *S.rec[t], '◀' if t == self.me() else ''))
    def leaders(self):
        pl = [p for R in self.L.teams.values() for p in R if p.ss and p.ss['g'] >= 10]
        if not pl: return print('기록이 없습니다.')
        for nm, k in (('득점', 'pts'), ('리바운드', 'reb'), ('어시스트', 'ast')):
            print('-- %s --' % nm)
            for p in sorted(pl, key=lambda p: -p.ss[k] / p.ss['g'])[:8]: print('  %-18s %s %.1f' % (p.name, ABBR[p.team], p.ss[k] / p.ss['g']))
    def player(self, q):
        for p in self.find(q)[:5]:
            print(self.line(p)); print('   아키타입 %s%s | USG 상한(공개) %.0f%% | TS %.1f%% | 최고 OVR %.0f | 시장추정 %.0f' % (p.arch, '/' + p.arch2 if p.arch2 else '', p.usg_vis * 100, p.ts * 100, p.max_ovr, p.est))
            print('   트레이드가치 %+.0f → %s' % (trade_value(p, self.L.year), dump_cost(trade_value(p, self.L.year))) if p.sal else '')
            for h in p.hist[-4:]: print('   %d: OVR %s 평득 %s %s %s' % (2026 + h[0], h[1], h[2], ABBR[h[3]] if h[3] is not None else '-', h[4] or ''))
    def fa(self):
        for p in self.L.fa:
            if p.sal <= 0: p.sal, p.years, _ = market_offer(p, self.L.rng, self.L.year)
        pl = sorted(self.L.fa, key=lambda p: -p.est)[:25]
        print('== FA 상위 25 (추정 OVR 순) | sign <id> =='); [print(self.line(p)) for p in pl]
    def news(self, n=15):
        for s in self.L.news[-n:]: print(s)
    def draft(self):
        if not self.L.drafted: return
        print('== 최근 드래프트 클래스 상위 20 (공개 정보: 추정치) ==')
        for p in self.L.drafted[-1][:20]: print('%2d픽 %-18s %2d세 %s | 추정 OVR %.0f (천장 %.0f) → %s' % (p.pick, p.name, p.age, p.arch, p.est, p.est_ceil, ABBR[p.team] if p.team is not None else '-'))
    def sim(self, arg='week'):
        L = self.L
        if not self.S or self.S.day >= 82 and False: self.S = Season(L, L.begin_season()); print(self.S.news[-1])
        S = self.S; n = {'day': 1, 'week': 7, 'month': 30, 'all': 82}.get(arg) or int(arg)
        before = len(S.news); S.sim_days(n)
        for s in S.news[before:][-14:]: print(s)
        m = S.rec[self.me()]; print('-- %s %d일차 | 우리 팀 %d-%d (컨퍼런스 %d위) --' % (S.label(), S.day, *m, S.standings(conf(self.me())).index(self.me()) + 1))
        if S.day >= 82: self.finish()
    def finish(self):
        champ, series, aw, rec = self.S.finish(); S = self.S
        print('\n== 플레이오프 =='); [print(' ', x) for x in series[-6:]]
        print('🏆 %s %s 우승!' % (S.final_label, TEAMS[champ][1]))
        print('== 시즌 어워드 =='); [print('  %-8s %s (%s, OVR %d, %.1f점)' % (k, p.name, ABBR[p.team], p.ovr, p.ss['pts'] / p.ss['g'])) for k, p in aw.items() if p]
        print('계약 라벨 분포: ', rec['labels']); self.S = None
        print('\n== 오프시즌 ==  드래프트·FA·재계약이 진행되었습니다. draft / fa / team 으로 확인, 다음 시즌은 sim.')
        if self.L.pending: print('재계약 대기: ', ', '.join('%s(%d)' % (p.name, p.id) for p in self.L.pending))
    def act(self, fn, a):
        print(getattr(self.L, fn)(self.me(), int(a)))
    def save(self, n):
        sv.save(n, self.L, self.S, '%s | %s | %s' % (TEAMS[self.me()][1], ('%d-%02d' % (2026 + self.L.year, (27 + self.L.year) % 100)), ('%d일차' % self.S.day) if self.S else '오프시즌'))
        print('슬롯 %s 저장 완료.' % n)
    def load(self, n):
        self.L, self.S = sv.load(n); print('슬롯 %s 불러옴: %s' % (n, sv.info(n)))
    def saves(self):
        for i in range(1, sv.SLOTS + 1): print('슬롯 %d: %s' % (i, sv.info(i) or '(비어 있음)'))

HELP = '''명령어:
  team [약칭]      로스터·계약·라벨 (혜자/악성/독약)      standings   순위       leaders   부문 1위
  player <이름|id> 선수 상세·트레이드가치             fa          FA 시장     draft     최근 드래프트
  sim [day|week|month|all|N]  시즌 진행 (시즌 시작 전이면 개막)                 news [N]  뉴스
  sign <id> FA 영입   waive <id> 방출   resign <id> 재계약
  save <1-5> / load <1-5> / saves      help / quit'''

def main():
    G = Game(); args = sys.argv[1:]
    print('NBA GM 시뮬레이터 (MVP) — 약칭 예: ' + ' '.join(ABBR)); print(HELP)
    if args and args[0] == 'load': G.load(int(args[1]))
    else:
        ab = (input('팀 약칭을 고르세요 [기본 NYK]: ').strip().upper() or 'NYK') if sys.stdin.isatty() else (args[0].upper() if args else 'NYK')
        while ab not in ABBR: ab = input('다시 입력: ').strip().upper()
        G.new(ab, int(args[1]) if len(args) > 1 else 7)
    while True:
        try: line = input('\n> ').strip()
        except EOFError: break
        if not line: continue
        c, *a = line.split(None, 1); a = a[0] if a else None
        try:
            if c in ('quit', 'q', 'exit'): break
            elif c == 'help': print(HELP)
            elif c == 'team': G.team(a)
            elif c == 'standings': G.standings()
            elif c == 'leaders': G.leaders()
            elif c == 'player': G.player(a)
            elif c == 'fa': G.fa()
            elif c == 'draft': G.draft()
            elif c == 'news': G.news(int(a) if a else 15)
            elif c == 'sim': G.sim(a or 'week')
            elif c == 'sign': G.act('sign', a)
            elif c == 'waive': G.act('waive', a)
            elif c == 'resign': G.act('resign', a)
            elif c == 'save': G.save(int(a))
            elif c == 'load': G.load(int(a))
            elif c == 'saves': G.saves()
            else: print('알 수 없는 명령. help')
        except Exception as e: print('오류:', type(e).__name__, e)

if __name__ == '__main__': main()
