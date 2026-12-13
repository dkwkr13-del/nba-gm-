import type {
  DraftProspect,
  ScoutingState,
  ScoutObservation,
  ProspectScoutReport,
  Team,
} from '../types/game';
import { generateClass, clamp, rate, randomFor, updatePublicRanks } from './draftClass';
import { advanceGames, competitions, createSchools, blankStats, schedule, type Stats } from './prospectGames';
import { roll } from './playerGrowth';

export type LeagueCode = keyof typeof competitions;
export type Stage = 'future' | 'projected' | 'declared' | 'withdrawn' | 'confirmed' | 'rights' | 'local';
export const stageText: Record<Stage, string> = {
  future: '장기 관찰',
  projected: '참가 예상',
  declared: '참가 선언',
  withdrawn: '철회',
  confirmed: '참가 확정',
  rights: '해외 보유권',
  local: '리그 선수',
};
export interface School {
  id: string;
  name: string;
  league: LeagueCode;
  coach: string;
  duration: number;
  style: string;
  wins: number;
  losses: number;
  scored: number;
  allowed: number;
  roster: string[];
}
export interface Amateur {
  player: DraftProspect;
  year: number;
  club: string;
  stats: Stats;
  injuries: { date: string; returnOn: string }[];
  returnOn?: string;
  stage: Stage;
  rightsClub?: string;
  rightsYear?: number;
  loanFrom?: string;
  returned?: boolean;
  early?: boolean;
}
export interface Fixture {
  date: string;
  league: LeagueCode;
  stage: 'season' | 'semi' | 'final';
  home: string;
  away: string;
  result?: { home: number; away: number; ot: number };
  reserves?: Record<string, number[]>;
}
export type Route =
  | '진학'
  | '편입'
  | '이적'
  | '임대'
  | '임대 복귀'
  | '조기 참가'
  | '재도전'
  | '참가 선언'
  | '철회'
  | '참가 확정'
  | '보유권 만료';
export interface PathEvent {
  date: string;
  id: string;
  kind: Route;
  from: string;
  to: string;
  reason: string;
}
type Medal = { league: LeagueCode; club: string; mvp: string | null; date: string };
export interface SeasonView {
  year: number;
  age: number;
  club: string;
  stats: Stats;
  measurements: string;
  stage: Stage;
  injuries: Amateur['injuries'];
  visits?: ScoutObservation[];
  workout?: ScoutObservation;
  interview?: string;
  destination?: string;
  mvp?: boolean;
  events?: PathEvent[];
  rank?: number;
}
interface Biography {
  name: string;
  pos: string;
  years: SeasonView[];
}
export interface YearBook {
  year: number;
  from: string;
  clubs: Record<string, School>;
  champions: Medal[];
  // 날짜, 홈, 원정, 득점, 실점, 연장, 단계. 저장할 때 반복되는 필드를 줄인다.
  games: [string, string, string, number, number, number, Fixture['stage']][];
}
export interface ProspectWorld {
  year: number;
  seed: string;
  from: string;
  through: string;
  cursor: number;
  clubs: Record<string, School>;
  members: Record<string, Amateur>;
  fixtures: Fixture[];
  champions: Medal[];
  watch: string[];
  events: PathEvent[];
  history: Record<string, Biography>;
  seasons: YearBook[];
}

export function seasonView(a: Amateur, s: ScoutingState): SeasonView {
  const w = s.world!,
    rep = s.reports[a.player.id],
    id = a.player.id;
  const visits = rep?.visits?.length ? rep.visits : undefined;
  const events = w.events.filter((e) => e.id === id);
  return {
    year: w.year,
    age: a.player.age,
    club: a.club,
    stage: a.stage,
    destination: a.rightsClub ? a.rightsClub + ' · ' + a.rightsYear + '년 지명 후 해외 잔류' : undefined,
    measurements: a.player.measurements,
    stats: a.stats,
    injuries: a.injuries,
    visits,
    workout: rep?.workout?.observation,
    interview: rep?.workout?.interview,
    mvp: w.champions.some((m) => m.mvp === id) || undefined,
    events: events.length ? events : undefined,
    rank: a.stage === 'future' ? undefined : rep?.marketRank,
  };
}
function archive(previous: ScoutingState, s: ScoutingState, w: ProspectWorld) {
  const old = previous.world!;
  const drafted = s.archive?.find((a) => a.year === old.year);
  const selected = new Map(drafted?.rows.map((r) => [r.prospectId, r]));
  const unsigned = new Set(drafted?.undrafted);
  for (const a of Object.values(old.members)) {
    const { id, name, pos } = a.player,
      record = old.history[id],
      row = selected.get(id);
    const season = seasonView(a, previous);
    if (row) season.destination = row.teamId + ' · ' + row.pick + '순위 지명';
    else if (unsigned.has(id)) season.destination = '미지명 · 서머리그 및 자유계약 경로';
    w.history[id] = { name, pos, years: [...(record?.years ?? []), season] };
  }
  w.seasons = [
    {
      year: old.year,
      from: old.from,
      clubs: old.clubs,
      champions: old.champions,
      games: old.fixtures
        .filter((f) => f.result)
        .map(
          (f) =>
            [
              f.date,
              f.home,
              f.away,
              f.result!.home,
              f.result!.away,
              f.result!.ot,
              f.stage,
            ] as YearBook['games'][number]
        ),
    },
    ...old.seasons,
  ];
}

function beforeDraft(p: DraftProspect, years: number) {
  const loss = 2 * years;
  return {
    ...p,
    age: p.age - years,
    ovr: clamp(p.ovr - loss, 43),
    ratings: rate((k) => p.ratings[k] - loss),
  };
}
// 분당 성과와 기회, 공백이 현재 준비도에만 영향을 준다. 잠재력은 보존한다.
function grow(a: Amateur, w: ProspectWorld): DraftProspect {
  const p = a.player,
    b = a.stats,
    club = w.clubs[a.club];
  const minutes = b.min / Math.max(1, b.gp),
    performance = (b.pts + 0.7 * b.reb + 1.15 * b.ast) / Math.max(1, b.min);
  const reps = minutes / club.duration;
  const change = clamp(
    0.45 +
      1.8 * reps +
      Math.min(0.78, performance) +
      randomFor(p, 'growth/' + w.year) * 1.02 -
      b.missed * 0.13 -
      (p.age >= 21 ? 0.5 : 0),
    -1,
    4
  );
  const gain = Math.min(change, Math.max(0, p.potential - p.ovr));
  const taller = Number(p.age <= 18 && randomFor(p, 'height' + w.year) < 0.5);
  const mass = Math.round(randomFor(p, 'weight' + w.year) * 3) - (p.age > 20 ? 1 : 0);
  const measurements = p.measurements
    .replace(/^(\d+)cm \/ (\d+)kg/, (_, h, kg) => +h + taller + 'cm / ' + (+kg + mass) + 'kg')
    .replace(/윙스팬 (\d+)cm/, (_, span) => '윙스팬 ' + (+span + taller) + 'cm');
  return {
    ...p,
    age: p.age + 1,
    measurements,
    ovr: clamp(p.ovr + gain, 44, 86),
    ratings: rate((k) => p.ratings[k] + gain),
  };
}

function comesEarly(a: Amateur, w: ProspectWorld) {
  if (w.year < 2028 || a.year !== w.year + 2 || a.player.age < 17 || a.stats.gp < 12 || a.loanFrom)
    return false;
  const b = a.stats;
  return (
    (b.pts + 1.2 * b.ast + 0.62 * b.reb) / b.gp > 15 &&
    a.player.rank <= 45 &&
    randomFor(a.player, 'early') < 0.22
  );
}
function nextCandidate(a: Amateur, w: ProspectWorld) {
  return a.stage === 'withdrawn' || a.year === w.year + 1 || comesEarly(a, w);
}
export function nextWorldClass(s: ScoutingState | null, year: number, seed: string) {
  const w = s?.world;
  if (!w || w.year + 1 !== year) return generateClass(year, seed);
  const players = Object.values(w.members).filter((a) => nextCandidate(a, w));
  return players
    .map((a) => {
      const p = grow(a, w);
      const gameValue = (a.stats.pts + 1.15 * a.stats.ast + 0.65 * a.stats.reb) / Math.max(1, a.stats.gp);
      const rank = a.stage === 'withdrawn' ? (s?.reports[p.id]?.marketRank ?? p.rank) : p.rank;
      return { p, score: rank - 0.62 * (gameValue - 12) + (a.year > year ? 16 : 0) };
    })
    .sort((a, b) => a.score - b.score)
    .map(({ p }, i) => ({ ...p, rank: i + 1 }));
}

const domestic = (code: LeagueCode) => ['school', 'ncaa', 'academy'].includes(code);
function entryLeague(p: DraftProspect, region?: string): LeagueCode {
  const origin = p.origin.split('→').at(-1)!;
  if (/호주|NBL|뉴질랜드/i.test(origin)) return 'nbl';
  if (/아시아|일본|중국|한국/.test(origin)) return 'asia';
  if (/아프리카|남미|말리|브라질|아르헨티나/.test(origin)) return 'global';
  if (region === 'international' || /유럽|해외|Europe|Overseas/i.test(origin)) return 'europe';
  if (p.age < 18) return 'school';
  return /G League|G리그/i.test(origin) || randomFor(p, 'route') < 0.12 ? 'academy' : 'ncaa';
}
function place(
  w: ProspectWorld,
  p: DraftProspect,
  year: number,
  prior?: Amateur,
  region?: string,
  locked = false
) {
  const current = year === w.year,
    origin = prior?.club;
  const events = (kind: Route, reason: string, to: string) =>
    w.events.push({ date: w.from, id: p.id, kind, reason, from: origin ?? '', to });
  let league = origin ? w.clubs[origin].league : entryLeague(p, region),
    club = origin;
  let loanFrom: string | undefined,
    move: Route | undefined,
    reason = '';
  const choice = randomFor(p, 'transfer/' + w.year);
  if (prior?.loanFrom) {
    club = prior.loanFrom;
    league = w.clubs[club].league;
    move = '임대 복귀';
    reason = '한 시즌 임대 종료';
  } else if (prior && origin) {
    const starter = prior.stats.min / Math.max(1, prior.stats.gp) > w.clubs[origin].duration * 0.42;
    if (league === 'school' && (p.age >= 18 || current)) {
      league = choice < 0.85 ? 'ncaa' : 'academy';
      club = undefined;
      move = '진학';
      reason = '고교 과정을 마치고 상위 무대 합류';
    } else if (league === 'ncaa' && choice < (starter ? 0.11 : 0.35)) {
      club = undefined;
      move = '편입';
      reason = starter ? '전술 적합도와 대회 기회' : '더 많은 출전 시간을 위해 이동';
    } else if (!domestic(league) && choice < (starter ? 0.15 : 0.45)) {
      const loan = !current && !starter && choice < 0.24;
      if (loan) {
        loanFrom = origin;
        league = choice < 0.12 ? 'asia' : 'global';
      } else if (choice < 0.09) league = league === 'europe' ? 'nbl' : 'europe';
      club = undefined;
      move = loan ? '임대' : '이적';
      reason = loan ? '성인 무대 적응을 위한 한 시즌 임대' : '해외 구단의 새로운 역할 제안';
    } else if (league === 'academy' && choice < 0.17) {
      club = undefined;
      league = 'nbl';
      move = '이적';
      reason = '해외 프로팀의 출전 제안';
    }
  }
  if (!club) {
    const options = Object.values(w.clubs).filter((c) => c.league === league && c.id !== origin);
    const key = (t: School) => t.roster.length + roll(w.seed + '/' + t.id + '/' + p.id);
    club = options.sort((a, b) => key(a) - key(b))[0].id;
  }
  if (move) events(move, reason, club);
  const returned = prior?.stage === 'withdrawn',
    early = year > 0 && !!prior && prior.year > year;
  if (returned) events('재도전', '한 시즌 더 준비한 뒤 다시 참가', club);
  if (early) events('조기 참가', '출전 기록과 연령 요건을 충족해 예정보다 한 해 빨리 참가', club);
  if (p.reentry) events('보유권 만료', '해외 지명 보유권 종료 후 재참가', club);
  const stage: Stage = !current
    ? 'future'
    : locked || p.reentry || w.year === 2027
      ? 'confirmed'
      : 'projected';
  w.members[p.id] = {
    player: p,
    year,
    club,
    stage,
    loanFrom,
    returned,
    early,
    stats: blankStats(),
    injuries: [],
  };
  w.clubs[club].roster.push(p.id);
}

function futureReport(a: Amateur, school: School): ProspectScoutReport {
  return {
    prospectId: a.player.id,
    stage: 'media',
    region: domestic(school.league) ? 'domestic' : 'international',
    mediaTier: '장기 관찰 대상',
    mediaBlurb: school.name + '에서 뛰고 있습니다. 참가 예상 시점은 바뀔 수 있습니다.',
    workoutStatus: 'none',
  };
}
export function startWorld(
  s: ScoutingState,
  current: DraftProspect[],
  previous?: ScoutingState | null,
  from?: string,
  teams?: Pick<Team, 'id' | 'draftRights'>[]
): ScoutingState {
  if (s.world) return s;
  const year = s.draftYear,
    old = previous?.world,
    seed = old?.seed ?? current[0]?.classSeed ?? 'legacy';
  const start = from ?? year - 1 + '-10-01';
  const w: ProspectWorld = {
    seed,
    year,
    from: start,
    through: start,
    cursor: 0,
    clubs: createSchools(seed),
    members: {},
    fixtures: [],
    champions: [],
    events: [],
    watch: [...(old?.watch ?? [])],
    history: { ...old?.history },
    seasons: [],
  };
  if (old && previous) archive(previous, s, w);
  for (const p of current) place(w, p, year, old?.members[p.id], s.reports[p.id]?.region, !!from);
  for (const ahead of [1, 2]) {
    const upcoming = year + ahead;
    if (old && upcoming === old.year + 2) {
      for (const a of Object.values(old.members)) {
        if (a.year !== upcoming || w.members[a.player.id]) continue;
        place(w, grow(a, old), upcoming, a);
      }
    } else {
      for (const p of generateClass(upcoming, seed))
        if (!w.members[p.id]) place(w, beforeDraft(p, ahead), upcoming);
    }
  }
  // 권리 유효 기간에는 해외 리그의 정식 선수다. 이전 판의 중간 저장에는 지난 경기를 소급해 만들지 않는다.
  if (teams && start === year - 1 + '-10-01') {
    for (const team of teams)
      for (const r of team.draftRights ?? []) {
        const p = r.prospect,
          prior = old?.members[p.id];
        if (year <= r.year || year > r.year + 3 || w.members[p.id]) continue;
        const abroad = prior && !domestic(w.clubs[prior.club].league) ? prior : undefined;
        place(w, { ...p, age: p.age + 1 }, 0, abroad, 'international');
        const member = w.members[p.id];
        member.stage = 'rights';
        member.rightsClub = team.id;
        member.rightsYear = r.year;
      }
  }
  for (const a of Object.values(w.members)) {
    const school = w.clubs[a.club];
    if ((year > 2027 && !from && !a.player.reentry) || a.stage === 'future') {
      const region =
        school.league === 'global'
          ? Number(school.id.split('-')[1]) < 2
            ? '아프리카 리그'
            : '남미 리그'
          : competitions[school.league].name;
      a.player = { ...a.player, origin: region + ' · ' + school.name };
    }
    if (a.stage === 'rights') continue;
    const rep = (s.reports[a.player.id] ??= futureReport(a, school));
    if (!from) rep.region = domestic(school.league) ? 'domestic' : 'international';
    else if (rep.setbacks?.length) {
      a.injuries = [...rep.setbacks];
      a.returnOn = rep.setbacks.at(-1)?.returnOn;
    }
  }
  // 경기에 필요한 현지 선수. 드래프트나 유저 파견 후보에 끼워 넣지 않는다.
  let index = 0;
  let locals: DraftProspect[] = [];
  for (const c of Object.values(w.clubs)) {
    while (c.roster.length < 9) {
      if (!locals.length) locals = generateClass(year, seed + '/local/' + index).reverse();
      const source = locals.pop()!;
      const id = 'local-' + year + '-' + index++;
      const age =
        c.league === 'school' ? 16 + (index % 2) : c.league === 'ncaa' ? 18 + (index % 5) : 19 + (index % 11);
      const ovr = 51 + competitions[c.league].level * 2 + Math.round(randomFor(source, 'level') * 10);
      const player = {
        ...source,
        id,
        age,
        ovr,
        origin: c.name,
        ratings: rate((k) => source.ratings[k] + ovr - source.ovr),
      };
      w.members[id] = { player, year: 0, stage: 'local', club: c.id, stats: blankStats(), injuries: [] };
      c.roster.push(id);
    }
  }
  w.fixtures = schedule(w).filter((f) => f.date > start);
  s.world = w;
  return s;
}

function withdraw(a: Amateur, s: ScoutingState) {
  if (a.returned || a.player.age >= 22 || a.player.reentry) return false;
  const rank = s.reports[a.player.id]?.marketRank ?? a.player.rank;
  if (rank <= 30) return false;
  const uncertainty = rank <= 60 ? 0.03 : rank <= 90 ? 0.085 : 0.18;
  const reserve = a.stats.min / Math.max(1, a.stats.gp) < 12;
  return (
    randomFor(a.player, 'withdraw/' + s.draftYear) <
    uncertainty + (reserve ? 0.05 : 0) + (a.stats.missed >= 4 ? 0.1 : 0)
  );
}
export function eligibleClass(s: ScoutingState, pool: DraftProspect[]) {
  const w = s.world;
  return !w
    ? pool
    : pool.filter((p) => {
        const a = w.members[p.id];
        return !!a && a.year === w.year && a.stage !== 'withdrawn';
      });
}

export function advanceWorld(s: ScoutingState, current: DraftProspect[], through: string) {
  const w = s.world!;
  if (through <= w.through) return;
  advanceGames(s, w, through);
  updatePublicRanks(s, current, w.through, through);
  const declared = w.year + '-04-08',
    deadline = w.year + '-05-27';
  const publish = (a: Amateur, date: string, kind: Route, reason: string) =>
    w.events.push({ date, id: a.player.id, kind, from: a.club, to: a.club, reason });
  if (w.through < declared && through >= declared)
    for (const p of current) {
      const a = w.members[p.id];
      if (a?.stage !== 'projected') continue;
      a.stage = 'declared';
      publish(a, declared, '참가 선언', '평가를 받은 뒤 5월 27일까지 철회 가능');
    }
  if (w.through < deadline && through >= deadline)
    for (const p of current) {
      const a = w.members[p.id];
      if (a?.stage !== 'declared') continue;
      const rep = s.reports[p.id];
      if (withdraw(a, s)) {
        a.stage = 'withdrawn';
        publish(
          a,
          deadline,
          '철회',
          a.stats.missed >= 4
            ? '부상 회복과 실전 감각 보완'
            : '한 시즌 더 준비해 역할과 지명 가능성을 높이기로 결정'
        );
        s.bigBoardIds = s.bigBoardIds.filter((id) => id !== p.id);
        if (s.aiWorkouts) delete s.aiWorkouts[p.id];
        if (rep?.workoutStatus === 'invited' || rep?.workoutStatus === 'scheduled') {
          rep.workoutStatus = 'declined';
          rep.workoutDeclineReason = '참가 철회 · 초청 슬롯 반환';
          delete rep.booking;
          s.workoutsUsed = Math.max(0, s.workoutsUsed - 1);
        }
      } else {
        a.stage = 'confirmed';
        publish(a, deadline, '참가 확정', '철회 기한 종료');
      }
    }
  s.gamesThrough = w.through = through;
}

export function toggleWatch(s: ScoutingState, id: string): ScoutingState {
  const w = s.world;
  if (!w || (!w.members[id] && !w.history[id]) || w.members[id]?.stage === 'local' || id.startsWith('local-'))
    return s;
  const watch = w.watch.includes(id) ? w.watch.filter((v) => v !== id) : [id, ...w.watch];
  return { ...s, world: { ...w, watch } };
}
