import { clubText } from './clubFeedback';
import { useState, useRef, useEffect } from 'react';
import {
  Bell,
  Radio,
  Bookmark,
  CheckCheck,
  ChevronRight,
  Star,
  MessagesSquare,
  Clock,
  Newspaper,
  Search,
  LockKeyhole,
  Users,
  CalendarClock,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { agencyOf, agentKey, bond, bondCaption } from '../engine/clubRelations';
import {
  kinds,
  topics,
  channels,
  sourceInfo,
  contact,
  visible,
  remainingCalls,
  nextWireAlert,
  followed,
  related,
  type Card,
} from '../engine/wireModel';
import { optionsFor, replyFor } from '../engine/pressDesk';
import { blockAction, callDate, costOf } from '../engine/newsWire';
import { addDaysIso } from '../utils/format';
import { articleFreeAgent } from './articleMarket';
import './newsDesk.css';

type Slice = 'all' | 'following' | 'own' | 'unread' | 'action' | 'saved';
function Marker({ card: c }: { card: Card }) {
  return (
    <span className="nw-mark" data-kind={c.kind}>
      {kinds[c.kind]}
    </span>
  );
}
function Directory({ show }: { show: (source: string) => void }) {
  const { teams, wire, freeAgents, userTeamId, actOnNews } = useGameStore();
  const t = teams.find((v) => v.id === userTeamId)!;
  const agencies = new Map<string, string[]>();
  for (const p of [...t.players, ...freeAgents]) {
    const agency = agencyOf(p);
    const list = agencies.get(agency) ?? [];
    if (!list.includes(p.name)) list.push(p.name);
    agencies.set(agency, list);
  }
  return (
    <div>
      <p className="nw-muted">
        게임 속 가상 기자와 대리인입니다. 회신·확인·정정은 내가 의뢰한 취재의 누계입니다. 이직 전 건수도
        남지만 전 구단의 비공개 기사는 볼 수 없습니다.
      </p>
      {['기자', '대리인'].map((label, i) => (
        <div key={label}>
          <h3 className="nw-section">
            {label} <small>{i ? '소속 선수와 FA 고객' : '담당 분야와 취재 방식'}</small>
          </h3>
          <div className="nw-directory">
            {(i ? [...agencies.keys()] : Object.keys(channels)).map((source) => {
              const info = sourceInfo(source),
                c = contact(wire, source),
                clients = agencies.get(source);
              const active = wire.sources.includes(source);
              const known = wire.cards.filter((item) => item.source === source && visible(item, t.id));
              return (
                <article key={source} className="nw-box nw-source">
                  <div className="nw-flex">
                    <h3>{source}</h3>
                    <button
                      aria-label={source + ' 구독'}
                      className="nw-chip"
                      aria-pressed={active}
                      onClick={() => actOnNews({ type: 'follow', what: 'sources', id: source })}
                    >
                      <Star size={14} fill={active ? 'currentColor' : 'none'} />
                      {active ? '구독 중' : '구독'}
                    </button>
                  </div>
                  <b>
                    {info.beat} ·{' '}
                    {i
                      ? bondCaption(bond(t, agentKey(source)))
                      : c.affinity >= 56
                        ? '원활한 연락'
                        : c.affinity < 48
                          ? '긴장 관계'
                          : '접촉 초기'}
                  </b>
                  <p>{info.style}</p>
                  <div className="nw-counts">
                    <span>
                      회신 <b>{c.checks}</b>
                    </span>
                    <span>
                      확인 <b>{c.hits}</b>
                    </span>
                    <span>
                      정정·반박 <b>{c.corrections}</b>
                    </span>
                  </div>
                  {clients && (
                    <details>
                      <summary>고객 {clients.length}명</summary>
                      <p>{clients.join(' · ')}</p>
                    </details>
                  )}
                  <button className="nw-link" disabled={!known.length} onClick={() => show(source)}>
                    보도·회신 {known.length}건 <ChevronRight size={13} />
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
function FollowUp({ c }: { c: Card }) {
  const { wire, currentDate, actOnNews } = useGameStore();
  if (!c.question || !c.deadline) return null;
  const answer = replyFor(wire, c);
  return (
    <div className="nw-decisions nw-brief">
      {answer ? (
        <>
          <h4>서면 답변 완료 · {answer.date}</h4>
          <p>{answer.body}</p>
        </>
      ) : c.deadline < currentDate ? (
        <p>답변 기한 종료 · {c.deadline}</p>
      ) : (
        <>
          <div className="nw-flex">
            <h4>담당 기자에게 서면 답변</h4>
            <small>{c.deadline} 마감</small>
          </div>
          <p>답변을 고르면 구단 명의로 즉시 공개됩니다. 기자의 질문은 구단 내부에 남습니다.</p>
          <div className="nw-actions">
            {optionsFor(c).map((o) => (
              <button
                key={o.id}
                id={'nw-brief-' + o.id}
                onClick={() => actOnNews({ type: 'brief', id: c.id, answer: o.id })}
              >
                <b>
                  {o.label}
                  <ArrowRight size={14} />
                </b>
                <small>{o.line}</small>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
function Decisions({ c }: { c: Card }) {
  const game = useGameStore(),
    { wire, userTeamId, actOnNews, currentDate } = game;
  if (!c.lead || !c.deadline) return null;
  const pending = wire.pending.find((v) => v.team === userTeamId && v.root === c.id);
  const answered = blockAction(game, c, 'respond');
  const days = Math.round((Date.parse(c.deadline) - Date.parse(currentDate)) / 86400000);
  if (days < 0 && !pending)
    return (
      <div className="nw-decisions">
        <h4>취재 종료 · {c.deadline}</h4>
        <p>이 제보의 추가 취재와 구단 답변 기한이 지났습니다.</p>
      </div>
    );
  return (
    <section className="nw-decisions">
      <div className="nw-flex">
        <h4>추가 취재</h4>
        <small>
          {days < 0 ? '접수 마감' : days === 0 ? '오늘 마감' : 'D−' + days} · {c.deadline}
        </small>
      </div>
      {pending ? (
        <p className="nw-due">
          <Clock size={15} />
          {pending.due} 회신 예정 · {pending.route === 'cross' ? '교차 취재' : '직접 문의'}
        </p>
      ) : (
        <div className="nw-actions">
          {(['call', 'cross'] as const).map((route) => {
            const blocked = blockAction(game, c, route);
            return (
              <button
                key={route}
                id={'nw-' + route}
                disabled={!!blocked}
                onClick={() => actOnNews({ type: 'ask', route, id: c.id })}
              >
                <b>
                  {route === 'cross' ? '교차 취재' : '직접 문의'} <em>{costOf(route)}회분</em>
                </b>
                <small>{blocked || callDate(game, c, route) + ' 회신 예정'}</small>
              </button>
            );
          })}
        </div>
      )}
      <p>취재 결과는 의뢰 당시 자료를 기준으로 작성합니다. 보고를 기다리는 동안 상황이 바뀔 수 있습니다.</p>
      {answered ? (
        <small>{answered}</small>
      ) : (
        <>
          <h4>
            구단 입장 <small>1회만 선택</small>
          </h4>
          <div className="nw-actions">
            <button
              id="nw-reply-guard"
              onClick={() => actOnNews({ type: 'respond', tone: 'guard', id: c.id })}
            >
              <b>비공개 회신</b>
              <small>제보의 출처를 공개하지 않고 답합니다.</small>
            </button>
            <button
              id="nw-reply-publish"
              onClick={() => actOnNews({ type: 'respond', tone: 'publish', id: c.id })}
            >
              <b>과열 보도 자제 요청</b>
              <small>구단의 입장을 공개하고 확대 해석을 경계합니다.</small>
            </button>
          </div>
        </>
      )}
    </section>
  );
}
interface Navigation {
  openMarket: (id: string) => void;
}

function Article({
  card: c,
  list,
  go,
  openMarket,
}: Navigation & { card: Card; list: Card[]; go: (id: string) => void }) {
  const state = useGameStore();
  const { wire, actOnNews, teams, userTeamId, setActiveTab, openPlayerProfile } = state;
  const root = list.find((item) => item.id === c.parent) ?? c;
  const thread = list.filter((item) => related(item, root.id)).reverse();
  const saved = wire.pinned.includes(c.id);
  const watching = !!c.subject && wire.people.includes(c.subject);
  const team = teams.find((t) => t.id === userTeamId);
  const player =
    c.subject &&
    teams.flatMap((t) => t.players).find((v) => v.id === c.subject || v.rookieMeta?.prospectId === c.subject);
  const fa = !player && articleFreeAgent(c, state);
  const info = Object.hasOwn(channels, c.source) || c.kind === 'agent' ? sourceInfo(c.source) : null;
  const links = {
    game: 'schedule',
    market: 'fa',
    staff: 'office',
    prospect: 'draft',
    trade: 'trade',
    press: 'locker',
    health: 'roster',
    league: 'standings',
  } as const;
  return (
    <article className="nw-box nw-article" id="nw-detail">
      <header className="nw-flex">
        <div className="nw-inline">
          <Marker card={c} />
          <small>
            {topics[c.topic]} · {c.date}
          </small>
        </div>
        <button
          className="nw-chip"
          id="nw-pin"
          aria-pressed={saved}
          onClick={() => actOnNews({ type: 'pin', id: c.id })}
        >
          <Bookmark size={14} fill={saved ? 'currentColor' : 'none'} />
          {saved ? '보관 해제' : '보관'}
        </button>
      </header>
      <h2>{clubText(c.headline)}</h2>
      <div className="nw-byline">
        <b>{c.source}</b>
        <small>
          {c.scope ? (
            <>
              <LockKeyhole size={13} /> {c.scope} 내부 전용
            </>
          ) : (
            '전체 공개'
          )}
        </small>
      </div>
      <p className="nw-body">{clubText(c.body)}</p>
      <div className="nw-basis">
        <b>취재 근거</b>
        <span>{c.basis}</span>
        {info && (
          <>
            <b>출처 성향</b>
            <span>{info.style}</span>
          </>
        )}
        {team && c.kind === 'agent' && (
          <>
            <b>구단 관계</b>
            <span>{bondCaption(bond(team, agentKey(c.source)))}</span>
          </>
        )}
      </div>
      <FollowUp c={c} />
      <div className="nw-subscriptions">
        {c.person && c.subject && (
          <button
            className="nw-chip"
            id="nw-track-person"
            aria-pressed={watching}
            onClick={() => actOnNews({ type: 'follow', what: 'people', id: c.subject! })}
          >
            <Star size={13} fill={watching ? 'currentColor' : 'none'} />
            {c.person} {watching ? '구독 중' : '구독'}
          </button>
        )}
        {c.teams.map((id) => (
          <button
            key={id}
            className="nw-chip"
            aria-pressed={wire.teams.includes(id)}
            onClick={() => actOnNews({ type: 'follow', what: 'teams', id })}
          >
            {id} {wire.teams.includes(id) ? '구독 중' : '구독'}
          </button>
        ))}
        <button
          className="nw-chip"
          aria-pressed={wire.sources.includes(c.source)}
          onClick={() => actOnNews({ type: 'follow', what: 'sources', id: c.source })}
        >
          {wire.sources.includes(c.source) ? '출처 구독 중' : '출처 구독'}
        </button>
      </div>
      {thread.length > 1 && (
        <section className="nw-thread">
          <div className="nw-flex">
            <h4>원문과 후속 보도</h4>
            <small>{thread.length}건</small>
          </div>
          {thread.map((item) => (
            <button key={item.id} aria-pressed={item.id === c.id} onClick={() => go(item.id)}>
              <small>{item.date.slice(5)}</small>
              <strong>{item.id === root.id ? '원문' : (item.verdict ?? kinds[item.kind])}</strong>
              <span>{clubText(item.headline)}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </section>
      )}
      <Decisions c={root} />
      <div className="nw-flex nw-tail">
        {player && (
          <button className="nw-link" onClick={() => openPlayerProfile(player.id)}>
            선수 정보 <ArrowRight size={15} />
          </button>
        )}
        {fa && (
          <button className="nw-link" id="nw-market" onClick={() => openMarket(c.id)}>
            {fa.name} FA 협상 <ArrowRight size={15} />
          </button>
        )}
        {(c.topic !== 'market' || !fa) && (
          <button className="nw-link" onClick={() => setActiveTab(links[c.topic])}>
            {c.topic === 'market' ? '전체 FA 시장' : topics[c.topic] + ' 관련 화면'} <ArrowRight size={15} />
          </button>
        )}
      </div>
    </article>
  );
}

export function NewsDesk({ openMarket }: Navigation) {
  const { wire: w, userTeamId, currentDate, actOnNews, selectedNews, newsArrival, teams } = useGameStore();
  const [mode, view] = useState<'feed' | 'sources'>('feed');
  const [slice, set] = useState<Slice>('all');
  const [topic, narrow] = useState('');
  const [kind, choose] = useState('');
  const [q, search] = useState('');
  const [team, select] = useState('');
  const [amount, limit] = useState(65);
  const ref = useRef<HTMLDivElement>(null);
  const jumpToNotice = useRef(newsArrival === currentDate + '/' + selectedNews);
  useEffect(() => {
    if (!jumpToNotice.current || !matchMedia('(max-width: 940px)').matches) return;
    const frame = requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' }));
    return () => cancelAnimationFrame(frame);
  }, []);
  const alarm = nextWireAlert(w, userTeamId, currentDate);
  const list = w.cards.filter((c) => visible(c, userTeamId));
  const read = new Set(w.read),
    pending = w.pending.filter((a) => a.team === userTeamId).sort((a, b) => a.due.localeCompare(b.due));
  const questions = list
    .filter((c) => c.question && c.deadline && c.deadline >= currentDate && !w.handled.includes(c.id))
    .sort((a, b) => a.deadline!.localeCompare(b.deadline!));
  const unread = list.filter((c) => !read.has(c.id)).length;
  const calls = remainingCalls(w, currentDate);
  const next = w.calls[0] && addDaysIso(w.calls[0].date, 7);
  function clear(key: Slice = 'all') {
    set(key);
    choose('');
    narrow('');
    search('');
    select('');
    limit(65);
    view('feed');
  }
  const filtered = list.filter((c) => {
    if ((kind && kind !== c.kind) || (topic && topic !== c.topic) || (team && !c.teams.includes(team)))
      return false;
    if (
      q &&
      ![c.source, clubText(c.headline), c.person, clubText(c.body)]
        .join(' ')
        .toLowerCase()
        .includes(q.trim().toLowerCase())
    )
      return false;
    if (slice === 'following') return followed(w, c);
    if (slice === 'own') return !!c.scope || c.teams.includes(userTeamId ?? '');
    if (slice === 'unread') return !read.has(c.id) || c.id === selectedNews;
    if (slice === 'action')
      return questions.includes(c) || !!(c.lead && c.deadline && c.deadline >= currentDate);
    if (slice === 'saved') return w.pinned.includes(c.id);
    return true;
  });
  const current = filtered.find((c) => c.id === selectedNews) ?? filtered[0];
  const go = (id: string, reset = true) => {
    if (reset) clear();
    actOnNews({ type: 'open', id });
    if (matchMedia('(max-width: 940px)').matches)
      requestAnimationFrame(() => ref.current?.scrollIntoView({ block: 'start' }));
  };
  const controls = [
    ['all', '전체'],
    ['following', '구독'],
    ['own', '우리 구단'],
    ['action', '취재 대상'],
    ['unread', '미열람 ' + unread],
    ['saved', '보관함'],
  ] as const;
  return (
    <div className="nw" id="news-desk">
      <header className="nw-header">
        <div>
          <div className="nw-caption">
            <Radio size={16} /> {currentDate.replaceAll('-', '.')}　·　리그 소식
          </div>
          <h1>뉴스·정보망</h1>
        </div>
        <div className="nw-switch">
          <button id="nw-feed" aria-pressed={mode === 'feed'} onClick={() => view('feed')}>
            <Newspaper size={16} />
            속보
          </button>
          <button id="nw-contacts" aria-pressed={mode === 'sources'} onClick={() => view('sources')}>
            <Users size={16} />
            기자·대리인
          </button>
        </div>
      </header>
      <div className="nw-band">
        <div>
          <MessagesSquare size={16} />
          <span>취재 여력</span>
          <b>{calls} / 3</b>
          <span className="nw-dots">
            {[1, 2, 3].map((v) => (
              <i key={v} data-active={calls >= v} />
            ))}
          </span>
        </div>
        <small>{next ? next + '부터 사용분 복구' : '사용한 만큼 7일 뒤 복구'}</small>
        {!!questions.length && (
          <button id="nw-questions" className="nw-link" onClick={() => go(questions[0].id)}>
            서면 질문 {questions.length}건 · {questions[0].deadline} 마감 <ChevronRight size={15} />
          </button>
        )}
        <div className="nw-pending">
          <CalendarClock size={16} />
          {pending.length ? (
            <button className="nw-link" id="nw-pending" onClick={() => go(pending[0].root)}>
              취재 {pending.length}건 · {pending[0].due} 회신 예정 <ChevronRight size={15} />
            </button>
          ) : (
            <span>대기 중인 취재 없음</span>
          )}
        </div>
        <div className="nw-reminder">
          <button
            type="button"
            id="nw-alert"
            aria-pressed={!!w.stopOnNews}
            aria-describedby="nw-alert-info"
            onClick={() => actOnNews({ type: 'remind', enabled: !w.stopOnNews })}
          >
            <Bell size={15} aria-hidden /> 뉴스에서 멈춤 <b>{w.stopOnNews ? '켜짐' : '꺼짐'}</b>
          </button>
          <small id="nw-alert-info">
            정규시즌·플레이오프·7월 FA 진행 중 취재 회신일과 서면 답변 마감 전날에 기사를 엽니다.
          </small>
          {alarm && (
            <span id="nw-alert-date">
              {alarm.date} 정지 예정 · {alarm.reason === '내일 답변 마감' ? '답변 마감 전날' : '취재 회신'}
            </span>
          )}
        </div>
      </div>
      {questions.length > 1 && (
        <section id="nw-brief-list" aria-label="답변 대기 중인 질문">
          {questions.map((entry) => (
            <button
              key={entry.id}
              type="button"
              data-issue={entry.question}
              aria-pressed={mode === 'feed' && current?.id === entry.id}
              onClick={() => go(entry.id)}
            >
              <span>
                <small>{entry.source} 기자</small>
                <b>{clubText(entry.headline.replace(/^추가 질문 · /, ''))}</b>
              </span>
              <time dateTime={entry.deadline}>{entry.deadline!.slice(5)} 마감</time>
              <ChevronRight size={15} aria-hidden />
            </button>
          ))}
        </section>
      )}
      {mode === 'sources' ? (
        <Directory
          show={(source) => {
            clear();
            search(source);
          }}
        />
      ) : (
        <>
          <div className="nw-tabs">
            {controls.map(([key, title]) => (
              <button key={key} aria-pressed={slice === key} onClick={() => clear(key)}>
                {title}
              </button>
            ))}
            <button id="nw-read" onClick={() => actOnNews({ type: 'caughtUp' })}>
              <CheckCheck size={14} /> 모두 읽음
            </button>
          </div>
          <div className="nw-grid">
            <div className="nw-box nw-left">
              <div className="nw-query">
                <Search size={15} />
                <input
                  type="search"
                  value={q}
                  aria-label="기사 검색"
                  onChange={(e) => search(e.target.value)}
                  placeholder="선수·출처·기사 검색"
                />
              </div>
              <div className="nw-filters">
                <select
                  id="nw-kind"
                  aria-label="출처 유형"
                  value={kind}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">모든 유형</option>
                  {Object.entries(kinds).map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
                <select
                  id="nw-topic"
                  aria-label="보도 분야"
                  value={topic}
                  onChange={(e) => narrow(e.target.value)}
                >
                  <option value="">모든 분야</option>
                  {Object.entries(topics).map(([key, name]) => (
                    <option key={key} value={key}>
                      {name}
                    </option>
                  ))}
                </select>
                <select aria-label="관계 구단" value={team} onChange={(e) => select(e.target.value)}>
                  <option value="">전 구단</option>
                  {teams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.abbr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="nw-scroll">
                {filtered.slice(0, amount).map((c) => (
                  <button
                    className="nw-card"
                    data-kind={c.kind}
                    key={c.id}
                    aria-pressed={current?.id === c.id}
                    data-read={read.has(c.id)}
                    onClick={() => go(c.id, false)}
                  >
                    <div className="nw-flex">
                      <div className="nw-inline">
                        <Marker card={c} />
                        {c.scope && <LockKeyhole size={12} />}
                        <small>{c.source}</small>
                      </div>
                      <small>{c.date.slice(5)}</small>
                    </div>
                    <b>{clubText(c.headline)}</b>
                    <div className="nw-inline">
                      <small>
                        {topics[c.topic]}　{c.teams.join(' · ')}
                      </small>
                      {w.pinned.includes(c.id) && <Bookmark size={11} />}
                      {c.parent && <small>후속 보도</small>}
                      {(c.lead || questions.includes(c)) && c.deadline && c.deadline >= currentDate && (
                        <em>{c.deadline.slice(5)} 마감</em>
                      )}
                    </div>
                  </button>
                ))}
                {amount < filtered.length && (
                  <button className="nw-link" onClick={() => limit(amount + 65)}>
                    이전 기사 더 보기 <ChevronDown size={14} />
                  </button>
                )}
                {!filtered.length && (
                  <p className="nw-empty">
                    조건에 맞는 기사가 없습니다.{' '}
                    <button className="nw-link" onClick={() => clear()}>
                      필터 초기화
                    </button>
                  </p>
                )}
              </div>
            </div>
            <div ref={ref} className="nw-preview">
              {current ? (
                <Article card={current} list={list} go={go} openMarket={openMarket} />
              ) : (
                <p className="nw-box nw-empty">기사를 고르면 출처와 후속 보도를 확인할 수 있습니다.</p>
              )}
            </div>
          </div>
        </>
      )}
      <small>
        가상 리그에서 실제로 진행된 경기와 운영 기록을 사용합니다. 미확인 제보와 전망은 거래에 반영되지
        않습니다.
      </small>
    </div>
  );
}
