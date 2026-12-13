// NBA_GM/web/engine.js의 growEvt와 룰_선수시스템 §55. 성장 시점만 당긴다.
// 지명 뒤 해외에 체류했다면 NBA에서의 실제 첫 캠프부터 연차를 센다.
export interface SummerSample {
  year: number;
  games: number;
  points: number;
}

export interface LeapRecord {
  kind: 'third' | 'breakout';
  played: number;
  minutes: number;
  games: number;
  summer?: SummerSample;
}

export function leapTitle(kind: LeapRecord['kind']) {
  return kind === 'third' ? '3년 차 도약' : '브레이크아웃';
}

export function leapWorkload(record: LeapRecord) {
  const { played, minutes, games, summer } = record;
  return [
    played ? 'NBA ' + played + '경기 · 평균 ' + (minutes / played).toFixed(1) + '분' : '',
    games ? 'G리그 ' + games + '경기' : '',
    summer?.games
      ? '서머리그 ' + summer.games + '경기 · 평균 ' + (summer.points / summer.games).toFixed(1) + '점'
      : '',
  ]
    .filter(Boolean)
    .join(' / ');
}

interface Season {
  year: number;
  entry?: number;
  age: number;
  work: number;
  gap: number;
  missed: number;
  played: number;
  mpg: number;
  games: number;
  summer?: SummerSample;
}

export function growthLeap(
  { year, entry, age, work, gap, missed, played, mpg, games, summer }: Season,
  draw: (key: string) => number
) {
  if (!entry || year <= entry || !(played || games) || age > 26) return null;
  if (year - entry === 2 && gap >= 4 && work >= 0.75 && draw('third') < 0.2)
    return { kind: 'third' as const, factor: 0.4 + 0.2 * draw('third-size') };
  if (age < 19 || age > 24 || gap < 5) return null;
  const form = summer && summer.year === year - 1 && summer.games > 0 && summer.points >= 12 * summer.games;
  const count = [gap >= 10, work >= 0.6, played > 0 && mpg >= 20, form, missed <= 8].filter(Boolean).length;
  if (draw('breakout') >= [0, 0, 0.06, 0.1, 0.18, 0.28][count]) return null;
  return { kind: 'breakout' as const, factor: 0.5 + 0.25 * draw('breakout-size') };
}
