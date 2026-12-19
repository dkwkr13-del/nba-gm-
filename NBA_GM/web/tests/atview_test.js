// 역대 기록 화면(atview.js, 2026-12-19): 리그 › 역대 기록 · 선수 카드 역대 순위
// 실행: node NBA_GM/web/tests/atview_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(4, 31); G.easy = true; UI.tab = UI.tab || {};
    const h0 = atPage(), lg = pageLeague.toString().includes("'atr'");
    ok('A1', /역대 GOAT 순위/.test(h0) && /Michael Jordan/.test(h0) && /현역/.test(h0) && lg, `GOAT 화면·리그 탭 ${lg}`);
    const tabs = [['car', 'pts'], ['car', 'ast_g'], ['car', 'tpp'], ['sea', null], ['gm', null], ['po', null]]; let bad = [];
    for (const [v, c] of tabs) { UI.tab.atv = v; if (c) UI.tab.atc = c; const h = atPage(); if (!h || /undefined|NaN/.test(h)) bad.push(v + (c || '')); }
    UI.tab.ata = '1'; UI.tab.atv = 'car'; UI.tab.atc = 'pts'; const ha = atPage(); UI.tab.ata = '0';
    ok('A2', !bad.length && /LeBron James/.test(ha) && !/Kareem/.test(ha), `탭 6개 그려짐(문제 ${bad.join(',') || '없음'}) · 현역만 보기`);
    const p = allPlayers().find(q => q.name === 'Stephen Curry'), hc = p ? atCard(p) : '';
    ok('A3', /역대 GOAT/.test(hc) && /3점 성공/.test(hc) && /역대 1위/.test(hc), `커리 카드: ${hc.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 120)}`);
    const before = JSON.stringify({ n: G.news.length, r: RNG.s, atr: G.atr }); atPage(); atCard(p); const after = JSON.stringify({ n: G.news.length, r: RNG.s, atr: G.atr });
    ok('A4', before === after, '화면을 그려도 상태가 바뀌지 않는다');
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();
