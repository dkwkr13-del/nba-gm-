// 반응형 점검 테스트: 360/390/768px에서 모든 화면·탭·모달의 가로 넘침(스크롤 컨테이너 밖)과 작은 터치 대상(<30px)을 전수 확인
// 실행: node NBA_GM/web/tests/responsive_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), out = [], errs = [];
  for (const [w, h] of [[360, 740], [390, 844], [768, 1024]]) {
    const pg = await b.newPage({ viewport: { width: w, height: h } }); pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await pg.click('[data-a=new][data-v=real]'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top'); const bad = [], small = [];
    const scan = async name => { await pg.waitForTimeout(100); const r = await pg.evaluate(() => { const W = document.documentElement.clientWidth, bad = [];
        if (document.scrollingElement.scrollWidth > W + 1) bad.push('문서 가로 스크롤');
        document.querySelectorAll('.main *, .modal *, .top *').forEach(el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; if (r.right > W + 2 || r.left < -2) { let p = el.parentElement, clipped = false; while (p) { if (/(auto|scroll|hidden)/.test(getComputedStyle(p).overflowX)) { clipped = true; break; } p = p.parentElement; } if (!clipped) bad.push((el.className || el.tagName).toString().slice(0, 24)); } });
        const sm = [...document.querySelectorAll('button, select, input')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 30 || r.width < 30); }).length; return { bad: [...new Set(bad)].slice(0, 3), sm }; });
      if (r.bad.length) bad.push(name + ': ' + r.bad.join(',')); if (r.sm) small.push(name + ' ' + r.sm); };
    for (const p of ['home', 'inbox', 'roster', 'ops', 'trade', 'market', 'scout', 'league', 'finance', 'owner', 'system']) { await pg.evaluate(p => { UI.modal = null; go(p); }, p); await scan(p); }
    for (const [t, ps] of [['market', ['fa', 'tw', 'e10', 'sl', 'dt']], ['scout', ['team']], ['league', ['sched', 'stats', 'hist', 'news']]]) for (const s of ps) { await pg.evaluate(([t, s]) => { UI.modal = null; UI.tab[t] = s; go(t); }, [t, s]); await scan(t + ':' + s); }
    for (const m of ['player', 'team', 'keys', 'bulk']) { await pg.evaluate(m => { UI.modal = { t: m, v: m === 'player' ? G.teams[me()][0].id : (me() + 3) % 30 }; render(); }, m); await scan('modal:' + m); }
    out.push([w, bad, small]); await pg.close(); }
  // 카드형 표(≤600px): 트레이드·선수단 행의 모든 수치가 가로 스크롤 없이 보이고, 정렬 선택 칸으로 정렬되며, 넓은 화면에서는 선택 칸이 숨겨진다
  { const pg = await b.newPage({ viewport: { width: 390, height: 844 } }); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html')); await pg.click('[data-a=new][data-v=real]'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top');
    await pg.evaluate(() => { UI.tradeTeam = (me() + 2) % 30; go('trade'); }); const tr = await pg.evaluate(() => { const W = document.documentElement.clientWidth, rows = [...document.querySelectorAll('table.mrows tr[data-a=tsel]')]; return { n: rows.length, flex: rows.every(r => getComputedStyle(r).display === 'flex'), inside: rows.every(r => [...r.children].every(c => c.getBoundingClientRect().right <= W + 1)) }; });
    await pg.evaluate(() => { UI.tab.scout = 'cls'; go('scout'); }); const sc = await pg.evaluate(() => { const W = document.documentElement.clientWidth, rows = [...document.querySelectorAll('table.mrows tr')].filter(r => r.querySelector('td.nm')); return { n: rows.length, flex: rows.every(r => getComputedStyle(r).display === 'flex'), inside: rows.every(r => [...r.children].every(c => c.getBoundingClientRect().right <= W + 1)) }; }); console.log(sc.n >= 20 && sc.flex && sc.inside ? 'PASS' : 'FAIL', '스카우트 후보 카드형', JSON.stringify(sc)); out.push([0, sc.n >= 20 && sc.flex && sc.inside ? [] : ['스카우트 카드형'], []]);
    await pg.evaluate(() => go('roster')); const hdr = await pg.$eval('table[data-table=roster] tr:first-child', e => getComputedStyle(e).display); await pg.selectOption('select[data-a=ptsort]', 'age'); const ages = await pg.$$eval('table[data-table=roster] tr[data-a=player]', e => e.map(r => +r.querySelector('td[data-l=나이]').textContent)); const st = await pg.evaluate(() => JSON.stringify(UI.sort.roster));
    await pg.setViewportSize({ width: 1200, height: 800 }); const vis = await pg.$eval('.ptsort', e => getComputedStyle(e).display);
    const sorted = ages.every((a, i) => !i || ages[i - 1] >= a);
    console.log(tr.n && tr.flex && tr.inside && hdr === 'none' && sorted && vis === 'none' ? 'PASS' : 'FAIL', '카드형 표', `트레이드 행 ${tr.n}개 flex ${tr.flex} 가로 안쪽 ${tr.inside}, 머리글 숨김 ${hdr}, 정렬 ${st} ${sorted}, 넓은 화면 선택 칸 ${vis}`); out.push([0, tr.n && tr.flex && tr.inside && hdr === 'none' && sorted && vis === 'none' ? [] : ['카드형 표'], []]); await pg.close(); }
  let n = 0; for (const [w, bad, small] of out) { const ok = !bad.length && !small.length; n += ok; console.log(ok ? 'PASS' : 'FAIL', w + 'px', bad.concat(small).join(' | ') || '넘침·작은 터치 대상 없음'); }
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); console.log(n + '/' + out.length); await b.close();
})();
