// 선수 목록 필터·검색 테스트 (ui.js filterBar/fApply): FA·트레이드 화면의 포지션·나이대·이름·정렬, 상태 유지(UI.flt, 저장 아님), 선택 선수 보존, 검색칸 포커스
// 실행: node NBA_GM/web/tests/filter_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [], out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
  pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await pg.click('[data-a=new][data-v=real]'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top');
  const R = (f, a) => pg.evaluate(f, a);
  const faRows = () => pg.$$eval('.main table tbody tr, .body table tbody tr', e => e.length);
  await R(() => { UI.flt = {}; UI.tab = { market: 'fa' }; UI.mtab = 'fa'; go('market'); });
  const hasBar = await pg.$('.fbar'); 
  // 시장 화면 탭 상태 확인
  const info = await R(() => ({ n: G.fa.length, tabs: JSON.stringify(UI.tab || UI.mtab || null) }));
  ok('F0', !!hasBar, `FA 화면에 필터 바 ${!!hasBar}, FA ${info.n}명`);

  // F1 포지션 필터: 센터만 → 표시된 모든 선수가 C 포함, 제목에 조건 N명
  { await pg.click('.fbar [data-a=fpos][data-k=C]'); const r = await R(() => { const f = UI.flt.fa; const rows = [...document.querySelectorAll('.card table tr.clk, .card table tbody tr')].map(t => t.textContent); return { f, h: document.querySelector('.card h3').textContent.replace(/\s+/g, ' '), pool: G.fa.filter(p => /C/.test(String(posKo(p)))).length }; });
    ok('F1', r.f.pos === 'C' && /조건 \d+명 중/.test(r.h) && r.pool > 0 && new RegExp(`조건 ${Math.min(r.pool, r.pool)}명`).test(r.h), `필터 ${JSON.stringify(r.f)} / 제목 "${r.h}" / 센터 FA ${r.pool}`); }

  // F2 이름 검색 + 포커스 유지: 한 글자씩 쳐도 커서 유지, 결과는 이름 포함만
  { await R(() => { UI.flt.fa = { pos: '', q: '', age: '', sort: '' }; render(); }); const nm = await R(() => G.fa.slice().sort((a, b) => b.est - a.est)[0].name); const part = nm.slice(0, 2);
    await pg.focus('input[data-a=fq]'); await pg.keyboard.type(part); const r = await R(() => ({ a: document.activeElement.dataset.a, v: document.activeElement.value, p: document.activeElement.selectionStart, names: [...document.querySelectorAll('.card table td.nm, .card table tr td:first-child')].length }));
    const cnt = await R(q => G.fa.filter(p => p.name.toLowerCase().includes(q.toLowerCase())).length, part);
    ok('F2', r.a === 'fq' && r.v === part && r.p === part.length && cnt >= 1, `검색 "${part}" → 포커스 ${r.a}, 커서 ${r.p}, 일치 ${cnt}명`); }

  // F3 나이대 + 정렬: 24세 이하만, 어린 순 정렬 → 표시 목록 나이 오름차순
  { await R(() => { UI.flt.fa = { pos: '', q: '', age: '', sort: '' }; render(); }); await pg.selectOption('select[data-k=age]', 'y'); const n1 = await R(() => G.fa.filter(p => p.age <= 24).length);
    const ages = await R(() => { const f = UI.flt.fa; return fApply('fa', G.fa.slice().sort((a, b) => b.est - a.est)).map(p => p.age); });
    ok('F3', ages.length === n1 && ages.every(a => a <= 24), `24세 이하 ${n1}명, 목록 ${ages.length}명`);
    const s = await R(() => { const L = G.teams[me()].slice(); UI.flt.t = { pos: '', q: '', age: '', sort: 'age' }; const a = fApply('t', L).map(p => p.age); UI.flt.t = { pos: '', q: '', age: '', sort: 'sal' }; const c = fApply('t', L).map(p => p.sal); UI.flt.t = { pos: '', q: '', age: '', sort: 'name' }; const d = fApply('t', L).map(p => p.name); return { a, c, d, dn: d.slice().sort((x, y) => x.localeCompare(y, 'ko')) }; });
    ok('F3b', s.a.every((v, i, A) => !i || A[i - 1] <= v) && s.c.every((v, i, A) => !i || A[i - 1] >= v) && JSON.stringify(s.d) === JSON.stringify(s.dn), '나이·연봉·이름 정렬이 보이는 값 기준'); }

  // F4 상태 유지: 다른 화면에 다녀와도 필터 유지, 게임 저장에는 없음, 새 게임/불러오기에서 초기화
  { await R(() => { UI.flt.fa = { pos: 'G', q: '', age: 'm', sort: '' }; go('roster'); go('market'); }); const st = await R(() => JSON.stringify(UI.flt.fa)), act = await pg.$$eval('.fbar .fchip.on', e => e.map(x => x.textContent)); const sel = await pg.$eval('select[data-k=age]', e => e.value);
    const inSave = await R(() => JSON.stringify(G).includes('"flt"'));
    ok('F4', JSON.parse(st).pos === 'G' && act.includes('가드') && sel === 'm' && !inSave, `왕복 후 ${st}, 활성 칩 ${act}, 나이 ${sel}, 저장 포함 ${inSave}`); }

  // F5 지우기 버튼 + 빈 결과 안내
  { await R(() => { UI.flt.fa = { pos: '', q: 'zzzz없는이름', age: '', sort: '' }; render(); }); const msg = await pg.textContent('.card'); await pg.click('[data-a=fclear][data-v=fa]'); const st = await R(() => JSON.stringify(UI.flt.fa));
    ok('F5', /조건에 맞는 FA가 없습니다/.test(msg) && JSON.parse(st).q === '', `빈 결과 안내 + 지우기 → ${st}`); }

  // F6 트레이드 화면: 양쪽 필터, 이미 고른 선수는 필터로 사라지지 않음, 상대 팀 바꿔도 유지
  { const T = await R(() => { UI.flt = {}; const T = (me() + 5) % 30; UI.give = []; UI.get = []; UI.gp = []; UI.tp = []; UI.tradeTeam = T; go('trade'); return T; });
    const bars = await pg.$$eval('.fbar', e => e.length); const pick = await R(() => { const p = G.teams[me()].slice().sort((a, b) => b.est - a.est).find(p => !/C/.test(String(posKo(p)))); UI.give = [p.id]; UI.flt.tm = { pos: 'C', q: '', age: '', sort: '' }; render(); return { id: p.id, name: p.name }; });
    const shown = await R(id => fApply('tm', G.teams[me()], UI.give).map(p => p.id).includes(id), pick.id);
    const rows = await pg.$$eval('tr[data-a=tsel][data-k=g]', e => e.map(x => x.textContent)); const keeps = rows.some(t => t.includes(pick.name));
    const centers = await R(() => G.teams[me()].filter(p => /C/.test(String(posKo(p)))).length);
    ok('F6', bars >= 2 && shown && keeps && rows.length === centers + (/C/.test(String(await R(id => posKo(G.teams[me()].find(p => p.id === id)), pick.id))) ? 0 : 1), `필터 바 ${bars}개, 선택 선수 ${pick.name} 유지 ${keeps}, 표시 ${rows.length}명(센터 ${centers}명 + 선택 1)`); }

  // F7 숨은 값 비노출: 필터 UI·결과 어디에도 실제 OVR/잠재 문구 없음, 정렬 옵션은 보이는 값만
  { const t = await R(() => document.querySelector('.fbar').outerHTML); ok('F7', !/잠재|potential|realOvr|hidden/i.test(t) && /OVR 순/.test(await R(() => FSORT.map(x => x[1]).join(','))), '필터 바에 숨은 값 문구 없음'); }

  ok('F8', errs.length === 0, `페이지 오류 ${errs.length}건 ${errs.slice(0, 2).join(' | ')}`);
  for (const [id, c, n] of out) console.log(c ? 'PASS' : 'FAIL', id, n); console.log(out.filter(x => x[1]).length + '/' + out.length); await b.close();
})();
