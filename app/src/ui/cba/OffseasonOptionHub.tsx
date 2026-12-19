import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  analyzeOffseasonOptionDecisions,
  getOffseasonTimelineStages,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import type { BirdRightsType, PreFaDecisionAction, PreFaDecisionMap } from '../../types/game';
import { formatMillions } from '../../utils/format';

type DecisionFilter = 'all' | 'to' | 'po' | 'rfa' | 'ufa';

function birdRightsLabel(b: BirdRightsType): string {
  if (b === 'full_bird') return '풀 버드';
  if (b === 'early_bird') return '얼리 버드';
  if (b === 'non_bird') return '논-버드';
  return '없음';
}

export function OffseasonOptionHub() {
  const {
    teams,
    userTeamId,
    cba,
    seasonStartYear,
    leagueSettings,
    playoffs,
    offseason,
    freeAgency,
    freeAgents,
    preFaDecisions,
    requestPlayerOptionDecision,
    applyOffseasonOptionDecisions,
    enterFreeAgencyPhase,
    openPlayerProfile,
  } = useGameStore();

  const [filter, setFilter] = useState<DecisionFilter>('all');
  const [previewTo, setPreviewTo] = useState<Record<string, 'exercised' | 'declined'>>({});
  const [previewPo, setPreviewPo] = useState<Record<string, 'opt_in' | 'opt_out'>>({});
  const [previewPreFa, setPreviewPreFa] = useState<PreFaDecisionMap>({});
  const [applying, setApplying] = useState(false);

  const userTeam = useMemo(
    () => teams.find((t) => t.id === userTeamId) ?? null,
    [teams, userTeamId]
  );

  const timeline = useMemo(
    () =>
      getOffseasonTimelineStages({
        seasonStartYear,
        offseason,
        freeAgency,
        playoffsComplete: playoffs?.stage === 'complete',
      }),
    [seasonStartYear, offseason, freeAgency, playoffs?.stage]
  );

  const sim = useMemo(() => {
    if (!userTeam) return null;
    return analyzeOffseasonOptionDecisions({
      team: userTeam,
      currentSeasonStartYear: seasonStartYear,
      cba,
      capGrowthRatePct: leagueSettings.capGrowthRatePct,
      preFaDecisions,
      previewToOverrides: previewTo,
      previewPoOverrides: previewPo,
      previewPreFaOverrides: previewPreFa,
      freeAgency,
      freeAgents,
    });
  }, [
    userTeam,
    seasonStartYear,
    cba,
    leagueSettings.capGrowthRatePct,
    preFaDecisions,
    previewTo,
    previewPo,
    previewPreFa,
    freeAgency,
    freeAgents,
  ]);

  if (!userTeam || !sim) return null;

  const hasUnsavedChanges =
    Object.keys(previewTo).length > 0 ||
    Object.keys(previewPreFa).length > 0;

  const scaleMax = Math.round(sim.targetCba.secondApron * 1.16);
  const pctOf = (val: number) => Math.max(0, Math.min(100, (val / scaleMax) * 100));
  const activeBarPct = pctOf(sim.projectedActivePayroll);
  const holdBarPct = Math.max(0, pctOf(sim.totalCapCharge) - activeBarPct);

  const activeBarColor =
    sim.capTier === 'second_apron'
      ? 'linear-gradient(90deg, #e8174b, #f43f5e)'
      : sim.capTier === 'first_apron' || sim.capTier === 'taxpayer'
        ? 'linear-gradient(90deg, #f59e0b, #fdb927)'
        : sim.capTier === 'under_cap'
          ? 'linear-gradient(90deg, #10b981, #4ade80)'
          : 'linear-gradient(90deg, #0284c7, #38bdf8)';

  const handleReset = () => {
    setPreviewTo({});
    setPreviewPo({});
    setPreviewPreFa({});
  };

  const handleApplyAll = async () => {
    setApplying(true);
    try {
      const mergedPreFa: PreFaDecisionMap = { ...preFaDecisions, ...previewPreFa };
      await applyOffseasonOptionDecisions({
        teamOptions: previewTo,
        preFaDecisions: mergedPreFa,
        targetSeasonStartYear: sim.targetSeasonStartYear,
      });
      setPreviewTo({});
      setPreviewPreFa({});
    } finally {
      setApplying(false);
    }
  };

  const togglePreFaDecision = (id: string, action: PreFaDecisionAction) => {
    setPreviewPreFa((prev) => ({ ...prev, [id]: action }));
  };

  const showTo = filter === 'all' || filter === 'to';
  const showPo = filter === 'all' || filter === 'po';
  const showRfa = filter === 'all' || filter === 'rfa';
  const showUfa = filter === 'all' || filter === 'ufa';

  return (
    <div id="offseason-option-hub" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* 1. 5-Stage NBA Offseason Master Timeline */}
      <div id="offseason-master-timeline" className="panel">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <CalendarClock size={17} color="#fdb927" />
            <h3 className="panel-title" style={{ fontSize: 15 }}>
              {timeline.offseasonYear} NBA 오프시즌 마스터 타임라인 · 6/29 옵션 & QO 마감 허브
            </h3>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <span className={`badge ${sim.isLiveFreeAgency ? 'badge-green' : timeline.isPreviewMode ? 'badge-sky' : 'badge-amber'}`}>
              {sim.isLiveFreeAgency
                ? `7월 FA 실시간 연동 (${sim.targetSeasonLabel})`
                : timeline.isPreviewMode
                  ? `사전 캡 플래닝 (${sim.targetSeasonLabel} 예상 · 캡 +${leagueSettings.capGrowthRatePct}%)`
                  : `🔥 6/29 옵션 · QO 최종 결정 단계 (${sim.targetSeasonLabel})`}
            </span>
            <span className="badge badge-muted font-mono">
              대상 구단: {userTeam.abbr}
            </span>
          </div>
        </div>
        <div className="panel-body">
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
              gap: 8,
            }}
          >
            {timeline.stages.map((st, idx) => {
              const isActive = st.status === 'active';
              const isDone = st.status === 'done';
              return (
                <div
                  key={st.id}
                  style={{
                    position: 'relative',
                    padding: '10px 11px',
                    borderRadius: 'var(--radius-sm)',
                    background: isActive
                      ? 'linear-gradient(135deg, rgba(232, 23, 75, 0.2), rgba(253, 185, 39, 0.14))'
                      : isDone
                        ? 'rgba(74, 222, 128, 0.08)'
                        : 'rgba(15, 23, 42, 0.6)',
                    border: `1px solid ${
                      isActive
                        ? 'rgba(253, 185, 39, 0.65)'
                        : isDone
                          ? 'rgba(74, 222, 128, 0.35)'
                          : 'var(--border-subtle)'
                    }`,
                    boxShadow: isActive ? '0 0 18px rgba(253, 185, 39, 0.14)' : 'none',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                    <span
                      className="font-mono"
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: isActive ? '#fdb927' : isDone ? '#4ade80' : 'var(--text-muted)',
                      }}
                    >
                      STEP {idx + 1} · {st.dateLabel}
                    </span>
                    {isDone && <CheckCircle2 size={13} color="#4ade80" />}
                    {isActive && (
                      <span
                        style={{
                          width: 7,
                          height: 7,
                          borderRadius: '50%',
                          background: '#fdb927',
                          boxShadow: '0 0 8px #fdb927',
                        }}
                      />
                    )}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: isActive ? '#ffffff' : 'var(--text-primary)' }}>
                    {st.title}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2, lineHeight: 1.35 }}>
                    {st.subtitle}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 2. Two-Column Workbench: Decision Table (Left) + Real-Time Cap & Apron Simulator (Right) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(330px, 1fr)',
          gap: 14,
          alignItems: 'start',
        }}
      >
        {/* LEFT PANEL: TO / PO / RFA QO / UFA Cap Hold Decision List */}
        <div id="option-qo-decision-panel" className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <SlidersHorizontal size={16} color="#38bdf8" />
              <h3 className="panel-title" style={{ fontSize: 14.5 }}>
                {sim.targetSeasonLabel} 옵션 · QO · 버드권 캡 홀드 의사결정 센터
              </h3>
            </div>
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
              {(
                [
                  { id: 'all', label: '전체' },
                  { id: 'to', label: `팀 옵션 (${sim.teamOptions.length})` },
                  { id: 'po', label: `플레이어 옵션 (${sim.playerOptions.length})` },
                  { id: 'rfa', label: `RFA QO (${sim.expiringRfas.length})` },
                  { id: 'ufa', label: `UFA 홀드 (${sim.expiringUfas.length})` },
                ] as { id: DecisionFilter; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={`btn btn-sm ${filter === tab.id ? 'btn-primary' : ''}`}
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={() => setFilter(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
              {(hasUnsavedChanges || Object.keys(previewPo).length > 0) && (
                <button
                  id="btn-reset-option-sim"
                  type="button"
                  className="btn btn-sm"
                  style={{ fontSize: 11, padding: '4px 8px' }}
                  onClick={handleReset}
                >
                  <RotateCcw size={12} />
                  초기화
                </button>
              )}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Section A: Team Options */}
            {showTo && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#fdb927', letterSpacing: '0.03em' }}>
                    ① 팀 옵션 (Team Option · 6/29 마감)
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    거절 시 차기 시즌 연봉 전액 절감 (선수 UFA 전환)
                  </span>
                </div>
                {sim.teamOptions.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', background: 'rgba(15,23,42,0.45)', borderRadius: 6 }}>
                    {sim.targetSeasonLabel} 시즌에 예정된 팀 옵션(TO) 대상 선수가 없습니다.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {sim.teamOptions.map((item) => {
                      const isDeclined = item.simulatedChoice === 'declined';
                      return (
                        <div
                          key={`to-${item.playerId}`}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-sm)',
                            background: isDeclined ? 'rgba(232, 23, 75, 0.1)' : 'rgba(15, 23, 42, 0.65)',
                            border: `1px solid ${isDeclined ? 'rgba(232, 23, 75, 0.45)' : 'var(--border-subtle)'}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ minWidth: 190 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 0,
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                  fontSize: 13.5,
                                  color: '#f8fafc',
                                  textDecoration: 'underline',
                                  textDecorationColor: 'rgba(56, 189, 248, 0.48)',
                                  textUnderlineOffset: 3,
                                }}
                                onClick={() => openPlayerProfile(item.playerId)}
                              >
                                {item.name}
                              </button>
                              <span className="badge badge-muted">{item.pos}</span>
                              <span className="badge badge-amber font-mono">OVR {item.ovr}</span>
                              <span className="badge badge-sky font-mono">TO {formatMillions(item.optionSalary)}</span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                              예상 시장가 {formatMillions(item.fairMarket)} · {item.recommendation}
                            </div>
                          </div>

                          {item.confirmed ? (
                            <span className="badge badge-green">
                              <CheckCircle2 size={11} /> 행사 확정
                            </span>
                          ) : (
                            <div style={{ display: 'flex', gap: 5 }}>
                              <button
                                id={`btn-sim-to-exercise-${item.playerId}`}
                                type="button"
                                className={`btn btn-sm ${!isDeclined ? 'btn-sky' : ''}`}
                                onClick={() =>
                                  setPreviewTo((prev) => ({ ...prev, [item.playerId]: 'exercised' }))
                                }
                              >
                                옵션 행사
                              </button>
                              <button
                                id={`btn-sim-to-decline-${item.playerId}`}
                                type="button"
                                className={`btn btn-sm ${isDeclined ? 'btn-primary' : ''}`}
                                onClick={() =>
                                  setPreviewTo((prev) => ({ ...prev, [item.playerId]: 'declined' }))
                                }
                              >
                                옵션 거절 ({formatMillions(item.optionSalary)} 절감)
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Section B: Player Options */}
            {showPo && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', letterSpacing: '0.03em' }}>
                    ② 플레이어 옵션 (Player Option · 선수 결정 예측)
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    옵트인/아웃 시나리오 시뮬레이션 또는 즉시 선수 통보 요청
                  </span>
                </div>
                {sim.playerOptions.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', background: 'rgba(15,23,42,0.45)', borderRadius: 6 }}>
                    {sim.targetSeasonLabel} 시즌 플레이어 옵션(PO) 대상 선수가 없습니다.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {sim.playerOptions.map((item) => {
                      const simOut = item.simulatedChoice === 'opt_out';
                      return (
                        <div
                          key={`po-${item.playerId}`}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-sm)',
                            background: 'rgba(15, 23, 42, 0.65)',
                            border: '1px solid rgba(56, 189, 248, 0.28)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ minWidth: 190 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                style={{
                                  background: 'transparent',
                                  border: 'none',
                                  padding: 0,
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                  fontSize: 13.5,
                                  color: '#f8fafc',
                                  textDecoration: 'underline',
                                  textDecorationColor: 'rgba(56, 189, 248, 0.48)',
                                  textUnderlineOffset: 3,
                                }}
                                onClick={() => openPlayerProfile(item.playerId)}
                              >
                                {item.name}
                              </button>
                              <span className="badge badge-muted">{item.pos}</span>
                              <span className="badge badge-amber font-mono">OVR {item.ovr}</span>
                              <span className="badge badge-sky font-mono">PO {formatMillions(item.optionSalary)}</span>
                              <span className={`badge ${(item.optOutProbPct ?? 50) >= 60 ? 'badge-red' : 'badge-green'} font-mono`}>
                                옵트아웃 확률 {item.optOutProbPct ?? 50}%
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                              예상 시장가 {formatMillions(item.fairMarket)} · {item.recommendation}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className={`btn btn-sm ${!simOut ? 'btn-sky' : ''}`}
                              onClick={() =>
                                setPreviewPo((prev) => ({ ...prev, [item.playerId]: 'opt_in' }))
                              }
                            >
                              옵트인 가정
                            </button>
                            <button
                              type="button"
                              className={`btn btn-sm ${simOut ? 'btn-primary' : ''}`}
                              onClick={() =>
                                setPreviewPo((prev) => ({ ...prev, [item.playerId]: 'opt_out' }))
                              }
                            >
                              옵트아웃 가정
                            </button>
                            {!sim.isLiveFreeAgency && (
                              <button
                                id={`btn-resolve-po-${item.playerId}`}
                                type="button"
                                className="btn btn-sm"
                                style={{ borderColor: 'rgba(253, 185, 39, 0.5)', color: '#fde68a' }}
                                onClick={() => requestPlayerOptionDecision(item.playerId, sim.targetSeasonStartYear)}
                              >
                                선수 결정 요청
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Section C: Expiring RFA Qualifying Offers */}
            {showRfa && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#4ade80', letterSpacing: '0.03em' }}>
                    ③ 제한적 FA 퀄리파잉 오퍼 (RFA QO · 6/29 마감)
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    QO 제시 시 48시간 타 구단 오퍼시트 매칭 권한 확보
                  </span>
                </div>
                {sim.expiringRfas.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', background: 'rgba(15,23,42,0.45)', borderRadius: 6 }}>
                    {sim.targetSeasonLabel} 여름 루키 스케일 만료 RFA(QO 대상) 선수가 없습니다.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {sim.expiringRfas.map((item) => (
                      <div
                        key={`rfa-${item.playerId}`}
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background:
                            item.decision === 'renounce'
                              ? 'rgba(232, 23, 75, 0.09)'
                              : item.decision === 'decline_qo'
                                ? 'rgba(253, 185, 39, 0.08)'
                                : 'rgba(15, 23, 42, 0.65)',
                          border: `1px solid ${
                            item.decision === 'renounce'
                              ? 'rgba(232, 23, 75, 0.42)'
                              : item.decision === 'decline_qo'
                                ? 'rgba(253, 185, 39, 0.4)'
                                : 'rgba(74, 222, 128, 0.32)'
                          }`,
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 10,
                          flexWrap: 'wrap',
                        }}
                      >
                        <div style={{ minWidth: 190 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13, color: '#ffffff' }}>{item.name}</strong>
                            <span className="badge badge-muted">{item.pos}</span>
                            <span className="badge badge-green">RFA</span>
                            <span className="badge badge-amber font-mono">OVR {item.ovr}</span>
                            <span className="badge badge-sky font-mono">
                              QO {formatMillions(item.qoSalary)} · 홀드 {formatMillions(item.activeCapHold)}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                            {birdRightsLabel(item.birdRights)} · {item.recommendation}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          <button
                            id={`btn-sim-rfa-keep-${item.playerId}`}
                            type="button"
                            className={`btn btn-sm ${item.decision === 'keep' ? 'btn-sky' : ''}`}
                            onClick={() => togglePreFaDecision(item.playerId, 'keep')}
                          >
                            QO 제시 (RFA)
                          </button>
                          <button
                            id={`btn-sim-rfa-decline-${item.playerId}`}
                            type="button"
                            className={`btn btn-sm ${item.decision === 'decline_qo' ? 'btn-primary' : ''}`}
                            onClick={() => togglePreFaDecision(item.playerId, 'decline_qo')}
                          >
                            QO 철회 (UFA)
                          </button>
                          <button
                            id={`btn-sim-rfa-renounce-${item.playerId}`}
                            type="button"
                            className={`btn btn-sm ${item.decision === 'renounce' ? 'btn-primary' : ''}`}
                            onClick={() => togglePreFaDecision(item.playerId, 'renounce')}
                          >
                            버드권 포기 ($0)
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Section D: Expiring UFA Cap Holds & Bird Rights */}
            {showUfa && (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 7 }}>
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#c084fc', letterSpacing: '0.03em' }}>
                    ④ 만기 FA 버드권 & 캡 홀드 (Cap Hold · Renounce 관리)
                  </span>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    버드권 포기(Renounce) 시 캡 홀드 $0 → 즉시 캡 스페이스 확보
                  </span>
                </div>
                {sim.expiringUfas.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '8px 10px', background: 'rgba(15,23,42,0.45)', borderRadius: 6 }}>
                    {sim.targetSeasonLabel} 여름 만기 예정인 비제한 FA 캡 홀드 대상이 없습니다.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {sim.expiringUfas.map((item) => {
                      const isRenounced = item.decision === 'renounce';
                      return (
                        <div
                          key={`ufa-${item.playerId}`}
                          style={{
                            padding: '10px 12px',
                            borderRadius: 'var(--radius-sm)',
                            background: isRenounced ? 'rgba(74, 222, 128, 0.08)' : 'rgba(15, 23, 42, 0.65)',
                            border: `1px solid ${isRenounced ? 'rgba(74, 222, 128, 0.38)' : 'var(--border-subtle)'}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ minWidth: 190 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <strong style={{ fontSize: 13, color: '#ffffff' }}>{item.name}</strong>
                              <span className="badge badge-muted">{item.pos}</span>
                              <span className="badge badge-amber font-mono">OVR {item.ovr}</span>
                              <span className="badge badge-muted">{birdRightsLabel(item.birdRights)}</span>
                              <span className={`badge ${isRenounced ? 'badge-green' : 'badge-red'} font-mono`}>
                                {isRenounced
                                  ? `홀드 $0 (+${formatMillions(item.fullCapHold)} 확보)`
                                  : `캡 홀드 ${formatMillions(item.fullCapHold)}`}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
                              직전 연봉 {formatMillions(item.prevSalary)} · {item.recommendation}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 5 }}>
                            <button
                              id={`btn-sim-ufa-keep-${item.playerId}`}
                              type="button"
                              className={`btn btn-sm ${!isRenounced ? 'btn-sky' : ''}`}
                              onClick={() => togglePreFaDecision(item.playerId, 'keep')}
                            >
                              버드권 유지
                            </button>
                            <button
                              id={`btn-sim-ufa-renounce-${item.playerId}`}
                              type="button"
                              className={`btn btn-sm ${isRenounced ? 'btn-primary' : ''}`}
                              onClick={() => togglePreFaDecision(item.playerId, 'renounce')}
                            >
                              버드권 포기 ({formatMillions(item.fullCapHold)} 해제)
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANEL: Real-Time Projected Cap Space & Apron Simulator */}
        <div
          id="cap-apron-live-simulator"
          className="panel"
          style={{
            borderColor:
              sim.capTierTone === 'red'
                ? 'rgba(232, 23, 75, 0.5)'
                : sim.capTierTone === 'green'
                  ? 'rgba(74, 222, 128, 0.45)'
                  : 'rgba(56, 189, 248, 0.4)',
          }}
        >
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <Wallet size={16} color="#fdb927" />
              <h3 className="panel-title" style={{ fontSize: 14.5 }}>
                실시간 {sim.targetSeasonLabel} 캡 & 에이프런 시뮬레이터
              </h3>
            </div>
            <span
              className={`badge ${
                sim.capTierTone === 'red'
                  ? 'badge-red'
                  : sim.capTierTone === 'amber'
                    ? 'badge-amber'
                    : sim.capTierTone === 'green'
                      ? 'badge-green'
                      : 'badge-sky'
              }`}
            >
              {sim.capTierLabel}
            </span>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            {/* 2x2 KPI Summary */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
              <div
                style={{
                  padding: '10px 11px',
                  borderRadius: 'var(--radius-sm)',
                  background: sim.projectedCapSpace > 0 ? 'rgba(74, 222, 128, 0.1)' : 'rgba(15, 23, 42, 0.7)',
                  border: `1px solid ${sim.projectedCapSpace > 0 ? 'rgba(74, 222, 128, 0.42)' : 'var(--border-subtle)'}`,
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>예상 가용 캡 스페이스</div>
                <div
                  id="sim-projected-cap-space"
                  className="font-mono"
                  style={{
                    fontSize: 20,
                    fontWeight: 800,
                    color: sim.projectedCapSpace > 0 ? '#4ade80' : '#94a3b8',
                    marginTop: 2,
                  }}
                >
                  {formatMillions(sim.projectedCapSpace)}
                </div>
                {sim.capSavedByDecisions > 0 ? (
                  <div style={{ fontSize: 10.5, color: '#fdb927', fontWeight: 700, marginTop: 2 }}>
                    ⚡ 결정 반영 시 {formatMillions(sim.capSavedByDecisions)} 절감
                  </div>
                ) : (
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                    샐러리캡 {formatMillions(sim.targetCba.salaryCap)} 기준
                  </div>
                )}
              </div>

              <div
                style={{
                  padding: '10px 11px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(15, 23, 42, 0.7)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>캡 산정 총액 (연봉 + 홀드)</div>
                <div
                  id="sim-total-cap-charge"
                  className="font-mono"
                  style={{ fontSize: 20, fontWeight: 800, color: '#ffffff', marginTop: 2 }}
                >
                  {formatMillions(sim.totalCapCharge)}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  캡 홀드 {formatMillions(sim.activeCapHoldsTotal)} 포함
                </div>
              </div>

              <div
                style={{
                  padding: '10px 11px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(15, 23, 42, 0.7)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>확정 연봉 (사치세·에이프런 기준)</div>
                <div
                  id="sim-active-payroll"
                  className="font-mono"
                  style={{ fontSize: 18, fontWeight: 800, color: '#38bdf8', marginTop: 2 }}
                >
                  {formatMillions(sim.projectedActivePayroll)}
                </div>
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  보장 계약 {sim.committedPlayersCount}명 + 옵션 행사분
                </div>
              </div>

              <div
                style={{
                  padding: '10px 11px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(15, 23, 42, 0.7)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>예상 가용 예외조항</div>
                <div style={{ fontSize: 12, fontWeight: 700, color: '#fde68a', marginTop: 4, lineHeight: 1.35 }}>
                  {sim.availableMleLabel}
                </div>
              </div>
            </div>

            {/* Visual Multi-Threshold Apron Gauge */}
            <div
              id="cap-apron-gauge"
              style={{
                padding: '12px 12px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(10, 14, 26, 0.75)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                  에이프런 · 사치세 임계선 게이지
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  실선=확정 연봉 · 반투명=캡 홀드
                </span>
              </div>

              {/* Bar container */}
              <div
                style={{
                  position: 'relative',
                  height: 22,
                  borderRadius: 6,
                  background: 'rgba(30, 41, 59, 0.9)',
                  overflow: 'hidden',
                  border: '1px solid rgba(148, 163, 184, 0.2)',
                }}
              >
                {/* Solid active payroll */}
                <div
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: `${activeBarPct}%`,
                    background: activeBarColor,
                    transition: 'width 260ms ease',
                  }}
                />
                {/* Stacked cap holds */}
                {holdBarPct > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      left: `${activeBarPct}%`,
                      top: 0,
                      bottom: 0,
                      width: `${holdBarPct}%`,
                      background: 'repeating-linear-gradient(45deg, rgba(253,185,39,0.55), rgba(253,185,39,0.55) 5px, rgba(253,185,39,0.22) 5px, rgba(253,185,39,0.22) 10px)',
                      transition: 'left 260ms ease, width 260ms ease',
                    }}
                  />
                )}

                {/* Vertical Threshold Markers */}
                {[
                  { val: sim.targetCba.salaryCap, color: '#4ade80', label: 'CAP' },
                  { val: sim.targetCba.luxuryTax, color: '#38bdf8', label: 'TAX' },
                  { val: sim.targetCba.firstApron, color: '#fdb927', label: '1ST' },
                  { val: sim.targetCba.secondApron, color: '#e8174b', label: '2ND' },
                ].map((mk) => (
                  <div
                    key={mk.label}
                    title={`${mk.label}: ${formatMillions(mk.val)}`}
                    style={{
                      position: 'absolute',
                      left: `${pctOf(mk.val)}%`,
                      top: 0,
                      bottom: 0,
                      width: 2,
                      background: mk.color,
                      boxShadow: `0 0 6px ${mk.color}`,
                    }}
                  />
                ))}
              </div>

              {/* Threshold Legend Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 6,
                  marginTop: 9,
                  fontSize: 11,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 7px', borderRadius: 4, background: 'rgba(15,23,42,0.7)' }}>
                  <span style={{ color: '#4ade80' }}>샐러리캡</span>
                  <span className="font-mono">{formatMillions(sim.targetCba.salaryCap)}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 7px', borderRadius: 4, background: 'rgba(15,23,42,0.7)' }}>
                  <span style={{ color: '#38bdf8' }}>사치세선</span>
                  <span className="font-mono" style={{ color: sim.taxDelta > 0 ? '#fda4af' : '#86efac' }}>
                    {sim.taxDelta > 0 ? `+${formatMillions(sim.taxDelta)} 초과` : `${formatMillions(-sim.taxDelta)} 여유`}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 7px', borderRadius: 4, background: 'rgba(15,23,42,0.7)' }}>
                  <span style={{ color: '#fdb927' }}>1차 에이프런</span>
                  <span className="font-mono" style={{ color: sim.firstApronDelta > 0 ? '#fda4af' : '#86efac' }}>
                    {sim.firstApronDelta > 0
                      ? `+${formatMillions(sim.firstApronDelta)} 초과`
                      : `${formatMillions(-sim.firstApronDelta)} 여유`}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 7px', borderRadius: 4, background: 'rgba(15,23,42,0.7)' }}>
                  <span style={{ color: '#e8174b' }}>2차 에이프런</span>
                  <span className="font-mono" style={{ color: sim.secondApronDelta > 0 ? '#fb7185' : '#86efac' }}>
                    {sim.secondApronDelta > 0
                      ? `+${formatMillions(sim.secondApronDelta)} 초과`
                      : `${formatMillions(-sim.secondApronDelta)} 여유`}
                  </span>
                </div>
              </div>
            </div>

            {/* CBA Advisory Note */}
            <div
              style={{
                padding: '9px 11px',
                borderRadius: 'var(--radius-sm)',
                background:
                  sim.capTier === 'second_apron'
                    ? 'rgba(232, 23, 75, 0.12)'
                    : 'rgba(56, 189, 248, 0.08)',
                border: `1px solid ${
                  sim.capTier === 'second_apron'
                    ? 'rgba(232, 23, 75, 0.38)'
                    : 'rgba(56, 189, 248, 0.25)'
                }`,
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
                fontSize: 11.5,
                color: 'var(--text-secondary)',
                lineHeight: 1.45,
              }}
            >
              {sim.capTier === 'second_apron' ? (
                <ShieldAlert size={15} color="#fb7185" style={{ flexShrink: 0, marginTop: 2 }} />
              ) : sim.capTier === 'under_cap' ? (
                <ShieldCheck size={15} color="#4ade80" style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <AlertTriangle size={15} color="#fdb927" style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <div>
                {sim.capTier === 'second_apron'
                  ? '현재 2차 에이프런 초과 예상 구간입니다. 팀 옵션 거절이나 고액 버드권 캡 홀드 포기를 통해 2차 에이프런 아래로 내려오면 MLE·바이아웃·7년 뒤 1R 픽 동결을 회피할 수 있습니다.'
                  : sim.capTier === 'under_cap'
                    ? `캡 스페이스 ${formatMillions(sim.projectedCapSpace)} 확보 예상! 7월 1일 FA 개막 즉시 외부 스타 FA에게 직접 대형 오퍼를 제시할 수 있습니다.`
                    : '캡 홀드 유지 시 오버캡 상태에서도 버드권으로 자팀 FA를 재계약할 수 있으며, 1차 에이프런 미만이면 Non-Tax MLE 활용이 가능합니다.'}
              </div>
            </div>

            {/* Action Buttons */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <button
                id="btn-apply-option-hub"
                type="button"
                className="btn btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '10px 14px', fontSize: 13 }}
                disabled={applying}
                onClick={handleApplyAll}
              >
                <CheckCircle2 size={15} />
                {applying
                  ? '반영 중...'
                  : sim.isLiveFreeAgency
                    ? '선택한 QO · 버드권 포기 즉시 반영'
                    : '6/29 옵션 · QO 시뮬레이션 결과 최종 반영'}
              </button>

              {(offseason?.stage === 'udfa_tw' || offseason?.stage === 'ready_next_season') && !freeAgency && (
                <button
                  id="btn-hub-open-july-fa"
                  type="button"
                  className="btn btn-sky"
                  style={{ width: '100%', justifyContent: 'center', padding: '9px 14px', fontSize: 12.5 }}
                  onClick={enterFreeAgencyPhase}
                >
                  <Sparkles size={14} />
                  {timeline.offseasonYear} 7월 1일 FA 모라토리엄 개막 →
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
