// UI 컴포넌트·디자인 시스템·상호작용 테스트 (ui.js, style.css)
// 토큰·정렬 표·되돌아가기(탭/스크롤 복원)·키보드 단축키·행 키보드 조작·모달 초점 가두기/복귀·접힘 상태 유지·표시 밀도·접근성 속성·모바일 가로 넘침·숨은 값 비노출
// 실행: node NBA_GM/web/tests/ui_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); const errs = [];
  const open = async (vw, vh) => { const pg = await b.newPage({ viewport: { width: vw, height: vh } }); pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await pg.click('[data-a=new][data-v=real]'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top'); return pg; };
  const pg = await open(1440, 900);
  const txt = () => pg.textContent('.main'), page = () => pg.evaluate(() => UI.page);

  // U1 디자인 토큰: 간격·글자·모서리·층 토큰이 정의되어 있고 카드·표가 토큰 값을 쓴다
  { const r = await pg.evaluate(() => { const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim(); go('home');
      const card = document.querySelector('.card'), cc = getComputedStyle(card), th = document.querySelector('th');
      return { toks: ['--s2', '--s4', '--r3', '--fs-sm', '--z-modal', '--row-y', '--sh1', '--warn'].map(n => !!v(n)), pad: cc.paddingTop, rad: cc.borderTopLeftRadius, z: v('--z-modal'), fns: ['btn', 'card', 'kv', 'meter', 'empty', 'ptable'].every(f => typeof window[f] === 'function' || eval('typeof ' + f) === 'function') }; });
    ok('U1', r.toks.every(Boolean) && r.pad === '14px' && r.rad === '10px' && r.fns, `토큰 ${r.toks.filter(Boolean).length}/8 정의, 카드 패딩 ${r.pad}·모서리 ${r.rad}, 컴포넌트 함수 ${r.fns}`); }

  // U2 컴포넌트 헬퍼 출력: 기존 클래스·data-a 규약과 같다
  { const r = await pg.evaluate(() => ({ b: btn('영입', 'sign', { s: 1, p: 1, v: 7 }), c: card('제목', '<i>x</i>', { right: '우', hl: 1 }), k: kv([['a', '1']]), m: meter('신뢰', 25), m2: meter('신뢰', 60), e: empty('없음') }));
    ok('U2', r.b === '<button class="btn s p" data-a="sign" data-v="7">영입</button>' && /^<div class="card hl"><h3>제목<span class="r">우<\/span><\/h3><i>x<\/i><\/div>$/.test(r.c) && r.k.includes('<span>a</span><b>1</b>') && r.m.includes('bar red') && !/bar (red|gold)/.test(r.m2) && r.e.includes('scrow empty'), `버튼 ${r.b}`); }

  // U3 정렬 표: 헤더 클릭 → 화면에 보이는 값으로 정렬(나이 내림차순 → 오름차순 → 기본), 다시 그려도 유지, 방출 버튼 유지
  { await pg.evaluate(() => go('roster')); const ages = () => pg.$$eval('table[data-table=roster] tr.clk', rs => rs.map(r => +r.children[2].textContent));
    const a0 = await ages(); await pg.click('table[data-table=roster] th[data-k=age]'); const a1 = await ages(); await pg.click('table[data-table=roster] th[data-k=age]'); const a2 = await ages(); await pg.click('table[data-table=roster] th[data-k=age]'); const a3 = await ages();
    const desc = a1.every((x, i) => i === 0 || a1[i - 1] >= x), asc = a2.every((x, i) => i === 0 || a2[i - 1] <= x); await pg.evaluate(() => render()); const a4 = await ages();
    await pg.click('table[data-table=roster] th[data-k=ovr]'); const ov = await pg.$$eval('table[data-table=roster] tr.clk', rs => rs.map(r => +r.children[3].textContent)); const ovDesc = ov.every((x, i) => i === 0 || ov[i - 1] >= x);
    const waive = await pg.$$eval('table[data-table=roster] [data-a=waivem]', e => e.length), keys = await pg.evaluate(() => PT_COLS.map(c => c[0]).filter(Boolean));
    ok('U3', desc && asc && JSON.stringify(a3) === JSON.stringify(a0) && JSON.stringify(a4) === JSON.stringify(a3) && ovDesc && waive === a0.length && !keys.some(k => /pot|ceil|true|hid|val|prob/i.test(k)), `나이 ↓ ${desc}, ↑ ${asc}, 세 번째 클릭 기본 순서 ${JSON.stringify(a3) === JSON.stringify(a0)}, OVR ↓ ${ovDesc}, 정렬 열 ${keys.join('/')}`);
    await pg.evaluate(() => { UI.sort = {}; render(); }); }

  // U4 되돌아가기: 화면·탭·스크롤 위치 복원, 버튼·Alt+←, 같은 화면 반복 이동은 기록하지 않음
  { await pg.evaluate(() => { UI.hist = []; UI.page = 'home'; render(); }); await pg.evaluate(() => go('market', 'resign')); await pg.evaluate(() => { document.querySelector('.main').scrollTop = 120; go('trade'); });
    const h1 = await pg.evaluate(() => UI.hist.length), btnShown = await pg.$('[data-a=back]'); await pg.evaluate(() => go('trade')); const h2 = await pg.evaluate(() => UI.hist.length);
    await pg.click('[data-a=back]'); const p1 = await page(), t1 = await pg.evaluate(() => UI.tab.market); await pg.keyboard.press('Alt+ArrowLeft'); const p2 = await page(); const none = await pg.keyboard.press('Alt+ArrowLeft'); const p3 = await page();
    ok('U4', h1 === 2 && h2 === 2 && !!btnShown && p1 === 'market' && t1 === 'resign' && p2 === 'home' && p3 === 'home', `기록 ${h1}→${h2}(같은 화면 이동은 추가 안 함), 버튼 → ${p1}/${t1}, Alt+← → ${p2}, 더 없을 때 ${p3}`); }

  // U5 키보드 단축키: 숫자로 화면 이동, ?로 도움말, Esc로 닫기, D로 밀도, 입력칸에서는 작동하지 않음
  { await pg.evaluate(() => { UI.modal = null; go('home'); }); await pg.keyboard.press('3'); const a = await page(); await pg.keyboard.press('5'); const b5 = await page(); await pg.keyboard.press('0'); const c0 = await page(); await pg.keyboard.press(','); const d = await page();
    await pg.keyboard.press('Shift+Slash'); const mk = await pg.evaluate(() => UI.modal && UI.modal.t), mtxt = await pg.textContent('#modal'); await pg.keyboard.press('Escape'); const closed = await pg.evaluate(() => !UI.modal);
    await pg.evaluate(() => go('trade')); const sel = await pg.$('select'); await sel.focus(); await pg.keyboard.press('1'); const typed = await page();
    ok('U5', a === 'roster' && b5 === 'trade' && c0 === 'owner' && d === 'system' && mk === 'keys' && /단축키/.test(mtxt) && /Alt/.test(mtxt) && closed && typed === 'trade', `3→${a}, 5→${b5}, 0→${c0}, ,→${d}, ?→${mk}, Esc 닫힘 ${closed}, 선택 상자에서 1 → ${typed}(이동 안 함)`); }

  // U6 행 키보드 조작: Tab 포커스 가능(tabindex), ↓로 이동, Enter로 선수 창 열기, 창 안에서 Tab이 밖으로 나가지 않음, 닫으면 그 행으로 포커스 복귀
  { await pg.evaluate(() => go('roster')); const info = await pg.evaluate(() => { const rs = [...document.querySelectorAll('table[data-table=roster] tr.clk')]; return { n: rs.length, ti: rs.every(r => r.tabIndex === 0) }; });
    await pg.focus('table[data-table=roster] tr.clk >> nth=0'); await pg.keyboard.press('ArrowDown'); const idx = await pg.evaluate(() => [...document.querySelectorAll('table[data-table=roster] tr.clk')].indexOf(document.activeElement));
    const pid = await pg.evaluate(() => document.activeElement.dataset.v); await pg.keyboard.press('Enter'); const m = await pg.evaluate(() => UI.modal && UI.modal.t);
    const inside = []; for (let i = 0; i < 40; i++) { await pg.keyboard.press('Tab'); inside.push(await pg.evaluate(() => !!document.activeElement.closest('#modal .modal'))); }
    const role = await pg.$eval('#modal .modal', e => e.getAttribute('role') + '/' + e.getAttribute('aria-modal') + '/' + !!e.getAttribute('aria-label')); await pg.keyboard.press('Escape');
    const back = await pg.evaluate(() => document.activeElement.dataset ? document.activeElement.dataset.a + ':' + document.activeElement.dataset.v : '');
    ok('U6', info.ti && idx === 1 && m === 'player' && inside.every(Boolean) && role === 'dialog/true/true' && back === 'player:' + pid, `행 tabindex ${info.ti}, ↓ → ${idx}번째, Enter → ${m}, Tab 40회 모두 창 안 ${inside.every(Boolean)}, 접근성 ${role}, 닫은 뒤 포커스 ${back}`); }

  // U7 접힌 <details> 상태 유지: 트레이드 화면 지명권 목록을 열고 선택 → 다시 그려도 열린 채
  { await pg.evaluate(() => { UI.give = []; UI.get = []; UI.gp = []; UI.tp = []; go('trade'); }); const n = await pg.$$eval('#app details', d => d.length);
    await pg.evaluate(() => { document.querySelector('#app details').open = true; render(); }); const open1 = await pg.evaluate(() => document.querySelector('#app details').open);
    await pg.evaluate(() => { go('home'); go('trade'); }); const open2 = await pg.evaluate(() => document.querySelector('#app details').open);
    ok('U7', n >= 2 && open1 && !open2, `details ${n}개, 다시 그린 뒤 열림 ${open1}, 다른 화면 다녀오면 기본값 ${!open2}`); }

  // U8 표시 밀도: D 키·창 버튼으로 전환, 행 높이가 줄고, 새로고침해도 유지(localStorage), 저장 데이터(G)에는 안 남음
  { await pg.evaluate(() => { UI.modal = null; go('roster'); }); const h0 = await pg.$eval('table[data-table=roster] tr.clk', e => e.getBoundingClientRect().height); await pg.keyboard.press('d');
    const h1 = await pg.$eval('table[data-table=roster] tr.clk', e => e.getBoundingClientRect().height), dense = await pg.evaluate(() => document.body.classList.contains('dense')), ls = await pg.evaluate(() => localStorage.getItem('nbagm_density'));
    const inG = await pg.evaluate(() => JSON.stringify(G).includes('dense')); await pg.keyboard.press('d'); const h2 = await pg.$eval('table[data-table=roster] tr.clk', e => e.getBoundingClientRect().height);
    ok('U8', h1 <= h0 - 8 && dense && ls === 'dense' && Math.abs(h2 - h0) < 1 && !inG, `행 높이 ${h0.toFixed(0)}→${h1.toFixed(0)}→${h2.toFixed(0)}px, 저장 ${ls}, 게임 저장에 포함 ${inG}`); }

  // U9 접근성: 현재 화면 aria-current, 아이콘 버튼 aria-label, 알림 영역 aria-live, 포커스 링, 건너뛰기 링크
  { await pg.evaluate(() => go('home')); const r = await pg.evaluate(() => ({ cur: document.querySelectorAll('.nav[aria-current=page]').length, lab: [...document.querySelectorAll('.ibtn')].every(e => e.getAttribute('aria-label')), live: document.querySelector('#toast').getAttribute('aria-live'), skip: !!document.querySelector('a.skip'), main: !!document.querySelector('#main') }));
    await pg.keyboard.press('Tab'); const ring = await pg.evaluate(() => { const e = document.activeElement; return e && e !== document.body ? getComputedStyle(e).outlineStyle : 'none'; });
    ok('U9', r.cur === 1 && r.lab && r.live === 'polite' && r.skip && r.main && ring === 'solid', `aria-current ${r.cur}개, 아이콘 버튼 라벨 ${r.lab}, aria-live ${r.live}, 건너뛰기 링크 ${r.skip}, 포커스 링 ${ring}`); }

  // U10 모든 화면: 오류 없이 그려지고 숨은 값 용어가 노출되지 않는다
  { const r = await pg.evaluate(() => { const bad = [], pages = ['home', 'inbox', 'roster', 'ops', 'trade', 'market', 'scout', 'league', 'finance', 'owner', 'system']; const re = /acceptance|수락 확률|aiVal|내부 가치|숨은 값|trueOvr|잠재력 곡선/;
      for (const p of pages) { try { go(p); if (re.test(document.body.innerText)) bad.push(p + ':노출'); if (!document.querySelector('.main').innerHTML.length) bad.push(p + ':빈 화면'); } catch (e) { bad.push(p + ':' + e.message); } } return bad; });
    ok('U10', !r.length, `11개 화면 렌더 ${r.length ? '문제 ' + r.join(', ') : '이상 없음'}`); }
  await pg.close();

  // U11 모바일(390px): 본문이 가로로 넘치지 않고(표는 카드 안에서 스크롤), 상단 진행 버튼이 보인다
  { const m = await open(390, 844); const r = [];
    for (const p of ['home', 'roster', 'trade', 'finance']) { await m.evaluate(p => go(p), p); const w = await m.evaluate(() => ({ doc: document.documentElement.scrollWidth, vw: innerWidth, main: document.querySelector('.main').scrollWidth - document.querySelector('.main').clientWidth })); r.push(`${p}:${w.doc <= w.vw + 1 ? 'ok' : '넘침 ' + w.doc}`); }
    const adv = await m.$eval('.adv', e => { const r = e.getBoundingClientRect(); return r.width > 300 && r.bottom < 200; });
    ok('U11', r.every(x => x.endsWith('ok')) && adv, r.join(' · ') + ` · 진행 버튼 ${adv}`); await m.close(); }

  await b.close();
  let f = 0; for (const [id, pass, note] of out) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) f++; }
  console.log(errs.length ? 'page errors: ' + errs.slice(0, 5).join(' | ') : 'page errors: none'); console.log(`${out.length - f}/${out.length} passed`); process.exit(f || errs.length ? 1 : 0);
})();
