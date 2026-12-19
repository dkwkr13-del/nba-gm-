import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import {
  castUserBogVote,
  createInitialBogState,
  finalizeBogProposalVote,
  getBogApprovalThreshold,
  lobbyTeamOwnerOnProposal,
} from '../boardOfGovernorsEngine';
import { getMinQualifyingAwardGames } from '../cbaRulesEngine';
import { runDraftLottery } from '../offseasonEngine';
import { DEFAULT_LEAGUE_SETTINGS } from '../settingsEngine';
import { validateMultiTeamTradeCBA } from '../tradeEngine';
import { useGameStore } from '../../store/gameStore';
import type { CBAConfig, DraftProspect, MultiTeamTradeProposal, Team } from '../../types/game';

const leagueData = rawLeagueData as unknown as { teams: Team[]; cba: CBAConfig };
const initialTeams = leagueData.teams;
const initialCba = leagueData.cba;

describe('Phase 39-A: NBA Board of Governors Rule Voting & League Rule Evolution', () => {
  it('generates authentic 30-team owner vote stances and allows user vote + GM lobbying to flip swing owners', () => {
    const teams = structuredClone(initialTeams);
    const bog = createInitialBogState({
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      cba: initialCba,
    });

    expect(bog.proposals.length).toBe(3);
    expect(getBogApprovalThreshold(30)).toBe(23);
    expect(getBogApprovalThreshold(32)).toBe(24);
    expect(bog.lobbyCreditsRemaining).toBe(3);

    const prop0 = bog.proposals[0];
    expect(prop0.teamVotes.length).toBe(30);
    expect(prop0.threshold).toBe(23);
    expect(prop0.teamVotes[0].isUserTeam).toBe(true);

    // Cast user YES vote
    const afterVote = castUserBogVote(bog, prop0.id, 'yes');
    const updatedProp = afterVote.proposals.find((p) => p.id === prop0.id)!;
    expect(updatedProp.userVote).toBe('yes');
    expect(updatedProp.yesCount).toBe(prop0.yesCount + 1);

    // Lobby an undecided or NO AI owner with deterministic success roll
    const targetOwner = updatedProp.teamVotes.find((v) => !v.isUserTeam && v.stance !== 'yes')!;
    const lobbyRes = lobbyTeamOwnerOnProposal({
      state: afterVote,
      proposalId: prop0.id,
      targetTeamId: targetOwner.teamId,
      desiredVote: 'yes',
      gmTrust: 85,
      deterministicRoll: 5,
    });
    expect(lobbyRes.flipped).toBe(true);
    expect(lobbyRes.state.lobbyCreditsRemaining).toBe(2);
    const propAfterLobby = lobbyRes.state.proposals.find((p) => p.id === prop0.id)!;
    expect(propAfterLobby.yesCount).toBe(updatedProp.yesCount + 1);
    expect(
      propAfterLobby.teamVotes.find((v) => v.teamId === targetOwner.teamId)?.lobbiedByUser
    ).toBe(true);
  });

  it('enforces real 23/30 supermajority pass/reject and mutates real CBA, Settings, and ActiveLeagueRules permanently', () => {
    const teams = structuredClone(initialTeams);
    const bog = createInitialBogState({
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      cba: initialCba,
    });

    // Force 24 YES votes on proposal[0] ('lottery_anti_tank') -> must PASS (>= 23)
    const riggedPass = structuredClone(bog);
    const p0 = riggedPass.proposals[0];
    p0.teamVotes.forEach((tv, idx) => {
      tv.stance = idx < 24 ? 'yes' : 'no';
    });
    const passRes = finalizeBogProposalVote({
      state: riggedPass,
      proposalId: p0.id,
      cba: initialCba,
      leagueSettings: { ...DEFAULT_LEAGUE_SETTINGS },
      currentDate: '2027-06-20',
    });
    expect(passRes.passed).toBe(true);
    expect(passRes.state.proposals[0].status).toBe('passed');
    expect(passRes.state.activeRules.lotteryWeightsMode).toBe('anti_tanking_flat');
    expect(passRes.state.enactedHistory.length).toBe(1);
    expect(passRes.inboxMessage.subject).toContain('규정 가결');

    // Force 20 YES votes on proposal[1] ('second_apron_relax_agg') -> must REJECT (< 23)
    const riggedFail = structuredClone(passRes.state);
    const p1 = riggedFail.proposals[1];
    p1.teamVotes.forEach((tv, idx) => {
      tv.stance = idx < 20 ? 'yes' : 'no';
    });
    const failRes = finalizeBogProposalVote({
      state: riggedFail,
      proposalId: p1.id,
      cba: passRes.updatedCba,
      leagueSettings: passRes.updatedSettings,
      currentDate: '2027-06-20',
    });
    expect(failRes.passed).toBe(false);
    expect(failRes.state.proposals[1].status).toBe('rejected');
    expect(failRes.state.activeRules.secondApronAllowTwoPlayerAgg).toBe(false);
    expect(failRes.inboxMessage.subject).toContain('규정 부결');
  });

  it('wires passed BOG rules directly into runDraftLottery, validateMultiTeamTradeCBA, and getMinQualifyingAwardGames', () => {
    const teams = structuredClone(initialTeams);

    // 1) Anti-tanking lottery flattening changes worst seed odds from 14.0% -> 10.0%
    const emptyProspects: DraftProspect[] = [];
    const stdLot = runDraftLottery(teams, 2027, emptyProspects, {
      rng: () => 0.42,
      lotteryWeightsMode: 'standard_2026',
    });
    const flatLot = runDraftLottery(teams, 2027, emptyProspects, {
      rng: () => 0.42,
      lotteryWeightsMode: 'anti_tanking_flat',
    });
    const stdWorstOdds = stdLot.lotteryBoard?.find((b) => b.seed === 1)?.oddsPct;
    const flatWorstOdds = flatLot.lotteryBoard?.find((b) => b.seed === 1)?.oddsPct;
    expect(stdWorstOdds).toBe(14.0);
    expect(flatWorstOdds).toBe(10.0);

    // 2) Award minimum games rule: 65 (standard) vs 58 (relaxed)
    expect(getMinQualifyingAwardGames(82, 65)).toBe(65);
    expect(getMinQualifyingAwardGames(82, 58)).toBe(58);

    // 3) 2nd Apron 2-player aggregation relaxation:
    // Construct a 2nd Apron team sending 2 players ($12M + $10M = $22M) for 1 player ($20M)
    const bos = teams.find((t) => t.id === 'BOS')!;
    const okc = teams.find((t) => t.id === 'OKC')!;
    bos.payroll = initialCba.secondApron + 5_000_000;
    const pA = { ...bos.players[0], id: 'agg-a', salary: 12_000_000, isTwoWay: false, contract: '2yr/$24M' };
    const pB = { ...bos.players[1], id: 'agg-b', salary: 10_000_000, isTwoWay: false, contract: '2yr/$20M' };
    const pC = { ...okc.players[0], id: 'agg-c', salary: 20_000_000, isTwoWay: false, contract: '2yr/$40M' };
    bos.players[0] = pA;
    bos.players[1] = pB;
    okc.players[0] = pC;

    const proposal: MultiTeamTradeProposal = {
      teamIds: ['BOS', 'OKC'],
      playerTransfers: [
        { playerId: 'agg-a', fromTeamId: 'BOS', toTeamId: 'OKC' },
        { playerId: 'agg-b', fromTeamId: 'BOS', toTeamId: 'OKC' },
        { playerId: 'agg-c', fromTeamId: 'OKC', toTeamId: 'BOS' },
      ],
      pickTransfers: [],
    };
    const teamsMap = new Map(teams.map((t) => [t.id, t]));

    // Standard CBA -> BLOCKS 2-player aggregation for 2nd Apron team
    const strictCheck = validateMultiTeamTradeCBA(teamsMap, proposal, initialCba, '2026-12-15', 2026, {
      enforceSecondApron: true,
      secondApronAllowTwoPlayerAgg: false,
    });
    expect(strictCheck.valid).toBe(false);
    expect(strictCheck.reasons.some((r) => r.includes('합산'))).toBe(true);

    // BOG Revised CBA -> ALLOWS 2-player aggregation (still enforcing 100% matching: $20M <= $22M!)
    const relaxedCheck = validateMultiTeamTradeCBA(teamsMap, proposal, initialCba, '2026-12-15', 2026, {
      enforceSecondApron: true,
      secondApronAllowTwoPlayerAgg: true,
    });
    expect(relaxedCheck.reasons.some((r) => r.includes('합산'))).toBe(false);
  });

  it('persists Board of Governors voting and finalization through Zustand store actions', async () => {
    await useGameStore.getState().selectTeam('LAL');
    const st0 = useGameStore.getState();
    expect(st0.boardOfGovernors?.proposals.length).toBe(3);

    const pid = st0.boardOfGovernors!.proposals[0].id;
    useGameStore.getState().voteBogProposal(pid, 'yes');
    expect(useGameStore.getState().boardOfGovernors!.proposals[0].userVote).toBe('yes');

    useGameStore.getState().finalizeBogProposal(pid);
    const stAfter = useGameStore.getState();
    expect(stAfter.boardOfGovernors!.proposals[0].status).not.toBe('open');
    expect(stAfter.boardOfGovernors!.enactedHistory.length).toBe(1);
    expect(stAfter.inbox[0].senderName).toContain('구단주 이사회');
  });
});
