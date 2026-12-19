import type {
  GameResult,
  GmReputationProfile,
  LockerRoomState,
  MediaPost,
  MediaPostCategory,
  NarrativeChoice,
  NarrativeEvent,
  Player,
  PlayerMeetingTopic,
  PlayerMeetingTopicType,
  PressConferenceTopic,
  Team,
} from '../../types/game';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(base.getTime())) return isoDate;
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00Z`).getTime();
  const b = new Date(`${toIso}T12:00:00Z`).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((b - a) / 86_400_000);
}

export function computeGmReputationGrade(overall: number): GmReputationProfile['grade'] {
  if (overall >= 92) return 'S';
  if (overall >= 85) return 'A+';
  if (overall >= 78) return 'A';
  if (overall >= 70) return 'B+';
  if (overall >= 60) return 'B';
  return 'C';
}

export function rebuildGmReputation(profile: Omit<GmReputationProfile, 'overall' | 'grade'>): GmReputationProfile {
  const playerLoyalty = clamp(Math.round(profile.playerLoyalty), 20, 99);
  const mediaSavvy = clamp(Math.round(profile.mediaSavvy), 20, 99);
  const negotiation = clamp(Math.round(profile.negotiation), 20, 99);
  const culture = clamp(Math.round(profile.culture), 20, 99);
  const overall = Math.round(playerLoyalty * 0.28 + mediaSavvy * 0.22 + negotiation * 0.22 + culture * 0.28);
  return {
    overall,
    grade: computeGmReputationGrade(overall),
    playerLoyalty,
    mediaSavvy,
    negotiation,
    culture,
  };
}

export function computeRoleExpectation(
  player: Player,
  sortedStd: Player[]
): NonNullable<Player['roleExpectation']> {
  if (player.isTwoWay) return 'prospect';
  const rank = sortedStd.findIndex((p) => p.id === player.id);
  if (rank === 0 && player.ovr >= 86) return 'franchise';
  if (rank >= 0 && rank < 5 && player.ovr >= 78) return 'starter';
  if (rank === 5 || (player.ovr >= 76 && player.age >= 24)) return 'sixth_man';
  if (player.age <= 22 && player.ovr < 78) return 'prospect';
  return 'rotation';
}

export function computeRoleSatisfaction(
  player: Player,
  isStarter: boolean,
  morale: number
): NonNullable<Player['roleSatisfaction']> {
  const exp = player.roleExpectation ?? 'rotation';
  const roleMismatch = (exp === 'franchise' || exp === 'starter') && !isStarter && !player.injury;
  if (morale <= 32 || (roleMismatch && morale <= 45)) return 'trade_request';
  if (morale < 55 || roleMismatch) return 'unhappy';
  if (morale >= 84) return 'thrilled';
  if (morale >= 68) return 'happy';
  return 'neutral';
}

export function getRoleExpectationLabel(role: Player['roleExpectation']): string {
  switch (role) {
    case 'franchise':
      return '프랜차이즈 에이스';
    case 'starter':
      return '주전 코어';
    case 'sixth_man':
      return '식스맨 / 핵심 벤치';
    case 'prospect':
      return '육성 유망주';
    default:
      return '로테이션 자원';
  }
}

export function getRoleSatisfactionMeta(sat: Player['roleSatisfaction']): {
  label: string;
  badgeCls: string;
  color: string;
} {
  switch (sat) {
    case 'thrilled':
      return { label: '최상', badgeCls: 'badge-green', color: '#4ade80' };
    case 'happy':
      return { label: '만족', badgeCls: 'badge-sky', color: '#38bdf8' };
    case 'unhappy':
      return { label: '불만', badgeCls: 'badge-amber', color: '#fdb927' };
    case 'trade_request':
      return { label: '트레이드 요청 위기', badgeCls: 'badge-red', color: '#fb7185' };
    default:
      return { label: '보통', badgeCls: 'badge-muted', color: '#94a3b8' };
  }
}

export function getChemistryStatusMeta(chemistry: number): {
  label: string;
  badgeCls: string;
  color: string;
  desc: string;
} {
  if (chemistry >= 85) {
    return {
      label: '최상 · 찰떡 호흡',
      badgeCls: 'badge-green',
      color: '#4ade80',
      desc: '경기력 공수 시너지 최대치 및 FA 재계약 호감도 상승',
    };
  }
  if (chemistry >= 72) {
    return {
      label: '안정 · 결속 양호',
      badgeCls: 'badge-sky',
      color: '#38bdf8',
      desc: '안정적인 라커룸 분위기로 전술 수행력 보너스 적용',
    };
  }
  if (chemistry >= 55) {
    return {
      label: '보통 · 평온',
      badgeCls: 'badge-muted',
      color: '#cbd5e1',
      desc: '특별한 갈등은 없으나 연승/면담으로 상승 여력 존재',
    };
  }
  if (chemistry >= 42) {
    return {
      label: '주의 · 불협화음',
      badgeCls: 'badge-amber',
      color: '#fdb927',
      desc: '출전시간·성적 불만 누적 — 1:1 면담과 언론 관리 권장',
    };
  }
  return {
    label: '위기 · 라커룸 균열',
    badgeCls: 'badge-red',
    color: '#fb7185',
    desc: '심각한 팀 케미스트리 저하로 경기력 패널티 발생 중',
  };
}

export function getMediaSentimentMeta(score: number): {
  label: string;
  badgeCls: string;
  color: string;
} {
  if (score >= 78) return { label: '호의적 여론 우세', badgeCls: 'badge-green', color: '#4ade80' };
  if (score >= 60) return { label: '안정적 언론 평가', badgeCls: 'badge-sky', color: '#38bdf8' };
  if (score >= 42) return { label: '비판적 시선 혼재', badgeCls: 'badge-amber', color: '#fdb927' };
  return { label: '거센 언론 공세', badgeCls: 'badge-red', color: '#fb7185' };
}

export function getEffectiveStarterSet(team: Team): Set<string> {
  if (team.starterIds && team.starterIds.length === 5) {
    return new Set(team.starterIds);
  }
  const std = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  return new Set(std.slice(0, 5).map((p) => p.id));
}

/**
 * Ensures all players have morale/roleSatisfaction/roleExpectation and team.chemistry is initialized.
 * Pure function returning a new Team object.
 */
export function ensureTeamLockerProfile(team: Team): Team {
  const std = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const starterSet = getEffectiveStarterSet(team);

  const wins = team.wins ?? 0;
  const losses = team.losses ?? 0;
  const gamesPlayed = wins + losses;
  const winPct = gamesPlayed > 0 ? wins / gamesPlayed : 0.5;
  const winAdj = Math.round((winPct - 0.5) * 18) + clamp((team.streak ?? 0) * 2, -8, 8);

  const players = team.players.map((p) => {
    const roleExpectation = p.roleExpectation ?? computeRoleExpectation(p, std);
    const isStarter = starterSet.has(p.id);
    let morale = Number.isFinite(p.morale) ? p.morale : undefined;
    if (morale === undefined) {
      const base = 74 + (isStarter ? 4 : roleExpectation === 'starter' || roleExpectation === 'franchise' ? -10 : 0);
      const expAdj = p.isExpiring && p.ovr >= 78 ? -3 : 0;
      const injAdj = p.injury && p.injury.gamesOut > 5 ? -5 : 0;
      morale = clamp(base + winAdj + expAdj + injAdj, 35, 95);
    }
    const roleSatisfaction = computeRoleSatisfaction({ ...p, roleExpectation }, isStarter, morale);
    return {
      ...p,
      roleExpectation,
      morale,
      roleSatisfaction,
    };
  });

  const stdMorales = players.filter((p) => !p.isTwoWay).map((p) => (Number.isFinite(p.morale) ? p.morale! : 72));
  const avgMorale = stdMorales.length
    ? Math.round(stdMorales.reduce((a, b) => a + b, 0) / stdMorales.length)
    : 74;

  const hotSeat = Number.isFinite(team.coach?.hotSeat) ? team.coach.hotSeat : 20;
  const baseChem =
    team.chemistry !== undefined && Number.isFinite(team.chemistry)
      ? clamp(Math.round(team.chemistry), 15, 99)
      : clamp(Math.round(avgMorale * 0.72 + (100 - hotSeat) * 0.28), 45, 92);

  return {
    ...team,
    chemistry: baseChem,
    players,
  };
}

/**
 * Computes real match-engine offensive/defensive efficiency modifier from team chemistry (§49).
 */
export function computeChemistryMatchModifier(team: Team): {
  offDelta: number;
  defDelta: number;
  tierLabel: string;
  tone: 'green' | 'sky' | 'amber' | 'red';
} {
  const chem = team.chemistry ?? 74;
  if (chem >= 85) {
    return { offDelta: 1.5, defDelta: 1.3, tierLabel: '최상 시너지', tone: 'green' };
  }
  if (chem >= 72) {
    return { offDelta: 0.7, defDelta: 0.6, tierLabel: '안정 호흡', tone: 'sky' };
  }
  if (chem >= 55) {
    return { offDelta: 0, defDelta: 0, tierLabel: '표준 호흡', tone: 'sky' };
  }
  if (chem >= 42) {
    return { offDelta: -0.7, defDelta: -0.6, tierLabel: '불협화음', tone: 'amber' };
  }
  return { offDelta: -1.6, defDelta: -1.5, tierLabel: '라커룸 균열', tone: 'red' };
}

export function createInitialLockerRoomState(
  rawTeam: Team,
  season: string,
  currentDate: string,
  prev?: LockerRoomState | null
): LockerRoomState {
  const team = ensureTeamLockerProfile(rawTeam);
  const std = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const ace = std[0];
  const vet = std.find((p) => p.age >= 28 && p.id !== ace?.id) ?? std[1];
  const avgMorale = std.length
    ? Math.round(std.reduce((s, p) => s + (p.morale ?? 74), 0) / std.length)
    : 74;
  const chem = team.chemistry ?? clamp(Math.round(avgMorale + 2), 55, 88);

  const initialRep = prev?.gmReputation
    ? rebuildGmReputation({
        playerLoyalty: Math.round(prev.gmReputation.playerLoyalty * 0.75 + 20),
        mediaSavvy: Math.round(prev.gmReputation.mediaSavvy * 0.75 + 20),
        negotiation: Math.round(prev.gmReputation.negotiation * 0.75 + 20),
        culture: Math.round(prev.gmReputation.culture * 0.75 + 20),
      })
    : rebuildGmReputation({
        playerLoyalty: clamp(Math.round(avgMorale + 2), 62, 86),
        mediaSavvy: 74,
        negotiation: 76,
        culture: clamp(chem, 64, 88),
      });

  const mediaDayPress = generatePressConference(team, currentDate, 'media_day');

  const openingFeed: MediaPost[] = [
    {
      id: `media-open-1-${currentDate}`,
      date: currentDate,
      outlet: 'ESPN',
      handle: '@ESPN_NBA',
      category: 'press',
      headline: `${team.name}, ${season} 미디어 데이 개막 — ${team.gm.direction} 노선 본격 시동`,
      body: `${ace ? `${ace.name}(OVR ${ace.ovr})` : '핵심 코어'}을 앞세운 ${team.abbr}가 ${team.coach.name} 감독 체제로 트레이닝 캠프에 돌입했습니다. 단장의 첫 미디어 데이 공식 발언에 현지 취재진이 주목하고 있습니다.`,
      sentiment: 'positive',
      likes: 4820,
    },
    {
      id: `media-open-2-${currentDate}`,
      date: currentDate,
      outlet: 'The Athletic',
      handle: '@TheAthleticNBA',
      category: 'locker',
      headline: `[라커룸 리포트] ${team.abbr} 캠프 초기 분위기 점검 — 케미스트리 ${chem}점 출발`,
      body: vet
        ? `베테랑 ${vet.name}과 코칭스태프가 젊은 선수단의 호흡을 끌어올리고 있습니다. 시즌 초반 주전·벤치 역할 정리가 핵심 변수로 꼽힙니다.`
        : `선수단 전반이 새로운 시즌 전술에 빠르게 적응 중이며, 로테이션 정리가 핵심 변수로 꼽힙니다.`,
      sentiment: 'neutral',
      likes: 2190,
    },
    {
      id: `media-open-3-${currentDate}`,
      date: currentDate,
      outlet: 'NBA 팬 커뮤니티',
      handle: `@${team.abbr}_Nation`,
      category: 'momentum',
      headline: `팬 투표: 올 시즌 ${team.abbr}의 가장 기대되는 포인트는?`,
      body: `팬들은 "${ace ? ace.name : '에이스'} 중심의 클러치 장악력과 단장의 과감한 로스터 결단"을 가장 큰 기대 요소로 꼽았습니다.`,
      sentiment: 'positive',
      likes: 3410,
    },
  ];

  return {
    teamChemistry: chem,
    chemistryTrend: 0,
    lockerMorale: avgMorale,
    mediaSentiment: prev ? clamp(Math.round(prev.mediaSentiment * 0.7 + 22), 55, 85) : 72,
    mediaTrend: 0,
    momentumStreak: team.streak,
    gmReputation: initialRep,
    activePressConference: mediaDayPress,
    pressCooldownUntil: null,
    meetingsCompleted: 0,
    pressConferencesCompleted: 0,
    mediaFeed: openingFeed,
    resolvedHistory: prev?.resolvedHistory.slice(0, 12) ?? [],
  };
}

export function canHoldPlayerMeeting(
  player: Player,
  currentDate: string
): { allowed: boolean; cooldownRemainingDays: number } {
  if (!player.lastMeetingDate) return { allowed: true, cooldownRemainingDays: 0 };
  const elapsed = diffDaysIso(player.lastMeetingDate, currentDate);
  if (elapsed >= 14) return { allowed: true, cooldownRemainingDays: 0 };
  return { allowed: false, cooldownRemainingDays: Math.max(1, 14 - elapsed) };
}

/**
 * Generates a contextual 1:1 Player Meeting (§42) for any roster player.
 */
export function buildPlayerMeetingTopic(
  rawTeam: Team,
  playerId: string,
  currentDate: string,
  userTradeBlockIds: string[] = []
): PlayerMeetingTopic | null {
  const team = ensureTeamLockerProfile(rawTeam);
  const player = team.players.find((p) => p.id === playerId);
  if (!player) return null;

  const starterSet = new Set(
    team.starterIds && team.starterIds.length === 5
      ? team.starterIds
      : team.players
          .filter((p) => !p.isTwoWay)
          .sort((a, b) => b.ovr - a.ovr)
          .slice(0, 5)
          .map((p) => p.id)
  );
  const isStarter = starterSet.has(player.id);
  const onTradeBlock = userTradeBlockIds.includes(player.id);
  const morale = player.morale ?? 74;

  let topicType: PlayerMeetingTopicType = 'chemistry';
  let title = `${player.name}과의 라커룸 1:1 면담`;
  let playerQuote = `"단장님, 이번 시즌 팀 분위기를 한 단계 더 끌어올리고 싶습니다. 라커룸에서 제가 어떤 역할을 맡길 바라시나요?"`;
  let choices: NarrativeChoice[] = [];

  if (onTradeBlock) {
    topicType = 'chemistry';
    title = `트레이드 루머 긴급 면담 — ${player.name}`;
    playerQuote = `"제 이름이 트레이드 블록에 올라와 있다는 소식을 들었습니다. 솔직히 경기 집중이 쉽지 않습니다. 구단의 진짜 계획이 뭔가요?"`;
    choices = [
      {
        id: 'meet-tb-reassure',
        label: '"단순 시장 조사일 뿐, 우리 팀 핵심 전력으로 존중한다"',
        effectHint: '사기 +10 · 케미 +4 · GM 선수신뢰 +4',
        moraleDelta: 10,
        chemistryDelta: 4,
        gmRepDelta: 3,
        tone: 'supportive',
        logText: `[면담] ${player.name}에게 트레이드 루머를 직접 해명해 불안을 크게 잠재웠습니다.`,
      },
      {
        id: 'meet-tb-honest',
        label: '"NBA는 비즈니스지만, 프로답게 뛰면 최선의 결과를 만들겠다"',
        effectHint: '사기 +3 · 언론 평가 +3 · GM 평판 +2',
        moraleDelta: 3,
        mediaDelta: 3,
        gmRepDelta: 2,
        tone: 'balanced',
        logText: `[면담] ${player.name}에게 솔직한 프런트 기조를 전달해 상호 존중을 유지했습니다.`,
      },
      {
        id: 'meet-tb-firm',
        label: '"출전 시간에 보답하는 경기력으로 가치를 증명하라"',
        effectHint: '사기 -6 · 케미 -3 · 감독 기강 유지(핫시트 -2)',
        moraleDelta: -6,
        chemistryDelta: -3,
        hotSeatDelta: -2,
        tone: 'firm',
        logText: `[면담] ${player.name}에게 강경한 프로 의식을 요구했으나 라커룸 긴장감이 감돌았습니다.`,
      },
    ];
  } else if ((player.roleExpectation === 'franchise' || player.roleExpectation === 'starter') && !isStarter) {
    topicType = 'role';
    title = `출전시간·주전 롤 불만 면담 — ${player.name}`;
    playerQuote = `"솔직히 말씀드리겠습니다. 제 기량(OVR ${player.ovr})으로 벤치에서 시작하는 건 납득하기 어렵습니다. 주전 라인업 복귀 계획이 있나요?"`;
    choices = [
      {
        id: 'meet-role-promise',
        label: '"곧 로테이션을 재조정해 핵심 클러치 출전시간을 보장하겠다"',
        effectHint: '사기 +12 · 케미 +3 · 감독 핫시트 +2',
        moraleDelta: 12,
        chemistryDelta: 3,
        hotSeatDelta: 2,
        gmRepDelta: 2,
        tone: 'supportive',
        logText: `[면담] ${player.name}에게 핵심 롤 확대를 약속해 불만을 진정시켰습니다.`,
      },
      {
        id: 'meet-role-sixth',
        label: '"세컨드 유닛 에이스로 더 많은 볼 점유율을 맡아달라"',
        effectHint: '사기 +7 · 케미 +5 · 감독 신뢰(핫시트 -3)',
        moraleDelta: 7,
        chemistryDelta: 5,
        hotSeatDelta: -3,
        gmRepDelta: 3,
        tone: 'balanced',
        logText: `[면담] ${player.name}이 세컨드 유닛 리더 역할의 전략적 가치를 수용했습니다.`,
      },
      {
        id: 'meet-role-bench',
        label: '"라인업 결정은 코칭스태프 고유 권한이다. 팀을 우선하라"',
        effectHint: '사기 -9 · 케미 -4 · 감독 핫시트 -5',
        moraleDelta: -9,
        chemistryDelta: -4,
        hotSeatDelta: -5,
        tone: 'firm',
        logText: `[면담] ${player.name}에게 코칭스태프 권한을 강조하며 단호히 선을 그었습니다.`,
      },
    ];
  } else if (player.isExpiring && player.ovr >= 78) {
    topicType = 'contract';
    title = `만료 계약 & 장기 잔류 면담 — ${player.name}`;
    playerQuote = `"이번 시즌이 끝나면 FA 시장에 나갑니다. 저는 이곳 팬들과 라커룸을 아끼지만, 구단이 저를 장기 플랜에 포함하고 있는지 듣고 싶습니다."`;
    choices = [
      {
        id: 'meet-con-priority',
        label: '"오프시즌 최우선 잔류 타깃으로 대우하겠다. 함께 우승하자"',
        effectHint: '사기 +11 · 케미 +5 · GM 선수신뢰 +4 · 여론 +3',
        moraleDelta: 11,
        chemistryDelta: 5,
        mediaDelta: 3,
        gmRepDelta: 4,
        tone: 'supportive',
        logText: `[면담] 만료 예정 ${player.name}에게 구단의 확고한 잔류 의지를 전달했습니다.`,
      },
      {
        id: 'meet-con-cap',
        label: '"CBA 캡 유연성과 시즌 성적을 함께 보며 공정히 협상하자"',
        effectHint: '사기 +4 · 케미 +2 · 구단주 신임 +2 · GM 평판 +2',
        moraleDelta: 4,
        chemistryDelta: 2,
        trustDelta: 2,
        gmRepDelta: 2,
        tone: 'balanced',
        logText: `[면담] ${player.name}과 합리적 재계약 원칙에 공감대를 형성했습니다.`,
      },
      {
        id: 'meet-con-wait',
        label: '"계약 이야기는 시즌 종료 후에만 한다. 코트에 집중하라"',
        effectHint: '사기 -5 · 케미 -2 · 구단주 신임 +1',
        moraleDelta: -5,
        chemistryDelta: -2,
        trustDelta: 1,
        tone: 'firm',
        logText: `[면담] ${player.name}에게 시즌 중 계약 논의를 차단해 다소 냉랭한 분위기가 남았습니다.`,
      },
    ];
  } else if (player.age <= 22) {
    topicType = 'mentorship';
    title = `영건 성장 & 육성 로드맵 면담 — ${player.name}`;
    playerQuote = `"NBA 템포에 점점 적응하고 있습니다! 코칭스태프와 어떤 기술에 집중하면 팀에 더 빨리 기여할 수 있을까요?"`;
    choices = [
      {
        id: 'meet-dev-push',
        label: '"전담 육성 코치·베테랑 멘토를 붙여 공격 스킬을 집중 강화"',
        effectHint: `사기 +10 · 케미 +4 · ${player.name} OVR +1 (성장 촉진)`,
        moraleDelta: 10,
        chemistryDelta: 4,
        ovrDelta: 1,
        gmRepDelta: 3,
        tone: 'supportive',
        logText: `[면담] 유망주 ${player.name}에게 전담 멘토링과 슈팅 집중 플랜을 지원해 OVR +1 성장했습니다!`,
      },
      {
        id: 'meet-dev-def',
        label: '"수비 로테이션과 기본기부터 탄탄히 다져 출전시간을 늘리자"',
        effectHint: '사기 +6 · 케미 +5 · 감독 핫시트 -3',
        moraleDelta: 6,
        chemistryDelta: 5,
        hotSeatDelta: -3,
        gmRepDelta: 2,
        tone: 'balanced',
        logText: `[면담] ${player.name}이 수비·기본기 중심 육성 플랜에 의욕을 보였습니다.`,
      },
      {
        id: 'meet-dev-compete',
        label: '"프로 무대는 경쟁이다. 훈련장에서 주전 자리를 스스로 쟁취하라"',
        effectHint: '사기 +2 · 케미 +1 · 훈련 강도 상승',
        moraleDelta: 2,
        chemistryDelta: 1,
        hotSeatDelta: -2,
        tone: 'firm',
        logText: `[면담] ${player.name}에게 강한 내부 경쟁 의식을 주문했습니다.`,
      },
    ];
  } else if ((player.fatigue ?? 0) >= 65 || morale < 60) {
    topicType = 'slump';
    title = `컨디션 회복 & 슬럼프 케어 면담 — ${player.name}`;
    playerQuote = `"최근 일정이 빡빡해 몸이 무겁고 슛 감각도 떨어졌습니다. 팀에 민폐를 끼치는 것 같아 부담이 큽니다."`;
    choices = [
      {
        id: 'meet-care-rest',
        label: '"부담 내려놓고 메디컬 회복·컨디션 관리에 전폭 지원하겠다"',
        effectHint: '사기 +12 · 케미 +5 · GM 선수신뢰 +4',
        moraleDelta: 12,
        chemistryDelta: 5,
        gmRepDelta: 4,
        tone: 'supportive',
        logText: `[면담] ${player.name}의 심리적 부담을 덜어주고 전폭적인 회복 지원을 약속했습니다.`,
      },
      {
        id: 'meet-care-film',
        label: '"비디오 분석으로 편한 슛 찬스를 늘려줄 테니 자신감을 되찾자"',
        effectHint: '사기 +8 · 케미 +3 · 감독 핫시트 -2',
        moraleDelta: 8,
        chemistryDelta: 3,
        hotSeatDelta: -2,
        gmRepDelta: 2,
        tone: 'balanced',
        logText: `[면담] ${player.name}과 비디오 분석 기반 슈팅 리듬 회복에 합의했습니다.`,
      },
      {
        id: 'meet-care-tough',
        label: '"모든 선수가 겪는 고비다. 수비와 허슬로 돌파하라"',
        effectHint: '사기 -3 · 케미 +1 · 팀 투지 유지',
        moraleDelta: -3,
        chemistryDelta: 1,
        tone: 'firm',
        logText: `[면담] ${player.name}에게 수비와 허슬을 통한 자력 반등을 주문했습니다.`,
      },
    ];
  } else {
    topicType = 'chemistry';
    title = `라커룸 리더십 & 팀 결속 면담 — ${player.name}`;
    playerQuote = `"단장님, 현재 ${team.wins}승 ${team.losses}패 흐름 속에서 선수단이 하나로 뭉치는 게 중요합니다. 라커룸에서 제가 앞장설 부분이 있을까요?"`;
    choices = [
      {
        id: 'meet-chem-leader',
        label: '"라커룸 보이스 리더를 맡아 젊은 선수들과 결속을 이끌어달라"',
        effectHint: '사기 +9 · 팀 케미 +6 · GM 문화평판 +3',
        moraleDelta: 9,
        chemistryDelta: 6,
        gmRepDelta: 3,
        tone: 'supportive',
        logText: `[면담] ${player.name}에게 라커룸 리더 역할을 위임해 팀 케미스트리가 크게 상승했습니다.`,
      },
      {
        id: 'meet-chem-tactics',
        label: '"코칭스태프 전술 방향을 공유하며 클러치 실행력을 높이자"',
        effectHint: '사기 +6 · 팀 케미 +4 · 감독 핫시트 -3',
        moraleDelta: 6,
        chemistryDelta: 4,
        hotSeatDelta: -3,
        gmRepDelta: 2,
        tone: 'balanced',
        logText: `[면담] ${player.name}이 코칭스태프와 긴밀히 소통하며 전술 일체감을 다졌습니다.`,
      },
      {
        id: 'meet-chem-edge',
        label: '"안주하지 말고 리그 강호들을 꺾을 킬러 본능을 깨워라"',
        effectHint: '사기 +5 · 여론 +4 · 케미 +2',
        moraleDelta: 5,
        mediaDelta: 4,
        chemistryDelta: 2,
        tone: 'provocative',
        logText: `[면담] ${player.name}에게 강한 승부욕을 불어넣으며 우승 경쟁 의지를 다졌습니다.`,
      },
    ];
  }

  return {
    id: `meeting-${player.id}-${currentDate}`,
    playerId: player.id,
    playerName: player.name,
    playerPos: player.pos,
    playerOvr: player.ovr,
    playerAge: player.age,
    topicType,
    title,
    playerQuote,
    currentMorale: morale,
    choices,
  };
}

/**
 * Generates an official GM Press Conference (§81) tailored to team record, streak, and roster.
 */
export function generatePressConference(
  rawTeam: Team,
  currentDate: string,
  reason: 'media_day' | 'win_streak' | 'lose_streak' | 'trade_deadline' | 'playoff_push' | 'manual'
): PressConferenceTopic {
  const team = ensureTeamLockerProfile(rawTeam);
  const std = team.players.filter((p) => !p.isTwoWay).sort((a, b) => b.ovr - a.ovr);
  const ace = std[0];

  if (reason === 'media_day') {
    return {
      id: `press-mediaday-${currentDate}`,
      date: currentDate,
      category: '§81 · 시즌 미디어 데이 공식 회견',
      reporter: '브라이언 윈드호스트',
      outlet: 'ESPN',
      contextTag: '시즌 개막 공식 출사표',
      question: `"단장님, ${team.name}의 올 시즌 목표와 ${ace ? ace.name : '핵심 전력'} 중심의 로스터 구상에 대해 팬들에게 어떤 메시지를 전하고 싶으신가요?"`,
      targetPlayerId: ace?.id,
      choices: [
        {
          id: 'press-md-pos',
          label: '"선수단과 코칭스태프를 전폭 신뢰한다. 최고의 팀 케미로 증명하겠다"',
          effectHint: '팀 케미 +5 · 선수 사기 +4 · 여론 +5 · 감독 핫시트 -4',
          chemistryDelta: 5,
          moraleDelta: 4,
          mediaDelta: 5,
          hotSeatDelta: -4,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[기자회견] 단장이 미디어 데이에서 선수단과 코칭스태프에 대한 전폭 신뢰를 표명했습니다.`,
        },
        {
          id: 'press-md-bal',
          label: '"매 경기 과정을 중시하며 유연하게 로스터를 발전시켜 나가겠다"',
          effectHint: '팀 케미 +2 · 여론 +3 · 구단주 신임 +2 · GM 평판 +2',
          chemistryDelta: 2,
          mediaDelta: 3,
          trustDelta: 2,
          gmRepDelta: 2,
          tone: 'balanced',
          logText: `[기자회견] 단장이 차분하고 전략적인 시즌 운영 기조를 밝혔습니다.`,
        },
        {
          id: 'press-md-bold',
          label: '"우승 경쟁에 타협은 없다. 필요하면 과감한 블록버스터 결단도 내리겠다"',
          effectHint: '여론 +8 · 구단주 신임 +3 · 선수 사기 -2 · 팀 케미 -2',
          mediaDelta: 8,
          trustDelta: 3,
          moraleDelta: -2,
          chemistryDelta: -2,
          gmRepDelta: 2,
          tone: 'provocative',
          logText: `[기자회견] 단장의 공격적인 우승 선언이 현지 미디어를 뜨겁게 달궜습니다.`,
        },
      ],
    };
  }

  if (reason === 'lose_streak' || team.streak <= -3) {
    const lossLen = Math.max(3, Math.abs(team.streak));
    return {
      id: `press-slump-${currentDate}`,
      date: currentDate,
      category: '§81 · 긴급 기자회견 (연패 위기)',
      reporter: '샘 아믹',
      outlet: 'The Athletic',
      contextTag: `${lossLen}연패 위기 진단`,
      question: `"최근 ${lossLen}연패로 팬 여론이 들끓고 있습니다. ${team.coach.name} 감독의 전술 변화나 로스터 트레이드 보강을 검토 중이신가요?"`,
      targetPlayerId: ace?.id,
      choices: [
        {
          id: 'press-slump-back',
          label: '"연패 책임은 프런트 몫이다. 감독과 선수단을 끝까지 믿는다"',
          effectHint: '팀 케미 +6 · 선수 사기 +5 · 감독 핫시트 -8 · 여론 -2',
          chemistryDelta: 6,
          moraleDelta: 5,
          hotSeatDelta: -8,
          mediaDelta: -2,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[기자회견] 단장이 연패 책임을 자청하며 라커룸과 ${team.coach.name} 감독을 감쌌습니다.`,
        },
        {
          id: 'press-slump-eval',
          label: '"수비 로테이션과 모든 트레이드 옵션을 냉정히 점검하고 있다"',
          effectHint: '여론 +4 · 구단주 신임 +2 · 감독 핫시트 +3 · 케미 -1',
          mediaDelta: 4,
          trustDelta: 2,
          hotSeatDelta: 3,
          chemistryDelta: -1,
          gmRepDelta: 2,
          tone: 'balanced',
          logText: `[기자회견] 단장이 로테이션 점검과 시장 탐색을 병행하겠다는 냉정한 입장을 냈습니다.`,
        },
        {
          id: 'press-slump-fire',
          label: '"현재 경기력은 구단 기준에 한참 못 미친다. 즉각적인 각성이 필요하다"',
          effectHint: '여론 +6 · 구단주 신임 +3 · 감독 핫시트 +10 · 사기 -5',
          mediaDelta: 6,
          trustDelta: 3,
          hotSeatDelta: 10,
          moraleDelta: -5,
          chemistryDelta: -4,
          tone: 'provocative',
          logText: `[기자회견] 단장의 공개 질타가 파장을 일으키며 라커룸에 강한 긴장감이 감돌았습니다.`,
        },
      ],
    };
  }

  if (reason === 'win_streak' || team.streak >= 3) {
    const winLen = Math.max(3, team.streak);
    return {
      id: `press-streak-${currentDate}`,
      date: currentDate,
      category: '§81 · 상승세 공식 브리핑',
      reporter: '말리카 앤드류스',
      outlet: 'ESPN',
      contextTag: `${winLen}연승 상승 모멘텀`,
      question: `"${team.abbr}가 파죽의 ${winLen}연승(${team.wins}승 ${team.losses}패)을 달리고 있습니다! 이 폭발적인 기세의 원동력과 향후 목표는 무엇인가요?"`,
      targetPlayerId: ace?.id,
      choices: [
        {
          id: 'press-ws-team',
          label: `"${ace ? ace.name : '에이스'}부터 벤치 막내까지 모두가 희생한 라커룸의 승리다"`,
          effectHint: '팀 케미 +6 · 선수 사기 +5 · 여론 +6 · GM 평판 +4',
          chemistryDelta: 6,
          moraleDelta: 5,
          mediaDelta: 6,
          gmRepDelta: 4,
          tone: 'supportive',
          logText: `[기자회견] 단장이 연승의 공을 선수단 전체에 돌리며 최고의 라커룸 분위기를 이끌었습니다.`,
        },
        {
          id: 'press-ws-humble',
          label: '"아직 긴 시즌의 일부일 뿐, 수비 집중력과 건강 관리에 집중하겠다"',
          effectHint: '팀 케미 +3 · 여론 +4 · 구단주 신임 +2 · 감독 핫시트 -3',
          chemistryDelta: 3,
          mediaDelta: 4,
          trustDelta: 2,
          hotSeatDelta: -3,
          gmRepDelta: 3,
          tone: 'balanced',
          logText: `[기자회견] 단장이 연승에도 들뜨지 않는 침착한 리더십으로 호평받았습니다.`,
        },
        {
          id: 'press-ws-bold',
          label: '"리그 어느 강호와 붙어도 자신 있다. 우리가 진짜 우승 후보다"',
          effectHint: '여론 +9 · 선수 사기 +4 · 팀 케미 +1 · 구단주 신임 +2',
          mediaDelta: 9,
          moraleDelta: 4,
          chemistryDelta: 1,
          trustDelta: 2,
          gmRepDelta: 2,
          tone: 'provocative',
          logText: `[기자회견] 단장의 당당한 우승 도전 선언이 리그 전체 헤드라인을 장식했습니다.`,
        },
      ],
    };
  }

  // Manual / Mid-season / Trade Deadline / Playoff push briefing
  return {
    id: `press-brief-${currentDate}`,
    date: currentDate,
    category: '§81 · GM 정례 기자회견',
    reporter: '팀 본템프스',
    outlet: 'ESPN',
    contextTag: `${team.wins}승 ${team.losses}패 시즌 중간 점검`,
    question: `"현재 ${team.wins}승 ${team.losses}패를 기록 중인 ${team.name}에 대해, 향후 로스터 보강과 라커룸 운영 방향을 어떻게 보고 계십니까?"`,
    targetPlayerId: ace?.id,
    choices: [
      {
        id: 'press-man-trust',
        label: '"현재 멤버들의 성장과 조직력을 신뢰한다. 내부 결속이 최우선이다"',
        effectHint: '팀 케미 +5 · 선수 사기 +4 · 감독 핫시트 -4 · 여론 +2',
        chemistryDelta: 5,
        moraleDelta: 4,
        hotSeatDelta: -4,
        mediaDelta: 2,
        gmRepDelta: 3,
        tone: 'supportive',
        logText: `[기자회견] 단장이 현 로스터에 대한 굳건한 신뢰를 공개 표명했습니다.`,
      },
      {
        id: 'press-man-smart',
        label: '"CBA 캡 규정과 자산 가치를 지키면서 전력을 높일 기회를 열어두겠다"',
        effectHint: '여론 +5 · 구단주 신임 +3 · GM 협상평판 +3 · 케미 +1',
        mediaDelta: 5,
        trustDelta: 3,
        gmRepDelta: 3,
        chemistryDelta: 1,
        tone: 'balanced',
        logText: `[기자회견] 단장의 정교한 CBA·자산 운영 메시지가 언론과 구단주의 호평을 받았습니다.`,
      },
      {
        id: 'press-man-agg',
        label: '"우승 창을 열기 위해서라면 누구든 협상 테이블에 올릴 준비가 됐다"',
        effectHint: '여론 +7 · 구단주 신임 +2 · 선수 사기 -4 · 팀 케미 -3',
        mediaDelta: 7,
        trustDelta: 2,
        moraleDelta: -4,
        chemistryDelta: -3,
        gmRepDelta: 1,
        tone: 'provocative',
        logText: `[기자회견] 단장의 강경한 트레이드 시사 발언에 리그 루머 시장이 요동쳤습니다.`,
      },
    ],
  };
}

function createReactionPost(
  date: string,
  team: Team,
  category: MediaPostCategory,
  choice: NarrativeChoice,
  sourceTitle: string
): MediaPost {
  const tone = choice.tone ?? 'balanced';
  const sentiment: MediaPost['sentiment'] =
    (choice.mediaDelta ?? 0) < 0 || (choice.chemistryDelta ?? 0) < -2
      ? 'negative'
      : tone === 'supportive' || (choice.mediaDelta ?? 0) >= 4 || (choice.chemistryDelta ?? 0) >= 4
        ? 'positive'
        : 'neutral';

  const outletMap: Record<MediaPostCategory, { outlet: string; handle: string }> = {
    press: { outlet: 'ESPN 속보', handle: '@ESPN_NBA' },
    locker: { outlet: 'The Athletic', handle: '@TheAthleticNBA' },
    rumor: { outlet: 'Shams Charania', handle: '@ShamsCharania' },
    league: { outlet: 'NBA 사무국 공지', handle: '@NBAPR' },
    asia: { outlet: 'NBA 글로벌 / 아시아', handle: '@NBAAsia' },
    momentum: { outlet: `${team.abbr} 비트 라이터`, handle: `@${team.abbr}_Beat` },
  };
  const src = outletMap[category];
  const baseLikes = sentiment === 'positive' ? 5400 : sentiment === 'negative' ? 6800 : 2900;
  const jitter = Math.abs(sourceTitle.length * 137 + date.charCodeAt(date.length - 1) * 41) % 2400;

  const cleanLabel = choice.label.replace(/^["“]|["”]$/g, '');
  return {
    id: `post-${category}-${date}-${Math.random().toString(36).slice(2, 7)}`,
    date,
    outlet: src.outlet,
    handle: src.handle,
    category,
    headline: `[${team.abbr}] ${sourceTitle}`,
    body: `${choice.logText} — 선택: "${cleanLabel}"`,
    sentiment,
    likes: baseLikes + jitter,
  };
}

/**
 * Applies a 1:1 Player Meeting choice to team + lockerRoom state cleanly.
 */
export function applyPlayerMeetingChoice(params: {
  team: Team;
  lockerRoom: LockerRoomState;
  topic: PlayerMeetingTopic;
  choice: NarrativeChoice;
  currentDate: string;
}): {
  team: Team;
  lockerRoom: LockerRoomState;
  trustDelta: number;
} {
  const nextTeam = ensureTeamLockerProfile(structuredClone(params.team));
  const nextLr = structuredClone(params.lockerRoom);
  const pl = nextTeam.players.find((p) => p.id === params.topic.playerId);

  const chemDelta = params.choice.chemistryDelta ?? 0;
  const moraleDelta = params.choice.moraleDelta ?? 0;
  const mediaDelta = params.choice.mediaDelta ?? 0;
  const gmRepDelta = params.choice.gmRepDelta ?? 0;
  const hotSeatDelta = params.choice.hotSeatDelta ?? 0;
  const ovrDelta = params.choice.ovrDelta ?? 0;
  const trustDelta = params.choice.trustDelta ?? 0;

  if (hotSeatDelta) {
    nextTeam.coach.hotSeat = clamp(nextTeam.coach.hotSeat + hotSeatDelta, 0, 100);
  }

  if (pl) {
    pl.morale = clamp((pl.morale ?? 74) + moraleDelta, 15, 99);
    pl.lastMeetingDate = params.currentDate;
    if (ovrDelta) {
      pl.ovr = clamp(pl.ovr + ovrDelta, 65, 99);
      pl.ratings.off = clamp(pl.ratings.off + ovrDelta, 50, 99);
      pl.ratings.sht = clamp(pl.ratings.sht + ovrDelta, 50, 99);
    }
    const starterSet = getEffectiveStarterSet(nextTeam);
    pl.roleSatisfaction = computeRoleSatisfaction(pl, starterSet.has(pl.id), pl.morale);
  }

  nextTeam.chemistry = clamp((nextTeam.chemistry ?? nextLr.teamChemistry) + chemDelta, 15, 99);

  const std = nextTeam.players.filter((p) => !p.isTwoWay);
  const avgMorale = std.length
    ? Math.round(std.reduce((s, p) => s + (p.morale ?? 74), 0) / std.length)
    : nextLr.lockerMorale;

  nextLr.teamChemistry = nextTeam.chemistry;
  nextLr.chemistryTrend = chemDelta;
  nextLr.lockerMorale = avgMorale;
  nextLr.mediaSentiment = clamp(nextLr.mediaSentiment + mediaDelta, 10, 99);
  nextLr.mediaTrend = mediaDelta;
  nextLr.meetingsCompleted += 1;

  nextLr.gmReputation = rebuildGmReputation({
    playerLoyalty: nextLr.gmReputation.playerLoyalty + (moraleDelta >= 0 ? Math.max(1, gmRepDelta) : -2),
    mediaSavvy: nextLr.gmReputation.mediaSavvy + (mediaDelta > 0 ? 1 : 0),
    negotiation: nextLr.gmReputation.negotiation + (params.topic.topicType === 'contract' ? gmRepDelta : 0),
    culture: nextLr.gmReputation.culture + Math.round(chemDelta * 0.6),
  });

  nextLr.mediaFeed = [
    createReactionPost(params.currentDate, nextTeam, 'locker', params.choice, params.topic.title),
    ...nextLr.mediaFeed,
  ].slice(0, 40);

  nextLr.resolvedHistory = [
    {
      id: `hist-meet-${Date.now()}`,
      date: params.currentDate,
      type: 'meeting' as const,
      title: params.topic.title,
      choiceLabel: params.choice.label,
      summary: params.choice.effectHint,
    },
    ...nextLr.resolvedHistory,
  ].slice(0, 30);

  return { team: nextTeam, lockerRoom: nextLr, trustDelta };
}

/**
 * Applies an official GM Press Conference choice to team + lockerRoom state (§81).
 */
export function applyPressConferenceChoice(params: {
  team: Team;
  lockerRoom: LockerRoomState;
  topic: PressConferenceTopic;
  choice: NarrativeChoice;
  currentDate: string;
}): {
  team: Team;
  lockerRoom: LockerRoomState;
  trustDelta: number;
} {
  const nextTeam = ensureTeamLockerProfile(structuredClone(params.team));
  const nextLr = structuredClone(params.lockerRoom);

  const chemDelta = params.choice.chemistryDelta ?? 0;
  const moraleDelta = params.choice.moraleDelta ?? 0;
  const mediaDelta = params.choice.mediaDelta ?? 0;
  const gmRepDelta = params.choice.gmRepDelta ?? 0;
  const hotSeatDelta = params.choice.hotSeatDelta ?? 0;
  const trustDelta = params.choice.trustDelta ?? 0;

  if (hotSeatDelta) {
    nextTeam.coach.hotSeat = clamp(nextTeam.coach.hotSeat + hotSeatDelta, 0, 100);
  }

  // Team-wide morale ripple from public GM press conference
  if (moraleDelta !== 0) {
    const starterSet = getEffectiveStarterSet(nextTeam);
    for (const pl of nextTeam.players) {
      pl.morale = clamp((pl.morale ?? 74) + moraleDelta, 15, 99);
      pl.roleSatisfaction = computeRoleSatisfaction(pl, starterSet.has(pl.id), pl.morale);
    }
  }

  nextTeam.chemistry = clamp((nextTeam.chemistry ?? nextLr.teamChemistry) + chemDelta, 15, 99);
  const std = nextTeam.players.filter((p) => !p.isTwoWay);
  const avgMorale = std.length
    ? Math.round(std.reduce((s, p) => s + (p.morale ?? 74), 0) / std.length)
    : nextLr.lockerMorale;

  nextLr.teamChemistry = nextTeam.chemistry;
  nextLr.chemistryTrend = chemDelta;
  nextLr.lockerMorale = avgMorale;
  nextLr.mediaSentiment = clamp(nextLr.mediaSentiment + mediaDelta, 10, 99);
  nextLr.mediaTrend = mediaDelta;
  nextLr.activePressConference = null;
  nextLr.pressCooldownUntil = addDaysIso(params.currentDate, 7);
  nextLr.pressConferencesCompleted += 1;

  nextLr.gmReputation = rebuildGmReputation({
    playerLoyalty: nextLr.gmReputation.playerLoyalty + Math.round(moraleDelta * 0.5),
    mediaSavvy: nextLr.gmReputation.mediaSavvy + (mediaDelta >= 0 ? Math.max(1, gmRepDelta) : -2),
    negotiation: nextLr.gmReputation.negotiation + (params.choice.tone === 'balanced' ? 1 : 0),
    culture: nextLr.gmReputation.culture + Math.round(chemDelta * 0.5),
  });

  nextLr.mediaFeed = [
    createReactionPost(params.currentDate, nextTeam, 'press', params.choice, `${params.topic.contextTag} — GM 공식 발언`),
    ...nextLr.mediaFeed,
  ].slice(0, 40);

  nextLr.resolvedHistory = [
    {
      id: `hist-press-${Date.now()}`,
      date: params.currentDate,
      type: 'press' as const,
      title: `${params.topic.outlet} 기자회견 (${params.topic.contextTag})`,
      choiceLabel: params.choice.label,
      summary: params.choice.effectHint,
    },
    ...nextLr.resolvedHistory,
  ].slice(0, 30);

  return { team: nextTeam, lockerRoom: nextLr, trustDelta };
}

/**
 * Syncs narrative event resolutions (from Inbox or NarrativeModal) into LockerRoomState.
 */
export function applyNarrativeChoiceToLockerRoom(params: {
  team: Team;
  lockerRoom: LockerRoomState;
  title: string;
  targetPlayerId?: string;
  choice: NarrativeChoice;
  currentDate: string;
}): {
  team: Team;
  lockerRoom: LockerRoomState;
  trustDelta: number;
} {
  const nextTeam = ensureTeamLockerProfile(structuredClone(params.team));
  const nextLr = structuredClone(params.lockerRoom);

  const chemDelta = params.choice.chemistryDelta ?? 0;
  const moraleDelta = params.choice.moraleDelta ?? 0;
  const mediaDelta = params.choice.mediaDelta ?? 0;
  const gmRepDelta = params.choice.gmRepDelta ?? 0;
  const trustDelta = params.choice.trustDelta ?? 0;

  if (moraleDelta !== 0) {
    const starterSet = getEffectiveStarterSet(nextTeam);
    if (params.targetPlayerId) {
      const pl = nextTeam.players.find((p) => p.id === params.targetPlayerId);
      if (pl) {
        pl.morale = clamp((pl.morale ?? 74) + moraleDelta, 15, 99);
        pl.roleSatisfaction = computeRoleSatisfaction(pl, starterSet.has(pl.id), pl.morale);
      }
    } else {
      for (const pl of nextTeam.players) {
        pl.morale = clamp((pl.morale ?? 74) + Math.round(moraleDelta * 0.6), 15, 99);
        pl.roleSatisfaction = computeRoleSatisfaction(pl, starterSet.has(pl.id), pl.morale);
      }
    }
  }

  nextTeam.chemistry = clamp((nextTeam.chemistry ?? nextLr.teamChemistry) + chemDelta, 15, 99);
  const std = nextTeam.players.filter((p) => !p.isTwoWay);
  nextLr.teamChemistry = nextTeam.chemistry;
  if (chemDelta !== 0) nextLr.chemistryTrend = chemDelta;
  nextLr.lockerMorale = std.length
    ? Math.round(std.reduce((s, p) => s + (p.morale ?? 74), 0) / std.length)
    : nextLr.lockerMorale;
  nextLr.mediaSentiment = clamp(nextLr.mediaSentiment + mediaDelta, 10, 99);
  if (mediaDelta !== 0) nextLr.mediaTrend = mediaDelta;

  if (gmRepDelta !== 0 || chemDelta !== 0 || mediaDelta !== 0) {
    nextLr.gmReputation = rebuildGmReputation({
      playerLoyalty: nextLr.gmReputation.playerLoyalty + Math.round(moraleDelta * 0.35),
      mediaSavvy: nextLr.gmReputation.mediaSavvy + Math.round(mediaDelta * 0.35),
      negotiation: nextLr.gmReputation.negotiation + (gmRepDelta > 0 ? 1 : 0),
      culture: nextLr.gmReputation.culture + Math.round(chemDelta * 0.5),
    });
  }

  const cat: MediaPostCategory = params.title.includes('동아시아') || params.title.includes('글로벌')
    ? 'asia'
    : params.title.includes('사무국')
      ? 'league'
      : params.title.includes('트레이드')
        ? 'rumor'
        : 'locker';

  nextLr.mediaFeed = [
    createReactionPost(params.currentDate, nextTeam, cat, params.choice, params.title),
    ...nextLr.mediaFeed,
  ].slice(0, 40);

  nextLr.resolvedHistory = [
    {
      id: `hist-nar-${Date.now()}`,
      date: params.currentDate,
      type: 'narrative' as const,
      title: params.title,
      choiceLabel: params.choice.label,
      summary: params.choice.effectHint,
    },
    ...nextLr.resolvedHistory,
  ].slice(0, 30);

  return { team: nextTeam, lockerRoom: nextLr, trustDelta };
}

/**
 * Advances locker-room chemistry, morale, momentum, media feed, and contextual press conferences
 * organically after simulated user games (§49, §81).
 */
export function advanceLockerRoomProgress(params: {
  team: Team;
  lockerRoom: LockerRoomState;
  newUserResults: GameResult[];
  currentDate: string;
  playerStats?: Record<string, import('../../types/game').PlayerSeasonStats>;
}): {
  team: Team;
  lockerRoom: LockerRoomState;
} {
  const nextTeam = ensureTeamLockerProfile(structuredClone(params.team));
  const nextLr = structuredClone(params.lockerRoom);
  if (params.newUserResults.length === 0) {
    return { team: nextTeam, lockerRoom: nextLr };
  }

  let winsAdded = 0;
  let lossesAdded = 0;
  for (const r of params.newUserResults) {
    if (r.isPreseason) continue;
    const isHome = r.homeTeamId === nextTeam.id;
    const won = isHome ? r.homeScore > r.awayScore : r.awayScore > r.homeScore;
    if (won) winsAdded++;
    else lossesAdded++;
  }

  const netWins = winsAdded - lossesAdded;
  const streakBonus =
    nextTeam.streak >= 4 ? 2 : nextTeam.streak <= -4 ? -3 : nextTeam.streak >= 2 ? 1 : nextTeam.streak <= -2 ? -1 : 0;

  const chemShift = clamp(netWins * 2 + streakBonus, -6, 6);
  const mediaShift = clamp(netWins * 2 + (nextTeam.streak >= 3 ? 2 : nextTeam.streak <= -3 ? -3 : 0), -7, 7);

  const starterSet = getEffectiveStarterSet(nextTeam);
  for (const pl of nextTeam.players) {
    const isStarter = starterSet.has(pl.id);
    const mismatch =
      (pl.roleExpectation === 'franchise' || pl.roleExpectation === 'starter') &&
      !isStarter &&
      !pl.injury;
    // Phase 32 P1-4: FA 역할 약속(rolePromise) 실제 로테이션/출전시간 대조 사기 반영 (결정론적)
    let promiseDelta = 0;
    if (pl.rolePromise && !pl.injury) {
      const st = params.playerStats?.[pl.id];
      const gp = st?.gp ?? 0;
      const mpg = gp > 0 ? (st?.min ?? 0) / gp : 0;
      const startsPct = gp > 0 ? ((st?.starts ?? (isStarter ? gp : 0)) / gp) * 100 : isStarter ? 100 : 0;
      if (pl.rolePromise.role === 'starter') {
        if (!isStarter || (gp >= 4 && (mpg < 21 || startsPct < 55))) promiseDelta = -3;
        else if (gp >= 4 && mpg >= 27 && startsPct >= 70) promiseDelta = 1;
      } else if (pl.rolePromise.role === 'sixth_man') {
        if (gp >= 4 && !isStarter && mpg < 16.5) promiseDelta = -2;
        else if (gp >= 4 && (isStarter || mpg >= 21)) promiseDelta = 1;
      } else if (pl.rolePromise.role === 'rotation') {
        if (gp >= 4 && !isStarter && mpg < 10.5) promiseDelta = -2;
        else if (gp >= 4 && mpg >= 14) promiseDelta = 1;
      }
    }
    const pShift = clamp(netWins + (mismatch ? -2 : 0) + promiseDelta, -6, 4);
    pl.morale = clamp((pl.morale ?? 74) + pShift, 18, 99);
    pl.roleSatisfaction = computeRoleSatisfaction(pl, isStarter, pl.morale);
  }

  nextTeam.chemistry = clamp((nextTeam.chemistry ?? nextLr.teamChemistry) + chemShift, 18, 99);
  const std = nextTeam.players.filter((p) => !p.isTwoWay);
  nextLr.teamChemistry = nextTeam.chemistry;
  nextLr.chemistryTrend = chemShift;
  nextLr.lockerMorale = std.length
    ? Math.round(std.reduce((s, p) => s + (p.morale ?? 74), 0) / std.length)
    : nextLr.lockerMorale;
  nextLr.mediaSentiment = clamp(nextLr.mediaSentiment + mediaShift, 12, 99);
  nextLr.mediaTrend = mediaShift;
  nextLr.momentumStreak = nextTeam.streak;

  // Dynamic social media beat posts on notable streaks or big wins
  const latest = params.newUserResults[0];
  if (latest && !latest.isPreseason) {
    const isHome = latest.homeTeamId === nextTeam.id;
    const myScore = isHome ? latest.homeScore : latest.awayScore;
    const oppScore = isHome ? latest.awayScore : latest.homeScore;
    const oppAbbr = isHome ? latest.awayTeamId : latest.homeTeamId;
    const margin = myScore - oppScore;

    if (nextTeam.streak >= 3 && nextTeam.streak > params.lockerRoom.momentumStreak) {
      nextLr.mediaFeed.unshift({
        id: `post-winstreak-${params.currentDate}-${nextTeam.streak}`,
        date: params.currentDate,
        outlet: 'NBA Power Pulse',
        handle: '@NBAPulse',
        category: 'momentum',
        headline: `🔥 ${nextTeam.abbr} ${nextTeam.streak}연승 질주! ${oppAbbr}전 ${myScore}-${oppScore} 승리`,
        body: `시즌 ${nextTeam.wins}승 ${nextTeam.losses}패. 라커룸 케미스트리 ${nextTeam.chemistry}점으로 상승 곡선을 그리며 리그 강호들을 위협하고 있습니다.`,
        sentiment: 'positive',
        likes: 4100 + nextTeam.streak * 620,
      });
    } else if (nextTeam.streak <= -3 && nextTeam.streak < params.lockerRoom.momentumStreak) {
      nextLr.mediaFeed.unshift({
        id: `post-losestreak-${params.currentDate}-${Math.abs(nextTeam.streak)}`,
        date: params.currentDate,
        outlet: 'The Athletic',
        handle: '@TheAthleticNBA',
        category: 'momentum',
        headline: `⚠️ ${nextTeam.abbr} ${Math.abs(nextTeam.streak)}연패 수렁 — 라커룸 긴급 점검 필요`,
        body: `${oppAbbr}전 ${myScore}-${oppScore} 패배로 분위기가 가라앉았습니다. 현지에서는 단장의 기자회견과 선수단 1:1 면담을 요구하는 목소리가 커지고 있습니다.`,
        sentiment: 'negative',
        likes: 5300 + Math.abs(nextTeam.streak) * 480,
      });
    } else if (Math.abs(margin) >= 18) {
      nextLr.mediaFeed.unshift({
        id: `post-blowout-${latest.gameId}`,
        date: params.currentDate,
        outlet: `${nextTeam.abbr} 비트 라이터`,
        handle: `@${nextTeam.abbr}_Beat`,
        category: 'momentum',
        headline:
          margin > 0
            ? `${nextTeam.abbr}, ${oppAbbr}에 ${margin}점 차 완승 (${myScore}-${oppScore})!`
            : `${nextTeam.abbr}, ${oppAbbr}에 ${Math.abs(margin)}점 차 완패 (${myScore}-${oppScore})`,
        body:
          margin > 0
            ? `공수 밸런스와 벤치 에너지가 폭발하며 완승을 거뒀습니다. 팀 사기가 크게 끌어올려졌습니다.`
            : `수비 조직력이 흔들리며 큰 점수 차로 패배했습니다. 다음 경기 반등이 시급합니다.`,
        sentiment: margin > 0 ? 'positive' : 'negative',
        likes: 2800 + Math.abs(margin) * 90,
      });
    }
    nextLr.mediaFeed = nextLr.mediaFeed.slice(0, 40);
  }

  // Trigger contextual GM press conference if no active conference and cooldown elapsed
  const cooldownReady = !nextLr.pressCooldownUntil || params.currentDate >= nextLr.pressCooldownUntil;
  if (!nextLr.activePressConference && cooldownReady) {
    if (nextTeam.streak <= -3) {
      nextLr.activePressConference = generatePressConference(nextTeam, params.currentDate, 'lose_streak');
    } else if (nextTeam.streak >= 4) {
      nextLr.activePressConference = generatePressConference(nextTeam, params.currentDate, 'win_streak');
    }
  }

  return { team: nextTeam, lockerRoom: nextLr };
}

/**
 * Generates deep contextual interactive NBA narrative events (CAT-01 ~ CAT-12, §42/§49/§81/§93/§94)
 * tailored to the user's current roster, coach, trade block, and record.
 */
export function maybeTriggerNarrativeEvent(
  rawTeam: Team,
  date: string,
  context?: { userTradeBlockIds?: string[]; lockerRoom?: LockerRoomState | null; force?: boolean }
): NarrativeEvent | null {
  if (!context?.force && Math.random() > 0.25) return null;

  const team = ensureTeamLockerProfile(rawTeam);
  const std = team.players.filter((p) => !p.isTwoWay);
  if (std.length < 5) return null;

  const sortedByOvr = [...std].sort((a, b) => b.ovr - a.ovr);
  const star = sortedByOvr[0];
  const coStar = sortedByOvr[1] ?? star;
  const young = [...std].filter((p) => p.age <= 23).sort((a, b) => b.ovr - a.ovr)[0] ?? sortedByOvr[2];
  const vet = [...std].filter((p) => p.age >= 29).sort((a, b) => b.ovr - a.ovr)[0] ?? sortedByOvr[1];
  const expiring = [...std].filter((p) => p.isExpiring && p.ovr >= 76).sort((a, b) => b.ovr - a.ovr)[0] ?? coStar;
  const twoWay = team.players.find((p) => p.isTwoWay);
  const tradeBlockPlayer = (context?.userTradeBlockIds ?? [])
    .map((id) => std.find((p) => p.id === id))
    .find((p): p is Player => Boolean(p));

  const pool: NarrativeEvent[] = [
    // CAT-01: Expiring star contract drama
    {
      id: `evt-contract-${date}`,
      category: 'CAT-01 · 선수 드라마 & 계약',
      title: `${expiring.name} 에이전트의 연장 계약 의사 타진`,
      description: `시즌 종료 후 FA가 되는 ${expiring.name}(OVR ${expiring.ovr}) 측 에이전트가 "구단의 장기 계획을 먼저 확인하고 싶다"며 비공식 회동을 요청했습니다.`,
      targetPlayerId: expiring.id,
      targetPlayerName: expiring.name,
      choices: [
        {
          id: 'c1',
          label: '오프시즌 핵심 잔류 대상으로 확답하며 신뢰 구축',
          effectHint: `${expiring.name} 사기 +10 · 팀 케미 +4 · GM 선수신뢰 +3`,
          moraleDelta: 10,
          chemistryDelta: 4,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[계약] ${expiring.name} 측에 장기 잔류 의지를 전해 라커룸 안정감이 높아졌습니다.`,
        },
        {
          id: 'c2',
          label: 'CBA 캡 상황을 투명하게 공유하며 시즌 후 공정 협상 약속',
          effectHint: `${expiring.name} 사기 +4 · 구단주 신임 +2 · 여론 +3`,
          moraleDelta: 4,
          trustDelta: 2,
          mediaDelta: 3,
          gmRepDelta: 2,
          tone: 'balanced',
          logText: `[계약] ${expiring.name} 에이전트와 CBA 한도 내 합리적 협상 원칙에 합의했습니다.`,
        },
        {
          id: 'c3',
          label: '시즌 성적 증명 전까지 계약 논의 보류 선언',
          effectHint: `${expiring.name} 사기 -7 · 팀 케미 -3 · 구단주 신임 +2`,
          moraleDelta: -7,
          chemistryDelta: -3,
          trustDelta: 2,
          tone: 'firm',
          logText: `[계약] 단장이 ${expiring.name} 측의 조기 연장 타진을 거절해 미묘한 기류가 형성됐습니다.`,
        },
      ],
    },
    // CAT-02: Medical fatigue & load management
    {
      id: `evt-load-${date}`,
      category: 'CAT-02 · 부상 & 메디컬',
      title: `메디컬 경고: ${star.name} 피로 누적`,
      description: `메디컬 팀이 핵심 에이스 ${star.name}(OVR ${star.ovr})의 무릎·발목 피로도가 높다고 보고했습니다. 예방적 휴식(Load Management)을 부여할까요?`,
      targetPlayerId: star.id,
      targetPlayerName: star.name,
      choices: [
        {
          id: 'c1',
          label: '2경기 예방 휴식 부여 (장기 건강 최우선)',
          effectHint: `${star.name} 2경기 휴식 · 복귀 후 OVR +1 · 사기 +6 · 케미 +2`,
          injuryGamesDelta: 2,
          ovrDelta: 1,
          moraleDelta: 6,
          chemistryDelta: 2,
          gmRepDelta: 2,
          tone: 'supportive',
          logText: `[메디컬] ${star.name}에게 2경기 예방 휴식을 부여해 최상의 컨디션 회복을 지원했습니다.`,
        },
        {
          id: 'c2',
          label: '출전시간 제한으로 관리하며 원정 동행',
          effectHint: `${star.name} 사기 +2 · 팀 케미 +2 · 감독 핫시트 -2`,
          moraleDelta: 2,
          chemistryDelta: 2,
          hotSeatDelta: -2,
          tone: 'balanced',
          logText: `[메디컬] ${star.name}의 출전시간을 조절하며 팀 리듬을 유지했습니다.`,
        },
        {
          id: 'c3',
          label: '풀타임 출전 강행 (승리 우선)',
          effectHint: '결장 없음 · 여론 +3 · 선수 사기 -4 · 케미 -2',
          mediaDelta: 3,
          moraleDelta: -4,
          chemistryDelta: -2,
          tone: 'firm',
          logText: `[메디컬] ${star.name}이 휴식 없이 계속 출전을 강행합니다.`,
        },
      ],
    },
    // CAT-04: Players-only locker room meeting / veteran role
    {
      id: `evt-locker-${date}`,
      category: 'CAT-04 · 팀 다이나믹',
      title: `라커룸 긴장: ${vet.name}의 볼 점유율 불만`,
      description: `${vet.name} 선수가 최근 공격 전술에서 자신의 클러치 역할이 줄어들었다며 단장 면담을 요청했습니다.`,
      targetPlayerId: vet.id,
      targetPlayerName: vet.name,
      choices: [
        {
          id: 'c1',
          label: '베테랑 리더십을 존중하며 클러치 전술 비중 확대',
          effectHint: `${vet.name} OVR +1 · 사기 +9 · 케미 +5 · 감독 핫시트 -3`,
          ovrDelta: 1,
          moraleDelta: 9,
          chemistryDelta: 5,
          hotSeatDelta: -3,
          tone: 'supportive',
          logText: `[라커룸] ${vet.name}과의 면담이 성공적으로 끝나 팀 사기와 결속력이 크게 올랐습니다.`,
        },
        {
          id: 'c2',
          label: '감독·에이스와 3자 미팅을 주선해 역할 분담 재정립',
          effectHint: `${vet.name} 사기 +5 · 케미 +6 · GM 문화평판 +3`,
          moraleDelta: 5,
          chemistryDelta: 6,
          gmRepDelta: 3,
          tone: 'balanced',
          logText: `[라커룸] 프런트 중재로 ${vet.name}과 코칭스태프가 전술 역할에 원만히 합의했습니다.`,
        },
        {
          id: 'c3',
          label: '팀 우선 원칙 강조 (단호한 규율 확립)',
          effectHint: `${vet.name} OVR -1 · 사기 -8 · 케미 -3 · 감독 핫시트 -4`,
          ovrDelta: -1,
          moraleDelta: -8,
          chemistryDelta: -3,
          hotSeatDelta: -4,
          tone: 'firm',
          logText: `[라커룸] ${vet.name}에게 팀 규율을 강조했으나 일시적인 불만이 남았습니다.`,
        },
      ],
    },
    // CAT-05/06: Young player breakout & veteran mentorship
    {
      id: `evt-breakout-${date}`,
      category: 'CAT-06 · 선수 성장',
      title: `${young.name}의 특별 슈팅·볼핸들링 돌파구`,
      description: `육성 코치진에 따르면 ${young.name}(${young.age}세, OVR ${young.ovr})이 최근 3점 슛과 픽앤롤 리딩에서 눈에 띄는 비약을 보이고 있습니다.`,
      targetPlayerId: young.id,
      targetPlayerName: young.name,
      choices: [
        {
          id: 'c1',
          label: '공격 롤 전폭 확대 & 핵심 유닛 승격',
          effectHint: `${young.name} OVR +2 · 사기 +10 · 케미 +4 · 여론 +5`,
          ovrDelta: 2,
          moraleDelta: 10,
          chemistryDelta: 4,
          mediaDelta: 5,
          hotSeatDelta: -3,
          tone: 'supportive',
          logText: `[성장] ${young.name}에게 공격 롤을 확대 부여해 OVR +2 급성장했습니다!`,
        },
        {
          id: 'c2',
          label: `${vet.name}과 1:1 멘토십 매칭 후 점진적 비중 확대`,
          effectHint: `${young.name} OVR +1 · 팀 케미 +6 · GM 문화평판 +3`,
          ovrDelta: 1,
          moraleDelta: 6,
          chemistryDelta: 6,
          gmRepDelta: 3,
          tone: 'balanced',
          logText: `[성장] ${vet.name}의 멘토링 속에 ${young.name}이 안정적으로 성장(OVR +1)했습니다.`,
        },
        {
          id: 'c3',
          label: '수비 집중력을 더 검증한 뒤 출전시간 결정',
          effectHint: `${young.name} 사기 -2 · 감독 핫시트 -2 · 팀 케미 +1`,
          moraleDelta: -2,
          hotSeatDelta: -2,
          chemistryDelta: 1,
          tone: 'firm',
          logText: `[성장] 코칭스태프 기조에 따라 ${young.name}의 수비 검증 기간을 연장했습니다.`,
        },
      ],
    },
    // CAT-07: Momentum & players-only dinner (§49)
    {
      id: `evt-momentum-${date}`,
      category: 'CAT-07 · 심리 & 모멘텀 (§49)',
      title: `원정 4연전 앞둔 선수단 자체 팀 빌딩 제안`,
      description: `에이스 ${star.name}이 다가오는 원정 연전을 앞두고 구단 지원 하에 선수단 전원 만찬 및 팀 미팅을 제안했습니다.`,
      targetPlayerId: star.id,
      targetPlayerName: star.name,
      choices: [
        {
          id: 'c1',
          label: '구단 프라이빗 만찬 전액 지원 & 단장 격려사',
          effectHint: '팀 케미 +7 · 선수단 사기 +6 · 여론 +4 · GM 평판 +3',
          chemistryDelta: 7,
          moraleDelta: 6,
          mediaDelta: 4,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[모멘텀] ${star.name} 주도의 팀 빌딩 만찬으로 라커룸 결속력이 최고조에 달했습니다!`,
        },
        {
          id: 'c2',
          label: '선수들만의 자율 회동으로 존중 (프런트 불참)',
          effectHint: '팀 케미 +5 · 선수단 사기 +4 · 감독 핫시트 -2',
          chemistryDelta: 5,
          moraleDelta: 4,
          hotSeatDelta: -2,
          tone: 'balanced',
          logText: `[모멘텀] 선수단 자체 회동(Players-Only Meeting)으로 결속이 단단해졌습니다.`,
        },
        {
          id: 'c3',
          label: '원정 일정이 빡빡하니 휴식과 비디오 미팅에 집중 권장',
          effectHint: '팀 케미 -2 · 구단주 신임 +1 · 감독 핫시트 -1',
          chemistryDelta: -2,
          trustDelta: 1,
          hotSeatDelta: -1,
          tone: 'firm',
          logText: `[모멘텀] 팀 빌딩 대신 비디오 분석과 회복에 집중하도록 일정이 조정됐습니다.`,
        },
      ],
    },
    // CAT-11: Media / Coach tactics debate (§81)
    {
      id: `evt-media-${date}`,
      category: 'CAT-11 · 미디어 & 기자회견 (§81)',
      title: `현지 기자회견: ${team.coach.name} 감독 전술 논쟁`,
      description: `현지 비트 라이터가 최근 클러치 경기 운영과 관련해 ${team.coach.name} 감독의 로테이션 전략에 공개 의문을 제기했습니다.`,
      choices: [
        {
          id: 'c1',
          label: '감독을 공개적으로 전폭 지지하며 외부 흔들기 차단',
          effectHint: '감독 핫시트 -10 · 팀 케미 +5 · 여론 +2',
          hotSeatDelta: -10,
          chemistryDelta: 5,
          mediaDelta: 2,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[미디어] 단장이 ${team.coach.name} 감독을 공개 지지하며 라커룸이 안정되었습니다.`,
        },
        {
          id: 'c2',
          label: '"매일 비디오로 함께 개선점을 찾고 있다" 원론적 대응',
          effectHint: '여론 +4 · GM 언론평판 +3 · 팀 케미 +1',
          mediaDelta: 4,
          gmRepDelta: 3,
          chemistryDelta: 1,
          tone: 'balanced',
          logText: `[미디어] 단장의 노련한 언론 대응으로 불필요한 잡음을 조기에 진화했습니다.`,
        },
        {
          id: 'c3',
          label: '성적으로 증명해야 한다며 공개 압박 메시지 발신',
          effectHint: `감독 핫시트 +12 · ${star.name} OVR +1 · 여론 +5 · 케미 -4`,
          hotSeatDelta: 12,
          ovrDelta: 1,
          mediaDelta: 5,
          chemistryDelta: -4,
          tone: 'provocative',
          logText: `[미디어] 단장의 강경 발언 이후 선수단 긴장감이 높아졌습니다 (${star.name} OVR +1).`,
        },
      ],
    },
    // CAT-11: Social media controversy (§81-B)
    {
      id: `evt-social-${date}`,
      category: 'CAT-11 · 소셜 & 미디어 이슈',
      title: `SNS 파장: ${coStar.name}의 팟캐스트 발언 논란`,
      description: `${coStar.name}이 최근 출연한 농구 팟캐스트에서 심판 판정과 리그 일정에 대해 직설적인 불만을 쏟아내며 팬·미디어 논쟁이 커지고 있습니다.`,
      targetPlayerId: coStar.id,
      targetPlayerName: coStar.name,
      choices: [
        {
          id: 'c1',
          label: '선수 표현의 자유를 감싸며 구단 공식 해명 성명 발표',
          effectHint: `${coStar.name} 사기 +8 · 케미 +4 · 여론 -3`,
          moraleDelta: 8,
          chemistryDelta: 4,
          mediaDelta: -3,
          tone: 'supportive',
          logText: `[소셜] 구단이 ${coStar.name}을 감싸며 라커룸 신뢰를 지켰습니다.`,
        },
        {
          id: 'c2',
          label: '비공개 면담으로 주의 전달 + 유쾌한 자선 캠페인으로 여론 전환',
          effectHint: '여론 +7 · GM 언론평판 +4 · 케미 +2 · 사기 +2',
          mediaDelta: 7,
          gmRepDelta: 4,
          chemistryDelta: 2,
          moraleDelta: 2,
          tone: 'balanced',
          logText: `[소셜] 재치 있는 PR 대응으로 ${coStar.name}의 발언 논란을 긍정 여론으로 반전시켰습니다.`,
        },
        {
          id: 'c3',
          label: '구단 내부 벌금 및 미디어 가이드라인 엄격 적용',
          effectHint: '여론 +5 · 구단주 신임 +2 · 선수 사기 -7 · 케미 -3',
          mediaDelta: 5,
          trustDelta: 2,
          moraleDelta: -7,
          chemistryDelta: -3,
          tone: 'firm',
          logText: `[소셜] ${coStar.name}에게 내부 징계를 부과해 대외 신뢰는 지켰으나 불만이 남았습니다.`,
        },
      ],
    },
    // CAT-12: East Asia / Global market showcase (§93)
    {
      id: `evt-asia-${date}`,
      category: 'CAT-12 · 글로벌 & 동아시아 마켓 (§93)',
      title: `동아시아 글로벌 팬 페스트 & 중계 스포트라이트 초청`,
      description: `NBA 아시아 사무국이 ${team.name}의 스타 파워를 주목하며 서울·도쿄 동시 생중계 팬 미팅 및 글로벌 스폰서 캠페인 참여를 제안했습니다.`,
      choices: [
        {
          id: 'c1',
          label: '구단 주력 스타 총출동 — 대규모 글로벌 팬 캠페인 수락',
          effectHint: '여론 +9 · 구단주 신임 +5 · 팀 케미 +3 · GM 평판 +3',
          mediaDelta: 9,
          trustDelta: 5,
          chemistryDelta: 3,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[글로벌] 동아시아 팬 페스트가 대성황을 이루며 구단 브랜드 가치와 구단주 신임도가 상승했습니다!`,
        },
        {
          id: 'c2',
          label: '벤치·영건 위주 온라인 콘텐츠 참여로 피로 최소화',
          effectHint: '여론 +4 · 구단주 신임 +2 · 팀 케미 +2',
          mediaDelta: 4,
          trustDelta: 2,
          chemistryDelta: 2,
          tone: 'balanced',
          logText: `[글로벌] 선수단 체력 부담 없이 동아시아 글로벌 마케팅 효과를 챙겼습니다.`,
        },
        {
          id: 'c3',
          label: '정규시즌 경기 집중을 위해 정중히 고사',
          effectHint: '감독 핫시트 -3 · 팀 케미 +1 · 구단주 신임 -2',
          hotSeatDelta: -3,
          chemistryDelta: 1,
          trustDelta: -2,
          tone: 'firm',
          logText: `[글로벌] 경기 집중을 이유로 아시아 프로모션을 고사했습니다.`,
        },
      ],
    },
    // CAT-12: NBA League Office PPP / Audit Special Event (§94)
    {
      id: `evt-league-office-${date}`,
      category: 'CAT-12 · NBA 사무국 특별 이벤트 (§94)',
      title: `NBA 사무국 선수 출전 정책(PPP) & 로테이션 점검 통보`,
      description: `NBA 사무국이 전국 중계 경기의 스타 선수 출전 규정(Player Participation Policy) 준수 여부를 모니터링 중이라며 공식 로테이션 계획 제출을 요청했습니다.`,
      choices: [
        {
          id: 'c1',
          label: '전국 중계 경기 스타 출전 확약 및 투명한 메디컬 리포트 제출',
          effectHint: '여론 +6 · 구단주 신임 +3 · GM 평판 +4 · 케미 +2',
          mediaDelta: 6,
          trustDelta: 3,
          gmRepDelta: 4,
          chemistryDelta: 2,
          tone: 'balanced',
          logText: `[사무국] NBA 사무국 PPP 점검을 모범적으로 통과해 구단 신뢰도가 올랐습니다.`,
        },
        {
          id: 'c2',
          label: '선수 보호 최우선 입장 소명 (메디컬 데이터 근거 제시)',
          effectHint: '선수 사기 +6 · 팀 케미 +4 · 여론 -2',
          moraleDelta: 6,
          chemistryDelta: 4,
          mediaDelta: -2,
          tone: 'supportive',
          logText: `[사무국] 선수 건강 보호 원칙을 강하게 소명해 라커룸의 지지를 얻었습니다.`,
        },
        {
          id: 'c3',
          label: '리그의 과도한 일정 밀도를 공개 비판하며 역공',
          effectHint: '선수 사기 +8 · 여론 +5 · 구단주 신임 -3',
          moraleDelta: 8,
          mediaDelta: 5,
          trustDelta: -3,
          tone: 'provocative',
          logText: `[사무국] 단장의 백투백 일정 비판 발언에 선수 노조와 팬들이 열광했으나 구단주가 우려를 표했습니다.`,
        },
      ],
    },
    // CAT-08: Owner strategic checkpoint
    {
      id: `evt-owner-${date}`,
      category: 'CAT-08 · 구단주 & 프런트',
      title: `구단주 정기 미팅 (${team.gm.direction})`,
      description: `구단주가 현재 성적(${team.wins}승 ${team.losses}패)과 라커룸 분위기를 점검하며 향후 시즌 방향성에 대한 단장의 전략 보고를 요청했습니다.`,
      choices: [
        {
          id: 'c1',
          label: '플레이오프 승부수 및 전력 보강 로드맵 보고',
          effectHint: '구단주 신임 +4 · 감독 핫시트 -5 · 팀 케미 +3',
          trustDelta: 4,
          hotSeatDelta: -5,
          chemistryDelta: 3,
          tone: 'supportive',
          logText: `[프런트] 구단주에게 공격적인 플레이오프 승부수 계획을 보고해 전폭 지지를 얻었습니다.`,
        },
        {
          id: 'c2',
          label: '미래 드래프트 픽·캡 유연성·영건 육성 균형안 보고',
          effectHint: `${young.name} OVR +1 · 구단주 신임 +3 · GM 평판 +3`,
          ovrDelta: 1,
          trustDelta: 3,
          gmRepDelta: 3,
          hotSeatDelta: -3,
          tone: 'balanced',
          logText: `[프런트] 구단주가 장기 플랜에 동의하며 ${young.name} 중심 육성을 승인했습니다.`,
        },
        {
          id: 'c3',
          label: '단기 성적보다 전면 리툴링 권한 위임 요청',
          effectHint: '구단주 신임 +2 · 여론 -3 · 팀 케미 -2',
          trustDelta: 2,
          mediaDelta: -3,
          chemistryDelta: -2,
          tone: 'firm',
          logText: `[프런트] 구단주에게 과감한 리툴링 재량권을 요청했습니다.`,
        },
      ],
    },
  ];

  // Contextual bonus event if user put a player on the trade block
  if (tradeBlockPlayer) {
    pool.push({
      id: `evt-tb-${tradeBlockPlayer.id}-${date}`,
      category: 'CAT-03 · 트레이드 & 루머',
      title: `트레이드 블록 파장: ${tradeBlockPlayer.name} 에이전트 항의`,
      description: `트레이드 매물로 등록된 ${tradeBlockPlayer.name}(OVR ${tradeBlockPlayer.ovr})의 이름이 타 구단 소식통을 통해 언론에 유출되며 라커룸이 술렁이고 있습니다.`,
      targetPlayerId: tradeBlockPlayer.id,
      targetPlayerName: tradeBlockPlayer.name,
      choices: [
        {
          id: 'c1',
          label: '즉시 면담해 유출 경위를 사과하고 프로다운 마무리를 약속',
          effectHint: `${tradeBlockPlayer.name} 사기 +6 · 케미 +3 · GM 평판 +3`,
          moraleDelta: 6,
          chemistryDelta: 3,
          gmRepDelta: 3,
          tone: 'supportive',
          logText: `[트레이드 루머] ${tradeBlockPlayer.name}과 직접 소통해 라커룸 동요를 최소화했습니다.`,
        },
        {
          id: 'c2',
          label: '"모든 구단이 일상적으로 하는 시장 탐색"이라며 담담히 일축',
          effectHint: '여론 +3 · 팀 케미 -1 · GM 언론평판 +2',
          mediaDelta: 3,
          chemistryDelta: -1,
          gmRepDelta: 2,
          tone: 'balanced',
          logText: `[트레이드 루머] 단장이 시장 탐색 루머를 담담하게 일축했습니다.`,
        },
        {
          id: 'c3',
          label: '루머를 지렛대 삼아 타 구단 입찰 경쟁 유도',
          effectHint: `${tradeBlockPlayer.name} 사기 -8 · 케미 -4 · GM 협상평판 +3`,
          moraleDelta: -8,
          chemistryDelta: -4,
          gmRepDelta: 3,
          tone: 'provocative',
          logText: `[트레이드 루머] 입찰 경쟁을 유도했으나 라커룸 내부 불안감이 커졌습니다.`,
        },
      ],
    });
  }

  // Contextual bonus event if team has a Two-Way prospect shining
  if (twoWay) {
    pool.push({
      id: `evt-tw-${twoWay.id}-${date}`,
      category: 'CAT-05 · 유망주 & 투웨이',
      title: `투웨이 원석 ${twoWay.name}의 G-리그 폭발 소식`,
      description: `투웨이(TW) 계약 중인 ${twoWay.name}(OVR ${twoWay.ovr})이 G-리그에서 연일 맹활약하며 1군 로테이션 콜업 기회를 간절히 바라고 있습니다.`,
      targetPlayerId: twoWay.id,
      targetPlayerName: twoWay.name,
      choices: [
        {
          id: 'c1',
          label: '1군 합류 훈련 및 가비지 타임 기회 약속',
          effectHint: `${twoWay.name} OVR +2 · 사기 +10 · 팀 케미 +3`,
          ovrDelta: 2,
          moraleDelta: 10,
          chemistryDelta: 3,
          tone: 'supportive',
          logText: `[유망주] 투웨이 ${twoWay.name}에게 1군 기회를 약속하며 OVR +2 도약했습니다!`,
        },
        {
          id: 'c2',
          label: 'G-리그 주전 에이스로 꾸준히 경기 감각 유지 지시',
          effectHint: `${twoWay.name} OVR +1 · 사기 +4 · 팀 케미 +1`,
          ovrDelta: 1,
          moraleDelta: 4,
          chemistryDelta: 1,
          tone: 'balanced',
          logText: `[유망주] ${twoWay.name}이 G-리그 실전을 통해 OVR +1 성장했습니다.`,
        },
        {
          id: 'c3',
          label: '현재 1군 로테이션 포화 상태 — 인내를 요구',
          effectHint: `${twoWay.name} 사기 -4 · 감독 핫시트 -1`,
          moraleDelta: -4,
          hotSeatDelta: -1,
          tone: 'firm',
          logText: `[유망주] ${twoWay.name}에게 1군 콜업 대기를 통보했습니다.`,
        },
      ],
    });
  }

  return pool[Math.floor(Math.random() * pool.length)];
}
