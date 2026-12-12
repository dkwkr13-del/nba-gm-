import { canJoin, debutRequested, eligibleForStash, insistsOnStash, rightsSalary } from '../engine/draftStash';
import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Dices,
  FastForward,
  GraduationCap,
  Mail,
  RefreshCw,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import { getSecondRoundSalary, getRookieScaleSalary } from '../engine/offseasonEngine';
import {
  createInitialScoutingState,
  estimateUserProjectedPickSlot,
  nextScoutDate,
} from '../engine/scoutingEngine';
import { useGameStore } from '../store/gameStore';
import type { DraftContractType, DraftProspect, DraftTradeOffer } from '../types/game';
import { formatMoney } from '../utils/format';
import { DraftTradeModal } from './DraftTradeModal';
import { DraftCenter } from './DraftCenter';

interface DraftTradeModalConfig {
  key: string;
  partnerTeamId: string;
  userGivePickNumbers: number[];
  partnerGivePickNumbers: number[];
  partnerFuturePicks: { year: string; round: '1R' | '2R'; desc: string }[];
  counterOfferContext: DraftTradeOffer | null;
}

export function OffseasonTab() {
  const {
    teams,
    userTeamId,
    cba,
    playoffs,
    offseason,
    freeAgency,
    upcomingDraftClass,
    scouting,
    seasonStartYear,
    startDraftLottery,
    draftProspectForUser,
    simToNextUserDraftPick,
    advanceDraft,
    acceptDraftTradeDownOffer,
    signUndraftedTwoWay,
    signDraftRight,
    enterFreeAgencyPhase,
    startNextSeason,
  } = useGameStore();
  const [stripRound, setStripRound] = useState<1 | 2>(1);
  const [tradeModalCfg, setTradeModalCfg] = useState<DraftTradeModalConfig | null>(null);
  const [pending, setPending] = useState<DraftProspect | null>(null);
  const [contract, setContract] = useState<DraftContractType>('second_round_std');
  const [waive, setWaive] = useState<string[]>([]);
  const [warning, setWarning] = useState<'july' | 'delegate' | null>(null);
  const [bulk, setBulk] = useState<'round' | 'remaining' | null>(null);

  const draftYear = offseason?.draftYear ?? seasonStartYear + 1;
  const activeScouting = useMemo(
    () => scouting ?? createInitialScoutingState(upcomingDraftClass, draftYear),
    [scouting, upcomingDraftClass, draftYear]
  );

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const userTeam = userTeamId ? (teamMap.get(userTeamId) ?? null) : null;
  const userStdPlayers = useMemo(() => userTeam?.players.filter((p) => !p.isTwoWay) ?? [], [userTeam]);
  const userTwoWayPlayers = useMemo(() => userTeam?.players.filter((p) => p.isTwoWay) ?? [], [userTeam]);

  const seasonFinished = playoffs?.stage === 'complete';
  const activeSlot =
    offseason && offseason.stage === 'draft' ? (offseason.pickSlots[offseason.currentPickIdx] ?? null) : null;
  const currentTeamId = activeSlot?.ownerTeamId ?? null;
  const isUserOnClock = offseason?.stage === 'draft' && currentTeamId === userTeamId;
  const isUdfaStage = offseason?.stage === 'udfa_tw';

  const userProjectedPick = userTeamId
    ? estimateUserProjectedPickSlot(userTeamId, teams, offseason, draftYear, playoffs)
    : 61;
  const rights = userTeam?.draftRights ?? [];
  const expiring = rights.filter((r) => r.year + 3 <= draftYear);
  const continueToMarket = (mode: 'july' | 'delegate', confirmed = false) => {
    if (expiring.length && !confirmed) {
      setWarning(mode);
      return;
    }
    setWarning(null);
    if (mode === 'july') void enterFreeAgencyPhase();
    else void startNextSeason();
  };
  const joining = rights.find((r) => r.prospect.id === pending?.id);
  const canStash = !!(pending && !joining && !isUdfaStage && eligibleForStash(pending));
  const forced = !!(pending && canStash && insistsOnStash(pending));
  const stash = contract === 'stash';
  const group = contract === 'two_way' ? userTwoWayPlayers : userStdPlayers;
  const capacity = contract === 'two_way' ? 3 : 15;
  const required = stash ? 0 : Math.max(0, group.length + 1 - capacity);
  const select = (p: DraftProspect) => {
    if (!(isUserOnClock || isUdfaStage)) return;
    setWaive([]);
    setContract(
      isUdfaStage
        ? 'two_way'
        : insistsOnStash(p)
          ? 'stash'
          : activeSlot?.round === 1
            ? 'rookie_scale_1r'
            : 'second_round_std'
    );
    setPending(p);
  };
  const confirm = async () => {
    if (!pending || waive.length !== required) return;
    if (joining) await signDraftRight(joining.prospect.id, waive);
    else if (isUdfaStage) await signUndraftedTwoWay(pending.id, waive);
    else await draftProspectForUser(pending.id, contract, waive);
    setPending(null);
  };

  const openTradeUpForSlot = (targetPickNumber: number, ownerTeamId: string) => {
    if (!offseason || !userTeamId) return;
    const curPick = offseason.currentPickIdx + 1;
    const myNextPick = offseason.pickSlots.find((s) => s.ownerTeamId === userTeamId && s.pickNumber >= curPick);
    setTradeModalCfg({
      key: `up-${targetPickNumber}-${ownerTeamId}-${Date.now()}`,
      partnerTeamId: ownerTeamId,
      userGivePickNumbers: myNextPick ? [myNextPick.pickNumber] : [],
      partnerGivePickNumbers: [targetPickNumber],
      partnerFuturePicks: [],
      counterOfferContext: null,
    });
  };

  const openTradeDownModal = (myPickNumber: number, offer?: DraftTradeOffer) => {
    if (!offseason || !userTeamId) return;
    if (offer) {
      setTradeModalCfg({
        key: `counter-${offer.id}-${Date.now()}`,
        partnerTeamId: offer.proposingTeamId,
        userGivePickNumbers: [offer.pickNumber],
        partnerGivePickNumbers: [offer.targetPickOffered, ...offer.extraPickNumbers],
        partnerFuturePicks: offer.extraFuturePicks,
        counterOfferContext: offer,
      });
      return;
    }
    const laterSlot = offseason.pickSlots.find(
      (s) => s.pickNumber > myPickNumber && s.ownerTeamId !== userTeamId
    );
    const fallbackPartner = laterSlot?.ownerTeamId ?? teams.find((t) => t.id !== userTeamId)?.id ?? '';
    if (!fallbackPartner) return;
    setTradeModalCfg({
      key: `down-${myPickNumber}-${fallbackPartner}-${Date.now()}`,
      partnerTeamId: fallbackPartner,
      userGivePickNumbers: [myPickNumber],
      partnerGivePickNumbers: laterSlot ? [laterSlot.pickNumber] : [],
      partnerFuturePicks: [],
      counterOfferContext: null,
    });
  };

  const stripSlots = useMemo(() => {
    if (!offseason) return [];
    return offseason.pickSlots.filter((s) => s.round === stripRound);
  }, [offseason, stripRound]);

  const userUpcomingCount = useMemo(() => {
    if (!offseason || !userTeamId) return 0;
    return offseason.pickSlots.filter(
      (s) => s.ownerTeamId === userTeamId && s.pickNumber > offseason.currentPickIdx
    ).length;
  }, [offseason, userTeamId]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* 시즌 진행과 지명권 거래 */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <GraduationCap size={18} color="#fdb927" />
            {draftYear} NBA 드래프트 센터
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {!seasonFinished && (
              <span className="badge badge-sky">
                예상 첫 지명　
                {teams.every((t) => !t.wins && !t.losses)
                  ? '시즌 개막 후 산출'
                  : userProjectedPick > 60
                    ? '보유 픽 없음'
                    : '#' + userProjectedPick}
              </span>
            )}
            {seasonFinished && !offseason && (
              <button id="btn-start-lottery" className="btn btn-primary" onClick={startDraftLottery}>
                <Dices size={14} />
                로터리 추첨 · 지명 시작
              </button>
            )}
            {offseason?.stage === 'draft' && (
              <>
                {!isUserOnClock && activeSlot && (
                  <>
                    <button
                      id="btn-trade-up-clock"
                      type="button"
                      className="btn"
                      style={{ borderColor: 'rgba(253, 185, 39, 0.55)', color: '#fde68a' }}
                      onClick={() => openTradeUpForSlot(activeSlot.pickNumber, activeSlot.ownerTeamId)}
                    >
                      <ArrowLeftRight size={14} />#{activeSlot.pickNumber} 픽 트레이드 업 협상
                    </button>
                    <button id="btn-sim-single-pick" className="btn" onClick={() => advanceDraft('one')}>
                      한 픽 진행
                    </button>
                    <button
                      id="btn-sim-to-user-pick"
                      className="btn btn-primary"
                      onClick={simToNextUserDraftPick}
                    >
                      <FastForward size={14} />
                      {userUpcomingCount
                        ? '내 픽까지 진행 (' + userUpcomingCount + '장)'
                        : '마지막 지명까지 진행'}
                    </button>
                  </>
                )}
                <button id="btn-sim-current-round" className="btn" onClick={() => setBulk('round')}>
                  {activeSlot?.round === 1 ? '1라운드 일괄 진행' : '2라운드 일괄 진행'}
                </button>
                <button id="btn-sim-rest-draft" className="btn" onClick={() => setBulk('remaining')}>
                  남은 지명 일괄 진행
                </button>
              </>
            )}
            {(offseason?.stage === 'udfa_tw' || offseason?.stage === 'ready_next_season') && !freeAgency && (
              <>
                <button
                  id="btn-enter-july-fa"
                  className="btn btn-primary"
                  onClick={() => continueToMarket('july')}
                >
                  <Sparkles size={14} />
                  {draftYear} 7월 1일 FA 시장 개막 (RFA · MLE · S&T)
                </button>
                <button
                  id="btn-start-next-season"
                  className="btn"
                  title="원소속 재계약을 우선 검토하고 부족한 표준 로스터를 채웁니다."
                  onClick={() => continueToMarket('delegate')}
                >
                  <RefreshCw size={14} />
                  FA 위임 후 시즌 개막
                </button>
              </>
            )}
            {freeAgency && (
              <button id="btn-go-active-fa" className="btn btn-primary" onClick={enterFreeAgencyPhase}>
                <CheckCircle2 size={14} />
                진행 중인 7월 FA 협상 센터 이동 ({freeAgency.currentDate})
              </button>
            )}
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {!offseason ? (
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              {seasonFinished ? (
                <span>
                  6월 25일 지명일로 진행하면 파견과 초청이 마감됩니다.{' '}
                  {nextScoutDate(activeScouting)
                    ? '대기 중인 일정은 추첨 직전에 마무리합니다.'
                    : '마지막 워크아웃과 내 빅보드를 확인하세요.'}
                </span>
              ) : (
                <span>
                  공개 순위와 구단 평가를 비교해 <strong style={{ color: '#fdb927' }}>내 빅보드</strong>를
                  만드세요. 스카우트 파견, 컴바인, 비공개 워크아웃으로 판단 근거를 늘릴 수 있습니다.
                </span>
              )}
            </div>
          ) : offseason.stage === 'draft' && activeSlot ? (
            <div
              style={{
                padding: 14,
                borderRadius: 'var(--radius-md)',
                background: isUserOnClock ? 'rgba(232, 23, 75, 0.14)' : 'var(--bg-elevated)',
                border: `1px solid ${isUserOnClock ? 'rgba(232, 23, 75, 0.48)' : 'var(--border-subtle)'}`,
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
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                    <span className={`badge ${isUserOnClock ? 'badge-red' : 'badge-sky'}`}>
                      ON THE CLOCK · {activeSlot.round}R #{activeSlot.pickNumber}
                    </span>
                    <span className="badge badge-muted font-mono">
                      남은 픽 {offseason.pickSlots.length - offseason.currentPickIdx}장
                    </span>
                    {activeSlot.viaNote && <span className="badge badge-amber">{activeSlot.viaNote}</span>}
                    {offseason.draftTradesCount > 0 && (
                      <span className="badge badge-green">당일 트레이드 {offseason.draftTradesCount}건</span>
                    )}
                  </div>
                  <div className="font-display" style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                    {teamMap.get(activeSlot.ownerTeamId)?.name} 지명 차례
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                  <div style={{ fontSize: 12.5, color: isUserOnClock ? '#fdb927' : 'var(--text-secondary)' }}>
                    {isUserOnClock
                      ? activeSlot.round === 1
                        ? '선수를 골라 계약을 검토하거나 지명권 교환을 협상하세요.'
                        : '2라운드 지명 시 [표준 2R 계약] 또는 [투웨이 계약]을 직접 선택할 수 있습니다!'
                      : '아래에서 타 구단 지명권을 골라 교환을 제안할 수 있습니다.'}
                  </div>
                  {isUserOnClock && (
                    <button
                      id="btn-trade-down-manual"
                      type="button"
                      className="btn btn-sm"
                      style={{ borderColor: 'rgba(56, 189, 248, 0.5)', color: '#bae6fd' }}
                      onClick={() => openTradeDownModal(activeSlot.pickNumber)}
                    >
                      <ArrowLeftRight size={13} />
                      다른 구단에 #{activeSlot.pickNumber} 트레이드 다운 제안
                    </button>
                  )}
                </div>
              </div>

              {/* Incoming AI Trade-Down Offers when User is On The Clock */}
              {isUserOnClock && offseason.activeTradeOffers.length > 0 && (
                <details
                  style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(255,255,255,0.1)' }}
                >
                  <summary
                    style={{
                      cursor: 'pointer',
                      marginBottom: 10,
                      fontSize: 12.5,
                      fontWeight: 700,
                      color: '#38bdf8',
                    }}
                  >
                    <Mail size={14} />
                    AI 구단 트레이드 다운 오퍼 도착! ({offseason.activeTradeOffers.length}건 · 내 #
                    {activeSlot.pickNumber} 픽 매수 제안)
                  </summary>
                  <div className="trade-down-offer-grid">
                    {offseason.activeTradeOffers.map((off) => {
                      const propTeam = teamMap.get(off.proposingTeamId);
                      const offeredChips = [
                        `${off.targetPickOffered <= 30 ? '1R' : '2R'} #${off.targetPickOffered}`,
                        ...off.extraPickNumbers.map((n) => `${n <= 30 ? '1R' : '2R'} #${n}`),
                        ...off.extraFuturePicks.map((fp) => `${fp.year} ${fp.round}`),
                      ];
                      return (
                        <div key={off.id} className="trade-down-offer-card">
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: 6,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span
                                className="team-monogram"
                                style={{
                                  width: 26,
                                  height: 22,
                                  fontSize: 10,
                                  background: propTeam?.colors.primary ?? '#334155',
                                }}
                              >
                                {off.proposingTeamAbbr}
                              </span>
                              <strong style={{ fontSize: 12.5 }}>{off.proposingGmName} GM</strong>
                            </div>
                            <span className="badge badge-green font-mono">공식 제안</span>
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                            {offeredChips.map((chip, idx) => (
                              <span
                                key={idx}
                                className="badge badge-amber font-mono"
                                style={{ fontSize: 10.5 }}
                              >
                                + {chip}
                              </span>
                            ))}
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                            {off.pitch}
                          </div>
                          <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                            <button
                              type="button"
                              className="btn btn-sm btn-primary"
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={() => acceptDraftTradeDownOffer(off.id)}
                            >
                              즉시 수락
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm"
                              style={{ flex: 1, justifyContent: 'center' }}
                              onClick={() => openTradeDownModal(activeSlot.pickNumber, off)}
                            >
                              역제안 수정
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </details>
              )}
            </div>
          ) : offseason.stage === 'udfa_tw' ? (
            <div
              style={{
                padding: 13,
                borderRadius: 'var(--radius-md)',
                background: 'rgba(74, 222, 128, 0.1)',
                border: '1px solid rgba(74, 222, 128, 0.38)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13 }}>
                <UserPlus size={18} color="#4ade80" />
                <div>
                  <strong style={{ color: '#86efac' }}>
                    {offseason.draftYear} NBA 1·2라운드 드래프트(60픽) 완료 — 언드래프트(UDFA) 투웨이 신인 영입
                    단계
                  </strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    미지명 유망주 {offseason.availableProspects.length}명 중 원하는 선수를 투웨이 계약(
                    {formatMoney(cba.twoWaySalary)}, 캡 미산입 · 현재 구단 투웨이 {userTwoWayPlayers.length}
                    /3)으로 영입할 수 있습니다.
                  </div>
                </div>
              </div>
              <span className="badge badge-green font-mono">
                UDFA 영입 완료 {offseason.udfaSignedIds.length}명
              </span>
            </div>
          ) : (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                color: '#4ade80',
                fontWeight: 600,
                fontSize: 13,
              }}
            >
              <Sparkles size={16} />
              {offseason.draftYear} NBA 드래프트(60픽) 및 언드래프트 신인 영입이 완료되었습니다! 상단 버튼으로
              다음 시즌을 개막하세요.
            </div>
          )}

          {/* 60-Pick Interactive Draft Order Ticker Strip */}
          {offseason && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${stripRound === 1 ? 'btn-primary' : ''}`}
                    onClick={() => setStripRound(1)}
                  >
                    1라운드 (#1~#30)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${stripRound === 2 ? 'btn-primary' : ''}`}
                    onClick={() => setStripRound(2)}
                  >
                    2라운드 (#31~#60)
                  </button>
                </div>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  {offseason.stage === 'draft'
                    ? '다가오는 타 구단 픽 클릭 → 즉시 트레이드 업 협상 · 내 픽 클릭 → 트레이드 다운 협상'
                    : '전체 60픽 지명 순번 및 실제 보호·스왑 반영 내역'}
                </span>
              </div>

              <div className="draft-order-strip">
                {stripSlots.map((sl) => {
                  const isDone = sl.pickNumber <= offseason.currentPickIdx;
                  const isCurrent =
                    offseason.stage === 'draft' && sl.pickNumber === offseason.currentPickIdx + 1;
                  const isMine = sl.ownerTeamId === userTeamId;
                  const canTrade = offseason.stage === 'draft' && !isDone;
                  const ownerTeam = teamMap.get(sl.ownerTeamId);
                  const sel = offseason.selections.find((x) => x.pickNumber === sl.pickNumber);

                  return (
                    <button
                      key={sl.pickNumber}
                      type="button"
                      disabled={!canTrade}
                      className={`draft-pick-chip ${isDone ? 'done' : ''} ${isCurrent ? 'on-clock' : ''} ${isMine ? 'user-owned' : ''} ${canTrade ? 'clickable' : ''}`}
                      onClick={() => {
                        if (!canTrade) return;
                        if (isMine) openTradeDownModal(sl.pickNumber);
                        else openTradeUpForSlot(sl.pickNumber, sl.ownerTeamId);
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span
                          className="font-mono"
                          style={{
                            fontSize: 11,
                            fontWeight: 800,
                            color: isCurrent ? '#fb7185' : isMine ? '#fdb927' : 'var(--text-secondary)',
                          }}
                        >
                          #{sl.pickNumber}
                        </span>
                        <span
                          className="team-monogram"
                          style={{
                            width: 26,
                            height: 18,
                            fontSize: 9.5,
                            background: ownerTeam?.colors.primary ?? '#334155',
                          }}
                        >
                          {sl.ownerTeamId}
                        </span>
                      </div>
                      <div
                        style={{
                          fontSize: 11,
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: 115,
                        }}
                      >
                        {sel ? sel.prospect.name : isCurrent ? 'ON CLOCK' : isMine ? '내 보유 픽' : '협상 가능'}
                      </div>
                      <div
                        style={{
                          fontSize: 9.5,
                          color: 'var(--text-muted)',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: 115,
                        }}
                      >
                        {sl.viaNote ??
                          (sl.originalTeamId !== sl.ownerTeamId ? `from ${sl.originalTeamId}` : '자체 픽')}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {rights.length > 0 && (
        <details
          className="panel dr-rights"
          id="dr-rights"
          open={!!offseason && rights.some((r) => canJoin(r, draftYear))}
        >
          <summary>
            해외 지명권　{rights.length}명　
            <span>
              {expiring.length
                ? freeAgency
                  ? '만료 · 다음 드래프트 재진입 예정'
                  : '올해 만료 예정 · 7월 FA 전에 결정하세요'
                : '보유 기간 최대 3년'}
            </span>
          </summary>
          <small>
            지명 다음 해부터 드래프트 기간에 표준 계약으로 합류할 수 있습니다. 해외 성적은 게임 내 가상
            기록입니다.
          </small>
          {rights.map((r) => {
            const last = r.reports.at(-1);
            const due = r.year + 3;
            const window = offseason && !freeAgency && canJoin(r, draftYear);
            return (
              <section className="dr-right" key={r.prospect.id}>
                <div>
                  <b>
                    #{r.pick}　{r.prospect.name}
                  </b>
                  <small>
                    {r.year}년 지명 · {r.prospect.pos} · {r.prospect.age}세 ·{' '}
                    {r.playerDecision ? '선수 잔류 선언' : '구단 선택'}
                  </small>
                </div>
                <div>
                  {last ? (
                    r.reports.map((v) => (
                      <small key={v.year}>
                        {v.year - 1}–{String(v.year).slice(-2)}　{v.role} ·{' '}
                        {v.injured
                          ? '부상 결장 · 성장 정체'
                          : v.points.toFixed(1) + '점' + (v.dominant ? ' · 맹활약' : '')}
                      </small>
                    ))
                  ) : (
                    <small>첫 해외 시즌을 앞두고 있습니다.</small>
                  )}
                  {debutRequested(r) && <b>3시즌 연속 맹활약 · NBA 데뷔 요청</b>}
                </div>
                <div>
                  <strong>{due}년 6월 만료</strong>
                  {window ? (
                    <button
                      type="button"
                      className="btn btn-sm btn-primary dr-bring"
                      onClick={() => {
                        setPending(r.prospect);
                        setWaive([]);
                        setContract(r.pick <= 30 ? 'rookie_scale_1r' : 'second_round_std');
                      }}
                    >
                      합류 검토 · {formatMoney(rightsSalary(r, cba))}
                    </button>
                  ) : (
                    <small>
                      {freeAgency && due <= draftYear
                        ? '권리 만료 · 다음 드래프트 재진입'
                        : Math.max(r.year + 1, draftYear + (freeAgency ? 1 : 0)) + '년 드래프트에서 검토'}
                    </small>
                  )}
                </div>
              </section>
            );
          })}
        </details>
      )}

      <DraftCenter key={draftYear} s={activeScouting} select={select} />
      {/* Draft-Day Pick Trade Up / Trade Down Modal */}
      {tradeModalCfg && (
        <DraftTradeModal
          key={tradeModalCfg.key}
          initialPartnerTeamId={tradeModalCfg.partnerTeamId}
          initialUserGivePickNumbers={tradeModalCfg.userGivePickNumbers}
          initialPartnerGivePickNumbers={tradeModalCfg.partnerGivePickNumbers}
          initialPartnerFuturePicks={tradeModalCfg.partnerFuturePicks}
          counterOfferContext={tradeModalCfg.counterOfferContext}
          onClose={() => setTradeModalCfg(null)}
        />
      )}

      {warning && (
        <div className="modal-backdrop modal-backdrop-mid" onClick={() => setWarning(null)}>
          <section
            className="modal-card"
            role="alertdialog"
            aria-modal="true"
            aria-label="해외 지명권 만료"
            style={{ maxWidth: 480 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="panel-header">해외 지명권 만료 · {expiring.length}명</h3>
            <div className="panel-body" style={{ lineHeight: 1.75, fontSize: 14 }}>
              <b style={{ color: '#fdb927' }}>{expiring.map((r) => r.prospect.name).join(', ')}</b>
              <p>
                지금 진행하면 이 선수들에 대한 독점 계약 권리가 만료됩니다. 계약하지 않은 선수는 다음 드래프트에
                재진입합니다.
              </p>
              <div className="dr-line" style={{ marginTop: 18 }}>
                <button
                  className="btn"
                  onClick={() => {
                    setWarning(null);
                    const list = document.getElementById('dr-rights');
                    list?.setAttribute('open', '');
                    list?.scrollIntoView({ block: 'center' });
                  }}
                >
                  합류 검토로 돌아가기
                </button>
                <button
                  className="btn btn-primary"
                  id="btn-release-expired-rights"
                  onClick={() => continueToMarket(warning, true)}
                >
                  권리 포기 후 진행
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {bulk && (
        <div className="modal-backdrop modal-backdrop-mid" onClick={() => setBulk(null)}>
          <section
            className="modal-card"
            role="dialog"
            aria-label="자동 지명"
            style={{ maxWidth: 500 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="panel-header">{bulk === 'round' ? '이번 라운드' : '남은 드래프트'} 자동 지명</h3>
            <div className="panel-body" style={{ lineHeight: 1.7, fontSize: 14 }}>
              내 빅보드에 남은 선수를 먼저 뽑고, 그 뒤에는 공개 순위를 따릅니다. 선수가 해외 잔류를 선언하면
              권리만 보유합니다. 로스터가 가득 차면 계약 만료와 기량을 고려해 선수를 자동 방출합니다.
              <div className="dr-line" style={{ marginTop: 20 }}>
                <button className="btn" onClick={() => setBulk(null)}>
                  취소
                </button>
                <button
                  className="btn btn-primary"
                  id="btn-bulk-confirm"
                  onClick={() => {
                    advanceDraft(bulk);
                    setBulk(null);
                  }}
                >
                  일괄 진행
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
      {pending && (
        <div className="modal-backdrop modal-backdrop-mid" onClick={() => setPending(null)}>
          <section
            className="modal-card"
            role="dialog"
            aria-label="신인 계약 검토"
            style={{ maxWidth: 580 }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="panel-header">
              <strong>
                {joining
                  ? '해외 지명권 행사'
                  : isUdfaStage
                    ? '미지명 영입'
                    : '전체 #' + activeSlot?.pickNumber + ' 지명'}{' '}
                · {pending.name}
              </strong>
              <button className="btn btn-sm" aria-label="닫기" onClick={() => setPending(null)}>
                <X size={14} />
              </button>
            </div>
            <div className="panel-body" style={{ display: 'grid', gap: 15, fontSize: 13 }}>
              {canStash && (
                <div className="dr-stash">
                  {forced ? (
                    <strong>선수가 해외 잔류를 선언했습니다.</strong>
                  ) : (
                    <label>
                      <input
                        id="dr-stash-toggle"
                        type="checkbox"
                        checked={stash}
                        onChange={(e) => {
                          setContract(
                            e.target.checked
                              ? 'stash'
                              : activeSlot?.round === 1
                                ? 'rookie_scale_1r'
                                : 'second_round_std'
                          );
                          setWaive([]);
                        }}
                      />{' '}
                      해외 잔류 · 지명권만 보유
                    </label>
                  )}
                  <small>
                    잔류 시 로스터와 연봉에 반영되지 않습니다. {draftYear + 1}년부터 {draftYear + 3}년까지
                    드래프트 기간에 합류를 결정합니다.
                  </small>
                </div>
              )}
              {joining ? (
                <div>
                  원지명 #{joining.pick} · 표준 {joining.pick <= 30 ? 4 : 3}년 · 첫해{' '}
                  {formatMoney(rightsSalary(joining, cba))}
                </div>
              ) : stash ? (
                <div>이번 시즌 계약 없음 · 선수 방출 없음</div>
              ) : contract === 'rookie_scale_1r' ? (
                <div>
                  루키 스케일 · 4년 · 첫해{' '}
                  {formatMoney(getRookieScaleSalary(activeSlot!.pickNumber, cba.salaryCap / 164961000))}
                </div>
              ) : isUdfaStage ? (
                <div>투웨이 · 2년 · 첫해 {formatMoney(cba.twoWaySalary)}</div>
              ) : (
                <div className="contract-choice-grid">
                  <button
                    className={'contract-choice-card ' + (contract === 'second_round_std' ? 'active' : '')}
                    onClick={() => {
                      setContract('second_round_std');
                      setWaive([]);
                    }}
                  >
                    표준 계약 · 3년
                    <br />
                    {formatMoney(getSecondRoundSalary(activeSlot!.pickNumber, cba))}
                  </button>
                  <button
                    className={'contract-choice-card ' + (contract === 'two_way' ? 'active' : '')}
                    onClick={() => {
                      setContract('two_way');
                      setWaive([]);
                    }}
                  >
                    투웨이 · 2년
                    <br />
                    {formatMoney(cba.twoWaySalary)}
                  </button>
                </div>
              )}
              {!stash && (
                <div>
                  {contract === 'two_way' ? '투웨이' : '표준'} 로스터 {group.length}/{capacity}명
                </div>
              )}
              {required > 0 && (
                <>
                  <div style={{ color: '#fdb927' }}>
                    FA 방출 대상 {waive.length}/{required}명 선택 · 확정할 때만 적용됩니다.
                    {contract !== 'two_way' && (
                      <p>
                        이번 시즌 데드캡 추가{' '}
                        {formatMoney(
                          group.filter((v) => waive.includes(v.id)).reduce((a, v) => a + v.salary, 0)
                        )}
                      </p>
                    )}
                  </div>
                  <div style={{ overflow: 'auto', maxHeight: 265 }}>
                    {[...group]
                      .sort((a, b) => a.ovr - b.ovr)
                      .map((v) => (
                        <label
                          key={v.id}
                          className={'draft-asset-row ' + (waive.includes(v.id) ? 'selected' : '')}
                        >
                          <input
                            type={required === 1 ? 'radio' : 'checkbox'}
                            name="release"
                            checked={waive.includes(v.id)}
                            disabled={required > 1 && waive.length === required && !waive.includes(v.id)}
                            onChange={() =>
                              setWaive((prev) =>
                                required === 1
                                  ? [v.id]
                                  : prev.includes(v.id)
                                    ? prev.filter((id) => id !== v.id)
                                    : [...prev, v.id]
                              )
                            }
                          />
                          <b>{v.name}</b>
                          <small>
                            {v.pos} · OVR {v.ovr} · {formatMoney(v.salary)}
                          </small>
                        </label>
                      ))}
                  </div>
                </>
              )}
              <div className="dr-line">
                <button className="btn" onClick={() => setPending(null)}>
                  취소
                </button>
                <button
                  id="btn-confirm-contract-choice"
                  className="btn btn-primary"
                  disabled={waive.length !== required}
                  onClick={confirm}
                >
                  {joining
                    ? '합류 확정'
                    : stash
                      ? '해외 잔류 지명 확정'
                      : isUdfaStage
                        ? '투웨이 영입 확정'
                        : '지명 확정'}
                </button>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
