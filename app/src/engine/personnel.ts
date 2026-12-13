import { roll } from './playerGrowth';
import type { Team, StaffMember, FrontOfficeState, TeamGM } from '../types/game';
import { addDaysIso, formatMillions } from '../utils/format';
import { computeTeamStaffSynergy, getOwnerArchetypeMeta, resolveOwnerArchetype } from './frontOfficeEngine';
import { reconcilePacts, coachId, recordBond, GM } from './clubRelations';

export type Philosophy = '육성' | '우승' | '재정' | '균형';
export type PersonalProfile = { name: string; age: number; philosophy: Philosophy };
export type JobRole = 'gm' | 'coach';
export type Term = {
  club: string;
  start: string;
  end?: string;
  reason?: string;
  salary: number;
  years: number;
  wins: number;
  losses: number;
  titles: number;
  deals: number;
  picks: number;
  developed: number;
};
export type Executive = {
  id: string;
  name: string;
  role: JobRole;
  age: number;
  club: string | null;
  profile: string;
  specialty: string;
  rating: number;
  reputation: number;
  salary: number;
  years: number;
  terms: Term[];
  retired?: boolean;
  financeStyle?: string;
  agency?: string;
};
export type Post = {
  gm: string | null;
  coach: string | null;
  gmDue?: string;
  coachDue?: string;
  trust: number;
  seenWins: number;
  seenLosses: number;
  monthlyWins: number;
  monthlyLosses: number;
  // 시즌 중 감독과 단장이 다른 날짜에 교체될 수 있다.
  coachStart?: [number, number];
  gmStart?: [number, number];
  ownerWarning?: boolean;
  streak: number;
  lastReview?: string;
  budget: number;
};
export type PeopleEvent = {
  interimName?: string;
  id: string;
  date: string;
  kind:
    | '해임'
    | '임기 종료'
    | '선임'
    | '은퇴'
    | '연장'
    | '사임'
    | '감독 대행'
    | '면담'
    | '제안'
    | '결렬'
    | '복귀'
    | '입지 변화';
  club: string;
  person: string;
  role: JobRole;
  detail: string;
  private?: boolean;
  cost?: number;
};
export type Offer = {
  id: string;
  team: string;
  person: string;
  incumbent: string | null;
  salary: number;
  years: number;
  date: string;
  until: string;
  reason: string;
};
export type Memory = { date: string; line: string; weight: number };
export interface Employment {
  mode: 'career' | 'club';
  user: string;
  through: string;
  year: number;
  seed: string;
  serial: number;
  posts: Record<string, Post>;
  people: Record<string, Executive>;
  events: PeopleEvent[];
  debts: { person: string; club: string; date: string; total: number; annual: number; end: number }[];
  history: Record<string, { seasons: number; notes: Memory[] }>;
  messages: { date: string; person: string; line: string }[];
  coachOffer?: Offer;
  offers: Offer[];
  breakUntil?: string;
  pendingClub?: Offer;
  fans: number;
  ownerRecord: Record<string, number>;
  lastTitle?: string;
}
export const contractYear = (date: string) => Number(date.slice(0, 4)) - (date.slice(5) < '10-01' ? 1 : 0);
export const activeGM = (j: Employment) => j.people[j.user];
export const available = (j: Employment, role: JobRole) =>
  Object.values(j.people)
    .filter((p) => !p.club && !p.retired && p.role === role && p.id !== j.user)
    .sort((a, b) => b.reputation - a.reputation || b.rating - a.rating || a.id.localeCompare(b.id));
export const within = (x: number, min = 0, max = 100) => Math.round(Math.max(min, Math.min(max, x)));
const salary = (v: number) => Math.round(v / 50000) * 50000;
export function coachCost(t: Team) {
  const annual = t.coach.interimUntil ? 0 : Math.round((t.coach.salary ?? 6500000) * 0.5);
  return { annual, total: annual * Math.max(1, t.coach.yearsLeft ?? 2) };
}
export const preferences: Record<Philosophy, string> = {
  육성: 'Young Talent',
  우승: 'Win-Now Spender',
  재정: 'Tax Saver',
  균형: 'Balanced',
};
function profileOf(gm: TeamGM): Philosophy {
  if (/Tax|Cap/.test(gm.financeStyle)) return '재정';
  if (/Young|Rebuild/.test(gm.financeStyle + ' ' + gm.direction)) return '육성';
  return /Win|Contender/.test(gm.financeStyle + ' ' + gm.direction) ? '우승' : '균형';
}
function term(person: Executive, club: string, date: string): Term {
  return {
    club,
    start: date,
    salary: person.salary,
    years: person.years,
    wins: 0,
    losses: 0,
    titles: 0,
    deals: 0,
    picks: 0,
    developed: 0,
  };
}
export function rememberPerson(j: Employment, id: string, date: string, line: string, weight: number) {
  if (id === j.user) return;
  const ties = (j.history[id] ??= { seasons: 0, notes: [] });
  if (ties.notes.some((n) => n.date === date && n.line === line)) return;
  ties.notes = [{ date, line, weight }, ...ties.notes].slice(0, 20);
}
export function memoryStrength(j: Employment, id: string, date: string) {
  return within(
    (j.history[id]?.notes ?? []).reduce((v, m) => {
      const days = Math.max(0, (Date.parse(date) - Date.parse(m.date)) / 86400000);
      return v + m.weight * Math.pow(0.5, days / (Math.abs(m.weight) > 6 ? 1170 : 480));
    }, 0),
    -30,
    30
  );
}
export function eventName(j: Employment, e: PeopleEvent) {
  return e.kind === '감독 대행' ? (e.interimName ?? e.detail.split(' · ')[0]) : j.people[e.person]?.name;
}
export function eventTitle(j: Employment, e: PeopleEvent) {
  const name = eventName(j, e);
  const title = e.kind === '감독 대행' ? '· 감독 대행' : (e.role === 'gm' ? '단장' : '감독') + ' ' + e.kind;
  return [name?.startsWith(e.club + ' ') ? '' : e.club, name, title].filter(Boolean).join(' ');
}
export function event(
  j: Employment,
  p: Executive,
  club: string,
  date: string,
  kind: PeopleEvent['kind'],
  detail: string,
  privateOnly = false,
  cost = 0
) {
  const id = 'office/' + date + '/' + ++j.serial;
  j.events.unshift({
    id,
    date,
    club,
    person: p.id,
    interimName: kind === '감독 대행' ? p.name : undefined,
    role: p.role,
    kind,
    detail,
    private: privateOnly || undefined,
    cost: cost || undefined,
  });
}
function newPoolMember(j: Employment, role: JobRole) {
  const n = ++j.serial,
    id = 'pool/' + role + '/' + n;
  const random = (tag: string) => roll([j.seed, tag, id].join('/'));
  const given =
    '마일스 알렉스 브라이언 리처드 카를로 토마스 앙드레 조너선 케일럽 줄리언 샘 마이클 제이슨 데빈 카일 앤서니 헨리 루카 애런 니나 엘리 잭'.split(
      ' '
    );
  const family =
    '도슨 켈리 젠킨스 월시 존슨 카터 무어 리 브라운 헌터 웨스트 파크 디아스 크루즈 스톤 밀러 포터 베일리 본 게일 리드 에번스 베넷 라이트'.split(
      ' '
    );
  const start = Math.floor(random('name') * given.length * family.length);
  let name = '';
  const used = new Set(Object.values(j.people).map((p) => p.name));
  for (let i = 0; i <= used.size; i++) {
    const k = start + i;
    name =
      given[k % given.length] +
      ' ' +
      family[Math.floor(k / given.length) % family.length] +
      (i >= given.length * family.length ? ' Jr.' : '');
    if (!used.has(name)) break;
  }
  const profile =
    role === 'coach'
      ? ['Player Whisperer', 'Pace Pusher', 'Analytics Disciple', 'Defensive Anchor'][n % 4]
      : Object.keys(preferences)[n % 4];
  const rating = 69 + Math.floor(random('quality') * 17);
  const p: Executive = {
    id,
    name,
    age: 35 + Math.floor(random('age') * 18),
    role,
    profile,
    rating,
    reputation: rating - 11,
    club: null,
    specialty:
      role === 'coach'
        ? ['젊은 선수의 역할 확대', '얼리 오펜스', '외곽 공간 설계', '헬프 수비'][n % 4]
        : profile + ' 중심 운영',
    salary:
      role === 'coach' ? salary(1550000 + (rating - 69) * 240000) : salary(1700000 + (rating - 69) * 185000),
    years: 3,
    terms: [],
  };
  j.people[id] = p;
  return p;
}
export function asCandidate(p: Executive): StaffMember {
  const bonus = Number(Math.max(0, (p.rating - 78) * 0.084).toFixed(2));
  return {
    id: p.id,
    name: p.name,
    role: 'head_coach',
    salary: p.salary,
    yearsLeft: p.years || 3,
    rating: p.rating,
    archetype: p.profile,
    specialty: p.specialty,
    offBonus: bonus,
    defBonus: bonus,
    devBonus: p.profile === 'Player Whisperer' ? 0.5 : 0.1,
    medBonus: 0,
  };
}

function enter(j: Employment, p: Executive, t: Team, date: string) {
  const post = j.posts[t.id];
  if (p.club || p.retired || post[p.role]) throw new Error('이미 재직 중이거나 공석이 아닙니다.');
  p.club = t.id;
  post[p.role] = p.id;
  p.terms.push(term(p, t.id, date));
  if (p.role === 'coach') {
    delete post.coachDue;
    post.coachStart = [t.wins, t.losses];
    delete post.ownerWarning;
    t.coach = {
      personId: p.id,
      name: p.name,
      archetype: p.profile,
      rating: p.rating,
      hotSeat: 14,
      note: p.specialty,
      yearsLeft: p.years,
      salary: p.salary,
    };
  } else {
    delete post.gmDue;
    post.gmStart = [t.wins, t.losses];
    post.trust = within(61 + (p.reputation - 65) * 0.35, 42, 82);
    t.gm = {
      ...t.gm,
      personId: p.id,
      name: p.name,
      financeStyle: p.financeStyle ?? preferences[p.profile as Philosophy] ?? 'Balanced',
      tradeStance: p.specialty,
    };
    delete t.gm.personalTrust;
    delete t.tradeTalks;
  }
}
export function appoint(
  j: Employment,
  p: Executive,
  t: Team,
  date: string,
  price: number,
  years: number,
  reason: string
) {
  const returning = p.terms.some((v) => v.club === t.id);
  p.salary = price;
  p.years = years;
  enter(j, p, t, date);
  event(
    j,
    p,
    t.id,
    date,
    returning ? '복귀' : '선임',
    years + '년 · 연 ' + formatMillions(price) + ' · ' + reason
  );
  if (j.coachOffer?.person === p.id) delete j.coachOffer;
  if (p.role === 'gm') j.offers = j.offers.filter((v) => v.team !== t.id);
  if (t.id === activeGM(j).club && p.role === 'coach') {
    rememberPerson(j, p.id, date, t.id + ' 감독으로 ' + years + '년 계약', 5);
    recordBond(t, coachId(t), GM, date, '감독 선임 · ' + reason, 2, 3, -1);
  }
}
export function release(
  j: Employment,
  t: Team,
  role: JobRole,
  date: string,
  kind: '해임' | '임기 종료' | '사임' | '은퇴',
  reason: string
) {
  const post = j.posts[t.id],
    id = post[role];
  if (!id) return;
  const p = j.people[id],
    last = p.terms.at(-1);
  if (last) {
    last.end = date;
    last.reason = kind + ' · ' + reason;
  }
  p.club = null;
  post[role] = null;
  const year = contractYear(date);
  if (kind === '은퇴') p.retired = true;
  if (kind === '해임') {
    p.reputation = within(p.reputation - 10);
    p.salary = salary(p.salary * 0.85);
  }
  p.years = 3;
  if (role === 'gm') {
    if (id === j.user) {
      j.ownerRecord[t.id] = post.trust;
      rememberPerson(j, 'owner/' + t.id, date, kind + ' · ' + reason, kind === '해임' ? -12 : -3);
      if (post.coach) rememberPerson(j, post.coach, date, t.id + ' 단장 재임 종료', kind === '해임' ? -3 : 1);
      delete j.coachOffer;
    }
    post.gmDue = addDaysIso(date, 7);
    t.gm = {
      ...t.gm,
      name: t.id + ' 운영위원회',
      financeStyle: 'Balanced',
      personId: undefined,
      tradeStance: '단장 대행 · 기존 기조 유지',
    };
    delete t.gm.personalTrust;
    delete t.tradeTalks;
    event(j, p, t.id, date, kind, reason);
  } else {
    const cost = kind === '해임' ? coachCost(t) : { annual: 0, total: 0 };
    if (cost.total) {
      const end = year + Math.max(1, t.coach.yearsLeft ?? 1) - 1;
      j.debts.push({ person: id, club: t.id, date, ...cost, end });
      t.staffGuarantee = (t.staffGuarantee ?? 0) + cost.annual;
      t.chemistry = within((t.chemistry ?? 75) - 10);
    }
    event(
      j,
      p,
      t.id,
      date,
      kind,
      reason + (cost.total ? ' · 잔여 급여 보장 ' + formatMillions(cost.total) : ''),
      false,
      cost.total
    );
    if (t.id === activeGM(j).club)
      rememberPerson(j, id, date, t.id + ' 감독 ' + kind + ' · ' + reason, kind === '해임' ? -12 : 2);
    post.coachDue = addDaysIso(date, 7);
    const deputy = t.staff?.offense_coord ?? t.staff?.defense_coord;
    t.coach = {
      personId: deputy?.id ?? 'deputy/' + t.id,
      name: deputy?.name ?? t.id + ' 수석 코치',
      archetype: deputy?.archetype ?? 'Balanced',
      rating: deputy?.rating ?? 74,
      note: '임시 감독 · 후임 선임 대기',
      hotSeat: 0,
      salary: 0,
      yearsLeft: 0,
      interimUntil: post.coachDue,
    };
    reconcilePacts(t, date);
    if (p.terms.length && j.coachOffer?.incumbent === id) delete j.coachOffer;
    event(
      j,
      { ...p, id: t.coach.personId!, name: t.coach.name },
      t.id,
      date,
      '감독 대행',
      t.coach.name + ' · ' + post.coachDue + '까지 정식 감독 선임'
    );
  }
}

export function createEmployment(
  teams: Team[],
  teamId: string,
  fo: FrontOfficeState,
  date: string,
  seed: string,
  profile?: PersonalProfile
) {
  const j: Employment = {
    mode: profile ? 'career' : 'club',
    user: profile ? 'career-gm' : 'gm/' + teamId,
    through: date,
    year: contractYear(date),
    seed,
    serial: 0,
    posts: {},
    people: {},
    events: [],
    debts: [],
    history: {},
    messages: [],
    offers: [],
    fans: 60,
    ownerRecord: {},
  };
  for (const [index, t] of teams.entries()) {
    const identity = 'gm/' + t.id,
      coach = 'coach/' + t.id;
    const gm: Executive = {
      id: identity,
      role: 'gm',
      name: t.gm.name,
      age: 43 + Math.floor(roll('age/' + identity) * 16),
      club: t.id,
      reputation: within(62 + (t.teamOvr - 76) * 2, 52, 84),
      rating: 79,
      profile: profileOf(t.gm),
      specialty: t.gm.tradeStance,
      financeStyle: t.gm.financeStyle,
      salary: salary(2600000 + roll('salary/' + identity) * 2500000),
      years: t.id === teamId ? fo.gmContractYears : 1 + (index % 4),
      terms: [],
    };
    const hc: Executive = {
      id: coach,
      role: 'coach',
      name: t.coach.name,
      age: 40 + Math.floor(roll('age/' + coach) * 23),
      club: t.id,
      rating: t.coach.rating ?? 80,
      reputation: t.coach.rating ?? 80,
      profile: t.coach.archetype,
      specialty: t.coach.note,
      salary: t.coach.salary ?? 6500000,
      years: t.coach.yearsLeft ?? 3,
      terms: [],
    };
    t.coach = { ...t.coach, personId: coach };
    t.gm = { ...t.gm, personId: identity };
    const meta = getOwnerArchetypeMeta(resolveOwnerArchetype(t));
    j.posts[t.id] = {
      coach,
      gm: identity,
      trust: t.id === teamId ? fo.gmTrust : 52 + Math.floor(roll(seed + '/trust/' + t.id) * 26),
      seenWins: t.wins,
      seenLosses: t.losses,
      monthlyWins: t.wins,
      monthlyLosses: t.losses,
      streak: t.streak,
      budget:
        t.id === teamId
          ? fo.staffBudget
          : Math.max(meta.defaultBudget, computeTeamStaffSynergy(t).totalStaffPayroll + 4_500_000),
    };
    j.people[identity] = gm;
    j.people[coach] = hc;
    hc.terms.push(term(hc, t.id, date));
    if (t.id === teamId && profile) {
      gm.club = null;
      const personal: Executive = {
        id: j.user,
        name: profile.name.trim().slice(0, 24) || '김도현',
        age: within(Number.isFinite(profile.age) ? profile.age : 39, 25, 70),
        rating: 78,
        reputation: 62,
        profile: profile.philosophy,
        specialty: profile.philosophy + ' 중심 운영',
        role: 'gm',
        club: null,
        salary: 3150000,
        years: 3,
        terms: [],
      };
      j.people[j.user] = personal;
      j.posts[t.id].gm = null;
      enter(j, personal, t, date);
      j.posts[t.id].trust = fo.gmTrust;
      event(j, personal, t.id, date, '선임', '첫 계약 · 3년 · ' + personal.specialty);
      rememberPerson(j, coach, date, t.id + ' 감독과 첫 인사', 2);
    } else gm.terms.push(term(gm, t.id, date));
  }
  for (const c of fo.coachMarket) {
    if (Object.values(j.people).some((p) => p.name === c.name)) continue;
    j.people[c.id] = {
      id: c.id,
      role: 'coach',
      name: c.name,
      profile: c.archetype,
      rating: c.rating,
      age: 43 + Math.floor(roll('age/' + c.id) * 15),
      club: null,
      reputation: c.rating - 3,
      specialty: c.specialty,
      salary: c.salary,
      years: c.yearsLeft,
      terms: [],
    };
  }
  for (const role of ['coach', 'gm'] as const) for (let i = 0; i < 7; i++) newPoolMember(j, role);
  return j;
}
export function publicFront(j: Employment, t: Team, fo: FrontOfficeState) {
  const p = activeGM(j);
  const record = j.events
    .filter((e) => e.club === t.id && e.kind === '해임' && e.role === 'coach')
    .slice(0, 12);
  const old = fo.firedCoaches.filter(
    (r) => !record.some((e) => e.date === r.date && j.people[e.person]?.name === r.name)
  );
  const dismissals = record.map((e) => {
    const fired = j.people[e.person],
      v = fired?.terms.findLast((n) => n.end === e.date && n.club === t.id);
    return {
      name: fired?.name ?? '전 감독',
      date: e.date,
      record: (v?.wins ?? 0) + '승 ' + (v?.losses ?? 0) + '패',
      buyout: e.cost ?? 0,
    };
  });
  return {
    ...fo,
    gmContractYears: p.years,
    staffBudget: j.posts[t.id].budget,
    coachMarket: available(j, 'coach').map(asCandidate),
    firedCoaches: [...dismissals, ...old].slice(0, 12),
  };
}
function fill(j: Employment, t: Team, role: JobRole, date: string) {
  const post = j.posts[t.id];
  const max =
    role === 'gm'
      ? 9000000
      : post.budget - computeTeamStaffSynergy(t).assistantPayroll - (t.staffGuarantee ?? 0);
  const choices = available(j, role).filter((p) => p.salary <= max && p.terms.at(-1)?.club !== t.id);
  const match = (p: Executive) => {
    const prior = p.terms.some((term) => term.club === t.id);
    const fit =
      role === 'gm'
        ? p.profile === profileOf(t.gm)
        : /Rebuilder/.test(t.gm.direction)
          ? p.profile === 'Player Whisperer'
          : p.rating > 80;
    const sat = p.terms.at(-1);
    const downtime = sat?.end ? Math.max(0, (Date.parse(date) - Date.parse(sat.end)) / 86400000) : 0;
    return (
      p.rating * 0.5 +
      p.reputation * 0.5 +
      Number(fit) * 5 +
      Number(prior) * 2 -
      Math.min(3, p.salary / 3000000) +
      Math.min(4, downtime / 100) +
      roll(date + t.id + p.id) * 4
    );
  };
  const person = choices.sort((a, b) => match(b) - match(a))[0] ?? newPoolMember(j, role);
  if (person.salary > max) {
    // 지출을 감당할 수 없는 경우 구단주가 최소 계약에 한해 별도 운영비를 보충한다.
    person.salary = 1500000;
    post.budget += Math.max(0, person.salary - max);
  }
  const contested = j.coachOffer?.person === person.id;
  appoint(
    j,
    person,
    t,
    date,
    person.salary,
    person.years || 3,
    '구단 심사' + (contested ? ' · 다른 구단과 경쟁 끝에 합의' : '')
  );
}
function refresh(j: Employment, clubs: Team[], year: number, date: string) {
  j.year = year;
  const user = activeGM(j);
  for (const t of clubs) {
    const seat = j.posts[t.id];
    seat.seenWins = 0;
    seat.seenLosses = 0;
    seat.monthlyWins = 0;
    seat.monthlyLosses = 0;
    delete seat.coachStart;
    delete seat.gmStart;
    delete seat.ownerWarning;
    seat.streak = 0;
    t.staffGuarantee = j.debts
      .filter((d) => d.club === t.id && year <= d.end)
      .reduce((v, d) => v + d.annual, 0);
    if (t.id === user.club && seat.coach) {
      const tie = (j.history[seat.coach] ??= { seasons: 0, notes: [] });
      tie.seasons++;
      rememberPerson(j, seat.coach, date, t.id + '에서 한 시즌을 함께 마침', 2);
    }
  }
  for (const p of Object.values(j.people)) {
    if (p.retired) continue;
    p.age++;
    const t = clubs.find((v) => v.id === p.club);
    const senior = p.age >= 73 || (p.age >= 65 && roll(p.id + '/retire/' + year) < 0.12);
    if (!t) {
      if (senior && p.id !== j.user) {
        p.retired = true;
        event(j, p, p.terms.at(-1)?.club ?? '', date, '은퇴', '구단 업무 마무리');
      }
      continue;
    }
    const post = j.posts[t.id],
      staff = p.role === 'coach';
    p.years = Math.max(0, p.years - 1);
    if (staff) t.coach.yearsLeft = p.years;
    if (p.id === j.user) {
      if (!p.years) {
        if (j.mode === 'club') p.years = 3;
        else release(j, t, 'gm', date, '임기 종료', '새 계약 없이 시즌 종료');
      }
      continue;
    }
    if (p.role === 'gm' && j.pendingClub?.team === t.id) {
      release(j, t, p.role, date, '임기 종료', '후임 단장 인수인계');
      continue;
    }
    if (senior) {
      release(j, t, p.role, date, '은퇴', '정규 시즌을 마치고 은퇴');
      continue;
    }
    if (p.years) continue;
    const retained = staff ? t.coach.hotSeat < 55 : post.trust >= 52;
    const leaves = roll(p.id + '/vacancy/' + year) < (retained ? 0.14 : 0.76);
    if (leaves)
      release(
        j,
        t,
        p.role,
        date,
        '임기 종료',
        retained ? '새 도전을 위해 계약 종료' : '성과 평가 후 계약 미연장'
      );
    else {
      p.years = 2 + Number(retained);
      if (staff) t.coach.yearsLeft = p.years;
      event(j, p, t.id, date, '연장', p.years + '년 재계약 · 연 ' + formatMillions(p.salary));
    }
  }
  for (const role of ['gm', 'coach'] as const) {
    const size = available(j, role).length;
    for (let n = size; n < 7; n++) newPoolMember(j, role);
  }
}
function countRecords(j: Employment, t: Team) {
  const post = j.posts[t.id],
    won = Math.max(0, t.wins - post.seenWins),
    lost = Math.max(0, t.losses - post.seenLosses);
  if (!won && !lost) return;
  post.seenWins = t.wins;
  post.seenLosses = t.losses;
  for (const id of [post.coach, post.gm]) {
    if (!id) continue;
    const last = j.people[id].terms.at(-1)!;
    last.wins += won;
    last.losses += lost;
  }
  const [w, l] = post.coachStart ?? [0, 0];
  if (post.coach && t.wins + t.losses - w - l >= 5) {
    if (t.streak <= -5 && post.streak > -5) t.coach.hotSeat = within(t.coach.hotSeat + 10);
    if (t.streak >= 5 && post.streak < 5) t.coach.hotSeat = within(t.coach.hotSeat - 15);
  }
  post.streak = t.streak;
}

function assess(j: Employment, t: Team, date: string) {
  const post = j.posts[t.id],
    gp = t.wins + t.losses,
    hc = t.coach;
  if (!gp) return;
  if (date.endsWith('-01')) {
    // 월간 성적은 해당 직책을 실제로 맡은 경기만 사용한다. 같은 패배를 매주 재가산하지 않는다.
    const aim = { win_now: 0.6, sustainable_contender: 0.54, tax_saver: 0.45, rebuilder: 0.3 }[
      resolveOwnerArchetype(t)
    ];
    const period = (start: [number, number] = [0, 0]) => {
      const w = t.wins - Math.max(start[0], post.monthlyWins);
      const l = t.losses - Math.max(start[1], post.monthlyLosses);
      return { n: w + l, pct: w / Math.max(1, w + l) };
    };
    const coach = period(post.coachStart);
    if (post.coach && coach.n >= 10) {
      const [w, l] = post.coachStart ?? [0, 0];
      const tenure = gp - w - l;
      const poor = coach.pct <= 0.4;
      // 우승을 요구하는 구단의 특별 경고는 재임 중 시즌당 한 번만 보낸다.
      const warning =
        !post.ownerWarning && aim === 0.6 && poor && tenure >= 20 && (t.wins - w) / tenure < 0.45;
      if (warning) post.ownerWarning = true;
      hc.hotSeat = within(hc.hotSeat + (poor ? 15 : coach.pct >= 0.6 ? -20 : 0) + (warning ? 30 : 0));
    }
    const gm = period(post.gmStart);
    if (post.gm && post.gm !== j.user && gm.n >= 5) post.trust = within(post.trust + (gm.pct - aim) * 32);
    post.monthlyWins = t.wins;
    post.monthlyLosses = t.losses;
  }
  const weekly = new Date(date + 'T00:00:00Z').getUTCDay() === 1;
  if (weekly && gp >= 10) {
    post.lastReview = date;
    const [w, l] = post.gmStart ?? [0, 0];
    if (post.gm && post.gm !== j.user && post.trust <= 26 && gp - w - l >= 28) {
      release(j, t, 'gm', date, '해임', '구단주 신뢰 하락과 목표 미달');
    }
  }
  if (post.coach && weekly && hc.hotSeat >= 80 && roll(j.seed + date + post.coach + '/review') < 0.3)
    release(j, t, 'coach', date, '해임', '주간 인사 평가 · 위기 지수 ' + hc.hotSeat);
}
export function stepStaff(j: Employment, clubs: Team[], until: string) {
  if (j.through >= until) return;
  let date = addDaysIso(j.through, 1);
  while (date <= until) {
    const year = contractYear(date);
    if (year > j.year) refresh(j, clubs, year, date);
    const inSeason = date >= year + '-10-01' && date <= year + 1 + '-04-20';
    for (const t of clubs) {
      const post = j.posts[t.id];
      if (!post) continue;
      if (inSeason) countRecords(j, t);
      if (post.coach && t.coach.hotSeat >= 100) release(j, t, 'coach', date, '해임', '위기 지수 100 도달');
      if (post.coachDue && post.coachDue <= date) fill(j, t, 'coach', date);
      if (post.gmDue && post.gmDue <= date && j.pendingClub?.team !== t.id) fill(j, t, 'gm', date);
      if (inSeason) assess(j, t, date);
      if (post.coach && t.coach.hotSeat >= 100) release(j, t, 'coach', date, '해임', '위기 지수 100 도달');
    }
    j.through = date;
    date = addDaysIso(date, 1);
  }
}
