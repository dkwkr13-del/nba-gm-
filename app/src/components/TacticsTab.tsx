import { useMemo } from 'react';
import { AlertTriangle, CheckCircle2, ShieldCheck, Sliders, Star } from 'lucide-react';
import {
  evaluateDefenseTacticFit,
  evaluateLineupStructureAndTactics,
  evaluateOffenseTacticFit,
  type FitGrade,
} from '../engine/lineupStructureEngine';
import { getLoadManagementLabel } from '../engine/medicalEngine';
import { useGameStore } from '../store/gameStore';
import type { TeamTactics } from '../types/game';
import { getOvrTier } from '../utils/format';

const OFFENSE_OPTIONS: { id: TeamTactics['offense']; name: string }[] = [
  { id: 'balanced', name: '밸런스 오펜스 (Balanced)' },
  { id: 'pace_space', name: '페이스 & 스페이스 (Pace & Space)' },
  { id: 'motion', name: '모션 오펜스 (Motion)' },
  { id: 'paint_attack', name: '페인트 어택 (Paint Attack)' },
];

const DEFENSE_OPTIONS: { id: TeamTactics['defense']; name: string }[] = [
  { id: 'man', name: '기본 맨투맨 (Man-to-Man)' },
  { id: 'switch_all', name: '스위치 올 (Switch Everything)' },
  { id: 'drop', name: '드롭 커버리지 (Drop Coverage)' },
  { id: 'press', name: '풀코트 프레스 (Full-Court Press)' },
];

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
  const { teams, userTeamId, updateTactics, toggleStarter } = useGameStore();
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
    () => Object.fromEntries(OFFENSE_OPTIONS.map((o) => [o.id, evaluateOffenseTacticFit(orderedRotation, o.id)])),
    [orderedRotation]
  );
  const defenseFits = useMemo(
    () => Object.fromEntries(DEFENSE_OPTIONS.map((o) => [o.id, evaluateDefenseTacticFit(orderedRotation, o.id)])),
    [orderedRotation]
  );

  if (!team) return null;

  const startersAvgOvr =
    starters.length > 0 ? (starters.reduce((a, p) => a + p.ovr, 0) / starters.length).toFixed(1) : '-';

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
            <span
              className={`badge ${diag.totalOffDelta + diag.totalDefDelta >= 0 ? 'badge-green' : 'badge-red'}`}
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              총 전술·구조 효과: OFF {fmtSigned(diag.totalOffDelta)} / DEF {fmtSigned(diag.totalDefDelta)}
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

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(340px, 0.86fr) minmax(0, 1.44fr)', gap: 18, alignItems: 'start' }}>
        {/* Tactical Schemes with Live Roster Fit Preview */}
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Sliders size={17} color="#38bdf8" />
              팀 전술 설정 (로스터 적합도 실시간 반영)
            </h2>
            <span className="badge badge-amber">HC {team.coach.name} ({team.coach.archetype})</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                공격 시스템 (OFFENSIVE SCHEME)
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {OFFENSE_OPTIONS.map((opt) => {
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
                        <span style={{ fontWeight: 700, fontSize: 13 }}>{opt.name}</span>
                        <span className={`badge ${gradeBadgeClass(fit.grade)}`} style={{ fontSize: 10.5 }}>
                          {fit.grade}급 · OFF {fmtSigned(fit.offDelta)}
                          {Math.abs(fit.defDelta) >= 0.05 ? ` / DEF ${fmtSigned(fit.defDelta)}` : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>{fit.summary}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 8 }}>
                수비 시스템 (DEFENSIVE SCHEME)
              </div>
              <div style={{ display: 'grid', gap: 8 }}>
                {DEFENSE_OPTIONS.map((opt) => {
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
                        <span style={{ fontWeight: 700, fontSize: 13 }}>{opt.name}</span>
                        <span className={`badge ${gradeBadgeClass(fit.grade)}`} style={{ fontSize: 10.5 }}>
                          {fit.grade}급 · DEF {fmtSigned(fit.defDelta)}
                          {Math.abs(fit.offDelta) >= 0.05 ? ` / OFF ${fmtSigned(fit.offDelta)}` : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>{fit.summary}</div>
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
