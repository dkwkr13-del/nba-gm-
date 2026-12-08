// UI regression snapshot (v0.80): renders every menu, every tab inside it, and a few modals from one fixed-seed world,
// then saves (a) the rendered markup and (b) a screenshot per screen. Run once before a UI refactor and once after:
//   node tools/ui-snapshot.js save  <dir>          → writes <dir>/<screen>.html and .png
//   node tools/ui-snapshot.js compare <dir> [out]  → renders again, reports markup and pixel differences against <dir>
// Markup is compared after whitespace/attribute-order normalization; pixels are compared in the browser (canvas) and
// a screen counts as changed if more than 0.1% of pixels differ by more than 24/255 in any channel.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [mode = 'save', dir = 'reports/ui-snap', out] = process.argv.slice(2);
const HTML = 'file://' + path.resolve(process.env.SNAP_HTML || path.join(__dirname, '../dist/nba-gm.html')); // SNAP_HTML: build to snapshot (e.g. HEAD's)

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(HTML);
  // the same world every run: fixed seed, fixed team, advanced to a fixed date; theme forced light
  await page.evaluate(() => {
    const G = globalThis.NBAGM, UI = G.UI;
    document.documentElement.setAttribute('data-theme', 'light');
    const w = G.Game.newGame({ seed: 'ui-snap', userTid: 'NYK', mode: 'real' });
    w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
    G.Game.startRegularSeason(w); G.Game.advance(w, { days: 20 });
    UI.setWorld(w); UI.S.modal = null; UI.render();
  });
  await page.addStyleTag({ content: '*{animation:none!important;transition:none!important;caret-color:transparent!important} .toast,.toasts{display:none!important}' });
  const norm = h => h.replace(/\s+/g, ' ').replace(/> </g, '><').trim();
  const screens = [];
  const grab = async (name, sel) => {
    await page.waitForTimeout(30);
    const html = await page.$eval(sel, e => e.innerHTML);
    const png = await (await page.$(sel)).screenshot();
    screens.push({ name, html: norm(html), png });
  };
  const views = await page.evaluate(() => [...new Set([...document.querySelectorAll('nav.side [data-a="nav"]')].map(e => e.dataset.v))]);
  for (const v of views) {
    await page.click(`nav.side [data-a="nav"][data-v="${v}"]`); await page.evaluate(() => window.scrollTo(0, 0));
    await grab(v, 'main');
    const tabs = await page.$$eval('main [data-a="tab"]', els => els.map(e => [e.dataset.k, e.dataset.v]));
    for (const [k, tv] of tabs) {
      const b = await page.$(`main [data-a="tab"][data-k="${k}"][data-v="${tv}"]`); if (!b) continue;
      await b.click(); await grab(`${v}~${k}-${tv}`, 'main');
    }
    const pt = await page.$$eval('main [data-a="press-tab"]', els => els.map(e => e.dataset.v));
    for (const tv of pt) { await page.click(`main [data-a="press-tab"][data-v="${tv}"]`); await grab(`${v}~press-${tv}`, 'main'); }
  }
  // shell and modals
  await page.click('nav.side [data-a="nav"][data-v="roster"]');
  await grab('shell-top', '.top'); await grab('shell-side', 'nav.side');
  const pl = await page.$('main td.name [data-a="player"]');
  if (pl) { await pl.click(); await page.waitForSelector('.modal'); await grab('modal-player', '.modal'); await page.keyboard.press('Escape'); }
  await page.click('nav.side [data-a="nav"][data-v="home"]');
  const box = await page.$('main [data-a="box"]'); if (box) { await box.click(); await page.waitForSelector('.modal'); await grab('modal-box', '.modal'); await page.keyboard.press('Escape'); }
  // a scene with choices (inbox → scene modal)
  await page.evaluate(() => { const G = globalThis.NBAGM, w = G.UI.world(), p = w.teamRoster[w.userTid].map(id => w.players[id])[0];
    const sc = G.People.addScene(w, { kind: 'role-talk', pid: p.id, title: '역할 면담', lines: ['출전 시간이 줄었습니다.'], options: [{ key: 'A', label: '기회를 약속한다', effect: '' }, { key: 'B', label: '지금 역할을 설명한다', effect: '' }, { key: 'C', label: '트레이드를 검토한다', effect: '' }] });
    G.UI.actions.scene({ id: sc.id }); G.UI.render(); });
  await page.waitForSelector('.modal'); await grab('modal-scene', '.modal'); await page.keyboard.press('Escape');
  // dark theme: home and roster
  await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'dark'));
  await grab('dark-home', 'main'); await page.click('nav.side [data-a="nav"][data-v="roster"]'); await grab('dark-roster', 'main');
  const safe = n => n.replace(/[^a-z0-9~_-]/gi, '_');

  if (mode === 'save') {
    fs.mkdirSync(dir, { recursive: true });
    for (const s of screens) { fs.writeFileSync(path.join(dir, safe(s.name) + '.html'), s.html); fs.writeFileSync(path.join(dir, safe(s.name) + '.png'), s.png); }
    console.log(`saved ${screens.length} screens to ${dir}; page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  } else {
    const cmp = await ctx.newPage();
    let htmlSame = 0, pixSame = 0; const rows = [];
    for (const s of screens) {
      const f = path.join(dir, safe(s.name));
      if (!fs.existsSync(f + '.html')) { rows.push(`NEW   ${s.name}`); continue; }
      const h0 = fs.readFileSync(f + '.html', 'utf8'), hs = h0 === s.html; if (hs) htmlSame++;
      const r = await cmp.evaluate(async ([a, b]) => {
        const load = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = 'data:image/png;base64,' + src; });
        const [A, B] = await Promise.all([load(a), load(b)]);
        if (A.width !== B.width || A.height !== B.height) return { size: `${A.width}x${A.height} → ${B.width}x${B.height}`, ratio: 1 };
        const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const x = c.getContext('2d');
        x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.clearRect(0, 0, c.width, c.height); x.drawImage(B, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
        let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) > 24 || Math.abs(da[i + 1] - db[i + 1]) > 24 || Math.abs(da[i + 2] - db[i + 2]) > 24) n++;
        return { ratio: n / (c.width * c.height) };
      }, [fs.readFileSync(f + '.png').toString('base64'), s.png.toString('base64')]);
      const ps = r.ratio <= 0.001; if (ps) pixSame++;
      if (!hs || !ps) {
        let at = 0; if (!hs) while (at < h0.length && h0[at] === s.html[at]) at++;
        rows.push(`DIFF  ${s.name}: markup ${hs ? 'same' : 'changed @' + at + ' «' + h0.slice(Math.max(0, at - 40), at + 60) + '» → «' + s.html.slice(Math.max(0, at - 40), at + 60) + '»'} · pixels ${r.size || (r.ratio * 100).toFixed(3) + '%'}`);
        if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, safe(s.name) + '.png'), s.png); }
      }
    }
    console.log(rows.join('\n'));
    console.log(`\n${screens.length} screens · markup identical ${htmlSame}/${screens.length} · pixels identical ${pixSame}/${screens.length}; page errors: ${errors.length ? errors.join(' | ') : 'none'}`);
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
