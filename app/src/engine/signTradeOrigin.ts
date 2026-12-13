import type { CBAConfig, FreeAgent, Team } from '../types/game';
import { maxBand } from './exchange';

// 제7조 §6(b)·(j), §8(e). 원소속 구단이 실제로 줄 수 있는 연봉과
// 트레이드에서 인정받는 송출액을 분리한다. 옵션은 마지막 해에만 넣는다.
export function originTerms(
  teams: Team[],
  fa: FreeAgent,
  cba: CBAConfig,
  year: number,
  chargeWithoutHold: number,
  salary: number,
  matchedReturn: number,
  postApron: number
) {
  const prev = fa.prevSalary ?? cba.vetMinCapHit;
  const nonBird = Math.max(
    Math.round(1.2 * Math.max(prev, cba.vetMinCapHit)),
    fa.isRfa && fa.qoExtended ? (fa.qoSalary ?? 0) : 0
  );

  // 제1조 (f)의 분모. 전 구단 전년도 장부가 없을 때는 기존 얼리 버드 추정치를 유지한다.
  const prior = teams.map((t) => t.finance?.history.findLast((r) => r.year === year - 1)?.payroll);
  const observed = prior.length === 30 && prior.every((p) => typeof p === 'number');
  const average = observed ? prior.reduce((a, b) => a + b, 0) / (13.2 * prior.length) : undefined;
  const earlyBird = Math.round(Math.max(1.75 * prev, average ? 1.05 * average : cba.nonTaxMle * 0.95));
  const rights = fa.birdRights;
  const birdMax =
    rights === 'full_bird'
      ? Infinity
      : rights === 'early_bird'
        ? Math.max(earlyBird, nonBird)
        : rights === 'non_bird'
          ? nonBird
          : 0;
  const room = Math.max(0, cba.salaryCap - chargeWithoutHold);
  const originCeiling = Math.min(Math.max(room, birdMax), fa.declinedOptionLimit ?? Infinity);
  const bycApplied = (rights === 'full_bird' || rights === 'early_bird') && salary > room && salary > nonBird;
  const originOutgoingCredit = bycApplied ? Math.max(prev, Math.round(salary * 0.5)) : salary;

  // 송출액을 매칭에 쓰지 않고 빈 공간에 받을 수 있는 자산은 2차선 발동 대상에서 제외한다.
  const overCap = matchedReturn > room;
  const originHardCap = !overCap
    ? null
    : matchedReturn > originOutgoingCredit
      ? ('1st' as const)
      : ('2nd' as const);
  const matching =
    postApron > cba.secondApron
      ? 0
      : postApron > cba.firstApron
        ? originOutgoingCredit
        : maxBand(originOutgoingCredit, cba);
  const originMaxIn = Math.max(room, matching);
  // 차액을 다음 거래에 쓸 때도 제7조 §2의 사인앤트레이드 예외 표시가 필요하다.
  const originTpe =
    chargeWithoutHold + salary > cba.salaryCap && postApron <= cba.secondApron
      ? Math.max(0, originOutgoingCredit - matchedReturn)
      : 0;
  return { bycApplied, originOutgoingCredit, originCeiling, originMaxIn, originHardCap, originTpe };
}
