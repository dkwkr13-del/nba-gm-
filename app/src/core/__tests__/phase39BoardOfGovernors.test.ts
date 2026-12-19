import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import {
  addOfficeEventToState,
  castUserBogVote,
  castUserOfficeEventVote,
  createInitialBogState,
  evaluateOfficeEventOnSim,
  finalizeBogProposalVote,
  finalizeOfficeEventVote,
  getBogApprovalThreshold,
  getOfficeEventCatalog,
  getSimpleMajorityThreshold,
  lobbyTeamOwnerOnProposal,
  removeOfficeEventVote,
  updateOfficeEventRandomSettings,
} from '../ai/boardOfGovernorsEngine';
import { createInitialBusinessState } from '../cba/businessEngine';
import { getMinQualifyingAwardGames } from '../cba/cbaRulesEngine';
import { createInitialFrontOfficeState } from '../cba/frontOfficeEngine';
import { runDraftLottery } from '../schedule-draft/offseasonEngine';
import { initializePlayoffs } from '../schedule-draft/playoffs';
import { createInitialRumorBackchannelState } from '../ai/rumorBackchannelEngine';
import { DEFAULT_LEAGUE_SETTINGS } from '../analytics/settingsEngine';
import { validateMultiTeamTradeCBA } from '../cba/tradeEngine';
import { useGameStore } from '../../state/gameStore';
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

    // 2) Award minimum games rule: 65 (standard) vs 58 (relaxed) vs 0 (repealed)
    expect(getMinQualifyingAwardGames(82, 65)).toBe(65);
    expect(getMinQualifyingAwardGames(82, 58)).toBe(58);
    expect(getMinQualifyingAwardGames(82, 0)).toBe(0);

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

describe('Phase 39-B: NBA League Office Random Events & Bidirectional Rule Add/Repeal Voting', () => {
  it('enforces 16/30 simple majority vs 23/30 supermajority and applies +$6.0M Global Games cash dividend', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const biz = createInitialBusinessState(lal);
    const fo = createInitialFrontOfficeState(lal, teams, initialCba, '2026-10-20');
    const bog = createInitialBogState({
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      cba: initialCba,
      currentDate: '2026-10-20',
    });

    expect(getSimpleMajorityThreshold(30)).toBe(16);
    expect(bog.officeEvents?.length).toBe(1);
    const ev = bog.officeEvents![0];
    expect(ev.id).toBe('office_global_games_tour');
    expect(ev.threshold).toBe(16);
    expect(ev.deadlineDate).toBe('2026-10-27');

    // Set 17 YES votes (>= 16 simple majority, < 23 supermajority) -> MUST PASS
    const voted = castUserOfficeEventVote(bog, ev.id, 'yes');
    voted.officeEvents![0].teamVotes.forEach((tv, idx) => {
      tv.stance = idx < 17 ? 'yes' : 'no';
    });

    const res = finalizeOfficeEventVote({
      state: voted,
      eventId: ev.id,
      teams,
      userTeamId: 'LAL',
      business: biz,
      frontOffice: fo,
      rumorBackchannel: null,
      currentDate: '2026-10-22',
    });
    expect(res.passed).toBe(true);
    expect(res.business!.cashReserve).toBe(biz.cashReserve + 6_000_000);
    expect(res.business!.fanSatisfaction).toBe(Math.min(100, biz.fanSatisfaction + 6));
    expect(res.state.enactedHistory[0].source).toBe('office_event');
  });

  it('supports bidirectional rule REPEAL -> RE-ADD (Play-In deletion skips Play-In straight to R1)', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const biz = createInitialBusinessState(lal);
    let bog = createInitialBogState({
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      cba: initialCba,
      currentDate: '2026-11-01',
    });

    // 1) Add Play-In repeal vote -> must be actionType 'repeal' and threshold 23/30
    const added = addOfficeEventToState({
      state: bog,
      eventId: 'office_toggle_play_in',
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      currentDate: '2026-11-01',
      cba: initialCba,
    });
    bog = added.state;
    expect(added.addedEvent?.actionType).toBe('repeal');
    expect(added.addedEvent?.threshold).toBe(23);

    // Force 24 YES votes -> passes repeal!
    const playInEv = bog.officeEvents!.find((e) => e.id === 'office_toggle_play_in')!;
    playInEv.teamVotes.forEach((tv, idx) => {
      tv.stance = idx < 24 ? 'yes' : 'no';
    });
    const fin = finalizeOfficeEventVote({
      state: bog,
      eventId: 'office_toggle_play_in',
      teams,
      userTeamId: 'LAL',
      business: biz,
      frontOffice: null,
      rumorBackchannel: null,
      currentDate: '2026-11-03',
    });
    expect(fin.passed).toBe(true);
    expect(fin.state.activeRules.playInEnabled).toBe(false);

    // 2) Verify playoffs.ts actually skips Play-In and jumps directly into Round 1 (8 series)!
    const poNoPlayIn = initializePlayoffs(teams, { playInEnabled: false });
    expect(poNoPlayIn.stage).toBe('r1');
    expect(poNoPlayIn.series.length).toBe(8);
    expect(poNoPlayIn.series.every((s) => s.round === 1 && s.bestOf === 7)).toBe(true);

    // 3) Catalog automatically flips office_toggle_play_in back to 'add' (재도입)
    const nextCatalog = getOfficeEventCatalog(fin.state.activeRules, teams.length);
    const playInItem = nextCatalog.find((c) => c.id === 'office_toggle_play_in')!;
    expect(playInItem.actionType).toBe('add');
    expect(playInItem.targetToggleValue).toBe(true);
  });

  it('respects randomness ON/OFF settings, supports direct add/delete of open office proposals, and auto-finalizes past deadline', () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const biz = createInitialBusinessState(lal);
    let bog = createInitialBogState({
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      cba: initialCba,
      currentDate: '2026-10-20',
    });

    // Remove the seeded event via direct delete
    const delRes = removeOfficeEventVote(bog, 'office_global_games_tour');
    expect(delRes.removedTitle).toContain('글로벌 게임즈');
    expect(delRes.state.officeEvents?.length).toBe(0);
    bog = delRes.state;

    // Turn OFF randomness -> sim must NOT trigger any random event even with roll = 0.01
    bog = updateOfficeEventRandomSettings(bog, { randomEventsEnabled: false });
    const simOff = evaluateOfficeEventOnSim({
      bog,
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      currentDate: '2026-11-05',
      cba: initialCba,
      business: biz,
      frontOffice: null,
      rumorBackchannel: null,
      randomFn: () => 0.01,
    });
    expect(simOff.justTriggeredEvent).toBeNull();
    expect(simOff.bog.officeEvents?.length).toBe(0);

    // Turn ON randomness (chaos) -> sim triggers a random event & inbox ballot
    const bogOn = updateOfficeEventRandomSettings(simOff.bog, {
      randomEventsEnabled: true,
      randomFrequency: 'chaos',
    });
    const simOn = evaluateOfficeEventOnSim({
      bog: bogOn,
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      currentDate: '2026-11-15',
      cba: initialCba,
      business: biz,
      frontOffice: null,
      rumorBackchannel: null,
      randomFn: () => 0.01,
    });
    expect(simOn.justTriggeredEvent).not.toBeNull();
    expect(simOn.justTriggeredEvent?.isRandomTriggered).toBe(true);
    expect(simOn.inboxMessages.length).toBeGreaterThan(0);

    // Advance past deadlineDate (+10 days) -> auto-finalizes expired open vote!
    const simExpired = evaluateOfficeEventOnSim({
      bog: updateOfficeEventRandomSettings(simOn.bog, { randomEventsEnabled: false }),
      teams: simOn.teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      currentDate: '2026-11-28',
      cba: initialCba,
      business: simOn.business,
      frontOffice: simOn.frontOffice,
      rumorBackchannel: simOn.rumorBackchannel,
    });
    expect(simExpired.bog.officeEvents?.[0].status).not.toBe('open');
    expect(simExpired.logMessages[0]).toContain('기한 만료 자동 표결');
  });

  it('applies tampering amnesty (-20% risk) and 32-team expansion approval (+$12M dividend) & syncs through Zustand store', async () => {
    const teams = structuredClone(initialTeams);
    const lal = teams.find((t) => t.id === 'LAL')!;
    const biz = createInitialBusinessState(lal);
    const rumor = createInitialRumorBackchannelState({
      teams,
      userTeamId: 'LAL',
      currentDate: '2026-12-01',
    });
    rumor.tamperingRiskScore = 45;

    let bog = createInitialBogState({
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      cba: initialCba,
      currentDate: '2026-12-01',
    });

    // 1) Tampering amnesty passes -> tamperingRiskScore drops 45 -> 25
    bog = addOfficeEventToState({
      state: bog,
      eventId: 'office_tampering_referendum',
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      currentDate: '2026-12-01',
      cba: initialCba,
    }).state;
    const tampEv = bog.officeEvents!.find((e) => e.id === 'office_tampering_referendum')!;
    tampEv.teamVotes.forEach((tv, idx) => {
      tv.stance = idx < 18 ? 'yes' : 'no';
    });
    const tampRes = finalizeOfficeEventVote({
      state: bog,
      eventId: 'office_tampering_referendum',
      teams,
      userTeamId: 'LAL',
      business: biz,
      frontOffice: null,
      rumorBackchannel: rumor,
      currentDate: '2026-12-02',
    });
    expect(tampRes.passed).toBe(true);
    expect(tampRes.rumorBackchannel!.tamperingRiskScore).toBe(25);

    // 2) Expansion greenlight passes -> +$12.0M cashReserve & expansionApproved === true
    const bogExp = addOfficeEventToState({
      state: tampRes.state,
      eventId: 'office_expansion_greenlight',
      teams,
      userTeamId: 'LAL',
      season: '2026-27',
      seasonStartYear: 2026,
      currentDate: '2026-12-05',
      cba: initialCba,
    }).state;
    const expEv = bogExp.officeEvents!.find((e) => e.id === 'office_expansion_greenlight')!;
    expEv.teamVotes.forEach((tv, idx) => {
      tv.stance = idx < 25 ? 'yes' : 'no';
    });
    const expRes = finalizeOfficeEventVote({
      state: bogExp,
      eventId: 'office_expansion_greenlight',
      teams,
      userTeamId: 'LAL',
      business: tampRes.business,
      frontOffice: null,
      rumorBackchannel: tampRes.rumorBackchannel,
      currentDate: '2026-12-06',
    });
    expect(expRes.passed).toBe(true);
    expect(expRes.state.activeRules.expansionApproved).toBe(true);
    expect(expRes.business!.cashReserve).toBe(biz.cashReserve + 12_000_000);

    // 3) Zustand store actions: add -> delete -> toggle randomness
    await useGameStore.getState().selectTeam('LAL');
    useGameStore.getState().updateOfficeEventSettings({ randomEventsEnabled: false, voteVolatilityEnabled: false });
    expect(useGameStore.getState().boardOfGovernors?.officeEventSettings?.randomEventsEnabled).toBe(false);
    useGameStore.getState().addOfficeEventVote('office_toggle_play_in');
    expect(
      useGameStore.getState().boardOfGovernors?.officeEvents?.some((e) => e.id === 'office_toggle_play_in')
    ).toBe(true);
    useGameStore.getState().deleteOfficeEventVote('office_toggle_play_in');
    expect(
      useGameStore.getState().boardOfGovernors?.officeEvents?.some((e) => e.id === 'office_toggle_play_in')
    ).toBe(false);
  });
});

