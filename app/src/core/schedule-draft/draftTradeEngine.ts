import type {
  CBAConfig,
  DraftFuturePickItem,
  DraftNightTradeProposal,
  DraftNightTradeTickerEntry,
  DraftProspect,
  DraftTradeOffer,
  InboxMessage,
  LeagueTradeRecord,
  LeagueTradeTeamSummary,
  OffseasonState,
  PickProtectionType,
  Player,
  Team,
} from '../../types/game';
import { computeTeamOvr, formatMillions } from '../../utils/format';
import { getTeamTradeCashStatus } from '../cba/cbaRulesEngine';
import { assignJerseyNumberForTeam } from '../cba/jerseyNumberEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import {
  createStructuredPickObligation,
  formatPickTransferLabel,
  PICK_PROTECTION_META,
} from '../cba/pickProtectionEngine';
import {
  countOwnedPicksInSlot,
  getTeamLiveStance,
  getTradablePicks,
  pickTradeValue,
  playerTradeValue,
  type TradePickItem,
} from '../cba/tradeEngine';

// Authentic exponential NBA Draft Pick Value Chart (1..60, strictly monotonic)
const DRAFT_SLOT_VALUES: number[] = [
  // 1..14 (Lottery)
  1200, 980, 840, 720, 630, 560, 500, 455, 420, 390, 360, 330, 302, 276,
  // 15..30 (Non-Lottery 1st Round)
  252, 232, 214, 198, 184, 172, 162, 153, 145, 138, 131, 125, 119, 114, 109, 105,
  // 31..45 (Early 2nd Round)
  86, 81, 76, 72, 68, 64, 61, 58, 55, 52, 49, 47, 45, 43, 41,
  // 46..60 (Late 2nd Round)
  39, 37, 35, 33, 31, 29, 27, 25, 23, 22, 20, 19, 18, 17, 16,
];

export function getDraftSlotTradeValue(pickNumber: number): number {
  const idx = Math.min(59, Math.max(0, Math.round(pickNumber) - 1));
  return DRAFT_SLOT_VALUES[idx];
}

/**
 * Returns future tradable picks strictly AFTER the active draftYear so current-year
 * draft slots in OffseasonState.pickSlots are never double-counted.
 */
export function getFutureTradablePicksForDraftNight(team: Team, draftYear: number): TradePickItem[] {
  return getTradablePicks(team, draftYear - 1).filter((pk) => Number(pk.year) > draftYear);
}

function splitPickSegments(desc: string): string[] {
  return desc
    .split(/\s*\|\s*\+\s*|\s+\+\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function isOwnedPickSegment(seg: string): boolean {
  const low = seg.toLowerCase();
  if (!low) return false;
  if (low.startsWith('to ') || low.startsWith('own to ')) return false;
  if (low.includes('forfeited')) return false;
  if (/^\d+\s+most fav .*to\s+/i.test(low)) return false;
  return true;
}

function removeOneFuturePick(desc: string | undefined, dstAbbr: string): string {
  if (!desc) return `To ${dstAbbr} (traded)`;
  const segs = splitPickSegments(desc);
  let removeIdx = -1;
  for (let i = segs.length - 1; i >= 0; i--) {
    if (isOwnedPickSegment(segs[i]) && !segs[i].toLowerCase().includes('frozen')) {
      removeIdx = i;
      break;
    }
  }
  if (removeIdx < 0) return `To ${dstAbbr} (traded)`;
  const remaining = segs.filter((_, idx) => idx !== removeIdx);
  if (remaining.filter(isOwnedPickSegment).length === 0) {
    return `To ${dstAbbr} (traded)`;
  }
  return remaining.join(' + ');
}

function calcMaxIncomingSalary(team: Team, outStd: Player[], inStd: Player[], cba: CBAConfig): { maxIn: number; err?: string } {
  const outSalary = outStd.reduce((a, p) => a + p.salary, 0);
  const inSalary = inStd.reduce((a, p) => a + p.salary, 0);

  if (team.payroll >= cba.secondApron) {
    if (outStd.length >= 2) {
      const maxSingleOut = Math.max(...outStd.map((p) => p.salary));
      if (inStd.some((p) => p.salary > maxSingleOut) || (inStd.length === 1 && inSalary > maxSingleOut)) {
        return {
          maxIn: outSalary,
          err: `${team.abbr}: 2nd Apron 초과 팀은 2인 이상 연봉 합산(Aggregation)이 불가합니다.`,
        };
      }
    }
    return { maxIn: outSalary };
  }

  if (team.payroll >= cba.firstApron) {
    return { maxIn: Math.floor(outSalary * 1.1) };
  }

  if (team.payroll >= cba.luxuryTax) {
    return { maxIn: Math.floor(outSalary * 1.1) + 250_000 };
  }

  let nonTaxMax = 0;
  if (outSalary > 0) {
    if (outSalary <= 7_500_000) nonTaxMax = Math.floor(outSalary * 2.0) + 250_000;
    else if (outSalary <= 29_000_000) nonTaxMax = outSalary + 7_500_000;
    else nonTaxMax = Math.floor(outSalary * 1.25) + 250_000;
  }

  // Vet-min absorption exception for zero-outgoing-salary pick deals
  const vetMinAbsorb = inStd.length === 1 && inSalary <= cba.vetMinCapHit ? cba.vetMinCapHit : 0;

  if (team.payroll < cba.salaryCap) {
    const roomMax = outSalary + (cba.salaryCap - team.payroll);
    return { maxIn: Math.max(roomMax, nonTaxMax, vetMinAbsorb) };
  }

  return { maxIn: Math.max(nonTaxMax, vetMinAbsorb) };
}

export interface DraftTradeValidationResult {
  valid: boolean;
  reasons: string[];
}

/**
 * Validates a Draft-Night pick trade (Trade Up / Trade Down) including optional future picks & players.
 * Enforces NBA CBA salary matching, Apron/Hard-Cap, NTC, roster limits, and future 1R Stepien Rule,
 * while permitting live Draft Night current-year pick swaps (exempt from Feb deadline lock & Stepien).
 */
export function validateDraftNightTrade(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  proposal: DraftNightTradeProposal;
  cba: CBAConfig;
  seasonStartYear: number;
}): DraftTradeValidationResult {
  const { teams, userTeamId, offseason, proposal, cba, seasonStartYear } = params;
  const reasons: string[] = [];

  if (offseason.stage !== 'draft') {
    reasons.push('현재 드래프트가 진행 중이 아닙니다.');
    return { valid: false, reasons };
  }

  const userTeam = teams.find((t) => t.id === userTeamId);
  const partnerTeam = teams.find((t) => t.id === proposal.partnerTeamId);

  if (!userTeam || !partnerTeam) {
    reasons.push('유효하지 않은 구단입니다.');
    return { valid: false, reasons };
  }
  if (userTeam.id === partnerTeam.id) {
    reasons.push('동일 구단과는 트레이드할 수 없습니다.');
    return { valid: false, reasons };
  }

  const userTotalOut =
    proposal.userGivePickNumbers.length +
    proposal.userGiveFuturePicks.length +
    proposal.userGivePlayerIds.length;
  const partnerTotalOut =
    proposal.partnerGivePickNumbers.length +
    proposal.partnerGiveFuturePicks.length +
    proposal.partnerGivePlayerIds.length;

  if (userTotalOut === 0 || partnerTotalOut === 0) {
    reasons.push('양 구단 모두 최소 1개 이상의 자산(픽 또는 선수)을 포함해야 합니다.');
  }

  const currentPickNumber = offseason.currentPickIdx + 1;
  const slotMap = new Map(offseason.pickSlots.map((s) => [s.pickNumber, s]));
  const seenSlots = new Set<number>();

  const checkCurrentPick = (pickNum: number, expectedOwner: string, abbr: string) => {
    if (seenSlots.has(pickNum)) {
      reasons.push(`#${pickNum} 픽이 중복 선택되었습니다.`);
      return;
    }
    seenSlots.add(pickNum);
    if (pickNum < currentPickNumber) {
      reasons.push(`#${pickNum} 픽은 이미 지명이 완료되어 트레이드할 수 없습니다.`);
      return;
    }
    const slot = slotMap.get(pickNum);
    if (!slot || slot.ownerTeamId !== expectedOwner) {
      reasons.push(`${abbr} 구단은 현재 #${pickNum} 픽을 보유하고 있지 않습니다.`);
    }
  };

  for (const n of proposal.userGivePickNumbers) checkCurrentPick(n, userTeam.id, userTeam.abbr);
  for (const n of proposal.partnerGivePickNumbers) checkCurrentPick(n, partnerTeam.id, partnerTeam.abbr);

  // Per-team player & future pick CBA checks
  const sides = [
    {
      team: userTeam,
      other: partnerTeam,
      outPlayerIds: proposal.userGivePlayerIds,
      inPlayerIds: proposal.partnerGivePlayerIds,
      outFuturePicks: proposal.userGiveFuturePicks,
      inFuturePicks: proposal.partnerGiveFuturePicks,
    },
    {
      team: partnerTeam,
      other: userTeam,
      outPlayerIds: proposal.partnerGivePlayerIds,
      inPlayerIds: proposal.userGivePlayerIds,
      outFuturePicks: proposal.partnerGiveFuturePicks,
      inFuturePicks: proposal.userGiveFuturePicks,
    },
  ];

  for (const side of sides) {
    const { team, other } = side;
    const outPlayers = side.outPlayerIds
      .map((id) => team.players.find((p) => p.id === id))
      .filter((p): p is Player => Boolean(p));
    const inPlayers = side.inPlayerIds
      .map((id) => other.players.find((p) => p.id === id))
      .filter((p): p is Player => Boolean(p));

    if (outPlayers.length !== side.outPlayerIds.length) {
      reasons.push(`${team.abbr}: 선택된 선수가 로스터에 존재하지 않습니다.`);
    }

    const outStd = outPlayers.filter((p) => !p.isTwoWay);
    const inStd = inPlayers.filter((p) => !p.isTwoWay);
    const outSalary = outStd.reduce((a, p) => a + p.salary, 0);
    const inSalary = inStd.reduce((a, p) => a + p.salary, 0);

    if (outStd.length > 0 || inStd.length > 0) {
      const match = calcMaxIncomingSalary(team, outStd, inStd, cba);
      if (match.err) reasons.push(match.err);
      if (inSalary > match.maxIn && inSalary > 0) {
        reasons.push(
          `${team.abbr} 연봉 매칭 초과: 수령 ${formatMillions(inSalary)} > 허용 ${formatMillions(match.maxIn)}`
        );
      }

      const postPayroll = team.payroll - outSalary + inSalary;
      if (team.payroll < cba.firstApron && postPayroll > cba.firstApron && inSalary > Math.floor(outSalary * 1.1)) {
        reasons.push(`${team.abbr}: 비납세 확장 매칭으로 1st Apron(${formatMillions(cba.firstApron)})을 초과할 수 없습니다.`);
      }
      if (team.hardCap === '1st' && postPayroll > cba.firstApron && postPayroll > team.payroll) {
        reasons.push(`${team.abbr}: 1st Apron 하드캡(${formatMillions(cba.firstApron)}) 초과 불가`);
      }
      if (team.hardCap === '2nd' && postPayroll > cba.secondApron && postPayroll > team.payroll) {
        reasons.push(`${team.abbr}: 2nd Apron 하드캡(${formatMillions(cba.secondApron)}) 초과 불가`);
      }

      const curStd = team.players.filter((p) => !p.isTwoWay).length;
      const afterStd = curStd - outStd.length + inStd.length;
      if (afterStd > 15) reasons.push(`${team.abbr}: 표준 로스터 15명 초과 (${afterStd}명)`);
      if (afterStd < 10) reasons.push(`${team.abbr}: 최소 표준 로스터 10명 미달 (${afterStd}명)`);

      for (const pl of outPlayers) {
        if (pl.contract.toUpperCase().includes('NTC')) {
          const otherGp = (other.wins ?? 0) + (other.losses ?? 0);
          const strong =
            other.gm.direction.includes('Contender') &&
            (otherGp < 12 || (other.wins ?? 0) / Math.max(1, otherGp) >= 0.54);
          if (!strong) {
            reasons.push(`${pl.name} 선수가 노트레이드 조항(NTC)을 행사해 ${other.abbr} 이적을 거부했습니다.`);
          }
        }
      }
    }

    // Future pick ownership & Stepien Rule (strictly years > draftYear)
    for (const pk of side.outFuturePicks) {
      if (Number(pk.year) <= offseason.draftYear) {
        reasons.push(`${team.abbr}: 당해 연도(${offseason.draftYear}) 픽은 상단 드래프트 픽 슬롯에서 선택하세요.`);
        continue;
      }
      const bucket = pk.round === '1R' ? team.picks.firstRound : team.picks.secondRound;
      const desc = bucket[pk.year] ?? '';
      const owned = splitPickSegments(desc).filter(
        (s) => isOwnedPickSegment(s) && (pk.round === '2R' || !s.toLowerCase().includes('frozen'))
      );
      if (owned.length === 0) {
        reasons.push(`${team.abbr}: ${pk.year}년 ${pk.round} 픽은 보유 중이 아니거나 동결(Frozen) 상태입니다.`);
      }
    }

    const out1R = side.outFuturePicks.filter((pk) => pk.round === '1R');
    const out1RNonSwap = out1R.filter((pk) => !pk.isSwap);
    if (out1R.length > 0) {
      if (team.payroll >= cba.secondApron) {
        const forbidden7th = out1R.find((pk) => Number(pk.year) >= seasonStartYear + 7);
        if (forbidden7th) {
          reasons.push(`${team.abbr}: 2nd Apron 초과 팀은 ${forbidden7th.year}년 1R 픽을 트레이드할 수 없습니다.`);
        }
      }

      if (out1RNonSwap.length > 0) {
        const postHas1R: Record<number, boolean> = {};
        for (let y = offseason.draftYear + 1; y <= seasonStartYear + 7; y++) {
          const yr = String(y);
          const orig = team.picks.firstRound[yr];
          const outCount = out1RNonSwap.filter((pk) => pk.year === yr).length;
          const inCount = side.inFuturePicks.filter(
            (pk) => pk.round === '1R' && !pk.isSwap && pk.year === yr
          ).length;
          postHas1R[y] = Math.max(0, countOwnedPicksInSlot(orig) - outCount) + inCount > 0;
        }

        for (const pk of out1RNonSwap) {
          const y = Number(pk.year);
          if (!postHas1R[y]) {
            const prevEmpty = y - 1 >= offseason.draftYear + 1 && !postHas1R[y - 1];
            const nextEmpty = y + 1 <= seasonStartYear + 7 && !postHas1R[y + 1];
            if (prevEmpty || nextEmpty) {
              reasons.push(`${team.abbr}: 스텝이언 룰 위반 — ${y}년 미래 1R 송출 시 연속 2년 1R 공백 발생 (스왑 권리는 합법)`);
              break;
            }
          }
        }
      }
    }
  }

  // Phase 37-A: Trade Cash Considerations CBA checks ($8.495M cap & 2nd Apron send ban)
  const userCash = Math.max(0, Math.round(proposal.userSendCashUsd ?? 0));
  const partnerCash = Math.max(0, Math.round(proposal.partnerSendCashUsd ?? 0));
  if (userCash > 0 && partnerCash > 0) {
    reasons.push('양 구단이 동시에 현금을 상호 송출할 수 없습니다.');
  }
  if (userCash > 0) {
    const st = getTeamTradeCashStatus(userTeam, cba, true);
    if (!st.canSendCash && st.blockedReason) {
      reasons.push(`${userTeam.abbr}: ${st.blockedReason}`);
    } else if (userCash > st.remainingSend) {
      reasons.push(
        `${userTeam.abbr}: 연간 트레이드 현금 송출 잔여 한도(${formatMillions(st.remainingSend)})를 초과했습니다.`
      );
    }
    const recSt = getTeamTradeCashStatus(partnerTeam, cba, true);
    const partnerRemReceive = Math.max(0, recSt.limit - recSt.received);
    if (userCash > partnerRemReceive) {
      reasons.push(
        `${partnerTeam.abbr}: 연간 트레이드 현금 수령 한도(${formatMillions(partnerRemReceive)})를 초과합니다.`
      );
    }
  }
  if (partnerCash > 0) {
    const st = getTeamTradeCashStatus(partnerTeam, cba, true);
    if (!st.canSendCash && st.blockedReason) {
      reasons.push(`${partnerTeam.abbr}: ${st.blockedReason}`);
    } else if (partnerCash > st.remainingSend) {
      reasons.push(
        `${partnerTeam.abbr}: 연간 트레이드 현금 송출 잔여 한도(${formatMillions(st.remainingSend)})를 초과했습니다.`
      );
    }
    const recSt = getTeamTradeCashStatus(userTeam, cba, true);
    const userRemReceive = Math.max(0, recSt.limit - recSt.received);
    if (partnerCash > userRemReceive) {
      reasons.push(
        `${userTeam.abbr}: 연간 트레이드 현금 수령 한도(${formatMillions(userRemReceive)})를 초과합니다.`
      );
    }
  }

  return { valid: reasons.length === 0, reasons };
}

export interface DraftNightAIEval {
  accepted: boolean;
  partnerGivesValue: number;
  partnerReceivesValue: number;
  ratio: number;
  threshold: number;
  comment: string;
}

/**
 * Evaluates a Draft-Night Pick Trade from the AI partner GM's perspective.
 * Applies authentic Top-5 / Top-10 lottery scarcity premiums and GM team-direction stance.
 */
export function evaluateDraftNightTradeAI(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  proposal: DraftNightTradeProposal;
  seasonStartYear: number;
}): DraftNightAIEval {
  const { teams, userTeamId, proposal, seasonStartYear } = params;
  const userTeam = teams.find((t) => t.id === userTeamId)!;
  const partnerTeam = teams.find((t) => t.id === proposal.partnerTeamId)!;

  const dir = partnerTeam.gm.direction;
  const liveStance = getTeamLiveStance(partnerTeam, teams);
  const isRebuilder = liveStance === 'Seller' || dir.includes('Rebuilder') || dir.includes('Young');

  const slotMult = (pickNum: number) => {
    if (pickNum <= 14) return isRebuilder ? 1.07 : 0.98;
    if (pickNum <= 30) return isRebuilder ? 1.04 : 0.96;
    return 1.0;
  };

  const partnerGivesCurrent = proposal.partnerGivePickNumbers.reduce(
    (sum, n) => sum + Math.round(getDraftSlotTradeValue(n) * slotMult(n)),
    0
  );
  const partnerReceivesCurrent = proposal.userGivePickNumbers.reduce(
    (sum, n) => sum + Math.round(getDraftSlotTradeValue(n) * slotMult(n)),
    0
  );

  const partnerGivesFuture = proposal.partnerGiveFuturePicks.reduce(
    (sum, pk) =>
      sum +
      pickTradeValue(pk, dir, liveStance, seasonStartYear, {
        senderTeam: partnerTeam,
        receiverTeam: userTeam,
      }),
    0
  );
  const partnerReceivesFuture = proposal.userGiveFuturePicks.reduce(
    (sum, pk) =>
      sum +
      pickTradeValue(pk, dir, liveStance, seasonStartYear, {
        senderTeam: userTeam,
        receiverTeam: partnerTeam,
      }),
    0
  );

  const partnerOutPlayers = proposal.partnerGivePlayerIds
    .map((id) => partnerTeam.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  const partnerInPlayers = proposal.userGivePlayerIds
    .map((id) => userTeam.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const partnerGivesPlayers = partnerOutPlayers.reduce((sum, p) => sum + playerTradeValue(p, dir, liveStance), 0);
  const partnerReceivesPlayers = partnerInPlayers.reduce((sum, p) => sum + playerTradeValue(p, dir, liveStance), 0);

  // Phase 37-A: Cash considerations value ($1M ≈ 7.5 draft trade pts — meaningful sweetener in 2R/late-1R deals)
  const partnerReceivesCashVal = Math.round(((proposal.userSendCashUsd ?? 0) / 1_000_000) * 7.5);
  const partnerGivesCashVal = Math.round(((proposal.partnerSendCashUsd ?? 0) / 1_000_000) * 7.5);

  const partnerGivesValue =
    partnerGivesCurrent + partnerGivesFuture + partnerGivesPlayers + partnerGivesCashVal;
  const partnerReceivesValue =
    partnerReceivesCurrent + partnerReceivesFuture + partnerReceivesPlayers + partnerReceivesCashVal;

  const minGivePick =
    proposal.partnerGivePickNumbers.length > 0 ? Math.min(...proposal.partnerGivePickNumbers) : 99;
  const minReceivePick =
    proposal.userGivePickNumbers.length > 0 ? Math.min(...proposal.userGivePickNumbers) : 99;

  // Authentic Draft-Night Top-5 / Top-10 pick scarcity premium
  let threshold = 0.97;
  if (minGivePick <= 5) {
    threshold = minReceivePick <= 8 ? 1.06 : 1.12;
  } else if (minGivePick <= 10) {
    threshold = minReceivePick <= 14 ? 1.02 : 1.06;
  }
  if (partnerOutPlayers.some((p) => p.ovr >= 91 && p.age <= 31)) {
    threshold = Math.max(threshold, 1.28);
  }

  const ratio = partnerGivesValue > 0 ? partnerReceivesValue / partnerGivesValue : 1.5;
  const accepted = partnerGivesValue > 0 && ratio >= threshold;

  let comment: string;
  if (accepted) {
    comment = `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "드래프트 보드 기준 매우 합리적인 픽 가치 제안입니다. 지금 즉시 거래를 승인합니다!"`;
  } else if (minGivePick <= 5) {
    comment = `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "Top 5 최상위 로터리 지명권입니다. 확실한 프리미엄 픽 패키지를 보태주셔야 협상이 가능합니다."`;
  } else if (ratio >= threshold - 0.14) {
    comment = `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "거의 근접했습니다! 2라운드 픽이나 미래 지명권을 조금만 더 얹어 주시면 성사됩니다."`;
  } else {
    comment = `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "현재 패키지로는 우리 픽의 가치를 맞추기 어렵습니다."`;
  }

  return {
    accepted,
    partnerGivesValue,
    partnerReceivesValue,
    ratio,
    threshold,
    comment,
  };
}

/**
 * Generates 1..3 CBA-legal AI Trade-Up offers whenever the user goes ON THE CLOCK,
 * giving the user realistic Trade-Down choices right from the Draft War Room banner.
 */
export function generateAiTradeDownOffers(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  cba: CBAConfig;
  seasonStartYear: number;
}): DraftTradeOffer[] {
  const { teams, userTeamId, offseason, cba, seasonStartYear } = params;
  if (offseason.stage !== 'draft') return [];

  const curSlot = offseason.pickSlots[offseason.currentPickIdx];
  if (!curSlot || curSlot.ownerTeamId !== userTeamId) return [];

  const userPickNum = curSlot.pickNumber;
  const userPickVal = getDraftSlotTradeValue(userPickNum);
  const teamMap = new Map(teams.map((t) => [t.id, t]));

  // Look 2..12 picks ahead (same round preferred, or top of next round near #26..#30)
  const searchEnd = Math.min(offseason.pickSlots.length - 1, offseason.currentPickIdx + 12);
  const candidatePartners: { teamId: string; pickNumber: number }[] = [];
  const seenTeams = new Set<string>([userTeamId]);

  for (let i = offseason.currentPickIdx + 2; i <= searchEnd; i++) {
    const sl = offseason.pickSlots[i];
    if (!sl || seenTeams.has(sl.ownerTeamId)) continue;
    // Don't offer a 2R pick alone to move into the Top 14
    if (userPickNum <= 14 && sl.round === 2) continue;
    seenTeams.add(sl.ownerTeamId);
    candidatePartners.push({ teamId: sl.ownerTeamId, pickNumber: sl.pickNumber });
  }

  const offers: DraftTradeOffer[] = [];
  const topRemainingPos = offseason.availableProspects[0]?.pos ?? '유망주';

  const userTeam = teamMap.get(userTeamId);

  for (const cand of candidatePartners) {
    if (offers.length >= 3) break;
    const aiTeam = teamMap.get(cand.teamId);
    if (!aiTeam) continue;

    const baseOfferVal = getDraftSlotTradeValue(cand.pickNumber);
    let currentOfferVal = baseOfferVal;
    const extraPickNumbers: number[] = [];
    const extraFuturePicks: DraftFuturePickItem[] = [];

    // Collect AI's other unpicked current-year picks (later than cand.pickNumber)
    const otherCurrentPicks = offseason.pickSlots
      .filter(
        (s) =>
          s.pickNumber > cand.pickNumber &&
          s.ownerTeamId === aiTeam.id &&
          s.pickNumber > offseason.currentPickIdx + 1
      )
      .map((s) => s.pickNumber);

    for (const extraNum of otherCurrentPicks) {
      if (currentOfferVal >= userPickVal * 1.03) break;
      const v = getDraftSlotTradeValue(extraNum);
      if (currentOfferVal + v <= userPickVal * 1.24) {
        extraPickNumbers.push(extraNum);
        currentOfferVal += v;
      }
    }

    // Add future picks (strictly > draftYear) — Phase 27: 현실적인 보호 1R / 스왑 권리 우선 평가
    const futurePool = getFutureTradablePicksForDraftNight(aiTeam, offseason.draftYear);
    const future2Rs = futurePool.filter((p) => p.round === '2R');
    const future1Rs = futurePool.filter((p) => p.round === '1R');
    const aiStance = getTeamLiveStance(aiTeam, teams);

    const needed = userPickVal * 1.04 - currentOfferVal;
    if (needed >= 95 && future1Rs.length > 0) {
      const f1 = future1Rs[0];
      const f1Variants: DraftFuturePickItem[] = [
        { ...f1, isSwap: true },
        { ...f1, protection: 'lottery' },
        { ...f1, protection: 'top10' },
        { ...f1, protection: 'top4' },
        { ...f1, protection: 'unprotected' },
      ];
      let chosenVariant: { item: DraftFuturePickItem; val: number } | null = null;
      for (const v of f1Variants) {
        const val = pickTradeValue(v, aiTeam.gm.direction, aiStance, seasonStartYear, {
          senderTeam: aiTeam,
          receiverTeam: userTeam,
        });
        if (currentOfferVal + val <= userPickVal * 1.32) {
          const testCheck = validateDraftNightTrade({
            teams,
            userTeamId,
            offseason,
            proposal: {
              partnerTeamId: aiTeam.id,
              userGivePickNumbers: [userPickNum],
              partnerGivePickNumbers: [cand.pickNumber, ...extraPickNumbers],
              userGiveFuturePicks: [],
              partnerGiveFuturePicks: [v],
              userGivePlayerIds: [],
              partnerGivePlayerIds: [],
            },
            cba,
            seasonStartYear,
          });
          if (!testCheck.valid) continue;
          // Choose the lightest protection/swap that bridges the gap cleanly
          if (!chosenVariant || Math.abs(currentOfferVal + val - userPickVal * 1.06) < Math.abs(currentOfferVal + chosenVariant.val - userPickVal * 1.06)) {
            chosenVariant = { item: v, val };
          }
          if (currentOfferVal + val >= userPickVal * 1.02) break;
        }
      }
      if (chosenVariant) {
        extraFuturePicks.push(chosenVariant.item);
        currentOfferVal += chosenVariant.val;
      }
    }

    // Add a future 1R swap if still slightly short and another future 1R exists
    if (currentOfferVal < userPickVal * 1.0 && future1Rs.length >= 2) {
      const fSwap: DraftFuturePickItem = { ...future1Rs[1], isSwap: true };
      const swapVal = pickTradeValue(fSwap, aiTeam.gm.direction, aiStance, seasonStartYear, {
        senderTeam: aiTeam,
        receiverTeam: userTeam,
      });
      if (currentOfferVal + swapVal <= userPickVal * 1.28) {
        extraFuturePicks.push(fSwap);
        currentOfferVal += swapVal;
      }
    }

    for (const f2 of future2Rs) {
      if (currentOfferVal >= userPickVal * 1.03 || extraFuturePicks.length >= 2) break;
      const f2Val = pickTradeValue(f2, aiTeam.gm.direction, aiStance, seasonStartYear, {
        senderTeam: aiTeam,
        receiverTeam: userTeam,
      });
      extraFuturePicks.push(f2);
      currentOfferVal += f2Val;
    }

    // Must offer at least 1 extra sweetener on top of the lower pick & be within realistic value band
    if (extraPickNumbers.length === 0 && extraFuturePicks.length === 0) continue;
    const ratio = currentOfferVal / Math.max(1, userPickVal);
    if (ratio < 0.94) continue;

    // Guarantee CBA legality (e.g., Stepien Rule on any future 1R)
    const testProposal: DraftNightTradeProposal = {
      partnerTeamId: aiTeam.id,
      userGivePickNumbers: [userPickNum],
      partnerGivePickNumbers: [cand.pickNumber, ...extraPickNumbers],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: extraFuturePicks,
      userGivePlayerIds: [],
      partnerGivePlayerIds: [],
    };
    const check = validateDraftNightTrade({
      teams,
      userTeamId,
      offseason,
      proposal: testProposal,
      cba,
      seasonStartYear,
    });
    if (!check.valid) continue;

    const topProspect = offseason.availableProspects[0];
    const futureTag =
      extraFuturePicks.length > 0
        ? ` + ${extraFuturePicks.map((fp) => formatPickTransferLabel(fp)).join(' + ')}`
        : '';
    const pitch =
      userPickNum <= 10
        ? `"보드에 남아 있는 핵심 ${topRemainingPos} 타깃을 잡기 위해 #${userPickNum} 픽으로 올라가고 싶습니다. #${cand.pickNumber} 픽${futureTag} 조건을 제안합니다."`
        : userPickNum <= 30
          ? `"1라운드 #${userPickNum} 순번에서 꼭 데려오고 싶은 유망주가 있습니다. #${cand.pickNumber} 픽으로 내려가시면서 추가 미래 픽 자산을 확보해 보세요."`
          : `"2라운드 #${userPickNum} 순번에 노리는 숨은 원석이 남았습니다. #${cand.pickNumber} 픽과 추가 2R 자산을 드리겠습니다."`;
    const urgencyQuote = topProspect
      ? `"시계가 흐르고 있습니다! #${userPickNum}에 남아 있는 ${topProspect.name}(${topProspect.pos})을 잡기 위해 #${cand.pickNumber} 픽${futureTag} 패키지를 바로 올려드렸습니다. 협상실에서 보호 조건·현금도 조율 가능합니다."`
      : pitch;

    offers.push({
      id: `dto-${offseason.draftYear}-${userPickNum}-${aiTeam.id}`,
      pickNumber: userPickNum,
      proposingTeamId: aiTeam.id,
      proposingTeamAbbr: aiTeam.abbr,
      proposingGmName: aiTeam.gm.name,
      targetPickOffered: cand.pickNumber,
      extraPickNumbers,
      extraFuturePicks,
      extraPlayerIds: [],
      pitch,
      valueRatio: ratio,
      targetProspectName: topProspect?.name,
      targetProspectPos: topProspect?.pos ?? topRemainingPos,
      urgencyQuote,
    });
  }

  return offers;
}

function transferFutureDraftPick(src: Team, dst: Team, pk: DraftFuturePickItem, date: string): void {
  const srcBucket = pk.round === '1R' ? src.picks.firstRound : src.picks.secondRound;
  const dstBucket = pk.round === '1R' ? dst.picks.firstRound : dst.picks.secondRound;
  const yrNum = Number(pk.year);

  if (pk.round === '1R' && pk.isSwap) {
    const ob = createStructuredPickObligation({
      year: yrNum,
      round: '1R',
      originTeamId: src.id,
      recipientTeamId: dst.id,
      isSwap: true,
      date,
    });
    src.picks.obligations = [...(src.picks.obligations ?? []), ob];
    const curSrc = srcBucket[pk.year] ?? 'Own 1R';
    srcBucket[pk.year] = `${curSrc} (swap right to ${dst.abbr})`;
    dstBucket[pk.year] = dstBucket[pk.year]
      ? `${dstBucket[pk.year]} + ${src.abbr} 1R swap`
      : `${src.abbr} 1R swap`;
    return;
  }

  const prot: PickProtectionType = pk.round === '1R' ? (pk.protection ?? 'unprotected') : 'unprotected';
  const isProtected = prot !== 'unprotected';
  const protTag = isProtected ? ` (${PICK_PROTECTION_META[prot].shortLabel})` : '';

  if (pk.round === '1R' && yrNum >= 2027) {
    const ob = createStructuredPickObligation({
      year: yrNum,
      round: '1R',
      originTeamId: src.id,
      recipientTeamId: dst.id,
      protection: prot,
      isSwap: false,
      date,
    });
    src.picks.obligations = [...(src.picks.obligations ?? []), ob];
  }

  if (isProtected) {
    const removed = removeOneFuturePick(srcBucket[pk.year], dst.abbr);
    srcBucket[pk.year] = removed.startsWith(`To ${dst.abbr}`) ? `To ${dst.abbr}${protTag}` : removed;
  } else {
    srcBucket[pk.year] = removeOneFuturePick(srcBucket[pk.year], dst.abbr);
  }
  dstBucket[pk.year] = dstBucket[pk.year]
    ? `${dstBucket[pk.year]} + ${src.abbr} ${pk.round}${protTag}`
    : `${src.abbr} ${pk.round}${protTag}`;
}

/**
 * Atomically executes a validated Draft-Night trade:
 * - Updates OffseasonState.pickSlots & draftOrder
 * - Moves any included active players & future picks (including Phase 27 protected 1R & swap obligations) on Teams
 * - Logs LeagueTradeRecord & builds InboxMessage
 * - Refreshes activeTradeOffers if user is now On The Clock
 */
export function applyDraftNightTrade(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  proposal: DraftNightTradeProposal;
  cba: CBAConfig;
  date: string;
  season: string;
  seasonStartYear: number;
}): {
  teams: Team[];
  offseason: OffseasonState;
  record: LeagueTradeRecord;
  inboxMessage: InboxMessage;
} {
  const { userTeamId, proposal, cba, date, season, seasonStartYear } = params;
  const nextTeams = structuredClone(params.teams);
  const nextOff = structuredClone(params.offseason);

  const userTeam = nextTeams.find((t) => t.id === userTeamId)!;
  const partnerTeam = nextTeams.find((t) => t.id === proposal.partnerTeamId)!;

  // 1. Transfer current-year pick slots
  const slotMap = new Map(nextOff.pickSlots.map((s) => [s.pickNumber, s]));
  for (const n of proposal.userGivePickNumbers) {
    const sl = slotMap.get(n);
    if (sl) {
      sl.ownerTeamId = partnerTeam.id;
      sl.viaNote = `드래프트 당일 트레이드 (from ${userTeam.abbr})`;
    }
  }
  for (const n of proposal.partnerGivePickNumbers) {
    const sl = slotMap.get(n);
    if (sl) {
      sl.ownerTeamId = userTeam.id;
      sl.viaNote = `드래프트 당일 트레이드 (from ${partnerTeam.abbr})`;
    }
  }
  nextOff.draftOrder = nextOff.pickSlots.map((s) => s.ownerTeamId);
  nextOff.draftTradesCount = (nextOff.draftTradesCount ?? 0) + 1;

  // 2. Transfer any included players
  const userOutPlayers = proposal.userGivePlayerIds
    .map((id) => userTeam.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p))
    .map((p) => structuredClone(p));
  const partnerOutPlayers = proposal.partnerGivePlayerIds
    .map((id) => partnerTeam.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p))
    .map((p) => structuredClone(p));

  const userOutSet = new Set(proposal.userGivePlayerIds);
  const partnerOutSet = new Set(proposal.partnerGivePlayerIds);

  userTeam.players = userTeam.players.filter((p) => !userOutSet.has(p.id));
  partnerTeam.players = partnerTeam.players.filter((p) => !partnerOutSet.has(p.id));
  if (userTeam.starterIds) userTeam.starterIds = userTeam.starterIds.filter((id) => !userOutSet.has(id));
  if (partnerTeam.starterIds) partnerTeam.starterIds = partnerTeam.starterIds.filter((id) => !partnerOutSet.has(id));

  const baseRec = createInitialLeagueRecordsState();
  for (const p of partnerOutPlayers) {
    p.jerseyNumber = assignJerseyNumberForTeam({
      player: p,
      teamId: userTeam.id,
      existingRoster: userTeam.players,
      leagueRecords: baseRec,
    }).jerseyNumber;
    userTeam.players.push(p);
  }
  for (const p of userOutPlayers) {
    p.jerseyNumber = assignJerseyNumberForTeam({
      player: p,
      teamId: partnerTeam.id,
      existingRoster: partnerTeam.players,
      leagueRecords: baseRec,
    }).jerseyNumber;
    partnerTeam.players.push(p);
  }

  userTeam.payroll =
    userTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + (userTeam.deadCap ?? 0);
  partnerTeam.payroll =
    partnerTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + (partnerTeam.deadCap ?? 0);
  userTeam.teamOvr = computeTeamOvr(userTeam.players);
  partnerTeam.teamOvr = computeTeamOvr(partnerTeam.players);

  // 3. Transfer any included future picks (with Phase 27 protection/swap StructuredPickObligation registration)
  for (const pk of proposal.userGiveFuturePicks) {
    transferFutureDraftPick(userTeam, partnerTeam, pk, date);
  }
  for (const pk of proposal.partnerGiveFuturePicks) {
    transferFutureDraftPick(partnerTeam, userTeam, pk, date);
  }

  // 3b. Phase 37-A: Apply Trade Cash Considerations
  const userSendCash = Math.max(0, Math.round(proposal.userSendCashUsd ?? 0));
  const partnerSendCash = Math.max(0, Math.round(proposal.partnerSendCashUsd ?? 0));
  if (userSendCash > 0) {
    userTeam.tradeCashSent = (userTeam.tradeCashSent ?? 0) + userSendCash;
    partnerTeam.tradeCashReceived = (partnerTeam.tradeCashReceived ?? 0) + userSendCash;
  }
  if (partnerSendCash > 0) {
    partnerTeam.tradeCashSent = (partnerTeam.tradeCashSent ?? 0) + partnerSendCash;
    userTeam.tradeCashReceived = (userTeam.tradeCashReceived ?? 0) + partnerSendCash;
  }

  // 4. Refresh activeTradeOffers according to new On-The-Clock owner
  const nowOnClock = nextOff.pickSlots[nextOff.currentPickIdx]?.ownerTeamId;
  if (nowOnClock === userTeamId) {
    // Only generate fresh trade-down offers if user didn't just trade UP onto this exact pick (avoid immediate spam)
    const tradedUpOntoClock = proposal.partnerGivePickNumbers.includes(nextOff.currentPickIdx + 1);
    nextOff.activeTradeOffers = tradedUpOntoClock
      ? []
      : generateAiTradeDownOffers({ teams: nextTeams, userTeamId, offseason: nextOff, cba, seasonStartYear });
  } else {
    nextOff.activeTradeOffers = [];
  }

  const formatSlotChip = (n: number) => `${nextOff.draftYear} ${n <= 30 ? '1R' : '2R'} #${n}`;

  const userRecPicks = [
    ...proposal.partnerGivePickNumbers.map(formatSlotChip),
    ...proposal.partnerGiveFuturePicks.map(
      (pk) => `${formatPickTransferLabel(pk)} (from ${partnerTeam.abbr})`
    ),
  ];
  const partnerRecPicks = [
    ...proposal.userGivePickNumbers.map(formatSlotChip),
    ...proposal.userGiveFuturePicks.map(
      (pk) => `${formatPickTransferLabel(pk)} (from ${userTeam.abbr})`
    ),
  ];

  const summary: LeagueTradeTeamSummary[] = [
    {
      teamId: userTeam.id,
      receivedPlayers: partnerOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr})`),
      receivedPicks: userRecPicks,
      receivedCash: partnerSendCash > 0 ? partnerSendCash : undefined,
      sentCash: userSendCash > 0 ? userSendCash : undefined,
    },
    {
      teamId: partnerTeam.id,
      receivedPlayers: userOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr})`),
      receivedPicks: partnerRecPicks,
      receivedCash: userSendCash > 0 ? userSendCash : undefined,
      sentCash: partnerSendCash > 0 ? partnerSendCash : undefined,
    },
  ];

  const highestUserRec =
    proposal.partnerGivePickNumbers.length > 0 ? Math.min(...proposal.partnerGivePickNumbers) : 99;
  const highestUserGive =
    proposal.userGivePickNumbers.length > 0 ? Math.min(...proposal.userGivePickNumbers) : 99;
  const moveLabel =
    highestUserRec < highestUserGive
      ? `${userTeam.abbr} #${highestUserRec} 픽 트레이드 업 성사`
      : highestUserGive < highestUserRec
        ? `${userTeam.abbr} #${highestUserGive} 픽 트레이드 다운 성사`
        : `${userTeam.abbr} ↔ ${partnerTeam.abbr} 드래프트 당일 트레이드`;

  const record: LeagueTradeRecord = {
    id: `dtr-${date}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date,
    season,
    isMultiTeam: false,
    isAiGenerated: false,
    teams: [userTeam.id, partnerTeam.id],
    headline: `[드래프트 당일] ${moveLabel}`,
    summary,
  };

  const inboxMessage: InboxMessage = {
    id: `msg-dtr-${record.id}`,
    date,
    category: 'scouting',
    senderName: 'NBA 드래프트 사무국',
    senderRole: 'Draft Night Trade Call',
    subject: `[드래프트 당일 트레이드 확정] ${moveLabel}`,
    body:
      `NBA 사무국이 ${userTeam.name}와 ${partnerTeam.name} 간의 드래프트 당일 픽 트레이드를 공식 승인했습니다.\n\n` +
      `▶ ${userTeam.abbr} 수령:\n  • ${[...summary[0].receivedPicks, ...summary[0].receivedPlayers].join('\n  • ') || '없음'}\n\n` +
      `▶ ${partnerTeam.abbr} 수령:\n  • ${[...summary[1].receivedPicks, ...summary[1].receivedPlayers].join('\n  • ') || '없음'}`,
    read: false,
    requiresAction: false,
    quickLinkTab: 'draft',
    quickLinkLabel: '드래프트 워룸으로 돌아가기',
  };

  const tickerEntry: DraftNightTradeTickerEntry = {
    id: record.id,
    pickNumber: Math.min(highestUserRec, highestUserGive, nextOff.currentPickIdx + 1),
    headline: moveLabel,
    fromTeamId: partnerTeam.id,
    fromTeamAbbr: partnerTeam.abbr,
    toTeamId: userTeam.id,
    toTeamAbbr: userTeam.abbr,
    details: `${userTeam.abbr} 수령: ${[...userRecPicks, ...partnerOutPlayers.map((p) => p.name)].join(' + ') || '없음'} ↔ ${partnerTeam.abbr} 수령: ${[...partnerRecPicks, ...userOutPlayers.map((p) => p.name)].join(' + ') || '없음'}`,
    isAiOnly: false,
  };
  nextOff.draftNightTrades = [tickerEntry, ...(nextOff.draftNightTrades ?? [])].slice(0, 12);

  return { teams: nextTeams, offseason: nextOff, record, inboxMessage };
}

// ============================================================================
// Phase 27 · 드래프트 나이트 실시간 워룸: 티어 절벽 레이더 · 보호 조건 역제안 · 트레이드업 탐색기
// ============================================================================

export interface DraftTierCliffReport {
  tier1Remaining: number; // Big Board Rank 1..5 (프랜차이즈급)
  tier2Remaining: number; // Big Board Rank 6..14 (로터리 주전급)
  tier3Remaining: number; // Big Board Rank 15..30 (1R 즉시전력)
  activeTierLabel: string;
  cliffTone: 'red' | 'amber' | 'sky' | 'muted';
  cliffWarning: string;
  topAvailable: {
    id: string;
    rank: number;
    name: string;
    pos: string;
    age: number;
    tierTag: string;
    potentialLabel: string;
  }[];
}

/**
 * 공개 빅보드 랭크(rank) 기준으로 현재 남은 유망주 티어 분포와 티어 절벽 경고를 계산한다.
 * (히든 진짜 잠재력/정확한 OVR은 절대 노출하지 않음)
 */
export function analyzeDraftTierCliff(availableProspects: DraftProspect[]): DraftTierCliffReport {
  const sorted = [...availableProspects].sort((a, b) => a.rank - b.rank);
  const tier1Remaining = sorted.filter((p) => p.rank <= 5).length;
  const tier2Remaining = sorted.filter((p) => p.rank >= 6 && p.rank <= 14).length;
  const tier3Remaining = sorted.filter((p) => p.rank >= 15 && p.rank <= 30).length;

  let activeTierLabel = '티어 4 · 2R 원석 구간';
  let cliffTone: DraftTierCliffReport['cliffTone'] = 'muted';
  let cliffWarning = '2라운드 잠재력·즉시전력 롤플레이어 탐색 구간';

  if (tier1Remaining > 0) {
    activeTierLabel = `티어 1 · 프랜차이즈 코어 (잔여 ${tier1Remaining}명)`;
    if (tier1Remaining <= 2) {
      cliffTone = 'red';
      cliffWarning = `⚠️ 티어 1 마감 임박! 프랜차이즈급 유망주 단 ${tier1Remaining}명 남음 — 트레이드업 골든타임`;
    } else {
      cliffTone = 'amber';
      cliffWarning = `최상위 티어 1 유망주 ${tier1Remaining}명 대기 중`;
    }
  } else if (tier2Remaining > 0) {
    activeTierLabel = `티어 2 · 로터리 주전급 (잔여 ${tier2Remaining}명)`;
    if (tier2Remaining <= 2) {
      cliffTone = 'red';
      cliffWarning = `⚡ 로터리 티어 2 절벽 직전! 핵심 주전급 ${tier2Remaining}명 남음`;
    } else {
      cliffTone = 'sky';
      cliffWarning = `로터리 티어 2 유망주 ${tier2Remaining}명 가용`;
    }
  } else if (tier3Remaining > 0) {
    activeTierLabel = `티어 3 · 1R 로테이션급 (잔여 ${tier3Remaining}명)`;
    cliffTone = tier3Remaining <= 3 ? 'amber' : 'sky';
    cliffWarning =
      tier3Remaining <= 3
        ? `1라운드 티어 3 마감 임박 (${tier3Remaining}명 남음)`
        : `1라운드 즉시전력 유망주 ${tier3Remaining}명 가용`;
  }

  const topAvailable = sorted.slice(0, 4).map((p) => ({
    id: p.id,
    rank: p.rank,
    name: p.name,
    pos: p.pos,
    age: p.age,
    tierTag: p.rank <= 5 ? '티어 1' : p.rank <= 14 ? '티어 2' : p.rank <= 30 ? '티어 3' : '티어 4',
    potentialLabel: p.potentialLabel,
  }));

  return {
    tier1Remaining,
    tier2Remaining,
    tier3Remaining,
    activeTierLabel,
    cliffTone,
    cliffWarning,
    topAvailable,
  };
}

export interface DraftTradeDownCounterResult {
  improved: boolean;
  offer: DraftTradeOffer;
  summary: string;
  gmQuote: string;
}

/**
 * 사용자가 AI 트레이드다운 오퍼에서 [🛡️ 보호 조건 역제안]을 요청했을 때,
 * AI가 추가로 양보할 수 있는 조건(1R 보호 완화: 로터리→Top-10→Top-4→비보호, 또는 1R 스왑/2R 추가)을 산출한다.
 */
export function generateDraftTradeDownCounterOffer(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  offer: DraftTradeOffer;
  cba: CBAConfig;
  seasonStartYear: number;
}): DraftTradeDownCounterResult {
  const { teams, userTeamId, offseason, offer, cba, seasonStartYear } = params;
  const aiTeam = teams.find((t) => t.id === offer.proposingTeamId);
  const userTeam = teams.find((t) => t.id === userTeamId);
  if (!aiTeam || !userTeam) {
    return {
      improved: false,
      offer,
      summary: '상대 구단 정보를 찾을 수 없습니다.',
      gmQuote: '협상 대상을 찾을 수 없습니다.',
    };
  }

  const userPickVal = getDraftSlotTradeValue(offer.pickNumber);
  const aiStance = getTeamLiveStance(aiTeam, teams);
  const maxAiConcedeVal = userPickVal * 1.26;

  const evalOfferValue = (futurePicks: DraftFuturePickItem[], extraNums: number[]) =>
    getDraftSlotTradeValue(offer.targetPickOffered) +
    extraNums.reduce((s, n) => s + getDraftSlotTradeValue(n), 0) +
    futurePicks.reduce(
      (s, fp) =>
        s +
        pickTradeValue(fp, aiTeam.gm.direction, aiStance, seasonStartYear, {
          senderTeam: aiTeam,
          receiverTeam: userTeam,
        }),
      0
    );

  const tryCandidate = (
    nextFuture: DraftFuturePickItem[],
    nextExtraNums: number[],
    changeDesc: string
  ): DraftTradeDownCounterResult | null => {
    const nextVal = evalOfferValue(nextFuture, nextExtraNums);
    const prevVal = evalOfferValue(offer.extraFuturePicks, offer.extraPickNumbers);
    if (nextVal <= prevVal + 8 || nextVal > maxAiConcedeVal) return null;

    const testProp: DraftNightTradeProposal = {
      partnerTeamId: aiTeam.id,
      userGivePickNumbers: [offer.pickNumber],
      partnerGivePickNumbers: [offer.targetPickOffered, ...nextExtraNums],
      userGiveFuturePicks: [],
      partnerGiveFuturePicks: nextFuture,
      userGivePlayerIds: [],
      partnerGivePlayerIds: offer.extraPlayerIds,
    };
    const valid = validateDraftNightTrade({
      teams,
      userTeamId,
      offseason,
      proposal: testProp,
      cba,
      seasonStartYear,
    });
    if (!valid.valid) return null;

    const nextRatio = nextVal / Math.max(1, userPickVal);
    const nextOffer: DraftTradeOffer = {
      ...offer,
      extraPickNumbers: nextExtraNums,
      extraFuturePicks: nextFuture,
      valueRatio: nextRatio,
      countered: true,
      pitch: `GM ${aiTeam.gm.name}: "좋습니다. 역제안을 수용해 [${changeDesc}] 조건으로 상향하겠습니다. 이 조건이 저희 최종 한도입니다!"`,
    };
    return {
      improved: true,
      offer: nextOffer,
      summary: changeDesc,
      gmQuote: nextOffer.pitch,
    };
  };

  // 1) 기존 미래 1R 보호 조건 완화 (스왑 → 로터리 → Top-10 → Top-4 → 비보호)
  const loosenOrder: { protection?: PickProtectionType; isSwap?: boolean }[] = [
    { protection: 'lottery' },
    { protection: 'top10' },
    { protection: 'top4' },
    { protection: 'unprotected' },
  ];
  for (let i = 0; i < offer.extraFuturePicks.length; i++) {
    const fp = offer.extraFuturePicks[i];
    if (fp.round !== '1R') continue;
    const curStep = fp.isSwap
      ? -1
      : fp.protection === 'lottery'
        ? 0
        : fp.protection === 'top10'
          ? 1
          : fp.protection === 'top4'
            ? 2
            : 3;
    for (let nextStep = curStep + 1; nextStep < loosenOrder.length; nextStep++) {
      const targetTerm = loosenOrder[nextStep];
      const nextFuture = offer.extraFuturePicks.map((item, idx) =>
        idx === i
          ? { ...item, protection: targetTerm.protection, isSwap: false }
          : item
      );
      const label = `${formatPickTransferLabel(fp)} → ${formatPickTransferLabel(nextFuture[i])} 완화`;
      const res = tryCandidate(nextFuture, offer.extraPickNumbers, label);
      if (res) return res;
    }
  }

  // 2) 미사용 미래 2R 픽 또는 미래 1R 스왑 권리 추가 요청
  const usedKeys = new Set(offer.extraFuturePicks.map((fp) => `${fp.year}-${fp.round}`));
  const availFuture = getFutureTradablePicksForDraftNight(aiTeam, offseason.draftYear).filter(
    (fp) => !usedKeys.has(`${fp.year}-${fp.round}`)
  );
  const avail2R = availFuture.find((fp) => fp.round === '2R');
  if (avail2R) {
    const nextFuture = [...offer.extraFuturePicks, avail2R];
    const res = tryCandidate(nextFuture, offer.extraPickNumbers, `${avail2R.year} 2R 픽 추가`);
    if (res) return res;
  }
  const avail1R = availFuture.find((fp) => fp.round === '1R');
  if (avail1R) {
    const swapPick: DraftFuturePickItem = { ...avail1R, isSwap: true };
    const nextFuture = [...offer.extraFuturePicks, swapPick];
    const res = tryCandidate(nextFuture, offer.extraPickNumbers, `${formatPickTransferLabel(swapPick)} 추가`);
    if (res) return res;
  }

  return {
    improved: false,
    offer: { ...offer, countered: true },
    summary: 'AI 단장 최종 한도 도달',
    gmQuote: `GM ${aiTeam.gm.name} (${aiTeam.abbr}): "이미 최선의 패키지를 드렸습니다. 여기서 더 픽 보호를 풀거나 자산을 얹기는 어렵습니다."`,
  };
}

export interface DraftModalCounterResult {
  found: boolean;
  proposal?: DraftNightTradeProposal;
  addedLabels: string[];
  gmQuote: string;
}

/**
 * DraftTradeModal에서 AI가 거절한 픽 트레이드업/다운 제안에 대해,
 * 가치 간극을 채울 최소 보호 픽/스왑 추가 역제안을 산출한다.
 */
export function generateDraftModalCounterOffer(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  proposal: DraftNightTradeProposal;
  cba: CBAConfig;
  seasonStartYear: number;
}): DraftModalCounterResult {
  const { teams, userTeamId, offseason, proposal, cba, seasonStartYear } = params;
  const userTeam = teams.find((t) => t.id === userTeamId);
  const partnerTeam = teams.find((t) => t.id === proposal.partnerTeamId);
  if (!userTeam || !partnerTeam) {
    return { found: false, addedLabels: [], gmQuote: '협상 구단 정보를 찾을 수 없습니다.' };
  }

  const baseValid = validateDraftNightTrade({ teams, userTeamId, offseason, proposal, cba, seasonStartYear });
  if (!baseValid.valid) {
    return { found: false, addedLabels: [], gmQuote: baseValid.reasons[0] ?? '먼저 CBA 규정을 충족해야 합니다.' };
  }

  const baseEval = evaluateDraftNightTradeAI({ teams, userTeamId, offseason, proposal, seasonStartYear });
  if (baseEval.accepted) {
    return {
      found: true,
      proposal,
      addedLabels: [],
      gmQuote: `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "현재 조건 그대로 바로 승인 가능합니다!"`,
    };
  }

  const usedFutureKeys = new Set(proposal.userGiveFuturePicks.map((fp) => `${fp.year}-${fp.round}`));
  const usedCurrentNums = new Set(proposal.userGivePickNumbers);
  const curPickNum = offseason.currentPickIdx + 1;

  const availUserCurrent = offseason.pickSlots
    .filter((s) => s.ownerTeamId === userTeamId && s.pickNumber >= curPickNum && !usedCurrentNums.has(s.pickNumber))
    .sort((a, b) => b.pickNumber - a.pickNumber); // cheapest (latest) first
  const availFuture = getFutureTradablePicksForDraftNight(userTeam, offseason.draftYear).filter(
    (fp) => !usedFutureKeys.has(`${fp.year}-${fp.round}`)
  );
  const avail2R = availFuture.filter((p) => p.round === '2R');
  const avail1R = availFuture.filter((p) => p.round === '1R');

  const candidates: { addCurr: number[]; addFut: DraftFuturePickItem[] }[] = [];
  if (availUserCurrent[0] && availUserCurrent[0].round === 2) {
    candidates.push({ addCurr: [availUserCurrent[0].pickNumber], addFut: [] });
  }
  if (avail2R[0]) candidates.push({ addCurr: [], addFut: [avail2R[0]] });
  if (avail2R[0] && avail2R[1]) candidates.push({ addCurr: [], addFut: [avail2R[0], avail2R[1]] });
  for (const r1 of avail1R.slice(0, 2)) {
    candidates.push({ addCurr: [], addFut: [{ ...r1, isSwap: true }] });
    candidates.push({ addCurr: [], addFut: [{ ...r1, protection: 'lottery' }] });
    candidates.push({ addCurr: [], addFut: [{ ...r1, protection: 'top10' }] });
    candidates.push({ addCurr: [], addFut: [{ ...r1, protection: 'top4' }] });
    candidates.push({ addCurr: [], addFut: [{ ...r1, protection: 'unprotected' }] });
  }
  if (avail1R[0] && avail2R[0]) {
    candidates.push({ addCurr: [], addFut: [{ ...avail1R[0], protection: 'top10' }, avail2R[0]] });
    candidates.push({ addCurr: [], addFut: [{ ...avail1R[0], protection: 'unprotected' }, avail2R[0]] });
  }
  if (avail1R[0] && avail1R[1]) {
    candidates.push({
      addCurr: [],
      addFut: [{ ...avail1R[0], protection: 'top10' }, { ...avail1R[1], isSwap: true }],
    });
    candidates.push({
      addCurr: [],
      addFut: [{ ...avail1R[0], protection: 'unprotected' }, { ...avail1R[1], isSwap: true }],
    });
  }

  for (const cand of candidates) {
    const nextProp: DraftNightTradeProposal = {
      ...proposal,
      userGivePickNumbers: [...proposal.userGivePickNumbers, ...cand.addCurr].sort((a, b) => a - b),
      userGiveFuturePicks: [...proposal.userGiveFuturePicks, ...cand.addFut],
    };
    const v = validateDraftNightTrade({ teams, userTeamId, offseason, proposal: nextProp, cba, seasonStartYear });
    if (!v.valid) continue;
    const ev = evaluateDraftNightTradeAI({ teams, userTeamId, offseason, proposal: nextProp, seasonStartYear });
    if (ev.accepted) {
      const addedLabels = [
        ...cand.addCurr.map((n) => `${offseason.draftYear} ${n <= 30 ? '1R' : '2R'} #${n}`),
        ...cand.addFut.map((fp) => formatPickTransferLabel(fp)),
      ];
      return {
        found: true,
        proposal: nextProp,
        addedLabels,
        gmQuote: `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "[${addedLabels.join(' + ')}] 조건만 얹어 주시면 드래프트 픽 트레이드를 바로 승인하겠습니다."`,
      };
    }
  }

  return {
    found: false,
    addedLabels: [],
    gmQuote: `GM ${partnerTeam.gm.name} (${partnerTeam.abbr}): "픽 추가만으로는 순번 차이를 메우기 어렵습니다. 상위 당해 픽이나 로테이션 선수를 포함해 주세요."`,
  };
}

export interface DraftTradeUpPackage {
  id: string;
  targetPickNumber: number;
  partnerTeamId: string;
  partnerTeamAbbr: string;
  partnerGmName: string;
  proposal: DraftNightTradeProposal;
  userGiveLabels: string[];
  partnerGiveLabels: string[];
  approvalPct: number;
  thresholdPct: number;
  hasProtectedOrSwap: boolean;
  userCostScore: number;
}

/**
 * 현재 온더클락(또는 지정 순번) 타 구단 픽으로 즉시 트레이드업할 수 있는
 * CBA·Stepien·AI 승인 통과 패키지(보호 1R·스왑·당해 픽 조합) 1~5건을 자동 탐색한다.
 */
export function findDraftTradeUpPackages(params: {
  teams: Team[];
  userTeamId: string;
  offseason: OffseasonState;
  targetPickNumber: number;
  cba: CBAConfig;
  seasonStartYear: number;
  maxResults?: number;
}): DraftTradeUpPackage[] {
  const { teams, userTeamId, offseason, targetPickNumber, cba, seasonStartYear, maxResults = 4 } = params;
  if (offseason.stage !== 'draft') return [];

  const targetSlot = offseason.pickSlots.find((s) => s.pickNumber === targetPickNumber);
  if (!targetSlot || targetSlot.ownerTeamId === userTeamId) return [];
  if (targetPickNumber < offseason.currentPickIdx + 1) return [];

  const userTeam = teams.find((t) => t.id === userTeamId);
  const partnerTeam = teams.find((t) => t.id === targetSlot.ownerTeamId);
  if (!userTeam || !partnerTeam) return [];

  const curPickNum = offseason.currentPickIdx + 1;
  const userSlots = offseason.pickSlots
    .filter((s) => s.ownerTeamId === userTeamId && s.pickNumber > targetPickNumber && s.pickNumber >= curPickNum)
    .sort((a, b) => a.pickNumber - b.pickNumber);

  const userFuture = getFutureTradablePicksForDraftNight(userTeam, offseason.draftYear);
  const f1s = userFuture.filter((p) => p.round === '1R');
  const f2s = userFuture.filter((p) => p.round === '2R');

  const baseCurrentCombos: number[][] = [];
  if (userSlots[0]) baseCurrentCombos.push([userSlots[0].pickNumber]);
  if (userSlots[0] && userSlots[1]) baseCurrentCombos.push([userSlots[0].pickNumber, userSlots[1].pickNumber]);
  if (userSlots[1]) baseCurrentCombos.push([userSlots[1].pickNumber]);
  if (baseCurrentCombos.length === 0) baseCurrentCombos.push([]);

  const futureSweeteners: DraftFuturePickItem[][] = [[]];
  if (f2s[0]) futureSweeteners.push([f2s[0]]);
  if (f2s[0] && f2s[1]) futureSweeteners.push([f2s[0], f2s[1]]);
  for (const r1 of f1s.slice(0, 2)) {
    futureSweeteners.push([{ ...r1, isSwap: true }]);
    futureSweeteners.push([{ ...r1, protection: 'lottery' }]);
    futureSweeteners.push([{ ...r1, protection: 'top10' }]);
    futureSweeteners.push([{ ...r1, protection: 'top4' }]);
    futureSweeteners.push([{ ...r1, protection: 'unprotected' }]);
  }
  if (f1s[0] && f2s[0]) {
    futureSweeteners.push([{ ...f1s[0], protection: 'top10' }, f2s[0]]);
    futureSweeteners.push([{ ...f1s[0], protection: 'top4' }, f2s[0]]);
    futureSweeteners.push([{ ...f1s[0], protection: 'unprotected' }, f2s[0]]);
  }
  if (f1s[0] && f1s[1]) {
    futureSweeteners.push([{ ...f1s[0], protection: 'top10' }, { ...f1s[1], isSwap: true }]);
    futureSweeteners.push([{ ...f1s[0], protection: 'top4' }, { ...f1s[1], isSwap: true }]);
    futureSweeteners.push([{ ...f1s[0], protection: 'unprotected' }, { ...f1s[1], isSwap: true }]);
  }
  if (f1s[0] && f1s[2]) {
    futureSweeteners.push([{ ...f1s[0], protection: 'top4' }, { ...f1s[2], protection: 'top10' }]);
    futureSweeteners.push([{ ...f1s[0], protection: 'unprotected' }, { ...f1s[2], protection: 'unprotected' }]);
  }

  const results: DraftTradeUpPackage[] = [];
  const seen = new Set<string>();

  for (const curGive of baseCurrentCombos) {
    for (const futGive of futureSweeteners) {
      if (curGive.length === 0 && futGive.length === 0) continue;
      const sig = `${curGive.join(',')}__${futGive
        .map((f) => `${f.year}-${f.round}-${f.protection ?? ''}-${f.isSwap ? 'S' : ''}`)
        .join(',')}`;
      if (seen.has(sig)) continue;

      const proposal: DraftNightTradeProposal = {
        partnerTeamId: partnerTeam.id,
        userGivePickNumbers: curGive,
        partnerGivePickNumbers: [targetPickNumber],
        userGiveFuturePicks: futGive,
        partnerGiveFuturePicks: [],
        userGivePlayerIds: [],
        partnerGivePlayerIds: [],
      };
      const valid = validateDraftNightTrade({ teams, userTeamId, offseason, proposal, cba, seasonStartYear });
      if (!valid.valid) continue;

      const ev = evaluateDraftNightTradeAI({ teams, userTeamId, offseason, proposal, seasonStartYear });
      if (!ev.accepted) continue;

      seen.add(sig);
      const userGiveLabels = [
        ...curGive.map((n) => `${offseason.draftYear} ${n <= 30 ? '1R' : '2R'} #${n}`),
        ...futGive.map((f) => formatPickTransferLabel(f)),
      ];
      const partnerGiveLabels = [
        `${offseason.draftYear} ${targetPickNumber <= 30 ? '1R' : '2R'} #${targetPickNumber}`,
      ];
      const hasProtectedOrSwap = futGive.some(
        (f) => Boolean(f.isSwap) || (Boolean(f.protection) && f.protection !== 'unprotected')
      );
      results.push({
        id: `dtu-${targetPickNumber}-${results.length}-${sig.slice(0, 16)}`,
        targetPickNumber,
        partnerTeamId: partnerTeam.id,
        partnerTeamAbbr: partnerTeam.abbr,
        partnerGmName: partnerTeam.gm.name,
        proposal,
        userGiveLabels,
        partnerGiveLabels,
        approvalPct: Math.round(ev.ratio * 100),
        thresholdPct: Math.round(ev.threshold * 100),
        hasProtectedOrSwap,
        userCostScore: ev.partnerReceivesValue,
      });
    }
  }

  return results
    .sort((a, b) => a.userCostScore - b.userCostScore || Number(b.hasProtectedOrSwap) - Number(a.hasProtectedOrSwap))
    .slice(0, maxResults);
}

// ============================================================================
// Phase 28 · 드래프트 나이트 AI-to-AI 실시간 픽 트레이드업 엔진
// ============================================================================

export interface AiToAiDraftTradeResult {
  traded: boolean;
  teams: Team[];
  offseason: OffseasonState;
  record?: LeagueTradeRecord;
  logMessage?: string;
  tickerEntry?: DraftNightTradeTickerEntry;
  buyerTeam?: Team;
  sellerTeam?: Team;
  buyerReceives?: string[];
  sellerReceives?: string[];
  targetHint?: string;
}

/**
 * AI 구단이 온더클락 상태일 때(1R #2~#26), 뒤 순번의 다른 AI 구단이
 * 티어 절벽 유망주 선점을 위해 CBA/Stepien 합법 픽 패키지(당해 하위 픽 + 미래 보호 1R/스왑/2R)로
 * 실시간 트레이드업을 단행한다. 사용자 구단(userTeamId)의 픽과 로스터는 절대 건드리지 않는다.
 */
export function maybeRunAiToAiDraftTrade(params: {
  teams: Team[];
  userTeamId: string | null;
  offseason: OffseasonState;
  cba: CBAConfig;
  date: string;
  season: string;
  seasonStartYear: number;
  forceChance?: number;
}): AiToAiDraftTradeResult {
  const { teams, userTeamId, offseason, cba, date, season, seasonStartYear, forceChance } = params;
  if (offseason.stage !== 'draft') {
    return { traded: false, teams, offseason };
  }

  const pickIdx = offseason.currentPickIdx;
  const pickNumber = pickIdx + 1;
  if (pickNumber < 2 || pickNumber > 26) {
    return { traded: false, teams, offseason };
  }

  const curSlot = offseason.pickSlots[pickIdx];
  if (!curSlot || curSlot.ownerTeamId === userTeamId) {
    return { traded: false, teams, offseason };
  }

  // 동일 픽에서 연속 트레이드 핑퐁 방지
  if (curSlot.viaNote?.includes('당일 트레이드')) {
    return { traded: false, teams, offseason };
  }

  // 드래프트 당일 AI-to-AI 트레이드 현실적 상한 (최대 4건)
  const existingAiCount = (offseason.draftNightTrades ?? []).filter((t) => t.isAiOnly).length;
  if (existingAiCount >= 4 && forceChance === undefined) {
    return { traded: false, teams, offseason };
  }

  const cliff = analyzeDraftTierCliff(offseason.availableProspects);
  const isCliffHot =
    (cliff.tier1Remaining > 0 && cliff.tier1Remaining <= 2) ||
    (cliff.tier1Remaining === 0 && cliff.tier2Remaining > 0 && cliff.tier2Remaining <= 2);

  const baseChance = isCliffHot ? 0.36 : pickNumber <= 16 ? 0.24 : 0.16;
  const chance = forceChance ?? baseChance;
  if (chance <= 0) {
    return { traded: false, teams, offseason };
  }
  if (chance < 1 && Math.random() >= chance) {
    return { traded: false, teams, offseason };
  }

  const sellerTeam = teams.find((t) => t.id === curSlot.ownerTeamId);
  if (!sellerTeam) {
    return { traded: false, teams, offseason };
  }

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const searchEnd = Math.min(29, pickIdx + 9); // 1R 내 2~9순위 뒤 AI 구단 탐색
  const seenBuyers = new Set<string>([sellerTeam.id]);
  if (userTeamId) seenBuyers.add(userTeamId);

  const candidates: { team: Team; pickNumber: number }[] = [];
  for (let i = pickIdx + 2; i <= searchEnd; i++) {
    const sl = offseason.pickSlots[i];
    if (!sl || seenBuyers.has(sl.ownerTeamId)) continue;
    const bt = teamMap.get(sl.ownerTeamId);
    if (!bt) continue;
    seenBuyers.add(sl.ownerTeamId);
    candidates.push({ team: bt, pickNumber: sl.pickNumber });
  }

  if (candidates.length === 0) {
    return { traded: false, teams, offseason };
  }

  // 2~9순위 뒤 구단 중 가장 먼저 CBA·Stepien·가치 기준을 충족하는 현실적 패키지 선택
  for (const cand of candidates) {
    const buyerTeam = cand.team;
    const buyerLaterPicks = offseason.pickSlots
      .filter((s) => s.ownerTeamId === buyerTeam.id && s.pickNumber > cand.pickNumber && s.pickNumber >= pickNumber)
      .sort((a, b) => b.pickNumber - a.pickNumber);
    const buyerFuture = getFutureTradablePicksForDraftNight(buyerTeam, offseason.draftYear);
    const f1s = buyerFuture.filter((p) => p.round === '1R');
    const f2s = buyerFuture.filter((p) => p.round === '2R');

    const packages: { curGive: number[]; futGive: DraftFuturePickItem[] }[] = [];
    if (buyerLaterPicks[0]) packages.push({ curGive: [cand.pickNumber, buyerLaterPicks[0].pickNumber], futGive: [] });
    if (f2s[0]) packages.push({ curGive: [cand.pickNumber], futGive: [f2s[0]] });
    if (f2s[0] && f2s[1]) packages.push({ curGive: [cand.pickNumber], futGive: [f2s[0], f2s[1]] });
    if (f1s[0]) {
      packages.push({ curGive: [cand.pickNumber], futGive: [{ ...f1s[0], isSwap: true }] });
      packages.push({ curGive: [cand.pickNumber], futGive: [{ ...f1s[0], protection: 'lottery' }] });
      packages.push({ curGive: [cand.pickNumber], futGive: [{ ...f1s[0], protection: 'top10' }] });
      packages.push({ curGive: [cand.pickNumber], futGive: [{ ...f1s[0], protection: 'top4' }] });
    }
    if (f1s[0] && f2s[0]) {
      packages.push({ curGive: [cand.pickNumber], futGive: [{ ...f1s[0], protection: 'top10' }, f2s[0]] });
      packages.push({ curGive: [cand.pickNumber], futGive: [{ ...f1s[0], protection: 'top4' }, f2s[0]] });
    }
    if (f1s[0] && f1s[1]) {
      packages.push({
        curGive: [cand.pickNumber],
        futGive: [{ ...f1s[0], protection: 'top10' }, { ...f1s[1], isSwap: true }],
      });
    }

    for (const pkg of packages) {
      const proposal: DraftNightTradeProposal = {
        partnerTeamId: sellerTeam.id,
        userGivePickNumbers: pkg.curGive,
        partnerGivePickNumbers: [pickNumber],
        userGiveFuturePicks: pkg.futGive,
        partnerGiveFuturePicks: [],
        userGivePlayerIds: [],
        partnerGivePlayerIds: [],
      };
      const check = validateDraftNightTrade({
        teams,
        userTeamId: buyerTeam.id,
        offseason,
        proposal,
        cba,
        seasonStartYear,
      });
      if (!check.valid) continue;

      const ev = evaluateDraftNightTradeAI({
        teams,
        userTeamId: buyerTeam.id,
        offseason,
        proposal,
        seasonStartYear,
      });
      if (!ev.accepted || ev.ratio > 1.32) continue;

      // CBA/Stepien & Fair Value 통과 — AI-to-AI 드래프트 당일 픽 트레이드 즉시 집행
      const nextTeams = structuredClone(teams);
      const nextOff = structuredClone(offseason);
      const nextBuyer = nextTeams.find((t) => t.id === buyerTeam.id)!;
      const nextSeller = nextTeams.find((t) => t.id === sellerTeam.id)!;

      const slotMap = new Map(nextOff.pickSlots.map((s) => [s.pickNumber, s]));
      const targetSlot = slotMap.get(pickNumber);
      if (targetSlot) {
        targetSlot.ownerTeamId = nextBuyer.id;
        targetSlot.viaNote = `AI 당일 트레이드업 (from ${nextSeller.abbr})`;
      }
      for (const n of pkg.curGive) {
        const sl = slotMap.get(n);
        if (sl) {
          sl.ownerTeamId = nextSeller.id;
          sl.viaNote = `AI 당일 트레이드다운 (from ${nextBuyer.abbr})`;
        }
      }
      nextOff.draftOrder = nextOff.pickSlots.map((s) => s.ownerTeamId);
      nextOff.draftTradesCount = (nextOff.draftTradesCount ?? 0) + 1;

      for (const pk of pkg.futGive) {
        transferFutureDraftPick(nextBuyer, nextSeller, pk, date);
      }

      const formatSlot = (n: number) => `${nextOff.draftYear} ${n <= 30 ? '1R' : '2R'} #${n}`;
      const buyerReceives = [formatSlot(pickNumber)];
      const sellerReceives = [
        ...pkg.curGive.map(formatSlot),
        ...pkg.futGive.map((pk) => `${formatPickTransferLabel(pk)} (from ${nextBuyer.abbr})`),
      ];

      const headline = `[AI 당일 트레이드] ${nextBuyer.abbr}, #${pickNumber} 픽 트레이드업 (↔ ${nextSeller.abbr} #${cand.pickNumber})`;
      const details = `${nextBuyer.abbr} 수령: ${buyerReceives.join(' + ')} ↔ ${nextSeller.abbr} 수령: ${sellerReceives.join(' + ')}`;
      const topTarget = nextOff.availableProspects[0];
      const targetHint = topTarget ? `${topTarget.name} (${topTarget.pos})` : undefined;

      const recordId = `dtr-ai-${nextOff.draftYear}-p${pickNumber}-${nextBuyer.id}-${Date.now()}`;
      const record: LeagueTradeRecord = {
        id: recordId,
        date,
        season,
        isMultiTeam: false,
        isAiGenerated: true,
        teams: [nextBuyer.id, nextSeller.id],
        headline,
        summary: [
          {
            teamId: nextBuyer.id,
            receivedPlayers: [],
            receivedPicks: buyerReceives,
          },
          {
            teamId: nextSeller.id,
            receivedPlayers: [],
            receivedPicks: sellerReceives,
          },
        ],
      };

      const tickerEntry: DraftNightTradeTickerEntry = {
        id: recordId,
        pickNumber,
        headline: `${nextBuyer.abbr} → #${pickNumber} 트레이드업 (from ${nextSeller.abbr})`,
        fromTeamId: nextSeller.id,
        fromTeamAbbr: nextSeller.abbr,
        toTeamId: nextBuyer.id,
        toTeamAbbr: nextBuyer.abbr,
        details,
        isAiOnly: true,
      };
      nextOff.draftNightTrades = [tickerEntry, ...(nextOff.draftNightTrades ?? [])].slice(0, 12);

      const logMessage = `⚡ ${headline} | ${details}`;
      return {
        traded: true,
        teams: nextTeams,
        offseason: nextOff,
        record,
        logMessage,
        tickerEntry,
        buyerTeam: nextBuyer,
        sellerTeam: nextSeller,
        buyerReceives,
        sellerReceives,
        targetHint,
      };
    }
  }

  return { traded: false, teams, offseason };
}


