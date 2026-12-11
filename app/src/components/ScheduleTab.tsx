import { useMemo, useState } from 'react';
import {
  Calendar,
  FastForward,
  FileText,
  Flame,
  Play,
  Sparkles,
  Trophy,
  Tv,
  Zap,
} from 'lucide-react';
import {
  computeCupGroupStandings,
  computeCupQualifiers,
  reconstructNbaCupFromSchedule,
} from '../engine/nbaCupEngine';
import { daysBetweenIso, getUpcomingBackToBackDates } from '../engine/medicalEngine';
import { analyzeScheduleMetrics, getSeasonCalendarMeta } from '../engine/schedule';
import { useGameStore } from '../store/gameStore';
import type { ScheduledGame } from '../types/game';
import { formatKoreanDate, getOvrTier } from '../utils/format';

type ScheduleSubTab = 'main' | 'cup' | 'events';
type UpcomingFilter = 'all' | 'events' | 'b2b';

function renderEventBadge(g: Pick<ScheduledGame, 'isPreseason' | 'eventType' | 'eventLabel'>) {
  if (g.isPreseason) return <span className="badge badge-muted">프리시즌</span>;
  switch (g.eventType) {
    case 'opening_night':
      return <span className="badge badge-amber">🌟 개막전</span>;
    case 'nba_cup_group':
      return <span className="badge event-badge-cup">🏆 NBA 컵</span>;
    case 'nba_cup_qf':
      return <span className="badge event-badge-cup">🏆 컵 8강</span>;
    case 'nba_cup_sf':
      return <span className="badge event-badge-cup">🎰 컵 4강</span>;
    case 'nba_cup_final':
      return <span className="badge event-badge-cup">🏆 컵 결승</span>;
    case 'christmas':
      return <span className="badge event-badge-xmas">🎄 크리스마스</span>;
    case 'mlk_day':
      return <span className="badge badge-sky">🎖️ MLK 데이</span>;
    default:
      return null;
  }
}

export function ScheduleTab() {
  const {
    season,
    seasonStartYear,
    currentDate,
    teams,
    userTeamId,
    schedule,
    nbaCup,
    showcaseResults,
    recentResults,
    playoffs,
    simNextUserGame,
    startLiveNextGame,
    advanceDays,
    simToRegularSeasonEnd,
    setActiveBoxScore,
    setActiveTab,
  } = useGameStore();

  const [subTab, setSubTab] = useState<ScheduleSubTab>('main');
  const [upcomingFilter, setUpcomingFilter] = useState<UpcomingFilter>('all');

  const team = teams.find((t) => t.id === userTeamId);
  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const calMeta = useMemo(() => getSeasonCalendarMeta(seasonStartYear), [seasonStartYear]);

  const activeCup = useMemo(
    () => nbaCup ?? reconstructNbaCupFromSchedule(season, teams, schedule, seasonStartYear),
    [nbaCup, season, teams, schedule, seasonStartYear]
  );

  const scheduleAudit = useMemo(
    () => analyzeScheduleMetrics(schedule, teams, seasonStartYear),
    [schedule, teams, seasonStartYear]
  );

  const userB2BDates = useMemo(() => {
    if (!userTeamId) return new Set<string>();
    const regDates = schedule
      .filter((g) => !g.isPreseason && g.countsForStandings !== false && (g.homeTeamId === userTeamId || g.awayTeamId === userTeamId))
      .map((g) => g.date)
      .sort();
    const set = new Set<string>();
    for (let i = 1; i < regDates.length; i++) {
      if (daysBetweenIso(regDates[i - 1], regDates[i]) === 1) {
        set.add(regDates[i]);
      }
    }
    return set;
  }, [schedule, userTeamId]);

  const remainingB2Bs = useMemo(
    () => (userTeamId ? getUpcomingBackToBackDates(schedule, userTeamId, currentDate) : []),
    [schedule, userTeamId, currentDate]
  );

  const cupStandings = useMemo(
    () => computeCupGroupStandings(activeCup, schedule),
    [activeCup, schedule]
  );
  const cupQualifiers = useMemo(
    () => computeCupQualifiers(activeCup, schedule),
    [activeCup, schedule]
  );

  const resultLookup = useMemo(() => {
    const map = new Map(Object.entries(showcaseResults));
    for (const r of recentResults) {
      if (!map.has(r.gameId)) map.set(r.gameId, r);
    }
    return map;
  }, [showcaseResults, recentResults]);

  if (!team) return null;

  const userGames = schedule.filter((g) => g.homeTeamId === team.id || g.awayTeamId === team.id);
  const upcomingAll = userGames.filter((g) => !g.played);
  const nextGame = upcomingAll[0] ?? null;
  const nextOpp = nextGame
    ? teamMap.get(nextGame.homeTeamId === team.id ? nextGame.awayTeamId : nextGame.homeTeamId) ?? null
    : null;
  const regPlayed = userGames.filter((g) => !g.isPreseason && g.countsForStandings !== false && g.played).length;

  const userAudit = scheduleAudit.perTeam.find((a) => a.teamId === team.id);
  const userCupGroup = Object.entries(activeCup.groups).find(([, ids]) => ids.includes(team.id))?.[0] ?? '-';
  const userCupStanding = (cupStandings[userCupGroup] ?? []).find((r) => r.teamId === team.id);
  const userCupRank = (cupStandings[userCupGroup] ?? []).findIndex((r) => r.teamId === team.id) + 1;

  const cupGroupGames = schedule.filter((g) => g.eventType === 'nba_cup_group');
  const cupGroupPlayed = cupGroupGames.filter((g) => g.played).length;

  const upcomingFiltered = upcomingAll.filter((g) => {
    if (upcomingFilter === 'b2b') return userB2BDates.has(g.date);
    if (upcomingFilter === 'events') return Boolean(g.eventType && g.eventType !== 'regular' && g.eventType !== 'preseason');
    return true;
  });

  const userRecentResults = recentResults.filter((r) => r.homeTeamId === team.id || r.awayTeamId === team.id);
  const xmasGames = schedule.filter((g) => g.date === calMeta.christmasDate);
  const openingGames = schedule.filter((g) => g.eventType === 'opening_night');

  const cupStageLabel: Record<typeof activeCup.stage, string> = {
    group: `조별리그 (${cupGroupPlayed}/${cupGroupGames.length})`,
    qf: '8강 토너먼트 진행 중',
    sf: '라스베이거스 4강',
    final: '라스베이거스 결승전',
    complete: `${teamMap.get(activeCup.championId ?? '')?.abbr ?? activeCup.championId} 우승 확정`,
  };

  const renderKnockoutCard = (mId: string) => {
    const m = activeCup.knockout.find((k) => k.id === mId);
    if (!m) return null;
    const home = m.homeTeamId ? teamMap.get(m.homeTeamId) : null;
    const away = m.awayTeamId ? teamMap.get(m.awayTeamId) : null;
    const box = m.gameId ? resultLookup.get(m.gameId) : undefined;
    const isFinal = m.round === 'final';
    const involvesUser = m.homeTeamId === team.id || m.awayTeamId === team.id;

    return (
      <div
        key={m.id}
        className={`cup-match-card ${isFinal ? 'cup-match-final' : ''} ${involvesUser ? 'cup-match-user' : ''}`}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, marginBottom: 8 }}>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: isFinal ? '#fdb927' : 'var(--accent-sky)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            title={m.label}
          >
            {m.label}
          </span>
          <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {m.date.slice(5)}
          </span>
        </div>

        {[
          { t: home, seed: m.homeSeed, score: m.homeScore, isWin: Boolean(m.winnerId && m.winnerId === m.homeTeamId) },
          { t: away, seed: m.awaySeed, score: m.awayScore, isWin: Boolean(m.winnerId && m.winnerId === m.awayTeamId) },
        ].map((side, idx) => (
          <div
            key={idx}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '5px 8px',
              borderRadius: 6,
              marginBottom: idx === 0 ? 4 : 0,
              background: side.isWin ? 'rgba(253, 185, 39, 0.14)' : 'var(--bg-surface)',
              border: side.isWin ? '1px solid rgba(253, 185, 39, 0.45)' : '1px solid var(--border-subtle)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {side.t ? (
                <>
                  <span
                    className="team-monogram"
                    style={{ width: 22, height: 22, fontSize: 9.5, background: side.t.colors.primary }}
                  >
                    {side.t.abbr}
                  </span>
                  <span style={{ fontWeight: side.isWin ? 800 : 600, fontSize: 12.5 }}>
                    {side.seed ? `#${side.seed} ` : ''}
                    {side.t.abbr}
                  </span>
                  {side.t.id === team.id && <span className="badge badge-amber" style={{ fontSize: 9.5 }}>MY</span>}
                </>
              ) : (
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {side.seed ? `#${side.seed} 시드 미정` : '진출팀 대기 중'}
                </span>
              )}
            </div>
            <span className="font-mono" style={{ fontSize: 13, fontWeight: 700, color: side.isWin ? '#fdb927' : 'var(--text-primary)' }}>
              {side.score !== undefined ? side.score : '-'}
            </span>
          </div>
        ))}

        {box && (
          <button
            className="btn btn-sm"
            style={{ marginTop: 8, width: '100%', justifyContent: 'center' }}
            onClick={() => setActiveBoxScore(box)}
          >
            <FileText size={12} />
            박스스코어 보기
          </button>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top 4-Card Season Schedule & NBA Cup KPI Strip */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">정규시즌 진행 ({season})</div>
          <div className="kpi-value font-mono">
            {regPlayed} / 82<span style={{ fontSize: 14, color: 'var(--text-secondary)', marginLeft: 4 }}>경기</span>
          </div>
          <div className="kpi-sub">
            홈 41 · 원정 41 · 현재 {team.wins}승 {team.losses}패
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">팀 백투백(B2B) 연전 일정</div>
          <div className="kpi-value font-mono" style={{ color: '#38bdf8' }}>
            {userAudit?.b2bCount ?? 0}회
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginLeft: 6 }}>
              (리그 평균 {scheduleAudit.avgB2B}회)
            </span>
          </div>
          <div className="kpi-sub">
            잔여 {remainingB2Bs.length}회 · 3일 연속 경기 {userAudit?.threeInThreeCount ?? 0}회 (차단 완료)
          </div>
        </div>

        <div
          className="kpi-card"
          style={{ cursor: 'pointer', borderColor: subTab === 'cup' ? '#fdb927' : undefined }}
          onClick={() => setSubTab('cup')}
        >
          <div className="kpi-label">🏆 EMIRATES NBA 컵</div>
          <div className="kpi-value" style={{ fontSize: 18, color: '#fdb927' }}>
            {cupStageLabel[activeCup.stage]}
          </div>
          <div className="kpi-sub">
            {userCupGroup} {userCupRank > 0 ? `${userCupRank}위` : ''} (
            {userCupStanding?.wins ?? 0}승 {userCupStanding?.losses ?? 0}패 · 득실{' '}
            {(userCupStanding?.pointDiff ?? 0) >= 0 ? `+${userCupStanding?.pointDiff ?? 0}` : userCupStanding?.pointDiff})
          </div>
        </div>

        <div
          className="kpi-card"
          style={{ cursor: 'pointer', borderColor: subTab === 'events' ? '#e8174b' : undefined }}
          onClick={() => setSubTab('events')}
        >
          <div className="kpi-label">🎄 주요 스페셜 데이</div>
          <div className="kpi-value" style={{ fontSize: 18 }}>
            크리스마스 {xmasGames.length}대 빅매치
          </div>
          <div className="kpi-sub">
            12/24 휴무 · 12/25 단독 편성 · 올스타 {calMeta.allStarStartDate.slice(5)}~{calMeta.allStarEndDate.slice(5)}
          </div>
        </div>
      </div>

      {/* Sub-Navigation & Simulation Controls Bar */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              id="tab-sched-main"
              className={`btn btn-sm ${subTab === 'main' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('main')}
            >
              <Calendar size={13} />
              일정 & 경기
            </button>
            <button
              id="tab-sched-cup"
              className={`btn btn-sm ${subTab === 'cup' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('cup')}
            >
              <Trophy size={13} />
              Emirates NBA 컵
            </button>
            <button
              id="tab-sched-events"
              className={`btn btn-sm ${subTab === 'events' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('events')}
            >
              <Sparkles size={13} />
              크리스마스 · 리그 이벤트
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {nextGame ? (
              <>
                <button
                  id="btn-live-match"
                  className="btn btn-sm"
                  style={{
                    borderColor: 'rgba(253, 185, 39, 0.6)',
                    background: 'rgba(253, 185, 39, 0.16)',
                    color: '#fdb927',
                    fontWeight: 700,
                  }}
                  onClick={startLiveNextGame}
                >
                  <Tv size={13} />
                  실시간 경기 지휘
                </button>
                <button id="btn-sim-next-game" className="btn btn-primary btn-sm" onClick={simNextUserGame}>
                  <Play size={13} />
                  다음 경기 시뮬
                </button>
                <button id="btn-sim-7d" className="btn btn-sm" onClick={() => advanceDays(7)}>
                  <FastForward size={13} />
                  1주 시뮬
                </button>
                <button id="btn-sim-30d" className="btn btn-sm" onClick={() => advanceDays(30)}>
                  1개월 시뮬
                </button>
                <button id="btn-sim-reg-end" className="btn btn-sky btn-sm" onClick={simToRegularSeasonEnd}>
                  정규시즌 끝까지
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-sm" onClick={() => setActiveTab('standings')}>
                <Trophy size={13} />
                플레이오프 브래킷으로 이동
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ================= SUB-TAB 1: MAIN SCHEDULE & RESULTS ================= */}
      {subTab === 'main' && (
        <>
          {/* Next Matchup Hero */}
          <div className="panel">
            <div className="panel-body">
              {nextGame && nextOpp ? (
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                    gap: 16,
                    alignItems: 'center',
                    padding: 16,
                    borderRadius: 'var(--radius-md)',
                    background: 'var(--bg-elevated)',
                    border:
                      nextGame.eventType === 'christmas'
                        ? '1px solid rgba(232, 23, 75, 0.5)'
                        : nextGame.eventType?.startsWith('nba_cup')
                          ? '1px solid rgba(253, 185, 39, 0.5)'
                          : '1px solid var(--border-subtle)',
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
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 6, flexWrap: 'wrap', marginBottom: 4 }}>
                      {renderEventBadge(nextGame) ?? (
                        <span className="badge badge-sky">정규시즌</span>
                      )}
                      <span className="badge badge-muted">
                        {nextGame.homeTeamId === team.id ? '홈 (HOME)' : '원정 (AWAY)'}
                      </span>
                      {userB2BDates.has(nextGame.date) && (
                        <span className="badge event-badge-b2b">
                          <Zap size={10} /> B2B 연전
                        </span>
                      )}
                    </div>
                    <div className="font-display" style={{ fontSize: 26, fontWeight: 700, marginTop: 2 }}>
                      VS
                    </div>
                    <div className="font-mono" style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                      {formatKoreanDate(nextGame.date)}
                      {nextGame.eventLabel && nextGame.eventType !== 'regular' && nextGame.eventType !== 'preseason'
                        ? ` · ${nextGame.eventLabel}`
                        : ''}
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
                  {season} 정규시즌 82경기가 모두 종료되었습니다.{' '}
                  {playoffs?.championId ? '시즌이 완료되었습니다.' : '순위표 & 플레이오프 탭에서 포스트시즌을 진행하세요.'}
                </div>
              )}
            </div>
          </div>

          {/* Recent Results & Upcoming Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: 18 }}>
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">최근 경기 결과 ({userRecentResults.length})</h3>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>날짜</th>
                      <th>매치업 / 구분</th>
                      <th>결과</th>
                      <th>박스스코어</th>
                    </tr>
                  </thead>
                  <tbody>
                    {userRecentResults.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 24 }}>
                          아직 진행된 경기가 없습니다. 상단의 [다음 경기 시뮬]을 눌러 시작하세요.
                        </td>
                      </tr>
                    ) : (
                      userRecentResults.slice(0, 15).map((r) => {
                        const userIsHome = r.homeTeamId === team.id;
                        const won =
                          (userIsHome && r.homeScore > r.awayScore) || (!userIsHome && r.awayScore > r.homeScore);
                        return (
                          <tr key={r.gameId}>
                            <td className="font-mono" style={{ fontSize: 12 }}>
                              {r.date}
                            </td>
                            <td>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                <strong>
                                  {r.awayTeamId} @ {r.homeTeamId}
                                </strong>
                                {renderEventBadge(r)}
                              </div>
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
              <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h3 className="panel-title">다가오는 일정 ({upcomingFiltered.length})</h3>
                <div style={{ display: 'flex', gap: 4 }}>
                  {(
                    [
                      ['all', '전체'],
                      ['events', '주요 이벤트'],
                      ['b2b', 'B2B 연전'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      className={`btn btn-sm ${upcomingFilter === key ? 'btn-primary' : ''}`}
                      onClick={() => setUpcomingFilter(key)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>날짜</th>
                      <th>구분 / 이벤트</th>
                      <th>상대팀</th>
                      <th>상대 OVR</th>
                    </tr>
                  </thead>
                  <tbody>
                    {upcomingFiltered.length === 0 ? (
                      <tr>
                        <td colSpan={4} style={{ color: 'var(--text-muted)', textAlign: 'center', padding: 24 }}>
                          해당 조건에 맞는 잔여 경기가 없습니다.
                        </td>
                      </tr>
                    ) : (
                      upcomingFiltered.slice(0, 18).map((g) => {
                        const isHome = g.homeTeamId === team.id;
                        const opp = teamMap.get(isHome ? g.awayTeamId : g.homeTeamId);
                        if (!opp) return null;
                        const isB2B = !g.isPreseason && userB2BDates.has(g.date);
                        return (
                          <tr key={g.id}>
                            <td className="font-mono" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                              {g.date}
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                                <span className={`badge ${g.isPreseason ? 'badge-amber' : 'badge-muted'}`}>
                                  {g.isPreseason ? '프리시즌' : isHome ? 'HOME' : 'AWAY'}
                                </span>
                                {renderEventBadge(g)}
                                {isB2B && (
                                  <span className="badge event-badge-b2b">⚡ B2B</span>
                                )}
                              </div>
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
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ================= SUB-TAB 2: EMIRATES NBA CUP HUB ================= */}
      {subTab === 'cup' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Cup Status / Champion Hero Banner */}
          <div
            className="panel"
            style={{
              borderColor: 'rgba(253, 185, 39, 0.45)',
              background: 'linear-gradient(135deg, rgba(253, 185, 39, 0.08), rgba(17, 24, 39, 0.96) 55%)',
            }}
          >
            <div className="panel-body" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <Trophy size={20} color="#fdb927" />
                  <span className="font-display" style={{ fontSize: 22, fontWeight: 700, color: '#fdb927' }}>
                    EMIRATES NBA CUP · {season}
                  </span>
                  <span className="badge event-badge-cup">{cupStageLabel[activeCup.stage]}</span>
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                  11월 지정 화·금요일(5라운드) 조별리그 4경기는 <strong>정규시즌 82경기 성적에 100% 반영</strong>됩니다.
                  각 컨퍼런스 조 1위 3팀 + 와일드카드 1팀(승률 → 득실차 → 다득점 순)이 12월 8강 · 라스베이거스 4강 · 결승 트로피를 놓고 격돌합니다.
                </div>
              </div>

              {activeCup.stage === 'complete' && activeCup.championId ? (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    padding: '12px 16px',
                    borderRadius: 10,
                    background: 'rgba(253, 185, 39, 0.14)',
                    border: '1px solid rgba(253, 185, 39, 0.55)',
                  }}
                >
                  <div
                    className="team-monogram"
                    style={{
                      width: 44,
                      height: 44,
                      fontSize: 16,
                      background: teamMap.get(activeCup.championId)?.colors.primary ?? '#fdb927',
                    }}
                  >
                    {activeCup.championId}
                  </div>
                  <div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#fdb927' }}>🏆 NBA 컵 챔피언</div>
                    <div className="font-display" style={{ fontSize: 19, fontWeight: 700 }}>
                      {teamMap.get(activeCup.championId)?.name ?? activeCup.championId}
                    </div>
                    {activeCup.cupMvp && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        컵 MVP: <strong>{activeCup.cupMvp.name}</strong> ({activeCup.cupMvp.pts}PTS · {activeCup.cupMvp.reb}REB · {activeCup.cupMvp.ast}AST)
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', textAlign: 'right' }}>
                  <div>조별리그 일정: {calMeta.cupGroupDates.map((d) => d.slice(5)).join(' · ')}</div>
                  <div style={{ marginTop: 3 }}>
                    8강 {calMeta.cupQfEastDate.slice(5)}~{calMeta.cupQfWestDate.slice(5)} · 라스베이거스 4강 {calMeta.cupSfDate.slice(5)} · 결승 {calMeta.cupFinalDate.slice(5)}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Knockout Bracket Grid */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Flame size={16} color="#fdb927" />
                녹아웃 토너먼트 브래킷 (8강 → 라스베이거스 4강 → 결승)
              </h3>
              <span className="badge badge-muted">단판 승부 · 라스베이거스 중립 결선</span>
            </div>
            <div className="panel-body">
              <div className="cup-bracket-grid">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--accent-sky)', textAlign: 'center' }}>
                    동부 8강 ({calMeta.cupQfEastDate.slice(5)})
                  </div>
                  {renderKnockoutCard('cup-qf-e1')}
                  {renderKnockoutCard('cup-qf-e2')}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fdb927', textAlign: 'center' }}>
                    동부 4강 ({calMeta.cupSfDate.slice(5)})
                  </div>
                  {renderKnockoutCard('cup-sf-e')}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#fdb927', textAlign: 'center' }}>
                    🏆 라스베이거스 결승 ({calMeta.cupFinalDate.slice(5)})
                  </div>
                  {renderKnockoutCard('cup-final')}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 10 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fdb927', textAlign: 'center' }}>
                    서부 4강 ({calMeta.cupSfDate.slice(5)})
                  </div>
                  {renderKnockoutCard('cup-sf-w')}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#e8174b', textAlign: 'center' }}>
                    서부 8강 ({calMeta.cupQfWestDate.slice(5)})
                  </div>
                  {renderKnockoutCard('cup-qf-w1')}
                  {renderKnockoutCard('cup-qf-w2')}
                </div>
              </div>
            </div>
          </div>

          {/* 6 Group Standings (East A/B/C & West A/B/C) */}
          {(['East', 'West'] as const).map((conf) => (
            <div key={conf} className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  {conf === 'East' ? '동부 컨퍼런스 조별리그 (East Groups A · B · C)' : '서부 컨퍼런스 조별리그 (West Groups A · B · C)'}
                </h3>
                <span className="badge badge-muted">조 1위(Q) 3팀 + 와일드카드(WC) 1팀 진출</span>
              </div>
              <div className="panel-body">
                <div className="cup-group-grid">
                  {[`${conf} Group A`, `${conf} Group B`, `${conf} Group C`].map((gName) => {
                    const rows = cupStandings[gName] ?? [];
                    return (
                      <div key={gName} className="cup-group-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                          <strong style={{ fontSize: 13, color: conf === 'East' ? '#38bdf8' : '#fb7185' }}>
                            {gName}
                          </strong>
                          {userCupGroup === gName && <span className="badge badge-amber">내 조</span>}
                        </div>
                        <table className="data-table cup-mini-table">
                          <thead>
                            <tr>
                              <th>팀</th>
                              <th>승-패</th>
                              <th>득실</th>
                              <th>진출</th>
                            </tr>
                          </thead>
                          <tbody>
                            {rows.map((r, idx) => {
                              const t = teamMap.get(r.teamId);
                              const isWinner = cupQualifiers.groupWinnerIds.has(r.teamId) && cupGroupPlayed > 0;
                              const isWc = cupQualifiers.wildCardIds.has(r.teamId) && cupGroupPlayed > 0;
                              const isMine = r.teamId === team.id;
                              return (
                                <tr key={r.teamId} className={isMine ? 'row-selected' : ''}>
                                  <td>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                                      <span style={{ fontSize: 11, color: 'var(--text-muted)', width: 12 }}>{idx + 1}</span>
                                      <span
                                        className="team-monogram"
                                        style={{ width: 20, height: 20, fontSize: 9, background: t?.colors.primary ?? '#334155' }}
                                      >
                                        {r.teamId}
                                      </span>
                                      <strong style={{ fontSize: 12 }}>{r.teamId}</strong>
                                    </div>
                                  </td>
                                  <td className="font-mono" style={{ fontSize: 12 }}>
                                    {r.wins}-{r.losses}
                                  </td>
                                  <td
                                    className="font-mono"
                                    style={{
                                      fontSize: 12,
                                      color: r.pointDiff > 0 ? '#4ade80' : r.pointDiff < 0 ? '#fb7185' : 'var(--text-secondary)',
                                    }}
                                  >
                                    {r.pointDiff > 0 ? `+${r.pointDiff}` : r.pointDiff}
                                  </td>
                                  <td>
                                    {isWinner ? (
                                      <span className="badge badge-green" style={{ fontSize: 10 }}>Q</span>
                                    ) : isWc ? (
                                      <span className="badge badge-amber" style={{ fontSize: 10 }}>WC</span>
                                    ) : (
                                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>-</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ================= SUB-TAB 3: CHRISTMAS & LEAGUE EVENTS ================= */}
      {subTab === 'events' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* Christmas Day 5-Game Marquee Showcase */}
          <div
            className="panel"
            style={{
              borderColor: 'rgba(232, 23, 75, 0.45)',
              background: 'linear-gradient(135deg, rgba(232, 23, 75, 0.08), rgba(17, 24, 39, 0.96) 55%)',
            }}
          >
            <div className="panel-header">
              <h3 className="panel-title">
                🎄 크리스마스 데이 5대 빅매치 ({formatKoreanDate(calMeta.christmasDate)})
              </h3>
              <span className="badge event-badge-xmas">12/24 전 구단 휴무 · 12/25 단독 5경기 편성</span>
            </div>
            <div className="panel-body">
              <div className="xmas-showcase-grid">
                {xmasGames.map((g, idx) => {
                  const home = teamMap.get(g.homeTeamId);
                  const away = teamMap.get(g.awayTeamId);
                  const box = resultLookup.get(g.id);
                  const isUserGame = g.homeTeamId === team.id || g.awayTeamId === team.id;
                  return (
                    <div key={g.id} className={`xmas-game-card ${isUserGame ? 'cup-match-user' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                        <span className="badge event-badge-xmas">GAME {idx + 1}</span>
                        <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {g.played ? '경기 종료' : '12월 25일 예정'}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <span className="team-monogram" style={{ width: 24, height: 24, fontSize: 9.5, flexShrink: 0, background: away?.colors.primary ?? '#334155' }}>
                            {away?.abbr}
                          </span>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 12, lineHeight: 1.2 }}>{away?.abbr}</div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>OVR {away?.teamOvr}</div>
                          </div>
                        </div>

                        <div
                          className="font-mono"
                          style={{
                            fontSize: 13,
                            fontWeight: 800,
                            whiteSpace: 'nowrap',
                            color: g.played ? '#fdb927' : 'var(--text-secondary)',
                          }}
                        >
                          {g.played ? `${g.awayScore}-${g.homeScore}` : '@'}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontWeight: 700, fontSize: 12, lineHeight: 1.2 }}>{home?.abbr}</div>
                            <div style={{ fontSize: 10, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>OVR {home?.teamOvr}</div>
                          </div>
                          <span className="team-monogram" style={{ width: 24, height: 24, fontSize: 9.5, flexShrink: 0, background: home?.colors.primary ?? '#334155' }}>
                            {home?.abbr}
                          </span>
                        </div>
                      </div>

                      {box && (
                        <button
                          className="btn btn-sm"
                          style={{ marginTop: 10, width: '100%', justifyContent: 'center' }}
                          onClick={() => setActiveBoxScore(box)}
                        >
                          <FileText size={12} />
                          박스스코어 보기
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Opening Night + Season Calendar Milestones + League B2B Audit */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 18 }}>
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">🌟 개막전 빅매치 & 시즌 공식 캘린더</h3>
              </div>
              <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                  {openingGames.map((g, idx) => {
                    const home = teamMap.get(g.homeTeamId);
                    const away = teamMap.get(g.awayTeamId);
                    const box = resultLookup.get(g.id);
                    return (
                      <div key={g.id} className="cup-match-card">
                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                          <span className="badge badge-amber">개막전 {idx + 1}</span>
                          <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                            {g.date.slice(5)}
                          </span>
                        </div>
                        <div style={{ fontWeight: 700, fontSize: 13.5, marginBottom: 4 }}>
                          {away?.abbr} @ {home?.abbr}
                        </div>
                        <div className="font-mono" style={{ fontSize: 12, color: g.played ? '#4ade80' : 'var(--text-secondary)' }}>
                          {g.played ? `종료 ${g.awayScore} - ${g.homeScore}` : '예정'}
                        </div>
                        {box && (
                          <button className="btn btn-sm" style={{ marginTop: 6 }} onClick={() => setActiveBoxScore(box)}>
                            박스스코어
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="contract-history-list">
                  {[
                    { date: calMeta.openingNight, title: '정규시즌 개막전 (Opening Night)', desc: '동·서부 강호 더블헤더 단독 편성', cls: 'trade' },
                    { date: calMeta.cupGroupDates[0], title: 'Emirates NBA 컵 조별리그 개막', desc: `11월 5개 화·금요일 (${calMeta.cupGroupDates.map((d) => d.slice(5)).join(', ')})`, cls: 'trade' },
                    { date: calMeta.thanksgivingDate, title: '추수감사절 (전 구단 휴무)', desc: 'NBA 공식 휴식일 · 0경기', cls: '' },
                    { date: `${calMeta.cupQfEastDate} ~ ${calMeta.cupFinalDate.slice(5)}`, title: 'NBA 컵 8강 & 라스베이거스 결선', desc: '정규시즌 충돌 0건 · 컵 트로피 & MVP 시상', cls: 'fa' },
                    { date: calMeta.christmasDate, title: '크리스마스 데이 5대 빅매치', desc: '12/24 이브 휴무 · 12/25 단독 5경기', cls: 'draft' },
                    { date: calMeta.mlkDayDate, title: 'MLK 데이 스페셜 마티네', desc: '마틴 루터 킹 데이 기념 매치업', cls: '' },
                    { date: calMeta.tradeDeadlineDate, title: 'NBA 트레이드 데드라인', desc: '시즌 중 마지막 트레이드 마감일', cls: 'draft' },
                    { date: `${calMeta.allStarStartDate} ~ ${calMeta.allStarEndDate.slice(5)}`, title: '올스타 브레이크 (6일 휴무)', desc: '전 구단 피로 회복 주간', cls: 'fa' },
                  ].map((item) => (
                    <div key={item.title} className={`contract-history-item ${item.cls}`}>
                      <div>
                        <strong>{item.title}</strong>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.desc}</div>
                      </div>
                      <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--accent-sky)' }}>
                        {item.date}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">⚡ 리그 30구단 B2B 스케줄 균형 진단</h3>
                <span className="badge badge-green">3연전 {scheduleAudit.totalThreeInThree}회 · 휴무 위반 {scheduleAudit.offDayViolations}건</span>
              </div>
              <div className="panel-body">
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 14 }}>
                  <div className="cup-match-card" style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>리그 평균 B2B</div>
                    <div className="font-mono" style={{ fontSize: 20, fontWeight: 800, color: '#38bdf8' }}>
                      {scheduleAudit.avgB2B}회
                    </div>
                  </div>
                  <div className="cup-match-card" style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>최소 / 최대</div>
                    <div className="font-mono" style={{ fontSize: 20, fontWeight: 800, color: '#4ade80' }}>
                      {scheduleAudit.minB2B} ~ {scheduleAudit.maxB2B}
                    </div>
                  </div>
                  <div className="cup-match-card" style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>내 팀 ({team.abbr})</div>
                    <div className="font-mono" style={{ fontSize: 20, fontWeight: 800, color: '#fdb927' }}>
                      {userAudit?.b2bCount ?? 0}회
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '6px 14px' }}>
                  {[...scheduleAudit.perTeam]
                    .sort((a, b) => b.b2bCount - a.b2bCount || a.teamId.localeCompare(b.teamId))
                    .map((row) => {
                      const isMine = row.teamId === team.id;
                      const pct = Math.min(100, Math.round((row.b2bCount / 20) * 100));
                      return (
                        <div
                          key={row.teamId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '3px 6px',
                            borderRadius: 5,
                            background: isMine ? 'rgba(253, 185, 39, 0.14)' : 'transparent',
                          }}
                        >
                          <span className="font-mono" style={{ width: 32, fontSize: 11.5, fontWeight: isMine ? 800 : 600, color: isMine ? '#fdb927' : 'var(--text-primary)' }}>
                            {row.teamId}
                          </span>
                          <div className="rating-bar-bg" style={{ flex: 1, height: 6 }}>
                            <div
                              className="rating-bar-fill"
                              style={{
                                width: `${pct}%`,
                                background: row.b2bCount >= 16 ? '#fdb927' : '#38bdf8',
                              }}
                            />
                          </div>
                          <span className="font-mono" style={{ width: 28, textAlign: 'right', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                            {row.b2bCount}회
                          </span>
                        </div>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
