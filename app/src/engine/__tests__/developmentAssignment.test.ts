import { describe, it, expect } from 'vitest';
import data from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import { affiliateDay, affiliateIndex } from '../affiliate';
import { addDaysIso } from '../../utils/format';
import { getAvailableRotation } from '../rotation';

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
    for (let i = 8; i < 31; i++) {
      day(t, i);
      day(restored, i);
      day(restored, i);
    }
    expect(t).toEqual(restored);
    expect(junior(t).gLeagueAssigned).toBe(false);
    expect(junior(t).gLeagueStats!.gp).toBeGreaterThanOrEqual(10);
    expect(junior(t).gLeagueStats!.gp).toBeLessThanOrEqual(16);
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
      (t: Team) => t.players.splice(0, 3),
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
