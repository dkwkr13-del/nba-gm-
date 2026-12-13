/** 실제 보스턴 개막일에 매물을 올려 화이트에 대한 두 구단의 제안을 받는다. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source] = process.argv.slice(2);
let seed = 137,
  time = 1742000000000;
Date.now = () => ++time;
Math.random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const { useGameStore: store } = await import(pathToFileURL(resolve(source)).href);
store.setState({ saveToSlot: async () => {} });
const get = store.getState;
await get().selectTeam('BOS');
await get().shopPlayerForOffers('bos-derrick-white');
const offers = get()
  .inbox.filter((m) => m.tradeOffer?.status === 'pending')
  .map((m) => m.tradeOffer);
assert.deepEqual(
  offers.map((o) => o.proposingTeamId),
  ['HOU', 'SAS']
);
assert.equal(get().leagueTrades.length, 0);
assert.equal(get().currentDate, '2026-10-01');
writeFileSync(out, get().exportCurrentSave());
console.log(offers.map((o) => o.reason + ' · ' + o.proposingTeamAbbr).join('\n'));
