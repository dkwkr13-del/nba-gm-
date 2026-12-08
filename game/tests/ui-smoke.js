// Real UI interaction test in headless Chromium: start game, visit every menu, simulate, trade, sign, save.
// v0.72: rewritten for the v0.56+ start wizard and the 진행하기 control; every step is recorded as ok/FAIL and the run
// continues, so one stale selector no longer hides the rest. Also checks the FA screen during free agency (v0.71 panel).
// Use: node tests/ui-smoke.js   (needs dist/nba-gm.html — node tools/build.js)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.setDefaultTimeout(15000);
  const errors = [], results = [], failed = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  const step = async (name, fn) => { try { const r = await fn(); results.push(`ok   ${name}${r ? ': ' + String(r).replace(/\s+/g, ' ').slice(0, 160) : ''}`); } catch (e) { failed.push(name); results.push(`FAIL ${name}: ${String(e.message || e).split('\n')[0].slice(0, 160)}`); } };
  const idle = () => page.waitForFunction(() => !document.querySelector('.busy'), null, { timeout: 120000 });
  const nav = v => page.click(`nav.side [data-a="nav"][data-v="${v}"]`);
  const mainText = () => page.$eval('main', e => e.innerText);
  const adv = async k => { await page.click('[data-a="adv-menu"]'); const b = await page.$(`[data-a="adv"][data-k="${k}"]`); if (b) await b.click(); else await page.click('[data-a="adv"]'); await idle(); };

  await page.goto('file://' + path.resolve(__dirname, '../dist/nba-gm.html'));
  await step('start wizard → NYK', async () => {
    await page.click('[data-a="st-step"][data-v="1"]'); await page.click('[data-a="st-kind"][data-v="real"]');
    await page.click('[data-a="st-step"][data-v="2"]'); await page.click('[data-a="st-team"][data-v="NYK"]');
    await page.click('[data-a="st-step"][data-v="3"]'); await page.click('[data-a="st-go"]'); await page.waitForSelector('.top');
  });
  await step('every menu renders', async () => {
    const views = [...new Set(await page.$$eval('nav.side [data-a="nav"]', els => els.map(e => e.dataset.v)))], bad = [];
    for (const v of views) { await nav(v); if ((await mainText()).includes('렌더링 오류')) bad.push(v); else if (await page.$$eval('section.panel', els => els.some(e => !e.closest('main')))) bad.push(v + '(markup)'); }
    if (bad.length) throw new Error('render error in ' + bad.join(',')); return `${views.length} menus`;
  });
  await step('advance to next event, then a week', async () => { await adv('event'); await adv('week'); return page.$eval('.top', e => e.innerText.split('\n').slice(0, 4).join(' ')); });
  await step('season realism tab', async () => { await nav('season'); await page.click('[data-a="tab"][data-k="seasonTab"][data-v="realism"]'); return page.$eval('main', e => { const k = e.querySelector('.kpis'); if (!k) throw new Error('no kpis'); return k.innerText.slice(0, 100); }); });
  await step('home locker panel', async () => { await nav('home'); const t = await mainText(); if (!(t.includes('라커룸') && t.includes('케미스트리'))) throw new Error('missing'); });
  await step('box score', async () => { await nav('home'); const box = await page.$('[data-a="box"]'); if (!box) return 'no game yet'; await box.click(); await page.waitForSelector('.modal'); const n = await page.$eval('.modal', e => e.innerText.slice(0, 80)); await page.keyboard.press('Escape'); return n; });
  await step('trade: pick two players, CBA check, propose', async () => {
    await nav('trade');
    const ids = await page.$$eval('main section.panel', secs => secs.map(sec => [...sec.querySelectorAll('input[data-a-change="tr-toggle"]')].map(i => i.id)).filter(a => a.length).slice(0, 2));
    if (ids.length < 2) throw new Error('no roster checkboxes');
    await page.click('#' + ids[0][Math.min(2, ids[0].length - 1)]); await page.click('#' + ids[1][Math.min(3, ids[1].length - 1)]);
    // v0.73: a blocked deal explains itself, and a suggested fix can be applied with one click
    let fixNote = '';
    if ((await mainText()).includes('위반')) {
      if (!(await mainText()).includes('막힌 이유와 풀 방법')) throw new Error('blocked deal without the unblock box');
      const fix = await page.$('[data-a="tr-fix-add"], [data-a="tr-fix-del"]');
      if (fix) { await fix.click(); fixNote = (await mainText()).includes('규정 통과') ? ' · fix applied → 규정 통과' : ' · fix applied'; }
    }
    await page.click('[data-a="tr-propose"]');
    return (await page.$eval('main', e => { const c = [...e.querySelectorAll('.callout')].pop(); return c ? c.innerText.slice(0, 120) : 'no-result'; })) + fixNote;
  });
  await step('trade fit (v0.74): pick a partner player, 맞춰 보기, load a package', async () => {
    await nav('trade'); await page.click('[data-a="tr-clear"]');
    const ids = await page.$$eval('main section.panel', secs => secs.map(sec => [...sec.querySelectorAll('input[data-a-change="tr-toggle"]')].map(i => i.id)).filter(a => a.length));
    let note = 'none';
    for (const id of ids[1].filter(Boolean).slice(6, 13)) {
      await page.click('[data-a="tr-clear"]'); await page.click('#' + id);
      const b = await page.$('[data-a="tr-fit"]'); if (!b) throw new Error('no 맞춰 보기 button');
      await b.click();
      const load = await page.$('[data-a="tr-fit-load"]');
      if (!load) { note = (await mainText()).includes('맞춰 보기 불발') ? 'refused' : 'nothing'; if (/오늘은 더 이상/.test(await mainText())) break; continue; }
      const n = (await page.$$('[data-a="tr-fit-load"]')).length; await load.click();
      if (!(await mainText()).includes('규정 통과')) throw new Error('loaded package is not legal');
      return `${n}개 조합 · 불러오기 → 규정 통과`;
    }
    return 'no package found (' + note + ')';
  });
  await step('conversation modal (v0.77): agent sit-down from an FA/extension button, pick a line', async () => {
    for (const v of ['fa', 'roster']) {
      await nav(v); let b = null;
      if (v === 'fa') { const o = await page.$('[data-a="fa-open"]'); if (o) { await o.click(); b = await page.$('[data-a="talk-agent"]'); } }
      else { const names = await page.$$('td.name [data-a="player"]'); for (let i = 0; i < Math.min(15, names.length) && !b; i++) { const ns = await page.$$('td.name [data-a="player"]'); await ns[i].click(); await page.waitForSelector('.modal'); const e = await page.$('.modal [data-a="ext-open"]'); if (e) { await e.click(); b = await page.$('[data-a="talk-agent"]'); } if (!b) await page.keyboard.press('Escape'); } }
      if (!b) continue;
      await b.click(); await page.waitForSelector('.modal [data-a="talk-say"]');
      await page.fill('#talkIn', '선수가 제일 원하는 게 뭡니까?'); await page.press('#talkIn', 'Enter'); await page.waitForTimeout(100);
      const typed = await page.$eval('.modal', e => e.innerText); if (!/제일 원하는 게 뭡니까/.test(typed)) throw new Error('typed line not shown');
      await page.click('.modal [data-a="talk-say"]'); await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-talk.png') });
      const t = await page.$eval('.modal', e => e.innerText); await page.keyboard.press('Escape');
      if (!/단장/.test(t)) throw new Error('our line not shown');
      return `${v}: ${t.split('\n').filter(Boolean).slice(-4, -1).join(' / ').slice(0, 110)}`;
    }
    return 'no agent button on fa/roster (no eligible player)';
  });
  await step('coach & owner meetings (v0.82): open from their screens, speak, see it in the talk history', async () => {
    await nav('coach'); const b = await page.$('main [data-a="talk-coach"]'); if (!b) return 'coach meeting on cooldown';
    await b.click(); await page.waitForSelector('.modal [data-a="talk-say"]'); await page.fill('#talkIn', '로테이션 구상을 듣고 싶어요'); await page.press('#talkIn', 'Enter'); await page.waitForTimeout(100);
    const t = await page.$eval('.modal', e => e.innerText); if (!/구상을 들었다|"로테이션 구상/.test(t)) throw new Error('typed line not understood');
    await page.keyboard.press('Escape'); await nav('owner'); await page.click('main [data-a="talk-owner"]'); await page.waitForSelector('.modal [data-a="talk-say"]'); await page.click('.modal [data-a="talk-say"]'); await page.keyboard.press('Escape');
    await nav('log'); const h = await mainText(); if (!/대화 기록/.test(h) || !/감독 면담/.test(h) || !/구단주 보고/.test(h)) throw new Error('history missing');
    return 'coach typed line understood; both meetings in 대화 기록';
  });
  await step('player sit-down from the player card (v0.83): promise extra minutes, see it in the promise ledger', async () => {
    await nav('roster'); await page.click('td.name [data-a="player"]'); await page.waitForSelector('.modal');
    const b = await page.$('.modal [data-a="talk-chat"]'); if (!b) throw new Error('no 면담 button on our player card');
    await b.click(); await page.waitForSelector('.modal [data-a="talk-say"]');
    await page.fill('#talkIn', '출전 기회를 더 줄게'); await page.press('#talkIn', 'Enter'); await page.waitForTimeout(100);
    const t = await page.$eval('.modal', e => e.innerText); if (!/출전 시간 확대를 약속했다/.test(t)) throw new Error('typed minutes promise not understood');
    await page.keyboard.press('Escape'); await nav('log'); const h = await mainText();
    if (!/약속 장부/.test(h) || !/출전 시간 확대/.test(h)) throw new Error('promise not in the ledger');
    return 'minutes promise typed, ledger shows it';
  });
  await step('keyboard shortcuts (v0.86): ? lists them, ] moves to the next menu, N advances, nothing fires while typing', async () => {
    await nav('home'); await page.keyboard.press('Escape');
    await page.evaluate(() => document.activeElement && document.activeElement.blur());
    await page.keyboard.press('?'); await page.waitForSelector('.modal kbd'); await page.keyboard.press('Escape');
    const v0 = await page.evaluate(() => NBAGM.UI.S.view); await page.keyboard.press(']'); const v1 = await page.evaluate(() => NBAGM.UI.S.view);
    if (v0 === v1) throw new Error('] did not change the menu');
    await page.keyboard.press('['); const v2 = await page.evaluate(() => NBAGM.UI.S.view); if (v2 !== v0) throw new Error('[ did not go back');
    await page.focus('#gq'); await page.keyboard.type('N]'); const v3 = await page.evaluate(() => NBAGM.UI.S.view); if (v3 !== v0) throw new Error('shortcut fired while typing');
    await page.fill('#gq', ''); await page.evaluate(() => document.activeElement.blur());
    const d0 = await page.evaluate(() => NBAGM.UI.world().day + ':' + NBAGM.UI.world().phase); await page.keyboard.press('n');
    await page.waitForFunction(d0 => !NBAGM.UI.S.busy && (NBAGM.UI.world().day + ':' + NBAGM.UI.world().phase) !== d0 || !!document.querySelector('.scrim'), d0, { timeout: 20000 });
    if (await page.$('.scrim')) await page.keyboard.press('Escape');
    return `menus ${v0} → ${v1} → ${v2}; N advanced from ${d0}`;
  });
  await step('trade stories tab (v0.76)', async () => {
    await nav('press'); const b = await page.$('[data-a="press-tab"][data-v="trades"]'); if (!b) throw new Error('no 트레이드 스토리 tab');
    await b.click(); const t = await mainText(); if (!/트레이드 스토리/.test(t)) throw new Error('tab did not render');
    return t.includes('트레이드 성적표') || t.includes('당일 ') ? 'story listed' : 'empty state';
  });
  await step('trade block on roster', async () => { await nav('roster'); const b = await page.$('[data-a="block"]'); if (!b) return 'no block button'; await b.click(); return (await page.$('[data-a="block"].pri')) ? 'registered' : 'toggled'; });
  await step('FA minimum offer', async () => {
    await nav('fa'); await page.click('[data-a="fa-open"]'); await page.selectOption('#faType', 'min'); await page.click('[data-a="fa-send"]');
    if (await page.$('[data-a="ap-ok"]')) await page.click('[data-a="ap-ok"]'); // v0.6x approval dialog (결재 요청)
    return page.$eval('main', e => { const c = e.querySelector('p.ok, p.err'); return c ? c.innerText : 'n/a'; });
  });
  await step('player card', async () => { await nav('roster'); await page.click('td.name [data-a="player"]'); await page.waitForSelector('.modal'); const h = await page.$eval('.modal h2', e => e.innerText); await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-card.png') }); await page.keyboard.press('Escape'); return h; });
  await step('save slot + integrity check', async () => {
    await nav('settings'); await page.click('[data-a="save-slot"][data-slot="slot1"]'); await page.waitForSelector('.toast');
    if (await page.$('[data-a="run-check"]')) await page.click('[data-a="run-check"]');
    return page.$eval('main', e => { const c = e.querySelector('.callout.good, .callout.bad'); return c ? c.innerText.slice(0, 80) : 'saved'; });
  });
  await step('accessibility & touch (v0.86): every menu — controls have names, inputs have labels, clickables are buttons; on a phone no control under 28px', async () => {
    const audit = async pg => pg.evaluate(async () => { const U = globalThis.NBAGM.UI, bad = { name: [], label: [], click: [], small: [] };
      const views = [...new Set([...document.querySelectorAll('[data-a="nav"]')].map(e => e.dataset.v))];
      const vis = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
      for (const v of views) { U.S.view = v; U.S.drawer = false; U.S.modal = null; U.render();
        for (const e of document.querySelectorAll('main button, main a, header button, main [data-a]')) { if (!vis(e)) continue;
          if (!(e.getAttribute('aria-label') || e.getAttribute('title') || e.innerText || '').trim()) bad.name.push(v);
          if (!/BUTTON|A|INPUT|SELECT|TEXTAREA|LABEL/.test(e.tagName)) bad.click.push(v + ':' + e.tagName);
          if (/BUTTON|A/.test(e.tagName) && e.getBoundingClientRect().height < 28) bad.small.push(v + ':' + e.className); }
        for (const e of document.querySelectorAll('main input, main select, main textarea')) if (vis(e) && !(e.closest('label') || e.getAttribute('aria-label') || e.getAttribute('placeholder') || (e.id && document.querySelector(`label[for="${e.id}"]`)))) bad.label.push(v + ':' + (e.id || e.dataset.aChange || e.dataset.bind)); }
      U.S.view = 'home'; U.render(); return { views: views.length, ...Object.fromEntries(Object.entries(bad).map(([k, x]) => [k, [...new Set(x)]])) }; });
    const d = await audit(page);
    if (d.name.length || d.label.length || d.click.length) throw new Error(`desktop: unnamed ${d.name} · unlabelled ${d.label} · non-button clickables ${d.click}`);
    const ph = await (await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await ph.goto(page.url()); await ph.evaluate(w => { const G = globalThis.NBAGM; G.UI.setWorld(G.Save.deserialize(w)); G.UI.render(); }, await page.evaluate(() => globalThis.NBAGM.Save.serialize(globalThis.NBAGM.UI.world())));
    const m = await audit(ph); await ph.close();
    if (m.small.length) throw new Error('phone: controls under 28px: ' + m.small.slice(0, 6));
    return `${d.views} menus clean on desktop; phone: 0 controls under 28px`;
  });
  await step('mobile layout has no sideways scroll', async () => {
    await page.setViewportSize({ width: 390, height: 800 }); await page.selectOption('#navsel', 'home').catch(() => {});
    const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-mobile.png') }); await page.setViewportSize({ width: 1280, height: 900 });
    if (sw > iw + 1) throw new Error(`scrollWidth ${sw} > ${iw}`); return `${sw}/${iw}`;
  });
  // v0.71 FA screen during free agency: jump the same game to FA (engine calls, as the sim button would) and check the panel
  await step('FA screen in free agency (signing means + max offer)', async () => {
    await page.evaluate(() => { const G = window.NBAGM, w = G.UI.world(); w.settings.autoDraftUser = true; let i = 0; while (w.phase !== 'freeagency' && i++ < 600) G.Game.advance(w, { until: 'event' }); G.UI.render(); });
    await nav('fa');
    const t = await mainText();
    if (await page.$$eval('body > * section.panel', els => els.filter(e => !e.closest('main')).length)) throw new Error('panels rendered outside <main> (unbalanced markup)');
    if (!t.includes('지금 쓸 수 있는 영입 수단')) throw new Error(`means panel missing (phase ${await page.evaluate(() => window.NBAGM.UI.world().phase)}): ${t.slice(0, 120)}`); if (!t.includes('우리 최대(추정)')) throw new Error('max column missing');
    await page.click('[data-a="fa-open"]');
    const line = (await mainText()).match(/우리가 지금 낼 수 있는 첫해 최대[^\n]*|지금은 계약할 수 없습니다[^\n]*/);
    if (!line) throw new Error('composer reach line missing');
    await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-fa.png') });
    return line[0];
  });
  await step('information boundary (v0.79): no internal relationship/trust/morale numbers or odds in normal play', async () => {
    const LEAK = [/관계\s?[+−-]?\d/, /신뢰도?\s?[+−-]?\d/, /신뢰는\s?[+−-]?\d/, /기분 지수/, /기분\s?[+−-]?\d/, /\d+(\.\d+)?%\s?(확률|로 거부)/, /수락 확률/, /가능성\s?\d+%/, /평가\s?[+−-]0\.\d/];
    const hits = [], views = [...new Set(await page.$$eval('nav.side [data-a="nav"]', els => els.map(e => e.dataset.v)))];
    const check = (where, t) => { for (const re of LEAK) { const m = t.match(re); if (m) hits.push(`${where}: "${t.slice(Math.max(0, m.index - 20), m.index + 25).replace(/\n/g, ' ')}"`); } };
    for (const v of views) { await nav(v); check(v, await mainText()); }
    await nav('press'); for (const tab of ['articles', 'board', 'pledges', 'trades', 'interview']) { const b = await page.$(`[data-a="press-tab"][data-v="${tab}"]`); if (b) { await b.click(); check('press/' + tab, await mainText()); } }
    await nav('roster'); await page.click('td.name [data-a="player"]'); await page.waitForSelector('.modal'); check('player card', await page.$eval('.modal', e => e.innerText)); await page.keyboard.press('Escape');
    check('top bar', await page.$eval('body', e => (e.querySelector('header, .top') || e).innerText));
    if (hits.length) throw new Error(hits.slice(0, 6).join(' | '));
    return `${views.length} menus + press tabs + player card clean`;
  });
  await nav('home').catch(() => {}); await page.screenshot({ path: path.resolve(__dirname, '../dist/ui-desktop.png') });
  console.log(results.join('\n'));
  console.log('errors:', errors.length ? errors.slice(0, 10).join('\n') : 'none');
  await browser.close();
  process.exit(errors.length || failed.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
