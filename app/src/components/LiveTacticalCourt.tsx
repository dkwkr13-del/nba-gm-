import { useMemo, useState } from 'react';
import { Flame, Layers, ShieldAlert, Target } from 'lucide-react';
import {
  computeLiveScoringRun,
  computeLiveZoneEfficiency,
  formatQuarterLabel,
} from '../engine/liveMatchEngine';
import { getPlayoffAdjustmentMeta } from '../engine/playoffTacticsEngine';
import type {
  LiveMatchState,
  LivePlayerState,
  PlayoffAdjustmentId,
  Team,
  TeamTactics,
} from '../types/game';

type CourtViewMode = 'tactics' | 'shots' | 'zones';

interface LiveTacticalCourtProps {
  liveMatch: LiveMatchState;
  homeTeam: Team;
  awayTeam: Team;
}

interface Pt {
  x: number; // 0..100
  y: number; // 0..100
}

function toSvgX(x: number): number {
  return 10 + (Math.max(4, Math.min(96, x)) / 100) * 300;
}

function toSvgY(y: number): number {
  return 12 + (Math.max(5, Math.min(95, y)) / 100) * 218;
}

function shortSurname(name: string): string {
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1].slice(0, 7) : name.slice(0, 7);
}

/**
 * Computes realistic 5-man offensive half-court coordinates (0..100) based on team offense & adjustment.
 */
function getOffenseSlots(
  offense: TeamTactics['offense'],
  adj: PlayoffAdjustmentId | undefined
): Pt[] {
  if (adj === 'small_ball_switch' || offense === 'pace_space') {
    // 5-Out Spacing
    return [
      { x: 50, y: 74 }, // PG top of key
      { x: 18, y: 54 }, // SG left wing 3
      { x: 82, y: 54 }, // SF right wing 3
      { x: 10, y: 20 }, // PF left corner 3
      { x: 90, y: 20 }, // C right corner 3
    ];
  }
  if (adj === 'attack_paint' || offense === 'paint_attack') {
    // 4-Out 1-In / Low Post & Dunker Spot
    return [
      { x: 50, y: 70 }, // PG
      { x: 20, y: 52 }, // SG
      { x: 82, y: 46 }, // SF
      { x: 34, y: 26 }, // PF dunker/elbow
      { x: 64, y: 20 }, // C low post
    ];
  }
  if (offense === 'motion') {
    // Horns / High-Post Split
    return [
      { x: 50, y: 74 }, // PG
      { x: 14, y: 34 }, // SG left baseline/wing
      { x: 86, y: 34 }, // SF right wing
      { x: 34, y: 48 }, // PF left elbow
      { x: 66, y: 48 }, // C right elbow
    ];
  }
  // Balanced classic 3-Out 2-In
  return [
    { x: 50, y: 73 }, // PG
    { x: 19, y: 53 }, // SG
    { x: 84, y: 24 }, // SF right corner
    { x: 24, y: 25 }, // PF left short corner
    { x: 60, y: 26 }, // C paint/block
  ];
}

function sortByPosRole(players: LivePlayerState[]): LivePlayerState[] {
  const rank = (pos: string) => {
    const p = pos.toUpperCase();
    if (p.startsWith('PG')) return 0;
    if (p.startsWith('SG')) return 1;
    if (p.startsWith('SF')) return 2;
    if (p.startsWith('PF')) return 3;
    return 4;
  };
  return [...players].sort((a, b) => rank(a.pos) - rank(b.pos));
}

export function LiveTacticalCourt({ liveMatch, homeTeam, awayTeam }: LiveTacticalCourtProps) {
  const [viewMode, setViewMode] = useState<CourtViewMode>('tactics');
  const [shotTeamFilter, setShotTeamFilter] = useState<'all' | 'user' | 'opp'>('all');

  const userIsHome = liveMatch.userTeamId === liveMatch.homeTeamId;
  const possIsHome = liveMatch.possessionTeamId === liveMatch.homeTeamId;

  // Use lastAction's offensive team if available so the user sees the play that just happened
  const displayOffTeamId = liveMatch.lastAction?.offTeamId ?? liveMatch.possessionTeamId;
  const displayOffIsHome = displayOffTeamId === liveMatch.homeTeamId;
  const offTeam = displayOffIsHome ? homeTeam : awayTeam;
  const defTeam = displayOffIsHome ? awayTeam : homeTeam;
  const offTactics = displayOffIsHome ? liveMatch.homeTactics : liveMatch.awayTactics;
  const defTactics = displayOffIsHome ? liveMatch.awayTactics : liveMatch.homeTactics;
  const userOnOffense = displayOffTeamId === liveMatch.userTeamId;

  const offAdj = userOnOffense
    ? liveMatch.userCoaching.liveAdjustment
    : liveMatch.userCoaching.aiAdjustment;
  const defAdj = !userOnOffense
    ? liveMatch.userCoaching.liveAdjustment
    : liveMatch.userCoaching.aiAdjustment;

  const offCourtPlayers = useMemo(
    () =>
      sortByPosRole(
        (displayOffIsHome ? liveMatch.homePlayers : liveMatch.awayPlayers).filter((p) => p.onCourt)
      ).slice(0, 5),
    [displayOffIsHome, liveMatch.homePlayers, liveMatch.awayPlayers]
  );
  const defCourtPlayers = useMemo(
    () =>
      sortByPosRole(
        (displayOffIsHome ? liveMatch.awayPlayers : liveMatch.homePlayers).filter((p) => p.onCourt)
      ).slice(0, 5),
    [displayOffIsHome, liveMatch.homePlayers, liveMatch.awayPlayers]
  );

  const doubleTargetId = !userOnOffense ? (liveMatch.userCoaching.doubleTeamTargetId ?? null) : null;
  const matchupDefId = !userOnOffense ? (liveMatch.userCoaching.matchupDefenderId ?? null) : null;

  // Build 5v5 court token positions
  const { offTokens, defTokens, doubleTrapLine } = useMemo(() => {
    const baseSlots = getOffenseSlots(offTactics.offense, offAdj);
    const last = liveMatch.lastAction;

    const oTokens = offCourtPlayers.map((p, idx) => {
      const slot = baseSlots[idx] ?? { x: 50, y: 50 };
      let x = slot.x;
      let y = slot.y;
      if (last && last.offTeamId === displayOffTeamId && last.shooterId === p.playerId) {
        x = last.x;
        y = last.y;
      }
      return { player: p, x, y };
    });

    // Determine if double team is active on any offensive player on court
    const doubledIdx = oTokens.findIndex(
      (t) =>
        (doubleTargetId && t.player.playerId === doubleTargetId) ||
        (defAdj === 'double_star' &&
          t.player.playerId === [...offCourtPlayers].sort((a, b) => b.ovr - a.ovr)[0]?.playerId)
    );

    const dTokens = defCourtPlayers.map((p, idx) => {
      const matchOff = oTokens[idx] ?? { x: 50, y: 40 };
      // Move defender slightly between offensive player and the hoop (50, 9)
      const dx = 50 - matchOff.x;
      const dy = 11 - matchOff.y;
      const dist = Math.max(1, Math.hypot(dx, dy));
      const sag =
        defTactics.defense === 'press'
          ? 6
          : defTactics.defense === 'drop' && idx === 4
            ? 20
            : defAdj === 'run_off_3pt'
              ? 6.5
              : 10.5;
      let x = matchOff.x + (dx / dist) * sag;
      let y = matchOff.y + (dy / dist) * sag;

      // Dedicated matchup defender slides to guard the target if target is on court
      if (matchupDefId && p.playerId === matchupDefId && doubledIdx >= 0) {
        const tgt = oTokens[doubledIdx];
        const tdx = 50 - tgt.x;
        const tdy = 11 - tgt.y;
        const tdist = Math.max(1, Math.hypot(tdx, tdy));
        x = tgt.x + (tdx / tdist) * 8;
        y = tgt.y + (tdy / tdist) * 8;
      }
      return { player: p, x: Math.max(8, Math.min(92, x)), y: Math.max(11, Math.min(88, y)) };
    });

    // If double-team is active, collapse nearest help defender toward doubled target
    let trapLine: { from: Pt; to: Pt; target: Pt } | null = null;
    if (doubledIdx >= 0 && dTokens.length >= 2) {
      const target = oTokens[doubledIdx];
      const helperIdx = doubledIdx === dTokens.length - 1 ? doubledIdx - 1 : doubledIdx + 1;
      const helper = dTokens[helperIdx];
      if (helper) {
        helper.x = helper.x * 0.42 + (target.x + (target.x > 50 ? -9 : 9)) * 0.58;
        helper.y = helper.y * 0.42 + (target.y - 5) * 0.58;
        trapLine = {
          from: { x: helper.x, y: helper.y },
          to: { x: target.x, y: target.y },
          target: { x: target.x, y: target.y },
        };
      }
    }

    return { offTokens: oTokens, defTokens: dTokens, doubleTrapLine: trapLine };
  }, [
    offCourtPlayers,
    defCourtPlayers,
    offTactics.offense,
    defTactics.defense,
    offAdj,
    defAdj,
    doubleTargetId,
    matchupDefId,
    liveMatch.lastAction,
    displayOffTeamId,
  ]);

  const filteredShots = useMemo(
    () =>
      liveMatch.shots.filter((s) => {
        if (shotTeamFilter === 'user') return s.teamId === liveMatch.userTeamId;
        if (shotTeamFilter === 'opp') return s.teamId !== liveMatch.userTeamId;
        return true;
      }),
    [liveMatch.shots, shotTeamFilter, liveMatch.userTeamId]
  );

  const recentOverlayShots = useMemo(() => liveMatch.shots.slice(-8), [liveMatch.shots]);

  const userZones = useMemo(
    () => computeLiveZoneEfficiency(liveMatch.shots, liveMatch.userTeamId),
    [liveMatch.shots, liveMatch.userTeamId]
  );
  const oppTeamId = userIsHome ? liveMatch.awayTeamId : liveMatch.homeTeamId;
  const oppZones = useMemo(
    () => computeLiveZoneEfficiency(liveMatch.shots, oppTeamId),
    [liveMatch.shots, oppTeamId]
  );

  const scoringRun = useMemo(
    () => computeLiveScoringRun(liveMatch.plays, liveMatch.homeTeamId, liveMatch.awayTeamId),
    [liveMatch.plays, liveMatch.homeTeamId, liveMatch.awayTeamId]
  );

  const pStats = liveMatch.possessionStats ?? {
    homePoss: 0,
    awayPoss: 0,
    homePaintPts: 0,
    awayPaintPts: 0,
    homeThreePts: 0,
    awayThreePts: 0,
    homeTov: 0,
    awayTov: 0,
  };
  const totalPoss = Math.max(1, pStats.homePoss + pStats.awayPoss);
  const awayPossPct = Math.round((pStats.awayPoss / totalPoss) * 100);
  const homePossPct = 100 - awayPossPct;

  const userAdjMeta = getPlayoffAdjustmentMeta(liveMatch.userCoaching.liveAdjustment);
  const passerToken =
    liveMatch.lastAction?.passerId
      ? offTokens.find((t) => t.player.playerId === liveMatch.lastAction?.passerId)
      : null;

  const zoneHeatColor = (pct: number, fga: number) => {
    if (fga === 0) return 'rgba(51, 65, 85, 0.22)';
    if (pct >= 52) return 'rgba(74, 222, 128, 0.32)';
    if (pct >= 38) return 'rgba(253, 185, 39, 0.28)';
    return 'rgba(232, 23, 75, 0.30)';
  };

  return (
    <div id="live-tactical-court-panel">
      {/* Header & View Mode Switcher */}
      <div className="live-col-header">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: 13 }}>
          <Target size={14} color="#fdb927" />
          2D 전술 코트 · 슈팅 분석
        </span>
        <div style={{ display: 'flex', gap: 3 }}>
          <button
            id="btn-court-mode-tactics"
            type="button"
            className={`btn btn-sm ${viewMode === 'tactics' ? 'btn-primary' : ''}`}
            style={{ padding: '2px 7px', fontSize: 11 }}
            onClick={() => setViewMode('tactics')}
          >
            2D 전술
          </button>
          <button
            id="btn-court-mode-shots"
            type="button"
            className={`btn btn-sm ${viewMode === 'shots' ? 'btn-primary' : ''}`}
            style={{ padding: '2px 7px', fontSize: 11 }}
            onClick={() => setViewMode('shots')}
          >
            샷 차트 ({liveMatch.shots.length})
          </button>
          <button
            id="btn-court-mode-zones"
            type="button"
            className={`btn btn-sm ${viewMode === 'zones' ? 'btn-primary' : ''}`}
            style={{ padding: '2px 7px', fontSize: 11 }}
            onClick={() => setViewMode('zones')}
          >
            <Layers size={11} /> 존 효율
          </button>
        </div>
      </div>

      {/* Active Tactical Status Strip */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 6,
          padding: '6px 10px',
          background: 'rgba(15, 23, 42, 0.72)',
          borderBottom: '1px solid var(--border-subtle)',
          fontSize: 11,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span
            className="badge"
            style={{
              background: `${offTeam.colors.primary}33`,
              border: `1px solid ${offTeam.colors.primary}`,
              color: '#f8fafc',
              fontSize: 10,
            }}
          >
            🏀 공격: {offTeam.abbr}
          </span>
          <span
            className="badge"
            style={{
              background: `${userAdjMeta.color}22`,
              border: `1px solid ${userAdjMeta.color}88`,
              color: userAdjMeta.color,
              fontSize: 10,
            }}
          >
            작전: {userAdjMeta.shortTitle}
          </span>
          {liveMatch.userCoaching.doubleTeamTargetId && (
            <span className="badge badge-red" style={{ fontSize: 10 }}>
              <ShieldAlert size={10} /> 2x 더블팀 가동
            </span>
          )}
        </div>

        {scoringRun && (
          <span
            className="badge"
            style={{
              background: 'rgba(232, 23, 75, 0.2)',
              border: '1px solid rgba(232, 23, 75, 0.65)',
              color: '#fb7185',
              fontSize: 10.5,
              fontWeight: 700,
            }}
          >
            <Flame size={10} /> {scoringRun.teamId} {scoringRun.ptsFor}-{scoringRun.ptsAgainst} RUN
          </span>
        )}
      </div>

      {/* Shot filter row when in Shots mode */}
      {viewMode === 'shots' && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '5px 10px 0',
            fontSize: 11,
          }}
        >
          <span style={{ color: 'var(--text-secondary)' }}>표시 슛: {filteredShots.length}개</span>
          <div style={{ display: 'flex', gap: 4 }}>
            {(
              [
                ['all', '양 팀'],
                ['user', '내 팀'],
                ['opp', '상대'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                className={`btn btn-sm ${shotTeamFilter === k ? 'btn-sky' : ''}`}
                style={{ padding: '1px 7px', fontSize: 10.5 }}
                onClick={() => setShotTeamFilter(k)}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 2D Half-Court SVG Canvas */}
      <div className="live-court-wrap" style={{ paddingTop: 8 }}>
        <svg
          id="live-2d-court-svg"
          viewBox="0 0 320 242"
          className="live-court-svg"
          aria-label="NBA 라이브 2D 전술 하프코트"
        >
          <defs>
            <linearGradient id="courtFloorGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#121b2e" />
              <stop offset="100%" stopColor="#0a0f1d" />
            </linearGradient>
            <marker id="arrowMade" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#4ade80" />
            </marker>
            <marker id="arrowMiss" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#fb7185" />
            </marker>
            <marker id="arrowPass" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#38bdf8" />
            </marker>
          </defs>

          {/* Hardwood Base */}
          <rect x="6" y="6" width="308" height="230" rx="10" fill="url(#courtFloorGrad)" stroke="#26334d" strokeWidth="1.6" />

          {/* Subtle hardwood vertical plank lines */}
          {[46, 86, 126, 160, 194, 234, 274].map((lx) => (
            <line key={lx} x1={lx} y1="7" x2={lx} y2="235" stroke="#162138" strokeWidth="0.7" />
          ))}

          {/* Zone Efficiency Heat Overlay (in 'zones' mode) */}
          {viewMode === 'zones' && (
            <g>
              {/* Wing/Top 3PT outer heat */}
              <path
                d="M 10 88 A 138 122 0 0 0 310 88 L 310 234 L 10 234 Z"
                fill={zoneHeatColor(userZones[3].pct, userZones[3].fga)}
              />
              {/* Left & Right Corner 3PT heat */}
              <rect x="8" y="8" width="22" height="72" fill={zoneHeatColor(userZones[2].pct, userZones[2].fga)} />
              <rect x="290" y="8" width="22" height="72" fill={zoneHeatColor(userZones[2].pct, userZones[2].fga)} />
              {/* Midrange heat */}
              <path
                d="M 32 8 L 288 8 L 288 76 A 128 115 0 0 1 32 76 Z"
                fill={zoneHeatColor(userZones[1].pct, userZones[1].fga)}
              />
              {/* Paint / Rim heat */}
              <rect x="114" y="8" width="92" height="96" fill={zoneHeatColor(userZones[0].pct, userZones[0].fga)} />
            </g>
          )}

          {/* Paint / Key */}
          <rect
            x="114"
            y="6"
            width="92"
            height="98"
            fill={`${offTeam.colors.primary}18`}
            stroke="#334155"
            strokeWidth="1.4"
          />
          {/* Free Throw Circle */}
          <circle cx="160" cy="104" r="30" fill="none" stroke="#334155" strokeWidth="1.2" strokeDasharray="3 3" />
          {/* Restricted Area Arc */}
          <path d="M 140 24 A 20 20 0 0 0 180 24" fill="none" stroke="#475569" strokeWidth="1.3" />
          {/* 3-Point Corner Lines & Arc */}
          <line x1="30" y1="6" x2="30" y2="66" stroke="#475569" strokeWidth="1.5" />
          <line x1="290" y1="6" x2="290" y2="66" stroke="#475569" strokeWidth="1.5" />
          <path d="M 30 66 A 134 122 0 0 0 290 66" fill="none" stroke="#475569" strokeWidth="1.5" />
          {/* Backboard & Rim */}
          <line x1="142" y1="17" x2="178" y2="17" stroke="#94a3b8" strokeWidth="2.4" />
          <circle cx="160" cy="25" r="5.5" fill="none" stroke="#f97316" strokeWidth="2.2" />
          {/* Half-Court Center Circle */}
          <path d="M 126 236 A 34 34 0 0 1 194 236" fill="none" stroke="#334155" strokeWidth="1.3" />

          {/* MODE 1: 2D TACTICAL BOARD */}
          {viewMode === 'tactics' && (
            <g>
              {/* Subtle recent 8 shots overlay */}
              {recentOverlayShots.map((s) => {
                const cx = toSvgX(s.x);
                const cy = toSvgY(s.y);
                const isUserShot = s.teamId === liveMatch.userTeamId;
                return s.made ? (
                  <circle
                    key={s.id}
                    cx={cx}
                    cy={cy}
                    r="3.2"
                    fill={isUserShot ? '#4ade80' : '#fdb927'}
                    opacity="0.45"
                  />
                ) : (
                  <g key={s.id} stroke={isUserShot ? '#fb7185' : '#64748b'} strokeWidth="1.2" opacity="0.42">
                    <line x1={cx - 2.4} y1={cy - 2.4} x2={cx + 2.4} y2={cy + 2.4} />
                    <line x1={cx + 2.4} y1={cy - 2.4} x2={cx - 2.4} y2={cy + 2.4} />
                  </g>
                );
              })}

              {/* Pass Trajectory Vector */}
              {passerToken && liveMatch.lastAction && (
                <line
                  className="court-shot-arc"
                  x1={toSvgX(passerToken.x)}
                  y1={toSvgY(passerToken.y)}
                  x2={toSvgX(liveMatch.lastAction.x)}
                  y2={toSvgY(liveMatch.lastAction.y)}
                  stroke="#38bdf8"
                  strokeWidth="1.8"
                  strokeDasharray="4 3"
                  markerEnd="url(#arrowPass)"
                />
              )}

              {/* Shot Trajectory Vector to Hoop */}
              {liveMatch.lastAction && liveMatch.lastAction.kind === 'shot' && (
                <line
                  className={liveMatch.lastAction.made ? undefined : 'court-shot-arc'}
                  x1={toSvgX(liveMatch.lastAction.x)}
                  y1={toSvgY(liveMatch.lastAction.y)}
                  x2={160}
                  y2={27}
                  stroke={liveMatch.lastAction.made ? '#4ade80' : '#fb7185'}
                  strokeWidth="2"
                  strokeDasharray={liveMatch.lastAction.made ? undefined : '4 3'}
                  markerEnd={liveMatch.lastAction.made ? 'url(#arrowMade)' : 'url(#arrowMiss)'}
                  opacity="0.9"
                />
              )}

              {/* Double-Team Trap Indicator */}
              {doubleTrapLine && (
                <g>
                  <line
                    className="court-shot-arc"
                    x1={toSvgX(doubleTrapLine.from.x)}
                    y1={toSvgY(doubleTrapLine.from.y)}
                    x2={toSvgX(doubleTrapLine.to.x)}
                    y2={toSvgY(doubleTrapLine.to.y)}
                    stroke="#e8174b"
                    strokeWidth="2"
                    strokeDasharray="3 2"
                  />
                  <g
                    className="court-token-slide"
                    style={{
                      transform: `translate(${toSvgX(doubleTrapLine.target.x)}px, ${toSvgY(doubleTrapLine.target.y)}px)`,
                    }}
                  >
                    <circle
                      className="court-trap-pulse"
                      cx={0}
                      cy={0}
                      r="16"
                      fill="rgba(232, 23, 75, 0.14)"
                      stroke="#e8174b"
                      strokeWidth="1.5"
                      strokeDasharray="3 2"
                    />
                    <text
                      x={0}
                      y={-18}
                      textAnchor="middle"
                      fill="#fb7185"
                      fontSize="8.5"
                      fontWeight="800"
                    >
                      2x TRAP
                    </text>
                  </g>
                </g>
              )}

              {/* 5 Defensive Player Tokens (Smooth CSS Transform Slide) */}
              {defTokens.map((t) => {
                const cx = toSvgX(t.x);
                const cy = toSvgY(t.y);
                const isLock = matchupDefId === t.player.playerId;
                return (
                  <g
                    key={`def-${t.player.playerId}`}
                    className="court-token-slide"
                    style={{ transform: `translate(${cx}px, ${cy}px)` }}
                  >
                    {isLock && (
                      <circle cx={0} cy={0} r="12.5" fill="none" stroke="#fdb927" strokeWidth="1.6" strokeDasharray="2 2" />
                    )}
                    <circle
                      cx={0}
                      cy={0}
                      r="8.5"
                      fill="#0f172a"
                      stroke={defTeam.colors.primary || '#94a3b8'}
                      strokeWidth="2"
                    />
                    <text x={0} y={3} textAnchor="middle" fill="#cbd5e1" fontSize="7" fontWeight="700">
                      {t.player.pos.split('/')[0]}
                    </text>
                    <title>{`${defTeam.abbr} 수비 · ${t.player.name} (DEF ${t.player.ratings.def} · 체력 ${Math.round(t.player.stamina)}%)`}</title>
                  </g>
                );
              })}

              {/* 5 Offensive Player Tokens (Smooth CSS Transform Slide) */}
              {offTokens.map((t) => {
                const cx = toSvgX(t.x);
                const cy = toSvgY(t.y);
                const isShooter = liveMatch.lastAction?.shooterId === t.player.playerId;
                const isFocus = userOnOffense && liveMatch.userCoaching.focusPlayerId === t.player.playerId;
                return (
                  <g
                    key={`off-${t.player.playerId}`}
                    className="court-token-slide"
                    style={{ transform: `translate(${cx}px, ${cy}px)` }}
                  >
                    {(isShooter || isFocus) && (
                      <circle
                        cx={0}
                        cy={0}
                        r="13.5"
                        fill="none"
                        stroke={isShooter ? '#fdb927' : '#38bdf8'}
                        strokeWidth="1.6"
                        opacity="0.85"
                      />
                    )}
                    <circle
                      cx={0}
                      cy={0}
                      r="9.5"
                      fill={offTeam.colors.primary || '#38bdf8'}
                      stroke="#f8fafc"
                      strokeWidth="1.4"
                    />
                    <text x={0} y={3} textAnchor="middle" fill="#ffffff" fontSize="7.2" fontWeight="800">
                      {t.player.pos.split('/')[0]}
                    </text>
                    <text x={0} y={18} textAnchor="middle" fill="#e2e8f0" fontSize="7.3" fontWeight="700">
                      {shortSurname(t.player.name)}
                    </text>
                    <title>{`${offTeam.abbr} 공격 · ${t.player.name} (${t.player.pts}P · 체력 ${Math.round(t.player.stamina)}%)`}</title>
                  </g>
                );
              })}

              {/* Live Basketball Icon (Smooth CSS Transform Slide) */}
              {liveMatch.lastAction && (
                <g
                  className="court-ball-slide"
                  style={{
                    transform: `translate(${toSvgX(liveMatch.lastAction.x) + 8}px, ${toSvgY(liveMatch.lastAction.y) - 8}px)`,
                  }}
                >
                  <circle cx={0} cy={0} r="4.2" fill="#f97316" stroke="#0a0e1a" strokeWidth="1" />
                </g>
              )}
            </g>
          )}

          {/* MODE 2: FULL SHOT CHART */}
          {viewMode === 'shots' &&
            filteredShots.map((s, idx) => {
              const cx = toSvgX(s.x);
              const cy = toSvgY(s.y);
              const isLatest = idx === filteredShots.length - 1;
              const isUserShot = s.teamId === liveMatch.userTeamId;
              if (s.made) {
                const fill = isUserShot ? '#4ade80' : '#fdb927';
                return (
                  <g key={s.id}>
                    {isLatest && (
                      <circle cx={cx} cy={cy} r="8" fill="none" stroke={fill} strokeWidth="1.6" opacity="0.8" />
                    )}
                    <circle cx={cx} cy={cy} r="4.1" fill={fill} stroke="#0a0e1a" strokeWidth="0.9">
                      <title>{`${formatQuarterLabel(s.quarter)} ${s.clock} · ${s.playerName} (${s.teamId}) ${s.shotType} 성공 (+${s.points})`}</title>
                    </circle>
                  </g>
                );
              }
              const stroke = isUserShot ? '#fb7185' : '#64748b';
              return (
                <g key={s.id} stroke={stroke} strokeWidth="1.5" opacity="0.82">
                  <line x1={cx - 3.2} y1={cy - 3.2} x2={cx + 3.2} y2={cy + 3.2} />
                  <line x1={cx + 3.2} y1={cy - 3.2} x2={cx - 3.2} y2={cy + 3.2} />
                  <title>{`${formatQuarterLabel(s.quarter)} ${s.clock} · ${s.playerName} (${s.teamId}) ${s.shotType} 실패`}</title>
                </g>
              );
            })}

          {/* MODE 3: ZONE EFFICIENCY LABELS */}
          {viewMode === 'zones' && (
            <g>
              {/* Paint / Rim */}
              <text x="160" y="54" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="800">
                페인트 {userZones[0].pct}%
              </text>
              <text x="160" y="67" textAnchor="middle" fill="#cbd5e1" fontSize="8.5">
                ({userZones[0].fgm}/{userZones[0].fga} · 비중 {userZones[0].sharePct}%)
              </text>
              {/* Midrange */}
              <text x="160" y="132" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="800">
                미드 {userZones[1].pct}% ({userZones[1].fgm}/{userZones[1].fga})
              </text>
              {/* Corner 3 */}
              <text x="48" y="42" textAnchor="middle" fill="#f8fafc" fontSize="8.5" fontWeight="700">
                코너3 {userZones[2].pct}%
              </text>
              <text x="272" y="42" textAnchor="middle" fill="#f8fafc" fontSize="8.5" fontWeight="700">
                ({userZones[2].fgm}/{userZones[2].fga})
              </text>
              {/* Wing/Top 3 */}
              <text x="160" y="206" textAnchor="middle" fill="#f8fafc" fontSize="10" fontWeight="800">
                아크/윙 3점 {userZones[3].pct}% ({userZones[3].fgm}/{userZones[3].fga} · 비중 {userZones[3].sharePct}%)
              </text>
            </g>
          )}
        </svg>

        {/* Latest Play Tactical Callout */}
        <div
          style={{
            marginTop: 6,
            padding: '6px 9px',
            borderRadius: 7,
            background: 'rgba(15, 23, 42, 0.85)',
            border: '1px solid var(--border-subtle)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            fontSize: 11.5,
          }}
        >
          <span style={{ color: 'var(--text-primary)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {liveMatch.lastAction
              ? `${liveMatch.lastAction.made ? '✅' : liveMatch.lastAction.kind === 'steal' || liveMatch.lastAction.kind === 'block' ? '⚡' : '•'} ${liveMatch.lastAction.label}${liveMatch.lastAction.doubleTeamed ? ' [더블팀 압박]' : ''}`
              : `🏀 팁오프 준비 완료 — ${possIsHome ? homeTeam.abbr : awayTeam.abbr} 선공`}
          </span>
          <span className="font-mono" style={{ fontSize: 10.5, color: '#38bdf8', flexShrink: 0 }}>
            {viewMode === 'tactics'
              ? '실선=득점 · 점선=패스/더블팀'
              : viewMode === 'shots'
                ? '● 초록(내팀) · ● 골드(상대)'
                : `${liveMatch.userTeamId} 구역별 효율`}
          </span>
        </div>

        {/* Live Possession Share & Zone Breakdown Strip */}
        <div
          style={{
            marginTop: 8,
            padding: '8px 10px',
            borderRadius: 8,
            background: 'rgba(11, 18, 32, 0.9)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 4 }}>
            <span style={{ color: '#fb7185', fontWeight: 700 }}>
              {awayTeam.abbr} 점유 {awayPossPct}% ({pStats.awayPoss})
            </span>
            <span style={{ color: 'var(--text-muted)' }}>실시간 공수 점유 · 득점 분포</span>
            <span style={{ color: '#38bdf8', fontWeight: 700 }}>
              {homeTeam.abbr} 점유 {homePossPct}% ({pStats.homePoss})
            </span>
          </div>
          <div style={{ display: 'flex', height: 6, borderRadius: 4, overflow: 'hidden', background: '#1e293b', marginBottom: 7 }}>
            <div style={{ width: `${awayPossPct}%`, background: awayTeam.colors.primary || '#fb7185' }} />
            <div style={{ width: `${homePossPct}%`, background: homeTeam.colors.primary || '#38bdf8' }} />
          </div>
          <div
            className="font-mono"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 6,
              fontSize: 10.5,
              textAlign: 'center',
            }}
          >
            <div style={{ background: 'rgba(30, 41, 59, 0.55)', borderRadius: 5, padding: '3px 4px' }}>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>페인트 득점</div>
              <div style={{ fontWeight: 700 }}>
                <span style={{ color: '#fb7185' }}>{pStats.awayPaintPts}</span>
                <span style={{ color: '#64748b' }}> : </span>
                <span style={{ color: '#38bdf8' }}>{pStats.homePaintPts}</span>
              </div>
            </div>
            <div style={{ background: 'rgba(30, 41, 59, 0.55)', borderRadius: 5, padding: '3px 4px' }}>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>3점 득점</div>
              <div style={{ fontWeight: 700 }}>
                <span style={{ color: '#fb7185' }}>{pStats.awayThreePts}</span>
                <span style={{ color: '#64748b' }}> : </span>
                <span style={{ color: '#38bdf8' }}>{pStats.homeThreePts}</span>
              </div>
            </div>
            <div style={{ background: 'rgba(30, 41, 59, 0.55)', borderRadius: 5, padding: '3px 4px' }}>
              <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>턴오버</div>
              <div style={{ fontWeight: 700 }}>
                <span style={{ color: '#fb7185' }}>{pStats.awayTov}</span>
                <span style={{ color: '#64748b' }}> : </span>
                <span style={{ color: '#38bdf8' }}>{pStats.homeTov}</span>
              </div>
            </div>
          </div>

          {viewMode === 'zones' && (
            <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px solid var(--border-subtle)', display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 4, fontSize: 10 }}>
              {userZones.map((uz, idx) => {
                const oz = oppZones[idx];
                return (
                  <div
                    key={uz.zone}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '3px 6px',
                      borderRadius: 4,
                      background: 'rgba(30, 41, 59, 0.45)',
                    }}
                  >
                    <span style={{ color: 'var(--text-secondary)' }}>{uz.label}</span>
                    <span className="font-mono">
                      <strong style={{ color: '#4ade80' }}>{uz.pct}%</strong>
                      <span style={{ color: '#64748b' }}> vs </span>
                      <span style={{ color: '#fdb927' }}>{oz.pct}%</span>
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
