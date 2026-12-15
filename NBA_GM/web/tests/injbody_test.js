// 부위별 통산 부상 이력 테스트 (engine.js injBodyOf · injBodyRec · injRoll 병력 반영 · staff.js stfInjRec · app.js 표시)
// 실행: node NBA_GM/web/tests/injbody_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    // I1 모든 부상 이름이 부위로 연결된다(질병은 제외)
    const all = INJ_PART.flatMap(([, tx], i) => tx.map(x => [x, i])).concat([['전방십자인대 파열', 0], ['아킬레스건 파열', 6], ...INJ_OTH.map(x => [x, INJ_BODY_X[x]])]);
    ok('I1', all.every(([x, i]) => injBodyOf(x) === i && injBodyOf('재발 — ' + x) === i) && ILL_TXT.every(x => injBodyOf(x) < 0), `${all.length}개 부상 이름 → ${INJ_BODY.length}개 부위`);
    // I2 병력이 없으면 난수 사용·결과가 예전과 같다(같은 난수열이면 같은 부상)
    const mk = s => { let x = s; return () => { x = (x * 16807) % 2147483647; return x / 2147483647; }; };
    let same = 0; for (let i = 1; i <= 3000; i++) { const a = injRoll(mk(i), false), c = injRoll(mk(i), false, { id: 1 }); if (a.g === c.g && a.txt === c.txt) same++; }
    ok('I2', same === 3000, `${same}/3000 같음`);
    // I3 다친 부위가 다음 부상 부위가 될 확률: 발목 병력 가중치 1 → 약 1.5배, 2 → 약 2배, 리그 전체 비율은 그대로
    const share = (p, i) => { let n = 0, h = 0; const u = mk(7); for (let k = 0; k < 40000; k++) { const r = injRoll(u, false, p); if (r.g === 999) continue; n++; if (injBodyOf(r.txt) === i) h++; } return h / n; };
    const s0 = share(null, 1), s1 = share({ injB: { 1: { n: 1, g: 6, s: 1 } } }, 1), s2 = share({ injB: { 1: { n: 2, g: 12, s: 2 } } }, 1), s4 = share({ injB: { 1: { n: 6, g: 90, s: 9 } } }, 1);
    ok('I3', Math.abs(s0 - .17) < .01 && Math.abs(s1 - 17 * 1.5 / 108.5) < .012 && Math.abs(s2 - 17 * 2 / 117) < .012 && Math.abs(s4 - 17 * 3 / 134) < .012, `발목 부상 비율: 병력 없음 ${(s0 * 100).toFixed(1)}% · 1번 ${(s1 * 100).toFixed(1)}% · 2번 ${(s2 * 100).toFixed(1)}% · 상한 ${(s4 * 100).toFixed(1)}%`);
    // I4 한 시즌 실제 진행: 부상마다 통산 기록이 쌓이고(질병 제외), injH는 10건까지만이어도 통산은 남는다. 리그 부상 수는 실제 수준
    previewLeague(11, 'real'); startGame(5, 11); G.easy = true; let n = 0; while (G.phase !== 'po' && n++ < 1600) stepOne();
    const P = Object.values(G.teams).flat(); let hN = 0, bN = 0, bad = 0, gm = 0; for (const p of P) { const H = (p.injH || []).filter(h => h.y === G.year && injBodyOf(h.k) >= 0); hN += H.length; gm += H.reduce((a, h) => a + (h.g === 999 ? 82 : h.g), 0); const c = Object.values(p.injB || {}).reduce((a, x) => a + x.n, 0); bN += c; if (c < H.length) bad++; }
    ok('I4', hN > 300 && bN >= hN && bad === 0, `정규시즌 부상 ${hN}건 · 통산 기록 ${bN}건 · 누락 ${bad}명`);
    // I5 다음 시즌까지 남고 선수 카드·부상 관리 화면에 보인다 (은퇴 선수는 team 값이 남아 있어도 리그 밖이라 제외)
    let k = 0; while (G.year === 0 && k++ < 6000) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); }
    const q = P.filter(p => p.injB && typeof p.team === 'number' && findPlayer(p.id)).sort((a, b) => Object.values(b.injB).reduce((s, x) => s + x.n, 0) - Object.values(a.injB).reduce((s, x) => s + x.n, 0))[0];
    const html = q ? playerModal(q.id) : '';
    ok('I5', G.year === 1 && q && /부위별 통산 부상/.test(html) && html.includes(INJ_BODY[+Object.keys(q.injB)[0]]), q ? `${G.phase} ${q.name}: ${injBodyTxt(q).replace(/<[^>]+>/g, '')}` : '없음');
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) console.log('page errors:', errs.slice(0, 3)); await b.close(); process.exit(f ? 1 : 0);
})();
