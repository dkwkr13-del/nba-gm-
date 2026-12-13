import type {
  DraftProspect,
  GameResult,
  LiveMatchState,
  LiveShotPoint,
  OffseasonState,
  Player,
  PlayerBoxLine,
  ScoutingState,
  Team,
} from '../types/game';
import { positionGroup, profileOf, publicRank } from './draftIntel';
import { applyRecruitInfo } from './draftNight';
import { prospectToPlayer } from './offseasonEngine';
import { detailFor, roll } from './playerGrowth';
import { createLiveMatchSession, liveMatchToGameResult, simLiveToEnd } from './liveMatchEngine';
import type { OptionVotes } from './rookieOptions';

export type InvitationRole = 'start' | 'rotation' | 'reserve';
export const roles = { start: '선발 경쟁', rotation: '주요 교체', reserve: '벤치 실험' };
export const roleMinutes = { start: 30, rotation: 21, reserve: 12 };
export const MAX_INVITES = 4;
export interface Invitation {
  team: string;
  role: InvitationRole;
  fit: number;
  contact: boolean;
  hour: number;
}
export interface UdfaRecruitmentState {
  hour: number;
  bids: Record<string, Invitation[]>;
  winners: Record<string, string>;
  reasons: Record<string, string>;
}
export type SummerContract = 'standard' | 'twoWay' | 'camp';
export const contractNames = { standard: '정규 계약', twoWay: '투웨이', camp: '캠프 비보장' };
export type SummerMember = {
  player: Player;
  origin: 'invite' | 'rookie' | 'sophomore' | 'twoWay' | 'guest';
  role: InvitationRole | 'rest';
  promised?: InvitationRole;
  outUntil?: number;
};
export interface SummerGame extends GameResult {
  round: number;
  shots: LiveShotPoint[];
}
export interface SummerLeagueState {
  seed: string;
  year: number;
  user: string;
  phase: 'invites' | 'options' | 'games' | 'priority' | 'complete';
  market: UdfaRecruitmentState;
  votes: OptionVotes;
  /** undefined는 선택 전, 빈 배열은 모든 예약을 취소한 상태다. */
  arrivalOrder?: string[];
  arrivals?: import('./draftStash').ArrivalReceipt[];
  squads: Record<string, SummerMember[]>;
  games: SummerGame[];
  round: number;
  bracket: string[];
  mvp?: string;
  events: { round: number; team: string; playerId: string; message: string }[];
  hours: number;
  offers: Record<string, SummerContract>;
  responses: Record<string, string>;
  resolved: Record<string, SummerContract | 'pass' | 'released' | 'affiliate'>;
  camp: Record<string, Player[]>;
  affiliate: Record<string, { id: string; name: string; bonus: number }[]>;
  interest: Record<string, string[]>;
}

export function newSummer(off: OffseasonState, user: string): SummerLeagueState {
  const seed =
    (off.selections[0]?.prospect.classSeed ?? off.availableProspects[0]?.classSeed ?? 'legacy') +
    '/' +
    off.draftYear +
    '/sl';
  return {
    year: off.draftYear,
    seed,
    user,
    phase: 'invites',
    market: { hour: 0, bids: {}, winners: {}, reasons: {} },
    votes: {},
    squads: {},
    games: [],
    round: 0,
    bracket: [],
    events: [],
    hours: 0,
    offers: {},
    responses: {},
    resolved: {},
    camp: {},
    affiliate: {},
    interest: {},
  };
}

export const vacancies = (t: Team, p: { pos: string }) =>
  Math.max(0, 6 - t.players.filter((v) => !v.isExpiring && positionGroup(v) === positionGroup(p)).length);
export function invitations(s: SummerLeagueState, team: string) {
  return Object.keys(s.market.bids).filter(
    (id) =>
      s.market.winners[id] === team ||
      (!s.market.winners[id] && s.market.bids[id].some((b) => b.team === team))
  );
}

function invite(
  s: SummerLeagueState,
  t: Team,
  p: DraftProspect,
  role: InvitationRole,
  scouting: ScoutingState | null
) {
  const m = s.market;
  if (
    s.phase !== 'invites' ||
    m.winners[p.id] ||
    m.bids[p.id]?.some((b) => b.team === t.id) ||
    invitations(s, t.id).length >= MAX_INVITES
  )
    return;
  const contact =
    t.id === s.user ? !!scouting?.reports[p.id]?.workout : !!scouting?.aiWorkouts?.[p.id]?.includes(t.id);
  const bid = { team: t.id, role, fit: vacancies(t, p), contact, hour: m.hour };
  (m.bids[p.id] ??= []).push(bid);
}
export function userInvite(
  s: SummerLeagueState,
  t: Team,
  p: DraftProspect,
  role: InvitationRole | null,
  scouting: ScoutingState | null
) {
  if (s.phase !== 'invites' || s.user !== t.id || s.market.winners[p.id]) return;
  const bids = s.market.bids[p.id] ?? [];
  if (!bids.some((b) => b.team === t.id) && invitations(s, t.id).length >= MAX_INVITES)
    throw new Error('초청은 네 자리까지입니다. 대기 중인 제안을 철회할 수 있습니다.');
  if (
    role === 'start' &&
    invitations(s, t.id).filter(
      (id) => id !== p.id && s.market.bids[id].some((b) => b.team === t.id && b.role === 'start')
    ).length >= 2
  )
    throw new Error('선발 경쟁 제안은 두 명까지 가능합니다.');
  s.market.bids[p.id] = bids.filter((b) => b.team !== t.id);
  if (role) invite(s, t, p, role, scouting);
}

// 영입 담당자는 공개 순위와 실제 면담을 사용하고 선수 본인만 희망 역할과 성향을 고려한다.
export function nextInviteWindow(
  s: SummerLeagueState,
  teams: Team[],
  pool: DraftProspect[],
  scouting: ScoutingState | null,
  delegate = false
) {
  if (s.phase !== 'invites') return;
  const m = s.market,
    key = s.seed + '/invite/' + m.hour + '/';
  for (const t of teams) {
    if (t.id === s.user && !delegate) continue;
    const left = MAX_INVITES - invitations(s, t.id).length;
    if (!left) continue;
    const choices = pool
      .filter((p) => !m.winners[p.id] && !m.bids[p.id]?.some((b) => b.team === t.id))
      .map((p) => {
        const workout = scouting?.aiWorkouts?.[p.id]?.includes(t.id);
        const rank = publicRank(p, scouting?.reports[p.id]);
        const board = t.id === s.user ? (scouting?.bigBoardIds.indexOf(p.id) ?? -1) : -1;
        return {
          p,
          score:
            -rank * 0.46 +
            vacancies(t, p) * 2 +
            (workout ? 8 : 0) +
            (board >= 0 ? 15 : 0) +
            roll(key + t.id + '/' + p.id) * 20,
        };
      })
      .sort((a, b) => b.score - a.score);
    const count = Math.min(left, m.hour === 18 ? 4 : m.hour === 0 ? 2 : 1);
    let starters = invitations(s, t.id).filter((id) =>
      s.market.bids[id].some((b) => b.team === t.id && b.role === 'start')
    ).length;
    for (const { p } of choices.slice(0, count)) {
      const role =
        starters < 2 && roll(key + t.id + p.id + '/role') < 0.45
          ? 'start'
          : vacancies(t, p) > 0
            ? 'rotation'
            : 'reserve';
      if (role === 'start') starters++;
      invite(s, t, p, role, scouting);
    }
  }
  m.hour += 6;
  const clubs = new Map(teams.map((t) => [t.id, t]));
  for (const p of pool) {
    const bids = m.bids[p.id];
    if (!bids?.length || m.winners[p.id]) continue;
    const deadline = 6 * (1 + Math.floor(roll(s.seed + '/decision/' + p.id) * 4));
    if (m.hour < deadline && (bids.length < 4 || m.hour === 6)) continue;
    const h = profileOf(p).hidden;
    const score = (b: Invitation) => {
      const club = clubs.get(b.team)!;
      const trust = (b.contact ? 5 : 0) * (1 + h.loyalty);
      const fit = b.fit * (1.3 + h.patience);
      const opportunity = roleMinutes[b.role] * (0.4 + h.ego * 0.42);
      const support = ((club.coach.rating ?? 72) - 70) * 0.11 + (/Rebuild/i.test(club.gm.direction) ? 2 : 0);
      return trust + fit + opportunity + support + roll(s.seed + p.id + b.team) * 8;
    };
    const win = [...bids].sort((a, b) => score(b) - score(a) || a.team.localeCompare(b.team))[0];
    m.winners[p.id] = win.team;
    m.reasons[p.id] =
      roles[win.role] +
      ' · ' +
      roleMinutes[win.role] +
      '분 전망' +
      (win.contact ? ' · 워크아웃 신뢰' : win.fit >= 2 ? ' · 포지션 공백' : ' · 육성 환경');
  }
  if (m.hour === 24) s.phase = 'options';
}

export function freeRookie(p: DraftProspect, year: number, scouting: ScoutingState | null): Player {
  const id = 'udfa-' + year + '-' + p.id;
  const pl = prospectToPlayer(p, 'SL', 0, year, 0, 'two_way');
  pl.id = id;
  pl.rookieMeta!.careerId = id;
  if (scouting) applyRecruitInfo(pl, p, scouting, year + '-06-25');
  return {
    ...pl,
    contract: '서머리그 초청',
    isTwoWay: false,
    contractEndYear: undefined,
    contractHistory: [],
  };
}

function guest(s: SummerLeagueState, t: Team, n: number): SummerMember {
  const id = 'reserve-' + s.year + '-' + t.id + '-' + n,
    skill = 57 + Math.floor(roll(id) * 7);
  return {
    origin: 'guest',
    role: 'reserve',
    player: {
      id,
      name: '연습 선수 ' + (n + 1),
      pos: ['PG', 'SG', 'SF', 'PF', 'C'][n % 5],
      age: 23,
      salary: 0,
      contract: '대회 한정',
      draft: '-',
      isTwoWay: false,
      isExpiring: false,
      ovr: skill,
      ratings: { off: skill, def: skill, sht: skill, ath: skill, iq: skill, ply: skill },
      injury: null,
    },
  };
}

export function buildSummerTeams(
  s: SummerLeagueState,
  teams: Team[],
  pool: DraftProspect[],
  scouting: ScoutingState | null
) {
  if (s.phase !== 'options') return;
  for (const t of teams) {
    const entries: SummerMember[] = pool
      .filter((p) => s.market.winners[p.id] === t.id)
      .map((p) => {
        const role = s.market.bids[p.id].find((b) => b.team === t.id)!.role;
        return { player: freeRookie(p, s.year, scouting), origin: 'invite', role, promised: role };
      });
    const young = t.players
      .flatMap((p) => {
        const entry =
          p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear ?? Number(p.draft.match(/\d{4}/)?.[0]);
        const origin =
          entry === s.year
            ? 'rookie'
            : p.isTwoWay
              ? 'twoWay'
              : entry === s.year - 1 && p.ovr < 76
                ? 'sophomore'
                : undefined;
        return origin ? [{ player: structuredClone(p), origin, role: 'rotation' } as SummerMember] : [];
      })
      .sort(
        (a, b) => Number(b.origin === 'rookie') - Number(a.origin === 'rookie') || b.player.ovr - a.player.ovr
      );
    entries.push(...young.slice(0, 12 - entries.length));
    let n = entries.filter((p) => p.role === 'start').length;
    for (const v of [...entries].sort(
      (a, b) => Number(a.origin === 'invite') - Number(b.origin === 'invite')
    )) {
      if (v.role !== 'start' && n < 5) {
        v.role = 'start';
        n++;
      }
    }
    for (let i = 0; entries.length < 10; i++) entries.push(guest(s, t, i));
    s.squads[t.id] = entries;
  }
  s.bracket = teams
    .map((t) => t.id)
    .sort((a, b) => roll(s.seed + a) - roll(s.seed + b) || a.localeCompare(b));
  s.phase = 'games';
}

export function standings(s: SummerLeagueState, through = s.round) {
  return s.bracket
    .map((id) => {
      let wins = 0,
        diff = 0,
        points = 0;
      for (const g of s.games) {
        if (g.round > through || (g.homeTeamId !== id && g.awayTeamId !== id)) continue;
        const head = g.homeTeamId === id;
        const d = (g.homeScore - g.awayScore) * (head ? 1 : -1);
        if (d > 0) wins++;
        diff += d;
        points += head ? g.homeScore : g.awayScore;
      }
      return { id, wins, diff, points };
    })
    .sort((a, b) => b.wins - a.wins || b.diff - a.diff || b.points - a.points || a.id.localeCompare(b.id));
}

export function fixtures(s: SummerLeagueState) {
  if (s.round >= 5) return [];
  const draw = [...s.bracket];
  const final = s.round === 4;
  if (final) draw.splice(0, draw.length, ...standings(s, 4).map((t) => t.id));
  else for (let i = 0; i < s.round; i++) draw.splice(1, 0, draw.pop()!);
  const games = [];
  for (let i = 0; i < draw.length / 2; i++) {
    const home = final ? draw[2 * i] : draw[i],
      away = final ? draw[2 * i + 1] : draw[draw.length - 1 - i];
    games.push({
      home,
      away,
      id: 'sl-' + s.year + '-' + (s.round + 1) + '-' + home + '-' + away,
      title: final ? (i === 0 ? '우승 결정전' : i * 2 + 1 + '위 결정전') : '예선 ' + (s.round + 1) + '차전',
    });
  }
  return games;
}

function summerTeam(s: SummerLeagueState, t: Team) {
  const squad = s.squads[t.id].filter(
    (v) => v.role !== 'rest' && (v.outUntil ?? 0) <= s.round && !v.player.injury?.gamesOut
  );
  const priority = { start: 0, rotation: 1, reserve: 2, rest: 3 };
  squad.sort(
    (a, b) =>
      priority[a.role] - priority[b.role] || Number(a.origin === 'guest') - Number(b.origin === 'guest')
  );
  for (let i = 0; squad.length < 8; i++) squad.push(guest(s, t, i + 20));
  const players = squad.map((v) => ({ ...v.player, gLeagueAssigned: false, gLeagueAdaptationGames: 0 }));
  return { ...t, players, starterIds: players.slice(0, 5).map((p) => p.id) };
}

export function openSummerGame(s: SummerLeagueState, teams: Team[], team = s.user) {
  const match = fixtures(s).find((g) => g.home === team || g.away === team);
  if (s.phase !== 'games' || !match) throw new Error('진행 가능한 경기가 없습니다.');
  const homeTeam = summerTeam(s, teams.find((v) => v.id === match.home)!);
  const awayTeam = summerTeam(s, teams.find((v) => v.id === match.away)!);
  const live = createLiveMatchSession({
    mode: 'summer',
    seed: Math.floor(roll(s.seed + match.id) * 4294967296),
    gameId: match.id,
    date: s.year + '-SL-' + (s.round + 1),
    isPreseason: true,
    isPlayoff: false,
    eventLabel: '서머리그 · ' + match.title,
    countsForStandings: false,
    homeTeam,
    awayTeam,
    userTeamId: team,
  });
  for (const [id, players] of [
    [match.home, live.homePlayers],
    [match.away, live.awayPlayers],
  ] as const) {
    for (const p of players) {
      const member = s.squads[id].find((v) => v.player.id === p.playerId);
      const role = member?.role;
      p.minuteLimit = role === 'start' ? 34 : role === 'rotation' ? 26 : 18;
      p.targetMinutes = role === 'start' ? 30 : role === 'rotation' ? 21 : 12;
    }
  }
  return live;
}

export function gameGrade(b: PlayerBoxLine) {
  return (
    Math.round(
      (b.pts * 0.8 +
        0.8 * b.reb +
        1.3 * b.ast +
        1.6 * (b.blk + b.stl) -
        (b.tov ?? 0) * 1.3 -
        0.65 * (b.fga - b.fgm) -
        0.45 * (b.fta - b.ftm)) *
        10
    ) / 10
  );
}

export function summerStats(s: SummerLeagueState, id: string) {
  const rows = s.games.flatMap((g) => {
    const box = g.homeBox.find((b) => b.playerId === id) ?? g.awayBox.find((b) => b.playerId === id);
    return box
      ? [
          {
            round: g.round,
            box,
            grade: gameGrade(box),
            opponent: g.homeBox.includes(box) ? g.awayTeamId : g.homeTeamId,
          },
        ]
      : [];
  });
  const avg = (key: 'pts' | 'ast' | 'min' | 'reb' | 'stl' | 'blk' | 'tov' | 'fgm' | 'fga' | 'tpa' | 'tpm') =>
    rows.reduce((n, r) => n + (r.box[key] ?? 0), 0) / Math.max(1, rows.length);
  const score = rows.reduce((n, r) => n + r.grade, 0) / Math.max(1, rows.length);
  const efficiency = avg('fgm') / Math.max(1, avg('fga'));
  const strength =
    avg('ast') >= 4
      ? '경기 조율'
      : avg('blk') + avg('stl') >= 2
        ? '수비와 전환'
        : avg('reb') >= 6
          ? '리바운드'
          : avg('tpm') >= 1.5
            ? '외곽 슈팅'
            : efficiency >= 0.52
              ? '마무리'
              : '활동량';
  const focus =
    avg('tov') > avg('ast') && avg('tov') >= 1
      ? '볼 핸들링'
      : avg('tpa') >= 2 && avg('tpm') < avg('tpa') * 0.32
        ? '외곽 슛'
        : efficiency < 0.43
          ? '슛 선택'
          : '대인 수비';
  const role = score >= 15 ? '선발 경쟁' : score >= 9 ? '벤치 로테이션' : 'G리그 집중 육성';
  const note =
    rows.length === 0
      ? '출전 기록이 없습니다. 다음 경기에서 역할을 시험하세요.'
      : (rows.length < 3 || avg('min') < 12 ? '표본이 작습니다. ' : '') +
        strength +
        '에서 기여했습니다. ' +
        focus +
        ' 훈련과 ' +
        role +
        '을 권합니다.';
  return {
    rows,
    gp: rows.length,
    pts: avg('pts'),
    ast: avg('ast'),
    reb: avg('reb'),
    tov: avg('tov'),
    min: avg('min'),
    efficiency,
    score,
    focus,
    role,
    note,
    strength,
  };
}

function evaluate(s: SummerLeagueState, teams: Team[]) {
  const players = Object.entries(s.squads).flatMap(([team, roster]) =>
    roster.filter((m) => m.origin !== 'guest').map((m) => ({ team, m, stats: summerStats(s, m.player.id) }))
  );
  const best = players.filter((x) => x.stats.gp >= 3).sort((a, b) => b.stats.score - a.stats.score)[0];
  s.mvp = best?.m.player.id;
  for (const { m, team, stats } of players) {
    const p = m.player;
    if (stats.gp) {
      const summer = {
        year: s.year,
        games: stats.gp,
        points: stats.rows.reduce((total, { box }) => total + box.pts, 0),
      };
      const onTeam = teams.find((t) => t.id === team)?.players.find((v) => v.id === p.id);
      for (const member of new Set([p, onTeam])) {
        if (!member) continue;
        member.summerFocus = stats.focus;
        member.developmentProfile = { ...detailFor(member), summer };
      }
    }
    const text =
      s.mvp === p.id
        ? '대회 MVP'
        : m.origin === 'invite' && stats.gp >= 2 && (stats.pts >= 16 || stats.score >= 15)
          ? '미지명 돌풍 · 정규 계약 검토'
          : p.rookieMeta && p.rookieMeta.draftPick <= 14 && stats.gp >= 3 && stats.pts < 9
            ? '상위 지명자 적응 지연 · 훈련 검토'
            : null;
    if (text) s.events.push({ round: 5, team, playerId: p.id, message: p.name + ' · ' + text });
    if (m.origin === 'invite') {
      const amount =
        stats.gp < 2 ? 0 : stats.score > 16 ? 5 : stats.score >= 11 ? 3 : stats.score >= 7 ? 1 : 0;
      const fit = (t: Team) => vacancies(t, p) + roll(s.seed + '/interest/' + p.id + t.id) * 2;
      s.interest[p.id] = teams
        .filter((t) => t.id !== team)
        .sort((a, b) => fit(b) - fit(a))
        .slice(0, amount)
        .map((t) => t.id);
    }
  }
  s.phase = 'priority';
}

function postgame(s: SummerLeagueState, g: SummerGame, team: Team, box: PlayerBoxLine[]) {
  for (const m of s.squads[team.id]) {
    const p = m.player;
    const b = box.find((r) => r.playerId === p.id);
    p.fatigue = Math.max(0, (p.fatigue ?? 0) * 0.5 - 8 + (b?.min ?? 0) * 0.8);
    if (!b || m.origin === 'guest' || m.outUntil) continue;
    const key = s.seed + '/health/' + p.id;
    // 선수당 대회 전체 기준 2%. 한 번 뽑은 평가 시점과 위험 난수는 저장 후에도 동일하다.
    const risk = 0.02 * (1.5 - detailFor(p).hidden.durability) * (0.85 + (p.fatigue ?? 0) / 100);
    if (1 + Math.floor(roll(key + '/day') * 5) !== g.round || roll(key + '/risk') >= risk) continue;
    const long = roll(key + '/duration') < 0.22;
    m.outUntil = long ? 6 : g.round + 1;
    const injury = long ? '발목 인대 손상' : '허벅지 근육 긴장';
    const games = long ? 3 + Math.floor(roll(key + '/return') * 7) : 0;
    // 신규 진단은 한 번만 기록한다. 정규시즌 결장과 부위별 재활은 개막 후의 장부에 합산한다.
    const site = long ? 'ankle' : 'thigh';
    p.injurySites = {
      ...p.injurySites,
      [site]: { cases: (p.injurySites?.[site]?.cases ?? 0) + 1, remaining: long ? 0 : 20 },
    };
    if (long) {
      p.injury = { team: team.id, site, injury, status: '개막 후 재검', severity: 'managed', gamesOut: games, baseGamesOut: games, occurred: g.date, missed: 0 };
    } else {
      p.injuryHistory = [
        { date: g.date, injury, gamesMissed: 0, rehabProtocol: 'standard' as const },
        ...(p.injuryHistory ?? []),
      ].slice(0, 12);
    }
    const held = team.players.find((v) => v.id === p.id);
    if (held) {
      held.injury = p.injury;
      held.injurySites = p.injurySites;
      held.injuryHistory = p.injuryHistory;
    }
    s.events.push({
      team: team.id,
      playerId: p.id,
      round: g.round,
      message: p.name + ' · ' + injury + ' · ' + (long ? '개막 후 ' + games + '경기 결장' : '1경기 휴식'),
    });
  }
}

// 사용자 경기와 같은 차전의 14경기를 한번에 확정한다.
export function finishSummerRound(s: SummerLeagueState, teams: Team[], live?: LiveMatchState) {
  if (s.phase !== 'games' || s.round >= 5) return;
  const draw = fixtures(s);
  if (
    live &&
    (live.committed ||
      live.mode !== 'summer' ||
      live.status !== 'finished' ||
      live.gameId !== draw.find((g) => [g.home, g.away].includes(s.user))?.id)
  )
    return;
  for (const f of draw) {
    const result =
      live?.gameId === f.id
        ? live
        : simLiveToEnd(openSummerGame(s, teams, f.home === s.user || f.away === s.user ? s.user : f.home));
    const g = { ...liveMatchToGameResult(result), round: s.round + 1, shots: result.shots };
    s.games.push(g);
    postgame(s, g, teams.find((t) => t.id === g.homeTeamId)!, g.homeBox);
    postgame(s, g, teams.find((t) => t.id === g.awayTeamId)!, g.awayBox);
  }
  s.round++;
  if (s.round === 5) evaluate(s, teams);
}
