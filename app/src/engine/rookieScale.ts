import type { CBAConfig } from '../types/game';

// 2026-27 rookie scale 1st round salaries (120% scale, picks 1..30)
const ROOKIE_SCALE_1R = [
  14_748_000, 13_195_320, 11_849_760, 10_683_720, 9_674_760, 8_787_000, 8_021_640, 7_348_680, 6_754_800,
  6_417_360, 6_096_240, 5_791_680, 5_502_000, 5_227_200, 4_965_480, 4_717_320, 4_481_280, 4_257_480,
  4_065_720, 3_902_760, 3_746_760, 3_597_120, 3_453_360, 3_315_360, 3_182_280, 3_076_920, 2_988_120,
  2_969_520, 2_948_280, 2_926_800,
];

export function getRookieScaleSalary(pickNumber: number, capGrowthMult = 1): number {
  const base = ROOKIE_SCALE_1R[Math.min(29, Math.max(0, pickNumber - 1))];
  return Math.round(base * capGrowthMult);
}

/**
 * 2023 CBA Second Round Pick Exception standard rookie salary (#31..#60).
 * Scales cleanly from ~92% of vetMinCapHit at #31 down to ~55% at #60.
 */
export function getSecondRoundSalary(pickNumber: number, cba: CBAConfig): number {
  const offset = Math.min(29, Math.max(0, pickNumber - 31));
  const mult = 0.92 - (offset / 29) * 0.37;
  return Math.round(cba.vetMinCapHit * mult);
}

export const draftSalary = (pickNumber: number, cba: CBAConfig) =>
  pickNumber <= 30
    ? getRookieScaleSalary(pickNumber, cba.salaryCap / 164_961_000)
    : getSecondRoundSalary(pickNumber, cba);
