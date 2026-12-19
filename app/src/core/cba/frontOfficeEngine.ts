import type {
  ActivityLog,
  CBAConfig,
  FrontOfficeState,
  InboxMessage,
  NbaCupState,
  OwnerArchetype,
  OwnerGoal,
  PlayoffState,
  StaffMember,
  StaffRole,
  Team,
} from '../../types/game';
import { formatMillions } from '../../utils/format';

function getConferenceRank(allTeams: Team[], team: Team): number {
  const sorted = allTeams
    .filter((t) => t.conference === team.conference)
    .sort((a, b) => {
      const pctA = a.wins / Math.max(1, a.wins + a.losses);
      const pctB = b.wins / Math.max(1, b.wins + b.losses);
      if (pctB !== pctA) return pctB - pctA;
      return b.pointsFor - b.pointsAgainst - (a.pointsFor - a.pointsAgainst);
    });
  return sorted.findIndex((t) => t.id === team.id) + 1;
}

const TEAM_OWNERS: Record<string, string> = {
  BOS: 'Bill Chisholm (Boston Basketball Partners)',
  BKN: 'Joe Tsai',
  NYK: 'James Dolan',
  PHI: 'Josh Harris',
  TOR: 'MLSE Ownership Group',
  CHI: 'Jerry Reinsdorf',
  CLE: 'Dan Gilbert',
  DET: 'Tom Gores',
  IND: 'Herb Simon',
  MIL: 'Wes Edens & Jimmy Haslam',
  ATL: 'Tony Ressler',
  CHA: 'Rick Schnall & Gabe Plotkin',
  MIA: 'Micky Arison',
  ORL: 'DeVos Family',
  WAS: 'Ted Leonsis',
  DEN: 'Stan & Josh Kroenke',
  MIN: 'Marc Lore & Alex Rodriguez',
  OKC: 'Clay Bennett',
  POR: 'Jody Allen (Vulcan Sports)',
  UTA: 'Ryan Smith',
  GSW: 'Joe Lacob & Peter Guber',
  LAC: 'Steve Ballmer',
  LAL: 'Jeanie Buss & Mark Walter',
  PHX: 'Mat Ishbia',
  SAC: 'Vivek Ranadivé',
  DAL: 'Patrick Dumont & Adelson Family',
  HOU: 'Tilman Fertitta',
  MEM: 'Robert Pera',
  NOP: 'Gayle Benson',
  SAS: 'Peter J. Holt',
};

export function getStaffRoleLabel(role: StaffRole): string {
  switch (role) {
    case 'head_coach':
      return '감독 (Head Coach)';
    case 'offense_coord':
      return '공격 코디네이터 (OC)';
    case 'defense_coord':
      return '수비 코디네이터 (DC)';
    case 'medical_director':
      return '메디컬 디렉터';
    case 'player_dev':
      return '선수 육성 수석코치';
  }
}

export function getOwnerArchetypeMeta(archetype: OwnerArchetype): {
  title: string;
  philosophy: string;
  badgeClass: string;
  defaultBudget: number;
} {
  switch (archetype) {
    case 'win_now':
      return {
        title: '우승 올인형 (Win-Now Mandate)',
        philosophy: '럭셔리 택스를 감수하더라도 즉각적인 파이널 우승과 상위 시드를 강력히 요구합니다.',
        badgeClass: 'badge-red',
        defaultBudget: 30_000_000,
      };
    case 'sustainable_contender':
      return {
        title: '균형 컨텐더형 (Sustainable Contender)',
        philosophy: '플레이오프 경쟁력과 2차 에이프런 회피·장기 자산 관리를 균형 있게 요구합니다.',
        badgeClass: 'badge-sky',
        defaultBudget: 26_000_000,
      };
    case 'tax_saver':
      return {
        title: '수익 · 택스 절감형 (Tax Discipline)',
        philosophy: '럭셔리 택스 절감과 재정 건전성을 최우선하며, 합리적 비용으로 플레이인 이상을 기대합니다.',
        badgeClass: 'badge-amber',
        defaultBudget: 22_000_000,
      };
    default:
      return {
        title: '리빌딩 · 육성형 (Youth & Draft Core)',
        philosophy: '단기 승패보다 24세 이하 유망주 육성, 1라운드 픽 축적, 샐러리캡 유연성을 중시합니다.',
        badgeClass: 'badge-green',
        defaultBudget: 20_000_000,
      };
  }
}

export function resolveOwnerArchetype(team: Team): OwnerArchetype {
  const dir = team.gm.direction.toLowerCase();
  const fin = team.gm.financeStyle.toLowerCase();

  if (fin.includes('tax conscious')) return 'tax_saver';
  if (dir.includes('rebuilder') || dir === 'young core') return 'rebuilder';
  if (dir.includes('contender') && fin.includes('win-now')) return 'win_now';
  if (dir.includes('win-now') && fin.includes('win-now')) return 'win_now';
  if (dir.includes('contender')) return 'sustainable_contender';
  return 'tax_saver';
}

function getDefaultCoachRating(archetype: string, teamOvr: number): number {
  const base = teamOvr >= 82 ? 84 : teamOvr >= 80 ? 81 : 78;
  if (archetype === 'Defensive Mastermind' || archetype === 'Analytics Disciple') return Math.min(92, base + 2);
  if (archetype === 'Offensive Guru' || archetype === 'System Coach') return Math.min(91, base + 1);
  return base;
}

/**
 * Ensures a team has complete Head Coach metadata and all 4 assistant/medical/dev staff slots.
 */
export function ensureTeamStaff(team: Team): Team {
  const coachRating = team.coach.rating ?? getDefaultCoachRating(team.coach.archetype, team.teamOvr);
  const coachSalary =
    team.coach.salary ??
    Math.round((5_000_000 + Math.max(0, coachRating - 75) * 450_000) / 100_000) * 100_000;
  const coachYears = team.coach.yearsLeft ?? 3;

  const existing = team.staff ?? {};
  const tier = team.teamOvr >= 82 ? 80 : team.teamOvr >= 80 ? 77 : 74;

  const staff: Record<Exclude<StaffRole, 'head_coach'>, StaffMember> = {
    offense_coord: existing.offense_coord ?? {
      id: `staff-oc-${team.id}`,
      name: `${team.abbr} 수석 공격 코치`,
      role: 'offense_coord',
      archetype: 'Spacing Specialist',
      rating: tier,
      salary: 2_800_000,
      yearsLeft: 2,
      specialty: '하프코트 오펜스 · 스페이싱 설계',
      offBonus: Number((0.4 + (tier - 72) * 0.08).toFixed(2)),
      defBonus: 0,
      devBonus: 0.2,
      medBonus: 0,
    },
    defense_coord: existing.defense_coord ?? {
      id: `staff-dc-${team.id}`,
      name: `${team.abbr} 수석 수비 코치`,
      role: 'defense_coord',
      archetype: 'Scheme Architect',
      rating: tier,
      salary: 2_600_000,
      yearsLeft: 2,
      specialty: '림 프로텍션 · 로테이션 수비',
      offBonus: 0,
      defBonus: Number((0.4 + (tier - 72) * 0.08).toFixed(2)),
      devBonus: 0.1,
      medBonus: 0,
    },
    medical_director: existing.medical_director ?? {
      id: `staff-med-${team.id}`,
      name: `${team.abbr} 메디컬 디렉터`,
      role: 'medical_director',
      archetype: 'Sports Science',
      rating: tier,
      salary: 2_200_000,
      yearsLeft: 2,
      specialty: '피로 회복 · 부상 예방 관리',
      offBonus: 0,
      defBonus: 0,
      devBonus: 0,
      medBonus: Math.round(6 + (tier - 72) * 0.75),
    },
    player_dev: existing.player_dev ?? {
      id: `staff-dev-${team.id}`,
      name: `${team.abbr} 육성 디렉터`,
      role: 'player_dev',
      archetype: 'Skill Trainer',
      rating: tier,
      salary: 2_000_000,
      yearsLeft: 2,
      specialty: '유망주 슈팅·핸들링 성장 가속',
      offBonus: 0.1,
      defBonus: 0.1,
      devBonus: Number((0.5 + (tier - 72) * 0.1).toFixed(2)),
      medBonus: 0,
    },
  };

  return {
    ...team,
    coach: {
      ...team.coach,
      rating: coachRating,
      salary: coachSalary,
      yearsLeft: coachYears,
    },
    staff,
  };
}

export interface TeamStaffSynergy {
  offBonus: number;
  defBonus: number;
  devBonus: number;
  medBonus: number; // % reduction on fatigue gain & injury odds (0..28)
  totalStaffPayroll: number;
  headCoachSalary: number;
  assistantPayroll: number;
}

export function computeTeamStaffSynergy(team: Team): TeamStaffSynergy {
  const hcRating = team.coach.rating ?? 80;
  const hcSalary = team.coach.salary ?? 7_000_000;
  // Rating delta relative to league baseline 80
  const hcScale = (hcRating - 78) * 0.14;

  const s = team.staff ?? {};
  const list = [s.offense_coord, s.defense_coord, s.medical_director, s.player_dev].filter(
    (m): m is StaffMember => Boolean(m)
  );

  const offBonus = Number(
    Math.max(0, hcScale * 0.6 + list.reduce((acc, m) => acc + m.offBonus, 0)).toFixed(2)
  );
  const defBonus = Number(
    Math.max(0, hcScale * 0.6 + list.reduce((acc, m) => acc + m.defBonus, 0)).toFixed(2)
  );
  const devBonus = Number(
    Math.max(0, (team.coach.archetype === 'Player Whisperer' ? 0.5 : 0.1) + list.reduce((acc, m) => acc + m.devBonus, 0)).toFixed(2)
  );
  const medBonus = Math.min(28, Math.max(0, Math.round(list.reduce((acc, m) => acc + m.medBonus, 0))));
  const assistantPayroll = list.reduce((acc, m) => acc + m.salary, 0);

  return {
    offBonus,
    defBonus,
    devBonus,
    medBonus,
    totalStaffPayroll: hcSalary + assistantPayroll,
    headCoachSalary: hcSalary,
    assistantPayroll,
  };
}

const FA_COACH_POOL: StaffMember[] = [
  {
    id: 'hc-fa-malone',
    name: 'Michael Malone',
    role: 'head_coach',
    archetype: 'System Coach',
    rating: 91,
    salary: 10_500_000,
    yearsLeft: 4,
    specialty: '우승 경력 · 플레이오프 하프코트 운영',
    offBonus: 1.2,
    defBonus: 1.1,
    devBonus: 0.4,
    medBonus: 0,
  },
  {
    id: 'hc-fa-thibodeau',
    name: 'Tom Thibodeau',
    role: 'head_coach',
    archetype: 'Defensive Mastermind',
    rating: 89,
    salary: 9_800_000,
    yearsLeft: 3,
    specialty: '강력한 림 수비 · 정규시즌 승률 극대화',
    offBonus: 0.5,
    defBonus: 1.8,
    devBonus: 0.2,
    medBonus: 0,
  },
  {
    id: 'hc-fa-budenholzer',
    name: 'Mike Budenholzer',
    role: 'head_coach',
    archetype: 'Analytics Disciple',
    rating: 88,
    salary: 9_200_000,
    yearsLeft: 3,
    specialty: '5-아웃 스페이싱 · 드롭 수비 정석',
    offBonus: 1.3,
    defBonus: 1.0,
    devBonus: 0.3,
    medBonus: 0,
  },
  {
    id: 'hc-fa-vogel',
    name: 'Frank Vogel',
    role: 'head_coach',
    archetype: 'Defensive Mastermind',
    rating: 86,
    salary: 8_000_000,
    yearsLeft: 3,
    specialty: '버티컬 림 프로텍션 · 우승 경험',
    offBonus: 0.4,
    defBonus: 1.6,
    devBonus: 0.2,
    medBonus: 0,
  },
  {
    id: 'hc-fa-cassell',
    name: 'Sam Cassell',
    role: 'head_coach',
    archetype: 'Offensive Guru',
    rating: 85,
    salary: 6_800_000,
    yearsLeft: 4,
    specialty: '가드진 득점 폭발 · 클러치 패턴',
    offBonus: 1.5,
    defBonus: 0.5,
    devBonus: 0.7,
    medBonus: 0,
  },
  {
    id: 'hc-fa-hammon',
    name: 'Becky Hammon',
    role: 'head_coach',
    archetype: 'Analytics Disciple',
    rating: 86,
    salary: 6_500_000,
    yearsLeft: 4,
    specialty: '모션 볼무브먼트 · 라커룸 소통 탁월',
    offBonus: 1.3,
    defBonus: 0.9,
    devBonus: 0.8,
    medBonus: 0,
  },
  {
    id: 'hc-fa-quinn',
    name: 'Chris Quinn',
    role: 'head_coach',
    archetype: 'System Coach',
    rating: 83,
    salary: 5_500_000,
    yearsLeft: 4,
    specialty: '마이애미 컬처 · 규율과 전술 완성도',
    offBonus: 0.8,
    defBonus: 1.2,
    devBonus: 0.6,
    medBonus: 0,
  },
  {
    id: 'hc-fa-borrego',
    name: 'James Borrego',
    role: 'head_coach',
    archetype: 'Offensive Guru',
    rating: 82,
    salary: 5_200_000,
    yearsLeft: 3,
    specialty: '고템포 트랜지션 · 젊은 가드 육성',
    offBonus: 1.4,
    defBonus: 0.3,
    devBonus: 0.9,
    medBonus: 0,
  },
];

const FA_STAFF_POOL: StaffMember[] = [
  // Offensive Coordinators
  {
    id: 'st-oc-dantoni',
    name: "Mike D'Antoni",
    role: 'offense_coord',
    archetype: 'Pace & Space Master',
    rating: 94,
    salary: 5_600_000,
    yearsLeft: 2,
    specialty: '7초 오펜스 · 3PT 볼륨 및 1옵션 효율 극대화',
    offBonus: 1.9,
    defBonus: 0,
    devBonus: 0.3,
    medBonus: 0,
  },
  {
    id: 'st-oc-stots',
    name: 'Terry Stotts',
    role: 'offense_coord',
    archetype: 'Pick & Roll Architect',
    rating: 88,
    salary: 4_100_000,
    yearsLeft: 3,
    specialty: '플로우 오펜스 · 슈터 오프볼 스크린',
    offBonus: 1.4,
    defBonus: 0,
    devBonus: 0.2,
    medBonus: 0,
  },
  {
    id: 'st-oc-lee-j',
    name: 'Adrian Griffin Jr.',
    role: 'offense_coord',
    archetype: 'Modern Spacing',
    rating: 82,
    salary: 2_900_000,
    yearsLeft: 3,
    specialty: '트랜지션 얼리 오펜스 · 코너 3PT',
    offBonus: 1.0,
    defBonus: 0.1,
    devBonus: 0.4,
    medBonus: 0,
  },
  // Defensive Coordinators
  {
    id: 'st-dc-mcmillan',
    name: 'Nate McMillan',
    role: 'defense_coord',
    archetype: 'Half-Court Lockdown',
    rating: 92,
    salary: 5_200_000,
    yearsLeft: 2,
    specialty: '외곽 압박 · 파울 관리 및 턴오버 유도',
    offBonus: 0,
    defBonus: 1.85,
    devBonus: 0.2,
    medBonus: 0,
  },
  {
    id: 'st-dc-clifford',
    name: 'Steve Clifford',
    role: 'defense_coord',
    archetype: 'Rim & Rebound Anchor',
    rating: 88,
    salary: 4_000_000,
    yearsLeft: 3,
    specialty: '수비 리바운드 통제 · 드롭 커버리지',
    offBonus: 0,
    defBonus: 1.45,
    devBonus: 0.1,
    medBonus: 0,
  },
  {
    id: 'st-dc-pierce',
    name: 'Lloyd Pierce',
    role: 'defense_coord',
    archetype: 'Switch & Wing Press',
    rating: 83,
    salary: 3_000_000,
    yearsLeft: 3,
    specialty: '스위치 올 수비 · 윙 디펜스 강화',
    offBonus: 0.1,
    defBonus: 1.05,
    devBonus: 0.3,
    medBonus: 0,
  },
  // Medical Directors
  {
    id: 'st-med-carter',
    name: 'Dr. Aaron Nelson',
    role: 'medical_director',
    archetype: 'Bio-Mechanics Guru',
    rating: 95,
    salary: 4_800_000,
    yearsLeft: 3,
    specialty: '피로 누적 -22% · 연조직 부상 위험 대폭 경감',
    offBonus: 0,
    defBonus: 0,
    devBonus: 0,
    medBonus: 22,
  },
  {
    id: 'st-med-kim',
    name: 'Dr. Judy Seto',
    role: 'medical_director',
    archetype: 'Rehab & Longevity',
    rating: 90,
    salary: 3_800_000,
    yearsLeft: 3,
    specialty: '베테랑 피로 회복 -17% · 재활 복귀 안정화',
    offBonus: 0,
    defBonus: 0,
    devBonus: 0,
    medBonus: 17,
  },
  {
    id: 'st-med-sato',
    name: 'Dr. Marcus Reyes',
    role: 'medical_director',
    archetype: 'Load Science Lab',
    rating: 84,
    salary: 2_700_000,
    yearsLeft: 3,
    specialty: '백투백 연전 피로 -12% · 컨디셔닝',
    offBonus: 0,
    defBonus: 0,
    devBonus: 0,
    medBonus: 12,
  },
  // Player Development
  {
    id: 'st-dev-engelland',
    name: 'Chip Engelland',
    role: 'player_dev',
    archetype: 'Shooting Doctor',
    rating: 96,
    salary: 4_600_000,
    yearsLeft: 3,
    specialty: '유망주 3PT·슈팅 폼 개조 · 오프시즌 OVR 성장 대폭 ↑',
    offBonus: 0.4,
    defBonus: 0,
    devBonus: 2.1,
    medBonus: 0,
  },
  {
    id: 'st-dev-handy',
    name: 'Phil Handy',
    role: 'player_dev',
    archetype: 'Ball-Handling & Wing Dev',
    rating: 91,
    salary: 3_700_000,
    yearsLeft: 3,
    specialty: '윙·가드 볼핸들링 & 1대1 스킬 성장 가속',
    offBonus: 0.3,
    defBonus: 0.2,
    devBonus: 1.6,
    medBonus: 0,
  },
  {
    id: 'st-dev-nori',
    name: 'Rico Hines',
    role: 'player_dev',
    archetype: 'Young Core Lab',
    rating: 85,
    salary: 2_600_000,
    yearsLeft: 3,
    specialty: '루키·2년차 실전 감각 및 수비 IQ 향상',
    offBonus: 0.1,
    defBonus: 0.2,
    devBonus: 1.2,
    medBonus: 0,
  },
];

function countFirstRoundPicks(team: Team): number {
  return Object.values(team.picks.firstRound).filter(
    (desc) => desc && !desc.includes('없음') && !desc.includes('전송 완료')
  ).length;
}

export function buildOwnerGoalsForSeason(
  archetype: OwnerArchetype,
  team: Team,
  cba: CBAConfig
): OwnerGoal[] {
  const youthCount = team.players.filter((p) => !p.isTwoWay && p.age <= 24).length;
  const firstPicks = countFirstRoundPicks(team);

  if (archetype === 'win_now') {
    return [
      {
        id: 'goal-winnow-wins',
        category: 'wins',
        title: '정규시즌 50승 이상 & 상위 시드 확보',
        description: '우승 후보답게 정규시즌 50승 이상을 달성하고 홈코트 어드밴티지를 확보하세요.',
        targetLabel: '50승 이상',
        currentLabel: `${team.wins}승 ${team.losses}패`,
        progressPct: Math.min(100, Math.round((team.wins / 50) * 100)),
        status: team.wins >= 50 ? 'achieved' : 'in_progress',
        trustReward: 12,
        trustPenalty: 14,
      },
      {
        id: 'goal-winnow-po',
        category: 'playoffs',
        title: '플레이오프 컨퍼런스 세미파이널(2R) 이상 진출',
        description: '최소 플레이오프 1라운드를 통과해 우승 경쟁력을 증명해야 합니다.',
        targetLabel: 'PO 2라운드 이상',
        currentLabel: '정규시즌 진행 중',
        progressPct: 0,
        status: 'in_progress',
        trustReward: 16,
        trustPenalty: 16,
      },
      {
        id: 'goal-winnow-cup',
        category: 'nba_cup',
        title: 'Emirates NBA 컵 8강 녹아웃 진출',
        description: '11월 조별리그를 돌파해 12월 토너먼트 무대에 구단 위상을 높이세요.',
        targetLabel: 'NBA 컵 8강+',
        currentLabel: '조별리그 대기',
        progressPct: 0,
        status: 'in_progress',
        trustReward: 8,
        trustPenalty: 5,
      },
      {
        id: 'goal-winnow-roster',
        category: 'roster',
        title: '팀 종합 전력 OVR 81+ 컨텐더 스쿼드 유지',
        description: '트레이드/FA로 핵심 스타와 롤플레이어 전력을 최상위권으로 유지하세요.',
        targetLabel: '팀 OVR 81+',
        currentLabel: `현재 OVR ${team.teamOvr}`,
        progressPct: Math.min(100, Math.round((team.teamOvr / 81) * 100)),
        status: team.teamOvr >= 81 ? 'achieved' : 'in_progress',
        trustReward: 6,
        trustPenalty: 8,
      },
    ];
  }

  if (archetype === 'sustainable_contender') {
    return [
      {
        id: 'goal-sust-wins',
        category: 'wins',
        title: '정규시즌 46승 이상 & 플레이오프 직행',
        description: '플레이인을 거치지 않고 컨퍼런스 상위 6위 이내로 포스트시즌에 안착하세요.',
        targetLabel: '46승 · 6위 이내',
        currentLabel: `${team.wins}승 ${team.losses}패`,
        progressPct: Math.min(100, Math.round((team.wins / 46) * 100)),
        status: team.wins >= 46 ? 'achieved' : 'in_progress',
        trustReward: 12,
        trustPenalty: 12,
      },
      {
        id: 'goal-sust-fin',
        category: 'finance',
        title: '2차 에이프런 미만 재정 건전성 유지',
        description: `트레이드·픽 동결 제재를 피하기 위해 페이롤을 ${formatMillions(cba.secondApron)} 아래로 관리하세요.`,
        targetLabel: `${formatMillions(cba.secondApron)} 미만`,
        currentLabel: `현재 ${formatMillions(team.payroll)}`,
        progressPct: team.payroll < cba.secondApron ? 100 : 40,
        status: team.payroll < cba.secondApron ? 'achieved' : 'at_risk',
        trustReward: 10,
        trustPenalty: 12,
      },
      {
        id: 'goal-sust-po',
        category: 'playoffs',
        title: '플레이오프 1라운드 진출 확정',
        description: '포스트시즌 본선 무대에 진출해 지속 가능한 강팀 기조를 이어가세요.',
        targetLabel: 'PO 본선 진출',
        currentLabel: '정규시즌 진행 중',
        progressPct: 0,
        status: 'in_progress',
        trustReward: 10,
        trustPenalty: 10,
      },
      {
        id: 'goal-sust-youth',
        category: 'youth',
        title: '24세 이하 핵심 영건 3명 이상 로스터 유지',
        description: '지속 우승을 위해 젊은 코어 자산을 3명 이상 보유·육성하세요.',
        targetLabel: 'U-24 선수 3명+',
        currentLabel: `현재 ${youthCount}명`,
        progressPct: Math.min(100, Math.round((youthCount / 3) * 100)),
        status: youthCount >= 3 ? 'achieved' : 'at_risk',
        trustReward: 6,
        trustPenalty: 6,
      },
    ];
  }

  if (archetype === 'tax_saver') {
    const targetCap = team.payroll > cba.firstApron ? cba.firstApron : cba.luxuryTax;
    const capLabel = team.payroll > cba.firstApron ? '1차 에이프런 미만' : '럭셔리 택스 회피';
    return [
      {
        id: 'goal-tax-payroll',
        category: 'finance',
        title: `${capLabel} — 페이롤 절감 목표`,
        description: `구단 수익성 확보를 위해 팀 페이롤을 ${formatMillions(targetCap)} 이하로 관리하세요.`,
        targetLabel: `${formatMillions(targetCap)} 이하`,
        currentLabel: `현재 ${formatMillions(team.payroll)}`,
        progressPct: team.payroll <= targetCap ? 100 : Math.max(25, Math.round((targetCap / Math.max(1, team.payroll)) * 90)),
        status: team.payroll <= targetCap ? 'achieved' : 'at_risk',
        trustReward: 14,
        trustPenalty: 15,
      },
      {
        id: 'goal-tax-wins',
        category: 'wins',
        title: '정규시즌 38승 이상 & 플레이인 경쟁력 유지',
        description: '지출을 통제하면서도 팬 흥행과 플레이인(10위 이내) 경쟁을 유지하세요.',
        targetLabel: '38승 · 10위 이내',
        currentLabel: `${team.wins}승 ${team.losses}패`,
        progressPct: Math.min(100, Math.round((team.wins / 38) * 100)),
        status: team.wins >= 38 ? 'achieved' : 'in_progress',
        trustReward: 10,
        trustPenalty: 10,
      },
      {
        id: 'goal-tax-picks',
        category: 'roster',
        title: '미래 1라운드 드래프트 픽 3장 이상 보존',
        description: '무리한 미래 픽 유출을 막고 중장기 샐러리 효율을 확보하세요.',
        targetLabel: '1R 픽 3장+',
        currentLabel: `현재 ${firstPicks}장`,
        progressPct: Math.min(100, Math.round((firstPicks / 3) * 100)),
        status: firstPicks >= 3 ? 'achieved' : 'at_risk',
        trustReward: 8,
        trustPenalty: 8,
      },
      {
        id: 'goal-tax-cup',
        category: 'nba_cup',
        title: 'Emirates NBA 컵 조별리그 2승 이상',
        description: '전국 중계 경기인 NBA 컵에서 구단 브랜드 가치를 끌어올리세요.',
        targetLabel: '조별 2승+',
        currentLabel: '조별리그 대기',
        progressPct: 0,
        status: 'in_progress',
        trustReward: 6,
        trustPenalty: 4,
      },
    ];
  }

  // Rebuilder
  return [
    {
      id: 'goal-reb-youth',
      category: 'youth',
      title: '24세 이하 유망주 5명 이상 집중 육성',
      description: '프랜차이즈 미래를 책임질 젊은 선수들로 코어 로스터를 채우세요.',
      targetLabel: 'U-24 선수 5명+',
      currentLabel: `현재 ${youthCount}명`,
      progressPct: Math.min(100, Math.round((youthCount / 5) * 100)),
      status: youthCount >= 5 ? 'achieved' : 'in_progress',
      trustReward: 14,
      trustPenalty: 12,
    },
    {
      id: 'goal-reb-picks',
      category: 'roster',
      title: '미래 1라운드 드래프트 픽 4장 이상 확보',
      description: '트레이드와 자산 관리를 통해 드래프트 픽 자산을 풍부하게 쌓으세요.',
      targetLabel: '1R 픽 4장+',
      currentLabel: `현재 ${firstPicks}장`,
      progressPct: Math.min(100, Math.round((firstPicks / 4) * 100)),
      status: firstPicks >= 4 ? 'achieved' : 'in_progress',
      trustReward: 12,
      trustPenalty: 10,
    },
    {
      id: 'goal-reb-fin',
      category: 'finance',
      title: '럭셔리 택스 완전 회피 (캡 유연성 확보)',
      description: `리빌딩 중 불필요한 세금을 피하고 ${formatMillions(cba.luxuryTax)} 이하 페이롤을 유지하세요.`,
      targetLabel: `${formatMillions(cba.luxuryTax)} 이하`,
      currentLabel: `현재 ${formatMillions(team.payroll)}`,
      progressPct: team.payroll <= cba.luxuryTax ? 100 : 40,
      status: team.payroll <= cba.luxuryTax ? 'achieved' : 'at_risk',
      trustReward: 10,
      trustPenalty: 12,
    },
    {
      id: 'goal-reb-wins',
      category: 'wins',
      title: '최소 26승 이상 — 패배 문화 방지',
      description: '육성 기조 속에서도 젊은 선수들이 경쟁력과 승리 경험을 쌓게 하세요.',
      targetLabel: '26승 이상',
      currentLabel: `${team.wins}승 ${team.losses}패`,
      progressPct: Math.min(100, Math.round((team.wins / 26) * 100)),
      status: team.wins >= 26 ? 'achieved' : 'in_progress',
      trustReward: 6,
      trustPenalty: 6,
    },
  ];
}

export function createInitialFrontOfficeState(
  team: Team,
  allTeams: Team[],
  cba: CBAConfig,
  currentDate: string,
  prev?: FrontOfficeState | null
): FrontOfficeState {
  const archetype = resolveOwnerArchetype(team);
  const meta = getOwnerArchetypeMeta(archetype);
  const activeCoachNames = new Set(allTeams.map((t) => t.coach.name.toLowerCase()));
  const coachMarket = structuredClone(FA_COACH_POOL).filter(
    (c) => !activeCoachNames.has(c.name.toLowerCase())
  );
  const staffMarket = structuredClone(FA_STAFF_POOL);

  const synergy = computeTeamStaffSynergy(team);
  const budgetBase = Math.max(meta.defaultBudget, synergy.totalStaffPayroll + 4_500_000);

  return {
    ownerName: TEAM_OWNERS[team.id] ?? `${team.name} 구단주 그룹`,
    ownerArchetype: archetype,
    ownerTitle: meta.title,
    ownerPhilosophy: meta.philosophy,
    gmTrust: prev ? Math.max(35, Math.min(95, prev.gmTrust)) : 74,
    gmContractYears: prev ? Math.max(1, prev.gmContractYears) : 3,
    gmCareerSeasons: prev ? prev.gmCareerSeasons + 1 : 1,
    staffBudget: prev ? Math.max(prev.staffBudget, budgetBase) : budgetBase,
    goals: buildOwnerGoalsForSeason(archetype, team, cba),
    coachMarket,
    staffMarket,
    firedCoaches: prev ? [...prev.firedCoaches] : [],
    lastEvaluationDate: currentDate,
    warningSentThisSeason: false,
  };
}

/**
 * Evaluates live Owner Goal progress, GM Trust (0..100), and Head Coach Hot Seat (0..100)
 * cleanly during the season and playoffs.
 */
export function evaluateFrontOfficeProgress(params: {
  frontOffice: FrontOfficeState;
  team: Team;
  allTeams: Team[];
  cba: CBAConfig;
  nbaCup: NbaCupState | null;
  playoffs: PlayoffState | null;
  currentDate: string;
  newInbox?: InboxMessage[];
  newLogs?: ActivityLog[];
}): FrontOfficeState {
  const { frontOffice, team, allTeams, cba, nbaCup, playoffs, currentDate, newInbox, newLogs } = params;
  const next = structuredClone(frontOffice);
  const gp = team.wins + team.losses;
  const winPct = gp > 0 ? team.wins / gp : 0.5;
  const confRank = getConferenceRank(allTeams, team);
  const youthCount = team.players.filter((p) => !p.isTwoWay && p.age <= 24).length;
  const firstPicks = countFirstRoundPicks(team);

  // Cup status for user team
  const cupMadeQf = Boolean(
    nbaCup &&
      nbaCup.knockout.some(
        (m) => m.round === 'qf' && (m.homeTeamId === team.id || m.awayTeamId === team.id)
      )
  );
  const cupChamp = Boolean(nbaCup && nbaCup.championId === team.id);
  const cupStageDone = Boolean(nbaCup && nbaCup.stage !== 'group');

  // Playoff status for user team
  const poInR1 = Boolean(
    playoffs?.series.some(
      (s) => s.round >= 1 && (s.highSeedId === team.id || s.lowSeedId === team.id)
    )
  );
  const poInR2 = Boolean(
    playoffs?.series.some(
      (s) => s.round >= 2 && (s.highSeedId === team.id || s.lowSeedId === team.id)
    )
  );
  const poComplete = playoffs?.stage === 'complete';

  // Update each goal
  for (const g of next.goals) {
    if (g.id === 'goal-winnow-wins') {
      g.currentLabel = `${team.wins}승 ${team.losses}패 (컨퍼런스 ${confRank}위)`;
      g.progressPct = Math.min(100, Math.round((team.wins / 50) * 100));
      if (team.wins >= 50) g.status = 'achieved';
      else if (gp >= 82) g.status = 'failed';
      else if (gp >= 20 && winPct < 0.52) g.status = 'at_risk';
      else g.status = 'in_progress';
    } else if (g.id === 'goal-sust-wins') {
      g.currentLabel = `${team.wins}승 ${team.losses}패 (${confRank}위)`;
      g.progressPct = Math.min(100, Math.round((team.wins / 46) * 100));
      if (team.wins >= 46 && confRank <= 6) g.status = 'achieved';
      else if (gp >= 82) g.status = 'failed';
      else if (gp >= 20 && winPct < 0.48) g.status = 'at_risk';
      else g.status = 'in_progress';
    } else if (g.id === 'goal-tax-wins') {
      g.currentLabel = `${team.wins}승 ${team.losses}패 (${confRank}위)`;
      g.progressPct = Math.min(100, Math.round((team.wins / 38) * 100));
      if (team.wins >= 38 && confRank <= 10) g.status = 'achieved';
      else if (gp >= 82) g.status = 'failed';
      else if (gp >= 25 && winPct < 0.38) g.status = 'at_risk';
      else g.status = 'in_progress';
    } else if (g.id === 'goal-reb-wins') {
      g.currentLabel = `${team.wins}승 ${team.losses}패`;
      g.progressPct = Math.min(100, Math.round((team.wins / 26) * 100));
      if (team.wins >= 26) g.status = 'achieved';
      else if (gp >= 82) g.status = 'failed';
      else g.status = 'in_progress';
    } else if (g.id === 'goal-winnow-po') {
      if (poInR2) {
        g.currentLabel = '플레이오프 2라운드 이상 달성!';
        g.progressPct = 100;
        g.status = 'achieved';
      } else if (poInR1) {
        g.currentLabel = '플레이오프 1라운드 진행 중';
        g.progressPct = 60;
        g.status = poComplete ? 'failed' : 'in_progress';
      } else if (playoffs) {
        g.currentLabel = confRank <= 10 ? '플레이인 경쟁 중' : '플레이오프 탈락';
        g.progressPct = confRank <= 10 ? 30 : 0;
        g.status = poComplete || confRank > 10 ? 'failed' : 'at_risk';
      } else {
        g.currentLabel = `현재 컨퍼런스 ${confRank}위`;
        g.progressPct = confRank <= 4 ? 50 : confRank <= 6 ? 35 : 15;
        g.status = gp >= 25 && confRank > 8 ? 'at_risk' : 'in_progress';
      }
    } else if (g.id === 'goal-sust-po') {
      if (poInR1) {
        g.currentLabel = '플레이오프 본선 진출 확정!';
        g.progressPct = 100;
        g.status = 'achieved';
      } else if (playoffs && poComplete) {
        g.currentLabel = '플레이오프 미진출';
        g.progressPct = 0;
        g.status = 'failed';
      } else {
        g.currentLabel = `현재 컨퍼런스 ${confRank}위`;
        g.progressPct = confRank <= 6 ? 65 : confRank <= 10 ? 40 : 15;
        g.status = gp >= 25 && confRank > 10 ? 'at_risk' : 'in_progress';
      }
    } else if (g.id === 'goal-winnow-cup' || g.id === 'goal-tax-cup') {
      if (cupChamp) {
        g.currentLabel = '🏆 Emirates NBA 컵 우승!';
        g.progressPct = 100;
        g.status = 'achieved';
      } else if (cupMadeQf) {
        g.currentLabel = 'NBA 컵 8강 진출 달성!';
        g.progressPct = 100;
        g.status = 'achieved';
      } else if (cupStageDone) {
        g.currentLabel = '조별리그 탈락';
        g.progressPct = 40;
        g.status = 'failed';
      } else {
        g.currentLabel = 'NBA 컵 조별리그 진행 중';
        g.progressPct = 25;
        g.status = 'in_progress';
      }
    } else if (g.id === 'goal-sust-fin') {
      const ok = team.payroll < cba.secondApron;
      g.currentLabel = `현재 ${formatMillions(team.payroll)}`;
      g.progressPct = ok ? 100 : 40;
      g.status = ok ? 'achieved' : 'at_risk';
    } else if (g.id === 'goal-tax-payroll') {
      const limit = g.targetLabel.includes(formatMillions(cba.firstApron)) ? cba.firstApron : cba.luxuryTax;
      const ok = team.payroll <= limit;
      g.currentLabel = `현재 ${formatMillions(team.payroll)}`;
      g.progressPct = ok ? 100 : Math.max(20, Math.round((limit / Math.max(1, team.payroll)) * 88));
      g.status = ok ? 'achieved' : 'at_risk';
    } else if (g.id === 'goal-reb-fin') {
      const ok = team.payroll <= cba.luxuryTax;
      g.currentLabel = `현재 ${formatMillions(team.payroll)}`;
      g.progressPct = ok ? 100 : 35;
      g.status = ok ? 'achieved' : 'at_risk';
    } else if (g.id === 'goal-winnow-roster') {
      g.currentLabel = `현재 팀 OVR ${team.teamOvr}`;
      g.progressPct = Math.min(100, Math.round((team.teamOvr / 81) * 100));
      g.status = team.teamOvr >= 81 ? 'achieved' : 'at_risk';
    } else if (g.id === 'goal-sust-youth' || g.id === 'goal-reb-youth') {
      const need = g.id === 'goal-reb-youth' ? 5 : 3;
      g.currentLabel = `현재 U-24 ${youthCount}명`;
      g.progressPct = Math.min(100, Math.round((youthCount / need) * 100));
      g.status = youthCount >= need ? 'achieved' : 'at_risk';
    } else if (g.id === 'goal-tax-picks' || g.id === 'goal-reb-picks') {
      const need = g.id === 'goal-reb-picks' ? 4 : 3;
      g.currentLabel = `현재 1R 픽 ${firstPicks}장`;
      g.progressPct = Math.min(100, Math.round((firstPicks / need) * 100));
      g.status = firstPicks >= need ? 'achieved' : 'at_risk';
    }
  }

  // Dynamic GM Trust & Coach Hot Seat recalculation anchored cleanly to performance + goal status
  if (gp >= 4) {
    const expectedPct =
      next.ownerArchetype === 'win_now'
        ? 0.6
        : next.ownerArchetype === 'sustainable_contender'
          ? 0.54
          : next.ownerArchetype === 'tax_saver'
            ? 0.45
            : 0.3;

    const perfDelta = (winPct - expectedPct) * 92; // strong owner reaction to over/underperforming expectations
    const streakPenalty = team.streak <= -4 ? Math.min(12, Math.abs(team.streak) * 2) : 0;
    const achievedBonus = next.goals.filter((g) => g.status === 'achieved').length * 4;
    const riskPenalty =
      next.goals.filter((g) => g.status === 'at_risk').length * 5 +
      next.goals.filter((g) => g.status === 'failed').length * 8;
    const cupBonus = cupChamp ? 9 : cupMadeQf ? 4 : 0;
    const poBonus = playoffs?.championId === team.id ? 18 : poInR2 ? 8 : poInR1 ? 4 : 0;

    const targetTrust = Math.max(
      8,
      Math.min(99, Math.round(68 + perfDelta + achievedBonus - riskPenalty - streakPenalty + cupBonus + poBonus))
    );
    // Smooth transition toward targetTrust so single games don't whipsaw wildly
    next.gmTrust = Math.round(next.gmTrust * 0.55 + targetTrust * 0.45);

    const targetHotSeat = Math.max(
      5,
      Math.min(96, Math.round(28 - perfDelta * 0.95 + (team.streak <= -4 ? Math.abs(team.streak) * 3 : 0) - cupBonus))
    );
    team.coach.hotSeat = Math.round(team.coach.hotSeat * 0.55 + targetHotSeat * 0.45);
  }

  // Owner hot-seat warning mail if trust falls into critical danger zone (<= 35)
  if (next.gmTrust <= 35 && !next.warningSentThisSeason && newInbox && newLogs) {
    next.warningSentThisSeason = true;
    newInbox.unshift({
      id: `msg-owner-warn-${currentDate}`,
      date: currentDate,
      category: 'owner',
      senderName: next.ownerName,
      senderRole: 'Team Owner · 긴급 경고',
      subject: `🚨 [구단주 신뢰도 위기] 단장 신임도 ${next.gmTrust}/100 — 즉각 반등 필요`,
      body:
        `현재 팀 성적(${team.wins}승 ${team.losses}패 · 컨퍼런스 ${confRank}위)과 시즌 목표 진척도가 구단주 기대치에 크게 못 미치고 있습니다.\n\n` +
        `• 현재 GM 신뢰도: ${next.gmTrust} / 100 · 감독 핫시트: ${team.coach.hotSeat} / 100\n` +
        `• [프런트 오피스] 탭에서 감독 교체, 코칭스태프 보강, 또는 트레이드/재정 조정을 통해 시즌 목표를 만회해 주시기 바랍니다.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'office',
      quickLinkLabel: '프런트 오피스 점검',
    });
    newLogs.unshift({
      id: `log-owner-warn-${currentDate}`,
      date: currentDate,
      type: 'system',
      message: `🚨 [구단주 경고] ${next.ownerName} 구단주가 단장 신뢰도 하락(${next.gmTrust}/100)에 대해 긴급 반등을 요구했습니다.`,
    });
  }

  next.lastEvaluationDate = currentDate;
  return next;
}

export function hireHeadCoachFromMarket(params: {
  frontOffice: FrontOfficeState;
  team: Team;
  candidateId: string;
  currentDate: string;
  negotiatedTerms?: {
    salary?: number;
    yearsLeft?: number;
    hasBuyoutClause?: boolean;
  };
}): {
  ok: boolean;
  note: string;
  team: Team;
  frontOffice: FrontOfficeState;
  inboxMessage?: InboxMessage;
  log?: ActivityLog;
} {
  const { frontOffice, team, candidateId, currentDate, negotiatedTerms } = params;
  const candidate = frontOffice.coachMarket.find((c) => c.id === candidateId);
  if (!candidate) {
    return { ok: false, note: '해당 감독 후보를 시장에서 찾을 수 없습니다.', team, frontOffice };
  }

  const finalSalary = negotiatedTerms?.salary ?? candidate.salary;
  const finalYears = Math.max(1, Math.min(5, negotiatedTerms?.yearsLeft ?? candidate.yearsLeft));
  const buyoutTag = negotiatedTerms?.hasBuyoutClause ? ' · 바이아웃 보호 조항' : '';

  const ensured = ensureTeamStaff(team);
  const syn = computeTeamStaffSynergy(ensured);
  const projectedTotal = syn.assistantPayroll + finalSalary;
  if (projectedTotal > frontOffice.staffBudget) {
    return {
      ok: false,
      note: `스태프 예산 초과! (예상 총액 ${formatMillions(projectedTotal)} > 한도 ${formatMillions(frontOffice.staffBudget)})`,
      team: ensured,
      frontOffice,
    };
  }

  const prevCoach = ensured.coach;
  const buyout = Math.round((prevCoach.salary ?? 6_500_000) * Math.max(1, (prevCoach.yearsLeft ?? 2) - 1) * 0.5);

  const nextTeam: Team = {
    ...ensured,
    coach: {
      name: candidate.name,
      archetype: candidate.archetype,
      note: candidate.specialty,
      hotSeat: 14,
      rating: candidate.rating,
      salary: finalSalary,
      yearsLeft: finalYears,
    },
  };

  // Put fired coach into FA coach market
  const demotedAsFa: StaffMember = {
    id: `hc-fired-${prevCoach.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
    name: prevCoach.name,
    role: 'head_coach',
    archetype: prevCoach.archetype,
    rating: prevCoach.rating ?? 80,
    salary: prevCoach.salary ?? 6_500_000,
    yearsLeft: 3,
    specialty: prevCoach.note,
    offBonus: 0.7,
    defBonus: 0.7,
    devBonus: 0.3,
    medBonus: 0,
  };

  const nextFo: FrontOfficeState = {
    ...frontOffice,
    coachMarket: [
      ...frontOffice.coachMarket.filter((c) => c.id !== candidateId),
      demotedAsFa,
    ].sort((a, b) => b.rating - a.rating),
    firedCoaches: [
      {
        name: prevCoach.name,
        date: currentDate,
        record: `${ensured.wins}승 ${ensured.losses}패`,
        buyout,
      },
      ...frontOffice.firedCoaches,
    ].slice(0, 12),
    // Slight trust lift if replacing a high-hotSeat coach with a high-rated coach
    gmTrust: Math.max(
      10,
      Math.min(
        98,
        frontOffice.gmTrust + (prevCoach.hotSeat >= 55 && candidate.rating >= 85 ? 5 : prevCoach.hotSeat < 25 ? -3 : 2)
      )
    ),
  };

  const log: ActivityLog = {
    id: `log-coach-hire-${Date.now()}`,
    date: currentDate,
    type: 'system',
    message: `[감독 교체] ${prevCoach.name} 경질(바이아웃 ${formatMillions(buyout)}) → 신임 감독 ${candidate.name} (${candidate.archetype} · 등급 ${candidate.rating} · ${finalYears}년 연 ${formatMillions(finalSalary)}${buyoutTag}) 공식 선임!`,
  };

  const inboxMessage: InboxMessage = {
    id: `msg-coach-hire-${Date.now()}`,
    date: currentDate,
    category: 'owner',
    senderName: frontOffice.ownerName,
    senderRole: 'Front Office Announcement',
    subject: `[감독 교체 단행] ${candidate.name} 신임 감독 공식 부임!`,
    body:
      `${prevCoach.name} 감독과 결별하고 ${candidate.name} (${candidate.archetype}, 등급 ${candidate.rating}) 감독을 ${finalYears}년 연 ${formatMillions(finalSalary)}${buyoutTag} 조건으로 선임했습니다.\n\n` +
      `• 전문 전술: ${candidate.specialty}\n` +
      `• 신임 감독 효과: 핫시트 초기화(14/100) 및 경기 엔진 공격/수비 시너지가 즉시 반영됩니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'office',
    quickLinkLabel: '프런트 오피스 보기',
  };

  return {
    ok: true,
    note: `${candidate.name} 신임 감독 선임 완료! (${finalYears}년 · 연 ${formatMillions(finalSalary)}${buyoutTag})`,
    team: nextTeam,
    frontOffice: nextFo,
    inboxMessage,
    log,
  };
}

export function hireAssistantStaffFromMarket(params: {
  frontOffice: FrontOfficeState;
  team: Team;
  candidateId: string;
  currentDate: string;
  negotiatedTerms?: {
    salary?: number;
    yearsLeft?: number;
    hasBuyoutClause?: boolean;
  };
}): {
  ok: boolean;
  note: string;
  team: Team;
  frontOffice: FrontOfficeState;
  log?: ActivityLog;
} {
  const { frontOffice, team, candidateId, currentDate, negotiatedTerms } = params;
  const candidate = frontOffice.staffMarket.find((s) => s.id === candidateId);
  if (!candidate || candidate.role === 'head_coach') {
    return { ok: false, note: '해당 코칭스태프 후보를 찾을 수 없습니다.', team, frontOffice };
  }

  const finalSalary = negotiatedTerms?.salary ?? candidate.salary;
  const finalYears = Math.max(1, Math.min(5, negotiatedTerms?.yearsLeft ?? candidate.yearsLeft));
  const buyoutTag = negotiatedTerms?.hasBuyoutClause ? ' · 바이아웃 보호' : '';

  const ensured = ensureTeamStaff(team);
  const roleKey = candidate.role;
  const prevStaff = ensured.staff?.[roleKey];
  const synBefore = computeTeamStaffSynergy(ensured);
  const projectedTotal = synBefore.totalStaffPayroll - (prevStaff?.salary ?? 0) + finalSalary;

  if (projectedTotal > frontOffice.staffBudget) {
    return {
      ok: false,
      note: `스태프 예산 초과! (예상 총액 ${formatMillions(projectedTotal)} > 한도 ${formatMillions(frontOffice.staffBudget)})`,
      team: ensured,
      frontOffice,
    };
  }

  const nextTeam: Team = {
    ...ensured,
    staff: {
      ...ensured.staff,
      [roleKey]: {
        ...candidate,
        salary: finalSalary,
        yearsLeft: finalYears,
      },
    },
  };

  const remainingMarket = frontOffice.staffMarket.filter((s) => s.id !== candidateId);
  if (prevStaff && !prevStaff.id.startsWith('staff-')) {
    remainingMarket.push({ ...prevStaff });
  }
  remainingMarket.sort((a, b) => b.rating - a.rating);

  const nextFo: FrontOfficeState = {
    ...frontOffice,
    staffMarket: remainingMarket,
    gmTrust: Math.min(99, frontOffice.gmTrust + (candidate.rating >= 90 ? 2 : 1)),
  };

  const log: ActivityLog = {
    id: `log-staff-hire-${Date.now()}`,
    date: currentDate,
    type: 'system',
    message: `[스태프 영입] ${getStaffRoleLabel(roleKey)}로 ${candidate.name} (등급 ${candidate.rating} · ${finalYears}년 연 ${formatMillions(finalSalary)}${buyoutTag}) 영입 완료!`,
  };

  return {
    ok: true,
    note: `${candidate.name} (${getStaffRoleLabel(roleKey)}) 영입 완료! 구단 시너지 즉시 반영`,
    team: nextTeam,
    frontOffice: nextFo,
    log,
  };
}

// ============================================================================
// Phase 30 · 구단주 사치세 · 2nd Apron 예산 승인 게이트 (FA · 트레이드 · S&T 공통)
// ============================================================================

export interface OwnerBudgetPolicy {
  archetype: OwnerArchetype;
  ownerName: string;
  ownerTitle: string;
  spendingWillingness: number; // 0..100
  baseApprovedCeiling: number;
  effectiveApprovedCeiling: number;
  allowsSecondApronByDefault: boolean;
  allowsRepeaterTaxByDefault: boolean;
  isRepeaterTaxpayer: boolean;
  taxpayerSeasonsLast4: number;
  hasActiveApproval: boolean;
  approvalNote?: string;
}

export interface OwnerLuxuryTaxGateResult {
  allowed: boolean;
  requiresApproval: boolean;
  reason?: string;
  triggerType: 'none' | 'luxury_tax' | 'repeater_tax' | 'second_apron';
  policy: OwnerBudgetPolicy;
  currentPayroll: number;
  projectedPayroll: number;
  payrollDelta: number;
  projectedLuxuryTaxBill: number;
  luxuryTaxDelta: number;
  approvalChancePct: number;
}

/** 2026-27 NBA CBA 누진 사치세(리피터 +$1.00 중과세 포함) 계산 */
function estimateLuxuryTaxBill(payroll: number, luxuryTaxLine: number, isRepeater: boolean): number {
  const over = Math.max(0, payroll - luxuryTaxLine);
  if (over <= 0) return 0;
  const repAdd = isRepeater ? 1.0 : 0;
  const brackets = [
    { span: 5_000_000, rate: 1.5 + repAdd },
    { span: 5_000_000, rate: 1.75 + repAdd },
    { span: 5_000_000, rate: 2.5 + repAdd },
    { span: 5_000_000, rate: 3.25 + repAdd },
  ];
  let rem = over;
  let bill = 0;
  for (const b of brackets) {
    if (rem <= 0) break;
    const chunk = Math.min(rem, b.span);
    bill += chunk * b.rate;
    rem -= chunk;
  }
  let topRate = 3.75 + repAdd;
  while (rem > 0) {
    const chunk = Math.min(rem, 5_000_000);
    bill += chunk * topRate;
    rem -= chunk;
    topRate += 0.5;
  }
  return Math.round(bill);
}

function countRepeaterSeasonsFromTeam(team: Team, seasonStartYear: number): number {
  const seasons = team.cbaHistory?.taxpayerSeasons ?? [];
  return seasons.filter((y) => y < seasonStartYear && y >= seasonStartYear - 4).length;
}

/** 구단주 성향·리피터 사치세 이력·현재 시즌 승인 이력을 반영한 예산 정책 산출 */
export function getOwnerBudgetPolicy(
  team: Team,
  frontOffice: FrontOfficeState | null,
  cba: CBAConfig,
  seasonStartYear = 2026
): OwnerBudgetPolicy {
  const archetype = frontOffice?.ownerArchetype ?? resolveOwnerArchetype(team);
  const meta = getOwnerArchetypeMeta(archetype);
  const ownerName = frontOffice?.ownerName ?? TEAM_OWNERS[team.id] ?? `${team.name} 구단주 그룹`;
  const taxpayerSeasonsLast4 = countRepeaterSeasonsFromTeam(team, seasonStartYear);
  const isRepeaterTaxpayer = taxpayerSeasonsLast4 >= 3;

  let spendingWillingness = 58;
  let baseApprovedCeiling = cba.firstApron;
  let allowsSecondApronByDefault = false;
  let allowsRepeaterTaxByDefault = false;

  if (archetype === 'win_now') {
    spendingWillingness = isRepeaterTaxpayer ? 78 : 88;
    // 우승 올인형은 1st Apron까지는 자유 지출, 2nd Apron 진입 또는 리피터 중과세 추가 지출 시 승인 요구
    baseApprovedCeiling = isRepeaterTaxpayer
      ? cba.firstApron + 6_000_000
      : cba.secondApron + 2_000_000;
    allowsSecondApronByDefault = !isRepeaterTaxpayer;
    allowsRepeaterTaxByDefault = !isRepeaterTaxpayer;
  } else if (archetype === 'sustainable_contender') {
    spendingWillingness = isRepeaterTaxpayer ? 55 : 68;
    baseApprovedCeiling = isRepeaterTaxpayer ? cba.luxuryTax + 4_000_000 : cba.firstApron + 2_000_000;
    allowsSecondApronByDefault = false;
    allowsRepeaterTaxByDefault = false;
  } else if (archetype === 'tax_saver') {
    spendingWillingness = 34;
    baseApprovedCeiling = cba.luxuryTax;
    allowsSecondApronByDefault = false;
    allowsRepeaterTaxByDefault = false;
  } else {
    // rebuilder
    spendingWillingness = 30;
    baseApprovedCeiling = cba.luxuryTax;
    allowsSecondApronByDefault = false;
    allowsRepeaterTaxByDefault = false;
  }

  const activeApproval =
    frontOffice?.budgetApproval && frontOffice.budgetApproval.seasonStartYear === seasonStartYear
      ? frontOffice.budgetApproval
      : null;

  const effectiveApprovedCeiling = activeApproval
    ? Math.max(baseApprovedCeiling, activeApproval.approvedCeiling)
    : baseApprovedCeiling;

  return {
    archetype,
    ownerName,
    ownerTitle: meta.title,
    spendingWillingness,
    baseApprovedCeiling,
    effectiveApprovedCeiling,
    allowsSecondApronByDefault,
    allowsRepeaterTaxByDefault,
    isRepeaterTaxpayer,
    taxpayerSeasonsLast4,
    hasActiveApproval: Boolean(activeApproval),
    approvalNote: activeApproval?.note,
  };
}

/**
 * FA 계약 · 트레이드 · 사인앤트레이드 실행 전 구단주 사치세·2nd Apron 예산 승인 게이트 평가.
 * - 페이롤이 줄어들거나 동결되는 거래(projectedPayroll <= team.payroll)는 항상 자동 승인.
 * - 2nd Apron 진입/추가 지출, 리피터 사치세 추가 지출, 또는 구단주 허용선 초과 시 승인 게이트 발동.
 */
export function evaluateOwnerLuxuryTaxGate(params: {
  team: Team;
  projectedPayroll: number;
  context: 'fa' | 'trade' | 'snt';
  frontOffice: FrontOfficeState | null;
  cba: CBAConfig;
  seasonStartYear?: number;
  dealLabel?: string;
}): OwnerLuxuryTaxGateResult {
  const { team, projectedPayroll, context, frontOffice, cba } = params;
  const seasonStartYear = params.seasonStartYear ?? 2026;
  const policy = getOwnerBudgetPolicy(team, frontOffice, cba, seasonStartYear);
  const currentPayroll = team.payroll;
  const payrollDelta = projectedPayroll - currentPayroll;

  const currentTax = estimateLuxuryTaxBill(currentPayroll, cba.luxuryTax, policy.isRepeaterTaxpayer);
  const projectedLuxuryTaxBill = estimateLuxuryTaxBill(
    projectedPayroll,
    cba.luxuryTax,
    policy.isRepeaterTaxpayer
  );
  const luxuryTaxDelta = Math.max(0, projectedLuxuryTaxBill - currentTax);

  // 페이롤 감축/동결 거래는 구단주 예산 게이트 즉시 통과
  if (payrollDelta <= 0) {
    return {
      allowed: true,
      requiresApproval: false,
      triggerType: 'none',
      policy,
      currentPayroll,
      projectedPayroll,
      payrollDelta,
      projectedLuxuryTaxBill,
      luxuryTaxDelta: 0,
      approvalChancePct: 100,
    };
  }

  const hitsSecondApron = projectedPayroll >= cba.secondApron;
  const hitsRepeaterTax = policy.isRepeaterTaxpayer && projectedPayroll > cba.luxuryTax;
  const exceedsCeiling = projectedPayroll > policy.effectiveApprovedCeiling;
  const secondApronUnapproved =
    hitsSecondApron &&
    !policy.allowsSecondApronByDefault &&
    !(frontOffice?.budgetApproval?.seasonStartYear === seasonStartYear && frontOffice.budgetApproval.secondApronApproved);

  let triggerType: OwnerLuxuryTaxGateResult['triggerType'] = 'none';
  if (secondApronUnapproved || (hitsSecondApron && exceedsCeiling)) {
    triggerType = 'second_apron';
  } else if (hitsRepeaterTax && exceedsCeiling) {
    triggerType = 'repeater_tax';
  } else if (exceedsCeiling) {
    triggerType = 'luxury_tax';
  }

  if (triggerType === 'none') {
    return {
      allowed: true,
      requiresApproval: false,
      triggerType: 'none',
      policy,
      currentPayroll,
      projectedPayroll,
      payrollDelta,
      projectedLuxuryTaxBill,
      luxuryTaxDelta,
      approvalChancePct: 100,
    };
  }

  // 구단주 설득 승인 확률 산정 (신뢰도 + 성향 + 팀 경쟁력 + 요청 규모)
  const gmTrust = frontOffice?.gmTrust ?? 72;
  const gp = team.wins + team.losses;
  const winPct = gp >= 8 ? team.wins / gp : team.teamOvr >= 82 ? 0.62 : 0.48;
  const overMillion = Math.max(0, (projectedPayroll - policy.effectiveApprovedCeiling) / 1_000_000);
  const baseProb =
    policy.spendingWillingness * 0.58 +
    gmTrust * 0.42 +
    (winPct >= 0.58 ? 10 : winPct <= 0.42 ? -10 : 0) -
    overMillion * 1.15 -
    (triggerType === 'second_apron' ? 12 : triggerType === 'repeater_tax' ? 8 : 3);
  const approvalChancePct = Math.max(22, Math.min(94, Math.round(baseProb)));

  const ctxLabel = context === 'trade' ? '트레이드' : context === 'snt' ? '사인앤트레이드' : 'FA 계약';
  const reason =
    triggerType === 'second_apron'
      ? `구단주(${policy.ownerName}) 2nd Apron 예산 승인 필요: ${ctxLabel} 후 페이롤 ${formatMillions(projectedPayroll)}가 2nd Apron(${formatMillions(cba.secondApron)})을 초과합니다 (추가 사치세 +${formatMillions(luxuryTaxDelta)}).`
      : triggerType === 'repeater_tax'
        ? `구단주(${policy.ownerName}) 리피터 사치세 승인 필요: 최근 4년 중 ${policy.taxpayerSeasonsLast4}회 사치세 납부 상태로 추가 사치세 +${formatMillions(luxuryTaxDelta)}이 발생합니다.`
        : `구단주(${policy.ownerName}) 사치세 예산 승인 필요: 예상 페이롤 ${formatMillions(projectedPayroll)}가 승인 한도(${formatMillions(policy.effectiveApprovedCeiling)})를 초과합니다.`;

  return {
    allowed: false,
    requiresApproval: true,
    reason,
    triggerType,
    policy,
    currentPayroll,
    projectedPayroll,
    payrollDelta,
    projectedLuxuryTaxBill,
    luxuryTaxDelta,
    approvalChancePct,
  };
}

/**
 * 구단주에게 사치세/2nd Apron 특별 예산 승인을 요청한다.
 * 승인 시 해당 시즌의 approvedCeiling을 projectedPayroll + $2.5M 수준으로 상향한다.
 */
export function requestOwnerBudgetApproval(params: {
  team: Team;
  projectedPayroll: number;
  context: 'fa' | 'trade' | 'snt';
  frontOffice: FrontOfficeState;
  cba: CBAConfig;
  seasonStartYear: number;
  currentDate: string;
  dealLabel?: string;
  roll?: number; // 0..100 for deterministic testing
}): {
  approved: boolean;
  frontOffice: FrontOfficeState;
  gate: OwnerLuxuryTaxGateResult;
  message: string;
  log: ActivityLog;
  inboxMessage: InboxMessage;
} {
  const { team, projectedPayroll, context, frontOffice, cba, seasonStartYear, currentDate, dealLabel } = params;
  const gate = evaluateOwnerLuxuryTaxGate({
    team,
    projectedPayroll,
    context,
    frontOffice,
    cba,
    seasonStartYear,
    dealLabel,
  });

  const nextFo = structuredClone(frontOffice);
  nextFo.budgetRequestsUsed = (nextFo.budgetRequestsUsed ?? 0) + 1;

  if (!gate.requiresApproval) {
    const msg = `구단주 ${nextFo.ownerName}: 이미 사전 승인된 예산 범위(${formatMillions(gate.policy.effectiveApprovedCeiling)}) 내 거래입니다.`;
    return {
      approved: true,
      frontOffice: nextFo,
      gate,
      message: msg,
      log: {
        id: `log-owner-budget-${Date.now()}`,
        date: currentDate,
        type: 'system',
        message: `[구단주 예산] ${msg}`,
      },
      inboxMessage: {
        id: `msg-owner-budget-${Date.now()}`,
        date: currentDate,
        category: 'owner',
        senderName: `${nextFo.ownerName} (구단주)`,
        senderRole: 'Owner Office',
        subject: '[구단주 예산] 사전 승인 범위 확인',
        body: msg,
        read: true,
        requiresAction: false,
      },
    };
  }

  const rollVal = params.roll ?? Math.random() * 100;
  const approved = rollVal < gate.approvalChancePct;
  const ctxLabel = context === 'trade' ? '트레이드' : context === 'snt' ? '사인앤트레이드' : 'FA 영입';
  const targetTitle = dealLabel ? `(${dealLabel})` : '';

  if (approved) {
    const newCeiling = Math.max(
      gate.policy.effectiveApprovedCeiling,
      Math.round((projectedPayroll + 2_500_000) / 100_000) * 100_000
    );
    const secondApronApproved = projectedPayroll >= cba.secondApron || Boolean(nextFo.budgetApproval?.secondApronApproved);
    nextFo.budgetApproval = {
      seasonStartYear,
      approvedCeiling: newCeiling,
      secondApronApproved,
      approvedDate: currentDate,
      note: `${ctxLabel}${targetTitle} 사치세 특별 예산 승인 (한도 ${formatMillions(newCeiling)} · ${secondApronApproved ? '2nd Apron 허용' : '사치세 상향'})`,
    };
    const msg = `✅ 구단주 ${nextFo.ownerName} 승인! ${ctxLabel}${targetTitle} 예산 한도가 ${formatMillions(newCeiling)}로 상향되었습니다. (예상 사치세 +${formatMillions(gate.luxuryTaxDelta)})`;
    return {
      approved: true,
      frontOffice: nextFo,
      gate,
      message: msg,
      log: {
        id: `log-owner-approve-${Date.now()}`,
        date: currentDate,
        type: 'system',
        message: `[구단주 예산 승인] ${msg}`,
      },
      inboxMessage: {
        id: `msg-owner-approve-${Date.now()}`,
        date: currentDate,
        category: 'owner',
        senderName: `${nextFo.ownerName} (구단주)`,
        senderRole: nextFo.ownerTitle,
        subject: `✅ [구단주 승인] ${ctxLabel} 사치세·에이프런 특별 예산 승인 완료`,
        body:
          `단장님의 우승 구상과 프런트 신뢰도(${nextFo.gmTrust}/100)를 믿고 이번 ${ctxLabel}${targetTitle}에 필요한 추가 사치세 지출을 승인합니다.\n\n` +
          `• 상향된 페이롤 승인 한도: ${formatMillions(newCeiling)}\n` +
          `• 2nd Apron 특별 허용: ${secondApronApproved ? '승인됨' : '미해당'}\n` +
          `• 예상 추가 사치세 부담: +${formatMillions(gate.luxuryTaxDelta)}\n\n` +
          `큰 투자를 결정한 만큼 이번 시즌 반드시 코트 위 성적으로 보답해 주십시오.`,
        read: false,
        requiresAction: false,
        quickLinkTab: context === 'trade' ? 'trade' : 'fa',
        quickLinkLabel: context === 'trade' ? '트레이드 머신으로 돌아가기' : 'FA 협상 센터로 돌아가기',
      },
    };
  }

  nextFo.gmTrust = Math.max(15, nextFo.gmTrust - 2);
  const msg = `⛔ 구단주 ${nextFo.ownerName} 예산 거절: "${nextFo.ownerTitle} 기조상 사치세 +${formatMillions(gate.luxuryTaxDelta)} 추가 지출은 수용할 수 없습니다." (승인율 ${gate.approvalChancePct}%)`;
  return {
    approved: false,
    frontOffice: nextFo,
    gate,
    message: msg,
    log: {
      id: `log-owner-deny-${Date.now()}`,
      date: currentDate,
      type: 'system',
      message: `[구단주 예산 거절] ${msg}`,
    },
    inboxMessage: {
      id: `msg-owner-deny-${Date.now()}`,
      date: currentDate,
      category: 'owner',
      senderName: `${nextFo.ownerName} (구단주)`,
      senderRole: nextFo.ownerTitle,
      subject: `⛔ [구단주 반려] ${ctxLabel} 사치세 예산 초과 요청 거절`,
      body:
        `현재 ${team.name}의 재정 기조(${nextFo.ownerTitle})와 누적 사치세 부담을 고려할 때, 페이롤 ${formatMillions(projectedPayroll)} 규모의 추가 지출은 승인하기 어렵습니다.\n\n` +
        `• 현재 승인 페이롤 한도: ${formatMillions(gate.policy.effectiveApprovedCeiling)}\n` +
        `• 팁: 기존 고액 계약을 트레이드·스트레치 방출해 페이롤을 줄이거나, 팀 승률과 구단주 신뢰도(${nextFo.gmTrust}/100)를 높인 뒤 다시 요청하세요.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'finance',
      quickLinkLabel: '재정 & CBA 센터 보기',
    },
  };
}

