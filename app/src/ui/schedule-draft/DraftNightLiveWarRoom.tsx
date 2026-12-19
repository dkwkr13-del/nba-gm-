import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Clock,
  Flame,
  Pause,
  PhoneCall,
  Play,
  Radio,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildDraftNightIncomingCalls,
  evaluateDraftPickGrade,
  getDraftClockMeta,
  type DraftWarRoomCall,
} from '../../state/facades/aiFacade';
import {
  getDraftSlotTradeValue,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import type { DraftPickSlot, DraftTradeOffer, OffseasonState, Team } from '../../types/game';

interface DraftNightLiveWarRoomProps {
  offseason: OffseasonState;
  activeSlot: DraftPickSlot;
  isUserOnClock: boolean;
  teamMap: Map<string, Team>;
  onOpenTradeDownModal: (pickNumber: number, offer?: DraftTradeOffer) => void;
  onOpenTradeUpForSlot: (pickNumber: number, ownerTeamId: string) => void;
}

export const DraftNightLiveWarRoom: React.FC<DraftNightLiveWarRoomProps> = ({
  offseason,
  activeSlot,
  isUserOnClock,
  teamMap,
  onOpenTradeDownModal,
  onOpenTradeUpForSlot,
}) => {
  const {
    teams,
    userTeamId,
    cba,
    seasonStartYear,
    activeDialogue,
    draftProspectForUser,
    acceptDraftTradeDownOffer,
    counterDraftTradeDownOffer,
    dismissDraftTradeDownOffer,
    executeDraftNightTrade,
    openNegotiationDialogue,
  } = useGameStore();

  const pickKey = `${offseason.draftYear}-${activeSlot.pickNumber}-${activeSlot.ownerTeamId}`;
  const defaultSec = activeSlot.round === 1 ? 300 : 120;

  // Store clock keyed by pickKey so pick switches cleanly reset without synchronous setState in useEffect
  const [clockState, setClockState] = useState<{ key: string; sec: number }>({
    key: pickKey,
    sec: defaultSec,
  });
  const [paused, setPaused] = useState(false);
  const [autoPickOnExpire, setAutoPickOnExpire] = useState(false);

  const remainingSec = clockState.key === pickKey ? clockState.sec : defaultSec;
  const clockMeta = getDraftClockMeta(activeSlot.round, remainingSec);

  const autoPickTriggeredRef = useRef<string | null>(null);

  // Live 1-second On-The-Clock ticker (automatically pauses while DialogueRoomModal is open)
  useEffect(() => {
    if (paused || Boolean(activeDialogue)) return undefined;
    const timer = window.setInterval(() => {
      setClockState((prev) => {
        const base = prev.key === pickKey ? prev.sec : defaultSec;
        return { key: pickKey, sec: Math.max(0, base - 1) };
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [paused, activeDialogue, pickKey, defaultSec]);

  // Optional BPA auto-pick when user explicitly enables autoPickOnExpire and timer hits 00:00
  useEffect(() => {
    if (
      !autoPickOnExpire ||
      !isUserOnClock ||
      remainingSec > 0 ||
      Boolean(activeDialogue) ||
      autoPickTriggeredRef.current === pickKey
    ) {
      return;
    }
    const bpa = offseason.availableProspects[0];
    if (!bpa) return;
    autoPickTriggeredRef.current = pickKey;
    void draftProspectForUser(bpa.id, activeSlot.round === 1 ? 'rookie_scale_1r' : 'second_round_std');
  }, [
    autoPickOnExpire,
    isUserOnClock,
    remainingSec,
    activeDialogue,
    pickKey,
    offseason.availableProspects,
    activeSlot.round,
    draftProspectForUser,
  ]);

  const incomingCalls = useMemo<DraftWarRoomCall[]>(() => {
    if (!userTeamId) return [];
    return buildDraftNightIncomingCalls({
      teams,
      userTeamId,
      offseason,
      cba,
      seasonStartYear,
    });
  }, [teams, userTeamId, offseason, cba, seasonStartYear]);

  // Recent completed picks graded for live Steal / Value / Fair / Reach broadcast ticker
  const recentGradedPicks = useMemo(() => {
    const recent = [...offseason.selections].slice(-8);
    return recent.map((sel) => ({
      sel,
      team: teamMap.get(sel.teamId),
      eval: evaluateDraftPickGrade(sel, teamMap.get(sel.teamId)),
    }));
  }, [offseason.selections, teamMap]);

  const upcomingSlots = useMemo(() => {
    return offseason.pickSlots.slice(offseason.currentPickIdx + 1, offseason.currentPickIdx + 4);
  }, [offseason.pickSlots, offseason.currentPickIdx]);

  const activeOwner = teamMap.get(activeSlot.ownerTeamId);
  const slotValue = getDraftSlotTradeValue(activeSlot.pickNumber);
  const offerById = useMemo(
    () => new Map(offseason.activeTradeOffers.map((o) => [o.id, o])),
    [offseason.activeTradeOffers]
  );

  const urgencyBorder =
    clockMeta.urgency === 'buzzer'
      ? 'rgba(232, 23, 75, 0.85)'
      : clockMeta.urgency === 'urgent'
        ? 'rgba(253, 185, 39, 0.72)'
        : isUserOnClock
          ? 'rgba(232, 23, 75, 0.58)'
          : 'rgba(56, 189, 248, 0.42)';

  const urgencyGlow =
    clockMeta.urgency === 'buzzer'
      ? 'linear-gradient(135deg, rgba(232,23,75,0.24), rgba(17,24,39,0.92))'
      : isUserOnClock
        ? 'linear-gradient(135deg, rgba(232,23,75,0.16), rgba(15,23,42,0.92))'
        : 'linear-gradient(135deg, rgba(56,189,248,0.12), rgba(15,23,42,0.92))';

  const handleOpenUrgentDialogue = (call: DraftWarRoomCall) => {
    openNegotiationDialogue({
      domain: 'draft_trade',
      proposal: call.proposal,
    });
  };

  return (
    <div id="draft-night-live-warroom" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* ① ON-THE-CLOCK LIVE BROADCAST BANNER */}
      <div
        id="draft-live-clock-banner"
        style={{
          padding: '14px 16px',
          borderRadius: 'var(--radius-md)',
          background: urgencyGlow,
          border: `1.5px solid ${urgencyBorder}`,
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
          }}
        >
          {/* Left: Pick # + Live Countdown Clock + Team */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
            <div
              id="draft-live-clock-display"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '7px 14px',
                borderRadius: 10,
                background:
                  clockMeta.urgency === 'buzzer'
                    ? 'rgba(232,23,75,0.28)'
                    : clockMeta.urgency === 'urgent'
                      ? 'rgba(253,185,39,0.2)'
                      : 'rgba(10,14,26,0.82)',
                border: `1px solid ${
                  clockMeta.urgency === 'buzzer'
                    ? '#e8174b'
                    : clockMeta.urgency === 'urgent'
                      ? '#fdb927'
                      : 'rgba(232,23,75,0.55)'
                }`,
              }}
            >
              <Clock
                size={16}
                color={
                  clockMeta.urgency === 'buzzer'
                    ? '#fb7185'
                    : clockMeta.urgency === 'urgent'
                      ? '#fde047'
                      : '#fda4af'
                }
              />
              <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
                <span style={{ fontSize: 9.5, fontWeight: 800, color: '#fda4af', letterSpacing: '0.05em' }}>
                  ON THE CLOCK · {activeSlot.round}R #{activeSlot.pickNumber}
                </span>
                <span
                  className="font-mono"
                  style={{
                    fontSize: 20,
                    fontWeight: 900,
                    color:
                      clockMeta.urgency === 'buzzer'
                        ? '#fb7185'
                        : clockMeta.urgency === 'urgent'
                          ? '#fde047'
                          : '#f8fafc',
                  }}
                >
                  {clockMeta.formatted}
                </span>
              </div>
              <span
                className={`badge ${
                  activeDialogue
                    ? 'badge-sky'
                    : paused
                      ? 'badge-muted'
                      : clockMeta.urgency === 'buzzer'
                        ? 'badge-red'
                        : clockMeta.urgency === 'urgent'
                          ? 'badge-amber'
                          : 'badge-green'
                }`}
                style={{ fontSize: 9.5 }}
              >
                {activeDialogue ? '협상 중 일시정지' : paused ? '일시정지' : clockMeta.urgencyLabel}
              </span>
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span
                  className="team-monogram"
                  style={{
                    width: 28,
                    height: 22,
                    fontSize: 10.5,
                    background: activeOwner?.colors.primary ?? '#334155',
                  }}
                >
                  {activeOwner?.abbr ?? activeSlot.ownerTeamId}
                </span>
                <span className="font-display" style={{ fontSize: 20, fontWeight: 800, color: '#f8fafc' }}>
                  {activeOwner?.name ?? activeSlot.ownerTeamId} 지명 중
                </span>
                <span className="badge badge-muted font-mono">픽 가치 {slotValue}</span>
                {activeSlot.viaNote && <span className="badge badge-amber">{activeSlot.viaNote}</span>}
                {offseason.draftTradesCount > 0 && (
                  <span className="badge badge-green">당일 트레이드 {offseason.draftTradesCount}건</span>
                )}
              </div>
              <div style={{ fontSize: 11.5, color: isUserOnClock ? '#fde68a' : '#94a3b8', marginTop: 3 }}>
                {isUserOnClock
                  ? activeSlot.round === 1
                    ? '⚡ 내 구단 차례! 유망주를 지명하거나 우측/하단 AI 단장 긴급 전화로 대화형 트레이드 다운을 협상하세요.'
                    : '⚡ 2라운드 지명 차례! 표준 2R 계약 또는 투웨이 계약을 선택하거나 긴급 전화로 픽을 트레이드하세요.'
                  : '📡 타 구단 지명 차례 — 직통 전화로 온더클락 트레이드업을 시도하거나 [내 픽까지 진행]을 누르세요.'}
              </div>
            </div>
          </div>

          {/* Right: Clock Controls & Manual Trade CTA */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <button
              id="btn-draft-clock-toggle"
              type="button"
              className="btn btn-sm"
              onClick={() => setPaused((p) => !p)}
            >
              {paused ? <Play size={12} /> : <Pause size={12} />}
              {paused ? '타이머 재개' : '일시정지'}
            </button>
            <button
              id="btn-draft-clock-reset"
              type="button"
              className="btn btn-sm"
              onClick={() => setClockState({ key: pickKey, sec: defaultSec })}
            >
              <RotateCcw size={12} />
              리셋
            </button>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                color: autoPickOnExpire ? '#fde047' : '#94a3b8',
                padding: '4px 8px',
                borderRadius: 6,
                background: 'rgba(15,23,42,0.72)',
                border: '1px solid rgba(148,163,184,0.22)',
                cursor: 'pointer',
              }}
            >
              <input
                id="chk-draft-autopick-expire"
                type="checkbox"
                checked={autoPickOnExpire}
                onChange={(e) => setAutoPickOnExpire(e.target.checked)}
              />
              만료 시 BPA 자동지명
            </label>
            {isUserOnClock ? (
              <button
                id="btn-trade-down-manual"
                type="button"
                className="btn btn-sm"
                style={{ borderColor: 'rgba(56, 189, 248, 0.55)', color: '#bae6fd' }}
                onClick={() => onOpenTradeDownModal(activeSlot.pickNumber)}
              >
                <ArrowLeftRight size={13} />
                #{activeSlot.pickNumber} 직접 트레이드 다운
              </button>
            ) : (
              <button
                id="btn-open-tradeup-modal-clock"
                type="button"
                className="btn btn-sm btn-sky"
                onClick={() => onOpenTradeUpForSlot(activeSlot.pickNumber, activeSlot.ownerTeamId)}
              >
                <ArrowLeftRight size={13} />
                #{activeSlot.pickNumber} 직접 트레이드 업
              </button>
            )}
          </div>
        </div>

        {/* ② LIVE STEAL / REACH BROADCAST TICKER */}
        <div
          id="draft-steal-reach-ticker"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'rgba(10, 14, 26, 0.78)',
            border: '1px solid rgba(148, 163, 184, 0.2)',
            overflowX: 'auto',
          }}
        >
          <span
            className="badge badge-red"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              fontSize: 10,
              fontWeight: 900,
              whiteSpace: 'nowrap',
            }}
          >
            <Radio size={11} /> LIVE 등급 티커
          </span>

          {recentGradedPicks.length === 0 ? (
            <span style={{ fontSize: 11.5, color: '#94a3b8', whiteSpace: 'nowrap' }}>
              #1 픽 지명이 시작되면 빅보드 순위 대비 실시간 <strong style={{ color: '#4ade80' }}>STEAL</strong> /{' '}
              <strong style={{ color: '#fdb927' }}>REACH</strong> 방송 등급이 이곳에 누적됩니다.
            </span>
          ) : (
            recentGradedPicks.map(({ sel, team, eval: ev }) => (
              <div
                key={`ticker-pick-${sel.pickNumber}`}
                id={`ticker-grade-pick-${sel.pickNumber}`}
                title={`${ev.summary} (빅보드 #${ev.bigBoardRank} → 실제 #${sel.pickNumber})`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 8px',
                  borderRadius: 6,
                  background: 'rgba(17, 24, 39, 0.92)',
                  border: `1px solid ${ev.color}44`,
                  whiteSpace: 'nowrap',
                  fontSize: 11,
                }}
              >
                <span className="font-mono" style={{ fontWeight: 800, color: '#94a3b8' }}>
                  #{sel.pickNumber}
                </span>
                <strong style={{ color: '#f8fafc' }}>{team?.abbr ?? sel.teamId}</strong>
                <span style={{ color: '#cbd5e1' }}>{sel.prospect.name}</span>
                <span
                  className={`badge ${ev.badgeClass} font-mono`}
                  style={{ fontSize: 9.5, padding: '1px 5px', fontWeight: 900 }}
                >
                  {ev.grade} {ev.tag}
                </span>
              </div>
            ))
          )}

          {/* Active & On-Deck Preview */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              marginLeft: 'auto',
              paddingLeft: 8,
              borderLeft: '1px solid rgba(148,163,184,0.2)',
              whiteSpace: 'nowrap',
              fontSize: 11,
            }}
          >
            <span style={{ color: '#fda4af', fontWeight: 800 }}>
              ▶ #{activeSlot.pickNumber} {activeOwner?.abbr ?? activeSlot.ownerTeamId}
            </span>
            {upcomingSlots.map((sl) => (
              <span key={`deck-${sl.pickNumber}`} style={{ color: '#64748b' }}>
                › #{sl.pickNumber} {teamMap.get(sl.ownerTeamId)?.abbr ?? sl.ownerTeamId}
              </span>
            ))}
          </div>
        </div>

        {/* ③ LIVE INCOMING AI GM URGENT CALL CENTER */}
        {incomingCalls.length > 0 && (
          <div
            id="draft-incoming-calls-panel"
            style={{
              paddingTop: 10,
              borderTop: '1px solid rgba(255,255,255,0.1)',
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
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 7,
                  fontSize: 12.5,
                  fontWeight: 800,
                  color: isUserOnClock ? '#fde047' : '#7dd3fc',
                }}
              >
                <PhoneCall size={14} color={isUserOnClock ? '#fdb927' : '#38bdf8'} />
                {isUserOnClock
                  ? `⚡ AI 단장 긴급 트레이드업 전화 수신 (${incomingCalls.length}건 · 내 #${activeSlot.pickNumber} 픽 매수 경쟁)`
                  : `📡 온더클락 #${activeSlot.pickNumber} (${activeOwner?.abbr}) 직통 트레이드업 찬스 (${incomingCalls.length}건)`}
              </div>
              <span className="badge badge-sky" style={{ fontSize: 10 }}>
                1클릭 대화형 협상실 직결 · 픽 보호/스왑 · 현금 · 선수 즉석 조율
              </span>
            </div>

            <div className="trade-down-offer-grid">
              {incomingCalls.map((call, idx) => {
                const rawOffer = call.offerId ? offerById.get(call.offerId) : undefined;
                return (
                  <div
                    key={call.id}
                    id={`draft-urgent-call-card-${idx}`}
                    className="trade-down-offer-card"
                    style={{
                      borderColor:
                        idx === 0
                          ? isUserOnClock
                            ? 'rgba(253, 185, 39, 0.72)'
                            : 'rgba(56, 189, 248, 0.65)'
                          : 'rgba(148, 163, 184, 0.25)',
                      background:
                        idx === 0
                          ? 'linear-gradient(145deg, rgba(253,185,39,0.09), rgba(15,23,42,0.92))'
                          : 'rgba(15,23,42,0.84)',
                    }}
                  >
                    {/* Caller Header */}
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span
                          className="team-monogram"
                          style={{
                            width: 28,
                            height: 22,
                            fontSize: 10,
                            background: call.partnerColor,
                          }}
                        >
                          {call.partnerTeamAbbr}
                        </span>
                        <div>
                          <div style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc' }}>
                            {call.gmName} GM{' '}
                            <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 600 }}>
                              · {call.gmArchetypeLabel}
                            </span>
                          </div>
                          <div style={{ fontSize: 10, color: '#fde68a' }}>
                            🎯 타깃: {call.targetProspectName} ({call.targetProspectPos})
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {call.hasProtectedOrSwap && (
                          <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                            🛡️ 보호·스왑
                          </span>
                        )}
                        <span className="badge badge-green font-mono" style={{ fontSize: 10.5 }}>
                          {call.mode === 'trade_down' ? `가치 ${call.valueRatioPct}%` : `승인 ${call.valueRatioPct}%`}
                        </span>
                        {call.offerId && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            style={{ padding: '2px 5px' }}
                            title="긴급 전화 거절"
                            onClick={() => dismissDraftTradeDownOffer(call.offerId!)}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Value Gauge Bar */}
                    <div className="rating-bar-bg" style={{ height: 5 }}>
                      <div
                        className="rating-bar-fill"
                        style={{
                          width: `${Math.min(100, Math.round((call.valueRatioPct / 120) * 100))}%`,
                          background: call.valueRatioPct >= 106 ? '#4ade80' : '#38bdf8',
                        }}
                      />
                    </div>

                    {/* Package Chips */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>획득:</span>
                        {call.receiveChips.map((chip, cIdx) => (
                          <span key={`rec-${cIdx}`} className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                            + {chip}
                          </span>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
                        <span style={{ fontSize: 10, color: '#94a3b8', fontWeight: 700 }}>송출:</span>
                        {call.giveChips.map((chip, cIdx) => (
                          <span key={`give-${cIdx}`} className="badge badge-red font-mono" style={{ fontSize: 10.5 }}>
                            - {chip}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Direct Phone Quote */}
                    <div
                      style={{
                        fontSize: 11.5,
                        color: '#cbd5e1',
                        lineHeight: 1.45,
                        padding: '6px 8px',
                        borderRadius: 6,
                        background: 'rgba(10,14,26,0.65)',
                        borderLeft: `2px solid ${call.mode === 'trade_down' ? '#fdb927' : '#38bdf8'}`,
                      }}
                    >
                      {call.urgencyQuote}
                    </div>

                    {/* Action Buttons — Primary CTA opens DialogueRoomModal directly */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginTop: 'auto' }}>
                      <button
                        id={`btn-draft-urgent-dialogue-${idx}`}
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{
                          width: '100%',
                          justifyContent: 'center',
                          fontWeight: 800,
                          background:
                            call.mode === 'trade_down'
                              ? 'linear-gradient(90deg, #e8174b, #f59e0b)'
                              : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                          borderColor: 'transparent',
                        }}
                        onClick={() => handleOpenUrgentDialogue(call)}
                      >
                        <PhoneCall size={13} />
                        긴급 대화형 협상실 입장 (픽 보호·현금·선수 조율)
                      </button>

                      <div style={{ display: 'flex', gap: 5 }}>
                        {call.mode === 'trade_down' && call.offerId ? (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ flex: 1, justifyContent: 'center', borderColor: 'rgba(74,222,128,0.45)', color: '#86efac' }}
                              onClick={() => acceptDraftTradeDownOffer(call.offerId!)}
                            >
                              <Sparkles size={11} /> 즉시 수락
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ flex: 1, justifyContent: 'center' }}
                              disabled={Boolean(call.countered)}
                              onClick={() => counterDraftTradeDownOffer(call.offerId!)}
                            >
                              {call.countered ? '역제안 완료' : '🛡️ 보호 완화'}
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onOpenTradeDownModal(activeSlot.pickNumber, rawOffer)}
                            >
                              상세
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ flex: 1, justifyContent: 'center', borderColor: 'rgba(74,222,128,0.45)', color: '#86efac' }}
                              onClick={() => {
                                void executeDraftNightTrade(call.proposal);
                              }}
                            >
                              <Flame size={11} /> 즉시 트레이드업 체결
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => onOpenTradeUpForSlot(activeSlot.pickNumber, activeSlot.ownerTeamId)}
                            >
                              상세 수정
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
