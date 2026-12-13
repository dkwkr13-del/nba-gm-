import { describe, it, expect } from 'vitest';
import { readSalary, validSalary, stepSalary } from './salaryInput';

describe('첫해 연봉 직접 입력', () => {
  it('달러 단위와 세 자리 구분 기호를 허용하고 별도 이자나 단위 배수를 추측하지 않는다', () => {
    for (const input of [18350000, '18350000', '18,350,000', ' $18,350,000 ', '$18350000'])
      expect(readSalary(input)).toEqual(18350000);
    for (const input of [
      '',
      '$',
      '0',
      '00,000',
      '-2300000',
      '5.5M',
      '2e7',
      '18,35,00',
      '3,500$',
      '3 000',
      '99.00',
      '-4.5',
      Number.NaN,
      1.1,
      -2000,
      Number.MAX_SAFE_INTEGER + 1,
    ])
      expect(readSalary(input)).toBe(0);
  });
  it('입력이 범위 밖이면 제안을 보류하고 양쪽 경계는 허용한다', () => {
    for (const input of [2620879, '', 43560001, '-$3000000'])
      expect(validSalary(input, 2620880, 43560000)).toBe(false);
    for (const input of [2620880, '43,560,000']) expect(validSalary(input, 2620880, 43560000)).toBe(true);
  });
  it('시작 급여가 슬라이더 단위의 배수가 아니어도 달러 단위로 기준값을 보존한다', () => {
    expect(stepSalary(16238761, 1, 2620880, 43560000)).toBe(16488761);
    expect(stepSalary(43500000, 1, 2620880, 43560000)).toBe(43560000);
    expect(stepSalary('', -1, 2620880, 43560000)).toBe(2620880);
    expect(stepSalary(17770000, -1, 3000000, 3000000)).toBe(3000000);
  });
});
