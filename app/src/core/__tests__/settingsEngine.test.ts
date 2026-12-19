import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, InboxMessage, LeagueDataFile, MultiTeamTradeProposal, Team } from '../../types/game';
import { applyPostGameFatigueAndMedical } from '../match/medicalEngine';
import { rolloverToNextSeason } from '../schedule-draft/offseasonEngine';
import { assignScoutToProspect, createInitialScoutingState } from '../schedule-draft/scoutingEngine';
import {
  DEFAULT_LEAGUE_SETTINGS,
  LEAGUE_PRESETS,
  detectActivePreset,
  normalizeLeagueSettings,
  validateSaveSnapshotJson,
} from '../analytics/settingsEngine';
import { evaluateMultiTeamTradeAI, validateMultiTeamTradeCBA } from '../cba/tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

describe('Phase 8D: Custom League Settings & JSON Save Validation', () => {
  it('normalizes out-of-range settings, detects presets, and validates/rejects JSON backup payloads', () => {
    const norm = normalizeLeagueSettings({
      injuryFrequency: 9.9,
      capGrowthRatePct: 25,
      tradeDifficulty: 'hardcore',
    });
    expect(norm.injuryFrequency).toBe(2.0);
    expect(norm.capGrowthRatePct).toBe(10);
    expect(norm.tradeDifficulty).toBe('hardcore');
    expect(detectActivePreset(DEFAULT_LEAGUE_SETTINGS)).toBe('realistic');
    expect(detectActivePreset(LEAGUE_PRESETS.hardcore.settings)).toBe('hardcore');
    expect(detectActivePreset(norm)).toBe('custom');

    const bad = validateSaveSnapshotJson('not-json');
    expect(bad.valid).toBe(false);

    const incomplete = validateSaveSnapshotJson(JSON.stringify({ meta: {}, state: { userTeamId: 'BOS' } }));
    expect(incomplete.valid).toBe(false);

    const teams = cloneTeams();
    const validSnap = JSON.stringify({
      meta: {
        slotId: 1,
        saveName: 'OKC 백업',
        timestamp: '2027-02-12T00:00:00Z',
        season: '2026-27',
        currentDate: '2027-02-12',
        gamePhase: '올스타 브레이크',
        userTeamId: 'OKC',
        userTeamName: 'OKLAHOMA CITY THUNDER',
        teamRecord: '37승 18패',
        payroll: 217_500_000,
        version: '2.1.0',
      },
      state: {
        season: '2026-27',
        currentDate: '2027-02-12',
        gamePhase: '올스타 브레이크',
        userTeamId: 'OKC',
        teams,
        freeAgents: [],
        logs: [],
      },
    });
    const ok = validateSaveSnapshotJson(validSnap);
    expect(ok.valid).toBe(true);
    expect(ok.summary?.userTeamName).toBe('OKLAHOMA CITY THUNDER');
    expect(ok.summary?.teamCount).toBe(30);
  });

  it('enforces injuryFrequency=0.0 (zero injuries), custom capGrowthRatePct, and scoutingSpeed multipliers across engines', () => {
    // 1. injuryFrequency = 0 completely prevents injury even with rng() = 0 and extreme fatigue
    const teams = cloneTeams();
    const team = teams[0];
    const star = team.players[0];
    star.fatigue = 92;
    star.injury = null;
    const logs: ActivityLog[] = [];
    const inbox: InboxMessage[] = [];

    applyPostGameFatigueAndMedical({
      team,
      boxScore: [
        {
          playerId: star.id,
          name: star.name,
          pos: star.pos,
          min: 40,
          pts: 30,
          reb: 8,
          ast: 6,
          stl: 1,
          blk: 1,
          fgm: 11,
          fga: 20,
          tpm: 3,
          tpa: 7,
          ftm: 5,
          fta: 6,
        },
      ],
      gameDate: '2026-11-10',
      lastTeamGameDate: '2026-11-09',
      isUserTeam: true,
      newLogs: logs,
      newInbox: inbox,
      rng: () => 0.00001,
      injuryFrequency: 0,
    });
    expect(star.injury).toBeNull();

    // 2. Custom capGrowthRatePct (+3% vs +10%) scales next-season CBA salary cap accurately
    const rolled3 = rolloverToNextSeason(cloneTeams(), structuredClone(leagueData.freeAgents), leagueData.cba, 2027, 3);
    const rolled10 = rolloverToNextSeason(cloneTeams(), structuredClone(leagueData.freeAgents), leagueData.cba, 2027, 10);
    expect(rolled3.cba.salaryCap).toBe(Math.round(leagueData.cba.salaryCap * 1.03));
    expect(rolled10.cba.salaryCap).toBe(Math.round(leagueData.cba.salaryCap * 1.1));
    expect(rolled10.cba.salaryCap).toBeGreaterThan(rolled3.cba.salaryCap);

    // 3. Scouting speed (fast vs normal vs slow) changes scout trip duration
    const prospect = leagueData.draft2027[0];
    const baseScout = createInitialScoutingState(leagueData.draft2027, 2027);
    const fast = assignScoutToProspect(baseScout, 'scout-dom-1', prospect, '2026-11-01', 'fast');
    const normal = assignScoutToProspect(baseScout, 'scout-dom-1', prospect, '2026-11-01', 'normal');
    const slow = assignScoutToProspect(baseScout, 'scout-dom-1', prospect, '2026-11-01', 'slow');
    expect(fast.days).toBeLessThan(normal.days);
    expect(slow.days).toBeGreaterThan(normal.days);
  });

  it('applies tradeDifficulty thresholds and enforceSecondApron toggle inside tradeEngine', () => {
    const teams = cloneTeams();
    const bos = teams.find((t) => t.id === 'BOS')!;
    const lal = teams.find((t) => t.id === 'LAL')!;
    const pBos = bos.players.find((p) => !p.isTwoWay && p.ovr >= 78 && p.ovr < 90)!;
    const pLal = lal.players.find((p) => !p.isTwoWay && p.ovr >= 78 && p.ovr < 90)!;

    const proposal: MultiTeamTradeProposal = {
      teamIds: ['BOS', 'LAL'],
      playerTransfers: [
        { playerId: pBos.id, fromTeamId: 'BOS', toTeamId: 'LAL' },
        { playerId: pLal.id, fromTeamId: 'LAL', toTeamId: 'BOS' },
      ],
      pickTransfers: [],
    };
    const map = new Map(teams.map((t) => [t.id, t]));

    const casual = evaluateMultiTeamTradeAI(map, proposal, 'BOS', teams, '2026-12-01', 2026, 'casual');
    const realistic = evaluateMultiTeamTradeAI(map, proposal, 'BOS', teams, '2026-12-01', 2026, 'realistic');
    const hardcore = evaluateMultiTeamTradeAI(map, proposal, 'BOS', teams, '2026-12-01', 2026, 'hardcore');

    expect(casual.evaluations[0].threshold).toBeLessThan(realistic.evaluations[0].threshold);
    expect(hardcore.evaluations[0].threshold).toBeGreaterThan(realistic.evaluations[0].threshold);

    // 2nd Apron aggregation check: push BOS above 2nd Apron and aggregate 2 players for 1 higher-paid player
    bos.payroll = leagueData.cba.secondApron + 5_000_000;
    const lowPair = bos.players.filter((p) => !p.isTwoWay && p.salary >= 4_000_000 && p.salary <= 18_000_000).slice(0, 2);
    const highTarget = lal.players.find(
      (p) => !p.isTwoWay && p.salary > Math.max(...lowPair.map((x) => x.salary)) && p.salary <= lowPair.reduce((s, x) => s + x.salary, 0)
    );
    if (lowPair.length === 2 && highTarget) {
      const aggProp: MultiTeamTradeProposal = {
        teamIds: ['BOS', 'LAL'],
        playerTransfers: [
          { playerId: lowPair[0].id, fromTeamId: 'BOS', toTeamId: 'LAL' },
          { playerId: lowPair[1].id, fromTeamId: 'BOS', toTeamId: 'LAL' },
          { playerId: highTarget.id, fromTeamId: 'LAL', toTeamId: 'BOS' },
        ],
        pickTransfers: [],
      };
      const strictCheck = validateMultiTeamTradeCBA(map, aggProp, leagueData.cba, '2026-12-01', 2026, {
        enforceSecondApron: true,
      });
      const relaxedCheck = validateMultiTeamTradeCBA(map, aggProp, leagueData.cba, '2026-12-01', 2026, {
        enforceSecondApron: false,
      });
      expect(strictCheck.reasons.some((r) => r.includes('2nd Apron'))).toBe(true);
      expect(relaxedCheck.reasons.some((r) => r.includes('2nd Apron'))).toBe(false);
    }
  });
});
