import { Building2, Dumbbell, HeartPulse, Sparkles, TrendingDown, TrendingUp, UserPlus, X } from 'lucide-react';
import { computeFacilityBonuses } from '../engine/businessEngine';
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
    .slice(0, 4);
  const agingVets = [...team.players]
    .filter((p) => !p.isTwoWay && p.age >= 30)
    .sort((a, b) => b.age - a.age)
    .slice(0, 3);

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
            ? `${preseasonReport!.season} 프리시즌 선수 성장 · 쇠퇴 변화 리포트`
            : '구단 시설 시너지 & 오프시즌 성장 · 에이징 전망'}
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

        {/* Actual Preseason Rollover Report OR Season-1 Growth Outlook */}
        {hasReport && preseasonReport ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 12 }}>
            {/* User Team Changes */}
            <div className="settings-card" style={{ padding: '12px 14px' }}>
              <div style={{ fontWeight: 800, fontSize: 13, marginBottom: 8, color: '#4ade80' }}>
                우리 구단 선수 OVR 변화 ({preseasonReport.userChanges.length}명)
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 210, overflowY: 'auto' }}>
                {preseasonReport.userChanges.map((c) => (
                  <div
                    key={c.playerId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      fontSize: 12,
                      padding: '5px 8px',
                      borderRadius: 6,
                      background: 'rgba(15, 23, 42, 0.65)',
                    }}
                  >
                    <div>
                      <button
                        type="button"
                        className="btn-link"
                        style={{ fontWeight: 700 }}
                        onClick={() => openPlayerProfile(c.playerId)}
                      >
                        {c.name}
                      </button>{' '}
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        ({c.pos} · {c.age}세 · {c.reasonLabel})
                      </span>
                    </div>
                    <span
                      className={`badge font-mono ${c.delta > 0 ? 'badge-green' : c.delta < 0 ? 'badge-red' : 'badge-muted'}`}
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 10 }}>
            <div className="settings-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#4ade80', marginBottom: 6 }}>
                <TrendingUp size={13} style={{ display: 'inline', marginRight: 4 }} />
                차기 오프시즌 핵심 성장 기대주 (25세 이하)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {youngProspects.length === 0 ? (
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>25세 이하 주전 유망주 없음</span>
                ) : (
                  youngProspects.map((p) => (
                    <span key={p.id} className="badge badge-green" style={{ fontSize: 11 }}>
                      {p.name} ({p.age}세 · OVR {p.ovr}) 예상 +{bonuses.offseasonYouthBonus > 0 ? '2~5' : '1~4'}
                    </span>
                  ))
                )}
              </div>
            </div>

            <div className="settings-card" style={{ padding: '10px 12px' }}>
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#fb7185', marginBottom: 6 }}>
                <TrendingDown size={13} style={{ display: 'inline', marginRight: 4 }} />
                차기 오프시즌 에이징 관리 대상 (30세 이상)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {agingVets.length === 0 ? (
                  <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>30세 이상 노화 위험 베테랑 없음</span>
                ) : (
                  agingVets.map((p) => (
                    <span key={p.id} className="badge badge-amber" style={{ fontSize: 11 }}>
                      {p.name} ({p.age}세 · OVR {p.ovr}) 예상 -1~-3
                    </span>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
