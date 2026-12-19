import { useMemo, useState } from 'react';
import { Award, BarChart3, BookmarkCheck, BookOpen, Crown, Medal, Search, Shield, Sparkles, Star, Trophy } from 'lucide-react';
import {
  computeHofScore,
  computeLeagueStatLeaders,
  computeMvpRaceTop5,
  computeSeasonAwards,
} from '../../state/facades/analyticsFacade';
import { useGameStore } from '../../state/gameStore';
import type { AwardWinner, PlayerCareerStats } from '../../types/game';
import { getOvrTier } from '../../utils/format';
import { DynastyBannerHall } from './DynastyBannerHall';
import { FranchiseHistoryPanel } from './FranchiseHistoryPanel';
import { GoatAndAllTimePanel } from './GoatAndAllTimePanel';
import { RetiredJerseysPanel } from './RetiredJerseysPanel';

type ArchiveSubTab =
  | 'awards'
  | 'goat_alltime'
  | 'franchise_history'
  | 'retired_jerseys'
  | 'dynasty'
  | 'hof'
  | 'career'
  | 'history'
  | 'records';
type CareerSortKey = 'pts' | 'ppg' | 'reb' | 'ast' | 'championships' | 'mvps' | 'hofScore';

function WinnerCard({
  title,
  accent,
  icon,
  winner,
  subtitle,
  teamColor,
  onSelectPlayer,
}: {
  title: string;
  accent: string;
  icon: React.ReactNode;
  winner: AwardWinner | null;
  subtitle: string;
  teamColor?: string;
  onSelectPlayer: (id: string) => void;
}) {
  return (
    <div className="award-trophy-card" style={{ borderColor: accent }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 700, color: accent }}>
          {icon}
          {title}
        </span>
        {winner && (
          <span
            className="team-monogram"
            style={{ width: 24, height: 24, fontSize: 10, background: teamColor ?? '#334155' }}
          >
            {winner.teamId}
          </span>
        )}
      </div>
      {winner ? (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
            <button
              className="player-link"
              style={{ fontSize: 16, fontWeight: 700 }}
              onClick={() => onSelectPlayer(winner.playerId)}
            >
              {winner.name}
            </button>
            <span className={`ovr-pill ovr-${getOvrTier(winner.ovr)}`}>{winner.ovr}</span>
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
            {winner.teamId} · {winner.pos} · {winner.gp}경기 출전
          </div>
          <div className="font-mono" style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
            {winner.ppg} PTS · {winner.rpg} REB · {winner.apg} AST
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 3 }}>
            {winner.spg} STL · {winner.bpg} BLK · FG {winner.fgPct}% · {subtitle}
          </div>
        </>
      ) : (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '12px 0' }}>
          정규시즌 경기 진행 시 자동 집계됩니다.
        </div>
      )}
    </div>
  );
}

export function ArchiveTab() {
  const {
    season,
    seasonStartYear,
    teams,
    userTeamId,
    playerStats,
    currentAwards,
    seasonHistory,
    careerStats,
    hallOfFame,
    leagueRecords,
    openHofCeremony,
    openPlayerProfile,
  } = useGameStore();

  const [subTab, setSubTab] = useState<ArchiveSubTab>('awards');
  const [retiredJerseyJumpTeamId, setRetiredJerseyJumpTeamId] = useState<string | null>(null);
  const [expandedSeason, setExpandedSeason] = useState<string | null>(null);
  const [careerQuery, setCareerQuery] = useState('');
  const [careerSort, setCareerSort] = useState<CareerSortKey>('pts');
  const [onlyMyTeam, setOnlyMyTeam] = useState(false);

  const teamMap = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const hasStats = useMemo(() => Object.values(playerStats).some((s) => s.gp > 0), [playerStats]);

  // Live projected awards if regular season is still in progress
  const activeAwards = useMemo(() => {
    if (currentAwards) return currentAwards;
    if (!hasStats) return null;
    return computeSeasonAwards(teams, playerStats, season, seasonStartYear);
  }, [currentAwards, hasStats, teams, playerStats, season, seasonStartYear]);

  const mvpRace = useMemo(() => {
    if (!hasStats) return [];
    return computeMvpRaceTop5(teams, playerStats, seasonStartYear);
  }, [hasStats, teams, playerStats, seasonStartYear]);

  const statLeaders = useMemo(() => {
    if (!hasStats) return null;
    return computeLeagueStatLeaders(teams, playerStats, seasonStartYear);
  }, [hasStats, teams, playerStats, seasonStartYear]);

  // Combine persisted multi-season careerStats with in-progress current-season playerStats (without double-counting)
  const combinedCareerList = useMemo(() => {
    const currentSeasonAlreadyArchived = seasonHistory.some((h) => h.season === season);
    const map: Record<string, PlayerCareerStats> = structuredClone(careerStats);

    if (!currentSeasonAlreadyArchived && hasStats) {
      for (const s of Object.values(playerStats)) {
        if (s.gp <= 0) continue;
        const ex = map[s.playerId];
        if (!ex) {
          const rec: PlayerCareerStats = {
            playerId: s.playerId,
            name: s.name,
            pos: s.pos,
            lastTeamId: s.teamId,
            seasons: 1,
            gp: s.gp,
            pts: s.pts,
            reb: s.reb,
            ast: s.ast,
            stl: s.stl,
            blk: s.blk,
            fgm: s.fgm,
            fga: s.fga,
            tpm: s.tpm,
            tpa: s.tpa,
            mvps: 0,
            finalsMvps: 0,
            dpoys: 0,
            roys: 0,
            sixthManAwards: 0,
            allNbaFirst: 0,
            allNbaSecond: 0,
            allNbaThird: 0,
            championships: 0,
            hofScore: 0,
          };
          rec.hofScore = computeHofScore(rec);
          map[s.playerId] = rec;
        } else {
          ex.lastTeamId = s.teamId;
          ex.seasons += 1;
          ex.gp += s.gp;
          ex.pts += s.pts;
          ex.reb += s.reb;
          ex.ast += s.ast;
          ex.stl += s.stl;
          ex.blk += s.blk;
          ex.fgm += s.fgm;
          ex.fga += s.fga;
          ex.tpm += s.tpm;
          ex.tpa += s.tpa;
          ex.hofScore = computeHofScore(ex);
        }
      }
    }

    return Object.values(map);
  }, [careerStats, playerStats, seasonHistory, season, hasStats]);

  const filteredCareer = useMemo(() => {
    const q = careerQuery.trim().toLowerCase();
    return combinedCareerList
      .filter((c) => (!onlyMyTeam || c.lastTeamId === userTeamId) && (!q || c.name.toLowerCase().includes(q) || c.lastTeamId.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (careerSort === 'ppg') {
          return b.pts / Math.max(1, b.gp) - a.pts / Math.max(1, a.gp);
        }
        return b[careerSort] - a[careerSort];
      })
      .slice(0, 60);
  }, [combinedCareerList, careerQuery, careerSort, onlyMyTeam, userTeamId]);

  const activeHofWatch = useMemo(() => {
    return combinedCareerList
      .filter((c) => !c.retiredSeason)
      .sort((a, b) => b.hofScore - a.hofScore)
      .slice(0, 10);
  }, [combinedCareerList]);

  const isFinalized = Boolean(currentAwards);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Sub-tab Navigation */}
      <div className="trade-subtabs">
        <div className="trade-subtab-group">
          <button
            id="subtab-archive-awards"
            className={`trade-subtab-btn ${subTab === 'awards' ? 'active' : ''}`}
            onClick={() => setSubTab('awards')}
          >
            <Award size={14} />
            시즌 어워드 &amp; MVP
          </button>
          <button
            id="subtab-archive-goat-alltime"
            className={`trade-subtab-btn ${subTab === 'goat_alltime' ? 'active' : ''}`}
            onClick={() => setSubTab('goat_alltime')}
          >
            <Crown size={14} />
            GOAT &amp; 역대 통산기록
            <span className={`badge ${(leagueRecords.milestoneOvertakes?.length ?? 0) > 0 ? 'badge-red' : 'badge-amber'}`}>
              {(leagueRecords.milestoneOvertakes?.length ?? 0) > 0
                ? `역전 ${leagueRecords.milestoneOvertakes!.length}`
                : 'TOP 30'}
            </span>
          </button>
          <button
            id="subtab-archive-franchise-history"
            className={`trade-subtab-btn ${subTab === 'franchise_history' ? 'active' : ''}`}
            onClick={() => setSubTab('franchise_history')}
          >
            <BookOpen size={14} />
            구단역사
            <span className="badge badge-amber">30구단</span>
          </button>
          <button
            id="subtab-archive-retired-jerseys"
            className={`trade-subtab-btn ${subTab === 'retired_jerseys' ? 'active' : ''}`}
            onClick={() => {
              setRetiredJerseyJumpTeamId(null);
              setSubTab('retired_jerseys');
            }}
          >
            <BookmarkCheck size={14} />
            영구결번
            <span className="badge badge-sky">
              {leagueRecords.retiredJerseys.length}
            </span>
          </button>
          <button
            id="subtab-archive-dynasty"
            className={`trade-subtab-btn ${subTab === 'dynasty' ? 'active' : ''}`}
            onClick={() => setSubTab('dynasty')}
          >
            <Sparkles size={14} />
            왕조 배너 · 반지 · 세리머니
            <span className="badge badge-amber">
              {seasonHistory.length + 1}S
            </span>
          </button>
          <button
            id="subtab-archive-hof"
            className={`trade-subtab-btn ${subTab === 'hof' ? 'active' : ''}`}
            onClick={() => setSubTab('hof')}
          >
            <Crown size={14} />
            명예의 전당 (HoF)
            <span className={`badge ${hallOfFame.length > 0 ? 'badge-amber' : 'badge-muted'}`}>
              {hallOfFame.length}
            </span>
          </button>
          <button
            id="subtab-archive-career"
            className={`trade-subtab-btn ${subTab === 'career' ? 'active' : ''}`}
            onClick={() => setSubTab('career')}
          >
            <BarChart3 size={14} />
            선수 커리어 스탯
          </button>
          <button
            id="subtab-archive-history"
            className={`trade-subtab-btn ${subTab === 'history' ? 'active' : ''}`}
            onClick={() => setSubTab('history')}
          >
            <Trophy size={14} />
            역대 리그 히스토리
            <span className={`badge ${seasonHistory.length > 0 ? 'badge-amber' : 'badge-muted'}`}>
              {seasonHistory.length}
            </span>
          </button>
          <button
            id="subtab-archive-records"
            className={`trade-subtab-btn ${subTab === 'records' ? 'active' : ''}`}
            onClick={() => setSubTab('records')}
          >
            <Trophy size={14} />
            역대 신기록실
          </button>
        </div>

        <span className={`badge ${isFinalized ? 'badge-green' : 'badge-sky'}`} style={{ padding: '5px 10px' }}>
          {season} · {isFinalized ? '어워드 공식 확정' : hasStats ? '실시간 어워드 레이스 집계 중' : '정규시즌 개막 대기'}
        </span>
      </div>

      {/* ======================== SUB-TAB: GOAT & ALL-TIME CAREER RECORDS (PHASE 43) ======================== */}
      {subTab === 'goat_alltime' && <GoatAndAllTimePanel />}

      {/* ======================== SUB-TAB: FRANCHISE HISTORY (PHASE 41) ======================== */}
      {subTab === 'franchise_history' && (
        <FranchiseHistoryPanel
          onJumpToRetiredJerseys={(teamId) => {
            setRetiredJerseyJumpTeamId(teamId ?? null);
            setSubTab('retired_jerseys');
          }}
          onJumpToDynastyHall={() => setSubTab('dynasty')}
        />
      )}

      {/* ======================== SUB-TAB: RETIRED JERSEYS (PHASE 41) ======================== */}
      {subTab === 'retired_jerseys' && (
        <RetiredJerseysPanel
          key={retiredJerseyJumpTeamId ?? 'default'}
          initialTeamFilterId={retiredJerseyJumpTeamId}
          onJumpToFranchiseHistory={() => setSubTab('franchise_history')}
        />
      )}

      {/* ======================== SUB-TAB: DYNASTY BANNER HALL & CEREMONY (PHASE 16 / 40-D) ======================== */}
      {subTab === 'dynasty' && (
        <DynastyBannerHall
          onJumpToRetiredJerseys={(teamId) => {
            setRetiredJerseyJumpTeamId(teamId ?? null);
            setSubTab('retired_jerseys');
          }}
          onJumpToFranchiseHistory={() => setSubTab('franchise_history')}
        />
      )}

      {/* ======================== SUB-TAB 1: SEASON AWARDS & MVP RACE ======================== */}
      {subTab === 'awards' && (
        <>
          {/* 4 Major Individual Awards */}
          <div className="awards-trophy-grid">
            <WinnerCard
              title={isFinalized ? '정규시즌 MVP (확정)' : '실시간 MVP 선두'}
              accent="#fdb927"
              icon={<Trophy size={14} />}
              winner={activeAwards?.mvp ?? null}
              subtitle="득점·효율·팀 승률 종합 1위"
              teamColor={activeAwards?.mvp ? teamMap.get(activeAwards.mvp.teamId)?.colors.primary : undefined}
              onSelectPlayer={openPlayerProfile}
            />
            <WinnerCard
              title={isFinalized ? '올해의 수비수 · DPOY' : '실시간 DPOY 선두'}
              accent="#38bdf8"
              icon={<Shield size={14} />}
              winner={activeAwards?.dpoy ?? null}
              subtitle="수비력·스틸·블록·팀 실점 종합"
              teamColor={activeAwards?.dpoy ? teamMap.get(activeAwards.dpoy.teamId)?.colors.primary : undefined}
              onSelectPlayer={openPlayerProfile}
            />
            <WinnerCard
              title={isFinalized ? '올해의 신인왕 · ROY' : '실시간 신인왕 선두'}
              accent="#4ade80"
              icon={<Sparkles size={14} />}
              winner={activeAwards?.roy ?? null}
              subtitle="루키 클래스 최고 활약"
              teamColor={activeAwards?.roy ? teamMap.get(activeAwards.roy.teamId)?.colors.primary : undefined}
              onSelectPlayer={openPlayerProfile}
            />
            <WinnerCard
              title={isFinalized ? '올해의 식스맨 · 6MOY' : '실시간 식스맨 선두'}
              accent="#fb923c"
              icon={<Medal size={14} />}
              winner={activeAwards?.sixthMan ?? null}
              subtitle="벤치 에이스 최우수 생산력"
              teamColor={activeAwards?.sixthMan ? teamMap.get(activeAwards.sixthMan.teamId)?.colors.primary : undefined}
              onSelectPlayer={openPlayerProfile}
            />
          </div>

          {/* MVP Race Top 5 */}
          {mvpRace.length > 0 && (
            <div className="panel">
              <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
                <h3 className="panel-title">
                  <Star size={16} color="#fdb927" />
                  {season} MVP 레이스 Top 5
                </h3>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  NBA CBA 65경기×20분+ 규정 적용 (현재 기준 {activeAwards?.minQualifyingGames ?? 1}경기+ · 15~19분 최대 2경기 인정)
                </span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>순위</th>
                      <th>선수명</th>
                      <th>팀</th>
                      <th>GP (20m+)</th>
                      <th>PPG</th>
                      <th>RPG</th>
                      <th>APG</th>
                      <th>FG%</th>
                      <th>MVP 지수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mvpRace.map((w, idx) => (
                      <tr key={w.playerId} className={w.teamId === userTeamId ? 'row-selected' : ''}>
                        <td className="font-mono" style={{ fontWeight: 700, color: idx === 0 ? '#fdb927' : 'var(--text-secondary)' }}>
                          #{idx + 1}
                        </td>
                        <td>
                          <button className="player-link" onClick={() => openPlayerProfile(w.playerId)}>
                            {w.name}
                          </button>{' '}
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{w.pos}</span>
                        </td>
                        <td>
                          <span className="badge badge-muted">{w.teamId}</span>
                        </td>
                        <td className="font-mono">
                          {w.gp}
                          {w.qualifyingGames !== undefined && (
                            <span style={{ fontSize: 10.5, color: '#4ade80', marginLeft: 4 }}>
                              ({w.qualifyingGames})
                            </span>
                          )}
                        </td>
                        <td className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                          {w.ppg}
                        </td>
                        <td className="font-mono">{w.rpg}</td>
                        <td className="font-mono">{w.apg}</td>
                        <td className="font-mono">{w.fgPct}%</td>
                        <td className="font-mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                          {w.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {activeAwards?.ineligibleStars && activeAwards.ineligibleStars.length > 0 && (
                <div
                  style={{
                    padding: '9px 14px',
                    borderTop: '1px solid var(--border-subtle)',
                    background: 'rgba(232, 23, 75, 0.08)',
                    fontSize: 11.5,
                    color: '#fda4af',
                  }}
                >
                  <strong>65경기×20분 규정 미달 제외 주요 선수:</strong>{' '}
                  {activeAwards.ineligibleStars
                    .map((s) => `${s.name}(${s.teamId}, 20분+ ${s.qualifyingGames ?? s.gp}G / ${s.ppg} PPG)`)
                    .join(' · ')}
                </div>
              )}
            </div>
          )}

          {/* All-NBA 1st / 2nd / 3rd Teams */}
          {activeAwards && activeAwards.allNbaFirst.length > 0 && (
            <div className="all-nba-grid">
              {[
                { label: 'All-NBA 1st Team', accent: '#fdb927', list: activeAwards.allNbaFirst },
                { label: 'All-NBA 2nd Team', accent: '#94a3b8', list: activeAwards.allNbaSecond },
                { label: 'All-NBA 3rd Team', accent: '#d97706', list: activeAwards.allNbaThird },
              ].map((tier) => (
                <div key={tier.label} className="panel">
                  <div className="panel-header">
                    <h3 className="panel-title" style={{ fontSize: 13.5, color: tier.accent }}>
                      <Award size={15} />
                      {tier.label}
                    </h3>
                    <span className="badge badge-muted">포지션 무관 Top 5</span>
                  </div>
                  <div className="panel-body" style={{ padding: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {tier.list.map((p, idx) => (
                      <div
                        key={p.playerId}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          background: p.teamId === userTeamId ? 'rgba(56, 189, 248, 0.1)' : 'var(--bg-elevated)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)', width: 16 }}>
                            {idx + 1}.
                          </span>
                          <div style={{ minWidth: 0 }}>
                            <button
                              className="player-link truncate-line"
                              style={{ fontSize: 12.5, display: 'block', maxWidth: 160 }}
                              onClick={() => openPlayerProfile(p.playerId)}
                            >
                              {p.name}
                            </button>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              {p.teamId} · {p.pos}
                            </div>
                          </div>
                        </div>
                        <div className="font-mono" style={{ fontSize: 11.5, textAlign: 'right', flexShrink: 0 }}>
                          <strong>{p.ppg}</strong> / {p.rpg} / {p.apg}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* League Stat Leaders (PPG / RPG / APG / SPG / BPG / 3PM) */}
          {statLeaders && (
            <div className="panel">
              <div className="panel-header">
                <h3 className="panel-title">
                  <BarChart3 size={16} color="#38bdf8" />
                  {season} 리그 주요 부문 스탯 리더보드 (Top 5)
                </h3>
              </div>
              <div className="panel-body">
                <div className="leaders-grid">
                  {(
                    [
                      ['득점 (PPG)', statLeaders.ppg, (w: AwardWinner) => w.ppg.toFixed(1)],
                      ['리바운드 (RPG)', statLeaders.rpg, (w: AwardWinner) => w.rpg.toFixed(1)],
                      ['어시스트 (APG)', statLeaders.apg, (w: AwardWinner) => w.apg.toFixed(1)],
                      ['스틸 (SPG)', statLeaders.spg, (w: AwardWinner) => w.spg.toFixed(1)],
                      ['블록 (BPG)', statLeaders.bpg, (w: AwardWinner) => w.bpg.toFixed(1)],
                      ['3점 성공 (3PM)', statLeaders.tpm, (w: AwardWinner) => w.score.toFixed(1)],
                    ] as const
                  ).map(([title, list, valFn]) => (
                    <div
                      key={title}
                      style={{
                        background: 'var(--bg-elevated)',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-subtle)',
                        padding: 12,
                      }}
                    >
                      <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', marginBottom: 8 }}>{title}</div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                        {list.map((w, i) => (
                          <div
                            key={w.playerId}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              fontSize: 12,
                            }}
                          >
                            <span className="truncate-line" style={{ maxWidth: '74%' }}>
                              <span className="font-mono" style={{ color: 'var(--text-muted)', marginRight: 5 }}>
                                {i + 1}.
                              </span>
                              <button
                                className="player-link"
                                style={{ fontSize: 12, color: w.teamId === userTeamId ? '#38bdf8' : 'var(--text-primary)' }}
                                onClick={() => openPlayerProfile(w.playerId)}
                              >
                                {w.name}
                              </button>{' '}
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>({w.teamId})</span>
                            </span>
                            <strong className="font-mono" style={{ color: i === 0 ? '#fdb927' : 'var(--text-primary)' }}>
                              {valFn(w)}
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ======================== SUB-TAB 2: MULTI-SEASON HISTORY ======================== */}
      {subTab === 'history' && (
        <div className="panel">
          <div className="panel-header">
            <h3 className="panel-title">
              <Trophy size={16} color="#fdb927" />
              역대 NBA 시즌 아카이브 ({seasonHistory.length}개 시즌 완주)
            </h3>
          </div>

          {seasonHistory.length === 0 ? (
            <div className="panel-body" style={{ textAlign: 'center', padding: '32px 16px', color: 'var(--text-secondary)' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>아직 완료된 시즌 기록이 없습니다.</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                정규시즌 82경기와 NBA 파이널까지 완료하면 우승팀, 파이널 MVP, 정규시즌 어워드, 내 팀 성적, 시즌 트레이드 수가
                이곳에 연도별로 영구 아카이브됩니다.
              </div>
            </div>
          ) : (
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>시즌</th>
                      <th>NBA 챔피언</th>
                      <th>준우승</th>
                      <th>파이널 MVP</th>
                      <th>정규시즌 MVP</th>
                      <th>신인왕 (ROY)</th>
                      <th>내 팀 성적</th>
                      <th>트레이드</th>
                      <th style={{ textAlign: 'right' }}>상세</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seasonHistory.map((h) => {
                      const isOpen = expandedSeason === h.season;
                      return (
                        <tr key={h.season} className={h.championId === userTeamId ? 'row-selected' : ''}>
                          <td className="font-mono" style={{ fontWeight: 700 }}>
                            {h.season}
                          </td>
                          <td>
                            <strong style={{ color: '#fdb927' }}>🏆 {h.championName}</strong>
                            {h.cupChampionName && (
                              <div style={{ fontSize: 10.5, color: 'var(--accent-sky)', marginTop: 2 }}>
                                NBA 컵: {h.cupChampionId} {h.cupMvpName ? `(MVP ${h.cupMvpName})` : ''}
                              </div>
                            )}
                            {h.allStarMvpName && (
                              <div style={{ fontSize: 10.5, color: '#fde68a', marginTop: 2 }}>
                                ⭐ 올스타 MVP: {h.allStarMvpName} ({h.allStarMvpTeamId})
                                {h.threePointChampName ? ` · 3PT ${h.threePointChampName}` : ''}
                                {h.dunkChampName ? ` · 덩크 ${h.dunkChampName}` : ''}
                              </div>
                            )}
                          </td>
                          <td style={{ color: 'var(--text-secondary)' }}>{h.runnerUpName}</td>
                          <td>
                            {h.finalsMvp ? (
                              <span>
                                <strong>{h.finalsMvp.name}</strong> ({h.finalsMvp.teamId})
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td>
                            {h.awards.mvp ? (
                              <span>
                                <strong>{h.awards.mvp.name}</strong> ({h.awards.mvp.teamId})
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td>
                            {h.awards.roy ? `${h.awards.roy.name} (${h.awards.roy.teamId})` : '-'}
                          </td>
                          <td className="font-mono">
                            {h.userTeamId} {h.userRecord} ({h.userConfRank}위)
                          </td>
                          <td className="font-mono">{h.tradeCount}건</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              className="btn btn-sm"
                              onClick={() => setExpandedSeason(isOpen ? null : h.season)}
                            >
                              {isOpen ? '닫기' : 'All-NBA'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {expandedSeason &&
                (() => {
                  const rec = seasonHistory.find((h) => h.season === expandedSeason);
                  if (!rec) return null;
                  return (
                    <div
                      style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid rgba(253, 185, 39, 0.35)',
                        borderRadius: 'var(--radius-sm)',
                        padding: 14,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ color: '#fdb927' }}>
                          {rec.season} 시즌 어워드 & 스탯 리더 상세
                        </strong>
                        <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          득점왕: {rec.scoringLeader ? `${rec.scoringLeader.name} (${rec.scoringLeader.ppg})` : '-'} ·
                          리바운드왕: {rec.reboundLeader ? `${rec.reboundLeader.name} (${rec.reboundLeader.rpg})` : '-'} ·
                          어시스트왕: {rec.assistLeader ? `${rec.assistLeader.name} (${rec.assistLeader.apg})` : '-'}
                        </span>
                      </div>
                      <div className="all-nba-grid">
                        {[
                          { label: 'All-NBA 1st', list: rec.awards.allNbaFirst },
                          { label: 'All-NBA 2nd', list: rec.awards.allNbaSecond },
                          { label: 'All-NBA 3rd', list: rec.awards.allNbaThird },
                        ].map((g) => (
                          <div key={g.label} style={{ background: 'var(--bg-surface)', padding: 10, borderRadius: 'var(--radius-sm)' }}>
                            <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8', marginBottom: 6 }}>
                              {g.label}
                            </div>
                            {g.list.map((p) => (
                              <div key={p.playerId} style={{ fontSize: 12, display: 'flex', justifyContent: 'space-between', padding: '2px 0' }}>
                                <span>
                                  {p.name} <span style={{ color: 'var(--text-muted)' }}>({p.teamId})</span>
                                </span>
                                <span className="font-mono">
                                  {p.ppg}/{p.rpg}/{p.apg}
                                </span>
                              </div>
                            ))}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}
            </div>
          )}
        </div>
      )}

      {/* ======================== SUB-TAB 3: CAREER CUMULATIVE STATS ======================== */}
      {subTab === 'career' && (
        <div className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h3 className="panel-title">
              <BarChart3 size={16} color="#38bdf8" />
              선수 커리어 누적 스탯 (상위 60명)
            </h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div style={{ position: 'relative' }}>
                <Search size={13} style={{ position: 'absolute', left: 9, top: 9, color: 'var(--text-muted)' }} />
                <input
                  className="search-input"
                  style={{ paddingLeft: 28, width: 170 }}
                  placeholder="선수명 / 팀 약어"
                  value={careerQuery}
                  onChange={(e) => setCareerQuery(e.target.value)}
                />
              </div>
              <button
                className={`btn btn-sm ${onlyMyTeam ? 'btn-sky' : ''}`}
                onClick={() => setOnlyMyTeam((v) => !v)}
              >
                내 팀만
              </button>
              <select
                className="search-input"
                value={careerSort}
                onChange={(e) => setCareerSort(e.target.value as CareerSortKey)}
              >
                <option value="pts">통산 득점순</option>
                <option value="ppg">평균 득점(PPG)순</option>
                <option value="reb">통산 리바운드순</option>
                <option value="ast">통산 어시스트순</option>
                <option value="championships">우승 반지순</option>
                <option value="mvps">MVP 횟수순</option>
                <option value="hofScore">HoF 지수순</option>
              </select>
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>선수명</th>
                  <th>팀</th>
                  <th>시즌</th>
                  <th>GP</th>
                  <th>통산 PTS</th>
                  <th>PPG</th>
                  <th>통산 REB</th>
                  <th>통산 AST</th>
                  <th>우승</th>
                  <th>MVP</th>
                  <th>All-NBA</th>
                  <th>HoF 지수</th>
                </tr>
              </thead>
              <tbody>
                {filteredCareer.map((c, idx) => {
                  const gp = Math.max(1, c.gp);
                  const allNba = c.allNbaFirst + c.allNbaSecond + c.allNbaThird;
                  return (
                    <tr key={c.playerId} className={c.lastTeamId === userTeamId ? 'row-selected' : ''}>
                      <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td>
                        <button className="player-link" onClick={() => openPlayerProfile(c.playerId)}>
                          {c.name}
                        </button>{' '}
                        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.pos}</span>
                        {c.retiredSeason && (
                          <span className="badge badge-amber" style={{ marginLeft: 5, fontSize: 9.5 }}>
                            은퇴 ({c.retiredSeason})
                          </span>
                        )}
                      </td>
                      <td>
                        <span className="badge badge-muted">{c.lastTeamId}</span>
                      </td>
                      <td className="font-mono">{c.seasons}</td>
                      <td className="font-mono">{c.gp}</td>
                      <td className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                        {c.pts.toLocaleString()}
                      </td>
                      <td className="font-mono">{(c.pts / gp).toFixed(1)}</td>
                      <td className="font-mono">{c.reb.toLocaleString()}</td>
                      <td className="font-mono">{c.ast.toLocaleString()}</td>
                      <td className="font-mono">{c.championships > 0 ? `🏆 ${c.championships}` : '-'}</td>
                      <td className="font-mono">{c.mvps > 0 ? c.mvps : '-'}</td>
                      <td className="font-mono">{allNba > 0 ? allNba : '-'}</td>
                      <td className="font-mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                        {c.hofScore}
                      </td>
                    </tr>
                  );
                })}
                {filteredCareer.length === 0 && (
                  <tr>
                    <td colSpan={13} style={{ textAlign: 'center', padding: 28, color: 'var(--text-muted)' }}>
                      정규시즌 경기를 진행하면 전 리그 선수들의 커리어 누적 스탯이 자동 기록됩니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ======================== SUB-TAB 4: HALL OF FAME ======================== */}
      {subTab === 'hof' && (
        <>
          <div className="panel">
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
              <h3 className="panel-title">
                <Crown size={17} color="#fdb927" />
                네이스미스 농구 명예의 전당 (Hall of Fame · {hallOfFame.length}명 헌액)
              </h3>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                  은퇴 시 커리어 HoF 지수 42+ · MVP · 파이널 MVP · 우승+All-NBA 달성 시 자동 헌액
                </span>
                <button
                  id="btn-archive-open-hof-ceremony"
                  className="btn btn-sm btn-primary"
                  style={{
                    background: 'linear-gradient(90deg, #d97706, #fdb927)',
                    borderColor: '#fde68a',
                    color: '#0a0e1a',
                    fontWeight: 800,
                  }}
                  onClick={() => openHofCeremony()}
                >
                  🏛️ 명예의 전당 헌액식 개최
                </button>
              </div>
            </div>
            <div className="panel-body">
              {hallOfFame.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '28px 16px',
                    background: 'var(--bg-elevated)',
                    borderRadius: 'var(--radius-sm)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 6 }}>아직 은퇴 후 헌액된 명예의 전당 레전드가 없습니다.</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    오프시즌에서 차기 시즌으로 롤오버할 때 은퇴하는 레전드 선수들 중 자격 요건을 충족한 선수가 자동으로 명예의
                    전당에 입성합니다.
                  </div>
                </div>
              ) : (
                <div className="hof-plaque-grid">
                  {hallOfFame.map((h) => (
                    <div key={h.playerId} className="hof-plaque-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <span className="badge badge-amber">🏛️ CLASS OF {h.inductedSeason}</span>
                        <span className="font-mono" style={{ fontSize: 12, fontWeight: 700, color: '#fdb927' }}>
                          HoF {h.hofScore}
                        </span>
                      </div>
                      <button
                        className="player-link"
                        style={{ fontSize: 17, fontWeight: 800, marginBottom: 2 }}
                        onClick={() => openPlayerProfile(h.playerId)}
                      >
                        {h.name}
                      </button>
                      <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginBottom: 8 }}>
                        {h.primaryTeamId} · {h.pos} · {h.seasons}시즌 ({h.totalPts.toLocaleString()} PTS)
                      </div>
                      <div className="font-mono" style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>
                        통산 평균 {h.careerPpg} PPG · {h.careerRpg} RPG · {h.careerApg} APG
                      </div>
                      <div style={{ fontSize: 11.5, color: '#fde68a' }}>{h.summary}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Active HoF Watch */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Sparkles size={16} color="#38bdf8" />
                현역 명예의 전당 유력 후보 (Active HoF Tracker Top 10)
              </h3>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>시뮬레이션 커리어 기준 HoF 지수</span>
            </div>
            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {activeHofWatch.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', textAlign: 'center', padding: 16 }}>
                  시즌 경기가 누적되면 현역 선수들의 HoF 지수 트래커가 표시됩니다.
                </div>
              ) : (
                activeHofWatch.map((c, idx) => {
                  const pct = Math.min(100, Math.round((c.hofScore / 70) * 100));
                  const allNba = c.allNbaFirst + c.allNbaSecond + c.allNbaThird;
                  return (
                    <div
                      key={c.playerId}
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '28px 180px 1fr 70px',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 10px',
                        borderRadius: 'var(--radius-sm)',
                        background: 'var(--bg-elevated)',
                      }}
                    >
                      <span className="font-mono" style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        #{idx + 1}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div className="truncate-line" style={{ fontWeight: 700, fontSize: 13 }}>
                          <button className="player-link" onClick={() => openPlayerProfile(c.playerId)}>
                            {c.name}
                          </button>{' '}
                          <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>({c.lastTeamId})</span>
                        </div>
                        <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                          {c.pts.toLocaleString()} PTS · 우승 {c.championships} · MVP {c.mvps} · All-NBA {allNba}
                        </div>
                      </div>
                      <div className="rating-bar-bg" style={{ height: 9 }}>
                        <div
                          className="rating-bar-fill"
                          style={{
                            width: `${pct}%`,
                            background: c.hofScore >= 42 ? '#fdb927' : '#38bdf8',
                          }}
                        />
                      </div>
                      <strong className="font-mono" style={{ textAlign: 'right', color: c.hofScore >= 42 ? '#fdb927' : '#38bdf8' }}>
                        {c.hofScore}
                      </strong>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* ======================== SUB-TAB 5: ALL-TIME LEAGUE RECORDS ======================== */}
      {subTab === 'records' && (
        <>
          {/* All-Time & Single-Game League Records Book */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">
                <Trophy size={17} color="#38bdf8" />
                NBA 역대 리그 신기록실 (All-Time &amp; Single-Game Records Book)
              </h3>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                정규시즌·플레이오프 시뮬레이션 중 기존 NBA 기록 돌파 시 자동 갱신
              </span>
            </div>
            <div className="table-wrap">
              <table id="league-records-table" className="data-table">
                <thead>
                  <tr>
                    <th>구분</th>
                    <th>기록 부문</th>
                    <th>최고 기록</th>
                    <th>보유자 / 팀</th>
                    <th>소속</th>
                    <th>상대</th>
                    <th>시즌 / 날짜</th>
                    <th>상태</th>
                  </tr>
                </thead>
                <tbody>
                  {leagueRecords.records.map((rec) => {
                    const catLabel =
                      rec.category === 'playoff'
                        ? '플레이오프'
                        : rec.category === 'team_season'
                          ? '팀 시즌'
                          : '단일 경기';
                    return (
                      <tr key={rec.key} className={rec.isUserEraRecord ? 'row-selected' : ''}>
                        <td>
                          <span
                            className={`badge ${
                              rec.category === 'playoff'
                                ? 'badge-amber'
                                : rec.category === 'team_season'
                                  ? 'badge-green'
                                  : 'badge-sky'
                            }`}
                          >
                            {catLabel}
                          </span>
                        </td>
                        <td style={{ fontWeight: 700 }}>{rec.title}</td>
                        <td className="font-mono" style={{ fontSize: 15, fontWeight: 800, color: '#fdb927' }}>
                          {rec.value}
                          {rec.unitLabel}
                        </td>
                        <td style={{ fontWeight: 700 }}>{rec.holderName}</td>
                        <td>
                          <span className="badge badge-muted">{rec.teamAbbr}</span>
                        </td>
                        <td className="font-mono" style={{ color: 'var(--text-secondary)' }}>
                          {rec.opponentAbbr ? `vs ${rec.opponentAbbr}` : '-'}
                        </td>
                        <td className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {rec.season} ({rec.date})
                        </td>
                        <td>
                          {rec.isUserEraRecord ? (
                            <span className="badge badge-amber">🏆 신기록 경신!</span>
                          ) : (
                            <span className="badge badge-muted">NBA 기준 기록</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
