import { useState } from 'react';
import { ArrowUpRight, Binoculars, CalendarClock, Check } from 'lucide-react';
import type { DraftProspect, ScoutingState, ScoutStaffMember } from '../types/game';
import { useGameStore } from '../store/gameStore';
import { draftDay, getScoutTripDays, MAX_ITINERARY } from '../engine/scoutingEngine';
import { publicRank, scoutZone, scoutTraits, TRIP_COST, TRIP_BUDGET } from '../engine/draftIntel';
import { addDaysIso, formatMoney } from '../utils/format';

export function ScoutAssignment({
  s,
  pool,
  scout,
  open,
}: {
  s: ScoutingState;
  pool: DraftProspect[];
  scout: ScoutStaffMember;
  open: (id: string) => void;
}) {
  const { currentDate, dispatchItinerary, cancelScout } = useGameStore();
  const [zone, setZone] = useState('');
  const [pos, setPos] = useState('');
  const [age, setAge] = useState('');
  const [band, setBand] = useState('all');
  const [chosen, setChosen] = useState<string[]>([]);
  const busy = !!scout.assignedProspectId;
  const traits = scoutTraits(scout);
  const remaining = (s.tripBudget ?? TRIP_BUDGET) - (s.tripSpent ?? 0);
  const max = Math.max(0, Math.min(MAX_ITINERARY, Math.floor(remaining / TRIP_COST)));
  const reserved = new Set(s.staff.flatMap((v) => [v.assignedProspectId, ...(v.itinerary ?? [])]));
  const zones = [...new Set(pool.map(scoutZone))].sort((a, b) => a.localeCompare(b, 'ko'));
  const available = pool.filter((p) => {
    const r = s.reports[p.id];
    if (reserved.has(p.id) || r.stage !== 'media') return false;
    const rank = publicRank(p, r);
    if ((zone && scoutZone(p) !== zone) || (pos && !p.pos.includes(pos)) || (age && p.age > Number(age)))
      return false;
    return (
      band === 'all' ||
      (band === 'star' && s.bigBoardIds.includes(p.id)) ||
      (band === 'top' && rank <= 14) ||
      (band === 'first' && rank > 14 && rank <= 30) ||
      (band === 'second' && rank > 30 && rank <= 60) ||
      (band === 'late' && rank > 60)
    );
  });
  const active = busy ? [scout.assignedProspectId!, ...(scout.itinerary ?? [])] : chosen;
  const duration = (p: DraftProspect) => getScoutTripDays(scout.region, s.reports[p.id].region);
  const plan = active.reduce<{ p: DraftProspect; date: string }[]>((stops, id, i) => {
    const p = pool.find((v) => v.id === id);
    if (!p) return stops;
    const start = stops.at(-1)?.date ?? currentDate;
    const date = busy && i === 0 ? scout.completeDate! : addDaysIso(start, duration(p));
    return [...stops, { p, date }];
  }, []);
  const late = (plan.at(-1)?.date ?? '') > draftDay(s);
  function toggle(id: string) {
    setChosen((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : prev.length < max ? [...prev, id] : prev
    );
  }
  return (
    <article className="panel dr-review">
      <div className="dr-line">
        <Binoculars size={16} />
        <h3>
          {scout.name} · {busy ? '파견 일정' : '연속 파견'}
        </h3>
        <span>
          {traits.group} 전문 · {traits.bias}
        </span>
        <small>남은 예산 {formatMoney(remaining)}</small>
      </div>
      <div className="dr-mission">
        {!busy && (
          <div>
            <div className="dr-filters">
              <select aria-label="관찰 지역" value={zone} onChange={(e) => setZone(e.target.value)}>
                <option value="">전체 지역</option>
                {zones.map((label) => (
                  <option key={label}>{label}</option>
                ))}
              </select>
              <select aria-label="관찰 포지션" value={pos} onChange={(e) => setPos(e.target.value)}>
                <option value="">포지션</option>
                {['PG', 'SG', 'SF', 'PF', 'C'].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <select aria-label="최대 나이" value={age} onChange={(e) => setAge(e.target.value)}>
                <option value="">전체 나이</option>
                {[18, 19, 20, 21, 22].map((k) => (
                  <option key={k} value={k}>
                    {k}세 이하
                  </option>
                ))}
              </select>
              <select aria-label="공개 순위 구간" value={band} onChange={(e) => setBand(e.target.value)}>
                <option value="all">공개 순위</option>
                <option value="star">내 빅보드</option>
                <option value="top">1~14위</option>
                <option value="first">15~30위</option>
                <option value="second">31~60위</option>
                <option value="late">61위 이후</option>
              </select>
            </div>
            <div className="dr-line">
              <span>미관찰 {available.length}명</span>
              <small>선택한 순서대로 방문</small>
              <button
                id="dr-fill-route"
                className="dr-text"
                disabled={max === 0 || !available.length}
                onClick={() => setChosen(available.slice(0, max).map((v) => v.id))}
              >
                상위 {Math.min(available.length, max)}명 선택
              </button>
            </div>
            <div className="dr-candidates">
              {available.map((p) => (
                <button
                  key={p.id}
                  disabled={!chosen.includes(p.id) && chosen.length >= max}
                  className="dr-candidate"
                  aria-pressed={chosen.includes(p.id)}
                  onClick={() => toggle(p.id)}
                >
                  <span>#{publicRank(p, s.reports[p.id])}</span>
                  <div>
                    <b>{p.name}</b>
                    <small>
                      {p.pos} · {p.age}세 · {scoutZone(p)}
                    </small>
                  </div>
                  <span>{duration(p)}일</span>
                  <span>{chosen.includes(p.id) ? <Check size={15} /> : '＋'}</span>
                </button>
              ))}
              {!available.length && <p className="dr-note">조건에 맞는 미관찰 선수가 없습니다.</p>}
            </div>
          </div>
        )}
        <div className="dr-route">
          <div className="dr-line">
            <CalendarClock size={16} />
            <b>
              {busy ? '진행 중' : '파견 계획'} · {plan.length}명
            </b>
            <small>{formatMoney(plan.length * TRIP_COST)}</small>
          </div>
          {plan.map(({ p, date }, i) => (
            <div key={p.id} className="dr-line">
              <span className="dr-number">{i + 1}</span>
              <button className="dr-text" onClick={() => open(p.id)}>
                {p.name}
                <ArrowUpRight size={13} />
              </button>
              <small>{date} 보고</small>
              {!busy && (
                <button className="dr-text" onClick={() => toggle(p.id)}>
                  제외
                </button>
              )}
            </div>
          ))}
          {!plan.length && (
            <p>
              {!max
                ? '이번 시즌 파견 예산을 소진했습니다.'
                : '첫 관찰 대상 선수를 최대 ' +
                  max +
                  '명 선택하세요. 추가 관찰은 선수별 보고서에서 요청할 수 있습니다.'}
            </p>
          )}
          {late && <div className="dr-alert">마지막 보고일이 지명일을 넘습니다. 인원을 줄이세요.</div>}
          {busy ? (
            <button
              className="btn"
              id="dr-stop-route"
              onClick={() => {
                setChosen([]);
                cancelScout(scout.id);
              }}
            >
              남은 일정 취소 · 미완료분 환불
            </button>
          ) : (
            <button
              className="btn btn-primary"
              id="dr-dispatch-route"
              disabled={late || !plan.length || chosen.length > max}
              onClick={() => {
                dispatchItinerary(scout.id, chosen);
                setChosen([]);
              }}
            >
              파견 확정
            </button>
          )}
          <div className="dr-note">
            한 명당 {formatMoney(TRIP_COST)} · 전담 지역 8일, 그 외 13일입니다. 비용은 예약 시 배정하며 진행
            중인 파견까지 취소할 수 있습니다.
          </div>
          <h4>지역별 관찰 경험</h4>
          <div className="dr-line">
            {Object.entries(scout.localVisits ?? {}).map(([place, count]) => (
              <span className="dr-tag" key={place}>
                {place} {count}회
              </span>
            ))}
            {!Object.keys(scout.localVisits ?? {}).length && (
              <small>관찰을 마치면 지역별 경험이 쌓입니다.</small>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
