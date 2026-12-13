/** 개인 단장의 이직 · 공백 · 복직 · 은퇴 전후로 세계가 계속되는지 검사한다. */
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const [out, source = 'dist-ssr/gameStore.js', seed = '11203', years = '12'] = process.argv.slice(2);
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
await get().selectTeam('BOS', false, undefined, { name: '검증 단장', age: 38, philosophy: '육성' });
const records = [];
function inspect() {
  const s = get(),
    j = s.jobs;
  assert.equal(j.through, s.currentDate);
  const people = new Set();
  for (const t of s.teams) {
    const post = j.posts[t.id];
    for (const role of ['gm', 'coach']) {
      const id = post[role];
      if (!id) {
        assert.ok(
          post[role + 'Due'] >= s.currentDate || (role === 'gm' && j.pendingClub?.team === t.id),
          '인사 기한 ' + s.currentDate + ' ' + t.id + ' ' + role
        );
        continue;
      }
      assert.ok(!people.has(id));
      people.add(id);
      const p = j.people[id];
      assert.equal(t[role].personId, id);
      assert.equal(p.role, role);
      assert.equal(p.club, t.id);
      assert.ok(!p.retired);
      assert.equal(p.terms.at(-1).club, t.id);
      assert.ok(!p.terms.at(-1).end);
    }
    const dues = j.debts.filter((d) => d.club === t.id && d.end >= j.year);
    assert.equal(
      t.staffGuarantee ?? 0,
      dues.reduce((sum, d) => sum + d.annual, 0)
    );
  }
  assert.equal(people.size, Object.values(j.people).filter((p) => p.club).length);
  if (me().club) {
    assert.equal(s.userTeamId, me().club);
    assert.ok(s.frontOffice);
  } else {
    assert.ok(!s.frontOffice && !s.inbox.length && !s.lockerRoom);
  }
  assert.ok(s.wire.cards.every((c) => !c.scope || c.scope === me().club));
  const prospects = s.upcomingDraftClass.map((p) => p.id);
  assert.equal(prospects.length, new Set(prospects).size);
}
async function seek() {
  const s = get(),
    j = s.jobs;
  if (j.pendingClub || me().retired) return;
  if (!j.offers.length) {
    for (const t of [...s.teams].sort((a, b) => a.id.localeCompare(b.id))) {
      if (await s.careerMove({ type: 'apply', team: t.id })) break;
    }
  }
  const offer = get().jobs.offers[0];
  if (offer) assert.ok(await get().careerMove({ type: 'accept', id: offer.id }));
}
async function phase() {
  const s = get();
  if (!me().club) return s.careerNext(365);
  if (s.freeAgency) return s.finishFreeAgencyAndStartSeason(true);
  if (s.offseason) {
    if (['lottery', 'draft'].includes(s.offseason.stage)) return s.advanceDraft('remaining');
    if (s.offseason.summer?.phase !== 'complete') return s.summerAction({ type: 'all' });
    return s.enterFreeAgencyPhase();
  }
  if (s.playoffs?.stage === 'complete') return s.startDraftLottery();
  if (s.playoffs) return s.simPlayoffRound();
  return s.simToRegularSeasonEnd();
}
for (let i = 0; i < +years; i++) {
  const year = 2026 + i;
  if (i === +years - 2) assert.ok(await get().careerMove({ type: 'retire' }));
  if (!me().retired && !me().club) await seek();
  if (i === 1 && me().club) {
    await get().advanceDays(71);
    await seek();
  }
  if (i === 2 && me().club) {
    await get().careerMove({ type: 'resign' });
    await get().careerMove({ type: 'break' });
    await get().careerNext(30);
    assert.ok(!me().club);
  }
  if (i === 4 && me().club) await get().careerMove({ type: 'resign' });
  const prev = me().club;
  for (let n = 0; n < 20 && get().currentDate < year + 1 + '-10-01'; n++) {
    await phase();
    inspect();
    if (i === 3 && get().offseason?.stage === 'free_agency') await seek();
  }
  assert.equal(get().currentDate, year + 1 + '-10-01');
  inspect();
  assert.equal(get().seasonHistory.length, i + 1);
  records.push({
    year,
    prev,
    club: me().club,
    retired: !!me().retired,
    winner: get().seasonHistory[0]?.championId,
    events: get().jobs.events.length,
    age: me().age,
    terms: me().terms.length,
  });
}
assert.ok(me().terms.length >= 2);
assert.ok(me().retired);
const result = {
  seed,
  records,
  terms: me().terms,
  events: get().jobs.events.filter((e) => e.person === me().id),
};
writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
console.log(+years, '시즌', me().terms.length, '회 재임, 은퇴 후 세계 진행 확인');
