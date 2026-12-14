import { proSeason } from './prospectJourney';
import type {
  AwardWinner,
  HallOfFameInductee,
  InboxMessage,
  Player,
  PlayerCareerStats,
  PlayerSeasonStats,
  SeasonAwards,
  Team,
} from '../types/game';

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
  mode:'major'|'rotation'|'leaders'='major'
): { candidates: CandidateRow[]; minGp: number } {
  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const playerMap = new Map<string, { player: Player; team: Team }>();
  const starterSet = new Set<string>();

  for (const t of teams) {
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

  const allStats = Object.values(playerStats).filter((s) => s.gp > 0&&!s.playerId.startsWith('hardship-'));
  if (allStats.length === 0) return { candidates: [], minGp: 1 };

  const maxGp = Math.max(...allStats.map((s) => s.gp));
  // Modern NBA 65-game rule scaled proportionally for mid-season races
  const complete=teams.some(t=>(t.wins??0)+(t.losses??0)>=82)||maxGp>=82;
  const minGp=complete?(mode==='major'?65:mode==='leaders'?58:30):Math.max(1,Math.floor(maxGp*.6));

  const candidates: CandidateRow[] = allStats
    .filter((s) => s.gp >= minGp&&(!complete||mode!=='major'||s.twentyMinutes===undefined||s.twentyMinutes+Math.min(2,s.fifteenMinutes??0)>=65))
    .map((stat) => {
      const found = playerMap.get(stat.playerId);
      const team = found?.team ?? teamMap.get(stat.teamId) ?? null;
      const player = found?.player ?? null;
      const gp = Math.max(1, stat.gp);
      const teamGp = team ? Math.max(1, (team.wins ?? 0) + (team.losses ?? 0)) : 1;
      const winPct = team ? (team.wins ?? 0) / teamGp : 0.5;
      const draftStr = player?.draft ?? '';
      const isRookie=player?.rookieMeta
        ?(player.rookieMeta.entryYear??player.rookieMeta.draftYear)===seasonStartYear
        :draftStr.includes(String(seasonStartYear));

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
        isStarter: stat.starts===undefined?starterSet.has(stat.playerId):stat.starts*2>=gp,
        isRookie,
      };
    });

  return { candidates, minGp };
}

function toAwardWinner(c: CandidateRow, score: number): AwardWinner {
  return {
    playerId: c.stat.playerId,
    name: c.stat.name,
    teamId: c.team?.id ?? c.stat.teamId,
    pos: c.stat.pos,
    ovr: c.player?.ovr ?? 80,
    gp: c.stat.gp,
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
 */
export function computeSeasonAwards(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  season: string,
  seasonStartYear: number
): SeasonAwards {
  const { candidates } = buildCandidates(teams, playerStats, seasonStartYear);

  const rotation=buildCandidates(teams,playerStats,seasonStartYear,'rotation').candidates;
  if (!rotation.length&&!candidates.length) {
    return {
      season,
      mvp: null,
      dpoy: null,
      roy: null,
      sixthMan: null,
      allNbaFirst: [],
      allNbaSecond: [],
      allNbaThird: [],
    };
  }

  const mvpRanked = [...candidates]
    .map((c) => ({ c, s: mvpScore(c) }))
    .sort((a, b) => b.s - a.s);

  const dpoyRanked = [...candidates]
    .map((c) => ({ c, s: dpoyScore(c) }))
    .sort((a, b) => b.s - a.s);

  const royPool=rotation.filter(c=>c.isRookie);
  const royRanked = [...royPool]
    .map((c) => ({ c, s: royScore(c) }))
    .sort((a, b) => b.s - a.s);

  const benchPool = rotation.filter((c) => !c.isStarter && c.mpg >= 12);
  const sixthRanked = [...benchPool]
    .map((c) => ({ c, s: sixthManScore(c) }))
    .sort((a, b) => b.s - a.s);

  const top15 = mvpRanked.slice(0, 15).map((x) => toAwardWinner(x.c, x.s));

  return {
    season,
    mvp: mvpRanked[0] ? toAwardWinner(mvpRanked[0].c, mvpRanked[0].s) : null,
    dpoy: dpoyRanked[0] ? toAwardWinner(dpoyRanked[0].c, dpoyRanked[0].s) : null,
    roy: royRanked[0] ? toAwardWinner(royRanked[0].c, royRanked[0].s) : null,
    sixthMan: sixthRanked[0] ? toAwardWinner(sixthRanked[0].c, sixthRanked[0].s) : null,
    allNbaFirst: top15.slice(0, 5),
    allNbaSecond: top15.slice(5, 10),
    allNbaThird: top15.slice(10, 15),
  };
}

/**
 * Returns Top 5 MVP race contenders for live mid-season tracking.
 */
export function computeMvpRaceTop5(
  teams: Team[],
  playerStats: Record<string, PlayerSeasonStats>,
  seasonStartYear: number
): AwardWinner[] {
  const { candidates } = buildCandidates(teams, playerStats, seasonStartYear);
  return [...candidates]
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
  const { candidates } = buildCandidates(teams, playerStats, seasonStartYear,'leaders');
  const topBy = (fn: (c: CandidateRow) => number) =>
    [...candidates]
      .sort((a, b) => fn(b) - fn(a))
      .slice(0, 5)
      .map((c) => toAwardWinner(c, fn(c)));

  const tpm = [...candidates]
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

type ClosingPlayer = Pick<import('../types/game').FreeAgent,
  'id' | 'name' | 'pos' | 'prevTeamId' | 'careerId' | 'rookieMeta' | 'availability'
>;

/**
 * Merges a completed season's stats, awards, All-Star honors, and championship rings into persistent multi-season careerStats.
 */
export function mergeSeasonIntoCareerStats(
  prevCareer: Record<string, PlayerCareerStats>,
  playerStats: Record<string, PlayerSeasonStats>,
  teams: Team[],
  awards: SeasonAwards | null,
  championId: string | null,
  finalsMvp: { playerId?:string; name: string; teamId: string } | null,
  allStar?: import('../types/game').AllStarWeekendState | null,
  departed: ClosingPlayer[] = [],
  year?: number
): Record<string, PlayerCareerStats> {
  const next: Record<string, PlayerCareerStats> = structuredClone(prevCareer);

  // Build championship roster set
  const champTeam = championId ? teams.find((t) => t.id === championId) : null;
  const champPlayerIds = new Set(champTeam ? champTeam.players.map((p) => p.id) : []);

  // Merge stats
  for (const s of Object.values(playerStats)) {
    if (s.gp <= 0||s.playerId.startsWith('hardship-')) continue;
    const existing = next[s.playerId];
    if (!existing) {
      next[s.playerId] = {
        playerId: s.playerId,
        name: s.name,
        pos: s.pos,
        lastTeamId: s.teamId,
        seasons: 1,
        gp: s.gp,
        minutes:s.min,
        rotationSeasons:Number(s.gp>=30&&s.min/s.gp>=15),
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
        hofScore: 0,
      };
    } else {
      existing.lastTeamId = s.teamId;
      existing.seasons += 1;
      if(existing.minutes!==undefined||!existing.gp)existing.minutes=(existing.minutes??0)+s.min;
      if(s.gp>=30&&s.min/s.gp>=15)existing.rotationSeasons=(existing.rotationSeasons??0)+1;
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

  // 결장은 실제 출전과 별도다. 무출장 신인도 경력은 남기되 출전 시즌은 만들지 않는다.
  const accounted = new Set<string>();
  function recordHealth(id: string, athlete: ClosingPlayer, club: string, onRoster: boolean) {
    if (accounted.has(id)) return;
    const { availability, rookieMeta } = athlete;
    const mark = year === undefined || availability?.year === year ? availability : undefined;
    // 시장에만 머문 선수의 이전 시즌 의료 기록을 다시 더하지 않는다.
    if (!onRoster && !playerStats[id] && !mark?.missed) return;
    accounted.add(id);
    if (!next[id] && (rookieMeta || mark?.missed)) {
      next[id] = {
        playerId: id, name: athlete.name, pos: athlete.pos, lastTeamId: club,
        seasons: 0, gp: 0, minutes: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0,
        fgm: 0, fga: 0, tpm: 0, tpa: 0,
        mvps: 0, finalsMvps: 0, dpoys: 0, roys: 0, sixthManAwards: 0,
        allNbaFirst: 0, allNbaSecond: 0, allNbaThird: 0, championships: 0, hofScore: 0,
      };
    }
    const record = next[id];
    if (!record) return;
    if (rookieMeta) {
      record.prospectId = rookieMeta.prospectId;
      record.draftYear = rookieMeta.draftYear;
    }
    if (mark) record.absences = (record.absences ?? 0) + mark.missed;
  }

  for (const team of teams) {
    for (const p of team.players) recordHealth(p.id, p, team.id, true);
  }
  for (const f of departed) {
    recordHealth(f.careerId ?? f.rookieMeta?.careerId ?? f.id, f, f.prevTeamId ?? 'FA', false);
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
    const fmvpRec = finalsMvp.playerId ? next[finalsMvp.playerId] : Object.values(next).find(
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
    const line = playerStats[rec.playerId];
    if (line?.prospectId && !rec.prospectId) {
      rec.prospectId = line.prospectId;
      rec.draftYear = line.draftYear;
    }
    if (year && rec.prospectId && line?.gp > 0 && !rec.route?.some(r => r.year === year)) {
      (rec.route ??= []).push(proSeason(line, year));
    }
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
