import { useState } from 'react';
import { Clock3, RotateCcw, ChevronRight, ClipboardCheck } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { getAvailableRotation } from '../engine/rotation';
import { focusCount, planMinutes } from '../engine/rotationMinutes';
import { hasMinuteRestriction, isBackToBackDate, shouldRestPlayerForGame } from '../engine/medicalEngine';
import { pactText } from '../engine/clubRelations';
import type { Player, Team } from '../types/game';
import './minutePlanner.css';

type Plan = Record<string, number>;
const clean = (team: Team, plan: Plan = {}) =>
  Object.fromEntries(team.players.flatMap((p) => (plan[p.id] ? [[p.id, plan[p.id]]] : [])));
export function MinutePlanner({ team }: { team: Team }) {
  const {
    schedule,
    playoffs,
    currentDate,
    offseason,
    liveMatch,
    setMinutePlan,
    playerStats,
    openPlayerProfile,
  } = useGameStore();
  const [draft, set] = useState<Plan>();
  const saved = clean(team, team.minutePlan),
    plan = draft ? clean(team, draft) : saved;
  const auto = Object.keys(plan).length === 0;
  const next = schedule.find((g) => !g.played && (g.homeTeamId === team.id || g.awayTeamId === team.id));
  const last = schedule.findLast(
    (g) =>
      g.played &&
      !g.isPreseason &&
      g.countsForStandings !== false &&
      (g.homeTeamId === team.id || g.awayTeamId === team.id)
  );
  const date = next?.date ?? currentDate,
    pre = !!next?.isPreseason;
  const cup = !!next?.eventType?.startsWith('nba_cup_');
  const playoff = !!playoffs || ['nba_cup_qf', 'nba_cup_sf', 'nba_cup_final'].includes(next?.eventType ?? '');
  const b2b = !!next && !pre && isBackToBackDate(last?.date, date);
  const other = next && (team.id === next.homeTeamId ? next.awayTeamId : next.homeTeamId);
  const preview = { ...team, minutePlan: auto ? undefined : plan };
  const lineup = getAvailableRotation(preview, b2b, playoff, date, cup, pre);
  const goals = planMinutes(preview, lineup, playoff, pre);
  const minutes = goals.reduce((s, n) => s + n, 0);
  const fixed = Object.keys(plan).length;
  const conflict = fixed >= focusCount;
  const locked = !!(liveMatch || offseason || playoffs?.stage === 'complete');
  const players = [...team.players].sort((a, b) => b.ovr - a.ovr);
  const active = players.filter((p) => plan[p.id]);
  const dirty = JSON.stringify(plan) !== JSON.stringify(saved);
  function include(id: string, value: number) {
    if (!id) return;
    const next = { ...plan };
    if (value) next[id] = value;
    else delete next[id];
    set(next);
  }
  function status(p: Player) {
    if (p.gLeagueAssigned) return 'G리그 배정';
    if (p.isTwoWay && playoffs) return '투웨이 출전 불가';
    if (p.injury) return '부상 재활';
    if (shouldRestPlayerForGame(p, b2b, playoff).resting) return '휴식';
    if (!lineup.some((v) => v.id === p.id)) return '명단 제외';
    return hasMinuteRestriction(p) ? '의료진 24분 제한' : '';
  }
  const pacts = (team.people?.pacts ?? []).filter((v) => v.status === 'open' && v.player);
  return (
    <section id="minutes" className="mp">
      <header className="mp-top">
        <div>
          <h2>
            <Clock3 size={18} /> 출전 시간 계획
          </h2>
          <small>
            {next
              ? date.slice(5) +
                ' · ' +
                (next.homeTeamId === team.id ? '홈' : '원정') +
                ' vs ' +
                other +
                (b2b ? ' · 백투백' : '') +
                (pre ? ' · 프리시즌' : '')
              : playoffs
                ? '플레이오프'
                : '시즌 종료'}
            　·　자동 교체 기준
          </small>
        </div>
        <div className="mp-total">
          <b>{minutes}</b>
          <small> / 240분</small>
        </div>
      </header>
      {pacts.length > 0 && (
        <aside className="mp-pacts">
          {pacts.map((v) => (
            <div key={v.id}>
              <ClipboardCheck size={16} />
              <b>{v.playerName}</b> {pactText[v.kind]} · {v.games} / 8경기
              {v.kind === 'minutes' && !plan[v.player!] && !conflict && (
                <button className="btn btn-sm" disabled={locked} onClick={() => include(v.player!, 18)}>
                  18분 지정
                </button>
              )}
            </div>
          ))}
        </aside>
      )}
      <div className="mp-body">
        <div className="mp-players">
          <h3>
            다음 경기 예상 배분 <b>{lineup.length}명</b>
            <small>{auto ? '코치 위임' : '개인 지시'}</small>
          </h3>
          {lineup.map((p, i) => {
            const value = goals[i],
              mark = !!plan[p.id];
            return (
              <div className="mp-person" key={p.id} data-fixed={mark} data-bench={i >= 5}>
                <small>{i < 5 ? '선발' : '벤치'}</small>
                {p.id.startsWith('hardship-') ? (
                  <span>{p.name}</span>
                ) : (
                  <button type="button" className="player-link" onClick={() => openPlayerProfile(p.id)}>
                    {p.name}
                  </button>
                )}
                <div className="mp-fill" role="img" aria-label={p.name + ' ' + value + '분'}>
                  <i style={{ width: (100 * value) / 42 + '%' }} />
                </div>
                <b>{value}분</b>
                <button
                  type="button"
                  className="btn btn-sm mp-assign"
                  disabled={locked || (!mark && conflict) || p.id.startsWith('hardship-')}
                  onClick={() => include(p.id, mark ? 0 : value)}
                >
                  {mark ? '해제' : '지정'}
                </button>
              </div>
            );
          })}
          {next && !pre && !playoff && !cup && (
            <p id="mp-depth">
              {auto
                ? lineup.length === 11
                  ? '11번째 선수는 ' +
                    lineup[10].name +
                    '입니다. 개인 지시를 추가하면 최대 10명으로 줄어듭니다.'
                  : '코치는 전력과 경기 일정에 따라 최대 11명을 기용합니다. 백투백에는 벤치 활용을 늘립니다.'
                : '개인 지시가 있으면 최대 10명을 기용합니다. 코치에게 맡기면 최대 11명까지 늘어납니다.'}
            </p>
          )}
          {minutes < 240 && <small>출전 가능한 인원이 부족해 대체 선수가 투입될 수 있습니다.</small>}
        </div>
        <div className="mp-adjust">
          <div className="mp-top">
            <h3>
              개인 지시{' '}
              <b>
                {fixed} / {focusCount}
              </b>
            </h3>
            <button className="btn btn-sm" disabled={locked || auto} id="mp-reset" onClick={() => set({})}>
              <RotateCcw size={13} /> 코치 위임
            </button>
          </div>
          <select
            id="mp-add"
            aria-label="출전 시간 지정 선수"
            disabled={locked || conflict}
            value=""
            onChange={(e) => include(e.target.value, 18)}
          >
            <option value="">{conflict ? '개인 지시 5명 지정 완료' : '선수 추가 · 투웨이 포함'}</option>
            {players
              .filter((p) => !plan[p.id])
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.pos} · {p.ovr}
                  {p.isTwoWay ? ' · TW' : ''}
                </option>
              ))}
          </select>
          {auto && (
            <p>선발과 벤치에서 최대 다섯 명을 골라 4~40분을 지정하세요. 나머지 시간은 코치가 배분합니다.</p>
          )}
          {active.map((p) => {
            const s = playerStats[p.id];
            const msg = status(p);
            return (
              <section key={p.id} className="mp-entry">
                <div className="mp-top">
                  <strong>
                    {p.name} {p.isTwoWay ? ' · TW' : ''}
                  </strong>
                  <b>{plan[p.id]}분</b>
                </div>
                <input
                  type="range"
                  aria-label={p.name + ' 목표 출전 시간'}
                  min={4}
                  max={40}
                  value={plan[p.id]}
                  disabled={locked}
                  onChange={(e) => include(p.id, Number(e.target.value))}
                />
                <div className="mp-top">
                  <small>
                    {s?.gp ? s.gp + '경기 · 평균 ' + (s.min / s.gp).toFixed(1) + '분' : '정규시즌 기록 없음'}
                  </small>
                  {msg && <em>{msg}</em>}
                  <button
                    type="button"
                    disabled={locked}
                    className="mp-delete"
                    onClick={() => include(p.id, 0)}
                  >
                    지시 해제
                  </button>
                </div>
              </section>
            );
          })}
          <small>
            지시는 이번 시즌 동안 유지됩니다. 부상·휴식·투웨이 한도가 우선하며 접전, 점수 차, 파울에 따라 실제
            출전 시간은 달라집니다.
          </small>
          <div className="mp-bottom">
            <button className="btn btn-sm" onClick={() => set(undefined)} disabled={!dirty || locked}>
              변경 취소
            </button>
            <button
              className="btn btn-primary btn-sm"
              id="mp-apply"
              onClick={() => {
                setMinutePlan(plan);
                set(undefined);
              }}
              disabled={!dirty || locked}
            >
              {locked ? '현재 수정 불가' : dirty ? '계획 저장' : auto ? '코치 위임 중' : '저장 완료'}
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
