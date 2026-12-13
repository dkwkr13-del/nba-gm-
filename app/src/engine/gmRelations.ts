import type { MultiTeamTradeProposal, Player, Team } from '../types/game';

type Memory = { date: string; text: string; delta: number; signature?: string };
export type Relation = { trust: number; deals: number; history: Memory[]; resumeOn?: string };
export type Talk = {
  sourceMessage?: string;
  offer: MultiTeamTradeProposal;
  counter?: { proposal: MultiTeamTradeProposal; request: string };
  round: number;
  expires: string;
  status: 'open' | 'agreed' | 'closed';
  replies: Record<string, string>;
};

export function gmStyle(team: Team) {
  const { name, financeStyle, direction } = team.gm;
  let hash = 0;
  for (const c of name) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  const profile = financeStyle === 'Asset Collector' ? 'picks'
    : /Tax|Cap/.test(financeStyle) ? 'cap'
    : /Win-Now/.test(financeStyle) ? 'win'
    : /Young|Rebuilder/.test(direction) ? 'youth'
    : (['win','picks','cap','youth'] as const)[hash % 4];
  const [label, priority] = {
    picks: ['자산 수집형','미래 지명권을 우선합니다.'],
    cap: ['재정 관리형','장기 지출을 줄이고 연봉 여유를 확보하려 합니다.'],
    win: ['우승 도전형','당장 로테이션을 강화할 선수를 원합니다.'],
    youth: ['육성 중심형','24세 이하 유망주를 높게 평가합니다.'],
  }[profile];
  const patience = 3 + (hash >>> 4) % 3;
  const tone = patience === 3 ? '단호함' : patience === 4 ? '신중함' : '유연함';
  return { profile, label, priority, patience, tone };
}

export function relation(a: Team, b: Team): Relation {
  return a.relations?.[b.id] ?? { trust: 0, deals: 0, history: [] };
}

// Call only with cloned team records. Both clubs remember the same transaction.
export function remember(a: Team, b: Team, note: Memory, deal = false, resumeOn?: string) {
  const prev = relation(a,b);
  const trust = Math.max(-30, Math.min(30, prev.trust + note.delta));
  const updated = { trust, deals: prev.deals + Number(deal), resumeOn: resumeOn ?? prev.resumeOn,
    history: [{ ...note, delta: trust - prev.trust }, ...prev.history].slice(0, 10) };
  a.relations = { ...a.relations, [b.id]: updated };
  b.relations = { ...b.relations, [a.id]: updated };
}

export function valuationFactor(team: Team, peers: Team[], incoming: Player[], picks: number, relief: number) {
  const { profile } = gmStyle(team);
  const size = Math.max(1, incoming.length + picks);
  const fit = profile === 'picks' ? .11 * picks / size
    : profile === 'youth' ? .1 * incoming.filter(p => p.age <= 24).length / size
    : profile === 'win' ? (.09 * incoming.filter(p => p.ovr >= 80).length - .05 * picks) / size
    : Math.max(-.09, Math.min(.09, relief / 125_000_000));
  const trust = peers.reduce((sum,peer) => sum + relation(team,peer).trust, 0) / Math.max(1,peers.length);
  const personal = peers.reduce((sum,peer)=>{
    const a=team.gm.personId,b=peer.gm.personId;
    // 단장 개인의 인연은 당사자와 함께 옮겨간다. 구단의 거래 이력과 냉각 기간은 원소속에 둔다.
    return sum+(a&&b?(team.gm.personalTrust?.[b]??peer.gm.personalTrust?.[a]??0):0);
  },0)/Math.max(1,peers.length);
  return 1 + fit + trust * .0025 + personal * .001;
}
