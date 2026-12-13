import type { GameStore } from '../store/gameStore';
import { addDaysIso } from '../utils/format';
import { roll } from './playerGrowth';
export const kinds = {
  official: '공식 발표',
  direct: '직접 확인',
  internal: '내부 보고',
  scout: '스카우트 의견',
  agent: '대리인 주장',
  report: '기자 취재',
  rumor: '업계 소문',
  speculation: '추측',
  correction: '정정',
} as const;
export const topics = {
  market: '계약',
  trade: '트레이드',
  game: '경기',
  health: '부상',
  prospect: '유망주',
  staff: '인사',
  press: '언론',
  league: '리그',
} as const;
export type Kind = keyof typeof kinds;
export type Topic = keyof typeof topics;
export type Route = 'cross' | 'call';
export type DeskAction =
  | { type: 'read' | 'pin' | 'open'; id: string }
  | { type: 'caughtUp' }
  | { type: 'remind'; enabled: boolean }
  | { type: 'follow'; id: string; what: 'teams' | 'people' | 'sources' }
  | { type: 'ask'; id: string; route: Route }
  | { type: 'respond'; id: string; tone: 'guard' | 'publish' }
  | { type: 'brief'; id: string; answer: 'own' | 'explain' | 'hold' }
  | { type: 'lead'; id: string };
export interface Lead {
  type: 'fit' | 'price' | 'offers' | 'inquiry' | 'watch';
  // 파견 또는 시장 담당자가 실제로 들은 범위만 기록한다.
  owner?: string;
  destination?: string;
  estimate?: number;
}
export interface Card {
  statement?: { type: 'roster' | 'contend'; coach?: string; gm?: string; season: string };
  question?: 'trade' | 'dismiss' | 'exit';
  counter?: { years: number; firstYearSalary: number; option: 'PO' | 'TO' | 'none' };
  id: string;
  date: string;
  source: string;
  kind: Kind;
  topic: Topic;
  teams: string[];
  headline: string;
  body: string;
  basis: string;
  subject?: string;
  person?: string;
  scope?: string;
  parent?: string;
  lead?: Lead;
  deadline?: string;
  verdict?: '확인' | '반박' | '보류' | '공식 결론' | '답변' | '정정';
}
export interface Contact {
  affinity: number;
  checks: number;
  hits: number;
  corrections: number;
  last?: string;
}
export interface Assignment {
  id: string;
  root: string;
  team: string;
  requested: string;
  due: string;
  cost: number;
  route: Route;
  contact: string;
  article: Card;
}
export interface NewsWire {
  stopOnNews?: boolean;
  cards: Card[];
  read: string[];
  pinned: string[];
  people: string[];
  teams: string[];
  sources: string[];
  pending: Assignment[];
  calls: { date: string; root: string; cost: number; route: Route }[];
  contacts: Record<string, Contact>;
  handled: string[];
  asOf: string;
}
export type Scene = Pick<
  GameStore,
  | 'wire'
  | 'jobs'
  | 'teams'
  | 'season'
  | 'userTeamId'
  | 'currentDate'
  | 'freeAgents'
  | 'freeAgency'
  | 'seasonStartYear'
  | 'schedule'
  | 'leagueTrades'
  | 'lockerRoom'
  | 'deadlineMarket'
  | 'inbox'
  | 'scouting'
  | 'logs'
  | 'playoffs'
  | 'offseason'
  | 'currentAwards'
  | 'seasonHistory'
  | 'recentResults'
  | 'cba'
  | 'frontOffice'
>;
export type DeskResult = {
  jobs?: Scene['jobs'];
  wire?: NewsWire;
  teams?: Scene['teams'];
  lockerRoom?: Scene['lockerRoom'];
  error?: string;
  message?: string;
};
export const channels: Record<string, { style: string; beat: string; days: number }> = {
  오지안: { style: '계약 등록 확인을 우선한다. 금액은 서명 후 보도한다.', beat: '계약·이적', days: 2 },
  '다니엘 로웰': {
    style: '취재가 빠르지만 선수의 역할을 근거로 이적 가능성을 넓게 해석한다.',
    beat: '트레이드',
    days: 1,
  },
  이서윤: {
    style: '출전 기록과 감독 인터뷰를 대조한다. 선수의 참가 결정을 기다린다.',
    beat: '유망주',
    days: 2,
  },
  '알렉스 리': { style: '리그 공보와 복수 구단의 답변을 대조한다.', beat: '리그·인사', days: 2 },
};
export function sourceInfo(name: string) {
  const agent = [
    { beat: '시장가 우선', days: 2, style: '희망액을 높게 부르고 문의 단계의 수요도 강조한다.' },
    { beat: '장기 보장 우선', days: 3, style: '연봉보다 보장 기간과 출전 역할을 먼저 묻는다.' },
    { beat: '신속한 합의', days: 1, style: '서면 제안과 문의를 구분하고 결정 기한을 짧게 잡는다.' },
  ];
  return channels[name] ?? agent[Math.floor(roll('desk/' + name) * agent.length)];
}
export function emptyWire(asOf = ''): NewsWire {
  return {
    cards: [],
    read: [],
    pinned: [],
    people: [],
    teams: [],
    sources: [],
    pending: [],
    calls: [],
    contacts: {},
    handled: [],
    asOf,
  };
}
export function contact(w: NewsWire, name: string): Contact {
  return Object.hasOwn(w.contacts, name)
    ? w.contacts[name]
    : { affinity: 50, checks: 0, hits: 0, corrections: 0 };
}
export const followed = (w: NewsWire, c: Card) =>
  c.teams.some((t) => w.teams.includes(t)) ||
  w.sources.includes(c.source) ||
  !!(c.subject && w.people.includes(c.subject));
export const related = (c: Card, id: string) => c.id === id || c.parent === id;
export const remainingCalls = (w: NewsWire, today: string) =>
  Math.max(0, 3 - w.calls.filter((c) => addDaysIso(c.date, 7) > today).reduce((n, c) => n + c.cost, 0));
export const visible = (card: Card, team: string | null) => !card.scope || card.scope === team;
export function nextWireAlert(w: NewsWire, club: string | null, today: string) {
  if (!w.stopOnNews || !club) return;
  let next: { date: string; id: string; reason: string } | undefined;
  const offer = (date: string, id: string, reason: string) => {
    if (date > today && (!next || date < next.date)) next = { date, id, reason };
  };
  // 답변은 마감일에 효과가 달라져 하루 전에 알린다. 같은 날 회신은 함께 배달한다.
  for (const c of w.cards) {
    if (c.question && c.scope === club && c.date <= today && c.deadline && !w.handled.includes(c.id))
      offer(addDaysIso(c.deadline, -1), c.id, '내일 답변 마감');
  }
  for (const t of w.pending) {
    if (t.team === club && t.article.scope === club && t.requested <= today)
      offer(t.due, t.id, '취재 회신 도착');
  }
  return next;
}

export const toggle = (list: string[], id: string) =>
  list.includes(id) ? list.filter((k) => k !== id) : [id, ...list];
export function extend(w: NewsWire, additions: Card[], today: string): NewsWire {
  const seen = new Set(w.cards.map((c) => c.id));
  const fresh: Card[] = [];
  for (const c of additions) {
    if (c.date > today || seen.has(c.id)) continue;
    fresh.push(c);
    seen.add(c.id);
  }
  if (!fresh.length && w.asOf === today) return w;
  const all = [...fresh.reverse(), ...w.cards].sort((a, b) => b.date.localeCompare(a.date));
  // 최근 400건 이외에도 보관 중인 기사와 취재·정정·답변 기록을 원문 단위로 보존한다.
  const keep = new Set([...w.pinned, ...w.pending.map((v) => v.root)]);
  for (const [i, c] of all.entries())
    if (
      i < 400 ||
      (c.statement && addDaysIso(c.date, 285) >= today) ||
      c.parent ||
      (c.deadline && c.deadline >= today) ||
      w.pinned.includes(c.id)
    ) {
      keep.add(c.parent ?? c.id);
    }
  const cards = all.filter((c) => keep.has(c.id) || !!c.parent);
  const alive = new Set(cards.map((v) => v.id));
  return {
    ...w,
    cards,
    asOf: today,
    read: w.read.filter((k) => alive.has(k)),
    handled: w.handled.filter((k) => alive.has(k)),
    pinned: w.pinned.filter((k) => alive.has(k)),
    calls: w.calls.filter((v) => addDaysIso(v.date, 7) > today),
  };
}
