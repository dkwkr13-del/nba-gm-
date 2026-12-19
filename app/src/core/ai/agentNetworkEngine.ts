import type {
  AgencyId,
  AgencyRelationshipState,
  AgentNetworkState,
  AgentRelationshipEvent,
  DialogueDomain,
  FreeAgencyState,
  FreeAgent,
  Player,
  Team,
} from '../../types/game';

export interface AgencyMeta {
  id: AgencyId;
  name: string;
  koreanName: string;
  leadAgent: string;
  koreanLeadAgent: string;
  headquarters: string;
  specialty: string;
  negotiationStyle: string;
  accentColor: string;
  badgeText: string;
  baseStartingScore: number;
}

export const AGENCY_LIST: AgencyMeta[] = [
  {
    id: 'klutch',
    name: 'Klutch Sports',
    koreanName: '클러치 스포츠 (Klutch)',
    leadAgent: 'Rich Paul',
    koreanLeadAgent: '리치 폴 (Klutch Sports)',
    headquarters: '로스앤젤레스',
    specialty: '슈퍼스타 맥스 계약 · 선수 옵션(PO) · 1R 루키 스케일 120% 예우',
    negotiationStyle: '강경한 선수 권익 중시 — 신뢰가 쌓이면 대형 FA 사전 제보와 우선 협상권 제공',
    accentColor: '#fdb927',
    badgeText: 'KLT',
    baseStartingScore: 60,
  },
  {
    id: 'caa',
    name: 'CAA Sports',
    koreanName: 'CAA 스포츠 (CAA)',
    leadAgent: 'Aaron Mintz',
    koreanLeadAgent: '에런 민츠 (CAA Sports)',
    headquarters: '뉴욕 · LA',
    specialty: '올스타 다년 연장 · 빅마켓 상업 시너지 · 사인앤트레이드 조율',
    negotiationStyle: '데이터·시장 가치 중심 — 합리적 조건과 투명한 로테이션 약속에 높은 신뢰 반응',
    accentColor: '#38bdf8',
    badgeText: 'CAA',
    baseStartingScore: 64,
  },
  {
    id: 'excel',
    name: 'Excel Sports',
    koreanName: '엑셀 스포츠 (Excel)',
    leadAgent: 'Jeff Schwartz',
    koreanLeadAgent: '제프 슈워츠 (Excel Sports)',
    headquarters: '뉴욕',
    specialty: '프랜차이즈 빅맨 · 슈퍼맥스 장기 계약 · 안정적 구단 파트너십',
    negotiationStyle: '장기 안정성 선호 — 4~5년 보장 계약과 NTC 존중 시 강력한 우호 관계 구축',
    accentColor: '#34d399',
    badgeText: 'EXL',
    baseStartingScore: 58,
  },
  {
    id: 'priority',
    name: 'Priority Sports',
    koreanName: '프라이어리티 스포츠 (Priority)',
    leadAgent: 'Mark Bartelstein',
    koreanLeadAgent: '마크 바텔스타인 (Priority Sports)',
    headquarters: '시카고',
    specialty: '베테랑 3&D 롤플레이어 · MLE 중형 계약 · 바이아웃 마켓',
    negotiationStyle: '실리적·우호적 — 명확한 출전 시간과 역할 보장 시 빠른 합의 도출',
    accentColor: '#a855f7',
    badgeText: 'PRI',
    baseStartingScore: 56,
  },
  {
    id: 'wme',
    name: 'WME Sports',
    koreanName: 'WME 스포츠 (WME)',
    leadAgent: 'Bill Duffy',
    koreanLeadAgent: '빌 더피 (WME Sports)',
    headquarters: '베벌리힐스 · 유럽',
    specialty: '인터내셔널 슈퍼스타 · 유로 스태시 콜업 · 차세대 프랜차이즈 에이스',
    negotiationStyle: '비전·우승 프로젝트 중시 — 국제 유망주 육성 철학과 우승 비전에 민감',
    accentColor: '#f97316',
    badgeText: 'WME',
    baseStartingScore: 55,
  },
  {
    id: 'glushon',
    name: 'Glushon Sports',
    koreanName: '글러션 스포츠 (Glushon)',
    leadAgent: 'Jason Glushon',
    koreanLeadAgent: '제이슨 글러션 (Glushon Sports)',
    headquarters: '보스턴 · 덴버',
    specialty: '투웨이 수비형 윙 · 우승 컨텐더 베테랑 연장 · 2R 스틸 유망주',
    negotiationStyle: '신뢰 기반 실무 협상 — 무리한 후려치기만 피하면 인내심이 높고 안정적',
    accentColor: '#ec4899',
    badgeText: 'GLU',
    baseStartingScore: 54,
  },
];

const AGENCY_ORDER: AgencyId[] = ['klutch', 'caa', 'excel', 'priority', 'wme', 'glushon'];

/** Real-world iconic player -> agency overrides for authenticity */
const ICONIC_PLAYER_AGENCIES: Record<string, AgencyId> = {
  'LeBron James': 'klutch',
  'Anthony Davis': 'klutch',
  'Draymond Green': 'klutch',
  'Trae Young': 'klutch',
  'Darius Garland': 'klutch',
  'Tyrese Maxey': 'klutch',
  'Zach LaVine': 'klutch',
  'Dejounte Murray': 'klutch',
  'Devin Booker': 'caa',
  'Jalen Brunson': 'caa',
  'Karl-Anthony Towns': 'caa',
  'Donovan Mitchell': 'caa',
  'Paul George': 'caa',
  'Zion Williamson': 'caa',
  'Joel Embiid': 'caa',
  'Nikola Jokic': 'excel',
  'Jayson Tatum': 'excel',
  'Cade Cunningham': 'excel',
  'Brandon Ingram': 'excel',
  'Jamal Murray': 'excel',
  'Luka Doncic': 'wme',
  'Victor Wembanyama': 'wme',
  'Anthony Edwards': 'wme',
  'Chet Holmgren': 'wme',
  'Jaylen Brown': 'glushon',
  'Jrue Holiday': 'glushon',
  'Al Horford': 'glushon',
  'Franz Wagner': 'glushon',
  'Bradley Beal': 'priority',
  'Gordon Hayward': 'priority',
  'Alex Caruso': 'priority',
  'Derrick White': 'priority',
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getAgencyMeta(agencyId: AgencyId): AgencyMeta {
  return AGENCY_LIST.find((a) => a.id === agencyId) ?? AGENCY_LIST[0];
}

export function getPlayerAgency(seedId: string, playerName?: string): AgencyMeta {
  if (playerName && ICONIC_PLAYER_AGENCIES[playerName]) {
    return getAgencyMeta(ICONIC_PLAYER_AGENCIES[playerName]);
  }
  const idx = hashSeed(seedId || playerName || 'player') % AGENCY_ORDER.length;
  return getAgencyMeta(AGENCY_ORDER[idx]);
}

export function createInitialAgentNetworkState(
  userTeamId = 'LAL',
  currentDate = '2026-10-20'
): AgentNetworkState {
  const agencies = {} as Record<AgencyId, AgencyRelationshipState>;

  for (const meta of AGENCY_LIST) {
    let startScore = meta.baseStartingScore;
    let initNote = `${meta.koreanName}와 시즌 개막 프론트오피스 상견례 완료`;

    // Give user franchise realistic initial network flavor (one strong partner >= 70 so intel perk is discoverable)
    if (meta.id === 'klutch' && (userTeamId === 'LAL' || userTeamId === 'CLE' || userTeamId === 'SAC')) {
      startScore = 74;
      initNote = '프랜차이즈 핵심 스타 파트너십으로 최우호 네트워크 형성';
    } else if (meta.id === 'caa' && (userTeamId === 'NYK' || userTeamId === 'LAC' || userTeamId === 'MIA')) {
      startScore = 74;
      initNote = '빅마켓 프론트 교류 이력으로 최우호 파트너십 유지';
    } else if (meta.id === 'glushon' && (userTeamId === 'BOS' || userTeamId === 'DEN')) {
      startScore = 72;
      initNote = '우승 로스터 장기 계약 신뢰로 우호 관계 유지';
    } else if (meta.id === 'caa' && startScore < 70 && userTeamId !== 'LAL' && userTeamId !== 'CLE' && userTeamId !== 'SAC' && userTeamId !== 'NYK' && userTeamId !== 'LAC' && userTeamId !== 'MIA' && userTeamId !== 'BOS' && userTeamId !== 'DEN') {
      startScore = 70;
      initNote = '오프시즌 사전 에이전트 브리핑 네트워크 개통';
    }

    agencies[meta.id] = {
      agencyId: meta.id,
      score: startScore,
      dealsCompleted: startScore >= 70 ? 1 : 0,
      dealsWalkedAway: 0,
      lastContactDate: currentDate,
      history: [
        {
          id: `agent-init-${meta.id}`,
          date: currentDate,
          agencyId: meta.id,
          delta: 0,
          newScore: startScore,
          playerName: '구단 프론트오피스',
          domain: 'system',
          reason: initNote,
        },
      ],
    };
  }

  return { agencies };
}

export function ensureAgentNetworkState(
  network: AgentNetworkState | null | undefined,
  userTeamId = 'LAL',
  currentDate = '2026-10-20'
): AgentNetworkState {
  if (!network || !network.agencies) {
    return createInitialAgentNetworkState(userTeamId, currentDate);
  }
  const base = createInitialAgentNetworkState(userTeamId, currentDate);
  const merged = { ...base.agencies };
  for (const id of AGENCY_ORDER) {
    if (network.agencies[id]) {
      merged[id] = network.agencies[id];
    }
  }
  return { agencies: merged };
}

export interface AgencyNegotiationBonus {
  agencyId: AgencyId;
  agencyName: string;
  leadAgent: string;
  score: number;
  scoreDelta: number; // -6..+8 added to initial & live agreementScore
  patienceDelta: number; // -8..+10 added to initial patience
  tier: 'elite_partner' | 'friendly' | 'neutral' | 'cautious' | 'hostile';
  tierLabel: string;
  tierColor: string;
  intelUnlocked: boolean;
  perkSummary: string;
}

export function getAgencyNegotiationBonus(
  network: AgentNetworkState | null | undefined,
  agencyId: AgencyId
): AgencyNegotiationBonus {
  const meta = getAgencyMeta(agencyId);
  const score = network?.agencies?.[agencyId]?.score ?? meta.baseStartingScore;

  if (score >= 82) {
    return {
      agencyId,
      agencyName: meta.koreanName,
      leadAgent: meta.koreanLeadAgent,
      score,
      scoreDelta: 8,
      patienceDelta: 10,
      tier: 'elite_partner',
      tierLabel: '최우호 핵심 파트너',
      tierColor: '#4ade80',
      intelUnlocked: true,
      perkSummary: '협상 초기 합의율 +8% · 인내심 +10 · FA 타 팀 오퍼 사전 제보 해금',
    };
  }
  if (score >= 68) {
    return {
      agencyId,
      agencyName: meta.koreanName,
      leadAgent: meta.koreanLeadAgent,
      score,
      scoreDelta: 5,
      patienceDelta: 6,
      tier: 'friendly',
      tierLabel: '우호 파트너',
      tierColor: '#38bdf8',
      intelUnlocked: true,
      perkSummary: '협상 초기 합의율 +5% · 인내심 +6 · FA 사전 시세 브리핑 해금',
    };
  }
  if (score >= 46) {
    return {
      agencyId,
      agencyName: meta.koreanName,
      leadAgent: meta.koreanLeadAgent,
      score,
      scoreDelta: 0,
      patienceDelta: 0,
      tier: 'neutral',
      tierLabel: '중립 비즈니스',
      tierColor: '#cbd5e1',
      intelUnlocked: false,
      perkSummary: '표준 협상 조건 적용 (신뢰도 68+ 달성 시 FA 사전 제보 해금)',
    };
  }
  if (score >= 30) {
    return {
      agencyId,
      agencyName: meta.koreanName,
      leadAgent: meta.koreanLeadAgent,
      score,
      scoreDelta: -3,
      patienceDelta: -5,
      tier: 'cautious',
      tierLabel: '경계 · 신뢰 저하',
      tierColor: '#fbbf24',
      intelUnlocked: false,
      perkSummary: '협상 초기 합의율 -3% · 인내심 -5 · 조건 검증 까다로움',
    };
  }
  return {
    agencyId,
    agencyName: meta.koreanName,
    leadAgent: meta.koreanLeadAgent,
    score,
    scoreDelta: -6,
    patienceDelta: -8,
    tier: 'hostile',
    tierLabel: '불신 · 냉각기',
    tierColor: '#fb7185',
    intelUnlocked: false,
    perkSummary: '협상 초기 합의율 -6% · 인내심 -8 · 공정한 계약 성사로 신뢰 회복 필요',
  };
}

export function recordAgencyRelationshipEvent(
  network: AgentNetworkState | null | undefined,
  params: {
    agencyId: AgencyId;
    date: string;
    delta: number;
    playerName: string;
    domain: DialogueDomain | 'system';
    reason: string;
    outcome?: 'agreed' | 'walked_away' | 'neutral';
  }
): AgentNetworkState {
  const safe = ensureAgentNetworkState(network, 'LAL', params.date);
  const current = safe.agencies[params.agencyId];
  const nextScore = Math.max(5, Math.min(100, Math.round(current.score + params.delta)));

  const ev: AgentRelationshipEvent = {
    id: `ag-ev-${params.agencyId}-${params.date}-${current.history.length + 1}`,
    date: params.date,
    agencyId: params.agencyId,
    delta: params.delta,
    newScore: nextScore,
    playerName: params.playerName,
    domain: params.domain,
    reason: params.reason,
  };

  return {
    agencies: {
      ...safe.agencies,
      [params.agencyId]: {
        ...current,
        score: nextScore,
        dealsCompleted:
          current.dealsCompleted + (params.outcome === 'agreed' ? 1 : 0),
        dealsWalkedAway:
          current.dealsWalkedAway + (params.outcome === 'walked_away' ? 1 : 0),
        lastContactDate: params.date,
        history: [ev, ...current.history].slice(0, 24),
      },
    },
  };
}

export interface AgencyClientStar {
  player: Player;
  teamId: string;
  teamAbbr: string;
  teamColor: string;
  isExpiring: boolean;
}

export interface AgencyFaIntelItem {
  fa: FreeAgent;
  estimatedAskingUsd: number;
  competingTeams: string[];
  whisperNote: string;
}

export interface AgencyMarketIntelReport {
  meta: AgencyMeta;
  state: AgencyRelationshipState;
  bonus: AgencyNegotiationBonus;
  representedStars: AgencyClientStar[];
  expiringStarsCount: number;
  faIntelList: AgencyFaIntelItem[];
}

export function getAgencyMarketIntel(params: {
  agencyId: AgencyId;
  network: AgentNetworkState | null | undefined;
  teams: Team[];
  freeAgents: FreeAgent[];
  freeAgency: FreeAgencyState | null;
  userTeamId: string;
}): AgencyMarketIntelReport {
  const { agencyId, network, teams, freeAgents, freeAgency, userTeamId } = params;
  const safeNet = ensureAgentNetworkState(network, userTeamId);
  const meta = getAgencyMeta(agencyId);
  const state = safeNet.agencies[agencyId];
  const bonus = getAgencyNegotiationBonus(safeNet, agencyId);

  const representedStars: AgencyClientStar[] = [];
  for (const team of teams) {
    for (const p of team.players) {
      if (getPlayerAgency(p.id, p.name).id === agencyId) {
        representedStars.push({
          player: p,
          teamId: team.id,
          teamAbbr: team.abbr,
          teamColor: team.colors.primary,
          isExpiring: p.isExpiring,
        });
      }
    }
  }
  representedStars.sort((a, b) => b.player.ovr - a.player.ovr);

  const expiringStarsCount = representedStars.filter((s) => s.isExpiring).length;

  const agencyFas = freeAgents
    .filter((fa) => getPlayerAgency(fa.id, fa.name).id === agencyId)
    .sort((a, b) => b.ovr - a.ovr)
    .slice(0, 8);

  const rivalTeams = teams.filter((t) => t.id !== userTeamId);
  const faIntelList: AgencyFaIntelItem[] = agencyFas.map((fa) => {
    const activeBids = (freeAgency?.offers ?? [])
      .filter((o) => o.faId === fa.id && o.status === 'pending')
      .map((o) => o.teamId);

    const h = hashSeed(`${fa.id}:${agencyId}`);
    const fallbackRivals =
      activeBids.length > 0
        ? Array.from(new Set(activeBids))
        : rivalTeams.length >= 2
          ? [
              rivalTeams[h % rivalTeams.length].abbr,
              rivalTeams[(h + 7) % rivalTeams.length].abbr,
            ]
          : [];

    const estimatedAskingUsd = Math.max(
      3_300_000,
      Math.round((fa.askingSalary ?? fa.ovr * 160_000) / 100_000) * 100_000
    );

    const whisperNote = bonus.intelUnlocked
      ? activeBids.length > 0
        ? `${fallbackRivals.join('·')} 측에서 공식 오퍼 타진 중 — 연 ${(estimatedAskingUsd / 1_000_000).toFixed(1)}M 선 + 명확한 역할 제시 시 우선 협상 가능`
        : `${fallbackRivals.join('·')} 스카우트 관심이 높으나, 우리 구단과는 연 ${((estimatedAskingUsd * 0.94) / 1_000_000).toFixed(1)}M~${(estimatedAskingUsd / 1_000_000).toFixed(1)}M 구간에서 선제 합의 여지 있음`
      : '에이전시 신뢰도 68점 이상 달성 시 경쟁 구단 오퍼 및 적정 합의 구간 사전 제보 해금';

    return {
      fa,
      estimatedAskingUsd,
      competingTeams: fallbackRivals,
      whisperNote,
    };
  });

  return {
    meta,
    state,
    bonus,
    representedStars,
    expiringStarsCount,
    faIntelList,
  };
}

// ============================================================
// Phase 36-D: 에이전시 특화 이벤트 (동반 이적 패키지 힌트 · 에이전트 교체 루머)
// ============================================================

export interface AgencyPackageDealHint {
  id: string;
  agencyId: AgencyId;
  partnerTeamId: string;
  partnerTeamAbbr: string;
  partnerTeamName: string;
  leadStarId: string;
  leadStarName: string;
  leadStarOvr: number;
  companionPlayerId: string;
  companionPlayerName: string;
  companionPlayerOvr: number;
  sameAgencyPair: boolean;
  estCombinedSalary: number;
  headline: string;
  detail: string;
}

export interface AgencySwitchRumor {
  id: string;
  playerId: string;
  playerName: string;
  teamAbbr: string;
  ovr: number;
  age: number;
  direction: 'joining' | 'leaving';
  otherAgencyId: AgencyId;
  otherAgencyName: string;
  headline: string;
  impactNote: string;
}

export interface AgencySpecialIntel {
  unlocked: boolean;
  agencyId: AgencyId;
  packageDealHints: AgencyPackageDealHint[];
  switchRumors: AgencySwitchRumor[];
}

export function generateAgencySpecialEvents(params: {
  agencyId: AgencyId;
  network: AgentNetworkState | null | undefined;
  teams: Team[];
  userTeamId: string;
  currentDate?: string;
}): AgencySpecialIntel {
  const { agencyId, network, teams, userTeamId, currentDate = '2026-10-20' } = params;
  const safeNet = ensureAgentNetworkState(network, userTeamId, currentDate);
  const meta = getAgencyMeta(agencyId);
  const bonus = getAgencyNegotiationBonus(safeNet, agencyId);
  const unlocked = bonus.intelUnlocked;

  const packageDealHints: AgencyPackageDealHint[] = [];
  if (unlocked) {
    const candidates: AgencyPackageDealHint[] = [];
    for (const t of teams) {
      if (t.id === userTeamId) continue;
      const agencyPlayers = t.players
        .filter((p) => !p.isTwoWay && getPlayerAgency(p.id, p.name).id === agencyId)
        .sort((a, b) => b.ovr - a.ovr);
      const lead = agencyPlayers.find((p) => p.ovr >= 82);
      if (!lead) continue;

      const sameAgencyCompanion = agencyPlayers.find((p) => p.id !== lead.id && p.ovr >= 75);
      const rosterCompanion = t.players
        .filter((p) => !p.isTwoWay && p.id !== lead.id && p.ovr >= 77)
        .sort((a, b) => Number(b.isExpiring) - Number(a.isExpiring) || b.ovr - a.ovr)[0];
      const companion = sameAgencyCompanion ?? rosterCompanion;
      if (!companion) continue;

      const sameAgencyPair = Boolean(sameAgencyCompanion);
      const combinedSal = lead.salary + companion.salary;
      candidates.push({
        id: `pkg-${agencyId}-${t.id}-${lead.id}`,
        agencyId,
        partnerTeamId: t.id,
        partnerTeamAbbr: t.abbr,
        partnerTeamName: t.name,
        leadStarId: lead.id,
        leadStarName: lead.name,
        leadStarOvr: lead.ovr,
        companionPlayerId: companion.id,
        companionPlayerName: companion.name,
        companionPlayerOvr: companion.ovr,
        sameAgencyPair,
        estCombinedSalary: combinedSal,
        headline: `${t.abbr} ${lead.name}(OVR ${lead.ovr}) + ${companion.name}(OVR ${companion.ovr}) 동반 이적 패키지 힌트`,
        detail: sameAgencyPair
          ? `${meta.koreanLeadAgent} 측이 동일 에이전시 듀오의 동반 이동을 비공식 타진 중입니다. 합산 연봉 $${(combinedSal / 1_000_000).toFixed(1)}M 기준 트레이드 패키지를 제시하면 긍정적 협상 개시가 가능합니다.`
          : `${meta.koreanName} 채널 제보: ${t.abbr} 프론트가 ${lead.name} 중심으로 ${companion.name}의 계약을 묶은 재편안을 검토 중입니다 (합산 $${(combinedSal / 1_000_000).toFixed(1)}M).`,
      });
    }

    candidates.sort(
      (a, b) =>
        Number(b.sameAgencyPair) - Number(a.sameAgencyPair) ||
        b.leadStarOvr - a.leadStarOvr
    );
    packageDealHints.push(...candidates.slice(0, 2));
  }

  // Expiring / marquee player agency switch rumors (2 items: 1 joining, 1 leaving)
  const monthKey = currentDate.slice(0, 7);
  const allActive: { player: Player; teamAbbr: string; curAgencyId: AgencyId }[] = [];
  for (const t of teams) {
    for (const p of t.players) {
      if (p.isTwoWay || p.ovr < 78) continue;
      allActive.push({
        player: p,
        teamAbbr: t.abbr,
        curAgencyId: getPlayerAgency(p.id, p.name).id,
      });
    }
  }

  const switchRumors: AgencySwitchRumor[] = [];
  const joiningPool = allActive
    .filter((x) => x.curAgencyId !== agencyId)
    .sort((a, b) => Number(b.player.isExpiring) - Number(a.player.isExpiring) || b.player.ovr - a.player.ovr);
  if (joiningPool.length > 0) {
    const pickIdx = hashSeed(`join:${agencyId}:${monthKey}`) % Math.min(12, joiningPool.length);
    const picked = joiningPool[pickIdx];
    const fromMeta = getAgencyMeta(picked.curAgencyId);
    switchRumors.push({
      id: `rumor-join-${agencyId}-${picked.player.id}`,
      playerId: picked.player.id,
      playerName: picked.player.name,
      teamAbbr: picked.teamAbbr,
      ovr: picked.player.ovr,
      age: picked.player.age,
      direction: 'joining',
      otherAgencyId: fromMeta.id,
      otherAgencyName: fromMeta.koreanName,
      headline: `${picked.player.name}(${picked.teamAbbr} · OVR ${picked.player.ovr}), ${fromMeta.badgeText} → ${meta.badgeText} 이적 합류 루머`,
      impactNote: unlocked
        ? `차기 계약 협상 시 ${meta.koreanName} 우호도 보정(${bonus.scoreDelta >= 0 ? `+${bonus.scoreDelta}` : bonus.scoreDelta}%)이 직접 적용될 유력 후보입니다.`
        : `만기 계약 시즌을 앞두고 대형 에이전시 변경을 검토 중 — 사전 관계 구축 시 유리합니다.`,
    });
  }

  const leavingPool = allActive
    .filter((x) => x.curAgencyId === agencyId)
    .sort((a, b) => Number(b.player.isExpiring) - Number(a.player.isExpiring) || b.player.ovr - a.player.ovr);
  if (leavingPool.length > 0) {
    const pickIdx = hashSeed(`leave:${agencyId}:${monthKey}`) % Math.min(10, leavingPool.length);
    const picked = leavingPool[pickIdx];
    const otherAgencies = AGENCY_ORDER.filter((id) => id !== agencyId);
    const targetAgencyId = otherAgencies[hashSeed(`dst:${picked.player.id}:${monthKey}`) % otherAgencies.length];
    const toMeta = getAgencyMeta(targetAgencyId);
    switchRumors.push({
      id: `rumor-leave-${agencyId}-${picked.player.id}`,
      playerId: picked.player.id,
      playerName: picked.player.name,
      teamAbbr: picked.teamAbbr,
      ovr: picked.player.ovr,
      age: picked.player.age,
      direction: 'leaving',
      otherAgencyId: toMeta.id,
      otherAgencyName: toMeta.koreanName,
      headline: `${picked.player.name}(${picked.teamAbbr} · OVR ${picked.player.ovr}), ${meta.badgeText} 결별 · ${toMeta.badgeText} 접촉설`,
      impactNote: `FA/연장 전 에이전트 교체 시 ${toMeta.koreanName} 성향(${toMeta.specialty.split('·')[0].trim()})으로 협상 조건이 재편될 수 있습니다.`,
    });
  }

  return {
    unlocked,
    agencyId,
    packageDealHints,
    switchRumors,
  };
}

