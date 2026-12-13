import { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Binoculars,
  CalendarClock,
  Check,
  ChevronRight,
  GitCompareArrows,
  Search,
  Star,
} from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { workoutLabels, gradeBoard, rangeText, scoutTraits, medicalNames } from '../engine/draftIntel';
import { draftDay, nextScoutDate, workoutOpen } from '../engine/scoutingEngine';
import { orderByPublicRank } from '../engine/draftSelection';
import { ProspectWorldPanel } from './ProspectWorld';
import { eligibleClass } from '../engine/prospectWorld';
import { ScoutAssignment } from './ScoutAssignment';
import { ProspectFile, type DetailTab } from './ProspectFile';
import { Comparison, LotteryReport, Results, CombineResults } from './DraftReports';
import type { DraftProspect, ScoutingState } from '../types/game';
import './draftCenter.css';

type View = 'world' | 'staff' | 'board' | 'compare' | 'visits' | 'combine' | 'lottery' | 'results';

export function DraftCenter({ s, select }: { s: ScoutingState; select: (p: DraftProspect) => void }) {
  const {
    currentDate,
    upcomingDraftClass,
    offseason,
    playoffs,
    advanceScoutEvent,
    toggleBigBoardProspect,
    moveBigBoardProspect,
  } = useGameStore();
  const columns = useRef<HTMLDivElement>(null);
  const [panel, setView] = useState<View>(() => {
    const route = useGameStore.getState().openingPanel;
    return route === 'archive' || route === 'world' ? 'world' : route === 'lottery' ? 'lottery' : 'board';
  });
  const view = offseason && panel === 'staff' ? 'board' : panel;
  const [staffId, setStaffId] = useState('');
  const scout = s.staff.find((v) => v.id === staffId) ?? s.staff[0];
  const [shortlist, setShortlist] = useState(false);
  const [detail, setDetail] = useState<DetailTab>('reports');
  const [selected, setSelected] = useState('');
  const [historyId, setHistoryId] = useState('');
  const [mobileDetail, setMobileDetail] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState('');
  const [status, setStatus] = useState('');
  const [region, setRegion] = useState('');
  const [comparison, setComparison] = useState<string[]>([]);
  const pool = useMemo(() => orderByPublicRank(eligibleClass(s,upcomingDraftClass), s.reports), [upcomingDraftClass, s]);
  const eligible = new Set(offseason?.availableProspects.map((p) => p.id) ?? pool.map((p) => p.id));
  const reports = pool.map(p=>s.reports[p.id]).filter(Boolean);
  const trips = reports.filter((v) => v.stage !== 'media').length;
  const booked = pool.filter((p) => s.reports[p.id]?.workoutStatus && s.reports[p.id].workoutStatus !== 'none');
  const completed = booked.filter((p) => s.reports[p.id].workoutStatus === 'completed').length;
  const working = s.staff.filter((v) => v.assignedProspectId);
  const pending = nextScoutDate(s);
  const openForInvites = !offseason && workoutOpen(s, currentDate, !!playoffs);
  const compare = (id: string) =>
    setComparison((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  const getList = (ids: string[]) => ids.flatMap((id) => pool.find((p) => p.id === id) ?? []);
  function reset() {
    setQuery('');
    setStatus('');
    setPos('');
    setRegion('');
    setSelected('');
    setHistoryId('');
    setMobileDetail(false);
  }
  function focusDossier() {
    requestAnimationFrame(() => {
      const el = columns.current;
      if (!el) return;
      if (window.matchMedia('(max-width:1110px)').matches) el.scrollIntoView({ block: 'start' });
      else {
        const row = el.querySelector<HTMLElement>('.dr-row[data-selected=true]');
        const list = el.querySelector<HTMLElement>('.dr-list');
        if (row && list)
          list.scrollTop +=
            row.getBoundingClientRect().top - list.getBoundingClientRect().top - list.clientHeight / 2;
      }
    });
  }
  const open = (id: string, tab: DetailTab = 'reports') => {
    setShortlist(false);
    reset();
    setView('board');
    setSelected(id);
    setHistoryId(eligible.has(id) ? '' : id);
    setMobileDetail(true);
    setDetail(tab);
    focusDossier();
  };
  const filters: [string, string][] = [
    ['', '관찰 상태'],
    ['media', '공개 자료'],
    ['tracking', '파견 중'],
    ['scouted', '관찰 완료'],
    ['workout', '훈련 완료'],
    ['pending', '초청 진행'],
    ['split', '의견 차이'],
    ['stale', '재관찰 필요'],
    ['medical', '메디컬 주의'],
    ['missed', '결장 이력'],
  ];
  const filtered = (shortlist ? getList(s.bigBoardIds) : pool).filter((p) => {
    const r = s.reports[p.id];
    if (!r || (!shortlist && !eligible.has(p.id))) return false;
    if (query && ![p.name, p.origin, p.archetype].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
      return false;
    if ((pos && !p.pos.includes(pos)) || (region && r.region !== region)) return false;
    if (status === 'tracking')
      return working.some((v) => v.assignedProspectId === p.id || v.itinerary?.includes(p.id));
    if (status === 'pending') return r.workoutStatus === 'invited' || r.workoutStatus === 'scheduled';
    if (status === 'missed') return !!r.setbacks?.length;
    if (status === 'medical')
      return ['review', 'monitor'].includes(r.workout?.medical ?? r.combine?.medical ?? '');
    if (status === 'split' || status === 'stale') return gradeBoard(p, r, currentDate)[status];
    return !status || status === r.stage;
  });
  // 이미 지명된 선수도 초청 이력과 비교 탭에서는 당시 보고서를 계속 열 수 있다.
  const historical =
    historyId && selected === historyId && !shortlist && !query && !status && !region && !pos
      ? pool.find((p) => p.id === selected)
      : undefined;
  const current = historical ?? filtered.find((p) => p.id === selected) ?? filtered[0];
  const tabs: [View, string][] = [
    ['board', '선수 보드'],
    ['compare', '비교 ' + comparison.length + '/3'],
    ['visits', '워크아웃 ' + s.workoutsUsed + '/' + s.workoutsMax],
    ['lottery', '로터리'],
  ];
  if (s.combineCompleted && reports.some((r) => r.combine)) tabs.splice(3, 0, ['combine', '컴바인']);
  if(s.world)tabs.splice(1,0,['world','대학·해외 리그']);
  if (offseason || s.archive?.length) tabs.push(['results', '지명 결과']);
  const latest = offseason?.selections.at(-1);
  return (
    <section className="dr-center">
      {!offseason && (
        <div className="dr-staff">
          {s.staff.map((v) => {
            const traits = scoutTraits(v);
            return (
              <button
                key={v.id}
                id={'dr-plan-' + v.id}
                data-busy={!!v.assignedProspectId}
                aria-pressed={view === 'staff' && scout.id === v.id}
                onClick={() => {
                  setStaffId(v.id);
                  setView('staff');
                }}
              >
                <span className="dr-line">
                  <Binoculars size={15} />
                  <b>{v.name}</b>
                  <small>
                    {v.region === 'domestic' ? '미국' : '해외'} {traits.years}년
                  </small>
                </span>
                <span>
                  {traits.group} 전문 · {traits.bias}
                </span>
                <small>
                  {v.assignedProspectId
                    ? v.assignedProspectName +
                      ' · ' +
                      v.completeDate?.slice(5) +
                      (v.itinerary?.length ? ' 외 ' + v.itinerary.length + '명' : '')
                    : '연속 파견 설정 › 추가 관찰 ' + (3 - (v.repeatTrips ?? 0)) + '회'}
                </small>
              </button>
            );
          })}
          <div className="dr-calendar">
            <div className="dr-line">
              <CalendarClock size={16} />
              <b>{pending ? '다음 일정' : '시카고 컴바인'}</b>
              <small>{pending ?? (s.combineCompleted ? '공개됨' : s.combineDate)}</small>
            </div>
            {pending ? (
              <button className="btn btn-sm" id="btn-next-scout-event" onClick={advanceScoutEvent}>
                {playoffs ? '다음 일정까지 진행' : '경기 포함 시즌 진행'} <ChevronRight size={13} />
              </button>
            ) : (
              <>
                <span>
                  관찰 완료 {trips}명 · 훈련 완료 {completed}명
                </span>
                <small>
                  {openForInvites
                    ? '워크아웃 초청 가능'
                    : currentDate >= draftDay(s)
                      ? '초청 마감'
                      : '정규시즌 종료 후 워크아웃'}
                </small>
              </>
            )}
          </div>
        </div>
      )}
      {latest && (
        <div className="dr-line dr-latest">
          <span className="dr-number">#{latest.pickNumber}</span>
          <b>
            {latest.teamId} · {latest.prospect.name}
          </b>
          <span>{latest.reason}</span>
          <small>공개 #{latest.publicRank ?? latest.prospect.rank}</small>
          <button className="dr-text" onClick={() => setView('results')}>
            전체 지명 결과 <ChevronRight size={14} />
          </button>
        </div>
      )}
      <div className="dr-nav">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            id={id === 'results' ? 'btn-board-results' : 'dr-tab-' + id}
            aria-pressed={id === view}
            onClick={() => {
              setView(id);
              setMobileDetail(false);
            }}
          >
            {label}
          </button>
        ))}
        <small>
          {s.draftYear} 클래스 · {pool.length}명
        </small>
      </div>
      {view==='world'&&s.world&&<ProspectWorldPanel s={s} w={s.world} open={open}/>}
      {view === 'board' && (
        <div className="dr-columns" ref={columns} data-detail={mobileDetail && !!current}>
          <article className="panel dr-board">
            <div className="dr-switch">
              <button
                id="btn-board-consensus"
                aria-pressed={!shortlist}
                onClick={() => {
                  reset();
                  setShortlist(false);
                }}
              >
                공개 순위 {eligible.size}
              </button>
              <button
                id="btn-board-bigboard"
                aria-pressed={shortlist}
                onClick={() => {
                  reset();
                  setShortlist(true);
                }}
              >
                ★ 내 빅보드 {s.bigBoardIds.length}
              </button>
            </div>
            <div className="dr-filters">
              <label>
                <Search size={14} />
                <input
                  placeholder="이름 · 소속 검색"
                  id="input-scout-search"
                  aria-label="이름 및 소속 검색"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setSelected('');
                  }}
                />
              </label>
              <select value={pos} aria-label="포지션" onChange={(e) => setPos(e.target.value)}>
                <option value="">포지션</option>
                {['PG', 'SG', 'SF', 'PF', 'C'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <select value={region} aria-label="지역" onChange={(e) => setRegion(e.target.value)}>
                <option value="">지역</option>
                <option value="domestic">미국</option>
                <option value="international">해외</option>
              </select>
              <select value={status} aria-label="관찰 상태" onChange={(e) => setStatus(e.target.value)}>
                {filters.map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div className="dr-list" key={query + pos + status + region + shortlist}>
              <div className="dr-row dr-cols">
                <span>관심</span>
                <span>{shortlist ? '내 순위' : '순위'}</span>
                <span>선수</span>
                <span>기량</span>
                <span>상한</span>
                <span>관찰</span>
                <span>비교</span>
              </div>
              {filtered.map((p) => {
                const r = s.reports[p.id],
                  v = gradeBoard(p, r, currentDate),
                  index = s.bigBoardIds.indexOf(p.id);
                const diff = p.rank - v.rank;
                const observing = working.some(
                  (c) => c.assignedProspectId === p.id || c.itinerary?.includes(p.id)
                );
                const inCompare = comparison.includes(p.id);
                const label = !eligible.has(p.id)
                  ? '지명 완료'
                  : observing
                    ? '파견 중'
                    : r.workoutStatus && r.workoutStatus !== 'none'
                      ? workoutLabels[r.workoutStatus]
                      : v.split
                        ? '이견 있음'
                        : v.stale
                          ? '재관찰'
                          : r.stage === 'scouted'
                            ? '관찰 완료'
                            : '공개';
                return (
                  <div
                    key={p.id}
                    className="dr-row"
                    data-selected={p.id === current?.id}
                    onClick={() => {
                      setSelected(p.id);
                      setHistoryId('');
                      setMobileDetail(true);
                      if (window.innerWidth <= 1110) focusDossier();
                    }}
                  >
                    <button
                      aria-pressed={index >= 0}
                      aria-label={p.name + ' 관심 등록'}
                      className="dr-star"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleBigBoardProspect(p.id);
                      }}
                    >
                      <Star size={15} fill={index >= 0 ? 'currentColor' : 'none'} />
                    </button>
                    {shortlist ? (
                      <div className="dr-order">
                        <button
                          aria-label="순위 올리기"
                          disabled={index === 0}
                          onClick={(e) => {
                            e.stopPropagation();
                            moveBigBoardProspect(p.id, 'up');
                          }}
                        >
                          <ArrowUp size={12} />
                        </button>
                        {index + 1}
                        <button
                          disabled={index === s.bigBoardIds.length - 1}
                          aria-label="순위 내리기"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveBigBoardProspect(p.id, 'down');
                          }}
                        >
                          <ArrowDown size={12} />
                        </button>
                      </div>
                    ) : (
                      <div className="dr-rank">
                        {v.rank}
                        {diff !== 0 && (
                          <em className={diff > 0 ? 'dr-up' : 'dr-down'}>
                            {diff > 0 ? '▲' : '▼'}
                            {Math.abs(diff)}
                          </em>
                        )}
                      </div>
                    )}
                    <button className="dr-player">
                      <b>{p.name}</b>
                      <small>
                        {p.pos}　{p.age}세 · {r.region === 'domestic' ? '미국' : '해외'}
                      </small>
                    </button>
                    <span>{rangeText(v.projection.current)}</span>
                    <span>{rangeText(v.projection.ceiling)}</span>
                    <span className="dr-stage" data-stage={observing ? 'tracking' : r.stage}>
                      {label}
                    </span>
                    <button
                      className="dr-compare-add"
                      aria-label={p.name + ' 비교'}
                      aria-pressed={inCompare}
                      disabled={!inCompare && comparison.length >= 3}
                      onClick={(e) => {
                        e.stopPropagation();
                        compare(p.id);
                      }}
                    >
                      {inCompare ? <Check size={15} /> : <GitCompareArrows size={15} />}
                    </button>
                  </div>
                );
              })}
              {!filtered.length && (
                <div className="dr-empty">
                  {shortlist && !s.bigBoardIds.length
                    ? '별표를 눌러 내 지명 순서를 정하세요.'
                    : '조건에 맞는 선수가 없습니다.'}
                  <button
                    className="btn"
                    onClick={() => {
                      setShortlist(false);
                      reset();
                    }}
                  >
                    전체 명단 보기
                  </button>
                </div>
              )}
            </div>
            <div className="dr-foot">
              {shortlist
                ? '일괄 지명은 내 빅보드의 남은 선수를 먼저 선택합니다.'
                : '▲▼ 시즌 첫 순위 대비 변동 · 기량과 상한은 추정 범위입니다.'}
            </div>
          </article>
          {current && (
            <ProspectFile
              key={current.id}
              s={s}
              p={current}
              detail={detail}
              setDetail={setDetail}
              back={() => {
                setHistoryId('');
                setMobileDetail(false);
                focusDossier();
              }}
              select={select}
              comparison={comparison}
              compare={compare}
            />
          )}
        </div>
      )}
      {view === 'staff' && <ScoutAssignment key={scout.id} scout={scout} pool={pool} s={s} open={open} />}
      {view === 'compare' && <Comparison s={s} pool={getList(comparison)} open={open} compare={compare} />}
      {view === 'visits' && (
        <article className="dr-review panel">
          <div className="dr-line">
            <h3>초청 일정</h3>
            <b>잔여 {s.workoutsMax - s.workoutsUsed}명</b>
            <small>대기와 예약 포함 · 완료 {completed}명 · 선수별 최대 6개 구단</small>
            {!offseason && (
              <button
                className="btn btn-sm"
                onClick={() => {
                  reset();
                  setView('board');
                  setDetail('gym');
                }}
              >
                후보 선택
              </button>
            )}
          </div>
          <div className="dr-visit-grid">
            {booked.map((p) => {
              const r = s.reports[p.id],
                b = r.booking;
              return (
                <button key={p.id} onClick={() => open(p.id, 'gym')}>
                  <div className="dr-line">
                    <b>{p.name}</b>
                    <small>{p.pos}</small>
                    <span className="dr-tag">{workoutLabels[r.workoutStatus!]}</span>
                  </div>
                  <p>
                    {r.workoutStatus === 'completed'
                      ? '전술 적합도 ' +
                        r.tacticalFitPct +
                        '% · ' +
                        medicalNames[r.workout?.medical ?? 'unknown']
                      : r.workoutStatus === 'declined'
                        ? r.workoutDeclineReason
                        : b?.trainOn
                          ? b.trainOn + ' 구단 방문'
                          : b?.replyOn + ' 에이전트 회신'}
                  </p>
                  <small>{b?.invited ?? r.workoutDate} · 상세 보고서 열기</small>
                </button>
              );
            })}
          </div>
          {!booked.length && (
            <div className="dr-empty">
              선수 보드에서 유망주를 골라 워크아웃 탭을 여세요. 초청은 정규시즌 종료 후부터 로터리 전까지
              가능합니다.
            </div>
          )}
        </article>
      )}
      {view === 'combine' && <CombineResults s={s} pool={pool} open={(id) => open(id, 'combine')} />}
      {view === 'lottery' && <LotteryReport />}
      {view === 'results' && <Results s={s} />}
    </section>
  );
}
