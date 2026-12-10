// 신인 득점 분배 테스트 (engine.js rkExp·rkUsgMul·rkTs, assignRoles·경기 분배·gamecenter gcShoot)
// 실행: node NBA_GM/web/tests/rookieppg_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true;
    // R0 배율: 경력·팀 상황·나이, 실존 선수·3년차 제외, 난수 불변
    { const rs = RNG.s, Y = G.year, mk = (dy, age, real) => ({ draftYear: dy, age, real: real ? {} : undefined, pick: 5 }); G.wins = G.wins || {}; G.wins[0] = 20; G.wins[1] = 41; G.wins[2] = 60;
      const r0w = rkUsgMul(mk(Y - 1, 20), 0), r0m = rkUsgMul(mk(Y - 1, 20), 1), r0s = rkUsgMul(mk(Y - 1, 20), 2), r1 = rkUsgMul(mk(Y - 2, 21), 1), r2 = rkUsgMul(mk(Y - 3, 22), 1), real = rkUsgMul(mk(Y - 1, 20, true), 0), y19 = rkUsgMul(mk(Y - 1, 19), 1), y22 = rkUsgMul(mk(Y - 1, 22), 1);
      ok('R0', r0w > r0m && r0m > r0s && r0m < r1 && r1 < 1 && r2 === 1 && real === 1 && y19 < r0m && y22 > r0m && rkTs(mk(Y - 1, 20)) > rkTs(mk(Y - 2, 20)) && rkTs(mk(Y - 3, 20)) === 0 && RNG.s === rs,
        `1년차 약팀 ${r0w.toFixed(3)} · 중위 ${r0m.toFixed(3)} · 강팀 ${r0s.toFixed(3)} · 2년차 ${r1.toFixed(3)} · 3년차 ${r2} · 실존 ${real} · 19세 ${y19.toFixed(3)} / 22세 ${y22.toFixed(3)}`); }
    // R1 효율: 같은 득점이라도 신인은 시도 수가 더 많다(박스 분해)
    { const Y = G.year, base = { id: 9e6, arch: 'AS-08', ts: .57 }, rk = Object.assign({}, base, { draftYear: Y - 1, age: 20 }), vet = Object.assign({}, base, { draftYear: Y - 6, age: 26 }); let fa = 0, fv = 0;
      for (let k = 0; k < 200; k++) { fa += gcShoot(rk, 18, 32, 'rk' + k, false).fga; fv += gcShoot(vet, 18, 32, 'rk' + k, false).fga; }
      ok('R1', fa > fv, `18점 200경기 야투 시도 신인 ${fa} vs 베테랑 ${fv}`); }
    // R2~R4 두 시드 × 4시즌: 20점+ 신인 시즌당 0~1명대, 15점+ 신인은 남는다, 약팀 신인이 강팀 신인보다 슈팅 비중이 크다
    let p20 = 0, p15 = 0, n = 0; const sitU = { w: [], s: [] };
    for (const sd of [4242, 11]) { previewLeague(sd, 'real'); startGame(4, sd); UI.started = true; G.easy = true;
      for (let s = 0; s < 5; s++) { let k = 0; while (G.phase !== 'po' && k++ < 4000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); }
        if (s > 0) { const Y = G.year; for (const t in G.teams) for (const p of G.teams[t]) { if (!p.pick || p.draftYear !== Y - 1 || p.real) continue; if (p.ss && p.ss.g >= 20) { const v = p.ss.pts / p.ss.g; if (v >= 20) p20++; if (v >= 15) p15++; }
            if (p.mpg >= 20 && p.usgVis) { const w = G.wins[t]; (w <= 30 ? sitU.w : w >= 50 ? sitU.s : []).push(rkUsgMul(p, +t)); } } n++; }
        let m = 0; while (G.phase === 'po' && m++ < 400) stepOne(); } }
    ok('R2', p20 / n <= 1.2, `20점+ 신인 시즌당 ${(p20 / n).toFixed(2)}명 (${p20}명 / ${n}시즌, 목표 0~1명대)`);
    ok('R3', p15 / n >= 1, `15점+ 신인 시즌당 ${(p15 / n).toFixed(2)}명 (신인 득점원이 사라지지 않음)`);
    const av = L => L.length ? L.reduce((a, x) => a + x, 0) / L.length : null;
    ok('R4', sitU.w.length && (!sitU.s.length || av(sitU.w) > av(sitU.s)), `주전급 출전 신인 배율 약팀 ${av(sitU.w) && av(sitU.w).toFixed(3)} (${sitU.w.length}명) vs 강팀 ${sitU.s.length ? av(sitU.s).toFixed(3) : '해당 없음'} (${sitU.s.length}명)`);
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
