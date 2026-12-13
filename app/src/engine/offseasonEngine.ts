import {qualifyingWindow,signingOverCap} from './tradeRules';
import { medicalRecord } from './injurySites';
import {fillTwoWay} from './twoWaySeason';
import {earnedService,signedService} from './contractRecord';
import {bidBudget,campReserve} from './aiFinance';
import {retires,summerHealth,leavesMarket} from './wellness';
import {apronPay,convertMle,yearsOfService,endYear,nextBook,projectedCba,salaryLines,salarySchedule} from './financeBook';
import { profileOf } from './draftIntel';
import { generateClass } from './draftClass';
import { detailFor, preparePlayer, seasonGrowth } from './playerGrowth';
import type { CBAConfig, DraftContractType, DraftProspect, FreeAgent, Player, Team, YouthProgress } from '../types/game';
import { computeTeamOvr } from '../utils/format';
import {
  buildExpiringFreeAgentMeta,computeTeamCapSheet,outstandingQo,
  computeFaMarketSalary,
  buildFaPriorityProfile,
  createEmptyExceptionUsage,
  validateFaContractOffer,
} from './freeAgencyEngine';
import { computeTeamStaffSynergy } from './frontOfficeEngine';
import { advanceRookieCeilingForNewSeason, buildInitialRookieCeiling } from './scoutingEngine';

export { getRookieScaleSalary, getSecondRoundSalary } from './rookieScale';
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
 * - Ages once and resolves actual playing opportunities, major rehab, and retirement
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
  growth: YouthProgress[];
  retiredPlayers: { id: string; name: string; teamId: string; ovr: number;age?:number;medical?:boolean }[];
} {
  const newCba = projectedCba(cba);

  const retiredNames: string[] = [];
  const growthRows: YouthProgress[] = [];
  const retiredPlayers: { id: string; name: string; teamId: string; ovr: number;age?:number;medical?:boolean }[] = [];
  const nextFAs: FreeAgent[]=[];
  for(const f of freeAgents){
    if((f.rookieMeta?.entryYear??f.rookieMeta?.draftYear)===nextYearStart){nextFAs.push(f);continue}
    const id=f.careerId??f.rookieMeta?.careerId??detailFor(f).origin;
    const season=stats[id];
    const health=summerHealth(f,nextYearStart);
    if(health.failed||retires(f,nextYearStart,false,season)){
      retiredNames.push(f.name+' (FA)');
      retiredPlayers.push({id,name:f.name,teamId:f.prevTeamId??'FA',ovr:f.ovr,age:f.age+1,medical:health.failed});
      continue;
    }
    if(!season?.gp&&!f.gLeagueStats?.gp&&leavesMarket(f,nextYearStart))continue;
    const nextAge=f.age+1;
    const growth=seasonGrowth(f,nextYearStart,season,0,health.delta);
    nextFAs.push({
      ...f, ...growth,...health.medical,gLeagueStats:undefined,affiliate:undefined,careerId:id,age:nextAge,
      serviceRecord:f.serviceRecord?{...f.serviceRecord,year:nextYearStart,team:0,bird:0}:undefined,unsignedYears:season?.gp||f.gLeagueStats?.gp?0:(f.unsignedYears??0)+1,
      askingSalary:computeFaMarketSalary(growth.ovr,nextAge,newCba,f.serviceYears),expectedDeal:'시장 평가',
      prevTeamId:undefined,prevSalary:undefined,declinedOptionLimit:undefined,summerInterest:undefined,
      summerFocus:undefined,shortMarket:undefined,isRfa:false,qoExtended:false,qoSalary:undefined,birdRights:'none',
      capHold:0,renounced:false,priorities:buildFaPriorityProfile(f.id,growth.ovr,nextAge,false),
    })
  }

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
      const serviceYears=yearsOfService(p,nextYearStart);
      const serviceRecord=earnedService(p,nextYearStart,serviceYears);
      const health=summerHealth(p,nextYearStart);
      if (health.failed||retires(p,nextYearStart,true,stats[p.id])) {
        retiredNames.push(`${p.name} (${t.abbr})`);
        retiredPlayers.push({ id: p.id, name: p.name, teamId: t.id, ovr: p.ovr,age:nextAge,medical:health.failed });
        continue;
      }

      const growth = seasonGrowth(p, nextYearStart, stats[p.id], devBoost,health.delta);
      const nextOvr = growth.ovr;
      const delta = nextOvr - p.ovr;
      // 만료·FA 이적 전에 이번 시즌을 마친 구단과 당시의 단장을 남긴다.
      if (nextAge <= 25 && delta >= 2) {
        growthRows.push({
          club: t.id, gm: t.gm?.personId ?? null, id: p.id, name: p.name,
          age: nextAge, before: p.ovr, after: nextOvr,
          ...(growth.developmentProfile.history[0]?.leap && {leap: growth.developmentProfile.history[0].leap}),
        });
      }
      const nextRookieMeta = advanceRookieCeilingForNewSeason(p, nextOvr, delta);

      const end=endYear(p,nextYearStart-1);
      const expired = end !== undefined && end <= nextYearStart;
      if (expired) {
        const faMeta = buildExpiringFreeAgentMeta({ ...p, ovr: nextOvr,serviceYears,serviceRecord }, t.id, newCba);
        nextFAs.push({
          id: `fa-${nextYearStart}-${p.id}`,
          careerId:p.id,serviceYears,serviceRecord,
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
          ...health.medical,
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
        ...p,serviceRecord,
        playoffBarredYear:undefined,
        age: nextAge,
        summerFocus:undefined,
        ovr: nextOvr,
        contractEndYear: end,
        gLeagueStats:undefined,gLeagueAssigned:false,gLeagueAdaptationGames:0,
        twoWayGames: p.isTwoWay ? 0 : undefined,
        isExpiring: end !== undefined ? end === nextYearStart + 1 : p.isExpiring,
        salary: p.isTwoWay ? newCba.twoWaySalary : (salaryLines(p,nextYearStart-1).find(r=>r.year===nextYearStart)?.salary??Math.round(p.salary*1.05)),
        ...health.medical,
        fatigue: 0,
        loadManagement: p.loadManagement === 'rest_next' ? 'normal' : p.loadManagement,
        rookieMeta: nextRookieMeta,
        ratings: growth.ratings,
        developmentProfile: growth.developmentProfile,
      });
    }

    const future=nextBook(t,nextYearStart);
    const newPayroll = keptPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, future.deadCap??0);
    return {
      ...t,
      players: keptPlayers,
      availability:undefined,twoWayUsage:undefined,minutePlan:undefined,campBonuses:undefined,
      affiliateLog:undefined,affiliateReviewDate:undefined,
      starterIds:t.starterIds?.filter(id=>keptPlayers.some(p=>p.id===id)),
      payroll: newPayroll,
      ...future,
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

  // 드래프트 거래로 이월된 한도 아래에서만 자동 QO를 제시한다.
  // 제시하지 않은 선수의 버드권·QO 금액은 보존해 사용자가 자리를 확보한 뒤 다시 선택할 수 있다.
  for (const team of nextTeams) {
    if (!team.hardCap) continue;
    const limit = team.hardCap === '1st' ? newCba.firstApron : newCba.secondApron;
    const reserve = Math.max(0, 14 - team.players.filter(p=>!p.isTwoWay).length) * newCba.vetMinCapHit;
    let available = limit - apronPay(team) - reserve;
    const offers = nextFAs.filter(f=>f.prevTeamId===team.id && f.qoExtended && f.isRfa && f.qoSalary)
      .sort((a,b)=>b.ovr-a.ovr || a.age-b.age || a.id.localeCompare(b.id));
    for (const f of offers) {
      if (available >= f.qoSalary!) {
        available -= f.qoSalary!;
        continue;
      }
      f.isRfa = false;
      f.qoExtended = false;
      f.note = team.abbr + ' · 드래프트 하드캡 이월로 자동 QO 보류 (14명 충원 비용 포함)';
    }
  }
  return { teams: nextTeams, freeAgents: nextFAs, cba: newCba, retiredNames, retiredPlayers, growth: growthRows };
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
    const minimum=campReserve(fa,cba)
    const capRoom=renewal?0:computeTeamCapSheet(team,pool,cba).capSpace
    if(!renewal&&minimum>Math.max(cba.vetMinCapHit,capRoom))return false;
    const budget=bidBudget(team,fa,cba)
    const salary=renewal?Math.min(budget,Math.max(fa.askingSalary,cba.vetMinCapHit)):Math.max(cba.vetMinCapHit,Math.min(budget,capRoom,Math.round(fa.askingSalary*.84)));
    if(salary<minimum||renewal&&salary<fa.askingSalary*.74)return false;
    const years=renewal?(fa.age<=30&&fa.ovr>=78?3:2):1;
    const exceptionUsed=renewal&&fa.birdRights&&fa.birdRights!=='none'?fa.birdRights:salary>cba.vetMinCapHit?'cap_space':'vet_min';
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
      usage: team.finance?.usage??createEmptyExceptionUsage(),
    });
    if (!check.valid) return false;
    const end = seasonStartYear + years;
    const profile = detailFor(fa);
    team.players.push(
      preparePlayer({
        id: fa.rookieMeta?.careerId ?? fa.careerId ?? profile.origin,
        serviceRecord:signedService(fa,team.id,seasonStartYear),
        salarySchedule:salarySchedule(seasonStartYear,years,salary,exceptionUsed==='full_bird'||exceptionUsed==='early_bird'?.08:.05),
        name: fa.name,
        pos: fa.pos,
        age: fa.age,
        salary,
        contract:
          years + 'yr (' + seasonStartYear + '-' + String(end).slice(-2) + ') ' + (renewal?'Bird':exceptionUsed==='cap_space'?'CAP':'Min'),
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
        ...medicalRecord(fa),
        contractHistory: [
          ...(fa.contractHistory ?? []),
          {
            season: seasonStartYear + '-' + String(seasonStartYear + 1).slice(-2),
            date: seasonStartYear + '-08-01',
            teamAbbr: team.abbr,
            type: 'fa_signing',
            ...qualifyingWindow(fa,team.id,salary,years,'none',exceptionUsed,signingOverCap(team,pool,fa,salary,cba),cba),
            summary: renewal ? '원소속 구단 재계약 · ' + years + '년' : '훈련 캠프 합류 · 1년',
            annualSalary: salary,
          },
        ],
      })
    );
    team.payroll+=salary;
    convertMle(team, cba, apronPay(team) + outstandingQo(team, pool, fa.id));
    if(exceptionUsed==='cap_space'&&team.finance)team.finance.usage={...(team.finance.usage??createEmptyExceptionUsage()),usedCapSpace:true};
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
  for (let target = 1; target <= 15; target++) {
    for (const team of [...managed].sort((a,b)=>a.payroll-b.payroll)) {
      if (count(team) >= target || (target===15 && team.payroll>=cba.salaryFloor)) continue;
      const openRfa=pool.some(candidate=>!candidate.isRfa)
      const capRoom=computeTeamCapSheet(team,pool,cba).capSpace;
      for (const fa of pool) {
        if(campReserve(fa,cba)>Math.max(cba.vetMinCapHit,capRoom))continue;
        if (fa.isRfa && fa.prevTeamId !== team.id && openRfa) continue;
        if (sign(team, fa, false)) break;
      }
    }
  }
  // 위임한 팀은 개막 시점에 투웨이 두 자리까지 확보한다. 마지막 자리는 시즌 중에도 보강한다.
  for(let round=1;round<=2;round++) for(const t of managed) {
    if(t.players.filter(p=>p.isTwoWay).length<round)fillTwoWay(t,pool,cba,seasonStartYear,seasonStartYear+'-10-01',{});
  }
  for (const team of managed) {
    team.payroll = team.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, team.deadCap);
    team.teamOvr = computeTeamOvr(team.players);
  }

  return { teams: nextTeams, freeAgents: pool };
}
