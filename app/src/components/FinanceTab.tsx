import { useMemo, useState } from 'react';
import {
  Award,
  Building2,
  CalendarRange,
  CheckCircle2,
  DollarSign,
  ShieldAlert,
  ShoppingBag,
  Sparkles,
  Ticket,
  TrendingUp,
  Tv,
  Users,
} from 'lucide-react';
import {
  type FacilityKey,
  computeBusinessProjection,
  createInitialBusinessState,
  getFacilityUpgradeCost,
} from '../engine/businessEngine';
import {
  countSecondApronSeasonsLast5,
  getTeamCbaHistory,
} from '../engine/cbaRulesEngine';
import { computeTeamCapSheet, createEmptyExceptionUsage } from '../engine/freeAgencyEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillions, formatMillionsShort, formatMoney, getCapTier } from '../utils/format';
import { MultiYearCapPanel } from './MultiYearCapPanel';

export function FinanceTab() {
  const {
    teams,
    userTeamId,
    cba,
    seasonStartYear,
    freeAgents,
    freeAgency,
    business,
    updateTicketPrices,
    optimizeTicketPrices,
    upgradeBusinessFacility,
    selectBusinessDeal,
  } = useGameStore();

  const [subTab, setSubTab] = useState<'multiyear' | 'business' | 'cba'>('multiyear');
  const [dealTab, setDealTab] = useState<'tv' | 'sponsor'>('tv');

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
              className={`btn btn-sm ${subTab === 'multiyear' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('multiyear')}
            >
              <CalendarRange size={13} /> 다년도 캡 · 연장 & 옵션
            </button>
            <button
              id="tab-finance-business"
              className={`btn btn-sm ${subTab === 'business' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('business')}
            >
              <Building2 size={13} /> 비즈니스 · 아레나 수익
            </button>
            <button
              id="tab-finance-cba"
              className={`btn btn-sm ${subTab === 'cba' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('cba')}
            >
              <ShieldAlert size={13} /> CBA 캡 · 예외조항
            </button>
          </div>
        </div>
      </div>

      {/* ================= SUB-TAB 0: MULTI-YEAR CAP, EXTENSIONS & TO/PO ================= */}
      {subTab === 'multiyear' && <MultiYearCapPanel />}

      {/* ================= SUB-TAB 1: BUSINESS & ARENA REVENUE CENTER ================= */}
      {subTab === 'business' && (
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
      {subTab === 'cba' && (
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
              <div className="kpi-sub">{team.deadCapNote}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">트레이드 현금 한도 (26-27)</div>
              <div className="kpi-value font-mono">{formatMillions(cba.tradeCashLimit)}</div>
              <div className="kpi-sub">
                {overSecondApron ? '2nd Apron 초과로 현금 송출 불가' : '시즌 내 송출 가능'}
              </div>
            </div>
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
        </>
      )}
    </div>
  );
}
