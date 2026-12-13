import type { DraftLotteryEntry, PlayoffState, Team } from '../types/game';
import { roll } from './playerGrowth';
import { sortConferenceStandings } from './playoffs';

// 첫 5개 원픽 순서다. 2026년 5번을 행사한 LAC가 아닌 원구단 IND를 기록한다.
export const precedingLotteries: Record<number, string[]> = {
  2025: ['DAL', 'SAS', 'PHI', 'CHA', 'UTA'],
  2026: ['WAS', 'UTA', 'MEM', 'CHI', 'IND'],
};

function position(team: Team, year: number) {
  const prior = precedingLotteries[year];
  if (prior) return prior.includes(team.id) ? prior.indexOf(team.id) + 1 : Infinity;
  return (
    team.picks.ledger?.history.find((s) => s.originalTeamId === team.id && s.year === year && s.round === 1)
      ?.pickNumber ?? Infinity
  );
}

function earliest(team: Team, year: number): 1 | 2 | 6 {
  const prior = position(team, year - 1);
  return prior <= 5 && position(team, year - 2) <= 5 ? 6 : prior === 1 ? 2 : 1;
}

export function hasLottery321(teams: Team[]) {
  return teams.length === 30 && teams.every((t) => t.picks.ledger?.revision === 12);
}

// 2027~29는 NBA의 공표 규정이다. 2030년부터는 이 제도를 연장한 게임 규칙이다.
// 정규시즌 표를 직접 쓰면 7·8위전 패자가 8번 시드를 되찾을 때 잘못 제외되므로 대진표에서 가져온다.
export function field321(
  sorted: Team[],
  teams: Team[],
  playoffs: PlayoffState | null | undefined,
  year: number
) {
  const seeds = (conf: 'East' | 'West') => {
    const ids = conf === 'East' ? playoffs?.eastSeeds : playoffs?.westSeeds;
    return ids?.length === 10
      ? ids
      : sortConferenceStandings(teams, conf)
          .slice(0, 10)
          .map((t) => t.id);
  };
  const topTen = new Set<string>(),
    one = new Set<string>(),
    two = new Set<string>(),
    provisional = new Set<string>();
  for (const conf of ['East', 'West'] as const) {
    const ids = seeds(conf);
    ids.forEach((id) => topTen.add(id));
    two.add(ids[8]);
    two.add(ids[9]);
    const game = playoffs?.series.find(
      (s) => s.round === 0 && s.conference === conf && s.highSeedNum === 7 && s.lowSeedNum === 8
    );
    const loser = game?.winnerId === ids[7] ? ids[6] : ids[7];
    one.add(loser);
    if (!game?.winnerId) provisional.add(loser);
  }
  const relegated = new Set(
    sorted
      .filter((t) => !topTen.has(t.id))
      .slice(0, 3)
      .map((t) => t.id)
  );
  const field = sorted.filter((t) => !topTen.has(t.id) || one.has(t.id) || two.has(t.id));
  const rest = sorted.filter((t) => !field.includes(t)).map((t) => t.id);
  const lottery = field.map((team, i): DraftLotteryEntry => {
    const id = team.id;
    const group = relegated.has(id)
      ? 'floor'
      : one.has(id)
        ? 'playin78'
        : two.has(id)
          ? 'playin910'
          : 'outside';
    const weight = group === 'playin78' ? 1 : group === 'outside' ? 3 : 2;
    return {
      id,
      weight,
      start: i + 1,
      finish: i + 1,
      group,
      earliest: earliest(team, year),
      demoted: team.picks.ledger?.freeze?.some((f) => f.year === year && f.last) || undefined,
      provisional: provisional.has(id) || undefined,
    };
  });
  const total = lottery.reduce((sum, v) => sum + (v.earliest === 1 && !v.demoted ? v.weight : 0), 0);
  for (const v of lottery) v.firstWeight = v.earliest === 1 && !v.demoted ? (1000 * v.weight) / total : 0;
  return { lottery, rest, second: [...lottery.map((t) => t.id).reverse(), ...rest] };
}

// 매 순위에서 자격이 있는 구단의 공만 사용한다. 남은 보장팀 수와 12순위까지 남은 자리가 같으면 보장팀만 추첨한다.
export function draw321(rows: DraftLotteryEntry[], seed: string) {
  // 맨 뒤 배정이 이미 확정된 구단을 먼저 분리한다. 1순위 추첨 뒤 밀어내면
  // 연속 지명 금지 팀이 최초 2순위에서 1순위로 올라갈 수 있다.
  const pool = rows.filter((row) => !row.demoted);
  const deferred = rows.filter((row) => row.demoted);
  const order: string[] = [];
  while (pool.length) {
    const pick = order.length + 1;
    const required = pool.filter((row) => row.group === 'floor');
    const eligible =
      required.length && required.length >= 13 - pick
        ? required
        : pool.filter((row) => pick >= (row.earliest ?? 1));
    if (!eligible.length) throw Error('로터리 대상과 과거 순번을 확인하세요.');
    let ball = roll(seed + '/321/' + pick) * eligible.reduce((n, row) => n + row.weight, 0);
    const winner = eligible.find((row) => (ball -= row.weight) < 0)!;
    order.push(winner.id);
    pool.splice(pool.indexOf(winner), 1);
  }
  return [...order, ...deferred.map((row) => row.id)];
}
