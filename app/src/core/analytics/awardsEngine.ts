import type {
  AwardWinner,
  HallOfFameInductee,
  InboxMessage,
  Player,
  PlayerCareerStats,
  PlayerSeasonStats,
  SeasonAwards,
  Team,
} from '../../types/game';
import { getMinQualifyingAwardGames, getQualifyingAwardGames } from '../cba/cbaRulesEngine';

interface CandidateRow {
  stat: PlayerSeasonStats;
  player: Player | null;
  team: Team | null;
  ppg: number;
  rpg: number;
  apg: number;
  spg: number;
  bpg: number;
  mpg: number;
  fgPct: number;
  winPct: number;
  qualifyingGames: number;
  isStarter: boolean;
  isRookie: boolean;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function buildCandidates(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  seasonStartYear: number,
  awardMinGamesFullSeason = 65
): { allRows: CandidateRow[]; eligible65: CandidateRow[]; minQualifyingGames: number; maxTeamGp: number } {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const playerMap = new Map<string, { player: Player; team: Team }>();
  const starterSet = new Set<string>();
  let maxTeamGp = 0;

  for (const t of teams) {
    maxTeamGp = Math.max(maxTeamGp, (t.wins ?? 0) + (t.losses ?? 0));
    const teamStarters =
      t.starterIds && t.starterIds.length > 0
        ? t.starterIds
        : [...t.players]
            .filter((p) => !p.isTwoWay)
            .sort((a, b) => b.ovr - a.ovr)
            .slice(0, 5)
            .map((p) => p.id);
    for (const sid of teamStarters) starterSet.add(sid);
    for (const p of t.players) {
      playerMap.set(p.id, { player: p, team: t });
    }
  }

  const allStats = Object.values(playerStats).filter((s) => s.gp > 0);
  if (allStats.length === 0) {
    return { allRows: [], eligible65: [], minQualifyingGames: 1, maxTeamGp: 0 };
  }

  const maxGp = Math.max(...allStats.map((s) => s.gp));
  const refGames = Math.max(maxGp, maxTeamGp);
  // Phase 25 & Phase 39-A: NBA CBA 65경기(또는 이사회 가결 개정치) × 20분 이상 출전 규정
  const minQualifyingGames = getMinQualifyingAwardGames(refGames, awardMinGamesFullSeason);

  const allRows: CandidateRow[] = allStats.map((stat) => {
    const found = playerMap.get(stat.playerId);
    const team = found?.team ?? teamMap.get(stat.teamId) ?? null;
    const player = found?.player ?? null;
    const gp = Math.max(1, stat.gp);
    const teamGp = team ? Math.max(1, (team.wins ?? 0) + (team.losses ?? 0)) : 1;
    const winPct = team ? (team.wins ?? 0) / teamGp : 0.5;
    const draftStr = player?.draft ?? '';
    const isRookie =
      draftStr.includes(String(seasonStartYear)) ||
      (player !== null && player.age <= 20 && draftStr.includes(String(seasonStartYear - 1)));

    return {
      stat,
      player,
      team,
      ppg: stat.pts / gp,
      rpg: stat.reb / gp,
      apg: stat.ast / gp,
      spg: stat.stl / gp,
      bpg: stat.blk / gp,
      mpg: stat.min / gp,
      fgPct: stat.fga > 0 ? (stat.fgm / stat.fga) * 100 : 45,
      winPct,
      qualifyingGames: getQualifyingAwardGames(stat),
      isStarter: starterSet.has(stat.playerId),
      isRookie,
    };
  });

  const eligible65 = allRows.filter((c) => c.qualifyingGames >= minQualifyingGames);
  return { allRows, eligible65, minQualifyingGames, maxTeamGp: refGames };
}

function toAwardWinner(c: CandidateRow, score: number): AwardWinner {
  return {
    playerId: c.stat.playerId,
    name: c.stat.name,
    teamId: c.team?.id ?? c.stat.teamId,
    pos: c.stat.pos,
    ovr: c.player?.ovr ?? 80,
    gp: c.stat.gp,
    qualifyingGames: c.qualifyingGames,
    ppg: round1(c.ppg),
    rpg: round1(c.rpg),
    apg: round1(c.apg),
    spg: round1(c.spg),
    bpg: round1(c.bpg),
    fgPct: round1(c.fgPct),
    score: round1(score),
  };
}

function mvpScore(c: CandidateRow): number {
  const effBonus = Math.max(-4, Math.min(6, (c.fgPct - 46) * 0.35));
  const teamWinBonus = (c.winPct - 0.45) * 28;
  return c.ppg * 1.15 + c.rpg * 0.72 + c.apg * 1.05 + c.spg * 2.2 + c.bpg * 1.9 + effBonus + teamWinBonus;
}

function dpoyScore(c: CandidateRow): number {
  const defRating = c.player?.ratings.def ?? 78;
  const teamGp = c.team ? Math.max(1, (c.team.wins ?? 0) + (c.team.losses ?? 0)) : 1;
  const oppPpg = c.team && c.team.pointsAgainst > 0 ? c.team.pointsAgainst / teamGp : 112;
  const teamDefBonus = Math.max(-6, Math.min(10, (112 - oppPpg) * 1.1));
  return defRating * 0.55 + c.spg * 7.5 + c.bpg * 7.2 + c.rpg * 0.55 + teamDefBonus + c.winPct * 8;
}

function royScore(c: CandidateRow): number {
  return c.ppg * 1.2 + c.rpg * 0.75 + c.apg * 0.95 + c.spg * 1.8 + c.bpg * 1.6 + c.winPct * 6;
}

function sixthManScore(c: CandidateRow): number {
  return c.ppg * 1.25 + c.rpg * 0.65 + c.apg * 0.9 + c.spg * 1.6 + c.bpg * 1.3 + c.winPct * 8;
}

/**
 * Computes official NBA regular-season awards (MVP, DPOY, ROY, 6MOY, and positionless All-NBA 1st/2nd/3rd).
 * - MVP / DPOY / All-NBA: 65경기 × 20분 이상 출전 규정 엄격 적용 (15~19분 최대 2경기 인정)
 * - ROY / 6MOY: 실제 NBA CBA에 따라 65경기×20분 규정 면제 (합리적 출전 기준만 적용)
 */
export function computeSeasonAwards(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  season: string,
  seasonStartYear: number,
  awardMinGamesFullSeason = 65
): SeasonAwards {
  const { allRows, eligible65, minQualifyingGames, maxTeamGp } = buildCandidates(
    teams,
    playerStats,
    seasonStartYear,
    awardMinGamesFullSeason
  );

  if (allRows.length === 0) {
    return {
      season,
      mvp: null,
      dpoy: null,
      roy: null,
      sixthMan: null,
      allNbaFirst: [],
      allNbaSecond: [],
      allNbaThird: [],
      minQualifyingGames,
      ineligibleStars: [],
    };
  }

  const mvpRanked = [...eligible65]
    .map((c) => ({ c, s: mvpScore(c) }))
    .sort((a, b) => b.s - a.s);

  const dpoyRanked = [...eligible65]
    .map((c) => ({ c, s: dpoyScore(c) }))
    .sort((a, b) => b.s - a.s);

  // ROY & 6MOY: NBA CBA상 65경기×20분 룰 면제 (완주 시 최소 45경기, 시즌 중 비례)
  const minNon65Gp = maxTeamGp >= 70 ? 45 : Math.max(1, Math.floor(maxTeamGp * 0.55));
  const royBase = allRows.filter((c) => c.stat.gp >= minNon65Gp);
  const rookiePool = royBase.filter((c) => c.isRookie);
  const youngFallback = royBase.filter((c) => (c.player?.age ?? 25) <= 21);
  const royPool = rookiePool.length > 0 ? rookiePool : youngFallback;
  const royRanked = [...royPool]
    .map((c) => ({ c, s: royScore(c) }))
    .sort((a, b) => b.s - a.s);

  const benchPool = royBase.filter((c) => !c.isStarter && c.mpg >= 12);
  const sixthRanked = [...benchPool]
    .map((c) => ({ c, s: sixthManScore(c) }))
    .sort((a, b) => b.s - a.s);

  const top15 = mvpRanked.slice(0, 15).map((x) => toAwardWinner(x.c, x.s));

  // 65경기(20분+) 규정 미달로 MVP/All-NBA에서 제외된 상위 스타 추적
  const cutoffScore = top15[top15.length - 1]?.score ?? 28;
  const ineligibleStars = allRows
    .filter((c) => c.qualifyingGames < minQualifyingGames && c.stat.gp >= Math.max(10, Math.floor(maxTeamGp * 0.25)))
    .map((c) => ({ c, s: mvpScore(c) }))
    .filter((x) => x.s >= cutoffScore * 0.92 || (x.c.player?.ovr ?? 0) >= 87)
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map((x) => toAwardWinner(x.c, x.s));

  return {
    season,
    mvp: mvpRanked[0] ? toAwardWinner(mvpRanked[0].c, mvpRanked[0].s) : null,
    dpoy: dpoyRanked[0] ? toAwardWinner(dpoyRanked[0].c, dpoyRanked[0].s) : null,
    roy: royRanked[0] ? toAwardWinner(royRanked[0].c, royRanked[0].s) : null,
    sixthMan: sixthRanked[0] ? toAwardWinner(sixthRanked[0].c, sixthRanked[0].s) : null,
    allNbaFirst: top15.slice(0, 5),
    allNbaSecond: top15.slice(5, 10),
    allNbaThird: top15.slice(10, 15),
    minQualifyingGames,
    ineligibleStars,
  };
}

/**
 * Returns Top 5 MVP race contenders for live mid-season tracking (65-game × 20-min scaled).
 */
export function computeMvpRaceTop5(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  seasonStartYear: number,
  awardMinGamesFullSeason = 65
): AwardWinner[] {
  const { eligible65 } = buildCandidates(teams, playerStats, seasonStartYear, awardMinGamesFullSeason);
  return [...eligible65]
    .map((c) => ({ c, s: mvpScore(c) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 5)
    .map((x) => toAwardWinner(x.c, x.s));
}

export interface LeagueStatLeaders {
  ppg: AwardWinner[];
  rpg: AwardWinner[];
  apg: AwardWinner[];
  spg: AwardWinner[];
  bpg: AwardWinner[];
  tpm: (AwardWinner & { tpmPg: number })[];
}

export function computeLeagueStatLeaders(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  seasonStartYear = 2026
): LeagueStatLeaders {
  const { allRows, maxTeamGp } = buildCandidates(teams, playerStats, seasonStartYear);
  // NBA 공식 스탯 리더 자격: 팀 경기수의 70% (82경기 기준 58경기)
  const minLeaderGp = maxTeamGp >= 78 ? 58 : Math.max(1, Math.floor(maxTeamGp * 0.7));
  const qualified = allRows.filter((c) => c.stat.gp >= minLeaderGp);
  const pool = qualified.length >= 5 ? qualified : allRows;

  const topBy = (fn: (c: CandidateRow) => number) =>
    [...pool]
      .sort((a, b) => fn(b) - fn(a))
      .slice(0, 5)
      .map((c) => toAwardWinner(c, fn(c)));

  const tpm = [...pool]
    .sort((a, b) => b.stat.tpm / b.stat.gp - a.stat.tpm / a.stat.gp)
    .slice(0, 5)
    .map((c) => ({
      ...toAwardWinner(c, c.stat.tpm / c.stat.gp),
      tpmPg: round1(c.stat.tpm / c.stat.gp),
    }));

  return {
    ppg: topBy((c) => c.ppg),
    rpg: topBy((c) => c.rpg),
    apg: topBy((c) => c.apg),
    spg: topBy((c) => c.spg),
    bpg: topBy((c) => c.bpg),
    tpm,
  };
}

export function buildAwardsInboxMessage(awards: SeasonAwards, season: string, date: string): InboxMessage {
  const lines: string[] = [];
  if (awards.mvp) {
    lines.push(
      `🏆 정규시즌 MVP: ${awards.mvp.name} (${awards.mvp.teamId}) — ${awards.mvp.ppg} PPG / ${awards.mvp.rpg} RPG / ${awards.mvp.apg} APG`
    );
  }
  if (awards.dpoy) {
    lines.push(
      `🛡️ 올해의 수비수(DPOY): ${awards.dpoy.name} (${awards.dpoy.teamId}) — ${awards.dpoy.spg} STL / ${awards.dpoy.bpg} BLK`
    );
  }
  if (awards.roy) {
    lines.push(
      `🌟 올해의 신인왕(ROY): ${awards.roy.name} (${awards.roy.teamId}) — ${awards.roy.ppg} PPG / ${awards.roy.rpg} RPG / ${awards.roy.apg} APG`
    );
  }
  if (awards.sixthMan) {
    lines.push(
      `🔥 올해의 식스맨(6MOY): ${awards.sixthMan.name} (${awards.sixthMan.teamId}) — ${awards.sixthMan.ppg} PPG / ${awards.sixthMan.apg} APG`
    );
  }
  if (awards.allNbaFirst.length > 0) {
    lines.push(
      `\n⭐ All-NBA 1st Team:\n  ${awards.allNbaFirst.map((p) => `${p.name} (${p.teamId})`).join(', ')}`
    );
  }

  return {
    id: `msg-awards-${season}-${date}`,
    date,
    category: 'media',
    senderName: 'NBA 리그 사무국 (어워드 위원회)',
    senderRole: 'Awards Committee',
    subject: `[공식 발표] ${season} NBA 정규시즌 어워드 및 All-NBA 수상자 확정!`,
    body:
      `${season} 정규시즌 82경기가 모두 종료되어 공식 개인 어워드 수상자가 발표되었습니다.\n\n` +
      `${lines.join('\n')}\n\n` +
      `[어워드 & 명예의 전당] 탭에서 All-NBA 1~3rd 팀과 리그 스탯 리더보드를 자세히 확인하세요.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'archive',
    quickLinkLabel: '어워드 대시보드 보기',
  };
}

/**
 * Computes Hall of Fame index score for career achievements in the simulated universe.
 */
export function computeHofScore(c: PlayerCareerStats): number {
  const ppg = c.gp > 0 ? c.pts / c.gp : 0;
  const rpg = c.gp > 0 ? c.reb / c.gp : 0;
  const apg = c.gp > 0 ? c.ast / c.gp : 0;

  const awardPts =
    c.mvps * 32 +
    c.finalsMvps * 28 +
    c.championships * 14 +
    c.dpoys * 18 +
    c.roys * 8 +
    c.sixthManAwards * 7 +
    c.allNbaFirst * 15 +
    c.allNbaSecond * 10 +
    c.allNbaThird * 6 +
    (c.allStarSelections ?? 0) * 5 +
    (c.allStarMvps ?? 0) * 4;

  const prodPts =
    Math.min(35, c.pts / 180) +
    Math.min(18, ppg * 0.65) +
    Math.min(8, rpg * 0.55) +
    Math.min(8, apg * 0.75);

  return Math.round((awardPts + prodPts) * 10) / 10;
}

/**
 * Merges a completed season's stats, awards, All-Star honors, and championship rings into persistent multi-season careerStats.
 */
export function mergeSeasonIntoCareerStats(
  prevCareer: Record<string, PlayerCareerStats>,
  playerStats: Record<string, PlayerSeasonStats>,
  teams: Team[],
  awards: SeasonAwards | null,
  championId: string | null,
  finalsMvp: { name: string; teamId: string } | null,
  allStar?: import('../../types/game').AllStarWeekendState | null,
  playoffStats?: Record<string, import('../../types/game').PlayerPlayoffStats> | null
): Record<string, PlayerCareerStats> {
  const next: Record<string, PlayerCareerStats> = structuredClone(prevCareer);

  // Build championship roster set
  const champTeam = championId ? teams.find((t) => t.id === championId) : null;
  const champPlayerIds = new Set(champTeam ? champTeam.players.map((p) => p.id) : []);

  // Merge stats
  for (const s of Object.values(playerStats)) {
    if (s.gp <= 0) continue;
    const existing = next[s.playerId];
    if (!existing) {
      next[s.playerId] = {
        playerId: s.playerId,
        name: s.name,
        pos: s.pos,
        lastTeamId: s.teamId,
        seasons: 1,
        gp: s.gp,
        pts: s.pts,
        reb: s.reb,
        ast: s.ast,
        stl: s.stl,
        blk: s.blk,
        fgm: s.fgm,
        fga: s.fga,
        tpm: s.tpm,
        tpa: s.tpa,
        mvps: 0,
        finalsMvps: 0,
        dpoys: 0,
        roys: 0,
        sixthManAwards: 0,
        allNbaFirst: 0,
        allNbaSecond: 0,
        allNbaThird: 0,
        championships: 0,
        allStarSelections: 0,
        allStarMvps: 0,
        threePointTitles: 0,
        dunkTitles: 0,
        poGp: 0,
        poPts: 0,
        poReb: 0,
        poAst: 0,
        poStl: 0,
        poBlk: 0,
        poTpm: 0,
        po40PtGames: 0,
        finals40PtGames: 0,
        hofScore: 0,
      };
    } else {
      existing.lastTeamId = s.teamId;
      existing.seasons += 1;
      existing.gp += s.gp;
      existing.pts += s.pts;
      existing.reb += s.reb;
      existing.ast += s.ast;
      existing.stl += s.stl;
      existing.blk += s.blk;
      existing.fgm += s.fgm;
      existing.fga += s.fga;
      existing.tpm += s.tpm;
      existing.tpa += s.tpa;
    }
  }

  // Phase 45: Merge official Playoff stats (1R~Finals, Play-In excluded) into persistent careerStats
  if (playoffStats) {
    for (const ps of Object.values(playoffStats)) {
      if (ps.gp <= 0) continue;
      let existing = next[ps.playerId];
      if (!existing) {
        existing = {
          playerId: ps.playerId,
          name: ps.name,
          pos: ps.pos,
          lastTeamId: ps.teamId,
          seasons: 1,
          gp: 0,
          pts: 0,
          reb: 0,
          ast: 0,
          stl: 0,
          blk: 0,
          fgm: 0,
          fga: 0,
          tpm: 0,
          tpa: 0,
          mvps: 0,
          finalsMvps: 0,
          dpoys: 0,
          roys: 0,
          sixthManAwards: 0,
          allNbaFirst: 0,
          allNbaSecond: 0,
          allNbaThird: 0,
          championships: 0,
          allStarSelections: 0,
          allStarMvps: 0,
          threePointTitles: 0,
          dunkTitles: 0,
          poGp: 0,
          poPts: 0,
          poReb: 0,
          poAst: 0,
          poStl: 0,
          poBlk: 0,
          poTpm: 0,
          po40PtGames: 0,
          finals40PtGames: 0,
          hofScore: 0,
        };
        next[ps.playerId] = existing;
      }
      existing.poGp = (existing.poGp ?? 0) + ps.gp;
      existing.poPts = (existing.poPts ?? 0) + ps.pts;
      existing.poReb = (existing.poReb ?? 0) + ps.reb;
      existing.poAst = (existing.poAst ?? 0) + ps.ast;
      existing.poStl = (existing.poStl ?? 0) + ps.stl;
      existing.poBlk = (existing.poBlk ?? 0) + ps.blk;
      existing.poTpm = (existing.poTpm ?? 0) + ps.tpm;
      existing.po40PtGames = (existing.po40PtGames ?? 0) + ps.games40Plus;
      existing.finals40PtGames = (existing.finals40PtGames ?? 0) + ps.finals40Plus;
    }
  }

  // Ensure champion players receive rings even if injured/low GP
  if (champTeam) {
    for (const p of champTeam.players) {
      if (!next[p.id]) {
        next[p.id] = {
          playerId: p.id,
          name: p.name,
          pos: p.pos,
          lastTeamId: champTeam.id,
          seasons: 1,
          gp: 0,
          pts: 0,
          reb: 0,
          ast: 0,
          stl: 0,
          blk: 0,
          fgm: 0,
          fga: 0,
          tpm: 0,
          tpa: 0,
          mvps: 0,
          finalsMvps: 0,
          dpoys: 0,
          roys: 0,
          sixthManAwards: 0,
          allNbaFirst: 0,
          allNbaSecond: 0,
          allNbaThird: 0,
          championships: 0,
          allStarSelections: 0,
          allStarMvps: 0,
          threePointTitles: 0,
          dunkTitles: 0,
          hofScore: 0,
        };
      }
      if (champPlayerIds.has(p.id)) {
        next[p.id].championships += 1;
      }
    }
  }

  // Finals MVP credit
  if (finalsMvp) {
    const fmvpRec = Object.values(next).find(
      (c) => c.name === finalsMvp.name && c.lastTeamId === finalsMvp.teamId
    );
    if (fmvpRec) fmvpRec.finalsMvps += 1;
  }

  // Regular-season awards credit
  if (awards) {
    if (awards.mvp && next[awards.mvp.playerId]) next[awards.mvp.playerId].mvps += 1;
    if (awards.dpoy && next[awards.dpoy.playerId]) next[awards.dpoy.playerId].dpoys += 1;
    if (awards.roy && next[awards.roy.playerId]) next[awards.roy.playerId].roys += 1;
    if (awards.sixthMan && next[awards.sixthMan.playerId]) next[awards.sixthMan.playerId].sixthManAwards += 1;
    for (const w of awards.allNbaFirst) {
      if (next[w.playerId]) next[w.playerId].allNbaFirst += 1;
    }
    for (const w of awards.allNbaSecond) {
      if (next[w.playerId]) next[w.playerId].allNbaSecond += 1;
    }
    for (const w of awards.allNbaThird) {
      if (next[w.playerId]) next[w.playerId].allNbaThird += 1;
    }
  }

  // All-Star Weekend accolades credit
  if (allStar && allStar.stage !== 'preview') {
    for (const entry of [...allStar.eastRoster, ...allStar.westRoster]) {
      const rec = next[entry.playerId];
      if (rec) rec.allStarSelections = (rec.allStarSelections ?? 0) + 1;
    }
    if (allStar.gameResult?.mvp.playerId && next[allStar.gameResult.mvp.playerId]) {
      const rec = next[allStar.gameResult.mvp.playerId];
      rec.allStarMvps = (rec.allStarMvps ?? 0) + 1;
    }
    if (allStar.threePointContest?.championId && next[allStar.threePointContest.championId]) {
      const rec = next[allStar.threePointContest.championId];
      rec.threePointTitles = (rec.threePointTitles ?? 0) + 1;
    }
    if (allStar.dunkContest?.championId && next[allStar.dunkContest.championId]) {
      const rec = next[allStar.dunkContest.championId];
      rec.dunkTitles = (rec.dunkTitles ?? 0) + 1;
    }
  }

  // Recalculate HoF index
  for (const rec of Object.values(next)) {
    rec.hofScore = computeHofScore(rec);
  }

  return next;
}

/**
 * Evaluates newly retired players and inducts qualifying legends into the Hall of Fame.
 */
export function inductRetiredToHallOfFame(
  careerStats: Record<string, PlayerCareerStats>,
  retiredPlayers: { id: string; name: string; teamId: string; ovr: number }[],
  inductedSeason: string,
  existingInducteeIds: Set<string>
): { careerStats: Record<string, PlayerCareerStats>; newInductees: HallOfFameInductee[] } {
  const nextCareer = structuredClone(careerStats);
  const newInductees: HallOfFameInductee[] = [];

  for (const rp of retiredPlayers) {
    const rec = nextCareer[rp.id];
    if (rec) {
      rec.retiredSeason = inductedSeason;
      rec.hofScore = computeHofScore(rec);
    }

    if (existingInducteeIds.has(rp.id)) continue;

    // Qualifying criteria: strong career HoF score, major award, or legendary veteran retiring at high OVR
    const allNbaTotal = rec ? rec.allNbaFirst + rec.allNbaSecond + rec.allNbaThird : 0;
    const qualified =
      (rec &&
        (rec.hofScore >= 42 ||
          rec.mvps >= 1 ||
          rec.finalsMvps >= 1 ||
          (rec.championships >= 1 && allNbaTotal >= 1) ||
          rec.pts >= 1600)) ||
      rp.ovr >= 83;

    if (qualified) {
      const gp = Math.max(1, rec?.gp ?? 1);
      const ppg = rec ? round1(rec.pts / gp) : 0;
      const rpg = rec ? round1(rec.reb / gp) : 0;
      const apg = rec ? round1(rec.ast / gp) : 0;
      const honors: string[] = [];
      if (rec?.championships) honors.push(`우승 ${rec.championships}회`);
      if (rec?.mvps) honors.push(`MVP ${rec.mvps}회`);
      if (rec?.finalsMvps) honors.push(`파이널 MVP ${rec.finalsMvps}회`);
      if (allNbaTotal) honors.push(`All-NBA ${allNbaTotal}회`);
      if (honors.length === 0) honors.push(`베테랑 레전드 은퇴 (OVR ${rp.ovr})`);

      newInductees.push({
        playerId: rp.id,
        name: rp.name,
        pos: rec?.pos ?? 'F',
        primaryTeamId: rec?.lastTeamId ?? rp.teamId,
        inductedSeason,
        hofScore: rec ? rec.hofScore : 50,
        seasons: rec?.seasons ?? 1,
        totalPts: rec?.pts ?? 0,
        careerPpg: ppg,
        careerRpg: rpg,
        careerApg: apg,
        mvps: rec?.mvps ?? 0,
        finalsMvps: rec?.finalsMvps ?? 0,
        championships: rec?.championships ?? 0,
        allNbaTotal,
        summary: honors.join(' · '),
      });
    }
  }

  return { careerStats: nextCareer, newInductees };
}

/**
 * Phase 25: 시즌 어워드(MVP/DPOY/All-NBA/ROY/6MOY) 수상 내역을 선수 accolades에 누적 기록한다.
 * 이후 슈퍼맥스(DVPE 35%) · 로즈 룰(30%) 자격 판정에 자동 반영된다.
 */
export function applySeasonAwardsToPlayers(
  teams: Team[],
  awards: SeasonAwards,
  seasonStartYear: number
): Team[] {
  const byPlayer = new Map<string, import('../../types/game').PlayerAccolade[]>();
  const add = (w: AwardWinner | null | undefined, type: import('../../types/game').PlayerAccolade['type']) => {
    if (!w) return;
    const list = byPlayer.get(w.playerId) ?? [];
    list.push({ seasonStartYear, type });
    byPlayer.set(w.playerId, list);
  };
  add(awards.mvp, 'mvp');
  add(awards.dpoy, 'dpoy');
  add(awards.roy, 'roy');
  add(awards.sixthMan, 'sixth_man');
  for (const w of awards.allNbaFirst) add(w, 'all_nba_1');
  for (const w of awards.allNbaSecond) add(w, 'all_nba_2');
  for (const w of awards.allNbaThird) add(w, 'all_nba_3');
  if (byPlayer.size === 0) return teams;

  return teams.map((t) => {
    if (!t.players.some((p) => byPlayer.has(p.id))) return t;
    return {
      ...t,
      players: t.players.map((p) => {
        const added = byPlayer.get(p.id);
        if (!added) return p;
        const existing = p.accolades ?? [];
        const seen = new Set(existing.map((a) => `${a.seasonStartYear}:${a.type}`));
        const merged = [...existing];
        for (const a of added) {
          const k = `${a.seasonStartYear}:${a.type}`;
          if (!seen.has(k)) {
            seen.add(k);
            merged.push(a);
          }
        }
        return { ...p, accolades: merged };
      }),
    };
  });
}

