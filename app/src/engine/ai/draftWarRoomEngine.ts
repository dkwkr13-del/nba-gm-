import type {
  CBAConfig,
  DraftNightTradeProposal,
  DraftSelection,
  OffseasonState,
  Team,
} from '../../types/game';
import { formatMillions } from '../../utils/format';
import {
  findDraftTradeUpPackages,
  getDraftSlotTradeValue,
  validateDraftNightTrade,
} from '../cba/draftTradeEngine';
import { buildTeamGmProfile } from './gmTendencyEngine';
import { formatPickTransferLabel } from '../cba/pickProtectionEngine';

export type DraftPickGradeLetter = 'S' | 'A+' | 'A' | 'B+' | 'B' | 'C+' | 'C';
export type DraftPickGradeTag = 'STEAL' | 'VALUE' | 'FAIR' | 'REACH';

export interface DraftPickGradeEvaluation {
  pickNumber: number;
  bigBoardRank: number;
  deltaRanks: number; // positive = drafted later than big board rank (STEAL)
  grade: DraftPickGradeLetter;
  tag: DraftPickGradeTag;
  color: string;
  badgeClass: string;
  needMatched: boolean;
  summary: string;
}

export interface DraftClockMeta {
  totalSeconds: number;
  remainingSeconds: number;
  formatted: string; // MM:SS
  urgency: 'normal' | 'urgent' | 'buzzer';
  urgencyLabel: string;
}

export interface DraftWarRoomCall {
  id: string;
  mode: 'trade_down' | 'trade_up';
  offerId?: string;
  targetPickNumber: number;
  partnerTeamId: string;
  partnerTeamAbbr: string;
  partnerTeamName: string;
  partnerColor: string;
  gmName: string;
  gmArchetypeLabel: string;
  valueRatioPct: number;
  targetProspectName: string;
  targetProspectPos: string;
  headline: string;
  urgencyQuote: string;
  giveChips: string[];
  receiveChips: string[];
  hasProtectedOrSwap: boolean;
  countered?: boolean;
  proposal: DraftNightTradeProposal;
}

function getTeamWeakestPositions(team: Team | undefined): Set<string> {
  if (!team) return new Set();
  const buckets: Record<string, number[]> = { PG: [], SG: [], SF: [], PF: [], C: [] };
  for (const p of team.players) {
    if (p.isTwoWay) continue;
    for (const pos of Object.keys(buckets)) {
      if (p.pos.includes(pos)) buckets[pos].push(p.ovr);
    }
  }
  const scored = Object.entries(buckets).map(([pos, ovrs]) => {
    const sorted = [...ovrs].sort((a, b) => b - a);
    const top = sorted[0] ?? 65;
    const second = sorted[1] ?? 62;
    return { pos, score: top * 0.7 + second * 0.3 };
  });
  scored.sort((a, b) => a.score - b.score);
  return new Set(scored.slice(0, 2).map((s) => s.pos));
}

/**
 * Evaluates a completed Draft Night selection against Big Board consensus rank & team positional needs
 * for the live broadcast Steal / Reach grade ticker.
 */
export function evaluateDraftPickGrade(
  selection: DraftSelection,
  draftingTeam?: Team
): DraftPickGradeEvaluation {
  const bigBoardRank = Math.max(1, selection.prospect.rank || selection.pickNumber);
  const deltaRanks = selection.pickNumber - bigBoardRank;
  const weakPos = getTeamWeakestPositions(draftingTeam);
  const needMatched = Array.from(weakPos).some((pos) => selection.prospect.pos.includes(pos));

  const adjusted = deltaRanks + (needMatched ? 1.5 : 0);

  let grade: DraftPickGradeLetter;
  let tag: DraftPickGradeTag;
  let color: string;
  let badgeClass: string;

  if (adjusted >= 8) {
    grade = 'S';
    tag = 'STEAL';
    color = '#34d399';
    badgeClass = 'badge-green';
  } else if (adjusted >= 4.5) {
    grade = 'A+';
    tag = 'STEAL';
    color = '#4ade80';
    badgeClass = 'badge-green';
  } else if (adjusted >= 1.5) {
    grade = 'A';
    tag = 'VALUE';
    color = '#38bdf8';
    badgeClass = 'badge-sky';
  } else if (adjusted >= -1) {
    grade = 'B+';
    tag = 'FAIR';
    color = '#cbd5e1';
    badgeClass = 'badge-muted';
  } else if (adjusted >= -3.5) {
    grade = 'B';
    tag = 'FAIR';
    color = '#94a3b8';
    badgeClass = 'badge-muted';
  } else if (adjusted >= -6.5) {
    grade = 'C+';
    tag = 'REACH';
    color = '#fdb927';
    badgeClass = 'badge-amber';
  } else {
    grade = 'C';
    tag = 'REACH';
    color = '#fb7185';
    badgeClass = 'badge-red';
  }

  const rankDiffText =
    deltaRanks > 0
      ? `빅보드 #${bigBoardRank} 자원 ${deltaRanks}계단 스틸`
      : deltaRanks < 0
        ? `빅보드 #${bigBoardRank} 대비 ${Math.abs(deltaRanks)}계단 리치`
        : `빅보드 #${bigBoardRank} 정배 지명`;

  const summary = needMatched ? `${rankDiffText} · 포지션 니즈 적중` : rankDiffText;

  return {
    pickNumber: selection.pickNumber,
    bigBoardRank,
    deltaRanks,
    grade,
    tag,
    color,
    badgeClass,
    needMatched,
    summary,
  };
}

/**
 * Returns real NBA Draft On-The-Clock timer metadata (1R = 5:00 / 2R = 2:00).
 */
export function getDraftClockMeta(round: 1 | 2, remainingSeconds: number): DraftClockMeta {
  const totalSeconds = round === 1 ? 300 : 120;
  const clamped = Math.max(0, Math.min(totalSeconds, Math.round(remainingSeconds)));
  const mm = String(Math.floor(clamped / 60)).padStart(2, '0');
  const ss = String(clamped % 60).padStart(2, '0');

  let urgency: DraftClockMeta['urgency'] = 'normal';
  let urgencyLabel = '정상 진행';
  if (clamped <= 30) {
    urgency = 'buzzer';
    urgencyLabel = '버저 임박!';
  } else if (clamped <= 90) {
    urgency = 'urgent';
    urgencyLabel = '긴급 결단';
  }

  return {
    totalSeconds,
    remainingSeconds: clamped,
    formatted: `${mm}:${ss}`,
    urgency,
    urgencyLabel,
  };
}

/**
 * Builds live Draft Night incoming GM phone calls:
 * - When User is ON THE CLOCK: converts AI Trade-Down offers into urgent incoming calls ready for DialogueRoomModal.
 * - When Rival is ON THE CLOCK: builds direct CBA-legal Trade-Up call opportunities to jump onto the clock right now.
 */
export function buildDraftNightIncomingCalls(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  cba: CBAConfig;
  seasonStartYear: number;
}): DraftWarRoomCall[] {
  const { teams, userTeamId, offseason, cba, seasonStartYear } = params;
  if (offseason.stage !== 'draft') return [];

  const activeSlot = offseason.pickSlots[offseason.currentPickIdx];
  if (!activeSlot) return [];

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const userTeam = teamMap.get(userTeamId);
  if (!userTeam) return [];

  const topProspect = offseason.availableProspects[0];
  const topName = topProspect?.name ?? '핵심 유망주';
  const topPos = topProspect?.pos ?? '유망주';
  const isUserOnClock = activeSlot.ownerTeamId === userTeamId;

  // MODE 1: User is On The Clock -> Incoming Trade-Down Phone Calls from Rival GMs
  if (isUserOnClock) {
    const calls: DraftWarRoomCall[] = [];
    for (const off of offseason.activeTradeOffers) {
      const partner = teamMap.get(off.proposingTeamId);
      if (!partner) continue;

      const proposal: DraftNightTradeProposal = {
        partnerTeamId: partner.id,
        userGivePickNumbers: [off.pickNumber],
        partnerGivePickNumbers: [off.targetPickOffered, ...off.extraPickNumbers],
        userGiveFuturePicks: [],
        partnerGiveFuturePicks: off.extraFuturePicks,
        userGivePlayerIds: [],
        partnerGivePlayerIds: off.extraPlayerIds ?? [],
        userSendCashUsd: 0,
        partnerSendCashUsd: 0,
      };

      const validRes = validateDraftNightTrade({
        teams,
        userTeamId,
        offseason,
        proposal,
        cba,
        seasonStartYear,
      });
      if (!validRes.valid) continue;

      const gmProfile = buildTeamGmProfile(partner, teams, cba, seasonStartYear);
      const receiveChips = [
        `${off.targetPickOffered <= 30 ? '1R' : '2R'} #${off.targetPickOffered}`,
        ...off.extraPickNumbers.map((n) => `${n <= 30 ? '1R' : '2R'} #${n}`),
        ...off.extraFuturePicks.map((fp) => formatPickTransferLabel(fp)),
        ...(off.extraPlayerIds ?? []).map((pid) => {
          const pl = partner.players.find((p) => p.id === pid);
          return pl ? `${pl.name} (${pl.pos} · OVR ${pl.ovr})` : pid;
        }),
      ];
      const hasProtectedOrSwap = off.extraFuturePicks.some(
        (fp) => Boolean(fp.isSwap) || (Boolean(fp.protection) && fp.protection !== 'unprotected')
      );

      const targetName = off.targetProspectName ?? topName;
      const targetPos = off.targetProspectPos ?? topPos;

      calls.push({
        id: `call-down-${off.id}`,
        mode: 'trade_down',
        offerId: off.id,
        targetPickNumber: off.pickNumber,
        partnerTeamId: partner.id,
        partnerTeamAbbr: partner.abbr,
        partnerTeamName: partner.name,
        partnerColor: partner.colors.primary,
        gmName: off.proposingGmName,
        gmArchetypeLabel: gmProfile.gmArchetypeLabel,
        valueRatioPct: Math.round(off.valueRatio * 100),
        targetProspectName: targetName,
        targetProspectPos: targetPos,
        headline: `${partner.abbr} GM 긴급 트레이드업 콜 (#${off.pickNumber} 매수 요청)`,
        urgencyQuote:
          off.urgencyQuote ??
          off.pitch ??
          `"시계가 흐르고 있습니다! #${off.pickNumber} 순번의 ${targetName}를 잡기 위해 #${off.targetPickOffered} 패키지를 테이블에 올렸습니다."`,
        giveChips: [`${off.pickNumber <= 30 ? '1R' : '2R'} #${off.pickNumber}`],
        receiveChips,
        hasProtectedOrSwap,
        countered: off.countered,
        proposal,
      });
    }
    return calls.sort((a, b) => b.valueRatioPct - a.valueRatioPct);
  }

  // MODE 2: Rival Team is On The Clock -> Direct Trade-Up Call Opportunities for User
  const pkgs = findDraftTradeUpPackages({
    teams,
    userTeamId,
    offseason,
    targetPickNumber: activeSlot.pickNumber,
    cba,
    seasonStartYear,
  });

  const partner = teamMap.get(activeSlot.ownerTeamId);
  if (!partner) return [];
  const gmProfile = buildTeamGmProfile(partner, teams, cba, seasonStartYear);
  const slotVal = getDraftSlotTradeValue(activeSlot.pickNumber);

  return pkgs.slice(0, 2).map((pkg, idx) => {
    const giveCashLabel =
      pkg.proposal.userSendCashUsd && pkg.proposal.userSendCashUsd > 0
        ? [`현금 ${formatMillions(pkg.proposal.userSendCashUsd)}`]
        : [];
    return {
      id: `call-up-${activeSlot.pickNumber}-${idx}`,
      mode: 'trade_up',
      targetPickNumber: activeSlot.pickNumber,
      partnerTeamId: partner.id,
      partnerTeamAbbr: partner.abbr,
      partnerTeamName: partner.name,
      partnerColor: partner.colors.primary,
      gmName: pkg.partnerGmName,
      gmArchetypeLabel: gmProfile.gmArchetypeLabel,
      valueRatioPct: pkg.approvalPct,
      targetProspectName: topName,
      targetProspectPos: topPos,
      headline: `${partner.abbr} #${activeSlot.pickNumber} 온더클락 직통 트레이드업 찬스 #${idx + 1}`,
      urgencyQuote: `"현재 #${activeSlot.pickNumber}(가치 ${slotVal}) 픽 매각에 열려 있습니다. ${topName}(${topPos})을 선점하려면 지금 바로 직통 협상실로 들어오세요!"`,
      giveChips: [...pkg.userGiveLabels, ...giveCashLabel],
      receiveChips: [`${activeSlot.round}R #${activeSlot.pickNumber} (${partner.abbr})`],
      hasProtectedOrSwap: pkg.hasProtectedOrSwap,
      proposal: {
        ...pkg.proposal,
        userSendCashUsd: pkg.proposal.userSendCashUsd ?? 0,
        partnerSendCashUsd: pkg.proposal.partnerSendCashUsd ?? 0,
      },
    };
  });
}
