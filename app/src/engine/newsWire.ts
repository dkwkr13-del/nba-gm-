import {
  type Card,
  type DeskResult,
  type Route,
  type DeskAction,
  type Scene,
  type NewsWire,
  contact,
  sourceInfo,
  visible,
  extend,
  remainingCalls,
  toggle,
  emptyWire,
} from './wireModel';
import { brief } from './pressDesk';
import { wireEvents, camp, agentPitch, leads } from './wireEvents';
import { addDaysIso, formatMillions } from '../utils/format';
import { agentKey, bond, GM, recordBond } from './clubRelations';
import { relation } from './gmRelations';
import { TRIP_COST } from './draftIntel';
import type { CompletedFaSigning } from '../types/game';
export { agentPitch, remainingCalls };
const bound = (n: number) => Math.min(100, Math.max(0, n));
const club = (s: Scene) => s.teams.find((t) => t.id === s.userTeamId);
export const costOf = (route: Route) => (route === 'cross' ? 2 : 1);
export function callDate(s: Scene, c: Card, route: Route) {
  const t = club(s),
    party = s.teams.find((item) => item.id === c.lead?.owner);
  const relationHelp = t && party && relation(t, party).trust >= 8;
  const insider = c.kind === 'agent' && t && bond(t, agentKey(c.source)).trust >= 65;
  const connections =
    c.topic === 'prospect' &&
    s.scouting?.staff.some((v) => Object.values(v.localVisits ?? {}).reduce((a, b) => a + b, 0) > 3);
  const known = contact(s.wire, c.source);
  const priority = insider || connections || relationHelp || known.affinity >= 60;
  const days =
    (route === 'cross' ? 2 : 1) +
    (sourceInfo(c.source).days > 2 || known.affinity < 42 ? 1 : 0) -
    Number(priority);
  return addDaysIso(s.currentDate, Math.max(1, days));
}
export function blockAction(s: Scene, c: Card, action: 'respond' | Route) {
  const w = s.wire;
  if (!s.userTeamId || !visible(c, s.userTeamId) || !c.lead || !c.deadline || !club(s))
    return '현재 접근 권한이 없습니다.';
  if (c.deadline < s.currentDate) return '제보에 답할 기한이 지났습니다.';
  if (w.cards.some((v) => v.parent === c.id && v.verdict === '공식 결론'))
    return '이미 공식 발표가 나왔습니다.';
  if (action === 'respond') return w.handled.includes(c.id) ? '이미 답변했습니다.' : '';
  if (w.pending.some((p) => p.root === c.id)) return '취재 중입니다.';
  if (w.cards.some((v) => v.id === checkId(c, action, s.userTeamId!))) return '이미 회신을 받았습니다.';
  if (remainingCalls(w, s.currentDate) < costOf(action)) return '취재 여력이 부족합니다.';
  return '';
}
const checkId = (c: Card, route: Route, team: string) => 'check/' + team + '/' + route + '/' + c.id;
function prepareReply(s: Scene, c: Card, route: Route, due: string): Card {
  const lead = c.lead!;
  const cross = route === 'cross';
  let source = cross
    ? c.topic === 'prospect'
      ? '이서윤'
      : c.topic === 'trade'
        ? '알렉스 리'
        : '오지안'
    : c.source;
  let basis = (cross ? '복수 경로 대조' : '제보자 재문의') + ' · ' + s.currentDate + ' 기준';
  let body = '접촉을 뒷받침할 추가 근거가 없어 판단을 보류합니다.';
  let verdict: Card['verdict'] = '보류';
  if (lead.type === 'fit') {
    const owner = s.teams.find((t) => t.players.some((p) => p.id === c.subject));
    const destination = s.teams.find((t) => t.id === lead.destination);
    if (owner && owner.id !== lead.owner) {
      body = '등록 명단상 현재 소속은 ' + owner.name + '입니다. 당초 소속팀 표기를 바로잡습니다.';
      verdict = '정정';
    } else if (owner && destination) {
      const person = owner.players.find((v) => v.id === c.subject)!;
      const position = person.pos.split('/')[0];
      const depth = destination.players.filter((v) => v.pos.includes(position) && !v.isTwoWay).length;
      const actual =
        club(s)?.tradeTalks &&
        Object.values(club(s)!.tradeTalks!).some(
          (t) =>
            t.status === 'open' &&
            t.expires >= s.currentDate &&
            t.offer.playerTransfers.some((x) => x.playerId === c.subject)
        );
      if (actual && cross) {
        source = '구단 협상실';
        body = '우리 구단이 참여한 유효한 협상안에 이 선수가 있습니다. 최종 승인은 아직입니다.';
        verdict = '확인';
      } else if (cross) {
        basis += ' · 등록 선수 및 거래 원장';
        body =
          destination.id +
          '에는 ' +
          position +
          ' 출전이 가능한 정규 계약 선수가 ' +
          depth +
          '명입니다. ' +
          owner.id +
          ' 보유 상태가 유지 중입니다. 양 팀의 제안 유무는 비공개입니다.';
      } else
        body =
          owner.id +
          '의 현재 성적과 계약 구성을 보고 예상한 조합입니다. 실제 협상 여부까지 확인하지는 못했습니다.';
    }
  } else if (lead.type === 'watch') {
    const r = s.scouting?.reports[c.subject!];
    const observed = r?.visits?.filter((v) => v.date <= s.currentDate).at(-1);
    const world = s.scouting?.world,
      a = world?.members[c.subject!];
    if (world && a?.stage === 'rights') {
      const club = world.clubs[a.club].name,
        b = a.stats;
      const minutes = b.gp ? ' · 평균 ' + (b.min / b.gp).toFixed(1) + '분' : '';
      if (cross) basis = '해외 리그 출전 명단·지명 기록 대조 · ' + s.currentDate + ' 기준';
      body =
        club +
        ' 소속 · ' +
        a.rightsClub +
        ' 보유 · ' +
        b.gp +
        '경기 출전' +
        minutes +
        '. 현재까지의 출전 기록입니다. 다음 경기 역할과 NBA 합류 시점은 정해지지 않았습니다.';
    } else if (cross && observed) {
      source = observed.name;
      verdict = '확인';
      body =
        observed.date +
        ' 관찰 보고가 있습니다. 현장 ' +
        observed.games +
        '경기 · ' +
        observed.method +
        '. 다음 선발 출전은 확정되지 않았습니다.';
    } else
      body =
        '공개 출전 기록만으로 역할을 확정하기 어렵습니다. 현장 파견 비용은 ' +
        formatMillions(TRIP_COST) +
        '입니다.';
  } else {
    const fa = s.freeAgents.find((v) => v.id === c.subject);
    if (!fa) {
      body = '현재 FA 등록 명단에서 빠졌습니다. 후속 공시를 확인하세요.';
      verdict = '반박';
    } else {
      const v = leads(s, fa);
      basis += ' · 대리인과 시장 담당자';
      if (!cross) {
        const credible =
          sourceInfo(c.source).beat === '신속한 합의' || contact(s.wire, c.source).affinity >= 55;
        body =
          credible && v.written
            ? '접수한 서면 제안이 있다는 점을 재확인합니다. 조건은 공개할 수 없습니다.'
            : '협상에서 희망하는 대우와 상대의 실제 제안은 구분해서 봐 주세요. 구체적인 조건은 답하지 않겠습니다.';
        if (credible && v.written) verdict = '확인';
      } else if (v.written) {
        body =
          '대리인 외에 다른 경로로도 ' +
          (v.written > 1 ? '복수 구단의' : '다른 구단의') +
          ' 서면 제안을 확인했습니다. 액수와 보장 기간은 비공개입니다.';
        verdict = '확인';
      } else if (lead.type === 'offers') {
        body =
          '현재 유효한 서면 제안을 재확인하지 못했습니다. 철회나 만료 가능성이 있어 최초 보도 시점의 진위는 판단을 유보합니다.';
      } else if (lead.type === 'inquiry') {
        body = '확인된 것은 서머리그 이후의 관심 문의입니다. 정식 제안으로 해석하지 마세요.';
        verdict = '정정';
      } else {
        const dif = (lead.estimate ?? v.ask) - v.ask;
        if (dif > 0) {
          verdict = '정정';
          body =
            '대리인이 말한 ' +
            formatMillions(lead.estimate!) +
            '은 협상 목표입니다. 시장에 알린 희망 연봉은 ' +
            formatMillions(v.ask) +
            '으로, 현재 이 금액의 경쟁 입찰을 확인하지 못했습니다.';
        } else {
          verdict = '확인';
          body =
            '공개된 희망 연봉은 ' +
            formatMillions(v.ask) +
            '입니다. 이 조건에 합의한 구단은 아직 확인되지 않았습니다.';
        }
      }
    }
  }
  const kind = verdict === '정정' ? 'correction' : cross ? 'report' : 'direct';
  return {
    id: checkId(c, route, s.userTeamId!),
    parent: c.id,
    kind,
    source,
    date: due,
    headline: (c.person ?? c.headline) + ' · ' + (cross ? '교차 취재' : '직접 문의') + ' 결과',
    body,
    basis,
    verdict,
    teams: c.teams,
    topic: c.topic,
    subject: c.subject,
    person: c.person,
    scope: s.userTeamId!,
  };
}

function respond(s: Scene, c: Card, tone: 'guard' | 'publish'): DeskResult {
  const t = structuredClone(club(s)!);
  const positive = tone === 'guard';
  const agent = c.kind === 'agent',
    date = s.currentDate;
  const note = positive ? '제보자 보호 · 비공개 회신' : '공개적으로 과열 해석 경계';
  const title = positive ? '비공개 회신을 보냈습니다.' : '구단 입장을 발표했습니다.';
  const body = positive
    ? '지금은 양측의 입장을 듣고 있습니다. 말씀하신 내용을 인용하지 않겠습니다.'
    : '공식 결정은 발표를 통해 알려드리겠습니다. 추측이 선수와 팀에 부담이 되지 않길 바랍니다.';
  const original = contact(s.wire, c.source);
  const contacts = {
    ...s.wire.contacts,
    [c.source]: { ...original, last: date, affinity: bound(original.affinity + (positive ? 5 : -4)) },
  };
  if (agent) recordBond(t, agentKey(c.source), GM, date, note, positive ? 2 : -2, 1, positive ? -1 : 2);
  const locker = s.lockerRoom;
  const lockerRoom =
    locker && !positive
      ? {
          ...locker,
          mediaSentiment: bound(locker.mediaSentiment + 2),
          gmReputation: { ...locker.gmReputation, mediaSavvy: bound(locker.gmReputation.mediaSavvy + 1) },
        }
      : locker;
  const article: Card = {
    id: 'response/' + t.id + '/' + c.id,
    date,
    parent: positive ? c.id : !c.scope ? c.id : undefined,
    kind: positive ? 'direct' : 'official',
    source: t.id + ' 공보실',
    topic: 'press',
    subject: positive ? c.subject : undefined,
    person: positive ? c.person : undefined,
    headline: t.id + ' · ' + note,
    body,
    basis: positive ? '대외비 회신' : '구단 공식 입장문',
    teams: [t.id],
    scope: positive ? t.id : undefined,
    verdict: '답변',
  };
  const additions = [article];
  // 비공개 제보 원문과 공개문 사이의 연결은 우리 구단만 보유한다.
  if (!positive && c.scope)
    additions.push({
      ...article,
      id: 'notice/' + t.id + '/' + c.id,
      parent: c.id,
      kind: 'internal',
      scope: t.id,
      body: '제보자를 인용하지 않고 공식 입장을 냈습니다.',
    });
  return {
    teams: agent ? s.teams.map((v) => (v.id === t.id ? t : v)) : s.teams,
    lockerRoom,
    message: title,
    wire: extend({ ...s.wire, contacts, handled: [c.id, ...s.wire.handled] }, additions, date),
  };
}
export function changeDesk(s: Scene, action: DeskAction): DeskResult {
  const w = s.wire,
    date = s.currentDate;
  if (!s.userTeamId || !club(s)) return { error: '재직 중인 구단이 없습니다.' };
  if (action.type === 'remind') return { wire: { ...w, stopOnNews: action.enabled } };
  if (action.type === 'caughtUp')
    return { wire: { ...w, read: w.cards.filter((c) => visible(c, s.userTeamId)).map((c) => c.id) } };
  if (action.type === 'follow') {
    const { what, id } = action;
    const known =
      what === 'teams'
        ? s.teams.some((t) => t.id === id)
        : w.cards.some((v) => visible(v, s.userTeamId) && (what === 'people' ? v.subject : v.source) === id);
    if (!known && !w[what].includes(id)) return { error: '구독할 대상을 확인할 수 없습니다.' };
    return { wire: { ...w, [what]: toggle(w[what], id) } };
  }
  if (action.type === 'lead') {
    const fa = s.freeAgents.find((f) => f.id === action.id);
    if (!fa) return { error: 'FA 명단에서 빠진 선수입니다.' };
    const article = agentPitch(s, fa);
    const exists = w.cards.some((v) => v.id === article.id);
    return {
      wire: extend(w, [article], date),
      message: exists ? '이미 접수한 제보입니다.' : '대리인에게 연락했습니다.',
    };
  }
  const c = w.cards.find((v) => v.id === action.id && visible(v, s.userTeamId));
  if (!c) return { error: '접근할 수 없는 기사입니다.' };
  if (action.type === 'brief') return brief(s, c, action.answer);
  if (action.type === 'pin') return { wire: { ...w, pinned: toggle(w.pinned, c.id) } };
  const read = w.read.includes(c.id) ? w.read : [c.id, ...w.read];
  if (action.type === 'read' || action.type === 'open') return { wire: { ...w, read } };
  if (action.type === 'respond') {
    const error = blockAction(s, c, 'respond');
    if (error) return { error };
    return respond({ ...s, wire: { ...w, read } }, c, action.tone);
  }
  if (action.type !== 'ask') return { error: '취재 방법을 확인하세요.' };
  const { route } = action;
  const error = blockAction(s, c, route);
  if (error) return { error };
  const due = callDate(s, c, route),
    article = prepareReply(s, c, route, due);
  const cost = costOf(route);
  const entry = {
    id: article.id,
    team: s.userTeamId,
    root: c.id,
    contact: c.source,
    requested: date,
    due,
    route,
    cost,
    article,
  };
  return {
    wire: {
      ...w,
      read,
      pending: [...w.pending, entry],
      calls: [...w.calls, { date, root: c.id, route, cost }],
    },
    message: due + '에 취재 결과가 도착합니다.',
  };
}

export function openedWire(s: Scene) {
  const fresh = emptyWire(s.currentDate);
  return extend(fresh, camp(s), s.currentDate);
}
export function publishWire(
  prev: Scene,
  s: Scene,
  registrations: CompletedFaSigning[] = s.freeAgency?.completedSignings ?? []
): NewsWire {
  const today = s.currentDate,
    w = s.wire;
  if (!w.asOf) return openedWire(s);
  const changes = wireEvents(prev, s, registrations);
  const due = w.pending.filter((p) => p.team === s.userTeamId && p.due <= today);
  const pending = w.pending.filter((p) => p.team === s.userTeamId && p.due > today);
  const contacts = { ...w.contacts };
  for (const entry of due) {
    const old = contact({ ...w, contacts }, entry.contact);
    const hit = entry.article.verdict === '확인',
      correction = ['정정', '반박'].includes(entry.article.verdict ?? '');
    contacts[entry.contact] = {
      last: entry.due,
      affinity: bound(old.affinity + (hit ? 2 : correction ? -1 : 0)),
      checks: old.checks + 1,
      hits: old.hits + Number(hit),
      corrections: old.corrections + Number(correction),
    };
    changes.push(entry.article);
  }
  if (s.teams !== prev.teams || changes.length) {
    const closed = new Set(w.cards.filter((v) => v.verdict === '공식 결론').map((v) => v.parent));
    const transactions = changes.filter((v) => v.kind === 'official' && v.topic === 'market');
    const fresh = s.leagueTrades
      .filter((r) => !prev.leagueTrades.some((t) => t.id === r.id))
      .sort((a, b) => a.date.localeCompare(b.date));
    const roots = w.cards.filter(
      (c) =>
        c.lead && visible(c, s.userTeamId) && !closed.has(c.id) && addDaysIso(c.date, 40) >= prev.currentDate
    );
    for (const c of roots) {
      const end = addDaysIso(c.date, 40);
      const trade =
        c.lead?.type === 'fit'
          ? fresh.find(
              (t) =>
                t.date >= c.date &&
                t.date <= end &&
                t.summary.some((x) => x.receivedPlayerIds?.includes(c.subject!))
            )
          : undefined;
      const receiver = trade?.summary.find((x) => x.receivedPlayerIds?.includes(c.subject!))?.teamId;
      const move = receiver ? s.teams.find((t) => t.id === receiver) : undefined;
      const signed = transactions.find((r) => r.subject === c.subject && r.date >= c.date && r.date <= end);
      if (!signed && !move) continue;
      const body = signed
        ? signed.headline
        : move
          ? (move.id === c.lead?.destination
              ? '보도에서 거론한 구단으로 이적했습니다. '
              : '다른 구단에 합류했습니다. ') +
            '거래 당시 소속 ' +
            move.name
          : '';
      changes.push({
        id: 'resolved/' + c.id,
        parent: c.id,
        kind: 'official',
        topic: c.topic,
        teams: signed?.teams ?? (move ? [move.id] : []),
        subject: c.subject,
        person: c.person,
        date: signed?.date ?? trade?.date ?? today,
        source: '리그 기록실',
        scope: c.scope,
        headline: c.person + ' · 공식 결과 확인',
        body,
        basis: '계약 등록 및 구단 명단 대조',
        verdict: '공식 결론',
      });
    }
  }
  if (!changes.length && pending.length === w.pending.length && w.asOf === today) return w;
  return extend({ ...w, pending, contacts }, changes, today);
}

// 사용자가 실제로 제출한 제안에 대한 상대의 말만 공개한다.
export function receiveCounter(
  s: Scene,
  v: import('../types/game').FreeAgent,
  interest: import('./freeAgencyEngine').FaInterestEvaluation,
  bid: string
) {
  const source = agentPitch(s, v);
  const card: Card = {
    id: 'counter/' + bid,
    source: source.source,
    date: s.currentDate,
    kind: 'direct',
    topic: 'market',
    scope: s.userTeamId!,
    teams: [s.userTeamId!],
    subject: v.id,
    person: v.name,
    headline: v.name + ' · ' + (interest.counterAsk ? '역제안' : '조건 회신'),
    body: interest.agentComment,
    basis: '구단이 제출한 조건에 대한 대리인의 직접 회신',
    counter: interest.counterAsk,
    deadline: addDaysIso(s.currentDate, 5),
  };
  return extend(s.wire, [card], s.currentDate);
}

/** 직접 계약 회신과 분리한다. 제안과 수신한 답변만 저장하고 상대의 평가 점수는 기록하지 않는다. */
export function receiveSignTradeReply(
  s: Scene,
  fa: import('../types/game').FreeAgent,
  proposal: import('../types/game').SignAndTradeProposal,
  reply: ReturnType<typeof import('./freeAgencyEngine').evaluateSignAndTradeAI>
) {
  const { receivingTeamId: club, originTeamId: origin, years, firstYearSalary, option } = proposal;
  const fromClub = reply.playerAccepted;
  const due = addDaysIso(s.currentDate, 5);
  const end = s.freeAgency?.closingDate;
  const card: Card = {
    id: 'snt-reply/' + fa.id + '/' + Date.now(),
    source: fromClub ? origin + ' 단장' : agentPitch(s, fa).source,
    date: s.currentDate,
    kind: 'direct',
    topic: 'market',
    scope: club,
    teams: [club, origin],
    subject: fa.id,
    person: fa.name,
    headline:
      fa.name + ' · 사인앤트레이드 ' + (fromClub ? '구단 회신' : reply.counterAsk ? '역제안' : '선수 회신'),
    body: fromClub ? reply.originComment : reply.playerComment,
    basis:
      '제출한 조건 · ' +
      years +
      '년, 첫해 $' +
      firstYearSalary.toLocaleString('en-US') +
      (option === 'PO' ? ' · 선수 옵션' : option === 'TO' ? ' · 팀 옵션' : ' · 옵션 없음'),
    counter: fromClub ? undefined : reply.counterAsk,
    deadline: end && end < due ? end : due,
  };
  return extend(s.wire, [card], s.currentDate);
}
