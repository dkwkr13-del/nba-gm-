import { Activity, Briefcase, Flame, ScrollText } from 'lucide-react';
import { useGameStore } from '../store/gameStore';

export function FrontOfficeTab() {
  const { teams, userTeamId, logs } = useGameStore();
  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const leagueInjuries = teams.flatMap((t) =>
    t.players
      .filter((p) => p.injury)
      .map((p) => ({ teamAbbr: t.abbr, teamColor: t.colors.primary, player: p }))
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div className="kpi-grid">
        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Briefcase size={16} color="#38bdf8" />
              프런트 오피스 & GM
            </h2>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>단장 (GM)</span>
              <strong>{team.gm.name}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>2026-27 초기 기조</span>
              <span className="badge badge-sky">{team.gm.direction}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>재정 성향 (§70-B)</span>
              <span>{team.gm.financeStyle}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>트레이드 스탠스</span>
              <span style={{ color: 'var(--text-secondary)' }}>{team.gm.tradeStance}</span>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h2 className="panel-title">
              <Flame size={16} color="#f97316" />
              코칭 스태프 & 핫시트 (§22)
            </h2>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 13 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>감독 (Head Coach)</span>
              <strong>{team.coach.name}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>코칭 유형</span>
              <span className="badge badge-amber">{team.coach.archetype}</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>특징</span>
              <span style={{ color: 'var(--text-secondary)' }}>{team.coach.note}</span>
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                <span style={{ color: 'var(--text-muted)' }}>핫시트 게이지 (100 도달 시 경질)</span>
                <span className="font-mono">{team.coach.hotSeat} / 100</span>
              </div>
              <div className="rating-bar-bg">
                <div
                  className="rating-bar-fill"
                  style={{
                    width: `${team.coach.hotSeat}%`,
                    background: team.coach.hotSeat >= 50 ? '#e8174b' : '#22c55e',
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <ScrollText size={16} color="#fdb927" />
            구단 프런트 활동 로그
          </h2>
        </div>
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {logs.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>기록된 활동이 없습니다.</div>
          ) : (
            logs.slice(0, 15).map((log) => (
              <div
                key={log.id}
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'center',
                  padding: '8px 10px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-elevated)',
                  fontSize: 13,
                }}
              >
                <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {log.date}
                </span>
                <span>{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Activity size={16} color="#fb7185" />
            리그 전체 2026-27 프리시즌 초기 부상·재활 리포트 ({leagueInjuries.length}명)
          </h2>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>팀</th>
                <th>선수명</th>
                <th>부상 부위</th>
                <th>복귀 전망 / 관리 상태</th>
              </tr>
            </thead>
            <tbody>
              {leagueInjuries.map(({ teamAbbr, teamColor, player }) => (
                <tr key={player.id}>
                  <td>
                    <span
                      className="team-monogram"
                      style={{ width: 28, height: 24, fontSize: 11, background: teamColor }}
                    >
                      {teamAbbr}
                    </span>
                  </td>
                  <td>
                    <strong>{player.name}</strong>
                  </td>
                  <td>{player.injury?.injury}</td>
                  <td style={{ color: player.injury?.severity === 'season' ? '#fb7185' : 'var(--text-secondary)' }}>
                    {player.injury?.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
