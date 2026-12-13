import { recall } from './affiliateRecord';
import {apronPay,bookRelease,convertMle,salarySchedule} from './financeBook';
import type { CBAConfig, DraftProspect, FreeAgent, Player, ScoutingState, Team } from '../types/game';
import { assignPlayerToGLeague, recallPlayerFromGLeague } from './analyticsDevEngine';
import { releasedPlayer } from './draftNight';
import { createEmptyExceptionUsage, outstandingQo, validateFaContractOffer } from './freeAgencyEngine';
import { computeTeamOvr } from '../utils/format';
import { contractNames, freeRookie, roleMinutes, summerStats, vacancies } from './summer';
import type { SummerContract, SummerLeagueState, SummerMember } from './summer';
import {targetSize} from './twoWaySeason';
import { roll } from './playerGrowth';

export const CAMP_BONUS = 75000;
export const slots = (team: Team) => ({
  standard: team.players.filter((v) => !v.isTwoWay).length,
  twoWay: team.players.filter((v) => v.isTwoWay).length,
  camp: team.campCount ?? 0,
  total: team.players.length + (team.campCount ?? 0),
});

function refresh(team: Team) {
  team.payroll = team.players.reduce((n, p) => n + (p.isTwoWay ? 0 : p.salary), team.deadCap);
  team.teamOvr = computeTeamOvr(team.players);
  team.starterIds = team.starterIds?.filter((id) =>
    team.players.some((p) => p.id === id && !p.gLeagueAssigned)
  );
}

export function marketPlayer(
  p: Player,
  team: Team,
  year: number,
  cba: CBAConfig,
  s: SummerLeagueState
): FreeAgent {
  const interest = s.interest[p.id] ?? [];
  return {
    ...releasedPlayer(p, team, year, cba),
    id: 'fa-' + year + '-' + p.id,
    injury: p.injury,
    summerInterest: interest,
    summerFocus: p.summerFocus,
    prevTeamId: undefined,
    birdRights: 'none',
    capHold: 0,
    isRfa: false,
    note: '미지명 FA · ' + (interest.length ? '서머리그 관심 ' + interest.join(' · ') : '공개 협상'),
  };
}

export function dealBlock(s: SummerLeagueState, t: Team, p: Player, kind: SummerContract, cba: CBAConfig, fa: FreeAgent[] = []) {
  const size = slots(t);
  const held = t.players.find((v) => v.id === p.id);
  const camp = s.camp[t.id]?.some((v) => v.id === p.id);
  if (held && (!held.isTwoWay || kind !== 'standard')) return '이미 계약한 선수입니다.';
  if (!held && !camp && size.total >= 21) return '오프시즌 정원 21명이 찼습니다.';
  if (kind === 'camp') return size.camp >= 6 ? '캠프 계약은 최대 6명까지입니다.' : undefined;
  const trial = {
    ...t,
    campCount: size.camp - (camp ? 1 : 0),
    players: t.players.filter((v) => v.id !== p.id),
  };
  const check = validateFaContractOffer({
    team: trial,
    fa: marketPlayer(p, t, s.year, cba, s),
    years: kind === 'twoWay' ? 2 : 1,
    firstYearSalary: kind === 'twoWay' ? cba.twoWaySalary : cba.vetMinCapHit,
    option: 'none',
    hasNtc: false,
    exceptionUsed: kind === 'twoWay' ? 'two_way' : 'vet_min',
    freeAgents: fa,
    cba,
    usage: t.finance?.usage ?? createEmptyExceptionUsage(),
  });
  return check.reasons[0];
}
function sign(s: SummerLeagueState, t: Team, p: Player, kind: SummerContract, cba: CBAConfig, fa: FreeAgent[] = [], date = s.year+'-06-30') {
  const block = dealBlock(s, t, p, kind, cba, fa);
  if (block) throw new Error(block);
  const tw = kind === 'twoWay',
    years = tw ? 2 : 1,
    salary = tw ? cba.twoWaySalary : cba.vetMinCapHit;
  const contract =
    kind === 'camp'
      ? '1년 Exhibit 10 · 비보장'
      : years + 'yr/' + (tw ? 'TW' : 'MIN') + ' (' + s.year + '-' + String(s.year + years).slice(-2) + ')';
  if (kind === 'standard' && p.isTwoWay) recall(t, p, date, '정규 전환');
  const pl: Player = {
    ...p,
    salary,
    contract,
    contractEndYear: s.year + years,
    salarySchedule:salarySchedule(s.year,years,salary,.05),
    isTwoWay: tw,
    twoWayGames: tw ? 0 : undefined,
    isExpiring: years === 1,
    contractHistory: [
      ...(p.contractHistory ?? []),
      {
        season: s.year + '-' + String(s.year + 1).slice(-2),
        date,
        teamAbbr: t.abbr,
        type: 'fa_signing',
        summary: '서머리그 · ' + contractNames[kind] + ' · ' + contract,
        annualSalary: salary,
      },
    ],
  };
  t.players = t.players.filter((v) => v.id !== p.id);
  s.camp[t.id] = (s.camp[t.id] ?? []).filter((v) => v.id !== p.id);
  if (kind === 'camp') s.camp[t.id].push(pl);
  else t.players.push(pl);
  t.campCount = s.camp[t.id].length;
  s.resolved[p.id] = kind;
  s.responses[p.id] = contractNames[kind] + ' 합의';
  refresh(t);
  if (kind === 'standard') convertMle(t, cba, apronPay(t) + outstandingQo(t, fa));
}

function desire(s: SummerLeagueState, m: SummerMember) {
  const id = m.player.id;
  const stats = summerStats(s, id),
    interested = s.interest[id]?.length ?? 0;
  const broken = m.promised && stats.gp > 2 && stats.min < roleMinutes[m.promised] * 0.55;
  return interested >= 5 || (stats.gp >= 2 && stats.pts >= 20)
    ? 'standard'
    : interested >= 3 || broken
      ? 'twoWay'
      : 'camp';
}

export function putOffer(
  s: SummerLeagueState,
  t: Team,
  id: string,
  kind: SummerContract | 'pass',
  cba: CBAConfig
) {
  const entry = s.squads[t.id]?.find((v) => v.player.id === id && v.origin === 'invite');
  if (!entry || s.phase !== 'priority' || s.resolved[id]) return;
  if (kind === 'pass') {
    delete s.offers[id];
    s.resolved[id] = 'pass';
    s.responses[id] = '우선권 포기';
    return;
  }
  const block = dealBlock(s, t, entry.player, kind, cba);
  if (block) throw new Error(block);
  s.offers[id] = kind;
  s.responses[id] = contractNames[kind] + ' 제안 · 회신 대기';
}

export function nextNegotiation(
  s: SummerLeagueState,
  teams: Team[],
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  pool: DraftProspect[],
  scouting: ScoutingState | null,
  delegate = false
) {
  if (s.phase !== 'priority') return;
  s.hours += 12;
  const values = { camp: 0, twoWay: 1, standard: 2 };
  for (const t of teams) {
    const ai = t.id !== s.user || delegate;
    for (const m of s.squads[t.id]) {
      const p = m.player,
        id = p.id;
      if (m.origin !== 'invite' || s.resolved[id]) continue;
      const ask = desire(s, m);
      if (ai && !s.offers[id]) {
        const need = vacancies(t, p);
        const rating = summerStats(s, id);
        const score = rating.score + need + roll(s.seed + 'gm' + t.id + id) * 3;
        const returning=freeAgents.filter(f=>f.prevTeamId===t.id&&f.ovr>=80&&!f.renounced).length;
        // 캡을 쓸 수 있는 팀과 주축 재계약을 앞둔 팀은 7월 전 정규 명단을 다 채우지 않는다.
        const keep=Math.min(3,Math.max(returning,Math.ceil((cba.salaryFloor-t.payroll)/(.16*cba.salaryCap))));
        const kinds: SummerContract[] =
          score > 20 && (p.ovr>=68||rating.score>=19) && slots(t).standard < targetSize(t,cba,s.year)-keep
            ? ['standard', 'twoWay', 'camp']
            : score >= 10
              ? ['twoWay', 'camp']
              : score >= 5
                ? ['camp']
                : [];
        const preferred = kinds.find((k) => values[k] >= values[ask] && !dealBlock(s, t, p, k, cba));
        if (preferred) s.offers[id] = preferred;
      }
      const offer = s.offers[id];
      if (!offer) continue;
      delete s.offers[id];
      const block = dealBlock(s, t, p, offer, cba);
      if (block) s.responses[id] = block;
      else if (values[offer] < values[ask])
        s.responses[id] = '수정 요청 · ' + contractNames[ask] + ' 이상 희망';
      else sign(s, t, p, offer, cba);
    }
  }
  if (s.hours < 48) return;
  const participants = new Map(
    Object.values(s.squads)
      .flat()
      .filter((m) => m.origin === 'invite')
      .map((m) => [m.player.rookieMeta!.prospectId, m.player])
  );
  for (const p of pool) {
    const player = participants.get(p.id) ?? freeRookie(p, s.year, scouting);
    if (s.resolved[player.id] && s.resolved[player.id] !== 'pass') continue;
    if (
      freeAgents.some((v) => v.rookieMeta?.careerId === player.id) ||
      teams.some((t) => t.players.some((v) => v.id === player.id))
    )
      continue;
    freeAgents.push(marketPlayer(player, teams[0], s.year, cba, s));
    s.responses[player.id] = '공개 FA 전환';
    s.resolved[player.id] = 'pass';
  }
  s.phase = 'complete';
}

export type RosterDecision = 'assign' | 'recall' | 'release' | 'affiliate' | 'twoWay' | 'standard';
export function rosterDecision(
  s: SummerLeagueState,
  t: Team,
  id: string,
  action: RosterDecision,
  cba: CBAConfig,
  fa: FreeAgent[],
  date = s.year+'-06-30'
) {
  if (s.phase !== 'priority' && s.phase !== 'complete') return;
  const camp = s.camp[t.id]?.find((p) => p.id === id);
  const p = t.players.find((v) => v.id === id) ?? camp;
  if (!p || (!camp && !s.squads[t.id]?.some((m) => m.player.id === id))) return;
  if (action === 'assign' || action === 'recall') {
    if (camp) throw new Error('정규 또는 투웨이 전환 후 배정하세요.');
    const result = (action === 'assign' ? assignPlayerToGLeague : recallPlayerFromGLeague)(t, id, date);
    if (result.error) throw new Error(result.error);
    Object.assign(t, result.team);
    return;
  }
  if (action === 'standard' || action === 'twoWay') {
    sign(s, t, p, action, cba, s.phase === 'complete' ? fa : [], date);
    return;
  }
  if (camp) {
    s.camp[t.id] = s.camp[t.id].filter((v) => v.id !== id);
    t.campCount = s.camp[t.id].length;
    if (action === 'affiliate') {
      (s.affiliate[t.id] ??= []).push({ id: p.id, name: p.name, bonus: CAMP_BONUS });
      (t.campBonuses??=[]).push({id:p.id,name:p.name,bonus:CAMP_BONUS,year:s.year});
      s.resolved[id] = 'affiliate';
    } else s.resolved[id] = 'released';
  } else {
    if (action !== 'release') return;
    bookRelease(t,p,s.year,'서머리그 방출',false,0,date);
    t.players = t.players.filter((v) => v.id !== id);
    s.resolved[id] = 'released';
  }
  fa.push({
    ...marketPlayer(p, t, s.year, cba, s),
    affiliate:action==='affiliate'?{team:t.id,year:s.year}:undefined,
    note: action === 'affiliate' ? t.id + ' 산하 G리그 · NBA 계약 가능' : '서머리그 이후 방출',
  });
  refresh(t);
}

export function closeCamp(
  s: SummerLeagueState,
  teams: Team[],
  cba: CBAConfig,
  fa: FreeAgent[],
  manual: string | null
) {
  for (const t of teams) {
    if (t.id === manual) continue;
    for (const p of [...(s.camp[t.id] ?? [])]) {
      const score = summerStats(s, p.id).score;
      const action =
        score > 15 && (p.ovr>=68||score>=19) && slots(t).standard<targetSize(t,cba,s.year) && !dealBlock(s, t, p, 'standard', cba, fa)
          ? 'standard'
          : score > 7 && !dealBlock(s, t, p, 'twoWay', cba, fa)
            ? 'twoWay'
            : 'affiliate';
      rosterDecision(s, t, p.id, action, cba, fa, s.year+'-09-30');
    }
    for (const m of s.squads[t.id] ?? []) {
      if (m.origin === 'guest') continue;
      const pl = t.players.find((v) => v.id === m.player.id);
      if (!pl || pl.injury) continue;
      const stats = summerStats(s, pl.id);
      if (pl.isTwoWay && stats.gp >= 3 && stats.pts >= 25 && slots(t).standard<targetSize(t,cba,s.year) && !dealBlock(s, t, pl, 'standard', cba, fa))
        sign(s, t, pl, 'standard', cba, fa, s.year+'-09-30');
      else if (pl.isTwoWay && stats.score < 9 && slots(t).standard >= 10) {
        const a = assignPlayerToGLeague(t, pl.id, s.year+'-09-30');
        if (!a.error) Object.assign(t, a.team);
      }
    }
  }
}
