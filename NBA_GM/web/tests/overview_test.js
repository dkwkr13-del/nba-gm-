// 선수단 한눈에 보기(overview.js) 테스트
// 실행: node NBA_GM/web/tests/overview_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 25) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; }, u = me();
    const draw = () => { UI.page = 'roster'; UI.tab.roster = 'glance'; render(); return document.querySelector('.ov'); }, txt = () => draw().innerText.replace(/\s+/g, ' ');
    // V0 카드·칩이 실제 상태와 일치
    { reset(); const c = draw(), R2 = G.teams[u], t = txt(); const avg = (R2.reduce((a, p) => a + p.age, 0) / R2.length).toFixed(1);
      ok('V0', c && t.includes(`${R2.length}명`) && t.includes(`평균 ${avg}세`) && t.includes(mon(payroll(u))), `${R2.length}명·평균 ${avg}세·페이롤 ${mon(payroll(u))}`); }
    // V1 계약 보드: 행 수=로스터, 막대 칸 수=min(5,남은 계약), 합계가 계산과 일치
    { reset(); draw(); const rows = [...document.querySelectorAll('.ov-board .ov-row')].filter(r => !r.classList.contains('ov-head') && !r.classList.contains('ov-foot')), R2 = G.teams[u].slice().sort((a, b) => b.est - a.est);
      const okRows = rows.length === R2.length && rows.every((r, i) => r.querySelectorAll('.ov-s').length === Math.max(0, Math.min(5, R2[i].years)));
      const foot = [...document.querySelectorAll('.ov-foot .ov-cells span')].map(s => s.innerText), want = Array.from({ length: 5 }, (_, k) => { const s = R2.filter(p => p.years > k).reduce((a, p) => a + p.sal, 0); return s > 0 ? mon(s) : '—'; });
      ok('V1', okRows && JSON.stringify(foot) === JSON.stringify(want), `행 ${rows.length}, 합계 ${foot.join(' / ')}`); }
    // V2 포지션 합 = 인원, 나이 구성 합 = 인원
    { reset(); draw(); const nums = [...document.querySelectorAll('.ov .ovb b')].map(x => +x.innerText), pos = nums.slice(0, 3).reduce((a, x) => a + x, 0), age = nums.slice(3).reduce((a, x) => a + x, 0);
      ok('V2', pos === G.teams[u].length && age === G.teams[u].length, `포지션 합 ${pos}, 나이 합 ${age}`); }
    // V3 부상·팀 옵션 표시, 해소되면 사라진다
    { reset(); const S = G.S; for (const q of G.teams[u]) delete S.inj[q.id];   /* 스냅숏 시점의 실제 부상자를 비우고 시험 부상만 둔다 */
      const R2 = G.teams[u].slice().sort((a, b) => b.est - a.est), p = R2[2]; S.inj[p.id] = { g: 7, txt: '무릎 염좌', g0: 7 }; p.years = 3; p.opt = [[G.year + 2, 'TO']]; const t = txt(), segs = [...document.querySelectorAll('.ov-board .ov-row')].filter(r => !r.classList.contains('ov-head') && !r.classList.contains('ov-foot'))[2].querySelectorAll('.ov-s');
      ok('V3', t.includes('부상 1명') && t.includes('무릎 염좌') && segs.length === 3 && segs[2].classList.contains('to') && !segs[1].classList.contains('to'), `옵션 해 빗금 ${segs[2].classList.contains('to')}`);
      delete S.inj[p.id]; ok('V3b', !txt().includes('무릎 염좌'), '회복하면 사라짐'); }
    // V4 숨은 값 비노출: 실제 OVR·잠재·추정 OVR 문자열 없음
    { reset(); const p = G.teams[u].slice().sort((a, b) => b.est - a.est)[0], t = txt(); ok('V4', !/OVR\s*\d|잠재/i.test(t) && !!p, 'OVR·잠재 미표시'); }
    // V5 읽기 전용
    { reset(); const a = JSON.stringify(G), r = RNG.s; for (let i = 0; i < 3; i++) draw(); ok('V5', JSON.stringify(G) === a && RNG.s === r, '그리기만으로 상태 변화 없음'); }
    // V6 선수 클릭 → 선수 카드
    { reset(); draw(); document.querySelector('.ov-nm[data-a]').click(); await new Promise(r => setTimeout(r, 30)); ok('V6', UI.modal && UI.modal.t === 'player', '이름 클릭 → 선수 카드'); UI.modal = null; }
    // V7 오프시즌에도 그려진다(재계약 대기 중 로스터)
    { reset(); G.phase = 'off'; const c = draw(); ok('V7', !!c && /선수단 한눈에/.test(c.innerText), '오프시즌 표시'); G.phase = 'reg'; }
    return out;
  });
  const m = await b.newPage({ viewport: { width: 360, height: 800 } }); m.on('pageerror', e => errs.push(e.message));
  await m.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const M = await m.evaluate(() => { previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); UI.page = 'roster'; UI.tab.roster = 'glance'; render(); return { has: !!document.querySelector('.ov'), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  R.push(['V8', M.has && M.over <= 1, `360px 가로 넘침 ${M.over}px`]);
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
