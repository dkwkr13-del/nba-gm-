import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import { affiliateDay, affiliateIndex } from '../affiliate';
import { addDaysIso } from '../../utils/format';
import { getAvailableRotation } from '../rotation';
import { canAssignToGLeague, assignPlayerToGLeague, recallPlayerFromGLeague } from '../analyticsDevEngine';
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
