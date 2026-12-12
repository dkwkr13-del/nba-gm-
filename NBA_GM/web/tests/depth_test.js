// 중간층 득점 깊이·출전 경기 분포 테스트 (engine.js 부상 모델·가비지 타임 pxGarbage·사용률 상한 — 합친 뒤 포제션 엔진 기준)
// 기준: B-Ref 2023-24~2025-26 정규시즌(leagues/NBA_20xx_totals, 2026-12-11 수집)
//   40경기+ 출전자 354/352/367명 · 25점+ 16/13/15명 · 20점+ 47/44/40명 · 득점 15위 25.7/24.7/25.0 · 30위 22.5/22.2/21.0
//   경기당 30분+ 선수 평균 65.9/62.8/57.1경기 · 팀 출전 시간 11번째 선수 42/38/39경기
// 실행: node NBA_GM/web/tests/depth_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    // D0 가비지 타임 규칙(포제션 엔진 pxGarbage, 합치기 2026-12-12): 마지막 1분 12점+에서만, 20점+면 벤치 3명·아니면 2명, 플레이오프는 후보 없음
    previewLeague(11, 'real'); startGame(4, 11); UI.started = true; G.easy = true; const S0 = newSeason();
    const k0 = { act: [...Array(13).keys()].map(i => ({ est: 90 - i })), mins: [36, 34, 32, 30, 28, 24, 20, 16, 12, 8, 0, 0, 0], nr: 10, fi: -1, SL: null }, sl0 = pxSlots(k0.mins.slice(0, 10), k0.act.slice(0, 10).map(p => p.est), -1);
    k0.SL = sl0.map(x => x.slice()); const kb = JSON.parse(JSON.stringify(k0)); pxGarbage(k0, 44, true); pxGarbage(kb, 47, false);
    const on0 = new Set(k0.SL[47]), m0 = k0.mins.reduce((a, b) => a + b, 0), mb = kb.mins.reduce((a, b) => a + b, 0);
    let poB = -1; try { S0.poOn = true; const m = pxMins(S0, 3, Math.random, null); poB = m.act.length - m.nr; } catch (x) { poB = 'err ' + x.message; } finally { S0.poOn = false; }
    ok('D0', GBG.length === 1 && GBG[0][0] === 47 && [10, 11, 12].every(i => on0.has(i)) && k0.mins[10] === 4 && kb.mins[10] === 1 && kb.mins[12] === 0 && m0 === 240 && mb === 240 && poB === 0,
      `20점+ 4분 전: 벤치 3명 ${[10, 11, 12].filter(i => on0.has(i)).length}·각 ${k0.mins[10]}분 · 12~19점 1분 전: 벤치 2명 ${kb.mins[10]}분 · 분 합 ${m0}/${mb} · 플레이오프 후보 ${poB}`);
    // D1 박스 정합: 가비지 타임이 걸린 경기만 11번째 이상 출전, 걸린 시점의 점수 차가 규칙에 맞음, 분 합 240·득점 합 = 팀 득점
    let big = 0, deep = 0, bad = 0, wrongDeep = 0, wrongRule = 0;
    for (let i = 0; i < 400; i++) { const h = i % 30, aw = (i * 7 + 3) % 30; if (h === aw) continue; const o = playGame(S0, h, aw, true), gb = o.x.gb;
      if (gb) { big += 2; if (!GBG.some(([s0, m]) => gb.s >= s0 && gb.d >= m)) wrongRule++; }
      for (const [L, pts] of [[o.bh, o.ph], [o.ba, o.pa]]) { const m = L.reduce((x, z) => x + z.min, 0), p = L.reduce((x, z) => x + z.pts, 0); if (m !== 240 + 25 * (o.x.ot || 0) || p !== pts) bad++;
        if (L.length > 10) { deep++; if (!gb) wrongDeep++; } } }
    ok('D1', bad === 0 && wrongDeep === 0 && wrongRule === 0 && deep > 0 && deep <= big, `가비지 타임 팀-경기 ${big} · 11번째 이상 출전 ${deep} · 규칙 밖 출전 ${wrongDeep}·${wrongRule} · 분/득점 합 불일치 ${bad}`);
    const SS = []; for (const sd of [11, 22]) { previewLeague(sd, 'real'); startGame(4, sd); UI.started = true; G.easy = true;
      for (let s = 0; s < 3; s++) { let k = 0; while (G.phase !== 'po' && k++ < 4000) { if (G.phase === 'draft') { careerDraftStart(); const dd = G.draft; while (dd.i < 60) aiPickAt(dd.i); draftFinish(); continue; } stepOne(); }
        const A = allPlayers().filter(p => p.ss && p.ss.g > 0), L = A.filter(p => p.ss.g >= 40).map(p => p.ss.pts / p.ss.g).sort((x, y) => y - x), M30 = A.filter(p => p.ss.min / p.ss.g >= 30);
        const T = {}; for (const p of A) if (p.team != null) (T[p.team] = T[p.team] || []).push(p.ss); const g11 = Object.values(T).map(v => v.sort((x, y) => y.min - x.min)[10]).filter(Boolean);
        SS.push({ n40: L.length, c25: L.filter(v => v >= 25).length, c20: L.filter(v => v >= 20).length, r15: L[14], r30: L[29], r60: L[59], g30: M30.reduce((x, s) => x + s.ss.g, 0) / M30.length, g11: g11.reduce((x, s) => x + s.g, 0) / g11.length });
        let m = 0; while (G.phase === 'po' && m++ < 400) stepOne(); } }
    const av = f => SS.reduce((x, s) => x + f(s), 0) / SS.length;
    ok('D2', av(s => s.g30) >= 60 && av(s => s.g30) <= 72, `경기당 30분+ 선수 평균 ${av(s => s.g30).toFixed(1)}경기 (${SS.length}시즌; 실제 57~66, 허용 60~72 — 종전 약 77)`);
    ok('D3', av(s => s.n40) >= 318 && av(s => s.g11) >= 35, `40경기+ 출전자 ${av(s => s.n40).toFixed(0)}명 (실제 352~367, 종전 약 306) · 팀 11번째 선수 ${av(s => s.g11).toFixed(0)}경기 (실제 38~42, 종전 약 27)`);
    ok('D4', av(s => s.c20) >= 35 && av(s => s.c25) >= 9 && av(s => s.c25) <= 18, `20점+ ${av(s => s.c20).toFixed(1)}명 (실제 40~47, 종전 약 34) · 25점+ ${av(s => s.c25).toFixed(1)}명 (실제 13~16, 종전 10.5)`);
    ok('D5', Math.abs(av(s => s.r15) - 25.1) <= 1.8 && Math.abs(av(s => s.r30) - 21.9) <= 1.5 && Math.abs(av(s => s.r60) - 17.7) <= 1.2, `득점 15위 ${av(s => s.r15).toFixed(1)} · 30위 ${av(s => s.r30).toFixed(1)} · 60위 ${av(s => s.r60).toFixed(1)} (실제 평균 25.1 · 21.9 · 17.7)`);
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
