import type { Player, Team } from '../types/game';

export type ExitReason = '소집' | '결원' | '일정 종료' | '이적' | '방출' | '정규 전환';
export type Assignment = {
  playerId: string;
  name: string;
  kind: 'standard' | 'twoWay';
  service?: number;
  opened: string;
  closed?: string;
  games: number;
  reason?: ExitReason;
};
export type AffiliateLog = { year: number; entries: Assignment[] };

export const assignmentYear = (date: string) => Number(date.slice(0, 4)) - Number(date.slice(5) < '06-30');
export const assignmentService = (p: Player) => p.serviceRecord?.total ?? p.rookieMeta?.yearsPro;

export function assignmentBlock(p: Player, date?: string) {
  // 게임의 마지막 산하팀 경기 종료 후부터 다음 서머리그 배정까지는 보낼 곳이 없다.
  if (date && date.slice(5) >= '03-29' && date.slice(5) < '06-30')
    return '이번 시즌 G리그 일정이 끝났습니다. 다음 서머리그부터 다시 배정할 수 있습니다.';
  if (p.isTwoWay) return;
  const years = assignmentService(p);
  if (years == null || !Number.isInteger(years) || years < 0)
    return '인정 경력 기록이 없어 파견 자격을 확인할 수 없습니다.';
  if (years > 2) return '인정 경력 3년 이상은 선수와 선수협회의 서면 동의가 필요합니다.';
}

export function activeAssignment(t: Team, p: Player) {
  return t.affiliateLog?.entries.findLast((v) => v.playerId === p.id && !v.closed);
}

export function sendDown(t: Team, p: Player, date?: string) {
  if (p.gLeagueAssigned) return;
  p.gLeagueAssigned = true;
  p.gLeagueAdaptationGames = 0;
  const year = date ? assignmentYear(date) : undefined;
  if (!p.gLeagueStats || (year != null && p.gLeagueStats.year != null && year !== p.gLeagueStats.year)) {
    p.gLeagueStats = { year, gp: 0, ppg: 0, rpg: 0, apg: 0, fgPct: 0, nbaAdjPpg: 0 };
  }
  // 일자가 없는 구형 호출에서는 파견 시점을 추측해 기록하지 않는다.
  if (!date || year == null) return;
  const before = t.affiliateLog?.year === year ? t.affiliateLog.entries : [];
  const entry: Assignment = {
    playerId: p.id,
    name: p.name,
    kind: p.isTwoWay ? 'twoWay' : 'standard',
    service: assignmentService(p),
    opened: date,
    games: 0,
  };
  t.affiliateLog = { year, entries: [...before, entry] };
}

// 거래와 방출 시 원구단의 출장 장부는 남기고 새 구단에 미결 파견 상태를 넘기지 않는다.
export function closeAssignment(t: Team, p: Player, date: string | undefined, reason: ExitReason) {
  const open = activeAssignment(t, p);
  if (!open || !date || date < open.opened || !t.affiliateLog) return;
  t.affiliateLog = {
    year: t.affiliateLog.year,
    entries: t.affiliateLog.entries.map((v) => (v === open ? { ...v, closed: date, reason } : v)),
  };
}

export function recall(t: Team, p: Player, date?: string, reason: ExitReason = '소집') {
  if (!p.gLeagueAssigned) return;
  closeAssignment(t, p, date, reason);
  p.gLeagueAssigned = false;
  p.gLeagueAdaptationGames = 3;
}

// 자동 복귀가 없던 저장은 3월 말부터 드래프트 종료까지만 보정한다. 새 캠프의 배정은 다음 시즌에 속한다.
export function restoreAssignments(teams: Team[], date: string) {
  const last = date.slice(0, 4) + '-03-29';
  if (date < last || date.slice(5) >= '06-30') return;
  for (const t of teams) for (const p of t.players) if (p.gLeagueAssigned) recall(t, p, last, '일정 종료');
}
