import { X } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import type { GameResult, PlayerBoxLine } from '../types/game';

interface BoxScoreModalProps {
  result: GameResult;
  onClose: () => void;
}

function BoxTable({
  title,
  color,
  lines,
  onSelectPlayer,
}: {
  title: string;
  color: string;
  lines: PlayerBoxLine[];
  onSelectPlayer: (id: string) => void;
}) {
  return (
    <div style={{ marginTop: 16 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '8px 14px',
          background: 'var(--bg-elevated)',
          borderLeft: `4px solid ${color}`,
          fontFamily: 'var(--font-display)',
          fontSize: 17,
          fontWeight: 700,
        }}
      >
        {title}
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>선수</th>
              <th>POS</th>
              <th>MIN</th>
              <th>PTS</th>
              <th>REB</th>
              <th>AST</th>
              <th>STL</th>
              <th>BLK</th>
              <th>FG</th>
              <th>3PT</th>
              <th>FT</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.playerId}>
                <td>
                  <button className="player-link" onClick={() => onSelectPlayer(l.playerId)}>
                    {l.name}
                  </button>
                </td>
                <td>{l.pos}</td>
                <td className="font-mono">{l.min}</td>
                <td className="font-mono" style={{ fontWeight: 700, color: 'var(--accent-gold)' }}>
                  {l.pts}
                </td>
                <td className="font-mono">{l.reb}</td>
                <td className="font-mono">{l.ast}</td>
                <td className="font-mono">{l.stl}</td>
                <td className="font-mono">{l.blk}</td>
                <td className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {l.fgm}-{l.fga}
                </td>
                <td className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {l.tpm}-{l.tpa}
                </td>
                <td className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {l.ftm}-{l.fta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function BoxScoreModal({ result, onClose }: BoxScoreModalProps) {
  const { teams, openPlayerProfile } = useGameStore();
  const home = teams.find((t) => t.id === result.homeTeamId);
  const away = teams.find((t) => t.id === result.awayTeamId);
  if (!home || !away) return null;

  const qHeaders = result.overtime ? ['Q1', 'Q2', 'Q3', 'Q4', 'OT', 'FINAL'] : ['Q1', 'Q2', 'Q3', 'Q4', 'FINAL'];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div>
            <h2 className="panel-title">
              BOX SCORE · {result.date}{' '}
              {result.isPreseason
                ? '(프리시즌)'
                : result.eventLabel
                  ? `(${result.eventLabel})`
                  : result.roundLabel
                    ? `(${result.roundLabel})`
                    : '(정규시즌)'}
            </h2>
          </div>
          <button id="btn-close-boxscore" className="btn btn-sm" onClick={onClose}>
            <X size={14} />
            닫기
          </button>
        </div>

        <div className="panel-body">
          {/* Scoreboard Banner */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr auto 1fr',
              alignItems: 'center',
              gap: 16,
              padding: '16px 20px',
              borderRadius: 'var(--radius-md)',
              background: 'var(--bg-elevated)',
              marginBottom: 16,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="team-monogram" style={{ background: away.colors.primary }}>
                {away.abbr}
              </div>
              <div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
                  {away.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>AWAY</div>
              </div>
            </div>

            <div style={{ textAlign: 'center' }}>
              <div className="font-display" style={{ fontSize: 38, fontWeight: 700, letterSpacing: '0.04em' }}>
                <span style={{ color: result.awayScore > result.homeScore ? '#fdb927' : '#94a3b8' }}>
                  {result.awayScore}
                </span>
                <span style={{ margin: '0 10px', color: 'var(--text-muted)' }}>:</span>
                <span style={{ color: result.homeScore > result.awayScore ? '#fdb927' : '#94a3b8' }}>
                  {result.homeScore}
                </span>
              </div>
              <div className="badge badge-muted">{result.overtime ? 'FINAL / OT' : 'FINAL'}</div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12 }}>
              <div style={{ textAlign: 'right' }}>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
                  {home.name}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>HOME</div>
              </div>
              <div className="team-monogram" style={{ background: home.colors.primary }}>
                {home.abbr}
              </div>
            </div>
          </div>

          {/* Quarter Breakdown */}
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>TEAM</th>
                  {qHeaders.map((q) => (
                    <th key={q}>{q}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <strong>{away.abbr}</strong>
                  </td>
                  {result.awayQuarters.map((q, idx) => (
                    <td key={idx} className="font-mono">
                      {q}
                    </td>
                  ))}
                  <td className="font-mono" style={{ fontWeight: 700 }}>
                    {result.awayScore}
                  </td>
                </tr>
                <tr>
                  <td>
                    <strong>{home.abbr}</strong>
                  </td>
                  {result.homeQuarters.map((q, idx) => (
                    <td key={idx} className="font-mono">
                      {q}
                    </td>
                  ))}
                  <td className="font-mono" style={{ fontWeight: 700 }}>
                    {result.homeScore}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <BoxTable title={`${away.name} (AWAY)`} color={away.colors.primary} lines={result.awayBox} onSelectPlayer={openPlayerProfile} />
          <BoxTable title={`${home.name} (HOME)`} color={home.colors.primary} lines={result.homeBox} onSelectPlayer={openPlayerProfile} />
        </div>
      </div>
    </div>
  );
}
