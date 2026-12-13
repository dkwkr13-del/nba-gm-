import { leagueInjuries } from './injurySites';
import { apronPay } from './financeBook';
import type {
  Team,
  Player,
  PlayerCareerStats,
  PlayerSeasonStats,
  CBAConfig,
  ScheduledGame,
  DraftArchive,
} from '../types/game';

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
const per = (value: number, n: number) => (n ? Math.round((value * 1000) / n) / 1000 : 0);
export function seasonReport(
  teams: Team[],
  stats: Record<string, PlayerSeasonStats>,
  cba: CBAConfig,
  schedule: ScheduledGame[]
) {
  const games = schedule.filter((v) => v.played && !v.isPreseason && v.countsForStandings !== false);
  const count = games.length * 2;
  const players = teams.flatMap((t) => t.players);
  const standard = players.filter((p) => !p.isTwoWay);
  const lines = Object.values(stats).filter((p) => p.gp > 0);
  const total = (
    k: 'pts' | 'fgm' | 'fga' | 'tpa' | 'tpm' | 'fta' | 'ftm' | 'ast' | 'stl' | 'reb' | 'blk' | 'tov' | 'min'
  ) => sum(lines.map((p) => p[k] ?? 0));
  const pts = total('pts'),
    shots = total('fga'),
    ft = total('fta'),
    min = total('min');
  const split = teams.map((t) => ({
    id: t.id,
    wins: t.wins,
    spend: per(t.payroll * 100, cba.salaryCap),
    absent: t.availability?.missed,
    score: per(t.pointsFor, t.wins + t.losses),
    against: per(t.pointsAgainst, t.wins + t.losses),
  }));
  const possessions = games.every((g) => g.possessions !== undefined)
    ? sum(games.map((g) => g.possessions!))
    : undefined;
  const complete = teams.every((t) => t.availability);
  const gross = sum(teams.map((t) => t.payroll));
  const actual = players.filter((p) => stats[p.id]?.gp);
  return {
    count: games.length,
    points: per(pts, count),
    efg: per(100 * (total('fgm') + 0.5 * total('tpm')), shots),
    ts: per(50 * pts, shots + 0.44 * ft),
    pace: possessions ? per(240 * possessions, min) : undefined,
    offense: possessions ? per(100 * pts, possessions) : undefined,
    ftRate: per(100 * ft, shots),
    threeRate: per(100 * total('tpa'), shots),
    threePct: per(100 * total('tpm'), total('tpa')),
    fga: per(shots, count),
    tpa: per(total('tpa'), count),
    fta: per(ft, count),
    fg: per(100 * total('fgm'), shots),
    ft: per(100 * total('ftm'), ft),
    ast: per(total('ast'), count),
    stl: per(total('stl'), count),
    reb: per(total('reb'), count),
    blk: per(total('blk'), count),
    tov: lines.every((v) => v.tov !== undefined) ? per(total('tov'), count) : undefined,
    close: games.filter((g) => Math.abs(g.homeScore! - g.awayScore!) <= 5).length,
    blowout: games.filter((g) => Math.abs(g.homeScore! - g.awayScore!) >= 20).length,
    overtime: games.every((g) => g.overtimes !== undefined)
      ? games.filter((g) => g.overtimes).length
      : undefined,
    stars: players.filter((p) => p.ovr >= 90).length,
    age: per(sum(players.map((p) => p.age)), players.length),
    young: players.filter((p) => p.age <= 24).length,
    vets: players.filter((p) => p.age >= 35).length,
    paid: per(100 * gross, teams.length * cba.salaryCap),
    averageSalary: per(sum(standard.map((p) => p.salary)), standard.length),
    taxed: teams.filter((t) => t.payroll > cba.luxuryTax).length,
    apron: teams.filter((t) => apronPay(t) > cba.secondApron).length,
    floor: teams.filter((t) => t.payroll < cba.salaryFloor).length,
    active: actual.length,
    roster: players.length,
    tw: players.length - standard.length,
    medical: complete
      ? {
          absent: per(sum(teams.map((t) => t.availability!.missed)), teams.length),
          injuries: sum(teams.map((t) => t.availability!.incidents)),
          major: sum(teams.map((t) => t.availability!.major)),
          recurring: sum(teams.map((t) => t.availability!.recurrence)),
          sites: leagueInjuries(teams),
        }
      : undefined,
    teams: split,
  };
}
export type SeasonReport = ReturnType<typeof seasonReport>;
export const groups = [
  { lo: 1, hi: 5, label: '1~5순위' },
  { lo: 6, hi: 14, label: '6~14순위' },
  { lo: 15, hi: 30, label: '15~30순위' },
  { lo: 31, hi: 45, label: '31~45순위' },
  { lo: 46, hi: 60, label: '46~60순위' },
  { lo: 61, hi: 61, label: '미지명' },
] as const;
export function draftOutcomes(a: DraftArchive, roster: Player[], career: Record<string, PlayerCareerStats>) {
  const byProspect = new Map(
    roster
      .filter((p) => p.rookieMeta?.draftYear === a.year && p.rookieMeta.prospectId)
      .map((v) => [v.rookieMeta!.prospectId!, v])
  );
  const records = new Map(
    Object.values(career)
      .filter((c) => c.draftYear === a.year && c.prospectId)
      .map((v) => [v.prospectId!, v])
  );
  const all = [
    ...a.rows.map((r) => ({
      pick: r.pick,
      id: r.prospectId,
      original: r.teamId.toLowerCase() + '-rookie-' + a.year + '-' + r.pick,
    })),
    ...(a.undrafted ?? []).map((id) => ({ pick: 61, id, original: '' })),
  ];
  const evaluated = all.map((r) => {
    const p =
      byProspect.get(r.id) ??
      (r.pick <= 60
        ? roster.find((v) => v.rookieMeta?.draftYear === a.year && v.rookieMeta.draftPick === r.pick)
        : undefined);
    const past = records.get(r.id) ?? career[p?.id ?? r.original];
    const gp = past?.gp ?? 0;
    return {
      ...r,
      p,
      past,
      gp,
      ppg: per(past?.pts ?? 0, gp),
      missed: past?.absences ?? sum((p?.injuryHistory ?? []).map((i) => i.gamesMissed)),
      active: !!p,
    };
  });
  const bands = groups.flatMap(({ lo, hi, label }) => {
    const bucket = evaluated.filter((v) => v.pick >= lo && v.pick <= hi);
    if (!bucket.length) return [];
    const active = bucket.filter((v) => v.p);
    const gp = sum(bucket.map((v) => v.gp));
    const hasData = bucket.every((v) => !v.gp || v.past?.minutes !== undefined);
    return [
      {
        lo,
        label,
        n: bucket.length,
        active: active.length,
        standard: active.filter((v) => !v.p!.isTwoWay).length,
        debut: bucket.filter((v) => v.gp > 0).length,
        rotation: hasData ? bucket.filter((v) => v.past?.rotationSeasons).length : undefined,
        retired: bucket.filter((v) => v.past?.retiredSeason).length,
        stars: bucket.filter((v) => v.past?.allStarSelections).length,
        salary: active.length ? Math.round(sum(active.map((v) => v.p!.salary)) / active.length) : undefined,
        mpg: hasData && gp ? per(sum(bucket.map((v) => v.past?.minutes ?? 0)), gp) : undefined,
        avgGp: per(gp, bucket.length),
        missed: hasData ? per(sum(bucket.map((v) => v.missed)), bucket.length) : undefined,
      },
    ];
  });
  return { evaluated, bands };
}
export type OutcomeBand = ReturnType<typeof draftOutcomes>['bands'][number];
