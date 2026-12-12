import { profileOf } from './draftIntel';
import { generateClass } from './draftClass';
import { detailFor, preparePlayer, seasonGrowth } from './playerGrowth';
import type { CBAConfig, DraftContractType, DraftProspect, FreeAgent, Player, Team } from '../types/game';
import { computeTeamOvr } from '../utils/format';
import {
  buildExpiringFreeAgentMeta,
  buildFaPriorityProfile,
  createEmptyExceptionUsage,
  validateFaContractOffer,
} from './freeAgencyEngine';
import { computeTeamStaffSynergy } from './frontOfficeEngine';
import { advanceRookieCeilingForNewSeason, buildInitialRookieCeiling } from './scoutingEngine';

// 2026-27 rookie scale 1st round salaries (120% scale, picks 1..30)
const ROOKIE_SCALE_1R = [
  14_748_000, 13_195_320, 11_849_760, 10_683_720, 9_674_760, 8_787_000, 8_021_640, 7_348_680, 6_754_800,
  6_417_360, 6_096_240, 5_791_680, 5_502_000, 5_227_200, 4_965_480, 4_717_320, 4_481_280, 4_257_480, 4_065_720,
  3_902_760, 3_746_760, 3_597_120, 3_453_360, 3_315_360, 3_182_280, 3_076_920, 2_988_120, 2_969_520, 2_948_280,
  2_926_800,
];

export function getRookieScaleSalary(pickNumber: number, capGrowthMult = 1): number {
  const base = ROOKIE_SCALE_1R[Math.min(29, Math.max(0, pickNumber - 1))];
  return Math.round(base * capGrowthMult);
}

/**
 * 2023 CBA Second Round Pick Exception standard rookie salary (#31..#60).
 * Scales cleanly from ~92% of vetMinCapHit at #31 down to ~55% at #60.
 */
export function getSecondRoundSalary(pickNumber: number, cba: CBAConfig): number {
  const offset = Math.min(29, Math.max(0, pickNumber - 31));
  const mult = 0.92 - (offset / 29) * 0.37;
  return Math.round(cba.vetMinCapHit * mult);
}

export { resolve2027DraftPickOwnership, runDraftLottery } from './draftOrder';
export { chooseAiDraftProspect } from './draftSelection';

export function prospectToPlayer(
  prospect: DraftProspect,
  teamAbbr: string,
  pickNumber: number,
  draftYear: number,
  salary: number,
  contractType: Exclude<DraftContractType, 'stash'> = 'rookie_scale_1r'
): Player {
  const isTwoWay = contractType === 'two_way';
  const isRound1 = pickNumber >= 1 && pickNumber <= 30 && contractType === 'rookie_scale_1r';
  const isUdfa = pickNumber <= 0;

  const contract = isTwoWay
    ? `2yr/TW (${draftYear}-${String(draftYear + 2).slice(2)})`
    : isRound1
      ? `4yr/RS (${draftYear}-${String(draftYear + 4).slice(2)}) TO`
      : `3yr/2R-Exc (${draftYear}-${String(draftYear + 3).slice(2)}) TO`;

  const draftLabel = isUdfa
    ? `${draftYear} UDFA`
    : pickNumber <= 30
      ? `${draftYear} R1 #${pickNumber}`
      : `${draftYear} R2 #${pickNumber}`;

  const idPrefix = isUdfa
    ? `${teamAbbr.toLowerCase()}-udfa-${draftYear}-${prospect.id}`
    : `${teamAbbr.toLowerCase()}-rookie-${draftYear}-${pickNumber}`;

  const developmentProfile = structuredClone(profileOf(prospect));
  developmentProfile.hidden.peak = prospect.potential;
  return preparePlayer({
    developmentProfile,
    id: idPrefix,
    name: prospect.name,
    pos: prospect.pos,
    age: prospect.age,
    salary,
    contract,
    contractEndYear: draftYear + (isTwoWay ? 2 : isRound1 ? 4 : 3),
    draft: draftLabel,
    isTwoWay,
    isExpiring: false,
    ovr: prospect.ovr,
    ratings: { ...prospect.ratings },
    injury: null,
    rookieMeta: {
      ...buildInitialRookieCeiling(prospect, draftYear, isUdfa ? 61 : pickNumber),
      careerId: idPrefix,
    },
    fatigue: 0,
    loadManagement: 'normal',
    contractHistory: [
      {
        season: `${draftYear}-${String(draftYear + 1).slice(2)}`,
        date: `${draftYear}-06-25`,
        teamAbbr,
        type: 'draft',
        summary: isUdfa
          ? `언드래프트(UDFA) 투웨이 입단 (${contract})`
          : `${draftLabel} 지명 계약 (${contract})`,
        annualSalary: salary,
      },
    ],
  });
}

export function generateFutureDraftClass(draftYear: number, seed = String(draftYear)) {
  return generateClass(draftYear, seed);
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
  nextYearStart: number,
  stats: Record<string, import('../types/game').PlayerSeasonStats> = {}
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
    .map((f) => {
      if ((f.rookieMeta?.entryYear ?? f.rookieMeta?.draftYear) === nextYearStart) return f;
      const nextAge = f.age + 1;
      const growth = seasonGrowth(f, nextYearStart, stats[f.id]);
      return {
        ...f,
        ...growth,
        age: nextAge,
        prevTeamId: undefined,
        declinedOptionLimit:undefined,
        summerInterest:undefined,
        summerFocus:undefined,
        injury:null,
        prevSalary: undefined,
        isRfa: false,
        qoExtended: false,
        qoSalary: undefined,
        birdRights: 'none' as const,
        capHold: 0,
        renounced: false,
        priorities: buildFaPriorityProfile(f.id, growth.ovr, nextAge, false),
      };
    })
    .filter((f) => f.age < 40);

  const nextTeams = teams.map((t) => {
    const devBoost = t.staff ? Math.round(computeTeamStaffSynergy(t).devBonus * 0.6) : 0;
    const keptPlayers: Player[] = [];
    for (const p of t.players) {
      // The draft precedes free agency. New picks have not played a season yet.
      if ((p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear) === nextYearStart) {
        keptPlayers.push(preparePlayer(p));
        continue;
      }
      const nextAge = p.age + 1;
      if (nextAge >= 39 && (p.ovr < 82 || nextAge >= 42)) {
        retiredNames.push(`${p.name} (${t.abbr})`);
        retiredPlayers.push({ id: p.id, name: p.name, teamId: t.id, ovr: p.ovr });
        continue;
      }

      const growth = seasonGrowth(p, nextYearStart, stats[p.id], devBoost);
      const nextOvr = growth.ovr;
      const delta = nextOvr - p.ovr;
      const nextRookieMeta = advanceRookieCeilingForNewSeason(p, nextOvr, delta);

      // 신인 옵션은 6월 30일에 정산한다. 구형 계약은 첫 기간만 읽는다.
      const interval = p.contract.match(/\b(\d{4})-(\d{2,4})\b/);
      const parsed = interval
        ? Number(interval[2]) + (interval[2].length === 2 ? Math.floor(Number(interval[1]) / 100) * 100 : 0)
        : undefined;
      const end = p.contractEndYear ?? (p.isExpiring ? nextYearStart : parsed);
      const expired = end !== undefined && end <= nextYearStart;
      if (expired) {
        const faMeta = buildExpiringFreeAgentMeta({ ...p, ovr: nextOvr }, t.id, newCba);
        nextFAs.push({
          id: `fa-${nextYearStart}-${p.id}`,
          name: p.name,
          pos: p.pos,
          age: nextAge,
          expectedDeal: faMeta.expectedDeal,
          askingSalary: faMeta.askingSalary,
          draft: p.draft,
          note: faMeta.isRfa
            ? `${t.abbr} 루키 스케일 만료 RFA (QO 부여)`
            : `${t.abbr} 계약 만료 UFA (${faMeta.birdRights === 'full_bird' ? '풀 버드권' : faMeta.birdRights === 'early_bird' ? '얼리 버드권' : '논-버드'})`,
          ovr: nextOvr,
          ratings: growth.ratings,
          developmentProfile: growth.developmentProfile,
          injuryHistory: p.injuryHistory,
          contractHistory: p.contractHistory,
          prevTeamId: t.id,
          prevSalary: p.salary,
          declinedOptionLimit: p.rookieOptions?.find(o=>o.decision==='decline' && o.year===nextYearStart)?.salary,
          isRfa: faMeta.isRfa,
          qoExtended: faMeta.qoExtended,
          qoSalary: faMeta.qoSalary,
          birdRights: faMeta.birdRights,
          capHold: faMeta.capHold,
          renounced: false,
          priorities: faMeta.priorities,
          rookieMeta: nextRookieMeta
            ? { ...nextRookieMeta, careerId: nextRookieMeta.careerId ?? p.id }
            : undefined,
        });
        continue;
      }

      keptPlayers.push({
        ...p,
        age: nextAge,
        summerFocus:undefined,
        ovr: nextOvr,
        contractEndYear: end,
        twoWayGames: p.isTwoWay ? 0 : undefined,
        isExpiring: end !== undefined ? end === nextYearStart + 1 : p.isExpiring,
        salary: p.isTwoWay ? newCba.twoWaySalary : (p.rookieOptions?.find(o=>o.year===nextYearStart && o.decision==='exercise')?.salary ?? Math.round(p.salary * 1.05)),
        injury: null, // Fresh health for new season
        fatigue: 0,
        minuteCapGames: 0,
        lastPlayedDate: undefined,
        loadManagement: p.loadManagement === 'rest_next' ? 'normal' : p.loadManagement,
        rookieMeta: nextRookieMeta,
        ratings: growth.ratings,
        developmentProfile: growth.developmentProfile,
      });
    }

    const newPayroll = keptPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    return {
      ...t,
      players: keptPlayers,
      payroll: newPayroll,
      hardCap: null,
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

// FA 위임 때는 전 구단, 직접 진행 뒤에는 상대 구단만 정리한다.
// 선수를 쌓아 놓고 신인이 계약 만료 때마다 전원 시장에 남는 현상을 방지한다.
export function fillUnderstaffedAiRosters(
  teams: Team[],
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  userTeamId: string | null,
  seasonStartYear: number
): { teams: Team[]; freeAgents: FreeAgent[] } {
  const nextTeams = structuredClone(teams);
  const pool = [...freeAgents].sort((a, b) => b.ovr - a.ovr);

  const managed = nextTeams.filter((t) => t.id !== userTeamId);
  const count = (t: Team) => t.players.filter((p) => !p.isTwoWay).length;
  const sign = (team: Team, fa: FreeAgent, renewal: boolean) => {
    const years = renewal ? (fa.age <= 30 && fa.ovr >= 78 ? 3 : 2) : 1;
    const salary = renewal ? Math.max(fa.askingSalary, cba.vetMinCapHit) : cba.vetMinCapHit;
    const exceptionUsed = renewal && fa.birdRights && fa.birdRights !== 'none' ? fa.birdRights : 'vet_min';
    const check = validateFaContractOffer({
      team,
      fa,
      years,
      firstYearSalary: salary,
      option: 'none',
      hasNtc: false,
      exceptionUsed,
      freeAgents: pool,
      cba,
      usage: createEmptyExceptionUsage(),
    });
    if (!check.valid) return false;
    const end = seasonStartYear + years;
    const profile = detailFor(fa);
    team.players.push(
      preparePlayer({
        id: fa.rookieMeta?.careerId ?? profile.origin,
        name: fa.name,
        pos: fa.pos,
        age: fa.age,
        salary,
        contract:
          years + 'yr (' + seasonStartYear + '-' + String(end).slice(-2) + ') ' + (renewal ? 'Bird' : 'Min'),
        draft: fa.draft,
        contractEndYear: end,
        isTwoWay: false,
        isExpiring: years === 1,
        ovr: fa.ovr,
        ratings: fa.ratings,
        developmentProfile: profile,
        injury: fa.injury ?? null,
        summerFocus:fa.summerFocus,
        rookieMeta: fa.rookieMeta,
        injuryHistory: fa.injuryHistory,
        contractHistory: [
          ...(fa.contractHistory ?? []),
          {
            season: seasonStartYear + '-' + String(seasonStartYear + 1).slice(-2),
            date: seasonStartYear + '-08-01',
            teamAbbr: team.abbr,
            type: 'fa_signing',
            summary: renewal ? '원소속 구단 재계약 · ' + years + '년' : '훈련 캠프 합류 · 1년',
            annualSalary: salary,
          },
        ],
      })
    );
    pool.splice(pool.indexOf(fa), 1);
    return true;
  };
  // 다른 팀의 캠프 계약으로 선점하기 전에 버드권을 확인한다.
  for (const team of managed) {
    const eligible = pool.filter(
      (f) =>
        f.prevTeamId === team.id &&
        f.birdRights &&
        f.birdRights !== 'none' &&
        !f.renounced &&
        f.ovr >= (f.age < 26 ? 71 : 75)
    );
    for (const fa of eligible) {
      if (count(team) >= 14) break;
      sign(team, fa, true);
    }
  }
  // 한 팀이 상위 FA를 독점하지 않게 인원이 적은 순서로 한 명씩 순환한다.
  for (let target = 1; target <= 14; target++) {
    for (const team of managed) {
      if (count(team) >= target) continue;
      for (const fa of pool) {
        if (fa.isRfa && fa.prevTeamId !== team.id && pool.some(candidate=>!candidate.isRfa)) continue;
        if (sign(team, fa, false)) break;
      }
    }
  }
  for (const team of managed) {
    team.payroll = team.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, team.deadCap);
    team.teamOvr = computeTeamOvr(team.players);
  }

  return { teams: nextTeams, freeAgents: pool };
}
