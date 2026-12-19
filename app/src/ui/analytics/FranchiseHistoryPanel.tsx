import { useMemo, useState } from 'react';
import {
  Award,
  BookOpen,
  Calendar,
  Crown,
  Flame,
  History,
  Landmark,
  MapPin,
  Sparkles,
  Star,
  Trophy,
} from 'lucide-react';
import {
  buildFranchiseHistoryProfile,
} from '../../state/facades/analyticsFacade';
import { useGameStore } from '../../state/gameStore';

interface FranchiseHistoryPanelProps {
  onJumpToRetiredJerseys: (teamId?: string) => void;
  onJumpToDynastyHall: () => void;
}

type MomentFilter = 'all' | 'championship_ceremony' | 'jersey_hof' | 'trade';

export function FranchiseHistoryPanel({
  onJumpToRetiredJerseys,
  onJumpToDynastyHall,
}: FranchiseHistoryPanelProps) {
  const {
    season,
    teams,
    userTeamId,
    seasonHistory,
    careerStats,
    playerStats,
    leagueTrades,
    leagueRecords,
    hallOfFame,
    nbaCup,
  } = useGameStore();

  const [selectedTeamId, setSelectedTeamId] = useState<string>(
    () => userTeamId ?? teams[0]?.id ?? 'LAL'
  );
  const [momentFilter, setMomentFilter] = useState<MomentFilter>('all');

  const sortedTeams = useMemo(
    () => [...teams].sort((a, b) => a.abbr.localeCompare(b.abbr)),
    [teams]
  );

  const activeTeam = useMemo(
    () => teams.find((t) => t.id === selectedTeamId) ?? teams.find((t) => t.id === userTeamId) ?? teams[0],
    [teams, selectedTeamId, userTeamId]
  );

  const profile = useMemo(() => {
    if (!activeTeam) return null;
    return buildFranchiseHistoryProfile({
      team: activeTeam,
      allTeams: teams,
      userTeamId,
      currentSeason: season,
      seasonHistory,
      careerStats,
      playerStats,
      leagueTrades,
      leagueRecords,
      hallOfFame,
      nbaCup,
    });
  }, [
    activeTeam,
    teams,
    userTeamId,
    season,
    seasonHistory,
    careerStats,
    playerStats,
    leagueTrades,
    leagueRecords,
    hallOfFame,
    nbaCup,
  ]);

  const filteredMoments = useMemo(() => {
    if (!profile) return [];
    if (momentFilter === 'all') return profile.keyMoments;
    if (momentFilter === 'championship_ceremony') {
      return profile.keyMoments.filter(
        (m) => m.category === 'championship' || m.category === 'ceremony'
      );
    }
    if (momentFilter === 'jersey_hof') {
      return profile.keyMoments.filter((m) => m.category === 'jersey' || m.category === 'hof');
    }
    return profile.keyMoments.filter((m) => m.category === 'trade');
  }, [profile, momentFilter]);

  if (!profile) return null;

  const primary = profile.teamPrimaryColor || '#fdb927';

  return (
    <div id="franchise-history-studio" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Section 1: Franchise Heritage Hero Banner + 30-Team Selector */}
      <div
        id="franchise-history-hero"
        className="panel"
        style={{
          borderColor: 'rgba(253, 185, 39, 0.48)',
          background: `linear-gradient(135deg, rgba(15,23,42,0.98) 0%, ${primary}33 52%, rgba(253,185,39,0.12) 100%)`,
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div
                className="team-monogram"
                style={{
                  width: 56,
                  height: 56,
                  fontSize: 18,
                  fontWeight: 900,
                  background: primary,
                  border: '2px solid #fdb927',
                  boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
                }}
              >
                {profile.teamAbbr}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <BookOpen size={17} color="#fdb927" />
                  <h2 style={{ margin: 0, fontSize: 18, fontWeight: 900, color: '#fff' }}>
                    {profile.teamName} 구단역사 백과 &amp; 연대기
                  </h2>
                  {profile.isUserTeam && (
                    <span className="badge badge-amber" style={{ fontWeight: 800 }}>
                      내 구단 (USER FRANCHISE)
                    </span>
                  )}
                  <span className="badge badge-sky font-mono">
                    EST. {profile.foundedYear} · {profile.conference} · {profile.division}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: '#e2e8f0', fontWeight: 600 }}>
                  {profile.franchiseIdentity}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', fontSize: 11.5, color: '#94a3b8' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <History size={12} color="#38bdf8" /> {profile.relocationHistory}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <MapPin size={12} color="#fdb927" /> 홈 구장: {profile.homeArena}
                  </span>
                </div>
              </div>
            </div>

            {/* 30-Team Explorer & Quick Navigation */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <select
                id="select-franchise-history-team"
                value={profile.teamId}
                onChange={(e) => setSelectedTeamId(e.target.value)}
                style={{
                  background: '#0a0e1a',
                  color: '#f8fafc',
                  border: '1px solid rgba(253,185,39,0.52)',
                  borderRadius: 8,
                  padding: '6px 11px',
                  fontSize: 12.5,
                  fontWeight: 700,
                }}
              >
                {sortedTeams.map((t) => (
                  <option key={t.id} value={t.id} style={{ background: '#0a0e1a', color: '#f8fafc' }}>
                    {t.id === userTeamId ? `★ ${t.abbr} — ${t.name} (내 구단)` : `${t.abbr} — ${t.name}`}
                  </option>
                ))}
              </select>

              {!profile.isUserTeam && userTeamId && (
                <button
                  id="btn-fh-back-my-team"
                  type="button"
                  className="btn btn-sm"
                  onClick={() => setSelectedTeamId(userTeamId)}
                >
                  내 구단 복귀
                </button>
              )}

              <button
                id="btn-fh-jump-retired"
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(56,189,248,0.16)',
                  borderColor: 'rgba(56,189,248,0.52)',
                  color: '#7dd3fc',
                  fontWeight: 800,
                }}
                onClick={() => onJumpToRetiredJerseys(profile.teamId)}
              >
                <Star size={12} /> 👕 영구결번 ({profile.retiredJerseyCount}명) →
              </button>

              <button
                id="btn-fh-jump-dynasty"
                type="button"
                className="btn btn-sm"
                style={{
                  background: 'rgba(253,185,39,0.16)',
                  borderColor: 'rgba(253,185,39,0.52)',
                  color: '#fde68a',
                  fontWeight: 800,
                }}
                onClick={onJumpToDynastyHall}
              >
                <Crown size={12} /> 💍 반지 · 세리머니 홀 →
              </button>
            </div>
          </div>

          {/* Championship Years Heritage Strip */}
          <div
            id="franchise-championship-years-strip"
            style={{
              padding: '9px 12px',
              borderRadius: 10,
              background: 'rgba(10,14,26,0.78)',
              border: '1px solid rgba(253,185,39,0.28)',
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              flexWrap: 'wrap',
            }}
          >
            <span style={{ fontSize: 11.5, fontWeight: 800, color: '#fdb927', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <Trophy size={13} />
              NBA 파이널 우승 계보 ({profile.totalChampionships}회):
            </span>
            {profile.totalChampionships === 0 ? (
              <span style={{ fontSize: 11.5, color: '#94a3b8' }}>
                아직 NBA 파이널 우승 배너가 없습니다 — 구단 역사상 첫 래리 오브라이언 트로피에 도전하세요!
              </span>
            ) : (
              <>
                {profile.historicalChampionshipYears.map((yr) => (
                  <span
                    key={`hist-yr-${yr}`}
                    className="badge badge-amber font-mono"
                    style={{ fontSize: 10.5, fontWeight: 800 }}
                  >
                    {yr}
                  </span>
                ))}
                {profile.userEraChampionshipSeasons.map((s) => (
                  <span
                    key={`user-yr-${s}`}
                    className="badge badge-green font-mono"
                    style={{ fontSize: 10.5, fontWeight: 900 }}
                  >
                    🏆 {s} (재임 우승)
                  </span>
                ))}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Section 2: 4 Franchise All-Time KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-label">통산 NBA 우승 / 컨퍼런스 우승</div>
          <div className="kpi-value font-mono" style={{ color: '#fdb927' }}>
            {profile.totalChampionships}회{' '}
            <span style={{ fontSize: 14, color: '#94a3b8' }}>/ 컨퍼 {profile.confTitles}회</span>
          </div>
          <div className="kpi-sub">
            역대 {profile.historicalChampionshipYears.length}회 + 재임 시대 {profile.userEraChampionshipSeasons.length}회
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">프랜차이즈 통산 전적 (역사 + 세이브 합산)</div>
          <div className="kpi-value font-mono" style={{ color: '#38bdf8' }}>
            {profile.allTimeWinPct}
          </div>
          <div className="kpi-sub font-mono">
            {profile.allTimeWins.toLocaleString()}승 {profile.allTimeLosses.toLocaleString()}패
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">구단 공식 영구결번 래프터</div>
          <div className="kpi-value font-mono" style={{ color: '#4ade80' }}>
            {profile.retiredJerseyCount}명
          </div>
          <div className="kpi-sub">
            {profile.retiredJerseys.slice(0, 3).map((j) => `#${j.jerseyNumber} ${j.playerName}`).join(' · ') || '등록 대기 중'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">네이스미스 명예의 전당 (HOF)</div>
          <div className="kpi-value font-mono" style={{ color: '#f472b6' }}>
            {profile.totalHofCount}명
          </div>
          <div className="kpi-sub">
            역대 헌액 + 세이브 신규 입성 {profile.saveHofInductees.length}명
          </div>
        </div>
      </div>

      {/* Section 3: 2-Column Core History Board (Era Milestones + All-Time Leaders) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.08fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT: Era Milestones Timeline */}
        <div id="franchise-eras-timeline" className="panel" style={{ borderTop: '3px solid #fdb927' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between' }}>
            <h3 className="panel-title">
              <Sparkles size={15} color="#fdb927" />
              시대별 구단 황금기 &amp; 마일스톤 연대기
            </h3>
            <span className="badge badge-amber">{profile.eras.length}개 시대</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
            {profile.eras.map((era, idx) => (
              <div
                key={`${era.period}-${idx}`}
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: era.isUserEra
                    ? 'linear-gradient(135deg, rgba(56,189,248,0.16), rgba(15,23,42,0.95))'
                    : 'rgba(15,23,42,0.8)',
                  border: era.isUserEra
                    ? '1.5px solid rgba(56,189,248,0.62)'
                    : '1px solid rgba(148,163,184,0.2)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <span className={`badge font-mono ${era.isUserEra ? 'badge-sky' : 'badge-amber'}`}>
                    {era.period}
                  </span>
                  {era.isUserEra ? (
                    <span className="badge badge-green" style={{ fontWeight: 800 }}>
                      ● LIVE 재임 시대
                    </span>
                  ) : era.championships && era.championships.length > 0 ? (
                    <span className="badge badge-amber">
                      🏆 우승 {era.championships.length}회
                    </span>
                  ) : (
                    <span className="badge badge-muted">핵심 시대</span>
                  )}
                </div>
                <div style={{ fontSize: 13.5, fontWeight: 800, color: '#fff' }}>{era.title}</div>
                <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.5 }}>{era.summary}</div>
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT: Franchise All-Time Stat Leaders vs User Era */}
        <div id="franchise-alltime-leaders" className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
            <h3 className="panel-title">
              <Award size={15} color="#38bdf8" />
              구단 역대 부문별 통산 리더 vs 세이브 재임 시대
            </h3>
            <span className="badge badge-sky">5대 핵심 기록</span>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {profile.statLeaders.map((st) => (
              <div
                key={st.statKey}
                style={{
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: st.brokenByUserEra
                    ? 'linear-gradient(135deg, rgba(16,185,129,0.16), rgba(15,23,42,0.95))'
                    : 'rgba(15,23,42,0.8)',
                  border: st.brokenByUserEra
                    ? '1.5px solid rgba(16,185,129,0.6)'
                    : '1px solid rgba(148,163,184,0.18)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc' }}>{st.label}</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    {st.brokenByUserEra && (
                      <span className="badge badge-green" style={{ fontWeight: 800 }}>
                        <Flame size={10} style={{ marginRight: 2 }} /> 재임 시대 신기록 경신!
                      </span>
                    )}
                    <span className="font-mono" style={{ fontSize: 12.5, fontWeight: 800, color: '#fdb927' }}>
                      역대 1위: {st.historicalHolder} ({st.historicalValue.toLocaleString()})
                    </span>
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: '#cbd5e1' }}>
                  <span>
                    세이브 시대 1위:{' '}
                    <strong style={{ color: st.userEraHolder ? '#7dd3fc' : '#64748b' }}>
                      {st.userEraHolder
                        ? `${st.userEraHolder} (${st.userEraValue.toLocaleString()} ${st.unit})`
                        : '시즌 경기 진행 시 자동 집계'}
                    </strong>
                  </span>
                  <span className="font-mono" style={{ color: '#94a3b8' }}>
                    달성률 {st.progressPct}%
                  </span>
                </div>

                <div
                  style={{
                    height: 6,
                    borderRadius: 99,
                    background: 'rgba(148,163,184,0.18)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(st.userEraValue > 0 ? 4 : 0, st.progressPct)}%`,
                      height: '100%',
                      borderRadius: 99,
                      background: st.brokenByUserEra
                        ? 'linear-gradient(90deg, #10b981, #4ade80)'
                        : 'linear-gradient(90deg, #0284c7, #38bdf8)',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section 4: Season-by-Season Ledger + Key Franchise Moments */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.05fr) minmax(0, 0.95fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT: Season-by-Season Franchise Ledger */}
        <div id="franchise-season-ledger" className="panel" style={{ borderTop: '3px solid #10b981' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between' }}>
            <h3 className="panel-title">
              <Calendar size={15} color="#4ade80" />
              재임 시즌별 구단 결산표 ({profile.seasonLedger.length}시즌)
            </h3>
            <span className="badge badge-green">LIVE + 완료 시즌</span>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>시즌</th>
                  <th>성적</th>
                  <th>승률</th>
                  <th>순위</th>
                  <th>결과 / 우승</th>
                  <th style={{ textAlign: 'right' }}>트레이드</th>
                </tr>
              </thead>
              <tbody>
                {profile.seasonLedger.map((row) => (
                  <tr key={`ledger-${row.season}`} className={row.isChampionship ? 'row-selected' : ''}>
                    <td className="font-mono" style={{ fontWeight: 800 }}>
                      {row.season}{' '}
                      {row.isLive && (
                        <span className="badge badge-sky" style={{ marginLeft: 4, fontSize: 9.5 }}>
                          LIVE
                        </span>
                      )}
                    </td>
                    <td className="font-mono" style={{ fontWeight: 700 }}>{row.record}</td>
                    <td className="font-mono" style={{ color: '#94a3b8' }}>{row.winPct}</td>
                    <td className="font-mono">{row.confRank}</td>
                    <td style={{ fontSize: 12, color: row.isChampionship ? '#fdb927' : '#e2e8f0', fontWeight: row.isChampionship ? 800 : 600 }}>
                      {row.resultLabel}
                    </td>
                    <td className="font-mono" style={{ textAlign: 'right', color: '#94a3b8' }}>
                      {row.tradeCount}건
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT: Key Franchise Moments Log */}
        <div id="franchise-key-moments" className="panel" style={{ borderTop: '3px solid #e8174b' }}>
          <div className="panel-header" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
            <h3 className="panel-title">
              <Landmark size={15} color="#fb7185" />
              구단 주요 역사 사건 로그 ({filteredMoments.length}건)
            </h3>
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(
                [
                  { id: 'all', label: '전체' },
                  { id: 'championship_ceremony', label: '우승·세리머니' },
                  { id: 'jersey_hof', label: '영구결번·HOF' },
                  { id: 'trade', label: '트레이드' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  id={`btn-fh-moment-filter-${f.id}`}
                  type="button"
                  className="btn btn-sm"
                  style={{
                    padding: '3px 8px',
                    fontSize: 10.5,
                    background: momentFilter === f.id ? 'rgba(232,23,75,0.22)' : 'rgba(15,23,42,0.75)',
                    borderColor: momentFilter === f.id ? '#fb7185' : 'rgba(148,163,184,0.25)',
                    color: momentFilter === f.id ? '#fff' : '#94a3b8',
                  }}
                  onClick={() => setMomentFilter(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {filteredMoments.length === 0 ? (
              <div style={{ fontSize: 12, color: '#94a3b8', padding: '14px 4px', textAlign: 'center' }}>
                해당 분류의 구단 역사 사건이 아직 없습니다. 시즌 진행·트레이드·영구결번·세리머니 완료 시 자동으로 편찬됩니다.
              </div>
            ) : (
              filteredMoments.slice(0, 10).map((m) => (
                <div
                  key={m.id}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: 'rgba(15,23,42,0.8)',
                    border: '1px solid rgba(148,163,184,0.2)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                    <span className="badge badge-amber" style={{ fontSize: 10 }}>{m.badge}</span>
                    <span className="font-mono" style={{ fontSize: 10.5, color: '#94a3b8' }}>
                      {m.season} · {m.date}
                    </span>
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 800, color: '#f8fafc' }}>{m.title}</div>
                  <div style={{ fontSize: 11.5, color: '#cbd5e1', lineHeight: 1.45 }}>{m.detail}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
