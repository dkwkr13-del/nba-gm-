import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import { createInitialBusinessState } from '../cba/businessEngine';
import {
  buildRingNightCeremony,
  completeDynastyCeremony,
  computeDynastyLegacyProfile,
  createChampionshipRingArtifact,
} from '../analytics/dynastyCeremonyEngine';
import { createInitialFrontOfficeState } from '../cba/frontOfficeEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import { useGameStore } from '../../store/gameStore';
import type { CBAConfig, SeasonHistoryRecord, Team } from '../../types/game';

const leagueData = rawLeagueData as unknown as { teams: Team[]; cba: CBAConfig };
const initialTeams = leagueData.teams;
const initialCba = leagueData.cba;

describe('Phase 40-D: Finals Ring Night, Jersey Retirement Ceremony & Dynasty Hall of Fame', () => {
  it('mints authentic franchise Finals Ring artifacts and applies GM speech rewards & bannerRaised state on completion', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    lal.wins = 61;
    const biz = createInitialBusinessState(lal);
    const fo = createInitialFrontOfficeState(lal, teams, initialCba, '2027-06-18');
    const records = createInitialLeagueRecordsState();

    // LAL has 17 historical titles -> first user-era championship mints Ring #18!
    const ring = createChampionshipRingArtifact({
      team: lal,
      season: '2026-27',
      runnerUpName: 'Boston Celtics',
      seriesScore: '4-2',
      finalsMvpName: lal.players[0].name,
      existingUserRings: 0,
    });
    expect(ring.ringNumber).toBe(18);
    expect(ring.caratCount).toBeGreaterThanOrEqual(16);
    expect(ring.rosterRecipients.length).toBe(8);
    expect(ring.bannerRaised).toBe(false);

    const ceremony = buildRingNightCeremony({
      ring,
      team: lal,
      currentDate: '2027-10-20',
    });
    expect(ceremony.type).toBe('ring_night');
    expect(ceremony.arenaProgram.length).toBe(4);

    // Complete ceremony with 'fan_tribute' (+$4.0M cash, +12 fanSatisfaction, +3 chemistry, +3 gmTrust)
    const fin = completeDynastyCeremony({
      ceremony,
      speechStyle: 'fan_tribute',
      teams,
      userTeamId: 'LAL',
      business: biz,
      frontOffice: fo,
      leagueRecords: records,
      currentDate: '2027-10-20',
    });
    expect(fin.business!.cashReserve).toBe(biz.cashReserve + 4_000_000);
    expect(fin.business!.fanSatisfaction).toBe(Math.min(100, biz.fanSatisfaction + 12));
    expect(fin.leagueRecords.championshipRings?.[0].bannerRaised).toBe(true);
    expect(fin.leagueRecords.ceremonyLog?.length).toBe(1);
    expect(fin.inboxMessage.subject).toContain('우승 반지 수여식 성료');
  });

  it('computes Dynasty Legacy Score tiers and recommends non-retired franchise jersey candidates', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const records = createInitialLeagueRecordsState();

    const baseProfile = computeDynastyLegacyProfile({
      userTeam: lal,
      seasonHistory: [],
      leagueRecords: records,
      hallOfFame: [],
    });
    expect(baseProfile.historicalTitleCount).toBe(17);
    expect(baseProfile.totalTitleCount).toBe(17);
    expect(baseProfile.jerseyCandidates.length).toBeGreaterThan(0);

    // Simulate 3 user-era championships -> reaches top '불멸의 NBA 다이너스티' tier (820+)
    const dynastyHistory: SeasonHistoryRecord[] = [0, 1, 2].map((idx) => ({
      season: `${2026 + idx}-${String(27 + idx).slice(-2)}`,
      seasonStartYear: 2026 + idx,
      championId: 'LAL',
      championName: lal.name,
      runnerUpId: 'BOS',
      runnerUpName: 'Boston Celtics',
      finalsMvp: null,
      userTeamId: 'LAL',
      userRecord: '62승 20패',
      userConfRank: 1,
      awards: {
        season: `${2026 + idx}-${String(27 + idx).slice(-2)}`,
        mvp: null,
        dpoy: null,
        roy: null,
        sixthMan: null,
        allNbaFirst: [],
        allNbaSecond: [],
        allNbaThird: [],
        allDefense: [],
        allRookie: [],
      },
      scoringLeader: null,
      reboundLeader: null,
      assistLeader: null,
      tradeCount: 2,
    }));

    const dynastyProfile = computeDynastyLegacyProfile({
      userTeam: lal,
      seasonHistory: dynastyHistory,
      leagueRecords: records,
      hallOfFame: [],
    });
    expect(dynastyProfile.userEraRings).toBe(3);
    expect(dynastyProfile.totalTitleCount).toBe(20);
    expect(dynastyProfile.legacyScore).toBeGreaterThanOrEqual(820);
    expect(dynastyProfile.tierLabel).toBe('불멸의 NBA 다이너스티');
  });

  it('auto-launches Jersey Retirement Ceremony from retireJerseyForUserTeam and completes Ring/HOF ceremonies via Zustand store', async () => {
    await useGameStore.getState().selectTeam('LAL');
    const cashBefore = useGameStore.getState().business!.cashReserve;

    // 1) Retiring a jersey automatically opens the live Jersey Retirement Ceremony modal
    const ok = await useGameStore.getState().retireJerseyForUserTeam({
      jerseyNumber: 23,
      playerName: 'LeBron James',
      honorsLabel: '4× 우승 · 4× MVP · 통산 최다 득점',
      dedicationNote: '레이커스 버블 우승과 불멸의 기록을 기리며 #23 영구결번 헌정',
    });
    expect(ok).toBe(true);
    expect(useGameStore.getState().activeCeremony?.type).toBe('jersey_retirement');
    expect(useGameStore.getState().activeCeremony?.honoreeName).toContain('#23 LeBron James');

    // Complete with 'legacy_torch' (+$2.0M cash)
    useGameStore.getState().completeActiveCeremony('legacy_torch');
    expect(useGameStore.getState().business!.cashReserve).toBe(cashBefore + 2_000_000);
    expect(useGameStore.getState().leagueRecords.ceremonyLog?.length).toBe(1);
    useGameStore.getState().closeActiveCeremony();
    expect(useGameStore.getState().activeCeremony).toBeNull();

    // 2) Open & complete Ring Night Ceremony (+$4.0M cash via 'fan_tribute')
    useGameStore.getState().openRingCeremony();
    expect(useGameStore.getState().activeCeremony?.type).toBe('ring_night');
    useGameStore.getState().completeActiveCeremony('fan_tribute');
    expect(useGameStore.getState().business!.cashReserve).toBe(cashBefore + 6_000_000);
    expect(useGameStore.getState().leagueRecords.championshipRings?.[0].bannerRaised).toBe(true);
    useGameStore.getState().closeActiveCeremony();

    // 3) Open & complete HOF Enshrinement Ceremony
    useGameStore.getState().openHofCeremony();
    expect(useGameStore.getState().activeCeremony?.type).toBe('hof_induction');
    useGameStore.getState().completeActiveCeremony('dynasty_vow');
    expect(useGameStore.getState().leagueRecords.ceremonyLog?.length).toBe(3);
  });
});
