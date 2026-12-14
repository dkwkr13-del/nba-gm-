// 정규 계약 선수 G리그 파견 테스트 (twoway.js glaDay · glaToggle · glaAct, engine.js activeOf)
// 실행: node NBA_GM/web/tests/glassign_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(5, 11); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const S = G.S, u = me(); let badElig = 0, inBox = 0, emerg = 0, userTried = null, userOk = 0, userGl = 0, userNba = 0, reject = null;
    while (G.phase === 'reg' && S.day < 82 && n++ < 3000) {
      // 유저: 10일째 경력 3시즌 미만 선수 한 명 파견 → 20일 뒤 복귀
      if (S.day >= 12 && S.day < 40 && (!userTried || !userOk)) { const p = G.teams[u].filter(glaOk).sort((a, b) => a.est - b.est)[0], v = G.teams[u].find(q => !glaOk(q) && !q.tw);
        if (p) { userTried = { id: p.id, g0: (p.ss && p.ss.g) || 0, gl0: (p.gl && p.gl.g) || 0, d: S.day }; userOk = glaToggle(p.id).ok; }
        if (v && !reject) reject = glaToggle(v.id); }
      if (userTried && S.day === userTried.d + 20 && glaOn(S, findPlayer(userTried.id))) { const p = findPlayer(userTried.id); userNba = ((p.ss && p.ss.g) || 0) - userTried.g0; userGl = ((p.gl && p.gl.g) || 0) - userTried.gl0; glaToggle(p.id); }
      const on = Object.keys(S.gla || {}).map(Number);
      for (const id of on) { const p = findPlayer(id); if (!glaOk(p) && !S.gla[id].rh) badElig++; }
      const before = {}, em = {}; for (const id of on) { const p = findPlayer(id); before[id] = (p.ss && p.ss.g) || 0; if (glaRegHealthy(S, S.gla[id].t) <= 10) em[id] = 1; }   // 그날 아침 부상이 겹치면 당일 복귀(실제 허용)
      for (let t = 0; t < 30; t++) { const A = activeOf(S, t); for (const id of on) if (A.some(p => p.id === id)) { em[id] = 1; emerg++; } }
      stepOne();
      for (const id of on) { const p = findPlayer(id), x = S.gla && S.gla[id]; if (p && ((p.ss && p.ss.g) || 0) > before[id] && !em[id]) inBox++; }
    }
    const N = S.glaN || 0, P = Object.keys(S.glaP || {}).length, RH = Object.values(S.glaRH || {}).length;
    ok('G1', P >= 85 && P <= 135 && N >= 400 && N <= 680, `파견 선수 ${P}명(실제 92~113) · 파견 ${N}건(실제 481~585) · 1인당 ${(N / Math.max(1, P)).toFixed(1)}번`);
    ok('G2', badElig === 0 && inBox === 0 && emerg < 30, `자격 없는 파견 ${badElig}건 · 파견 중 NBA 출전 ${inBox}건 · 비상 복귀 상황 ${emerg}팀-일`);
    ok('G3', userOk && userGl >= 6 && userNba === 0 && reject && !reject.ok && !glaOn(S, findPlayer(userTried.id)), `유저 파견 ${userOk ? '성공' : '실패'}(${userTried && userTried.d}일): 20일 동안 G리그 ${userGl}경기·NBA ${userNba}경기 · 경력 3시즌 이상 거절 "${reject && reject.msg}"`);
    const played = Object.values(G.teams).flat().concat(G.fa).filter(p => p.ss && p.ss.g > 0).length, rb = Object.values(G.teams).flat().filter(p => !p.tw && p.glLast && p.glLast.y === G.year);
    ok('G4', played >= 470 && Object.keys(S.gla || {}).length === 0 && rb.length >= P * .8 && rb.every(p => (p.roleBoost || 0) <= 2), `NBA 경기 뛴 선수 ${played}명(파견 없을 때 484) · 시즌 끝 파견 0 · G리그 기록 남은 선수 ${rb.length}명`);
    G.user = u; const html = pageRoster(); ok('G5', /G리그 파견 \(정규 계약\)/.test(html), '로스터 화면 카드');
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) console.log('page errors:', errs.slice(0, 3)); await b.close(); process.exit(f ? 1 : 0);
})();
