// Read the fixed Claude snapshot as data. Never execute its global game scripts.
import raw from '../../../NBA_GM/web/realdata.js?raw';
import league from '../data/leagueData.json';
import type { Player } from '../types/game';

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

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

// Adapt NBA_GM/web/engine.js pxP and ratings.js rtBox to the live possession engine.
// Historical tendencies are blended with current skills so player development still matters.
export function shotProfile(p: Player) {
  const d = profileFor(p.id);
  const big = /C|PF/.test(p.pos);
  const t = d?.tn;
  const three = clamp(t ? t[0] * .85 + .15 * .41 : big ? .24 : .49, .02, .9);
  const ftr = clamp(t ? t[7] * .65 + .35 * .27 : .27, .06, .7);
  const ft = clamp(.78 + (p.ratings.sht - 78) * .004, .52, .94);
  const p3 = clamp(.6 * (d?.p3 || .36) + .4 * (.36 + (p.ratings.sht - 78) * .003), .22, .46);
  const ts = clamp(.58 + ((d?.ts || .58) - .58) * .45, .53, .65);
  const p2 = clamp((2 * ts * (1 + .44 * ftr) - 3 * three * p3 - ftr * ft) / (2 * (1 - three)), .4, .72);
  const rim = t ? clamp(t[1] / (1 - t[0] || 1), .12, .92) : big ? .7 : .4;
  const inside = d ? (d.at[4] + d.at[5] + d.at[3]) / 3 : 60;
  const close = .655 * (1 + .004 * (inside - 60));
  const mid = .435 * (1 + .004 * ((d?.at[1] ?? 60) - 60));
  const scale = p2 / (rim * close + (1 - rim) * mid);
  return { three, rim, p3, ft, foul: ftr / (2 + ftr), close: close * scale, mid: mid * scale,
    usage: clamp(d?.usg || .2, .1, .38), turnover: clamp((t?.[6] ?? 13) / 100, .05, .25) };
}
