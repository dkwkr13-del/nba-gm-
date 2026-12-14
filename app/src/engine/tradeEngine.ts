import { recall } from './affiliateRecord';
import {changeClub} from './contractRecord';
import {movedPlayer} from './clubRelations';
import { consentRefusal, hasConsentRight, tradeRestriction } from './tradeRules';
import { leagueYear } from './financeBook';
import { exceptionSeason, summerCapYear } from './seasonDates';
import { nextApron, apronProblem } from './summerApron';
import {activeSalary,salaryMatch,recordExchange} from './exchange';
import { applyLedger,availableAssets,validateLedger } from './pickLedger';
import { remember, valuationFactor } from './gmRelations';
import type {
  CBAConfig,
  LeagueTradeRecord,
  LeagueTradeTeamSummary,
  MultiTeamTradeProposal,
  TradePickTransfer,
  Player,
  Team,
} from '../types/game';
import { computeTeamOvr, formatMillions } from '../utils/format';

export interface TradePickItem {
  assetId?:string;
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
  matchIn?: number;
  matchOut?: number;
  maxIn: number;
  tpeUsed?:number;
  tpeCreated?:number;
  triggers?:'1st'|'2nd'|null;
  prePayroll: number;
  postPayroll: number;
  preApron: number;
  postApron: number;
  stdCountAfter: number;
  outAssetCount: number;
  inAssetCount: number;
  passed: boolean;
  reasons: string[];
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

export function splitPickSegments(desc: string): string[] {
  return desc
    .split(/\s*\|\s*\+\s*|\s+\+\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isOwnedPickSegment(seg: string): boolean {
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

// 전달 이력을 팀별로 보존한다. 같은 거래에 포함된 송출을 전부 확정한 다음 수령분을 붙인다.
// 예를 들어 A가 B와 같은 연도의 지명권을 교환해도 이번에 받은 지명권을 즉시 돌려주지 않는다.
export function transferFuturePicks(teams:Team[],transfers:TradePickTransfer[]) {
  if (!transfers.length) return;
  if(teams[0]?.picks.ledger)return applyLedger(teams,transfers);
  const map=new Map(teams.map(t=>[t.id,t]));
  let sequence=teams.reduce((n,t)=>Math.max(n,t.picks.outgoing?.at(-1)?.sequence ?? 0),0);
  const incoming:{bucket:Record<string,string>; year:string; label:string}[]=[];
  for (const pk of transfers) {
    const from=map.get(pk.fromTeamId), to=map.get(pk.toTeamId);
    if (!from || !to || from===to) continue;
    const round=pk.round==='1R'?1:2;
    const bucket=round===1?'firstRound':'secondRound';
    const assets=splitPickSegments(from.picks[bucket][pk.year] ?? '');
    const index=assets.findLastIndex(seg=>isOwnedPickSegment(seg) && (round===2 || !/frozen/i.test(seg)));
    if (index<0) continue;
    const [asset]=assets.splice(index,1);
    (from.picks.outgoing ??= []).push({year:pk.year,round,to:to.id,sequence:++sequence,asset});
    from.picks[bucket][pk.year]=assets.some(isOwnedPickSegment)?assets.join(' + '):'To '+to.abbr+' (traded)';
    incoming.push({bucket:to.picks[bucket],year:pk.year,label:from.abbr+' '+pk.round});
  }
  for (const {bucket,year,label} of incoming) bucket[year]=[bucket[year],label].filter(Boolean).join(' + ');
}

export function getTradablePicks(team: Team, seasonStartYear = 2026): TradePickItem[] {
  if(team.picks.ledger)return availableAssets(team,seasonStartYear+1).map(a=>({assetId:a.id,year:String(a.year),round:a.round===1?'1R':'2R',desc:a.original+' 원픽 · '+a.year+' '+a.round+'R'}));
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

/**
 * Full 2026-27 NBA CBA validator for two- to four-team trades.
 */
export function validateMultiTeamTradeCBA(
  teamsMap: Map<string, Team>,
  proposal: MultiTeamTradeProposal,
  cba: CBAConfig,
  currentDate: string,
  seasonStartYear = 2026,
  options?: { allowOffseasonDraftNight?: boolean }
): MultiTeamTradeValidationResult {
  const reasons: string[] = [];
  const perTeam: Record<string, TeamTradeCBAStatus> = {};

  const uniqueTeamIds = [...new Set(proposal.teamIds)];
  if (uniqueTeamIds.length !== proposal.teamIds.length || uniqueTeamIds.length < 2 || uniqueTeamIds.length > 4) {
    reasons.push('트레이드는 2~4개의 서로 다른 팀으로 구성되어야 합니다.');
  }

  // Trade deadline check (Feb 4 ~ before offseason rollover / July 1), bypassed during live Draft Night
  const deadline = getTradeDeadlineDate(seasonStartYear);
  const offseasonOpen = `${seasonStartYear + 1}-06-25`;
  if (!options?.allowOffseasonDraftNight && currentDate > deadline && currentDate < offseasonOpen) {
    reasons.push(
      `${seasonStartYear}-${String(seasonStartYear + 1).slice(2)} 트레이드 데드라인(${deadline})이 지나 시즌 종료 전까지 트레이드가 불가합니다.`
    );
  }

  if ([...proposal.playerTransfers, ...proposal.pickTransfers].some(tr =>
    !uniqueTeamIds.includes(tr.fromTeamId) || !uniqueTeamIds.includes(tr.toTeamId))) {
    reasons.push('참가 구단 사이에서만 자산을 이동할 수 있습니다.');
  }

  // Duplicate transfer & self-transfer checks
  const seenPlayers = new Set<string>();
  for (const pt of proposal.playerTransfers) {
    if (pt.fromTeamId === pt.toTeamId) {
      reasons.push('같은 팀으로 선수를 송출할 수 없습니다.');
    }
    if (!teamsMap.get(pt.fromTeamId)?.players.some(p => p.id === pt.playerId)) {
      reasons.push('선수의 소속이 변경되었습니다. 거래 조건을 다시 확인하세요.');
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
    const key = pk.assetId??`${pk.fromTeamId}-${pk.year}-${pk.round}`;
    if (seenPicks.has(key)) {
      reasons.push('동일 드래프트 픽이 중복 선택되었습니다.');
    }
    seenPicks.add(key);
  }

  if(proposal.swap||proposal.pickTransfers.length) {
    if(proposal.swap&&!uniqueTeamIds.every(id=>teamsMap.get(id)?.picks.ledger))reasons.push('스왑 원장을 불러오세요.');
    reasons.push(...validateLedger(teamsMap,proposal,seasonStartYear,cba));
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

    const outPlayers = outTransfers
      .map((t) => team.players.find((p) => p.id === t.playerId))
      .filter((p): p is Player => Boolean(p));

    const inPlayers = inTransfers
      .map((t) => {
        const src = teamsMap.get(t.fromTeamId);
        return src?.players.find((p) => p.id === t.playerId);
      })
      .filter((p): p is Player => Boolean(p));

    const outAssetCount = outPlayers.length + outPicks.length + (proposal.swap?.inputs.filter(p=>p.from===tid).length??0);
    const inAssetCount = inPlayers.length + inPicks.length + (proposal.swap?.order.filter(id=>id===tid).length??0);

    if (outAssetCount === 0 || inAssetCount === 0) {
      teamReasons.push(`${team.abbr}: 모든 참가 팀은 최소 1개 자산을 송출하고 1개 이상 수령해야 합니다.`);
    }

    const outStd = outPlayers.filter((p) => !p.isTwoWay);
    const inStd = inPlayers.filter((p) => !p.isTwoWay);
    const carryYear = summerCapYear(currentDate);
    const payable = (n:number, p:Player) => n + (!carryYear || activeSalary(p,carryYear-1) ? p.salary : 0);
    const outSalary = outStd.reduce(payable,0);
    const inSalary = inStd.reduce(payable,0);

    const match = salaryMatch(team,outStd,inStd,cba,currentDate);
    if (match.err) teamReasons.push(match.err);
    if (carryYear) {
      const next = nextApron(team,cba,carryYear,match.cap,outStd,inStd);
      const problem = next && apronProblem(next);
      if (problem) teamReasons.push(problem);
    }

    if (match.matchIn > match.maxIn) {
      teamReasons.push(
        `${team.abbr} 연봉 매칭 초과: 수령 ${formatMillions(match.matchIn)} > 허용 ${formatMillions(match.maxIn)}`
      );
    }

    const postPayroll = team.payroll - outSalary + inSalary;

    // Hard Cap enforcement (allows salary dumps if raw sheet started slightly above)
    if (team.hardCap === '1st' && match.postApron > cba.firstApron && match.postApron > match.preApron) {
      teamReasons.push(`${team.abbr}: 1st Apron 하드캡(${formatMillions(cba.firstApron)}) 초과 불가`);
    }
    if (team.hardCap === '2nd' && match.postApron > cba.secondApron && match.postApron > match.preApron) {
      teamReasons.push(`${team.abbr}: 2nd Apron 하드캡(${formatMillions(cba.secondApron)}) 초과 불가`);
    }

    // Roster limits (10..15 standard players)
    const curStdCount = team.players.filter((p) => !p.isTwoWay).length;
    const stdCountAfter = curStdCount - outStd.length + inStd.length;
    const hardLimit=match.cap==='1st'||team.hardCap==='1st'?cba.firstApron:match.cap==='2nd'||team.hardCap==='2nd'?cba.secondApron:Infinity;
    if(team.picks.ledger&&match.postApron+Math.max(0,14-stdCountAfter)*cba.vetMinCapHit>hardLimit&&
       (stdCountAfter<curStdCount||match.postApron>match.preApron))teamReasons.push(team.id+' · 거래 후 14명까지 충원할 최저연봉 여유가 없습니다.');
    if (stdCountAfter > 15) {
      teamReasons.push(`${team.abbr}: 표준 로스터 15명 초과 (${stdCountAfter}명)`);
    }
    if (stdCountAfter < 10) {
      teamReasons.push(`${team.abbr}: 최소 표준 로스터 10명 미달 (${stdCountAfter}명)`);
    }

    // No-Trade Clause (NTC) check
    for (const tr of outTransfers) {
      const pl = team.players.find((p) => p.id === tr.playerId);
      const dest = teamsMap.get(tr.toTeamId);
      if (pl && dest) {
        const issue = tradeRestriction(pl,currentDate) ?? consentRefusal(pl,dest,leagueYear(currentDate),currentDate);
        if (issue) teamReasons.push(issue);
      }
    }

    // Verify outgoing picks are actually owned and not frozen
    for (const pk of outPicks) {
      if(team.picks.ledger)continue;
      const bucket = pk.round === '1R' ? team.picks.firstRound : team.picks.secondRound;
      const desc = bucket[pk.year] ?? '';
      if (desc !== pk.desc) teamReasons.push(team.abbr+' 지명권 구성이 변경되었습니다.');
      const tradableSegs = splitPickSegments(desc).filter(
        (s) => isOwnedPickSegment(s) && (pk.round === '2R' || !s.toLowerCase().includes('frozen'))
      );
      if (tradableSegs.length === 0) {
        teamReasons.push(
          `${team.abbr}: ${pk.year}년 ${pk.round} 픽은 보유 중이 아니거나 동결(Frozen)되어 트레이드할 수 없습니다.`
        );
      }
    }

    // 2nd Apron 7-year pick trade restriction & Stepien Rule for outgoing 1R picks
    const out1R = outPicks.filter((pk) => pk.round === '1R');
    if (out1R.length > 0 && !team.picks.ledger) {
      if (match.preApron >= cba.secondApron) {
        const forbidden7th = out1R.find((pk) => Number(pk.year) >= seasonStartYear + 7);
        if (forbidden7th) {
          teamReasons.push(
            `${team.abbr}: 2nd Apron 초과 팀은 7년 뒤(${forbidden7th.year}) 1라운드 픽을 트레이드할 수 없습니다.`
          );
        }
      }

      // Stepien Rule: check consecutive years touched by outgoing 1R picks
      const postHas1R: Record<number, boolean> = {};
      for (let y = seasonStartYear + 1; y <= seasonStartYear + 7; y++) {
        const yr = String(y);
        const orig = team.picks.firstRound[yr];
        const outCount = out1R.filter((pk) => pk.year === yr).length;
        const inCount = inPicks.filter((pk) => pk.round === '1R' && pk.year === yr).length;
        const ownedBefore = countOwnedPicksInSlot(orig);
        postHas1R[y] = Math.max(0, ownedBefore - outCount) + inCount > 0;
      }

      for (const pk of out1R) {
        const y = Number(pk.year);
        if (!postHas1R[y]) {
          const prevEmpty = y - 1 >= seasonStartYear + 1 && !postHas1R[y - 1];
          const nextEmpty = y + 1 <= seasonStartYear + 7 && !postHas1R[y + 1];
          if (prevEmpty || nextEmpty) {
            teamReasons.push(
              `${team.abbr}: 스텝이언 룰 위반 — ${y}년 1라운드 픽 송출 시 연속 2년 1라운드 픽 공백이 발생합니다.`
            );
            break;
          }
        }
      }
    }

    perTeam[tid] = {
      teamId: tid,
      teamAbbr: team.abbr,
      outSalary,
      inSalary,
      matchIn:match.matchIn,matchOut:match.matchOut,
      maxIn: match.maxIn,
      tpeUsed:match.tpe?.amount,tpeCreated:match.issued,triggers:match.cap,
      prePayroll: team.payroll,
      postPayroll,
      preApron:match.preApron,
      postApron:match.postApron,
      stdCountAfter,
      outAssetCount,
      inAssetCount,
      passed: teamReasons.length === 0,
      reasons: teamReasons,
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
  pick: { year: string; round: '1R' | '2R'; protection?: TradePickTransfer['protection'] },
  direction: string,
  liveStance: LiveTradeStance,
  seasonStartYear = 2026
): number {
  const isRebuilder = liveStance === 'Seller' || direction.includes('Rebuilder') || direction.includes('Young');
  const base = pick.round === '1R' ? 290 : 58;
  const nearBonus = Number(pick.year) <= seasonStartYear + 2 ? 1.12 : 1.0;
  const risk=pick.protection?1-(pick.protection.levels[0]/30)*(pick.protection.levels.length>1?.6:pick.protection.fallback==='void'?1:.8):1;
  return Math.round(base * nearBonus * risk * (isRebuilder ? 1.32 : 0.9));
}

/**
 * Evaluates a two- to four-team trade for every AI team involved.
 */
export function evaluateMultiTeamTradeAI(
  teamsMap: Map<string, Team>,
  proposal: MultiTeamTradeProposal,
  userTeamId: string | null,
  allTeams: Team[],
  currentDate: string,
  seasonStartYear = 2026
): MultiTeamTradeEvaluationResult {
  const panic = isDeadlinePanicWindow(currentDate, seasonStartYear);
  const evaluations: TeamTradeAIEval[] = [];

  for (const tid of [...new Set(proposal.teamIds)]) {
    if (tid === userTeamId) continue;
    const team = teamsMap.get(tid);
    if (!team) continue;

    const dir = team.gm.direction;
    const liveStance = getTeamLiveStance(team, allTeams);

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

    let valueReceived =
      inPlayers.reduce((sum, p) => sum + playerTradeValue(p, dir, liveStance), 0) +
      inPicks.reduce((sum, pk) => sum + pickTradeValue(pk, dir, liveStance, seasonStartYear), 0);

    let valueGiven =
      outPlayers.reduce((sum, p) => sum + playerTradeValue(p, dir, liveStance), 0) +
      outPicks.reduce((sum, pk) => sum + pickTradeValue(pk, dir, liveStance, seasonStartYear), 0);

    const swap=proposal.swap;
    if(swap){
      const price=pickTradeValue({round:'1R',year:String(swap.year)},dir,liveStance,seasonStartYear);
      const size=swap.inputs.length;
      const risk=swap.inputs.reduce((n,v)=>n+v.protect,0)/Math.max(1,30*size);
      valueGiven+=swap.inputs.filter(i=>i.from===tid).length*price;
      valueReceived+=swap.order.reduce((n,id,i)=>n+(id===tid?price*(1+(.5-i/Math.max(1,size-1))*(1-risk)):0),0);
    }
    // Salary relief bonus if team dumps significant money while over luxury tax
    const outSal = outPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    const inSal = inPlayers.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
    if (team.payroll >= 200_428_000 && outSal - inSal >= 6_000_000) {
      valueReceived += Math.round(((outSal - inSal) / 1_000_000) * 8);
    }

    const peers = proposal.teamIds.flatMap(id => id !== tid && teamsMap.has(id) ? [teamsMap.get(id)!] : []);
    valueReceived *= valuationFactor(team, peers, inPlayers, inPicks.length, outSal - inSal);
    const ratio = valueGiven > 0 ? valueReceived / valueGiven : 1.5;

    // Franchise cornerstone protection
    const givingSuperstar = outPlayers.some((p) => p.ovr >= 91 && p.age <= 31);
    let threshold = givingSuperstar ? 1.28 : 0.96;

    // §84-B Deadline Panic: sellers become more willing to deal veterans near deadline
    if (panic && liveStance === 'Seller' && !givingSuperstar) {
      threshold = 0.9;
    }

    const accepted = ratio >= threshold;

    let comment = '';
    if (accepted) {
      comment = `GM ${team.gm.name} (${team.abbr} · ${liveStance}): "우리 팀의 [${dir}] 기조와 맞는 합리적인 딜입니다. 승인합니다!"`;
    } else if (givingSuperstar) {
      comment = `GM ${team.gm.name} (${team.abbr}): "프랜차이즈 코어 슈퍼스타를 내주려면 압도적인 1라운드 픽과 젊은 핵심 패키지가 필요합니다."`;
    } else if (ratio >= threshold - 0.14) {
      comment = `GM ${team.gm.name} (${team.abbr}): "거의 근접했지만 가치가 살짝 부족합니다. 드래프트 픽이나 로테이션 자원을 보태 주세요."`;
    } else {
      comment = `GM ${team.gm.name} (${team.abbr}): "현재 제안은 우리 구단에 불리합니다. 협상이 어렵습니다."`;
    }

    evaluations.push({
      teamId: team.id,
      teamAbbr: team.abbr,
      gmName: team.gm.name,
      direction: dir,
      liveStance,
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

// 일반·드래프트·사인앤트레이드에서 이적한 계약은 같은 기준으로 이력을 갱신한다.
// 6월 이적은 직전 시즌의 경력과 버드권을 보존하고 새 구단 근속은 다음 시즌부터 시작한다.
export function recordPlayerMove(src: Team, dst: Team, p: Player, date: string, season: string) {
  movedPlayer(src,p,date);
  recall(src, p, date, '이적');
  const reset = hasConsentRight(p,leagueYear(date));
  changeClub(p,exceptionSeason(date));
  if (reset && p.serviceRecord) p.serviceRecord.bird=0;
  p.contractHistory = [
    {
      season,
      date,
      teamAbbr: dst.abbr,
      type: 'trade',
      summary: `트레이드 이적 (${src.abbr} → ${dst.abbr} · ${p.contract})`,
      annualSalary: p.salary,
    },
    ...(p.contractHistory ?? []),
  ];
}

/**
 * Pure function that executes a validated two- to four-team trade on a cloned teams array
 * and returns the updated teams plus a formatted LeagueTradeRecord.
 */
export function applyMultiTeamTrade(
  teams: Team[],
  proposal: MultiTeamTradeProposal,
  date: string,
  season: string,
  isAiGenerated: boolean,
  cba?:CBAConfig
): { teams: Team[]; record: LeagueTradeRecord } {
  const nextTeams = structuredClone(teams);
  const teamMap = new Map(nextTeams.map((t) => [t.id, t]));

  // Snapshot players being moved before mutating rosters
  const movedPlayers: { player: Player; fromId: string; toId: string }[] = [];
  for (const tr of proposal.playerTransfers) {
    const src = teamMap.get(tr.fromTeamId);
    const pl = src?.players.find((p) => p.id === tr.playerId);
    if (src && pl) {
      movedPlayers.push({ player: structuredClone(pl), fromId: tr.fromTeamId, toId: tr.toTeamId });
    }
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

  for(const mv of movedPlayers) {
    recordPlayerMove(teamMap.get(mv.fromId)!,teamMap.get(mv.toId)!,mv.player,date,season);
  }
  // Add incoming players to destination teams
  for (const mv of movedPlayers) {
    const dst = teamMap.get(mv.toId)!;
    dst.players.push(mv.player);
    if (!mv.player.isTwoWay) {
      dst.payroll += mv.player.salary;
    }
  }

  if(nextTeams[0]?.picks.ledger)applyLedger(nextTeams,proposal.pickTransfers,proposal.swap);
  else transferFuturePicks(nextTeams,proposal.pickTransfers);

  // Recompute teamOvr for involved teams
  const uniqueIds = [...new Set(proposal.teamIds)];
  for (const tid of uniqueIds) {
    const t = teamMap.get(tid);
    if (t) t.teamOvr = computeTeamOvr(t.players);
    if(t&&cba){
      const out=movedPlayers.filter(m=>m.fromId===tid).map(m=>m.player);
      const incoming=movedPlayers.filter(m=>m.toId===tid).map(m=>m.player);
      recordExchange(teams.find(team=>team.id===tid)!,t,out,incoming,cba,date);
    }
  }

  const summary: LeagueTradeTeamSummary[] = uniqueIds.map((tid) => {
    const recPlayers = movedPlayers
      .filter((m) => m.toId === tid)
      .map((m) => `${m.player.name} (${m.player.pos}, OVR ${m.player.ovr})`);
    const recPicks = proposal.pickTransfers
      .filter((pk) => pk.toTeamId === tid)
      .map((pk) => `${pk.year} ${pk.round} (from ${pk.fromTeamId})`);
    proposal.swap?.order.forEach((owner,i)=>{if(owner===tid)recPicks.push(proposal.swap!.year+' 스왑 '+(i+1)+'순위')});
    return { teamId: tid, receivedPlayerIds:movedPlayers.filter(m=>m.toId===tid).map(m=>m.player.id),receivedPlayers: recPlayers, receivedPicks: recPicks };
  });

  // Build crisp headline highlighting top OVR player moved
  const topMoved = [...movedPlayers].sort((a, b) => b.player.ovr - a.player.ovr)[0];
  const isMulti = uniqueIds.length >= 3;
  const teamJoin = uniqueIds.join(' · ');
  const headline = isMulti
    ? `[${uniqueIds.length}팀 트레이드] ${teamJoin} — ${topMoved ? `${topMoved.player.name} ${topMoved.toId} 이적 포함` : '다자 거래 성사'}`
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

  for (const [i,id] of uniqueIds.entries()) {
    const team = teamMap.get(id)!;
    for (const other of uniqueIds.slice(i+1)) {
      remember(team, teamMap.get(other)!, { date, text: headline, delta: 5 }, true);
    }
    for (const [key,talk] of Object.entries(team.tradeTalks ?? {})) {
      if (talk.offer.teamIds.every(tid => uniqueIds.includes(tid))) delete team.tradeTalks![key];
    }
  }
  return { teams: nextTeams, record };
}
