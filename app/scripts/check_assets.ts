/** 연속 드래프트에서 원픽마다 실제로 양도된 구단을 모은다. */
import { openingPicks } from '../src/engine/sourceAudit';
import { seedLedger, ledgerOf, ledgerSlots, closeLedger } from '../src/engine/pickLedger';
import { resolve2027DraftPickOwnership } from '../src/engine/draftOrder';
import data from '../src/data/leagueData.json';
import type { Team, DraftPickSlot, CBAConfig } from '../src/types/game';

const options = new Map(openingPicks.map((v) => [v.id, new Set<string>()]));
const names = data.teams.map((t) => t.id);
let key = 20261213;
function order() {
  const ids = [...names];
  for (let i = ids.length - 1; i > 0; i--) {
    key = (Math.imul(1664525, key) + 1013904223) >>> 0;
    const k = Math.floor((key / 4294967296) * (i + 1));
    [ids[i], ids[k]] = [ids[k], ids[i]];
  }
  return ids;
}
const n = Number(process.argv[2] ?? 256);
for (let i = 0; i < n; i++) {
  const teams = seedLedger(
    data.teams.map((t) => ({ ...t, players: [], picks: { ...t.picks } })) as unknown as Team[],
    2027
  );
  for (let year = 2027; year <= 2033; year++) {
    const slots =
      year === 2027
        ? resolve2027DraftPickOwnership(order(), order())
        : [1, 2].flatMap((r) =>
            order().map(
              (originalTeamId, j): DraftPickSlot => ({
                originalTeamId,
                ownerTeamId: originalTeamId,
                round: r as 1 | 2,
                pickNumber: j + 1 + 30 * (r - 1),
              })
            )
          );
    const results = ledgerSlots(slots, teams, year);
    if (results.length !== (year >= 2029 ? 59 : 60)) throw Error('박탈 장수 오류 ' + year);
    for (const v of results) {
      if (!names.includes(v.ownerTeamId)) throw Error('양수인 누락 ' + v.ownerTeamId);
      options.get([v.originalTeamId, year, v.round].join(':'))!.add(v.ownerTeamId);
    }
    closeLedger(teams, year, results, data.cba as CBAConfig);
    if (new Set(teams.flatMap((t) => ledgerOf(t).assets.map((a) => a.id))).size !== 420)
      throw Error('중복 원픽 ' + year);
  }
}
const list = openingPicks.map((v) => ({ ...v, observed: [...options.get(v.id)!].sort() }));
console.log(JSON.stringify({ n, list }));
