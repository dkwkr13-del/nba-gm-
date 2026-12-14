// 경기 막판 운영 테스트 (engine.js pxGame: 시간 쓰기·마지막 슛·일부러 반칙·시간 끝내기·급한 슛)
// 실행: node NBA_GM/web/tests/clock_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(5, 'real'); startGame(2, 5); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const S = G.S, N = 3000, C = { run: 0, hack: 0, hold: 0, milk: 0, heave: 0 }, any = { run: 0, hack: 0, hold: 0 }; let bad = 0, ot = 0;
    for (let k = 0; k < N; k++) { const h = k % 30, a = (k * 7 + 3) % 30 === h ? (h + 1) % 30 : (k * 7 + 3) % 30, r = pxGame(S, h, a, { seed: 7000 + k, fo: null, e: 2.3, pace: 0, cl: [0, 0] });
      for (const x in C) C[x] += r.clk[x]; for (const x in any) if (r.clk[x]) any[x]++; if (r.ot) ot++;
      r.L.forEach((L, j) => { const pts = L.reduce((s, z) => s + z.pts, 0); if (pts !== (j ? r.pa : r.ph) || L.some(z => z.pts !== 2 * z.fgm + z.tpm + z.ftm)) bad++; }); if (r.ph === r.pa) bad++; }
    // K1 막판 운영이 실제로 일어나고 박스 정합은 그대로
    ok('K1', bad === 0 && any.hack > N * .08 && any.hack < N * .35 && any.hold > N * .05 && any.run > N * .2 && C.milk > N, `일부러 반칙 경기 ${(any.hack / N * 100).toFixed(0)}% · 마지막 슛 ${(any.hold / N * 100).toFixed(0)}% · 드리블로 끝낸 경기 ${(any.run / N * 100).toFixed(0)}% · 시간 쓰기 ${(C.milk / N).toFixed(1)}회/경기 · 정합 위반 ${bad}`);
    // K2 시즌 수준(실제 2025-26 팀 득점 115.6): 득점·연장·3점 차 이내 접전 비율이 현실 범위
    let G0 = 0, OT = 0, c3 = 0, pts = 0; const f0 = pxGame; pxGame = function (S, h, a, ctx) { const r = f0(S, h, a, ctx); if (!(ctx.co && ctx.co.stop != null) && !S.poOn && r.L) { G0++; if (r.ot) OT++; if (Math.abs(r.ph - r.pa) <= 3) c3++; pts += r.ph + r.pa; } return r; };
    n = 0; while (G.phase !== 'po' && n++ < 2000) stepOne(); pxGame = f0;
    const ppg = pts / G0 / 2;
    ok('K2', ppg > 113.6 && ppg < 117.6 && OT / G0 > .015 && OT / G0 < .08 && c3 / G0 > .12 && c3 / G0 < .3, `${G0}경기 팀 득점 ${ppg.toFixed(1)}(실제 115.6) · 연장 ${(OT / G0 * 100).toFixed(1)}% · 3점 차 이내 ${(c3 / G0 * 100).toFixed(1)}%`);
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) console.log('page errors:', errs.slice(0, 3)); await b.close(); process.exit(f ? 1 : 0);
})();
