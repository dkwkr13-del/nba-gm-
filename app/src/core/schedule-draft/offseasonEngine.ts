import type {
  CBAConfig,
  DraftContractType,
  DraftPickSlot,
  DraftProspect,
  FreeAgent,
  LotteryBoardEntry,
  OffseasonState,
  Player,
  PlayerProgressionChange,
  PlayerSeasonStats,
  PlayoffState,
  PreFaDecisionMap,
  PreseasonProgressionReport,
  StashedProspectRight,
  Team,
} from '../../types/game';
import { computeTeamOvr } from '../../utils/format';
import { ensurePlayer2KProfile } from '../match/badgeEngine';
import { resolveContractOnSeasonRollover } from '../cba/contractEngine';
import {
  buildExpiringFreeAgentMeta,
  buildFaPriorityProfile,
  computeFaMarketSalary,
} from '../cba/freeAgencyEngine';
import { computeTeamStaffSynergy } from '../cba/frontOfficeEngine';
import { evolvePlayerArchetype } from '../match/archetypeEngine';
import {
  advanceTeamCbaHistoryOnRollover,
  carryOverStretchedDeadCapOnRollover,
  getActiveTeamTpes,
  getPlayerYos,
} from '../cba/cbaRulesEngine';
import { createDraftRng, hydrateDraftClassArchetypes } from './draftArchetypeEngine';
import { getLatentHiddenArchetypes, hasHiddenArchetype, recordHiddenActivation } from '../match/hiddenArchetypeEngine';
import { assignJerseyNumberForTeam } from '../cba/jerseyNumberEngine';
import { createInitialLeagueRecordsState } from '../analytics/recordsEngine';
import { computeDeclinedQoUfaCapHold } from '../cba/offseasonOptionHubEngine';
import { applySecondApronPickDrops, resolveStructuredPickObligations } from '../cba/pickProtectionEngine';
import { computeRealisticPlayerProgression } from '../cba/progressionEngine';

/** Phase 22: 2K 프로필이 있는 선수만 HD 코드 조회 (레거시 목 선수 제외) */
function hiddenCodesOf(p: Pick<Player, 'subRatings' | 'hiddenArchetypes'> & Player): string[] {
  if (!p.subRatings && !p.hiddenArchetypes) return [];
  return getLatentHiddenArchetypes(p).map((h) => h.code);
}
import { advanceRookieCeilingForNewSeason, buildInitialRookieCeiling } from './scoutingEngine';

// 2026-27 rookie scale 1st round salaries (120% scale, picks 1..30)
const ROOKIE_SCALE_1R = [
  14_748_000, 13_195_320, 11_849_760, 10_683_720, 9_674_760,
  8_787_000, 8_021_640, 7_348_680, 6_754_800, 6_417_360,
  6_096_240, 5_791_680, 5_502_000, 5_227_200, 4_965_480,
  4_717_320, 4_481_280, 4_257_480, 4_065_720, 3_902_760,
  3_746_760, 3_597_120, 3_453_360, 3_315_360, 3_182_280,
  3_076_920, 2_988_120, 2_969_520, 2_948_280, 2_926_800,
];

export function getRookieScaleSalary(pickNumber: number, capGrowthMult = 1): number {
  const base = ROOKIE_SCALE_1R[Math.min(29, Math.max(0, pickNumber - 1))];
  return Math.round(base * capGrowthMult);
}

/**
 * 2023 CBA Second Round Pick Exception standard rookie salary (#31..#60).
 * Scales cleanly from ~92% of vetMinCapHit at #31 down to ~55% at #60.
 */
export function getSecondRoundSalary(pickNumber: number, cba: CBAConfig): number {
  const offset = Math.min(29, Math.max(0, pickNumber - 31));
  const mult = 0.92 - (offset / 29) * 0.37;
  return Math.round(cba.vetMinCapHit * mult);
}

/**
 * Resolves authentic 2027 NBA Draft 1st & 2nd Round pick protections and swaps
 * based on the final lottery (1R) and reverse regular-season record (2R) order.
 */
export function resolve2027DraftPickOwnership(
  order1R: string[],
  order2R: string[]
): DraftPickSlot[] {
  const slots1R: DraftPickSlot[] = order1R.map((tid, idx) => ({
    pickNumber: idx + 1,
    round: 1,
    originalTeamId: tid,
    ownerTeamId: tid,
  }));

  const slots2R: DraftPickSlot[] = order2R.map((tid, idx) => ({
    pickNumber: 31 + idx,
    round: 2,
    originalTeamId: tid,
    ownerTeamId: tid,
  }));

  const byOrig1 = new Map(slots1R.map((s) => [s.originalTeamId, s]));
  const byOrig2 = new Map(slots2R.map((s) => [s.originalTeamId, s]));

  const assignSlot = (slot: DraftPickSlot | undefined, newOwner: string, note: string) => {
    if (!slot) return;
    slot.ownerTeamId = newOwner;
    slot.viaNote = note;
  };

  // --- 2027 1st Round Protections & Swaps ---
  assignSlot(byOrig1.get('NYK'), 'BKN', 'from NYK (비보호)');
  assignSlot(byOrig1.get('ATL'), 'SAS', 'from ATL (비보호)');
  assignSlot(byOrig1.get('PHX'), 'HOU', 'from PHX (비보호)');

  // LAL 1R: 1-4 Own, 5-30 to MEM
  const lal1 = byOrig1.get('LAL');
  const lalConveyed1R = Boolean(lal1 && lal1.pickNumber >= 5);
  if (lal1) {
    if (lalConveyed1R) assignSlot(lal1, 'MEM', 'from LAL (5-30 보호 해제)');
    else lal1.viaNote = 'Top-4 보호 성공 (LAL 유지)';
  }

  // DAL 1R: 1-2 Own, 3-30 to CHA
  const dal1 = byOrig1.get('DAL');
  if (dal1) {
    if (dal1.pickNumber >= 3) assignSlot(dal1, 'CHA', 'from DAL (3-30 보호 해제)');
    else dal1.viaNote = 'Top-2 보호 성공 (DAL 유지)';
  }

  // MIA 1R: 1-14 Own, 15-30 to CHA
  const mia1 = byOrig1.get('MIA');
  if (mia1) {
    if (mia1.pickNumber >= 15) assignSlot(mia1, 'CHA', 'from MIA (15-30 보호 해제)');
    else mia1.viaNote = '로터리 보호 성공 (MIA 유지)';
  }

  // SAS 1R: 1-16 to SAC, 17-30 to OKC
  const sas1 = byOrig1.get('SAS');
  const sasTop16 = Boolean(sas1 && sas1.pickNumber <= 16);
  if (sas1) {
    if (sasTop16) assignSlot(sas1, 'SAC', 'from SAS (1-16 조건 충족)');
    else assignSlot(sas1, 'OKC', 'from SAS (17-30 → OKC)');
  }

  // HOU <-> BKN swap (HOU gets more favorable)
  const hou1 = byOrig1.get('HOU');
  const bkn1 = byOrig1.get('BKN');
  if (hou1 && bkn1 && bkn1.pickNumber < hou1.pickNumber) {
    assignSlot(bkn1, 'HOU', 'HOU 스왑 행사 (from BKN)');
    assignSlot(hou1, 'BKN', '스왑 교환 (from HOU)');
  }

  // MIL / NOP / ATL swap (more fav MIL/NOP to NOP, other to ATL 5-30; both to NOP if both 1-4)
  const mil1 = byOrig1.get('MIL');
  const nop1 = byOrig1.get('NOP');
  if (mil1 && nop1) {
    const [better, worse] = mil1.pickNumber < nop1.pickNumber ? [mil1, nop1] : [nop1, mil1];
    if (better.originalTeamId !== 'NOP') {
      assignSlot(better, 'NOP', `NOP 스왑 수령 (from ${better.originalTeamId})`);
    }
    if (worse.pickNumber <= 4) {
      if (worse.originalTeamId !== 'NOP') assignSlot(worse, 'NOP', `MIL/NOP Top-4 동반 → NOP`);
    } else {
      assignSlot(worse, 'ATL', `MIL/NOP 하위픽 (5-30 → ATL)`);
    }
  }

  // CLE / MIN / UTA(6-30) -> most fav to MEM, 2nd to UTA, least to PHX
  const cle1 = byOrig1.get('CLE');
  const min1 = byOrig1.get('MIN');
  const uta1 = byOrig1.get('UTA');
  if (cle1 && min1 && uta1) {
    if (uta1.pickNumber <= 5) {
      uta1.viaNote = 'Top-5 보호 성공 (UTA 유지)';
      const pair = [cle1, min1].sort((a, b) => a.pickNumber - b.pickNumber);
      assignSlot(pair[0], 'MEM', `CLE/MIN 상위픽 (from ${pair[0].originalTeamId})`);
      assignSlot(pair[1], 'PHX', `CLE/MIN 하위픽 (from ${pair[1].originalTeamId})`);
    } else {
      const trio = [cle1, min1, uta1].sort((a, b) => a.pickNumber - b.pickNumber);
      assignSlot(trio[0], 'MEM', `CLE/MIN/UTA 최상위 (from ${trio[0].originalTeamId})`);
      if (trio[1].originalTeamId !== 'UTA') {
        assignSlot(trio[1], 'UTA', `CLE/MIN/UTA 2순위 (from ${trio[1].originalTeamId})`);
      }
      assignSlot(trio[2], 'PHX', `CLE/MIN/UTA 하위픽 (from ${trio[2].originalTeamId})`);
    }
  }

  // OKC / LAC / DEN(6-30) / TOR multi-way swap
  const okc1 = byOrig1.get('OKC');
  const lac1 = byOrig1.get('LAC');
  const den1 = byOrig1.get('DEN');
  const tor1 = byOrig1.get('TOR');
  if (okc1 && lac1 && den1 && tor1) {
    if (den1.pickNumber <= 5) {
      den1.viaNote = 'Top-5 보호 성공 (DEN 유지)';
      const pair = [okc1, lac1].sort((a, b) => a.pickNumber - b.pickNumber);
      if (pair[0].originalTeamId !== 'OKC') {
        assignSlot(pair[0], 'OKC', `OKC 스왑 수령 (from ${pair[0].originalTeamId})`);
      }
      const lacTor = [pair[1], tor1].sort((a, b) => a.pickNumber - b.pickNumber);
      if (lacTor[0].originalTeamId !== 'LAC') {
        assignSlot(lacTor[0], 'LAC', `LAC 스왑 수령 (from ${lacTor[0].originalTeamId})`);
      }
      if (lacTor[1].originalTeamId !== 'TOR') {
        assignSlot(lacTor[1], 'TOR', `스왑 잔여픽 (from ${lacTor[1].originalTeamId})`);
      }
    } else {
      const pool3 = [okc1, lac1, den1].sort((a, b) => a.pickNumber - b.pickNumber);
      for (const topPick of pool3.slice(0, 2)) {
        if (topPick.originalTeamId !== 'OKC') {
          assignSlot(topPick, 'OKC', `OKC 상위 2장 (from ${topPick.originalTeamId})`);
        }
      }
      const lacTor = [pool3[2], tor1].sort((a, b) => a.pickNumber - b.pickNumber);
      if (lacTor[0].originalTeamId !== 'LAC') {
        assignSlot(lacTor[0], 'LAC', `LAC/TOR 상위픽 (from ${lacTor[0].originalTeamId})`);
      }
      if (lacTor[1].originalTeamId !== 'TOR') {
        assignSlot(lacTor[1], 'TOR', `스왑 잔여픽 (from ${lacTor[1].originalTeamId})`);
      }
    }
  }

  // --- 2027 2nd Round Key Conveyances & Swaps ---
  const assignPair2R = (idA: string, idB: string, betterOwner: string, worseOwner: string, label: string) => {
    const a = byOrig2.get(idA);
    const b = byOrig2.get(idB);
    if (!a || !b) return;
    const [better, worse] = a.pickNumber < b.pickNumber ? [a, b] : [b, a];
    if (better.originalTeamId !== betterOwner) assignSlot(better, betterOwner, `${label} 상위 (from ${better.originalTeamId})`);
    if (worse.originalTeamId !== worseOwner) assignSlot(worse, worseOwner, `${label} 하위 (from ${worse.originalTeamId})`);
  };

  assignPair2R('BOS', 'ORL', 'UTA', 'PHX', 'BOS/ORL');
  assignPair2R('BKN', 'DAL', 'WAS', 'MIL', 'BKN/DAL');
  assignPair2R('GSW', 'PHX', 'PHI', 'WAS', 'GSW/PHX');

  // POR / NOP 2R (more fav to CHA, less fav to POR or HOU if 56-60)
  const por2 = byOrig2.get('POR');
  const nop2 = byOrig2.get('NOP');
  if (por2 && nop2) {
    const [better, worse] = por2.pickNumber < nop2.pickNumber ? [por2, nop2] : [nop2, por2];
    assignSlot(better, 'CHA', `POR/NOP 상위 (from ${better.originalTeamId})`);
    if (worse.pickNumber >= 56) assignSlot(worse, 'HOU', `POR/NOP 56-60 → HOU`);
    else if (worse.originalTeamId !== 'POR') assignSlot(worse, 'POR', `POR/NOP 하위 (from ${worse.originalTeamId})`);
  }

  // OKC / HOU / IND / MIA 4-team 2R pool (+ SAS swap with 4th)
  const pool4 = ['OKC', 'HOU', 'IND', 'MIA']
    .map((id) => byOrig2.get(id))
    .filter((s): s is DraftPickSlot => Boolean(s))
    .sort((a, b) => a.pickNumber - b.pickNumber);
  if (pool4.length === 4) {
    assignSlot(pool4[0], 'PHI', `4팀 풀 1순위 (from ${pool4[0].originalTeamId})`);
    assignSlot(pool4[1], 'NOP', `4팀 풀 2순위 (from ${pool4[1].originalTeamId})`);
    assignSlot(pool4[2], 'NYK', `4팀 풀 3순위 (from ${pool4[2].originalTeamId})`);
    const sas2 = byOrig2.get('SAS');
    if (sas2) {
      const [b4, w4] = pool4[3].pickNumber < sas2.pickNumber ? [pool4[3], sas2] : [sas2, pool4[3]];
      if (b4.originalTeamId !== 'SAS') assignSlot(b4, 'SAS', `SAS 스왑 상위 (from ${b4.originalTeamId})`);
      if (w4.originalTeamId !== 'MIA') assignSlot(w4, 'MIA', `4팀 풀 잔여 (from ${w4.originalTeamId})`);
    }
  }

  // Direct 2R transfers
  assignSlot(byOrig2.get('CHI'), 'OKC', 'from CHI');
  assignSlot(byOrig2.get('CLE'), 'CHI', 'from CLE');
  assignSlot(byOrig2.get('WAS'), 'NYK', 'from WAS');
  assignSlot(byOrig2.get('DEN'), 'UTA', 'from DEN');
  assignSlot(byOrig2.get('MIN'), 'POR', 'from MIN');
  assignSlot(byOrig2.get('UTA'), 'IND', 'from UTA');
  assignSlot(byOrig2.get('LAC'), 'UTA', 'from LAC');
  assignSlot(byOrig2.get('MEM'), 'CHA', 'from MEM');

  const atl2 = byOrig2.get('ATL');
  if (atl2 && atl2.pickNumber >= 56) assignSlot(atl2, 'DAL', 'from ATL (56-60)');

  const lal2 = byOrig2.get('LAL');
  if (lal2) {
    if (lalConveyed1R) assignSlot(lal2, 'BKN', 'from LAL (1R 이관 연동)');
    else assignSlot(lal2, 'MEM', 'from LAL (1R 보호 대체)');
  }

  const cha2 = byOrig2.get('CHA');
  const sac2 = byOrig2.get('SAC');
  if (sasTop16) {
    assignSlot(cha2, 'OKC', 'from CHA (SAS 1-16 연동)');
    assignSlot(sac2, 'OKC', 'from SAC (SAS 1-16 연동)');
  } else {
    assignSlot(cha2, 'SAC', 'from CHA (SAS 17-30 연동)');
    assignSlot(sac2, 'CHA', 'from SAC (SAS 17-30 연동)');
  }

  return [...slots1R, ...slots2R];
}

/**
 * Applies any in-season trades recorded on team.picks[year] ("To XXX (traded)")
 * onto the generated 60 pick slots cleanly.
 */
function applyInSeasonTradedPicks(
  slots: DraftPickSlot[],
  teams: Team[],
  draftYear: number,
  structuredHandledKeys: Set<string>
): DraftPickSlot[] {
  const yr = String(draftYear);
  const validTeamIds = new Set(teams.map((t) => t.id));

  for (const round of [1, 2] as const) {
    for (const team of teams) {
      if (structuredHandledKeys.has(`${team.id}:${round}`)) continue;
      const desc = round === 1 ? team.picks.firstRound[yr] : team.picks.secondRound[yr];
      if (!desc) continue;
      const match = desc.match(/^To ([A-Z]{3}) \(traded\)$/);
      if (match && validTeamIds.has(match[1])) {
        const destId = match[1];
        const slot = slots.find((s) => s.round === round && s.ownerTeamId === team.id);
        if (slot) {
          slot.ownerTeamId = destId;
          slot.viaNote = `시즌 중 트레이드 (from ${team.abbr})`;
        }
      }
    }
  }
  return slots;
}

/**
 * Runs NBA-style weighted draft lottery for the 14 non-playoff teams (10 pure non-playoff + 4 Play-In losers)
 * plus reverse regular-season record for playoff teams (#15..#30) and 2nd Round (#31..#60),
 * resolving 2nd Apron #30 drops, 2027 actual pick protections/swaps,
 * 2028+ structured pick protections/rollovers/swaps, and legacy traded picks.
 */
export function runDraftLottery(
  teams: Team[],
  draftYear: number,
  prospects: DraftProspect[],
  options?: {
    playoffs?: PlayoffState | null;
    rng?: () => number;
    lotteryWeightsMode?: 'standard_2026' | 'anti_tanking_flat' | 'playin_boost';
  }
): OffseasonState {
  const rand = options?.rng ?? Math.random;
  const compareWorstFirst = (a: Team, b: Team): number => {
    const pctA = a.wins / Math.max(1, a.wins + a.losses);
    const pctB = b.wins / Math.max(1, b.wins + b.losses);
    if (pctA !== pctB) return pctA - pctB;
    return (a.pointsFor - a.pointsAgainst) - (b.pointsFor - b.pointsAgainst);
  };

  const byWorst = [...teams].sort(compareWorstFirst);
  const teamCount = byWorst.length;
  const lotteryMode = options?.lotteryWeightsMode ?? 'standard_2026';
  const weights =
    lotteryMode === 'anti_tanking_flat'
      ? [100, 100, 100, 95, 90, 85, 80, 75, 70, 65, 50, 40, 30, 20, 10, 10, 5, 5]
      : lotteryMode === 'playin_boost'
        ? [125, 125, 125, 110, 95, 80, 70, 55, 45, 35, 45, 35, 30, 25, 10, 10, 5, 5]
        : [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5, 5, 5, 5, 5];

  interface LotterySeedMeta {
    team: Team;
    source: 'non_playoff' | 'playin_loser';
    playInExitRound?: number; // 1 = 9/10 패배 즉시 탈락, 2 = 8시드 결정전 패배 탈락
    playInExitNote?: string;
  }

  let lotterySeedMetas: LotterySeedMeta[] = [];
  let playoffTeams: Team[] = [];
  const playInLotteryLogs: string[] = [];

  const po = options?.playoffs ?? null;
  const piE78 = po?.series.find((s) => s.id === 'pi-e-78');
  const piE910 = po?.series.find((s) => s.id === 'pi-e-910');
  const piE8th = po?.series.find((s) => s.id === 'pi-e-8th');
  const piW78 = po?.series.find((s) => s.id === 'pi-w-78');
  const piW910 = po?.series.find((s) => s.id === 'pi-w-910');
  const piW8th = po?.series.find((s) => s.id === 'pi-w-8th');

  const hasResolvedPlayIn = Boolean(
    po &&
      piE78?.winnerId &&
      piE910?.winnerId &&
      piE8th?.winnerId &&
      piW78?.winnerId &&
      piW910?.winnerId &&
      piW8th?.winnerId &&
      po.eastSeeds.length >= 10 &&
      po.westSeeds.length >= 10
  );

  if (hasResolvedPlayIn && po) {
    const teamMap = new Map(teams.map((t) => [t.id, t]));
    const loserOf = (s: NonNullable<typeof piE910>) =>
      s.winnerId === s.highSeedId ? s.lowSeedId : s.highSeedId;

    const seedLabelOf = (teamId: string, conf: 'East' | 'West') => {
      const arr = conf === 'East' ? po.eastSeeds : po.westSeeds;
      const idx = arr.indexOf(teamId);
      return idx >= 0 ? `${idx + 1}시드` : '';
    };

    const rawPlayInLosers: { id: string; exitRound: number; note: string }[] = [
      {
        id: loserOf(piE910!),
        exitRound: 1,
        note: `동부 ${seedLabelOf(loserOf(piE910!), 'East')} 플레이인 2차전 탈락`,
      },
      {
        id: loserOf(piW910!),
        exitRound: 1,
        note: `서부 ${seedLabelOf(loserOf(piW910!), 'West')} 플레이인 2차전 탈락`,
      },
      {
        id: loserOf(piE8th!),
        exitRound: 2,
        note: `동부 ${seedLabelOf(loserOf(piE8th!), 'East')} 8시드 결정전 탈락`,
      },
      {
        id: loserOf(piW8th!),
        exitRound: 2,
        note: `서부 ${seedLabelOf(loserOf(piW8th!), 'West')} 8시드 결정전 탈락`,
      },
    ];

    const playInLoserSet = new Set(rawPlayInLosers.map((x) => x.id));
    const playoffTeamIdSet = new Set<string>([
      ...po.eastSeeds.slice(0, 6),
      ...po.westSeeds.slice(0, 6),
      piE78!.winnerId!,
      piE8th!.winnerId!,
      piW78!.winnerId!,
      piW8th!.winnerId!,
    ]);

    // 1) 순수 비플레이오프팀 (동·서부 11위 이하 — 30구단 기준 10팀, 32구단 기준 12팀)
    const pureNonPlayoff = byWorst
      .filter((t) => !playoffTeamIdSet.has(t.id) && !playInLoserSet.has(t.id))
      .map((team): LotterySeedMeta => ({ team, source: 'non_playoff' }));

    // 2) 플레이인 탈락 4팀 (§8: 정규시즌 승률 역순 → 동률 시 이른 라운드 탈락팀 우선 → 득실차)
    const playInLosersSorted = rawPlayInLosers
      .map((item) => {
        const team = teamMap.get(item.id);
        return team
          ? ({
              team,
              source: 'playin_loser' as const,
              playInExitRound: item.exitRound,
              playInExitNote: item.note,
            })
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .sort((a, b) => {
        const pctA = a.team.wins / Math.max(1, a.team.wins + a.team.losses);
        const pctB = b.team.wins / Math.max(1, b.team.wins + b.team.losses);
        if (pctA !== pctB) return pctA - pctB;
        if ((a.playInExitRound ?? 2) !== (b.playInExitRound ?? 2)) {
          return (a.playInExitRound ?? 2) - (b.playInExitRound ?? 2);
        }
        return (a.team.pointsFor - a.team.pointsAgainst) - (b.team.pointsFor - b.team.pointsAgainst);
      });

    lotterySeedMetas = [...pureNonPlayoff, ...playInLosersSorted];
    playoffTeams = byWorst.filter((t) => playoffTeamIdSet.has(t.id));

    playInLotteryLogs.push(
      `🎰 [플레이인 로터리 편입 확정] 탈락 4구단 자동 배치: ${playInLosersSorted
        .map((m, i) => `#${pureNonPlayoff.length + i + 1} ${m.team.abbr} (${m.team.wins}승 · ${m.playInExitNote})`)
        .join(' · ')}`
    );
  } else {
    const lotteryCount =
      teamCount > 16 ? Math.min(teamCount - 16, 18) : Math.max(4, Math.floor(teamCount / 2));
    lotterySeedMetas = byWorst.slice(0, lotteryCount).map((team, idx) => ({
      team,
      source: idx >= Math.max(0, lotteryCount - 4) ? ('playin_loser' as const) : ('non_playoff' as const),
      playInExitNote: idx >= Math.max(0, lotteryCount - 4) ? '플레이인 구간 시드' : undefined,
    }));
    playoffTeams = byWorst.slice(lotteryCount);
  }

  const totalWeight = lotterySeedMetas.reduce((acc, _, idx) => acc + (weights[idx] ?? 5), 0);
  const remaining = lotterySeedMetas.map((meta, idx) => ({
    id: meta.team.id,
    meta,
    seed: idx + 1,
    w: weights[idx] ?? 5,
    oddsPct: Math.round(((weights[idx] ?? 5) / Math.max(1, totalWeight)) * 1000) / 10,
  }));
  const top4: typeof remaining = [];

  for (let draw = 0; draw < Math.min(4, remaining.length); draw++) {
    const sum = remaining.reduce((a, r) => a + r.w, 0);
    let r = rand() * sum;
    let chosenIdx = 0;
    for (let i = 0; i < remaining.length; i++) {
      r -= remaining[i].w;
      if (r <= 0) {
        chosenIdx = i;
        break;
      }
    }
    top4.push(remaining[chosenIdx]);
    remaining.splice(chosenIdx, 1);
  }

  const finalLotteryOrder = [...top4, ...remaining];
  const lotteryBoard: LotteryBoardEntry[] = finalLotteryOrder.map((entry, idx) => ({
    seed: entry.seed,
    finalPick: idx + 1,
    teamId: entry.id,
    teamAbbr: entry.meta.team.abbr,
    teamName: entry.meta.team.name,
    wins: entry.meta.team.wins,
    losses: entry.meta.team.losses,
    oddsPct: entry.oddsPct,
    source: entry.meta.source,
    playInExitNote: entry.meta.playInExitNote,
    movedUp: entry.seed - (idx + 1),
  }));

  // §8 플레이인 탈락팀 로터리 역전 이벤트 감지 (#11~#14 탈락팀이 Top 4 당첨 시)
  const miracleHit = lotteryBoard.find((b) => b.source === 'playin_loser' && b.finalPick <= 4);
  const playInLotteryMiracleNote = miracleHit
    ? `⚡ ${miracleHit.teamName}(${miracleHit.teamAbbr}), ${miracleHit.oddsPct.toFixed(1)}% 확률 역전! 플레이인 탈락팀(#${miracleHit.seed})의 기적적 전체 #${miracleHit.finalPick} 당첨!`
    : null;
  if (playInLotteryMiracleNote) {
    playInLotteryLogs.unshift(playInLotteryMiracleNote);
  }

  const order1R = [...finalLotteryOrder.map((r) => r.id), ...playoffTeams.map((t) => t.id)];
  const order2R = byWorst.map((t) => t.id);

  let pickSlots: DraftPickSlot[];
  if (draftYear === 2027 && teamCount === 30) {
    pickSlots = resolve2027DraftPickOwnership(order1R, order2R);
  } else {
    pickSlots = [
      ...order1R.map((tid, idx) => ({
        pickNumber: idx + 1,
        round: 1 as const,
        originalTeamId: tid,
        ownerTeamId: tid,
      })),
      ...order2R.map((tid, idx) => ({
        pickNumber: teamCount + 1 + idx,
        round: 2 as const,
        originalTeamId: tid,
        ownerTeamId: tid,
      })),
    ];
  }

  // Phase 25 Step 1: 2nd Apron 5년 중 3회 초과 팀의 동결 1R 픽을 1라운드 최하위(#30)로 이동
  const dropRes = applySecondApronPickDrops({ slots: pickSlots, teams, draftYear });
  pickSlots = dropRes.slots;

  // Phase 25 Step 2: 구조화된 픽 보호(이관/이월/2R전환) & 스왑 권리 해석
  const structRes = resolveStructuredPickObligations({ slots: pickSlots, teams, draftYear });
  pickSlots = structRes.slots;
  const structuredHandledKeys = new Set<string>();
  for (const t of teams) {
    for (const ob of t.picks.obligations ?? []) {
      if (ob.year === draftYear && ob.kind === 'conveyance') {
        structuredHandledKeys.add(`${ob.originTeamId}:${ob.round === '1R' ? 1 : 2}`);
      }
    }
  }

  // 레거시 단순 문자열 트레이드 호환 처리
  pickSlots = applyInSeasonTradedPicks(pickSlots, teams, draftYear, structuredHandledKeys);

  const pickResolutionLogs = [...playInLotteryLogs, ...dropRes.logs, ...structRes.logs];

  return {
    draftYear,
    stage: 'draft',
    draftOrder: pickSlots.map((s) => s.ownerTeamId),
    pickSlots,
    currentPickIdx: 0,
    availableProspects: [...prospects],
    selections: [],
    activeTradeOffers: [],
    udfaSignedIds: [],
    draftTradesCount: 0,
    pickResolutionLogs,
    rolloverObligations: structRes.rolloverObligations,
    lotteryBoard,
    playInLotteryMiracleNote,
  };
}

export type DraftTeamStance = 'rebuilding' | 'contender' | 'balanced';

export interface AiTeamDraftProfile {
  teamId: string;
  teamAbbr: string;
  stance: DraftTeamStance;
  stanceLabel: string;
  bpaWeightPct: number;
  needWeightPct: number;
  readinessWeightPct: number;
  posDepth: Record<'PG' | 'SG' | 'SF' | 'PF' | 'C', { count: number; bestOvr: number; deficitScore: number }>;
  topNeeds: ('PG' | 'SG' | 'SF' | 'PF' | 'C')[];
}

export interface AiMockDraftPickForecast {
  pickNumber: number;
  ownerTeamId: string;
  ownerTeamAbbr: string;
  ownerTeamName: string;
  isUserPick: boolean;
  stance: DraftTeamStance;
  stanceLabel: string;
  bpaWeightPct: number;
  needWeightPct: number;
  topNeeds: ('PG' | 'SG' | 'SF' | 'PF' | 'C')[];
  predictedProspectId: string;
  predictedProspectName: string;
  predictedPos: string;
  predictedArchetype: string;
  confidencePct: number;
  rationale: string;
  threatToUserBigBoard: boolean;
  tradeUpThreatNote?: string;
}

const POS_KEYS: ('PG' | 'SG' | 'SF' | 'PF' | 'C')[] = ['PG', 'SG', 'SF', 'PF', 'C'];

/**
 * Phase 32 P1-4: 팀 성적·기조·전력을 종합해 드래프트 스탠스(리빌딩/컨텐더/밸런스)와 포지션 결손(니즈)을 산출한다.
 */
export function evaluateTeamDraftProfile(team: Team): AiTeamDraftProfile {
  const gp = team.wins + team.losses;
  const winPct = gp > 0 ? team.wins / gp : (team.teamOvr - 70) / 22;
  const dir = (team.gm?.direction ?? '').toLowerCase();

  let stance: DraftTeamStance = 'balanced';
  if (
    dir.includes('rebuild') ||
    dir.includes('tank') ||
    dir.includes('youth') ||
    (gp >= 20 && winPct < 0.4) ||
    team.teamOvr <= 76
  ) {
    stance = 'rebuilding';
  } else if (
    dir.includes('contend') ||
    dir.includes('dynasty') ||
    dir.includes('win') ||
    (gp >= 20 && winPct >= 0.56) ||
    team.teamOvr >= 82
  ) {
    stance = 'contender';
  }

  const posDepth = {} as AiTeamDraftProfile['posDepth'];
  for (const k of POS_KEYS) {
    const matching = team.players.filter((p) => !p.isTwoWay && p.pos.includes(k));
    const bestOvr = matching.reduce((m, p) => Math.max(m, p.ovr), 0);
    const youngCore = matching.some((p) => p.age <= 24 && p.ovr >= 78);
    let deficitScore = 0;
    if (matching.length === 0) deficitScore += 9;
    else if (matching.length === 1) deficitScore += 5.5;
    else if (matching.length === 2) deficitScore += 2.2;
    else if (matching.length >= 4) deficitScore -= 2.5;

    if (bestOvr < 76) deficitScore += 4.5;
    else if (bestOvr < 80) deficitScore += 2.2;
    else if (bestOvr >= 88) deficitScore -= 3.0;

    if (stance === 'rebuilding' && !youngCore) deficitScore += 1.4;
    posDepth[k] = { count: matching.length, bestOvr, deficitScore: Math.round(deficitScore * 10) / 10 };
  }

  const topNeeds = [...POS_KEYS]
    .sort((a, b) => posDepth[b].deficitScore - posDepth[a].deficitScore)
    .slice(0, 2);

  if (stance === 'rebuilding') {
    return {
      teamId: team.id,
      teamAbbr: team.abbr,
      stance,
      stanceLabel: '리빌딩 · BPA/실링 최우선',
      bpaWeightPct: 72,
      needWeightPct: 16,
      readinessWeightPct: 12,
      posDepth,
      topNeeds,
    };
  }
  if (stance === 'contender') {
    return {
      teamId: team.id,
      teamAbbr: team.abbr,
      stance,
      stanceLabel: '컨텐더 · 포지션 니즈·즉시전력',
      bpaWeightPct: 38,
      needWeightPct: 36,
      readinessWeightPct: 26,
      posDepth,
      topNeeds,
    };
  }
  return {
    teamId: team.id,
    teamAbbr: team.abbr,
    stance,
    stanceLabel: '플레이인 경쟁 · 균형형',
    bpaWeightPct: 56,
    needWeightPct: 26,
    readinessWeightPct: 18,
    posDepth,
    topNeeds,
  };
}

function scoreProspectForTeam(
  team: Team,
  profile: AiTeamDraftProfile,
  pr: DraftProspect,
  idxInPool: number,
  pickNumber: number
): number {
  const primaryPos = POS_KEYS.find((k) => pr.pos.includes(k)) ?? 'SF';
  const secondaryPos = POS_KEYS.find((k) => k !== primaryPos && pr.pos.includes(k));
  const bestDeficit = Math.max(
    profile.posDepth[primaryPos].deficitScore,
    secondaryPos ? profile.posDepth[secondaryPos].deficitScore * 0.85 : -10
  );

  // Youth upside factor (rebuilders strongly favor 18~20yo high-ceiling prospects)
  const youthUpside = Math.max(0, (22 - pr.age) * 1.45);
  const bpaRaw = pr.potential * 0.72 + pr.ovr * 0.28 + youthUpside;
  const readinessRaw = pr.ovr * 1.05 + (pr.age >= 20 ? 1.8 : 0);
  const needRaw = 75 + bestDeficit * 2.4;

  // Top-3 picks always lean heavily toward BPA even for contenders
  const topPickBpaFloor = pickNumber <= 3 ? 0.22 : pickNumber <= 7 ? 0.1 : 0;
  const wBpa = Math.min(0.88, profile.bpaWeightPct / 100 + topPickBpaFloor);
  const remain = 1 - wBpa;
  const origNonBpa = Math.max(1, profile.needWeightPct + profile.readinessWeightPct);
  const wNeed = remain * (profile.needWeightPct / origNonBpa);
  const wReady = remain * (profile.readinessWeightPct / origNonBpa);

  const composite = bpaRaw * wBpa + needRaw * wNeed + readinessRaw * wReady;
  const rankAnchor = -idxInPool * (pickNumber <= 5 ? 0.55 : 0.35);

  // Deterministic slight team-specific board flavor
  let h = pickNumber * 31 + idxInPool * 17;
  for (let i = 0; i < team.id.length; i++) h = (h * 33 + team.id.charCodeAt(i)) >>> 0;
  const boardNoise = ((h % 7) - 3) * (pickNumber <= 3 ? 0.25 : 0.55);

  return composite + rankAnchor + boardNoise;
}

/**
 * Selects a prospect for an AI team using Phase 32 Team-Context BPA vs Positional Needs & Immediate Readiness.
 */
export function chooseAiDraftProspect(
  team: Team,
  availableProspects: DraftProspect[],
  pickNumber: number
): DraftProspect {
  if (availableProspects.length <= 1) return availableProspects[0];
  const poolSize = pickNumber <= 3 ? 4 : pickNumber <= 14 ? 7 : 10;
  const candidates = availableProspects.slice(0, Math.min(poolSize, availableProspects.length));
  const profile = evaluateTeamDraftProfile(team);

  let best = candidates[0];
  let bestScore = -Infinity;

  for (let idx = 0; idx < candidates.length; idx++) {
    const pr = candidates[idx];
    const total = scoreProspectForTeam(team, profile, pr, idx, pickNumber);
    if (total > bestScore) {
      bestScore = total;
      best = pr;
    }
  }

  return best;
}

/**
 * Phase 32 P1-4: 1라운드(최대 14~30순위) AI 모의 드래프트 예측 보드 & 라이벌 트레이드-업 위협 레이더 산출.
 * (숨김 POT/HD 원본 숫자는 절대 반환하지 않음)
 */
export function buildAiMockDraftBoard(params: {
  teams: Team[];
  prospects: DraftProspect[];
  pickSlots?: DraftPickSlot[];
  userTeamId: string | null;
  bigBoardIds?: string[];
  limit?: number;
}): AiMockDraftPickForecast[] {
  const { teams, prospects, pickSlots, userTeamId, bigBoardIds = [], limit = 14 } = params;
  if (teams.length === 0 || prospects.length === 0) return [];

  const teamMap = new Map(teams.map((t) => [t.id, t]));
  const bigBoardSet = new Set(bigBoardIds);

  const orderedOwners: { pickNumber: number; ownerTeamId: string }[] =
    pickSlots && pickSlots.length > 0
      ? pickSlots.slice(0, limit).map((s) => ({ pickNumber: s.pickNumber, ownerTeamId: s.ownerTeamId }))
      : [...teams]
          .sort((a, b) => {
            const pa = a.wins / Math.max(1, a.wins + a.losses);
            const pb = b.wins / Math.max(1, b.wins + b.losses);
            if (pa !== pb) return pa - pb;
            return a.teamOvr - b.teamOvr;
          })
          .slice(0, limit)
          .map((t, idx) => ({ pickNumber: idx + 1, ownerTeamId: t.id }));

  const remaining = [...prospects];
  const forecasts: AiMockDraftPickForecast[] = [];

  for (const slot of orderedOwners) {
    if (remaining.length === 0) break;
    const team = teamMap.get(slot.ownerTeamId);
    if (!team) continue;
    const profile = evaluateTeamDraftProfile(team);
    const pool = remaining.slice(0, Math.min(slot.pickNumber <= 3 ? 4 : 8, remaining.length));
    const scored = pool
      .map((pr, idx) => ({
        pr,
        score: scoreProspectForTeam(team, profile, pr, idx, slot.pickNumber),
      }))
      .sort((a, b) => b.score - a.score);

    const top = scored[0];
    const second = scored[1];
    const margin = second ? Math.max(0.2, top.score - second.score) : 3.5;
    const confidencePct = Math.max(42, Math.min(91, Math.round(52 + margin * 7.5)));

    const matchesNeed = profile.topNeeds.some((n) => top.pr.pos.includes(n));
    const rationale =
      profile.stance === 'rebuilding'
        ? matchesNeed
          ? `리빌딩 최상위 실링(BPA) + 결손 포지션(${profile.topNeeds[0]}) 동시 충족`
          : `포지션 중복보다 최상위 실링(BPA ${profile.bpaWeightPct}%) 우선 지명 예상`
        : profile.stance === 'contender'
          ? matchesNeed
            ? `컨텐더 급선무(${profile.topNeeds[0]}) 보강 및 즉시 로테이션 투입 가능`
            : `즉시 전력 완성도(${profile.readinessWeightPct}%)와 전술 핏 기준 최선 선택`
          : matchesNeed
            ? `밸런스형 구단의 니즈(${profile.topNeeds[0]})·성장성 균형 픽`
            : `잔여 풀 내 종합 가치 최상위 유망주 확보 예상`;

    const isUserPick = team.id === userTeamId;
    const threatToUserBigBoard = !isUserPick && bigBoardSet.has(top.pr.id);

    // Check if next-tier contender behind this slot has an urgent overlapping need -> trade-up threat
    let tradeUpThreatNote: string | undefined;
    if (threatToUserBigBoard) {
      tradeUpThreatNote = `⚠️ 관심 빅보드 타겟(${top.pr.name}) 선점 유력 — 트레이드-업 검토 필요`;
    } else if (!isUserPick && slot.pickNumber <= 10 && matchesNeed && profile.stance === 'contender') {
      tradeUpThreatNote = `${team.abbr}의 ${profile.topNeeds[0]} 니즈 강렬 · 상위 지명권 점프 가능성`;
    }

    forecasts.push({
      pickNumber: slot.pickNumber,
      ownerTeamId: team.id,
      ownerTeamAbbr: team.abbr,
      ownerTeamName: team.name,
      isUserPick,
      stance: profile.stance,
      stanceLabel: profile.stanceLabel,
      bpaWeightPct: profile.bpaWeightPct,
      needWeightPct: profile.needWeightPct,
      topNeeds: profile.topNeeds,
      predictedProspectId: top.pr.id,
      predictedProspectName: top.pr.name,
      predictedPos: top.pr.pos,
      predictedArchetype: top.pr.archetype,
      confidencePct,
      rationale,
      threatToUserBigBoard,
      tradeUpThreatNote,
    });

    const removeIdx = remaining.findIndex((p) => p.id === top.pr.id);
    if (removeIdx >= 0) remaining.splice(removeIdx, 1);
  }

  return forecasts;
}

export function prospectToPlayer(
  prospect: DraftProspect,
  teamAbbr: string,
  pickNumber: number,
  draftYear: number,
  salary: number,
  contractType: DraftContractType = 'rookie_scale_1r'
): Player {
  const isTwoWay = contractType === 'two_way';
  const isStash = contractType === 'draft_and_stash';
  const isRound1 = pickNumber >= 1 && pickNumber <= 30 && contractType === 'rookie_scale_1r';
  const isUdfa = pickNumber <= 0;

  const contract = isStash
    ? `Draft & Stash (${draftYear} #${pickNumber})`
    : isTwoWay
      ? `2yr/TW (${draftYear}-${String(draftYear + 2).slice(2)})`
      : isRound1
        ? `4yr/RS (${draftYear}-${String(draftYear + 4).slice(2)}) TO`
        : `3yr/2R-Exc (${draftYear}-${String(draftYear + 3).slice(2)}) TO`;

  const draftLabel = isUdfa
    ? `${draftYear} UDFA`
    : pickNumber <= 30
      ? `${draftYear} R1 #${pickNumber}`
      : `${draftYear} R2 #${pickNumber}`;

  const idPrefix = isUdfa
    ? `${teamAbbr.toLowerCase()}-udfa-${draftYear}-${prospect.id.slice(-8)}`
    : `${teamAbbr.toLowerCase()}-rookie-${draftYear}-${pickNumber}`;

  const rookieSeed: Player = {
    id: idPrefix,
    name: prospect.name,
    pos: prospect.pos,
    age: prospect.age,
    yos: 0,
    dvpeEligibleTeamId: teamAbbr,
    salary,
    contract,
    draft: draftLabel,
    isTwoWay,
    isExpiring: false,
    ovr: prospect.ovr,
    ratings: prospect.ratings,
    subRatings: prospect.subRatings,
    badges: prospect.badges,
    hiddenProfile: prospect.hiddenProfile ? { ...prospect.hiddenProfile, tendencies: { ...prospect.hiddenProfile.tendencies } } : undefined,
    injury: null,
    rookieMeta: buildInitialRookieCeiling(prospect, draftYear, isUdfa ? 61 : pickNumber),
    fatigue: 0,
    loadManagement: 'normal',
    contractHistory: [
      {
        season: `${draftYear}-${String(draftYear + 1).slice(2)}`,
        date: `${draftYear}-06-25`,
        teamAbbr,
        type: 'draft',
        summary: isUdfa ? `언드래프트(UDFA) 투웨이 입단 (${contract})` : `${draftLabel} 지명 계약 (${contract})`,
        annualSalary: salary,
      },
    ],
  };
  const hydrated = ensurePlayer2KProfile(rookieSeed);
  if (!prospect.hiddenProfile) {
    // 레거시(아키타입 미적용) 신인: 기존 규칙 유지
    hydrated.hiddenProfile.potential = Math.max(hydrated.hiddenProfile.potential, prospect.potential);
  }
  return {
    ...rookieSeed,
    subRatings: hydrated.subRatings,
    badges: hydrated.badges,
    hiddenProfile: hydrated.hiddenProfile,
  };
}

const FIRST_NAMES = [
  'Marcus', 'Jalen', 'Devon', 'Caleb', 'Isaiah', 'Noah', 'Elijah', 'Xavier', 'Malik', 'Trey',
  'Luka', 'Matteo', 'Soren', 'Kobe', 'Darius', 'Bryce', 'Cameron', 'Jayden', 'Amari', 'Zion',
  'Andre', 'Julian', 'Kieran', 'Dante', 'Roman', 'Nikola', 'Theo', 'Myles', 'Gavin', 'Tyrese',
];
const LAST_NAMES = [
  'Vance', 'Brooks', 'Mercer', 'Holloway', 'Sterling', 'Kovacs', 'Diallo', 'Bautista', 'Thornton', 'Caldwell',
  'Mendoza', 'Sorensen', 'Okonkwo', 'Whitaker', 'Reyes', 'Frazier', 'Keller', 'Vaughn', 'Delgado', 'Sutton',
  'Novak', 'Alvarez', 'Hargrove', 'Benson', 'Petrovic', 'Cummings', 'Galloway', 'Osei', 'Pritchard', 'Langford',
];
const POSITIONS = ['PG', 'SG', 'SF', 'PF', 'C', 'PG/SG', 'SG/SF', 'SF/PF', 'PF/C'];

export function generateFutureDraftClass(draftYear: number): DraftProspect[] {
  const list: DraftProspect[] = [];
  const rand = createDraftRng(draftYear * 9973 + 31);
  for (let i = 1; i <= 75; i++) {
    const fn = FIRST_NAMES[(i * 7 + draftYear) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 11 + draftYear * 3 + Math.floor(i / 30)) % LAST_NAMES.length];
    const suffix = i > 60 ? ' Jr.' : '';
    const name = `${fn} ${ln}${suffix}`;
    const pos = POSITIONS[(i + draftYear) % POSITIONS.length];
    const age = 18 + (i % 4);
    const baseOvr =
      i <= 3
        ? 80 - (i - 1) * 1.2
        : i <= 14
          ? 77 - (i - 4) * 0.4
          : i <= 30
            ? 72.0 - (i - 15) * 0.22
            : 66.2 - (i - 31) * 0.09;
    const ovr = Math.max(62, Math.min(82, Math.round(baseOvr + (rand() - 0.5) * 2.4)));
    const basePot =
      i <= 3
        ? 92 - (i - 1) * 1.3
        : i <= 10
          ? 87 - (i - 4) * 0.65
          : i <= 30
            ? 80.5 - (i - 11) * 0.22
            : 72.5 - (i - 31) * 0.08 + (i % 13 === 0 ? 6 : 0);
    const pot = Math.max(ovr + 2, Math.min(94, Math.round(basePot + (rand() - 0.5) * 3)));
    list.push({
      id: `d${draftYear}-${i}`,
      rank: i,
      name,
      pos,
      age,
      measurements: pos.includes('C') ? '211cm / 106kg' : pos.includes('F') ? '203cm / 98kg' : '193cm / 88kg',
      origin: i % 4 === 0 ? 'Europe / Overseas' : 'NCAA Division I',
      archetype: i <= 5 ? 'Franchise Upside' : i <= 14 ? 'Lottery Starter' : i <= 30 ? '1R Two-Way Role' : '2R Developmental Prospect',
      potentialLabel: pot >= 90 ? 'Ceiling A+ / Floor B-' : pot >= 84 ? 'Ceiling A / Floor C+' : 'Ceiling B+ / Floor C',
      summary:
        i <= 5
          ? '폭발적 재능으로 최상위 지명이 점쳐지는 특급 유망주'
          : i <= 14
            ? '즉시 전력감과 성장성을 겸비한 로터리 유력 후보'
            : i <= 30
              ? '팀 전술에 활력을 불어넣을 1라운드 잠재력 유망주'
              : '수비 에너지와 성장 업사이드를 노려볼 2라운드·투웨이 유망주',
      ovr,
      potential: pot,
      ratings: {
        off: Math.min(95, Math.max(58, ovr + Math.round((rand() - 0.4) * 6))),
        def: Math.min(95, Math.max(58, ovr + Math.round((rand() - 0.4) * 6))),
        sht: Math.min(95, Math.max(56, ovr + Math.round((rand() - 0.4) * 8))),
        ply: Math.min(95, Math.max(54, ovr + Math.round((rand() - 0.4) * 8))),
        ath: Math.min(96, Math.max(60, ovr + 3 + Math.round((rand() - 0.5) * 6))),
        iq: Math.min(92, Math.max(56, ovr - 2 + Math.round((rand() - 0.5) * 6))),
      },
    });
  }
  // Phase 22: 아키타입 템플릿 + 30종 세부 능력치 + 비공개 붐/버스트 잠재력
  return hydrateDraftClassArchetypes(list, draftYear, { respectDocCodes: false });
}

/**
 * Advances all 30 teams by 1 NBA season:
 * - Ages players +1, applies Phase 19 30-attribute & 36-badge growth/decline, retires age 39+
 * - Moves expiring contracts to FA pool, bumps CBA cap by +7%
 * - Resets W-L records for new season
 */
export function rolloverToNextSeason(
  teams: Team[],
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  nextYearStart: number,
  capGrowthRatePct = 7,
  options?: {
    userTeamId?: string | null;
    trainingFacilityLevel?: number;
    playerStats?: Record<string, PlayerSeasonStats>;
    preFaDecisions?: PreFaDecisionMap;
  }
): {
  teams: Team[];
  freeAgents: FreeAgent[];
  cba: CBAConfig;
  retiredNames: string[];
  retiredPlayers: { id: string; name: string; teamId: string; ovr: number }[];
  progressionChanges: PlayerProgressionChange[];
  /** Phase 25: 2nd Apron 7년 뒤 1R 픽 동결 / 30순위 강등 / 동결 해제 로그 */
  cbaEvents: string[];
} {
  const clampedGrowth = Math.max(3, Math.min(10, capGrowthRatePct));
  const capFactor = 1 + clampedGrowth / 100;
  const newCba: CBAConfig = {
    salaryFloor: Math.round(cba.salaryFloor * capFactor),
    salaryCap: Math.round(cba.salaryCap * capFactor),
    luxuryTax: Math.round(cba.luxuryTax * capFactor),
    firstApron: Math.round(cba.firstApron * capFactor),
    secondApron: Math.round(cba.secondApron * capFactor),
    nonTaxMle: Math.round(cba.nonTaxMle * capFactor),
    taxMle: Math.round(cba.taxMle * capFactor),
    roomMle: Math.round(cba.roomMle * capFactor),
    bae: Math.round(cba.bae * capFactor),
    twoWaySalary: Math.round(cba.twoWaySalary * capFactor),
    vetMinCapHit: Math.round(cba.vetMinCapHit * capFactor),
    tradeCashLimit: Math.round(cba.tradeCashLimit * capFactor),
  };

  const retiredNames: string[] = [];
  const retiredPlayers: { id: string; name: string; teamId: string; ovr: number }[] = [];
  const progressionChanges: PlayerProgressionChange[] = [];
  const cbaEvents: string[] = [];
  const nextFAs: FreeAgent[] = [];
  const endingSeasonStartYear = nextYearStart - 1;
  const rolloverDate = `${nextYearStart}-07-01`;
  const nextSeasonLabel = `${nextYearStart}-${String((nextYearStart + 1) % 100).padStart(2, '0')}`;
  for (const f of freeAgents) {
    const pseudoPlayer: Player = {
      id: f.id,
      name: f.name,
      pos: f.pos,
      age: f.age,
      salary: f.askingSalary,
      contract: f.expectedDeal,
      draft: f.draft,
      isTwoWay: false,
      isExpiring: true,
      ovr: f.ovr,
      ratings: f.ratings,
      subRatings: f.subRatings,
      badges: f.badges,
      hiddenProfile: f.hiddenProfile,
      injury: null,
      rookieMeta: f.rookieMeta,
      archetypeState: f.archetypeState,
      hiddenArchetypes: f.hiddenArchetypes,
    };
    const faProg = computeRealisticPlayerProgression({ player: pseudoPlayer, hiddenCodes: hiddenCodesOf(pseudoPlayer) });
    if (faProg.shouldRetire) continue;

    const nextAge = f.age + 1;
    const nextOvr = faProg.nextOvr;
    const nextAsking = computeFaMarketSalary(nextOvr, nextAge, newCba);
    const nextRookieMeta = advanceRookieCeilingForNewSeason(pseudoPlayer, nextOvr, faProg.ovrDelta);
    const faEvo = evolvePlayerArchetype(
      pseudoPlayer,
      { ...pseudoPlayer, age: nextAge, ovr: nextOvr, ratings: faProg.nextRatings, subRatings: faProg.nextSubRatings, badges: faProg.nextBadges },
      nextSeasonLabel
    );
    const faHidden = pseudoPlayer.hiddenArchetypes ?? (hiddenCodesOf(pseudoPlayer).length > 0 ? getLatentHiddenArchetypes(pseudoPlayer) : undefined);
    nextFAs.push({
      ...f,
      age: nextAge,
      ovr: nextOvr,
      ratings: faProg.nextRatings,
      subRatings: faProg.nextSubRatings,
      badges: faProg.nextBadges,
      hiddenProfile: f.hiddenProfile,
      askingSalary: nextAsking,
      expectedDeal:
        nextAsking <= newCba.vetMinCapHit * 1.15
          ? '베테랑 미니멈'
          : `연 $${(nextAsking / 1_000_000).toFixed(1)}M 수준`,
      prevTeamId: undefined,
      prevSalary: undefined,
      isRfa: false,
      qoExtended: false,
      qoSalary: undefined,
      birdRights: 'none' as const,
      capHold: 0,
      renounced: false,
      priorities: buildFaPriorityProfile(f.id, nextOvr, nextAge, false),
      rookieMeta: nextRookieMeta,
      archetypeState: faEvo.state,
      hiddenArchetypes: faHidden,
    });
  }

  const statsMap = options?.playerStats;
  const nextTeams = teams.map((t) => {
    const devBoost = t.staff ? Math.round(computeTeamStaffSynergy(t).devBonus * 0.6) : 0;
    const facilityYouthBonus =
      options?.userTeamId && t.id === options.userTeamId && (options.trainingFacilityLevel ?? 2) >= 4
        ? 1
        : 0;
    const keptPlayers: Player[] = [];
    // Phase 22 HD-13 멘토 촉매자: 30세+ 베테랑 보유 시 팀 25세 이하 성장 가속
    const mentor = t.players.find(
      (mp) => mp.age >= 30 && (mp.subRatings || mp.hiddenArchetypes) && hasHiddenArchetype(mp, 'HD-13')
    );
    let mentorUsed = false;
    for (const p of t.players) {
      // Phase 24: 방금 당해 6월 드래프트로 합류한 신인은 첫 NBA 시즌을 치르기 전에
      // 나이+1 · 오프시즌 성장 · 계약 연수 차감이 선반영되지 않도록 그대로 유지한다.
      if (p.rookieMeta && p.rookieMeta.draftYear === nextYearStart && p.rookieMeta.yearsPro === 0) {
        const carriedHidden = hiddenCodesOf(p).length > 0 ? getLatentHiddenArchetypes(p) : p.hiddenArchetypes;
        keptPlayers.push({
          ...p,
          fatigue: 0,
          hiddenArchetypes: carriedHidden,
        });
        continue;
      }
      const nextAge = p.age + 1;
      const st = statsMap?.[p.id];
      const seasonMpg = st && st.gp > 0 ? st.min / st.gp : statsMap ? 0 : undefined;
      const seasonGp = st ? st.gp : statsMap ? 0 : undefined;
      const prog = computeRealisticPlayerProgression({
        player: p,
        devBoost,
        facilityYouthBonus,
        seasonMpg,
        seasonGp,
        gLeagueGp: p.gLeagueStats?.gp ?? 0,
        hiddenCodes: hiddenCodesOf(p),
        mentorBoost: Boolean(mentor) && mentor!.id !== p.id,
      });
      if (mentor && mentor.id !== p.id && nextAge <= 25 && prog.ovrDelta > 0) mentorUsed = true;

      if (prog.shouldRetire) {
        retiredNames.push(`${p.name} (${t.abbr})`);
        retiredPlayers.push({ id: p.id, name: p.name, teamId: t.id, ovr: p.ovr });
        continue;
      }

      const nextOvr = prog.nextOvr;
      const actualDelta = prog.ovrDelta;
      const nextRookieMeta = advanceRookieCeilingForNewSeason(p, nextOvr, actualDelta);

      // Mark injury history entries as agingApplied so the same past injury never penalizes ATH/DEF again
      const nextInjuryHistory = (p.injuryHistory ?? []).map((h) =>
        h.gamesMissed >= 15 ? { ...h, agingApplied: true } : h
      );

      // Carry over late-season season-ending injuries (e.g. Jan~May ACL/Achilles) as realistic opening-month rehab
      let carryoverInjury: Player['injury'] = null;
      let openerMinuteCap = 0;
      let openerReinjGames = 0;
      let openerReinjPenalty = 0;

      if (p.injury?.severity === 'season') {
        nextInjuryHistory.unshift({
          date: p.injury.occurredDate ?? `${nextYearStart}-02-01`,
          injury: p.injury.injury,
          gamesMissed: p.injury.baseGamesOut ?? p.injury.gamesOut ?? 60,
          rehabProtocol: 'standard',
          agingApplied: true,
        });
        const occurredLate =
          Boolean(p.injury.occurredDate && p.injury.occurredDate >= `${nextYearStart}-01-01`);
        if (occurredLate) {
          const carryGames = p.injury.occurredDate! >= `${nextYearStart}-03-01` ? 22 : 14;
          carryoverInjury = {
            team: t.abbr,
            injury: `${p.injury.injury} (전 시즌 장기 재활 이월)`,
            status: `${carryGames}경기 결장 예정 · 표준 재활`,
            severity: 'long',
            gamesOut: carryGames,
            baseGamesOut: carryGames,
            occurredDate: p.injury.occurredDate,
            rehabProtocol: 'standard',
            reinjuryRiskBonus: 0,
          };
        } else {
          // Early-season tear fully recovered by October, starts season on cautious ramp-up
          openerMinuteCap = 5;
          openerReinjGames = 6;
          openerReinjPenalty = 8;
        }
      }

      const rolloverContract = resolveContractOnSeasonRollover(p, nextYearStart, newCba);

      // Phase 22: 시즌 종료 아키타입 진화 (성장·쇠퇴 반영) + HD 기록 유지
      const evo = evolvePlayerArchetype(
        p,
        { ...p, age: nextAge, ovr: nextOvr, ratings: prog.nextRatings, subRatings: prog.nextSubRatings, badges: prog.nextBadges },
        nextSeasonLabel
      );
      const carriedHidden: Player = { ...p };
      if (hiddenCodesOf(p).length > 0) carriedHidden.hiddenArchetypes = getLatentHiddenArchetypes(p);
      for (const code of prog.hiddenTriggered) recordHiddenActivation(carriedHidden, code, `${nextYearStart}-07-01`);

      const nextYos = getPlayerYos(p, endingSeasonStartYear) + 1;
      const nextTradeRestriction =
        p.tradeRestriction && p.tradeRestriction.untilDate > rolloverDate ? p.tradeRestriction : undefined;

      if (rolloverContract.becomesFreeAgent && !p.isTwoWay) {
        const faMeta = buildExpiringFreeAgentMeta({ ...p, ovr: nextOvr, yos: nextYos }, t.id, newCba);
        const preDec =
          !options?.userTeamId || t.id === options.userTeamId
            ? options?.preFaDecisions?.[p.id]
            : undefined;
        const isRenounced = preDec === 'renounce';
        const isDeclinedQo = !isRenounced && preDec === 'decline_qo' && faMeta.isRfa;
        const finalIsRfa = isRenounced || isDeclinedQo ? false : faMeta.isRfa;
        const finalQoExtended = isRenounced || isDeclinedQo ? false : faMeta.qoExtended;
        const finalCapHold = isRenounced
          ? 0
          : isDeclinedQo
            ? computeDeclinedQoUfaCapHold(p.salary, faMeta.birdRights, newCba)
            : faMeta.capHold;
        const birdLabel =
          faMeta.birdRights === 'full_bird'
            ? '풀 버드권'
            : faMeta.birdRights === 'early_bird'
              ? '얼리 버드권'
              : '논-버드';
        const faNote = isRenounced
          ? `${t.abbr} 6/29 버드권·캡 홀드 포기 UFA`
          : isDeclinedQo
            ? `${t.abbr} 6/29 QO 미제시 → UFA 전환 (${birdLabel})`
            : finalIsRfa
              ? `${t.abbr} 루키 스케일 만료 RFA (QO 부여)`
              : `${t.abbr} 계약 만료 UFA (${birdLabel})`;
        nextFAs.push({
          id: `fa-${nextYearStart}-${p.id}`,
          name: p.name,
          pos: p.pos,
          age: nextAge,
          yos: nextYos,
          accolades: p.accolades,
          dvpeEligibleTeamId: p.dvpeEligibleTeamId,
          expectedDeal: faMeta.expectedDeal,
          askingSalary: faMeta.askingSalary,
          draft: p.draft,
          note: faNote,
          ovr: nextOvr,
          ratings: prog.nextRatings,
          subRatings: prog.nextSubRatings,
          badges: prog.nextBadges,
          hiddenProfile: p.hiddenProfile,
          prevTeamId: t.id,
          prevSalary: p.salary,
          isRfa: finalIsRfa,
          qoExtended: finalQoExtended,
          qoSalary: finalIsRfa ? faMeta.qoSalary : undefined,
          birdRights: isRenounced ? 'none' : faMeta.birdRights,
          capHold: finalCapHold,
          renounced: isRenounced,
          priorities: faMeta.priorities,
          rookieMeta: nextRookieMeta,
          archetypeState: evo.state,
          hiddenArchetypes: carriedHidden.hiddenArchetypes,
        });
        continue;
      }

      if (actualDelta !== 0 || prog.badgeChanges.length > 0 || evo.label || t.id === options?.userTeamId) {
        progressionChanges.push({
          playerId: p.id,
          name: p.name,
          teamId: t.id,
          teamAbbr: t.abbr,
          pos: p.pos,
          age: nextAge,
          prevOvr: p.ovr,
          nextOvr,
          delta: actualDelta,
          reasonLabel: prog.reasonLabel,
          ratingDiffSummary: prog.ratingDiffSummary,
          agingArchetype: prog.agingArchetype,
          badgeChanges: prog.badgeChanges.length > 0 ? prog.badgeChanges : undefined,
          archetypeChange: evo.label ?? undefined,
        });
      }

      keptPlayers.push({
        ...p,
        age: nextAge,
        yos: nextYos,
        tradeRestriction: nextTradeRestriction,
        poisonPill: null,
        twoWayGamesPlayed: 0,
        isNonGuaranteed: undefined,
        guaranteedAmount: undefined,
        guaranteeDeadlineDate: undefined,
        tenDayContract: null,
        ovr: nextOvr,
        salary: rolloverContract.nextSalary,
        contract: rolloverContract.nextContract,
        contractYears: rolloverContract.nextContractYears,
        isExpiring: rolloverContract.nextIsExpiring,
        injury: carryoverInjury,
        injuryHistory: nextInjuryHistory.slice(0, 12),
        fatigue: 0,
        minuteCapGames: openerMinuteCap,
        reinjuryRiskGames: openerReinjGames,
        reinjuryRiskPenalty: openerReinjPenalty,
        seasonTrainingOvrGains: 0,
        lastPlayedDate: undefined,
        loadManagement: p.loadManagement === 'rest_next' ? 'normal' : p.loadManagement,
        rookieMeta: nextRookieMeta,
        ratings: prog.nextRatings,
        subRatings: prog.nextSubRatings,
        badges: prog.nextBadges,
        archetypeState: evo.state,
        hiddenArchetypes: carriedHidden.hiddenArchetypes,
      });
    }
    if (mentor && mentorUsed) {
      const kept = keptPlayers.find((kp) => kp.id === mentor.id);
      if (kept) recordHiddenActivation(kept, 'HD-13', `${nextYearStart}-07-01`);
    }

    // Phase 25: 종료 시즌 기준 사치세·2nd Apron 이력 갱신 & 7년 뒤 1R 픽 자동 동결/30순위 강등
    const cbaRoll = advanceTeamCbaHistoryOnRollover({
      team: t,
      endingSeasonStartYear,
      cba,
    });
    if (cbaRoll.events.length > 0) cbaEvents.push(...cbaRoll.events);

    // 차기 7년 창(nextYearStart + 1 .. nextYearStart + 7) 픽 슬롯 보장
    const nextFirstRound = { ...cbaRoll.firstRound };
    const nextSecondRound = { ...t.picks.secondRound };
    for (let y = nextYearStart + 1; y <= nextYearStart + 7; y++) {
      const yr = String(y);
      if (!nextFirstRound[yr]) nextFirstRound[yr] = 'Own 1R';
      if (!nextSecondRound[yr]) nextSecondRound[yr] = 'Own 2R';
    }

    // Phase 29: 스트레치 프로비전 잔여 다년도 데드캡 이월 (차기 시즌 페이롤·캡에 실반영)
    const stretchCarry = carryOverStretchedDeadCapOnRollover(t, nextYearStart);
    // Phase 32: 해외 드래프트-앤-스태시 권리 유망주 해외 리그 성장 (결정론적, 캡 히트 $0 유지)
    const nextStashedRights: StashedProspectRight[] | undefined =
      t.stashedRights && t.stashedRights.length > 0
        ? t.stashedRights
            .map((right) => {
              const nextSeasons = right.seasonsStashed + 1;
              const pl = structuredClone(right.player);
              pl.age += 1;
              const ceil = pl.hiddenProfile?.potential ?? Math.min(90, pl.ovr + 10);
              let h = 2166136261;
              const seed = `stash-grow-${right.id}-${nextYearStart}`;
              for (let i = 0; i < seed.length; i++) {
                h ^= seed.charCodeAt(i);
                h = Math.imul(h, 16777619);
              }
              const roll = ((h >>> 0) % 10000) / 10000;
              let gain = 0;
              if (pl.age <= 24 && pl.ovr < ceil) {
                gain = Math.min(roll > 0.62 ? 3 : roll > 0.24 ? 2 : 1, Math.max(0, ceil - pl.ovr));
              } else if (pl.age <= 26 && pl.ovr < ceil) {
                gain = roll > 0.55 ? 1 : 0;
              }
              if (gain > 0) {
                pl.ovr = Math.min(96, pl.ovr + gain);
                pl.ratings = {
                  off: Math.min(98, pl.ratings.off + gain),
                  def: Math.min(98, pl.ratings.def + Math.max(0, gain - (roll > 0.5 ? 0 : 1))),
                  sht: Math.min(98, pl.ratings.sht + gain),
                  ply: Math.min(98, pl.ratings.ply + Math.max(0, gain - 1)),
                  ath: Math.min(98, pl.ratings.ath + (pl.age <= 22 ? 1 : 0)),
                  iq: Math.min(98, pl.ratings.iq + gain + 1),
                };
                const rehydrated = ensurePlayer2KProfile(pl);
                pl.subRatings = rehydrated.subRatings;
                pl.badges = rehydrated.badges;
              }
              const totalGain = pl.ovr - right.initialOvr;
              return {
                ...right,
                player: pl,
                seasonsStashed: nextSeasons,
                overseasNote: `${right.overseasLeague} ${nextSeasons}시즌차 (지명 대비 OVR ${totalGain >= 0 ? `+${totalGain}` : totalGain}) · NBA 콜업 준비 완료`,
              };
            })
            .filter((r) => r.seasonsStashed <= 5 && r.player.age <= 29)
        : t.stashedRights;
    const newPayroll =
      keptPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) +
      stretchCarry.deadCap;
    return {
      ...t,
      players: keptPlayers,
      stashedRights: nextStashedRights,
      payroll: newPayroll,
      picks: {
        ...t.picks,
        firstRound: nextFirstRound,
        secondRound: nextSecondRound,
      },
      cbaHistory: cbaRoll.cbaHistory,
      tradeExceptions: getActiveTeamTpes(t, rolloverDate),
      disabledPlayerException: null,
      tenDayHistory: {},
      stretchedDeadCap: stretchCarry.entries,
      tradeCashSent: 0,
      tradeCashReceived: 0,
      hardCap: null,
      deadCap: stretchCarry.deadCap,
      deadCapNote: stretchCarry.deadCapNote,
      teamOvr: computeTeamOvr(keptPlayers),
      wins: 0,
      losses: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      streak: 0,
      last10: [] as ('W' | 'L')[],
    };
  });

  return {
    teams: nextTeams,
    freeAgents: nextFAs,
    cba: newCba,
    retiredNames,
    retiredPlayers,
    progressionChanges,
    cbaEvents,
  };
}

export function buildPreseasonProgressionReport(params: {
  season: string;
  userTeamId: string;
  changes: PlayerProgressionChange[];
  retiredNames: string[];
  trainingFacilityLevel: number;
}): PreseasonProgressionReport {
  const userChanges = params.changes
    .filter((c) => c.teamId === params.userTeamId)
    .sort((a, b) => b.delta - a.delta || b.nextOvr - a.nextOvr);

  const leagueTopRisers = [...params.changes]
    .filter((c) => c.delta > 0)
    .sort((a, b) => b.delta - a.delta || b.nextOvr - a.nextOvr)
    .slice(0, 6);

  const leagueTopDecliners = [...params.changes]
    .filter((c) => c.delta < 0)
    .sort((a, b) => a.delta - b.delta || b.prevOvr - a.prevOvr)
    .slice(0, 6);

  return {
    season: params.season,
    userTeamId: params.userTeamId,
    userChanges,
    leagueTopRisers,
    leagueTopDecliners,
    retiredNames: params.retiredNames.slice(0, 12),
    trainingFacilityLevel: params.trainingFacilityLevel,
    dismissed: false,
  };
}

/**
 * Ensures every AI team enters Training Camp with at least 12 standard players
 * by signing remaining free agents on Vet Min contracts.
 */
export function fillUnderstaffedAiRosters(
  teams: Team[],
  freeAgents: FreeAgent[],
  cba: CBAConfig,
  userTeamId: string | null,
  seasonStartYear: number
): { teams: Team[]; freeAgents: FreeAgent[] } {
  const nextTeams = structuredClone(teams);
  const pool = [...freeAgents].sort((a, b) => b.ovr - a.ovr);
  const baseRecords = createInitialLeagueRecordsState();

  for (const team of nextTeams) {
    if (team.id === userTeamId) continue;

    // 1) Trim excess standard (>15) or two-way (>3) players on AI rosters to enforce NBA roster cap
    // Real NBA front offices protect recent young draftees (rookie-scale) and waive older end-of-bench vets first.
    const stdPlayers = team.players.filter((p) => !p.isTwoWay);
    if (stdPlayers.length > 15) {
      const trimKeepScore = (p: Player) => {
        const parsedDraftYear = p.rookieMeta?.draftYear ?? Number(p.draft?.match(/^(\d{4})/)?.[1] ?? 0);
        const isProtectedRookie =
          (parsedDraftYear >= seasonStartYear - 2 && parsedDraftYear > 0) ||
          (p.age <= 22 && Boolean(p.rookieMeta));
        const hasLargeGuarantee = p.salary > cba.vetMinCapHit * 2.5 ? 4 : 0;
        return p.ovr + (isProtectedRookie ? 12 : 0) + hasLargeGuarantee;
      };
      const toTrim = [...stdPlayers]
        .sort((a, b) => trimKeepScore(a) - trimKeepScore(b) || a.salary - b.salary)
        .slice(0, stdPlayers.length - 15);
      const trimSet = new Set(toTrim.map((p) => p.id));
      team.players = team.players.filter((p) => !trimSet.has(p.id));
      if (team.starterIds) {
        team.starterIds = team.starterIds.filter((id) => !trimSet.has(id));
      }
      for (const cut of toTrim) {
        pool.push({
          id: `fa-trim-${seasonStartYear}-${cut.id.slice(-8)}`,
          name: cut.name,
          pos: cut.pos,
          age: cut.age,
          expectedDeal: 'Vet Min',
          askingSalary: cba.vetMinCapHit,
          draft: cut.draft,
          note: `${team.abbr} 프리시즌 정원 정리`,
          ovr: cut.ovr,
          ratings: cut.ratings,
          subRatings: cut.subRatings,
          badges: cut.badges,
          hiddenProfile: cut.hiddenProfile,
          rookieMeta: cut.rookieMeta,
          archetypeState: cut.archetypeState,
          hiddenArchetypes: cut.hiddenArchetypes,
        });
      }
    }

    const twPlayers = team.players.filter((p) => p.isTwoWay);
    if (twPlayers.length > 3) {
      const trimTw = [...twPlayers].sort((a, b) => a.ovr - b.ovr).slice(0, twPlayers.length - 3);
      const trimTwSet = new Set(trimTw.map((p) => p.id));
      team.players = team.players.filter((p) => !trimTwSet.has(p.id));
    }

    // 2) Fill understaffed AI rosters to minimum 12 standard players with collision-free jersey numbers
    let stdCount = team.players.filter((p) => !p.isTwoWay).length;
    while (stdCount < 12 && pool.length > 0) {
      const fa = pool.shift()!;
      const rawWalkOn: Player = {
        id: `${team.abbr.toLowerCase()}-camp-${seasonStartYear}-${fa.id.slice(-8)}`,
        name: fa.name,
        pos: fa.pos,
        age: fa.age,
        salary: cba.vetMinCapHit,
        contract: `1yr (${seasonStartYear}-${String(seasonStartYear + 1).slice(2)}) Min`,
        draft: fa.draft,
        isTwoWay: false,
        isExpiring: true,
        ovr: fa.ovr,
        ratings: fa.ratings,
        subRatings: fa.subRatings,
        badges: fa.badges,
        hiddenProfile: fa.hiddenProfile,
        injury: null,
        rookieMeta: fa.rookieMeta,
        archetypeState: fa.archetypeState,
        hiddenArchetypes: fa.hiddenArchetypes,
      };
      const jRes = assignJerseyNumberForTeam({
        player: rawWalkOn,
        teamId: team.id,
        existingRoster: team.players,
        leagueRecords: baseRecords,
      });
      rawWalkOn.jerseyNumber = jRes.jerseyNumber;
      team.players.push(rawWalkOn);
      stdCount += 1;
    }

    // Preserve team deadCap (including carried-over Stretch Provision dead cap!)
    team.payroll =
      team.players.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0) + (team.deadCap ?? 0);
    team.teamOvr = computeTeamOvr(team.players);
  }

  return { teams: nextTeams, freeAgents: pool };
}
