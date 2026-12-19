import type { LeagueRecordsState, Player, RetiredJerseyEntry, Team } from '../types/game';

/**
 * Phase 42-C: NBA 전 구단 영구결번 (Bill Russell #6 — 2022년 NBA 공식 전 구단 영구봉인)
 */
export const LEAGUE_WIDE_RETIRED_NUMBERS: ReadonlySet<number> = new Set([6]);

export const LEAGUE_WIDE_RETIRED_INFO: Record<number, { playerName: string; note: string }> = {
  6: {
    playerName: 'Bill Russell',
    note: 'NBA 전 구단 영구결번 (#6 Bill Russell · 11× 우승)',
  },
};

/**
 * 주요 2026-27 NBA 현역 스타 및 코어 선수들의 실제 대표 등번호 (0~99)
 * (구단 영구결번 또는 팀 내 선배와 충돌 시 자동으로 비충돌 대체 번호 배정)
 */
const SIGNATURE_JERSEY_NUMBERS: Record<string, number> = {
  // LAL / BOS / GSW / DEN / OKC / MIL / NYK / PHI / DAL / MIA / SAS / MIN / CLE / ORL / IND / HOU / PHX / LAC / MEM / SAC / etc.
  'LeBron James': 23,
  'Luka Doncic': 77,
  'Austin Reaves': 15,
  'Rui Hachimura': 28,
  'Jarred Vanderbilt': 2,
  'Gabe Vincent': 7,
  'Dalton Knecht': 4,
  'Bronny James': 9,
  'Walker Kessler': 24, // LAL 이적/재적 시 #24 Kobe 영구결번 자동 충돌 회피 대상!
  'Jayson Tatum': 0,
  'Jaylen Brown': 7,
  'Derrick White': 9,
  'Jrue Holiday': 4,
  'Kristaps Porzingis': 8,
  'Al Horford': 42,
  'Payton Pritchard': 11,
  'Sam Hauser': 30,
  'Stephen Curry': 30,
  'Draymond Green': 23,
  'Jimmy Butler': 10,
  'Jonathan Kuminga': 0,
  'Brandin Podziemski': 2,
  'Moses Moody': 4,
  'Buddy Hield': 7,
  'Nikola Jokic': 15,
  'Jamal Murray': 27,
  'Aaron Gordon': 32,
  'Michael Porter Jr.': 1,
  'Christian Braun': 0,
  'Peyton Watson': 8,
  'Russell Westbrook': 4,
  'Shai Gilgeous-Alexander': 2,
  'Jalen Williams': 8,
  'Chet Holmgren': 7,
  'Luguentz Dort': 5,
  'Alex Caruso': 9,
  'Isaiah Hartenstein': 55,
  'Cason Wallace': 22,
  'Aaron Wiggins': 21,
  'Giannis Antetokounmpo': 34,
  'Damian Lillard': 0,
  'Khris Middleton': 22,
  'Brook Lopez': 11,
  'Bobby Portis': 9,
  'Kyle Kuzma': 18,
  'Jalen Brunson': 11,
  'Karl-Anthony Towns': 32,
  'OG Anunoby': 8,
  'Mikal Bridges': 25,
  'Josh Hart': 3,
  'Mitchell Robinson': 23,
  'Miles McBride': 2,
  'Joel Embiid': 21,
  'Tyrese Maxey': 0,
  'Paul George': 8,
  'Jared McCain': 20,
  'Kelly Oubre Jr.': 9,
  'Caleb Martin': 16,
  'Anthony Davis': 3,
  'Kyrie Irving': 11,
  'Klay Thompson': 31,
  'P.J. Washington': 25,
  'Dereck Lively II': 2,
  'Daniel Gafford': 21,
  'Cooper Flagg': 32,
  'Bam Adebayo': 13,
  'Tyler Herro': 14,
  'Andrew Wiggins': 22,
  'Jaime Jaquez Jr.': 11,
  'Nikola Jovic': 5,
  'Kel\'el Ware': 7,
  'Victor Wembanyama': 1,
  'De\'Aaron Fox': 4,
  'Devin Vassell': 24,
  'Stephon Castle': 5,
  'Jeremy Sochan': 10,
  'Keldon Johnson': 0,
  'Chris Paul': 3,
  'Anthony Edwards': 5,
  'Julius Randle': 30,
  'Rudy Gobert': 27,
  'Jaden McDaniels': 3,
  'Naz Reid': 11,
  'Donte DiVincenzo': 0,
  'Mike Conley': 10,
  'Rob Dillingham': 4,
  'Donovan Mitchell': 45,
  'Evan Mobley': 4,
  'Darius Garland': 10,
  'Jarrett Allen': 31,
  'Max Strus': 1,
  'De\'Andre Hunter': 12,
  'Paolo Banchero': 5,
  'Franz Wagner': 22,
  'Jalen Suggs': 4,
  'Kentavious Caldwell-Pope': 3,
  'Wendell Carter Jr.': 34,
  'Jonathan Isaac': 1,
  'Tyrese Haliburton': 0,
  'Pascal Siakam': 43,
  'Myles Turner': 33,
  'Andrew Nembhard': 2,
  'Aaron Nesmith': 23,
  'Bennedict Mathurin': 0,
  'T.J. McConnell': 9,
  'Alperen Sengun': 28,
  'Jalen Green': 4,
  'Amen Thompson': 1,
  'Fred VanVleet': 5,
  'Jabari Smith Jr.': 10,
  'Tari Eason': 17,
  'Dillon Brooks': 9,
  'Reed Sheppard': 15,
  'Kevin Durant': 35,
  'Devin Booker': 1,
  'Bradley Beal': 3,
  'Grayson Allen': 8,
  'Royce O\'Neale': 0,
  'Kawhi Leonard': 2,
  'James Harden': 1,
  'Norman Powell': 24,
  'Ivica Zubac': 40,
  'Derrick Jones Jr.': 55,
  'Ja Morant': 12,
  'Jaren Jackson Jr.': 13,
  'Desmond Bane': 22,
  'Zach Edey': 14,
  'Jaylen Wells': 0,
  'Scotty Pippen Jr.': 1,
  'Domantas Sabonis': 11,
  'DeMar DeRozan': 10,
  'Zach LaVine': 8,
  'Keegan Murray': 13,
  'Malik Monk': 0,
  'Keon Ellis': 23,
  'Cade Cunningham': 2,
  'Jaden Ivey': 23,
  'Ausar Thompson': 9,
  'Jalen Duren': 0,
  'Tobias Harris': 12,
  'Malik Beasley': 5,
  'Trae Young': 11,
  'Jalen Johnson': 1,
  'Dyson Daniels': 5,
  'Zaccharie Risacher': 10,
  'Onyeka Okongwu': 17,
  'LaMelo Ball': 1,
  'Brandon Miller': 24,
  'Miles Bridges': 0,
  'Mark Williams': 5,
  'Coby White': 0,
  'Josh Giddey': 3,
  'Nikola Vucevic': 9,
  'Matas Buzelis': 14,
  'Ayo Dosunmu': 11,
  'Scottie Barnes': 4,
  'RJ Barrett': 9,
  'Immanuel Quickley': 5,
  'Brandon Ingram': 14,
  'Jakob Poeltl': 19,
  'Gradey Dick': 1,
  'Zion Williamson': 1,
  'Trey Murphy III': 25,
  'Dejounte Murray': 5,
  'CJ McCollum': 3,
  'Herbert Jones': 2,
  'Yves Missi': 21,
  'Lauri Markkanen': 23,
  'Collin Sexton': 2,
  'Keyonte George': 3,
  'John Collins': 20,
  'Anfernee Simons': 1,
  'Shaedon Sharpe': 17,
  'Scoot Henderson': 0,
  'Deni Avdija': 8,
  'Toumani Camara': 33,
  'Donovan Clingan': 23,
  'Cam Thomas': 24,
  'Cameron Johnson': 2,
  'Nic Claxton': 33,
  'D\'Angelo Russell': 1,
  'Jordan Poole': 13,
  'Alex Sarr': 20,
  'Bilal Coulibaly': 0,
  'Bub Carrington': 7,
  'Dylan Harper': 2,
  'Ace Bailey': 5,
  'VJ Edgecombe': 7,
  'AJ Dybantsa': 3,
  'Cameron Boozer': 12,
  'Darryn Peterson': 22,
};

export interface JerseyAvailabilityResult {
  available: boolean;
  conflictType?: 'retired_team' | 'retired_league' | 'teammate';
  conflictName?: string;
  reason?: string;
}

export interface JerseyAssignmentResult {
  jerseyNumber: number;
  reassigned: boolean;
  previousNumber?: number;
  reason?: string;
}

export interface JerseyReassignmentNotice {
  playerId: string;
  playerName: string;
  teamId: string;
  previousNumber?: number;
  newNumber: number;
  reason: string;
}

/**
 * Returns the full set of retired numbers for a team, including NBA league-wide #6 (Bill Russell).
 */
export function getTeamRetiredNumbers(
  teamId: string,
  leagueRecords?: LeagueRecordsState | null
): Set<number> {
  const locked = new Set<number>(LEAGUE_WIDE_RETIRED_NUMBERS);
  for (const entry of leagueRecords?.retiredJerseys ?? []) {
    if (entry.teamId === teamId) {
      locked.add(entry.jerseyNumber);
    }
  }
  return locked;
}

export function getTeamRetiredJerseyMap(
  teamId: string,
  leagueRecords?: LeagueRecordsState | null
): Map<number, RetiredJerseyEntry> {
  const map = new Map<number, RetiredJerseyEntry>();
  for (const entry of leagueRecords?.retiredJerseys ?? []) {
    if (entry.teamId === teamId) {
      map.set(entry.jerseyNumber, entry);
    }
  }
  return map;
}

/**
 * Checks whether a jersey number (0..99) is available for a player on a given team.
 */
export function isJerseyNumberAvailable(params: {
  teamId: string;
  jerseyNumber: number;
  roster: Player[];
  leagueRecords?: LeagueRecordsState | null;
  excludePlayerId?: string;
}): JerseyAvailabilityResult {
  const num = Math.round(params.jerseyNumber);
  if (!Number.isFinite(num) || num < 0 || num > 99) {
    return { available: false, reason: '유효하지 않은 등번호 범위(0~99)' };
  }

  const teamRetired = (params.leagueRecords?.retiredJerseys ?? []).find(
    (j) => j.teamId === params.teamId && j.jerseyNumber === num
  );
  if (teamRetired) {
    return {
      available: false,
      conflictType: 'retired_team',
      conflictName: teamRetired.playerName,
      reason: `${teamRetired.teamAbbr} 구단 영구결번 (#${num} ${teamRetired.playerName})`,
    };
  }

  if (LEAGUE_WIDE_RETIRED_NUMBERS.has(num)) {
    const info = LEAGUE_WIDE_RETIRED_INFO[num];
    return {
      available: false,
      conflictType: 'retired_league',
      conflictName: info?.playerName ?? 'Bill Russell',
      reason: info?.note ?? `NBA 전 구단 영구결번 (#${num})`,
    };
  }

  const teammate = params.roster.find(
    (p) => p.id !== params.excludePlayerId && p.jerseyNumber === num
  );
  if (teammate) {
    return {
      available: false,
      conflictType: 'teammate',
      conflictName: teammate.name,
      reason: `팀 동료 ${teammate.name} 착용 중 (#${num})`,
    };
  }

  return { available: true };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function getPreferredPositionPool(pos: string): number[] {
  const upper = (pos ?? '').toUpperCase();
  if (upper.includes('PG') || upper === 'G') {
    return [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 25, 30, 77];
  }
  if (upper.includes('SG')) {
    return [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 22, 23, 24, 25, 30, 31, 45];
  }
  if (upper.includes('SF')) {
    return [0, 1, 3, 5, 7, 8, 9, 10, 11, 12, 14, 15, 17, 20, 22, 23, 24, 25, 30, 32, 33, 35];
  }
  if (upper.includes('PF')) {
    return [4, 5, 7, 8, 9, 10, 11, 12, 14, 15, 20, 21, 22, 23, 25, 28, 30, 31, 32, 33, 34, 35, 40, 41, 43, 44];
  }
  // C / Big
  return [5, 7, 9, 11, 12, 13, 14, 15, 17, 19, 20, 21, 22, 23, 24, 27, 28, 30, 31, 32, 33, 34, 35, 40, 42, 44, 50, 55, 77];
}

export function getSignatureOrDefaultJerseyNumber(player: Pick<Player, 'id' | 'name' | 'pos' | 'jerseyNumber'>): number {
  if (typeof player.jerseyNumber === 'number' && Number.isFinite(player.jerseyNumber) && player.jerseyNumber >= 0 && player.jerseyNumber <= 99) {
    return Math.round(player.jerseyNumber);
  }
  const sig = SIGNATURE_JERSEY_NUMBERS[player.name];
  if (typeof sig === 'number') return sig;
  const pool = getPreferredPositionPool(player.pos);
  const idx = hashString(`${player.name}-${player.id}`) % pool.length;
  return pool[idx];
}

/**
 * Assigns a clean, collision-free jersey number (0..99) for a player joining or belonging to a team.
 * Automatically avoids:
 *  1) Team retired jerseys (all 30 NBA teams + user-inducted retired jerseys)
 *  2) NBA league-wide #6 (Bill Russell)
 *  3) Active teammate duplicates
 */
export function assignJerseyNumberForTeam(params: {
  player: Player;
  teamId: string;
  existingRoster: Player[];
  leagueRecords?: LeagueRecordsState | null;
  preferredNumber?: number;
}): JerseyAssignmentResult {
  const desired =
    typeof params.preferredNumber === 'number'
      ? Math.max(0, Math.min(99, Math.round(params.preferredNumber)))
      : getSignatureOrDefaultJerseyNumber(params.player);

  const checkDesired = isJerseyNumberAvailable({
    teamId: params.teamId,
    jerseyNumber: desired,
    roster: params.existingRoster,
    leagueRecords: params.leagueRecords,
    excludePlayerId: params.player.id,
  });

  if (checkDesired.available) {
    return {
      jerseyNumber: desired,
      reassigned: false,
    };
  }

  // Build ordered fallback candidates: preferred position pool (rotated by hash) -> nearby numbers -> 0..99
  const pool = getPreferredPositionPool(params.player.pos);
  const offset = hashString(params.player.name) % pool.length;
  const candidates: number[] = [];
  for (let i = 0; i < pool.length; i += 1) {
    candidates.push(pool[(offset + i) % pool.length]);
  }
  for (let delta = 1; delta <= 15; delta += 1) {
    if (desired + delta <= 99) candidates.push(desired + delta);
    if (desired - delta >= 0) candidates.push(desired - delta);
  }
  for (let n = 0; n <= 99; n += 1) {
    candidates.push(n);
  }

  const tried = new Set<number>();
  for (const cand of candidates) {
    if (tried.has(cand)) continue;
    tried.add(cand);
    const chk = isJerseyNumberAvailable({
      teamId: params.teamId,
      jerseyNumber: cand,
      roster: params.existingRoster,
      leagueRecords: params.leagueRecords,
      excludePlayerId: params.player.id,
    });
    if (chk.available) {
      return {
        jerseyNumber: cand,
        reassigned: true,
        previousNumber: desired,
        reason: checkDesired.reason,
      };
    }
  }

  // Theoretical fallback (100 numbers vs max 18 roster + retired)
  return {
    jerseyNumber: 99,
    reassigned: true,
    previousNumber: desired,
    reason: checkDesired.reason,
  };
}

/**
 * Ensures every player on a team's roster has a unique, non-retired jersey number.
 * Priority: higher OVR & established signature players get first claim on their preferred number.
 */
export function ensureTeamRosterJerseyNumbers(
  team: Team,
  leagueRecords?: LeagueRecordsState | null
): { team: Team; reassignments: JerseyReassignmentNotice[] } {
  const reassignments: JerseyReassignmentNotice[] = [];
  const prioritized = [...team.players].sort((a, b) => {
    const aHasSig = typeof SIGNATURE_JERSEY_NUMBERS[a.name] === 'number' ? 1 : 0;
    const bHasSig = typeof SIGNATURE_JERSEY_NUMBERS[b.name] === 'number' ? 1 : 0;
    if (bHasSig !== aHasSig) return bHasSig - aHasSig;
    if (b.ovr !== a.ovr) return b.ovr - a.ovr;
    return a.id.localeCompare(b.id);
  });

  const assignedRoster: Player[] = [];
  const assignedMap = new Map<string, number>();

  for (const p of prioritized) {
    const res = assignJerseyNumberForTeam({
      player: p,
      teamId: team.id,
      existingRoster: assignedRoster,
      leagueRecords,
    });
    const updated: Player = { ...p, jerseyNumber: res.jerseyNumber };
    assignedRoster.push(updated);
    assignedMap.set(p.id, res.jerseyNumber);
    if (res.reassigned && typeof p.jerseyNumber === 'number' && res.previousNumber !== undefined) {
      reassignments.push({
        playerId: p.id,
        playerName: p.name,
        teamId: team.id,
        previousNumber: res.previousNumber,
        newNumber: res.jerseyNumber,
        reason: res.reason ?? '영구결번/중복 충돌 방지',
      });
    }
  }

  return {
    team: {
      ...team,
      players: team.players.map((p) => ({
        ...p,
        jerseyNumber: assignedMap.get(p.id) ?? p.jerseyNumber ?? 0,
      })),
    },
    reassignments,
  };
}

/**
 * Ensures all teams in the league have valid, collision-free jersey numbers.
 */
export function ensureLeagueJerseyNumbers(
  teams: Team[],
  leagueRecords?: LeagueRecordsState | null
): Team[] {
  return teams.map((t) => ensureTeamRosterJerseyNumbers(t, leagueRecords).team);
}

/**
 * Mutates/returns an incoming player with a guaranteed collision-free jersey number for the target team.
 */
export function applyCollisionFreeJerseyNumber(params: {
  player: Player;
  teamId: string;
  existingRoster: Player[];
  leagueRecords?: LeagueRecordsState | null;
  preferredNumber?: number;
}): { player: Player; assignment: JerseyAssignmentResult } {
  const assignment = assignJerseyNumberForTeam(params);
  return {
    player: {
      ...params.player,
      jerseyNumber: assignment.jerseyNumber,
    },
    assignment,
  };
}

/**
 * After a team retires a jersey number, automatically reassigns any active teammate
 * currently wearing that number (unless that player IS the honoree themselves).
 */
export function resolveJerseyCollisionsAfterRetirement(params: {
  team: Team;
  retiredNumber: number;
  honoreePlayerId?: string;
  leagueRecords?: LeagueRecordsState | null;
}): { team: Team; reassignments: JerseyReassignmentNotice[] } {
  const reassignments: JerseyReassignmentNotice[] = [];
  const nextPlayers = params.team.players.map((p) => ({ ...p }));

  for (let i = 0; i < nextPlayers.length; i += 1) {
    const p = nextPlayers[i];
    if (p.jerseyNumber === params.retiredNumber && p.id !== params.honoreePlayerId) {
      const res = assignJerseyNumberForTeam({
        player: { ...p, jerseyNumber: undefined },
        teamId: params.team.id,
        existingRoster: nextPlayers,
        leagueRecords: params.leagueRecords,
      });
      nextPlayers[i] = { ...p, jerseyNumber: res.jerseyNumber };
      reassignments.push({
        playerId: p.id,
        playerName: p.name,
        teamId: params.team.id,
        previousNumber: params.retiredNumber,
        newNumber: res.jerseyNumber,
        reason: `#${params.retiredNumber} 구단 영구결번 신규 헌액에 따른 자동 변경`,
      });
    }
  }

  return {
    team: {
      ...params.team,
      players: nextPlayers,
    },
    reassignments,
  };
}
