import { fillTwoWay } from '../twoWaySeason';
import { affiliateDay } from '../affiliate';
import { assignPlayerToGLeague } from '../analyticsDevEngine';
import { getAvailableRotation } from '../rotation';
import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { ActivityLog, BuyoutCandidate, InboxMessage, LeagueDataFile, Player, Team } from '../../types/game';
import {
  advanceDeadlineMarket,
  finishWaiverWindow,
  canClaimWaiverPlayer,
  canSignBuyoutPlayer,
  computeWaiverPriorityOrder,
  createInitialDeadlineMarketState,
  createWaiverEntry,
  negotiateUserPlayerBuyout,
  signBuyoutMarketPlayer,
  toggleUserWaiverClaimOnMarket,
} from '../deadlineMarketEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA = leagueData.cba;

function makeMockPlayer(overrides: Partial<Player> = {}): Player {
  return {
    id: 'p-vet-1',
    name: 'Test Veteran',
    pos: 'SF',
    age: 31,
    salary: 18_500_000,
    contract: '1yr $18.5M',
    draft: '2016 R1 #12',
    isTwoWay: false,
    isExpiring: true,
    ovr: 79,
    ratings: { off: 79, def: 77, sht: 82, ply: 74, ath: 74, iq: 84 },
    injury: null,
    ...overrides,
  };
}

function makeMockTeam(id: string, overrides: Partial<Team> = {}): Team {
  const base = structuredClone(leagueData.teams[0]);
  const players: Player[] = Array.from({ length: 13 }, (_, idx) =>
    makeMockPlayer({
      id: `${id}-p-${idx}`,
      name: `${id} Player ${idx}`,
      salary: 8_000_000,
      ovr: 76,
    })
  );
  return {
    ...base,
    id,
    abbr: id,
    name: `${id} Basketball`,
    conference: 'East',
    division: 'Atlantic',
    colors: { primary: '#1d4ed8', secondary: '#ffffff' },
    payroll: 140_000_000,
    deadCap: 0,
    deadCapNote: '없음',
    hardCap: null,
    teamOvr: 80,
    players,
    wins: 25,
    losses: 25,
    homeWins: 14,
    homeLosses: 11,
    awayWins: 11,
    awayLosses: 14,
    pointsFor: 5500,
    pointsAgainst: 5500,
    streak: 0,
    last10: [],
    ...overrides,
  };
}

describe('Phase 9A: Trade Deadline War Room, 48h Waiver Wire & Buyout Market Engine', () => {
  it('orders waiver claim priority by reverse winning percentage and resolves 48h claims to worst-record claimant', () => {
    const worst = makeMockTeam('WOR', { wins: 10, losses: 40, payroll: 130_000_000 }); // Huge cap space!
    const mid = makeMockTeam('MID', { wins: 25, losses: 25, payroll: 130_000_000 });
    const contender = makeMockTeam('CON', { wins: 40, losses: 10, payroll: 215_000_000 });

    const order = computeWaiverPriorityOrder([contender, mid, worst]);
    expect(order[0]).toBe('WOR');
    expect(order[1]).toBe('MID');
    expect(order[2]).toBe('CON');

    const waivedPlayer = makeMockPlayer({ id: 'con-drop', name: 'Waived Wing', salary: 10_000_000, ovr: 78 });
    contender.deadCap = 10_000_000;

    let market = createInitialDeadlineMarketState([contender, mid, worst], 'MID', '2026-27', '2027-01-20', 2026);
    const entry = createWaiverEntry(contender, waivedPlayer, '2027-01-20', 'waived');
    expect(entry.expiresDate).toBe('2027-01-22'); // 48 hours = +2 days

    // Contender over cap cannot claim $10M; cap-space teams WOR & MID can
    expect(canClaimWaiverPlayer(contender, entry, CBA).eligible).toBe(false);
    expect(canClaimWaiverPlayer(mid, entry, CBA).eligible).toBe(true);
    expect(canClaimWaiverPlayer(worst, entry, CBA).eligible).toBe(true);

    // Both MID and WOR claim -> WOR holds #1 reverse-standings priority and wins!
    entry.claimTeamIds = ['MID', 'WOR'];
    market = { ...market, waiverWire: [entry] };

    const newInbox: InboxMessage[] = [];
    const newLogs: ActivityLog[] = [];
    const res = advanceDeadlineMarket({
      market,
      teams: [contender, mid, worst],
      freeAgents: [],
      userTeamId: 'MID',
      cba: CBA,
      prevDate: '2027-01-20',
      currentDate: '2027-01-22',
      seasonStartYear: 2026,
      newInbox,
      newLogs,
    });

    const resolved = res.market.waiverWire.find((w) => w.id === entry.id)!;
    expect(resolved.status).toBe('claimed');
    expect(resolved.claimedByTeamId).toBe('WOR');
    const updatedWorst = res.teams.find((t) => t.id === 'WOR')!;
    expect(updatedWorst.players.some((p) => p.name === 'Waived Wing')).toBe(true);
    // Waiving team's dead cap is offset when claimed
    const updatedCon = res.teams.find((t) => t.id === 'CON')!;
    expect(updatedCon.deadCap).toBe(0);
  });

  it('strictly enforces the 2026-27 NBA CBA 1st/2nd Apron (> Non-Tax MLE) buyout signing restriction', () => {
    const secondApronTeam = makeMockTeam('BOS', { payroll: CBA.secondApron + 5_000_000 });
    const firstApronTeam = makeMockTeam('LAL', { payroll: CBA.firstApron + 2_000_000 });
    const underApronTeam = makeMockTeam('OKC', { payroll: CBA.firstApron - 12_000_000 });
    const prevTeam = makeMockTeam('WAS', { payroll: 145_000_000 });

    const highSalBuyout: BuyoutCandidate = {
      id: 'bo-high',
      player: makeMockPlayer({ id: 'vet-high', name: 'High Salary Vet', salary: 22_000_000, ovr: 80 }),
      prevTeamId: 'WAS',
      prevTeamAbbr: 'WAS',
      previousSalary: 22_000_000, // > Non-Tax MLE (~$15.44M)
      forgivenAmount: 3_960_000,
      buyoutDate: '2027-02-06',
      playoffEligible: true,
      interestTeamIds: ['OKC'],
      status: 'available',
    };

    const lowSalBuyout: BuyoutCandidate = {
      id: 'bo-low',
      player: makeMockPlayer({ id: 'vet-low', name: 'MLE Under Vet', salary: 11_000_000, ovr: 77 }),
      prevTeamId: 'WAS',
      prevTeamAbbr: 'WAS',
      previousSalary: 11_000_000, // <= Non-Tax MLE
      forgivenAmount: 1_980_000,
      buyoutDate: '2027-02-06',
      playoffEligible: true,
      interestTeamIds: ['BOS', 'LAL', 'OKC'],
      status: 'available',
    };

    // 1st & 2nd Apron teams BLOCKED on > MLE buyout player
    const bosHigh = canSignBuyoutPlayer(secondApronTeam, highSalBuyout, CBA, '2027-02-08', 2026);
    expect(bosHigh.eligible).toBe(false);
    expect(bosHigh.apronBlocked).toBe(true);

    const lalHigh = canSignBuyoutPlayer(firstApronTeam, highSalBuyout, CBA, '2027-02-08', 2026);
    expect(lalHigh.eligible).toBe(false);
    expect(lalHigh.apronBlocked).toBe(true);

    // Under-1st-Apron team CAN sign > MLE buyout player
    const okcHigh = canSignBuyoutPlayer(underApronTeam, highSalBuyout, CBA, '2027-02-08', 2026);
    expect(okcHigh.eligible).toBe(true);
    expect(okcHigh.apronBlocked).toBe(false);

    // 2nd Apron team CAN sign <= MLE buyout player
    const bosLow = canSignBuyoutPlayer(secondApronTeam, lowSalBuyout, CBA, '2027-02-08', 2026);
    expect(bosLow.eligible).toBe(true);

    // Former waiving team CANNOT re-sign own bought-out player in the same season
    const wasOwn = canSignBuyoutPlayer(prevTeam, lowSalBuyout, CBA, '2027-02-08', 2026);
    expect(wasOwn.eligible).toBe(false);

    // Actual signing succeeds for BOS on lowSalBuyout and adds prorated minimum salary
    const market = {
      ...createInitialDeadlineMarketState([secondApronTeam, underApronTeam, prevTeam], 'BOS', '2026-27', '2027-02-08', 2026),
      buyoutMarket: [highSalBuyout, lowSalBuyout],
    };
    const signRes = signBuyoutMarketPlayer({
      market,
      teams: [secondApronTeam, underApronTeam, prevTeam],
      userTeamId: 'BOS',
      candidateId: 'bo-low',
      cba: CBA,
      currentDate: '2027-02-08',
      seasonStartYear: 2026,
    });
    expect(signRes.ok).toBe(true);
    expect(signRes.market.buyoutMarket.find((b) => b.id === 'bo-low')?.status).toBe('signed');
    expect(signRes.teams[0].players.some((p) => p.name === 'MLE Under Vet')).toBe(true);
  });

  it('negotiates user buyout with dead-cap savings and clears unclaimed buyout onto Buyout Market', () => {
    const team = makeMockTeam('NYK', { payroll: 185_000_000 });
    const vet = makeMockPlayer({ id: 'nyk-exp', name: 'Expiring Vet', salary: 14_000_000, isExpiring: true, ovr: 76 });
    team.players.push(vet);

    const market = createInitialDeadlineMarketState([team], 'NYK', '2026-27', '2027-02-06', 2026);
    const neg = negotiateUserPlayerBuyout({
      team,
      playerId: 'nyk-exp',
      market,
      currentDate: '2027-02-06',
    });

    expect(neg.ok).toBe(true);
    expect(neg.forgivenAmount).toBeGreaterThan(2_000_000);
    expect(neg.deadCapAdded).toBeLessThan(14_000_000);
    expect(neg.market.waiverWire[0].reason).toBe('buyout_waived');

    // Toggle user claim helper works cleanly on a rival entry
    const toggled = toggleUserWaiverClaimOnMarket(neg.market, neg.market.waiverWire[0].id, 'BOS');
    expect(toggled.claimed).toBe(true);
    expect(toggled.market.waiverWire[0].claimTeamIds).toContain('BOS');

    // Advance 2 days with no eligible claimants -> enters Buyout Market with playoffEligible = true (before Mar 1)
    const adv = advanceDeadlineMarket({
      market: neg.market,
      teams: [neg.team],
      freeAgents: [],
      userTeamId: 'NYK',
      cba: CBA,
      prevDate: '2027-02-06',
      currentDate: '2027-02-08',
      seasonStartYear: 2026,
      newInbox: [],
      newLogs: [],
    });
    expect(adv.market.waiverWire[0].status).toBe('cleared');
    const cand = adv.market.buyoutMarket.find((b) => b.player.name === 'Expiring Vet');
    expect(cand).toBeDefined();
    expect(cand?.playoffEligible).toBe(true);
    expect(cand?.previousSalary).toBe(14_000_000);
  });

  it('triggers authentic post-deadline buyout wave across real 2026-27 league teams after Feb 4', () => {
    const teams: Team[] = structuredClone(leagueData.teams).map((t, idx) => ({
      ...t,
      wins: idx < 10 ? 35 : idx < 20 ? 25 : 14,
      losses: idx < 10 ? 15 : idx < 20 ? 25 : 36,
      homeWins: 10,
      homeLosses: 10,
      awayWins: 10,
      awayLosses: 10,
      pointsFor: 5000,
      pointsAgainst: 5000,
      streak: 0,
      last10: [],
    }));
    const market = createInitialDeadlineMarketState(teams, 'BOS', '2026-27', '2027-02-04', 2026);
    const newInbox: InboxMessage[] = [];
    const newLogs: ActivityLog[] = [];

    const res = advanceDeadlineMarket({
      market,
      teams,
      freeAgents: [],
      userTeamId: 'BOS',
      cba: CBA,
      prevDate: '2027-02-04',
      currentDate: '2027-02-06',
      seasonStartYear: 2026,
      newInbox,
      newLogs,
    });

    expect(res.market.warRoomStage).toBe('buyout_season');
    expect(res.market.buyoutWaveTriggered).toBe(true);
    const wave=res.market.waiverWire.filter(w=>w.reason==='buyout_waived');
    expect(wave.length).toBeGreaterThanOrEqual(2);
    expect(wave.every(w=>w.status==='on_waivers'&&w.expiresDate==='2027-02-08')).toBe(true);
    expect(res.market.buyoutMarket.length).toBe(0);
    const closed=advanceDeadlineMarket({market:res.market,teams:res.teams,freeAgents:res.freeAgents,
         userTeamId:'BOS',cba:CBA,prevDate:'2027-02-06',currentDate:'2027-02-08',seasonStartYear:2026,newInbox,newLogs});
    expect(closed.market.waiverWire.filter(w=>w.reason==='buyout_waived'&&w.status==='on_waivers')).toHaveLength(0);
    expect(closed.market.buyoutMarket.every((b) => b.playoffEligible)).toBe(true);
    expect(newInbox.some((m) => m.subject.includes('바이아웃 마켓 개장'))).toBe(true);
  });
});

describe('웨이버 마감과 플레이오프 진입', () => {
  function source() {
    const origin = makeMockTeam('ORL', { payroll: 140_000_000 });
    const bidder = makeMockTeam('WAS', { payroll: 120_000_000 });
    const teams = [origin, bidder];
    const market = createInitialDeadlineMarketState(teams, bidder.id, '2026-27', '2027-04-11', 2026);
    const p = makeMockPlayer({ id: 'late', ovr: 98, salary: 1_300_000 });
    const entry = createWaiverEntry(origin, p, '2027-04-11', 'waived');
    entry.claimTeamIds.push(bidder.id);
    market.waiverWire.push(entry);
    return { origin, bidder, market, teams, p };
  }
  it('산하팀 3경기 후 웨이버를 통과한 선수는 다른 구단과 투웨이 계약을 맺어도 경기 수와 최근 기록을 보존한다', () => {
    const a = makeMockTeam('HOU',{ payroll:140_000_000 });
    const b = makeMockTeam('DAL',{ payroll:120_000_000 });
    b.players=b.players.filter(v=>!v.isTwoWay);
    const p = makeMockPlayer({ id:'affiliate-after-waiver', age:20,ovr:66,salary:1_300_000,
      gLeagueStats:{ year:2026,gp:3,mpg:24,ppg:16,rpg:8,apg:3,fgPct:50,nbaAdjPpg:9.6,last:'2026-11-13',
       recent:[{date:'2026-11-13',round:7,min:24,pts:16,reb:8,ast:3}] } });
    const teams = [a,b];
    const market=createInitialDeadlineMarketState(teams,b.id,'2026-27','2026-11-14',2026);
    market.waiverWire=[createWaiverEntry(a,p,'2026-11-14','waived')];
    const result=advanceDeadlineMarket({market,teams,freeAgents:[],userTeamId:b.id,cba:CBA,
        seasonStartYear:2026,prevDate:'2026-11-14',currentDate:'2026-11-16',claimsOnly:true,newInbox:[],newLogs:[]});
    const f=result.freeAgents.find(v=>v.careerId===p.id)!;
    expect(f?.gLeagueStats).toEqual(p.gLeagueStats);
    const target=result.teams[1];
    fillTwoWay(target,result.freeAgents,CBA,2026,'2026-11-17',{},f.id);
    const assigned=assignPlayerToGLeague(target,p.id,'2026-11-18').team;
    for(let d=19;d<=22;d++)affiliateDay([assigned],'2026-11-'+d,2026,b.id);
    const q=assigned.players.find(v=>v.id===p.id)!;
    expect(q?.gLeagueStats?.gp).toBeGreaterThan(3);
    expect(q.gLeagueStats?.recent?.at(-1)?.date).toBe('2026-11-13');
    expect(q.gLeagueStats?.gp).toBe(assigned.affiliateLog!.entries[0].games+3);
    expect(p.gLeagueStats?.gp).toBe(3);
  });
  it('4월 11일의 신청은 13일 한 번 정산하며 PO를 넘겨도 권리와 급여를 재검증한다', () => {
    const { bidder, market, teams, p } = source();
    const ctx = {
      deadlineMarket: market,
      teams,
      freeAgents: [],
      userTeamId: bidder.id,
      cba: CBA,
      seasonStartYear: 2026,
    };
    expect(finishWaiverWindow(ctx, '2027-04-12')).toBeUndefined();
    const closed = finishWaiverWindow(ctx, '2027-04-25')!;
    expect(closed.deadlineMarket.waiverWire[0]).toMatchObject({
      status: 'claimed',
      resolvedDate: '2027-04-13',
      claimedByTeamId: bidder.id,
    });
    const next = closed.teams[1];
    expect(next.payroll).toBe(bidder.payroll + p.salary);
    expect(next.players.filter((a) => a.id === p.id)).toHaveLength(1);
    expect(getAvailableRotation(next, false, true, '2027-04-16').some((a) => a.id === p.id)).toBe(false);
    expect(getAvailableRotation(next, false, true, '2028-04-16').some((a) => a.id === p.id)).toBe(true);
    expect(finishWaiverWindow({ ...ctx, ...closed }, '2027-04-26')).toBeUndefined();
    expect(market.waiverWire[0].status).toBe('on_waivers');
    bidder.hardCap = '1st';
    bidder.payroll = CBA.firstApron;
    const denied = finishWaiverWindow(ctx, '2027-04-13')!;
    expect(denied.freeAgents[0].careerId).toBe(p.id);
    expect(denied.teams[1].players.some((a) => a.id === p.id)).toBe(false);
  });
  it('두 동명이인의 바이아웃을 구별하고 3월 1일 방출 여부로 그해 PO 자격을 제한한다', () => {
    const { origin, bidder, market, teams, p } = source();
    const a = createWaiverEntry(origin, { ...p, ovr: 71 }, '2027-03-01', 'buyout_waived');
    const b = createWaiverEntry(origin, { ...p, ovr: 71, id: 'second' }, '2027-03-02', 'buyout_waived');
    market.waiverWire = [a, b];
    const open = advanceDeadlineMarket({
      market,
      teams,
      freeAgents: [],
      userTeamId: bidder.id,
      cba: CBA,
      seasonStartYear: 2026,
      prevDate: '2027-03-02',
      currentDate: '2027-03-04',
      newInbox: [],
      newLogs: [],
    });
    expect(open.market.buyoutMarket).toHaveLength(2);
    for (const row of open.market.buyoutMarket) {
      expect(canSignBuyoutPlayer(bidder, row, CBA, '2027-04-12', 2026).eligible).toBe(false);
      const signed = signBuyoutMarketPlayer({
        market: open.market,
        teams,
        userTeamId: bidder.id,
        candidateId: row.id,
        cba: CBA,
        currentDate: '2027-03-05',
        seasonStartYear: 2026,
      });
      expect(signed.ok).toBe(true);
      signed.teams[1].starterIds = [row.player.id];
      const rotation = (po: boolean) =>
        getAvailableRotation(signed.teams[1], false, po, '2027-04-17').some((a) => a.id === row.player.id);
      expect(rotation(false)).toBe(true);
      expect(rotation(true)).toBe(row.player.id === p.id);
    }
  });
});
