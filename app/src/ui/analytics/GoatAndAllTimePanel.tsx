import { useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Crown,
  Flame,
  Newspaper,
  Sparkles,
  TrendingUp,
  Trophy,
} from 'lucide-react';
import {
  buildAllTimeCareerLeaderboardSnapshot,
  CAREER_RECORD_META,
  PLAYOFF_RECORD_CATEGORIES,
  PLAYOFF_RECORD_META,
} from '../../state/facades/analyticsFacade';
import { useGameStore } from '../../state/gameStore';
import type { CareerRecordCategory, PlayoffRecordCategory } from '../../types/game';

type GoatViewMode = 'goat' | 'stats' | 'playoffs' | 'articles';
type GoatFilterMode = 'all' | 'active' | 'user';
type ArticleScopeFilter = 'all' | 'regular' | 'playoff';

const STAT_CATEGORIES: CareerRecordCategory[] = [
  'pts',
  'reb',
  'ast',
  'tpm',
  'stl',
  'blk',
  'rings',
  'mvps',
  'fmvps',
];

export function GoatAndAllTimePanel() {
  const {
    teams,
    userTeamId,
    careerStats,
    playerStats,
    playoffs,
    currentAwards,
    leagueRecords,
    seasonStartYear,
    setActiveTab,
    openPlayerProfile,
  } = useGameStore();

  const [viewMode, setViewMode] = useState<GoatViewMode>('goat');
  const [goatFilter, setGoatFilter] = useState<GoatFilterMode>('all');
  const [selectedStatCat, setSelectedStatCat] = useState<CareerRecordCategory>('pts');
  const [selectedPoCat, setSelectedPoCat] = useState<PlayoffRecordCategory>('po_pts');
  const [articleScope, setArticleScope] = useState<ArticleScopeFilter>('all');

  const livePlayoffStats = playoffs && playoffs.stage !== 'complete' ? playoffs.playerStats ?? null : null;

  const snapshot = useMemo(
    () =>
      buildAllTimeCareerLeaderboardSnapshot({
        teams,
        userTeamId,
        careerStats,
        playerStats,
        playoffStats: livePlayoffStats,
        currentAwards,
        seasonStartYear,
      }),
    [teams, userTeamId, careerStats, playerStats, livePlayoffStats, currentAwards, seasonStartYear]
  );

  const overtakes = useMemo(
    () => leagueRecords?.milestoneOvertakes ?? [],
    [leagueRecords?.milestoneOvertakes]
  );
  const playoffOvertakesCount = useMemo(
    () => overtakes.filter((ev) => ev.scope === 'playoff' || ev.category.startsWith('po_') || ev.category === 'finals_40pt').length,
    [overtakes]
  );
  const filteredOvertakes = useMemo(() => {
    if (articleScope === 'playoff') {
      return overtakes.filter((ev) => ev.scope === 'playoff' || ev.category.startsWith('po_') || ev.category === 'finals_40pt');
    }
    if (articleScope === 'regular') {
      return overtakes.filter((ev) => ev.scope !== 'playoff' && !ev.category.startsWith('po_') && ev.category !== 'finals_40pt');
    }
    return overtakes;
  }, [overtakes, articleScope]);

  const top1 = snapshot.goatRankings[0] ?? null;
  const top2 = snapshot.goatRankings[1] ?? null;

  const filteredGoatList = useMemo(() => {
    if (goatFilter === 'active') return snapshot.goatRankings.filter((g) => g.isActive);
    if (goatFilter === 'user') return snapshot.goatRankings.filter((g) => g.isUserTeam);
    return snapshot.goatRankings;
  }, [snapshot.goatRankings, goatFilter]);

  const activePlayerIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const t of teams) {
      for (const p of t.players) s.add(p.id);
    }
    return s;
  }, [teams]);

  const activeStatMeta = CAREER_RECORD_META[selectedStatCat];
  const activeStatList = snapshot.statLeaderboards[selectedStatCat] ?? [];
  const activePoMeta = PLAYOFF_RECORD_META[selectedPoCat];
  const activePoList = snapshot.playoffLeaderboards[selectedPoCat] ?? [];
  const livePoGamesCount = playoffs?.processedGameIds?.length ?? 0;

  return (
    <div id="goat-alltime-studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Hero Banner: GOAT #1 vs #2 & Imminent Milestones Countdown */}
      <div
        id="goat-alltime-hero"
        className="panel"
        style={{
          borderColor: 'rgba(253, 185, 39, 0.5)',
          background:
            'linear-gradient(135deg, rgba(15,23,42,0.98) 0%, rgba(253,185,39,0.14) 48%, rgba(232,23,75,0.12) 100%)',
        }}
      >
        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Crown size={18} color="#fdb927" />
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: '#f8fafc' }}>
                  NBA 역대 GOAT 순위 &amp; 통산기록 마일스톤 아카이브
                </h2>
                <span className="badge badge-amber font-mono">실시간 가상시즌 누적</span>
                <span className="badge badge-red font-mono">역전 속보 {overtakes.length}건</span>
              </div>
              <div style={{ fontSize: 12, color: '#cbd5e1', marginTop: 4 }}>
                2026-27 개막 실제 통산 베이스라인에 매 경기·시즌 어워드·우승이 실시간 누적되며, 레전드 추월 시 NBA 뉴스룸 특보 기사가 자동 발행됩니다.
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                id="btn-goat-jump-newsroom"
                type="button"
                className="btn btn-sm"
                style={{ borderColor: 'rgba(56,189,248,0.5)', color: '#7dd3fc' }}
                onClick={() => setActiveTab('news')}
              >
                <Newspaper size={13} /> NBA 뉴스룸 바로가기 →
              </button>
            </div>
          </div>

          {/* Live #1 vs #2 GOAT Race Spotlight */}
          {top1 && top2 && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
                gap: 12,
                alignItems: 'center',
                padding: '12px 14px',
                borderRadius: 10,
                background: 'rgba(10,14,26,0.72)',
                border: '1px solid rgba(253,185,39,0.28)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className="badge badge-amber font-mono" style={{ fontWeight: 900 }}>
                    👑 GOAT #1
                  </span>
                  <span style={{ fontSize: 16, fontWeight: 900, color: '#fef08a' }}>{top1.name}</span>
                  <span className="badge badge-muted font-mono">{top1.teamAbbr}</span>
                  {top1.isActive && <span className="badge badge-green">현역 LIVE</span>}
                </div>
                <div className="font-mono" style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                  GOAT 지수 <strong style={{ color: '#fdb927', fontSize: 13 }}>{top1.goatScore.toFixed(1)}</strong> ·{' '}
                  {top1.rings}× 우승 · {top1.fmvps}× FMVP · {top1.mvps}× MVP · {top1.pts.toLocaleString()} PTS
                </div>
              </div>

              <div
                className="font-mono"
                style={{
                  textAlign: 'center',
                  padding: '6px 12px',
                  borderRadius: 8,
                  background: 'rgba(232,23,75,0.16)',
                  border: '1px solid rgba(232,23,75,0.4)',
                }}
              >
                <div style={{ fontSize: 10, color: '#fda4af', fontWeight: 800 }}>1·2위 격차</div>
                <div style={{ fontSize: 15, fontWeight: 900, color: '#fff' }}>
                  {(top1.goatScore - top2.goatScore).toFixed(1)}점
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 3, alignItems: 'flex-end', textAlign: 'right' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {top2.isActive && <span className="badge badge-green">현역 LIVE</span>}
                  <span className="badge badge-muted font-mono">{top2.teamAbbr}</span>
                  <span style={{ fontSize: 16, fontWeight: 900, color: '#e2e8f0' }}>{top2.name}</span>
                  <span className="badge badge-sky font-mono" style={{ fontWeight: 900 }}>
                    GOAT #2
                  </span>
                </div>
                <div className="font-mono" style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                  GOAT 지수 <strong style={{ color: '#38bdf8', fontSize: 13 }}>{top2.goatScore.toFixed(1)}</strong> ·{' '}
                  {top2.rings}× 우승 · {top2.fmvps}× FMVP · {top2.mvps}× MVP · {top2.pts.toLocaleString()} PTS
                </div>
              </div>
            </div>
          )}

          {/* Imminent Milestone Overtake Watch Strip */}
          {snapshot.imminentMilestones.length > 0 && (
            <div id="goat-imminent-watch">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: '#fda4af',
                  marginBottom: 7,
                }}
              >
                <Flame size={13} color="#e8174b" />
                역전 임박 마일스톤 레이더 (추월 달성 시 즉시 속보 기사 발행)
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                  gap: 8,
                }}
              >
                {snapshot.imminentMilestones.slice(0, 4).map((w) => (
                  <div
                    key={w.id}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: w.isUserTeam ? 'rgba(253,185,39,0.12)' : 'rgba(15,23,42,0.82)',
                      border: w.isUserTeam
                        ? '1px solid rgba(253,185,39,0.5)'
                        : '1px solid rgba(148,163,184,0.2)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4, alignItems: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 800, color: '#f8fafc' }}>
                        {w.playerName}
                      </span>
                      <span className="badge badge-sky font-mono" style={{ fontSize: 9.5 }}>
                        {w.teamAbbr}
                      </span>
                    </div>
                    <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>
                      {w.categoryLabel} (#{w.currentRank} → #{w.targetRank})
                    </div>
                    <div className="font-mono" style={{ fontSize: 11, color: '#fde68a', fontWeight: 800, marginTop: 4 }}>
                      vs {w.targetName} ·{' '}
                      <span style={{ color: '#fb7185' }}>
                        -{w.category === 'goat' ? w.remaining.toFixed(1) : w.remaining.toLocaleString()}
                        {w.unitLabel}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mode Switcher Bar */}
      <div
        id="goat-mode-tabs"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 10,
        }}
      >
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button
            id="btn-goat-mode-ranking"
            type="button"
            className={`btn btn-sm ${viewMode === 'goat' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('goat')}
          >
            <Crown size={13} /> NBA GOAT 순위 TOP 30
          </button>
          <button
            id="btn-goat-mode-stats"
            type="button"
            className={`btn btn-sm ${viewMode === 'stats' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('stats')}
          >
            <BarChart3 size={13} /> 정규시즌 역대 통산기록 (9개 부문)
          </button>
          <button
            id="btn-goat-mode-playoffs"
            type="button"
            className={`btn btn-sm ${viewMode === 'playoffs' ? 'btn-primary' : ''}`}
            style={
              viewMode === 'playoffs'
                ? {
                    background: 'linear-gradient(90deg, #e8174b, #b45309)',
                    borderColor: '#fdb927',
                    color: '#fff',
                    fontWeight: 800,
                  }
                : { borderColor: 'rgba(253,185,39,0.45)', color: '#fde68a' }
            }
            onClick={() => setViewMode('playoffs')}
          >
            <Flame size={13} /> 플레이오프 역대 통산기록 (8개 부문)
            {livePoGamesCount > 0 && (
              <span className="badge badge-green font-mono" style={{ marginLeft: 4, fontSize: 9.5 }}>
                LIVE {livePoGamesCount}G
              </span>
            )}
          </button>
          <button
            id="btn-goat-mode-articles"
            type="button"
            className={`btn btn-sm ${viewMode === 'articles' ? 'btn-primary' : ''}`}
            onClick={() => setViewMode('articles')}
          >
            <Newspaper size={13} /> 역전 마일스톤 기사 로그
            <span className={`badge ${overtakes.length > 0 ? 'badge-amber' : 'badge-muted'}`} style={{ marginLeft: 4 }}>
              {overtakes.length}
            </span>
          </button>
        </div>

        {viewMode === 'goat' && (
          <div style={{ display: 'flex', gap: 6 }}>
            {(
              [
                { id: 'all', label: '전체 TOP 30' },
                { id: 'active', label: '현역 선수만' },
                { id: 'user', label: '우리 구단' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                id={`btn-goat-filter-${f.id}`}
                type="button"
                className={`btn btn-sm ${goatFilter === f.id ? 'btn-primary' : ''}`}
                style={
                  goatFilter === f.id
                    ? { background: '#1e293b', borderColor: '#38bdf8', color: '#7dd3fc' }
                    : undefined
                }
                onClick={() => setGoatFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* VIEW 1: GOAT TOP 30 RANKINGS */}
      {viewMode === 'goat' && (
        <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 className="panel-title">
              <Crown size={15} color="#fdb927" />
              NBA 역대 GOAT 순위표 (우승 · FMVP · MVP · All-NBA · 통산 스탯 · 전성기 피크 통합)
            </h3>
            <span style={{ fontSize: 11, color: '#94a3b8' }}>
              공식: 우승×15 + FMVP×17 + MVP×16 + DPOY×8 + All-NBA + 통산 스탯 가중 + 피크 보정
            </span>
          </div>
          <div className="panel-body" style={{ padding: 0, overflowX: 'auto' }}>
            <table id="goat-ranking-table" className="data-table">
              <thead>
                <tr>
                  <th style={{ width: 64 }}>순위</th>
                  <th>선수명 / 시대</th>
                  <th style={{ textAlign: 'right' }}>GOAT 지수</th>
                  <th style={{ textAlign: 'center' }}>우승 · FMVP · MVP</th>
                  <th style={{ textAlign: 'center' }}>All-NBA · AS</th>
                  <th style={{ textAlign: 'right' }}>통산 PTS</th>
                  <th style={{ textAlign: 'right' }}>REB / AST / 3PM</th>
                  <th style={{ textAlign: 'right' }}>다음 순위 추격</th>
                </tr>
              </thead>
              <tbody>
                {filteredGoatList.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                      해당 조건에 일치하는 GOAT TOP 30 선수가 없습니다. 가상시즌을 진행해 우승과 스탯을 누적하세요!
                    </td>
                  </tr>
                ) : (
                  filteredGoatList.map((g) => {
                    const canOpenProfile = activePlayerIdSet.has(g.id);
                    return (
                      <tr
                        key={g.id}
                        style={{
                          background: g.isUserTeam
                            ? 'rgba(253,185,39,0.08)'
                            : g.rank <= 3
                              ? 'rgba(56,189,248,0.04)'
                              : undefined,
                        }}
                      >
                        <td className="font-mono">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span
                              style={{
                                fontWeight: 900,
                                fontSize: g.rank <= 3 ? 14 : 12.5,
                                color:
                                  g.rank === 1
                                    ? '#fdb927'
                                    : g.rank <= 3
                                      ? '#38bdf8'
                                      : g.rank <= 10
                                        ? '#e2e8f0'
                                        : '#94a3b8',
                              }}
                            >
                              #{g.rank}
                            </span>
                            {g.rankDelta > 0 && (
                              <span
                                className="badge badge-green font-mono"
                                style={{ fontSize: 9.5, padding: '1px 4px' }}
                                title={`2026-27 개막 기준 #${g.baselineRank} → #${g.rank} 상승`}
                              >
                                ▲{g.rankDelta}
                              </span>
                            )}
                            {g.rankDelta < 0 && (
                              <span
                                className="badge badge-red font-mono"
                                style={{ fontSize: 9.5, padding: '1px 4px' }}
                              >
                                ▼{Math.abs(g.rankDelta)}
                              </span>
                            )}
                            {g.isSaveGenerated && (
                              <span className="badge badge-amber" style={{ fontSize: 9, padding: '1px 4px' }}>
                                NEW
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {canOpenProfile ? (
                              <button
                                type="button"
                                className="player-link"
                                style={{ fontWeight: 800 }}
                                onClick={() => openPlayerProfile(g.id)}
                              >
                                {g.name}
                              </button>
                            ) : (
                              <span style={{ fontWeight: 800, color: '#f8fafc' }}>{g.name}</span>
                            )}
                            <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                              {g.teamAbbr} · {g.pos}
                            </span>
                            {g.isActive ? (
                              <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                                현역
                              </span>
                            ) : (
                              <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                                전설
                              </span>
                            )}
                            {g.isUserTeam && (
                              <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                우리 구단
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: 10.5, color: '#64748b' }}>
                            {g.eraLabel} · {g.seasons}시즌 · {g.gp.toLocaleString()}G
                          </div>
                        </td>
                        <td
                          className="font-mono"
                          style={{ textAlign: 'right' }}
                          title={`우승·FMVP ${g.breakdown.ringsScore} + 어워드 ${g.breakdown.awardsScore} + 통산스탯 ${g.breakdown.statsScore} + 피크 ${g.breakdown.peakScore}`}
                        >
                          <div style={{ fontSize: 14, fontWeight: 900, color: '#fde68a' }}>
                            {g.goatScore.toFixed(1)}
                          </div>
                          <div style={{ fontSize: 9.5, color: '#94a3b8' }}>
                            링 {g.breakdown.ringsScore} · 상 {g.breakdown.awardsScore} · 스탯 {g.breakdown.statsScore}
                          </div>
                        </td>
                        <td className="font-mono" style={{ textAlign: 'center', fontSize: 11.5 }}>
                          <div>
                            <strong style={{ color: '#fdb927' }}>{g.rings}🏆</strong> ·{' '}
                            <span style={{ color: '#38bdf8' }}>{g.fmvps}F</span> ·{' '}
                            <span style={{ color: '#f472b6' }}>{g.mvps}M</span>
                          </div>
                          {(g.virtualEraRingsGain > 0 || g.virtualEraMvpsGain > 0) && (
                            <div style={{ fontSize: 9.5, color: '#4ade80', fontWeight: 700 }}>
                              가상 +{g.virtualEraRingsGain}🏆 +{g.virtualEraMvpsGain}M
                            </div>
                          )}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'center', fontSize: 11, color: '#cbd5e1' }}>
                          1st {g.allNba1} · 총 {g.allNba1 + g.allNba23}
                          <div style={{ fontSize: 10, color: '#94a3b8' }}>AS {g.allStars}회</div>
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right' }}>
                          <div style={{ fontWeight: 800, color: '#f8fafc' }}>{g.pts.toLocaleString()}</div>
                          {g.virtualEraPtsGain > 0 && (
                            <div style={{ fontSize: 10, color: '#4ade80', fontWeight: 700 }}>
                              +{g.virtualEraPtsGain.toLocaleString()}
                            </div>
                          )}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 11, color: '#cbd5e1' }}>
                          {g.reb.toLocaleString()} / {g.ast.toLocaleString()} / {g.tpm.toLocaleString()}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 11 }}>
                          {g.rank === 1 ? (
                            <span className="badge badge-amber">👑 역대 1위</span>
                          ) : g.nextTargetName && g.nextTargetGap !== null ? (
                            <div>
                              <div style={{ color: '#94a3b8', fontSize: 10 }}>vs {g.nextTargetName}</div>
                              <div style={{ color: g.nextTargetGap <= 15 ? '#fb7185' : '#7dd3fc', fontWeight: 800 }}>
                                -{g.nextTargetGap.toFixed(1)}점
                              </div>
                            </div>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW 2: 9-CATEGORY ALL-TIME CAREER STAT LEADERBOARDS */}
      {viewMode === 'stats' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {STAT_CATEGORIES.map((cat) => {
              const meta = CAREER_RECORD_META[cat];
              const isSelected = selectedStatCat === cat;
              return (
                <button
                  key={cat}
                  id={`btn-alltime-cat-${cat}`}
                  type="button"
                  className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                  style={
                    isSelected
                      ? {
                          background: 'linear-gradient(90deg, #e8174b, #be123c)',
                          borderColor: '#fb7185',
                          color: '#fff',
                          fontWeight: 800,
                        }
                      : undefined
                  }
                  onClick={() => setSelectedStatCat(cat)}
                >
                  {meta.icon} {meta.label}
                </button>
              );
            })}
          </div>

          <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title">
                <Trophy size={15} color="#38bdf8" />
                NBA 역대 {activeStatMeta.label} TOP 20
              </h3>
              <span className="badge badge-sky font-mono">
                가상시즌 누적 합산 · 역전 시 자동 기사 발행
              </span>
            </div>
            <div className="panel-body" style={{ padding: 0, overflowX: 'auto' }}>
              <table id="alltime-stat-table" className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 72 }}>순위</th>
                    <th>선수명</th>
                    <th>소속 / 시대</th>
                    <th style={{ textAlign: 'right' }}>통산 {activeStatMeta.shortLabel}</th>
                    <th style={{ textAlign: 'right' }}>가상시즌 누적</th>
                    <th style={{ textAlign: 'right' }}>다음 레전드 추월까지</th>
                  </tr>
                </thead>
                <tbody>
                  {activeStatList.map((row) => {
                    const canOpenProfile = activePlayerIdSet.has(row.id);
                    return (
                      <tr
                        key={`${selectedStatCat}-${row.id}`}
                        style={{
                          background: row.isUserTeam
                            ? 'rgba(253,185,39,0.09)'
                            : row.isActive
                              ? 'rgba(56,189,248,0.04)'
                              : undefined,
                        }}
                      >
                        <td className="font-mono">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span
                              style={{
                                fontWeight: 900,
                                color: row.rank === 1 ? '#fdb927' : row.rank <= 5 ? '#38bdf8' : '#e2e8f0',
                              }}
                            >
                              #{row.rank}
                            </span>
                            {row.rankDelta > 0 && (
                              <span className="badge badge-green font-mono" style={{ fontSize: 9.5, padding: '1px 4px' }}>
                                ▲{row.rankDelta}
                              </span>
                            )}
                            {row.rankDelta < 0 && (
                              <span className="badge badge-red font-mono" style={{ fontSize: 9.5, padding: '1px 4px' }}>
                                ▼{Math.abs(row.rankDelta)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {canOpenProfile ? (
                              <button
                                type="button"
                                className="player-link"
                                style={{ fontWeight: 800 }}
                                onClick={() => openPlayerProfile(row.id)}
                              >
                                {row.name}
                              </button>
                            ) : (
                              <span style={{ fontWeight: 800, color: '#f8fafc' }}>{row.name}</span>
                            )}
                            {row.isActive ? (
                              <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                                현역
                              </span>
                            ) : (
                              <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                                전설
                              </span>
                            )}
                            {row.isUserTeam && (
                              <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                우리 구단
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="font-mono" style={{ fontSize: 11.5, color: '#94a3b8' }}>
                          {row.teamAbbr} · {row.pos} · {row.eraLabel}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 14, fontWeight: 900, color: '#fde68a' }}>
                          {row.value.toLocaleString()}
                          <span style={{ fontSize: 10.5, color: '#94a3b8', marginLeft: 3 }}>{activeStatMeta.unitLabel}</span>
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 12 }}>
                          {row.virtualEraGain > 0 ? (
                            <span style={{ color: '#4ade80', fontWeight: 800 }}>
                              +{row.virtualEraGain.toLocaleString()}
                            </span>
                          ) : (
                            <span style={{ color: '#64748b' }}>—</span>
                          )}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 11.5 }}>
                          {row.rank === 1 ? (
                            <span className="badge badge-amber">🏆 역대 1위</span>
                          ) : row.nextTargetName && row.nextTargetGap !== null ? (
                            <span>
                              <span style={{ color: '#94a3b8' }}>vs {row.nextTargetName} </span>
                              <strong style={{ color: row.isActive ? '#fb7185' : '#64748b' }}>
                                (-{row.nextTargetGap.toLocaleString()}
                                {activeStatMeta.unitLabel})
                              </strong>
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: PLAYOFF 8-CATEGORY ALL-TIME RECORD LEADERBOARDS (SEPARATE FROM REGULAR SEASON) */}
      {viewMode === 'playoffs' && (
        <div id="playoff-alltime-section" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Playoff All-Time Spotlight 4-Card Strip */}
          {(() => {
            const poPtsKing = snapshot.playoffLeaderboards.po_pts[0];
            const po3pmKing = snapshot.playoffLeaderboards.po_tpm[0];
            const finals40King = snapshot.playoffLeaderboards.finals_40pt[0];
            return (
              <div className="kpi-grid">
                <div className="kpi-card" style={{ borderColor: 'rgba(232,23,75,0.45)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="kpi-label">PO 역대 통산 득점 #1</span>
                    <span className="badge badge-red font-mono">PO PTS</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#fef08a', marginTop: 4 }}>
                    {poPtsKing?.name ?? '-'}
                  </div>
                  <div className="kpi-sub font-mono" style={{ color: '#fda4af', marginTop: 2 }}>
                    {poPtsKing ? `${poPtsKing.value.toLocaleString()}득점` : '-'}
                    {poPtsKing && poPtsKing.virtualEraGain > 0 ? ` (+${poPtsKing.virtualEraGain.toLocaleString()})` : ''}
                  </div>
                </div>

                <div className="kpi-card" style={{ borderColor: 'rgba(56,189,248,0.45)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="kpi-label">PO 역대 통산 3점슛 #1</span>
                    <span className="badge badge-sky font-mono">PO 3PM</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#e0f2fe', marginTop: 4 }}>
                    {po3pmKing?.name ?? '-'}
                  </div>
                  <div className="kpi-sub font-mono" style={{ color: '#7dd3fc', marginTop: 2 }}>
                    {po3pmKing ? `${po3pmKing.value.toLocaleString()}개` : '-'}
                    {po3pmKing && po3pmKing.virtualEraGain > 0 ? ` (+${po3pmKing.virtualEraGain.toLocaleString()})` : ''}
                  </div>
                </div>

                <div className="kpi-card" style={{ borderColor: 'rgba(253,185,39,0.5)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="kpi-label">파이널 40+점 역대 #1</span>
                    <span className="badge badge-amber font-mono">Finals 40+</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#fde68a', marginTop: 4 }}>
                    {finals40King?.name ?? '-'}
                  </div>
                  <div className="kpi-sub font-mono" style={{ color: '#fdb927', marginTop: 2 }}>
                    {finals40King ? `통산 ${finals40King.value}회` : '-'} · 2위 {snapshot.playoffLeaderboards.finals_40pt[1]?.name ?? '-'} ({snapshot.playoffLeaderboards.finals_40pt[1]?.value ?? 0}회)
                  </div>
                </div>

                <div className="kpi-card" style={{ borderColor: 'rgba(16,185,129,0.45)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span className="kpi-label">공식 PO 분리 집계 · 속보</span>
                    <span className="badge badge-green font-mono">1R~Finals</span>
                  </div>
                  <div style={{ fontSize: 16, fontWeight: 900, color: '#6ee7b7', marginTop: 4 }}>
                    {livePoGamesCount > 0 ? `실시간 ${livePoGamesCount}경기 집계 중` : `PO 속보 ${playoffOvertakesCount}건`}
                  </div>
                  <div className="kpi-sub" style={{ marginTop: 2 }}>
                    플레이인(Round 0) 제외 · NBA 공식 규정 준수
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Playoff Imminent Milestone Radar */}
          {snapshot.playoffImminentMilestones.length > 0 && (
            <div
              id="playoff-imminent-watch"
              className="panel"
              style={{ borderColor: 'rgba(232,23,75,0.4)', background: 'rgba(15,23,42,0.88)' }}
            >
              <div className="panel-body" style={{ padding: '12px 14px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    fontSize: 12,
                    fontWeight: 800,
                    color: '#fda4af',
                    marginBottom: 8,
                  }}
                >
                  <Flame size={14} color="#e8174b" />
                  플레이오프 역전 임박 마일스톤 레이더 (시리즈·파이널 중 달성 시 즉시 PO 속보 기사 발행)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                  {snapshot.playoffImminentMilestones.slice(0, 4).map((w) => (
                    <div
                      key={w.id}
                      style={{
                        padding: '8px 10px',
                        borderRadius: 8,
                        background: w.isUserTeam ? 'rgba(253,185,39,0.12)' : 'rgba(10,14,26,0.75)',
                        border: w.isUserTeam
                          ? '1px solid rgba(253,185,39,0.55)'
                          : '1px solid rgba(232,23,75,0.28)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                        <span style={{ fontSize: 12, fontWeight: 800, color: '#f8fafc' }}>{w.playerName}</span>
                        <span className="badge badge-red font-mono" style={{ fontSize: 9.5 }}>
                          {w.teamAbbr}
                        </span>
                      </div>
                      <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 2 }}>
                        {w.categoryLabel} (#{w.currentRank} → #{w.targetRank})
                      </div>
                      <div className="font-mono" style={{ fontSize: 11, color: '#fde68a', fontWeight: 800, marginTop: 4 }}>
                        vs {w.targetName} ·{' '}
                        <span style={{ color: '#fb7185' }}>
                          -{w.remaining.toLocaleString()}
                          {w.unitLabel}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 8-Category Playoff Stat Switcher */}
          <div id="playoff-category-chips" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {PLAYOFF_RECORD_CATEGORIES.map((cat) => {
              const meta = PLAYOFF_RECORD_META[cat];
              const isSelected = selectedPoCat === cat;
              return (
                <button
                  key={cat}
                  id={`btn-po-cat-${cat}`}
                  type="button"
                  className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                  style={
                    isSelected
                      ? {
                          background: 'linear-gradient(90deg, #e8174b, #b45309)',
                          borderColor: '#fdb927',
                          color: '#fff',
                          fontWeight: 800,
                        }
                      : undefined
                  }
                  onClick={() => setSelectedPoCat(cat)}
                >
                  {meta.icon} {meta.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Playoff Top 20 Leaderboard Table */}
          <div className="panel" style={{ borderTop: '3px solid #e8174b' }}>
            <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title">
                <Flame size={15} color="#e8174b" />
                NBA 역대 {activePoMeta.label} TOP 20
              </h3>
              <span className="badge badge-amber font-mono">
                정규시즌 분리 집계 · 1R~Finals 전 경기 실측 누적
              </span>
            </div>
            <div className="panel-body" style={{ padding: 0, overflowX: 'auto' }}>
              <table id="playoff-alltime-table" className="data-table">
                <thead>
                  <tr>
                    <th style={{ width: 72 }}>순위</th>
                    <th>선수명</th>
                    <th>소속 / 시대</th>
                    <th style={{ textAlign: 'right' }}>통산 {activePoMeta.shortLabel}</th>
                    <th style={{ textAlign: 'right' }}>가상 PO 누적</th>
                    <th style={{ textAlign: 'right' }}>다음 전설 추월까지</th>
                  </tr>
                </thead>
                <tbody>
                  {activePoList.map((row) => {
                    const canOpenProfile = activePlayerIdSet.has(row.id);
                    return (
                      <tr
                        key={`${selectedPoCat}-${row.id}`}
                        style={{
                          background: row.isUserTeam
                            ? 'rgba(253,185,39,0.09)'
                            : row.isActive
                              ? 'rgba(232,23,75,0.05)'
                              : undefined,
                        }}
                      >
                        <td className="font-mono">
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <span
                              style={{
                                fontWeight: 900,
                                color: row.rank === 1 ? '#fdb927' : row.rank <= 5 ? '#fb7185' : '#e2e8f0',
                              }}
                            >
                              #{row.rank}
                            </span>
                            {row.rankDelta > 0 && (
                              <span className="badge badge-green font-mono" style={{ fontSize: 9.5, padding: '1px 4px' }}>
                                ▲{row.rankDelta}
                              </span>
                            )}
                            {row.rankDelta < 0 && (
                              <span className="badge badge-red font-mono" style={{ fontSize: 9.5, padding: '1px 4px' }}>
                                ▼{Math.abs(row.rankDelta)}
                              </span>
                            )}
                          </div>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            {canOpenProfile ? (
                              <button
                                type="button"
                                className="player-link"
                                style={{ fontWeight: 800 }}
                                onClick={() => openPlayerProfile(row.id)}
                              >
                                {row.name}
                              </button>
                            ) : (
                              <span style={{ fontWeight: 800, color: '#f8fafc' }}>{row.name}</span>
                            )}
                            {row.isActive ? (
                              <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                                현역
                              </span>
                            ) : (
                              <span className="badge badge-amber" style={{ fontSize: 9.5 }}>
                                전설
                              </span>
                            )}
                            {row.isUserTeam && (
                              <span className="badge badge-sky" style={{ fontSize: 9.5 }}>
                                우리 구단
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="font-mono" style={{ fontSize: 11.5, color: '#94a3b8' }}>
                          {row.teamAbbr} · {row.pos} · {row.eraLabel}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 14, fontWeight: 900, color: '#fde68a' }}>
                          {row.value.toLocaleString()}
                          <span style={{ fontSize: 10.5, color: '#94a3b8', marginLeft: 3 }}>{activePoMeta.unitLabel}</span>
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 12 }}>
                          {row.virtualEraGain > 0 ? (
                            <span style={{ color: '#4ade80', fontWeight: 800 }}>
                              +{row.virtualEraGain.toLocaleString()}
                            </span>
                          ) : (
                            <span style={{ color: '#64748b' }}>—</span>
                          )}
                        </td>
                        <td className="font-mono" style={{ textAlign: 'right', fontSize: 11.5 }}>
                          {row.rank === 1 ? (
                            <span className="badge badge-amber">👑 PO 역대 1위</span>
                          ) : row.nextTargetName && row.nextTargetGap !== null ? (
                            <span>
                              <span style={{ color: '#94a3b8' }}>vs {row.nextTargetName} </span>
                              <strong style={{ color: row.isActive ? '#fb7185' : '#64748b' }}>
                                (-{row.nextTargetGap.toLocaleString()}
                                {activePoMeta.unitLabel})
                              </strong>
                            </span>
                          ) : (
                            '-'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 4: MILESTONE OVERTAKE BREAKING ARTICLES LOG */}
      {viewMode === 'articles' && (
        <div className="panel" style={{ borderTop: '3px solid #e8174b' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 className="panel-title">
              <Sparkles size={15} color="#e8174b" />
              가상시즌 GOAT · 정규 · 플레이오프 역전 마일스톤 속보 아카이브 ({filteredOvertakes.length}건)
            </h3>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              {(
                [
                  { id: 'all', label: `전체 (${overtakes.length})` },
                  { id: 'regular', label: `정규 · GOAT (${overtakes.length - playoffOvertakesCount})` },
                  { id: 'playoff', label: `🔥 플레이오프 · 파이널 (${playoffOvertakesCount})` },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  id={`btn-article-scope-${f.id}`}
                  type="button"
                  className={`btn btn-sm ${articleScope === f.id ? 'btn-primary' : ''}`}
                  onClick={() => setArticleScope(f.id)}
                >
                  {f.label}
                </button>
              ))}
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setActiveTab('news')}
              >
                <Newspaper size={12} /> NBA 뉴스룸 →
              </button>
            </div>
          </div>
          <div className="panel-body">
            {filteredOvertakes.length === 0 ? (
              <div
                style={{
                  padding: '28px 18px',
                  textAlign: 'center',
                  borderRadius: 10,
                  background: 'rgba(15,23,42,0.7)',
                  border: '1px dashed rgba(148,163,184,0.3)',
                }}
              >
                <TrendingUp size={26} color="#38bdf8" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 14, fontWeight: 800, color: '#f8fafc', marginBottom: 6 }}>
                  {articleScope === 'playoff'
                    ? '아직 플레이오프 역전 마일스톤 기사가 발행되지 않았습니다.'
                    : '아직 가상시즌 역전 마일스톤 기사가 발행되지 않았습니다.'}
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', maxWidth: 580, margin: '0 auto', lineHeight: 1.55 }}>
                  {articleScope === 'playoff' ? (
                    <>
                      플레이오프 1R~파이널을 진행하면 <strong>Kevin Durant(PO 득점 Tim Duncan 추격 -188점)</strong>,{' '}
                      <strong>Jayson Tatum(PO 3점슛 Reggie Miller 추격 -15개)</strong>,{' '}
                      <strong>LeBron James(파이널 40+점 역대 1위 추격)</strong> 등 포스트시즌 레전드 추월과 파이널 40+점 폭발마다 즉시 특보 기사가 발행됩니다!
                    </>
                  ) : (
                    <>
                      정규시즌 경기와 플레이오프를 진행하면 <strong>Kevin Durant(득점 7위 Wilt 추격 -95점)</strong>,{' '}
                      <strong>Damian Lillard(3점슛 3위 Ray Allen 추격 -62개)</strong>,{' '}
                      <strong>LeBron James(어시스트 3위 Kidd 추격 · GOAT #1 추격)</strong> 등 현역 스타들이 레전드를
                      역전할 때마다 자동으로 이곳과 <strong>NBA 뉴스룸</strong>에 특보 기사가 발행됩니다!
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div id="goat-overtake-article-list" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {filteredOvertakes.map((ev) => {
                  const isPoEvent =
                    ev.scope === 'playoff' || ev.category.startsWith('po_') || ev.category === 'finals_40pt';
                  return (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 12,
                        padding: '12px 14px',
                        borderRadius: 10,
                        background:
                          ev.category === 'goat'
                            ? 'linear-gradient(90deg, rgba(253,185,39,0.12), rgba(15,23,42,0.9))'
                            : isPoEvent
                              ? 'linear-gradient(90deg, rgba(232,23,75,0.14), rgba(15,23,42,0.92))'
                              : 'rgba(15,23,42,0.85)',
                        border:
                          ev.category === 'goat'
                            ? '1px solid rgba(253,185,39,0.45)'
                            : isPoEvent
                              ? '1px solid rgba(232,23,75,0.5)'
                              : '1px solid rgba(148,163,184,0.22)',
                      }}
                    >
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 260 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          {isPoEvent && (
                            <span className="badge badge-amber font-mono">
                              🔥 PO 속보{ev.seriesLabel ? ` · ${ev.seriesLabel}` : ''}
                            </span>
                          )}
                          <span
                            className={`badge ${ev.category === 'goat' ? 'badge-amber' : 'badge-red'} font-mono`}
                          >
                            {ev.category === 'goat' ? '👑 GOAT 역전' : `🚨 ${ev.categoryLabel}`}
                          </span>
                          <span className="badge badge-sky font-mono">역대 #{ev.newRank} 등극</span>
                          <span className="font-mono" style={{ fontSize: 11, color: '#94a3b8' }}>
                            {ev.date} · {ev.season}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5, fontWeight: 800, color: '#f8fafc' }}>{ev.headline}</div>
                        <div className="font-mono" style={{ fontSize: 11.5, color: '#cbd5e1' }}>
                          <strong style={{ color: '#4ade80' }}>
                            {ev.overtakerName} ({ev.overtakerTeamAbbr})
                          </strong>
                          :{' '}
                          {ev.category === 'goat'
                            ? `${ev.newValue.toFixed(1)}점`
                            : `${ev.newValue.toLocaleString()}${ev.unitLabel}`}{' '}
                          → 추월한 전설: <strong style={{ color: '#fde68a' }}>{ev.overtakenName}</strong> (
                          {ev.category === 'goat'
                            ? `${ev.overtakenValue.toFixed(1)}점`
                            : `${ev.overtakenValue.toLocaleString()}${ev.unitLabel}`}
                          )
                        </div>
                      </div>

                      <button
                        type="button"
                        className="btn btn-sm"
                        style={{ borderColor: 'rgba(56,189,248,0.45)', color: '#7dd3fc' }}
                        onClick={() => setActiveTab('news')}
                      >
                        <Award size={12} /> 📰 속보 기사 읽기
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
