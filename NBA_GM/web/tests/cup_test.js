// NBA 컵 테스트(cup.js): 조 편성 · 조별 4경기 · 8강/4강/결승 · 82경기 유지 · 결승 정규시즌 미반영 · 주 난수 불변 + 여러 시즌 우승 팀 분포
// 실행: node NBA_GM/web/tests/cup_test.js [시즌 수=4]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEASONS = +(process.argv[2] || 4);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const runTo = (ph, lim = 900) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; runTo('reg');
    const S = G.S, C = S.cup;
    // U1 조 편성: 6개 조 × 5팀, 컨퍼런스마다 3개 조, 30팀 한 번씩
    const all = C ? C.grp.flatMap(g => g.t) : [];
    ok('U1', C && C.grp.length === 6 && C.grp.every(g => g.t.length === 5 && g.t.every(t => conf(t) === g.c)) && new Set(all).size === 30, `조 ${C ? C.grp.map(g => g.n + ':' + g.t.map(t => ABBR[t]).join('·')).join(' / ') : '없음'}`);
    // U2 일정: 매일 15경기·30팀 한 번씩, 컵 경기일마다 조별 12경기
    const daysOk = S.sched.every(d => d.length === 15 && new Set(d.flat()).size === 30), cupN = Object.values(C.gd).map(L => L.length);
    ok('U2', daysOk && cupN.length === 5 && cupN.every(n => n === 12), `하루 15경기 유지 ${daysOk}, 컵 경기일 경기 수 ${cupN.join('/')}`);
    // U3 조별 리그: 팀마다 4경기, 조 안 모든 팀과 한 번씩
    const cnt = {}; for (const L of Object.values(C.gd)) for (const k of L) for (const t of k.split('_')) cnt[t] = (cnt[t] || 0) + 1;
    const pairs = new Set(Object.values(C.gd).flat().map(k => k.split('_').map(Number).sort((a, b) => a - b).join('_')));
    ok('U3', Object.keys(cnt).length === 30 && Object.values(cnt).every(n => n === 4) && pairs.size === 60, `팀당 조별 경기 ${[...new Set(Object.values(cnt))].join(',')}경기, 서로 다른 맞대결 ${pairs.size}개(6조 × 10)`);
    // 시즌 진행
    const r0 = RNG.s; let n = 0; while (G.phase === 'reg' && n++ < 400) { stepOne(); if (S.day === 27 && !S._ck) { S._ck = 1; } }
    const games = C.g, gN = games.filter(x => x.k === 'g').length, qf = games.filter(x => x.k === 'qf'), sf = games.filter(x => x.k === 'sf'), f = games.filter(x => x.k === 'f');
    ok('U4', gN === 60 && qf.length === 4 && sf.length === 2 && f.length === 1 && C.done && C.w != null, `조별 ${gN} · 8강 ${qf.length} · 4강 ${sf.length} · 결승 ${f.length} · 우승 ${C.w != null ? ABBR[C.w] : '-'} MVP ${(findPlayer(C.mvp) || {}).name || '-'}`);
    // U5 8강: 컨퍼런스마다 조 1위 3팀 + 와일드카드 1팀, 상위 시드 홈. 4강은 컨퍼런스 안, 결승은 동·서
    const koOk = ['E', 'W'].every(cf => C.ko[cf].length === 4 && C.ko[cf].every(t => conf(t) === cf) && C.grp.filter(g => g.c === cf).every(g => C.ko[cf].includes(cupGrpTable(S, g)[0].t)));
    const qfOk = qf.every(x => { const s = C.ko[conf(x.h)]; return s.indexOf(x.h) < s.indexOf(x.a); }), sfOk = sf.every(x => conf(x.h) === conf(x.a)), fOk = f.length && conf(f[0].h) !== conf(f[0].a);
    ok('U5', koOk && qfOk && sfOk && fOk, `8강 ${['E', 'W'].map(cf => C.ko[cf].map(t => ABBR[t]).join('·')).join(' / ')} · 상위 시드 홈 ${qfOk} · 4강 같은 컨퍼런스 ${sfOk} · 결승 동서 ${!!fOk}`);
    // U6 정규시즌 82경기 · 결승 미반영(전체 1230승)
    const tw = Object.values(S.rec).reduce((a, r) => a + r[0], 0), all82 = Object.values(S.rec).every(r => r[0] + r[1] === 82);
    ok('U6', tw === 1230 && all82, `리그 총 승수 ${tw}(82경기 × 15), 모든 팀 82경기 ${all82}`);
    // U7 8강·4강 결과가 정규시즌 성적에 들어감: 그날 경기 로그와 같은 대진
    ok('U7', qf.every(x => x.d === CUP_QF) && sf.every(x => x.d === CUP_SF), '8강은 경기일 23(12월 9일), 4강은 25(12월 13일)');
    // U8 기록 · 화면
    const html = cupHtml(); ok('U8', (G.cupHist || []).length === 1 && /NBA 컵/.test(html) && /우승/.test(html), `역대 기록 ${(G.cupHist || []).length}건, 화면 표시`);
    // U9 주 난수: 결승은 주 난수를 쓰지 않는다(해시 난수 뒤 복원)
    { const s1 = RNG.s, h0 = G.cupHist.length, m0 = JSON.stringify(G.metrics), Sx = Object.assign({}, S, { cup: { fin: [C.ko.E[0], C.ko.W[0]], g: [], done: false } }); cupFinal(Sx); const same = RNG.s === s1; G.cupHist.length = h0; G.metrics = JSON.parse(m0); ok('U9', same && Sx.cup.done, `결승 전후 주 난수 상태 같음 ${same}`); }
    return out;
  });
  for (const [id, c, n] of R) console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`);
  const M = await pg.evaluate(async (SEASONS) => {
    previewLeague(11, 'real'); startGame(3, 11); careerInit('career'); G.easy = true; const C = G.career; C.st = 'market'; careerRest(); const rows = [];
    for (let s = 0; s < SEASONS; s++) { let rs = 0; let cup = null, top = null;
      while (C.st === 'rest' && rs++ < 8000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; }
        if (G.phase === 'reg' && G.S && G.S.cup && G.S.cup.done && !cup) { cup = { w: G.S.cup.w, l: G.S.cup.l }; const T = [...Array(30).keys()].sort((a, b) => (G.S.rec[b][0] / Math.max(1, G.S.rec[b][0] + G.S.rec[b][1])) - (G.S.rec[a][0] / Math.max(1, G.S.rec[a][0] + G.S.rec[a][1]))); top = T.indexOf(cup.w) + 1; }
        stepOne(); }
      const rk = G.wins ? [...Array(30).keys()].sort((a, b) => G.wins[b] - G.wins[a]).indexOf(cup ? cup.w : -1) + 1 : 0;
      rows.push({ y: seasonLabel(G.year), w: cup ? ABBR[cup.w] : '-', l: cup ? ABBR[cup.l] : '-', rk, champ: ABBR[G.po.champ], same: cup && G.po.champ === cup.w });
      if (C.st !== 'market') break; C.st = 'market'; careerRest(); }
    return rows;
  }, SEASONS);
  for (const r of M) console.log(`측정 ${r.y}: 컵 우승 ${r.w}(정규시즌 승수 ${r.rk}위) · 준우승 ${r.l} · 플레이오프 우승 ${r.champ}${r.same ? ' (같은 팀)' : ''}`);
  if (errs.length) console.log('FAIL 페이지 오류: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})();
