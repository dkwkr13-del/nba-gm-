import type {
  CBAConfig,
  LeagueTradeRecord,
  LeagueTradeTeamSummary,
  MultiTeamTradeProposal,
  PickProtectionType,
  Player,
  Team,
} from '../../types/game';
import { computeTeamOvr, formatMillions } from '../../utils/format';
import {
  buildAcquiredAggregationRestriction,
  consumeTpeList,
  createTradeException,
  findBestTpeForAbsorption,
  getActiveTeamTpes,
  getActiveTradeRestriction,
  getPlayerTradeKickerInfo,
  getPlayerTradeMatchingSalaries,
  getPlayerYos,
  getTeamTradeCashStatus,
} from './cbaRulesEngine';
import { buildTeamGmProfile, computeGmTradeModifiers } from '../ai/gmTendencyEngine';
import { assignJerseyNumberForTeam } from './jerseyNumberEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import {
  computePickValueMultiplier,
  createStructuredPickObligation,
  formatPickTransferLabel,
  PICK_PROTECTION_META,
} from './pickProtectionEngine';

const DEFAULT_EVAL_CBA: CBAConfig = {
  salaryFloor: 148_464_900,
  salaryCap: 164_961_000,
  luxuryTax: 200_428_000,
  firstApron: 208_780_000,
  secondApron: 221_785_000,
  nonTaxMle: 15_164_000,
  taxMle: 6_090_000,
  roomMle: 9_443_000,
  bae: 5_499_000,
  twoWaySalary: 681_484,
  vetMinCapHit: 3_634_153,
  tradeCashLimit: 8_495_000,
};

export interface TradePickItem {
  year: string;
  round: '1R' | '2R';
  desc: string;
}

export type LiveTradeStance = 'Buyer' | 'Seller' | 'Watcher';

export interface TeamTradeCBAStatus {
  teamId: string;
  teamAbbr: string;
  outSalary: number;
  inSalary: number;
  /** Phase 29: 포이즌 필 가상 매칭을 제외한 실제 당해 페이롤 증감 */
  outActualPayroll?: number;
  inActualPayroll?: number;
  maxIn: number;
  prePayroll: number;
  postPayroll: number;
  stdCountAfter: number;
  outAssetCount: number;
  inAssetCount: number;
  passed: boolean;
  reasons: string[];
  /** Phase 26: TPE(트레이드 예외조항)로 영입 연봉을 흡수한 경우 */
  usedTpeId?: string;
  usedTpeAmount?: number;
  usedTpeLabel?: string;
  /** Phase 26: 오버캡 구단이 연봉 차액으로 신규 생성할 1년 유효 TPE 금액 */
  createdTpeAmount?: number;
  /** Phase 29: 트레이드 현금(Cash Considerations) 송출/수령 금액 */
  cashSent?: number;
  cashReceived?: number;
  /** Phase 29: 트레이드 키커 / 포이즌 필 안내 태그 */
  tradeKickerNotes?: string[];
  poisonPillNotes?: string[];
}

export interface MultiTeamTradeValidationResult {
  valid: boolean;
  reasons: string[];
  perTeam: Record<string, TeamTradeCBAStatus>;
}

export interface TeamTradeAIEval {
  teamId: string;
  teamAbbr: string;
  gmName: string;
  direction: string;
  liveStance: LiveTradeStance;
  marketTierLabel?: string;
  gmArchetypeLabel?: string;
  tendencyNotes?: string[];
  accepted: boolean;
  valueGiven: number;
  valueReceived: number;
  ratio: number;
  threshold: number;
  comment: string;
}

export interface MultiTeamTradeEvaluationResult {
  allAccepted: boolean;
  evaluations: TeamTradeAIEval[];
}

/**
 * First Thursday of February in (seasonStartYear + 1) — official NBA Trade Deadline.
 * For 2026-27 (seasonStartYear=2026) -> 2027-02-04.
 */
export function getTradeDeadlineDate(seasonStartYear: number): string {
  const yr = seasonStartYear + 1;
  const feb1 = new Date(Date.UTC(yr, 1, 1));
  const dow = feb1.getUTCDay(); // 0=Sun..4=Thu
  const delta = (4 - dow + 7) % 7;
  return `${yr}-02-${String(1 + delta).padStart(2, '0')}`;
}

export function getDaysUntilDeadline(currentDate: string, seasonStartYear: number): number {
  const dl = getTradeDeadlineDate(seasonStartYear);
  const diffMs =
    new Date(dl + 'T12:00:00Z').getTime() - new Date(currentDate + 'T12:00:00Z').getTime();
  return Math.round(diffMs / 86_400_000);
}

export function isDeadlinePanicWindow(currentDate: string, seasonStartYear: number): boolean {
  const days = getDaysUntilDeadline(currentDate, seasonStartYear);
  return days >= 0 && days <= 7;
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

export function countOwnedPicksInSlot(desc: string | undefined): number {
  if (!desc) return 0;
  return splitPickSegments(desc).filter(isOwnedPickSegment).length;
}

function removeOnePickFromSlot(desc: string | undefined, dstAbbr: string): string {
  if (!desc) return `To ${dstAbbr} (traded)`;
  const segs = splitPickSegments(desc);
  // Find the last owned segment that is not frozen
  let removeIdx = -1;
  for (let i = segs.length - 1; i >= 0; i--) {
    if (isOwnedPickSegment(segs[i]) && !segs[i].toLowerCase().includes('frozen')) {
      removeIdx = i;
      break;
    }
  }
  if (removeIdx < 0) return `To ${dstAbbr} (traded)`;
  const remaining = segs.filter((_, idx) => idx !== removeIdx);
  const ownedRemaining = remaining.filter(isOwnedPickSegment);
  if (ownedRemaining.length === 0) {
    return `To ${dstAbbr} (traded)`;
  }
  return remaining.join(' + ');
}

export function getTradablePicks(team: Team, seasonStartYear = 2026): TradePickItem[] {
  const out: TradePickItem[] = [];
  for (let y = seasonStartYear + 1; y <= seasonStartYear + 7; y++) {
    const yr = String(y);
    const p1 = team.picks.firstRound[yr] ?? '';
    const p2 = team.picks.secondRound[yr] ?? '';
    const owned1 = splitPickSegments(p1).filter(
      (s) => isOwnedPickSegment(s) && !s.toLowerCase().includes('frozen')
    );
    const owned2 = splitPickSegments(p2).filter((s) => isOwnedPickSegment(s));
    if (owned1.length > 0) {
      out.push({ year: yr, round: '1R', desc: p1 });
    }
    if (owned2.length > 0) {
      out.push({ year: yr, round: '2R', desc: p2 });
    }
  }
  return out;
}

export function getTeamLiveStance(team: Team, allTeams: Team[]): LiveTradeStance {
  const wins = team.wins ?? 0;
  const losses = team.losses ?? 0;
  const gp = wins + losses;
  const dir = team.gm.direction;

  if (gp < 14) {
    if (dir.includes('Contender')) return 'Buyer';
    if (dir.includes('Rebuilder')) return 'Seller';
    return 'Watcher';
  }

  const confTeams = allTeams
    .filter((t) => t.conference === team.conference)
    .sort((a, b) => {
      const wA = a.wins ?? 0;
      const lA = a.losses ?? 0;
      const wB = b.wins ?? 0;
      const lB = b.losses ?? 0;
      const pctA = wA / Math.max(1, wA + lA);
      const pctB = wB / Math.max(1, wB + lB);
      if (pctB !== pctA) return pctB - pctA;
      return (b.pointsFor ?? 0) - (b.pointsAgainst ?? 0) - ((a.pointsFor ?? 0) - (a.pointsAgainst ?? 0));
    });

  const rank = confTeams.findIndex((t) => t.id === team.id) + 1;
  const winPct = wins / Math.max(1, gp);

  // §84-B Buyer & Seller Market
  if ((confTeams.length >= 10 && rank <= 5 && winPct >= 0.5) || winPct >= 0.56) return 'Buyer';
  if (((confTeams.length >= 10 && rank >= 11) || winPct <= 0.41) && !dir.includes('Dynasty')) return 'Seller';
  if (dir.includes('Rebuilder') && winPct < 0.48) return 'Seller';
  if (dir.includes('Contender') && winPct >= 0.48) return 'Buyer';
  return 'Watcher';
}

function calculateTeamMaxIncoming(
  team: Team,
  outMatchSalaries: number[],
  inMatchSalaries: number[],
  cba: CBAConfig,
  enforceSecondApron = true,
  secondApronAllowTwoPlayerAgg = false
): { maxIn: number; err?: string } {
  const outSalary = outMatchSalaries.reduce((a, v) => a + v, 0);
  const inSalary = inMatchSalaries.reduce((a, v) => a + v, 0);

  if (enforceSecondApron && team.payroll >= cba.secondApron) {
    const aggBlockedCount = secondApronAllowTwoPlayerAgg ? 3 : 2;
    if (outMatchSalaries.length >= aggBlockedCount) {
      const maxSingleOut = Math.max(...outMatchSalaries);
      if (
        inMatchSalaries.some((v) => v > maxSingleOut) ||
        (inMatchSalaries.length === 1 && inSalary > maxSingleOut)
      ) {
        return {
          maxIn: outSalary,
          err: secondApronAllowTwoPlayerAgg
            ? `${team.abbr}: 개정 CBA(이사회 가결)에 따라 2nd Apron 팀은 최대 2인까지만 연봉 합산이 가능하며 3인 이상 합산은 불가합니다.`
            : `${team.abbr}: 2nd Apron 초과 팀은 2인 이상 연봉 합산(Aggregation)이 불가합니다.`,
        };
      }
    }
    return { maxIn: outSalary }; // 100% matching ($0 excess)
  }

  if (team.payroll >= cba.firstApron) {
    return { maxIn: Math.floor(outSalary * 1.1) }; // 110%
  }

  if (team.payroll >= cba.luxuryTax) {
    return { maxIn: Math.floor(outSalary * 1.1) + 250_000 }; // 110% + $250K
  }

  // Non-Taxpayer 3-band matching (§5)
  let nonTaxMax = 0;
  if (outSalary > 0) {
    if (outSalary <= 7_500_000) {
      nonTaxMax = Math.floor(outSalary * 2.0) + 250_000;
    } else if (outSalary <= 29_000_000) {
      nonTaxMax = outSalary + 7_500_000;
    } else {
      nonTaxMax = Math.floor(outSalary * 1.25) + 250_000;
    }
  }

  if (team.payroll < cba.salaryCap) {
    const roomMax = outSalary + (cba.salaryCap - team.payroll);
    return { maxIn: Math.max(roomMax, nonTaxMax) };
  }

  return { maxIn: nonTaxMax };
}

/**
 * Full 2026-27 NBA CBA validator for 2-team and 3-team trades.
 */
export function validateMultiTeamTradeCBA(
  teamsMap: Map<string, Team>,
  proposal: MultiTeamTradeProposal,
  cba: CBAConfig,
  currentDate: string,
  seasonStartYear = 2026,
  options?: {
    allowOffseasonDraftNight?: boolean;
    enforceSecondApron?: boolean;
    secondApronAllowTwoPlayerAgg?: boolean;
  }
): MultiTeamTradeValidationResult {
  const enforceSecondApron = options?.enforceSecondApron ?? true;
  const secondApronAllowTwoPlayerAgg = options?.secondApronAllowTwoPlayerAgg ?? false;
  const reasons: string[] = [];
  const perTeam: Record<string, TeamTradeCBAStatus> = {};

  const uniqueTeamIds = [...new Set(proposal.teamIds)];
  if (uniqueTeamIds.length < 2 || uniqueTeamIds.length > 3) {
    reasons.push('트레이드는 2개 또는 3개의 서로 다른 팀으로 구성되어야 합니다.');
  }

  // Trade deadline check (Feb 4 ~ before offseason rollover / July 1), bypassed during live Draft Night
  const deadline = getTradeDeadlineDate(seasonStartYear);
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;
  if (!options?.allowOffseasonDraftNight && currentDate > deadline && currentDate < offseasonOpen) {
    reasons.push(
      `${seasonStartYear}-${String(seasonStartYear + 1).slice(2)} 트레이드 데드라인(${deadline})이 지나 시즌 종료 전까지 트레이드가 불가합니다.`
    );
  }

  // Duplicate transfer & self-transfer checks
  const seenPlayers = new Set<string>();
  for (const pt of proposal.playerTransfers) {
    if (pt.fromTeamId === pt.toTeamId) {
      reasons.push('같은 팀으로 선수를 송출할 수 없습니다.');
    }
    if (seenPlayers.has(pt.playerId)) {
      reasons.push('동일 선수가 중복 선택되었습니다.');
    }
    seenPlayers.add(pt.playerId);
  }

  const seenPicks = new Set<string>();
  for (const pk of proposal.pickTransfers) {
    if (pk.fromTeamId === pk.toTeamId) {
      reasons.push('같은 팀으로 드래프트 픽을 송출할 수 없습니다.');
    }
    const key = `${pk.fromTeamId}-${pk.year}-${pk.round}`;
    if (seenPicks.has(key)) {
      reasons.push('동일 드래프트 픽이 중복 선택되었습니다.');
    }
    seenPicks.add(key);
  }

  // Phase 29: Cash Considerations transfer structural validation
  const cashTransfers = proposal.cashTransfers ?? [];
  for (const ct of cashTransfers) {
    if (ct.fromTeamId === ct.toTeamId) {
      reasons.push('같은 팀으로 트레이드 현금을 송출할 수 없습니다.');
    }
    if (ct.amount <= 0) {
      reasons.push('트레이드 현금 금액은 $0보다 커야 합니다.');
    }
    if (!uniqueTeamIds.includes(ct.fromTeamId) || !uniqueTeamIds.includes(ct.toTeamId)) {
      reasons.push('트레이드 현금은 참가 구단 간에만 송수신할 수 있습니다.');
    }
  }

  // Validate each participating team
  for (const tid of uniqueTeamIds) {
    const team = teamsMap.get(tid);
    if (!team) {
      reasons.push(`유효하지 않은 팀 ID: ${tid}`);
      continue;
    }

    const teamReasons: string[] = [];
    const outTransfers = proposal.playerTransfers.filter((t) => t.fromTeamId === tid);
    const inTransfers = proposal.playerTransfers.filter((t) => t.toTeamId === tid);
    const outPicks = proposal.pickTransfers.filter((t) => t.fromTeamId === tid);
    const inPicks = proposal.pickTransfers.filter((t) => t.toTeamId === tid);
    const cashSent = cashTransfers
      .filter((ct) => ct.fromTeamId === tid && ct.amount > 0)
      .reduce((s, ct) => s + Math.round(ct.amount), 0);
    const cashReceived = cashTransfers
      .filter((ct) => ct.toTeamId === tid && ct.amount > 0)
      .reduce((s, ct) => s + Math.round(ct.amount), 0);

    const outPlayers = outTransfers
      .map((t) => team.players.find((p) => p.id === t.playerId))
      .filter((p): p is Player => Boolean(p));

    const inPlayers = inTransfers
      .map((t) => {
        const src = teamsMap.get(t.fromTeamId);
        return src?.players.find((p) => p.id === t.playerId);
      })
      .filter((p): p is Player => Boolean(p));

    const outAssetCount = outPlayers.length + outPicks.length + (cashSent > 0 ? 1 : 0);
    const inAssetCount = inPlayers.length + inPicks.length + (cashReceived > 0 ? 1 : 0);

    if (outAssetCount === 0 || inAssetCount === 0) {
      teamReasons.push(`${team.abbr}: 모든 참가 팀은 최소 1개 자산을 송출하고 1개 이상 수령해야 합니다.`);
    }

    // Phase 29: Cash Considerations CBA limits ($8.495M season cap + 2nd Apron send ban)
    if (cashSent > 0) {
      const cashStatus = getTeamTradeCashStatus(team, cba, enforceSecondApron);
      if (enforceSecondApron && team.payroll >= cba.secondApron) {
        teamReasons.push(
          `${team.abbr}: 2nd Apron 초과 구단은 트레이드 현금(Cash Considerations) 송출이 전면 금지됩니다.`
        );
      } else if (cashSent > cashStatus.remainingSend) {
        teamReasons.push(
          `${team.abbr}: 시즌 트레이드 현금 송출 한도 초과 (요청 ${formatMillions(cashSent)} > 잔여 ${formatMillions(cashStatus.remainingSend)} / 한도 ${formatMillions(cashStatus.limit)})`
        );
      }
    }

    const outStd = outPlayers.filter((p) => !p.isTwoWay);
    const inStd = inPlayers.filter((p) => !p.isTwoWay);

    // Phase 29: Poison Pill & Trade Kicker matching vs actual payroll delta
    const tradeKickerNotes: string[] = [];
    const poisonPillNotes: string[] = [];
    const outMatchSalaries: number[] = [];
    const inMatchSalaries: number[] = [];
    let outActualPayroll = 0;
    let inActualPayroll = 0;

    for (const p of outStd) {
      const m = getPlayerTradeMatchingSalaries(p, cba, seasonStartYear);
      outMatchSalaries.push(m.outgoingMatching);
      outActualPayroll += m.actualPayrollOut;
      if (m.poisonPill.active) {
        poisonPillNotes.push(
          `${p.name} 포이즌 필(발신 ${formatMillions(m.outgoingMatching)} 기준)`
        );
      }
    }
    for (const p of inStd) {
      const m = getPlayerTradeMatchingSalaries(p, cba, seasonStartYear);
      inMatchSalaries.push(m.incomingMatching);
      inActualPayroll += m.actualPayrollIn;
      if (m.kicker.hasKicker) {
        if (m.kicker.effectiveBonus > 0) {
          tradeKickerNotes.push(
            `${p.name} TK ${m.kicker.kickerPct}% (+${formatMillions(m.kicker.effectiveBonus)}${m.kicker.cappedByMax ? ' · 맥스상한' : ''})`
          );
        } else {
          tradeKickerNotes.push(
            `${p.name} TK ${m.kicker.kickerPct}% (맥스 상한 도달 · 추가액 $0)`
          );
        }
      }
      if (m.poisonPill.active) {
        poisonPillNotes.push(
          `${p.name} 포이즌 필(수신 매칭 ${formatMillions(m.poisonPill.incomingMatchingSalary)} vs 실제 ${formatMillions(p.salary)})`
        );
      }
    }

    const outSalary = outMatchSalaries.reduce((a, v) => a + v, 0);
    const inSalary = inMatchSalaries.reduce((a, v) => a + v, 0);

    const match = calculateTeamMaxIncoming(
      team,
      outMatchSalaries,
      inMatchSalaries,
      cba,
      enforceSecondApron,
      secondApronAllowTwoPlayerAgg
    );
    let effectiveMaxIn = match.maxIn;
    let usedTpeId: string | undefined;
    let usedTpeAmount: number | undefined;
    let usedTpeLabel: string | undefined;

    if (inSalary > match.maxIn && inSalary > 0) {
      const matchedTpe = findBestTpeForAbsorption({
        team,
        incomingSalary: inSalary,
        outgoingSalary: outActualPayroll,
        cba,
        currentDate,
        currentSeasonStartYear: seasonStartYear,
        enforceSecondApron,
      });
      if (matchedTpe) {
        usedTpeId = matchedTpe.id;
        usedTpeAmount = matchedTpe.amount;
        usedTpeLabel = `${formatMillions(matchedTpe.amount)} TPE (${matchedTpe.expiresDate} 만료)`;
        effectiveMaxIn = Math.max(match.maxIn, matchedTpe.amount + 250_000);
      }
    }

    if (match.err && !usedTpeId) teamReasons.push(match.err);

    if (inSalary > effectiveMaxIn && inSalary > 0) {
      teamReasons.push(
        `${team.abbr} 연봉 매칭 초과: 수령 매칭 ${formatMillions(inSalary)} > 허용 ${formatMillions(effectiveMaxIn)}`
      );
    }

    const postPayroll = team.payroll - outActualPayroll + inActualPayroll;

    // 2023 CBA: Non-taxpayer expanded matching cannot push a team above 1st Apron (TPE는 자체 에이프런 룰로 검증 완료)
    if (
      !usedTpeId &&
      team.payroll < cba.firstApron &&
      postPayroll > cba.firstApron &&
      inSalary > Math.floor(outSalary * 1.1)
    ) {
      teamReasons.push(
        `${team.abbr}: 비납세 확장 매칭으로 1st Apron(${formatMillions(cba.firstApron)})을 초과할 수 없습니다.`
      );
    }

    // Hard Cap enforcement (allows salary dumps if raw sheet started slightly above)
    if (team.hardCap === '1st' && postPayroll > cba.firstApron && postPayroll > team.payroll) {
      teamReasons.push(`${team.abbr}: 1st Apron 하드캡(${formatMillions(cba.firstApron)}) 초과 불가`);
    }
    if (enforceSecondApron && team.hardCap === '2nd' && postPayroll > cba.secondApron && postPayroll > team.payroll) {
      teamReasons.push(`${team.abbr}: 2nd Apron 하드캡(${formatMillions(cba.secondApron)}) 초과 불가`);
    }

    // Roster limits (10..15 standard players)
    const curStdCount = team.players.filter((p) => !p.isTwoWay).length;
    const stdCountAfter = curStdCount - outStd.length + inStd.length;
    if (stdCountAfter > 15) {
      teamReasons.push(`${team.abbr}: 표준 로스터 15명 초과 (${stdCountAfter}명)`);
    }
    if (stdCountAfter < 10) {
      teamReasons.push(`${team.abbr}: 최소 표준 로스터 10명 미달 (${stdCountAfter}명)`);
    }

    // No-Trade Clause (NTC) & Phase 25 CBA Trade Restrictions (Dec 15 / Jan 15 / 60-day agg / 6mo ext)
    for (const tr of outTransfers) {
      const pl = team.players.find((p) => p.id === tr.playerId);
      const dest = teamsMap.get(tr.toTeamId);
      if (!pl) continue;

      const restriction = getActiveTradeRestriction(pl, currentDate);
      if (restriction) {
        if (!restriction.aggregationOnly) {
          teamReasons.push(`${team.abbr} ${pl.name}: ${restriction.reason}`);
        } else if (outStd.length >= 2) {
          teamReasons.push(`${team.abbr} ${pl.name}: ${restriction.reason}`);
        }
      }

      if (dest && pl.contract.toUpperCase().includes('NTC')) {
        const destWins = dest.wins ?? 0;
        const destLosses = dest.losses ?? 0;
        const destGp = destWins + destLosses;
        const destStrong =
          dest.gm.direction.includes('Contender') && (destGp < 12 || destWins / Math.max(1, destGp) >= 0.54);
        if (!destStrong) {
          teamReasons.push(
            `${pl.name} 선수가 노트레이드 조항(NTC)을 행사해 ${dest.abbr} 이적을 거부했습니다.`
          );
        }
      }
    }

    // Verify outgoing picks are actually owned and not frozen
    for (const pk of outPicks) {
      const bucket = pk.round === '1R' ? team.picks.firstRound : team.picks.secondRound;
      const desc = bucket[pk.year] ?? '';
      const tradableSegs = splitPickSegments(desc).filter(
        (s) => isOwnedPickSegment(s) && (pk.round === '2R' || !s.toLowerCase().includes('frozen'))
      );
      if (tradableSegs.length === 0) {
        teamReasons.push(
          `${team.abbr}: ${pk.year}년 ${pk.round} 픽은 보유 중이 아니거나 동결(Frozen)되어 트레이드할 수 없습니다.`
        );
      }
      if (pk.isSwap && pk.round === '1R') {
        const alreadySwapped = (team.picks.obligations ?? []).some(
          (o) => o.kind === 'swap' && o.round === '1R' && String(o.year) === pk.year
        );
        if (alreadySwapped) {
          teamReasons.push(
            `${team.abbr}: ${pk.year}년 1라운드 픽은 이미 타 구단에 스왑 권리가 부여되어 중복 스왑할 수 없습니다.`
          );
        }
      }
    }

    // 2nd Apron 7-year pick trade restriction & Stepien Rule for outgoing 1R picks
    const out1R = outPicks.filter((pk) => pk.round === '1R');
    if (out1R.length > 0) {
      if (team.payroll >= cba.secondApron) {
        const forbidden7th = out1R.find((pk) => Number(pk.year) >= seasonStartYear + 7);
        if (forbidden7th) {
          teamReasons.push(
            `${team.abbr}: 2nd Apron 초과 팀은 7년 뒤(${forbidden7th.year}) 1라운드 픽을 트레이드할 수 없습니다.`
          );
        }
      }

      // Phase 25 Stepien Rule:
      // - 픽 스왑(isSwap=true)은 팀이 해당 연도 1라운드 픽을 유지하므로 스텝이언 룰을 위반하지 않는다.
      // - 보호 픽(top4/top10/lottery)은 미이관 시 차년도로 이월될 수 있으므로 이월 연도 공백 충돌도 함께 점검한다.
      const out1RConvey = out1R.filter((pk) => !pk.isSwap);
      const in1RConvey = inPicks.filter((pk) => pk.round === '1R' && !pk.isSwap);
      const postHas1R: Record<number, boolean> = {};
      for (let y = seasonStartYear + 1; y <= seasonStartYear + 7; y++) {
        const yr = String(y);
        const orig = team.picks.firstRound[yr];
        const outCount = out1RConvey.filter((pk) => pk.year === yr).length;
        const inCount = in1RConvey.filter((pk) => pk.year === yr).length;
        const ownedBefore = countOwnedPicksInSlot(orig);
        postHas1R[y] = Math.max(0, ownedBefore - outCount) + inCount > 0;
      }

      for (const pk of out1RConvey) {
        const y = Number(pk.year);
        if (!postHas1R[y]) {
          const prevEmpty = y - 1 >= seasonStartYear + 1 && !postHas1R[y - 1];
          const nextEmpty = y + 1 <= seasonStartYear + 7 && !postHas1R[y + 1];
          if (prevEmpty || nextEmpty) {
            teamReasons.push(
              `${team.abbr}: 스텝이언 룰 위반 — ${y}년 1라운드 픽 송출 시 연속 2년 1라운드 픽 공백이 발생합니다. (픽 스왑 권리로 변경하면 합법)`
            );
            break;
          }
        }
        // 보호 픽이 이월될 수 있는 차년도(y+1)도 별도 1R 픽을 송출해 연쇄 공백 위험이 있는지 점검
        const isProtected = Boolean(pk.protection && pk.protection !== 'unprotected');
        if (isProtected && y + 1 <= seasonStartYear + 7) {
          const nextYearAlsoSent = out1RConvey.some((other) => Number(other.year) === y + 1);
          const nextYearOwnedAfter =
            Math.max(0, countOwnedPicksInSlot(team.picks.firstRound[String(y + 1)]) - (nextYearAlsoSent ? 1 : 0)) +
            in1RConvey.filter((ip) => Number(ip.year) === y + 1).length;
          if (nextYearAlsoSent || (nextYearOwnedAfter <= 1 && y + 2 <= seasonStartYear + 7 && !postHas1R[y + 2])) {
            teamReasons.push(
              `${team.abbr}: 보호 픽 스텝이언 룰 위반 — ${y}년 보호 1R 픽이 ${y + 1}년으로 이월될 경우 연속 1R 공백이 발생합니다.`
            );
            break;
          }
        }
      }
    }

    // Phase 26: 오버캡 구단이 송출 연봉 > 영입 연봉($1M 이상 차액) 시 1년 유효 TPE 생성 예정
    const tpeDiff = usedTpeId ? outSalary : outSalary - inSalary;
    const createdTpeAmount =
      tpeDiff >= 1_000_000 && team.payroll >= cba.salaryCap && postPayroll >= cba.salaryCap
        ? tpeDiff
        : undefined;

    perTeam[tid] = {
      teamId: tid,
      teamAbbr: team.abbr,
      outSalary,
      inSalary,
      outActualPayroll,
      inActualPayroll,
      maxIn: effectiveMaxIn,
      prePayroll: team.payroll,
      postPayroll,
      stdCountAfter,
      outAssetCount,
      inAssetCount,
      passed: teamReasons.length === 0,
      reasons: teamReasons,
      usedTpeId,
      usedTpeAmount,
      usedTpeLabel,
      createdTpeAmount,
      cashSent: cashSent > 0 ? cashSent : undefined,
      cashReceived: cashReceived > 0 ? cashReceived : undefined,
      tradeKickerNotes: tradeKickerNotes.length > 0 ? tradeKickerNotes : undefined,
      poisonPillNotes: poisonPillNotes.length > 0 ? poisonPillNotes : undefined,
    };

    reasons.push(...teamReasons);
  }

  return {
    valid: reasons.length === 0,
    reasons,
    perTeam,
  };
}

export function playerTradeValue(p: Player, direction: string, liveStance: LiveTradeStance): number {
  const isRebuilder = liveStance === 'Seller' || direction.includes('Rebuilder') || direction.includes('Young');
  const isContender = liveStance === 'Buyer' || direction.includes('Contender');

  let base = Math.pow(Math.max(1, p.ovr - 64), 2.15) * 1.4;

  if (p.age <= 23) base *= isRebuilder ? 1.45 : 1.15;
  else if (p.age <= 27) base *= 1.12;
  else if (p.age >= 34) base *= isRebuilder ? 0.52 : 0.8;
  else if (p.age >= 30) base *= isRebuilder ? 0.72 : 0.95;

  if (isContender && p.ovr >= 80) base *= 1.22;
  if (isRebuilder && p.age >= 29 && p.ovr < 88) base *= 0.85;

  // Contract efficiency
  const salaryM = p.salary / 1_000_000;
  if (salaryM > 38 && p.ovr < 84) base *= 0.68;
  else if (salaryM > 28 && p.ovr < 80) base *= 0.78;
  if (salaryM < 12 && p.ovr >= 77) base *= 1.24;

  // Expiring contract slight boost for rebuilders seeking cap space, slight discount for contenders
  if (p.isExpiring && salaryM >= 15) {
    base *= isRebuilder ? 1.08 : 0.94;
  }

  if (p.injury?.severity === 'season') base *= 0.7;

  return Math.round(base);
}

export function pickTradeValue(
  pick: { year: string; round: '1R' | '2R'; protection?: PickProtectionType; isSwap?: boolean },
  direction: string,
  liveStance: LiveTradeStance,
  seasonStartYear = 2026,
  context?: { senderTeam?: Team; receiverTeam?: Team }
): number {
  const isRebuilder = liveStance === 'Seller' || direction.includes('Rebuilder') || direction.includes('Young');
  const base = pick.round === '1R' ? 290 : 58;
  const nearBonus = Number(pick.year) <= seasonStartYear + 2 ? 1.12 : 1.0;
  const hasRealismContext = Boolean(pick.isSwap || (pick.protection && pick.protection !== 'unprotected') || context?.senderTeam);
  const structMult = hasRealismContext
    ? computePickValueMultiplier({
        round: pick.round,
        protection: pick.protection,
        isSwap: pick.isSwap,
        senderTeam: context?.senderTeam,
        receiverTeam: context?.receiverTeam,
      })
    : 1.0;
  return Math.round(base * nearBonus * (isRebuilder ? 1.32 : 0.9) * structMult);
}

/**
 * Evaluates a 2-team or 3-team trade for every AI team involved.
 */
export function evaluateMultiTeamTradeAI(
  teamsMap: Map<string, Team>,
  proposal: MultiTeamTradeProposal,
  userTeamId: string | null,
  allTeams: Team[],
  currentDate: string,
  seasonStartYear = 2026,
  tradeDifficulty: import('../../types/game').TradeDifficulty = 'realistic',
  cba: CBAConfig = DEFAULT_EVAL_CBA
): MultiTeamTradeEvaluationResult {
  const panic = isDeadlinePanicWindow(currentDate, seasonStartYear);
  const diffDelta = tradeDifficulty === 'casual' ? -0.09 : tradeDifficulty === 'hardcore' ? 0.09 : 0;
  const evaluations: TeamTradeAIEval[] = [];

  for (const tid of [...new Set(proposal.teamIds)]) {
    if (tid === userTeamId) continue;
    const team = teamsMap.get(tid);
    if (!team) continue;

    const dir = team.gm.direction;
    const liveStance = getTeamLiveStance(team, allTeams);
    const gmProfile = buildTeamGmProfile(team, allTeams, cba, seasonStartYear);

    const outPlayers = proposal.playerTransfers
      .filter((t) => t.fromTeamId === tid)
      .map((t) => team.players.find((p) => p.id === t.playerId))
      .filter((p): p is Player => Boolean(p));

    const inPlayers = proposal.playerTransfers
      .filter((t) => t.toTeamId === tid)
      .map((t) => teamsMap.get(t.fromTeamId)?.players.find((p) => p.id === t.playerId))
      .filter((p): p is Player => Boolean(p));

    const outPicks = proposal.pickTransfers.filter((t) => t.fromTeamId === tid);
    const inPicks = proposal.pickTransfers.filter((t) => t.toTeamId === tid);
    const cashList = proposal.cashTransfers ?? [];
    const outCash = cashList
      .filter((ct) => ct.fromTeamId === tid && ct.amount > 0)
      .reduce((s, ct) => s + Math.round(ct.amount), 0);
    const inCash = cashList
      .filter((ct) => ct.toTeamId === tid && ct.amount > 0)
      .reduce((s, ct) => s + Math.round(ct.amount), 0);

    const gmMods = computeGmTradeModifiers(gmProfile, inPlayers, outPlayers);
    const tendencyNotes: string[] = [];

    // Blend archetype multipliers gently with base player/pick values
    const adjustedPlayerVal = (p: Player, isIncoming: boolean): number => {
      let v = playerTradeValue(p, dir, liveStance);
      if (isIncoming) {
        if (p.ovr >= 83) v *= 0.65 + gmMods.starMult * 0.35;
        if (p.age <= 23) v *= 0.65 + gmMods.youthMult * 0.35;
      }
      return Math.round(v);
    };
    const adjustedPickVal = (pk: MultiTeamTradeProposal['pickTransfers'][number]): number => {
      const base = pickTradeValue(pk, dir, liveStance, seasonStartYear, {
        senderTeam: teamsMap.get(pk.fromTeamId),
        receiverTeam: teamsMap.get(pk.toTeamId),
      });
      return Math.round(base * (0.65 + gmMods.pickMult * 0.35));
    };

    const isRebuilderCash =
      liveStance === 'Seller' || dir.includes('Rebuilder') || dir.includes('Young');
    const cashPtsPerM = isRebuilderCash ? 14 : 9;
    const inCashVal = inCash > 0 ? Math.round((inCash / 1_000_000) * cashPtsPerM) : 0;
    const outCashVal = outCash > 0 ? Math.round((outCash / 1_000_000) * cashPtsPerM) : 0;

    let valueReceived =
      inPlayers.reduce((sum, p) => sum + adjustedPlayerVal(p, true), 0) +
      inPicks.reduce((sum, pk) => sum + adjustedPickVal(pk), 0) +
      inCashVal;

    let valueGiven =
      outPlayers.reduce((sum, p) => sum + adjustedPlayerVal(p, false), 0) +
      outPicks.reduce((sum, pk) => sum + adjustedPickVal(pk), 0) +
      outCashVal;

    if (inCash > 0) {
      tendencyNotes.push(`💵 트레이드 현금 수령 (+${formatMillions(inCash)})`);
    }

    // Trade Block discount: team actively shopping a veteran values keeping them slightly less
    if (gmMods.tradeBlockDiscount > 0 && valueGiven > 0) {
      valueGiven = Math.round(valueGiven * (1 - gmMods.tradeBlockDiscount));
      tendencyNotes.push(`🏷️ 트레이드 블록 매물 협상 유연화 (${gmMods.tradeBlockOutNames.join(', ')})`);
    }

    // Fire-Sale urgent discount when a team abruptly pivots mid-season to sell off veterans
    if (gmMods.fireSaleDiscount > 0 && valueGiven > 0) {
      valueGiven = Math.round(valueGiven * (1 - gmMods.fireSaleDiscount));
      tendencyNotes.push(`🔥 긴급 파이어세일 매각 할인 (-${Math.round(gmMods.fireSaleDiscount * 100)}%)`);
    }

    // Team Need Fit Bonus (e.g., 3PT shooter / rim protector / young core)
    if (gmMods.needMatchBonusRatio > 0 && valueReceived > 0) {
      valueReceived = Math.round(valueReceived * (1 + gmMods.needMatchBonusRatio));
      tendencyNotes.push(
        `🎯 팀 니즈 충족 (${gmMods.matchedNeeds.join(', ')}) +${Math.round(gmMods.needMatchBonusRatio * 100)}%`
      );
    }

    // Asset hoarder / future-picks orientation note when receiving 1R picks
    if (inPicks.some((pk) => pk.round === '1R') && gmProfile.futurePicksScore >= 65) {
      tendencyNotes.push(`📦 1R 픽 고평가 성향 (Future Picks ${gmProfile.futurePicksScore}%)`);
    }

    // Salary relief bonus if team dumps significant money while over luxury tax
    const outSal = outPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    const inSal = inPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    if (team.payroll >= cba.luxuryTax && outSal - inSal >= 6_000_000) {
      valueReceived += Math.round(((outSal - inSal) / 1_000_000) * gmMods.capReliefBonusPerM);
      tendencyNotes.push(`💰 사치세·에이프런 절감 보너스 (${formatMillions(outSal - inSal)} 감축)`);
    }

    const ratio = valueGiven > 0 ? valueReceived / valueGiven : 1.5;

    // Franchise cornerstone & untouchable protection
    const givingSuperstar = outPlayers.some((p) => p.ovr >= 91 && p.age <= 31);
    let threshold = givingSuperstar ? 1.28 : 0.96;

    if (!givingSuperstar && gmMods.untouchableThresholdPenalty > 0) {
      threshold += gmMods.untouchableThresholdPenalty;
      tendencyNotes.push(`🔒 언터처블 보호 적용 (${gmMods.untouchableOutNames.join(', ')})`);
    } else if (givingSuperstar) {
      tendencyNotes.push(`👑 프랜차이즈 슈퍼스타 코어 보호`);
    }

    // §84-B Deadline Panic: sellers become more willing to deal veterans near deadline
    if (panic && liveStance === 'Seller' && !givingSuperstar) {
      threshold = Math.min(threshold, 0.9);
      tendencyNotes.push(`⏰ 트레이드 데드라인 임박 패닉 매각`);
    }

    // Apply LeagueSettings tradeDifficulty modifier
    threshold = Math.round(Math.max(0.75, threshold + diffDelta) * 100) / 100;

    const accepted = ratio >= threshold;

    let comment = '';
    if (accepted) {
      comment = `GM ${team.gm.name} (${team.abbr} · ${gmProfile.marketTierLabel}): "${gmMods.matchedNeeds.length > 0 ? `필요했던 [${gmMods.matchedNeeds[0]}] 보강과 ` : ''}우리 구단의 [${gmProfile.gmArchetypeLabel}] 방향성에 부합하는 딜입니다. 승인합니다!"`;
    } else if (givingSuperstar || gmMods.untouchableOutNames.length > 0) {
      const protectedNames =
        gmMods.untouchableOutNames.length > 0
          ? gmMods.untouchableOutNames.join(', ')
          : '프랜차이즈 코어 슈퍼스타';
      comment = `GM ${team.gm.name} (${team.abbr}): "${protectedNames}는 구단 언터처블 핵심 자산입니다. 압도적인 1라운드 픽과 젊은 코어 패키지가 아니면 불가합니다."`;
    } else if (ratio >= threshold - 0.14) {
      comment = `GM ${team.gm.name} (${team.abbr}): "거의 근접했지만 가치가 살짝 부족합니다. ${gmProfile.futurePicksScore >= 60 ? '드래프트 픽이나 유망주를' : '즉시전력 로테이션 자원이나 픽을'} 조금 더 보태 주세요."`;
    } else {
      comment = `GM ${team.gm.name} (${team.abbr}): "현재 제안은 우리 구단의 [${gmProfile.marketTierLabel}] 노선과 맞지 않습니다. 협상이 어렵습니다."`;
    }

    evaluations.push({
      teamId: team.id,
      teamAbbr: team.abbr,
      gmName: team.gm.name,
      direction: dir,
      liveStance,
      marketTierLabel: gmProfile.marketTierLabel,
      gmArchetypeLabel: gmProfile.gmArchetypeLabel,
      tendencyNotes,
      accepted,
      valueGiven,
      valueReceived,
      ratio,
      threshold,
      comment,
    });
  }

  return {
    allAccepted: evaluations.length > 0 && evaluations.every((e) => e.accepted),
    evaluations,
  };
}

/**
 * Pure function that executes a validated 2-team or 3-team trade on a cloned teams array
 * and returns the updated teams plus a formatted LeagueTradeRecord.
 */
export function applyMultiTeamTrade(
  teams: Team[],
  proposal: MultiTeamTradeProposal,
  date: string,
  season: string,
  isAiGenerated: boolean,
  cba: CBAConfig = DEFAULT_EVAL_CBA
): { teams: Team[]; record: LeagueTradeRecord } {
  const nextTeams = structuredClone(teams);
  const teamMap = new Map(nextTeams.map((t) => [t.id, t]));
  const preTeamsMap = new Map(teams.map((t) => [t.id, t]));
  const tradeSeasonStart = Number(season.slice(0, 4)) || 2026;

  // Snapshot players being moved before mutating rosters
  const movedPlayers: { player: Player; fromId: string; toId: string }[] = [];
  for (const tr of proposal.playerTransfers) {
    const src = teamMap.get(tr.fromTeamId);
    const pl = src?.players.find((p) => p.id === tr.playerId);
    if (src && pl) {
      movedPlayers.push({ player: structuredClone(pl), fromId: tr.fromTeamId, toId: tr.toTeamId });
    }
  }

  // Phase 26 + 29: 트레이드 전 각 구단별 TPE 소진·생성 판정 (포이즌 필·트레이드 키커 매칭 일관 반영)
  const uniqueIds = [...new Set(proposal.teamIds)];
  const tpeUpdates = new Map<
    string,
    { usedTpeId?: string; inSalary: number; createdTpeAmount?: number; sourceName?: string }
  >();
  for (const tid of uniqueIds) {
    const preTeam = preTeamsMap.get(tid);
    if (!preTeam) continue;
    const outStd = movedPlayers.filter((m) => m.fromId === tid && !m.player.isTwoWay).map((m) => m.player);
    const inStd = movedPlayers.filter((m) => m.toId === tid && !m.player.isTwoWay).map((m) => m.player);
    const outMatches = outStd.map((p) => getPlayerTradeMatchingSalaries(p, cba, tradeSeasonStart));
    const inMatches = inStd.map((p) => getPlayerTradeMatchingSalaries(p, cba, tradeSeasonStart));
    const outSalary = outMatches.reduce((a, m) => a + m.outgoingMatching, 0);
    const inSalary = inMatches.reduce((a, m) => a + m.incomingMatching, 0);
    const outActual = outMatches.reduce((a, m) => a + m.actualPayrollOut, 0);
    const inActual = inMatches.reduce((a, m) => a + m.actualPayrollIn, 0);
    const postPayroll = preTeam.payroll - outActual + inActual;

    const normalMatch = calculateTeamMaxIncoming(
      preTeam,
      outMatches.map((m) => m.outgoingMatching),
      inMatches.map((m) => m.incomingMatching),
      cba,
      true
    );
    let usedTpeId: string | undefined;
    if (inSalary > normalMatch.maxIn && inSalary > 0) {
      const tpe = findBestTpeForAbsorption({
        team: preTeam,
        incomingSalary: inSalary,
        outgoingSalary: outActual,
        cba,
        currentDate: date,
        currentSeasonStartYear: tradeSeasonStart,
      });
      if (tpe) usedTpeId = tpe.id;
    }

    const tpeDiff = usedTpeId ? outSalary : outSalary - inSalary;
    const createdTpeAmount =
      tpeDiff >= 1_000_000 && preTeam.payroll >= cba.salaryCap && postPayroll >= cba.salaryCap
        ? tpeDiff
        : undefined;
    const leadOut = [...outStd].sort((a, b) => b.salary - a.salary)[0];
    tpeUpdates.set(tid, {
      usedTpeId,
      inSalary,
      createdTpeAmount,
      sourceName: leadOut?.name ?? `${preTeam.abbr} 트레이드`,
    });
  }

  // Remove outgoing players from source teams & clean starterIds
  for (const mv of movedPlayers) {
    const src = teamMap.get(mv.fromId)!;
    src.players = src.players.filter((p) => p.id !== mv.player.id);
    if (src.starterIds) {
      src.starterIds = src.starterIds.filter((id) => id !== mv.player.id);
    }
    if (!mv.player.isTwoWay) {
      src.payroll -= mv.player.salary;
    }
  }

  // Add incoming players to destination teams (with Phase 29 Trade Kicker trigger)
  for (const mv of movedPlayers) {
    const src = teamMap.get(mv.fromId)!;
    const dst = teamMap.get(mv.toId)!;
    // Phase 29: Trade Kicker 발동 (최대 15%, YOS 맥스 상한 준수, 1회 발동 후 중복 방지)
    const kicker = getPlayerTradeKickerInfo(mv.player, cba, tradeSeasonStart);
    let kickerTag = '';
    if (kicker.hasKicker) {
      mv.player.tradeKickerTriggered = true;
      if (kicker.effectiveBonus > 0) {
        mv.player.salary += kicker.effectiveBonus;
        if (mv.player.contractYears && mv.player.contractYears.length > 0) {
          mv.player.contractYears = mv.player.contractYears.map((cy) =>
            cy.seasonStartYear === tradeSeasonStart
              ? { ...cy, salary: cy.salary + kicker.effectiveBonus }
              : cy
          );
        }
        kickerTag = ` · ⚡ 트레이드 키커 +${kicker.kickerPct}% (+${formatMillions(kicker.effectiveBonus)}) 발동`;
      } else {
        kickerTag = ` · ⚡ TK ${kicker.kickerPct}% (맥스 상한 도달)`;
      }
    }

    // Phase 25 CBA: 트레이드 영입 선수 60일 연봉 합산 제한 부여 (단독 트레이드는 가능)
    mv.player.tradeRestriction = buildAcquiredAggregationRestriction(date);
    // 루키 계약 이후(YOS >= 4) 트레이드 시 원소속 DVPE 슈퍼맥스 자격 소멸
    if (getPlayerYos(mv.player, tradeSeasonStart) >= 4) {
      mv.player.dvpeEligibleTeamId = null;
    } else if (mv.player.dvpeEligibleTeamId === undefined || mv.player.dvpeEligibleTeamId === src.id) {
      // 루키 스케일 중 트레이드된 선수는 새 구단에서 DVPE 자격 승계 (실제 NBA CBA 규정)
      mv.player.dvpeEligibleTeamId = dst.id;
    }
    mv.player.contractHistory = [
      {
        season,
        date,
        teamAbbr: dst.abbr,
        type: 'trade',
        summary: `트레이드 이적 (${src.abbr} → ${dst.abbr} · ${mv.player.contract}${kickerTag})`,
        annualSalary: mv.player.salary,
      },
      ...(mv.player.contractHistory ?? []),
    ];
    const jerseyRes = assignJerseyNumberForTeam({
      player: mv.player,
      teamId: dst.id,
      existingRoster: dst.players,
      leagueRecords: createInitialLeagueRecordsState(),
    });
    mv.player.jerseyNumber = jerseyRes.jerseyNumber;
    dst.players.push(mv.player);
    if (!mv.player.isTwoWay) {
      dst.payroll += mv.player.salary;
    }
  }

  // Phase 29: Apply Cash Considerations transfers (non-payroll, tracked against annual $8.495M cap)
  const cashTransfers = proposal.cashTransfers ?? [];
  for (const ct of cashTransfers) {
    if (ct.amount <= 0) continue;
    const src = teamMap.get(ct.fromTeamId);
    const dst = teamMap.get(ct.toTeamId);
    if (!src || !dst) continue;
    const amt = Math.round(ct.amount);
    src.tradeCashSent = (src.tradeCashSent ?? 0) + amt;
    dst.tradeCashReceived = (dst.tradeCashReceived ?? 0) + amt;
  }

  // Transfer draft picks (including Phase 25 protected picks & swap rights)
  for (const pk of proposal.pickTransfers) {
    const src = teamMap.get(pk.fromTeamId);
    const dst = teamMap.get(pk.toTeamId);
    if (!src || !dst) continue;
    const srcBucket = pk.round === '1R' ? src.picks.firstRound : src.picks.secondRound;
    const dstBucket = pk.round === '1R' ? dst.picks.firstRound : dst.picks.secondRound;
    const yrNum = Number(pk.year);

    if (pk.round === '1R' && pk.isSwap) {
      // 픽 스왑 권리 부여: 송출 팀은 해당 연도 1R 픽을 유지하며 스왑 의무만 추가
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
      const prevDst = dstBucket[pk.year];
      dstBucket[pk.year] = prevDst ? `${prevDst} + ${src.abbr} 1R swap` : `${src.abbr} 1R swap`;
      continue;
    }

    const prot = pk.round === '1R' ? (pk.protection ?? 'unprotected') : 'unprotected';
    const isProtected = prot !== 'unprotected';
    const protTag = isProtected ? ` (${PICK_PROTECTION_META[prot].shortLabel})` : '';

    // 구조화된 픽 의무 저장 (보호 픽 또는 2028년 이후 모든 픽 트레이드)
    if (isProtected || yrNum >= 2028) {
      const ob = createStructuredPickObligation({
        year: yrNum,
        round: pk.round,
        originTeamId: src.id,
        recipientTeamId: dst.id,
        protection: prot,
        isSwap: false,
        date,
      });
      src.picks.obligations = [...(src.picks.obligations ?? []), ob];
    }

    if (isProtected) {
      const removed = removeOnePickFromSlot(srcBucket[pk.year], dst.abbr);
      srcBucket[pk.year] = removed.startsWith(`To ${dst.abbr}`) ? `To ${dst.abbr}${protTag}` : removed;
    } else {
      srcBucket[pk.year] = removeOnePickFromSlot(srcBucket[pk.year], dst.abbr);
    }
    const prevDst = dstBucket[pk.year];
    dstBucket[pk.year] = prevDst ? `${prevDst} + ${src.abbr} ${pk.round}${protTag}` : `${src.abbr} ${pk.round}${protTag}`;
  }

  // Recompute teamOvr & apply Phase 26 TPE consumption / creation for involved teams
  for (const tid of uniqueIds) {
    const t = teamMap.get(tid);
    if (!t) continue;
    t.teamOvr = computeTeamOvr(t.players);

    const upd = tpeUpdates.get(tid);
    if (upd && (upd.usedTpeId || upd.createdTpeAmount)) {
      let tpeList = getActiveTeamTpes(t, date);
      if (upd.usedTpeId) {
        tpeList = consumeTpeList(tpeList, upd.usedTpeId, upd.inSalary);
      }
      if (upd.createdTpeAmount) {
        tpeList = [
          ...tpeList,
          createTradeException({
            teamId: t.id,
            amount: upd.createdTpeAmount,
            createdDate: date,
            seasonStartYear: tradeSeasonStart,
            sourcePlayerName: upd.sourceName ?? `${t.abbr} 트레이드`,
          }),
        ];
      }
      t.tradeExceptions = tpeList;
    }
  }

  const summary: LeagueTradeTeamSummary[] = uniqueIds.map((tid) => {
    const recPlayers = movedPlayers
      .filter((m) => m.toId === tid)
      .map((m) => `${m.player.name} (${m.player.pos}, OVR ${m.player.ovr})`);
    const recPicks = proposal.pickTransfers
      .filter((pk) => pk.toTeamId === tid)
      .map((pk) => `${formatPickTransferLabel(pk)} (from ${pk.fromTeamId})`);
    const recCashTransfers = cashTransfers.filter((ct) => ct.toTeamId === tid && ct.amount > 0);
    const receivedCash = recCashTransfers.reduce((s, ct) => s + Math.round(ct.amount), 0);
    const sentCash = cashTransfers
      .filter((ct) => ct.fromTeamId === tid && ct.amount > 0)
      .reduce((s, ct) => s + Math.round(ct.amount), 0);
    for (const ct of recCashTransfers) {
      recPicks.push(`💵 현금 ${formatMillions(ct.amount)} (from ${ct.fromTeamId})`);
    }
    return {
      teamId: tid,
      receivedPlayers: recPlayers,
      receivedPicks: recPicks,
      ...(receivedCash > 0 ? { receivedCash } : {}),
      ...(sentCash > 0 ? { sentCash } : {}),
    };
  });

  // Build crisp headline highlighting top OVR player moved
  const topMoved = [...movedPlayers].sort((a, b) => b.player.ovr - a.player.ovr)[0];
  const isMulti = uniqueIds.length === 3;
  const teamJoin = uniqueIds.join(' · ');
  const headline = isMulti
    ? `[3팀 트레이드] ${teamJoin} — ${topMoved ? `${topMoved.player.name} ${topMoved.toId} 이적 포함` : '3각 딜 성사'}`
    : `${uniqueIds[0]} ↔ ${uniqueIds[1]} — ${topMoved ? `${topMoved.player.name} → ${topMoved.toId}` : '트레이드 성사'}`;

  const record: LeagueTradeRecord = {
    id: `tr-${date}-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    date,
    season,
    isMultiTeam: isMulti,
    isAiGenerated,
    teams: uniqueIds,
    headline,
    summary,
  };

  return { teams: nextTeams, record };
}
