import { useMemo, useState } from 'react';
import { Award, Crosshair, Play, ShieldAlert, Sparkles, Swords, Trophy, Tv } from 'lucide-react';
import { sortConferenceStandings } from '../engine/playoffs';
import {
  PLAYOFF_ADJUSTMENTS,
  analyzeSeriesMatchup,
  chooseAiSeriesAdjustment,
  getPlayoffAdjustmentMeta,
} from '../engine/playoffTacticsEngine';
import { useGameStore } from '../store/gameStore';
import type { PlayoffAdjustmentId, PlayoffSeries, Team } from '../types/game';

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
    startLivePlayoffGame,
    setActiveBoxScore,
  } = useGameStore();
  const [leaderCat, setLeaderCat] = useState<'pts' | 'reb' | 'ast' | 'stl' | 'blk'>('pts');
  const [previewAdj, setPreviewAdj] = useState<PlayoffAdjustmentId>('balanced_default');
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

  const activeUserAdj: PlayoffAdjustmentId = useMemo(() => {
    if (userActiveSeries && userTeam) {
      return userActiveSeries.highSeedId === userTeam.id
        ? (userActiveSeries.highAdjustment ?? 'balanced_default')
        : (userActiveSeries.lowAdjustment ?? 'balanced_default');
    }
    return previewAdj;
  }, [userActiveSeries, userTeam, previewAdj]);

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
    return analyzeSeriesMatchup(userTeam, scoutOpponent, activeUserAdj, activeAiAdj);
  }, [userTeam, scoutOpponent, activeUserAdj, activeAiAdj]);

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
      {/* ================= PLAYOFF SERIES TACTICAL ADJUSTMENT BOARD ================= */}
      {userTeam && scoutOpponent && matchupAnalysis && (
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
                ? `플레이오프 시리즈 전술 지휘실 · ${userActiveSeries.label} (G${userActiveSeries.highWins + userActiveSeries.lowWins + 1} 준비)`
                : '플레이오프 7전 4선승제 가상 매치업 & 시리즈 전술 스카우팅'}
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
            {/* Matchup Summary + Live Win Probability Meter */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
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
                  상대 AI 예상 대응 전술:{' '}
                  <span style={{ color: '#fdb927', fontWeight: 700 }}>
                    {getPlayoffAdjustmentMeta(activeAiAdj).shortTitle}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: 12 }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 700 }}>
                    <Crosshair size={13} style={{ display: 'inline', marginRight: 4, color: '#38bdf8' }} />
                    선택 전술 적용 시 시리즈 예상 승률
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
                  ⚡ 전술 효과: {matchupAnalysis.activeNote}
                </div>
              </div>
            </div>

            {/* 5 Tactical Adjustment Selector Cards */}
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
