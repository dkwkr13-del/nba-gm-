import { useMemo, useState } from 'react';
import { ArrowLeftRight, ArrowRight, CheckCheck, CheckCircle2, Mail, Sliders, XCircle } from 'lucide-react';
import {
  validateMultiTeamTradeCBA,
} from '../../state/facades/cbaFacade';
import { type ActiveTab, useGameStore } from '../../state/gameStore';
import type { InboxCategory, Player } from '../../types/game';
import { formatMillions, getOvrTier } from '../../utils/format';

type FilterId = 'all' | 'unread' | 'front' | 'basketball' | 'market' | 'media';

const CATEGORY_META: Record<InboxCategory, { label: string; badge: string }> = {
  owner: { label: '구단주', badge: 'badge-amber' },
  assistant: { label: '보좌관', badge: 'badge-sky' },
  coach: { label: '코칭', badge: 'badge-green' },
  medical: { label: '메디컬', badge: 'badge-red' },
  scouting: { label: '트레이드·스카우트', badge: 'badge-sky' },
  media: { label: '미디어·리그', badge: 'badge-muted' },
};

export function InboxTab() {
  const {
    inbox,
    selectedMessageId,
    teams,
    userTeamId,
    cba,
    currentDate,
    seasonStartYear,
    leagueSettings,
    markMessageRead,
    markAllMessagesRead,
    resolveInboxAction,
    openNegotiationDialogue,
    applyInboxTactics,
    acceptIncomingTradeOffer,
    rejectIncomingTradeOffer,
    openCounterOfferInMachine,
    openPlayerProfile,
    setActiveTab,
  } = useGameStore();

  const [filter, setFilter] = useState<FilterId>('all');
  const team = teams.find((t) => t.id === userTeamId);

  const filtered = useMemo(() => {
    return inbox.filter((m) => {
      if (filter === 'all') return true;
      if (filter === 'unread') return !m.read || m.requiresAction;
      if (filter === 'front') return m.category === 'owner' || m.category === 'assistant';
      if (filter === 'basketball') return m.category === 'coach' || m.category === 'medical';
      if (filter === 'market') return m.category === 'scouting';
      if (filter === 'media') return m.category === 'media';
      return true;
    });
  }, [inbox, filter]);

  const activeMsg =
    filtered.find((m) => m.id === selectedMessageId) ??
    inbox.find((m) => m.id === selectedMessageId) ??
    filtered[0] ??
    null;

  const relatedPlayer =
    activeMsg?.targetPlayerId && team
      ? team.players.find((p) => p.id === activeMsg.targetPlayerId)
      : null;

  const unreadTotal = inbox.filter((m) => !m.read).length;
  const actionTotal = inbox.filter((m) => m.requiresAction).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Filter Header */}
      <div className="panel">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <h2 className="panel-title">
              <Mail size={17} color="#38bdf8" />
              구단 소식함 (INBOX)
            </h2>
            <span className="badge badge-sky">미열람 {unreadTotal}</span>
            {actionTotal > 0 && <span className="badge badge-amber">답변 필요 {actionTotal}</span>}
          </div>

          <button id="btn-mark-all-read" className="btn btn-sm" onClick={markAllMessagesRead}>
            <CheckCheck size={13} />
            모두 읽음 처리
          </button>
        </div>

        <div className="panel-body" style={{ padding: '10px 16px' }}>
          <div className="filter-group" style={{ flexWrap: 'wrap' }}>
            {(
              [
                { id: 'all', label: `전체 (${inbox.length})` },
                { id: 'unread', label: `미열람·답변 (${inbox.filter((m) => !m.read || m.requiresAction).length})` },
                { id: 'front', label: '구단주·보좌관' },
                { id: 'basketball', label: '코칭·메디컬' },
                { id: 'market', label: '트레이드·스카우트' },
                { id: 'media', label: '미디어·리그' },
              ] as { id: FilterId; label: string }[]
            ).map((f) => (
              <button
                key={f.id}
                className={`filter-btn ${filter === f.id ? 'active' : ''}`}
                style={{ height: 30, padding: '0 11px', fontSize: 12 }}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Split Pane Inbox */}
      <div className="inbox-split">
        {/* Left: Message List */}
        <div className="panel" style={{ maxHeight: 620, display: 'flex', flexDirection: 'column' }}>
          <div style={{ overflowY: 'auto', flex: 1 }}>
            {filtered.length === 0 ? (
              <div style={{ padding: 28, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                표시할 소식이 없습니다.
              </div>
            ) : (
              filtered.map((m) => {
                const meta = CATEGORY_META[m.category];
                const isSelected = activeMsg?.id === m.id;
                return (
                  <button
                    key={m.id}
                    id={`inbox-item-${m.id}`}
                    className={`inbox-list-item ${isSelected ? 'selected' : ''} ${!m.read ? 'unread' : ''}`}
                    onClick={() => markMessageRead(m.id)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {!m.read && <span className="unread-dot" />}
                        <span className={`badge ${meta.badge}`}>{meta.label}</span>
                        {m.requiresAction && <span className="badge badge-amber">답변 필요</span>}
                      </div>
                      <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {m.date}
                      </span>
                    </div>
                    <div className="truncate-line" style={{ fontSize: 13, fontWeight: m.read ? 500 : 700, textAlign: 'left' }}>
                      {m.subject}
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'left', marginTop: 2 }}>
                      {m.senderName} · {m.senderRole}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Message Reader */}
        <div className="panel" style={{ minHeight: 460 }}>
          {activeMsg ? (
            <>
              <div className="panel-header" style={{ flexDirection: 'column', alignItems: 'flex-start', gap: 6 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span className={`badge ${CATEGORY_META[activeMsg.category].badge}`}>
                      {CATEGORY_META[activeMsg.category].label}
                    </span>
                    <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {activeMsg.senderName} ({activeMsg.senderRole})
                    </span>
                  </div>
                  <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {activeMsg.date}
                  </span>
                </div>
                <h3 className="panel-title" style={{ fontSize: 22, textTransform: 'none' }}>
                  {activeMsg.subject}
                </h3>
              </div>

              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div style={{ whiteSpace: 'pre-line', fontSize: 14, lineHeight: 1.72, color: 'var(--text-primary)' }}>
                  {activeMsg.body}
                </div>

                {relatedPlayer && (
                  <div
                    style={{
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>관련 선수</div>
                      <strong>
                        {relatedPlayer.name} ({relatedPlayer.pos}, {relatedPlayer.age}세)
                      </strong>
                    </div>
                    <span className="badge badge-sky">현재 OVR {relatedPlayer.ovr}</span>
                  </div>
                )}

                {/* Decision Choices */}
                {activeMsg.choices && activeMsg.choices.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      단장 의사결정 선택지
                    </div>
                    {activeMsg.requiresAction ? (
                      !leagueSettings.quickAutoNegotiation ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          <button
                            id="btn-inbox-open-dialogue"
                            type="button"
                            className="btn btn-primary"
                            style={{ justifyContent: 'center', padding: '11px 16px', fontSize: 13.5, fontWeight: 800 }}
                            onClick={() =>
                              openNegotiationDialogue({
                                domain: 'inbox_event',
                                source: 'inbox',
                                messageId: activeMsg.id,
                                event: {
                                  id: activeMsg.id,
                                  category: CATEGORY_META[activeMsg.category].label,
                                  title: activeMsg.subject,
                                  description: activeMsg.body,
                                  targetPlayerId: relatedPlayer?.id,
                                  targetPlayerName: relatedPlayer?.name,
                                  choices: activeMsg.choices!,
                                },
                              })
                            }
                          >
                            💬 프론트오피스 대화형 협의실 입장 (직접 지침 결정)
                          </button>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            보좌관·관련 선수와 대화하며 {activeMsg.choices.length}가지 대응 방향 중 최적안을 확정합니다.
                          </div>
                        </div>
                      ) : (
                        activeMsg.choices.map((c) => (
                          <button
                            key={c.id}
                            id={`btn-inbox-choice-${c.id}`}
                            className="pick-round-box"
                            style={{
                              textAlign: 'left',
                              padding: '12px 14px',
                              borderColor: 'var(--border-strong)',
                              background: 'var(--bg-elevated)',
                            }}
                            onClick={() => resolveInboxAction(activeMsg.id, c)}
                          >
                            <div style={{ fontWeight: 700, fontSize: 13.5 }}>{c.label}</div>
                            <div style={{ fontSize: 12, color: 'var(--accent-sky)', marginTop: 4 }}>
                              예상 효과: {c.effectHint}
                            </div>
                          </button>
                        ))
                      )
                    ) : (
                      <div
                        style={{
                          padding: 12,
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(34, 197, 94, 0.12)',
                          border: '1px solid rgba(34, 197, 94, 0.35)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          color: '#4ade80',
                          fontSize: 13,
                          fontWeight: 600,
                        }}
                      >
                        <CheckCircle2 size={16} />
                        회신 완료: {activeMsg.resolvedChoiceLabel}
                      </div>
                    )}
                  </div>
                )}

                {/* Incoming AI Trade Offer Card */}
                {activeMsg.tradeOffer &&
                  (() => {
                    const offer = activeMsg.tradeOffer;
                    const teamsMap = new Map(teams.map((t) => [t.id, t]));
                    const aiTeam = teamsMap.get(offer.proposingTeamId);
                    const userTeamObj = userTeamId ? teamsMap.get(userTeamId) : undefined;
                    const liveCheck =
                      offer.status === 'pending'
                        ? validateMultiTeamTradeCBA(teamsMap, offer.proposal, cba, currentDate, seasonStartYear)
                        : null;
                    const isExpiredNow = offer.status === 'pending' && currentDate > offer.expiresDate;
                    const canAccept = offer.status === 'pending' && Boolean(liveCheck?.valid) && !isExpiredNow;

                    const userOutPlayers = offer.proposal.playerTransfers
                      .filter((tr) => tr.fromTeamId === userTeamId)
                      .map((tr) => userTeamObj?.players.find((p) => p.id === tr.playerId))
                      .filter((p): p is Player => Boolean(p));

                    const aiOutPlayers = offer.proposal.playerTransfers
                      .filter((tr) => tr.fromTeamId === offer.proposingTeamId)
                      .map((tr) => aiTeam?.players.find((p) => p.id === tr.playerId))
                      .filter((p): p is Player => Boolean(p));

                    const userOutPicks = offer.proposal.pickTransfers.filter((pk) => pk.fromTeamId === userTeamId);
                    const aiOutPicks = offer.proposal.pickTransfers.filter(
                      (pk) => pk.fromTeamId === offer.proposingTeamId
                    );

                    return (
                      <div
                        style={{
                          padding: 14,
                          borderRadius: 'var(--radius-md)',
                          background: 'var(--bg-elevated)',
                          border: `1px solid ${
                            offer.status === 'pending'
                              ? 'rgba(253, 185, 39, 0.45)'
                              : offer.status === 'accepted' || offer.status === 'countered'
                                ? 'rgba(34, 197, 94, 0.4)'
                                : 'var(--border-subtle)'
                          }`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 12,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ArrowLeftRight size={15} color="#fdb927" />
                            <strong style={{ fontSize: 13.5 }}>
                              공식 트레이드 오퍼 ({offer.proposingTeamAbbr} ↔ {userTeamId})
                            </strong>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              유효기한: {offer.expiresDate}
                            </span>
                            {offer.status === 'pending' && canAccept && (
                              <span className="badge badge-green">CBA 통과</span>
                            )}
                            {offer.status === 'pending' && !canAccept && (
                              <span className="badge badge-red">변동/만료</span>
                            )}
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                          {/* User Gives */}
                          <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#fb7185', marginBottom: 6 }}>
                              내 팀 송출 ({userTeamId})
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                              {userOutPlayers.map((p) => (
                                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                                  <button className="player-link" onClick={() => openPlayerProfile(p.id)}>
                                    {p.name}
                                  </button>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                      {formatMillions(p.salary)}
                                    </span>
                                  </span>
                                </div>
                              ))}
                              {userOutPicks.map((pk, idx) => (
                                <div key={idx} style={{ fontSize: 12, color: '#fde68a' }}>
                                  🎟 {pk.year} {pk.round} 드래프트 픽
                                </div>
                              ))}
                              {userOutPlayers.length === 0 && userOutPicks.length === 0 && (
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>(로스터 변동됨)</div>
                              )}
                            </div>
                          </div>

                          {/* User Receives */}
                          <div style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: '#4ade80', marginBottom: 6 }}>
                              영입 패키지 (from {offer.proposingTeamAbbr})
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                              {aiOutPlayers.map((p) => (
                                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                                  <button className="player-link" onClick={() => openPlayerProfile(p.id)}>
                                    {p.name}
                                  </button>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                                      {formatMillions(p.salary)}
                                    </span>
                                  </span>
                                </div>
                              ))}
                              {aiOutPicks.map((pk, idx) => (
                                <div key={idx} style={{ fontSize: 12, color: '#fde68a' }}>
                                  🎟 {pk.year} {pk.round} 드래프트 픽
                                </div>
                              ))}
                              {aiOutPlayers.length === 0 && aiOutPicks.length === 0 && (
                                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>(로스터 변동됨)</div>
                              )}
                            </div>
                          </div>
                        </div>

                        {offer.status === 'pending' ? (
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <button
                              id="btn-accept-incoming-offer"
                              className="btn btn-primary"
                              disabled={!canAccept}
                              onClick={() => acceptIncomingTradeOffer(activeMsg.id)}
                            >
                              <CheckCircle2 size={14} />
                              오퍼 수락하기
                            </button>
                            <button
                              id="btn-counter-incoming-offer"
                              className="btn btn-sky"
                              onClick={() => openCounterOfferInMachine(activeMsg.id)}
                            >
                              <ArrowLeftRight size={14} />
                              역제안 수정 (트레이드 머신)
                            </button>
                            <button
                              id="btn-reject-incoming-offer"
                              className="btn btn-danger"
                              onClick={() => rejectIncomingTradeOffer(activeMsg.id)}
                            >
                              <XCircle size={14} />
                              거절하기
                            </button>
                          </div>
                        ) : (
                          <div
                            style={{
                              padding: '8px 12px',
                              borderRadius: 'var(--radius-sm)',
                              background:
                                offer.status === 'accepted' || offer.status === 'countered'
                                  ? 'rgba(34, 197, 94, 0.12)'
                                  : 'rgba(148, 163, 184, 0.1)',
                              color:
                                offer.status === 'accepted' || offer.status === 'countered'
                                  ? '#4ade80'
                                  : 'var(--text-secondary)',
                              fontSize: 12.5,
                              fontWeight: 600,
                            }}
                          >
                            처리 상태: {activeMsg.resolvedChoiceLabel ?? offer.status}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                {/* Recommended Coach Tactics One-Click Action */}
                {activeMsg.applyRecommendedTactics && (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    {activeMsg.resolvedChoiceLabel ? (
                      <span className="badge badge-green" style={{ padding: '6px 12px', fontSize: 12 }}>
                        <CheckCircle2 size={13} />
                        {activeMsg.resolvedChoiceLabel}
                      </span>
                    ) : (
                      <button
                        id="btn-apply-coach-tactics"
                        className="btn btn-primary"
                        onClick={() => applyInboxTactics(activeMsg.id, activeMsg.applyRecommendedTactics!)}
                      >
                        <Sliders size={14} />
                        감독 추천 전술 즉시 적용
                      </button>
                    )}
                  </div>
                )}

                {/* Quick Link to Relevant Tab */}
                {activeMsg.quickLinkTab && (
                  <div style={{ paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
                    <button
                      className="btn btn-sky btn-sm"
                      onClick={() => setActiveTab(activeMsg.quickLinkTab as ActiveTab)}
                    >
                      {activeMsg.quickLinkLabel ?? '관련 화면으로 이동'}
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
              좌측 목록에서 소식을 선택하세요.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
