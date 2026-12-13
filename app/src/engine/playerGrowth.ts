import { growthLeap, type LeapRecord, type SummerSample } from './developmentLeap';
import { growthDistance } from './rookiePath';
import type { FreeAgent, Player, PlayerRatings, PlayerSeasonStats, TrainingFocus } from '../types/game';
import { profileFor } from './realProfiles';

// NBA_GM/web/ratings.js RT_AT, RT_KO and RT_LH. Keep the source array order.
export const keys = ['three', 'mid', 'ft', 'close', 'layup', 'dunk', 'sdunk', 'hook', 'postc', 'pass', 'handle', 'spdball', 'offball', 'perim', 'lat', 'diq', 'intd', 'blk', 'stl', 'spd', 'acc', 'vert', 'str', 'sta', 'hus', 'biq', 'siq', 'transition', 'oreb', 'dreb'] as const;
export const labels = { three: '3점슛', mid: '중거리', ft: '자유투', close: '근거리', layup: '레이업', dunk: '덩크', sdunk: '인유어페이스 덩크', hook: '훅슛', postc: '포스트 컨트롤', pass: '패스', handle: '볼 핸들링', spdball: '볼 운반 속도', offball: '오프볼 무브', perim: '외곽 수비', lat: '횡 이동', diq: '수비 IQ', intd: '골밑 수비', blk: '블록', stl: '스틸', spd: '스피드', acc: '가속', vert: '점프력', str: '힘', sta: '체력', hus: '허슬', biq: '농구 IQ', siq: '슈팅 IQ', transition: '전환 공격', oreb: '공격 리바운드', dreb: '수비 리바운드' };
const range = { three: [34, 90], mid: [39, 89], ft: [44, 93], close: [39, 87], layup: [43, 91], dunk: [29, 90], sdunk: [29, 87], hook: [29, 84], postc: [32, 86], pass: [42, 93], handle: [42, 91], spdball: [40, 90], offball: [44, 88], perim: [37, 90], lat: [39, 89], diq: [41, 91], intd: [31, 90], blk: [27, 91], stl: [35, 91], spd: [49, 91], acc: [49, 91], vert: [43, 91], str: [45, 91], sta: [60, 93], hus: [44, 89], biq: [45, 94], siq: [42, 91], transition: [54, 86], oreb: [25, 89], dreb: [31, 93] };

export type Skill = typeof keys[number];
type Skills = Record<Skill, number>;
type Athlete = Player | FreeAgent;
export interface DevelopmentProfile {
  priorRupture?:boolean;
  summer?: SummerSample;
  origin: string;
  skills: Skills;
  baseline: Skills;
  openingOvr: number;
  hidden: { peak: number; work: number; patience: number; impact: number; seed: string;
    ego: number; loyalty: number; winning: number;
    clutch: number; consistency: number; durability: number;
  };
  drift: number;
  history: { date: string; event: string; leap?: LeapRecord; from: number; to: number; changes: [Skill, number][] }[];
}

export const groups: { name: string; keys: Skill[] }[] = [
  { name: '슈팅', keys: ['three','mid','ft','close','siq'] },
  { name: '골밑 공격', keys: ['layup','dunk','sdunk','hook','postc'] },
  { name: '경기 조율', keys: ['pass','handle','spdball','offball','biq'] },
  { name: '수비', keys: ['perim','lat','diq','intd','stl'] },
  { name: '운동 능력', keys: ['spd','acc','vert','str','sta'] },
  { name: '경합과 전환', keys: ['oreb','dreb','blk','hus','transition'] },
];

export const targets: Record<TrainingFocus, Skill[]> = {
  shooting: ['three','mid','ft','siq'],
  defense: ['perim','intd','diq','stl','blk','lat'],
  playmaking: ['pass','handle','spdball','biq'],
  athleticism: ['spd','acc','vert','str','sta','oreb','dreb','hus','dunk','sdunk'],
  iq_offense: ['biq','offball','transition','postc','layup','hook','close'],
};

const axes: Record<keyof PlayerRatings, Skill[]> = {
  off: ['close','layup','dunk','sdunk','hook','postc','offball'],
  sht: ['three','mid','ft','siq'],
  def: ['perim','lat','diq','intd','blk','stl','dreb'],
  ply: ['pass','handle','spdball'],
  ath: ['spd','acc','vert','str','sta','oreb'],
  iq: ['biq','transition','hus'],
};
const limit = (v: number, min = 25, max = 99) => Math.min(max, Math.max(min, Math.round(v)));
export function roll(key: string) {
  let n = 2166136261;
  for (const c of key) n = Math.imul(n ^ c.charCodeAt(0), 16777619);
  n ^= n >>> 16;
  n = Math.imul(n, 0x7feb352d);
  n ^= n >>> 15;
  return (n >>> 0) / 4294967296;
}
function makeSkills(value: (k: Skill, i: number) => number) {
  return Object.fromEntries(keys.map((k, i) => [k, limit(value(k,i))])) as Skills;
}

function traits(seed: string, clutch: number) {
  return {
    ego: roll(seed+'ego'), loyalty: roll(seed+'loyalty'), winning: roll(seed+'winning'),
    clutch, consistency: roll(seed+'consistency'), durability: roll(seed+'durability'),
  };
}

function transition(s: Skills) {
  return limit((s.spd + s.acc + s.offball + s.spdball) / 4);
}

export function detailFor(p: Pick<Athlete, 'id' | 'age' | 'pos' | 'ovr' | 'ratings' | 'developmentProfile' | 'rookieMeta'>, career = 'legacy'): DevelopmentProfile {
  const old = p.developmentProfile;
  if (old) {
    if (old.hidden.durability !== undefined && old.skills.transition !== undefined) return old;
    // Phase 2 stored clutch as visible skill 28. Preserve its trained value privately.
    const rebuild = (s: Skills) => makeSkills(k => s[k] ?? transition(s));
    const clutch = (old.skills as Skills & {clutch?: number}).clutch ?? 65;
    return { ...old, hidden: { ...traits(old.hidden.seed, clutch), ...old.hidden },
      skills: rebuild(old.skills), baseline: rebuild(old.baseline),
      history: old.history.map(row => ({ ...row, changes: row.changes.filter(([k]) => keys.includes(k)) })) };
  }
  const seed = career + '/' + p.id;
  const real = profileFor(p.id);
  const skills = makeSkills((k,i) => {
    const [lo,hi] = range[k];
    if (real && Number.isFinite(real.at[i])) return 25 + (real.at[i] - lo) * 74 / (hi - lo);
    const axis = (Object.keys(axes) as (keyof PlayerRatings)[]).find(a => axes[a].includes(k))!;
    const big = /^(C|PF)/.test(p.pos);
    const fit = ['blk','intd','str','oreb','dreb','sdunk','hook','postc'].includes(k) ? (big ? 6 : -17)
      : ['handle','spdball','perim','three','lat'].includes(k) ? (big ? -12 : 4) : 0;
    return p.ratings[axis] - 6 + fit + 18 * (roll(seed + k) - .5);
  });
  const clutch = skills.transition; // Source slot 28 is clutch.
  skills.transition = transition(skills);
  const headroom = Math.max(0, 27 - p.age) * (.55 + roll(seed+'upside') * 1.55);
  return {
    origin: p.id, skills, baseline: { ...skills }, openingOvr: p.ovr, drift: 0, history: [],
    hidden: {
      ...traits(seed, clutch), seed, peak: limit(p.rookieMeta?.trueCeiling ?? p.ovr + headroom, p.ovr),
      work: roll(seed+'work'), patience: roll(seed+'patience'), impact: roll(seed+'impact') * 2 - 1,
    },
  };
}

export function preparePlayer(p: Player, career?: string): Player {
  const developmentProfile = detailFor(p, career);
  return p.developmentProfile === developmentProfile ? p : { ...p, developmentProfile };
}

function record(d: DevelopmentProfile, skills: Skills, date: string, event: string, from: number, to: number) {
  const changes: [Skill, number][] = keys.filter(k => skills[k] !== d.skills[k]).map(k => [k, skills[k] - d.skills[k]]);
  changes.sort((a,b) => Math.abs(b[1]) - Math.abs(a[1]));
  return { ...d, skills, history: [{ date, event, from, to, changes }, ...d.history].slice(0, 24) };
}

export function trainDetails(p: Player, focus: TrainingFocus, date: string, title: string, ceiling = p.rookieMeta?.trueCeiling ?? 99) {
  const d = detailFor(p);
  const list = targets[focus];
  const next = makeSkills(k => d.skills[k] + (list.includes(k) ? (list.indexOf(k) < 2 ? 2 : 1) : 0));
  const to = Math.min(ceiling, 99, d.openingOvr + 8, p.ovr + Number(p.ovr < 97 && list.some(k => next[k] > d.skills[k])));
  p.developmentProfile = record(d, next, date, title, p.ovr, Math.max(p.ovr, to));
  p.ovr = Math.max(p.ovr, to);
}

// Adapt growFrac, minutesRb, declineShift and the correlated veteran drift in NBA_GM/web/engine.js.
function driftAt(age: number) {
  return age <= 28 ? 0 : age === 29 ? -.5 : age <= 31 ? -1.3 : age === 32 ? -2
    : age === 33 ? -3 : age === 34 ? -3.3 : age === 35 ? -4 : -5.5;
}
// 장기 주전이 매 시즌 실제로 남긴 기여도에 따라 기본 하락 폭만 최대 30% 줄인다.
// 부상 손실·부진·연간 변동성은 그대로 둔다. 예전 저장에서 없는 기본 기록은 보정하지 않는다.
type GrowthStats = PlayerSeasonStats | Pick<PlayerSeasonStats, 'gp' | 'min'>;
function veteranRetention(age: number, major: boolean, s?: GrowthStats) {
  if (age < 32 || major || !s || !('pts' in s) || s.gp < 40 || s.min < s.gp * 24 ||
      s.fta === undefined || s.ftm === undefined || s.tov === undefined) return 0;
  const impact = (s.pts + s.reb + s.ast + s.stl + s.blk - (s.fga - s.fgm) - (s.fta - s.ftm) - s.tov) / s.gp;
  return Math.max(0, Math.min(.3, (impact - 16) * .04));
}
export function seasonGrowth(p: Athlete, year: number, stats?: GrowthStats, coach = 0, recovery = 0, asOf = year + '-06-30') {
  const d = detailFor(p);
  const { work, patience, seed, peak } = d.hidden;
  const chance = (key: string) => roll(seed + '/' + year + '/' + key);
  const noise = Math.sqrt(-2 * Math.log(Math.max(1e-8, chance('a')))) * Math.cos(2*Math.PI*chance('b'));
  const a = p.age;
  const played = stats?.gp ?? 0;
  const mpg = played ? stats!.min / played : 0;
  const injuries = p.injuryHistory ?? [];
  const missed = p.availability?.year===year-1?p.availability.missed:injuries.filter(i => i.date >= (year - 1) + '-09-01')
    .reduce((sum,i) => sum + i.gamesMissed, 0) + (p.injury?.baseGamesOut ?? p.injury?.gamesOut ?? 0);
  // 문서 §67의 영구 쇠퇴 가중치는 전방십자인대·아킬레스건 파열에만 해당한다.
  const major = !!d.priorRupture || p.injury?.major==='acl'||p.injury?.major==='achilles'||
    injuries.some(i=>/아킬레스건 파열|전방십자인대 파열|ACL/.test(i.injury));
  let step: number;
  let advanced = 0;
  let milestone: LeapRecord | undefined;
  let drift = 0;
  if (a <= 26) {
    const gap = Math.max(0, (p.rookieMeta?.trueCeiling ?? peak) - p.ovr);
    const inLeague='salary' in p;
    const gLeague=(p.gLeagueStats?.gp??0)>0;
    const sample=Math.min(1,played/48);
    // 코트 경험, 훈련 참여, G리그와 장기 결장은 성장 속도에만 영향을 준다.
    const minutes=mpg>=28?1:mpg>=16?.88:mpg>=8?.68:.49;
    const gRate=gLeague?Math.min(1,(p.gLeagueStats?.gp??0)/30):0;
    const gMinutes=gLeague?p.gLeagueStats?.mpg??26:0;
    const practice=inLeague||gLeague?.45+gRate*(gMinutes>=30?.43:gMinutes>=20?.35:.1):.20;
    const opportunity=Math.max(practice,minutes*sample);
    // 입단 당시 준비도가 기록된 신인은 실전 적응이 가장 빠른 19~22세에
    // 성장 기회를 더 크게 쓰고 25세부터 기존 곡선으로 돌아온다 (§55).
    const rookie = !!p.rookieMeta?.debut;
    const pace = !rookie || a >= 25 ? 1.55 : a <= 21 ? 3.6 : a === 22 ? 3.25 : a === 23 ? 2.45 : 2.1;
    const progress = Math.min(1, pace / (27 - a)) * opportunity;
    const focus=(work-.5)*1.15+Math.min(.45,coach*.18);
    const distance = growthDistance(
      p.rookieMeta?.debut,
      p.rookieMeta?.trueCeiling ?? peak,
      p.ovr,
      opportunity,
      (key) => roll(seed + '/transition/' + key)
    );
    const gain = distance >= 0 ? distance * progress : Math.max(-1.25, distance * 0.2);
    // 6월 말 NBA 결산에서만 판단한다. 해외 잔류자의 별도 3월·6월 평가와 중복하지 않는다.
    const leap = asOf === year + '-06-30' && rookie ? growthLeap({
      year, entry: p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear,
      age: a, work, gap, missed, played, mpg, games: p.gLeagueStats?.gp ?? 0, summer: d.summer,
    }, chance) : null;
    const adjusted = (base: number) => {
      let change = base + noise * (rookie && a <= 22 ? 1.55 : 0.96) + focus;
      if (!inLeague && !gLeague) change = change * .58 - .55;
      else if (!played && !gLeague) change -= .55;
      if (missed >= 30 && change > 0) change *= missed > 41 ? .45 : .74;
      return Math.min(change, gap);
    };
    step = adjusted(gain);
    if (leap) {
      const faster = adjusted(Math.max(gain, gap * leap.factor));
      advanced = faster - step;
      step = faster;
      milestone = {
        kind: leap.kind, played, minutes: stats?.min ?? 0, games: p.gLeagueStats?.gp ?? 0,
        summer: d.summer?.year === year - 1 ? d.summer : undefined,
      };
    }
  } else {
    const age = a - (work >= .85 && patience >= .6 ? 2 : work < .15 ? -2 : 0);
    const z = noise * .9 * (age <= 29 ? .8 : age <= 32 ? 1.1 : age <= 35 ? 1.5 : 2);
    step = driftAt(age) * (major ? 1.5 : 1 - veteranRetention(a, major, stats)) + z - .4 * d.drift;
    drift = .6 * d.drift + z;
  }
  if (chance('slump') < .07) { step -= 2; if (a > 26) drift -= 2; }
  const peakLimit=Math.max(p.ovr,p.rookieMeta?.trueCeiling??peak);
  const score = (n: number) => limit(p.ovr + n + recovery, Math.min(p.ovr, 55), Math.min(99, peakLimit, d.openingOvr + 8));
  const ovr = score(step);
  const delta = ovr - p.ovr;
  const skills = makeSkills(k => {
    const physical = ['spd','acc','vert','sta','lat','dunk','sdunk','spdball'].includes(k);
    const mental = ['biq','diq','siq','pass','ft','postc'].includes(k);
    const weight = a >= 29 && delta < 0 ? (physical ? 1.65 : mental ? .28 : 1) : 1;
    return d.skills[k] + delta * weight * (.65 + .85 * chance(k));
  });
  const ratings = { ...p.ratings };
  for (const axis of Object.keys(axes) as (keyof PlayerRatings)[]) {
    const list = axes[axis];
    ratings[axis] = limit(ratings[axis] + list.reduce((s,k) => s + skills[k] - d.skills[k], 0) / list.length, 40);
  }
  // 이미 훈련 상한에 도달했거나 부상으로 정체된 해에는 도약으로 표시하지 않는다.
  const earned = advanced > 0 && delta >= 2 && ovr > score(step - advanced) ? milestone : undefined;
  const updated: DevelopmentProfile = record(d, skills, asOf, '시즌 결산', p.ovr, ovr);
  if (earned) updated.history[0].leap = earned;
  return { ovr, ratings, developmentProfile: { ...updated, summer: undefined, priorRupture:major, openingOvr: ovr, drift, baseline: { ...skills } } };
}


// One stable shooting rhythm per game, shared by quick simulation and live play.
export function gameForm(hidden: DevelopmentProfile['hidden'], date: string) {
  return (roll(hidden.seed + '/form/' + date) * 2 - 1) * (.008 + .052 * (1 - hidden.consistency));
}

export function roleMorale(p: Player, netWins: number, mismatch: boolean) {
  const h = detailFor(p).hidden;
  const roleCost = mismatch ? 1 + 2 * h.ego + (1 - h.patience) - h.loyalty : 0;
  return Math.round(netWins * (.45 + 1.1 * h.winning) - roleCost);
}
