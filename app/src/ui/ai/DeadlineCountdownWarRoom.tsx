import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FastForward,
  Flame,
  Gavel,
  MessageSquare,
  Radio,
  RefreshCw,
  TrendingUp,
} from 'lucide-react';
import {
  createInitialDeadlineCountdownState,
} from '../../state/facades/aiFacade';
import {
  getDaysUntilDeadline,
  getTradeDeadlineDate,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import { formatMillions } from '../../utils/format';

export const DeadlineCountdownWarRoom: React.FC = () => {
  const {
    teams,
    userTeamId,
    userTradeBlockIds,
    currentDate,
    seasonStartYear,
    cba,
    deadlineCountdown,
    initDeadlineCountdown,
    stepDeadlineCountdown,
    openNegotiationDialogue,
    openTradeInFiveYearPlanner,
  } = useGameStore();

  // Derive fallback display state purely if store has not yet initialized (avoids setState-in-effect)
  const countdown = useMemo(
    () =>
      deadlineCountdown ??
      createInitialDeadlineCountdownState({
        teams,
        userTeamId: userTeamId ?? 'LAL',
        tradeBlockIds: userTradeBlockIds,
        currentDate,
        cba,
        seasonStartYear,
      }),
    [deadlineCountdown, teams, userTeamId, userTradeBlockIds, currentDate, cba, seasonStartYear]
  );

  const [selectedWarIdx, setSelectedWarIdx] = useState<number>(0);

  const selectedWar = useMemo(
    () => countdown.biddingWars[selectedWarIdx] ?? countdown.biddingWars[0] ?? null,
    [countdown.biddingWars, selectedWarIdx]
  );

  const handleAdvance = (hoursStep: number) => {
    stepDeadlineCountdown(hoursStep);
  };

  const handleRestart = () => {
    initDeadlineCountdown({ forceRestart: true });
    setSelectedWarIdx(0);
  };

  const daysUntilRealDeadline = getDaysUntilDeadline(currentDate, seasonStartYear);
  const realDeadlineDate = getTradeDeadlineDate(seasonStartYear);
  const hoursPadded = String(countdown.hoursRemaining).padStart(2, '0');
  const isUrgent = countdown.hoursRemaining > 0 && countdown.hoursRemaining <= 12;
  const isClosed = countdown.hoursRemaining === 0;

  return (
    <div id="deadline-countdown-warroom" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* PHASE 37-C: SAVE PERSISTENCE & REAL FEB D-2 AUTO-TRIGGER TELEMETRY STRIP */}
      <div
        id="deadline-persistence-strip"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
          padding: '8px 14px',
          borderRadius: 10,
          background: countdown.autoTriggeredAtD2
            ? 'linear-gradient(90deg, rgba(232,23,75,0.22), rgba(15,23,42,0.92))'
            : 'rgba(15,23,42,0.85)',
          border: `1px solid ${
            countdown.autoTriggeredAtD2 ? 'rgba(232,23,75,0.65)' : 'rgba(56,189,248,0.34)'
          }`,
          fontSize: 11.5,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="badge badge-green" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <CheckCircle2 size={11} />
            {deadlineCountdown ? '세이브 영속화 동기화 완료' : '워룸 준비 완료 (진행 시 자동 저장)'}
          </span>
          {countdown.autoTriggeredAtD2 ? (
            <span className="badge badge-red font-mono">
              🚨 실제 2월 데드라인 D-2 자동 경보 발동 중 ({realDeadlineDate} 마감)
            </span>
          ) : daysUntilRealDeadline > 2 ? (
            <span style={{ color: '#bae6fd' }}>
              ⏰ 실제 2월 데드라인({realDeadlineDate}) <strong>D-2 도달 시 자동 경보·입찰전 발동</strong> (현재 D-{daysUntilRealDeadline})
            </span>
          ) : daysUntilRealDeadline >= 0 ? (
            <span className="badge badge-amber">
              🔥 실제 데드라인 임박 (D-{daysUntilRealDeadline} · {realDeadlineDate})
            </span>
          ) : (
            <span style={{ color: '#94a3b8' }}>
              실제 2월 데드라인({realDeadlineDate}) 마감 완료 — 오프라인 워룸 시뮬레이션 모드
            </span>
          )}
        </div>
        <span className="font-mono" style={{ fontSize: 10.5, color: '#94a3b8' }}>
          동기화 일자: {countdown.lastSyncedDate ?? currentDate}
        </span>
      </div>

      {/* TOP URGENT COUNTDOWN BANNER */}
      <div
        className="panel"
        style={{
          padding: '14px 18px',
          borderColor: isClosed
            ? 'rgba(148,163,184,0.4)'
            : isUrgent
              ? 'rgba(232,23,75,0.85)'
              : 'rgba(232,23,75,0.55)',
          background: isClosed
            ? 'rgba(15,23,42,0.92)'
            : 'linear-gradient(135deg, rgba(232,23,75,0.18), rgba(15,23,42,0.95) 55%, rgba(253,185,39,0.12))',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 14px',
                borderRadius: 10,
                background: isClosed ? 'rgba(100,116,139,0.2)' : 'rgba(232,23,75,0.22)',
                border: `1.5px solid ${isClosed ? '#64748b' : '#e8174b'}`,
              }}
            >
              <Clock size={18} color={isClosed ? '#94a3b8' : '#fda4af'} />
              <span
                id="deadline-countdown-clock"
                className="font-mono"
                style={{
                  fontSize: 18,
                  fontWeight: 900,
                  color: isClosed ? '#cbd5e1' : '#ffe4e6',
                }}
              >
                {isClosed ? 'DEADLINE 마감 (00:00:00)' : `마감까지 ${hoursPadded}:00:00 남음`}
              </span>
            </div>

            <div>
              <div style={{ fontSize: 14, fontWeight: 900, color: '#f8fafc' }}>
                트레이드 데드라인 D-Day 48시간 라이브 카운트다운 워룸
              </div>
              <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
                시간을 진행하면 라이벌 구단 단장들이 경합 매물에 추가 1R/2R 픽을 얹어 역전 입찰(Bidding War)을 펼칩니다.
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            <button
              id="btn-deadline-step-1h"
              type="button"
              className="btn btn-sm btn-sky"
              disabled={isClosed}
              onClick={() => handleAdvance(1)}
            >
              <FastForward size={13} /> +1시간 진행
            </button>
            <button
              id="btn-deadline-step-6h"
              type="button"
              className="btn btn-sm"
              disabled={isClosed}
              style={{
                borderColor: 'rgba(253,185,39,0.6)',
                background: 'rgba(253,185,39,0.16)',
                color: '#fde047',
                fontWeight: 700,
              }}
              onClick={() => handleAdvance(6)}
            >
              <Flame size={13} /> +6시간 입찰 가속
            </button>
            <button
              id="btn-deadline-finish"
              type="button"
              className="btn btn-sm btn-primary"
              disabled={isClosed}
              onClick={() => handleAdvance(countdown.hoursRemaining)}
            >
              ⚡ 최종 마감 돌파
            </button>
            <button
              id="btn-deadline-reset"
              type="button"
              className="btn btn-sm"
              onClick={handleRestart}
              title="48시간 카운트다운 워룸 새로 시작"
            >
              <RefreshCw size={12} /> 재개시
            </button>
          </div>
        </div>
      </div>

      {/* MAIN 2-COLUMN WORKSPACE */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.55fr) minmax(300px, 1fr)',
          gap: 14,
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: MULTI-TEAM BIDDING WAR */}
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h3 className="panel-title">
              <Gavel size={16} color="#fdb927" />
              긴급 다자간 입찰전 (Bidding War)
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {countdown.biddingWars.map((war, idx) => {
                const active = selectedWar?.id === war.id;
                return (
                  <button
                    key={war.id}
                    id={`btn-bidding-war-${idx}`}
                    type="button"
                    onClick={() => setSelectedWarIdx(idx)}
                    style={{
                      padding: '4px 10px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 800,
                      cursor: 'pointer',
                      background: active ? 'rgba(56,189,248,0.2)' : 'rgba(15,23,42,0.85)',
                      border: active ? '1.5px solid #38bdf8' : '1px solid rgba(148,163,184,0.22)',
                      color: active ? '#e0f2fe' : '#94a3b8',
                    }}
                  >
                    {war.targetPlayerName} (OVR {war.targetPlayerOvr})
                  </button>
                );
              })}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {selectedWar ? (
              <>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'rgba(15,23,42,0.75)',
                    border: '1px solid rgba(148,163,184,0.18)',
                  }}
                >
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 900, color: '#f8fafc' }}>
                      경매 대상 매물: {selectedWar.targetPlayerName}{' '}
                      <span style={{ fontSize: 12, color: '#38bdf8' }}>
                        ({selectedWar.targetPlayerPos} · OVR {selectedWar.targetPlayerOvr} · {selectedWar.targetPlayerAge}세)
                      </span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', marginTop: 2 }}>
                      연봉 {formatMillions(selectedWar.targetPlayerSalary)} · 경합 중인 바이어 구단 {selectedWar.bids.length}개 팀
                    </div>
                  </div>
                  <span
                    className={`badge ${selectedWar.status === 'active' ? 'badge-red' : 'badge-muted'}`}
                  >
                    {selectedWar.status === 'active' ? '🔥 실시간 경합 중' : '마감 종료'}
                  </span>
                </div>

                {/* 3 Rival Bid Cards */}
                {selectedWar.bids.map((bid, rankIdx) => (
                  <div
                    key={bid.id}
                    id={`deadline-bid-card-${rankIdx}`}
                    className="settings-card"
                    style={{
                      padding: '12px 14px',
                      borderColor: bid.isLeader
                        ? 'rgba(253,185,39,0.7)'
                        : 'rgba(148,163,184,0.2)',
                      background: bid.isLeader
                        ? 'linear-gradient(135deg, rgba(253,185,39,0.12), rgba(15,23,42,0.92))'
                        : '#0d1322',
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
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className="font-mono"
                          style={{
                            padding: '3px 7px',
                            borderRadius: 6,
                            fontSize: 11,
                            fontWeight: 900,
                            background: bid.isLeader ? '#fdb927' : 'rgba(148,163,184,0.2)',
                            color: bid.isLeader ? '#0a0e1a' : '#e2e8f0',
                          }}
                        >
                          #{rankIdx + 1}위
                        </span>
                        <span
                          className="team-monogram"
                          style={{ width: 26, height: 26, fontSize: 10, background: bid.teamColor }}
                        >
                          {bid.teamAbbr}
                        </span>
                        <div>
                          <div style={{ fontSize: 13.5, fontWeight: 800, color: '#f8fafc' }}>
                            {bid.teamName}{' '}
                            <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 600 }}>
                              ({bid.gmName} · {bid.gmArchetypeLabel})
                            </span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className="badge badge-sky font-mono">입찰 R{bid.round}</span>
                        <span
                          className={`badge ${bid.cbaLegal ? 'badge-green' : 'badge-amber'}`}
                          style={{ fontSize: 10 }}
                        >
                          {bid.cbaLegal ? 'CBA 합법' : '샐러리 미세 조율'}
                        </span>
                        <strong
                          className="font-mono"
                          style={{
                            fontSize: 15,
                            color: bid.isLeader ? '#fde047' : '#38bdf8',
                          }}
                        >
                          가치 {bid.valueScore}%
                        </strong>
                      </div>
                    </div>

                    {/* Value Meter */}
                    <div
                      style={{
                        height: 6,
                        borderRadius: 99,
                        background: 'rgba(148,163,184,0.18)',
                        overflow: 'hidden',
                      }}
                    >
                      <div
                        style={{
                          width: `${bid.valueScore}%`,
                          height: '100%',
                          background: bid.isLeader
                            ? 'linear-gradient(90deg, #fdb927, #4ade80)'
                            : '#38bdf8',
                          borderRadius: 99,
                        }}
                      />
                    </div>

                    <div style={{ fontSize: 12.5, fontWeight: 700, color: '#e2e8f0' }}>
                      제안 패키지: <span style={{ color: '#7dd3fc' }}>{bid.assetsSummary}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#94a3b8', fontStyle: 'italic' }}>
                      &ldquo;{bid.urgencyQuote}&rdquo;
                    </div>

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 2 }}>
                      <button
                        id={`btn-deadline-counter-${rankIdx}`}
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={isClosed}
                        onClick={() =>
                          openNegotiationDialogue({
                            domain: 'trade_negotiation',
                            proposal: bid.proposal,
                          })
                        }
                      >
                        <MessageSquare size={13} /> 긴급 카운터 협상실 입장
                      </button>
                      <button
                        id={`btn-deadline-cap-preview-${rankIdx}`}
                        type="button"
                        className="btn btn-sm"
                        style={{
                          borderColor: 'rgba(168,85,247,0.55)',
                          background: 'rgba(168,85,247,0.14)',
                          color: '#d8b4fe',
                          fontWeight: 700,
                        }}
                        onClick={() =>
                          openTradeInFiveYearPlanner(
                            bid.proposal,
                            `데드라인 ${bid.teamAbbr} 입찰안`
                          )
                        }
                      >
                        <TrendingUp size={13} /> 5개년 캡 영향 미리보기
                      </button>
                    </div>
                  </div>
                ))}
              </>
            ) : (
              <div style={{ padding: 24, textAlign: 'center', color: '#94a3b8', fontSize: 13 }}>
                현재 입찰 경합 중인 매물이 없습니다.
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: MARKET TEMPERATURE + BREAKING TICKER FEED */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Market Thermometer */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Flame size={15} color="#e8174b" />
                시장 매물 온도계 (Market Heat)
              </h3>
              <span
                id="deadline-market-temp"
                className="badge badge-red font-mono"
              >
                {countdown.marketTemperature}°F · {countdown.marketHeatLabel}
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div
                style={{
                  height: 10,
                  borderRadius: 99,
                  background: 'rgba(148,163,184,0.2)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    width: `${countdown.marketTemperature}%`,
                    height: '100%',
                    background: 'linear-gradient(90deg, #38bdf8, #fdb927, #e8174b)',
                    transition: 'width 200ms ease',
                  }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
                <div className="settings-card" style={{ padding: '8px 10px' }}>
                  <div style={{ fontSize: 10.5, color: '#4ade80', fontWeight: 800 }}>공격적 바이어 (Buyers)</div>
                  <div style={{ color: '#f8fafc', fontWeight: 700, marginTop: 3 }}>
                    {countdown.hotBuyers.join(' · ')}
                  </div>
                </div>
                <div className="settings-card" style={{ padding: '8px 10px' }}>
                  <div style={{ fontSize: 10.5, color: '#fda4af', fontWeight: 800 }}>매물 방출 셀러 (Sellers)</div>
                  <div style={{ color: '#f8fafc', fontWeight: 700, marginTop: 3 }}>
                    {countdown.hotSellers.join(' · ')}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Live Breaking Ticker Feed */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Radio size={15} color="#38bdf8" />
                실시간 데드라인 속보 피드 ({countdown.tickerFeed.length})
              </h3>
            </div>
            <div
              className="panel-body"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                maxHeight: 390,
                overflowY: 'auto',
              }}
            >
              {countdown.tickerFeed.map((item) => (
                <div
                  key={item.id}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: item.urgent ? 'rgba(232,23,75,0.1)' : '#0d1322',
                    border: item.urgent
                      ? '1px solid rgba(232,23,75,0.45)'
                      : '1px solid rgba(148,163,184,0.16)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                    <span
                      style={{
                        fontWeight: 900,
                        color:
                          item.tag === 'BREAKING'
                            ? '#fda4af'
                            : item.tag === 'BIDDING'
                              ? '#fde047'
                              : '#7dd3fc',
                      }}
                    >
                      [{item.tag}]
                    </span>
                    <span className="font-mono" style={{ color: '#94a3b8' }}>
                      {item.timestampLabel}
                    </span>
                  </div>
                  <div style={{ fontSize: 12, color: '#e2e8f0', lineHeight: 1.45 }}>
                    {item.text}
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
