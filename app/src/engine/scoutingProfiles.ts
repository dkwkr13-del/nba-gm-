import type { Player } from '../types/game';
import { profileFor } from './realProfiles';
import { detailFor, gameForm } from './playerGrowth';
export { profileFor } from './realProfiles';

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));

// Adapt NBA_GM/web/engine.js pxP and ratings.js rtBox to the live possession engine.
// Historical tendencies are blended with current skills so player development still matters.
export function shotProfile(p: Player, date = '') {
  const detail = detailFor(p);
  const d = profileFor(detail.origin);
  const a = detail.skills;
  const big = /C|PF/.test(p.pos);
  const t = d?.tn;
  const three = clamp(t ? t[0] * .85 + .15 * .41 : big ? .265 : .501, .02, .9);
  const ftr = clamp(t ? t[7] * .65 + .35 * .27 : .27, .06, .7);
  const ft = clamp(.776 + (p.ratings.sht - 78) * .002 + (a.ft - (t ? 68 : 75)) * .0025, .52, .94);
  const p3 = clamp(.001 * (a.three - 65) + .6 * (d?.p3 || .36) + .4 * (.36 + (p.ratings.sht - 78) * .003), .22, .46);
  const ts = clamp(.58 + ((d?.ts || .58) - .58) * .45, .53, .65);
  const p2 = clamp((2 * ts * (1 + .44 * ftr) - 3 * three * p3 - ftr * ft) / (2 * (1 - three)), .4, .72);
  const rim = t ? clamp(t[1] / (1 - t[0] || 1), .12, .92) : big ? .7 : .4;
  const inside = (a.layup + a.dunk + a.close + a.sdunk + a.hook + a.postc) / 6;
  const close = .655 * (1 + .004 * (inside - 60));
  const mid = .435 * (1 + .004 * (a.mid - 60));
  const scale = p2 / (rim * close + (1 - rim) * mid);
  return { three, rim, p3, ft, foul: ftr / (2 + ftr), close: close * scale + (inside - 60) * .0006, mid: mid * scale + (a.mid - 60) * .0006,
    perimeter: (a.perim + a.lat + a.diq) / 3, paint: (a.intd + a.str + a.diq) / 3,
    block: 65 + ((a.blk + a.vert) / 2 - 65) * (t ? 1 : .5), steal: 65 + (a.stl - 65) * (t ? 1 : .48), pass: (a.pass + a.biq) / 2,
    motor: (a.sta + a.hus) / 2, pace: (a.spd + a.acc + a.spdball + a.transition) / 4,
    timing: (a.offball + a.siq) / 2, clutch: detail.hidden.clutch, form: gameForm(detail.hidden, date), impact: detail.hidden.impact,
    oreb: a.oreb, dreb: a.dreb,
    usage: clamp(d?.usg || .2, .1, .38), turnover: clamp((t?.[6] ?? 11.8) / 100 - (a.handle - 65) * .0008, .05, .25) };
}
