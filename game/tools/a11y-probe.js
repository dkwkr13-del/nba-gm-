// Accessibility & touch probe (v0.86): every menu at desktop and phone (touch, coarse pointer) — controls without an
// accessible name, buttons/links under 28px tall, inputs without a label, clickables that are not buttons. node tools/a11y-probe.js
const { chromium } = require('playwright'); const path = require('path');
const HTML = 'file://' + path.resolve(process.env.SNAP_HTML || path.join(__dirname, '../dist/nba-gm.html'));
(async () => { const b = await chromium.launch();
 for (const [name, vp] of [['desktop', { width: 1280, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const page = await (await b.newContext({ viewport: vp, hasTouch: name === 'mobile', isMobile: name === 'mobile' })).newPage(); await page.goto(HTML);
  await page.evaluate(() => { const G = globalThis.NBAGM, w = G.Game.newGame({ seed: 'ui-snap', userTid: 'NYK', mode: 'real' }); G.Game.startRegularSeason(w); G.Game.advance(w, { days: 20 }); G.UI.setWorld(w); G.UI.render(); });
  const views = await page.evaluate(() => [...new Set([...document.querySelectorAll('[data-a="nav"]')].map(e => e.dataset.v))]);
  const agg = { noName: new Map(), small: new Map(), noLabel: new Map(), divClick: 0 };
  for (const v of views) {
   const r = await page.evaluate(v => { const U = globalThis.NBAGM.UI; U.S.view = v; U.S.drawer = false; U.render();
    const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const name = e => (e.getAttribute('aria-label') || e.getAttribute('title') || e.innerText || e.value || '').trim();
    const out = { noName: [], small: [], noLabel: [], divClick: 0 };
    for (const e of document.querySelectorAll('main button, main a, header button, main [data-a]')) { if (!vis(e)) continue;
      if (!name(e) && !e.querySelector('img[alt]')) out.noName.push(e.outerHTML.slice(0, 90));
      const r = e.getBoundingClientRect(); if ((e.tagName === 'BUTTON' || e.tagName === 'A') && r.height < 28) out.small.push(`${e.className}:${Math.round(r.height)}`);
      if (!/BUTTON|A|INPUT|SELECT|TEXTAREA/.test(e.tagName)) out.divClick++; }
    for (const e of document.querySelectorAll('main input, main select, main textarea')) { if (!vis(e)) continue; if (!(e.closest('label') || e.getAttribute('aria-label') || e.getAttribute('placeholder') || (e.id && document.querySelector(`label[for="${e.id}"]`)))) out.noLabel.push(e.outerHTML.slice(0, 80)); }
    return out; }, v);
   for (const k of ['noName', 'small', 'noLabel']) for (const x of r[k]) { const key = x.replace(/data-id="[^"]*"|data-v="[^"]*"/g, ''); agg[k].set(key, (agg[k].get(key) || 0) + 1); }
   agg.divClick += r.divClick;
  }
  const focus = await page.evaluate(() => { const css = [...document.styleSheets].map(s => { try { return [...s.cssRules].map(r => r.cssText).join('\n'); } catch (e) { return ''; } }).join('\n'); return (css.match(/:focus-visible/g) || []).length; });
  console.log(`== ${name}: ${views.length} views · unnamed controls ${[...agg.noName.values()].reduce((a, b) => a + b, 0)} · small (<28px) buttons ${[...agg.small.values()].reduce((a, b) => a + b, 0)} · unlabelled inputs ${[...agg.noLabel.values()].reduce((a, b) => a + b, 0)} · non-button clickables ${agg.divClick} · focus-visible rules ${focus}`);
  for (const k of ['noName', 'small', 'noLabel']) console.log('  ' + k + ': ' + [...agg[k].entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([x, n]) => `${n}× ${x}`).join(' | '));
 }
 await b.close(); })();
