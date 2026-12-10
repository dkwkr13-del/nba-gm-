import type { CBAConfig, DraftProspect, FreeAgent, OffseasonState, Player, Team } from '../types/game';
import { computeTeamOvr } from '../utils/format';
import { advanceRookieCeilingForNewSeason, buildInitialRookieCeiling } from './scoutingEngine';

// 2026-27 rookie scale 1st round salaries (120% scale, picks 1..30)
const ROOKIE_SCALE_1R = [
  14_748_000, 13_195_320, 11_849_760, 10_683_720, 9_674_760,
  8_787_000, 8_021_640, 7_348_680, 6_754_800, 6_417_360,
  6_096_240, 5_791_680, 5_502_000, 5_227_200, 4_965_480,
  4_717_320, 4_481_280, 4_257_480, 4_065_720, 3_902_760,
  3_746_760, 3_597_120, 3_453_360, 3_315_360, 3_182_280,
  3_076_920, 2_988_120, 2_969_520, 2_948_280, 2_926_800,
];

export function getRookieScaleSalary(pickNumber: number, capGrowthMult = 1): number {
  const base = ROOKIE_SCALE_1R[Math.min(29, Math.max(0, pickNumber - 1))];
  return Math.round(base * capGrowthMult);
}

/**
 * Runs NBA-style weighted draft lottery for bottom 14 teams, followed by 15..30 by reverse record.
 */
export function runDraftLottery(teams: Team[], draftYear: number, prospects: DraftProspect[]): OffseasonState {
  const byWorst = [...teams].sort((a, b) => {
    const pctA = a.wins / Math.max(1, a.wins + a.losses);
    const pctB = b.wins / Math.max(1, b.wins + b.losses);
    if (pctA !== pctB) return pctA - pctB;
    return (a.pointsFor - a.pointsAgainst) - (b.pointsFor - b.pointsAgainst);
  });

  const lotteryTeams = byWorst.slice(0, 14);
  const playoffTeams = byWorst.slice(14);
  const weights = [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5];

  const remaining = lotteryTeams.map((t, idx) => ({ id: t.id, w: weights[idx] ?? 5 }));
  const top4: string[] = [];

  for (let draw = 0; draw < 4; draw++) {
    const sum = remaining.reduce((a, r) => a + r.w, 0);
    let r = Math.random() * sum;
    let chosenIdx = 0;
    for (let i = 0; i < remaining.length; i++) {
      r -= remaining[i].w;
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    top4.push(remaining[chosenIdx].id);
    remaining.splice(chosenIdx, 1);
  }

  const order = [...top4, ...remaining.map((r) => r.id), ...playoffTeams.map((t) => t.id)];

  return {
    draftYear,
    stage: 'draft',
    draftOrder: order,
    currentPickIdx: 0,
    availableProspects: [...prospects],
    selections: [],
  };
}

export function prospectToPlayer(prospect: DraftProspect, teamAbbr: string, pickNumber: number, draftYear: number, salary: number): Player {
  return {
    id: `${teamAbbr.toLowerCase()}-rookie-${draftYear}-${pickNumber}`,
    name: prospect.name,
    pos: prospect.pos,
    age: prospect.age,
    salary,
    contract: `4yr/RS (${draftYear}-${String(draftYear + 4).slice(2)}) TO`,
    draft: `${draftYear} R1 #${pickNumber}`,
    isTwoWay: false,
    isExpiring: false,
    ovr: prospect.ovr,
    ratings: prospect.ratings,
    injury: null,
    rookieMeta: buildInitialRookieCeiling(prospect, draftYear, pickNumber),
  };
}

const FIRST_NAMES = [
  'Marcus', 'Jalen', 'Devon', 'Caleb', 'Isaiah', 'Noah', 'Elijah', 'Xavier', 'Malik', 'Trey',
  'Luka', 'Matteo', 'Soren', 'Kobe', 'Darius', 'Bryce', 'Cameron', 'Jayden', 'Amari', 'Zion',
  'Andre', 'Julian', 'Kieran', 'Dante', 'Roman', 'Nikola', 'Theo', 'Myles', 'Gavin', 'Tyrese',
];
const LAST_NAMES = [
  'Vance', 'Brooks', 'Mercer', 'Holloway', 'Sterling', 'Kovacs', 'Diallo', 'Bautista', 'Thornton', 'Caldwell',
  'Mendoza', 'Sorensen', 'Okonkwo', 'Whitaker', 'Reyes', 'Frazier', 'Keller', 'Vaughn', 'Delgado', 'Sutton',
  'Novak', 'Alvarez', 'Hargrove', 'Benson', 'Petrovic', 'Cummings', 'Galloway', 'Osei', 'Pritchard', 'Langford',
];
const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C', 'PG/SG', 'SG/SF', 'SF/PF', 'PF/C'];

export function generateFutureDraftClass(draftYear: number): DraftProspect[] {
  const list: DraftProspect[] = [];
  for (let i = 1; i <= 40; i++) {
    const fn = FIRST_NAMES[(i * 7 + draftYear) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 11 + draftYear * 3) % LAST_NAMES.length];
    const name = `${fn} ${ln}`;
    const pos = POSITIONS[(i + draftYear) % POSITIONS.length];
    const age = 18 + (i % 4);
    const ovr = Math.max(70, Math.min(82, Math.round(82 - (i - 1) * 0.36 + (Math.random() - 0.5) * 3)));
    const pot = Math.max(ovr + 3, Math.min(95, Math.round(94 - (i - 1) * 0.4 + (Math.random() - 0.5) * 4)));
    list.push({
      id: `d${draftYear}-${i}`,
      rank: i,
      name,
      pos,
      age,
      measurements: pos.includes('C') ? '211cm / 106kg' : pos.includes('F') ? '203cm / 98kg' : '193cm / 88kg',
      origin: i % 4 === 0 ? 'Europe / Overseas' : 'NCAA Division I',
      archetype: i <= 5 ? 'Franchise Upside' : i <= 14 ? 'Lottery Starter' : 'Two-Way Role Prospect',
      potentialLabel: pot >= 90 ? 'Ceiling A+ / Floor B-' : pot >= 84 ? 'Ceiling A / Floor C+' : 'Ceiling B+ / Floor C',
      summary:
        i <= 5
          ? '폭발적 재능으로 최상위 지명이 점쳐지는 특급 유망주'
          : i <= 14
            ? '즉시 전력감과 성장성을 겸비한 로터리 유력 후보'
            : '팀 전술에 활력을 불어넣을 1·2라운드 잠재력 유망주',
      ovr,
      potential: pot,
      ratings: {
        off: Math.min(95, Math.max(60, ovr + Math.round((Math.random() - 0.4) * 6))),
        def: Math.min(95, Math.max(60, ovr + Math.round((Math.random() - 0.4) * 6))),
        sht: Math.min(95, Math.max(58, ovr + Math.round((Math.random() - 0.4) * 8))),
        ply: Math.min(95, Math.max(55, ovr + Math.round((Math.random() - 0.4) * 8))),
        ath: Math.min(96, Math.max(62, ovr + 3 + Math.round((Math.random() - 0.5) * 6))),
        iq: Math.min(92, Math.max(58, ovr - 2 + Math.round((Math.random() - 0.5) * 6))),
      },
    });
  }
  return list;
}

/**
 * Advances all 30 teams by 1 NBA season:
 * - Ages players +1, applies §55-A growth/decline, retires age 39+
 * - Moves expiring contracts to FA pool, bumps CBA cap by +7%
 * - Resets W-L records for new season
 */
export function rolloverToNextSeason(
  teams: Team[],
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  nextYearStart: number
): {
  teams: Team[];
  freeAgents: FreeAgent[];
  cba: CBAConfig;
  retiredNames: string[];
  retiredPlayers: { id: string; name: string; teamId: string; ovr: number }[];
} {
  const newCba: CBAConfig = {
    salaryFloor: Math.round(cba.salaryFloor * 1.07),
    salaryCap: Math.round(cba.salaryCap * 1.07),
    luxuryTax: Math.round(cba.luxuryTax * 1.07),
    firstApron: Math.round(cba.firstApron * 1.07),
    secondApron: Math.round(cba.secondApron * 1.07),
    nonTaxMle: Math.round(cba.nonTaxMle * 1.07),
    taxMle: Math.round(cba.taxMle * 1.07),
    roomMle: Math.round(cba.roomMle * 1.07),
    bae: Math.round(cba.bae * 1.07),
    twoWaySalary: Math.round(cba.twoWaySalary * 1.07),
    vetMinCapHit: Math.round(cba.vetMinCapHit * 1.07),
    tradeCashLimit: Math.round(cba.tradeCashLimit * 1.07),
  };

  const retiredNames: string[] = [];
  const retiredPlayers: { id: string; name: string; teamId: string; ovr: number }[] = [];
  const nextFAs: FreeAgent[] = freeAgents
    .map((f) => ({ ...f, age: f.age + 1 }))
    .filter((f) => f.age < 40);

  const nextTeams = teams.map((t) => {
    const keptPlayers: Player[] = [];
    for (const p of t.players) {
      const nextAge = p.age + 1;
      if (nextAge >= 39 && (p.ovr < 82 || nextAge >= 42)) {
        retiredNames.push(`${p.name} (${t.abbr})`);
        retiredPlayers.push({ id: p.id, name: p.name, teamId: t.id, ovr: p.ovr });
        continue;
      }

      // §55-A Growth / Decline (drafted rookies naturally gravitate toward their hidden trueCeiling over 1~3 seasons)
      let delta = 0;
      if (p.rookieMeta && p.rookieMeta.yearsPro < 4 && p.ovr < p.rookieMeta.trueCeiling) {
        const gap = p.rookieMeta.trueCeiling - p.ovr;
        const baseStep = Math.max(1, Math.min(5, Math.round(gap * 0.34)));
        delta = Math.max(0, baseStep + Math.floor(Math.random() * 3) - 1);
      } else if (nextAge <= 22) delta = Math.floor(Math.random() * 4) + 1; // +1..+4
      else if (nextAge <= 25) delta = Math.floor(Math.random() * 3) + 1; // +1..+3
      else if (nextAge <= 29) delta = Math.floor(Math.random() * 3) - 1; // -1..+1
      else if (nextAge <= 31) delta = -Math.floor(Math.random() * 2) - 1; // -1..-2
      else if (nextAge <= 34) delta = -Math.floor(Math.random() * 2) - 2; // -2..-3
      else delta = -Math.floor(Math.random() * 3) - 2; // -2..-4

      const nextOvr = Math.max(65, Math.min(98, p.ovr + delta));
      const bump = (v: number) => Math.max(50, Math.min(99, v + delta));
      const nextRookieMeta = advanceRookieCeilingForNewSeason(p, nextOvr, delta);

      if (p.isExpiring && !p.isTwoWay) {
        nextFAs.push({
          id: `fa-${nextYearStart}-${p.id}`,
          name: p.name,
          pos: p.pos,
          age: nextAge,
          expectedDeal: nextOvr >= 82 ? 'MLE / Max' : nextOvr >= 76 ? 'BAE / MLE' : 'Vet Min',
          askingSalary: nextOvr >= 82 ? newCba.nonTaxMle : nextOvr >= 76 ? newCba.bae : newCba.vetMinCapHit,
          draft: p.draft,
          note: `${t.abbr} 계약 만료 FA`,
          ovr: nextOvr,
          ratings: {
            off: bump(p.ratings.off),
            def: bump(p.ratings.def),
            sht: bump(p.ratings.sht),
            ply: bump(p.ratings.ply),
            ath: bump(p.ratings.ath),
            iq: bump(p.ratings.iq),
          },
        });
        continue;
      }

      keptPlayers.push({
        ...p,
        age: nextAge,
        ovr: nextOvr,
        salary: p.isTwoWay ? newCba.twoWaySalary : Math.round(p.salary * 1.05),
        injury: null, // Fresh health for new season
        rookieMeta: nextRookieMeta,
        ratings: {
          off: bump(p.ratings.off),
          def: bump(p.ratings.def),
          sht: bump(p.ratings.sht),
          ply: bump(p.ratings.ply),
          ath: bump(p.ratings.ath),
          iq: bump(p.ratings.iq),
        },
      });
    }

    const newPayroll = keptPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    return {
      ...t,
      players: keptPlayers,
      payroll: newPayroll,
      deadCap: 0,
      deadCapNote: '없음',
      teamOvr: computeTeamOvr(keptPlayers),
      wins: 0,
      losses: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      streak: 0,
      last10: [] as ('W' | 'L')[],
    };
  });

  return { teams: nextTeams, freeAgents: nextFAs, cba: newCba, retiredNames, retiredPlayers };
}
