import { apronPay } from './financeBook';
import type {
  DraftPickSlot,
  MultiTeamTradeProposal,
  Team,
  TradePickTransfer,
  CBAConfig,
} from '../types/game';
import { forfeitedAtStart, initialOwner, settleSource, sourceLock, sourceGuaranteed } from './pickSource';

const previousThresholds = [0, 1, 3, 5, 10, 14, 20];
const currentThresholds = [0, 1, 3, 5, 10, 11, 16, 20];
export const protectionLevels = (team: Team) =>
  team.picks.ledger?.revision === 12 ? currentThresholds : previousThresholds;
const invalidRange = (team: Team, level: number) =>
  team.picks.ledger?.revision === 12 && level >= 12 && level <= 15;
const rangeMessage = '신규 1라운드 양도와 스왑에는 12~15순위 보호를 붙일 수 없습니다.';
export type Protection = { levels: number[]; fallback: 'void' | 'oneSecond' | 'twoSeconds' };
export type SwapInput = { assetId: string; from: string; protect: number };
export type PickSwap = { year: number; inputs: SwapInput[]; order: string[] };
export type PickAsset = {
  id: string;
  original: string;
  year: number;
  round: 1 | 2;
  lock?: string;
  frozen?: boolean;
  forfeit?: boolean;
  trail?: string[];
};
export type PickDebt = {
  from: string;
  to: string;
  firstIds: string[];
  seconds: string[];
  levels: number[];
  key: string;
};
export interface PickLedger {
  // 11은 1차 대조, 12는 조건부 양도 순서까지 대조한 원장이다. 화면의 개발 단계와 별개다.
  revision?: 11 | 12;
  assets: PickAsset[];
  swaps: PickSwap[];
  debts: PickDebt[];
  history: DraftPickSlot[];
  events: string[];
  freeze?: { year: number; over: number; under: number; last?: boolean }[];
}
export const pickId = (orig: string, year: number, round: 1 | 2) => orig + ':' + year + ':' + round;
export const pickLabel = (a: PickAsset) => a.original + ' ' + a.year + ' ' + a.round + 'R';
export const marketable = (p: PickAsset) => !p.lock && !p.frozen && !p.forfeit;
export const ledgerOf = (t: Team) => t.picks.ledger!;
function tell(t: Team, msg: string) {
  const l = ledgerOf(t);
  l.events = [msg, ...l.events].slice(0, 80);
}

export function seedLedger(teams: Team[], first: number, source = true, revision: 11 | 12 = 12) {
  if (teams.every((t) => t.picks.ledger)) return teams;
  const map = new Map(teams.map((t) => [t.id, t]));
  for (const t of teams)
    t.picks.ledger = {
      revision: source ? revision : undefined,
      assets: [],
      swaps: [],
      debts: [],
      history: [],
      events: [],
    };
  for (let y = first; y < first + 7; y++)
    for (const rd of [1, 2] as const)
      for (const t of teams) {
        const label = source ? ((rd === 1 ? t.picks.firstRound : t.picks.secondRound)[y] ?? '') : '';
        const original = t.id;
        const frozen = /frozen/i.test(label);
        const forfeit = source && (forfeitedAtStart(original, y, rd) || /^(?:own )?forfeit/i.test(label));
        const lock = source && sourceLock(y, rd, original) ? '기존 조건 · ' + label : undefined;
        const owner = lock || !source ? t.id : initialOwner(t, y, rd);
        const record = { id: pickId(original, y, rd), year: y, original, round: rd, lock, frozen, forfeit };
        ledgerOf(map.get(owner) ?? t).assets.push(record);
        // 2032년 동결 3팀은 2025–26에 한 번 미초과, CLE의 2033년 동결은 이번 시즌부터 판정한다.
        if (frozen && first === 2027 && rd === 1 && (y === 2032 || y === 2033)) {
          (ledgerOf(t).freeze ??= []).push({ year: y, over: 0, under: y === 2032 ? 1 : 0 });
        }
      }
  // 4단계에서 양도한 권리는 기존 이동 순서와 원구단을 우선한다.
  const legacy = teams
    .flatMap((t) => (t.picks.outgoing ?? []).map((row) => ({ ...row, from: t.id })))
    .sort((a, b) => a.sequence - b.sequence);
  for (const move of legacy) {
    const from = map.get(move.from),
      to = map.get(move.to);
    if (!from || !to) continue;
    const assets = ledgerOf(from).assets.filter(
      (a) => a.year === Number(move.year) && a.round === move.round
    );
    const origin = move.asset.match(/^([A-Z]{3})\s/)?.[1] ?? move.from;
    const asset = assets.find((a) => a.original === origin) ?? assets.find(marketable);
    if (asset) {
      asset.lock = undefined;
      transfer(from, to, asset);
    }
  }
  return teams;
}

function transfer(from: Team, to: Team, p: PickAsset) {
  ledgerOf(from).assets = ledgerOf(from).assets.filter((v) => v.id !== p.id);
  p.trail = [...(p.trail ?? []), from.id];
  ledgerOf(to).assets.push(p);
  const note = pickLabel(p) + ' · ' + from.id + ' → ' + to.id;
  tell(from, note);
  tell(to, note);
}

export function availableAssets(team: Team, year: number) {
  return ledgerOf(team)
    .assets.filter((a) => a.year >= year && a.year < year + 7 && marketable(a))
    .sort((a, b) => a.year - b.year || a.round - b.round || a.original.localeCompare(b.original));
}

function assetFrom(t: Team, pk: TradePickTransfer) {
  const options = ledgerOf(t).assets.filter(
    (a) => a.year === Number(pk.year) && a.round + 'R' === pk.round && marketable(a)
  );
  return pk.assetId
    ? options.find((a) => a.id === pk.assetId)
    : options.length === 1
      ? options[0]
      : undefined;
}

export function debtFor(
  t: Team,
  p: PickAsset,
  to: string,
  protection: Protection,
  lastYear: number
): PickDebt | undefined {
  const { levels, fallback } = protection;
  if (
    !['void', 'oneSecond', 'twoSeconds'].includes(fallback) ||
    p.round !== 1 ||
    !levels.length ||
    !levels[0] ||
    levels.length > 7 ||
    levels.some((n, i) => !protectionLevels(t).includes(n) || (n === 0 && i !== levels.length - 1))
  )
    return;
  const last = p.year + levels.length - 1;
  if (last > lastYear) return;
  const assets = ledgerOf(t).assets.filter(marketable);
  const firstIds = levels.map((_, i) => pickId(p.original, p.year + i, 1));
  if (!firstIds.every((id) => assets.some((a) => a.id === id))) return;
  const num = levels.at(-1) === 0 || fallback === 'void' ? 0 : fallback === 'oneSecond' ? 1 : 2;
  const seconds = assets
    .filter((a) => a.year >= last && a.year <= lastYear && a.round === 2)
    .sort(
      (a, b) =>
        a.year - b.year ||
        Number(b.original === t.id) - Number(a.original === t.id) ||
        a.id.localeCompare(b.id)
    )
    .slice(0, num)
    .map((a) => a.id);
  if (seconds.length !== num) return;
  return { from: t.id, to, key: p.id, firstIds, levels: [...levels], seconds };
}
export function draftDistribution(swap: PickSwap, positions: Record<string, number>) {
  const active: SwapInput[] = [],
    dest = [...swap.order];
  const result: { assetId: string; to: string; retained: boolean }[] = [];
  for (const v of swap.inputs) {
    if (positions[v.assetId] <= v.protect) {
      const i = dest.indexOf(v.from);
      dest.splice(i < 0 ? dest.length - 1 : i, 1);
      result.push({ assetId: v.assetId, to: v.from, retained: true });
    } else active.push(v);
  }
  active
    .sort((a, b) => positions[a.assetId] - positions[b.assetId])
    .forEach((v, i) => result.push({ assetId: v.assetId, to: dest[i], retained: false }));
  return result;
}

export function validateLedger(
  teams: Map<string, Team>,
  o: MultiTeamTradeProposal,
  start: number,
  cba: CBAConfig
) {
  const reasons: string[] = [],
    used = new Set<string>(),
    obligations: PickDebt[] = [];
  const take = (id: string) => {
    if (used.has(id)) reasons.push('같은 지명권을 두 번 쓰거나 이월·대체 연도가 겹칩니다.');
    used.add(id);
  };
  const frozen = (t: Team, year: number) => year >= start + 7 && apronPay(t) > cba.secondApron;
  for (const pk of o.pickTransfers) {
    const t = teams.get(pk.fromTeamId);
    if (!t?.picks.ledger) continue;
    const p = assetFrom(t, pk);
    if (!p || p.year <= start || p.year > start + 7 || (p.round === 1 && frozen(t, p.year))) {
      reasons.push(t.id + ' · 소유권 변경, 연도 또는 동결 제한을 확인하세요.');
      continue;
    }
    if (pk.protection) {
      if (pk.protection.levels.some((n) => invalidRange(t, n))) {
        reasons.push(rangeMessage);
        continue;
      }
      const debt = debtFor(t, p, pk.toTeamId, pk.protection, start + 7);
      if (!debt || frozen(t, p.year + pk.protection.levels.length - 1)) {
        reasons.push(t.id + ' · 보호 기간 또는 대체 픽을 확보할 수 없습니다.');
        continue;
      }
      obligations.push(debt);
      [...debt.firstIds, ...debt.seconds].forEach(take);
    } else take(p.id);
  }
  const swap = o.swap;
  if (swap) {
    if (
      swap.inputs.length < 2 ||
      swap.inputs.length !== swap.order.length ||
      new Set(swap.inputs.map((v) => v.from)).size < 2 ||
      swap.year <= start ||
      swap.year > start + 7 ||
      swap.order.some((id) => !o.teamIds.includes(id))
    )
      reasons.push('스왑은 두 구단 이상이 참여하고 모든 픽의 수령 구단을 지정해야 합니다.');
    for (const i of swap.inputs) {
      const t = teams.get(i.from);
      if (
        !t?.picks.ledger ||
        !o.teamIds.includes(i.from) ||
        !protectionLevels(t).includes(i.protect) ||
        frozen(t, swap.year) ||
        !ledgerOf(t).assets.some(
          (a) => a.id === i.assetId && a.year === swap.year && a.round === 1 && marketable(a)
        )
      )
        reasons.push('스왑 대상의 연도, 소유권 또는 보호 조건이 맞지 않습니다.');
      if (t && invalidRange(t, i.protect)) reasons.push(rangeMessage);
      take(i.assetId);
    }
  }
  if (reasons.length) return reasons;
  for (const id of o.teamIds) {
    const t = teams.get(id);
    if (!t?.picks.ledger) continue;
    const ledger = ledgerOf(t);
    const first = ledger.assets.filter((a) => a.round === 1 && !a.forfeit);
    const losing = new Set(
      o.pickTransfers
        .filter((v) => v.fromTeamId === id && v.round === '1R' && !v.protection)
        .map((v) => assetFrom(t, v)?.id)
    );
    // 한 보호 의무는 여러 해를 예약해도 1장만 나간다. 인접한 두 해를 묶어서
    // 최악의 경우에도 남는 자산을 센다. 스왑은 반대급부까지 포함한다.
    const oldSwaps = Array.from(teams.values()).flatMap((c) => c.picks.ledger?.swaps ?? []);
    const hold = (year: number, after: boolean) => {
      const inside = (y: number) => y === year || y === year + 1;
      const planned = after ? obligations.filter((d) => d.from === id) : [];
      let n = first.filter(
        (a) =>
          inside(a.year) &&
          !a.lock?.startsWith('스왑 예약') &&
          (!a.lock?.startsWith('기존 조건') || sourceGuaranteed(a.original, a.year)) &&
          (!after || !losing.has(a.id))
      ).length;
      for (const d of [...ledger.debts, ...planned]) {
        if (d.firstIds.some((key) => inside(Number(key.split(':')[1])))) n--;
      }
      for (const g of [...oldSwaps, ...(after && swap ? [swap] : [])].filter((v) => inside(v.year))) {
        if (g === swap) n -= g.inputs.filter((v) => v.from === id).length;
        const incoming = g.order.filter((to) => to === id).length;
        // 다른 구단 보호가 일어나면 해당 구단의 첫 지분, 없으면 마지막 지분이 빠진다.
        const dest = g.order.slice();
        for (const input of g.inputs)
          if (input.protect > 0 && input.from !== id) {
            const idx = dest.indexOf(input.from);
            dest.splice(idx === -1 ? dest.length - 1 : idx, 1);
          }
        n += Math.min(incoming, dest.filter((to) => to === id).length);
      }
      if (after)
        n += o.pickTransfers.filter(
          (v) => v.toTeamId === id && v.round === '1R' && inside(Number(v.year)) && !v.protection
        ).length;
      return n > 0;
    };
    for (let y = start + 1; y < start + 7; y++) {
      if (!hold(y, true) && hold(y, false)) {
        reasons.push(id + ' · 스텝이언 룰 위반 · ' + y + '~' + (y + 1) + '년 연속 1라운드 공백');
        break;
      }
    }
  }
  return reasons;
}

export function applyLedger(teams: Team[], moves: TradePickTransfer[], swap?: PickSwap) {
  const map = new Map(teams.map((t) => [t.id, t]));
  if (swap?.inputs.some((i) => !map.has(i.from) || !protectionLevels(map.get(i.from)!).includes(i.protect)))
    throw new Error(rangeMessage);
  // 수신 자산을 같은 거래에서 다시 내보낼 수 없도록 전송 대상을 먼저 고정한다.
  const tasks = moves.map((pk) => {
    const t = map.get(pk.fromTeamId)!,
      to = map.get(pk.toTeamId)!;
    const asset = assetFrom(t, pk);
    if (!asset) throw new Error('이동할 픽이 없습니다.');
    const d = pk.protection
      ? debtFor(t, asset, to.id, pk.protection, Math.max(...ledgerOf(t).assets.map((p) => p.year)))
      : undefined;
    if (pk.protection && !d) throw new Error('대체 자산이 없습니다.');
    return { t, to, asset, d };
  });
  for (const { t, to, asset, d } of tasks) {
    if (!d) {
      transfer(t, to, asset);
      continue;
    }
    ledgerOf(t).debts.push(d);
    const note =
      '보호 양도 → ' +
      to.id +
      ' · ' +
      d.levels.map((k) => (k ? 'Top ' + k : '무보호')).join(' → ') +
      (d.seconds.length ? ' · 2R ' + d.seconds.length + '장 대체' : '');
    for (const a of ledgerOf(t).assets)
      if (d.firstIds.includes(a.id) || d.seconds.includes(a.id)) a.lock = note;
    for (const club of [t, to]) tell(club, pickLabel(asset) + ' · ' + note);
  }
  if (swap) {
    ledgerOf(map.get(swap.inputs[0].from)!).swaps.push(structuredClone(swap));
    const note = '스왑 예약 · ' + swap.year + '년 ' + swap.order.join(' → ');
    for (const v of swap.inputs)
      ledgerOf(map.get(v.from)!).assets.find((a) => a.id === v.assetId)!.lock = note;
    for (const id of new Set([...swap.inputs.map((v) => v.from), ...swap.order])) tell(map.get(id)!, note);
  }
}

export function ledgerSlots(base: DraftPickSlot[], teams: Team[], year: number) {
  const slots = base.map((a) => ({ ...a, year }));
  const books = teams.map(ledgerOf);
  const all = new Map(teams.flatMap((t) => ledgerOf(t).assets.map((a) => [a.id, { a, t }] as const)));
  const byId = new Map(slots.map((slot) => [pickId(slot.originalTeamId, year, slot.round), slot]));
  const history = books.flatMap((l) => l.history);
  const revision =
    books.length && books.every((l) => l.revision === books[0].revision) ? books[0].revision : undefined;
  if (year > 2027 || revision) settleSource(slots, year, history, revision);
  const give = (id: string, team: string, note: string) => {
    const slot = byId.get(id);
    if (!slot) return;
    slot.ownerTeamId = team;
    slot.viaNote = note;
  };
  for (const [id, slot] of byId) {
    const item = all.get(id);
    if (!item || item.a.lock?.startsWith('기존 조건')) continue;
    const { a, t } = item;
    if (a.trail?.length || t.id !== slot.ownerTeamId)
      give(id, t.id, [...(a.trail ?? [a.original]), t.id].join(' → '));
  }
  for (const l of books) {
    for (const d of l.debts) {
      const i = d.firstIds.findIndex((id) => byId.has(id));
      if (i >= 0) {
        const first = d.firstIds[i];
        const kept = byId.get(first)!.pickNumber <= d.levels[i];
        const final = i === d.firstIds.length - 1;
        give(
          first,
          kept ? d.from : d.to,
          kept
            ? 'Top ' +
                d.levels[i] +
                ' 보호 · ' +
                (final
                  ? d.seconds.length
                    ? '2R ' + d.seconds.length + '장 대체'
                    : '의무 종료'
                  : '다음 해 이월')
            : '보호 해제 · ' + d.from + ' → ' + d.to
        );
        if (kept && final) for (const id of d.seconds) give(id, d.to, d.key + ' 보호 대체');
      } else if (!d.firstIds.length) for (const id of d.seconds) give(id, d.to, d.key + ' 대체 이행');
    }
    for (const group of l.swaps.filter((v) => v.year === year)) {
      const positions = Object.fromEntries(
        group.inputs.map((v) => [v.assetId, byId.get(v.assetId)!.pickNumber])
      );
      for (const item of draftDistribution(group, positions))
        give(
          item.assetId,
          item.to,
          item.retained ? '스왑 보호 유지' : '다자 스왑 · ' + group.order.join(' → ')
        );
    }
  }
  return slots.filter((slot) => !all.get(pickId(slot.originalTeamId, year, slot.round))?.a.forfeit);
}

export function freezeOrder(order: string[], teams: Team[], year: number) {
  const last = new Set(
    teams.filter((t) => t.picks.ledger?.freeze?.some((f) => f.year === year && f.last)).map((t) => t.id)
  );
  return order.filter((id) => !last.has(id)).concat(order.filter((id) => last.has(id)));
}

// 추첨 미리보기는 원장을 변경하지 않는다. 실제 로터리에서 소진, 이월, 7년차 보충을 한 번만 한다.
export function closeLedger(
  teams: Team[],
  year: number,
  slots: DraftPickSlot[],
  cba: CBAConfig,
  apronAtClose?: readonly string[]
) {
  if (!teams[0]?.picks.ledger) return;
  const ids = new Map(slots.map((p) => [pickId(p.originalTeamId, year, p.round), p]));
  for (const t of teams) {
    const l = ledgerOf(t);
    if (!l.assets.some((a) => a.year === year) && l.assets.some((a) => a.year === year + 7)) continue;
    const debts: PickDebt[] = [];
    for (const d of l.debts) {
      const id = d.firstIds[0],
        first = ids.get(id);
      const done = first && first.pickNumber > d.levels[0];
      if (first) {
        tell(t, year + '년 ' + first.viaNote);
        const receiver = teams.find((v) => v.id === d.to);
        if (receiver) tell(receiver, year + '년 ' + first.viaNote);
      }
      if (done) {
        for (const a of l.assets)
          if (d.firstIds.includes(a.id) || d.seconds.includes(a.id)) a.lock = undefined;
        continue;
      }
      const next = {
        ...d,
        firstIds: d.firstIds.slice(first ? 1 : 0),
        levels: d.levels.slice(first ? 1 : 0),
        seconds: d.seconds.filter((key) => !ids.has(key)),
      };
      if (next.firstIds.length || next.seconds.length) debts.push(next);
    }
    l.debts = debts;
    l.swaps = l.swaps.filter((g) => g.year > year);
    l.history = [
      ...l.history,
      ...slots.filter((p) => p.originalTeamId === t.id).map((p) => ({ ...p, year })),
    ];
    for (const a of l.assets.filter((a) => a.year === year && a.forfeit))
      tell(t, pickLabel(a) + ' 몰수 · 지명 제외');
    l.assets = l.assets.filter((a) => a.year > year);
    for (const round of [1, 2] as const)
      l.assets.push({ id: pickId(t.id, year + 7, round), year: year + 7, round, original: t.id });
    const over = apronAtClose ? apronAtClose.includes(t.id) : apronPay(t) > cba.secondApron;
    l.freeze = (l.freeze ?? []).filter((f) => f.year > year);
    for (const f of l.freeze) {
      if (f.last) continue;
      if (over) f.over++;
      else f.under++;
      if (f.over >= 2) {
        f.last = true;
        tell(t, f.year + '년 1라운드 최후 순번 확정 · 2차 에이프런 재초과 2회');
      } else if (f.under >= 3) {
        const p = l.assets.find((a) => a.id === pickId(t.id, f.year, 1));
        if (p) p.frozen = false;
        tell(t, f.year + '년 1라운드 동결 해제');
      }
    }
    l.freeze = l.freeze.filter((f) => f.under < 3);
    if (over) {
      l.freeze.push({ year: year + 7, over: 0, under: 0 });
      l.assets.find((a) => a.id === pickId(t.id, year + 7, 1))!.frozen = true;
      tell(t, year + 7 + '년 1라운드 동결 · 2차 에이프런 초과');
    }
    for (const a of l.assets) {
      const text = t.picks.firstRound[a.year];
      const until = text?.match(/Frozen through (\d{4})-/);
      if (a.round === 1 && until && year >= Number(until[1]) + 1 && !l.freeze.some((f) => f.year === a.year))
        a.frozen = false;
    }
  }
  const previous = teams.flatMap((t) => ledgerOf(t).history);
  const miaSent = previous.some(
    (p) => p.year === 2027 && p.originalTeamId === 'MIA' && p.round === 1 && p.pickNumber > 14
  );
  const den = previous.filter(
    (p) =>
      p.year! >= 2027 &&
      p.year! <= 2030 &&
      p.originalTeamId === 'DEN' &&
      p.round === 1 &&
      p.pickNumber > 5 &&
      !p.viaNote?.includes('보호 유지') &&
      (p.year === 2027 || p.viaNote?.includes('의무'))
  );
  for (const t of teams)
    for (const a of ledgerOf(t).assets) {
      if (a.round !== 1 || !a.lock?.startsWith('기존 조건')) continue;
      if (a.original === 'MIA' && a.year === 2028 && miaSent) a.lock = undefined;
      if (
        a.original === 'DEN' &&
        (den.length >= 2 || den.some((p) => p.year === a.year - 1) || (year >= 2029 && den.length === 0))
      )
        a.lock = undefined;
    }
}
