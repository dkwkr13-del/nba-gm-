import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, Team } from '../../types/game';
import {
  CUSTOM_PROSPECT_TEMPLATES,
  applyCommissionerCbaEdit,
  applyCommissionerPlayerEdit,
  computeOvrFromRatings,
  createCustomProspectObject,
  healAllPlayersOnTeam,
  insertCustomProspectIntoDraftClass,
} from '../ai/commissionerEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneTeams(): Team[] {
  return structuredClone(leagueData.teams);
}

describe('Phase 10A: Commissioner God Mode, Player Editor & Custom Prospect Generator (§74)', () => {
  it('edits player ratings, OVR, salary, NTC, clears injury, and transfers team while syncing both teams payroll & OVR', () => {
    const teams = cloneTeams();
    const lal = teams.find((t) => t.id === 'LAL')!;
    const bos = teams.find((t) => t.id === 'BOS')!;
    const target = lal.players.find((p) => !p.isTwoWay)!;
    const prevLalCount = lal.players.length;
    const prevBosCount = bos.players.length;

    const newRatings = { off: 96, def: 92, sht: 95, ply: 94, ath: 91, iq: 96 };
    const expectedOvr = computeOvrFromRatings(newRatings);
    expect(expectedOvr).toBeGreaterThanOrEqual(93);

    const res = applyCommissionerPlayerEdit({
      teams,
      playerId: target.id,
      edit: {
        name: `${target.name} Prime`,
        pos: 'PG',
        age: 24,
        teamId: 'BOS',
        ovr: expectedOvr,
        ratings: newRatings,
        salary: 52_000_000,
        contract: '4yr / $208M',
        isExpiring: false,
        isTwoWay: false,
        hasNtc: true,
        fatigue: 0,
        clearInjury: true,
        customInjury: null,
      },
      season: '2026-27',
      currentDate: '2026-10-15',
    });

    expect(res.movedTeam).toBe(true);
    expect(res.updatedPlayer?.ovr).toBe(expectedOvr);
    expect(res.updatedPlayer?.contract).toContain('(NTC)');
    expect(res.updatedPlayer?.injury).toBeNull();
    expect(res.updatedPlayer?.fatigue).toBe(0);

    const nextLal = res.teams.find((t) => t.id === 'LAL')!;
    const nextBos = res.teams.find((t) => t.id === 'BOS')!;
    expect(nextLal.players.length).toBe(prevLalCount - 1);
    expect(nextBos.players.length).toBe(prevBosCount + 1);
    expect(nextBos.payroll).toBeGreaterThan(bos.payroll);
  });

  it('creates custom prospects from templates and inserts them at target draft rank #1 with clean rank re-indexing', () => {
    const tpl = CUSTOM_PROSPECT_TEMPLATES.korean_pg;
    const custom = createCustomProspectObject(
      {
        ...tpl,
        destination: 'draft_class',
        targetDraftRank: 1,
      },
      'test-kor-1'
    );
    expect(custom.name).toContain('김태윤');
    expect(custom.ovr).toBe(82);
    expect(custom.potential).toBe(96);

    const nextClass = insertCustomProspectIntoDraftClass(leagueData.draft2027, custom, 1);
    expect(nextClass.length).toBe(leagueData.draft2027.length + 1);
    expect(nextClass[0].id).toBe(custom.id);
    expect(nextClass[0].rank).toBe(1);
    expect(nextClass[1].rank).toBe(2);
    expect(nextClass[nextClass.length - 1].rank).toBe(nextClass.length);
  });

  it('enforces ascending CBA cap/tax/apron ordering and heals all team injuries/fatigue cleanly', () => {
    const edited = applyCommissionerCbaEdit(leagueData.cba, {
      salaryCap: 200_000_000,
      luxuryTax: 180_000_000, // intentionally lower than cap to verify auto-clamp
      firstApron: 190_000_000,
      secondApron: 195_000_000,
    });
    expect(edited.salaryCap).toBe(200_000_000);
    expect(edited.salaryFloor).toBe(180_000_000);
    expect(edited.luxuryTax).toBeGreaterThan(edited.salaryCap);
    expect(edited.firstApron).toBeGreaterThan(edited.luxuryTax);
    expect(edited.secondApron).toBeGreaterThan(edited.firstApron);

    const teams = cloneTeams();
    const bos = teams.find((t) => t.id === 'BOS')!;
    bos.players[0].fatigue = 88;
    bos.players[0].injury = {
      team: 'BOS',
      injury: '발목 염좌',
      status: '5경기 결장',
      severity: 'managed',
      gamesOut: 5,
    };
    const healed = healAllPlayersOnTeam(teams, 'BOS');
    expect(healed.healedCount).toBeGreaterThanOrEqual(1);
    const nextBos = healed.teams.find((t) => t.id === 'BOS')!;
    expect(nextBos.players[0].injury).toBeNull();
    expect(nextBos.players[0].fatigue).toBe(0);
  });
});
