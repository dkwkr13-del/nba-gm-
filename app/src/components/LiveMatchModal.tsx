import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  FastForward,
  Pause,
  Play,
  RefreshCw,
  Shield,
  SkipForward,
  Sliders,
  Target,
  Timer,
  X,
} from 'lucide-react';
import './liveStudio.css';
import { foulSituation } from '../engine/foulRules';
import { markFor } from '../engine/seriesDefense';
import { formatGameClock, formatQuarterLabel } from '../engine/liveMatchEngine';
import { useGameStore } from '../store/gameStore';
import type { LiveFoulStrategy, TeamTactics } from '../types/game';

const OFFENSE_BTNS: { id: TeamTactics['offense']; label: string }[] = [
  { id: 'balanced', label: '밸런스' },
  { id: 'pace_space', label: '페이스&스페이스' },
  { id: 'motion', label: '모션' },
  { id: 'paint_attack', label: '페인트 어택' },
];

const DEFENSE_BTNS: { id: TeamTactics['defense']; label: string }[] = [
  { id: 'man', label: '맨투맨' },
  { id: 'switch_all', label: '스위치 올' },
  { id: 'drop', label: '드롭' },
  { id: 'press', label: '풀코트 프레스' },
];

const PACE_BTNS: { id: TeamTactics['pace']; label: string }[] = [
  { id: 'slow', label: '느림' },
  { id: 'normal', label: '보통' },
  { id: 'fast', label: '빠름' },
];

const FOUL_STRATEGIES: { id: LiveFoulStrategy; label: string; hint: string }[] = [
  { id: 'normal', label: '일반 운영', hint: '표준 경기 운영' },
  { id: 'protect_lead', label: '리드 지키기', hint: '공격 시간 소모 ↑ · 턴오버 ↓' },
  { id: 'clutch_hero', label: '1옵션 클러치', hint: '지정 에이스 볼 집중' },
  { id: 'intentional_foul', label: '고의 파울', hint: '다음 수비 1회 · 시간 정지' },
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
    resumeLiveMatch,
    commitLiveMatchResult,
    abortLiveMatch,
    saveToSlot,
  } = useGameStore();

  const [autoPlay, setAutoPlay] = useState(false);
  const [speedMs, setSpeedMs] = useState<number>(480); // 1x=850, 2x=480, 4x=200
  const [pbpQuarterFilter, setPbpQuarterFilter] = useState<'all' | number>('all');
  const [shotTeamFilter, setShotTeamFilter] = useState<'all' | 'user' | 'opp'>('all');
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

  const foulHome=foulSituation(liveMatch,homeTeam.id);
  const foulAway=foulSituation(liveMatch,awayTeam.id);
  const mine=foulSituation(liveMatch,liveMatch.userTeamId);
  const restart=liveMatch.secondChance?14:liveMatch.inboundClock;
  const userIsHome = liveMatch.userTeamId === liveMatch.homeTeamId;
  const userTactics = userIsHome ? liveMatch.homeTactics : liveMatch.awayTactics;
  const userPlayers = userIsHome ? liveMatch.homePlayers : liveMatch.awayPlayers;
  const oppPlayers = userIsHome ? liveMatch.awayPlayers : liveMatch.homePlayers;
  const userTimeoutsLeft = userIsHome ? liveMatch.homeTimeoutsLeft : liveMatch.awayTimeoutsLeft;

  const plan=liveMatch.seriesPlan?.clubs[liveMatch.userTeamId];
  const priority=oppPlayers.find(p=>p.playerId===markFor(liveMatch,liveMatch.userTeamId));
  const onCourtUser = userPlayers.filter((p) => p.onCourt);
  const benchUser = userPlayers.filter((p) => !p.onCourt);

  const latestProbHome =
    liveMatch.winProbTimeline[liveMatch.winProbTimeline.length - 1]?.homePct ?? 50;
  const latestProbAway = 100 - latestProbHome;

  const filteredPlays =
    pbpQuarterFilter === 'all'
      ? liveMatch.plays
      : liveMatch.plays.filter((p) => p.quarter === pbpQuarterFilter);

  const filteredShots = liveMatch.shots.filter((s) => {
    if (shotTeamFilter === 'user') return s.teamId === liveMatch.userTeamId;
    if (shotTeamFilter === 'opp') return s.teamId !== liveMatch.userTeamId;
    return true;
  });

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
                {foulHome.bonus&&<strong className="live-bonus" title="홈팀이 팀 파울 한도에 도달해 원정팀은 다음 일반 수비 반칙부터 자유투를 받습니다.">보너스</strong>} · FG {awayShoot.fg}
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
              {liveMatch.userCoaching.momentumBoost > 0 && (
                <span className="badge badge-green">🔥 작전 집중 버프 ({liveMatch.userCoaching.momentumBoost})</span>
              )}
            </div>

            <div className="font-mono" style={{ fontSize: 24, fontWeight: 800, letterSpacing: '0.04em' }}>
              {formatQuarterLabel(liveMatch.quarter)} · {formatGameClock(liveMatch.clockSec)}
            </div>

            {restart&&liveMatch.status!=='finished'&&<span className="live-restart" id="live-resume-clock">{liveMatch.possessionTeamId} · {liveMatch.secondChance?'공격 리바운드':'사이드라인'} · {Math.min(liveMatch.clockSec,restart)}초</span>}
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
                {foulAway.bonus&&<strong className="live-bonus" title="원정팀이 팀 파울 한도에 도달해 홈팀은 다음 일반 수비 반칙부터 자유투를 받습니다.">보너스</strong>}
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
            {liveMatch.mode==='summer'&&<button id="sl-save-live" className="btn btn-sm" onClick={()=>{setAutoPlay(false);void saveToSlot(0,'서머리그 경기 중')}}>중계 저장</button>}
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
                  한 장면 진행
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
                {liveMatch.mode==='summer'?'서머리그 결과 확정':'공식 결과 확정 & 박스스코어 저장'} ({awayTeam.abbr} {liveMatch.awayScore} - {liveMatch.homeScore} {homeTeam.abbr})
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

          {/* COLUMN 2: HALF-COURT SHOT CHART + WIN PROBABILITY GRAPH */}
          <div className="live-col-panel">
            {/* Shot Chart Section */}
            <div className="live-col-header">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
                <Target size={14} color="#fdb927" />
                코트 슈팅 차트 ({filteredShots.length}슛)
              </span>
              <div style={{ display: 'flex', gap: 3 }}>
                {(
                  [
                    ['all', '양 팀'],
                    ['user', '내 팀'],
                    ['opp', '상대'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    className={`btn btn-sm ${shotTeamFilter === k ? 'btn-primary' : ''}`}
                    style={{ padding: '2px 7px', fontSize: 11 }}
                    onClick={() => setShotTeamFilter(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="live-court-wrap">
              <svg viewBox="0 0 260 210" className="live-court-svg" aria-label="NBA 하프코트 슈팅 차트">
                {/* Court floor */}
                <rect x="4" y="4" width="252" height="202" rx="8" fill="#0d1424" stroke="#26334d" strokeWidth="1.5" />
                {/* Paint / Key */}
                <rect x="92" y="4" width="76" height="86" fill="rgba(56, 189, 248, 0.08)" stroke="#334155" strokeWidth="1.3" />
                {/* Free throw circle */}
                <circle cx="130" cy="90" r="26" fill="none" stroke="#334155" strokeWidth="1.2" strokeDasharray="3 3" />
                {/* Restricted area arc */}
                <path d="M 114 20 A 16 16 0 0 0 146 20" fill="none" stroke="#475569" strokeWidth="1.2" />
                {/* 3-Point corner lines & arc */}
                <line x1="22" y1="4" x2="22" y2="54" stroke="#475569" strokeWidth="1.4" />
                <line x1="238" y1="4" x2="238" y2="54" stroke="#475569" strokeWidth="1.4" />
                <path d="M 22 54 A 110 105 0 0 0 238 54" fill="none" stroke="#475569" strokeWidth="1.4" />
                {/* Backboard & Hoop */}
                <line x1="116" y1="14" x2="144" y2="14" stroke="#94a3b8" strokeWidth="2.2" />
                <circle cx="130" cy="20" r="4.5" fill="none" stroke="#f97316" strokeWidth="2" />
                {/* Half-court center circle */}
                <path d="M 102 206 A 28 28 0 0 1 158 206" fill="none" stroke="#334155" strokeWidth="1.2" />

                {/* Shot Markers */}
                {filteredShots.map((s, idx) => {
                  const cx = 8 + (s.x / 100) * 244;
                  const cy = 10 + (s.y / 100) * 186;
                  const isLatest = idx === filteredShots.length - 1;
                  const isUserShot = s.teamId === liveMatch.userTeamId;
                  if (s.made) {
                    const fill = isUserShot ? '#4ade80' : '#fdb927';
                    return (
                      <g key={s.id}>
                        {isLatest && <circle cx={cx} cy={cy} r="7.5" fill="none" stroke={fill} strokeWidth="1.5" opacity="0.7" />}
                        <circle cx={cx} cy={cy} r="3.8" fill={fill} stroke="#0a0e1a" strokeWidth="0.9">
                          <title>{`${formatQuarterLabel(s.quarter)} ${s.clock} · ${s.playerName} (${s.teamId}) ${s.shotType} 성공 (+${s.points})`}</title>
                        </circle>
                      </g>
                    );
                  }
                  const stroke = isUserShot ? '#fb7185' : '#64748b';
                  return (
                    <g key={s.id} stroke={stroke} strokeWidth="1.4" opacity="0.78">
                      <line x1={cx - 3} y1={cy - 3} x2={cx + 3} y2={cy + 3} />
                      <line x1={cx + 3} y1={cy - 3} x2={cx - 3} y2={cy + 3} />
                      <title>{`${formatQuarterLabel(s.quarter)} ${s.clock} · ${s.playerName} (${s.teamId}) ${s.shotType} 실패`}</title>
                    </g>
                  );
                })}
              </svg>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-secondary)', marginTop: 6 }}>
                <span>● 초록(내 팀 성공) · ● 골드(상대 성공) · × 실패</span>
                <span className="font-mono">
                  3P: {awayTeam.abbr} {awayShoot.tp} · {homeTeam.abbr} {homeShoot.tp}
                </span>
              </div>
            </div>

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
              {plan && <section className="live-coach-block" id="po-matchups">
                <header>
                  <label htmlFor="po-deny"><Shield size={14}/>에이스 집중 수비</label>
                  <span>{plan.pressures}회 가동</span>
                </header>
                <p>{plan.name ? <>상대 득점 1위 <b>{plan.name}</b> · {plan.seen}경기 평균 {plan.ppg.toFixed(1)}점</> : '이 시리즈 출전 선수 기록 표본 없음'}</p>
                <select className="scouting-select" id="po-deny" value={plan.override===undefined?'auto':plan.override??'off'}
                  disabled={liveMatch.status==='finished'}
                  onChange={e=>updateLiveCoaching({deny:e.target.value==='off'?null:e.target.value})}>
                  <option value="auto">감독 위임 · {plan.automatic?plan.name:'일반 수비'}</option>
                  <option value="off">집중 수비 해제</option>
                  {oppPlayers.map(p=><option key={p.playerId} disabled={p.fouls>=6} value={p.playerId}>
                    {p.name} · {p.pos} · {p.pts}점 {p.fouls>=6?'퇴장':!p.onCourt?'벤치':''}
                  </option>)}
                </select>
                {priority && <strong>{priority.name} · {priority.onCourt && priority.fouls<6?'코트에서 압박 중':priority.fouls>=6?'퇴장으로 해제':'투입 시 압박'}</strong>}
                <small>{plan.losses>=2&&plan.automatic&&plan.override===undefined?'시리즈 2패 이후 수비를 조정했습니다. ':''}대상의 공격 기회를 줄입니다. 수비 체력 소모가 늘고 다른 슈터에게 공간을 내줄 수 있습니다.</small>
                {liveMatch.seriesPlan?.game===7 && <small>7차전 종료 5분과 연장에는 클러치에 강한 선수의 공격 비중이 올라갑니다.</small>}
              </section>}
              {/* Tactical Quick Switches */}
              <div className="live-coach-block">
                <div className="live-coach-label">공격 · 수비 · 템포 실시간 변경</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, marginBottom: 6 }}>
                  {OFFENSE_BTNS.map((o) => (
                    <button
                      key={o.id}
                      id={`btn-live-off-${o.id}`}
                      className={`btn btn-sm ${userTactics.offense === o.id ? 'btn-primary' : ''}`}
                      style={{ justifyContent: 'center', fontSize: 11, padding: '4px 6px' }}
                      onClick={() => updateLiveCoaching({ tactics: { ...userTactics, offense: o.id } })}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, marginBottom: 6 }}>
                  {DEFENSE_BTNS.map((d) => (
                    <button
                      key={d.id}
                      id={`btn-live-def-${d.id}`}
                      className={`btn btn-sm ${userTactics.defense === d.id ? 'btn-sky' : ''}`}
                      style={{ justifyContent: 'center', fontSize: 11, padding: '4px 6px' }}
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
                <section className="live-penalty" id="live-fouls">
                  <strong className={mine.bonus?'in-bonus':''}>{mine.bonus?'다음 일반 반칙 때 상대 자유투 2구':'자유투 없이 가능한 일반 반칙 '+mine.toGive+'회'}</strong>
                  <span>우리 팀 파울 {mine.count} · {liveMatch.clockSec<=120?'마지막 2분 적용':liveMatch.quarter>4?'연장 4번째부터 보너스':'쿼터 5번째부터 보너스'}</span>
                  <label><input type="checkbox" id="live-auto-foul" checked={liveMatch.userCoaching.autoFoul!==false}
                    onChange={e=>updateLiveCoaching({autoFoul:e.target.checked})}/>종료 직전 1~6점 열세 시 자동 파울</label>
                </section>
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
