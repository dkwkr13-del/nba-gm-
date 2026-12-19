import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, MultiTeamTradeProposal, Team } from '../../types/game';
import {
  buildInitialStanceMap,
  buildLeagueGmProfiles,
  buildTeamGmProfile,
  computeGmTradeModifiers,
  computePivotWatchlist,
  detectMidSeasonMarketShifts,
} from '../ai/gmTendencyEngine';
import { evaluateMultiTeamTradeAI } from '../cba/tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

describe('Phase 13A: 리그 30구단 AI 단장 성향 & 트레이드 시장 동향 엔진', () => {
  const teams: Team[] = structuredClone(leagueData.teams);
  const cba = leagueData.cba;

  it('전 구단 AI 단장 프로파일과 시장 개요(우승 도전·바이어·셀러·탱킹 분포)를 정확히 생성한다', () => {
    const { profiles, overview } = buildLeagueGmProfiles(teams, cba, 2026);
    expect(profiles).toHaveLength(teams.length);
    expect(overview.totalTeams).toBe(teams.length);
    expect(
      overview.contenderCount + overview.buyerCount + overview.sellerCount + overview.tankingCount
    ).toBe(teams.length);
    expect(overview.tradeBlockTotal).toBeGreaterThan(10);

    for (const p of profiles) {
      expect(p.winNowScore).toBeGreaterThanOrEqual(5);
      expect(p.winNowScore).toBeLessThanOrEqual(98);
      expect(p.futurePicksScore).toBeGreaterThanOrEqual(5);
      expect(p.futurePicksScore).toBeLessThanOrEqual(98);
      expect(p.teamNeeds.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('우승 도전 구단(BOS/DEN)과 리빌딩/탱킹 구단(BKN/CHI)의 Win-Now 및 미래 픽 가치 평가가 뚜렷이 구분된다', () => {
    const bos = teams.find((t) => t.id === 'BOS')!;
    const bkn = teams.find((t) => t.id === 'BKN')!;

    const bosProfile = buildTeamGmProfile(bos, teams, cba, 2026);
    const bknProfile = buildTeamGmProfile(bkn, teams, cba, 2026);

    expect(bosProfile.winNowScore).toBeGreaterThan(bknProfile.winNowScore);
    expect(bknProfile.futurePicksScore).toBeGreaterThan(bosProfile.futurePicksScore);
    expect(bknProfile.pickValuationMult).toBeGreaterThan(bosProfile.pickValuationMult);
    expect(['contender', 'buyer']).toContain(bosProfile.marketTier);
    expect(['tanking', 'seller']).toContain(bknProfile.marketTier);
  });

  it('언터처블 보호·트레이드 블록 매물 할인·팀 니즈 충족 보너스가 정확히 계산된다', () => {
    const okc = teams.find((t) => t.id === 'OKC')!;
    const bkn = teams.find((t) => t.id === 'BKN')!;
    const okcProfile = buildTeamGmProfile(okc, teams, cba, 2026);
    const bknProfile = buildTeamGmProfile(bkn, teams, cba, 2026);

    // Asking OKC to give away their untouchable star triggers untouchable protection
    expect(okcProfile.untouchables.length).toBeGreaterThan(0);
    const untouchableMod = computeGmTradeModifiers(okcProfile, [], [okcProfile.untouchables[0]]);
    expect(untouchableMod.untouchableThresholdPenalty).toBeGreaterThan(0);
    expect(untouchableMod.untouchableOutNames).toContain(okcProfile.untouchables[0].name);

    // Asking BKN for a trade-block player while sending a young prospect gives discount + need match
    if (bknProfile.tradeBlockTargets.length > 0) {
      const youngProspect = okc.players.find((p) => !p.isTwoWay && p.age <= 23 && p.ovr >= 74)!;
      const tbMod = computeGmTradeModifiers(
        bknProfile,
        [youngProspect],
        [bknProfile.tradeBlockTargets[0].player]
      );
      expect(tbMod.tradeBlockDiscount).toBeGreaterThan(0);
      expect(tbMod.needMatchBonusRatio).toBeGreaterThan(0);
    }
  });

  it('트레이드 협상 AI 평가(evaluateMultiTeamTradeAI)에 AI 단장 성향 라벨과 근거 태그(tendencyNotes)가 직접 반영된다', () => {
    const teamsMap = new Map(teams.map((t) => [t.id, t]));
    const lal = teams.find((t) => t.id === 'LAL')!;
    const okc = teams.find((t) => t.id === 'OKC')!;
    const okcProfile = buildTeamGmProfile(okc, teams, cba, 2026);
    const sga = okcProfile.untouchables[0];
    const lalRole = lal.players.find((p) => !p.isTwoWay && p.ovr >= 74 && p.ovr <= 82)!;

    const proposal: MultiTeamTradeProposal = {
      teamIds: ['LAL', 'OKC'],
      playerTransfers: [
        { playerId: lalRole.id, fromTeamId: 'LAL', toTeamId: 'OKC' },
        { playerId: sga.id, fromTeamId: 'OKC', toTeamId: 'LAL' },
      ],
      pickTransfers: [],
    };

    const res = evaluateMultiTeamTradeAI(
      teamsMap,
      proposal,
      'LAL',
      teams,
      '2026-11-15',
      2026,
      'realistic',
      cba
    );

    expect(res.evaluations).toHaveLength(1);
    const ev = res.evaluations[0];
    expect(ev.accepted).toBe(false);
    expect(ev.marketTierLabel).toBeTruthy();
    expect(ev.gmArchetypeLabel).toBeTruthy();
    expect((ev.tendencyNotes ?? []).length).toBeGreaterThan(0);
    expect(ev.threshold).toBeGreaterThanOrEqual(1.1);
  });
});

describe('Phase 13B: 시즌 중 AI 구단 노선 급변(파이어세일·부상 리툴링·바이어 급부상) & 긴급 할인 연동', () => {
  const cba = leagueData.cba;

  it('바이어 구단이 시즌 중 6승 16패·6연패로 추락하면 긴급 파이어세일 속보·소식함·루머가 자동 발송된다', () => {
    const teams: Team[] = structuredClone(leagueData.teams);
    const initialStances = buildInitialStanceMap(teams);

    // Give everyone ~20 games at .500 except PHI collapses to 5-17 (-6 streak)
    for (const t of teams) {
      t.wins = 11;
      t.losses = 11;
    }
    const phi = teams.find((t) => t.id === 'PHI')!;
    phi.wins = 5;
    phi.losses = 17;
    phi.streak = -6;

    const shiftRes = detectMidSeasonMarketShifts({
      teams,
      userTeamId: 'LAL',
      cba,
      currentDate: '2026-12-20',
      seasonStartYear: 2026,
      lastKnownStances: initialStances,
    });

    expect(shiftRes.newShifts.some((s) => s.teamId === 'PHI' && s.type === 'fire_sale')).toBe(true);
    expect(shiftRes.fireSaleTeamIds).toContain('PHI');
    expect(shiftRes.inboxMessages.some((m) => m.subject.includes('파이어세일'))).toBe(true);
    expect(shiftRes.rumors.some((r) => r.urgency === 'breaking' && r.involvedTeams.includes('PHI'))).toBe(true);

    const updatedPhi = shiftRes.teams.find((t) => t.id === 'PHI')!;
    expect(updatedPhi.gm.tradeStance).toContain('파이어세일');

    // Verify Fire-Sale team applies -7% urgent discount inside evaluateMultiTeamTradeAI
    const teamsMap = new Map(shiftRes.teams.map((t) => [t.id, t]));
    const lal = shiftRes.teams.find((t) => t.id === 'LAL')!;
    const phiVet = updatedPhi.players.find(
      (p) => !p.isTwoWay && p.ovr >= 75 && p.ovr <= 84 && !p.contract.toUpperCase().includes('NTC')
    )!;
    const lalPlayer = lal.players.find((p) => !p.isTwoWay && p.ovr >= 75 && p.ovr <= 82)!;

    const fsEval = evaluateMultiTeamTradeAI(
      teamsMap,
      {
        teamIds: ['LAL', 'PHI'],
        playerTransfers: [
          { playerId: lalPlayer.id, fromTeamId: 'LAL', toTeamId: 'PHI' },
          { playerId: phiVet.id, fromTeamId: 'PHI', toTeamId: 'LAL' },
        ],
        pickTransfers: [],
      },
      'LAL',
      shiftRes.teams,
      '2026-12-21',
      2026,
      'realistic',
      cba
    );

    expect(
      fsEval.evaluations[0].tendencyNotes?.some((n) => n.includes('파이어세일 매각 할인'))
    ).toBe(true);
  });

  it('컨텐더 구단 에이스가 20경기 장기 부상을 당하고 승률 5할 미만이면 부상 리툴링(injury_retool)이 발동하고, 셀러 구단 돌풍 시 바이어 급부상이 발동한다', () => {
    const teams: Team[] = structuredClone(leagueData.teams);
    const initialStances = buildInitialStanceMap(teams);

    for (const t of teams) {
      t.wins = 10;
      t.losses = 10;
    }

    // BOS loses top star for 22 games while 8-12
    const bos = teams.find((t) => t.id === 'BOS')!;
    bos.wins = 8;
    bos.losses = 12;
    const bosStar = bos.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr)[0];
    bosStar.injury = {
      team: 'BOS',
      injury: '무릎 반월판 손상',
      status: '22경기 결장',
      severity: 'long',
      gamesOut: 22,
    };

    // BKN (initial Seller) surges to 16-4
    const bkn = teams.find((t) => t.id === 'BKN')!;
    bkn.wins = 16;
    bkn.losses = 4;

    const res = detectMidSeasonMarketShifts({
      teams,
      userTeamId: 'LAL',
      cba,
      currentDate: '2026-12-25',
      seasonStartYear: 2026,
      lastKnownStances: initialStances,
    });

    expect(res.newShifts.some((s) => s.teamId === 'BOS' && s.type === 'injury_retool')).toBe(true);
    expect(res.newShifts.some((s) => s.teamId === 'BKN' && s.type === 'buyer_surge')).toBe(true);
  });

  it('시즌 초반에도 셀러 전환 위험 워치리스트(computePivotWatchlist)가 고연봉/경계선 AI 구단을 식별한다', () => {
    const teams: Team[] = structuredClone(leagueData.teams);
    const watchlist = computePivotWatchlist(teams, cba, 'LAL', []);
    expect(watchlist.length).toBeGreaterThanOrEqual(2);
    expect(watchlist.every((w) => w.teamId !== 'LAL')).toBe(true);
  });
});

