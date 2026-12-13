import type { GameResult, LivePlayerState, LiveMatchState, PlayoffSeries } from '../types/game';

export type SeriesPlan = {
  game: number;
  clubs: Record<
    string,
    {
      losses: number;
      seen: number;
      ppg: number;
      leader?: string;
      name?: string;
      automatic: string | null;
      override?: string | null;
      pressures: number;
    }
  >;
};

function scout(games: GameResult[], id: string, opponents: LivePlayerState[], losses: number) {
  const eligible = new Set(opponents.map((p) => p.playerId));
  const totals = new Map<string, { id: string; name: string; points: number; seen: number }>();
  for (const g of games) {
    const box = g.homeTeamId === id ? g.awayBox : g.awayTeamId === id ? g.homeBox : [];
    for (const p of box) {
      if (!eligible.has(p.playerId) || p.min <= 0) continue;
      const row = totals.get(p.playerId) ?? { id: p.playerId, name: p.name, points: 0, seen: 0 };
      row.points += p.pts;
      row.seen++;
      totals.set(p.playerId, row);
    }
  }
  // 결장 한 경기로 분석 전체를 무효화하지 않고 시리즈 누적 득점을 먼저 본다.
  const leader = [...totals.values()].sort((a, b) => b.points - a.points || a.id.localeCompare(b.id))[0];
  const seen = leader?.seen ?? 0;
  const ppg = leader ? Math.round((10 * leader.points) / seen) / 10 : 0;
  const switchPlan = losses >= 2 ? ppg >= 16 : ppg >= (seen >= 2 ? 27 : 32);
  return {
    losses,
    seen,
    ppg,
    leader: leader?.id,
    name: leader?.name,
    automatic: leader && switchPlan ? leader.id : null,
    pressures: 0,
  };
}

export function studySeries(live: LiveMatchState, s: PlayoffSeries): SeriesPlan {
  const prior = s.games ?? (s.lastGame ? [s.lastGame] : []);
  const losses = (id: string) => (id === s.highSeedId ? s.lowWins : s.highWins);
  return {
    game: s.highWins + s.lowWins + 1,
    clubs: {
      [live.homeTeamId]: scout(prior, live.homeTeamId, live.awayPlayers, losses(live.homeTeamId)),
      [live.awayTeamId]: scout(prior, live.awayTeamId, live.homePlayers, losses(live.awayTeamId)),
    },
  };
}

export function markFor(s: Pick<LiveMatchState, 'seriesPlan'>, id: string) {
  const item = s.seriesPlan?.clubs[id];
  return item?.override === undefined ? (item?.automatic ?? null) : item.override;
}
export function setMarker(s: LiveMatchState, request: string | null) {
  const entry = s.seriesPlan?.clubs[s.userTeamId];
  if (!entry || s.status === 'finished') return;
  if (request === 'auto') {
    delete entry.override;
    return;
  }
  const players = s.homeTeamId === s.userTeamId ? s.awayPlayers : s.homePlayers;
  if (request === null || players.some((p) => p.playerId === request && p.fouls < 6))
    entry.override = request;
}
export function pressure(s: LiveMatchState, defense: string, att: LivePlayerState[], def: LivePlayerState[]) {
  const target = markFor(s, defense);
  const player = target && att.find((p) => p.playerId === target && p.onCourt && p.fouls < 6);
  if (!player || def.length !== 5) return null;
  const key = /C|PF/.test(player.pos) ? 'paint' : 'perimeter';
  const score =
    def.reduce(
      (v, p) => v + ((p.shotProfile?.[key] ?? 65) + p.ratings.def) / 2 - Math.max(0, 60 - p.stamina) * 0.55,
      0
    ) / 5;
  const force = Math.max(0.48, Math.min(1.2, (score - 41) / 32));
  const pass = Math.max(0, Math.min(1, ((player.shotProfile?.pass ?? 65) - 60) / 32));
  return { target: player.playerId, force, opening: 0.004 + 0.008 * pass };
}

export const closingUse = (s: LiveMatchState, clutch: number) =>
  s.seriesPlan?.game === 7 && s.quarter >= 4 && s.clockSec <= 300 && clutch >= 80 ? 1.15 : 1;
