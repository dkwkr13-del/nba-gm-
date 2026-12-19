import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Briefcase,
  CheckCircle2,
  Clock,
  FastForward,
  Flame,
  Gavel,
  PhoneCall,
  Radio,
  ShieldAlert,
  Sparkles,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  canClaimWaiverPlayer,
  canSignBuyoutPlayer,
  computeWaiverPriorityOrder,
  createInitialDeadlineMarketState,
  getTeamWaiverPriorityRank,
} from '../engine/deadlineMarketEngine';
import { formatPickTransferLabel } from '../engine/pickProtectionEngine';
import { getDaysUntilDeadline, getTeamLiveStance, getTradeDeadlineDate } from '../engine/tradeEngine';
import { useGameStore } from '../store/gameStore';
import type { Team, WarRoomStage } from '../types/game';
import { formatMillions, formatMoney, getOvrTier } from '../utils/format';

function stageMeta(stage: WarRoomStage, daysLeft: number): { label: string; badgeClass: string; desc: string } {
  if (stage === 'deadline_day') {
    return {
      label: '데드라인 당일 (D-DAY)',
      badgeClass: 'badge-red',
      desc: '오늘 자정 트레이드 시장이 최종 마감됩니다! 셀러 패닉 할인과 긴급 오퍼가 최고조에 달했습니다.',
    };
  }
  if (stage === 'panic_window') {
    return {
      label: `셀러 패닉 윈도우 (D-${Math.max(0, daysLeft)})`,
      badgeClass: 'badge-amber',
      desc: '마감 7일 전 구간입니다. 리빌딩 셀러들이 만기 베테랑의 요구 가격을 낮추며 협상이 급물살을 탑니다.',
    };
  }
  if (stage === 'buyout_season') {
    return {
      label: '바이아웃 & 웨이버 시즌',
      badgeClass: 'badge-sky',
      desc: '트레이드 마감 후 리빌딩 구단의 베테랑 바이아웃이 진행 중입니다. 3월 1일 이전 웨이브 선수만 PO 출전 가능합니다.',
    };
  }
  if (stage === 'closed') {
    return {
      label: '정규시즌 마감 · 플레이오프 체제',
      badgeClass: 'badge-muted',
      desc: '트레이드 및 바이아웃 주요 기간이 종료되었습니다. 차기 오프시즌(6월 25일)에 시장이 재개장됩니다.',
    };
  }
  return {
    label: `데드라인 D-${Math.max(0, daysLeft)} · 탐색 구간`,
    badgeClass: 'badge-sky',
    desc: '정규시즌 트레이드 탐색 기간입니다. 트레이드 블록을 관리하거나 워룸 전화 탐색으로 AI 오퍼를 끌어올 수 있습니다.',
  };
}

function urgencyBadge(urgency: 'breaking' | 'hot' | 'buzz'): { label: string; cls: string } {
  if (urgency === 'breaking') return { label: '속보 BREAKING', cls: 'badge-red' };
  if (urgency === 'hot') return { label: '유력 HOT', cls: 'badge-amber' };
  return { label: '루머 BUZZ', cls: 'badge-sky' };
}

export function WarRoomPanel({
  onSwitchSubTab,
}: {
  onSwitchSubTab: (tab: 'machine' | 'waivers' | 'buyout' | 'block') => void;
}) {
  const {
    teams,
    userTeamId,
    cba,
    season,
    currentDate,
    seasonStartYear,
    inbox,
    deadlineMarket,
    userTradeBlockIds,
    requestWarRoomOffers,
    acceptIncomingTradeOffer,
    rejectIncomingTradeOffer,
    openCounterOfferInMachine,
    openTradeWithTeam,
    simToTradeDeadline,
    openPlayerProfile,
  } = useGameStore();

  const userTeam = teams.find((t) => t.id === userTeamId);
  const teamsMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const market = useMemo(
    () =>
      deadlineMarket ??
      createInitialDeadlineMarketState(teams, userTeamId, season, currentDate, seasonStartYear),
    [deadlineMarket, teams, userTeamId, season, currentDate, seasonStartYear]
  );

  if (!userTeam) return null;

  const deadlineDate = getTradeDeadlineDate(seasonStartYear);
  const daysLeft = getDaysUntilDeadline(currentDate, seasonStartYear);
  const stage = stageMeta(market.warRoomStage, daysLeft);
  const isTradeOpen = currentDate <= deadlineDate || currentDate >= `${seasonStartYear + 1}-06-25`;

  const pendingOffers = inbox.filter((m) => m.tradeOffer && m.tradeOffer.status === 'pending');
  const activeWaivers = market.waiverWire.filter((w) => w.status === 'on_waivers');
  const availableBuyouts = market.buyoutMarket.filter((b) => b.status === 'available');

  const priorityOrder =
    market.waiverPriorityOrder.length === teams.length
      ? market.waiverPriorityOrder
      : computeWaiverPriorityOrder(teams);
  const userWaiverRank = getTeamWaiverPriorityRank(priorityOrder, userTeam.id);

  const isOverFirstApron = userTeam.payroll >= cba.firstApron;
  const isOverSecondApron = userTeam.payroll >= cba.secondApron;

  const buyersCount = teams.filter((t) => getTeamLiveStance(t, teams) === 'Buyer').length;
  const sellersCount = teams.filter((t) => getTeamLiveStance(t, teams) === 'Seller').length;
  const watchersCount = teams.length - buyersCount - sellersCount;

  const myBlockPlayers = userTeam.players.filter((p) => userTradeBlockIds.includes(p.id));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top 4 KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">데드라인 워룸 상태</div>
          <div className="kpi-value font-mono" style={{ fontSize: 20 }}>
            {daysLeft >= 0 ? `D-${daysLeft}` : '마감됨'}
          </div>
          <div className="kpi-sub">
            <span className={`badge ${stage.badgeClass}`}>{stage.label}</span>
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">도착한 긴급 오퍼</div>
          <div className="kpi-value font-mono" style={{ color: pendingOffers.length > 0 ? '#fdb927' : undefined }}>
            {pendingOffers.length}건
          </div>
          <div className="kpi-sub">마감일 {deadlineDate} · 즉시 수락/역제안</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">웨이버 우선권 · 공시</div>
          <div className="kpi-value font-mono">
            #{userWaiverRank} <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>/ 30</span>
          </div>
          <div className="kpi-sub">
            현재 48h 웨이버 {activeWaivers.length}명 · 바이아웃 {availableBuyouts.length}명
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">바이아웃 에이프런 자격</div>
          <div
            className="kpi-value"
            style={{
              fontSize: 16,
              color: isOverFirstApron ? '#f87171' : '#4ade80',
            }}
          >
            {isOverSecondApron
              ? '2nd Apron 제한'
              : isOverFirstApron
                ? '1st Apron 제한'
                : '전원 영입 가능'}
          </div>
          <div className="kpi-sub">
            {isOverFirstApron
              ? `직전 연봉 > ${formatMillions(cba.nonTaxMle)} 영입 불가`
              : `1st Apron(${formatMillions(cba.firstApron)}) 미만 자유 영입`}
          </div>
        </div>
      </div>

      {/* War Room Command Banner */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Flame size={17} color="#e8174b" />
            <h2 className="panel-title">2026-27 NBA 트레이드 데드라인 워룸 (War Room)</h2>
            <span className={`badge ${stage.badgeClass}`}>{stage.label}</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="btn-warroom-ping"
              className="btn btn-sm btn-primary"
              disabled={!isTradeOpen}
              onClick={requestWarRoomOffers}
            >
              <PhoneCall size={13} />
              긴급 전화 돌리기 (오퍼 탐색)
            </button>
            {daysLeft > 2 && (
              <button
                id="btn-jump-warroom"
                className="btn btn-sm btn-sky"
                onClick={() => simToTradeDeadline('warroom')}
              >
                <FastForward size={13} />
                데드라인 워룸(D-2) 이동
              </button>
            )}
            {currentDate <= deadlineDate && (
              <button
                id="btn-jump-buyout"
                className="btn btn-sm"
                onClick={() => simToTradeDeadline('buyout')}
              >
                <Briefcase size={13} />
                바이아웃 시즌 이동
              </button>
            )}
          </div>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>{stage.desc}</div>
          <div className="warroom-stance-strip">
            <div className="warroom-stance-chip buyer">
              <strong>Buyer (매수)</strong> · {buyersCount}구단
            </div>
            <div className="warroom-stance-chip watcher">
              <strong>Watcher (관망)</strong> · {watchersCount}구단
            </div>
            <div className="warroom-stance-chip seller">
              <strong>Seller (매각)</strong> · {sellersCount}구단
            </div>
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn btn-sm" onClick={() => onSwitchSubTab('waivers')}>
                <ShieldAlert size={13} />
                웨이버 와이어 ({activeWaivers.length})
              </button>
              <button className="btn btn-sm" onClick={() => onSwitchSubTab('buyout')}>
                <UserCheck size={13} />
                바이아웃 마켓 ({availableBuyouts.length})
              </button>
              <button className="btn btn-sm" onClick={() => onSwitchSubTab('machine')}>
                <ArrowLeftRight size={13} />
                직접 트레이드 머신
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Phase 13B: Mid-Season Market Shifts & Fire-Sale Radar inside War Room */}
      {(market.marketShifts?.length ?? 0) > 0 && (
        <div
          id="warroom-market-shifts"
          className="panel"
          style={{ borderColor: 'rgba(232, 23, 75, 0.58)' }}
        >
          <div
            className="panel-header"
            style={{
              background: 'linear-gradient(135deg, rgba(232, 23, 75, 0.16), rgba(253, 185, 39, 0.08))',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <h3 className="panel-title">
              <Radio size={15} color="#e8174b" />
              실시간 AI 구단 노선 급변 · 파이어세일 속보 ({market.marketShifts!.length}건)
            </h3>
            <span className="badge badge-red">
              🔥 파이어세일 구단 협상 할인 (-7%) 실시간 적용 중
            </span>
          </div>
          <div className="panel-body">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 10 }}>
              {market.marketShifts!.slice(0, 4).map((s) => {
                const isFire = s.type === 'fire_sale' || s.type === 'injury_retool';
                const isSurge = s.type === 'buyer_surge';
                return (
                  <div
                    key={s.id}
                    className="settings-card"
                    style={{
                      padding: '10px 12px',
                      borderColor: isFire ? 'rgba(232, 23, 75, 0.65)' : isSurge ? 'rgba(74, 222, 128, 0.48)' : 'rgba(253, 185, 39, 0.45)',
                      background: 'rgba(15, 23, 42, 0.82)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span className={`badge ${isFire ? 'badge-red' : isSurge ? 'badge-green' : 'badge-amber'}`}>
                          {s.prevStance} → {s.newStance}
                        </span>
                        <strong style={{ fontSize: 12.5 }}>{s.teamAbbr} · GM {s.gmName}</strong>
                      </div>
                      <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {s.date}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, fontWeight: 700, color: isFire ? '#fda4af' : '#f8fafc' }}>
                      {s.headline}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{s.triggerReason}</div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                        {s.featuredPlayers.slice(0, 2).map((fp) => (
                          <button
                            key={fp.playerId}
                            type="button"
                            className="badge badge-sky"
                            style={{ cursor: 'pointer', border: 'none', fontSize: 10 }}
                            onClick={() => openPlayerProfile(fp.playerId)}
                          >
                            {fp.name} ({fp.ovr})
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        onClick={() => openTradeWithTeam(s.teamId)}
                      >
                        <ArrowLeftRight size={11} />
                        즉시 협상
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Main 2-Column War Room Workspace: Incoming Offers + Live Insider Rumor Feed */}
      <div className="dev-two-col">
        {/* Left: Urgent Incoming Trade Offers Desk */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <PhoneCall size={15} color="#fdb927" />
              도착한 긴급 트레이드 오퍼 ({pendingOffers.length}건)
            </h3>
            {myBlockPlayers.length > 0 && (
              <span className="badge badge-sky">블록 등록 {myBlockPlayers.length}명</span>
            )}
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {pendingOffers.length === 0 ? (
              <div className="warroom-empty">
                <div style={{ fontWeight: 700, marginBottom: 6 }}>현재 대기 중인 라이벌 구단 오퍼가 없습니다.</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                  상단 <strong>[긴급 전화 돌리기]</strong> 버튼을 누르거나, 로스터에서 선수를 트레이드 블록에 등록하면
                  CBA 규정에 맞는 공식 오퍼가 즉시 도착합니다.
                </div>
                <div style={{ display: 'flex', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    className="btn btn-sm btn-primary"
                    disabled={!isTradeOpen}
                    onClick={requestWarRoomOffers}
                  >
                    <PhoneCall size={13} />
                    지금 오퍼 탐색하기
                  </button>
                  <button className="btn btn-sm" onClick={() => onSwitchSubTab('block')}>
                    트레이드 블록 보기
                  </button>
                </div>
              </div>
            ) : (
              pendingOffers.map((msg) => {
                const offer = msg.tradeOffer!;
                const aiTeam = teamsMap.get(offer.proposingTeamId);
                const incomingPlayers = offer.proposal.playerTransfers
                  .filter((tr) => tr.toTeamId === userTeam.id)
                  .map((tr) => teamsMap.get(tr.fromTeamId)?.players.find((p) => p.id === tr.playerId))
                  .filter(Boolean);
                const outgoingPlayers = offer.proposal.playerTransfers
                  .filter((tr) => tr.fromTeamId === userTeam.id)
                  .map((tr) => userTeam.players.find((p) => p.id === tr.playerId))
                  .filter(Boolean);
                const incomingPicks = offer.proposal.pickTransfers.filter((pk) => pk.toTeamId === userTeam.id);
                const outgoingPicks = offer.proposal.pickTransfers.filter((pk) => pk.fromTeamId === userTeam.id);

                return (
                  <div key={msg.id} className="warroom-offer-card">
                    <div className="warroom-offer-head">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span
                          className="team-monogram"
                          style={{
                            width: 26,
                            height: 26,
                            fontSize: 10.5,
                            background: aiTeam?.colors.primary ?? '#334155',
                          }}
                        >
                          {offer.proposingTeamAbbr}
                        </span>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13 }}>
                            {aiTeam?.name ?? offer.proposingTeamAbbr} · GM {offer.proposingGmName}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{offer.reason}</div>
                        </div>
                      </div>
                      <span className="badge badge-amber">만료 {offer.expiresDate}</span>
                    </div>

                    <div className="warroom-offer-grid">
                      <div className="warroom-offer-side in">
                        <div className="warroom-offer-side-label">내 팀 영입 (IN)</div>
                        {incomingPlayers.map((p) => (
                          <div key={p!.id} className="warroom-asset-row">
                            <button className="player-link" onClick={() => openPlayerProfile(p!.id)}>
                              {p!.name}
                            </button>
                            <span className={`ovr-pill ovr-${getOvrTier(p!.ovr)}`}>{p!.ovr}</span>
                            <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {formatMillions(p!.salary)}
                            </span>
                          </div>
                        ))}
                        {incomingPicks.map((pk, idx) => (
                          <div key={`in-pk-${idx}`} style={{ fontSize: 12, color: '#fde68a' }}>
                            🎟 {formatPickTransferLabel(pk)}
                          </div>
                        ))}
                      </div>

                      <div className="warroom-offer-side out">
                        <div className="warroom-offer-side-label">내 팀 방출 (OUT)</div>
                        {outgoingPlayers.map((p) => (
                          <div key={p!.id} className="warroom-asset-row">
                            <button className="player-link" onClick={() => openPlayerProfile(p!.id)}>
                              {p!.name}
                            </button>
                            <span className={`ovr-pill ovr-${getOvrTier(p!.ovr)}`}>{p!.ovr}</span>
                            <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {formatMillions(p!.salary)}
                            </span>
                          </div>
                        ))}
                        {outgoingPicks.map((pk, idx) => (
                          <div key={`out-pk-${idx}`} style={{ fontSize: 12, color: '#fca5a5' }}>
                            🎟 {formatPickTransferLabel(pk)}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={() => acceptIncomingTradeOffer(msg.id)}
                      >
                        <CheckCircle2 size={13} />
                        오퍼 즉시 수락
                      </button>
                      <button
                        className="btn btn-sm btn-sky"
                        onClick={() => openCounterOfferInMachine(msg.id)}
                      >
                        <ArrowLeftRight size={13} />
                        역제안 수정
                      </button>
                      <button
                        className="btn btn-sm"
                        onClick={() => rejectIncomingTradeOffer(msg.id)}
                      >
                        <XCircle size={13} />
                        거절
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Live Insider Deadline Rumor Wire */}
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Radio size={15} color="#38bdf8" />
              실시간 데드라인 인사이더 루머 피드
            </h3>
            <span className="badge badge-sky">LIVE WIRE</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {market.rumors.map((r) => {
              const u = urgencyBadge(r.urgency);
              return (
                <div key={r.id} className="warroom-rumor-card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span className={`badge ${u.cls}`}>{u.label}</span>
                      <span style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--accent-sky)' }}>{r.reporter}</span>
                    </div>
                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      {r.date}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 13, marginTop: 4 }}>{r.headline}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5, marginTop: 3 }}>
                    {r.detail}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function WaiverWirePanel() {
  const {
    teams,
    userTeamId,
    cba,
    season,
    currentDate,
    seasonStartYear,
    deadlineMarket,
    leagueSettings,
    toggleWaiverClaim,
    negotiatePlayerBuyout,
    openNegotiationDialogue,
    advanceDays,
    openPlayerProfile,
  } = useGameStore();

  const userTeam = teams.find((t) => t.id === userTeamId);
  const teamsMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const market = useMemo(
    () =>
      deadlineMarket ??
      createInitialDeadlineMarketState(teams, userTeamId, season, currentDate, seasonStartYear),
    [deadlineMarket, teams, userTeamId, season, currentDate, seasonStartYear]
  );

  if (!userTeam) return null;

  const priorityOrder =
    market.waiverPriorityOrder.length === teams.length
      ? market.waiverPriorityOrder
      : computeWaiverPriorityOrder(teams);
  const userRank = getTeamWaiverPriorityRank(priorityOrder, userTeam.id);

  const activeWaivers = market.waiverWire.filter((w) => w.status === 'on_waivers');
  const resolvedWaivers = market.waiverWire.filter((w) => w.status !== 'on_waivers').slice(0, 12);

  const buyoutEligibleOwnPlayers = userTeam.players
    .filter((p) => !p.isTwoWay && (p.isExpiring || p.salary >= 6_000_000))
    .sort((a, b) => Number(b.isExpiring) - Number(a.isExpiring) || a.ovr - b.ovr);

  const capSpace = Math.max(0, cba.salaryCap - userTeam.payroll);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Priority & CBA Waiver Rule Strip */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <ShieldAlert size={16} color="#fdb927" />
            <h2 className="panel-title">48시간 웨이버 와이어 (역성적 우선권 클레임)</h2>
            <span className="badge badge-sky">내 팀 우선권 #{userRank} / 30</span>
            <span className="badge badge-muted">캡 스페이스 {formatMillions(capSpace)}</span>
          </div>
          {activeWaivers.length > 0 && (
            <button
              id="btn-advance-waiver-48h"
              className="btn btn-sm btn-primary"
              onClick={() => advanceDays(2)}
            >
              <Clock size={13} />
              +2일 진행 (48시간 웨이버 판정)
            </button>
          )}
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
            정규시즌 중 웨이브된 표준 계약 선수는 <strong>48시간(2일)</strong> 동안 웨이버 와이어에 공시됩니다.
            복수 구단이 클레임을 제출하면 <strong>리그 역성적 최우선 구단</strong>이 원계약 그대로 승계하며(원소속 구단 데드캡 절감),
            클레임이 없으면 웨이버를 통과해 바이아웃 마켓 또는 일반 FA로 전환됩니다.
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 600 }}>현재 클레임 최우선 TOP 5:</span>
            {priorityOrder.slice(0, 5).map((tid, idx) => {
              const t = teamsMap.get(tid);
              return (
                <span
                  key={tid}
                  className={`badge ${tid === userTeam.id ? 'badge-amber' : 'badge-muted'}`}
                  style={{ fontSize: 11 }}
                >
                  #{idx + 1} {t?.abbr ?? tid} ({t?.wins ?? 0}승 {t?.losses ?? 0}패)
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active 48h Waiver Wire Table */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Gavel size={15} color="#38bdf8" />
            현재 공시 중인 웨이버 선수 ({activeWaivers.length}명)
          </h3>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>선수</th>
                <th>포지션 / 나이</th>
                <th>OVR</th>
                <th>원소속</th>
                <th>원계약 연봉</th>
                <th>사유 · 만료일</th>
                <th>CBA 흡수 판정</th>
                <th style={{ textAlign: 'right' }}>클레임</th>
              </tr>
            </thead>
            <tbody>
              {activeWaivers.map((entry) => {
                const check = canClaimWaiverPlayer(userTeam, entry, cba, currentDate, seasonStartYear);
                const userClaimed = entry.claimTeamIds.includes(userTeam.id);
                return (
                  <tr key={entry.id}>
                    <td>
                      <button className="player-link" onClick={() => openPlayerProfile(entry.player.id)}>
                        {entry.player.name}
                      </button>
                    </td>
                    <td>
                      {entry.player.pos} · {entry.player.age}세
                    </td>
                    <td>
                      <span className={`ovr-pill ovr-${getOvrTier(entry.player.ovr)}`}>{entry.player.ovr}</span>
                    </td>
                    <td>
                      <span className="badge badge-muted">{entry.waivedByAbbr}</span>
                    </td>
                    <td className="font-mono">{formatMoney(entry.originalSalary)}</td>
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                        <span
                          className={`badge ${entry.reason === 'buyout_waived' ? 'badge-amber' : 'badge-sky'}`}
                          style={{ width: 'fit-content' }}
                        >
                          {entry.reason === 'buyout_waived' ? '바이아웃 웨이브' : '일반 웨이브'}
                        </span>
                        <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          만료 {entry.expiresDate}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ fontSize: 12, color: check.eligible ? '#4ade80' : '#f87171', fontWeight: 600 }}>
                        {check.method}
                      </div>
                      {!check.eligible && check.reason && (
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', maxWidth: 230 }}>{check.reason}</div>
                      )}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className={`btn btn-sm ${userClaimed ? 'btn-amber' : check.eligible ? 'btn-primary' : ''}`}
                        disabled={!userClaimed && !check.eligible}
                        onClick={() => toggleWaiverClaim(entry.id)}
                      >
                        {userClaimed ? '클레임 취소' : '클레임 신청'}
                      </button>
                    </td>
                  </tr>
                );
              })}
              {activeWaivers.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                    현재 48시간 웨이버에 공시된 선수가 없습니다. 정규시즌을 진행하거나 아래에서 자팀 베테랑 바이아웃을
                    협상하면 웨이버 공시가 시작됩니다.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom 2-Column: Negotiate Own Buyout + Recent Resolved Waiver Wire */}
      <div className="dev-two-col">
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Briefcase size={15} color="#e8174b" />
              내 로스터 베테랑 바이아웃 협상 ({buyoutEligibleOwnPlayers.length}명)
            </h3>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
              만기 계약 또는 고연봉($6M+) 베테랑과 바이아웃에 합의하면 일반 웨이브 대비 <strong>데드캡 15%~24%를 절감</strong>하고
              로스터 슬롯을 확보할 수 있습니다.
            </div>
            {buyoutEligibleOwnPlayers.slice(0, 6).map((p) => (
              <div key={p.id} className="dev-gleague-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button className="player-link" onClick={() => openPlayerProfile(p.id)}>
                    {p.name}
                  </button>
                  <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {p.pos} · {p.age}세 · {formatMillions(p.salary)}
                  </span>
                  {p.isExpiring && <span className="badge badge-amber">만기</span>}
                </div>
                <button
                  id={`btn-buyout-own-${p.id}`}
                  className="btn btn-sm"
                  onClick={() => {
                    if (leagueSettings.quickAutoNegotiation) {
                      void negotiatePlayerBuyout(p.id);
                    } else {
                      openNegotiationDialogue({
                        domain: 'buyout',
                        mode: 'own_waive',
                        targetId: p.id,
                        initialGivebackPct: 20,
                      });
                    }
                  }}
                >
                  {leagueSettings.quickAutoNegotiation ? '바이아웃 합의' : '💬 바이아웃 협상실'}
                </button>
              </div>
            ))}
            {buyoutEligibleOwnPlayers.length === 0 && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12 }}>
                현재 바이아웃 협상 대상(만기 계약 또는 $6M 이상) 선수가 없습니다.
              </div>
            )}
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Clock size={15} color="#38bdf8" />
              최근 웨이버 판정 기록 ({resolvedWaivers.length}건)
            </h3>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {resolvedWaivers.length === 0 ? (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12 }}>
                아직 48시간 웨이버 판정이 완료된 선수가 없습니다.
              </div>
            ) : (
              resolvedWaivers.map((w) => {
                const claimer = w.claimedByTeamId ? teamsMap.get(w.claimedByTeamId) : null;
                return (
                  <div key={w.id} className="dev-gleague-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 12.5 }}>{w.player.name}</strong>
                      <span className={`ovr-pill ovr-${getOvrTier(w.player.ovr)}`}>{w.player.ovr}</span>
                      <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {w.waivedByAbbr} · {formatMillions(w.originalSalary)}
                      </span>
                    </div>
                    <span className={`badge ${w.status === 'claimed' ? 'badge-green' : 'badge-muted'}`}>
                      {w.status === 'claimed'
                        ? `${claimer?.abbr ?? w.claimedByTeamId} 클레임`
                        : '웨이버 통과 (FA/바이아웃)'}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function BuyoutMarketPanel() {
  const {
    teams,
    userTeamId,
    cba,
    season,
    currentDate,
    seasonStartYear,
    deadlineMarket,
    leagueSettings,
    signBuyoutPlayer,
    openNegotiationDialogue,
    simToTradeDeadline,
    openPlayerProfile,
  } = useGameStore();

  const userTeam = teams.find((t) => t.id === userTeamId);
  const teamsMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const market = useMemo(
    () =>
      deadlineMarket ??
      createInitialDeadlineMarketState(teams, userTeamId, season, currentDate, seasonStartYear),
    [deadlineMarket, teams, userTeamId, season, currentDate, seasonStartYear]
  );

  if (!userTeam) return null;

  const isOverFirstApron = userTeam.payroll >= cba.firstApron;
  const isOverSecondApron = userTeam.payroll >= cba.secondApron;
  const deadlineDate = getTradeDeadlineDate(seasonStartYear);

  const availableBuyouts = market.buyoutMarket.filter((b) => b.status === 'available');
  const signedBuyouts = market.buyoutMarket.filter((b) => b.status === 'signed');
  const stdCount = userTeam.players.filter((p) => !p.isTwoWay).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 2026-27 CBA Apron Buyout Rule Status Banner */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <Sparkles size={16} color="#fdb927" />
            <h2 className="panel-title">포스트 데드라인 바이아웃 마켓 (2026-27 CBA 에이프런 규정)</h2>
            <span className={`badge ${isOverFirstApron ? 'badge-red' : 'badge-green'}`}>
              {isOverSecondApron
                ? '2nd Apron 초과 · 제한 적용'
                : isOverFirstApron
                  ? '1st Apron 초과 · 제한 적용'
                  : '1st Apron 미만 · 전원 영입 가능'}
            </span>
          </div>
          {currentDate <= deadlineDate && (
            <button
              id="btn-buyout-jump-season"
              className="btn btn-sm btn-primary"
              onClick={() => simToTradeDeadline('buyout')}
            >
              <FastForward size={13} />
              바이아웃 시즌(2/6) 바로 이동
            </button>
          )}
        </div>
        <div className="panel-body">
          <div className={`warroom-apron-banner ${isOverFirstApron ? 'restricted' : 'open'}`}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
              {isOverFirstApron ? (
                <AlertTriangle size={18} color="#f87171" style={{ flexShrink: 0, marginTop: 2 }} />
              ) : (
                <CheckCircle2 size={18} color="#4ade80" style={{ flexShrink: 0, marginTop: 2 }} />
              )}
              <div style={{ fontSize: 12.5, lineHeight: 1.55 }}>
                <div style={{ fontWeight: 700, marginBottom: 3 }}>
                  {userTeam.name} 페이롤: <span className="font-mono">{formatMillions(userTeam.payroll)}</span> · 1st Apron:{' '}
                  <span className="font-mono">{formatMillions(cba.firstApron)}</span> · Non-Tax MLE 기준선:{' '}
                  <span className="font-mono">{formatMillions(cba.nonTaxMle)}</span> · 로스터 {stdCount}/15
                </div>
                <div style={{ color: 'var(--text-secondary)' }}>
                  {isOverFirstApron
                    ? `⚠️ 현행 NBA CBA 규정에 따라 1st/2nd Apron 초과 구단은 직전 연봉이 Non-Tax MLE(${formatMillions(cba.nonTaxMle)})를 초과했던 바이아웃 선수를 영입할 수 없습니다. 직전 연봉이 기준선 이하인 베테랑만 영입 가능합니다.`
                    : `✅ 귀 구단은 1st Apron 미만으로, 직전 연봉 규모와 무관하게 모든 바이아웃 마켓 베테랑을 일할 베테랑 미니멈 계약으로 영입할 수 있습니다.`}
                  {' '}플레이오프 로스터 등록 마감일: <strong>{market.buyoutEligibilityDate} (3월 1일)</strong>.
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Available Buyout Candidates Grid */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <UserCheck size={15} color="#38bdf8" />
            영입 가능한 바이아웃 베테랑 ({availableBuyouts.length}명)
          </h3>
        </div>
        <div className="panel-body">
          {availableBuyouts.length === 0 ? (
            <div className="warroom-empty">
              <div style={{ fontWeight: 700, marginBottom: 6 }}>
                {currentDate <= deadlineDate
                  ? `트레이드 데드라인(${deadlineDate}) 이후 본격적인 바이아웃 마켓이 개장합니다.`
                  : '현재 영입 가능한 바이아웃 마켓 베테랑이 모두 계약되었거나 대기 중입니다.'}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
                데드라인이 종료되면 리빌딩 셀러 구단들이 고연봉 만기 베테랑들과 바이아웃에 합의해 시장에 매물이 대거 합류합니다.
              </div>
              {currentDate <= deadlineDate && (
                <button className="btn btn-sm btn-primary" onClick={() => simToTradeDeadline('buyout')}>
                  <FastForward size={13} />
                  바이아웃 시즌(2/6)으로 이동하기
                </button>
              )}
            </div>
          ) : (
            <div className="buyout-card-grid">
              {availableBuyouts.map((cand) => {
                const check = canSignBuyoutPlayer(userTeam, cand, cba, currentDate, seasonStartYear);
                const overMle = cand.previousSalary > cba.nonTaxMle;
                const interestTeams = cand.interestTeamIds
                  .map((tid) => teamsMap.get(tid))
                  .filter((t): t is Team => Boolean(t));

                return (
                  <div
                    key={cand.id}
                    className={`buyout-card ${check.apronBlocked ? 'apron-blocked' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="player-link"
                            style={{ fontSize: 14.5, fontWeight: 800 }}
                            onClick={() => openPlayerProfile(cand.player.id)}
                          >
                            {cand.player.name}
                          </button>
                          <span className={`ovr-pill ovr-${getOvrTier(cand.player.ovr)}`}>{cand.player.ovr}</span>
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                          {cand.player.pos} · {cand.player.age}세 · 전 소속 {cand.prevTeamAbbr} ({cand.buyoutDate})
                        </div>
                      </div>
                      <span className={`badge ${cand.playoffEligible ? 'badge-green' : 'badge-muted'}`}>
                        {cand.playoffEligible ? 'PO 출전 가능' : 'PO 불가 (3/1 이후)'}
                      </span>
                    </div>

                    <div className="buyout-meta-grid">
                      <div>
                        <div className="buyout-meta-label">직전 연봉 (CBA 기준)</div>
                        <div className="font-mono" style={{ fontWeight: 700, color: overMle ? '#fbbf24' : '#4ade80' }}>
                          {formatMillions(cand.previousSalary)}
                        </div>
                      </div>
                      <div>
                        <div className="buyout-meta-label">영입 비용 (일할 미니멈)</div>
                        <div className="font-mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                          {formatMillions(check.proratedSalary)}
                        </div>
                      </div>
                      <div>
                        <div className="buyout-meta-label">바이아웃 반납액</div>
                        <div className="font-mono" style={{ fontWeight: 600 }}>
                          -{formatMillions(cand.forgivenAmount)}
                        </div>
                      </div>
                      <div>
                        <div className="buyout-meta-label">에이프런 규정 등급</div>
                        <span className={`badge ${overMle ? 'badge-red' : 'badge-green'}`} style={{ fontSize: 10.5 }}>
                          {overMle ? '> MLE (에이프런 제한)' : '≤ MLE (전 구단 가능)'}
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap', fontSize: 11.5 }}>
                      <span style={{ color: 'var(--text-muted)' }}>경쟁 구단:</span>
                      {interestTeams.length > 0 ? (
                        interestTeams.map((t) => (
                          <span key={t.id} className="badge badge-muted" style={{ fontSize: 10.5 }}>
                            {t.abbr}
                          </span>
                        ))
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>관심 탐색 중</span>
                      )}
                    </div>

                    {!check.eligible && check.reason && (
                      <div className="buyout-block-reason">{check.reason}</div>
                    )}

                    <div style={{ marginTop: 'auto', paddingTop: 4 }}>
                      <button
                        id={`btn-sign-buyout-${cand.id}`}
                        className={`btn btn-sm ${check.eligible ? 'btn-primary' : ''}`}
                        style={{ width: '100%', justifyContent: 'center' }}
                        disabled={!check.eligible}
                        onClick={() => {
                          if (leagueSettings.quickAutoNegotiation) {
                            void signBuyoutPlayer(cand.id);
                          } else {
                            openNegotiationDialogue({
                              domain: 'buyout',
                              mode: 'market_sign',
                              targetId: cand.id,
                              initialRolePromise: cand.player.ovr >= 78 ? 'sixth_man' : 'rotation',
                            });
                          }
                        }}
                      >
                        {check.eligible
                          ? leagueSettings.quickAutoNegotiation
                            ? `🏆 바이아웃 영입 (${formatMillions(check.proratedSalary)})`
                            : `💬 바이아웃 영입 면담 (${formatMillions(check.proratedSalary)})`
                          : check.apronBlocked
                            ? '⛔ CBA 에이프런 영입 불가'
                            : '영입 불가'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Signed Buyouts Tracker */}
      {signedBuyouts.length > 0 && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">완료된 바이아웃 영입 ({signedBuyouts.length}건)</h3>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {signedBuyouts.map((b) => {
              const dest = b.signedByTeamId ? teamsMap.get(b.signedByTeamId) : null;
              return (
                <div key={b.id} className="dev-gleague-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{b.player.name}</strong>
                    <span className={`ovr-pill ovr-${getOvrTier(b.player.ovr)}`}>{b.player.ovr}</span>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {b.prevTeamAbbr} 바이아웃 (직전 {formatMillions(b.previousSalary)})
                    </span>
                  </div>
                  <span className="badge badge-green">
                    {dest?.abbr ?? b.signedByTeamId} 계약 완료 ({b.signedDate})
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
