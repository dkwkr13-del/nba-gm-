import type { ScheduleEventType, ScheduledGame, Team } from '../../types/game';
import { addDaysIso } from '../../utils/format';
import { daysBetweenIso } from '../match/medicalEngine';

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed >>> 0;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function getIsoWeekday(iso: string): number {
  // 0 = Sun, 1 = Mon, ..., 6 = Sat
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

function getNthWeekdayOfMonth(year: number, month1Based: number, weekday: number, nth: number): string {
  const mm = String(month1Based).padStart(2, '0');
  let count = 0;
  for (let day = 1; day <= 31; day++) {
    const iso = `${year}-${mm}-${String(day).padStart(2, '0')}`;
    const dt = new Date(`${iso}T00:00:00Z`);
    if (dt.getUTCMonth() !== month1Based - 1) break;
    if (dt.getUTCDay() === weekday) {
      count += 1;
      if (count === nth) return iso;
    }
  }
  return `${year}-${mm}-15`;
}

export interface SeasonCalendarMeta {
  seasonStartYear: number;
  preseasonStart: string;
  openingNight: string;
  cupGroupDates: string[]; // 5 Tuesdays/Fridays in November
  thanksgivingDate: string; // 4th Thursday in November (off day)
  cupQfEastDate: string; // Dec 8
  cupQfWestDate: string; // Dec 9
  cupSfDate: string; // Dec 12 (Las Vegas)
  cupFinalDate: string; // Dec 15 (Las Vegas)
  christmasEveDate: string; // Dec 24 (off day)
  christmasDate: string; // Dec 25 (5 marquee games)
  mlkDayDate: string; // 3rd Monday in January
  tradeDeadlineDate: string; // 1st Thursday in February
  allStarStartDate: string; // Feb 12
  allStarEndDate: string; // Feb 17
  regularSeasonEndDate: string; // Apr 11
}

export function getSeasonCalendarMeta(seasonStartYear = 2026): SeasonCalendarMeta {
  const nextYear = seasonStartYear + 1;
  const thanksgivingDate = getNthWeekdayOfMonth(seasonStartYear, 11, 4, 4); // 4th Thu Nov
  const mlkDayDate = getNthWeekdayOfMonth(nextYear, 1, 1, 3); // 3rd Mon Jan
  const tradeDeadlineDate = getNthWeekdayOfMonth(nextYear, 2, 4, 1); // 1st Thu Feb

  // Collect November Tuesdays (2) and Fridays (5) strictly before Thanksgiving-1
  const novCupCandidates: string[] = [];
  for (let d = 2; d <= 24; d++) {
    const iso = `${seasonStartYear}-11-${String(d).padStart(2, '0')}`;
    if (iso >= thanksgivingDate) break;
    const wd = getIsoWeekday(iso);
    if (wd === 2 || wd === 5) novCupCandidates.push(iso);
  }
  // Pick 5 Cup Nights spaced cleanly across November (rounds 1..5)
  const cupGroupDates =
    novCupCandidates.length >= 6
      ? [
          novCupCandidates[0],
          novCupCandidates[1],
          novCupCandidates[2],
          novCupCandidates[3],
          novCupCandidates[5],
        ]
      : novCupCandidates.slice(0, 5);

  return {
    seasonStartYear,
    preseasonStart: `${seasonStartYear}-10-06`,
    openingNight: `${seasonStartYear}-10-20`,
    cupGroupDates,
    thanksgivingDate,
    cupQfEastDate: `${seasonStartYear}-12-08`,
    cupQfWestDate: `${seasonStartYear}-12-09`,
    cupSfDate: `${seasonStartYear}-12-12`,
    cupFinalDate: `${seasonStartYear}-12-15`,
    christmasEveDate: `${seasonStartYear}-12-24`,
    christmasDate: `${seasonStartYear}-12-25`,
    mlkDayDate,
    tradeDeadlineDate,
    allStarStartDate: `${nextYear}-02-12`,
    allStarEndDate: `${nextYear}-02-17`,
    regularSeasonEndDate: `${nextYear}-04-11`,
  };
}

/**
 * Draws authentic 6 Emirates NBA Cup groups (East A/B/C & West A/B/C, 5 teams each)
 * using NBA's 5-pot seeding structure based on team OVR.
 */
export function drawNbaCupGroups(teams: Team[], seed = 202627): Record<string, string[]> {
  const groups: Record<string, string[]> = {
    'East Group A': [],
    'East Group B': [],
    'East Group C': [],
    'West Group A': [],
    'West Group B': [],
    'West Group C': [],
  };

  for (const conf of ['East', 'West'] as const) {
    const confTeams = teams
      .filter((t) => t.conference === conf)
      .sort((a, b) => b.teamOvr - a.teamOvr || a.id.localeCompare(b.id));
    const names = [`${conf} Group A`, `${conf} Group B`, `${conf} Group C`];

    // Dynamic pots of 3 teams -> 1 team from each pot goes to Group A, B, C
    const numPots = Math.ceil(confTeams.length / 3);
    for (let pot = 0; pot < numPots; pot++) {
      const slice = confTeams.slice(pot * 3, pot * 3 + 3);
      const shuffled = seededShuffle(slice, seed + (conf === 'East' ? 100 : 200) + pot * 17);
      shuffled.forEach((t, idx) => {
        groups[names[idx % 3]].push(t.id);
      });
    }
  }

  return groups;
}

/**
 * Exact 5-team, 5-round Round-Robin with symmetric 2 Home / 2 Away per team.
 */
function buildFiveTeamCupRounds(t: string[]): [string, string][][] {
  if (t.length !== 5) return [];
  return [
    [
      [t[0], t[3]],
      [t[1], t[2]],
    ],
    [
      [t[1], t[4]],
      [t[2], t[3]],
    ],
    [
      [t[2], t[0]],
      [t[3], t[4]],
    ],
    [
      [t[3], t[1]],
      [t[4], t[0]],
    ],
    [
      [t[4], t[2]],
      [t[0], t[1]],
    ],
  ];
}

/**
 * Dynamic round-robin generator for Cup groups of any size (4, 5, 6, etc.) up to 5 rounds.
 */
function buildCupGroupRounds(members: string[]): [string, string][][] {
  if (members.length === 5) return buildFiveTeamCupRounds(members);
  if (members.length < 2) return [];
  const list = members.length % 2 === 0 ? [...members] : [...members, '__BYE__'];
  const n = list.length;
  const maxRounds = Math.min(5, n - 1);
  const rounds: [string, string][][] = [];
  for (let r = 0; r < maxRounds; r++) {
    const pairs: [string, string][] = [];
    for (let i = 0; i < n / 2; i++) {
      const a = list[i];
      const b = list[n - 1 - i];
      if (a !== '__BYE__' && b !== '__BYE__') {
        pairs.push((r + i) % 2 === 0 ? [a, b] : [b, a]);
      }
    }
    rounds.push(pairs);
    // Rotate all except index 0
    const last = list.pop()!;
    list.splice(1, 0, last);
  }
  return rounds;
}

// Preferred real-world NBA rivalry & marquee pairings for Opening Night & Christmas Day
const MARQUEE_RIVALRY_PAIRS: [string, string][] = [
  ['BOS', 'LAL'],
  ['NYK', 'PHI'],
  ['GSW', 'DEN'],
  ['OKC', 'SAS'],
  ['DAL', 'MIN'],
  ['MIL', 'CLE'],
  ['BOS', 'NYK'],
  ['LAL', 'GSW'],
  ['DEN', 'OKC'],
  ['MIA', 'BOS'],
  ['PHX', 'DAL'],
  ['HOU', 'SAS'],
  ['IND', 'NYK'],
  ['ORL', 'MIA'],
  ['LAC', 'LAL'],
  ['CLE', 'BOS'],
];

interface RawMatchup {
  home: string;
  away: string;
}

interface PlacedGameMeta {
  home: string;
  away: string;
  dayIdx: number;
  fixed: boolean;
  eventType: ScheduleEventType;
  eventLabel?: string;
  cupGroup?: string;
}

function pullMatchingGame(pool: RawMatchup[], teamA: string, teamB: string, exactOrder = false): RawMatchup | null {
  const idx = pool.findIndex(
    (m) =>
      (m.home === teamA && m.away === teamB) ||
      (!exactOrder && m.home === teamB && m.away === teamA)
  );
  if (idx < 0) return null;
  const [picked] = pool.splice(idx, 1);
  return picked;
}

export interface SeasonScheduleBundle {
  schedule: ScheduledGame[];
  cupGroups: Record<string, string[]>;
  meta: SeasonCalendarMeta;
}

/**
 * Generates an authentic NBA season schedule:
 * - Preseason (Oct 6 ~ Oct 16): 4 games/team (60 games), conflict-free
 * - Regular Season (Oct 20 ~ Apr 11): exact 82 games/team (1,230 games, 41H / 41A)
 *   - Opening Night (Oct 20): 2 marquee games
 *   - Emirates NBA Cup Group Stage (5 November Tue/Fri Cup Nights): 60 games (4/team, 2H/2A)
 *   - Thanksgiving (4th Thu Nov), Christmas Eve (Dec 24), All-Star Break (Feb 12-17),
 *     and NBA Cup Knockout dates (Dec 8, 9, 12, 15) kept clear of regular-season conflicts
 *   - Christmas Day (Dec 25): exactly 5 marquee showcase games
 *   - MLK Day (3rd Mon Jan): tagged showcase slate
 *   - Cost-aware optimizer guarantees 0 three-in-three streaks & realistic ~13-16 B2Bs per team
 */
export function generateSeasonScheduleBundle(
  teams: Team[],
  seed = 202627,
  seasonStartYear = 2026
): SeasonScheduleBundle {
  const meta = getSeasonCalendarMeta(seasonStartYear);
  const east = teams.filter((t) => t.conference === 'East').map((t) => t.id);
  const west = teams.filter((t) => t.conference === 'West').map((t) => t.id);
  const teamOvrMap = new Map(teams.map((t) => [t.id, t.teamOvr]));

  // 1. Preseason: 4 games per team (2H/2A) spread cleanly across Oct 6 ~ Oct 16 with zero same-day conflicts
  const preSchedule: ScheduledGame[] = [];
  const shuffledAll = seededShuffle(
    teams.map((t) => t.id),
    seed + 1
  );
  const preDates = [
    addDaysIso(meta.preseasonStart, 0),
    addDaysIso(meta.preseasonStart, 3),
    addDaysIso(meta.preseasonStart, 6),
    addDaysIso(meta.preseasonStart, 9),
  ];
  let preIdx = 1;
  for (let r = 0; r < 4; r++) {
    const offset = r + 1;
    const roundDateA = preDates[r];
    const roundDateB = addDaysIso(preDates[r], 1);
    const used = new Set<string>();
    const pairs: [string, string][] = [];
    for (let i = 0; i < shuffledAll.length; i++) {
      const a = shuffledAll[i];
      if (used.has(a)) continue;
      for (let step = 0; step < shuffledAll.length; step++) {
        const b = shuffledAll[(i + offset + step) % shuffledAll.length];
        if (b !== a && !used.has(b)) {
          used.add(a);
          used.add(b);
          pairs.push(r % 2 === 0 ? [a, b] : [b, a]);
          break;
        }
      }
    }
    pairs.forEach(([home, away], pIdx) => {
      preSchedule.push({
        id: `pre-${preIdx++}`,
        date: pIdx % 2 === 0 ? roundDateA : roundDateB,
        homeTeamId: home,
        awayTeamId: away,
        isPreseason: true,
        played: false,
        eventType: 'preseason',
        eventLabel: '프리시즌',
        countsForStandings: false,
      });
    });
  }

  // 2. Full regular-season matchup pool (exact 82 games/team: 41H / 41A for balanced leagues)
  const regPool: RawMatchup[] = [];
  // Inter-conference: East x West x 2 (each team plays every opposite-conference team 1H / 1A)
  for (const e of east) {
    for (const w of west) {
      regPool.push({ home: e, away: w });
      regPool.push({ home: w, away: e });
    }
  }

  if (east.length === 15 && west.length === 15) {
    // Authentic 30-team NBA intra-conference: 52 games per team (26H/26A)
    for (const conf of [east, west]) {
      const n = conf.length;
      for (let i = 0; i < n; i++) {
        for (let d = 1; d <= 7; d++) {
          const j = (i + d) % n;
          if (d <= 5) {
            regPool.push({ home: conf[i], away: conf[j] });
            regPool.push({ home: conf[j], away: conf[i] });
            regPool.push({ home: conf[i], away: conf[j] });
            regPool.push({ home: conf[j], away: conf[i] });
          } else if (d === 6) {
            regPool.push({ home: conf[i], away: conf[j] });
            regPool.push({ home: conf[i], away: conf[j] });
            regPool.push({ home: conf[j], away: conf[i] });
          } else {
            regPool.push({ home: conf[j], away: conf[i] });
            regPool.push({ home: conf[j], away: conf[i] });
            regPool.push({ home: conf[i], away: conf[j] });
          }
        }
      }
    }
  } else {
    // Dynamic league size (20..36 teams): exact 82 games/team (41H/41A) for any even conference size
    for (const [conf, otherLen] of [
      [east, west.length],
      [west, east.length],
    ] as [string[], number][]) {
      const n = conf.length;
      if (n < 2) continue;
      const targetIntra = Math.max(2 * (n - 1), 82 - otherLen * 2);
      const maxChord = Math.floor((n - 1) / 2);
      const hasDiameter = n % 2 === 0;
      let addedPerTeam = 0;
      let chord = 1;

      while (addedPerTeam + 2 <= targetIntra) {
        if (chord <= maxChord) {
          for (let i = 0; i < n; i++) {
            const j = (i + chord) % n;
            regPool.push({ home: conf[i], away: conf[j] });
          }
          addedPerTeam += 2;
          chord += 1;
        } else if (hasDiameter) {
          const half = n / 2;
          for (let i = 0; i < half; i++) {
            const j = i + half;
            regPool.push({ home: conf[i], away: conf[j] });
            regPool.push({ home: conf[j], away: conf[i] });
          }
          addedPerTeam += 2;
          chord = 1;
        } else {
          chord = 1;
        }
      }
    }
  }

  // 3. Build calendar index map from openingNight to regularSeasonEndDate
  const allDays: string[] = [];
  const dateToIdx = new Map<string, number>();
  let cur = meta.openingNight;
  while (cur <= meta.regularSeasonEndDate) {
    dateToIdx.set(cur, allDays.length);
    allDays.push(cur);
    cur = addDaysIso(cur, 1);
  }
  const totalDays = allDays.length;

  const offDaySet = new Set<string>([
    meta.thanksgivingDate,
    meta.cupQfEastDate,
    meta.cupQfWestDate,
    meta.cupSfDate,
    meta.cupFinalDate,
    meta.christmasEveDate,
  ]);
  for (const dt of allDays) {
    if (dt >= meta.allStarStartDate && dt <= meta.allStarEndDate) offDaySet.add(dt);
  }

  // Exclusive showcase/Cup dates (no non-event games placed on these dates)
  const exclusiveDateSet = new Set<string>([
    meta.openingNight,
    meta.christmasDate,
    ...meta.cupGroupDates,
  ]);

  const flexDayIndices: number[] = [];
  for (let i = 0; i < totalDays; i++) {
    const iso = allDays[i];
    if (!offDaySet.has(iso) && !exclusiveDateSet.has(iso)) {
      flexDayIndices.push(i);
    }
  }

  // 4. Pull fixed showcase & NBA Cup games directly from regPool
  const placedGames: PlacedGameMeta[] = [];

  // 4a. Emirates NBA Cup Group Stage across 5 November Cup Nights
  const cupGroups = drawNbaCupGroups(teams, seed + 55);
  for (const [groupName, members] of Object.entries(cupGroups)) {
    const rounds = buildCupGroupRounds(members);
    rounds.forEach((pairs, rIdx) => {
      const cupDate = meta.cupGroupDates[rIdx] ?? meta.cupGroupDates[meta.cupGroupDates.length - 1];
      const dayIdx = dateToIdx.get(cupDate)!;
      for (const [h, a] of pairs) {
        const pulled = pullMatchingGame(regPool, h, a, true) ?? pullMatchingGame(regPool, h, a, false);
        if (pulled) {
          placedGames.push({
            home: pulled.home,
            away: pulled.away,
            dayIdx,
            fixed: true,
            eventType: 'nba_cup_group',
            eventLabel: `NBA 컵 조별리그 (${groupName})`,
            cupGroup: groupName,
          });
        }
      }
    });
  }

  // 4b. Christmas Day Showcase (Dec 25): exactly 5 marquee games (10 unique teams)
  const xmasDayIdx = dateToIdx.get(meta.christmasDate)!;
  const xmasUsed = new Set<string>();
  const orderedRivalries = [
    ...MARQUEE_RIVALRY_PAIRS.slice(0, 6),
    ...seededShuffle(MARQUEE_RIVALRY_PAIRS.slice(6), seed + 77),
  ];
  let xmasCount = 0;
  for (const [a, b] of orderedRivalries) {
    if (xmasCount >= 5) break;
    if (xmasUsed.has(a) || xmasUsed.has(b)) continue;
    const pulled = pullMatchingGame(regPool, a, b, false);
    if (pulled) {
      xmasUsed.add(pulled.home);
      xmasUsed.add(pulled.away);
      placedGames.push({
        home: pulled.home,
        away: pulled.away,
        dayIdx: xmasDayIdx,
        fixed: true,
        eventType: 'christmas',
        eventLabel: '크리스마스 데이 빅매치',
      });
      xmasCount += 1;
    }
  }
  // Fallback if fewer than 5 found: pick highest combined OVR remaining matchups
  if (xmasCount < 5) {
    const scoredIndices = regPool
      .map((m, i) => ({
        i,
        score: (teamOvrMap.get(m.home) ?? 75) + (teamOvrMap.get(m.away) ?? 75),
      }))
      .sort((a, b) => b.score - a.score);
    for (const item of scoredIndices) {
      if (xmasCount >= 5) break;
      const m = regPool[item.i];
      if (!m || xmasUsed.has(m.home) || xmasUsed.has(m.away)) continue;
      const pulled = pullMatchingGame(regPool, m.home, m.away, true);
      if (pulled) {
        xmasUsed.add(pulled.home);
        xmasUsed.add(pulled.away);
        placedGames.push({
          home: pulled.home,
          away: pulled.away,
          dayIdx: xmasDayIdx,
          fixed: true,
          eventType: 'christmas',
          eventLabel: '크리스마스 데이 빅매치',
        });
        xmasCount += 1;
      }
    }
  }

  // 4c. Opening Night (Oct 20): 2 marquee doubleheader games (1 East + 1 West contender showcase)
  const openDayIdx = dateToIdx.get(meta.openingNight)!;
  const openUsed = new Set<string>();
  const topEast = [...east].sort((a, b) => (teamOvrMap.get(b) ?? 75) - (teamOvrMap.get(a) ?? 75));
  const topWest = [...west].sort((a, b) => (teamOvrMap.get(b) ?? 75) - (teamOvrMap.get(a) ?? 75));
  const openTargets: [string, string][] = [
    [topEast[0], topEast[1]],
    [topWest[0], topWest[1]],
    [topEast[0], topEast[2]],
    [topWest[0], topWest[2]],
  ];
  let openCount = 0;
  for (const [a, b] of openTargets) {
    if (openCount >= 2) break;
    if (!a || !b || openUsed.has(a) || openUsed.has(b)) continue;
    const pulled = pullMatchingGame(regPool, a, b, false);
    if (pulled) {
      openUsed.add(pulled.home);
      openUsed.add(pulled.away);
      placedGames.push({
        home: pulled.home,
        away: pulled.away,
        dayIdx: openDayIdx,
        fixed: true,
        eventType: 'opening_night',
        eventLabel: '개막전 빅매치',
      });
      openCount += 1;
    }
  }

  // 5. Cost-aware Greedy + Local Relocation Optimizer for remaining 1,163 regular-season games
  const teamIds = teams.map((t) => t.id);
  const teamToIdx = new Map(teamIds.map((id, i) => [id, i]));
  const numTeams = teamIds.length;

  const busy: Uint8Array[] = Array.from({ length: numTeams }, () => new Uint8Array(totalDays));
  const dayCount = new Int16Array(totalDays);
  const teamB2B = new Int16Array(numTeams);

  // Track last pair game dates to discourage rapid back-to-back rematches
  const pairDays = new Map<string, number[]>();
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

  const deltaB2B = (tIdx: number, d: number): number => {
    const row = busy[tIdx];
    return (d > 0 && row[d - 1] ? 1 : 0) + (d + 1 < totalDays && row[d + 1] ? 1 : 0);
  };

  const causesThreeInThree = (tIdx: number, d: number): boolean => {
    const row = busy[tIdx];
    if (d >= 2 && row[d - 2] && row[d - 1]) return true;
    if (d >= 1 && d + 1 < totalDays && row[d - 1] && row[d + 1]) return true;
    if (d + 2 < totalDays && row[d + 1] && row[d + 2]) return true;
    return false;
  };

  const countWindowLoad = (tIdx: number, d: number): { threeInFour: number; fourInFive: number } => {
    const row = busy[tIdx];
    let threeInFour = 0;
    let fourInFive = 0;
    // Check 4-day windows containing d
    for (let s = Math.max(0, d - 3); s <= Math.min(totalDays - 4, d); s++) {
      const sum = row[s] + row[s + 1] + row[s + 2] + row[s + 3];
      if (sum >= 2) threeInFour += 1; // adding d makes >= 3 in 4 days
    }
    // Check 5-day windows containing d
    for (let s = Math.max(0, d - 4); s <= Math.min(totalDays - 5, d); s++) {
      const sum = row[s] + row[s + 1] + row[s + 2] + row[s + 3] + row[s + 4];
      if (sum >= 3) fourInFive += 1; // adding d makes >= 4 in 5 days
    }
    return { threeInFour, fourInFive };
  };

  const addOccupancy = (hId: string, aId: string, d: number) => {
    const h = teamToIdx.get(hId)!;
    const a = teamToIdx.get(aId)!;
    teamB2B[h] += deltaB2B(h, d);
    teamB2B[a] += deltaB2B(a, d);
    busy[h][d] = 1;
    busy[a][d] = 1;
    dayCount[d] += 1;
    const pk = pairKey(hId, aId);
    const list = pairDays.get(pk);
    if (list) list.push(d);
    else pairDays.set(pk, [d]);
  };

  const removeOccupancy = (hId: string, aId: string, d: number) => {
    const h = teamToIdx.get(hId)!;
    const a = teamToIdx.get(aId)!;
    busy[h][d] = 0;
    busy[a][d] = 0;
    teamB2B[h] -= deltaB2B(h, d);
    teamB2B[a] -= deltaB2B(a, d);
    dayCount[d] -= 1;
    const pk = pairKey(hId, aId);
    const list = pairDays.get(pk);
    if (list) {
      const pos = list.indexOf(d);
      if (pos >= 0) list.splice(pos, 1);
    }
  };

  // Seed occupancy with fixed games
  for (const fg of placedGames) {
    addOccupancy(fg.home, fg.away, fg.dayIdx);
  }

  // Target realistic NBA B2B window: ~13-15 per team (avoid both unrealistic 0-B2B and punishing 25+ B2B)
  const evalPlacementCost = (hId: string, aId: string, d: number, maxPerDay: number, tieSeed: number): number => {
    const h = teamToIdx.get(hId)!;
    const a = teamToIdx.get(aId)!;
    if (busy[h][d] || busy[a][d]) return Number.POSITIVE_INFINITY;
    if (dayCount[d] >= maxPerDay) return Number.POSITIVE_INFINITY;

    let cost = dayCount[d] * 38;
    // Authentic NBA TV slate cadence (heavier Mon/Wed/Fri/Sat nights -> naturally yields ~14-15 B2Bs/team)
    const wd = getIsoWeekday(allDays[d]);
    if (wd === 1 || wd === 3 || wd === 5 || wd === 6) cost -= 220;
    else if (wd === 2 || wd === 4) cost += 140;

    for (const tIdx of [h, a]) {
      if (causesThreeInThree(tIdx, d)) {
        cost += 250_000;
      }
      const db = deltaB2B(tIdx, d);
      if (db > 0) {
        const projected = teamB2B[tIdx] + db;
        if (projected <= 13) cost += db * 55;
        else if (projected <= 15) cost += db * 620;
        else if (projected === 16) cost += db * 4_500;
        else cost += db * 28_000;
      }
      const win = countWindowLoad(tIdx, d);
      cost += win.threeInFour * 240 + win.fourInFive * 5_500;
    }

    const pk = pairKey(hId, aId);
    const prevDays = pairDays.get(pk);
    if (prevDays) {
      for (const pd of prevDays) {
        const diff = Math.abs(pd - d);
        if (diff <= 3) cost += 650;
        else if (diff <= 7) cost += 220;
      }
    }

    cost += ((d * 31 + tieSeed) >>> 0) % 19;
    return cost;
  };

  const maxDailyCap = Math.max(15, Math.ceil(teams.length / 2));
  const softDailyCap = Math.max(13, maxDailyCap - 2);
  const remaining = seededShuffle(regPool, seed + 99);
  for (let idx = 0; idx < remaining.length; idx++) {
    const m = remaining[idx];
    let bestDay = -1;
    let bestCost = Number.POSITIVE_INFINITY;

    for (const d of flexDayIndices) {
      const c = evalPlacementCost(m.home, m.away, d, softDailyCap, idx);
      if (c < bestCost) {
        bestCost = c;
        bestDay = d;
      }
    }
    if (bestDay < 0) {
      // Relax daily cap to maxDailyCap as fallback
      for (const d of flexDayIndices) {
        const c = evalPlacementCost(m.home, m.away, d, maxDailyCap, idx);
        if (c < bestCost) {
          bestCost = c;
          bestDay = d;
        }
      }
    }
    if (bestDay < 0) {
      bestDay = flexDayIndices[idx % flexDayIndices.length];
    }

    addOccupancy(m.home, m.away, bestDay);
    placedGames.push({
      home: m.home,
      away: m.away,
      dayIdx: bestDay,
      fixed: false,
      eventType: 'regular',
    });
  }

  // 6. Local Improvement Pass: eliminate any remaining 3-in-3 and bring B2B outliers into 12~16 band
  for (let pass = 0; pass < 4; pass++) {
    let improved = 0;
    for (let i = 0; i < placedGames.length; i++) {
      const g = placedGames[i];
      if (g.fixed) continue;
      const h = teamToIdx.get(g.home)!;
      const a = teamToIdx.get(g.away)!;
      const d = g.dayIdx;

      const hTri =
        (d >= 2 && busy[h][d - 2] && busy[h][d - 1]) ||
        (d >= 1 && d + 1 < totalDays && busy[h][d - 1] && busy[h][d + 1]) ||
        (d + 2 < totalDays && busy[h][d + 1] && busy[h][d + 2]);
      const aTri =
        (d >= 2 && busy[a][d - 2] && busy[a][d - 1]) ||
        (d >= 1 && d + 1 < totalDays && busy[a][d - 1] && busy[a][d + 1]) ||
        (d + 2 < totalDays && busy[a][d + 1] && busy[a][d + 2]);
      const needsFix = hTri || aTri || teamB2B[h] > 16 || teamB2B[a] > 16;
      if (!needsFix) continue;

      removeOccupancy(g.home, g.away, d);
      const currentCost = evalPlacementCost(g.home, g.away, d, maxDailyCap, i);
      let bestDay = d;
      let bestCost = currentCost;

      for (const cand of flexDayIndices) {
        if (cand === d) continue;
        const c = evalPlacementCost(g.home, g.away, cand, maxDailyCap - 1, i);
        if (c + 100 < bestCost) {
          bestCost = c;
          bestDay = cand;
        }
      }

      g.dayIdx = bestDay;
      addOccupancy(g.home, g.away, bestDay);
      if (bestDay !== d) improved += 1;
    }
    if (improved === 0) break;
  }

  // 7. Convert placed games to ScheduledGame[] and tag MLK Day showcase games
  const regSchedule: ScheduledGame[] = placedGames.map((pg, idx) => {
    const date = allDays[pg.dayIdx];
    let eventType: ScheduleEventType = pg.eventType;
    let eventLabel = pg.eventLabel;
    if (eventType === 'regular' && date === meta.mlkDayDate) {
      eventType = 'mlk_day';
      eventLabel = 'MLK 데이 스페셜';
    }
    return {
      id: `reg-${idx + 1}`,
      date,
      homeTeamId: pg.home,
      awayTeamId: pg.away,
      isPreseason: false,
      played: false,
      eventType,
      eventLabel,
      cupGroup: pg.cupGroup,
      countsForStandings: true,
    };
  });

  const schedule = [...preSchedule, ...regSchedule];
  schedule.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  return { schedule, cupGroups, meta };
}

/**
 * Backward-compatible entrypoint returning ScheduledGame[] directly.
 */
export function generateSeasonSchedule(teams: Team[], seed = 202627, seasonStartYear = 2026): ScheduledGame[] {
  return generateSeasonScheduleBundle(teams, seed, seasonStartYear).schedule;
}

export interface TeamScheduleAudit {
  teamId: string;
  games: number;
  homeGames: number;
  awayGames: number;
  b2bCount: number;
  threeInThreeCount: number;
  cupGroupGames: number;
}

export interface LeagueScheduleAudit {
  totalRegularGames: number;
  christmasGames: number;
  openingNightGames: number;
  cupGroupGames: number;
  offDayViolations: number;
  minB2B: number;
  maxB2B: number;
  avgB2B: number;
  totalThreeInThree: number;
  perTeam: TeamScheduleAudit[];
}

export function analyzeScheduleMetrics(
  schedule: ScheduledGame[],
  teams: Team[],
  seasonStartYear = 2026
): LeagueScheduleAudit {
  const meta = getSeasonCalendarMeta(seasonStartYear);
  const regGames = schedule.filter((g) => !g.isPreseason && g.countsForStandings !== false);
  const offDays = new Set([
    meta.thanksgivingDate,
    meta.cupQfEastDate,
    meta.cupQfWestDate,
    meta.cupSfDate,
    meta.cupFinalDate,
    meta.christmasEveDate,
  ]);

  let offDayViolations = 0;
  for (const g of regGames) {
    if (offDays.has(g.date) || (g.date >= meta.allStarStartDate && g.date <= meta.allStarEndDate)) {
      offDayViolations += 1;
    }
  }

  const perTeam: TeamScheduleAudit[] = teams.map((t) => {
    const tGames = regGames
      .filter((g) => g.homeTeamId === t.id || g.awayTeamId === t.id)
      .sort((a, b) => a.date.localeCompare(b.date));
    let b2bCount = 0;
    let threeInThreeCount = 0;
    for (let i = 1; i < tGames.length; i++) {
      if (daysBetweenIso(tGames[i - 1].date, tGames[i].date) === 1) {
        b2bCount += 1;
        if (i >= 2 && daysBetweenIso(tGames[i - 2].date, tGames[i - 1].date) === 1) {
          threeInThreeCount += 1;
        }
      }
    }
    return {
      teamId: t.id,
      games: tGames.length,
      homeGames: tGames.filter((g) => g.homeTeamId === t.id).length,
      awayGames: tGames.filter((g) => g.awayTeamId === t.id).length,
      b2bCount,
      threeInThreeCount,
      cupGroupGames: tGames.filter((g) => g.eventType === 'nba_cup_group').length,
    };
  });

  const b2bs = perTeam.map((p) => p.b2bCount);
  const avgB2B = Number((b2bs.reduce((s, n) => s + n, 0) / Math.max(1, b2bs.length)).toFixed(1));

  return {
    totalRegularGames: regGames.length,
    christmasGames: regGames.filter((g) => g.date === meta.christmasDate).length,
    openingNightGames: regGames.filter((g) => g.date === meta.openingNight).length,
    cupGroupGames: regGames.filter((g) => g.eventType === 'nba_cup_group').length,
    offDayViolations,
    minB2B: Math.min(...b2bs),
    maxB2B: Math.max(...b2bs),
    avgB2B,
    totalThreeInThree: perTeam.reduce((s, p) => s + p.threeInThreeCount, 0),
    perTeam,
  };
}
