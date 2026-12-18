// CBA 보완(cbax.js) 테스트 — DPE · QO 선발 기준 · 재영입 금지 · 아레나스 조항 · 트레이드 금지 기간 · 스트레치 · 맥스 105% · 로스터 14명
// 실행: node NBA_GM/web/tests/cbax_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']), near = (a, b, e = 1e-6) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
    const toReg = (seed, team) => { previewLeague(seed, 'real'); startGame(team, seed); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 300) stepOne(); while (G.S.day < 3) stepOne(); G.easy = false; return me(); };
    const sal = (t, lo, hi) => G.teams[t].filter(p => !p.tw && !p.td && p.sal >= lo && p.sal <= hi && p.years >= 1).sort((a, b) => b.sal - a.sal)[0];
    const msgs = () => (G.inbox || []).map(m => (m.title || '') + ' ' + (m.body || '')).join(' | ');

    // ── ① DPE ──
    { const u = toReg(31, 2), k = price(G.year), p = sal(u, 8, 40), rs = RNG.s; G.S.inj = G.S.inj || {}; G.S.inj[p.id] = { g: 999, t: '무릎' }; G.tpe = (G.tpe || []).filter(x => !x.dpe);
      dpeTick(); const x = G.tpe.find(z => z.dpe && z.pid === p.id), amt = Math.min(.5 * p.sal, P.NTMLE * k);
      ok('D1', x && near(x.amt, amt) && x.t === u && x.exp === ordYMD(2027 + G.year, 3, 10) && RNG.s === rs && /장애 선수 예외/.test(msgs()), `${p.name} 연봉 ${p.sal.toFixed(2)} → DPE ${x && x.amt.toFixed(2)}`);
      dpeTick(); ok('D2', G.tpe.filter(z => z.dpe && z.pid === p.id).length === 1 && dpeLeft(u) > 0 && !tpeFor(u, .5, payroll(u)), '한 번만 승인 · 일반 TPE로 안 쓰임');
      // FA 계약 수단: 남은 금액 안의 1년 계약만, 다년 계약은 안 됨
      const pay = P.CAP * k + 5, s1 = Math.min(x.left, 3), e1 = excPick(u, s1, 1, pay, 0, G.year, null), e2 = excPick(u, s1, 2, pay, 0, G.year, null);
      ok('D3', e1.how === 'DPE' && e2.how !== 'DPE', `캡 위 팀 1년 ${e1.how} · 2년 ${e2.how}`);
      // 트레이드: 마지막 해 한 명 · DPE + 0.1 이내
      const o = (u + 5) % 30, q = G.teams[o].find(z => !z.tw && z.years === 1 && z.sal > 1 && z.sal <= x.left + .1 * k), q2 = G.teams[o].find(z => !z.tw && z.years >= 2 && z.sal > 1 && z.sal <= x.left);
      ok('D4', (!q || dpeFor(u, [q], q.sal) === x) && (!q2 || !dpeFor(u, [q2], q2.sal)) && !dpeFor(u, [], 0), `마지막 해 ${q ? q.name : '-'} · 다년 ${q2 ? q2.name : '-'} 불가`);
      // 쓰면 소진 · 1월 15일 뒤에는 새 승인 없음 · 선수 복귀하면 소멸
      excUse(u, 'DPE', 1); ok('D5', dpeLeft(u) === 0, '사용 → 소진');
      const p2 = sal(u, 3, p.sal - .01); G.S.inj[p2.id] = { g: 999 }; const d0 = G.S.day; G.S.day = 79; dpeTick(); const late = G.tpe.some(z => z.dpe && z.pid === p2.id); G.S.day = d0;
      dpeTick(); const x2 = G.tpe.find(z => z.dpe && z.pid === p2.id); delete G.S.inj[p2.id]; dpeTick();
      ok('D6', !late && x2 && x2.left === 0 && x2.gone, `1월 15일 뒤 ${late} · 복귀 뒤 소멸 ${x2 && x2.gone}`);
      // 시즌 아웃 판정: 남은 정규시즌 + 플레이오프 20일 이상
      ok('D7', dpeOutSeason({ day: 30, inj: { a: { g: 71 } } }, { id: 'a' }) && !dpeOutSeason({ day: 30, inj: { a: { g: 60 } } }, { id: 'a' }), '6월 15일 기준'); }

    // ── ② QO 선발 기준 ──
    { previewLeague(4242, 'real'); const ph = G.phase; G.phase = 'draft';
      const mk = (pick, gs, min) => ({ id: 'q' + pick + gs, pick, sal: rookieSched(pick, rookieSal(pick, G.year - 3))[3], hist: [], ss: { gs, min, g: 70 }, age: 23, draftYear: G.year - 3 });
      const a = mk(5, 10, 900); rkExpTag(a); const b2 = mk(5, 60, 2300); rkExpTag(b2); const c = mk(25, 60, 2300); rkExpTag(c); const d = mk(25, 5, 600); rkExpTag(d);
      const e = { id: 'qe', pick: 45, sal: P.MINSAL * price(G.year) * 1.2, hist: [], ss: { gs: 50, min: 2100 }, age: 23, draftYear: G.year - 3 }; rkExpTag(e);
      // 두 시즌 평균
      const f = mk(25, 30, 1700); f.hist = [[G.year - 1, 70, 12, 0, 0, 0, 0, [70, 2400, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 55]]]; rkExpTag(f);
      G.phase = ph;
      ok('Q1', a.rkExp.sc === 'down' && near(a.rkExp.qo, Math.max(qoPickAmt(15), minPay(a, G.year + 1))) && !b2.rkExp.sc && b2.rkExp.qo > a.rkExp.qo, `5순위 미달 ${a.rkExp.qo.toFixed(2)} · 충족 ${b2.rkExp.qo.toFixed(2)}`);
      ok('Q2', c.rkExp.sc === 'up' && near(c.rkExp.qo, qoPickAmt(9)) && !d.rkExp.sc && d.rkExp.qo < c.rkExp.qo, `25순위 충족 ${c.rkExp.qo.toFixed(2)} · 미달 ${d.rkExp.qo.toFixed(2)}`);
      ok('Q3', e.rkExp.sc === 'up' && near(e.rkExp.qo, qoPickAmt(21)) && f.rkExp.st && f.rkExp.sc === 'up', `2라운드 충족 ${e.rkExp.qo.toFixed(2)} · 두 시즌 평균 충족 ${f.rkExp.st}`); }

    // ── ③ 재영입 금지 · ④ 트레이드 금지 기간 ──
    { const u = toReg(77, 9), o = (u + 3) % 30, p = G.teams[u].find(z => !z.tw && z.sal > 2 && z.years >= 1), rs = RNG.s;
      moveAsset(p, u, o); const ban = rqBan(p, u), r = tradeLegal(u, [G.teams[u].filter(z => !z.tw && z.sal > 0).sort((a, c) => a.sal - c.sal)[0].id], o, [p.id]);
      ok('R1', ban && !rqBan(p, (u + 1) % 30) && !r.ok && /다시 데려올 수 없/.test(r.msg) && RNG.s === rs, r.msg ? r.msg.slice(0, 60) : '');
      const g0 = G.year; G.year = g0 + 1; const nx = rqBan(p, u); G.year = g0;
      cutPlayer(o, p); ok('R2', !nx && rqSignBan(p, u) && !rqSignBan(p, (u + 1) % 30) && !!buyoutBlock(u, p), '다음 시즌엔 풀림 · 방출 뒤 1년 FA 재계약 금지');
      const f = G.fa.find(z => !z.tw && z.age < 34 && z !== p); markFA(f, u); f.team = u; f.sal = 1.5; f.years = 1; G.teams[u].push(f); const w = tradeBanX(f);
      const d0 = f.fasD; f.fasD = d0 - 200; const w2 = tradeBanX(f); f.fasD = d0;
      ok('T1', /트레이드/.test(w || '') && !!tradeBlockWhy(f) && !w2 === (dOrd() >= ordYMD(2026 + G.year, 12, 15)), (w || '').slice(0, 60));
      G.teams[u].splice(G.teams[u].indexOf(f), 1); }
    { previewLeague(4242, 'real'); startGame(4, 4242); G.phase = 'off'; G.t = 0; const q = G.teams[me()].find(z => !z.tw), sv = { rookie: q.rookie, pick: q.pick, draftYear: q.draftYear };
      Object.assign(q, { rookie: true, pick: 12, draftYear: G.year - 1 }); const w1 = tradeBanX(q); G.t = 3; const w2 = tradeBanX(q); G.t = 0; q.pick = 40; const w3 = tradeBanX(q); Object.assign(q, sv);
      ok('T2', /7월 31일/.test(w1 || '') && !w2 && !w3, `7월 1일 ${!!w1} · 8월 ${!!w2} · 2라운드 ${!!w3}`); }
    // ── ⑤ 아레나스 조항 · 맥스 105% ──
    { previewLeague(4242, 'real'); const k = price(G.year), all = Array.from({ length: 30 }, (_, t) => G.teams[t]).reduce((a, b) => a.concat(b), []);
      const y1 = all.find(p => yosOf(p) <= 2), y5 = all.find(p => yosOf(p) >= 5);
      ok('A1', near(arenasCap(y1, k), P.NTMLE * k) && arenasCap(y5, k) === Infinity, `${y1.name} ${yosOf(y1)}년 · ${y5.name} ${yosOf(y5)}년`);
      const st = all.filter(p => !p.tw && p.years === 1 && p.sal > 0).sort((a, b) => b.sal - a.sal)[0], base = (s => (s >= 10 ? .35 : s >= 7 ? .30 : .25))(yosAt(st, G.year + 1)) * P.CAP * price(G.year + 1);
      ok('M1', near(maxFor(st, G.year + 1), Math.max(base, st.sal * 1.05)), `${st.name} ${st.sal.toFixed(1)} → 맥스 ${maxFor(st, G.year + 1).toFixed(1)} (기본 ${base.toFixed(1)})`);
      const lo = all.find(p => !p.tw && p.years === 1 && p.sal > 0 && p.sal < 10); ok('M2', near(maxFor(lo, G.year + 1), (s => (s >= 10 ? .35 : s >= 7 ? .30 : .25))(yosAt(lo, G.year + 1)) * P.CAP * price(G.year + 1)), '보통 선수는 기본 맥스'); }

    // ── ⑥ 스트레치 ──
    { const u = toReg(7, 4);
      G.phase = 'off'; G.t = 1; const full = strPlan([10, 10]); G.t = 6;
      const late = strPlan([10, 10]), last = strPlan([10]); G.phase = 'reg';
      const mid = strPlan([12, 10, 8]);
      ok('S1', full.length === 5 && near(full[0], 4) && late.length === 4 && near(late[0], 10) && near(late[1], 10 / 3) && last === null && mid.length === 6 && near(mid[0], 12) && near(mid[1], 18 / 5), `7월 ${full.length}년 · 9월 뒤 [${late}] · 마지막 해 ${last}`);
      // 15% 한도: 이미 큰 스트레치가 있으면 막히고 일반 방출 계획 + 사유
      G.dead = G.dead || {}; G.dead[u] = [{ kind: 'stretch', amts: [0, .14 * capNow(), .14 * capNow()], name: 'x' }];
      const p = G.teams[u].filter(z => !z.tw && z.years >= 2 && z.sal > 4).sort((a, b) => b.sal - a.sal)[0], wp = waivePlan(p, 'stretch', null, u);
      const nR = G.teams[u].length, r = waive(p.id, 'stretch');
      ok('S2', !!strLimErr(u, [0, .02 * capNow()]) && !strLimErr(u, [0, .005 * capNow()]) && wp.noStr && !wp.stretch && !r.ok && G.teams[u].length === nR, (wp.noStr || '').slice(0, 50));
      G.dead[u] = []; const wp2 = waivePlan(p, 'stretch', null, u); ok('S3', wp2.stretch && near(wp2.amts[0], p.sal) && wp2.amts.length === 2 * (p.years - 1) + 2, `시즌 중 스트레치 올해 ${wp2.amts[0].toFixed(2)} 그대로 · ${wp2.amts.length}년`); }

    // ── ⑦ 로스터 14명 ──
    { const u = toReg(55, 12), R = G.teams[u]; while (R.length > 13) { const p = R.filter(z => !z.tw).sort((a, b) => a.sal - b.sal)[0]; cutPlayer(u, p); }
      G.rmin = null; rminTick(); const warn = G.rmin && /14명/.test(msgs()); const d0 = G.rmin.d; G.rmin.d = d0 - 13; rminTick(); const n13 = R.length; G.rmin.d = d0 - 14; rminTick();
      ok('N1', warn && n13 === 13 && R.length === 14 && !G.rmin && R[R.length - 1].years === 1, `경고 ${!!warn} · 13일째 ${n13}명 · 14일째 ${R.length}명 (${R[R.length - 1].name})`); }

    // ── ⑧ UI 문구 ──
    { const u = toReg(7, 4); const p = G.teams[u].find(z => !z.tw && z.years >= 2 && z.sal > 4); const I = waiveInfo(p);
      const t = [I.st.noStr || '', dumpMsg({ name: p.name }, I.st), rqWhy(p, u), tradeBanX(Object.assign({}, p, { fasD: dOrd(), fasY: G.year })) || ''].join(' ');
      ok('U1', !/ovr|실제|확률/i.test(t) && t.length > 20, t.slice(0, 80)); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
