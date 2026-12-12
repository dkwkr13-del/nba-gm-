// Read the fixed Claude snapshot as data. Never execute its global game scripts.
import raw from '../../../NBA_GM/web/realdata.js?raw';
import league from '../data/leagueData.json';


interface Profile {
  n: string;
  tn: number[];
  at: number[];
  usg: number;
  ts: number;
  p3: number;
}
const source = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as {
  teams: Record<string, { players: Profile[] }>;
};
const normalize = (name: string) => name.normalize('NFD').replace(/[^a-z0-9]/gi, '').toLowerCase();
const byName = new Map<string, Profile | null>();
for (const team of Object.values(source.teams)) {
  for (const p of team.players) {
    const key = normalize(p.n);
    byName.set(key, byName.has(key) || !p.tn || !p.at ? null : p);
  }
}
// Bind once to the initial id so a traded player keeps his profile and a rookie cannot inherit it.
const profiles = new Map(league.teams.flatMap(team => team.players.map(p =>
  [p.id, byName.get(normalize(p.name))] as const)));
export const profileFor = (id: string) => profiles.get(id);
