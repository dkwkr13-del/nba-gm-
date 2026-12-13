import { it, expect, describe } from 'vitest';
import raw from '../../data/leagueData.json';
import type { LeagueDataFile } from '../../types/game';
import { cloneInitialTeams } from '../openingReview';
import {
  applyRehabProtocolToPlayer,
  computeInjuryRiskProfile,
  shouldRestPlayerForGame,
  hasMinuteRestriction,
  applyPostGameFatigueAndMedical,
} from '../medicalEngine';
import { openingHealth } from '../injurySites';
import { addDaysIso } from '../../utils/format';

const before = (raw as unknown as LeagueDataFile).teams;
const starting = (camp = false) => cloneInitialTeams(camp).flatMap((t) => t.players);

describe('개막 재활 중인 선수의 출전 자격', () => {
  it('개막 출전 가능으로 적힌 세 선수에게 재활 중 결장을 부과하지 않는다', () => {
    const player = before.flatMap((t) => t.players).find((p) => p.name === 'Fred VanVleet')!;
    expect(player.injury?.gamesOut).toBe(0);
    expect(applyRehabProtocolToPlayer(player, 'accelerated').player).toEqual(player);
    for (const camp of [false, true]) {
      const full = starting(camp);
      expect(full.filter((p) => p.injury?.gamesOut === 0)).toHaveLength(0);
      for (const name of ['Fred VanVleet', 'Steven Adams', 'Zach Edey']) {
        const p = full.find((v) => v.name === name)!;
        expect(p.injury).toBeNull();
        expect(shouldRestPlayerForGame(p, false, false).resting).toBe(false);
        expect(shouldRestPlayerForGame(p, true, false).resting).toBe(name === 'Steven Adams');
        expect(hasMinuteRestriction(p)).toBe(name !== 'Steven Adams');
        expect(p.recovery?.remaining).toBe(20);
        const advice = computeInjuryRiskProfile(p).recommendation;
        expect(advice).not.toMatch(/정상 로테이션/);
        expect(advice).toContain(name === 'Steven Adams' ? '연전' : '24분');
        expect(p.injuryHistory?.length ?? 0).toBe(0);
      }
    }
    expect(player.injury?.gamesOut).toBe(0);
  });
  it('개막 부상 부위와 시즌 아웃을 구분한다. 남은 결장은 원자료와 같다', () => {
    const all = starting();
    const records = all.filter((p) => p.injury);
    expect(records).toHaveLength(7);
    for (const p of records) {
      const orig = before.flatMap((t) => t.players).find((v) => v.id === p.id)!;
      expect(p.injury?.gamesOut).toBe(orig.injury!.gamesOut);
      expect(p.injury?.site).toBe(
        p.name === 'Dereck Lively II' ? 'foot' : p.name === 'Donte DiVincenzo' ? 'calf' : 'knee'
      );
      expect(shouldRestPlayerForGame(p, false, true).resting).toBe(true);
      if (p.injury?.severity === 'season') expect(p.injury.major).toBe('acl');
      else if (p.injury?.site !== 'foot') expect(p.injury?.reinjuryRiskBonus).toBe(40);
    }
  });
  it('이전 경력은 지난 구단 경기 수를 감안한다. 두 번째 불러올 때 관리 기간이나 위험을 더하지 않는다', () => {
    const pool = before.flatMap((t) => t.players);
    const one = pool.find((p) => p.name === 'Fred VanVleet')!;
    const second = openingHealth(one, 2);
    expect(second.minuteCapGames).toBe(1);
    expect(second.recovery?.remaining).toBe(18);
    expect(openingHealth(second, 0)).toEqual(second);
    const late = openingHealth(one, 31);
    expect(late.recovery).toBeUndefined();
    expect(late.minuteCapGames).toBe(0);
    expect(late.injurySites?.knee?.remaining).toBe(0);
    const other = pool.find((p) => p.name === 'Jimmy Butler')!;
    const visit = openingHealth(
      { ...other, injury: { ...other.injury!, reinjuryRiskBonus: 18, rehabProtocol: 'accelerated' } },
      3
    );
    expect(visit.injury?.reinjuryRiskBonus).toBe(58);
    expect(openingHealth(visit, 3)).toEqual(visit);
  });
  it('의료진의 일시적 연전 관리는 8경기가 끝난 후 해제되고 감독의 영구 지시는 유지한다', () => {
    const t = cloneInitialTeams().find((v) => v.id === 'HOU')!;
    const p = t.players.find((v) => v.name === 'Steven Adams')!;
    t.players = [p];
    for (let i = 0; i < 8; i++) {
      expect(shouldRestPlayerForGame(p, true, false).resting).toBe(true);
      applyPostGameFatigueAndMedical({
        team: t,
        boxScore: [],
        newLogs: [],
        newInbox: [],
        isUserTeam: false,
        gameDate: addDaysIso('2026-10-28', i),
        rng: () => 0.999,
      });
    }
    expect(shouldRestPlayerForGame(p, true, false).resting).toBe(false);
    p.loadManagement = 'rest_b2b';
    expect(shouldRestPlayerForGame(p, true, false).resting).toBe(true);
  });
});
