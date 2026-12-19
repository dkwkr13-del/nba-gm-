import { useMemo, useState } from 'react';
import {
  Award,
  Crown,
  FastForward,
  Flame,
  Play,
  Sparkles,
  Star,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {
  buildAllStarWeekendState,
} from '../../state/facades/matchFacade';
import { useGameStore } from '../../state/gameStore';
import type { AllStarGameBoxLine, AllStarPlayerEntry } from '../../types/game';
import { getOvrTier } from '../../utils/format';

type AllStarSubTab = 'rosters' | 'contests' | 'game';

function formatVotes(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M표`;
  return `${Math.round(n / 1000)}K표`;
}

export function AllStarTab() {
  const {
    season,
    seasonStartYear,
    currentDate,
    teams,
    userTeamId,
    playerStats,
    allStar,
    simToAllStarBreak,
    runAllStarThreePointContest,
    runAllStarDunkContest,
    runAllStarGame,
    openPlayerProfile,
  } = useGameStore();

  const [subTab, setSubTab] = useState<AllStarSubTab>('rosters');

  const activeAllStar = useMemo(() => {
    if (allStar) return allStar;
    return buildAllStarWeekendState(teams, playerStats, season, seasonStartYear, 'preview');
  }, [allStar, teams, playerStats, season, seasonStartYear]);

  const isLocked = activeAllStar.stage !== 'preview';
  const canJumpToBreak = currentDate < activeAllStar.eventStartDate;
  const canRunEvents = currentDate >= activeAllStar.selectionDate || isLocked;

  const eastCaptain = activeAllStar.eastRoster.find((p) => p.isCaptain) ?? activeAllStar.eastRoster[0];
  const westCaptain = activeAllStar.westRoster.find((p) => p.isCaptain) ?? activeAllStar.westRoster[0];

  const userTeamAllStars = useMemo(() => {
    if (!userTeamId) return [];
    return [...activeAllStar.eastRoster, ...activeAllStar.westRoster].filter((p) => p.teamId === userTeamId);
  }, [activeAllStar, userTeamId]);

  const eastAvgOvr = (
    activeAllStar.eastRoster.reduce((s, p) => s + p.ovr, 0) / Math.max(1, activeAllStar.eastRoster.length)
  ).toFixed(1);
  const westAvgOvr = (
    activeAllStar.westRoster.reduce((s, p) => s + p.ovr, 0) / Math.max(1, activeAllStar.westRoster.length)
  ).toFixed(1);

  const stageLabel: Record<typeof activeAllStar.stage, { txt: string; cls: string }> = {
    preview: { txt: '실시간 팬 투표 예측', cls: 'badge-sky' },
    selected: { txt: '24인 공식 확정 · 이벤트 대기', cls: 'badge-amber' },
    saturday_done: { txt: '새터데이 종료 · 올스타전 대기', cls: 'badge-amber' },
    complete: { txt: '올스타 위켄드 종료', cls: 'badge-green' },
  };

  const renderRosterColumn = (conf: 'East' | 'West', roster: AllStarPlayerEntry[], accent: string, avgOvr: string) => {
    const starters = roster.filter((p) => p.role === 'starter');
    const reserves = roster.filter((p) => p.role === 'reserve');
    const confLabel = conf === 'East' ? '동부 콘퍼런스 올스타 (EAST)' : '서부 콘퍼런스 올스타 (WEST)';

    return (
      <div className="panel" style={{ borderTop: `3px solid ${accent}` }}>
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
          <h2 className="panel-title" style={{ color: accent }}>
            <Star size={16} color={accent} />
            {confLabel}
          </h2>
          <span className="badge badge-muted font-mono">평균 OVR {avgOvr} · 12인</span>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Starters */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 6 }}>
              선발 라인업 (STARTERS · 5인)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {starters.map((p) => {
                const isMine = p.teamId === userTeamId;
                return (
                  <div
                    key={p.playerId}
                    className={`as-player-row ${isMine ? 'is-user-star' : ''}`}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 9, minWidth: 0 }}>
                      <span
                        className="team-monogram"
                        style={{ width: 28, height: 26, fontSize: 10.5, background: p.teamColor, flexShrink: 0 }}
                      >
                        {p.teamAbbr}
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <button
                            className="player-link"
                            style={{ fontWeight: 700, fontSize: 13.5 }}
                            onClick={() => openPlayerProfile(p.playerId)}
                          >
                            {p.name}
                          </button>
                          {p.isCaptain && (
                            <span className="badge badge-amber" style={{ fontSize: 9.5, padding: '1px 5px' }}>
                              <Crown size={9} /> 캡틴
                            </span>
                          )}
                          {isMine && (
                            <span className="badge badge-green" style={{ fontSize: 9.5, padding: '1px 5px' }}>
                              내 구단
                            </span>
                          )}
                        </div>
                        <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {p.pos} · {p.ppg} PPG · {p.rpg} RPG · {p.apg} APG
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`}>{p.ovr}</span>
                      <div className="font-mono" style={{ fontSize: 10, color: 'var(--text-muted)', marginTop: 2 }}>
                        {formatVotes(p.fanVotes)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Reserves */}
          <div>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.06em', marginBottom: 6 }}>
              리저브 로스터 (RESERVES · 7인)
            </div>
            <div className="as-reserves-grid">
              {reserves.map((p) => {
                const isMine = p.teamId === userTeamId;
                return (
                  <div key={p.playerId} className={`as-reserve-chip ${isMine ? 'is-user-star' : ''}`}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                      <span
                        className="team-monogram"
                        style={{ width: 22, height: 20, fontSize: 9, background: p.teamColor, flexShrink: 0 }}
                      >
                        {p.teamAbbr}
                      </span>
                      <button
                        className="player-link"
                        style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                        onClick={() => openPlayerProfile(p.playerId)}
                      >
                        {p.name}
                      </button>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                      <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {p.pos} · {p.ppg}p/{p.rpg}r/{p.apg}a
                      </span>
                      <span className={`ovr-pill ovr-${getOvrTier(p.ovr)}`} style={{ fontSize: 11, height: 18 }}>
                        {p.ovr}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderBoxTable = (title: string, accent: string, rows: AllStarGameBoxLine[], mvpId: string) => (
    <div className="panel" style={{ borderTop: `3px solid ${accent}` }}>
      <div className="panel-header">
        <h3 className="panel-title" style={{ color: accent }}>{title}</h3>
        <span className="badge badge-muted">12인 박스스코어</span>
      </div>
      <div className="table-wrap">
        <table className="data-table">
          <thead>
            <tr>
              <th>선수</th>
              <th>팀</th>
              <th style={{ textAlign: 'right' }}>MIN</th>
              <th style={{ textAlign: 'right' }}>PTS</th>
              <th style={{ textAlign: 'right' }}>REB</th>
              <th style={{ textAlign: 'right' }}>AST</th>
              <th style={{ textAlign: 'right' }}>3PM-A</th>
              <th style={{ textAlign: 'right' }}>FG</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const isMvp = r.playerId === mvpId;
              return (
                <tr key={r.playerId} className={isMvp ? 'row-selected' : ''}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                      <button className="player-link" style={{ fontWeight: isMvp ? 800 : 600 }} onClick={() => openPlayerProfile(r.playerId)}>
                        {r.name}
                      </button>
                      {r.starter && <span className="badge badge-muted" style={{ fontSize: 9, padding: '0 4px' }}>선발</span>}
                      {isMvp && <span className="badge badge-amber" style={{ fontSize: 9, padding: '0 4px' }}>MVP</span>}
                    </div>
                  </td>
                  <td>
                    <span className="team-monogram" style={{ width: 24, height: 20, fontSize: 9.5, background: r.teamColor }}>
                      {r.teamId}
                    </span>
                  </td>
                  <td className="font-mono" style={{ textAlign: 'right', color: 'var(--text-muted)' }}>{r.min}</td>
                  <td className="font-mono" style={{ textAlign: 'right', fontWeight: 800, color: isMvp ? '#fdb927' : 'var(--text-primary)' }}>
                    {r.pts}
                  </td>
                  <td className="font-mono" style={{ textAlign: 'right' }}>{r.reb}</td>
                  <td className="font-mono" style={{ textAlign: 'right' }}>{r.ast}</td>
                  <td className="font-mono" style={{ textAlign: 'right', color: '#38bdf8' }}>
                    {r.tpm}-{r.tpa}
                  </td>
                  <td className="font-mono" style={{ textAlign: 'right', color: 'var(--text-secondary)' }}>
                    {r.fgm}-{r.fga}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top 4-KPI All-Star Hero Strip */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ borderColor: 'rgba(253, 185, 39, 0.4)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span className="kpi-label">{activeAllStar.year} NBA 올스타 위켄드</span>
            <span className={`badge ${stageLabel[activeAllStar.stage].cls}`}>{stageLabel[activeAllStar.stage].txt}</span>
          </div>
          <div className="kpi-value" style={{ fontSize: 17, color: '#fdb927', marginTop: 4 }}>
            {activeAllStar.hostCity.split(' (')[0]}
          </div>
          <div className="kpi-sub">
            {activeAllStar.hostCity} ·{' '}
            <span className="font-mono" style={{ whiteSpace: 'nowrap' }}>
              {activeAllStar.eventStartDate.slice(5)} ~ {activeAllStar.eventEndDate.slice(5)}
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">동 · 서부 올스타 캡틴</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 4 }}>
            <div style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#38bdf8', fontWeight: 700 }}>EAST</span>
              <strong>{eastCaptain ? `${eastCaptain.name} (${eastCaptain.teamAbbr})` : '-'}</strong>
            </div>
            <div style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: '#fb7185', fontWeight: 700 }}>WEST</span>
              <strong>{westCaptain ? `${westCaptain.name} (${westCaptain.teamAbbr})` : '-'}</strong>
            </div>
          </div>
          <div className="kpi-sub" style={{ marginTop: 4 }}>
            선발 10인 · 리저브 14인 (총 24인)
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">우리 구단 배출 올스타</div>
          <div className="kpi-value font-mono" style={{ color: userTeamAllStars.length > 0 ? '#4ade80' : 'var(--text-secondary)' }}>
            {userTeamAllStars.length} <span style={{ fontSize: 13, color: 'var(--text-secondary)' }}>명</span>
          </div>
          <div className="kpi-sub" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {userTeamAllStars.length > 0
              ? userTeamAllStars.map((s) => `${s.name}(${s.role === 'starter' ? '선발' : '리저브'})`).join(', ')
              : '현재 명단 기준 선발 선수 없음'}
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-label">주요 타이틀 현황</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 4, fontSize: 12 }}>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>올스타 MVP: </span>
              <strong style={{ color: '#fdb927' }}>
                {activeAllStar.gameResult ? `${activeAllStar.gameResult.mvp.name} (${activeAllStar.gameResult.mvp.pts}점)` : '미진행'}
              </strong>
            </div>
            <div>
              <span style={{ color: 'var(--text-muted)' }}>3점슛 / 덩크: </span>
              <strong>
                {activeAllStar.threePointContest?.championName ?? '대기'} / {activeAllStar.dunkContest?.championName ?? '대기'}
              </strong>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-Navigation & Event Action Controls */}
      <div className="panel">
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              id="tab-as-rosters"
              className={`btn btn-sm ${subTab === 'rosters' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('rosters')}
            >
              <Users size={13} />
              동부 vs 서부 로스터 (24인)
            </button>
            <button
              id="tab-as-contests"
              className={`btn btn-sm ${subTab === 'contests' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('contests')}
            >
              <Flame size={13} />
              올스타 새터데이 (3점슛 · 슬램덩크)
            </button>
            <button
              id="tab-as-game"
              className={`btn btn-sm ${subTab === 'game' ? 'btn-primary' : ''}`}
              onClick={() => setSubTab('game')}
            >
              <Trophy size={13} />
              올스타전 매치 & MVP
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {canJumpToBreak && (
              <button id="btn-sim-to-allstar" className="btn btn-sm btn-sky" onClick={simToAllStarBreak}>
                <FastForward size={13} />
                올스타 브레이크({activeAllStar.eventStartDate.slice(5)})까지 이동
              </button>
            )}
            {canRunEvents && !activeAllStar.threePointContest && (
              <button
                id="btn-quick-3pt"
                className="btn btn-sm"
                onClick={() => {
                  setSubTab('contests');
                  void runAllStarThreePointContest();
                }}
              >
                <Target size={13} />
                3점슛 컨테스트
              </button>
            )}
            {canRunEvents && !activeAllStar.dunkContest && (
              <button
                id="btn-quick-dunk"
                className="btn btn-sm"
                onClick={() => {
                  setSubTab('contests');
                  void runAllStarDunkContest();
                }}
              >
                <Flame size={13} />
                슬램덩크 컨테스트
              </button>
            )}
            {canRunEvents && !activeAllStar.gameResult && (
              <button
                id="btn-quick-asg"
                className="btn btn-sm btn-primary"
                onClick={() => {
                  setSubTab('game');
                  void runAllStarGame();
                }}
              >
                <Play size={13} />
                올스타전 시뮬레이션
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ================= SUB-TAB 1: EAST VS WEST ROSTERS ================= */}
      {subTab === 'rosters' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {!isLocked && (
            <div
              className="panel"
              style={{
                padding: '12px 16px',
                background: 'linear-gradient(90deg, rgba(56, 189, 248, 0.12), rgba(253, 185, 39, 0.08))',
                borderColor: 'rgba(56, 189, 248, 0.35)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                fontSize: 12.5,
              }}
            >
              <div>
                <Sparkles size={14} color="#38bdf8" style={{ verticalAlign: 'middle', marginRight: 6 }} />
                <strong>실시간 올스타 선발 예측:</strong> 현재 성적·스탯·OVR 기준으로 산출된 중간 집계입니다.{' '}
                <strong>{activeAllStar.selectionDate}</strong>에 공식 24인이 확정되며,{' '}
                <strong>{activeAllStar.eventStartDate}</strong>부터 새터데이 컨테스트와 올스타전을 직접 진행할 수 있습니다.
              </div>
              <button className="btn btn-sm btn-primary" onClick={simToAllStarBreak}>
                올스타 위켄드로 바로 이동
              </button>
            </div>
          )}

          <div className="as-two-col">
            {renderRosterColumn('East', activeAllStar.eastRoster, '#38bdf8', eastAvgOvr)}
            {renderRosterColumn('West', activeAllStar.westRoster, '#e8174b', westAvgOvr)}
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: ALL-STAR SATURDAY NIGHT ================= */}
      {subTab === 'contests' && (
        <div className="as-two-col">
          {/* Left: 3-Point Contest */}
          <div className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Target size={16} color="#38bdf8" />
                3점슛 컨테스트 (8인 예선 → 3인 결승 · 40점 만점)
              </h2>
              {!activeAllStar.threePointContest ? (
                <button
                  id="btn-run-3pt"
                  className="btn btn-sm btn-primary"
                  disabled={!canRunEvents}
                  onClick={runAllStarThreePointContest}
                >
                  <Play size={13} />
                  {canRunEvents ? '3점슛 컨테스트 시작' : `${activeAllStar.selectionDate.slice(5)} 개막 대기`}
                </button>
              ) : (
                <span className="badge badge-amber">
                  🏆 우승: {activeAllStar.threePointContest.championName} ({activeAllStar.threePointContest.championTeamId})
                </span>
              )}
            </div>

            <div className="panel-body">
              {!activeAllStar.threePointContest ? (
                <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                  <p style={{ marginBottom: 10 }}>
                    리그 최정상급 3점 슈터 8명이 5개 랙(머니볼 랙 포함) + 2개의 딥 3점 스타리 볼(최대 40점)로 승부를 겨룹니다.
                  </p>
                  {!canRunEvents && (
                    <button className="btn btn-sm btn-sky" onClick={simToAllStarBreak}>
                      올스타 브레이크로 이동해 개막하기
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {activeAllStar.threePointContest.contestants.map((c, idx) => (
                    <div key={c.playerId} className={`as-contest-card ${c.isChampion ? 'is-champ' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="font-mono" style={{ width: 22, fontSize: 12, fontWeight: 800, color: c.isChampion ? '#fdb927' : 'var(--text-muted)' }}>
                            #{idx + 1}
                          </span>
                          <span className="team-monogram" style={{ width: 24, height: 22, fontSize: 9.5, background: c.teamColor }}>
                            {c.teamId}
                          </span>
                          <div>
                            <button className="player-link" style={{ fontWeight: 700, fontSize: 13 }} onClick={() => openPlayerProfile(c.playerId)}>
                              {c.name}
                            </button>
                            <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                              SHT {c.sht} · 경기당 3PM {c.tpmPg}
                            </div>
                          </div>
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          {c.finalScore !== undefined ? (
                            <div className="font-mono" style={{ fontSize: 13.5, fontWeight: 800, color: c.isChampion ? '#fdb927' : '#38bdf8' }}>
                              결승 {c.finalScore}점{' '}
                              <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>(예선 {c.round1Score})</span>
                            </div>
                          ) : (
                            <div className="font-mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                              예선 {c.round1Score}점
                            </div>
                          )}
                          {c.isChampion && <span className="badge badge-amber" style={{ fontSize: 9.5 }}>CHAMPION</span>}
                        </div>
                      </div>

                      {/* 5 Racks + Starry Range Breakdown */}
                      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginTop: 6 }}>
                        {(c.racksFinal ?? c.racksRound1).map((pts, rIdx) => (
                          <span key={rIdx} className="as-rack-pill font-mono">
                            {rIdx < 4 ? `R${rIdx + 1}` : rIdx === 4 ? 'MB' : 'DEEP'} {pts}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right: Slam Dunk Contest */}
          <div className="panel" style={{ borderTop: '3px solid #fdb927' }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h2 className="panel-title">
                <Flame size={16} color="#fdb927" />
                슬램덩크 컨테스트 (4인 예선 → 2인 결승 · 50점 만점)
              </h2>
              {!activeAllStar.dunkContest ? (
                <button
                  id="btn-run-dunk"
                  className="btn btn-sm btn-primary"
                  disabled={!canRunEvents}
                  onClick={runAllStarDunkContest}
                >
                  <Play size={13} />
                  {canRunEvents ? '슬램덩크 컨테스트 시작' : `${activeAllStar.selectionDate.slice(5)} 개막 대기`}
                </button>
              ) : (
                <span className="badge badge-amber">
                  🔥 우승: {activeAllStar.dunkContest.championName} ({activeAllStar.dunkContest.championTeamId})
                </span>
              )}
            </div>

            <div className="panel-body">
              {!activeAllStar.dunkContest ? (
                <div style={{ padding: '26px 12px', textAlign: 'center', color: 'var(--text-secondary)', fontSize: 13 }}>
                  <p style={{ marginBottom: 10 }}>
                    NBA 최고의 하이플라이어 4인이 라운드당 2회의 화려한 덩크(심사위원 5인 합산 50.0 만점)로 챔피언을 가립니다.
                  </p>
                  {!canRunEvents && (
                    <button className="btn btn-sm btn-sky" onClick={simToAllStarBreak}>
                      올스타 브레이크로 이동해 개막하기
                    </button>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {activeAllStar.dunkContest.contestants.map((c, idx) => (
                    <div key={c.playerId} className={`as-contest-card ${c.isChampion ? 'is-champ' : ''}`}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span className="font-mono" style={{ width: 22, fontSize: 12, fontWeight: 800, color: c.isChampion ? '#fdb927' : 'var(--text-muted)' }}>
                            #{idx + 1}
                          </span>
                          <span className="team-monogram" style={{ width: 24, height: 22, fontSize: 9.5, background: c.teamColor }}>
                            {c.teamId}
                          </span>
                          <div>
                            <button className="player-link" style={{ fontWeight: 700, fontSize: 13.5 }} onClick={() => openPlayerProfile(c.playerId)}>
                              {c.name}
                            </button>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 6 }}>ATH {c.ath}</span>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          {c.finalTotal !== undefined ? (
                            <strong className="font-mono" style={{ fontSize: 14, color: c.isChampion ? '#fdb927' : '#38bdf8' }}>
                              결승 {c.finalTotal.toFixed(1)}점
                            </strong>
                          ) : (
                            <span className="font-mono" style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                              예선 {c.round1Total.toFixed(1)}점
                            </span>
                          )}
                          {c.isChampion && (
                            <span className="badge badge-amber" style={{ marginLeft: 6, fontSize: 9.5 }}>CHAMPION</span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                        {c.round1Dunks.map((d, dIdx) => (
                          <div key={`r1-${dIdx}`} style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)' }}>
                            <span>예선 {dIdx + 1}차 · {d.dunkName}</span>
                            <strong className="font-mono">{d.score.toFixed(1)}</strong>
                          </div>
                        ))}
                        {c.finalDunks?.map((d, dIdx) => (
                          <div key={`fn-${dIdx}`} style={{ display: 'flex', justifyContent: 'space-between', color: '#fde68a' }}>
                            <span>결승 {dIdx + 1}차 · {d.dunkName}</span>
                            <strong className="font-mono">{d.score.toFixed(1)}</strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: ALL-STAR GAME & MVP ================= */}
      {subTab === 'game' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {!activeAllStar.gameResult ? (
            <div className="panel" style={{ padding: '32px 20px', textAlign: 'center' }}>
              <Trophy size={36} color="#fdb927" style={{ marginBottom: 10 }} />
              <div className="font-display" style={{ fontSize: 22, fontWeight: 800, marginBottom: 6 }}>
                {activeAllStar.year} NBA 올스타전 — 동부 vs 서부
              </div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 16 }}>
                개최지: {activeAllStar.hostCity} · 평균 전력 동부 {eastAvgOvr} vs 서부 {westAvgOvr}
              </div>
              {canRunEvents ? (
                <button id="btn-run-asg" className="btn btn-primary" onClick={runAllStarGame}>
                  <Play size={15} />
                  올스타전 본경기 시뮬레이션 시작
                </button>
              ) : (
                <button className="btn btn-sky" onClick={simToAllStarBreak}>
                  <FastForward size={15} />
                  올스타 브레이크({activeAllStar.eventStartDate.slice(5)})로 이동하기
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Scoreboard + Kobe Bryant MVP Hero */}
              <div className="as-two-col">
                <div className="panel" style={{ borderColor: 'rgba(56, 189, 248, 0.4)' }}>
                  <div className="panel-header">
                    <h2 className="panel-title">
                      <Trophy size={16} color="#fdb927" />
                      {activeAllStar.year} 올스타전 최종 스코어보드
                    </h2>
                    <span className="badge badge-green">
                      {activeAllStar.gameResult.winner === 'East' ? '동부 올스타 승리' : '서부 올스타 승리'}
                    </span>
                  </div>
                  <div className="panel-body">
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr auto 1fr',
                        alignItems: 'center',
                        gap: 12,
                        padding: '14px 12px',
                        borderRadius: 10,
                        background: 'var(--bg-elevated)',
                        marginBottom: 12,
                      }}
                    >
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>EASTERN ALL-STARS</div>
                        <div className="font-mono" style={{ fontSize: 38, fontWeight: 800, color: activeAllStar.gameResult.winner === 'East' ? '#4ade80' : 'var(--text-primary)' }}>
                          {activeAllStar.gameResult.eastScore}
                        </div>
                      </div>
                      <div className="font-display" style={{ fontSize: 16, fontWeight: 800, color: 'var(--text-muted)' }}>FINAL</div>
                      <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#fb7185' }}>WESTERN ALL-STARS</div>
                        <div className="font-mono" style={{ fontSize: 38, fontWeight: 800, color: activeAllStar.gameResult.winner === 'West' ? '#4ade80' : 'var(--text-primary)' }}>
                          {activeAllStar.gameResult.westScore}
                        </div>
                      </div>
                    </div>

                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>팀</th>
                          <th style={{ textAlign: 'right' }}>1Q</th>
                          <th style={{ textAlign: 'right' }}>2Q</th>
                          <th style={{ textAlign: 'right' }}>3Q</th>
                          <th style={{ textAlign: 'right' }}>4Q</th>
                          <th style={{ textAlign: 'right' }}>합계</th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td style={{ fontWeight: 700, color: '#38bdf8' }}>동부 올스타</td>
                          {activeAllStar.gameResult.eastQuarters.map((q, i) => (
                            <td key={i} className="font-mono" style={{ textAlign: 'right' }}>{q}</td>
                          ))}
                          <td className="font-mono" style={{ textAlign: 'right', fontWeight: 800 }}>{activeAllStar.gameResult.eastScore}</td>
                        </tr>
                        <tr>
                          <td style={{ fontWeight: 700, color: '#fb7185' }}>서부 올스타</td>
                          {activeAllStar.gameResult.westQuarters.map((q, i) => (
                            <td key={i} className="font-mono" style={{ textAlign: 'right' }}>{q}</td>
                          ))}
                          <td className="font-mono" style={{ textAlign: 'right', fontWeight: 800 }}>{activeAllStar.gameResult.westScore}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Kobe Bryant MVP + Highlights */}
                <div className="panel" style={{ borderColor: 'rgba(253, 185, 39, 0.55)', background: 'linear-gradient(155deg, rgba(253, 185, 39, 0.08), var(--bg-surface))' }}>
                  <div className="panel-header">
                    <h2 className="panel-title" style={{ color: '#fdb927' }}>
                      <Award size={16} color="#fdb927" />
                      코비 브라이언트 올스타 MVP & 하이라이트
                    </h2>
                    <span className="badge badge-amber">{activeAllStar.gameResult.mvp.conference === 'East' ? '동부' : '서부'}</span>
                  </div>
                  <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background: 'rgba(253, 185, 39, 0.12)',
                        border: '1px solid rgba(253, 185, 39, 0.38)',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 11, color: '#fde68a', fontWeight: 700 }}>🏆 KOBE BRYANT ALL-STAR GAME MVP</div>
                        <button
                          id="btn-asg-mvp-profile"
                          className="player-link font-display"
                          style={{ fontSize: 22, fontWeight: 800, color: '#fff' }}
                          onClick={() => openPlayerProfile(activeAllStar.gameResult!.mvp.playerId)}
                        >
                          {activeAllStar.gameResult.mvp.name}
                        </button>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                          소속팀 {activeAllStar.gameResult.mvp.teamId} · 프로필 클릭 시 커리어 트로피 즉시 확인
                        </div>
                      </div>
                      <div className="font-mono" style={{ textAlign: 'right' }}>
                        <div style={{ fontSize: 22, fontWeight: 800, color: '#fdb927' }}>
                          {activeAllStar.gameResult.mvp.pts} PTS
                        </div>
                        <div style={{ fontSize: 12, color: '#e2e8f0' }}>
                          {activeAllStar.gameResult.mvp.reb} REB · {activeAllStar.gameResult.mvp.ast} AST · 3PM {activeAllStar.gameResult.mvp.tpm}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {activeAllStar.gameResult.highlights.map((hl, idx) => (
                        <div
                          key={idx}
                          style={{
                            padding: '7px 10px',
                            borderRadius: 6,
                            background: 'var(--bg-elevated)',
                            borderLeft: `3px solid ${idx === activeAllStar.gameResult!.highlights.length - 1 ? '#fdb927' : '#38bdf8'}`,
                            fontSize: 12,
                            lineHeight: 1.45,
                          }}
                        >
                          {hl}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Full East & West 12-man Box Scores */}
              <div className="as-two-col">
                {renderBoxTable('동부 올스타 박스스코어', '#38bdf8', activeAllStar.gameResult.eastBox, activeAllStar.gameResult.mvp.playerId)}
                {renderBoxTable('서부 올스타 박스스코어', '#e8174b', activeAllStar.gameResult.westBox, activeAllStar.gameResult.mvp.playerId)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
