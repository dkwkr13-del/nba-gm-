import type { LeagueTradeRecord } from '../types/game';
import type { Employment, Term } from './personnel';

export function attachSigners(j: Employment, trade: LeagueTradeRecord): LeagueTradeRecord {
  if (trade.gmAtTrade) return trade;
  return {
    ...trade,
    gmAtTrade: Object.fromEntries(trade.teams.map((club) => [club, j.posts[club]?.gm ?? null])),
  };
}

export function signerLabel(j: Employment | null, trade: LeagueTradeRecord, club: string) {
  const id = trade.gmAtTrade?.[club];
  if (id === null) return '단장 공석';
  return id && j?.people[id]?.role === 'gm' ? j.people[id].name : '미확인';
}

function includesDay(t: Term, club: string, day: string) {
  return t.club === club && t.start <= day && (!t.end || day <= t.end);
}
export function signingTerm(j: Employment, trade: LeagueTradeRecord, club: string) {
  const id = trade.gmAtTrade?.[club];
  const p = id && j.people[id];
  return p && p.role === 'gm' ? p.terms.findLast((t) => includesDay(t, club, trade.date)) : undefined;
}

// 저장에 남은 최근 120건만 조회할 수 있다. 공석과 같은 날 교체는 추론하지 않는다.
// 확인한 최소 건수까지만 복구하며 이미 누적한 수와 구단 간 관계를 소급 변경하지 않는다.
export function recoverSigners(j: Employment | null, trades: LeagueTradeRecord[]) {
  if (!j || !trades.some((t) => !t.gmAtTrade)) return trades;
  const byClub = new Map<string, { id: string; term: Term }[]>();
  for (const p of Object.values(j.people)) {
    if (p.role !== 'gm') continue;
    for (const term of p.terms) {
      const roster = byClub.get(term.club) ?? [];
      roster.push({ id: p.id, term });
      byClub.set(term.club, roster);
    }
  }
  const counts = new Map<Term, Set<string>>();
  const restored = trades.map((tr) => {
    const gmAtTrade = tr.gmAtTrade ?? {};
    if (!tr.gmAtTrade)
      for (const club of tr.teams) {
        const candidates = byClub.get(club)?.filter(({ term }) => includesDay(term, club, tr.date));
        if (candidates?.length !== 1) continue;
        const { term, id } = candidates[0];
        // 일일 AI 거래가 처리된 뒤 취임한 당일의 후임자에게 소급하지 않는다.
        if (tr.isAiGenerated && tr.date === term.start) continue;
        gmAtTrade[club] = id;
      }
    const record = tr.gmAtTrade ? tr : { ...tr, gmAtTrade };
    for (const club of tr.teams) {
      const term = signingTerm(j, record, club);
      if (!term) continue;
      const ids = counts.get(term) ?? new Set();
      ids.add(tr.id);
      counts.set(term, ids);
    }
    return record;
  });
  for (const [term, ids] of counts) term.deals = Math.max(term.deals, ids.size);
  return restored;
}
