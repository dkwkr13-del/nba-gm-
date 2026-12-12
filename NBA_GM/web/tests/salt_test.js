// 경기 사건 해시 소금 테스트 (engine.js hsalt, poPlayGame) — 세이브마다 플레이오프 주사위가 달라야 하고, 같은 세이브 안에서는 재현돼야 한다
// 실행: node NBA_GM/web/tests/salt_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); const s11 = hsalt(); previewLeague(12, 'real'); const s12 = hsalt(); previewLeague(11, 'real'); const s11b = hsalt();
    ok('H1', s11 && s11 !== s12 && s11 === s11b, `리그 시드별 소금: 11→${s11}, 12→${s12}, 11 다시→${s11b}`);
    startGame(8, 11); G.easy = true; let n = 0; while (G.phase !== 'po' && n++ < 4000) stepOne();
    const snap = JSON.stringify(G), rng = RNG.s;
    const runPO = () => { let k = 0; while (G.phase === 'po' && k++ < 400) stepOne(); return { champ: G.champs.length ? G.champs[G.champs.length - 1].t : null, games: (G.po && G.po.series || []).flatMap(s => s.games.map(g => g.join(','))).join(';') }; };
    const A = runPO(); G = JSON.parse(snap); RNG.s = rng; const A2 = runPO(); G = JSON.parse(snap); RNG.s = rng; G.lseed = 999; const B = runPO();
    ok('H2', A.games && A.games === A2.games && A.champ === A2.champ, `같은 세이브·같은 상태에서 플레이오프를 다시 치르면 같은 결과(우승 ${A.champ})`);
    ok('H3', B.games && B.games !== A.games, `소금만 다른 세이브: 플레이오프 경기 점수가 달라짐(우승 ${A.champ} vs ${B.champ})`);
    G = JSON.parse(snap); delete G.lseed; G.gid = 'gtest01';
    ok('H4', hsalt() === 'gtest01', '옛 세이브(리그 시드 없음)는 세이브 식별자를 소금으로 씀');
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  console.log(`\n${R.length - f}/${R.length} passed${errs.length ? ' · page errors: ' + errs.slice(0, 3).join(' | ') : ''}`); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
