import type { Team, CBAConfig, MultiTeamTradeProposal as Offer } from '../types/game';
import { gmStyle, relation, remember, type Talk } from './gmRelations';
import { evaluateMultiTeamTradeAI, getTradablePicks, validateMultiTeamTradeCBA } from './tradeEngine';

type Context = { teams: Team[]; userTeamId: string | null; currentDate: string; seasonStartYear: number; cba: CBAConfig };
export const tableKey = (ids: string[]) => [...ids].sort().join('/');
export const signature = (o: Offer) => JSON.stringify([tableKey(o.teamIds),
  o.playerTransfers.map(t => [t.fromTeamId,t.toTeamId,t.playerId]).sort(),
  o.pickTransfers.map(t => [t.fromTeamId,t.toTeamId,t.year,t.round,t.desc,t.assetId,t.protection]).sort(),o.swap]);
const plusDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0,10);

export function atTable(user: Team, others: Team[], date: string) {
  const key = tableKey([user.id,...others.map(t => t.id)]);
  const saved = user.tradeTalks?.[key];
  const talk = saved && date <= saved.expires && saved.status !== 'closed' ? saved : undefined;
  const limit = Math.min(...others.map(t => gmStyle(t).patience));
  const resumeOn = others.reduce((day,t) => {
    const until = relation(user,t).resumeOn ?? '';
    return until > day ? until : day;
  }, '');
  return { key, talk, limit, blocked: resumeOn > date ? resumeOn : '' };
}

function inspect(ctx: Context, offer: Offer) {
  const { teams, userTeamId, currentDate, seasonStartYear, cba } = ctx;
  const map = new Map(teams.map(t => [t.id,t]));
  const user = map.get(userTeamId ?? '');
  const ids = offer.teamIds;
  if (!user || !ids.includes(user.id) || ids.length !== new Set(ids).size || ids.some(id => !map.has(id))) return;
  const others = ids.filter(id => id !== user.id).map(id => map.get(id)!);
  if (!validateMultiTeamTradeCBA(map,offer,cba,currentDate,seasonStartYear).valid) return;
  const ai = evaluateMultiTeamTradeAI(map,offer,user.id,teams,currentDate,seasonStartYear);
  return { user, others, ai, ...atTable(user,others,currentDate) };
}

export function canSign(ctx: Context, offer: Offer) {
  const result = inspect(ctx,offer);
  return Boolean(result && !result.blocked && result.ai.allAccepted && result.talk?.status === 'agreed'
    && signature(result.talk.offer) === signature(offer));
}

// A counter is a complete legal package. Prefer keeping a requested pick or adding a second.
function counterOffer(ctx: Context, offer: Offer, user: Team, target: string): Talk['counter'] {
  const candidates: NonNullable<Talk['counter']>[] = [];
  for (const pick of offer.pickTransfers) {
    if (pick.fromTeamId !== target || pick.toTeamId !== user.id) continue;
    candidates.push({ request: target+'의 '+pick.year+' '+pick.round+' 요청 철회',
      proposal: { ...offer, pickTransfers: offer.pickTransfers.filter(p => p !== pick) } });
  }
  for (const pick of getTradablePicks(user,ctx.seasonStartYear)) {
    if (offer.pickTransfers.some(p => p.fromTeamId === user.id && p.year === pick.year && p.round === pick.round && p.assetId===pick.assetId)) continue;
    candidates.push({ request: user.abbr+' → '+target+' · '+pick.year+' '+pick.round+' 추가',
      proposal: { ...offer, pickTransfers: [...offer.pickTransfers,{...pick,fromTeamId:user.id,toTeamId:target}] } });
  }
  // An expensive first-rounder may be avoidable by changing a single outgoing player.
  for (const leg of offer.playerTransfers.filter(t => t.fromTeamId === user.id && t.toTeamId === target)) {
    const before = user.players.find(p => p.id === leg.playerId)!;
    for (const player of user.players) {
      if (player.isTwoWay || player.ovr >= 90 || player.ovr > before.ovr + 5 ||
          offer.playerTransfers.some(t => t.playerId === player.id)) continue;
      candidates.push({ request: user.abbr+' → '+target+' · '+before.name+' 대신 '+player.name,
        proposal: { ...offer, playerTransfers: offer.playerTransfers.map(t =>
          t === leg ? { ...leg, playerId:player.id } : t) } });
    }
  }
  let best: Talk['counter'];
  let cost = Infinity;
  for (const candidate of candidates) {
    const result = inspect(ctx,candidate.proposal);
    if (!result?.ai.allAccepted) continue;
    const ev = result.ai.evaluations.find(e => e.teamId === target)!;
    const changesPlayer = candidate.proposal.playerTransfers !== offer.playerTransfers;
    const excess = ev.valueReceived - ev.valueGiven * ev.threshold + (changesPlayer ? 100 : 0);
    if (excess < cost) { best = candidate; cost = excess; }
  }
  return best;
}

export function negotiate(ctx: Context, offer: Offer, source?: {inboxMessageId:string; expiresDate:string}): Team[] | undefined {
  const result = inspect(ctx,offer);
  if (!result || result.blocked) return;
  const { user, others, ai, talk, key, limit } = result;
  const date = ctx.currentDate;
  const sig = signature(offer);
  if (talk && (talk.round >= limit || (talk.status === 'agreed' && signature(talk.offer) === sig))) return;
  const round = (talk?.round ?? 0) + 1;
  const closed = !ai.allAccepted && round >= limit;
  const refusing = ai.evaluations.filter(e => !e.accepted);
  const counter = !closed && refusing.length === 1
    ? counterOffer(ctx,offer,user,refusing[0].teamId) : undefined;
  const next = ctx.teams.map(t => offer.teamIds.includes(t.id) ? { ...t } : t);
  const owner = next.find(t => t.id === user.id)!;
  const replies: Record<string,string> = {};
  for (const team of others) {
    const t = next.find(v => v.id === team.id)!;
    const ev = ai.evaluations.find(e => e.teamId === t.id)!;
    const rel = relation(user,team);
    const repeat = !ev.accepted && rel.history.some(h => h.signature === sig && plusDays(h.date,14) >= date);
    const harsh = !ev.accepted && ev.ratio < ev.threshold * .55;
    const delta = repeat ? -4 : harsh ? -3 : 0;
    const lead = repeat ? '이미 검토한 조건입니다. ' : rel.trust < 0 ? '이전 협상 때문에 조심스럽군요. '
      : rel.deals ? '지난 거래에 이어 다시 만나 반갑습니다. ' : '';
    const ask = gmStyle(t).priority;
    replies[t.id] = lead + (ev.accepted ? '이 조건에 동의합니다.' :
      closed ? '이번 협상은 여기까지 하죠. 이틀 뒤에 다시 연락하세요.' :
      counter ? ask+' 아래 조건이라면 합의하겠습니다.' :
      (ev.threshold > 1 ? '핵심 선수를 보내려면 더 큰 대가가 필요합니다. ' :
        harsh ? '가치 차이가 큽니다. ' : '조건을 조정해 주세요. ') + ask);
    const label = ev.accepted ? '동의' : closed ? '협상 중단' : counter ? '역제안' : '수정 요청';
    const assets = [
      ...offer.playerTransfers.filter(p => p.toTeamId === t.id).map(p =>
        ctx.teams.find(v => v.id === p.fromTeamId)!.players.find(v => v.id === p.playerId)!.name),
      ...offer.pickTransfers.filter(p => p.toTeamId === t.id).map(p => p.year+' '+p.round),
    ];
    remember(owner,t,{ date, signature: sig, delta,
      text: round+'차 '+label+' · '+t.abbr+' 수령안 '+assets.join(', ')+
        (repeat ? ' · 조건 반복' : harsh ? ' · 가치 부족' : '') },
      false, closed && !ev.accepted ? plusDays(date,2) : undefined);
  }
  const expires = plusDays(date,3);
  owner.tradeTalks = { ...Object.fromEntries(Object.entries(user.tradeTalks ?? {})
    .filter(([,v]) => v.expires >= date && v.status !== 'closed')),
    [key]: { offer, counter, round, replies, sourceMessage: source?.inboxMessageId,
      expires: source && source.expiresDate < expires ? source.expiresDate : expires,
      status: ai.allAccepted ? 'agreed' : closed ? 'closed' : 'open' } };
  return next;
}
