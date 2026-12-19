import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  CBAConfig,
  DraftNightTradeProposal,
  DraftProspect,
  DraftSelection,
  OffseasonState,
  Team,
} from '../../types/game';
import {
  createNegotiationDialogueSession,
  processDialogueUserTurn,
  type DialogueWorldContext,
} from '../ai/dialogueEngine';
import {
  applyDraftNightTrade,
  evaluateDraftNightTradeAI,
  generateAiTradeDownOffers,
  validateDraftNightTrade,
} from '../schedule-draft/draftTradeEngine';
import {
  buildDraftNightIncomingCalls,
  evaluateDraftPickGrade,
  getDraftClockMeta,
} from '../schedule-draft/draftWarRoomEngine';
import { runDraftLottery } from '../schedule-draft/offseasonEngine';
import { DEFAULT_LEAGUE_SETTINGS } from '../analytics/settingsEngine';

const leagueData = rawLeagueData as unknown as {
  teams: Team[];
  cba: CBAConfig;
  draft2027: DraftProspect[];
};

function makeDraftOffseason(teams: Team[]): OffseasonState {
  const off = runDraftLottery(teams, 2027, leagueData.draft2027);
  return {
    ...off,
    stage: 'draft',
  };
}

describe('Phase 37-A: Draft Night Live War Room Engine & CBA Cash / Dialogue Sync', () => {
  const teams = structuredClone(leagueData.teams);
  const cba = leagueData.cba;
  const userTeamId = 'OKC'; // Under 2nd Apron with abundant picks for Trade-Up/Cash testing
  const secondApronTeam = teams.find((t) => t.payroll >= cba.secondApron) ?? teams[0];

  it('grades Draft Night selections into STEAL / VALUE / FAIR / REACH based on Big Board rank and positional need', () => {
    const prospectTop = leagueData.draft2027[0]; // rank #1
    const prospectMid = leagueData.draft2027[14]; // rank #15
    const okc = teams.find((t) => t.id === userTeamId)!;

    const stealSel: DraftSelection = {
      pickNumber: 10,
      round: 1,
      teamId: okc.id,
      originalTeamId: okc.id,
      prospect: prospectTop,
      salary: 6_500_000,
      contractType: 'rookie_scale_1r',
    };
    const stealEval = evaluateDraftPickGrade(stealSel, okc);
    expect(['S', 'A+']).toContain(stealEval.grade);
    expect(stealEval.tag).toBe('STEAL');
    expect(stealEval.deltaRanks).toBe(9);

    const reachSel: DraftSelection = {
      pickNumber: 5,
      round: 1,
      teamId: okc.id,
      originalTeamId: okc.id,
      prospect: prospectMid,
      salary: 9_800_000,
      contractType: 'rookie_scale_1r',
    };
    const reachEval = evaluateDraftPickGrade(reachSel, okc);
    expect(['C+', 'C']).toContain(reachEval.grade);
    expect(reachEval.tag).toBe('REACH');
    expect(reachEval.deltaRanks).toBe(-10);
  });

  it('formats real NBA Draft On-The-Clock countdowns (1R 05:00 / 2R 02:00) and urgency tiers cleanly', () => {
    expect(getDraftClockMeta(1, 300)).toMatchObject({
      totalSeconds: 300,
      formatted: '05:00',
      urgency: 'normal',
    });
    expect(getDraftClockMeta(1, 75)).toMatchObject({
      formatted: '01:15',
      urgency: 'urgent',
    });
    expect(getDraftClockMeta(2, 18)).toMatchObject({
      totalSeconds: 120,
      formatted: '00:18',
      urgency: 'buzzer',
    });
  });

  it('enforces CBA Trade Cash Considerations ($8.495M limit & 2nd Apron ban), values cash in AI eval, and records cash on applyDraftNightTrade', () => {
    const testTeams = structuredClone(teams);
    const okc = testTeams.find((t) => t.id === userTeamId)!;
    // Ensure OKC is under 2nd Apron for cash sending test
    okc.payroll = Math.min(okc.payroll, cba.salaryCap);
    const off = makeDraftOffseason(testTeams);
    // Give OKC #15 and a partner #18
    const partner = testTeams.find((t) => t.id !== userTeamId && t.payroll < cba.secondApron)!;
    off.pickSlots[14].ownerTeamId = okc.id;
    off.pickSlots[17].ownerTeamId = partner.id;
    off.currentPickIdx = 14;

    const baseProp: DraftNightTradeProposal = {
      partnerTeamId: partner.id,
      userGivePickNumbers: [15],
      partnerGivePickNumbers: [18],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
      userSendCashUsd: 0,
      partnerSendCashUsd: 0,
    };

    const cashProp: DraftNightTradeProposal = {
      ...baseProp,
      userSendCashUsd: 4_000_000,
    };

    const validCash = validateDraftNightTrade({
      teams: testTeams,
      userTeamId: okc.id,
      offseason: off,
      proposal: cashProp,
      cba,
      seasonStartYear: 2026,
    });
    expect(validCash.valid).toBe(true);

    const aiBase = evaluateDraftNightTradeAI({
      teams: testTeams,
      userTeamId: okc.id,
      offseason: off,
      proposal: baseProp,
      seasonStartYear: 2026,
    });
    const aiCash = evaluateDraftNightTradeAI({
      teams: testTeams,
      userTeamId: okc.id,
      offseason: off,
      proposal: cashProp,
      seasonStartYear: 2026,
    });
    expect(aiCash.partnerReceivesValue).toBeGreaterThan(aiBase.partnerReceivesValue);

    // Exceeding $8.495M annual cap must fail
    const overLimit = validateDraftNightTrade({
      teams: testTeams,
      userTeamId: okc.id,
      offseason: off,
      proposal: { ...baseProp, userSendCashUsd: cba.tradeCashLimit + 500_000 },
      cba,
      seasonStartYear: 2026,
    });
    expect(overLimit.valid).toBe(false);

    // 2nd Apron team sending cash must fail
    const apronTeams = structuredClone(testTeams);
    const apronUser = apronTeams.find((t) => t.id === secondApronTeam.id)!;
    const apronPartner = apronTeams.find((t) => t.id !== apronUser.id && t.payroll < cba.secondApron)!;
    apronUser.payroll = cba.secondApron + 2_000_000;
    const apronOff = structuredClone(off);
    apronOff.pickSlots[14].ownerTeamId = apronUser.id;
    apronOff.pickSlots[17].ownerTeamId = apronPartner.id;
    const apronFail = validateDraftNightTrade({
      teams: apronTeams,
      userTeamId: apronUser.id,
      offseason: apronOff,
      proposal: { ...baseProp, partnerTeamId: apronPartner.id, userSendCashUsd: 2_000_000 },
      cba,
      seasonStartYear: 2026,
    });
    expect(apronFail.valid).toBe(false);
    expect(apronFail.reasons.some((r) => r.includes('2nd Apron'))).toBe(true);

    // Apply trade and verify atomic cash tracking on teams and record summary
    const applied = applyDraftNightTrade({
      teams: testTeams,
      userTeamId: okc.id,
      offseason: off,
      proposal: cashProp,
      cba,
      date: '2027-06-24',
      season: '2026-27',
      seasonStartYear: 2026,
    });
    const nextOkc = applied.teams.find((t) => t.id === okc.id)!;
    const nextPartner = applied.teams.find((t) => t.id === partner.id)!;
    expect(nextOkc.tradeCashSent).toBe(4_000_000);
    expect(nextPartner.tradeCashReceived).toBe(4_000_000);
    expect(applied.record.summary[0].sentCash).toBe(4_000_000);
  });

  it('builds CBA-legal incoming Trade-Down calls when user is On-The-Clock and direct Trade-Up calls when rival is On-The-Clock', () => {
    const testTeams = structuredClone(teams);
    const off = makeDraftOffseason(testTeams);
    // Case 1: User is On-The-Clock at #5
    off.pickSlots[4].ownerTeamId = userTeamId;
    off.currentPickIdx = 4;
    off.activeTradeOffers = generateAiTradeDownOffers({
      teams: testTeams,
      userTeamId,
      offseason: off,
      cba,
      seasonStartYear: 2026,
    });

    const downCalls = buildDraftNightIncomingCalls({
      teams: testTeams,
      userTeamId,
      offseason: off,
      cba,
      seasonStartYear: 2026,
    });
    expect(downCalls.length).toBeGreaterThan(0);
    expect(downCalls[0].mode).toBe('trade_down');
    expect(downCalls[0].urgencyQuote.length).toBeGreaterThan(10);
    expect(downCalls[0].proposal.userGivePickNumbers).toContain(5);

    // Case 2: Rival is On-The-Clock at #12, user owns #16 & #22
    const rivalId = testTeams.find((t) => t.id !== userTeamId)!.id;
    off.pickSlots[11].ownerTeamId = rivalId;
    off.pickSlots[15].ownerTeamId = userTeamId;
    off.pickSlots[21].ownerTeamId = userTeamId;
    off.currentPickIdx = 11;

    const upCalls = buildDraftNightIncomingCalls({
      teams: testTeams,
      userTeamId,
      offseason: off,
      cba,
      seasonStartYear: 2026,
    });
    expect(upCalls.length).toBeGreaterThan(0);
    expect(upCalls[0].mode).toBe('trade_up');
    expect(upCalls[0].proposal.partnerGivePickNumbers).toContain(12);
  });

  it('parses natural Korean cash & protection modifiers inside draft_trade DialogueRoom sessions', () => {
    const testTeams = structuredClone(teams);
    const okc = testTeams.find((t) => t.id === userTeamId)!;
    okc.payroll = Math.min(okc.payroll, cba.salaryCap);
    const partner = testTeams.find((t) => t.id !== userTeamId && t.payroll < cba.secondApron)!;
    const off = makeDraftOffseason(testTeams);
    off.pickSlots[5].ownerTeamId = okc.id;
    off.pickSlots[9].ownerTeamId = partner.id;
    off.currentPickIdx = 5;

    const proposal: DraftNightTradeProposal = {
      partnerTeamId: partner.id,
      userGivePickNumbers: [6],
      partnerGivePickNumbers: [10],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: [{ year: '2028', round: '1R', desc: 'Own 1R', protection: 'top10' }],
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
      userSendCashUsd: 0,
      partnerSendCashUsd: 0,
    };

    const world: DialogueWorldContext = {
      teams: testTeams,
      userTeamId: okc.id,
      freeAgents: [],
      freeAgency: null,
      offseason: off,
      cba,
      currentDate: '2027-06-24',
      seasonStartYear: 2026,
      frontOffice: null,
      deadlineMarket: null,
      business: null,
      leagueSettings: DEFAULT_LEAGUE_SETTINGS,
      agentNetwork: null,
    };

    const { session } = createNegotiationDialogueSession(
      { domain: 'draft_trade', proposal },
      world
    );
    expect(session).not.toBeNull();

    const turn = processDialogueUserTurn({
      session: session!,
      text: '보호 조건 빼고 비보호로 가고 현금 3M 얹어줄게. 지금 바로 진행하자!',
      world,
    });
    expect(turn.session.liveTerms.draftTradeProposal?.partnerGiveFuturePicks[0].protection).toBe(
      'unprotected'
    );
    expect(turn.session.liveTerms.draftTradeProposal?.userSendCashUsd).toBe(3_000_000);
  });
});
