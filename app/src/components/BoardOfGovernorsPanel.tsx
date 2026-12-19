import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Gavel,
  Landmark,
  Megaphone,
  RefreshCw,
  Scale,
  ScrollText,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  XCircle,
} from 'lucide-react';
import {
  createInitialBogState,
  type BogProposal,
  type BogProposalId,
} from '../engine/boardOfGovernorsEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillions } from '../utils/format';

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

export function BoardOfGovernorsPanel() {
  const {
    season,
    seasonStartYear,
    teams,
    userTeamId,
    cba,
    boardOfGovernors,
    voteBogProposal,
    lobbyBogTeamOwner,
    finalizeBogProposal,
    conveneNewBogSummit,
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
      }),
    [boardOfGovernors, teams, userTeamId, season, seasonStartYear, cba]
  );

  const [selectedId, setSelectedId] = useState<BogProposalId | null>(null);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);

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

  const rules = activeBog.activeRules;
  const openCount = activeBog.proposals.filter((p) => p.status === 'open').length;

  return (
    <div id="board-of-governors-studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Studio Header Strip */}
      <div
        className="panel"
        style={{
          borderColor: 'rgba(253, 185, 39, 0.42)',
          background:
            'linear-gradient(135deg, rgba(17,24,39,0.96), rgba(253,185,39,0.09) 55%, rgba(56,189,248,0.08))',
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
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Landmark size={18} color="#fdb927" />
              <span style={{ fontSize: 16, fontWeight: 800, color: '#fff' }}>
                NBA 구단주 이사회 (Board of Governors) 규정 개정 투표
              </span>
              <span className="badge badge-amber">Phase 39-A · {activeBog.sessionTitle}</span>
              <span className="badge badge-sky font-mono">
                가결 기준 {activeProposal?.threshold ?? 23}/{activeProposal?.totalTeams ?? 30}구단 (75%+)
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              30개 구단주가 성적·2nd Apron·구단주 성향에 따라 찬반을 표결합니다. 가결된 규정은 로터리·트레이드·어워드·샐러리캡 엔진에 영구 발효됩니다.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span id="bog-lobby-credits-badge" className="badge badge-green font-mono" style={{ fontWeight: 800 }}>
              <Megaphone size={11} style={{ marginRight: 4 }} />
              GM 로비 영향력: {activeBog.lobbyCreditsRemaining} / {activeBog.maxLobbyCredits}
            </span>
            {openCount === 0 && (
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
          <span className={`badge ${rules.lotteryWeightsMode !== 'standard_2026' ? 'badge-green' : 'badge-muted'}`}>
            로터리:{' '}
            {rules.lotteryWeightsMode === 'anti_tanking_flat'
              ? '탱킹 억제 (하위 3팀 10%)'
              : rules.lotteryWeightsMode === 'playin_boost'
                ? '플레이인 역전 2배'
                : '표준 (하위 3팀 14%)'}
          </span>
          <span className={`badge ${rules.secondApronAllowTwoPlayerAgg ? 'badge-green' : 'badge-muted'}`}>
            2nd Apron 합산: {rules.secondApronAllowTwoPlayerAgg ? '최대 2인 허용 (개정)' : '전면 금지 (표준)'}
          </span>
          <span className={`badge ${rules.awardMinGamesFullSeason !== 65 ? 'badge-green' : 'badge-muted'}`}>
            어워드 출전 기준: {rules.awardMinGamesFullSeason}경기
          </span>
          <span className={`badge ${rules.capGrowthOverridePct ? 'badge-green' : 'badge-muted'}`}>
            연간 캡 성장률: {rules.capGrowthOverridePct ? `${rules.capGrowthOverridePct}% (확대)` : '표준 설정'}
          </span>
          <span className={`badge ${rules.tradeCashLimitBonus > 0 ? 'badge-green' : 'badge-muted'}`}>
            트레이드 현금 한도: {formatMillions(cba.tradeCashLimit ?? 8_495_000)}
          </span>
        </div>
      </div>

      {/* Main 2-Column Board of Governors Studio */}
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
              {/* Pro / Con Summary */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 8,
                  fontSize: 11.5,
                }}
              >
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
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
                  gap: 6,
                }}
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
                        <span
                          style={{
                            width: 7,
                            height: 7,
                            borderRadius: '50%',
                            background: tv.teamColor,
                          }}
                        />
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fff' }}>
                          {tv.teamAbbr}
                        </span>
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
                      style={{
                        borderColor: 'rgba(16,185,129,0.55)',
                        color: '#4ade80',
                      }}
                      disabled={
                        activeBog.lobbyCreditsRemaining <= 0 || selectedOwner.stance === 'yes'
                      }
                      onClick={() =>
                        lobbyBogTeamOwner(activeProposal.id, selectedOwner.teamId, 'yes')
                      }
                    >
                      <Megaphone size={12} /> 찬성 설득 (-1 로비)
                    </button>
                    <button
                      id="btn-bog-lobby-no"
                      className="btn btn-sm"
                      style={{
                        borderColor: 'rgba(232,23,75,0.55)',
                        color: '#fb7185',
                      }}
                      disabled={
                        activeBog.lobbyCreditsRemaining <= 0 || selectedOwner.stance === 'no'
                      }
                      onClick={() =>
                        lobbyBogTeamOwner(activeProposal.id, selectedOwner.teamId, 'no')
                      }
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

      {/* Bottom Archive: League Rule Evolution Timeline */}
      <div id="bog-enacted-history-panel" className="panel" style={{ borderTop: '3px solid #10b981' }}>
        <div className="panel-header" style={{ justifyContent: 'space-between', gap: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <ScrollText size={15} color="#10b981" />
            <h2 className="panel-title">역대 NBA 리그 규정 진화 아카이브 ({activeBog.enactedHistory.length}건)</h2>
          </div>
          <span className="badge badge-green">세이브 영구 기록</span>
        </div>

        <div className="panel-body">
          {activeBog.enactedHistory.length === 0 ? (
            <div style={{ fontSize: 12, color: '#94a3b8' }}>
              아직 확정된 이사회 표결 이력이 없습니다. 상정된 안건에 투표·로비를 진행하고 표결을 확정하면 리그 역사에 영구 기록됩니다.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeBog.enactedHistory.slice(0, 8).map((rec) => (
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
