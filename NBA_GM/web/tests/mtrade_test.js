// 지명권 보호 조건 붙이기 + 3·4팀 트레이드 테스트 (trade_talk.js protErr·withProt·mtLegal·mtPropose · app.js mtPanel)
// 실행: node NBA_GM/web/tests/mtrade_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(41, 'real'); startGame(8, 41); G.easy = true; const u = me(); let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne(); while (G.S.day < 5) stepOne(); G.easy = false; ensurePicks();
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; G.ob = G.ob || {}; G.ob.pay = 9999; UI.mt = { t: [], mv: {} }; UI.pr = {}; };
    const D = draftYearNow(), own1 = (t, y) => G.picks.find(k => k.own === t && k.orig === t && k.rd === 1 && k.y === y && !k.prot), own2 = t => G.picks.filter(k => k.own === t && k.rd === 2);
    const ys = [...Array(6).keys()].map(i => D + i).filter(y => own1(u, y) && own1(u, y + 1)), y0 = ys[0];
    // M1 보호 조건 자격: 자체 미래 1라운드·보호 없음·이월이면 이듬해 자체 1R이 남아 있어야
    { fresh(); const k = own1(u, y0), nx = own1(u, y0 + 1), other = G.picks.find(z => z.own !== u && z.rd === 1), k2 = own2(u)[0];
      const e1 = protErr(u, k, { n: 10, fb: 'convey' }, [k.id]), e2 = protErr(u, k, { n: 10, fb: 'convey' }, [k.id, nx.id]), e3 = protErr(u, k2, { n: 10, fb: '2x2R' }, []), e4 = protErr(u, other, { n: 10, fb: '2x2R' }, []), e5 = protErr(u, k, { n: 7, fb: '2x2R' }, []);
      ok('M1', !e1 && /이듬해/.test(e2) && /자체 미래 1라운드/.test(e3) && /자체 미래 1라운드/.test(e4) && /범위/.test(e5), `통과 '${e1}' · 이듬해 픽도 보냄: ${e2} · 2R: ${e3}`); }
    // M2 AI 평가: 보호가 걸리면 가치가 떨어지고, 평가 뒤 원래대로
    { fresh(); const k = own1(u, y0), B = (u + 3) % 30, v0 = aiPickVal(B, k), v1 = withProt({ [k.id]: { n: 14, fb: '2x2R' } }, () => aiPickVal(B, k)), v2 = aiPickVal(B, k);
      ok('M2', v1 < v0 && Math.abs(v2 - v0) < 1e-9 && !k.prot, `Top-14 보호 붙이면 가치 ${v0.toFixed(1)} → ${v1.toFixed(1)}, 평가 뒤 ${v2.toFixed(1)}(숨은 값, 검증 로그만)`); }
    // M3 2팀 협상 체결: 보호 조건이 지명권에 남고, 소식·기록에 표시
    { fresh(); const k = own1(u, y0); let done = null;
      for (const B of [...Array(30).keys()].filter(t => t !== u)) { const k2 = own2(B)[0]; if (!k2) continue; const c = openTradeTalk(B, [], [], [k.id], [k2.id], [0, 0], { [k.id]: { n: 8, fb: 'convey' } }); c.tent = c.deal; c.st = 'tentative'; c.flags.final = true; const r = cmdTrade(c, G.people[c.who]); if (r.ok) { done = { B, c }; break; } }
      const last = G.news && G.news.length ? JSON.stringify(G.news.slice(-3)) : '';
      ok('M3', done && k.own === done.B && k.prot === 8 && k.fb === 'convey' && k.chain.join() === '8' && /Top-8 보호/.test(last), done ? `${ABBR[done.B]}에 ${pickName(k)} · ${k.note.slice(-40)}` : '체결 실패'); }
    // M4 정산: 보호 범위 안에 들면 원 팀에 남고 이듬해 같은 보호로 이월 / 2R 2장 전환 (원 팀 X가 1순위가 된 드래프트)
    { fresh(); const X = [...Array(30).keys()].find(t => own1(t, D) && own1(t, D + 1) && G.picks.filter(z => z.own === t && z.orig === t && z.rd === 2 && z.y <= D + 2).length >= 2), B = (X + 5) % 30, C = (X + 7) % 30, seq = [X].concat([...Array(30).keys()].filter(t => t !== X)), k = own1(X, D);
      k.own = B; Object.assign(k, protPatch(k, { n: 10, fb: 'convey' })); resolveDraftPicks({ seq: seq.concat(seq) });
      const n1 = G.picks.find(z => z.y === D + 1 && z.rd === 1 && z.orig === X); ok('M4', k.own === X && n1 && n1.own === B && n1.prot === 10 && n1.fb === 'convey' && (n1.chain || []).length === 0, `${ABBR[X]} ${D} 1순위라 보호 발동 → ${D + 1} 픽 ${ABBR[n1.own]} 소유 Top-${n1.prot} 보호, 그다음 해는 보호 없음`);
      fresh(); const k3 = own1(X, D); k3.own = C; Object.assign(k3, protPatch(k3, { n: 10, fb: '2x2R' })); resolveDraftPicks({ seq: seq.concat(seq) }); const got = G.picks.filter(z => z.rd === 2 && z.own === C && /보호 발동 보상/.test(z.note || '')).length + (G.pickHist || []).filter(h => h.y === D && h.rd === 2 && h.orig === X && h.own === C).length;
      ok('M4b', got === 2 && k3.own === X, `2R 2장 전환: ${ABBR[C]}가 받은 ${ABBR[X]} 2라운드 ${got}장`); }
    // M5 3팀 규정: 각 팀이 보내고 받아야 함 · 팀마다 급여 매칭 · 정상 구성은 통과
    const mk3 = () => { const B = [...Array(30).keys()].find(t => t !== u && own2(t).length >= 1 && own1(t, y0)), C = [...Array(30).keys()].find(t => t !== u && t !== B && own2(t).length >= 1);
      const ka = own1(u, y0), kb = own1(u, y0 + 2) || own1(u, y0 + 3); return { B, C, mv: [{ k: 'k', id: ka.id, from: u, to: B }, { k: 'k', id: kb.id, from: u, to: C }, { k: 'k', id: own2(B)[0].id, from: B, to: C }, { k: 'k', id: own2(C)[0].id, from: C, to: u }, { k: 'k', id: (own2(B)[1] || own2(B)[0]).id, from: B, to: u }].filter((m, i, a) => a.findIndex(z => z.id === m.id) === i), ka }; };
    { fresh(); const { B, C, mv } = mk3(), l1 = mtLegal([u, B, C], mv), l2 = mtLegal([u, B, C], mv.filter(m => m.from !== C)), l3 = mtLegal([u, B], mv);
      const big = G.teams[B].slice().sort((x, y) => y.sal - x.sal)[0], l4 = mtLegal([u, B, C], mv.concat([{ k: 'p', id: big.id, from: B, to: C }]));
      ok('M5', l1.ok && !l2.ok && /보내고/.test(l2.msg) && !l3.ok && (big.sal < 10 || !l4.ok || payroll(C) + big.sal < capNow()), `정상 ${l1.ok} · ${ABBR[C]} 보내는 것 없음: ${l2.msg} · 2팀: ${l3.msg} · ${ABBR[C]}가 ${big.name} ${fmt(big.sal)}만 받음: ${l4.ok ? '통과' : l4.msg}`); }
    // M6 제안 → 상대 둘이 모두 받아들이면 한 번에 체결 · 보호 조건도 반영
    { fresh(); const { B, C, mv, ka } = mk3(), r = mtPropose([u, B, C], mv, { [ka.id]: { n: 5, fb: 'convey' } }), lg = (G.tradeLog || []).slice(-1)[0];
      const moved = mv.every(m => pickById(m.id) && pickById(m.id).own === m.to);
      ok('M6', r.ok && moved && lg && lg.multi && lg.multi.length === 3 && ka.prot === 5, `${r.msg} · ${lg ? lg.mv.map(m => `${m.n}→${ABBR[m.to]}`).join(', ') : ''}`); }
    // M7 한쪽이 손해면 무산: 아무것도 움직이지 않는다
    { fresh(); const B = [...Array(30).keys()].find(t => t !== u && own2(t).length), C = [...Array(30).keys()].find(t => t !== u && t !== B && own2(t).length);
      const star = G.teams[B].slice().sort((x, y) => y.est - x.est)[0], back = G.teams[u].filter(p => p.sal >= star.sal * .8).sort((x, y) => x.est - y.est)[0];
      const mv = [{ k: 'p', id: star.id, from: B, to: u }, { k: 'k', id: own2(u)[0].id, from: u, to: C }, { k: 'k', id: own2(C)[0].id, from: C, to: B }].concat(back ? [{ k: 'p', id: back.id, from: u, to: B }] : []);
      const r = mtPropose([u, B, C], mv), still = star.team === B;
      ok('M7', !r.ok && still && (r.no ? r.no.length >= 1 : /매칭|로스터/.test(r.msg)), `${star.name} 요구: ${r.msg}`); }
    // M8 화면: 3팀 패널 — 팀 선택·받는 팀 고르기·규정 결과·보호 선택
    { fresh(); const { B, C, mv, ka } = mk3(); UI.mt = { t: [B, C], mv: {}, pr: { [ka.id]: { n: 10, fb: '2x2R' } } }; for (const m of mv) UI.mt.mv[m.k + ':' + m.id] = m.to; const h = mtPanel(), tx = h.replace(/<[^>]+>/g, ' ');
      ok('M8', /3·4팀 트레이드/.test(tx) && /규정 통과/.test(tx) && /3팀 트레이드 제안/.test(tx) && /data-a="mtprot"/.test(h) && /2라운드 지명권 2장/.test(tx), tx.replace(/\\s+/g, ' ').slice(0, 140)); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
