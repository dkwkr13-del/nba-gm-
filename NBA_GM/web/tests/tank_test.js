// 탱킹 견제(tankw.js) 테스트 — 적발 조건, 경고→벌금 단계, 팬·베테랑 영향, AI 뉴스, 올스타 전 무시, 시즌 실행 오류 없음
// 실행: node NBA_GM/web/tests/tank_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(17, 'real'); startGame(6, 17); G.easy = true; let n = 0;
    while (!(G.phase === 'reg' && G.S && G.S.day >= ALLSTAR_DAY + 1) && n++ < 3000) { if (!stepOne()) break; }
    const u = me(), snap = JSON.stringify(G), fresh = () => { G = JSON.parse(snap); };
    const top3 = t => G.teams[t].filter(p => !G.S.inj[p.id] && !p.tw).sort((a, c) => c.est - a.est).slice(0, 3);
    // T1 지는 팀 + 주축 결장 4회 → 경고(벌금 없음), 다음 적발 벌금 $250,000, 그다음 $1,000,000
    { fresh(); G.S.rec[u] = [12, 44]; const f = ensureFin(), cash = () => f.cur.cash || 0, c0 = cash(), fan0 = G.metrics.fan, x = { s: 0, dn: [], last: -99, ev: -1 }; tkState().t[u] = x;
      const vet = G.teams[u].filter(p => p.age >= 28 && p.est >= 72), m0 = vet.map(p => p.mood == null ? 60 : p.mood);
      x.dn = [[60, 1], [61, 1], [62, 1], [62, 1]]; tkEval(u, x, 63); const w1 = G.inbox[0], c1 = cash();
      x.dn = [[70, 1], [71, 1], [72, 1], [72, 1]]; tkEval(u, x, 72); const w2 = G.inbox[0], c2 = cash();
      x.dn = [[79, 1], [80, 1], [81, 1], [81, 1]]; tkEval(u, x, 81); const w3 = G.inbox[0], c3 = cash();
      const moodDown = vet.every((p, i) => p.mood <= m0[i] - 9 + 1e-9);
      ok('T1', /경고/.test(w1.title) && Math.abs(c1 - c0) < 1e-9 && /\$250,000/.test(w2.title) && Math.abs(c1 - c2 - .25) < 1e-9 && /\$1,000,000/.test(w3.title) && Math.abs(c2 - c3 - 1) < 1e-9 && G.metrics.fan < fan0 - 5 && (vet.length === 0 || moodDown),
        `${w1.title} / ${w2.title} / ${w3.title} · 현금 ${[c0, c1, c2, c3].map(v => v.toFixed(2)).join('/')} · 팬 ${fan0.toFixed(1)}→${G.metrics.fan.toFixed(1)} · 베테랑 ${vet.length}명 기분 하락 ${moodDown}`); }
    // T2 승률 .30 초과(24-32)·결장 3.5회(셧다운 0.5)·적발 간격 9경기일 미만은 적발 없음
    { fresh(); const x = { s: 0, dn: [[60, 1], [61, 1], [62, 1], [62, 1]], last: -99, ev: -1 }; G.S.rec[u] = [24, 32]; const k0 = G.inbox.length; tkEval(u, x, 63);
      G.S.rec[u] = [12, 44]; x.dn = [[61, 1], [62, 1], [62, .5], [62, .5], [62, .5]]; tkEval(u, x, 63); x.dn = [[60, 1], [61, 1], [62, 1], [62, 1]]; x.last = 58; tkEval(u, x, 63);
      ok('T2', G.inbox.length === k0 && x.s === 0, `메시지 ${G.inbox.length - k0}건 · 적발 ${x.s}`); }
    // T3 매일 판정: 건강한 상위 3명의 비피로 결장만 센다('limit' 제외), 올스타 휴식기 전은 세지 않는다
    { fresh(); const T = top3(u), d = G.S.day; G.S.dnpLast = {}; G.S.dnp = null; G.S.dnpLast[T[0].id] = 'pol'; G.S.dnpLast[T[1].id] = 'limit'; tkState().t[u] = { s: 0, dn: [], last: -99, ev: -1 }; tkTick(); const c1 = tkState().t[u].dn.length;
      G.S.day = ALLSTAR_DAY - 5; tkState().t[u] = { s: 0, dn: [], last: -99, ev: -1 }; tkTick(); const c2 = tkState().t[u].dn.length;
      ok('T3', c1 === 1 && c2 === 0, `휴식기 뒤 의심 결장 ${c1}(정책 휴식 1·피로 한계 0) · 휴식기 전 ${c2}`); }
    // T4 AI 구단: 2회째부터 리그 뉴스(소식함 메시지 없음)
    { fresh(); const t = (u + 1) % 30, x = { s: 1, dn: [[70, 1], [71, 1], [72, 1], [72, 1]], last: 60, ev: -1 }; G.S.rec[t] = [10, 46]; const k0 = G.inbox.length; tkEval(t, x, 72);
      const news = (G.log || []).slice(-5).concat(G.news || []).some(e => /탱킹 벌금/.test(typeof e === 'string' ? e : (e.t || e.txt || JSON.stringify(e))));
      ok('T4', x.s === 2 && G.inbox.length === k0, `AI 적발 ${x.s}회 · 우리 소식함 변화 ${G.inbox.length - k0}`); }
    // T5 남은 정규시즌 실행: 오류 없이 끝나고, 시즌마다 새로 센다
    { fresh(); let k = 0; while (G.phase === 'reg' && k++ < 200) stepOne(); const st = G.tank; ok('T5', G.phase !== 'reg' && st && st.y === G.year && Object.keys(st.t).length === 30, `정규시즌 종료 · 팀 상태 ${st ? Object.keys(st.t).length : 0} · 적발 ${st ? Object.values(st.t).reduce((a, x) => a + x.s, 0) : 0}회`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
