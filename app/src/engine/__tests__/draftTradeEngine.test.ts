import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { DraftNightTradeProposal, LeagueDataFile, Team } from '../../types/game';
import {
  applyDraftNightTrade,
  evaluateDraftNightTradeAI,
  generateAiTradeDownOffers,
  getDraftSlotTradeValue,
  getFutureTradablePicksForDraftNight,
  validateDraftNightTrade,
} from '../draftTradeEngine';
import {
  chooseAiDraftProspect,
  generateFutureDraftClass,
  getSecondRoundSalary,
  prospectToPlayer,
  resolve2027DraftPickOwnership,
  runDraftLottery,
} from '../offseasonEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA = leagueData.cba;
const PROSPECTS = leagueData.draft2027;

function buildLeagueWithOrderedRecords(): Team[] {
  return structuredClone(leagueData.teams).map((t, idx) => ({
    ...t,
    wins: 15 + idx * 2,
    losses: 67 - idx * 2,
    homeWins: 9 + idx,
    homeLosses: 32 - idx,
    awayWins: 6 + idx,
    awayLosses: 35 - idx,
    pointsFor: 8300 + idx * 45,
    pointsAgainst: 9100 - idx * 25,
    streak: 0,
    last10: [],
  }));
}

describe('Phase 5E: 60-Pick 2-Round Draft, 2027 Protections, Draft-Day Pick Trade Up/Down & Two-Way Rookies', () => {
  it('generates 60 unique slots (1R lottery + 2R pure reverse record) and accurately resolves 2027 pick protections & swaps', () => {
    const teams = buildLeagueWithOrderedRecords();
    const validIds = new Set(teams.map((t) => t.id));
    const off = runDraftLottery(teams, 2027, PROSPECTS);

    expect(off.pickSlots).toHaveLength(60);
    expect(off.draftOrder).toHaveLength(60);
    expect(off.stage).toBe('draft');
    expect(off.pickSlots.filter((s) => s.round === 1)).toHaveLength(30);
    expect(off.pickSlots.filter((s) => s.round === 2)).toHaveLength(30);

    // Every pickNumber 1..60 unique & valid ownerTeamId synced with draftOrder
    const seenPickNums = new Set<number>();
    for (let i = 0; i < 60; i++) {
      const sl = off.pickSlots[i];
      expect(sl.pickNumber).toBe(i + 1);
      expect(validIds.has(sl.ownerTeamId)).toBe(true);
      expect(validIds.has(sl.originalTeamId)).toBe(true);
      expect(off.draftOrder[i]).toBe(sl.ownerTeamId);
      seenPickNums.add(sl.pickNumber);
    }
    expect(seenPickNums.size).toBe(60);

    // Deterministic check of key 2027 protections & swaps
    const fixedOrder = teams.map((t) => t.id);
    // Construct scenario where LAL is #3 (Top-4 protected!), DAL is #10 (3-30 to CHA), NYK is #20 (to BKN), BKN is #2 & HOU is #18 (HOU swaps!)
    const custom1R = fixedOrder.filter(
      (id) => !['LAL', 'DAL', 'NYK', 'BKN', 'HOU', 'PHX', 'ATL', 'SAS', 'MIA'].includes(id)
    );
    const ordered1R = [
      custom1R[0], // #1
      'BKN', // #2 -> HOU swap!
      'LAL', // #3 -> Top-4 protected, LAL keeps!
      custom1R[1], // #4
      'ATL', // #5 -> SAS
      'PHX', // #6 -> HOU
      'SAS', // #7 -> 1-16 to SAC
      ...custom1R.slice(2, 4), // #8, #9
      'DAL', // #10 -> 3-30 to CHA
      ...custom1R.slice(4, 11), // #11..#17
      'HOU', // #18 -> swapped to BKN
      'MIA', // #19 -> 15-30 to CHA
      'NYK', // #20 -> BKN
      ...custom1R.slice(11),
    ];
    expect(ordered1R).toHaveLength(30);

    const resolved = resolve2027DraftPickOwnership(ordered1R, ordered1R);
    const r1 = new Map(resolved.filter((s) => s.round === 1).map((s) => [s.originalTeamId, s]));

    expect(r1.get('LAL')?.ownerTeamId).toBe('LAL'); // Top-4 protected!
    expect(r1.get('DAL')?.ownerTeamId).toBe('CHA'); // 3-30 conveyed to CHA
    expect(r1.get('MIA')?.ownerTeamId).toBe('CHA'); // 15-30 conveyed to CHA
    expect(r1.get('NYK')?.ownerTeamId).toBe('BKN'); // Unprotected to BKN
    expect(r1.get('ATL')?.ownerTeamId).toBe('SAS'); // Unprotected to SAS
    expect(r1.get('PHX')?.ownerTeamId).toBe('HOU'); // Unprotected to HOU
    expect(r1.get('SAS')?.ownerTeamId).toBe('SAC'); // 1-16 to SAC
    expect(r1.get('BKN')?.ownerTeamId).toBe('HOU'); // HOU exercises swap on #2 BKN
    expect(r1.get('HOU')?.ownerTeamId).toBe('BKN'); // BKN receives #18 HOU
  });

  it('uses a strictly decreasing 1..60 draft pick value curve and enforces Top-5 lottery scarcity premiums', () => {
    for (let p = 1; p < 60; p++) {
      expect(getDraftSlotTradeValue(p)).toBeGreaterThan(getDraftSlotTradeValue(p + 1));
    }
    expect(getDraftSlotTradeValue(1)).toBe(1200);
    expect(getDraftSlotTradeValue(60)).toBe(16);

    const teams = buildLeagueWithOrderedRecords();
    const off = runDraftLottery(teams, 2028, generateFutureDraftClass(2028));
    const userTeamId = off.pickSlots[11].ownerTeamId; // owns #12
    const partnerTeamId = off.pickSlots[3].ownerTeamId; // owns #4 (Top-5)

    // Lowball single #12 for #4 rejected
    const lowball: DraftNightTradeProposal = {
      partnerTeamId,
      userGivePickNumbers: [12],
      partnerGivePickNumbers: [4],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const lowEval = evaluateDraftNightTradeAI({
      teams,
      userTeamId,
      offseason: off,
      proposal: lowball,
      seasonStartYear: 2027,
    });
    expect(lowEval.accepted).toBe(false);
    expect(lowEval.threshold).toBeGreaterThanOrEqual(1.12);

    // Rich package (#12 + two future 1Rs or #42 + future 1R) accepted
    const userTeam = teams.find((t) => t.id === userTeamId)!;
    const future1Rs = getFutureTradablePicksForDraftNight(userTeam, 2028).filter((pk) => pk.round === '1R');
    const richProposal: DraftNightTradeProposal = {
      partnerTeamId,
      userGivePickNumbers: [12, 42].filter((n) => off.pickSlots[n - 1].ownerTeamId === userTeamId),
      partnerGivePickNumbers: [4],
      userGiveFuturePicks: future1Rs.slice(0, 2),
      partnerGiveFuturePicks: [],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const richEval = evaluateDraftNightTradeAI({
      teams,
      userTeamId,
      offseason: off,
      proposal: richProposal,
      seasonStartYear: 2027,
    });
    expect(richEval.partnerReceivesValue).toBeGreaterThan(lowEval.partnerReceivesValue);
    expect(richEval.accepted).toBe(true);
  });

  it('validates Draft-Night CBA legality (picks + future Stepien + NTC) and atomically transfers pick ownership', () => {
    const teams = buildLeagueWithOrderedRecords();
    const off = runDraftLottery(teams, 2028, generateFutureDraftClass(2028));
    // 1라운드 11순위 이후와 2라운드 지명권을 모두 가진 상대를 찾는다.
    const partnerTeamId = off.pickSlots[4].ownerTeamId;
    const first = off.pickSlots.find(
      (v) =>
        v.round === 1 &&
        v.pickNumber >= 11 &&
        v.ownerTeamId !== partnerTeamId &&
        off.pickSlots.some((s) => s.round === 2 && s.ownerTeamId === v.ownerTeamId)
    )!;
    const userTeamId = first.ownerTeamId;
    const user2R = off.pickSlots.find((s) => s.round === 2 && s.ownerTeamId === userTeamId)!;

    // 1. Reject already-picked slot
    const midOff = { ...off, currentPickIdx: 5 }; // picks 1..5 already completed
    const staleCheck = validateDraftNightTrade({
      teams,
      userTeamId,
      offseason: midOff,
      proposal: {
        partnerTeamId,
        userGivePickNumbers: [first.pickNumber],
        partnerGivePickNumbers: [5],
        userGiveFuturePicks: [],
        partnerGiveFuturePicks: [],
        userGivePlayerIds: [],
        partnerGivePlayerIds: [],
      },
      cba: CBA,
      seasonStartYear: 2027,
    });
    expect(staleCheck.valid).toBe(false);
    expect(staleCheck.reasons[0]).toContain('이미 지명이 완료');

    // 2. Valid Draft-Night pick-up trade on June 20 (works without regular-season deadline lock!)
    const validProposal: DraftNightTradeProposal = {
      partnerTeamId,
      userGivePickNumbers: [first.pickNumber, user2R.pickNumber],
      partnerGivePickNumbers: [5],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const okCheck = validateDraftNightTrade({
      teams,
      userTeamId,
      offseason: off,
      proposal: validProposal,
      cba: CBA,
      seasonStartYear: 2027,
    });
    expect(okCheck.valid).toBe(true);

    // 세 지명권의 소유 팀과 표시 순서가 함께 바뀌어야 한다.
    const applied = applyDraftNightTrade({
      teams,
      userTeamId,
      offseason: off,
      proposal: validProposal,
      cba: CBA,
      date: '2028-06-20',
      season: '2027-28',
      seasonStartYear: 2027,
    });
    expect(applied.offseason.pickSlots[4].ownerTeamId).toBe(userTeamId);
    expect(applied.offseason.draftOrder[4]).toBe(userTeamId);
    expect(applied.offseason.pickSlots[first.pickNumber - 1].ownerTeamId).toBe(partnerTeamId);
    expect(applied.offseason.draftOrder[first.pickNumber - 1]).toBe(partnerTeamId);
    expect(applied.offseason.pickSlots[user2R.pickNumber - 1].ownerTeamId).toBe(partnerTeamId);
    expect(applied.offseason.draftOrder[user2R.pickNumber - 1]).toBe(partnerTeamId);
    expect(applied.offseason.draftTradesCount).toBe(1);
    expect(applied.record.headline).toContain('트레이드 업');
    expect(applied.inboxMessage.subject).toContain('드래프트 당일 트레이드');
  });

  it('automatically generates CBA-legal AI Trade-Down offers when user is On The Clock and transfers the clock on acceptance', () => {
    const teams = buildLeagueWithOrderedRecords();
    const off = runDraftLottery(teams, 2028, generateFutureDraftClass(2028));
    // Place clock at #6 and let slot #6 owner be the user
    off.currentPickIdx = 5;
    const userTeamId = off.pickSlots[5].ownerTeamId;

    const offers = generateAiTradeDownOffers({
      teams,
      userTeamId,
      offseason: off,
      cba: CBA,
      seasonStartYear: 2027,
    });

    expect(offers.length).toBeGreaterThanOrEqual(1);
    expect(offers.length).toBeLessThanOrEqual(3);

    for (const o of offers) {
      expect(o.pickNumber).toBe(6);
      expect(o.proposingTeamId).not.toBe(userTeamId);
      expect(o.targetPickOffered).toBeGreaterThan(6);
      expect(o.extraPickNumbers.length + o.extraFuturePicks.length).toBeGreaterThanOrEqual(1);

      const prop: DraftNightTradeProposal = {
        partnerTeamId: o.proposingTeamId,
        userGivePickNumbers: [o.pickNumber],
        partnerGivePickNumbers: [o.targetPickOffered, ...o.extraPickNumbers],
        userGiveFuturePicks: [],
        partnerGiveFuturePicks: o.extraFuturePicks,
        userGivePlayerIds: [],
        partnerGivePlayerIds: o.extraPlayerIds,
      };
      const check = validateDraftNightTrade({
        teams,
        userTeamId,
        offseason: off,
        proposal: prop,
        cba: CBA,
        seasonStartYear: 2027,
      });
      expect(check.valid).toBe(true);
    }

    // Accepting offer #0 hands #6 clock to proposing AI team and gives user the later pick
    const first = offers[0];
    const applied = applyDraftNightTrade({
      teams,
      userTeamId,
      offseason: off,
      proposal: {
        partnerTeamId: first.proposingTeamId,
        userGivePickNumbers: [first.pickNumber],
        partnerGivePickNumbers: [first.targetPickOffered, ...first.extraPickNumbers],
        userGiveFuturePicks: [],
        partnerGiveFuturePicks: first.extraFuturePicks,
        userGivePlayerIds: [],
        partnerGivePlayerIds: first.extraPlayerIds,
      },
      cba: CBA,
      date: '2028-06-22',
      season: '2027-28',
      seasonStartYear: 2027,
    });
    expect(applied.offseason.pickSlots[5].ownerTeamId).toBe(first.proposingTeamId);
    expect(applied.offseason.pickSlots[first.targetPickOffered - 1].ownerTeamId).toBe(userTeamId);
    expect(applied.offseason.activeTradeOffers).toHaveLength(0);
  });

  it('supports Round 2 standard & two-way contracts, UDFA two-way rookies, smart AI selection, and 75-prospect future classes', () => {
    const sal31 = getSecondRoundSalary(31, CBA);
    const sal60 = getSecondRoundSalary(60, CBA);
    expect(sal31).toBeGreaterThan(sal60);
    expect(sal60).toBeGreaterThan(CBA.twoWaySalary);

    const p2rStd = prospectToPlayer(PROSPECTS[35], 'LAL', 36, 2027, sal31, 'second_round_std');
    expect(p2rStd.isTwoWay).toBe(false);
    expect(p2rStd.contract).toContain('2R-Exc');
    expect(p2rStd.draft).toBe('2027 R2 #36');
    expect(p2rStd.rookieMeta).toBeDefined();

    const p2rTw = prospectToPlayer(PROSPECTS[45], 'LAL', 46, 2027, CBA.twoWaySalary, 'two_way');
    expect(p2rTw.isTwoWay).toBe(true);
    expect(p2rTw.salary).toBe(CBA.twoWaySalary);
    expect(p2rTw.contract).toContain('TW');
    expect(p2rTw.draft).toBe('2027 R2 #46');
    expect(p2rTw.rookieMeta).toBeDefined();

    const pUdfa = prospectToPlayer(PROSPECTS[70], 'LAL', 0, 2027, CBA.twoWaySalary, 'two_way');
    expect(pUdfa.isTwoWay).toBe(true);
    expect(pUdfa.draft).toBe('2027 UDFA');
    expect(pUdfa.rookieMeta?.draftPick).toBe(61);

    // Future 2028 draft class produces 140 prospects with zero raw potential leaks
    const future2028 = generateFutureDraftClass(2028);
    expect(future2028).toHaveLength(140);
    for (const pr of future2028) {
      expect(pr.summary).not.toMatch(/잠재력\s*\d+|POT\s*\d+|OVR\s*\d+/i);
    }

    // Smart AI draft pick returns valid prospect from available pool
    const teams = buildLeagueWithOrderedRecords();
    const aiPick = chooseAiDraftProspect(teams[0], PROSPECTS.slice(0, 10), 1);
    expect(PROSPECTS.slice(0, 10).some((p) => p.id === aiPick.id)).toBe(true);
  });
});
