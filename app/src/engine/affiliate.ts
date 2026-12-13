import { roll } from './playerGrowth';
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
function developmentLoan(t: Team, round: number, depth: number, games: Usage) {
  if (round < 8 || round > 32 || round % 4 !== 0 || t.wins + t.losses < 10 || depth < 12) return;
  if (t.players.some((p) => !p.isTwoWay && p.gLeagueAssigned)) return;
  let choice: Player | undefined;
  let least = Infinity;
  for (const p of t.players) {
    const pro = p.serviceRecord?.total ?? p.rookieMeta?.yearsPro;
    if (
      p.isTwoWay ||
      p.age > 23 ||
      pro == null ||
      pro > 2 ||
      p.ovr > 73 ||
      p.gLeagueStats?.gp ||
      p.gLeagueAdaptationGames ||
      p.injury ||
      p.minuteCapGames ||
      (p.loadManagement && p.loadManagement !== 'normal') ||
      t.starterIds?.includes(p.id) ||
      t.minutePlan?.[p.id]
    )
      continue;
    const row = games[p.id];
    if (row && (row.starts || row.min >= 8 * Math.max(1, row.gp))) continue;
    const time = row?.min ?? 0;
    if (!choice || time < least || (time === least && p.id < choice.id)) {
      choice = p;
      least = time;
    }
  }
  if (choice) {
    choice.gLeagueAssigned = true;
    choice.gLeagueAdaptationGames = 0;
  }
}

export function affiliateDay(
  teams: Team[],
  day: string,
  year: number,
  user: string | null,
  market: FreeAgent[] = [],
  games?: Usage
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
    for (const p of t.players) play(p, day, year, round);
    if (t.id === user) continue;
    t.affiliateReviewDate = day;
    const depth = t.players.filter(
      (p) => !p.isTwoWay && !p.injury && !p.gLeagueAssigned && p.loadManagement !== 'rest_next'
    ).length;
    const available = t.players.filter(
      (p) => !p.injury && !p.gLeagueAssigned && (!p.isTwoWay || (p.twoWayGames ?? 0) < 50)
    ).length;
    for (const p of t.players) {
      if (p.injury && round !== scheduleSize) continue;
      if (p.gLeagueAssigned) {
        const st = p.gLeagueStats;
        if (
          round === scheduleSize ||
          available < 10 ||
          (!p.isTwoWay && (!games || depth < 10 || (st && (st.gp >= 16 || (st.gp >= 10 && st.ppg >= 17))))) ||
          (p.isTwoWay && st && st.gp >= 12 && st.ppg >= 15 && round % 4 === 0)
        ) {
          p.gLeagueAssigned = false;
          p.gLeagueAdaptationGames = 3;
        }
      } else if (
        p.isTwoWay &&
        available >= 13 &&
        round <= 32 &&
        p.age <= 24 &&
        !p.gLeagueStats?.gp &&
        p.ovr <= 72 &&
        (p.twoWayGames ?? 0) < 6 &&
        roll(t.id + day + p.id) < 0.21
      ) {
        p.gLeagueAssigned = true;
        p.gLeagueAdaptationGames = 0;
      }
    }
    if (games) developmentLoan(t, round, depth, games);
  }
}

export function affiliateRange(t: Team, prev: string, current: string) {
  for (let d = addDaysIso(prev, 1); d <= current; d = addDaysIso(d, 1)) {
    const year = Number(d.slice(0, 4)) - Number(d.slice(5, 7) < '07');
    affiliateDay([t], d, year, t.id);
  }
}
