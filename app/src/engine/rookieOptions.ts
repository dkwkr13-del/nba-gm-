import type { CBAConfig, Player, RookieOption, Team } from '../types/game';

// 계약 문자열은 4단계 저장 및 초기 명단을 읽을 때만 해석한다. 해외 잔류는 실제 합류일부터 기산한다.
export function optionsFor(p: Player, year: number): RookieOption[] {
  if (p.rookieOptions) return p.rookieOptions;
  if (p.isTwoWay || !/\bTO\b/.test(p.contract) || /declined/i.test(p.contract)) return [];
  const first = /\bRS\b/.test(p.contract);
  if (!first && !p.contract.includes('2R-Exc')) return [];
  const match = p.contract.match(/(\d{4})-(\d{2,4})/);
  const start = p.rookieMeta?.entryYear ?? (match ? Number(match[1]) : p.rookieMeta?.draftYear);
  if (!start) return [];
  const last = p.contractEndYear ?? start + (first ? 4 : 3);
  const explicit = p.contract.match(/\bTO (\d{2})-/);
  const earliest = explicit ? Math.floor(start / 100) * 100 + Number(explicit[1]) : start + 2;
  const result: RookieOption[] = [];
  for (const n of [3, 4] as const) {
    const y = start + n - 1;
    if (y < earliest || y < year || y >= last || (n === 4 && !first)) continue;
    let amount = p.salary;
    for (let s = Math.max(start, year - 1); s < y; s++) amount = Math.round(amount * 1.05);
    result.push({ year: y, seasonNumber: n, salary: amount });
  }
  return result;
}

export function dueOptions(team: Team, year: number) {
  return team.players.flatMap((player) => {
    const option = optionsFor(player, year).find((o) => o.year === year && !o.decision);
    return option ? [{ player, option }] : [];
  });
}

export type OptionVotes = Record<string, 'exercise' | 'decline'>;

export function autoOption(team: Team, p: Player, option: RookieOption, cba: CBAConfig) {
  const young = /Rebuild/i.test(team.gm.direction) && p.age <= 23;
  const tax = team.payroll > cba.luxuryTax && option.salary > cba.vetMinCapHit * 2;
  const injured = (p.injury?.gamesOut ?? 0) > 20;
  const cost = Math.min(11, (option.salary / cba.salaryCap) * 115);
  const trend = p.developmentProfile?.history?.at(-1);
  const score =
    p.ovr + (young ? 3 : 0) + (trend && p.age <= 22 ? 1 : 0) - (tax ? 2 : 0) - (injured ? 3 : 0) - cost;
  return score >= 64 ? 'exercise' : 'decline';
}

export function decideOptions(
  teams: Team[],
  year: number,
  cba: CBAConfig,
  user: string | null,
  votes: OptionVotes,
  delegate=false
) {
  return teams.map((team) => ({
    ...team,
    players: team.players.map((p) => {
      const options = optionsFor(p, year);
      const due = options.find((o) => o.year === year && !o.decision);
      if (!due) return p;
      const choice = team.id === user && (votes[p.id]||!delegate) ? votes[p.id] : autoOption(team, p, due, cba);
      if (!choice) throw new Error(p.name + '의 팀 옵션을 선택하세요.');
      const declined = choice === 'decline';
      const note =
        due.seasonNumber + '년차 팀 옵션 ' + (declined ? '거절 · 자유계약 전환' : '행사 · 급여 보장');
      return {
        ...p,
        rookieOptions: options
          .filter((o) => !declined || o.year <= year)
          .map((o) => (o === due ? { ...o, decision: choice } : o)),
        salarySchedule:p.salarySchedule?.map(r=>r.year===year?{...r,guaranteed:declined?0:Math.max(0,r.salary-(r.likely??0)),decided:choice}:r),
        optionDeclined: declined,
        contractEndYear: declined ? year : p.contractEndYear,
        isExpiring: declined,
        contract: declined
          ? '신인 옵션 거절 · ' + year + ' 만료'
          : p.contract.replace(/ TO.*$/, '') +
            (options.some((o) => o.year > year)
              ? ' TO ' + String(year + 1).slice(2) + '-' + String(year + 2).slice(2)
              : ' · 보장'),
        contractHistory: [
          ...(p.contractHistory ?? []),
          {
            season: year + '-' + String(year + 1).slice(2),
            date: year + '-06-30',
            teamAbbr: team.abbr,
            type: 'option' as const,
            summary: note,
            annualSalary: declined ? 0 : due.salary,
          },
        ],
      };
    }),
  }));
}
