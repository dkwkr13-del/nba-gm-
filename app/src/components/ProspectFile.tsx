import { useState } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  Star,
  ChevronRight,
  ArrowLeft,
  HeartPulse,
  Check,
  ClipboardList,
} from 'lucide-react';
import { combineGrade } from '../engine/draftCombine';
import { averages } from '../engine/draftClass';
import {
  traitLabels,
  workoutLabels,
  gradeBoard,
  interviewQuestions,
  focusNames,
  medicalNames,
  rangeText,
  scoutTraits,
  daysOld,
  TRIP_COST,
  TRIP_BUDGET,
} from '../engine/draftIntel';
import {
  draftDay,
  getCombineMeasurables,
  dispatchBlock,
  getScoutTripDays,
  workoutOpen,
} from '../engine/scoutingEngine';
import { teamNeed } from '../engine/draftSelection';
import { useGameStore } from '../store/gameStore';
import type {
  DraftProspect,
  ProspectScoutReport,
  ScoutingState,
  WorkoutFocus,
  InterviewTopic,
  DraftProjection,
} from '../types/game';

export type DetailTab = 'reports' | 'combine' | 'gym' | 'games';
export function RangeChart({ projection }: { projection: DraftProjection }) {
  return (
    <div className="dr-ranges">
      {(
        [
          ['현재 기량', projection.current],
          ['성장 상한', projection.ceiling],
        ] as const
      ).map(([name, range]) => (
        <div key={name}>
          <span>{name}</span>
          <b>{rangeText(range)}</b>
          <div className="dr-track">
            <div
              style={{
                left: ((range[0] - 45) * 100) / 54 + '%',
                width: ((range[1] - range[0]) * 100) / 54 + '%',
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function Observations({
  p,
  rep,
  s,
  date,
}: {
  p: DraftProspect;
  rep: ProspectScoutReport;
  s: ScoutingState;
  date: string;
}) {
  const { assignScout, cancelScout, offseason } = useGameStore();
  const tracking = s.staff.find((v) => v.assignedProspectId === p.id);
  const board = gradeBoard(p, rep, date);
  const visits = rep.visits ?? [];
  return (
    <>
      {board.split && <div className="dr-alert">평가가 엇갈립니다. 담당자별 관찰 근거를 대조하세요.</div>}
      {board.stale && (
        <div className="dr-alert">
          {board.sinceChange
            ? '마지막 관찰 뒤에 결장 또는 복귀가 있었습니다. 현재 몸 상태를 다시 확인하세요.'
            : '60일 넘은 관찰은 비중을 낮췄습니다. 최근 경기와 비교하세요.'}
        </div>
      )}
      {rep.grades ? (
        <>
          <div className="dr-six">
            {(Object.keys(traitLabels) as (keyof typeof traitLabels)[]).map((k) => (
              <div key={k}>
                {traitLabels[k]}
                <b data-grade={rep.grades![k]}>{rep.grades![k]}</b>
              </div>
            ))}
          </div>
          <div className="dr-pair">
            <b>강점</b>
            <span>{rep.strengths?.[0]}</span>
            <b>과제</b>
            <span>{rep.weaknesses?.[0]}</span>
          </div>
          <details className="dr-more">
            <summary>역할 전망과 리스크</summary>
            <p>
              {rep.trueRoleProjection} · {rep.currentReadiness}
            </p>
            <p>
              {rep.floorEstimate} → {rep.ceilingEstimate}
            </p>
            <p>{rep.riskNote}</p>
            <p>{rep.strengths?.slice(1).join(' · ')}</p>
            <p>{rep.weaknesses?.slice(1).join(' · ')}</p>
          </details>
        </>
      ) : (
        <p className="dr-note">
          공개 자료를 바탕으로 추정했습니다. 스카우트를 보내면 기술 등급과 강점, 보완점이 열립니다.
        </p>
      )}
      {visits.length > 0 && (
        <div className="dr-visits">
          <h4>
            <ClipboardList size={15} />
            관찰 원본 <small>최근 보고부터</small>
          </h4>
          {[...visits].reverse().map((v, i) => (
            <div key={i} className="dr-visit">
              <div className="dr-line">
                <b>{v.name}</b>
                <small>
                  {v.date} · 현장 {v.games}경기 {daysOld(v.date, date) > 60 ? '· 재관찰 권장' : ''}
                </small>
              </div>
              <small>{v.method}</small>
              <p>
                기량 {Math.max(45, Math.round(v.current - v.currentError))}–
                {Math.min(99, Math.round(v.current + v.currentError))}　상한{' '}
                {Math.max(45, Math.round(v.ceiling - v.ceilingError))}–
                {Math.min(99, Math.round(v.ceiling + v.ceilingError))}
              </p>
            </div>
          ))}
        </div>
      )}
      {rep.stage !== 'media' && !visits.length && rep.scoutName && (
        <small>
          보고 담당 · {rep.scoutName}　{rep.scoutedDate}
        </small>
      )}
      {!offseason &&
        (tracking ? (
          <div className="dr-line dr-note">
            <b>{tracking.name} 관찰 중</b>
            <small>{tracking.completeDate} 제출</small>
            <button className="btn btn-sm" onClick={() => cancelScout(tracking.id)}>
              {tracking.itinerary?.length ? '남은 ' + (tracking.itinerary.length + 1) + '명 취소' : '파견 취소'}
            </button>
          </div>
        ) : (
          <div className="dr-dispatch">
            <h4>
              {rep.stage === 'media' ? '현장 파견' : '추가 관찰'}
              <small>
                회당 ${TRIP_COST / 1000}K · 잔여 ${((s.tripBudget ?? TRIP_BUDGET) - (s.tripSpent ?? 0)) / 1000}K
              </small>
            </h4>
            {s.staff.map((v) => {
              const traits = scoutTraits(v);
              const why = dispatchBlock(s, v, rep, date);
              const repeat = rep.stage !== 'media';
              return (
                <button
                  key={v.id}
                  className="dr-dispatch-row"
                  id={'btn-dispatch-' + v.id}
                  title={why || traits.bias}
                  disabled={!!why}
                  onClick={() => assignScout(v.id, p.id)}
                >
                  <b>{v.name}</b>
                  <span>
                    {traits.group} · {traits.bias}
                  </span>
                  <strong>
                    {why ||
                      (repeat
                        ? '7일 · ' + (3 - (v.repeatTrips ?? 0)) + '회 남음'
                        : getScoutTripDays(v.region, rep.region) + '일')}
                  </strong>
                  {!why && <ChevronRight size={14} />}
                </button>
              );
            })}
          </div>
        ))}
    </>
  );
}

function Combine({ p, s, rep }: { p: DraftProspect; s: ScoutingState; rep: ProspectScoutReport }) {
  const c = rep.combine;
  const legacy = s.combineCompleted && !c;
  const full = c?.attendance === 'full' || legacy;
  const body = full || c?.attendance === 'limited';
  const v = body ? (c?.measurements ?? getCombineMeasurables(p)) : undefined;
  const before = rep.marketRank ?? p.rank;
  const parts = c?.parts;
  const grades = parts
    ? ([
        ['신체', parts.body, 15],
        ['운동', parts.exercise, 25],
        ['기술', parts.drills, 20],
        ['5대5', parts.scrim, 25],
        ['의료', parts.medical, 10],
        ['면담', parts.interview, 5],
      ] as const)
    : [];
  return (
    <>
      <h4>
        시카고 컴바인
        <small>
          {!s.combineCompleted
            ? s.combineDate + ' 예정'
            : full
              ? '참가'
              : body
                ? '부분 참가'
                : c?.attendance === 'outside'
                  ? '미초청'
                  : '불참'}
        </small>
      </h4>
      {c?.score !== undefined && (
        <div className="dr-combine-score">
          <div className="dr-line">
            <b>
              {c.score}점 · {combineGrade(c.score)}
            </b>
            {c.star && <span className="dr-tag">컴바인 스타</span>}
            <small>
              공개 순위 #{before} → #{c.rank}
            </small>
          </div>
          <div className="dr-six">
            {grades.map(([label, score, max]) => (
              <div key={label}>
                {label}
                <b>
                  {score}/{max}
                </b>
              </div>
            ))}
          </div>
        </div>
      )}
      {v ? (
        <>
          <div className="dr-grid">
            {[
              ['맨발 신장', v.barefootHeight],
              ['윙스팬', v.wingspan],
              ['스탠딩 리치', v.standingReach],
              ['최대 수직 점프', full ? v.maxVertical : '—'],
              ['레인 민첩성', full ? v.laneAgility : '—'],
              ['¾ 코트 질주', full ? v.threeQuarterSprint : '—'],
              ['벤치프레스', full ? v.benchPress : '—'],
              ['슈팅 드릴', c?.makes !== undefined ? c.makes + '/15' : '—'],
            ].map(([k, x]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{x}</b>
              </div>
            ))}
          </div>
          {c?.skills && (
            <div className="dr-pair">
              <b>기술 드릴</b>
              <span>
                볼 핸들링 {c.skills.handle} · 픽앤롤 {c.skills.pickRoll}/10 · 패스 {c.skills.passing}/10
              </span>
              <b>5대5</b>
              <span>{c.scrimmage ?? '상위 20명 미참가 · 중립 점수 적용'}</span>
              <b>공개 면담</b>
              <span>경기 상황 판단 {c.publicInterview}등급</span>
            </div>
          )}
          {full ? <p>{v.athleticVerdict}</p> : <p>신체 측정과 공개 메디컬만 참가했습니다.</p>}
        </>
      ) : (
        <div className="dr-note">
          {!s.combineCompleted
            ? '5월에 공개 순위 상위 80명의 초청 결과와 측정 기록을 발표합니다.'
            : c?.attendance === 'outside'
              ? '초청 기준인 공개 순위 80위 밖입니다.'
              : '컴바인에 참가하지 않았습니다.'}
          {s.combineCompleted && ' 구단 워크아웃에서는 별도 검사가 가능합니다.'}
        </div>
      )}
      {c && body && (
        <div className="dr-line dr-note">
          <HeartPulse size={16} />
          공개 메디컬
          <b className={c.medical === 'review' ? 'dr-down' : ''}>{medicalNames[c.medical]}</b>
        </div>
      )}
      <small>게임에서 생성한 측정치와 의료진 의견입니다.</small>
    </>
  );
}

function Workout({ p, rep, s }: { p: DraftProspect; rep: ProspectScoutReport; s: ScoutingState }) {
  const { inviteToPrivateWorkout, interviewFollowUp, currentDate, playoffs, offseason } = useGameStore();
  const [topic, setTopic] = useState<InterviewTopic>('role');
  const [focus, setFocus] = useState<WorkoutFocus>('shooting');
  const back = rep.setbacks?.at(-1)?.returnOn;
  const resting = back && currentDate < back;
  const open = !offseason && workoutOpen(s, currentDate, Boolean(playoffs));
  const status = rep.workoutStatus ?? 'none';
  const w = rep.workout;
  return (
    <>
      <h4>
        비공개 워크아웃
        <small>
          {workoutLabels[status]}　{rep.workoutDate}
        </small>
      </h4>
      {status === 'completed' ? (
        <>
          <div className="dr-fit">
            <b>{rep.tacticalFitPct}%</b>
            <div>
              <strong>전술 적합도</strong>
              <p>{rep.tacticalFitNote}</p>
            </div>
          </div>
          {w && (
            <>
              <div className="dr-drills">
                {w.drills.map((d, i) => (
                  <div key={d.label}>
                    <span>
                      {d.label}
                      {i === 0 ? ' · 집중' : ''}
                    </span>
                    <div className="dr-track">
                      <div style={{ width: (d.score * 100) / d.attempts + '%' }} />
                    </div>
                    <b>
                      {d.score}/{d.attempts}
                    </b>
                  </div>
                ))}
              </div>
              <div className="dr-note">
                <b>개별 면담　{w.topic && interviewQuestions[w.topic]}</b>
                <p>“{w.interview}”</p>
                {w.followUp ? (
                  <>
                    <b>추가 질문　{interviewQuestions[w.followUp.topic]}</b>
                    <p>“{w.followUp.answer}”</p>
                  </>
                ) : (
                  !offseason && (
                    <details className="dr-more">
                      <summary>추가 질문 1회</summary>
                      {(Object.keys(interviewQuestions) as InterviewTopic[])
                        .filter((q) => q !== w.topic)
                        .map((q) => (
                          <button key={q} className="dr-follow" onClick={() => interviewFollowUp(p.id, q)}>
                            {interviewQuestions[q]} <ChevronRight size={13} />
                          </button>
                        ))}
                    </details>
                  )
                )}
              </div>
              <p>
                구단 메디컬　<b>{medicalNames[w.medical]}</b>
              </p>
              {w.caution && <div className="dr-alert">{w.caution}</div>}
              {w.leaked && <div className="dr-alert">훈련 영상 유출 · 다른 구단도 드릴을 확인했습니다.</div>}
            </>
          )}
          <div className="dr-pair">
            <b>훈련 태도</b>
            <span>{rep.workEthicGrade}</span>
            <b>유사 유형</b>
            <span>{rep.nbaComp}</span>
            <b>재측정</b>
            <span>
              윙스팬 {rep.combineEarly?.wingspan} · 점프 {rep.combineEarly?.maxVertical}
            </span>
          </div>
        </>
      ) : status === 'declined' ? (
        <div className="dr-alert">{rep.workoutDeclineReason} 초청 한 자리를 돌려받았습니다.</div>
      ) : rep.booking ? (
        <div className="dr-note">
          <b>
            {rep.booking.trainOn ?? rep.booking.replyOn} {status === 'invited' ? '회신' : '훈련'} 예정
          </b>
          <p>
            {rep.booking.invited} 초청 · {focusNames[rep.booking.focus]} 집중
          </p>
          상단의 다음 일정 버튼으로 진행할 수 있습니다.
        </div>
      ) : (
        <>
          <p>1대1 드릴에서 중점적으로 점검할 기술을 고르세요. 선택한 분야는 코치진이 더 자세히 평가합니다.</p>
          <div className="dr-switch">
            {(Object.keys(focusNames) as WorkoutFocus[]).map((k) => (
              <button key={k} aria-pressed={focus === k} onClick={() => setFocus(k)}>
                {focusNames[k]}
              </button>
            ))}
          </div>
          <label className="dr-line">
            개별 면담
            <select
              id="dr-interview-topic"
              value={topic}
              onChange={(e) => setTopic(e.target.value as InterviewTopic)}
            >
              {(Object.keys(interviewQuestions) as InterviewTopic[]).map((q) => (
                <option key={q} value={q}>
                  {interviewQuestions[q]}
                </option>
              ))}
            </select>
          </label>
          <div className="dr-pair">
            <b>에이전트</b>
            <span>1~3일 뒤 회신 · 거절 시 한도 복구</span>
            <b>구단 방문</b>
            <span>수락 2~4일 뒤 드릴과 심층 면담, 신체 검사</span>
          </div>
          <button
            id="btn-invite-workout"
            className="btn btn-primary"
            disabled={!open || !!resting || s.workoutsUsed >= s.workoutsMax}
            onClick={() => inviteToPrivateWorkout(p.id, focus, topic)}
          >
            <CalendarDays size={15} />
            {offseason || currentDate >= draftDay(s)
              ? '초청 종료'
              : resting
                ? '회복 중 · ' + back + '부터 초청 가능'
                : !open
                  ? '정규시즌 종료 후 개방'
                  : s.workoutsUsed >= s.workoutsMax
                    ? '초청 한도 소진'
                    : '초청장 보내기 · 잔여 ' + (s.workoutsMax - s.workoutsUsed) + '명'}
          </button>
          <small>선수당 최대 6개 구단을 방문합니다. 지명 예상 구간에 따라 초청이 거절될 수 있습니다.</small>
        </>
      )}
    </>
  );
}

function Games({ p, rep }: { p: DraftProspect; rep: ProspectScoutReport }) {
  const games = rep.games ?? [];
  const avg = averages(games);
  return (
    <>
      <h4>
        공개 순위 추이 <small>초기 #{p.rank}</small>
      </h4>
      <div className="dr-rank-trend">
        {(rep.history ?? []).map((h) => (
          <div key={h.date}>
            {h.date.slice(5)}
            <b>#{h.rank}</b>
          </div>
        ))}
        {rep.combine && (
          <div>
            컴바인<b>#{rep.combine.rank}</b>
          </div>
        )}
      </div>
      <h4>
        {games.some(g=>g.club)?'독립 리그 · 가상 경기':'공개 경기'}{' '}
        <small>
          출전 {avg.played}경기 · 결장 {avg.missed}경기
        </small>
      </h4>
      {rep.setbacks?.map((v) => (
        <small key={v.date}>
          {v.date} 게임 내 부상 · {v.returnOn} 출전 제한 해제
        </small>
      ))}
      {!games.length ? (
        <p>소속팀 경기가 끝나면 기록이 쌓입니다.</p>
      ) : (
        <>
          <div className="dr-note">
            평균 {avg.points.toFixed(1)}득점 · {avg.rebounds.toFixed(1)}리바운드 · {avg.assists.toFixed(1)}도움
          </div>
          <div className="dr-log">
            <table>
              <thead>
                <tr>
                  {['일자', '팀 점수', '분', '득점', '리바운드', '도움'].map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...games].reverse().map((g) =>
                  !g.minutes ? (
                    <tr key={g.date}>
                      <td>{g.date.slice(5)}</td>
                      <td colSpan={5} className="dr-down">
                        {g.healthyDnp?'벤치 대기':'부상 관리 · 결장'}
                      </td>
                    </tr>
                  ) : (
                    <tr key={g.date}>
                      <td>{g.date.slice(5)}</td>
                      <td className={g.teamPoints > g.opponentPoints ? 'dr-up' : 'dr-down'}>
                        {g.teamPoints}–{g.opponentPoints}
                      </td>
                      <td>{g.minutes}</td>
                      <td>{g.points}</td>
                      <td>{g.rebounds}</td>
                      <td>{g.assists}</td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
      <small>이 세이브에서 진행된 유망주 경기만 집계합니다.</small>
    </>
  );
}

export function ProspectFile({
  p,
  s,
  detail,
  setDetail,
  back,
  select,
  comparison,
  compare,
}: {
  p: DraftProspect;
  s: ScoutingState;
  detail: DetailTab;
  setDetail: (tab: DetailTab) => void;
  back: () => void;
  select: (p: DraftProspect) => void;
  comparison: string[];
  compare: (id: string) => void;
}) {
  const { teams, userTeamId, currentDate, offseason, toggleBigBoardProspect } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId)!;
  const rep = s.reports[p.id];
  if (!rep) return null;
  const { projection, rank } = gradeBoard(p, rep, currentDate);
  const selected = offseason?.selections.find((v) => v.prospect.id === p.id);
  const slot = offseason?.pickSlots[offseason.currentPickIdx];
  const mine = slot?.ownerTeamId === userTeamId && offseason?.stage === 'draft';
  const signed = offseason?.udfaSignedIds.includes(p.id);
  const udfa = offseason?.summer?.phase==='invites'&&!offseason.summer.market.winners[p.id]&&!signed;
  const star = s.bigBoardIds.includes(p.id),
    inCompare = comparison.includes(p.id);
  const tabs = [
    ['reports', '관찰 보고'],
    ['games', '경기 기록'],
    ['combine', '컴바인'],
    ['gym', '워크아웃'],
  ] as const;
  return (
    <article className="dr-file panel">
      <div className="dr-profile">
        <button className="btn btn-sm dr-back" onClick={back}>
          <ArrowLeft size={13} />
          명단
        </button>
        <div className="dr-line">
          <b className="dr-number">#{rank}</b>
          <h3>{p.name}</h3>
          <button
            id="btn-dossier-star"
            aria-label="내 빅보드 등록"
            aria-pressed={star}
            onClick={() => toggleBigBoardProspect(p.id)}
          >
            <Star size={18} fill={star ? 'currentColor' : 'none'} />
          </button>
        </div>
        <p>
          {p.pos}　{p.age}세　
          {p.measurements
            .split('/')
            .slice(0, 2)
            .map((x) => x.trim())
            .join(' / ')}
          　·　{p.origin}
        </p>
        <div className="dr-line">
          <span className="dr-tag">{teamNeed(team, p).reason}</span>
          <small>{projection.sources ? '관측 출처 ' + projection.sources + '개' : '공개 자료 기반'}</small>
          <button
            className="dr-text"
            disabled={!inCompare && comparison.length >= 3}
            onClick={() => compare(p.id)}
          >
            {inCompare ? (
              <>
                <Check size={14} />
                비교 중
              </>
            ) : (
              '＋ 비교'
            )}
          </button>
        </div>
        {rep.setbacks?.length && (
          <small>
            부상 결장 {averages(rep.games ?? []).missed}경기 ·{' '}
            {rep.setbacks.at(-1)!.returnOn > currentDate ? '회복 중' : '출전 가능'}
          </small>
        )}
        <RangeChart projection={projection} />
        <small>추정 범위 · 지명 전 실제 기량과 성장 상한은 비공개</small>
        {selected ? (
          <div className="dr-note">
            {selected.teamId} · 전체 #{selected.pickNumber} 지명
          </div>
        ) : signed ? (
          <div className="dr-note">신인 계약 완료</div>
        ) : (
          (mine || udfa) && (
            <button
              className="btn btn-primary"
              id={mine ? 'btn-dossier-draft' : 'btn-dossier-udfa'}
              onClick={() => select(p)}
            >
              {mine ? '#' + slot.pickNumber + ' 지명 검토' : '서머리그 초청 · 주요 교체'}
              <ArrowUpRight size={14} />
            </button>
          )
        )}
      </div>
      <div className="dr-switch">
        {tabs.map(([key, label]) => (
          <button key={key} id={'dr-' + key} aria-pressed={detail === key} onClick={() => setDetail(key)}>
            {label}
          </button>
        ))}
      </div>
      <div className="dr-sections">
        {detail === 'reports' && (
          <>
            <div>
              <strong>{p.archetype}</strong>
              <p>{p.summary.replaceAll('[', '').replaceAll(']', '')}</p>
            </div>
            <Observations p={p} rep={rep} s={s} date={currentDate} />
          </>
        )}
        {detail === 'combine' && <Combine p={p} rep={rep} s={s} />}
        {detail === 'gym' && <Workout p={p} rep={rep} s={s} />}
        {detail === 'games' && <Games p={p} rep={rep} />}
      </div>
    </article>
  );
}
