/** 구단에 손대지 않고 실제 2027년 7월 시장 시작과 오퍼시트 통지·모라토리엄 해제 저장을 만든다. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source, club = 'ATL', seed = '137', action] = process.argv.slice(2);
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
if (action === '--match') {
  await get().advanceFaDays(5);
  const { currentDate, freeAgents, freeAgency } = get();
  const player = freeAgents.find((f) => f.prevTeamId === club && f.isRfa && f.name === 'Scoot Henderson');
  const sheet = freeAgency.offers.find((o) => o.status === 'offer_sheet_rfa' && o.faId === player?.id);
  assert.equal(currentDate, '2027-07-03');
  assert.equal(sheet?.teamId, 'MEM');
  assert.equal(sheet.rfaMatchDeadline, '2027-07-07');
  assert.equal(sheet.firstYearSalary, 44_127_068);
  writeFileSync(out + '/11-match.json', get().exportCurrentSave());
  console.log(club, currentDate, player.name, '오퍼시트 매칭 마감', sheet.rfaMatchDeadline);
} else {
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
}
