// AI 바이아웃 시장 테스트(twoway.js boDay, 룰_트레이드FA §78-B): 마감 뒤~3월 1일(경기일 61)만 방출, 하위권 팀의 28세+ 베테랑, 남은 보장액 일부 포기 → 데드캡,
// 상위 12팀이 방출 이틀 뒤부터 최저 연봉 잔여 시즌으로 영입, 1차 에이프런 제한, 못 뽑힌 선수는 시즌 끝에 요구 연봉 초기화
// 실행: node NBA_GM/web/tests/buyout_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(8, 'real'); startGame(2, 8); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S.day >= 3) && n++ < 400) stepOne();
    const S = G.S; for (let t = 0; t < 30; t++) S.rec[t] = [20 + t, 30 - t];   // 승률: 팀 번호가 클수록 높다
    const before = {}; for (let t = 0; t < 30; t++) for (const p of G.teams[t]) before[p.id] = { t, age: p.age, years: p.years, sal: p.sal };
    const dead0 = {}; for (let t = 0; t < 30; t++) dead0[t] = deadList(t).length;
    const rel = [], sig = [], room = [];
    for (let d = 40; d <= 72; d++) { S.day = d; const ids = new Set(G.fa.map(p => p.id)); const on = {}; for (let t = 0; t < 30; t++) for (const p of G.teams[t]) on[p.id] = t;
      boDay(S);
      for (let t = 0; t < 30; t++) for (const p of G.teams[t]) if (on[p.id] == null && ids.has(p.id)) sig.push({ p, t, d });
      for (const p of G.fa) if (!ids.has(p.id) && on[p.id] != null) (p.buyout && p.buyout.y === G.year && p.buyout.from === on[p.id] ? rel : room).push({ p, t: on[p.id], d }); }
    const pct = t => S.rec[t][0] / (S.rec[t][0] + S.rec[t][1]), top = [...Array(30).keys()].filter(t => t !== G.user).sort((a, b) => pct(b) - pct(a)).slice(0, 12);
    ok('B1', rel.length > 0 && rel.every(x => x.d > DEADLINE_DAY && x.d <= 61), `방출 ${rel.length}명, 전부 마감 뒤 ~ 경기일 61 (${rel.map(x => x.d).join(',')})`);
    ok('B2', rel.every(x => x.t !== G.user && (pct(x.t) < .5 || plRebuilding(x.t)) && before[x.p.id].age >= 28 && before[x.p.id].years <= 2), '방출 팀은 하위권·리빌딩, 선수는 28세 이상·잔여 2년 이하 (우리 팀 제외)');
    const de = rel.map(x => deadList(x.t).slice(dead0[x.t]).find(e => e.pid === x.p.id && e.kind === 'buyout'));
    ok('B3', de.every((e, i) => e && e.orig > 0 && e.amts.reduce((a, b) => a + b, 0) < e.orig + 1e-6 && e.amts.reduce((a, b) => a + b, 0) >= e.orig * .6 - .01), `바이아웃 데드캡: 남은 보장액의 60~100% (${de.slice(0, 4).map(e => e ? (e.amts.reduce((a, b) => a + b, 0) / e.orig).toFixed(2) : '-').join(', ')})`);
    ok('B4', sig.length > 0 && sig.every(x => top.includes(x.t) && x.p.buyout && x.t !== x.p.buyout.from && x.d - x.p.boD >= 2 && x.p.years === 1 && Math.abs(x.p.sal - minHit(x.p, G.year, 1) * seasonFrac(Math.min(81, x.d + 1))) < 1e-9), `영입 ${sig.length}명: 승률 상위 12팀, 방출 이틀 뒤부터, 최저 연봉 잔여 시즌 일할`);
    ok('B4b', room.every(x => sig.some(y => y.t === x.t && y.d === x.d) && before[x.p.id] && isMinSal(Object.assign({}, x.p, { sal: before[x.p.id].sal }), G.year) && before[x.p.id].years <= 1), `자리 만들기 방출 ${room.length}명: 같은 날 바이아웃 선수를 영입한 팀의 만료 최저 연봉 선수만`);
    ok('B5', sig.every(x => !buyoutBlock(x.t, x.p)) && Object.values(G.teams).every(L => L.length <= 15), '1차 에이프런 영입 제한 위반 없음 · 로스터 15명 이하');
    const left = G.fa.filter(p => p.boD != null); S.day = 81; tdDay(S); ok('B6', left.every(p => p.sal === 0 && p.boD == null), `못 뽑힌 바이아웃 선수 ${left.length}명: 시즌 끝에 요구 연봉 초기화`);
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
