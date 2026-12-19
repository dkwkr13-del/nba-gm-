import type {
  CeremonyHistoryRecord,
  CeremonySpeechStyle,
  CeremonyType,
  ChampionshipRingArtifact,
  FrontOfficeState,
  GmCareerState,
  HallOfFameInductee,
  InboxMessage,
  LeagueRecordsState,
  Player,
  PlayerCareerStats,
  RetiredJerseyEntry,
  RingRecipientEntry,
  SeasonHistoryRecord,
  Team,
  TeamBusinessState,
} from '../../types/game';
import { formatMillions } from '../../utils/format';

export interface CeremonySpeechOption {
  style: CeremonySpeechStyle;
  title: string;
  badge: string;
  quoteTemplate: string;
  cashBonus: number;
  fanDelta: number;
  chemDelta: number;
  trustDelta: number;
  rewardText: string;
}

export interface DynastyCeremonyPayload {
  id: string;
  type: CeremonyType;
  season: string;
  date: string;
  teamId: string;
  teamAbbr: string;
  teamName: string;
  teamPrimaryColor: string;
  teamSecondaryColor: string;
  title: string;
  subtitle: string;
  honoreeName: string;
  arenaProgram: string[];
  ringArtifact?: ChampionshipRingArtifact;
  retiredJersey?: RetiredJerseyEntry;
  hofInductee?: HallOfFameInductee;
  speechOptions: CeremonySpeechOption[];
}

export interface JerseyCandidateRecommendation {
  playerId: string;
  playerName: string;
  pos: string;
  age: number;
  ovr: number;
  suggestedNumber: number;
  honorsLabel: string;
  dedicationNote: string;
}

export interface DynastyLegacyProfile {
  tierLabel: string;
  tierColor: string;
  legacyScore: number; // 0..1000
  historicalTitleCount: number;
  userEraRings: number;
  totalTitleCount: number;
  nbaCupTitles: number;
  retiredJerseyCount: number;
  hofCount: number;
  ceremonyCount: number;
  nextTierLabel: string;
  nextTierGap: number;
  jerseyCandidates: JerseyCandidateRecommendation[];
}

const HISTORICAL_FRANCHISE_TITLES: Record<string, number> = {
  BOS: 18,
  LAL: 17,
  GSW: 7,
  CHI: 6,
  SAS: 5,
  PHI: 3,
  DET: 3,
  MIA: 3,
  NYK: 2,
  HOU: 2,
  MIL: 2,
  OKC: 2,
  DEN: 1,
  DAL: 1,
  CLE: 1,
  TOR: 1,
  POR: 1,
  WAS: 1,
  ATL: 1,
  SAC: 1,
};

export const CEREMONY_SPEECH_OPTIONS: CeremonySpeechOption[] = [
  {
    style: 'dynasty_vow',
    title: '🏆 왕조 선포 연설 (Dynasty Vow)',
    badge: '우승 DNA · 케미/신뢰',
    quoteTemplate:
      '"오늘 밤 천장에 올라가는 이 영광은 끝이 아니라 새로운 NBA 왕조의 서막입니다. 우리는 여기서 멈추지 않고 다시 정상에 설 것입니다!"',
    cashBonus: 1_500_000,
    fanDelta: 8,
    chemDelta: 6,
    trustDelta: 5,
    rewardText: '팀 케미 +6 · 팬 만족도 +8 · GM 신뢰 +5 · 기념 수익 +$1.5M',
  },
  {
    style: 'fan_tribute',
    title: '🎉 홈 팬 헌정 감사 연설 (Fan Tribute)',
    badge: '흥행 폭발 · 현금/팬',
    quoteTemplate:
      '"매 경기 아레나를 가득 채워주신 팬 여러분이 진짜 MVP입니다. 이 반지와 배너는 도시 전체의 이름으로 영원히 빛날 것입니다!"',
    cashBonus: 4_000_000,
    fanDelta: 12,
    chemDelta: 3,
    trustDelta: 3,
    rewardText: '기념 굿즈·티켓 +$4.0M · 팬 만족도 +12 · 팀 케미 +3 · GM 신뢰 +3',
  },
  {
    style: 'legacy_torch',
    title: '🔥 프랜차이즈 레전드 계승 연설 (Legacy Torch)',
    badge: '라커룸 결속 · 육성 문화',
    quoteTemplate:
      '"위대한 선배들이 쌓아 올린 프랜차이즈 문화를 다음 세대에게 온전히 계승하겠습니다. 우리 구단의 자부심이 곧 라커룸의 기준입니다!"',
    cashBonus: 2_000_000,
    fanDelta: 6,
    chemDelta: 9,
    trustDelta: 4,
    rewardText: '팀 케미 +9 · 팬 만족도 +6 · GM 신뢰 +4 · 기념 수익 +$2.0M',
  },
];

export function getFranchiseHistoricalTitles(teamAbbr: string): number {
  return HISTORICAL_FRANCHISE_TITLES[teamAbbr.toUpperCase()] ?? 0;
}

function deriveSuggestedJerseyNumber(player: Player, takenNumbers: Set<number>): number {
  if (
    typeof player.jerseyNumber === 'number' &&
    player.jerseyNumber >= 0 &&
    player.jerseyNumber <= 99 &&
    player.jerseyNumber !== 6 &&
    !takenNumbers.has(player.jerseyNumber)
  ) {
    return player.jerseyNumber;
  }
  // Deterministic jersey number seed from player name/id, avoiding already retired numbers and #6
  let hash = 0;
  for (let i = 0; i < player.name.length; i += 1) {
    hash = (hash * 31 + player.name.charCodeAt(i)) % 97;
  }
  const preferredPool = [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 25, 30, 34, 35, 44, 77];
  const startIdx = hash % preferredPool.length;
  for (let i = 0; i < preferredPool.length; i += 1) {
    const candidate = preferredPool[(startIdx + i) % preferredPool.length];
    if (candidate !== 6 && !takenNumbers.has(candidate)) return candidate;
  }
  for (let n = 1; n <= 99; n += 1) {
    if (n !== 6 && !takenNumbers.has(n)) return n;
  }
  return 99;
}

export function createChampionshipRingArtifact(params: {
  team: Team;
  season: string;
  runnerUpName: string;
  seriesScore: string;
  finalsMvpName: string;
  finalsMvpStats?: string;
  existingUserRings: number;
  isCommemorativePreview?: boolean;
}): ChampionshipRingArtifact {
  const {
    team,
    season,
    runnerUpName,
    seriesScore,
    finalsMvpName,
    finalsMvpStats = 'Finals MVP · 압도적 클러치 지배력',
    existingUserRings,
    isCommemorativePreview = false,
  } = params;

  const baseHist = getFranchiseHistoricalTitles(team.abbr);
  const ringNumber = isCommemorativePreview
    ? Math.max(1, baseHist)
    : baseHist + existingUserRings + 1;

  const caratCount = Number((15.2 + Math.min(4.8, existingUserRings * 0.65 + (team.wins >= 60 ? 0.8 : 0.3))).toFixed(1));
  const diamondCount = 82 + Math.max(16, team.wins > 0 ? Math.min(36, Math.round(team.wins / 2)) : 16);

  const sortedRoster = [...team.players].sort((a, b) => b.ovr - a.ovr).slice(0, 8);
  const rosterRecipients: RingRecipientEntry[] = sortedRoster.map((p, idx) => ({
    playerId: p.id,
    name: p.name,
    pos: p.pos,
    ovr: p.ovr,
    roleTag:
      p.name === finalsMvpName
        ? '🏆 FINALS MVP'
        : idx < 5
          ? '주전 핵심 로스터'
          : '식스맨 · 로테이션',
  }));

  return {
    id: `ring-${team.id}-${season}-${isCommemorativePreview ? 'commem' : 'title'}-${Date.now()}`,
    season,
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    teamPrimaryColor: team.colors.primary,
    teamSecondaryColor: team.colors.secondary,
    ringNumber,
    caratCount,
    diamondCount,
    engravedMotto: isCommemorativePreview
      ? `${team.abbr} DYNASTY HERITAGE · #${ringNumber} LEGACY RING`
      : `${season} WORLD CHAMPIONS · ${seriesScore} vs ${runnerUpName}`,
    finalsMvpName,
    finalsMvpStats,
    runnerUpName,
    seriesScore,
    rosterRecipients,
    bannerRaised: false,
    isCommemorativePreview,
  };
}

export function buildRingNightCeremony(params: {
  ring: ChampionshipRingArtifact;
  team: Team;
  currentDate: string;
}): DynastyCeremonyPayload {
  const { ring, team, currentDate } = params;
  const titlePrefix = ring.isCommemorativePreview
    ? `💍 ${team.name} 역대 왕조 기념 반지 수여식 & 레거시 나이트`
    : `🏆 ${ring.season} NBA 파이널 우승 반지 수여식 & 천장 배너 게양`;

  return {
    id: `ceremony-ring-${ring.id}`,
    type: 'ring_night',
    season: ring.season,
    date: currentDate,
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    teamPrimaryColor: team.colors.primary,
    teamSecondaryColor: team.colors.secondary,
    title: titlePrefix,
    subtitle: `통산 제${ring.ringNumber}호 챔피언십 링 (${ring.caratCount}ct · 다이아몬드 ${ring.diamondCount}석) · Finals MVP ${ring.finalsMvpName}`,
    honoreeName: `${team.name} (${ring.season})`,
    arenaProgram: [
      `1부: 홈 아레나 조명 암전 & ${ring.season} 파이널 하이라이트 대형 전광판 상영`,
      `2부: 아담 실버 커미셔너 · 구단주 주관 ${ring.caratCount}ct 챔피언십 링 수여식 (주전·로테이션 ${ring.rosterRecipients.length}명)`,
      `3부: 천장 래프터(Rafters) 「${ring.season} WORLD CHAMPIONS」 골드 배너 공식 게양`,
      `4부: 단장(GM) 공식 기념 연설 & 개막전 특별 머천다이징·라커룸 버프 발동`,
    ],
    ringArtifact: ring,
    speechOptions: CEREMONY_SPEECH_OPTIONS,
  };
}

export function buildJerseyRetirementCeremony(params: {
  jersey: RetiredJerseyEntry;
  team: Team;
  currentDate: string;
}): DynastyCeremonyPayload {
  const { jersey, team, currentDate } = params;
  return {
    id: `ceremony-jersey-${jersey.id}-${Date.now()}`,
    type: 'jersey_retirement',
    season: jersey.retiredSeason,
    date: currentDate,
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    teamPrimaryColor: team.colors.primary,
    teamSecondaryColor: team.colors.secondary,
    title: `👕 ${team.abbr} #${jersey.jerseyNumber} ${jersey.playerName} 영구결번 천장 게양식`,
    subtitle: `${jersey.honorsLabel} · 헌정 시즌 ${jersey.retiredSeason}`,
    honoreeName: `#${jersey.jerseyNumber} ${jersey.playerName}`,
    arenaProgram: [
      `1부: 하프타임 아레나 스포트라이트 점등 및 #${jersey.jerseyNumber} ${jersey.playerName} 커리어 헌정 영상 상영`,
      `2부: 프랜차이즈 레전드 동료·가족 대표 축사 및 구단 명예 방명록 서명`,
      `3부: ${team.name} 홈 아레나 천장 래프터에 #${jersey.jerseyNumber} 영구결번 배너 공식 게양`,
      `4부: 단장(GM) 헌정 연설 및 구단 영구결번 기록실 영구 등재`,
    ],
    retiredJersey: jersey,
    speechOptions: CEREMONY_SPEECH_OPTIONS,
  };
}

export function buildHofInductionCeremony(params: {
  inductee: HallOfFameInductee;
  team: Team;
  currentDate: string;
}): DynastyCeremonyPayload {
  const { inductee, team, currentDate } = params;
  return {
    id: `ceremony-hof-${inductee.playerId}-${Date.now()}`,
    type: 'hof_induction',
    season: inductee.inductedSeason,
    date: currentDate,
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    teamPrimaryColor: team.colors.primary,
    teamSecondaryColor: team.colors.secondary,
    title: `🏛️ 네이스미스 농구 명예의 전당(HOF) 공식 헌액식 — ${inductee.name}`,
    subtitle: `HOF 지수 ${inductee.hofScore}점 · 통산 ${inductee.totalPts.toLocaleString()}득점 · 우승 ${inductee.championships}회 · MVP ${inductee.mvps}회`,
    honoreeName: inductee.name,
    arenaProgram: [
      `1부: 스프링필드 네이스미스 명예의 전당 공식 입성 행진 및 오렌지 HOF 재킷 수여`,
      `2부: ${inductee.name} 통산 ${inductee.seasons}시즌 업적 동판(Bronze Bust) 제막식`,
      `3부: ${team.name} 프랜차이즈 다이너스티 공헌 인증 및 명예의 전당 영구 헌액`,
      `4부: 단장(GM) 축하 연설 및 구단 위상·팬덤 보너스 반영`,
    ],
    hofInductee: inductee,
    speechOptions: CEREMONY_SPEECH_OPTIONS,
  };
}

export function buildSyntheticHofShowcase(params: {
  team: Team;
  season: string;
  careerStats: Record<string, PlayerCareerStats>;
}): HallOfFameInductee {
  const { team, season, careerStats } = params;
  const star = [...team.players].sort((a, b) => b.ovr - a.ovr)[0];
  const st = star ? careerStats[star.id] : undefined;
  const name = star?.name ?? `${team.abbr} Franchise Icon`;
  const seasons = Math.max(st?.seasons ?? 10, Math.max(4, (star?.age ?? 30) - 19));
  const totalPts = Math.max(st?.pts ?? 0, Math.round(seasons * 72 * ((star?.ovr ?? 88) * 0.27)));
  const ppg = Number((totalPts / Math.max(1, seasons * 70)).toFixed(1));
  return {
    playerId: star?.id ?? `hof-icon-${team.id}`,
    name,
    pos: star?.pos ?? 'SF',
    primaryTeamId: team.id,
    inductedSeason: season,
    hofScore: Math.max(68, Math.min(99, (star?.ovr ?? 88) - 4)),
    seasons,
    totalPts,
    careerPpg: ppg,
    careerRpg: Number((5.8 + (star?.pos === 'C' || star?.pos === 'PF' ? 3.9 : 0.8)).toFixed(1)),
    careerApg: Number((5.2 + (star?.pos === 'PG' ? 3.4 : 0.6)).toFixed(1)),
    mvps: (star?.ovr ?? 85) >= 92 ? 2 : 1,
    finalsMvps: 1,
    championships: Math.max(1, st?.championships ?? 1),
    allNbaTotal: Math.max(6, Math.round(seasons * 0.7)),
    summary: `${team.name} 프랜차이즈를 대표하는 시대의 아이콘 · 다이너스티 명예의 전당 헌액 특별 쇼케이스`,
  };
}

export function completeDynastyCeremony(params: {
  ceremony: DynastyCeremonyPayload;
  speechStyle: CeremonySpeechStyle;
  teams: Team[];
  userTeamId: string | null;
  business: TeamBusinessState | null;
  frontOffice: FrontOfficeState | null;
  leagueRecords: LeagueRecordsState;
  currentDate: string;
}): {
  teams: Team[];
  business: TeamBusinessState | null;
  frontOffice: FrontOfficeState | null;
  leagueRecords: LeagueRecordsState;
  record: CeremonyHistoryRecord;
  inboxMessage: InboxMessage;
  logMessage: string;
  rewardSummary: string;
} {
  const { ceremony, speechStyle, userTeamId, currentDate } = params;
  const option =
    ceremony.speechOptions.find((o) => o.style === speechStyle) ?? CEREMONY_SPEECH_OPTIONS[0];

  const nextTeams = structuredClone(params.teams);
  const nextBusiness = params.business ? structuredClone(params.business) : null;
  const nextFo = params.frontOffice ? structuredClone(params.frontOffice) : null;
  const nextRecords = structuredClone(params.leagueRecords);

  const userTeam = nextTeams.find((t) => t.id === userTeamId);
  if (userTeam) {
    userTeam.chemistry = Math.max(0, Math.min(100, (userTeam.chemistry ?? 75) + option.chemDelta));
  }
  if (nextBusiness) {
    nextBusiness.cashReserve += option.cashBonus;
    nextBusiness.fanSatisfaction = Math.min(100, nextBusiness.fanSatisfaction + option.fanDelta);
  }
  if (nextFo) {
    nextFo.gmTrust = Math.min(100, nextFo.gmTrust + option.trustDelta);
  }

  // Update ring artifact bannerRaised state if this was a Ring Night ceremony
  if (ceremony.type === 'ring_night' && ceremony.ringArtifact) {
    const rings = nextRecords.championshipRings ?? [];
    const existingIdx = rings.findIndex((r) => r.id === ceremony.ringArtifact!.id);
    const updatedRing: ChampionshipRingArtifact = {
      ...ceremony.ringArtifact,
      bannerRaised: true,
      ceremonyDate: currentDate,
      speechStyle,
    };
    if (existingIdx >= 0) {
      rings[existingIdx] = updatedRing;
    } else {
      rings.unshift(updatedRing);
    }
    nextRecords.championshipRings = rings.slice(0, 24);
  }

  const rewardSummary = `현금 +${formatMillions(option.cashBonus)} · 팬 만족도 +${option.fanDelta} · 팀 케미 +${option.chemDelta} · GM 신뢰 +${option.trustDelta}`;
  const record: CeremonyHistoryRecord = {
    id: `ceremony-hist-${ceremony.type}-${Date.now()}`,
    type: ceremony.type,
    season: ceremony.season,
    date: currentDate,
    teamId: ceremony.teamId,
    teamAbbr: ceremony.teamAbbr,
    title: ceremony.title,
    honoreeName: ceremony.honoreeName,
    speechStyle,
    speechLabel: option.title,
    rewardSummary,
  };
  nextRecords.ceremonyLog = [record, ...(nextRecords.ceremonyLog ?? [])].slice(0, 30);

  const typeLabel =
    ceremony.type === 'ring_night'
      ? '우승 반지 수여식'
      : ceremony.type === 'jersey_retirement'
        ? '영구결번 세리머니'
        : '명예의 전당 헌액식';

  const inboxMessage: InboxMessage = {
    id: `msg-ceremony-${ceremony.type}-${Date.now()}`,
    date: currentDate,
    category: 'media',
    senderName: `${ceremony.teamName} 구단 이벤트실`,
    senderRole: 'Dynasty Ceremony Official Broadcast',
    subject: `✨ [${typeLabel} 성료] ${ceremony.title}`,
    body:
      `${ceremony.teamName} 홈 아레나에서 역사적인 ${typeLabel}이 성대하게 거행되었습니다.\n\n` +
      `• 헌정 대상: ${ceremony.honoreeName}\n` +
      `• 단장(GM) 연설 기조: ${option.title}\n` +
      `• 구단 반영 보너스: ${rewardSummary}\n\n` +
      `[어워드 & 명예의 전당 → 왕조 우승 배너 홀]에서 영구 기록된 세리머니 연대기와 반지 볼트를 언제든 열람할 수 있습니다.`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'archive',
    quickLinkLabel: '왕조 다이너스티 홀 보기',
  };

  const logMessage = `✨ [${typeLabel} 완료] ${ceremony.honoreeName} (${option.title}) — ${rewardSummary}`;

  return {
    teams: nextTeams,
    business: nextBusiness,
    frontOffice: nextFo,
    leagueRecords: nextRecords,
    record,
    inboxMessage,
    logMessage,
    rewardSummary,
  };
}

export function computeDynastyLegacyProfile(params: {
  userTeam: Team | null;
  seasonHistory: SeasonHistoryRecord[];
  leagueRecords: LeagueRecordsState;
  hallOfFame: HallOfFameInductee[];
  gmCareer?: GmCareerState | null;
}): DynastyLegacyProfile {
  const { userTeam, seasonHistory, leagueRecords, hallOfFame, gmCareer } = params;
  const userTeamId = userTeam?.id ?? '';
  const historicalTitleCount = userTeam ? getFranchiseHistoricalTitles(userTeam.abbr) : 0;
  const userEraRings = seasonHistory.filter((h) => h.championId === userTeamId).length;
  const nbaCupTitles = seasonHistory.filter((h) => h.cupChampionId === userTeamId).length;
  const retiredForTeam = leagueRecords.retiredJerseys.filter((j) => j.teamId === userTeamId);
  const hofForTeam = hallOfFame.filter((h) => h.primaryTeamId === userTeamId);
  const ceremonyCount = (leagueRecords.ceremonyLog ?? []).filter(
    (c) => c.teamId === userTeamId
  ).length;
  const careerWins = (gmCareer?.totalWins ?? 0) + (userTeam?.wins ?? 0);

  const legacyScore = Math.min(
    1000,
    Math.round(
      historicalTitleCount * 16 +
        userEraRings * 180 +
        nbaCupTitles * 55 +
        retiredForTeam.length * 32 +
        hofForTeam.length * 75 +
        ceremonyCount * 28 +
        Math.min(140, Math.round(careerWins * 0.6))
    )
  );

  let tierLabel = '신흥 강호 프랜차이즈';
  let tierColor = '#94a3b8';
  let nextTierLabel = '챔피언스 클럽 (300pt)';
  let nextTierGap = Math.max(0, 300 - legacyScore);

  if (legacyScore >= 820) {
    tierLabel = '불멸의 NBA 다이너스티';
    tierColor = '#fdb927';
    nextTierLabel = '최고 등급 달성';
    nextTierGap = 0;
  } else if (legacyScore >= 600) {
    tierLabel = '백투백 골든 왕조';
    tierColor = '#4ade80';
    nextTierLabel = '불멸의 NBA 다이너스티 (820pt)';
    nextTierGap = 820 - legacyScore;
  } else if (legacyScore >= 300) {
    tierLabel = '챔피언스 클럽';
    tierColor = '#38bdf8';
    nextTierLabel = '백투백 골든 왕조 (600pt)';
    nextTierGap = 600 - legacyScore;
  }

  // Recommend top franchise stars on current roster as quick jersey retirement candidates
  const takenNums = new Set(retiredForTeam.map((j) => j.jerseyNumber));
  const retiredNames = new Set(retiredForTeam.map((j) => j.playerName.toLowerCase()));
  const jerseyCandidates: JerseyCandidateRecommendation[] = (userTeam?.players ?? [])
    .filter((p) => (p.ovr >= 85 || p.age >= 31) && !retiredNames.has(p.name.toLowerCase()))
    .sort((a, b) => b.ovr + (b.age >= 32 ? 6 : 0) - (a.ovr + (a.age >= 32 ? 6 : 0)))
    .slice(0, 3)
    .map((p) => {
      const suggestedNumber = deriveSuggestedJerseyNumber(p, takenNums);
      takenNums.add(suggestedNumber);
      return {
        playerId: p.id,
        playerName: p.name,
        pos: p.pos,
        age: p.age,
        ovr: p.ovr,
        suggestedNumber,
        honorsLabel: `${userTeam?.abbr ?? 'NBA'} 핵심 레전드 · OVR ${p.ovr} · ${p.pos}`,
        dedicationNote: `${userTeam?.name ?? '구단'}의 황금기를 이끈 상징적 리더십과 헌신을 영원히 기립니다.`,
      };
    });

  return {
    tierLabel,
    tierColor,
    legacyScore,
    historicalTitleCount,
    userEraRings,
    totalTitleCount: historicalTitleCount + userEraRings,
    nbaCupTitles,
    retiredJerseyCount: retiredForTeam.length,
    hofCount: hofForTeam.length,
    ceremonyCount,
    nextTierLabel,
    nextTierGap,
    jerseyCandidates,
  };
}
