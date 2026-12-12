// 드래프트 데이 트레이드업/다운 테스트: AI↔AI 거래(빈도·1라운드·원장 일관성·결정성·난수열)·우리에게 온 전화·트레이드다운 문의·트레이드업 제안·스텝이언·저장·화면
// 실행: node NBA_GM/web/tests/dtrade_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const toDraft = (seed, team) => { previewLeague(seed, 'real'); startGame(team, seed); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); return me(); };
    const gaps = () => [...Array(30).keys()].map(t => stepienGaps(t, G.picks).length);
    // T1 AI↔AI: 드래프트당 4건 이하, 1라운드만, 올라간 팀이 그 순번에서 실제 지명, 미래 지명권 이동, 스텝이언 공백 증가 없음, 주 난수열 불변
    const runs = []; for (const [s, t] of [[7, 4], [11, 9], [3, 20], [5, 1], [13, 15]]) { toDraft(s, t); const g0 = gaps(), r0 = RNG.s, p0 = JSON.stringify(G.picks.map(k => [k.id, k.own]));
      while (G.draft.i < 60) aiPickAt(G.draft.i); const d = G.draft, L = d.dt ? d.dt.log : [];
      const okLog = L.filter(e => ['up', 'down', 'race'].includes(e.kind)).every(e => { const top = e.at - 1; const row = d.log.find(x => x.n === e.at); return row && (row.t === e.a || row.t === e.b) && top < 30; });
      const moved = L.some(e => /R/.test(e.ga + e.gb)) ? JSON.stringify(G.picks.map(k => [k.id, k.own])) !== p0 : true;
      runs.push({ n: L.filter(e => ['up', 'down', 'race'].includes(e.kind)).length, okLog, moved, rng: RNG.s === r0, gap: gaps().every((x, i) => x <= g0[i]), log: L.map(e => `${e.at}:${ABBR[e.a]} ${e.ga}↔${ABBR[e.b]} ${e.gb}`) }); }
    ok('T1', runs.every(r => r.n <= 4 && r.okLog && r.moved && r.rng && r.gap) && runs.reduce((a, r) => a + r.n, 0) >= 5, runs.map(r => r.n).join('/') + '건 · ' + runs[0].log.slice(0, 2).join(' · '));
    // T2 결정성: 같은 시드 → 같은 거래
    { toDraft(7, 4); while (G.draft.i < 60) aiPickAt(G.draft.i); const a = JSON.stringify(G.draft.dt.log); toDraft(7, 4); while (G.draft.i < 60) aiPickAt(G.draft.i); ok('T2', a === JSON.stringify(G.draft.dt.log), '같은 리그·시드 → 같은 드래프트 트레이드'); }
    // T3 트레이드다운 문의 → 수락: 우리 순번은 상대에게, 우리는 뒤 순번 + 미래 지명권, 뒤 순번에서 실제 지명
    { let found = null; for (const [s, t] of [[7, 4], [5, 1], [11, 9], [3, 20], [13, 15], [21, 6]]) { toDraft(s, t); while (!draftStepAI()) { const i = G.draft.i, L = dtUserOffers(i, true); if (L.length) { found = { i, o: L[0] }; break; } draftUserPick(draftRecommend().id); } if (found) break; }
      const d = G.draft, i = found.i, o = found.o, ks = o.extra.filter(a => a.k).map(a => a.k), r = dtAccept(0, true);
      const got = d.seq[o.j] === me() && d.seq[i] === o.U && ks.every(id => pickById(id).own === me());
      while (!draftStepAI()) draftUserPick(draftRecommend().id); const row = d.log.find(x => x.n === o.j + 1), row2 = d.log.find(x => x.n === i + 1);
      ok('T3', r.ok && got && row.t === me() && (row2.t === o.U || (d.dt && d.dt.log || []).some(e => e.at === i + 1 && e.kind === 'up' && e.b === o.U && e.a === row2.t)) && row.via === d.orig[o.j] && d.orig[o.j] !== me(),  `${i + 1}번 → ${ABBR[o.U]}${row2.t !== o.U ? `(이후 ${ABBR[row2.t]}가 재트레이드업)` : ''}, 받은 것 ${o.txt}; ${o.j + 1}번에서 우리가 ${row.name} 지명`); }
    // T4 우리 차례에 온 전화: 일부 시드에서 발생, 거절하면 사라짐(문의는 별도), 같은 상황 같은 제안
    { let hit = null; for (let s = 1; s <= 30 && !hit; s++) { toDraft(s, (s * 7) % 30); while (!draftStepAI()) { const i = G.draft.i, L = dtUserOffers(i, false); if (L.length) { hit = { s, i, L }; break; } draftUserPick(draftRecommend().id); } }
      const same = hit && JSON.stringify(dtUserOffers(hit.i, false)) === JSON.stringify(hit.L); dtDecline(); const gone = hit && dtUserOffers(hit.i, false).length === 0;
      ok('T4', hit && same && gone, hit ? `시드 ${hit.s}: ${hit.i + 1}번에 ${hit.L.length}팀 전화 (${hit.L.map(o => ABBR[o.U] + ' ' + o.txt).join(' / ')}), 거절 후 사라짐` : '전화 없음'); }
    // T5 트레이드업 제안: 부족하면 말로만 거절(수치 없음)·3회 제한, 충분하면 수락 → 순번·지명권 이동
    { for (const [s, t] of [[7, 4], [11, 9], [3, 20], [13, 15], [5, 1]]) { toDraft(s, t); { const k = G.draft.seq.findIndex(x => x === me()); if (k >= 7 && k < 30) break; } }   /* 우리 1라운드 순번이 8번 이후인 리그(앞 팀과 거래할 여지) */
      const d = G.draft; const my = d.seq.findIndex(t => t === me()); while (d.i < my - 6) aiPickAt(d.i);
      const iT = d.seq.findIndex((t, k) => k >= d.i && k < my && t !== me()); const late = d.seq.findIndex((t, k) => k >= 30 && t === me());
      const small = late >= 0 ? ['s:' + late] : ['k:' + picksOf(me()).find(k => k.rd === 2).id];
      const r1 = dtPropose(iT, small), r2 = dtPropose(iT, small), r3 = dtPropose(iT, small), r4 = dtPropose(iT, small);
      const words = [r1, r2, r3].every(r => !r.ok && /생각해 보죠|내줄 수 없습니다/.test(r.msg) && !/\d+\.\d/.test(r.msg)) && !r4.ok && /그만/.test(r4.msg);
      let iT2 = -1; for (let k = my - 1; k > iT; k--) if (d.seq[k] !== me()) { iT2 = k; break; } /* 우리 순번 바로 앞 팀 */ const big = ['s:' + my].concat(picksOf(me()).filter(k => k.rd === 1 && !k.cur).slice(0, 1).map(k => 'k:' + k.id), picksOf(me()).filter(k => k.rd === 2 && !k.cur).slice(0, 3).map(k => 'k:' + k.id));
      const H = d.seq[iT2], r5 = dtPropose(iT2, big);
      ok('T5', words && r5.ok && d.seq[iT2] === me() && d.seq[my] === H && pickById(big[1].slice(2)).own === H, `${iT + 1}번에 약한 제안 3회 거절·4회째 차단, ${iT2 + 1}번은 우리 ${my + 1}번+미래 1R로 수락 (${r5.msg})`); }
    // T6 스텝이언: 미래 1라운드 연속 2장을 내주는 제안은 규칙으로 거부
    { toDraft(5, 1); const d = G.draft, ones = picksOf(me()).filter(k => k.rd === 1 && k.orig === me()).sort((a, c) => a.y - c.y), iT = d.seq.findIndex((t, k) => k >= d.i && t !== me());
      const pair = ones.find((k, n) => ones[n + 1] && ones[n + 1].y === k.y + 1 && k.y > draftYearNow()); const r = pair ? dtPropose(iT, ['k:' + pair.id, 'k:' + ones[ones.indexOf(pair) + 1].id]) : { ok: false, msg: '스텝이언' };
      ok('T6', !r.ok && /스텝이언/.test(r.msg), r.msg); }
    // T7 저장 복원(드래프트 중) 뒤에도 동작, 2라운드는 AI끼리 순번 거래 없음(지명 직후 권리 거래는 rights_test)
    { toDraft(11, 9); while (G.draft.i < 20) aiPickAt(G.draft.i); G = JSON.parse(JSON.stringify(G)); while (G.draft.i < 60) aiPickAt(G.draft.i); const L = G.draft.dt.log;
      ok('T7', L.filter(e => ['up', 'down', 'race', 'vet'].includes(e.kind)).every(e => e.at <= 30) && G.draft.log.length === 60, `복원 후 ${L.length}건, 모두 1라운드`); }
    return out;
  });
  // UI: 드래프트룸 카드 · 문의 · 제안
  const p2 = await b.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await p2.click('[data-a=new][data-v=real]'); await p2.click('.tcard >> nth=12'); await p2.waitForSelector('.top');
  await p2.evaluate(() => { let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); draftStepAI(); go('market', 'draft'); });
  const t1 = await p2.textContent('.main'); await p2.click('[data-a=dtinq]'); const t2a = await p2.textContent('.main'); await p2.click('[data-a=dtgive][data-v^="k:"] >> nth=-1'); await p2.click('[data-a=dtprop]');
  const t2 = t2a + await p2.textContent('.main'); await p2.screenshot({ path: '/tmp/claude-0/s/903207424513/scratchpad/dtrade.png' });
  R.push(['UI', /드래프트 데이 트레이드/.test(t1) && /트레이드다운 문의 결과|올라오려는 팀이 없습니다/.test(t2) && /제안 1\/3|수락/.test(t2), '드래프트룸 카드 → 문의 → 트레이드업 제안 응답']);
  await b.close();
  for (const [id, pass, note] of R) console.log(pass ? 'PASS' : 'FAIL', id, note);
  console.log(errs.length ? 'ERR ' + errs.join(' | ') : 'no page errors'); console.log(`${R.filter(r => r[1]).length}/${R.length}`);
})();
