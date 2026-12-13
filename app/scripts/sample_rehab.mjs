/** 개막부터 구단의 정규시즌 경기일을 진행한다. 실제로 도착한 복귀전 제안에서만 멈춘다. */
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
const schedule = get()
  .schedule.filter(
    (g) =>
      !g.played &&
      !g.isPreseason &&
      g.countsForStandings !== false &&
      (g.homeTeamId === club || g.awayTeamId === club) &&
      g.date <= '2027-03-20'
  )
  .map((g) => g.date)
  .sort();
let candidate;
for (const day of schedule) {
  const days = (Date.parse(day) - Date.parse(get().currentDate)) / 86400000;
  if (days > 0) await get().advanceDays(days);
  const s = get();
  const note = s.inbox.find(
    (m) => m.id.startsWith('msg-heal-') && m.quickLinkTab === 'dev' && m.date === s.currentDate
  );
  if (!note) continue;
  candidate = roster().find((p) => p.id === note.targetPlayerId);
  if (candidate) break;
}
assert.ok(candidate, club + ' 정규시즌에 선수와 선수협회의 동의가 함께 도착하지 않았습니다.');
const p = () => roster().find((pl) => pl.id === candidate.id);
const s = get();
console.log(s.currentDate, club, candidate.id, candidate.injuryHistory[0], candidate.serviceRecord?.total);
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
