// 경기 중 승리 확률 테스트 (engine.js wpNow·wpPre·pxGame 기록, gamecenter.js gcWpSvg, ingame.js 직접 지휘 화면)
// 실행: node NBA_GM/web/tests/wp_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(5, 'real'); startGame(2, 5); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const S = G.S, N = 3000, H = []; let shape = 0;
    for (let k = 0; k < N; k++) { const h = k % 30, a = (k * 7 + 3) % 30 === h ? (h + 1) % 30 : (k * 7 + 3) % 30, r = pxGame(S, h, a, { seed: 11000 + k, fo: null, e: 2.3, pace: 0, cl: [0, 0], m0: wpPre(S, h, a, 2.3) });
      if (r.wp.length !== 48 + r.ot || r.wp[r.wp.length - 1] !== (r.ph > r.pa ? 1 : 0) || r.wp.some(p => !(p >= 0 && p <= 1))) shape++; H.push(r); }
    // W1 확률이 맞는다: 1·2·3쿼터 끝과 4쿼터 3분 남기고, 10% 구간마다 예측 평균과 실제 승률 차(경기 수 가중) 5%p 이내, 브라이어 점수가 동전 던지기(.25)보다 낮다
    const cal = m => { const B = {}; let br = 0; H.forEach(r => { const p = r.wp[m - 1], w = r.ph > r.pa ? 1 : 0, k = Math.min(9, Math.floor(p * 10)); (B[k] = B[k] || [0, 0, 0]); B[k][0]++; B[k][1] += p; B[k][2] += w; br += (p - w) ** 2; });
      let e = 0; for (const k in B) e += Math.abs(B[k][1] - B[k][2]); return { e: e / N, br: br / N }; };
    const M = [12, 24, 36, 45].map(cal);
    ok('W1', shape === 0 && M.every(x => x.e < .05 && x.br < .25) && M[0].br > M[2].br && M[2].br > M[3].br, `예측-실제 차: ${M.map((x, i) => `${['1Q', '2Q', '3Q', '45분'][i]} ${(x.e * 100).toFixed(1)}%p`).join(' · ')} / 브라이어 ${M.map(x => x.br.toFixed(3)).join('→')} · 모양 위반 ${shape}`);
    // W2 우리 경기만 기록되고 경기센터·직접 지휘 화면에 보인다. 기록이 붙어도 경기 결과·주 난수는 그대로(m0는 난수를 안 쓴다)
    const r1 = JSON.stringify((({ ph, pa, L }) => ({ ph, pa, L }))(pxGame(S, 3, 9, { seed: 77, fo: null, e: 2.3, pace: 0, cl: [0, 0] }))), r2 = JSON.stringify((({ ph, pa, L }) => ({ ph, pa, L }))(pxGame(S, 3, 9, { seed: 77, fo: null, e: 2.3, pace: 0, cl: [0, 0], m0: 5 })));
    const u = me(); n = 0; while (G.userLog.length < 3 && n++ < 50) stepOne(); const g = G.userLog[G.userLog.length - 1]; UI.modal = { qs: null }; const html = boxModal(g.day);
    const P0 = pgPrep(S, (u + 1) % 30, (u + 2) % 30);
    ok('W2', r1 === r2 && g.wp && g.wp.length >= 48 && /승리 확률 흐름/.test(html) && P0.ctx.m0 == null, `같은 시드 결과 같음 ${r1 === r2} · 우리 경기 기록 ${g.wp ? g.wp.length : 0}칸 · 다른 팀 경기 기록 안 함 ${P0.ctx.m0 == null}`);
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) console.log('page errors:', errs.slice(0, 3)); await b.close(); process.exit(f ? 1 : 0);
})();
