import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { CBAConfig, LeagueDataFile, MultiTeamTradeProposal, Player, Team } from '../../types/game';
import { generateTradeBlock, simulateAiTradesForWindow } from '../aiTradeEngine';
import {
  applyMultiTeamTrade,
  countOwnedPicksInSlot,
  evaluateMultiTeamTradeAI,
  getDaysUntilDeadline,
  getTradeDeadlineDate,
  isDeadlinePanicWindow,
  validateMultiTeamTradeCBA,
} from '../tradeEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;
const CBA: CBAConfig = leagueData.cba;

function makePlayer(overrides: Partial<Player> & { id: string; salary: number }): Player {
  return {
    name: overrides.name ?? overrides.id,
    pos: overrides.pos ?? 'SF',
    age: overrides.age ?? 26,
    contract: overrides.contract ?? '2yr',
    isTwoWay: overrides.isTwoWay ?? false,
    isExpiring: overrides.isExpiring ?? false,
    draft: overrides.draft ?? '2021 R1',
    ovr: overrides.ovr ?? 80,
    ratings: overrides.ratings ?? { off: 80, def: 78, sht: 80, ply: 75, ath: 80, iq: 78 },
    injury: overrides.injury ?? null,
    ...overrides,
  };
}

function makeSyntheticTeam(
  id: string,
  payroll: number,
  extraPlayers: Player[] = [],
  overrides: Partial<Team> = {}
): Team {
  const fillers: Player[] = [];
  const needed = Math.max(0, 12 - extraPlayers.length);
  for (let i = 0; i < needed; i++) {
    fillers.push(makePlayer({ id: `${id}-fill-${i}`, name: `${id} Role ${i}`, salary: 3_000_000, ovr: 74 }));
  }
  const players = [...extraPlayers, ...fillers];
  return {
    id,
    abbr: id,
    name: `${id} Test Club`,
    conference: overrides.conference ?? 'West',
    division: 'Pacific',
    colors: { primary: '#1d428a', secondary: '#ffc72c' },
    payroll,
    deadCap: 0,
    deadCapNote: '',
    statusNote: '',
    hardCap: overrides.hardCap ?? null,
    note: '',
    coach: {
      name: 'Test Coach',
      archetype: 'Balanced',
      note: '',
      hotSeat: 20,
    },
    gm: {
      name: `${id} GM`,
      direction: overrides.gm?.direction ?? 'Playoff Contender',
      financeStyle: 'Balanced',
      tradeStance: 'Balanced',
      ...overrides.gm,
    },
    picks: overrides.picks ?? {
      firstRound: {
        '2027': 'Own 1R',
        '2028': 'Own 1R',
        '2029': 'Own 1R',
        '2030': 'Own 1R',
        '2031': 'Own 1R',
        '2032': 'Own 1R',
        '2033': 'Own 1R',
      },
      secondRound: {
        '2027': 'Own 2R',
        '2028': 'Own 2R',
        '2029': 'Own 2R',
        '2030': 'Own 2R',
        '2031': 'Own 2R',
        '2032': 'Own 2R',
        '2033': 'Own 2R',
      },
    },
    players,
    teamOvr: 80,
    wins: overrides.wins ?? 25,
    losses: overrides.losses ?? 20,
    homeWins: 14,
    homeLosses: 8,
    awayWins: 11,
    awayLosses: 12,
    pointsFor: 5000,
    pointsAgainst: 4900,
    streak: 1,
    last10: ['W', 'L', 'W'],
    starterIds: players.slice(0, 5).map((p) => p.id),
    ...overrides,
  };
}

describe('Trade Deadline & Calendar Helpers', () => {
  it('computes 2026-27 Trade Deadline as first Thursday of February (2027-02-04)', () => {
    expect(getTradeDeadlineDate(2026)).toBe('2027-02-04');
    expect(getDaysUntilDeadline('2027-02-04', 2026)).toBe(0);
    expect(getDaysUntilDeadline('2027-01-28', 2026)).toBe(7);
  });

  it('detects Deadline Panic Window (D-7 through D-0)', () => {
    expect(isDeadlinePanicWindow('2027-01-27', 2026)).toBe(false);
    expect(isDeadlinePanicWindow('2027-01-28', 2026)).toBe(true);
    expect(isDeadlinePanicWindow('2027-02-04', 2026)).toBe(true);
    expect(isDeadlinePanicWindow('2027-02-05', 2026)).toBe(false);
  });

  it('blocks trades after deadline (Feb 5) and re-opens in offseason (Jun 25)', () => {
    const pA = makePlayer({ id: 'pa', salary: 10_000_000 });
    const pB = makePlayer({ id: 'pb', salary: 10_000_000 });
    const teamA = makeSyntheticTeam('AAA', 175_000_000, [pA]);
    const teamB = makeSyntheticTeam('BBB', 175_000_000, [pB]);
    const map = new Map([
      ['AAA', teamA],
      ['BBB', teamB],
    ]);
    const prop: MultiTeamTradeProposal = {
      teamIds: ['AAA', 'BBB'],
      playerTransfers: [
        { playerId: 'pa', fromTeamId: 'AAA', toTeamId: 'BBB' },
        { playerId: 'pb', fromTeamId: 'BBB', toTeamId: 'AAA' },
      ],
      pickTransfers: [],
    };

    expect(validateMultiTeamTradeCBA(map, prop, CBA, '2027-02-04', 2026).valid).toBe(true);
    const afterDl = validateMultiTeamTradeCBA(map, prop, CBA, '2027-02-05', 2026);
    expect(afterDl.valid).toBe(false);
    expect(afterDl.reasons.some((r) => r.includes('데드라인'))).toBe(true);
    expect(validateMultiTeamTradeCBA(map, prop, CBA, '2027-06-25', 2026).valid).toBe(true);
  });
});

describe('2026-27 NBA CBA Salary Matching Tiers', () => {
  it('enforces 3-band matching below the first apron (indexed expansion)', () => {
    // Band 1 (<= ~$8.85M): 200% + $250K -> $5M out allows $10.25M in
    const pOut1 = makePlayer({ id: 'out1', salary: 5_000_000 });
    const pIn1Ok = makePlayer({ id: 'in1ok', salary: 10_250_000 });
    const pIn1Bad = makePlayer({ id: 'in1bad', salary: 10_400_000 });

    const teamA = makeSyntheticTeam('AAA', 175_000_000, [pOut1]);
    const teamB = makeSyntheticTeam('BBB', 175_000_000, [pIn1Ok, pIn1Bad]);
    const map = new Map([
      ['AAA', teamA],
      ['BBB', teamB],
    ]);

    expect(
      validateMultiTeamTradeCBA(
        map,
        {
          teamIds: ['AAA', 'BBB'],
          playerTransfers: [
            { playerId: 'out1', fromTeamId: 'AAA', toTeamId: 'BBB' },
            { playerId: 'in1ok', fromTeamId: 'BBB', toTeamId: 'AAA' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(true);

    expect(
      validateMultiTeamTradeCBA(
        map,
        {
          teamIds: ['AAA', 'BBB'],
          playerTransfers: [
            { playerId: 'out1', fromTeamId: 'AAA', toTeamId: 'BBB' },
            { playerId: 'in1bad', fromTeamId: 'BBB', toTeamId: 'AAA' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(false);

    // Band 2 ($8.85M..$35.38M): $15M out allows exactly $24.096M in
    const pOut2 = makePlayer({ id: 'out2', salary: 15_000_000 });
    const pIn2Ok = makePlayer({ id: 'in2ok', salary: 24_096_000 });
    const pIn2Bad = makePlayer({ id: 'in2bad', salary: 24_096_001 });
    const t2A = makeSyntheticTeam('T2A', 175_000_000, [pOut2]);
    const t2B = makeSyntheticTeam('T2B', 175_000_000, [pIn2Ok, pIn2Bad]);
    const map2 = new Map([
      ['T2A', t2A],
      ['T2B', t2B],
    ]);
    expect(
      validateMultiTeamTradeCBA(
        map2,
        {
          teamIds: ['T2A', 'T2B'],
          playerTransfers: [
            { playerId: 'out2', fromTeamId: 'T2A', toTeamId: 'T2B' },
            { playerId: 'in2ok', fromTeamId: 'T2B', toTeamId: 'T2A' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(true);
    expect(
      validateMultiTeamTradeCBA(
        map2,
        {
          teamIds: ['T2A', 'T2B'],
          playerTransfers: [
            { playerId: 'out2', fromTeamId: 'T2A', toTeamId: 'T2B' },
            { playerId: 'in2bad', fromTeamId: 'T2B', toTeamId: 'T2A' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(false);
    // Band 3 (> $35.38M): 125% + $250K -> $40M out allows $50.25M in
    const pOut3 = makePlayer({ id: 'out3', salary: 40_000_000 });
    const pIn3Ok = makePlayer({ id: 'in3ok', salary: 50_250_000 });
    const pIn3Bad = makePlayer({ id: 'in3bad', salary: 50_250_001 });
    const t3A = makeSyntheticTeam('T3A', 175_000_000, [pOut3]);
    const t3B = makeSyntheticTeam('T3B', 175_000_000, [pIn3Ok, pIn3Bad]);
    const map3 = new Map([
      ['T3A', t3A],
      ['T3B', t3B],
    ]);
    expect(
      validateMultiTeamTradeCBA(
        map3,
        {
          teamIds: ['T3A', 'T3B'],
          playerTransfers: [
            { playerId: 'out3', fromTeamId: 'T3A', toTeamId: 'T3B' },
            { playerId: 'in3ok', fromTeamId: 'T3B', toTeamId: 'T3A' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(true);
    expect(
      validateMultiTeamTradeCBA(
        map3,
        {
          teamIds: ['T3A', 'T3B'],
          playerTransfers: [
            { playerId: 'out3', fromTeamId: 'T3A', toTeamId: 'T3B' },
            { playerId: 'in3bad', fromTeamId: 'T3B', toTeamId: 'T3A' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(false);
  });

  it('enforces post-trade 1st Apron (100%), Cap Space absorption & roster 10..15 limits', () => {
    const p20 = makePlayer({ id: 'p20', salary: 20_000_000 });
    const p20match = makePlayer({ id: 'equal', salary: 20_000_000 });
    const p2225 = makePlayer({ id: 'p2225', salary: 22_250_000 });
    const p10 = makePlayer({ id: 'p10', salary: 10_000_000 });

    const taxTeam = makeSyntheticTeam('TAX', 202_000_000, [p20]);
    const ap1Team = makeSyntheticTeam('AP1', 212_000_000, [p20]);
    const capTeam = makeSyntheticTeam('CAP', 148_000_000, []); // ~$16.96M room
    const partner = makeSyntheticTeam('PRT', 175_000_000, [p20match, p2225, p10]);

    // Taxpayer ($202M): $20M out -> $22.25M in valid
    expect(
      validateMultiTeamTradeCBA(
        new Map([
          ['TAX', taxTeam],
          ['PRT', partner],
        ]),
        {
          teamIds: ['TAX', 'PRT'],
          playerTransfers: [
            { playerId: 'p20', fromTeamId: 'TAX', toTeamId: 'PRT' },
            { playerId: 'p2225', fromTeamId: 'PRT', toTeamId: 'TAX' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(true);

    // 1st Apron ($212M): exactly $20M in is valid, $22.25M rejected
    const ap1Map = new Map([
      ['AP1', ap1Team],
      ['PRT', partner],
    ]);
    expect(
      validateMultiTeamTradeCBA(
        ap1Map,
        {
          teamIds: ['AP1', 'PRT'],
          playerTransfers: [
            { playerId: 'p20', fromTeamId: 'AP1', toTeamId: 'PRT' },
            { playerId: 'equal', fromTeamId: 'PRT', toTeamId: 'AP1' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(true);
    expect(
      validateMultiTeamTradeCBA(
        ap1Map,
        {
          teamIds: ['AP1', 'PRT'],
          playerTransfers: [
            { playerId: 'p20', fromTeamId: 'AP1', toTeamId: 'PRT' },
            { playerId: 'p2225', fromTeamId: 'PRT', toTeamId: 'AP1' },
          ],
          pickTransfers: [],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(false);

    // Cap Space absorption: CAP absorbs $10M player sending only a 2R pick
    expect(
      validateMultiTeamTradeCBA(
        new Map([
          ['CAP', capTeam],
          ['PRT', partner],
        ]),
        {
          teamIds: ['CAP', 'PRT'],
          playerTransfers: [{ playerId: 'p10', fromTeamId: 'PRT', toTeamId: 'CAP' }],
          pickTransfers: [{ year: '2027', round: '2R', desc: 'Own 2R', fromTeamId: 'CAP', toTeamId: 'PRT' }],
        },
        CBA,
        '2027-01-15',
        2026
      ).valid
    ).toBe(true);

    // Roster limit: team with 15 std players receiving 2 for 1 -> 16 (blocked)
    const fullTeam = makeSyntheticTeam(
      'FUL',
      170_000_000,
      Array.from({ length: 15 }, (_, i) => makePlayer({ id: `f-${i}`, salary: 5_000_000 }))
    );
    const other = makeSyntheticTeam('OTH', 170_000_000, [
      makePlayer({ id: 'o-1', salary: 2_500_000 }),
      makePlayer({ id: 'o-2', salary: 2_500_000 }),
    ]);
    const rosterRes = validateMultiTeamTradeCBA(
      new Map([
        ['FUL', fullTeam],
        ['OTH', other],
      ]),
      {
        teamIds: ['FUL', 'OTH'],
        playerTransfers: [
          { playerId: 'f-0', fromTeamId: 'FUL', toTeamId: 'OTH' },
          { playerId: 'o-1', fromTeamId: 'OTH', toTeamId: 'FUL' },
          { playerId: 'o-2', fromTeamId: 'OTH', toTeamId: 'FUL' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(rosterRes.valid).toBe(false);
    expect(rosterRes.reasons.some((r) => r.includes('15명 초과'))).toBe(true);
  });

  it('blocks Non-Taxpayer expanded matching from crossing 1st Apron', () => {
    const pOut = makePlayer({ id: 'pout', salary: 15_000_000 });
    const pIn = makePlayer({ id: 'pin', salary: 21_000_000 }); // +$6M pushes $205M -> $211M (> $209.015M)
    const tA = makeSyntheticTeam('AAA', 205_000_000, [pOut]);
    const tB = makeSyntheticTeam('BBB', 175_000_000, [pIn]);
    const res = validateMultiTeamTradeCBA(
      new Map([
        ['AAA', tA],
        ['BBB', tB],
      ]),
      {
        teamIds: ['AAA', 'BBB'],
        playerTransfers: [
          { playerId: 'pout', fromTeamId: 'AAA', toTeamId: 'BBB' },
          { playerId: 'pin', fromTeamId: 'BBB', toTeamId: 'AAA' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(res.valid).toBe(false);
    expect(res.reasons.some((r) => r.includes('1st Apron'))).toBe(true);
  });

  it('enforces 2nd Apron 100% matching and No-Aggregation rule', () => {
    const p1 = makePlayer({ id: 'a1', salary: 10_000_000 });
    const p2 = makePlayer({ id: 'a2', salary: 10_000_000 });
    const pBig = makePlayer({ id: 'a3', salary: 20_000_000 });
    const bSingle = makePlayer({ id: 'b1', salary: 18_000_000 });
    const bSmall1 = makePlayer({ id: 'bs1', salary: 10_000_000 });
    const bSmall2 = makePlayer({ id: 'bs2', salary: 10_000_000 });
    const bOver = makePlayer({ id: 'bover', salary: 20_100_000 });

    const apron2 = makeSyntheticTeam('AP2', 228_000_000, [p1, p2, pBig]);
    const partner = makeSyntheticTeam('PRT', 170_000_000, [bSingle, bSmall1, bSmall2, bOver]);
    const map = new Map([
      ['AP2', apron2],
      ['PRT', partner],
    ]);

    // Aggregating 2x $10M -> 1x $18M MUST FAIL
    const aggRes = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['AP2', 'PRT'],
        playerTransfers: [
          { playerId: 'a1', fromTeamId: 'AP2', toTeamId: 'PRT' },
          { playerId: 'a2', fromTeamId: 'AP2', toTeamId: 'PRT' },
          { playerId: 'b1', fromTeamId: 'PRT', toTeamId: 'AP2' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(aggRes.valid).toBe(false);
    expect(aggRes.reasons.some((r) => r.includes('Aggregation'))).toBe(true);

    // 100% matching exceeded ($20M out -> $20.1M in) MUST FAIL
    const overRes = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['AP2', 'PRT'],
        playerTransfers: [
          { playerId: 'a3', fromTeamId: 'AP2', toTeamId: 'PRT' },
          { playerId: 'bover', fromTeamId: 'PRT', toTeamId: 'AP2' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(overRes.valid).toBe(false);

    // Splitting 1x $20M -> 2x $10M (no aggregation, <= 100%) MUST PASS
    const splitRes = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['AP2', 'PRT'],
        playerTransfers: [
          { playerId: 'a3', fromTeamId: 'AP2', toTeamId: 'PRT' },
          { playerId: 'bs1', fromTeamId: 'PRT', toTeamId: 'AP2' },
          { playerId: 'bs2', fromTeamId: 'PRT', toTeamId: 'AP2' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(splitRes.valid).toBe(true);
  });

  it('enforces Hard Cap while allowing salary-dump relief when starting slightly above', () => {
    const pHigh = makePlayer({ id: 'phigh', salary: 20_000_000 });
    const pLow = makePlayer({ id: 'plow', salary: 16_000_000 });
    const pHigher = makePlayer({ id: 'phigher', salary: 21_000_000 });

    const hcTeam = makeSyntheticTeam('MIN', 214_000_000, [pHigh], { hardCap: '1st' });
    const other = makeSyntheticTeam('BKN', 150_000_000, [pLow, pHigher]);
    const map = new Map([
      ['MIN', hcTeam],
      ['BKN', other],
    ]);

    // Increasing payroll ($214M -> $215M) while hard-capped at 1st Apron fails
    const incRes = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['MIN', 'BKN'],
        playerTransfers: [
          { playerId: 'phigh', fromTeamId: 'MIN', toTeamId: 'BKN' },
          { playerId: 'phigher', fromTeamId: 'BKN', toTeamId: 'MIN' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(incRes.valid).toBe(false);

    // Reducing payroll ($214M -> $210M) is allowed so hard-capped teams can shed salary
    const dumpRes = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['MIN', 'BKN'],
        playerTransfers: [
          { playerId: 'phigh', fromTeamId: 'MIN', toTeamId: 'BKN' },
          { playerId: 'plow', fromTeamId: 'BKN', toTeamId: 'MIN' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(dumpRes.valid).toBe(true);
  });
});

describe('NTC, Stepien Rule, Frozen Picks & 2nd Apron 7-Year Freeze', () => {
  it('enforces No-Trade Clause on real dataset (Jokic rejects Rebuilder, accepts Contender)', () => {
    const teams = structuredClone(leagueData.teams);
    const teamsMap = new Map(teams.map((t) => [t.id, t]));
    const den = teamsMap.get('DEN')!;
    const was = teamsMap.get('WAS')!;
    const okc = teamsMap.get('OKC')!;
    const jokic = den.players.find((p) => p.name.includes('Jokic'))!;
    expect(jokic).toBeDefined();
    expect(jokic.contract.toUpperCase()).toContain('NTC');

    const wasBig = was.players.find((p) => !p.isTwoWay)!;
    const okcBig = okc.players.find((p) => !p.isTwoWay)!;

    const toRebuilder = validateMultiTeamTradeCBA(
      teamsMap,
      {
        teamIds: ['DEN', 'WAS'],
        playerTransfers: [
          { playerId: jokic.id, fromTeamId: 'DEN', toTeamId: 'WAS' },
          { playerId: wasBig.id, fromTeamId: 'WAS', toTeamId: 'DEN' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-10',
      2026
    );
    expect(toRebuilder.reasons.some((r) => r.includes('NTC'))).toBe(true);

    const toContender = validateMultiTeamTradeCBA(
      teamsMap,
      {
        teamIds: ['DEN', 'OKC'],
        playerTransfers: [
          { playerId: jokic.id, fromTeamId: 'DEN', toTeamId: 'OKC' },
          { playerId: okcBig.id, fromTeamId: 'OKC', toTeamId: 'DEN' },
        ],
        pickTransfers: [],
      },
      CBA,
      '2027-01-10',
      2026
    );
    expect(toContender.reasons.some((r) => r.includes('NTC'))).toBe(false);
  });

  it('enforces Stepien Rule, multi-pick allowance, frozen pick block & 2nd Apron 7-year freeze', () => {
    expect(countOwnedPicksInSlot('Own 1R + PHI 1R')).toBe(2);
    expect(countOwnedPicksInSlot('Own to SAS | + Less fav of MIL/NOP')).toBe(1);
    expect(countOwnedPicksInSlot('Own forfeited + TOR 1R')).toBe(1);
    expect(countOwnedPicksInSlot('To BKN')).toBe(0);

    const pA = makePlayer({ id: 'sa', salary: 12_000_000 });
    const pB = makePlayer({ id: 'sb', salary: 12_000_000 });

    const teamA = makeSyntheticTeam('STA', 226_000_000, [pA], {
      picks: {
        firstRound: {
          '2027': 'To BKN',
          '2028': 'Own 1R',
          '2029': 'Own 1R + PHI 1R',
          '2030': 'To LAC',
          '2031': 'Own 1R (Frozen through 2027-28)',
          '2032': 'Own 1R',
          '2033': 'Own 1R',
        },
        secondRound: { '2027': 'Own 2R' },
      },
    });
    const teamB = makeSyntheticTeam('STB', 170_000_000, [pB]);
    const map = new Map([
      ['STA', teamA],
      ['STB', teamB],
    ]);

    // 1. Sending 2028 1R when 2027 1R is already gone -> Stepien Rule violation
    const stepienFail = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['STA', 'STB'],
        playerTransfers: [
          { playerId: 'sa', fromTeamId: 'STA', toTeamId: 'STB' },
          { playerId: 'sb', fromTeamId: 'STB', toTeamId: 'STA' },
        ],
        pickTransfers: [{ year: '2028', round: '1R', desc: 'Own 1R', fromTeamId: 'STA', toTeamId: 'STB' }],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(stepienFail.valid).toBe(false);
    expect(stepienFail.reasons.some((r) => r.includes('스텝이언'))).toBe(true);

    // 2. Sending one of two 2029 1R picks (Own 1R + PHI 1R) leaves 1 pick in 2029 -> PASSES Stepien!
    const multiPickPass = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['STA', 'STB'],
        playerTransfers: [
          { playerId: 'sa', fromTeamId: 'STA', toTeamId: 'STB' },
          { playerId: 'sb', fromTeamId: 'STB', toTeamId: 'STA' },
        ],
        pickTransfers: [{ year: '2029', round: '1R', desc: 'Own 1R + PHI 1R', fromTeamId: 'STA', toTeamId: 'STB' }],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(multiPickPass.valid).toBe(true);

    // 3. Sending 2033 1R while >= 2nd Apron -> 7-year pick restriction violation
    const yr7Fail = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['STA', 'STB'],
        playerTransfers: [
          { playerId: 'sa', fromTeamId: 'STA', toTeamId: 'STB' },
          { playerId: 'sb', fromTeamId: 'STB', toTeamId: 'STA' },
        ],
        pickTransfers: [{ year: '2033', round: '1R', desc: 'Own 1R', fromTeamId: 'STA', toTeamId: 'STB' }],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(yr7Fail.valid).toBe(false);
    expect(yr7Fail.reasons.some((r) => r.includes('7년 뒤'))).toBe(true);

    // 4. Sending frozen 2031 1R pick -> Blocked
    const frozenFail = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['STA', 'STB'],
        playerTransfers: [
          { playerId: 'sa', fromTeamId: 'STA', toTeamId: 'STB' },
          { playerId: 'sb', fromTeamId: 'STB', toTeamId: 'STA' },
        ],
        pickTransfers: [
          { year: '2031', round: '1R', desc: 'Own 1R (Frozen through 2027-28)', fromTeamId: 'STA', toTeamId: 'STB' },
        ],
      },
      CBA,
      '2027-01-15',
      2026
    );
    expect(frozenFail.valid).toBe(false);
    expect(frozenFail.reasons.some((r) => r.includes('동결'))).toBe(true);
  });
});

describe('3-Team Multi-Team Trade Simultaneous Validation & Application', () => {
  it('validates a circular 3-team facilitator trade that fails as a direct 2-team trade', () => {
    // Team A (2nd Apron $226M) wants Team C's $24M star, sends $25M contract to Team B (Cap Space $145M).
    // Team B sends $12M contract to Team C, absorbing net $13M into cap space.
    // Team C sends $24M star to Team A, receives $12M player + picks (cuts $12M payroll).
    const pA = makePlayer({ id: 'pa25', name: 'Vet A', salary: 25_000_000, ovr: 79 });
    const pB = makePlayer({ id: 'pb12', name: 'Young B', salary: 12_000_000, age: 22, ovr: 77 });
    const pC = makePlayer({ id: 'pc24', name: 'Star C', salary: 24_000_000, ovr: 86 });

    const teamA = makeSyntheticTeam('TMA', 226_000_000, [pA], {
      picks: {
        firstRound: {
          '2027': 'Own 1R + PHI 1R',
          '2028': 'Own 1R',
          '2029': 'Own 1R',
          '2030': 'Own 1R',
          '2031': 'Own 1R',
          '2032': 'Own 1R',
          '2033': 'Own 1R',
        },
        secondRound: { '2027': 'Own 2R' },
      },
    });
    const teamB = makeSyntheticTeam('TMB', 145_000_000, [pB]); // $20M cap space
    const teamC = makeSyntheticTeam('TMC', 180_000_000, [pC]);
    const map = new Map([
      ['TMA', teamA],
      ['TMB', teamB],
      ['TMC', teamC],
    ]);

    const circular: MultiTeamTradeProposal = {
      teamIds: ['TMA', 'TMB', 'TMC'],
      playerTransfers: [
        { playerId: 'pa25', fromTeamId: 'TMA', toTeamId: 'TMB' },
        { playerId: 'pb12', fromTeamId: 'TMB', toTeamId: 'TMC' },
        { playerId: 'pc24', fromTeamId: 'TMC', toTeamId: 'TMA' },
      ],
      pickTransfers: [
        { year: '2027', round: '1R', desc: 'Own 1R + PHI 1R', fromTeamId: 'TMA', toTeamId: 'TMC' },
        { year: '2027', round: '2R', desc: 'Own 2R', fromTeamId: 'TMA', toTeamId: 'TMB' },
      ],
    };

    const res = validateMultiTeamTradeCBA(map, circular, CBA, '2027-01-20', 2026);
    expect(res.valid).toBe(true);
    expect(res.perTeam['TMA'].passed).toBe(true);
    expect(res.perTeam['TMB'].passed).toBe(true);
    expect(res.perTeam['TMC'].passed).toBe(true);

    // Apply trade and verify purity, payroll, starterIds, and multi-pick decrement
    const applied = applyMultiTeamTrade([teamA, teamB, teamC], circular, '2027-01-20', '2026-27', false);
    expect(applied.record.isMultiTeam).toBe(true);
    expect(applied.record.teams).toEqual(['TMA', 'TMB', 'TMC']);

    const postA = applied.teams.find((t) => t.id === 'TMA')!;
    const postB = applied.teams.find((t) => t.id === 'TMB')!;
    const postC = applied.teams.find((t) => t.id === 'TMC')!;

    expect(postA.players.some((p) => p.id === 'pc24')).toBe(true);
    expect(postA.players.some((p) => p.id === 'pa25')).toBe(false);
    expect(postA.payroll).toBe(225_000_000);
    expect(postA.starterIds?.includes('pa25')).toBe(false);
    expect(countOwnedPicksInSlot(postA.picks.firstRound['2027'])).toBe(1); // 2 -> 1!

    expect(postB.players.some((p) => p.id === 'pa25')).toBe(true);
    expect(postB.payroll).toBe(158_000_000);

    expect(postC.players.some((p) => p.id === 'pb12')).toBe(true);
    expect(postC.payroll).toBe(168_000_000);
    expect(countOwnedPicksInSlot(postC.picks.firstRound['2027'])).toBe(2); // 1 -> 2!
  });

  it('rejects 3-team trade violating Touch Rule (3rd team sends nothing)', () => {
    const pA = makePlayer({ id: 'ta1', salary: 10_000_000 });
    const pB = makePlayer({ id: 'tb1', salary: 10_000_000 });
    const teamA = makeSyntheticTeam('AAA', 170_000_000, [pA]);
    const teamB = makeSyntheticTeam('BBB', 170_000_000, [pB]);
    const teamC = makeSyntheticTeam('CCC', 170_000_000, []);
    const map = new Map([
      ['AAA', teamA],
      ['BBB', teamB],
      ['CCC', teamC],
    ]);

    const res = validateMultiTeamTradeCBA(
      map,
      {
        teamIds: ['AAA', 'BBB', 'CCC'],
        playerTransfers: [
          { playerId: 'ta1', fromTeamId: 'AAA', toTeamId: 'BBB' },
          { playerId: 'tb1', fromTeamId: 'BBB', toTeamId: 'AAA' },
        ],
        pickTransfers: [{ year: '2027', round: '2R', desc: 'Own 2R', fromTeamId: 'AAA', toTeamId: 'CCC' }],
      },
      CBA,
      '2027-01-20',
      2026
    );
    expect(res.valid).toBe(false);
    expect(res.perTeam['CCC'].passed).toBe(false);
  });
});

describe('AI Trade Evaluation & Deadline Panic', () => {
  it('lowers Seller acceptance threshold during Deadline Panic Window and protects young superstars', () => {
    const star = makePlayer({ id: 'super', name: 'Franchise Ace', salary: 45_000_000, ovr: 94, age: 26 });
    const vet = makePlayer({ id: 'vet', name: 'Solid Vet', salary: 18_000_000, ovr: 81, age: 30 });
    const offer = makePlayer({ id: 'off', name: 'Match Wing', salary: 17_000_000, ovr: 79, age: 24 });

    const buyer = makeSyntheticTeam('BUY', 175_000_000, [offer], {
      wins: 34,
      losses: 14,
      gm: { name: 'Buyer GM', direction: 'Win-Now Contender', financeStyle: 'Aggressive', tradeStance: 'Aggressive' },
    });
    const seller = makeSyntheticTeam('SEL', 165_000_000, [star, vet], {
      wins: 14,
      losses: 34,
      gm: { name: 'Seller GM', direction: 'Full Rebuilder', financeStyle: 'Rebuild', tradeStance: 'Picks' },
    });
    const all = [buyer, seller];
    const map = new Map([
      ['BUY', buyer],
      ['SEL', seller],
    ]);

    const vetProp: MultiTeamTradeProposal = {
      teamIds: ['BUY', 'SEL'],
      playerTransfers: [
        { playerId: 'vet', fromTeamId: 'SEL', toTeamId: 'BUY' },
        { playerId: 'off', fromTeamId: 'BUY', toTeamId: 'SEL' },
      ],
      pickTransfers: [],
    };
    const decEval = evaluateMultiTeamTradeAI(map, vetProp, 'BUY', all, '2026-12-01', 2026);
    const panicEval = evaluateMultiTeamTradeAI(map, vetProp, 'BUY', all, '2027-02-01', 2026);
    expect(decEval.evaluations[0].threshold).toBe(0.96);
    expect(panicEval.evaluations[0].threshold).toBe(0.9);

    const starProp: MultiTeamTradeProposal = {
      teamIds: ['BUY', 'SEL'],
      playerTransfers: [
        { playerId: 'super', fromTeamId: 'SEL', toTeamId: 'BUY' },
        { playerId: 'off', fromTeamId: 'BUY', toTeamId: 'SEL' },
      ],
      pickTransfers: [],
    };
    const starEval = evaluateMultiTeamTradeAI(map, starProp, 'BUY', all, '2027-02-01', 2026);
    expect(starEval.evaluations[0].threshold).toBe(1.28);
    expect(starEval.allAccepted).toBe(false);
  });
});

describe('Autonomous AI-to-AI Trade Engine Stress Test (Real 2026-27 League Data)', () => {
  it('simulates full season window with 0 roster/payroll corruption and never touches user team', () => {
    let workingTeams: Team[] = structuredClone(leagueData.teams).map((t, idx) => ({
      ...t,
      wins: 30 - (idx % 15) * 2,
      losses: 15 + (idx % 15) * 2,
      homeWins: 15,
      homeLosses: 7,
      awayWins: 15 - (idx % 15) * 2,
      awayLosses: 8 + (idx % 15) * 2,
      pointsFor: 5000,
      pointsAgainst: 4950,
      streak: 1,
      last10: ['W'],
    }));

    const userTeamId = 'LAL';
    const initialTotalPlayers = workingTeams.reduce((sum, t) => sum + t.players.length, 0);
    const initialUserSnapshot = structuredClone(workingTeams.find((t) => t.id === userTeamId)!);
    const initialPayrollDiffs = new Map(
      workingTeams.map((t) => {
        const stdSum = t.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
        return [t.id, t.payroll - stdSum];
      })
    );

    const windows: [string, string][] = [
      ['2026-10-20', '2026-11-15'],
      ['2026-11-15', '2026-12-15'],
      ['2026-12-15', '2027-01-10'],
      ['2027-01-10', '2027-01-28'],
      ['2027-01-28', '2027-02-04'],
    ];

    let totalAiTrades = 0;
    let totalInbox = 0;
    for (const [prev, next] of windows) {
      const res = simulateAiTradesForWindow(
        workingTeams,
        userTeamId,
        CBA,
        prev,
        next,
        '2026-27',
        2026,
        totalAiTrades
      );
      workingTeams = res.teams;
      totalAiTrades += res.trades.length;
      totalInbox += res.inboxMessages.length;

      for (const tr of res.trades) {
        expect(tr.isAiGenerated).toBe(true);
        expect(tr.teams.includes(userTeamId)).toBe(false);
        expect(tr.date <= '2027-02-04').toBe(true);
      }
      expect(res.logs.length).toBe(res.trades.length);
      expect(res.inboxMessages.length).toBe(res.trades.length);
    }

    // Deadline window guarantees at least 2 trades across the season
    expect(totalAiTrades).toBeGreaterThanOrEqual(2);
    expect(totalInbox).toBe(totalAiTrades);

    // User team completely untouched
    const finalUser = workingTeams.find((t) => t.id === userTeamId)!;
    expect(finalUser.players.map((p) => p.id)).toEqual(initialUserSnapshot.players.map((p) => p.id));
    expect(finalUser.payroll).toBe(initialUserSnapshot.payroll);

    // Total league player count & unique player IDs strictly conserved
    const allPlayerIds = workingTeams.flatMap((t) => t.players.map((p) => p.id));
    expect(allPlayerIds.length).toBe(initialTotalPlayers);
    expect(new Set(allPlayerIds).size).toBe(initialTotalPlayers);

    // Every team's payroll offset (deadCap/adjustments) remains strictly exact after trades
    for (const t of workingTeams) {
      const stdSum = t.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
      expect(t.payroll - stdSum).toBe(initialPayrollDiffs.get(t.id));
    }

    // Trade Block excludes user team, NTC players, and young superstars
    const block = generateTradeBlock(workingTeams, userTeamId);
    expect(block.length).toBeGreaterThan(0);
    expect(block.every((e) => e.teamId !== userTeamId)).toBe(true);
    expect(block.every((e) => !e.player.contract.toUpperCase().includes('NTC'))).toBe(true);
    expect(block.every((e) => !(e.player.ovr >= 91 && e.player.age <= 30))).toBe(true);

    // Zero AI trades after deadline
    const postDeadline = simulateAiTradesForWindow(
      workingTeams,
      userTeamId,
      CBA,
      '2027-02-04',
      '2027-02-20',
      '2026-27',
      2026,
      0
    );
    expect(postDeadline.trades.length).toBe(0);
  });

  it('can organically construct CBA-legal 3-team AI blockbuster trades near the Trade Deadline', () => {
    const baseTeams = structuredClone(leagueData.teams).map((t, idx) => ({
      ...t,
      wins: 34 - (idx % 15) * 2,
      losses: 14 + (idx % 15) * 2,
      homeWins: 18,
      homeLosses: 6,
      awayWins: 16 - (idx % 15) * 2,
      awayLosses: 8 + (idx % 15) * 2,
      pointsFor: 5200,
      pointsAgainst: 5100,
      streak: 1,
      last10: ['W' as const],
    }));

    let foundThreeTeam = false;
    for (let trial = 0; trial < 12 && !foundThreeTeam; trial++) {
      const res = simulateAiTradesForWindow(
        structuredClone(baseTeams),
        'LAL',
        CBA,
        '2027-01-29',
        '2027-02-04',
        '2026-27',
        2026,
        0
      );
      if (res.trades.some((tr) => tr.isMultiTeam && tr.teams.length === 3)) {
        foundThreeTeam = true;
      }
    }
    expect(foundThreeTeam).toBe(true);
  });
});

