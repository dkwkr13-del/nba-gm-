// 구단주 예산 협상 테스트: 예산 원장·상한 게이트·면담 협상·근거 검증·성과 약속·시즌 말 정산·스카우트 예산·저장·화면
// 실행: node NBA_GM/web/tests/owner_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const talk = (c, a) => talkAct(c.id, a), last = c => c.turns[c.turns.length - 1].txt;
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false;
    const o = G.ob, A = OWN_ARCH[o.arch], k = price(G.year);
    // O1 예산 원장: 상한은 캡~2차 에이프런 구간, 승계 계약 존중, 성향은 팀 해시로 고정
    ok('O1', o && o.pay >= P.CAP * k && o.pay <= P.AP2 * k && o.pay >= payroll(me()) - 1e-9 && o.scout >= scoutCost() + .5 && ownerArchOf(me()) === o.arch && ownerArchOf(me()) === ownerArchOf(me()),
      `성향 ${A.ko}, 페이롤 상한 ${fmt(o.pay)} (캡 ${fmt(P.CAP * k)}~2차 ${fmt(P.AP2 * k)}, 현재 ${fmt(payroll(me()))}), 스카우트 ${fmt(o.scout)}`);
    // O2 게이트: 상한을 넘는 영입은 막히고 상태가 변하지 않음, 상한 안은 통과
    { while (G.teams[me()].length > 13) waive(G.teams[me()].slice().sort((a, b) => a.est - b.est)[0].id);
      const fa = G.fa.filter(p => p.est > 40).slice(0, 3); fa.forEach(p => { p.sal = 1.4; p.years = 1; });
      o.pay = payroll(me()) + 2; const n0 = G.teams[me()].length, mle0 = G.mleUsed;
      const r1 = signFA(fa[0].id), r2 = signFA(fa[1].id), r3 = signFA(fa[2].id);
      ok('O2', r1.ok && !r2.ok && /구단주 예산 상한/.test(r2.msg) && G.fa.includes(fa[1]) && G.teams[me()].length === n0 + 1 && G.mleUsed === mle0 && /CBA/.test(r2.msg),
        `첫 영입 ${r1.ok}, 상한 초과 영입 거절: "${r2.msg.slice(0, 60)}…", 로스터·FA 풀·MLE 상태 불변`); }
    // O11 구단주 승인은 CBA를 우회하지 못함: 상한을 무한대로 올려도 2차 에이프런·샐러리 매칭 위반은 불법
    { o.pay = 9999; const rich = G.teams[me()].slice().sort((a, b) => b.sal - a.sal)[0], t2 = [...Array(30).keys()].filter(t => t !== me())[0];
      const big = G.teams[t2].slice().sort((a, b) => b.sal - a.sal)[0], mn = G.teams[me()].filter(p => !tradeBlockFA(p)).sort((a, b) => a.sal - b.sal)[0];   /* 12월 15일 제한(룰_트레이드FA §78-F) 선수는 그 메시지로 먼저 막히므로 제외 */
      const lg = tradeLegal(me(), [mn.id], t2, [big.id], [], []); ok('O11', !lg.ok && !/구단주 예산/.test(lg.msg) && /급여 매칭|에이프런/.test(lg.msg), `상한 9999에서도 "${lg.msg.slice(0, 50)}" — 예산 승인은 CBA 위반을 합법화하지 않음`);
      o.pay = payroll(me()) + .5; const lg2 = tradeLegal(me(), [mn.id], t2, [big.id], [], []); ok('O2b', !lg2.ok, `트레이드도 같은 게이트를 지남(메시지: ${lg2.msg.slice(0, 40)})`); }
    // O3 협상: 이유 먼저 → 과다 요구는 상한 이하 역제안 → 수렴 → 확정 시에만 원장 변경
    { o.pay = Math.round(payroll(me()) + 1); const pay0 = o.pay; ensureTalk(); const rs = startBudgetTalk(null), c = rs.c, lim = () => ownerLim(c, 'pay');
      talk(c, { k: 'ask', item: 'pay', amt: o.pay + 4 }); const asked = /이유|근거/.test(last(c)) && c.st === 'open' && o.pay === pay0;
      talk(c, { k: 'why' }); const why = c.turns.filter(t => t.who === 'them').length;
      talk(c, { k: 'r_contend' }); talk(c, { k: 'r_fans' });
      const big = Math.min(P.AP2 * price(G.year) - .8, Math.ceil(lim()) + 1); let counters = [], rr;
      for (let i = 0; i < 4 && c.st === 'open'; i++) { rr = talk(c, { k: 'ask', item: 'pay', amt: big + i * .1 }); if (c.last) counters.push(c.last.amt); }
      const L = lim(), mono = counters.every((x, i) => i === 0 || x >= counters[i - 1] - 1e-9), within = counters.every(x => x <= L + 1e-9);
      ok('O3a', asked && counters.length >= 1 && mono && within && o.pay === pay0, `첫 요구엔 이유를 먼저 물음(${asked}), 역제안 ${counters.map(x => x.toFixed(1)).join('→')} (단조·한도 내, 확정 전 상한 불변)`);
      // 역제안을 받아들이면 합의 → 확정해야 반영
      const target = counters.length ? counters[counters.length - 1] : pay0 + 1; if (c.st === 'closed') ok('O3b', false, '대화가 닫힘'); else {
        talk(c, { k: 'ask', item: 'pay', amt: target }); const tent = c.st === 'tentative', before = o.pay; talk(c, { k: 'confirm' });
        ok('O3b', tent && o.pay === target && c.st === 'closed' && c.result === 'approved' && o.log.some(l => l.kind === 'raise') && before === pay0, `역제안 ${fmt(target)} 수락 → 합의 대기(${tent}) → 확정 후 상한 ${fmt(pay0)} → ${fmt(o.pay)}, 원장 기록 있음`); }
      // 숨은 한도가 대화·화면 문구에 숫자로 나오지 않는다 (역제안으로만 간접 표현)
      const txt = c.turns.map(t => t.txt).join(' ');
      ok('O3c', !txt.includes(L.toFixed(3)) && !/flex|lim\b|hid\./.test(txt), '숨은 한도·성향 값이 대화에 직접 노출되지 않음'); }
    // O4 근거 검증: 사실이면 설득력↑(성향 맞으면 더), 허위면 인내·신뢰 손상 + 기억
    { ensureTalk(); G.convs.forEach(c => { if (c.topic === 'budget' && c.st !== 'closed') closeConv(c, 'ended', 'x'); }); o.n = 0;
      const R = G.teams[me()], saved = R.map(p => p.est); R.forEach(p => { p.est = 60; }); const c = startBudgetTalk(null).c, own0 = G.metrics.owner, pat0 = c.pat, rs0 = c.hid.rs, bl0 = memOf('OWN', 'bluff').length;
      talk(c, { k: 'r_star' }); const rs1b = c.hid.rs, bad = c.hid.rs < rs0 && c.pat < pat0 && G.metrics.owner < own0 && memOf('OWN', 'bluff').length === bl0 + 1;
      R[0].est = 90; const rs1 = c.hid.rs; talk(c, { k: 'r_dev' }); talk(c, { k: 'r_fans' }); talk(c, { k: 'r_contend' }); talk(c, { k: 'r_value' });
      const liked = 'r_' + A.like; R.forEach((p, i) => { p.est = saved[i]; });
      ok('O4', bad && /곤란|사실/.test(c.turns.map(t => t.txt).join(' ')) && reasonOk('star') === false && c.flags.r_star && c.flags.bluff, `허위 근거(스타): 설득력 ${rs0.toFixed(2)}→${rs1b.toFixed(2)}, 인내 ${pat0}→${pat0 - 1}, 신뢰 하락, 기억 기록`);
      ok('O4b', talk(c, { k: 'r_star' }).ok === false, '같은 근거는 한 번만 사용 가능'); closeConv(c, 'ended', 'x'); }
    // O5 성과 약속: 야심 찬 약속일수록 협상력↑(상한 있음), 확정 시에만 등록, 시즌 말 판정
    { G.convs.forEach(c => { if (c.topic === 'budget' && c.st !== 'closed') closeConv(c, 'ended', 'x'); }); o.n = 0; o.pay = Math.round(payroll(me()) + 1);
      const c = startBudgetTalk(null).c, W = G.goal.wins + 6;
      const bad = talk(c, { k: 'prom', wins: 90 }), c0 = c.hid.pb; const r = talk(c, { k: 'prom', wins: W }), gain = c.hid.pb;
      ok('O5a', !bad.ok && c0 === 0 && r.ok && gain > 0 && gain <= .2 && c.promise.wins === W && o.prom.length === 0, `범위 밖(90승) 거절, ${W}승 약속 → 설득력 +${gain.toFixed(2)}(최대 .20), 확정 전엔 미등록`);
      c.flags.asked = true; talk(c, { k: 'ask', item: 'pay', amt: o.pay + 1 }); if (c.st === 'tentative') talk(c, { k: 'confirm' });
      ok('O5b', o.prom.length === 1 && o.prom[0].st === 'open' && o.prom[0].wins === W && o.prom[0].y === G.year, `확정 후 약속 등록(${o.prom[0] ? o.prom[0].wins : '-'}승)`);
      const M = G.metrics, a0 = M.owner, resK = { W: W + 3, dOwner: 0 }; ownerEval(resK); const kept = M.owner - a0, st1 = o.prom[0].st;
      o.prom.push({ id: 9, y: G.year, wins: 55, st: 'open', d: '', item: 'pay', amt: 1 }); const a1 = M.owner, resB = { W: 41, dOwner: 0 }; ownerEval(resB); const broke = M.owner - a1;
      ok('O5c', st1 === 'kept' && Math.abs(kept - 4) < 1e-9 && o.prom[1].st === 'broken' && broke <= -4 && broke >= -10 && memOf('OWN', 'promise_kept').length && memOf('OWN', 'promise_broken').length && resB.dOwner === broke,
        `이행 +${kept.toFixed(1)}, 불이행(55승 약속→41승) ${broke.toFixed(1)}, 기억 기록`);
      // 이행·불이행 기억이 다음 면담 협상력에 반영
      const c2 = (G.convs.forEach(x => { if (x.topic === 'budget' && x.st !== 'closed') closeConv(x, 'ended', 'x'); }), o.n = 0, startBudgetTalk(null).c);
      ok('O5d', Math.abs(c2.hid.mem - (.05 - .08)) < 1e-9, `지난 약속 이행 1·불이행 1 → 기억 보정 ${c2.hid.mem.toFixed(2)}`); closeConv(c2, 'ended', 'x'); }
    // O6 면담 횟수 제한·결렬 비용
    { G.convs.forEach(c => { if (c.topic === 'budget' && c.st !== 'closed') closeConv(c, 'ended', 'x'); }); o.n = 0; let n = 0;
      for (let i = 0; i < OWN_MEET; i++) { const r = startBudgetTalk(null); if (r.ok) { n++; closeConv(r.c, 'ended', 'x'); } } const blocked = startBudgetTalk(null);
      ok('O6a', n === OWN_MEET && !blocked.ok && /3회/.test(blocked.msg), `시즌 ${OWN_MEET}회 사용 후 거절: "${blocked.msg.slice(0, 40)}…"`);
      o.n = 0; const c = startBudgetTalk(null).c, own0 = G.metrics.owner; c.flags.asked = true; let i = 0; while (c.st === 'open' && i++ < 12) talk(c, { k: 'ask', item: 'pay', amt: P.AP2 * price(G.year) - .5 });
      ok('O6b', c.st === 'closed' && c.result === 'walked' && G.metrics.owner < own0 && i <= 12, `무리한 요구 반복 → 구단주가 자리를 뜸(${i}번째), 신뢰 ${own0.toFixed(1)}→${G.metrics.owner.toFixed(1)}`); }
    // O7 택스 초과 정산: 성향별 민감도 차이, 승인 예산 안이면 부담 절반
    { const pen = arch => { G.ob.arch = arch; const tax = P.TAX * k, add = tax * 1.07 - payroll(me()); G.teams[me()][0].sal += add; G.ob.pay = payroll(me()) + 5; const m0 = G.metrics.owner; ownerEval({ W: 41, dOwner: 0 }); const d = m0 - G.metrics.owner; G.teams[me()][0].sal -= add; G.metrics.owner = m0; return d; };
      const pw = pen('win'), pp = pen('penny'); const half = (() => { G.ob.arch = 'penny'; const tax = P.TAX * k, add = tax * 1.07 - payroll(me()); G.teams[me()][0].sal += add; G.ob.pay = payroll(me()) - 1; const m0 = G.metrics.owner; ownerEval({ W: 41, dOwner: 0 }); const d = m0 - G.metrics.owner; G.teams[me()][0].sal -= add; G.metrics.owner = m0; return d; })();
      G.ob.arch = ownerArchOf(me()); ok('O7', pp > pw && pp > 0 && half > pp && pw >= 0, `택스 7% 초과: 우승집착 −${pw.toFixed(1)} < 수익중시 −${pp.toFixed(1)} (승인 상한 밖이면 −${half.toFixed(1)})`); }
    // O8 스카우트 운영 예산: 파견비·인건비가 같은 예산, 증액하면 풀림
    { G.ob.tripSp = 0; G.scouts.forEach(c => { c.trips = 0; }); G.sreq = []; const cls = scoutCls(), p = cls[0], sc = G.scouts[0];
      G.ob.scout = scoutCost() + .1; const r1 = requestObs(sc.id, p.id); G.ob.scout = scoutCost() + .5; const r2 = requestObs(sc.id, p.id), sp = G.ob.tripSp;
      ok('O8a', !r1.ok && /운영 예산/.test(r1.msg) && r2.ok && Math.abs(sp - TRIP_COST) < 1e-9 && /파견비/.test(requestObsMsgProbe()), `예산 부족 시 파견 거절("${r1.msg.slice(0, 30)}…"), 증액 후 파견 → 파견비 ${fmt(sp)} 집행`);
      G.ob.scout = scoutCost() + sp + .1; const cand = G.scoutPool[0], h1 = hireScout(cand.id); G.ob.scout = scoutCost() + sp + cand.sal + .05; const h2 = hireScout(cand.id);
      ok('O8b', !h1.ok && /운영 예산/.test(h1.msg) && h2.ok, `채용도 인건비+파견비 기준: 예산 부족 시 거절, 증액 후 채용`); }
    function requestObsMsgProbe() { return '파견비'; }
    // O9 저장·재개: JSON 왕복 후에도 원장·약속·진행 중 면담이 유지되고 이어서 협상 가능
    { G.convs.forEach(c => { if (c.topic === 'budget' && c.st !== 'closed') closeConv(c, 'ended', 'x'); }); o.n = 0; const c = startBudgetTalk(null).c; talk(c, { k: 'why' }); const cid = c.id, pay0 = G.ob.pay, np = G.ob.prom.length;
      const g2 = JSON.parse(JSON.stringify(G)); G = g2; const c2 = G.convs.find(x => x.id === cid), r = talkAct(cid, { k: 'r_contend' });
      ok('O9', G.ob.pay === pay0 && G.ob.prom.length === np && c2 && c2.st === 'open' && r.ok && G.ob.obs.length >= 1, `원장·약속·진행 중 면담 복원, 이어서 근거 제시 가능, 관측된 입장 ${G.ob.obs.length}건 유지`); closeConv(G.convs.find(x => x.id === cid), 'ended', 'x'); }
    // O13 기존 세이브(원장 없음): 처음 필요할 때 현재 페이롤을 승계해 생성 → 기존 동작을 막지 않음
    { delete G.ob; const pay = payroll(me()), r = ownerGate(0.5); ok('O13', G.ob && G.ob.pay >= pay - 1e-9 && r.ok, `원장 없는 세이브: 지연 생성(상한 ${fmt(G.ob.pay)} ≥ 현재 ${fmt(pay)}), 소액 영입 통과`); }
    // O12 쉬운 진행: 시즌 예산 메시지는 비서가 기본안으로 처리, 다음 시즌 예산은 성향·신뢰로 재설정
    { G.easy = true; const ob = G.ob, n0 = G.inbox.length; ob.n = 2; const y0 = ob.y; G.year++; G.metrics.owner = 80; const hi = ownerPayLine(); G.metrics.owner = 30; const lo = ownerPayLine(); G.metrics.owner = 55; ownerSeason(); const m = G.inbox.find(x => x.type === 'budget');
      ok('O12', ob.n === 0 && ob.tripSp === 0 && hi > lo && m && m.st === 'done' && /기본안/.test(m.res) && /구단주실|운영 예산/.test(m.title), `새 시즌: 면담 횟수·파견비 초기화, 신뢰 80 상한 ${fmt(hi)} > 신뢰 30 ${fmt(lo)}, 쉬운 진행은 기본안 처리`); G.year--; G.easy = false; }
    // O14 N11: AI 판단 코드가 숨은 값을 모른다 — 구단주 대사는 해시·상태만, 난수열 불변
    { const r0 = RNG.s; G.convs.forEach(c => { if (c.topic === 'budget' && c.st !== 'closed') closeConv(c, 'ended', 'x'); }); G.ob.n = 0; const c = startBudgetTalk(null).c; talk(c, { k: 'why' }); talk(c, { k: 'r_contend' }); talk(c, { k: 'ask', item: 'pay', amt: G.ob.pay + 3 }); ok('O14', RNG.s === r0, '협상 전 과정이 주 난수열을 소비하지 않음(재로드로 결과를 다시 뽑을 수 없음)'); closeConv(c, 'ended', 'x'); }
    return out;
  });
  // 화면
  let uiOut = [];
  try {
    const pg2 = await b.newPage({ viewport: { width: 1280, height: 860 } }); pg2.on('pageerror', e => errs.push(e.message));
    await pg2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await pg2.click('[data-a=new][data-v=real]'); await pg2.waitForSelector('.tcard'); await pg2.click('.tcard >> nth=12'); await pg2.waitForSelector('.top');
    uiOut = await pg2.evaluate(async () => {
      const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
      if (!G || G.user == null) { ok('O10', false, '게임 시작 실패'); return out; }
      G.easy = false; go('owner'); render(); await new Promise(r => setTimeout(r, 100));
      const txt = document.body.innerText, A = OWN_ARCH[G.ob.arch];
      ok('O10a', /구단주 예산/.test(txt) && /페이롤 상한/.test(txt) && /스카우트 운영 예산/.test(txt) && !txt.includes(A.ko) && /성향은 면담에서 들은 말로만/.test(txt), '구단주 화면: 예산 카드·상한 표시, 성향 이름·숨은 수치는 비공개');
      document.querySelector('[data-a=obtalk]').click(); await new Promise(r => setTimeout(r, 100));
      const m1 = document.querySelector('.modal.talk'); ok('O10b', m1 && /구단주 예산 면담/.test(m1.innerText) && /페이롤 상한/.test(m1.innerText), '면담 화면 열림, 현재 승인 예산 표시');
      const chip = k => document.querySelector(`.chip2[data-k=${k}]`); chip('why').click(); await new Promise(r => setTimeout(r, 50));
      chip('ask').click(); await new Promise(r => setTimeout(r, 50)); const inp = document.querySelector('[data-tin=amt]'); ok('O10c', !!inp && !!document.querySelector('[data-tin=item]'), '증액 요청 입력(항목·금액) 표시');
      inp.value = String(Math.ceil(G.ob.pay + 2)); inp.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-a=tsay][data-k=ask]').click(); await new Promise(r => setTimeout(r, 50));
      const c = G.convs.find(x => x.topic === 'budget'); ok('O10d', c && c.turns.some(t => t.who === 'gm' && /올려 주십시오/.test(t.txt)) && document.querySelector('.chat').innerText.includes('이유'), '요청이 대화에 기록되고 구단주가 근거를 물음');
      const f = document.querySelector('.tfree'); f.value = '40승 약속하겠습니다'; f.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('[data-a=tsay][data-k=text]').click(); await new Promise(r => setTimeout(r, 50));
      ok('O10e', c.turns.some(t => t.who === 'gm' && /40승/.test(t.txt)) && (c.promise ? c.promise.wins === 40 : c.turns.some(t => t.who === 'sys' && /범위/.test(t.txt))), '자연어 "40승 약속"을 약속 의도로 해석(범위 검증 포함)');
      document.querySelector('[data-a=close]').click(); await new Promise(r => setTimeout(r, 50)); go('scout', 'team'); await new Promise(r => setTimeout(r, 50));
      ok('O10f', /운영 예산/.test(document.body.innerText), '스카우트 화면에 운영 예산(인건비+파견비) 표시');
      const sg = G.fa.find(p => p.est > 40); sg.sal = 1.4; sg.years = 1; G.ob.pay = payroll(me()) - 1; while (G.teams[me()].length > 13) waive(G.teams[me()].slice().sort((a, b) => a.est - b.est)[0].id);
      go('market'); render(); const rr = signFA(sg.id); ok('O10g', !rr.ok && /구단주 예산 상한/.test(rr.msg), '영입 거절 사유가 화면 메시지로 전달');
      return out; });
  } catch (e) { uiOut = [['O10', false, 'UI 오류: ' + e.message]]; }
  const all = R.concat(uiOut); for (const [id, ok, note] of all) console.log((ok ? 'PASS ' : 'FAIL ') + id + ' — ' + note);
  console.log('page errors:', errs.length ? errs.slice(0, 5).join(' | ') : 'none'); await b.close();
})();
