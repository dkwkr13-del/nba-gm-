// 해외 스태시 드래프트 권리 트레이드 테스트 (stash.js · trade_talk.js · market.js)
// 실행: node NBA_GM/web/tests/stash_trade_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const me0 = me(), d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me0) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish();
    const phaseOk = G.phase === 'off'; ensurePicks(); let fid = 990000; for (let t = 0; t < 30; t++) while (G.teams[t].length < 14) G.teams[t].push(Object.assign(makeFiller(t), { id: fid++ }));   /* 오프시즌 FA 전이라 12명 미만인 팀 보충 */
    // 권리 만들기: 지명된 루키를 각 팀 스태시로 (해시 선언과 무관하게 직접)
    const mkRight = (t, pick) => { const p = G.teams[t].find(x => x.rookie && x.draftYear === G.year - 1 && !x.stashed) || G.teams[t].slice().sort((a, c) => a.age - c.age)[0]; p.pick = pick; p.draftYear = p.draftYear || G.year - 1; p.overseas = true; stashPlayer(p, t, 'test'); return p; };
    const snap0 = JSON.stringify(G), rs0 = RNG.s; const fresh = () => { G = JSON.parse(snap0); RNG.s = rs0; G.easy = false; MK_CACHE = { k: null, mode: {}, slot: {} }; };
    const ai1 = (me0 + 1) % 30, ai2 = (me0 + 2) % 30;
    const pk2 = t => picksOf(t).filter(k => k.rd === 2 && !k.cur).sort((a, c) => a.y - c.y)[0];
    // T1 규정: 권리는 급여 0·로스터 인원 미포함, 소유 팀만 보낼 수 있음
    { fresh(); const r = mkRight(me0, 20), k = pk2(ai1), nU = G.teams[me0].length, nA = G.teams[ai1].length, pay = payroll(me0);
      const lg = tradeLegal(me0, [r.id], ai1, [], [], [k.id]), bad = tradeLegal(ai1, [r.id], me0, [], [], [pk2(me0).id]);
      ok('T1', phaseOk && lg.ok && lg.nU === nU && lg.nA === nA && Math.abs(lg.pu - pay) < 1e-9 && tradeSal(r) === 0 && !bad.ok, `규정 통과 ${lg.ok}, 로스터 ${lg.nU}/${lg.nA}(변화 없음), 페이롤 불변, 남의 권리 보내기 거부: ${bad.msg}`); }
    // T2 체결: 권리 소유 이동·로스터 불변·이동 기록, 일반 선수 거래 회귀
    { fresh(); const r = mkRight(me0, 20), k = pk2(ai1), n0 = G.teams[me0].length, n1 = G.teams[ai1].length; const x = execTradeAB(me0, ai1, [r.id], [], [], [k.id], 'user');
      const moved = x.ok && r.stashOf === ai1 && r.team == null && stashList().includes(r) && k.own === me0 && G.teams[me0].length === n0 && G.teams[ai1].length === n1 && r.stash.tr.length === 1 && r.stash.tr[0].from === me0 && !Object.values(G.teams).some(T => T.includes(r));
      const pa = G.teams[ai1].slice().sort((a, c) => a.sal - c.sal)[3], pb = G.teams[ai2].slice().sort((a, c) => Math.abs(a.sal - pa.sal) - Math.abs(c.sal - pa.sal))[0]; const y = execTradeAB(ai1, ai2, [pa.id], [pb.id], [], [], 'ai');
      ok('T2', moved && (!y.ok || (pa.team === ai2 && pb.team === ai1 && G.teams[ai2].includes(pa) && G.teams[ai1].includes(pb))), `권리 이동 ${moved}, 일반 선수 거래 ${y.ok ? '정상 이동' : '규정상 불가(' + y.msg + ')'}`); }
    // T3 AI 평가: 원 지명 순번 가치의 20~50% × 기조, 관측(데뷔 선언·부상)에 반응
    { fresh(); const r = mkRight(ai1, 10); const base = slotVal(10), f0 = stashFactor(r); r.stash.ready = true; const fR = stashFactor(r); r.stash.ready = false; r.stash.rec = [{ y: G.year, ppg: 3, role: '벤치', inj: 1, dom: 0 }]; const fI = stashFactor(r);
      const v = stashVal(ai1, r, 'middle'), vr = stashVal(ai1, r, 'rebuild'), vc = stashVal(ai1, r, 'contend'), av = aiVal(ai1, r, 'middle');
      ok('T3', f0 >= .2 && f0 <= .5 && fR === .5 && fI === .2 && Math.abs(av - v) < 1e-9 && v >= .2 * base - 1e-9 && v <= .5 * base + 1e-9 && vr > v && vc < v, `계수 기본 ${f0.toFixed(2)} · 데뷔 선언 ${fR} · 부상 ${fI} (0.2~0.5), 가치 리빌딩>중립>경쟁`); }
    // T4 협상실 경로: 상대 단장이 평가해 확정하면 권리가 넘어온다 (권리↔지명권 소규모 거래 요구치 축소)
    { fresh(); const r = mkRight(ai1, 12); const mine = picksOf(me0).filter(k => !k.cur).sort((a, c) => aiPickVal(ai1, a) - aiPickVal(ai1, c));
      const k = mine.find(q => aiTradeEval(ai1, [], [r], [q], []).ok); const e = k && aiTradeEval(ai1, [], [r], [k], []);
      const c = openTradeTalk(ai1, [], [r.id], k ? [k.id] : [], []); let res = null; if (c && k) { c.tent = DC(c.deal); c.st = 'tentative'; c.flags.final = true; res = cmdTrade(c, G.people[c.who]); }
      ok('T4', k && e.need < 3 && res && res.ok && r.stashOf === me0 && k.own === ai1 && stashOfTeam(me0).includes(r) && !G.teams[me0].includes(r), `상대 요구치 ${e ? e.need.toFixed(2) : '-'} (<3), 협상 확정 ${res ? res.msg : '-'}, 권리 이동 ${r.stashOf === me0}`); }
    // T5 AI 간 권리 거래: 해시 기반(메인 난수 미사용), 체결 건은 모두 규정 통과·양측 이득
    { fresh(); const rs = []; for (let t = 0; t < 30; t++) if (t !== me0 && t % 3 === 0) rs.push(mkRight(t, 5 + t)); const own0 = rs.map(r => r.stashOf), s0 = RNG.s, log0 = (G.tradeLog || []).length; let c0 = G.clock || 0;
      for (let i = 0; i < 1500; i++) { G.clock = c0 + i; stashMarketTick(); } const moved = rs.filter((r, i) => r.stashOf !== own0[i]), L = (G.tradeLog || []).slice(log0);
      ok('T5', RNG.s === s0 && moved.length > 0 && L.length >= moved.length && moved.every(r => r.stashOf !== me0 && r.team == null && r.stash.tr.length) && L.every(x => x.ai), `메인 난수 미사용 ${RNG.s === s0}, 권리 이동 ${moved.length}건 / 거래 기록 ${L.length}건`); }
    // T6 AI → 우리 권리 매입 제안: 동시에 1건만, 수락하면 권리·지명권 교환
    { fresh(); const r = mkRight(me0, 8); let c0 = G.clock || 0, m = null; for (let i = 0; i < 600 && !m; i++) { G.clock = c0 + i; stashMarketTick(); m = G.inbox.find(x => x.type === 'trade_prop' && x.data.stash); }
      let dup = 0; if (m) { for (let i = 0; i < 300; i++) { G.clock += 1; stashMarketTick(); } dup = G.inbox.filter(x => x.type === 'trade_prop' && x.data.stash && x.st !== 'done').length; }
      const k = m && pickById(m.data.tp[0]), buyer = m && m.data.t; if (m) resolve(m.id, 'yes');
      ok('T6', m && dup === 1 && /드래프트 권리/.test(m.title) && !/OVR|잠재|가치|확률/.test(m.body) && r.stashOf === buyer && k.own === me0 && /성사/.test(m.res), `제안 ${m ? m.title : '없음'} · 대기 중 중복 ${dup} · 수락 ${m ? m.res : '-'}`); }
    // T7 권리 이동 후 수명주기: 새 보유 팀이 합류시킴, 권리 소멸 시 걸린 협상은 무효
    { fresh(); const r = mkRight(me0, 15), k = pk2(ai1); execTradeAB(me0, ai1, [r.id], [], [], [k.id], 'user'); r.stash.ready = true; while (G.teams[ai1].length >= 15) G.teams[ai1].pop(); stashSeason(G.year); const signed = r.team === ai1 && G.teams[ai1].includes(r) && !stashList().includes(r);
      fresh(); const q = mkRight(ai2, 15); const c = openTradeTalk(ai2, [], [q.id], [pk2(me0).id], []); q.stash.exp = G.year; stashSeason(G.year); expireTradeConvs();
      ok('T7', signed && c && c.st === 'closed' && G.reentry.includes(q), `새 보유 팀 합류 ${signed}, 소멸 후 협상 ${c ? c.st : '-'}`); }
    // T8 화면: 트레이드 화면 권리 표(숨은 값 없음), 선택 시 규정 확인, 세이브 왕복
    { fresh(); const r = mkRight(me0, 20), k = pk2(ai1); UI.tradeTeam = ai1; UI.give = [r.id]; UI.get = []; UI.gp = []; UI.tp = [k.id]; G.phase = 'off'; const h = pageTrade(), tb = rtTable(me0, 'g');
      execTradeAB(me0, ai1, [r.id], [], [], [k.id], 'user'); const G2 = JSON.parse(JSON.stringify(G)), r2 = G2.stash.find(x => x.id === r.id);
      ok('T8', /해외 스태시 권리 1명/.test(tb) && /규정 통과/.test(h) && !/잠재|가치|확률|실제 OVR/.test(tb) && r2 && r2.stashOf === ai1 && r2.stash.tr.length === 1 && /트레이드/.test(playerModal(r.id)), `권리 표·규정 통과·세이브 왕복 보존`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
