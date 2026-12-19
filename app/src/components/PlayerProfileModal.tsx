import { useEffect, useState } from 'react';
import { Activity, Award, Calendar, Crown, DollarSign, Eye, HeartPulse, History, Save, Shield, Sparkles, TrendingUp, Trophy, X, Zap } from 'lucide-react';
import { computeSinglePlayerAdvancedStats } from '../engine/analyticsDevEngine';
import { computeHofScore } from '../engine/awardsEngine';
import {
  BADGE_CATALOG,
  BADGE_CATEGORY_META,
  BADGE_TIER_META,
  computeOvrBreakdown,
  ensurePlayer2KProfile,
  SUB_RATING_FIELDS,
} from '../engine/badgeEngine';
import { computeOvrFromRatings } from '../engine/commissionerEngine';
import {
  buildPlayerContractHistory,
  computeInjuryRiskProfile,
  getLoadManagementLabel,
  getRehabProtocolLabel,
} from '../engine/medicalEngine';
import {
  buildHiddenScoutingNotes,
  classifyAgingArchetype,
  getAgingArchetypeLabel,
} from '../engine/progressionEngine';
import { getYoungPlayerCeilingView } from '../engine/scoutingEngine';
import { ARCHETYPE_BY_CODE, ARCHETYPE_TIER_META, resolvePlayerArchetypes } from '../engine/archetypeEngine';
import { HIDDEN_ARCHETYPE_BY_CODE, getRevealedHiddenArchetypes } from '../engine/hiddenArchetypeEngine';
import { useGameStore } from '../store/gameStore';
import type {
  BadgeCategory,
  CommissionerPlayerEdit,
  InjuryProneArea,
  Player,
  PlayerCareerStats,
  PlayerRatings,
  Team,
} from '../types/game';
import { formatMillions, formatMoney, getOvrTier } from '../utils/format';
import { PlayerShotChartAnalytics } from './PlayerShotChartAnalytics';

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
    seasonHistory,
    careerStats,
    hallOfFame,
    allStar,
    leagueSettings,
    commissionerEditPlayer,
  } = useGameStore();

  const [godEditOpen, setGodEditOpen] = useState(false);
  const [editDraft, setEditDraft] = useState<CommissionerPlayerEdit | null>(null);
  const [customInjuryName, setCustomInjuryName] = useState('');
  const [customInjuryGames, setCustomInjuryGames] = useState(10);
  const [badgeCategoryFilter, setBadgeCategoryFilter] = useState<'all' | BadgeCategory>('all');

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
  const profile2K = activePlayer ? ensurePlayer2KProfile(activePlayer) : null;
  const ovrBreakdown =
    activePlayer && profile2K
      ? computeOvrBreakdown(profile2K.subRatings, profile2K.badges, activePlayer.pos)
      : null;
  const agingArch = activePlayer ? classifyAgingArchetype(activePlayer) : null;
  const archAssign = activePlayer ? resolvePlayerArchetypes(activePlayer) : null;
  const archHistory = activePlayer?.archetypeState?.history ?? [];
  // 공개(revealed)된 히든 기질만 — 미공개 HD 는 존재 여부조차 노출하지 않음
  const revealedHidden = activePlayer ? getRevealedHiddenArchetypes(activePlayer) : [];
  const hiddenNotes = activePlayer ? buildHiddenScoutingNotes(activePlayer) : null;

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
                {typeof activePlayer?.jerseyNumber === 'number' && (
                  <span
                    id="player-profile-jersey-number"
                    className="font-mono"
                    title={`등번호 #${activePlayer.jerseyNumber} (영구결번 및 #6 자동 충돌 방지)`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '2px 8px',
                      borderRadius: 6,
                      fontSize: 15,
                      fontWeight: 900,
                      background: 'rgba(253, 185, 39, 0.16)',
                      border: '1px solid rgba(253, 185, 39, 0.5)',
                      color: '#fde68a',
                    }}
                  >
                    #{activePlayer.jerseyNumber}
                  </span>
                )}
                <h2 className="panel-title" style={{ fontSize: 22 }}>
                  {displayName}
                </h2>
                {activePlayer && (
                  <span className={`ovr-pill ovr-${getOvrTier(activePlayer.ovr)}`} style={{ fontSize: 15, height: 26 }}>
                    OVR {activePlayer.ovr}
                  </span>
                )}
                {ovrBreakdown && (
                  <span
                    id="ovr-breakdown-pill"
                    className="badge badge-sky font-mono"
                    style={{ fontSize: 11, fontWeight: 700 }}
                    title="포지션 가중 30종 세부 스탯 기본 OVR + 2K 뱃지 보정"
                  >
                    기본 {ovrBreakdown.baseOvr} + 뱃지 +{ovrBreakdown.badgeBonus}
                  </span>
                )}
                {archAssign && (
                  <span
                    id="player-primary-archetype"
                    className="badge font-mono"
                    style={{
                      fontSize: 10.5,
                      fontWeight: 800,
                      color: ARCHETYPE_TIER_META[archAssign.primary.tier].color,
                      border: `1px solid ${ARCHETYPE_TIER_META[archAssign.primary.tier].color}`,
                      background: 'rgba(10, 14, 26, 0.6)',
                    }}
                    title={`Primary 아키타입 (${ARCHETYPE_TIER_META[archAssign.primary.tier].label}) · ${archAssign.primary.nameEn} — ${archAssign.primary.summary} · 적합도 ${archAssign.primaryFit}`}
                  >
                    {archAssign.primary.code} {archAssign.primary.nameKo}
                  </span>
                )}
                {archAssign?.secondary && (
                  <span
                    id="player-secondary-archetype"
                    className="badge badge-muted font-mono"
                    style={{ fontSize: 10 }}
                    title={`Secondary 아키타입 (효과 50%) · ${archAssign.secondary.nameEn} — ${archAssign.secondary.summary} · 적합도 ${archAssign.secondaryFit}`}
                  >
                    보조 {archAssign.secondary.code} {archAssign.secondary.nameKo}
                  </span>
                )}
                {agingArch && (
                  <span className="badge badge-muted" style={{ fontSize: 10.5 }}>
                    {getAgingArchetypeLabel(agingArch)}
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

          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {leagueSettings.godMode && activePlayer && activeTeam && (
              <button
                id="btn-toggle-god-edit"
                className="btn btn-sm"
                style={{
                  borderColor: 'rgba(253, 185, 39, 0.7)',
                  background: godEditOpen ? 'rgba(253, 185, 39, 0.25)' : 'rgba(253, 185, 39, 0.12)',
                  color: '#fdb927',
                  fontWeight: 700,
                }}
                onClick={() => {
                  if (!godEditOpen) {
                    const hp = ensurePlayer2KProfile(activePlayer).hiddenProfile;
                    setEditDraft({
                      name: activePlayer.name,
                      pos: activePlayer.pos,
                      age: activePlayer.age,
                      teamId: activeTeam.id,
                      ovr: activePlayer.ovr,
                      ratings: { ...activePlayer.ratings },
                      salary: activePlayer.salary,
                      contract: activePlayer.contract,
                      isExpiring: activePlayer.isExpiring,
                      isTwoWay: activePlayer.isTwoWay,
                      hasNtc: activePlayer.contract.toUpperCase().includes('NTC'),
                      fatigue: activePlayer.fatigue ?? 0,
                      clearInjury: false,
                      customInjury: null,
                      hiddenProfile: {
                        durability: hp.durability,
                        injuryProneArea: hp.injuryProneArea,
                        potential: hp.potential,
                        workEthic: hp.workEthic,
                        peakAge: hp.peakAge,
                        declineSlope: hp.declineSlope,
                        clutch: hp.clutch,
                      },
                    });
                    setCustomInjuryName(activePlayer.injury?.injury ?? '');
                    setCustomInjuryGames(activePlayer.injury?.gamesOut ?? 10);
                    setGodEditOpen(true);
                  } else {
                    setGodEditOpen(false);
                  }
                }}
              >
                <Zap size={13} />
                {godEditOpen ? '편집 닫기' : 'God Mode 편집'}
              </button>
            )}
            <button id="btn-close-player-profile" className="btn btn-sm" onClick={onClose}>
              <X size={14} />
              닫기
            </button>
          </div>
        </div>

        <div className="panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Commissioner God Mode Live Player Editor */}
          {leagueSettings.godMode && godEditOpen && editDraft && activePlayer && (
            <div
              id="god-player-editor"
              style={{
                padding: 16,
                borderRadius: 'var(--radius-md)',
                background: 'linear-gradient(155deg, rgba(253, 185, 39, 0.12), rgba(15, 23, 42, 0.94))',
                border: '1px solid rgba(253, 185, 39, 0.55)',
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#fdb927', fontWeight: 800, fontSize: 14 }}>
                  <Zap size={16} />
                  커미셔너 God Mode — 실시간 선수 카드 편집기
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    id="btn-god-auto-ovr"
                    className="btn btn-sm"
                    onClick={() =>
                      setEditDraft((prev) => (prev ? { ...prev, ovr: computeOvrFromRatings(prev.ratings) } : prev))
                    }
                  >
                    OVR 자동 산출
                  </button>
                  <button
                    id="btn-god-save-player"
                    className="btn btn-sm btn-primary"
                    onClick={async () => {
                      const ok = await commissionerEditPlayer(activePlayer.id, editDraft);
                      if (ok) setGodEditOpen(false);
                    }}
                  >
                    <Save size={13} />
                    변경 사항 즉시 저장
                  </button>
                </div>
              </div>

              {/* Row 1: Identity, Team Transfer, Contract */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                <label className="god-field">
                  <span>선수명</span>
                  <input
                    id="input-god-name"
                    className="search-input"
                    value={editDraft.name}
                    onChange={(e) => setEditDraft({ ...editDraft, name: e.target.value })}
                  />
                </label>
                <label className="god-field">
                  <span>포지션</span>
                  <select
                    id="select-god-pos"
                    className="search-input"
                    value={editDraft.pos}
                    onChange={(e) => setEditDraft({ ...editDraft, pos: e.target.value })}
                  >
                    {['PG', 'SG', 'SF', 'PF', 'C', 'PG/SG', 'SG/SF', 'SF/PF', 'PF/C'].map((pos) => (
                      <option key={pos} value={pos}>{pos}</option>
                    ))}
                  </select>
                </label>
                <label className="god-field">
                  <span>나이</span>
                  <input
                    id="input-god-age"
                    type="number"
                    min={18}
                    max={46}
                    className="search-input font-mono"
                    value={editDraft.age}
                    onChange={(e) => setEditDraft({ ...editDraft, age: Number(e.target.value) })}
                  />
                </label>
                <label className="god-field">
                  <span>소속팀 (즉시 이적)</span>
                  <select
                    id="select-god-team"
                    className="search-input"
                    value={editDraft.teamId}
                    onChange={(e) => setEditDraft({ ...editDraft, teamId: e.target.value })}
                  >
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.abbr} — {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Row 2: 6-Axis Ratings + OVR */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
                <div className="god-rating-box">
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, color: '#fdb927' }}>
                    <span>종합 OVR</span>
                    <span className="font-mono">{editDraft.ovr}</span>
                  </div>
                  <input
                    id="slider-god-ovr"
                    type="range"
                    min={55}
                    max={99}
                    value={editDraft.ovr}
                    onChange={(e) => setEditDraft({ ...editDraft, ovr: Number(e.target.value) })}
                    className="settings-range"
                  />
                </div>
                {AXES.map((a) => (
                  <div key={a.key} className="god-rating-box">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, fontWeight: 700, color: a.color }}>
                      <span>{a.label}</span>
                      <span className="font-mono">{editDraft.ratings[a.key]}</span>
                    </div>
                    <input
                      id={`slider-god-${a.key}`}
                      type="range"
                      min={40}
                      max={99}
                      value={editDraft.ratings[a.key]}
                      onChange={(e) => {
                        const nextRatings = { ...editDraft.ratings, [a.key]: Number(e.target.value) };
                        setEditDraft({
                          ...editDraft,
                          ratings: nextRatings,
                          ovr: computeOvrFromRatings(nextRatings),
                        });
                      }}
                      className="settings-range"
                    />
                  </div>
                ))}
              </div>

              {/* Row 3: Salary, Contract, NTC / EXP / TW Toggles & Injury/Fatigue */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10 }}>
                <label className="god-field">
                  <span>연봉 (단위: $M · 현재 {formatMillions(editDraft.salary)})</span>
                  <input
                    id="input-god-salary"
                    type="number"
                    step={0.5}
                    min={0.6}
                    max={85}
                    className="search-input font-mono"
                    value={Number((editDraft.salary / 1_000_000).toFixed(2))}
                    onChange={(e) => setEditDraft({ ...editDraft, salary: Math.round(Number(e.target.value) * 1_000_000) })}
                  />
                </label>
                <label className="god-field">
                  <span>계약 표기 라벨</span>
                  <input
                    id="input-god-contract"
                    className="search-input"
                    value={editDraft.contract}
                    onChange={(e) => setEditDraft({ ...editDraft, contract: e.target.value })}
                  />
                </label>
                <div className="god-field">
                  <span>계약 조항 토글</span>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                    <button
                      id="toggle-god-ntc"
                      type="button"
                      className={`btn btn-sm ${editDraft.hasNtc ? 'btn-primary' : ''}`}
                      onClick={() => setEditDraft({ ...editDraft, hasNtc: !editDraft.hasNtc })}
                    >
                      NTC {editDraft.hasNtc ? 'ON' : 'OFF'}
                    </button>
                    <button
                      id="toggle-god-exp"
                      type="button"
                      className={`btn btn-sm ${editDraft.isExpiring ? 'btn-sky' : ''}`}
                      onClick={() => setEditDraft({ ...editDraft, isExpiring: !editDraft.isExpiring })}
                    >
                      EXP {editDraft.isExpiring ? 'ON' : 'OFF'}
                    </button>
                    <button
                      id="toggle-god-tw"
                      type="button"
                      className={`btn btn-sm ${editDraft.isTwoWay ? 'btn-sky' : ''}`}
                      onClick={() => setEditDraft({ ...editDraft, isTwoWay: !editDraft.isTwoWay })}
                    >
                      TW {editDraft.isTwoWay ? 'ON' : 'OFF'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Row 4: Health / Injury / Fatigue */}
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    id="btn-god-heal-player"
                    type="button"
                    className="btn btn-sm btn-sky"
                    onClick={() => setEditDraft({ ...editDraft, fatigue: 0, clearInjury: true, customInjury: null })}
                  >
                    즉시 부상 완치 & 피로도 0%
                  </button>
                  <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    피로도 {editDraft.fatigue}% · {editDraft.clearInjury ? '완치 예정' : editDraft.customInjury ? `부상 지정(${editDraft.customInjury.gamesOut}G)` : activePlayer.injury ? activePlayer.injury.injury : '건강'}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <input
                    className="search-input"
                    style={{ width: 130, height: 28, fontSize: 11.5 }}
                    placeholder="부상명 (예: 발목 염좌)"
                    value={customInjuryName}
                    onChange={(e) => setCustomInjuryName(e.target.value)}
                  />
                  <input
                    type="number"
                    min={1}
                    max={82}
                    className="search-input font-mono"
                    style={{ width: 62, height: 28, fontSize: 11.5 }}
                    value={customInjuryGames}
                    onChange={(e) => setCustomInjuryGames(Number(e.target.value))}
                  />
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    onClick={() =>
                      setEditDraft({
                        ...editDraft,
                        clearInjury: false,
                        customInjury: {
                          injury: customInjuryName || '발목 염좌',
                          gamesOut: customInjuryGames,
                          severity: customInjuryGames >= 40 ? 'season' : customInjuryGames >= 12 ? 'long' : 'managed',
                        },
                      })
                    }
                  >
                    부상 부여
                  </button>
                </div>
              </div>

              {/* Row 5: God Mode ONLY Raw Hidden Profile Editor */}
              {editDraft.hiddenProfile && (
                <div
                  id="god-hidden-profile-editor"
                  style={{
                    paddingTop: 10,
                    borderTop: '1px dashed rgba(253, 185, 39, 0.35)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#fde68a' }}>
                    🔒 비공개 히든 원본 수치 편집 (커미셔너 God Mode 전용 — 일반 UI 비노출)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 8 }}>
                    <label className="god-field">
                      <span>내구성 ({editDraft.hiddenProfile.durability})</span>
                      <input
                        type="number"
                        min={35}
                        max={99}
                        className="search-input font-mono"
                        value={editDraft.hiddenProfile.durability ?? 80}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            hiddenProfile: { ...editDraft.hiddenProfile, durability: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="god-field">
                      <span>취약 부위</span>
                      <select
                        className="search-input"
                        value={editDraft.hiddenProfile.injuryProneArea ?? 'none'}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            hiddenProfile: {
                              ...editDraft.hiddenProfile,
                              injuryProneArea: e.target.value as InjuryProneArea,
                            },
                          })
                        }
                      >
                        {(
                          [
                            ['none', '없음'],
                            ['knee', '무릎'],
                            ['ankle', '발목'],
                            ['achilles', '아킬레스건'],
                            ['hamstring', '햄스트링'],
                            ['back', '허리'],
                            ['shoulder', '어깨'],
                            ['foot', '족부'],
                            ['calf', '종아리'],
                          ] as [InjuryProneArea, string][]
                        ).map(([val, lbl]) => (
                          <option key={val} value={val}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="god-field">
                      <span>잠재력 ({editDraft.hiddenProfile.potential})</span>
                      <input
                        type="number"
                        min={60}
                        max={99}
                        className="search-input font-mono"
                        value={editDraft.hiddenProfile.potential ?? 80}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            hiddenProfile: { ...editDraft.hiddenProfile, potential: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="god-field">
                      <span>워크에식 ({editDraft.hiddenProfile.workEthic})</span>
                      <input
                        type="number"
                        min={45}
                        max={99}
                        className="search-input font-mono"
                        value={editDraft.hiddenProfile.workEthic ?? 82}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            hiddenProfile: { ...editDraft.hiddenProfile, workEthic: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="god-field">
                      <span>클러치 ({editDraft.hiddenProfile.clutch})</span>
                      <input
                        type="number"
                        min={40}
                        max={99}
                        className="search-input font-mono"
                        value={editDraft.hiddenProfile.clutch ?? 75}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            hiddenProfile: { ...editDraft.hiddenProfile, clutch: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                    <label className="god-field">
                      <span>노화 기울기 ({editDraft.hiddenProfile.declineSlope})</span>
                      <input
                        type="number"
                        step={0.05}
                        min={0.6}
                        max={1.8}
                        className="search-input font-mono"
                        value={editDraft.hiddenProfile.declineSlope ?? 1.0}
                        onChange={(e) =>
                          setEditDraft({
                            ...editDraft,
                            hiddenProfile: { ...editDraft.hiddenProfile, declineSlope: Number(e.target.value) },
                          })
                        }
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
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

          {/* Phase 19: NBA 2K 6-Category 36-Badge 4-Tier Showcase */}
          {activePlayer && profile2K && (
            <div
              id="player-2k-badges-panel"
              style={{
                background: 'linear-gradient(160deg, rgba(168, 85, 247, 0.08), rgba(15, 23, 42, 0.92))',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(168, 85, 247, 0.32)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800, color: '#e9d5ff' }}>
                  <Sparkles size={15} color="#c084fc" />
                  2K 특화 뱃지 ({profile2K.badges.length}개 보유 · OVR 보정 +{ovrBreakdown?.badgeBonus ?? 0})
                </span>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', fontSize: 10.5 }} className="font-mono">
                  {(['hof', 'gold', 'silver', 'bronze'] as const).map((tier) => {
                    const cnt = profile2K.badges.filter((b) => b.tier === tier).length;
                    if (cnt === 0) return null;
                    const tm = BADGE_TIER_META[tier];
                    return (
                      <span
                        key={tier}
                        style={{
                          padding: '2px 7px',
                          borderRadius: 999,
                          background: tm.bg,
                          border: `1px solid ${tm.border}`,
                          color: tm.text,
                          fontWeight: 700,
                        }}
                      >
                        {tm.label} {cnt}
                      </span>
                    );
                  })}
                </div>
              </div>

              {/* Category Filter Strip */}
              <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${badgeCategoryFilter === 'all' ? 'btn-primary' : ''}`}
                  style={{ height: 24, padding: '0 9px', fontSize: 11 }}
                  onClick={() => setBadgeCategoryFilter('all')}
                >
                  전체 ({profile2K.badges.length})
                </button>
                {(['shooting', 'finishing', 'playmaking', 'defense', 'physical', 'rebounding'] as BadgeCategory[]).map((cat) => {
                  const cnt = profile2K.badges.filter((b) => BADGE_CATALOG[b.id]?.category === cat).length;
                  const meta = BADGE_CATEGORY_META[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      className={`btn btn-sm ${badgeCategoryFilter === cat ? 'btn-sky' : ''}`}
                      style={{ height: 24, padding: '0 8px', fontSize: 11, opacity: cnt === 0 ? 0.5 : 1 }}
                      onClick={() => setBadgeCategoryFilter(cat)}
                    >
                      {meta.icon} {meta.shortLabel} ({cnt})
                    </button>
                  );
                })}
              </div>

              {(() => {
                const visibleBadges =
                  badgeCategoryFilter === 'all'
                    ? profile2K.badges
                    : profile2K.badges.filter((b) => BADGE_CATALOG[b.id]?.category === badgeCategoryFilter);
                if (visibleBadges.length === 0) {
                  return (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '6px 2px' }}>
                      해당 영역에 보유한 특화 뱃지가 없습니다. 집중 훈련 및 시즌 성장으로 해금할 수 있습니다.
                    </div>
                  );
                }
                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(188px, 1fr))', gap: 7 }}>
                    {visibleBadges.map((b) => {
                      const def = BADGE_CATALOG[b.id];
                      const tm = BADGE_TIER_META[b.tier];
                      const catMeta = BADGE_CATEGORY_META[def.category];
                      return (
                        <div
                          key={b.id}
                          title={`${def.name} (${tm.label}) — ${def.description}`}
                          style={{
                            padding: '7px 9px',
                            borderRadius: 7,
                            background: tm.bg,
                            border: `1px solid ${tm.border}`,
                            boxShadow: b.tier === 'hof' ? '0 0 12px rgba(168, 85, 247, 0.28)' : 'none',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 3,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                            <span style={{ fontSize: 12, fontWeight: 800, color: tm.text, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {def.icon} {def.name}
                            </span>
                            <span
                              className="font-mono"
                              style={{
                                fontSize: 9.5,
                                fontWeight: 800,
                                padding: '1px 5px',
                                borderRadius: 4,
                                background: 'rgba(10, 14, 26, 0.55)',
                                color: tm.text,
                                flexShrink: 0,
                              }}
                            >
                              {tm.shortLabel}
                            </span>
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 10, color: 'var(--text-secondary)' }}>
                            <span style={{ color: catMeta.accent }}>{catMeta.label}</span>
                            {def.agingClass === 'physical' ? (
                              <span style={{ color: '#fb7185', fontSize: 9.5 }}>⚡ 신체 노화 민감</span>
                            ) : def.agingClass === 'skill' || def.agingClass === 'mental' ? (
                              <span style={{ color: '#4ade80', fontSize: 9.5 }}>🛡️ 기술 장수</span>
                            ) : (
                              <span style={{ opacity: 0.75, fontSize: 9.5 }}>혼합형</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* Phase 19: NBA 2K 30 Sub-Attributes 6-Category Grid */}
          {activePlayer && profile2K && (
            <div
              id="player-2k-subratings-panel"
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800 }}>
                  <Shield size={15} color="#38bdf8" />
                  2K 30종 세부 능력치 (6대 영역 · 강점/약점 실제 기록 반영)
                </span>
                <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                  <strong style={{ color: '#c084fc' }}>90+</strong> 특급 ·{' '}
                  <strong style={{ color: '#4ade80' }}>82+</strong> 우수 ·{' '}
                  <strong style={{ color: '#38bdf8' }}>72+</strong> 준수 ·{' '}
                  <strong style={{ color: '#fdb927' }}>60+</strong> 보통 ·{' '}
                  <strong style={{ color: '#fb7185' }}>&lt;60</strong> 약점
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))', gap: 10 }}>
                {(['shooting', 'finishing', 'playmaking', 'defense', 'physical', 'rebounding'] as BadgeCategory[]).map((cat) => {
                  const meta = BADGE_CATEGORY_META[cat];
                  const fields = SUB_RATING_FIELDS.filter((f) => f.category === cat);
                  const catAvg = Math.round(
                    fields.reduce((s, f) => s + profile2K.subRatings[f.key], 0) / fields.length
                  );
                  return (
                    <div
                      key={cat}
                      style={{
                        background: 'rgba(10, 14, 26, 0.55)',
                        borderRadius: 7,
                        border: '1px solid var(--border-subtle)',
                        padding: '9px 11px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: 5 }}>
                        <span style={{ fontSize: 11.5, fontWeight: 800, color: meta.accent }}>
                          {meta.icon} {meta.label} ({fields.length})
                        </span>
                        <span className="font-mono" style={{ fontSize: 11, color: 'var(--text-secondary)', fontWeight: 700 }}>
                          평균 {catAvg}
                        </span>
                      </div>
                      {fields.map((f) => {
                        const val = profile2K.subRatings[f.key];
                        const barColor =
                          val >= 90
                            ? '#c084fc'
                            : val >= 82
                              ? '#4ade80'
                              : val >= 72
                                ? '#38bdf8'
                                : val >= 60
                                  ? '#fdb927'
                                  : '#fb7185';
                        return (
                          <div key={f.key} style={{ display: 'grid', gridTemplateColumns: '94px 1fr 26px', alignItems: 'center', gap: 6 }}>
                            <span style={{ fontSize: 10.5, color: 'var(--text-secondary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {f.label}
                            </span>
                            <div className="rating-bar-bg" style={{ height: 5 }}>
                              <div className="rating-bar-fill" style={{ width: `${val}%`, background: barColor }} />
                            </div>
                            <span className="font-mono" style={{ fontSize: 11, fontWeight: 800, color: barColor, textAlign: 'right' }}>
                              {val}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Phase 19: Private Scouting & Medical Estimate Notes (100% Natural Language — ZERO Raw Hidden Numbers!) */}
          {activePlayer && hiddenNotes && (
            <div
              id="player-hidden-scouting-notes"
              style={{
                background: 'linear-gradient(160deg, rgba(56, 189, 248, 0.08), rgba(15, 23, 42, 0.9))',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 800, color: '#bae6fd' }}>
                  <Eye size={15} color="#38bdf8" />
                  비공개 스카우팅 · 메디컬 추정 노트 (원본 히든 수치 비공개)
                </span>
                <span
                  className={`badge ${
                    hiddenNotes.medicalTone === 'ironman'
                      ? 'badge-green'
                      : hiddenNotes.medicalTone === 'solid'
                        ? 'badge-sky'
                        : hiddenNotes.medicalTone === 'caution'
                          ? 'badge-amber'
                          : 'badge-red'
                  }`}
                >
                  {hiddenNotes.medicalTone === 'ironman'
                    ? '강철 내구도 추정'
                    : hiddenNotes.medicalTone === 'solid'
                      ? '내구도 양호 추정'
                      : hiddenNotes.medicalTone === 'caution'
                        ? '부상 주의군 추정'
                        : '고위험 메디컬 추정'}
                </span>
              </div>

              <div id="player-hidden-notes-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gridAutoRows: '1fr', gap: 8, fontSize: 11.5, lineHeight: 1.5, color: 'var(--text-secondary)' }}>
                <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(10, 14, 26, 0.55)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, color: '#fb7185', marginBottom: 3 }}>🩺 메디컬 · 내구성 추정</div>
                  {hiddenNotes.medicalEstimate}
                </div>
                <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(10, 14, 26, 0.55)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, color: '#38bdf8', marginBottom: 3 }}>🎯 관찰된 경기 성향</div>
                  {hiddenNotes.playstyleEstimate}
                </div>
                <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(10, 14, 26, 0.55)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, color: '#4ade80', marginBottom: 3 }}>📈 잠재력 · 훈련 태도 인상</div>
                  {hiddenNotes.growthEstimate}
                </div>
                <div style={{ padding: '8px 10px', borderRadius: 6, background: 'rgba(10, 14, 26, 0.55)', border: '1px solid var(--border-subtle)' }}>
                  <div style={{ fontWeight: 700, color: '#fdb927', marginBottom: 3 }}>⏳ 에이징 · 승부처 전망</div>
                  {hiddenNotes.longevityClutchEstimate}
                </div>
              </div>
            </div>
          )}

          {/* Phase 22: 아키타입 진화 경로 (시즌 종료 성장·쇠퇴 반영) + 공개된 히든 기질만 표시 */}
          {activePlayer && archAssign && (
            <div
              id="player-archetype-evolution"
              style={{
                background: 'linear-gradient(160deg, rgba(232, 23, 75, 0.07), rgba(15, 23, 42, 0.9))',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid rgba(232, 23, 75, 0.28)',
                padding: 14,
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                <span style={{ fontSize: 13, fontWeight: 800, color: '#fecdd3' }}>🧬 아키타입 진화 경로</span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  경기 효과: 주 아키타입 100% · 보조 50%
                </span>
              </div>
              {archHistory.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  아직 전환 이력 없음 · 현재 <b style={{ color: ARCHETYPE_TIER_META[archAssign.tier].color }}>{archAssign.primary.code} {archAssign.primary.nameKo}</b> 유지
                  {activePlayer.archetypeState?.since ? ` (${activePlayer.archetypeState.since} 시즌부터)` : ''}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {archHistory.slice(-6).map((h, i) => {
                    const toDef = ARCHETYPE_BY_CODE[h.to];
                    const fromDef = ARCHETYPE_BY_CODE[h.from];
                    const kindMeta =
                      h.kind === 'tier_up'
                        ? { label: '티어 상승', cls: 'badge-green' }
                        : h.kind === 'tier_down'
                          ? { label: '티어 하락', cls: 'badge-red' }
                          : { label: '스타일 진화', cls: 'badge-sky' };
                    return (
                      <div
                        key={`${h.season}-${i}`}
                        style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 11.5, padding: '6px 10px', borderRadius: 6, background: 'rgba(10, 14, 26, 0.55)', border: '1px solid var(--border-subtle)' }}
                      >
                        <span style={{ fontWeight: 700, color: '#fdb927', minWidth: 62 }}>{h.season}</span>
                        <span style={{ color: 'var(--text-muted)' }}>{h.from}{fromDef ? ` ${fromDef.nameKo}` : ''}</span>
                        <span style={{ color: '#e8174b', fontWeight: 800 }}>→</span>
                        <span style={{ fontWeight: 700, color: '#f8fafc' }}>{h.to}{toDef ? ` ${toDef.nameKo}` : ''}</span>
                        <span className={`badge ${kindMeta.cls}`}>{kindMeta.label}</span>
                        <span style={{ color: 'var(--text-secondary)' }}>{h.reason}</span>
                      </div>
                    );
                  })}
                </div>
              )}
              {revealedHidden.length > 0 && (
                <div id="player-revealed-hidden-traits" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: '#fde68a' }}>🔓 발동 확인된 숨은 기질</span>
                  {revealedHidden.map((hd) => {
                    const def = HIDDEN_ARCHETYPE_BY_CODE[hd.code];
                    if (!def) return null;
                    return (
                      <div key={hd.code} style={{ fontSize: 11.5, padding: '6px 10px', borderRadius: 6, background: 'rgba(253, 185, 39, 0.08)', border: '1px solid rgba(253, 185, 39, 0.3)', color: 'var(--text-secondary)' }}>
                        <b style={{ color: '#fdb927' }}>{def.nameKo}</b> · {def.effect}
                        {hd.revealedDate ? <span style={{ color: 'var(--text-muted)' }}> · {hd.revealedDate} 확인</span> : null}
                      </div>
                    );
                  })}
                </div>
              )}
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
                    위험 {medicalRisk.riskPct}% · {medicalRisk.tierLabel}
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
                  💡 {medicalRisk.recommendation}
                </div>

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

          {/* Phase 16: Season 4-Zone Shot Chart & Sabermetrics */}
          {activePlayer && (
            <PlayerShotChartAnalytics
              player={activePlayer}
              seasonStat={liveStat}
              teamId={displayTeamId}
            />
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
                시즌 &amp; 통산 커리어 스탯
                {activePlayer?.rolePromise && (
                  <span className="badge badge-sky" style={{ fontSize: 10.5 }}>
                    🤝 FA 역할 약속:{' '}
                    {activePlayer.rolePromise.role === 'starter'
                      ? '주전 보장'
                      : activePlayer.rolePromise.role === 'sixth_man'
                        ? '핵심 식스맨'
                        : activePlayer.rolePromise.role === 'rotation'
                          ? '로테이션'
                          : '베테랑 멘토'}
                  </span>
                )}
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
                      <span className="badge badge-muted">AST/TOV {adv.astToTov.toFixed(2)}</span>
                      <span className={`badge ${adv.plusMinusAvg >= 0 ? 'badge-green' : 'badge-red'}`}>
                        +/- {adv.plusMinusAvg >= 0 ? `+${adv.plusMinusAvg.toFixed(1)}` : adv.plusMinusAvg.toFixed(1)}
                      </span>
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

            <div className="table-wrap">
              <table id="player-season-stats-table" className="data-table">
                <thead>
                  <tr>
                    <th>구분</th>
                    <th>GP (GS)</th>
                    <th>PPG</th>
                    <th>RPG</th>
                    <th>APG</th>
                    <th>SPG</th>
                    <th>BPG</th>
                    <th>TOV</th>
                    <th>PF</th>
                    <th>+/-</th>
                    <th>FG%</th>
                    <th>3P%</th>
                    <th>누적 PTS</th>
                  </tr>
                </thead>
                <tbody>
                  {liveStat && liveStat.gp > 0 && (() => {
                    const adv = computeSinglePlayerAdvancedStats(liveStat, activePlayer ?? undefined);
                    return (
                      <tr>
                        <td>
                          <strong>{season} 시즌</strong>
                        </td>
                        <td className="font-mono">
                          {liveStat.gp} ({adv.starts})
                        </td>
                        <td className="font-mono" style={{ fontWeight: 700, color: '#fdb927' }}>
                          {(liveStat.pts / liveStat.gp).toFixed(1)}
                        </td>
                        <td className="font-mono">{(liveStat.reb / liveStat.gp).toFixed(1)}</td>
                        <td className="font-mono">{(liveStat.ast / liveStat.gp).toFixed(1)}</td>
                        <td className="font-mono">{(liveStat.stl / liveStat.gp).toFixed(1)}</td>
                        <td className="font-mono">{(liveStat.blk / liveStat.gp).toFixed(1)}</td>
                        <td className="font-mono" style={{ color: adv.tpg >= 3.2 ? '#fb7185' : 'var(--text-secondary)' }}>
                          {adv.tpg.toFixed(1)}
                        </td>
                        <td className="font-mono">{adv.fpg.toFixed(1)}</td>
                        <td
                          className="font-mono"
                          style={{
                            fontWeight: 700,
                            color: adv.plusMinusAvg > 0 ? '#4ade80' : adv.plusMinusAvg < 0 ? '#fb7185' : 'var(--text-secondary)',
                          }}
                        >
                          {adv.plusMinusAvg > 0 ? `+${adv.plusMinusAvg.toFixed(1)}` : adv.plusMinusAvg.toFixed(1)}
                        </td>
                        <td className="font-mono">
                          {liveStat.fga > 0 ? `${((liveStat.fgm / liveStat.fga) * 100).toFixed(1)}%` : '-'}
                        </td>
                        <td className="font-mono">
                          {liveStat.tpa > 0 ? `${((liveStat.tpm / liveStat.tpa) * 100).toFixed(1)}%` : '-'}
                        </td>
                        <td className="font-mono">{liveStat.pts.toLocaleString()}</td>
                      </tr>
                    );
                  })()}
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
                      <td className="font-mono" style={{ color: 'var(--text-muted)' }}>—</td>
                      <td className="font-mono" style={{ color: 'var(--text-muted)' }}>—</td>
                      <td className="font-mono" style={{ color: 'var(--text-muted)' }}>—</td>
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
                      <td colSpan={13} style={{ textAlign: 'center', padding: 18, color: 'var(--text-muted)' }}>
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
