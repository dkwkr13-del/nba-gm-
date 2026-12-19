// FA 조건 협상 · 트레이드 거부권 · 사인 앤 트레이드 테스트 (wait.js neg*/snt*)
// 실행: node NBA_GM/web/tests/fanego_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(21, 'real'); startGame(5, 21); G.easy = true; const u = me(); let n = 0;
    while (G.phase !== 'off' && n++ < 1200) { if (G.phase === 'draft' && G.draft && !G.draft.done) { const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === u) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish(); continue; } if (!stepOne()) { if (G.phase === 'po') { poReveal(); continue; } break; } }
    G.easy = false; const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; G.dealDelay = false; G.ob = G.ob || {}; G.ob.pay = 9999; };
    const k = price(G.year), roomFor = sal => { while (payroll(u) + capHolds() + sal > capNow() && G.teams[u].length > 5) { const c = G.teams[u].reduce((a, q) => a.sal > q.sal ? a : q); G.teams[u].splice(G.teams[u].indexOf(c), 1); c.team = null; } while (G.teams[u].length > 13) G.teams[u].pop(); if (sal > 0 && payroll(u) + capHolds() + sal > capNow()) G.pending = [];   /* 로스터가 8명 이하로 줄어도 모자라면 우리 FA 캡 홀드를 포기 */ };
    const mkPend = o => { const p = Object.assign(makeFiller(u, 76), { real: null, draftYear: G.year - 10, age: 30, mood: 70, sal: 20 * k, years: 3, hist: [[G.year - 4], [G.year - 3], [G.year - 2], [G.year - 1]], fasY: G.year - 5, rfa: null, rkExp: null }, o); p.team = null; G.pending.push(p); return p; };
    // N1 맥스: 경력별 25/30/35% · 시장 요구액도 그 안
    { fresh(); const p = makeFiller(null, 90); const at = y => { p.real = null; p.draftYear = G.year - y - 1; return maxFor(p) / (P.CAP * k); };
      const r = [at(3), at(6), at(7), at(9), at(10), at(14)].map(x => +x.toFixed(3)); p.draftYear = G.year - 4; p.age = 24; let over = 0; for (let i = 0; i < 200; i++) if (marketOffer(p, G.year).sal > maxFor(p) + 1e-9) over++;
      ok('N1', r.join() === '0.25,0.25,0.3,0.3,0.35,0.35' && over === 0, `경력 3/6/7/9/10/14년 → ${r.join(' / ')} · 4년차 OVR 90 요구 맥스 초과 ${over}/200`); }
    // N2 규정: 기간·옵션·거부권·맥스·최저
    { fresh(); const f = G.fa.find(q => q.sal > 0 && !isUdfa(q)), q = mkPend(), q2 = mkPend({ draftYear: G.year - 5 }), T = (s, y, o, nt) => negTerms(s, y, o, nt);
      const L = [negLegal(f, 'fa', T(f.sal, 4)).ok, !negLegal(f, 'fa', T(f.sal, 5)).ok, negLegal(q, 'resign', T(q.sal, 5)).ok, !negLegal(f, 'fa', T(f.sal, 1, 'PO')).ok, negLegal(f, 'fa', T(f.sal, 2, 'PO')).ok, negLegal(q, 'resign', T(q.sal, 3, '', 1)).ok, !negLegal(q2, 'resign', T(q2.sal, 3, '', 1)).ok, !negLegal(f, 'fa', T(f.sal, 2, '', 1)).ok, !negLegal(f, 'fa', T(maxFor(f) + 1, 2)).ok, !negLegal(f, 'fa', T(minHit(f, G.year, 2) * .5, 2)).ok];
      ok('N2', L.every(Boolean), `FA 4년 ${L[0]} · FA 5년 거부 ${L[1]} · Full Bird 5년 ${L[2]} · 1년 옵션 거부 ${L[3]} · 2년 PO ${L[4]} · 10년차 4시즌 NTC ${L[5]} · 경력 4년 NTC 거부 ${L[6]} · FA NTC 거부 ${L[7]} · 맥스 초과·최저 미달 거부 ${L[8]}/${L[9]}`); }
    // N3 판정: 요구 그대로 수락 · 조금 낮으면 역제안 · 크게 낮으면 거절 · 기간·옵션에 따라 요구가 움직임
    { fresh(); const q = mkPend({ age: 32 }), a = negAsk(q, 'resign'), T = (s, y, o) => negTerms(s, y || a.yrs, o || '', 0), nd = (y, o) => negNeed(q, 'resign', T(a.sal, y, o));
      const a1 = Math.ceil(Math.max(a.sal, nd(a.yrs)) * 10) / 10;   /* 요구 = 시장 요구에 우리 팀 궁합(famkt 계약 성향, ±8~12%)을 더한 값 — 리빌딩 팀이면 시장 요구보다 높을 수 있다 */
      const e1 = negEval(q, 'resign', T(a1)), e2 = negEval(q, 'resign', T(a1 * .92)), e3 = negEval(q, 'resign', T(a1 * .6)), sh = nd(Math.max(1, a.yrs - 1)) > nd(a.yrs), po = nd(a.yrs, 'PO') < nd(a.yrs), to = nd(a.yrs, 'TO') > nd(a.yrs);
      ok('N3', e1.res === 'accept' && e2.res === 'counter' && e2.ct.sal >= e2.need - 1e-9 && e2.ct.yrs === a.yrs && e3.res === 'decline' && sh && po && to, `요구 ${fmt(a.sal)}×${a.yrs}: 그대로 ${e1.res} · 92% ${e2.res}(${e2.ct && fmt(e2.ct.sal)}) · 60% ${e3.res} · 짧은 기간 요구↑ ${sh} · PO↓ ${po} · TO↑ ${to}`); }
    // N4 바로 답 모드: 조건대로 서명 — 연봉표 5% 인상·마지막 해 옵션 기록 · 옵션 해 결정까지
    { fresh(); const f = G.fa.filter(q => q.sal > 3 * k && q.sal < .2 * capNow() && !isUdfa(q)).sort((x, y) => y.sal - x.sal)[0]; roomFor(Math.max(f.sal, negAsk(f, 'fa').sal) * 1.1);   /* 요구액(시장 거품 포함)이 지난 연봉보다 클 수 있어 요구액 기준으로 공간을 만든다. 오프시즌 첫날은 FA 시장이 막 열려(famkt.js) 큰 FA가 아직 남아 있다 — 캡 공간을 만들 수 있는 크기(캡 20% 아래) 중 가장 큰 FA */ const a = negAsk(f, 'fa'), T = negTerms(a.sal, 3, 'PO', 0), r = negOffer(f.id, 'fa', T);
      const s = f.sched || [], good = r.ok && f.team === u && Math.abs(f.sal - T.sal) < 1e-9 && f.years === 3 && s.length === 3 && Math.abs(s[2] / s[0] - 1.1025) < 1e-6 && f.opt && f.opt[0][0] === G.year + 2 && f.opt[0][1] === 'PO';
      f.years = 2; f.sched = s.slice(1); f.sal = f.sched[0]; const Y = G.year + 1; contractOptions(f, Y, u); const dec = !(f.opt || []).length;
      ok('N4', good && dec, `${f.name} ${negDesc(T)} → ${r.msg} · 연봉표 ${s.map(x => x.toFixed(1)).join('/')} · 옵션 ${JSON.stringify(f.opt)} 결정됨 ${dec}`); }
    // N5 제안 대기 모드: 낮은 제안 → 역제안 도착 → 수락 서명(역제안 연봉)
    { fresh(); G.dealDelay = true; const f = G.fa.filter(q => q.sal > 3 * k && q.sal < .1 * capNow() && !isUdfa(q) && q.est < 72).sort((x, y) => y.sal - x.sal)[0]; roomFor(Math.max(f.sal, negAsk(f, 'fa').sal) * 1.1);   /* N4처럼 요구액 기준으로 공간(요구액이 지난 연봉의 1.1배를 넘는 FA가 있다) */ const a = negAsk(f, 'fa'), T = negTerms(a.sal * .92, a.yrs, '', 0), r = faOffer(f.id, 'fa', T), o = G.dealWait[G.dealWait.length - 1];
      let s = 0; while (o.st === 'open' && s++ < 6) stepOne(); const m = G.inbox.find(x => x.type === 'fa_reply' && x.data.oid === o.id), cto = o.ct && o.ct.sal; if (m && o.st === 'countered') resolve(m.id, 'ctok');
      ok('N5', r.ok && m && /역제안/.test(m.title) && o.st === 'signed' && f.team === u && Math.abs(f.sal - cto) < 1e-9 && cto > T.sal && waitCard() !== null, `92% 제안 → ${m && m.title} → ${DW_ST[o.st]} · ${fmt(f.sal)} (제안 ${fmt(T.sal)})`); }
    // N6 트레이드 거부권: 동의 없는 행선지 거부 · 동의하고 옮기면 사라짐 · UI 노출 없음(숨은 동의값)
    { fresh(); const q = mkPend(); roomFor(0); const r = resign(q.id, false, negTerms(q.sal, 4, '', 1)), nt0 = q.ntc; const ts = Object.keys(G.teams).map(Number).filter(t => t !== u);
      const no = ts.find(t => !ntcConsent(q, t)), yes = ts.find(t => ntcConsent(q, t)); const find = t => G.teams[t].filter(x => !x.td && !x.tw && x.sal > 0).sort((x, y) => Math.abs(x.sal - q.sal) - Math.abs(y.sal - q.sal))[0];
      const L1 = no != null ? tradeLegal(u, [q.id], no, [find(no).id]) : null, L2 = yes != null ? tradeLegal(u, [q.id], yes, [find(yes).id]) : null;
      let moved = null; if (L2 && L2.ok) { execTradeAB(u, yes, [q.id], [find(yes).id], [], [], 'user'); moved = q.team === yes && !q.ntc; }
      ok('N6', r.ok && nt0 === true && L1 && !L1.ok && /거부권/.test(L1.msg) && (L2 == null || !L2.ok ? moved === null : moved), `NTC 재계약 ${r.ok} · ${no != null ? ABBR[no] : '-'} 거부: ${L1 && L1.msg} · ${yes != null ? ABBR[yes] : '-'} 동의 뒤 이동·거부권 소멸 ${moved}`); }
    // N7 사인 앤 트레이드(데려오기): 권리 팀 확인 · 3~4년 · 받는 팀 1차 에이프런 아래 · 체결 뒤 하드캡 (우리 팀이 에이프런 바로 밑이라 성사 가능한 FA를 넓게 찾음: 상위 30명)
    { fresh(); { let g = 0; while (payroll(u) > P.AP1 * k - 25 * k && g++ < 4) { const x = G.teams[u].filter(q => !q.tw && q.sal > 0).sort((p1, p2) => p2.sal - p1.sal)[1]; G.teams[u].splice(G.teams[u].indexOf(x), 1); x.team = null; } }   /* 픽스처: 리그 상태에 따라 우리 페이롤이 1차 에이프런 바로 밑($0.4M)이면 어떤 사인 앤 트레이드도 규정상 불가 — 연봉 큰 선수를 빼 여유 $25M을 만든다(2026-12-19) */
      const C = G.fa.filter(q => sntFrom(q) != null && q.sal > 4 * k).sort((x, y) => y.sal - x.sal); let done = null, tried = 0, why = [];
      const bad1 = C[0] ? sntRun('in', C[0].id, negTerms(C[0].sal, 2, '', 0), sntFrom(C[0]), [G.teams[u][0].id], [], [], [], true) : { msg: '-' }, bad2 = C[0] ? sntRun('in', C[0].id, negTerms(C[0].sal, 4, '', 0), (sntFrom(C[0]) + 1) % 30 === u ? (sntFrom(C[0]) + 2) % 30 : (sntFrom(C[0]) + 1) % 30, [G.teams[u][0].id], [], [], [], true) : { msg: '-' };
      for (const p of C.slice(0, 60)) { const aT = sntFrom(p), a = negAsk(p, 'fa'), T = negTerms(a.sal, 4, a.opt || '', 0);   /* 선수 성향대로 요구한 옵션 그대로(2026-12-19 실제 성격 반영 뒤 선수 옵션을 원하는 FA가 늘었다) */ if (G.teams[aT].length > 14) continue; const outs = G.teams[u].filter(x => !x.td && !x.tw && x.sal > 0 && !isMinSal(x, G.year) && tvEst(x) > 0).sort((x, y) => Math.abs(x.sal - T.sal) - Math.abs(y.sal - T.sal)).slice(0, 3);
        /* 권리 팀이 거래 뒤 1차 에이프런 위면 보낸 연봉보다 적게 받아야 한다 — 그 경우를 위해 FA 연봉보다 조금 적은 선수 1명도 시도(2026-12-15: 오프시즌 에이프런 근처 팀이 많은 리그 상태) */
        /* 우리 팀에 FA 연봉보다 적은 선수가 없으면 그 연봉의 90%짜리 기존 계약 선수(픽스처, 2년 남음)를 넣어 시도 — 실패하면 다시 뺀다 */
        let under = G.teams[u].filter(x => !x.td && !x.tw && x.sal > 0 && x.sal < T.sal && !isMinSal(x, G.year) && tvEst(x) > 0 && !outs.includes(x)).sort((x, y) => y.sal - x.sal)[0], fx = null;
        if (!under) { fx = Object.assign(makeFiller(u, 74), { real: null, age: 27, sal: T.sal * .9, years: 2, pro: null }); fx.team = u; G.teams[u].push(fx); under = fx; }
        for (const g of [[outs[0]], [outs[1]], [outs[2]], outs.slice(0, 2), [under]]) { if (!g[0]) continue; tried++; const c = sntRun('in', p.id, T, aT, g.map(x => x.id), [], [], [], true); if (!c.ok) { why.push(c.msg); continue; } const x = sntRun('in', p.id, T, aT, g.map(y => y.id)); if (x.ok) done = { p, T, aT, x }; break; }
        if (fx && fx.team === u && !done) { G.teams[u].splice(G.teams[u].indexOf(fx), 1); fx.team = null; } if (done) break; }
      const ok7 = done && done.p.team === u && hcOf(u) === 1 && Math.abs(done.p.sal - done.T.sal) < 1e-9 && done.p.years === 4 && payroll(u) <= P.AP1 * k + 1e-6 && !G.fa.includes(done.p) && tradeBlockFA(done.p);
      ok('N7', /3년 이상/.test(bad1.msg) && /마치지 않아/.test(bad2.msg) && ok7, `2년 계약 거부 ${/3년 이상/.test(bad1.msg)} · 권리 없는 팀 거부 ${/마치지 않아/.test(bad2.msg)} · ${done ? `${done.p.name} ${ABBR[done.aT]}→우리 ${done.x.msg}` : `성사 없음(${tried}회: ${why.slice(0, 3).join(' / ')})`}`); }
    // N8 사인 앤 트레이드(보내기): 우리 재계약 대기 선수 → 1차 에이프런 아래 팀 · 받는 팀 하드캡 · 1차 에이프런 위 팀은 불가
    { fresh(); const q = mkPend({ est: 80, ovr: 80, age: 28 }); const a = negAsk(q, 'resign'), T = negTerms(Math.ceil(Math.max(a.sal, negNeed(q, 'resign', negTerms(a.sal, 4, '', 0))) * 10) / 10, 4, '', 0),   /* N3처럼 궁합 반영 요구 */ ts = Object.keys(G.teams).map(Number).filter(t => t !== u).sort((x, y) => payroll(x) - payroll(y)); let done = null, why = [];
      while (payroll(u) > P.AP1 * k - 25 && G.teams[u].length > 6) { const c = G.teams[u].reduce((x, y) => x.sal > y.sal ? x : y); G.teams[u].splice(G.teams[u].indexOf(c), 1); c.team = null; }   // 우리 팀이 2차 에이프런 위면 사인 앤 트레이드로 보낸 연봉을 매칭에 못 쓴다(위 규정) — 여유 있는 상태에서 확인
      const hi = ts.filter(t => G.teams[t].length <= 14).pop(), hb = G.teams[hi].filter(x => !x.td && !x.tw && x.sal > 0 && x.sal <= T.sal && !tradeBlockFA(x)).sort((x, y) => y.sal - x.sal).slice(0, 1), over = payroll(hi) - hb[0].sal + T.sal > P.AP1 * k ? sntRun('out', q.id, T, hi, [], hb.map(x => x.id), [], [], true) : null;
      for (const t of ts.filter(t => G.teams[t].length <= 14).slice(0, 15)) { const kt = G.picks.filter(x => x.own === t && x.rd === 2).map(x => x.id).slice(0, 1); const back = G.teams[t].filter(x => !x.td && !x.tw && x.sal > 0 && x.sal <= T.sal).sort((x, y) => y.sal - x.sal); let c = null;
        for (const g of [[], back.slice(0, 1), back.slice(0, 2)]) { c = sntRun('out', q.id, T, t, [], g.map(x => x.id), [], g.length ? [] : kt, true); if (c.ok) { const x = sntRun('out', q.id, T, t, [], g.map(x => x.id), [], g.length ? [] : kt); if (x.ok) done = { t, x }; break; } } if (done) break; why.push(`${ABBR[t]}: ${c && c.msg}`); }
            ok('N8', done && q.team === done.t && hcOf(done.t) === 1 && !G.pending.includes(q) && q.years === 4 && (!over || (!over.ok && /에이프런/.test(over.msg) && over.msg.includes(ABBR[hi]))), `${done ? `${q.name} → ${ABBR[done.t]} ${done.x.msg}` : `성사 없음: ${why.slice(0, 4).join(' / ')}`} · 최고 페이롤 ${ABBR[hi]}: ${over ? over.msg : '해당 없음'}`); }
    // N9 화면: 협상 창(옵션·거부권 칸), 사인 앤 트레이드 창, 숨은 값 비노출
    { fresh(); const q = mkPend(), txt = h => h.replace(/<[^>]+>/g, ' '); UI.modal = { t: 'neg', v: q.id, k: 'resign' }; const t1 = txt(negModal(UI.modal)); UI.modal = { t: 'snt', v: q.id, dir: 'out' }; const t2 = txt(sntModal(UI.modal)); UI.modal = null;
      ok('N9', /마지막 해 옵션/.test(t1) && /트레이드 거부권/.test(t1) && /요구/.test(t1) && /사인 앤 트레이드/.test(t2) && /1차 에이프런/.test(t2) && !/실제 OVR|잠재|need|AI 가치/.test(t1 + t2), `협상 창 ${t1.length}자 · S&T 창 ${t2.length}자`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
