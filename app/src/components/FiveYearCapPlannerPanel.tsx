import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bookmark,
  CheckCircle2,
  Flame,
  MessageSquare,
  Plus,
  RotateCcw,
  Save,
  Scissors,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  buildFiveYearPresetScenario,
  createDefaultFiveYearScenario,
  simulateFiveYearCapPlan,
  type CapTierId,
  type FiveYearCapYearProjection,
  type FiveYearPlannerScenario,
  type FiveYearPresetId,
  type SimulatedSigningItem,
} from '../engine/fiveYearCapPlannerEngine';
import { formatSeasonLabel } from '../engine/contractEngine';
import { useGameStore } from '../store/gameStore';
import type { SavedCapPlanBookmark } from '../types/game';
import { formatMillions, formatMillionsShort } from '../utils/format';

function tierStyle(tier: CapTierId): { color: string; bg: string; border: string } {
  switch (tier) {
    case 'second_apron':
      return { color: '#fda4af', bg: 'rgba(232,23,75,0.18)', border: 'rgba(232,23,75,0.5)' };
    case 'first_apron':
      return { color: '#fdba74', bg: 'rgba(249,115,22,0.16)', border: 'rgba(249,115,22,0.45)' };
    case 'taxpayer':
      return { color: '#fde047', bg: 'rgba(253,185,39,0.16)', border: 'rgba(253,185,39,0.45)' };
    case 'over_cap':
      return { color: '#7dd3fc', bg: 'rgba(56,189,248,0.14)', border: 'rgba(56,189,248,0.4)' };
    default:
      return { color: '#6ee7b7', bg: 'rgba(52,211,153,0.16)', border: 'rgba(52,211,153,0.45)' };
  }
}

function formatSignedMillions(delta: number): string {
  if (Math.abs(delta) < 50_000) return '$0.0M';
  return `${delta > 0 ? '+' : '-'}${formatMillions(Math.abs(delta))}`;
}

export function FiveYearCapPlannerPanel() {
  const {
    teams,
    userTeamId,
    cba,
    frontOffice,
    currentDate,
    seasonStartYear,
    leagueSettings,
    pendingPlannerTrade,
    savedCapPlanScenarios,
    clearPendingPlannerTrade,
    saveCapPlanBookmark,
    deleteCapPlanBookmark,
    openNegotiationDialogue,
    requestOwnerBudgetException,
  } = useGameStore();

  const team = teams.find((t) => t.id === userTeamId);

  const [scenario, setScenario] = useState<FiveYearPlannerScenario>(() =>
    createDefaultFiveYearScenario(leagueSettings.capGrowthRatePct)
  );
  const [activePreset, setActivePreset] = useState<FiveYearPresetId>('baseline');
  const [selectedYearIdx, setSelectedYearIdx] = useState<number>(0);
  const [bookmarkName, setBookmarkName] = useState<string>('');

  // Derive active scenario merging any live linked Trade Machine proposal without cascading effects
  const effectiveScenario = useMemo<FiveYearPlannerScenario>(() => {
    if (pendingPlannerTrade && !scenario.simulatedTradeProposal) {
      return {
        ...scenario,
        simulatedTradeProposal: pendingPlannerTrade.proposal,
        simulatedTradeLabel: pendingPlannerTrade.label,
      };
    }
    return scenario;
  }, [scenario, pendingPlannerTrade]);

  // Add simulated FA/Extension form state
  const [draftLabel, setDraftLabel] = useState('가상 FA / 연장 보강');
  const [draftStartOffset, setDraftStartOffset] = useState<number>(0);
  const [draftYears, setDraftYears] = useState<number>(3);
  const [draftSalaryM, setDraftSalaryM] = useState<number>(18);
  const [draftRaisePct, setDraftRaisePct] = useState<number>(0.05);

  const plan = useMemo(() => {
    if (!team) return null;
    return simulateFiveYearCapPlan({
      team,
      allTeams: teams,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      scenario: effectiveScenario,
      horizon: 5,
    });
  }, [team, teams, cba, frontOffice, currentDate, seasonStartYear, effectiveScenario]);

  if (!team || !plan) return null;

  const selectedYear = plan.years[selectedYearIdx] ?? plan.years[0];
  const y0 = plan.years[0];
  const hasLinkedTrade = Boolean(
    effectiveScenario.simulatedTradeProposal &&
      effectiveScenario.simulatedTradeProposal.playerTransfers.length > 0
  );
  const hasWhatIfChanges =
    Object.keys(effectiveScenario.optionOverrides).length > 0 ||
    effectiveScenario.simulatedStretchPlayerIds.length > 0 ||
    effectiveScenario.simulatedSignings.length > 0 ||
    hasLinkedTrade;

  const applyPreset = (preset: FiveYearPresetId) => {
    const next = buildFiveYearPresetScenario({
      preset,
      team,
      cba,
      frontOffice,
      currentDate,
      seasonStartYear,
      baseCapGrowthPct: scenario.capGrowthRatePct,
    });
    setScenario({
      ...next,
      simulatedTradeProposal: preset === 'baseline' ? null : scenario.simulatedTradeProposal,
      simulatedTradeLabel: preset === 'baseline' ? undefined : scenario.simulatedTradeLabel,
    });
    if (preset === 'baseline') {
      clearPendingPlannerTrade();
    }
    setActivePreset(preset);
  };

  const handleSaveBookmark = () => {
    const label =
      bookmarkName.trim() ||
      (effectiveScenario.simulatedTradeLabel
        ? `${effectiveScenario.simulatedTradeLabel} 플랜`
        : `시나리오 #${savedCapPlanScenarios.length + 1}`);
    const bm: SavedCapPlanBookmark = {
      id: `cap-bm-${Date.now()}`,
      name: label,
      savedDate: currentDate,
      capGrowthRatePct: effectiveScenario.capGrowthRatePct,
      optionOverrides: { ...effectiveScenario.optionOverrides },
      simulatedStretchPlayerIds: [...effectiveScenario.simulatedStretchPlayerIds],
      simulatedSignings: effectiveScenario.simulatedSignings.map((s) => ({ ...s })),
      includeIncompleteRosterCharge: effectiveScenario.includeIncompleteRosterCharge,
      tradeLabel: effectiveScenario.simulatedTradeLabel,
      tradeProposal: effectiveScenario.simulatedTradeProposal
        ? structuredClone(effectiveScenario.simulatedTradeProposal)
        : null,
      summaryTax5yr: plan.totals.totalFiveYearLuxuryTax,
      repeaterYearsCount: plan.totals.repeaterYearsCount,
      secondApronYearsCount: plan.totals.secondApronYearsCount,
    };
    saveCapPlanBookmark(bm);
    setBookmarkName('');
  };

  const handleLoadBookmark = (bm: SavedCapPlanBookmark) => {
    setScenario({
      capGrowthRatePct: bm.capGrowthRatePct,
      optionOverrides: { ...bm.optionOverrides },
      simulatedStretchPlayerIds: [...bm.simulatedStretchPlayerIds],
      simulatedSignings: bm.simulatedSignings.map((s) => ({ ...s })),
      includeIncompleteRosterCharge: bm.includeIncompleteRosterCharge,
      simulatedTradeProposal: bm.tradeProposal ? structuredClone(bm.tradeProposal) : null,
      simulatedTradeLabel: bm.tradeLabel,
    });
    setActivePreset('baseline');
  };

  const toggleOptionDecline = (key: string) => {
    setActivePreset('baseline');
    setScenario((prev) => {
      const cur = prev.optionOverrides[key] ?? 'default';
      const nextOverrides = { ...prev.optionOverrides };
      if (cur === 'decline') {
        delete nextOverrides[key];
      } else {
        nextOverrides[key] = 'decline';
      }
      return { ...prev, optionOverrides: nextOverrides };
    });
  };

  const toggleSimulatedStretch = (playerId: string) => {
    setActivePreset('baseline');
    setScenario((prev) => {
      const exists = prev.simulatedStretchPlayerIds.includes(playerId);
      return {
        ...prev,
        simulatedStretchPlayerIds: exists
          ? prev.simulatedStretchPlayerIds.filter((id) => id !== playerId)
          : [...prev.simulatedStretchPlayerIds, playerId],
      };
    });
  };

  const addSimulatedSigning = () => {
    if (scenario.simulatedSignings.length >= 4) return;
    const item: SimulatedSigningItem = {
      id: `sim-sign-${Date.now()}-${scenario.simulatedSignings.length}`,
      label: draftLabel.trim() || '가상 FA / 연장 보강',
      startSeasonYear: seasonStartYear + draftStartOffset,
      years: Math.max(1, Math.min(5, draftYears)),
      firstYearSalary: Math.max(2_000_000, Math.round(draftSalaryM * 1_000_000)),
      annualRaisePct: draftRaisePct,
    };
    setActivePreset('baseline');
    setScenario((prev) => ({
      ...prev,
      simulatedSignings: [...prev.simulatedSignings, item],
    }));
  };

  const removeSimulatedSigning = (id: string) => {
    setScenario((prev) => ({
      ...prev,
      simulatedSignings: prev.simulatedSignings.filter((s) => s.id !== id),
    }));
  };

  const handleOpenOwnerBudgetDialogue = () => {
    const targetPayroll = Math.max(
      selectedYear.totalPayroll,
      team.payroll + 10_000_000,
      plan.ownerPolicy.effectiveApprovedCeiling + 5_000_000
    );
    const dealLabel = `${selectedYear.seasonLabel} 5개년 캡 플래너 사치세 예산 승인 (${formatMillions(targetPayroll)})`;
    if (leagueSettings.quickAutoNegotiation) {
      void requestOwnerBudgetException(targetPayroll, 'trade', dealLabel);
    } else {
      openNegotiationDialogue({
        domain: 'owner_budget',
        projectedPayroll: targetPayroll,
        context: 'trade',
        dealLabel,
      });
    }
  };

  // SVG Chart Geometry
  const chartW = 880;
  const chartH = 290;
  const padL = 62;
  const padR = 56;
  const padT = 36;
  const padB = 46;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const maxValRaw = Math.max(
    ...plan.years.map((y) => Math.max(y.totalPayroll, y.secondApron * 1.12)),
    260_000_000
  );
  const yMax = Math.ceil(maxValRaw / 25_000_000) * 25_000_000;
  const yToPx = (val: number) => padT + innerH - (Math.max(0, val) / yMax) * innerH;
  const hToPx = (val: number) => (Math.max(0, val) / yMax) * innerH;

  const colW = innerW / plan.years.length;
  const barW = Math.min(82, colW * 0.52);

  const buildThresholdPath = (getter: (y: FiveYearCapYearProjection) => number) =>
    plan.years
      .map((y, idx) => {
        const cx = padL + idx * colW + colW / 2;
        const py = yToPx(getter(y));
        return `${idx === 0 ? 'M' : 'L'} ${cx.toFixed(1)} ${py.toFixed(1)}`;
      })
      .join(' ');

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(yMax * r));

  return (
    <div id="five-year-cap-planner-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* PHASE 35-E: LINKED TRADE MACHINE PACKAGE BANNER */}
      {hasLinkedTrade && (
        <div
          id="planner-linked-trade-banner"
          className="panel"
          style={{
            padding: '12px 16px',
            borderColor: 'rgba(168, 85, 247, 0.6)',
            background:
              'linear-gradient(135deg, rgba(168,85,247,0.16), rgba(56,189,248,0.12))',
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <ArrowLeftRight size={17} color="#d8b4fe" />
              <div>
                <div style={{ fontSize: 13.5, fontWeight: 900, color: '#f8fafc' }}>
                  🔄 트레이드 머신 패키지 실시간 연동 중: {effectiveScenario.simulatedTradeLabel ?? '가상 트레이드 시나리오'}
                </div>
                <div style={{ fontSize: 11.5, color: '#e2e8f0', marginTop: 2 }}>
                  5년 누적 사치세 변화:{' '}
                  <strong
                    className="font-mono"
                    style={{
                      color: plan.totals.taxDeltaVsBaseline <= 0 ? '#4ade80' : '#fb7185',
                    }}
                  >
                    {formatSignedMillions(plan.totals.taxDeltaVsBaseline)}
                  </strong>{' '}
                  · 5년 페이롤 변화:{' '}
                  <strong className="font-mono" style={{ color: '#38bdf8' }}>
                    {formatSignedMillions(plan.totals.payrollDeltaVsBaseline)}
                  </strong>
                </div>
              </div>
            </div>
            <button
              id="btn-clear-planner-trade"
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setScenario((prev) => ({
                  ...prev,
                  simulatedTradeProposal: null,
                  simulatedTradeLabel: undefined,
                }));
                clearPendingPlannerTrade();
              }}
            >
              연동 해제
            </button>
          </div>
        </div>
      )}

      {/* PHASE 35-E: SCENARIO BOOKMARKS BAR (UP TO 3 SAVED BLUEPRINTS) */}
      <div
        id="planner-bookmarks-bar"
        className="panel"
        style={{
          padding: '12px 16px',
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
            gap: 8,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Bookmark size={15} color="#fdb927" />
            <strong style={{ fontSize: 13.5, color: '#f8fafc' }}>
              5개년 캡 시나리오 북마크 저장 & 비교 ({savedCapPlanScenarios.length} / 3)
            </strong>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <input
              id="input-cap-bookmark-name"
              type="text"
              className="search-input"
              style={{ width: 210, height: 32, fontSize: 12 }}
              placeholder="시나리오 이름 (예: 리피터 리셋안)"
              value={bookmarkName}
              onChange={(e) => setBookmarkName(e.target.value)}
            />
            <button
              id="btn-save-cap-bookmark"
              type="button"
              className="btn btn-sm btn-sky"
              onClick={handleSaveBookmark}
            >
              <Save size={13} /> 현재 시나리오 저장
            </button>
          </div>
        </div>

        {savedCapPlanScenarios.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
              gap: 8,
            }}
          >
            {savedCapPlanScenarios.map((bm) => (
              <div
                key={bm.id}
                id={`cap-bookmark-card-${bm.id}`}
                className="settings-card"
                style={{
                  padding: '9px 11px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <strong style={{ fontSize: 12.5, color: '#f8fafc' }}>{bm.name}</strong>
                  <span style={{ fontSize: 10, color: '#64748b' }}>{bm.savedDate}</span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', fontSize: 11 }}>
                  <span className="badge badge-amber font-mono">
                    5년 세금 {formatMillions(bm.summaryTax5yr)}
                  </span>
                  <span className={`badge ${bm.repeaterYearsCount > 0 ? 'badge-red' : 'badge-green'} font-mono`}>
                    리피터 {bm.repeaterYearsCount}시즌
                  </span>
                  <span className="badge badge-sky font-mono">
                    2nd AP {bm.secondApronYearsCount}시즌
                  </span>
                </div>
                {bm.tradeLabel && (
                  <div style={{ fontSize: 10.5, color: '#d8b4fe' }}>
                    🔄 트레이드 포함: {bm.tradeLabel}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    style={{ flex: 1 }}
                    onClick={() => handleLoadBookmark(bm)}
                  >
                    시나리오 불러오기
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => deleteCapPlanBookmark(bm.id)}
                    title="북마크 삭제"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* TOP 4 STRATEGIC KPI CARDS */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">5개년 누적 예상 사치세</div>
          <div
            className="kpi-value font-mono"
            style={{
              color:
                plan.totals.totalFiveYearLuxuryTax > 100_000_000
                  ? '#fb7185'
                  : plan.totals.totalFiveYearLuxuryTax > 0
                    ? '#fdb927'
                    : '#4ade80',
            }}
          >
            {formatMillions(plan.totals.totalFiveYearLuxuryTax)}
          </div>
          <div className="kpi-sub">
            {hasWhatIfChanges ? (
              <span
                style={{
                  color: plan.totals.taxDeltaVsBaseline <= 0 ? '#4ade80' : '#fb7185',
                  fontWeight: 700,
                }}
              >
                기준선 대비 {formatSignedMillions(plan.totals.taxDeltaVsBaseline)}
              </span>
            ) : (
              <span>기본 세액 {formatMillions(plan.totals.totalFiveYearBaseTax)}</span>
            )}{' '}
            · 과세 {plan.totals.taxpayerYearsCount}/5시즌
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">리피터 사치세 (+$1.00 중과세)</div>
          <div
            className="kpi-value font-mono"
            style={{ color: plan.totals.repeaterYearsCount > 0 ? '#fb7185' : '#4ade80' }}
          >
            {plan.totals.repeaterYearsCount > 0
              ? `${plan.totals.repeaterYearsCount}개 시즌 적용`
              : '비대상 (안전)'}
          </div>
          <div className="kpi-sub">
            {plan.totals.firstRepeaterYear
              ? `진입: ${plan.totals.firstRepeaterYear} · 중과세 +${formatMillions(plan.totals.totalFiveYearRepeaterSurcharge)}`
              : '최근 4시즌 중 3회 미만 유지 중'}
            {plan.totals.recommendedResetYear ? ` · 리셋: ${plan.totals.recommendedResetYear}` : ''}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">2nd Apron · 1R 픽 동결 위험</div>
          <div
            className="kpi-value font-mono"
            style={{ color: plan.totals.secondApronYearsCount > 0 ? '#fb7185' : '#38bdf8' }}
          >
            {plan.totals.secondApronYearsCount} / 5시즌 초과
          </div>
          <div className="kpi-sub">
            {plan.years.some((y) => y.triggersPickMoveTo30)
              ? '⚠️ 5년 중 3회+ 초과 → 7년 뒤 1R #30 강등 위험!'
              : plan.totals.secondApronYearsCount > 0
                ? '❄️ 초과 마감 시 7년 뒤 자팀 1R 트레이드 동결'
                : '✅ 모든 투영 시즌 2nd Apron 미만 유지'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">구단주 사치세 예산 승인 게이트</div>
          <div
            className="kpi-value font-mono"
            style={{
              color: y0.ownerGateRequired ? '#fdb927' : '#4ade80',
              fontSize: 20,
            }}
          >
            {formatMillions(plan.ownerPolicy.effectiveApprovedCeiling)}
          </div>
          <div className="kpi-sub" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span>
              {plan.ownerPolicy.ownerName} · 지출 의지 {plan.ownerPolicy.spendingWillingness}
            </span>
          </div>
        </div>
      </div>

      {/* PRESET BAR & OWNER MEETING ACTION */}
      <div
        id="planner-preset-bar"
        className="panel"
        style={{
          padding: '12px 16px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 800, color: '#94a3b8', marginRight: 4 }}>
            전략 시나리오 프리셋:
          </span>
          {(
            [
              { id: 'baseline', label: '🔄 현재 기준 초기화', btnId: 'btn-preset-baseline' },
              { id: 'avoid_second_apron', label: '🛡️ 2nd Apron 회피', btnId: 'btn-preset-avoid-2nd' },
              { id: 'reset_repeater', label: '💸 리피터 리셋', btnId: 'btn-preset-reset-repeater' },
              { id: 'all_in_star', label: '🚀 올인 스타 보강 (+$28M)', btnId: 'btn-preset-all-in' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              id={p.btnId}
              type="button"
              className={`btn btn-sm ${activePreset === p.id ? 'btn-primary' : ''}`}
              onClick={() => applyPreset(p.id)}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: '#cbd5e1' }}>
            <span>캡 연상승률</span>
            <input
              id="slider-planner-cap-growth"
              type="range"
              min={3}
              max={10}
              step={1}
              value={scenario.capGrowthRatePct}
              onChange={(e) =>
                setScenario((prev) => ({ ...prev, capGrowthRatePct: Number(e.target.value) }))
              }
              style={{ width: 78, accentColor: '#38bdf8' }}
            />
            <strong className="font-mono" style={{ color: '#38bdf8' }}>
              +{scenario.capGrowthRatePct}%
            </strong>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: '#94a3b8', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={scenario.includeIncompleteRosterCharge}
              onChange={(e) =>
                setScenario((prev) => ({ ...prev, includeIncompleteRosterCharge: e.target.checked }))
              }
            />
            12인 미충족 차지 반영
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11.5, color: '#7dd3fc', cursor: 'pointer', fontWeight: 700 }}>
            <input
              id="chk-planner-1r-holds"
              type="checkbox"
              checked={scenario.includeFutureFirstRoundCapHolds !== false}
              onChange={(e) =>
                setScenario((prev) => ({ ...prev, includeFutureFirstRoundCapHolds: e.target.checked }))
              }
            />
            미래 1R 픽 루키 캡 홀드 반영
          </label>

          <button
            id="btn-planner-owner-budget-meeting"
            type="button"
            className="btn btn-sm"
            style={{
              borderColor: 'rgba(253,185,39,0.75)',
              background: 'rgba(253,185,39,0.18)',
              color: '#fde68a',
              fontWeight: 800,
            }}
            onClick={handleOpenOwnerBudgetDialogue}
          >
            <MessageSquare size={13} /> 구단주 사치세 예산 면담 요청
          </button>
        </div>
      </div>

      {/* INTERACTIVE 5-YEAR STACKED BAR + 4 CBA THRESHOLDS SVG CHART */}
      <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <h2 className="panel-title">
            <BarChart3 size={16} color="#38bdf8" />
            5개년 페이롤 구성 · 사치세 & 에이프런 시뮬레이션 그래프 ({plan.years[0].seasonLabel} ~{' '}
            {plan.years[plan.years.length - 1].seasonLabel})
          </h2>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 11 }}>
            {[
              { label: '보장 연봉', color: '#38bdf8' },
              { label: 'PO (선수옵션)', color: '#fdb927' },
              { label: 'TO (팀옵션)', color: '#34d399' },
              { label: '스트레치/데드캡', color: '#a78bfa' },
              { label: '1R 루키 홀드', color: '#06b6d4' },
              { label: '가상 영입/연장', color: '#ec4899' },
            ].map((lg) => (
              <span key={lg.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#cbd5e1' }}>
                <span style={{ width: 9, height: 9, borderRadius: 2, background: lg.color, display: 'inline-block' }} />
                {lg.label}
              </span>
            ))}
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {plan.totals.stretch15PctExceeded && (
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 8,
                background: 'rgba(232,23,75,0.14)',
                border: '1px solid rgba(232,23,75,0.45)',
                color: '#fda4af',
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <AlertTriangle size={14} />
              NBA CBA 15% 룰 경고: 시뮬레이션된 연간 스트레치 데드캡 합계가 해당 시즌 샐러리캡의 15%를 초과합니다.
            </div>
          )}

          <div style={{ width: '100%', overflowX: 'auto' }}>
            <svg
              id="five-year-tax-chart"
              viewBox={`0 0 ${chartW} ${chartH}`}
              style={{ width: '100%', minWidth: 680, height: 'auto', display: 'block' }}
            >
              {/* Horizontal Grid Lines & Y-Axis Labels */}
              {yTicks.map((val) => {
                const py = yToPx(val);
                return (
                  <g key={val}>
                    <line
                      x1={padL}
                      y1={py}
                      x2={chartW - padR}
                      y2={py}
                      stroke="rgba(148,163,184,0.14)"
                      strokeWidth={1}
                    />
                    <text
                      x={padL - 8}
                      y={py + 4}
                      textAnchor="end"
                      fill="#64748b"
                      fontSize={10.5}
                      fontFamily="monospace"
                    >
                      ${Math.round(val / 1_000_000)}M
                    </text>
                  </g>
                );
              })}

              {/* Year Columns & Stacked Bars */}
              {plan.years.map((yr, idx) => {
                const cx = padL + idx * colW + colW / 2;
                const bx = cx - barW / 2;
                const isSelected = idx === selectedYearIdx;

                const segments = [
                  { key: 'g', val: yr.guaranteedSalary + yr.incompleteRosterCharge, color: '#38bdf8' },
                  { key: 'po', val: yr.poSalary, color: '#fdb927' },
                  { key: 'to', val: yr.toSalary, color: '#34d399' },
                  { key: 'dc', val: yr.regularDeadCap + yr.stretchedDeadCap, color: '#a78bfa' },
                  { key: 'rookie', val: yr.rookiePickCapHolds, color: '#06b6d4' },
                  { key: 'sim', val: yr.simulatedAdditions, color: '#ec4899' },
                ];

                let acc = 0;
                const topY = yToPx(yr.totalPayroll);

                return (
                  <g
                    key={yr.seasonStartYear}
                    id={`chart-year-col-${idx}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedYearIdx(idx)}
                  >
                    {/* Column Selection Highlight */}
                    <rect
                      x={padL + idx * colW + 6}
                      y={padT - 12}
                      width={colW - 12}
                      height={innerH + 46}
                      rx={10}
                      fill={isSelected ? 'rgba(56,189,248,0.09)' : 'transparent'}
                      stroke={isSelected ? 'rgba(56,189,248,0.55)' : 'transparent'}
                      strokeWidth={1.5}
                    />

                    {/* Stacked Bar Segments */}
                    {segments.map((seg) => {
                      if (seg.val <= 0) return null;
                      const segH = hToPx(seg.val);
                      const segY = yToPx(acc + seg.val);
                      acc += seg.val;
                      return (
                        <rect
                          key={seg.key}
                          x={bx}
                          y={segY}
                          width={barW}
                          height={Math.max(1.5, segH)}
                          fill={seg.color}
                          fillOpacity={isSelected ? 0.95 : 0.78}
                        />
                      );
                    })}

                    {/* Top Payroll Label */}
                    <text
                      x={cx}
                      y={Math.max(padT - 2, topY - 14)}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize={11.5}
                      fontWeight={800}
                      fontFamily="monospace"
                    >
                      {formatMillionsShort(yr.totalPayroll)}
                    </text>

                    {/* Tax Badge under Payroll Label */}
                    <text
                      x={cx}
                      y={Math.max(padT + 9, topY - 2)}
                      textAnchor="middle"
                      fill={
                        yr.totalLuxuryTaxBill > 0
                          ? yr.isRepeater
                            ? '#fb7185'
                            : '#fde047'
                          : '#4ade80'
                      }
                      fontSize={10}
                      fontWeight={700}
                      fontFamily="monospace"
                    >
                      {yr.totalLuxuryTaxBill > 0
                        ? `Tax ${formatMillionsShort(yr.totalLuxuryTaxBill)}${yr.isRepeater ? ' (R)' : ''}`
                        : '비과세'}
                    </text>

                    {/* X-Axis Season Label */}
                    <text
                      x={cx}
                      y={padT + innerH + 17}
                      textAnchor="middle"
                      fill={isSelected ? '#38bdf8' : '#e2e8f0'}
                      fontSize={12}
                      fontWeight={isSelected ? 800 : 700}
                    >
                      {yr.seasonLabel}
                    </text>

                    {/* Status Sub-Badge */}
                    <text
                      x={cx}
                      y={padT + innerH + 31}
                      textAnchor="middle"
                      fill={
                        yr.triggersPickMoveTo30
                          ? '#fb7185'
                          : yr.isOverSecondApronThisYear
                            ? '#fb7185'
                            : yr.isRepeater && yr.isTaxpayerThisYear
                              ? '#fdb927'
                              : '#94a3b8'
                      }
                      fontSize={9.5}
                      fontWeight={700}
                    >
                      {yr.triggersPickMoveTo30
                        ? '❄️ 2nd AP (#30위험)'
                        : yr.isOverSecondApronThisYear
                          ? '❄️ 2nd Apron'
                          : yr.isRepeater && yr.isTaxpayerThisYear
                            ? '🔥 리피터 중과세'
                            : yr.tierLabel}
                    </text>
                  </g>
                );
              })}

              {/* 4 CBA Threshold Dashed Trend Lines */}
              {(
                [
                  { label: 'Cap', color: '#38bdf8', dy: 3, get: (y: FiveYearCapYearProjection) => y.salaryCap },
                  { label: 'Tax', color: '#fdb927', dy: 6, get: (y: FiveYearCapYearProjection) => y.luxuryTax },
                  { label: '1st AP', color: '#fb923c', dy: 2, get: (y: FiveYearCapYearProjection) => y.firstApron },
                  { label: '2nd AP', color: '#e8174b', dy: -3, get: (y: FiveYearCapYearProjection) => y.secondApron },
                ] as const
              ).map((line) => {
                const lastY = yToPx(line.get(plan.years[plan.years.length - 1]));
                return (
                  <g key={line.label} style={{ pointerEvents: 'none' }}>
                    <path
                      d={buildThresholdPath(line.get)}
                      fill="none"
                      stroke={line.color}
                      strokeWidth={1.8}
                      strokeDasharray="5 4"
                      opacity={0.9}
                    />
                    <text
                      x={chartW - padR + 6}
                      y={lastY + line.dy}
                      fill={line.color}
                      fontSize={10}
                      fontWeight={800}
                    >
                      {line.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          <div style={{ fontSize: 11, color: '#94a3b8', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <span>💡 그래프의 각 시즌 막대를 클릭하면 하단 우측에 해당 연도의 구간별 누진 사치세 브래킷과 구단주 예산 게이트 상세가 표시됩니다.</span>
            <span>점선 기준선: 샐러리캡(파랑) · 사치세선(골드) · 1st Apron(오렌지) · 2nd Apron(크림슨)</span>
          </div>
        </div>
      </div>

      {/* 5-YEAR REPEATER & APRON TIMELINE MATRIX */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Flame size={16} color="#fdb927" />
            5개년 사치세 · 리피터 · 2nd Apron 타임라인 매트릭스
          </h2>
          <span className="badge badge-amber font-mono">
            5년 총 현금 지출(연봉+세금): {formatMillions(plan.totals.totalFiveYearCashOutlay)}
          </span>
        </div>

        <div className="panel-body" style={{ overflowX: 'auto' }}>
          <table className="data-table" style={{ width: '100%', minWidth: 760 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', width: 175 }}>재정 · CBA 지표</th>
                {plan.years.map((yr, idx) => (
                  <th
                    key={yr.seasonStartYear}
                    style={{
                      textAlign: 'right',
                      cursor: 'pointer',
                      color: idx === selectedYearIdx ? '#38bdf8' : undefined,
                      background: idx === selectedYearIdx ? 'rgba(56,189,248,0.1)' : undefined,
                    }}
                    onClick={() => setSelectedYearIdx(idx)}
                  >
                    {yr.seasonLabel} {idx === 0 ? '(현재)' : ''}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style={{ fontWeight: 700 }}>보장 연봉 (로스터 차지 포함)</td>
                {plan.years.map((yr) => (
                  <td key={yr.seasonStartYear} className="font-mono" style={{ textAlign: 'right', color: '#bae6fd' }}>
                    {formatMillions(yr.guaranteedSalary + yr.incompleteRosterCharge)}
                  </td>
                ))}
              </tr>
              <tr>
                <td>PO / TO 옵션 연봉</td>
                {plan.years.map((yr) => (
                  <td key={yr.seasonStartYear} className="font-mono" style={{ textAlign: 'right', color: '#fde68a' }}>
                    {yr.poSalary + yr.toSalary > 0
                      ? `${formatMillionsShort(yr.poSalary)} / ${formatMillionsShort(yr.toSalary)}`
                      : '-'}
                  </td>
                ))}
              </tr>
              <tr>
                <td>스트레치 · 데드캡</td>
                {plan.years.map((yr) => (
                  <td key={yr.seasonStartYear} className="font-mono" style={{ textAlign: 'right', color: '#d8b4fe' }}>
                    {yr.stretchedDeadCap + yr.regularDeadCap > 0
                      ? formatMillions(yr.stretchedDeadCap + yr.regularDeadCap)
                      : '-'}
                  </td>
                ))}
              </tr>
              <tr id="row-planner-1r-holds">
                <td style={{ color: '#7dd3fc', fontWeight: 700 }}>미래 1R 루키 캡 홀드</td>
                {plan.years.map((yr) => (
                  <td key={yr.seasonStartYear} className="font-mono" style={{ textAlign: 'right', color: '#7dd3fc' }}>
                    {yr.rookiePickCapHolds > 0
                      ? `${formatMillions(yr.rookiePickCapHolds)} (${yr.rookiePickCount}픽)`
                      : '-'}
                  </td>
                ))}
              </tr>
              {plan.years.some((y) => y.simulatedAdditions > 0) && (
                <tr>
                  <td style={{ color: '#f472b6', fontWeight: 700 }}>가상 FA · 연장 추가</td>
                  {plan.years.map((yr) => (
                    <td key={yr.seasonStartYear} className="font-mono" style={{ textAlign: 'right', color: '#f472b6', fontWeight: 700 }}>
                      {yr.simulatedAdditions > 0 ? `+${formatMillions(yr.simulatedAdditions)}` : '-'}
                    </td>
                  ))}
                </tr>
              )}
              <tr style={{ background: 'rgba(15,23,42,0.75)' }}>
                <td style={{ fontWeight: 900, color: '#f8fafc' }}>예상 총 페이롤</td>
                {plan.years.map((yr) => (
                  <td key={yr.seasonStartYear} className="font-mono" style={{ textAlign: 'right', fontWeight: 900, color: '#f8fafc' }}>
                    <div>{formatMillions(yr.totalPayroll)}</div>
                    {Math.abs(yr.payrollDeltaVsBaseline) >= 50_000 && (
                      <div style={{ fontSize: 10, color: yr.payrollDeltaVsBaseline <= 0 ? '#4ade80' : '#fb7185' }}>
                        ({formatSignedMillions(yr.payrollDeltaVsBaseline)})
                      </div>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td style={{ fontWeight: 800, color: '#fdb927' }}>누진 사치세 (리피터 포함)</td>
                {plan.years.map((yr) => (
                  <td
                    key={yr.seasonStartYear}
                    className="font-mono"
                    style={{
                      textAlign: 'right',
                      fontWeight: 800,
                      color: yr.totalLuxuryTaxBill > 0 ? (yr.isRepeater ? '#fb7185' : '#fde047') : '#4ade80',
                    }}
                  >
                    <div>{yr.totalLuxuryTaxBill > 0 ? formatMillions(yr.totalLuxuryTaxBill) : '$0.0M'}</div>
                    {yr.repeaterSurcharge > 0 && (
                      <div style={{ fontSize: 10, color: '#fda4af' }}>
                        리피터 +{formatMillionsShort(yr.repeaterSurcharge)}
                      </div>
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td>리피터 상태 (직전 4시즌 과세)</td>
                {plan.years.map((yr) => (
                  <td key={yr.seasonStartYear} style={{ textAlign: 'right' }}>
                    <span
                      className={`badge ${yr.isRepeater ? 'badge-red' : yr.taxpayerSeasonsLast4 >= 2 ? 'badge-amber' : 'badge-green'}`}
                      style={{ fontSize: 10 }}
                    >
                      {yr.isRepeater
                        ? `리피터 (${yr.taxpayerSeasonsLast4}/4)`
                        : yr.resetsRepeaterThisYear
                          ? `리셋 완료 (${yr.taxpayerSeasonsLast4}/4)`
                          : `일반 (${yr.taxpayerSeasonsLast4}/4)`}
                    </span>
                  </td>
                ))}
              </tr>
              <tr>
                <td>구간 & 2nd Apron 픽 동결</td>
                {plan.years.map((yr) => {
                  const st = tierStyle(yr.tier);
                  return (
                    <td key={yr.seasonStartYear} style={{ textAlign: 'right' }}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3 }}>
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: 999,
                            background: st.bg,
                            border: `1px solid ${st.border}`,
                            color: st.color,
                          }}
                        >
                          {yr.tierLabel}
                        </span>
                        {yr.triggersPickFreeze && (
                          <span style={{ fontSize: 9.5, color: '#fda4af', fontWeight: 700 }}>
                            {yr.triggersPickMoveTo30
                              ? `🚨 ${yr.freezeTargetYear} 1R #30강등`
                              : `❄️ ${yr.freezeTargetYear} 1R 동결`}
                          </span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* BOTTOM 2-COLUMN: LEFT = WHAT-IF SIMULATOR / RIGHT = SELECTED YEAR TAX BREAKDOWN & OWNER BRIEFING */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: 16 }}>
        {/* LEFT COLUMN: WHAT-IF SIMULATOR */}
        <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
          <div className="panel-header">
            <h2 className="panel-title">
              <Sparkles size={16} color="#fdb927" />
              What-If 캡 플래너 시뮬레이터 (비파괴 미리보기)
            </h2>
            {hasWhatIfChanges && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => applyPreset('baseline')}
              >
                <RotateCcw size={12} /> 시뮬 초기화
              </button>
            )}
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {/* 1. Simulated FA / Extension Signing Builder */}
            <div
              style={{
                background: 'rgba(15,23,42,0.75)',
                border: '1px solid rgba(236,72,153,0.35)',
                borderRadius: 10,
                padding: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 800, color: '#f9a8d4', display: 'flex', justifyContent: 'space-between' }}>
                <span>➕ 가상 FA 영입 · 사전 연장 계약 추가 (최대 4건)</span>
                <span className="font-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                  {scenario.simulatedSignings.length} / 4
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 0.9fr 0.7fr 0.9fr', gap: 6 }}>
                <input
                  id="input-planner-sim-label"
                  type="text"
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  placeholder="계약 라벨 (예: 스타 가드 영입)"
                  style={{
                    background: '#0a0e1a',
                    border: '1px solid rgba(148,163,184,0.28)',
                    borderRadius: 7,
                    padding: '6px 8px',
                    fontSize: 12,
                    color: '#f8fafc',
                  }}
                />
                <select
                  id="select-planner-sim-start"
                  value={draftStartOffset}
                  onChange={(e) => setDraftStartOffset(Number(e.target.value))}
                  style={{
                    background: '#0a0e1a',
                    border: '1px solid rgba(148,163,184,0.28)',
                    borderRadius: 7,
                    padding: '6px 6px',
                    fontSize: 11.5,
                    color: '#f8fafc',
                  }}
                >
                  {[0, 1, 2, 3].map((off) => (
                    <option key={off} value={off}>
                      {formatSeasonLabel(seasonStartYear + off)} 시작
                    </option>
                  ))}
                </select>
                <select
                  id="select-planner-sim-years"
                  value={draftYears}
                  onChange={(e) => setDraftYears(Number(e.target.value))}
                  style={{
                    background: '#0a0e1a',
                    border: '1px solid rgba(148,163,184,0.28)',
                    borderRadius: 7,
                    padding: '6px 6px',
                    fontSize: 11.5,
                    color: '#f8fafc',
                  }}
                >
                  {[1, 2, 3, 4, 5].map((y) => (
                    <option key={y} value={y}>
                      {y}년
                    </option>
                  ))}
                </select>
                <select
                  value={draftRaisePct}
                  onChange={(e) => setDraftRaisePct(Number(e.target.value))}
                  style={{
                    background: '#0a0e1a',
                    border: '1px solid rgba(148,163,184,0.28)',
                    borderRadius: 7,
                    padding: '6px 6px',
                    fontSize: 11.5,
                    color: '#f8fafc',
                  }}
                >
                  <option value={0.05}>연 +5%</option>
                  <option value={0.08}>연 +8% (버드)</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 11.5, color: '#94a3b8', whiteSpace: 'nowrap' }}>첫해 연봉</span>
                <input
                  id="slider-planner-sim-salary"
                  type="range"
                  min={3}
                  max={60}
                  step={1}
                  value={draftSalaryM}
                  onChange={(e) => setDraftSalaryM(Number(e.target.value))}
                  style={{ flex: 1, accentColor: '#ec4899' }}
                />
                <strong className="font-mono" style={{ fontSize: 13, color: '#f472b6', minWidth: 52, textAlign: 'right' }}>
                  ${draftSalaryM}.0M
                </strong>
                <button
                  id="btn-planner-add-signing"
                  type="button"
                  className="btn btn-sm btn-primary"
                  disabled={scenario.simulatedSignings.length >= 4}
                  onClick={addSimulatedSigning}
                >
                  <Plus size={12} /> 시뮬 추가
                </button>
              </div>

              {scenario.simulatedSignings.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                  {scenario.simulatedSignings.map((item) => (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 9px',
                        borderRadius: 7,
                        background: 'rgba(236,72,153,0.12)',
                        border: '1px solid rgba(236,72,153,0.35)',
                        fontSize: 11.5,
                      }}
                    >
                      <span>
                        <strong style={{ color: '#fbcfe8' }}>{item.label}</strong> ·{' '}
                        {formatSeasonLabel(item.startSeasonYear)}부터 {item.years}년 첫해{' '}
                        <strong className="font-mono">{formatMillions(item.firstYearSalary)}</strong> (+
                        {Math.round(item.annualRaisePct * 100)}%)
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ padding: '2px 6px' }}
                        onClick={() => removeSimulatedSigning(item.id)}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 2. PO / TO Individual Exercise / Decline Toggles */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#e2e8f0', marginBottom: 6 }}>
                ⚖️ 다가오는 PO / TO 옵션 가상 행사 · 거부 토글 ({plan.optionCandidates.length}건)
              </div>
              {plan.optionCandidates.length === 0 ? (
                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                  향후 5시즌 내 예정된 PO/TO 옵션 계약이 없습니다.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 165, overflowY: 'auto' }}>
                  {plan.optionCandidates.map((opt) => {
                    const declined = opt.decision === 'decline';
                    return (
                      <div
                        key={opt.key}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '6px 10px',
                          borderRadius: 8,
                          background: declined ? 'rgba(232,23,75,0.1)' : 'rgba(15,23,42,0.72)',
                          border: declined
                            ? '1px solid rgba(232,23,75,0.4)'
                            : '1px solid rgba(148,163,184,0.16)',
                          gap: 8,
                        }}
                      >
                        <div style={{ fontSize: 12 }}>
                          <strong>{opt.playerName}</strong>{' '}
                          <span style={{ color: '#94a3b8', fontSize: 11 }}>
                            ({opt.pos} · OVR {opt.ovr} · {opt.seasonLabel})
                          </span>
                          <span
                            className={`badge ${opt.optionType === 'TO' ? 'badge-green' : 'badge-amber'}`}
                            style={{ marginLeft: 6, fontSize: 9.5 }}
                          >
                            {opt.optionType} {formatMillionsShort(opt.salary)}
                          </span>
                        </div>
                        <button
                          id={`btn-planner-opt-${opt.playerId}-${opt.seasonStartYear}`}
                          type="button"
                          className={`btn btn-sm ${declined ? '' : 'btn-sky'}`}
                          style={{
                            fontSize: 10.5,
                            padding: '3px 9px',
                            borderColor: declined ? '#e8174b' : undefined,
                            color: declined ? '#fda4af' : undefined,
                          }}
                          onClick={() => toggleOptionDecline(opt.key)}
                        >
                          {declined ? '✕ 거부 (절감 반영)' : '✓ 행사 가정'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 3. Virtual Stretch Provision Toggles */}
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#d8b4fe', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                <Scissors size={13} /> 가상 스트레치 프로비전 (실제 방출 전 5년 사치세 절감 비교)
              </div>
              {plan.stretchCandidates.length === 0 ? (
                <div style={{ fontSize: 11.5, color: '#64748b' }}>
                  스트레치 절감 효과가 큰 계약 대상이 없습니다.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 165, overflowY: 'auto' }}>
                  {plan.stretchCandidates.slice(0, 5).map((cand) => (
                    <div
                      key={cand.playerId}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '6px 10px',
                        borderRadius: 8,
                        background: cand.selected ? 'rgba(168,85,247,0.16)' : 'rgba(15,23,42,0.72)',
                        border: cand.selected
                          ? '1px solid rgba(192,132,252,0.55)'
                          : '1px solid rgba(148,163,184,0.16)',
                        gap: 8,
                      }}
                    >
                      <div style={{ fontSize: 11.5 }}>
                        <strong>{cand.playerName}</strong>{' '}
                        <span className="font-mono" style={{ color: '#94a3b8' }}>
                          ({formatMillionsShort(cand.currentSalary)} → {cand.quote.stretchYears}년 ×{' '}
                          {formatMillionsShort(cand.quote.annualDeadCap)}/yr)
                        </span>
                        <span style={{ marginLeft: 6, color: '#4ade80', fontWeight: 700, fontSize: 10.5 }}>
                          올해 -{formatMillionsShort(cand.quote.immediateCapRelief)}
                        </span>
                      </div>
                      <button
                        id={`btn-planner-stretch-${cand.playerId}`}
                        type="button"
                        className={`btn btn-sm ${cand.selected ? 'btn-primary' : ''}`}
                        style={{ fontSize: 10.5, padding: '3px 9px' }}
                        onClick={() => toggleSimulatedStretch(cand.playerId)}
                      >
                        {cand.selected ? '✓ 스트레치 적용 중' : '가상 스트레치'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: SELECTED YEAR LUXURY TAX BRACKETS & OWNER BUDGET BRIEFING */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Selected Year Luxury Tax Bracket Breakdown */}
          <div className="panel" style={{ borderTop: '3px solid #e8174b' }}>
            <div className="panel-header">
              <h2 className="panel-title">
                <ShieldAlert size={16} color="#fb7185" />
                {selectedYear.seasonLabel} 시즌 누진 사치세 브래킷 명세
              </h2>
              <span
                className={`badge ${selectedYear.isRepeater ? 'badge-red' : selectedYear.isTaxpayerThisYear ? 'badge-amber' : 'badge-green'}`}
              >
                {selectedYear.isRepeater
                  ? '리피터 +$1.00 적용'
                  : selectedYear.isTaxpayerThisYear
                    ? '일반 누진 세율'
                    : '사치세 비과세'}
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10.5, color: '#94a3b8' }}>사치세 기준선</div>
                  <div className="font-mono" style={{ fontSize: 13.5, fontWeight: 800, color: '#fde047', marginTop: 2 }}>
                    {formatMillions(selectedYear.luxuryTax)}
                  </div>
                </div>
                <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10.5, color: '#94a3b8' }}>초과 과세 금액</div>
                  <div
                    className="font-mono"
                    style={{
                      fontSize: 13.5,
                      fontWeight: 800,
                      color: selectedYear.taxDelta > 0 ? '#fb7185' : '#4ade80',
                      marginTop: 2,
                    }}
                  >
                    {selectedYear.taxDelta > 0 ? `+${formatMillions(selectedYear.taxDelta)}` : '$0.0M'}
                  </div>
                </div>
                <div style={{ background: 'rgba(15,23,42,0.75)', borderRadius: 8, padding: '8px 10px' }}>
                  <div style={{ fontSize: 10.5, color: '#94a3b8' }}>총 예상 사치세</div>
                  <div className="font-mono" style={{ fontSize: 13.5, fontWeight: 900, color: '#fb7185', marginTop: 2 }}>
                    {formatMillions(selectedYear.totalLuxuryTaxBill)}
                  </div>
                </div>
              </div>

              {selectedYear.taxBrackets.length === 0 ? (
                <div
                  style={{
                    padding: '14px 12px',
                    borderRadius: 9,
                    background: 'rgba(52,211,153,0.1)',
                    border: '1px solid rgba(52,211,153,0.35)',
                    color: '#6ee7b7',
                    fontSize: 12,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <CheckCircle2 size={15} />
                  {selectedYear.seasonLabel} 시즌 예상 페이롤이 사치세선 이하입니다 (사치세 $0 · 리피터 카운트 미누적).
                </div>
              ) : (
                <table className="data-table" style={{ width: '100%', fontSize: 11.5 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left' }}>초과 구간</th>
                      <th style={{ textAlign: 'right' }}>과세액</th>
                      <th style={{ textAlign: 'right' }}>적용 세율</th>
                      <th style={{ textAlign: 'right' }}>산출 세액</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedYear.taxBrackets.map((br) => (
                      <tr key={br.bracketLabel}>
                        <td>{br.bracketLabel}</td>
                        <td className="font-mono" style={{ textAlign: 'right' }}>
                          {formatMillions(br.taxableAmount)}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', color: br.repeaterAddRate > 0 ? '#fda4af' : '#fde047' }}>
                          ${br.effectiveRate.toFixed(2)}
                          {br.repeaterAddRate > 0 ? ' (R)' : ''}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontWeight: 800, color: '#fb7185' }}>
                          {formatMillions(br.totalTax)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {/* Active Stretched Dead Cap Details for Selected Year */}
              {selectedYear.stretchedEntries.length > 0 && (
                <div
                  style={{
                    background: 'rgba(168,85,247,0.1)',
                    border: '1px solid rgba(192,132,252,0.35)',
                    borderRadius: 8,
                    padding: '8px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#d8b4fe' }}>
                    ✂️ {selectedYear.seasonLabel} 반영 스트레치 데드캡 ({formatMillions(selectedYear.stretchedDeadCap)})
                  </div>
                  {selectedYear.stretchedEntries.map((e) => (
                    <div key={e.id} style={{ fontSize: 11, color: '#e9d5ff', display: 'flex', justifyContent: 'space-between' }}>
                      <span>
                        {e.playerName} {e.isSimulated ? '(가상 시뮬)' : '(실제 적용)'} · ~{e.endSeasonYear}-
                        {String((e.endSeasonYear + 1) % 100).padStart(2, '0')}
                      </span>
                      <strong className="font-mono">{formatMillions(e.annualAmount)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Owner Luxury Tax Budget Dialogue Briefing Card */}
          <div
            id="planner-owner-briefing-card"
            className="panel"
            style={{
              borderTop: '3px solid #fdb927',
              background: 'linear-gradient(180deg, rgba(17,24,39,0.96) 0%, rgba(10,14,26,0.98) 100%)',
            }}
          >
            <div className="panel-header">
              <h2 className="panel-title">
                💼 구단주 사치세 예산 승인 연계 ({selectedYear.seasonLabel})
              </h2>
              <span className={`badge ${selectedYear.ownerGateRequired ? 'badge-red' : 'badge-green'}`}>
                {selectedYear.ownerGateRequired ? '구단주 승인 필요' : '사전 승인 범위'}
              </span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>
                구단주 <strong style={{ color: '#fde047' }}>{plan.ownerPolicy.ownerName}</strong> ({plan.ownerPolicy.ownerTitle})의{' '}
                {selectedYear.seasonLabel} 승인 상한선은{' '}
                <strong className="font-mono">{formatMillions(selectedYear.ownerApprovedCeiling)}</strong>입니다.
                {selectedYear.ownerGateRequired
                  ? ` 현재 시뮬레이션 페이롤(${formatMillions(selectedYear.totalPayroll)})을 실행하려면 구단주 면담을 통해 사치세 예외 승인을 확보해야 합니다 (기본 승인 성향 ${selectedYear.ownerApprovalChancePct}%).`
                  : ` 현재 시뮬레이션 페이롤(${formatMillions(selectedYear.totalPayroll)})은 구단주 사전 승인 예산 범위 안에서 안정적으로 운영됩니다.`}
              </div>

              <button
                id="btn-planner-owner-briefing-cta"
                type="button"
                className="btn btn-primary"
                style={{ justifyContent: 'center', padding: '10px 14px', fontWeight: 800 }}
                onClick={handleOpenOwnerBudgetDialogue}
              >
                <MessageSquare size={14} /> 구단주 사치세 예산 면담실 입장 (목표{' '}
                {formatMillions(
                  Math.max(
                    selectedYear.totalPayroll,
                    team.payroll + 10_000_000,
                    plan.ownerPolicy.effectiveApprovedCeiling + 5_000_000
                  )
                )}
                )
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
