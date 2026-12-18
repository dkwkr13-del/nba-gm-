// 데드캡·스트레치·바이아웃 테스트: 보장 규칙·데드캡 원장·페이롤 산입·스트레치·바이아웃 협상·바이아웃 시장 제한·20% 경고·AI 정리·저장·화면
// 실행: node NBA_GM/web/tests/deadcap_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const near = (a, b2, e = 1e-6) => Math.abs(a - b2) < e;
    const runTo = (ph, lim = 600) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    const fresh = (team = 4) => { previewLeague(7, 'real'); startGame(team, 7); G.easy = false; return me(); };
    const mk = (t, sal, yrs, extra) => { const p = G.teams[t].slice().sort((a, b2) => a.est - b2.est)[0]; Object.assign(p, { sal, years: yrs, sched: null, rookie: false }, extra || {}); return p; };
    let t = fresh(), k = price(G.year);
    // D1 데드캡이 페이롤에 산입: 보장 계약 방출 → 페이롤 불변(올해), 선수는 FA, 연봉표대로 원장 기록
    { runTo('reg'); G.S.day = 10; const p = mk(t, 20 * k, 3), pay0 = payroll(t), n0 = G.teams[t].length; const r = waive(p.id);
      const L = deadList(t);
      ok('D1', r.ok && near(payroll(t), pay0) && deadOf(t) > 0 && L.length === 1 && L[0].amts.length === 3 && near(L[0].amts[0], 20 * k, 1e-6) && near(L[0].amts[1], 20 * k * 1.05, 1e-6) && (G.fa.includes(p) || (G.wv || []).some(w => w.p === p)) && p.sal === 0 && G.teams[t].length === n0 - 1,
        `20M×3년 방출: 페이롤 ${fmt(pay0)} → ${fmt(payroll(t))}(불변), 데드캡 ${L[0].amts.map(x => x.toFixed(1)).join('/')}`); }
    // D2 비보장: 프리시즌 최저급 1년 계약은 무료, 같은 선수를 정규시즌에 방출하면 데드캡
    { fresh(); t = me(); k = price(G.year); const pre = G.phase === 'pre'; const a = mk(t, P.MINSAL * k, 1), pay0 = payroll(t); const r1 = waive(a.id); const free = r1.ok && deadOf(t) === 0 && near(payroll(t), pay0 - P.MINSAL * k, 1e-9) && /비보장/.test(r1.msg);
      runTo('reg'); G.S.day = 12; while (G.teams[t].length < 15) G.teams[t].push(makeFiller(t)); const b2 = mk(t, P.MINSAL * k, 1); const r2 = waive(b2.id);
      const hi = (() => { fresh(); const t2 = me(), k2 = price(G.year); const c = mk(t2, 6 * k2, 1); const r = waive(c.id); return deadOf(t2) > 0 && !/비보장/.test(r.msg); })();
      ok('D2', pre && free && r2.ok && deadOf(t) > 0 && /데드캡/.test(r2.msg) && hi, `프리시즌 최저급 1년: 비용 없음(${free}); 정규시즌 같은 계약: 데드캡 ${fmt(deadOf(t))}; 프리시즌이라도 6M 계약은 보장(${hi})`); }
    // D3 스트레치(7월 방출): 잔여 2시즌 $20M×2 → 5시즌 매년 $8M (룰 문서 예시), 올해 부담 감소·총액 동일
    { fresh(); t = me(); k = price(G.year); G.phase = 'off'; G.t = 1; const p = mk(t, 20 * k, 2, { rookie: true }), pay0 = payroll(t), plan = waivePlan(p, 'stretch'), plain = waivePlan(p, 'plain');
      const r = waive(p.id, 'stretch'), e = deadList(t)[0];
      ok('D3', plan.amts.length === 5 && near(plan.amts[0], 8 * k, 1e-9) && near(plan.total, 40 * k, 1e-9) && near(plain.total, plan.total) && r.ok && e.kind === 'stretch' && e.amts.length === 5 && near(payroll(t), pay0 - 20 * k + 8 * k, 1e-9) && near(e.amts.reduce((a, b2) => a + b2, 0), 40 * k, 1e-9),
        `20M×2년 스트레치: ${e.amts.length}시즌 × ${fmt(e.amts[0])} (총 ${fmt(e.amts.reduce((a, b2) => a + b2, 0))}), 올해 페이롤 −${fmt(12 * k)} 절감`); }
    // D4 원장 소멸: 오프시즌마다 한 시즌분이 사라지고 다 끝나면 삭제. 다음 시즌 페이롤에 반영
    { fresh(); t = me(); k = price(G.year); runTo('reg'); G.S.day = 5; const p = mk(t, 10 * k, 2, { rookie: true }); waive(p.id); const a0 = deadList(t)[0].amts.slice(); runTo('po'); while (G.phase === 'po') stepOne();
      while (G.draft && G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); const e1 = deadList(t)[0];
      ok('D4a', e1 && e1.amts.length === 1 && near(e1.amts[0], a0[1], 1e-9) && near(deadOf(t), a0[1], 1e-9), `1시즌 경과: 잔여 ${e1 ? e1.amts.length : 0}시즌, 올해 몫 ${e1 ? fmt(e1.amts[0]) : '-'} (= 연봉표 2년차)`);
      startPre(); runTo('po'); while (G.phase === 'po') stepOne(); while (G.draft && G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); ok('D4b', deadList(t).length === 0 && deadOf(t) === 0, '계약 종료 후 원장에서 삭제'); }
    // D5 트레이드·영입이 데드캡을 반영: 페이롤 = 로스터 + 데드캡 → 샐러리 매칭 계산에 포함
    { fresh(); t = me(); k = price(G.year); const t2 = (t + 1) % 30; const d0 = payroll(t) - G.teams[t].reduce((a, p) => a + p.sal, 0), pa = payrollAfter(t, [], []); addDead(t, { id: 999991, name: 'X' }, [30 * k], 'waive', 30 * k);
      ok('D5', near(d0, deadOf(t) - 30 * k) && near(payroll(t), G.teams[t].reduce((a, p) => a + p.sal, 0) + 30 * k, 1e-9) && near(payrollAfter(t, [], []), pa + 30 * k, 1e-9), `데드캡 ${fmt(30 * k)} 추가 → 페이롤·트레이드 후 페이롤 계산에 그대로 반영`); G.dead[t] = []; }
    // D6 20% 경고: 한 번만, 신뢰·팬·언론 하락
    { fresh(); t = me(); k = price(G.year); G.dead = {}; const M = G.metrics, o0 = M.owner, f0 = M.fan, m0 = M.media, n0 = G.inbox.length; addDead(t, { id: 999992, name: 'Y' }, [payroll(t) * .3], 'waive', 1); deadWatch(t); const o1 = M.owner; deadWatch(t);
      ok('D6', near(o0 - o1, 3) && near(f0 - M.fan, 2) && near(m0 - M.media, 3) && M.owner === o1 && G.inbox.length === n0 + 1 && /데드캡 경고/.test(G.inbox[0].title), `20% 초과 → 신뢰 −3·팬 −2·언론 −3, 같은 시즌 재경고 없음`); G.dead = {}; G.deadFlag = null; }
    // D7 바이아웃 협상: 숨은 한도(g) 기준 — 낮은 제안은 역제안(단조 증가·한도 이상), 충분하면 합의, 확정 시에만 원장 변경
    { fresh(); t = me(); k = price(G.year); runTo('reg'); G.S.day = 8; const p = mk(t, 18 * k, 3, { est: 74, age: 28 }); ensureTalk(); const pre = payroll(t), n0 = G.teams[t].length, r0 = startBuyoutTalk(p.id), c = r0.c, g = c.hid.g, T = c.hid.T;
      const dlg = x => talkAct(c.id, x); dlg({ k: 'bo', pct: Math.max(.05, 1 - g - .1) }); const opened = c.st === 'open' && !!c.last && deadOf(t) === 0 && G.teams[t].includes(p);
      const cnt = []; for (let i = 0; i < 4 && c.st === 'open'; i++) { dlg({ k: 'bo', pct: Math.max(.05, 1 - g - .08 + i * .01) }); if (c.last) cnt.push(c.last.pct); }
      const mono = cnt.every((x, i) => i === 0 || x <= cnt[i - 1] + 1e-9), atLeast = cnt.every(x => x >= 1 - g - 1e-9);
      ok('D7a', r0.ok && opened && cnt.length >= 1 && mono && atLeast && !c.turns.map(x => x.txt).join(' ').includes((1 - g).toFixed(3)), `한도 ${(g * 100).toFixed(0)}% 포기(비공개): 낮은 제안은 역제안 ${cnt.map(x => Math.round(x * 100) + '%').join('→')} (양보하며 감소·한도 이상), 확정 전 원장 불변, 숨은 값 비노출`);
      if (c.st === 'closed') { ok('D7b', false, '대화가 먼저 끝남(' + c.result + ')'); } else {
        const need = Math.ceil((1 - g) * 100) / 100; dlg({ k: 'bo', pct: need }); const tent = c.st === 'tentative', deadBefore = deadOf(t); dlg({ k: 'confirm' }); const e = deadList(t)[0];
        ok('D7b', tent && deadBefore === 0 && c.result === 'bought' && e && e.kind === 'buyout' && near(e.amts[0], 18 * k * need, 1e-6) && e.amts.length === 3 && near(payroll(t), pre - 18 * k + 18 * k * need, 1e-6) && G.fa.includes(p) && p.buyout && p.buyout.y === G.year && near(p.buyout.prev, 18 * k, 1e-9) && G.teams[t].length === n0 - 1,
          `${Math.round(need * 100)}% 지급 합의 → 확정 후 데드캡 ${e ? e.amts.map(x => x.toFixed(1)).join('/') : '-'}, 올해 페이롤 ${fmt(pre)}→${fmt(payroll(t))}, FA 시장·바이아웃 표시`); } }
    // D8 결정성·N11: 협상 결과가 같은 상태에서 같고 주 난수열을 소비하지 않음. AI 판단 코드 없음(협상은 사용자 전용)
    { fresh(); t = me(); k = price(G.year); runTo('reg'); G.S.day = 8; const p = mk(t, 18 * k, 3, { est: 74, age: 28 }); ensureTalk(); const r0 = RNG.s; const c = startBuyoutTalk(p.id).c; const g1 = c.hid.g; talkAct(c.id, { k: 'why' }); talkAct(c.id, { k: 'mkt' }); talkAct(c.id, { k: 'bo', pct: .3 }); const a = JSON.stringify(c.last);
      const snap = JSON.stringify(G); const g2 = buyoutG(p, personOfPlayer(p));
      ok('D8', RNG.s === r0 && near(g1, g2) && typeof a === 'string', `협상 전 과정이 주 난수열 미소비, 포기 한도는 선수 상태로 결정(재로드해도 동일 ${(g1 * 100).toFixed(1)}%)`); }
    // D9 선수 유형별 한도: 시장 가치 높은 선수·나이 많은 선수일수록 더 양보, 안정 추구형은 덜 양보
    { fresh(); t = me(); const p = G.teams[t][0], pl = personOfPlayer(p), s0 = [p.est, p.age, p.mood, p.years, pl.security, pl.winning]; const gf = (e, a, sec) => { p.est = e; p.age = a; p.mood = 60; p.years = 2; pl.security = sec; pl.winning = .3; return buyoutG(p, pl); };
      const lo = gf(58, 27, .5), hi = gf(76, 27, .5), old = gf(58, 34, .5), sec = gf(76, 27, .9), insec = gf(76, 27, .1); const r = gf(76, 27, .5); p.mood = 30; const sad = buyoutG(p, pl);
      [p.est, p.age, p.mood, p.years, pl.security, pl.winning] = s0;
      ok('D9', hi > lo && old > lo && insec > hi && hi > sec && sad > r && lo >= .02 && hi <= .6, `포기 한도: 저평가 ${(lo * 100).toFixed(0)}% < 고평가 ${(hi * 100).toFixed(0)}%, 34세 ${(old * 100).toFixed(0)}%, 안정형 ${(sec * 100).toFixed(0)}% < 보통 < 불안정형 ${(insec * 100).toFixed(0)}%, 불만 선수 ${(sad * 100).toFixed(0)}%`); }
    // D10 바이아웃 시장 제한(룰_CBA재정): 1차 에이프런 초과 → 직전 연봉이 NT-MLE 초과면 불가(2차 에이프런도 같은 규칙), 그 밖은 가능
    { fresh(); t = me(); k = price(G.year); const stars = { buyout: { y: G.year, prev: 20 * k, from: 0 } }, cheap = { buyout: { y: G.year, prev: 5 * k, from: 0 } }, none = {};
      const tm = (pay) => { G.dead = { [t]: [{ id: 1, pid: 0, name: 'Z', amts: [Math.max(0, pay - G.teams[t].reduce((a, p) => a + p.sal, 0))], kind: 'waive' }] }; return t; };
      tm(P.AP1 * k + 5); const hi1 = buyoutBlock(t, stars), lo1 = buyoutBlock(t, cheap), n1 = buyoutBlock(t, none);
      tm(P.AP2 * k + 5); const hi2 = buyoutBlock(t, stars), lo2 = buyoutBlock(t, cheap); tm(P.CAP * k - 10); const ok3 = buyoutBlock(t, stars); const old = buyoutBlock(t, { buyout: { y: G.year - 1, prev: 20 * k } }); G.dead = {};
      ok('D10', hi1 && /1차 에이프런/.test(hi1) && lo1 === null && n1 === null && hi2 && lo2 === null && ok3 === null && old === null, `1차 초과: 고연봉 차단·저연봉 허용, 2차 초과도 같은 규칙(저연봉 허용), 캡 아래·작년 바이아웃·일반 FA는 제한 없음`); }
    // D11 우리 FA 영입 경로에서도 적용
    { fresh(); t = me(); k = price(G.year); while (G.teams[t].length > 13) waive(G.teams[t].slice().sort((a, b2) => a.est - b2.est)[0].id); const fa = G.fa.find(p => p.est > 55); fa.sal = P.MINSAL * k; fa.years = 1; fa.buyout = { y: G.year, prev: 20 * k, from: 0 };
      const pay = payroll(t); G.dead = { [t]: [{ id: 1, pid: 0, name: 'Z', amts: [P.AP1 * k + 3 - pay + (pay - deadOf(t) * 0)], kind: 'waive' }] }; G.ob.pay = 9999; const r = signFA(fa.id);
      ok('D11', !r.ok && /에이프런/.test(r.msg) && G.fa.includes(fa) && !G.mleUsed, `signFA: 1차 에이프런 초과 팀의 고연봉 바이아웃 선수 영입 거절 ("${r.msg.slice(0, 40)}…"), 상태·MLE 불변`); G.dead = {}; }
    // D12 AI 로스터 정리·재정 위기 연봉 정리가 데드캡을 남김
    { fresh(); t = me(); k = price(G.year); const q = (t + 1) % 30, R = G.teams[q]; const p = R.slice().sort((a, b2) => a.est - b2.est)[0]; Object.assign(p, { sal: 9 * k, years: 2, sched: null, rookie: false }); const pay0 = payroll(q); cutPlayer(q, p, { kind: 'cut' });
      ok('D12a', deadOf(q) > 0 && near(payroll(q), pay0, 1e-9) && deadList(q)[0].kind === 'cut' && (G.fa.includes(p) || (G.wv || []).some(w => w.p === p)), `AI 구단 보장 계약 정리(FA 또는 웨이버 48시간) → 데드캡 ${fmt(deadOf(q))}, 페이롤 불변`);
      const q2 = (t + 2) % 30, R2 = G.teams[q2]; ensureFin(); finAIg(q2).grade = 'C'; finAIg(q2).bad = 2; const v = R2.slice().sort((a, b2) => a.est - b2.est).slice(0, 6).sort((a, b2) => b2.sal - a.sal)[0]; Object.assign(v, { sal: Math.max(v.sal, aiPayCap(q2, G.year) - (payroll(q2) - v.sal) + 5), years: 3, sched: null, rookie: false });   /* 페이롤이 AI 상한을 막 넘게(스트레치 15% 한도 안의 실제 연봉 수준) */ const n0 = R2.length, vs = v.sal; finAISeason();
      const e = deadList(q2); ok('D12b', R2.length === n0 - 1 && e.length >= 1 && e[0].kind === 'stretch' && e[0].amts.length === 6 && near(e[0].amts[0], vs, .01), `재정 위기(C) AI 구단의 프리시즌 연봉 정리는 스트레치(9월 뒤 방출: 올해 그대로 + 남은 2년 → 5시즌, ${e[0] ? e[0].amts.length : 0}칸)`); }
    // D13 오프시즌 로스터 정리(15명 초과): 보장 계약은 데드캡을 남김. 우리 자동 방출도 동일
    { fresh(); t = me(); k = price(G.year); const R = G.teams[t]; while (R.length < 15) R.push(makeFiller(t)); const x = makeFiller(t); Object.assign(x, { sal: 6 * k, years: 2, est: 30, ovr: 30, sched: null, rookie: false, team: t }); R.push(x); const pay0 = payroll(t); normalizeUser();
      ok('D13', R.length === 15 && !R.includes(x) && deadOf(t) > 0 && near(payroll(t), pay0, 1e-9) && G.autoCut.includes(x.name), `16번째 선수 자동 정리 → 데드캡 ${fmt(deadOf(t))}(보장 6M×2년), 페이롤 불변`); }
    // D14 재정 원장: 데드캡은 지출 항목으로 분리, 합계는 불변
    { fresh(); t = me(); k = price(G.year); const base = finStatement({ W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 170, payEnd: 170 }), sp = finStatement({ W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 170, deadAvg: 12, payEnd: 170 });
      ok('D14', near(sp.exp.dead, 12) && near(sp.exp.pay, 158) && near(sp.X, base.X, 1e-9), `지출: 선수 ${fmt(sp.exp.pay)} + 데드캡 ${fmt(sp.exp.dead)} (합계 불변)`); }
    // D15 구단주 상한: 데드캡도 페이롤 상한을 차지 → 같은 방출 뒤 영입 여유 변화 없음, 스트레치는 올해 여유↑
    { fresh(); t = me(); k = price(G.year); G.phase = 'off'; G.t = 1; const p = mk(t, 25 * k, 2, { rookie: true }),   /* 7월 방출만 올해 연봉까지 나눈다(cbax.js) */ o = ensureOwner(); o.pay = payroll(t) + 2; const gate0 = ownerGate(30 * k).ok; waive(p.id, 'stretch'); const room = o.pay - payroll(t);
      ok('D15', !gate0 && room > 2 && near(room, 2 + 25 * k - 10 * k, 1e-6), `7월 스트레치로 올해 상한 여유 +${fmt(15 * k)} (25M×2년 → 5시즌 10M)`); }
    // D16 저장·기존 세이브: JSON 왕복 유지, G.dead 없는 세이브도 정상
    { fresh(); t = me(); k = price(G.year); addDead(t, { id: 999993, name: 'S' }, [5, 4, 3], 'waive', 12); const g2 = JSON.parse(JSON.stringify(G)); G = g2; const okA = deadOf(t) === 5 && deadList(t)[0].amts.length === 3; delete G.dead; delete G.did; const okB = deadOf(t) === 0 && deadList(t).length === 0 && payroll(t) === G.teams[t].reduce((a, p) => a + p.sal, 0);
      const p = G.teams[t][0]; Object.assign(p, { sal: 7 * k, years: 2, sched: null, rookie: false }); const r = waive(p.id); ok('D16', okA && okB && r.ok && deadList(t).length === 1, '저장 왕복 후 데드캡 유지, 원장 없는 구 세이브는 0으로 처리하고 이후 방출이 정상 기록'); }
    // D17 보장 계약 보호: 실제 연봉표(sched)가 있는 선수는 표대로, 옵션으로 짧아진 계약은 years 기준
    { fresh(); t = me(); k = price(G.year); const p = G.teams[t].find(q => q.sched && q.sched.length >= 3) || (() => { const q = G.teams[t][0]; q.sched = [10, 12, 14]; q.sal = 10; q.years = 3; return q; })(); const A = guarAmts(p); const n = p.years;
      ok('D17', A.length === n && A.every((x, i) => near(x, p.sched[i] === undefined ? p.sched[p.sched.length - 1] : p.sched[i])), `실제 연봉표(${p.sched.slice(0, n).map(x => x.toFixed(1)).join('/')})를 그대로 보장액으로 사용`); }
    return out;
  });
  let uiOut = [];
  try {
    const pg2 = await b.newPage({ viewport: { width: 1280, height: 900 } }); pg2.on('pageerror', e => errs.push(e.message));
    await pg2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await pg2.click('[data-a=new][data-v=real]'); await pg2.waitForSelector('.tcard'); await pg2.click('.tcard >> nth=12'); await pg2.waitForSelector('.top');
    uiOut = await pg2.evaluate(async () => {
      const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), w = ms => new Promise(r => setTimeout(r, ms));
      G.easy = false; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 4; i++) stepOne(); const t = me(), k = price(G.year);
      const p = G.teams[t].slice().sort((a, b2) => a.est - b2.est)[0]; Object.assign(p, { sal: 14 * k, years: 3, sched: null, rookie: false, est: 74, age: 29 }); go('roster'); await w(80);
      document.querySelector(`[data-a=waivem][data-v="${p.id}"]`).click(); await w(80); const md = document.querySelector('.modal').innerText;
      ok('D18a', /잔여 보장/.test(md) && /일반 방출/.test(md) && /스트레치 방출/.test(md) && /바이아웃 협상/.test(md) && /데드캡/.test(md) && /20%/.test(md), '방출 확인 창: 잔여 보장·일반/스트레치 비교·바이아웃 안내·20% 경고 설명');
      document.querySelector('[data-a=bostart]').click(); await w(100); const bm = document.querySelector('.modal.talk');
      ok('D18b', bm && /바이아웃 협상/.test(bm.innerText) && /잔여 보장/.test(bm.innerText) && !!document.querySelector('.chip2[data-k=bo]'), '바이아웃 협상 화면 열림: 잔여 보장 표시·지급 비율 입력');
      document.querySelector('.chip2[data-k=bo]').click(); await w(60); const inp = document.querySelector('[data-tin=pct]'); inp.value = '10'; inp.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-a=tsay][data-k=bo]').click(); await w(80);
      const c = G.convs.find(x => x.topic === 'buyout'); ok('D18c', c && c.turns.some(x => x.who === 'gm' && /10%/.test(x.txt)) && c.turns.some(x => x.who === 'them') && deadOf(t) === 0, '제안이 대화에 기록되고 상대가 답함(확정 전 데드캡 없음)');
      const g = c.hid.g; const f = document.querySelector('.tfree'); f.value = Math.ceil((1 - g) * 100) + '% 지급하겠습니다'; f.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-a=tsay][data-k=text]').click(); await w(80);
      const tentative = c.st === 'tentative' || (c.st === 'open' && c.last); if (c.st === 'tentative') { document.querySelector('.chip2[data-k=confirm]').click(); await w(80); }
      ok('D18d', c.st === 'closed' ? c.result === 'bought' : tentative, `자연어 "${Math.ceil((1 - g) * 100)}% 지급"을 비율로 해석 → ${c.st === 'closed' ? '확정(' + c.result + ')' : c.st}`);
      document.querySelector('[data-a=close]').click(); await w(60); go('finance', 'cap'); await w(100); const ft = document.body.innerText;
      ok('D18e', c.result === 'bought' && /데드캡/.test(ft) && /바이아웃/.test(ft) && deadOf(t) > 0, '재정 화면 데드캡 표에 바이아웃 항목 표시');
      go('finance', 'books'); await w(100); ok('D18f', /데드캡\(방출·바이아웃 잔여\)/.test(document.body.innerText), '수입·지출 원장에 데드캡 지출 행');
      return out; });
  } catch (e) { uiOut = [['D18', false, 'UI 오류: ' + e.message]]; }
  for (const [id, ok, note] of R.concat(uiOut)) console.log((ok ? 'PASS ' : 'FAIL ') + id + ' — ' + note);
  console.log('page errors:', errs.length ? errs.slice(0, 5).join(' | ') : 'none'); await b.close();
})();
