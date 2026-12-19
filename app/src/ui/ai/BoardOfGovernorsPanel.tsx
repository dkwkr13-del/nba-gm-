import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Dices,
  Gavel,
  Landmark,
  Megaphone,
  Plus,
  RefreshCw,
  Rocket,
  Scale,
  ScrollText,
  Siren,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  createInitialBogState,
  getOfficeEventCatalog,
  getOfficeEventSettings,
  type BogProposal,
  type BogProposalId,
  type LeagueOfficeEventVote,
  type OfficeEventActionType,
  type OfficeEventVoteId,
} from '../../state/facades/aiFacade';
import {
  getDaysUntilDate,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import { formatMillions } from '../../utils/format';

interface BoardOfGovernorsPanelProps {
  initialMode?: 'proposals' | 'office_events';
}

function stanceStyle(stance: 'yes' | 'no' | 'undecided'): {
  label: string;
  color: string;
  bg: string;
  border: string;
} {
  if (stance === 'yes') {
    return {
      label: '찬성',
      color: '#4ade80',
      bg: 'rgba(16,185,129,0.14)',
      border: 'rgba(16,185,129,0.45)',
    };
  }
  if (stance === 'no') {
    return {
      label: '반대',
      color: '#fb7185',
      bg: 'rgba(232,23,75,0.14)',
      border: 'rgba(232,23,75,0.45)',
    };
  }
  return {
    label: '경합',
    color: '#fdb927',
    bg: 'rgba(253,185,39,0.16)',
    border: 'rgba(253,185,39,0.55)',
  };
}

function actionBadgeCls(actionType: OfficeEventActionType): string {
  if (actionType === 'add') return 'badge-green';
  if (actionType === 'repeal') return 'badge-red';
  return 'badge-amber';
}

export function BoardOfGovernorsPanel({ initialMode = 'proposals' }: BoardOfGovernorsPanelProps) {
  const {
    season,
    seasonStartYear,
    currentDate,
    teams,
    userTeamId,
    cba,
    business,
    boardOfGovernors,
    voteBogProposal,
    lobbyBogTeamOwner,
    finalizeBogProposal,
    conveneNewBogSummit,
    voteOfficeEvent,
    lobbyOfficeEventOwner,
    finalizeOfficeEvent,
    addOfficeEventVote,
    deleteOfficeEventVote,
    updateOfficeEventSettings,
    setExpansionModalOpen,
  } = useGameStore();

  const activeBog = useMemo(
    () =>
      boardOfGovernors ??
      createInitialBogState({
        teams,
        userTeamId,
        season,
        seasonStartYear,
        cba,
        currentDate,
      }),
    [boardOfGovernors, teams, userTeamId, season, seasonStartYear, cba, currentDate]
  );

  const [mode, setMode] = useState<'proposals' | 'office_events'>(initialMode);
  const [selectedId, setSelectedId] = useState<BogProposalId | null>(null);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);

  const [selectedOfficeId, setSelectedOfficeId] = useState<OfficeEventVoteId | null>(null);
  const [selectedOfficeOwnerId, setSelectedOfficeOwnerId] = useState<string | null>(null);
  const [addChoiceId, setAddChoiceId] = useState<OfficeEventVoteId>('office_toggle_play_in');

  const officeEvents = useMemo(() => activeBog.officeEvents ?? [], [activeBog.officeEvents]);
  const officeSettings = useMemo(() => getOfficeEventSettings(activeBog), [activeBog]);
  const officeCatalog = useMemo(
    () => getOfficeEventCatalog(activeBog.activeRules, teams.length),
    [activeBog.activeRules, teams.length]
  );

  const effectiveAddChoiceId: OfficeEventVoteId = useMemo(() => {
    if (officeCatalog.some((c) => c.id === addChoiceId)) return addChoiceId;
    return officeCatalog[0]?.id ?? 'office_global_games_tour';
  }, [officeCatalog, addChoiceId]);

  const activeProposal: BogProposal | null = useMemo(() => {
    if (selectedId) {
      const found = activeBog.proposals.find((p) => p.id === selectedId);
      if (found) return found;
    }
    return activeBog.proposals[0] ?? null;
  }, [activeBog.proposals, selectedId]);

  const selectedOwner = useMemo(() => {
    if (!activeProposal) return null;
    if (selectedOwnerId) {
      const found = activeProposal.teamVotes.find((v) => v.teamId === selectedOwnerId && !v.isUserTeam);
      if (found) return found;
    }
    return (
      activeProposal.teamVotes.find((v) => !v.isUserTeam && v.stance === 'undecided') ??
      activeProposal.teamVotes.find((v) => !v.isUserTeam && v.stance === 'no') ??
      activeProposal.teamVotes.find((v) => !v.isUserTeam) ??
      null
    );
  }, [activeProposal, selectedOwnerId]);

  const activeOfficeEvent: LeagueOfficeEventVote | null = useMemo(() => {
    if (selectedOfficeId) {
      const found = officeEvents.find((e) => e.id === selectedOfficeId);
      if (found) return found;
    }
    return officeEvents.find((e) => e.status === 'open') ?? officeEvents[0] ?? null;
  }, [officeEvents, selectedOfficeId]);

  const selectedOfficeOwner = useMemo(() => {
    if (!activeOfficeEvent) return null;
    if (selectedOfficeOwnerId) {
      const found = activeOfficeEvent.teamVotes.find(
        (v) => v.teamId === selectedOfficeOwnerId && !v.isUserTeam
      );
      if (found) return found;
    }
    return (
      activeOfficeEvent.teamVotes.find((v) => !v.isUserTeam && v.stance === 'undecided') ??
      activeOfficeEvent.teamVotes.find((v) => !v.isUserTeam && v.stance === 'no') ??
      activeOfficeEvent.teamVotes.find((v) => !v.isUserTeam) ??
      null
    );
  }, [activeOfficeEvent, selectedOfficeOwnerId]);

  const rules = activeBog.activeRules;
  const openCount = activeBog.proposals.filter((p) => p.status === 'open').length;
  const openOfficeCount = officeEvents.filter((e) => e.status === 'open').length;

  return (
    <div id="board-of-governors-studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Studio Header Strip */}
      <div
        className="panel"
        style={{
          borderColor:
            mode === 'office_events'
              ? 'rgba(56, 189, 248, 0.48)'
              : 'rgba(253, 185, 39, 0.42)',
          background:
            mode === 'office_events'
              ? 'linear-gradient(135deg, rgba(17,24,39,0.97), rgba(56,189,248,0.12) 52%, rgba(253,185,39,0.09))'
              : 'linear-gradient(135deg, rgba(17,24,39,0.96), rgba(253,185,39,0.09) 55%, rgba(56,189,248,0.08))',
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Landmark size={18} color="#fdb927" />
              <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
                NBA 구단주 이사회 & 사무국 긴급 이벤트 투표 센터
              </span>
              <span className="badge badge-amber">Phase 39-A/B · {activeBog.sessionTitle}</span>
              {business && (
                <span id="bog-cash-reserve-pill" className="badge badge-green font-mono">
                  구단 현금 {formatMillions(business.cashReserve)}
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              정기 규정 개정(23/30 슈퍼메조리티)과 사무국 랜덤 돌발 이벤트 · 규정 추가/삭제(16/30 과반수 · 23/30)를 실시간으로 표결·로비합니다.
            </div>

            {/* Mode Switcher Pills */}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
              <button
                id="btn-bog-mode-proposals"
                className={`btn btn-sm ${mode === 'proposals' ? 'btn-primary' : ''}`}
                style={
                  mode === 'proposals'
                    ? {
                        background: 'linear-gradient(90deg, #d97706, #fdb927)',
                        borderColor: '#fde68a',
                        color: '#0a0e1a',
                        fontWeight: 800,
                      }
                    : undefined
                }
                onClick={() => setMode('proposals')}
              >
                <Gavel size={13} /> 📜 정기 규정 개정 ({openCount}건 미결)
              </button>
              <button
                id="btn-bog-mode-office-events"
                className={`btn btn-sm ${mode === 'office_events' ? 'btn-primary' : ''}`}
                style={
                  mode === 'office_events'
                    ? {
                        background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                        borderColor: '#7dd3fc',
                        color: '#0a0e1a',
                        fontWeight: 800,
                      }
                    : { borderColor: 'rgba(56,189,248,0.45)', color: '#7dd3fc' }
                }
                onClick={() => setMode('office_events')}
              >
                <Siren size={13} /> 🚨 사무국 긴급 이벤트 · 규정 추가/삭제 ({openOfficeCount}건 LIVE)
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span id="bog-lobby-credits-badge" className="badge badge-green font-mono" style={{ fontWeight: 800 }}>
              <Megaphone size={11} style={{ marginRight: 4 }} />
              GM 로비 영향력: {activeBog.lobbyCreditsRemaining} / {activeBog.maxLobbyCredits}
            </span>
            {rules.expansionApproved && (
              <button
                id="btn-bog-open-expansion-center"
                className="btn btn-sm btn-primary"
                style={{
                  background: 'linear-gradient(90deg, #059669, #10b981)',
                  borderColor: '#6ee7b7',
                  fontWeight: 800,
                }}
                onClick={() => setExpansionModalOpen(true)}
              >
                <Rocket size={12} /> 32팀 익스팬션 센터 열기
              </button>
            )}
            {mode === 'proposals' && openCount === 0 && (
              <button
                id="btn-convene-new-bog"
                className="btn btn-sm btn-primary"
                onClick={() => conveneNewBogSummit()}
              >
                <RefreshCw size={12} /> 차기 특별 총회 안건 상정
              </button>
            )}
          </div>
        </div>

        {/* Active Enacted League Rules Strip */}
        <div
          id="bog-active-rules-strip"
          style={{
            padding: '9px 16px',
            borderTop: '1px solid rgba(148,163,184,0.16)',
            background: 'rgba(10,14,26,0.7)',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            flexWrap: 'wrap',
            fontSize: 11.5,
          }}
        >
          <span style={{ color: '#94a3b8', fontWeight: 700 }}>
            <Scale size={12} style={{ display: 'inline', marginRight: 4 }} />
            현행 발효 리그 규정:
          </span>
          <span className={`badge ${rules.playInEnabled === false ? 'badge-red' : 'badge-muted'}`}>
            플레이-인: {rules.playInEnabled === false ? '폐지 (1~8위 직행)' : '운영 중 (7~10위)'}
          </span>
          <span className={`badge ${rules.lotteryWeightsMode !== 'standard_2026' ? 'badge-green' : 'badge-muted'}`}>
            로터리:{' '}
            {rules.lotteryWeightsMode === 'anti_tanking_flat'
              ? '탱킹 억제 (하위 3팀 10%)'
              : rules.lotteryWeightsMode === 'playin_boost'
                ? '플레이인 역전 2배'
                : '표준 (하위 3팀 14%)'}
          </span>
          <span className={`badge ${rules.secondApronAllowTwoPlayerAgg ? 'badge-green' : 'badge-muted'}`}>
            2nd Apron 합산: {rules.secondApronAllowTwoPlayerAgg ? '최대 2인 허용 (완화)' : '전면 금지 (표준)'}
          </span>
          <span className={`badge ${rules.awardMinGamesFullSeason !== 65 ? 'badge-green' : 'badge-muted'}`}>
            어워드 출전 기준:{' '}
            {rules.awardMinGamesFullSeason === 0 ? '폐지 (0경기)' : `${rules.awardMinGamesFullSeason}경기`}
          </span>
          <span className={`badge ${rules.allStarFormat === 'usa_vs_world' ? 'badge-sky' : 'badge-muted'}`}>
            올스타: {rules.allStarFormat === 'usa_vs_world' ? 'USA vs WORLD' : '동부 vs 서부'}
          </span>
          <span className={`badge ${rules.capGrowthOverridePct ? 'badge-green' : 'badge-muted'}`}>
            캡 성장률: {rules.capGrowthOverridePct ? `${rules.capGrowthOverridePct}%` : '표준'}
          </span>
          <span className={`badge ${rules.tradeCashLimitBonus > 0 ? 'badge-green' : 'badge-muted'}`}>
            현금 한도: {formatMillions(cba.tradeCashLimit ?? 8_495_000)}
          </span>
          {rules.nbaCupBonusPoolEnabled && (
            <span className="badge badge-amber">NBA 컵 상금 2배 발효</span>
          )}
          {rules.strictLoadManagementPolicy && (
            <span className="badge badge-red">로드 매니지먼트 강경 제재</span>
          )}
        </div>
      </div>

      {/* ========================================================================
          MODE 1: PHASE 39-A REGULAR BOARD OF GOVERNORS RULE AMENDMENTS
         ======================================================================== */}
      {mode === 'proposals' && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 0.96fr) minmax(0, 1.14fr)',
            gap: 16,
            alignItems: 'start',
          }}
        >
          {/* LEFT COLUMN: 3 Official Proposals on the Docket */}
          <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Gavel size={15} color="#fdb927" />
                <h2 className="panel-title">공식 상정 규정 안건 ({activeBog.proposals.length}건)</h2>
              </div>
              <span className="badge badge-amber font-mono">미결 {openCount}건</span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              {activeBog.proposals.map((prop, idx) => {
                const isSelected = activeProposal?.id === prop.id;
                const yesPct = Math.min(100, Math.round((prop.yesCount / Math.max(1, prop.totalTeams)) * 100));
                const threshPct = Math.min(100, Math.round((prop.threshold / Math.max(1, prop.totalTeams)) * 100));
                const nearPass = prop.yesCount >= prop.threshold - 2;

                return (
                  <div
                    key={prop.id}
                    id={`bog-proposal-card-${prop.id}`}
                    onClick={() => {
                      setSelectedId(prop.id);
                      setSelectedOwnerId(null);
                    }}
                    style={{
                      cursor: 'pointer',
                      padding: '13px 14px',
                      borderRadius: 11,
                      background: isSelected
                        ? 'linear-gradient(135deg, rgba(253,185,39,0.15), rgba(15,23,42,0.96))'
                        : 'rgba(15,23,42,0.75)',
                      border: isSelected
                        ? '1px solid rgba(253,185,39,0.68)'
                        : '1px solid rgba(148,163,184,0.18)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="badge badge-sky">안건 0{idx + 1} · {prop.categoryLabel}</span>
                        {prop.userVote && (
                          <span className={`badge ${prop.userVote === 'yes' ? 'badge-green' : 'badge-red'}`}>
                            내 표결: {prop.userVote === 'yes' ? '찬성' : '반대'}
                          </span>
                        )}
                      </div>
                      {prop.status === 'passed' ? (
                        <span className="badge badge-green" style={{ fontWeight: 800 }}>
                          <CheckCircle2 size={11} style={{ marginRight: 3 }} /> 가결 발효
                        </span>
                      ) : prop.status === 'rejected' ? (
                        <span className="badge badge-red" style={{ fontWeight: 800 }}>
                          <XCircle size={11} style={{ marginRight: 3 }} /> 부결
                        </span>
                      ) : (
                        <span className={`badge ${nearPass ? 'badge-amber' : 'badge-muted'}`}>
                          {prop.yesCount >= prop.threshold ? '가결선 확보' : nearPass ? '목표 도달 임박' : '심의 중'}
                        </span>
                      )}
                    </div>

                    <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>{prop.title}</div>
                    <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45 }}>{prop.summary}</div>

                    {/* Current vs Proposed Mini Box */}
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: 8,
                        padding: '7px 9px',
                        borderRadius: 8,
                        background: 'rgba(10,14,26,0.75)',
                        fontSize: 11,
                      }}
                    >
                      <div>
                        <div style={{ color: '#94a3b8', fontSize: 10 }}>현행 규정</div>
                        <div style={{ color: '#e2e8f0', fontWeight: 600, marginTop: 2 }}>{prop.currentRuleText}</div>
                      </div>
                      <div>
                        <div style={{ color: '#38bdf8', fontSize: 10 }}>개정안</div>
                        <div style={{ color: '#4ade80', fontWeight: 700, marginTop: 2 }}>{prop.proposedRuleText}</div>
                      </div>
                    </div>

                    {/* Vote Tally Progress Bar with 23/30 Threshold Marker */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                        <span className="font-mono" style={{ color: '#4ade80', fontWeight: 800 }}>
                          찬성 {prop.yesCount} / {prop.threshold}표 필요
                        </span>
                        <span className="font-mono" style={{ color: '#94a3b8' }}>
                          반대 {prop.noCount} · 경합 {prop.undecidedCount}
                        </span>
                      </div>
                      <div
                        style={{
                          position: 'relative',
                          height: 8,
                          borderRadius: 99,
                          background: 'rgba(148,163,184,0.2)',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${yesPct}%`,
                            height: '100%',
                            background:
                              prop.yesCount >= prop.threshold
                                ? 'linear-gradient(90deg, #10b981, #4ade80)'
                                : 'linear-gradient(90deg, #38bdf8, #fdb927)',
                            borderRadius: 99,
                          }}
                        />
                        <div
                          title={`가결 기준선 (${prop.threshold}표)`}
                          style={{
                            position: 'absolute',
                            left: `${threshPct}%`,
                            top: 0,
                            bottom: 0,
                            width: 2,
                            background: '#fff',
                            boxShadow: '0 0 6px #fff',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT COLUMN: 30-Team Real-Time Owner Vote Board + Lobbying + Official Finalize */}
          {activeProposal && (
            <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
              <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Sparkles size={15} color="#38bdf8" />
                  <h2 className="panel-title">
                    {activeProposal.totalTeams}구단 실시간 찬반 투표 현황판
                  </h2>
                </div>
                <div style={{ display: 'flex', gap: 6, fontSize: 11.5 }} className="font-mono">
                  <span className="badge badge-green">찬성 {activeProposal.yesCount}</span>
                  <span className="badge badge-red">반대 {activeProposal.noCount}</span>
                  <span className="badge badge-amber">경합 {activeProposal.undecidedCount}</span>
                </div>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(16,185,129,0.09)',
                      border: '1px solid rgba(16,185,129,0.28)',
                      color: '#cbd5e1',
                    }}
                  >
                    <strong style={{ color: '#4ade80' }}>찬성 측 논리:</strong> {activeProposal.proSummary}
                  </div>
                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(232,23,75,0.09)',
                      border: '1px solid rgba(232,23,75,0.28)',
                      color: '#cbd5e1',
                    }}
                  >
                    <strong style={{ color: '#fb7185' }}>반대 측 논리:</strong> {activeProposal.conSummary}
                  </div>
                </div>

                {/* 30-Team Compact Grid */}
                <div
                  id="bog-30team-vote-grid"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}
                >
                  {activeProposal.teamVotes.map((tv) => {
                    const st = stanceStyle(tv.stance);
                    const isFocused = selectedOwner?.teamId === tv.teamId;
                    return (
                      <button
                        key={tv.teamId}
                        id={`bog-owner-tile-${tv.teamId}`}
                        onClick={() => {
                          if (!tv.isUserTeam) setSelectedOwnerId(tv.teamId);
                        }}
                        title={`${tv.teamName} (${tv.ownerArchetypeLabel}) — ${tv.reason}`}
                        style={{
                          cursor: tv.isUserTeam ? 'default' : 'pointer',
                          padding: '7px 6px',
                          borderRadius: 8,
                          background: tv.isUserTeam ? 'rgba(56,189,248,0.18)' : st.bg,
                          border: isFocused
                            ? '2px solid #fdb927'
                            : tv.isUserTeam
                              ? '1px solid #38bdf8'
                              : `1px solid ${st.border}`,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 3,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <span style={{ width: 7, height: 7, borderRadius: '50%', background: tv.teamColor }} />
                          <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff' }}>{tv.teamAbbr}</span>
                        </div>
                        <span style={{ fontSize: 10, fontWeight: 800, color: st.color }}>
                          {tv.isUserTeam ? `내팀·${st.label}` : tv.lobbiedByUser ? `로비·${st.label}` : st.label}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Selected Owner Lobbying Inspector */}
                {selectedOwner && activeProposal.status === 'open' && (
                  <div
                    id="bog-lobby-inspector"
                    style={{
                      padding: '11px 12px',
                      borderRadius: 10,
                      background: 'rgba(10,14,26,0.88)',
                      border: '1px solid rgba(253,185,39,0.42)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 10,
                    }}
                  >
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-amber">로비 대상 구단주</span>
                        <strong style={{ color: '#fff', fontSize: 13 }}>
                          {selectedOwner.teamName} ({selectedOwner.teamAbbr})
                        </strong>
                        <span className="badge badge-muted">{selectedOwner.ownerArchetypeLabel}</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 4 }}>
                        현재 입장:{' '}
                        <strong style={{ color: stanceStyle(selectedOwner.stance).color }}>
                          {stanceStyle(selectedOwner.stance).label}
                        </strong>{' '}
                        · {selectedOwner.reason}
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        id="btn-bog-lobby-yes"
                        className="btn btn-sm"
                        style={{ borderColor: 'rgba(16,185,129,0.55)', color: '#4ade80' }}
                        disabled={activeBog.lobbyCreditsRemaining <= 0 || selectedOwner.stance === 'yes'}
                        onClick={() => lobbyBogTeamOwner(activeProposal.id, selectedOwner.teamId, 'yes')}
                      >
                        <Megaphone size={12} /> 찬성 설득 (-1 로비)
                      </button>
                      <button
                        id="btn-bog-lobby-no"
                        className="btn btn-sm"
                        style={{ borderColor: 'rgba(232,23,75,0.55)', color: '#fb7185' }}
                        disabled={activeBog.lobbyCreditsRemaining <= 0 || selectedOwner.stance === 'no'}
                        onClick={() => lobbyBogTeamOwner(activeProposal.id, selectedOwner.teamId, 'no')}
                      >
                        <Megaphone size={12} /> 반대 설득 (-1 로비)
                      </button>
                    </div>
                  </div>
                )}

                {/* User Franchise Vote Buttons & Finalize Trigger */}
                {activeProposal.status === 'open' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <button
                        id="btn-bog-vote-yes"
                        className={`btn ${activeProposal.userVote === 'yes' ? 'btn-primary' : ''}`}
                        style={{
                          justifyContent: 'center',
                          fontWeight: 800,
                          background:
                            activeProposal.userVote === 'yes'
                              ? 'linear-gradient(90deg, #059669, #10b981)'
                              : 'rgba(16,185,129,0.14)',
                          borderColor: 'rgba(16,185,129,0.65)',
                          color: '#fff',
                        }}
                        onClick={() => voteBogProposal(activeProposal.id, 'yes')}
                      >
                        <ThumbsUp size={14} /> 내 구단 찬성 투표 (YES)
                      </button>
                      <button
                        id="btn-bog-vote-no"
                        className={`btn ${activeProposal.userVote === 'no' ? 'btn-primary' : ''}`}
                        style={{
                          justifyContent: 'center',
                          fontWeight: 800,
                          background:
                            activeProposal.userVote === 'no'
                              ? 'linear-gradient(90deg, #be123c, #e8174b)'
                              : 'rgba(232,23,75,0.14)',
                          borderColor: 'rgba(232,23,75,0.65)',
                          color: '#fff',
                        }}
                        onClick={() => voteBogProposal(activeProposal.id, 'no')}
                      >
                        <ThumbsDown size={14} /> 내 구단 반대 투표 (NO)
                      </button>
                    </div>

                    <button
                      id="btn-bog-finalize"
                      className="btn btn-primary"
                      style={{
                        justifyContent: 'center',
                        fontWeight: 800,
                        background: 'linear-gradient(90deg, #d97706, #fdb927)',
                        borderColor: '#fde68a',
                        color: '#0a0e1a',
                      }}
                      onClick={() => finalizeBogProposal(activeProposal.id)}
                    >
                      <Gavel size={15} /> 공식 구단주 이사회 표결 확정 ({activeProposal.yesCount}/{activeProposal.threshold}표 기준)
                    </button>
                  </div>
                ) : (
                  <div
                    id="bog-finalized-verdict"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 10,
                      background:
                        activeProposal.status === 'passed'
                          ? 'rgba(16,185,129,0.15)'
                          : 'rgba(232,23,75,0.14)',
                      border:
                        activeProposal.status === 'passed'
                          ? '1px solid rgba(16,185,129,0.55)'
                          : '1px solid rgba(232,23,75,0.5)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                      {activeProposal.status === 'passed'
                        ? `✅ 최종 가결 (${activeProposal.yesCount}-${activeProposal.noCount}) · 리그 공식 규정 즉시 발효 완료!`
                        : `❌ 최종 부결 (${activeProposal.yesCount}-${activeProposal.noCount}) · 가결 기준 ${activeProposal.threshold}표 미달`}
                    </div>
                    <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                      확정일: {activeProposal.finalizedDate}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ========================================================================
          MODE 2: PHASE 39-B LEAGUE OFFICE RANDOM EVENTS & BIDIRECTIONAL RULE ADD/REPEAL
         ======================================================================== */}
      {mode === 'office_events' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Randomness Control & Manual Proposal Add/Delete Toolbar */}
          <div
            id="bog-office-random-toolbar"
            className="panel"
            style={{
              borderColor: 'rgba(56,189,248,0.36)',
              background: 'rgba(15,23,42,0.88)',
            }}
          >
            <div
              className="panel-body"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                padding: '11px 14px',
              }}
            >
              {/* Left: Randomness Engine Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <button
                  id="btn-bog-toggle-random-events"
                  className="btn btn-sm"
                  style={{
                    fontWeight: 800,
                    background: officeSettings.randomEventsEnabled
                      ? 'rgba(16,185,129,0.18)'
                      : 'rgba(148,163,184,0.14)',
                    borderColor: officeSettings.randomEventsEnabled
                      ? 'rgba(16,185,129,0.58)'
                      : 'rgba(148,163,184,0.38)',
                    color: officeSettings.randomEventsEnabled ? '#4ade80' : '#94a3b8',
                  }}
                  onClick={() =>
                    updateOfficeEventSettings({
                      randomEventsEnabled: !officeSettings.randomEventsEnabled,
                    })
                  }
                >
                  <Dices size={13} />
                  랜덤 이벤트 자동발동: {officeSettings.randomEventsEnabled ? 'ON' : 'OFF'}
                </button>

                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 700 }}>빈도:</span>
                  {(['low', 'normal', 'chaos'] as const).map((freq) => {
                    const active = officeSettings.randomFrequency === freq;
                    const label = freq === 'chaos' ? '카오스' : freq === 'low' ? '낮음' : '표준';
                    return (
                      <button
                        key={freq}
                        id={`btn-bog-freq-${freq}`}
                        className="btn btn-sm"
                        style={{
                          padding: '3px 9px',
                          fontSize: 11,
                          fontWeight: active ? 800 : 600,
                          background: active ? 'rgba(56,189,248,0.22)' : 'rgba(15,23,42,0.7)',
                          borderColor: active ? '#38bdf8' : 'rgba(148,163,184,0.25)',
                          color: active ? '#7dd3fc' : '#94a3b8',
                        }}
                        disabled={!officeSettings.randomEventsEnabled}
                        onClick={() => updateOfficeEventSettings({ randomFrequency: freq })}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <button
                  id="btn-bog-toggle-vote-volatility"
                  className="btn btn-sm"
                  style={{
                    fontWeight: 700,
                    background: officeSettings.voteVolatilityEnabled
                      ? 'rgba(253,185,39,0.16)'
                      : 'rgba(148,163,184,0.14)',
                    borderColor: officeSettings.voteVolatilityEnabled
                      ? 'rgba(253,185,39,0.52)'
                      : 'rgba(148,163,184,0.34)',
                    color: officeSettings.voteVolatilityEnabled ? '#fdb927' : '#94a3b8',
                  }}
                  onClick={() =>
                    updateOfficeEventSettings({
                      voteVolatilityEnabled: !officeSettings.voteVolatilityEnabled,
                    })
                  }
                >
                  <Zap size={12} />
                  표결 변심 스윙: {officeSettings.voteVolatilityEnabled ? 'ON (랜덤)' : 'OFF (고정)'}
                </button>
              </div>

              {/* Right: Add Random / Add Specific Proposal Controls */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                <button
                  id="btn-bog-add-random-event"
                  className="btn btn-sm"
                  style={{
                    background: 'linear-gradient(90deg, rgba(253,185,39,0.22), rgba(56,189,248,0.2))',
                    borderColor: 'rgba(253,185,39,0.6)',
                    color: '#fef08a',
                    fontWeight: 800,
                  }}
                  onClick={() => {
                    addOfficeEventVote();
                    setSelectedOfficeId(null);
                    setSelectedOfficeOwnerId(null);
                  }}
                >
                  <Dices size={13} /> 🎲 랜덤 안건 추첨
                </button>

                <select
                  id="select-bog-add-office-event"
                  value={effectiveAddChoiceId}
                  onChange={(e) => setAddChoiceId(e.target.value as OfficeEventVoteId)}
                  style={{
                    background: '#0a0e1a',
                    color: '#f8fafc',
                    border: '1px solid rgba(148,163,184,0.38)',
                    borderRadius: 7,
                    padding: '5px 10px',
                    fontSize: 12,
                    maxWidth: 270,
                  }}
                >
                  {officeCatalog.map((item) => (
                    <option key={item.id} value={item.id} style={{ background: '#0a0e1a', color: '#f8fafc' }}>
                      [{item.actionType === 'repeal' ? '삭제' : item.actionType === 'add' ? '추가' : '이벤트'}]{' '}
                      {item.title}
                    </option>
                  ))}
                </select>

                <button
                  id="btn-bog-add-selected-event"
                  className="btn btn-sm btn-primary"
                  style={{ fontWeight: 800 }}
                  onClick={() => {
                    addOfficeEventVote(effectiveAddChoiceId);
                    setSelectedOfficeId(effectiveAddChoiceId);
                    setSelectedOfficeOwnerId(null);
                  }}
                >
                  <Plus size={13} /> 안건 추가
                </button>
              </div>
            </div>
          </div>

          {/* 2-Column League Office Event Voting Studio */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 0.96fr) minmax(0, 1.14fr)',
              gap: 16,
              alignItems: 'start',
            }}
          >
            {/* LEFT COLUMN: Active & Recent Office Events */}
            <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
              <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Siren size={15} color="#38bdf8" />
                  <h2 className="panel-title">사무국 상정 안건 ({officeEvents.length}건)</h2>
                </div>
                <span className="badge badge-sky font-mono">진행 중 {openOfficeCount}건</span>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                {officeEvents.length === 0 ? (
                  <div
                    style={{
                      padding: '24px 16px',
                      borderRadius: 10,
                      background: 'rgba(10,14,26,0.72)',
                      border: '1px dashed rgba(148,163,184,0.28)',
                      textAlign: 'center',
                      color: '#94a3b8',
                      fontSize: 12.5,
                    }}
                  >
                    상정된 사무국 이벤트·규정 안건이 없습니다. 상단의{' '}
                    <strong style={{ color: '#fef08a' }}>🎲 랜덤 안건 추첨</strong> 또는{' '}
                    <strong style={{ color: '#38bdf8' }}>+ 안건 추가</strong>로 새 투표를 상정해 보세요!
                  </div>
                ) : (
                  officeEvents.map((ev) => {
                    const isSelected = activeOfficeEvent?.instanceId === ev.instanceId;
                    const yesPct = Math.min(100, Math.round((ev.yesCount / Math.max(1, ev.totalTeams)) * 100));
                    const threshPct = Math.min(
                      100,
                      Math.round((ev.threshold / Math.max(1, ev.totalTeams)) * 100)
                    );
                    const daysLeft = Math.max(0, getDaysUntilDate(currentDate, ev.deadlineDate));

                    return (
                      <div
                        key={ev.instanceId}
                        id={`bog-office-card-${ev.id}`}
                        onClick={() => {
                          setSelectedOfficeId(ev.id);
                          setSelectedOfficeOwnerId(null);
                        }}
                        style={{
                          cursor: 'pointer',
                          padding: '13px 14px',
                          borderRadius: 11,
                          background: isSelected
                            ? 'linear-gradient(135deg, rgba(56,189,248,0.16), rgba(15,23,42,0.97))'
                            : 'rgba(15,23,42,0.76)',
                          border: isSelected
                            ? '1px solid rgba(56,189,248,0.72)'
                            : '1px solid rgba(148,163,184,0.18)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 6,
                            flexWrap: 'wrap',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                            <span className={`badge ${actionBadgeCls(ev.actionType)}`} style={{ fontWeight: 800 }}>
                              {ev.actionBadgeLabel}
                            </span>
                            <span
                              className={`badge font-mono ${
                                ev.majorityType === 'simple' ? 'badge-sky' : 'badge-amber'
                              }`}
                            >
                              {ev.majorityType === 'simple'
                                ? `과반수 ${ev.threshold}/${ev.totalTeams}`
                                : `슈퍼메조 ${ev.threshold}/${ev.totalTeams}`}
                            </span>
                            {ev.isRandomTriggered && (
                              <span className="badge badge-muted">🎲 랜덤 발의</span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {ev.status === 'passed' ? (
                              <span className="badge badge-green" style={{ fontWeight: 800 }}>
                                <CheckCircle2 size={11} style={{ marginRight: 3 }} /> 가결 발효
                              </span>
                            ) : ev.status === 'rejected' ? (
                              <span className="badge badge-red" style={{ fontWeight: 800 }}>
                                <XCircle size={11} style={{ marginRight: 3 }} /> 부결
                              </span>
                            ) : (
                              <>
                                <span className="badge badge-amber font-mono">D-{daysLeft}</span>
                                <button
                                  id={`btn-bog-delete-event-${ev.id}`}
                                  title="이 미결 안건을 투표 목록에서 삭제(철회)"
                                  className="btn btn-sm"
                                  style={{
                                    padding: '2px 7px',
                                    fontSize: 10.5,
                                    borderColor: 'rgba(232,23,75,0.45)',
                                    color: '#fb7185',
                                    background: 'rgba(232,23,75,0.1)',
                                  }}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    deleteOfficeEventVote(ev.id);
                                    if (selectedOfficeId === ev.id) setSelectedOfficeId(null);
                                  }}
                                >
                                  <Trash2 size={11} /> 삭제
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc' }}>{ev.title}</div>
                        <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.45 }}>{ev.summary}</div>

                        {/* Pass vs Reject Preview */}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: 8,
                            padding: '7px 9px',
                            borderRadius: 8,
                            background: 'rgba(10,14,26,0.75)',
                            fontSize: 11,
                          }}
                        >
                          <div>
                            <div style={{ color: '#4ade80', fontSize: 10, fontWeight: 700 }}>✅ 가결 시 효과</div>
                            <div style={{ color: '#e2e8f0', fontWeight: 600, marginTop: 2 }}>{ev.passEffectText}</div>
                          </div>
                          <div>
                            <div style={{ color: '#fb7185', fontSize: 10, fontWeight: 700 }}>❌ 부결 시 효과</div>
                            <div style={{ color: '#cbd5e1', fontWeight: 600, marginTop: 2 }}>{ev.rejectEffectText}</div>
                          </div>
                        </div>

                        {/* Tally Bar */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                            <span className="font-mono" style={{ color: '#4ade80', fontWeight: 800 }}>
                              찬성 {ev.yesCount} / {ev.threshold}표 필요
                            </span>
                            <span className="font-mono" style={{ color: '#94a3b8' }}>
                              반대 {ev.noCount} · 경합 {ev.undecidedCount} · 마감 {ev.deadlineDate}
                            </span>
                          </div>
                          <div
                            style={{
                              position: 'relative',
                              height: 8,
                              borderRadius: 99,
                              background: 'rgba(148,163,184,0.2)',
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${yesPct}%`,
                                height: '100%',
                                background:
                                  ev.yesCount >= ev.threshold
                                    ? 'linear-gradient(90deg, #10b981, #4ade80)'
                                    : 'linear-gradient(90deg, #38bdf8, #fdb927)',
                                borderRadius: 99,
                              }}
                            />
                            <div
                              title={`가결 기준선 (${ev.threshold}표)`}
                              style={{
                                position: 'absolute',
                                left: `${threshPct}%`,
                                top: 0,
                                bottom: 0,
                                width: 2,
                                background: '#fff',
                                boxShadow: '0 0 6px #fff',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* RIGHT COLUMN: Commissioner Decree + 30-Team Vote Grid + Lobbying + Finalize */}
            {activeOfficeEvent && (
              <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
                <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <Sparkles size={15} color="#fdb927" />
                    <h2 className="panel-title">
                      {activeOfficeEvent.totalTeams}구단 사무국 표결 현황판
                    </h2>
                  </div>
                  <div style={{ display: 'flex', gap: 6, fontSize: 11.5 }} className="font-mono">
                    <span className="badge badge-green">찬성 {activeOfficeEvent.yesCount}</span>
                    <span className="badge badge-red">반대 {activeOfficeEvent.noCount}</span>
                    <span className="badge badge-amber">경합 {activeOfficeEvent.undecidedCount}</span>
                  </div>
                </div>

                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                  {/* Commissioner Decree Card */}
                  <div
                    id="bog-office-commissioner-note"
                    style={{
                      padding: '10px 12px',
                      borderRadius: 9,
                      background: 'rgba(253,185,39,0.09)',
                      borderLeft: '3px solid #fdb927',
                      borderTop: '1px solid rgba(253,185,39,0.28)',
                      borderRight: '1px solid rgba(253,185,39,0.2)',
                      borderBottom: '1px solid rgba(253,185,39,0.2)',
                      fontSize: 12,
                      color: '#f1f5f9',
                      lineHeight: 1.5,
                    }}
                  >
                    {activeOfficeEvent.commissionerNote}
                  </div>

                  {/* 30-Team Compact Grid */}
                  <div
                    id="bog-office-30team-vote-grid"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 6 }}
                  >
                    {activeOfficeEvent.teamVotes.map((tv) => {
                      const st = stanceStyle(tv.stance);
                      const isFocused = selectedOfficeOwner?.teamId === tv.teamId;
                      return (
                        <button
                          key={tv.teamId}
                          id={`bog-office-owner-tile-${tv.teamId}`}
                          onClick={() => {
                            if (!tv.isUserTeam) setSelectedOfficeOwnerId(tv.teamId);
                          }}
                          title={`${tv.teamName} (${tv.ownerArchetypeLabel}) — ${tv.reason}`}
                          style={{
                            cursor: tv.isUserTeam ? 'default' : 'pointer',
                            padding: '7px 6px',
                            borderRadius: 8,
                            background: tv.isUserTeam ? 'rgba(56,189,248,0.18)' : st.bg,
                            border: isFocused
                              ? '2px solid #fdb927'
                              : tv.isUserTeam
                                ? '1px solid #38bdf8'
                                : `1px solid ${st.border}`,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 3,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            <span style={{ width: 7, height: 7, borderRadius: '50%', background: tv.teamColor }} />
                            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff' }}>{tv.teamAbbr}</span>
                          </div>
                          <span style={{ fontSize: 10, fontWeight: 800, color: st.color }}>
                            {tv.isUserTeam ? `내팀·${st.label}` : tv.lobbiedByUser ? `로비·${st.label}` : st.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Office Event Lobby Inspector */}
                  {selectedOfficeOwner && activeOfficeEvent.status === 'open' && (
                    <div
                      id="bog-office-lobby-inspector"
                      style={{
                        padding: '11px 12px',
                        borderRadius: 10,
                        background: 'rgba(10,14,26,0.88)',
                        border: '1px solid rgba(56,189,248,0.42)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 220 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span className="badge badge-sky">로비 대상 구단주</span>
                          <strong style={{ color: '#fff', fontSize: 13 }}>
                            {selectedOfficeOwner.teamName} ({selectedOfficeOwner.teamAbbr})
                          </strong>
                          <span className="badge badge-muted">{selectedOfficeOwner.ownerArchetypeLabel}</span>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 4 }}>
                          현재 입장:{' '}
                          <strong style={{ color: stanceStyle(selectedOfficeOwner.stance).color }}>
                            {stanceStyle(selectedOfficeOwner.stance).label}
                          </strong>{' '}
                          · {selectedOfficeOwner.reason}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 6 }}>
                        <button
                          id="btn-bog-office-lobby-yes"
                          className="btn btn-sm"
                          style={{ borderColor: 'rgba(16,185,129,0.55)', color: '#4ade80' }}
                          disabled={
                            activeBog.lobbyCreditsRemaining <= 0 || selectedOfficeOwner.stance === 'yes'
                          }
                          onClick={() =>
                            lobbyOfficeEventOwner(activeOfficeEvent.id, selectedOfficeOwner.teamId, 'yes')
                          }
                        >
                          <Megaphone size={12} /> 찬성 설득 (-1 로비)
                        </button>
                        <button
                          id="btn-bog-office-lobby-no"
                          className="btn btn-sm"
                          style={{ borderColor: 'rgba(232,23,75,0.55)', color: '#fb7185' }}
                          disabled={
                            activeBog.lobbyCreditsRemaining <= 0 || selectedOfficeOwner.stance === 'no'
                          }
                          onClick={() =>
                            lobbyOfficeEventOwner(activeOfficeEvent.id, selectedOfficeOwner.teamId, 'no')
                          }
                        >
                          <Megaphone size={12} /> 반대 설득 (-1 로비)
                        </button>
                      </div>
                    </div>
                  )}

                  {/* User Vote & Official Finalize */}
                  {activeOfficeEvent.status === 'open' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        <button
                          id="btn-bog-office-vote-yes"
                          className={`btn ${activeOfficeEvent.userVote === 'yes' ? 'btn-primary' : ''}`}
                          style={{
                            justifyContent: 'center',
                            fontWeight: 800,
                            background:
                              activeOfficeEvent.userVote === 'yes'
                                ? 'linear-gradient(90deg, #059669, #10b981)'
                                : 'rgba(16,185,129,0.14)',
                            borderColor: 'rgba(16,185,129,0.65)',
                            color: '#fff',
                          }}
                          onClick={() => voteOfficeEvent(activeOfficeEvent.id, 'yes')}
                        >
                          <ThumbsUp size={14} /> 내 구단 찬성 투표 (YES)
                        </button>
                        <button
                          id="btn-bog-office-vote-no"
                          className={`btn ${activeOfficeEvent.userVote === 'no' ? 'btn-primary' : ''}`}
                          style={{
                            justifyContent: 'center',
                            fontWeight: 800,
                            background:
                              activeOfficeEvent.userVote === 'no'
                                ? 'linear-gradient(90deg, #be123c, #e8174b)'
                                : 'rgba(232,23,75,0.14)',
                            borderColor: 'rgba(232,23,75,0.65)',
                            color: '#fff',
                          }}
                          onClick={() => voteOfficeEvent(activeOfficeEvent.id, 'no')}
                        >
                          <ThumbsDown size={14} /> 내 구단 반대 투표 (NO)
                        </button>
                      </div>

                      <button
                        id="btn-bog-office-finalize"
                        className="btn btn-primary"
                        style={{
                          justifyContent: 'center',
                          fontWeight: 800,
                          background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
                          borderColor: '#7dd3fc',
                          color: '#0a0e1a',
                        }}
                        onClick={() => finalizeOfficeEvent(activeOfficeEvent.id)}
                      >
                        <Gavel size={15} /> 사무국 공식 표결 확정 ({activeOfficeEvent.yesCount}/
                        {activeOfficeEvent.threshold}표 기준)
                      </button>
                    </div>
                  ) : (
                    <div
                      id="bog-office-finalized-verdict"
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background:
                          activeOfficeEvent.status === 'passed'
                            ? 'rgba(16,185,129,0.15)'
                            : 'rgba(232,23,75,0.14)',
                        border:
                          activeOfficeEvent.status === 'passed'
                            ? '1px solid rgba(16,185,129,0.55)'
                            : '1px solid rgba(232,23,75,0.5)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 800, color: '#fff' }}>
                        {activeOfficeEvent.status === 'passed'
                          ? `✅ 최종 가결 (${activeOfficeEvent.yesCount}-${activeOfficeEvent.noCount}) · 사무국 즉시 집행 완료!`
                          : `❌ 최종 부결 (${activeOfficeEvent.yesCount}-${activeOfficeEvent.noCount}) · 기준 ${activeOfficeEvent.threshold}표 미달`}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {activeOfficeEvent.id === 'office_expansion_greenlight' &&
                          activeOfficeEvent.status === 'passed' && (
                            <button
                              id="btn-bog-verdict-open-expansion"
                              className="btn btn-sm btn-primary"
                              style={{
                                background: 'linear-gradient(90deg, #059669, #10b981)',
                                borderColor: '#6ee7b7',
                                fontWeight: 800,
                              }}
                              onClick={() => setExpansionModalOpen(true)}
                            >
                              <Rocket size={12} /> 32팀 익스팬션 센터 열기
                            </button>
                          )}
                        <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                          확정일: {activeOfficeEvent.finalizedDate}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Archive: League Rule & Office Event Evolution Timeline */}
      <div id="bog-enacted-history-panel" className="panel" style={{ borderTop: '3px solid #10b981' }}>
        <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ScrollText size={15} color="#10b981" />
            <h2 className="panel-title">역대 NBA 이사회 · 사무국 투표 아카이브 ({activeBog.enactedHistory.length}건)</h2>
          </div>
          <span className="badge badge-green">세이브 영구 기록</span>
        </div>

        <div className="panel-body">
          {activeBog.enactedHistory.length === 0 ? (
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              아직 확정된 이사회·사무국 표결 이력이 없습니다. 상정된 안건에 투표·로비를 진행하고 표결을 확정하면 리그 역사에 영구 기록됩니다.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeBog.enactedHistory.slice(0, 10).map((rec) => (
                <div
                  key={rec.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 10,
                    padding: '9px 12px',
                    borderRadius: 9,
                    background: 'rgba(15,23,42,0.78)',
                    border:
                      rec.outcome === 'passed'
                        ? '1px solid rgba(16,185,129,0.4)'
                        : '1px solid rgba(232,23,75,0.35)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className={`badge ${rec.outcome === 'passed' ? 'badge-green' : 'badge-red'}`}>
                      {rec.outcome === 'passed' ? '가결 발효' : '부결'} ({rec.yesCount}-{rec.noCount})
                    </span>
                    <span className={`badge ${rec.source === 'office_event' ? 'badge-sky' : 'badge-amber'}`}>
                      {rec.source === 'office_event'
                        ? rec.actionType === 'repeal'
                          ? '사무국·삭제'
                          : rec.actionType === 'add'
                            ? '사무국·추가'
                            : '사무국 이벤트'
                        : '정기 이사회'}
                    </span>
                    <strong style={{ color: '#fff', fontSize: 13 }}>{rec.title}</strong>
                    <span style={{ fontSize: 11.5, color: '#cbd5e1' }}>— {rec.effectSummary}</span>
                  </div>
                  <span className="font-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                    {rec.season} · {rec.date}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
