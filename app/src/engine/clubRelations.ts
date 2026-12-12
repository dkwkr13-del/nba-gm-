import type {
  CBAConfig,
  FrontOfficeState,
  ScoutingState,
  Team,
  Player,
  PlayerBoxLine,
  TrainingFocus,
  ActivityLog,
  InboxMessage,
} from '../types/game';
import { detailFor, roll, trainDetails } from './playerGrowth';
import { getEffectiveStarterSet } from './narrativeEngine';
import { book, leagueYear } from './financeBook';
import { ownerLine } from './fiscal';
import { computeTeamOvr } from '../utils/format';

export type ClubPerson = {
  id: string;
  role: 'owner' | 'coach' | 'staff' | 'player' | 'agent';
  name: string;
  title: string;
  priority: string;
  player?: Player;
  specialty?: string;
};
type Bond = { trust: number; respect: number; tension: number; kept: number; broken: number };
export type ClubMemory = {
  date: string;
  from: string;
  to: string;
  summary: string;
  kind: 'positive' | 'warning' | 'neutral';
};
export type RoomLine = { date: string; key: string; said: string; reply: string };
export type PactKind = 'minutes' | 'mentor' | 'wins' | 'development' | 'health' | 'tax' | 'budget';
export type ClubPact = {
  id: string;
  kind: PactKind;
  year: number;
  date: string;
  person: string;
  personName: string;
  focus?: TrainingFocus;
  player?: string;
  playerName?: string;
  games: number;
  success: number;
  checks?: boolean[];
  skipped: number;
  status: 'open' | 'kept' | 'broken' | 'expired';
  closed?: string;
  reason?: string;
};
export type ClubRelations = {
  names: Record<string, string>;
  bonds: Record<string, Bond>;
  notes: ClubMemory[];
  pacts: ClubPact[];
  talks: Record<string, RoomLine[]>;
  cooldowns: Record<string, string>;
  lastGame?: string;
  ownerEffect: number;
};
export type ClubMove =
  | { action: 'ask'; who: string; text: string }
  | { action: 'listen' | 'mediate' | 'defend' | 'challenge'; who: string; other?: string }
  | { action: 'commit'; who: string; kind: PactKind; player?: string; focus?: TrainingFocus }
  | { action: 'withdraw'; who: string; id: string };
export const GM = 'gm';
export const ownerId = (t: Team) => 'owner/' + t.id;
export const coachId = (t: Team) => 'coach/' + t.coach.name;
export const playerKey = (p: Pick<Player, 'id'> | string) => 'player/' + (typeof p === 'string' ? p : p.id);
export const staffKey = (id: string) => 'staff/' + id;
export const agentKey = (name: string) => 'agent/' + name;
const agencies = [
  '한결 스포츠',
  '레이크 매니지먼트',
  '브리지 스포츠',
  '필드하우스',
  '노바 파트너스',
  '리드 스포츠',
];
export const agencyOf = (p: Pick<Player, 'name'>) =>
  agencies[Array.from(p.name).reduce((n, c) => n + c.charCodeAt(0), 0) % agencies.length];
export const blankRelations = (): ClubRelations => ({
  names: { gm: '단장' },
  bonds: {},
  notes: [],
  pacts: [],
  talks: {},
  cooldowns: {},
  ownerEffect: 0,
});
const ensure = (t: Team) => (t.people ??= blankRelations());
const clamp = (v: number, l = 0, h = 100) => Math.max(l, Math.min(h, v));
const stamp = (date: string, n: number) =>
  new Date(Date.parse(date) + 86400000 * n).toISOString().slice(0, 10);
const edge = (a: string, b: string) => a + '>' + b;
const roles = {
  offense_coord: '공격 코치',
  defense_coord: '수비 코치',
  medical_director: '의료 책임자',
  player_dev: '육성 코치',
  head_coach: '감독',
};
export const focuses: Record<TrainingFocus, string> = {
  defense: '수비',
  shooting: '슈팅',
  playmaking: '경기 조율',
  athleticism: '체력',
  iq_offense: '공격 판단',
};
export const pactText: Record<PactKind, string> = {
  minutes: '8경기 중 4경기 15분 이상 출전',
  mentor: '8경기 동안 공동 훈련 5회',
  wins: '다음 8경기에서 4승 이상',
  development: '유망주에게 8경기 중 4경기 8분 이상 부여',
  health: '8경기 중 6경기 출전 시간을 28분 이하로 관리',
  tax: '8경기 후 사치세 기준 이하로 유지',
  budget: '예산 증액 후 8경기 중 5승 이상',
};
export const pactTarget: Record<PactKind, number> = {
  minutes: 4,
  mentor: 5,
  wins: 4,
  development: 4,
  health: 6,
  tax: 1,
  budget: 5,
};
export const pactStatus = { open: '진행 중', kept: '이행', broken: '불이행', expired: '판정 보류' };
export function peopleOf(
  t: Team,
  front?: FrontOfficeState | null,
  scouting?: ScoutingState | null
): ClubPerson[] {
  const people: ClubPerson[] = [
    {
      id: ownerId(t),
      name: front?.ownerName ?? t.id + ' 구단주',
      role: 'owner',
      title: '구단주',
      priority: front?.ownerPhilosophy ?? '장기 경쟁력과 지출 관리',
    },
    {
      id: coachId(t),
      name: t.coach.name,
      role: 'coach',
      title: '감독',
      priority: t.coach.archetype + ' · ' + t.coach.note,
    },
  ];
  for (const s of Object.values(t.staff ?? {}))
    if (s)
      people.push({
        id: staffKey(s.id),
        name: s.name,
        role: 'staff',
        title: roles[s.role],
        priority: s.specialty,
        specialty: s.role,
      });
  for (const scout of scouting?.staff ?? []) {
    people.push({
      id: staffKey(scout.id),
      name: scout.name,
      role: 'staff',
      title: scout.roleTitle,
      priority:
        scout.specialty +
        ' · ' +
        (scout.assignedProspectName
          ? scout.assignedProspectName + ' 관찰 중 (' + scout.completeDate + ' 복귀)'
          : '다음 파견 대기'),
      specialty: 'scout',
    });
  }
  const starters = getEffectiveStarterSet(t);
  const agents = new Map<string, string[]>();
  for (const p of t.players) {
    const title = p.isTwoWay ? '투웨이' : p.gLeagueAssigned ? 'G리그' : starters.has(p.id) ? '선발' : '선수';
    const h = detailFor(p).hidden;
    const priority =
      h.winning > 0.76
        ? '플레이오프 경쟁을 중시'
        : h.loyalty > 0.68
          ? '한 팀에서의 안정을 선호'
          : h.ego > 0.64
            ? '공격 비중과 역할에 관심'
            : h.work > 0.55
              ? '개인 훈련 기회를 중시'
              : '역할과 출전 기회를 확인하고 싶어 함';
    people.push({
      id: playerKey(p),
      name: p.name,
      role: 'player',
      title: title + ' · ' + p.pos,
      priority,
      player: p,
    });
    const agent = agencyOf(p);
    agents.set(agent, [...(agents.get(agent) ?? []), p.name]);
  }
  for (const [name, clients] of agents)
    people.push({
      id: agentKey(name),
      name,
      role: 'agent',
      title: '에이전트',
      priority: '담당 선수　' + clients.join(' · '),
    });
  return people;
}
export function bond(t: Team, from: string, to: string = GM): Bond {
  const base = t.people?.bonds[edge(from, to)];
  if (base) return base;
  const v = roll(t.id + '/' + from + '/' + to);
  return {
    trust: Math.round(48 + v * 15),
    respect: Math.round(55 + (1 - v) * 12),
    tension: Math.round(8 + v * 9),
    kept: 0,
    broken: 0,
  };
}
export function bondCaption(b: Bond) {
  if (b.tension >= 52 || b.trust <= 33) return '갈등 고조';
  if (b.tension >= 32 || b.trust < 47) return '경계';
  if (b.trust >= 73 && b.respect >= 63 && b.tension < 22) return '깊은 신뢰';
  if (b.trust >= 62 && b.tension < 25) return '우호적';
  return '탐색 중';
}
export function bondDetail(b: Bond) {
  return [
    b.trust >= 66 ? '약속을 믿는 편' : b.trust < 45 ? '행동으로 증명 필요' : '신중한 태도',
    b.respect >= 70 ? '전문성 인정' : b.respect < 46 ? '판단에 의구심' : '의견 교환 가능',
    b.tension >= 32 ? '갈등 조정 필요' : b.tension < 14 ? '편안한 분위기' : '긴장감 있음',
  ];
}
export function recordBond(
  t: Team,
  a: string,
  b: string,
  date: string,
  summary: string,
  trust: number,
  respect: number,
  tension: number,
  result?: 'kept' | 'broken'
) {
  if (a === b) return;
  const memory = ensure(t);
  const shift = (from: string, to: string, weight: number) => {
    const old = bond(t, from, to);
    memory.bonds[edge(from, to)] = {
      trust: clamp(old.trust + Math.round(trust * weight)),
      respect: clamp(old.respect + Math.round(respect * weight)),
      tension: clamp(old.tension + Math.round(tension * weight)),
      kept: old.kept + Number(result === 'kept'),
      broken: old.broken + Number(result === 'broken'),
    };
  };
  shift(a, b, 1);
  shift(b, a, 0.5);
  if (summary)
    memory.notes = [
      {
        from: a,
        to: b,
        date,
        summary,
        kind:
          trust < 0 || tension > 4
            ? ('warning' as const)
            : trust > 0 || tension < 0
              ? ('positive' as const)
              : ('neutral' as const),
      },
      ...memory.notes,
    ].slice(0, 120);
}
function changePlayer(p: Player | undefined, change: number) {
  if (!p) return;
  p.morale = clamp((p.morale ?? 66) + change, 15, 99);
  if (p.morale <= 35 && change < 0) p.roleSatisfaction = 'trade_request';
}
function chemistry(t: Team, n: number) {
  t.chemistry = clamp((t.chemistry ?? 66) + n, 15, 99);
}
function heat(t: Team, n: number) {
  t.coach.hotSeat = clamp(t.coach.hotSeat + n);
}
export function readyToMentor(p: Player) {
  return !p.isTwoWay && p.age >= 30;
}
export function trainees(t: Team, mentor: Player) {
  const positions = mentor.pos.split('/');
  return readyToMentor(mentor)
    ? learners(t).filter(
        (p) =>
          mentor.age - p.age >= 7 &&
          mentor.ovr - p.ovr >= 10 &&
          p.pos.split('/').some((pos) => positions.includes(pos))
      )
    : [];
}
export const learners = (t: Team) => t.players.filter((p) => p.age <= 24);
export function commitments(who: ClubPerson): PactKind[] {
  if (who.role === 'owner') return ['budget', 'tax', 'wins'];
  if (who.role === 'coach') return ['wins', 'development'];
  if (who.specialty === 'scout') return [];
  if (who.role === 'staff')
    return who.specialty === 'medical_director' ? ['health'] : ['development', 'wins'];
  if (who.player) return readyToMentor(who.player) ? ['minutes', 'mentor'] : ['minutes'];
  return [];
}
function addPact(t: Team, person: ClubPerson, date: string, m: Extract<ClubMove, { action: 'commit' }>) {
  const b = ensure(t),
    year = leagueYear(date);
  if (!commitments(person).includes(m.kind)) throw new Error('해당 인물과 약속할 수 없는 조건입니다.');
  if ((t.wins ?? 0) + (t.losses ?? 0) > 74) throw new Error('정규시즌 8경기 이상이 남아야 합니다.');
  if (b.pacts.some((p) => p.person === person.id && p.status === 'open'))
    throw new Error('이미 진행 중인 약속이 있습니다.');
  if (b.pacts.some((p) => p.person === person.id && p.kind === m.kind && p.year === year))
    throw new Error('이번 시즌에 이미 논의한 약속입니다.');
  if (b.pacts.filter((p) => p.status === 'open').length >= 4)
    throw new Error('진행 중인 약속 네 건을 먼저 점검하세요.');
  const player =
    m.kind === 'minutes'
      ? person.player
      : ['development', 'health', 'mentor'].includes(m.kind)
        ? t.players.find((p) => p.id === m.player)
        : undefined;
  if (['development', 'mentor'].includes(m.kind) && (!player || player.age > 24))
    throw new Error('24세 이하 선수를 선택하세요.');
  if (m.kind === 'health' && !player) throw new Error('출전 시간 관리 대상이 없습니다.');
  if (m.kind === 'mentor') {
    if (!person.player || !trainees(t, person.player).some((p) => p.id === player?.id))
      throw new Error(
        '멘토와 포지션이 겹치고 7세 이상 어리며 종합 능력 차이가 10 이상인 유망주를 선택하세요.'
      );
    if (!m.focus || !focuses[m.focus]) throw new Error('훈련 분야를 선택하세요.');
    if (b.pacts.some((p) => p.kind === 'mentor' && p.year === year && p.player === player?.id))
      throw new Error('유망주 한 명당 시즌 한 번만 멘토링을 받을 수 있습니다.');
    if (bond(t, person.id, playerKey(player!)).tension >= 45)
      throw new Error('두 선수가 먼저 갈등을 해결하고 싶어 합니다.');
  }
  if (player && b.pacts.some((p) => p.status === 'open' && p.player === player.id && p.kind === m.kind))
    throw new Error('같은 목표를 중복해 약속할 수 없습니다.');
  const pact: ClubPact = {
    id: [year, person.id, m.kind].join(':'),
    date,
    year,
    kind: m.kind,
    person: person.id,
    personName: person.name,
    focus: m.focus,
    player: player?.id,
    playerName: player?.name,
    games: 0,
    success: 0,
    skipped: 0,
    status: 'open',
  };
  b.pacts = [pact, ...b.pacts].slice(0, 65);
  return pact;
}
export function relationDiscount(t: Team, p: Pick<Player, 'id' | 'name'>) {
  if (!t.people?.bonds[edge(playerKey(p), GM)] && !t.people?.bonds[edge(agentKey(agencyOf(p)), GM)]) return 0;
  const privateTrust = bond(t, playerKey(p)).trust,
    agent = bond(t, agentKey(agencyOf(p))).trust;
  return clamp((privateTrust - 56) * 0.0013 + (agent - 56) * 0.0008, -0.06, 0.05);
}
export function clubStaffEffect(t: Team) {
  if (!t.people) return 0;
  const coach = bond(t, coachId(t));
  const staff = Object.values(t.staff ?? {}).flatMap((s) => (s ? [bond(t, staffKey(s.id), coachId(t))] : []));
  return (
    (coach.tension > 40 ? -0.7 : coach.trust >= 68 ? 0.35 : 0) +
    staff.reduce((n, v) => n + (v.tension >= 35 ? -0.2 : v.respect >= 70 ? 0.2 : 0), 0)
  );
}

function settle(
  t: Team,
  p: ClubPact,
  status: Exclude<ClubPact['status'], 'open'>,
  date: string,
  why: string
) {
  if (p.status !== 'open') return;
  const m = ensure(t);
  p.status = status;
  p.closed = date;
  p.reason = why;
  const sign = status === 'kept' ? 1 : status === 'broken' ? -1 : 0;
  const text = pactStatus[status] + ' · ' + p.personName + ' · ' + pactText[p.kind] + ' · ' + why;
  recordBond(
    t,
    p.person,
    GM,
    date,
    text,
    sign > 0 ? 12 : sign * 17,
    sign * 7,
    -sign * 14,
    status === 'expired' ? undefined : status
  );
  const player = t.players.find((v) => v.id === p.player);
  const owner = ownerId(t),
    coach = coachId(t);
  if (sign !== 0) {
    if (p.person === owner) {
      m.ownerEffect += sign * 6;
      recordBond(t, owner, coach, date, '구단주와 감독의 시즌 목표 검토', sign * 5, sign * 4, -sign * 7);
    }
    if (p.person === coach || p.person.startsWith('staff/')) {
      heat(t, -sign * 5);
      if (p.person !== coach)
        recordBond(t, p.person, coach, date, '감독과 담당 코치의 계획 평가', sign * 7, sign * 10, -sign * 12);
      else recordBond(t, coach, owner, date, '경기 운영에 대한 구단주 평가', sign * 6, sign * 4, -sign * 8);
    }
    if (player) {
      changePlayer(player, sign > 0 ? 7 : -10);
      const key = playerKey(player);
      recordBond(t, key, coach, date, '출전·육성 계획에 대한 선수 평가', sign * 7, sign * 5, -sign * 9);
      recordBond(
        t,
        agentKey(agencyOf(player)),
        GM,
        date,
        '담당 선수 ' + player.name + ' 약속 ' + pactStatus[p.status],
        sign * 6,
        sign * 3,
        -sign * 7
      );
      if (p.person.startsWith('staff/'))
        recordBond(
          t,
          key,
          p.person,
          date,
          player.name + ' · ' + (p.kind === 'health' ? '복귀 일정' : '육성 계획') + ' 검토',
          sign * 8,
          sign * 6,
          -sign * 8
        );
      if (p.kind === 'mentor') {
        const mentor = t.players.find((v) => playerKey(v) === p.person);
        changePlayer(mentor, sign * 4);
        recordBond(
          t,
          key,
          p.person,
          date,
          '공동 훈련 ' + p.success + '회 · ' + pactStatus[status],
          sign * 15,
          sign * 13,
          -sign * 10
        );
        if (sign > 0 && p.focus) {
          const cap = player.rookieMeta?.trueCeiling ?? detailFor(player).hidden.peak;
          trainDetails(player, p.focus, date, p.personName + ' 멘토링 · ' + focuses[p.focus], cap);
          t.teamOvr = computeTeamOvr(t.players);
        }
      }
    } else if (p.playerName && sign < 0) {
      recordBond(t, coach, GM, date, p.playerName + ' 이탈 · 잔여 선수의 역할 재검토', -4, -5, 7);
    }
    chemistry(t, sign > 0 ? 2 : -3);
    if (p.kind === 'budget' && sign < 0) t.finance = { ...book(t), approvedPayroll: undefined };
  }
  return text;
}
export function reconcilePacts(t: Team, date: string, end = false) {
  const messages: string[] = [];
  if (!t.people?.pacts.some((p) => p.status === 'open')) return messages;
  const people = new Set(peopleOf(t).map((v) => v.id));
  for (const p of t.people.pacts)
    if (p.status === 'open') {
      let event;
      if (!people.has(p.person) || (p.player && !people.has(playerKey(p.player))))
        event = settle(t, p, 'broken', date, '약속 기간 중 선수 또는 직원 이탈');
      else if (end || p.year < leagueYear(date))
        event = settle(t, p, 'expired', date, '시즌 종료 전 평가 경기 부족');
      if (event) messages.push(event);
    }
  return messages;
}
const personalTargets = (who: ClubPerson) => commitments(who).map((kind) => pactText[kind]);
function speak(t: Team, who: ClubPerson, text: string, profile: FrontOfficeState | null, cba: CBAConfig) {
  const m = ensure(t),
    from = who.id;
  const prior = m.talks[from] ?? [],
    last = m.notes.find((n) => n.from === from || n.to === from);
  const pact = m.pacts.find((r) => r.person === from && r.status === 'open');
  const p = who.player,
    trust = bond(t, from);
  const follow = /^(그래서|예를|구체|왜|그러면|그럼|더 |어떻게|언제|어떤|누구)/.test(text);
  const intent = /약속|책임|이행|지키/.test(text)
    ? 'promise'
    : /누가|갈등|관계|신뢰|불만|걱정|사이/.test(text)
      ? 'trust'
      : /연봉|지출|예산|계약|재정|세금|페이롤|급여|보장|옵션/.test(text)
        ? 'money'
        : /출전|역할|선발|로테이션|훈련|육성|시간|파견|출장|관찰/.test(text)
          ? 'role'
          : /목표|방향|무엇|어떻|우선|원하|성적|성장|고민|계획|기대/.test(text)
            ? 'goal'
            : follow && prior.length
              ? prior[0].key
              : 'other';
  let reply: string;
  if (intent === 'promise')
    reply = pact
      ? '현재 합의는 ' +
        pactText[pact.kind] +
        '입니다. ' +
        pact.games +
        '경기를 지켜봤어요. 다음 경기 준비는 어떻게 할까요?'
      : trust.broken
        ? '지난번에 지켜지지 않은 약속부터 짚고 싶습니다. 이행할 수 있는 조건을 제시해 주세요.'
        : '진행 중인 약속이 없습니다. 서로 확인할 수 있는 기준을 정해 보죠.';
  else if (intent === 'trust')
    reply = last
      ? '제가 기억하는 건 이 일입니다. “' +
        last.summary +
        '” ' +
        (trust.tension > 30 ? '서로 입장을 정리할 시간을 주시겠어요?' : '앞으로도 결정 근거를 공유해 주세요.')
      : p
        ? '감독과 역할에 대한 이야기를 나눠 보고 싶어요. 제가 어떤 상황에 뛸 수 있을까요?'
        : '아직 함께 내린 결정이 많지 않습니다. 의견을 끝까지 들어주시겠어요?';
  else if (who.role === 'owner' && intent !== 'other') {
    const cap = book(t).approvedPayroll ?? ownerLine(profile?.ownerArchetype, cba);
    reply =
      (t.payroll > cap
        ? '현재 급여가 목표보다 높습니다. 추가 지출 전에 정리 방안이 필요해요.'
        : '현재 급여는 목표 안에 있습니다. ') +
      (profile?.ownerArchetype === 'tax_saver'
        ? '사치세 선 아래로 유지할 수 있겠어요?'
        : profile?.ownerArchetype === 'rebuilder'
          ? '다음 세대에 어떤 기회를 줄 생각인가요?'
          : '다음 8경기 목표를 제시해 주세요.');
  } else if (who.role === 'coach' && intent !== 'other') {
    reply =
      t.losses > t.wins
        ? '공수 밸런스를 되찾아야 합니다. 다음 여덟 경기 선발을 유지할지 결정해 주세요.'
        : '선발과 벤치의 역할을 확실히 하죠. 어린 선수에게 8분씩 맡길 여유가 있습니까?';
  } else if (who.specialty === 'scout' && intent !== 'other') {
    reply =
      who.priority +
      '입니다. ' +
      (trust.tension > 25
        ? '출장 우선순위를 미리 확정해 주실 수 있습니까?'
        : '현장 관찰과 워크아웃 기록을 함께 비교해 보세요.');
  } else if (who.role === 'staff' && intent !== 'other') {
    reply =
      who.specialty === 'medical_director'
        ? '무리한 복귀가 걱정됩니다. 출전 시간을 28분 이내로 관리할 선수를 고르시죠.'
        : '훈련 계획을 짜려면 실제 경기에서 누구를 시험할지 정해야 합니다. 감독과 함께 출전 기회를 확보할까요?';
  } else if (who.role === 'agent' && intent !== 'other') {
    reply =
      trust.broken || trust.tension > 30
        ? '제 고객과의 약속이 어긋났다는 점을 다음 협상에 반영하겠습니다.'
        : '급여뿐 아니라 출전 기회와 보장 기간도 중요합니다. 재정 화면에서 구체적인 제안을 주세요.';
  } else if (p && intent !== 'other') {
    const h = detailFor(p).hidden;
    if (intent === 'money')
      reply =
        '계약 조건은 ' +
        agencyOf(p) +
        '와 상의하겠습니다. ' +
        (h.loyalty > 0.68
          ? '가능하면 이곳에서 계속 뛰고 싶습니다.'
          : '보장 기간과 마지막 해 선택권을 먼저 보겠습니다.');
    else if (readyToMentor(p) && /훈련|육성|성장/.test(text))
      reply = '같이 훈련할 선수를 정해 주시면 제가 맡겠습니다. 어떤 기술을 다듬을까요?';
    else if (p.injury?.gamesOut) reply = '지금은 회복이 먼저입니다. 복귀한 뒤 역할을 정하고 싶어요.';
    else
      reply =
        (h.winning > 0.76
          ? '우승 경쟁에 기여하고 싶습니다. '
          : h.ego > 0.64
            ? '중요한 순간에 저를 믿고 맡겨주세요. '
            : '훈련에서 준비한 것을 경기에서 보여드리고 싶어요. ') +
        (getEffectiveStarterSet(t).has(p.id)
          ? '지금 역할을 유지할 수 있을까요?'
          : '벤치에서 출발하더라도 15분 정도는 뛸 수 있을까요?');
  } else
    reply =
      '그 부분은 제가 확인할 수 없습니다. 역할, 예산, 관계, 목표나 이전 약속을 구체적으로 물어봐 주세요.';
  if (follow && prior.length && prior[0].key === intent && intent !== 'other') {
    const lastPact = m.pacts.find((v) => v.person === from);
    if (pact)
      reply =
        '지난번 합의의 남은 평가 기간은 ' +
        (8 - pact.games) +
        '경기입니다. 지금까지 ' +
        pact.success +
        '회 충족했고, ' +
        pact.skipped +
        '경기는 부상으로 보류했어요.';
    else if (lastPact)
      reply =
        lastPact.closed +
        '에 내린 평가를 기억합니다. “' +
        pactText[lastPact.kind] +
        '” · ' +
        pactStatus[lastPact.status] +
        ' · ' +
        lastPact.reason;
    else if (last) reply = '우리가 ' + last.date + '에 겪은 일 때문입니다. “' + last.summary + '”';
    else if (personalTargets(who).length)
      reply = '예를 들면 “' + personalTargets(who)[0] + '”처럼 결과를 확인할 수 있는 목표를 원합니다.';
  }
  if (prior[0]?.reply === reply)
    reply = pact
      ? '방금 이야기한 대로 “' + pactText[pact.kind] + '”부터 확인하겠습니다.'
      : '앞서 드린 의견은 같습니다. 구체적인 조건을 제시하시거나 제 입장을 먼저 들어 주세요.';
  return { key: intent, reply };
}
export function clubAction(
  t: Team,
  profile: FrontOfficeState | null,
  cba: CBAConfig,
  date: string,
  move: ClubMove,
  scouting?: ScoutingState | null
) {
  const b = ensure(t),
    people = peopleOf(t, profile, scouting),
    person = people.find((q) => q.id === move.who);
  if (!person) throw new Error('해당 인물은 현재 구단에 없습니다.');
  for (const v of people) b.names[v.id] = v.name;
  const from = person.id,
    partner = people.find((v) => 'other' in move && v.id === move.other);
  const cooldown = (id: string, n: number) => {
    if (b.cooldowns[id] > date) throw new Error(b.cooldowns[id] + '부터 다시 논의할 수 있습니다.');
    b.cooldowns[id] = stamp(date, n);
  };
  let key: string = move.action,
    reply = '',
    said = '';
  if (move.action === 'ask') {
    const text = move.text.trim().slice(0, 180);
    if (!text) throw new Error('질문을 입력하세요.');
    const response = speak(t, person, text, profile, cba);
    said = text;
    key = response.key;
    reply = response.reply;
  } else if (move.action === 'commit') {
    let approved: number | undefined;
    if (move.kind === 'budget' && person.role === 'owner') {
      const limit = ownerLine(profile?.ownerArchetype, cba),
        score = (profile?.gmTrust ?? 50) + bond(t, from).trust - 100;
      if (score < -10 || (profile?.ownerArchetype === 'tax_saver' && t.payroll > cba.luxuryTax))
        throw new Error('구단주가 증액을 거절했습니다. 기존 지출과 구단주 신임을 먼저 점검하세요.');
      if (limit >= cba.secondApron) throw new Error('이미 구단주가 승인할 수 있는 최고 예산입니다.');
      approved = Math.round(Math.min(cba.secondApron, limit + cba.salaryCap * 0.05));
    }
    if (bond(t, from).tension >= 52 && bond(t, from).trust < 42)
      throw new Error('이전 갈등 때문에 지금은 약속을 거절합니다. 개인 면담이 필요합니다.');
    const pact = addPact(t, person, date, move);
    if (approved) t.finance = { ...book(t), approvedPayroll: approved };
    said = '약속 제안 · ' + pactText[pact.kind] + (pact.playerName ? ' · ' + pact.playerName : '');
    reply = '합의하겠습니다. 정규시즌 8경기를 지켜본 뒤 다시 평가하죠.';
    recordBond(t, from, GM, date, said, 0, 1, 0);
    if (pact.kind === 'mentor' && pact.player)
      recordBond(t, playerKey(pact.player), from, date, '멘토링 시작 · ' + focuses[pact.focus!], 1, 3, 0);
  } else if (move.action === 'withdraw') {
    const pact = b.pacts.find((p) => p.id === move.id && p.person === from && p.status === 'open');
    if (!pact) throw new Error('이미 종료된 약속입니다.');
    said = '약속을 철회하겠습니다.';
    reply = '알겠습니다. 다음에는 실행할 수 있는 일만 약속해 주세요.';
    settle(t, pact, 'broken', date, '단장 철회');
  } else if (move.action === 'mediate') {
    if (!partner || partner.id === from) throw new Error('다른 당사자를 선택하세요.');
    const pair = [from, partner.id].sort().join('/');
    cooldown('med/' + pair, 21);
    const strained = bond(t, from, partner.id).tension >= 30 || bond(t, partner.id, from).tension >= 30;
    const difficult = bond(t, from).trust < 38 || bond(t, partner.id).trust < 38;
    said = person.name + ' · ' + partner.name + ' 동석 요청';
    reply = difficult
      ? '지금은 공개적으로 이야기하기 어렵습니다. 개인 면담을 먼저 부탁드립니다.'
      : strained
        ? '오해가 있었습니다. 다음 경기 역할을 함께 정리하겠습니다.'
        : '서로의 계획을 확인했습니다. 다음 경기 후에 다시 의견을 나누죠.';
    recordBond(
      t,
      from,
      partner.id,
      date,
      said + ' · ' + reply,
      difficult ? -2 : strained ? 8 : 2,
      difficult ? -2 : 5,
      difficult ? 4 : strained ? -18 : -4
    );
    if (!difficult && strained) chemistry(t, 3);
  } else {
    cooldown('meet/' + from, 14);
    if (move.action === 'listen') {
      said = '먼저 입장을 듣겠습니다.';
      reply = '결정을 내리기 전에 제 얘기를 들어 주셔서 감사합니다.';
      recordBond(t, from, GM, date, '의견을 경청한 개별 면담', 4, 1, -6);
      changePlayer(person.player, 2);
    } else if (move.action === 'challenge') {
      const resists = person.player ? detailFor(person.player).hidden.ego > 0.63 : bond(t, from).trust < 54;
      said = '기대하는 성과를 분명히 하겠습니다.';
      reply = resists
        ? '일방적으로 책임을 묻는 방식은 받아들이기 어렵습니다.'
        : '기준을 공유해 주시면 훈련 계획에 반영하겠습니다.';
      recordBond(t, from, GM, date, reply, resists ? -5 : 1, resists ? -1 : 8, resists ? 8 : 2);
      changePlayer(person.player, resists ? -4 : 2);
    } else {
      said = '제가 책임지고 지원하겠습니다.';
      reply = '고맙습니다. 제가 맡은 역할에 더 집중하겠습니다.';
      recordBond(t, from, GM, date, '단장이 책임을 나누기로 함', 6, 0, -6);
      changePlayer(person.player, 4);
      if (person.role === 'coach' || person.role === 'staff') {
        recordBond(t, ownerId(t), from, date, '단장의 직원 유임 지지', 2, 2, -4);
        heat(t, -3);
        b.ownerEffect += t.losses > t.wins ? -2 : 0;
      }
    }
  }
  b.talks[from] = [{ key, date, said, reply }, ...(b.talks[from] ?? [])].slice(0, 18);
  return { reply, said };
}

export function relationshipGame(
  t: Team,
  date: string,
  box: PlayerBoxLine[],
  won: boolean,
  cba: CBAConfig,
  user: boolean,
  inbox: InboxMessage[] = [],
  logs: ActivityLog[] = []
) {
  const b = ensure(t);
  if (b.lastGame && b.lastGame >= date) return;
  b.lastGame = date;
  const played = t.wins + t.losses;
  const coach = coachId(t),
    owner = ownerId(t);
  const announce = (title: string, message: string, from: string) => {
    if (!user) return;
    const id = 'club-' + date + '-' + logs.length + '-' + t.id;
    inbox.unshift({
      id,
      date,
      category: 'assistant',
      senderName: from,
      senderRole: '구단 관계',
      subject: title,
      body: message,
      read: false,
      requiresAction: false,
      quickLinkTab: 'locker',
      quickLinkLabel: '구단 관계 확인',
    });
    logs.unshift({ id: 'log-' + id, date, type: 'system', message });
  };
  // AI도 담당 인물끼리 멘토링을 진행하며 매 시즌 하나의 실제 짝만 지정한다.
  if (!user && played === 1) {
    const vet = t.players
      .filter(readyToMentor)
      .sort((a, b) => b.ovr - a.ovr)
      .find((v) =>
        trainees(t, v).some((p) => !p.isTwoWay && bond(t, playerKey(v), playerKey(p)).tension < 45)
      );
    const young =
      vet &&
      trainees(t, vet)
        .filter((p) => !p.isTwoWay && bond(t, playerKey(vet), playerKey(p)).tension < 45)
        .sort((a, b) => a.age - b.age)[0];
    if (vet && young && !b.pacts.some((q) => q.year === leagueYear(date) && q.kind === 'mentor')) {
      const person = peopleOf(t).find((v) => v.player === vet)!;
      b.names[person.id] = vet.name;
      addPact(t, person, date, {
        action: 'commit',
        kind: 'mentor',
        who: person.id,
        player: young.id,
        focus: young.pos.includes('G') ? 'playmaking' : 'defense',
      });
    }
  }
  for (const note of reconcilePacts(t, date)) announce('약속 변경', note, '수석 보좌관');
  const time = (p?: Player) => box.find((v) => v.playerId === p?.id)?.min ?? 0;
  for (const p of b.pacts) {
    if (p.status !== 'open') continue;
    const pl = t.players.find((v) => v.id === p.player);
    const mentor = p.kind === 'mentor' ? t.players.find((v) => playerKey(v) === p.person) : undefined;
    if ((pl?.injury?.gamesOut ?? 0) > 0 || (mentor?.injury?.gamesOut ?? 0) > 0) {
      p.skipped++;
      continue;
    }
    let success = false;
    p.games++;
    switch (p.kind) {
      case 'wins':
      case 'budget':
        success = won;
        break;
      case 'minutes':
        success = time(pl) >= 15;
        break;
      case 'development':
        success = time(pl) >= 8;
        break;
      case 'health':
        success = time(pl) <= 28;
        break;
      case 'tax':
        success = p.games === 8 && t.payroll <= cba.luxuryTax;
        break;
      case 'mentor':
        success =
          !!mentor &&
          !!pl &&
          !mentor.gLeagueAssigned &&
          !pl.gLeagueAssigned &&
          bond(t, playerKey(pl), p.person).tension < 50;
        break;
    }
    if (p.kind !== 'tax') (p.checks ??= []).push(success);
    if (success) p.success++;
    if (p.games === 8) {
      const pass = p.success >= pactTarget[p.kind];
      const result = settle(
        t,
        p,
        pass ? 'kept' : 'broken',
        date,
        (p.kind === 'tax' ? (pass ? '한도 준수' : '한도 초과') : p.success + '회 달성') +
          (p.skipped ? ' · 부상 ' + p.skipped + '경기 제외' : '')
      );
      if (result) announce('약속 ' + (pass ? '이행' : '불이행') + ' · ' + p.personName, result, p.personName);
    }
  }
  if (played % 10 === 0) {
    const poor = t.last10.filter((v) => v === 'W').length <= 3;
    const strong = t.last10.filter((v) => v === 'W').length >= 7;
    if (strong || poor)
      recordBond(
        t,
        owner,
        coach,
        date,
        poor ? '최근 10경기 3승 이하 · 구단주가 전술 점검 요청' : '최근 10경기 7승 이상 · 구단주가 감독 지지',
        strong ? 4 : -5,
        strong ? 4 : -3,
        strong ? -6 : 9
      );
    const veteran = t.players
      .filter((p) => !p.isTwoWay && p.ovr >= 78 && !p.injury && !p.gLeagueAssigned && time(p) < 14)
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (veteran) {
      const id = playerKey(veteran);
      const alert = bond(t, id, coach).tension < 32;
      recordBond(
        t,
        id,
        coach,
        date,
        veteran.name + ' · 기용 방식에 대한 이견',
        -4,
        -2,
        detailFor(veteran).hidden.ego > 0.6 ? 12 : 8
      );
      if (alert && bond(t, id, coach).tension >= 32) {
        changePlayer(veteran, -4);
        chemistry(t, -2);
        const text = '최근 출전 기회가 적어요. ' + t.coach.name + ' 감독과 제 역할을 다시 정할 수 있을까요?';
        b.talks[id] = [
          { date, key: 'request', said: '선수의 면담 요청', reply: text },
          ...(b.talks[id] ?? []),
        ].slice(0, 18);
        announce('면담 요청 · ' + veteran.name, text, veteran.name);
      }
    }
    if (poor) {
      const concern = t.players
        .filter((p) => !p.injury && time(p) > 15)
        .sort((a, b) => (a.morale ?? 60) - (b.morale ?? 60))[0];
      if (concern && veteran && concern !== veteran)
        recordBond(
          t,
          playerKey(veteran),
          playerKey(concern),
          date,
          '연패 중 역할 배분을 둘러싼 의견 충돌',
          -3,
          -3,
          10
        );
    }
    const staff = Object.values(t.staff ?? {}).filter((v) => !!v);
    const assistant = staff[Math.floor(played / 10) % Math.max(1, staff.length)];
    if (assistant)
      recordBond(
        t,
        staffKey(assistant.id),
        coach,
        date,
        poor ? '최근 경기 준비 방식에 이견' : '경기 계획 공동 점검',
        poor ? -3 : 2,
        poor ? -3 : 4,
        poor ? 9 : -4
      );
  }
  if (played >= 82)
    for (const note of reconcilePacts(t, date, true)) announce('약속 평가 종료', note, '수석 보좌관');
}
export function applyOwnerFeedback(t: Team, front: FrontOfficeState | null) {
  const b = t.people;
  if (!b || !front || !b.ownerEffect) return front;
  const gmTrust = clamp(front.gmTrust + b.ownerEffect);
  b.ownerEffect = 0;
  return { ...front, gmTrust };
}
export function movedPlayer(t: Team, p: Player, date: string) {
  if (!t.people) return;
  const active = t.people.pacts.some(
    (q) => q.status === 'open' && (q.player === p.id || q.person === playerKey(p))
  );
  const cost = active ? 11 : p.ovr >= 83 ? 5 : 1;
  recordBond(t, playerKey(p), GM, date, p.name + ' 구단 이탈 · 기존 역할 종료', -cost, -2, cost);
  recordBond(t, agentKey(agencyOf(p)), GM, date, p.name + ' 이탈 이후 대리인 연락', -cost, 0, cost);
  reconcilePacts(t, date);
}
