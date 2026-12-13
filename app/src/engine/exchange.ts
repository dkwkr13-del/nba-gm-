import type { CBAConfig, Player, Team } from '../types/game';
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
export function salaryMatch(t: Team, outs: Player[], ins: Player[], cba: CBAConfig, date: string) {
  const year = leagueYear(date);
  const out = outs.filter((p) => !p.isTwoWay),
    incoming = ins.filter((p) => !p.isTwoWay);
  const sum = (p: Player[]) => p.reduce((n, v) => n + v.salary, 0);
  const matched = incoming.filter((p) => !minException(p, cba));
  const exempt = sum(incoming) - sum(matched);
  const preApron = t.payroll + apronExtras(t.players, year);
  const postApron =
    preApron + sum(incoming) - sum(out) + apronExtras(incoming, year) - apronExtras(out, year);
  const credit = out.map((p) => tradeCredit(p, year));
  const total = credit.reduce((n, v) => n + v, 0);
  const normal = postApron > cba.firstApron ? total : maxBand(total, cba);
  const room = Math.max(0, cba.salaryCap - t.payroll + sum(out));
  let maxIn = Math.max(room, normal + exempt);
  let err: string | undefined;
  let tpe: Tpe | undefined;
  let cap = apronAfterTrade(t, credit, sum(matched), cba);
  if (sum(incoming) > maxIn && matched.length === 1) {
    tpe = (book(t).tpe ?? [])
      .filter(
        (e) =>
          !e.used &&
          e.date <= date &&
          e.end >= date &&
          e.amount >= matched[0].salary &&
          !(postApron > cba.firstApron && leagueYear(e.date) < year) &&
          !(postApron > cba.secondApron && e.snt)
      )
      .sort((a, b) => a.end.localeCompare(b.end) || a.amount - b.amount)[0];
    if (tpe) {
      maxIn = tpe.amount + exempt;
      cap = leagueYear(tpe.date) !== year ? '1st' : tpe.snt ? '2nd' : null;
    }
  }
  if (!tpe && postApron > cba.secondApron && credit.length >= 2 && sum(matched) > Math.max(...credit))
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
                .filter((p) => !p.isTwoWay && !minException(p, cba))
                .map((p) => p.name)
                .join(' · '),
            }
          : e
      ),
    };
  }
  bindCap(
    t,
    m.cap,
    m.tpe
      ? m.cap === '1st'
        ? '전년도 TPE 사용'
        : '사인앤트레이드 TPE 사용'
      : m.cap === '1st'
        ? '트레이드 연봉 추가 수령'
        : '트레이드 연봉 합산'
  );
  convertMle(t, cba, m.postApron);
  if (m.issued > 0)
    issueTpe(
      t,
      date,
      m.issued,
      outs
        .filter((p) => !p.isTwoWay)
        .map((p) => p.name)
        .join(' · ')
    );
}
