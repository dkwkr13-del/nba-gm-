// 신인 즉시 스타화 밸런스 테스트 (engine.js makeClass 입단 OVR 압축 RK_KNEE·RK_SLOPE, pickAllstar 신인 불리 AS_ROOKIE)
// 실행: node NBA_GM/web/tests/rookiebal_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    // B0 압축은 입단 OVR만 바꾼다: 같은 난수 상태에서 정점·상한·난수 소비 동일, 80대 후반 입단이 사라짐
    { previewLeague(5, 'real'); const rs = RNG.s, k0 = P.RK_KNEE; P.RK_KNEE = 999; const A = [].concat(...[1, 2, 3, 4, 5, 6].map(y => makeClass(y))), ra = RNG.s; RNG.s = rs; P.RK_KNEE = k0; const B = [].concat(...[1, 2, 3, 4, 5, 6].map(y => makeClass(y))), rb = RNG.s;
      const sk = L => L.map(p => p.peak.toFixed(6) + '/' + p.tc.toFixed(6)).sort().join(','), samePeak = sk(A) === sk(B), hiA = A.filter(p => p.ovr >= 82).length, hiB = B.filter(p => p.ovr >= 82).length, mono = Math.max(...B.map(p => p.ovr)) <= Math.max(...A.map(p => p.ovr)) + 1e-9;
      ok('B0', samePeak && ra === rb && mono && hiB < hiA && B.every(p => p.ovr <= P.RK_KNEE + 12), `정점·상한 동일 ${samePeak} · 난수 소비 동일 ${ra === rb} · 6개 클래스 입단 82+ ${hiA} → ${hiB}명`); }
    // B1~B3 네 시드 × 4시즌(표본 확대: 16시즌): 신인 올스타·신인 OVR 상위 24·20점+ 신인
    let as = 0, top = 0, p20 = 0, n = 0, soph = 0, roy = [], capBad = 0, capN = 0;
    for (const sd of [4242, 11, 7, 22]) { previewLeague(sd, 'real'); startGame(4, sd); UI.started = true; G.easy = true;
      for (let s = 0; s < 5; s++) { let k = 0; while (G.phase !== 'po' && k++ < 4000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); }
        if (s > 0) { const Y = G.year, S = new Set([...G.S.allstar.E, ...G.S.allstar.W]), o = allPlayers().map(p => p.ovr).sort((a, c) => c - a)[23], rk = allPlayers().filter(p => p.pick && p.draftYear === Y - 1);
          as += rk.filter(p => S.has(p.id)).length; top += rk.filter(p => p.ovr >= o).length; p20 += rk.filter(p => p.ss && p.ss.g >= 20 && p.ss.pts / p.ss.g >= 20).length; soph += allPlayers().filter(p => p.pick && p.draftYear === Y - 2 && S.has(p.id)).length; n++;
          const aw = awards(), r = aw.신인왕 && findPlayer(aw.신인왕); if (r) roy.push(r.ss.pts / r.ss.g);
          for (const t in G.teams) { if (+t === G.user) continue; for (const p of G.teams[t]) { const e = rkExp(p); if (e < 0 || e >= 2 || !p.mpg) continue; capN++; if (p.usg > rkUsgCap(p, p.usgVis * rkUsgMul(p, +t)) + RK_UROOM + 1e-9) capBad++; } } }
        let m = 0; while (G.phase === 'po' && m++ < 400) stepOne(); } }
    ok('B1', as <= 2, `신인 올스타 ${as}명 / ${n}시즌 (실제 NBA는 극히 드묾, 설계 기준 시즌당 0.1 이하)`);
    ok('B2', top <= 4, `신인이 OVR 상위 24명에 든 경우 ${top}명 / ${n}시즌`);
    ok('B3', p20 / n <= 2.5 && p20 >= 1, `20점+ 신인 시즌당 ${(p20 / n).toFixed(1)}명 (설계 기준 0~2.5, 아예 0은 아님)`);
    ok('B4', soph / n <= 2, `2년차 올스타 시즌당 ${(soph / n).toFixed(1)}명`);
    const ra = roy.reduce((x, y) => x + y, 0) / Math.max(1, roy.length);
    ok('B5', roy.length >= 12 && ra >= 15.5 && ra <= 19.5, `신인왕 평균 득점 ${ra.toFixed(1)}점 (${roy.length}시즌; 기준 B-Ref 최근 10명 17.3·20명 18.0, 허용 15.5~19.5)`);
    ok('B6', capN >= 100 && capBad === 0, `AI 구단 1·2년차 슈팅 비중 상한 적용 ${capN}명 중 초과 ${capBad}명 (시즌 시작 역할 재배정)`);
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
