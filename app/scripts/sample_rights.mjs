/** 2개 시즌을 실제로 진행해 해외 합류 예약을 누르기 직전의 저장 파일을 만든다. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source, club = 'OKC', seed = '31613'] = process.argv.slice(2);
let random = Number(seed) >>> 0,
  stamp = 1742000000000 + random * 1007;
Date.now = () => ++stamp;
Math.random = () => {
  random = (1664525 * random + 1013904223) >>> 0;
  return random / 4294967296;
};
const { useGameStore: store } = await import(
  source ? pathToFileURL(resolve(source)).href : new URL('../dist-ssr/gameStore.js', import.meta.url)
);
const get = store.getState;
store.setState({ saveToSlot: async () => {} });
await get().selectTeam(club);
for (const year of [2027, 2028]) {
  await get().simToRegularSeasonEnd();
  for (let i = 0; i < 12 && get().playoffs.stage !== 'complete'; i++) await get().simPlayoffRound();
  await get().startDraftLottery();
  if (year === 2027) {
    for (let i = 0; i < 3 && get().offseason.stage === 'draft'; i++) {
      await get().simToNextUserDraftPick();
      const d = get().offseason;
      if (d.stage !== 'draft') break;
      const slot = d.pickSlots[d.currentPickIdx];
      const prospect = d.availableProspects.find(
        (p) => get().scouting.reports[p.id]?.region === 'international'
      );
      if (!prospect) break;
      assert.equal(slot.ownerTeamId, club);
      await get().draftProspectForUser(prospect.id, 'stash', []);
      assert.ok(get().offseason.currentPickIdx > d.currentPickIdx, prospect.name);
      console.log(club, year, slot.pickNumber, prospect.name, '해외 잔류');
    }
  }
  await get().simRestOfDraft();
  assert.equal(get().offseason.stage, 'udfa_tw');
  if (year === 2027) await get().startNextSeason();
}
await get().summerAction({ type: 'delegate' });
const s = get();
assert.equal(s.offseason.summer.phase, 'options');
const mine = s.teams.find((t) => t.id === club);
const rights = mine.draftRights.filter((r) => r.reports.some((v) => v.year === 2028));
assert.ok(rights.length);
for (const r of rights) {
  const a = s.scouting.world.members[r.prospect.id];
  assert.equal(a.stage, 'rights');
  assert.equal(a.stats.gp, r.reports[0].gp);
  console.log(r.prospect.id, r.prospect.name, r.reports[0]);
}
const data = s.exportCurrentSave();
assert.ok(data);
writeFileSync(out, data);
console.log(
  s.currentDate,
  club,
  rights.length,
  '보유',
  mine.players.filter((p) => !p.isTwoWay).length,
  '명',
  data.length
);
