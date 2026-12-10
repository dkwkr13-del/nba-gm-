import type { ScheduledGame, Team } from '../types/game';
import { addDaysIso } from '../utils/format';

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const copy = [...arr];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * Generates a realistic 2026-27 NBA schedule:
 * - Preseason (Oct 6 ~ Oct 16, 2026): 4 games per team (60 games)
 * - Regular Season (Oct 20, 2026 ~ Apr 11, 2027): 82 games per team (1,230 games)
 *   - 2 games vs each opposite-conference team (30 games: 1H/1A)
 *   - 3 or 4 games vs each same-conference team (52 games: 26H/26A)
 */
export function generateSeasonSchedule(teams: Team[], seed = 202627): ScheduledGame[] {
  const east = teams.filter((t) => t.conference === 'East').map((t) => t.id);
  const west = teams.filter((t) => t.conference === 'West').map((t) => t.id);

  // 1. Preseason: 4 games per team (2H/2A)
  const preMatchups: [string, string][] = [];
  const allIds = seededShuffle(
    teams.map((t) => t.id),
    seed + 1
  );
  for (let r = 0; r < 4; r++) {
    const offset = r + 1;
    for (let i = 0; i < allIds.length; i += 2) {
      const a = allIds[i];
      const b = allIds[(i + offset * 2 - 1) % allIds.length];
      if (a !== b) {
        preMatchups.push(r % 2 === 0 ? [a, b] : [b, a]);
      }
    }
  }

  // 2. Regular season matchups (exact 82 per team)
  const regMatchups: [string, string][] = [];

  // Inter-conference: 15 x 15 x 2 = 450 games (30 per team: 15H, 15A)
  for (const e of east) {
    for (const w of west) {
      regMatchups.push([e, w]);
      regMatchups.push([w, e]);
    }
  }

  // Intra-conference: 52 games per team (14 opponents -> 10 opponents x 4 games + 4 opponents x 3 games)
  // Using symmetric circular pairings on 15 teams so every team gets exactly 52 games (26H / 26A)
  for (const conf of [east, west]) {
    const n = conf.length; // 15
    for (let i = 0; i < n; i++) {
      for (let d = 1; d <= 7; d++) {
        const j = (i + d) % n;
        // Pair (i, j) appears once for each undirected pair via d=1..7
        // d in 1..5 -> 4 games (2H, 2A); d in 6..7 -> 3 games (2H for i if d==6, 2H for j if d==7)
        if (d <= 5) {
          regMatchups.push([conf[i], conf[j]]);
          regMatchups.push([conf[j], conf[i]]);
          regMatchups.push([conf[i], conf[j]]);
          regMatchups.push([conf[j], conf[i]]);
        } else if (d === 6) {
          regMatchups.push([conf[i], conf[j]]);
          regMatchups.push([conf[i], conf[j]]);
          regMatchups.push([conf[j], conf[i]]);
        } else {
          regMatchups.push([conf[j], conf[i]]);
          regMatchups.push([conf[j], conf[i]]);
          regMatchups.push([conf[i], conf[j]]);
        }
      }
    }
  }

  const shuffledPre = seededShuffle(preMatchups, seed + 10);
  const shuffledReg = seededShuffle(regMatchups, seed + 20);

  const schedule: ScheduledGame[] = [];

  // Place preseason games across Oct 6 ~ Oct 16 (11 days)
  const preDays = 11;
  shuffledPre.forEach(([home, away], idx) => {
    const dayOffset = Math.floor((idx / shuffledPre.length) * preDays);
    schedule.push({
      id: `pre-${idx + 1}`,
      date: addDaysIso('2026-10-06', dayOffset),
      homeTeamId: home,
      awayTeamId: away,
      isPreseason: true,
      played: false,
    });
  });

  // Place 1,230 regular season games across Oct 20, 2026 ~ Apr 11, 2027 (174 days, skipping All-Star break Feb 12-17)
  const validDates: string[] = [];
  for (let d = 0; d < 174; d++) {
    const iso = addDaysIso('2026-10-20', d);
    if (iso >= '2027-02-12' && iso <= '2027-02-17') continue; // All-Star Weekend break
    validDates.push(iso);
  }

  // Greedy conflict-free assignment so no team plays twice on the same date
  const teamBusyOnDate: Record<string, Set<string>> = {};
  for (const dt of validDates) teamBusyOnDate[dt] = new Set();

  let cursor = 0;
  shuffledReg.forEach(([home, away], idx) => {
    let placedDate = validDates[cursor % validDates.length];
    for (let attempt = 0; attempt < validDates.length; attempt++) {
      const candidate = validDates[(cursor + attempt) % validDates.length];
      const busy = teamBusyOnDate[candidate];
      if (!busy.has(home) && !busy.has(away) && busy.size < 24) {
        placedDate = candidate;
        busy.add(home);
        busy.add(away);
        break;
      }
    }
    cursor = (cursor + 1) % validDates.length;
    schedule.push({
      id: `reg-${idx + 1}`,
      date: placedDate,
      homeTeamId: home,
      awayTeamId: away,
      isPreseason: false,
      played: false,
    });
  });

  schedule.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  return schedule;
}
