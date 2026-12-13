import { canAssignToGLeague } from '../engine/analyticsDevEngine';
import { useState } from 'react';
import {
  ArrowRight,
  Clock3,
  Check,
  ChevronRight,
  Star,
  ClipboardList,
  ShieldCheck,
  Users,
  Play,
  FastForward,
  Stethoscope,
  Medal,
  Search,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatMillions as money } from '../utils/format';
import { gradeBoard, publicRank, rangeText } from '../engine/draftIntel';
import { overseasNote } from './overseasNote';
import { canJoin, rightsSalary } from '../engine/draftStash';
import {optionBoard} from '../engine/extension';
import {projectTeam} from '../engine/financeBook';
import { dueOptions, autoOption } from '../engine/rookieOptions';
import {
  contractNames,
  fixtures,
  roles,
  roleMinutes,
  invitations,
  standings,
  summerStats,
  vacancies,
} from '../engine/summer';
import type {
  SummerLeagueState as Summer,
  InvitationRole,
  SummerMember,
  SummerContract,
} from '../engine/summer';
import { dealBlock, slots, type RosterDecision } from '../engine/summerDeals';
import { TeamLogo } from './TeamLogo';
import type { LiveShotPoint, Team } from '../types/game';
import './summer.css';

const labels = {
  invites: '미지명 초청',
  options: '팀 옵션',
  games: '서머리그',
  priority: '우선 협상',
  complete: '선수단 정리',
};
const origins = { invite: '초청', rookie: '신인', twoWay: '투웨이', sophomore: '2년차', guest: '연습' };
type Props = { s: Summer; t: Team };
const choiceKeys = Object.keys(roles) as InvitationRole[];

function InviteDesk({ s, t }: Props) {
  const { offseason: off, scouting, summerAction } = useGameStore();
  const [filter, setFilter] = useState('영입 가능'),
    [query, setQuery] = useState(''),
    [picked, pick] = useState(''),
    [role, setRole] = useState<InvitationRole>('rotation');
  if (!off) return null;
  const m = s.market;
  const pending = invitations(s, t.id);
  const won = pending.filter((id) => m.winners[id] === t.id);
  const rep = (id: string) => scouting?.reports[id];
  const mine = (id: string) => m.bids[id]?.find((b) => b.team === t.id);
  const all = off.availableProspects
    .filter((v) => !off.udfaSignedIds.includes(v.id))
    .sort((a, b) => publicRank(a, rep(a.id)) - publicRank(b, rep(b.id)));
  const pool = all.filter(
    (p) =>
      (p.name + p.pos).toLowerCase().includes(query.toLowerCase()) &&
      (filter === '영입 가능'
        ? !m.winners[p.id]
        : filter === '내 제안'
          ? !!mine(p.id)
          : filter === '빅보드'
            ? scouting?.bigBoardIds.includes(p.id)
            : true)
  );
  const p = pool.find((p) => p.id === picked) ?? pool[0];
  const scout = p ? rep(p.id) : null;
  const projection = p ? gradeBoard(p, scout ?? undefined, s.year + '-06-25').projection : null;
  const actualRole = p ? mine(p.id)?.role : undefined;
  const move = (r: InvitationRole | null) => summerAction({ type: 'invite', id: p.id, role: r });
  return (
    <>
      <div className="sl-topline">
        <div>
          <h3>미지명 영입 보드</h3>
          <small>역할과 출전 기회를 제시하세요. 계약은 대회 종료 후에 결정합니다.</small>
        </div>
        <div className="sl-row">
          <span>
            초청 {pending.length}/4　수락 {won.length}
          </span>
          <button className="btn" id="sl-auto-invites" onClick={() => summerAction({ type: 'delegate' })}>
            초청 위임
          </button>
          <button className="btn btn-primary" id="sl-next-6" onClick={() => summerAction({ type: 'next' })}>
            6시간 진행 <ArrowRight size={15} />
          </button>
        </div>
      </div>
      <div className="sl-grid">
        <div className="sl-section">
          <div className="sl-tools">
            <label>
              <Search size={15} />
              <input placeholder="이름 · 포지션" value={query} onChange={(e) => setQuery(e.target.value)} />
            </label>
            <div className="sl-row">
              {['영입 가능', '내 제안', '빅보드', '전체'].map((k) => (
                <button key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          <div className="sl-candidates">
            {pool.map((v) => {
              const id = v.id,
                dest = m.winners[id],
                counts = m.bids[id]?.length ?? 0;
              return (
                <button
                  className="sl-candidate"
                  key={id}
                  aria-pressed={p.id === id}
                  onClick={() => {
                    pick(id);
                    setRole(mine(id)?.role ?? 'rotation');
                  }}
                >
                  <span className="sl-rank">#{publicRank(v, rep(id))}</span>
                  <div>
                    <b>
                      {v.name}{' '}
                      {scouting?.bigBoardIds.includes(id) && (
                        <Star size={13} fill="#fdb927" color="#fdb927" />
                      )}
                    </b>
                    <small>
                      {v.pos} · {v.age}세 · {v.origin}
                    </small>
                  </div>
                  <span className={dest === t.id ? 'sl-green' : dest ? 'sl-mute' : mine(id) ? 'sl-sky' : ''}>
                    {dest
                      ? dest === t.id
                        ? '합류 확정'
                        : dest + ' 선택'
                      : mine(id)
                        ? '제안 중'
                        : counts
                          ? counts + '팀 경쟁'
                          : '미접촉'}
                  </span>
                  <ChevronRight size={14} />
                </button>
              );
            })}
            {!pool.length && <p className="sl-empty">조건에 맞는 후보가 없습니다. 다른 탭에서 확인하세요.</p>}
          </div>
        </div>
        <aside className="sl-section sl-detail">
          {p && projection ? (
            <>
              <div className="sl-row">
                <strong className="sl-pos">{p.pos}</strong>
                <div>
                  <h3>{p.name}</h3>
                  <small>
                    {p.age}세 · {p.measurements}
                  </small>
                </div>
              </div>
              <div className="sl-metrics">
                <div>
                  현재 추정<b>{rangeText(projection.current)}</b>
                </div>
                <div>
                  성장 전망<b>{rangeText(projection.ceiling)}</b>
                </div>
                <div>
                  경쟁 구단<b>{m.bids[p.id]?.filter((b) => b.team !== t.id).length ?? 0}</b>
                </div>
              </div>
              <p>
                {p.archetype} · {scout?.workout ? '워크아웃 면담 완료' : '공개 자료 중심'}
                <br />
                {vacancies(t, p) > 1 ? '같은 포지션에 기회가 많습니다.' : '포지션 경쟁이 치열합니다.'}{' '}
                {t.coach.name} 코치
              </p>
              {m.winners[p.id] ? (
                <div className="sl-note">
                  {m.winners[p.id]} 선택 · {m.reasons[p.id]}
                </div>
              ) : (
                <>
                  <b>제안할 역할</b>
                  <div className="sl-roles">
                    {choiceKeys.map((k) => (
                      <button key={k} aria-pressed={role === k} onClick={() => setRole(k)}>
                        {roles[k]}
                        <strong>{roleMinutes[k]}분</strong>
                      </button>
                    ))}
                  </div>
                  <small>
                    {m.bids[p.id]?.length
                      ? '경쟁 중인 구단　' + m.bids[p.id].map((b) => b.team).join(' · ')
                      : '아직 제안한 구단이 없습니다.'}
                  </small>
                  <div className="sl-row">
                    <button
                      id="sl-invite"
                      disabled={actualRole === role || (!actualRole && pending.length >= 4)}
                      className="btn btn-sky"
                      onClick={() => move(role)}
                    >
                      {actualRole ? '역할 수정' : '서머리그 초청'} <ArrowRight size={14} />
                    </button>
                    {actualRole && (
                      <button className="btn" onClick={() => move(null)}>
                        제안 철회
                      </button>
                    )}
                  </div>
                </>
              )}
            </>
          ) : (
            <p>다음 6시간을 진행하면 제안에 답변을 받습니다.</p>
          )}
        </aside>
      </div>
      {!!all.some((v) => mine(v.id)) && (
        <div className="sl-status">
          {all
            .filter((v) => mine(v.id))
            .map((v) => (
              <button
                key={v.id}
                onClick={() => {
                  setFilter('내 제안');
                  pick(v.id);
                  setQuery('');
                  setRole(mine(v.id)!.role);
                }}
              >
                {v.name}　
                <span className={m.winners[v.id] === t.id ? 'sl-green' : 'sl-sky'}>
                  {m.winners[v.id] ? m.winners[v.id] + ' 합류' : '대기'}
                </span>
              </button>
            ))}
        </div>
      )}
    </>
  );
}

function ArrivalChoices({ s, t, available }: Props & { available: number }) {
  const { cba, summerAction } = useGameStore();
  const choices = (t.draftRights ?? []).filter((r) => canJoin(r, s.year));
  if (!choices.length) return null;
  const order = s.arrivalOrder ?? [];
  const expected = order.slice(0, available).reduce((sum, id) => {
    const r = choices.find((v) => v.prospect.id === id);
    return sum + (r ? rightsSalary(r, cba) : 0);
  }, 0);
  return (
    <section className="sl-section sl-rights" id="sl-arrivals" aria-label="해외 선수 합류 예약">
      <div className="sl-topline">
        <div>
          <h3>해외 선수 합류 예약</h3>
          <small>신청 순서대로 빈자리에 계약합니다. 자리가 없으면 기존 선수와 계약을 유지합니다.</small>
        </div>
        <div className="sl-arrival-budget" aria-live="polite">
          <strong>
            예약 {order.length}명 · 예상 빈자리 {available}명
          </strong>
          <small>추가 연봉 예상　{money(expected)}</small>
        </div>
      </div>
      {choices.map((r) => {
        const p = r.prospect,
          at = order.indexOf(p.id),
          report = r.reports.find((v) => v.year === s.year)!;
        return (
          <div key={p.id} className="sl-call" data-right={p.id}>
            <div>
              <small>
                {r.year}년 {r.pick}순위 · {p.pos} · {p.age}세
              </small>
              <h4>{p.name}</h4>
              <span>{r.year + 3 === s.year ? '이번이 마지막 기회' : r.year + 3 + '년 6월까지 보유'}</span>
            </div>
            <p>{overseasNote(report)}</p>
            <div className="sl-call-amount">
              <strong>{money(rightsSalary(r, cba))}</strong>
              <small>정규 {r.pick <= 30 ? 4 : 3}년 · 첫해</small>
            </div>
            <button
              className="btn"
              aria-pressed={at !== -1}
              onClick={() => summerAction({ type: 'reserve', id: p.id })}
            >
              {at !== -1 ? at + 1 + '순위 · 취소' : '합류 예약'}
            </button>
          </div>
        );
      })}
      <p>
        미결정 옵션은 행사로 가정합니다. 계약 만료와 은퇴가 반영되면 실제 빈자리가 달라질 수 있습니다. 예약은
        취소한 뒤 다시 선택해 순서를 바꿀 수 있습니다.
      </p>
      <small>
        {s.arrivalOrder === undefined
          ? '예약 없이 대회 시작을 누르면 모두 해외에 남습니다. 서머리그와 FA를 한꺼번에 위임하면 구단이 합류 여부도 판단합니다.'
          : '전체 위임 시에도 지금 예약한 선수만 검토합니다. 올해 만료되는 권리를 사용하지 않으면 다음 드래프트에 다시 참가합니다.'}
      </small>
    </section>
  );
}

function Options({ s, t }: Props) {
  const { cba, summerAction, playerStats } = useGameStore();
  const due = dueOptions(t, s.year),
    veterans = optionBoard(t, s.year, cba);
  const pending = [...due, ...veterans.filter((v) => v.requiresVote)];
  const unanswered = pending.filter((v) => !s.votes[v.player.id]);
  const cost = pending.reduce((n, v) => n + (s.votes[v.player.id] === 'exercise' ? v.option.salary : 0), 0);
  const next = projectTeam(t, s.year - 1, cba, 2)[1];
  const fixed = next.rows.filter(
    (r) =>
      !pending.some((v) => v.player.id === r.p.id) && !veterans.some((v) => v.player.id === r.p.id && !v.stay)
  );
  const base = fixed.reduce((n, r) => n + r.salary, next.dead);
  const available = Math.max(
    0,
    15 - fixed.length - pending.filter((v) => s.votes[v.player.id] !== 'decline').length
  );
  return (
    <>
      <div className="sl-topline">
        <div>
          <h3>신인·베테랑 옵션 심사</h3>
          <small>6월 30일 마감 · 양측 옵션은 선수와 구단이 모두 거절할 때만 FA로 이동합니다.</small>
        </div>
        <div className="sl-row">
          <button id="sl-auto-options" className="btn" onClick={() => summerAction({ type: 'delegate' })}>
            옵션만 위임
          </button>
          <button
            id="sl-confirm-options"
            className="btn btn-primary"
            disabled={!!unanswered.length}
            onClick={() => summerAction({ type: 'next' })}
          >
            {unanswered.length ? unanswered.length + '명 결정 필요' : '옵션 확정 · 대회 시작'}
            <ChevronRight size={14} />
          </button>
        </div>
      </div>
      <div className="sl-metrics sl-finance">
        <div>
          행사 예정<b>{money(cost)}</b>
        </div>
        <div>
          합류 전 추정 급여<b>{money(base + cost)}</b>
        </div>
        <div>
          캡 홀드 전 잔여<b>{money(cba.salaryCap * 1.07 - base - cost)}</b>
        </div>
        <div>
          최저 연봉 대체<b>{money(cba.vetMinCapHit * 1.07)}</b>
        </div>
      </div>
      <ArrivalChoices s={s} t={t} available={available} />
      <div className="sl-options">
        {veterans.map(({ player: p, option: o, stay, requiresVote }) => (
          <div className="sl-section" key={p.id} data-summer-option={p.id}>
            <div className="sl-topline">
              <div>
                <small>{p.pos} · {o.option === 'PO' ? '선수' : o.option === 'MO' ? '양측' : '구단'} 옵션 · {p.age}세</small>
                <h3>{p.name}</h3>
              </div>
              <strong className="sl-gold">{money(o.salary)}</strong>
            </div>
            <p>시즌 {playerStats[p.id]?.gp ?? 0}경기 · 부상 {p.injuryHistory?.length ?? 0}건</p>
            {o.option === 'MO' && <p>{requiresVote ? '선수는 거절했습니다. 구단이 행사하면 잔류합니다.' : '선수가 행사해 잔류가 확정됐습니다.'}</p>}
            {!requiresVote ? (
              <strong>{stay ? '선수 결정 · 옵션 행사' : '선수 결정 · FA 신청'}</strong>
            ) : (
              <>
                <small>재정팀 의견　{stay ? '유지' : '시장 검토'}</small>
                <div className="sl-row">
                  {(['exercise', 'decline'] as const).map((v) => (
                    <button key={v} className="btn" aria-pressed={s.votes[p.id] === v}
                      onClick={() => summerAction({ type: 'vote', id: p.id, vote: v })}>
                      {v === 'exercise' ? '행사' : '거절'}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}
        {due.map(({ player: p, option: o }) => {
          const history = p.developmentProfile?.history ?? [],
            stats = playerStats[p.id];
          return (
            <div className="sl-section" key={p.id}>
              <div className="sl-topline">
                <div>
                  <small>
                    {p.pos} · {o.seasonNumber}년차 · {p.age}세
                  </small>
                  <h3>{p.name}</h3>
                </div>
                <strong className="sl-gold">{money(o.salary)}</strong>
              </div>
              <p>
                OVR {history[0] ? history[0].from + ' → ' : ''}
                {p.ovr} · {stats?.gp ?? 0}경기 출전 · 부상 {p.injuryHistory?.length ?? 0}건
              </p>
              <small>
                코치 의견　{autoOption(t, p, o, cba) === 'exercise' ? '계약 유지' : '시장 대안 검토'} · 거절
                시 데드캡 $0
              </small>
              <div className="sl-row">
                {(['exercise', 'decline'] as const).map((v) => (
                  <button
                    className="btn"
                    key={v}
                    aria-pressed={s.votes[p.id] === v}
                    onClick={() => summerAction({ type: 'vote', id: p.id, vote: v })}
                  >
                    {s.votes[p.id] === v && <Check size={14} />}
                    {v === 'exercise' ? '행사' : '거절'}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
      {!pending.length && (
        <div className="sl-note">올해 행사할 팀 옵션이 없습니다. 대회 시작을 선택하세요.</div>
      )}
      <small>
        초청 결과　{Object.entries(s.market.winners).filter(([, team]) => team === t.id).length}명 합류 ·
        서머리그 시작 시 선수 나이와 연봉을 한 번 갱신합니다.
      </small>
    </>
  );
}

function ShotMap({ shots }: { shots: LiveShotPoint[] }) {
  const zone = (point: LiveShotPoint) => (point.points === 3 ? '3점' : point.y < 20 ? '골밑' : '중거리');
  return (
    <div className="sl-chart">
      <div className="sl-topline">
        <b>슛 차트</b>
        <small>
          <span className="sl-green">● 성공</span>　<span style={{ color: '#ff879b' }}>× 실패</span>
        </small>
      </div>
      <svg
        role="img"
        aria-label={'야투 ' + shots.filter((r) => r.made).length + '개 성공, ' + shots.length + '개 시도'}
        viewBox="0 0 320 231"
      >
        <rect x="2" y="2" width="316" height="227" fill="#101e31" stroke="#50627a" rx="4" />
        <g stroke="#60728a" fill="none" strokeWidth="1.2">
          <path d="M110 3V99H210V3" fill="#22364c" />
          <circle cx="160" cy="99" r="32" />
          <path d="M18 2V53Q160 229 302 53V2M130 24A30 30 0 0 0 190 24M122 229A38 38 0 0 1 198 229" />
          <path d="M143 13h34" stroke="#ffc962" strokeWidth="2" />
          <circle cx="160" cy="21" r="5" stroke="#ffc962" />
        </g>
        {shots.map((sh) => (
          <g key={sh.id} transform={'translate(' + (4 + 3.12 * sh.x) + ' ' + (3 + sh.y * 2.25) + ')'}>
            <title>
              {sh.quarter}Q {sh.clock} · {sh.shotType} {sh.made ? '성공' : '실패'}
            </title>
            {sh.made ? (
              <circle r="3.6" fill="#41ecac" fillOpacity=".83" stroke="#072937" />
            ) : (
              <path d="M-3 -3L3 3M3 -3L-3 3" stroke="#ff7b96" strokeWidth="1.8" />
            )}
          </g>
        ))}
        {!shots.length && (
          <text textAnchor="middle" x="160" y="177" fill="#93aac4" fontSize="12">
            야투 시도 없음
          </text>
        )}
      </svg>
      <div className="sl-metrics">
        {['골밑', '중거리', '3점'].map((k) => {
          const group = shots.filter((h) => zone(h) === k);
          return (
            <div key={k}>
              {k}
              <b>
                {group.filter((h) => h.made).length}/{group.length}
              </b>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Film({ s, m }: { s: Summer; m: SummerMember }) {
  const [filter, set] = useState(0);
  const p = m.player,
    stats = summerStats(s, p.id),
    projection = p.rookieMeta?.evaluation;
  const shots = s.games
    .filter((g) => !filter || g.round === filter)
    .flatMap((g) => g.shots.filter((sh) => sh.playerId === p.id));
  return (
    <div className="sl-section sl-detail sl-film">
      <div className="sl-topline">
        <div>
          <small>
            {p.pos}　{origins[m.origin]} · {p.age}세
          </small>
          <h3>
            {p.name} {s.mvp === p.id && <Medal size={18} color="#fdb927" />}
          </h3>
        </div>
        <span className="sl-gold">
          {stats.gp}경기 · {stats.min.toFixed(1)}분
        </span>
      </div>
      {projection && (
        <small>
          지명 전 추정　현재 {rangeText(projection.current)} · 성장 {rangeText(projection.ceiling)}　/　관찰{' '}
          {projection.sources}건
        </small>
      )}
      <div className="sl-metrics">
        {[
          ['득점', stats.pts],
          ['리바운드', stats.reb],
          ['도움', stats.ast],
          ['야투 %', stats.efficiency * 100],
        ].map(([k, n]) => (
          <div key={k}>
            {k}
            <b>{Number(n).toFixed(1)}</b>
          </div>
        ))}
      </div>
      <div className="sl-note">
        <b>
          <ClipboardList size={15} /> 코치 의견
        </b>
        {stats.note}
      </div>
      <div className="sl-scores">
        <div className="sl-box-line">
          <b>상대</b>
          <b>분</b>
          <b>득</b>
          <b>리</b>
          <b>도</b>
          <b>실책</b>
          <b>평가</b>
        </div>
        {stats.rows.map((r) => (
          <button
            key={r.round}
            className="sl-box-line"
            aria-pressed={filter === r.round}
            onClick={() => set(filter === r.round ? 0 : r.round)}
          >
            <span>{r.opponent}</span>
            <span>{r.box.min}</span>
            <span>{r.box.pts}</span>
            <span>{r.box.reb}</span>
            <span>{r.box.ast}</span>
            <span>{r.box.tov ?? 0}</span>
            <span className="sl-gold">{r.grade.toFixed(1)}</span>
          </button>
        ))}
      </div>
      <small>
        {filter
          ? filter + '차전 슛만 표시 · 같은 행을 누르면 전체 보기'
          : '경기 행을 누르면 해당 경기의 슛만 표시됩니다.'}
      </small>
      <ShotMap shots={shots} />
    </div>
  );
}

function Table({ s }: { s: Summer }) {
  const last = s.games.find((g) => g.round === 5 && g.roundLabel?.includes('우승'));
  const sorted = standings(s, Math.min(s.round, 4));
  return (
    <details className="sl-stand">
      <summary>
        30개 구단 예선 순위{' '}
        {last ? ' · 우승 ' + (last.homeScore > last.awayScore ? last.homeTeamId : last.awayTeamId) : ''}
      </summary>
      <div>
        {sorted.map((r, i) => (
          <span key={r.id} className={r.id === s.user ? 'sl-gold' : ''}>
            {i + 1}. {r.id}　{r.wins}승 · {r.diff > 0 ? '+' : ''}
            {r.diff}
          </span>
        ))}
      </div>
    </details>
  );
}

function Schedule({ s, t }: Props) {
  const { summerAction } = useGameStore();
  const f = fixtures(s).find((v) => [v.away, v.home].includes(t.id))!;
  const games = s.games.filter((g) => [g.awayTeamId, g.homeTeamId].includes(t.id));
  const opponent = t.id === f.home ? f.away : f.home;
  return (
    <>
      <div className="sl-topline">
        <div className="sl-duel">
          <TeamLogo abbr={t.id} />
          <b>{t.id}</b>
          <small>VS</small>
          <b>{opponent}</b>
          <TeamLogo abbr={opponent} />
          <small>{f.title} · 10분 × 4쿼터</small>
        </div>
        <div className="sl-row">
          <button className="btn" id="sl-auto-all" onClick={() => summerAction({ type: 'delegate' })}>
            <FastForward size={14} />
            잔여 경기
          </button>
          <button className="btn" id="sl-sim-game" onClick={() => summerAction({ type: 'next' })}>
            한 경기 자동
          </button>
          <button id="sl-coach" className="btn btn-primary" onClick={() => summerAction({ type: 'live' })}>
            <Play size={15} />
            직접 지휘
          </button>
        </div>
      </div>
      <div className="sl-fixtures">
        {[1, 2, 3, 4, 5].map((n) => {
          const g = games[n - 1];
          const home = g?.homeTeamId === t.id;
          const score = g && (home ? g.homeScore : g.awayScore),
            against = g && (home ? g.awayScore : g.homeScore);
          return (
            <div key={n} className={n === s.round + 1 ? 'active' : ''}>
              <small>
                {n}차전　{g ? (home ? g.awayTeamId : g.homeTeamId) : n === s.round + 1 ? opponent : ''}
              </small>
              {g ? (
                <b className={score > against ? 'sl-green' : ''}>
                  {score > against ? '승' : '패'} {score}–{against}
                </b>
              ) : (
                <b>{n === s.round + 1 ? '경기 준비' : n === 5 ? '순위 결정전' : '예선'}</b>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

function Decisions({ s, t, m }: { s: Summer; t: Team; m: SummerMember }) {
  const { summerAction, cba, freeAgents, currentDate } = useGameStore();
  const [confirm, ask] = useState(false);
  const id = m.player.id;
  const held = t.players.find((v) => v.id === id);
  const camp = s.camp[t.id]?.find((v) => v.id === id);
  const blocked = held && !held.gLeagueAssigned ? canAssignToGLeague(t,held,currentDate).reason : undefined;
  const action = (a: RosterDecision) => summerAction({ type: 'roster', id, action: a });
  const offer = (k: SummerContract | 'pass') => summerAction({ type: 'offer', id, kind: k });
  const kinds: SummerContract[] = held
    ? held.isTwoWay
      ? ['standard']
      : []
    : camp
      ? ['twoWay', 'standard']
      : ['standard', 'twoWay', 'camp'];
  if (!held && !camp && (s.phase !== 'priority' || s.resolved[id]))
    return (
      <div className="sl-note">
        {s.resolved[id] === 'affiliate'
          ? '산하 G리그 합류 · 보너스 $75,000 · NBA 계약 가능'
          : s.resolved[id] === 'released'
            ? '방출 완료'
            : (s.responses[id] ?? '팀을 떠났습니다.')}
      </div>
    );
  return (
    <div className="sl-contract">
      <div className="sl-topline">
        <h4>
          {held
            ? held.isTwoWay
              ? '투웨이 유지 중'
              : '정규 계약 유지 중'
            : camp
              ? '캠프 계약 · 개막 전 정리'
              : '우선 협상 조건'}
        </h4>
        <strong className="sl-sky">
          {held ? money(held.salary) : camp ? 'Exhibit 10' : (s.responses[id] ?? '제안 가능')}
        </strong>
      </div>
      {!held && !camp && (
        <small>
          {s.interest[id]?.length ? '관심 구단　' + s.interest[id].join(' · ') : '추가 관심 구단 없음'}
          　·　12시간마다 회신합니다.
        </small>
      )}
      {kinds.map((k) => {
        const block = dealBlock(s, t, held ?? camp ?? m.player, k, cba, s.phase === 'complete' ? freeAgents : []);
        return (
          <button
            key={k}
            className="sl-deal"
            id={'sl-offer-' + k}
            disabled={!!block}
            aria-pressed={s.offers[id] === k}
            onClick={() => (held || camp ? action(k === 'standard' ? 'standard' : 'twoWay') : offer(k))}
          >
            <div>
              <b>
                {contractNames[k]} {held || camp ? '전환' : '제안'}
              </b>
              <small>
                {k === 'standard'
                  ? '1년 보장 · 정규 1자리'
                  : k === 'twoWay'
                    ? '2년 · NBA 50경기 제한'
                    : '1년 비보장 · 산하 팀 합류 시 $75,000'}
              </small>
              {block && <small className="sl-coral">{block}</small>}
            </div>
            <strong>{money(k === 'twoWay' ? cba.twoWaySalary : cba.vetMinCapHit)}</strong>
          </button>
        );
      })}
      <div className="sl-row">
        {held && (
          <button className="btn btn-sm" disabled={!!blocked} title={blocked} onClick={() => action(held.gLeagueAssigned ? 'recall' : 'assign')}>
            {held.gLeagueAssigned ? '1군 복귀' : 'G리그 배정'}
          </button>
        )}
        {camp && (
          <button className="btn btn-sm" onClick={() => action('affiliate')}>
            산하 G리그 합류
          </button>
        )}
        {held || camp ? (
          confirm ? (
            <>
              <button className="btn btn-sm btn-danger" onClick={() => action('release')}>
                방출 확정 · 데드캡 {money(!held || held.isTwoWay ? 0 : held.salary)}
              </button>
              <button className="btn btn-sm" onClick={() => ask(false)}>
                취소
              </button>
            </>
          ) : (
            <button className="btn btn-sm" onClick={() => ask(true)}>
              방출 검토
            </button>
          )
        ) : (
          <button className="btn btn-sm" onClick={() => offer('pass')}>
            우선권 포기
          </button>
        )}
      </div>
      {held && (
        <small>
          현재 {held.gLeagueAssigned ? 'G리그 파견 중 · 훈련 효율 15% 상승' : '1군 소속'}　·　파견해도 계약과
          정원은 유지됩니다.
          {held.gLeagueAssigned && held.isTwoWay && ' 정규 전환 시 1군으로 복귀합니다.'}
          {blocked && <span className="sl-coral"> {blocked}</span>}
        </small>
      )}
    </div>
  );
}

function Squad({ s, t, archive }: { s: Summer; t: Team; archive: boolean }) {
  const { summerAction, enterFreeAgencyPhase, setActiveTab, freeAgency } = useGameStore();
  const [picked, select] = useState('');
  const [club, setClub] = useState(t.id);
  const roster = s.squads[club].filter((v) => v.origin !== 'guest');
  const playing = s.phase === 'games',
    pending = s.phase === 'priority',
    open = !archive && s.phase === 'complete';
  const own = t.id === club;
  const m =
    roster.find((v) => v.player.id === picked) ??
    roster.find((v) => s.camp[club]?.some((p) => p.id === v.player.id)) ??
    roster[0];
  const size = slots(t);
  const events = s.events.filter((e) => e.team === club || e.playerId === s.mvp);
  const results = s.games.filter((g) => [g.homeTeamId, g.awayTeamId].includes(club));
  return (
    <>
      {playing && <Schedule s={s} t={t} />}
      {pending && (
        <div className="sl-topline">
          <div>
            <h3>48시간 우선 협상</h3>
            <small>
              제안은 회신 전까지 수정할 수 있습니다. 마감 후 미합의 선수는 30개 구단에 공개됩니다.
            </small>
          </div>
          <div className="sl-row">
            <button id="sl-auto-priority" className="btn" onClick={() => summerAction({ type: 'delegate' })}>
              잔여 협상 위임
            </button>
            <button
              className="btn btn-primary"
              id="sl-next-12"
              onClick={() => summerAction({ type: 'next' })}
            >
              12시간 진행
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
      {open && (
        <div className="sl-topline">
          <div>
            <h3>우선 협상 종료</h3>
            <small>
              {size.camp
                ? '캠프 계약을 전환하거나 산하 G리그 합류를 결정하세요.'
                : '미계약 선수의 공개 협상이 가능합니다.'}
            </small>
          </div>
          <button
            className="btn btn-primary"
            id="sl-open-market"
            onClick={() => (freeAgency ? setActiveTab('fa') : enterFreeAgencyPhase())}
          >
            {freeAgency ? 'FA 시장으로 돌아가기' : '7월 1일 FA 개장'}
            <ArrowRight size={15} />
          </button>
        </div>
      )}
      {!playing && !archive && (
        <div className="sl-metrics sl-finance">
          <div>
            정규 계약<b>{size.standard}/15</b>
          </div>
          <div>
            투웨이<b>{size.twoWay}/3</b>
          </div>
          <div>
            캠프<b>{size.camp}/6</b>
          </div>
          <div>
            전체<b>{size.total}/21</b>
          </div>
          <div>
            급여<b>{money(t.payroll)}</b>
          </div>
        </div>
      )}
      {!!events.length && (
        <div className="sl-status">
          {events.map((e) => (
            <span key={e.message}>
              {e.playerId === s.mvp ? <Medal size={15} /> : <Stethoscope size={14} />} {e.message}
            </span>
          ))}
        </div>
      )}
      <div className="sl-grid sl-depth">
        <div>
          <div className="sl-section">
            <div className="sl-topline">
              <h4>
                <Users size={16} /> {playing ? '출전 계획' : '대회 명단'}
              </h4>
              <select
                aria-label="서머리그 구단"
                value={club}
                onChange={(e) => {
                  setClub(e.target.value);
                  select('');
                }}
              >
                {[t.id, ...s.bracket.filter((v) => v !== t.id).sort()].map((id) => (
                  <option key={id} value={id}>
                    {id === t.id ? '내 구단 · ' : ''}
                    {id}
                  </option>
                ))}
              </select>
            </div>
            {roster.map((v) => {
              const p = v.player,
                stats = summerStats(s, p.id);
              const injured = (v.outUntil ?? 0) > s.round;
              const result = s.resolved[p.id];
              const tag =
                result === 'affiliate'
                  ? '산하 합류'
                  : result === 'pass'
                    ? '공개 FA'
                    : result === 'released'
                      ? '방출'
                      : result
                        ? contractNames[result]
                        : s.offers[p.id]
                          ? '제안 중'
                          : s.responses[p.id]
                            ? '수정 요청'
                            : origins[v.origin];
              return (
                <div key={p.id} className={'sl-member ' + (m === v ? 'selected' : '')}>
                  <button aria-pressed={m === v} onClick={() => select(p.id)}>
                    <span className="sl-pos">{p.pos.split('/')[0]}</span>
                    <div>
                      <b>{p.name}</b>
                      <small>
                        {origins[v.origin]} ·{' '}
                        {stats.gp
                          ? stats.pts.toFixed(1) + '득점 / ' + stats.min.toFixed(1) + '분'
                          : p.age + '세'}{' '}
                        {injured ? '· 부상' : ''}
                      </small>
                    </div>
                  </button>
                  {playing && own ? (
                    <select
                      aria-label={p.name + ' 출전 역할'}
                      disabled={injured}
                      value={v.role}
                      onChange={(e) =>
                        summerAction({ type: 'role', role: e.target.value as SummerMember['role'], id: p.id })
                      }
                    >
                      {choiceKeys.map((k) => (
                        <option key={k} value={k}>
                          {roles[k]} · {roleMinutes[k]}분
                        </option>
                      ))}
                      <option value="rest">휴식</option>
                    </select>
                  ) : (
                    <span className="sl-sky">{tag}</span>
                  )}
                </div>
              );
            })}
            {!roster.length && (
              <p className="sl-empty">자격을 갖춘 선수가 없어 대회 한정 연습 선수가 출전합니다.</p>
            )}
            {playing && (
              <small>남는 자리는 연습 선수가 채웁니다. 감독 지휘 시 직접 교체할 수 있습니다.</small>
            )}
            {own && !playing && !archive && m && <Decisions key={m.player.id} s={s} t={t} m={m} />}
          </div>
          {!playing && (
            <div className="sl-results">
              {results.map((g) => (
                <div key={g.gameId}>
                  <small>{g.round}차전</small>{' '}
                  <span>
                    {g.awayTeamId}　{g.awayScore}
                  </span>
                  <b>–</b>
                  <span>
                    {g.homeScore}　{g.homeTeamId}
                  </span>
                </div>
              ))}
            </div>
          )}
          <Table s={s} />
        </div>
        {m ? (
          <Film key={m.player.id} s={s} m={m} />
        ) : (
          <div className="sl-note">다른 구단을 선택하면 참가 선수의 기록을 확인할 수 있습니다.</div>
        )}
      </div>
    </>
  );
}

export function SummerCenter({ summer: s, archive = false }: { summer: Summer; archive?: boolean }) {
  const team = useGameStore((st) => st.teams.find((t) => t.id === s.user))!;
  const title =
    s.phase === 'invites'
      ? '24시간 초청 경쟁'
      : s.phase === 'options'
        ? '루키 계약'
        : s.phase === 'games'
          ? '라스베이거스 서머리그'
          : s.phase === 'priority'
            ? '계약 심사'
            : '서머리그 결산';
  const time =
    s.phase === 'invites'
      ? 24 - s.market.hour + '시간 남음'
      : s.phase === 'priority'
        ? 48 - s.hours + '시간 남음'
        : s.phase === 'options'
          ? '6월 30일'
          : s.phase === 'games'
            ? s.round + 1 + ' / 5차전'
            : '75경기 종료';
  const index = Object.keys(labels).indexOf(s.phase);
  return (
    <section className="sl panel" id={archive ? 'sl-archive' : 'sl-center'}>
      <header className="sl-head">
        <div>
          <small>
            {s.year}　/　LAS VEGAS　·　{team.id}
          </small>
          <h2>{title}</h2>
        </div>
        <div className="sl-clock">
          {s.phase === 'options' ? <ShieldCheck size={20} /> : <Clock3 size={19} />}
          {time}
        </div>
      </header>
      <nav className="sl-track">
        {Object.values(labels).map((v, i) => (
          <span className={i === index ? 'current' : i < index ? 'past' : ''} key={v}>
            {i < index ? <Check size={14} /> : <i>0{i + 1}</i>}
            {v}
          </span>
        ))}
      </nav>
      <div className="sl-body">
        {!!s.arrivals?.length && (
          <section className="sl-section sl-receipt" id="sl-arrival-results" aria-label="해외 합류 결과">
            <h3>해외 합류 결과</h3>
            {s.arrivals.map(v=><p key={v.id} data-arrived={v.id} data-status={v.status}>
              <strong>{v.name}</strong>　{v.status==='signed'?'정규 계약 체결 · 첫해 '+money(v.salary):v.status==='full'?'정규 15명으로 빈자리 없음 · 미계약':v.status==='cap'?'이월 하드캡 여유 부족 · 미계약':'계약 조건 미충족'}
            </p>)}
          </section>
        )}
        {s.phase === 'invites' ? (
          <InviteDesk s={s} t={team} />
        ) : s.phase === 'options' ? (
          <Options s={s} t={team} />
        ) : (
          <Squad s={s} t={team} archive={archive} />
        )}
      </div>
    </section>
  );
}
