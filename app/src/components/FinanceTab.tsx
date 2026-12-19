import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BarChart3,
  Building2,
  CalendarRange,
  CheckCircle2,
  Clock,
  DollarSign,
  Scissors,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Ticket,
  TrendingUp,
  Tv,
  Users,
  Zap,
} from 'lucide-react';
import {
  type FacilityKey,
  computeBusinessProjection,
  createInitialBusinessState,
  getFacilityUpgradeCost,
} from '../engine/businessEngine';
import {
  canSignTenDayContract,
  canTeamUseTpe,
  computeStretchProvisionQuote,
  computeTenDaySalary,
  computeWaiveDeadCap,
  countSecondApronSeasonsLast5,
  getActiveDpe,
  getActiveTeamTpes,
  getDaysUntilDate,
  getDpeEligibleInjuredPlayers,
  getGuaranteeDeadlineDate,
  getPlayerPoisonPillInfo,
  getPlayerTradeKickerInfo,
  getTeamCbaHistory,
  getTeamHardshipStatus,
  getTeamStretchedDeadCapForYear,
  getTeamTradeCashStatus,
  getTenDayOpenDate,
  getTenDayPlayerKey,
  getTwoWayGamesPlayed,
  isPlayerNonGuaranteed,
  TWO_WAY_REGULAR_SEASON_LIMIT,
} from '../engine/cbaRulesEngine';
import { parsePlayerContractSchedule } from '../engine/contractEngine';
import { computeTeamCapSheet, createEmptyExceptionUsage } from '../engine/freeAgencyEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillions, formatMillionsShort, formatMoney, getCapTier } from '../utils/format';
import { FiveYearCapPlannerPanel } from './FiveYearCapPlannerPanel';
import { MultiYearCapPanel } from './MultiYearCapPanel';

export function FinanceTab() {
  const {
    teams,
    userTeamId,
    cba,
    currentDate,
    seasonStartYear,
    playerStats,
    deadlineMarket,
    leagueSettings,
    freeAgents,
    freeAgency,
    business,
    financeInitialSubTab,
    clearFinanceInitialSubTab,
    updateTicketPrices,
    optimizeTicketPrices,
    upgradeBusinessFacility,
    selectBusinessDeal,
    waivePlayer,
    stretchWaivePlayer,
    convertTwoWayToStandard,
    applyForDisabledPlayerException,
    signFreeAgentWithDpe,
    signTenDayFreeAgent,
    convertTenDayToStandard,
    setActiveTab,
  } = useGameStore();

  const [subTab, setSubTab] = useState<'multiyear' | 'planner' | 'business' | 'cba'>('multiyear');
  const [dealTab, setDealTab] = useState<'tv' | 'sponsor'>('tv');
  const [stretchPlayerId, setStretchPlayerId] = useState<string>('');

  const activeSubTab = financeInitialSubTab ?? subTab;
  const selectSubTab = (tab: 'multiyear' | 'planner' | 'business' | 'cba') => {
    if (financeInitialSubTab) clearFinanceInitialSubTab();
    setSubTab(tab);
  };

  const team = teams.find((t) => t.id === userTeamId);

  const capSheet = useMemo(() => {
    if (!team) return null;
    const usage = freeAgency?.teamExceptions[team.id] ?? createEmptyExceptionUsage();
    return computeTeamCapSheet(team, freeAgents, cba, usage);
  }, [team, freeAgents, cba, freeAgency]);

  const activeBiz = useMemo(() => {
    if (!team) return null;
    return business && business.teamId === team.id ? business : createInitialBusinessState(team);
  }, [team, business]);

  const projection = useMemo(() => {
    if (!team || !activeBiz) return null;
    return computeBusinessProjection(team, activeBiz, cba, seasonStartYear);
  }, [team, activeBiz, cba, seasonStartYear]);

  if (!team || !capSheet || !activeBiz || !projection) return null;

  const cap = getCapTier(team.payroll, cba);
  const maxScale = 250_000_000;
  const pct = (val: number) => `${Math.min(100, (val / maxScale) * 100)}%`;

  const gaugeColor =
    cap.tone === 'red'
      ? '#e8174b'
      : cap.tone === 'orange'
        ? '#f97316'
        : cap.tone === 'amber'
          ? '#f59e0b'
          : cap.tone === 'sky'
            ? '#38bdf8'
            : '#22c55e';

  const overSecondApron = team.payroll >= cba.secondApron;

  const capMarkers: {
    key: string;
    title: string;
    amount: string;
    val: number;
    pos: 'top' | 'bottom';
    color: string;
  }[] = [
    { key: 'floor', title: 'Floor', amount: formatMillions(cba.salaryFloor), val: cba.salaryFloor, pos: 'bottom', color: '#94a3b8' },
    { key: 'cap', title: 'Cap', amount: formatMillions(cba.salaryCap), val: cba.salaryCap, pos: 'top', color: '#38bdf8' },
    { key: 'tax', title: 'Tax', amount: formatMillions(cba.luxuryTax), val: cba.luxuryTax, pos: 'bottom', color: '#fdb927' },
    { key: 'ap1', title: '1st AP', amount: formatMillions(cba.firstApron), val: cba.firstApron, pos: 'top', color: '#fb923c' },
    { key: 'ap2', title: '2nd AP', amount: formatMillions(cba.secondApron), val: cba.secondApron, pos: 'bottom', color: '#fb7185' },
  ];

  const exceptions = [
    {
      name: 'Non-Taxpayer MLE',
      amount: capSheet.nonTaxMleRemaining,
      fullAmount: cba.nonTaxMle,
      years: '최대 4년',
      available: capSheet.canUseNonTaxMle,
      note:
        team.hardCap === '1st'
          ? '1st Apron($209.0M) 하드캡 한도 내 잔여분 사용 가능'
          : '1st Apron($209.0M) 미만 팀 · 사용 시 1st Apron 하드캡 발동',
    },
    {
      name: 'Taxpayer MLE (TLE)',
      amount: capSheet.taxMleRemaining,
      fullAmount: cba.taxMle,
      years: '최대 2년',
      available: capSheet.canUseTaxMle,
      note:
        team.hardCap === '1st'
          ? '1st Apron 하드캡 구단은 Taxpayer MLE 사용 불가'
          : '2nd Apron($221.7M) 미만 · 사용 시 2nd Apron 하드캡 발동',
    },
    {
      name: 'Room Exception',
      amount: capSheet.roomMleRemaining,
      fullAmount: cba.roomMle,
      years: '최대 2년',
      available: capSheet.canUseRoomMle,
      note: '캡 스페이스 보유 구단 전용 (타 MLE와 중복 사용 불가)',
    },
    {
      name: 'Bi-Annual Exception (BAE)',
      amount: cba.bae,
      fullAmount: cba.bae,
      years: '최대 2년',
      available: capSheet.canUseBae,
      note: '격년 사용 가능 · 사용 시 1st Apron($209.0M) 하드캡 발동',
    },
  ];

  const facilityCards: {
    key: FacilityKey;
    id: string;
    title: string;
    level: number;
    effect: string;
    icon: typeof Building2;
    color: string;
  }[] = [
    {
      key: 'arenaLevel',
      id: 'btn-upgrade-arena',
      title: '아레나 시설 & 스위트룸',
      level: activeBiz.arenaLevel,
      effect: `VIP 좌석 비율 · 관중 점유율 · 매점 객단가 상승 (${activeBiz.arenaName})`,
      icon: Building2,
      color: '#fdb927',
    },
    {
      key: 'trainingFacilityLevel',
      id: 'btn-upgrade-training',
      title: '트레이닝 · 메디컬 콤플렉스',
      level: activeBiz.trainingFacilityLevel,
      effect: '구단 브랜드 가치 & 선수 육성/컨디션 환경 프리미엄 강화',
      icon: TrendingUp,
      color: '#38bdf8',
    },
    {
      key: 'merchFacilityLevel',
      id: 'btn-upgrade-merch',
      title: '팬존 · 유니폼 굿즈 스토어',
      level: activeBiz.merchFacilityLevel,
      effect: `유니폼·굿즈 연 매출 ${formatMillions(projection.merchRevenue)} (최다 판매: ${projection.topJerseySellers.map((s) => s.name).join(', ') || '주전 스타'})`,
      icon: ShoppingBag,
      color: '#4ade80',
    },
  ];

  const maxMonthlyVal = Math.max(
    1,
    ...projection.monthlyCashFlow.map((m) =>
      Math.max(
        m.ticketAndConcession + m.tvAndSponsor + m.merchRevenue,
        m.payrollExpense + m.luxuryTaxExpense + m.operatingExpense
      )
    )
  );

  const gradeColor =
    projection.ownerGrade === 'A+' || projection.ownerGrade === 'A'
      ? '#4ade80'
      : projection.ownerGrade === 'B+' || projection.ownerGrade === 'B'
        ? '#fdb927'
        : '#fb7185';

  const activeOffers =
    dealTab === 'tv' ? activeBiz.availableTvOffers : activeBiz.availableSponsorOffers;
  const activeDealId =
    dealTab === 'tv' ? activeBiz.activeTvDeal.id : activeBiz.activeSponsorDeal.id;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Sub-Tab Header */}
      <div className="panel" style={{ padding: '12px 16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <DollarSign size={18} color="#fdb927" />
            <strong style={{ fontSize: 15 }}>
              구단 비즈니스 · 아레나 수익 경영 & 2026-27 CBA 재정 센터
            </strong>
            <span className="badge badge-sky">{activeBiz.marketLabel}</span>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="tab-finance-multiyear"
              className={`btn btn-sm ${activeSubTab === 'multiyear' ? 'btn-primary' : ''}`}
              onClick={() => selectSubTab('multiyear')}
            >
              <CalendarRange size={13} /> 다년도 캡 · 연장 & 옵션
            </button>
            <button
              id="tab-finance-planner"
              className={`btn btn-sm ${activeSubTab === 'planner' ? 'btn-primary' : ''}`}
              onClick={() => selectSubTab('planner')}
            >
              <BarChart3 size={13} /> 5개년 사치세 · 캡 플래너
            </button>
            <button
              id="tab-finance-business"
              className={`btn btn-sm ${activeSubTab === 'business' ? 'btn-primary' : ''}`}
              onClick={() => selectSubTab('business')}
            >
              <Building2 size={13} /> 비즈니스 · 아레나 수익
            </button>
            <button
              id="tab-finance-cba"
              className={`btn btn-sm ${activeSubTab === 'cba' ? 'btn-primary' : ''}`}
              onClick={() => selectSubTab('cba')}
            >
              <ShieldAlert size={13} /> CBA 캡 · 예외조항
            </button>
          </div>
        </div>
      </div>

      {/* ================= SUB-TAB 0: MULTI-YEAR CAP, EXTENSIONS & TO/PO ================= */}
      {activeSubTab === 'multiyear' && (
        <MultiYearCapPanel onOpenPlanner={() => selectSubTab('planner')} />
      )}

      {/* ================= SUB-TAB 0.5: 5-YEAR LUXURY TAX, REPEATER & APRON PLANNER ================= */}
      {activeSubTab === 'planner' && <FiveYearCapPlannerPanel />}

      {/* ================= SUB-TAB 1: BUSINESS & ARENA REVENUE CENTER ================= */}
      {activeSubTab === 'business' && (
        <>
          {/* Hero KPI Row */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">홈 관중 점유율 ({activeBiz.arenaName})</div>
              <div className="kpi-value font-mono" style={{ color: projection.attendancePct >= 90 ? '#4ade80' : '#fdb927' }}>
                {projection.attendancePct.toFixed(1)}%
              </div>
              <div className="kpi-sub">
                평균 {projection.avgAttendance.toLocaleString()} / {activeBiz.arenaCapacity.toLocaleString()}명 · 팬 만족도 {projection.fanSatisfactionProjected}%
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">시즌 예상 순이익 (세전 영업이익)</div>
              <div
                className="kpi-value font-mono"
                style={{ color: projection.projectedNetProfit >= 0 ? '#4ade80' : '#fb7185' }}
              >
                {projection.projectedNetProfit >= 0 ? '+' : '-'}
                {formatMillions(Math.abs(projection.projectedNetProfit))}
              </div>
              <div className="kpi-sub">
                총 매출 {formatMillions(projection.totalProjectedRevenue)} · 누진 사치세 {formatMillions(projection.luxuryTaxBill)}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">실시간 구단 가치 · 운영 현금</div>
              <div className="kpi-value font-mono" style={{ color: '#38bdf8' }}>
                ${projection.franchiseValuationB.toFixed(2)}B
              </div>
              <div className="kpi-sub">
                보유 운영 현금 <strong style={{ color: '#fdb927' }}>{formatMillions(activeBiz.cashReserve)}</strong>
                {activeBiz.seasonHomeGamesHosted > 0 && ` · 홈 ${activeBiz.seasonHomeGamesHosted}경기 누적 ${formatMillionsShort(activeBiz.seasonTicketRevenueYtd)}`}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">구단주 수익성 평가 등급</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 4 }}>
                <span
                  className="font-display"
                  style={{
                    fontSize: 26,
                    fontWeight: 900,
                    color: gradeColor,
                    lineHeight: 1,
                  }}
                >
                  {projection.ownerGrade}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)', marginBottom: 4 }}>
                    <span>재정 건전성</span>
                    <strong className="font-mono">{projection.financialHealthScore}%</strong>
                  </div>
                  <div style={{ height: 6, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${projection.financialHealthScore}%`,
                        height: '100%',
                        background: gradeColor,
                        borderRadius: 99,
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Main 2-Column Management Workspace */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))',
              gap: 16,
              alignItems: 'start',
            }}
          >
            {/* LEFT COLUMN: Ticket Pricing & Facility Upgrades */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Ticket Pricing Card */}
              <div className="panel">
                <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <h2 className="panel-title">
                    <Ticket size={16} color="#fdb927" />
                    티켓 가격 및 경기장 수익 최적화
                  </h2>
                  <button
                    id="btn-optimize-tickets"
                    className="btn btn-sm btn-sky"
                    onClick={optimizeTicketPrices}
                  >
                    <Sparkles size={13} /> 가격 자동 최적화
                  </button>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  {/* General Ticket Slider */}
                  <div className="settings-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>일반석 평균 티켓 가격</strong>
                      <span className="badge badge-sky font-mono">${activeBiz.generalTicketPrice} / 좌석</span>
                    </div>
                    <input
                      id="slider-general-ticket"
                      type="range"
                      min={45}
                      max={220}
                      step={5}
                      value={activeBiz.generalTicketPrice}
                      onChange={(e) =>
                        updateTicketPrices(Number(e.target.value), activeBiz.vipTicketPrice)
                      }
                      className="settings-range"
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      <span>$45 (초저가 만원 관중)</span>
                      <span>홈 경기당 티켓 매출 {formatMillions(projection.ticketRevenuePerHomeGame)}</span>
                      <span>$220 (프리미엄)</span>
                    </div>
                  </div>

                  {/* VIP Ticket Slider */}
                  <div className="settings-card">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong style={{ fontSize: 13 }}>VIP · 코트사이드 스위트 가격</strong>
                      <span className="badge badge-amber font-mono">${activeBiz.vipTicketPrice} / 좌석</span>
                    </div>
                    <input
                      id="slider-vip-ticket"
                      type="range"
                      min={250}
                      max={1200}
                      step={25}
                      value={activeBiz.vipTicketPrice}
                      onChange={(e) =>
                        updateTicketPrices(activeBiz.generalTicketPrice, Number(e.target.value))
                      }
                      className="settings-range"
                    />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                      <span>$250</span>
                      <span>
                        VIP 판매 {projection.vipSeatsSold.toLocaleString()} / {projection.vipSeatsTotal.toLocaleString()}석 · 매점 {formatMillions(projection.concessionPerHomeGame)}/경기
                      </span>
                      <span>$1,200</span>
                    </div>
                  </div>

                  {/* Live Arena Seat Map Mini-Visual */}
                  <div
                    className="settings-card"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 14,
                      background: 'linear-gradient(135deg, rgba(14,165,233,0.08), rgba(15,23,42,0.9))',
                    }}
                  >
                    <svg width="132" height="74" viewBox="0 0 132 74" style={{ flexShrink: 0 }}>
                      <rect x="4" y="4" width="124" height="66" rx="14" fill="#0f172a" stroke={projection.attendancePct >= 90 ? '#4ade80' : '#38bdf8'} strokeWidth="2.5" strokeDasharray={`${Math.round(projection.attendancePct * 3.4)} 400`} />
                      <rect x="16" y="14" width="100" height="46" rx="8" fill="rgba(253,185,39,0.12)" stroke="#fdb927" strokeWidth="1.5" />
                      <rect x="28" y="22" width="76" height="30" rx="3" fill="#1e293b" stroke="#64748b" strokeWidth="1" />
                      <line x1="66" y1="22" x2="66" y2="52" stroke="#64748b" strokeWidth="1" />
                      <circle cx="66" cy="37" r="6" fill="none" stroke="#64748b" strokeWidth="1" />
                    </svg>
                    <div style={{ flex: 1, fontSize: 12, lineHeight: 1.55 }}>
                      <div style={{ fontWeight: 800, color: '#38bdf8', marginBottom: 2 }}>
                        <Users size={13} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                        {activeBiz.arenaName} 실시간 점유 현황
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }}>
                        • 시즌 티켓 예상 수익: <strong className="font-mono" style={{ color: 'var(--text-primary)' }}>{formatMillions(projection.projectedSeasonTicketRevenue)}</strong><br />
                        • 시즌 매점·주차 수익: <strong className="font-mono" style={{ color: '#4ade80' }}>{formatMillions(projection.projectedSeasonConcessionRevenue)}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Facility Upgrades Card */}
              <div className="panel">
                <div className="panel-header">
                  <h2 className="panel-title">
                    <Award size={16} color="#4ade80" />
                    구단 시설 투자 & 업그레이드 (Lv.1 ~ Lv.5)
                  </h2>
                  <span className="badge badge-amber font-mono">
                    가용 현금 {formatMillions(activeBiz.cashReserve)}
                  </span>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {facilityCards.map((fc) => {
                    const cost = getFacilityUpgradeCost(fc.level);
                    const Icon = fc.icon;
                    const canAfford = cost !== null && activeBiz.cashReserve >= cost;
                    return (
                      <div key={fc.key} className="settings-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <Icon size={15} color={fc.color} />
                            <strong style={{ fontSize: 13 }}>{fc.title}</strong>
                            <span className="badge badge-sky font-mono">Lv.{fc.level} / 5</span>
                          </div>
                          {cost !== null ? (
                            <button
                              id={fc.id}
                              className={`btn btn-sm ${canAfford ? 'btn-primary' : ''}`}
                              disabled={!canAfford}
                              onClick={() => upgradeBusinessFacility(fc.key)}
                            >
                              Lv.{fc.level + 1} 업그레이드 (-{formatMillionsShort(cost)})
                            </button>
                          ) : (
                            <span className="badge badge-green">MAX Lv.5</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {[1, 2, 3, 4, 5].map((step) => (
                            <div
                              key={step}
                              style={{
                                flex: 1,
                                height: 6,
                                borderRadius: 4,
                                background: step <= fc.level ? fc.color : 'rgba(148,163,184,0.2)',
                              }}
                            />
                          ))}
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>{fc.effect}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Monthly Cash Flow Chart + Broadcast & Sponsor Contracts */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {/* Monthly Cash-Flow Bar Chart */}
              <div className="panel">
                <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <h2 className="panel-title">
                    <TrendingUp size={16} color="#38bdf8" />
                    월간 매출 vs 선수 급여 & 사치세 현금흐름
                  </h2>
                  <div style={{ display: 'flex', gap: 10, fontSize: 11 }}>
                    <span style={{ color: '#38bdf8' }}>■ 중계·티켓·굿즈 매출</span>
                    <span style={{ color: '#fdb927' }}>■ 선수 급여</span>
                    <span style={{ color: '#e8174b' }}>■ 사치세·운영비</span>
                  </div>
                </div>
                <div className="panel-body">
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      gap: 10,
                      alignItems: 'end',
                      height: 185,
                      padding: '12px 6px 4px',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    {projection.monthlyCashFlow.map((m) => {
                      const rev = m.ticketAndConcession + m.tvAndSponsor + m.merchRevenue;
                      const payH = Math.max(8, Math.round((m.payrollExpense / maxMonthlyVal) * 140));
                      const taxOpsH = Math.max(
                        6,
                        Math.round(((m.luxuryTaxExpense + m.operatingExpense) / maxMonthlyVal) * 140)
                      );
                      const revH = Math.max(12, Math.round((rev / maxMonthlyVal) * 140));
                      return (
                        <div
                          key={m.month}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 5,
                            height: '100%',
                            justifyContent: 'flex-end',
                          }}
                        >
                          <div style={{ fontSize: 10, color: '#38bdf8', fontWeight: 700 }} className="font-mono">
                            ${(rev / 1_000_000).toFixed(0)}M
                          </div>
                          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 145 }}>
                            <div
                              title={`${m.month} 총 매출: ${formatMillions(rev)}`}
                              style={{
                                width: 14,
                                height: revH,
                                borderRadius: '4px 4px 0 0',
                                background: 'linear-gradient(180deg, #38bdf8, #0284c7)',
                              }}
                            />
                            <div
                              title={`${m.month} 급여: ${formatMillions(m.payrollExpense)} / 사치세+운영: ${formatMillions(m.luxuryTaxExpense + m.operatingExpense)}`}
                              style={{
                                width: 14,
                                display: 'flex',
                                flexDirection: 'column',
                                justifyContent: 'flex-end',
                                height: Math.min(145, payH + taxOpsH),
                              }}
                            >
                              <div
                                style={{
                                  height: taxOpsH,
                                  borderRadius: '4px 4px 0 0',
                                  background: '#e8174b',
                                }}
                              />
                              <div
                                style={{
                                  height: payH,
                                  background: '#fdb927',
                                }}
                              />
                            </div>
                          </div>
                          <span style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>
                            {m.month}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Annual P&L Breakdown */}
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: 10,
                      marginTop: 12,
                      fontSize: 12,
                    }}
                  >
                    <div className="settings-card" style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 700, color: '#4ade80', marginBottom: 6 }}>연간 예상 매출 ({formatMillions(projection.totalProjectedRevenue)})</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>NBA 전국 중계권 분배</span>
                        <span className="font-mono">{formatMillions(projection.nationalTvShare)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>티켓 · 매점 합계</span>
                        <span className="font-mono">{formatMillions(projection.projectedSeasonTicketRevenue + projection.projectedSeasonConcessionRevenue)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>지역 TV 중계권</span>
                        <span className="font-mono">{formatMillions(projection.regionalTvRevenue)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-secondary)' }}>스폰서십 · 유니폼 굿즈</span>
                        <span className="font-mono">{formatMillions(projection.sponsorRevenue + projection.merchRevenue)}</span>
                      </div>
                    </div>

                    <div className="settings-card" style={{ padding: '10px 12px' }}>
                      <div style={{ fontWeight: 700, color: '#fb7185', marginBottom: 6 }}>연간 예상 지출 ({formatMillions(projection.totalProjectedExpense)})</div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>선수단 총 페이롤</span>
                        <span className="font-mono">{formatMillions(projection.payrollExpense)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>26-27 누진 사치세</span>
                        <span className="font-mono" style={{ color: projection.luxuryTaxBill > 0 ? '#fb7185' : '#4ade80' }}>
                          {formatMillions(projection.luxuryTaxBill)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
                        <span style={{ color: 'var(--text-secondary)' }}>스태프 · 아레나 운영비</span>
                        <span className="font-mono">{formatMillions(projection.staffAndArenaOperatingCost)}</span>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-subtle)', paddingTop: 4, marginTop: 4, fontWeight: 800 }}>
                        <span>예상 순이익</span>
                        <span className="font-mono" style={{ color: projection.projectedNetProfit >= 0 ? '#4ade80' : '#fb7185' }}>
                          {projection.projectedNetProfit >= 0 ? '+' : '-'}{formatMillions(Math.abs(projection.projectedNetProfit))}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Regional TV & Sponsorship Contract Negotiation Panel */}
              <div className="panel">
                <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <h2 className="panel-title">
                    <Tv size={16} color="#fdb927" />
                    지역 TV 중계권 & 스폰서십 계약 협상
                  </h2>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      id="btn-deals-tv"
                      className={`btn btn-sm ${dealTab === 'tv' ? 'btn-sky' : ''}`}
                      onClick={() => setDealTab('tv')}
                    >
                      지역 TV 중계권
                    </button>
                    <button
                      id="btn-deals-sponsor"
                      className={`btn btn-sm ${dealTab === 'sponsor' ? 'btn-sky' : ''}`}
                      onClick={() => setDealTab('sponsor')}
                    >
                      유니폼 · 아레나 스폰서십
                    </button>
                  </div>
                </div>
                <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activeOffers.map((deal) => {
                    const isSigned = deal.id === activeDealId;
                    const locked =
                      deal.minFanSatisfaction !== undefined &&
                      activeBiz.fanSatisfaction < deal.minFanSatisfaction;
                    return (
                      <div
                        key={deal.id}
                        className="settings-card"
                        style={{
                          borderColor: isSigned ? 'rgba(74, 222, 128, 0.55)' : 'var(--border-subtle)',
                          background: isSigned ? 'rgba(74, 222, 128, 0.08)' : 'var(--bg-elevated)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <strong style={{ fontSize: 13 }}>{deal.partnerName}</strong>
                            <span className="badge badge-muted" style={{ fontSize: 10 }}>{deal.tierLabel}</span>
                          </div>
                          {isSigned ? (
                            <span className="badge badge-green">
                              <CheckCircle2 size={11} style={{ marginRight: 3 }} /> 계약 중
                            </span>
                          ) : (
                            <button
                              id={`btn-sign-deal-${deal.id}`}
                              className="btn btn-sm btn-primary"
                              disabled={locked}
                              onClick={() => selectBusinessDeal(deal.id)}
                            >
                              {locked ? `팬 만족도 ${deal.minFanSatisfaction}%+ 필요` : '계약 체결'}
                            </button>
                          )}
                        </div>
                        <div style={{ fontSize: 12, color: '#38bdf8', fontWeight: 700, marginBottom: 3 }} className="font-mono">
                          연 {formatMillions(deal.annualValue)} × {deal.years}년 · 승리 보너스 +${(deal.winBonusPerWin / 1_000_000).toFixed(2)}M/승
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                          {deal.description}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================= SUB-TAB 2: 2026-27 CBA CAP & EXCEPTIONS ================= */}
      {activeSubTab === 'cba' && (
        <>
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">총 페이롤 (데드캡 포함)</div>
              <div className="kpi-value font-mono">{formatMillions(team.payroll)}</div>
              <div className="kpi-sub">{cap.detail}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">CBA 상태</div>
              <div style={{ marginTop: 6 }}>
                <span className={`badge badge-${cap.tone}`} style={{ fontSize: 13, padding: '4px 10px' }}>
                  {cap.label}
                </span>
              </div>
              <div className="kpi-sub" style={{ marginTop: 8 }}>
                하드캡: {team.hardCap ? `${team.hardCap} Apron 하드캡 적용` : '없음 (Not Hard Capped)'}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">데드캡 (Dead Cap)</div>
              <div className="kpi-value font-mono">{formatMillions(team.deadCap)}</div>
              <div className="kpi-sub">
                {team.deadCapNote}
                {(team.stretchedDeadCap?.length ?? 0) > 0 && (
                  <span className="badge badge-amber" style={{ marginLeft: 6, fontSize: 10 }}>
                    스트레치 {team.stretchedDeadCap!.length}건
                  </span>
                )}
              </div>
            </div>
            {(() => {
              const cashSt = getTeamTradeCashStatus(team, cba, leagueSettings.enforceSecondApron);
              return (
                <div className="kpi-card" id="kpi-trade-cash-status">
                  <div className="kpi-label">트레이드 현금 잔여 한도 (26-27)</div>
                  <div
                    className="kpi-value font-mono"
                    style={{ color: cashSt.canSendCash ? '#4ade80' : '#fb7185' }}
                  >
                    {formatMillions(cashSt.remainingSend)}
                  </div>
                  <div className="kpi-sub">
                    {overSecondApron && leagueSettings.enforceSecondApron
                      ? `⛔ 2nd Apron 초과로 송출 전면 금지 (한도 ${formatMillions(cashSt.limit)})`
                      : `사용 ${formatMillions(cashSt.sent)} / 한도 ${formatMillions(cashSt.limit)}${cashSt.received > 0 ? ` · 수령 ${formatMillions(cashSt.received)}` : ''}`}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <DollarSign size={17} color="#fdb927" />
                2026-27 CBA 샐러리캡 임계점 시각화
              </h2>
              <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                Cap {formatMillions(cba.salaryCap)} · Tax {formatMillions(cba.luxuryTax)} · 1st {formatMillions(cba.firstApron)} · 2nd {formatMillions(cba.secondApron)}
              </span>
            </div>
            <div className="panel-body">
              <div className="cap-gauge-wrap">
                <div className="cap-gauge-track">
                  <div
                    className="cap-gauge-fill"
                    style={{ width: pct(team.payroll), background: gaugeColor }}
                  />
                  {capMarkers.map((m) => (
                    <div
                      key={m.key}
                      className={`cap-marker cap-marker-${m.pos}`}
                      style={{ left: pct(m.val), background: m.color }}
                    >
                      <div className={`cap-marker-label cap-marker-label-${m.pos}`}>
                        <span className="cap-marker-title" style={{ color: m.color }}>
                          {m.title}
                        </span>
                        <span className="cap-marker-amt font-mono">{m.amount}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {overSecondApron && (
                <div
                  style={{
                    marginTop: 14,
                    padding: 12,
                    borderRadius: 'var(--radius-sm)',
                    background: 'rgba(232, 23, 75, 0.12)',
                    border: '1px solid rgba(232, 23, 75, 0.35)',
                    display: 'flex',
                    gap: 10,
                    alignItems: 'flex-start',
                    fontSize: 12,
                  }}
                >
                  <ShieldAlert size={16} color="#fb7185" style={{ flexShrink: 0, marginTop: 2 }} />
                  <div>
                    <strong style={{ color: '#fb7185' }}>2nd Apron 제약 활성화 ({formatMillions(cba.secondApron)} 초과):</strong>{' '}
                    Taxpayer MLE·BAE 사용 불가, 바이아웃 영입 차단, 트레이드 100% 매칭(합산 불가), 현금 송출 불가, 7년 뒤 1라운드 픽 동결(5년 중 3회 초과 시 30순위 강등).
                  </div>
                </div>
              )}

              {/* Phase 25: Real Repeater Luxury Tax & 2nd Apron Pick Freeze Tracker */}
              {(() => {
                const cbaHist = getTeamCbaHistory(team);
                const apron5 = countSecondApronSeasonsLast5(team, seasonStartYear);
                const frozenList = cbaHist.frozenFirstRoundPicks ?? [];
                return (
                  <div
                    id="cba-history-audit-panel"
                    style={{
                      marginTop: 14,
                      padding: 12,
                      borderRadius: 'var(--radius-sm)',
                      background: '#0b1220',
                      border: '1px solid var(--border-subtle)',
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                      gap: 10,
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>리피터 사치세 이력 (최근 4시즌)</div>
                      <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong className="font-mono" style={{ color: projection.isRepeaterTaxpayer ? '#fb7185' : '#4ade80' }}>
                          {projection.taxpayerSeasonsLast4} / 4시즌 납부
                        </strong>
                        <span className={`badge ${projection.isRepeaterTaxpayer ? 'badge-red' : 'badge-green'}`} style={{ fontSize: 10 }}>
                          {projection.isRepeaterTaxpayer ? '리피터 중과세(+$1.00)' : '일반 사치세율'}
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                        예상 사치세: <span className="font-mono">{formatMillions(projection.luxuryTaxBill)}</span>
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>2nd Apron 누적 (최근 5시즌)</div>
                      <div style={{ marginTop: 4, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <strong className="font-mono" style={{ color: apron5 >= 2 ? '#fb7185' : apron5 === 1 ? '#fdb927' : '#38bdf8' }}>
                          {apron5} / 5시즌 초과
                        </strong>
                        <span className={`badge ${apron5 >= 3 ? 'badge-red' : apron5 >= 1 ? 'badge-amber' : 'badge-muted'}`} style={{ fontSize: 10 }}>
                          {apron5 >= 3 ? '30순위 강등 발동 구간' : apron5 >= 1 ? '픽 동결 주의' : '안전'}
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 3 }}>
                        5년 중 3회 초과 시 동결 1R 픽 → 1R 최하위(#30) 강등
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>2nd Apron 동결 1R 픽</div>
                      <div style={{ marginTop: 4, fontSize: 11.5, color: frozenList.length > 0 ? '#fdb927' : 'var(--text-secondary)' }}>
                        {frozenList.length === 0
                          ? '동결된 1라운드 픽 없음'
                          : frozenList
                              .map((f) => `${f.year} 1R (${f.movedToEndOfFirstRound ? '#30 강등 확정' : '동결'})`)
                              .join(', ')}
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">2026-27 캡 예외조항 현황 (CBA §83)</h2>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                FA 시장 엔진(Cap Sheet)과 실시간 동기화됨
              </span>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>예외조항</th>
                    <th>가용 금액 (26-27)</th>
                    <th>최대 기간</th>
                    <th>가용 여부</th>
                    <th>비고</th>
                  </tr>
                </thead>
                <tbody>
                  {exceptions.map((ex) => (
                    <tr key={ex.name}>
                      <td><strong>{ex.name}</strong></td>
                      <td className="font-mono">
                        {formatMoney(ex.amount)}
                        {ex.amount < ex.fullAmount && (
                          <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>
                            (잔여 / 총 {formatMillions(ex.fullAmount)})
                          </span>
                        )}
                      </td>
                      <td>{ex.years}</td>
                      <td>
                        <span className={`badge ${ex.available ? 'badge-green' : 'badge-red'}`}>
                          {ex.available ? '사용 가능' : '제한됨'}
                        </span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{ex.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Phase 29 · 스트레치 프로비전 (2N+1 분할 방출) · 트레이드 키커 · 포이즌 필 감사 센터 */}
          {(() => {
            const stdPlayersSorted = [...team.players]
              .filter((p) => !p.isTwoWay)
              .sort((a, b) => b.salary - a.salary);
            const selectedStretchPlayer =
              stdPlayersSorted.find((p) => p.id === stretchPlayerId) ??
              stdPlayersSorted.find((p) => !isPlayerNonGuaranteed(p, currentDate, seasonStartYear, cba)) ??
              stdPlayersSorted[0] ??
              null;
            const stretchSchedule = selectedStretchPlayer
              ? parsePlayerContractSchedule(selectedStretchPlayer, seasonStartYear, 6)
              : undefined;
            const stretchQuote = selectedStretchPlayer
              ? computeStretchProvisionQuote({
                  team,
                  player: selectedStretchPlayer,
                  currentDate,
                  seasonStartYear,
                  cba,
                  explicitSchedule: stretchSchedule,
                })
              : null;
            const activeStretched = getTeamStretchedDeadCapForYear(team, seasonStartYear);
            const stretchLimit15 = Math.round(cba.salaryCap * 0.15);
            const projectedStretchTotal = stretchQuote
              ? stretchQuote.projectedTotalStretchedAnnual
              : activeStretched.total;
            const stretchUsagePct = Math.min(
              100,
              Math.round((projectedStretchTotal / Math.max(1, stretchLimit15)) * 100)
            );

            const kickerPlayers = team.players
              .map((p) => ({ player: p, info: getPlayerTradeKickerInfo(p, cba, seasonStartYear) }))
              .filter((x) => x.info.hasKicker);
            const poisonPillPlayers = team.players
              .map((p) => ({ player: p, info: getPlayerPoisonPillInfo(p, cba, seasonStartYear) }))
              .filter((x) => x.info.active);

            return (
              <div
                id="cba-stretch-provision-panel"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))',
                  gap: 14,
                }}
              >
                {/* 좌측: 스트레치 프로비전 (2N+1) 계산기 & 다년도 데드캡 실행 */}
                <div className="panel" style={{ marginBottom: 0 }}>
                  <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <h2 className="panel-title">
                      <Scissors size={16} color="#fdb927" />
                      스트레치 프로비전 (Stretch Provision · 2N+1 분할 방출)
                    </h2>
                    <span className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                      CBA 15% 한도 {formatMillions(stretchLimit15)}/년
                    </span>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      <select
                        id="select-stretch-player"
                        className="search-input"
                        style={{ flex: 1, minWidth: 220 }}
                        value={selectedStretchPlayer?.id ?? ''}
                        onChange={(e) => setStretchPlayerId(e.target.value)}
                      >
                        {stdPlayersSorted.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.pos} · OVR {p.ovr} · {formatMillions(p.salary)} · {p.contract})
                          </option>
                        ))}
                      </select>
                      <button
                        id="btn-execute-stretch-waive"
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={!selectedStretchPlayer || !stretchQuote?.eligible || stdPlayersSorted.length <= 10}
                        onClick={async () => {
                          if (!selectedStretchPlayer) return;
                          const ok = await stretchWaivePlayer(selectedStretchPlayer.id);
                          if (ok) setStretchPlayerId('');
                        }}
                      >
                        <Scissors size={13} />
                        스트레치 방출 실행
                      </button>
                    </div>

                    {selectedStretchPlayer && stretchQuote && (
                      <div
                        className="settings-card"
                        style={{
                          padding: '10px 12px',
                          background: '#0b1220',
                          borderColor: stretchQuote.eligible
                            ? 'rgba(253, 185, 39, 0.38)'
                            : 'rgba(232, 23, 75, 0.45)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 8,
                        }}
                      >
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                            gap: 8,
                            fontSize: 11.5,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>잔여 보장 총액</div>
                            <strong className="font-mono" style={{ color: '#f8fafc', fontSize: 13 }}>
                              {formatMillions(stretchQuote.totalRemainingGuaranteed)}
                            </strong>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              잔여 {stretchQuote.remainingYears}년
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>분할 기간 (2N+1)</div>
                            <strong className="font-mono" style={{ color: '#38bdf8', fontSize: 13 }}>
                              {stretchQuote.stretchYears}년
                            </strong>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                              {stretchQuote.startSeasonYear}~{stretchQuote.endSeasonYear}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>연간 분할 데드캡</div>
                            <strong className="font-mono" style={{ color: '#fdb927', fontSize: 13 }}>
                              {formatMillions(stretchQuote.annualDeadCap)}/년
                            </strong>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>매년 샐러리 반영</div>
                          </div>
                          <div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>올해 즉시 캡 절감</div>
                            <strong className="font-mono" style={{ color: '#4ade80', fontSize: 13 }}>
                              +{formatMillions(stretchQuote.immediateCapRelief)}
                            </strong>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>사치세·에이프런 완화</div>
                          </div>
                        </div>

                        <div>
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              fontSize: 10.5,
                              color: 'var(--text-secondary)',
                              marginBottom: 4,
                            }}
                          >
                            <span>스트레치 연간 데드캡 합계 (CBA 15% 상한 검증)</span>
                            <span
                              className="font-mono"
                              style={{ color: stretchQuote.exceeds15PctRule ? '#fb7185' : '#38bdf8' }}
                            >
                              {formatMillions(projectedStretchTotal)} / {formatMillions(stretchLimit15)} ({stretchUsagePct}%)
                            </span>
                          </div>
                          <div className="rating-bar-bg" style={{ height: 6 }}>
                            <div
                              className="rating-bar-fill"
                              style={{
                                width: `${stretchUsagePct}%`,
                                background: stretchQuote.exceeds15PctRule ? '#e8174b' : '#fdb927',
                              }}
                            />
                          </div>
                        </div>

                        {!stretchQuote.eligible && stretchQuote.reason && (
                          <div style={{ fontSize: 11, color: '#fb7185', fontWeight: 600 }}>
                            ⛔ {stretchQuote.reason}
                          </div>
                        )}
                      </div>
                    )}

                    {/* 현재 구단 다년도 스트레치 데드캡 이월 현황 */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5 }}>
                        <strong style={{ color: 'var(--text-secondary)' }}>
                          활성 다년도 스트레치 데드캡 ({activeStretched.entries.length}건)
                        </strong>
                        <span className="font-mono" style={{ color: '#fdb927', fontWeight: 700 }}>
                          연 {formatMillions(activeStretched.total)}
                        </span>
                      </div>
                      {activeStretched.entries.length === 0 ? (
                        <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                          현재 다년도 스트레치 분할 데드캡이 없습니다. 보장 계약을 스트레치 방출하면 잔여 기간(2N+1년) 동안 매년 자동 이월됩니다.
                        </div>
                      ) : (
                        activeStretched.entries.map((ent) => {
                          const remainYrs = Math.max(1, ent.endSeasonYear - seasonStartYear + 1);
                          return (
                            <div
                              key={ent.id}
                              className="settings-card"
                              style={{
                                padding: '8px 10px',
                                background: 'rgba(253, 185, 39, 0.08)',
                                borderColor: 'rgba(253, 185, 39, 0.35)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <div style={{ fontSize: 12 }}>
                                <strong>{ent.playerName}</strong>
                                <span className="badge badge-amber font-mono" style={{ marginLeft: 6, fontSize: 10 }}>
                                  연 {formatMillions(ent.annualAmount)}
                                </span>
                                <span style={{ fontSize: 11, color: 'var(--text-secondary)', marginLeft: 6 }}>
                                  ({ent.startSeasonYear}-{String((ent.startSeasonYear + 1) % 100).padStart(2, '0')} ~ {ent.endSeasonYear}-{String((ent.endSeasonYear + 1) % 100).padStart(2, '0')} · 잔여 {remainYrs}시즌)
                                </span>
                              </div>
                              <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                총 {formatMillions(ent.totalRemaining)} / {ent.stretchYears}년 분할
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* 우측: 트레이드 키커(TK 최대 15%) · 포이즌 필(Poison Pill) 계약 조항 감사 */}
                <div className="panel" style={{ marginBottom: 0 }}>
                  <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <h2 className="panel-title">
                      <Zap size={16} color="#38bdf8" />
                      트레이드 키커(TK) · 포이즌 필 조항 감사
                    </h2>
                    <div style={{ display: 'flex', gap: 5 }}>
                      <span className="badge badge-amber" style={{ fontSize: 10.5 }}>
                        TK {kickerPlayers.length}명
                      </span>
                      <span className="badge badge-red" style={{ fontSize: 10.5 }}>
                        포이즌 필 {poisonPillPlayers.length}명
                      </span>
                    </div>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {kickerPlayers.length === 0 && poisonPillPlayers.length === 0 ? (
                      <div
                        className="settings-card"
                        style={{ padding: '10px 12px', background: '#0b1220', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55 }}
                      >
                        현재 <strong>{team.abbr}</strong> 로스터에는 활성화된 트레이드 키커(TK) 또는 포이즌 필 조항 보유 선수가 없습니다.
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                          • <strong>트레이드 키커(최대 15%)</strong>: 이적 시 잔여 연봉에 보너스 가산(YOS 맥스 상한 준수) · 수신팀 매칭 및 페이롤에 즉시 반영<br />
                          • <strong>포이즌 필</strong>: 루키 스케일 연장 체결 후 7월 1일 전 트레이드 시 발신팀(루키 연봉) vs 수신팀(연장 평균 연봉) 비대칭 매칭 적용
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {poisonPillPlayers.map(({ player, info }) => (
                          <div
                            key={`pp-${player.id}`}
                            className="settings-card"
                            style={{
                              padding: '9px 11px',
                              background: 'rgba(232, 23, 75, 0.08)',
                              borderColor: 'rgba(232, 23, 75, 0.38)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <strong style={{ fontSize: 12.5 }}>{player.name}</strong>
                                <span className="badge badge-red" style={{ fontSize: 10 }}>
                                  ☣️ 포이즌 필 (7/1 해제)
                                </span>
                              </div>
                              <span className="font-mono" style={{ fontSize: 11.5, color: '#fda4af' }}>
                                발신 {formatMillions(info.outgoingMatchingSalary)} vs 수신 {formatMillions(info.incomingMatchingSalary)}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                              {info.note ?? '루키 연장 비대칭 매칭 적용 중 (7월 1일 롤오버 시 자동 해제)'}
                            </div>
                          </div>
                        ))}

                        {kickerPlayers.map(({ player, info }) => (
                          <div
                            key={`tk-${player.id}`}
                            className="settings-card"
                            style={{
                              padding: '9px 11px',
                              background: 'rgba(253, 185, 39, 0.08)',
                              borderColor: 'rgba(253, 185, 39, 0.38)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 4,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                <strong style={{ fontSize: 12.5 }}>{player.name}</strong>
                                <span className="badge badge-amber" style={{ fontSize: 10 }}>
                                  ⚡ TK {info.kickerPct}%
                                </span>
                              </div>
                              <span className="font-mono" style={{ fontSize: 11.5, color: '#fde68a' }}>
                                {info.effectiveBonus > 0
                                  ? `이적 시 +${formatMillions(info.effectiveBonus)} (→ ${formatMillions(info.adjustedSalary)})`
                                  : `맥스 상한 도달 (+$0.00M)`}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                              계약: {player.contract} · YOS 맥스 상한 {formatMillions(info.maxSalaryCap)}
                              {info.cappedByMax ? ' (맥스 초과분 자동 절삭)' : ''}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      ※ 트레이드 머신에서 <strong>TK(트레이드 키커)</strong> · <strong>포이즌 필</strong> 보유 선수를 거래에 포함하면 발신/수신 비대칭 매칭과 키커 발동 연봉이 실시간 CBA 검증에 자동 반영됩니다.
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Phase 26 · CBA 심화 2탄: TPE 만료 타이머 · 1/10 비보장 마감 · 바이아웃 에이프런 · 투웨이 50G 센터 */}
          {(() => {
            const activeTpes = getActiveTeamTpes(team, currentDate);
            const guaranteeDate = getGuaranteeDeadlineDate(seasonStartYear);
            const daysToJan10 = getDaysUntilDate(currentDate, guaranteeDate);
            const nonGuaranteedPlayers = team.players.filter((p) =>
              isPlayerNonGuaranteed(p, currentDate, seasonStartYear, cba)
            );
            const twoWayPlayers = team.players.filter((p) => p.isTwoWay);
            const stdRosterCount = team.players.filter((p) => !p.isTwoWay).length;
            const isOverFirstApron = team.payroll >= cba.firstApron;
            const availBuyouts = (deadlineMarket?.buyoutMarket ?? []).filter((b) => b.status === 'available');
            const blockedBuyoutsCount = isOverFirstApron
              ? availBuyouts.filter((b) => b.previousSalary > cba.nonTaxMle).length
              : 0;

            return (
              <div id="cba-advanced-center" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14 }}>
                  {/* 1) 보유 트레이드 예외조항 (TPE) 만료 타이머 */}
                  <div className="panel" style={{ marginBottom: 0 }}>
                    <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                      <h2 className="panel-title">
                        <Sparkles size={16} color="#38bdf8" />
                        보유 트레이드 예외조항 (TPE) 만료 타이머
                      </h2>
                      <span className="badge badge-sky">보유 {activeTpes.length}건 · 1년 유효</span>
                    </div>
                    <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {activeTpes.length === 0 ? (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '10px 4px' }}>
                          현재 보유 중인 유효 TPE가 없습니다. 오버캡 상태에서 송출 연봉이 영입 연봉보다 $1.0M 이상 큰 트레이드를 실행하면 차액만큼 1년 유효 TPE가 자동 생성됩니다.
                        </div>
                      ) : (
                        activeTpes.map((tpe) => {
                          const daysLeft = Math.max(0, getDaysUntilDate(currentDate, tpe.expiresDate));
                          const remainPct = Math.max(4, Math.min(100, Math.round((daysLeft / 365) * 100)));
                          const usability = canTeamUseTpe({
                            team,
                            tpe,
                            cba,
                            currentDate,
                            currentSeasonStartYear: seasonStartYear,
                            enforceSecondApron: leagueSettings.enforceSecondApron,
                          });
                          const barColor = !usability.usable
                            ? '#e8174b'
                            : daysLeft <= 45
                              ? '#f59e0b'
                              : '#38bdf8';
                          return (
                            <div
                              key={tpe.id}
                              className="settings-card"
                              style={{
                                padding: '10px 12px',
                                background: '#0b1220',
                                borderColor: usability.usable ? 'rgba(56, 189, 248, 0.35)' : 'rgba(232, 23, 75, 0.45)',
                              }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                  <strong className="font-mono" style={{ fontSize: 14, color: '#f8fafc' }}>
                                    {formatMillions(tpe.amount)} TPE
                                  </strong>
                                  <span className={`badge ${usability.usable ? 'badge-green' : 'badge-red'}`} style={{ fontSize: 10 }}>
                                    {usability.usable ? '사용 가능' : '에이프런 제한'}
                                  </span>
                                </div>
                                <span
                                  className={`badge ${daysLeft <= 45 ? 'badge-red' : daysLeft <= 120 ? 'badge-amber' : 'badge-sky'}`}
                                  style={{ fontSize: 10.5 }}
                                >
                                  만료 D-{daysLeft} ({tpe.expiresDate})
                                </span>
                              </div>
                              <div className="rating-bar-bg" style={{ height: 7, marginBottom: 6 }}>
                                <div className="rating-bar-fill" style={{ width: `${remainPct}%`, background: barColor }} />
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)', gap: 6, flexWrap: 'wrap' }}>
                                <span>출처: {tpe.sourcePlayerName} ({tpe.createdDate})</span>
                                <span className="font-mono">최대 흡수: {formatMillions(tpe.amount + 250_000)}</span>
                              </div>
                              {!usability.usable && usability.reason && (
                                <div style={{ fontSize: 10.5, color: '#fb7185', marginTop: 4 }}>
                                  ⛔ {usability.reason}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                        ※ 2023~26 NBA CBA: TPE는 타 선수 연봉과 합산 불가(단독 흡수 전용)이며, 1st Apron 초과 팀은 직전 시즌 TPE 사용 제한 · 2nd Apron 초과 팀은 모든 TPE 사용이 금지됩니다.
                      </div>
                    </div>
                  </div>

                  {/* 2) 1월 10일 비보장 계약 마감 + 바이아웃 에이프런 제한 판정 */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <div className="panel" style={{ marginBottom: 0 }}>
                      <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <h2 className="panel-title">
                          <CalendarRange size={16} color="#fdb927" />
                          1월 10일 비보장 계약 보장 마감
                        </h2>
                        <span className={`badge ${daysToJan10 <= 0 ? 'badge-muted' : daysToJan10 <= 10 ? 'badge-red' : 'badge-amber'}`}>
                          {daysToJan10 <= 0 ? `전액 보장 확정 (${guaranteeDate})` : `마감 D-${daysToJan10} (${guaranteeDate})`}
                        </span>
                      </div>
                      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {daysToJan10 <= 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            🔒 {guaranteeDate} 계약 보장 마감 시한이 경과하여 로스터의 모든 표준 계약이 잔여 시즌 전액 보장으로 확정되었습니다.
                          </div>
                        ) : nonGuaranteedPlayers.length === 0 ? (
                          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                            현재 로스터에 1월 10일 전 비보장 표준 계약 대상 선수가 없습니다. (전원 보장 계약)
                          </div>
                        ) : (
                          nonGuaranteedPlayers.map((p) => {
                            const q = computeWaiveDeadCap(p, currentDate, seasonStartYear, cba);
                            return (
                              <div
                                key={p.id}
                                className="settings-card"
                                style={{
                                  padding: '8px 10px',
                                  background: '#0b1220',
                                  borderColor: 'rgba(253, 185, 39, 0.35)',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: 8,
                                  flexWrap: 'wrap',
                                }}
                              >
                                <div>
                                  <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                                    {p.name}{' '}
                                    <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
                                      ({p.pos} · OVR {p.ovr} · 연봉 {formatMillions(p.salary)})
                                    </span>
                                  </div>
                                  <div style={{ fontSize: 11, color: '#4ade80', marginTop: 2 }}>
                                    1/10 전 웨이브 시 데드캡 <span className="font-mono">{formatMillions(q.deadCap)}</span> · 캡{' '}
                                    <strong className="font-mono">+{formatMillions(q.capSaved)}</strong> 절감
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  id={`btn-cba-waive-ng-${p.id}`}
                                  className="btn btn-sm btn-danger"
                                  onClick={() => waivePlayer(p.id)}
                                >
                                  비보장 웨이브
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    <div className="panel" style={{ marginBottom: 0 }}>
                      <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                        <h2 className="panel-title">
                          <ShieldAlert size={16} color={isOverFirstApron ? '#fb7185' : '#4ade80'} />
                          바이아웃 마켓 · 에이프런 제한 판정
                        </h2>
                        <span className={`badge ${isOverFirstApron ? 'badge-red' : 'badge-green'}`}>
                          {overSecondApron
                            ? '2nd Apron 초과 (제한)'
                            : isOverFirstApron
                              ? '1st Apron 초과 (제한)'
                              : '1st Apron 미만 (자유)'}
                        </span>
                      </div>
                      <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                          {isOverFirstApron ? (
                            <>
                              ⚠️ <strong style={{ color: '#fb7185' }}>에이프런 바이아웃 금지 발동 중:</strong> 직전 연봉이 Non-Tax MLE(
                              <strong className="font-mono">{formatMillions(cba.nonTaxMle)}</strong>)를 초과한 바이아웃 선수는 영입할 수 없습니다.
                            </>
                          ) : (
                            <>
                              ✅ <strong style={{ color: '#4ade80' }}>전원 영입 가능:</strong> 1st Apron({formatMillions(cba.firstApron)}) 미만으로 직전 연봉 무관 모든 바이아웃 베테랑 영입이 가능합니다.
                            </>
                          )}
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            현재 바이아웃 시장 {availBuyouts.length}명
                            {blockedBuyoutsCount > 0 ? ` (에이프런 차단 ${blockedBuyoutsCount}명)` : ''} · PO 자격 마감 3/1
                          </span>
                          <button
                            type="button"
                            className="btn btn-sm btn-sky"
                            onClick={() => setActiveTab('trade')}
                          >
                            바이아웃 · 트레이드 데스크 이동
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3) 투웨이(Two-Way) 정규시즌 50경기 출전 상한 카운터 */}
                <div className="panel" style={{ marginBottom: 0 }}>
                  <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <h2 className="panel-title">
                      <Users size={16} color="#38bdf8" />
                      투웨이(Two-Way) 정규시즌 50경기 출전 상한 카운터 ({twoWayPlayers.length} / 3)
                    </h2>
                    <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                      50경기 소진 또는 플레이오프 진출 시 정규 NBA 계약 전환 필수 (현재 표준 {stdRosterCount}/15)
                    </span>
                  </div>
                  <div className="panel-body">
                    {twoWayPlayers.length === 0 ? (
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        현재 보유 중인 투웨이(Two-Way) 계약 선수가 없습니다.
                      </div>
                    ) : (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: 10 }}>
                        {twoWayPlayers.map((p) => {
                          const played = getTwoWayGamesPlayed(p, playerStats);
                          const remain = Math.max(0, TWO_WAY_REGULAR_SEASON_LIMIT - played);
                          const pctUsed = Math.min(100, Math.round((played / TWO_WAY_REGULAR_SEASON_LIMIT) * 100));
                          const barColor =
                            played >= TWO_WAY_REGULAR_SEASON_LIMIT
                              ? '#e8174b'
                              : played >= 40
                                ? '#f59e0b'
                                : '#38bdf8';
                          return (
                            <div
                              key={p.id}
                              className="settings-card"
                              style={{ padding: '10px 12px', background: '#0b1220' }}
                            >
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 5 }}>
                                <strong style={{ fontSize: 12.5 }}>
                                  {p.name} <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>({p.pos}·{p.ovr})</span>
                                </strong>
                                <span className={`badge ${played >= TWO_WAY_REGULAR_SEASON_LIMIT ? 'badge-red' : played >= 40 ? 'badge-amber' : 'badge-sky'}`} style={{ fontSize: 10 }}>
                                  {played} / {TWO_WAY_REGULAR_SEASON_LIMIT}G
                                </span>
                              </div>
                              <div className="rating-bar-bg" style={{ height: 7, marginBottom: 6 }}>
                                <div className="rating-bar-fill" style={{ width: `${pctUsed}%`, background: barColor }} />
                              </div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11, color: 'var(--text-muted)', gap: 6 }}>
                                <span>
                                  {remain === 0 ? '상한 소진 (정규 전환 필요)' : `잔여 ${remain}경기 · PO 불가`}
                                </span>
                                {stdRosterCount < 15 && (
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-sky"
                                    style={{ padding: '2px 7px', fontSize: 10 }}
                                    onClick={() => convertTwoWayToStandard(p.id)}
                                  >
                                    정규 전환
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Phase 27 · 부상 예외조항(DPE) · 10일 단기 계약 · 하드십 긴급 로스터 센터 */}
          {(() => {
            const dpeScan = getDpeEligibleInjuredPlayers({
              team,
              currentDate,
              seasonStartYear,
              cba,
              enforceSecondApron: leagueSettings.enforceSecondApron,
            });
            const activeDpeState = getActiveDpe({
              team,
              cba,
              currentDate,
              enforceSecondApron: leagueSettings.enforceSecondApron,
            });
            const hardship = getTeamHardshipStatus(team);
            const tenDayOpenDate = getTenDayOpenDate(seasonStartYear);
            const tenDaySalary = computeTenDaySalary(cba);
            const tenDayRosterPlayers = team.players.filter((p) => Boolean(p.tenDayContract));
            const topEmergencyFAs = [...freeAgents]
              .sort((a, b) => b.ovr - a.ovr)
              .slice(0, 6);

            const dpeWindowTotal = Math.max(
              1,
              getDaysUntilDate(`${seasonStartYear}-10-20`, dpeScan.expirationDate)
            );
            const dpeRemainPct = activeDpeState.dpe
              ? Math.max(5, Math.min(100, Math.round((activeDpeState.daysLeft / dpeWindowTotal) * 100)))
              : 0;

            return (
              <div
                id="cba-emergency-center"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(320px, 1fr) minmax(420px, 1.45fr)',
                  gap: 14,
                  alignItems: 'start',
                }}
              >
                {/* 좌측 열: DPE 심사 패널 + 하드십 예외조항 모니터 */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div className="panel" style={{ marginBottom: 0 }}>
                    <div className="panel-header" style={{ flexWrap: 'wrap', gap: 6 }}>
                      <h2 className="panel-title">
                        <Activity size={16} color="#fdb927" />
                        Disabled Player Exception (DPE) 심사 패널
                      </h2>
                      <span className="badge badge-amber" style={{ fontSize: 10 }}>
                        신청 마감 {dpeScan.applicationDeadline} · 만료 {dpeScan.expirationDate}
                      </span>
                    </div>
                    <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {activeDpeState.dpe ? (
                        <div
                          className="settings-card"
                          style={{
                            padding: 12,
                            background: 'linear-gradient(135deg, rgba(253, 185, 39, 0.14), rgba(15, 23, 42, 0.9))',
                            borderColor: activeDpeState.usable ? 'rgba(253, 185, 39, 0.55)' : 'rgba(232, 23, 75, 0.5)',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                            <strong className="font-mono" style={{ fontSize: 16, color: '#fde68a' }}>
                              DPE 승인: {formatMillions(activeDpeState.dpe.amount)}
                            </strong>
                            <span className={`badge ${activeDpeState.usable ? 'badge-green' : 'badge-red'}`}>
                              {activeDpeState.usable ? '사용 가능' : '2nd Apron 제한'}
                            </span>
                          </div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                            대상 부상자: <strong>{activeDpeState.dpe.injuredPlayerName}</strong> (연봉 {formatMillions(activeDpeState.dpe.injuredPlayerSalary)}의 50% vs Non-Tax MLE 중 적은 금액)
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: '#fdb927', marginTop: 8, marginBottom: 4 }}>
                            <span>만료일: {activeDpeState.dpe.expiresDate} (3월 10일)</span>
                            <strong className="font-mono">D-{activeDpeState.daysLeft} 남음</strong>
                          </div>
                          <div className="rating-bar-bg" style={{ height: 7 }}>
                            <div
                              className="rating-bar-fill"
                              style={{ width: `${dpeRemainPct}%`, background: activeDpeState.usable ? '#fdb927' : '#e8174b' }}
                            />
                          </div>
                          {!activeDpeState.usable && activeDpeState.reason && (
                            <div style={{ fontSize: 11, color: '#fb7185', marginTop: 6 }}>
                              ⛔ {activeDpeState.reason}
                            </div>
                          )}
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 6 }}>
                            우측 스카우팅 보드에서 1년 만기 FA 영입 또는 1년 만기 웨이버 클레임에 단독 사용할 수 있습니다.
                          </div>
                        </div>
                      ) : team.disabledPlayerException?.used ? (
                        <div className="settings-card" style={{ padding: 11, background: '#0b1220', fontSize: 12, color: 'var(--text-secondary)' }}>
                          이번 시즌 DPE({formatMillions(team.disabledPlayerException.amount)})는{' '}
                          <strong>
                            {team.disabledPlayerException.usedOnPlayerName
                              ? `${team.disabledPlayerException.usedOnPlayerName} 영입으로 사용 완료`
                              : '만료/소진 완료'}
                          </strong>
                          되었습니다.
                        </div>
                      ) : dpeScan.candidates.length === 0 ? (
                        <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                          현재 표준 로스터에 부상자가 없습니다. 시즌 아웃(42G+ 결장) 부상자 발생 시 <strong>1월 15일 이전</strong> 독립 의료진 심사를 신청해{' '}
                          <strong className="font-mono">min(연봉 50%, Non-Tax MLE {formatMillions(cba.nonTaxMle)})</strong> 한도의 DPE를 발급받을 수 있습니다.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                          {dpeScan.candidates.slice(0, 4).map((cand) => (
                            <div
                              key={cand.player.id}
                              className="settings-card"
                              style={{
                                padding: '9px 11px',
                                background: '#0b1220',
                                borderColor: cand.eligible ? 'rgba(253, 185, 39, 0.48)' : 'var(--border-subtle)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 700 }}>
                                  {cand.player.name}{' '}
                                  <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                                    ({cand.player.pos} · {formatMillions(cand.player.salary)} · {cand.player.injury?.gamesOut ?? 0}G 결장)
                                  </span>
                                </div>
                                <div style={{ fontSize: 11, color: cand.eligible ? '#fde68a' : 'var(--text-muted)', marginTop: 2 }}>
                                  {cand.eligible
                                    ? `예상 DPE 승인액: ${formatMillions(cand.projectedAmount)} (3/10 만료)`
                                    : cand.reason}
                                </div>
                              </div>
                              <button
                                type="button"
                                className={`btn btn-sm ${cand.eligible ? 'btn-primary' : ''}`}
                                disabled={!cand.eligible}
                                onClick={() => applyForDisabledPlayerException(cand.player.id)}
                              >
                                {cand.eligible ? 'DPE 심사 신청' : '요건 미충족'}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 하드십 예외조항 (Hardship Exception) */}
                  <div className="panel" style={{ marginBottom: 0 }}>
                    <div className="panel-header" style={{ flexWrap: 'wrap', gap: 6 }}>
                      <h2 className="panel-title">
                        <ShieldAlert size={16} color={hardship.active ? '#e8174b' : '#38bdf8'} />
                        하드십 예외조항 (Hardship Exception)
                      </h2>
                      <span className={`badge ${hardship.active ? 'badge-red' : 'badge-muted'}`}>
                        {hardship.active
                          ? `활성화 (${hardship.maxStandardRoster}인 임시 슬롯)`
                          : `대기 (${hardship.injuredStandardCount}/4명 부상)`}
                      </span>
                    </div>
                    <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 'var(--radius-sm)',
                          background: hardship.active ? 'rgba(232, 23, 75, 0.12)' : '#0b1220',
                          border: `1px solid ${hardship.active ? 'rgba(232, 23, 75, 0.45)' : 'var(--border-subtle)'}`,
                          fontSize: 12,
                          lineHeight: 1.5,
                        }}
                      >
                        <div style={{ fontWeight: 700, color: hardship.active ? '#fb7185' : 'var(--text-primary)' }}>
                          {hardship.active ? '⚠️ 하드십 긴급 예외조항 발동 중' : '하드십 예외조항 비활성 상태'}
                        </div>
                        <div style={{ color: 'var(--text-secondary)', marginTop: 3 }}>{hardship.note}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 5 }}>
                          현재 표준 로스터: <strong className="font-mono">{hardship.standardCount}/{hardship.maxStandardRoster}</strong>
                          {hardship.injuredNames.length > 0 && ` · 3G+ 부상: ${hardship.injuredNames.join(', ')}`}
                        </div>
                      </div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        ※ 부상자 복귀로 3G+ 결장 인원이 4명 미만이 되면 임시 슬롯(15인 초과분) 하드십 계약자는 자동 종료되어 FA 풀로 복귀합니다.
                      </div>
                    </div>
                  </div>
                </div>

                {/* 우측 열: 10일 단기 계약(10-Day Contract) 스카우팅 보드 */}
                <div className="panel" style={{ marginBottom: 0 }}>
                  <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                    <h2 className="panel-title">
                      <Clock size={16} color="#38bdf8" />
                      10일 단기 계약 (10-Day Contract) 스카우팅 보드
                    </h2>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <span className={`badge ${currentDate >= tenDayOpenDate || hardship.active ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: 10.5 }}>
                        {hardship.active
                          ? '하드십 조기 개방 중'
                          : currentDate >= tenDayOpenDate
                            ? '10일 계약 오픈 중'
                            : `1/5 오픈 (D-${Math.max(0, getDaysUntilDate(currentDate, tenDayOpenDate))})`}
                      </span>
                      <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                        일할 {formatMoney(tenDaySalary)}
                      </span>
                    </div>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    {/* 현재 로스터 소속 10일 계약 선수 관리 */}
                    {tenDayRosterPlayers.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                        <div style={{ fontSize: 11.5, fontWeight: 700, color: '#38bdf8' }}>
                          현재 보유 중인 10일 단기 계약 선수 ({tenDayRosterPlayers.length}명)
                        </div>
                        {tenDayRosterPlayers.map((p) => {
                          const td = p.tenDayContract!;
                          const dLeft = Math.max(0, getDaysUntilDate(currentDate, td.expiresDate));
                          return (
                            <div
                              key={p.id}
                              className="settings-card"
                              style={{
                                padding: '8px 11px',
                                background: 'rgba(56, 189, 248, 0.08)',
                                borderColor: 'rgba(56, 189, 248, 0.35)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                              }}
                            >
                              <div style={{ fontSize: 12 }}>
                                <strong>{p.name}</strong> ({p.pos} · OVR {p.ovr}){' '}
                                <span className={`badge ${td.isHardship ? 'badge-red' : 'badge-sky'}`} style={{ fontSize: 10, marginLeft: 4 }}>
                                  {td.isHardship ? '하드십 ' : ''}{td.stintNumber}차 10일 · D-{dLeft}
                                </span>
                              </div>
                              <button
                                type="button"
                                className="btn btn-sm btn-primary"
                                onClick={() => convertTenDayToStandard(p.id)}
                              >
                                잔여 시즌 정규 전환
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* FA / G-리그 긴급 대체 스카우팅 테이블 */}
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>선수명</th>
                            <th>포지션</th>
                            <th>OVR</th>
                            <th>10일 계약 차수</th>
                            <th>일할 연봉</th>
                            <th style={{ textAlign: 'right' }}>계약 실행</th>
                          </tr>
                        </thead>
                        <tbody>
                          {topEmergencyFAs.map((fa) => {
                            const chk = canSignTenDayContract({
                              team,
                              faName: fa.name,
                              currentDate,
                              seasonStartYear,
                              cba,
                            });
                            const usedCnt = team.tenDayHistory?.[getTenDayPlayerKey(fa.name)] ?? 0;
                            const dpeEligibleForFa =
                              Boolean(activeDpeState.dpe && activeDpeState.usable) &&
                              (fa.askingSalary || cba.vetMinCapHit) <= (activeDpeState.dpe?.amount ?? 0) + 100_000 &&
                              team.players.filter((p) => !p.isTwoWay).length < 15;
                            return (
                              <tr key={fa.id}>
                                <td>
                                  <strong style={{ fontSize: 12.5 }}>{fa.name}</strong>
                                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                                    {fa.age}세 · 희망 {formatMillions(fa.askingSalary || cba.vetMinCapHit)}
                                  </div>
                                </td>
                                <td>
                                  <span className="badge badge-muted">{fa.pos}</span>
                                </td>
                                <td className="font-mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                                  {fa.ovr}
                                </td>
                                <td style={{ fontSize: 11.5 }}>
                                  {usedCnt >= 2 ? (
                                    <span className="badge badge-red" style={{ fontSize: 10 }}>
                                      2/2회 소진 (정규 필수)
                                    </span>
                                  ) : (
                                    <span className="badge badge-sky" style={{ fontSize: 10 }}>
                                      {usedCnt + 1}차 10일 가능
                                    </span>
                                  )}
                                </td>
                                <td className="font-mono" style={{ fontSize: 12 }}>
                                  {formatMoney(tenDaySalary)}
                                </td>
                                <td style={{ textAlign: 'right' }}>
                                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 5, flexWrap: 'wrap' }}>
                                    {dpeEligibleForFa && (
                                      <button
                                        type="button"
                                        className="btn btn-sm"
                                        style={{
                                          borderColor: 'rgba(253, 185, 39, 0.55)',
                                          background: 'rgba(253, 185, 39, 0.14)',
                                          color: '#fde68a',
                                          fontSize: 11,
                                        }}
                                        onClick={() => signFreeAgentWithDpe(fa.id)}
                                      >
                                        DPE 1년
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className={`btn btn-sm ${chk.eligible ? 'btn-sky' : ''}`}
                                      disabled={!chk.eligible}
                                      title={chk.reason ?? `${chk.isHardship ? '하드십 긴급 ' : ''}${chk.nextStint}차 10일 계약 체결 (~${chk.expiresDate})`}
                                      onClick={() => signTenDayFreeAgent(fa.id)}
                                      style={{ fontSize: 11 }}
                                    >
                                      {chk.isHardship && chk.eligible ? '하드십 10일' : '10일 체결'}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                      ※ NBA CBA 규정: 동일 선수와는 시즌 내 최대 2회까지 10일 계약 가능하며, 3차 계약 시 반드시 잔여 시즌 정규 계약으로 전환해야 합니다.
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
        </>
      )}
    </div>
  );
}
