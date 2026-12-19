import { useMemo, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  FileSignature,
  Scale,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import {
  buildTeamMultiYearCapSheet,
  evaluateExtensionEligibility,
  evaluateExtensionOffer,
  formatSeasonLabel,
  getTeamOptionDecisions,
} from '../../state/facades/cbaFacade';
import { useGameStore } from '../../state/gameStore';
import type { ContractOptionType, ContractYearEntry } from '../../types/game';
import { formatMillions, formatMillionsShort } from '../../utils/format';

function renderCapCell(cell: ContractYearEntry) {
  if (cell.status === 'UFA') {
    return (
      <span
        className="badge"
        style={{
          background: 'rgba(232, 23, 75, 0.14)',
          border: '1px solid rgba(232, 23, 75, 0.38)',
          color: '#fb7185',
          fontSize: 10.5,
        }}
      >
        UFA 만료
      </span>
    );
  }
  if (cell.status === 'RFA') {
    return (
      <span
        className="badge"
        style={{
          background: 'rgba(168, 85, 247, 0.16)',
          border: '1px solid rgba(192, 132, 252, 0.42)',
          color: '#d8b4fe',
          fontSize: 10.5,
        }}
      >
        RFA 만료
      </span>
    );
  }
  if (cell.status === 'two_way') {
    return (
      <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
        {formatMillionsShort(cell.salary)} <span style={{ fontSize: 10 }}>(2W)</span>
      </span>
    );
  }
  if (cell.status === 'PO') {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
          {formatMillionsShort(cell.salary)}
        </span>
        <span
          className="badge badge-amber"
          style={{ fontSize: 9.5, padding: '1px 5px' }}
          title="플레이어 옵션 (선수 결정)"
        >
          PO
        </span>
      </div>
    );
  }
  if (cell.status === 'TO') {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
        <span className="font-mono" style={{ fontWeight: 700, color: '#4ade80' }}>
          {formatMillionsShort(cell.salary)}
        </span>
        <span
          className="badge badge-green"
          style={{ fontSize: 9.5, padding: '1px 5px' }}
          title="팀 옵션 (구단 결정)"
        >
          TO
        </span>
      </div>
    );
  }
  return (
    <span className="font-mono" style={{ color: '#bae6fd', fontWeight: 600 }}>
      {formatMillionsShort(cell.salary)}
    </span>
  );
}

interface OfferDraft {
  playerId: string;
  years: number;
  salary: number;
  option: ContractOptionType;
  ntc: boolean;
}

interface MultiYearCapPanelProps {
  onOpenPlanner?: () => void;
}

export function MultiYearCapPanel({ onOpenPlanner }: MultiYearCapPanelProps = {}) {
  const {
    teams,
    userTeamId,
    cba,
    seasonStartYear,
    leagueSettings,
    openPlayerProfile,
    offerContractExtension,
    openNegotiationDialogue,
    decideTeamOption,
    requestPlayerOptionDecision,
  } = useGameStore();

  const team = teams.find((t) => t.id === userTeamId);

  const capSheet = useMemo(() => {
    if (!team) return null;
    return buildTeamMultiYearCapSheet(
      team,
      cba,
      seasonStartYear,
      leagueSettings.capGrowthRatePct,
      5
    );
  }, [team, cba, seasonStartYear, leagueSettings.capGrowthRatePct]);

  const eligiblePlayers = useMemo(() => {
    if (!team) return [];
    return team.players
      .filter((p) => evaluateExtensionEligibility(p, team, cba, seasonStartYear).eligible)
      .sort((a, b) => b.ovr - a.ovr || b.salary - a.salary);
  }, [team, cba, seasonStartYear]);

  const optionItems = useMemo(() => {
    if (!team) return [];
    return getTeamOptionDecisions(team, cba, seasonStartYear);
  }, [team, cba, seasonStartYear]);

  const [selectedExtPlayerId, setSelectedExtPlayerId] = useState<string>(
    () => eligiblePlayers[0]?.id ?? ''
  );
  const [offerDraft, setOfferDraft] = useState<OfferDraft | null>(null);

  const activeExtPlayer =
    eligiblePlayers.find((p) => p.id === selectedExtPlayerId) ?? eligiblePlayers[0] ?? null;

  const activeEligibility = useMemo(() => {
    if (!team || !activeExtPlayer) return null;
    return evaluateExtensionEligibility(activeExtPlayer, team, cba, seasonStartYear);
  }, [team, activeExtPlayer, cba, seasonStartYear]);

  const defaultYears = activeEligibility
    ? Math.min(activeEligibility.maxYears, activeEligibility.kind === 'rookie_max' ? 5 : 4)
    : 4;
  const defaultSalary = activeEligibility?.recommendedSalary ?? 20_000_000;

  const isDraftForActive = Boolean(activeExtPlayer && offerDraft?.playerId === activeExtPlayer.id);
  const extYears = isDraftForActive && offerDraft ? offerDraft.years : defaultYears;
  const extSalary = isDraftForActive && offerDraft ? offerDraft.salary : defaultSalary;
  const extOption: ContractOptionType = isDraftForActive && offerDraft ? offerDraft.option : 'none';
  const extNtc = isDraftForActive && offerDraft ? offerDraft.ntc : false;

  const patchOffer = (patch: Partial<Omit<OfferDraft, 'playerId'>>) => {
    if (!activeExtPlayer) return;
    setOfferDraft({
      playerId: activeExtPlayer.id,
      years: patch.years ?? extYears,
      salary: patch.salary ?? extSalary,
      option: patch.option ?? extOption,
      ntc: patch.ntc ?? extNtc,
    });
  };

  const setExtYears = (years: number) => patchOffer({ years });
  const setExtSalary = (salary: number) => patchOffer({ salary });
  const setExtOption = (option: ContractOptionType) => patchOffer({ option });
  const setExtNtc = (updater: (prev: boolean) => boolean) => patchOffer({ ntc: updater(extNtc) });

  const liveEval = useMemo(() => {
    if (!team || !activeExtPlayer || !activeEligibility) return null;
    return evaluateExtensionOffer(activeExtPlayer, team, cba, seasonStartYear, {
      years: extYears,
      firstYearSalary: extSalary,
      option: extOption,
      hasNtc: extNtc,
    });
  }, [team, activeExtPlayer, activeEligibility, cba, seasonStartYear, extYears, extSalary, extOption, extNtc]);

  if (!team || !capSheet) return null;

  const nextYearSummary = capSheet.summaries[1];
  const probColor =
    (liveEval?.probability ?? 0) >= 80
      ? '#4ade80'
      : (liveEval?.probability ?? 0) >= 60
        ? '#38bdf8'
        : (liveEval?.probability ?? 0) >= 40
          ? '#fdb927'
          : '#fb7185';

  return (
    <div id="multiyear-cap-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top 4 KPI Summary Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">{nextYearSummary?.seasonLabel ?? '차기 시즌'} 예상 캡 스페이스</div>
          <div
            className="kpi-value font-mono"
            style={{ color: (nextYearSummary?.projectedCapSpace ?? 0) > 0 ? '#4ade80' : '#38bdf8' }}
          >
            {(nextYearSummary?.projectedCapSpace ?? 0) > 0
              ? `+${formatMillions(nextYearSummary.projectedCapSpace)}`
              : '$0.0M (오버캡)'}
          </div>
          <div className="kpi-sub">
            보장만 기준 여유분 +{formatMillions(nextYearSummary?.guaranteedCapSpace ?? 0)} · 캡 인상 +{leagueSettings.capGrowthRatePct}%/년
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">연장 계약 협상 가능 선수</div>
          <div className="kpi-value font-mono" style={{ color: '#fdb927' }}>
            {capSheet.eligibleExtensionCount}명
          </div>
          <div className="kpi-sub">루키 스케일 맥스 · 베테랑 140% 사전 연장 대상</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">다가오는 옵션 결정 (TO / PO)</div>
          <div className="kpi-value font-mono" style={{ color: '#38bdf8' }}>
            {optionItems.length}건
          </div>
          <div className="kpi-sub">
            차기 시즌 즉시 결정 {capSheet.pendingNextYearOptionCount}건 · 미래 옵션 포함
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">{capSheet.seasonLabels[2]} 3년차 예상 총 페이롤</div>
          <div className="kpi-value font-mono">
            {formatMillions(capSheet.summaries[2]?.totalCommittedPayroll ?? 0)}
          </div>
          <div className="kpi-sub">
            예상 캡 {formatMillions(capSheet.summaries[2]?.projectedSalaryCap ?? 0)} ·{' '}
            <strong style={{ color: '#4ade80' }}>{capSheet.summaries[2]?.statusLabel}</strong>
          </div>
        </div>
      </div>

      {/* 5-Year Multi-Year Salary Cap Table */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="panel-title">
            <CalendarRange size={17} color="#38bdf8" />
            5개년 샐러리캡 전망표 ({capSheet.seasonLabels[0]} ~ {capSheet.seasonLabels[4]})
          </h2>
          <div style={{ display: 'flex', gap: 10, fontSize: 11, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ color: '#bae6fd' }}>● 보장 계약</span>
            <span style={{ color: '#fdb927' }}>● PO 플레이어 옵션</span>
            <span style={{ color: '#4ade80' }}>● TO 팀 옵션</span>
            <span style={{ color: '#fb7185' }}>● UFA</span>
            <span style={{ color: '#d8b4fe' }}>● RFA</span>
            {onOpenPlanner && (
              <button
                id="btn-jump-five-year-planner"
                type="button"
                className="btn btn-sm btn-sky"
                style={{ fontSize: 11, padding: '3px 9px' }}
                onClick={onOpenPlanner}
              >
                📈 5개년 사치세 시뮬레이터 열기
              </button>
            )}
          </div>
        </div>

        <div className="table-wrap">
          <table id="multiyear-cap-table" className="data-table">
            <thead>
              <tr>
                <th>선수명</th>
                <th>포지션 · 나이</th>
                <th>OVR</th>
                {capSheet.seasonLabels.map((lbl) => (
                  <th key={lbl} className="font-mono">
                    {lbl}
                  </th>
                ))}
                <th>옵션 · 계약 상태</th>
                <th>빠른 협상</th>
              </tr>
            </thead>
            <tbody>
              {capSheet.rows.map((row) => (
                <tr key={row.player.id}>
                  <td>
                    <button
                      type="button"
                      className="player-link"
                      style={{ fontWeight: 700, textAlign: 'left' }}
                      onClick={() => openPlayerProfile(row.player.id)}
                    >
                      {row.player.name}
                    </button>
                  </td>
                  <td className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {row.player.pos} · {row.player.age}세
                  </td>
                  <td
                    className="font-mono"
                    style={{
                      fontWeight: 800,
                      color: row.player.ovr >= 88 ? '#fdb927' : row.player.ovr >= 80 ? '#38bdf8' : 'var(--text-primary)',
                    }}
                  >
                    {row.player.ovr}
                  </td>
                  {row.schedule.map((cell) => (
                    <td key={cell.seasonStartYear}>{renderCapCell(cell)}</td>
                  ))}
                  <td>
                    <span className={`badge badge-${row.nextActionTone}`} style={{ fontSize: 10.5 }}>
                      {row.nextActionBadge}
                    </span>
                  </td>
                  <td>
                    {row.extensionEligible ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-sky"
                        style={{ padding: '2px 8px', fontSize: 11 }}
                        onClick={() => setSelectedExtPlayerId(row.player.id)}
                      >
                        연장 협상
                      </button>
                    ) : (
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr style={{ background: 'rgba(14, 165, 233, 0.08)', fontWeight: 800 }}>
                <td colSpan={3}>합계 보장 급여 (Guaranteed)</td>
                {capSheet.summaries.map((s) => (
                  <td key={s.seasonStartYear} className="font-mono" style={{ color: '#bae6fd' }}>
                    {formatMillions(s.guaranteedPayroll)}
                  </td>
                ))}
                <td colSpan={2} style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  PO/TO 제외 확정액
                </td>
              </tr>
              <tr style={{ background: 'rgba(15, 23, 42, 0.75)', fontWeight: 800 }}>
                <td colSpan={3}>옵션 포함 총 페이롤 (Total)</td>
                {capSheet.summaries.map((s) => (
                  <td
                    key={s.seasonStartYear}
                    className="font-mono"
                    style={{
                      color:
                        s.statusTone === 'red'
                          ? '#fb7185'
                          : s.statusTone === 'amber'
                            ? '#fdb927'
                            : '#4ade80',
                    }}
                  >
                    {formatMillions(s.totalCommittedPayroll)}
                  </td>
                ))}
                <td colSpan={2} style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  PO + TO 합산
                </td>
              </tr>
              <tr style={{ background: 'rgba(253, 185, 39, 0.06)' }}>
                <td colSpan={3} style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  예상 샐러리캡 기준선 (+{leagueSettings.capGrowthRatePct}%/년)
                </td>
                {capSheet.summaries.map((s) => (
                  <td key={s.seasonStartYear} className="font-mono" style={{ fontSize: 12, color: '#94a3b8' }}>
                    {formatMillions(s.projectedSalaryCap)}
                  </td>
                ))}
                <td colSpan={2} style={{ fontSize: 11, color: '#4ade80', fontWeight: 700 }}>
                  {nextYearSummary && nextYearSummary.projectedCapSpace > 0
                    ? `${nextYearSummary.seasonLabel} +${formatMillions(nextYearSummary.projectedCapSpace)}`
                    : '캡 타이트 구간'}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Bottom Split Panel: Extension Desk (Left) + TO/PO Option Decision Center (Right) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT: Extension Negotiation Desk */}
        <div id="extension-negotiation-panel" className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="panel-title">
              <FileSignature size={16} color="#fdb927" />
              루키 · 베테랑 연장 계약 협상 (Extension Desk)
            </h2>
            {activeEligibility && (
              <span className="badge badge-amber" style={{ fontSize: 10.5 }}>
                {activeEligibility.kindLabel}
              </span>
            )}
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {eligiblePlayers.length === 0 || !activeExtPlayer || !activeEligibility || !liveEval ? (
              <div className="settings-card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                현재 연장 계약 협상이 가능한 선수가 없습니다. (모든 대상 선수가 이미 연장 체결 또는 협상 완료 상태)
              </div>
            ) : (
              <>
                <label className="god-field">
                  <span>연장 협상 대상 선수 ({eligiblePlayers.length}명 가능)</span>
                  <select
                    id="select-extension-player"
                    className="search-input"
                    value={activeExtPlayer.id}
                    onChange={(e) => setSelectedExtPlayerId(e.target.value)}
                  >
                    {eligiblePlayers.map((p) => {
                      const el = evaluateExtensionEligibility(p, team, cba, seasonStartYear);
                      return (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.pos} · {p.age}세 · OVR {p.ovr}) — 현 {formatMillionsShort(p.salary)} ·{' '}
                          {formatSeasonLabel(el.extensionStartYear)}부터 연장
                        </option>
                      );
                    })}
                  </select>
                </label>

                {/* Contract Years & Salary Sliders */}
                <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong style={{ fontSize: 13.5, color: '#38bdf8' }}>
                          제안 규모: {extYears}년 총 {formatMillions(liveEval.totalValue)}
                        </strong>
                        {activeEligibility.yos !== undefined && (
                          <span className="badge badge-muted" style={{ fontSize: 10 }}>
                            NBA {activeEligibility.yos}년차 (상한 {Math.round((activeEligibility.maxCapPct ?? 0.25) * 100)}%)
                          </span>
                        )}
                        {activeEligibility.supermaxEligible && (
                          <span className="badge badge-amber" style={{ fontSize: 10 }}>
                            👑 슈퍼맥스 DVPE 35% 자격
                          </span>
                        )}
                        {activeEligibility.roseRuleEligible && (
                          <span className="badge badge-green" style={{ fontSize: 10 }}>
                            🌹 로즈 룰 30% 자격
                          </span>
                        )}
                      </div>
                      <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        시작 시즌: {formatSeasonLabel(activeEligibility.extensionStartYear)} · 연 +8% 인상
                      </span>
                    </div>
                    {activeEligibility.eligibilityNote && (
                      <div style={{ fontSize: 11, color: activeEligibility.supermaxEligible || activeEligibility.roseRuleEligible ? '#fdb927' : 'var(--text-muted)' }}>
                        CBA 맥스 근거: {activeEligibility.eligibilityNote}
                      </div>
                    )}

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span>연장 기간</span>
                      <strong className="font-mono" style={{ color: '#fdb927' }}>{extYears}년</strong>
                    </div>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {Array.from(
                        { length: activeEligibility.maxYears - activeEligibility.minYears + 1 },
                        (_, i) => activeEligibility.minYears + i
                      ).map((yr) => (
                        <button
                          key={yr}
                          type="button"
                          className={`btn btn-sm ${extYears === yr ? 'btn-primary' : ''}`}
                          style={{ flex: 1, justifyContent: 'center' }}
                          onClick={() => setExtYears(yr)}
                        >
                          {yr}년
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                      <span>연장 첫해 연봉 ({formatSeasonLabel(activeEligibility.extensionStartYear)})</span>
                      <strong className="font-mono" style={{ color: '#4ade80' }}>
                        {formatMillions(extSalary)}
                      </strong>
                    </div>
                    <input
                      id="slider-extension-salary"
                      type="range"
                      min={activeEligibility.minFirstYearSalary}
                      max={activeEligibility.maxFirstYearSalary}
                      step={500_000}
                      value={extSalary}
                      onChange={(e) => setExtSalary(Number(e.target.value))}
                      className="settings-range"
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                      <span>최소 {formatMillionsShort(activeEligibility.minFirstYearSalary)}</span>
                      <span>권장 {formatMillionsShort(activeEligibility.recommendedSalary)}</span>
                      <span>CBA 상한 {formatMillionsShort(activeEligibility.maxFirstYearSalary)}</span>
                    </div>
                  </div>

                  {/* Option & NTC Clauses */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      {(['none', 'PO', 'TO'] as ContractOptionType[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          className={`btn btn-sm ${extOption === opt ? 'btn-sky' : ''}`}
                          onClick={() => setExtOption(opt)}
                        >
                          {opt === 'none' ? '옵션 없음' : opt === 'PO' ? '최종년 PO' : '최종년 TO'}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className={`btn btn-sm ${extNtc ? 'btn-primary' : ''}`}
                      onClick={() => setExtNtc((v) => !v)}
                    >
                      <ShieldCheck size={13} /> NTC {extNtc ? '포함' : '미포함'}
                    </button>
                  </div>
                </div>

                {/* Acceptance Probability Meter */}
                <div className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 13 }}>선수 수락 예상 확률</strong>
                    <span className="font-mono" style={{ fontSize: 16, fontWeight: 900, color: probColor }}>
                      {liveEval.probability}% · {liveEval.verdictLabel}
                    </span>
                  </div>
                  <div style={{ height: 8, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${liveEval.probability}%`,
                        height: '100%',
                        background: probColor,
                        borderRadius: 99,
                        transition: 'width 0.18s ease',
                      }}
                    />
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {liveEval.reasons.map((r, idx) => (
                      <div key={idx}>• {r}</div>
                    ))}
                  </div>
                  <div style={{ fontSize: 11, color: '#7dd3fc' }}>
                    체결 시 새 계약: <strong className="font-mono">{liveEval.previewContractString}</strong>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    id="btn-offer-extension-max"
                    type="button"
                    className="btn btn-sm btn-sky"
                    onClick={() =>
                      patchOffer({
                        years: activeEligibility.maxYears,
                        salary: activeEligibility.maxFirstYearSalary,
                        option: 'PO',
                      })
                    }
                  >
                    <Sparkles size={13} /> 최고 조건(맥스) 세팅
                  </button>
                  <button
                    id="btn-submit-extension-offer"
                    type="button"
                    className="btn btn-primary"
                    style={{ flex: 1, justifyContent: 'center' }}
                    onClick={() => {
                      const extPayload = {
                        years: extYears,
                        firstYearSalary: extSalary,
                        option: extOption,
                        hasNtc: extNtc,
                      };
                      if (leagueSettings.quickAutoNegotiation) {
                        void offerContractExtension(activeExtPlayer.id, extPayload);
                      } else {
                        openNegotiationDialogue({
                          domain: 'contract_extension',
                          playerId: activeExtPlayer.id,
                          offer: extPayload,
                        });
                      }
                    }}
                  >
                    {leagueSettings.quickAutoNegotiation
                      ? `✍️ 연장 계약 공식 제안 (${extYears}년 ${formatMillionsShort(liveEval.totalValue)})`
                      : `💬 연장 계약 협상실 입장 (${extYears}년 ${formatMillionsShort(liveEval.totalValue)})`}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* RIGHT: Team Option (TO) & Player Option (PO) Decision Center */}
        <div id="option-decision-panel" className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="panel-title">
              <Scale size={16} color="#4ade80" />
              팀 옵션(TO) 실행/거절 & 플레이어 옵션(PO) 결정
            </h2>
            <span className="badge badge-sky font-mono">대기 {optionItems.length}건</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {optionItems.length === 0 ? (
              <div className="settings-card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-muted)' }}>
                현재 로스터에 결정 대기 중인 팀 옵션(TO) 또는 플레이어 옵션(PO)이 없습니다.
              </div>
            ) : (
              optionItems.map((item) => (
                <div
                  key={`${item.player.id}-${item.targetSeasonStartYear}`}
                  className="settings-card"
                  style={{
                    borderColor:
                      item.optionType === 'TO'
                        ? 'rgba(74, 222, 128, 0.4)'
                        : 'rgba(253, 185, 39, 0.4)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 13.5 }}>{item.player.name}</strong>
                      <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                        {item.player.pos} · OVR {item.player.ovr}
                      </span>
                      <span className={`badge ${item.optionType === 'TO' ? 'badge-green' : 'badge-amber'}`}>
                        {item.targetSeasonLabel} {item.optionType} ({formatMillionsShort(item.optionSalary)})
                      </span>
                    </div>
                    {item.isImmediateNextSeason && (
                      <span className="badge badge-red" style={{ fontSize: 10 }}>
                        차기 시즌 결정 대상
                      </span>
                    )}
                  </div>

                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                    {item.recommendationNote}
                  </div>

                  {item.optionType === 'TO' ? (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                      <button
                        id={`btn-to-exercise-${item.player.id}`}
                        type="button"
                        className="btn btn-sm btn-primary"
                        style={{ background: '#16a34a', borderColor: '#22c55e', flex: 1, justifyContent: 'center' }}
                        onClick={() =>
                          decideTeamOption(item.player.id, item.targetSeasonStartYear, 'exercised')
                        }
                      >
                        <CheckCircle2 size={13} /> 팀 옵션 실행 (보장 확정)
                      </button>
                      <button
                        id={`btn-to-decline-${item.player.id}`}
                        type="button"
                        className="btn btn-sm"
                        style={{ borderColor: 'rgba(232, 23, 75, 0.5)', color: '#fb7185', flex: 1, justifyContent: 'center' }}
                        onClick={() =>
                          decideTeamOption(item.player.id, item.targetSeasonStartYear, 'declined')
                        }
                      >
                        <XCircle size={13} /> 옵션 거절 (FA 방출 · 캡 확보)
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                        <span>선수 옵트아웃(FA 진출) 예상 확률</span>
                        <strong className="font-mono" style={{ color: item.poOptOutPct >= 60 ? '#fb7185' : '#4ade80' }}>
                          옵트아웃 {item.poOptOutPct}% / 옵트인 {100 - item.poOptOutPct}%
                        </strong>
                      </div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <button
                          id={`btn-po-resolve-${item.player.id}`}
                          type="button"
                          className="btn btn-sm btn-sky"
                          style={{ flex: 1, justifyContent: 'center' }}
                          onClick={() =>
                            requestPlayerOptionDecision(item.player.id, item.targetSeasonStartYear)
                          }
                        >
                          선수 PO 결정 요청 (옵트인/아웃 확정)
                        </button>
                        {eligiblePlayers.some((p) => p.id === item.player.id) && (
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setSelectedExtPlayerId(item.player.id)}
                          >
                            PO 대체 연장 협상
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
