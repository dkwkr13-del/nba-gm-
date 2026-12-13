// 트레이드 예외권의 경계는 회계연도(7월 1일)와 다르다.
// 비시즌 발행분은 이어지는 정규시즌 종료 시점까지 같은 시즌으로 본다.
export const regularSeasonStart = (year: number) => year + '-10-20';
export const regularSeasonEnd = (start: number) => start + 1 + '-04-11';
export function exceptionSeason(date: string) {
  const year = Number(date.slice(0, 4));
  return date <= regularSeasonEnd(year - 1) ? year - 1 : year;
}
export function summerCapYear(date: string) {
  const year = Number(date.slice(0, 4));
  if (date > regularSeasonEnd(year - 1) && date < year + '-07-01') return year;
}
