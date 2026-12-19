import type {
  CBAConfig,
  FrontOfficeState,
  GmCareerSeasonRecord,
  GmCareerState,
  GmJobOffer,
  PlayoffState,
  SeasonEndCareerReview,
  Team,
  TeamBusinessState,
} from '../../types/game';
import { computeBusinessProjection, createInitialBusinessState } from '../cba/businessEngine';
import { getOwnerArchetypeMeta, resolveOwnerArchetype } from '../cba/frontOfficeEngine';

export function createInitialGmCareerState(): GmCareerState {
  return {
    gmSalary: 5_000_000,
    gmReputation: 68,
    totalWins: 0,
    totalLosses: 0,
    championships: 0,
    playoffAppearances: 0,
    seasonsCompleted: 0,
    history: [],
    pendingReview: null,
  };
}

export function resolvePlayoffFinishLabel(
  teamId: string,
  playoffs: PlayoffState | null
): { label: string; scoreBonus: number; madePlayoffs: boolean; isChampion: boolean } {
  if (!playoffs) {
    return { label: '정규시즌 진행 / 결산', scoreBonus: 0, madePlayoffs: false, isChampion: false };
  }
  if (playoffs.championId === teamId) {
    return { label: '🏆 NBA 파이널 우승', scoreBonus: 28, madePlayoffs: true, isChampion: true };
  }

  const playoffSeries = playoffs.series.filter(
    (s) => s.round >= 1 && (s.highSeedId === teamId || s.lowSeedId === teamId)
  );
  if (playoffSeries.length > 0) {
    const maxRound = Math.max(...playoffSeries.map((s) => s.round));
    if (maxRound >= 4) return { label: 'NBA 파이널 준우승', scoreBonus: 20, madePlayoffs: true, isChampion: false };
    if (maxRound === 3) return { label: '컨퍼런스 파이널 진출', scoreBonus: 14, madePlayoffs: true, isChampion: false };
    if (maxRound === 2) return { label: '컨퍼런스 세미파이널 (2R)', scoreBonus: 8, madePlayoffs: true, isChampion: false };
    return { label: '플레이오프 1라운드 진출', scoreBonus: 3, madePlayoffs: true, isChampion: false };
  }

  const inPlayIn =
    playoffs.eastSeeds.includes(teamId) ||
    playoffs.westSeeds.includes(teamId) ||
    playoffs.series.some((s) => s.round === 0 && (s.highSeedId === teamId || s.lowSeedId === teamId));
  if (inPlayIn) {
    return { label: '플레이인 토너먼트 탈락', scoreBonus: -2, madePlayoffs: false, isChampion: false };
  }

  return { label: '플레이오프 진출 실패 (로터리)', scoreBonus: -8, madePlayoffs: false, isChampion: false };
}

function countOwnedFirstRoundPicks(team: Team): number {
  return Object.values(team.picks.firstRound).filter(
    (desc) => desc && !/^to\s/i.test(desc.trim()) && !/traded/i.test(desc)
  ).length;
}

/**
 * Generates 3~4 attractive, strategically diverse Rival NBA GM Job Offers
 * (Contender, Rising Young Core, Big-Market / Cap Space Rebuild, plus Expansion/Wildcard).
 */
export function generateRivalGmOffers(params: {
  allTeams: Team[];
  currentTeamId: string;
  cba: CBAConfig;
  gmReputation: number;
  currentGmSalary: number;
  fired: boolean;
}): GmJobOffer[] {
  const candidates = params.allTeams.filter((t) => t.id !== params.currentTeamId);
  if (candidates.length === 0) return [];

  const pickedIds = new Set<string>();
  const offers: GmJobOffer[] = [];

  const buildOffer = (
    team: Team,
    tierLabel: string,
    salaryMult: number,
    years: number,
    pitch: string
  ): GmJobOffer => {
    const archetype = resolveOwnerArchetype(team);
    const meta = getOwnerArchetypeMeta(archetype);
    const capSpace = Math.max(0, params.cba.salaryCap - team.payroll);
    const firstPicks = countOwnedFirstRoundPicks(team);
    const baseSal = params.fired
      ? Math.max(3_500_000, params.currentGmSalary * 0.85)
      : Math.max(4_500_000, params.currentGmSalary);
    const repBonus = 1 + (params.gmReputation - 65) * 0.006;
    const annualSalary =
      Math.round((baseSal * salaryMult * repBonus) / 250_000) * 250_000;

    return {
      id: `gm-offer-${team.id}`,
      teamId: team.id,
      teamAbbr: team.abbr,
      teamName: team.name,
      conference: team.conference,
      colors: { ...team.colors },
      teamOvr: team.teamOvr,
      projectedCapSpace: capSpace,
      firstRoundPicksCount: firstPicks,
      ownerArchetype: archetype,
      ownerTitle: meta.title,
      annualSalary: Math.max(3_000_000, Math.min(18_000_000, annualSalary)),
      contractYears: years,
      tierLabel,
      pitch,
    };
  };

  // 1. Contender offer (if GM has solid reputation >= 62 and not fired with terrible rep)
  const contenders = [...candidates]
    .filter((t) => t.teamOvr >= 82)
    .sort((a, b) => b.teamOvr - a.teamOvr);
  if (contenders.length > 0 && (!params.fired || params.gmReputation >= 65)) {
    const t = contenders[Math.min(1, contenders.length - 1)];
    pickedIds.add(t.id);
    offers.push(
      buildOffer(
        t,
        '우승 도전 컨텐더',
        1.18,
        4,
        `이미 우승 전력을 갖춘 ${t.name}의 마지막 퍼즐을 완성해 줄 검증된 단장을 찾고 있습니다. 즉각적인 파이널 도전을 지원합니다.`
      )
    );
  }

  // 2. Young Core / Asset-rich Rising Team
  const youngCores = [...candidates]
    .filter((t) => !pickedIds.has(t.id))
    .sort((a, b) => {
      const aYoung = a.players.filter((p) => p.age <= 24 && p.ovr >= 78).length;
      const bYoung = b.players.filter((p) => p.age <= 24 && p.ovr >= 78).length;
      return bYoung + countOwnedFirstRoundPicks(b) * 0.6 - (aYoung + countOwnedFirstRoundPicks(a) * 0.6);
    });
  if (youngCores.length > 0) {
    const t = youngCores[0];
    pickedIds.add(t.id);
    offers.push(
      buildOffer(
        t,
        '유망주 · 픽 자산 코어',
        1.08,
        5,
        `풍부한 1라운드 지명권과 젊은 핵심 코어를 바탕으로 차세대 NBA 왕조를 설계할 장기 전권을 제안합니다.`
      )
    );
  }

  // 3. Cap-space / Rebuilding Turnaround Project
  const capTeams = [...candidates]
    .filter((t) => !pickedIds.has(t.id))
    .sort((a, b) => a.payroll - b.payroll);
  if (capTeams.length > 0) {
    const t = capTeams[0];
    pickedIds.add(t.id);
    offers.push(
      buildOffer(
        t,
        '캡 스페이스 리빌딩',
        1.0,
        5,
        `깨끗한 샐러리캡과 충분한 인내심을 보장합니다. 백지 상태에서 당신만의 농구 철학으로 구단을 재건해 주십시오.`
      )
    );
  }

  // 4. Expansion Franchise or High-Profile Wildcard
  const expansionTeam = candidates.find(
    (t) => !pickedIds.has(t.id) && (t.id === 'SEA' || t.id === 'LVA' || t.statusNote.includes('확장'))
  );
  const wildcard =
    expansionTeam ??
    candidates.find((t) => !pickedIds.has(t.id) && t.teamOvr >= 77) ??
    candidates.find((t) => !pickedIds.has(t.id));

  if (wildcard) {
    pickedIds.add(wildcard.id);
    offers.push(
      buildOffer(
        wildcard,
        expansionTeam ? '신생 확장 프랜차이즈' : '대형 마켓 턴어라운드',
        expansionTeam ? 1.15 : 1.12,
        4,
        expansionTeam
          ? `신생 구단 ${wildcard.name}의 역사를 써 내려갈 초대형 프로젝트입니다. 팬덤의 뜨거운 기대 속에 프랜차이즈 정체성을 세워주십시오.`
          : `${wildcard.name} 구단주가 새로운 리더십을 원합니다. 공격적인 로스터 개편과 비즈니스 성장을 동시에 이끌어 주십시오.`
      )
    );
  }

  return offers;
}

/**
 * Evaluates full season performance combining Owner Goals, Business Profitability Grade (Phase 11A),
 * and Playoff Result into an Owner Grade (S/A/B/C/F), Trust update, Renewal/Firing verdict, and Rival Job Offers.
 */
export function evaluateSeasonEndCareer(params: {
  season: string;
  team: Team;
  allTeams: Team[];
  frontOffice: FrontOfficeState;
  business?: TeamBusinessState | null;
  playoffs: PlayoffState | null;
  cba: CBAConfig;
  career: GmCareerState;
}): SeasonEndCareerReview {
  const { season, team, allTeams, frontOffice, playoffs, cba, career } = params;
  const biz = params.business && params.business.teamId === team.id
    ? params.business
    : createInitialBusinessState(team);
  const bizProj = computeBusinessProjection(team, biz, cba);

  const goalsTotal = Math.max(1, frontOffice.goals.length);
  const goalsAchieved = frontOffice.goals.filter((g) => g.status === 'achieved').length;
  const avgGoalProgress =
    frontOffice.goals.reduce((s, g) => s + g.progressPct, 0) / goalsTotal;

  const playoffInfo = resolvePlayoffFinishLabel(team.id, playoffs);

  const bizGradeBonus: Record<typeof bizProj.ownerGrade, number> = {
    'A+': 14,
    A: 10,
    'B+': 5,
    B: 1,
    C: -6,
    D: -12,
  };

  // Composite evaluation score (0..100); during preseason/early season (<10 GP), apply neutral baseline
  const gp = team.wins + team.losses;
  const rawScore =
    avgGoalProgress * 0.52 +
    (goalsAchieved / goalsTotal) * 24 +
    bizGradeBonus[bizProj.ownerGrade] +
    playoffInfo.scoreBonus;
  const adjustedRaw = gp < 10 && !playoffs ? Math.max(64, rawScore + 28) : rawScore;
  const evalScore = Math.max(10, Math.min(100, Math.round(adjustedRaw)));

  let overallGrade: SeasonEndCareerReview['overallGrade'] = 'B';
  let trustDelta = 4;
  if (evalScore >= 88 || playoffInfo.isChampion) {
    overallGrade = 'S';
    trustDelta = 16;
  } else if (evalScore >= 75) {
    overallGrade = 'A';
    trustDelta = 10;
  } else if (evalScore >= 60) {
    overallGrade = 'B';
    trustDelta = 3;
  } else if (evalScore >= 44) {
    overallGrade = 'C';
    trustDelta = -10;
  } else {
    overallGrade = 'F';
    trustDelta = -22;
  }

  const trustBefore = frontOffice.gmTrust;
  const trustAfter = Math.max(5, Math.min(100, trustBefore + trustDelta));
  const contractExpiring = frontOffice.gmContractYears <= 1;

  let verdict: SeasonEndCareerReview['verdict'] = 'retained';
  let verdictTitle = '구단주 신임 유지 · 차기 시즌 지휘 계속';
  let ownerQuote = `이번 시즌 노고에 감사드립니다. 구단 재정 등급 ${bizProj.ownerGrade}와 미션 진행도를 확인했으며, 다음 시즌 더 큰 도약을 기대합니다.`;
  let gmSalaryOffered = career.gmSalary;
  let renewalYearsOffered = Math.max(1, frontOffice.gmContractYears - 1);

  if (trustAfter < 32 || (overallGrade === 'F' && trustAfter < 45) || (contractExpiring && overallGrade === 'F')) {
    verdict = 'fired';
    verdictTitle = '구단주 경질 통보 (재계약 불가 · 타 구단 이적 필수)';
    ownerQuote = `매우 유감이지만 ${team.name} 이사회는 방향 전환을 결정했습니다. 성적과 재정(${bizProj.ownerGrade}) 모두 기대에 미치지 못해 단장직에서 해임합니다. 리그 타 구단의 이적 오퍼를 검토해 주십시오.`;
    gmSalaryOffered = 0;
    renewalYearsOffered = 0;
  } else if (overallGrade === 'S' || overallGrade === 'A' || (contractExpiring && overallGrade === 'B')) {
    verdict = 'extended';
    const raisePct = overallGrade === 'S' ? 1.35 : overallGrade === 'A' ? 1.18 : 1.08;
    gmSalaryOffered = Math.round((career.gmSalary * raisePct) / 250_000) * 250_000;
    renewalYearsOffered = overallGrade === 'S' ? 5 : 4;
    verdictTitle =
      overallGrade === 'S'
        ? '최고 등급 S · 구단주 초대형 재계약 & 연봉 대폭 인상!'
        : '우수 평가 · 구단주 다년 재계약 제안';
    ownerQuote =
      overallGrade === 'S'
        ? `환상적인 시즌이었습니다! ${playoffInfo.label} 성과와 수익성 등급 ${bizProj.ownerGrade} 모두 완벽했습니다. 연봉 대폭 인상과 ${renewalYearsOffered}년 장기 재계약을 제안합니다.`
        : `훌륭한 프런트 운영이었습니다. 미션 ${goalsAchieved}/${goalsTotal} 달성 및 재정 ${bizProj.ownerGrade} 등급을 높이 평가해 ${renewalYearsOffered}년 재계약을 제시합니다.`;
  } else if (trustAfter < 52 || overallGrade === 'C') {
    verdict = 'hot_seat';
    verdictTitle = '경고 (핫시트 진입) · 마지막 기회 부여';
    ownerQuote = `기대에 못 미치는 시즌이었습니다. 구단주 신뢰도가 ${trustAfter}점으로 하락했습니다. 다음 시즌 확실한 반등이 없다면 즉각 경질될 수 있습니다.`;
    renewalYearsOffered = Math.max(1, frontOffice.gmContractYears - 1);
  }

  const nextRepPreview = Math.max(
    25,
    Math.min(
      99,
      career.gmReputation +
        (overallGrade === 'S' ? 10 : overallGrade === 'A' ? 6 : overallGrade === 'B' ? 2 : overallGrade === 'C' ? -5 : -12)
    )
  );

  const jobOffers = generateRivalGmOffers({
    allTeams,
    currentTeamId: team.id,
    cba,
    gmReputation: nextRepPreview,
    currentGmSalary: career.gmSalary,
    fired: verdict === 'fired',
  });

  return {
    season,
    teamId: team.id,
    teamAbbr: team.abbr,
    teamName: team.name,
    wins: team.wins,
    losses: team.losses,
    playoffResultLabel: playoffInfo.label,
    goalsAchieved,
    goalsTotal,
    businessGrade: bizProj.ownerGrade,
    projectedNetProfit: bizProj.projectedNetProfit,
    overallGrade,
    trustBefore,
    trustAfter,
    trustDelta,
    gmSalaryBefore: career.gmSalary,
    gmSalaryOffered,
    renewalYearsOffered,
    verdict,
    verdictTitle,
    ownerQuote,
    jobOffers,
    resolved: false,
  };
}

export function applyGmCareerDecision(params: {
  career: GmCareerState;
  review: SeasonEndCareerReview;
  choice: { action: 'stay' } | { action: 'switch'; offerId: string };
}): {
  career: GmCareerState;
  nextTeamId: string;
  nextContractYears: number;
  nextTrust: number;
  switched: boolean;
  chosenOffer?: GmJobOffer;
} {
  const { career, review, choice } = params;
  const isChamp = review.playoffResultLabel.includes('우승') && !review.playoffResultLabel.includes('준우승');
  const madePlayoffs =
    !review.playoffResultLabel.includes('실패') &&
    !review.playoffResultLabel.includes('플레이인') &&
    !review.playoffResultLabel.includes('진행');

  const alreadyRecorded = career.history.some(
    (h) => h.season === review.season && h.teamId === review.teamId
  );

  const record: GmCareerSeasonRecord = {
    season: review.season,
    teamId: review.teamId,
    teamAbbr: review.teamAbbr,
    teamName: review.teamName,
    wins: review.wins,
    losses: review.losses,
    playoffResultLabel: review.playoffResultLabel,
    overallGrade: review.overallGrade,
    businessGrade: review.businessGrade,
    netProfit: review.projectedNetProfit,
    gmTrustEnd: review.trustAfter,
    championship: isChamp,
    fired: review.verdict === 'fired',
  };

  const repDelta =
    review.overallGrade === 'S'
      ? 10
      : review.overallGrade === 'A'
        ? 6
        : review.overallGrade === 'B'
          ? 2
          : review.overallGrade === 'C'
            ? -5
            : -12;

  const baseCareer: GmCareerState = {
    gmSalary: career.gmSalary,
    gmReputation: Math.max(20, Math.min(99, career.gmReputation + (alreadyRecorded ? 0 : repDelta))),
    totalWins: career.totalWins + (alreadyRecorded ? 0 : review.wins),
    totalLosses: career.totalLosses + (alreadyRecorded ? 0 : review.losses),
    championships: career.championships + (alreadyRecorded || !isChamp ? 0 : 1),
    playoffAppearances: career.playoffAppearances + (alreadyRecorded || !madePlayoffs ? 0 : 1),
    seasonsCompleted: career.seasonsCompleted + (alreadyRecorded ? 0 : 1),
    history: alreadyRecorded ? career.history : [record, ...career.history],
    pendingReview: null,
  };

  if (choice.action === 'switch') {
    const offer = review.jobOffers.find((o) => o.id === choice.offerId) ?? review.jobOffers[0];
    if (offer) {
      return {
        career: {
          ...baseCareer,
          gmSalary: offer.annualSalary,
        },
        nextTeamId: offer.teamId,
        nextContractYears: offer.contractYears,
        nextTrust: 75, // Fresh honeymoon trust at new franchise
        switched: true,
        chosenOffer: offer,
      };
    }
  }

  return {
    career: {
      ...baseCareer,
      gmSalary: review.gmSalaryOffered > 0 ? review.gmSalaryOffered : baseCareer.gmSalary,
    },
    nextTeamId: review.teamId,
    nextContractYears: Math.max(1, review.renewalYearsOffered),
    nextTrust: review.trustAfter,
    switched: false,
  };
}
