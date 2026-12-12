import type { Team, FreeAgent, CBAConfig } from '../types/game';
import { book, payroll, levy } from './financeBook';
import { resolveOwnerArchetype } from './frontOfficeEngine';
import { ownerLine } from './fiscal';

/** 구단별 예산은 AI의 입찰 의사에만 사용한다. CBA 한도는 계약서 검증 시 별도로 적용한다. */
export function bidBudget(team: Team, fa: FreeAgent, cba: CBAConfig) {
  const owner = resolveOwnerArchetype(team);
  const finance = book(team);
  const prior = finance.history.at(-1);
  const repeater = finance.history.slice(-4).filter((r) => r.tax > 0).length >= 3;
  const pressure = prior?.grade === 'C' ? 0.065 : prior?.grade === 'B' ? 0.035 : 0;
  const core = fa.ovr >= 89 ? 0.06 : fa.ovr >= 85 ? 0.028 : 0;
  const retained = fa.prevTeamId === team.id && !fa.renounced;
  const commitment = core * (retained ? 1 : 0.42);
  const budget =
    (finance.approvedPayroll ?? ownerLine(owner, cba)) +
    cba.salaryCap * (commitment - pressure - (repeater ? 0.022 : 0));
  const guaranteed = payroll(team);
  const short = Math.max(0, 13 - team.players.filter((p) => !p.isTwoWay).length);
  const floor = short * cba.vetMinCapHit;
  const franchise = retained && fa.ovr >= 88;
  const exception = franchise ? cba.secondApron + cba.salaryCap * (fa.ovr >= 92 ? 0.16 : 0.065) : 0;
  const room = Math.max(0, Math.floor(Math.max(exception, budget) - guaranteed - floor));
  if (room <= cba.vetMinCapHit) return cba.vetMinCapHit;
  // 고액 누진세를 감당할 수 있는지 한 번 더 검토한다. 반복 납세와 적자는 이후 협상에도 영향을 준다.
  const bill = levy(guaranteed + room + floor, cba, repeater).tax;
  const allowance =
    cba.salaryCap *
    ((owner === 'win_now' ? 0.34 : owner === 'sustainable_contender' ? 0.17 : 0.075) + commitment);
  const caution = Math.round(Math.min(0.08 * cba.salaryCap, Math.max(0, bill - allowance) * 0.2));
  return Math.max(cba.vetMinCapHit, room - (franchise ? Math.round(caution * 0.3) : caution));
}

/** 시장 마감 뒤 최저 연봉을 받으려는 선수와 상위 시장 재도전 의사가 있는 선수를 구분한다. */
export function campReserve(fa: FreeAgent, cba: CBAConfig) {
  if (fa.ovr < 77 || (fa.age >= 35 && fa.ovr < 81)) return cba.vetMinCapHit;
  return Math.max(
    cba.vetMinCapHit,
    Math.round(fa.askingSalary * (fa.ovr >= 85 ? 0.72 : fa.ovr >= 81 ? 0.59 : 0.41))
  );
}

// 대형 FA에 대한 입찰이 가능한 구단만 하위 보유권을 최소한으로 정리한다.
export function makeBidRoom(teams: Team[], pool: FreeAgent[], cba: CBAConfig, locked: Set<string>) {
  const stars = pool.filter((f) => f.ovr >= 86 && !locked.has(f.id)).sort((a, b) => b.ovr - a.ovr);
  if (!stars.length) return pool;
  const waive = new Set<string>();
  for (const team of teams) {
    const committed = payroll(team);
    if (committed >= cba.salaryFloor || team.players.filter((p) => !p.isTwoWay).length >= 15) continue;
    const holds = pool
      .filter((f) => !f.renounced && f.prevTeamId === team.id && (f.capHold ?? 0) > 0)
      .sort((a, b) => a.ovr - b.ovr || (b.capHold ?? 0) - (a.capHold ?? 0));
    if (!holds.length) continue;
    const space = cba.salaryCap - committed - holds.reduce((n, f) => n + (f.capHold ?? 0), 0);
    for (const star of stars) {
      if (star.prevTeamId === team.id) continue;
      const required = Math.ceil(star.askingSalary * 0.96);
      if (space >= required) break;
      if (cba.salaryCap - committed < required || bidBudget(team, star, cba) < required) continue;
      let available = space;
      const plan = [];
      for (const f of holds) {
        if (locked.has(f.id) || f.ovr >= Math.min(85, star.ovr - 4) || (f.isRfa && f.ovr >= 80)) continue;
        available += f.capHold ?? 0;
        plan.push(f.id);
        if (available >= required) break;
      }
      if (available >= required) {
        for (const id of plan) waive.add(id);
        break;
      }
    }
  }
  if (!waive.size) return pool;
  return pool.map((f) =>
    waive.has(f.id)
      ? { ...f, renounced: true, birdRights: 'none' as const, capHold: 0, isRfa: false, qoExtended: false }
      : f
  );
}
