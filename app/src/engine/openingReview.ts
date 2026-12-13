import league from '../data/leagueData.json';
import review from '../data/openingReview.json';
import type { Player, Team } from '../types/game';
import { computeTeamOvr } from '../utils/format';
import { openingHealth } from './injurySites';
import { openingPlayer } from './contractRecord';
import { deadIn, freshFinance, payroll, type ReleaseCharge } from './financeBook';

export const openingAdditions = review.add as unknown as Record<string, Player | undefined>;
export const omittedAtStart = new Set(review.remove);
export const priorCharges = review.charges as Record<string, ReleaseCharge[] | undefined>;

// 저장 불러오기는 이 함수를 거치지 않는다. 구단의 과거 지급 의무는 선수의 현 계약과 다른 키로 구분한다.
export function cloneInitialTeams(camp = false): Team[] {
  const initial = structuredClone(league.teams) as unknown as Team[];
  return initial.map((t) => {
    if (!camp) {
      const incoming = openingAdditions[t.id];
      t.players = t.players.filter((p) => !omittedAtStart.has(p.id));
      if (incoming) t.players.push(structuredClone(incoming));
    }
    t.players = t.players.map((p) => openingHealth(openingPlayer(p)));
    const charges = structuredClone(priorCharges[t.id] ?? []);
    const priorTax = structuredClone(review.priorTax[t.id as keyof typeof review.priorTax]);
    t.finance = { ...freshFinance(), charges, priorTax };
    t.deadCap = deadIn(t, 2026);
    t.deadCapNote = charges.map((v) => v.name + ' ' + v.reason).join(' · ') || '없음';
    t.payroll = payroll(t);
    t.teamOvr = computeTeamOvr(t.players);
    return {
      ...t,
      wins: 0,
      losses: 0,
      homeWins: 0,
      homeLosses: 0,
      awayWins: 0,
      awayLosses: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      streak: 0,
      last10: [],
    };
  });
}
