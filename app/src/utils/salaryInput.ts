/** 입력 도중인 빈값과 잘못된 단위는 요청액으로 사용하지 않는다. */
export function readSalary(raw: number | string) {
  if (typeof raw === 'number') return Number.isSafeInteger(raw) && raw > 0 ? raw : 0;
  const text = raw.trim();
  if (!/^\$?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(text)) return 0;
  return readSalary(Number(text.replace(/[$,]/g, '')));
}

export function validSalary(raw: number | string, min: number, max: number) {
  const amount = readSalary(raw);
  return amount > 0 && amount >= min && amount <= max;
}

export function stepSalary(raw: number | string, direction: 1 | -1, min: number, max: number) {
  const base = Math.min(max, Math.max(min, readSalary(raw)));
  return Math.max(min, Math.min(max, base + direction * 250000));
}
