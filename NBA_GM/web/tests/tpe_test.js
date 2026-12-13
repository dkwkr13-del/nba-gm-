// 트레이드 예외(TPE) 테스트 (cba.js tpe* · trade_talk.js tradeLegal · market.js execTradeAB)
// 실행: node NBA_GM/web/tests/tpe_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(2, 31); G.easy = true; const u = me(); let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne(); while (G.S.day < 5) stepOne(); G.easy = false;
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; G.tpe = []; G.ob = G.ob || {}; G.ob.pay = 9999; };
    const k = price(G.year), cap = P.CAP * k, ts = () => Object.keys(G.teams).map(Number).filter(t => t !== u);
    const pk2 = t => G.picks.filter(x => x.own === t && x.rd === 2).map(x => x.id).slice(0, 1);
    // 캡 위 팀 A가 중간 연봉 선수 X를 캡 공간 있는 팀 B에 2라운드 지명권만 받고 보낸다
    const setup = () => { const B = ts().sort((x, y) => payroll(x) - payroll(y))[0]; const A = ts().filter(t => t !== B && payroll(t) > cap + 5 && payroll(t) < P.AP1 * k - 10 && G.teams[t].length >= 13 && pk2(B).length)[0];
      const X = G.teams[A].filter(p => p.sal > 5 * k && p.sal < Math.max(6 * k, cap - payroll(B) - 1) && !p.td && !p.tw && !tradeBlockFA(p)).sort((x, y) => y.sal - x.sal)[0]; if (G.teams[B].length >= 15) G.teams[B].pop(); return { A, B, X }; };
    // T1 생성: 보낸 선수 연봉만큼, 1년 뒤 같은 날 만료
    { fresh(); const { A, B, X } = setup(), s0 = X.sal, r = execTradeAB(A, B, [X.id], [], [], pk2(B), 'ai'), x = tpeList(A)[0];   /* 키커가 있으면 받은 팀 연봉만 오른다: 보낸 팀 TPE는 트레이드 전 연봉 */
      const yr = x ? Math.round(x.exp - dOrd()) : 0;
      ok('T1', r.ok && x && Math.abs(x.amt - s0) < 1e-9 && x.left === x.amt && x.y === G.year && yr >= 365 && yr <= 366 && !tpeList(B).length, `${ABBR[A]} ${X.name}(${fmt(s0)}${X.sal > s0 + 1e-9 ? ', 키커로 받은 팀 ' + fmt(X.sal) : ''}) → ${ABBR[B]} 지명권 → TPE ${x ? fmt(x.amt) : '없음'} · ${yr}일 뒤 만료 · 받은 팀 TPE ${tpeList(B).length}`); }
    // T2 연봉을 덜 받은 경우: 가장 큰 연봉 − 받은 연봉 (예: $20M 보내고 $12M 받으면 $8M)
    { fresh(); let A, X, C, Y, lg = { ok: false, msg: '조합 없음' };
      for (const a of ts().filter(t => payroll(t) > cap + 10 && payroll(t) < P.AP1 * k - 10)) { const xs = G.teams[a].filter(p => p.sal > 8 * k && !p.td && !p.tw && !tradeBlockFA(p)).sort((x, y) => y.sal - x.sal);
        for (const x of xs) for (const c of ts().filter(t => t !== a && G.teams[t].length < 15)) { for (const y of G.teams[c].filter(p => p.sal > 2 * k && p.sal < x.sal * .7 && !p.td && !p.tw && !tradeBlockFA(p))) { const r = tradeLegal(a, [x.id], c, [y.id]); if (r.ok && payroll(a) - x.sal + y.sal > cap) { A = a; X = x; C = c; Y = y; lg = r; break; } } if (A != null) break; }
        if (A != null) break; }
      let x = null; if (lg.ok) { execTradeAB(A, C, [X.id], [Y.id], [], [], 'ai'); x = tpeList(A)[0]; }
      ok('T2', lg.ok && x && Math.abs(x.amt - (X.sal - Y.sal)) < 1e-9, lg.ok ? `${ABBR[A]} ${fmt(X.sal)} 보내고 ${fmt(Y.sal)} 받음 → TPE ${x ? fmt(x.amt) : '없음'}` : lg.msg); }
    // T3 사용·부분 사용·합산 불가: 받는 연봉이 남은 금액(+$0.25M) 안이면 지명권만 주고 흡수, 남은 금액 유지 · 넘으면 매칭 위반
    { fresh(); const { A, B, X } = setup(); execTradeAB(A, B, [X.id], [], [], pk2(B), 'ai'); const x = tpeList(A)[0], C = ts().filter(t => t !== A && t !== B && payroll(t) > cap)[0];
      const fit = G.teams[C].filter(p => p.sal > 1.5 * k && p.sal < x.left * .7 && !p.td && !p.tw && !tradeBlockFA(p)).sort((p, q) => q.sal - p.sal)[0], big = G.teams[C].filter(p => p.sal > x.left + .3 * k && p.sal < x.left * 2.2 && !p.td && !p.tw && !tradeBlockFA(p))[0];
      const kA = G.picks.filter(z => z.own === A && z.rd === 2).map(z => z.id).slice(0, 1), lg = tradeLegal(A, [], C, [fit.id], kA, []), use = lg.ok && lg.tpeU === x.id; const l0 = x.left, bad = big ? tradeLegal(A, [], C, [big.id], kA, []) : { ok: false, msg: '대상 없음' }; if (use) execTradeAB(A, C, [], [fit.id], kA, [], 'ai');
      ok('T3', use && Math.abs(x.left - (l0 - fit.sal)) < 1e-9 && fit.team === A && !bad.ok && /매칭/.test(bad.msg), `TPE ${fmt(l0)}로 ${fit.name} ${fmt(fit.sal)} 흡수 → 남은 ${fmt(x.left)} · ${big ? fmt(big.sal) : '-'} 흡수 시도: ${bad.msg}`); }
    // T4 만료 · 지난 리그 해 TPE는 거래 뒤 1차 에이프런 위면 못 씀 · S&T TPE는 2차 위면 못 씀
    { fresh(); const { A, B, X } = setup(); execTradeAB(A, B, [X.id], [], [], pk2(B), 'ai'); const x = tpeList(A)[0];
      const a1 = tpeUsable(x, P.AP1 * k + 1); x.y = G.year - 1; const a2 = tpeUsable(x, P.AP1 * k + 1), a3 = tpeUsable(x, P.AP1 * k - 1); x.y = G.year; x.snt = true; const a4 = tpeUsable(x, P.AP2 * k + 1), a5 = tpeUsable(x, P.AP2 * k - 1);
      x.snt = false; x.exp = dOrd() - 1; const gone = !tpeList(A).length;
      ok('T4', a1 && !a2 && a3 && !a4 && a5 && gone, `올해 TPE 1차 위 ${a1} · 지난해 TPE 1차 위 ${a2}/아래 ${a3} · S&T TPE 2차 위 ${a4}/아래 ${a5} · 1년 지나면 사라짐 ${gone}`); }
    // T5 거래 전 캡 아래 팀은 만들지 못함 · 우리 TPE는 캡 공간 계산에 잡히고 포기하면 풀림
    { fresh(); const B = ts().sort((x, y) => payroll(x) - payroll(y))[0], C = ts().filter(t => t !== B && payroll(t) < cap - 20)[0] ?? ts().sort((x, y) => payroll(x) - payroll(y))[1];
      const pre = payroll(B), Z = G.teams[B].filter(p => p.sal > 2 * k && !p.td && !p.tw && !tradeBlockFA(p))[0], none = pre <= cap ? (execTradeAB(B, C, [Z.id], [], [], pk2(C), 'ai'), !tpeList(B).length) : null;
      const h0 = capHolds(); G.tpe.push({ id: 999, t: u, amt: 7 * k, left: 7 * k, y: G.year, d: dateStr(), exp: dOrd() + 300, from: '테스트', snt: false }); const h1 = capHolds(), rr = tpeRenounce(999), h2 = capHolds();
      ok('T5', none !== false && Math.abs(h1 - h0 - 7 * k) < 1e-9 && rr.ok && Math.abs(h2 - h0) < 1e-9, `캡 아래(${fmt(pre)}) 팀 거래 뒤 TPE 없음 ${none} · 캡 홀드 ${fmt(h0)} → ${fmt(h1)} → 포기 뒤 ${fmt(h2)}`); }
    // T6 화면: 재정 탭 TPE 카드
    { fresh(); G.tpe.push({ id: 998, t: u, amt: 5 * k, left: 3 * k, y: G.year, d: dateStr(), exp: dOrd() + 300, from: '보낸 선수', snt: false }); const h = tpeCard().replace(/<[^>]+>/g, ' ');
      ok('T6', /트레이드 예외/.test(h) && /보낸 선수/.test(h) && /포기/.test(h) && /까지/.test(h), h.slice(0, 120)); }
    // T7 사용자 협상 체결(cmdTrade)도 같은 규칙: 연봉을 덜 받으면 TPE가 생기고, 그 TPE로 흡수하면 남은 금액이 깎인다
    { fresh(); const k2 = t => G.picks.filter(z => z.own === t && z.rd === 2).map(z => z.id), top = G.teams[u].slice().sort((x, y) => y.sal - x.sal)[0]; top.sal += Math.max(0, cap + 15 - payroll(u));   /* 우리 팀을 캡 위로(테스트 조건) */
      let done = null; const ok1 = p => !p.td && !p.tw && !tradeBlockFA(p) && !(p.ntc);
      for (const X of G.teams[u].filter(p => p !== top && p.sal > 6 * k && p.sal < 12 * k && ok1(p))) { for (const B of ts().filter(t => payroll(t) > cap && payroll(t) < P.AP1 * k - 15)) { const Y = G.teams[B].filter(p => p.sal > X.sal * .45 && p.sal < X.sal * .7 && ok1(p))[0]; if (!Y || !tradeLegal(u, [X.id], B, [Y.id]).ok) continue;
          const c = newTradeConv(B, [X.id], [Y.id], null, false, [], []); c.tent = c.deal; c.st = 'tentative'; c.flags.final = true; const r = cmdTrade(c, G.people[c.who]); if (r.ok) { done = { X, Y, B }; break; } } if (done) break; }
      const x = tpeList(u)[0], C = done && ts().find(t => t !== done.B && payroll(t) > cap), Y = C != null && x && G.teams[C].filter(p => p.sal > .3 * k && p.sal < x.left - .3 * k && ok1(p)).sort((a, b) => b.sal - a.sal)[0];
      while (G.teams[u].length >= 15) { const q = G.teams[u].slice().sort((a, b) => a.sal - b.sal)[0]; G.teams[u].splice(G.teams[u].indexOf(q), 1); q.team = null; G.fa.push(q); }   /* 받을 자리 */
      let used = null; if (Y) { const l0 = x.left, c = newTradeConv(C, [], [Y.id], null, false, k2(u).slice(0, 1), []); c.tent = c.deal; c.st = 'tentative'; c.flags.final = true; const r = cmdTrade(c, G.people[c.who]); used = { ok: r.ok, l0, l1: x.left, s: Y.sal, msg: r.msg }; }
      ok('T7', done && x && Math.abs(x.amt - (done.X.sal - done.Y.sal)) < 1e-9 && used && used.ok && Math.abs(used.l0 - used.l1 - used.s) < 1e-9, done ? `협상 체결: ${fmt(done.X.sal)} 보내고 ${fmt(done.Y.sal)} 받아 TPE ${x ? fmt(x.amt) : '없음'} · ${Y ? Y.name : '-'} ${used ? fmt(used.s) : ''} 흡수 → 남은 ${used ? fmt(used.l1) : "-"} ${used && !used.ok ? used.msg : ""}` : '협상으로 TPE를 만들 거래 없음'); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
