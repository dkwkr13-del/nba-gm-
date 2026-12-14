import type {
  CBAConfig,
  ContractHistoryEntry,
  ContractOptionType,
  FaExceptionType,
  FreeAgent,
  Player,
  Team,
} from '../types/game';
import { addDaysIso } from '../utils/format';
import { rfaTradeTerms } from './rfaRules';
import { openingSignature } from './contractRecord';
import { endYear, leagueYear, protectedSalary, salaryLines, type SalaryRow } from './financeBook';
import { regularSeasonStart, regularSeasonEnd, summerCapYear } from './seasonDates';

// 달력상 N개월 뒤. 같은 일자가 없는 달에는 그 달의 마지막 날을 쓴다.
export function laterMonth(iso: string, n: number) {
  const [year, month, day] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + n, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
}

type Lock = ContractHistoryEntry['lock'];
export function extensionLock(
  rookie: boolean,
  designated: boolean,
  duration: number,
  salary: number,
  prior: number,
  raise: number,
  cba: CBAConfig
): Lock {
  if (rookie) return;
  if (designated) return 'designated';
  if (duration >= 5 || salary > Math.round(1.2 * Math.max(prior, cba.nonTaxMle)) || raise > 0.05)
    return 'extension';
}

// 제7조 §8(b)·(d). 당일의 팀 급여로 판정한다. 재계약 이후 다른 거래로 바뀌더라도 유지한다.
export function qualifyingWindow(
  fa: FreeAgent,
  team: string,
  salary: number,
  years: number,
  option: ContractOptionType,
  exception: FaExceptionType,
  overCap: boolean,
  cba: CBAConfig
): Pick<ContractHistoryEntry, 'lock' | 'consent'> {
  const result: Pick<ContractHistoryEntry, 'lock' | 'consent'> = {};
  if (fa.prevTeamId !== team || fa.renounced || exception === 'two_way' || exception === 'sign_and_trade')
    return result;
  const bird = fa.birdRights === 'full_bird' || fa.birdRights === 'early_bird';
  if (
    years - Number(option !== 'none') === 1 &&
    (bird || (fa.serviceRecord?.bird ?? 0) > 0 || exception === 'qualifying')
  )
    result.consent = true;
  if (
    overCap &&
    bird &&
    (exception === 'full_bird' || exception === 'early_bird') &&
    salary > cba.vetMinCapHit &&
    fa.prevSalary &&
    salary * 5 > fa.prevSalary * 6
  )
    result.lock = 'bird';
  return result;
}

export function signingOverCap(t: Team, market: FreeAgent[], fa: FreeAgent, salary: number, cba: CBAConfig) {
  if (t.payroll + salary > cba.salaryCap) return true;
  const remaining = market.reduce(
    (n, f) => n + (f.prevTeamId === t.id && f.id !== fa.id && !f.renounced ? (f.capHold ?? 0) : 0),
    0
  );
  return t.payroll + salary + remaining > cba.salaryCap;
}
export function hasConsentRight(p: Player, year: number) {
  if (p.isTwoWay) return false;
  const rows = p.contractHistory;
  if (!rows?.some((r) => r.consent && Number(r.season.slice(0, 4)) === year)) return false;
  return !p.salarySchedule?.some((r) => r.year === year + 1 && r.decided === 'exercise');
}

export function consentRefusal(p: Player, destination: Team, year: number, date: string) {
  const matched = rfaTradeTerms(p, date);
  if (matched?.bidder === destination.id) {
    return (
      p.name +
      ' · 매칭한 오퍼시트의 제안 구단 ' +
      destination.abbr +
      '에는 ' +
      matched.until +
      '부터 이적할 수 있습니다.'
    );
  }
  const ntc = p.contract.toUpperCase().includes('NTC');
  if (!ntc && !matched?.consent && !hasConsentRight(p, year)) return;
  const games = (destination.wins ?? 0) + (destination.losses ?? 0);
  if (destination.gm.direction.includes('Contender') && (games < 12 || destination.wins / games >= 0.54))
    return;
  return (
    p.name +
    ' 선수가 ' +
    (ntc ? '노트레이드 조항(NTC)' : matched?.consent ? 'RFA 매칭 후 이적 동의권' : '단년 재계약 동의권') +
    '을 행사해 ' +
    destination.abbr +
    ' 이적을 거부했습니다.'
  );
}

function windowFor(
  date: string,
  year: number,
  kind: 'draft' | 'two_way' | 'standard' | 'extension' | 'rookie_extension',
  lock?: Lock
) {
  const stamp = { date, kind };
  if (kind === 'draft' || kind === 'two_way')
    return {
      ...stamp,
      until: addDaysIso(date, 30),
      reason: kind === 'draft' ? '지명 신인 계약 30일' : '투웨이 계약 30일',
    };
  if (lock === 'extension' || lock === 'designated')
    return {
      ...stamp,
      until: laterMonth(date, lock === 'designated' ? 12 : 6),
      reason: lock === 'designated' ? '지정 베테랑 연장 1년' : '연장 계약 6개월',
    };
  if (kind !== 'standard') return { ...stamp, until: date, reason: '연장 계약' };
  const cut = lock === 'bird' ? year + 1 + '-01-15' : year + '-12-15';
  const three = laterMonth(date, 3);
  return {
    ...stamp,
    until: three > cut ? three : cut,
    reason: three > cut ? '계약 후 3개월' : lock === 'bird' ? '자팀 버드 재계약' : 'FA 신규 계약',
  };
}

// 최초 명단은 개막 자료에서 유형과 날짜가 연결된 선수만 사용한다. 미확인 연장 조건을 추정하지 않는다.
export function openingTradeWindow(p: Player) {
  const stamp = openingSignature(p.id);
  if (!stamp || (!p.isTwoWay && !p.salarySchedule?.some((r) => r.source === 'snapshot'))) return;
  const { kind, date } = stamp;
  const rows = p.salarySchedule ?? [];
  // 잔여 기간이 이미 5년 이상이거나 연장분의 인상률이 명확히 5%를 넘는 경우.
  const long =
    kind === 'extension' &&
    (rows.length >= 5 ||
      rows.slice(2).some((r, i) => r.salary - rows[i + 1].salary > Math.ceil(rows[i + 1].salary * 0.05)));
  return windowFor(date, 2026, kind, long ? 'extension' : undefined);
}

export function tradeWindow(p: Player) {
  let latest: ContractHistoryEntry | undefined;
  for (const event of p.contractHistory ?? []) {
    if (
      event.type === 'initial' ||
      event.type === 'option' ||
      event.type === 'trade' ||
      (event.type === 'draft' && !event.annualSalary) ||
      (event.type === 'extension' && !event.lock)
    )
      continue;
    if (!latest || event.date >= latest.date) latest = event;
  }
  if (!latest) return openingTradeWindow(p);
  const kind =
    latest.type === 'extension'
      ? 'extension'
      : p.isTwoWay
        ? 'two_way'
        : latest.type === 'draft'
          ? 'draft'
          : 'standard';
  return windowFor(latest.date, Number(latest.season.slice(0, 4)), kind, latest.lock);
}

export function tradeRestriction(p: Player, date: string) {
  const window = tradeWindow(p);
  if (window && date < window.until)
    return p.name + ' · ' + window.reason + ' · ' + window.until + '부터 거래 가능';
  const next = summerCapYear(date);
  if (!next) return;
  // 제7조 §8(c). 기존 계약이 이번 6월에 끝날 수 있는 선수에게는 시즌 종료 후 거래가 열리지 않는다.
  const line = salaryLines(p, next - 1).find((r) => r.year === next);
  if (endYear(p, next - 1) <= next || !line || line.decided === 'decline')
    return p.name + ' · 6월 계약 만료로 거래 불가';
  if (line.option !== 'none' && line.decided !== 'exercise')
    return p.name + ' · 다음 시즌 옵션 미결로 거래 불가';
}

// 제7조 §6(j)(6). 기지급분과 보장분을 합산해 두 번 잡지 않고 유력 보너스는 유지한다.
export function proratedCredit(row: SalaryRow, elapsed: number) {
  const base = protectedSalary(row);
  const earned = Math.round(base * Math.max(0, Math.min(1, elapsed)));
  return row.salary - Math.max(0, base - Math.max(row.guaranteed, earned));
}
export function outgoingValue(p: Player, date: string) {
  if (p.isTwoWay) return 0;
  const year = leagueYear(date);
  const next = summerCapYear(date);
  if (next) {
    const r = salaryLines(p, year, date).find((row) => row.year === next);
    if (!r) return 0;
    return Math.min(p.salary, proratedCredit(r, 0));
  }
  if (date >= year + 1 + '-01-08') return p.salary;
  const row = p.salarySchedule?.find((r) => r.year === year);
  if (
    !row ||
    row.guaranteed >= protectedSalary(row) ||
    (row.vest && row.vest !== 'undisclosed' && date >= row.vest)
  )
    return p.salary;
  const start = Date.parse(regularSeasonStart(year));
  const length = Date.parse(regularSeasonEnd(year)) - start + 86400000;
  return Math.min(p.salary, proratedCredit(row, (Date.parse(date) - start) / length));
}

// 제7조 §8(g). 신인 연장 평균은 영입팀의 매칭 심사에만 쓴다. 연장 첫해 맥스는 현 캡의 104.5%를 가정한다.
export function incomingValue(p: Player, year: number, cba: CBAConfig) {
  if (p.isTwoWay) return 0;
  if (p.renewedRookie !== year || !p.salarySchedule) return p.salary;
  const ext = p.salarySchedule.filter((r) => r.year > year);
  if (!ext.length || !ext[0].salary) return p.salary;
  const max = Math.round(cba.salaryCap * 1.045 * (p.rookieMaxRate ?? 0.25));
  const scale = Math.min(1, max / ext[0].salary);
  return Math.round(ext.reduce((n, r) => n + Math.round(r.salary * scale), p.salary) / (1 + ext.length));
}
