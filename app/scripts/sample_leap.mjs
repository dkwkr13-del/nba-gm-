/** 결산 직후 우리 팀에 남아 있는 유망주의 내부 보고를 실제로 받은 장면. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source = 'dist-ssr/gameStore.js', club = 'OKC', seed = '31617', max = '5', mode = 'generated'] =
  process.argv.slice(2);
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
assert.ok(mode === 'default' || mode === 'generated');
await get().selectTeam(club, mode === 'generated');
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
let found = false;
for (let i = 0; i < +max; i++) {
  await advance();
  const s = get(),
    t = s.teams.find((t) => t.id === club);
  const cards = s.wire.cards.filter((v) => v.id.startsWith('leap/') && v.date === s.currentDate);
  const internal = cards.filter((v) => v.scope === club && t.players.some((p) => p.id === v.subject));
  const hero = internal.find((v) => v.body.includes('서머리그')) ?? internal[0];
  console.log(
    s.currentDate,
    '도약',
    cards.length,
    cards.map((v) => v.teams[0]).join('/'),
    '구단',
    internal.length,
    hero?.headline ?? ''
  );
  if (hero) {
    const owner = t.players.find((p) => p.id === hero.subject);
    const growth = s.seasonHistory[0].growth.find((x) => x.id === hero.subject);
    assert.equal(hero.kind, 'internal');
    assert.equal(growth.club, club);
    assert.deepEqual(
      owner.developmentProfile.history.find((e) => e.date === hero.date && e.leap)?.leap,
      growth.leap
    );
    assert.ok(!/잠재력|OVR|한계치/.test(hero.body));
    console.log(hero.body);
    writeFileSync(out, s.exportCurrentSave());
    found = true;
    break;
  }
  await get().startNextSeason();
}
assert.ok(found, '정해진 기간에 현역 선수의 내부 보고가 접수되지 않았습니다.');
