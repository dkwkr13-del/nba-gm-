import { useState, type ReactNode } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  FileSignature,
  History,
  MessagesSquare,
  Save,
  Shield,
  UserRound,
} from 'lucide-react';
import { useGameStore, type GameStore } from '../store/gameStore';
import {
  currentEmployer,
  jobSummary,
  openings,
  coachSpend,
  youthTarget,
  type CareerMove,
} from '../engine/employment';
import {
  activeGM,
  eventName,
  available,
  coachCost,
  memoryStrength,
  type Employment,
  type Executive,
} from '../engine/personnel';
import { formatMillions as money } from '../utils/format';
import { publicOpenings } from '../engine/jobPreview';
import { JobComparison } from './JobComparison';
import './careerDesk.css';

type Panel = 'profile' | 'coach' | 'jobs' | 'network' | 'history';
type Decision = { move: CareerMove; title: string; detail: string };
type Confirm = (choice: Decision) => void;
const role = (person: Executive) => (person.role === 'gm' ? '단장' : '감독');
const status = (person: Executive) => person.club ?? (person.retired ? '은퇴' : '자유 신분');
const strength = (n: number) =>
  n > 9 ? '오랜 신뢰' : n > 0 ? '우호적' : n < -7 ? '갈등이 남음' : n < 0 ? '거리감' : '첫 만남';
const hint = (value: number) =>
  value >= 79 ? '높은 평가' : value >= 60 ? '안정적' : value >= 42 ? '관망세' : '반등 필요';
const cash = (input: number) => Math.round(input * 1000000);

function Heading({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="cr-heading">
      <span>{label}</span>
      <h3>{children}</h3>
    </div>
  );
}

function Terms({ p }: { p: Executive }) {
  return (
    <div className="cr-terms">
      {p.terms.length === 0 && <p>기록된 재임 이력이 없습니다.</p>}
      {p.terms
        .slice()
        .reverse()
        .map((v, i) => (
          <div className="cr-term" key={i}>
            <b>{v.club}</b>
            <div>
              <div className="cr-line">
                <strong>
                  {v.start} ~ {v.end ?? '재직 중'}
                </strong>
                <span>
                  {v.wins}승 {v.losses}패 · 우승 {v.titles}회
                </span>
              </div>
              <p>
                취임 당시 {v.years}년 · 연 {money(v.salary)}
                {p.role === 'gm'
                  ? ' · 거래 ' + v.deals + '건 · 지명 ' + v.picks + '명 · 육성 ' + v.developed + '건'
                  : ''}
              </p>
              {v.reason && <p className="cr-amber">{v.reason}</p>}
            </div>
          </div>
        ))}
    </div>
  );
}

function Stats({ p }: { p: Executive }) {
  const sum = jobSummary(p);
  return (
    <dl className="cr-stats">
      {(
        [
          ['통산 승패', sum.wins + ' – ' + sum.losses],
          ['우승', sum.titles + '회'],
          ['트레이드', sum.deals + '건'],
          ['지명', sum.picks + '명'],
          ['유망주 성장', sum.developed + '건'],
        ] as const
      ).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
function GrowthLedger({ s, j }: { s: GameStore; j: Employment }) {
  const [selected, setSelected] = useState('');
  const [who, setWho] = useState('me');
  const years = s.seasonHistory.filter((h) => h.growth);
  const record = years.find((h) => h.season === selected) ?? years[0];
  if (!record?.growth) return null;
  const me = activeGM(j);
  const target = youthTarget(record.growth.length, s.teams.length);
  const rows = record.growth
    .filter((p) => who === 'league' || (who === 'club' ? p.club === me.club : p.gm === me.id))
    .sort(
      (a, b) => b.after - b.before - (a.after - a.before) || b.after - a.after || a.club.localeCompare(b.club)
    );
  return (
    <details id="cr-youth" className="cr-growth">
      <summary>선수별 성장 기록</summary>
      <div className="cr-line">
        <div className="cr-options">
          <select aria-label="결산 시즌" value={record.season} onChange={(e) => setSelected(e.target.value)}>
            {years.map((h) => (
              <option key={h.season}>{h.season}</option>
            ))}
          </select>
          <select
            aria-label="성장 기록 범위"
            id="cr-youth-who"
            value={who}
            onChange={(e) => setWho(e.target.value)}
          >
            <option value="me">내가 결산한 선수</option>
            {me.club && <option value="club">현재 구단 · {me.club}</option>}
            <option value="league">리그 전체</option>
          </select>
        </div>
        <b aria-live="polite">{rows.length}명</b>
      </div>
      <p className="cr-muted">
        6월 말에 25세 이하로 OVR이 2점 이상 오른 선수입니다. 이적 뒤에도 실적은 결산 당시 단장에게 남습니다.
        같은 선수도 시즌마다 1건씩 셉니다. 이번 시즌은 구단 평균을 넘는 {target}명부터 단장 평판이 오릅니다.
      </p>
      {rows.length ? (
        <ol aria-label="성장한 선수" tabIndex={0}>
          {rows.map((p) => (
            <li key={p.id} data-player={p.id} className="cr-youth-row">
              <div>
                <strong>{p.name}</strong> <small>{p.age}세</small>
                <p>
                  {p.club} · {p.gm ? '당시 단장 ' + (j.people[p.gm]?.name ?? '미확인') : '단장 공석'}
                  {p.gm === me.id ? ' (나)' : ''}
                </p>
              </div>
              <div>
                <span>
                  OVR {p.before} → {p.after}
                </span>{' '}
                <b>+{p.after - p.before}</b>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p>이 범위에서 성장 기준을 채운 선수가 없습니다.</p>
      )}
    </details>
  );
}

function Profile({
  s,
  j,
  confirm,
  pick,
}: {
  s: GameStore;
  j: Employment;
  confirm: Confirm;
  pick: (tab: Panel) => void;
}) {
  const me = activeGM(j),
    club = me.club,
    personal = j.mode === 'career';
  const until = j.breakUntil && j.breakUntil > s.currentDate ? j.breakUntil : undefined;
  const events = j.events.filter((v) => v.person === me.id && !v.private);
  const offers = j.offers;
  return (
    <>
      <Stats p={me} />
      <GrowthLedger s={s} j={j} />
      <div className="cr-columns">
        <section className="cr-box">
          <Heading label="CAREER">재임 기록</Heading>
          <Terms p={me} />
          <p className="cr-muted">
            승패는 정규시즌 기준입니다. 6월 말에 종합 능력이 2점 이상 오른 25세 이하 선수를 결산 당시 단장의
            실적으로 기록합니다.
          </p>
        </section>
        <section className="cr-box">
          <Heading label={personal ? 'MY OFFICE' : 'FRANCHISE'}>
            {personal ? '거취와 계약' : '고정 구단'}
          </Heading>
          {!personal && (
            <p>구단 운영을 계속 맡습니다. 감독 인사와 리그 내 단장들의 이동은 아래에서 확인할 수 있습니다.</p>
          )}
          {club && (
            <div className="cr-brief">
              <strong>{s.frontOffice?.ownerName} 구단주</strong>
              <p>
                {(s.frontOffice?.gmTrust ?? 0) >= 60
                  ? '운영 계획을 지지합니다. 구단 목표를 차근차근 진행해 주세요.'
                  : (s.frontOffice?.gmTrust ?? 0) >= 40
                    ? '다음 평가까지 목표 달성에서 진전을 보여 주세요.'
                    : '최근 성과와 예산 집행이 걱정됩니다. 현재 운영진의 거취를 검토하겠습니다.'}
              </p>
              <p>
                팬 여론 · {hint(j.fans)}　동료 평가 · {hint(me.reputation)}
              </p>
            </div>
          )}
          {j.pendingClub && <p className="cr-mint">{j.pendingClub.team} 부임 확정 · 10월 캠프 시작일</p>}
          {until && <p>구직 휴식 중 · {until} 복귀 예정</p>}
          {personal && club && me.years === 1 && !j.pendingClub && (
            <button
              className="cr-action"
              onClick={() =>
                confirm({
                  move: { type: 'renew' },
                  title: '계약을 2년 연장할까요?',
                  detail: '구단주가 동의하면 연봉이 약 8% 인상됩니다.',
                })
              }
            >
              구단주와 재계약 협의
            </button>
          )}
          {personal && !me.retired && !j.pendingClub && (
            <div className="cr-options">
              {!club && (
                <button
                  id={until ? 'cr-resume' : 'cr-break'}
                  onClick={() => s.careerMove({ type: until ? 'resume' : 'break' })}
                >
                  {until ? '구직 재개' : '30일 휴식'}
                </button>
              )}
              {!until && (
                <button className="cr-action" onClick={() => pick('jobs')}>
                  단장 채용 {offers.length ? '· 제안 ' + offers.length + '건' : ''}
                  <ArrowRight size={14} />
                </button>
              )}
              {club && (
                <button
                  className="cr-danger"
                  id="cr-resign"
                  onClick={() =>
                    confirm({
                      move: { type: 'resign' },
                      title: club + ' 단장직에서 사임할까요?',
                      detail:
                        '구단 업무와 내부 정보 접근이 종료됩니다. 다른 팀에 지원하거나 휴식을 취할 수 있습니다.',
                    })
                  }
                >
                  사임
                </button>
              )}
              <button
                id="cr-retire"
                className="cr-danger"
                onClick={() =>
                  confirm({
                    move: { type: 'retire' },
                    title: '영구 은퇴할까요?',
                    detail:
                      '이 커리어에서 다시 구단에 부임할 수 없습니다. 은퇴 후에는 리그 진행과 공개 기록 열람만 가능합니다.',
                  })
                }
              >
                은퇴
              </button>
            </div>
          )}
          {events[0] && (
            <p className="cr-muted">
              {events[0].date}　{events[0].kind} · {events[0].detail}
            </p>
          )}
          {club && (
            <button onClick={() => pick('coach')}>
              감독 인사 · {s.teams.find((t) => t.id === club)?.coach.name}
              <ArrowRight size={14} />
            </button>
          )}
        </section>
      </div>
    </>
  );
}

function Price({
  pay,
  years,
  change,
  kind,
}: {
  pay: number;
  years: number;
  change: (v: number, y: number) => void;
  kind: 'coach' | 'gm';
}) {
  return (
    <div className="cr-pay">
      <label>
        연봉 · 백만 달러
        <input
          id={'cr-' + kind + '-salary'}
          type="number"
          step="0.05"
          min={1}
          max={kind === 'gm' ? 20 : 30}
          value={pay || ''}
          onChange={(e) => change(Number(e.target.value), years)}
        />
      </label>
      <label>
        계약 기간
        <select
          id={'cr-' + kind + '-years'}
          value={years}
          onChange={(e) => change(pay, Number(e.target.value))}
        >
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}년
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
export function CoachDeal() {
  const { jobs: j, careerMove, teams } = useGameStore();
  const offer = j?.coachOffer;
  if (!offer || !j) return null;
  const p = j.people[offer.person],
    t = teams.find((v) => v.id === offer.team);
  if (!p || !t) return null;
  return (
    <section id="cr-coach-deal" className="cr-box cr-offer">
      <Heading label={'SIGNATURE　/　' + offer.until + '까지'}>
        {p.name} · {offer.reason}
      </Heading>
      <p>
        연 {money(offer.salary)} × {offer.years}년 · 계약 총액 {money(offer.salary * offer.years)}
      </p>
      <p>
        합의 조건 적용 시 스태프 지출 연 {money(coachSpend(t, offer.salary))} / 예산{' '}
        {money(j.posts[t.id].budget)}
      </p>
      {offer.incumbent && (
        <p className="cr-amber">
          서명하면 {t.coach.name} 감독이 해임됩니다. 잔여 보장액 {money(coachCost(t).total)}이 발생합니다.
        </p>
      )}
      <p>다른 구단이 먼저 계약하면 제안이 철회됩니다. 대행 기간이 끝나면 구단이 후임을 선임합니다.</p>
      <div className="cr-options">
        <button
          id="cr-appoint"
          className="cr-action"
          onClick={() => careerMove({ type: 'appoint', id: offer.id })}
        >
          <FileSignature size={15} />
          서명 · 감독 선임
        </button>
        <button onClick={() => careerMove({ type: 'cancelOffer' })}>협상 종료</button>
      </div>
    </section>
  );
}
function Talk({ j, p }: { j: Employment; p: Executive }) {
  const { careerMove, currentDate } = useGameStore();
  const me = activeGM(j);
  const chats = j.messages.filter((m) => m.person === p.id);
  const memories = j.history[p.id];
  return (
    <>
      <div className="cr-line">
        <span>관계 · {strength(memoryStrength(j, p.id, currentDate))}</span>
        {p.id !== me.id && !p.retired && !me.retired && (
          <button id="cr-talk" onClick={() => careerMove({ type: 'talk', id: p.id })}>
            <MessagesSquare size={15} />
            면담
          </button>
        )}
      </div>
      {chats[0] && (
        <div className="cr-brief">
          <strong>{chats[0].date} · 최근 대화</strong>
          <p>{chats[0].line}</p>
        </div>
      )}
      {!!memories?.notes.length && (
        <div>
          {memories.notes.slice(0, 3).map((v, i) => (
            <p key={i}>
              {v.date}　{v.line}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
function CoachPanel({ s, j, confirm }: { s: GameStore; j: Employment; confirm: Confirm }) {
  const club = activeGM(j).club;
  const team = s.teams.find((v) => v.id === club)!;
  const post = j.posts[team.id];
  const coach = post.coach ? j.people[post.coach] : null;
  const budget = s.frontOffice?.staffBudget ?? 0;
  const people = available(j, 'coach').sort((a, b) => a.salary - b.salary);
  const [id, choose] = useState('');
  const candidate = people.find((v) => v.id === id) ?? people[0];
  const [bid, set] = useState<{ id: string; pay: number; years: number }>();
  const pay = bid?.id === candidate?.id && bid ? bid.pay : (candidate?.salary ?? 0) / 1000000;
  const years = bid?.id === candidate?.id && bid ? bid.years : (candidate?.years ?? 3);
  const sum = coachSpend(team, cash(pay));
  const cost = coachCost(team);
  return (
    <>
      <CoachDeal />
      <div className="cr-columns">
        <section className="cr-box">
          <Heading label={club + '　/　' + (coach ? 'HEAD COACH' : 'INTERIM')}>
            {team.coach.name} {coach ? '감독' : '감독 대행'}
          </Heading>
          {coach ? (
            <>
              <p>{coach.specialty}</p>
              <p>
                현재 연봉 {money(coach.salary)} · 잔여 {coach.years}년
              </p>
              <Talk j={j} p={coach} />
              <div className="cr-brief">
                <strong>해임 시 잔여 급여의 50% 보장</strong>
                <p>
                  총 {money(cost.total)} · 연 {money(cost.annual)}. 선수 샐러리캡에는 영향이 없습니다.
                </p>
              </div>
              <button
                className="cr-danger"
                id="cr-dismiss"
                onClick={() =>
                  confirm({
                    title: '감독을 해임할까요?',
                    detail:
                      coach.name +
                      ' 감독 잔여 급여의 50%인 ' +
                      money(cost.total) +
                      '을 보장합니다. 팀 조직력이 10 하락하고 수석 코치가 7일간 대행합니다.',
                    move: { type: 'dismiss', id: coach.id },
                  })
                }
              >
                감독 해임
              </button>
            </>
          ) : (
            <p className="cr-amber">
              {post.coachDue}까지 후임을 선임하세요. 기한이 되면 구단에서 선임합니다.
            </p>
          )}
          <div className="cr-line">
            <span>스태프 예산</span>
            <strong>{money(budget)}</strong>
          </div>
          <div className="cr-line">
            <span>해임 보장분 · 연</span>
            <strong>{money(team.staffGuarantee ?? 0)}</strong>
          </div>
          {j.debts
            .filter((d) => d.club === team.id && d.end >= j.year)
            .map((d, i) => (
              <p key={i}>
                {j.people[d.person]?.name} · {d.end} 시즌까지 연 {money(d.annual)}
              </p>
            ))}
        </section>
        <section className="cr-box">
          <Heading label="CANDIDATES">감독 후보와 조건 협상</Heading>
          {candidate ? (
            <>
              <label>
                활동 가능한 감독
                <select id="cr-candidate" value={candidate.id} onChange={(e) => choose(e.target.value)}>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {money(p.salary)} · {p.years}년
                    </option>
                  ))}
                </select>
              </label>
              <div className="cr-brief">
                <strong>{candidate.profile}</strong>
                <p>{candidate.specialty}</p>
                <p>
                  평판 {hint(candidate.reputation)} · 관계{' '}
                  {strength(memoryStrength(j, candidate.id, s.currentDate))}
                </p>
              </div>
              <Price
                kind="coach"
                pay={pay}
                years={years}
                change={(pay, years) => set({ pay, years, id: candidate.id })}
              />
              <div className="cr-line">
                <span>선임 후 스태프 지출 · 연</span>
                <b className={sum > budget ? 'cr-amber' : 'cr-mint'}>{money(sum)}</b>
              </div>
              <p>연간 지출에 기존 해임 보장분과 이번 교체 비용을 포함했습니다.</p>
              <button
                id="cr-offer-coach"
                disabled={!pay || sum > budget}
                className="cr-action"
                onClick={() =>
                  s.careerMove({ type: 'offerCoach', id: candidate.id, salary: cash(pay), years })
                }
              >
                {sum > budget ? '예산 초과' : j.coachOffer ? '새 조건으로 대체' : '계약 조건 제시'}
              </button>
            </>
          ) : (
            <p>현재 활동 가능한 감독이 없습니다.</p>
          )}
        </section>
      </div>
    </>
  );
}
function JobPanel({ s, j, confirm }: { s: GameStore; j: Employment; confirm: Confirm }) {
  const positions = publicOpenings(
    openings(s),
    j.offers.map((d) => d.team)
  );
  const [club, choose] = useState('');
  const selected = positions.find((p) => p.team === club) ?? positions[0];
  const [ask, set] = useState<{ club: string; pay: number; years: number }>();
  const pay = ask && ask.club === selected?.team ? ask.pay : (selected?.salary ?? 0) / 1000000;
  const years = ask && ask.club === selected?.team ? ask.years : (selected?.years ?? 3);
  const me = activeGM(j);
  const lead = j.offers.find((d) => d.team === club)?.team ?? selected?.team ?? j.offers[0]?.team;
  const inspect = (id: string) => {
    choose(id);
    document.getElementById('cr-compare')?.focus();
  };
  return (
    <>
      <div className="cr-columns" id="cr-interviews">
        <section className="cr-box">
          <Heading label={'OFFERS　/　' + j.offers.length}>구단주 제안</Heading>
          {j.pendingClub && <p>{j.pendingClub.team} 단장 계약 확정 · 다음 캠프 부임</p>}
          {!j.offers.length && !j.pendingClub && (
            <p>대기 중인 제안이 없습니다. 공석과 임기 종료를 앞둔 구단을 확인하세요.</p>
          )}
          {j.breakUntil && j.breakUntil > s.currentDate && <p>휴식 중 · {j.breakUntil} 구직 재개 예정</p>}
          {j.offers.map((d) => (
            <article className="cr-gm-deal cr-brief" key={d.id} data-club={d.team}>
              <div className="cr-line">
                <strong>{d.team} 단장</strong>
                <span className="cr-amber">{d.until}까지</span>
              </div>
              <h3>
                {money(d.salary)} × {d.years}년
              </h3>
              <p>{d.reason}</p>
              <div className="cr-options">
                <button
                  className="cr-action cr-accept"
                  onClick={() =>
                    confirm({
                      move: { type: 'accept', id: d.id },
                      title: d.team + ' 단장으로 부임할까요?',
                      detail:
                        d.years +
                        '년간 연 ' +
                        money(d.salary) +
                        ' · ' +
                        (s.offseason
                          ? '드래프트와 FA가 끝나는 10월 캠프에 부임합니다.'
                          : me.club
                            ? '기존 구단의 비공개 기록과 인사 권한은 종료됩니다.'
                            : '새 구단의 운영을 바로 맡습니다.'),
                    })
                  }
                >
                  계약 수락
                </button>
                <button onClick={() => inspect(d.team)} className="cr-examine">
                  구단 비교
                </button>
                <button onClick={() => s.careerMove({ type: 'decline', id: d.id })}>거절</button>
              </div>
            </article>
          ))}
          <p>제안은 7일간 유효합니다. 다른 단장이 먼저 선임되면 계약할 수 없습니다.</p>
        </section>
        <section className="cr-box">
          <Heading label="INTERVIEWS">관심 구단 · {positions.length}팀</Heading>
          {selected ? (
            <>
              <label>
                지원할 구단
                <select id="cr-opening" value={selected.team} onChange={(e) => choose(e.target.value)}>
                  {positions.map((v) => (
                    <option key={v.team} value={v.team}>
                      {v.team} · {v.reason}
                    </option>
                  ))}
                </select>
              </label>
              <div className="cr-brief">
                <strong>{s.teams.find((v) => v.id === selected.team)?.name}</strong>
                <p>{selected.reason}</p>
                <p>{selected.match ? '운영 철학이 일치합니다.' : '구단주가 운영 계획을 검토합니다.'}</p>
                {selected.previous && <p>전임 기록 · {selected.previous}</p>}
              </div>
              <Price
                kind="gm"
                pay={pay}
                years={years}
                change={(pay, years) => set({ club: selected.team, pay, years })}
              />
              <button
                className="cr-action"
                id="cr-apply"
                onClick={() => s.careerMove({ type: 'apply', team: selected.team, salary: cash(pay), years })}
              >
                {selected.team}에 희망 조건 전달
              </button>
            </>
          ) : (
            <p>현재 지원 가능한 구단이 없습니다. 날짜를 진행하면 구단 상황이 달라집니다.</p>
          )}
        </section>
      </div>
      {lead && <JobComparison s={s} j={j} lead={lead} />}
    </>
  );
}
function Network({ j }: { j: Employment }) {
  const [query, search] = useState('');
  const [scope, filter] = useState('all');
  const [id, select] = useState('');
  const people = Object.values(j.people)
    .filter(
      (p) =>
        p.id !== j.user &&
        [p.name, p.club, role(p)].join(' ').toLowerCase().includes(query.trim().toLowerCase()) &&
        (scope === 'all' ||
          scope === p.role ||
          (scope === 'known' && j.history[p.id]) ||
          (scope === 'free' && !p.club && !p.retired) ||
          (scope === 'retired' && p.retired))
    )
    .sort(
      (a, b) =>
        Number(!!j.history[b.id]) - Number(!!j.history[a.id]) ||
        Number(b.terms.length) - Number(a.terms.length) ||
        a.name.localeCompare(b.name, 'ko')
    );
  const selected = people.find((v) => v.id === id) ?? people[0];
  return (
    <div className="cr-columns">
      <section className="cr-box">
        <Heading label="DIRECTORY">감독·단장 찾기</Heading>
        <div className="cr-pay">
          <input
            type="search"
            aria-label="이름 또는 구단"
            placeholder="이름 또는 구단"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select aria-label="인물 분류" value={scope} onChange={(e) => filter(e.target.value)}>
            {Object.entries({
              all: '전체',
              coach: '감독',
              gm: '단장',
              known: '인연이 있는 인물',
              free: '자유 신분',
              retired: '은퇴',
            }).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <div className="cr-directory">
          {people.map((p) => (
            <button key={p.id} aria-pressed={p.id === selected?.id} onClick={() => select(p.id)}>
              <span>{p.name}</span>
              <span>
                {status(p)} · {role(p)}
              </span>
            </button>
          ))}
          {!people.length && <p>해당하는 인물이 없습니다.</p>}
        </div>
      </section>
      {selected && (
        <section className="cr-box">
          <Heading label={role(selected) + '　/　' + status(selected)}>
            {selected.name} · {selected.age}세
          </Heading>
          <p>{selected.specialty}</p>
          <Talk j={j} p={selected} />
          <Terms p={selected} />
        </section>
      )}
    </div>
  );
}
function HistoryPanel({ j }: { j: Employment }) {
  const [scope, filter] = useState('all'),
    [shown, more] = useState(20);
  const rows = j.events.filter(
    (e) =>
      (!e.private || e.person === j.user || e.club === activeGM(j).club) &&
      (scope === 'all' || scope === e.club || (scope === 'me' && e.person === j.user))
  );
  return (
    <section className="cr-box">
      <div className="cr-line">
        <Heading label="TRANSACTIONS">리그 인사 기록</Heading>
        <select
          aria-label="소속 선택"
          value={scope}
          onChange={(e) => {
            filter(e.target.value);
            more(20);
          }}
        >
          <option value="all">리그 전체</option>
          <option value="me">나의 이력</option>
          {Object.keys(j.posts)
            .sort()
            .map((id) => (
              <option key={id}>{id}</option>
            ))}
        </select>
      </div>
      {rows.length === 0 && <p>아직 인사 변동이 없습니다.</p>}
      {rows.slice(0, shown).map((e) => (
        <article key={e.id} className="cr-row">
          <time>{e.date}</time>
          <b>{e.club || '리그'}</b>
          <div>
            <strong>
              {eventName(j, e)} {e.kind === '감독 대행' ? '' : e.role === 'coach' ? '감독' : '단장'} ·{' '}
              {e.kind}
            </strong>
            <p>
              {e.detail}
              {e.private ? ' · 비공개' : ''}
            </p>
          </div>
        </article>
      ))}
      {shown < rows.length && <button onClick={() => more(shown + 20)}>이전 기록 더 보기</button>}
    </section>
  );
}
export function CareerDesk() {
  const s = useGameStore(),
    j = s.jobs;
  const [panel, pick] = useState<Panel>('profile');
  const [decision, confirm] = useState<Decision>();
  if (!j) return null;
  const me = activeGM(j),
    club = currentEmployer(s);
  const tabs: [Panel, string, typeof UserRound][] = [['profile', '내 경력', UserRound]];
  if (club) tabs.push(['coach', '감독 인사', Shield]);
  if (j.mode === 'career' && !me.retired)
    tabs.push(['jobs', '채용' + (j.offers.length ? ' · ' + j.offers.length : ''), BriefcaseBusiness]);
  tabs.push(['network', '인물·면담', MessagesSquare], ['history', '인사 기록', History]);
  const selected = tabs.some((v) => v[0] === panel) ? panel : 'profile';
  const args = { s, j, confirm };
  return (
    <section id="career-desk" className="cr cr-desk">
      <div className="cr-banner">
        <div className="cr-line">
          <div>
            <span className="cr-kicker">
              {j.mode === 'career' ? '개인 단장' : '고정 구단'}　/　{s.currentDate}
            </span>
            <h2>
              {me.name}
              <small>
                {me.age}세 · {me.profile} 중심
              </small>
            </h2>
          </div>
          <div className="cr-contract">
            <strong>
              {status(me)}
              {club ? ' 단장' : ''}
            </strong>
            <span>
              {club
                ? '연 ' + money(me.salary) + ' · 잔여 ' + me.years + '년'
                : me.retired
                  ? '리그 관전'
                  : j.pendingClub
                    ? j.pendingClub.team + ' 부임 예정'
                    : '재취업 준비 중'}
            </span>
          </div>
        </div>
        <nav aria-label="단장 업무">
          {tabs.map(([key, label, Icon]) => (
            <button
              key={key}
              id={'cr-' + key}
              aria-pressed={key === selected}
              onClick={() => {
                pick(key);
                confirm(undefined);
              }}
            >
              <Icon size={15} />
              {label}
            </button>
          ))}
        </nav>
      </div>
      {decision && (
        <div className="cr-box cr-confirm" role="alertdialog" aria-labelledby="cr-choice">
          <h3 id="cr-choice">{decision.title}</h3>
          <p>{decision.detail}</p>
          <div className="cr-options">
            <button
              id="cr-confirm"
              className="cr-action"
              onClick={() => {
                confirm(undefined);
                void s.careerMove(decision.move);
              }}
            >
              확정
            </button>
            <button onClick={() => confirm(undefined)}>취소</button>
          </div>
        </div>
      )}
      {selected === 'profile' && <Profile {...args} pick={pick} />}
      {selected === 'coach' && <CoachPanel {...args} />}
      {selected === 'jobs' && <JobPanel {...args} />}
      {selected === 'network' && <Network j={j} />}
      {selected === 'history' && <HistoryPanel j={j} />}
    </section>
  );
}

export function CareerWaiting({ onSave }: { onSave: () => void }) {
  const s = useGameStore();
  const off = s.offseason;
  const phase = s.freeAgency
    ? 'FA 마감 · 다음 캠프'
    : off
      ? ['lottery', 'draft'].includes(off.stage)
        ? '지명 위임'
        : off.summer?.phase === 'complete'
          ? 'FA 개장'
          : '서머리그 위임'
      : s.playoffs
        ? s.playoffs.stage === 'complete'
          ? '드래프트 추첨'
          : '다음 라운드'
        : '';
  const advance = (days: number) => s.careerNext(days);
  return (
    <main className="cr-wait" id="career-waiting">
      <div className="cr cr-box">
        <div className="cr-line">
          <Heading label="NBA GM　/　개인 단장">리그 진행 · {s.currentDate}</Heading>
          <div className="cr-options">
            <button id="btn-open-save" onClick={onSave}>
              <Save size={15} />
              저장 · 불러오기
            </button>
            <button onClick={s.returnToTeamSelect}>시작 화면</button>
          </div>
        </div>
        <div className="cr-options">
          {phase ? (
            <button id="cr-next-phase" className="cr-action" onClick={() => advance(7)}>
              {phase}
              <ArrowRight size={16} />
            </button>
          ) : (
            [1, 7, 30, 180].map((n) => (
              <button
                key={n}
                id={'cr-next' + n}
                className={n === 7 ? 'cr-action' : ''}
                onClick={() => advance(n)}
              >
                {n}일 진행
              </button>
            ))
          )}
        </div>
        <p>구단 업무는 리그가 맡습니다. 날짜를 넘기면 채용 제안이 만료될 수 있습니다.</p>
      </div>
      <CareerDesk />
      <div className="cr cr-columns">
        <section className="cr-box">
          <Heading label="LEAGUE NEWS">공개 보도</Heading>
          {s.wire.cards
            .filter((c) => !c.scope)
            .slice(0, 8)
            .map((v) => (
              <p key={v.id}>
                <time>{v.date}</time>　{v.headline}
              </p>
            ))}
        </section>
        <section className="cr-box">
          <Heading label="STANDINGS">정규시즌 상위 구단</Heading>
          {[...s.teams]
            .sort((a, b) => b.wins - a.wins || a.losses - b.losses)
            .slice(0, 6)
            .map((t) => (
              <div key={t.id} className="cr-line">
                <strong>{t.name}</strong>
                <span>
                  {t.wins}승 {t.losses}패
                </span>
              </div>
            ))}
          {s.seasonHistory[0] && <p>지난 시즌 챔피언 · {s.seasonHistory[0].championName}</p>}
        </section>
      </div>
    </main>
  );
}
