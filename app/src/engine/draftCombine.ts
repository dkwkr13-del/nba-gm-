import type { DraftProspect, CombineMeasurables, MedicalFinding, ProspectScoutReport } from '../types/game';
import { clamp, normal, randomFor } from './draftClass';

function cmToFeetInches(cm: number): string {
  const totalInches = Math.round(cm / 2.54);
  const ft = Math.floor(totalInches / 12);
  const inch = totalInches % 12;
  return `${ft}'${inch}"`;
}

/**
 * 게임용 신체 측정과 운동 테스트. 구단 재측정도 동일한 선수의 측정값을 쓴다.
 */
function measure(prospect: DraftProspect) {
  const h = Math.floor(randomFor(prospect, 'physical') * 65536);
  const cmMatches = [...prospect.measurements.matchAll(/(\d{3})\s*cm/gi)].map((m) => Number(m[1]));

  const defaultHeight = prospect.pos.includes('C') ? 211 : prospect.pos.includes('F') ? 203 : 193;
  const listedHeight = cmMatches[0] ?? defaultHeight;
  const barefootCm = Math.round((listedHeight - 1.5 + ((h % 3) - 1) * 0.5) * 10) / 10;

  let wingspanCm: number;
  if (cmMatches.length >= 2 && cmMatches[1] >= barefootCm) {
    wingspanCm = cmMatches[1];
  } else {
    const extraSpan = 8 + (h % 11); // +8cm .. +18cm wingspan differential
    wingspanCm = Math.round((barefootCm + extraSpan) * 10) / 10;
  }

  const standingReachCm = Math.round((barefootCm * 1.31 + (wingspanCm - barefootCm) * 0.35) * 10) / 10;
  const ath = prospect.ratings.ath;
  const maxVertInch = Math.round((31 + (ath - 62) * 0.34 + ((h >> 4) % 5) * 0.4) * 10) / 10;
  const maxVertCm = Math.round(maxVertInch * 2.54 * 10) / 10;

  const isBig = prospect.pos.includes('C') || prospect.pos === 'PF';
  const agilitySec =
    Math.round(((isBig ? 11.45 : 10.85) - (ath - 74) * 0.025 + ((h >> 8) % 5) * 0.06) * 100) / 100;
  const sprintSec =
    Math.round(((isBig ? 3.32 : 3.16) - (ath - 74) * 0.008 + ((h >> 12) % 4) * 0.02) * 100) / 100;

  const spanDiff = Math.round((wingspanCm - barefootCm) * 10) / 10;
  let athleticVerdict = 'NBA 평균 수준 피지컬 프로파일';
  if (maxVertInch >= 40 && spanDiff >= 13) {
    athleticVerdict = '엘리트 NBA 피지컬 · 최상위 5% 운동능력 & 윙스팬';
  } else if (maxVertInch >= 38.5 || spanDiff >= 14) {
    athleticVerdict = '우수한 NBA 사이즈/운동능력 · 상위 15%';
  } else if (agilitySec <= 10.75) {
    athleticVerdict = '민첩성 최상위권 · 퍼리미터 수비 기동력 우수';
  } else if (maxVertInch < 34) {
    athleticVerdict = '운동능력은 평범하나 스킬·BQ 기반 플레이어';
  }

  const bench = clamp(
    8 + (prospect.ratings.ath - 70) * 0.24 + (isBig ? 2 : 0) + normal(prospect, 'bench') * 3,
    0,
    25
  );
  const measurements: CombineMeasurables = {
    benchPress: bench + '회',
    barefootHeight: `${barefootCm.toFixed(1)}cm (${cmToFeetInches(barefootCm)})`,
    wingspan: `${wingspanCm.toFixed(1)}cm (${cmToFeetInches(wingspanCm)}, +${spanDiff.toFixed(1)}cm)`,
    standingReach: `${standingReachCm.toFixed(1)}cm`,
    maxVertical: `${maxVertCm.toFixed(1)}cm (${maxVertInch.toFixed(1)}")`,
    laneAgility: `${agilitySec.toFixed(2)}초`,
    threeQuarterSprint: `${sprintSec.toFixed(2)}초`,
    athleticVerdict,
  };
  const body = clamp(10 + (spanDiff - 8) * 0.48 + (standingReachCm - 260) * 0.05, 4, 15);
  const drill = (x: number, a: number, b: number, c: number) =>
    x >= a ? 1 : x >= b ? 0.86 : x >= c ? 0.7 : 0.45;
  const exercise = Math.round(
    (25 *
      (drill(maxVertCm, 104, 95, 80) +
        drill(-agilitySec, -10.5, -11, -11.8) +
        drill(-sprintSec, -3, -3.2, -3.5) +
        drill(bench, 15, 10, 5))) /
      4
  );
  return { body, exercise, measurements };
}

export function getCombineMeasurables(prospect: DraftProspect) {
  return measure(prospect).measurements;
}

export function combineGrade(score: number) {
  return score >= 90
    ? '최우수'
    : score >= 80
      ? '우수'
      : score >= 65
        ? '통과'
        : score >= 50
          ? '보완 필요'
          : '재검토';
}

// 공개 면담은 농구 상황 판단만 평가한다. 구단과의 비공개 심층 면담은 별개다.
export function combineTest(
  p: DraftProspect,
  rank: number,
  medical: MedicalFinding
): NonNullable<ProspectScoutReport['combine']> {
  const { body, exercise, measurements } = measure(p);
  const r = p.ratings;
  const makes = clamp(9 + (r.sht - 70) * 0.18 + normal(p, 'drills') * 1.8, 0, 15);
  const handling = r.ply * 0.6 + r.ath * 0.4 + normal(p, 'handles') * 7;
  const handle = handling >= 77 ? 'A' : handling >= 66 ? 'B' : 'C';
  const pickRoll = clamp(7 + (r.iq + r.def - 140) * 0.085 + normal(p, 'pnr') * 1.5, 0, 10);
  const passing = clamp(7 + (r.ply - 70) * 0.14 + normal(p, 'passing') * 1.6, 0, 10);
  const drills = Math.round(
    5 * (makes / 15 + (handle === 'A' ? 1 : handle === 'B' ? 0.75 : 0.5) + pickRoll / 10 + passing / 10)
  );
  const test = r.iq + normal(p, 'interview') * 9;
  const interview = test >= 85 ? 5 : test >= 76 ? 4 : test >= 65 ? 3 : 1;
  const publicInterview = interview === 5 ? 'S' : interview === 4 ? 'A' : interview === 3 ? 'B' : 'C';
  const evaluated = rank > 20;
  const coach = clamp(7 + (r.iq - 70) * 0.14 + normal(p, 'coach') * 1.5, 0, 10);
  const pts = clamp(10 + (r.off + r.sht - 140) * 0.18 + normal(p, 'scrimPoints') * 4, 0, 30);
  const reb = clamp((/^(C|PF)/.test(p.pos) ? 6 : 3) + normal(p, 'scrimBoards') * 2, 0, 14);
  const ast = clamp(2.5 + (r.ply - 70) * 0.14 + normal(p, 'scrimPass') * 1.6, 0, 10);
  const stl = clamp(1 + (r.def - 70) * 0.05 + normal(p, 'scrimSteal'), 0, 5);
  const blk = clamp((p.pos.includes('C') ? 1.5 : 0.5) + normal(p, 'scrimBlock'), 0, 5);
  const tov = clamp(2 - (r.iq - 70) * 0.045 + normal(p, 'scrimTurnover') * 1.3, 0, 7);
  // 상위 20명은 5대5에 뛰지 않아 경기 항목을 중립으로 둔다.
  const scrim = evaluated
    ? clamp(6 + coach + 0.26 * pts + 0.28 * reb + 0.45 * ast + 0.7 * (blk + stl) - 0.65 * tov, 0, 25)
    : 18;
  const scrimmage = evaluated
    ? [
        pts + '점',
        reb + '리바운드',
        ast + '도움',
        stl + '스틸',
        blk + '블록',
        tov + '실책',
        '코치 ' + coach + '/10',
      ].join(' · ')
    : undefined;
  const parts = {
    body,
    exercise,
    drills,
    scrim,
    medical: medical === 'clear' ? 10 : medical === 'monitor' ? 5 : 0,
    interview,
  };
  const score = Object.values(parts).reduce((a, b) => a + b, 0);
  return {
    rank,
    attendance: 'full',
    measurements,
    medical,
    makes,
    skills: { handle, pickRoll, passing },
    scrimmage,
    parts,
    publicInterview,
    score,
  };
}
