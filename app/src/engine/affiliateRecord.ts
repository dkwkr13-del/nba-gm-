import { roll } from './playerGrowth';
import type { Player, Team } from '../types/game';

// 구단의 자율 기용에만 사용한다. 선수 등록 상태·투웨이 한도와는 무관하다.
export function earnedLook(stats: Player['gLeagueStats']) {
  return !!stats && stats.gp >= 12 && (stats.ppg >= 15 || stats.rpg >= 8 || stats.apg >= 6);
}

export type ExitReason =
  | '소집'
  | '결원'
  | '일정 종료'
  | '이적'
  | '방출'
  | '정규 전환'
  | '복귀전 완료'
  | '치료 복귀';
export type RehabConsent = { cleared: string; missed: number; player: string; association: string };
export type Assignment = {
  playerId: string;
  name: string;
  kind: 'standard' | 'twoWay';
  service?: number;
  opened: string;
  closed?: string;
  games: number;
  /** 이번 파견에서 도달할 누적 출전 수. 취소하거나 새로 파견하면 사라진다. */
  returnAt?: number;
  scheduled?: boolean;
  reason?: ExitReason;
  rehab?: RehabConsent;
};
export type AffiliateLog = { year: number; entries: Assignment[] };

export const assignmentYear = (date: string) => Number(date.slice(0, 4)) - Number(date.slice(5) < '06-30');
export const assignmentService = (p: Player) => p.serviceRecord?.total ?? p.rookieMeta?.yearsPro;

// CBA 제41조의 동의를 게임에서 재현하는 단기 복귀전이다. 기간과 동의 성향은 게임 설정이다.
// 각 진단의 기준일과 선수 ID로 결정하므로 화면을 다시 열거나 날짜만 진행해서 동의를 반복 추첨할 수 없다.
export function rehabDecision(
  p: Player,
  date?: string
): { consent?: RehabConsent; reason?: string } | undefined {
  const care = p.recovery;
  const last = p.injuryHistory?.[0];
  const years = assignmentService(p);
  if (
    !date ||
    p.isTwoWay ||
    p.injury ||
    !care ||
    !last ||
    !Number.isInteger(years) ||
    (years ?? 0) < 3 ||
    (p.minuteCapGames ?? 0) <= 0 ||
    care.remaining <= 0 ||
    !Number.isInteger(last.gamesMissed) ||
    last.gamesMissed < 10 ||
    (date.slice(5) >= '03-29' && date.slice(5) < '10-25') ||
    (p.lastPlayedDate ?? '') >= last.date
  )
    return;
  const elapsed = (Date.parse(date) - Date.parse(last.date)) / 86400000;
  if (!Number.isFinite(elapsed) || elapsed < 0 || elapsed > 10) return;
  if (care.assignment === last.date) return { reason: '이번 부상의 복귀전 동의는 이미 사용했습니다.' };
  if (
    care.risk > 0 ||
    last.rehabProtocol === 'accelerated' ||
    p.loadManagement === 'rest_next' ||
    p.loadManagement === 'rest_b2b' ||
    (p.fatigue ?? 0) > 65
  )
    return { reason: '선수협회가 조기 복귀 또는 휴식이 필요한 상태에서 추가 출전을 승인하지 않았습니다.' };
  const h = p.developmentProfile?.hidden;
  const willingness =
    0.4 +
    Math.min(0.34, last.gamesMissed / 105) +
    0.24 * ((h?.work ?? 0.5) - (h?.ego ?? 0.5)) +
    Math.min(0.18, ((p.morale ?? 55) - 55) / 180);
  if (p.roleSatisfaction === 'trade_request' || roll(p.id + '/rehab/' + last.date) > willingness)
    return { reason: '선수가 산하팀 복귀전에 동의하지 않았습니다.' };
  return { consent: { cleared: last.date, missed: last.gamesMissed, player: date, association: date } };
}

export function assignmentBlock(p: Player, date?: string) {
  // 게임의 마지막 산하팀 경기 종료 후부터 다음 서머리그 배정까지는 보낼 곳이 없다.
  if (date && date.slice(5) >= '03-29' && date.slice(5) < '06-30')
    return '이번 시즌 G리그 일정이 끝났습니다. 다음 서머리그부터 다시 배정할 수 있습니다.';
  if (p.isTwoWay) return;
  const years = assignmentService(p);
  if (years == null || !Number.isInteger(years) || years < 0)
    return '인정 경력 기록이 없어 파견 자격을 확인할 수 없습니다.';
  if (years > 2) {
    const response = rehabDecision(p, date);
    if (!response?.consent)
      return response?.reason ?? '인정 경력 3년 이상은 선수와 선수협회의 서면 동의가 필요합니다.';
  }
}

export function activeAssignment(t: Team, p: Player) {
  return t.affiliateLog?.entries.findLast((v) => v.playerId === p.id && !v.closed);
}

export function sendDown(t: Team, p: Player, date?: string) {
  if (p.gLeagueAssigned || assignmentBlock(p, date)) return;
  const consent = rehabDecision(p, date)?.consent;
  if (consent && p.recovery) p.recovery = { ...p.recovery, assignment: consent.cleared };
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
    ...(consent ? { rehab: consent } : {}),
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
