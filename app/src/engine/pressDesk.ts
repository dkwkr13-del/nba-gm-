import type { NarrativeHistoryItem } from '../types/game';
import { addDaysIso } from '../utils/format';
import { type Card, type Scene, type DeskResult, contact, extend } from './wireModel';
import { GM, ownerId, playerKey, recordBond } from './clubRelations';
import { rememberPerson } from './personnel';

// 과거 저장의 기사 본문을 역추론하지 않는다. 실제 선택 시점의 공개 발언에만 추적 단서를 붙인다.
export function statement(s: Scene, item: NarrativeHistoryItem): Partial<Card> {
  const answer = item.pressAnswer;
  const t = s.teams.find((t) => t.id === s.userTeamId);
  if (!answer || !t) return {};
  const defend = ['press-md-pos', 'press-slump-back'].includes(answer.choice);
  const title = ['press-md-bold', 'press-ws-bold'].includes(answer.choice);
  if (!defend && !title && answer.choice !== 'press-man-trust') return {};
  const p = t.players.find((p) => p.id === answer.subject);
  return {
    subject: p?.id,
    person: p?.name,
    statement: {
      type: title ? 'contend' : 'roster',
      gm: t.gm.personId,
      coach: defend ? t.coach.personId : undefined,
      season: s.season,
    },
  };
}

function inquiry(
  s: Scene,
  root: Card,
  type: NonNullable<Card['question']>,
  occurred: string,
  topic: string,
  prompt: string,
  subject?: string,
  person?: string
): Card {
  // 일괄 진행 중에는 사건이 먼저 일어나고 취재 요청은 진행이 끝날 때 단장에게 전달된다.
  const date = s.currentDate;
  const deadline = addDaysIso(date, 3);
  return {
    id: 'question/' + type + '/' + root.id,
    parent: root.id,
    question: type,
    kind: 'report',
    topic: 'press',
    source: type === 'trade' ? '다니엘 로웰' : '알렉스 리',
    teams: root.teams,
    scope: s.userTeamId!,
    subject,
    person,
    date,
    deadline,
    headline: '추가 질문 · ' + topic,
    body: root.date + ' 회견에서 ' + root.body + '라고 말씀하셨습니다. ' + prompt,
    basis:
      '공개 발언과 ' +
      occurred +
      ' ' +
      (type === 'exit' ? '시리즈 결과' : type === 'dismiss' ? '감독 해임 공시' : '거래 등록') +
      ' 대조',
  };
}
export function pressQuestions(prev: Scene, s: Scene): Card[] {
  const id = s.userTeamId;
  if (!id || id !== prev.userTeamId || !s.lockerRoom || (s.jobs && s.jobs.people[s.jobs.user]?.club !== id))
    return [];
  if (s.leagueTrades === prev.leagueTrades && s.playoffs === prev.playoffs && s.jobs === prev.jobs) return [];
  const t = s.teams.find((t) => t.id === id);
  if (!t) return [];
  const roots = s.wire.cards.filter(
    (c) =>
      c.statement &&
      c.statement.season === s.season &&
      c.statement.gm === t.gm.personId &&
      c.teams[0] === id &&
      !c.scope
  );
  if (!roots.length) return [];
  const out: Card[] = [];
  // 한 회견에서 감독과 특정 선수를 함께 지지할 수 있다. 당사자와 사안별로 최근 발언만 인용한다.
  const last = (question: NonNullable<Card['question']>, date: string, person?: string) => {
    if (date > s.currentDate) return;
    const root = roots.find(
      (c) =>
        c.date <= date &&
        (question === 'exit'
          ? c.statement!.type === 'contend'
          : c.statement!.type === 'roster' &&
            !!person &&
            (question === 'dismiss' ? c.statement!.coach === person : c.subject === person))
    );
    if (!root || addDaysIso(root.date, question === 'exit' ? 285 : 120) < date) return;
    const asked = (q: Card) => q.parent === root.id && q.question === question;
    if (out.some(asked) || s.wire.cards.some(asked)) return;
    // 이전 구단의 질문은 사라져도 이미 공개한 답변은 복직 후 다시 묻지 않는다.
    if (
      s.wire.cards.some(
        (q) =>
          q.parent === root.id &&
          q.verdict === '답변' &&
          (q.id === 'answer/' + question + '/' + root.id ||
            (q.id === 'answer/' + root.id && q.subject === person))
      )
    )
      return;
    return root;
  };
  if (s.jobs !== prev.jobs && s.jobs) {
    for (const e of s.jobs.events) {
      if (
        e.role !== 'coach' ||
        e.kind !== '해임' ||
        e.club !== id ||
        e.private ||
        !prev.jobs ||
        Number(e.id.split('/').at(-1)) <= prev.jobs.serial
      )
        continue;
      const c = last('dismiss', e.date, e.person);
      const coach = s.jobs.people[e.person];
      if (c && coach) {
        out.push(
          inquiry(
            s,
            c,
            'dismiss',
            e.date,
            coach.name + ' 감독 해임',
            coach.name + ' 감독을 해임하게 된 계기는 무엇인가요?',
            coach.id,
            coach.name
          )
        );
      }
    }
  }
  if (s.leagueTrades !== prev.leagueTrades) {
    const prior = new Set(prev.teams.find((t) => t.id === id)?.players.map((p) => p.id));
    const seen = new Set(prev.leagueTrades.map((t) => t.id));
    for (const trade of s.leagueTrades) {
      if (!trade.teams.includes(id) || seen.has(trade.id)) continue;
      for (const moved of trade.summary) {
        if (moved.teamId === id) continue;
        for (const subject of moved.receivedPlayerIds ?? []) {
          if (!prior.has(subject)) continue;
          const c = last('trade', trade.date, subject);
          if (!c?.person) continue;
          out.push(
            inquiry(
              s,
              c,
              'trade',
              trade.date,
              c.person + ' 이적',
              c.person +
                ' 선수를 ' +
                moved.teamId +
                '에 보낸 이번 결정과 그때의 구상을 어떻게 설명하시겠습니까?',
              subject,
              c.person
            )
          );
        }
      }
    }
  }
  if (s.playoffs && s.playoffs !== prev.playoffs) {
    const loss = s.playoffs.series.find(
      (r) =>
        r.round > 0 &&
        r.winnerId &&
        r.winnerId !== id &&
        [r.highSeedId, r.lowSeedId].includes(id) &&
        !prev.playoffs?.series.find((p) => p.id === r.id)?.winnerId
    );
    if (loss) {
      const d = loss.lastGame?.date ?? s.currentDate,
        c = last('exit', d);
      // 라운드 자동 진행이 끝난 시점부터 사흘간 답할 수 있다.
      if (c)
        out.push(
          inquiry(
            s,
            c,
            'exit',
            d,
            loss.label + ' 탈락',
            d +
              ' ' +
              loss.label +
              '에서 ' +
              loss.winnerId +
              '에 패했습니다. 우승 목표를 이루지 못한 가장 큰 이유는 무엇입니까?'
          )
        );
    }
  }
  return out;
}

// 기존 저장의 단일 질문과 답변은 원래의 ID를 유지한다.
function replyId(c: Card) {
  return c.id === 'question/' + c.parent ? 'answer/' + c.parent : 'answer/' + c.question + '/' + c.parent;
}
export function replyFor(wire: Scene['wire'], c: Card) {
  const id = replyId(c);
  return wire.cards.find((item) => item.id === id && item.parent === c.parent && item.verdict === '답변');
}

type Reply = 'own' | 'explain' | 'hold';
export function optionsFor(c: Card): { id: Reply; label: string; line: string }[] {
  const after = c.question === 'exit',
    coach = c.question === 'dismiss';
  return [
    {
      id: 'own',
      label: '단장 책임 인정',
      line: after
        ? '제 전력 평가가 부족했습니다. 선수나 감독 한 사람의 책임으로 돌리지 않겠습니다.'
        : '당시 제 판단을 바꿨습니다. 구단의 결정을 설명할 책임은 제게 있습니다.',
    },
    {
      id: 'explain',
      label: '결정의 기준 공개',
      line: after
        ? '중요한 경기에서 선택할 수 있는 전술의 폭이 좁았습니다. 선수 구성을 다시 살피겠습니다.'
        : coach
          ? '코칭스태프에 대한 존중은 그대로입니다. 다만 지금 구단에 필요한 지도 방식이 달라졌습니다.'
          : '동료를 신뢰하는 것과 선수단의 조합을 바꾸는 일은 양립할 수 있습니다. 앞으로의 역할 배분을 고려했습니다.',
    },
    {
      id: 'hold',
      label: '세부 답변 유보',
      line: after
        ? '시즌 평가가 먼저입니다. 지금은 개별 책임을 언급하지 않겠습니다.'
        : '관련 당사자를 존중해 내부 논의와 결정의 세부 내용은 공개하지 않겠습니다.',
    },
  ];
}

const cap = (n: number) => Math.max(0, Math.min(100, n));
export function brief(s: Scene, c: Card, answer: Reply): DeskResult {
  const w = s.wire,
    date = s.currentDate,
    id = s.userTeamId;
  const t = s.teams.find((t) => t.id === id),
    lr = s.lockerRoom;
  const root = w.cards.find((v) => v.id === c.parent);
  const opt = optionsFor(c).find((o) => o.id === answer);
  if (
    !id ||
    !t ||
    !lr ||
    !opt ||
    !root?.statement ||
    !c.deadline ||
    !c.question ||
    c.scope !== id ||
    root.statement.gm !== t.gm.personId ||
    (s.jobs && s.jobs.people[s.jobs.user]?.club !== id)
  )
    return { error: '이 질문에 답할 권한이 없습니다.' };
  if (w.handled.includes(c.id) || replyFor(w, c)) return { error: '이미 답변했습니다.' };
  if (c.date > date || c.deadline < date) return { error: '답변 기한을 확인하세요.' };
  const own = answer === 'own',
    detail = answer === 'explain',
    playoffs = c.question === 'exit';
  const late = date === c.deadline;
  const reaction = (own ? 3 : detail ? 2 : -2) - (late ? 1 : 0);
  const mediaSentiment = cap(lr.mediaSentiment + reaction);
  const team = structuredClone(t);
  const topic = c.headline.replace('추가 질문 · ', '');
  const text = topic + ' 관련 공개 답변 · ' + opt.label;
  recordBond(team, ownerId(t), GM, date, text, detail ? 3 : own ? (playoffs ? -2 : 1) : -1, own ? 2 : 0, 0);
  const jobs = s.jobs ? structuredClone(s.jobs) : null;
  if (jobs) {
    jobs.fans = cap(jobs.fans + (own ? (playoffs ? 4 : 2) : detail ? 1 : -2));
    if (c.subject) {
      // 당사자에겐 개별 책임을 묻지 않거나 논의를 비공개로 지켜 준 이력이 남는다.
      rememberPerson(
        jobs,
        c.question === 'trade' ? playerKey(c.subject) : c.subject,
        date,
        text,
        own ? 3 : detail ? -2 : 4
      );
    }
  }
  const response: Card = {
    id: replyId(c),
    parent: root.id,
    source: id + ' 공보실',
    topic: 'press',
    kind: 'official',
    date,
    teams: [id],
    subject: c.subject,
    person: c.person,
    headline: topic + ' · ' + opt.label,
    body: opt.line,
    basis: '구단 서면 발표',
    verdict: '답변',
  };
  const who = contact(w, c.source);
  const wire = extend(
    {
      ...w,
      contacts: { ...w.contacts, [c.source]: { ...who, last: date, affinity: cap(who.affinity + reaction) } },
      handled: [c.id, ...w.handled],
      read: [...new Set([c.id, ...w.read])],
    },
    [response],
    date
  );
  return {
    wire,
    teams: s.teams.map((x) => (x === t ? team : x)),
    jobs,
    lockerRoom: { ...lr, mediaSentiment, mediaTrend: mediaSentiment - lr.mediaSentiment },
    message: '서면 답변을 발표했습니다.',
  };
}
