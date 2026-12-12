// 하드십 예외 테스트(engine.js hsTick, 룰_CBA재정 §4): 4명 이상 장기 결장 + 뛸 선수 8명 미만 → (결장자 − 3)명까지 임시 영입, 복귀하면 방출
// 실행: node NBA_GM/web/tests/hardship_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(8, 'real'); startGame(2, 8); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S.day >= 5) && n++ < 400) stepOne();
    const S = G.S, t = 11, Rr = G.teams[t], hurt = k => { for (const p of Rr.filter(p => !S.inj[p.id] && !p.hship).slice(0, k)) S.inj[p.id] = { g: 20, txt: '테스트', g0: 20, d: S.day }; };
    const avail = () => Rr.filter(p => !S.inj[p.id]).length + (typeof twActive === 'function' ? twActive(S, t, Rr.filter(p => !S.inj[p.id]).length).length : 0);
    for (const id of Object.keys(S.inj)) if (Rr.some(p => p.id === +id)) delete S.inj[id];
    const n0 = Rr.length; hurt(3); hsTick(S); ok('H1', Rr.filter(p => p.hship).length === 0, `결장 3명: 하드십 없음 (로스터 ${Rr.length}/${n0})`);
    hurt(Math.max(0, n0 - 3 - 3)); const q = Rr.filter(p => S.inj[p.id]).length, a0 = avail(); hsTick(S); const hs = Rr.filter(p => p.hship), need = Math.max(0, 8 - a0);
    ok('H2', hs.length === Math.min(q - 3, need) && avail() >= Math.min(8, a0 + q - 3), `결장 ${q}명·가용 ${a0}명 → 하드십 ${hs.length}명 영입(허용 ${q - 3}, 8명까지 ${need}) · 가용 ${avail()}명`);
    const k = p => minHit(p, G.year, 1); ok('H3', hs.length > 0 && hs.every(p => p.years === 1 && p.sal < k(p) && p.sal > k(p) * .5 && p.pro && Math.abs(p.sal - k(p) * p.pro.f) < 1e-9 && p.team === t), `임시 계약: 1년·일할 최저 연봉(경력별) (${hs.map(p => p.sal.toFixed(2)).join(', ')})`);
    hsTick(S); ok('H4', Rr.filter(p => p.hship).length === hs.length, '같은 날 다시 불러도 추가 영입 없음');
    for (const id of Object.keys(S.inj)) if (Rr.some(p => p.id === +id)) delete S.inj[id]; hsTick(S);
    ok('H5', Rr.filter(p => p.hship).length === 0 && hs.every(p => p.team === null && G.fa.includes(p)), `부상자 복귀 → 하드십 선수 ${hs.length}명 방출, 로스터 ${Rr.length}명`);
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
