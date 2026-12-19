import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  Eye,
  Handshake,
  Lock,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  AGENCY_LIST,
  ensureAgentNetworkState,
  generateAgencySpecialEvents,
  getAgencyMarketIntel,
  getAgencyNegotiationBonus,
} from '../../state/facades/aiFacade';
import { useGameStore } from '../../state/gameStore';
import type { AgencyId } from '../../types/game';
import { formatMillions } from '../../utils/format';

export const AgentNetworkPanel: React.FC = () => {
  const {
    teams,
    userTeamId,
    freeAgents,
    freeAgency,
    cba,
    currentDate,
    agentNetwork,
    openPlayerProfile,
    openNegotiationDialogue,
    openTradeWithTeam,
  } = useGameStore();

  const [selectedAgencyId, setSelectedAgencyId] = useState<AgencyId>('klutch');

  const effectiveTeamId = userTeamId ?? 'LAL';

  const safeNetwork = useMemo(
    () => ensureAgentNetworkState(agentNetwork, effectiveTeamId, currentDate),
    [agentNetwork, effectiveTeamId, currentDate]
  );

  const report = useMemo(
    () =>
      getAgencyMarketIntel({
        agencyId: selectedAgencyId,
        network: safeNetwork,
        teams,
        freeAgents,
        freeAgency,
        userTeamId: effectiveTeamId,
      }),
    [selectedAgencyId, safeNetwork, teams, freeAgents, freeAgency, effectiveTeamId]
  );

  const specialIntel = useMemo(
    () =>
      generateAgencySpecialEvents({
        agencyId: selectedAgencyId,
        network: safeNetwork,
        teams,
        userTeamId: effectiveTeamId,
        currentDate,
      }),
    [selectedAgencyId, safeNetwork, teams, effectiveTeamId, currentDate]
  );

  const avgTrust = Math.round(
    AGENCY_LIST.reduce((sum, a) => sum + safeNetwork.agencies[a.id].score, 0) / AGENCY_LIST.length
  );
  const unlockedCount = AGENCY_LIST.filter(
    (a) => getAgencyNegotiationBonus(safeNetwork, a.id).intelUnlocked
  ).length;
  const totalDeals = AGENCY_LIST.reduce(
    (sum, a) => sum + safeNetwork.agencies[a.id].dealsCompleted,
    0
  );

  return (
    <div id="fo-agent-network-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Overview Header */}
      <div
        className="panel"
        style={{
          padding: '14px 16px',
          background:
            'linear-gradient(135deg, rgba(15,23,42,0.96), rgba(30,41,59,0.75))',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Handshake size={18} color="#fdb927" />
              <strong style={{ fontSize: 15, color: '#f8fafc' }}>
                NBA 에이전트 관계도 · 구단 평판 네트워크 (Agent Power Hub)
              </strong>
              <span className="badge badge-sky">6대 글로벌 에이전시</span>
            </div>
            <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 3 }}>
              대화형 FA · 연장 · 1R 루키 스케일(120% 예우) · PO/NTC 합의 이력이 에이전시 신뢰도에 영구 누적되어 차기 협상 초기 합의율과 FA 사전 제보에 반영됩니다.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-amber font-mono">
              평균 평판 {avgTrust}/100
            </span>
            <span className="badge badge-green font-mono">
              FA 사전 제보 해금 {unlockedCount}/6곳
            </span>
            <span className="badge badge-sky font-mono">
              누적 성사 계약 {totalDeals}건
            </span>
          </div>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(300px, 340px) minmax(0, 1fr)',
          gap: 14,
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: 6 Agencies Selector */}
        <div
          className="panel"
          style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 8 }}
        >
          <div
            style={{
              fontSize: 11.5,
              fontWeight: 800,
              color: '#94a3b8',
              padding: '4px 6px',
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>주요 NBA 에이전시</span>
            <span>신뢰도 · 특전</span>
          </div>

          {AGENCY_LIST.map((meta) => {
            const st = safeNetwork.agencies[meta.id];
            const bonus = getAgencyNegotiationBonus(safeNetwork, meta.id);
            const active = selectedAgencyId === meta.id;

            return (
              <button
                key={meta.id}
                id={`agency-card-${meta.id}`}
                type="button"
                onClick={() => setSelectedAgencyId(meta.id)}
                style={{
                  textAlign: 'left',
                  padding: '11px 12px',
                  borderRadius: 11,
                  cursor: 'pointer',
                  background: active
                    ? 'linear-gradient(135deg, rgba(56,189,248,0.16), rgba(15,23,42,0.92))'
                    : '#0d1322',
                  border: active
                    ? `1.5px solid ${meta.accentColor}`
                    : '1px solid rgba(148,163,184,0.16)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  transition: 'all 0.15s ease',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span
                      className="font-mono"
                      style={{
                        width: 34,
                        height: 24,
                        borderRadius: 6,
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: 10.5,
                        fontWeight: 900,
                        background: `${meta.accentColor}22`,
                        border: `1px solid ${meta.accentColor}88`,
                        color: meta.accentColor,
                      }}
                    >
                      {meta.badgeText}
                    </span>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#f8fafc' }}>
                        {meta.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                        대표: {meta.leadAgent} · {meta.headquarters}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div
                      className="font-mono"
                      style={{
                        fontSize: 16,
                        fontWeight: 900,
                        color: bonus.tierColor,
                        lineHeight: 1,
                      }}
                    >
                      {st.score}
                    </div>
                    <div style={{ fontSize: 9.5, color: '#94a3b8', marginTop: 2 }}>
                      / 100
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div
                  style={{
                    height: 6,
                    borderRadius: 999,
                    background: 'rgba(148,163,184,0.18)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${st.score}%`,
                      height: '100%',
                      background: bonus.tierColor,
                      borderRadius: 999,
                    }}
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: 10.5,
                  }}
                >
                  <span style={{ color: bonus.tierColor, fontWeight: 800 }}>
                    {bonus.tierLabel}
                  </span>
                  <span style={{ color: bonus.intelUnlocked ? '#4ade80' : '#64748b' }}>
                    {bonus.intelUnlocked ? '🔓 사전 제보 ON' : '🔒 68+ 해금'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* RIGHT COLUMN: Detailed Agency Power Card */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Selected Agency Hero */}
          <div
            className="panel"
            style={{
              padding: '16px 18px',
              borderColor: `${report.meta.accentColor}55`,
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: 12,
                marginBottom: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Building2 size={17} color={report.meta.accentColor} />
                  <h3 style={{ margin: 0, fontSize: 17, fontWeight: 900, color: '#f8fafc' }}>
                    {report.meta.koreanName}
                  </h3>
                  <span
                    className="badge"
                    style={{
                      background: `${report.bonus.tierColor}22`,
                      border: `1px solid ${report.bonus.tierColor}66`,
                      color: report.bonus.tierColor,
                      fontWeight: 800,
                    }}
                  >
                    {report.bonus.tierLabel} ({report.state.score}/100)
                  </span>
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginTop: 4 }}>
                  대표 에이전트: <strong style={{ color: '#e2e8f0' }}>{report.meta.koreanLeadAgent}</strong> · 특화 분야: {report.meta.specialty}
                </div>
                <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 3 }}>
                  협상 성향: {report.meta.negotiationStyle}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  flexWrap: 'wrap',
                }}
              >
                <div
                  className="settings-card"
                  style={{ padding: '8px 12px', textAlign: 'center', minWidth: 94 }}
                >
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>초기 합의 보정</div>
                  <div
                    className="font-mono"
                    style={{
                      fontSize: 16,
                      fontWeight: 900,
                      color:
                        report.bonus.scoreDelta > 0
                          ? '#4ade80'
                          : report.bonus.scoreDelta < 0
                            ? '#fb7185'
                            : '#cbd5e1',
                    }}
                  >
                    {report.bonus.scoreDelta >= 0 ? `+${report.bonus.scoreDelta}%` : `${report.bonus.scoreDelta}%`}
                  </div>
                </div>
                <div
                  className="settings-card"
                  style={{ padding: '8px 12px', textAlign: 'center', minWidth: 94 }}
                >
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>초기 인내심 보정</div>
                  <div
                    className="font-mono"
                    style={{
                      fontSize: 16,
                      fontWeight: 900,
                      color:
                        report.bonus.patienceDelta > 0
                          ? '#38bdf8'
                          : report.bonus.patienceDelta < 0
                            ? '#fb7185'
                            : '#cbd5e1',
                    }}
                  >
                    {report.bonus.patienceDelta >= 0 ? `+${report.bonus.patienceDelta}` : `${report.bonus.patienceDelta}`}
                  </div>
                </div>
                <div
                  className="settings-card"
                  style={{ padding: '8px 12px', textAlign: 'center', minWidth: 94 }}
                >
                  <div style={{ fontSize: 10, color: '#94a3b8' }}>계약 성사 / 결렬</div>
                  <div className="font-mono" style={{ fontSize: 15, fontWeight: 900, color: '#f8fafc' }}>
                    <span style={{ color: '#4ade80' }}>{report.state.dealsCompleted}</span>
                    {' / '}
                    <span style={{ color: '#fb7185' }}>{report.state.dealsWalkedAway}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Active Perk Banner */}
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 10,
                background: report.bonus.intelUnlocked
                  ? 'rgba(52,211,153,0.11)'
                  : 'rgba(148,163,184,0.09)',
                border: `1px solid ${report.bonus.intelUnlocked ? 'rgba(52,211,153,0.4)' : 'rgba(148,163,184,0.22)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                fontSize: 12,
                color: report.bonus.intelUnlocked ? '#6ee7b7' : '#cbd5e1',
                fontWeight: 700,
              }}
            >
              <ShieldCheck size={15} />
              <span>활성 협상 특전: {report.bonus.perkSummary}</span>
            </div>
          </div>

          {/* 2-Column Sub-grid: FA Market Intel + Represented Stars */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              gap: 14,
              alignItems: 'start',
            }}
          >
            {/* FA Market Pre-Briefing Intel */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  {report.bonus.intelUnlocked ? (
                    <Eye size={15} color="#4ade80" />
                  ) : (
                    <Lock size={15} color="#94a3b8" />
                  )}
                  FA 시장 타 팀 오퍼 사전 제보
                </h3>
                <span
                  className={`badge ${report.bonus.intelUnlocked ? 'badge-green' : 'badge-muted'}`}
                >
                  {report.bonus.intelUnlocked ? '사전 제보 활성' : '신뢰도 68+ 필요'}
                </span>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {report.faIntelList.length === 0 ? (
                  <div style={{ fontSize: 12, color: '#94a3b8', padding: '12px 4px' }}>
                    현재 FA 시장에 등록된 {report.meta.name} 소속 선수가 없습니다.
                  </div>
                ) : (
                  report.faIntelList.slice(0, 5).map((item) => (
                    <div
                      key={item.fa.id}
                      className="settings-card"
                      style={{
                        padding: '10px 12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 5,
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <strong style={{ fontSize: 13, color: '#f8fafc' }}>{item.fa.name}</strong>
                          <span className="badge badge-muted" style={{ fontSize: 10 }}>
                            {item.fa.pos} · OVR {item.fa.ovr}
                          </span>
                        </div>
                        <button
                          id={`btn-agent-fa-talk-${item.fa.id}`}
                          type="button"
                          className="btn btn-sm btn-sky"
                          onClick={() =>
                            openNegotiationDialogue({
                              domain: 'fa_negotiation',
                              faId: item.fa.id,
                              years: 2,
                              firstYearSalary: Math.max(cba.vetMinCapHit, Math.min(item.estimatedAskingUsd, cba.taxMle)),
                              option: 'none',
                              hasNtc: false,
                              rolePromise: item.fa.ovr >= 78 ? 'starter' : 'rotation',
                              exceptionUsed: 'vet_min',
                            })
                          }
                        >
                          💬 협상실
                        </button>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.45 }}>
                        {report.bonus.intelUnlocked ? (
                          <>
                            <Sparkles
                              size={12}
                              color="#fdb927"
                              style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }}
                            />
                            {item.whisperNote}
                          </>
                        ) : (
                          <span style={{ color: '#64748b' }}>🔒 {item.whisperNote}</span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Represented NBA Stars */}
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <Users size={15} color="#38bdf8" />
                  소속 핵심 NBA 고객 ({report.representedStars.length}명)
                </h3>
                <span className="badge badge-amber">
                  만기 예정 {report.expiringStarsCount}명
                </span>
              </div>
              <div
                className="panel-body"
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  maxHeight: 330,
                  overflowY: 'auto',
                }}
              >
                {report.representedStars.slice(0, 12).map((s) => (
                  <button
                    key={s.player.id}
                    type="button"
                    onClick={() => openPlayerProfile(s.player.id)}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '8px 10px',
                      borderRadius: 9,
                      background: '#0d1322',
                      border: '1px solid rgba(148,163,184,0.16)',
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: 10.5,
                          fontWeight: 900,
                          padding: '2px 6px',
                          borderRadius: 5,
                          background: `${s.teamColor}33`,
                          color: '#f8fafc',
                        }}
                      >
                        {s.teamAbbr}
                      </span>
                      <div>
                        <div style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc' }}>
                          {s.player.name}{' '}
                          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>
                            ({s.player.pos} · {s.player.age}세)
                          </span>
                        </div>
                        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
                          연봉 {formatMillions(s.player.salary)} · {s.player.contract}
                        </div>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      {s.isExpiring && (
                        <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                          만기
                        </span>
                      )}
                      <span
                        className="badge badge-sky font-mono"
                        style={{ fontSize: 11, fontWeight: 900 }}
                      >
                        OVR {s.player.ovr}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Phase 36-D: Agency Special Events — Package Deal Hints & Switch Rumors */}
          <div
            id="agency-special-intel-panel"
            className="panel"
            style={{ borderColor: 'rgba(253,185,39,0.42)' }}
          >
            <div className="panel-header">
              <h3 className="panel-title">
                <Sparkles size={15} color="#fdb927" />
                에이전시 특화 인텔 · 동반 이적 패키지 힌트 & 에이전트 교체 루머
              </h3>
              <span className={`badge ${specialIntel.unlocked ? 'badge-green' : 'badge-amber'}`}>
                {specialIntel.unlocked
                  ? `패키지 제보 ${specialIntel.packageDealHints.length}건 · 루머 ${specialIntel.switchRumors.length}건`
                  : `신뢰도 68+ 시 패키지 힌트 해금`}
              </span>
            </div>

            <div
              className="panel-body"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
                gap: 12,
              }}
            >
              {/* Left: Superstar Package Deal Hints */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#fde68a' }}>
                  🤝 동반 이적 패키지 힌트 (우호 에이전시 특권)
                </div>
                {specialIntel.unlocked ? (
                  specialIntel.packageDealHints.length > 0 ? (
                    specialIntel.packageDealHints.map((hint, idx) => (
                      <div
                        key={hint.id}
                        id={`agency-package-hint-${idx}`}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 10,
                          background: 'rgba(253,185,39,0.08)',
                          border: '1px solid rgba(253,185,39,0.3)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc' }}>
                            {hint.headline}
                          </span>
                          <span className="badge badge-amber font-mono" style={{ fontSize: 10, whiteSpace: 'nowrap' }}>
                            {formatMillions(hint.estCombinedSalary)}
                          </span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.45 }}>
                          {hint.detail}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                          <button
                            id={`btn-agency-package-trade-${idx}`}
                            type="button"
                            className="btn btn-sm btn-primary"
                            style={{ fontSize: 11 }}
                            onClick={() => openTradeWithTeam(hint.partnerTeamId)}
                          >
                            <ArrowLeftRight size={12} /> {hint.partnerTeamAbbr} 트레이드 머신 바로가기
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div style={{ fontSize: 12, color: '#94a3b8', padding: '10px 0' }}>
                      현재 이 에이전시 소속 타 구단 스타 패키지 힌트가 없습니다.
                    </div>
                  )
                ) : (
                  <div
                    style={{
                      padding: '14px 12px',
                      borderRadius: 10,
                      background: 'rgba(15,23,42,0.65)',
                      border: '1px dashed rgba(148,163,184,0.28)',
                      fontSize: 12,
                      color: '#94a3b8',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <Lock size={14} color="#fdb927" />
                    <span>
                      {report.meta.koreanName} 신뢰도를 68점 이상 달성하면 타 구단 스타 동반 이적 패키지 비공식 힌트가 해금됩니다.
                    </span>
                  </div>
                )}
              </div>

              {/* Right: Agency Switch Rumors */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11.5, fontWeight: 800, color: '#7dd3fc' }}>
                  🔄 만기 계약 선수 에이전트 교체 루머
                </div>
                {specialIntel.switchRumors.map((rumor, idx) => (
                  <div
                    key={rumor.id}
                    id={`agency-switch-rumor-${idx}`}
                    style={{
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#0d1322',
                      border: `1px solid ${rumor.direction === 'joining' ? 'rgba(56,189,248,0.34)' : 'rgba(251,113,133,0.34)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => openPlayerProfile(rumor.playerId)}
                        style={{
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          color: '#f8fafc',
                          fontSize: 12.5,
                          fontWeight: 800,
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        {rumor.headline}
                      </button>
                      <span
                        className={`badge ${rumor.direction === 'joining' ? 'badge-sky' : 'badge-red'}`}
                        style={{ fontSize: 9.5, whiteSpace: 'nowrap' }}
                      >
                        {rumor.direction === 'joining' ? '합류 유력' : '이탈 주의'}
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', lineHeight: 1.45 }}>
                      {rumor.impactNote}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Relationship Event Timeline */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <TrendingUp size={15} color="#fdb927" />
                {report.meta.koreanName} 평판 · 협상 신뢰도 변동 이력
              </h3>
              <span className="badge badge-muted">최근 {report.state.history.length}건</span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {report.state.history.map((ev) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 12px',
                    borderRadius: 9,
                    background: '#0d1322',
                    border: '1px solid rgba(148,163,184,0.14)',
                    fontSize: 12,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {ev.delta >= 0 ? (
                      <TrendingUp size={14} color={ev.delta > 0 ? '#4ade80' : '#38bdf8'} />
                    ) : (
                      <TrendingDown size={14} color="#fb7185" />
                    )}
                    <div>
                      <strong style={{ color: '#f8fafc' }}>{ev.playerName}</strong>
                      <span style={{ color: '#cbd5e1', marginLeft: 6 }}>{ev.reason}</span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
                    <span style={{ fontSize: 11, color: '#64748b' }}>{ev.date}</span>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: 11.5,
                        fontWeight: 900,
                        color:
                          ev.delta > 0 ? '#4ade80' : ev.delta < 0 ? '#fb7185' : '#94a3b8',
                      }}
                    >
                      {ev.delta > 0 ? `+${ev.delta}` : ev.delta === 0 ? '±0' : `${ev.delta}`} (→ {ev.newScore})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
