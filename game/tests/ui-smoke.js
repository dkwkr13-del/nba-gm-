// Real UI interaction test in headless Chromium: start game, visit every menu, simulate, trade, sign, save.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '../dist/nba-gm.html'));
  await page.waitForSelector('[data-a="start-game"]');
  await page.click('[data-a="start-team"][data-v="NYK"]');
  await page.click('[data-a="start-game"]');
  await page.waitForSelector('.top');
  const results = [];
  const views = await page.$$eval('.nav [data-a="nav"]', els => els.map(e => e.dataset.v));
  for (const v of views) {
    await page.click(`.nav [data-a="nav"][data-v="${v}"]`);
    const txt = await page.$eval('main', e => e.innerText);
    results.push(`${v}:${txt.includes('렌더링 오류') ? 'RENDER-ERROR ' + txt.slice(0, 200) : 'ok'}`);
  }
  // start season + sim one week
  await page.click('[data-a="sim"][data-until="event"]');
  await page.waitForFunction(() => !document.querySelector('.busy'));
  await page.click('[data-a="sim"][data-days="7"]');
  await page.waitForFunction(() => !document.querySelector('.busy'), null, { timeout: 60000 });
  results.push('after-week: ' + (await page.$eval('.board', e => e.innerText)).replace(/\s+/g, ' '));
  // realism tab (live report during the season)
  await page.click('.nav [data-a="nav"][data-v="season"]');
  await page.click('[data-a="tab"][data-k="seasonTab"][data-v="realism"]');
  results.push('realism tab: ' + (await page.$eval('main', e => { const k = e.querySelector('.kpis'); return k ? k.innerText.replace(/\s+/g, ' ').slice(0, 120) : 'none'; })));
  await page.click('.nav [data-a="nav"][data-v="home"]');
  results.push('locker panel: ' + (await page.$eval('main', e => e.innerText.includes('라커룸') && e.innerText.includes('케미스트리') ? 'ok' : 'missing')));
  // box score from home
  await page.click('.nav [data-a="nav"][data-v="home"]');
  const box = await page.$('[data-a="box"]');
  if (box) { await box.click(); await page.waitForSelector('.modal'); results.push('box: ' + (await page.$eval('.modal .note', e => e.innerText)).slice(0, 90)); await page.keyboard.press('Escape'); }
  // trade: one of ours + one of theirs, propose
  await page.click('.nav [data-a="nav"][data-v="trade"]');
  const ids = await page.$$eval('main section.panel', secs => secs.slice(0, 2).map(sec => [...sec.querySelectorAll('input[data-a-change="tr-toggle"]')].map(i => i.id)));
  await page.click('#' + ids[0][2]);
  await page.click('#' + ids[1][3]);
  results.push('cba: ' + (await page.$eval('main', e => { const h = [...e.querySelectorAll('section.panel')].find(s => s.innerText.includes('CBA 검증')); return h ? h.innerText : ''; })).slice(0, 220).replace(/\s+/g, ' '));
  await page.click('[data-a="tr-propose"]');
  results.push('trade: ' + (await page.$eval('main', e => { const c = [...e.querySelectorAll('.callout')].pop(); return c ? c.innerText : 'no-result'; })).slice(0, 200).replace(/\s+/g, ' '));
  // market UI: trade block toggle, ask, panels
  results.push('market panels: ' + (await page.$eval('main', e => ['영입전', '트레이드 블록'].every(k => e.innerText.includes(k)) ? 'ok' : 'missing')));
  await page.click('[data-a="tr-clear"]');
  const theirId = await page.$$eval('main section.panel', secs => { const i = secs[1].querySelector('input[data-a-change="tr-toggle"][id^="c-P"]'); return i ? i.id : null; });
  await page.click('#' + theirId);
  const askBtn = await page.$('[data-a="tr-ask"]');
  if (askBtn) { await askBtn.click(); results.push('ask: ' + (await page.$eval('main', e => { const c = [...e.querySelectorAll('.callout')].pop(); return c ? c.innerText : 'none'; })).slice(0, 140).replace(/\s+/g, ' ')); } else results.push('ask: button missing');
  await page.click('.nav [data-a="nav"][data-v="roster"]');
  await page.click('[data-a="block"]');
  results.push('block: ' + ((await page.$('[data-a="block"].pri')) ? 'registered' : 'not registered'));
  // FA minimum offer
  await page.click('.nav [data-a="nav"][data-v="fa"]');
  await page.click('[data-a="fa-open"]');
  await page.selectOption('#faType', 'min');
  await page.click('[data-a="fa-send"]');
  results.push('fa: ' + (await page.$eval('main', e => { const c = e.querySelector('p.ok, p.err'); return c ? c.innerText : 'n/a'; })).slice(0, 140));
  // player card
  await page.click('.nav [data-a="nav"][data-v="roster"]');
  await page.click('td.name [data-a="player"]');
  await page.waitForSelector('.modal');
  results.push('card: ' + (await page.$eval('.modal h2', e => e.innerText)));
  await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-card.png') });
  await page.keyboard.press('Escape');
  // save + integrity
  await page.click('.nav [data-a="nav"][data-v="settings"]');
  await page.click('[data-a="save-slot"][data-slot="slot1"]');
  await page.waitForSelector('.toast');
  results.push('save: ' + (await page.$eval('.toast', e => e.innerText)));
  await page.click('[data-a="run-check"]');
  results.push('check: ' + (await page.$eval('main', e => { const c = e.querySelector('.callout.good, .callout.bad'); return c ? c.innerText : 'n/a'; })).slice(0, 120));
  // mobile layout: page must not scroll sideways
  await page.setViewportSize({ width: 390, height: 800 });
  await page.selectOption('#navsel', 'home');
  const sw = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
  results.push('mobile scrollWidth/innerWidth: ' + sw.join('/'));
  await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-mobile.png') });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.selectOption('#navsel', 'trade').catch(() => {});
  await page.click('.nav [data-a="nav"][data-v="home"]');
  await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-desktop.png') });
  console.log(results.join('\n'));
  console.log('errors:', errors.length ? errors.slice(0, 10).join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || results.some(r => r.includes('RENDER-ERROR')) ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
