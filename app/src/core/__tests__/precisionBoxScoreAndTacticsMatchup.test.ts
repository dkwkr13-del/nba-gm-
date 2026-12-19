import { describe, expect, it } from 'vitest';
import rawLeagueData from '../../data/leagueData.json';
import type { LeagueDataFile } from '../../types/game';
import {
  evaluateDefenseTacticFit,
  evaluateOffenseTacticFit,
} from '../match/lineupStructureEngine';
import {
  applyLiveHalftimeAdjustment,
  createLiveMatchSession,
  liveMatchToGameResult,
  simLiveToEnd,
  simLiveToQuarterEnd,
} from '../match/liveMatchEngine';
import {
  generatePrecisionBoxScore,
  getAvailableRotation,
  simulateMatch,
} from '../match/matchEngine';
import {
  DEFENSIVE_SCHEMES,
  OFFENSIVE_SCHEMES,
  evaluateHalftimeAdjustment,
  evaluateSchemeMatchup,
  getFullSchemeMatchupMatrix,
  getVenueAltitudeContext,
} from '../match/tacticsMatchupEngine';

const leagueData = rawLeagueData as unknown as LeagueDataFile;

function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe('Phase 31 [P0-3 + P1-3]: 정밀 박스스코어·로테이션 · 7×6 전술 상성 · 고지대 · 하프타임 조정', () => {
  const { teams } = leagueData;
  const bos = teams.find((t) => t.abbr === 'BOS') ?? teams[0];
  const den = teams.find((t) => t.abbr === 'DEN') ?? teams[1];
  const lal = teams.find((t) => t.abbr === 'LAL') ?? teams[3];

  it('P0-3: 정상/연장 경기 박스스코어가 정확히 240분(연장 265분), 9~10인 로테이션, PF/TOV/+/-, 파울트러블을 산출한다', () => {
    const rot = getAvailableRotation(bos, false, false, 12);
    const normal = generatePrecisionBoxScore(rot, 114, {
      scoreDiff: 6,
      isOt: false,
      isPlayoff: false,
      ownDefense: 'man',
      oppDefense: 'switch_all',
      rng: createSeededRng(42),
    });

    expect(normal.garbageTimeTriggered).toBe(false);
    expect(normal.lines.length).toBeGreaterThanOrEqual(9);
    expect(normal.lines.length).toBeLessThanOrEqual(10);
    // 정확히 240분 합계
    const totalMin = normal.lines.reduce((s, l) => s + l.min, 0);
    expect(totalMin).toBe(240);
    // 정확히 팀 득점 일치
    expect(normal.lines.reduce((s, l) => s + l.pts, 0)).toBe(114);
    // 주전 5인 표기 및 PF/TOV/+/- 존재
    expect(normal.lines.filter((l) => l.isStarter).length).toBe(5);
    for (const line of normal.lines) {
      expect(line.pf).toBeGreaterThanOrEqual(0);
      expect(line.pf).toBeLessThanOrEqual(6);
      expect(line.tov).toBeGreaterThanOrEqual(0);
      expect(typeof line.plusMinus).toBe('number');
    }

    // 연장전은 정확히 265분
    const ot = generatePrecisionBoxScore(rot, 128, {
      scoreDiff: 3,
      isOt: true,
      isPlayoff: false,
      rng: createSeededRng(99),
    });
    expect(ot.lines.reduce((s, l) => s + l.min, 0)).toBe(265);
  });

  it('P0-3: 20점차 이상 블로우아웃 시 가비지타임이 발동해 주전 출전시간을 줄이고 11~12인 딥벤치를 투입한다', () => {
    const rot = getAvailableRotation(bos, false, false, 12);
    const closeGame = generatePrecisionBoxScore(rot, 112, {
      scoreDiff: 4,
      isOt: false,
      isPlayoff: false,
      rng: createSeededRng(7),
    });
    const blowout = generatePrecisionBoxScore(rot, 126, {
      scoreDiff: 26,
      isOt: false,
      isPlayoff: false,
      rng: createSeededRng(7),
    });

    expect(blowout.garbageTimeTriggered).toBe(true);
    expect(blowout.lines.reduce((s, l) => s + l.min, 0)).toBe(240);
    expect(blowout.lines.length).toBeGreaterThanOrEqual(11);
    expect(blowout.lines.some((l) => l.garbageTime)).toBe(true);

    const avgStarterClose = closeGame.lines.slice(0, 5).reduce((s, l) => s + l.min, 0) / 5;
    const avgStarterBlowout = blowout.lines.slice(0, 5).reduce((s, l) => s + l.min, 0) / 5;
    expect(avgStarterBlowout).toBeLessThan(avgStarterClose - 3);
  });

  it('P1-3A: 7×6 전술 스킴 상성 매트릭스와 로스터 적합도 평가가 모든 42개 조합에서 유효하게 작동한다', () => {
    expect(OFFENSIVE_SCHEMES.length).toBe(7);
    expect(DEFENSIVE_SCHEMES.length).toBe(6);

    const matrix = getFullSchemeMatchupMatrix();
    expect(matrix.length).toBe(7);
    expect(matrix[0].length).toBe(6);

    // 핵심 상성 방향 검증
    expect(evaluateSchemeMatchup('pace_space', 'drop').verdict).toBe('advantage');
    expect(evaluateSchemeMatchup('pace_space', 'switch_all').verdict).toBe('disadvantage');
    expect(evaluateSchemeMatchup('motion', 'zone_23').verdict).toBe('advantage');
    expect(evaluateSchemeMatchup('paint_attack', 'zone_23').verdict).toBe('disadvantage');
    expect(evaluateSchemeMatchup('pick_and_roll', 'blitz_pnr').verdict).toBe('disadvantage');
    expect(evaluateSchemeMatchup('triangle', 'press').verdict).toBe('advantage');
    expect(evaluateSchemeMatchup('iso_ball', 'switch_all').verdict).toBe('advantage');

    const rot = getAvailableRotation(bos, false, false, 8);
    for (const o of OFFENSIVE_SCHEMES) {
      const fit = evaluateOffenseTacticFit(rot, o.id);
      expect(fit.fitScore).toBeGreaterThanOrEqual(10);
      expect(fit.fitScore).toBeLessThanOrEqual(98);
    }
    for (const d of DEFENSIVE_SCHEMES) {
      const fit = evaluateDefenseTacticFit(rot, d.id);
      expect(fit.fitScore).toBeGreaterThanOrEqual(10);
      expect(fit.fitScore).toBeLessThanOrEqual(98);
    }
  });

  it('P1-3B & P1-3C: Denver/Utah 고지대 원정 피로와 하프타임 조정이 시뮬레이션 및 라이브 엔진에 연동된다', () => {
    const denAlt = getVenueAltitudeContext('DEN');
    const utaAlt = getVenueAltitudeContext('UTA');
    const bosAlt = getVenueAltitudeContext('BOS');

    expect(denAlt.isHighAltitude).toBe(true);
    expect(denAlt.elevationM).toBe(1609);
    expect(denAlt.awayQ4PenaltyPct).toBe(8);
    expect(denAlt.awayStaminaMult).toBeGreaterThan(1.15);

    expect(utaAlt.isHighAltitude).toBe(true);
    expect(utaAlt.elevationM).toBe(1288);
    expect(bosAlt.isHighAltitude).toBe(false);

    // 하프타임 조정 성공률은 고등급 감독이 더 높다
    const eliteCoach = evaluateHalftimeAdjustment({ coachRating: 94, choiceId: 'counter_defense', roll: 0 });
    const avgCoach = evaluateHalftimeAdjustment({ coachRating: 72, choiceId: 'counter_defense', roll: 0 });
    expect(eliteCoach.successProb).toBeGreaterThan(avgCoach.successProb);
    expect(eliteCoach.offBonus).toBeGreaterThan(0);

    // 시뮬레이션 경기 (LAL @ DEN)에 고지대·전술상성·하프타임 요약 기록
    const simRes = simulateMatch('g-alt-test', '2026-11-20', den, lal, false, false);
    expect(simRes.altitudeImpact?.homeAbbr).toBe('DEN');
    expect(simRes.tacticalMatchupSummary).toBeDefined();
    expect(simRes.halftimeAdjustmentSummary).toBeDefined();
    expect(simRes.homeBox.reduce((s, l) => s + l.min, 0)).toBe(simRes.overtime ? 265 : 240);
    expect(simRes.awayBox.reduce((s, l) => s + l.min, 0)).toBe(simRes.overtime ? 265 : 240);

    // 라이브 경기 (LAL @ DEN): Q2 종료 시 하프타임 조정 개방 + 유저 선택 적용 + 최종 결과 변환
    const rng = createSeededRng(2027);
    let live = createLiveMatchSession({
      mode: 'schedule',
      gameId: 'live-den-test',
      date: '2026-11-20',
      isPreseason: false,
      isPlayoff: false,
      countsForStandings: true,
      homeTeam: den,
      awayTeam: lal,
      userTeamId: lal.id,
    });
    expect(live.altitudeContext?.homeAbbr).toBe('DEN');

    // Q1 -> Q2 종료(하프타임)
    live = simLiveToQuarterEnd(live, rng);
    live = simLiveToQuarterEnd(live, rng);
    expect(live.quarter).toBe(3);
    expect(live.halftimeAdjustment?.available).toBe(true);
    expect(live.halftimeAdjustment?.aiApplied).toBe(true);

    // 유저가 'pace_stamina_manage' 하프타임 조정 선택
    const applied = applyLiveHalftimeAdjustment(live, 'pace_stamina_manage', 0);
    expect(applied.state.halftimeAdjustment?.userApplied).toBe(true);
    expect(applied.state.halftimeAdjustment?.awaySecondHalfOffBonus).toBeGreaterThan(0);

    const finished = simLiveToEnd(applied.state, rng);
    const boxResult = liveMatchToGameResult(finished);
    expect(boxResult.altitudeImpact?.homeAbbr).toBe('DEN');
    expect(boxResult.halftimeAdjustmentSummary?.awayApplied).toBe(true);
    expect(boxResult.homeBox.every((l) => typeof l.pf === 'number' && typeof l.tov === 'number' && typeof l.plusMinus === 'number')).toBe(true);
  });
});
