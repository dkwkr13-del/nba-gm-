import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type {
  CBAConfig,
  DraftProspect,
  LeagueDataFile,
  MultiTeamTradeProposal,
  Player,
  PlayoffSeries,
  PlayoffState,
  Team,
} from '../../types/game';
import {
  applyStretchWaiveToTeam,
  carryOverStretchedDeadCapOnRollover,
  computeStretchProvisionQuote,
  getPlayerPoisonPillInfo,
  getPlayerTradeKickerInfo,
  getTeamTradeCashStatus,
} from '../cba/cbaRulesEngine';
import { applyExtensionSigning } from '../cba/contractEngine';
import { rolloverToNextSeason, runDraftLottery } from '../schedule-draft/offseasonEngine';
import { applyMultiTeamTrade, validateMultiTeamTradeCBA } from '../cba/tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function cloneLeague(): {
  teams: Team[];
  freeAgents: LeagueDataFile['freeAgents'];
  cba: CBAConfig;
  prospects: DraftProspect[];
} {
  return {
    teams: structuredClone(leagueData.teams),
    freeAgents: structuredClone(leagueData.freeAgents),
    cba: structuredClone(leagueData.cba),
    prospects: structuredClone(leagueData.draft2027),
  };
}

function makeSeries(
  id: string,
  highSeedId: string,
  lowSeedId: string,
  winnerId: string
): PlayoffSeries {
  return {
    id,
    round: 0,
    conference: id.includes('-e-') ? 'East' : 'West',
    label: id,
    highSeedId,
    lowSeedId,
    highSeedNum: 7,
    lowSeedNum: 8,
    bestOf: 1,
    highWins: winnerId === highSeedId ? 1 : 0,
    lowWins: winnerId === lowSeedId ? 1 : 0,
    winnerId,
  };
}

describe('Phase 29 P0-1: 플레이인(Play-In) 탈락팀 로터리 편입 (룰_드래프트 §8)', () => {
  it('플레이인 업셋(10시드 진출 · 7시드 탈락) 시 탈락 4구단만 로터리 #11~#14에 편입하고 승자는 #15~#30에 고정한다', () => {
    const { teams, prospects } = cloneLeague();
    const east = teams.filter((t) => t.conference === 'East');
    const west = teams.filter((t) => t.conference === 'West');

    // 결정론적 승패 부여 (상위 1..15시드 순)
    east.forEach((t, i) => {
      t.wins = 60 - i * 3;
      t.losses = 82 - t.wins;
      t.pointsFor = 9000 + (15 - i) * 60;
      t.pointsAgainst = 8800;
    });
    west.forEach((t, i) => {
      t.wins = 59 - i * 3;
      t.losses = 82 - t.wins;
      t.pointsFor = 9000 + (15 - i) * 60;
      t.pointsAgainst = 8800;
    });

    // 동률 타이브레이커 검증: 동부 8시드(8위 결정전 패배) vs 서부 9시드(9/10 패배) 승률 동일하게 세팅
    // 동부: 7(east[6])이 8(east[7])에게 지고, 10(east[9])이 9(east[8])를 이긴 뒤, 10이 7마저 꺾고 8시드로 업셋 진출!
    // 서부: 7(west[6])이 8(west[7])을 이겨 7시드 확정, 10(west[9])이 9(west[8])를 이기고 8(west[7])이 10(west[9])을 이겨 8시드 확정.
    const e7 = east[6];
    const e8 = east[7];
    const e9 = east[8];
    const e10 = east[9];
    const w7 = west[6];
    const w8 = west[7];
    const w9 = west[8];
    const w10 = west[9];

    // 동부 7(8위결정전 탈락)과 서부 9(9/10 탈락)의 정규시즌 성적을 완전히 동일하게 설정 → 9/10 조기 탈락팀(w9)이 앞 시드여야 함!
    e7.wins = 40;
    e7.losses = 42;
    w9.wins = 40;
    w9.losses = 42;
    e7.pointsFor = 9100;
    e7.pointsAgainst = 9000;
    w9.pointsFor = 9100;
    w9.pointsAgainst = 9000;

    const playoffs: PlayoffState = {
      stage: 'complete',
      eastSeeds: east.slice(0, 10).map((t) => t.id),
      westSeeds: west.slice(0, 10).map((t) => t.id),
      series: [
        makeSeries('pi-e-78', e7.id, e8.id, e8.id), // e8 → 7시드 진출, e7은 8위 결정전
        makeSeries('pi-e-910', e9.id, e10.id, e10.id), // e9 탈락 (9/10), e10 진출
        makeSeries('pi-e-8th', e7.id, e10.id, e10.id), // 업셋! e10 → 8시드 진출, e7 탈락 (8th)
        makeSeries('pi-w-78', w7.id, w8.id, w7.id), // w7 → 7시드 진출
        makeSeries('pi-w-910', w9.id, w10.id, w10.id), // w9 탈락 (9/10)
        makeSeries('pi-w-8th', w8.id, w10.id, w8.id), // w8 → 8시드 진출, w10 탈락 (8th)
      ],
      championId: east[0].id,
      finalsMvp: { name: 'Test MVP', teamId: east[0].id, ppg: 30, rpg: 7, apg: 6 },
    };

    const off = runDraftLottery(teams, 2027, prospects, {
      playoffs,
      rng: () => 0.01, // 결정론적 추첨
    });

    const board = off.lotteryBoard ?? [];
    expect(board).toHaveLength(14);

    // 1) 업셋 진출한 동부 10시드(e10)와 플레이인 승자들은 로터리에 절대 포함되면 안 됨 (#15~#30 고정)
    const lotteryTeamIds = new Set(board.map((b) => b.teamId));
    expect(lotteryTeamIds.has(e10.id)).toBe(false);
    expect(lotteryTeamIds.has(e8.id)).toBe(false);
    expect(lotteryTeamIds.has(w7.id)).toBe(false);
    expect(lotteryTeamIds.has(w8.id)).toBe(false);

    // 2) 플레이인 탈락 4구단(e7, e9, w9, w10)은 정확히 #11~#14에 source='playin_loser'로 편입
    const playInSlots = board.filter((b) => b.seed >= 11).sort((a, b) => a.seed - b.seed);
    expect(playInSlots).toHaveLength(4);
    expect(playInSlots.every((b) => b.source === 'playin_loser')).toBe(true);
    expect(new Set(playInSlots.map((b) => b.teamId))).toEqual(
      new Set([e7.id, e9.id, w9.id, w10.id])
    );

    // 3) 동률 승률 타이브레이커: 9/10 패배(w9)가 8위 결정전 패배(e7)보다 앞선 로터리 시드
    const w9Entry = board.find((b) => b.teamId === w9.id)!;
    const e7Entry = board.find((b) => b.teamId === e7.id)!;
    expect(w9Entry.seed).toBeLessThan(e7Entry.seed);

    // 4) #11~#14 공식 로터리 확률 (2.0%, 1.5%, 1.0%, 0.5%) 일치
    expect(playInSlots.map((b) => b.oddsPct)).toEqual([2.0, 1.5, 1.0, 0.5]);

    // 5) 업셋 진출한 e10은 1라운드 #15~#30 구간에 originalTeamId로 존재
    const e10FirstRound = off.pickSlots.find(
      (s) => s.round === 1 && s.originalTeamId === e10.id
    )!;
    expect(e10FirstRound.pickNumber).toBeGreaterThanOrEqual(15);
    expect(e10FirstRound.pickNumber).toBeLessThanOrEqual(30);
  });

  it('플레이인 탈락팀(#11~#14)이 로터리 Top 4에 당첨되면 기적 점프 뉴스 문구(playInLotteryMiracleNote)를 생성한다', () => {
    const { teams, prospects } = cloneLeague();
    const east = teams.filter((t) => t.conference === 'East');
    const west = teams.filter((t) => t.conference === 'West');
    east.forEach((t, i) => {
      t.wins = 60 - i * 3;
      t.losses = 82 - t.wins;
    });
    west.forEach((t, i) => {
      t.wins = 59 - i * 3;
      t.losses = 82 - t.wins;
    });

    const playoffs: PlayoffState = {
      stage: 'complete',
      eastSeeds: east.slice(0, 10).map((t) => t.id),
      westSeeds: west.slice(0, 10).map((t) => t.id),
      series: [
        makeSeries('pi-e-78', east[6].id, east[7].id, east[6].id),
        makeSeries('pi-e-910', east[8].id, east[9].id, east[8].id),
        makeSeries('pi-e-8th', east[7].id, east[8].id, east[7].id),
        makeSeries('pi-w-78', west[6].id, west[7].id, west[6].id),
        makeSeries('pi-w-910', west[8].id, west[9].id, west[8].id),
        makeSeries('pi-w-8th', west[7].id, west[8].id, west[7].id),
      ],
      championId: east[0].id,
      finalsMvp: { name: 'Test MVP', teamId: east[0].id, ppg: 30, rpg: 7, apg: 6 },
    };

    // 가중치 누적 끝자락(0.996 → #14 플레이인 탈락팀)을 뽑도록 rng 주입
    let call = 0;
    const riggedRng = () => {
      call += 1;
      return call === 1 ? 0.996 : 0.05;
    };

    const off = runDraftLottery(teams, 2027, prospects, { playoffs, rng: riggedRng });
    expect(off.playInLotteryMiracleNote).toBeTruthy();
    expect(off.playInLotteryMiracleNote).toContain('플레이인 탈락팀');
  });
});

describe('Phase 29 P0-2A: 스트레치 프로비전 (2N+1 분할 방출 · 15% 룰 · 다년도 이월)', () => {
  it('2년 $40M 보장 계약 스트레치 시 5년 × 연 $8M 데드캡 · 올해 $12M 즉시 절감 및 롤오버 이월/만료가 정확히 동작한다', () => {
    const { teams, cba } = cloneLeague();
    const team = teams[0];
    const target = team.players.find((p) => !p.isTwoWay)!;
    target.salary = 20_000_000;
    target.isExpiring = false;
    target.isNonGuaranteed = false;
    target.contract = '2yr (26-27~27-28)';
    target.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '26-27', salary: 20_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '27-28', salary: 20_000_000, status: 'guaranteed' },
      { seasonStartYear: 2028, seasonLabel: '28-29', salary: 0, status: 'UFA' },
    ];
    const prePayroll = team.payroll;
    const preDeadCap = team.deadCap;

    const res = applyStretchWaiveToTeam({
      team,
      playerId: target.id,
      currentDate: '2026-11-15',
      seasonStartYear: 2026,
      cba,
      explicitSchedule: target.contractYears,
    });

    expect(res.ok).toBe(true);
    expect(res.quote.remainingYears).toBe(2);
    expect(res.quote.stretchYears).toBe(5); // 2 * 2 + 1
    expect(res.quote.annualDeadCap).toBe(8_000_000);
    expect(res.quote.immediateCapRelief).toBe(12_000_000);
    expect(res.team.payroll).toBe(prePayroll - 12_000_000);
    expect(res.team.deadCap).toBe(preDeadCap + 8_000_000);
    expect(res.team.stretchedDeadCap).toHaveLength(1);

    // 차기 시즌(2027) 롤오버: $8M 데드캡 이월
    const rolled2027 = carryOverStretchedDeadCapOnRollover(res.team, 2027);
    expect(rolled2027.deadCap).toBe(8_000_000);
    expect(rolled2027.entries).toHaveLength(1);

    // 만료 이후(2031 = 2026 + 5) 롤오버: 자동 소멸
    const rolled2031 = carryOverStretchedDeadCapOnRollover(res.team, 2031);
    expect(rolled2031.deadCap).toBe(0);
    expect(rolled2031.entries).toHaveLength(0);
  });

  it('연간 스트레치 데드캡 합계가 샐러리캡 15% 한도를 초과하면 방출이 차단된다', () => {
    const { teams, cba } = cloneLeague();
    const team = teams[0];
    const star = team.players.find((p) => !p.isTwoWay)!;
    // 이미 15% 근처($22M/년)의 스트레치 데드캡 보유 상태 가정
    team.stretchedDeadCap = [
      {
        id: 'existing-stretch',
        playerId: 'old-p',
        playerName: 'Existing Stretched',
        waivedDate: '2025-08-01',
        startSeasonYear: 2025,
        endSeasonYear: 2029,
        annualAmount: Math.round(cba.salaryCap * 0.14),
        totalRemaining: 100_000_000,
        stretchYears: 5,
      },
    ];
    star.salary = 20_000_000;
    star.isNonGuaranteed = false;
    star.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '26-27', salary: 20_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '27-28', salary: 20_000_000, status: 'guaranteed' },
    ];

    const quote = computeStretchProvisionQuote({
      team,
      player: star,
      currentDate: '2026-11-15',
      seasonStartYear: 2026,
      cba,
      explicitSchedule: star.contractYears,
    });
    expect(quote.eligible).toBe(false);
    expect(quote.exceeds15PctRule).toBe(true);
    expect(quote.reason).toContain('15%');
  });
});

describe('Phase 29 P0-2B: 트레이드 키커 (최대 15% · 맥스 상한 · 1회 발동)', () => {
  it('TK 15% 선수는 수신팀 매칭·페이롤에 키커 보너스가 반영되고, 실행 시 연봉 가산 후 중복 발동이 방지된다', () => {
    const { teams, cba } = cloneLeague();
    const teamA = teams.find((t) => t.id === 'HOU')!;
    const teamB = teams.find((t) => t.id === 'DET')!;
    // 두 팀을 비납세/캡 여유 상태로 맞추어 순수 키커 효과만 검증
    teamA.payroll = 150_000_000;
    teamB.payroll = 150_000_000;

    // HOU Tari Eason (TK 10%) 또는 명시적 TK 15% 선수 검증
    const kickerPlayer = teamA.players.find((p) => !p.isTwoWay && /TK\s*\d+/i.test(p.contract))!;
    expect(kickerPlayer).toBeDefined();
    kickerPlayer.salary = 12_000_000;
    kickerPlayer.tradeKickerPct = 15;
    kickerPlayer.tradeKickerTriggered = false;

    const tkInfo = getPlayerTradeKickerInfo(kickerPlayer, cba, 2026);
    expect(tkInfo.hasKicker).toBe(true);
    expect(tkInfo.effectiveBonus).toBe(1_800_000); // 12M * 15%

    const partnerPlayer = teamB.players.find((p) => !p.isTwoWay)!;
    partnerPlayer.salary = 12_000_000;

    const proposal: MultiTeamTradeProposal = {
      teamIds: [teamA.id, teamB.id],
      playerTransfers: [
        { playerId: kickerPlayer.id, fromTeamId: teamA.id, toTeamId: teamB.id },
        { playerId: partnerPlayer.id, fromTeamId: teamB.id, toTeamId: teamA.id },
      ],
      pickTransfers: [],
    };

    const teamsMap = new Map(teams.map((t) => [t.id, t]));
    const check = validateMultiTeamTradeCBA(teamsMap, proposal, cba, '2026-12-20', 2026);
    expect(check.valid).toBe(true);
    // 수신팀(DET)의 incoming 매칭 & postPayroll에 +$1.8M 키커가 정확히 반영됨
    expect(check.perTeam[teamB.id].inSalary).toBe(13_800_000);
    expect(check.perTeam[teamB.id].postPayroll).toBe(teamB.payroll - 12_000_000 + 13_800_000);
    expect(check.perTeam[teamB.id].tradeKickerNotes?.length).toBeGreaterThan(0);

    // 실제 트레이드 실행: 연봉 가산 + tradeKickerTriggered = true
    const applied = applyMultiTeamTrade(teams, proposal, '2026-12-20', '2026-27', false, cba);
    const updatedB = applied.teams.find((t) => t.id === teamB.id)!;
    const moved = updatedB.players.find((p) => p.id === kickerPlayer.id)!;
    expect(moved.salary).toBe(13_800_000);
    expect(moved.tradeKickerTriggered).toBe(true);
    expect(updatedB.payroll).toBe(teamB.payroll - 12_000_000 + 13_800_000);

    // 이미 발동된 선수는 2차 트레이드 시 키커 중복 발동 금지
    const secondInfo = getPlayerTradeKickerInfo(moved, cba, 2026);
    expect(secondInfo.hasKicker).toBe(false);
    expect(secondInfo.effectiveBonus).toBe(0);
  });

  it('연봉이 이미 YOS 맥스 근처인 선수의 트레이드 키커는 맥스 상한을 초과하지 않도록 절삭된다', () => {
    const { teams, cba } = cloneLeague();
    const p: Player = structuredClone(teams[0].players[0]);
    p.name = 'Test Max Guard';
    p.draft = '2022 R1'; // YOS 4 → 25% 맥스 (비수상 일반 선수)
    p.yos = 4;
    p.ovr = 82;
    const max25 = Math.round(cba.salaryCap * 0.25);
    p.salary = max25 - 500_000;
    p.tradeKickerPct = 15;
    p.tradeKickerTriggered = false;

    const info = getPlayerTradeKickerInfo(p, cba, 2026);
    expect(info.hasKicker).toBe(true);
    expect(info.cappedByMax).toBe(true);
    expect(info.effectiveBonus).toBe(500_000);
    expect(info.adjustedSalary).toBe(max25);
  });
});

describe('Phase 29 P0-2C: 포이즌 필 (Poison Pill Provision · 루키 연장 비대칭 매칭)', () => {
  it('2023 R1 루키 연장 선수는 발신=루키 연봉, 수신=연장 평균 연봉으로 비대칭 매칭되고 postPayroll은 실제 연봉을 유지한다', () => {
    const { teams, cba } = cloneLeague();
    const okc = teams.find((t) => t.id === 'OKC')!;
    const cha = teams.find((t) => t.id === 'CHA')!;
    const cason = okc.players.find((p) => p.name.includes('Cason Wallace'))!;
    expect(cason).toBeDefined();

    const pp = getPlayerPoisonPillInfo(cason, cba, 2026);
    expect(pp.active).toBe(true);
    expect(pp.outgoingMatchingSalary).toBe(cason.salary);
    expect(pp.incomingMatchingSalary).toBeGreaterThan(cason.salary + 5_000_000);

    // 수신팀(CHA)을 오버캡 상태로 두고 낮은 연봉 선수($8M) 1명만 보내면 포이즌 필 때문에 매칭 실패!
    cha.payroll = cba.luxuryTax + 5_000_000;
    okc.payroll = cba.salaryCap + 5_000_000;
    const chaSender = cha.players.find((p) => !p.isTwoWay && !p.contract.toLowerCase().includes('ext'))!;
    chaSender.salary = 8_000_000;
    chaSender.poisonPill = null;

    const prop: MultiTeamTradeProposal = {
      teamIds: [okc.id, cha.id],
      playerTransfers: [
        { playerId: cason.id, fromTeamId: okc.id, toTeamId: cha.id },
        { playerId: chaSender.id, fromTeamId: cha.id, toTeamId: okc.id },
      ],
      pickTransfers: [],
    };
    const res = validateMultiTeamTradeCBA(
      new Map(teams.map((t) => [t.id, t])),
      prop,
      cba,
      '2026-12-20',
      2026
    );
    expect(res.perTeam[okc.id].outSalary).toBe(cason.salary); // 발신팀: 루키 연봉 기준
    expect(res.perTeam[cha.id].inSalary).toBe(pp.incomingMatchingSalary); // 수신팀: 평균 연봉 기준
    expect(res.perTeam[cha.id].postPayroll).toBe(cha.payroll - chaSender.salary + cason.salary); // 실제 페이롤은 현재 연봉!
    expect(res.perTeam[cha.id].passed).toBe(false);
    expect(res.perTeam[cha.id].poisonPillNotes?.length).toBeGreaterThan(0);
  });

  it('인게임 루키 연장 계약 체결 시 poisonPill이 자동 부착되고 7월 1일 롤오버에서 깔끔하게 해제된다', () => {
    const { teams, freeAgents, cba } = cloneLeague();
    const team = teams.find((t) => t.id === 'OKC')!;
    const rookie = team.players.find((p) => !p.isTwoWay)!;
    rookie.draft = '2023 R1';
    rookie.age = 22;
    rookie.salary = 8_000_000;
    rookie.ovr = 84;
    rookie.isExpiring = true;
    rookie.contract = '1yr RS (26-27)';
    rookie.contractYears = [
      { seasonStartYear: 2026, seasonLabel: '26-27', salary: 8_000_000, status: 'guaranteed' },
      { seasonStartYear: 2027, seasonLabel: '27-28', salary: 0, status: 'RFA' },
    ];
    rookie.poisonPill = null;

    const extRes = applyExtensionSigning({
      team,
      playerId: rookie.id,
      cba,
      currentSeasonStartYear: 2026,
      currentDate: '2026-10-15',
      season: '2026-27',
      offer: {
        years: 4,
        firstYearSalary: 32_000_000,
        option: 'none',
        hasNtc: false,
      },
      roll: 0, // 무조건 수락
    });

    expect(extRes.accepted).toBe(true);
    const signed = extRes.team.players.find((p) => p.id === rookie.id)!;
    expect(signed.poisonPill).toBeTruthy();
    expect(signed.poisonPill!.incomingSalary).toBeGreaterThan(20_000_000);

    // 7월 1일 시즌 롤오버 → 포이즌 필 자동 해제!
    const nextTeamsInput = teams.map((t) => (t.id === team.id ? extRes.team : t));
    const rolled = rolloverToNextSeason(nextTeamsInput, freeAgents, cba, 2027);
    const rolledPlayer = rolled.teams
      .find((t) => t.id === team.id)!
      .players.find((p) => p.id === rookie.id)!;
    expect(rolledPlayer.poisonPill).toBeNull();
  });
});

describe('Phase 29 P0-2D: 트레이드 현금 (Cash Considerations · $8.495M 한도 · 2nd Apron 송출 금지)', () => {
  it('2nd Apron 미만 구단은 $8.495M 한도 내 현금으로 2R 픽을 매입할 수 있고, 한도 초과·2nd Apron 송출은 차단된다', () => {
    const { teams, freeAgents, cba } = cloneLeague();
    const buyer = teams.find((t) => t.id === 'DET')!;
    const seller = teams.find((t) => t.id === 'UTA')!;
    buyer.payroll = cba.salaryCap;
    buyer.tradeCashSent = 0;
    seller.payroll = cba.salaryCap;
    seller.tradeCashReceived = 0;

    // 1) 정상 현금 거래: DET가 현금 $3.5M 송출 ↔ UTA 2028 2R 픽 수령
    seller.picks.secondRound['2028'] = 'Own 2R';
    const validProp: MultiTeamTradeProposal = {
      teamIds: [buyer.id, seller.id],
      playerTransfers: [],
      pickTransfers: [
        { year: '2028', round: '2R', desc: 'Own 2R', fromTeamId: seller.id, toTeamId: buyer.id },
      ],
      cashTransfers: [{ fromTeamId: buyer.id, toTeamId: seller.id, amount: 3_500_000 }],
    };

    const okCheck = validateMultiTeamTradeCBA(
      new Map(teams.map((t) => [t.id, t])),
      validProp,
      cba,
      '2026-12-20',
      2026
    );
    expect(okCheck.valid).toBe(true);
    expect(okCheck.perTeam[buyer.id].cashSent).toBe(3_500_000);
    expect(okCheck.perTeam[buyer.id].postPayroll).toBe(buyer.payroll); // 페이롤 미산입!

    const applied = applyMultiTeamTrade(teams, validProp, '2026-12-20', '2026-27', false, cba);
    const updatedBuyer = applied.teams.find((t) => t.id === buyer.id)!;
    const updatedSeller = applied.teams.find((t) => t.id === seller.id)!;
    expect(updatedBuyer.tradeCashSent).toBe(3_500_000);
    expect(updatedSeller.tradeCashReceived).toBe(3_500_000);
    expect(getTeamTradeCashStatus(updatedBuyer, cba).remainingSend).toBe(
      cba.tradeCashLimit - 3_500_000
    );

    // 2) 잔여 한도 초과 차단 ($5.5M 추가 송출 시도 → 총 $9.0M > $8.495M)
    updatedSeller.picks.secondRound['2029'] = 'Own 2R';
    const overLimitProp: MultiTeamTradeProposal = {
      teamIds: [buyer.id, seller.id],
      playerTransfers: [],
      pickTransfers: [
        { year: '2029', round: '2R', desc: 'Own 2R', fromTeamId: seller.id, toTeamId: buyer.id },
      ],
      cashTransfers: [{ fromTeamId: buyer.id, toTeamId: seller.id, amount: 5_500_000 }],
    };
    const overCheck = validateMultiTeamTradeCBA(
      new Map(applied.teams.map((t) => [t.id, t])),
      overLimitProp,
      cba,
      '2026-12-21',
      2026
    );
    expect(overCheck.valid).toBe(false);
    expect(overCheck.reasons.some((r) => r.includes('트레이드 현금 송출 한도 초과'))).toBe(true);

    // 3) 2nd Apron 초과 구단 현금 송출 전면 차단
    const apronBuyer = structuredClone(buyer);
    apronBuyer.payroll = cba.secondApron + 2_000_000;
    apronBuyer.tradeCashSent = 0;
    const apronTeamsMap = new Map(teams.map((t) => [t.id, t]));
    apronTeamsMap.set(buyer.id, apronBuyer);
    const apronProp: MultiTeamTradeProposal = {
      teamIds: [buyer.id, seller.id],
      playerTransfers: [],
      pickTransfers: [
        { year: '2028', round: '2R', desc: 'Own 2R', fromTeamId: seller.id, toTeamId: buyer.id },
      ],
      cashTransfers: [{ fromTeamId: buyer.id, toTeamId: seller.id, amount: 1_000_000 }],
    };
    const apronCheck = validateMultiTeamTradeCBA(apronTeamsMap, apronProp, cba, '2026-12-20', 2026);
    expect(apronCheck.valid).toBe(false);
    expect(apronCheck.reasons.some((r) => r.includes('2nd Apron 초과 구단은 트레이드 현금'))).toBe(true);

    // 4) 7월 1일 롤오버 시 트레이드 현금 한도 리셋
    const rolled = rolloverToNextSeason(applied.teams, freeAgents, cba, 2027);
    const rolledBuyer = rolled.teams.find((t) => t.id === buyer.id)!;
    expect(rolledBuyer.tradeCashSent).toBe(0);
    expect(rolledBuyer.tradeCashReceived).toBe(0);
  });
});
