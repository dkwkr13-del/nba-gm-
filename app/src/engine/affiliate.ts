import { roll } from './playerGrowth';
import {
  activeAssignment,
  assignmentYear,
  assignmentBlock,
  assignmentService,
  earnedLook,
  rehabDecision,
  sendDown,
  recall,
} from './affiliateRecord';
import type { Team, Player, FreeAgent, PlayerSeasonStats } from '../types/game';
import { addDaysIso } from '../utils/format';

export const scheduleSize = 50;
// 10월 하순부터 3월 말까지 50경기를 균등 배치한다. 두 날짜 사이를 하루씩 넘겨도 결과가 같다.
export function affiliateIndex(date: string, year: number) {
  const start = Date.parse(year + '-10-25'),
    end = Date.parse(year + 1 + '-03-29'),
    day = Date.parse(date);
  if (day < start || day > end) return 0;
  const rounds = (d: number) => Math.floor(((d - start) * (scheduleSize - 1)) / (end - start)) + 1;
  return day === start || rounds(day) > rounds(day - 86400000) ? rounds(day) : 0;
}

export const waitGames = [1, 2, 3, 5];

// 이미 끝난 회차와 개인의 이번 시즌 경기를 모두 제외한다. 리그 마지막 날의 자동 복귀가 우선한다.
export function gamesLeft(date: string, year: number) {
  const start = Date.parse(year + '-10-25'),
    end = Date.parse(year + 1 + '-03-29'),
    d = Date.parse(date);
  if (!Number.isFinite(d) || d >= end) return 0;
  if (d < start) return scheduleSize;
  return scheduleSize - 1 - Math.floor(((d - start) * (scheduleSize - 1)) / (end - start));
}

export function setRecallPlan(
  t: Team,
  date: string,
  id: string,
  index: number,
  seenGames: number,
  additional: number
) {
  const log = t.affiliateLog;
  const line = log?.entries[index];
  const p = t.players.find((v) => v.id === id);
  if (
    !log ||
    !line ||
    !Number.isInteger(index) ||
    !p?.gLeagueAssigned ||
    log.year !== assignmentYear(date) ||
    line.rehab ||
    line.closed ||
    line.opened > date ||
    line !== activeAssignment(t, p) ||
    line.games !== seenGames ||
    (additional !== 0 && !waitGames.includes(additional)) ||
    additional > gamesLeft(date, log.year) ||
    additional + (p.gLeagueStats?.gp ?? 0) > scheduleSize
  )
    return;
  const updated = { ...line, returnAt: additional ? line.games + additional : undefined };
  return { ...t, affiliateLog: { ...log, entries: log.entries.map((v) => (v === line ? updated : v)) } };
}

type GStats = NonNullable<Player['gLeagueStats']>;
const one = (x: number) => Math.round(x * 10) / 10;
type AffiliatePlayer = Pick<
  Player,
  | 'gLeagueAssigned'
  | 'lastPlayedDate'
  | 'injury'
  | 'id'
  | 'pos'
  | 'ovr'
  | 'gLeagueStats'
  | 'ratings'
  | 'minuteCapGames'
  | 'loadManagement'
>;
function play(p: AffiliatePlayer, date: string, year: number, round: number) {
  if (!p.gLeagueAssigned || p.injury || p.lastPlayedDate === date) return;
  const old = p.gLeagueStats;
  const prev: GStats =
    old && (!old.year || old.year === year)
      ? old
      : { gp: 0, mpg: 0, ppg: 0, rpg: 0, apg: 0, fgPct: 0, nbaAdjPpg: 0 };
  if (prev.gp >= scheduleSize || (prev.last ?? '') >= date) return;
  const noise = (tag: string) => roll(p.id + '/affiliate/' + date + '/' + tag) - 0.5;
  const min = Math.max(
    12,
    Math.min(
      p.minuteCapGames || p.loadManagement === 'minutes_cap' ? 24 : 36,
      Math.round(27 + (p.ovr - 68) * 0.85 + noise('time') * 10)
    )
  );
  const rate = min / 29;
  const pts = Math.max(
    1,
    Math.round(rate * (12 + (p.ovr - 70) * 1.15 + (p.ratings.off - 70) * 0.25 + noise('pts') * 16))
  );
  const reb = Math.max(
    0,
    Math.round(
      rate *
        ((p.pos.includes('C') ? 8.8 : p.pos.includes('F') ? 6.4 : 4.1) +
          (p.ratings.ath - 74) * 0.08 +
          noise('reb') * 7)
    )
  );
  const ast = Math.max(
    0,
    Math.round(
      rate *
        ((p.pos.includes('PG') ? 6.8 : p.pos.includes('G') ? 4.4 : 2.6) +
          (p.ratings.ply - 74) * 0.1 +
          noise('ast') * 6)
    )
  );
  const fg = Math.max(14, Math.min(85, 44.5 + (p.ratings.sht - 72) * 0.32 + noise('shot') * 38));
  const gp = prev.gp + 1;
  const avg = (v: number, old: number) => one((old * prev.gp + v) / gp);
  const ppg = avg(pts, prev.ppg);
  p.gLeagueStats = {
    year,
    last: date,
    gp,
    mpg: avg(min, prev.mpg ?? 24),
    ppg,
    rpg: avg(reb, prev.rpg),
    apg: avg(ast, prev.apg),
    fgPct: avg(fg, prev.fgPct),
    nbaAdjPpg: one(ppg * 0.6),
    recent: [{ date, round, min, pts, reb, ast }, ...(prev.recent ?? [])].slice(0, 5),
  };
}

type Usage = Record<string, Pick<PlayerSeasonStats, 'gp' | 'min' | 'starts'>>;

// 본팀에서 기회가 적은 어린 정규 계약자에게만 짧은 실전 기회를 준다.
// 현재 시즌 출장과 연령·경력으로 고르며 원지명 순번이나 숨은 성장 상한은 참조하지 않는다.
function developmentLoan(t: Team, day: string, round: number, depth: number, games: Usage) {
  const played = t.wins + t.losses;
  if (round < 4 || round > 47 || played < 10 || depth < 11) return;
  if (t.players.filter((p) => !p.isTwoWay && p.gLeagueAssigned).length >= 2) return;
  let choice: Player | undefined;
  let least = Infinity;
  for (const p of t.players) {
    if (
      p.gLeagueAssigned ||
      p.isTwoWay ||
      (assignmentService(p) ?? 3) > 2 ||
      (p.age > 24 && (played < 20 || (assignmentService(p) ?? 3) > 1)) ||
      p.ovr > 78 ||
      p.injury ||
      p.minuteCapGames ||
      p.lastPlayedDate === day ||
      (p.gLeagueStats?.gp ?? 0) >= 22 ||
      (p.loadManagement && p.loadManagement !== 'normal') ||
      t.starterIds?.includes(p.id) ||
      t.minutePlan?.[p.id] ||
      assignmentBlock(p, day)
    )
      continue;
    const row = games[p.id];
    // 일시적인 대체 선발과 고정 출전을 구분한다. 경기당 시간과 결장을 포함한 팀 경기당 시간을 함께 본다.
    if (
      row &&
      ((row.starts ?? 0) > Math.floor(played / 10) ||
        row.min >= 17 * Math.max(1, row.gp) ||
        (row.min >= 12 * Math.max(1, row.gp) && row.min >= 10 * played))
    )
      continue;
    const last = t.affiliateLog?.entries.findLast((v) => v.playerId === p.id)?.closed;
    if (last && addDaysIso(last, 6) > day) continue;
    const time = (row?.min ?? 0) + 4 * (p.gLeagueStats?.gp ?? 0);
    if (!choice || time < least || (time === least && p.id < choice.id)) {
      choice = p;
      least = time;
    }
  }
  if (choice) sendDown(t, choice, day);
}

function stintDone(t: Team, p: Player, games: Usage) {
  const run = activeAssignment(t, p);
  if (!run) return true;
  if (!run.games) return false;
  const line = games[p.id];
  // 1군에서도 뛰는 교대 선수는 실전 한 경기만 보충한다. 같은 날 1군에서 뛴 날은 세지 않는다.
  if (line && line.gp >= 4 && line.min >= line.gp * 8) return true;
  const target = 1 + Math.floor(3 * roll(p.id + '/stint/' + run.opened));
  return run.games >= target || (p.gLeagueStats?.ppg ?? 0) >= 19 || (p.gLeagueStats?.gp ?? 0) >= 22;
}

export function affiliateDay(
  teams: Team[],
  day: string,
  year: number,
  user: string | null,
  market: FreeAgent[] = [],
  games?: Usage,
  notify?: (player: Player, note: '복귀전 완료' | '치료 복귀' | '예약 소집' | '예약 전 일정 종료') => void
) {
  const round = affiliateIndex(day, year);
  if (!round) return;
  for (const f of market) {
    if (f.affiliate?.year !== year) continue;
    const candidate = { ...f, injury: f.injury ?? null, id: f.careerId ?? f.id, gLeagueAssigned: true };
    play(candidate, day, year, round);
    f.gLeagueStats = candidate.gLeagueStats;
  }
  for (const t of teams) {
    if (t.affiliateReviewDate && t.affiliateReviewDate >= day) continue;
    t.affiliateReviewDate = day;
    // NBA 경기 뒤 출전하지 않은 선수만 한 경기 복귀전을 치른다. 구단이 지정한 선발과 시간 계획을 우선한다.
    if (t.id !== user && games && round < scheduleSize) {
      const cleared = t.players.find(
        (p) =>
          p.recovery &&
          !p.gLeagueAssigned &&
          !t.starterIds?.includes(p.id) &&
          !t.minutePlan?.[p.id] &&
          rehabDecision(p, day)?.consent
      );
      if (
        cleared &&
        t.players.filter(
          (p) => !p.isTwoWay && !p.gLeagueAssigned && !p.injury && p.loadManagement !== 'rest_next'
        ).length >= 11
      )
        sendDown(t, cleared, day);
    }
    for (const p of t.players) {
      if (!p.gLeagueAssigned) continue;
      const spell = activeAssignment(t, p);
      if (
        spell?.rehab &&
        (p.injury ||
          (p.minuteCapGames ?? 0) <= 0 ||
          p.loadManagement === 'rest_next' ||
          p.loadManagement === 'rest_b2b')
      ) {
        recall(t, p, day, '치료 복귀');
        if (t.id === user) notify?.(p, '치료 복귀');
        continue;
      }
      const prev = p.gLeagueStats?.gp ?? 0;
      play(p, day, year, round);
      if (spell && p.gLeagueStats?.last === day && p.gLeagueStats.gp > prev) {
        spell.games++;
        if (spell.rehab) {
          p.minuteCapGames = Math.max(0, (p.minuteCapGames ?? 1) - 1);
          recall(t, p, day, '복귀전 완료');
          if (t.id === user) notify?.(p, '복귀전 완료');
          continue;
        }
        if (spell.returnAt === spell.games) {
          spell.scheduled = true;
          recall(t, p, day, '소집');
          if (t.id === user) notify?.(p, '예약 소집');
          continue;
        }
      }
      if (round === scheduleSize) {
        recall(t, p, day, '일정 종료');
        if (t.id === user && spell?.returnAt) notify?.(p, '예약 전 일정 종료');
      }
    }
    if (t.id === user || round === scheduleSize) continue;
    let depth = t.players.filter(
      (p) => !p.isTwoWay && !p.injury && !p.gLeagueAssigned && p.loadManagement !== 'rest_next'
    ).length;
    let available = t.players.filter(
      (p) => !p.injury && !p.gLeagueAssigned && (!p.isTwoWay || (p.twoWayGames ?? 0) < 50)
    ).length;
    for (const p of t.players) {
      if (p.injury) continue;
      if (p.gLeagueAssigned) {
        const st = p.gLeagueStats;
        const shortage = available < 10 || (!p.isTwoWay && depth < 10);
        const ready = p.isTwoWay ? earnedLook(st) && round % 4 === 0 : !games || stintDone(t, p, games);
        if (shortage || ready) {
          recall(t, p, day, shortage ? '결원' : '소집');
          if (!p.isTwoWay) depth++;
          if (!p.isTwoWay || (p.twoWayGames ?? 0) < 50) available++;
        }
      } else if (
        p.isTwoWay &&
        available >= 13 &&
        round <= 32 &&
        p.age <= 24 &&
        (p.gLeagueStats?.gp ?? 0) < 8 &&
        !t.affiliateLog?.entries.some((v) => v.playerId === p.id && v.kind === 'twoWay') &&
        p.ovr <= 72 &&
        (p.twoWayGames ?? 0) < 6 &&
        roll(t.id + day + p.id) < 0.21
      ) {
        sendDown(t, p, day);
        available--;
      }
    }
    if (games) developmentLoan(t, day, round, depth, games);
  }
}

export function affiliateRange(t: Team, prev: string, current: string) {
  for (let d = addDaysIso(prev, 1); d <= current; d = addDaysIso(d, 1)) {
    const year = Number(d.slice(0, 4)) - Number(d.slice(5, 7) < '07');
    affiliateDay([t], d, year, t.id);
  }
}
