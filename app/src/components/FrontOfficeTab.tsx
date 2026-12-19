import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Briefcase,
  CheckCircle2,
  Flame,
  Handshake,
  HeartPulse,
  Landmark,
  MessageSquare,
  ScrollText,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  UserCheck,
  Users,
} from 'lucide-react';
import { AgentNetworkPanel } from './AgentNetworkPanel';
import { BoardOfGovernorsPanel } from './BoardOfGovernorsPanel';
import { DialogueTranscriptArchivePanel } from './DialogueTranscriptArchivePanel';
import { computeFacilityBonuses } from '../engine/businessEngine';
import {
  computeTeamStaffSynergy,
  createInitialFrontOfficeState,
  ensureTeamStaff,
  getOwnerArchetypeMeta,
  getOwnerBudgetPolicy,
  getStaffRoleLabel,
} from '../engine/frontOfficeEngine';
import { evaluateSeasonEndCareer } from '../engine/gmCareerEngine';
import { useGameStore } from '../store/gameStore';
import type { StaffMember, StaffRole } from '../types/game';
import { formatMillions } from '../utils/format';

type FrontOfficeSubTab = 'owner' | 'bog' | 'career' | 'market' | 'agents' | 'archive' | 'logs';
type MarketRoleFilter = 'all' | StaffRole;

function getRatingTierBadge(rating: number): { label: string; cls: string } {
  if (rating >= 92) return { label: `S (${rating})`, cls: 'badge-amber' };
  if (rating >= 86) return { label: `A (${rating})`, cls: 'badge-green' };
  if (rating >= 80) return { label: `B+ (${rating})`, cls: 'badge-sky' };
  return { label: `B (${rating})`, cls: 'badge-muted' };
}

function getTrustStatus(trust: number): { label: string; color: string; badgeCls: string } {
  if (trust >= 80) return { label: '전폭적 신임', color: '#4ade80', badgeCls: 'badge-green' };
  if (trust >= 60) return { label: '안정적 신뢰', color: '#38bdf8', badgeCls: 'badge-sky' };
  if (trust >= 40) return { label: '주의 요망', color: '#fdb927', badgeCls: 'badge-amber' };
  return { label: '경질 위기', color: '#e8174b', badgeCls: 'badge-red' };
}

export function FrontOfficeTab() {
  const {
    season,
    seasonStartYear,
    currentDate,
    cba,
    teams,
    userTeamId,
    frontOffice,
    business,
    playoffs,
    gmCareer,
    logs,
    leagueSettings,
    dialogueTranscripts,
    boardOfGovernors,
    frontOfficeInitialSubTab,
    clearFrontOfficeInitialSubTab,
    hireHeadCoach,
    hireStaffMember,
    openNegotiationDialogue,
    openPlayerProfile,
    openCareerReviewModal,
  } = useGameStore();

  const [subTab, setSubTab] = useState<FrontOfficeSubTab>(() =>
    frontOfficeInitialSubTab === 'bog' || frontOfficeInitialSubTab === 'bog_events'
      ? 'bog'
      : 'owner'
  );
  const [bogInitialMode] = useState<'proposals' | 'office_events'>(() =>
    frontOfficeInitialSubTab === 'bog_events' ? 'office_events' : 'proposals'
  );
  const [marketFilter, setMarketFilter] = useState<MarketRoleFilter>('all');

  useEffect(() => {
    if (frontOfficeInitialSubTab) {
      clearFrontOfficeInitialSubTab();
    }
  }, [frontOfficeInitialSubTab, clearFrontOfficeInitialSubTab]);

  const rawTeam = teams.find((t) => t.id === userTeamId);
  const team = useMemo(() => (rawTeam ? ensureTeamStaff(rawTeam) : null), [rawTeam]);

  const activeFo = useMemo(() => {
    if (!team) return null;
    return frontOffice ?? createInitialFrontOfficeState(team, teams, cba, currentDate);
  }, [frontOffice, team, teams, cba, currentDate]);

  const liveCareerPreview = useMemo(() => {
    if (!team || !activeFo) return null;
    return evaluateSeasonEndCareer({
      season,
      team,
      allTeams: teams,
      frontOffice: activeFo,
      business,
      playoffs,
      cba,
      career: gmCareer,
    });
  }, [season, team, teams, activeFo, business, playoffs, cba, gmCareer]);

  const facilityBonuses = useMemo(() => computeFacilityBonuses(business), [business]);

  if (!team || !activeFo) return null;

  const archMeta = getOwnerArchetypeMeta(activeFo.ownerArchetype);
  const trustInfo = getTrustStatus(activeFo.gmTrust);
  const synergy = computeTeamStaffSynergy(team);
  const budgetPct = Math.min(100, Math.round((synergy.totalStaffPayroll / Math.max(1, activeFo.staffBudget)) * 100));
  const remainingBudget = activeFo.staffBudget - synergy.totalStaffPayroll;

  const achievedGoals = activeFo.goals.filter((g) => g.status === 'achieved').length;
  const avgProgress = Math.round(
    activeFo.goals.reduce((s, g) => s + g.progressPct, 0) / Math.max(1, activeFo.goals.length)
  );

  const leagueInjuries = teams.flatMap((t) =>
    t.players
      .filter((p) => p.injury)
      .map((p) => ({ teamAbbr: t.abbr, teamColor: t.colors.primary, player: p }))
  );

  const currentStaffSlots: { role: StaffRole; member: StaffMember }[] = [
    {
      role: 'head_coach',
      member: {
        id: 'current-hc',
        name: team.coach.name,
        role: 'head_coach',
        archetype: team.coach.archetype,
        rating: team.coach.rating ?? 82,
        salary: team.coach.salary ?? 7_000_000,
        yearsLeft: team.coach.yearsLeft ?? 3,
        specialty: team.coach.note,
        offBonus: Number(Math.max(0, ((team.coach.rating ?? 82) - 78) * 0.09).toFixed(2)),
        defBonus: Number(Math.max(0, ((team.coach.rating ?? 82) - 78) * 0.09).toFixed(2)),
        devBonus: team.coach.archetype === 'Player Whisperer' ? 0.5 : 0.1,
        medBonus: 0,
      },
    },
    ...(
      ['offense_coord', 'defense_coord', 'medical_director', 'player_dev'] as const
    ).map((r) => ({ role: r, member: team.staff![r]! })),
  ];

  const allMarketCandidates: StaffMember[] = [
    ...activeFo.coachMarket,
    ...activeFo.staffMarket,
  ].filter((c) => marketFilter === 'all' || c.role === marketFilter);

  const renderSynergyBadges = (m: StaffMember) => (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {m.offBonus > 0 && <span className="badge badge-sky" style={{ fontSize: 10 }}>공격 +{m.offBonus}</span>}
      {m.defBonus > 0 && <span className="badge badge-green" style={{ fontSize: 10 }}>수비 +{m.defBonus}</span>}
      {m.medBonus > 0 && <span className="badge badge-amber" style={{ fontSize: 10 }}>피로·부상 -{m.medBonus}%</span>}
      {m.devBonus > 0 && <span className="badge badge-muted" style={{ fontSize: 10 }}>유망주 성장 +{m.devBonus}</span>}
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top 4-KPI Front Office Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">구단주 신뢰도 (GM TRUST)</span>
            <span className={`badge ${trustInfo.badgeCls}`}>{trustInfo.label}</span>
          </div>
          <div className="kpi-value font-mono" style={{ color: trustInfo.color }}>
            {activeFo.gmTrust} <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>/ 100</span>
          </div>
          <div className="rating-bar-bg" style={{ marginTop: 6, marginBottom: 6 }}>
            <div className="rating-bar-fill" style={{ width: `${activeFo.gmTrust}%`, background: trustInfo.color }} />
          </div>
          <div className="kpi-sub">
            GM {team.gm.name} · 계약 잔여 {activeFo.gmContractYears}년 (재임 {activeFo.gmCareerSeasons}시즌차)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">구단주 성향 & 핵심 기조</div>
          <div style={{ marginTop: 4, marginBottom: 6 }}>
            <span className={`badge ${archMeta.badgeClass}`}>{activeFo.ownerTitle}</span>
          </div>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-primary)' }}>{activeFo.ownerName}</div>
          <div className="kpi-sub" style={{ marginTop: 4 }}>
            {team.gm.direction} · {team.gm.financeStyle}
          </div>
        </div>

        <div
          className="kpi-card"
          style={{ cursor: 'pointer', borderColor: subTab === 'owner' ? '#38bdf8' : undefined }}
          onClick={() => setSubTab('owner')}
        >
          <div className="kpi-label">{season} 시즌 구단주 미션</div>
          <div className="kpi-value font-mono" style={{ color: achievedGoals >= 3 ? '#4ade80' : '#fdb927' }}>
            {achievedGoals} / {activeFo.goals.length}
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginLeft: 6 }}>달성</span>
          </div>
          <div className="kpi-sub">
            평균 진행률 {avgProgress}% · 감독 핫시트 {team.coach.hotSeat}/100 ({team.coach.name})
          </div>
        </div>

        <div
          className="kpi-card"
          style={{ cursor: 'pointer', borderColor: subTab === 'market' ? '#fdb927' : undefined }}
          onClick={() => setSubTab('market')}
        >
          <div className="kpi-label">스태프 예산 & 통합 시너지</div>
          <div className="kpi-value font-mono" style={{ fontSize: 18 }}>
            {formatMillions(synergy.totalStaffPayroll)}{' '}
            <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>/ {formatMillions(activeFo.staffBudget)}</span>
          </div>
          <div className="kpi-sub" style={{ color: '#38bdf8' }}>
            공격 +{synergy.offBonus} · 수비 +{synergy.defBonus} · 메디컬 -{synergy.medBonus}% · 육성 +{synergy.devBonus}
          </div>
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              id="tab-fo-owner"
              className={`btn btn-sm ${subTab === 'owner' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('owner')}
            >
              <Target size={13} />
              구단주 목표 & GM 핫시트
            </button>
            <button
              id="tab-fo-bog"
              className={`btn btn-sm ${subTab === 'bog' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('bog')}
            >
              <Landmark size={13} />
              구단주 이사회 · 사무국 투표
              {((boardOfGovernors?.proposals.filter((p) => p.status === 'open').length ?? 3) +
                (boardOfGovernors?.officeEvents?.filter((e) => e.status === 'open').length ?? 1)) > 0 && (
                <span className="badge badge-amber" style={{ marginLeft: 4 }}>
                  {(boardOfGovernors?.proposals.filter((p) => p.status === 'open').length ?? 3) +
                    (boardOfGovernors?.officeEvents?.filter((e) => e.status === 'open').length ?? 1)}
                </span>
              )}
            </button>
            <button
              id="tab-fo-career"
              className={`btn btn-sm ${subTab === 'career' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('career')}
            >
              <Briefcase size={13} />
              GM 커리어 · 결산 & 이적 오퍼
            </button>
            <button
              id="tab-fo-market"
              className={`btn btn-sm ${subTab === 'market' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('market')}
            >
              <Users size={13} />
              감독 · 코칭스태프 고용 시장 ({activeFo.coachMarket.length + activeFo.staffMarket.length})
            </button>
            <button
              id="tab-fo-agents"
              className={`btn btn-sm ${subTab === 'agents' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('agents')}
            >
              <Handshake size={13} />
              에이전트 네트워크
            </button>
            <button
              id="tab-fo-archive"
              className={`btn btn-sm ${subTab === 'archive' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('archive')}
            >
              <MessageSquare size={13} />
              대화록 아카이브 ({dialogueTranscripts.length})
            </button>
            <button
              id="tab-fo-logs"
              className={`btn btn-sm ${subTab === 'logs' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('logs')}
            >
              <ScrollText size={13} />
              프런트 로그 & 리그 부상 ({leagueInjuries.length})
            </button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              id="btn-open-career-review-top"
              className="btn btn-sm btn-sky"
              onClick={openCareerReviewModal}
            >
              <Award size={13} /> 시즌 결산 평가 & 이적 오퍼 열기
            </button>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              잔여 스태프 예산:{' '}
              <strong className="font-mono" style={{ color: remainingBudget >= 0 ? '#4ade80' : '#fb7185' }}>
                {formatMillions(remainingBudget)}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* ================= SUB-TAB 1A: PHASE 39-A/B BOARD OF GOVERNORS & LEAGUE OFFICE VOTING ================= */}
      {subTab === 'bog' && <BoardOfGovernorsPanel initialMode={bogInitialMode} />}

      {/* ================= SUB-TAB 1B: GM CAREER, OWNER EVALUATION & RIVAL OFFERS ================= */}
      {subTab === 'career' && liveCareerPreview && (
        <div id="fo-career-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* GM Career KPI Row */}
          <div className="kpi-grid">
            <div className="kpi-card">
              <div className="kpi-label">GM 통산 성적 ({gmCareer.seasonsCompleted}시즌 결산)</div>
              <div className="kpi-value font-mono">
                {gmCareer.totalWins + team.wins}승 {gmCareer.totalLosses + team.losses}패
              </div>
              <div className="kpi-sub">
                우승 {gmCareer.championships}회 · 플레이오프 {gmCareer.playoffAppearances}회
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">GM 리그 명성 & 연봉</div>
              <div className="kpi-value font-mono" style={{ color: '#fdb927' }}>
                {gmCareer.gmReputation} / 100
              </div>
              <div className="kpi-sub">
                현재 연봉 <strong className="font-mono">{formatMillions(gmCareer.gmSalary)}</strong> · 잔여 {activeFo.gmContractYears}년
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">{season} 실시간 구단주 예상 등급</div>
              <div className="kpi-value font-display" style={{ color: '#4ade80' }}>
                {liveCareerPreview.overallGrade} 등급
              </div>
              <div className="kpi-sub">
                비즈니스 수익성 <strong>{liveCareerPreview.businessGrade}</strong> · 미션 {liveCareerPreview.goalsAchieved}/{liveCareerPreview.goalsTotal}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">구단 시설 시너지 요약</div>
              <div className="kpi-value font-mono" style={{ fontSize: 18, color: '#38bdf8' }}>
                훈련 {facilityBonuses.trainingSpeedPctLabel} · FA {facilityBonuses.faAppealBonus >= 0 ? `+${facilityBonuses.faAppealBonus}` : facilityBonuses.faAppealBonus}
              </div>
              <div className="kpi-sub">
                트레이닝 Lv.{facilityBonuses.trainingLevel} · 아레나 Lv.{facilityBonuses.arenaLevel} · 부상방어 {facilityBonuses.medicalProtectionBonus >= 0 ? `+${facilityBonuses.medicalProtectionBonus}%` : `${facilityBonuses.medicalProtectionBonus}%`}
              </div>
            </div>
          </div>

          {/* Season-End Owner Evaluation Banner */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Award size={16} color="#fdb927" />
                {season} 구단주 종합 결산 · 재계약 & 타 구단 GM 이적 오퍼 센터
              </h2>
              <button
                id="btn-open-career-review"
                className="btn btn-primary"
                onClick={openCareerReviewModal}
              >
                <Sparkles size={14} /> 구단주 결산 면담 & {liveCareerPreview.jobOffers.length}개 구단 이적 오퍼 결정하기
              </button>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                className="settings-card"
                style={{
                  borderLeft: '3px solid #fdb927',
                  fontSize: 12.5,
                  lineHeight: 1.55,
                  color: 'var(--text-secondary)',
                }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>예상 판정: {liveCareerPreview.verdictTitle}</strong>
                <div style={{ marginTop: 4 }}>&ldquo;{liveCareerPreview.ownerQuote}&rdquo;</div>
              </div>

              {/* Preview of Rival Team GM Offers */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: 10,
                }}
              >
                {liveCareerPreview.jobOffers.map((offer) => (
                  <div
                    key={offer.id}
                    className="settings-card"
                    style={{
                      borderColor: `${offer.colors.primary}66`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span
                          className="team-monogram"
                          style={{ width: 26, height: 26, fontSize: 10, background: offer.colors.primary }}
                        >
                          {offer.teamAbbr}
                        </span>
                        <strong style={{ fontSize: 13 }}>{offer.teamName}</strong>
                      </div>
                      <span className="badge badge-amber" style={{ fontSize: 10 }}>{offer.tierLabel}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#38bdf8' }} className="font-mono">
                      연 {formatMillions(offer.annualSalary)} × {offer.contractYears}년 · OVR {offer.teamOvr} · 1R 픽 {offer.firstRoundPicksCount}장
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      {offer.pitch}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Career History Table */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <ScrollText size={16} color="#38bdf8" />
                GM 커리어 역대 시즌 결산 기록 ({gmCareer.history.length}시즌)
              </h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>시즌</th>
                    <th>지휘 구단</th>
                    <th>정규 성적</th>
                    <th>플레이오프</th>
                    <th>종합 등급</th>
                    <th>재정 등급</th>
                    <th>결산 결과</th>
                  </tr>
                </thead>
                <tbody>
                  {gmCareer.history.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 20, color: 'var(--text-muted)' }}>
                        아직 완료된 시즌 결산 기록이 없습니다. 상단 [구단주 결산 면담] 버튼으로 결산 및 이적 오퍼를 진행할 수 있습니다.
                      </td>
                    </tr>
                  ) : (
                    gmCareer.history.map((h, i) => (
                      <tr key={`${h.season}-${h.teamId}-${i}`}>
                        <td className="font-mono">{h.season}</td>
                        <td><strong>{h.teamName} ({h.teamAbbr})</strong></td>
                        <td className="font-mono">{h.wins}승 {h.losses}패</td>
                        <td>{h.playoffResultLabel}</td>
                        <td><span className="badge badge-amber font-mono">{h.overallGrade}</span></td>
                        <td><span className="badge badge-green font-mono">{h.businessGrade}</span></td>
                        <td>
                          <span className={`badge ${h.fired ? 'badge-red' : h.championship ? 'badge-amber' : 'badge-sky'}`}>
                            {h.fired ? '경질' : h.championship ? '🏆 우승' : `신뢰도 ${h.gmTrustEnd}`}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 1: OWNER GOALS & HOT SEAT ================= */}
      {subTab === 'owner' && (
        <div className="fo-two-col">
          {/* Left: Owner Season Mandates */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Target size={16} color="#fdb927" />
                {season} 구단주 시즌 미션 ({achievedGoals}/{activeFo.goals.length} 달성)
              </h2>
              <span className={`badge ${archMeta.badgeClass}`}>{activeFo.ownerTitle}</span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  background: 'var(--bg-elevated)',
                  borderLeft: '3px solid #fdb927',
                  fontSize: 12.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.5,
                }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>{activeFo.ownerName} 구단주 방침:</strong>{' '}
                {activeFo.ownerPhilosophy}
              </div>

              {/* Phase 30: Owner Luxury Tax & Payroll Approval Policy Card */}
              {(() => {
                const policy = getOwnerBudgetPolicy(team, activeFo, cba, seasonStartYear);
                const ceilingPct = Math.min(100, Math.round((team.payroll / Math.max(1, policy.effectiveApprovedCeiling)) * 100));
                const overCeiling = team.payroll > policy.effectiveApprovedCeiling;
                const activeSeasonApproval =
                  activeFo.budgetApproval && activeFo.budgetApproval.seasonStartYear === seasonStartYear
                    ? activeFo.budgetApproval
                    : null;
                const secondApronAllowed =
                  policy.allowsSecondApronByDefault || Boolean(activeSeasonApproval?.secondApronApproved);
                return (
                  <div
                    id="fo-owner-budget-policy-card"
                    style={{
                      padding: '12px 14px',
                      borderRadius: 10,
                      background: 'rgba(15, 23, 42, 0.78)',
                      border: `1px solid ${overCeiling ? 'rgba(232, 23, 75, 0.45)' : 'rgba(56, 189, 248, 0.32)'}`,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
                      <strong style={{ fontSize: 13, color: '#f8fafc', display: 'flex', alignItems: 'center', gap: 6 }}>
                        💼 구단주 사치세 예산 승인 정책 (FA · 트레이드 · S&amp;T 공통)
                      </strong>
                      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                        <span className="badge badge-amber font-mono" style={{ fontSize: 10.5 }}>
                          지출 의지 {policy.spendingWillingness}/100
                        </span>
                        <span
                          className={`badge ${secondApronAllowed ? 'badge-green' : 'badge-red'}`}
                          style={{ fontSize: 10.5 }}
                        >
                          {secondApronAllowed ? '2nd Apron 승인됨' : '2nd Apron 승인 필요'}
                        </span>
                        {policy.isRepeaterTaxpayer && (
                          <span className="badge badge-red" style={{ fontSize: 10.5 }}>
                            리피터 사치세 ({policy.taxpayerSeasonsLast4}/4시즌)
                          </span>
                        )}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                      <span>
                        현재 총 연봉 <strong className="font-mono" style={{ color: '#f8fafc' }}>{formatMillions(team.payroll)}</strong>
                      </span>
                      <span>
                        구단주 승인 상한선{' '}
                        <strong className="font-mono" style={{ color: overCeiling ? '#fb7185' : '#4ade80' }}>
                          {formatMillions(policy.effectiveApprovedCeiling)}
                        </strong>
                      </span>
                    </div>

                    <div className="rating-bar-bg" style={{ height: 8 }}>
                      <div
                        className="rating-bar-fill"
                        style={{
                          width: `${ceilingPct}%`,
                          background: overCeiling ? '#e8174b' : ceilingPct >= 92 ? '#fdb927' : '#38bdf8',
                        }}
                      />
                    </div>

                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.45 }}>
                      {policy.ownerTitle} — 연봉이 증가하는 FA 계약·S&amp;T·트레이드가 승인 상한선 또는 2nd Apron·리피터 사치세 구간에 진입하면 구단주 예산 승인이 필요합니다.
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: 11, color: '#94a3b8' }}>
                        구단주와 직접 면담해 시즌 사치세 · 2nd Apron 특별 예산 증액을 사전 설득할 수 있습니다.
                      </span>
                      <button
                        id="btn-fo-owner-budget-meeting"
                        type="button"
                        className="btn btn-sm"
                        style={{
                          borderColor: 'rgba(253, 185, 39, 0.7)',
                          background: 'rgba(253, 185, 39, 0.16)',
                          color: '#fde68a',
                          fontWeight: 700,
                        }}
                        onClick={() =>
                          openNegotiationDialogue({
                            domain: 'owner_budget',
                            projectedPayroll: Math.max(
                              team.payroll + 12_000_000,
                              policy.effectiveApprovedCeiling + 6_000_000,
                              cba.secondApron + 3_000_000
                            ),
                            context: 'trade',
                            dealLabel: '시즌 중 전력 보강 · 사치세 예산 증액',
                          })
                        }
                      >
                        💬 구단주 사치세 예산 면담 요청
                      </button>
                    </div>

                    {activeSeasonApproval && (
                      <div
                        style={{
                          padding: '6px 10px',
                          borderRadius: 6,
                          background: 'rgba(34, 197, 94, 0.12)',
                          border: '1px solid rgba(34, 197, 94, 0.35)',
                          fontSize: 11.5,
                          color: '#86efac',
                        }}
                      >
                        ✅ 시즌 예산 예외 승인 활성 ({activeSeasonApproval.approvedDate}) · 상향 한도{' '}
                        <strong className="font-mono">{formatMillions(activeSeasonApproval.approvedCeiling)}</strong>
                        {activeSeasonApproval.note ? ` · ${activeSeasonApproval.note}` : ''}
                      </div>
                    )}
                  </div>
                );
              })()}

              {activeFo.goals.map((goal) => {
                const statusBadge =
                  goal.status === 'achieved'
                    ? { txt: '달성 완료', cls: 'badge-green', bar: '#4ade80' }
                    : goal.status === 'at_risk'
                      ? { txt: '위험 (주의)', cls: 'badge-amber', bar: '#fdb927' }
                      : goal.status === 'failed'
                        ? { txt: '미달성', cls: 'badge-red', bar: '#e8174b' }
                        : { txt: '진행 중', cls: 'badge-sky', bar: '#38bdf8' };

                return (
                  <div key={goal.id} className={`fo-goal-card status-${goal.status}`}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {goal.status === 'achieved' ? (
                          <CheckCircle2 size={15} color="#4ade80" />
                        ) : (
                          <Award size={15} color={statusBadge.bar} />
                        )}
                        <strong style={{ fontSize: 13.5 }}>{goal.title}</strong>
                      </div>
                      <span className={`badge ${statusBadge.cls}`}>{statusBadge.txt}</span>
                    </div>

                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 8 }}>
                      {goal.description}
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 4 }}>
                      <span>
                        목표: <strong>{goal.targetLabel}</strong> · 현재: <strong style={{ color: statusBadge.bar }}>{goal.currentLabel}</strong>
                      </span>
                      <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                        보상 +{goal.trustReward} / 실패 -{goal.trustPenalty}
                      </span>
                    </div>

                    <div className="rating-bar-bg">
                      <div className="rating-bar-fill" style={{ width: `${goal.progressPct}%`, background: statusBadge.bar }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Head Coach Hot Seat + Staff Synergy Summary */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">
                  <Flame size={16} color="#f97316" />
                  현임 감독 & 핫시트 평가
                </h2>
                <button
                  id="btn-open-coach-market"
                  className="btn btn-sm btn-primary"
                  onClick={() => {
                    setMarketFilter('head_coach');
                    setSubTab('market');
                  }}
                >
                  감독 교체 / FA 시장
                </button>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div className="font-display" style={{ fontSize: 20, fontWeight: 700 }}>{team.coach.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{team.coach.note}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className={`badge ${getRatingTierBadge(team.coach.rating ?? 82).cls}`}>
                      {getRatingTierBadge(team.coach.rating ?? 82).label}
                    </span>
                    <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                      연 {formatMillions(team.coach.salary ?? 7_000_000)} · 잔여 {team.coach.yearsLeft ?? 3}년
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ color: 'var(--text-muted)' }}>코칭 유형 (경기 엔진 보너스)</span>
                  <span className="badge badge-amber">{team.coach.archetype}</span>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                    <span style={{ color: 'var(--text-muted)' }}>감독 핫시트 게이지 (경질 압박도)</span>
                    <span className="font-mono" style={{ color: team.coach.hotSeat >= 55 ? '#fb7185' : '#4ade80', fontWeight: 700 }}>
                      {team.coach.hotSeat} / 100
                    </span>
                  </div>
                  <div className="rating-bar-bg">
                    <div
                      className="rating-bar-fill"
                      style={{
                        width: `${team.coach.hotSeat}%`,
                        background: team.coach.hotSeat >= 60 ? '#e8174b' : team.coach.hotSeat >= 35 ? '#fdb927' : '#22c55e',
                      }}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Staff Synergy Breakdown Card */}
            <div className="panel">
              <div className="panel-header" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <h2 className="panel-title" style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <Sparkles size={16} color="#38bdf8" style={{ flexShrink: 0 }} />
                  코칭 · 메디컬 · 육성 시너지 (실시간 반영)
                </h2>
                <button
                  className="btn btn-sm"
                  style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                  onClick={() => {
                    setMarketFilter('all');
                    setSubTab('market');
                  }}
                >
                  스태프 보강
                </button>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  <div className="fo-synergy-pill">
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <TrendingUp size={12} color="#38bdf8" /> 공격 전술 보너스
                    </span>
                    <strong className="font-mono" style={{ fontSize: 17, color: '#38bdf8' }}>+{synergy.offBonus}</strong>
                  </div>
                  <div className="fo-synergy-pill">
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Shield size={12} color="#4ade80" /> 수비 조직력 보너스
                    </span>
                    <strong className="font-mono" style={{ fontSize: 17, color: '#4ade80' }}>+{synergy.defBonus}</strong>
                  </div>
                  <div className="fo-synergy-pill">
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <HeartPulse size={12} color="#fdb927" /> 피로·부상 위험 경감
                    </span>
                    <strong className="font-mono" style={{ fontSize: 17, color: '#fdb927' }}>-{synergy.medBonus}%</strong>
                  </div>
                  <div className="fo-synergy-pill">
                    <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Briefcase size={12} color="#c084fc" /> U-25 유망주 성장
                    </span>
                    <strong className="font-mono" style={{ fontSize: 17, color: '#c084fc' }}>+{synergy.devBonus}</strong>
                  </div>
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  • <strong>공격/수비 코치</strong>는 경기 시뮬레이션 팀 공격·수비 레이팅에, <strong>메디컬 디렉터</strong>는 경기 후 피로 누적과 부상 확률 경감에, <strong>육성 코치</strong>는 오프시즌 유망주 OVR 성장에 실시간 반영됩니다.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: COACH & STAFF HIRING MARKET ================= */}
      {subTab === 'market' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Current 5-Slot Coaching & Medical Staff Board */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <UserCheck size={16} color="#4ade80" />
                {team.abbr} 현재 5인 코칭 · 메디컬 · 육성 스태프 구성
              </h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  예산 사용 {formatMillions(synergy.totalStaffPayroll)} / {formatMillions(activeFo.staffBudget)} ({budgetPct}%)
                </span>
                <div className="rating-bar-bg" style={{ width: 96 }}>
                  <div
                    className="rating-bar-fill"
                    style={{
                      width: `${budgetPct}%`,
                      background: budgetPct >= 95 ? '#e8174b' : budgetPct >= 80 ? '#fdb927' : '#4ade80',
                    }}
                  />
                </div>
              </div>
            </div>
            <div className="panel-body">
              <div className="fo-staff-slots-grid">
                {currentStaffSlots.map(({ role, member }) => {
                  const tier = getRatingTierBadge(member.rating);
                  return (
                    <div key={role} className={`fo-staff-slot-card ${role === 'head_coach' ? 'is-hc' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span style={{ fontSize: 10.5, fontWeight: 700, color: role === 'head_coach' ? '#fdb927' : 'var(--accent-sky)' }}>
                          {getStaffRoleLabel(role)}
                        </span>
                        <span className={`badge ${tier.cls}`} style={{ fontSize: 10 }}>{tier.label}</span>
                      </div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 2 }}>{member.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 6 }}>
                        {member.archetype} · 연 {formatMillions(member.salary)}
                      </div>
                      {renderSynergyBadges(member)}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* FA Coach & Staff Hiring Market */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Users size={16} color="#fdb927" />
                FA 감독 · 어시스턴트 코치 · 메디컬 디렉터 영입 시장 ({allMarketCandidates.length}명)
              </h2>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {(
                  [
                    ['all', '전체'],
                    ['head_coach', '감독 (FA)'],
                    ['offense_coord', '공격 코치'],
                    ['defense_coord', '수비 코치'],
                    ['medical_director', '메디컬 디렉터'],
                    ['player_dev', '육성 코치'],
                  ] as const
                ).map(([roleKey, lbl]) => (
                  <button
                    key={roleKey}
                    id={`btn-market-filter-${roleKey}`}
                    className={`btn btn-sm ${marketFilter === roleKey ? 'btn-primary' : ''}`}
                    onClick={() => setMarketFilter(roleKey)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="panel-body">
              <div className="fo-market-grid">
                {allMarketCandidates.map((cand) => {
                  const isHc = cand.role === 'head_coach';
                  const currentSalaryOfSlot =
                    cand.role === 'head_coach'
                      ? team.coach.salary ?? 7_000_000
                      : team.staff?.[cand.role]?.salary ?? 0;
                  const netDelta = cand.salary - currentSalaryOfSlot;
                  const projectedTotal = synergy.totalStaffPayroll + netDelta;
                  const affordable = projectedTotal <= activeFo.staffBudget;
                  const tier = getRatingTierBadge(cand.rating);

                  return (
                    <div key={cand.id} className={`fo-market-card ${isHc ? 'is-hc' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span className={`badge ${isHc ? 'badge-amber' : 'badge-sky'}`} style={{ fontSize: 10.5 }}>
                          {getStaffRoleLabel(cand.role)}
                        </span>
                        <span className={`badge ${tier.cls}`}>{tier.label}</span>
                      </div>

                      <div className="font-display" style={{ fontSize: 17, fontWeight: 700, marginBottom: 2 }}>
                        {cand.name}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--accent-sky)', marginBottom: 4 }}>
                        {cand.archetype}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 8, minHeight: 32 }}>
                        {cand.specialty}
                      </div>

                      {renderSynergyBadges(cand)}

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          marginTop: 10,
                          paddingTop: 8,
                          borderTop: '1px solid var(--border-subtle)',
                          gap: 8,
                        }}
                      >
                        <div>
                          <div className="font-mono" style={{ fontSize: 12.5, fontWeight: 700 }}>
                            연 {formatMillions(cand.salary)} · {cand.yearsLeft}년
                          </div>
                          <div style={{ fontSize: 10.5, color: netDelta > 0 ? '#fdb927' : '#4ade80' }}>
                            예산 변동 {netDelta >= 0 ? `+${formatMillions(netDelta)}` : formatMillions(netDelta)}
                          </div>
                        </div>

                        <button
                          id={`btn-hire-${cand.id}`}
                          className={`btn btn-sm ${affordable ? (isHc ? 'btn-primary' : 'btn-sky') : ''}`}
                          disabled={!affordable}
                          onClick={() => {
                            if (leagueSettings.quickAutoNegotiation) {
                              if (isHc) void hireHeadCoach(cand.id);
                              else void hireStaffMember(cand.id);
                            } else {
                              openNegotiationDialogue({
                                domain: 'staff_interview',
                                candidate: cand,
                              });
                            }
                          }}
                        >
                          {!affordable
                            ? '예산 초과'
                            : leagueSettings.quickAutoNegotiation
                              ? isHc
                                ? '감독 선임'
                                : '스태프 고용'
                              : isHc
                                ? '💬 감독 면접실'
                                : '💬 스태프 면접실'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3.2: AGENT POWER HUB ================= */}
      {subTab === 'agents' && <AgentNetworkPanel />}

      {/* ================= SUB-TAB 3.5: DIALOGUE TRANSCRIPT ARCHIVE ================= */}
      {subTab === 'archive' && <DialogueTranscriptArchivePanel />}

      {/* ================= SUB-TAB 4: LOGS & LEAGUE INJURY REPORT ================= */}
      {subTab === 'logs' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {activeFo.firedCoaches.length > 0 && (
            <div className="panel">
              <div className="panel-header">
                <h2 className="panel-title">감독 경질 · 교체 히스토리 ({activeFo.firedCoaches.length}건)</h2>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {activeFo.firedCoaches.map((fc, idx) => (
                  <div key={`${fc.name}-${idx}`} className="contract-history-item draft">
                    <div>
                      <strong>{fc.name}</strong> · 경질 당시 성적 {fc.record}
                    </div>
                    <span className="font-mono" style={{ fontSize: 12, color: '#fb7185' }}>
                      {fc.date} · 바이아웃 {formatMillions(fc.buyout)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <ScrollText size={16} color="#fdb927" />
                구단 프런트 활동 로그 ({logs.length})
              </h2>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {logs.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>기록된 활동이 없습니다.</div>
              ) : (
                logs.slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    style={{
                      display: 'flex',
                      gap: 10,
                      alignItems: 'center',
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-elevated)',
                      fontSize: 12.5,
                    }}
                  >
                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {log.date}
                    </span>
                    <span>{log.message}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Activity size={16} color="#fb7185" />
                리그 전체 부상 · 재활 리포트 ({leagueInjuries.length}명)
              </h2>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>팀</th>
                    <th>선수명</th>
                    <th>부상 부위</th>
                    <th>복귀 전망 / 관리 상태</th>
                  </tr>
                </thead>
                <tbody>
                  {leagueInjuries.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                        현재 리그 전체에 등록된 부상자가 없습니다.
                      </td>
                    </tr>
                  ) : (
                    leagueInjuries.map(({ teamAbbr, teamColor, player }) => (
                      <tr key={player.id}>
                        <td>
                          <span
                            className="team-monogram"
                            style={{ width: 28, height: 24, fontSize: 11, background: teamColor }}
                          >
                            {teamAbbr}
                          </span>
                        </td>
                        <td>
                          <button className="player-link" onClick={() => openPlayerProfile(player.id)}>
                            {player.name}
                          </button>
                        </td>
                        <td>{player.injury?.injury}</td>
                        <td style={{ color: player.injury?.severity === 'season' ? '#fb7185' : 'var(--text-secondary)' }}>
                          {player.injury?.status}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
