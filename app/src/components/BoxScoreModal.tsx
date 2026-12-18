import { X } from 'lucide-react';
import { getSchemeLabel } from '../engine/tacticsMatchupEngine';
import { useGameStore } from '../store/gameStore';
import type { GameResult, PlayerBoxLine } from '../types/game';

interface BoxScoreModalProps {
  result: GameResult;
  onClose: () => void;
}

function fmtPct(m: number, a: number): string {
  if (a <= 0) return '—';
  return `${Math.round((m / a) * 100)}%`;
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
  const totals = lines.reduce(
    (acc, l) => {
      acc.min += l.min;
      acc.pts += l.pts;
      acc.reb += l.reb;
      acc.ast += l.ast;
      acc.stl += l.stl;
      acc.blk += l.blk;
      acc.tov += l.tov ?? 0;
      acc.pf += l.pf ?? 0;
      acc.fgm += l.fgm;
      acc.fga += l.fga;
      acc.tpm += l.tpm;
      acc.tpa += l.tpa;
      acc.ftm += l.ftm;
      acc.fta += l.fta;
      return acc;
    },
    { min: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, pf: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 }
  );

  return (
    <div style={{ marginTop: 16 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '8px 14px',
          background: 'var(--bg-elevated)',
          borderLeft: `4px solid ${color}`,
          fontFamily: 'var(--font-display)',
          fontSize: 16,
          fontWeight: 700,
        }}
      >
        <span>{title}</span>
        <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
          출전 {lines.length}명 · 총 {totals.min}분 · FG {fmtPct(totals.fgm, totals.fga)} · 3P {fmtPct(totals.tpm, totals.tpa)} · FT {fmtPct(totals.ftm, totals.fta)}
        </span>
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
              <th>TOV</th>
              <th>PF</th>
              <th>+/-</th>
              <th>FG</th>
              <th>3PT</th>
              <th>FT</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, idx) => {
              const isStarter = l.isStarter ?? idx < 5;
              const pm = l.plusMinus;
              return (
                <tr key={l.playerId}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                      <span
                        className="font-mono"
                        style={{
                          fontSize: 9.5,
                          padding: '1px 4px',
                          borderRadius: 4,
                          background: isStarter ? 'rgba(56, 189, 248, 0.16)' : 'rgba(148, 163, 184, 0.12)',
                          color: isStarter ? '#38bdf8' : 'var(--text-muted)',
                          fontWeight: 700,
                        }}
                        title={isStarter ? '선발 출전' : '벤치 출전'}
                      >
                        {isStarter ? 'S' : 'B'}
                      </span>
                      <button className="player-link" onClick={() => onSelectPlayer(l.playerId)}>
                        {l.name}
                      </button>
                      {l.fouledOut && (
                        <span className="badge badge-red" style={{ fontSize: 9, padding: '1px 4px' }}>
                          6F 퇴장
                        </span>
                      )}
                      {!l.fouledOut && l.foulTrouble && (
                        <span className="badge badge-amber" style={{ fontSize: 9, padding: '1px 4px' }}>
                          파울트러블
                        </span>
                      )}
                      {l.garbageTime && (
                        <span className="badge badge-muted" style={{ fontSize: 9, padding: '1px 4px' }}>
                          GT
                        </span>
                      )}
                    </div>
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
                  <td className="font-mono" style={{ color: (l.tov ?? 0) >= 4 ? '#fb7185' : 'var(--text-secondary)' }}>
                    {l.tov ?? '—'}
                  </td>
                  <td
                    className="font-mono"
                    style={{
                      color:
                        (l.pf ?? 0) >= 6
                          ? '#e8174b'
                          : (l.pf ?? 0) >= 4
                            ? '#fdb927'
                            : 'var(--text-secondary)',
                      fontWeight: (l.pf ?? 0) >= 5 ? 700 : 400,
                    }}
                  >
                    {l.pf ?? '—'}
                  </td>
                  <td
                    className="font-mono"
                    style={{
                      fontWeight: 700,
                      color:
                        pm === undefined
                          ? 'var(--text-muted)'
                          : pm > 0
                            ? '#4ade80'
                            : pm < 0
                              ? '#fb7185'
                              : 'var(--text-secondary)',
                    }}
                  >
                    {pm === undefined ? '—' : pm > 0 ? `+${pm}` : pm}
                  </td>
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
              );
            })}
            <tr style={{ background: 'rgba(15, 23, 42, 0.72)', fontWeight: 700 }}>
              <td colSpan={2} style={{ color: '#f8fafc' }}>
                팀 합계 ({lines.length}인 로테이션)
              </td>
              <td className="font-mono" style={{ color: '#38bdf8' }}>
                {totals.min}
              </td>
              <td className="font-mono" style={{ color: '#fdb927' }}>
                {totals.pts}
              </td>
              <td className="font-mono">{totals.reb}</td>
              <td className="font-mono">{totals.ast}</td>
              <td className="font-mono">{totals.stl}</td>
              <td className="font-mono">{totals.blk}</td>
              <td className="font-mono">{totals.tov}</td>
              <td className="font-mono">{totals.pf}</td>
              <td className="font-mono">—</td>
              <td className="font-mono" style={{ fontSize: 11.5 }}>
                {totals.fgm}-{totals.fga} ({fmtPct(totals.fgm, totals.fga)})
              </td>
              <td className="font-mono" style={{ fontSize: 11.5 }}>
                {totals.tpm}-{totals.tpa} ({fmtPct(totals.tpm, totals.tpa)})
              </td>
              <td className="font-mono" style={{ fontSize: 11.5 }}>
                {totals.ftm}-{totals.fta} ({fmtPct(totals.ftm, totals.fta)})
              </td>
            </tr>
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
  const tacSum = result.tacticalMatchupSummary;
  const halfSum = result.halftimeAdjustmentSummary;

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
              marginBottom: 12,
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

          {/* Phase 31: Match Realism Summary Badges (Altitude · 7x6 Tactical Matchup · Halftime · Garbage Time) */}
          {(result.garbageTimeTriggered || result.altitudeImpact || tacSum || halfSum) && (
            <div
              id="boxscore-realism-badges"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(15, 23, 42, 0.78)',
                border: '1px solid var(--border-subtle)',
                marginBottom: 14,
                fontSize: 11.5,
              }}
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {result.garbageTimeTriggered && (
                  <span className="badge badge-amber">
                    🧹 가비지타임 발동 (20점차+ · 주전 조기 휴식 &amp; 딥벤치 투입)
                  </span>
                )}
                {result.altitudeImpact?.isHighAltitude && (
                  <span className="badge badge-red">
                    🏔️ {result.altitudeImpact.city} 고지대 ({result.altitudeImpact.elevationM.toLocaleString()}m · 원정 4Q -{result.altitudeImpact.awayQ4PenaltyPct}%)
                  </span>
                )}
                {tacSum && (
                  <span className="badge badge-sky font-mono">
                    전술 상성: {home.abbr} {getSchemeLabel(tacSum.homeOffense)} vs {getSchemeLabel(tacSum.awayDefense)} ({tacSum.homeOffEdge >= 0 ? `+${tacSum.homeOffEdge.toFixed(1)}` : tacSum.homeOffEdge.toFixed(1)})
                    {' · '}
                    {away.abbr} {getSchemeLabel(tacSum.awayOffense)} vs {getSchemeLabel(tacSum.homeDefense)} ({tacSum.awayOffEdge >= 0 ? `+${tacSum.awayOffEdge.toFixed(1)}` : tacSum.awayOffEdge.toFixed(1)})
                  </span>
                )}
              </div>
              {halfSum && (
                <div style={{ color: 'var(--text-secondary)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <span>
                    <strong>{home.abbr} 하프타임:</strong> {halfSum.homeNote}
                  </span>
                  <span>
                    <strong>{away.abbr} 하프타임:</strong> {halfSum.awayNote}
                  </span>
                </div>
              )}
            </div>
          )}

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
