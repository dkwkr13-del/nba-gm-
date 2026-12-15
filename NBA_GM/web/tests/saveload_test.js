// 저장·불러오기 결정성 테스트(2026-12-15): 어느 시점에 저장하고 불러와 이어 해도, 쉬지 않고 진행한 것과 결과가 똑같다
// 실행: node NBA_GM/web/tests/saveload_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../nba_gm.html');
const LIB = `() => {
  globalThis.__adv = () => { const ok = stepOne(); if (!ok) { if (G.phase === 'po') { poReveal(); return 1; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); return 1; } return 0; } return 1; };
  globalThis.__h = () => { const g = JSON.parse(JSON.stringify(G)); delete g.gid; return sha256Hex(JSON.stringify(g) + '|' + RNG.s).slice(0, 16); };
}`;
const AFTER = 25;   /* 저장 뒤 비교할 걸음 수 */
(async () => {
  const b = await chromium.launch(); const errs = [], out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
  const page = async () => { const p = await b.newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(URL); await p.evaluate(LIB); return p; };
  for (const seed of [11, 23]) {
    /* A: 쉬지 않고 진행하며 매 걸음 상태 해시를 남기고, 5개 시점에서 저장해 둔다(저장은 게임 상태를 바꾸지 않는다) */
    const pA = await page();
    const A = await pA.evaluate(async ([seed, AFTER]) => { localStorage.clear(); previewLeague(seed, 'real'); newGame(4, seed, 'fixed'); G.easy = true;
      const plan = [['reg', 18], ['po', 5], ['draft', 0], ['off', 3], ['pre', 0]], saves = [], hs = [__h()]; let g = 0; const step = () => { __adv(); hs.push(__h()); };
      for (const [ph, k] of plan) { while (!(G.phase === ph && (ph !== 'pre' || G.year > 0)) && g++ < 4000) step(); for (let i = 0; i < k; i++) step();
        saves.push({ at: G.phase + ' ' + (G.year + 1) + '년차' + (G.S && G.phase !== 'off' && G.phase !== 'draft' ? ' ' + G.S.day + '일' : ''), s: (await packSave({ slot: 0 })).str, si: hs.length - 1 }); hs[hs.length - 1] = __h(); }
      for (let i = 0; i < AFTER; i++) step(); return { saves, hs }; }, [seed, AFTER]);
    await pA.close();
    for (let i = 0; i < A.saves.length; i++) { const sv = A.saves[i], ref = A.hs.slice(sv.si, sv.si + AFTER + 1);
      const pB = await page();
      const hs = await pB.evaluate(async ([s, AFTER]) => { const ld = await unpackSave(s); G = ld.G; RNG.s = ld.rng; afterLoad(); G.easy = true; const hs = [__h()]; for (let j = 0; j < AFTER; j++) { __adv(); hs.push(__h()); } return hs; }, [sv.s, AFTER]);
      await pB.close();
      let at = -1; for (let j = 0; j < ref.length; j++) if (ref[j] !== hs[j]) { at = j; break; }
      ok('S' + seed + '-' + (i + 1), at < 0 && ref.length === AFTER + 1, `시드 ${seed} · ${sv.at}에 저장 → 불러와 ${AFTER}걸음: ${at < 0 ? '쉬지 않고 진행한 것과 같음' : at + '걸음째부터 다름'}`);
    }
  }
  /* O1 옛 저장(새로 넣은 값 없이 만든 저장)도 열리고 이어서 진행된다 */
  { const p = await page(); const r = await p.evaluate(async () => { localStorage.clear(); previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true; let g = 0; while (G.phase !== 'off' && g++ < 4000) __adv(); for (let i = 0; i < 3; i++) __adv();
      delete G.pxRef; delete G.tacLg; delete G.rmSl; const s = JSON.stringify({ G, rng: RNG.s }); const o = JSON.parse(s); G = o.G; RNG.s = o.rng; afterLoad(); const y0 = G.year; let k = 0, err = null;
      try { while (!(G.phase === 'reg' && G.year > y0) && k++ < 400) __adv(); for (let i = 0; i < 10; i++) __adv(); } catch (e) { err = e.message; } return { err, ph: G.phase, y: G.year, px: !!G.pxRef, tac: !!G.tacLg }; });
    await p.close(); ok('O1', !r.err && r.ph === 'reg' && r.px && r.tac, `옛 형식 저장 → 다음 시즌 정규시즌까지 진행 ${r.err || '오류 없음'} · 기준값 다시 채움 ${r.px && r.tac}`); }
  for (const [id, c, n] of out) console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await b.close(); process.exit(out.some(r => !r[1]) || errs.length ? 1 : 0);
})();
