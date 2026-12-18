import type { GameResult, HiddenArchetypeTrigger, Player, PlayerBoxLine, PlayoffAdjustmentId, Team } from '../types/game';
import { getGLeagueAdaptationMultiplier } from './analyticsDevEngine';
import { ARCHETYPE_EDGE_CENTER, computeArchetypeMatchEffect } from './archetypeEngine';
import { computePlayerBadgeMatchModifiers } from './badgeEngine';
import { computeTeamStaffSynergy } from './frontOfficeEngine';
import { hasMinuteRestriction, shouldRestPlayerForGame } from './medicalEngine';
import { computeChemistryMatchModifier } from './narrativeEngine';
import { computeSeriesAdjustmentModifiers } from './playoffTacticsEngine';
import {
  computeHiddenArchetypeEdge,
  computeTeamHiddenChemistryEdge,
  isNationalTvGame,
  type HiddenGameContext,
} from './hiddenArchetypeEngine';

/** 아키타입 off/def 효과 → 팀 전력 능력치 포인트 환산 배율 (Primary 100% · Secondary 50% 합산값 기준) */
export const ARCHETYPE_STRENGTH_SCALE = 2.0;
/** 플레이오프 클러치 아키타입 가산 배율 */
export const ARCHETYPE_CLUTCH_SCALE = 1.2;

function randNormal(): number {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function getAvailableRotation(team: Team, isB2B: boolean, isPlayoff: boolean): Player[] {
  const nbaActive = team.players.filter((p) => !p.gLeagueAssigned);
  const basePool = nbaActive.length >= 8 ? nbaActive : team.players;
  const available = basePool.filter((p) => !shouldRestPlayerForGame(p, isB2B, isPlayoff).resting);
  const healthyFallback = basePool.filter((p) => !p.injury || p.injury.gamesOut <= 0);
  const pool = available.length >= 8 ? available : healthyFallback.length >= 8 ? healthyFallback : basePool;
  const starterSet = new Set(team.starterIds ?? []);
  return [...pool]
    .sort((a, b) => {
      const aStart = starterSet.has(a.id) ? 0 : 1;
      const bStart = starterSet.has(b.id) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return Number(a.isTwoWay) - Number(b.isTwoWay) || b.ovr - a.ovr;
    })
    .slice(0, 10);
}

export function computeTeamStrength(
  team: Team,
  rotation: Player[],
  isHome: boolean,
  isPlayoff = false,
  hiddenCtx?: HiddenGameContext
): { off: number; def: number; paceDelta: number; hiddenTriggers: HiddenArchetypeTrigger[] } {
  const hiddenTriggers: HiddenArchetypeTrigger[] = [];
  const top8 = rotation.slice(0, 8);
  const weights = [0.22, 0.18, 0.15, 0.13, 0.11, 0.08, 0.07, 0.06];
  let off = 0;
  let def = 0;
  let paceDelta = 0;
  let teamDimerBoost = 0;

  top8.forEach((p, idx) => {
    const w = weights[idx] ?? 0.05;
    const fat = p.fatigue ?? 0;
    const fatPenalty = fat >= 85 ? 3.2 : fat >= 72 ? 1.5 : 0;
    const adaptMult = getGLeagueAdaptationMultiplier(p);
    const bMod = computePlayerBadgeMatchModifiers(p);
    const clutchEdge = isPlayoff ? bMod.clutchBonus * 18 : 0;
    const badgeOffEdge = (bMod.offBonus + bMod.threeBonus * 0.45 + bMod.rimBonus * 0.45 - 0.024) * 28 + clutchEdge;
    const badgeDefEdge = (bMod.defBonus - 0.015) * 32;
    teamDimerBoost = Math.max(teamDimerBoost, bMod.teamDimerBonus * 35);

    // Phase 22: 아키타입 경기 효과 (Primary 100% + Secondary 50%) — 리그 평균 중심값을 빼 득점 환경 유지
    const arch = computeArchetypeMatchEffect(p);
    const archOff =
      (arch.off - ARCHETYPE_EDGE_CENTER.off) * ARCHETYPE_STRENGTH_SCALE + (isPlayoff ? arch.clutch * ARCHETYPE_CLUTCH_SCALE : 0);
    const archDef = (arch.def - ARCHETYPE_EDGE_CENTER.def) * ARCHETYPE_STRENGTH_SCALE;

    // Phase 22: 히든 아키타입(HD) 경기 컨텍스트 효과 — 가장 강한 1개만 (§96-D)
    let hdOff = 0;
    let hdDef = 0;
    if (hiddenCtx) {
      const edge = computeHiddenArchetypeEdge(p, hiddenCtx);
      hdOff = edge.off;
      hdDef = edge.def;
      if (edge.trigger) hiddenTriggers.push(edge.trigger);
    }

    off +=
      Math.max(
        45,
        (p.ratings.off * 0.55 + p.ratings.sht * 0.25 + p.ratings.ply * 0.2) * adaptMult +
          badgeOffEdge +
          archOff +
          hdOff -
          fatPenalty
      ) * w;
    def +=
      Math.max(
        45,
        (p.ratings.def * 0.65 + p.ratings.ath * 0.2 + p.ratings.iq * 0.15) * adaptMult +
          badgeDefEdge +
          archDef +
          hdDef -
          fatPenalty
      ) * w;
  });

  off += teamDimerBoost;

  // Phase 22: 팀 단위 HD (HD-03 바이러스 · HD-04 라커룸 캔서 · HD-10 케미 촉매)
  if (hiddenCtx) {
    const chemEdge = computeTeamHiddenChemistryEdge(team, rotation);
    off += chemEdge.off;
    def += chemEdge.def;
    hiddenTriggers.push(...chemEdge.triggers);
  }

  // Coach archetype micro-modifiers
  if (team.coach.archetype === 'Offensive Guru') off += 1.4;
  if (team.coach.archetype === 'Defensive Mastermind') def += 1.5;
  if (team.coach.archetype === 'Analytics Disciple') {
    off += 0.8;
    def += 0.6;
  }
  if (team.coach.archetype === 'System Coach') {
    off += 0.7;
    def += 0.7;
  }

  // Front Office coaching staff synergy (Head Coach rating + OC/DC bonuses)
  if (team.staff || team.coach.rating) {
    const syn = computeTeamStaffSynergy(team);
    off += syn.offBonus * 0.65;
    def += syn.defBonus * 0.65;
  }

  // Phase 8C: Locker-room chemistry efficiency modifier (§49)
  if (team.chemistry !== undefined) {
    const chemMod = computeChemistryMatchModifier(team);
    off += chemMod.offDelta;
    def += chemMod.defDelta;
  }

  // User tactics modifiers
  const tac = team.tactics;
  if (tac) {
    if (tac.offense === 'pace_space') {
      off += 1.4;
      def -= 0.7;
      paceDelta += 2.2;
    } else if (tac.offense === 'motion') {
      off += 0.9;
      def += 0.2;
    } else if (tac.offense === 'paint_attack') {
      off += 1.0;
      paceDelta -= 1.2;
    }

    if (tac.defense === 'switch_all') {
      def += 1.2;
    } else if (tac.defense === 'drop') {
      def += 0.8;
      paceDelta -= 1.0;
    } else if (tac.defense === 'press') {
      def += 1.5;
      off -= 0.5;
      paceDelta += 2.5;
    }

    if (tac.pace === 'fast') paceDelta += 3.0;
    if (tac.pace === 'slow') paceDelta -= 3.0;
  }

  if (isHome) {
    off += 1.4;
    def += 1.0;
  }
  return { off, def, paceDelta, hiddenTriggers };
}

function splitIntoQuarters(total: number, hasOt: boolean): number[] {
  const regTotal = hasOt ? total - Math.max(8, Math.round(10 + randNormal() * 2.5)) : total;
  const q1 = Math.max(15, Math.round(regTotal * (0.24 + (Math.random() - 0.5) * 0.05)));
  const q2 = Math.max(15, Math.round(regTotal * (0.25 + (Math.random() - 0.5) * 0.05)));
  const q3 = Math.max(15, Math.round(regTotal * (0.25 + (Math.random() - 0.5) * 0.05)));
  const q4 = Math.max(14, regTotal - q1 - q2 - q3);
  if (hasOt) {
    const ot = Math.max(4, total - (q1 + q2 + q3 + q4));
    return [q1, q2, q3, q4, ot];
  }
  return [q1, q2, q3, q4];
}

function generateBoxScore(rotation: Player[], teamScore: number, isOt: boolean, isPlayoff: boolean): PlayerBoxLine[] {
  const totalMin = isOt ? 265 : 240;
  const baseMinWeights = [36, 34, 32, 30, 28, 22, 19, 16, 13, 10];
  const rawWeights = rotation.map((p, i) => {
    const base = baseMinWeights[i] ?? 8;
    if (!isPlayoff && hasMinuteRestriction(p)) return Math.min(base, 22);
    return base;
  });
  const minSum = rawWeights.reduce((a, b) => a + b, 0);
  const normMins = rawWeights.map((m, i) => {
    const scaled = Math.max(6, Math.round((m / minSum) * totalMin));
    if (!isPlayoff && hasMinuteRestriction(rotation[i])) return Math.min(24, scaled);
    return scaled;
  });

  // Distribute team points proportional to offensive rating, hidden usage/touches tendency, badges, and minutes
  const scoreWeights = rotation.map((p, i) => {
    const tend = p.hiddenProfile?.tendencies;
    const bMod = computePlayerBadgeMatchModifiers(p);
    const touchesFactor = tend ? 0.72 + (tend.touches / 100) * 0.62 : 1.0;
    const arch = computeArchetypeMatchEffect(p);
    const offPower =
      Math.pow(Math.max(55, p.ratings.off) / 70, 2.75) * touchesFactor * (1 + bMod.offBonus) * Math.max(0.6, 1 + arch.usage);
    return offPower * (normMins[i] / 30) * (0.82 + Math.random() * 0.36);
  });
  const swSum = scoreWeights.reduce((a, b) => a + b, 0);
  const rawPts = scoreWeights.map((w) => Math.max(0, Math.round((w / swSum) * teamScore)));

  // Adjust rounding difference to match exact teamScore
  const diff = teamScore - rawPts.reduce((a, b) => a + b, 0);
  if (rawPts.length > 0) {
    rawPts[0] = Math.max(0, rawPts[0] + diff);
  }

  return rotation.map((p, i) => {
    const pts = rawPts[i];
    const min = normMins[i];
    const pos = p.pos.toUpperCase();
    const isBig = pos.includes('C') || pos.includes('PF');
    const isGuard = pos.includes('PG') || pos.includes('SG');
    const sr = p.subRatings;
    const tend = p.hiddenProfile?.tendencies;
    const bMod = computePlayerBadgeMatchModifiers(p);
    const arch = computeArchetypeMatchEffect(p);

    // Free throws driven by hidden drawFoul tendency, physical_finisher badge, and freeThrow subRating
    const ftRate = tend
      ? (0.09 + (tend.drawFoul / 100) * 0.21) * bMod.ftaMult * (1 + arch.ftRate)
      : 0.14 + Math.random() * 0.14;
    const ftm = Math.min(pts, Math.max(0, Math.round(pts * ftRate * (0.75 + Math.random() * 0.5))));
    const ftPct = sr ? Math.min(0.95, Math.max(0.52, 0.45 + (sr.freeThrow - 42) / 114)) : 0.79;
    const fta = ftm > 0 ? Math.max(ftm, Math.round(ftm / ftPct)) : Math.random() < 0.2 ? 1 : 0;

    // 3PT share driven directly by hidden shotThree tendency & threePoint subRating (Gobert takes 0, Curry bombs 3s!)
    const remPts = Math.max(0, pts - ftm);
    let threeShare: number;
    if (tend && sr) {
      threeShare = tend.shotThree <= 8 || sr.threePoint < 46 ? 0 : Math.min(0.68, (tend.shotThree / 100) * 0.62);
      // 아키타입 슛 선택: three(+) 는 외곽 비중↑, rim(+) 는 림 어택 비중↑(=3점 비중↓)
      if (threeShare > 0) threeShare = Math.min(0.72, Math.max(0, threeShare + arch.three - arch.rim * 0.5));
    } else {
      threeShare = isGuard ? 0.36 : pos.includes('SF') ? 0.3 : 0.16;
    }
    const tpm = threeShare <= 0 ? 0 : Math.min(Math.floor(remPts / 3), Math.max(0, Math.round((remPts * threeShare) / 3)));
    const twoPts = Math.max(0, remPts - tpm * 3);
    const twoM = Math.floor(twoPts / 2);
    const fgm = tpm + twoM;
    const adjustedPts = fgm * 2 + tpm + ftm;
    const finalFtm = ftm + (pts - adjustedPts);
    const finalFta = Math.max(finalFtm, fta);

    const effShoot = sr ? (sr.closeShot * 0.45 + sr.midRange * 0.25 + sr.threePoint * 0.3) : p.ratings.sht;
    const fgPct = Math.min(
      0.68,
      Math.max(0.35, 0.435 + (effShoot - 73) * 0.004 + bMod.rimBonus * 0.5 + bMod.midBonus * 0.3 + arch.fgPct + (Math.random() - 0.5) * 0.1)
    );
    const fga = Math.max(fgm, Math.round(fgm / fgPct));
    const threePct = sr
      ? Math.min(0.47, Math.max(0.24, 0.28 + (sr.threePoint - 55) * 0.0038 + bMod.threeBonus + arch.threePct))
      : Math.max(0.28, 0.35 + (p.ratings.sht - 75) * 0.004);
    const tpa = tpm > 0 ? Math.max(tpm, Math.round(tpm / threePct)) : threeShare > 0.15 && Math.random() < 0.45 ? 1 : 0;

    // Rebounds driven by defRebound/offRebound subRatings, crashGlass tendency, and rebounding badges
    const rebBase = sr
      ? ((sr.defRebound * 0.7 + sr.offRebound * 0.3 - 38) / 5.4) * (1 + bMod.rebBonus + arch.reb)
      : isBig ? 9.2 : pos.includes('SF') ? 5.2 : 3.4;
    const reb = Math.max(0, Math.round(Math.max(1.2, rebBase) * (min / 32) * (0.65 + Math.random() * 0.7)));

    // Assists driven by passVision/passAccuracy + passOut tendency + playmaking badges (Jokic/Luka/Trae shine!)
    const astBase = sr && tend
      ? ((sr.passVision * 0.55 + sr.passAccuracy * 0.45 - 40) / 8.8) *
        (0.55 + (tend.passOut / 100) * 0.95) *
        Math.max(0.3, 1 + bMod.astBonus + arch.ast)
      : (pos.includes('PG') ? 7.4 : isGuard ? 4.0 : 2.5) * (p.ratings.ply / 80);
    const ast = Math.max(0, Math.round(Math.max(0.4, astBase) * (min / 32) * (0.6 + Math.random() * 0.8)));

    // Steals & Blocks driven by steal/block subRatings + defensive tendencies + defensive badges
    const stlSkill = sr ? sr.steal / 80 : p.ratings.def / 82;
    const stlTend = tend ? 0.6 + ((tend.onBallSteal + tend.passInterception) / 200) * 0.85 : 1.0;
    const stl = Math.max(0, Math.round(stlSkill * stlTend * (1 + bMod.stlBonus + arch.stl) * (min / 34) * (Math.random() * 1.9)));

    const blkSkill = sr ? Math.max(0.15, (sr.block - 32) / 34) : isBig ? 1.5 : 0.4;
    const blk = Math.max(0, Math.round(blkSkill * (1 + bMod.blkBonus + arch.blk) * (min / 34) * (Math.random() * 1.65)));

    return {
      playerId: p.id,
      name: p.name,
      pos: p.pos,
      min,
      pts,
      reb,
      ast,
      stl,
      blk,
      fgm,
      fga,
      tpm,
      tpa,
      ftm: Math.max(0, finalFtm),
      fta: Math.max(0, finalFta),
    };
  });
}

export function simulateMatch(
  gameId: string,
  date: string,
  homeTeam: Team,
  awayTeam: Team,
  isPreseason: boolean,
  isPlayoff = false,
  roundLabel?: string,
  matchOpts?: {
    homeB2B?: boolean;
    awayB2B?: boolean;
    eventType?: GameResult['eventType'];
    eventLabel?: string;
    seriesAdjustments?: {
      home?: PlayoffAdjustmentId;
      away?: PlayoffAdjustmentId;
    };
  }
): GameResult {
  const homeRot = getAvailableRotation(homeTeam, Boolean(matchOpts?.homeB2B), isPlayoff);
  const awayRot = getAvailableRotation(awayTeam, Boolean(matchOpts?.awayB2B), isPlayoff);

  const nationalTv = isNationalTvGame(gameId, matchOpts?.eventType, isPlayoff);
  const homeCtx: HiddenGameContext = {
    gameId,
    date,
    isPlayoff,
    isHome: true,
    isNationalTv: nationalTv,
    team: homeTeam,
    opponent: awayTeam,
    opponentHasSuperstar: awayRot.some((p) => p.ovr >= 90),
  };
  const awayCtx: HiddenGameContext = {
    ...homeCtx,
    isHome: false,
    team: awayTeam,
    opponent: homeTeam,
    opponentHasSuperstar: homeRot.some((p) => p.ovr >= 90),
  };
  const useHidden = !isPreseason;
  const homeStr = computeTeamStrength(homeTeam, homeRot, true, isPlayoff, useHidden ? homeCtx : undefined);
  const awayStr = computeTeamStrength(awayTeam, awayRot, false, isPlayoff, useHidden ? awayCtx : undefined);

  if (isPlayoff && matchOpts?.seriesAdjustments) {
    const hMod = computeSeriesAdjustmentModifiers(
      homeTeam,
      awayTeam,
      matchOpts.seriesAdjustments.home,
      matchOpts.seriesAdjustments.away
    );
    const aMod = computeSeriesAdjustmentModifiers(
      awayTeam,
      homeTeam,
      matchOpts.seriesAdjustments.away,
      matchOpts.seriesAdjustments.home
    );
    homeStr.off += hMod.offDelta;
    homeStr.def += hMod.defDelta;
    homeStr.paceDelta += hMod.paceDelta;
    awayStr.off += aMod.offDelta;
    awayStr.def += aMod.defDelta;
    awayStr.paceDelta += aMod.paceDelta;
  }

  const leagueAvg = (isPlayoff ? 109.5 : 114.2) + (homeStr.paceDelta + awayStr.paceDelta) * 0.5;
  const homeExp = leagueAvg + (homeStr.off - awayStr.def) * 0.68;
  const awayExp = leagueAvg + (awayStr.off - homeStr.def) * 0.68;

  let homeScore = Math.max(82, Math.round(homeExp + randNormal() * 10.2));
  let awayScore = Math.max(82, Math.round(awayExp + randNormal() * 10.2));

  let overtime = false;
  if (homeScore === awayScore) {
    overtime = true;
    const homeOt = Math.max(6, Math.round(11 + randNormal() * 3));
    let awayOt = Math.max(6, Math.round(11 + randNormal() * 3));
    if (homeOt === awayOt) awayOt += Math.random() < 0.5 ? 2 : -2;
    homeScore += homeOt;
    awayScore += Math.max(4, awayOt);
  }

  const homeQuarters = splitIntoQuarters(homeScore, overtime);
  const awayQuarters = splitIntoQuarters(awayScore, overtime);

  return {
    gameId,
    date,
    isPreseason,
    isPlayoff,
    roundLabel,
    eventType: matchOpts?.eventType,
    eventLabel: matchOpts?.eventLabel,
    homeTeamId: homeTeam.id,
    awayTeamId: awayTeam.id,
    homeScore,
    awayScore,
    homeQuarters,
    awayQuarters,
    overtime,
    homeBox: generateBoxScore(homeRot, homeScore, overtime, isPlayoff),
    awayBox: generateBoxScore(awayRot, awayScore, overtime, isPlayoff),
    hiddenTriggers: [...homeStr.hiddenTriggers, ...awayStr.hiddenTriggers],
  };
}

/**
 * 라이브 경기 등 simulateMatch 를 거치지 않은 결과에 대해 HD 발동 기록만 산출.
 * (효과 자체는 라이브 엔진이 별도 반영)
 */
export function computeHiddenTriggersForGame(
  gameId: string,
  date: string,
  homeTeam: Team,
  awayTeam: Team,
  isPlayoff: boolean,
  eventType?: GameResult['eventType']
): HiddenArchetypeTrigger[] {
  const homeRot = getAvailableRotation(homeTeam, false, isPlayoff);
  const awayRot = getAvailableRotation(awayTeam, false, isPlayoff);
  const nationalTv = isNationalTvGame(gameId, eventType, isPlayoff);
  const base: HiddenGameContext = {
    gameId,
    date,
    isPlayoff,
    isHome: true,
    isNationalTv: nationalTv,
    team: homeTeam,
    opponent: awayTeam,
    opponentHasSuperstar: awayRot.some((p) => p.ovr >= 90),
  };
  const out: HiddenArchetypeTrigger[] = [];
  for (const p of homeRot.slice(0, 8)) {
    const e = computeHiddenArchetypeEdge(p, base);
    if (e.trigger) out.push(e.trigger);
  }
  const awayCtx: HiddenGameContext = {
    ...base,
    isHome: false,
    team: awayTeam,
    opponent: homeTeam,
    opponentHasSuperstar: homeRot.some((p) => p.ovr >= 90),
  };
  for (const p of awayRot.slice(0, 8)) {
    const e = computeHiddenArchetypeEdge(p, awayCtx);
    if (e.trigger) out.push(e.trigger);
  }
  out.push(...computeTeamHiddenChemistryEdge(homeTeam, homeRot).triggers);
  out.push(...computeTeamHiddenChemistryEdge(awayTeam, awayRot).triggers);
  return out;
}
