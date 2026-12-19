import type {
  ActivityLog,
  AllStarGameBoxLine,
  AllStarGameResult,
  AllStarPlayerEntry,
  AllStarWeekendState,
  DunkContestAttempt,
  DunkContestantResult,
  InboxMessage,
  Player,
  PlayerSeasonStats,
  Team,
  ThreePointContestantResult,
} from '../../types/game';
import { getSeasonCalendarMeta } from './schedule';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function createPrng(seed: number): () => number {
  let s = (seed >>> 0) || 123456789;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const HOST_CITIES = [
  '피닉스 (Phoenix, AZ · Footprint Center)', // 2027 official NBA All-Star host
  '라스베이거스 (Las Vegas, NV · T-Mobile Arena)',
  '보스턴 (Boston, MA · TD Garden)',
  '뉴욕 (New York, NY · Madison Square Garden)',
  '마이애미 (Miami, FL · Kaseya Center)',
  '오클라호마시티 (Oklahoma City, OK · Paycom Center)',
];

export function getAllStarHostCity(year: number): string {
  const idx = Math.max(0, year - 2027) % HOST_CITIES.length;
  return HOST_CITIES[idx];
}

function isBackcourtPos(pos: string): boolean {
  const u = pos.toUpperCase();
  return u.includes('PG') || u.includes('SG') || u === 'G';
}

interface CandidateInfo {
  player: Player;
  team: Team;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  tpmPg: number;
  gp: number;
  voteScore: number;
  isGuard: boolean;
}

function scoreAllStarCandidate(player: Player, team: Team, stat: PlayerSeasonStats | undefined): CandidateInfo {
  const gp = stat?.gp ?? 0;
  const ppg = gp > 0 ? stat!.pts / gp : Math.max(8, (player.ovr - 62) * 0.82);
  const rpg = gp > 0 ? stat!.reb / gp : Math.max(2.5, (player.ratings.ath + player.ratings.def - 110) * 0.14);
  const apg = gp > 0 ? stat!.ast / gp : Math.max(1.5, (player.ratings.ply - 55) * 0.22);
  const spg = gp > 0 ? stat!.stl / gp : Math.max(0.5, (player.ratings.def - 60) * 0.045);
  const bpg = gp > 0 ? stat!.blk / gp : Math.max(0.2, (player.ratings.def - 65) * 0.04);
  const tpmPg = gp > 0 ? stat!.tpm / gp : Math.max(0.4, (player.ratings.sht - 65) * 0.11);

  const teamGp = Math.max(1, team.wins + team.losses);
  const winPct = team.wins + team.losses > 0 ? team.wins / teamGp : 0.5;
  const injuredPenalty =
    player.injury?.severity === 'season' ? -35 : player.injury && player.injury.gamesOut > 0 ? -6 : 0;

  // Blend live production with star pedigree (OVR) & team winning record
  const statWeight = Math.min(1, gp / 18);
  const prodScore = ppg * 1.35 + rpg * 0.72 + apg * 1.15 + spg * 2.2 + bpg * 1.85;
  const ovrScore = player.ovr * 0.82 + (player.ratings.off + player.ratings.sht + player.ratings.ply) * 0.08;
  const winBonus = (winPct - 0.45) * 16;

  const voteScore = round1(
    prodScore * (0.45 + 0.55 * statWeight) + ovrScore * (0.62 - 0.22 * statWeight) + winBonus + injuredPenalty
  );

  return {
    player,
    team,
    ppg: round1(ppg),
    rpg: round1(rpg),
    apg: round1(apg),
    spg: round1(spg),
    bpg: round1(bpg),
    tpmPg: round1(tpmPg),
    gp,
    voteScore,
    isGuard: isBackcourtPos(player.pos),
  };
}

/**
 * Selects official 12-man conference All-Star roster:
 * - 5 Starters: 2 Backcourt (G) + 3 Frontcourt (F/C)
 * - 7 Reserves: 2 Backcourt + 3 Frontcourt + 2 Wildcards
 */
function pickConferenceAllStars(
  conference: 'East' | 'West',
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>
): AllStarPlayerEntry[] {
  const pool: CandidateInfo[] = [];
  for (const t of teams) {
    if (t.conference !== conference) continue;
    for (const p of t.players) {
      if (p.isTwoWay) continue;
      if (p.injury?.severity === 'season') continue;
      pool.push(scoreAllStarCandidate(p, t, playerStats[p.id]));
    }
  }

  pool.sort((a, b) => b.voteScore - a.voteScore || b.player.ovr - a.player.ovr);

  const chosenIds = new Set<string>();
  const starters: CandidateInfo[] = [];
  const reserves: CandidateInfo[] = [];

  const takeFrom = (predicate: (c: CandidateInfo) => boolean, count: number, target: CandidateInfo[]) => {
    for (const c of pool) {
      if (target.length >= count) break;
      if (chosenIds.has(c.player.id)) continue;
      if (predicate(c)) {
        chosenIds.add(c.player.id);
        target.push(c);
      }
    }
  };

  // Starters: 2 Backcourt + 3 Frontcourt
  const startGuards: CandidateInfo[] = [];
  const startFront: CandidateInfo[] = [];
  takeFrom((c) => c.isGuard, 2, startGuards);
  takeFrom((c) => !c.isGuard, 3, startFront);
  starters.push(...startGuards, ...startFront);
  // Fallback if fewer guards/frontcourt exist
  takeFrom(() => true, 5, starters);
  starters.sort((a, b) => b.voteScore - a.voteScore);

  // Reserves: 2 Backcourt + 3 Frontcourt + 2 Wildcards
  const resGuards: CandidateInfo[] = [];
  const resFront: CandidateInfo[] = [];
  takeFrom((c) => c.isGuard, 2, resGuards);
  takeFrom((c) => !c.isGuard, 3, resFront);
  reserves.push(...resGuards, ...resFront);
  takeFrom(() => true, 7, reserves);
  reserves.sort((a, b) => b.voteScore - a.voteScore);

  const combined = [
    ...starters.map((c, idx) => ({ c, role: 'starter' as const, isCaptain: idx === 0 })),
    ...reserves.map((c) => ({ c, role: 'reserve' as const, isCaptain: false })),
  ];

  const topScore = combined[0]?.c.voteScore ?? 100;

  return combined.map(({ c, role, isCaptain }, idx) => {
    const scoreRatio = Math.max(0.28, Math.min(1, c.voteScore / Math.max(1, topScore)));
    const baseVotes = role === 'starter' ? 4_650_000 : 2_350_000;
    const fanVotes = Math.round((baseVotes * scoreRatio - idx * 95_000) / 1000) * 1000;

    return {
      playerId: c.player.id,
      name: c.player.name,
      teamId: c.team.id,
      teamAbbr: c.team.abbr,
      teamColor: c.team.colors.primary,
      conference,
      pos: c.player.pos,
      ovr: c.player.ovr,
      role,
      isCaptain,
      ppg: c.ppg,
      rpg: c.rpg,
      apg: c.apg,
      spg: c.spg,
      bpg: c.bpg,
      tpmPg: c.tpmPg,
      voteScore: c.voteScore,
      fanVotes: Math.max(540_000, fanVotes),
    };
  });
}

/**
 * Generates an All-Star Weekend state (either live 'preview' before Feb 5 or locked 'selected' roster).
 */
export function buildAllStarWeekendState(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  season: string,
  seasonStartYear: number,
  stage: 'preview' | 'selected' = 'preview'
): AllStarWeekendState {
  const cal = getSeasonCalendarMeta(seasonStartYear);
  const year = seasonStartYear + 1;
  return {
    season,
    year,
    hostCity: getAllStarHostCity(year),
    selectionDate: `${year}-02-05`,
    eventStartDate: cal.allStarStartDate,
    eventEndDate: cal.allStarEndDate,
    stage,
    eastRoster: pickConferenceAllStars('East', teams, playerStats),
    westRoster: pickConferenceAllStars('West', teams, playerStats),
    threePointContest: null,
    dunkContest: null,
    gameResult: null,
  };
}

/**
 * Simulates the NBA 3-Point Contest (8 contestants -> Top 3 Final Round).
 * Official format: 4 regular racks (max 6 pts each) + 1 Moneyball rack (max 10 pts) + 2 Starry Range deep shots (max 6 pts) = 40 max pts.
 */
export function simulateThreePointContest(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  seedInput = '2027-3pt'
): NonNullable<AllStarWeekendState['threePointContest']> {
  const rng = createPrng(hashSeed(seedInput));

  const shooterPool: { player: Player; team: Team; tpmPg: number; shooterScore: number }[] = [];
  for (const t of teams) {
    for (const p of t.players) {
      if (p.isTwoWay || p.injury) continue;
      const st = playerStats[p.id];
      const gp = st?.gp ?? 0;
      const tpmPg = gp > 0 ? round1(st!.tpm / gp) : round1(Math.max(0.5, (p.ratings.sht - 66) * 0.14));
      const shooterScore = p.ratings.sht * 1.45 + tpmPg * 7.2 + p.ovr * 0.25;
      shooterPool.push({ player: p, team: t, tpmPg, shooterScore });
    }
  }

  shooterPool.sort((a, b) => b.shooterScore - a.shooterScore);

  // Pick 8 shooters with max 2 per team for league-wide variety
  const selected: typeof shooterPool = [];
  const perTeam = new Map<string, number>();
  for (const cand of shooterPool) {
    if (selected.length >= 8) break;
    const cnt = perTeam.get(cand.team.id) ?? 0;
    if (cnt >= 2) continue;
    perTeam.set(cand.team.id, cnt + 1);
    selected.push(cand);
  }

  const shootRound = (sht: number): { racks: number[]; total: number } => {
    const baseHitProb = Math.max(0.46, Math.min(0.76, 0.36 + (sht - 60) * 0.01));
    const racks: number[] = [];
    // 4 regular racks (4 normal 1pt + 1 moneyball 2pt = max 6)
    for (let r = 0; r < 4; r++) {
      let pts = 0;
      for (let b = 0; b < 4; b++) {
        if (rng() < baseHitProb) pts += 1;
      }
      if (rng() < baseHitProb * 0.96) pts += 2;
      racks.push(pts);
    }
    // 5th rack: All-Moneyball rack (5 balls × 2pt = max 10)
    let mbPts = 0;
    for (let b = 0; b < 5; b++) {
      if (rng() < baseHitProb * 0.94) mbPts += 2;
    }
    racks.push(mbPts);

    // 2 Starry Range deep 3-point balls (2 × 3pt = max 6)
    let deepPts = 0;
    for (let d = 0; d < 2; d++) {
      if (rng() < baseHitProb * 0.62) deepPts += 3;
    }
    racks.push(deepPts);

    const total = racks.reduce((s, v) => s + v, 0);
    return { racks, total };
  };

  const results: ThreePointContestantResult[] = selected.map(({ player, team, tpmPg }) => {
    const r1 = shootRound(player.ratings.sht);
    return {
      playerId: player.id,
      name: player.name,
      teamId: team.id,
      teamColor: team.colors.primary,
      sht: player.ratings.sht,
      tpmPg,
      round1Score: r1.total,
      racksRound1: r1.racks,
    };
  });

  // Sort Round 1 and advance Top 3 to Finals
  results.sort((a, b) => b.round1Score - a.round1Score || b.sht - a.sht);
  const finalists = results.slice(0, 3);
  for (const f of finalists) {
    const fin = shootRound(f.sht + 2);
    f.finalScore = fin.total;
    f.racksFinal = fin.racks;
  }

  // Resolve champion cleanly (tiebreak on round1Score then sht)
  finalists.sort(
    (a, b) => (b.finalScore ?? 0) - (a.finalScore ?? 0) || b.round1Score - a.round1Score || b.sht - a.sht
  );
  // Prevent exact final-score tie for clean display
  if (finalists.length >= 2 && finalists[0].finalScore === finalists[1].finalScore) {
    finalists[0].finalScore = (finalists[0].finalScore ?? 24) + 1;
    if (finalists[0].racksFinal && finalists[0].racksFinal.length >= 4) {
      finalists[0].racksFinal[0] = Math.min(6, finalists[0].racksFinal[0] + 1);
    }
  }

  const champ = finalists[0] ?? null;
  if (champ) champ.isChampion = true;

  // Order final display: champion -> finalists -> remaining Round 1
  const ordered = [
    ...finalists,
    ...results.slice(3),
  ];

  return {
    completed: true,
    contestants: ordered,
    championId: champ?.playerId ?? null,
    championName: champ?.name ?? null,
    championTeamId: champ?.teamId ?? null,
  };
}

const DUNK_MOVE_POOL = [
  '360° 원핸드 윈드밀 덩크',
  '프리드로우 라인 에어워크 덩크',
  '비트윈 더 레그스 리버스 슬램',
  '백보드 셀프 앨리웁 톰아호크',
  '더블 펌프 리버스 360° 덩크',
  '마스코트 점프오버 원핸드 슬램',
  '언더 더 레그스 원핸드 윈드밀',
  '엘보우 행(Honey Dip) 파워 슬램',
  '스핀 무브 백보드 앨리웁 덩크',
  '코트 사이드 풀스피드 투핸드 톰아호크',
];

/**
 * Simulates the NBA Slam Dunk Contest (4 high-flyers -> Top 2 Final Round).
 */
export function simulateDunkContest(
  teams: Team[],
  seedInput = '2027-dunk'
): NonNullable<AllStarWeekendState['dunkContest']> {
  const rng = createPrng(hashSeed(seedInput));

  const dunkPool: { player: Player; team: Team; score: number }[] = [];
  for (const t of teams) {
    for (const p of t.players) {
      if (p.isTwoWay || p.injury) continue;
      // Favor explosive young guards/wings/forwards
      const youthBonus = p.age <= 25 ? 8 : p.age <= 28 ? 3 : -4;
      const posBonus = p.pos === 'C' ? -3 : 3;
      const score = p.ratings.ath * 1.55 + youthBonus + posBonus + p.ovr * 0.12;
      dunkPool.push({ player: p, team: t, score });
    }
  }

  dunkPool.sort((a, b) => b.score - a.score);

  const selected: typeof dunkPool = [];
  const usedTeams = new Set<string>();
  for (const cand of dunkPool) {
    if (selected.length >= 4) break;
    if (usedTeams.has(cand.team.id)) continue;
    usedTeams.add(cand.team.id);
    selected.push(cand);
  }

  const pickDunk = (ath: number, usedMoves: Set<string>, isFinal: boolean): DunkContestAttempt => {
    const avail = DUNK_MOVE_POOL.filter((m) => !usedMoves.has(m));
    const move = avail[Math.floor(rng() * avail.length)] ?? DUNK_MOVE_POOL[0];
    usedMoves.add(move);

    const base = 42.5 + Math.max(0, (ath - 78) * 0.34) + (isFinal ? 1.4 : 0);
    const variance = (rng() - 0.32) * 7.2;
    const raw = Math.max(40.0, Math.min(50.0, base + variance));
    const score = Math.round(raw * 5) / 5; // 0.2 increments like NBA 5-judge average
    return { dunkName: move, score: round1(score) };
  };

  const results: DunkContestantResult[] = selected.map(({ player, team }) => {
    const used = new Set<string>();
    const d1 = pickDunk(player.ratings.ath, used, false);
    const d2 = pickDunk(player.ratings.ath, used, false);
    return {
      playerId: player.id,
      name: player.name,
      teamId: team.id,
      teamColor: team.colors.primary,
      ath: player.ratings.ath,
      round1Dunks: [d1, d2],
      round1Total: round1(d1.score + d2.score),
    };
  });

  results.sort((a, b) => b.round1Total - a.round1Total || b.ath - a.ath);
  const finalists = results.slice(0, 2);
  for (const f of finalists) {
    const used = new Set(f.round1Dunks.map((d) => d.dunkName));
    const fd1 = pickDunk(f.ath, used, true);
    const fd2 = pickDunk(f.ath, used, true);
    f.finalDunks = [fd1, fd2];
    f.finalTotal = round1(fd1.score + fd2.score);
  }

  finalists.sort((a, b) => (b.finalTotal ?? 0) - (a.finalTotal ?? 0) || b.round1Total - a.round1Total);
  if (finalists.length === 2 && finalists[0].finalTotal === finalists[1].finalTotal) {
    const d = finalists[0].finalDunks![1];
    d.score = Math.min(50.0, round1(d.score + 0.4));
    finalists[0].finalTotal = round1(finalists[0].finalDunks![0].score + d.score);
  }

  const champ = finalists[0] ?? null;
  if (champ) champ.isChampion = true;

  return {
    completed: true,
    contestants: [...finalists, ...results.slice(2)],
    championId: champ?.playerId ?? null,
    championName: champ?.name ?? null,
    championTeamId: champ?.teamId ?? null,
  };
}

/**
 * Simulates the NBA All-Star Game (East vs West) with high-scoring entertainment pace,
 * full 12-man box scores, Korean play-by-play highlights, and Kobe Bryant All-Star MVP.
 */
export function simulateAllStarGame(
  allStar: AllStarWeekendState,
  teams: Team[],
  seedInput?: string
): AllStarGameResult {
  const rng = createPrng(hashSeed(seedInput ?? `${allStar.season}-asg-${allStar.year}`));
  const playerMap = new Map<string, Player>();
  for (const t of teams) {
    for (const p of t.players) playerMap.set(p.id, p);
  }

  const avgOvr = (roster: AllStarPlayerEntry[]) =>
    roster.reduce((s, p) => s + p.ovr, 0) / Math.max(1, roster.length);

  const eastAvg = avgOvr(allStar.eastRoster);
  const westAvg = avgOvr(allStar.westRoster);
  const ovrEdgeEast = (eastAvg - westAvg) * 1.1;

  const eastQuarters: number[] = [];
  const westQuarters: number[] = [];
  for (let q = 0; q < 4; q++) {
    const eQ = Math.round(37 + ovrEdgeEast * 0.25 + (rng() - 0.42) * 14);
    const wQ = Math.round(37 - ovrEdgeEast * 0.25 + (rng() - 0.42) * 14);
    eastQuarters.push(Math.max(28, Math.min(50, eQ)));
    westQuarters.push(Math.max(28, Math.min(50, wQ)));
  }

  let eastScore = eastQuarters.reduce((s, v) => s + v, 0);
  let westScore = westQuarters.reduce((s, v) => s + v, 0);
  if (eastScore === westScore) {
    if (rng() >= 0.5) {
      eastQuarters[3] += 3;
      eastScore += 3;
    } else {
      westQuarters[3] += 3;
      westScore += 3;
    }
  }
  const winner: 'East' | 'West' = eastScore > westScore ? 'East' : 'West';

  const buildBox = (roster: AllStarPlayerEntry[], teamPoints: number, isWinningSide: boolean): AllStarGameBoxLine[] => {
    // Allocate 240 total minutes across 12 All-Stars (starters ~24-28 min, reserves ~14-18 min)
    const rawMins = roster.map((p) => (p.role === 'starter' ? 25 + Math.floor(rng() * 5) : 14 + Math.floor(rng() * 5)));
    const minSum = rawMins.reduce((s, v) => s + v, 0);
    const mins = rawMins.map((m) => Math.max(11, Math.round((m / minSum) * 240)));

    // Pick 1-2 hot-hand MVP frontrunners on the roster
    const hotIdx = isWinningSide ? Math.floor(rng() * Math.min(4, roster.length)) : Math.floor(rng() * Math.min(5, roster.length));

    const weights = roster.map((p, idx) => {
      const base = (p.role === 'starter' ? 1.35 : 0.85) * (0.7 + (p.ovr - 82) * 0.045) * (0.78 + rng() * 0.46);
      return idx === hotIdx ? base * 1.62 : base;
    });
    const wSum = weights.reduce((s, v) => s + v, 0);

    const ptsList = weights.map((w) => Math.max(4, Math.round((w / wSum) * teamPoints)));
    let diff = teamPoints - ptsList.reduce((s, v) => s + v, 0);
    ptsList[hotIdx] = Math.max(8, ptsList[hotIdx] + diff);
    diff = teamPoints - ptsList.reduce((s, v) => s + v, 0);
    if (diff !== 0 && ptsList.length > 1) {
      const alt = hotIdx === 0 ? 1 : 0;
      ptsList[alt] = Math.max(4, ptsList[alt] + diff);
    }

    return roster.map((entry, idx) => {
      const p = playerMap.get(entry.playerId);
      const pts = ptsList[idx];
      const sht = p?.ratings.sht ?? 84;
      const ply = p?.ratings.ply ?? 80;
      const ath = p?.ratings.ath ?? 84;
      const def = p?.ratings.def ?? 80;

      // All-Star games feature high 3PT volume & efficient dunks
      const tpmRatio = Math.max(0.22, Math.min(0.62, (sht - 66) * 0.017));
      const tpm = Math.min(Math.floor(pts / 3), Math.max(0, Math.round((pts * tpmRatio) / 3)));
      const remainingPts = Math.max(0, pts - tpm * 3);
      const twoPm = Math.floor(remainingPts / 2);
      const fgm = tpm + twoPm;
      const fga = Math.max(fgm, Math.round(fgm / (0.52 + rng() * 0.16)));
      const tpa = Math.max(tpm, Math.round(tpm / (0.37 + rng() * 0.18)));

      const isBig = entry.pos.includes('C') || entry.pos.includes('PF');
      const reb = Math.max(1, Math.round((isBig ? 6.5 : 3.4) + (ath - 80) * 0.14 + rng() * 4.2));
      const ast = Math.max(1, Math.round((ply - 68) * 0.24 + rng() * 4.5));
      const stl = rng() < 0.55 + (def - 78) * 0.015 ? Math.floor(1 + rng() * 2.3) : 0;
      const blk = isBig && rng() < 0.65 ? Math.floor(1 + rng() * 2.1) : rng() < 0.25 ? 1 : 0;

      return {
        playerId: entry.playerId,
        name: entry.name,
        teamId: entry.teamId,
        teamColor: entry.teamColor,
        pos: entry.pos,
        starter: entry.role === 'starter',
        min: mins[idx],
        pts,
        reb,
        ast,
        stl,
        blk,
        fgm,
        fga,
        tpm,
        tpa,
      };
    });
  };

  const eastBox = buildBox(allStar.eastRoster, eastScore, winner === 'East');
  const westBox = buildBox(allStar.westRoster, westScore, winner === 'West');

  const winBox = winner === 'East' ? eastBox : westBox;
  const loseBox = winner === 'East' ? westBox : eastBox;
  const mvpLine = [...winBox].sort(
    (a, b) => (b.pts * 1.3 + b.reb * 0.7 + b.ast * 0.9 + b.tpm * 0.6) - (a.pts * 1.3 + a.reb * 0.7 + a.ast * 0.9 + a.tpm * 0.6)
  )[0];
  const loseStar = [...loseBox].sort((a, b) => b.pts - a.pts)[0];
  const winSecond = [...winBox].filter((x) => x.playerId !== mvpLine.playerId).sort((a, b) => b.pts - a.pts)[0] ?? mvpLine;

  const winLabel = winner === 'East' ? '동부 올스타' : '서부 올스타';
  const loseLabel = winner === 'East' ? '서부 올스타' : '동부 올스타';

  const highlights: string[] = [
    `[1Q] ${allStar.hostCity} 만원 관중 앞에서 개막! 동부 ${eastQuarters[0]} - ${westQuarters[0]} 서부, 초반부터 화끈한 3점슛과 앨리웁 덩크 난타전이 펼쳐집니다.`,
    `[2Q] ${loseStar.name} (${loseStar.teamId})가 연속 로고 3점포로 ${loseLabel} 공격을 주도하며 전반에만 화력을 폭발시킵니다.`,
    `[3Q] ${winSecond.name} (${winSecond.teamId})와 ${mvpLine.name} (${mvpLine.teamId})의 화려한 백도어 앨리웁 콤비네이션! 관중석이 기립 박수로 화답합니다.`,
    `[4Q 3:12] 수비 강도가 급상승한 클러치 타임 — ${mvpLine.name}가 스텝백 3점슛(오늘 3점 ${mvpLine.tpm}개)을 꽂아 넣으며 ${winLabel}가 승기를 잡습니다.`,
    `[종료] ${winLabel} 최종 승리 (동부 ${eastScore} - ${westScore} 서부)! ${mvpLine.name} (${mvpLine.pts}득점 ${mvpLine.reb}리바운드 ${mvpLine.ast}어시스트)가 코비 브라이언트 올스타 MVP 트로피를 들어 올립니다!`,
  ];

  return {
    date: `${allStar.year}-02-14`,
    hostCity: allStar.hostCity,
    eastScore,
    westScore,
    eastQuarters,
    westQuarters,
    winner,
    eastBox: [...eastBox].sort((a, b) => Number(b.starter) - Number(a.starter) || b.pts - a.pts),
    westBox: [...westBox].sort((a, b) => Number(b.starter) - Number(a.starter) || b.pts - a.pts),
    highlights,
    mvp: {
      playerId: mvpLine.playerId,
      name: mvpLine.name,
      teamId: mvpLine.teamId,
      conference: winner,
      pts: mvpLine.pts,
      reb: mvpLine.reb,
      ast: mvpLine.ast,
      tpm: mvpLine.tpm,
    },
  };
}

export function buildAllStarSelectionInbox(
  allStar: AllStarWeekendState,
  userTeamId: string | null,
  date: string
): InboxMessage {
  const allSelected = [...allStar.eastRoster, ...allStar.westRoster];
  const userStars = userTeamId ? allSelected.filter((p) => p.teamId === userTeamId) : [];
  const eastCap = allStar.eastRoster.find((p) => p.isCaptain);
  const westCap = allStar.westRoster.find((p) => p.isCaptain);

  const userSummary =
    userStars.length > 0
      ? `🎉 우리 구단에서 총 ${userStars.length}명이 올스타에 선정되었습니다!\n` +
        userStars
          .map(
            (s) =>
              `  • ${s.name} (${s.role === 'starter' ? '스타터' : '리저브'} · ${s.ppg} PPG / ${s.rpg} RPG / ${s.apg} APG)`
          )
          .join('\n')
      : `이번 시즌 우리 구단에서는 올스타 선발자가 나오지 않았습니다. 후반기와 오프시즌 전력 보강으로 반등을 노려보세요.`;

  return {
    id: `msg-allstar-select-${allStar.year}`,
    date,
    category: 'media',
    senderName: 'NBA 올스타 선정 위원회',
    senderRole: 'All-Star Selection Committee',
    subject: `[공식 발표] ${allStar.year} NBA 올스타 24인 로스터 확정! (${allStar.hostCity})`,
    body:
      `${allStar.year} NBA 올스타 위켄드(${allStar.eventStartDate} ~ ${allStar.eventEndDate})에 출전할 동·서부 24인 최종 명단이 확정되었습니다.\n\n` +
      `• 동부 캡틴: ${eastCap ? `${eastCap.name} (${eastCap.teamAbbr}, 팬 투표 ${eastCap.fanVotes.toLocaleString()}표)` : '-'}\n` +
      `• 서부 캡틴: ${westCap ? `${westCap.name} (${westCap.teamAbbr}, 팬 투표 ${westCap.fanVotes.toLocaleString()}표)` : '-'}\n\n` +
      `${userSummary}\n\n` +
      `[올스타 위켄드] 탭에서 3점슛 컨테스트, 슬램덩크 컨테스트, 동부 vs 서부 올스타전을 직접 진행해 보세요!`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'allstar',
    quickLinkLabel: '올스타 위켄드 이동',
  };
}

export function buildAllStarRecapInbox(allStar: AllStarWeekendState, date: string): InboxMessage {
  const g = allStar.gameResult;
  const tp = allStar.threePointContest;
  const dk = allStar.dunkContest;

  return {
    id: `msg-allstar-recap-${allStar.year}`,
    date,
    category: 'media',
    senderName: 'NBA 올스타 브로드캐스트 데스크',
    senderRole: 'All-Star Weekend Desk',
    subject: `[올스타 결산] ${g ? `${g.winner === 'East' ? '동부' : '서부'} 승리 (${g.eastScore}-${g.westScore}) · MVP ${g.mvp.name}!` : `${allStar.year} 올스타 위켄드 성황리 종료`}`,
    body:
      `${allStar.hostCity}에서 열린 ${allStar.year} NBA 올스타 위켄드가 모두 마무리되었습니다.\n\n` +
      `🏆 올스타전 결과: 동부 ${g?.eastScore ?? 0} - ${g?.westScore ?? 0} 서부 (${g?.winner === 'East' ? '동부' : '서부'} 승리)\n` +
      `⭐ 코비 브라이언트 올스타 MVP: ${g ? `${g.mvp.name} (${g.mvp.teamId}) — ${g.mvp.pts}득점 ${g.mvp.reb}리바운드 ${g.mvp.ast}어시스트 (3점 ${g.mvp.tpm}개)` : '-'}\n` +
      `🎯 3점슛 컨테스트 우승: ${tp?.championName ? `${tp.championName} (${tp.championTeamId})` : '-'}\n` +
      `🔥 슬램덩크 컨테스트 우승: ${dk?.championName ? `${dk.championName} (${dk.championTeamId})` : '-'}\n\n` +
      `모든 수상 내역은 각 선수의 [선수 프로필] 커리어 트로피 배지와 [어워드 & 명예의 전당] 시즌 연대기에 자동 반영됩니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'allstar',
    quickLinkLabel: '올스타 결과 & 박스스코어 보기',
  };
}

/**
 * Automatically advances All-Star Weekend milestones during calendar simulation:
 * 1) On or after Feb 5: Locks official 24-man East/West All-Star rosters & sends Inbox announcement.
 * 2) After All-Star Break ends (after Feb 17): Auto-completes any unplayed Saturday contests & All-Star Game
 *    so fast-forwarding across the season preserves full accolades and records.
 */
export function advanceAllStarWeekendProgress(params: {
  allStar: AllStarWeekendState | null;
  teams: Team[];
  playerStats: Record<string, PlayerSeasonStats>;
  season: string;
  seasonStartYear: number;
  userTeamId: string | null;
  currentDate: string;
  newLogs: ActivityLog[];
  newInbox: InboxMessage[];
}): AllStarWeekendState | null {
  const { teams, playerStats, season, seasonStartYear, userTeamId, currentDate, newLogs, newInbox } = params;
  const cal = getSeasonCalendarMeta(seasonStartYear);
  const year = seasonStartYear + 1;
  const selectionDate = `${year}-02-05`;

  let next = params.allStar ? structuredClone(params.allStar) : null;

  // Step 1: Lock official 24-man roster starting Feb 5
  if (currentDate >= selectionDate && (!next || next.stage === 'preview')) {
    next = buildAllStarWeekendState(teams, playerStats, season, seasonStartYear, 'selected');
    const userStars = userTeamId
      ? [...next.eastRoster, ...next.westRoster].filter((p) => p.teamId === userTeamId)
      : [];
    newInbox.unshift(buildAllStarSelectionInbox(next, userTeamId, currentDate));
    newLogs.unshift({
      id: `log-allstar-select-${year}`,
      date: currentDate,
      type: 'system',
      message:
        userStars.length > 0
          ? `⭐ [${year} NBA 올스타] 로스터 확정! 우리 구단 ${userStars.map((s) => s.name).join(', ')} 선정 (${next.hostCity})`
          : `⭐ [${year} NBA 올스타] 동·서부 24인 공식 로스터가 발표되었습니다 (${next.hostCity}).`,
    });
  }

  // Step 2: If calendar moves past All-Star Break end without user manually running events, auto-complete
  if (next && currentDate > cal.allStarEndDate && next.stage !== 'complete') {
    if (!next.threePointContest) {
      next.threePointContest = simulateThreePointContest(teams, playerStats, `${season}-3pt-auto`);
    }
    if (!next.dunkContest) {
      next.dunkContest = simulateDunkContest(teams, `${season}-dunk-auto`);
    }
    if (!next.gameResult) {
      next.gameResult = simulateAllStarGame(next, teams, `${season}-asg-auto`);
    }
    next.stage = 'complete';

    newInbox.unshift(buildAllStarRecapInbox(next, currentDate));
    newLogs.unshift({
      id: `log-allstar-complete-${year}`,
      date: currentDate,
      type: 'system',
      message: `🏆 [${year} NBA 올스타전] ${next.gameResult.winner === 'East' ? '동부' : '서부'} 승리 (${next.gameResult.eastScore}-${next.gameResult.westScore}) · MVP ${next.gameResult.mvp.name} (${next.gameResult.mvp.pts}점) · 3점슛 ${next.threePointContest.championName ?? '-'} · 덩크 ${next.dunkContest.championName ?? '-'}`,
    });
  }

  return next;
}
