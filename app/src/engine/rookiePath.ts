/**
 * 드래프트_능력치정의 v3의 현재 준비도와 프로 적응을 분리한다.
 * hidden.peak와 trueCeiling을 손대지 않는다. 지명 순번, 계약, 팀은 난수의 일부가 아니다.
 */
export function growthDistance(
  debut: { age: number; ovr: number } | undefined,
  ceiling: number,
  current: number,
  opportunity: number,
  draw: (key: string) => number
) {
  const gap = Math.max(0, ceiling - current);
  if (!debut) return gap;
  const typical = [13, 10, 8, 5, 3][Math.min(4, Math.max(0, debut.age - 18))];
  const backlog = Math.max(0, ceiling - debut.ovr - typical);
  const z = Math.sqrt(-2 * Math.log(Math.max(1e-8, draw('a')))) * Math.cos(2 * Math.PI * draw('b'));
  const path = draw('path');
  const impact = draw('size');
  const shock = path < 0.14 ? 5 + 9 * impact : path < 0.24 ? -3 - 6 * impact : 0;
  // 기존의 부상·부진과 연간 변화를 함께 사용하므로 일반 손실의 일부만 추가한다.
  // 훈련과 실전이 충분하면 손실을 만회한다. 심한 정체도 일년에 조금씩만 반영한다.
  // 같은 나이에서 보통 기대하는 격차를 넘는 부분만 평가한다. 뒤처진 폭이 클수록
  // 기회가 부족할 때 만회하기 어렵다. 격차 8점부터는 추가 가중치를 고정한다.
  const delay = backlog * (0.7 + (Math.min(8, backlog) / 6) * (1.1 - 0.5 * opportunity));
  const loss = Math.max(0, 0.43 * Math.max(0, 3.7 + 1.9 * z) + delay + shock + 1.2 - 2.25 * opportunity);
  return gap - loss;
}
