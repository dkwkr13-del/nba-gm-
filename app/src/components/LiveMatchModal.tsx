import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Crosshair,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  Shield,
  SkipForward,
  Sliders,
  Timer,
  X,
} from 'lucide-react';
import { formatGameClock, formatQuarterLabel } from '../engine/liveMatchEngine';
import {
  PLAYOFF_ADJUSTMENTS,
  PLAYOFF_STAR_COVERAGES,
  computeSeriesAdjustmentModifiers,
  getPlayoffAdjustmentMeta,
  getPlayoffStarCoverageMeta,
} from '../engine/playoffTacticsEngine';
import {
  DEFENSIVE_SCHEMES,
  HALFTIME_ADJUSTMENT_OPTIONS,
  OFFENSIVE_SCHEMES,
  evaluateSchemeMatchup,
} from '../engine/tacticsMatchupEngine';
import { useGameStore } from '../store/gameStore';
import type { LiveFoulStrategy, TeamTactics } from '../types/game';
import { LiveTacticalCourt } from './LiveTacticalCourt';

const OFFENSE_BTNS = OFFENSIVE_SCHEMES.map((s) => ({ id: s.id, label: s.shortName }));
const DEFENSE_BTNS = DEFENSIVE_SCHEMES.map((s) => ({ id: s.id, label: s.shortName }));

const PACE_BTNS: { id: TeamTactics['pace']; label: string }[] = [
  { id: 'slow', label: '느림' },
  { id: 'normal', label: '보통' },
  { id: 'fast', label: '빠름' },
];

const FOUL_STRATEGIES: { id: LiveFoulStrategy; label: string; hint: string }[] = [
  { id: 'normal', label: '일반 운영', hint: '표준 경기 운영' },
  { id: 'protect_lead', label: '리드 지키기', hint: '공격 시간 소모 ↑ · 턴오버 ↓' },
  { id: 'clutch_hero', label: '1옵션 클러치', hint: '지정 에이스 볼 집중' },
  { id: 'intentional_foul', label: '고의 파울', hint: '즉시 파울로 시계 정지' },
];

export function LiveMatchModal() {
  const {
    teams,
    liveMatch,
    stepLiveMatch,
    simLiveQuarter,
    finishLiveMatchFast,
    callUserLiveTimeout,
    subUserLivePlayer,
    autoSubUserLive,
    updateLiveCoaching,
    applyLiveHalftimeChoice,
    resumeLiveMatch,
    commitLiveMatchResult,
    abortLiveMatch,
  } = useGameStore();

  const [autoPlay, setAutoPlay] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(480); // 1x=850, 2x=480, 4x=200
  const [pbpQuarterFilter, setPbpQuarterFilter] = useState<'all' | number>('all');
  const [selectedOutId, setSelectedOutId] = useState<string | null>(null);

  const isStreaming = Boolean(autoPlay && liveMatch && liveMatch.status === 'playing');

  useEffect(() => {
    if (!isStreaming) return;
    const timer = window.setInterval(() => {
      stepLiveMatch(1);
    }, speedMs);
    return () => window.clearInterval(timer);
  }, [isStreaming, speedMs, stepLiveMatch]);

  const homeTeam = useMemo(
    () => (liveMatch ? teams.find((t) => t.id === liveMatch.homeTeamId) ?? null : null),
    [teams, liveMatch]
  );
  const awayTeam = useMemo(
    () => (liveMatch ? teams.find((t) => t.id === liveMatch.awayTeamId) ?? null : null),
    [teams, liveMatch]
  );

  if (!liveMatch || !homeTeam || !awayTeam) return null;

  const userIsHome = liveMatch.userTeamId === liveMatch.homeTeamId;
  const userTeamObj = userIsHome ? homeTeam : awayTeam;
  const oppTeamObj = userIsHome ? awayTeam : homeTeam;
  const userTactics = userIsHome ? liveMatch.homeTactics : liveMatch.awayTactics;
  const oppTactics = userIsHome ? liveMatch.awayTactics : liveMatch.homeTactics;
  const userSchemeMatchup = evaluateSchemeMatchup(userTactics.offense, oppTactics.defense);
  const userPlayers = userIsHome ? liveMatch.homePlayers : liveMatch.awayPlayers;
  const oppPlayers = userIsHome ? liveMatch.awayPlayers : liveMatch.homePlayers;
  const userTimeoutsLeft = userIsHome ? liveMatch.homeTimeoutsLeft : liveMatch.awayTimeoutsLeft;

  const onCourtUser = userPlayers.filter((p) => p.onCourt);
  const benchUser = userPlayers.filter((p) => !p.onCourt);

  const liveAdjId = liveMatch.userCoaching.liveAdjustment ?? 'balanced_default';
  const aiAdjId = liveMatch.userCoaching.aiAdjustment ?? 'balanced_default';
  const liveMatchupEval = computeSeriesAdjustmentModifiers(
    userTeamObj,
    oppTeamObj,
    liveAdjId,
    aiAdjId
  );
  const aiAdjMeta = getPlayoffAdjustmentMeta(aiAdjId);

  const latestProbHome =
    liveMatch.winProbTimeline[liveMatch.winProbTimeline.length - 1]?.homePct ?? 50;
  const latestProbAway = 100 - latestProbHome;

  const filteredPlays =
    pbpQuarterFilter === 'all'
      ? liveMatch.plays
      : liveMatch.plays.filter((p) => p.quarter === pbpQuarterFilter);

  const sumShooting = (roster: typeof userPlayers) => {
    const fgm = roster.reduce((a, p) => a + p.fgm, 0);
    const fga = roster.reduce((a, p) => a + p.fga, 0);
    const tpm = roster.reduce((a, p) => a + p.tpm, 0);
    const tpa = roster.reduce((a, p) => a + p.tpa, 0);
    return {
      fg: fga > 0 ? `${fgm}/${fga} (${Math.round((fgm / fga) * 100)}%)` : '0/0',
      tp: tpa > 0 ? `${tpm}/${tpa} (${Math.round((tpm / tpa) * 100)}%)` : '0/0',
    };
  };
  const homeShoot = sumShooting(liveMatch.homePlayers);
  const awayShoot = sumShooting(liveMatch.awayPlayers);

  // Build SVG Win Probability polyline points
  const wpPoints = liveMatch.winProbTimeline;
  const wpPolyline = wpPoints
    .map((pt, idx) => {
      const x = wpPoints.length <= 1 ? 0 : (idx / (wpPoints.length - 1)) * 316 + 2;
      const y = 104 - (pt.homePct / 100) * 96;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const wpArea =
    wpPoints.length >= 2
      ? `2,56 ${wpPolyline} 318,56`
      : '2,56 318,56';

  const qCount = Math.max(4, liveMatch.homeQuarters.length, liveMatch.awayQuarters.length);
  const qIndices = Array.from({ length: qCount }, (_, i) => i);

  const handleTogglePlay = () => {
    if (liveMatch.status === 'finished') return;
    if (liveMatch.status === 'timeout' || liveMatch.status === 'quarter_break') {
      resumeLiveMatch();
      setAutoPlay(true);
      return;
    }
    setAutoPlay((prev) => !prev);
  };

  const handleTimeout = () => {
    setAutoPlay(false);
    callUserLiveTimeout();
  };

  const handleBenchClick = (benchId: string) => {
    if (!selectedOutId) return;
    subUserLivePlayer(selectedOutId, benchId);
    setSelectedOutId(null);
  };

  const topHome = [...liveMatch.homePlayers].sort((a, b) => b.pts - a.pts)[0];
  const topAway = [...liveMatch.awayPlayers].sort((a, b) => b.pts - a.pts)[0];

  return (
    <div className="modal-backdrop live-modal-backdrop" role="dialog" aria-modal="true">
      <div className="live-modal-card">
        {/* ================= TOP BROADCAST SCOREBOARD ================= */}
        <div className="live-scoreboard-header">
          {/* Away Team */}
          <div className="live-team-side">
            <div
              className="team-monogram"
              style={{ width: 46, height: 46, fontSize: 18, background: awayTeam.colors.primary }}
            >
              {awayTeam.abbr}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span className="font-display" style={{ fontSize: 20, fontWeight: 800 }}>
                  {awayTeam.abbr}
                </span>
                {!userIsHome && <span className="badge badge-sky">MY</span>}
                {liveMatch.possessionTeamId === awayTeam.id && liveMatch.status !== 'finished' && (
                  <span className="live-poss-dot" title="공격권" />
                )}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                파울 {liveMatch.awayTeamFouls}
                {liveMatch.awayTeamFouls >= 5 ? ' (보너스)' : ''} · FG {awayShoot.fg}
              </div>
              <div className="live-to-dots" aria-label="원정 작전타임">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className={`live-to-dot ${i < liveMatch.awayTimeoutsLeft ? 'active' : ''}`} />
                ))}
              </div>
            </div>
            <div
              className="font-mono live-big-score"
              style={{ color: liveMatch.awayScore >= liveMatch.homeScore ? '#fdb927' : 'var(--text-primary)' }}
            >
              {liveMatch.awayScore}
            </div>
          </div>

          {/* Center Clock, Quarter & Quarter Table */}
          <div className="live-center-clock">
            <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
              <span className={`badge ${liveMatch.status === 'finished' ? 'badge-green' : liveMatch.status === 'timeout' ? 'badge-amber' : 'event-badge-xmas'}`}>
                {liveMatch.status === 'finished'
                  ? 'FINAL'
                  : liveMatch.status === 'timeout'
                    ? '작전타임 중'
                    : liveMatch.status === 'quarter_break'
                      ? '쿼터 휴식'
                      : '● LIVE'}
              </span>
              {liveMatch.eventLabel && (
                <span className="badge event-badge-cup">{liveMatch.eventLabel}</span>
              )}
              {liveMatch.altitudeContext?.isHighAltitude && (
                <span className="badge badge-amber" title={liveMatch.altitudeContext.note}>
                  🏔️ {liveMatch.altitudeContext.city} 고지대 {liveMatch.altitudeContext.elevationM.toLocaleString()}m
                </span>
              )}
              {liveMatch.garbageTimeActive && (
                <span className="badge badge-red">🧹 가비지타임</span>
              )}
              <span
                className={`badge ${
                  userSchemeMatchup.verdict === 'advantage'
                    ? 'badge-green'
                    : userSchemeMatchup.verdict === 'disadvantage'
                      ? 'badge-red'
                      : 'badge-muted'
                } font-mono`}
                title={userSchemeMatchup.reason}
              >
                7×6 상성 {userSchemeMatchup.pctDelta > 0 ? `+${userSchemeMatchup.pctDelta}%` : `${userSchemeMatchup.pctDelta}%`}
              </span>
              {liveMatch.userCoaching.momentumBoost > 0 && (
                <span className="badge badge-green">🔥 작전 집중 버프 ({liveMatch.userCoaching.momentumBoost})</span>
              )}
            </div>

            <div className="font-mono" style={{ fontSize: 24, fontWeight: 800, letterSpacing: '0.04em' }}>
              {formatQuarterLabel(liveMatch.quarter)} · {formatGameClock(liveMatch.clockSec)}
            </div>

            <table className="live-quarter-table font-mono">
              <thead>
                <tr>
                  <th>팀</th>
                  {qIndices.map((q) => (
                    <th key={q}>{formatQuarterLabel(q + 1)}</th>
                  ))}
                  <th>T</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>{awayTeam.abbr}</td>
                  {qIndices.map((q) => (
                    <td key={q}>{liveMatch.awayQuarters[q] ?? 0}</td>
                  ))}
                  <td style={{ color: '#fdb927', fontWeight: 800 }}>{liveMatch.awayScore}</td>
                </tr>
                <tr>
                  <td>{homeTeam.abbr}</td>
                  {qIndices.map((q) => (
                    <td key={q}>{liveMatch.homeQuarters[q] ?? 0}</td>
                  ))}
                  <td style={{ color: '#fdb927', fontWeight: 800 }}>{liveMatch.homeScore}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Home Team */}
          <div className="live-team-side" style={{ justifyContent: 'flex-end' }}>
            <div
              className="font-mono live-big-score"
              style={{ color: liveMatch.homeScore >= liveMatch.awayScore ? '#fdb927' : 'var(--text-primary)' }}
            >
              {liveMatch.homeScore}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                {liveMatch.possessionTeamId === homeTeam.id && liveMatch.status !== 'finished' && (
                  <span className="live-poss-dot" title="공격권" />
                )}
                {userIsHome && <span className="badge badge-sky">MY</span>}
                <span className="font-display" style={{ fontSize: 20, fontWeight: 800 }}>
                  {homeTeam.abbr}
                </span>
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                FG {homeShoot.fg} · 파울 {liveMatch.homeTeamFouls}
                {liveMatch.homeTeamFouls >= 5 ? ' (보너스)' : ''}
              </div>
              <div className="live-to-dots" style={{ justifyContent: 'flex-end' }} aria-label="홈 작전타임">
                {Array.from({ length: 7 }, (_, i) => (
                  <span key={i} className={`live-to-dot ${i < liveMatch.homeTimeoutsLeft ? 'active' : ''}`} />
                ))}
              </div>
            </div>
            <div
              className="team-monogram"
              style={{ width: 46, height: 46, fontSize: 18, background: homeTeam.colors.primary }}
            >
              {homeTeam.abbr}
            </div>
          </div>
        </div>

        {/* ================= PLAYBACK & TIMEOUT CONTROL BAR ================= */}
        <div className="live-controls-bar">
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            {liveMatch.status !== 'finished' ? (
              <>
                <button
                  id="btn-live-play-toggle"
                  className={`btn btn-sm ${isStreaming ? 'btn-sky' : 'btn-primary'}`}
                  onClick={handleTogglePlay}
                >
                  {isStreaming ? <Pause size={13} /> : <Play size={13} />}
                  {isStreaming
                    ? '일시정지'
                    : liveMatch.status === 'timeout'
                      ? '작전타임 종료 · 재개'
                      : liveMatch.status === 'quarter_break'
                        ? `${formatQuarterLabel(liveMatch.quarter)} 시작`
                        : '실시간 자동 중계'}
                </button>

                <div style={{ display: 'inline-flex', gap: 3 }}>
                  {(
                    [
                      [850, '1x'],
                      [420, '2x'],
                      [160, '4x'],
                    ] as const
                  ).map(([ms, lbl]) => (
                    <button
                      key={ms}
                      className={`btn btn-sm ${speedMs === ms ? 'btn-sky' : ''}`}
                      style={{ padding: '4px 8px' }}
                      onClick={() => setSpeedMs(ms)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>

                <button
                  id="btn-live-step"
                  className="btn btn-sm"
                  onClick={() => {
                    setAutoPlay(false);
                    stepLiveMatch(1);
                  }}
                >
                  <SkipForward size={13} />
                  +1 포제션
                </button>
                <button
                  id="btn-live-quarter"
                  className="btn btn-sm"
                  onClick={() => {
                    setAutoPlay(false);
                    simLiveQuarter();
                  }}
                >
                  <FastForward size={13} />
                  쿼터 끝까지
                </button>
                <button
                  id="btn-live-finish"
                  className="btn btn-sm"
                  onClick={() => {
                    setAutoPlay(false);
                    finishLiveMatchFast();
                  }}
                >
                  경기 끝까지
                </button>
              </>
            ) : (
              <button
                id="btn-live-commit"
                className="btn btn-primary"
                onClick={commitLiveMatchResult}
              >
                <CheckCircle2 size={15} />
                공식 결과 확정 & 박스스코어 저장 ({awayTeam.abbr} {liveMatch.awayScore} - {liveMatch.homeScore} {homeTeam.abbr})
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {liveMatch.status !== 'finished' && (
              <button
                id="btn-live-timeout"
                className="btn btn-sm"
                style={{
                  borderColor: 'rgba(253, 185, 39, 0.65)',
                  background: 'rgba(253, 185, 39, 0.16)',
                  color: '#fdb927',
                  fontWeight: 700,
                }}
                disabled={userTimeoutsLeft <= 0}
                onClick={handleTimeout}
              >
                <Timer size={13} />
                작전타임 호출 ({userTimeoutsLeft}회 남음)
              </button>
            )}

            {liveMatch.status !== 'finished' && (
              <button
                id="btn-live-abort"
                className="btn btn-sm"
                onClick={() => {
                  setAutoPlay(false);
                  abortLiveMatch();
                }}
              >
                <X size={13} />
                닫기
              </button>
            )}
          </div>
        </div>

        {/* ================= MAIN 3-COLUMN STUDIO BODY ================= */}
        <div className="live-studio-grid">
          {/* COLUMN 1: LIVE PLAY-BY-PLAY FEED */}
          <div className="live-col-panel">
            <div className="live-col-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                <Activity size={14} color="#38bdf8" />
                실시간 중계 피드 ({liveMatch.plays.length})
              </span>
              <div style={{ display: 'flex', gap: 3 }}>
                {(['all', 1, 2, 3, 4] as const).map((q) => (
                  <button
                    key={String(q)}
                    className={`btn btn-sm ${pbpQuarterFilter === q ? 'btn-primary' : ''}`}
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => setPbpQuarterFilter(q)}
                  >
                    {q === 'all' ? '전체' : `Q${q}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="live-pbp-feed">
              {filteredPlays.slice(0, 90).map((evt) => {
                const isUserEvt = evt.teamId === liveMatch.userTeamId;
                return (
                  <div
                    key={evt.id}
                    className={`live-pbp-item pbp-${evt.type} ${evt.highlight ? 'pbp-highlight' : ''}`}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                          {formatQuarterLabel(evt.quarter)} {evt.clock}
                        </span>
                        <span
                          className={`badge ${isUserEvt ? 'badge-sky' : 'badge-muted'}`}
                          style={{ fontSize: 9.5, padding: '1px 5px' }}
                        >
                          {evt.teamId}
                        </span>
                      </div>
                      <span className="font-mono" style={{ fontSize: 11, fontWeight: 700, color: '#fdb927' }}>
                        {awayTeam.abbr} {evt.awayScore} - {evt.homeScore} {homeTeam.abbr}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, lineHeight: 1.4, color: 'var(--text-primary)' }}>{evt.text}</div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* COLUMN 2: 2D TACTICAL HALF-COURT + WIN PROBABILITY GRAPH */}
          <div className="live-col-panel">
            <LiveTacticalCourt liveMatch={liveMatch} homeTeam={homeTeam} awayTeam={awayTeam} />

            {/* Win Probability Section */}
            <div className="live-wp-box">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-primary)' }}>
                  실시간 승리 확률 (Win Probability)
                </span>
                <div className="font-mono" style={{ fontSize: 12, fontWeight: 700 }}>
                  <span style={{ color: '#fb7185' }}>{awayTeam.abbr} {latestProbAway}%</span>
                  <span style={{ color: 'var(--text-muted)', margin: '0 6px' }}>|</span>
                  <span style={{ color: '#38bdf8' }}>{homeTeam.abbr} {latestProbHome}%</span>
                </div>
              </div>

              <svg viewBox="0 0 320 112" className="live-wp-svg" aria-label="실시간 승리 확률 그래프">
                <rect x="0" y="0" width="320" height="112" rx="6" fill="#0b1220" />
                <line x1="0" y1="56" x2="320" y2="56" stroke="#334155" strokeWidth="1" strokeDasharray="4 3" />
                <text x="6" y="14" fill="#38bdf8" fontSize="9" fontWeight="700">{homeTeam.abbr} 100%</text>
                <text x="6" y="106" fill="#fb7185" fontSize="9" fontWeight="700">{awayTeam.abbr} 100%</text>
                <polygon points={wpArea} fill="rgba(56, 189, 248, 0.14)" />
                {wpPoints.length >= 2 && (
                  <polyline
                    fill="none"
                    stroke="#38bdf8"
                    strokeWidth="2.2"
                    strokeLinejoin="round"
                    points={wpPolyline}
                  />
                )}
              </svg>

              {/* Top Scorers Quick Strip */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 10 }}>
                <div className="live-leader-pill">
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{awayTeam.abbr} 최다 득점</span>
                  <div style={{ fontWeight: 700, fontSize: 12 }}>
                    {topAway?.name ?? '-'} ({topAway?.pts ?? 0}점 · {topAway?.reb ?? 0}리바 · {topAway?.ast ?? 0}어시)
                  </div>
                </div>
                <div className="live-leader-pill">
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{homeTeam.abbr} 최다 득점</span>
                  <div style={{ fontWeight: 700, fontSize: 12 }}>
                    {topHome?.name ?? '-'} ({topHome?.pts ?? 0}점 · {topHome?.reb ?? 0}리바 · {topHome?.ast ?? 0}어시)
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* COLUMN 3: TIMEOUT COACHING DESK & LIVE SUBSTITUTIONS */}
          <div className="live-col-panel">
            <div className="live-col-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                <Sliders size={14} color="#e8174b" />
                벤치 코칭 & 작전타임 지시 ({liveMatch.userTeamId})
              </span>
              {liveMatch.status === 'timeout' && (
                <span className="badge badge-amber">작전타임 활성</span>
              )}
            </div>

            <div className="live-coaching-scroll">
              {/* Phase 15: Live Playoff Tactical Adjustments & Double-Team / Matchup Board */}
              <div className="live-coach-block" id="live-tactical-board-controls">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <span className="live-coach-label" style={{ marginBottom: 0 }}>
                    <Crosshair size={11} color="#fdb927" /> 실시간 작전 보드 · 더블팀 &amp; 매치업
                  </span>
                  {liveMatch.isPlayoff && (
                    <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                      상대 AI: {aiAdjMeta.shortTitle}
                    </span>
                  )}
                </div>

                {/* 5 Real-Time Tactical Adjustments */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, marginBottom: 6 }}>
                  {PLAYOFF_ADJUSTMENTS.map((adj) => {
                    const active = liveAdjId === adj.id;
                    return (
                      <button
                        key={adj.id}
                        id={`btn-live-adj-${adj.id}`}
                        type="button"
                        className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                        style={{
                          justifyContent: 'space-between',
                          fontSize: 10.5,
                          padding: '4px 7px',
                          gridColumn: adj.id === 'balanced_default' ? '1 / -1' : undefined,
                          borderColor: active ? adj.color : undefined,
                        }}
                        title={`${adj.description} | 리스크: ${adj.riskNote}`}
                        onClick={() => updateLiveCoaching({ liveAdjustment: adj.id })}
                      >
                        <span style={{ fontWeight: 700 }}>{adj.shortTitle}</span>
                        <span style={{ fontSize: 9.5, opacity: 0.8 }}>{adj.tag}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Matchup Evaluation Note */}
                <div
                  style={{
                    fontSize: 10.5,
                    color:
                      liveMatchupEval.offDelta + liveMatchupEval.defDelta > 0.5
                        ? '#4ade80'
                        : liveMatchupEval.offDelta + liveMatchupEval.defDelta < -0.5
                          ? '#fb7185'
                          : 'var(--text-secondary)',
                    background: 'rgba(15, 23, 42, 0.65)',
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 6,
                    padding: '4px 7px',
                    marginBottom: 7,
                  }}
                >
                  📊 상성 분석: <strong>{liveMatchupEval.matchupNote}</strong>
                  {liveMatchupEval.offDelta !== 0 || liveMatchupEval.defDelta !== 0
                    ? ` (공격 ${liveMatchupEval.offDelta >= 0 ? '+' : ''}${liveMatchupEval.offDelta.toFixed(1)} · 수비 ${liveMatchupEval.defDelta >= 0 ? '+' : ''}${liveMatchupEval.defDelta.toFixed(1)})`
                    : ''}
                </div>

                {/* Double-Team Target & Dedicated Defender */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 5 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 10.5, color: '#fb7185', fontWeight: 700, whiteSpace: 'nowrap', width: 66 }}>
                      2x 더블팀:
                    </span>
                    <select
                      id="select-live-double-team"
                      className="scouting-select"
                      style={{ flex: 1, fontSize: 11 }}
                      value={liveMatch.userCoaching.doubleTeamTargetId ?? ''}
                      onChange={(e) =>
                        updateLiveCoaching({ doubleTeamTargetId: e.target.value || null })
                      }
                    >
                      <option value="">더블팀 없음 (표준 수비)</option>
                      {[...oppPlayers]
                        .sort((a, b) => b.pts - a.pts || b.ovr - a.ovr)
                        .map((p) => (
                          <option key={p.playerId} value={p.playerId}>
                            {p.name} ({p.pos} · {p.pts}점 · OVR {p.ovr}{p.onCourt ? ' · 코트' : ''})
                          </option>
                        ))}
                    </select>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 10.5, color: '#fdb927', fontWeight: 700, whiteSpace: 'nowrap', width: 66 }}>
                      전담 수비수:
                    </span>
                    <select
                      id="select-live-matchup-def"
                      className="scouting-select"
                      style={{ flex: 1, fontSize: 11 }}
                      value={liveMatch.userCoaching.matchupDefenderId ?? ''}
                      onChange={(e) =>
                        updateLiveCoaching({ matchupDefenderId: e.target.value || null })
                      }
                    >
                      <option value="">자동 포지션 매치업</option>
                      {[...userPlayers]
                        .sort((a, b) => b.ratings.def - a.ratings.def)
                        .map((p) => (
                          <option key={p.playerId} value={p.playerId}>
                            {p.name} ({p.pos} · DEF {p.ratings.def} · 체력 {Math.round(p.stamina)}%)
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                {/* Phase 36-C: Playoff War Room ↔ Live Match Bidirectional Tactical Sync */}
                <div
                  id="live-playoff-warroom-sync"
                  style={{
                    marginTop: 8,
                    paddingTop: 7,
                    borderTop: '1px dashed rgba(56,189,248,0.28)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 5,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span style={{ fontSize: 10.5, fontWeight: 800, color: '#38bdf8' }}>
                      ⚔️ 워룸 실시간 수비 · 스몰볼 연동
                    </span>
                    <span className="badge badge-sky" style={{ fontSize: 9 }}>
                      {liveMatch.isPlayoff
                        ? `모멘텀 ${(liveMatch.userCoaching.seriesMomentum ?? 0) >= 0 ? '+' : ''}${liveMatch.userCoaching.seriesMomentum ?? 0} · 피로 ${Math.round(liveMatch.userCoaching.userSeriesFatigue ?? 0)}%`
                        : getPlayoffStarCoverageMeta(liveMatch.userCoaching.starCoverage).shortTitle}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                    {PLAYOFF_STAR_COVERAGES.map((cov) => {
                      const active = (liveMatch.userCoaching.starCoverage ?? 'balanced') === cov.id;
                      return (
                        <button
                          key={cov.id}
                          id={`btn-live-cov-${cov.id}`}
                          type="button"
                          className={`btn btn-sm ${active ? 'btn-primary' : ''}`}
                          style={{
                            justifyContent: 'space-between',
                            fontSize: 10,
                            padding: '4px 6px',
                            borderColor: active ? cov.color : undefined,
                            background: active ? `${cov.color}24` : undefined,
                          }}
                          title={cov.description}
                          onClick={() => updateLiveCoaching({ starCoverage: cov.id })}
                        >
                          <span style={{ fontWeight: 700 }}>{cov.shortTitle}</span>
                          <span style={{ fontSize: 9, opacity: 0.8 }}>{cov.tag}</span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    id="btn-live-smallball"
                    type="button"
                    className={`btn btn-sm ${liveMatch.userCoaching.smallBallClutch ? 'btn-amber' : ''}`}
                    style={{
                      justifyContent: 'space-between',
                      fontSize: 10.5,
                      padding: '5px 8px',
                      borderColor: liveMatch.userCoaching.smallBallClutch ? '#fdb927' : undefined,
                    }}
                    onClick={() =>
                      updateLiveCoaching({
                        smallBallClutch: !liveMatch.userCoaching.smallBallClutch,
                      })
                    }
                  >
                    <span style={{ fontWeight: 800 }}>
                      ⚡ 스몰볼 클러치 5-Out (3점·템포↑ / 림 주의)
                    </span>
                    <span
                      className={`badge ${liveMatch.userCoaching.smallBallClutch ? 'badge-amber' : 'badge-muted'}`}
                      style={{ fontSize: 9.5 }}
                    >
                      {liveMatch.userCoaching.smallBallClutch ? 'ON' : 'OFF'}
                    </span>
                  </button>

                  {liveMatch.userCoaching.briefingNote && (
                    <div
                      style={{
                        fontSize: 10,
                        color: '#6ee7b7',
                        background: 'rgba(16,185,129,0.12)',
                        border: '1px solid rgba(52,211,153,0.35)',
                        borderRadius: 6,
                        padding: '4px 7px',
                      }}
                    >
                      🗣️ 라커룸 브리핑 적용: {liveMatch.userCoaching.briefingNote} (공격 +
                      {(liveMatch.userCoaching.warRoomOffBonus ?? 0).toFixed(1)} · 수비 +
                      {(liveMatch.userCoaching.warRoomDefBonus ?? 0).toFixed(1)})
                    </div>
                  )}
                </div>
              </div>

              {/* Phase 31: Interactive Halftime Tactical Adjustment Panel */}
              {liveMatch.halftimeAdjustment?.available && (
                <div
                  id="live-halftime-adjustment-panel"
                  className="live-coach-block"
                  style={{
                    borderColor: liveMatch.halftimeAdjustment.userApplied
                      ? 'rgba(74, 222, 128, 0.45)'
                      : 'rgba(253, 185, 39, 0.6)',
                    background: 'rgba(253, 185, 39, 0.08)',
                  }}
                >
                  <div className="live-coach-label" style={{ color: '#fde68a', justifyContent: 'space-between' }}>
                    <span>🧠 하프타임 전술 조정 (3~4Q 반영)</span>
                    <span className={`badge ${liveMatch.halftimeAdjustment.userApplied ? 'badge-green' : 'badge-amber'}`} style={{ fontSize: 9.5 }}>
                      {liveMatch.halftimeAdjustment.userApplied ? '적용 완료' : '선택 가능'}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4 }}>
                    {HALFTIME_ADJUSTMENT_OPTIONS.map((opt) => {
                      const chosen = liveMatch.halftimeAdjustment?.userChoiceId === opt.id;
                      return (
                        <button
                          key={opt.id}
                          id={`btn-live-halftime-${opt.id}`}
                          type="button"
                          className={`btn btn-sm ${chosen ? 'btn-primary' : ''}`}
                          disabled={Boolean(liveMatch.halftimeAdjustment?.userApplied) || liveMatch.status === 'finished'}
                          style={{
                            flexDirection: 'column',
                            alignItems: 'flex-start',
                            gap: 1,
                            padding: '5px 7px',
                            fontSize: 10.5,
                          }}
                          title={opt.description}
                          onClick={() => applyLiveHalftimeChoice(opt.id)}
                        >
                          <span style={{ fontWeight: 700 }}>{opt.shortTitle}</span>
                          <span style={{ fontSize: 9, opacity: 0.82 }}>{opt.effectBadge}</span>
                        </button>
                      );
                    })}
                  </div>
                  {liveMatch.halftimeAdjustment.userNote && (
                    <div style={{ fontSize: 10.5, color: '#86efac', marginTop: 5 }}>
                      {liveMatch.halftimeAdjustment.userNote}
                    </div>
                  )}
                  {liveMatch.halftimeAdjustment.aiNote && (
                    <div style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                      상대 감독: {liveMatch.halftimeAdjustment.aiNote}
                    </div>
                  )}
                </div>
              )}

              {/* Tactical Quick Switches (7 Offense + 6 Defense) */}
              <div className="live-coach-block">
                <div className="live-coach-label" style={{ justifyContent: 'space-between' }}>
                  <span>공격 7종 · 수비 6종 · 템포 실시간 변경</span>
                  <span className="font-mono" style={{ fontSize: 10, color: userSchemeMatchup.verdict === 'advantage' ? '#4ade80' : userSchemeMatchup.verdict === 'disadvantage' ? '#fb7185' : '#94a3b8' }}>
                    {userSchemeMatchup.pctDelta > 0 ? `+${userSchemeMatchup.pctDelta}%` : `${userSchemeMatchup.pctDelta}%`}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 6 }}>
                  {OFFENSE_BTNS.map((o) => (
                    <button
                      key={o.id}
                      id={`btn-live-off-${o.id}`}
                      className={`btn btn-sm ${userTactics.offense === o.id ? 'btn-primary' : ''}`}
                      style={{ justifyContent: 'center', fontSize: 10.5, padding: '4px 5px' }}
                      onClick={() => updateLiveCoaching({ tactics: { ...userTactics, offense: o.id } })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginBottom: 6 }}>
                  {DEFENSE_BTNS.map((d) => (
                    <button
                      key={d.id}
                      id={`btn-live-def-${d.id}`}
                      className={`btn btn-sm ${userTactics.defense === d.id ? 'btn-sky' : ''}`}
                      style={{ justifyContent: 'center', fontSize: 10.5, padding: '4px 5px' }}
                      onClick={() => updateLiveCoaching({ tactics: { ...userTactics, defense: d.id } })}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
                  {PACE_BTNS.map((p) => (
                    <button
                      key={p.id}
                      className={`btn btn-sm ${userTactics.pace === p.id ? 'btn-primary' : ''}`}
                      style={{ justifyContent: 'center', fontSize: 11, padding: '4px 6px' }}
                      onClick={() => updateLiveCoaching({ tactics: { ...userTactics, pace: p.id } })}
                    >
                      템포: {p.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Clutch & Foul Directives + Go-To Option */}
              <div className="live-coach-block">
                <div className="live-coach-label">
                  <Shield size={11} /> 클러치 · 파울 작전 & 공격 1옵션
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, marginBottom: 8 }}>
                  {FOUL_STRATEGIES.map((f) => (
                    <button
                      key={f.id}
                      id={`btn-live-foul-${f.id}`}
                      className={`btn btn-sm ${liveMatch.userCoaching.foulStrategy === f.id ? 'btn-primary' : ''}`}
                      style={{
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: 1,
                        padding: '5px 7px',
                        fontSize: 11,
                      }}
                      onClick={() => updateLiveCoaching({ foulStrategy: f.id })}
                    >
                      <span style={{ fontWeight: 700 }}>{f.label}</span>
                      <span style={{ fontSize: 9.5, opacity: 0.8 }}>{f.hint}</span>
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>공격 1옵션:</span>
                  <select
                    className="scouting-select"
                    style={{ flex: 1, fontSize: 11.5 }}
                    value={liveMatch.userCoaching.focusPlayerId ?? ''}
                    onChange={(e) => updateLiveCoaching({ focusPlayerId: e.target.value || null })}
                  >
                    <option value="">팀 밸런스 분배</option>
                    {userPlayers.map((p) => (
                      <option key={p.playerId} value={p.playerId}>
                        {p.name} ({p.pos} · {p.pts}점 · 체력 {Math.round(p.stamina)}%)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Live Substitution Controls */}
              <div className="live-coach-block">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 5, marginBottom: 6 }}>
                  <span className="live-coach-label" style={{ marginBottom: 0 }}>
                    <RefreshCw size={11} /> 실시간 라인업 교체
                  </span>
                  <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <button
                      id="btn-live-autorotate"
                      type="button"
                      className={`btn btn-sm ${liveMatch.userCoaching.autoRotate ? 'btn-sky' : ''}`}
                      style={{
                        padding: '2px 7px',
                        fontSize: 10.5,
                        borderColor: liveMatch.userCoaching.autoRotate ? 'rgba(74, 222, 128, 0.55)' : undefined,
                        color: liveMatch.userCoaching.autoRotate ? '#4ade80' : undefined,
                      }}
                      title="ON 시 체력·파울에 맞춰 감독이 자동 교체(주전 32~36분 자연 분배). 수동 교체 시 자동 OFF 전환"
                      onClick={() => updateLiveCoaching({ autoRotate: !liveMatch.userCoaching.autoRotate })}
                    >
                      감독 자동 로테이션 {liveMatch.userCoaching.autoRotate ? 'ON' : 'OFF'}
                    </button>
                    <button
                      id="btn-live-sub-best"
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => {
                        setSelectedOutId(null);
                        autoSubUserLive('best');
                      }}
                    >
                      베스트 5
                    </button>
                    <button
                      id="btn-live-sub-rest"
                      type="button"
                      className="btn btn-sm"
                      style={{ padding: '2px 7px', fontSize: 10.5 }}
                      onClick={() => {
                        setSelectedOutId(null);
                        autoSubUserLive('rested');
                      }}
                    >
                      체력 우선
                    </button>
                  </div>
                </div>

                <div style={{ fontSize: 10.5, fontWeight: 700, color: '#38bdf8', marginBottom: 4 }}>
                  코트 위 5명 (ON COURT){selectedOutId ? ' — 교체 투입할 벤치 선수를 클릭하세요' : ''}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 8 }}>
                  {onCourtUser.map((p) => {
                    const stam = Math.round(p.stamina);
                    const stamColor = stam < 42 ? '#e8174b' : stam < 68 ? '#fdb927' : '#4ade80';
                    const isSelected = selectedOutId === p.playerId;
                    return (
                      <button
                        key={p.playerId}
                        className={`live-player-row ${isSelected ? 'selected-out' : ''}`}
                        onClick={() => setSelectedOutId(isSelected ? null : p.playerId)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <span className="badge badge-sky" style={{ fontSize: 9.5, padding: '0 4px' }}>
                            {p.pos.split('/')[0]}
                          </span>
                          <span style={{ fontWeight: 700, fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.name}
                          </span>
                          {p.fouls >= 4 && (
                            <span className="badge badge-red" style={{ fontSize: 9.5, padding: '0 4px' }}>
                              {p.fouls}F
                            </span>
                          )}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                          <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                            {p.pts}P {p.reb}R {p.ast}A
                          </span>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
                            <div className="rating-bar-bg" style={{ width: 28, height: 5 }}>
                              <div className="rating-bar-fill" style={{ width: `${stam}%`, background: stamColor }} />
                            </div>
                            <span className="font-mono" style={{ fontSize: 10, color: stamColor, width: 26 }}>
                              {stam}%
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', marginBottom: 4 }}>
                  벤치 (BENCH · 휴식 중 회복)
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {benchUser.map((p) => {
                    const stam = Math.round(p.stamina);
                    const stamColor = stam < 42 ? '#e8174b' : stam < 68 ? '#fdb927' : '#4ade80';
                    const fouledOut = p.fouls >= 6;
                    return (
                      <button
                        key={p.playerId}
                        className={`live-player-row bench ${selectedOutId && !fouledOut ? 'ready-in' : ''}`}
                        disabled={!selectedOutId || fouledOut}
                        onClick={() => handleBenchClick(p.playerId)}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <span className="badge badge-muted" style={{ fontSize: 9.5, padding: '0 4px' }}>
                            {p.pos.split('/')[0]}
                          </span>
                          <span style={{ fontWeight: 600, fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {p.name}
                          </span>
                          {fouledOut && <span className="badge badge-red" style={{ fontSize: 9.5 }}>6F 퇴장</span>}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexShrink: 0 }}>
                          <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                            {p.pts}P {p.reb}R {p.ast}A
                          </span>
                          <span className="font-mono" style={{ fontSize: 10, color: stamColor, width: 28, textAlign: 'right' }}>
                            {stam}%
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Opponent On-Court Compact Preview */}
                <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--border-subtle)', fontSize: 10.5, color: 'var(--text-muted)' }}>
                  상대 코트 5인:{' '}
                  {oppPlayers
                    .filter((p) => p.onCourt)
                    .map((p) => `${p.name.split(' ').slice(-1)[0]}(${p.pts}P)`)
                    .join(' · ')}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
