import { MedicalWatch } from './MedicalWatch';
import { PlayerDevelopment } from './PlayerDevelopment';
import { profileFor } from '../engine/scoutingProfiles';
import { useEffect } from 'react';
import { Activity, Award, Calendar, Crown, DollarSign, HeartPulse, History, Shield, TrendingUp, Trophy, X } from 'lucide-react';
import { computeSinglePlayerAdvancedStats } from '../engine/analyticsDevEngine';
import { computeHofScore } from '../engine/awardsEngine';
import {
  buildPlayerContractHistory,
  computeInjuryRiskProfile,
  getLoadManagementLabel,
  getRehabProtocolLabel,
} from '../engine/medicalEngine';
import { getYoungPlayerCeilingView } from '../engine/scoutingEngine';
import { useGameStore } from '../store/gameStore';
import type { Player, PlayerCareerStats, PlayerRatings, Team } from '../types/game';
import { formatMillions, formatMoney, getOvrTier } from '../utils/format';

interface PlayerProfileModalProps {
  playerId: string;
  onClose: () => void;
}

const AXES: { key: keyof PlayerRatings; label: string; color: string }[] = [
  { key: 'off', label: 'OFF', color: '#38bdf8' },
  { key: 'sht', label: 'SHT', color: '#fdb927' },
  { key: 'ply', label: 'PLY', color: '#60a5fa' },
  { key: 'iq', label: 'IQ', color: '#cbd5e1' },
  { key: 'def', label: 'DEF', color: '#4ade80' },
  { key: 'ath', label: 'ATH', color: '#fb923c' },
];

function RatingRadarSvg({ ratings, accentColor }: { ratings: PlayerRatings; accentColor: string }) {
  const cx = 110;
  const cy = 105;
  const maxR = 76;

  const pointAt = (axisIdx: number, ratio: number) => {
    const angle = (-90 + axisIdx * 60) * (Math.PI / 180);
    return {
      x: cx + Math.cos(angle) * maxR * ratio,
      y: cy + Math.sin(angle) * maxR * ratio,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1.0];
  const polyPoints = AXES.map((a, idx) => {
    const val = Math.max(40, Math.min(99, ratings[a.key]));
    const ratio = (val - 35) / 64;
    const pt = pointAt(idx, Math.max(0.12, Math.min(1, ratio)));
    return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
  }).join(' ');

  return (
    <svg viewBox="0 0 220 210" width="210" height="200" aria-label="능력치 6각형 레이더">
      {/* Concentric Hexagons */}
      {rings.map((r) => {
        const pts = AXES.map((_, idx) => {
          const p = pointAt(idx, r);
          return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
        }).join(' ');
        return (
          <polygon
            key={r}
            points={pts}
            fill="none"
            stroke="rgba(148, 163, 184, 0.22)"
            strokeWidth={r === 1 ? 1.2 : 0.8}
          />
        );
      })}

      {/* Spokes */}
      {AXES.map((a, idx) => {
        const outer = pointAt(idx, 1);
        const lbl = pointAt(idx, 1.22);
        return (
          <g key={a.key}>
            <line
              x1={cx}
              y1={cy}
              x2={outer.x}
              y2={outer.y}
              stroke="rgba(148, 163, 184, 0.2)"
              strokeWidth={0.9}
            />
            <text
              x={lbl.x}
              y={lbl.y + 3}
              textAnchor="middle"
              fontSize="10.5"
              fontWeight="700"
              fill={a.color}
            >
              {a.label}
            </text>
          </g>
        );
      })}

      {/* Player Polygon */}
      <polygon
        points={polyPoints}
        fill={`${accentColor}38`}
        stroke={accentColor}
        strokeWidth={2}
      />

      {/* Vertex Dots */}
      {AXES.map((a, idx) => {
        const val = Math.max(40, Math.min(99, ratings[a.key]));
        const ratio = Math.max(0.12, Math.min(1, (val - 35) / 64));
        const pt = pointAt(idx, ratio);
        return <circle key={a.key} cx={pt.x} cy={pt.y} r={3.2} fill={a.color} />;
      })}
    </svg>
  );
}

interface ContractYearRow {
  seasonLabel: string;
  salary: number;
  tag: string | null;
}

function buildContractTimeline(player: Player, seasonStartYear: number): ContractYearRow[] {
  if (player.isTwoWay) {
    return [
      {
        seasonLabel: `${seasonStartYear}-${String(seasonStartYear + 1).slice(2)}`,
        salary: player.salary,
        tag: 'TW',
      },
    ];
  }

  const cStr = player.contract ?? '';
  const upper = cStr.toUpperCase();
  const rangeMatch = cStr.match(/(20\d{2})\s*[-–]\s*(\d{2,4})/);
  const yrMatch = cStr.match(/(\d+)\s*yr/i);

  let years = player.isExpiring ? 1 : 2;
  if (player.isExpiring) {
    years = 1;
  } else if (rangeMatch) {
    const startYr = Number(rangeMatch[1]);
    const endRaw = rangeMatch[2];
    const endYr = endRaw.length === 2 ? Math.floor(startYr / 100) * 100 + Number(endRaw) : Number(endRaw);
    const remaining = endYr - seasonStartYear;
    if (remaining >= 1) {
      years = Math.min(6, remaining);
    }
  } else if (yrMatch) {
    years = Math.max(1, Math.min(6, Number(yrMatch[1])));
  }

  const poYearMatch = upper.match(/\bPO\s+(\d{2})-(\d{2})\b/);
  const toYearMatch = upper.match(/\bTO\s+(\d{2})-(\d{2})\b/);
  const hasPO = /\bPO\b/.test(upper);
  const hasTO = /\bTO\b/.test(upper);
  const hasNTC = upper.includes('NTC');

  const poStartYear = poYearMatch ? 2000 + Number(poYearMatch[1]) : null;
  const toStartYear = toYearMatch ? 2000 + Number(toYearMatch[1]) : null;

  const rows: ContractYearRow[] = [];
  for (let i = 0; i < years; i++) {
    const sy = seasonStartYear + i;
    const label = `${sy}-${String(sy + 1).slice(2)}`;
    const estSalary = Math.round(player.salary * Math.pow(1.05, i));
    let tag: string | null = null;
    if (i === 0 && hasNTC) tag = 'NTC';
    if (poStartYear !== null && sy === poStartYear) {
      tag = 'PO';
    } else if (toStartYear !== null && sy === toStartYear) {
      tag = 'TO';
    } else if (i === years - 1) {
      if (hasPO && poStartYear === null) tag = 'PO';
      else if (hasTO && toStartYear === null) tag = 'TO';
      else if (years === 1) tag = 'EXP';
    }
    rows.push({ seasonLabel: label, salary: estSalary, tag });
  }
  return rows;
}

export function PlayerProfileModal({ playerId, onClose }: PlayerProfileModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const {
    season,
    seasonStartYear,
    cba,
    teams,
    playerStats,
    userTeamId,
    seasonHistory,
    careerStats,
    hallOfFame,
    allStar,
  } = useGameStore();

  let activePlayer: Player | null = null;
  let activeTeam: Team | null = null;
  for (const t of teams) {
    const found = t.players.find((p) => p.id === playerId);
    if (found) {
      activePlayer = found;
      activeTeam = t;
      break;
    }
  }

  const archivedCareer = careerStats[playerId] ?? null;
  const hofRecord = hallOfFame.find((h) => h.playerId === playerId) ?? null;
  const liveStat = playerStats[playerId] ?? null;

  if (!activePlayer && !archivedCareer && !hofRecord && !liveStat) return null;

  const displayName = activePlayer?.name ?? archivedCareer?.name ?? hofRecord?.name ?? liveStat?.name ?? playerId;
  const displayPos = activePlayer?.pos ?? archivedCareer?.pos ?? hofRecord?.pos ?? liveStat?.pos ?? '-';
  const displayTeamId = activeTeam?.id ?? archivedCareer?.lastTeamId ?? hofRecord?.primaryTeamId ?? liveStat?.teamId ?? 'FA';
  const displayTeamObj = teams.find((t) => t.id === displayTeamId) ?? null;
  const primaryColor = displayTeamObj?.colors.primary ?? '#38bdf8';

  // Combine archived career with current live season if current season not yet archived
  const currentSeasonArchived = seasonHistory.some((h) => h.season === season);
  const combinedCareer: PlayerCareerStats | null = (() => {
    if (!archivedCareer && (!liveStat || liveStat.gp === 0)) return null;
    const base: PlayerCareerStats = archivedCareer
      ? structuredClone(archivedCareer)
      : {
          playerId,
          name: displayName,
          pos: displayPos,
          lastTeamId: displayTeamId,
          seasons: 0,
          gp: 0,
          pts: 0,
          reb: 0,
          ast: 0,
          stl: 0,
          blk: 0,
          fgm: 0,
          fga: 0,
          tpm: 0,
          tpa: 0,
          mvps: 0,
          finalsMvps: 0,
          dpoys: 0,
          roys: 0,
          sixthManAwards: 0,
          allNbaFirst: 0,
          allNbaSecond: 0,
          allNbaThird: 0,
          championships: 0,
          allStarSelections: 0,
          allStarMvps: 0,
          threePointTitles: 0,
          dunkTitles: 0,
          hofScore: 0,
        };
    if (!currentSeasonArchived && liveStat && liveStat.gp > 0) {
      base.seasons += 1;
      base.gp += liveStat.gp;
      base.pts += liveStat.pts;
      base.reb += liveStat.reb;
      base.ast += liveStat.ast;
      base.stl += liveStat.stl;
      base.blk += liveStat.blk;
      base.fgm += liveStat.fgm;
      base.fga += liveStat.fga;
      base.tpm += liveStat.tpm;
      base.tpa += liveStat.tpa;
    }
    base.hofScore = computeHofScore(base);
    return base;
  })();

  const contractRows = activePlayer ? buildContractTimeline(activePlayer, seasonStartYear) : [];
  const capPct = activePlayer && !activePlayer.isTwoWay ? (activePlayer.salary / cba.salaryCap) * 100 : 0;
  const ceilingView = activePlayer ? getYoungPlayerCeilingView(activePlayer, seasonStartYear) : null;
  const contractHistory = activePlayer ? buildPlayerContractHistory(activePlayer, displayTeamId, seasonStartYear) : [];
  const medicalRisk = activePlayer ? computeInjuryRiskProfile(activePlayer, false) : null;

  // Include live in-progress season All-Star honors before season archival
  const liveAllStarSelected =
    !currentSeasonArchived &&
    allStar &&
    allStar.stage !== 'preview' &&
    [...allStar.eastRoster, ...allStar.westRoster].some((e) => e.playerId === playerId)
      ? 1
      : 0;
  const liveAllStarMvp =
    !currentSeasonArchived && allStar?.gameResult?.mvp.playerId === playerId ? 1 : 0;
  const liveThreePt =
    !currentSeasonArchived && allStar?.threePointContest?.championId === playerId ? 1 : 0;
  const liveDunk =
    !currentSeasonArchived && allStar?.dunkContest?.championId === playerId ? 1 : 0;

  const totalAllStar = (combinedCareer?.allStarSelections ?? 0) + liveAllStarSelected;
  const totalAllStarMvp = (combinedCareer?.allStarMvps ?? 0) + liveAllStarMvp;
  const totalThreePt = (combinedCareer?.threePointTitles ?? 0) + liveThreePt;
  const totalDunk = (combinedCareer?.dunkTitles ?? 0) + liveDunk;

  // Build trophy badges list
  const trophyBadges: { label: string; tone: string }[] = [];
  if (hofRecord) trophyBadges.push({ label: `🏛️ 명예의 전당 (${hofRecord.inductedSeason})`, tone: 'badge-amber' });
  if (combinedCareer?.championships) trophyBadges.push({ label: `🏆 NBA 우승 ×${combinedCareer.championships}`, tone: 'badge-amber' });
  if (combinedCareer?.finalsMvps) trophyBadges.push({ label: `⭐ 파이널 MVP ×${combinedCareer.finalsMvps}`, tone: 'badge-amber' });
  if (combinedCareer?.mvps) trophyBadges.push({ label: `👑 정규시즌 MVP ×${combinedCareer.mvps}`, tone: 'badge-amber' });
  if (combinedCareer?.dpoys) trophyBadges.push({ label: `🛡️ DPOY ×${combinedCareer.dpoys}`, tone: 'badge-sky' });
  if (combinedCareer?.roys) trophyBadges.push({ label: `🌟 신인왕 (ROY)`, tone: 'badge-green' });
  if (combinedCareer?.sixthManAwards) trophyBadges.push({ label: `🔥 식스맨 ×${combinedCareer.sixthManAwards}`, tone: 'badge-sky' });
  if (totalAllStarMvp > 0) trophyBadges.push({ label: `🏆 올스타 MVP ×${totalAllStarMvp}`, tone: 'badge-amber' });
  if (totalAllStar > 0) trophyBadges.push({ label: `⭐ 올스타 ×${totalAllStar}`, tone: 'badge-sky' });
  if (totalThreePt > 0) trophyBadges.push({ label: `🎯 3점슛 챔피언 ×${totalThreePt}`, tone: 'badge-green' });
  if (totalDunk > 0) trophyBadges.push({ label: `🔥 덩크 챔피언 ×${totalDunk}`, tone: 'badge-amber' });
  if (combinedCareer?.allNbaFirst) trophyBadges.push({ label: `All-NBA 1st ×${combinedCareer.allNbaFirst}`, tone: 'badge-sky' });
  if (combinedCareer?.allNbaSecond) trophyBadges.push({ label: `All-NBA 2nd ×${combinedCareer.allNbaSecond}`, tone: 'badge-muted' });
  if (combinedCareer?.allNbaThird) trophyBadges.push({ label: `All-NBA 3rd ×${combinedCareer.allNbaThird}`, tone: 'badge-muted' });

  const scouting = activePlayer && profileFor(activePlayer.developmentProfile?.origin ?? activePlayer.id);
  return (
    <div className="modal-backdrop modal-backdrop-top" onClick={onClose}>
      <div className="modal-card modal-card-wide" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div
          className="panel-header"
          style={{
            borderBottom: `2px solid ${primaryColor}`,
            background: `linear-gradient(90deg, ${primaryColor}22, transparent 65%)`,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="team-monogram" style={{ width: 44, height: 44, fontSize: 16, background: primaryColor }}>
              {displayTeamId}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <h2 className="panel-title" style={{ fontSize: 22 }}>
                  {displayName}
                </h2>
                {activePlayer && (
                  <span className={`ovr-pill ovr-${getOvrTier(activePlayer.ovr)}`} style={{ fontSize: 15, height: 26 }}>
                    OVR {activePlayer.ovr}
                  </span>
                )}
                {archivedCareer?.retiredSeason && (
                  <span className="badge badge-amber">은퇴 ({archivedCareer.retiredSeason})</span>
                )}
                {activePlayer?.contract.toUpperCase().includes('NTC') && (
                  <span className="badge badge-red">NTC</span>
                )}
                {activePlayer?.isTwoWay && <span className="badge badge-sky">TWO-WAY</span>}
                {activePlayer?.isExpiring && <span className="badge badge-amber">EXP</span>}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                {displayTeamObj ? displayTeamObj.name : displayTeamId} · {displayPos}
                {activePlayer ? ` · ${activePlayer.age}세 · 드래프트: ${activePlayer.draft}` : ''}
              </div>
            </div>
          </div>

          <button id="btn-close-player-profile" className="btn btn-sm" onClick={onClose}>
            <X size={14} />
            닫기
          </button>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {activePlayer && activeTeam && <PlayerDevelopment key={playerId} player={activePlayer} peers={activeTeam.players} stats={liveStat} />}
          {scouting && (
            <section className="panel panel-body">
              <h3 className="panel-title">스카우팅 · 실제 슛 성향</h3>
              <p>3점 시도 비중 {(100 * scouting.tn[0]).toFixed(1)}% · 골밑 시도 비중 {(100 * scouting.tn[1]).toFixed(1)}% · 사용률 {(100 * scouting.usg).toFixed(1)}%</p>
              <small>Basketball Reference · 2026.11.27 기준 가중 기록 · 경기 계산에 반영</small>
            </section>
          )}
          {/* Award Badges Strip */}
          {trophyBadges.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 6,
                padding: '10px 12px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(253, 185, 39, 0.08)',
                border: '1px solid rgba(253, 185, 39, 0.25)',
              }}
            >
              <Trophy size={14} color="#fdb927" />
              {trophyBadges.map((b, idx) => (
                <span key={idx} className={`badge ${b.tone}`}>
                  {b.label}
                </span>
              ))}
            </div>
          )}

          {/* Core 2-Column Scouting Grid */}
          {activePlayer && (
            <div className="profile-scouting-grid">
              {/* Left: Radar + 6-axis Ratings */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  padding: 14,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700, marginBottom: 10 }}>
                  <Shield size={14} color="#38bdf8" />
                  능력치 스카우팅 프로파일
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
                  <RatingRadarSvg ratings={activePlayer.ratings} accentColor="#38bdf8" />
                  <div style={{ flex: 1, minWidth: 150, display: 'flex', flexDirection: 'column', gap: 7 }}>
                    {AXES.map((a) => {
                      const val = activePlayer!.ratings[a.key];
                      return (
                        <div key={a.key} className="rating-row" style={{ margin: 0 }}>
                          <span style={{ color: a.color, fontWeight: 700, fontSize: 11 }}>{a.label}</span>
                          <div className="rating-bar-bg">
                            <div className="rating-bar-fill" style={{ width: `${val}%`, background: a.color }} />
                          </div>
                          <span className="font-mono" style={{ textAlign: 'right', fontSize: 12, fontWeight: 700 }}>
                            {val}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {activePlayer.injury && (
                  <div
                    style={{
                      marginTop: 12,
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      background: 'rgba(232, 23, 75, 0.12)',
                      border: '1px solid rgba(232, 23, 75, 0.35)',
                      fontSize: 12,
                      color: '#fb7185',
                    }}
                  >
                    <Activity size={13} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                    <strong>부상 리포트:</strong> {activePlayer.injury.injury} ({activePlayer.injury.status})
                  </div>
                )}
              </div>

              {/* Right: Contract & Salary Timeline */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <DollarSign size={14} color="#4ade80" />
                    계약 & 연봉 타임라인
                  </span>
                  <span className="badge badge-muted">
                    캡 비중 {activePlayer.isTwoWay ? '0.0% (TW)' : `${capPct.toFixed(1)}%`}
                  </span>
                </div>

                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  공식 계약: <strong style={{ color: 'var(--text-primary)' }}>{activePlayer.contract}</strong>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {contractRows.map((row, idx) => {
                    const barPct = Math.min(100, Math.round((row.salary / 65_000_000) * 100));
                    return (
                      <div
                        key={row.seasonLabel}
                        style={{
                          padding: '7px 10px',
                          borderRadius: 6,
                          background: idx === 0 ? 'rgba(56, 189, 248, 0.08)' : 'var(--bg-surface)',
                          border: `1px solid ${idx === 0 ? 'rgba(56, 189, 248, 0.3)' : 'var(--border-subtle)'}`,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}>
                          <span className="font-mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <Calendar size={11} color="#94a3b8" />
                            {row.seasonLabel}
                            {row.tag && (
                              <span
                                className={`badge ${
                                  row.tag === 'PO' || row.tag === 'EXP'
                                    ? 'badge-amber'
                                    : row.tag === 'NTC'
                                      ? 'badge-red'
                                      : 'badge-sky'
                                }`}
                                style={{ fontSize: 9.5, padding: '1px 5px' }}
                              >
                                {row.tag}
                              </span>
                            )}
                          </span>
                          <strong className="font-mono">{formatMoney(row.salary)}</strong>
                        </div>
                        <div className="rating-bar-bg" style={{ height: 5, marginTop: 5 }}>
                          <div
                            className="rating-bar-fill"
                            style={{ width: `${barPct}%`, background: idx === 0 ? '#38bdf8' : '#64748b' }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 'auto' }}>
                  2026-27 샐러리캡 기준 {formatMillions(cba.salaryCap)} · 연 5% 추정 인상 기준 표시
                </div>
              </div>
            </div>
          )}

          {/* Multi-Year Rookie & Young Player Ceiling Progression (Qualitative Only — No Raw POT) */}
          {ceilingView && (
            <div
              style={{
                background: 'linear-gradient(155deg, rgba(253, 185, 39, 0.08), rgba(15, 23, 42, 0.85))',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(253, 185, 39, 0.3)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700, color: '#fde68a' }}>
                  <TrendingUp size={15} color="#fdb927" />
                  유망주 다년차 실링(천장) 성장 리포트
                </span>
                <span className="badge badge-amber">{ceilingView.confidenceStage}</span>
              </div>

              {activePlayer?.rookieMeta?.combineSummary && <small>공개 컴바인　{activePlayer.rookieMeta.combineSummary}</small>}
              {activePlayer?.rookieMeta?.evaluation && <div className="dr-note" style={{fontSize:12}}>
                지명 당시 추정　기량 {activePlayer.rookieMeta.evaluation.current.join('–')} · 상한 {activePlayer.rookieMeta.evaluation.ceiling.join('–')}
                {activePlayer.rookieMeta.evaluation.interview && <p>당시 면담　{activePlayer.rookieMeta.evaluation.interview}</p>}
                {activePlayer.rookieMeta.evaluation.followUp && <p>추가 질문　{activePlayer.rookieMeta.evaluation.followUp}</p>}
                {activePlayer.rookieMeta.arrival && <p>입단 당시　{activePlayer.rookieMeta.arrival}</p>}
              </div>}
              <div className="ceiling-stepper">
                {[
                  { step: 1, title: '1단계 · 1년차 초기 윤곽', desc: '데뷔 시즌 실전 적응기' },
                  { step: 2, title: '2단계 · 2년차 성장 곡선', desc: '강점·성장 폭 확인 단계' },
                  { step: 3, title: '3단계 · 3년차+ 실링 확정', desc: '최종 NBA 천장 윤곽 확립' },
                ].map((s) => {
                  const statusClass =
                    ceilingView.stageStep > s.step
                      ? 'done'
                      : ceilingView.stageStep === s.step
                        ? 'current'
                        : '';
                  return (
                    <div key={s.step} className={`ceiling-step ${statusClass}`}>
                      <span
                        className="font-mono"
                        style={{
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          background:
                            ceilingView.stageStep >= s.step
                              ? 'rgba(253, 185, 39, 0.25)'
                              : 'rgba(148, 163, 184, 0.14)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 11,
                          fontWeight: 800,
                          flexShrink: 0,
                        }}
                      >
                        {s.step}
                      </span>
                      <div>
                        <div style={{ fontSize: 11.5 }}>{s.title}</div>
                        <div style={{ fontSize: 10.5, opacity: 0.78 }}>{s.desc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>현재 스카우팅 실링 추정치 (숫자 비공개)</div>
                  <div style={{ fontSize: 15, fontWeight: 800, color: '#fdb927', marginTop: 2 }}>
                    {ceilingView.currentEstimate}
                  </div>
                </div>
                {ceilingView.initialEstimate && ceilingView.initialEstimate !== ceilingView.currentEstimate && (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>드래프트 당일 초기 추정</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {ceilingView.initialEstimate}
                    </div>
                  </div>
                )}
              </div>

              <div style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {ceilingView.trajectoryNote}
              </div>
            </div>
          )}

          {/* Phase 6B: Medical / Load Management + Chronological Contract & Transaction History */}
          {activePlayer && medicalRisk && (
            <div className="profile-scouting-grid">
              {/* Left: Medical, Fatigue & Injury History */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <HeartPulse size={14} color="#fb7185" />
                    메디컬 · 피로도 &amp; 부상 이력
                  </span>
                  <span
                    className={`badge ${
                      medicalRisk.riskTier === 'critical'
                        ? 'badge-red'
                        : medicalRisk.riskTier === 'high'
                          ? 'badge-amber'
                          : 'badge-green'
                    }`}
                  >
                    {activePlayer.injury ? '재활 중' : `위험 지수 ${medicalRisk.riskPct}/100 · ${medicalRisk.tierLabel}`}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11.5 }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ color: 'var(--text-muted)' }}>누적 피로도</span>
                      <strong className="font-mono">{medicalRisk.fatigue}%</strong>
                    </div>
                    <div className="rating-bar-bg" style={{ height: 6 }}>
                      <div
                        className="rating-bar-fill"
                        style={{
                          width: `${Math.max(4, medicalRisk.fatigue)}%`,
                          background: medicalRisk.fatigue >= 75 ? '#e8174b' : medicalRisk.fatigue >= 48 ? '#fdb927' : '#4ade80',
                        }}
                      />
                    </div>
                  </div>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <span style={{ color: 'var(--text-muted)' }}>로드 매니지먼트</span>
                      <strong style={{ color: '#38bdf8' }}>{getLoadManagementLabel(activePlayer.loadManagement)}</strong>
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {(activePlayer.minuteCapGames ?? 0) > 0
                        ? `복귀 24분 제한 잔여 ${activePlayer.minuteCapGames}경기`
                        : activePlayer.injury
                          ? getRehabProtocolLabel(activePlayer.injury.rehabProtocol)
                          : '로스터 탭에서 조정 가능'}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
                  {activePlayer.injury?.status ?? medicalRisk.recommendation}
                </div>
                {activeTeam?.id === userTeamId && <MedicalWatch player={activePlayer} />}

                {activePlayer.injuryHistory && activePlayer.injuryHistory.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>최근 부상 복귀 이력</div>
                    {activePlayer.injuryHistory.slice(0, 4).map((ih, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: 11,
                          padding: '5px 8px',
                          borderRadius: 5,
                          background: 'var(--bg-surface)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <span>{ih.injury}</span>
                        <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                          {ih.date} · {ih.gamesMissed}G 결장
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    최근 시즌 중 기록된 부상 복귀 이력이 없습니다.
                  </div>
                )}
              </div>

              {/* Right: Chronological Contract & Transaction History */}
              <div
                style={{
                  background: 'var(--bg-elevated)',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid var(--border-subtle)',
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5, fontWeight: 700 }}>
                    <History size={14} color="#fdb927" />
                    계약 &amp; 이적 히스토리 ({contractHistory.length}건)
                  </span>
                </div>

                <div className="contract-history-list">
                  {contractHistory.slice(0, 6).map((entry, idx) => {
                    const cls =
                      entry.type === 'trade' || entry.type === 'sign_and_trade'
                        ? 'trade'
                        : entry.type === 'fa_signing' || entry.type === 'rfa_match'
                          ? 'fa'
                          : entry.type === 'draft'
                            ? 'draft'
                            : '';
                    return (
                      <div key={`${entry.date}-${idx}`} className={`contract-history-item ${cls}`}>
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--text-primary)' }}>{entry.summary}</div>
                          <div className="font-mono" style={{ fontSize: 10.5, color: 'var(--text-muted)', marginTop: 2 }}>
                            {entry.season} · {entry.date} · {entry.teamAbbr}
                          </div>
                        </div>
                        <strong className="font-mono" style={{ color: '#fdb927' }}>
                          {formatMillions(entry.annualSalary)}
                        </strong>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Season & Career Stats Comparison */}
          <div
            style={{
              background: 'var(--bg-elevated)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-subtle)',
              padding: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, flexWrap: 'wrap', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                <Award size={15} color="#fdb927" />
                시즌 & 통산 커리어 스탯
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                {liveStat && liveStat.gp > 0 && (() => {
                  const adv = computeSinglePlayerAdvancedStats(liveStat, activePlayer ?? undefined);
                  return (
                    <div style={{ display: 'inline-flex', gap: 6, flexWrap: 'wrap', fontSize: 11 }} className="font-mono">
                      <span className="badge badge-amber">PER {adv.per.toFixed(1)}</span>
                      <span className="badge badge-green">TS% {adv.tsPct.toFixed(1)}%</span>
                      <span className="badge badge-sky">eFG% {adv.efgPct.toFixed(1)}%</span>
                      <span className="badge badge-muted">USG% {adv.usgPct.toFixed(1)}%</span>
                      <span className="badge badge-muted">GmSc {adv.gameScore.toFixed(1)}</span>
                    </div>
                  );
                })()}
                {combinedCareer && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                    <Crown size={13} color="#fdb927" />
                    HoF 지수: <strong className="font-mono" style={{ color: '#fdb927' }}>{combinedCareer.hofScore}</strong>
                  </span>
                )}
              </div>
            </div>

            {liveStat?.stints&&liveStat.stints.length>1&&(
              <div style={{display:'grid',gap:5,fontSize:12,marginBottom:12}} aria-label="구단별 출전 기록">
                {liveStat.stints.map(s=><span key={s.first}>
                  <b style={{color:'var(--accent-sky)'}}>{s.teamId}</b>　{s.first.slice(5)} ~ {s.last.slice(5)} · {s.gp}경기 · 평균 {(s.min/s.gp).toFixed(1)}분 / {(s.pts/s.gp).toFixed(1)}점
                </span>)}
                {liveStat.gp>82&&<small>이적 당시 두 팀의 남은 경기 수 차이로 시즌 합계가 82경기를 넘었습니다.</small>}
              </div>
            )}
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>구분</th>
                    <th>GP</th>
                    <th>PPG</th>
                    <th>RPG</th>
                    <th>APG</th>
                    <th>SPG</th>
                    <th>BPG</th>
                    <th>FG%</th>
                    <th>3P%</th>
                    <th>누적 PTS</th>
                  </tr>
                </thead>
                <tbody>
                  {liveStat && liveStat.gp > 0 && (
                    <tr>
                      <td>
                        <strong>{season} 시즌</strong>
                      </td>
                      <td className="font-mono">{liveStat.gp}</td>
                      <td className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                        {(liveStat.pts / liveStat.gp).toFixed(1)}
                      </td>
                      <td className="font-mono">{(liveStat.reb / liveStat.gp).toFixed(1)}</td>
                      <td className="font-mono">{(liveStat.ast / liveStat.gp).toFixed(1)}</td>
                      <td className="font-mono">{(liveStat.stl / liveStat.gp).toFixed(1)}</td>
                      <td className="font-mono">{(liveStat.blk / liveStat.gp).toFixed(1)}</td>
                      <td className="font-mono">
                        {liveStat.fga > 0 ? `${((liveStat.fgm / liveStat.fga) * 100).toFixed(1)}%` : '-'}
                      </td>
                      <td className="font-mono">
                        {liveStat.tpa > 0 ? `${((liveStat.tpm / liveStat.tpa) * 100).toFixed(1)}%` : '-'}
                      </td>
                      <td className="font-mono">{liveStat.pts.toLocaleString()}</td>
                    </tr>
                  )}
                  {combinedCareer && combinedCareer.gp > 0 && (
                    <tr className="row-selected">
                      <td>
                        <strong>통산 커리어 ({combinedCareer.seasons}시즌)</strong>
                      </td>
                      <td className="font-mono">{combinedCareer.gp}</td>
                      <td className="font-mono" style={{ fontWeight: 700, color: '#38bdf8' }}>
                        {(combinedCareer.pts / combinedCareer.gp).toFixed(1)}
                      </td>
                      <td className="font-mono">{(combinedCareer.reb / combinedCareer.gp).toFixed(1)}</td>
                      <td className="font-mono">{(combinedCareer.ast / combinedCareer.gp).toFixed(1)}</td>
                      <td className="font-mono">{(combinedCareer.stl / combinedCareer.gp).toFixed(1)}</td>
                      <td className="font-mono">{(combinedCareer.blk / combinedCareer.gp).toFixed(1)}</td>
                      <td className="font-mono">
                        {combinedCareer.fga > 0 ? `${((combinedCareer.fgm / combinedCareer.fga) * 100).toFixed(1)}%` : '-'}
                      </td>
                      <td className="font-mono">
                        {combinedCareer.tpa > 0 ? `${((combinedCareer.tpm / combinedCareer.tpa) * 100).toFixed(1)}%` : '-'}
                      </td>
                      <td className="font-mono" style={{ fontWeight: 700 }}>
                        {combinedCareer.pts.toLocaleString()}
                      </td>
                    </tr>
                  )}
                  {(!liveStat || liveStat.gp === 0) && (!combinedCareer || combinedCareer.gp === 0) && (
                    <tr>
                      <td colSpan={10} style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
                        아직 정규시즌 경기 출전 기록이 없습니다. 시즌을 진행하면 스탯이 자동 누적됩니다.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
