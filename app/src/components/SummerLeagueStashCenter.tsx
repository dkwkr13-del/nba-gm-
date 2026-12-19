import { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  DollarSign,
  Flame,
  Globe,
  PlaneLanding,
  PlaneTakeoff,
  Play,
  Sparkles,
  Sun,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  buildPendingRookieScaleOffer,
  computeRookieScaleTerms,
  isInternationalProspect,
} from '../engine/summerLeagueAndStashEngine';
import { useGameStore } from '../store/gameStore';
import { formatMillions, formatMoney, getOvrTier } from '../utils/format';

export function SummerLeagueStashCenter() {
  const {
    teams,
    userTeamId,
    cba,
    offseason,
    seasonStartYear,
    leagueSettings,
    runLasVegasSummerLeague,
    signRookieScaleDeal,
    openNegotiationDialogue,
    stashUserDraftedRookie,
    callUpStashedPlayer,
    openPlayerProfile,
  } = useGameStore();

  const [selectedDealPlayerId, setSelectedDealPlayerId] = useState<string | null>(null);
  const [scalePctByPlayer, setScalePctByPlayer] = useState<Record<string, number>>({});
  const [slViewTab, setSlViewTab] = useState<'leaders' | 'standings'>('leaders');

  const userTeam = useMemo(
    () => teams.find((t) => t.id === userTeamId) ?? null,
    [teams, userTeamId]
  );

  const draftYear = offseason?.draftYear ?? seasonStartYear + 1;
  const growthMult = cba.salaryCap / 164_961_000;

  // Combine tracked pendingRookieScaleDeals with any user-drafted 1R rookies still on roster
  const rookieScaleDeals = useMemo(() => {
    if (!userTeam || !offseason) return [];
    const tracked = offseason.pendingRookieScaleDeals ?? [];
    const seen = new Set(tracked.map((d) => d.playerId));
    const extras = userTeam.players
      .filter(
        (p) =>
          !seen.has(p.id) &&
          p.rookieMeta?.draftYear === offseason.draftYear &&
          p.rookieMeta.draftPick >= 1 &&
          p.rookieMeta.draftPick <= 30
      )
      .map((p) =>
        buildPendingRookieScaleOffer({
          player: p,
          pickNumber: p.rookieMeta!.draftPick,
          draftYear: offseason.draftYear,
          capGrowthMult: growthMult,
        })
      );
    return [...tracked, ...extras];
  }, [userTeam, offseason, growthMult]);

  const activeDeal = useMemo(() => {
    if (rookieScaleDeals.length === 0) return null;
    return (
      rookieScaleDeals.find((d) => d.playerId === selectedDealPlayerId) ??
      rookieScaleDeals.find((d) => d.status === 'pending') ??
      rookieScaleDeals[0]
    );
  }, [rookieScaleDeals, selectedDealPlayerId]);

  const activeScalePct = activeDeal
    ? (scalePctByPlayer[activeDeal.playerId] ?? activeDeal.scalePct ?? 120)
    : 120;

  const activeTerms = useMemo(() => {
    if (!activeDeal) return null;
    return computeRookieScaleTerms(activeDeal.pickNumber, activeScalePct, activeDeal.draftYear, growthMult);
  }, [activeDeal, activeScalePct, growthMult]);

  // Eligible newly drafted rookies on userTeam that can be moved to Draft-and-Stash
  const stashableUserRookies = useMemo(() => {
    if (!userTeam || !offseason) return [];
    const selByName = new Map(
      offseason.selections
        .filter((s) => s.teamId === userTeam.id)
        .map((s) => [s.prospect.name, s])
    );
    return userTeam.players
      .filter((p) => p.rookieMeta?.draftYear === offseason.draftYear || selByName.has(p.name))
      .map((p) => {
        const sel = selByName.get(p.name);
        const isIntl = sel ? isInternationalProspect(sel.prospect) : false;
        return {
          player: p,
          pickNumber: sel?.pickNumber ?? p.rookieMeta?.draftPick ?? 35,
          origin: sel?.prospect.origin ?? 'Overseas / Prospect',
          isIntl,
        };
      })
      .sort((a, b) => Number(b.isIntl) - Number(a.isIntl) || b.pickNumber - a.pickNumber);
  }, [userTeam, offseason]);

  const stashedRights = userTeam?.stashedRights ?? [];
  const summerLeague = offseason?.summerLeague ?? null;
  const canRunSummerLeague = Boolean(offseason && (offseason.selections.length >= 30 || offseason.stage !== 'lottery'));

  if (!userTeam) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Top Hero Banner */}
      <div
        className="panel"
        style={{
          borderTop: '3px solid #fdb927',
          background: 'linear-gradient(155deg, rgba(253, 185, 39, 0.08), rgba(15, 23, 42, 0.94))',
        }}
      >
        <div className="panel-header" style={{ flexWrap: 'wrap', gap: 10 }}>
          <div>
            <h2 className="panel-title">
              <Sun size={18} color="#fdb927" />
              {draftYear} 라스베이거스 서머리그 · 1R 루키 스케일(80~120%) &amp; 해외 스태시 센터
            </h2>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
              드래프트 신인의 실전 스카우팅 검증(서머리그 5G), 1R 2+2 팀 옵션 스케일 협상, 해외 드래프트-앤-스태시(캡 $0) 권리 관리
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="badge badge-sky font-mono">
              1R 루키 계약 {rookieScaleDeals.length}건
            </span>
            <span className="badge badge-green font-mono">
              해외 스태시 권리 {stashedRights.length}명
            </span>
            <button
              id="btn-run-summer-league"
              type="button"
              className="btn btn-primary btn-sm"
              disabled={!canRunSummerLeague}
              onClick={() => void runLasVegasSummerLeague()}
            >
              <Play size={13} />
              {summerLeague?.completed ? '서머리그 재시뮬레이션' : '라스베이거스 서머리그 시뮬레이션 실행'}
            </button>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(440px, 1.32fr) minmax(360px, 1fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* LEFT COLUMN: Las Vegas Summer League Tournament Center */}
        <div id="summer-league-panel" className="panel">
          <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
            <h3 className="panel-title" style={{ fontSize: 14.5 }}>
              <Flame size={15} color="#fb923c" />
              라스베이거스 서머리그 토너먼트 (30구단 · 5경기)
            </h3>
            {summerLeague?.completed && (
              <div className="filter-group">
                <button
                  id="btn-sl-view-leaders"
                  type="button"
                  className={`filter-btn ${slViewTab === 'leaders' ? 'active' : ''}`}
                  style={{ height: 25, padding: '0 9px', fontSize: 11 }}
                  onClick={() => setSlViewTab('leaders')}
                >
                  신인 스탯 리더보드
                </button>
                <button
                  id="btn-sl-view-standings"
                  type="button"
                  className={`filter-btn ${slViewTab === 'standings' ? 'active' : ''}`}
                  style={{ height: 25, padding: '0 9px', fontSize: 11 }}
                  onClick={() => setSlViewTab('standings')}
                >
                  서머리그 팀 순위
                </button>
              </div>
            )}
          </div>

          <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {!summerLeague?.completed ? (
              <div
                style={{
                  padding: '28px 18px',
                  textAlign: 'center',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(15, 23, 42, 0.72)',
                  border: '1px dashed rgba(253, 185, 39, 0.35)',
                }}
              >
                <Sun size={30} color="#fdb927" style={{ marginBottom: 8 }} />
                <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text-primary)', marginBottom: 6 }}>
                  {canRunSummerLeague
                    ? `${draftYear} 라스베이거스 서머리그 개막 준비 완료`
                    : '드래프트 진행 후 서머리그가 개막합니다'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, marginBottom: 14 }}>
                  30개 구단의 신인·투웨이·영건 코어가 5경기 미니 토너먼트를 치릅니다.
                  <br />
                  실전 스탯(PPG/REB/AST/FG%)과 Stock Riser/Faller 검증 리포트를 통해 지명 신인의 NBA 적응력을 확인하세요.
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!canRunSummerLeague}
                  onClick={() => void runLasVegasSummerLeague()}
                >
                  <Play size={13} />
                  서머리그 5경기 토너먼트 시작
                </button>
              </div>
            ) : (
              <>
                {/* Champion & MVP Hero Strip */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1.35fr',
                    gap: 10,
                  }}
                >
                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(253, 185, 39, 0.1)',
                      border: '1px solid rgba(253, 185, 39, 0.38)',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#fde68a' }}>
                      🏆 서머리그 챔피언
                    </div>
                    <div className="font-display" style={{ fontSize: 22, fontWeight: 800, color: '#fdb927', marginTop: 2 }}>
                      {summerLeague.championTeamAbbr}
                    </div>
                    <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                      {summerLeague.standings[0]?.wins ?? 5}승 {summerLeague.standings[0]?.losses ?? 0}패 · 득실{' '}
                      {(summerLeague.standings[0]?.pointDiff ?? 0) >= 0
                        ? `+${summerLeague.standings[0]?.pointDiff ?? 0}`
                        : summerLeague.standings[0]?.pointDiff}
                    </div>
                  </div>

                  <div
                    style={{
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(56, 189, 248, 0.1)',
                      border: '1px solid rgba(56, 189, 248, 0.38)',
                    }}
                  >
                    <div style={{ fontSize: 10.5, fontWeight: 700, color: '#7dd3fc' }}>
                      <Award size={12} style={{ verticalAlign: 'middle', marginRight: 4 }} />
                      라스베이거스 서머리그 MVP
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                      <button
                        type="button"
                        className="player-link"
                        style={{ fontSize: 15, fontWeight: 800 }}
                        onClick={() => openPlayerProfile(summerLeague.mvpPlayerId)}
                      >
                        {summerLeague.mvpName}
                      </button>
                      <span className="badge badge-sky">{summerLeague.mvpTeamId}</span>
                    </div>
                    <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {summerLeague.mvpStatLine}
                    </div>
                  </div>
                </div>

                {/* User Rookie Scouting Verification Cards */}
                {summerLeague.userRookieReports.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#fde68a', display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Sparkles size={13} color="#fdb927" />
                      {userTeam.abbr} 지명 신인 서머리그 스카우팅 검증 ({summerLeague.userRookieReports.length}명)
                    </div>
                    {summerLeague.userRookieReports.map((rep) => (
                      <div
                        key={rep.playerId}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(15, 23, 42, 0.82)',
                          border:
                            rep.stockTag === 'riser'
                              ? '1px solid rgba(74, 222, 128, 0.4)'
                              : rep.stockTag === 'faller'
                                ? '1px solid rgba(251, 113, 133, 0.4)'
                                : '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="badge badge-amber font-mono" style={{ fontSize: 10 }}>
                              #{rep.pickNumber}
                            </span>
                            <button
                              type="button"
                              className="player-link"
                              style={{ fontWeight: 700, fontSize: 13 }}
                              onClick={() => openPlayerProfile(rep.playerId)}
                            >
                              {rep.name}
                            </button>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{rep.pos}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span className="font-mono" style={{ fontSize: 11.5, color: '#38bdf8', fontWeight: 700 }}>
                              {rep.ppg}P / {rep.rpg}R / {rep.apg}A · FG {rep.fgPct}%
                            </span>
                            {rep.stockTag === 'riser' ? (
                              <span className="badge badge-green" style={{ fontSize: 10 }}>
                                <TrendingUp size={10} /> RISER
                              </span>
                            ) : rep.stockTag === 'faller' ? (
                              <span className="badge badge-red" style={{ fontSize: 10 }}>
                                <TrendingDown size={10} /> FALLER
                              </span>
                            ) : (
                              <span className="badge badge-muted" style={{ fontSize: 10 }}>
                                STEADY
                              </span>
                            )}
                          </div>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 5, lineHeight: 1.45 }}>
                          {rep.scoutingVerdict}
                        </div>
                        <div style={{ fontSize: 11, color: '#fdb927', marginTop: 3 }}>
                          실링 윤곽 갱신: <strong>{rep.ceilingRefinement}</strong>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Leaders or Standings Table */}
                {slViewTab === 'leaders' ? (
                  <div className="table-wrap" style={{ margin: 0 }}>
                    <table id="summer-league-leaders-table" className="data-table">
                      <thead>
                        <tr>
                          <th>#</th>
                          <th>선수</th>
                          <th>팀</th>
                          <th>픽</th>
                          <th>PPG</th>
                          <th>RPG</th>
                          <th>APG</th>
                          <th>FG%</th>
                          <th>주가</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summerLeague.playerLeaders.slice(0, 12).map((p, idx) => (
                          <tr key={p.playerId} className={p.teamId === userTeamId ? 'row-selected' : ''}>
                            <td className="font-mono" style={{ color: 'var(--text-muted)' }}>
                              {idx + 1}
                            </td>
                            <td>
                              <button
                                type="button"
                                className="player-link"
                                style={{ fontWeight: 700 }}
                                onClick={() => openPlayerProfile(p.playerId)}
                              >
                                {p.name}
                              </button>
                              <span style={{ fontSize: 10.5, color: 'var(--text-muted)', marginLeft: 4 }}>{p.pos}</span>
                            </td>
                            <td>
                              <span className={`badge ${p.teamId === userTeamId ? 'badge-sky' : 'badge-muted'}`}>
                                {p.teamAbbr}
                              </span>
                            </td>
                            <td className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {p.pickNumber ? `#${p.pickNumber}` : '2년차'}
                            </td>
                            <td className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                              {p.ppg.toFixed(1)}
                            </td>
                            <td className="font-mono">{p.rpg.toFixed(1)}</td>
                            <td className="font-mono">{p.apg.toFixed(1)}</td>
                            <td className="font-mono">{p.fgPct.toFixed(1)}%</td>
                            <td>
                              <span
                                className={`badge ${
                                  p.stockTag === 'riser'
                                    ? 'badge-green'
                                    : p.stockTag === 'faller'
                                      ? 'badge-red'
                                      : 'badge-muted'
                                }`}
                                style={{ fontSize: 9.5 }}
                              >
                                {p.stockTag === 'riser' ? '▲ 급등' : p.stockTag === 'faller' ? '▼ 우려' : '유지'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="table-wrap" style={{ margin: 0 }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>순위</th>
                          <th>구단</th>
                          <th>승</th>
                          <th>패</th>
                          <th>득실차</th>
                          <th>비고</th>
                        </tr>
                      </thead>
                      <tbody>
                        {summerLeague.standings.slice(0, 12).map((s, idx) => (
                          <tr key={s.teamId} className={s.teamId === userTeamId ? 'row-selected' : ''}>
                            <td className="font-mono" style={{ fontWeight: 700 }}>
                              #{idx + 1}
                            </td>
                            <td>
                              <strong>{s.teamName}</strong>{' '}
                              <span className="badge badge-muted" style={{ fontSize: 10 }}>
                                {s.teamAbbr}
                              </span>
                            </td>
                            <td className="font-mono" style={{ color: '#4ade80', fontWeight: 700 }}>
                              {s.wins}
                            </td>
                            <td className="font-mono">{s.losses}</td>
                            <td
                              className="font-mono"
                              style={{ color: s.pointDiff > 0 ? '#4ade80' : s.pointDiff < 0 ? '#fb7185' : undefined }}
                            >
                              {s.pointDiff > 0 ? `+${s.pointDiff}` : s.pointDiff}
                            </td>
                            <td>
                              {s.isChampion && <span className="badge badge-amber">🏆 우승</span>}
                              {s.teamId === userTeamId && !s.isChampion && (
                                <span className="badge badge-sky">MY TEAM</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: 1R Rookie Scale (80-120% 2+2 TO) + Draft-and-Stash Rights Vault */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 1R Rookie Scale Contract Negotiation Panel */}
          <div id="rookie-scale-panel" className="panel" style={{ borderTop: '3px solid #38bdf8' }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title" style={{ fontSize: 14.5 }}>
                <DollarSign size={15} color="#38bdf8" />
                1R 루키 스케일 계약 협상 (80~120% · 2+2 TO)
              </h3>
              <span className="badge badge-sky font-mono">CBA 제8조</span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {rookieScaleDeals.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.55, padding: '8px 4px' }}>
                  현재 협상 대기 중인 1라운드 지명 신인이 없습니다.
                  <br />
                  드래프트 1라운드(#1~#30) 지명 완료 시 이곳에서 80%~120% 스케일 슬라이더로 4년(2년 보장 + 2년 팀 옵션) 계약을 체결하고 캡 홀드 차액을 절감할 수 있습니다.
                </div>
              ) : (
                <>
                  {/* Selectable 1R Rookie Chips */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {rookieScaleDeals.map((d) => {
                      const isSel = activeDeal?.playerId === d.playerId;
                      return (
                        <button
                          key={d.playerId}
                          type="button"
                          className={`btn btn-sm ${isSel ? 'btn-primary' : ''}`}
                          style={{ height: 28, fontSize: 11.5 }}
                          onClick={() => setSelectedDealPlayerId(d.playerId)}
                        >
                          #{d.pickNumber} {d.playerName}
                          {d.status === 'signed' && (
                            <CheckCircle2 size={11} color="#4ade80" style={{ marginLeft: 4 }} />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {activeDeal && activeTerms && (
                    <div
                      style={{
                        padding: 12,
                        borderRadius: 'var(--radius-sm)',
                        background: 'rgba(15, 23, 42, 0.85)',
                        border: '1px solid var(--border-subtle)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 10,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                        <div>
                          <div style={{ fontSize: 14, fontWeight: 800 }}>
                            #{activeDeal.pickNumber} {activeDeal.playerName}{' '}
                            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', fontWeight: 500 }}>
                              {activeDeal.pos}
                            </span>
                          </div>
                          <div className="font-mono" style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                            100% 기준액 {formatMoney(activeTerms.scale100Salary)} · 120% 캡홀드 {formatMoney(activeTerms.capHold120)}
                          </div>
                        </div>
                        <span className={`badge ${activeDeal.status === 'signed' ? 'badge-green' : 'badge-amber'}`}>
                          {activeDeal.status === 'signed' ? `확정 (${activeDeal.scalePct}%)` : '협상 대기'}
                        </span>
                      </div>

                      {/* 80% ~ 120% Interactive Slider */}
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                          <span style={{ fontSize: 12, fontWeight: 700, color: '#38bdf8' }}>
                            루키 스케일 비율: <strong className="font-mono" style={{ fontSize: 14, color: '#fdb927' }}>{activeScalePct}%</strong>
                          </span>
                          <div style={{ display: 'flex', gap: 4 }}>
                            {[80, 100, 110, 120].map((pct) => (
                              <button
                                key={pct}
                                id={`btn-rookie-scale-${pct}`}
                                type="button"
                                className={`btn btn-sm ${activeScalePct === pct ? 'btn-primary' : ''}`}
                                style={{ height: 22, padding: '0 7px', fontSize: 10.5 }}
                                onClick={() =>
                                  setScalePctByPlayer((prev) => ({ ...prev, [activeDeal.playerId]: pct }))
                                }
                              >
                                {pct}%
                              </button>
                            ))}
                          </div>
                        </div>
                        <input
                          id="slider-rookie-scale-pct"
                          type="range"
                          min={80}
                          max={120}
                          step={1}
                          value={activeScalePct}
                          onChange={(e) =>
                            setScalePctByPlayer((prev) => ({
                              ...prev,
                              [activeDeal.playerId]: Number(e.target.value),
                            }))
                          }
                          style={{ width: '100%' }}
                        />
                      </div>

                      {/* 2+2 Team Option 4-Year Breakdown */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                        {[
                          { lbl: 'Yr1 (보장)', val: activeTerms.year1Salary, tone: '#38bdf8' },
                          { lbl: 'Yr2 (보장)', val: activeTerms.year2Salary, tone: '#38bdf8' },
                          { lbl: 'Yr3 (TO)', val: activeTerms.year3ToSalary, tone: '#fdb927' },
                          { lbl: 'Yr4 (TO)', val: activeTerms.year4ToSalary, tone: '#fdb927' },
                        ].map((yr) => (
                          <div
                            key={yr.lbl}
                            style={{
                              padding: '6px 7px',
                              borderRadius: 6,
                              background: 'rgba(30, 41, 59, 0.72)',
                              textAlign: 'center',
                            }}
                          >
                            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{yr.lbl}</div>
                            <div className="font-mono" style={{ fontSize: 12, fontWeight: 700, color: yr.tone, marginTop: 2 }}>
                              {formatMillions(yr.val)}
                            </div>
                          </div>
                        ))}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        <span>
                          4년 총액 <strong className="font-mono" style={{ color: '#f8fafc' }}>{formatMillions(activeTerms.totalFourYearValue)}</strong>
                        </span>
                        <span>
                          120% 대비 1년차 절감{' '}
                          <strong className="font-mono" style={{ color: activeTerms.capSavingsVs120 > 0 ? '#4ade80' : 'var(--text-muted)' }}>
                            {formatMoney(activeTerms.capSavingsVs120)}
                          </strong>
                        </span>
                      </div>

                      {/* Agent Mood Response */}
                      <div
                        style={{
                          padding: '7px 9px',
                          borderRadius: 6,
                          fontSize: 11.5,
                          lineHeight: 1.45,
                          background:
                            activeTerms.agentTone === 'delighted'
                              ? 'rgba(74, 222, 128, 0.12)'
                              : activeTerms.agentTone === 'accepted'
                                ? 'rgba(56, 189, 248, 0.12)'
                                : activeTerms.agentTone === 'reluctant'
                                  ? 'rgba(253, 185, 39, 0.12)'
                                  : 'rgba(232, 23, 75, 0.14)',
                          border:
                            activeTerms.agentTone === 'hostile'
                              ? '1px solid rgba(232, 23, 75, 0.45)'
                              : '1px solid var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {activeTerms.agentComment}
                        <div className="font-mono" style={{ fontSize: 10.5, marginTop: 3, color: activeTerms.moraleDelta >= 0 ? '#4ade80' : '#fb7185' }}>
                          예상 선수 사기 {activeTerms.moraleDelta >= 0 ? `+${activeTerms.moraleDelta}` : activeTerms.moraleDelta}
                        </div>
                      </div>

                      <button
                        id="btn-confirm-rookie-scale"
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => {
                          if (leagueSettings.quickAutoNegotiation) {
                            void signRookieScaleDeal(activeDeal.playerId, activeScalePct);
                          } else {
                            openNegotiationDialogue({
                              domain: 'rookie_scale',
                              playerId: activeDeal.playerId,
                              scalePct: activeScalePct,
                            });
                          }
                        }}
                      >
                        <CheckCircle2 size={13} />
                        {leagueSettings.quickAutoNegotiation
                          ? `${activeScalePct}% 루키 스케일 계약 확정 (${formatMillions(activeTerms.year1Salary)})`
                          : `💬 ${activeScalePct}% 루키 스케일 협상실 입장 (${formatMillions(activeTerms.year1Salary)})`}
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>

          {/* International Draft-and-Stash Rights Vault */}
          <div id="euro-stash-panel" className="panel" style={{ borderTop: '3px solid #4ade80' }}>
            <div className="panel-header" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h3 className="panel-title" style={{ fontSize: 14.5 }}>
                <Globe size={15} color="#4ade80" />
                해외 드래프트-앤-스태시 권리 보관함 (캡 $0)
              </h3>
              <span className="badge badge-green font-mono">{stashedRights.length}명 보유</span>
            </div>

            <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {stashedRights.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  현재 해외 구단에 스태시(Draft-and-Stash) 보관 중인 유망주 권리가 없습니다.
                  <br />
                  해외 유망주를 스태시하면 <strong>NBA 로스터 슬롯과 샐러리캡을 차지하지 않고</strong> 해외 프로리그에서 성장시킨 뒤 원하는 시즌에 콜업할 수 있습니다.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {stashedRights.map((right) => {
                    const growth = right.player.ovr - right.initialOvr;
                    return (
                      <div
                        key={right.id}
                        style={{
                          padding: '9px 11px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'rgba(15, 23, 42, 0.85)',
                          border: '1px solid rgba(74, 222, 128, 0.32)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                            <span className={`ovr-pill ovr-${getOvrTier(right.player.ovr)}`}>
                              {right.player.ovr}
                            </span>
                            <strong style={{ fontSize: 13 }}>{right.player.name}</strong>
                            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                              {right.player.pos} · {right.player.age}세
                            </span>
                            <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                              {right.draftYear} #{right.pickNumber}
                            </span>
                            {growth > 0 && (
                              <span className="badge badge-green font-mono" style={{ fontSize: 10 }}>
                                OVR +{growth}
                              </span>
                            )}
                          </div>
                          <button
                            id={`btn-callup-stash-${right.id}`}
                            type="button"
                            className="btn btn-sm btn-primary"
                            style={{ height: 26, fontSize: 11 }}
                            onClick={() => void callUpStashedPlayer(right.id)}
                          >
                            <PlaneLanding size={12} />
                            NBA 콜업
                          </button>
                        </div>
                        <div style={{ fontSize: 11, color: '#86efac' }}>
                          {right.overseasLeague} · 바이아웃 ${(right.buyoutCost / 1000).toFixed(0)}K · 보관 {right.seasonsStashed}시즌차 · 캡 히트 $0
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Stash Action for Newly Drafted User Rookies */}
              {stashableUserRookies.length > 0 && (
                <div
                  style={{
                    marginTop: 4,
                    paddingTop: 10,
                    borderTop: '1px solid var(--border-subtle)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                    당해 지명 신인 해외 스태시 파견 전환 ({stashableUserRookies.length}명)
                  </div>
                  {stashableUserRookies.slice(0, 4).map(({ player, pickNumber, origin, isIntl }) => (
                    <div
                      key={player.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 8,
                        padding: '6px 9px',
                        borderRadius: 6,
                        background: 'rgba(30, 41, 59, 0.65)',
                        fontSize: 11.5,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span className="badge badge-muted font-mono" style={{ fontSize: 10 }}>
                          #{pickNumber}
                        </span>
                        <strong>{player.name}</strong>
                        <span style={{ color: 'var(--text-muted)' }}>{player.pos}</span>
                        {isIntl && (
                          <span className="badge badge-green" style={{ fontSize: 9.5 }}>
                            해외 출신
                          </span>
                        )}
                        <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>({origin})</span>
                      </div>
                      <button
                        id={`btn-stash-rookie-${player.id}`}
                        type="button"
                        className="btn btn-sm"
                        style={{ height: 25, fontSize: 10.5, borderColor: 'rgba(74, 222, 128, 0.45)', color: '#86efac' }}
                        onClick={() => void stashUserDraftedRookie(player.id)}
                      >
                        <PlaneTakeoff size={11} />
                        해외 스태시
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
