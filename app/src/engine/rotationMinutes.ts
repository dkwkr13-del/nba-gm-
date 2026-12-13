import type { Team, LivePlayerState, Player } from '../types/game';
import { hasMinuteRestriction } from './medicalEngine';

// 코치의 분배 기준은 연장 제외 240분이다. 수동 지시와 의료 제한을 먼저 확인한다.
const regular = [36, 34, 32, 30, 28, 24, 21, 17, 11, 7];
const automatic = [36, 33, 31, 29, 27, 23, 21, 18, 14, 8];
const deepBench = [36, 33, 31, 29, 27, 22, 20, 17, 13, 8, 4];
const postseason = [38, 36, 34, 32, 29, 24, 20, 15, 8, 4];
const exhibition = [26, 26, 25, 25, 24, 24, 24, 23, 22, 21];
export const focusCount = 5;
export function validInstructions(t: Team, instructions: Record<string, number>) {
  return (
    Object.keys(instructions).length <= focusCount &&
    Object.entries(instructions).every(
      ([id, minutes]) =>
        t.players.some((p) => p.id === id) && Number.isInteger(minutes) && minutes >= 4 && minutes <= 40
    )
  );
}
// 정규시즌 자동 운영에서만 8번째 선수와 격차가 작은 정규 계약 선수에게 시간을 더 준다.
// 투웨이와 의료진의 출전 제한은 별도 규정을 따른다. 10명보다 적을 땐 기존 부족분 분배를 쓴다.
function coachBench(t: Team, lineup: Player[], minutes: number[]) {
  const games = t.wins + t.losses;
  const rebuild = games >= 10 && t.wins / games < 0.43;
  const ceiling = rebuild ? 18 : 16;
  const donors = [5, 4, 6, 3];
  let used = 0;
  for (const i of [8, 9]) {
    const p = lineup[i];
    if (
      p.age > 26 ||
      (p.age > 24 && (p.rookieMeta?.yearsPro ?? 5) >= 5) ||
      p.isTwoWay ||
      hasMinuteRestriction(p) ||
      p.ovr < Math.max(66, lineup[7].ovr - (rebuild ? 6 : 3))
    )
      continue;
    const target = Math.min(ceiling, minutes[i] + (rebuild ? 8 : 5));
    while (minutes[i] < target && used < 12) {
      const donor = donors[used++ % donors.length];
      if (minutes[donor] <= 18 || hasMinuteRestriction(lineup[donor])) continue;
      minutes[donor]--;
      minutes[i]++;
    }
  }
}

export function planMinutes(t: Team, rotation: Player[], playoffs = false, preseason = false) {
  const automaticSeason =
    !preseason && !playoffs && !t.minutePlan && (rotation.length === 10 || rotation.length === 11);
  const coachPlan = rotation.length === 11 ? deepBench : automatic;
  const defaults = preseason ? exhibition : playoffs ? postseason : automaticSeason ? coachPlan : regular;
  const caps = rotation.map((p) => (hasMinuteRestriction(p) ? 24 : 40));
  const custom = rotation.map((p) => t.minutePlan?.[p.id]);
  const minutes = rotation.map((p, i) => {
    const load =
      preseason || playoffs ? 0 : p.ovr >= 92 && i <= 1 ? 1 : i >= 8 && (p.isTwoWay || p.ovr < 72) ? -2 : 0;
    return Math.min(caps[i], custom[i] ?? (defaults[i] ?? 8) + load);
  });
  if (automaticSeason && minutes.length === 11) minutes[10] = Math.max(4, minutes[10]);
  if (automaticSeason) coachBench(t, rotation, minutes);
  let left = 240 - minutes.reduce((n, v) => n + v, 0);
  // 8~9명만 가능한 날, 또는 목표 합계를 맞출 수 없는 날에는 우선 미지정 선수에게 재분배한다.
  for (const fixed of [false, true]) {
    while (left !== 0) {
      const grow = left > 0;
      let changed = false;
      for (let j = 0; j < minutes.length && left !== 0; j++) {
        const i = grow ? j : minutes.length - j - 1;
        if ((custom[i] !== undefined) !== fixed || (grow ? minutes[i] >= caps[i] : minutes[i] <= 4)) continue;
        minutes[i] += grow ? 1 : -1;
        left -= grow ? 1 : -1;
        changed = true;
      }
      if (!changed) break;
    }
  }
  return minutes;
}

// 약 90초마다 교체를 검토한다. 코트에 있는 선수에게 가산점을 줘 지나치게 잦은 교체를 줄인다.
export function rotateByClock(
  players: LivePlayerState[],
  quarter: number,
  clock: number,
  margin: number,
  elapsed: number
) {
  if (clock === 0) return;
  const late = quarter >= 4 && clock <= 270;
  const clutch = quarter > 4 || (late && margin < 10);
  const garbage = late && margin >= 17;
  const limit = quarter === 1 ? 2 : quarter === 2 ? 3 : quarter === 3 ? 4 : 5;
  if (
    clock > 0 &&
    Math.floor(clock / 90) === Math.floor((clock + elapsed) / 90) &&
    !players.some((p) => p.onCourt && (p.fouls >= 6 || p.secondsPlayed >= (p.minuteLimit ?? 42) * 60 - 24))
  )
    return;
  const when = Math.min(2880, quarter * 720 - clock + 135);
  const priorities = players.map((p, i) => {
    if (p.fouls >= 6 || p.secondsPlayed >= (p.minuteLimit ?? 42) * 60 - 24) return -1e6;
    const balance = ((p.plannedMinutes ?? 8) * when) / 48 - p.secondsPlayed;
    const rest = (p.stamina - 70) * 1.45;
    if (clutch)
      return (p.ovr - 70) * 15 + rest + Math.max(-85, Math.min(85, balance / 2)) + (p.onCourt ? 28 : 0);
    const trust = (p.onCourt ? 108 : 0) + (p.ovr - 70) * 2.1 + rest;
    const risk = p.fouls >= limit ? 230 : 0;
    const bench = garbage ? (p.started ? -260 : i >= 7 ? 230 : 125) : 0;
    return balance + trust - risk + bench;
  });
  const order = players.map((_, i) => i).sort((a, b) => priorities[b] - priorities[a]);
  for (let n = 0; n < order.length; n++) players[order[n]].onCourt = n < 5 && priorities[order[n]] > -1e6;
}
