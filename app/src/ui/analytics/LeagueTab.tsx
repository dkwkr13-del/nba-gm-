import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Briefcase,
  Eye,
  Flame,
  Globe,
  Minus,
  Search,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  computeLeaguePowerRankings,
  computePlayerAdvancedStats,
} from '../../state/facades/analyticsFacade';
import { useGameStore } from '../../state/gameStore';
import type { Team } from '../../types/game';
import { formatMillionsShort, formatMoney, getCapTier, getOvrTier } from '../../utils/format';
import { AiGmMarketPanel } from '../ai/AiGmMarketPanel';
import { LineupAnalyticsPanel } from './LineupAnalyticsPanel';

type LeagueSubTab = 'power' | 'gm_market' | 'advanced' | 'lineups' | 'teams';
type PowerSortKey = 'powerScore' | 'netRtg' | 'ortg' | 'drtg' | 'pace' | 'sos';
type AdvSortKey = 'per' | 'tsPct' | 'efgPct' | 'usgPct' | 'gameScore' | 'ppg' | 'plusMinusAvg' | 'astToTov';

export function LeagueTab() {
  const {
    season,
    teams,
    cba,
    schedule,
    playerStats,
    development,
    userTeamId,
    openPlayerProfile,
    simNextUserGame,
  } = useGameStore();

  const [subTab, setSubTab] = useState<LeagueSubTab>('power');
  const [conf, setConf] = useState<'ALL' | 'East' | 'West'>('ALL');
  const [powerSort, setPowerSort] = useState<PowerSortKey>('powerScore');
  const [teamSortBy, setTeamSortBy] = useState<'ovr' | 'payroll'>('ovr');
  const [inspectTeam, setInspectTeam] = useState<Team | null>(null);

  // Advanced stats filters
  const [advSort, setAdvSort] = useState<AdvSortKey>('per');
  const [advQuery, setAdvQuery] = useState('');
  const [advPos, setAdvPos] = useState<'ALL' | 'G' | 'F' | 'C'>('ALL');
  const [advOnlyMyTeam, setAdvOnlyMyTeam] = useState(false);

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);

  const powerRankings = useMemo(
    () => computeLeaguePowerRankings(teams, schedule, development?.prevPowerRanks ?? null),
    [teams, schedule, development?.prevPowerRanks]
  );

  const userPower = useMemo(
    () => powerRankings.find((r) => r.teamId === userTeamId) ?? powerRankings[0] ?? null,
    [powerRankings, userTeamId]
  );

  const filteredPower = useMemo(() => {
    return powerRankings
      .filter((r) => (conf === 'ALL' ? true : r.conference === conf))
      .sort((a, b) => {
        if (powerSort === 'drtg') return a.drtg - b.drtg; // lower DRTG is better
        return b[powerSort] - a[powerSort];
      });
  }, [powerRankings, conf, powerSort]);

  const allAdvStats = useMemo(
    () => computePlayerAdvancedStats(teams, playerStats, 1),
    [teams, playerStats]
  );

  const topPerLeader = allAdvStats[0] ?? null;

  const filteredAdv = useMemo(() => {
    const q = advQuery.trim().toLowerCase();
    return allAdvStats
      .filter((p) => {
        if (advOnlyMyTeam && p.teamId !== userTeamId) return false;
        if (advPos !== 'ALL' && !p.pos.includes(advPos)) return false;
        if (q && !p.name.toLowerCase().includes(q) && !p.teamId.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => b[advSort] - a[advSort] || b.ppg - a.ppg);
  }, [allAdvStats, advOnlyMyTeam, userTeamId, advPos, advQuery, advSort]);

  const sortedTeams = useMemo(() => {
    return teams
      .filter((t) => (conf === 'ALL' ? true : t.conference === conf))
      .sort((a, b) => (teamSortBy === 'ovr' ? b.teamOvr - a.teamOvr : b.payroll - a.payroll));
  }, [teams, conf, teamSortBy]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top 4-KPI Power Ranking & Analytics Strip */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ borderColor: 'rgba(253, 185, 39, 0.4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">우리 구단 파워랭킹 (§88)</span>
            {userPower && (
              <span className={`badge ${userPower.rank <= 6 ? 'badge-amber' : userPower.rank <= 14 ? 'badge-sky' : 'badge-muted'}`}>
                {userPower.tierLabel}
              </span>
            )}
          </div>
          <div className="kpi-value font-mono" style={{ color: '#fdb927', marginTop: 4 }}>
            #{userPower?.rank ?? '-'}
            <span style={{ fontSize: 13, color: 'var(--text-muted)', marginLeft: 5 }}>/ 30</span>
            {userPower && userPower.delta !== 0 && (
              <span
                style={{
                  fontSize: 12,
                  marginLeft: 8,
                  color: userPower.delta > 0 ? '#4ade80' : '#fb7185',
                }}
              >
                {userPower.delta > 0 ? `▲ +${userPower.delta}` : `▼ ${userPower.delta}`}
              </span>
            )}
          </div>
          <div className="kpi-sub">
            {userPower?.isProjected ? '프리시즌 투영 랭킹 · ' : ''}파워점수{' '}
            <strong className="font-mono">{userPower?.powerScore.toFixed(1) ?? '-'}</strong>
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">팀 NetRTG (공수 마진)</span>
            <span className={`badge ${(userPower?.netRtg ?? 0) >= 0 ? 'badge-green' : 'badge-red'}`}>
              {(userPower?.netRtg ?? 0) >= 0 ? '우세' : '열세'}
            </span>
          </div>
          <div
            className="kpi-value font-mono"
            style={{ color: (userPower?.netRtg ?? 0) >= 0 ? '#4ade80' : '#fb7185', marginTop: 4 }}
          >
            {userPower ? `${userPower.netRtg >= 0 ? '+' : ''}${userPower.netRtg.toFixed(1)}` : '-'}
          </div>
          <div className="kpi-sub font-mono">
            ORTG {userPower?.ortg.toFixed(1) ?? '-'} · DRTG {userPower?.drtg.toFixed(1) ?? '-'} · MOV{' '}
            {userPower ? `${userPower.mov >= 0 ? '+' : ''}${userPower.mov.toFixed(1)}` : '-'}
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">일정 난이도 (SOS) & 템포</span>
            <span
              className={`badge ${
                userPower?.sosLabel === '어려움'
                  ? 'badge-red'
                  : userPower?.sosLabel === '쉬움'
                    ? 'badge-green'
                    : 'badge-sky'
              }`}
            >
              {userPower?.sosLabel ?? '보통'}
            </span>
          </div>
          <div className="kpi-value font-mono" style={{ color: '#38bdf8', marginTop: 4 }}>
            {userPower?.sos.toFixed(1) ?? '50.0'}
            <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 6 }}>SOS</span>
          </div>
          <div className="kpi-sub font-mono">
            Pace {userPower?.pace.toFixed(1) ?? '99.0'} · 최근 10경기 {userPower?.last10Wins ?? 0}승 {userPower?.last10Losses ?? 0}패
          </div>
        </div>

        <div className="kpi-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
            <span className="kpi-label">리그 PER 효용성 1위 (§32)</span>
            <span className="badge badge-sky">{allAdvStats.length}명 집계</span>
          </div>
          {topPerLeader ? (
            <>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 6 }}>
                <button
                  className="player-link"
                  style={{ fontSize: 16, fontWeight: 700 }}
                  onClick={() => openPlayerProfile(topPerLeader.playerId)}
                >
                  {topPerLeader.name}
                </button>
                <span className="badge badge-muted">{topPerLeader.teamId}</span>
              </div>
              <div className="kpi-sub font-mono" style={{ marginTop: 4, color: '#fdb927' }}>
                PER {topPerLeader.per.toFixed(1)} · TS% {topPerLeader.tsPct.toFixed(1)}% · {topPerLeader.ppg} PPG
              </div>
            </>
          ) : (
            <>
              <div className="kpi-value" style={{ fontSize: 15, color: 'var(--text-secondary)', marginTop: 8 }}>
                정규시즌 개막 대기
              </div>
              <div className="kpi-sub">경기 진행 시 TS% · eFG% · PER 자동 산출</div>
            </>
          )}
        </div>
      </div>

      {/* Sub-Navigation Bar */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button
              id="btn-league-sub-power"
              className={`btn btn-sm ${subTab === 'power' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('power')}
            >
              <Trophy size={13} />
              주간 파워랭킹 (§88)
            </button>
            <button
              id="btn-league-sub-gm"
              className={`btn btn-sm ${subTab === 'gm_market' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('gm_market')}
            >
              <Briefcase size={13} />
              AI 단장 성향 &amp; 시장 동향
            </button>
            <button
              id="btn-league-sub-advanced"
              className={`btn btn-sm ${subTab === 'advanced' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('advanced')}
            >
              <BarChart3 size={13} />
              선수 2차 고급 스탯 (§32)
            </button>
            <button
              id="btn-league-sub-lineups"
              className={`btn btn-sm ${subTab === 'lineups' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('lineups')}
            >
              <Users size={13} />
              5인 라인업 · BPM/VORP 분석실
            </button>
            <button
              id="btn-league-sub-teams"
              className={`btn btn-sm ${subTab === 'teams' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('teams')}
            >
              <Globe size={13} />
              {teams.length}구단 페이롤 &amp; 로스터
            </button>
          </div>

          {subTab !== 'advanced' && subTab !== 'gm_market' && subTab !== 'lineups' && (
            <div className="filter-group">
              {(['ALL', 'East', 'West'] as const).map((c) => (
                <button
                  key={c}
                  className={`filter-btn ${conf === c ? 'active' : ''}`}
                  style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                  onClick={() => setConf(c)}
                >
                  {c === 'ALL' ? '전체' : c === 'East' ? '동부' : '서부'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* SUB-TAB 1B: AI GM TENDENCIES & TRADE MARKET CENTER */}
      {subTab === 'gm_market' && <AiGmMarketPanel />}

      {/* SUB-TAB 1: WEEKLY POWER RANKINGS (§88) */}
      {subTab === 'power' && (
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="panel-title">
              <Flame size={17} color="#fdb927" />
              {season} NBA 주간 파워랭킹 & 팀 고급 지표 (§88)
            </h2>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'powerScore', label: '파워점수순' },
                  { id: 'netRtg', label: 'NetRTG순' },
                  { id: 'ortg', label: 'ORTG순' },
                  { id: 'drtg', label: 'DRTG순(낮을수록↑)' },
                  { id: 'pace', label: 'Pace순' },
                ] as { id: PowerSortKey; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  className={`btn btn-sm ${powerSort === s.id ? 'btn-primary' : ''}`}
                  style={{ height: 28, fontSize: 11.5 }}
                  onClick={() => setPowerSort(s.id)}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>순위</th>
                  <th>변동</th>
                  <th>구단</th>
                  <th>전적</th>
                  <th>OVR</th>
                  <th>ORTG</th>
                  <th>DRTG</th>
                  <th>NetRTG</th>
                  <th>Pace</th>
                  <th>SOS</th>
                  <th>파워점수</th>
                  <th>티어</th>
                </tr>
              </thead>
              <tbody>
                {filteredPower.map((r) => {
                  const isUser = r.teamId === userTeamId;
                  const teamObj = teamMap.get(r.teamId) ?? null;
                  return (
                    <tr
                      key={r.teamId}
                      className={isUser ? 'row-selected' : ''}
                      style={{ cursor: 'pointer' }}
                      onClick={() => teamObj && setInspectTeam(teamObj)}
                    >
                      <td className="font-mono" style={{ fontWeight: 700, color: r.rank <= 3 ? '#fdb927' : 'var(--text-primary)' }}>
                        #{r.rank}
                      </td>
                      <td>
                        {r.delta > 0 ? (
                          <span className="pr-delta-up font-mono">
                            <ArrowUp size={11} />+{r.delta}
                          </span>
                        ) : r.delta < 0 ? (
                          <span className="pr-delta-down font-mono">
                            <ArrowDown size={11} />{r.delta}
                          </span>
                        ) : (
                          <span className="pr-delta-flat font-mono">
                            <Minus size={11} />
                          </span>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 26, height: 26, fontSize: 11, background: r.colors.primary, flexShrink: 0 }}
                          >
                            {r.abbr}
                          </span>
                          <strong style={{ whiteSpace: 'nowrap' }}>{r.name}</strong>
                          {isUser && <span className="badge badge-sky">MY</span>}
                        </div>
                      </td>
                      <td className="font-mono" style={{ whiteSpace: 'nowrap' }}>
                        {r.wins}-{r.losses}
                      </td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(r.teamOvr)}`}>{r.teamOvr}</span>
                      </td>
                      <td className="font-mono" style={{ color: r.ortg >= 115 ? '#4ade80' : 'var(--text-primary)' }}>
                        {r.ortg.toFixed(1)}
                      </td>
                      <td className="font-mono" style={{ color: r.drtg <= 110 ? '#38bdf8' : 'var(--text-primary)' }}>
                        {r.drtg.toFixed(1)}
                      </td>
                      <td
                        className="font-mono"
                        style={{
                          fontWeight: 700,
                          color: r.netRtg >= 4 ? '#4ade80' : r.netRtg <= -4 ? '#fb7185' : 'var(--text-primary)',
                        }}
                      >
                        {r.netRtg >= 0 ? `+${r.netRtg.toFixed(1)}` : r.netRtg.toFixed(1)}
                      </td>
                      <td className="font-mono">{r.pace.toFixed(1)}</td>
                      <td>
                        <span
                          className={`badge ${
                            r.sosLabel === '어려움' ? 'badge-red' : r.sosLabel === '쉬움' ? 'badge-green' : 'badge-muted'
                          }`}
                          style={{ fontSize: 10 }}
                        >
                          {r.sos.toFixed(1)} ({r.sosLabel})
                        </span>
                      </td>
                      <td className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                        {r.powerScore.toFixed(1)}
                      </td>
                      <td>
                        <span
                          className={`badge ${
                            r.tierLabel === '우승 후보'
                              ? 'badge-amber'
                              : r.tierLabel === '플레이오프 강호'
                                ? 'badge-sky'
                                : r.tierLabel === '플레이인 경쟁'
                                  ? 'badge-green'
                                  : 'badge-muted'
                          }`}
                          style={{ fontSize: 10, whiteSpace: 'nowrap' }}
                        >
                          {r.tierLabel}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-TAB 2B: 5-MAN LINEUP NET RTG & SABERMETRICS LAB (PHASE 16) */}
      {subTab === 'lineups' && <LineupAnalyticsPanel />}

      {/* SUB-TAB 2: PLAYER 2ND-TIER ADVANCED STATS (§32) */}
      {subTab === 'advanced' && (
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h2 className="panel-title">
              <Activity size={17} color="#38bdf8" />
              선수 2차 고급 스탯 리더보드 (§32 · PER / TS% / eFG% / USG% / GmSc)
            </h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: 8, color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  className="input-control"
                  style={{ height: 30, paddingLeft: 28, width: 170, fontSize: 12 }}
                  placeholder="선수명 · 팀 검색..."
                  value={advQuery}
                  onChange={(e) => setAdvQuery(e.target.value)}
                />
              </div>

              <div className="filter-group">
                {(['ALL', 'G', 'F', 'C'] as const).map((pos) => (
                  <button
                    key={pos}
                    className={`filter-btn ${advPos === pos ? 'active' : ''}`}
                    style={{ height: 28, padding: '0 9px', fontSize: 11.5 }}
                    onClick={() => setAdvPos(pos)}
                  >
                    {pos === 'ALL' ? '전 포지션' : pos}
                  </button>
                ))}
              </div>

              <button
                className={`btn btn-sm ${advOnlyMyTeam ? 'btn-primary' : ''}`}
                style={{ height: 28, fontSize: 11.5 }}
                onClick={() => setAdvOnlyMyTeam((v) => !v)}
              >
                우리 구단만
              </button>
            </div>
          </div>

          <div
            style={{
              padding: '10px 16px',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              gap: 6,
              flexWrap: 'wrap',
              alignItems: 'center',
              background: 'rgba(15, 23, 42, 0.35)',
            }}
          >
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', marginRight: 4 }}>정렬 기준:</span>
            {(
              [
                { id: 'per', label: 'PER' },
                { id: 'tsPct', label: 'TS%' },
                { id: 'efgPct', label: 'eFG%' },
                { id: 'usgPct', label: 'USG%' },
                { id: 'plusMinusAvg', label: '+/-' },
                { id: 'astToTov', label: 'AST/TOV' },
                { id: 'gameScore', label: 'GameScore' },
                { id: 'ppg', label: 'PPG' },
              ] as { id: AdvSortKey; label: string }[]
            ).map((s) => (
              <button
                key={s.id}
                id={`btn-adv-sort-${s.id}`}
                className={`btn btn-sm ${advSort === s.id ? 'btn-primary' : ''}`}
                style={{ height: 26, fontSize: 11 }}
                onClick={() => setAdvSort(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>

          {filteredAdv.length === 0 ? (
            <div className="panel-body" style={{ textAlign: 'center', padding: '36px 20px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 6 }}>
                집계된 정규시즌 고급 스탯 기록이 아직 없습니다.
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', marginBottom: 14 }}>
                경기를 진행하면 모든 NBA 선수의 TS%, eFG%, PER, USG%, TOV, PF, +/-, AST/TOV가 실시간 집계됩니다.
              </div>
              <button className="btn btn-primary btn-sm" onClick={simNextUserGame}>
                다음 경기 시뮬레이션 진행
              </button>
            </div>
          ) : (
            <div className="table-wrap">
              <table id="league-advanced-stats-table" className="data-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>선수명</th>
                    <th>팀</th>
                    <th>POS</th>
                    <th>OVR</th>
                    <th>GP</th>
                    <th>MPG</th>
                    <th>PPG</th>
                    <th>TOV</th>
                    <th>PF</th>
                    <th>+/-</th>
                    <th>AST/TOV</th>
                    <th>eFG%</th>
                    <th>TS%</th>
                    <th>USG%</th>
                    <th>PER</th>
                    <th>GmSc</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAdv.slice(0, 60).map((p, idx) => {
                    const isMine = p.teamId === userTeamId;
                    return (
                      <tr key={p.playerId} className={isMine ? 'row-selected' : ''}>
                        <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                          {idx + 1}
                        </td>
                        <td>
                          <button
                            className="player-link"
                            style={{ fontWeight: 700 }}
                            onClick={() => openPlayerProfile(p.playerId)}
                          >
                            {p.name}
                          </button>
                        </td>
                        <td>
                          <span className={`badge ${isMine ? 'badge-sky' : 'badge-muted'}`}>{p.teamId}</span>
                        </td>
                        <td style={{ fontSize: 12 }}>{p.pos}</td>
                        <td>
                          <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                        </td>
                        <td className="font-mono">{p.gp}</td>
                        <td className="font-mono">{p.mpg.toFixed(1)}</td>
                        <td className="font-mono" style={{ fontWeight: 700 }}>{p.ppg.toFixed(1)}</td>
                        <td className="font-mono" style={{ color: p.tpg >= 3.2 ? '#fb7185' : 'var(--text-secondary)' }}>
                          {p.tpg.toFixed(1)}
                        </td>
                        <td className="font-mono" style={{ color: p.fpg >= 3.5 ? '#fdb927' : 'var(--text-secondary)' }}>
                          {p.fpg.toFixed(1)}
                        </td>
                        <td
                          className="font-mono"
                          style={{
                            fontWeight: 700,
                            color: p.plusMinusAvg > 0 ? '#4ade80' : p.plusMinusAvg < 0 ? '#fb7185' : 'var(--text-secondary)',
                          }}
                        >
                          {p.plusMinusAvg > 0 ? `+${p.plusMinusAvg.toFixed(1)}` : p.plusMinusAvg.toFixed(1)}
                        </td>
                        <td
                          className="font-mono"
                          style={{
                            fontWeight: 700,
                            color: p.astToTov >= 2.5 ? '#38bdf8' : p.astToTov < 1.0 ? '#fb7185' : 'var(--text-primary)',
                          }}
                        >
                          {p.astToTov.toFixed(2)}
                        </td>
                        <td className="font-mono">{p.efgPct.toFixed(1)}%</td>
                        <td
                          className="font-mono"
                          style={{
                            fontWeight: 700,
                            color: p.tsPct >= 62 ? '#4ade80' : p.tsPct >= 57 ? '#38bdf8' : 'var(--text-primary)',
                          }}
                        >
                          {p.tsPct.toFixed(1)}%
                        </td>
                        <td className="font-mono">{p.usgPct.toFixed(1)}%</td>
                        <td
                          className="font-mono"
                          style={{
                            fontWeight: 700,
                            color: p.per >= 24 ? '#fdb927' : p.per >= 18 ? '#4ade80' : 'var(--text-primary)',
                          }}
                        >
                          {p.per.toFixed(1)}
                        </td>
                        <td className="font-mono">{p.gameScore.toFixed(1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 3: 30-TEAM PAYROLL & ROSTER OVERVIEW */}
      {subTab === 'teams' && (
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h2 className="panel-title">
              <Globe size={17} color="#38bdf8" />
              {season} NBA 30개 구단 전력 & 페이롤 현황
            </h2>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                className={`btn btn-sm ${teamSortBy === 'ovr' ? 'btn-primary' : ''}`}
                onClick={() => setTeamSortBy('ovr')}
              >
                OVR순
              </button>
              <button
                className={`btn btn-sm ${teamSortBy === 'payroll' ? 'btn-primary' : ''}`}
                onClick={() => setTeamSortBy('payroll')}
              >
                페이롤순
              </button>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>구단</th>
                  <th>OVR</th>
                  <th>페이롤</th>
                  <th>캡 상태</th>
                  <th>기조</th>
                  <th>감독 / GM</th>
                  <th>조회</th>
                </tr>
              </thead>
              <tbody>
                {sortedTeams.map((t, idx) => {
                  const cap = getCapTier(t.payroll, cba);
                  const isUser = t.id === userTeamId;
                  return (
                    <tr key={t.id} className={isUser ? 'row-selected' : ''}>
                      <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span
                            className="team-monogram"
                            style={{ width: 28, height: 28, fontSize: 12, background: t.colors.primary }}
                          >
                            {t.abbr}
                          </span>
                          <strong>{t.name}</strong>
                          {isUser && <span className="badge badge-sky">MY TEAM</span>}
                        </div>
                      </td>
                      <td>
                        <span className={`ovr-pill ovr-${getOvrTier(t.teamOvr)}`}>{t.teamOvr}</span>
                      </td>
                      <td className="font-mono">{formatMillionsShort(t.payroll)}</td>
                      <td>
                        <span className={`badge badge-${cap.tone}`}>{cap.label}</span>
                      </td>
                      <td>
                        <span className="badge badge-muted">{t.gm.direction}</span>
                      </td>
                      <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        HC {t.coach.name} / GM {t.gm.name}
                      </td>
                      <td>
                        <button className="btn btn-sm" onClick={() => setInspectTeam(t)}>
                          <Eye size={12} />
                          로스터
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Inspect Team Roster Modal */}
      {inspectTeam && (
        <div className="modal-backdrop" onClick={() => setInspectTeam(null)}>
          <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
            <div className="panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span
                  className="team-monogram"
                  style={{ width: 34, height: 34, fontSize: 14, background: inspectTeam.colors.primary }}
                >
                  {inspectTeam.abbr}
                </span>
                <div>
                  <h3 className="panel-title">{inspectTeam.name}</h3>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    페이롤 {formatMillionsShort(inspectTeam.payroll)} · HC {inspectTeam.coach.name} · GM {inspectTeam.gm.name} ({inspectTeam.gm.tradeStance})
                  </div>
                </div>
              </div>
              <button className="btn btn-sm" onClick={() => setInspectTeam(null)}>
                <X size={14} />
                닫기
              </button>
            </div>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>선수명</th>
                    <th>POS</th>
                    <th>AGE</th>
                    <th>OVR</th>
                    <th>26-27 연봉</th>
                    <th>계약</th>
                  </tr>
                </thead>
                <tbody>
                  {[...inspectTeam.players]
                    .sort((a, b) => Number(a.isTwoWay) - Number(b.isTwoWay) || b.salary - a.salary)
                    .map((p) => (
                      <tr key={p.id}>
                        <td>
                          <button className="player-link" onClick={() => openPlayerProfile(p.id)}>
                            {p.name}
                          </button>{' '}
                          {p.isTwoWay && <span className="badge badge-sky">TW</span>}
                        </td>
                        <td>{p.pos}</td>
                        <td className="font-mono">{p.age}</td>
                        <td>
                          <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                        </td>
                        <td className="font-mono">{formatMoney(p.salary)}</td>
                        <td style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{p.contract}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
