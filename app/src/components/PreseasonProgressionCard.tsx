import { Building2, Dumbbell, HeartPulse, Sparkles, TrendingDown, TrendingUp, UserPlus, X } from 'lucide-react';
import { computeFacilityBonuses } from '../engine/businessEngine';
import { classifyAgingArchetype, getAgingArchetypeLabel } from '../engine/progressionEngine';
import { useGameStore } from '../store/gameStore';

export function PreseasonProgressionCard({ compact = false }: { compact?: boolean }) {
  const {
    teams,
    userTeamId,
    business,
    preseasonReport,
    dismissPreseasonReport,
    openPlayerProfile,
    setActiveTab,
  } = useGameStore();

  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const bonuses = computeFacilityBonuses(business);

  // If no rollover report yet (Season 1), in compact/Home mode only render if report exists;
  // in DevelopmentTab (compact = false) always render Facility Synergy + Growth Outlook!
  const hasReport = Boolean(preseasonReport && !preseasonReport.dismissed);
  if (compact && !hasReport) return null;

  const youngProspects = [...team.players]
    .filter((p) => !p.isTwoWay && p.age <= 25)
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 5);
  const agingVets = [...team.players]
    .filter((p) => !p.isTwoWay && p.age >= 27)
    .sort((a, b) => b.age - a.age || b.ovr - a.ovr)
    .slice(0, 5);

  return (
    <div id="preseason-progression-card" className="panel" style={{ borderColor: 'rgba(56, 189, 248, 0.35)' }}>
      <div
        className="panel-header"
        style={{
          flexWrap: 'wrap',
          gap: 8,
          background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.12), rgba(74, 222, 128, 0.08))',
        }}
      >
        <h2 className="panel-title">
          <Sparkles size={16} color="#38bdf8" />
          {hasReport
            ? `${preseasonReport!.season} 프리시즌 현실적 성장 · 쇠퇴 변화 리포트`
            : '구단 시설 시너지 & 현실적 NBA 성장 · 에이징 커브 전망'}
        </h2>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setActiveTab('finance')}
          >
            <Building2 size={12} /> 시설 업그레이드 (재정 탭)
          </button>
          {hasReport && (
            <button
              id="btn-dismiss-preseason-report"
              type="button"
              className="btn btn-sm"
              onClick={dismissPreseasonReport}
            >
              <X size={12} /> 닫기
            </button>
          )}
        </div>
      </div>

      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Active Facility Synergy Strip */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
            gap: 10,
          }}
        >
          <div className="settings-card" style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
              <Dumbbell size={14} /> 트레이닝 시설 Lv.{bonuses.trainingLevel}
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              집중 훈련 속도 <strong className="font-mono" style={{ color: '#4ade80' }}>{bonuses.trainingSpeedPctLabel}</strong>
              {bonuses.offseasonYouthBonus > 0 && (
                <span className="badge badge-amber" style={{ marginLeft: 6, fontSize: 10 }}>
                  유망주 오프시즌 +1 OVR
                </span>
              )}
            </div>
          </div>

          <div className="settings-card" style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#4ade80' }}>
              <HeartPulse size={14} /> 메디컬 · 회복 시너지
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              피로·부상 방어 <strong className="font-mono" style={{ color: '#4ade80' }}>{bonuses.medicalProtectionBonus >= 0 ? `+${bonuses.medicalProtectionBonus}%` : `${bonuses.medicalProtectionBonus}%`}</strong> · 조기 회복 {Math.round(bonuses.extraRecoveryChance * 100)}%
            </div>
          </div>

          <div className="settings-card" style={{ padding: '10px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#fdb927' }}>
              <UserPlus size={14} /> FA 구단 매력도 (아레나 Lv.{bonuses.arenaLevel})
            </div>
            <div style={{ fontSize: 12, marginTop: 4 }}>
              FA 협상 관심도 보너스{' '}
              <strong className="font-mono" style={{ color: '#fdb927' }}>
                {bonuses.faAppealBonus >= 0 ? `+${bonuses.faAppealBonus.toFixed(1)}` : bonuses.faAppealBonus.toFixed(1)} pt
              </strong>
            </div>
          </div>
        </div>

        {/* Realistic 2K 30-Attribute & 36-Badge Growth/Aging Engine Note + 5-Archetype SVG Curve */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 10,
            alignItems: 'center',
            padding: '10px 12px',
            borderRadius: 8,
            background: 'rgba(15, 23, 42, 0.55)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            <strong style={{ color: '#38bdf8' }}>2K 30종 세부 능력치 · 36종 뱃지 성장/쇠퇴 2.0 엔진 적용 중:</strong>
            <br />
            • <strong>신체 vs 기술 분리 노화</strong>: <span className="font-mono">스피드·민첩·탄력·덩크</span>가 29~30세부터 먼저 하락하고, <span className="font-mono">3점·미드·자유투·포스트·BQ·박스아웃</span>은 30대 후반까지 장수합니다.
            <br />
            • <strong>초고변동 현실 변수</strong>: 1군 출전시간(MPG) 연동 · 만 24세 이하 <strong>버스트/역성장 12~15%</strong> · 극소수 <strong>대기만성 급상승</strong> · 32세+ 슬래셔/유리몸 대형 부상 시 <strong>에이징 절벽 &amp; 신체 뱃지 강등</strong>.
            <br />
            • <strong>G-리그 무보너스 원칙</strong>: 훈련 가속 <strong style={{ color: '#fdb927' }}>0% (1.00×)</strong> · 오직 1군 벤치 DNP(&lt;8분) 퇴보 방지 &amp; 폼 점검 전용.
          </div>

          <div
            id="aging-archetype-curve-svg"
            style={{
              background: 'rgba(10, 14, 26, 0.72)',
              border: '1px solid rgba(56, 189, 248, 0.2)',
              borderRadius: 8,
              padding: '8px 10px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <span style={{ fontSize: 11, fontWeight: 700, color: '#e2e8f0' }}>
                5대 아키타입 연령별 기량 궤적 (20→38세)
              </span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>상대 지수</span>
            </div>
            <svg viewBox="0 0 320 96" width="100%" height="96" aria-label="5대 아키타입 에이징 커브">
              {/* Grid lines */}
              {[20, 45, 70].map((y) => (
                <line key={y} x1="22" y1={y} x2="310" y2={y} stroke="rgba(148,163,184,0.14)" strokeDasharray="3 3" />
              ))}
              {/* Peak zone marker (26~30) */}
              <rect x="116" y="10" width="64" height="68" fill="rgba(56,189,248,0.06)" rx="3" />
              {/* Skill Shooter (slowest decline) */}
              <polyline
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.2"
                points="26,58 70,36 120,22 176,18 226,22 268,30 306,42"
              />
              {/* IQ Playmaker */}
              <polyline
                fill="none"
                stroke="#a855f7"
                strokeWidth="2"
                points="26,60 70,39 120,24 176,20 226,25 268,34 306,47"
              />
              {/* Balanced Two-Way */}
              <polyline
                fill="none"
                stroke="#4ade80"
                strokeWidth="1.8"
                strokeDasharray="4 2"
                points="26,56 70,34 120,22 176,24 226,35 268,50 306,66"
              />
              {/* Rim Anchor */}
              <polyline
                fill="none"
                stroke="#fdb927"
                strokeWidth="1.8"
                points="26,62 70,40 120,27 176,26 226,33 268,46 306,62"
              />
              {/* Athletic Slasher (early peak + steep 32+ cliff) */}
              <polyline
                fill="none"
                stroke="#e8174b"
                strokeWidth="2.2"
                points="26,44 70,22 120,16 176,26 226,48 268,69 306,82"
              />
              {/* X-axis age labels */}
              {[
                { x: 26, lbl: '20세' },
                { x: 120, lbl: '26세' },
                { x: 176, lbl: '30세' },
                { x: 226, lbl: '33세' },
                { x: 302, lbl: '38세' },
              ].map((a) => (
                <text key={a.lbl} x={a.x} y="92" fontSize="8.5" fill="#94a3b8" textAnchor="middle">
                  {a.lbl}
                </text>
              ))}
            </svg>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: 9.5, marginTop: 2, color: 'var(--text-secondary)' }}>
              <span><strong style={{ color: '#38bdf8' }}>━</strong> 슈팅 장수</span>
              <span><strong style={{ color: '#a855f7' }}>━</strong> BQ 리딩</span>
              <span><strong style={{ color: '#4ade80' }}>┅</strong> 투웨이</span>
              <span><strong style={{ color: '#fdb927' }}>━</strong> 림 앵커</span>
              <span><strong style={{ color: '#e8174b' }}>━</strong> 슬래셔(절벽 주의)</span>
            </div>
          </div>
        </div>

        {/* Actual Preseason Rollover Report OR Season-1 Growth Outlook */}
        {hasReport && preseasonReport ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12 }}>
            {/* User Team Changes */}
            <div className="settings-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8, color: '#4ade80' }}>
                우리 구단 선수 OVR · 세부 능력치 · 뱃지 변화 ({preseasonReport.userChanges.length}명)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                {preseasonReport.userChanges.map((c) => (
                  <div
                    key={c.playerId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      fontSize: 12,
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: 'rgba(15, 23, 42, 0.65)',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="player-link"
                          style={{ fontWeight: 700 }}
                          onClick={() => openPlayerProfile(c.playerId)}
                        >
                          {c.name}
                        </button>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          ({c.pos} · {c.age}세)
                        </span>
                        {c.agingArchetype && (
                          <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                            {getAgingArchetypeLabel(c.agingArchetype)}
                          </span>
                        )}
                        {c.archetypeChange && (
                          <span className="badge badge-amber" style={{ fontSize: 9.5 }} title="시즌 종료 아키타입 전환">
                            🧬 {c.archetypeChange}
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {c.reasonLabel}
                        {c.ratingDiffSummary && (
                          <span className="font-mono" style={{ marginLeft: 6, color: '#38bdf8' }}>
                            [{c.ratingDiffSummary}]
                          </span>
                        )}
                      </div>
                      {c.badgeChanges && c.badgeChanges.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
                          {c.badgeChanges.map((bc, bIdx) => {
                            const isUp = bc.startsWith('+') || bc.startsWith('▲');
                            return (
                              <span
                                key={bIdx}
                                className={`badge ${isUp ? 'badge-amber' : 'badge-red'}`}
                                style={{ fontSize: 9.5, padding: '1px 5px' }}
                              >
                                {bc}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    <span
                      className={`badge font-mono ${c.delta > 0 ? 'badge-green' : c.delta < 0 ? 'badge-red' : 'badge-muted'}`}
                      style={{ flexShrink: 0 }}
                    >
                      {c.prevOvr} → {c.nextOvr} ({c.delta > 0 ? `+${c.delta}` : c.delta})
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* League Top Breakouts & Aging */}
            <div className="settings-card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13, color: '#38bdf8', marginBottom: 6 }}>
                  <TrendingUp size={13} style={{ display: 'inline', marginRight: 4 }} />
                  리그 최다 급성장 유망주 TOP 6
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {preseasonReport.leagueTopRisers.map((r) => (
                    <span key={r.playerId} className="badge badge-green font-mono" style={{ fontSize: 11 }}>
                      {r.teamAbbr} {r.name} {r.prevOvr}→{r.nextOvr} (+{r.delta})
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <div style={{ fontWeight: 800, fontSize: 13, color: '#fb7185', marginBottom: 6 }}>
                  <TrendingDown size={13} style={{ display: 'inline', marginRight: 4 }} />
                  리그 주요 베테랑 노화 하락
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {preseasonReport.leagueTopDecliners.map((d) => (
                    <span key={d.playerId} className="badge badge-red font-mono" style={{ fontSize: 11 }}>
                      {d.teamAbbr} {d.name} {d.prevOvr}→{d.nextOvr} ({d.delta})
                    </span>
                  ))}
                </div>
              </div>
              {preseasonReport.retiredNames.length > 0 && (
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  <strong>공식 은퇴:</strong> {preseasonReport.retiredNames.join(', ')}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 10 }}>
            <div className="settings-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#4ade80', marginBottom: 8 }}>
                <TrendingUp size={13} style={{ display: 'inline', marginRight: 4 }} />
                차기 오프시즌 핵심 성장 기대주 (25세 이하 · 브레이크아웃 후보)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {youngProspects.length === 0 ? (
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>25세 이하 주전 유망주 없음</span>
                ) : (
                  youngProspects.map((p) => {
                    const arch = classifyAgingArchetype(p);
                    return (
                      <div
                        key={p.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          padding: '5px 8px',
                          borderRadius: 6,
                          background: 'rgba(15, 23, 42, 0.55)',
                          fontSize: 11.5,
                        }}
                      >
                        <div>
                          <button
                            type="button"
                            className="player-link"
                            style={{ fontWeight: 700 }}
                            onClick={() => openPlayerProfile(p.id)}
                          >
                            {p.name}
                          </button>{' '}
                          <span style={{ color: 'var(--text-muted)' }}>({p.age}세 · OVR {p.ovr})</span>
                          <span className="badge badge-sky" style={{ marginLeft: 6, fontSize: 9.5 }}>
                            {getAgingArchetypeLabel(arch)}
                          </span>
                        </div>
                        <span className="badge badge-green font-mono" style={{ fontSize: 10.5 }}>
                          예상 +{bonuses.offseasonYouthBonus > 0 ? '1~5' : '0~4'}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="settings-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fb7185', marginBottom: 8 }}>
                <TrendingDown size={13} style={{ display: 'inline', marginRight: 4 }} />
                전성기 · 베테랑 에이징 커브 관리 (27세+ · 유형별 롱제비티)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {agingVets.length === 0 ? (
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>27세 이상 핵심 전성기·베테랑 없음</span>
                ) : (
                  agingVets.map((p) => {
                    const arch = classifyAgingArchetype(p);
                    const isGraceful = arch === 'skill_shooter' || arch === 'iq_playmaker';
                    const isSuperstar = p.ovr >= 90;
                    const isPrime = p.age < 30;
                    const note = isSuperstar
                      ? '슈퍼스타 롱제비티 (SHT·IQ 유지)'
                      : isPrime
                        ? '전성기 유지 · BQ 상승 구간'
                        : isGraceful
                          ? '완만 에이징 (ATH↓ · SHT 유지)'
                          : arch === 'athletic_slasher'
                            ? 'ATH 하락 주의 (급감 위험)'
                            : '표준 에이징 (ATH·DEF 하락)';
                    return (
                      <div
                        key={p.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          padding: '5px 8px',
                          borderRadius: 6,
                          background: 'rgba(15, 23, 42, 0.55)',
                          fontSize: 11.5,
                        }}
                      >
                        <div>
                          <button
                            type="button"
                            className="player-link"
                            style={{ fontWeight: 700 }}
                            onClick={() => openPlayerProfile(p.id)}
                          >
                            {p.name}
                          </button>{' '}
                          <span style={{ color: 'var(--text-muted)' }}>({p.age}세 · OVR {p.ovr})</span>
                          <span
                            className={`badge ${isGraceful || isSuperstar ? 'badge-sky' : 'badge-amber'}`}
                            style={{ marginLeft: 6, fontSize: 9.5 }}
                          >
                            {getAgingArchetypeLabel(arch)}
                          </span>
                        </div>
                        <span
                          className={`badge ${isPrime || isSuperstar ? 'badge-green' : isGraceful ? 'badge-amber' : 'badge-red'}`}
                          style={{ fontSize: 10 }}
                        >
                          {note}
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

