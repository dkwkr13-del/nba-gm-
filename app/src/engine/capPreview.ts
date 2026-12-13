import type { Team, FreeAgent } from '../types/game';
import { outstandingQo } from './freeAgencyEngine';
import type { projectTeam } from './financeBook';
import type { compareContract } from './referenceDesk';
import { sourceBook } from './sourceAudit';

type Year = ReturnType<typeof projectTeam>[number];

// 장부를 변경하지 않는 가정 계산이다. 송출 선수의 별도 보너스도 같은 해의 장부에서 빠진다.
export function apronPreview(t: Team, row: Year, market: FreeAgent[], amount: number, player?: string) {
  const current = row.year === (t.finance?.year ?? 2026);
  const carry = t.finance?.followingCap;
  const hard = current ? t.hardCap : carry?.year === row.year ? carry.level : null;
  const limit = hard === '1st' ? row.cba.firstApron : hard === '2nd' ? row.cba.secondApron : undefined;
  const extra = row.apron - row.gross;
  const likely = row.rows.reduce((n, r) => n + (r.likely ?? 0), 0);
  const qo = current ? outstandingQo(t, market) : 0;
  const before = row.apron + qo;
  const released = row.rows.find((r) => r.p.id === player);
  const outgoing = (released?.salary ?? 0) + (released?.unlikely ?? 0);
  const incoming = Number.isSafeInteger(amount) && amount > 0 ? amount : 0;
  const difference = incoming - outgoing;
  const projected = before + difference;
  return {
    current,
    hard,
    limit,
    extra,
    likely,
    qo,
    before,
    outgoing,
    incoming,
    difference,
    projected,
    ordinary: row.gross + incoming - (released?.salary ?? 0),
    room1: row.cba.firstApron - projected,
    room2: row.cba.secondApron - projected,
  };
}

// 미확정 맥스의 캡 가정은 이 비교 화면 안에서만 바뀐다. 게임의 연봉표는 7% 성장 가정을 쓴다.
export function maximumPreview(item: ReturnType<typeof compareContract>, yearly: number) {
  const d = item.deal;
  if (d?.kind !== 'projection' || !d.rate) return;
  const prior = item.rows.find((r) => r.year === d.start - 1)?.amount;
  if (!prior) return;
  const growth = Number.isFinite(yearly) ? Math.max(0, Math.min(10, Math.round(yearly))) : 7;
  let cap = sourceBook.cba.salaryCap;
  for (let y = 2026; y < d.start; y++) cap = Math.round((cap * (100 + growth)) / 100);
  const byCap = Math.round((cap * d.rate) / 100);
  const byPrior = Math.round((prior * 105) / 100);
  const first = Math.max(byCap, byPrior);
  const terms = Array.from({ length: d.years }, (_, i) => Math.round((first * (100 + i * 8)) / 100));
  const total = terms.reduce((a, b) => a + b, 0);
  return { growth, cap, byCap, byPrior, first, basis: byCap >= byPrior ? 'cap' : 'prior', terms, total };
}
