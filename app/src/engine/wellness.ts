import type { Availability, Player, FreeAgent, PlayerInjury, Team, PlayerSeasonStats } from '../types/game';
import { detailFor, roll } from './playerGrowth';

export const emptyAvailability = (year: number): Availability => ({
  year,
  missed: 0,
  incidents: 0,
  major: 0,
  recurrence: 0,
});
export function annualHealth(a: Team | Player, year: number) {
  if (a.availability?.year !== year) a.availability = emptyAvailability(year);
  return a.availability;
}
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const incidents = [
  '발목 염좌',
  '무릎 염좌',
  '허벅지 타박상',
  '햄스트링 긴장',
  '종아리 통증',
  '손목 염좌',
  '허리 경직',
  '어깨 충돌 증후군',
];
type Risk = { b2b: boolean; away: boolean; medical: number; rest: boolean; minutes: number; fatigue: number };
export function gameRisk(p: Player, ctx: Risk) {
  const h = detailFor(p).hidden;
  const age = Math.min(1.45, 1 + Math.max(p.age - 31, 0) * 0.06);
  const fatigue = ctx.fatigue >= 80 ? 2 : ctx.fatigue >= 60 ? 1.5 : 1;
  const load = ctx.rest ? 0.55 : ctx.minutes === 0 ? 0.64 : ctx.minutes > 34 ? 1.12 : 1;
  const protection = clamp(1 - ctx.medical / 100, 0.72, 1);
  const recovery = 1 + ((p.recovery?.remaining ?? 0) > 0 ? p.recovery!.risk : 0) / 100;
  const risk =
    0.0238 *
    age *
    (1.42 - 0.76 * h.durability) *
    fatigue *
    load *
    protection *
    recovery *
    (ctx.b2b ? 1.1 : 1) *
    (ctx.away ? 1.1 : 1);
  return { risk: clamp(risk, 0, 0.18), illness: 0.003 };
}
// §54 · 발생률과 중증도는 분리한다. 결장 장부는 실제 소속팀 경기를 한 번씩 센다.
export function drawInjury(
  t: Team,
  p: Player,
  date: string,
  ctx: Risk,
  rng: () => number
): PlayerInjury | null {
  if (p.injury?.gamesOut) return null;
  const { risk, illness } = gameRisk(p, ctx);
  const hit = rng();
  if (hit >= risk + illness) return null;
  const sick = hit >= risk;
  const severity = rng();
  const range = (lo: number, hi: number) => lo + Math.min(hi - lo, Math.floor(rng() * (hi - lo + 1)));
  let injury = incidents[range(0, incidents.length - 1)];
  const repeat = p.injuryHistory?.[0]?.injury === injury && (p.recovery?.remaining ?? 0) > 0;
  let size = severity < 0.39 ? 2 : severity < 0.72 ? 1 : severity < 0.875 ? 3 : severity < 0.983 ? 4 : 5;
  if (sick) {
    injury = '급성 질환';
    size = severity < 0.7 ? 1 : 2;
  } else if (repeat) size = Math.min(size + 1, 5);
  let games =
    size === 1 ? 1 : size === 2 ? range(2, sick ? 4 : 12) : size === 3 ? range(13, 30) : range(31, 75);
  let major: PlayerInjury['major'];
  let carry = 0;
  if (size === 5) {
    const type = rng();
    major = type < 0.35 ? 'acl' : type < 0.55 ? 'achilles' : 'other';
    injury = major === 'acl' ? '전방십자인대 파열' : major === 'achilles' ? '아킬레스건 파열' : '반월판 손상';
    const played = (t.wins ?? 0) + (t.losses ?? 0);
    games = Math.max(1, 82 - played);
    carry = major === 'acl' ? played : major === 'achilles' ? Math.max(0, played - 15) : 0;
  }
  return {
    team: t.abbr,
    injury,
    occurred: date,
    missed: 0,
    major,
    carry,
    rehabProtocol: 'standard',
    reinjuryRiskBonus: 0,
    baseGamesOut: games,
    gamesOut: games,
    severity: major ? 'season' : games >= 13 ? 'long' : 'managed',
    status: major
      ? '시즌 아웃' + (carry ? ' · 다음 시즌 ' + carry + '경기 추가 결장 예상' : '')
      : games + '경기 결장 예정 · 표준 재활',
  };
}

type Athlete = Player | FreeAgent;
// 결장 기록을 보존하고, 5등급 부상은 다음 시즌까지 추적한다. 같은 오프시즌에 두 번 적용하지 않는다.
export function summerHealth(p: Athlete, year: number) {
  const inj = p.injury;
  const major = inj?.major;
  const rng = (tag: string) => roll(detailFor(p).hidden.seed + '/' + year + '/' + tag);
  const failed =
    major === 'acl'
      ? rng('return') < (p.age < 30 ? 0.1 : p.age < 33 ? 0.2 : 0.35)
      : major === 'achilles'
        ? rng('return') < (p.age < 30 ? 0.3 : p.age < 33 ? 0.4 : 0.45)
        : false;
  const loss =
    major === 'acl'
      ? 3 + Math.floor(3 * rng('loss'))
      : major === 'achilles'
        ? 4 + Math.floor(4 * rng('loss'))
        : major
          ? 1 + Math.floor(2 * rng('loss'))
          : 0;
  const lasting =
    major === 'acl'
      ? Math.floor(rng('perm') * 2)
      : major === 'achilles'
        ? 2 + Math.floor(3 * rng('perm'))
        : 0;
  const carry = inj?.carry ?? 0;
  const injury: PlayerInjury | null =
    inj && carry > 0
      ? {
          team: inj.team,
          injury: inj.injury,
          occurred: inj.occurred,
          gamesOut: carry,
          missed: 0,
          baseGamesOut: carry,
          status: '장기 재활 · ' + carry + '경기 추가 결장 예정',
          severity: 'long',
          rehabProtocol: 'standard',
          reinjuryRiskBonus: 40,
          postMajor: true,
        }
      : null;
  const history =
    inj && (inj.missed ?? 0) > 0
      ? [
          {
            date: year + '-06-29',
            injury: inj.injury,
            gamesMissed: inj.missed!,
            rehabProtocol: inj.rehabProtocol ?? 'standard',
          },
          ...(p.injuryHistory ?? []),
        ].slice(0, 12)
      : p.injuryHistory;
  return {
    failed,
    delta: (p.rebound ?? 0) - loss,
    medical: {
      injury,
      injuryHistory: history,
      rebound: loss - lasting,
      recovery: major ? { remaining: 20, risk: 40 } : undefined,
      availability: undefined,
    },
  };
}

export function retirementRisk(p: Athlete, onRoster: boolean, stats?: PlayerSeasonStats) {
  const age = p.age + 1;
  if (age < 32 || (age < 36 && onRoster && p.ovr >= 80)) return 0;
  if (age >= 43) return 1;
  const base =
    age >= 40 ? 0.7 : age === 39 ? 0.55 : age === 38 ? 0.35 : age === 37 ? 0.15 : age === 36 ? 0.05 : 0;
  const reserve = !onRoster || (!!stats?.gp && stats.min / stats.gp < 12) || (!stats?.gp && p.ovr < 74);
  const work = detailFor(p).hidden.work;
  const risk = clamp(
    base + (p.ovr <= 73 ? 0.2 : 0) + (reserve ? 0.15 : 0) + (work >= 0.85 ? -0.1 : work < 0.15 ? 0.2 : 0),
    0,
    0.97
  );
  // 선수 시스템 §68. 다음 시즌 37세부터 경기력을 유지한 선수에게 적용한다.
  return age >= 37 && p.ovr >= 76 ? risk / 2 : risk;
}
export function retires(p: Athlete, year: number, onRoster: boolean, stats?: PlayerSeasonStats) {
  if (
    'salarySchedule' in p &&
    p.salarySchedule?.some((v) => v.year === year && v.decided === 'exercise' && v.option === 'PO')
  )
    return false;
  return roll(detailFor(p).hidden.seed + '/retire/' + year) < retirementRisk(p, onRoster, stats);
}
export function leavesMarket(p: FreeAgent, year: number) {
  const unsigned = (p.unsignedYears ?? 0) + 1;
  // 시장 이탈은 은퇴와 구별한다. 이후 독립 리그가 추가될 때 해외 이력으로 연결할 수 있다.
  if (unsigned < 2 && p.age < 30 && p.ovr >= 60) return false;
  if (p.ovr < 60 || (p.age >= 30 && p.ovr < 66)) return true;
  if (p.ovr >= 75) return false;
  const risk = clamp(0.13 + (unsigned - 2) * 0.18 + (71 - p.ovr) * 0.034, 0, 0.94);
  return roll(detailFor(p).hidden.seed + '/unsigned/' + year) < risk;
}
