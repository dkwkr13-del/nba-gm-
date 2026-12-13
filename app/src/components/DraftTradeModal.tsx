import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, ShieldAlert, Sparkles, X } from 'lucide-react';
import {
  evaluateDraftNightTradeAI,
  getDraftSlotTradeValue,
  getFutureTradablePicksForDraftNight,
  validateDraftNightTrade,
  type DraftTradeValidationResult,
} from '../engine/draftTradeEngine';
import { useGameStore } from '../store/gameStore';
import type { DraftNightTradeProposal, DraftTradeOffer } from '../types/game';
import { activeSalary } from '../engine/exchange';
import { formatMillions, formatMoney } from '../utils/format';
import './draftTrade.css';

interface DraftTradeModalProps {
  initialPartnerTeamId: string;
  initialUserGivePickNumbers?: number[];
  initialPartnerGivePickNumbers?: number[];
  initialPartnerFuturePicks?: { assetId?:string;year: string; round: '1R' | '2R'; desc: string }[];
  counterOfferContext?: DraftTradeOffer | null;
  onClose: () => void;
}

export function DraftTradeModal({
  initialPartnerTeamId,
  initialUserGivePickNumbers = [],
  initialPartnerGivePickNumbers = [],
  initialPartnerFuturePicks = [],
  counterOfferContext = null,
  onClose,
}: DraftTradeModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const { teams, userTeamId, offseason, cba, seasonStartYear, executeDraftNightTrade } = useGameStore();

  const [partnerTeamId, setPartnerTeamId] = useState(initialPartnerTeamId);
  const [userGivePickNumbers, setUserGivePickNumbers] = useState<number[]>(initialUserGivePickNumbers);
  const [partnerGivePickNumbers, setPartnerGivePickNumbers] = useState<number[]>(initialPartnerGivePickNumbers);
  const [userGiveFutureKeys, setUserGiveFutureKeys] = useState<string[]>([]);
  const [partnerGiveFutureKeys, setPartnerGiveFutureKeys] = useState<string[]>(
    initialPartnerFuturePicks.map((p) => p.assetId??`${p.year}-${p.round}`)
  );
  const [userGivePlayerIds, setUserGivePlayerIds] = useState<string[]>([]);
  const [partnerGivePlayerIds, setPartnerGivePlayerIds] = useState<string[]>([]);

  const userTeam = useMemo(() => teams.find((t) => t.id === userTeamId) ?? null, [teams, userTeamId]);
  const partnerTeam = useMemo(() => teams.find((t) => t.id === partnerTeamId) ?? null, [teams, partnerTeamId]);

  const otherTeams = useMemo(
    () =>
      teams
        .filter((t) => t.id !== userTeamId)
        .sort((a, b) => a.abbr.localeCompare(b.abbr)),
    [teams, userTeamId]
  );

  const currentPickNum = offseason ? (offseason.pickSlots[offseason.currentPickIdx]?.pickNumber??61) : 1;

  const userUpcomingSlots = useMemo(() => {
    if (!offseason || !userTeamId) return [];
    return offseason.pickSlots.filter(
      (s) => s.ownerTeamId === userTeamId && s.pickNumber >= currentPickNum
    );
  }, [offseason, userTeamId, currentPickNum]);

  const partnerUpcomingSlots = useMemo(() => {
    if (!offseason || !partnerTeamId) return [];
    return offseason.pickSlots.filter(
      (s) => s.ownerTeamId === partnerTeamId && s.pickNumber >= currentPickNum
    );
  }, [offseason, partnerTeamId, currentPickNum]);

  const userFuturePicks = useMemo(
    () => (userTeam && offseason ? getFutureTradablePicksForDraftNight(userTeam, offseason.draftYear) : []),
    [userTeam, offseason]
  );
  const partnerFuturePicks = useMemo(
    () => (partnerTeam && offseason ? getFutureTradablePicksForDraftNight(partnerTeam, offseason.draftYear) : []),
    [partnerTeam, offseason]
  );

  const handleChangePartner = (newPartnerId: string) => {
    setPartnerTeamId(newPartnerId);
    setPartnerGivePickNumbers([]);
    setPartnerGiveFutureKeys([]);
    setPartnerGivePlayerIds([]);
  };

  const toggleNumber = (list: number[], val: number, setter: (next: number[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val].sort((a, b) => a - b));
  };

  const toggleStr = (list: string[], val: string, setter: (next: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const proposal: DraftNightTradeProposal = useMemo(
    () => ({
      partnerTeamId,
      userGivePickNumbers,
      partnerGivePickNumbers,
      userGiveFuturePicks: userFuturePicks.filter((p) => userGiveFutureKeys.includes(p.assetId??`${p.year}-${p.round}`)),
      partnerGiveFuturePicks: partnerFuturePicks.filter((p) => partnerGiveFutureKeys.includes(p.assetId??`${p.year}-${p.round}`)),
      userGivePlayerIds,
      partnerGivePlayerIds,
    }),
    [
      partnerTeamId,
      userGivePickNumbers,
      partnerGivePickNumbers,
      userFuturePicks,
      userGiveFutureKeys,
      partnerFuturePicks,
      partnerGiveFutureKeys,
      userGivePlayerIds,
      partnerGivePlayerIds,
    ]
  );

  const validation = useMemo<DraftTradeValidationResult>(() => {
    if (!offseason || !userTeamId) return { valid: false, reasons: ['드래프트 상태가 유효하지 않습니다.'] };
    return validateDraftNightTrade({
      teams,
      userTeamId,
      offseason,
      proposal,
      cba,
      seasonStartYear,
    });
  }, [teams, userTeamId, offseason, proposal, cba, seasonStartYear]);

  const [checkedProposal,review]=useState<DraftNightTradeProposal|null>(null);
  const aiEval = useMemo(() => {
    if (checkedProposal!==proposal) return null;
    if (!offseason || !userTeamId || !partnerTeam) return null;
    return evaluateDraftNightTradeAI({
      teams,
      userTeamId,
      offseason,
      proposal,
      seasonStartYear,
    });
  }, [teams, userTeamId, partnerTeam, offseason, proposal, seasonStartYear, checkedProposal]);

  if (!offseason || !userTeam || !partnerTeam) return null;

  const canConfirm = validation.valid && Boolean(aiEval?.accepted);
  const handleSubmit = async () => {
    const ok = await executeDraftNightTrade(proposal);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop modal-backdrop-mid" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="드래프트 거래 협상" className="modal-card modal-card-wide draft-trade-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div
          className="panel-header"
          style={{
            borderBottom: '2px solid rgba(253, 185, 39, 0.5)',
            background: 'linear-gradient(90deg, rgba(232, 23, 75, 0.16), rgba(56, 189, 248, 0.08))',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <ArrowLeftRight size={18} color="#fdb927" />
            <div>
              <h2 className="panel-title" style={{ fontSize: 18 }}>
                {offseason.draftYear} 드래프트 당일 픽 업/다운 트레이드 협상
              </h2>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                {counterOfferContext
                  ? `${counterOfferContext.proposingTeamAbbr} GM ${counterOfferContext.proposingGmName}의 #${counterOfferContext.pickNumber} 트레이드 다운 오퍼 역제안 수정 중`
                  : `당해 미지명 픽(#${currentPickNum}~#60) · 미래 드래프트 픽 · 현역 로스터 선수를 자유롭게 조합해 협상하세요.`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <select
              aria-label="협상 상대 구단 선택"
              className="scouting-select"
              value={partnerTeamId}
              onChange={(e) => handleChangePartner(e.target.value)}
            >
              {otherTeams.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.abbr} — {t.name}
                </option>
              ))}
            </select>
            <button id="btn-close-draft-trade" type="button" className="btn btn-sm" onClick={onClose}>
              <X size={14} />
              닫기
            </button>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Two-Team Asset Selector */}
          <div className="draft-trade-grid">
            {/* LEFT: User Team Outgoing */}
            <div
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span
                    className="team-monogram"
                    style={{ width: 28, height: 24, fontSize: 10.5, background: userTeam.colors.primary }}
                  >
                    {userTeam.abbr}
                  </span>
                  <strong style={{ fontSize: 13.5 }}>내 구단 송출 ({userTeam.abbr})</strong>
                </div>
                <span className="badge badge-amber font-mono">
                  자산 {userGivePlayerIds.length + userGivePickNumbers.length + proposal.userGiveFuturePicks.length}건
                </span>
              </div>

              {/* Current-Year Upcoming Picks */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#fdb927', marginBottom: 5 }}>
                  {offseason.draftYear} 보유 미지명 픽 ({userUpcomingSlots.length}장)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {userUpcomingSlots.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>보유 중인 당해 미지명 픽이 없습니다.</div>
                  ) : (
                    userUpcomingSlots.map((sl) => {
                      const checked = userGivePickNumbers.includes(sl.pickNumber);
                      return (
                        <label
                          key={sl.pickNumber}
                          className={`draft-asset-row ${checked ? 'selected' : ''}`}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleNumber(userGivePickNumbers, sl.pickNumber, setUserGivePickNumbers)
                              }
                            />
                            <strong>
                              {sl.round}R #{sl.pickNumber}
                            </strong>
                            {sl.pickNumber === currentPickNum && (
                              <span className="badge badge-red" style={{ fontSize: 9.5 }}>
                                ON CLOCK
                              </span>
                            )}
                            {sl.viaNote && (
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{sl.viaNote}</span>
                            )}
                          </span>
                          <span className="font-mono" style={{ color: '#fdb927', fontWeight: 700 }}>
                            가치 {getDraftSlotTradeValue(sl.pickNumber)}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Future Tradable Picks */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', marginBottom: 5 }}>
                  미래 드래프트 픽 ({offseason.draftYear + 1}~)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 130, overflowY: 'auto' }}>
                  {userFuturePicks.map((pk) => {
                    const key = pk.assetId??`${pk.year}-${pk.round}`;
                    const checked = userGiveFutureKeys.includes(key);
                    return (
                      <label key={key} className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStr(userGiveFutureKeys, key, setUserGiveFutureKeys)}
                          />
                          <span>
                            {pk.year} {pk.round} {pk.assetId?.split(":")[0]}
                          </span>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {pk.desc.slice(0, 26)}
                          </span>
                        </span>
                        <span className="badge badge-muted">{pk.round}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Roster Players */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
                  현역 로스터 선수 (선택 · CBA 연봉 매칭 적용)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 145, overflowY: 'auto' }}>
                  {userTeam.players
                    .filter((p) => !p.isTwoWay)
                    .sort((a, b) => b.ovr - a.ovr)
                    .map((pl) => {
                      const checked = userGivePlayerIds.includes(pl.id);
                      return (
                        <label key={pl.id} className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStr(userGivePlayerIds, pl.id, setUserGivePlayerIds)}
                            />
                            <strong>{pl.name}</strong>
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              {pl.pos} · OVR {pl.ovr}
                            </span>
                          </span>
                          <span className="font-mono" style={{ fontSize: 11 }}>
                            {!activeSalary(pl,offseason.draftYear-1) && '다음 시즌 '}{formatMillions(pl.salary)}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            {/* RIGHT: Partner Team Outgoing */}
            <div
              style={{
                background: 'var(--bg-elevated)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--radius-sm)',
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <span
                    className="team-monogram"
                    style={{ width: 28, height: 24, fontSize: 10.5, background: partnerTeam.colors.primary }}
                  >
                    {partnerTeam.abbr}
                  </span>
                  <strong style={{ fontSize: 13.5 }}>상대 구단 송출 ({partnerTeam.abbr})</strong>
                </div>
                <span className="badge badge-sky font-mono">
                  자산 {partnerGivePlayerIds.length + partnerGivePickNumbers.length + proposal.partnerGiveFuturePicks.length}건
                </span>
              </div>

              {/* Partner Current-Year Picks */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#fdb927', marginBottom: 5 }}>
                  {offseason.draftYear} 보유 미지명 픽 ({partnerUpcomingSlots.length}장)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {partnerUpcomingSlots.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      상대 구단이 보유 중인 당해 미지명 픽이 없습니다.
                    </div>
                  ) : (
                    partnerUpcomingSlots.map((sl) => {
                      const checked = partnerGivePickNumbers.includes(sl.pickNumber);
                      return (
                        <label
                          key={sl.pickNumber}
                          className={`draft-asset-row ${checked ? 'selected' : ''}`}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleNumber(partnerGivePickNumbers, sl.pickNumber, setPartnerGivePickNumbers)
                              }
                            />
                            <strong>
                              {sl.round}R #{sl.pickNumber}
                            </strong>
                            {sl.pickNumber === currentPickNum && (
                              <span className="badge badge-red" style={{ fontSize: 9.5 }}>
                                ON CLOCK
                              </span>
                            )}
                            {sl.viaNote && (
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{sl.viaNote}</span>
                            )}
                          </span>
                          <span className="font-mono" style={{ color: '#38bdf8', fontWeight: 700 }}>
                            가치 {getDraftSlotTradeValue(sl.pickNumber)}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Partner Future Picks */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#38bdf8', marginBottom: 5 }}>
                  미래 드래프트 픽 ({offseason.draftYear + 1}~)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 130, overflowY: 'auto' }}>
                  {partnerFuturePicks.map((pk) => {
                    const key = pk.assetId??`${pk.year}-${pk.round}`;
                    const checked = partnerGiveFutureKeys.includes(key);
                    return (
                      <label key={key} className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                        <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleStr(partnerGiveFutureKeys, key, setPartnerGiveFutureKeys)}
                          />
                          <span>
                            {pk.year} {pk.round} {pk.assetId?.split(":")[0]}
                          </span>
                          <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {pk.desc.slice(0, 26)}
                          </span>
                        </span>
                        <span className="badge badge-muted">{pk.round}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Partner Roster Players */}
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5 }}>
                  상대 로스터 선수 (선택)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 145, overflowY: 'auto' }}>
                  {partnerTeam.players
                    .filter((p) => !p.isTwoWay)
                    .sort((a, b) => b.ovr - a.ovr)
                    .map((pl) => {
                      const checked = partnerGivePlayerIds.includes(pl.id);
                      return (
                        <label key={pl.id} className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStr(partnerGivePlayerIds, pl.id, setPartnerGivePlayerIds)}
                            />
                            <strong>{pl.name}</strong>
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              {pl.pos} · OVR {pl.ovr}
                            </span>
                          </span>
                          <span className="font-mono" style={{ fontSize: 11 }}>
                            {!activeSalary(pl,offseason.draftYear-1) && '다음 시즌 '}{formatMillions(pl.salary)}
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>

          {/* Live CBA + AI Value Evaluation Panel */}
          <div
            style={{
              background: 'var(--bg-elevated)',
              border: `1px solid ${canConfirm ? 'rgba(74, 222, 128, 0.45)' : 'var(--border-subtle)'}`,
              borderRadius: 'var(--radius-sm)',
              padding: 13,
              display: 'flex',
              flexDirection: 'column',
              gap: 9,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className={`badge ${validation.valid ? 'badge-green' : 'badge-red'}`}>
                  {validation.valid ? '✅ CBA 규정 적합' : '❌ CBA 규정 위반'}
                </span>
              </div>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                상대 단장: {partnerTeam.gm.name} · 기조: {partnerTeam.gm.direction}
              </span>
            </div>

            {validation.nextAprons?.map((r) => {
              const room = r.limit - r.total - r.reserve;
              return (
                <section className="draft-next" data-club={r.team} key={r.team} data-over={room<0} aria-label={r.team+' 다음 시즌 하드캡'}>
                  <div>
                    <strong>{r.team} · {r.year}년 {r.level==='1st'?'1차':'2차'} 하드캡 이월</strong>
                    <b>{room<0?'초과 ':'잔여 '}{formatMoney(Math.abs(room))}</b>
                  </div>
                  <dl>
                    <div><dt>계약·방출비</dt><dd>{formatMillions(r.committed)}</dd></div>
                    <div><dt>남은 지명</dt><dd>{formatMillions(r.pending)}</dd></div>
                    <div><dt>14인 충원</dt><dd>{formatMillions(r.reserve)}</dd></div>
                    <div><dt>동결 한도</dt><dd>{formatMillions(r.limit)}</dd></div>
                  </dl>
                  <small>6월 심사 시 올해 한도를 적용합니다. 미결 옵션과 수상 인상은 전액, 남은 픽은 정규 계약으로 가정합니다.</small>
                </section>
              );
            })}
            {!validation.valid && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, color: '#fda4af' }}>
                {validation.reasons.map((r, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ShieldAlert size={13} />
                    <span>{r}</span>
                  </div>
                ))}
              </div>
            )}

            {aiEval && (
              <div
                style={{
                  fontSize: 12.5,
                  color: aiEval.accepted ? '#86efac' : 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                {aiEval.accepted ? <CheckCircle2 size={14} color="#4ade80" /> : <Sparkles size={14} color="#fdb927" />}
                <span>{aiEval.comment}</span>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 2 }}>
              <button type="button" className="btn" onClick={onClose}>
                취소
              </button>
              {!canConfirm ? <button className="btn btn-primary" id="btn-check-draft-trade"
                disabled={!validation.valid || !!aiEval} onClick={()=>review(proposal)}>
                {aiEval?'조건을 변경해 주세요':'상대 단장에게 제안'}</button> : <button
                id="btn-confirm-draft-trade"
                type="button"
                className="btn btn-primary"
                disabled={!canConfirm}
                onClick={handleSubmit}
              >
                <ArrowLeftRight size={14} />
                드래프트 거래 확정
              </button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
