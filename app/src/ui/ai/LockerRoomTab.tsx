import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Flame,
  Heart,
  History,
  MessageSquare,
  Mic,
  Newspaper,
  ShieldCheck,
  Sparkles,
  ThumbsUp,
  TrendingUp,
  Users,
} from 'lucide-react';
import {
  buildPlayerMeetingTopic,
  canHoldPlayerMeeting,
  computeChemistryMatchModifier,
  createInitialLockerRoomState,
  ensureTeamLockerProfile,
  getChemistryStatusMeta,
  getEffectiveStarterSet,
  getMediaSentimentMeta,
  getRoleExpectationLabel,
  getRoleSatisfactionMeta,
} from '../../state/facades/aiFacade';
import {
  auditTeamRolePromises,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import type { MediaPostCategory, NarrativeChoice, NarrativeChoiceTone } from '../../types/game';
import { getOvrTier } from '../../utils/format';

type LockerSubTab = 'hub' | 'media' | 'history';
type MediaFilter = 'all' | MediaPostCategory;

const TONE_META: Record<NarrativeChoiceTone, { label: string; cls: string }> = {
  supportive: { label: '지지 · 결속', cls: 'badge-green' },
  balanced: { label: '균형 · 전략', cls: 'badge-sky' },
  firm: { label: '원칙 · 강경', cls: 'badge-amber' },
  provocative: { label: '도발 · 승부수', cls: 'badge-red' },
};

function renderDeltaChips(choice: NarrativeChoice) {
  const chips: { label: string; positive: boolean }[] = [];
  if (choice.chemistryDelta) {
    chips.push({
      label: `케미 ${choice.chemistryDelta > 0 ? '+' : ''}${choice.chemistryDelta}`,
      positive: choice.chemistryDelta > 0,
    });
  }
  if (choice.moraleDelta) {
    chips.push({
      label: `사기 ${choice.moraleDelta > 0 ? '+' : ''}${choice.moraleDelta}`,
      positive: choice.moraleDelta > 0,
    });
  }
  if (choice.mediaDelta) {
    chips.push({
      label: `여론 ${choice.mediaDelta > 0 ? '+' : ''}${choice.mediaDelta}`,
      positive: choice.mediaDelta > 0,
    });
  }
  if (choice.trustDelta) {
    chips.push({
      label: `구단주 신임 ${choice.trustDelta > 0 ? '+' : ''}${choice.trustDelta}`,
      positive: choice.trustDelta > 0,
    });
  }
  if (choice.gmRepDelta) {
    chips.push({
      label: `GM 평판 ${choice.gmRepDelta > 0 ? '+' : ''}${choice.gmRepDelta}`,
      positive: choice.gmRepDelta > 0,
    });
  }
  if (choice.ovrDelta) {
    chips.push({
      label: `OVR ${choice.ovrDelta > 0 ? '+' : ''}${choice.ovrDelta}`,
      positive: choice.ovrDelta > 0,
    });
  }
  if (choice.hotSeatDelta) {
    chips.push({
      label: `감독 핫시트 ${choice.hotSeatDelta > 0 ? '+' : ''}${choice.hotSeatDelta}`,
      positive: choice.hotSeatDelta < 0,
    });
  }
  return chips;
}

export function LockerRoomTab() {
  const {
    season,
    currentDate,
    teams,
    userTeamId,
    userTradeBlockIds,
    playerStats,
    lockerRoom,
    leagueSettings,
    holdPlayerMeeting,
    convenePressConference,
    answerPressConference,
    resolvePlayerRolePromise,
    openNegotiationDialogue,
    openPlayerProfile,
  } = useGameStore();

  const [subTab, setSubTab] = useState<LockerSubTab>('hub');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [selectedMeetingPlayerId, setSelectedMeetingPlayerId] = useState<string | null>(null);
  const [selectedAuditPlayerId, setSelectedAuditPlayerId] = useState<string | null>(null);

  const rawTeam = teams.find((t) => t.id === userTeamId) ?? null;
  const team = useMemo(() => (rawTeam ? ensureTeamLockerProfile(rawTeam) : null), [rawTeam]);

  const rolePromiseAudits = useMemo(
    () => (team ? auditTeamRolePromises(team, playerStats) : []),
    [team, playerStats]
  );

  const activeLr = useMemo(() => {
    if (!team) return null;
    return lockerRoom ?? createInitialLockerRoomState(team, season, currentDate);
  }, [lockerRoom, team, season, currentDate]);

  const sortedRoster = useMemo(() => {
    if (!team) return [];
    const starterSet = getEffectiveStarterSet(team);
    return [...team.players].sort((a, b) => {
      const aUnhappy = a.roleSatisfaction === 'trade_request' || a.roleSatisfaction === 'unhappy' ? 0 : 1;
      const bUnhappy = b.roleSatisfaction === 'trade_request' || b.roleSatisfaction === 'unhappy' ? 0 : 1;
      if (aUnhappy !== bUnhappy) return aUnhappy - bUnhappy;
      const aStart = starterSet.has(a.id) ? 0 : 1;
      const bStart = starterSet.has(b.id) ? 0 : 1;
      if (aStart !== bStart) return aStart - bStart;
      return Number(a.isTwoWay) - Number(b.isTwoWay) || b.ovr - a.ovr;
    });
  }, [team]);

  const resolvedMeetingPlayerId = selectedMeetingPlayerId ?? sortedRoster[0]?.id ?? null;

  const activeMeeting = useMemo(() => {
    if (!team || !resolvedMeetingPlayerId) return null;
    return buildPlayerMeetingTopic(team, resolvedMeetingPlayerId, currentDate, userTradeBlockIds);
  }, [team, resolvedMeetingPlayerId, currentDate, userTradeBlockIds]);

  const selectedPlayerObj = useMemo(
    () => team?.players.find((p) => p.id === resolvedMeetingPlayerId) ?? null,
    [team, resolvedMeetingPlayerId]
  );

  const meetingCooldown = useMemo(() => {
    if (!selectedPlayerObj) return { allowed: false, cooldownRemainingDays: 0 };
    return canHoldPlayerMeeting(selectedPlayerObj, currentDate);
  }, [selectedPlayerObj, currentDate]);

  const filteredMedia = useMemo(() => {
    if (!activeLr) return [];
    if (mediaFilter === 'all') return activeLr.mediaFeed;
    return activeLr.mediaFeed.filter((p) => p.category === mediaFilter);
  }, [activeLr, mediaFilter]);

  if (!team || !activeLr) return null;

  const chemMeta = getChemistryStatusMeta(activeLr.teamChemistry);
  const chemMod = computeChemistryMatchModifier(team);
  const mediaMeta = getMediaSentimentMeta(activeLr.mediaSentiment);
  const unhappyPlayers = team.players.filter(
    (p) => p.roleSatisfaction === 'unhappy' || p.roleSatisfaction === 'trade_request'
  );
  const starterSet = getEffectiveStarterSet(team);
  const pressCooldownActive =
    Boolean(activeLr.pressCooldownUntil && currentDate < activeLr.pressCooldownUntil);

  const rep = activeLr.gmReputation;
  const repGradeColor =
    rep.grade === 'S' || rep.grade === 'A+'
      ? '#fdb927'
      : rep.grade === 'A'
        ? '#4ade80'
        : rep.grade === 'B+'
          ? '#38bdf8'
          : '#cbd5e1';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top 4-KPI Locker Room & Media Hero Strip */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ borderColor: `${chemMeta.color}55` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">팀 케미스트리 (§49)</span>
            <span className={`badge ${chemMeta.badgeCls}`}>{chemMeta.label.split(' · ')[0]}</span>
          </div>
          <div className="kpi-value font-mono" style={{ color: chemMeta.color, marginTop: 4 }}>
            {activeLr.teamChemistry}
            <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 4 }}>/ 100</span>
            {activeLr.chemistryTrend !== 0 && (
              <span
                style={{
                  fontSize: 12,
                  marginLeft: 8,
                  color: activeLr.chemistryTrend > 0 ? '#4ade80' : '#fb7185',
                }}
              >
                {activeLr.chemistryTrend > 0 ? `▲ +${activeLr.chemistryTrend}` : `▼ ${activeLr.chemistryTrend}`}
              </span>
            )}
          </div>
          <div className="kpi-sub">
            경기력 실시간 반영: 공격 {chemMod.offDelta >= 0 ? `+${chemMod.offDelta}` : chemMod.offDelta} · 수비{' '}
            {chemMod.defDelta >= 0 ? `+${chemMod.defDelta}` : chemMod.defDelta}
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">라커룸 평균 사기</span>
            {unhappyPlayers.length > 0 ? (
              <span className="badge badge-amber">불만 {unhappyPlayers.length}명</span>
            ) : (
              <span className="badge badge-green">전원 안정</span>
            )}
          </div>
          <div
            className="kpi-value font-mono"
            style={{
              color: activeLr.lockerMorale >= 72 ? '#38bdf8' : activeLr.lockerMorale >= 55 ? '#fdb927' : '#fb7185',
              marginTop: 4,
            }}
          >
            {activeLr.lockerMorale}
            <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 4 }}>/ 100</span>
          </div>
          <div className="kpi-sub">
            완료 면담 {activeLr.meetingsCompleted}건 · 연승/연패 모멘텀{' '}
            {team.streak > 0 ? `${team.streak}연승` : team.streak < 0 ? `${Math.abs(team.streak)}연패` : '보합'}
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">미디어 · 팬 여론 (§81)</span>
            <span className={`badge ${mediaMeta.badgeCls}`}>{mediaMeta.label.split(' ')[0]}</span>
          </div>
          <div className="kpi-value font-mono" style={{ color: mediaMeta.color, marginTop: 4 }}>
            {activeLr.mediaSentiment}
            <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 4 }}>/ 100</span>
            {activeLr.mediaTrend !== 0 && (
              <span
                style={{
                  fontSize: 12,
                  marginLeft: 8,
                  color: activeLr.mediaTrend > 0 ? '#4ade80' : '#fb7185',
                }}
              >
                {activeLr.mediaTrend > 0 ? `▲ +${activeLr.mediaTrend}` : `▼ ${activeLr.mediaTrend}`}
              </span>
            )}
          </div>
          <div className="kpi-sub">
            공식 기자회견 {activeLr.pressConferencesCompleted}회 완료 · 속보 {activeLr.mediaFeed.length}건
          </div>
        </div>

        <div className="kpi-card" style={{ borderColor: 'rgba(253, 185, 39, 0.35)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">GM 평판 지수 (§87)</span>
            <span className="badge badge-amber font-mono">{rep.overall} / 100</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 4 }}>
            <span className="kpi-value font-display" style={{ color: repGradeColor, fontSize: 28 }}>
              {rep.grade}
            </span>
            <div className="lr-rep-mini-grid">
              <span>신뢰 {rep.playerLoyalty}</span>
              <span>언론 {rep.mediaSavvy}</span>
              <span>협상 {rep.negotiation}</span>
              <span>문화 {rep.culture}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-tab Navigation & Quick Action Bar */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="btn-lr-sub-hub"
              className={`btn btn-sm ${subTab === 'hub' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('hub')}
            >
              <Mic size={13} />
              기자회견 & 선수 1:1 면담
              {activeLr.activePressConference && (
                <span className="badge badge-amber" style={{ padding: '0 5px', fontSize: 10 }}>
                  대기 1
                </span>
              )}
            </button>
            <button
              id="btn-lr-sub-media"
              className={`btn btn-sm ${subTab === 'media' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('media')}
            >
              <Newspaper size={13} />
              리그 소셜 & 미디어 피드 ({activeLr.mediaFeed.length})
            </button>
            <button
              id="btn-lr-sub-history"
              className={`btn btn-sm ${subTab === 'history' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('history')}
            >
              <History size={13} />
              의사결정 이력 ({activeLr.resolvedHistory.length})
            </button>
          </div>

          <button
            id="btn-convene-press"
            className="btn btn-sm"
            disabled={Boolean(activeLr.activePressConference) || pressCooldownActive}
            style={{
              borderColor: !activeLr.activePressConference && !pressCooldownActive ? 'rgba(56, 189, 248, 0.55)' : undefined,
              color: !activeLr.activePressConference && !pressCooldownActive ? '#38bdf8' : undefined,
            }}
            onClick={() => {
              setSubTab('hub');
              convenePressConference();
            }}
          >
            <Mic size={13} />
            {activeLr.activePressConference
              ? '기자회견 진행 대기 중'
              : pressCooldownActive
                ? `다음 회견 ${activeLr.pressCooldownUntil}`
                : '공식 기자회견 소집'}
          </button>
        </div>
      </div>

      {/* SUB-TAB 1: FA ROLE PROMISE AUDIT + PRESS CONFERENCE + 1:1 PLAYER MEETING + ROSTER MORALE */}
      {subTab === 'hub' && (() => {
        const fulfilledCnt = rolePromiseAudits.filter((a) => a.status === 'fulfilled').length;
        const borderlineCnt = rolePromiseAudits.filter((a) => a.status === 'borderline').length;
        const breachedCnt = rolePromiseAudits.filter((a) => a.status === 'breached').length;
        const activeAudit =
          rolePromiseAudits.find((a) => a.playerId === selectedAuditPlayerId) ??
          rolePromiseAudits[0] ??
          null;

        return (
        <>
          {/* Phase 32 P1-4: FA 역할 약속 라커룸 사후 감사 & 3지선다 면담 해결 패널 */}
          <div
            id="lr-role-promise-audit-panel"
            className="panel"
            style={{
              borderTop:
                breachedCnt > 0
                  ? '3px solid #e8174b'
                  : borderlineCnt > 0
                    ? '3px solid #fdb927'
                    : '3px solid #4ade80',
            }}
          >
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h2 className="panel-title">
                <ShieldCheck size={16} color={breachedCnt > 0 ? '#fb7185' : '#38bdf8'} />
                FA 역할 약속 · 로테이션 사후 감사 &amp; 라커룸 면담 해결
              </h2>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span className="badge badge-green font-mono">약속 이행 {fulfilledCnt}명</span>
                {borderlineCnt > 0 && (
                  <span className="badge badge-amber font-mono">경계 주의 {borderlineCnt}명</span>
                )}
                <span className={`badge font-mono ${breachedCnt > 0 ? 'badge-red' : 'badge-muted'}`}>
                  약속 위반 {breachedCnt}명
                </span>
              </div>
            </div>

            <div
              className="panel-body"
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(420px, 1.45fr) minmax(300px, 1fr)',
                gap: 14,
                alignItems: 'start',
              }}
            >
              {/* Left: Promise Fulfillment Tracker Table */}
              <div className="table-wrap" style={{ margin: 0 }}>
                <table id="lr-role-promise-table" className="data-table">
                  <thead>
                    <tr>
                      <th>선수</th>
                      <th>약속 역할</th>
                      <th>목표 기준</th>
                      <th>실제 MPG / 선발%</th>
                      <th>감사 상태</th>
                      <th>트레이드 위험</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rolePromiseAudits.map((item) => {
                      const isSel = activeAudit?.playerId === item.playerId;
                      const badgeCls =
                        item.status === 'fulfilled'
                          ? 'badge-green'
                          : item.status === 'borderline'
                            ? 'badge-amber'
                            : 'badge-red';
                      return (
                        <tr
                          key={item.playerId}
                          className={isSel ? 'row-selected' : ''}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedAuditPlayerId(item.playerId)}
                        >
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                              <button
                                type="button"
                                className="player-link"
                                style={{ fontWeight: 700 }}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openPlayerProfile(item.playerId);
                                }}
                              >
                                {item.playerName}
                              </button>
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{item.pos}</span>
                              {item.isExplicitFaPromise && (
                                <span className="badge badge-sky" style={{ fontSize: 9.5, padding: '1px 5px' }}>
                                  FA 약속
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ fontSize: 12, fontWeight: 600 }}>{item.promisedLabel}</td>
                          <td style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.targetMpgLabel}</td>
                          <td className="font-mono" style={{ fontSize: 12 }}>
                            {item.actualGp > 0
                              ? `${item.actualMpg.toFixed(1)}분 · GS ${item.startsPct}%`
                              : item.isCurrentStarter
                                ? '선발 예정 (0G)'
                                : '벤치 예정 (0G)'}
                          </td>
                          <td>
                            <span className={`badge ${badgeCls}`} style={{ fontSize: 10.5 }}>
                              {item.statusLabel}
                            </span>
                          </td>
                          <td
                            className="font-mono"
                            style={{
                              fontWeight: 700,
                              color:
                                item.tradeRequestRiskPct >= 30
                                  ? '#fb7185'
                                  : item.tradeRequestRiskPct >= 15
                                    ? '#fdb927'
                                    : '#4ade80',
                            }}
                          >
                            {item.tradeRequestRiskPct}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Right: Selected Player 3-Choice GM Resolution Card */}
              {activeAudit && (
                <div
                  id="lr-role-promise-resolver"
                  style={{
                    padding: 12,
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(15, 23, 42, 0.85)',
                    border: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)' }}>
                        {activeAudit.playerName}{' '}
                        <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>
                          {activeAudit.pos} · OVR {activeAudit.ovr}
                        </span>
                      </div>
                      <div style={{ fontSize: 11.5, color: '#38bdf8', marginTop: 2 }}>
                        약속: {activeAudit.promisedLabel} ({activeAudit.isExplicitFaPromise ? 'FA 계약 명시' : '코어 기대치'})
                      </div>
                    </div>
                    <span
                      className={`badge ${
                        activeAudit.status === 'fulfilled'
                          ? 'badge-green'
                          : activeAudit.status === 'borderline'
                            ? 'badge-amber'
                            : 'badge-red'
                      }`}
                    >
                      {activeAudit.statusLabel}
                    </span>
                  </div>

                  <div
                    style={{
                      padding: '8px 10px',
                      borderRadius: 6,
                      background: 'rgba(30, 41, 59, 0.72)',
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      lineHeight: 1.45,
                    }}
                  >
                    {activeAudit.summaryNote}
                    {activeAudit.resolutionNote && (
                      <div style={{ marginTop: 5, color: '#4ade80', fontWeight: 600 }}>
                        ✓ 최근 면담 조치 ({activeAudit.resolvedDate}): {activeAudit.resolutionNote}
                      </div>
                    )}
                  </div>

                  {!leagueSettings.quickAutoNegotiation ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <button
                        id="btn-open-role-promise-dialogue"
                        type="button"
                        className="btn btn-primary"
                        style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13, fontWeight: 800 }}
                        onClick={() =>
                          openNegotiationDialogue({
                            domain: 'role_promise_meeting',
                            playerId: activeAudit.playerId,
                          })
                        }
                      >
                        💬 {activeAudit.playerName} 1:1 역할 약속 면담실 입장
                      </button>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        면담실에서 주전 복귀 보장, 우승 비전 식스맨 재협상, 또는 감독 원칙 고수를 직접 대화로 설득합니다.
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <button
                        id="btn-role-resolve-promote"
                        type="button"
                        className="lr-choice-btn"
                        style={{ padding: '8px 10px' }}
                        onClick={() => void resolvePlayerRolePromise(activeAudit.playerId, 'promote_starter')}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700 }}>1. 주전 라인업 승격 보장</span>
                          <span className="badge badge-green" style={{ fontSize: 9.5 }}>선발 즉시 편입 · 사기 +14</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          실제 주전 5인에 즉시 투입해 FA 약속을 완전 이행하고 선수 신뢰(+4)를 확보합니다.
                        </div>
                      </button>

                      <button
                        id="btn-role-resolve-renegotiate"
                        type="button"
                        className="lr-choice-btn"
                        style={{ padding: '8px 10px' }}
                        onClick={() => void resolvePlayerRolePromise(activeAudit.playerId, 'renegotiate_role')}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700 }}>2. GM 평판으로 역할 재협상 설득</span>
                          <span className="badge badge-sky" style={{ fontSize: 9.5 }}>GM {rep.grade} · 케미 +4</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          단장 신뢰도와 우승 비전으로 한 단계 낮은 역할(식스맨/로테이션) 수용을 설득합니다.
                        </div>
                      </button>

                      <button
                        id="btn-role-resolve-firm"
                        type="button"
                        className="lr-choice-btn"
                        style={{ padding: '8px 10px' }}
                        onClick={() => void resolvePlayerRolePromise(activeAudit.playerId, 'firm_stance')}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                          <span style={{ fontSize: 12.5, fontWeight: 700 }}>3. 팀 기강·감독 로테이션 원칙 고수</span>
                          <span className="badge badge-amber" style={{ fontSize: 9.5 }}>문화 +4 · 선수 사기 -9</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                          선수 개인 약속보다 감독 전술과 라커룸 규율을 우선시합니다.
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="lr-two-col">
          {/* LEFT COLUMN: Official Press Conference Studio + Selected 1:1 Player Meeting */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* Official Press Conference Card (§81) */}
            <div
              className="panel"
              style={{
                borderTop: activeLr.activePressConference
                  ? '3px solid #e8174b'
                  : '3px solid rgba(56, 189, 248, 0.45)',
              }}
            >
              <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h2 className="panel-title">
                  <Mic size={16} color={activeLr.activePressConference ? '#fb7185' : '#38bdf8'} />
                  GM 공식 기자회견 스튜디오 (§81)
                </h2>
                {activeLr.activePressConference ? (
                  <span className="badge badge-red">LIVE 답변 대기</span>
                ) : (
                  <span className="badge badge-muted">대기 중</span>
                )}
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {activeLr.activePressConference ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <span className="badge badge-amber">{activeLr.activePressConference.category}</span>
                      <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        <strong>{activeLr.activePressConference.outlet}</strong> · {activeLr.activePressConference.reporter} 기자
                      </span>
                    </div>

                    <div className="lr-quote-box">
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#fdb927', marginBottom: 4 }}>
                        질문 주제: {activeLr.activePressConference.contextTag}
                      </div>
                      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, color: 'var(--text-primary)' }}>
                        {activeLr.activePressConference.question}
                      </p>
                    </div>

                    {!leagueSettings.quickAutoNegotiation ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <button
                          id="btn-open-press-dialogue"
                          type="button"
                          className="btn btn-primary"
                          style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13, fontWeight: 800 }}
                          onClick={() =>
                            openNegotiationDialogue({
                              domain: 'press_conference',
                              question: activeLr.activePressConference!,
                            })
                          }
                        >
                          🎙️ 공식 기자회견 인터뷰실 입장 (직접 답변)
                        </button>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          기자단 질문에 한국어로 직접 발언하면 어조에 따라 언론 여론·선수 사기·구단주 신임이 반영됩니다.
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {activeLr.activePressConference.choices.map((c, idx) => {
                          const tone = c.tone ? TONE_META[c.tone] : TONE_META.balanced;
                          const chips = renderDeltaChips(c);
                          return (
                            <button
                              key={c.id}
                              id={`btn-press-choice-${idx + 1}`}
                              className="lr-choice-btn"
                              onClick={() => answerPressConference(c)}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                                  {idx + 1}. {c.label}
                                </span>
                                <span className={`badge ${tone.cls}`} style={{ flexShrink: 0, fontSize: 10 }}>
                                  {tone.label}
                                </span>
                              </div>
                              <div className="lr-delta-row">
                                {chips.map((ch) => (
                                  <span
                                    key={ch.label}
                                    className={`lr-delta-pill ${ch.positive ? 'pos' : 'neg'}`}
                                  >
                                    {ch.label}
                                  </span>
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', padding: '6px 2px' }}>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      현재 대기 중인 긴급 기자회견이 없습니다.
                      <br />
                      연승·연패 모멘텀 시 자동 소집되거나, 7일 쿨다운 종료 후 직접 회견을 열 수 있습니다.
                    </div>
                    <button
                      className="btn btn-sm btn-primary"
                      disabled={pressCooldownActive}
                      onClick={convenePressConference}
                    >
                      <Mic size={13} />
                      {pressCooldownActive ? `${activeLr.pressCooldownUntil} 해제` : '지금 회견 소집'}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 1:1 Player Meeting Room (§42) */}
            <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
              <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h2 className="panel-title">
                  <MessageSquare size={16} color="#fdb927" />
                  선수 1:1 단장 면담실 (§42)
                </h2>
                {activeMeeting && (
                  <span className="badge badge-sky">
                    대상: {activeMeeting.playerName} ({activeMeeting.playerPos} · OVR {activeMeeting.playerOvr})
                  </span>
                )}
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {activeMeeting && selectedPlayerObj ? (
                  <>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`ovr-pill ovr-${getOvrTier(activeMeeting.playerOvr)}`}>
                          {activeMeeting.playerOvr}
                        </span>
                        <div>
                          <button
                            className="player-link"
                            style={{ fontSize: 14.5, fontWeight: 700 }}
                            onClick={() => openPlayerProfile(activeMeeting.playerId)}
                          >
                            {activeMeeting.playerName}
                          </button>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {activeMeeting.playerPos} · {activeMeeting.playerAge}세 ·{' '}
                            {getRoleExpectationLabel(selectedPlayerObj.roleExpectation)} · 현재 사기{' '}
                            <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>
                              {activeMeeting.currentMorale}
                            </strong>
                          </div>
                        </div>
                      </div>
                      <span className={`badge ${getRoleSatisfactionMeta(selectedPlayerObj.roleSatisfaction).badgeCls}`}>
                        {getRoleSatisfactionMeta(selectedPlayerObj.roleSatisfaction).label}
                      </span>
                    </div>

                    <div className="lr-quote-box">
                      <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', marginBottom: 4 }}>
                        {activeMeeting.title}
                      </div>
                      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--text-primary)' }}>
                        {activeMeeting.playerQuote}
                      </p>
                    </div>

                    {!meetingCooldown.allowed ? (
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 8,
                          background: 'rgba(56, 189, 248, 0.08)',
                          border: '1px solid rgba(56, 189, 248, 0.25)',
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <CheckCircle2 size={15} color="#4ade80" style={{ flexShrink: 0 }} />
                        <span>
                          <strong>{activeMeeting.playerName}</strong> 선수와 최근 면담을 마쳤습니다.{' '}
                          <strong className="font-mono">{meetingCooldown.cooldownRemainingDays}일 후</strong> 다시 면담할 수 있습니다.
                          우측 명단에서 다른 선수를 선택해 보세요.
                        </span>
                      </div>
                    ) : !leagueSettings.quickAutoNegotiation ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <button
                          id="btn-open-player-meeting-dialogue"
                          type="button"
                          className="btn btn-primary"
                          style={{ justifyContent: 'center', padding: '10px 14px', fontSize: 13, fontWeight: 800 }}
                          onClick={() =>
                            openNegotiationDialogue({
                              domain: 'player_meeting',
                              topic: activeMeeting,
                            })
                          }
                        >
                          💬 {activeMeeting.playerName} 선수 1:1 면담실 입장
                        </button>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          선수 성격(나이·아키타입·팀 성적)을 반영한 자연어 면담을 진행하고 라커룸 사기·케미를 조율합니다.
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {activeMeeting.choices.map((c, idx) => {
                          const tone = c.tone ? TONE_META[c.tone] : TONE_META.balanced;
                          const chips = renderDeltaChips(c);
                          return (
                            <button
                              key={c.id}
                              id={`btn-meeting-choice-${idx + 1}`}
                              className="lr-choice-btn"
                              onClick={() => holdPlayerMeeting(activeMeeting, c)}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 5 }}>
                                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>
                                  {idx + 1}. {c.label}
                                </span>
                                <span className={`badge ${tone.cls}`} style={{ flexShrink: 0, fontSize: 10 }}>
                                  {tone.label}
                                </span>
                              </div>
                              <div className="lr-delta-row">
                                {chips.map((ch) => (
                                  <span
                                    key={ch.label}
                                    className={`lr-delta-pill ${ch.positive ? 'pos' : 'neg'}`}
                                  >
                                    {ch.label}
                                  </span>
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                ) : (
                  <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                    우측 선수단 목록에서 1:1 면담할 선수를 선택하세요.
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Roster Morale, Role Satisfaction & Quick Meeting Picker */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Users size={16} color="#4ade80" />
                선수단 케미스트리 & 역할 만족도 ({sortedRoster.length}명)
              </h2>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                행 선택으로 1:1 면담 진행
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 740, overflowY: 'auto' }}>
              {sortedRoster.map((p) => {
                const isSelected = p.id === resolvedMeetingPlayerId;
                const isStarter = starterSet.has(p.id);
                const satMeta = getRoleSatisfactionMeta(p.roleSatisfaction);
                const morale = p.morale ?? 74;
                const cd = canHoldPlayerMeeting(p, currentDate);
                const onBlock = userTradeBlockIds.includes(p.id);
                const barColor = morale >= 78 ? '#4ade80' : morale >= 58 ? '#38bdf8' : morale >= 45 ? '#fdb927' : '#fb7185';

                return (
                  <div
                    key={p.id}
                    className={`lr-player-row ${isSelected ? 'selected' : ''}`}
                    onClick={() => setSelectedMeetingPlayerId(p.id)}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`} style={{ flexShrink: 0 }}>
                        {p.ovr}
                      </span>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="player-link"
                            style={{ fontWeight: 700, fontSize: 13 }}
                            onClick={(e) => {
                              e.stopPropagation();
                              openPlayerProfile(p.id);
                            }}
                          >
                            {p.name}
                          </button>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{p.pos}</span>
                          {isStarter && <span className="badge badge-sky" style={{ fontSize: 9.5, padding: '1px 5px' }}>주전</span>}
                          {p.isExpiring && <span className="badge badge-amber" style={{ fontSize: 9.5, padding: '1px 5px' }}>만료</span>}
                          {onBlock && <span className="badge badge-red" style={{ fontSize: 9.5, padding: '1px 5px' }}>매물</span>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                            {getRoleExpectationLabel(p.roleExpectation)}
                          </span>
                          <div className="rating-bar-bg" style={{ flex: 1, height: 6, maxWidth: 110 }}>
                            <div className="rating-bar-fill" style={{ width: `${morale}%`, background: barColor }} />
                          </div>
                          <span className="font-mono" style={{ fontSize: 11, fontWeight: 700, color: barColor }}>
                            {morale}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                      <span className={`badge ${satMeta.badgeCls}`} style={{ fontSize: 10 }}>
                        {satMeta.label}
                      </span>
                      <button
                        className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                        style={{ padding: '0 8px', height: 26, fontSize: 11, whiteSpace: 'nowrap' }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedMeetingPlayerId(p.id);
                        }}
                      >
                        {cd.allowed ? '면담' : `${cd.cooldownRemainingDays}일`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
        </>
        );
      })()}

      {/* SUB-TAB 2: LEAGUE SOCIAL & MEDIA FEED */}
      {subTab === 'media' && (
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h2 className="panel-title">
              <Newspaper size={16} color="#38bdf8" />
              리그 소셜 & 미디어 속보 피드
            </h2>
            <div className="filter-group">
              {(
                [
                  { id: 'all', label: '전체' },
                  { id: 'press', label: '기자회견' },
                  { id: 'locker', label: '라커룸' },
                  { id: 'momentum', label: '모멘텀' },
                  { id: 'rumor', label: '루머' },
                  { id: 'league', label: '사무국' },
                  { id: 'asia', label: '글로벌' },
                ] as { id: MediaFilter; label: string }[]
              ).map((f) => (
                <button
                  key={f.id}
                  className={`filter-btn ${mediaFilter === f.id ? 'active' : ''}`}
                  style={{ height: 28, padding: '0 10px', fontSize: 11.5 }}
                  onClick={() => setMediaFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 12 }}>
            {filteredMedia.length === 0 ? (
              <div style={{ color: 'var(--text-muted)', fontSize: 13, padding: '18px 4px' }}>
                해당 카테고리의 최신 소셜·미디어 게시물이 아직 없습니다.
              </div>
            ) : (
              filteredMedia.map((post) => {
                const sentBadge =
                  post.sentiment === 'positive'
                    ? { txt: '긍정 반응', cls: 'badge-green' }
                    : post.sentiment === 'negative'
                      ? { txt: '비판·논쟁', cls: 'badge-red' }
                      : { txt: '중립 보도', cls: 'badge-muted' };
                return (
                  <article key={post.id} className="lr-media-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                        <strong style={{ fontSize: 12.5, color: 'var(--text-primary)' }}>{post.outlet}</strong>
                        <span className="font-mono" style={{ fontSize: 11, color: 'var(--accent-sky)' }}>
                          {post.handle}
                        </span>
                      </div>
                      <span className={`badge ${sentBadge.cls}`} style={{ fontSize: 10 }}>
                        {sentBadge.txt}
                      </span>
                    </div>
                    <h3 style={{ margin: '0 0 6px', fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1.4 }}>
                      {post.headline}
                    </h3>
                    <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                      {post.body}
                    </p>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)' }}>
                      <span className="font-mono">{post.date}</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Heart size={11} color="#fb7185" />
                        {post.likes.toLocaleString()}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: RESOLVED NARRATIVE / MEETING / PRESS ARCHIVE */}
      {subTab === 'history' && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Award size={16} color="#fdb927" />
              단장 면담 · 기자회견 · 내러티브 의사결정 기록
            </h2>
            <span className="badge badge-muted">{activeLr.resolvedHistory.length}건 기록됨</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {activeLr.resolvedHistory.length === 0 ? (
              <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '16px 4px' }}>
                아직 해결한 기자회견이나 1:1 면담 이력이 없습니다. 위 탭에서 미디어 데이 회견이나 선수 면담을 진행해 보세요!
              </div>
            ) : (
              activeLr.resolvedHistory.map((h) => {
                const typeBadge =
                  h.type === 'press'
                    ? { label: '기자회견', cls: 'badge-red', icon: <Mic size={11} /> }
                    : h.type === 'meeting'
                      ? { label: '1:1 면담', cls: 'badge-amber', icon: <MessageSquare size={11} /> }
                      : { label: '내러티브', cls: 'badge-sky', icon: <Sparkles size={11} /> };
                return (
                  <div key={h.id} className="lr-history-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`badge ${typeBadge.cls}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {typeBadge.icon}
                          {typeBadge.label}
                        </span>
                        <strong style={{ fontSize: 13.5, color: 'var(--text-primary)' }}>{h.title}</strong>
                      </div>
                      <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {h.date}
                      </span>
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 4 }}>
                      <ThumbsUp size={11} style={{ marginRight: 5, verticalAlign: 'middle', color: '#38bdf8' }} />
                      선택: {h.choiceLabel}
                    </div>
                    <div style={{ fontSize: 11.5, color: '#4ade80' }}>
                      <TrendingUp size={11} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                      효과: {h.summary}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Bottom Quick Explanation Banner */}
      {unhappyPlayers.length > 0 && (
        <div
          style={{
            padding: '11px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'rgba(253, 185, 39, 0.1)',
            border: '1px solid rgba(253, 185, 39, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            fontSize: 12,
            color: 'var(--text-secondary)',
          }}
        >
          <AlertTriangle size={16} color="#fdb927" style={{ flexShrink: 0 }} />
          <span>
            <strong style={{ color: '#fdb927' }}>라커룸 주의 알림:</strong>{' '}
            {unhappyPlayers.map((p) => p.name).join(', ')} 선수가 현재 역할·출전시간 또는 계약 상황에 불만을 느끼고 있습니다. 1:1 면담으로 사기를 회복하거나 전술 로테이션을 점검해 주세요.
          </span>
          <Flame size={15} color="#fb7185" style={{ flexShrink: 0, marginLeft: 'auto' }} />
        </div>
      )}
    </div>
  );
}
