import { useState } from 'react';
import {
  MessageCircle,
  Users,
  UserRound,
  MessagesSquare,
  ClipboardCheck,
  Send,
  ArrowLeftRight,
  Handshake,
  History,
  CheckCircle2,
  UserRoundCog,
  BriefcaseBusiness,
  HeartPulse,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMillions } from '../utils/format';
import type { Team, TrainingFocus } from '../types/game';
import {
  blankRelations,
  bond,
  bondCaption,
  bondDetail,
  commitments,
  focuses,
  GM,
  learners,
  pactStatus,
  pactTarget,
  pactText,
  peopleOf,
  trainees,
  type ClubPact,
  type ClubPerson,
  type PactKind,
  type ClubMove,
} from '../engine/clubRelations';
import { ownerLine } from '../engine/fiscal';
import { book } from '../engine/financeBook';
import './clubRoom.css';

const icons = {
  owner: BriefcaseBusiness,
  coach: UserRoundCog,
  staff: HeartPulse,
  player: UserRound,
  agent: Handshake,
};
const roles = {
  all: '전체',
  owner: '구단주',
  coach: '감독',
  staff: '직원',
  player: '선수',
  agent: '대리인',
} as const;
const goals = {
  budget: '급여 증액',
  tax: '사치세 관리',
  wins: '승수 목표',
  minutes: '출전 기회',
  health: '부하 관리',
  development: '유망주 기용',
  mentor: '멘토링',
};
const tabs = { talk: '개별 면담', promise: '약속 관리', links: '관계 기록' };
const question = {
  owner: '올해 예산은 어떤가요?',
  coach: '어린 선수의 출전 계획은요?',
  staff: '훈련 계획은 어떻게 잡을까요?',
  agent: '계약에서 무엇이 중요한가요?',
  player: '지금 역할은 어떤가요?',
};
const moods = (s: string) =>
  s === '경계' || s === '갈등 고조' ? 'cr-warn' : s === '탐색 중' ? '' : 'cr-mint';
const steps = (p: ClubPact) =>
  p.kind === 'tax' && p.status === 'open'
    ? '8경기 후 판정'
    : p.kind === 'tax'
      ? p.status === 'kept'
        ? '준수'
        : '종료'
      : '달성 ' +
        p.success +
        (p.kind === 'wins' || p.kind === 'budget' ? '승' : '회') +
        ' · 목표 ' +
        pactTarget[p.kind] +
        (p.kind === 'wins' || p.kind === 'budget' ? '승' : '회');
function Pact({ p }: { p: ClubPact }) {
  return (
    <div className="cr-progress">
      <div className="cr-line">
        <b>{pactText[p.kind]}</b>
        <span className="cr-gold">{steps(p)}</span>
      </div>
      {p.playerName && p.kind !== 'minutes' && (
        <span>
          {p.playerName}　{p.focus && focuses[p.focus]}
        </span>
      )}
      <div aria-label={'평가 ' + p.games + '경기'} className="cr-track">
        {Array.from({ length: 8 }, (_, i) => (
          <i
            key={i}
            title={
              i +
              1 +
              '차전 · ' +
              (p.checks?.[i] === undefined
                ? i < p.games
                  ? '평가 중'
                  : '대기'
                : p.checks[i]
                  ? '달성'
                  : '미달')
            }
            className={
              i < p.games ? (p.checks?.[i] === undefined ? p.status : p.checks[i] ? 'kept' : 'broken') : ''
            }
          />
        ))}
      </div>
      <small>
        평가 {p.games} / 8경기　·　부상 제외 {p.skipped}경기
      </small>
      {p.reason && (
        <div>
          {p.closed}　{p.reason}
        </div>
      )}
    </div>
  );
}
function Name({ person }: { person: ClubPerson }) {
  const Icon = icons[person.role];
  return (
    <>
      <i className={'cr-icon cr-' + person.role}>
        <Icon size={18} />
      </i>
      <span>
        <b>{person.name}</b>
        <small>{person.title}</small>
      </span>
    </>
  );
}

type Context = { person: ClubPerson; team: Team; busy: boolean; send: (m: ClubMove) => Promise<boolean> };
function Agreement({ person, team, busy, send }: Context) {
  const { currentDate, cba, frontOffice } = useGameStore();
  const prev = team.people?.pacts.find((v) => v.status === 'open' && v.person === person.id);
  const approved = book(team).approvedPayroll ?? ownerLine(frontOffice?.ownerArchetype, cba);
  const kinds = commitments(person).filter((k) => k !== 'budget' || approved < cba.secondApron);
  const [selected, select] = useState<PactKind>();
  const kind = selected && kinds.includes(selected) ? selected : kinds[0];
  const [pick, choose] = useState('');
  const [focus, train] = useState<TrainingFocus>('shooting');
  const players =
    kind === 'mentor' && person.player
      ? trainees(team, person.player)
      : kind === 'development'
        ? learners(team)
        : kind === 'health'
          ? team.players
          : [];
  const target = players.find((p) => p.id === pick) ?? players[0];
  const requires = ['mentor', 'development', 'health'].includes(kind);
  const full = team.wins + team.losses > 74;
  return (
    <section className="cr-card cr-stack" id="cr-pact">
      <h3>
        <ClipboardCheck size={17} /> {prev ? '진행 중인 약속' : '새 약속'}
      </h3>
      {person.role === 'owner' && (
        <div className="cr-line cr-budget">
          <small>구단주 목표 급여</small>
          <b>{formatMillions(approved)}</b>
        </div>
      )}
      {prev ? (
        <Pact p={prev} />
      ) : !kinds.length ? (
        <p>
          {person.specialty === 'scout'
            ? '출장 일정과 관찰 대상은 드래프트 화면의 스카우팅 메뉴에서 변경할 수 있습니다.'
            : '대리인은 담당 선수의 약속 결과를 기억합니다. 계약 조건은 재정 화면에서 제시할 수 있습니다.'}
        </p>
      ) : (
        <>
          <div className="cr-row">
            {kinds.map((k) => (
              <button key={k} id={'cr-kind-' + k} aria-pressed={kind === k} onClick={() => select(k)}>
                {goals[k]}
              </button>
            ))}
          </div>
          <b>{pactText[kind]}</b>
          {kind === 'budget' && (
            <p>
              승인되면 목표 급여가{' '}
              {formatMillions(Math.min(cba.secondApron, Math.round(approved + cba.salaryCap * 0.05)))}로
              오릅니다. 약속을 어기면 증액이 취소됩니다. CBA 한도는 그대로입니다.
            </p>
          )}
          {requires && (
            <label>
              대상 선수
              <select
                id="cr-trainee"
                disabled={!target}
                value={target?.id ?? ''}
                onChange={(e) => choose(e.target.value)}
              >
                {!players.length && <option value="">조건을 충족하는 선수 없음</option>}
                {players.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.age}세 · {p.pos} {p.gLeagueAssigned ? '· G리그' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
          {kind === 'mentor' && (
            <>
              <label>
                공동 훈련
                <select id="cr-focus" value={focus} onChange={(e) => train(e.target.value as TrainingFocus)}>
                  {Object.entries(focuses).map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
              <small>
                같은 포지션을 소화하는 24세 이하 선수 중 나이 차 7세, 종합 능력 차 10 이상이 대상입니다. 두
                선수 모두 1군에 있어야 공동 훈련을 합니다.
              </small>
            </>
          )}
          <small>
            {full
              ? '정규시즌 잔여 경기가 부족합니다.'
              : '개인 약속은 부상 경기를 제외합니다. 이적·교체·철회로 중단된 약속은 불이행으로 남습니다.'}
          </small>
          <button
            id="cr-commit"
            disabled={busy || full || (requires && !target)}
            className="cr-primary"
            onClick={() =>
              void send({
                action: 'commit',
                who: person.id,
                kind,
                player: target?.id,
                focus: kind === 'mentor' ? focus : undefined,
              })
            }
          >
            <Handshake size={16} />
            {kind === 'budget' ? '예산 증액 요청' : '약속 확정'}
          </button>
          <small>{currentDate} 기준　·　동시 진행 최대 4건</small>
        </>
      )}
    </section>
  );
}

function Conversation({ person, team, busy, send, people }: { people: ClubPerson[] } & Context) {
  const [questionText, type] = useState('');
  const [other, setOther] = useState('');
  const { currentDate } = useGameStore();
  const m = team.people ?? blankRelations();
  const id = person.id;
  const to =
    people.find((q) => q.id === other && q.id !== id) ??
    people.find((q) => q.role === 'coach' && q.id !== id) ??
    people[0];
  const lines = m.talks[id] ?? [];
  const tag = bondCaption(bond(team, id));
  const request = m.cooldowns['meet/' + id];
  const next = m.cooldowns['med/' + [id, to.id].sort().join('/')];
  const ask = async (text: string) => {
    if (await send({ action: 'ask', who: id, text })) type('');
  };
  const questions = [
    person.specialty === 'scout' ? '출장 계획은요?' : question[person.role],
    '관계에서 걱정되는 점은요?',
    '약속을 점검해 볼까요?',
  ];
  return (
    <>
      <section id="cr-visit" className="cr-card cr-stack">
        <div className="cr-line">
          <div className="cr-profile">
            <Name person={person} />
          </div>
          <strong className={moods(tag)}>{tag}</strong>
        </div>
        <p>{person.priority}</p>
        <div className="cr-tags">
          {bondDetail(bond(team, id)).map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="cr-chat">
          <h3>
            <MessageCircle size={17} /> 면담실　<small>게임 내 상황과 주제에 따라 답변합니다.</small>
          </h3>
          {lines.length ? (
            <div aria-live="polite">
              <small>
                {lines[0].date}　·　{lines[0].said}
              </small>
              <blockquote>{lines[0].reply}</blockquote>
            </div>
          ) : (
            <p>아래 주제를 선택하거나 직접 질문하세요. 대화 내용은 다음 면담에도 남습니다.</p>
          )}
          {lines.length > 1 && (
            <details>
              <summary>
                <History size={14} /> 이전 대화 {lines.length - 1}건
              </summary>
              <div className="cr-past">
                {lines.slice(1).map((v, i) => (
                  <div key={i}>
                    <small>
                      {v.date}　{v.said}
                    </small>
                    <p>{v.reply}</p>
                  </div>
                ))}
              </div>
            </details>
          )}
          <div className="cr-row">
            {questions.map((text, i) => (
              <button key={i} id={'cr-topic-' + i} disabled={busy} onClick={() => void ask(text)}>
                {text}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(questionText);
            }}
          >
            <input
              aria-label="면담 질문"
              id="cr-text"
              value={questionText}
              onChange={(e) => type(e.target.value)}
              maxLength={180}
              placeholder="역할, 계약, 관계, 목표, 약속을 물어보세요"
            />
            <button
              disabled={busy || !questionText.trim()}
              className="cr-primary"
              id="cr-send"
              aria-label="질문 전송"
            >
              <Send size={15} />
            </button>
          </form>
        </div>
        <div className="cr-line">
          <b>면담 대응</b>
          <div className="cr-row">
            {(['listen', 'defend', 'challenge'] as const).map((a, i) => (
              <button
                key={a}
                id={'cr-' + a}
                onClick={() => void send({ action: a, who: id })}
                disabled={busy || request > currentDate}
              >
                {['경청하기', '지지하기', '성과 요구'][i]}
              </button>
            ))}
          </div>
        </div>
        <small>
          {request > currentDate
            ? request + '부터 다음 대응 가능'
            : '한 번 대응하면 14일 뒤 다시 선택할 수 있습니다.'}
        </small>
      </section>
      <aside className="cr-stack">
        <Agreement person={person} team={team} busy={busy} send={send} />
        <section id="cr-pair" className="cr-stack cr-card">
          <h3>
            <ArrowLeftRight size={17} />
            동석 면담
          </h3>
          <select
            id="cr-other"
            aria-label="동석할 인물"
            value={to.id}
            onChange={(e) => setOther(e.target.value)}
          >
            {people
              .filter((q) => q.id !== id)
              .map((q) => (
                <option key={q.id} value={q.id}>
                  {q.name} · {q.title}
                </option>
              ))}
          </select>
          {[
            [person, to],
            [to, person],
          ].map(([a, b]) => {
            const label = bondCaption(bond(team, a.id, b.id));
            return (
              <div key={a.id} className="cr-line">
                <span>{a.name}의 태도</span>
                <b className={moods(label)}>{label}</b>
              </div>
            );
          })}
          <button
            id="cr-mediate"
            disabled={busy || next > currentDate}
            onClick={() => void send({ action: 'mediate', who: id, other: to.id })}
          >
            <Users size={15} /> {next > currentDate ? next + '부터 다시 동석 가능' : '두 사람의 의견 조율'}
          </button>
        </section>
      </aside>
    </>
  );
}

export function ClubRoom({ team }: { team: Team }) {
  const { frontOffice, currentDate, clubMove, offseason, playoffs, scouting } = useGameStore();
  const m = team.people ?? blankRelations();
  const people = peopleOf(team, frontOffice, scouting);
  const [tab, go] = useState<keyof typeof tabs>('talk');
  const [who, pick] = useState('');
  const [role, filter] = useState<keyof typeof roles>('all');
  const [confirm, toggle] = useState('');
  const [busy, lock] = useState(false);
  const [only, limit] = useState(false);
  const person = people.find((q) => q.id === who) ?? people[0];
  const waiting = people.filter((p) => m.talks[p.id]?.[0].key === 'request');
  const directory = role === 'all' ? people : people.filter((p) => p.role === role);
  const active = m.pacts.filter((v) => v.status === 'open');
  const kept = m.pacts.filter((v) => v.status === 'kept').length;
  const broken = m.pacts.filter((v) => v.status === 'broken').length;
  const name = (id: string) =>
    people.find((v) => v.id === id)?.name ??
    m.names[id] ??
    (id === GM ? '단장' : id.split('/').slice(1).join('/'));
  const readOnly = Boolean(offseason || playoffs);
  const send = async (move: ClubMove) => {
    if (busy || readOnly) return false;
    lock(true);
    toggle('');
    try {
      return await clubMove(move);
    } finally {
      lock(false);
    }
  };
  const visit = (id: string) => {
    filter('all');
    pick(id);
    go('talk');
    toggle('');
  };
  const notes = m.notes.filter((n) => !only || [n.from, n.to].includes(person.id));
  return (
    <div id="cr-room">
      <header className="cr-head">
        <div>
          <h2>
            <Users size={21} /> 구단 관계
          </h2>
          <small>
            {currentDate}　·　진행 {active.length}건　·　이행 {kept}건　·　불이행 {broken}건
          </small>
        </div>
        <nav>
          {(Object.keys(tabs) as (keyof typeof tabs)[]).map((k, i) => {
            const Icon = [MessagesSquare, ClipboardCheck, History][i];
            return (
              <button
                key={k}
                id={'cr-tab-' + k}
                aria-pressed={tab === k}
                onClick={() => {
                  go(k);
                  toggle('');
                }}
              >
                <Icon size={15} />
                {tabs[k]}
                {k === 'promise' && active.length > 0 ? ' ' + active.length : ''}
              </button>
            );
          })}
        </nav>
      </header>
      {readOnly && (
        <p className="cr-muted">정규시즌이 종료됐습니다. 다음 캠프에서 다시 면담할 수 있습니다.</p>
      )}
      {waiting.length > 0 && (
        <div className="cr-row">
          <b className="cr-gold">면담 요청</b>
          {waiting.map((v) => (
            <button key={v.id} onClick={() => visit(v.id)}>
              {v.name}
            </button>
          ))}
        </div>
      )}
      {tab === 'talk' && (
        <div className="cr-room-grid">
          <section className="cr-card cr-directory">
            <div className="cr-line">
              <h3>구단 명단</h3>
              <small>{directory.length}명</small>
            </div>
            <select
              id="cr-role"
              aria-label="직책 필터"
              value={role}
              onChange={(e) => {
                const v = e.target.value as keyof typeof roles;
                filter(v);
                if (v !== 'all' && v !== person.role) pick(people.find((q) => q.role === v)?.id ?? '');
              }}
            >
              {Object.entries(roles).map(([k, n]) => (
                <option key={k} value={k}>
                  {n}
                </option>
              ))}
            </select>
            <div className="cr-directory-list">
              {directory.map((v) => (
                <button
                  className="cr-profile"
                  key={v.id}
                  data-who={v.id}
                  data-mentor={!!v.player && trainees(team, v.player).length > 0}
                  data-role={v.role}
                  aria-pressed={person.id === v.id}
                  onClick={() => pick(v.id)}
                >
                  <Name person={v} />
                  {active.some((q) => q.person === v.id) && <CheckCircle2 size={13} className="cr-mint" />}
                </button>
              ))}
            </div>
          </section>
          <Conversation
            key={person.id}
            person={person}
            team={team}
            send={send}
            busy={busy || readOnly}
            people={people}
          />
        </div>
      )}
      {tab === 'promise' && (
        <section className="cr-stack" id="cr-ledger">
          <div className="cr-line">
            <h3>약속 이행 기록</h3>
            <small>진행 중 {active.length} / 4　·　정규시즌 경기 기준</small>
          </div>
          {!m.pacts.length && (
            <div className="cr-card">
              <b>아직 약속이 없습니다.</b>
              <p>면담에서 출전 시간, 승수 또는 공동 훈련 목표를 합의하면 경기마다 여기에 기록됩니다.</p>
            </div>
          )}
          <div className="cr-pacts">
            {[...active, ...m.pacts.filter((v) => v.status !== 'open')].map((p) => (
              <article className="cr-card cr-stack" key={p.id} data-status={p.status}>
                <div className="cr-line">
                  <small>
                    {p.date}　·　{goals[p.kind]}
                  </small>
                  <strong
                    className={p.status === 'broken' ? 'cr-warn' : p.status === 'expired' ? '' : 'cr-mint'}
                  >
                    {pactStatus[p.status]}
                  </strong>
                </div>
                <h3>{p.personName}</h3>
                <Pact p={p} />
                <div className="cr-row">
                  {people.some((v) => v.id === p.person) && (
                    <button onClick={() => visit(p.person)}>면담 기록</button>
                  )}
                  {p.status === 'open' && (
                    <button
                      className="cr-warn"
                      disabled={busy || readOnly}
                      onClick={() => {
                        if (confirm !== p.id) toggle(p.id);
                        else void send({ action: 'withdraw', who: p.person, id: p.id });
                      }}
                    >
                      {confirm === p.id ? '불이행 처리 확정' : '약속 철회'}
                    </button>
                  )}
                  {confirm === p.id && <button onClick={() => toggle('')}>취소</button>}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
      {tab === 'links' && (
        <section className="cr-card cr-stack" id="cr-log">
          <div className="cr-line">
            <h3>
              <History size={17} /> 함께 내린 결정
            </h3>
            <div className="cr-row">
              <select
                aria-label="관계 기록 대상"
                value={only ? person.id : ''}
                onChange={(e) => {
                  limit(!!e.target.value);
                  if (e.target.value) pick(e.target.value);
                }}
              >
                <option value="">모든 인물</option>
                {people.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {!notes.length && <p>면담, 약속 이행, 기용 갈등, 구단주 평가가 쌓이면 여기에 표시됩니다.</p>}
          {notes.map((n, i) => (
            <div key={i} className={'cr-note cr-' + n.kind}>
              <small>{n.date}</small>
              <div>
                {[n.from, n.to].map((id) =>
                  people.some((p) => p.id === id) ? (
                    <button key={id} onClick={() => visit(id)}>
                      {name(id)}
                    </button>
                  ) : (
                    <span key={id}>{name(id)}</span>
                  )
                )}
              </div>
              <span>{n.summary}</span>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
