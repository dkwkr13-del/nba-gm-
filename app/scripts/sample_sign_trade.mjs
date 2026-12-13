/** 구단에 손대지 않고 실제 2027년의 7월 1일·6일 저장과 제안 검사용 사본을 만든다. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source, club = 'ATL', seed = '137'] = process.argv.slice(2);
let rng = +seed,
  stamp = 1742000000000 + rng * 1007;
Date.now = () => ++stamp;
Math.random = () => {
  rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
  return rng / 4294967296;
};
const { useGameStore: store } = await import(pathToFileURL(resolve(source)).href);
const get = store.getState;
store.setState({ saveToSlot: async () => {} });
await get().selectTeam(club);
assert.equal(get().userTeamId, club);
async function advance() {
  await get().simToRegularSeasonEnd();
  for (let n = 0; n < 12 && get().playoffs.stage !== 'complete'; n++) await get().simPlayoffRound();
  assert.equal(get().playoffs.stage, 'complete');
  await get().startDraftLottery();
  await get().simRestOfDraft();
  await get().summerAction({ type: 'all' });
  assert.equal(get().offseason.summer.phase, 'complete');
}
await advance();
await get().enterFreeAgencyPhase();
assert.equal(get().currentDate, '2027-07-01');
writeFileSync(out + '/moratorium.json', get().exportCurrentSave());
await get().advanceFaToMoratoriumLift();
assert.equal(get().currentDate, '2027-07-06');
writeFileSync(out + '/11-sign-trade.json', get().exportCurrentSave());
console.log(
  club,
  get().currentDate,
  get().freeAgents.filter((f) => f.prevTeamId && f.prevTeamId !== club && !f.renounced).length,
  '타팀 FA'
);
