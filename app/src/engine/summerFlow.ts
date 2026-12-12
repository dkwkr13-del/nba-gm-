import {resolveOptions,resolveEscalators} from './extension';
import type {
  CBAConfig,
  FreeAgent,
  LiveMatchState,
  OffseasonState,
  PlayerSeasonStats,
  ScoutingState,
  Team,
} from '../types/game';
import { buildSummerTeams, finishSummerRound, newSummer, nextInviteWindow, userInvite } from './summer';
import type { InvitationRole, SummerContract, SummerMember } from './summer';
import { decideOptions } from './rookieOptions';
import { nextNegotiation, putOffer, rosterDecision, type RosterDecision } from './summerDeals';
import { rolloverToNextSeason } from './offseasonEngine';
import { settleRights } from './draftStash';

export type SummerCommand =
  | { type: 'invite'; id: string; role: InvitationRole | null }
  | { type: 'vote'; id: string; vote: 'exercise' | 'decline' }
  | { type: 'role'; id: string; role: SummerMember['role'] }
  | { type: 'offer'; id: string; kind: SummerContract | 'pass' }
  | { type: 'roster'; id: string; action: RosterDecision }
  | { type: 'round'; live?: LiveMatchState }
  | { type: 'next' | 'delegate' | 'all' };

export interface SummerContext {
  teams: Team[];
  freeAgents: FreeAgent[];
  cba: CBAConfig;
  userTeamId: string;
  offseason: OffseasonState;
  scouting: ScoutingState | null;
  playerStats: Record<string, PlayerSeasonStats>;
  seasonHistory?:import("../types/game").SeasonHistoryRecord[];
}

// 단계마다 독립적인 사본에서 명령을 검증한다. 중간에 거절된 거래나 계약은 기존 저장에 영향을 주지 않는다.
export function runSummer(ctx: SummerContext, cmd: SummerCommand) {
  const { userTeamId: user, scouting } = ctx;
  const off = { ...ctx.offseason };
  const previous = off.summer ?? newSummer(off, user);
  const s = { ...structuredClone({ ...previous, games: [] }), games: [...previous.games] };
  off.summer = s;
  const pool = off.availableProspects.filter((p) => !off.udfaSignedIds.includes(p.id));
  const rosterChange =
    cmd.type === 'roster' ||
    cmd.type === 'round' ||
    cmd.type === 'all' ||
    cmd.type === 'next' ||
    cmd.type === 'delegate';
  let teams = rosterChange ? structuredClone(ctx.teams) : ctx.teams;
  let freeAgents = rosterChange ? [...ctx.freeAgents] : ctx.freeAgents;
  let cba = ctx.cba;
  let retired: ReturnType<typeof rolloverToNextSeason>['retiredPlayers'] | undefined;
  const mine = teams.find((t) => t.id === user)!;
  if (cmd.type === 'invite') {
    const p = pool.find((p) => p.id === cmd.id);
    if (p) userInvite(s, mine, p, cmd.role, scouting);
  }
  if (cmd.type === 'vote' && s.phase === 'options') s.votes[cmd.id] = cmd.vote;
  if (cmd.type === 'role' && s.phase === 'games') {
    const roster = s.squads[user];
    const m = roster.find((v) => v.player.id === cmd.id);
    if (m && m.origin !== 'guest') {
      if (cmd.role === 'start' && m.role !== 'start') {
        const current = roster.filter((v) => v.role === 'start' && (v.outUntil ?? 0) <= s.round);
        if (current.length >= 5) current.at(-1)!.role = 'rotation';
      }
      m.role = cmd.role;
    }
  }
  if (cmd.type === 'offer') putOffer(s, mine, cmd.id, cmd.kind, cba);
  if (cmd.type === 'roster') rosterDecision(s, mine, cmd.id, cmd.action, cba, freeAgents);
  if (cmd.type === 'round') finishSummerRound(s, teams, cmd.live);
  const phase = s.phase;
  if (cmd.type === 'next' || cmd.type === 'delegate' || cmd.type === 'all') {
    const delegate = cmd.type !== 'next';
    for (let guard = 0; guard < 16; guard++) {
      if (s.phase === 'complete') break;
      if (s.phase === 'invites') nextInviteWindow(s, teams, pool, scouting, delegate);
      else if (s.phase === 'options') {
        resolveOptions(teams,s.year,cba,user,s.votes,delegate);
        resolveEscalators(teams,s.year,cba,ctx.seasonHistory??[]);
        const decided = decideOptions(teams, s.year, cba, user, s.votes,delegate);
        const ready = settleRights(decided, s.year, cba, user);
        const rolled = rolloverToNextSeason(ready, freeAgents, cba, s.year, ctx.playerStats);
        teams = rolled.teams;
        freeAgents = rolled.freeAgents;
        cba = rolled.cba;
        retired = rolled.retiredPlayers;
        buildSummerTeams(s, teams, pool, scouting);
      } else if (s.phase === 'games') finishSummerRound(s, teams);
      else nextNegotiation(s, teams, freeAgents, cba, pool, scouting, delegate);
      if (!delegate || (cmd.type === 'delegate' && phase !== s.phase)) break;
    }
  }
  if (s.phase === 'complete' && off.stage !== 'free_agency') off.stage = 'ready_next_season';
  const signed = new Set(teams.flatMap((t) => t.players).map((p) => p.rookieMeta?.prospectId));
  off.udfaSignedIds = [
    ...new Set([...off.udfaSignedIds, ...pool.filter((p) => signed.has(p.id)).map((p) => p.id)]),
  ];
  return { teams, freeAgents, cba, offseason: off, retired };
}
