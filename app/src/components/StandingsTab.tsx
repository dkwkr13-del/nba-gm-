import { useState } from 'react';
import { Postseason } from './Postseason';
import { Award } from 'lucide-react';
import { sortConferenceStandings } from '../engine/playoffs';
import { useGameStore } from '../store/gameStore';
import type { Team } from '../types/game';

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
    season,
  } = useGameStore();
  const [leaderCat, setLeaderCat] = useState<'pts' | 'reb' | 'ast' | 'stl' | 'blk'>('pts');

  const east = sortConferenceStandings(teams, 'East');
  const west = sortConferenceStandings(teams, 'West');


  const leaders = Object.values(playerStats)
    .filter((s) => s.gp >= 1)
    .sort((a, b) => b[leaderCat] / b.gp - a[leaderCat] / a.gp)
    .slice(0, 10);

  return (
    <div className="po-page" style={{ display: 'grid',gridTemplateColumns:'minmax(0,1fr)', gap:18 }}>
      {playoffs&&<Postseason po={playoffs}/>}
      {/* Conference Standings */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: 18 }}>
        <StandingsTable title="EASTERN CONFERENCE" list={east} userTeamId={userTeamId} />
        <StandingsTable title="WESTERN CONFERENCE" list={west} userTeamId={userTeamId} />
      </div>

      {/* League Stat Leaders */}
      <div className="panel">
        <div className="panel-header">
          <h3 className="panel-title">
            <Award size={17} color="#fdb927" />
            {season} 리그 개인 스탯 리더 (TOP 10)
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
