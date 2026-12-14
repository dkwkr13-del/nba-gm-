import type { GameStore } from '../store/gameStore';
import type { DraftRight, Player, PlayerSeasonStats } from '../types/game';

export interface ProSeason {
  year: number;
  teams: string[];
  gp: number;
  starts?: number;
  minutes: number;
  points: number;
  rebounds: number;
  assists: number;
  live?: boolean;
}

export const proStatus = {
  standard: '정규 계약',
  twoWay: '투웨이',
  free: 'FA',
  waivers: '웨이버 심사',
  buyout: '바이아웃 FA',
  rights: '해외 보유권',
  retired: '은퇴',
  unlisted: '거취 미확인',
} as const;

export interface Journey {
  status: keyof typeof proStatus;
  club?: string;
  playerId?: string;
  gp: number;
  points: number;
  seasons: ProSeason[];
  rings: number;
  allStar: number;
  retired?: string;
  affiliate?: { year?: number; assigned: boolean; gp: number; points: number };
  foreign?: DraftRight['reports'];
}

type League = Pick<
  GameStore,
  | 'seasonStartYear'
  | 'seasonHistory'
  | 'careerStats'
  | 'playerStats'
  | 'teams'
  | 'freeAgents'
  | 'deadlineMarket'
>;

// 방출 직후 48시간과 바이아웃 시장에서는 어느 로스터나 일반 FA 명단에도 없을 수 있다.
export function pendingPros(market: League['deadlineMarket']) {
  const players = new Map<string, { status: 'waivers' | 'buyout'; player: Player }>();
  for (const row of market?.buyoutMarket ?? [])
    if (row.status === 'available') players.set(row.player.id, { player: row.player, status: 'buyout' });
  for (const row of market?.waiverWire ?? [])
    if (row.status === 'on_waivers') players.set(row.player.id, { player: row.player, status: 'waivers' });
  return [...players.values()];
}

// 시즌 결산에서 마지막 구단은 출전 기록이 없는 신인의 소속을 복원하는 데만 쓴다.
// FA 계약권을 계산하는 시장의 prevTeamId는 변경하지 않는다.
export function departedPros(s: Pick<League, 'deadlineMarket' | 'freeAgents'>) {
  const teams = new Map<string, string>();
  for (const row of s.deadlineMarket?.waiverWire ?? []) {
    if (!teams.has(row.player.id)) teams.set(row.player.id, row.waivedByTeamId);
  }
  for (const row of s.deadlineMarket?.buyoutMarket ?? []) {
    if (row.status === 'available') teams.set(row.player.id, row.prevTeamId);
  }
  return [
    ...s.freeAgents.map((f) => {
      const club = teams.get(f.careerId ?? f.rookieMeta?.careerId ?? f.id);
      return club ? { ...f, prevTeamId: club } : f;
    }),
    ...pendingPros(s.deadlineMarket).map(({ player }) => ({
      ...player,
      careerId: player.id,
      prevTeamId: teams.get(player.id),
    })),
  ];
}

export function proSeason(stats: PlayerSeasonStats, year: number): ProSeason {
  return {
    year,
    teams: stats.stints?.length ? stats.stints.map((stint) => stint.teamId) : [stats.teamId],
    gp: stats.gp,
    starts: stats.starts,
    minutes: stats.min,
    points: stats.pts,
    rebounds: stats.reb,
    assists: stats.ast,
  };
}

// 공개 출전 기록만 연결한다. 동명이인, 미출전과 과거 저장의 누락은 추측하지 않는다.
export function journeyIndex(s: League): Map<string, Journey> {
  const index = new Map<string, Journey>();
  const closed = s.seasonHistory.some((h) => h.seasonStartYear === s.seasonStartYear);
  const retired = new Map(
    s.seasonHistory.flatMap((h) => (h.retirements ?? []).map((p) => [p.id, h.season] as const))
  );
  function add(
    id: string,
    playerId: string,
    status: Journey['status'],
    club?: string,
    farm?: Player['gLeagueStats'],
    assigned = false
  ) {
    const c = s.careerStats[playerId];
    const departed = c?.retiredSeason ?? retired.get(playerId);
    const seasons = [...(c?.route ?? [])].reverse();
    const live = s.playerStats[playerId];
    const row: Journey = {
      playerId,
      club,
      status: departed ? 'retired' : status,
      retired: departed,
      gp: c?.gp ?? 0,
      points: c?.pts ?? 0,
      rings: c?.championships ?? 0,
      allStar: c?.allStarSelections ?? 0,
      seasons,
    };
    if (!closed && !departed && live?.gp > 0 && !seasons.some((v) => v.year === s.seasonStartYear)) {
      seasons.unshift({ ...proSeason(live, s.seasonStartYear), live: true });
      row.gp += live.gp;
      row.points += live.pts;
    }
    if (farm?.gp || assigned)
      row.affiliate = { year: farm?.year, assigned, gp: farm?.gp ?? 0, points: farm?.ppg ?? 0 };
    index.set(id, row);
  }
  for (const c of Object.values(s.careerStats)) {
    if (c.prospectId) add(c.prospectId, c.playerId, 'unlisted');
  }
  if (!closed)
    for (const line of Object.values(s.playerStats)) {
      if (line.prospectId && !index.has(line.prospectId)) add(line.prospectId, line.playerId, 'unlisted');
    }
  for (const { status, player } of pendingPros(s.deadlineMarket)) {
    if (player.rookieMeta?.prospectId)
      add(player.rookieMeta.prospectId, player.id, status, undefined, player.gLeagueStats);
  }
  for (const f of s.freeAgents) {
    if (f.rookieMeta?.prospectId)
      add(
        f.rookieMeta.prospectId,
        f.careerId ?? f.rookieMeta.careerId ?? f.id,
        'free',
        undefined,
        f.gLeagueStats
      );
  }
  for (const team of s.teams) {
    for (const right of team.draftRights ?? []) {
      index.set(right.prospect.id, {
        status: 'rights',
        club: team.id,
        gp: 0,
        points: 0,
        rings: 0,
        allStar: 0,
        seasons: [],
        foreign: right.reports.map((r) => ({ ...r })),
      });
    }
    for (const p of team.players) {
      if (p.rookieMeta?.prospectId)
        add(
          p.rookieMeta.prospectId,
          p.id,
          p.isTwoWay ? 'twoWay' : 'standard',
          team.id,
          p.gLeagueStats,
          p.gLeagueAssigned
        );
    }
  }
  return index;
}
