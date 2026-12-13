import type { LiveMatchState, LivePlayerState } from '../types/game';

export interface FoulRecord {
  kind: 'shooting' | 'common' | 'intentional' | 'offensive';
  playerId: string;
  attempts: 0 | 1 | 2 | 3;
  made: number;
}
type State = Pick<
  LiveMatchState,
  'quarter' | 'clockSec' | 'homeTeamId' | 'homeTeamFouls' | 'awayTeamFouls' | 'lateFouls'
>;

// NBA 규정 12조. 마지막 2분에도 이전 쿼터 한도를 되돌리지 않는다.
export function foulSituation(s: State, id: string) {
  const limit = s.quarter > 4 ? 3 : 4;
  const count = id === s.homeTeamId ? s.homeTeamFouls : s.awayTeamFouls;
  const left = s.clockSec <= 120 ? 1 - (s.lateFouls?.[id] ?? 0) : limit;
  const toGive = Math.max(0, Math.min(limit - count, left));
  return { bonus: toGive === 0, toGive, count };
}
export function recordFoul(s: State, id: string, kind: FoulRecord['kind']) {
  if (kind === 'offensive') return false;
  const { bonus } = foulSituation(s, id);
  if (id === s.homeTeamId) s.homeTeamFouls++;
  else s.awayTeamFouls++;
  if (s.clockSec <= 120) {
    s.lateFouls ??= {};
    s.lateFouls[id] = (s.lateFouls[id] ?? 0) + 1;
  }
  return bonus;
}
export function resetFouls(s: LiveMatchState) {
  s.homeTeamFouls = 0;
  s.awayTeamFouls = 0;
  s.lateFouls = undefined;
  s.inboundClock = undefined;
  s.secondChance = false;
}
// NBA 규정 7조. 수비 반칙 후 사이드라인에서 같은 공격권으로 재개한다.
export function inboundTime(remaining: number, backcourt: boolean) {
  return backcourt ? 24 : Math.max(14, remaining);
}
export function shootingContact(p: LivePlayerState, rand: () => number, needThree = false) {
  const profile = p.shotProfile;
  const range = profile?.three ?? 0.39;
  const long = needThree || rand() < range * 0.16;
  const inside = profile?.rim ?? 0.5;
  const zone = long ? (rand() < 0.22 ? 'corner3' : 'wing3') : rand() < 0.6 + inside * 0.3 ? 'rim' : 'mid';
  const finish = long
    ? (profile?.p3 ?? 0.36) * 0.27
    : zone === 'rim'
      ? (profile?.close ?? 0.62) * 0.34
      : (profile?.mid ?? 0.42) * 0.28;
  const made = rand() < finish;
  const attempts = made ? 1 : long ? 3 : 2;
  return { zone, points: long ? 3 : 2, made, attempts } as const;
}
export function takeFreeThrows(p: LivePlayerState, attempts: 1 | 2 | 3, form: number, rand: () => number) {
  const pct = p.shotProfile?.ft ?? Math.min(0.94, Math.max(0.62, 0.72 + (p.ratings.sht - 72) * 0.006));
  let made = 0,
    last = false;
  for (let i = 0; i < attempts; i++) {
    last = rand() < Math.min(0.99, pct + form * 0.6);
    if (last) made++;
  }
  p.fta += attempts;
  p.ftm += made;
  p.pts += made;
  return { made, last };
}
