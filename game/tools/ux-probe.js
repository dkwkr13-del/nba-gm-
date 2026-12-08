// UX probe (v0.86): measures what a player feels — time to render each screen, DOM size, time for one "진행하기"
// (advance) step, and whether the UI answers a click within a frame budget. Fixed seed, NYK, 20 days in.
//   node tools/ux-probe.js [out.json]
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const HTML = 'file://' + path.resolve(process.env.SNAP_HTML || path.join(__dirname, '../dist/nba-gm.html'));
(async () => {
  const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 1280, height: 900 } })).newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(HTML);
  await page.evaluate(() => { const G = globalThis.NBAGM, w = G.Game.newGame({ seed: 'ui-snap', userTid: 'NYK', mode: 'real' });
    w.settings.notify = { injuries: false, offers: false, owner: false, draft: false }; G.Game.startRegularSeason(w); G.Game.advance(w, { days: 20 }); G.UI.setWorld(w); G.UI.render(); });
  const views = await page.evaluate(() => [...new Set([...document.querySelectorAll('nav.side [data-a="nav"]')].map(e => e.dataset.v))]);
  const rows = [];
  for (const v of views) {
    const r = await page.evaluate(v => { const U = globalThis.NBAGM.UI; U.S.view = v; const ts = [];
      for (let i = 0; i < 5; i++) { const t = performance.now(); U.render(); ts.push(performance.now() - t); }
      ts.sort((a, b) => a - b); return { v, ms: +ts[2].toFixed(1), nodes: document.getElementById('root').getElementsByTagName('*').length, kb: Math.round(document.getElementById('root').innerHTML.length / 1024) }; }, v);
    rows.push(r);
  }
  // one day / one week of 진행하기, including the re-render
  const adv = await page.evaluate(() => { const G = globalThis.NBAGM, U = G.UI, w = U.world(); U.S.view = 'home'; const out = {};
    for (const [k, o] of [['day', { days: 1 }], ['week', { days: 7 }]]) { const t = performance.now(); G.Game.advance(w, o); const t2 = performance.now(); U.render(); out[k] = { sim: +(t2 - t).toFixed(0), render: +(performance.now() - t2).toFixed(0) }; }
    return out; });
  // the player card (most-opened modal)
  const card = await page.evaluate(() => { const G = globalThis.NBAGM, U = G.UI, w = U.world(), pid = w.teamRoster[w.userTid][0]; U.S.view = 'roster'; U.render(); const t = performance.now(); U.actions.player({ id: pid }); U.render(); return +(performance.now() - t).toFixed(1); });
  rows.sort((a, b) => b.ms - a.ms);
  const res = { screens: rows, advance: adv, playerCardMs: card, errors };
  if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(res, null, 1));
  console.log('slowest screens:'); for (const r of rows.slice(0, 10)) console.log(`  ${r.v.padEnd(12)} ${String(r.ms).padStart(6)}ms  ${String(r.nodes).padStart(6)} nodes  ${r.kb}KB`);
  console.log(`median screen ${rows.map(r => r.ms).sort((a, b) => a - b)[rows.length >> 1]}ms · advance day ${adv.day.sim}+${adv.day.render}ms · week ${adv.week.sim}+${adv.week.render}ms · player card ${card}ms · errors ${errors.length}`);
  await b.close();
})();
