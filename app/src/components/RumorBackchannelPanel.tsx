import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Eye,
  Lock,
  MessageSquare,
  Radio,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  BACKCHANNEL_MODE_META,
  createInitialRumorBackchannelState,
  getAgencyBackchannelList,
  getMonitoringMeta,
  getReliabilityMeta,
  type BackchannelContactMode,
  type LeagueRumorItem,
  type RumorCategory,
} from '../engine/rumorBackchannelEngine';
import { getAgencyMeta } from '../engine/agentNetworkEngine';
import { useGameStore } from '../store/gameStore';
import type { AgencyId } from '../types/game';
import { formatMillions } from '../utils/format';

type RumorFilter = 'all' | RumorCategory;

function categoryLabel(cat: RumorCategory): string {
  switch (cat) {
    case 'trade_demand':
      return '트레이드 요청';
    case 'fa_whisper':
      return 'FA 사전 교감';
    case 'multi_team':
      return '3각 트레이드';
    case 'contract_tension':
      return '연장 이견';
  }
}

export function RumorBackchannelPanel() {
  const {
    teams,
    userTeamId,
    currentDate,
    agentNetwork,
    rumorBackchannel,
    executeBackchannelContactAction,
    refreshRumorBackchannelBoard,
    openTradeWithTeam,
    openPlayerProfile,
  } = useGameStore();

  const activeState = useMemo(
    () =>
      rumorBackchannel ??
      createInitialRumorBackchannelState({ teams, userTeamId, currentDate, agentNetwork }),
    [rumorBackchannel, teams, userTeamId, currentDate, agentNetwork]
  );

  const [filter, setFilter] = useState<RumorFilter>('all');
  const [selectedRumorId, setSelectedRumorId] = useState<string | null>(null);
  const [selectedAgencyOverride, setSelectedAgencyOverride] = useState<AgencyId | null>(null);
  const [contactMode, setContactMode] = useState<BackchannelContactMode>('trade_whisper');

  const filteredRumors = useMemo(() => {
    if (filter === 'all') return activeState.rumors;
    return activeState.rumors.filter((r) => r.category === filter);
  }, [activeState.rumors, filter]);

  const activeRumor: LeagueRumorItem | null = useMemo(() => {
    if (selectedRumorId) {
      const found = filteredRumors.find((r) => r.id === selectedRumorId);
      if (found) return found;
    }
    return filteredRumors[0] ?? activeState.rumors[0] ?? null;
  }, [filteredRumors, selectedRumorId, activeState.rumors]);

  const agencies = useMemo(() => getAgencyBackchannelList(agentNetwork), [agentNetwork]);
  const chosenAgencyId: AgencyId = selectedAgencyOverride ?? activeRumor?.agencyId ?? agencies[0]?.id ?? 'klutch';
  const chosenAgency = getAgencyMeta(chosenAgencyId);
  const chosenTrust = agentNetwork?.agencies[chosenAgencyId]?.score ?? chosenAgency.baseStartingScore;

  const monMeta = getMonitoringMeta(activeState.monitoringLevel);
  const modeMeta = BACKCHANNEL_MODE_META[contactMode];
  const trustDiscount = chosenTrust >= 75 ? 4 : chosenTrust >= 65 ? 2 : 0;
  const estRiskAdd = Math.max(4, modeMeta.baseRisk - trustDiscount);
  const activeTargetsList = Object.values(activeState.activeBackchannelTargets);

  // Semicircular SVG gauge geometry (r = 58, circumference half = ~182.2)
  const riskPct = Math.max(0, Math.min(100, activeState.tamperingRiskScore));
  const arcLen = 182.2;
  const dashOffset = arcLen - (arcLen * riskPct) / 100;

  return (
    <div id="rumor-backchannel-studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Studio Header Strip */}
      <div
        className="panel"
        style={{
          borderColor: 'rgba(232, 23, 75, 0.42)',
          background:
            'linear-gradient(135deg, rgba(17,24,39,0.96), rgba(232,23,75,0.08) 60%, rgba(56,189,248,0.08))',
        }}
      >
        <div
          className="panel-body"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Radio size={17} color="#e8174b" />
              <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
                리그 루머 보드 & 에이전트 백채널 스튜디오
              </span>
              <span className="badge badge-red">Phase 38-A · LIVE</span>
              <span className={`badge ${monMeta.badgeCls}`}>
                사무국 감시: {monMeta.label}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              실시간 인사이더 루머 신뢰도를 판별하고, 에이전시 백채널을 통해 FA·트레이드 타깃의 사전 의향을 타진하세요. (위험도 75%+ 시 2R 픽 몰수 주의)
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-sky font-mono">
              활성 교감 타깃 {activeTargetsList.length}명
            </span>
            <span className="badge badge-amber font-mono">
              누적 벌금 {formatMillions(activeState.totalFinesPaid)} · 몰수 픽 {activeState.forfeitedPicksCount}장
            </span>
            <button
              id="btn-refresh-rumors"
              className="btn btn-sm"
              onClick={() => refreshRumorBackchannelBoard()}
            >
              <RefreshCw size={13} /> 루머 피드 갱신
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Studio Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.18fr) minmax(0, 0.92fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: Real-Time League Insider Rumor Feed */}
        <div className="panel" style={{ borderTop: '3px solid #e8174b' }}>
          <div
            className="panel-header"
            style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Eye size={15} color="#e8174b" />
              <h2 className="panel-title">실시간 리그 인사이더 루머 피드</h2>
              <span className="badge badge-red">LIVE {filteredRumors.length}</span>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['all', '전체'],
                  ['trade_demand', '트레이드'],
                  ['fa_whisper', 'FA 교감'],
                  ['multi_team', '3각 루머'],
                  ['contract_tension', '연장 이견'],
                ] as [RumorFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`btn btn-sm ${filter === key ? 'btn-primary' : ''}`}
                  style={{ fontSize: 11, padding: '3px 9px' }}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {filteredRumors.map((rumor) => {
              const relMeta = getReliabilityMeta(rumor.reliabilityTier);
              const isSelected = activeRumor?.id === rumor.id;
              const ag = getAgencyMeta(rumor.agencyId);
              const activeBoost = activeState.activeBackchannelTargets[rumor.targetPlayerId];

              return (
                <div
                  key={rumor.id}
                  id={`rumor-card-${rumor.targetPlayerId}`}
                  onClick={() => {
                    setSelectedRumorId(rumor.id);
                    setSelectedAgencyOverride(rumor.agencyId);
                  }}
                  style={{
                    cursor: 'pointer',
                    padding: '13px 14px',
                    borderRadius: 11,
                    background: isSelected
                      ? 'linear-gradient(135deg, rgba(232,23,75,0.16), rgba(15,23,42,0.96))'
                      : 'rgba(15,23,42,0.72)',
                    border: isSelected
                      ? '1px solid rgba(232,23,75,0.65)'
                      : '1px solid rgba(148,163,184,0.18)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  {/* Top Meta Row: Reliability Badge + Bar */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                      flexWrap: 'wrap',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`badge ${relMeta.badgeCls}`} style={{ fontWeight: 800 }}>
                        신뢰도 {rumor.reliabilityScore}% · {relMeta.label}
                      </span>
                      <span className="badge badge-muted">{categoryLabel(rumor.category)}</span>
                      {activeBoost && (
                        <span className="badge badge-green">
                          <CheckCircle2 size={11} style={{ marginRight: 3 }} />
                          백채널 확보 +{activeBoost.bonusPct}%
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <div
                        style={{
                          width: 72,
                          height: 6,
                          borderRadius: 99,
                          background: 'rgba(148,163,184,0.2)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${rumor.reliabilityScore}%`,
                            height: '100%',
                            background: relMeta.color,
                            borderRadius: 99,
                          }}
                        />
                      </div>
                      <span style={{ fontSize: 10.5, color: '#94a3b8' }}>{rumor.sourceName}</span>
                    </div>
                  </div>

                  {/* Headline */}
                  <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', lineHeight: 1.35 }}>
                    {rumor.headline}
                  </div>
                  <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45 }}>
                    {rumor.detail}
                  </div>

                  {/* Player & Package Footer */}
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      paddingTop: 6,
                      borderTop: '1px solid rgba(148,163,184,0.12)',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        className="player-link"
                        style={{ fontSize: 12, fontWeight: 700 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          openPlayerProfile(rumor.targetPlayerId);
                        }}
                      >
                        {rumor.targetPlayerName}
                      </button>
                      <span className="badge badge-muted">
                        {rumor.targetTeamAbbr} · {rumor.targetPos} · OVR {rumor.targetOvr} · {rumor.targetAge}세
                      </span>
                      <span
                        className="badge"
                        style={{
                          background: `${ag.accentColor}22`,
                          color: ag.accentColor,
                          border: `1px solid ${ag.accentColor}55`,
                        }}
                      >
                        {ag.name}
                      </span>
                    </div>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      추정 패키지: <strong style={{ color: '#e2e8f0' }}>{rumor.estimatedPackage}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* RIGHT COLUMN: Secret Agent Backchannel & Tampering Risk Control */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <AlertTriangle size={15} color="#fdb927" />
                <h2 className="panel-title">비공식 에이전트 백채널 & 탬퍼링 리스크 관제</h2>
              </div>
              <span className="badge badge-green">
                <Lock size={11} style={{ marginRight: 3 }} /> 암호화 라인
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {/* Agency Network Selector */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{ fontSize: 11.5, fontWeight: 700, color: '#94a3b8' }}>
                  연계 에이전시 네트워크 (신뢰도 높을수록 적발 위험 감소)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {agencies.slice(0, 6).map((ag) => {
                    const isPicked = chosenAgencyId === ag.id;
                    return (
                      <button
                        key={ag.id}
                        id={`btn-agency-${ag.id}`}
                        onClick={() => setSelectedAgencyOverride(ag.id)}
                        style={{
                          textAlign: 'left',
                          padding: '8px 10px',
                          borderRadius: 9,
                          background: isPicked ? `${ag.accentColor}1f` : 'rgba(15,23,42,0.75)',
                          border: isPicked
                            ? `1px solid ${ag.accentColor}`
                            : '1px solid rgba(148,163,184,0.18)',
                          cursor: 'pointer',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: 12, fontWeight: 800, color: '#f8fafc' }}>
                            {ag.name}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#94a3b8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {ag.leadAgent}
                          </div>
                        </div>
                        <span
                          className="badge font-mono"
                          style={{
                            background: `${ag.accentColor}22`,
                            color: ag.accentColor,
                            border: `1px solid ${ag.accentColor}55`,
                            fontWeight: 800,
                          }}
                        >
                          신뢰 {ag.trustScore}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* NBA League Office Tampering Risk Semicircular Gauge */}
              <div
                id="tampering-risk-gauge-card"
                style={{
                  padding: '12px 14px',
                  borderRadius: 11,
                  background: 'rgba(10,14,26,0.9)',
                  border: `1px solid ${monMeta.color}55`,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 14,
                }}
              >
                <svg width="136" height="78" viewBox="0 0 136 78" aria-label="탬퍼링 위험도 게이지">
                  <path
                    d="M 10 68 A 58 58 0 0 1 126 68"
                    fill="none"
                    stroke="rgba(148,163,184,0.2)"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 10 68 A 58 58 0 0 1 126 68"
                    fill="none"
                    stroke={monMeta.color}
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={arcLen}
                    strokeDashoffset={dashOffset}
                  />
                  <text
                    x="68"
                    y="56"
                    textAnchor="middle"
                    fill="#ffffff"
                    fontSize="20"
                    fontWeight="800"
                    fontFamily="monospace"
                  >
                    {riskPct}%
                  </text>
                  <text
                    x="68"
                    y="72"
                    textAnchor="middle"
                    fill="#94a3b8"
                    fontSize="9.5"
                    fontWeight="700"
                  >
                    탬퍼링 위험도
                  </text>
                </svg>

                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <ShieldAlert size={14} color={monMeta.color} />
                    <span style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                      NBA 사무국 탬퍼링 조사 리스크
                    </span>
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: monMeta.color }}>
                    {monMeta.label} · {monMeta.penaltyPreview}
                  </div>
                  <div style={{ fontSize: 11, color: '#94a3b8' }}>
                    매주 일정 경과 시 위험도 -3% 자연 냉각 · 신뢰도 75+ 에이전시는 접촉 위험 -4% 감면
                  </div>
                </div>
              </div>

              {/* Target & Contact Mode Selector */}
              {activeRumor && (
                <div
                  style={{
                    padding: '11px 12px',
                    borderRadius: 10,
                    background: 'rgba(15,23,42,0.85)',
                    border: '1px solid rgba(56,189,248,0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 9,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontSize: 12, color: '#94a3b8' }}>선택된 백채널 타깃</span>
                    <span className="badge badge-sky">
                      {activeRumor.targetPlayerName} ({activeRumor.targetTeamAbbr} · OVR {activeRumor.targetOvr})
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6 }}>
                    {(Object.keys(BACKCHANNEL_MODE_META) as BackchannelContactMode[]).map((m) => {
                      const meta = BACKCHANNEL_MODE_META[m];
                      const active = contactMode === m;
                      return (
                        <button
                          key={m}
                          id={`btn-bc-mode-${m}`}
                          onClick={() => setContactMode(m)}
                          style={{
                            padding: '7px 6px',
                            borderRadius: 8,
                            cursor: 'pointer',
                            textAlign: 'center',
                            background: active ? 'rgba(232,23,75,0.22)' : 'rgba(15,23,42,0.7)',
                            border: active
                              ? '1px solid rgba(232,23,75,0.75)'
                              : '1px solid rgba(148,163,184,0.2)',
                            color: active ? '#fff' : '#cbd5e1',
                            fontSize: 11,
                            fontWeight: 700,
                          }}
                        >
                          <div>{meta.shortLabel}</div>
                          <div style={{ fontSize: 10, color: active ? '#fdb927' : '#94a3b8', marginTop: 2 }}>
                            +{meta.bonusPct}% / 위험+{Math.max(4, meta.baseRisk - trustDiscount)}%
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>{modeMeta.desc}</div>

                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      id="btn-execute-backchannel"
                      className="btn btn-primary"
                      style={{
                        flex: 1,
                        background: 'linear-gradient(90deg, #e8174b, #be123c)',
                        borderColor: '#fb7185',
                        justifyContent: 'center',
                        fontWeight: 800,
                      }}
                      onClick={() =>
                        executeBackchannelContactAction({
                          agencyId: chosenAgencyId,
                          targetPlayerId: activeRumor.targetPlayerId,
                          mode: contactMode,
                        })
                      }
                    >
                      <Lock size={14} /> 비밀 백채널 접촉 실행 (예상 위험 +{estRiskAdd}%)
                    </button>
                    <button
                      id="btn-open-rumor-trade-machine"
                      className="btn"
                      onClick={() => openTradeWithTeam(activeRumor.targetTeamId)}
                      title="해당 구단과 트레이드 머신에서 즉시 패키지 구성"
                    >
                      <ArrowLeftRight size={14} /> {activeRumor.targetTeamAbbr} 트레이드
                    </button>
                  </div>
                </div>
              )}

              {/* Active Backchannel Targets & Recent Logs */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: '#e2e8f0' }}>
                  <Sparkles size={13} color="#38bdf8" />
                  최근 백채널 접촉 및 사무국 징계 이력 ({activeState.contactLogs.length})
                </div>
                {activeState.contactLogs.length === 0 ? (
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 8,
                      background: 'rgba(15,23,42,0.55)',
                      fontSize: 11.5,
                      color: '#94a3b8',
                    }}
                  >
                    아직 백채널 접촉 기록이 없습니다. 좌측 루머 카드를 선택한 뒤 비밀 접촉을 실행하면 FA·트레이드 사전 협상 보너스를 확보할 수 있습니다.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 190, overflowY: 'auto' }}>
                    {activeState.contactLogs.slice(0, 6).map((log) => (
                      <div
                        key={log.id}
                        style={{
                          padding: '8px 10px',
                          borderRadius: 8,
                          background:
                            log.outcome === 'tampering_pick_forfeited'
                              ? 'rgba(232,23,75,0.16)'
                              : log.outcome === 'tampering_fined'
                                ? 'rgba(245,158,11,0.14)'
                                : 'rgba(16,185,129,0.12)',
                          border:
                            log.outcome === 'tampering_pick_forfeited'
                              ? '1px solid rgba(232,23,75,0.48)'
                              : log.outcome === 'tampering_fined'
                                ? '1px solid rgba(245,158,11,0.42)'
                                : '1px solid rgba(16,185,129,0.35)',
                          fontSize: 11.5,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#94a3b8', fontSize: 10.5 }}>
                          <span>
                            {log.date} · {log.agencyName} → {log.targetPlayerName} ({log.targetTeamAbbr})
                          </span>
                          <span className="font-mono">위험도 {log.riskAfter}%</span>
                        </div>
                        <div style={{ color: '#f8fafc', fontWeight: 700, marginTop: 3 }}>
                          <MessageSquare size={11} style={{ display: 'inline', marginRight: 4 }} />
                          {log.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
