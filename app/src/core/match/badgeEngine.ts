import type {
  BadgeCategory,
  BadgeId,
  BadgeTier,
  FreeAgent,
  Player,
  PlayerBadge,
  PlayerHiddenProfile,
  PlayerRatings,
  PlayerSubRatings,
  PlayerTendencies,
} from '../../types/game';

export type BadgeAgingClass = 'physical' | 'mixed' | 'skill' | 'mental';

export interface BadgeDefinition {
  id: BadgeId;
  name: string;
  category: BadgeCategory;
  agingClass: BadgeAgingClass;
  description: string;
  icon: string;
}

export interface SubRatingFieldMeta {
  key: keyof PlayerSubRatings;
  label: string;
  category: BadgeCategory;
  agingClass: 'athletic' | 'mixed' | 'skill';
}

export interface OvrBreakdown {
  baseOvr: number;
  badgeBonus: number;
  totalOvr: number;
}

export interface BadgeMatchModifiers {
  offBonus: number; // -0.02..+0.06
  defBonus: number; // 0..+0.055
  threeBonus: number; // 0..+0.045
  rimBonus: number; // 0..+0.055
  midBonus: number; // 0..+0.045
  ftaMult: number; // 1.0..1.16
  astBonus: number; // 0..+0.16
  teamDimerBonus: number; // 0..+0.028
  stlBonus: number; // 0..+0.24
  blkBonus: number; // 0..+0.28
  rebBonus: number; // 0..+0.18
  fatigueMult: number; // 0.80..1.00 (workhorse)
  clutchBonus: number; // 0..+0.05
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(v)));

export const BADGE_CATEGORY_META: Record<
  BadgeCategory,
  { label: string; shortLabel: string; icon: string; accent: string }
> = {
  shooting: { label: '슈팅', shortLabel: '슈팅', icon: '🎯', accent: '#38bdf8' },
  finishing: { label: '마무리', shortLabel: '마무리', icon: '💥', accent: '#f97316' },
  playmaking: { label: '플레이메이킹', shortLabel: '플메', icon: '🧠', accent: '#a855f7' },
  defense: { label: '수비', shortLabel: '수비', icon: '🛡️', accent: '#22c55e' },
  physical: { label: '피지컬', shortLabel: '피지컬', icon: '⚡', accent: '#eab308' },
  rebounding: { label: '리바운드', shortLabel: '리바운드', icon: '🏀', accent: '#ec4899' },
};

export const BADGE_TIER_META: Record<
  BadgeTier,
  { label: string; shortLabel: string; rank: number; points: number; bg: string; border: string; text: string }
> = {
  bronze: {
    label: '브론즈',
    shortLabel: 'B',
    rank: 1,
    points: 1.0,
    bg: 'rgba(180, 110, 62, 0.22)',
    border: 'rgba(205, 127, 50, 0.55)',
    text: '#e6a26c',
  },
  silver: {
    label: '실버',
    shortLabel: 'S',
    rank: 2,
    points: 2.0,
    bg: 'rgba(148, 163, 184, 0.22)',
    border: 'rgba(203, 213, 225, 0.55)',
    text: '#e2e8f0',
  },
  gold: {
    label: '골드',
    shortLabel: 'G',
    rank: 3,
    points: 3.5,
    bg: 'rgba(253, 185, 39, 0.22)',
    border: 'rgba(253, 185, 39, 0.65)',
    text: '#fdb927',
  },
  hof: {
    label: '명예의 전당',
    shortLabel: 'HoF',
    rank: 4,
    points: 5.5,
    bg: 'rgba(168, 85, 247, 0.28)',
    border: 'rgba(192, 132, 252, 0.85)',
    text: '#e9d5ff',
  },
};

export const SUB_RATING_FIELDS: SubRatingFieldMeta[] = [
  // 슈팅 (5)
  { key: 'midRange', label: '미드레인지', category: 'shooting', agingClass: 'skill' },
  { key: 'threePoint', label: '3점 슛', category: 'shooting', agingClass: 'skill' },
  { key: 'freeThrow', label: '자유투', category: 'shooting', agingClass: 'skill' },
  { key: 'offDribbleShot', label: '풀업/오프드리블', category: 'shooting', agingClass: 'mixed' },
  { key: 'shotIQ', label: '슛 셀렉션 IQ', category: 'shooting', agingClass: 'skill' },
  // 마무리 (6)
  { key: 'closeShot', label: '클로즈샷/플로터', category: 'finishing', agingClass: 'skill' },
  { key: 'drivingLayup', label: '드라이빙 레이업', category: 'finishing', agingClass: 'mixed' },
  { key: 'drivingDunk', label: '드라이빙 덩크', category: 'finishing', agingClass: 'athletic' },
  { key: 'standingDunk', label: '스탠딩 덩크', category: 'finishing', agingClass: 'mixed' },
  { key: 'postControl', label: '포스트 컨트롤', category: 'finishing', agingClass: 'skill' },
  { key: 'drawFoul', label: '자유투 유도', category: 'finishing', agingClass: 'skill' },
  // 플레이메이킹 (5)
  { key: 'passAccuracy', label: '패스 정확도', category: 'playmaking', agingClass: 'skill' },
  { key: 'passVision', label: '패스 시야', category: 'playmaking', agingClass: 'skill' },
  { key: 'ballHandle', label: '볼 핸들', category: 'playmaking', agingClass: 'mixed' },
  { key: 'speedWithBall', label: '드리블 스피드', category: 'playmaking', agingClass: 'athletic' },
  { key: 'passIQ', label: '패스 IQ', category: 'playmaking', agingClass: 'skill' },
  // 수비 (5)
  { key: 'perimeterDef', label: '외곽 대인 수비', category: 'defense', agingClass: 'mixed' },
  { key: 'interiorDef', label: '인사이드 수비', category: 'defense', agingClass: 'skill' },
  { key: 'steal', label: '스틸', category: 'defense', agingClass: 'mixed' },
  { key: 'block', label: '블록', category: 'defense', agingClass: 'mixed' },
  { key: 'helpDefIQ', label: '헬프 수비 IQ', category: 'defense', agingClass: 'skill' },
  // 피지컬 (6)
  { key: 'speed', label: '스피드', category: 'physical', agingClass: 'athletic' },
  { key: 'agility', label: '민첩성/횡이동', category: 'physical', agingClass: 'athletic' },
  { key: 'strength', label: '힘/몸싸움', category: 'physical', agingClass: 'skill' },
  { key: 'vertical', label: '수직 탄력', category: 'physical', agingClass: 'athletic' },
  { key: 'stamina', label: '체력', category: 'physical', agingClass: 'mixed' },
  { key: 'hustle', label: '허슬/루즈볼', category: 'physical', agingClass: 'mixed' },
  // 리바운드 (3)
  { key: 'offRebound', label: '공격 리바운드', category: 'rebounding', agingClass: 'mixed' },
  { key: 'defRebound', label: '수비 리바운드', category: 'rebounding', agingClass: 'skill' },
  { key: 'boxout', label: '박스아웃/위치선정', category: 'rebounding', agingClass: 'skill' },
];

export const BADGE_CATALOG: Record<BadgeId, BadgeDefinition> = {
  // 🎯 슈팅 (6)
  limitless_range: {
    id: 'limitless_range',
    name: '리미트리스 레인지',
    category: 'shooting',
    agingClass: 'skill',
    description: '딥 3점 사거리에서 높은 성공률 유지 · 기술 장수형',
    icon: '🎯',
  },
  set_shot_specialist: {
    id: 'set_shot_specialist',
    name: '셋 샷 스페셜리스트',
    category: 'shooting',
    agingClass: 'skill',
    description: '캐치앤슛 및 코너 3점 효율 대폭 상승 · 기술 장수형',
    icon: '🏹',
  },
  deadeye: {
    id: 'deadeye',
    name: '데드아이',
    category: 'shooting',
    agingClass: 'skill',
    description: '늦은 클로즈아웃·컨테스트 압박 저항력 극대화 · 기술 장수형',
    icon: '👁️',
  },
  shifty_shooter: {
    id: 'shifty_shooter',
    name: '시프티 슈터',
    category: 'shooting',
    agingClass: 'mixed',
    description: '오프드리블 풀업·스텝백 점퍼 성공률 강화 · 혼합형',
    icon: '🌀',
  },
  clutch_shooter: {
    id: 'clutch_shooter',
    name: '클러치 슈터',
    category: 'shooting',
    agingClass: 'mental',
    description: '4쿼터 접전·플레이오프 승부처 슈팅 보정 · 멘탈 영구형',
    icon: '❄️',
  },
  slippery_off_ball: {
    id: 'slippery_off_ball',
    name: '슬리퍼리 오프볼',
    category: 'shooting',
    agingClass: 'skill',
    description: '오프볼 스크린 돌파로 오픈 슛 찬스 창출 · 기술 장수형',
    icon: '💨',
  },
  // 💥 마무리 (6)
  posterizer: {
    id: 'posterizer',
    name: '포스터라이저',
    category: 'finishing',
    agingClass: 'physical',
    description: '수비수 정면 돌파 컨택 덩크 성공률 상승 · 신체 노화 민감',
    icon: '🔥',
  },
  paint_prodigy: {
    id: 'paint_prodigy',
    name: '페인트 프로디지',
    category: 'finishing',
    agingClass: 'skill',
    description: '골밑 터치·훅샷·리버스 클로즈샷 효율 극대화 · 기술 장수형',
    icon: '🎨',
  },
  layup_mixmaster: {
    id: 'layup_mixmaster',
    name: '레이업 믹스마스터',
    category: 'finishing',
    agingClass: 'mixed',
    description: '유로스텝·플로터·아크로바틱 레이업 마무리 강화 · 혼합형',
    icon: '✨',
  },
  physical_finisher: {
    id: 'physical_finisher',
    name: '피지컬 피니셔',
    category: 'finishing',
    agingClass: 'mixed',
    description: '강한 바디 컨택 흡수 마무리 및 자유투(FTA) 유도 · 힘/혼합형',
    icon: '💪',
  },
  aerial_wizard: {
    id: 'aerial_wizard',
    name: '에어리얼 위저드',
    category: 'finishing',
    agingClass: 'physical',
    description: '앨리웁 피니시 및 공중 풋백 덩크 특화 · 신체 노화 민감',
    icon: '🦅',
  },
  post_powerhouse: {
    id: 'post_powerhouse',
    name: '포스트 파워하우스',
    category: 'finishing',
    agingClass: 'skill',
    description: '포스트 백다운·드롭스텝·스핀 마무리 지배 · 힘/기술 장수형',
    icon: '🏛️',
  },
  // 🧠 플레이메이킹 (6)
  dimer: {
    id: 'dimer',
    name: '다이버',
    category: 'playmaking',
    agingClass: 'skill',
    description: '패스를 받은 팀원의 오픈 슛 성공률 가산 · BQ 장수형',
    icon: '🎁',
  },
  versatile_visionary: {
    id: 'versatile_visionary',
    name: '버서타일 비저너리',
    category: 'playmaking',
    agingClass: 'skill',
    description: '스킵 패스·앨리웁·노룩 패스 시야 및 어시스트 극대화 · BQ 장수형',
    icon: '🔭',
  },
  post_playmaker: {
    id: 'post_playmaker',
    name: '포스트 플레이메이커',
    category: 'playmaking',
    agingClass: 'skill',
    description: '하이·로우 포스트 거점 패스로 커터/슈터 살리기 · BQ 장수형',
    icon: '♟️',
  },
  handles_for_days: {
    id: 'handles_for_days',
    name: '핸들 포 데이즈',
    category: 'playmaking',
    agingClass: 'mixed',
    description: '장시간 볼 핸들링 시 체력 소모 및 턴오버 억제 · 혼합형',
    icon: '⚡',
  },
  ankle_assassin: {
    id: 'ankle_assassin',
    name: '앵클 어쌔신',
    category: 'playmaking',
    agingClass: 'physical',
    description: '아이솔레이션 크로스오버로 돌파 공간 창출 · 민첩성 연동',
    icon: '🐍',
  },
  bail_out: {
    id: 'bail_out',
    name: '베일 아웃',
    category: 'playmaking',
    agingClass: 'skill',
    description: '돌파/점프 중 킥아웃 패스 정확도 유지 · BQ 장수형',
    icon: '🛟',
  },
  // 🛡️ 수비 (6)
  paint_patroller: {
    id: 'paint_patroller',
    name: '페인트 패트롤러',
    category: 'defense',
    agingClass: 'skill',
    description: '림 프로텍션 및 상대 골밑 야투율 강력 억제 · 앵커 장수형',
    icon: '🏰',
  },
  on_ball_menace: {
    id: 'on_ball_menace',
    name: '온볼 메니스',
    category: 'defense',
    agingClass: 'physical',
    description: '상대 에이스 볼핸들러 밀착 락다운 수비 · 신체/민첩 민감',
    icon: '🔒',
  },
  challenger: {
    id: 'challenger',
    name: '챌린저',
    category: 'defense',
    agingClass: 'mixed',
    description: '외곽 3점·점퍼 컨테스트 효율 극대화 · 혼합형',
    icon: '✋',
  },
  interceptor: {
    id: 'interceptor',
    name: '인터셉터',
    category: 'defense',
    agingClass: 'mixed',
    description: '패스 레인 예측 디플렉션 및 스틸 빈도 증가 · BQ/혼합형',
    icon: '🦅',
  },
  glove: {
    id: 'glove',
    name: '글러브',
    category: 'defense',
    agingClass: 'mixed',
    description: '온볼 드리블러 상대 클린 스트립 스틸 강화 · 혼합형',
    icon: '🧤',
  },
  pick_dodger: {
    id: 'pick_dodger',
    name: '픽 다저',
    category: 'defense',
    agingClass: 'physical',
    description: '픽앤롤 스크린 돌파 및 로테이션 추격 · 민첩성 연동',
    icon: '🌪️',
  },
  // ⚡ 피지컬 (6)
  lightning_launch: {
    id: 'lightning_launch',
    name: '라이트닝 런치',
    category: 'physical',
    agingClass: 'physical',
    description: '폭발적인 퍼스트 스텝 가속력 · 스피드/민첩 노화 민감',
    icon: '⚡',
  },
  strong_handle: {
    id: 'strong_handle',
    name: '스트롱 핸들',
    category: 'physical',
    agingClass: 'skill',
    description: '강인한 코어와 힘으로 수비 컨택 밀어내며 돌파 · 힘 장수형',
    icon: '🦏',
  },
  immovable_enforcer: {
    id: 'immovable_enforcer',
    name: '이무버블 인포서',
    category: 'physical',
    agingClass: 'skill',
    description: '몸싸움으로 상대 드라이브·포스트업 완벽 저지 · 힘 장수형',
    icon: '🧱',
  },
  high_flying_denier: {
    id: 'high_flying_denier',
    name: '하이 플라잉 디나이어',
    category: 'physical',
    agingClass: 'physical',
    description: '폭발적 탄력 기반 체이스다운 블록 특화 · 신체 노화 민감',
    icon: '🚀',
  },
  transition_takeover: {
    id: 'transition_takeover',
    name: '트랜지션 테이크오버',
    category: 'physical',
    agingClass: 'physical',
    description: '속공 전개 스피드와 마무리 파괴력 증폭 · 스피드 노화 민감',
    icon: '🏎️',
  },
  workhorse: {
    id: 'workhorse',
    name: '워크호스',
    category: 'physical',
    agingClass: 'mixed',
    description: '경기 중 피로 누적 경감 및 루즈볼 허슬 강화 · 체력/허슬형',
    icon: '🐎',
  },
  // 🏀 리바운드 (6)
  rebound_chaser: {
    id: 'rebound_chaser',
    name: '리바운드 체이서',
    category: 'rebounding',
    agingClass: 'mixed',
    description: '넓은 수비/공격 리바운드 반경 선점 · 혼합형',
    icon: '🧲',
  },
  boxout_beast: {
    id: 'boxout_beast',
    name: '박스아웃 비스트',
    category: 'rebounding',
    agingClass: 'skill',
    description: '힘과 BQ로 완벽한 위치선정 및 상대 차단 · 힘/BQ 장수형',
    icon: '🛡️',
  },
  putback_boss: {
    id: 'putback_boss',
    name: '풋백 보스',
    category: 'rebounding',
    agingClass: 'mixed',
    description: '공격 리바운드 직후 세컨드 찬스 득점 효율 강화 · 혼합형',
    icon: '🔨',
  },
  break_starter: {
    id: 'break_starter',
    name: '브레이크 스타터',
    category: 'rebounding',
    agingClass: 'skill',
    description: '수비 리바운드 직후 정밀 아울렛 패스 전개 · BQ 장수형',
    icon: '📡',
  },
  off_glass_hunter: {
    id: 'off_glass_hunter',
    name: '오프글래스 헌터',
    category: 'rebounding',
    agingClass: 'mixed',
    description: '박스아웃 회피(스위머) 공격 리바운드 쟁취 · 혼합형',
    icon: '🦈',
  },
  pogo_stick: {
    id: 'pogo_stick',
    name: '포고 스틱',
    category: 'rebounding',
    agingClass: 'physical',
    description: '연속 점프 리바운드·블록 리커버리 속도 강화 · 탄력 노화 민감',
    icon: '🦘',
  },
};

export const ALL_BADGE_IDS = Object.keys(BADGE_CATALOG) as BadgeId[];

// ---------------------------------------------------------------------------
// 1:1 SHARED FORMULAS WITH scripts/rebalance_real_nba_data.py
// ---------------------------------------------------------------------------
const RAW_POSITION_WEIGHTS: Record<string, Partial<Record<keyof PlayerSubRatings, number>>> = {
  PG: {
    ballHandle: 0.070, passVision: 0.065, passAccuracy: 0.065, passIQ: 0.055, speedWithBall: 0.055,
    threePoint: 0.080, offDribbleShot: 0.075, drivingLayup: 0.065, midRange: 0.055, shotIQ: 0.055,
    perimeterDef: 0.080, helpDefIQ: 0.045, steal: 0.035, speed: 0.050, agility: 0.045,
    freeThrow: 0.035, drawFoul: 0.040, closeShot: 0.040, stamina: 0.025, hustle: 0.020,
    defRebound: 0.015, strength: 0.015, interiorDef: 0.010,
  },
  SG: {
    threePoint: 0.090, offDribbleShot: 0.075, midRange: 0.065, drivingLayup: 0.065, shotIQ: 0.055,
    perimeterDef: 0.075, ballHandle: 0.055, speed: 0.050, agility: 0.050, closeShot: 0.050,
    freeThrow: 0.035, drawFoul: 0.045, passAccuracy: 0.035, passVision: 0.035, speedWithBall: 0.035,
    drivingDunk: 0.035, steal: 0.035, helpDefIQ: 0.045, vertical: 0.020, stamina: 0.020,
    hustle: 0.015, defRebound: 0.020, passIQ: 0.025, strength: 0.015, interiorDef: 0.015,
  },
  SF: {
    threePoint: 0.075, perimeterDef: 0.070, closeShot: 0.055, drivingLayup: 0.060, midRange: 0.055,
    offDribbleShot: 0.055, shotIQ: 0.055, helpDefIQ: 0.060, interiorDef: 0.045, defRebound: 0.045,
    drivingDunk: 0.045, ballHandle: 0.045, passAccuracy: 0.040, passVision: 0.035, speed: 0.045,
    agility: 0.045, strength: 0.040, vertical: 0.030, drawFoul: 0.040, freeThrow: 0.030,
    steal: 0.030, block: 0.020, stamina: 0.020, hustle: 0.020, passIQ: 0.030,
    speedWithBall: 0.025, boxout: 0.020, offRebound: 0.015, postControl: 0.020,
  },
  PF: {
    interiorDef: 0.065, defRebound: 0.060, closeShot: 0.065, helpDefIQ: 0.055, strength: 0.050,
    boxout: 0.045, threePoint: 0.060, midRange: 0.055, drivingLayup: 0.055, drivingDunk: 0.045,
    standingDunk: 0.035, block: 0.040, perimeterDef: 0.050, shotIQ: 0.050, drawFoul: 0.045,
    offRebound: 0.035, postControl: 0.050, agility: 0.035, vertical: 0.030, speed: 0.030,
    passVision: 0.035, passAccuracy: 0.035, passIQ: 0.030, ballHandle: 0.030, freeThrow: 0.030,
    hustle: 0.020, stamina: 0.020, steal: 0.020, offDribbleShot: 0.025, speedWithBall: 0.015,
  },
  C: {
    interiorDef: 0.075, defRebound: 0.065, closeShot: 0.080, block: 0.055, boxout: 0.050,
    offRebound: 0.045, strength: 0.050, standingDunk: 0.045, helpDefIQ: 0.055, postControl: 0.070,
    shotIQ: 0.055, drawFoul: 0.050, drivingLayup: 0.045, midRange: 0.050, passVision: 0.050,
    passAccuracy: 0.045, passIQ: 0.040, freeThrow: 0.035, threePoint: 0.040, ballHandle: 0.025,
    perimeterDef: 0.025, stamina: 0.020, hustle: 0.015, vertical: 0.015, drivingDunk: 0.015,
    agility: 0.015, speed: 0.015,
  },
};

const POSITION_WEIGHTS: Record<string, [keyof PlayerSubRatings, number][]> = Object.fromEntries(
  Object.entries(RAW_POSITION_WEIGHTS).map(([pos, wm]) => {
    const entries = Object.entries(wm) as [keyof PlayerSubRatings, number][];
    const total = entries.reduce((sum, [, w]) => sum + w, 0);
    return [pos, entries.map(([k, w]) => [k, w / total])];
  })
);

const POS_BASELINE_OFFSET: Record<string, number> = {
  PG: -1.2,
  SG: 1.2,
  SF: 2.4,
  PF: 2.6,
  C: 2.6,
};

const BADGE_SLOTS = [1.0, 0.92, 0.84, 0.76, 0.68, 0.60, 0.52, 0.44];

export function aggregateMasterRatings(sub: PlayerSubRatings): PlayerRatings {
  const sht = clamp(
    sub.threePoint * 0.34 +
      sub.midRange * 0.24 +
      sub.offDribbleShot * 0.18 +
      sub.freeThrow * 0.12 +
      sub.shotIQ * 0.12,
    40,
    99
  );
  const fin =
    sub.closeShot * 0.24 +
    sub.drivingLayup * 0.24 +
    sub.drivingDunk * 0.16 +
    sub.standingDunk * 0.10 +
    sub.postControl * 0.12 +
    sub.drawFoul * 0.14;
  const off = clamp(fin * 0.55 + sht * 0.45, 45, 99);
  const ply = clamp(
    sub.passAccuracy * 0.24 +
      sub.passVision * 0.24 +
      sub.ballHandle * 0.24 +
      sub.speedWithBall * 0.14 +
      sub.passIQ * 0.14,
    40,
    99
  );
  const defCore =
    sub.perimeterDef * 0.30 +
    sub.interiorDef * 0.24 +
    sub.helpDefIQ * 0.22 +
    sub.steal * 0.12 +
    sub.block * 0.12;
  const rebAvg = sub.defRebound * 0.45 + sub.offRebound * 0.25 + sub.boxout * 0.30;
  const def = clamp(defCore * 0.78 + rebAvg * 0.22, 42, 99);
  const ath = clamp(
    sub.speed * 0.23 +
      sub.agility * 0.21 +
      sub.vertical * 0.20 +
      sub.strength * 0.16 +
      sub.stamina * 0.12 +
      sub.hustle * 0.08,
    42,
    99
  );
  const iq = clamp(
    sub.shotIQ * 0.24 +
      sub.passIQ * 0.24 +
      sub.helpDefIQ * 0.24 +
      sub.boxout * 0.14 +
      sub.postControl * 0.14,
    48,
    99
  );
  return { off, def, sht, ply, ath, iq };
}

export function evaluateBadges(
  sub: PlayerSubRatings,
  tend: PlayerTendencies,
  hidden: Pick<PlayerHiddenProfile, 'clutch'>,
  _pos?: string
): PlayerBadge[] {
  const results: { id: BadgeId; tier: BadgeTier; excess: number }[] = [];

  const add = (id: BadgeId, score: number, b: number, s: number, g: number, h: number) => {
    let tier: BadgeTier | null = null;
    if (score >= h) tier = 'hof';
    else if (score >= g) tier = 'gold';
    else if (score >= s) tier = 'silver';
    else if (score >= b) tier = 'bronze';
    if (tier) {
      results.push({ id, tier, excess: score - b });
    }
  };

  // --- SHOOTING (6) ---
  add('limitless_range', sub.threePoint * 0.74 + sub.offDribbleShot * 0.26 + (tend.shotThree - 55) * 0.14, 83, 88, 92, 95.5);
  add('set_shot_specialist', sub.threePoint * 0.72 + sub.shotIQ * 0.28 + (tend.catchAndShoot - 52) * 0.10, 81, 86, 91, 95);
  add('deadeye', sub.midRange * 0.48 + sub.threePoint * 0.34 + sub.shotIQ * 0.18, 82, 87, 91, 94.5);
  add('shifty_shooter', sub.offDribbleShot * 0.56 + sub.midRange * 0.24 + sub.ballHandle * 0.20 + (tend.pullUp - 45) * 0.10, 82, 87, 91.5, 95.5);
  add('clutch_shooter', hidden.clutch * 0.55 + sub.shotIQ * 0.25 + Math.max(sub.midRange, sub.threePoint, sub.closeShot) * 0.20, 83, 88, 92, 95.5);
  add('slippery_off_ball', sub.threePoint * 0.48 + sub.agility * 0.22 + sub.stamina * 0.15 + sub.shotIQ * 0.15 + (tend.catchAndShoot - 55) * 0.10, 81, 86, 90.5, 94.5);

  // --- FINISHING (6) ---
  add('posterizer', sub.drivingDunk * 0.65 + sub.vertical * 0.25 + sub.strength * 0.10, 84, 88, 92, 95.5);
  add('paint_prodigy', sub.closeShot * 0.65 + sub.shotIQ * 0.20 + sub.postControl * 0.15, 83, 87.5, 91.5, 95);
  add('layup_mixmaster', sub.drivingLayup * 0.65 + sub.agility * 0.20 + sub.ballHandle * 0.15, 83, 87.5, 91.5, 95);
  add('physical_finisher', sub.drawFoul * 0.42 + sub.strength * 0.28 + sub.drivingLayup * 0.30, 82, 87, 91, 94.5);
  add('aerial_wizard', sub.standingDunk * 0.40 + sub.drivingDunk * 0.35 + sub.vertical * 0.25, 84, 88.5, 92.5, 96);
  add('post_powerhouse', sub.postControl * 0.60 + sub.strength * 0.25 + sub.closeShot * 0.15, 81, 86, 90.5, 94.5);

  // --- PLAYMAKING (6) ---
  add('dimer', sub.passAccuracy * 0.55 + sub.passVision * 0.30 + sub.passIQ * 0.15, 83, 88, 92, 96);
  add('versatile_visionary', sub.passVision * 0.60 + sub.passIQ * 0.25 + sub.passAccuracy * 0.15, 84, 88.5, 92.5, 96);
  add('post_playmaker', sub.postControl * 0.45 + sub.passVision * 0.35 + sub.passIQ * 0.20, 81, 86, 90.5, 94.5);
  add('handles_for_days', sub.ballHandle * 0.60 + sub.stamina * 0.25 + sub.speedWithBall * 0.15, 84, 88.5, 92.5, 96);
  add('ankle_assassin', sub.ballHandle * 0.50 + sub.speedWithBall * 0.30 + sub.agility * 0.20, 84, 88.5, 92.5, 96);
  add('bail_out', sub.passIQ * 0.55 + sub.passAccuracy * 0.30 + sub.shotIQ * 0.15, 84, 88.5, 92.5, 96);

  // --- DEFENSE (6) ---
  add('paint_patroller', sub.interiorDef * 0.56 + sub.block * 0.28 + sub.helpDefIQ * 0.16, 83, 87.5, 91.5, 95);
  add('on_ball_menace', sub.perimeterDef * 0.60 + sub.agility * 0.25 + sub.strength * 0.15, 82, 86.5, 90.5, 94);
  add('challenger', sub.perimeterDef * 0.55 + sub.helpDefIQ * 0.30 + sub.agility * 0.15, 82, 86.5, 90.5, 94);
  add('interceptor', sub.steal * 0.60 + sub.helpDefIQ * 0.25 + sub.agility * 0.15, 82, 86.5, 90.5, 94);
  add('glove', sub.steal * 0.65 + sub.perimeterDef * 0.25 + sub.hustle * 0.10, 83, 87, 91, 94.5);
  add('pick_dodger', sub.perimeterDef * 0.45 + sub.agility * 0.35 + sub.hustle * 0.20, 82, 86.5, 90.5, 94);

  // --- PHYSICAL (6) ---
  add('lightning_launch', sub.speed * 0.45 + sub.speedWithBall * 0.35 + sub.agility * 0.20, 84, 88.5, 92.5, 96);
  add('strong_handle', sub.strength * 0.50 + sub.ballHandle * 0.35 + sub.drivingLayup * 0.15, 81, 86, 90.5, 94.5);
  add('immovable_enforcer', sub.strength * 0.50 + Math.max(sub.perimeterDef, sub.interiorDef) * 0.35 + sub.hustle * 0.15, 84, 88.5, 92.5, 95.5);
  add('high_flying_denier', sub.block * 0.45 + sub.vertical * 0.35 + sub.speed * 0.20, 81, 86, 90.5, 94.5);
  add('transition_takeover', sub.speed * 0.45 + sub.drivingDunk * 0.30 + sub.drivingLayup * 0.25, 84, 88.5, 92.5, 96);
  add('workhorse', sub.stamina * 0.50 + sub.hustle * 0.50, 83, 87.5, 91.5, 95);

  // --- REBOUNDING (6) ---
  add('rebound_chaser', sub.defRebound * 0.55 + sub.offRebound * 0.25 + sub.vertical * 0.20, 82, 87, 91, 94.5);
  add('boxout_beast', sub.boxout * 0.50 + sub.strength * 0.30 + sub.defRebound * 0.20, 83, 87.5, 91.5, 95);
  add('putback_boss', sub.offRebound * 0.55 + sub.standingDunk * 0.25 + sub.closeShot * 0.20, 82, 87, 91, 94.5);
  add('break_starter', sub.defRebound * 0.45 + sub.passAccuracy * 0.35 + sub.passVision * 0.20, 81, 86, 90.5, 94.5);
  add('off_glass_hunter', sub.offRebound * 0.65 + sub.hustle * 0.20 + sub.boxout * 0.15, 82, 87, 91, 94.5);
  add('pogo_stick', sub.vertical * 0.45 + sub.block * 0.30 + sub.offRebound * 0.25, 82, 87, 91, 94.5);

  results.sort(
    (a, b) =>
      BADGE_TIER_META[b.tier].rank - BADGE_TIER_META[a.tier].rank ||
      b.excess - a.excess ||
      a.id.localeCompare(b.id)
  );

  return results.slice(0, 14).map(({ id, tier }) => ({ id, tier }));
}

export function computeOvrBreakdown(
  sub: PlayerSubRatings,
  badges: PlayerBadge[],
  pos: string
): OvrBreakdown {
  const tokens = pos
    .split('/')
    .map((p) => p.trim().toUpperCase())
    .filter((p) => p in POSITION_WEIGHTS);
  const validTokens = tokens.length > 0 ? tokens : ['SF'];

  let bestPosScore = 0;
  for (const pt of validTokens) {
    const wm = POSITION_WEIGHTS[pt];
    let s = POS_BASELINE_OFFSET[pt] ?? 1.5;
    for (const [k, w] of wm) {
      s += sub[k] * w;
    }
    if (s > bestPosScore) bestPosScore = s;
  }

  const sortedVals = (Object.values(sub) as number[]).sort((a, b) => b - a);
  const top6Mean = sortedVals.slice(0, 6).reduce((a, b) => a + b, 0) / 6;
  const baseOvr = clamp(bestPosScore * 0.84 + top6Mean * 0.16, 55, 92);

  const topPts = badges
    .map((b) => BADGE_TIER_META[b.tier]?.points ?? 1.0)
    .sort((a, b) => b - a)
    .slice(0, 8);
  const weightedBadge = topPts.reduce((sum, pt, idx) => sum + pt * (BADGE_SLOTS[idx] ?? 0.4), 0);
  const badgeBonus = clamp(weightedBadge / 3.9, 0, 8);
  const totalOvr = clamp(baseOvr + badgeBonus, 60, 98);

  return { baseOvr, badgeBonus, totalOvr };
}

function detHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 500 - 1; // [-1, 1)
}

/**
 * Legacy save / drafted rookie / mock-player hydrator.
 * Returns guaranteed subRatings, badges, hiddenProfile without mutating input.
 */
export function ensurePlayer2KProfile(
  player: Pick<Player, 'id' | 'name' | 'pos' | 'age' | 'ovr' | 'ratings' | 'subRatings' | 'badges' | 'hiddenProfile'> | FreeAgent
): {
  subRatings: PlayerSubRatings;
  badges: PlayerBadge[];
  hiddenProfile: PlayerHiddenProfile;
} {
  if (player.subRatings && player.badges && player.hiddenProfile) {
    return {
      subRatings: player.subRatings,
      badges: player.badges,
      hiddenProfile: player.hiddenProfile,
    };
  }

  const pos = (player.pos || 'SF').toUpperCase();
  const primaryPos = pos.split('/')[0].trim();
  const isC = primaryPos === 'C' || (primaryPos === 'PF' && pos.includes('C'));
  const isBig = isC || primaryPos === 'PF';
  const isGuard = primaryPos === 'PG' || primaryPos === 'SG';
  const r = player.ratings;
  const age = player.age ?? 23;
  const h1 = detHash(`${player.name}:1`);
  const h2 = detHash(`${player.name}:2`);

  const subRatings: PlayerSubRatings = player.subRatings ?? {
    // Shooting
    midRange: clamp(r.sht - (isC ? 6 : 0) + h1 * 4, 34, 98),
    threePoint: clamp(r.sht - (isC && r.sht < 72 ? 14 : 0) + h2 * 4, 28, 99),
    freeThrow: clamp(r.sht + 3 + h1 * 3, 45, 97),
    offDribbleShot: clamp(r.sht * 0.65 + r.ply * 0.35 - (isBig ? 8 : 0), 32, 98),
    shotIQ: clamp(r.iq * 0.6 + r.off * 0.4, 50, 99),
    // Finishing
    closeShot: clamp(r.off + (isBig ? 5 : 0), 48, 99),
    drivingLayup: clamp(r.off * 0.65 + r.ath * 0.35 - (isC ? 6 : 0), 42, 99),
    drivingDunk: clamp(r.ath * 0.68 + r.off * 0.32 - (primaryPos === 'PG' && r.ath < 80 ? 14 : 0), 28, 99),
    standingDunk: clamp((isBig ? r.ath * 0.45 + r.off * 0.55 + 4 : r.ath * 0.55 - 8), 25, 97),
    postControl: clamp(isBig ? r.off * 0.6 + r.iq * 0.4 : r.off * 0.5 + 14, 34, 98),
    drawFoul: clamp(r.off * 0.72 + r.ath * 0.28 - 2, 42, 98),
    // Playmaking
    passAccuracy: clamp(r.ply + (primaryPos === 'PG' ? 4 : 0), 42, 99),
    passVision: clamp(r.ply * 0.75 + r.iq * 0.25 + (primaryPos === 'PG' ? 4 : -2), 40, 99),
    ballHandle: clamp(r.ply + (isGuard ? 4 : isC ? -12 : -2), 36, 99),
    speedWithBall: clamp(r.ply * 0.55 + r.ath * 0.45 - (isC ? 10 : 0), 34, 98),
    passIQ: clamp(r.iq * 0.55 + r.ply * 0.45, 46, 99),
    // Defense
    perimeterDef: clamp(r.def + (isGuard ? 3 : isC ? -12 : 1), 42, 98),
    interiorDef: clamp(r.def + (isC ? 10 : primaryPos === 'PF' ? 5 : isGuard ? -16 : -4), 35, 99),
    steal: clamp(r.def * 0.65 + r.ath * 0.35 - (isC ? 8 : 0), 42, 98),
    block: clamp(r.def * 0.55 + r.ath * 0.45 + (isC ? 12 : primaryPos === 'PF' ? 5 : -14), 28, 99),
    helpDefIQ: clamp(r.iq * 0.5 + r.def * 0.5, 52, 98),
    // Physical
    speed: clamp(r.ath + (isGuard ? 5 : isC ? -11 : 0), 46, 98),
    agility: clamp(r.ath + (isGuard ? 4 : isC ? -10 : 0), 45, 98),
    strength: clamp(r.ath * 0.45 + r.def * 0.55 + (isC ? 12 : primaryPos === 'PF' ? 7 : isGuard ? -9 : 0), 48, 98),
    vertical: clamp(r.ath + h2 * 4, 46, 99),
    stamina: clamp(r.ath * 0.65 + 24 - Math.max(0, (age - 31) * 1.5), 56, 97),
    hustle: clamp(r.def * 0.5 + r.iq * 0.5, 54, 98),
    // Rebounding
    offRebound: clamp(isBig ? r.def * 0.6 + r.ath * 0.4 + 4 : r.def * 0.55 - 8, 30, 97),
    defRebound: clamp(isBig ? r.def * 0.65 + r.iq * 0.35 + 6 : r.def * 0.65 - 4, 36, 97),
    boxout: clamp(isBig ? r.iq * 0.5 + r.def * 0.5 + 5 : r.iq * 0.55 - 4, 40, 97),
  };

  const tendencies: PlayerTendencies = player.hiddenProfile?.tendencies ?? {
    shotRim: clamp(isBig ? 54 : subRatings.drivingDunk * 0.55, 10, 94),
    shotClose: clamp(32 + (subRatings.closeShot - 65) * 0.8, 12, 86),
    shotMid: clamp(Math.max(6, (subRatings.midRange - 55) * 1.1), 4, 88),
    shotThree: clamp(Math.max(4, (subRatings.threePoint - 42) * 1.35), 2, 95),
    shotPost: clamp(isBig ? (subRatings.postControl - 45) * 1.4 : 12, 4, 90),
    drive: clamp(22 + (subRatings.drivingLayup - 55) * 1.1, 10, 94),
    pullUp: clamp(14 + (subRatings.offDribbleShot - 50) * 1.15, 4, 92),
    catchAndShoot: clamp(35 + (subRatings.threePoint - 60) * 1.1, 6, 94),
    stepBack: clamp(10 + (subRatings.offDribbleShot - 58) * 1.2, 2, 90),
    drawFoul: clamp(20 + (subRatings.drawFoul - 52) * 1.15, 8, 92),
    touches: clamp(25 + (player.ovr - 65) * 2.1, 18, 96),
    passOut: clamp(20 + (subRatings.passVision - 50) * 1.35, 14, 94),
    pickAndRoll: clamp(25 + (subRatings.ballHandle - 55) * 1.1, 12, 94),
    transition: clamp(24 + (subRatings.speed - 58) * 1.3, 14, 94),
    contestShot: clamp(32 + (Math.max(subRatings.perimeterDef, subRatings.interiorDef) - 55) * 1.2, 22, 94),
    passInterception: clamp(18 + (subRatings.steal - 55) * 1.4, 12, 94),
    onBallSteal: clamp(16 + (subRatings.steal - 58) * 1.4, 10, 92),
    crashGlass: clamp(14 + (subRatings.offRebound - 45) * 1.3, 8, 94),
  };

  // DNP-CD / Rookie / Bench NEVER penalized in durability (76..86 baseline)
  const hiddenProfile: PlayerHiddenProfile = player.hiddenProfile ?? {
    durability: clamp((age <= 26 ? 82 : age <= 31 ? 80 : 76) + h1 * 4, 74, 87),
    injuryProneArea: 'none',
    potential: clamp(
      age <= 20 ? player.ovr + 10 : age <= 22 ? player.ovr + 7 : age <= 24 ? player.ovr + 3 : player.ovr,
      player.ovr,
      97
    ),
    workEthic: clamp(82 + h2 * 10, 62, 96),
    peakAge: clamp(28 + h1 * 1.5, 26, 30),
    declineSlope: Number((1.0 + h2 * 0.16).toFixed(2)),
    clutch: clamp(player.ovr - 2 + h1 * 6, 52, 96),
    tendencies,
  };

  const badges = player.badges ?? evaluateBadges(subRatings, tendencies, hiddenProfile, pos);
  return { subRatings, badges, hiddenProfile };
}

const TIER_ORDER: BadgeTier[] = ['bronze', 'silver', 'gold', 'hof'];

function downgradeTier(tier: BadgeTier, steps: number): BadgeTier | null {
  const idx = TIER_ORDER.indexOf(tier) - steps;
  return idx >= 0 ? TIER_ORDER[idx] : null;
}

/**
 * Re-evaluate badges after offseason progression or aging cliff.
 * - Youth growth naturally unlocks / promotes badges as subRatings rise.
 * - Aging cliff (age 32+ slasher/glass major injury) forces -1..-2 drop on physical badges
 *   while preserving skill/mental badges (shooting, post, IQ, boxout).
 */
export function evolvePlayerBadgesOnProgression(
  prevBadges: PlayerBadge[],
  nextSub: PlayerSubRatings,
  tend: PlayerTendencies,
  hidden: Pick<PlayerHiddenProfile, 'clutch'>,
  pos: string,
  hadAgingCliff: boolean
): { nextBadges: PlayerBadge[]; badgeChanges: string[] } {
  const evaluated = evaluateBadges(nextSub, tend, hidden, pos);
  const evalMap = new Map<BadgeId, BadgeTier>(evaluated.map((b) => [b.id, b.tier]));
  const prevMap = new Map<BadgeId, BadgeTier>(prevBadges.map((b) => [b.id, b.tier]));

  // Apply explicit physical badge cliff drop on 32+ major injury
  if (hadAgingCliff) {
    for (const [bid, tier] of Array.from(evalMap.entries())) {
      const def = BADGE_CATALOG[bid];
      if (def.agingClass === 'physical') {
        const dropped = downgradeTier(tier, 2);
        if (dropped) evalMap.set(bid, dropped);
        else evalMap.delete(bid);
      } else if (def.agingClass === 'mixed') {
        const dropped = downgradeTier(tier, 1);
        if (dropped) evalMap.set(bid, dropped);
        else evalMap.delete(bid);
      }
    }
  }

  // Skill & mental badges show realistic veteran stickiness (never drop >1 tier in a single summer)
  for (const [bid, prevTier] of prevMap.entries()) {
    const def = BADGE_CATALOG[bid];
    if (def.agingClass === 'skill' || def.agingClass === 'mental') {
      const nextTier = evalMap.get(bid);
      const prevRank = BADGE_TIER_META[prevTier].rank;
      const nextRank = nextTier ? BADGE_TIER_META[nextTier].rank : 0;
      if (prevRank - nextRank > 1) {
        const floorTier = downgradeTier(prevTier, 1);
        if (floorTier) evalMap.set(bid, floorTier);
      }
    }
  }

  const nextBadges: PlayerBadge[] = Array.from(evalMap.entries())
    .map(([id, tier]) => ({ id, tier }))
    .sort(
      (a, b) =>
        BADGE_TIER_META[b.tier].rank - BADGE_TIER_META[a.tier].rank ||
        a.id.localeCompare(b.id)
    )
    .slice(0, 14);

  const nextMap = new Map<BadgeId, BadgeTier>(nextBadges.map((b) => [b.id, b.tier]));
  const badgeChanges: string[] = [];

  for (const [bid, nextTier] of nextMap.entries()) {
    const prevTier = prevMap.get(bid);
    const bName = BADGE_CATALOG[bid].name;
    const tLabel = BADGE_TIER_META[nextTier].label;
    if (!prevTier) {
      badgeChanges.push(`+${bName}(${tLabel})`);
    } else if (BADGE_TIER_META[nextTier].rank > BADGE_TIER_META[prevTier].rank) {
      badgeChanges.push(`▲${bName}(${BADGE_TIER_META[prevTier].shortLabel}→${BADGE_TIER_META[nextTier].shortLabel})`);
    } else if (BADGE_TIER_META[nextTier].rank < BADGE_TIER_META[prevTier].rank) {
      badgeChanges.push(`▼${bName}(${BADGE_TIER_META[prevTier].shortLabel}→${BADGE_TIER_META[nextTier].shortLabel})`);
    }
  }
  for (const [bid, prevTier] of prevMap.entries()) {
    if (!nextMap.has(bid)) {
      badgeChanges.push(`-${BADGE_CATALOG[bid].name}(${BADGE_TIER_META[prevTier].shortLabel} 상실)`);
    }
  }

  return { nextBadges, badgeChanges: badgeChanges.slice(0, 5) };
}

/**
 * Calibrated in-game modifiers derived from a player's active 36-badge set.
 * Intentionally bounded so 5-season NBA scoring (~112-116 PPG) stays 100/100 realistic.
 */
export function computePlayerBadgeMatchModifiers(player: Player): BadgeMatchModifiers {
  const badges = player.badges ?? [];
  const mods: BadgeMatchModifiers = {
    offBonus: 0,
    defBonus: 0,
    threeBonus: 0,
    rimBonus: 0,
    midBonus: 0,
    ftaMult: 1.0,
    astBonus: 0,
    teamDimerBonus: 0,
    stlBonus: 0,
    blkBonus: 0,
    rebBonus: 0,
    fatigueMult: 1.0,
    clutchBonus: 0,
  };

  for (const b of badges) {
    const w = BADGE_TIER_META[b.tier]?.rank ?? 1; // 1..4
    switch (b.id) {
      case 'limitless_range':
        mods.threeBonus += w * 0.006;
        mods.offBonus += w * 0.002;
        break;
      case 'set_shot_specialist':
        mods.threeBonus += w * 0.0065;
        break;
      case 'deadeye':
        mods.threeBonus += w * 0.0035;
        mods.midBonus += w * 0.0055;
        break;
      case 'shifty_shooter':
        mods.midBonus += w * 0.006;
        mods.offBonus += w * 0.0025;
        break;
      case 'clutch_shooter':
        mods.clutchBonus += w * 0.011;
        break;
      case 'slippery_off_ball':
        mods.threeBonus += w * 0.004;
        mods.offBonus += w * 0.0015;
        break;
      case 'posterizer':
      case 'aerial_wizard':
        mods.rimBonus += w * 0.006;
        mods.offBonus += w * 0.002;
        break;
      case 'paint_prodigy':
      case 'layup_mixmaster':
      case 'post_powerhouse':
        mods.rimBonus += w * 0.0055;
        mods.offBonus += w * 0.002;
        break;
      case 'physical_finisher':
        mods.rimBonus += w * 0.004;
        mods.ftaMult += w * 0.032;
        break;
      case 'dimer':
        mods.teamDimerBonus += w * 0.0055;
        mods.astBonus += w * 0.025;
        break;
      case 'versatile_visionary':
      case 'post_playmaker':
      case 'bail_out':
        mods.astBonus += w * 0.022;
        mods.offBonus += w * 0.0015;
        break;
      case 'handles_for_days':
      case 'ankle_assassin':
      case 'lightning_launch':
      case 'strong_handle':
      case 'transition_takeover':
        mods.offBonus += w * 0.0025;
        break;
      case 'paint_patroller':
        mods.defBonus += w * 0.0065;
        mods.blkBonus += w * 0.05;
        break;
      case 'high_flying_denier':
      case 'pogo_stick':
        mods.blkBonus += w * 0.04;
        mods.defBonus += w * 0.0025;
        break;
      case 'on_ball_menace':
      case 'challenger':
      case 'pick_dodger':
      case 'immovable_enforcer':
        mods.defBonus += w * 0.0045;
        break;
      case 'interceptor':
      case 'glove':
        mods.stlBonus += w * 0.045;
        mods.defBonus += w * 0.003;
        break;
      case 'workhorse':
        mods.fatigueMult -= w * 0.04; // 0.96 -> 0.84
        break;
      case 'rebound_chaser':
      case 'boxout_beast':
      case 'putback_boss':
      case 'off_glass_hunter':
        mods.rebBonus += w * 0.032;
        break;
      case 'break_starter':
        mods.astBonus += w * 0.015;
        mods.rebBonus += w * 0.012;
        break;
    }
  }

  mods.offBonus = Math.min(0.055, mods.offBonus);
  mods.defBonus = Math.min(0.055, mods.defBonus);
  mods.threeBonus = Math.min(0.042, mods.threeBonus);
  mods.rimBonus = Math.min(0.05, mods.rimBonus);
  mods.midBonus = Math.min(0.042, mods.midBonus);
  mods.ftaMult = Math.min(1.16, mods.ftaMult);
  mods.astBonus = Math.min(0.16, mods.astBonus);
  mods.teamDimerBonus = Math.min(0.025, mods.teamDimerBonus);
  mods.stlBonus = Math.min(0.24, mods.stlBonus);
  mods.blkBonus = Math.min(0.28, mods.blkBonus);
  mods.rebBonus = Math.min(0.18, mods.rebBonus);
  mods.fatigueMult = Math.max(0.80, mods.fatigueMult);
  mods.clutchBonus = Math.min(0.05, mods.clutchBonus);

  return mods;
}
