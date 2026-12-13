/** 개막 재활 명단에서 직접 게임 달력을 진행한다. 동의와 상태는 편집하지 않는다. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

const [out, source = 'dist-ssr/gameStore.js', club = 'GSW', seed = '9621'] = process.argv.slice(2);
let rng = +seed,
  stamp = 1742000000000 + rng * 1007;
Date.now = () => ++stamp;
Math.random = () => {
  rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
  return rng / 4294967296;
};
const { useGameStore: store } = await import(pathToFileURL(resolve(source)).href);
const get = store.getState,
  roster = () => get().teams.find((t) => t.id === club).players;
store.setState({ saveToSlot: async () => {} });
await get().selectTeam(club, false);
const candidate = roster().find(
  (p) => p.injury?.gamesOut >= 10 && p.injury.severity !== 'season' && !p.isTwoWay
);
assert.ok(candidate, club + ' 개막 재활 선수 없음');
const p = () => roster().find((pl) => pl.id === candidate.id);
const start = candidate.injury.gamesOut;
for (let i = 0; i < 10 && p()?.injury; i++) {
  const schedule = get()
    .schedule.filter(
      (g) =>
        !g.played &&
        !g.isPreseason &&
        g.countsForStandings !== false &&
        (g.homeTeamId === club || g.awayTeamId === club)
    )
    .map((g) => g.date)
    .sort();
  const next = schedule[Math.min(p().injury.gamesOut, 15) - 1];
  assert.ok(next);
  await get().advanceDays((Date.parse(next) - Date.parse(get().currentDate)) / 86400000);
}
const s = get();
const note = s.inbox.find((m) => m.targetPlayerId === candidate.id && m.id.startsWith('msg-heal-'));
console.log(s.currentDate, club, candidate.id, start, p()?.serviceRecord?.total, note?.quickLinkTab);
assert.ok(note && note.quickLinkTab === 'dev' && note.date === s.currentDate, '선수 또는 선수협회 동의 없음');
const snapshot = s.exportCurrentSave();
await get().sendPlayerToGLeague(candidate.id);
assert.equal(p().gLeagueAssigned, true);
await get().advanceDays(7);
assert.equal(p().gLeagueAssigned, false);
assert.equal(p().gLeagueStats?.gp, 1);
assert.ok(p().gLeagueStats.mpg <= 24);
assert.equal(
  get().inbox.filter((m) => m.targetPlayerId === candidate.id && m.id.startsWith('rehab-return-')).length,
  1
);
console.log('복귀전', p().gLeagueStats.recent[0]);
writeFileSync(out, snapshot);
