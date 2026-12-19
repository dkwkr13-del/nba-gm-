import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CheckCircle2, ShieldAlert, Sparkles, X } from 'lucide-react';
import {
  type DraftModalCounterResult,
  evaluateDraftNightTradeAI,
  generateDraftModalCounterOffer,
  getDraftSlotTradeValue,
  getFutureTradablePicksForDraftNight,
  validateDraftNightTrade,
} from '../engine/draftTradeEngine';
import { formatPickTransferLabel } from '../engine/pickProtectionEngine';
import { useGameStore } from '../store/gameStore';
import type {
  DraftFuturePickItem,
  DraftNightTradeProposal,
  DraftTradeOffer,
  PickProtectionType,
} from '../types/game';
import { formatMillions } from '../utils/format';

interface DraftTradeModalProps {
  initialPartnerTeamId: string;
  initialUserGivePickNumbers?: number[];
  initialPartnerGivePickNumbers?: number[];
  initialUserFuturePicks?: DraftFuturePickItem[];
  initialPartnerFuturePicks?: DraftFuturePickItem[];
  counterOfferContext?: DraftTradeOffer | null;
  onClose: () => void;
}

type PickTermState = { protection: PickProtectionType; isSwap: boolean };

function buildTermMap(list: DraftFuturePickItem[]): Record<string, PickTermState> {
  const map: Record<string, PickTermState> = {};
  for (const p of list) {
    if (p.round === '1R') {
      map[`${p.year}-${p.round}`] = {
        protection: p.protection ?? 'unprotected',
        isSwap: Boolean(p.isSwap),
      };
    }
  }
  return map;
}

export function DraftTradeModal({
  initialPartnerTeamId,
  initialUserGivePickNumbers = [],
  initialPartnerGivePickNumbers = [],
  initialUserFuturePicks = [],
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

  const {
    teams,
    userTeamId,
    offseason,
    cba,
    seasonStartYear,
    leagueSettings,
    executeDraftNightTrade,
    openNegotiationDialogue,
  } = useGameStore();

  const [partnerTeamId, setPartnerTeamId] = useState(initialPartnerTeamId);
  const [userGivePickNumbers, setUserGivePickNumbers] = useState<number[]>(initialUserGivePickNumbers);
  const [partnerGivePickNumbers, setPartnerGivePickNumbers] = useState<number[]>(initialPartnerGivePickNumbers);
  const [userGiveFutureKeys, setUserGiveFutureKeys] = useState<string[]>(
    initialUserFuturePicks.map((p) => `${p.year}-${p.round}`)
  );
  const [partnerGiveFutureKeys, setPartnerGiveFutureKeys] = useState<string[]>(
    initialPartnerFuturePicks.map((p) => `${p.year}-${p.round}`)
  );
  const [userFutureTerms, setUserFutureTerms] = useState<Record<string, PickTermState>>(() =>
    buildTermMap(initialUserFuturePicks)
  );
  const [partnerFutureTerms, setPartnerFutureTerms] = useState<Record<string, PickTermState>>(() =>
    buildTermMap(initialPartnerFuturePicks)
  );
  const [userGivePlayerIds, setUserGivePlayerIds] = useState<string[]>([]);
  const [partnerGivePlayerIds, setPartnerGivePlayerIds] = useState<string[]>([]);
  const [aiCounter, setAiCounter] = useState<DraftModalCounterResult | null>(null);

  const userTeam = useMemo(() => teams.find((t) => t.id === userTeamId) ?? null, [teams, userTeamId]);
  const partnerTeam = useMemo(() => teams.find((t) => t.id === partnerTeamId) ?? null, [teams, partnerTeamId]);

  const otherTeams = useMemo(
    () =>
      teams
        .filter((t) => t.id !== userTeamId)
        .sort((a, b) => a.abbr.localeCompare(b.abbr)),
    [teams, userTeamId]
  );

  const currentPickNum = offseason ? offseason.currentPickIdx + 1 : 1;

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
    setPartnerFutureTerms({});
    setPartnerGivePlayerIds([]);
    setAiCounter(null);
  };

  const toggleNumber = (list: number[], val: number, setter: (next: number[]) => void) => {
    setAiCounter(null);
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val].sort((a, b) => a - b));
  };

  const toggleStr = (list: string[], val: string, setter: (next: string[]) => void) => {
    setAiCounter(null);
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const setTerm = (
    side: 'user' | 'partner',
    key: string,
    patch: Partial<PickTermState>
  ) => {
    setAiCounter(null);
    const setter = side === 'user' ? setUserFutureTerms : setPartnerFutureTerms;
    setter((prev) => {
      const cur = prev[key] ?? { protection: 'unprotected' as PickProtectionType, isSwap: false };
      return { ...prev, [key]: { ...cur, ...patch } };
    });
  };

  const proposal: DraftNightTradeProposal = useMemo(
    () => ({
      partnerTeamId,
      userGivePickNumbers,
      partnerGivePickNumbers,
      userGiveFuturePicks: userFuturePicks
        .filter((p) => userGiveFutureKeys.includes(`${p.year}-${p.round}`))
        .map((p) => {
          const term = userFutureTerms[`${p.year}-${p.round}`];
          if (p.round !== '1R' || !term) return p;
          return {
            ...p,
            isSwap: term.isSwap || undefined,
            protection: term.isSwap ? undefined : term.protection,
          };
        }),
      partnerGiveFuturePicks: partnerFuturePicks
        .filter((p) => partnerGiveFutureKeys.includes(`${p.year}-${p.round}`))
        .map((p) => {
          const term = partnerFutureTerms[`${p.year}-${p.round}`];
          if (p.round !== '1R' || !term) return p;
          return {
            ...p,
            isSwap: term.isSwap || undefined,
            protection: term.isSwap ? undefined : term.protection,
          };
        }),
      userGivePlayerIds,
      partnerGivePlayerIds,
    }),
    [
      partnerTeamId,
      userGivePickNumbers,
      partnerGivePickNumbers,
      userFuturePicks,
      userGiveFutureKeys,
      userFutureTerms,
      partnerFuturePicks,
      partnerGiveFutureKeys,
      partnerFutureTerms,
      userGivePlayerIds,
      partnerGivePlayerIds,
    ]
  );

  const validation = useMemo(() => {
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

  const aiEval = useMemo(() => {
    if (!offseason || !userTeamId || !partnerTeam) return null;
    return evaluateDraftNightTradeAI({
      teams,
      userTeamId,
      offseason,
      proposal,
      seasonStartYear,
    });
  }, [teams, userTeamId, partnerTeam, offseason, proposal, seasonStartYear]);

  if (!offseason || !userTeam || !partnerTeam) return null;

  const canConfirm = leagueSettings.quickAutoNegotiation
    ? validation.valid && Boolean(aiEval?.accepted)
    : validation.valid;
  const ratioPct = aiEval ? Math.round(aiEval.ratio * 100) : 0;
  const thresholdPct = aiEval ? Math.round(aiEval.threshold * 100) : 97;

  const handleRequestAiCounter = () => {
    if (!userTeamId) return;
    const res = generateDraftModalCounterOffer({
      teams,
      userTeamId,
      offseason,
      proposal,
      cba,
      seasonStartYear,
    });
    setAiCounter(res);
  };

  const handleApplyAiCounter = () => {
    if (!aiCounter?.proposal) return;
    const next = aiCounter.proposal;
    setUserGivePickNumbers(next.userGivePickNumbers);
    setPartnerGivePickNumbers(next.partnerGivePickNumbers);
    setUserGiveFutureKeys(next.userGiveFuturePicks.map((p) => `${p.year}-${p.round}`));
    setPartnerGiveFutureKeys(next.partnerGiveFuturePicks.map((p) => `${p.year}-${p.round}`));
    setUserFutureTerms(buildTermMap(next.userGiveFuturePicks));
    setPartnerFutureTerms(buildTermMap(next.partnerGiveFuturePicks));
    setAiCounter(null);
  };

  const handleSubmit = async () => {
    if (leagueSettings.quickAutoNegotiation) {
      const ok = await executeDraftNightTrade(proposal);
      if (ok) onClose();
    } else {
      const opened = openNegotiationDialogue({
        domain: 'draft_trade',
        proposal,
      });
      if (opened) onClose();
    }
  };

  return (
    <div className="modal-backdrop modal-backdrop-mid" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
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
                  총 가치 {aiEval?.partnerReceivesValue ?? 0}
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
                  미래 드래프트 픽 ({offseason.draftYear + 1}~ · 1R 보호/스왑 설정 가능)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 155, overflowY: 'auto' }}>
                  {userFuturePicks.map((pk) => {
                    const key = `${pk.year}-${pk.round}`;
                    const checked = userGiveFutureKeys.includes(key);
                    const term = userFutureTerms[key] ?? { protection: 'unprotected' as PickProtectionType, isSwap: false };
                    const lbl = formatPickTransferLabel({
                      ...pk,
                      protection: term.isSwap ? undefined : term.protection,
                      isSwap: term.isSwap,
                    });
                    return (
                      <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <label className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStr(userGiveFutureKeys, key, setUserGiveFutureKeys)}
                            />
                            <span>{checked ? lbl : `${pk.year} ${pk.round}`}</span>
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              {pk.desc.slice(0, 22)}
                            </span>
                          </span>
                          <span className="badge badge-muted">{pk.round}</span>
                        </label>
                        {checked && pk.round === '1R' && (
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', paddingLeft: 22 }}>
                            {(['unprotected', 'top4', 'top10', 'lottery'] as PickProtectionType[]).map((prot) => (
                              <button
                                key={prot}
                                type="button"
                                className={`btn btn-sm ${!term.isSwap && term.protection === prot ? 'btn-primary' : ''}`}
                                style={{ padding: '1px 6px', fontSize: 10 }}
                                onClick={() => setTerm('user', key, { protection: prot, isSwap: false })}
                              >
                                {prot === 'unprotected'
                                  ? '비보호'
                                  : prot === 'top4'
                                    ? 'Top-4'
                                    : prot === 'top10'
                                      ? 'Top-10'
                                      : '로터리'}
                              </button>
                            ))}
                            <button
                              type="button"
                              className={`btn btn-sm ${term.isSwap ? 'btn-sky' : ''}`}
                              style={{ padding: '1px 6px', fontSize: 10 }}
                              onClick={() => setTerm('user', key, { isSwap: !term.isSwap })}
                            >
                              스왑
                            </button>
                          </div>
                        )}
                      </div>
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
                            {formatMillions(pl.salary)}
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
                  총 가치 {aiEval?.partnerGivesValue ?? 0}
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
                  미래 드래프트 픽 ({offseason.draftYear + 1}~ · 1R 보호/스왑 설정 가능)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4, maxHeight: 155, overflowY: 'auto' }}>
                  {partnerFuturePicks.map((pk) => {
                    const key = `${pk.year}-${pk.round}`;
                    const checked = partnerGiveFutureKeys.includes(key);
                    const term = partnerFutureTerms[key] ?? { protection: 'unprotected' as PickProtectionType, isSwap: false };
                    const lbl = formatPickTransferLabel({
                      ...pk,
                      protection: term.isSwap ? undefined : term.protection,
                      isSwap: term.isSwap,
                    });
                    return (
                      <div key={key} style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                        <label className={`draft-asset-row ${checked ? 'selected' : ''}`}>
                          <span style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStr(partnerGiveFutureKeys, key, setPartnerGiveFutureKeys)}
                            />
                            <span>{checked ? lbl : `${pk.year} ${pk.round}`}</span>
                            <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              {pk.desc.slice(0, 22)}
                            </span>
                          </span>
                          <span className="badge badge-muted">{pk.round}</span>
                        </label>
                        {checked && pk.round === '1R' && (
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', paddingLeft: 22 }}>
                            {(['unprotected', 'top4', 'top10', 'lottery'] as PickProtectionType[]).map((prot) => (
                              <button
                                key={prot}
                                type="button"
                                className={`btn btn-sm ${!term.isSwap && term.protection === prot ? 'btn-primary' : ''}`}
                                style={{ padding: '1px 6px', fontSize: 10 }}
                                onClick={() => setTerm('partner', key, { protection: prot, isSwap: false })}
                              >
                                {prot === 'unprotected'
                                  ? '비보호'
                                  : prot === 'top4'
                                    ? 'Top-4'
                                    : prot === 'top10'
                                      ? 'Top-10'
                                      : '로터리'}
                              </button>
                            ))}
                            <button
                              type="button"
                              className={`btn btn-sm ${term.isSwap ? 'btn-sky' : ''}`}
                              style={{ padding: '1px 6px', fontSize: 10 }}
                              onClick={() => setTerm('partner', key, { isSwap: !term.isSwap })}
                            >
                              스왑
                            </button>
                          </div>
                        )}
                      </div>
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
                            {formatMillions(pl.salary)}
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
                <span className={`badge ${aiEval?.accepted ? 'badge-green' : 'badge-amber'}`}>
                  AI 가치 비율 {ratioPct}% (요구 기준 {thresholdPct}%)
                </span>
              </div>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                상대 단장: {partnerTeam.gm.name} · 기조: {partnerTeam.gm.direction}
              </span>
            </div>

            <div className="rating-bar-bg" style={{ height: 7 }}>
              <div
                className="rating-bar-fill"
                style={{
                  width: `${Math.min(100, Math.round((ratioPct / Math.max(1, thresholdPct)) * 100))}%`,
                  background: aiEval?.accepted ? '#4ade80' : ratioPct >= thresholdPct - 14 ? '#fdb927' : '#e8174b',
                }}
              />
            </div>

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

            {aiCounter && (
              <div
                id="draft-modal-ai-counter-card"
                style={{
                  padding: '9px 11px',
                  borderRadius: 6,
                  background: aiCounter.found ? 'rgba(56, 189, 248, 0.12)' : 'rgba(245, 158, 11, 0.1)',
                  border: `1px solid ${aiCounter.found ? 'rgba(56, 189, 248, 0.45)' : 'rgba(245, 158, 11, 0.4)'}`,
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                  flexWrap: 'wrap',
                }}
              >
                <div style={{ fontSize: 12, color: 'var(--text-primary)', flex: 1 }}>
                  <div style={{ fontWeight: 700, color: aiCounter.found ? '#7dd3fc' : '#fde68a', marginBottom: 2 }}>
                    {aiCounter.found
                      ? `✨ AI 보호 픽 · 스왑 역제안 (+ ${aiCounter.addedLabels.join(' + ')})`
                      : 'AI 픽 역제안 불가'}
                  </div>
                  <div>{aiCounter.gmQuote}</div>
                </div>
                {aiCounter.found && aiCounter.proposal && (
                  <button
                    id="btn-apply-draft-modal-counter"
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={handleApplyAiCounter}
                  >
                    역제안 즉시 적용
                  </button>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
              <button type="button" className="btn" onClick={onClose}>
                취소
              </button>
              <button
                id="btn-draft-modal-ai-counter"
                type="button"
                className="btn btn-sky"
                disabled={!validation.valid || Boolean(aiEval?.accepted)}
                onClick={handleRequestAiCounter}
              >
                <Sparkles size={13} />
                AI 보호 픽 · 스왑 역제안
              </button>
              <button
                id="btn-confirm-draft-trade"
                type="button"
                className="btn btn-primary"
                disabled={!canConfirm}
                onClick={handleSubmit}
              >
                <ArrowLeftRight size={14} />
                {leagueSettings.quickAutoNegotiation
                  ? '드래프트 당일 트레이드 공식 확정!'
                  : '💬 드래프트 워룸 협상실 입장'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
