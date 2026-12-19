import type {
  AgencyId,
  AgentNetworkState,
  InboxMessage,
  Player,
  Team,
  TeamBusinessState,
} from '../../types/game';
import { addDaysIso, formatMillions } from '../../utils/format';
import { AGENCY_LIST, getAgencyMeta, getPlayerAgency } from './agentNetworkEngine';
import { diffDaysIso } from './narrativeEngine';

export type RumorReliabilityTier = 'tier1_insider' | 'agent_leak' | 'speculation';
export type RumorCategory = 'trade_demand' | 'fa_whisper' | 'multi_team' | 'contract_tension';
export type BackchannelContactMode = 'agent_intel' | 'trade_whisper' | 'fa_pre_contact';

export interface LeagueRumorItem {
  id: string;
  date: string;
  category: RumorCategory;
  reliabilityScore: number; // 45..96
  reliabilityTier: RumorReliabilityTier;
  sourceName: string;
  headline: string;
  detail: string;
  targetPlayerId: string;
  targetPlayerName: string;
  targetPos: string;
  targetAge: number;
  targetOvr: number;
  targetSalary: number;
  targetTeamId: string;
  targetTeamAbbr: string;
  agencyId: AgencyId;
  interestedTeamAbbrs: string[];
  estimatedPackage: string;
  verifiedByBackchannel?: boolean;
  intelBonusPct?: number;
}

export interface BackchannelContactLog {
  id: string;
  date: string;
  agencyId: AgencyId;
  agencyName: string;
  targetPlayerId: string;
  targetPlayerName: string;
  targetTeamAbbr: string;
  mode: BackchannelContactMode;
  riskAdded: number;
  riskAfter: number;
  outcome: 'success' | 'tampering_fined' | 'tampering_pick_forfeited';
  summary: string;
  agreementBonusPct: number;
}

export interface TamperingSanctionRecord {
  id: string;
  date: string;
  severity: 'warning_fine' | 'pick_forfeiture';
  fineAmount: number;
  forfeitedPickLabel?: string;
  targetPlayerName: string;
  agencyName: string;
  reason: string;
}

export interface ActiveBackchannelTarget {
  playerId: string;
  playerName: string;
  targetTeamId: string;
  targetTeamAbbr: string;
  agencyId: AgencyId;
  bonusPct: number;
  expiresDate: string;
  note: string;
}

export interface RumorBackchannelState {
  rumors: LeagueRumorItem[];
  tamperingRiskScore: number; // 0..100
  monitoringLevel: 'low' | 'elevated' | 'high' | 'investigation';
  activeBackchannelTargets: Record<string, ActiveBackchannelTarget>;
  contactLogs: BackchannelContactLog[];
  sanctions: TamperingSanctionRecord[];
  totalFinesPaid: number;
  forfeitedPicksCount: number;
  lastRefreshDate: string;
}

export interface BackchannelContactResult {
  state: RumorBackchannelState;
  updatedTeams: Team[];
  updatedBusiness: TeamBusinessState | null;
  outcome: BackchannelContactLog['outcome'];
  sanction: TamperingSanctionRecord | null;
  inboxMessage: InboxMessage | null;
  logMessage: string;
  toastMessage: string;
  toastTone: 'success' | 'info' | 'error';
}

export const BACKCHANNEL_MODE_META: Record<
  BackchannelContactMode,
  {
    id: BackchannelContactMode;
    label: string;
    shortLabel: string;
    baseRisk: number;
    bonusPct: number;
    desc: string;
  }
> = {
  agent_intel: {
    id: 'agent_intel',
    label: '에이전트 비공식 동향 조회',
    shortLabel: '동향 조회',
    baseRisk: 9,
    bonusPct: 6,
    desc: '저위험 · 루머 진위 확인 및 실제 희망 연봉/행선지 사전 파악 (+6% 협상 보너스)',
  },
  trade_whisper: {
    id: 'trade_whisper',
    label: '트레이드 이적 의향 백채널 타진',
    shortLabel: '트레이드 타진',
    baseRisk: 16,
    bonusPct: 10,
    desc: '중위험 · 타 구단 스타 선수의 우리 팀 합류 의향 및 연장 의사 사전 확보 (+10% 설득력)',
  },
  fa_pre_contact: {
    id: 'fa_pre_contact',
    label: 'FA 개장 전 비공식 조건 교감 (고위험)',
    shortLabel: 'FA 사전 교감',
    baseRisk: 24,
    bonusPct: 14,
    desc: '고위험 · NBA 사무국 탬퍼링 핵심 감시 대상! 성공 시 FA 초기 합의 확률 +14% 급상승',
  },
};

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getMonitoringLevel(risk: number): RumorBackchannelState['monitoringLevel'] {
  if (risk >= 75) return 'investigation';
  if (risk >= 50) return 'high';
  if (risk >= 25) return 'elevated';
  return 'low';
}

export function getMonitoringMeta(level: RumorBackchannelState['monitoringLevel']): {
  label: string;
  badgeCls: string;
  color: string;
  penaltyPreview: string;
} {
  switch (level) {
    case 'investigation':
      return {
        label: '공식 조사 착수 (CRITICAL)',
        badgeCls: 'badge-red',
        color: '#e8174b',
        penaltyPreview: '적발 시 2R 드래프트 픽 몰수 + 벌금 $1.5M',
      };
    case 'high':
      return {
        label: '집중 감시 (HIGH)',
        badgeCls: 'badge-red',
        color: '#fb7185',
        penaltyPreview: '적발 시 벌금 $500K ~ 2R 픽 몰수 위험',
      };
    case 'elevated':
      return {
        label: '주의 관찰 (ELEVATED)',
        badgeCls: 'badge-amber',
        color: '#fdb927',
        penaltyPreview: '추가 접촉 누적 시 사무국 경고·벌금 $500K',
      };
    default:
      return {
        label: '정상 보안 (LOW)',
        badgeCls: 'badge-green',
        color: '#4ade80',
        penaltyPreview: '현재 사무국 모니터링 낮음 (안전 구간)',
      };
  }
}

export function getReliabilityMeta(tier: RumorReliabilityTier): {
  label: string;
  badgeCls: string;
  color: string;
} {
  switch (tier) {
    case 'tier1_insider':
      return { label: '1티어 속보', badgeCls: 'badge-red', color: '#e8174b' };
    case 'agent_leak':
      return { label: '에이전트 유출', badgeCls: 'badge-amber', color: '#fdb927' };
    default:
      return { label: '리그 루머', badgeCls: 'badge-sky', color: '#38bdf8' };
  }
}

function buildDynamicRumors(params: {
  teams: Team[];
  userTeamId: string | null;
  currentDate: string;
  agentNetwork?: AgentNetworkState | null;
}): LeagueRumorItem[] {
  const { teams, userTeamId, currentDate, agentNetwork } = params;
  const rivals = teams.filter((t) => t.id !== userTeamId);
  if (rivals.length === 0) return [];

  const contenders = [...rivals].sort((a, b) => b.teamOvr - a.teamOvr).slice(0, 8);
  const strugglers = [...rivals].sort((a, b) => {
    const aGp = a.wins + a.losses;
    const bGp = b.wins + b.losses;
    const aPct = aGp > 0 ? a.wins / aGp : a.teamOvr / 100;
    const bPct = bGp > 0 ? b.wins / bGp : b.teamOvr / 100;
    return aPct - bPct;
  });

  const allRivalStars: { player: Player; team: Team; priority: number }[] = [];
  for (const t of rivals) {
    const isStruggling = strugglers.slice(0, 12).some((s) => s.id === t.id);
    for (const p of t.players) {
      if (p.isTwoWay || p.ovr < 80) continue;
      let priority = p.ovr;
      if (p.isExpiring) priority += 7;
      if (isStruggling) priority += 5;
      if (p.age >= 25 && p.age <= 31) priority += 3;
      allRivalStars.push({ player: p, team: t, priority });
    }
  }
  allRivalStars.sort((a, b) => b.priority - a.priority);

  const seedBase = hashSeed(`${currentDate.slice(0, 7)}:${userTeamId ?? 'NBA'}:${allRivalStars.length}`);
  const picked: { player: Player; team: Team }[] = [];
  const usedTeamIds = new Set<string>();

  for (let i = 0; i < allRivalStars.length && picked.length < 6; i += 1) {
    const idx = (seedBase + i * 5) % Math.min(allRivalStars.length, 36);
    const cand = allRivalStars[idx];
    if (!cand || usedTeamIds.has(cand.team.id)) continue;
    usedTeamIds.add(cand.team.id);
    picked.push({ player: cand.player, team: cand.team });
  }

  const templates: {
    category: RumorCategory;
    tier: RumorReliabilityTier;
    baseScore: number;
    source: string;
  }[] = [
    {
      category: 'trade_demand',
      tier: 'tier1_insider',
      baseScore: 92,
      source: '샴즈 차라니아 / ESPN 인사이더',
    },
    {
      category: 'fa_whisper',
      tier: 'agent_leak',
      baseScore: 79,
      source: '에이전트 백채널 소식통',
    },
    {
      category: 'multi_team',
      tier: 'tier1_insider',
      baseScore: 89,
      source: 'NBA 트레이드 와이어 (Tier-1)',
    },
    {
      category: 'contract_tension',
      tier: 'agent_leak',
      baseScore: 74,
      source: '구단 프론트오피스 관계자 유출',
    },
    {
      category: 'trade_demand',
      tier: 'speculation',
      baseScore: 61,
      source: '리그 스카우트·단장 루머 밀',
    },
    {
      category: 'fa_whisper',
      tier: 'speculation',
      baseScore: 56,
      source: '오프시즌 FA 팟캐스트 루머',
    },
  ];

  return picked.map(({ player, team }, idx) => {
    const tpl = templates[idx % templates.length];
    const agency = getPlayerAgency(player.id, player.name);
    const agencyTrust = agentNetwork?.agencies[agency.id]?.score ?? agency.baseStartingScore;
    const scoreJitter = (hashSeed(`${player.id}:${currentDate}`) % 7) - 3;
    const reliabilityScore = Math.max(
      46,
      Math.min(96, tpl.baseScore + scoreJitter + (agencyTrust >= 74 ? 3 : 0))
    );

    const interested = [
      contenders[idx % contenders.length]?.abbr ?? 'BOS',
      contenders[(idx + 2) % contenders.length]?.abbr ?? 'OKC',
      contenders[(idx + 4) % contenders.length]?.abbr ?? 'NYK',
    ].filter((abbr, pos, arr) => abbr !== team.abbr && arr.indexOf(abbr) === pos);

    const isExpiring = Boolean(player.isExpiring);
    const headline =
      tpl.category === 'trade_demand'
        ? `${player.name}, ${team.abbr} 프론트에 우승 경쟁 팀 이적 가능성 타진`
        : tpl.category === 'fa_whisper'
          ? `${player.name}(${agency.badgeText}), ${isExpiring ? '차기 FA 시장' : '옵트아웃 대비'} 대형 행선지 사전 교감 포착`
          : tpl.category === 'multi_team'
            ? `${team.abbr}–${interested[0] ?? 'NYK'}–${interested[1] ?? 'MIA'} 3각 트레이드 물밑 패키지 조율 루머`
            : `${player.name} 연장 계약 이견 — ${agency.name} 측 타 구단 시장 가치 탐색 개시`;

    const detail =
      tpl.category === 'trade_demand'
        ? `복수의 리그 소식통에 따르면 ${team.name}의 ${player.name}(${player.pos} · OVR ${player.ovr} · 연봉 ${formatMillions(player.salary)}) 측이 플레이오프 우승 경쟁력을 요구하며 ${interested.join('·')} 등 컨텐더 구단의 관심을 살피고 있습니다.`
        : tpl.category === 'fa_whisper'
          ? `${agency.koreanName}(${agency.koreanLeadAgent}) 라인에서 ${player.name}의 차기 계약 조건과 빅마켓·우승권 로테이션을 두고 비공식 사전 교감 신호가 흘러나오고 있습니다.`
          : tpl.category === 'multi_team'
            ? `샐러리 매칭과 2nd Apron 제약을 우회하기 위해 ${team.abbr}와 ${interested.slice(0, 2).join('·')}가 1라운드 보호 픽과 만기 계약을 묶는 3팀 구조안을 검토 중이라는 전언입니다.`
            : `${player.name}의 다년 연장 규모를 두고 구단과 ${agency.name} 간 온도차가 감지되면서, 데드라인·오프시즌 트레이드 시장 매물로 거론되고 있습니다.`;

    const estimatedPackage =
      player.ovr >= 90
        ? '1R 픽 3장 + 핵심 유망주 1명 + 매칭 샐러리'
        : player.ovr >= 85
          ? '1R 픽 2장(보호 조율) + 주전급 로테이션 1명'
          : '1R 보호 픽 1장 + 만기 계약 / 2R 픽 패키지';

    return {
      id: `rumor-${team.id}-${player.id}-${idx}`,
      date: currentDate,
      category: tpl.category,
      reliabilityScore,
      reliabilityTier: tpl.tier,
      sourceName: tpl.source,
      headline,
      detail,
      targetPlayerId: player.id,
      targetPlayerName: player.name,
      targetPos: player.pos,
      targetAge: player.age,
      targetOvr: player.ovr,
      targetSalary: player.salary,
      targetTeamId: team.id,
      targetTeamAbbr: team.abbr,
      agencyId: agency.id,
      interestedTeamAbbrs: interested,
      estimatedPackage,
    };
  });
}

export function createInitialRumorBackchannelState(params: {
  teams: Team[];
  userTeamId: string | null;
  currentDate: string;
  agentNetwork?: AgentNetworkState | null;
}): RumorBackchannelState {
  return {
    rumors: buildDynamicRumors(params),
    tamperingRiskScore: 12,
    monitoringLevel: 'low',
    activeBackchannelTargets: {},
    contactLogs: [],
    sanctions: [],
    totalFinesPaid: 0,
    forfeitedPicksCount: 0,
    lastRefreshDate: params.currentDate,
  };
}

export function refreshRumorBackchannelOnSim(params: {
  existing: RumorBackchannelState | null;
  teams: Team[];
  userTeamId: string | null;
  currentDate: string;
  agentNetwork?: AgentNetworkState | null;
}): RumorBackchannelState {
  const { existing, teams, userTeamId, currentDate, agentNetwork } = params;
  if (!existing) {
    return createInitialRumorBackchannelState({ teams, userTeamId, currentDate, agentNetwork });
  }

  const daysPassed = Math.max(0, diffDaysIso(existing.lastRefreshDate, currentDate));
  if (daysPassed < 7) return existing;

  // Tampering heat cools down gradually as weeks pass without secret contact (-3 per week)
  const weeks = Math.floor(daysPassed / 7);
  const nextRisk = Math.max(0, existing.tamperingRiskScore - weeks * 3);

  // Expire outdated backchannel targets
  const nextTargets: Record<string, ActiveBackchannelTarget> = {};
  for (const [pid, t] of Object.entries(existing.activeBackchannelTargets)) {
    if (t.expiresDate >= currentDate) {
      nextTargets[pid] = t;
    }
  }

  // Refresh rumors every 14+ days while keeping verified flags on still-active rumors
  const shouldRegen = daysPassed >= 14 || existing.rumors.length === 0;
  const freshRumors = shouldRegen
    ? buildDynamicRumors({ teams, userTeamId, currentDate, agentNetwork }).map((r) => {
        const active = nextTargets[r.targetPlayerId];
        return active
          ? { ...r, verifiedByBackchannel: true, intelBonusPct: active.bonusPct }
          : r;
      })
    : existing.rumors;

  return {
    ...existing,
    rumors: freshRumors,
    tamperingRiskScore: nextRisk,
    monitoringLevel: getMonitoringLevel(nextRisk),
    activeBackchannelTargets: nextTargets,
    lastRefreshDate: currentDate,
  };
}

export function executeBackchannelContact(params: {
  state: RumorBackchannelState | null;
  teams: Team[];
  userTeamId: string;
  agencyId: AgencyId;
  targetPlayerId: string;
  mode: BackchannelContactMode;
  currentDate: string;
  agentNetwork?: AgentNetworkState | null;
  business: TeamBusinessState | null;
  /** Optional deterministic roll override (0..99) for unit testing */
  deterministicRoll?: number;
}): BackchannelContactResult {
  const {
    teams,
    userTeamId,
    agencyId,
    targetPlayerId,
    mode,
    currentDate,
    agentNetwork,
    business,
    deterministicRoll,
  } = params;

  const baseState =
    params.state ??
    createInitialRumorBackchannelState({ teams, userTeamId, currentDate, agentNetwork });
  const nextTeams = structuredClone(teams);
  const userTeam = nextTeams.find((t) => t.id === userTeamId);
  const nextBusiness = business ? structuredClone(business) : null;

  // Locate target player & team
  let targetPlayer: Player | null = null;
  let targetTeam: Team | null = null;
  for (const t of nextTeams) {
    const found = t.players.find((p) => p.id === targetPlayerId);
    if (found) {
      targetPlayer = found;
      targetTeam = t;
      break;
    }
  }

  const agencyMeta = getAgencyMeta(agencyId);
  const agencyTrust = agentNetwork?.agencies[agencyId]?.score ?? agencyMeta.baseStartingScore;
  const modeMeta = BACKCHANNEL_MODE_META[mode];

  // Higher agency trust reduces tampering leak risk (-4 for trusted >= 75, -2 for >= 65)
  const trustDiscount = agencyTrust >= 75 ? 4 : agencyTrust >= 65 ? 2 : 0;
  const riskAdded = Math.max(4, modeMeta.baseRisk - trustDiscount);
  const riskAfter = Math.min(100, baseState.tamperingRiskScore + riskAdded);
  const nextLevel = getMonitoringLevel(riskAfter);

  const playerName = targetPlayer?.name ?? '리그 타깃 선수';
  const targetAbbr = targetTeam?.abbr ?? 'NBA';
  const targetTeamId = targetTeam?.id ?? '';

  // Evaluate NBA League Office tampering detection
  // Safe below 45; warning/fine risk at 45..74; 2R pick forfeiture risk at >= 75!
  const roll =
    typeof deterministicRoll === 'number'
      ? deterministicRoll
      : hashSeed(`${userTeamId}:${targetPlayerId}:${mode}:${currentDate}:${baseState.contactLogs.length}`) %
        100;

  let outcome: BackchannelContactLog['outcome'] = 'success';
  let sanction: TamperingSanctionRecord | null = null;
  let inboxMessage: InboxMessage | null = null;

  if (riskAfter >= 75 && roll < Math.min(82, riskAfter - 10)) {
    outcome = 'tampering_pick_forfeited';
    const fineAmount = 1_500_000;

    // Forfeit earliest available 2R draft pick from userTeam.picks.secondRound
    let forfeitedLabel = '차기 2R 지명권 몰수(현금 대체)';
    if (userTeam?.picks?.secondRound) {
      const years = Object.keys(userTeam.picks.secondRound).sort();
      const targetYear = years.find((yr) => {
        const val = userTeam.picks.secondRound[yr] ?? '';
        return Boolean(val) && !val.includes('몰수') && !val.includes('없음') && !val.includes('이관');
      });
      if (targetYear) {
        const prevDesc = userTeam.picks.secondRound[targetYear];
        userTeam.picks.secondRound[targetYear] = `NBA 사무국 탬퍼링 징계 몰수 (${currentDate})`;
        forfeitedLabel = `${targetYear} 2R (${prevDesc})`;
      }
    }
    if (nextBusiness) {
      nextBusiness.cashReserve -= fineAmount;
    }

    sanction = {
      id: `sanc-pick-${Date.now()}`,
      date: currentDate,
      severity: 'pick_forfeiture',
      fineAmount,
      forfeitedPickLabel: forfeitedLabel,
      targetPlayerName: playerName,
      agencyName: agencyMeta.name,
      reason: `NBA 사무국 탬퍼링 규정(Anti-Tampering Rule) 중대 위반 — ${playerName}(${targetAbbr}) 비공식 사전 접촉 적발`,
    };

    inboxMessage = {
      id: `msg-tampering-pick-${Date.now()}`,
      date: currentDate,
      category: 'media',
      senderName: 'NBA 리그 사무국 징계위원회',
      senderRole: 'League Office Compliance',
      subject: `🚨 [공식 징계] 탬퍼링 규정 위반 적발 — 2R 지명권 몰수 및 벌금 $1.5M`,
      body:
        `NBA 사무국은 귀 구단이 ${agencyMeta.koreanName} 채널을 통해 타 구단 소속 ${playerName}(${targetAbbr})과 비공식 사전 접촉(${modeMeta.label})을 진행한 정황을 공식 확인했습니다.\n\n` +
        `• 징계 처분 1: 드래프트 지명권 몰수 (${forfeitedLabel})\n` +
        `• 징계 처분 2: 구단 벌금 $1.50M 즉시 부과\n\n` +
        `재발 방지를 위해 향후 일정 기간 사무국의 집중 모니터링이 유지됩니다.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'news',
      quickLinkLabel: '루머 & 백채널 스튜디오 확인',
    };
  } else if (riskAfter >= 48 && roll < Math.min(55, riskAfter - 18)) {
    outcome = 'tampering_fined';
    const fineAmount = 500_000;
    if (nextBusiness) {
      nextBusiness.cashReserve -= fineAmount;
    }

    sanction = {
      id: `sanc-fine-${Date.now()}`,
      date: currentDate,
      severity: 'warning_fine',
      fineAmount,
      targetPlayerName: playerName,
      agencyName: agencyMeta.name,
      reason: `NBA 사무국 탬퍼링 경고 — ${playerName}(${targetAbbr}) 측 비공식 접촉 정황 포착`,
    };

    inboxMessage = {
      id: `msg-tampering-fine-${Date.now()}`,
      date: currentDate,
      category: 'media',
      senderName: 'NBA 리그 사무국 징계위원회',
      senderRole: 'League Office Compliance',
      subject: `⚠️ [탬퍼링 경고] 비공식 접촉 적발 — 구단 벌금 $500K 부과`,
      body:
        `NBA 사무국 컴플라이언스 팀이 ${playerName}(${targetAbbr}) 에이전트(${agencyMeta.name})와의 비공식 접촉을 포착해 구단에 $500,000 벌금을 부과했습니다.\n\n` +
        `탬퍼링 위험도가 75%를 초과할 경우 실제 2라운드 드래프트 지명권이 몰수될 수 있으니 각별히 주의하십시오.`,
      read: false,
      requiresAction: false,
      quickLinkTab: 'news',
      quickLinkLabel: '탬퍼링 리스크 관제 확인',
    };
  }

  // Even on warning fine, the backchannel whisper was exchanged; only severe pick-forfeiture nullifies the perk
  const grantedBonus = outcome === 'tampering_pick_forfeited' ? 0 : modeMeta.bonusPct;
  const expiresDate = addDaysIso(currentDate, 60);

  const nextTargets = { ...baseState.activeBackchannelTargets };
  if (grantedBonus > 0 && targetPlayerId) {
    nextTargets[targetPlayerId] = {
      playerId: targetPlayerId,
      playerName,
      targetTeamId,
      targetTeamAbbr: targetAbbr,
      agencyId,
      bonusPct: grantedBonus,
      expiresDate,
      note: `${agencyMeta.koreanName} 백채널 ${modeMeta.shortLabel} 완료 (유효: ~${expiresDate})`,
    };
  }

  const nextRumors = baseState.rumors.map((r) =>
    r.targetPlayerId === targetPlayerId && grantedBonus > 0
      ? {
          ...r,
          verifiedByBackchannel: true,
          intelBonusPct: grantedBonus,
          reliabilityScore: Math.min(98, r.reliabilityScore + 6),
        }
      : r
  );

  // If sanctioned heavily, risk partially resets after league enforcement (-18) so user isn't permanently softlocked
  const finalRisk =
    outcome === 'tampering_pick_forfeited'
      ? Math.max(35, riskAfter - 22)
      : outcome === 'tampering_fined'
        ? Math.max(28, riskAfter - 10)
        : riskAfter;

  const summary =
    outcome === 'tampering_pick_forfeited'
      ? `🚨 사무국 탬퍼링 적발! ${sanction?.forfeitedPickLabel} 몰수 + 벌금 $1.5M`
      : outcome === 'tampering_fined'
        ? `⚠️ 사무국 경고 벌금 $500K 부과 (사전 교감 보너스 +${grantedBonus}%는 확보)`
        : `✅ ${agencyMeta.koreanLeadAgent} 비밀 교감 성공 — ${playerName} 협상 보너스 +${grantedBonus}% 확보`;

  const logEntry: BackchannelContactLog = {
    id: `bc-${Date.now()}-${baseState.contactLogs.length}`,
    date: currentDate,
    agencyId,
    agencyName: agencyMeta.name,
    targetPlayerId,
    targetPlayerName: playerName,
    targetTeamAbbr: targetAbbr,
    mode,
    riskAdded,
    riskAfter: finalRisk,
    outcome,
    summary,
    agreementBonusPct: grantedBonus,
  };

  const nextState: RumorBackchannelState = {
    ...baseState,
    rumors: nextRumors,
    tamperingRiskScore: finalRisk,
    monitoringLevel: getMonitoringLevel(finalRisk),
    activeBackchannelTargets: nextTargets,
    contactLogs: [logEntry, ...baseState.contactLogs].slice(0, 25),
    sanctions: sanction ? [sanction, ...baseState.sanctions].slice(0, 15) : baseState.sanctions,
    totalFinesPaid: baseState.totalFinesPaid + (sanction?.fineAmount ?? 0),
    forfeitedPicksCount:
      baseState.forfeitedPicksCount + (outcome === 'tampering_pick_forfeited' ? 1 : 0),
  };

  return {
    state: nextState,
    updatedTeams: nextTeams,
    updatedBusiness: nextBusiness,
    outcome,
    sanction,
    inboxMessage,
    logMessage: `[루머 & 백채널] ${summary} (현재 위험도 ${finalRisk}% · ${getMonitoringMeta(nextLevel).label})`,
    toastMessage: summary,
    toastTone:
      outcome === 'tampering_pick_forfeited'
        ? 'error'
        : outcome === 'tampering_fined'
          ? 'info'
          : 'success',
  };
}

export function getAgencyBackchannelList(agentNetwork?: AgentNetworkState | null) {
  return AGENCY_LIST.map((meta) => ({
    ...meta,
    trustScore: agentNetwork?.agencies[meta.id]?.score ?? meta.baseStartingScore,
  })).sort((a, b) => b.trustScore - a.trustScore);
}
