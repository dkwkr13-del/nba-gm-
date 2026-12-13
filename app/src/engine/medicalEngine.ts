import { rehabDecision } from './affiliateRecord';
import {annualHealth,drawInjury} from './wellness';
import {afterMedicalGame, onClearance, recordDiagnosis, recoveryRest, siteExposure, siteHistory, siteName} from './injurySites';
import { detailFor } from './playerGrowth';
import type {
  ActivityLog,
  ContractHistoryEntry,
  InboxMessage,
  InjuryRehabProtocol,
  LoadManagementPlan,
  Player,
  PlayerBoxLine,
  ScheduledGame,
  Team,
} from '../types/game';
import { computeTeamStaffSynergy } from './frontOfficeEngine';

export function daysBetweenIso(fromIso: string | undefined, toIso: string): number {
  if (!fromIso) return 4;
  const a = Date.parse(`${fromIso}T00:00:00Z`);
  const b = Date.parse(`${toIso}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return 2;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function recoveredFatigue(fatigue: number, lastGameDate: string | undefined, gameDate: string) {
  const days = daysBetweenIso(lastGameDate, gameDate);
  return Math.max(0, fatigue - Math.max(0, days - 1) * 14 - (days === 1 ? 0 : 2));
}

export function isBackToBackDate(lastGameDate: string | undefined, currentGameDate: string): boolean {
  return daysBetweenIso(lastGameDate, currentGameDate) === 1;
}

/**
 * Returns upcoming Back-to-Back (2nd night of consecutive game days) ISO dates for a team.
 */
export function getUpcomingBackToBackDates(
  schedule: ScheduledGame[],
  teamId: string,
  currentDate: string
): string[] {
  const teamDates = schedule
    .filter(
      (g) =>
        !g.isPreseason &&
        g.countsForStandings !== false &&
        (g.homeTeamId === teamId || g.awayTeamId === teamId)
    )
    .map((g) => g.date)
    .sort();

  const b2bDates: string[] = [];
  for (let i = 1; i < teamDates.length; i++) {
    if (teamDates[i] >= currentDate && daysBetweenIso(teamDates[i - 1], teamDates[i]) === 1) {
      b2bDates.push(teamDates[i]);
    }
  }
  return b2bDates;
}

export function getLoadManagementLabel(plan: LoadManagementPlan | undefined): string {
  switch (plan) {
    case 'rest_b2b':
      return 'B2B 자동 휴식';
    case 'minutes_cap':
      return '24분 시간 제한';
    case 'rest_next':
      return '다음 1경기 휴식';
    default:
      return '기본 기용';
  }
}

export function getRehabProtocolLabel(protocol: InjuryRehabProtocol | undefined): string {
  switch (protocol) {
    case 'conservative':
      return '신중 재활 (+2경기 · 재부상 위험 완화)';
    case 'accelerated':
      return '조기 복귀 (-30% · 재부상 위험 ↑)';
    default:
      return '표준 재활 (권장)';
  }
}

export function hasMinuteRestriction(player: Player): boolean {
  return player.loadManagement === 'minutes_cap' || (player.minuteCapGames ?? 0) > 0;
}

export function shouldRestPlayerForGame(
  player: Player,
  teamIsB2B: boolean,
  isPlayoff: boolean
): { resting: boolean; reason?: string } {
  if (player.injury && player.injury.gamesOut > 0) {
    return { resting: true, reason: `부상 결장 (${player.injury.injury})` };
  }
  if (isPlayoff) return { resting: false };
  if (player.loadManagement === 'rest_next') {
    return { resting: true, reason: '예방적 1경기 휴식 (Load Management)' };
  }
  if (teamIsB2B && recoveryRest(player)) {
    return { resting: true, reason: '복귀 직후 의료진 연전 휴식' };
  }
  if (player.loadManagement === 'rest_b2b' && teamIsB2B) {
    return { resting: true, reason: '백투백(B2B) 연전 자동 휴식' };
  }
  return { resting: false };
}

export interface InjuryRiskProfile {
  fatigue: number;
  riskPct: number; // 100점 기준으로 평가한 관리 지수
  riskTier: 'low' | 'moderate' | 'high' | 'critical';
  tierLabel: string;
  recommendation: string;
}

export function computeInjuryRiskProfile(player: Player, nextGameIsB2B = false): InjuryRiskProfile {
  const fatigue = Math.max(0, Math.min(100, Math.round(player.fatigue ?? 0)));
  let risk = 6 + fatigue * 0.58;

  if (player.age >= 35) risk += 15;
  else if (player.age >= 32) risk += 9;
  else if (player.age >= 29) risk += 4;

  const histLen = player.injuryHistory?.length ?? 0;
  risk += Math.min(16, histLen * 5);

  if (nextGameIsB2B) {
    if (player.loadManagement === 'rest_b2b' || player.loadManagement === 'rest_next') {
      risk = Math.max(4, risk - 22);
    } else {
      risk += 16;
    }
  }

  if (hasMinuteRestriction(player)) {
    risk *= 0.65;
  }

  if (player.injury?.reinjuryRiskBonus) {
    risk += player.injury.reinjuryRiskBonus;
  } else if (player.recovery) {
    risk *= 1 + player.recovery.risk / 100;
  }

  risk *= (1.2 - .4 * detailFor(player).hidden.durability) * siteExposure(siteHistory(player)) / 100;
  const riskPct = Math.max(3, Math.min(96, Math.round(risk)));

  let riskTier: InjuryRiskProfile['riskTier'] = 'low';
  let tierLabel = '안정 (낮음)';
  let recommendation = '현재 피로도와 부상 위험이 안정적입니다. 정상 로테이션 출전을 권장합니다.';

  if (riskPct >= 75) {
    riskTier = 'critical';
    tierLabel = '과부하 위험 (매우 높음)';
    recommendation = '다음 한 경기를 쉬거나 연전 때 자동으로 쉬게 하세요.';
  } else if (riskPct >= 55) {
    riskTier = 'high';
    tierLabel = '피로 누적 (주의)';
    recommendation = '연전(B2B) 휴식 또는 출전 시간 제한(24분)을 설정해 부상을 예방하세요.';
  } else if (riskPct >= 34) {
    riskTier = 'moderate';
    tierLabel = '보통 (관리 권장)';
    recommendation = '베테랑이거나 연전이 예정되어 있다면 B2B 자동 휴식을 고려해 보세요.';
  }

  if (player.injury?.gamesOut) recommendation = player.injury.status;
  else if (recoveryRest(player)) recommendation = '의료진이 연전 두 번째 경기의 휴식을 지정했습니다. 관리 기간이 끝나면 감독의 지시를 따릅니다.';
  else if ((player.minuteCapGames ?? 0) > 0) recommendation = '의료진의 24분 제한을 우선 적용합니다. 추가 휴식은 감독이 지정할 수 있습니다.';
  else if (player.loadManagement === 'minutes_cap') recommendation = '감독이 24분 제한을 적용 중입니다.';
  else if (player.loadManagement === 'rest_next') recommendation = '감독이 다음 한 경기의 휴식을 지정했습니다.';
  else if (player.loadManagement === 'rest_b2b') recommendation = '감독이 연전 두 번째 경기의 휴식을 지정했습니다.';
  return { fatigue, riskPct, riskTier, tierLabel, recommendation };
}

/**
 * Switches an injured player's rehab protocol cleanly based on baseGamesOut so repeated
 * toggling never creates infinite shorten/extend exploits.
 */
export function applyRehabProtocolToPlayer(
  player: Player,
  protocol: InjuryRehabProtocol
): { player: Player; note: string } {
  if (!player.injury || player.injury.gamesOut <= 0 || player.injury.severity === 'season') {
    return { player, note: '시즌 아웃 부상이나 정상 선수는 재활 프로토콜을 변경할 수 없습니다.' };
  }

  const base = player.injury.baseGamesOut ?? player.injury.gamesOut;
  let nextGames = base;
  let reinjuryRiskBonus = 0;
  let statusSuffix = '표준 재활 진행 중';

  if (protocol === 'conservative') {
    nextGames = base + 2;
    reinjuryRiskBonus = -12;
    statusSuffix = '신중 재활 (+2경기 · 재부상 방지)';
  } else if (protocol === 'accelerated') {
    nextGames = Math.max(1, Math.round(base * 0.7));
    reinjuryRiskBonus = 18;
    statusSuffix = '조기 복귀 프로토콜 (재부상 위험 ↑)';
  }

  // 이 시점까지 실제로 결장한 경기 수를 재활 방침을 바꿔도 되돌리지 않는다.
  nextGames=Math.max(1,nextGames-(player.injury.rehabElapsed??player.injury.missed??0));
  const postMajor=player.injury.postMajor??player.injury.reinjuryRiskBonus===40;
  if(postMajor)reinjuryRiskBonus+=40;
  const nextPlayer: Player = {
    ...player,
    injury: {
      ...player.injury,
      baseGamesOut: base,
      postMajor,
      gamesOut: nextGames,
      rehabProtocol: protocol,
      reinjuryRiskBonus,
      status: `${nextGames}경기 결장 예정 · ${statusSuffix}`,
    },
  };

  return {
    player: nextPlayer,
    note: `${player.name} 재활 프로토콜을 [${getRehabProtocolLabel(protocol)}]으로 변경했습니다. (잔여 ${nextGames}경기)`,
  };
}

/**
 * Updates team fatigue, rest recovery, injury countdowns, post-injury minute ramp-up,
 * and fatigue-driven injury rolls after a regular-season game.
 */
export function applyPostGameFatigueAndMedical(params: {
  team: Team;
  boxScore: PlayerBoxLine[];
  gameDate: string;
  lastTeamGameDate?: string;
  away?:boolean;
  playoff?:boolean;
  isUserTeam: boolean;
  newLogs: ActivityLog[];
  newInbox: InboxMessage[];
  rng?: () => number;
}): void {
  const { team, boxScore, gameDate, lastTeamGameDate, isUserTeam, newLogs, newInbox } = params;
  const rand = params.rng ?? Math.random;
  const isB2B = isBackToBackDate(lastTeamGameDate, gameDate);
  const boxMap = new Map(boxScore.map((b) => [b.playerId, b]));
  const pacePenalty = team.tactics?.pace === 'fast' || team.tactics?.defense === 'press' ? 3 : 0;

  const medical=team.staff?computeTeamStaffSynergy(team).medBonus:0;
  const medFactor=Math.max(.7,1-medical/100);
  const year=Number(gameDate.slice(0,4))-(Number(gameDate.slice(5,7))<7?1:0)
  const club=annualHealth(team,year)
  let warningSentThisGame = false;

  for (const p of team.players) {
    const prevFatigue = p.fatigue ?? 0;

    // 1. Recover fatigue from off-days between team games (plus overnight recovery)
    let nextFatigue = recoveredFatigue(prevFatigue, lastTeamGameDate, gameDate);

    // 2. Active injury countdown & recovery protocol
    if(p.injury && p.injury.gamesOut>0){
      p.injury={...p.injury,rehabElapsed:(p.injury.rehabElapsed??p.injury.missed??0)+1};
      if(!params.playoff){
        annualHealth(p,year).missed++;
        club.missed++;
        recordDiagnosis(club,p.injury,true);
        p.injury.missed=(p.injury.missed??0)+1;
      }
      if(p.injury.severity==='season'){p.fatigue=0;continue}
      const nextOut = p.injury.gamesOut - 1;
      const protocol = p.injury.rehabProtocol ?? 'standard';
      if (nextOut <= 0) {
        const recoveredInjury = p.injury.injury;
        const missed = p.injury.missed ?? 0;
        p.injurySites=onClearance(p,p.injury);
        p.recovery={remaining:20,risk:p.injury.reinjuryRiskBonus??0};
        p.injury = null;
        p.fatigue = protocol === 'conservative' ? 0 : 12;
        // Post-injury ramp-up minute cap (conservative: 2g, standard: 3g, accelerated: 5g)
        p.minuteCapGames = protocol === 'conservative' ? 2 : protocol === 'accelerated' ? 5 : 3;
        if(missed)p.injuryHistory = [
          { date: gameDate, injury: recoveredInjury, gamesMissed: missed, rehabProtocol: protocol },
          ...(p.injuryHistory ?? []),
        ].slice(0, 12);

        if (isUserTeam) {
          newLogs.unshift({
            id: `log-heal-${p.id}-${gameDate}`,
            date: gameDate,
            type: 'injury',
            message: `[메디컬 복귀] ${p.name} 부상(${recoveredInjury}) 완치! 향후 ${p.minuteCapGames}경기 출전시간 제한(24분) 권장 적용`,
          });
          const wantsGame = !params.playoff && !p.gLeagueAssigned && !!rehabDecision(p, gameDate)?.consent;
          newInbox.unshift({
            id: `msg-heal-${p.id}-${gameDate}`,
            date: gameDate,
            category: 'medical',
            senderName: '메디컬 디렉터',
            senderRole: 'Head Athletic Trainer',
            targetPlayerId: p.id,
            subject: `[복귀 승인] ${p.name} 부상 완치 · ${p.minuteCapGames}경기 출전시간 점진 복귀`,
            body:
              `${p.name} 선수가 ${recoveredInjury} 재활(${getRehabProtocolLabel(protocol)})을 마치고 복귀 승인을 받았습니다.\n\n` +
              `• 재부상 방지를 위해 향후 ${p.minuteCapGames}경기 동안 자동으로 **24분 출전 시간 제한(Ramp-Up)**이 적용됩니다.\n` +
              (wantsGame
                ? '• 선수와 선수협회가 G리그 복귀전 한 경기에 동의했습니다. 첫 NBA 출전 전, 복귀 승인일로부터 10일 이내에 배정할 수 있습니다. 실전에 나서면 시간 제한 한 경기를 소화하고 즉시 복귀합니다.'
                : '• 로스터 또는 전술 탭에서 피로도와 휴식 계획을 조정할 수 있습니다.'),
            read: false,
            requiresAction: false,
            quickLinkTab: wantsGame ? 'dev' : 'roster',
            quickLinkLabel: wantsGame ? 'G리그 복귀전 검토' : '로스터 메디컬 관리',
          });
        }
      } else {
        p.injury = {
          ...p.injury,
          gamesOut: nextOut,
          status: `${nextOut}경기 결장 예정 · ${protocol === 'conservative' ? '신중 재활' : protocol === 'accelerated' ? '조기 복귀' : '표준 재활'}`,
        };
        p.fatigue = Math.max(0, nextFatigue - 18);
      }
      continue;
    }

    const line=boxMap.get(p.id);
    const minutes=line?.min??0;
    const rest=shouldRestPlayerForGame(p,isB2B,!!params.playoff).resting;
    if(!minutes){
      nextFatigue=Math.max(0,nextFatigue-26);
      if(p.loadManagement==='rest_next'){
        p.loadManagement='normal';
        if(isUserTeam)newLogs.unshift({id:'log-rest-'+p.id+'-'+gameDate,date:gameDate,type:'system',message:'[부하 관리] '+p.name+' 예방적 휴식 완료'});
      }
    }else{
      const durability=detailFor(p).hidden.durability;
      const load=minutes*.28*(1.12-.24*durability)+(isB2B?7:0)+(p.age>=34?4:p.age>=31?2:0)+pacePenalty;
      nextFatigue=Math.min(100,Math.round(nextFatigue+load*(hasMinuteRestriction(p)?.65:1)*medFactor));
      p.lastPlayedDate=gameDate;
      if(!p.gLeagueAssigned&&(p.gLeagueAdaptationGames??0)>0)p.gLeagueAdaptationGames!--;
      if((p.minuteCapGames??0)>0)p.minuteCapGames!--;
    }
    p.fatigue=nextFatigue;
    const injury=drawInjury(team,p,gameDate,{b2b:isB2B,away:!!params.away,medical,rest,minutes,fatigue:nextFatigue},rand);
    afterMedicalGame(p,injury);
    if(p.recovery){
      p.recovery=p.recovery.remaining>1?{...p.recovery,remaining:p.recovery.remaining-1}:undefined;
    }
    if(injury){
      if(!params.playoff)recordDiagnosis(club,injury);
      if(!params.playoff)for(const row of [annualHealth(p,year),club]){
        row.incidents++;
        if(injury.major)row.major++;
        if(injury.recurrence)row.recurrence++;
      }
      p.injury=injury;
      if(isUserTeam){
        const description=p.name+' · '+injury.injury+' · '+injury.status;
        const repeat = injury.site && injury.recurrence
          ? '\n'+siteName(injury.site)+' 재부상 · 복귀 후 20경기 관찰 기간에 같은 부위를 다시 다쳤습니다.'
          : '';
        const advice=injury.major?'의료진이 완전한 회복을 확인할 때까지 출전할 수 없습니다.':"로스터의 메디컬 패널에서 신중 재활, 표준 재활, 조기 복귀를 선택할 수 있습니다.";
        newLogs.unshift({id:'log-inj-'+p.id+'-'+gameDate,date:gameDate,type:'injury',message:'[부상 발생] '+description});
        newInbox.unshift({id:'msg-inj-'+p.id+'-'+gameDate,date:gameDate,category:'medical',senderName:'의료 책임자',senderRole:'의료진 보고',
        subject:'[부상 진단] '+description,body:description+repeat+'\n현재 피로도 '+nextFatigue+'%'+(isB2B?' · 백투백':'')+'\n'+advice,read:false,requiresAction:false,quickLinkTab:'roster',quickLinkLabel:'재활 현황 확인'});
      }
      continue;
    }

    // 5. Proactive Medical Overload Warning Inbox mail for user's key stars (fatigue >= 80)
    if (isUserTeam && !warningSentThisGame && p.ovr >= 78 && nextFatigue >= 80 && p.loadManagement !== 'rest_b2b' && p.loadManagement !== 'rest_next') {
      warningSentThisGame = true;
      const alreadyRecent = newInbox.some((m) => m.id.startsWith(`msg-overload-${p.id}-`));
      if (!alreadyRecent) {
        newInbox.unshift({
          id: `msg-overload-${p.id}-${gameDate}`,
          date: gameDate,
          category: 'medical',
          senderName: '스포츠 사이언스 & 메디컬 팀',
          senderRole: 'Load Management Alert',
          subject: `[피로 과부하 경고] ${p.name} 피로도 ${nextFatigue}% — 로드 매니지먼트 권고`,
          body:
            `${p.name} (${p.pos}, ${p.age}세) 선수의 누적 피로도가 **${nextFatigue}%**에 도달해 연조직 부상 위험이 급상승했습니다.\n\n` +
            `• 권장 조치: [로스터] 탭에서 **백투백(B2B) 자동 휴식**, **24분 시간 제한**, 또는 **다음 1경기 예방적 휴식**을 지시해 주세요.`,
          read: false,
          requiresAction: false,
          quickLinkTab: 'roster',
          quickLinkLabel: '로드 매니지먼트 설정',
        });
      }
    }
  }
}

/**
 * Returns player IDs on a team recommended for B2B Load Management
 * (veterans age >= 32, high fatigue >= 65, or injury-prone stars).
 */
export function getRecommendedLoadManagementIds(team: Team): string[] {
  return team.players
    .filter(
      (p) =>
        !p.isTwoWay &&
        !p.injury &&
        (p.age >= 32 || (p.fatigue ?? 0) >= 65 || (p.injuryHistory?.length ?? 0) >= 1)
    )
    .map((p) => p.id);
}

/**
 * Builds a complete chronological Contract & Transaction History for PlayerProfileModal,
 * combining real in-game events (draft, FA signings, trades, RFA matches, S&Ts) with
 * authentic baseline entries derived from the player's draft & current contract.
 */
export function buildPlayerContractHistory(
  player: Player,
  currentTeamAbbr: string,
  seasonStartYear: number
): ContractHistoryEntry[] {
  const existing = player.contractHistory ? [...player.contractHistory] : [];

  if (existing.length > 0) {
    return existing.sort((a, b) => b.date.localeCompare(a.date));
  }

  const derived: ContractHistoryEntry[] = [];
  const draftMatch = player.draft.match(/(20\d\d|19\d\d)/);
  const draftYear = draftMatch ? Number(draftMatch[1]) : Math.max(2010, seasonStartYear - Math.max(0, player.age - 19));

  // Current contract entry
  derived.push({
    season: `${seasonStartYear}-${String(seasonStartYear + 1).slice(2)}`,
    date: `${seasonStartYear}-07-06`,
    teamAbbr: currentTeamAbbr,
    type: 'initial',
    summary: `현재 공식 계약 (${player.contract})`,
    annualSalary: player.salary,
  });

  // Rookie entry milestone
  if (draftYear < seasonStartYear) {
    derived.push({
      season: `${draftYear}-${String(draftYear + 1).slice(2)}`,
      date: `${draftYear}-06-25`,
      teamAbbr: currentTeamAbbr,
      type: 'draft',
      summary: `NBA 입단 (${player.draft})`,
      annualSalary: player.draft.includes('R1') ? 4_500_000 : 1_800_000,
    });
  }

  return derived.sort((a, b) => b.date.localeCompare(a.date));
}
