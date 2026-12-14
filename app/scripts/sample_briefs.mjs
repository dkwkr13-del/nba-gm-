/** 스토어의 공개 조작만으로 미디어 데이의 구상과 달라진 두 사건을 재현한다. */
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
await get().answerPressConference(get().lockerRoom.activePressConference.choices[0]);
const statement = get().wire.cards.find((c) => c.statement);
assert.ok(statement?.subject && statement.statement.coach);
await get().shopPlayerForOffers(statement.subject);
const offers = get().inbox.filter((m) => m.tradeOffer?.status === 'pending');
const hou = offers.find((v) => v.tradeOffer.proposingTeamId === 'HOU');
assert.ok(hou);
assert.equal(statement.subject, 'bos-jayson-tatum');
await get().acceptIncomingTradeOffer(hou.id);
assert.ok(
  get()
    .teams.find((t) => t.id === 'HOU')
    .players.some((p) => p.id === statement.subject)
);
assert.equal(get().wire.cards.filter((c) => c.question === 'trade').length, 1);
await get().advanceDays(1);
assert.ok(await get().careerMove({ type: 'dismiss', id: statement.statement.coach }));
const wire = get().wire;
const pending = wire.cards.filter(
  (c) => c.parent === statement.id && c.question && !wire.handled.includes(c.id)
);
assert.equal(pending.length, 2);
assert.ok(pending.every((c) => c.scope === 'BOS' && c.teams[0] === 'BOS'));
assert.deepEqual(
  pending.map((c) => [c.question, c.subject, c.deadline]),
  [
    ['dismiss', statement.statement.coach, '2026-10-05'],
    ['trade', statement.subject, '2026-10-04'],
  ]
);
assert.equal(get().currentDate, '2026-10-02');
assert.equal(get().leagueTrades.length, 1);
writeFileSync(out, get().exportCurrentSave());
console.log(pending.map((c) => c.deadline + ' 마감 · ' + c.headline).join('\n'));
