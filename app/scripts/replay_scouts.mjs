/** 2027년 추첨을 독립적으로 재실행한다. 비교할 NBA 기록은 이 과정에 전달하지 않는다. */
import { equal, ok } from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [seedArg, mode, club, out, source] = process.argv.slice(2);
const seed = Number(seedArg);
ok(Number.isSafeInteger(seed) && seed > 0 && ['default', 'generated'].includes(mode) && club && out);
let rng = seed >>> 0,
  stamp = 1742000000000 + rng * 1007;
Date.now = () => ++stamp;
Math.random = () => (rng = (1664525 * rng + 1013904223) >>> 0) / 4294967296;
const { useGameStore: store } = await import(
  source ? pathToFileURL(resolve(source)).href : new URL('../dist-ssr/gameStore.js', import.meta.url)
);
store.setState({ saveToSlot: async () => {} });
const get = store.getState;
await get().selectTeam(club, mode === 'generated');
equal(get().userTeamId, club);
await get().simToRegularSeasonEnd();
for (let j = 0; j < 12 && get().playoffs.stage !== 'complete'; j++) await get().simPlayoffRound();
await get().startDraftLottery();
const { offseason, scouting, currentDate: date } = get();
const [pool, reports] = structuredClone([offseason.availableProspects, scouting]);
equal(pool.length, mode === 'default' ? 101 : 140);
await get().simRestOfDraft();
const choices = get().offseason.selections;
equal(choices.length, 60);
const picks = new Map(choices.map((d) => [d.prospect.id, d.pickNumber]));
equal(picks.size, 60);
const { readBoard } = await import('../dist-ssr/scouts/scout_sample.js');
const rows = readBoard(pool, reports, date).map((row) => ({ ...row, pick: picks.get(row.key) ?? 61 }));
equal(rows.filter((r) => r.pick <= 60).length, 60);
writeFileSync(out, JSON.stringify({ seed, mode, club, date, rows }) + '\n');
