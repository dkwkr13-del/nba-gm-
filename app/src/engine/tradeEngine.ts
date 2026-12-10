import type { CBAConfig, Player, Team } from '../types/game';
import { formatMillions } from '../utils/format';

export interface TradePickItem {
  year: string;
  round: '1R' | '2R';
  desc: string;
}

export interface TradeValidationResult {
  valid: boolean;
  reasons: string[];
  userOutSalary: number;
  userInSalary: number;
  partnerOutSalary: number;
  partnerInSalary: number;
  userMaxIn: number;
  partnerMaxIn: number;
}

export interface TradeEvaluationResult {
  accepted: boolean;
  partnerValueGiven: number;
  partnerValueReceived: number;
  ratio: number;
  gmComment: string;
}

function maxIncomingSalary(team: Team, outgoing: number, outgoingCount: number, cba: CBAConfig): { maxIn: number; err?: string } {
  const capSpace = Math.max(0, cba.salaryCap - team.payroll);
  if (capSpace > 0) {
    return { maxIn: outgoing + capSpace };
  }
  if (team.payroll >= cba.secondApron) {
    if (outgoingCount >= 2) {
      return { maxIn: outgoing, err: `${team.abbr}은(는) 2nd Apron 초과로 2인 이상 계약 합산(Aggregation)이 불가합니다.` };
    }
    return { maxIn: outgoing }; // 100% matching
  }
  if (team.payroll >= cba.firstApron) {
    return { maxIn: Math.floor(outgoing * 1.1) }; // 110%
  }
  if (team.payroll >= cba.luxuryTax) {
    return { maxIn: Math.floor(outgoing * 1.1) + 250_000 }; // 110% + 250K
  }
  // Non-taxpayer 3-band matching
  if (outgoing <= 7_500_000) {
    return { maxIn: Math.floor(outgoing * 2.0) + 250_000 };
  }
  if (outgoing <= 29_000_000) {
    return { maxIn: outgoing + 7_500_000 };
  }
  return { maxIn: Math.floor(outgoing * 1.25) + 250_000 };
}

export function validateTradeCBA(
  userTeam: Team,
  partnerTeam: Team,
  userPlayersOut: Player[],
  partnerPlayersOut: Player[],
  userPicksOut: TradePickItem[],
  partnerPicksOut: TradePickItem[],
  cba: CBAConfig,
  currentDate: string
): TradeValidationResult {
  const reasons: string[] = [];

  if (currentDate > '2027-02-04') {
    reasons.push('2026-27 트레이드 데드라인(2027.02.04)이 지나 트레이드가 불가합니다.');
  }

  if (userPlayersOut.length + userPicksOut.length === 0 || partnerPlayersOut.length + partnerPicksOut.length === 0) {
    reasons.push('양 팀 모두 최소 1개 이상의 자산(선수 또는 픽)을 포함해야 합니다.');
  }

  const userOutSalary = userPlayersOut.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
  const partnerOutSalary = partnerPlayersOut.filter((p) => !p.isTwoWay).reduce((a, p) => a + p.salary, 0);
  const userInSalary = partnerOutSalary;
  const partnerInSalary = userOutSalary;

  const userMatch = maxIncomingSalary(userTeam, userOutSalary, userPlayersOut.length, cba);
  const partnerMatch = maxIncomingSalary(partnerTeam, partnerOutSalary, partnerPlayersOut.length, cba);

  if (userMatch.err) reasons.push(userMatch.err);
  if (partnerMatch.err) reasons.push(partnerMatch.err);

  if (userInSalary > userMatch.maxIn && userInSalary > 0) {
    reasons.push(
      `${userTeam.abbr} 연봉 매칭 초과: 수령 ${formatMillions(userInSalary)} > 허용 ${formatMillions(userMatch.maxIn)}`
    );
  }
  if (partnerInSalary > partnerMatch.maxIn && partnerInSalary > 0) {
    reasons.push(
      `${partnerTeam.abbr} 연봉 매칭 초과: 수령 ${formatMillions(partnerInSalary)} > 허용 ${formatMillions(partnerMatch.maxIn)}`
    );
  }

  // Hard cap checks
  const userNewPayroll = userTeam.payroll - userOutSalary + userInSalary;
  const partnerNewPayroll = partnerTeam.payroll - partnerOutSalary + partnerInSalary;

  if (userTeam.hardCap === '1st' && userNewPayroll > cba.firstApron) {
    reasons.push(`${userTeam.abbr} 1st Apron 하드캡(${formatMillions(cba.firstApron)}) 초과`);
  }
  if (userTeam.hardCap === '2nd' && userNewPayroll > cba.secondApron) {
    reasons.push(`${userTeam.abbr} 2nd Apron 하드캡(${formatMillions(cba.secondApron)}) 초과`);
  }
  if (partnerTeam.hardCap === '1st' && partnerNewPayroll > cba.firstApron) {
    reasons.push(`${partnerTeam.abbr} 1st Apron 하드캡(${formatMillions(cba.firstApron)}) 초과`);
  }
  if (partnerTeam.hardCap === '2nd' && partnerNewPayroll > cba.secondApron) {
    reasons.push(`${partnerTeam.abbr} 2nd Apron 하드캡(${formatMillions(cba.secondApron)}) 초과`);
  }

  // Roster limit (max 15 standard)
  const userStdAfter =
    userTeam.players.filter((p) => !p.isTwoWay).length -
    userPlayersOut.filter((p) => !p.isTwoWay).length +
    partnerPlayersOut.filter((p) => !p.isTwoWay).length;
  const partnerStdAfter =
    partnerTeam.players.filter((p) => !p.isTwoWay).length -
    partnerPlayersOut.filter((p) => !p.isTwoWay).length +
    userPlayersOut.filter((p) => !p.isTwoWay).length;

  if (userStdAfter > 15) reasons.push(`${userTeam.abbr} 표준 로스터 15명 초과 (${userStdAfter}명)`);
  if (partnerStdAfter > 15) reasons.push(`${partnerTeam.abbr} 표준 로스터 15명 초과 (${partnerStdAfter}명)`);

  return {
    valid: reasons.length === 0,
    reasons,
    userOutSalary,
    userInSalary,
    partnerOutSalary,
    partnerInSalary,
    userMaxIn: userMatch.maxIn,
    partnerMaxIn: partnerMatch.maxIn,
  };
}

function playerTradeValue(p: Player, direction: string): number {
  const isRebuilder = direction.includes('Rebuilder') || direction.includes('Young');
  const isContender = direction.includes('Contender');

  // Exponential curve so superstars (90+) are dramatically more valuable than role players
  let base = Math.pow(Math.max(1, p.ovr - 64), 2.15) * 1.4;

  // Age modifier
  if (p.age <= 23) base *= isRebuilder ? 1.42 : 1.18;
  else if (p.age <= 27) base *= 1.12;
  else if (p.age >= 34) base *= isRebuilder ? 0.55 : 0.78;
  else if (p.age >= 31) base *= isRebuilder ? 0.75 : 0.92;

  // Contenders value proven stars (OVR 82+) higher
  if (isContender && p.ovr >= 82) base *= 1.2;

  // Contract efficiency
  const salaryM = p.salary / 1_000_000;
  if (salaryM > 38 && p.ovr < 84) base *= 0.7;
  if (salaryM < 12 && p.ovr >= 78) base *= 1.25;

  // Season-ending injury discount
  if (p.injury?.severity === 'season') base *= 0.72;

  return Math.round(base);
}

function pickTradeValue(pick: TradePickItem, direction: string): number {
  const isRebuilder = direction.includes('Rebuilder') || direction.includes('Young');
  const base = pick.round === '1R' ? 280 : 55;
  const nearBonus = Number(pick.year) <= 2028 ? 1.12 : 1.0;
  return Math.round(base * nearBonus * (isRebuilder ? 1.3 : 0.92));
}

export function evaluateTradeAI(
  partnerTeam: Team,
  userPlayersOut: Player[],
  partnerPlayersOut: Player[],
  userPicksOut: TradePickItem[],
  partnerPicksOut: TradePickItem[]
): TradeEvaluationResult {
  const dir = partnerTeam.gm.direction;

  const partnerValueReceived =
    userPlayersOut.reduce((sum, p) => sum + playerTradeValue(p, dir), 0) +
    userPicksOut.reduce((sum, pk) => sum + pickTradeValue(pk, dir), 0);

  const partnerValueGiven =
    partnerPlayersOut.reduce((sum, p) => sum + playerTradeValue(p, dir), 0) +
    partnerPicksOut.reduce((sum, pk) => sum + pickTradeValue(pk, dir), 0);

  const ratio = partnerValueGiven > 0 ? partnerValueReceived / partnerValueGiven : 1.5;

  // Franchise cornerstone protection: AI rarely trades OVR 92+ unless massive overpay (>=1.28)
  const givingSuperstar = partnerPlayersOut.some((p) => p.ovr >= 92);
  const threshold = givingSuperstar ? 1.26 : 0.96;
  const accepted = ratio >= threshold;

  let gmComment = '';
  if (accepted) {
    gmComment = `GM ${partnerTeam.gm.name}: "우리 팀의 [${dir}] 방향성과 잘 맞는 제안입니다. 트레이드에 합의합니다!"`;
  } else if (givingSuperstar) {
    gmComment = `GM ${partnerTeam.gm.name}: "프랜차이즈 핵심 슈퍼스타를 내주려면 압도적인 1라운드 픽과 젊은 코어 패키지가 필요합니다."`;
  } else if (ratio >= 0.8) {
    gmComment = `GM ${partnerTeam.gm.name}: "근접한 제안이지만 가치가 조금 부족합니다. 1라운드 픽이나 유망주를 추가해 주세요."`;
  } else {
    gmComment = `GM ${partnerTeam.gm.name}: "우리 팀에 불리한 조건입니다. 현재 패키지로는 협상이 어렵습니다."`;
  }

  return {
    accepted,
    partnerValueGiven,
    partnerValueReceived,
    ratio,
    gmComment,
  };
}
