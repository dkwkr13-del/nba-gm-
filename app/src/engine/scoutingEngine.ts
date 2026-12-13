import { getCombineMeasurables } from './draftCombine';
export { getCombineMeasurables } from './draftCombine';
import { advanceShowcase, randomFor } from './draftClass';
import { advanceWorld, eligibleClass } from './prospectWorld';
import {
  CLUB_CAP,
  WORKOUT_CAP,
  TRIP_BUDGET,
  TRIP_COST,
  combineBoard,
  gradeBoard,
  observe,
  profileOf,
  publicRank,
  workoutSession,
  focusNames,
  medicalNames,
  scoutZone,
} from './draftIntel';
import { projectedSlots } from './draftOrder';
import { planClubVisits, archiveClass } from './draftSelection';
import type { WorkoutFocus, InterviewTopic } from '../types/game';
import type {
  ActivityLog,
  DraftProspect,
  InboxMessage,
  OffseasonState,
  Player,
  PlayerRatings,
  PlayoffState,
  ProspectScoutReport,
  RookieCeilingProfile,
  ScoutingState,
  ScoutRegion,
  ScoutStaffMember,
  SkillGrade,
  Team,
} from '../types/game';
import { addDaysIso } from '../utils/format';

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function detectProspectRegion(origin: string): ScoutRegion {
  const parts = origin.split('→');
  const activeSide = parts[parts.length - 1].trim();
  const ncaaRx =
    /(duke|kentucky|kansas|arizona|maryland|arkansas|alabama|michigan|indiana|georgetown|louisville|uconn|ucla|unc|gonzaga|baylor|houston|texas|florida|villanova|stanford|freshman|ncaa)/i;
  if (ncaaRx.test(activeSide)) return 'domestic';
  const intlRx =
    /(해외|프랑스|스페인|세르비아|독일|말리|호주|유럽|아시아|아프리카|남미|이탈리아|그리스|리투아니아|브라질|캐나다|중국|일본|아르헨티나|overseas|europe|nbl|barcelona|bayern|partizan|nanterre|crvena|bourg|real madrid|international)/i;
  if (intlRx.test(origin)) return 'international';
  return 'domestic';
}

export function ratingToSkillGrade(v: number): SkillGrade {
  if (v >= 85) return 'S';
  if (v >= 78) return 'A';
  if (v >= 72) return 'B';
  if (v >= 65) return 'C';
  return 'D';
}

export function mediaTierFromRank(rank: number, id: string): string {
  // Media consensus has small noise so it isn't 100% identical to true talent
  const jitter = (hashString(id) % 5) - 2; // -2..+2
  const effRank = Math.max(1, rank + jitter);
  if (effRank <= 3) return '전체 1~3순위 최상위 유력';
  if (effRank <= 7) return '로터리 상위권 (Top 7 예상)';
  if (effRank <= 14) return '로터리 지명권 (8~14순위 예상)';
  if (effRank <= 22) return '1라운드 중반 예상';
  if (effRank <= 32) return '1라운드 후반 ~ 2라운드 초';
  if (effRank <= 55) return '2라운드 지명권 예상';
  return '2라운드 후반 / 투웨이 후보';
}

function buildMediaBlurb(prospect: DraftProspect): string {
  const cleanSummary = prospect.summary.replace(/\[|\]/g, '').trim();
  if (prospect.rank <= 5) {
    return `주요 드래프트 매체들이 최상위권 지명을 예측하는 화제의 유망주입니다. 공개 영상 기준 '${cleanSummary}' 특징이 돋보이나, NBA 수준 검증을 위해 현장 스카우팅이 필요합니다.`;
  }
  if (prospect.rank <= 14) {
    return `로터리 픽 후보군으로 거론되며 '${cleanSummary}' 스타일로 평가받습니다. 실제 슈팅 일관성과 수비 BQ는 현장 관찰 전까지 불확실합니다.`;
  }
  if (prospect.rank <= 30) {
    return `1라운드 중후반 롤플레이어·잠재력 픽으로 분류됩니다. 공개된 특징은 '${cleanSummary}'이며 스카우트 파견 시 숨은 스틸 여부를 판별할 수 있습니다.`;
  }
  return `언론 노출이 적은 중하위권 유망주입니다. '${cleanSummary}' 성향이 보고되었으며 직접 스카우팅해야 실제 천장을 가늠할 수 있습니다.`;
}

export function formatCeilingEstimate(potential: number, narrow: boolean): string {
  if (narrow) {
    if (potential >= 94) return '프랜차이즈 슈퍼스타 (All-NBA 1st급)';
    if (potential >= 90) return '올-NBA 컨텐더급 에이스';
    if (potential >= 86) return '멀티 올스타급 핵심 코어';
    if (potential >= 82) return '플레이오프 팀 확고한 주전';
    if (potential >= 78) return '견실한 주전 · 핵심 식스맨';
    return '안정적 로테이션 · 스페셜리스트';
  }
  if (potential >= 92) return '올스타급 ~ 프랜차이즈 슈퍼스타';
  if (potential >= 87) return '상위 주전 ~ 올스타 코어';
  if (potential >= 82) return '안정적 주전 ~ 올스타 다크호스';
  if (potential >= 77) return '핵심 로테이션 ~ 주전급';
  return '벤치 로테이션 ~ 육성 롤플레이어';
}

function formatFloorEstimate(ovr: number, potential: number): string {
  const base = ovr * 0.65 + potential * 0.35;
  if (base >= 85) return '상위 주전급 전망';
  if (base >= 80) return '안정적 NBA 주전 · 6맨';
  if (base >= 75) return '견실한 로테이션 자원';
  return 'G리그 · 투웨이 적응 리스크 존재';
}

function formatReadiness(ovr: number): string {
  if (ovr >= 81) return 'NBA 즉시 주전 투입 가능';
  if (ovr >= 77) return '개막전 로테이션 즉시 합류';
  if (ovr >= 73) return '벤치 적응 후 로테이션 진입';
  return 'G리그 병행 · 장기 육성 필요';
}

function formatRoleProjection(prospect: DraftProspect): string {
  const { ovr, potential, ratings } = prospect;
  if (potential >= 92 && ovr >= 79) return '프랜차이즈 1옵션 코어 후보';
  if (potential >= 88 && ratings.def >= 80 && ratings.off >= 78) return '공수겸장 올스타 투웨이 코어';
  if (ratings.sht >= 82 && ratings.def >= 77) return '현대 NBA 핵심 3&D 주전 윙';
  if (ratings.ply >= 81) return '팀 공격을 조율할 메인 핸들러';
  if (ratings.def >= 83 && prospect.pos.includes('C')) return '수비 앵커 · 림 프로텍터 빅맨';
  if (potential - ovr >= 12) return '하이 업사이드 장기 육성 프로젝트';
  if (ovr >= 78) return '즉시 전력감 주전 · 핵심 로테이션';
  return '팀 에너지 보강 롤플레이어';
}

const RATING_STRENGTH_TEXT: Record<keyof PlayerRatings, { high: string; low: string }> = {
  off: {
    high: '림 어택과 다양한 득점 루트 창출 능력',
    low: '하프코트 자체 득점 창출(셀프 크리에이션) 보완 필요',
  },
  def: {
    high: 'NBA 레벨 대인 수비력과 다중 포지션 스위치 대응',
    low: '수비 로테이션 집중력 및 온볼 수비 보완 필요',
  },
  sht: { high: '안정적인 캐치앤슛 및 외곽 스페이싱 위협', low: '외곽 3점 슛 릴리즈와 일관성 개선 필요' },
  ply: { high: '넓은 시야와 픽앤롤 패스 전개 능력', low: '압박 수비 시 턴오버 관리 및 패스 판단 미숙' },
  ath: {
    high: '폭발적인 첫 스텝과 NBA 최상위권 운동능력',
    low: 'NBA 피지컬 대응을 위한 근력·민첩성 보강 필요',
  },
  iq: { high: '뛰어난 경기 이해도와 오프볼 움직임(높은 BQ)', low: '경기 템포 조절 및 샷 셀렉션 성숙도 필요' },
};

function buildStrengthsAndWeaknesses(ratings: PlayerRatings): { strengths: string[]; weaknesses: string[] } {
  const entries = (Object.entries(ratings) as [keyof PlayerRatings, number][]).sort((a, b) => b[1] - a[1]);
  const strengths = entries.slice(0, 3).map(([k]) => RATING_STRENGTH_TEXT[k].high);
  const weaknesses = entries.slice(-2).map(([k]) => RATING_STRENGTH_TEXT[k].low);
  return { strengths, weaknesses };
}

function evaluateStealOrBust(prospect: DraftProspect): { note: string; tone: 'steal' | 'bust' | 'accurate' } {
  const expectedPot = Math.max(76, 94 - (prospect.rank - 1) * 0.25);
  const diff = prospect.potential - expectedPot;
  if (diff >= 4.2 || (prospect.rank >= 15 && prospect.potential >= 87)) {
    return {
      note: '🔥 매체 모의 드래프트 대비 크게 저평가된 숨은 스틸(Steal) 후보입니다!',
      tone: 'steal',
    };
  }
  if (diff <= -4.2 || (prospect.rank <= 10 && prospect.potential <= 83)) {
    return {
      note: '⚠️ 매체 화제성 대비 실질 천장이 낮아 상위 지명 시 버스트(Bust) 리스크가 있습니다.',
      tone: 'bust',
    };
  }
  return {
    note: '현장 관찰 결과 대중 매체 컨센서스 티어와 대체로 일치하는 전력입니다.',
    tone: 'accurate',
  };
}

function buildNbaComparison(prospect: DraftProspect): string {
  const { pos, ratings, potential } = prospect;
  const starTier = potential >= 89;
  if (pos.includes('PG')) {
    if (ratings.ply >= 82 && ratings.sht >= 80)
      return starTier ? '타이리스 할리버튼 / 대리우스 갈랜드 유형' : '마이크 콘리 / 앤드류 넴바드 유형';
    if (ratings.ath >= 84)
      return starTier ? '자 모란트 / 디애런 팍스 유형' : '제이든 아이비 / 콜린 섹스턴 유형';
    return starTier ? '제일런 브런슨 / 쉐이 길저스-알렉산더 유형' : '데릭 화이트 / 말콤 브로그던 유형';
  }
  if (pos.includes('C')) {
    if (ratings.sht >= 78 && ratings.def >= 80)
      return starTier ? '쳇 홈그렌 / 자렌 잭슨 주니어 유형' : '마일스 터너 / 나즈 리드 유형';
    if (ratings.ply >= 79)
      return starTier ? '알페렌 센군 / 도만타스 사보니스 유형' : '아이제아 하르텐슈타인 유형';
    return starTier ? '에반 모블리 / 뱀 아데바요 유형' : '데릭 라이블리 / 니콜라스 클랙스턴 유형';
  }
  if (pos.includes('PF')) {
    if (ratings.sht >= 79 && ratings.off >= 80)
      return starTier ? '파올로 반케로 / 제이슨 테이텀 유형' : '키건 머레이 / 트레이 머피 유형';
    return starTier ? '스카티 반스 / 파스칼 시아캄 유형' : '애런 고든 / 제일런 존슨 유형';
  }
  // SG / SF Wings
  if (ratings.off >= 81 && ratings.sht >= 80)
    return starTier ? '앤서니 에드워즈 / 폴 조지 유형' : '데스먼드 베인 / 타일러 히로 유형';
  if (ratings.def >= 81)
    return starTier ? '제일런 브라운 / OG 아누노비 유형' : '허브 존스 / 제이든 맥대니얼스 유형';
  return starTier ? '프란츠 바그너 / 브랜든 잉그램 유형' : '조쉬 하트 / 켈리 우브레 유형';
}

function evaluateTacticalFit(prospect: DraftProspect, userTeam: Team): { pct: number; note: string } {
  const tac = userTeam.tactics ?? { offense: 'balanced', defense: 'man', pace: 'normal' };
  const r = prospect.ratings;
  let score = 74;
  const reasons: string[] = [];

  if (tac.offense === 'pace_space') {
    score += (r.sht - 72) * 0.75 + (r.ath - 74) * 0.45;
    if (r.sht >= 79) reasons.push('스페이싱 3점 전술과 높은 시너지');
  } else if (tac.offense === 'motion') {
    score += (r.ply - 72) * 0.65 + (r.iq - 72) * 0.65;
    if (r.iq >= 78) reasons.push('모션 패스 게임 이해도 우수');
  } else if (tac.offense === 'paint_attack') {
    score += (r.off - 73) * 0.65 + (r.ath - 73) * 0.65;
    if (r.ath >= 80) reasons.push('페인트존 돌파·마무리 전술 최적');
  } else {
    score += (r.off + r.def - 146) * 0.35;
  }

  if (tac.defense === 'switch_all') {
    score += (r.def - 73) * 0.55 + (r.ath - 74) * 0.35;
    if (r.def >= 79) reasons.push('스위치 디펜스 즉시 적응 가능');
  } else if (tac.defense === 'press') {
    score += (r.ath - 74) * 0.5 + (r.def - 73) * 0.4;
  } else if (tac.defense === 'drop' && prospect.pos.includes('C')) {
    score += (r.def - 72) * 0.65;
    reasons.push('드롭 커버리지 림 프로텍션 적합');
  }

  const pct = Math.max(62, Math.min(98, Math.round(score)));
  const note =
    reasons.length > 0
      ? `${userTeam.coach.name} 감독 시스템 기준: ${reasons.join(', ')}`
      : pct >= 82
        ? `${userTeam.coach.name} 감독의 전술 체계에 매끄럽게 녹아들 자원입니다.`
        : `팀 전술 스타일에 맞추기 위해 초기 역할 조정이 다소 필요합니다.`;

  return { pct, note };
}

function buildWorkEthicGrade(prospect: DraftProspect): string {
  const h = profileOf(prospect).hidden.work * 100;
  const iqBonus = (prospect.ratings.iq - 75) * 1.5;
  const val = h + iqBonus;
  if (val >= 82) return '최상급 (A+ · 체육관 벌레, 높은 성장 의지)';
  if (val >= 58) return '우수 (A · 코칭 피드백 수용력 뛰어남)';
  if (val >= 32) return '양호 (B+ · 안정적 프로 마인드)';
  return '보통 (B- · 동기부여 및 멘토링 관리 필요)';
}

export function createInitialScoutingState(
  prospects: DraftProspect[],
  draftYear: number,
  previous?: ScoutingState | null,
  completed?: OffseasonState | null
): ScoutingState {
  const staff: ScoutStaffMember[] = [
    {
      id: 'scout-dom-1',
      name: '마커스 힐',
      roleTitle: '국내 대학 수석 스카우트',
      region: 'domestic',
      specialty: 'NCAA 동부 · ACC / Big Ten 전담',
      assignedProspectId: null,
      startedDate: null,
      completeDate: null,
    },
    {
      id: 'scout-dom-2',
      name: '데이비드 박',
      roleTitle: '국내 대학·G리그 스카우트',
      region: 'domestic',
      specialty: 'NCAA 서부 · SEC / Big 12 전담',
      assignedProspectId: null,
      startedDate: null,
      completeDate: null,
    },
    {
      id: 'scout-intl-1',
      name: '루카스 노박',
      roleTitle: '해외·유럽 전담 스카우트',
      region: 'international',
      specialty: '유로리그 · 프랑스 · 스페인 · NBL 전담',
      assignedProspectId: null,
      startedDate: null,
      completeDate: null,
    },
  ];

  if (previous) {
    for (const s of staff) {
      const old = previous.staff.find((v) => v.id === s.id);
      if (old?.localVisits) s.localVisits = { ...old.localVisits };
      if (old)
        s.years = (old.years ?? (old.region === 'international' ? 5 : old.id === 'scout-dom-1' ? 4 : 2)) + 1;
    }
  }
  const archive = [...(previous?.archive ?? [])];
  if (completed?.selections.length) archive.unshift(archiveClass(completed));
  const reports: Record<string, ProspectScoutReport> = {};
  for (const p of prospects) {
    reports[p.id] = {
      prospectId: p.id,
      stage: 'media',
      region: detectProspectRegion(p.origin),
      mediaTier: mediaTierFromRank(p.rank, p.id),
      mediaBlurb: buildMediaBlurb(p),
      workoutStatus: 'none',
    };
  }

  return {
    draftYear,
    staff,
    combineCompleted: false,
    combineDate: `${draftYear}-05-12`,
    workoutsUsed: 0,
    workoutsMax: WORKOUT_CAP,
    archive,
    tripBudget: TRIP_BUDGET,
    tripSpent: 0,
    reports,
    bigBoardIds: [],
  };
}

function buildScoutedFields(
  prospect: DraftProspect,
  date: string,
  scoutName: string
): Partial<ProspectScoutReport> {
  const grades: Record<keyof PlayerRatings, SkillGrade> = {
    off: ratingToSkillGrade(prospect.ratings.off),
    def: ratingToSkillGrade(prospect.ratings.def),
    sht: ratingToSkillGrade(prospect.ratings.sht),
    ply: ratingToSkillGrade(prospect.ratings.ply),
    ath: ratingToSkillGrade(prospect.ratings.ath),
    iq: ratingToSkillGrade(prospect.ratings.iq),
  };
  const { strengths, weaknesses } = buildStrengthsAndWeaknesses(prospect.ratings);
  const risk = evaluateStealOrBust(prospect);

  return {
    stage: 'scouted',
    scoutedDate: date,
    scoutName,
    trueRoleProjection: formatRoleProjection(prospect),
    currentReadiness: formatReadiness(prospect.ovr),
    ceilingEstimate: formatCeilingEstimate(prospect.potential, false),
    floorEstimate: formatFloorEstimate(prospect.ovr, prospect.potential),
    grades,
    strengths,
    weaknesses,
    riskNote: risk.note,
    riskTone: risk.tone,
  };
}

export function getScoutTripDays(scoutRegion: ScoutRegion, prospectRegion: ScoutRegion): number {
  return scoutRegion === prospectRegion ? 8 : 13;
}

export const draftDay = (s: ScoutingState) => s.draftYear + '-06-25';

export function dispatchBlock(
  s: ScoutingState,
  scout: ScoutStaffMember,
  rep?: ProspectScoutReport,
  date?: string
) {
  if (!rep) return '이번 드래프트 대상 선수가 아닙니다.';
  if (s.staff.some((v) => v.itinerary?.includes(rep.prospectId))) return '연속 파견 명단에 있습니다.';
  if (scout.assignedProspectId) return '파견 중입니다.';
  if (
    date &&
    addDaysIso(date, rep.stage === 'media' ? getScoutTripDays(scout.region, rep.region) : 7) > draftDay(s)
  )
    return '지명 전 파견 기간 부족';
  if ((s.tripSpent ?? 0) + TRIP_COST > (s.tripBudget ?? TRIP_BUDGET)) return '파견 예산이 부족합니다.';
  if (rep.stage !== 'media' && (scout.repeatTrips ?? 0) >= 3) return '시즌 추가 관찰 3회를 모두 사용했습니다.';
  return '';
}

export function assignScoutToProspect(
  scouting: ScoutingState,
  scoutId: string,
  prospect: DraftProspect,
  currentDate: string
): { scouting: ScoutingState; days: number; error?: string } {
  const next = structuredClone(scouting);
  const scout = next.staff.find((s) => s.id === scoutId);
  if (!scout) return { scouting, days: 0, error: '유효하지 않은 스카우트입니다.' };
  if (scout.assignedProspectId) {
    return {
      scouting,
      days: 0,
      error: `${scout.name} 스카우트는 이미 ${scout.assignedProspectName ?? '다른 유망주'} 현장 관찰 중입니다.`,
    };
  }
  const alreadyAssigned = next.staff.find((s) => s.assignedProspectId === prospect.id);
  if (alreadyAssigned) {
    return {
      scouting,
      days: 0,
      error: `${alreadyAssigned.name} 스카우트가 이미 ${prospect.name} 선수를 관찰 중입니다.`,
    };
  }
  const rep = next.reports[prospect.id];
  const error = dispatchBlock(next, scout, rep, currentDate);
  if (error) return { scouting, days: 0, error };

  const pRegion = rep?.region ?? detectProspectRegion(prospect.origin);
  const followUp = rep.stage !== 'media';
  const days = followUp ? 7 : getScoutTripDays(scout.region, pRegion);
  scout.followUp = followUp;
  next.tripSpent = (next.tripSpent ?? 0) + TRIP_COST;
  if (followUp) scout.repeatTrips = (scout.repeatTrips ?? 0) + 1;
  scout.assignedProspectId = prospect.id;
  scout.assignedProspectName = prospect.name;
  scout.startedDate = currentDate;
  scout.completeDate = addDaysIso(currentDate, days);

  return { scouting: next, days };
}

// 첫 관찰만 연속으로 예약한다. 비용을 미리 배정해 중복 파견과 예산 초과를 막는다.
export const MAX_ITINERARY = 5;
export function planScoutingTrip(s: ScoutingState, scoutId: string, prospects: DraftProspect[], date: string) {
  const scout = s.staff.find((v) => v.id === scoutId);
  const cost = prospects.length * TRIP_COST;
  const fail = (error: string) => ({ scouting: s, error, days: 0 });
  if (!scout || scout.assignedProspectId) return fail('파견 가능한 스카우트를 선택하세요.');
  const ids = prospects.map((p) => p.id);
  if (!ids.length || ids.length > MAX_ITINERARY || new Set(ids).size !== ids.length)
    return fail('서로 다른 선수 1~5명을 선택하세요.');
  if ((s.tripSpent ?? 0) + cost > (s.tripBudget ?? TRIP_BUDGET)) return fail('남은 파견 예산이 부족합니다.');
  if (
    ids.some(
      (id) =>
        s.reports[id]?.stage !== 'media' ||
        s.staff.some((v) => v.assignedProspectId === id || v.itinerary?.includes(id))
    )
  )
    return fail('이미 관찰했거나 파견 명단에 있는 선수가 있습니다.');
  const result = assignScoutToProspect(s, scoutId, prospects[0], date);
  if (result.error) return result;
  result.scouting.staff.find((v) => v.id === scoutId)!.itinerary = ids.slice(1);
  result.scouting.tripSpent = (s.tripSpent ?? 0) + cost;
  const days = prospects.reduce((n, p) => n + getScoutTripDays(scout.region, s.reports[p.id].region), 0);
  if (addDaysIso(date, days) > draftDay(s)) return fail('지명 전에 관찰을 마칠 수 있도록 인원을 줄이세요.');
  return { ...result, days };
}

export function cancelScoutAssignment(scouting: ScoutingState, scoutId: string): ScoutingState {
  const next = structuredClone(scouting);
  const scout = next.staff.find((s) => s.id === scoutId);
  if (scout?.assignedProspectId) {
    // 취소 시 여비와 추가 파견 횟수는 반환한다.
    next.tripSpent = Math.max(0, (next.tripSpent ?? 0) - TRIP_COST * (1 + (scout.itinerary?.length ?? 0)));
    scout.itinerary = [];
    if (scout.followUp) scout.repeatTrips = Math.max(0, (scout.repeatTrips ?? 0) - 1);
    scout.followUp = false;
    scout.assignedProspectId = null;
    scout.assignedProspectName = undefined;
    scout.startedDate = null;
    scout.completeDate = null;
  }
  return next;
}

export function estimateUserProjectedPickSlot(
  userId: string,
  teams: Team[],
  offseason: OffseasonState | null,
  year = 2027,
  po?: PlayoffState | null
) {
  const slots = offseason?.pickSlots ?? projectedSlots(teams, year, po);
  return (
    slots.find((slot) => slot.ownerTeamId === userId && slot.pickNumber > (offseason?.currentPickIdx ?? 0))
      ?.pickNumber ?? 61
  );
}

export function workoutOpen(s: ScoutingState, date: string, postseason = false) {
  return date < draftDay(s) && (s.combineCompleted || postseason || date >= s.draftYear + '-04-12');
}

type ClubContext = { teams: Team[]; userTeamId: string | null; playoffs?: PlayoffState | null };
export function inviteProspectToPrivateWorkout(params: {
  scouting: ScoutingState;
  prospect: DraftProspect;
  currentDate: string;
  offseason: OffseasonState | null;
  focus: WorkoutFocus;
  topic?: InterviewTopic;
  postseason: boolean;
}) {
  const { scouting, prospect, currentDate, offseason, focus, postseason } = params;
  const rep = scouting.reports[prospect.id];
  const fail = (message: string) => ({ scouting, status: 'error' as const, message });
  if(!eligibleClass(scouting,[prospect]).length)return fail('이번 드래프트 참가 대상이 아닙니다.');
  if (offseason || !rep || !workoutOpen(scouting, currentDate, postseason))
    return fail('워크아웃 초청은 정규시즌 종료 후 로터리 추첨 전까지 가능합니다.');
  const back = rep.setbacks?.at(-1)?.returnOn;
  if (back && currentDate < back) return fail('현재 회복 중입니다. ' + back + ' 이후 초청할 수 있습니다.');
  if (rep.workoutStatus && rep.workoutStatus !== 'none') return fail('이미 초청한 선수입니다.');
  if (scouting.workoutsUsed >= scouting.workoutsMax) return fail('구단의 워크아웃 초청 한도가 찼습니다.');
  const next = structuredClone(scouting);
  const planned = addDaysIso(currentDate, 1 + Math.floor(randomFor(prospect, 'reply') * 3));
  const replyOn = planned > draftDay(scouting) ? draftDay(scouting) : planned;
  next.reports[prospect.id].workoutStatus = 'invited';
  next.reports[prospect.id].booking = { focus, topic: params.topic ?? 'role', invited: currentDate, replyOn };
  next.workoutsUsed++;
  return {
    scouting: next,
    status: 'invited' as const,
    message: prospect.name + ' 초청 · ' + focusNames[focus] + ' 집중 · ' + replyOn + ' 답변 예정',
  };
}

export function nextScoutDate(s: ScoutingState) {
  const staff = s.staff.flatMap((v) => (v.completeDate ? [v.completeDate] : []));
  const bookings = Object.values(s.reports).flatMap((rep) => {
    if (rep.workoutStatus === 'invited' && rep.booking) return [rep.booking.replyOn];
    if (rep.workoutStatus === 'scheduled' && rep.booking?.trainOn) return [rep.booking.trainOn];
    return [];
  });
  return [...staff, ...bookings].sort()[0];
}

function refreshReport(p: DraftProspect, rep: ProspectScoutReport, date: string) {
  const projection = gradeBoard(p, rep, date);
  const observed = {
    ...p,
    rank: projection.rank,
    ovr: projection.ovr,
    potential: projection.potential,
    ratings: projection.ratings,
  };
  const fields = buildScoutedFields(observed, rep.scoutedDate ?? date, rep.scoutName ?? '합동 평가');
  Object.assign(rep, fields);
  if (rep.workoutStatus === 'completed') {
    rep.stage = 'workout';
    rep.ceilingEstimate = formatCeilingEstimate(observed.potential, true);
  }
  return observed;
}

function finishWorkout(p: DraftProspect, rep: ProspectScoutReport, user: Team, date: string) {
  const session = workoutSession(p, date, rep.booking!.focus, rep.booking!.topic);
  rep.workoutStatus = 'completed';
  rep.workoutDate = date;
  rep.workout = session;
  const observed = refreshReport(p, rep, date);
  const fit = evaluateTacticalFit(observed, user);
  rep.tacticalFitPct = fit.pct;
  rep.tacticalFitNote = fit.note;
  rep.nbaComp = buildNbaComparison(observed);
  rep.workEthicGrade = buildWorkEthicGrade(p);
  rep.combineEarly = getCombineMeasurables(p);
  return [
    focusNames[session.focus] + ' 집중 훈련 · 전술 적합도 ' + fit.pct + '%',
    ...session.drills.map((drill) => drill.label + ' ' + drill.score + '/' + drill.attempts),
    '개별 면담 · ' + session.interview,
    '구단 메디컬 · ' + medicalNames[session.medical],
    fit.note,
    session.leaked ? '비공개 훈련 영상이 유출되어 타 구단도 드릴 정보를 확인했습니다.' : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function answerInvitation(
  p: DraftProspect,
  rep: ProspectScoutReport,
  rank: number,
  slot: number,
  clubs: number
) {
  if (clubs >= CLUB_CAP) return '이미 다른 6개 구단과 워크아웃 일정이 잡혔습니다.';
  if ((rank <= 5 && slot - rank > 8) || (rank <= 14 && slot - rank > 14 && randomFor(p, 'agent') < 0.6))
    return '에이전트가 예상 지명 구간에 가까운 구단의 초청만 받기로 했습니다.';
  if (rank <= 14 && randomFor(p, 'cold') < 0.08) {
    rep.cold = true;
    return '일정 조율 중 의견 차이가 생겼습니다. 지명 시 선수와 관계를 회복할 필요가 있습니다.';
  }
  if (rank > 14 && rank <= 30 && randomFor(p, 'rest') < 0.04) return '컨디션 관리로 훈련 일정을 취소했습니다.';
  return '';
}

export function advanceScoutingByDate(
  scouting: ScoutingState | null,
  prospects: DraftProspect[],
  currentDate: string,
  playoffStage: PlayoffState['stage'] | null,
  ctx?: ClubContext,
  flush = false
) {
  const inboxMessages: InboxMessage[] = [],
    logs: ActivityLog[] = [];
  let completedCount = 0,
    combineJustUnlocked = false;
  if (!scouting) return { scouting: null, inboxMessages, logs, completedCount, combineJustUnlocked };
  // 과거 시즌은 확정된 읽기 전용 기록이다. 매일 복사하지 않는다.
  const world = scouting.world;
  const s = structuredClone(world ? {...scouting, world:{...world, history:{}, seasons:[]}} : scouting);
  if(world && s.world){ s.world.history=world.history; s.world.seasons=world.seasons; }
  const user = ctx?.teams.find((t) => t.id === ctx.userTeamId);
  const send = (date: string, key: string, subject: string, body: string, name = '스카우팅 디렉터') => {
    const id = s.draftYear + '-' + key;
    logs.push({ id: 'log-' + id, date, type: 'system', message: subject });
    inboxMessages.push({
      id: 'msg-' + id,
      date,
      category: 'scouting',
      senderName: name,
      senderRole: '스카우팅팀',
      subject,
      body,
      read: false,
      requiresAction: false,
      quickLinkTab: 'draft',
      quickLinkLabel: '드래프트 센터',
    });
  };
  const slots =
    user && ctx && Object.values(s.reports).some((v) => v.workoutStatus === 'invited')
      ? estimateUserProjectedPickSlot(user.id, ctx.teams, null, s.draftYear, ctx.playoffs)
      : 61;
  const pool = new Map(prospects.map((p) => [p.id, p]));
  if(s.world)for(const a of Object.values(s.world.members))if(a.stage==='future')pool.set(a.player.id,a.player);
  const combineDue =
    !s.combineCompleted &&
    (currentDate >= s.combineDate ||
      flush ||
      playoffStage === 'cf' ||
      playoffStage === 'finals' ||
      playoffStage === 'complete');
  const combineDay = s.combineDate <= currentDate ? s.combineDate : currentDate;
  // 진행 버튼 한 번에 초청, 회신, 훈련 날짜가 지나도 날짜순으로 한 번씩 처리한다.
  const advance = (through: string) => {
    if(s.world){
      if(combineDue && !s.combineCompleted && through>combineDay)advance(combineDay);
      advanceWorld(s, prospects, through);
    } else advanceShowcase(s, prospects, through);
    // 일괄 진행과 일별 진행 모두 시즌 최종 공개 순위가 반영된 뒤에 초청 대상을 고른다.
    if (
      !s.aiWorkouts &&
      ctx &&
      user &&
      (through >= s.draftYear + '-04-10' || flush) &&
      (workoutOpen(s, through, !!playoffStage) || flush)
    ) {
      s.aiWorkouts = planClubVisits(
        eligibleClass(s,prospects),
        s,
        projectedSlots(ctx.teams, s.draftYear, ctx.playoffs),
        user.id
      );
    }
    if (combineDue && !s.combineCompleted && through >= combineDay) {
      combineBoard(s, eligibleClass(s,prospects));
      s.combineCompleted = true;
      combineJustUnlocked = true;
      send(
        combineDay,
        'combine',
        '시카고 드래프트 컴바인 결과 공개',
        '신체 측정과 운동 검사, 슈팅 드릴, 메디컬 결과를 반영해 공개 순위를 갱신했습니다. 미참가자의 기록은 구단 훈련에서 확인하세요.'
      );
    }
  };
  for (;;) {
    const date = nextScoutDate(s);
    if (!date || (!flush && date > currentDate)) break;
    const day = date > currentDate ? currentDate : date;
    advance(day);
    for (const scout of s.staff) {
      if (!scout.assignedProspectId || scout.completeDate !== date) continue;
      const p = pool.get(scout.assignedProspectId);
      const rep = s.reports[scout.assignedProspectId];
      if (p && rep) {
        const view = observe(p, rep, scout, day);
        const zone = scoutZone(p);
        if (zone !== '미정') (scout.localVisits ??= {})[zone] = (scout.localVisits?.[zone] ?? 0) + 1;
        const items = rep.visits ?? [];
        const prior = items.filter((v) => v.scoutId === scout.id);
        if (prior.length >= 3) items.splice(items.indexOf(prior[0]), 1);
        rep.visits = [...items, view];
        rep.scoutedDate = day;
        rep.scoutName = scout.name;
        if(s.world?.members[p.id]?.stage==='future'){
          // 참가 전에는 지명 순위나 미공개 세부 평가를 근거로 쓰지 않는다.
          Object.assign(rep,buildScoutedFields({...p,rank:70,ovr:view.current,potential:view.ceiling,ratings:view.ratings},day,scout.name));
          rep.riskTone=undefined;
          rep.riskNote='참가 전 예비 관찰입니다. 다음 시즌 성장과 역할 변화를 확인하세요.';
        } else refreshReport(p, rep, day);
        send(
          day,
          'scout-' + scout.id + '-' + p.id + '-' + day,
          '[관찰 보고] ' + p.name + ' · ' + scout.name,
          [
            view.method + ' · 현장 ' + view.games + '경기',
            rep.trueRoleProjection,
            rep.currentReadiness,
            rep.ceilingEstimate,
            rep.riskNote,
          ].join('\n'),
          scout.name
        );
        completedCount++;
      }
      scout.assignedProspectId = null;
      scout.assignedProspectName = undefined;
      scout.completeDate = null;
      scout.startedDate = null;
      scout.followUp = false;
      while (scout.itinerary?.length) {
        const target = pool.get(scout.itinerary.shift()!);
        if (!target || !s.reports[target.id]) {
          s.tripSpent = Math.max(0, (s.tripSpent ?? 0) - TRIP_COST);
          continue;
        }
        scout.assignedProspectId = target.id;
        scout.assignedProspectName = target.name;
        scout.startedDate = day;
        scout.completeDate = addDaysIso(date, getScoutTripDays(scout.region, s.reports[target.id].region));
        break;
      }
    }
    for (const rep of Object.values(s.reports)) {
      const booking = rep.booking;
      if (!booking) continue;
      const p = pool.get(rep.prospectId);
      if (!p || !user) continue;
      if (rep.workoutStatus === 'invited' && booking.replyOn === date) {
        booking.replyOn = day;
        const reason = answerInvitation(p, rep, publicRank(p, rep), slots, s.aiWorkouts?.[p.id]?.length ?? 0);
        if (reason) {
          rep.workoutStatus = 'declined';
          rep.workoutDeclineReason = reason;
          s.workoutsUsed = Math.max(0, s.workoutsUsed - 1);
          send(day, 'decline-' + p.id, '[워크아웃 거절] ' + p.name, reason + ' 초청 한 자리 복구.');
        } else {
          rep.workoutStatus = 'scheduled';
          const planned = addDaysIso(day, 2 + Math.floor(randomFor(p, 'gymday') * 3));
          booking.trainOn =
            flush && planned > currentDate ? currentDate : planned > draftDay(s) ? draftDay(s) : planned;
          send(
            day,
            'accept-' + p.id,
            '[워크아웃 수락] ' + p.name,
            booking.trainOn + ' · ' + focusNames[booking.focus] + ' 집중 훈련 예정'
          );
        }
      }
      if (
        rep.workoutStatus === 'scheduled' &&
        (booking.trainOn === date || (flush && booking.trainOn === day))
      ) {
        booking.trainOn = day;
        const body = finishWorkout(p, rep, user, day);
        send(day, 'workout-' + p.id, '[워크아웃 완료] ' + p.name, body, user.coach.name);
      }
    }
    if (nextScoutDate(s) === date) break;
  }
  advance(currentDate);
  return {
    scouting: s,
    inboxMessages: inboxMessages.reverse(),
    logs: logs.reverse(),
    completedCount,
    combineJustUnlocked,
  };
}

/**
 * Creates the initial multi-year RookieCeilingProfile attached when a prospect is drafted.
 */
export function buildInitialRookieCeiling(
  prospect: DraftProspect,
  draftYear: number,
  draftPick: number
): RookieCeilingProfile {
  const initialEstimate = formatCeilingEstimate(
    gradeBoard(prospect, undefined, draftYear + '-06-25').potential,
    false
  );
  return {
    prospectId: prospect.id,
    draftYear,
    draftPick,
    yearsPro: 0,
    trueCeiling: prospect.potential,
    debut: { age: prospect.age, ovr: prospect.ovr },
    initialEstimate,
    currentEstimate: initialEstimate,
    confidenceStage: '초기 윤곽 (1년차)',
    trajectoryNote: `${draftYear}년 ${draftPick > 60 ? '미지명' : (draftPick > 30 ? '2' : '1') + '라운드 #' + draftPick + ' 지명'} 신인 — 데뷔 시즌 실전 적응을 거치며 진짜 실링 윤곽이 점진적으로 드러납니다.`,
  };
}

/**
 * Refines a drafted player's qualitative ceiling projection across seasons 1 -> 2 -> 3+
 * as real NBA development unfolds.
 */
export function advanceRookieCeilingForNewSeason(
  player: Player,
  _newOvr: number,
  ovrDelta: number
): RookieCeilingProfile | undefined {
  if (!player.rookieMeta) return undefined;
  const prev = player.rookieMeta;
  const nextYears = prev.yearsPro + 1;

  // 관찰 기간이 늘어나면 추정치가 정교해진다. 매년 현재 OVR+1로 잠재력을 밀어올리지 않는다.
  const adjustedCeiling=prev.trueCeiling;

  if (nextYears === 1) {
    return {
      ...prev,
      yearsPro: 1,
      trueCeiling: adjustedCeiling,
      currentEstimate: formatCeilingEstimate(adjustedCeiling, false),
      confidenceStage: '성장 곡선 확인 (2년차)',
      trajectoryNote:
        ovrDelta >= 3
          ? `데뷔 시즌을 성공적으로 마치고 오프시즌 급성장(+${ovrDelta})을 보였습니다. 당초 기대치를 상회하는 성장 곡선입니다.`
          : `NBA 2년차에 진입하며 경기 템포에 적응 중입니다. 1~2시즌 더 지켜보면 최종 천장이 확정됩니다.`,
    };
  }

  // Year 3+ (yearsPro >= 2): ceiling crystalizes!
  const expectedByPick = Math.max(77, 92 - (prev.draftPick - 1) * 0.45);
  let verdict = '드래프트 지명 순번에 걸맞은 안정적 성장 궤도에 안착했습니다.';
  if (adjustedCeiling - expectedByPick >= 4) {
    verdict = `🔥 지명 순번(#${prev.draftPick})을 뛰어넘는 대형 드래프트 스틸로 실링 윤곽이 확정되었습니다!`;
  } else if (adjustedCeiling - expectedByPick <= -4) {
    verdict = `기대했던 최상위 천장에는 다소 못 미치지만, 팀 내 역할을 확립해 가고 있습니다.`;
  }

  return {
    ...prev,
    yearsPro: nextYears,
    trueCeiling: adjustedCeiling,
    currentEstimate: formatCeilingEstimate(adjustedCeiling, true),
    confidenceStage: '실링 윤곽 확정 (3년차+)',
    trajectoryNote: verdict,
  };
}

/**
 * Returns a display-friendly multi-year ceiling report for PlayerProfileModal,
 * covering both newly drafted rookies (with rookieMeta) and existing young NBA players (age <= 22).
 */
export function getYoungPlayerCeilingView(
  player: Player,
  seasonStartYear: number
): {
  confidenceStage: string;
  stageStep: 1 | 2 | 3;
  currentEstimate: string;
  initialEstimate?: string;
  trajectoryNote: string;
} | null {
  if (player.rookieMeta) {
    const m = player.rookieMeta;
    const step: 1 | 2 | 3 = m.yearsPro === 0 ? 1 : m.yearsPro === 1 ? 2 : 3;
    return {
      confidenceStage: m.confidenceStage,
      stageStep: step,
      currentEstimate: m.currentEstimate,
      initialEstimate: m.initialEstimate,
      trajectoryNote: m.trajectoryNote,
    };
  }

  // Existing young NBA players (age <= 22) in the 2026-27 roster
  if (player.age > 22) return null;
  const draftYearMatch = player.draft.match(/(20\d\d)/);
  const draftYear = draftYearMatch ? Number(draftYearMatch[1]) : seasonStartYear - Math.max(0, player.age - 19);
  const yearsPro = Math.max(0, seasonStartYear - draftYear);
  const estCeiling = Math.min(97, player.ovr + Math.max(2, (23 - player.age) * 3));
  const step: 1 | 2 | 3 = yearsPro <= 0 ? 1 : yearsPro === 1 ? 2 : 3;
  const confidenceStage =
    step === 1 ? '초기 윤곽 (1년차)' : step === 2 ? '성장 곡선 확인 (2년차)' : '실링 윤곽 확정 (3년차+)';

  return {
    confidenceStage,
    stageStep: step,
    currentEstimate: formatCeilingEstimate(estCeiling, step === 3),
    trajectoryNote:
      step === 1
        ? `NBA 루키 시즌을 치르며 실전 적응 중입니다. 향후 2~3시즌 성장 폭에 따라 최종 실링이 구체화됩니다.`
        : step === 2
          ? `프로 2년차에 접어들며 강점과 성장 한계선이 뚜렷해지고 있습니다.`
          : `다년차 NBA 실전 데이터가 축적되어 현재 성장 궤도 기준 최종 실링 윤곽이 확립되었습니다.`,
  };
}
