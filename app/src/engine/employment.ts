import type { GameStore } from '../store/gameStore';
import type { Team, ScoutingState } from '../types/game';
import { createInitialScoutingState } from './scoutingEngine';
import { createInitialLockerRoomState } from './narrativeEngine';
import { createInitialDevelopmentState } from './analyticsDevEngine';
import {
  createInitialFrontOfficeState,
  recordSinceAppointment,
  computeTeamStaffSynergy,
  resolveOwnerArchetype,
} from './frontOfficeEngine';
import { createInitialOnboardingInbox } from './inboxEngine';
import { addDaysIso, formatMillions } from '../utils/format';
import { GM, bond, recordBond, peopleOf, coachId } from './clubRelations';
import { attachSigners, signingTerm } from './tradeTenure';
import { visible, extend, type Card } from './wireModel';
import {
  appoint,
  release,
  available,
  activeGM,
  coachCost,
  within,
  stepStaff,
  event,
  eventName,
  eventTitle,
  rememberPerson,
  memoryStrength,
  publicFront,
  type Employment,
  type Executive,
  type Offer,
  type PeopleEvent,
} from './personnel';
export { available, activeGM, coachCost, stepStaff };
export type { Employment };
export type CareerMove =
  | { type: 'dismiss' | 'appoint' | 'accept' | 'decline' | 'talk'; id: string }
  | { type: 'offerCoach'; id: string; salary: number; years: number }
  | { type: 'apply'; team: string; salary?: number; years?: number }
  | { type: 'renew' | 'resign' | 'retire' | 'break' | 'resume' | 'cancelOffer' };
type Result = { patch?: Partial<GameStore>; error?: string; message?: string };

export function dismissalDue(j: Employment, team: Team, trust: number) {
  if (j.mode !== 'career' || j.pendingClub || activeGM(j).club !== team.id) return false;
  const { games, wins } = recordSinceAppointment(team, j.posts[team.id]?.gmStart);
  return trust <= 15 || (trust <= 28 && games >= 35 && wins < 0.35 * games);
}

export const inactive = (s: Pick<GameStore, 'jobs'>) =>
  !!s.jobs && s.jobs.mode === 'career' && !activeGM(s.jobs)?.club;
export const currentEmployer = (s: Pick<GameStore, 'jobs' | 'userTeamId'>) =>
  s.jobs ? (activeGM(s.jobs)?.club ?? null) : s.userTeamId;
export const jobSummary = (p: Executive) =>
  p.terms.reduce(
    (v, t) => ({
      wins: v.wins + t.wins,
      losses: v.losses + t.losses,
      titles: v.titles + t.titles,
      deals: v.deals + t.deals,
      picks: v.picks + t.picks,
      developed: v.developed + t.developed,
    }),
    { wins: 0, losses: 0, titles: 0, deals: 0, picks: 0, developed: 0 }
  );
const offerKey = (j: Employment, club: string) => club + '/offer/' + ++j.serial;
const calendar = (date: string) => addDaysIso(date, 7);
const note = (j: Employment, id: string, date: string, line: string) => {
  j.messages = [{ person: id, date, line }, ...j.messages].slice(0, 100);
};
const clubStyle = (t: Team) =>
  ({ win_now: '우승', rebuilder: '육성', tax_saver: '재정', sustainable_contender: '균형' })[
    resolveOwnerArchetype(t)
  ];
export function openings(s: Pick<GameStore, 'jobs' | 'currentDate' | 'teams'>) {
  const { jobs: j, currentDate: date } = s;
  if (
    !j ||
    j.mode !== 'career' ||
    activeGM(j).retired ||
    j.pendingClub ||
    (j.breakUntil && j.breakUntil > date)
  )
    return [];
  const me = activeGM(j);
  return s.teams
    .flatMap((t) => {
      const post = j.posts[t.id];
      if (!post || t.id === me.club) return [];
      const last = me.terms.findLast((a) => a.club === t.id);
      if (last?.end && addDaysIso(last.end, 90) > date) return [];
      const incumbent = post.gm && j.people[post.gm];
      if (incumbent && post.trust > 60 && incumbent.years > 1) return [];
      const match = me.profile === clubStyle(t);
      const trust = memoryStrength(j, 'owner/' + t.id, date);
      const grade =
        me.reputation + (match ? 10 : 0) + trust + (incumbent ? Math.max(0, 63 - post.trust) * 0.8 : 16);
      const bar = incumbent ? (incumbent.years <= 1 ? 56 : 61) : 42;
      const salary =
        Math.round((1.7 + me.reputation * 0.023 + Number(match) * 0.25 + trust * 0.01) * 20) * 50000;
      const reason =
        (!incumbent
          ? '단장 공석'
          : incumbent.years <= 1
            ? '현 단장 계약 마지막 해'
            : '구단주가 운영 방향을 재검토 중') +
        ' · ' +
        clubStyle(t) +
        ' 중시';
      return [
        {
          team: t.id,
          reason,
          match,
          score: grade - bar,
          salary,
          years: grade >= 74 ? 4 : 3,
          open: !incumbent,
          previous: last,
        },
      ];
    })
    .sort((a, b) => b.score - a.score || a.team.localeCompare(b.team));
}
function request(
  j: Employment,
  t: Team,
  p: Executive,
  date: string,
  price: number,
  years: number,
  reason: string
): Offer {
  return {
    id: offerKey(j, t.id),
    team: t.id,
    person: p.id,
    incumbent: j.posts[t.id][p.role],
    salary: price,
    years,
    date,
    until: calendar(date),
    reason,
  };
}
export function coachSpend(t: Team, salary: number) {
  const syn = computeTeamStaffSynergy(t);
  return syn.assistantPayroll + (t.staffGuarantee ?? 0) + coachCost(t).annual + salary;
}
function canAppoint(
  j: Employment,
  t: Team,
  p: Executive | undefined,
  date: string,
  salary: number,
  years: number,
  budget: number
) {
  if (!p || p.role !== 'coach' || p.club || p.retired)
    return '이미 다른 팀과 계약했거나 활동을 마친 감독입니다.';
  const last = p.terms.at(-1);
  if (last?.club === t.id && last.end && addDaysIso(last.end, 30) > date)
    return '최근 결별한 감독은 30일 뒤 다시 접촉할 수 있습니다.';
  if (
    !Number.isSafeInteger(salary) ||
    salary < 1000000 ||
    salary > 30000000 ||
    !Number.isInteger(years) ||
    years < 1 ||
    years > 5
  )
    return '연봉과 계약 기간을 확인하세요.';
  if (coachSpend(t, salary) > budget) return '잔여 계약 보장을 포함하면 스태프 예산이 부족합니다.';
  if (j.posts[t.id]?.gm !== j.user) return '구단 인사 권한이 없습니다.';
  return '';
}
function switchGM(j: Employment, teams: Team[], offer: Offer, date: string) {
  const me = activeGM(j),
    next = teams.find((v) => v.id === offer.team)!;
  const prev = teams.find((v) => v.id === me.club);
  if (prev) release(j, prev, 'gm', date, '사임', next.id + '의 영입 제안 수락');
  const post = j.posts[next.id];
  if (post.gm) release(j, next, 'gm', date, '해임', '구단주가 후임 단장 선임');
  appoint(j, me, next, date, offer.salary, offer.years, offer.reason);
  post.trust = within(post.trust + memoryStrength(j, 'owner/' + next.id, date) / 2);
  if (post.coach) rememberPerson(j, post.coach, date, next.id + '에서 단장으로 만남', 3);
  rememberPerson(j, 'owner/' + next.id, date, next.id + ' 부임 · ' + offer.reason, 4);
  j.fans = within(39 + me.reputation * 0.33);
  j.offers = [];
  delete j.pendingClub;
  delete j.breakUntil;
  delete j.coachOffer;
}
export function jobAction(s: GameStore, action: CareerMove): Result {
  if (!s.jobs || !s.userTeamId) return { error: '진행 중인 커리어가 없습니다.' };
  if (s.liveMatch) return { error: '경기를 마친 뒤 인사를 확정하세요.' };
  const j = structuredClone(s.jobs),
    teams = structuredClone(s.teams),
    me = activeGM(j),
    date = s.currentDate;
  const t = teams.find((v) => v.id === me.club),
    fo = s.frontOffice;
  const personal = j.mode === 'career';
  if (me.retired) return { error: '이미 은퇴한 단장입니다.' };
  const done = (message: string): Result => {
    const current = teams.find((v) => v.id === me.club);
    const patch: Partial<GameStore> = { teams, jobs: j };
    if (current && current === t && fo) patch.frontOffice = publicFront(j, current, fo);
    return { patch, message };
  };
  if (
    action.type === 'dismiss' ||
    action.type === 'offerCoach' ||
    action.type === 'appoint' ||
    action.type === 'cancelOffer'
  ) {
    if (!t || !fo) return { error: '현재 인사 권한이 없습니다.' };
    const post = j.posts[t.id];
    if (action.type === 'cancelOffer') {
      delete j.coachOffer;
      return done('감독 협상을 종료했습니다.');
    }
    if (action.type === 'dismiss') {
      if (!post.coach || post.coach !== action.id || action.id !== t.coach.personId)
        return { error: '감독이 변경되었습니다.' };
      const coach = j.people[action.id];
      release(j, t, 'coach', date, '해임', '단장의 교체 결정');
      return done(coach.name + ' 해임 · ' + post.coachDue + '까지 대행 체제');
    }
    const budget = Math.min(post.budget, fo.staffBudget);
    if (action.type === 'offerCoach') {
      const p = j.people[action.id];
      const fail = canAppoint(j, t, p, date, action.salary, action.years, budget);
      if (fail) return { error: fail };
      const tie = memoryStrength(j, p.id, date);
      const premium = tie < 0 ? 1 + Math.min(0.12, -tie * 0.008) : 1 - Math.min(0.05, tie * 0.003);
      const threshold = Math.round((p.salary * (premium + (action.years < 2 ? 0.08 : 0))) / 50000) * 50000;
      const value = Math.max(action.salary, threshold);
      const reason =
        value === action.salary
          ? '제시한 조건에 동의'
          : '역제안 · ' +
            (tie < 0 ? '이전 결별에 대한 보상 요구' : action.years < 2 ? '단기 계약 할증' : '연봉 조정 요청');
      const check = canAppoint(j, t, p, date, value, action.years, budget);
      if (check) return { error: reason + ' · ' + formatMillions(value) + ' 필요 · ' + check };
      j.coachOffer = request(j, t, p, date, value, action.years, reason);
      note(
        j,
        p.id,
        date,
        '제시 ' + formatMillions(action.salary) + ' · ' + reason + ' · ' + formatMillions(value)
      );
      event(j, p, t.id, date, '제안', reason + ' · ' + action.years + '년 ' + formatMillions(value), true);
      return done(p.name + ' · ' + reason + '. 서명 전까지는 후보가 다른 제안을 수락할 수 있습니다.');
    }
    const offer = j.coachOffer;
    if (
      action.type !== 'appoint' ||
      !offer ||
      offer.id !== action.id ||
      offer.team !== t.id ||
      offer.until < date ||
      offer.incumbent !== post.coach
    )
      return { error: '만료되었거나 대상이 바뀐 제안입니다.' };
    const p = j.people[offer.person];
    const fail = canAppoint(j, t, p, date, offer.salary, offer.years, budget);
    if (fail) return { error: fail };
    if (post.coach) release(j, t, 'coach', date, '해임', '신임 감독 선임');
    appoint(j, p, t, date, offer.salary, offer.years, offer.reason);
    return done(p.name + ' 감독 선임 · ' + offer.years + '년 계약');
  }
  if (action.type === 'talk') {
    const p = j.people[action.id];
    if (!p || p.id === me.id || p.retired || !p.terms || p.id !== action.id)
      return { error: '면담 대상을 확인하세요.' };
    if (j.messages.some((m) => m.person === p.id && addDaysIso(m.date, 14) > date))
      return { error: '같은 인물과의 다음 면담은 14일 뒤 가능합니다.' };
    const tie = j.history[p.id]?.notes.find((n) => !n.line.startsWith('면담'));
    const remembered = tie ? tie.date + '의 일은 기억합니다. “' + tie.line + '” ' : '';
    const yourTeam = t && p.club === t.id;
    const direction = yourTeam
      ? '우리 성적은 ' +
        t.wins +
        '승 ' +
        t.losses +
        '패입니다. ' +
        (t.streak <= -3 ? '연패부터 끊어야 합니다.' : '현재 역할을 점검해 봅시다.')
      : p.club
        ? p.club + ' 소속이라 당장은 이적 협상보다 의견 교환이 좋겠습니다.'
        : '새 구단이라면 ' + p.specialty + '에 대한 생각을 듣고 싶습니다.';
    const line = remembered + direction;
    note(j, p.id, date, line);
    rememberPerson(
      j,
      p.id,
      date,
      '면담 · ' + (p.club ?? '재취업 준비 중'),
      tie?.weight && tie.weight < 0 ? 3 : 2
    );
    if (t && yourTeam) recordBond(t, coachId(t), GM, date, '감독과 시즌 운영 점검', 2, 1, -1);
    return done(p.name + ' 면담 기록을 남겼습니다.');
  }
  if (!personal) return { error: '고정 구단 모드에서는 단장 이직과 퇴임이 적용되지 않습니다.' };
  if (action.type === 'break' || action.type === 'resume') {
    if (t || j.pendingClub) return { error: '소속이나 예정된 계약이 있습니다.' };
    j.breakUntil = action.type === 'break' ? addDaysIso(date, 30) : undefined;
    return done(j.breakUntil ? '구직을 30일간 쉬기로 했습니다.' : '다시 구직을 시작했습니다.');
  }
  if (action.type === 'retire' || action.type === 'resign') {
    if (!t && action.type === 'resign') return { error: '소속 구단이 없습니다.' };
    if (t) release(j, t, 'gm', date, action.type === 'retire' ? '은퇴' : '사임', '본인 결정');
    else {
      me.retired = true;
      event(j, me, '', date, '은퇴', '개인 활동 종료');
    }
    j.offers = [];
    delete j.pendingClub;
    delete j.coachOffer;
    return done(
      action.type === 'retire'
        ? '단장직에서 은퇴했습니다. 리그는 계속 진행됩니다.'
        : '사임 처리 완료 · 새 일자리를 찾을 수 있습니다.'
    );
  }
  if (action.type === 'renew') {
    if (!t || !fo || me.years > 1 || fo.gmTrust < 48 || j.pendingClub)
      return { error: '계약 마지막 해에 구단주의 신뢰를 얻어야 연장할 수 있습니다.' };
    me.years += 2;
    me.salary = Math.round((me.salary * 1.08) / 50000) * 50000;
    event(j, me, t.id, date, '연장', '2년 연장 · 연 ' + formatMillions(me.salary));
    rememberPerson(j, 'owner/' + t.id, date, '계약 연장 합의', 5);
    return done('단장 계약을 2년 연장했습니다.');
  }
  if (action.type === 'apply') {
    const slot = openings(s).find((o) => o.team === action.team);
    if (!slot) return { error: '접촉을 받지 않는 구단입니다.' };
    const dest = teams.find((v) => v.id === slot.team)!;
    const salary = action.salary ?? slot.salary,
      years = action.years ?? slot.years;
    if (
      !Number.isSafeInteger(salary) ||
      salary < 1000000 ||
      salary > 20000000 ||
      !Number.isInteger(years) ||
      years < 1 ||
      years > 5
    )
      return { error: '계약 조건을 확인하세요.' };
    if (slot.score < 0) return { error: '구단주가 운영 철학과 경력을 검토하고 현 체제 유지를 택했습니다.' };
    const offer = request(
      j,
      dest,
      me,
      date,
      Math.min(Math.round(slot.salary * (slot.match ? 1.06 : 1)), salary),
      Math.min(years, slot.years),
      slot.reason
    );
    const isCounter = offer.salary !== salary || offer.years !== years;
    if (isCounter) offer.reason = '역제안 · ' + offer.reason;
    j.offers = [offer, ...j.offers.filter((d) => d.team !== dest.id && d.until >= date)];
    event(
      j,
      me,
      dest.id,
      date,
      '제안',
      offer.reason + ' · ' + offer.years + '년 ' + formatMillions(offer.salary),
      true
    );
    return done(dest.id + '의 ' + (isCounter ? '역제안' : '제안') + '이 도착했습니다.');
  }
  if (action.type === 'accept' || action.type === 'decline') {
    const d = j.offers.find((o) => o.id === action.id);
    if (
      !d ||
      d.person !== me.id ||
      d.until < date ||
      d.incumbent !== j.posts[d.team]?.gm ||
      d.team === me.club ||
      j.pendingClub ||
      (j.breakUntil && j.breakUntil > date)
    )
      return { error: '만료되었거나 채용 조건이 달라졌습니다.' };
    if (action.type === 'decline') {
      rememberPerson(j, 'owner/' + d.team, date, '단장 제안 거절', -1);
      j.offers = j.offers.filter((o) => o.id !== d.id);
      event(j, me, d.team, date, '결렬', '제안 거절', true);
      return done('제안을 거절했습니다.');
    }
    if (s.offseason) {
      j.pendingClub = d;
      j.offers = [];
      event(j, me, d.team, date, '제안', '시즌 전환과 함께 부임 예정', true);
      return done('다음 캠프 부임을 확정했습니다. 현재 드래프트와 FA는 기존 담당자가 마무리합니다.');
    }
    switchGM(j, teams, d, date);
    return done(d.team + ' 단장으로 부임했습니다.');
  }
  return { error: '지원하지 않는 인사 조작입니다.' };
}

function newScouts(s: GameStore): ScoutingState | null {
  const prev = s.scouting;
  if (!prev) return null;
  const clean = createInitialScoutingState(s.upcomingDraftClass, prev.draftYear);
  clean.archive = prev.archive?.map((a) => ({
    ...a,
    rows: a.rows.map((row) => ({ ...row, projection: undefined, boardRank: undefined, reason: undefined })),
    reviews: a.reviews?.map((r) => ({ ...r, summary: '구단 변경 전 리그 기록' })),
  }));
  clean.gamesThrough = prev.gamesThrough;
  clean.combineCompleted = prev.combineCompleted;
  clean.roundDue = prev.roundDue;
  for (const r of Object.values(prev.reports)) {
    clean.reports[r.prospectId] = {
      prospectId: r.prospectId,
      stage: 'media',
      region: r.region,
      mediaTier: r.mediaTier,
      mediaBlurb: r.mediaBlurb,
      marketRank: r.marketRank,
      history: r.history,
      games: r.games,
      setbacks: r.setbacks,
      combine: r.combine,
      workoutStatus: 'none',
    };
  }
  if (prev.world)
    clean.world = {
      ...prev.world,
      watch: [],
      history: Object.fromEntries(
        Object.entries(prev.world.history).map(([id, b]) => [
          id,
          {
            ...b,
            years: b.years.map((y) => ({
              ...y,
              visits: undefined,
              workout: undefined,
              interview: undefined,
            })),
          },
        ])
      ),
    };
  return clean;
}
function switchOffice(prev: GameStore, s: GameStore, j: Employment): Partial<GameStore> {
  const old = currentEmployer(prev),
    next = activeGM(j).club;
  const former = s.teams.find((v) => v.id === old),
    t = s.teams.find((v) => v.id === next);
  if (former) {
    for (const person of peopleOf(former, prev.frontOffice, prev.scouting)) {
      const tie = bond(former, person.id);
      if (!tie.kept && !tie.broken && Math.abs(tie.trust - 55) < 12) continue;
      const key = person.role === 'coach' ? (former.coach.personId ?? person.id) : person.id;
      rememberPerson(
        j,
        key,
        s.currentDate,
        former.id +
          ' 재임 중 ' +
          person.name +
          '와 약속 이행 ' +
          tie.kept +
          '건, 불이행 ' +
          tie.broken +
          '건',
        within((tie.trust - 55) / 3, -13, 13)
      );
    }
    delete former.people;
    delete former.tradeTalks;
  }
  const scouting = newScouts(s);
  const date = s.currentDate;
  if (t) {
    delete t.people;
    delete t.tradeTalks;
    for (const person of peopleOf(t, null, scouting)) {
      const key = person.role === 'coach' ? (t.coach.personId ?? person.id) : person.id;
      const previous = j.history[key]?.notes.find((n) => n.date < date);
      if (previous)
        recordBond(t, person.id, GM, date, '재회 · ' + previous.line, memoryStrength(j, key, date), 2, 0);
    }
  }
  const base = t ? createInitialFrontOfficeState(t, s.teams, s.cba, date) : null;
  const frontOffice =
    base && t
      ? publicFront(j, t, {
          ...base,
          gmTrust: j.posts[t.id].trust,
          gmCareerSeasons: activeGM(j).terms.length,
        })
      : null;
  const inbox = t ? createInitialOnboardingInbox(t, s.cba, date, s.season) : [];
  const lockerRoom = t ? createInitialLockerRoomState(t, s.season, date) : null;
  if (lockerRoom) lockerRoom.gmReputation.overall = activeGM(j).reputation;
  const development = t ? createInitialDevelopmentState(t, s.teams, s.schedule, date) : null;
  return {
    userTeamId: next ?? s.userTeamId,
    frontOffice,
    development,
    lockerRoom,
    scouting,
    lastSummer: null,
    activeTab: 'office',
    inbox,
    logs: [],
    selectedMessageId: null,
    selectedNews: null,
    activeEvent: null,
    activeBoxScore: null,
    userTradeBlockIds: [],
    counterOfferDraft: null,
    selectedPlayerId: null,
    profilePlayerId: null,
    prepReviewed: false,
  };
}
// 리그 전체가 성장해도 모든 단장이 해마다 같은 평판을 얻지 않도록 시즌별로 비교한다.
export function youthTarget(total: number, clubs: number) {
  return Math.floor(total / Math.max(1, clubs)) + 1;
}

function updateStats(prev: GameStore, s: GameStore, j: Employment) {
  const post = activeGM(j).club;
  const draft = s.offseason;
  if (draft && prev.offseason !== draft) {
    const before = new Set(prev.offseason?.selections.map((r) => r.prospect.id));
    for (const r of draft.selections)
      if (!before.has(r.prospect.id)) {
        const gm = j.posts[r.teamId]?.gm;
        if (gm) j.people[gm].terms.at(-1)!.picks++;
      }
  }
  if (prev.seasonHistory.length < s.seasonHistory.length) {
    const record = s.seasonHistory[0],
      title = record?.championId;
    if (title && record.season !== j.lastTitle) {
      j.lastTitle = record.season;
      for (const who of [j.posts[title]?.coach, j.posts[title]?.gm])
        if (who) {
          const p = j.people[who],
            term = p.terms.at(-1)!;
          term.titles++;
          p.reputation = within(p.reputation + 6);
        }
      if (title === post) j.fans = within(j.fans + 12);
    }
  }
  if (!prev.playoffs && s.playoffs) {
    for (const t of s.teams) {
      const seat = j.posts[t.id];
      const pct = t.wins / Math.max(1, t.wins + t.losses);
      for (const id of [seat.gm, seat.coach])
        if (id) {
          const p = j.people[id];
          p.reputation = within(p.reputation + (pct - 0.5) * 16, 20, 98);
        }
      if (t.id === post) j.fans = within(j.fans + (pct - 0.5) * 42);
    }
  }
  const record = s.seasonHistory[0];
  if (record?.growth && !prev.seasonHistory.find((h) => h.season === record.season)?.growth) {
    const counts = new Map<string, number>();
    for (const v of record.growth) {
      const person = v.gm && j.people[v.gm];
      if (!person || person.role !== 'gm') continue;
      const term = person.terms.at(-1);
      if (!term || term.club !== v.club) continue;
      term.developed++;
      counts.set(person.id, (counts.get(person.id) ?? 0) + 1);
    }
    const target = youthTarget(record.growth.length, s.teams.length);
    for (const [id, n] of counts) {
      if (n < target) continue;
      const gm = j.people[id];
      gm.reputation = within(gm.reputation + Math.min(2, 1 + n - target));
    }
  }
}
function peopleCard(j: Employment, v: PeopleEvent, team: string | null): Card {
  return {
    id: v.id,
    date: v.date,
    kind: v.private ? 'internal' : 'official',
    topic: 'staff',
    source: v.private ? '단장 비서실' : '인사 공시',
    teams: v.club ? [v.club] : [],
    subject: v.person,
    person: eventName(j, v),
    scope: v.private ? (team ?? 'personal') : undefined,
    headline: eventTitle(j, v),
    body: v.detail,
    basis: v.private ? '개인 협상 기록' : '구단 인사 발령',
  };
}
export function employmentNews(prev: GameStore, s: GameStore) {
  const j = s.jobs,
    old = prev.jobs;
  if (!j || !old) return s.wire;
  const user = activeGM(j);
  const change = user.club !== activeGM(old).club;
  const news = j.events
    .filter((v) => !old.events.length || Number(v.id.split('/').at(-1)) > old.serial)
    .filter((v) => !v.private || (!change && user.club));
  let wire = s.wire;
  if (change || !user.club) {
    const cards = wire.cards.filter((v) => visible(v, user.club));
    const ids = new Set(cards.map((v) => v.id));
    wire = {
      ...wire,
      cards,
      read: wire.read.filter((id) => ids.has(id)),
      pinned: wire.pinned.filter((id) => ids.has(id)),
      pending: [],
      calls: [],
      handled: change ? [] : wire.handled,
    };
  }
  return extend(
    wire,
    news.map((c) => peopleCard(j, c, user.club)),
    s.currentDate
  );
}

function proposeRecruitment(s: GameStore, j: Employment) {
  const me = activeGM(j);
  const date = s.currentDate;
  j.offers = j.offers.filter((o) => o.until >= date && j.posts[o.team]?.gm === o.incumbent);
  if (j.coachOffer && j.coachOffer.until < date) delete j.coachOffer;
  if (j.mode !== 'career' || me.retired || j.pendingClub) return;
  if ((j.breakUntil && j.breakUntil > date) || j.offers.length || (me.club && me.reputation < 74)) return;
  if (j.events.some((e) => e.person === j.user && e.kind === '제안' && addDaysIso(e.date, 45) > date)) return;
  const best = openings({ ...s, jobs: j }).find((c) => c.score >= 0);
  if (!best) return;
  const target = s.teams.find((t) => t.id === best.team)!;
  const d = request(j, target, me, date, best.salary, best.years, best.reason);
  j.offers.push(d);
  event(
    j,
    me,
    d.team,
    date,
    '제안',
    d.team + ' 단장 영입 제안 · ' + d.years + '년 연 ' + formatMillions(d.salary),
    true
  );
}
// 같은 사건을 달력 이동, 화면 전환 등에서 두 번 반영하지 않는다.
function coachSignals(prev: GameStore, s: GameStore, t: Team) {
  const old = prev.teams.find((v) => v.id === t.id);
  if (!old || !t.coach.personId || t.coach.interimUntil || old.coach.personId !== t.coach.personId) return [];
  const signals: { text: string; delta: number }[] = [];
  if (old.players !== t.players)
    for (const star of t.players) {
      if (star.ovr < 88) continue;
      const before = old.players.find((p) => p.id === star.id);
      if (
        before &&
        star.roleSatisfaction === 'trade_request' &&
        before.roleSatisfaction !== 'trade_request'
      ) {
        signals.push({ text: star.name + '의 트레이드 요청', delta: 25 });
      }
    }
  if (s.playoffs && prev.playoffs !== s.playoffs) {
    for (const a of s.playoffs.series)
      if (
        a.bestOf === 7 &&
        a.winnerId === t.id &&
        !prev.playoffs?.series.find((v) => v.id === a.id)?.winnerId
      ) {
        signals.push({ text: a.label + ' 승리', delta: -30 });
      }
  }
  if (s.leagueTrades !== prev.leagueTrades) {
    for (const d of s.leagueTrades) {
      if (!d.teams.includes(t.id) || prev.leagueTrades.some((v) => v.id === d.id)) continue;
      const date = s.deadlineMarket?.deadlineDate;
      const acquired = d.summary.find((v) => v.teamId === t.id)?.receivedPlayerIds;
      if (
        date &&
        d.date <= date &&
        d.date >= addDaysIso(date, -7) &&
        t.players.some((p) => acquired?.includes(p.id) && p.ovr >= 80)
      ) {
        signals.push({ text: '마감 직전 주전급 전력 보강', delta: -10 });
        break;
      }
    }
  }
  return signals;
}

function revokeUnsigned(prev: GameStore, s: GameStore, patch: Partial<GameStore>, j: Employment) {
  const changed = new Set(
    Object.entries(j.posts)
      .filter(([id, post]) => post.gm !== prev.jobs?.posts[id]?.gm)
      .map(([id]) => id)
  );
  if (!changed.size) return;
  const changedParties = (proposal: { teamIds: string[] }) => proposal.teamIds.some((id) => changed.has(id));
  const next = patch.teams ?? s.teams;
  if (next.some((t) => t.tradeTalks))
    patch.teams = next.map((t) => {
      if (!t.tradeTalks) return t;
      const active = Object.entries(t.tradeTalks).filter(([, talk]) => !changedParties(talk.offer));
      return { ...t, tradeTalks: Object.fromEntries(active) };
    });
  patch.inbox = (patch.inbox ?? s.inbox).map((m) => {
    const offer = m.tradeOffer;
    if (offer?.status !== 'pending' || !changedParties(offer.proposal)) return m;
    return {
      ...m,
      tradeOffer: { ...offer, status: 'expired' },
      requiresAction: false,
      body: m.body + '\n\n담당 단장 변경으로 미서명 제안이 종료되었습니다.',
    };
  });
  if (s.counterOfferDraft && changedParties(s.counterOfferDraft.proposal)) patch.counterOfferDraft = null;
}

export function updateEmployment(prev: GameStore, s: GameStore): Partial<GameStore> {
  if (!prev.jobs || !s.jobs || !s.userTeamId) return {};
  const changed = s.currentDate !== prev.currentDate;
  const action = s.jobs !== prev.jobs;
  const roleChanged = currentEmployer(prev) !== currentEmployer(s);
  const important =
    changed ||
    action ||
    s.frontOffice !== prev.frontOffice ||
    s.offseason !== prev.offseason ||
    s.leagueTrades !== prev.leagueTrades ||
    s.seasonHistory !== prev.seasonHistory;
  const subject = s.teams.find((v) => v.id === currentEmployer(s));
  const signals = subject ? coachSignals(prev, s, subject) : [];
  if (!important && !signals.length && (!subject || subject.coach.hotSeat < 100)) return {};
  const j = action ? s.jobs : structuredClone(s.jobs);
  const me = activeGM(j);
  let teams = s.teams;
  let fo = s.frontOffice;
  let independent = action && teams !== prev.teams;
  const clone = () => {
    if (!independent) {
      teams = structuredClone(teams);
      independent = true;
    }
  };
  if (changed && j.through < s.currentDate) {
    clone();
    stepStaff(j, teams, s.currentDate);
  }
  if (changed && s.currentDate.endsWith('-10-01') && j.pendingClub) {
    const commit = j.pendingClub;
    clone();
    switchGM(j, teams, commit, s.currentDate);
  }
  if (signals.length) clone();
  const t = teams.find((v) => v.id === subject?.id);
  if (t && fo && me.club === t.id && !roleChanged) {
    if (t.coach.personId === subject?.coach.personId && t.coach.personId && j.people[t.coach.personId]) {
      for (const signal of signals) {
        t.coach.hotSeat = within(t.coach.hotSeat + signal.delta);
        event(j, j.people[t.coach.personId], t.id, s.currentDate, '입지 변화', signal.text, true);
      }
    }
    const seat = j.posts[t.id];
    // 기존 캠프 생성기의 임금 기반 예산 증액이 해임 비용을 자동으로 상쇄하지 않게 한다.
    seat.trust = fo.gmTrust;
    if (s.currentDate === prev.currentDate && fo.staffBudget !== prev.frontOffice?.staffBudget)
      seat.budget = fo.staffBudget;
    if (!t.coach.interimUntil && t.coach.hotSeat >= 100) {
      clone();
      release(j, teams.find((v) => v.id === t.id)!, 'coach', s.currentDate, '해임', '위기 지수 100 도달');
    }
    if (!s.liveMatch && !s.offseason && dismissalDue(j, t, fo.gmTrust)) {
      clone();
      release(
        j,
        teams.find((v) => v.id === t.id)!,
        'gm',
        s.currentDate,
        '해임',
        '구단주 신임 상실 · 성과와 운영 평가'
      );
    } else fo = publicFront(j, teams.find((v) => v.id === t.id)!, fo);
  }
  // 거래일 인사 기록으로 담당자를 찾는다. 수동 거래는 서명 직전의 구단별 재직자가 맡는다.
  let signed;
  if (s.leagueTrades !== prev.leagueTrades) {
    const seen = new Set(prev.leagueTrades.map((t) => t.id));
    signed = s.leagueTrades.map((t) => {
      if (seen.has(t.id)) return t;
      seen.add(t.id);
      const trade = attachSigners(prev.jobs!, t);
      const user = trade.teams.find((team) => trade.gmAtTrade?.[team] === j.user);
      for (const id of new Set(trade.teams)) {
        const gm = trade.gmAtTrade?.[id];
        const term = signingTerm(j, trade, id);
        if (!gm || !term) continue;
        term.deals++;
        if (user && id !== user) rememberPerson(j, gm, trade.date, user + '와 ' + id + ' 거래 성사', 5);
      }
      return trade;
    });
  }
  updateStats(prev, { ...s, teams }, j);
  if (changed) proposeRecruitment({ ...s, teams }, j);
  const patch: Partial<GameStore> = { teams, jobs: j, frontOffice: fo };
  if (signed) patch.leagueTrades = signed;
  if (currentEmployer(prev) !== me.club) {
    clone();
    Object.assign(patch, { teams }, switchOffice(prev, { ...s, teams }, j));
    if (!me.club && me.terms.at(-1)?.reason?.includes('해임')) {
      patch.toast = {
        tone: 'error',
        message: `${s.currentDate} · ${currentEmployer(prev)} 단장직에서 해임됐습니다. 내 경력에서 사유를 확인하고 새 일자리를 알아보세요.`,
      };
    }
  } else if (!me.club) {
    Object.assign(patch, {
      frontOffice: null,
      development: null,
      lockerRoom: null,
      activeEvent: null,
      activeTab: 'office',
      inbox: [],
      logs: [],
      lastSummer: null,
      selectedMessageId: null,
      userTradeBlockIds: [],
    });
  }
  if (me.club && (changed || action || s.leagueTrades !== prev.leagueTrades)) {
    const current = teams.find((t) => t.id === me.club)!;
    const contacts = Object.keys(j.history).filter((id) => j.people[id]?.role === 'gm');
    if (contacts.length || current.gm.personalTrust) {
      const personalTrust = Object.fromEntries(
        contacts.map((id) => [id, memoryStrength(j, id, s.currentDate)])
      );
      patch.teams = teams.map((t) => (t === current ? { ...t, gm: { ...t.gm, personalTrust } } : t));
    }
  }
  revokeUnsigned(prev, s, patch, j);
  const newEvents = j.events.filter(
    (e) =>
      Number(e.id.split('/').at(-1)) > prev.jobs!.serial &&
      (e.club === me.club || (e.private && e.person === me.id))
  );
  if (newEvents.length && me.club) {
    const items = newEvents.map((e) => ({
      id: 'mail-' + e.id,
      date: e.date,
      category: 'owner' as const,
      senderName: '인사 담당',
      senderRole: '프런트 오피스',
      subject: peopleCard(j, e, me.club).headline,
      body: e.detail,
      read: false,
      requiresAction: false,
      quickLinkTab: 'office',
      quickLinkLabel: '인사 기록',
    }));
    patch.inbox = [...items, ...(patch.inbox ?? s.inbox)].slice(0, 80);
  }
  return patch;
}
