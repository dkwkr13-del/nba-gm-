// 동적 라이벌 테스트(engine.js rivSeries·rivSeason·rivPreGame·rivPoStart, 룰_내러티브이벤트 §50)
// 실행: node NBA_GM/web/tests/rivalry_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(5, 'real'); startGame(0, 5); G.easy = true; G.riv = {}; const Y = G.year, A = ABBR.indexOf('OKC'), B = ABBR.indexOf('DEN'), C = ABBR.indexOf('BOS'), D = ABBR.indexOf('NYK');
    const s0 = RNG.s; G.year = Y - 1; rivSeries({ a: A, b: B, round: 1, w: A, x: 4, y: 3 }); G.year = Y; rivSeries({ a: B, b: A, round: 2, w: A, x: 4, y: 1 });
    const r = rivOf(A, B); ok('R1', r && Math.abs(r.h - (2 + 1 + 0 + 0) - (2 + 0 + 1 + 2)) < 1e-9 && rivLv(r) === '뜨거운 라이벌' && r.po.length === 2 && rivOf(B, A) === r && RNG.s === s0,
      `7차전(2+1) 뒤 이듬해 컨퍼런스 결승 재대결(2+1+2) → 열기 ${r && r.h} · ${rivLv(r)} · 난수 소비 없음`);
    const n0 = G.inbox ? G.inbox.length : 0; rivSeries({ a: C, b: D, round: 0, w: D, x: 4, y: 2 }); ok('R2', rivLv(rivOf(C, D)) === null && rivOf(C, D).h === 2, `1라운드 6차전 한 번은 라이벌 아님(열기 ${rivOf(C, D).h})`);
    G.wins = {}; for (let t = 0; t < 30; t++) G.wins[t] = 40; G.wins[C] = 55; G.wins[D] = 53; rivSeason();
    ok('R3', Math.abs(rivOf(C, D).h - (2 + 1) * .75) < 1e-9 && Math.abs(rivOf(A, B).h - 8 * .75) < 1e-9, `디비전 48승+·3경기 차 이내 +1, 오프시즌마다 ×0.75 (BOS–NYK ${rivOf(C, D).h}, OKC–DEN ${rivOf(A, B).h})`);
    G.wins = null; for (let i = 0; i < 6; i++) rivSeason(); ok('R4', !rivOf(C, D) && rivOf(A, B) && rivOf(A, B).h < 1.2, '해마다 식어 열기 0.5 미만이면 사라짐');
    G.riv = {}; for (const y of [Y - 2, Y - 1, Y]) { G.year = y; rivSeries({ a: A, b: B, round: 3, w: y === Y - 1 ? B : A, x: 4, y: 3 }); } G.year = Y;
    ok('R5', rivLv(rivOf(A, B)) === '역사적 라이벌' && rivOf(A, B).po.filter(z => z[2] === A).length === 2, `3년 연속 파이널 7차전 → ${rivLv(rivOf(A, B))} (열기 ${rivOf(A, B).h})`);
    const S = { }; const say0 = window.say; const msgs = []; window.say = (m, k) => msgs.push([m, k]);
    try { rivPreGame(S, A, B); rivPreGame(S, B, A); rivPoStart(A, B, 1); const C2 = ABBR.indexOf('MIA'), D2 = ABBR.indexOf('ORL'); rivPreGame(S, C2, D2); } finally { window.say = say0; }
    ok('R6', msgs.length === 2 && /라이벌전/.test(msgs[0][0]) && /4번째 플레이오프 맞대결/.test(msgs[1][0]) && /OKC 2승 1패/.test(msgs[1][0]), `시즌 첫 맞대결에만 라이벌전 소식, PO 시작 소식: ${msgs.map(m => m[0]).join(' / ')}`);
    const html = teamModal(A); ok('R7', /라이벌/.test(html) && /DEN/.test(html) && /역사적 라이벌/.test(html), '구단 화면 개요에 라이벌·PO 맞대결 전적 표시');
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
