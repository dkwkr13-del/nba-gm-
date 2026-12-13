import type { Player, Team } from '../types/game';
import { earnedLook } from './affiliateRecord';
import { roll } from './playerGrowth';
import { getGLeagueAdaptationMultiplier } from './analyticsDevEngine';
import { computeTeamStaffSynergy } from './frontOfficeEngine';
import { shouldRestPlayerForGame } from './medicalEngine';
import { computeChemistryMatchModifier } from './narrativeEngine';

import {INDIVIDUAL_LIMIT,groupLeft} from './twoWaySeason';
export const TWO_WAY_LIMIT = INDIVIDUAL_LIMIT;
// 출전 가능 인원이 모자랄 때만 쓰는 경기 대체 명단이다. 영구 로스터·샐러리·지명권을 건드리지 않는다.
export function hardshipPlayer(club:string,date:string,slot:number):Player{
 const y=Number(date.slice(0,4))-(Number(date.slice(5,7))<7?1:0);
 const id='hardship-'+club+'-'+y+'-'+slot,ovr=59+Math.floor(roll(id)*6);
 return {id, name:club+' 단기 대체 '+(slot+1),pos:['PG','SF','C','SG','PF'][slot%5],age:26,
   salary:0,contract:'경기 한정 임시 대체',draft:'UDFA',isTwoWay:false,isExpiring:true,ovr,
   ratings:{off:ovr,def:ovr,sht:ovr,ply:ovr,ath:ovr,iq:ovr},injury:null};
}
export function getAvailableRotation(
  team: Team,
  isB2B: boolean,
  isPlayoff: boolean,
  date = '',
  cup = false,
  preseason = false
): Player[] {
  // 컵 토너먼트는 플레이오프 강도로 치르지만 출전 자격은 정규시즌 규칙이다.
  const eligible = team.players.filter(
    (p) => {
      if (isPlayoff && !cup && p.playoffBarredYear && (!date || p.playoffBarredYear === Number(date.slice(0, 4)))) return false;
      return !p.isTwoWay || ((!isPlayoff || cup) && (preseason || (p.twoWayGames ?? 0) < TWO_WAY_LIMIT));
    }
  );
  let allowance=preseason?Infinity:groupLeft(team);
  const pref=team.minutePlan??{};
  if(team.minutePlan)eligible.sort((a,b)=>(pref[b.id]??0)-(pref[a.id]??0));
  const pool = eligible.filter((p) => {
    if (p.gLeagueAssigned || shouldRestPlayerForGame(p, isB2B, isPlayoff).resting) return false;
    if (!p.isTwoWay) return true;
    if (allowance <= 0) return false;
    allowance -= 1;
    return true;
  });
  // 숫자를 채우기 위해 부상·휴식·배정 중인 선수를 코트로 돌려보내지 않는다.
  const shortage=Math.max(0,8-pool.length);
  for(let i=0;i<shortage;i++)pool.push(hardshipPlayer(team.id,date,i));
  const starterSet = new Set(team.starterIds ?? []);
  const ordered = [...pool].sort((a, b) => {
    const aStart = starterSet.has(a.id) ? 0 : 1;
    const bStart = starterSet.has(b.id) ? 0 : 1;
    if (aStart !== bStart) return aStart - bStart;
    return Number(a.isTwoWay) - Number(b.isTwoWay) || b.ovr - a.ovr;
  });
  // 7전제와 플레이인에서는 기본 9명. 벤치 다섯 명 모두에게 직접 지시한 경우만 열 번째를 허용한다.
  const limit = isPlayoff && !cup ? 9 : 10;
  // 수동 지시가 있으면 선발 다섯 명을 그대로 두고 벤치 자리를 먼저 확보한다.
  if(team.minutePlan){
    const bench=ordered.slice(5);
    const selected=bench.filter(p=>pref[p.id]);
    return [...ordered.slice(0,5),...selected,...bench.filter(p=>!pref[p.id])].slice(0,Math.max(limit,5+selected.length));
  }
  const rotation = ordered.slice(0, limit);
  if (!date || isPlayoff || rotation.length < 10 || starterSet.has(rotation[9].id)) return rotation;
  // 상위 9명과 사용자가 정한 선발은 고정하고, 상황에 따라 마지막 벤치 한 자리만 시험한다.
  const seed = team.id + '/' + date + '/development';
  const games = (team.wins ?? 0) + (team.losses ?? 0);
  const rebuild = games >= 10 && (team.wins ?? 0) / games < 0.43;
  const frequency = preseason ? 0.85 : rebuild ? 0.42 : isB2B ? 0.33 : 0.18;
  if (roll(seed) <= frequency) {
    // 전력이 충분한 날에는 산하팀 실적이 좋은 투웨이 선수에게도 기회를 준다.
    // 지정 선발·직접 지시·결원 보충·시범경기에는 이 기준을 쓰지 않는다.
    const margin = (p: Player) => {
      if (preseason) return 20;
      if (!p.isTwoWay) return rebuild ? 14 : 10;
      return (rebuild ? 8 : 6) + (earnedLook(p.gLeagueStats) ? 4 : 0);
    };
    const candidates = ordered
      .slice(9)
      .filter(
        (p) =>
          (p.isTwoWay || (p.rookieMeta?.yearsPro ?? 99) <= 1) &&
          (p.fatigue ?? 0) < 76 &&
          p.ovr >= rotation[9].ovr - margin(p)
      );
    const score = (p: Player) => p.ovr * 0.4 + (p.isTwoWay ? 0 : 1.3) + roll(seed + '/' + p.id) * 8;
    const prospect = candidates.sort((a, b) => score(b) - score(a))[0];
    if (prospect) rotation[9] = prospect;
  }
  // 정규시즌의 열한 번째 자리는 투웨이 소집과 별개다. 위에서 결장자를 제외한 정규 계약 선수만 쓴다.
  // 백투백과 재건 중인 팀에는 더 자주 기회를 주되, 쉬기로 한 선수를 인원수에 맞춰 복귀시키지 않는다.
  const deeper = isB2B ? 0.94 : rebuild ? 0.86 : 0.71;
  if (!preseason && !cup && roll(seed + '/bench') < deeper) {
    const reserve = ordered
      .slice(9)
      .find(
        (p) =>
          p.id !== rotation[9].id &&
          !p.isTwoWay &&
          (p.fatigue ?? 0) < 76 &&
          p.ovr >= Math.max(64, rotation[8].ovr - 10)
      );
    if (reserve) rotation.push(reserve);
  }
  return rotation;
}

export function computeTeamStrength(team: Team, rotation: Player[], isHome: boolean): { off: number; def: number } {
  const top8 = rotation.slice(0, 8);
  const weights = [0.22, 0.18, 0.15, 0.13, 0.11, 0.08, 0.07, 0.06];
  let off = 0;
  let def = 0;
  top8.forEach((p, idx) => {
    const w = weights[idx] ?? 0.05;
    const fat = p.fatigue ?? 0;
    const fatPenalty = fat >= 85 ? 3.2 : fat >= 72 ? 1.5 : 0;
    const adaptMult = getGLeagueAdaptationMultiplier(p);
    off += Math.max(45, ((p.ratings.off * 0.55 + p.ratings.sht * 0.25 + p.ratings.ply * 0.2) * adaptMult) - fatPenalty) * w;
    def += Math.max(45, ((p.ratings.def * 0.65 + p.ratings.ath * 0.2 + p.ratings.iq * 0.15) * adaptMult) - fatPenalty) * w;
  });

  // Coach archetype micro-modifiers
  if (team.coach.archetype === 'Offensive Guru') off += 1.4;
  if (team.coach.archetype === 'Defensive Mastermind') def += 1.5;
  if (team.coach.archetype === 'Analytics Disciple') {
    off += 0.8;
    def += 0.6;
  }
  if (team.coach.archetype === 'System Coach') {
    off += 0.7;
    def += 0.7;
  }

  // Front Office coaching staff synergy (Head Coach rating + OC/DC bonuses)
  if (team.staff || team.coach.rating) {
    const syn = computeTeamStaffSynergy(team);
    off += syn.offBonus * 0.65;
    def += syn.defBonus * 0.65;
  }

  // Phase 8C: Locker-room chemistry efficiency modifier (§49)
  if (team.chemistry !== undefined) {
    const chemMod = computeChemistryMatchModifier(team);
    off += chemMod.offDelta;
    def += chemMod.defDelta;
  }

  // 전술별 효과는 라이브 엔진에서 공격권마다 한 번 계산한다.
  if (isHome) {
    off += 1.4;
    def += 1.0;
  }
  return { off, def };
}
