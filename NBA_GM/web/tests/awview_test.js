// 수상 화면(awview.js)·FA 협상 수상 보너스 칸 — 2026-12-19
// 실행: node NBA_GM/web/tests/awview_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(4, 31); G.easy = true; let n = 0;
    const step = c => { while (!c() && n++ < 6000) { const r = stepOne(); if (r === 'pause') continue; if (!r) { if (G.phase === 'po') { poReveal(); continue; } break; } } };
    step(() => G.phase === 'reg' && G.S.day >= 40);
    const h1 = awvPage(), lg = (UI.tab = UI.tab || {}, pageLeague.toString().includes("'awd'"));
    ok('V1', /수상 경쟁 현황/.test(h1) && /MVP/.test(h1) && /이주·이달의 선수/.test(h1) && lg, `시즌 중 화면: 경쟁 ${/수상 경쟁 현황/.test(h1)} · 이주·이달 ${/이주·이달의 선수/.test(h1)} · 리그 탭 ${lg}`);
    step(() => G.phase === 'po' && G.awv && G.awv.rv >= 3);
    const h2 = awvPage(), shown = /올해의 수비수/.test(h2), hidden = !/<h3>MVP /.test(h2);
    ok('V2', shown && hidden && /수상 발표/.test(h2), `플레이오프 중: 발표된 상만(수비수 ${shown}, MVP 아직 ${hidden})`);
    step(() => G.phase !== 'po');
    const h3 = awvPage();
    ok('V3', /투표 결과/.test(h3) && /1위 표/.test(h3) && /올NBA/.test(h3) && /역대 수상/.test(h3) && /득표율/.test(h3), `시즌 뒤: 득표 결과·올NBA·역대 수상`);
    const f = G.fa.slice().sort((a, c) => c.est - a.est)[0]; let nm = '';
    if (f) { UI.modal = { k: 'fa', v: f.id }; const h4 = negModal(UI.modal); UI.modal.ext.ib = 'an:15'; const h5 = negModal(UI.modal); nm = /수상 보너스/.test(h4) && /가능성/.test(h5) ? 'ok' : 'no'; UI.modal = null; }
    ok('V4', !f || nm === 'ok', `FA 협상 창 수상 보너스 칸 ${nm || 'FA 없음'}`);
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('PAGE ERRORS', errs.slice(0, 5)); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();
