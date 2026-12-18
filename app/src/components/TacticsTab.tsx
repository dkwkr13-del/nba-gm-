import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, Mountain, ShieldCheck, Sliders, Sparkles, Star } from 'lucide-react';
import {
  evaluateDefenseTacticFit,
  evaluateLineupStructureAndTactics,
  evaluateOffenseTacticFit,
  type FitGrade,
} from '../engine/lineupStructureEngine';
import { getLoadManagementLabel } from '../engine/medicalEngine';
import {
  DEFENSIVE_SCHEMES,
  HALFTIME_ADJUSTMENT_OPTIONS,
  OFFENSIVE_SCHEMES,
  evaluateHalftimeAdjustment,
  evaluateSchemeMatchup,
  getCoachSchemeSynergy,
  getFullSchemeMatchupMatrix,
  getVenueAltitudeContext,
} from '../engine/tacticsMatchupEngine';
import { useGameStore } from '../store/gameStore';
import type { TeamTactics } from '../types/game';
import { getOvrTier } from '../utils/format';

const PACE_OPTIONS: { id: TeamTactics['pace']; name: string; desc: string }[] = [
  { id: 'slow', name: '느림 (Slow)', desc: '하프코트 지공 (-3.0 포제션)' },
  { id: 'normal', name: '보통 (Normal)', desc: '리그 평균 템포' },
  { id: 'fast', name: '빠름 (Fast)', desc: '속공·전환 공격 극대화 (+3.0 포제션)' },
];

function gradeBadgeClass(grade: FitGrade): string {
  if (grade === 'S' || grade === 'A') return 'badge-green';
  if (grade === 'B') return 'badge-sky';
  if (grade === 'C') return 'badge-amber';
  return 'badge-red';
}

function fmtSigned(v: number): string {
  if (Math.abs(v) < 0.05) return '0.0';
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}`;
}

const DEFAULT_TACTICS: TeamTactics = { offense: 'balanced', defense: 'man', pace: 'normal' };

export function TacticsTab() {
  const { teams, userTeamId, schedule, currentDate, updateTactics, toggleStarter } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);

  const tactics: TeamTactics = team?.tactics ?? DEFAULT_TACTICS;

  const { standardPlayers, starterIds, starters, orderedRotation } = useMemo(() => {
    if (!team) {
      return { standardPlayers: [], starterIds: [] as string[], starters: [], orderedRotation: [] };
    }
    const std = [...team.players].filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
    const sIds = team.starterIds && team.starterIds.length > 0 ? team.starterIds : std.slice(0, 5).map((p) => p.id);
    const sSet = new Set(sIds);
    const st = std.filter((p) => sSet.has(p.id));
    const bench = std.filter((p) => !sSet.has(p.id));
    return {
      standardPlayers: std,
      starterIds: sIds,
      starters: st,
      orderedRotation: [...st, ...bench].slice(0, 8),
    };
  }, [team]);

  const diag = useMemo(
    () => evaluateLineupStructureAndTactics(orderedRotation, tactics),
    [orderedRotation, tactics]
  );

  const offenseFits = useMemo(
    () => Object.fromEntries(OFFENSIVE_SCHEMES.map((o) => [o.id, evaluateOffenseTacticFit(orderedRotation, o.id)])),
    [orderedRotation]
  );
  const defenseFits = useMemo(
    () => Object.fromEntries(DEFENSIVE_SCHEMES.map((o) => [o.id, evaluateDefenseTacticFit(orderedRotation, o.id)])),
    [orderedRotation]
  );

  const matchupMatrix = useMemo(() => getFullSchemeMatchupMatrix(), []);

  // 다음 경기 및 다가오는 DEN/UTA 고지대 원정 탐색
  const { nextOpponent, nextGameAltitude, upcomingAltitudeAway } = useMemo(() => {
    if (!team) return { nextOpponent: null, nextGameAltitude: null, upcomingAltitudeAway: null };
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const upcoming = schedule
      .filter((g) => !g.played && g.date >= currentDate && (g.homeTeamId === team.id || g.awayTeamId === team.id))
      .sort((a, b) => a.date.localeCompare(b.date));
    const nextG = upcoming[0];
    const oppId = nextG ? (nextG.homeTeamId === team.id ? nextG.awayTeamId : nextG.homeTeamId) : null;
    const opp = oppId ? (teamMap.get(oppId) ?? null) : null;
    const nextHome = nextG ? teamMap.get(nextG.homeTeamId) : null;
    const nextAlt =
      nextG && nextG.awayTeamId === team.id && nextHome
        ? getVenueAltitudeContext(nextHome.abbr)
        : null;

    const altTrip = upcoming.find((g) => {
      if (g.awayTeamId !== team.id) return false;
      const h = teamMap.get(g.homeTeamId);
      return h ? getVenueAltitudeContext(h.abbr).isHighAltitude : false;
    });
    const altTripHome = altTrip ? teamMap.get(altTrip.homeTeamId) : null;
    return {
      nextOpponent: opp,
      nextGameAltitude: nextAlt?.isHighAltitude ? nextAlt : null,
      upcomingAltitudeAway:
        altTrip && altTripHome
          ? { date: altTrip.date, ctx: getVenueAltitudeContext(altTripHome.abbr) }
          : null,
    };
  }, [team, teams, schedule, currentDate]);

  if (!team) return null;

  const startersAvgOvr =
    starters.length > 0 ? (starters.reduce((a, p) => a + p.ovr, 0) / starters.length).toFixed(1) : '-';
  const coachSyn = getCoachSchemeSynergy(team, tactics);
  const oppDefScheme = nextOpponent?.tactics?.defense ?? 'man';
  const nextMatchup = evaluateSchemeMatchup(tactics.offense, oppDefScheme);
  const halftimeSuccessPreview = evaluateHalftimeAdjustment({
    coachRating: team.coach.rating ?? 82,
    choiceId: 'counter_defense',
    roll: 0,
  }).successProb;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Phase 25: Live Basketball Structure & Tactic-Roster Fit Diagnostics */}
      <div className="panel" id="tactics-structure-fit-panel" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="panel-title">
            <ShieldCheck size={17} color="#38bdf8" />
            농구 구조 &amp; 전술-로스터 정합성 진단 (스타팅 5 + 벤치 3 기준)
          </h2>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <span className={`badge ${gradeBadgeClass(diag.offenseFit.grade)}`}>
              공격 궁합 {diag.offenseFit.grade} ({diag.offenseFit.fitScore}점)
            </span>
            <span className={`badge ${gradeBadgeClass(diag.defenseFit.grade)}`}>
              수비 궁합 {diag.defenseFit.grade} ({diag.defenseFit.fitScore}점)
            </span>
            {coachSyn.note && (
              <span className="badge badge-amber" style={{ fontSize: 10.5 }}>
                ✨ {coachSyn.note}
              </span>
            )}
            <span
              className={`badge ${diag.totalOffDelta + diag.totalDefDelta >= 0 ? 'badge-green' : 'badge-red'}`}
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              총 전술·구조 효과: OFF {fmtSigned(diag.totalOffDelta + coachSyn.offBonus)} / DEF {fmtSigned(diag.totalDefDelta + coachSyn.defBonus)}
            </span>
          </div>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            className="font-mono"
            style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8, fontSize: 12 }}
          >
            <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>플로어 스페이싱 (스타팅 5)</div>
              <div style={{ fontWeight: 800, marginTop: 2, color: diag.nonShooterCount5 >= 3 ? '#fb7185' : diag.shooterCount5 >= 3 ? '#4ade80' : '#fdb927' }}>
                슈터 {diag.shooterCount5}명 · 논슈터 {diag.nonShooterCount5}명
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>평균 3PT {diag.avgThree5}</div>
            </div>
            <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>메인 볼핸들러 (스타팅 5)</div>
              <div style={{ fontWeight: 800, marginTop: 2, color: diag.primaryHandlerCount5 === 0 ? '#fb7185' : '#38bdf8' }}>
                정통 핸들러 {diag.primaryHandlerCount5}명
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>평균 패스 IQ {diag.avgPassIq5}</div>
            </div>
            <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>림 프로텍션 &amp; 빅맨 균형</div>
              <div style={{ fontWeight: 800, marginTop: 2, color: diag.rimProtectorCount5 === 0 || diag.pureBigCount5 >= 3 ? '#fb7185' : '#4ade80' }}>
                림 앵커 {diag.rimProtectorCount5}명 · 순수 빅 {diag.pureBigCount5}명
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>최고 림수비 {diag.maxRimDef5}</div>
            </div>
            <div style={{ padding: '8px 10px', borderRadius: 8, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
              <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>볼호그(RP-16) 중복</div>
              <div style={{ fontWeight: 800, marginTop: 2, color: diag.ballHogCount5 >= 2 ? '#fb7185' : diag.ballHogCount8 >= 2 ? '#fdb927' : '#4ade80' }}>
                주전 {diag.ballHogCount5}명 / 8인 {diag.ballHogCount8}명
              </div>
              <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                구조 순효과 OFF {fmtSigned(diag.structureOffDelta)} · DEF {fmtSigned(diag.structureDefDelta)}
              </div>
            </div>
          </div>

          {(diag.warnings.length > 0 || diag.strengths.length > 0) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {diag.strengths.map((s) => (
                <span
                  key={s}
                  className="badge badge-green"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '4px 8px' }}
                >
                  <CheckCircle2 size={12} /> {s}
                </span>
              ))}
              {diag.warnings.map((w) => (
                <span
                  key={w}
                  className="badge badge-red"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 11, padding: '4px 8px' }}
                >
                  <AlertTriangle size={12} /> {w}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Phase 31: 7×6 Offensive vs Defensive Scheme Matchup Matrix + Altitude & Halftime Readiness */}
      <div
        id="tactics-matchup-matrix-panel"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.45fr) minmax(300px, 0.85fr)', gap: 16, alignItems: 'start' }}
      >
        <div className="panel" style={{ borderColor: 'rgba(253, 185, 39, 0.32)' }}>
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="panel-title">
              <Sparkles size={16} color="#fdb927" />
              공격 7종 × 수비 6종 전술 스킴 상성 매트릭스
            </h2>
            {nextOpponent && (
              <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                다음 상대 {nextOpponent.abbr} ({nextMatchup.pctDelta >= 0 ? `+${nextMatchup.pctDelta}%` : `${nextMatchup.pctDelta}%`})
              </span>
            )}
          </div>
          <div className="table-wrap">
            <table className="data-table" style={{ fontSize: 11.5 }}>
              <thead>
                <tr>
                  <th style={{ minWidth: 118 }}>공격 \ 수비</th>
                  {DEFENSIVE_SCHEMES.map((d) => (
                    <th
                      key={d.id}
                      style={{
                        textAlign: 'center',
                        color: oppDefScheme === d.id ? '#38bdf8' : undefined,
                        background: oppDefScheme === d.id ? 'rgba(56, 189, 248, 0.1)' : undefined,
                      }}
                    >
                      {d.shortName}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {OFFENSIVE_SCHEMES.map((off, rIdx) => {
                  const isMyOff = tactics.offense === off.id;
                  return (
                    <tr key={off.id} className={isMyOff ? 'row-selected' : ''}>
                      <td>
                        <button
                          type="button"
                          onClick={() => updateTactics({ ...tactics, offense: off.id })}
                          style={{
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            color: isMyOff ? '#fdb927' : 'var(--text-primary)',
                            fontWeight: isMyOff ? 800 : 600,
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontSize: 11.5,
                          }}
                        >
                          {isMyOff ? '▶ ' : ''}
                          {off.shortName}
                        </button>
                      </td>
                      {matchupMatrix[rIdx].map((cell) => {
                        const isTargetCell = isMyOff && oppDefScheme === cell.defense;
                        const bg =
                          cell.verdict === 'advantage'
                            ? 'rgba(34, 197, 94, 0.16)'
                            : cell.verdict === 'disadvantage'
                              ? 'rgba(232, 23, 75, 0.16)'
                              : 'rgba(148, 163, 184, 0.08)';
                        const color =
                          cell.verdict === 'advantage'
                            ? '#4ade80'
                            : cell.verdict === 'disadvantage'
                              ? '#fb7185'
                              : '#cbd5e1';
                        return (
                          <td
                            key={cell.defense}
                            title={`${off.shortName} vs ${cell.defense}: ${cell.reason}`}
                            style={{
                              textAlign: 'center',
                              padding: '5px 4px',
                            }}
                          >
                            <div
                              className="font-mono"
                              style={{
                                background: bg,
                                color,
                                border: isTargetCell ? '1.5px solid #fdb927' : '1px solid transparent',
                                borderRadius: 6,
                                padding: '3px 4px',
                                fontWeight: 700,
                                fontSize: 11,
                              }}
                            >
                              {cell.pctDelta > 0 ? `+${cell.pctDelta.toFixed(1)}%` : `${cell.pctDelta.toFixed(1)}%`}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div style={{ padding: '8px 14px', fontSize: 11.5, color: 'var(--text-secondary)', borderTop: '1px solid var(--border-subtle)' }}>
            💡 <strong>현재 상성 요약:</strong> {nextMatchup.reason}
          </div>
        </div>

        {/* Right: Denver/Utah Altitude Warning + Halftime Coach Adjustment Preview */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            id="tactics-altitude-card"
            className="panel"
            style={{
              borderColor: nextGameAltitude ? 'rgba(232, 23, 75, 0.5)' : 'rgba(253, 185, 39, 0.35)',
            }}
          >
            <div className="panel-header">
              <h3 className="panel-title" style={{ fontSize: 13.5 }}>
                <Mountain size={15} color="#fdb927" />
                원정 고지대 피로 &amp; 로테이션 대비
              </h3>
              <span className={`badge ${nextGameAltitude ? 'badge-red' : 'badge-amber'} font-mono`} style={{ fontSize: 10 }}>
                {nextGameAltitude ? `${nextGameAltitude.elevationM.toLocaleString()}m 경고` : 'DEN · UTA'}
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
              {nextGameAltitude ? (
                <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(232, 23, 75, 0.12)', border: '1px solid rgba(232, 23, 75, 0.4)', color: '#fda4af' }}>
                  <strong>🚨 다음 경기 고지대 원정!</strong> {nextGameAltitude.note}
                </div>
              ) : upcomingAltitudeAway ? (
                <div style={{ padding: '8px 10px', borderRadius: 8, background: 'rgba(253, 185, 39, 0.1)', border: '1px solid rgba(253, 185, 39, 0.35)', color: '#fde68a' }}>
                  <strong>📅 예정 고지대 원정 ({upcomingAltitudeAway.date}):</strong> {upcomingAltitudeAway.ctx.note}
                </div>
              ) : (
                <div style={{ color: 'var(--text-secondary)' }}>
                  덴버(1,609m · 후반 체력소모 +18% · 4Q -8%) 및 유타(1,288m · 4Q -3%) 원정 시 자동으로 10인 로테이션 확장과 4쿼터 체력 관리가 반영됩니다.
                </div>
              )}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }} className="font-mono">
                <div style={{ padding: '7px 9px', borderRadius: 6, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Denver (Ball Arena)</div>
                  <div style={{ fontWeight: 700, color: '#fb7185' }}>1,609m · 체력 +18%</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>원정 4Q 효율 -8%</div>
                </div>
                <div style={{ padding: '7px 9px', borderRadius: 6, background: '#0b1220', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>Utah (Delta Center)</div>
                  <div style={{ fontWeight: 700, color: '#fdb927' }}>1,288m · 체력 +9%</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>원정 4Q 효율 -3%</div>
                </div>
              </div>
            </div>
          </div>

          <div className="panel" style={{ borderColor: 'rgba(56, 189, 248, 0.3)' }}>
            <div className="panel-header">
              <h3 className="panel-title" style={{ fontSize: 13.5 }}>
                🧠 하프타임 전술 조정 역량 (HC {team.coach.name})
              </h3>
              <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                성공률 {halftimeSuccessPreview}%
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
              <div style={{ color: 'var(--text-secondary)' }}>
                라이브 경기 Q2 종료(하프타임) 시 아래 4종 조정 카드를 직접 선택해 후반 3~4쿼터 흐름을 바꿀 수 있습니다.
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {HALFTIME_ADJUSTMENT_OPTIONS.map((opt) => (
                  <div
                    key={opt.id}
                    style={{
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#f8fafc', fontSize: 11 }}>{opt.shortTitle}</div>
                    <div style={{ fontSize: 10, color: '#38bdf8', marginTop: 2 }}>{opt.effectBadge}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(350px, 0.92fr) minmax(0, 1.38fr)', gap: 18, alignItems: 'start' }}>
        {/* Tactical Schemes (7 Offense + 6 Defense) with Live Roster Fit Preview */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sliders size={17} color="#38bdf8" />
              팀 전술 설정 (공격 7종 · 수비 6종)
            </h2>
            <span className="badge badge-amber">HC {team.coach.name} ({team.coach.archetype})</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                공격 시스템 (7 OFFENSIVE SCHEMES)
              </div>
              <div style={{ display: 'grid', gap: 7 }}>
                {OFFENSIVE_SCHEMES.map((opt) => {
                  const fit = offenseFits[opt.id];
                  return (
                    <button
                      key={opt.id}
                      id={`btn-offense-${opt.id}`}
                      className="pick-round-box"
                      style={{
                        textAlign: 'left',
                        borderColor: tactics.offense === opt.id ? 'var(--accent-red)' : 'var(--border-subtle)',
                        background: tactics.offense === opt.id ? 'rgba(232, 23, 75, 0.12)' : 'var(--bg-elevated)',
                      }}
                      onClick={() => updateTactics({ ...tactics, offense: opt.id })}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                          <span className="font-mono" style={{ color: 'var(--text-muted)', fontSize: 10.5, marginRight: 5 }}>
                            {opt.code}
                          </span>
                          {opt.name}
                        </span>
                        <span className={`badge ${gradeBadgeClass(fit.grade)}`} style={{ fontSize: 10.5 }}>
                          {fit.grade}급 · OFF {fmtSigned(fit.offDelta)}
                          {Math.abs(fit.defDelta) >= 0.05 ? ` / DEF ${fmtSigned(fit.defDelta)}` : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>{fit.summary}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                수비 시스템 (6 DEFENSIVE SCHEMES)
              </div>
              <div style={{ display: 'grid', gap: 7 }}>
                {DEFENSIVE_SCHEMES.map((opt) => {
                  const fit = defenseFits[opt.id];
                  return (
                    <button
                      key={opt.id}
                      id={`btn-defense-${opt.id}`}
                      className="pick-round-box"
                      style={{
                        textAlign: 'left',
                        borderColor: tactics.defense === opt.id ? 'var(--accent-sky)' : 'var(--border-subtle)',
                        background: tactics.defense === opt.id ? 'rgba(56, 189, 248, 0.12)' : 'var(--bg-elevated)',
                      }}
                      onClick={() => updateTactics({ ...tactics, defense: opt.id })}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontWeight: 700, fontSize: 12.5 }}>
                          <span className="font-mono" style={{ color: 'var(--text-muted)', fontSize: 10.5, marginRight: 5 }}>
                            {opt.code}
                          </span>
                          {opt.name}
                        </span>
                        <span className={`badge ${gradeBadgeClass(fit.grade)}`} style={{ fontSize: 10.5 }}>
                          {fit.grade}급 · DEF {fmtSigned(fit.defDelta)}
                          {Math.abs(fit.offDelta) >= 0.05 ? ` / OFF ${fmtSigned(fit.offDelta)}` : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>{fit.summary}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                경기 템포 (PACE)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                {PACE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    className="pick-round-box"
                    style={{
                      textAlign: 'center',
                      borderColor: tactics.pace === opt.id ? 'var(--accent-gold)' : 'var(--border-subtle)',
                      background: tactics.pace === opt.id ? 'rgba(253, 185, 39, 0.14)' : 'var(--bg-elevated)',
                    }}
                    onClick={() => updateTactics({ ...tactics, pace: opt.id })}
                  >
                    <div style={{ fontWeight: 700, fontSize: 13 }}>{opt.name}</div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>{opt.desc}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Starting 5 Rotation Manager */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Star size={17} color="#fdb927" />
              스타팅 5 라인업 관리 ({starters.length} / 5)
            </h2>
            <span className="badge badge-sky">스타팅 평균 OVR {startersAvgOvr}</span>
          </div>
          <div className="table-wrap">
            <table className="data-table tactics-rot-table">
              <thead>
                <tr>
                  <th>역할</th>
                  <th>선수명</th>
                  <th>POS</th>
                  <th>OVR</th>
                  <th>피로도</th>
                  <th>상태 / 관리</th>
                  <th>전환</th>
                </tr>
              </thead>
              <tbody>
                {standardPlayers.map((p) => {
                  const isStarter = starterIds.includes(p.id);
                  const fat = Math.round(p.fatigue ?? 0);
                  const fatColor = fat >= 75 ? '#e8174b' : fat >= 48 ? '#fdb927' : '#4ade80';
                  const plan = p.loadManagement ?? 'normal';
                  return (
                    <tr key={p.id} className={isStarter ? 'row-selected' : ''}>
                      <td>
                        <span className={`badge ${isStarter ? 'badge-amber' : 'badge-muted'}`}>
                          {isStarter ? '주전' : '벤치'}
                        </span>
                      </td>
                      <td>
                        <strong style={{ whiteSpace: 'nowrap' }}>{p.name}</strong>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{p.pos}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <div className="rating-bar-bg" style={{ width: 30, height: 6 }}>
                            <div className="rating-bar-fill" style={{ width: `${Math.max(4, fat)}%`, background: fatColor }} />
                          </div>
                          <span className="font-mono" style={{ fontSize: 11, color: fatColor, fontWeight: 700 }}>
                            {fat}%
                          </span>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {p.injury ? (
                            <span className="badge badge-red">결장 {p.injury.gamesOut}G</span>
                          ) : plan !== 'normal' ? (
                            <span className="badge badge-sky">{getLoadManagementLabel(plan)}</span>
                          ) : (p.minuteCapGames ?? 0) > 0 ? (
                            <span className="badge badge-amber">복귀 24분 ({p.minuteCapGames}G)</span>
                          ) : (
                            <span className="badge badge-green">가용</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          className={`btn btn-sm ${isStarter ? '' : 'btn-sky'}`}
                          style={{ padding: '4px 8px', whiteSpace: 'nowrap' }}
                          onClick={() => toggleStarter(p.id)}
                        >
                          {isStarter ? '벤치로' : '주전'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
