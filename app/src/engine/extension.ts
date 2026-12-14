import { extensionLock,laterMonth } from './tradeRules';
import { sheetAmendmentDate } from './rfaRules';
import { agencyOf, agentKey, GM, playerKey, recordBond, relationDiscount } from './clubRelations';
import type { CBAConfig, ContractOptionType, Player, SeasonHistoryRecord, Team } from '../types/game';
import { yearsOfService,book, endYear, projectedCba, salaryLines, salarySchedule, upcomingOption, protectedSalary } from './financeBook';
import { computeFaMarketSalary } from './freeAgencyEngine';
import type { OptionVotes } from './rookieOptions';

export type ExtensionOffer = {
  salary: number;
  years: number;
  raise: 0 | 0.05 | 0.08;
  option: ContractOptionType;
  guarantee: 1 | 0.75 | 0.5;
  escalator?: boolean;
};
export type ExtensionMessage = { date: string; offer: ExtensionOffer; reply: string };
export type ExtensionTalk = {
  log: ExtensionMessage[];
  status: 'counter' | 'agreed' | 'signed' | 'closed';
  expires: string;
  counter?: ExtensionOffer;
};
export type ContractContext = { year: number; date: string; cba: CBAConfig; history: SeasonHistoryRecord[] };
export const agentOf = agencyOf;
export const service=yearsOfService;
export function qualifyingAwards(id: string, year: number, history: SeasonHistoryRecord[]) {
  const rows = history.filter((h) => {
    const y = Number(h.season.slice(0, 4));
    return y < year && year - y <= 3;
  });
  const valid = (v: { playerId: string; gp: number } | null) => v?.playerId === id && v.gp >= 65;
  const flags = rows.map(({ awards: a, season }) => ({
    last: +season.slice(0, 4) === year - 1,
    mvp: valid(a.mvp),
    dpoy: valid(a.dpoy),
    all: [...a.allNbaFirst, ...a.allNbaSecond, ...a.allNbaThird].some(valid),
  }));
  return (
    flags.some((f) => f.mvp || (f.last && (f.all || f.dpoy))) ||
    flags.filter((f) => f.dpoy).length >= 2 ||
    flags.filter((f) => f.all).length >= 2
  );
}
export function extensionRules(p: Player, ctx: ContractContext) {
  const { year, date, cba, history } = ctx;
  const end = endYear(p, year),
    remaining = end - year;
  const rookie = /\bRS\b/.test(p.contract) && !p.extendedIn;
  const serviceYears = service(p, year);
  const honor = qualifyingAwards(p.id, year, history);
  const moved = (p.contractHistory ?? []).some(
    (h) =>
      ['fa_signing', 'sign_and_trade'].includes(h.type) ||
      (h.type === 'trade' && service(p, Number(h.season.slice(0, 4))) >= 4)
  );
  const veteran = honor && serviceYears >= 7 && serviceYears <= 8 && !moved;
  const percent = rookie
    ? honor
      ? 0.3
      : 0.25
    : veteran || serviceYears + remaining >= 10
      ? 0.35
      : serviceYears + remaining >= 7
        ? 0.3
        : 0.25;
  const rules = projectedCba(cba, remaining),
    last = salaryLines(p, year).at(-1);
  const ceiling = Math.floor(rules.salaryCap * percent);
  const maximum =
    rookie || veteran
      ? ceiling
      : Math.min(ceiling, Math.round(Math.max(last?.salary ?? p.salary, cba.nonTaxMle) * 1.4));
  const maxYears = rookie ? 5 : Math.max(1, (veteran ? 6 : 5) - remaining);
  const when = date.slice(5);
  const amendmentDate = sheetAmendmentDate(p,date);
  const reason = amendmentDate
    ? `오퍼시트로 계약해 ${amendmentDate}부터 계약을 변경할 수 있습니다.`
    : p.isTwoWay
    ? '투웨이 계약은 정규 전환 후 검토합니다.'
    : p.extendedIn === year
      ? '이번 시즌 이미 연장했습니다.'
      : remaining < 1 || remaining > (rookie ? 1 : 2)
        ? rookie
          ? '4년차 시즌에 협상 가능합니다.'
          : '계약 만료 1~2년 전에 협상 가능합니다.'
        : last?.option !== 'none' && last?.decided !== 'exercise'
          ? '먼저 마지막 연도 옵션을 확정해야 합니다.'
          : (rookie && when > '10-15') || (rookie && when < '03-01')
            ? '신인 연장 기간은 3월 1일~10월 15일입니다.'
            : !rookie && /\b[12]yr\b/i.test(p.contract) && !p.extendedIn
              ? '1~2년 단기 계약은 FA에서 재계약합니다.'
              : '';
  const estimate = computeFaMarketSalary(p.ovr, p.age + remaining, rules,serviceYears+remaining);
  const low = Math.max(rules.vetMinCapHit, Math.round(estimate * 0.89));
  const high = Math.min(ceiling, Math.round(estimate * 1.12));
  return {
    end,
    remaining,
    rookie,
    veteran,
    honor,
    percent,
    maximum,
    maxYears,
    reason,
    estimate,
    low,
    high,
    minimum: rules.vetMinCapHit,
  };
}
// 제7조 §8(f). 이적 직후 6개월은 트레이드와 함께 허용되는 연장 범위만 연다.
function extensionLimit(p:Player,o:ExtensionOffer,ctx:ContractContext) {
  const r=extensionRules(p,ctx);
  const last=salaryLines(p,ctx.year).at(-1)?.salary??p.salary;
  const designated = r.veteran && o.salary > Math.floor(projectedCba(ctx.cba,r.remaining).salaryCap*.3);
  return extensionLock(r.rookie,designated,r.remaining+o.years,o.salary,last,o.raise,ctx.cba);
}
export function checkTerms(p: Player, o: ExtensionOffer, ctx: ContractContext) {
  const r = extensionRules(p, ctx);
  if (r.reason) return r.reason;
  if (!Number.isInteger(o.years) || o.years < 1 || o.years > r.maxYears)
    return '기간은 1~' + r.maxYears + '년까지 가능합니다.';
  if (!Number.isInteger(o.salary) || o.salary > r.maximum || o.salary < r.minimum)
    return '첫해 급여가 허용 범위를 벗어났습니다.';
  if (
    ![0, 0.05, 0.08].includes(o.raise) ||
    ![1, 0.75, 0.5].includes(o.guarantee) ||
    !['PO', 'TO', 'none'].includes(o.option)
  )
    return '인상률, 옵션, 보장률을 확인하세요.';
  if (o.option !== 'none' && (o.years === 1 || o.guarantee !== 1))
    return '옵션은 2년 이상 계약에만 허용되며 부분 보장과 병행할 수 없습니다.';
  if (extensionLimit(p,o,ctx)) {
    const moved = p.contractHistory?.filter(h=>h.type==='trade' && h.date<=ctx.date).map(h=>h.date).sort().at(-1);
    if (moved && ctx.date<laterMonth(moved,6)) return '이적 후 6개월이 지나는 '+laterMonth(moved,6)+'부터 가능한 연장 조건입니다.';
  }
  if (o.escalator && (!r.rookie || r.honor || o.salary !== r.maximum))
    return '수상 연동은 지정 신인 맥스 제안에서 사용합니다.';
  return '';
}
const same = (a: ExtensionOffer, b: ExtensionOffer) =>
  a.salary === b.salary &&
  a.years === b.years &&
  a.option === b.option &&
  a.raise === b.raise &&
  a.guarantee === b.guarantee &&
  !!a.escalator === !!b.escalator;
const plusDays = (s: string, n: number) => new Date(Date.parse(s) + n * 86400000).toISOString().slice(0, 10);
export function negotiateExtension(
  t: Team,
  p: Player,
  offer: ExtensionOffer,
  ctx: ContractContext,
  sign = false
) {
  const fail = checkTerms(p, offer, ctx);
  if (fail) throw new Error(fail);
  if (!t.players.includes(p)) throw new Error('선수 소속이 바뀌었습니다.');
  const b = book(t),
    r = extensionRules(p, ctx);
  const prev = b.extensions?.[p.id],
    active = prev && prev.expires >= ctx.date ? prev : undefined;
  if (active?.status === 'closed') throw new Error(active.expires + '까지 협상 중단 상태입니다.');
  const prior = active?.log.at(-1);
  if (sign) {
    if (!prior || active?.status !== 'agreed' || !same(prior.offer, offer))
      throw new Error('현재 조건으로 선수 측과 다시 합의하세요.');
    const lines = salarySchedule(
      r.end,
      offer.years,
      offer.salary,
      offer.raise,
      offer.option,
      offer.guarantee
    );
    const lock = extensionLimit(p,offer,ctx);
    p.salarySchedule = [...salaryLines(p, ctx.year), ...lines];
    p.extendedIn = ctx.year;
    p.renewedRookie = r.rookie ? ctx.year : undefined;
    p.rookieMaxRate = r.rookie ? (r.honor ? 0.30 : 0.25) : undefined;
    p.contractEndYear = r.end + offer.years;
    p.isExpiring = false;
    p.awardEscalator = offer.escalator ? r.end : undefined;
    p.contract =
      r.end +
      '-' +
      String(p.contractEndYear).slice(-2) +
      ' 연장 ' +
      offer.years +
      '년' +
      (offer.option === 'none' ? '' : ' · ' + offer.option) +
      (/\bNTC\b/.test(p.contract) ? ' NTC' : '');
    p.contractHistory = [
      ...(p.contractHistory ?? []),
      {
        season: ctx.year + '-' + String(ctx.year + 1).slice(2),
        date: ctx.date,
        teamAbbr: t.id,
        type: 'extension',
        lock,
        summary:
          p.contract +
          ' · 마지막 해 ' +
          (offer.option === 'TO' ? '팀 옵션' : offer.guarantee * 100 + '% 보장'),
        annualSalary: offer.salary,
      },
    ];
    t.finance = { ...b, extensions: { ...b.extensions, [p.id]: { ...active, status: 'signed' } } };
    recordBond(t, playerKey(p), GM, ctx.date, p.name + ' 연장 계약 합의', 8, 6, -8);
    recordBond(t, agentKey(agentOf(p)), GM, ctx.date, p.name + ' 대리인과 협상 완료', 5, 4, -5);
    return '연장 계약 확정 · ' + r.end + '년부터 적용';
  }
  if (prior && same(prior.offer, offer)) throw new Error('이미 검토한 조건입니다. 기존 회신을 확인하세요.');
  const round = (active?.log.length ?? 0) + 1;
  const money =
    offer.salary /
    Math.max(1, Math.min(r.estimate, Math.round(ctx.cba.salaryCap * r.percent * 1.07 ** r.remaining)));
  const security =
    (offer.years >= 3 ? 0.035 : 0) +
    (offer.option === 'PO' ? 0.045 : offer.option === 'TO' ? -0.085 : 0) -
    (1 - offer.guarantee) * 0.19 +
    (offer.raise - 0.05) * 1.25;
  const appeal =
    money +
    security +
    relationDiscount(t, p) +
    ((p.morale ?? 60) - 60) / 450 +
    Math.min(0.025, 0.007 * (round - 1));
  const agreed = appeal >= 0.955;
  const closed = !agreed && round >= 4;
  const counter: ExtensionOffer = {
    salary: Math.min(r.maximum, Math.max(r.minimum, Math.round(r.estimate * (1.05 - round * 0.015)))),
    years: Math.min(r.maxYears, p.age > 31 ? 2 : 4),
    raise: 0.08,
    option: r.maxYears >= 2 ? 'PO' : 'none',
    guarantee: 1,
  };
  const reply = agreed
    ? '선수와 검토했습니다. 3일 안에 지금 조건대로 서명할 수 있습니다.'
    : closed
      ? '입장 차가 큽니다. 2주 후에 다시 이야기합시다.'
      : money < 0.85
        ? '첫해 급여가 시장 평가에 못 미칩니다. 수정안을 보냈습니다.'
        : offer.option === 'TO'
          ? '마지막 해의 선택권을 선수가 갖기 원합니다.'
          : '보장 기간과 연간 인상률을 높여 주세요.';
  const talk: ExtensionTalk = {
    status: agreed ? 'agreed' : closed ? 'closed' : 'counter',
    expires: plusDays(ctx.date, agreed ? 3 : closed ? 14 : 7),
    log: [...(active?.log ?? []), { date: ctx.date, offer: { ...offer }, reply }],
    counter: agreed || closed ? undefined : counter,
  };
  t.finance = { ...b, extensions: { ...b.extensions, [p.id]: talk } };
  if (closed) recordBond(t, agentKey(agentOf(p)), GM, ctx.date, p.name + ' 협상 중단', -6, -4, 10);
  return reply;
}
export function resolveEscalators(
  teams: Team[],
  year: number,
  cba: CBAConfig,
  history: SeasonHistoryRecord[]
) {
  for (const t of teams)
    for (const p of t.players)
      if (p.awardEscalator === year) {
        if (qualifyingAwards(p.id, year, history)) {
          for (const row of p.salarySchedule ?? [])
            if (row.year >= year) {
              row.salary = Math.round(row.salary * 1.2);
              row.guaranteed = Math.round(row.guaranteed * 1.2);
            }
          p.contractHistory = [
            ...(p.contractHistory ?? []),
            {
              date: year + '-07-01',
              teamAbbr: t.id,
              type: 'extension',
              season: year + '-' + String(year + 1).slice(-2),
              summary: '수상 기준 달성 · 지정 신인 맥스 30%',
              annualSalary: Math.round(projectedCba(cba).salaryCap * 0.3),
            },
          ];
        }
        p.awardEscalator = undefined;
      }
}
export function optionBoard(team: Team, y: number, cba: CBAConfig) {
  return team.players.flatMap((p) => {
    const opt = upcomingOption(p, y);
    if (!opt) return [];
    const value = computeFaMarketSalary(p.ovr, p.age + 1, projectedCba(cba), service(p, y));
    const playerStay = opt.option !== 'TO' &&
      (opt.salary >= value * (p.age > 31 ? 0.83 : 1.01) || (p.injury?.gamesOut ?? 0) > 14);
    const teamStay = opt.option !== 'PO' &&
      opt.salary <= value * (team.payroll > cba.luxuryTax ? 1.01 : 1.15);
    // 한쪽의 행사로 연장된다. 선수 본인이 행사하면 구단의 거절로 FA를 만들 수 없다.
    const requiresVote = opt.option === 'TO' || (opt.option === 'MO' && !playerStay);
    return [{ player: p, option: opt, playerStay, requiresVote, stay: playerStay || teamStay }];
  });
}
export function resolveOptions(
  teams: Team[],
  year: number,
  cba: CBAConfig,
  user: string,
  votes: OptionVotes,
  auto: boolean
) {
  const board = teams.flatMap((t) => optionBoard(t, year, cba).map((option) => ({ ...option, t })));
  // 빠진 선택이 있으면 다른 구단을 포함해 누구의 계약도 먼저 바꾸지 않는다.
  const pending = board.find((v) => v.t.id === user && v.requiresVote && !votes[v.player.id]);
  if (!auto && pending) throw new Error(pending.player.name + '의 옵션을 선택하세요.');
  for (const { t, player: p, option: o, stay, playerStay, requiresVote } of board) {
    const vote = t.id === user && requiresVote ? votes[p.id] : undefined;
    const keep = vote ? vote === 'exercise' : stay;
    p.salarySchedule = salaryLines(p, year - 1).map((r) =>
      r.year === year
        ? {
            ...r,
            // PO의 부분 보장 조건은 행사 뒤에도 그대로 남는다.
            guaranteed: !keep ? 0 : r.option === 'PO' ? r.guaranteed : protectedSalary(r),
            decided: keep ? 'exercise' : 'decline',
          }
        : r
    );
    const side = o.option === 'PO' ? '선수' : o.option === 'MO' ? '양측' : '구단';
    const detail = o.option === 'MO' && keep ? (playerStay ? '선수 ' : '구단 ') : '';
    const note = side + ' 옵션 ' + detail + (keep ? '행사' : '거절 · FA');
    if (!keep) {
      p.contractEndYear = year;
      p.isExpiring = true;
    }
    p.contract = p.contract.replace(/\b(TO|PO|MO)\b/, '') + ' · ' + note;
    p.contractHistory = [
      ...(p.contractHistory ?? []),
      {
        season: year + '-' + String(year + 1).slice(-2),
        date: year + '-06-30',
        teamAbbr: t.id,
        type: 'option',
        summary: note,
        annualSalary: keep ? o.salary : 0,
      },
    ];
  }
}
