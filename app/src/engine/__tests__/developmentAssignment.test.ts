import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import { affiliateDay, affiliateIndex, setRecallPlan, gamesLeft } from '../affiliate';
import { addDaysIso } from '../../utils/format';
import { getAvailableRotation } from '../rotation';
import { canAssignToGLeague, assignPlayerToGLeague, recallPlayerFromGLeague } from '../analyticsDevEngine';
import { applyPostGameFatigueAndMedical } from '../medicalEngine';
import type { InboxMessage } from '../../types/game';
import { restoreAssignments } from '../affiliateRecord';
import { bookRelease } from '../financeBook';

const dates = Array.from({ length: 160 }, (_, i) => addDaysIso('2026-10-25', i)).filter(
  (v) => affiliateIndex(v, 2026) > 0
);
const roster = () => {
  const t = structuredClone((data as unknown as LeagueDataFile).teams[0]);
  const base = t.players[0];
  t.wins = 6;
  t.losses = 6;
  t.players = Array.from({ length: 14 }, (_, i) => ({
    ...base,
    id: 'p' + i,
    age: i > 11 ? 20 : 27,
    ovr: 83 - i,
    isTwoWay: false,
    injury: null,
    serviceRecord: { year: 2026, total: i > 11 ? 1 : 5, team: 1, bird: 1 },
    gLeagueAssigned: false,
    gLeagueStats: undefined,
  }));
  return t;
};
const day = (t: Team, i: number, owner: string | null = null) =>
  affiliateDay([t], dates[i], 2026, owner, [], { p12: { gp: 9, min: 126 }, p13: { gp: 3, min: 12 } });
const junior = (t: Team) => t.players[13];
describe('출전이 적은 정규 계약 선수의 AI 산하팀 파견', () => {
  it('한 명만 보내고 NBA 선발과 정규 기용은 제외한다. 당일 재실행으로 출장이나 적응이 중복되지 않는다', () => {
    const t = roster();
    day(t, 7);
    expect(t.players.filter((p) => p.gLeagueAssigned).map((p) => p.id)).toEqual(['p13']);
    const before = structuredClone(t);
    day(t, 7);
    expect(t).toEqual(before);
    expect(getAvailableRotation(t, false, false, dates[7]).some((p) => p.id === 'p13')).toBe(false);
    const restored = JSON.parse(JSON.stringify(t));
    for (let i = 8; i < 50; i++) {
      day(t, i);
      day(restored, i);
      day(restored, i);
    }
    expect(t).toEqual(restored);
    expect(junior(t).gLeagueAssigned).toBe(false);
    expect(junior(t).gLeagueStats!.gp).toBeGreaterThanOrEqual(10);
    const spells = t.affiliateLog!.entries;
    expect(spells.length).toBeGreaterThan(1);
    expect(spells.every((x) => x.playerId === 'p13' && x.closed && x.games <= 6 && x.games >= 1)).toBe(true);
    expect(junior(t).gLeagueStats!.gp).toBe(spells.reduce((a, v) => a + v.games, 0));
    expect(junior(t).gLeagueStats!.gp).toBeLessThanOrEqual(26);
    expect(junior(t).gLeagueAdaptationGames).toBe(3);
    expect(t.players.find((p) => p.id === 'p12')?.gLeagueStats).toBeUndefined();
  });
  it('NBA에서 8분 이상 기회를 받는 교대 선수는 한 경기만 보충하고 소집 후 6일 내에는 다시 보내지 않는다', () => {
    const t = roster(),
      p = junior(t);
    const visit = (i: number) =>
      affiliateDay([t], dates[i], 2026, null, [], {
        p12: { gp: 10, min: 160 },
        p13: { gp: 6, min: 60 },
      });
    visit(7);
    expect(p.gLeagueAssigned).toBe(true);
    visit(8);
    expect(p.gLeagueAssigned).toBe(false);
    expect(t.affiliateLog!.entries[0]).toMatchObject({ games: 1, closed: dates[8], reason: '소집' });
    visit(9);
    expect(p.gLeagueAssigned).toBe(false);
    visit(10);
    expect(p.gLeagueAssigned).toBe(true);
  });
  it('부상자가 늘면 계획한 경기 수보다 1군 정원을 우선한다. 복귀 첫날 같은 날 두 리그에서 뛰지 않는다', () => {
    const t = roster();
    day(t, 7);
    junior(t).lastPlayedDate = dates[8];
    day(t, 8);
    expect(junior(t).gLeagueStats?.gp ?? 0).toBe(0);
    day(t, 9);
    expect(junior(t).gLeagueStats?.gp).toBe(1);
    for (const p of t.players.slice(0, 4)) p.injury = { gamesOut: 10 } as NonNullable<typeof p.injury>;
    day(t, 10);
    expect(junior(t).gLeagueAssigned).toBe(false);
    expect(junior(t).gLeagueAdaptationGames).toBe(3);
  });
  it('이전 구단의 짧은 정규 파견을 이유로 새 구단의 투웨이 실전 배정을 차단하지 않는다', () => {
    const t = roster(),
      p = junior(t);
    p.isTwoWay = true;
    p.gLeagueStats = {
      year: 2026,
      gp: 3,
      mpg: 21,
      ppg: 11,
      rpg: 7,
      apg: 3,
      fgPct: 53,
      nbaAdjPpg: 6.6,
      last: '2026-10-22',
    };
    for (let i = 0; i < 50; i++) day(t, i);
    expect(p.gLeagueStats!.gp).toBeGreaterThan(3);
    const spells = t.affiliateLog?.entries.filter((e) => e.playerId === p.id) ?? [];
    expect(spells).toHaveLength(1);
    expect(spells[0].games + 3).toBe(p.gLeagueStats!.gp);
  });
  it('사용자 명단, 확정 선발, 의료진 제한, 단기 결원, 경험 많은 선수에게는 자동 파견을 적용하지 않는다', () => {
    const owner = roster();
    day(owner, 7, owner.id);
    expect(junior(owner).gLeagueAssigned).toBe(false);
    for (const change of [
      (t: Team) => (t.starterIds = ['p13']),
      (t: Team) => (t.minutePlan = { p13: 9 }),
      (t: Team) => (junior(t).minuteCapGames = 1),
      (t: Team) => (junior(t).age = 25),
      (t: Team) => (junior(t).serviceRecord!.total = 4),
      (t: Team) => t.players.splice(0, 4),
      (t: Team) => (t.losses = 1),
    ]) {
      const t = roster();
      change(t);
      day(t, 7);
      expect(t.players.some((p) => p.gLeagueAssigned)).toBe(false);
    }
  });
  it('결원 대체 선발 1회와 해외 리그에서 늦게 온 신인도 실제 기용이 적으면 단기 실전을 갖는다', () => {
    for (const late of [true, false]) {
      const t = roster();
      t.wins = 12;
      t.losses = 10;
      const p = junior(t);
      if (late) {
        p.age = 25;
        p.serviceRecord!.total = 0;
      }
      const box = {
        p12: { gp: 20, min: 300, starts: 0 },
        p13: { gp: 5, min: 65, starts: late ? 0 : 1 },
      };
      for (let i = 13; i < 50; i++) affiliateDay([t], dates[i], 2026, null, [], box);
      const list = t.affiliateLog!.entries;
      expect(list.length).toBeGreaterThan(1);
      expect(list.every((e) => e.playerId === 'p13' && e.games <= 4)).toBe(true);
      for (let i = 1; i < list.length; i++)
        expect(list[i].opened >= addDaysIso(list[i - 1].closed!, 6)).toBe(true);
    }
  });
  it('주전과 1군에 지속적으로 출전하는 후보 선수에게는 짧은 파견도 제안하지 않는다', () => {
    const t = roster();
    for (let i = 8; i < 50; i++)
      affiliateDay([t], dates[i], 2026, null, [], {
        p12: { gp: 12, min: 180, starts: 0 },
        p13: { gp: 6, min: 40, starts: 4 },
      });
    expect(t.affiliateLog?.entries ?? []).toEqual([]);
  });
  it('시즌 마지막 날 부상 치료 중인 AI 배정자도 소속만 복귀시키며 치료 기간은 유지한다', () => {
    const t = roster(),
      p = junior(t);
    p.gLeagueAssigned = true;
    p.injury = { gamesOut: 4 } as NonNullable<typeof p.injury>;
    day(t, 49);
    expect(p.gLeagueAssigned).toBe(false);
    expect(p.injury.gamesOut).toBe(4);
  });
});

describe('CBA 제41조의 G리그 파견과 기록', () => {
  it('인정 경력 2년까지 나이와 관계없이 파견하고, 3년부터 서면 동의를 요구한다', () => {
    const t = roster(),
      p = junior(t);
    p.age = 28;
    p.serviceRecord!.total = 2;
    expect(canAssignToGLeague(t, p).allowed).toBe(true);
    p.age = 22;
    p.serviceRecord!.total = 3;
    expect(canAssignToGLeague(t, p)).toMatchObject({
      allowed: false,
      reason: expect.stringContaining('선수협회'),
    });
    p.isTwoWay = true;
    expect(canAssignToGLeague(t, p).allowed).toBe(true);
  });
  it('음수와 소수 경력, 공백 기록을 0년차로 해석하지 않는다', () => {
    const t = roster();
    const p = junior(t);
    for (const value of [-1, 0.5, NaN]) {
      p.serviceRecord!.total = value;
      expect(canAssignToGLeague(t, p, dates[3]).allowed).toBe(false);
    }
    p.serviceRecord = undefined;
    p.rookieMeta = undefined;
    expect(canAssignToGLeague(t, p, dates[3]).allowed).toBe(false);
  });
  it('반복 파견과 실제 출장을 분리하며 이탈한 선수의 파견은 원구단 장부에 남는다', () => {
    let t = roster();
    const s = (team: Team) => team.players.map((p) => [p.id, p.salary, p.contract]);
    const prev = s(t);
    t = assignPlayerToGLeague(t, 'p13', '2026-10-20').team;
    day(t, 0, t.id);
    day(t, 0, t.id);
    const no = assignPlayerToGLeague(t, 'p13', dates[0]);
    expect(no.error).toBeTruthy();
    t = recallPlayerFromGLeague(t, 'p13', dates[0]).team;
    t = assignPlayerToGLeague(t, 'p13', dates[1]).team;
    const raw = structuredClone(junior(t));
    bookRelease(t, junior(t), 2026, '웨이브', false, 0, dates[2]);
    expect(junior(t)).toEqual(raw);
    expect(s(t)).toEqual(prev);
    expect(t.affiliateLog).toEqual({
      year: 2026,
      entries: [
        expect.objectContaining({
          playerId: 'p13',
          opened: '2026-10-20',
          closed: dates[0],
          games: 1,
          reason: '소집',
          kind: 'standard',
        }),
        expect.objectContaining({
          playerId: 'p13',
          opened: dates[1],
          closed: dates[2],
          games: 0,
          reason: '방출',
          kind: 'standard',
        }),
      ],
    });
  });
  it('시즌 종료 직후 구버전 저장의 파견은 복귀 처리하고 다음 여름 파견과 시작일이 없는 과거 이력은 덧쓰지 않는다', () => {
    const t = roster(),
      p = junior(t);
    p.gLeagueAssigned = true;
    const origin = structuredClone(t);
    restoreAssignments([t], '2027-03-28');
    expect(t).toEqual(origin);
    restoreAssignments([t], '2027-04-01');
    expect(junior(t).gLeagueAssigned).toBe(false);
    expect(t.affiliateLog).toBeUndefined();
    const sent = assignPlayerToGLeague(t, p.id, '2027-06-30').team;
    const after = structuredClone(sent);
    restoreAssignments([sent], '2027-06-30');
    expect(sent).toEqual(after);
  });
  it('3월 마지막 산하 경기 후 사용자가 보낸 선수도 복귀하고 4월에는 새 파견을 거절한다', () => {
    let t = assignPlayerToGLeague(roster(), 'p13', '2027-03-22').team;
    day(t, 49, t.id);
    expect(junior(t).gLeagueAssigned).toBe(false);
    expect(t.affiliateLog!.entries[0]).toMatchObject({ closed: '2027-03-29', reason: '일정 종료', games: 1 });
    expect(assignPlayerToGLeague(t, 'p13', '2027-04-02').error).toContain('일정');
    t = assignPlayerToGLeague(t, 'p13', '2027-06-30').team;
    expect(t.affiliateLog).toMatchObject({
      year: 2027,
      entries: [expect.objectContaining({ opened: '2027-06-30', games: 0 })],
    });
    expect(junior(t).gLeagueStats?.gp).toBe(0);
  });
});

describe('장기 결장 이후의 복귀전', () => {
  const returnee = () => {
    const t = roster(),
      p = junior(t);
    p.age = 32;
    p.serviceRecord!.total = 11;
    p.minuteCapGames = 3;
    p.recovery = { remaining: 20, risk: 0 };
    p.injuryHistory = [{ injury: '발목', date: dates[10], gamesMissed: 35, rehabProtocol: 'standard' }];
    p.morale = 95;
    p.roleSatisfaction = 'happy';
    return t;
  };
  it('복귀 승인 연락에서 육성 화면으로 이동하고 소집 통지는 한 번만 보낸다', () => {
    const t = returnee(),
      p = junior(t);
    p.injury = {
      gamesOut: 1,
      missed: 34,
      injury: '발목',
      status: '회복',
      severity: 'managed',
      team: t.id,
      rehabProtocol: 'standard',
    };
    const inbox: InboxMessage[] = [];
    applyPostGameFatigueAndMedical({
      team: t,
      boxScore: [],
      gameDate: dates[10],
      isUserTeam: true,
      newLogs: [],
      newInbox: inbox,
      rng: () => 0.999,
    });
    expect(inbox.find((row) => row.id.includes('msg-heal-' + p.id))).toMatchObject({
      quickLinkTab: 'dev',
      targetPlayerId: p.id,
      body: expect.stringContaining('복귀전'),
    });
    const sent = assignPlayerToGLeague(t, p.id, dates[10]).team;
    const completed: string[] = [];
    for (let j = 0; j < 2; j++)
      affiliateDay([sent], dates[11], 2026, sent.id, [], {}, (p, note) => completed.push(p.id + note));
    expect(completed).toEqual(['p13복귀전 완료']);
  });
  it('파견 시 두 서면 동의를 기록하며 24분 이내 한 경기 후 수동 구단도 즉시 복귀시킨다', () => {
    const before = returnee();
    const sent = assignPlayerToGLeague(before, 'p13', dates[10]);
    expect(sent.error).toBeUndefined();
    const t = JSON.parse(JSON.stringify(sent.team)) as Team;
    const p = junior(t);
    expect(t.affiliateLog!.entries[0]).toMatchObject({
      service: 11,
      kind: 'standard',
      rehab: { cleared: dates[10], missed: 35, player: dates[10], association: dates[10] },
    });
    expect(junior(before).recovery?.assignment).toBeUndefined();
    expect(setRecallPlan(t, dates[10], 'p13', 0, 0, 2)).toBeUndefined();
    day(t, 11, t.id);
    expect(p.gLeagueStats?.gp).toBe(1);
    expect(p.gLeagueStats!.mpg!).toBeLessThanOrEqual(24);
    expect(p.gLeagueAssigned).toBe(false);
    expect(p.minuteCapGames).toBe(2);
    expect(t.affiliateLog!.entries[0]).toMatchObject({ closed: dates[11], games: 1, reason: '복귀전 완료' });
    expect(canAssignToGLeague(t, p, dates[11]).allowed).toBe(false);
    day(t, 12, t.id);
    expect(p.gLeagueStats?.gp).toBe(1);
  });
  it('경기 전 재발하면 복귀전·시간 제한을 소비하지 않고 1군에서 치료한다', () => {
    const t = assignPlayerToGLeague(returnee(), 'p13', dates[10]).team;
    const p = junior(t);
    p.injury = { gamesOut: 7 } as NonNullable<typeof p.injury>;
    day(t, 11, t.id);
    expect(p.gLeagueAssigned).toBe(false);
    expect(p.minuteCapGames).toBe(3);
    expect(t.affiliateLog!.entries[0]).toMatchObject({ closed: dates[11], games: 0, reason: '치료 복귀' });
  });
  it('기간 경과, NBA 선복귀, 가속 재활, 휴식 계획, 동의 거절과 부상 중에는 복귀전 불가', () => {
    for (const change of [
      (p: Team['players'][number]) => (p.recovery = undefined),
      (p: Team['players'][number]) => (p.recovery!.risk = 18),
      (p: Team['players'][number]) => (p.roleSatisfaction = 'trade_request' as const),
      (p: Team['players'][number]) => (p.injuryHistory![0].gamesMissed = 2),
      (p: Team['players'][number]) => (p.minuteCapGames = 0),
      (p: Team['players'][number]) => (p.lastPlayedDate = dates[11]),
      (p: Team['players'][number]) => (p.loadManagement = 'rest_next' as const),
      (p: Team['players'][number]) => (p.injury = { gamesOut: 1 } as NonNullable<typeof p.injury>),
    ]) {
      const t = returnee();
      change(junior(t));
      expect(canAssignToGLeague(t, junior(t), dates[11]).allowed).toBe(false);
    }
    const t = returnee();
    expect(canAssignToGLeague(t, junior(t), dates[9]).allowed).toBe(false);
    expect(canAssignToGLeague(t, junior(t), dates[15]).allowed).toBe(false);
  });
  it('AI 구단도 주전 여부와 경기 시간 지시를 확인하고 허용된 한 경기만 마친다', () => {
    const t = returnee();
    day(t, 10);
    expect(junior(t).gLeagueStats?.gp).toBe(1);
    expect(junior(t).gLeagueAssigned).toBe(false);
    expect(t.affiliateLog?.entries.find((v) => v.playerId === 'p13')?.reason).toBe('복귀전 완료');
    const manual = returnee();
    manual.starterIds = ['p13'];
    day(manual, 10);
    expect(junior(manual).gLeagueStats).toBeUndefined();
  });
});

describe('실전 경기 수를 기준으로 하는 예약 소집', () => {
  const begin = (two = false) => {
    const t = roster();
    const p = junior(t);
    p.isTwoWay = two;
    return assignPlayerToGLeague(t, p.id, dates[5]).team;
  };
  it.each([true, false])('지금부터 두 경기, 결장과 중복·복원·다음 파견은 따로 센다 (투웨이 %s)', (two) => {
    const original = begin(two);
    day(original, 6, original.id);
    const planned = setRecallPlan(original, dates[6], 'p13', 0, 1, 2)!;
    expect(original.affiliateLog!.entries[0].returnAt).toBeUndefined();
    expect(planned.affiliateLog!.entries[0].returnAt).toBe(3);
    const t = JSON.parse(JSON.stringify(planned)) as Team;
    const p = junior(t);
    const inbox: string[] = [];
    const advance = (i: number) =>
      affiliateDay([t], dates[i], 2026, t.id, [], {}, (v, text) => inbox.push(v.id + text));
    p.lastPlayedDate = dates[7];
    advance(7);
    p.injury = { gamesOut: 2 } as NonNullable<typeof p.injury>;
    advance(8);
    p.injury = null;
    advance(9);
    advance(9);
    expect(p.gLeagueAssigned).toBe(true);
    expect(t.affiliateLog!.entries[0].games).toBe(2);
    advance(10);
    advance(10);
    expect(inbox).toEqual(['p13예약 소집']);
    expect(t.affiliateLog!.entries[0]).toMatchObject({
      closed: dates[10],
      games: 3,
      reason: '소집',
      scheduled: true,
    });
    expect(p.gLeagueAssigned).toBe(false);
    expect(p.gLeagueAdaptationGames).toBe(3);
    const again = assignPlayerToGLeague(t, p.id, dates[10]).team;
    expect(setRecallPlan(again, dates[10], 'p13', 0, 3, 2)).toBeUndefined();
    const fresh = setRecallPlan(again, dates[10], 'p13', 1, 0, 1)!;
    day(fresh, 11, fresh.id);
    expect(fresh.affiliateLog!.entries[1]).toMatchObject({ returnAt: 1, games: 1, closed: dates[11] });
    expect(junior(fresh).gLeagueStats?.gp).toBe(4);
  });
  it('예약 변경과 취소, 다른 파견·잘못된 날짜·남은 경기 초과 거절', () => {
    const t = begin();
    for (const [date, i, n] of [
      [dates[4], 0, 1],
      [dates[5], 1, 1],
      [dates[5], 0, -1],
      [dates[5], 0, 4],
      [dates[48], 0, 2],
      [dates[49], 0, 1],
      ['2027-12-07', 0, 1],
    ] as const)
      expect(setRecallPlan(t, date, 'p13', i, 0, n)).toBeUndefined();
    expect(setRecallPlan(t, dates[5], 'p12', 0, 0, 1)).toBeUndefined();
    expect(setRecallPlan(t, dates[5], 'p13', 0, 3, 1)).toBeUndefined();
    expect(gamesLeft('2026-10-01', 2026)).toBe(50);
    expect(gamesLeft(dates[48], 2026)).toBe(1);
    const first = setRecallPlan(t, dates[5], 'p13', 0, 0, 5)!;
    const second = setRecallPlan(first, dates[5], 'p13', 0, 0, 2)!;
    expect(second.affiliateLog!.entries[0].returnAt).toBe(2);
    const cancelled = setRecallPlan(second, dates[5], 'p13', 0, 0, 0)!;
    day(cancelled, 6, cancelled.id);
    day(cancelled, 7, cancelled.id);
    expect(junior(cancelled).gLeagueAssigned).toBe(true);
    const early = recallPlayerFromGLeague(second, 'p13', dates[5]).team;
    expect(early.affiliateLog!.entries[0].scheduled).toBeUndefined();
  });
  it('결장으로 목표를 못 채워도 3월 29일에 소속팀으로 돌아오며 성공으로 보고하지 않는다', () => {
    const t = setRecallPlan(begin(), dates[48], 'p13', 0, 0, 1)!;
    const p = junior(t);
    p.lastPlayedDate = dates[49];
    const messages: string[] = [];
    affiliateDay([t], dates[49], 2026, t.id, [], {}, (_v, m) => messages.push(m));
    expect(messages).toEqual(['예약 전 일정 종료']);
    expect(p.gLeagueAssigned).toBe(false);
    expect(t.affiliateLog!.entries[0]).toMatchObject({ reason: '일정 종료', games: 0 });
  });
});
