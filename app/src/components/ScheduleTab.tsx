import { Calendar, FastForward, FileText, Play, Trophy } from 'lucide-react';
import { useGameStore } from '../store/gameStore';
import { formatKoreanDate, getOvrTier } from '../utils/format';

export function ScheduleTab() {
  const {
    teams,
    userTeamId,
    schedule,
    recentResults,
    playoffs,
    simNextUserGame,
    advanceDays,
    simToRegularSeasonEnd,
    setActiveBoxScore,
    setActiveTab,
  } = useGameStore();

  const team = teams.find((t) => t.id === userTeamId);
  if (!team) return null;

  const userGames = schedule.filter((g) => g.homeTeamId === team.id || g.awayTeamId === team.id);
  const upcoming = userGames.filter((g) => !g.played);
  const nextGame = upcoming[0] ?? null;
  const nextOpp = nextGame
    ? teams.find((t) => t.id === (nextGame.homeTeamId === team.id ? nextGame.awayTeamId : nextGame.homeTeamId))
    : null;
  const regPlayed = userGames.filter((g) => !g.isPreseason && g.played).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Matchup Control Hero */}
      <div className="panel">
        <div className="panel-header">
          <h2 className="panel-title">
            <Calendar size={17} color="#38bdf8" />
            경기 센터 & 시즌 시뮬레이션 (정규시즌 {regPlayed} / 82경기)
          </h2>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {nextGame ? (
              <>
                <button id="btn-sim-next-game" className="btn btn-primary" onClick={simNextUserGame}>
                  <Play size={14} />
                  다음 경기 시뮬
                </button>
                <button id="btn-sim-7d" className="btn" onClick={() => advanceDays(7)}>
                  <FastForward size={14} />
                  1주 시뮬
                </button>
                <button id="btn-sim-30d" className="btn" onClick={() => advanceDays(30)}>
                  1개월 시뮬
                </button>
                <button id="btn-sim-reg-end" className="btn btn-sky" onClick={simToRegularSeasonEnd}>
                  정규시즌 끝까지
                </button>
              </>
            ) : (
              <button className="btn btn-primary" onClick={() => setActiveTab('standings')}>
                <Trophy size={14} />
                플레이오프 브래킷으로 이동
              </button>
            )}
          </div>
        </div>

        <div className="panel-body">
          {nextGame && nextOpp ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: 16,
                alignItems: 'center',
                padding: 16,
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-elevated)',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="team-monogram" style={{ width: 48, height: 48, fontSize: 20, background: team.colors.primary }}>
                  {team.abbr}
                </div>
                <div>
                  <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
                    {team.name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {team.wins}승 {team.losses}패 · OVR{' '}
                    <span className={`ovr-pill ovr-${getOvrTier(team.teamOvr)}`}>{team.teamOvr}</span>
                  </div>
                </div>
              </div>

              <div style={{ textAlign: 'center' }}>
                <span className={`badge ${nextGame.isPreseason ? 'badge-amber' : 'badge-sky'}`}>
                  {nextGame.isPreseason ? 'PRESEASON' : 'REGULAR SEASON'} ·{' '}
                  {nextGame.homeTeamId === team.id ? 'HOME' : 'AWAY'}
                </span>
                <div className="font-display" style={{ fontSize: 26, fontWeight: 700, marginTop: 4 }}>
                  VS
                </div>
                <div className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  {formatKoreanDate(nextGame.date)}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 12 }}>
                <div style={{ textAlign: 'right' }}>
                  <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
                    {nextOpp.name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {nextOpp.wins}승 {nextOpp.losses}패 · OVR{' '}
                    <span className={`ovr-pill ovr-${getOvrTier(nextOpp.teamOvr)}`}>{nextOpp.teamOvr}</span>
                  </div>
                </div>
                <div className="team-monogram" style={{ width: 48, height: 48, fontSize: 20, background: nextOpp.colors.primary }}>
                  {nextOpp.abbr}
                </div>
              </div>
            </div>
          ) : (
            <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
              2026-27 정규시즌 82경기가 모두 종료되었습니다.{' '}
              {playoffs?.championId ? '시즌이 완료되었습니다.' : '순위표 & 플레이오프 탭에서 포스트시즌을 진행하세요.'}
            </div>
          )}
        </div>
      </div>

      {/* Recent Results & Upcoming Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 18 }}>
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">최근 경기 결과 ({recentResults.length})</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>날짜</th>
                  <th>매치업</th>
                  <th>결과</th>
                  <th>박스스코어</th>
                </tr>
              </thead>
              <tbody>
                {recentResults.length === 0 ? (
                  <tr>
                    <td colSpan={4} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 24 }}>
                      아직 진행된 경기가 없습니다. 상단의 [다음 경기 시뮬]을 눌러 시작하세요.
                    </td>
                  </tr>
                ) : (
                  recentResults.slice(0, 15).map((r) => {
                    const userIsHome = r.homeTeamId === team.id;
                    const won =
                      (userIsHome && r.homeScore > r.awayScore) || (!userIsHome && r.awayScore > r.homeScore);
                    return (
                      <tr key={r.gameId}>
                        <td className="font-mono" style={{ fontSize: 12 }}>
                          {r.date}
                        </td>
                        <td>
                          <strong>
                            {r.awayTeamId} @ {r.homeTeamId}
                          </strong>{' '}
                          {r.isPreseason && <span className="badge badge-muted">PRE</span>}
                        </td>
                        <td>
                          <span className={`badge ${won ? 'badge-green' : 'badge-red'}`} style={{ marginRight: 6 }}>
                            {won ? 'W' : 'L'}
                          </span>
                          <span className="font-mono">
                            {r.awayScore}-{r.homeScore}
                            {r.overtime ? ' OT' : ''}
                          </span>
                        </td>
                        <td>
                          <button className="btn btn-sm" onClick={() => setActiveBoxScore(r)}>
                            <FileText size={12} />
                            보기
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">다가오는 일정 (다음 15경기)</h3>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>날짜</th>
                  <th>구분</th>
                  <th>상대팀</th>
                  <th>상대 OVR</th>
                </tr>
              </thead>
              <tbody>
                {upcoming.slice(0, 15).map((g) => {
                  const isHome = g.homeTeamId === team.id;
                  const opp = teams.find((t) => t.id === (isHome ? g.awayTeamId : g.homeTeamId))!;
                  return (
                    <tr key={g.id}>
                      <td className="font-mono" style={{ fontSize: 12 }}>
                        {g.date}
                      </td>
                      <td>
                        <span className={`badge ${g.isPreseason ? 'badge-amber' : 'badge-muted'}`}>
                          {g.isPreseason ? '프리시즌' : isHome ? 'HOME' : 'AWAY'}
                        </span>
                      </td>
                      <td>
                        <strong>
                          {isHome ? 'vs' : '@'} {opp.name}
                        </strong>
                      </td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(opp.teamOvr)}`}>{opp.teamOvr}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
