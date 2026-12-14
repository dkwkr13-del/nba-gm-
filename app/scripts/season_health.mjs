/**
 * 정규 시즌의 개인별 진단과 결장만 읽는다. 회복 이력 한 건이 여러 시즌에 걸칠 수
 * 있으므로 부상을 겪지 않은 시즌에 과거 복귀 기록을 대입해서는 안 된다.
 */
export function seasonHealth(player, startYear) {
  const mark = player.availability;
  if (!mark || mark.year !== startYear) return [0, 0];
  const values = [mark.incidents, mark.missed];
  if (!values.every((n) => Number.isSafeInteger(n) && n >= 0)) {
    throw new Error(`${startYear} ${player.id} 선수의 진단·결장 집계가 잘못되었습니다.`);
  }
  return values;
}
