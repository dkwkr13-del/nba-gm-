import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile, MultiTeamTradeProposal, Team } from '../../types/game';
import {
  buildLeagueGmProfiles,
  buildTeamGmProfile,
  computeGmTradeModifiers,
} from '../gmTendencyEngine';
import { evaluateMultiTeamTradeAI } from '../tradeEngine';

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
