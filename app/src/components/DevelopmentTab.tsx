import { AffiliateDesk, RehabDesk } from './AffiliateDesk';
import { assignmentService, rehabDecision } from '../engine/affiliateRecord';
import { TwoWayDesk } from './TwoWayDesk';
import { TrainingTargets } from './PlayerDevelopment';
import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDownCircle,
  ArrowUpCircle,
  Award,
  Dumbbell,
  Info,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  TRAINING_FOCUS_LIST,
  TRAINING_FOCUS_META,
  canAssignToGLeague,
  createInitialDevelopmentState,
  getGLeagueAdaptationMultiplier,
} from '../engine/analyticsDevEngine';
import { computeTeamStaffSynergy, ensureTeamStaff } from '../engine/frontOfficeEngine';
import { useGameStore } from '../store/gameStore';
import type { TrainingFocus } from '../types/game';
import { getOvrTier } from '../utils/format';

export function DevelopmentTab() {
  const {
    currentDate,
    liveMatch,
    offseason,
    teams,
    userTeamId,
    schedule,
    development,
    sendPlayerToGLeague,
    recallFromGLeague,
    setTrainingSlot,
    clearTrainingAssignment,
    openPlayerProfile,
  } = useGameStore();

  const rawTeam = teams.find((t) => t.id === userTeamId) ?? null;
  const team = useMemo(() => (rawTeam ? ensureTeamStaff(rawTeam) : null), [rawTeam]);

  const activeDev = useMemo(() => {
    if (!team) return null;
    return development ?? createInitialDevelopmentState(team, teams, schedule, currentDate);
  }, [development, team, teams, schedule, currentDate]);

  const [draftPlayerBySlot, setDraftPlayerBySlot] = useState<Record<number, string>>({});
  const [draftFocusBySlot, setDraftFocusBySlot] = useState<Record<number, TrainingFocus>>({});

  const rosterSorted = useMemo(() => {
    if (!team) return [];
    return [...team.players].sort((a, b) => a.age - b.age || b.ovr - a.ovr);
  }, [team]);

  if (!team || !activeDev) return null;

  const staffSyn = computeTeamStaffSynergy(team);
  const devSpeedPct = Math.round(staffSyn.devBonus * 12);
  const gLeaguePlayers = team.players.filter((p) => p.gLeagueAssigned);
  const nbaAdaptingPlayers = team.players.filter(
    (p) => !p.gLeagueAssigned && (p.gLeagueAdaptationGames ?? 0) > 0
  );
  const eligibleSendDown = [...team.players]
    .filter((p) => !p.gLeagueAssigned)
    .sort((a, b) => Number(b.isTwoWay) - Number(a.isTwoWay) || a.age - b.age || a.ovr - b.ovr);

  const paused = liveMatch ? '경기를 마친 뒤 변경하세요.' : offseason ? '비시즌에는 서머리그 명단에서 변경하세요.' : undefined;
  const activeSlotsCount = activeDev.trainingSlots.filter((s) => Boolean(s.playerId)).length;
  const assignedPlayerIds = new Set(
    activeDev.trainingSlots.map((s) => s.playerId).filter((id): id is string => Boolean(id))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top 4-KPI Development & G-League Hero Strip */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ borderColor: 'rgba(56, 189, 248, 0.45)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">산하 G리그 구단</span>
            <span className="badge badge-sky">{gLeaguePlayers.length}명 파견</span>
          </div>
          <div className="kpi-value" style={{ fontSize: 18, color: '#38bdf8', marginTop: 6 }}>
            {activeDev.affiliateName}
          </div>
          <div className="kpi-sub">
            정규 · 투웨이 배정 가능　|　시즌 50경기
          </div>
        </div>

        <div className="kpi-card" style={{ borderColor: 'rgba(253, 185, 39, 0.4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">개별 집중 훈련</span>
            <span className="badge badge-amber">{activeSlotsCount} / 3 가동</span>
          </div>
          <div className="kpi-value font-mono" style={{ color: '#fdb927', marginTop: 4 }}>
            {activeDev.totalBreakthroughs}
            <span style={{ fontSize: 13, color: 'var(--text-secondary)', marginLeft: 5 }}>회 돌파</span>
          </div>
          <div className="kpi-sub">
            훈련 완료 시 주능력치 최대 +2 · 보조 최대 +1
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">육성 코칭 시너지</span>
            <span className="badge badge-green">+{devSpeedPct}% 가속</span>
          </div>
          <div className="kpi-value font-mono" style={{ color: '#4ade80', marginTop: 4 }}>
            +{staffSyn.devBonus}
            <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 6 }}>육성 보너스</span>
          </div>
          <div className="kpi-sub">
            프런트 오피스 육성 코치 등급과 실시간 연동 · 22세 이하 1.35×
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">1군 복귀 후 적응 중</span>
            <span className={`badge ${nbaAdaptingPlayers.length > 0 ? 'badge-amber' : 'badge-muted'}`}>
              {nbaAdaptingPlayers.length}명
            </span>
          </div>
          <div className="kpi-value font-mono" style={{ marginTop: 4 }}>
            {team.players.filter((p) => !p.gLeagueAssigned).length}
            <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 6 }}>명 1군 활성</span>
          </div>
          <div className="kpi-sub">
            콜업 직후 3경기 적응 구간(-15% → -10% → -5%)
          </div>
        </div>
      </div>

      {!paused && <RehabDesk team={team} date={currentDate} />}
      <TwoWayDesk team={team} />
      <AffiliateDesk key={team.id} team={team} teams={teams} date={currentDate} />
      {/* Main 2-Column Workspace: Training Slots (Left) + G-League Center (Right) */}
      <div className="dev-two-col">
        {/* LEFT COLUMN: 3 Individual Focused Training Slots + Breakthrough History */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Dumbbell size={16} color="#fdb927" />
                개별 집중 훈련 슬롯 (3슬롯 · §56)
              </h2>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                시뮬레이션 경과에 따라 자동 진행
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {activeDev.trainingSlots.map((slot) => {
                const assignedPlayer = slot.playerId
                  ? team.players.find((p) => p.id === slot.playerId) ?? null
                  : null;
                const focusMeta = TRAINING_FOCUS_META[slot.focus];
                const selectedPid = draftPlayerBySlot[slot.slotIndex] ?? slot.playerId ?? '';
                const selectedFocus = draftFocusBySlot[slot.slotIndex] ?? slot.focus;

                const preview = team.players.find(p => p.id === selectedPid);
                return (
                  <div key={slot.slotIndex} className="dev-slot-card" style={{ borderLeftColor: focusMeta.color }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                          SLOT #{slot.slotIndex + 1}
                        </span>
                        {assignedPlayer ? (
                          <>
                            <span className={`ovr-pill ovr-${getOvrTier(assignedPlayer.ovr)}`}>
                              {assignedPlayer.ovr}
                            </span>
                            <button
                              className="player-link"
                              style={{ fontWeight: 700, fontSize: 13.5 }}
                              onClick={() => openPlayerProfile(assignedPlayer.id)}
                            >
                              {assignedPlayer.name}
                            </button>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {assignedPlayer.pos} · {assignedPlayer.age}세
                            </span>
                            {assignedPlayer.gLeagueAssigned && (
                              <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                G-리그 1.15×
                              </span>
                            )}
                          </>
                        ) : (
                          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>미배정 슬롯</span>
                        )}
                      </div>

                      {assignedPlayer && (
                        <button
                          className="btn btn-sm"
                          style={{ height: 24, padding: '0 7px', fontSize: 11 }}
                          onClick={() => clearTrainingAssignment(slot.slotIndex)}
                          title="배정 해제"
                        >
                          <X size={12} />
                          해제
                        </button>
                      )}
                    </div>

                    {assignedPlayer && (
                      <div style={{ marginBottom: 10 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, marginBottom: 4 }}>
                          <span style={{ color: focusMeta.color, fontWeight: 700 }}>
                            {focusMeta.label} ({focusMeta.desc.split('(')[1]?.replace(')', '') ?? ''})
                          </span>
                          <span className="font-mono" style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                            {Math.floor(slot.progress)}%
                          </span>
                        </div>
                        <div className="rating-bar-bg" style={{ height: 8 }}>
                          <div
                            className="rating-bar-fill"
                            style={{ width: `${Math.floor(slot.progress)}%`, background: focusMeta.color }}
                          />
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 4 }}>
                          현재 {focusMeta.primaryKey.toUpperCase()} {assignedPlayer.ratings[focusMeta.primaryKey]} ·{' '}
                          {focusMeta.secondaryKey.toUpperCase()} {assignedPlayer.ratings[focusMeta.secondaryKey]}
                          {slot.completedCount > 0 ? ` · 이번 시즌 ${slot.completedCount}회 돌파 완료` : ''}
                        </div>
                      </div>
                    )}

                    {/* Controls to assign/change player & focus */}
                    <div className="dev-slot-controls">
                      <select
                        id={`select-train-player-${slot.slotIndex}`}
                        className="input-control"
                        style={{ height: 30, fontSize: 12, flex: 1.2, minWidth: 130 }}
                        value={selectedPid}
                        onChange={(e) =>
                          setDraftPlayerBySlot((prev) => ({ ...prev, [slot.slotIndex]: e.target.value }))
                        }
                      >
                        <option value="">선수 선택...</option>
                        {rosterSorted.map((p) => {
                          const busyElsewhere = assignedPlayerIds.has(p.id) && slot.playerId !== p.id;
                          return (
                            <option key={p.id} value={p.id} disabled={busyElsewhere}>
                              {p.name} ({p.pos} · {p.age}세 · OVR {p.ovr})
                              {busyElsewhere ? ' [타 슬롯]' : ''}
                            </option>
                          );
                        })}
                      </select>

                      <select
                        id={`select-train-focus-${slot.slotIndex}`}
                        className="input-control"
                        style={{ height: 30, fontSize: 12, flex: 1, minWidth: 120 }}
                        value={selectedFocus}
                        onChange={(e) =>
                          setDraftFocusBySlot((prev) => ({
                            ...prev,
                            [slot.slotIndex]: e.target.value as TrainingFocus,
                          }))
                        }
                      >
                        {TRAINING_FOCUS_LIST.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.shortLabel} ({f.primaryKey.toUpperCase()}+2/{f.secondaryKey.toUpperCase()}+1)
                          </option>
                        ))}
                      </select>

                      <button
                        id={`btn-apply-train-${slot.slotIndex}`}
                        className="btn btn-sm btn-primary"
                        style={{ height: 30, whiteSpace: 'nowrap', flexShrink: 0 }}
                        disabled={!selectedPid}
                        onClick={() => {
                          if (!selectedPid) return;
                          setTrainingSlot(slot.slotIndex, selectedPid, selectedFocus);
                        }}
                      >
                        적용
                      </button>
                    </div>
                    {preview && <TrainingTargets player={preview} focus={selectedFocus} />}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Breakthrough Log Card */}
          <div className="panel">
            <div className="panel-header">
              <h2 className="panel-title">
                <Sparkles size={16} color="#4ade80" />
                최근 육성 돌파 기록 ({activeDev.recentBreakthroughs.length})
              </h2>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeDev.recentBreakthroughs.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '6px 2px' }}>
                  아직 완료된 집중 훈련 돌파가 없습니다. 일정을 진행(+7일 / 다음 경기)하면 훈련 게이지가 100%에 도달해 능력치가 영구 상승합니다.
                </div>
              ) : (
                activeDev.recentBreakthroughs.map((b) => (
                  <div
                    key={b.id}
                    style={{
                      padding: '9px 11px',
                      borderRadius: 8,
                      background: 'rgba(74, 222, 128, 0.08)',
                      border: '1px solid rgba(74, 222, 128, 0.25)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 10,
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: 13, color: '#4ade80' }}>
                        <Award size={12} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                        {b.playerName}
                      </strong>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {b.summary}
                      </div>
                    </div>
                    <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {b.date}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: G-League Affiliate Roster & Call-Up / Send-Down Manager (§19 / §33) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Assigned G-League Squad */}
          <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Activity size={16} color="#38bdf8" />
                {activeDev.affiliateName} 파견 명단 ({gLeaguePlayers.length}명)
              </h2>
              <span className="badge badge-sky">G-League Adj. (0.6×)</span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {gLeaguePlayers.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '10px 4px', lineHeight: 1.55 }}>
                  현재 <strong>{activeDev.affiliateName}</strong>에 파견된 선수가 없습니다.
                  <br />
                  파견 중에는 집중 훈련이 15% 빨라집니다. 10월 25일부터 3월 29일까지 산하팀 경기를 치르고 마지막 경기 뒤 자동으로 복귀합니다.
                </div>
              ) : (
                gLeaguePlayers.map((p) => {
                  const gs = p.gLeagueStats;
                  return (
                    <div key={p.id} className="dev-gleague-row assigned">
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
                          <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                          <button
                            className="player-link"
                            style={{ fontWeight: 700, fontSize: 13.5 }}
                            onClick={() => openPlayerProfile(p.id)}
                          >
                            {p.name}
                          </button>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {p.pos} · {p.age}세
                          </span>
                          {p.isTwoWay && <span className="badge badge-sky" style={{ fontSize: 9.5 }}>TW</span>}
                        </div>
                        <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 5 }}>
                          {gs && gs.gp > 0 ? (
                            <>
                              {gs.gp}경기 · {gs.mpg?gs.mpg+'분 · ':''}<strong>{gs.ppg}</strong> PTS · {gs.rpg} REB · {gs.apg} AST · FG {gs.fgPct}%{' '}
                              <span className="badge badge-amber" style={{ fontSize: 10, marginLeft: 4 }}>
                                NBA 환산 {gs.nbaAdjPpg} PPG
                              </span>
                            </>
                          ) : (
                            '산하 G-리그 합류 완료 · 일정 진행 시 G-리그 실전 기록 집계'
                          )}
                        </div>
                      </div>
                      <button
                        id={`btn-recall-${p.id}`}
                        className="btn btn-sm btn-primary"
                        style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                        disabled={!!paused}
                        title={paused}
                        onClick={() => recallFromGLeague(p.id)}
                      >
                        <ArrowUpCircle size={13} />
                        1군 콜업
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* 1st-Team Roster Send-Down Picker */}
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Users size={16} color="#a78bfa" />
                1군 로스터 파견 관리 ({eligibleSendDown.length}명)
              </h2>
              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                투웨이 · 정규 0~2년 · 동의한 복귀전
              </span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 440, overflowY: 'auto' }}>
              {eligibleSendDown.map((p) => {
                const check = canAssignToGLeague(team, p, currentDate);
                const years=assignmentService(p);
                const reason=paused ?? check.reason;
                const rehab=rehabDecision(p,currentDate)?.consent;
                const adaptLeft = p.gLeagueAdaptationGames ?? 0;
                const adaptPct = Math.round((1 - getGLeagueAdaptationMultiplier(p)) * 100);
                return (
                  <div key={p.id} className="dev-gleague-row" data-contract={p.isTwoWay?'twoWay':'standard'}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`} style={{ flexShrink: 0 }}>
                        {p.ovr}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="player-link"
                            style={{ fontWeight: 700, fontSize: 13 }}
                            onClick={() => openPlayerProfile(p.id)}
                          >
                            {p.name}
                          </button>
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {p.pos} · {p.age}세
                          </span>
                          {p.isTwoWay && <span className="badge badge-sky" style={{ fontSize: 9.5 }}>TW</span>}
                          {adaptLeft > 0 && (
                            <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                              NBA 적응 {adaptLeft}경기 (-{adaptPct}%)
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                          {p.isTwoWay?'투웨이':'정규 계약'} · {years==null?'인정 경력 미확인':'인정 경력 '+years+'년'} · {p.gLeagueStats?.gp?'G리그 '+p.gLeagueStats.gp+'경기':'G리그 출전 전'}
                        </div>
                        {reason && <div style={{color:'#dfc387',fontSize:11.5,marginTop:4,lineHeight:1.6}}>{reason}</div>}
                      </div>
                    </div>

                    <button
                      id={`btn-send-gl-${p.id}`}
                      className="btn btn-sm"
                      disabled={!!reason || !check.allowed}
                      title={reason ?? `${activeDev.affiliateName} 파견`}
                      style={{ flexShrink: 0, whiteSpace: 'nowrap', height: 28, fontSize: 11.5 }}
                      onClick={() => sendPlayerToGLeague(p.id)}
                    >
                      <ArrowDownCircle size={12} />
                      {check.allowed && !reason ? (rehab?'복귀전 1경기':'G리그 파견') : '파견 불가'}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Rules §33 Reality Info Footer */}
          <div
            style={{
              padding: '10px 13px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(56, 189, 248, 0.08)',
              border: '1px solid rgba(56, 189, 248, 0.25)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 9,
              fontSize: 11.5,
              color: 'var(--text-secondary)',
              lineHeight: 1.5,
            }}
          >
            <Info size={15} color="#38bdf8" style={{ flexShrink: 0, marginTop: 1 }} />
            <span>
              <strong style={{ color: '#38bdf8' }}>게임 내 보정</strong>　산하팀 득점에는 수비 강도 차이를 반영해{' '}
              <strong>0.6배(G-League Adj.)</strong>로 NBA 환산 표기됩니다. 1군 콜업 시 첫 3경기 동안 적응 보정(-15% → -10% → -5%)이 경기 엔진에 실시간 반영됩니다.
            </span>
            <TrendingUp size={15} color="#4ade80" style={{ flexShrink: 0, marginTop: 1 }} />
          </div>
        </div>
      </div>
    </div>
  );
}
