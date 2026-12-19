import type {
  BadgeId,
  BadgeTier,
  Player,
  PlayerSubRatings,
  Team,
} from '../../types/game';
import { computeTeamOvr } from '../../utils/format';
import {
  aggregateMasterRatings,
  BADGE_CATALOG,
  BADGE_TIER_META,
  computeOvrBreakdown,
  ensurePlayer2KProfile,
  SUB_RATING_FIELDS,
} from '../match/badgeEngine';
import { computeTeamStaffSynergy } from './frontOfficeEngine';

export type SkillWorkoutTrackId =
  | 'perimeter_shooting'
  | 'lockdown_defense'
  | 'playmaking_craft'
  | 'rim_finishing'
  | 'paint_anchor'
  | 'two_way_athletics';

export interface SkillWorkoutTrackMeta {
  id: SkillWorkoutTrackId;
  label: string;
  shortLabel: string;
  primarySubAttr: keyof PlayerSubRatings;
  secondarySubAttr: keyof PlayerSubRatings;
  primaryDelta: number;
  secondaryDelta: number;
  targetBadgeId: BadgeId;
  accentColor: string;
  desc: string;
}

export const SKILL_WORKOUT_TRACKS: Record<SkillWorkoutTrackId, SkillWorkoutTrackMeta> = {
  perimeter_shooting: {
    id: 'perimeter_shooting',
    label: '3점 스페이싱 & 캐치앤슛 랩',
    shortLabel: '슈팅 랩',
    primarySubAttr: 'threePoint',
    secondarySubAttr: 'midRange',
    primaryDelta: 3,
    secondaryDelta: 2,
    targetBadgeId: 'set_shot_specialist',
    accentColor: '#38bdf8',
    desc: '3점 슛 +3 · 미드레인지 +2 · 셋 샷 스페셜리스트 승급',
  },
  lockdown_defense: {
    id: 'lockdown_defense',
    label: '외곽 락다운 & 온볼 수비 랩',
    shortLabel: '수비 랩',
    primarySubAttr: 'perimeterDef',
    secondarySubAttr: 'steal',
    primaryDelta: 3,
    secondaryDelta: 2,
    targetBadgeId: 'on_ball_menace',
    accentColor: '#4ade80',
    desc: '외곽 대인 수비 +3 · 스틸 +2 · 온볼 메나스 승급',
  },
  playmaking_craft: {
    id: 'playmaking_craft',
    label: '픽앤롤 리딩 & 볼핸들링 랩',
    shortLabel: '플메 랩',
    primarySubAttr: 'passAccuracy',
    secondarySubAttr: 'ballHandle',
    primaryDelta: 3,
    secondaryDelta: 2,
    targetBadgeId: 'dimer',
    accentColor: '#a855f7',
    desc: '패스 정확도 +3 · 볼 핸들 +2 · 다이버 승급',
  },
  rim_finishing: {
    id: 'rim_finishing',
    label: '림 어택 & 컨택트 피니싱 랩',
    shortLabel: '피니싱 랩',
    primarySubAttr: 'drivingLayup',
    secondarySubAttr: 'drivingDunk',
    primaryDelta: 3,
    secondaryDelta: 2,
    targetBadgeId: 'layup_mixmaster',
    accentColor: '#f97316',
    desc: '드라이빙 레이업 +3 · 드라이빙 덩크 +2 · 레이업 믹스마스터 승급',
  },
  paint_anchor: {
    id: 'paint_anchor',
    label: '림 프로텍션 & 보드 장악 랩',
    shortLabel: '림 프로텍션',
    primarySubAttr: 'interiorDef',
    secondarySubAttr: 'block',
    primaryDelta: 3,
    secondaryDelta: 2,
    targetBadgeId: 'paint_patroller',
    accentColor: '#fdb927',
    desc: '인사이드 수비 +3 · 블록 +2 · 페인트 패트롤러 승급',
  },
  two_way_athletics: {
    id: 'two_way_athletics',
    label: '허슬 · 컨디셔닝 & 박스아웃 랩',
    shortLabel: '허슬·리바',
    primarySubAttr: 'defRebound',
    secondarySubAttr: 'hustle',
    primaryDelta: 3,
    secondaryDelta: 2,
    targetBadgeId: 'rebound_chaser',
    accentColor: '#ec4899',
    desc: '수비 리바운드 +3 · 허슬 +2 · 리바운드 체이서 승급',
  },
};

export const SKILL_WORKOUT_TRACK_LIST: SkillWorkoutTrackMeta[] = Object.values(SKILL_WORKOUT_TRACKS);

export interface SkillWorkoutSlot {
  slotIndex: 0 | 1 | 2;
  playerId: string | null;
  trackId: SkillWorkoutTrackId;
  progressPct: number; // 0..100
  sessionsCompleted: number;
  lastWorkoutDate: string | null;
}

export interface MentorPairing {
  slotIndex: 0 | 1 | 2;
  mentorId: string | null;
  menteeId: string | null;
  inheritedBadgeId: BadgeId | null;
  inheritanceProgressPct: number; // 0..100
  synergyBonusPct: number; // 10..20
  completedCount: number;
}

export interface CampUpgradeRecord {
  id: string;
  date: string;
  playerName: string;
  detail: string;
  kind: 'skill' | 'mentor';
}

export interface TrainingCampLabState {
  workoutSlots: SkillWorkoutSlot[];
  mentorPairings: MentorPairing[];
  drillCredits: number; // Interactive drill sessions available (refreshed on sim / camp)
  completedUpgrades: CampUpgradeRecord[];
  lastCreditRefreshDate: string;
}

export interface StartingLineupChemistryReport {
  starters: {
    playerId: string;
    name: string;
    pos: string;
    ovr: number;
    age: number;
    threePt: number;
    perimeterDef: number;
    synergyTag: string;
  }[];
  chemistryScore: number; // 45..100
  netRtgBonus: number; // -1.2 .. +4.8
  spacingScore: number; // 0..100
  defenseScore: number; // 0..100
  playmakingScore: number; // 0..100
  activeMentorLinks: number;
  synergyHighlights: string[];
}

const TIER_ORDER: BadgeTier[] = ['bronze', 'silver', 'gold', 'hof'];

export function getSubRatingLabel(key: keyof PlayerSubRatings): string {
  return SUB_RATING_FIELDS.find((f) => f.key === key)?.label ?? key;
}

export function getNextBadgeTier(current: BadgeTier | null, allowHof = false): BadgeTier | null {
  if (!current) return 'bronze';
  const idx = TIER_ORDER.indexOf(current);
  const maxIdx = allowHof ? 3 : 2;
  if (idx < 0 || idx >= maxIdx) return null;
  return TIER_ORDER[idx + 1];
}

export function pickBestInheritedBadge(mentor: Player, mentee: Player): BadgeId {
  const mProf = ensurePlayer2KProfile(mentor);
  const yProf = ensurePlayer2KProfile(mentee);
  const menteeTierMap = new Map<BadgeId, number>(
    yProf.badges.map((b) => [b.id, BADGE_TIER_META[b.tier].rank])
  );

  // Prefer mentor's highest-tier badge that mentee either lacks or has at a lower tier
  const rankedMentorBadges = [...mProf.badges].sort(
    (a, b) => BADGE_TIER_META[b.tier].rank - BADGE_TIER_META[a.tier].rank
  );
  for (const mb of rankedMentorBadges) {
    const mRank = BADGE_TIER_META[mb.tier].rank;
    const yRank = menteeTierMap.get(mb.id) ?? 0;
    if (mRank >= 2 && yRank < mRank) {
      return mb.id;
    }
  }
  return rankedMentorBadges[0]?.id ?? 'set_shot_specialist';
}

export function createInitialTrainingCampLabState(
  team: Team,
  currentDate: string
): TrainingCampLabState {
  const activePlayers = team.players.filter((p) => !p.gLeagueAssigned);
  const youngsters = [...activePlayers]
    .sort((a, b) => a.age - b.age || b.ovr - a.ovr)
    .slice(0, 6);

  const defaultTracks: SkillWorkoutTrackId[] = [
    'perimeter_shooting',
    'lockdown_defense',
    'playmaking_craft',
  ];

  const workoutSlots: SkillWorkoutSlot[] = [0, 1, 2].map((idx) => {
    const cand = youngsters[idx] ?? null;
    let track = defaultTracks[idx];
    if (cand) {
      if (cand.pos.includes('C')) track = 'paint_anchor';
      else if (cand.pos.includes('PF')) track = 'two_way_athletics';
      else if (cand.pos.includes('PG')) track = 'playmaking_craft';
      else if (cand.pos.includes('SF')) track = 'lockdown_defense';
      else track = 'perimeter_shooting';
    }
    return {
      slotIndex: idx as 0 | 1 | 2,
      playerId: cand?.id ?? null,
      trackId: track,
      progressPct: cand ? 66 - idx * 12 : 0, // Start mid-camp so user can see imminent breakthrough!
      sessionsCompleted: 0,
      lastWorkoutDate: cand ? currentDate : null,
    };
  });

  // Auto-create up to 3 realistic Veteran -> Youngster 1:1 mentor pairings
  const veterans = [...activePlayers]
    .filter((p) => p.age >= 27 || p.ovr >= 82)
    .sort((a, b) => b.ovr - a.ovr || b.age - a.age);
  const mentees = [...activePlayers]
    .filter((p) => p.age <= 25)
    .sort((a, b) => a.age - b.age || b.ovr - a.ovr);

  const usedMentors = new Set<string>();
  const usedMentees = new Set<string>();
  const mentorPairings: MentorPairing[] = [0, 1, 2].map((idx) => {
    const mentor = veterans.find((v) => !usedMentors.has(v.id)) ?? null;
    const mentee =
      mentees.find((m) => m.id !== mentor?.id && !usedMentees.has(m.id)) ?? null;
    if (mentor && mentee) {
      usedMentors.add(mentor.id);
      usedMentees.add(mentee.id);
      const badgeId = pickBestInheritedBadge(mentor, mentee);
      const synergy = Math.min(20, 11 + Math.max(0, Math.round((mentor.ovr - 78) * 0.5)));
      return {
        slotIndex: idx as 0 | 1 | 2,
        mentorId: mentor.id,
        menteeId: mentee.id,
        inheritedBadgeId: badgeId,
        inheritanceProgressPct: 58 - idx * 10,
        synergyBonusPct: synergy,
        completedCount: 0,
      };
    }
    return {
      slotIndex: idx as 0 | 1 | 2,
      mentorId: null,
      menteeId: null,
      inheritedBadgeId: null,
      inheritanceProgressPct: 0,
      synergyBonusPct: 12,
      completedCount: 0,
    };
  });

  return {
    workoutSlots,
    mentorPairings,
    drillCredits: 6,
    completedUpgrades: [],
    lastCreditRefreshDate: currentDate,
  };
}

/**
 * Computes real 5-man starting lineup chemistry & NetRtg bonus fed into matchEngine.ts
 */
export function computeStartingLineupChemistry(
  team: Team,
  labState?: TrainingCampLabState | null
): StartingLineupChemistryReport {
  const pool = team.players.filter((p) => !p.gLeagueAssigned && !p.injury);
  const activePool = pool.length >= 5 ? pool : team.players;

  // Pick realistic 5-man starting unit respecting team.starterIds or top OVR
  const starterSet = new Set(team.starterIds ?? []);
  const sorted = [...activePool].sort((a, b) => {
    const aStart = starterSet.has(a.id) ? 1 : 0;
    const bStart = starterSet.has(b.id) ? 1 : 0;
    if (aStart !== bStart) return bStart - aStart;
    return b.ovr - a.ovr;
  });
  const top5 = sorted.slice(0, 5);

  let threeSum = 0;
  let defSum = 0;
  let playSum = 0;
  let shootingBadges = 0;
  let defenseBadges = 0;
  let playBadges = 0;

  const starterCards = top5.map((p) => {
    const prof = ensurePlayer2KProfile(p);
    const tp = prof.subRatings.threePoint;
    const pdef = Math.round((prof.subRatings.perimeterDef + prof.subRatings.interiorDef) / 2);
    const play = Math.round((prof.subRatings.passAccuracy + prof.subRatings.ballHandle) / 2);
    threeSum += tp;
    defSum += pdef;
    playSum += play;

    for (const b of prof.badges) {
      const cat = BADGE_CATALOG[b.id]?.category;
      const pts = BADGE_TIER_META[b.tier].rank;
      if (cat === 'shooting') shootingBadges += pts;
      if (cat === 'defense') defenseBadges += pts;
      if (cat === 'playmaking') playBadges += pts;
    }

    const synergyTag =
      tp >= 84
        ? '스페이싱 +3'
        : pdef >= 82
          ? '수비 로테이션 +3'
          : play >= 82
            ? '오펜스 허브 +3'
            : '밸런스 링크 +2';

    return {
      playerId: p.id,
      name: p.name,
      pos: p.pos,
      ovr: p.ovr,
      age: p.age,
      threePt: tp,
      perimeterDef: prof.subRatings.perimeterDef,
      synergyTag,
    };
  });

  const count = Math.max(1, top5.length);
  const spacingScore = Math.min(100, Math.round(threeSum / count + shootingBadges * 0.7));
  const defenseScore = Math.min(100, Math.round(defSum / count + defenseBadges * 0.7));
  const playmakingScore = Math.min(100, Math.round(playSum / count + playBadges * 0.7));

  const activeMentorLinks = (labState?.mentorPairings ?? []).filter(
    (mp) => Boolean(mp.mentorId && mp.menteeId)
  ).length;
  const completedDrills = (labState?.completedUpgrades ?? []).length;
  const lockerChem = team.chemistry ?? 76;

  const rawChem =
    spacingScore * 0.28 +
    defenseScore * 0.28 +
    playmakingScore * 0.22 +
    lockerChem * 0.22 +
    activeMentorLinks * 2.4 +
    Math.min(6, completedDrills * 1.5);

  const chemistryScore = Math.max(48, Math.min(99, Math.round(rawChem)));
  const netRtgBonus = Number(
    Math.max(-1.2, Math.min(4.8, (chemistryScore - 68) * 0.16)).toFixed(1)
  );

  const synergyHighlights: string[] = [];
  if (spacingScore >= 82) synergyHighlights.push(`스페이싱 +${Math.min(5, Math.round((spacingScore - 74) / 4))}`);
  if (defenseScore >= 80) synergyHighlights.push(`수비 로테이션 +${Math.min(5, Math.round((defenseScore - 72) / 4))}`);
  if (playmakingScore >= 80) synergyHighlights.push(`볼무브먼트 +${Math.min(4, Math.round((playmakingScore - 72) / 5))}`);
  if (activeMentorLinks > 0) synergyHighlights.push(`멘토링 링크 ${activeMentorLinks}쌍 (+${(activeMentorLinks * 0.4).toFixed(1)} NetRtg)`);
  if (synergyHighlights.length === 0) synergyHighlights.push('라인업 호흡 구축 중');

  return {
    starters: starterCards,
    chemistryScore,
    netRtgBonus,
    spacingScore,
    defenseScore,
    playmakingScore,
    activeMentorLinks,
    synergyHighlights,
  };
}

function applyBadgeUpgradeToPlayer(
  player: Player,
  badgeId: BadgeId,
  allowHof = false
): { upgraded: boolean; prevTier: BadgeTier | null; nextTier: BadgeTier | null } {
  const prof = ensurePlayer2KProfile(player);
  const existing = prof.badges.find((b) => b.id === badgeId) ?? null;
  const nextTier = getNextBadgeTier(existing?.tier ?? null, allowHof);
  if (!nextTier) {
    return { upgraded: false, prevTier: existing?.tier ?? null, nextTier: null };
  }

  const nextBadges = existing
    ? prof.badges.map((b) => (b.id === badgeId ? { ...b, tier: nextTier } : b))
    : [...prof.badges, { id: badgeId, tier: nextTier }];

  player.badges = nextBadges;
  return { upgraded: true, prevTier: existing?.tier ?? null, nextTier };
}

function recalculatePlayerAfterSubRatingChange(player: Player): void {
  const prof = ensurePlayer2KProfile(player);
  player.subRatings = prof.subRatings;
  player.ratings = aggregateMasterRatings(prof.subRatings);
  const brk = computeOvrBreakdown(prof.subRatings, player.badges ?? prof.badges, player.pos);
  player.ovr = Math.max(player.ovr, brk.totalOvr);
}

/**
 * Runs an intensive 2K Skill & Badge Workout session on a specific slot.
 * When progress reaches 100%, permanently upgrades the player's 2K subRatings & target Badge!
 */
export function runSkillWorkoutSession(params: {
  state: TrainingCampLabState;
  team: Team;
  slotIndex: 0 | 1 | 2;
  currentDate: string;
  trainingFacilityLevel?: number;
  freeProgressMode?: boolean;
}): {
  state: TrainingCampLabState;
  team: Team;
  breakthrough: boolean;
  message: string;
} {
  const { state, slotIndex, currentDate, trainingFacilityLevel = 2, freeProgressMode = false } = params;
  const nextTeam = structuredClone(params.team);
  const nextState = structuredClone(state);
  const slot = nextState.workoutSlots.find((s) => s.slotIndex === slotIndex);

  if (!slot || !slot.playerId) {
    return {
      state: nextState,
      team: nextTeam,
      breakthrough: false,
      message: '해당 훈련 슬롯에 배정된 선수가 없습니다.',
    };
  }
  if (!freeProgressMode && nextState.drillCredits <= 0) {
    return {
      state: nextState,
      team: nextTeam,
      breakthrough: false,
      message: '이번 주 집중 워크아웃 크레딧을 모두 사용했습니다. 일정을 진행하면 자동 충전됩니다.',
    };
  }

  const player = nextTeam.players.find((p) => p.id === slot.playerId);
  if (!player) {
    return { state: nextState, team: nextTeam, breakthrough: false, message: '선수를 찾을 수 없습니다.' };
  }

  const track = SKILL_WORKOUT_TRACKS[slot.trackId];
  const staffSyn = computeTeamStaffSynergy(nextTeam);
  const youthMult = player.age <= 22 ? 1.25 : player.age <= 26 ? 1.08 : 0.9;
  const gain = Math.round((36 + staffSyn.devBonus * 2 + trainingFacilityLevel * 3) * youthMult);

  if (!freeProgressMode) {
    nextState.drillCredits = Math.max(0, nextState.drillCredits - 1);
  }
  slot.progressPct += gain;
  slot.lastWorkoutDate = currentDate;

  let breakthrough = false;
  let message = `${player.name} [${track.shortLabel}] 집중 워크아웃 완료 (${Math.min(100, slot.progressPct)}%)`;

  if (slot.progressPct >= 100) {
    breakthrough = true;
    slot.progressPct = Math.max(0, slot.progressPct - 100);
    slot.sessionsCompleted += 1;

    const prof = ensurePlayer2KProfile(player);
    const prevPrimary = prof.subRatings[track.primarySubAttr];
    const prevSecondary = prof.subRatings[track.secondarySubAttr];
    prof.subRatings[track.primarySubAttr] = Math.min(99, prevPrimary + track.primaryDelta);
    prof.subRatings[track.secondarySubAttr] = Math.min(99, prevSecondary + track.secondaryDelta);
    player.subRatings = prof.subRatings;

    const allowHof = prof.subRatings[track.primarySubAttr] >= 92;
    const badgeRes = applyBadgeUpgradeToPlayer(player, track.targetBadgeId, allowHof);
    recalculatePlayerAfterSubRatingChange(player);

    const pLabel = getSubRatingLabel(track.primarySubAttr);
    const sLabel = getSubRatingLabel(track.secondarySubAttr);
    const badgeName = BADGE_CATALOG[track.targetBadgeId].name;
    const badgeSummary =
      badgeRes.upgraded && badgeRes.nextTier
        ? ` · 뱃지 [${badgeName} ${BADGE_TIER_META[badgeRes.nextTier].label}] 승급!`
        : '';

    const detail = `${pLabel} ${prevPrimary}→${prof.subRatings[track.primarySubAttr]}, ${sLabel} ${prevSecondary}→${prof.subRatings[track.secondarySubAttr]}${badgeSummary}`;
    nextState.completedUpgrades = [
      {
        id: `camp-skill-${Date.now()}-${slotIndex}`,
        date: currentDate,
        playerName: player.name,
        detail,
        kind: 'skill' as const,
      },
      ...nextState.completedUpgrades,
    ].slice(0, 15);

    message = `🔥 [2K 스킬 돌파!] ${player.name} — ${detail} (현재 OVR ${player.ovr})`;
  }

  nextTeam.teamOvr = computeTeamOvr(nextTeam.players);
  const chem = computeStartingLineupChemistry(nextTeam, nextState);
  nextTeam.campChemistryNetRtgBonus = chem.netRtgBonus;

  return { state: nextState, team: nextTeam, breakthrough, message };
}

/**
 * Runs a 1:1 Veteran-Rookie Mentoring session.
 * At 100% inheritance progress, transfers/upgrades the mentor's signature 2K badge to the mentee
 * and boosts locker-room & starting lineup chemistry!
 */
export function runMentoringSession(params: {
  state: TrainingCampLabState;
  team: Team;
  slotIndex: 0 | 1 | 2;
  currentDate: string;
  freeProgressMode?: boolean;
}): {
  state: TrainingCampLabState;
  team: Team;
  inherited: boolean;
  message: string;
} {
  const { state, slotIndex, currentDate, freeProgressMode = false } = params;
  const nextTeam = structuredClone(params.team);
  const nextState = structuredClone(state);
  const pair = nextState.mentorPairings.find((m) => m.slotIndex === slotIndex);

  if (!pair || !pair.mentorId || !pair.menteeId) {
    return {
      state: nextState,
      team: nextTeam,
      inherited: false,
      message: '멘토와 멘티 선수를 먼저 지정해주세요.',
    };
  }
  if (!freeProgressMode && nextState.drillCredits <= 0) {
    return {
      state: nextState,
      team: nextTeam,
      inherited: false,
      message: '이번 주 워크아웃 크레딧을 모두 사용했습니다. 일정을 진행하면 자동 충전됩니다.',
    };
  }

  const mentor = nextTeam.players.find((p) => p.id === pair.mentorId);
  const mentee = nextTeam.players.find((p) => p.id === pair.menteeId);
  if (!mentor || !mentee) {
    return { state: nextState, team: nextTeam, inherited: false, message: '멘토링 대상을 찾을 수 없습니다.' };
  }

  const targetBadgeId = pair.inheritedBadgeId ?? pickBestInheritedBadge(mentor, mentee);
  pair.inheritedBadgeId = targetBadgeId;

  if (!freeProgressMode) {
    nextState.drillCredits = Math.max(0, nextState.drillCredits - 1);
  }
  const gain = Math.round(34 + pair.synergyBonusPct * 0.7);
  pair.inheritanceProgressPct += gain;

  let inherited = false;
  let message = `🤝 ${mentor.name} → ${mentee.name} 멘토링 세션 완료 (전수율 ${Math.min(100, pair.inheritanceProgressPct)}%)`;

  if (pair.inheritanceProgressPct >= 100) {
    inherited = true;
    pair.inheritanceProgressPct = Math.max(0, pair.inheritanceProgressPct - 100);
    pair.completedCount += 1;

    const badgeRes = applyBadgeUpgradeToPlayer(mentee, targetBadgeId, false);
    const mProf = ensurePlayer2KProfile(mentee);
    mProf.subRatings.shotIQ = Math.min(99, mProf.subRatings.shotIQ + 2);
    mProf.subRatings.helpDefIQ = Math.min(99, mProf.subRatings.helpDefIQ + 2);
    mentee.subRatings = mProf.subRatings;
    recalculatePlayerAfterSubRatingChange(mentee);

    nextTeam.chemistry = Math.min(100, (nextTeam.chemistry ?? 75) + 2);

    const badgeName = BADGE_CATALOG[targetBadgeId].name;
    const tierLabel = badgeRes.nextTier ? BADGE_TIER_META[badgeRes.nextTier].label : '마스터';
    const detail = `${mentor.name} 전수 → [${badgeName} ${tierLabel}] 획득 + 슛/수비 IQ +2 · 팀 케미스트리 +2`;

    nextState.completedUpgrades = [
      {
        id: `camp-mentor-${Date.now()}-${slotIndex}`,
        date: currentDate,
        playerName: mentee.name,
        detail,
        kind: 'mentor' as const,
      },
      ...nextState.completedUpgrades,
    ].slice(0, 15);

    // Pick next badge for ongoing mentoring
    pair.inheritedBadgeId = pickBestInheritedBadge(mentor, mentee);
    message = `✨ [베테랑 뱃지 전수 완료!] ${mentee.name} — ${detail}`;
  }

  nextTeam.teamOvr = computeTeamOvr(nextTeam.players);
  const chem = computeStartingLineupChemistry(nextTeam, nextState);
  nextTeam.campChemistryNetRtgBonus = chem.netRtgBonus;

  return { state: nextState, team: nextTeam, inherited, message };
}

/**
 * Passive progression during calendar simulation: refills drill credits weekly and keeps team chemistry bonus synced.
 */
export function advanceTrainingCampLabOnSim(params: {
  state: TrainingCampLabState | null;
  team: Team;
  currentDate: string;
}): { state: TrainingCampLabState; team: Team } {
  const base = params.state ?? createInitialTrainingCampLabState(params.team, params.currentDate);
  const nextTeam = structuredClone(params.team);
  const nextState = structuredClone(base);

  const days = Math.max(
    0,
    Math.round(
      (new Date(params.currentDate).getTime() - new Date(base.lastCreditRefreshDate).getTime()) /
        86_400_000
    )
  );
  if (days >= 7) {
    const weeks = Math.floor(days / 7);
    nextState.drillCredits = Math.min(6, nextState.drillCredits + weeks * 3);
    nextState.lastCreditRefreshDate = params.currentDate;
  }

  const chem = computeStartingLineupChemistry(nextTeam, nextState);
  nextTeam.campChemistryNetRtgBonus = chem.netRtgBonus;
  return { state: nextState, team: nextTeam };
}
