// 관심 선수(watch.js) 테스트
// 실행: node NBA_GM/web/tests/watch_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 25) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; UI.modal = null; }, u = me();
    const home = () => { UI.page = 'home'; render(); return document.querySelector('.wt') || document.querySelector('.card:has(.scrow.empty)'); };
    const oid = G.teams[(u + 3) % 30].slice().sort((a, b) => b.est - a.est)[0].id, mid = G.teams[u].slice().sort((a, b) => b.est - a.est)[0].id, other = { id: oid }, mine = { id: mid };
    const alerts = () => G.inbox.filter(m => m.from === '관심 선수');
    // W0 비어 있으면 안내 카드, 감시는 아무것도 만들지 않는다
    { reset(); home(); const t = document.body.innerText; const inb = G.inbox.length; stepOne(); ok('W0', /관심 선수/.test(t) && /☆/.test(t) && G.watch === undefined && alerts().length === 0, `빈 목록 안내, G.watch ${G.watch}, 알림 ${alerts().length}`); }
    // W1 선수 표의 별 클릭 → 등록, 다시 누르면 해제
    { reset(); UI.page = 'roster'; render(); const st = document.querySelector('.wst'); const pid = +st.dataset.v; st.click(); await new Promise(r => setTimeout(r, 20));
      const added = wtHas(pid) && G.watch.length === 1; UI.page = 'roster'; render(); document.querySelector(`.wst[data-v="${pid}"]`).click(); await new Promise(r => setTimeout(r, 20)); ok('W1', added && !wtHas(pid) && UI.modal == null, '표의 별로 등록·해제(선수 카드는 열리지 않음)'); }
    // W2 선수 카드 버튼으로 등록 → 홈 카드에 표시(소속·계약·상태)
    { reset(); UI.modal = { t: 'player', v: other.id }; render(); const bt = document.querySelector('.modal [data-a="watch"]'); const lab0 = bt.innerText; bt.click(); await new Promise(r => setTimeout(r, 20)); UI.modal = null; const c = home(), t = c.innerText.replace(/\s+/g, ' ');
      const o = findPlayer(oid); ok('W2', /등록/.test(lab0) && wtHas(oid) && t.includes(o.name) && t.includes(teamName(o.team)) && t.includes(mon(o.sal)) && t.includes(`${o.years}년`), `홈 카드: ${o.name}·${teamName(o.team)}`); }
    // W3 최대 20명
    { reset(); G.watch = []; const all = []; for (let t = 0; t < 30 && all.length < 22; t++) for (const p of G.teams[t]) if (all.length < 22) all.push(p); for (const p of all) wtToggle(p.id); ok('W3', G.watch.length === 20, `22명 시도 → ${G.watch.length}명`); }
    // W4 이적 알림 — 한 번만, 링크 데이터 포함
    { reset(); wtToggle(other.id); const o = findPlayer(oid), from = o.team, to = (from + 5) % 30; G.teams[from].splice(G.teams[from].indexOf(o), 1); o.team = to; G.teams[to].push(o); stepOne(); const a = alerts().filter(m => /소속 변경/.test(m.title));
      const a2 = a.length; stepOne(); ok('W4', a2 === 1 && alerts().filter(m => /소속 변경/.test(m.title)).length === 1 && a[0].type === 'league' && a[0].data.pid === other.id && a[0].body.includes(teamName(to)), `알림 ${a2}건, 중복 없음`); }
    // W5 부상·복귀 알림 — 남의 팀 선수는 결장 기간을 숫자로 말하지 않는다
    { reset(); wtToggle(other.id); G.S.inj[other.id] = { g: 9, txt: '발목 염좌', g0: 9 }; stepOne(); const a = alerts().filter(m => /부상/.test(m.title)); const body = a[0] ? a[0].body : '';
      G.S.inj[other.id] && delete G.S.inj[other.id]; stepOne(); ok('W5', a.length === 1 && body.includes('발목 염좌') && body.includes('결장 기간 미정') && !/\d+경기/.test(body) && alerts().some(m => /복귀/.test(m.title)), `부상 "${body}" → 복귀 알림`); }
    // W6 우리 팀 선수는 발표된 결장 경기 수를 말한다
    { reset(); wtToggle(mine.id); G.S.inj[mine.id] = { g: 9, txt: '발목 염좌', g0: 9 }; stepOne(); const a = alerts().find(m => /부상/.test(m.title)); ok('W6', a && /약 \d+경기 결장/.test(a.body), a && a.body); }
    // W7 명단에서 사라지면(은퇴 등) 알림 + 카드에 '리그 명단에 없음', 목록에는 남는다
    { reset(); wtToggle(other.id); const o = findPlayer(oid); G.teams[o.team].splice(G.teams[o.team].indexOf(o), 1); stepOne(); const a = alerts().find(m => /사라짐/.test(m.title)); const t = home().innerText; ok('W7', a && /리그 명단에 없음/.test(t) && G.watch.length === 1, '명단 이탈 표시'); }
    // W8 새 소문 알림
    { reset(); wtToggle(other.id); const r = ensureRumor(); r.push({ id: ++G.rumorId, y: G.year, day: 0, d: dateStr(), kind: 'trade', src: 'insider', rep: null, pid: other.id, s: 0, b: null, str: null, st: 'open', txt: '시험용 보도', hist: [{ txt: '시험용 보도 문구' }], asked: null, hid: {} }); wtScan(); wtScan();
      ok('W8', alerts().filter(m => /관련 보도/.test(m.title) && m.body.includes('시험용 보도 문구')).length === 1, '소문 알림 ' + JSON.stringify(alerts().map(m => [m.title, m.body]))); }
    // W9 저장·불러오기 왕복 + 옛 세이브(G.watch 없음) 렌더
    { reset(); wtToggle(other.id); const pk = await packSave({ slot: 0 }), U = await unpackSave(pk.str); const same = JSON.stringify(U.G.watch) === JSON.stringify(G.watch);
      reset(); delete G.watch; let err = ''; try { home(); } catch (e) { err = e.message; } ok('W9', same && !err, `왕복 동일 ${same}, 옛 세이브 ${err || '정상'}`); }
    // W10 숨은 값 비노출(추정 OVR·잠재·가치) + 읽기 전용 그리기
    { reset(); wtToggle(other.id); const a = JSON.stringify(G), r = RNG.s; const t = home().innerText; ok('W10', !/OVR\s*\d|잠재|가치/.test(t) && JSON.stringify(G) === a && RNG.s === r, '숨은 값 없음·그리기만으로 상태 불변'); }
    // W11 감시가 시뮬 결과를 바꾸지 않는다: 같은 시작에서 등록 유무와 상관없이 우리 팀 기록 동일
    { reset(); for (let i = 0; i < 6; i++) stepOne(); const a = JSON.stringify(G.S.rec); reset(); wtToggle(other.id); wtToggle(mine.id); for (let i = 0; i < 6; i++) stepOne(); ok('W11', JSON.stringify(G.S.rec) === a, '6경기 뒤 전 구단 기록 동일'); }
    return out;
  });
  const m = await b.newPage({ viewport: { width: 360, height: 800 } }); m.on('pageerror', e => errs.push(e.message));
  await m.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const M = await m.evaluate(() => { previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; for (const p of G.teams[(me() + 3) % 30].slice(0, 6)) wtToggle(p.id); UI.page = 'home'; render(); return { has: !!document.querySelector('.wt'), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  R.push(['W12', M.has && M.over <= 1, `360px 가로 넘침 ${M.over}px`]);
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
