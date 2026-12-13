import type { CBAConfig, OffseasonState, Player, Team } from '../types/game';
import { book, deadIn, salaryLines } from './financeBook';
import { draftSalary } from './rookieScale';
import { formatMillions } from '../utils/format';

type Cap = '1st' | '2nd';

function currentCarry(team: Team, year: number) {
  const carry = team.finance?.followingCap;
  return carry?.year === year ? carry : undefined;
}

function strictest(existing: Cap | undefined, trigger?: Cap | null) {
  return existing === '1st' ? existing : (trigger ?? existing);
}

// 제7조 §2(e)(2)(ii). 기존 시즌에만 적용되는 MLE 등의 하드캡 사유는 이월하지 않는다.
export function carryTradeCap(team: Team, year: number, level: Cap, cause: string) {
  const old = currentCarry(team, year);
  team.finance = {
    ...book(team),
    followingCap: {
      year,
      level: strictest(old?.level, level)!,
      reasons: [...new Set([...(old?.reasons ?? []), cause])],
    },
  };
}

export function pendingPicks(off: OffseasonState, team: string, give: number[] = [], receive: number[] = []) {
  return off.pickSlots
    .slice(off.currentPickIdx)
    .filter((s) => (s.ownerTeamId === team && !give.includes(s.pickNumber)) || receive.includes(s.pickNumber))
    .map((s) => s.pickNumber);
}

// §2(e)(3). 다음 시즌 한도는 이 시점의 값으로 동결한다. 미결 옵션과 수상 인상은 행사·달성 가정.
// 이 게임은 지명 시 계약도 처리하므로 남은 순번을 표준 계약으로 가정한 운영 여유도 별도로 계산한다.
export function nextApron(
  team: Team,
  cba: CBAConfig,
  year: number,
  trigger?: Cap | null,
  out: Player[] = [],
  incoming: Player[] = [],
  picks: number[] = []
) {
  const level = strictest(currentCarry(team, year)?.level, trigger);
  if (!level) return;
  const leaving = new Set(out.map((p) => p.id));
  const players = [...team.players.filter((p) => !leaving.has(p.id)), ...incoming];
  const limit = level === '1st' ? cba.firstApron : cba.secondApron;
  let committed = deadIn(team, year);
  let count = 0;
  for (const p of players) {
    if (p.isTwoWay) continue;
    const line = salaryLines(p, year - 1).find((r) => r.year === year && r.decided !== 'decline');
    if (!line) continue;
    committed +=
      (p.awardEscalator === year ? Math.round(line.salary * 1.2) : line.salary) + (line.unlikely ?? 0);
    count++;
  }
  const pending = picks.reduce((n, pick) => n + draftSalary(pick, cba), 0);
  const total = committed + pending;
  const reserve = Math.max(0, 14 - count - picks.length) * cba.vetMinCapHit;
  return { team: team.id, year, level, limit, committed, pending, total, reserve };
}

export type NextApron = NonNullable<ReturnType<typeof nextApron>>;

export function apronProblem(row: NextApron) {
  const excess = row.total + row.reserve - row.limit;
  if (excess <= 0) return;
  const label = row.level === '1st' ? '1차' : '2차';
  const reason =
    row.committed > row.limit
      ? '옵션·보너스 포함'
      : row.total > row.limit
        ? '남은 신인 계약 포함'
        : '14인 충원 여유 포함';
  const amount = excess < 10000 ? '$' + excess.toLocaleString('en-US') : formatMillions(excess);
  return row.team + ' · ' + row.year + '년 ' + label + ' 하드캡 ' + amount + ' 초과 (' + reason + ')';
}
