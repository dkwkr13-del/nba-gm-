import { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  Crosshair,
  Flame,
  MessageSquare,
  Play,
  Shield,
  ShieldAlert,
  Sparkles,
  Swords,
  Trophy,
  Tv,
  Zap,
} from 'lucide-react';
import { sortConferenceStandings } from '../engine/playoffs';
import {
  PLAYOFF_ADJUSTMENTS,
  PLAYOFF_STAR_COVERAGES,
  analyzeSeriesMatchup,
  chooseAiSeriesAdjustment,
  computeSeriesAdaptationState,
  getPlayoffAdjustmentMeta,
  getPlayoffStarCoverageMeta,
} from '../engine/playoffTacticsEngine';
import { useGameStore } from '../store/gameStore';
import type {
  PlayoffAdjustmentId,
  PlayoffSeries,
  PlayoffStarCoverage,
  Team,
} from '../types/game';

function StandingsTable({
  title,
  list,
  userTeamId,
}: {
  title: string;
  list: Team[];
  userTeamId: string | null;
}) {
  const leader = list[0];
  return (
    <div className="panel">
      <div className="panel-header">
        <h3 className="panel-title">{title}</h3>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>1~6위 PO 직행 · 7~10위 플레이인</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>팀</th>
              <th>W</th>
              <th>L</th>
              <th>PCT</th>
              <th>GB</th>
              <th>DIFF</th>
              <th>L10</th>
              <th>STRK</th>
            </tr>
          </thead>
          <tbody>
            {list.map((t, i) => {
              const gp = t.wins + t.losses;
              const pct = gp > 0 ? (t.wins / gp).toFixed(3).replace(/^0/, '') : '.000';
              const gbVal = leader ? ((leader.wins - t.wins) + (t.losses - leader.losses)) / 2 : 0;
              const gb = i === 0 || gbVal === 0 ? '-' : gbVal.toFixed(1);
              const diff = gp > 0 ? ((t.pointsFor - t.pointsAgainst) / gp).toFixed(1) : '0.0';
              const l10w = t.last10.filter((x) => x === 'W').length;
              const l10l = t.last10.length - l10w;
              const strk = t.streak > 0 ? `W${t.streak}` : t.streak < 0 ? `L${Math.abs(t.streak)}` : '-';
              const borderStyle =
                i === 5
                  ? { borderBottom: '2px solid rgba(56, 189, 248, 0.5)' }
                  : i === 9
                    ? { borderBottom: '2px dashed rgba(245, 158, 11, 0.5)' }
                    : undefined;

              return (
                <tr key={t.id} className={t.id === userTeamId ? 'row-selected' : ''} style={borderStyle}>
                  <td className="font-mono" style={{ color: i < 6 ? '#38bdf8' : i < 10 ? '#fbbf24' : 'var(--text-muted)' }}>
                    {i + 1}
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span
                        className="team-monogram"
                        style={{ width: 24, height: 24, fontSize: 10, background: t.colors.primary }}
                      >
                        {t.abbr}
                      </span>
                      <strong>{t.abbr}</strong>
                      {t.id === userTeamId && <span className="badge badge-sky">MY</span>}
                    </div>
                  </td>
                  <td className="font-mono">{t.wins}</td>
                  <td className="font-mono">{t.losses}</td>
                  <td className="font-mono">{pct}</td>
                  <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                    {gb}
                  </td>
                  <td
                    className="font-mono"
                    style={{ color: Number(diff) > 0 ? '#4ade80' : Number(diff) < 0 ? '#fb7185' : 'var(--text-muted)' }}
                  >
                    {Number(diff) > 0 ? `+${diff}` : diff}
                  </td>
                  <td className="font-mono" style={{ fontSize: 12 }}>
                    {l10w}-{l10l}
                  </td>
                  <td className="font-mono" style={{ fontSize: 12, color: t.streak > 0 ? '#4ade80' : t.streak < 0 ? '#fb7185' : 'var(--text-muted)' }}>
                    {strk}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function StandingsTab() {
  const {
    teams,
    userTeamId,
    playerStats,
    playoffs,
    simPlayoffRound,
    simSinglePlayoffGame,
    setPlayoffSeriesAdjustment,
    setPlayoffSeriesStarCoverage,
    startLivePlayoffGame,
    setActiveBoxScore,
    openNegotiationDialogue,
  } = useGameStore();
  const [leaderCat, setLeaderCat] = useState<'pts' | 'reb' | 'ast' | 'stl' | 'blk'>('pts');
  const [previewAdj, setPreviewAdj] = useState<PlayoffAdjustmentId>('balanced_default');
  const [previewCoverage, setPreviewCoverage] = useState<PlayoffStarCoverage>('face_guard');
  const [previewSmallBall, setPreviewSmallBall] = useState<boolean>(false);
  const [previewRivalId, setPreviewRivalId] = useState<string>('');

  const east = sortConferenceStandings(teams, 'East');
  const west = sortConferenceStandings(teams, 'West');
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const userTeam = userTeamId ? teamMap.get(userTeamId) ?? null : null;

  const userActiveSeries = useMemo(() => {
    if (!playoffs || !userTeamId) return null;
    return (
      playoffs.series.find(
        (s) => !s.winnerId && (s.highSeedId === userTeamId || s.lowSeedId === userTeamId)
      ) ?? null
    );
  }, [playoffs, userTeamId]);

  // Projected playoff rival during regular season for Tactical Matchup Scouting
  const projectedRivals = useMemo(() => {
    if (!userTeam) return [];
    const conf = userTeam.conference === 'East' ? east : west;
    return conf.filter((t) => t.id !== userTeam.id).slice(0, 8);
  }, [userTeam, east, west]);

  const scoutOpponent = useMemo(() => {
    if (userActiveSeries && userTeam) {
      const oppId =
        userActiveSeries.highSeedId === userTeam.id
          ? userActiveSeries.lowSeedId
          : userActiveSeries.highSeedId;
      return teamMap.get(oppId) ?? null;
    }
    if (previewRivalId && teamMap.has(previewRivalId) && previewRivalId !== userTeamId) {
      return teamMap.get(previewRivalId) ?? null;
    }
    return projectedRivals[0] ?? null;
  }, [userActiveSeries, userTeam, teamMap, previewRivalId, userTeamId, projectedRivals]);

  const isUserHighSeed = userActiveSeries
    ? userActiveSeries.highSeedId === userTeamId
    : true;

  const activeUserAdj: PlayoffAdjustmentId = useMemo(() => {
    if (userActiveSeries && userTeam) {
      return isUserHighSeed
        ? (userActiveSeries.highAdjustment ?? 'balanced_default')
        : (userActiveSeries.lowAdjustment ?? 'balanced_default');
    }
    return previewAdj;
  }, [userActiveSeries, userTeam, isUserHighSeed, previewAdj]);

  const activeUserCoverage: PlayoffStarCoverage = useMemo(() => {
    if (userActiveSeries && userTeam) {
      return isUserHighSeed
        ? (userActiveSeries.highStarCoverage ?? 'balanced')
        : (userActiveSeries.lowStarCoverage ?? 'balanced');
    }
    return previewCoverage;
  }, [userActiveSeries, userTeam, isUserHighSeed, previewCoverage]);

  const activeUserSmallBall: boolean = useMemo(() => {
    if (userActiveSeries && userTeam) {
      return isUserHighSeed
        ? Boolean(userActiveSeries.highSmallBallClutch)
        : Boolean(userActiveSeries.lowSmallBallClutch);
    }
    return previewSmallBall;
  }, [userActiveSeries, userTeam, isUserHighSeed, previewSmallBall]);

  const activeAiAdj: PlayoffAdjustmentId = useMemo(() => {
    if (!scoutOpponent || !userTeam) return 'balanced_default';
    if (userActiveSeries) {
      const existing =
        userActiveSeries.highSeedId === scoutOpponent.id
          ? userActiveSeries.highAdjustment
          : userActiveSeries.lowAdjustment;
      if (existing) return existing;
    }
    return chooseAiSeriesAdjustment(scoutOpponent, userTeam);
  }, [userActiveSeries, scoutOpponent, userTeam]);

  const matchupAnalysis = useMemo(() => {
    if (!userTeam || !scoutOpponent) return null;
    return analyzeSeriesMatchup(userTeam, scoutOpponent, activeUserAdj, activeAiAdj, {
      series: userActiveSeries,
      isUserHighSeed,
      userCoverage: activeUserCoverage,
      userSmallBall: activeUserSmallBall,
    });
  }, [
    userTeam,
    scoutOpponent,
    activeUserAdj,
    activeAiAdj,
    userActiveSeries,
    isUserHighSeed,
    activeUserCoverage,
    activeUserSmallBall,
  ]);

  const adaptationState = useMemo(() => {
    if (!userTeam || !scoutOpponent) return null;
    return computeSeriesAdaptationState({
      series: userActiveSeries,
      myTeam: userTeam,
      opponent: scoutOpponent,
      isHighSeed: isUserHighSeed,
      myAdj: activeUserAdj,
      oppAdj: activeAiAdj,
      myCoverage: activeUserCoverage,
      mySmallBallClutch: activeUserSmallBall,
    });
  }, [
    userActiveSeries,
    userTeam,
    scoutOpponent,
    isUserHighSeed,
    activeUserAdj,
    activeAiAdj,
    activeUserCoverage,
    activeUserSmallBall,
  ]);

  const leaders = Object.values(playerStats)
    .filter((s) => s.gp >= 1)
    .sort((a, b) => b[leaderCat] / b.gp - a[leaderCat] / a.gp)
    .slice(0, 10);

  const handleSelectAdjustment = (adjId: PlayoffAdjustmentId) => {
    if (userActiveSeries) {
      setPlayoffSeriesAdjustment(userActiveSeries.id, adjId);
    } else {
      setPreviewAdj(adjId);
    }
  };

  const handleSelectCoverage = (covId: PlayoffStarCoverage) => {
    if (userActiveSeries) {
      setPlayoffSeriesStarCoverage(userActiveSeries.id, covId, activeUserSmallBall);
    } else {
      setPreviewCoverage(covId);
    }
  };

  const handleToggleSmallBall = () => {
    const nextVal = !activeUserSmallBall;
    if (userActiveSeries) {
      setPlayoffSeriesStarCoverage(userActiveSeries.id, activeUserCoverage, nextVal);
    } else {
      setPreviewSmallBall(nextVal);
    }
  };

  const handleOpenPregameBriefing = () => {
    if (!userTeam || !scoutOpponent) return;
    const captain =
      [...userTeam.players]
        .filter((p) => !p.isTwoWay)
        .sort((a, b) => b.ovr - a.ovr)[0] ?? userTeam.players[0];
    if (!captain) return;
    const oppAce =
      [...scoutOpponent.players].sort((a, b) => b.ovr - a.ovr)[0]?.name ?? scoutOpponent.abbr;
    const adjLabel = getPlayoffAdjustmentMeta(activeUserAdj).shortTitle;
    const covLabel = getPlayoffStarCoverageMeta(activeUserCoverage).shortTitle;
    const gameNum = userActiveSeries
      ? userActiveSeries.highWins + userActiveSeries.lowWins + 1
      : 1;

    openNegotiationDialogue({
      domain: 'player_meeting',
      playoffSeriesId: userActiveSeries?.id,
      topic: {
        id: `po-briefing-${scoutOpponent.id}-g${gameNum}`,
        playerId: captain.id,
        playerName: captain.name,
        playerPos: captain.pos,
        playerOvr: captain.ovr,
        playerAge: captain.age,
        topicType: 'chemistry',
        title: `${scoutOpponent.abbr}전 G${gameNum} 라커룸 전술 브리핑`,
        playerQuote: `단장님, ${scoutOpponent.abbr}의 에이스 ${oppAce} 상대로 [${adjLabel} · ${covLabel}] 플랜 준비됐습니다. 오늘 라커룸 핵심 메시지를 어떻게 잡아갈까요?`,
        currentMorale: captain.morale ?? 80,
        choices: [
          {
            id: 'po-brief-attack',
            label: `🔥 에이스 ${captain.name} 중심 공격 주도 · 클러치 자신감 주입`,
            tone: 'supportive',
            moraleDelta: 5,
            chemistryDelta: 4,
            trustDelta: 1,
            mediaDelta: 1,
            effectHint: '공격 전술 실행력 +1.4 · 라커룸 사기 +5 · 케미스트리 +4',
            logText: `[플레이오프 전술 브리핑] ${captain.name} 중심 공격 주도 및 클러치 자신감을 주입했습니다.`,
          },
          {
            id: 'po-brief-lockdown',
            label: `🛡️ ${oppAce} 전담 봉쇄 · 수비 로테이션 집중력 극대화`,
            tone: 'balanced',
            moraleDelta: 3,
            chemistryDelta: 5,
            trustDelta: 2,
            mediaDelta: 1,
            effectHint: '수비 집중력 +1.3 · 상대 에이스 봉쇄 시너지 · 케미스트리 +5',
            logText: `[플레이오프 전술 브리핑] ${oppAce} 전담 봉쇄 및 수비 집중력 강화 지침을 확정했습니다.`,
          },
          {
            id: 'po-brief-pace',
            label: `⚡ 벤치 에너지 · 스몰볼 전환 속도 극대화 지시`,
            tone: 'firm',
            moraleDelta: 2,
            chemistryDelta: 3,
            trustDelta: 1,
            mediaDelta: 0,
            effectHint: '트랜지션 템포 상승 · 세컨드 유닛 에너지 강화',
            logText: `[플레이오프 전술 브리핑] 세컨드 유닛 에너지와 스몰볼 전환 속도 극대화를 지시했습니다.`,
          },
        ],
      },
    });
  };

  const renderSeriesCard = (s: PlayoffSeries) => {
    const hi = teamMap.get(s.highSeedId);
    const lo = teamMap.get(s.lowSeedId);
    if (!hi || !lo) return null;
    const isUserSeries = s.highSeedId === userTeamId || s.lowSeedId === userTeamId;
    const userAdjId =
      s.highSeedId === userTeamId ? s.highAdjustment : s.lowSeedId === userTeamId ? s.lowAdjustment : undefined;

    return (
      <div
        key={s.id}
        className="pick-year-card"
        style={{
          gap: 8,
          borderColor: isUserSeries && !s.winnerId ? 'rgba(253, 185, 39, 0.55)' : undefined,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
          <span>{s.label}</span>
          <span>{s.bestOf === 1 ? '단판' : '7전4선승'}</span>
        </div>
        {[
          { t: hi, seed: s.highSeedNum, w: s.highWins, isWin: s.winnerId === hi.id },
          { t: lo, seed: s.lowSeedNum, w: s.lowWins, isWin: s.winnerId === lo.id },
        ].map((row) => (
          <div
            key={row.t.id}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '6px 10px',
              borderRadius: 'var(--radius-sm)',
              background: row.isWin ? 'rgba(34, 197, 94, 0.14)' : 'var(--bg-surface)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                #{row.seed}
              </span>
              <span className="team-monogram" style={{ width: 22, height: 22, fontSize: 10, background: row.t.colors.primary }}>
                {row.t.abbr}
              </span>
              <strong style={{ color: row.isWin ? '#4ade80' : 'var(--text-primary)' }}>{row.t.abbr}</strong>
            </div>
            <strong className="font-mono" style={{ fontSize: 16 }}>
              {row.w}
            </strong>
          </div>
        ))}
        {isUserSeries && userAdjId && userAdjId !== 'balanced_default' && (
          <div style={{ fontSize: 10.5, color: '#38bdf8' }}>
            적용 전술: <strong>{getPlayoffAdjustmentMeta(userAdjId).shortTitle}</strong>
          </div>
        )}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {!s.winnerId && isUserSeries && (
            <>
              <button
                className="btn btn-sm btn-sky"
                onClick={() => simSinglePlayoffGame(s.id)}
              >
                <Play size={11} />
                G{s.highWins + s.lowWins + 1} 1경기 시뮬
              </button>
              <button
                className="btn btn-sm"
                style={{
                  borderColor: 'rgba(253, 185, 39, 0.6)',
                  background: 'rgba(253, 185, 39, 0.16)',
                  color: '#fdb927',
                  fontWeight: 700,
                }}
                onClick={() => startLivePlayoffGame(s.id)}
              >
                <Tv size={12} />
                G{s.highWins + s.lowWins + 1} 실시간 지휘
              </button>
            </>
          )}
          {s.lastGame && (
            <button className="btn btn-sm" onClick={() => setActiveBoxScore(s.lastGame!)}>
              마지막 경기 박스스코어
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* ================= PHASE 35-B: PLAYOFF 7-GAME SERIES ADAPTATION & MATCHUP WAR ROOM ================= */}
      {userTeam && scoutOpponent && matchupAnalysis && adaptationState && (
        <div
          id="playoff-tactics-board"
          className="panel"
          style={{ borderColor: userActiveSeries ? 'rgba(253, 185, 39, 0.55)' : 'rgba(56, 189, 248, 0.4)' }}
        >
          <div
            className="panel-header"
            style={{
              flexWrap: 'wrap',
              gap: 10,
              background: userActiveSeries
                ? 'linear-gradient(135deg, rgba(253, 185, 39, 0.14), rgba(232, 23, 75, 0.12))'
                : 'linear-gradient(135deg, rgba(56, 189, 248, 0.12), rgba(168, 85, 247, 0.08))',
            }}
          >
            <h2 className="panel-title">
              <Swords size={17} color={userActiveSeries ? '#fdb927' : '#38bdf8'} />
              {userActiveSeries
                ? `플레이오프 7전 4선승제 워룸 · ${userActiveSeries.label} (G${userActiveSeries.highWins + userActiveSeries.lowWins + 1} 준비)`
                : '플레이오프 7전 4선승제 매치업 워룸 · 시리즈 적응 & 전술 스카우팅'}
            </h2>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              {!userActiveSeries && projectedRivals.length > 0 && (
                <select
                  id="select-playoff-scout-rival"
                  className="search-input"
                  style={{ height: 32, fontSize: 12 }}
                  value={scoutOpponent.id}
                  onChange={(e) => setPreviewRivalId(e.target.value)}
                >
                  {projectedRivals.map((r, idx) => (
                    <option key={r.id} value={r.id}>
                      가상 상대 #{idx + 1}: {r.name} (OVR {r.teamOvr})
                    </option>
                  ))}
                </select>
              )}
              <button
                id="btn-po-pregame-briefing"
                type="button"
                className="btn btn-sm"
                style={{
                  borderColor: 'rgba(52, 211, 153, 0.6)',
                  background: 'rgba(52, 211, 153, 0.15)',
                  color: '#6ee7b7',
                  fontWeight: 700,
                }}
                onClick={handleOpenPregameBriefing}
              >
                <MessageSquare size={12} /> 경기 전 라커룸 전술 브리핑 면담
              </button>
              {userActiveSeries && (
                <>
                  <button
                    id="btn-po-sim-single-game"
                    className="btn btn-sm btn-sky"
                    onClick={() => simSinglePlayoffGame(userActiveSeries.id)}
                  >
                    <Play size={12} /> G{userActiveSeries.highWins + userActiveSeries.lowWins + 1} 다음 1경기 시뮬
                  </button>
                  <button
                    id="btn-po-live-game"
                    className="btn btn-sm"
                    style={{
                      borderColor: 'rgba(253, 185, 39, 0.65)',
                      background: 'rgba(253, 185, 39, 0.18)',
                      color: '#fdb927',
                      fontWeight: 700,
                    }}
                    onClick={() => startLivePlayoffGame(userActiveSeries.id)}
                  >
                    <Tv size={12} /> 실시간 중계 지휘
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Row 1: Matchup Summary + Live Win Prob + Series Momentum & Fatigue */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(15, 23, 42, 0.72)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
                  <span className="team-monogram" style={{ width: 28, height: 28, fontSize: 11, background: userTeam.colors.primary }}>
                    {userTeam.abbr}
                  </span>
                  <strong style={{ fontSize: 14 }}>{userTeam.abbr} (OVR {userTeam.teamOvr})</strong>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 700 }}>VS</span>
                  <span className="team-monogram" style={{ width: 28, height: 28, fontSize: 11, background: scoutOpponent.colors.primary }}>
                    {scoutOpponent.abbr}
                  </span>
                  <strong style={{ fontSize: 14 }}>{scoutOpponent.abbr} (OVR {scoutOpponent.teamOvr})</strong>
                  {userActiveSeries && (
                    <span className="badge badge-amber font-mono">
                      시리즈 {userActiveSeries.highWins} - {userActiveSeries.lowWins}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <ShieldAlert size={13} color="#fb7185" />
                  <span>
                    상대 핵심 위협: <strong style={{ color: '#f8fafc' }}>{matchupAnalysis.opponentThreatSummary}</strong>
                  </span>
                </div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 4 }}>
                  상대 AI 감독 적응 카운터 예상:{' '}
                  <span style={{ color: '#fdb927', fontWeight: 700 }}>
                    {getPlayoffAdjustmentMeta(activeAiAdj).shortTitle}
                  </span>
                </div>
                {userActiveSeries?.userBriefingBoost &&
                  userActiveSeries.userBriefingBoost.gameNumber === adaptationState.gameNumber && (
                    <div
                      style={{
                        marginTop: 6,
                        fontSize: 11,
                        fontWeight: 700,
                        color: '#6ee7b7',
                        background: 'rgba(52,211,153,0.12)',
                        border: '1px solid rgba(52,211,153,0.4)',
                        borderRadius: 7,
                        padding: '4px 8px',
                        display: 'inline-block',
                      }}
                    >
                      🔥 {userActiveSeries.userBriefingBoost.note}
                    </div>
                  )}
              </div>

              {/* Win Prob + Adaptation Verdict */}
              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                    <Crosshair size={13} style={{ display: 'inline', marginRight: 4, color: '#38bdf8' }} />
                    전술 + 커버리지 + 적응도 통합 승률
                  </span>
                  <strong
                    id="playoff-win-prob-value"
                    className="font-mono"
                    style={{
                      fontSize: 18,
                      color: matchupAnalysis.winProbPct >= 52 ? '#4ade80' : matchupAnalysis.winProbPct >= 46 ? '#fdb927' : '#fb7185',
                    }}
                  >
                    {matchupAnalysis.winProbPct}%
                  </strong>
                </div>
                <div
                  style={{
                    height: 10,
                    borderRadius: 999,
                    background: 'rgba(232, 23, 75, 0.25)',
                    overflow: 'hidden',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div
                    style={{
                      width: `${matchupAnalysis.winProbPct}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #38bdf8, #4ade80)',
                      transition: 'width 220ms ease',
                    }}
                  />
                </div>
                <div id="playoff-matchup-note" style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 600 }}>
                  ⚡ {matchupAnalysis.activeNote} · {matchupAnalysis.coverageNote}
                </div>
                <div style={{ fontSize: 11, color: '#fde047' }}>
                  🧠 시리즈 적응 판정: {adaptationState.verdict} (공격 {adaptationState.totalOffDelta >= 0 ? `+${adaptationState.totalOffDelta}` : adaptationState.totalOffDelta} / 수비 {adaptationState.totalDefDelta >= 0 ? `+${adaptationState.totalDefDelta}` : adaptationState.totalDefDelta})
                </div>
              </div>

              {/* Series Momentum & Cumulative Fatigue Gauges */}
              {(() => {
                const rawMom = userActiveSeries?.momentum ?? 0;
                const myMom = isUserHighSeed ? rawMom : -rawMom;
                const momPct = Math.round(((myMom + 100) / 200) * 100);
                const myFatigue = isUserHighSeed
                  ? (userActiveSeries?.highSeriesFatigue ?? 12)
                  : (userActiveSeries?.lowSeriesFatigue ?? 12);
                const oppFatigue = isUserHighSeed
                  ? (userActiveSeries?.lowSeriesFatigue ?? 14)
                  : (userActiveSeries?.highSeriesFatigue ?? 14);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
                        <span style={{ color: '#94a3b8', fontWeight: 700 }}>
                          <Flame size={12} color="#fdb927" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                          시리즈 모멘텀 ({myMom >= 0 ? `${userTeam.abbr} +${myMom}` : `${scoutOpponent.abbr} +${Math.abs(myMom)}`})
                        </span>
                        <span className="font-mono" style={{ fontSize: 10.5, color: myMom >= 0 ? '#4ade80' : '#fb7185' }}>
                          {myMom > 15 ? '기세 우세' : myMom < -15 ? '반격 필요' : '팽팽한 균형'}
                        </span>
                      </div>
                      <div style={{ height: 7, borderRadius: 99, background: 'rgba(232,23,75,0.35)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${momPct}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #38bdf8, #fdb927)',
                          }}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 2 }}>
                          <span style={{ color: '#cbd5e1' }}>
                            <Activity size={11} style={{ display: 'inline', verticalAlign: '-1px', marginRight: 3 }} />
                            {userTeam.abbr} 누적 피로
                          </span>
                          <strong className="font-mono" style={{ color: myFatigue >= 55 ? '#fb7185' : '#38bdf8' }}>
                            {myFatigue}%
                          </strong>
                        </div>
                        <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                          <div style={{ width: `${myFatigue}%`, height: '100%', background: myFatigue >= 55 ? '#e8174b' : '#38bdf8' }} />
                        </div>
                      </div>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, marginBottom: 2 }}>
                          <span style={{ color: '#cbd5e1' }}>{scoutOpponent.abbr} 누적 피로</span>
                          <strong className="font-mono" style={{ color: oppFatigue >= 55 ? '#4ade80' : '#fdb927' }}>
                            {oppFatigue}%
                          </strong>
                        </div>
                        <div style={{ height: 5, borderRadius: 99, background: 'rgba(148,163,184,0.2)', overflow: 'hidden' }}>
                          <div style={{ width: `${oppFatigue}%`, height: '100%', background: '#fdb927' }} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* Row 2: Star-Stopper Coverage & Small-Ball Clutch Toggle */}
            <div
              id="playoff-star-coverage-bar"
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(15,23,42,0.55)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, fontWeight: 800, color: '#e2e8f0', marginRight: 4 }}>
                  <Shield size={13} color="#38bdf8" style={{ display: 'inline', verticalAlign: '-2px', marginRight: 4 }} />
                  상대 에이스 전담 커버리지:
                </span>
                {PLAYOFF_STAR_COVERAGES.map((cov) => {
                  const active = activeUserCoverage === cov.id;
                  return (
                    <button
                      key={cov.id}
                      id={`btn-po-cov-${cov.id}`}
                      type="button"
                      onClick={() => handleSelectCoverage(cov.id)}
                      title={cov.description}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 999,
                        fontSize: 11.5,
                        fontWeight: 800,
                        cursor: 'pointer',
                        background: active ? `${cov.color}26` : 'rgba(15,23,42,0.85)',
                        border: active ? `1.5px solid ${cov.color}` : '1px solid rgba(148,163,184,0.22)',
                        color: active ? '#f8fafc' : '#94a3b8',
                      }}
                    >
                      {cov.shortTitle}
                      <span style={{ fontSize: 9.5, marginLeft: 5, opacity: 0.85 }}>
                        ({cov.fatigueLoad > 0 ? `피로 +${cov.fatigueLoad}` : cov.fatigueLoad < 0 ? `체력 절감` : '균형'})
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                id="btn-po-smallball"
                type="button"
                onClick={handleToggleSmallBall}
                style={{
                  padding: '6px 12px',
                  borderRadius: 9,
                  fontSize: 11.5,
                  fontWeight: 800,
                  cursor: 'pointer',
                  background: activeUserSmallBall ? 'rgba(253,185,39,0.22)' : 'rgba(15,23,42,0.85)',
                  border: activeUserSmallBall ? '1.5px solid #fdb927' : '1px solid rgba(148,163,184,0.25)',
                  color: activeUserSmallBall ? '#fde047' : '#94a3b8',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Zap size={13} />
                클러치 스몰볼 5-Out: {activeUserSmallBall ? 'ON (공격 가속 · 피로 +3)' : 'OFF'}
              </button>
            </div>

            {/* Row 3: 5 Tactical Adjustment Selector Cards */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: 10,
              }}
            >
              {PLAYOFF_ADJUSTMENTS.map((adj) => {
                const isSelected = activeUserAdj === adj.id;
                const isRecommended = matchupAnalysis.recommendedId === adj.id;
                return (
                  <button
                    key={adj.id}
                    id={`po-adj-${adj.id}`}
                    type="button"
                    onClick={() => handleSelectAdjustment(adj.id)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: isSelected ? 'rgba(56, 189, 248, 0.14)' : 'var(--bg-elevated)',
                      border: isSelected ? `1.5px solid ${adj.color}` : '1px solid var(--border-subtle)',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                      transition: 'all 140ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: 12.5, color: isSelected ? '#ffffff' : 'var(--text-primary)' }}>
                        {adj.shortTitle}
                      </strong>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {isRecommended && (
                          <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                            <Sparkles size={9} /> 추천
                          </span>
                        )}
                        {isSelected && (
                          <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                            적용 중
                          </span>
                        )}
                      </div>
                    </div>
                    <div style={{ fontSize: 11, color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                      {adj.description}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#4ade80' }}>
                      ✓ 유효 상대: {adj.bestAgainst}
                    </div>
                    <div style={{ fontSize: 10.5, color: '#fb7185' }}>
                      ⚠ 리스크: {adj.riskNote}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Row 4: Series Adaptation & Counter Matrix (G1~G7 History or Live Counter Guide) */}
            <div
              id="playoff-counter-matrix"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(10,14,26,0.75)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                  flexWrap: 'wrap',
                  gap: 6,
                }}
              >
                <strong style={{ fontSize: 12, color: '#e2e8f0' }}>
                  ♟️ 7전 4선승제 경기별 전술 적응 · AI 감독 카운터 매트릭스
                </strong>
                <span style={{ fontSize: 11, color: '#94a3b8' }}>
                  동일 전술 3연속 고수 시 AI 간파 페널티(-0.9~-2.1) · 카운터 전환 시 적응 보너스(+1.6)
                </span>
              </div>
              {userActiveSeries?.gameHistory && userActiveSeries.gameHistory.length > 0 ? (
                <div className="table-wrap">
                  <table className="data-table" style={{ fontSize: 11.5 }}>
                    <thead>
                      <tr>
                        <th>경기</th>
                        <th>스코어</th>
                        <th>우리 전술 · 커버리지</th>
                        <th>상대 AI 대응</th>
                        <th>적응도 판정</th>
                      </tr>
                    </thead>
                    <tbody>
                      {userActiveSeries.gameHistory.map((gh) => {
                        const myAdjLog = isUserHighSeed ? gh.highAdjustment : gh.lowAdjustment;
                        const myCovLog = isUserHighSeed ? gh.highStarCoverage : gh.lowStarCoverage;
                        const oppAdjLog = isUserHighSeed ? gh.lowAdjustment : gh.highAdjustment;
                        const myWon = gh.winnerId === userTeam.id;
                        return (
                          <tr key={gh.gameNumber}>
                            <td className="font-mono">G{gh.gameNumber}</td>
                            <td className="font-mono" style={{ color: myWon ? '#4ade80' : '#fb7185', fontWeight: 800 }}>
                              {gh.homeScore} - {gh.awayScore} ({myWon ? 'W' : 'L'})
                            </td>
                            <td>
                              {getPlayoffAdjustmentMeta(myAdjLog).shortTitle} · {getPlayoffStarCoverageMeta(myCovLog).shortTitle}
                            </td>
                            <td style={{ color: '#fdb927' }}>
                              {getPlayoffAdjustmentMeta(oppAdjLog).shortTitle}
                            </td>
                            <td style={{ color: '#cbd5e1' }}>{gh.counterVerdict}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
                    gap: 8,
                    fontSize: 11,
                  }}
                >
                  {[
                    { match: '스몰볼 스위치 ▶ 에이스 더블팀', edge: '더블팀 공백을 5-Out 스페이싱으로 해체 (+0.8)' },
                    { match: '외곽 3점 봉쇄 ▶ 스몰볼 스위치', edge: '슈터 밀착 압박으로 3점 리듬 차단 (+0.9)' },
                    { match: '페인트 집중 공략 ▶ 외곽 3점 봉쇄', edge: '아크 밀착 수비 뒷공간 림 어택 (+0.9)' },
                    { match: '에이스 더블팀 ▶ 페인트 집중 공략', edge: '포스트업 1옵션 하프코트 트랩 봉쇄 (+1.6)' },
                  ].map((row) => (
                    <div
                      key={row.match}
                      style={{
                        padding: '7px 9px',
                        borderRadius: 7,
                        background: 'rgba(15,23,42,0.85)',
                        border: '1px solid rgba(148,163,184,0.16)',
                      }}
                    >
                      <div style={{ fontWeight: 800, color: '#38bdf8' }}>{row.match}</div>
                      <div style={{ color: '#94a3b8', marginTop: 2 }}>{row.edge}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Playoffs Section (active after 82 games) */}
      {playoffs && (
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Trophy size={17} color="#fdb927" />
              2027 NBA PLAYOFFS & PLAY-IN
            </h2>
            {playoffs.stage !== 'complete' && (
              <button id="btn-sim-playoff-round" className="btn btn-primary" onClick={simPlayoffRound}>
                <Play size={14} />
                현재 라운드 시뮬레이션
              </button>
            )}
          </div>
          <div className="panel-body">
            {playoffs.championId && (
              <div
                style={{
                  padding: 18,
                  marginBottom: 16,
                  borderRadius: 'var(--radius-md)',
                  background: 'linear-gradient(135deg, rgba(253, 185, 39, 0.16), rgba(232, 23, 75, 0.14))',
                  border: '1px solid rgba(253, 185, 39, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 12,
                }}
              >
                <div>
                  <div className="badge badge-amber" style={{ marginBottom: 6 }}>
                    2026-27 NBA CHAMPIONS
                  </div>
                  <div className="font-display" style={{ fontSize: 30, fontWeight: 700 }}>
                    {teamMap.get(playoffs.championId)?.name}
                  </div>
                </div>
                {playoffs.finalsMvp && (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>FINALS MVP</div>
                    <div className="font-display" style={{ fontSize: 24, fontWeight: 700, color: '#fdb927' }}>
                      {playoffs.finalsMvp.name}
                    </div>
                    <div className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {playoffs.finalsMvp.ppg} PPG · {playoffs.finalsMvp.rpg} RPG · {playoffs.finalsMvp.apg} APG
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="picks-grid">{playoffs.series.map(renderSeriesCard)}</div>
          </div>
        </div>
      )}

      {/* Conference Standings */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: 18 }}>
        <StandingsTable title="EASTERN CONFERENCE" list={east} userTeamId={userTeamId} />
        <StandingsTable title="WESTERN CONFERENCE" list={west} userTeamId={userTeamId} />
      </div>

      {/* League Stat Leaders */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Award size={17} color="#fdb927" />
            2026-27 리그 개인 스탯 리더 (TOP 10)
          </h3>
          <div className="filter-group">
            {(['pts', 'reb', 'ast', 'stl', 'blk'] as const).map((cat) => (
              <button
                key={cat}
                className={`filter-btn ${leaderCat === cat ? 'active' : ''}`}
                style={{ height: 30, padding: '0 10px', fontSize: 12 }}
                onClick={() => setLeaderCat(cat)}
              >
                {cat === 'pts' ? 'PPG' : cat === 'reb' ? 'RPG' : cat === 'ast' ? 'APG' : cat === 'stl' ? 'SPG' : 'BPG'}
              </button>
            ))}
          </div>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>#</th>
                <th>선수명</th>
                <th>팀</th>
                <th>GP</th>
                <th>PPG</th>
                <th>RPG</th>
                <th>APG</th>
                <th>SPG</th>
                <th>BPG</th>
                <th>FG%</th>
              </tr>
            </thead>
            <tbody>
              {leaders.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 20 }}>
                    정규시즌 경기가 진행되면 리그 스탯 리더가 집계됩니다.
                  </td>
                </tr>
              ) : (
                leaders.map((s, idx) => (
                  <tr key={s.playerId}>
                    <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}
                    </td>
                    <td>
                      <strong>{s.name}</strong> <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.pos}</span>
                    </td>
                    <td>
                      <span className="badge badge-muted">{s.teamId}</span>
                    </td>
                    <td className="font-mono">{s.gp}</td>
                    <td className="font-mono" style={{ fontWeight: leaderCat === 'pts' ? 700 : 400, color: leaderCat === 'pts' ? '#fdb927' : undefined }}>
                      {(s.pts / s.gp).toFixed(1)}
                    </td>
                    <td className="font-mono" style={{ fontWeight: leaderCat === 'reb' ? 700 : 400, color: leaderCat === 'reb' ? '#fdb927' : undefined }}>
                      {(s.reb / s.gp).toFixed(1)}
                    </td>
                    <td className="font-mono" style={{ fontWeight: leaderCat === 'ast' ? 700 : 400, color: leaderCat === 'ast' ? '#fdb927' : undefined }}>
                      {(s.ast / s.gp).toFixed(1)}
                    </td>
                    <td className="font-mono" style={{ fontWeight: leaderCat === 'stl' ? 700 : 400, color: leaderCat === 'stl' ? '#fdb927' : undefined }}>
                      {(s.stl / s.gp).toFixed(1)}
                    </td>
                    <td className="font-mono" style={{ fontWeight: leaderCat === 'blk' ? 700 : 400, color: leaderCat === 'blk' ? '#fdb927' : undefined }}>
                      {(s.blk / s.gp).toFixed(1)}
                    </td>
                    <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                      {s.fga > 0 ? ((s.fgm / s.fga) * 100).toFixed(1) + '%' : '-'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
