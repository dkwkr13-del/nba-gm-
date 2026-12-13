import type { CBAConfig, Player, Team } from '../types/game';
import { exceptionSeason, summerCapYear } from './seasonDates';
import { carryTradeCap } from './summerApron';
import { apronAfterTrade, apronExtras, bindCap, book, convertMle, leagueYear } from './financeBook';

export type Tpe = {
  id: string;
  date: string;
  end: string;
  amount: number;
  source: string;
  snt: boolean;
  used?: string;
};
export function maxBand(out: number, cba: CBAConfig) {
  if (out <= 0) return 0;
  const bump = Math.round(cba.taxMle * 1.5);
  return Math.floor(Math.max(Math.min(2 * out + 250000, out + bump), out * 1.25 + 250000));
}
export function minException(p: Player, cba: CBAConfig) {
  if (p.isTwoWay || /\bRS\b/.test(p.contract) || p.salary > cba.vetMinCapHit * 1.15) return false;
  if (p.salarySchedule)
    return (
      p.salarySchedule.length <= 2 &&
      p.salarySchedule.every((r) => r.salary <= cba.vetMinCapHit * 1.15) &&
      /\bmin\b|미니멈|최저/i.test(p.contract)
    );
  return /\bmin\b|미니멈|최저/i.test(p.contract) && !/[345]yr/i.test(p.contract);
}
export function tradeCredit(p: Player, y: number) {
  const rows = p.salarySchedule;
  if (!rows || p.renewedRookie !== y) return p.salary;
  return Math.round(rows.reduce((n, r) => n + r.salary, 0) / rows.length);
}
export function issueTpe(t: Team, date: string, amount: number, source: string, snt = false) {
  if (amount <= 0) return;
  const b = book(t),
    old = (b.tpe ?? []).filter((v) => date <= v.end);
  const y = +date.slice(0, 4) + 1,
    end = y + (date.slice(4) === '-02-29' ? '-02-28' : date.slice(4));
  t.finance = {
    ...b,
    tpe: [...old, { id: t.id + '-' + date + '-' + old.length, date, end, amount, source, snt }],
  };
}
// 예외권 발행일과 영입일 사이에 정규시즌이 끝나면 제7조 §2(e)(4) F 적용.
export function tpeCap(tpe: Tpe, date: string) {
  if (exceptionSeason(tpe.date) < exceptionSeason(date)) return '1st' as const;
  return tpe.snt ? ('2nd' as const) : null;
}
export function activeSalary(p: Player, year: number) {
  // 당일 지명·합류한 신인 연봉은 다음 시즌부터 발생한다.
  return !p.isTwoWay && (p.rookieMeta?.entryYear ?? p.rookieMeta?.draftYear ?? year) <= year;
}

export function salaryMatch(t: Team, outs: Player[], ins: Player[], cba: CBAConfig, date: string) {
  const year = leagueYear(date);
  const out = outs.filter((p) => activeSalary(p, year)),
    incoming = ins.filter((p) => activeSalary(p, year));
  const sum = (p: Player[]) => p.reduce((n, v) => n + v.salary, 0);
  const pendingPay = summerCapYear(date)
    ? sum(t.players.filter((p) => !p.isTwoWay && !activeSalary(p, year)))
    : 0;
  const payroll = t.payroll - pendingPay;
  const taxMle = !!t.finance?.usage?.taxMleUsed;
  const matched = incoming.filter((p) => !minException(p, cba));
  const exempt = sum(incoming) - sum(matched);
  const preApron = payroll + apronExtras(t.players, year);
  const postApron =
    preApron + sum(incoming) - sum(out) + apronExtras(incoming, year) - apronExtras(out, year);
  const credit = out.map((p) => tradeCredit(p, year));
  const total = credit.reduce((n, v) => n + v, 0);
  const normal = postApron > cba.firstApron ? total : maxBand(total, cba);
  const room = Math.max(0, cba.salaryCap - payroll + sum(out));
  let maxIn = Math.max(room, normal + exempt);
  let err: string | undefined;
  let tpe: Tpe | undefined;
  let cap = apronAfterTrade(pendingPay ? { ...t, payroll } : t, credit, sum(matched), cba);
  if ((sum(incoming) > maxIn || (cap === '1st' && taxMle)) && matched.length === 1) {
    tpe = (book(t).tpe ?? [])
      .filter(
        (e) =>
          !e.used &&
          e.date <= date &&
          e.end >= date &&
          e.amount >= matched[0].salary &&
          !((postApron > cba.firstApron || taxMle) && tpeCap(e, date) === '1st') &&
          !(postApron > cba.secondApron && e.snt)
      )
      .sort((a, b) => a.end.localeCompare(b.end) || a.amount - b.amount)[0];
    if (tpe) {
      maxIn = tpe.amount + exempt;
      cap = tpeCap(tpe, date);
    }
  }
  if (cap === '1st' && taxMle) {
    maxIn = Math.max(room, total + exempt);
    err = t.id + ' · 납세 MLE 사용 후에는 확장 매칭·지난 정규시즌 TPE로 영입할 수 없습니다.';
  } else if (!tpe && postApron > cba.secondApron && credit.length >= 2 && sum(matched) > Math.max(...credit))
    err = t.id + ' · 2nd Apron 초과 팀은 연봉 합산(Aggregation) 불가';
  else if (!tpe && postApron > cba.firstApron && sum(matched) > total)
    err = t.id + ' · 1st Apron 초과 시 송출 연봉의 100%까지 수령 가능';
  const issued = sum(out) - (tpe ? 0 : sum(incoming));
  return { maxIn, cap, err, tpe, preApron, postApron, issued: Math.max(0, issued), exempt };
}
export function recordExchange(
  before: Team,
  t: Team,
  outs: Player[],
  ins: Player[],
  cba: CBAConfig,
  date: string
) {
  const m = salaryMatch(before, outs, ins, cba, date);
  if (m.tpe) {
    const b = book(t);
    t.finance = {
      ...b,
      tpe: b.tpe?.map((e) =>
        e.id === m.tpe!.id
          ? {
              ...e,
              used: ins
                .filter((p) => activeSalary(p, leagueYear(date)) && !minException(p, cba))
                .map((p) => p.name)
                .join(' · '),
            }
          : e
      ),
    };
  }
  const reason = m.tpe
    ? m.cap === '1st'
      ? '이전 정규시즌 TPE 사용'
      : '사인앤트레이드 TPE 사용'
    : m.cap === '1st'
      ? '트레이드 연봉 추가 수령'
      : '트레이드 연봉 합산';
  bindCap(t, m.cap, reason);
  const carryYear = summerCapYear(date);
  if (m.cap && carryYear) carryTradeCap(t, carryYear, m.cap, reason);
  convertMle(t, cba, m.postApron);
  if (m.issued > 0)
    issueTpe(
      t,
      date,
      m.issued,
      outs
        .filter((p) => activeSalary(p, leagueYear(date)))
        .map((p) => p.name)
        .join(' · ')
    );
}
