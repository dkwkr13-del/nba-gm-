import { useState } from 'react';
import { X } from 'lucide-react';
import {
  getSchemeLabel,
} from '../../state/facades/matchFacade';
import { useGameStore } from '../../state/gameStore';
import type { GameResult, PlayerBoxLine } from '../../types/game';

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
    <div style={{ marginTop: 10 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          padding: '6px 12px',
          background: 'var(--bg-elevated)',
          borderLeft: `4px solid ${color}`,
          fontFamily: 'var(--font-display)',
          fontSize: 14.5,
          fontWeight: 700,
        }}
      >
        <span>{title}</span>
        <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 600 }}>
          출전 {lines.length}명 · 총 {totals.min}분 · FG {fmtPct(totals.fgm, totals.fga)} · 3P {fmtPct(totals.tpm, totals.tpa)} · FT {fmtPct(totals.ftm, totals.fta)}
        </span>
      </div>
      <div className="table-wrap" style={{ overflow: 'visible' }}>
        <table className="data-table">
          <thead style={{ position: 'sticky', top: 0, zIndex: 2, background: '#0f172a' }}>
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
  const [teamFilter, setTeamFilter] = useState<'both' | 'away' | 'home'>('both');
  const home = teams.find((t) => t.id === result.homeTeamId);
  const away = teams.find((t) => t.id === result.awayTeamId);
  if (!home || !away) return null;

  const qHeaders = result.overtime ? ['Q1', 'Q2', 'Q3', 'Q4', 'OT', 'FINAL'] : ['Q1', 'Q2', 'Q3', 'Q4', 'FINAL'];
  const tacSum = result.tacticalMatchupSummary;
  const halfSum = result.halftimeAdjustmentSummary;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        id="boxscore-modal-card"
        className="modal-card modal-card-wide"
        style={{
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header Bar */}
        <div className="panel-header" style={{ flexShrink: 0, padding: '10px 16px' }}>
          <div>
            <h2 className="panel-title" style={{ fontSize: 15 }}>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div className="filter-group">
              {(
                [
                  { id: 'both', label: '양 팀 전체' },
                  { id: 'away', label: `${away.abbr} (AWAY)` },
                  { id: 'home', label: `${home.abbr} (HOME)` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  id={`btn-boxscore-view-${opt.id}`}
                  type="button"
                  className={`filter-btn ${teamFilter === opt.id ? 'active' : ''}`}
                  style={{ height: 26, padding: '0 9px', fontSize: 11 }}
                  onClick={() => setTeamFilter(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button id="btn-close-boxscore" className="btn btn-sm" onClick={onClose}>
              <X size={14} />
              닫기
            </button>
          </div>
        </div>

        {/* Phase 32: Pinned Top Scoreboard + Quarter Strip + Realism Badges */}
        <div
          id="boxscore-pinned-summary"
          style={{
            flexShrink: 0,
            padding: '10px 16px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'rgba(10, 14, 26, 0.96)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          {/* Compact Scoreboard + Quarter Grid side-by-side */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(320px, 1.35fr) minmax(240px, 1fr)',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr auto 1fr',
                alignItems: 'center',
                gap: 10,
                padding: '10px 14px',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-elevated)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div className="team-monogram" style={{ width: 32, height: 32, fontSize: 12, background: away.colors.primary }}>
                  {away.abbr}
                </div>
                <div>
                  <div className="font-display" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.15 }}>
                    {away.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>AWAY</div>
                </div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <div className="font-display" style={{ fontSize: 28, fontWeight: 700, letterSpacing: '0.03em', lineHeight: 1 }}>
                  <span style={{ color: result.awayScore > result.homeScore ? '#fdb927' : '#94a3b8' }}>
                    {result.awayScore}
                  </span>
                  <span style={{ margin: '0 6px', color: 'var(--text-muted)' }}>:</span>
                  <span style={{ color: result.homeScore > result.awayScore ? '#fdb927' : '#94a3b8' }}>
                    {result.homeScore}
                  </span>
                </div>
                <div className="badge badge-muted" style={{ fontSize: 9.5, marginTop: 3 }}>
                  {result.overtime ? 'FINAL / OT' : 'FINAL'}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 9 }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="font-display" style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.15 }}>
                    {home.name}
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>HOME</div>
                </div>
                <div className="team-monogram" style={{ width: 32, height: 32, fontSize: 12, background: home.colors.primary }}>
                  {home.abbr}
                </div>
              </div>
            </div>

            {/* Compact Quarter Breakdown */}
            <div className="table-wrap" style={{ margin: 0 }}>
              <table className="data-table" style={{ fontSize: 11.5 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '4px 8px' }}>TEAM</th>
                    {qHeaders.map((q) => (
                      <th key={q} style={{ padding: '4px 8px' }}>
                        {q}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ padding: '4px 8px' }}>
                      <strong>{away.abbr}</strong>
                    </td>
                    {result.awayQuarters.map((q, idx) => (
                      <td key={idx} className="font-mono" style={{ padding: '4px 8px' }}>
                        {q}
                      </td>
                    ))}
                    <td className="font-mono" style={{ padding: '4px 8px', fontWeight: 700, color: result.awayScore > result.homeScore ? '#fdb927' : undefined }}>
                      {result.awayScore}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ padding: '4px 8px' }}>
                      <strong>{home.abbr}</strong>
                    </td>
                    {result.homeQuarters.map((q, idx) => (
                      <td key={idx} className="font-mono" style={{ padding: '4px 8px' }}>
                        {q}
                      </td>
                    ))}
                    <td className="font-mono" style={{ padding: '4px 8px', fontWeight: 700, color: result.homeScore > result.awayScore ? '#fdb927' : undefined }}>
                      {result.homeScore}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Phase 31/32: Pinned Match Realism Summary Badges */}
          {(result.garbageTimeTriggered || result.altitudeImpact || tacSum || halfSum) && (
            <div
              id="boxscore-realism-badges"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                padding: '7px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid var(--border-subtle)',
                fontSize: 11,
              }}
            >
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {result.garbageTimeTriggered && (
                  <span className="badge badge-amber" style={{ fontSize: 10.5 }}>
                    🧹 가비지타임 (20점차+ · 딥벤치 투입)
                  </span>
                )}
                {result.altitudeImpact?.isHighAltitude && (
                  <span className="badge badge-red" style={{ fontSize: 10.5 }}>
                    🏔️ {result.altitudeImpact.city} 고지대 ({result.altitudeImpact.elevationM.toLocaleString()}m · 원정 4Q -{result.altitudeImpact.awayQ4PenaltyPct}%)
                  </span>
                )}
                {tacSum && (
                  <span className="badge badge-sky font-mono" style={{ fontSize: 10.5 }}>
                    전술 상성: {home.abbr} {getSchemeLabel(tacSum.homeOffense)} vs {getSchemeLabel(tacSum.awayDefense)} ({tacSum.homeOffEdge >= 0 ? `+${tacSum.homeOffEdge.toFixed(1)}` : tacSum.homeOffEdge.toFixed(1)})
                    {' · '}
                    {away.abbr} {getSchemeLabel(tacSum.awayOffense)} vs {getSchemeLabel(tacSum.homeDefense)} ({tacSum.awayOffEdge >= 0 ? `+${tacSum.awayOffEdge.toFixed(1)}` : tacSum.awayOffEdge.toFixed(1)})
                  </span>
                )}
              </div>
              {halfSum && (
                <div style={{ color: 'var(--text-secondary)', display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11 }}>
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
        </div>

        {/* Dedicated Independently Scrollable Box Tables Pane */}
        <div
          id="boxscore-tables-scroll"
          className="panel-body"
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '6px 16px 16px',
          }}
        >
          {(teamFilter === 'both' || teamFilter === 'away') && (
            <BoxTable
              title={`${away.name} (AWAY)`}
              color={away.colors.primary}
              lines={result.awayBox}
              onSelectPlayer={openPlayerProfile}
            />
          )}
          {(teamFilter === 'both' || teamFilter === 'home') && (
            <BoxTable
              title={`${home.name} (HOME)`}
              color={home.colors.primary}
              lines={result.homeBox}
              onSelectPlayer={openPlayerProfile}
            />
          )}
        </div>
      </div>
    </div>
  );
}

