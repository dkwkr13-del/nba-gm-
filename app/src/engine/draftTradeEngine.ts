import type {
  CBAConfig,
  DraftNightTradeProposal,
  DraftTradeOffer,
  InboxMessage,
  LeagueTradeRecord,
  LeagueTradeTeamSummary,
  OffseasonState,
  Player,
  Team,
} from '../types/game';
import { computeTeamOvr, formatMillions } from '../utils/format';
import {
  countOwnedPicksInSlot,
  getTeamLiveStance,
  getTradablePicks,
  pickTradeValue,
  playerTradeValue,
  type TradePickItem,
} from './tradeEngine';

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
    if (out1R.length > 0) {
      if (team.payroll >= cba.secondApron) {
        const forbidden7th = out1R.find((pk) => Number(pk.year) >= seasonStartYear + 7);
        if (forbidden7th) {
          reasons.push(`${team.abbr}: 2nd Apron 초과 팀은 ${forbidden7th.year}년 1R 픽을 트레이드할 수 없습니다.`);
        }
      }

      const postHas1R: Record<number, boolean> = {};
      for (let y = offseason.draftYear + 1; y <= seasonStartYear + 7; y++) {
        const yr = String(y);
        const orig = team.picks.firstRound[yr];
        const outCount = out1R.filter((pk) => pk.year === yr).length;
        const inCount = side.inFuturePicks.filter((pk) => pk.round === '1R' && pk.year === yr).length;
        postHas1R[y] = Math.max(0, countOwnedPicksInSlot(orig) - outCount) + inCount > 0;
      }

      for (const pk of out1R) {
        const y = Number(pk.year);
        if (!postHas1R[y]) {
          const prevEmpty = y - 1 >= offseason.draftYear + 1 && !postHas1R[y - 1];
          const nextEmpty = y + 1 <= seasonStartYear + 7 && !postHas1R[y + 1];
          if (prevEmpty || nextEmpty) {
            reasons.push(`${team.abbr}: 스텝이언 룰 위반 — ${y}년 미래 1R 송출 시 연속 2년 1R 공백 발생`);
            break;
          }
        }
      }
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
    (sum, pk) => sum + pickTradeValue(pk, dir, liveStance, seasonStartYear),
    0
  );
  const partnerReceivesFuture = proposal.userGiveFuturePicks.reduce(
    (sum, pk) => sum + pickTradeValue(pk, dir, liveStance, seasonStartYear),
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

  const partnerGivesValue = partnerGivesCurrent + partnerGivesFuture + partnerGivesPlayers;
  const partnerReceivesValue = partnerReceivesCurrent + partnerReceivesFuture + partnerReceivesPlayers;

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

  for (const cand of candidatePartners) {
    if (offers.length >= 3) break;
    const aiTeam = teamMap.get(cand.teamId);
    if (!aiTeam) continue;

    const baseOfferVal = getDraftSlotTradeValue(cand.pickNumber);
    let currentOfferVal = baseOfferVal;
    const extraPickNumbers: number[] = [];
    const extraFuturePicks: { year: string; round: '1R' | '2R'; desc: string }[] = [];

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

    // Add future picks (strictly > draftYear) to reach fair/tempting ratio
    const futurePool = getFutureTradablePicksForDraftNight(aiTeam, offseason.draftYear);
    const future2Rs = futurePool.filter((p) => p.round === '2R');
    const future1Rs = futurePool.filter((p) => p.round === '1R');

    const needed = userPickVal * 1.04 - currentOfferVal;
    if (needed >= 175 && future1Rs.length > 0) {
      const f1 = future1Rs[0];
      const f1Val = pickTradeValue(f1, aiTeam.gm.direction, 'Watcher', seasonStartYear);
      if (currentOfferVal + f1Val <= userPickVal * 1.28) {
        extraFuturePicks.push(f1);
        currentOfferVal += f1Val;
      }
    }

    for (const f2 of future2Rs) {
      if (currentOfferVal >= userPickVal * 1.03 || extraFuturePicks.length >= 2) break;
      const f2Val = pickTradeValue(f2, aiTeam.gm.direction, 'Watcher', seasonStartYear);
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

    const pitch =
      userPickNum <= 10
        ? `"보드에 남아 있는 핵심 ${topRemainingPos} 타깃을 잡기 위해 #${userPickNum} 픽으로 올라가고 싶습니다. #${cand.pickNumber} 픽에 추가 지명권을 얹어 제안합니다."`
        : userPickNum <= 30
          ? `"1라운드 #${userPickNum} 순번에서 꼭 데려오고 싶은 유망주가 있습니다. #${cand.pickNumber} 픽으로 내려가시면서 추가 픽 자산을 확보해 보세요."`
          : `"2라운드 #${userPickNum} 순번에 노리는 숨은 원석이 남았습니다. #${cand.pickNumber} 픽과 추가 2R 자산을 드리겠습니다."`;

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
    });
  }

  return offers;
}

/**
 * Atomically executes a validated Draft-Night trade:
 * - Updates OffseasonState.pickSlots & draftOrder
 * - Moves any included active players & future picks on Teams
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

  userTeam.players.push(...partnerOutPlayers);
  partnerTeam.players.push(...userOutPlayers);

  userTeam.payroll = userTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
  partnerTeam.payroll = partnerTeam.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
  userTeam.teamOvr = computeTeamOvr(userTeam.players);
  partnerTeam.teamOvr = computeTeamOvr(partnerTeam.players);

  // 3. Transfer any included future picks
  for (const pk of proposal.userGiveFuturePicks) {
    const srcBucket = pk.round === '1R' ? userTeam.picks.firstRound : userTeam.picks.secondRound;
    const dstBucket = pk.round === '1R' ? partnerTeam.picks.firstRound : partnerTeam.picks.secondRound;
    srcBucket[pk.year] = removeOneFuturePick(srcBucket[pk.year], partnerTeam.abbr);
    dstBucket[pk.year] = dstBucket[pk.year]
      ? `${dstBucket[pk.year]} + ${userTeam.abbr} ${pk.round}`
      : `${userTeam.abbr} ${pk.round}`;
  }
  for (const pk of proposal.partnerGiveFuturePicks) {
    const srcBucket = pk.round === '1R' ? partnerTeam.picks.firstRound : partnerTeam.picks.secondRound;
    const dstBucket = pk.round === '1R' ? userTeam.picks.firstRound : userTeam.picks.secondRound;
    srcBucket[pk.year] = removeOneFuturePick(srcBucket[pk.year], userTeam.abbr);
    dstBucket[pk.year] = dstBucket[pk.year]
      ? `${dstBucket[pk.year]} + ${partnerTeam.abbr} ${pk.round}`
      : `${partnerTeam.abbr} ${pk.round}`;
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
    ...proposal.partnerGiveFuturePicks.map((pk) => `${pk.year} ${pk.round} (from ${partnerTeam.abbr})`),
  ];
  const partnerRecPicks = [
    ...proposal.userGivePickNumbers.map(formatSlotChip),
    ...proposal.userGiveFuturePicks.map((pk) => `${pk.year} ${pk.round} (from ${userTeam.abbr})`),
  ];

  const summary: LeagueTradeTeamSummary[] = [
    {
      teamId: userTeam.id,
      receivedPlayers: partnerOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr})`),
      receivedPicks: userRecPicks,
    },
    {
      teamId: partnerTeam.id,
      receivedPlayers: userOutPlayers.map((p) => `${p.name} (${p.pos}, OVR ${p.ovr})`),
      receivedPicks: partnerRecPicks,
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

  return { teams: nextTeams, offseason: nextOff, record, inboxMessage };
}
