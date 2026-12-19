import type { GameResult, HiddenArchetypeTrigger, Player, PlayerBoxLine, PlayoffAdjustmentId, Team } from '../../types/game';
import { getGLeagueAdaptationMultiplier } from '../analytics/analyticsDevEngine';
import { ARCHETYPE_EDGE_CENTER, computeArchetypeMatchEffect } from './archetypeEngine';
import { computePlayerBadgeMatchModifiers } from './badgeEngine';
import { isTwoWayRegularSeasonEligible } from '../cba/cbaRulesEngine';
import { computeTeamStaffSynergy } from '../cba/frontOfficeEngine';
import { evaluateLineupStructureAndTactics } from './lineupStructureEngine';
import { hasMinuteRestriction, shouldRestPlayerForGame } from './medicalEngine';
import { computeChemistryMatchModifier } from '../ai/narrativeEngine';
import { computeSeriesAdjustmentModifiers } from './playoffTacticsEngine';
import {
  computeHiddenArchetypeEdge,
  computeTeamHiddenChemistryEdge,
  isNationalTvGame,
  type HiddenGameContext,
} from './hiddenArchetypeEngine';
import {
  chooseAiHalftimeAdjustment,
  evaluateHalftimeAdjustment,
  evaluateSchemeMatchup,
  getCoachSchemeSynergy,
  getVenueAltitudeContext,
} from './tacticsMatchupEngine';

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

export function getAvailableRotation(
  team: Team,
  isB2B: boolean,
  isPlayoff: boolean,
  maxCount = 10
): Player[] {
  // Phase 25 & 26 NBA CBA: 투웨이 선수는 플레이오프 출전 불가 · 정규시즌 최대 50경기 상한
  const cbaEligible = isPlayoff
    ? team.players.filter((p) => !p.isTwoWay)
    : team.players.filter((p) => isTwoWayRegularSeasonEligible(p));
  const rosterPool = cbaEligible.length >= 5 ? cbaEligible : team.players;
  const nbaActive = rosterPool.filter((p) => !p.gLeagueAssigned);
  const basePool = nbaActive.length >= 8 ? nbaActive : rosterPool;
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
    .slice(0, maxCount);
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

  // Phase 25: 농구 구조(스페이싱·메인 핸들러·림 프로텍션·볼호그 중복) + 전술-로스터 정합성 반영
  const structure = evaluateLineupStructureAndTactics(rotation, team.tactics);
  off += structure.totalOffDelta;
  def += structure.totalDefDelta;
  paceDelta += structure.paceDelta;

  // Phase 31: 코치 철학-스킴 일치 시너지
  const coachSyn = getCoachSchemeSynergy(team, team.tactics);
  off += coachSyn.offBonus;
  def += coachSyn.defBonus;

  // Phase 38-B: 트레이닝 캠프 · 5인 주전 라인업 케미스트리 & 멘토링 시너지 반영
  if (typeof team.campChemistryNetRtgBonus === 'number' && team.campChemistryNetRtgBonus !== 0) {
    const clampedBonus = Math.max(-1.5, Math.min(4.8, team.campChemistryNetRtgBonus));
    off += clampedBonus * 0.24;
    def += clampedBonus * 0.20;
  }

  if (isHome) {
    off += 1.4;
    def += 1.0;
  }
  return { off, def, paceDelta, hiddenTriggers };
}

function splitIntoQuarters(total: number, hasOt: boolean, q4Delta = 0): number[] {
  const regTotal = hasOt ? total - Math.max(8, Math.round(10 + randNormal() * 2.5)) : total;
  const q1 = Math.max(15, Math.round(regTotal * (0.245 + (Math.random() - 0.5) * 0.045)));
  const q2 = Math.max(15, Math.round(regTotal * (0.255 + (Math.random() - 0.5) * 0.045)));
  const q3 = Math.max(15, Math.round(regTotal * (0.255 + (Math.random() - 0.5) * 0.045)));
  let q4 = Math.max(14, regTotal - q1 - q2 - q3);
  // 고지대 4쿼터 피로 등으로 4쿼터 비중 미세 보정(합계 유지)
  if (q4Delta !== 0 && !hasOt) {
    const shift = Math.max(-4, Math.min(4, Math.round(q4Delta)));
    const nextQ4 = Math.max(14, q4 + shift);
    const actualShift = nextQ4 - q4;
    q4 = nextQ4;
    const nextQ1 = Math.max(15, q1 - actualShift);
    if (nextQ1 + q2 + q3 + q4 === regTotal) {
      return [nextQ1, q2, q3, q4];
    }
  }
  if (hasOt) {
    const ot = Math.max(4, total - (q1 + q2 + q3 + q4));
    return [q1, q2, q3, q4, ot];
  }
  return [q1, q2, q3, q4];
}

function getPosGroup(pos: string): 'G' | 'W' | 'B' {
  const u = pos.toUpperCase();
  if (u.includes('C')) return 'B';
  if (u.includes('PG') || u === 'SG') return 'G';
  if (u.includes('PF') && !u.includes('SF')) return 'B';
  return 'W';
}

export interface PrecisionBoxOptions {
  scoreDiff: number; // selfScore - oppScore
  isOt: boolean;
  isPlayoff: boolean;
  ownDefense?: Team['tactics'] extends infer T ? T extends { defense: infer D } ? D : never : never;
  oppDefense?: Team['tactics'] extends infer T ? T extends { defense: infer D } ? D : never : never;
  isHighAltitudeAway?: boolean;
  rng?: () => number;
}

/**
 * Phase 31 P0-3: 정밀 박스스코어 & 48분(240분 / 연장 265분) 현실 로테이션 생성기
 * - 주전 5인 32~37분 / 벤치 9~10인(PO 8~9인) 배분, 합계 정확히 240분(연장 265분) 보장
 * - 파울 트러블(4~5F) & 6반칙 퇴장 시 조기 교체 후 동일 포지션 백업에게 출전시간 이관
 * - 20점차 이상 블로우아웃 시 가비지타임 발동: 주전 조기 휴식(25~30분) & 8~12번 딥벤치 투입
 * - PF, TOV, +/-, isStarter, foulTrouble, fouledOut, garbageTime 정밀 산출
 */
export function generatePrecisionBoxScore(
  rotationPool: Player[],
  teamScore: number,
  opts: PrecisionBoxOptions
): { lines: PlayerBoxLine[]; garbageTimeTriggered: boolean } {
  const rand = opts.rng ?? Math.random;
  const { scoreDiff, isOt, isPlayoff, ownDefense, oppDefense, isHighAltitudeAway } = opts;
  const totalMin = isOt ? 265 : 240;
  const garbageTimeTriggered = !isOt && Math.abs(scoreDiff) >= 20;

  // 로테이션 인원 결정: 가비지타임 11~12인, 정규시즌 9~10인(고지대 원정 시 10인), 플레이오프 8~9인
  const desiredSize = garbageTimeTriggered
    ? Math.min(rotationPool.length, 12)
    : isPlayoff
      ? Math.min(rotationPool.length, 9)
      : isHighAltitudeAway
        ? Math.min(rotationPool.length, 10)
        : Math.min(rotationPool.length, rotationPool.length >= 10 ? 10 : 9);
  const rotation = rotationPool.slice(0, Math.max(5, desiredSize));
  const n = rotation.length;

  // 1. 기본 출전시간 템플릿 (정규시즌 주전 34~37분 / 240분 기준)
  const normalTemplate = isPlayoff
    ? [40, 38, 36, 34, 32, 22, 16, 12, 10, 0, 0, 0]
    : [36, 35, 34, 32, 30, 23, 18, 14, 11, 7, 0, 0];
  const garbageTemplate = [29, 28, 27, 26, 25, 22, 19, 17, 15, 13, 10, 9];

  const mins = rotation.map((p, i) => {
    const base = garbageTimeTriggered
      ? (garbageTemplate[i] ?? 8)
      : (normalTemplate[i] ?? 6);
    // 약간의 경기별 변동(±1.5분)
    let m = Math.max(4, base + (rand() - 0.5) * 3);
    if (isOt) m *= totalMin / 240;
    if (!isPlayoff && hasMinuteRestriction(p)) {
      m = Math.min(m, 23);
    }
    return m;
  });

  // 2. 개인 파울(PF 0..6) & 파울 트러블 조기 교체 시뮬레이션
  const pressFoulBoost = ownDefense === 'press' || ownDefense === 'blitz_pnr' ? 0.55 : 0;
  const pfList: number[] = [];
  const foulTroubleFlags: boolean[] = [];
  const fouledOutFlags: boolean[] = [];

  for (let i = 0; i < n; i++) {
    const p = rotation[i];
    const sr = p.subRatings;
    const posGroup = getPosGroup(p.pos);
    const bigFoulRate = posGroup === 'B' ? 0.55 : posGroup === 'W' ? 0.15 : 0;
    const discipline = sr ? (100 - sr.helpDefIQ) * 0.018 : (100 - p.ratings.iq) * 0.015;
    const minFactor = mins[i] / 32;
    const expectedPf = (1.65 + bigFoulRate + discipline + pressFoulBoost) * minFactor;
    const noise = (rand() + rand() - 1) * 1.9;
    let pf = Math.max(0, Math.min(6, Math.round(expectedPf + noise)));
    // 극단적 6파울 폭주 방지 (주전 기준 ~4~6% 확률로 6파울 퇴장, ~12% 확률로 5파울/조기 4파울 트러블)
    if (pf === 6 && rand() < 0.42) pf = 5;
    if (i >= 5 && pf >= 5 && mins[i] < 18) pf = Math.min(4, pf);

    pfList.push(pf);
    const isStarter = i < 5;
    const fouledOut = pf >= 6;
    const foulTrouble = fouledOut || (isStarter && (pf === 5 || (pf === 4 && rand() < 0.35)));
    fouledOutFlags.push(fouledOut);
    foulTroubleFlags.push(foulTrouble);
  }

  // 파울 트러블/6반칙 퇴장 주전의 출전시간 축소 → 동일 포지션군 벤치 백업에게 이관
  for (let i = 0; i < Math.min(5, n); i++) {
    if (!foulTroubleFlags[i]) continue;
    const cut = fouledOutFlags[i]
      ? Math.min(mins[i] - 18, 7 + rand() * 3)
      : Math.min(mins[i] - 21, 4 + rand() * 2.5);
    if (cut <= 0) continue;
    mins[i] -= cut;

    const myGroup = getPosGroup(rotation[i].pos);
    let backupIdx = -1;
    for (let j = 5; j < n; j++) {
      if (!fouledOutFlags[j] && getPosGroup(rotation[j].pos) === myGroup) {
        backupIdx = j;
        break;
      }
    }
    if (backupIdx < 0 && n > 5) backupIdx = 5;
    if (backupIdx >= 5) {
      mins[backupIdx] += cut;
    }
  }

  // 3. 합계 정확히 240분(연장 265분) 정규화 및 정수 보정
  const rawSum = mins.reduce((a, b) => a + b, 0);
  const normMins = mins.map((m, i) => {
    const cap = !isPlayoff && hasMinuteRestriction(rotation[i]) ? 24 : isOt ? 47 : 42;
    const floor = garbageTimeTriggered && i >= 7 ? 5 : 4;
    return Math.max(floor, Math.min(cap, Math.round((m / Math.max(1, rawSum)) * totalMin)));
  });

  let remain = totalMin - normMins.reduce((a, b) => a + b, 0);
  let guard = 0;
  while (remain !== 0 && guard < 120) {
    const step = remain > 0 ? 1 : -1;
    // 여력이 있는 선수에게 1분씩 가감 (가비지타임이면 벤치 우선, 정상 경기면 주전/식스맨 우선)
    const order = Array.from({ length: n }, (_, idx) => idx).sort((a, b) => {
      if (garbageTimeTriggered) {
        return step > 0 ? b - a : a - b;
      }
      return step > 0 ? a - b : b - a;
    });
    let adjusted = false;
    for (const idx of order) {
      if (remain === 0) break;
      const cap = !isPlayoff && hasMinuteRestriction(rotation[idx]) ? 24 : fouledOutFlags[idx] ? 32 : isOt ? 47 : 42;
      const floor = 3;
      if (step > 0 && normMins[idx] < cap) {
        normMins[idx] += 1;
        remain -= 1;
        adjusted = true;
      } else if (step < 0 && normMins[idx] > floor) {
        normMins[idx] -= 1;
        remain += 1;
        adjusted = true;
      }
    }
    if (!adjusted) break;
    guard += 1;
  }

  // 4. 득점 분배 (능력치 · 사용률 · 배지 · 아키타입 · 출전시간 반영)
  const scoreWeights = rotation.map((p, i) => {
    const tend = p.hiddenProfile?.tendencies;
    const bMod = computePlayerBadgeMatchModifiers(p);
    const touchesFactor = tend ? 0.72 + (tend.touches / 100) * 0.62 : 1.0;
    const arch = computeArchetypeMatchEffect(p);
    const offPower =
      Math.pow(Math.max(55, p.ratings.off) / 70, 2.75) *
      touchesFactor *
      (1 + bMod.offBonus) *
      Math.max(0.6, 1 + arch.usage);
    return offPower * (normMins[i] / 30) * (0.82 + rand() * 0.36);
  });
  const swSum = scoreWeights.reduce((a, b) => a + b, 0);
  const rawPts = scoreWeights.map((w) => Math.max(0, Math.round((w / Math.max(0.01, swSum)) * teamScore)));

  const ptsDiff = teamScore - rawPts.reduce((a, b) => a + b, 0);
  if (rawPts.length > 0) {
    rawPts[0] = Math.max(0, rawPts[0] + ptsDiff);
  }

  // 5. 개인 세부 기록 (FG/3P/FT/REB/AST/STL/BLK/TOV/PF/+/-)
  const oppPressTovMult = oppDefense === 'press' ? 1.2 : oppDefense === 'blitz_pnr' ? 1.12 : 1.0;

  const lines: PlayerBoxLine[] = rotation.map((p, i) => {
    const pts = rawPts[i];
    const min = normMins[i];
    const pos = p.pos.toUpperCase();
    const isBig = pos.includes('C') || pos.includes('PF');
    const isGuard = pos.includes('PG') || pos.includes('SG');
    const sr = p.subRatings;
    const tend = p.hiddenProfile?.tendencies;
    const bMod = computePlayerBadgeMatchModifiers(p);
    const arch = computeArchetypeMatchEffect(p);

    const ftRate = tend
      ? (0.09 + (tend.drawFoul / 100) * 0.21) * bMod.ftaMult * (1 + arch.ftRate)
      : 0.14 + rand() * 0.14;
    const ftm = Math.min(pts, Math.max(0, Math.round(pts * ftRate * (0.75 + rand() * 0.5))));
    const ftPct = sr ? Math.min(0.95, Math.max(0.52, 0.45 + (sr.freeThrow - 42) / 114)) : 0.79;
    const fta = ftm > 0 ? Math.max(ftm, Math.round(ftm / ftPct)) : rand() < 0.2 ? 1 : 0;

    const remPts = Math.max(0, pts - ftm);
    let threeShare: number;
    if (tend && sr) {
      threeShare = tend.shotThree <= 8 || sr.threePoint < 46 ? 0 : Math.min(0.68, (tend.shotThree / 100) * 0.62);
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
      Math.max(0.35, 0.435 + (effShoot - 73) * 0.004 + bMod.rimBonus * 0.5 + bMod.midBonus * 0.3 + arch.fgPct + (rand() - 0.5) * 0.1)
    );
    const fga = Math.max(fgm, Math.round(fgm / fgPct));
    const threePct = sr
      ? Math.min(0.47, Math.max(0.24, 0.28 + (sr.threePoint - 55) * 0.0038 + bMod.threeBonus + arch.threePct))
      : Math.max(0.28, 0.35 + (p.ratings.sht - 75) * 0.004);
    const tpa = tpm > 0 ? Math.max(tpm, Math.round(tpm / threePct)) : threeShare > 0.15 && rand() < 0.45 ? 1 : 0;

    const rebBase = sr
      ? ((sr.defRebound * 0.7 + sr.offRebound * 0.3 - 38) / 5.4) * (1 + bMod.rebBonus + arch.reb)
      : isBig ? 9.2 : pos.includes('SF') ? 5.2 : 3.4;
    const reb = Math.max(0, Math.round(Math.max(1.2, rebBase) * (min / 32) * (0.65 + rand() * 0.7)));

    const astBase = sr && tend
      ? ((sr.passVision * 0.55 + sr.passAccuracy * 0.45 - 40) / 8.8) *
        (0.55 + (tend.passOut / 100) * 0.95) *
        Math.max(0.3, 1 + bMod.astBonus + arch.ast)
      : (pos.includes('PG') ? 7.4 : isGuard ? 4.0 : 2.5) * (p.ratings.ply / 80);
    const ast = Math.max(0, Math.round(Math.max(0.4, astBase) * (min / 32) * (0.6 + rand() * 0.8)));

    const stlSkill = sr ? sr.steal / 80 : p.ratings.def / 82;
    const stlTend = tend ? 0.6 + ((tend.onBallSteal + tend.passInterception) / 200) * 0.85 : 1.0;
    const stl = Math.max(0, Math.round(stlSkill * stlTend * (1 + bMod.stlBonus + arch.stl) * (min / 34) * (rand() * 1.9)));

    const blkSkill = sr ? Math.max(0.15, (sr.block - 32) / 34) : isBig ? 1.5 : 0.4;
    const blk = Math.max(0, Math.round(blkSkill * (1 + bMod.blkBonus + arch.blk) * (min / 34) * (rand() * 1.65)));

    // 턴오버 (TOV): 사용률·볼핸들·패스IQ·상대 프레스/블리츠 반영
    const handleSafety = sr ? (sr.ballHandle * 0.55 + sr.passIQ * 0.45) / 100 : p.ratings.iq / 100;
    const usageTov = 0.45 + (pts / 24) * 1.35 + (ast / 8) * 0.9;
    const tov = Math.max(
      0,
      Math.min(8, Math.round(usageTov * (1.28 - handleSafety * 0.62) * oppPressTovMult * (min / 32) * (0.55 + rand() * 0.9)))
    );

    // 코트 득실마진 (+/-): 팀 점수차 × 출전시간 비율 + 개인 공헌도 편차
    const gameLen = isOt ? 53 : 48;
    const basePm = scoreDiff * (min / gameLen);
    const perfSwing = ((pts - teamScore * (min / totalMin)) * 0.22 + (ast + stl + blk) * 0.35 - tov * 0.65) * 0.45;
    const plusMinus = Math.round(basePm + perfSwing + (rand() - 0.5) * 4);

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
      isStarter: i < 5,
      pf: pfList[i],
      tov,
      plusMinus,
      foulTrouble: foulTroubleFlags[i],
      fouledOut: fouledOutFlags[i],
      garbageTime: garbageTimeTriggered && i >= 7,
    };
  });

  return { lines, garbageTimeTriggered };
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
    seriesAdaptationDelta?: {
      homeOff: number;
      homeDef: number;
      homePace: number;
      awayOff: number;
      awayDef: number;
      awayPace: number;
    };
  }
): GameResult {
  // 가비지타임 시 11~12번 딥벤치까지 활용 가능하도록 최대 12인 풀 확보
  const homeRot = getAvailableRotation(homeTeam, Boolean(matchOpts?.homeB2B), isPlayoff, 12);
  const awayRot = getAvailableRotation(awayTeam, Boolean(matchOpts?.awayB2B), isPlayoff, 12);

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

  // Phase 31 P1-3A: 공격 7종 × 수비 6종 전술 스킴 상성 보정
  const homeTac = homeTeam.tactics ?? { offense: 'balanced' as const, defense: 'man' as const, pace: 'normal' as const };
  const awayTac = awayTeam.tactics ?? { offense: 'balanced' as const, defense: 'man' as const, pace: 'normal' as const };
  const homeOffVsAwayDef = evaluateSchemeMatchup(homeTac.offense, awayTac.defense);
  const awayOffVsHomeDef = evaluateSchemeMatchup(awayTac.offense, homeTac.defense);
  homeStr.off += homeOffVsAwayDef.offEdge;
  awayStr.off += awayOffVsHomeDef.offEdge;

  // Phase 31 P1-3B: 원정 고지대 피로 (Denver 1,609m · Utah 1,288m)
  const altitude = getVenueAltitudeContext(homeTeam.abbr);
  if (altitude.isHighAltitude) {
    awayStr.off -= altitude.awayStrengthPenalty * 0.55;
    awayStr.def -= altitude.awayStrengthPenalty * 0.45;
  }

  // Phase 31 P1-3C: 감독 레이팅 기반 하프타임 전술 조정 (후반 2쿼터 비중 0.42 반영)
  const estHalfDiff = Math.round((homeStr.off - awayStr.def - (awayStr.off - homeStr.def)) * 0.35);
  const homeHalfChoice = chooseAiHalftimeAdjustment({
    scoreDiff: estHalfDiff,
    isHighAltitudeAway: false,
    oppDefense: awayTac.defense,
  });
  const awayHalfChoice = chooseAiHalftimeAdjustment({
    scoreDiff: -estHalfDiff,
    isHighAltitudeAway: altitude.isHighAltitude,
    oppDefense: homeTac.defense,
  });
  let hHash = 2166136261;
  const hKey = `${gameId}-${homeTeam.id}-${awayTeam.id}`;
  for (let i = 0; i < hKey.length; i += 1) {
    hHash ^= hKey.charCodeAt(i);
    hHash = Math.imul(hHash, 16777619);
  }
  const homeHalfRoll = ((hHash >>> 0) % 1000) / 1000;
  const awayHalfRoll = (((hHash >>> 10) ^ 0x5bd1e995) >>> 0) % 1000 / 1000;

  const homeHalfEval = evaluateHalftimeAdjustment({
    coachRating: homeTeam.coach.rating ?? 80,
    choiceId: homeHalfChoice,
    roll: homeHalfRoll,
  });
  const awayHalfEval = evaluateHalftimeAdjustment({
    coachRating: awayTeam.coach.rating ?? 80,
    choiceId: awayHalfChoice,
    roll: awayHalfRoll,
  });
  // 순차이(상대 대비 우위)만 반영해 리그 평균 득점 114점대 유지
  const halfNetOffHome = (homeHalfEval.offBonus - awayHalfEval.offBonus) * 0.32;
  const halfNetDefHome = (homeHalfEval.defBonus - awayHalfEval.defBonus) * 0.32;
  homeStr.off += halfNetOffHome;
  homeStr.def += halfNetDefHome;
  awayStr.off -= halfNetOffHome;
  awayStr.def -= halfNetDefHome;

  if (isPlayoff && matchOpts?.seriesAdaptationDelta) {
    // Phase 35-B: 통합 시리즈 적응(전술 상성 + 에이스 커버리지 + 피로 + 모멘텀 + 경기 전 브리핑)
    homeStr.off += matchOpts.seriesAdaptationDelta.homeOff;
    homeStr.def += matchOpts.seriesAdaptationDelta.homeDef;
    homeStr.paceDelta += matchOpts.seriesAdaptationDelta.homePace;
    awayStr.off += matchOpts.seriesAdaptationDelta.awayOff;
    awayStr.def += matchOpts.seriesAdaptationDelta.awayDef;
    awayStr.paceDelta += matchOpts.seriesAdaptationDelta.awayPace;
  } else if (isPlayoff && matchOpts?.seriesAdjustments) {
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

  const homeQuarters = splitIntoQuarters(homeScore, overtime, 0);
  const awayQuarters = splitIntoQuarters(
    awayScore,
    overtime,
    altitude.isHighAltitude ? -Math.round(altitude.awayQ4PenaltyPct * 0.3) : 0
  );

  const homeBoxRes = generatePrecisionBoxScore(homeRot, homeScore, {
    scoreDiff: homeScore - awayScore,
    isOt: overtime,
    isPlayoff,
    ownDefense: homeTac.defense,
    oppDefense: awayTac.defense,
    isHighAltitudeAway: false,
  });
  const awayBoxRes = generatePrecisionBoxScore(awayRot, awayScore, {
    scoreDiff: awayScore - homeScore,
    isOt: overtime,
    isPlayoff,
    ownDefense: awayTac.defense,
    oppDefense: homeTac.defense,
    isHighAltitudeAway: altitude.isHighAltitude,
  });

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
    homeBox: homeBoxRes.lines,
    awayBox: awayBoxRes.lines,
    hiddenTriggers: [...homeStr.hiddenTriggers, ...awayStr.hiddenTriggers],
    garbageTimeTriggered: homeBoxRes.garbageTimeTriggered || awayBoxRes.garbageTimeTriggered,
    altitudeImpact: altitude.isHighAltitude ? altitude : undefined,
    tacticalMatchupSummary: {
      homeOffense: homeTac.offense,
      homeDefense: homeTac.defense,
      awayOffense: awayTac.offense,
      awayDefense: awayTac.defense,
      homeOffEdge: homeOffVsAwayDef.offEdge,
      awayOffEdge: awayOffVsHomeDef.offEdge,
      homeNote: homeOffVsAwayDef.reason,
      awayNote: awayOffVsHomeDef.reason,
    },
    halftimeAdjustmentSummary: {
      homeApplied: homeHalfEval.success,
      awayApplied: awayHalfEval.success,
      homeNote: homeHalfEval.note,
      awayNote: awayHalfEval.note,
    },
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
