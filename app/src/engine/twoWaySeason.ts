import { recall } from './affiliateRecord';
import type { Team, Player, FreeAgent, CBAConfig, PlayerSeasonStats, PlayerBoxLine } from '../types/game';
import { apronPay, convertMle, payroll, projectedCba, bookRelease, releaseQuote } from './financeBook';
import { computeTeamOvr } from '../utils/format';
import { signedService } from './contractRecord';
import { preparePlayer, detailFor, roll } from './playerGrowth';

export const INDIVIDUAL_LIMIT = 50;
export const SHORT_ROSTER_LIMIT = 90;

// 연봉이 사치세에 가까우면 끝자리 한 칸을 투웨이 전환에 쓰기 위해 남겨 둔다.
export function targetSize(t: Team, c: CBAConfig, year: number) {
  const draw = roll([year, t.id, 'slot'].join('/'));
  return apronPay(t) > c.secondApron || draw < (t.payroll > c.luxuryTax - 3e6 ? 0.9 : 0.25) ? 14 : 15;
}
function slots(t: Team) {
  return t.players.filter((p) => !p.isTwoWay).length;
}
export function groupLeft(t: Team) {
  return slots(t) >= 15 ? Infinity : Math.max(0, SHORT_ROSTER_LIMIT - (t.twoWayUsage?.used ?? 0));
}
function ledger(t: Team, year: number) {
  if (t.twoWayUsage?.year !== year) t.twoWayUsage = { year, used: 0, converted: [], added: [] };
  return t.twoWayUsage;
}
export function trackTwoWays(t: Team, box: PlayerBoxLine[], year: number) {
  const use = ledger(t, year);
  const short = slots(t) < 15;
  for (const p of t.players) {
    if (!p.isTwoWay || !box.some((v) => v.playerId === p.id && v.min > 0)) continue;
    p.twoWayGames = (p.twoWayGames ?? 0) + 1;
    if (short) use.used++;
  }
}

export function standardTerms(t: Team, p: Player, c: CBAConfig, year: number, date: string) {
  const start = Date.parse(year + '-10-20'),
    end = Date.parse(year + 1 + '-04-11');
  const day = Date.parse(date);
  const ratio =
    Math.max(1, Math.min((end - start) / 86400000 + 1, (end - day) / 86400000 + 1)) /
    ((end - start) / 86400000 + 1);
  const salary = Math.round(c.vetMinCapHit * ratio);
  const hard = t.hardCap === '1st' ? c.firstApron : t.hardCap === '2nd' ? c.secondApron : Infinity;
  const cost = payroll(t) + salary;
  const blocked = !p.isTwoWay
    ? '이미 정규 계약을 체결했습니다.'
    : !Number.isFinite(day) || day > end || day < Date.parse(year + '-10-01')
      ? '정규시즌 종료 전에만 전환할 수 있습니다.'
      : slots(t) >= 15
        ? '정규 계약 한 자리가 필요합니다.'
        : apronPay(t,cost) > hard
          ? '전환 시 하드캡을 초과합니다.'
          : '';
  return { salary, cost, following: projectedCba(c).vetMinCapHit, blocked };
}

// 이미 복사한 팀에만 반영한다. 첫해 일할 급여와 다음 시즌 보장액을 따로 남긴다.
export function convertTwoWay(t: Team, id: string, c: CBAConfig, year: number, date: string, years: 1 | 2) {
  const p = t.players.find((v) => v.id === id);
  if (!p) return '계약 대상이 명단에 없습니다.';
  const terms = standardTerms(t, p, c, year, date);
  if (terms.blocked) return terms.blocked;
  const stats = ledger(t, year);
  const salary = terms.salary;
  stats.spent = (stats.spent ?? 0) + Math.max(0, p.salary - twoWayPay(c, year, date));
  recall(t, p, date, '정규 전환');
  p.isTwoWay = false;
  p.salary = salary;
  p.isExpiring = years === 1;
  p.contractEndYear = year + years;
  p.contract = years + 'yr/TW 전환 (' + year + '-' + String(year + years).slice(-2) + ')';
  p.rookieOptions = [];
  p.salarySchedule = [{ year, salary, guaranteed: salary, option: 'none' }];
  if (years === 2)
    p.salarySchedule.push({
      year: year + 1,
      salary: terms.following,
      guaranteed: terms.following,
      option: 'none',
    });
  const note = p.name + ' · 투웨이 → ' + years + '년 정규 계약';
  p.contractHistory = [
    ...(p.contractHistory ?? []),
    {
      season: year + '-' + String(year + 1).slice(-2),
      date,
      teamAbbr: t.abbr,
      type: 'conversion',
      annualSalary: salary,
      summary: note,
    },
  ];
  stats.converted.push({ id, name: p.name, date });
  t.payroll = payroll(t);
  convertMle(t,c);
  t.teamOvr = computeTeamOvr(t.players);
}

// §66. 주당 한 차례 정도 검토하고 정규시즌 최종 경기 뒤 마지막으로 검토한다.
export function manageTwoWays(
  t: Team,
  market: FreeAgent[],
  c: CBAConfig,
  year: number,
  date: string,
  stats: Record<string, PlayerSeasonStats>,
  waive: (p: Player) => void
) {
  const games = t.wins + t.losses;
  if (games % 4 !== 0 && games !== 82) return;
  const seed = year + '/' + t.id + '/tw/' + games;
  const count = slots(t);
  const score = (p: Player) =>
    p.ovr +
    (p.age <= 22 ? 0.9 : 0) +
    Math.min(2, (p.twoWayGames ?? 0) / 20) +
    Math.min(1, (p.gLeagueStats?.gp ?? 0) / 28);
  const options = t.players.filter((p) => p.isTwoWay && !p.injury).sort((a, b) => score(b) - score(a));
  const target = options[0];
  const floor = t.players.filter((p) => !p.isTwoWay).sort((a, b) => a.ovr - b.ovr)[0];
  const feb = date >= year + 1 + '-02-01',
    march = date >= year + 1 + '-03-01';
  const taxed = t.payroll > c.luxuryTax;
  const late = date >= year + 1 + '-03-24';
  const chance =
    games === 82
      ? 0.85
      : late
        ? taxed
          ? 0.12
          : 0.2
        : march
          ? taxed
            ? 0.03
            : 0.06
          : feb
            ? taxed
              ? 0.04
              : 0.12
            : taxed
              ? 0.01
              : 0.03;
  if (target && floor) {
    const ready = score(target) >= floor.ovr || (feb && score(target) >= floor.ovr - 3 && target.age <= 25);
    const limit = (target.twoWayGames ?? 0) >= 50 || groupLeft(t) <= 0;
    const need =
      count < 14 ||
      (count === 14 &&
        ((limit && score(target) >= floor.ovr - 1 && (games === 82 || roll(seed + '/limit') < 0.3)) ||
          (ready && roll(seed) < chance)));
    if (need) convertTwoWay(t, target.id, c, year, date, target.ovr >= 70 && target.age < 25 ? 2 : 1);
    else if (count === 15 && roll(seed + '/swap') < (feb ? 0.3 : 0.08)) {
      // 1라운드 신인·장기 부상자·다년 계약자는 정리하지 않는다.
      const cut = t.players
        .filter(
          (p) =>
            !p.isTwoWay &&
            p.isExpiring &&
            !p.contractHistory?.some((v) => v.type === 'conversion' && v.date >= year + '-10-01') &&
            !p.injury &&
            p.salary <= c.vetMinCapHit * 1.05 &&
            !/\bRS\b/.test(p.contract) &&
            p.ovr + (feb ? 1.5 : 3) < target.ovr
        )
        .sort((a, b) => a.ovr - b.ovr)[0];
      if (cut) {
        const due = releaseQuote(cut, year, false, 0, date).amounts[0] ?? 0;
        const proposal = { ...t, players: t.players.filter((p) => p !== cut), deadCap: t.deadCap + due };
        if (!standardTerms(proposal, target, c, year, date).blocked) {
          t.players = proposal.players;
          t.starterIds = t.starterIds?.filter((v) => v !== cut.id);
          bookRelease(t, cut, year, '투웨이 전환 명단 조정', false, 0, date);
          waive(cut);
          convertTwoWay(t, target.id, c, year, date, 1);
        }
      }
    }
  }
  if (roll(seed + '/fill') < 0.5) fillTwoWay(t, market, c, year, date, stats);
}

// 상대 구단과 사용자가 같은 후보·계약 조건을 사용한다. 이미 우리 리그에서 뛴 선수는 이 풀에 넣지 않는다.
export function twoWayCandidate(
  f: FreeAgent,
  c: CBAConfig,
  stats: Record<string, PlayerSeasonStats>,
  year: number
) {
  return (
    f.age <= 25 &&
    f.ovr >= 61 &&
    f.ovr <= 75 &&
    !f.injury &&
    !f.isRfa &&
    !f.contractHistory?.some((v) => v.type === 'conversion' && v.date >= year + '-10-01') &&
    f.askingSalary <= c.vetMinCapHit * 1.2 &&
    !stats[f.careerId ?? f.rookieMeta?.careerId ?? f.id]?.gp &&
    (f.serviceRecord?.total ?? f.serviceYears ?? f.rookieMeta?.yearsPro ?? f.age - 20) <= 3
  );
}

export function twoWayPay(c: CBAConfig, year: number, date: string) {
  const oct = Date.parse(year + '-10-20'),
    apr = Date.parse(year + 1 + '-04-11');
  return Math.round(
    c.twoWaySalary * Math.min(1, (apr - Date.parse(date) + 86400000) / (apr - oct + 86400000))
  );
}

export function fillTwoWay(
  t: Team,
  market: FreeAgent[],
  c: CBAConfig,
  year: number,
  date: string,
  stats: Record<string, PlayerSeasonStats>,
  selected?: string
) {
  if (date < year + '-10-01' || date > year + 1 + '-03-04' || t.players.filter((p) => p.isTwoWay).length >= 3)
    return;
  const value = (p: FreeAgent) =>
    p.ovr + (p.age <= 22 ? 1.5 : 0) + Number(p.summerInterest?.includes(t.id) ?? false);
  let index = -1;
  for (let i = 0; i < market.length; i++) {
    const f = market[i];
    if ((selected && f.id !== selected) || !twoWayCandidate(f, c, stats, year)) continue;
    if (index < 0 || value(f) > value(market[index])) index = i;
  }
  if (index < 0) return;
  const pay = twoWayPay(c, year, date);
  const [f] = market.splice(index, 1);
  const profile = detailFor(f),
    id = f.rookieMeta?.careerId ?? f.careerId ?? profile.origin;
  t.players.push(
    preparePlayer({
      id,
      name: f.name,
      age: f.age,
      pos: f.pos,
      draft: f.draft,
      ovr: f.ovr,
      ratings: f.ratings,
      contract: '1yr/TW (' + year + '-' + String(year + 1).slice(-2) + ')',
      contractEndYear: year + 1,
      salary: pay,
      isTwoWay: true,
      twoWayGames: 0,
      isExpiring: true,
      developmentProfile: profile,
      serviceRecord: signedService(f, t.id, year),
      injury: null,
      gLeagueStats: f.gLeagueStats,
      gLeagueAdaptationGames: f.gLeagueStats?.gp ? 3 : 0,
      injuryHistory: f.injuryHistory,
      rookieMeta: f.rookieMeta,
      availability: f.availability,
      recovery: f.recovery,
      rebound: f.rebound,
      contractHistory: [
        ...(f.contractHistory ?? []),
        {
          season: year + '-' + String(year + 1).slice(-2),
          date,
          teamAbbr: t.abbr,
          type: 'fa_signing',
          annualSalary: pay,
          summary: '시즌 중 투웨이 영입',
        },
      ],
    })
  );
  ledger(t, year).added.push(id);
  return f;
}
