import { draw321, field321, hasLottery321 } from './lottery321';
import type { DraftLotteryEntry, DraftPickSlot, DraftProspect, OffseasonState, PlayoffState, Team } from '../types/game';
import {freezeOrder,ledgerSlots} from './pickLedger';
import { roll } from './playerGrowth';

/**
 * Resolves authentic 2027 NBA Draft 1st & 2nd Round pick protections and swaps
 * based on the final lottery (1R) and reverse regular-season record (2R) order.
 */
export function resolve2027DraftPickOwnership(order1R: string[], order2R: string[]): DraftPickSlot[] {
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
    if (better.originalTeamId !== betterOwner)
      assignSlot(better, betterOwner, `${label} 상위 (from ${better.originalTeamId})`);
    if (worse.originalTeamId !== worseOwner)
      assignSlot(worse, worseOwner, `${label} 하위 (from ${worse.originalTeamId})`);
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
    else if (worse.originalTeamId !== 'POR')
      assignSlot(worse, 'POR', `POR/NOP 하위 (from ${worse.originalTeamId})`);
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

// 2027 보호·스왑을 먼저 확정한다. 그 뒤 구단의 나열 순서와 무관하게 거래 순서대로 소유권을 옮긴다.
function applyInSeasonTradedPicks(slots: DraftPickSlot[], teams: Team[], year: number) {
  const validIds = new Set(teams.map((t) => t.id));
  const yr = String(year);
  const records = teams
    .flatMap((t) => (t.picks.outgoing ?? []).filter((r) => r.year === yr).map((r) => ({ ...r, from: t.id })))
    .sort((a, b) => a.sequence - b.sequence);
  const delivered = new Map<DraftPickSlot, { from: string; seq: number }>();
  for (const round of [1, 2] as const) {
    const old = teams.flatMap((t) => {
      if (records.some((r) => r.from === t.id && r.round === round)) return [];
      const desc = (round === 1 ? t.picks.firstRound : t.picks.secondRound)[yr];
      const match = desc?.match(/^To ([A-Z]{3}) \(traded\)/);
      return match ? [{ round, to: match[1], from: t.id, sequence: 0, asset: '기존 거래' }] : [];
    });
    for (const r of [...old, ...records.filter((v) => v.round === round)]) {
      if (!validIds.has(r.to)) continue;
      const owned = slots.filter((slot) => slot.round === round && slot.ownerTeamId === r.from);
      const source = r.asset.match(/^([A-Z]{3})(?:\s|$)/)?.[1];
      const incoming = owned
        .filter((slot) => delivered.get(slot)?.from === source && source)
        .sort((a, b) => delivered.get(b)!.seq - delivered.get(a)!.seq)[0];
      // 'Own 1R'처럼 원소유자가 명확한 경우와 교환으로 확보한 묶음의 권리를 구분한다.
      const original = source ?? (/^Own [12]R/.test(r.asset) ? r.from : undefined);
      const slot =
        incoming ??
        owned.find((v) => v.originalTeamId === original) ??
        (source && /\(\d+-\d+\)/.test(r.asset)
          ? undefined
          : (owned.find((v) => !delivered.has(v)) ?? owned[0]));
      if (!slot) continue;
      slot.ownerTeamId = r.to;
      slot.viaNote = [slot.viaNote, '시즌 거래 · ' + r.from + ' → ' + r.to].filter(Boolean).join(' / ');
      delivered.set(slot, { from: r.from, seq: r.sequence });
    }
  }
  return slots;
}

const weights = [140, 140, 140, 125, 105, 90, 75, 60, 45, 30, 20, 15, 10, 5];
const pct = (t: Team) => (t.wins || 0) / Math.max(1, (t.wins || 0) + (t.losses || 0));

// 플레이인 결과가 확정된 다음엔 실제 1라운드 참가팀을 제외한다. 동률 팀은 확률을 공유한다.
export function lotterySeeds(teams: Team[], playoffs?: PlayoffState | null, seed = 'preview', year = 2027) {
  const qualified = new Set(
    playoffs?.series.filter((s) => s.round === 1).flatMap((s) => [s.highSeedId, s.lowSeedId])
  );
  const sorted = [...teams].sort(
    (a, b) => pct(a) - pct(b) || roll(seed + '/tie/' + a.id) - roll(seed + '/tie/' + b.id)
  );
  if (hasLottery321(teams)) return field321(sorted,teams,playoffs,year);
  const field = qualified.size === 16 ? sorted.filter((t) => !qualified.has(t.id)) : sorted.slice(0, 14);
  const rest = sorted.filter((t) => !field.includes(t));
  const seeds = field.map((team, i) => {
    const shared = field.flatMap((t, k) => (pct(team) === pct(t) ? [weights[k]] : []));
    return {
      id: team.id,
      weight: shared.reduce((a, b) => a + b, 0) / shared.length,
      start: i + 1,
      finish: i + 1,
    };
  });
  // 원본 자산의 2027 WAS 1순위 제한은 거래 이후에도 원지명권에 적용한다.
  const restricted = (id: string) => year === 2027 && id === 'WAS';
  const eligible = seeds.filter((r) => !restricted(r.id)).reduce((n, v) => n + v.weight, 0);
  const lottery: DraftLotteryEntry[] = seeds.map((row) => ({
    ...row,
    firstWeight: restricted(row.id) ? 0 : (row.weight * 1000) / eligible,
  }));
  return { lottery, rest: rest.map((t) => t.id), second: sorted.map((t) => t.id) };
}

function orderSlots(teams: Team[], year: number, first: string[], second: string[]) {
  first=freezeOrder(first,teams,year);
  const slots: DraftPickSlot[] =
    year === 2027
      ? resolve2027DraftPickOwnership(first, second)
      : [...first, ...second].map((id, i) => ({
          pickNumber: i + 1,
          round: i < 30 ? 1 : 2,
          originalTeamId: id,
          ownerTeamId: id,
        }));
  if(teams.every(t=>t.picks.ledger))return ledgerSlots(slots,teams,year);
  if (year > 2027) {
    // 조건 없는 단독 양도만 확정한다. 조건부·다자 스왑을 임의로 일괄 양도하지 않는다.
    const byId = new Map(teams.map((t) => [t.id, t]));
    for (const slot of slots) {
      const picks = byId.get(slot.originalTeamId)?.picks;
      const description = (slot.round === 1 ? picks?.firstRound : picks?.secondRound)?.[year];
      const direct = description?.match(/^(?:Own )?To ([A-Z]{3})(?: \(via [^)]+\))?(?:$|\s+\|?\s*\+)/);
      if (direct && byId.has(direct[1])) {
        slot.ownerTeamId = direct[1];
        slot.viaNote = slot.originalTeamId + ' → ' + direct[1] + ' 기존 양도';
      }
    }
  }
  return applyInSeasonTradedPicks(slots, teams, year);
}

export function projectedSlots(teams: Team[], year: number, playoffs?: PlayoffState | null) {
  const { lottery, rest, second } = lotterySeeds(teams, playoffs, 'preview', year);
  return orderSlots(teams, year, [...lottery.map((t) => t.id), ...rest], second);
}

export function runDraftLottery(
  teams: Team[],
  draftYear: number,
  prospects: DraftProspect[],
  playoffs?: PlayoffState | null
): OffseasonState {
  const seed = [prospects[0]?.classSeed, draftYear, 'lottery'].join('/');
  const { lottery, rest, second } = lotterySeeds(teams, playoffs, seed, draftYear);
  const first: string[] = [];
  if (hasLottery321(teams)) {
    const drawn = draw321(lottery, seed);
    first.push(...drawn, ...rest);
    const finalOrder = freezeOrder(first, teams, draftYear);
    second.splice(0, second.length, ...finalOrder.slice(0,16).reverse(), ...finalOrder.slice(16));
    for (const item of lottery) {
      item.rawFinish = first.indexOf(item.id) + 1;
      item.finish = finalOrder.indexOf(item.id) + 1;
      item.second = second.indexOf(item.id) + 31;
    }
  } else {
    const pool = [...lottery];
    for (let i = 0; i < 4 && pool.length; i++) {
      const weights = pool.map((t) => (i === 0 ? (t.firstWeight ?? t.weight) : t.weight));
      let draw = roll(seed + '/' + i) * weights.reduce((a, b) => a + b, 0);
      const chosen = weights.findIndex((w) => (draw -= w) < 0);
      first.push(pool.splice(chosen, 1)[0].id);
    }
    first.push(...pool.map((t) => t.id), ...rest);
    for (const item of lottery) item.finish = first.indexOf(item.id) + 1;
  }
  const pickSlots = orderSlots(teams, draftYear, first, second);
  return {
    draftYear,
    stage: 'draft',
    lottery,
    draftOrder: pickSlots.map((s) => s.ownerTeamId),
    pickSlots,
    currentPickIdx: 0,
    availableProspects: [...prospects],
    selections: [],
    activeTradeOffers: [],
    udfaSignedIds: [],
    draftTradesCount: 0,
  };
}
