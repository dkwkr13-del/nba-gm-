import { formatMoney } from '../utils/format';
import { readSalary, stepSalary, validSalary } from '../utils/salaryInput';
import './salaryControl.css';

interface SalaryProps {
  raw: string | number;
  onChange: (amount: string | number) => void;
  min: number;
  max: number;
  trade?: boolean;
}

export function SalaryControl({ raw, onChange, min, max, trade = false }: SalaryProps) {
  const valid = validSalary(raw, min, max);
  const value = readSalary(raw);
  const prefix = trade ? 'S&T ' : '';
  const key = trade ? 'snt-salary' : 'direct-salary';
  const fixed = min >= max;
  return (
    <div className="fa-exact">
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        aria-label={prefix + '첫해 연봉'}
        value={Math.max(min, Math.min(max, value))}
        disabled={fixed}
        aria-valuetext={valid ? formatMoney(value) : '직접 입력 확인'}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {!fixed && (
        <div className="fa-exact-edit">
          <button
            type="button"
            aria-label={prefix + '25만 달러 내리기'}
            disabled={valid && value === min}
            onClick={() => onChange(stepSalary(raw, -1, min, max))}
          >
            −25만
          </button>
          <label>
            <span aria-hidden>$</span>
            <input
              id={key}
              type="text"
              inputMode="numeric"
              autoComplete="off"
              maxLength={21}
              value={raw}
              aria-label={prefix + '첫해 연봉 직접 입력'}
              aria-invalid={!valid}
              aria-describedby={key + '-help'}
              onChange={(e) => onChange(e.target.value)}
              onBlur={() => {
                if (valid) onChange(value.toLocaleString('en-US'));
              }}
            />
          </label>
          <button
            type="button"
            aria-label={prefix + '25만 달러 올리기'}
            disabled={valid && value === max}
            onClick={() => onChange(stepSalary(raw, 1, min, max))}
          >
            +25만
          </button>
        </div>
      )}
      <small id={key + '-help'} role={valid ? undefined : 'alert'}>
        {fixed ? '고정 금액' : valid ? '직접 입력 가능' : '달러 단위의 정수로 입력하세요'}　{formatMoney(min)}
        {!fixed && ' ~ ' + formatMoney(max)}
      </small>
    </div>
  );
}
