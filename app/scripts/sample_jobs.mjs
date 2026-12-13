/** 세 시즌을 진행하고 두 곳 이상의 실제 단장 제안에 답하기 전 저장한다. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source = 'dist-ssr/gameStore.js', seed = '11203'] = process.argv.slice(2);
let rng = +seed,
  stamp = 1742000000000 + rng * 1007;
Date.now = () => ++stamp;
Math.random = () => {
  rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
  return rng / 4294967296;
};
const { useGameStore: store } = await import(pathToFileURL(resolve(source)).href);
const get = store.getState,
  me = () => get().jobs.people[get().jobs.user];
store.setState({ saveToSlot: async () => {} });
await get().selectTeam('BOS', false, undefined, { name: '한윤재', age: 38, philosophy: '육성' });

async function seek(n) {
  const former = me().terms.map((t) => t.club);
  const teams = get()
    .teams.map((t) => t.id)
    .sort();
  for (const team of new Set([...former, ...teams])) {
    if (get().jobs.offers.length >= n) break;
    if (!get().jobs.offers.some((d) => d.team === team)) await get().careerMove({ type: 'apply', team });
  }
  return get().jobs.offers;
}

async function season(year) {
  for (let i = 0; i < 20 && get().currentDate < year + '-10-01'; i++) {
    const s = get();
    if (!me().club) await s.careerNext(365);
    else if (s.freeAgency) await s.finishFreeAgencyAndStartSeason(true);
    else if (s.offseason) {
      if (['lottery', 'draft'].includes(s.offseason.stage)) await s.advanceDraft('remaining');
      else if (s.offseason.summer?.phase !== 'complete') await s.summerAction({ type: 'all' });
      else await s.enterFreeAgencyPhase();
    } else if (s.playoffs?.stage === 'complete') await s.startDraftLottery();
    else if (s.playoffs) await s.simPlayoffRound();
    else await s.simToRegularSeasonEnd();
  }
  assert.equal(get().currentDate, year + '-10-01');
  console.log(get().currentDate, me().club, '재임', me().terms.length);
}

await season(2027);
if (me().club) await get().advanceDays(71);
const [move] = await seek(1);
assert.ok(move && (await get().careerMove({ type: 'accept', id: move.id })));
await season(2028);
if (me().club) assert.ok(await get().careerMove({ type: 'resign' }));
assert.ok(await get().careerMove({ type: 'break' }));
await get().careerNext(30);
await season(2029);
await get().careerNext(7);
const offers = await seek(3);
const s = get(),
  j = s.jobs;
assert.ok(!me().club && !me().retired && !j.pendingClub);
assert.ok(!s.frontOffice && !s.inbox.length && !s.lockerRoom && !s.wire.cards.some((c) => c.scope));
assert.ok(new Set(me().terms.map((t) => t.club)).size >= 2);
assert.equal(s.seasonHistory.length, 3);
assert.ok(s.seasonHistory.every((v) => v.league?.teams.length === 30));
assert.ok(
  offers.length >= 2 && offers.every((o) => o.until >= s.currentDate && o.incumbent === j.posts[o.team].gm)
);
assert.equal(new Set(offers.map((o) => o.team)).size, offers.length);
console.log(
  s.currentDate,
  s.userTeamId,
  me().terms.map((t) => [t.club, t.wins, t.losses, t.reason]),
  offers.map((o) => [o.team, o.salary, o.years, o.until])
);
writeFileSync(out, s.exportCurrentSave());
