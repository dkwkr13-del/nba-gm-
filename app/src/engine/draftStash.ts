import type { CBAConfig, DraftRight, DraftProspect, FreeAgent, Team } from '../types/game';
import type { ProspectWorld } from './prospectWorld';
import { randomFor } from './draftClass';
import { seasonGrowth } from './playerGrowth';
import { prospectToPlayer } from './offseasonEngine';
import { apronPay, payroll, projectedCba } from './financeBook';
import { outstandingQo } from './freeAgencyEngine';
import { draftSalary } from './rookieScale';
import { nextApron, apronProblem } from './summerApron';
import { detectProspectRegion } from './scoutingEngine';
import { computeTeamOvr } from '../utils/format';

// 원본 stash.js의 선언과 구단 선택을 분리한다. 같은 지명을 다시 열어도 의사가 달라지지 않는다.
export const eligibleForStash = (p: DraftProspect) =>
  !p.reentry && detectProspectRegion(p.origin) === 'international';
export const insistsOnStash = (p: DraftProspect) =>
  eligibleForStash(p) && randomFor(p, 'stash/decision') < 0.15;
export const clubWantsStash = (p: DraftProspect, pick: number) =>
  eligibleForStash(p) && randomFor(p, 'stash/ai') < (pick > 30 ? 0.5 : pick > 15 ? 0.25 : 0.05);
export const debutRequested = (r: DraftRight) => r.reports.length === 3 && r.reports.every((v) => v.dominant);
export const rightsSalary = (r: DraftRight, cba: CBAConfig) => draftSalary(r.pick, cba);

function recordOverseas(r: DraftRight, year: number, team: Team, world?: ProspectWorld): DraftRight {
  if (year <= r.year || year > r.year + 3 || r.reports.some((row) => row.year === year)) return r;
  const p = r.prospect;
  const player = prospectToPlayer(
    p,
    team.abbr,
    r.pick,
    r.year,
    0,
    r.pick <= 30 ? 'rookie_scale_1r' : 'second_round_std'
  );
  const a = world?.members[p.id];
  if (
    world &&
    world.year === year &&
    a?.stage === 'rights' &&
    a.rightsYear === r.year &&
    a.rightsClub === team.id
  ) {
    // 현재의 시즌이 진행 중일 때는 평가를 앞당기거나 별도 수치를 생성하지 않는다.
    if (world.through < year + '-03-26' || world.cursor < world.fixtures.length) return r;
    const b = a.stats,
      club = world.clubs[a.club];
    const played = b.min / Math.max(1, b.gp) / club.duration;
    const role = played >= 0.55 ? '주전' : played >= 0.25 ? '로테이션' : '벤치';
    const points = b.gp ? Math.round((10 * b.pts) / b.gp) / 10 : 0;
    const injured = b.missed >= 4 || !!(a.returnOn && a.returnOn > world.through);
    const dominant = role === '주전' && b.gp >= 12 && points >= 12 && !injured;
    const prospect = {
      ...p,
      ...(injured ? {} : seasonGrowth(player, year, b, 0, 0, world.through)),
      age: p.age + 1,
      origin: a.player.origin,
    };
    const report = {
      year,
      points,
      role,
      injured,
      dominant,
      club: club.name,
      gp: b.gp,
      totalMin: b.min,
      totalReb: b.reb,
      totalAst: b.ast,
      missed: b.missed,
    };
    return { ...r, prospect, reports: [...r.reports, report] };
  }
  // 독립 리그에서 뛰지 않았던 구판 저장은 그 시즌까지 기존 평가 방식을 유지한다.
  const injured = randomFor(p, 'stash/health/' + year) < 0.08;
  const next = {
    ...p,
    ...(injured ? {} : seasonGrowth(player, year, undefined, 0, 0, year + '-06-25')),
    age: p.age + 1,
  };
  const points =
    Math.round(
      Math.max(1.5, Math.min(26, (next.ovr - 48) * 0.55 + (randomFor(p, 'stash/points/' + year) - 0.5) * 5)) *
        10
    ) / 10;
  const role = next.ovr >= 64 ? '주전' : next.ovr >= 56 ? '로테이션' : '벤치';
  const dominant = role === '주전' && points >= 12 && !injured;
  return { ...r, prospect: next, reports: [...r.reports, { year, points, role, injured, dominant }] };
}

// 로터리를 열 때 지난 시즌을 한 번 결산한다. 지명 직후에는 나이와 경력이 늘어나지 않는다.
export function advanceRights(teams: Team[], year: number, world?: ProspectWorld) {
  return teams.map((t) =>
    t.draftRights?.length
      ? { ...t, draftRights: t.draftRights.map((r) => recordOverseas(r, year, t, world)) }
      : t
  );
}

export function canJoin(r: DraftRight, year: number) {
  return year > r.year && year <= r.year + 3 && r.reports.some((v) => v.year === year);
}

// 계약액은 드래프트 해 표를 쓴다. 6월에는 이월 사전 심사, 옵션 결산 후에는 새 한도와 QO를 쓴다.
function arrivalBlocked(
  team: Team,
  right: DraftRight,
  year: number,
  cba: CBAConfig,
  market: FreeAgent[],
  picks: number[]
) {
  if (team.finance?.year !== year) {
    if (!team.finance?.followingCap) return false;
    const row = nextApron(team, cba, year, null, [], [], [...picks, right.pick]);
    return !!row && !!apronProblem(row);
  }
  if (!team.hardCap) return false;
  const rules = projectedCba(cba);
  const limit = team.hardCap === '1st' ? rules.firstApron : rules.secondApron;
  const reserve = Math.max(0, 13 - team.players.filter((p) => !p.isTwoWay).length) * rules.vetMinCapHit;
  return (
    apronPay(team, payroll(team)) + outstandingQo(team, market) + rightsSalary(right, cba) + reserve > limit
  );
}

// 호출자는 소유 구단의 사본을 사용한다. 원지명 연도·선수 ID를 유지하고 계약은 입단 해에 시작한다.
export function bringOver(
  team: Team,
  id: string,
  year: number,
  cba: CBAConfig,
  market: FreeAgent[] = [],
  picks: number[] = []
) {
  const r = team.draftRights?.find((v) => v.prospect.id === id);
  if (!r || !canJoin(r, year) || team.players.filter((v) => !v.isTwoWay).length >= 15) return;
  if (arrivalBlocked(team, r, year, cba, market, picks)) return;
  const salary = rightsSalary(r, cba);
  const rookie = prospectToPlayer(
    r.prospect,
    team.abbr,
    r.pick,
    r.year,
    salary,
    r.pick <= 30 ? 'rookie_scale_1r' : 'second_round_std'
  );
  if (team.players.some((p) => p.id === rookie.id)) return;
  const years = r.pick <= 30 ? 4 : 3;
  rookie.contractEndYear = year + years;
  rookie.contract =
    years +
    'yr/' +
    (r.pick <= 30 ? 'RS' : '2R-Exc') +
    ' (' +
    year +
    '-' +
    String(year + years).slice(2) +
    ') TO';
  rookie.rookieMeta!.entryYear = year;
  rookie.rookieMeta!.evaluation = r.projection;
  rookie.rookieMeta!.arrival = '해외에서 ' + (year - r.year) + '시즌을 보낸 뒤 합류했습니다.';
  rookie.contractHistory = [
    {
      type: 'draft',
      date: r.year + '-06-25',
      season: r.year + '-' + String(r.year + 1).slice(-2),
      teamAbbr: team.abbr,
      summary: '해외 잔류 · 지명권 보유',
      annualSalary: 0,
    },
    {
      type: 'draft',
      date: year + '-06-25',
      season: year + '-' + String(year + 1).slice(-2),
      teamAbbr: team.abbr,
      summary: '해외 지명권 행사 · ' + rookie.contract,
      annualSalary: salary,
    },
  ];
  team.draftRights = team.draftRights!.filter((v) => v !== r);
  team.players = [...team.players, rookie];
  team.payroll = team.players.filter((v) => !v.isTwoWay).reduce((sum, v) => sum + v.salary, team.deadCap);
  team.teamOvr = computeTeamOvr(team.players);
  return rookie;
}

// 대학·해외 보드와 같은 생산성 지표를 사용한다. 최근 시즌은 이전 시즌의 두 배로 반영한다.
// 중계 기록이 없는 구판은 저장되어 있던 역할 평가만 따른다.
function productive(r: DraftRight, year: number, depth: number) {
  const last = r.reports.find((v) => v.year === year);
  if (!last || last.role === '벤치') return false;
  if (last.gp === undefined || last.totalReb === undefined || last.totalAst === undefined) return true;
  if (last.gp < 12) return false;
  let impact = 0,
    games = 0;
  for (const row of r.reports) {
    if (row.year > year || !row.gp || row.totalReb == null || row.totalAst == null) continue;
    const weight = row.year === year ? 2 : 1;
    impact += (row.points * row.gp + 0.65 * row.totalReb + 1.15 * row.totalAst) * weight;
    games += row.gp * weight;
  }
  return impact / games >= (depth < 2 ? 12 : depth === 2 ? 14 : 16);
}

// 구단의 주 포지션별 잔여 수요, 원지명 순번과 공개 기록만 사용한다.
export function recommendedArrivals(t: Team, year: number) {
  const slots = t.players.filter((p) => !p.isTwoWay).map((p) => p.pos);
  const order: string[] = [];
  const ranked = [...(t.draftRights ?? [])].sort(
    (a, b) =>
      Number(debutRequested(b)) - Number(debutRequested(a)) ||
      Number(!!b.reports.at(-1)?.dominant) - Number(!!a.reports.at(-1)?.dominant) ||
      a.pick - b.pick
  );
  for (const r of ranked) {
    if (slots.length >= 15) break;
    const last = r.reports.find((v) => v.year === year);
    if (!canJoin(r, year) || !last || last.injured) continue;
    const main = r.prospect.pos.split('/')[0];
    const depth = slots.filter((pos) => pos.split('/').includes(main)).length;
    if (debutRequested(r) || last.dominant || (r.year + 3 === year && productive(r, year, depth))) {
      order.push(r.prospect.id);
      slots.push(r.prospect.pos);
    }
  }
  return order;
}

// 만료 계약과 은퇴가 반영된 다음 시즌 명단을 받는다. 기존 선수는 방출하지 않는다.
export function settleRights(
  teams: Team[],
  year: number,
  cba: CBAConfig,
  userTeamId: string | null,
  market: FreeAgent[] = []
) {
  return teams.map((original) => {
    if (!original.draftRights?.length || original.id === userTeamId) return original;
    const arrivals = recommendedArrivals(original, year);
    if (!arrivals.length) return original;
    const team = { ...original };
    for (const id of arrivals) bringOver(team, id, year, cba, market);
    return team;
  });
}

export type ArrivalReceipt = {
  id: string;
  name: string;
  status: 'signed' | 'full' | 'cap' | 'unavailable';
  salary: number;
};

// 지정한 순서대로 한 번씩만 시도한다. 최종 슬롯 판단은 즉시 계약과 같은 규칙을 따른다.
export function confirmArrivals(
  team: Team,
  year: number,
  cba: CBAConfig,
  order: string[],
  market: FreeAgent[] = []
): ArrivalReceipt[] {
  return [...new Set(order)].flatMap((id): ArrivalReceipt[] => {
    const r = team.draftRights?.find((item) => item.prospect.id === id);
    if (!r) return [];
    const signed = bringOver(team, id, year, cba, market);
    return [
      {
        id,
        name: r.prospect.name,
        status: signed
          ? 'signed'
          : canJoin(r, year) && team.players.filter((p) => !p.isTwoWay).length >= 15
            ? 'full'
            : canJoin(r, year) && arrivalBlocked(team, r, year, cba, market, [])
              ? 'cap'
              : 'unavailable',
        salary: signed?.salary ?? 0,
      },
    ];
  });
}

// 권리 만료자는 다음 클래스에 한 번만 돌아온다. 다시 지명하면 바로 입단한다.
export function releaseExpiredRights(
  teams: Team[],
  fresh: DraftProspect[],
  year: number,
  userId: string | null
) {
  const returning: DraftProspect[] = [];
  const expired: string[] = [];
  const nextTeams = teams.map((t) => {
    if (!t.draftRights?.some((r) => r.year + 3 <= year)) return t;
    for (const r of t.draftRights.filter((v) => v.year + 3 <= year)) {
      const p = r.prospect;
      if (t.id === userId) expired.push(p.name);
      const last = r.reports.at(-1);
      const rank = Math.max(
        14,
        Math.min(100, Math.round(75 + r.pick * 0.45 - (last?.points ?? 0) * 2.7 + (last?.injured ? 9 : 0)))
      );
      returning.push({
        ...p,
        // 세 번째 보유 시즌 종료 시점보다 한 해 뒤의 드래프트에서 다시 평가한다.
        age: p.age + 1,
        reentry: true,
        rank,
        summary:
          '해외 지명권 만료 후 재도전 · ' + (last ? last.role + ' 평균 ' + last.points + '점' : p.origin),
      });
    }
    return { ...t, draftRights: t.draftRights.filter((r) => r.year + 3 > year) };
  });
  const prospects = returning.length
    ? [...fresh, ...returning].sort((a, b) => a.rank - b.rank).map((p, i) => ({ ...p, rank: i + 1 }))
    : fresh;
  return { teams: nextTeams, prospects, expired };
}
