/** 연속 드래프트에서 원픽마다 실제로 양도된 구단을 모은다. */
import { pickPath, type ExampleIndex } from '../src/engine/pickExamples';
import { openingPicks, openingContracts } from '../src/engine/sourceAudit';
import { compareContract, comparePick } from '../src/engine/referenceDesk';
import { seedLedger, ledgerOf, ledgerSlots, closeLedger } from '../src/engine/pickLedger';
import { resolve2027DraftPickOwnership } from '../src/engine/draftOrder';
import data from '../src/data/leagueData.json';
import type { Team, DraftPickSlot, CBAConfig } from '../src/types/game';

if (process.argv[2] === '--report') {
  // 인게임과 독립 보고서의 계약 보류 사유·원픽 해석은 한 곳에서 만든다.
  process.stdout.write(
    JSON.stringify({
      contracts: openingContracts.map(compareContract),
      picks: openingPicks.map(comparePick),
    }) + '\n'
  );
} else {
  audit();
}
function audit() {
  const paths: { mixed: string[]; lottery: string[] } = { mixed: [], lottery: [] };
  function trace(key: keyof typeof paths, entries: DraftPickSlot[]) {
    const row = Array<string>(60).fill('------');
    for (const slot of entries) {
      const i = slot.pickNumber - 1;
      if (row[i] !== '------' || slot.round !== (i < 30 ? 1 : 2))
        throw Error('순번 중복 또는 라운드 불일치 ' + slot.pickNumber);
      row[i] = slot.originalTeamId + slot.ownerTeamId;
    }
    paths[key].push(row.join(''));
  }
  const options = new Map(openingPicks.map((v) => [v.id, new Set<string>()]));
  const names = data.teams.map((t) => t.id);
  let key = 20261213;
  function order() {
    const ids = [...names];
    for (let i = ids.length - 1; i > 0; i--) {
      key = (Math.imul(1664525, key) + 1013904223) >>> 0;
      const k = Math.floor((key / 4294967296) * (i + 1));
      [ids[i], ids[k]] = [ids[k], ids[i]];
    }
    return ids;
  }
  const n = Number(process.argv[2] ?? 256);
  for (let i = 0; i < n; i++) {
    const teams = seedLedger(
      data.teams.map((t) => ({ ...t, players: [], picks: { ...t.picks } })) as unknown as Team[],
      2027
    );
    for (let year = 2027; year <= 2033; year++) {
      const slots =
        year === 2027
          ? resolve2027DraftPickOwnership(order(), order())
          : [1, 2].flatMap((r) =>
              order().map(
                (originalTeamId, j): DraftPickSlot => ({
                  originalTeamId,
                  ownerTeamId: originalTeamId,
                  round: r as 1 | 2,
                  pickNumber: j + 1 + 30 * (r - 1),
                })
              )
            );
      const results = ledgerSlots(slots, teams, year);
      if (results.length !== (year >= 2029 ? 59 : 60)) throw Error('박탈 장수 오류 ' + year);
      trace('mixed', results);
      for (const v of results) {
        if (!names.includes(v.ownerTeamId)) throw Error('양수인 누락 ' + v.ownerTeamId);
        options.get([v.originalTeamId, year, v.round].join(':'))!.add(v.ownerTeamId);
      }
      closeLedger(teams, year, results, data.cba as CBAConfig);
      if (new Set(teams.flatMap((t) => ledgerOf(t).assets.map((a) => a.id))).size !== 420)
        throw Error('중복 원픽 ' + year);
    }
  }
  const list = openingPicks.map((v) => ({ ...v, observed: [...options.get(v.id)!].sort() }));
  // 임의 순서에서 가능한 분기와 3-2-1 제약 안에서 관찰한 수령 구단을 각각 기록한다.
  const examples: ExampleIndex = Object.fromEntries(openingPicks.map((v) => [v.id, {}]));
  for (let run = 1; run <= n; run++) {
    for (const path of pickPath(run)) {
      const { entries, year } = path;
      if (
        entries.length !== (year >= 2029 ? 59 : 60) ||
        new Set(entries.map((e) => e.pickNumber)).size !== entries.length
      )
        throw Error('추첨 정산 순번 충돌 ' + year);
      trace('lottery', entries);
      for (const item of entries) {
        const { originalTeamId, ownerTeamId, round } = item;
        const id = [originalTeamId, year, round].join(':');
        if (!names.includes(ownerTeamId)) throw Error('미등록 수령 구단 ' + id);
        (examples[id][ownerTeamId] ??= [0, run])[0]++;
      }
    }
  }
  console.log(JSON.stringify({ n, list, examples, paths }));
}
