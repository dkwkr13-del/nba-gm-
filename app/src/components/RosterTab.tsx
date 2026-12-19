import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpDown,
  Award,
  HeartPulse,
  Send,
  ShieldCheck,
  Store,
  UserMinus,
} from 'lucide-react';
import {
  computeWaiveDeadCap,
  formatTradeRestrictionBadge,
  getActiveTradeRestriction,
  getDaysUntilDate,
  getPlayerYos,
  getTwoWayGamesPlayed,
  isPlayerNonGuaranteed,
  TWO_WAY_REGULAR_SEASON_LIMIT,
} from '../engine/cbaRulesEngine';
import {
  computeInjuryRiskProfile,
  getLoadManagementLabel,
  getUpcomingBackToBackDates,
} from '../engine/medicalEngine';
import { applyQuickFilters } from '../engine/playerFilterEngine';
import { useGameStore } from '../store/gameStore';
import { PlayerQuickFilterBar } from './PlayerQuickFilterBar';
import type { InjuryRehabProtocol, LoadManagementPlan, Player } from '../types/game';
import { formatMillions, formatMoney, getOvrTier } from '../utils/format';

type SortKey = 'salary' | 'ovr' | 'fatigue' | 'age' | 'name';

const RATING_LABELS: { key: keyof Player['ratings']; label: string; color: string }[] = [
  { key: 'off', label: 'OFF', color: '#38bdf8' },
  { key: 'def', label: 'DEF', color: '#4ade80' },
  { key: 'sht', label: 'SHT', color: '#fdb927' },
  { key: 'ply', label: 'PLY', color: '#60a5fa' },
  { key: 'ath', label: 'ATH', color: '#fb923c' },
  { key: 'iq', label: 'IQ', color: '#cbd5e1' },
];

const LOAD_PLANS: { id: LoadManagementPlan; label: string; hint: string }[] = [
  { id: 'normal', label: '정상 출전', hint: '제한 없음' },
  { id: 'rest_b2b', label: 'B2B 자동 휴식', hint: '연전 2일차 결장' },
  { id: 'minutes_cap', label: '24분 제한', hint: '피로·부상 40% ↓' },
  { id: 'rest_next', label: '다음 1경기 휴식', hint: '피로도 -26% 회복' },
];

const REHAB_PROTOCOLS: { id: InjuryRehabProtocol; label: string; desc: string }[] = [
  { id: 'conservative', label: '신중 재활', desc: '+2경기 · 재부상 방지' },
  { id: 'standard', label: '표준 재활', desc: '기본 일정 (권장)' },
  { id: 'accelerated', label: '조기 복귀', desc: '-30% 단축 · 위험 ↑' },
];

function getFatigueColor(f: number): string {
  if (f >= 75) return '#e8174b';
  if (f >= 48) return '#fdb927';
  return '#4ade80';
}

export function RosterTab() {
  const {
    teams,
    userTeamId,
    cba,
    playerStats,
    schedule,
    currentDate,
    seasonStartYear,
    selectedPlayerId,
    setSelectedPlayerId,
    openPlayerProfile,
    userTradeBlockIds,
    toggleUserTradeBlock,
    shopPlayerForOffers,
    setPlayerLoadManagement,
    setPlayerRehabProtocol,
    applyRecommendedLoadManagement,
    waivePlayer,
    convertTwoWayToStandard,
    convertTenDayToStandard,
  } = useGameStore();
  const [sortBy, setSortBy] = useState<SortKey>('salary');
  const [quickFilters, setQuickFilters] = useState<string[]>([]);
  const team = teams.find((t) => t.id === userTeamId);

  const upcomingB2Bs = useMemo(
    () => (userTeamId ? getUpcomingBackToBackDates(schedule, userTeamId, currentDate) : []),
    [schedule, userTeamId, currentDate]
  );
  const nextB2BDate = upcomingB2Bs[0] ?? null;

  const { standard, twoWays } = useMemo(() => {
    if (!team) return { standard: [], twoWays: [] };
    const cmp = (a: Player, b: Player) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'age') return a.age - b.age;
      if (sortBy === 'fatigue') return (b.fatigue ?? 0) - (a.fatigue ?? 0);
      return b[sortBy] - a[sortBy];
    };
    return {
      standard: team.players.filter((p) => !p.isTwoWay).sort(cmp),
      twoWays: team.players.filter((p) => p.isTwoWay).sort(cmp),
    };
  }, [team, sortBy]);

  const shownStandard = useMemo(() => applyQuickFilters(standard, quickFilters), [standard, quickFilters]);
  const shownTwoWays = useMemo(() => applyQuickFilters(twoWays, quickFilters), [twoWays, quickFilters]);

  if (!team) return null;

  const selectedPlayer =
    team.players.find((p) => p.id === selectedPlayerId) ?? standard[0] ?? twoWays[0] ?? null;
  const injuredCount = team.players.filter((p) => p.injury && p.injury.gamesOut > 0).length;
  const expiringCount = standard.filter((p) => p.isExpiring).length;
  const avgFatigue = Math.round(
    standard.reduce((a, p) => a + (p.fatigue ?? 0), 0) / Math.max(1, standard.length)
  );
  const overloadedCount = standard.filter((p) => (p.fatigue ?? 0) >= 72).length;
  const managedCount = team.players.filter(
    (p) => (p.loadManagement && p.loadManagement !== 'normal') || (p.minuteCapGames ?? 0) > 0
  ).length;

  const selectedRisk = selectedPlayer
    ? computeInjuryRiskProfile(selectedPlayer, Boolean(nextB2BDate))
    : null;

  return (
    <div>
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">표준 로스터 (NBA 최소 14명 규정)</div>
          <div className="kpi-value font-mono" style={{ color: standard.length < 14 ? '#fdb927' : undefined }}>
            {standard.length} / 15
          </div>
          <div className="kpi-sub">
            투웨이 {twoWays.length} / 3 (PO 출전 불가) · 만료 예정 {expiringCount}명
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">팀 평균 피로도 / 과부하</div>
          <div className="kpi-value font-mono" style={{ color: getFatigueColor(avgFatigue) }}>
            {avgFatigue}%
          </div>
          <div className="kpi-sub">
            고피로 경고 {overloadedCount}명 · 관리 지정 {managedCount}명
          </div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">부상 / 재활 & 다음 백투백</div>
          <div className="kpi-value font-mono" style={{ color: injuredCount > 0 ? '#fb7185' : '#4ade80' }}>
            {injuredCount}명
          </div>
          <div className="kpi-sub">
            {nextB2BDate ? `다음 B2B 연전: ${nextB2BDate} (잔여 ${upcomingB2Bs.length}회)` : '예정된 B2B 연전 없음'}
          </div>
        </div>
        <div className="kpi-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 6 }}>
          <div className="kpi-label">메디컬 로드 매니지먼트</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
            베테랑(32세+) 및 피로 누적 선수의 B2B 자동 휴식을 원클릭으로 세팅합니다.
          </div>
          <button
            id="btn-auto-load-management"
            type="button"
            className="btn btn-sm btn-primary"
            style={{ alignSelf: 'flex-start' }}
            onClick={applyRecommendedLoadManagement}
          >
            <ShieldCheck size={13} />
            메디컬 권장 B2B 휴식 일괄 적용
          </button>
        </div>
      </div>

      <div className="roster-layout">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              ROSTER &amp; LOAD MANAGEMENT ({standard.length}/15 + {twoWays.length} TW)
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <ArrowUpDown size={13} color="#94a3b8" />
              {(['salary', 'ovr', 'fatigue', 'age', 'name'] as SortKey[]).map((k) => (
                <button
                  key={k}
                  className={`btn btn-sm ${sortBy === k ? 'btn-primary' : ''}`}
                  onClick={() => setSortBy(k)}
                >
                  {k === 'salary'
                    ? '연봉순'
                    : k === 'ovr'
                      ? 'OVR순'
                      : k === 'fatigue'
                        ? '피로순'
                        : k === 'age'
                          ? '나이순'
                          : '이름순'}
                </button>
              ))}
            </div>
          </div>

          <PlayerQuickFilterBar
            idPrefix="roster"
            pool={team.players}
            active={quickFilters}
            onChange={setQuickFilters}
            matchedCount={shownStandard.length + shownTwoWays.length}
          />

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>선수명</th>
                  <th>POS</th>
                  <th>AGE</th>
                  <th>OVR</th>
                  <th>피로도</th>
                  <th>연봉</th>
                  <th>상태 / 로드 매니지먼트</th>
                </tr>
              </thead>
              <tbody>
                {shownStandard.map((p) => {
                  const isSel = selectedPlayer?.id === p.id;
                  const fat = Math.round(p.fatigue ?? 0);
                  const plan = p.loadManagement ?? 'normal';
                  return (
                    <tr
                      key={p.id}
                      className={`${p.injury ? 'row-injured' : ''} ${isSel ? 'row-selected' : ''}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedPlayerId(p.id)}
                    >
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {typeof p.jerseyNumber === 'number' && (
                            <span
                              className="font-mono"
                              title={`등번호 #${p.jerseyNumber} (구단 영구결번 및 #6 자동 충돌 방지 적용)`}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                minWidth: 26,
                                padding: '1px 5px',
                                borderRadius: 5,
                                fontSize: 11,
                                fontWeight: 800,
                                background: 'rgba(253, 185, 39, 0.12)',
                                border: '1px solid rgba(253, 185, 39, 0.34)',
                                color: '#fde68a',
                              }}
                            >
                              #{p.jerseyNumber}
                            </span>
                          )}
                          <button
                            className="player-link"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedPlayerId(p.id);
                              openPlayerProfile(p.id);
                            }}
                            title="선수 스카우팅 카드 · 계약 히스토리 열기"
                          >
                            {p.name}
                          </button>
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>{p.contract}</div>
                      </td>
                      <td>
                        <span className="badge badge-muted">{p.pos}</span>
                      </td>
                      <td className="font-mono">{p.age}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                      </td>
                      <td style={{ minWidth: 88 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <div className="rating-bar-bg" style={{ width: 44, height: 6 }}>
                            <div
                              className="rating-bar-fill"
                              style={{ width: `${Math.max(4, fat)}%`, background: getFatigueColor(fat) }}
                            />
                          </div>
                          <span className="font-mono" style={{ fontSize: 11, color: getFatigueColor(fat), fontWeight: 700 }}>
                            {fat}%
                          </span>
                        </div>
                      </td>
                      <td className="font-mono" style={{ fontSize: 12 }}>
                        {formatMoney(p.salary)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                          {p.injury && p.injury.gamesOut > 0 && (
                            <span className={`badge ${p.injury.severity === 'season' ? 'badge-red' : p.injury.severity === 'long' ? 'badge-amber' : 'badge-red'}`}>
                              <Activity size={10} />
                              {p.injury.severity === 'season'
                                ? '시즌아웃'
                                : p.injury.severity === 'long'
                                  ? `장기 ${p.injury.gamesOut}G`
                                  : `단기 ${p.injury.gamesOut}G`}
                            </span>
                          )}
                          {(!p.injury || p.injury.gamesOut <= 0) && plan !== 'normal' && (
                            <span className="badge badge-sky">{getLoadManagementLabel(plan)}</span>
                          )}
                          {(!p.injury || p.injury.gamesOut <= 0) && (p.minuteCapGames ?? 0) > 0 && (
                            <span className="badge badge-amber">복귀 24분 ({p.minuteCapGames}G)</span>
                          )}
                          {(!p.injury || p.injury.gamesOut <= 0) &&
                            (p.reinjuryRiskGames ?? 0) > 0 &&
                            (p.reinjuryRiskPenalty ?? 0) >= 8 && (
                              <span className="badge badge-red" title="조기 복귀/대형 부상 직후 재부상 주의 구간">
                                재부상 +{p.reinjuryRiskPenalty}% ({p.reinjuryRiskGames}G)
                              </span>
                            )}
                          {userTradeBlockIds.includes(p.id) && (
                            <span className="badge badge-sky">
                              <Store size={10} />
                              BLOCK
                            </span>
                          )}
                          {p.isExpiring && (
                            <span className="badge badge-amber">
                              <AlertTriangle size={10} />
                              exp
                            </span>
                          )}
                          {p.tenDayContract && (
                            <span
                              className={`badge ${p.tenDayContract.isHardship ? 'badge-red' : 'badge-sky'}`}
                              style={{ fontSize: 10 }}
                              title={`만료일 ${p.tenDayContract.expiresDate} · 동일 구단 최대 2회`}
                            >
                              {p.tenDayContract.isHardship ? '하드십 ' : ''}
                              {p.tenDayContract.stintNumber}차 10일 (D-{Math.max(0, getDaysUntilDate(currentDate, p.tenDayContract.expiresDate))})
                            </span>
                          )}
                          {isPlayerNonGuaranteed(p, currentDate, seasonStartYear, cba) && (
                            <span
                              className="badge badge-sky"
                              style={{ fontSize: 10 }}
                              title="1월 10일 전 웨이브 시 잔여 연봉 캡 절감 가능 (비보장 계약)"
                            >
                              1/10 비보장
                            </span>
                          )}
                          {(!p.injury || p.injury.gamesOut <= 0) &&
                            plan === 'normal' &&
                            !(p.minuteCapGames ?? 0) &&
                            !((p.reinjuryRiskGames ?? 0) > 0 && (p.reinjuryRiskPenalty ?? 0) >= 8) &&
                            !p.isExpiring &&
                            !p.tenDayContract &&
                            !isPlayerNonGuaranteed(p, currentDate, seasonStartYear, cba) &&
                            !userTradeBlockIds.includes(p.id) && (
                              <span className="badge badge-green">정상</span>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {twoWays.length > 0 && (
                  <tr>
                    <td
                      colSpan={7}
                      style={{
                        background: 'rgba(10, 14, 26, 0.6)',
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.06em',
                        color: 'var(--text-muted)',
                        textTransform: 'uppercase',
                      }}
                    >
                      TWO-WAY CONTRACTS ({twoWays.length} / 3 — 샐러리캡 불산입 · 정규 50G 상한 · 플레이오프 출전 불가)
                    </td>
                  </tr>
                )}

                {shownTwoWays.map((p) => {
                  const isSel = selectedPlayer?.id === p.id;
                  const fat = Math.round(p.fatigue ?? 0);
                  const twPlayed = getTwoWayGamesPlayed(p, playerStats);
                  return (
                    <tr
                      key={p.id}
                      className={`${p.injury ? 'row-injured' : ''} ${isSel ? 'row-selected' : ''}`}
                      style={{ cursor: 'pointer' }}
                      onClick={() => setSelectedPlayerId(p.id)}
                    >
                      <td>
                        <button
                          className="player-link"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedPlayerId(p.id);
                            openPlayerProfile(p.id);
                          }}
                          title="선수 스카우팅 카드 열기"
                        >
                          {p.name}
                        </button>
                      </td>
                      <td>
                        <span className="badge badge-muted">{p.pos}</span>
                      </td>
                      <td className="font-mono">{p.age}</td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                      </td>
                      <td className="font-mono" style={{ fontSize: 11, color: getFatigueColor(fat) }}>
                        {fat}%
                      </td>
                      <td className="font-mono" style={{ fontSize: 12 }}>
                        {formatMoney(p.salary)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                          <span className="badge badge-sky">TW</span>
                          <span
                            className={`badge ${
                              twPlayed >= TWO_WAY_REGULAR_SEASON_LIMIT
                                ? 'badge-red'
                                : twPlayed >= 40
                                  ? 'badge-amber'
                                  : 'badge-muted'
                            }`}
                            style={{ fontSize: 10 }}
                            title="NBA CBA 투웨이 정규시즌 50경기 출전 상한"
                          >
                            {twPlayed >= TWO_WAY_REGULAR_SEASON_LIMIT
                              ? '50G 소진'
                              : `${twPlayed}/${TWO_WAY_REGULAR_SEASON_LIMIT}G`}
                          </span>
                          <span className="badge badge-amber" style={{ fontSize: 10 }}>PO 불가</span>
                          {standard.length < 15 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-sky"
                              style={{ padding: '2px 6px', fontSize: 10 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                convertTwoWayToStandard(p.id);
                              }}
                              title="표준 NBA 계약으로 전환하여 플레이오프 출전 자격 해금"
                            >
                              정규 전환
                            </button>
                          )}
                          {p.injury && <span className="badge badge-red">부상</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Player Detail Inspector with Medical, Rehab & Load Management Controls */}
        {selectedPlayer && selectedRisk && (
          <aside className="panel" aria-label="Player Detail">
            <div className="panel-header">
              <div>
                <h3 className="panel-title" style={{ fontSize: 22 }}>
                  {selectedPlayer.name}
                </h3>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                  {selectedPlayer.pos} · {selectedPlayer.age}세 · NBA {getPlayerYos(selectedPlayer, seasonStartYear)}년차 · {selectedPlayer.draft}
                </div>
              </div>
              <span className={`ovr-pill ovr-${getOvrTier(selectedPlayer.ovr)}`} style={{ height: 32, fontSize: 19 }}>
                {selectedPlayer.ovr}
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  padding: 12,
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>현재 연봉</span>
                  <strong className="font-mono">{formatMoney(selectedPlayer.salary)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>계약 상세</span>
                  <span>{selectedPlayer.contract}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: 'var(--text-muted)' }}>구분</span>
                  <span>
                    {selectedPlayer.isTwoWay
                      ? `투웨이 (${getTwoWayGamesPlayed(selectedPlayer, playerStats)}/${TWO_WAY_REGULAR_SEASON_LIMIT}G · PO 불가)`
                      : isPlayerNonGuaranteed(selectedPlayer, currentDate, seasonStartYear, cba)
                        ? '비보장 계약 (1/10 전 조기 웨이브 절감 가능)'
                        : '표준 보장 계약 (PO 출전 가능)'}
                  </span>
                </div>
                {(() => {
                  const lock = getActiveTradeRestriction(selectedPlayer, currentDate);
                  if (!lock) return null;
                  return (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <span style={{ color: 'var(--text-muted)' }}>CBA 트레이드 제한</span>
                      <span className="badge badge-red" style={{ fontSize: 10 }} title={lock.reason}>
                        {formatTradeRestrictionBadge(lock)} (~{lock.untilDate})
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Medical, Fatigue & Load Management Control Box */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  border: `1px solid ${selectedPlayer.injury ? 'rgba(232, 23, 75, 0.42)' : 'rgba(56, 189, 248, 0.28)'}`,
                  borderRadius: 'var(--radius-sm)',
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 9,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <HeartPulse size={14} color={selectedPlayer.injury ? '#fb7185' : '#38bdf8'} />
                    메디컬 · 피로도 &amp; 로드 매니지먼트
                  </span>
                  <span
                    className={`badge ${
                      selectedRisk.riskTier === 'critical'
                        ? 'badge-red'
                        : selectedRisk.riskTier === 'high'
                          ? 'badge-amber'
                          : 'badge-green'
                    }`}
                  >
                    위험도 {selectedRisk.riskPct}% · {selectedRisk.tierLabel}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ color: 'var(--text-muted)' }}>누적 피로도</span>
                      <strong className="font-mono" style={{ color: getFatigueColor(selectedRisk.fatigue) }}>
                        {selectedRisk.fatigue}%
                      </strong>
                    </div>
                    <div className="rating-bar-bg" style={{ height: 6 }}>
                      <div
                        className="rating-bar-fill"
                        style={{
                          width: `${Math.max(4, selectedRisk.fatigue)}%`,
                          background: getFatigueColor(selectedRisk.fatigue),
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ color: 'var(--text-muted)' }}>부상 리스크</span>
                      <strong className="font-mono" style={{ color: getFatigueColor(selectedRisk.riskPct) }}>
                        {selectedRisk.riskPct}%
                      </strong>
                    </div>
                    <div className="rating-bar-bg" style={{ height: 6 }}>
                      <div
                        className="rating-bar-fill"
                        style={{
                          width: `${selectedRisk.riskPct}%`,
                          background: getFatigueColor(selectedRisk.riskPct),
                        }}
                      />
                    </div>
                  </div>
                </div>

                {selectedPlayer.injury ? (
                  <div
                    style={{
                      background: 'rgba(232, 23, 75, 0.12)',
                      border: '1px solid rgba(232, 23, 75, 0.35)',
                      borderRadius: 6,
                      padding: 10,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 7,
                      fontSize: 12,
                    }}
                  >
                    <div style={{ fontWeight: 700, color: '#fb7185' }}>
                      부상 진단: {selectedPlayer.injury.injury}
                    </div>
                    <div style={{ color: 'var(--text-primary)', fontSize: 11.5 }}>
                      {selectedPlayer.injury.status}
                    </div>
                    {selectedPlayer.injury.severity !== 'season' && (
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 }}>
                          부상 복귀 재활 프로토콜 선택:
                        </div>
                        <div className="rehab-protocol-grid">
                          {REHAB_PROTOCOLS.map((rp) => {
                            const active = (selectedPlayer.injury?.rehabProtocol ?? 'standard') === rp.id;
                            return (
                              <button
                                key={rp.id}
                                id={`btn-rehab-${rp.id}`}
                                type="button"
                                className={`exception-chip ${active ? 'active' : ''}`}
                                style={{ textAlign: 'left', padding: '6px 8px' }}
                                onClick={() => setPlayerRehabProtocol(selectedPlayer.id, rp.id)}
                              >
                                <div style={{ fontWeight: 700, fontSize: 11 }}>{rp.label}</div>
                                <div style={{ fontSize: 10, opacity: 0.8 }}>{rp.desc}</div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                      💡 {selectedRisk.recommendation}
                    </div>
                    {(selectedPlayer.minuteCapGames ?? 0) > 0 && (
                      <div style={{ fontSize: 11, color: '#fde68a' }}>
                        ⏱️ 부상 복귀 점진 출전(24분 제한) 자동 적용 잔여: <strong>{selectedPlayer.minuteCapGames}경기</strong>
                      </div>
                    )}
                    {(selectedPlayer.reinjuryRiskGames ?? 0) > 0 && (selectedPlayer.reinjuryRiskPenalty ?? 0) > 0 && (
                      <div
                        style={{
                          fontSize: 11,
                          color: '#fda4af',
                          background: 'rgba(232, 23, 75, 0.14)',
                          border: '1px solid rgba(232, 23, 75, 0.4)',
                          borderRadius: 6,
                          padding: '5px 8px',
                        }}
                      >
                        ⚠️ 부상 복귀 재부상 위험 구간: 위험도 <strong>+{selectedPlayer.reinjuryRiskPenalty}%</strong> (잔여{' '}
                        <strong>{selectedPlayer.reinjuryRiskGames}경기</strong>)
                      </div>
                    )}
                    <div className="load-plan-grid">
                      {LOAD_PLANS.map((lp) => {
                        const active = (selectedPlayer.loadManagement ?? 'normal') === lp.id;
                        return (
                          <button
                            key={lp.id}
                            id={`btn-load-${lp.id}`}
                            type="button"
                            className={`exception-chip ${active ? 'active' : ''}`}
                            style={{ textAlign: 'left', padding: '6px 8px' }}
                            onClick={() => setPlayerLoadManagement(selectedPlayer.id, lp.id)}
                          >
                            <div style={{ fontWeight: 700, fontSize: 11.5 }}>{lp.label}</div>
                            <div style={{ fontSize: 10, opacity: 0.78 }}>{lp.hint}</div>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                  6대 핵심 능력치
                </div>
                {RATING_LABELS.map(({ key, label, color }) => {
                  const val = selectedPlayer.ratings[key];
                  return (
                    <div key={key} className="rating-row">
                      <span style={{ fontWeight: 600, color: 'var(--text-secondary)' }}>{label}</span>
                      <div className="rating-bar-bg">
                        <div className="rating-bar-fill" style={{ width: `${val}%`, background: color }} />
                      </div>
                      <span className="font-mono" style={{ textAlign: 'right', fontWeight: 600 }}>
                        {val}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  id="btn-open-player-profile"
                  className="btn btn-sky"
                  style={{ width: '100%' }}
                  onClick={() => openPlayerProfile(selectedPlayer.id)}
                >
                  <Award size={14} />
                  스카우팅 카드 · 계약 히스토리 · 메디컬 상세
                </button>
                {selectedPlayer.isTwoWay && (
                  <button
                    id="btn-convert-twoway-standard"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    disabled={standard.length >= 15}
                    onClick={() => convertTwoWayToStandard(selectedPlayer.id)}
                  >
                    <ShieldCheck size={14} />
                    {standard.length >= 15
                      ? '표준 로스터 15/15 (정규 전환 불가)'
                      : '정규 NBA 계약 전환 (플레이오프 출전 해금)'}
                  </button>
                )}
                {selectedPlayer.tenDayContract && (
                  <button
                    id="btn-convert-tenday-standard"
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    disabled={standard.length > 15}
                    onClick={() => convertTenDayToStandard(selectedPlayer.id)}
                  >
                    <ShieldCheck size={14} />
                    {standard.length > 15
                      ? '하드십 15인 초과 상태 (먼저 1명 웨이브 필요)'
                      : `10일 계약 → 잔여 시즌 정규 계약 전환 (~${selectedPlayer.tenDayContract.expiresDate})`}
                  </button>
                )}
                {!selectedPlayer.isTwoWay && (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <button
                      id="btn-toggle-trade-block"
                      className={`btn btn-sm ${userTradeBlockIds.includes(selectedPlayer.id) ? 'btn-primary' : ''}`}
                      onClick={() => toggleUserTradeBlock(selectedPlayer.id)}
                    >
                      <Store size={13} />
                      {userTradeBlockIds.includes(selectedPlayer.id) ? '블록 해제' : '블록 등록'}
                    </button>
                    <button
                      id="btn-shop-player"
                      className="btn btn-sm btn-primary"
                      onClick={() => shopPlayerForOffers(selectedPlayer.id)}
                      title="29개 AI 구단에 즉시 영입 오퍼를 요청합니다"
                    >
                      <Send size={13} />
                      AI 오퍼 탐색
                    </button>
                  </div>
                )}
                {(() => {
                  const wq = computeWaiveDeadCap(selectedPlayer, currentDate, seasonStartYear, cba);
                  return (
                    <>
                      {wq.isNonGuaranteedWaive && (
                        <div
                          style={{
                            fontSize: 11,
                            color: '#4ade80',
                            background: 'rgba(34, 197, 94, 0.1)',
                            border: '1px solid rgba(34, 197, 94, 0.35)',
                            borderRadius: 6,
                            padding: '5px 8px',
                          }}
                        >
                          💡 1/10 비보장 조기 웨이브 혜택: 데드캡 {formatMillions(wq.deadCap)} · 샐러리캡{' '}
                          <strong>+{formatMillions(wq.capSaved)}</strong> 절감
                        </div>
                      )}
                      <button
                        id="btn-waive-selected-player"
                        className="btn btn-danger"
                        style={{ width: '100%' }}
                        onClick={() => waivePlayer(selectedPlayer.id)}
                      >
                        <UserMinus size={14} />
                        {wq.isNonGuaranteedWaive
                          ? `${selectedPlayer.name} 비보장 웨이브 (+${formatMillions(wq.capSaved)} 절감)`
                          : `${selectedPlayer.name} 웨이브 (방출)`}
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
