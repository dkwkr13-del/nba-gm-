// 계약 점검 보완(2026-12-19) 테스트 — 최저 연봉 따라 올리기, 리그 연도별 하드캡, AI 서명 하드캡, 루키 연장 뒤 루키 꼬리표, AI 계약 옵션, 반지 사냥 최저 연봉 제안
// 실행: node NBA_GM/web/tests/ctfix_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(41, 'real'); startGame(4, 41); G.easy = true; const y = G.year, k = price(y);
    const ai = Object.keys(G.teams).map(Number).filter(t => t !== G.user);
    // C1 최저 연봉 따라 올리기: 최저보다 적은 비루키 계약은 개막 때 그 시즌 최저액으로(연봉표 첫해도), 루키 스케일은 그대로
    { const t = ai[0], p = G.teams[t].find(q => !q.rookie && !q.tw && !q.ng2 && q.years >= 2), r = G.teams[t].find(q => q.rookie && q.sal > 0 && !q.tw);
      const mn = minPay(p, y); p.sal = mn * .8; p.sched = [p.sal, p.sal * 1.05]; const rs = r ? r.sal : 0; if (r) r.sal = minPay(r, y) * .5;
      minCatchUp(); ok('C1', Math.abs(p.sal - mn) < 1e-9 && Math.abs(p.sched[0] - mn) < 1e-9 && p.sched[1] >= mn - 1e-9 && (!r || r.sal < minPay(r, y)), `비루키 ${fmt(p.sal)}(최저 ${fmt(mn)}) · 연봉표 ${p.sched.map(x => fmt(x)).join('/')} · 루키 ${r ? fmt(r.sal) : '-'} 그대로`); if (r) r.sal = rs; }
    // C2 하드캡은 리그 연도별: 다음 리그 연도(FA 시장 첫날, G.year는 아직 지난 시즌)에 쓴 NT-MLE는 그 연도에 하드캡을 건다
    { G.hcap = null; const t = ai[1]; excUse(t, 'ntmle', P.NTMLE * price(y + 1), y + 1); ok('C2', hcOf(t) === 0 && hcOf(t, y + 1) === 1 && hcLine(t, price(y + 1), y + 1) === P.AP1 * price(y + 1), `이번 시즌 ${hcOf(t)} · 다음 리그 연도 ${hcOf(t, y + 1)}차`);
      G.hcap = { y, t: { [t]: 2 } }; ok('C2b', hcOf(t) === 2 && (hcSet(t, 1, y + 1), hcOf(t) === 2 && hcOf(t, y + 1) === 1), `예전 저장 형식 읽기 ${hcOf(t)} · 새로 적기 ${hcOf(t, y + 1)}`); G.hcap = null; }
    // C3 하드캡 팀은 AI 최저 연봉 서명도 막힌다
    { const t = ai[2], R = G.teams[t]; while (R.length > 13) cutPlayer(t, R.slice().sort((a, b) => a.est - b.est)[0], { kind: 'cut' }); hcSet(t, 1); const gap = P.AP1 * k - payroll(t);
      const f = G.fa.find(q => !q.slHold && !q.buyout && !q.tw); const keep = R[0].sal; R[0].sal += gap - minPay(f, y) * .5;   /* 서명하면 1차 에이프런을 넘게 */
      G.fam = { y, d: 0, open: true, inst: true, off: {}, log: [], seen: {} }; const o = { t, sal: minPay(f, y), yrs: 1, how: 'min', d: 0 };
      const done = faSignAI(f, o, y); ok('C3', !done && f.team == null && payroll(t) <= P.AP1 * k + 1e-6 && hcBlock(t, minPay(f, y)), `서명 ${done} · 페이롤 ${fmt(payroll(t))} / 1차 ${fmt(P.AP1 * k)}`); R[0].sal = keep; G.hcap = null; }
    // C4 루키 연장이 시작되면 루키 꼬리표가 사라지고 이후 인상(8%)이 붙는다
    { const p = allPlayers().find(q => q.rookie && q.pick && q.pick <= 30 && !q.tw); p.ext = { sal: maxFor(p, y + 1) * .9, years: 5 }; extActivate(p, y);
      ok('C4', p.rookie === false && p.rz === 8 && p.years === 5, `루키 ${p.rookie} · 인상 ${p.rz}% · ${p.years}년`); }
    // C5 AI 계약 옵션: 돈 중시 27세 이하 74+ → 2년 + 선수 옵션, 25세 이하 최저 다년 → 팀 옵션
    { const L = allPlayers(), a = L.find(q => q.age <= 27 && q.est >= 74 && negTop(q) === 'money'), c = L.find(q => q.age <= 25 && negTop(q) !== 'money');
      const oa = a ? faOptFor(a, 4, 'ntmle') : {}, oc = c ? faOptFor(c, 2, 'min') : {};
      ok('C5', a && oa.opt === 'PO' && oa.yrs === 2 && c && oc.opt === 'TO', `${a ? a.name : '-'} ${oa.opt}·${oa.yrs}년 / ${c ? c.name : '-'} ${oc.opt}`);
      // 서명하면 마지막 해 옵션과 5% 인상표가 붙는다
      const t = ai[3], R = G.teams[t]; while (R.length > 13) cutPlayer(t, R.slice().sort((x, z) => x.est - z.est)[0], { kind: 'cut' }); const f = G.fa.find(q => !q.slHold && !q.buyout && !q.tw && q.age <= 25) || G.fa[0];
      G.fam = { y, d: 0, open: true, inst: true, off: {}, log: [], seen: {} }; f.sal = minPay(f, y); const done = faSignAI(f, { t, sal: minPay(f, y), yrs: 2, how: 'min', d: 0, opt: 'TO' }, y);
      ok('C5b', done && f.team === t && f.opt && f.opt[0][0] === G.year + 1 && f.opt[0][1] === 'TO' && f.sched && f.sched.length === 2, `${f.name} 옵션 ${JSON.stringify(f.opt)} · 연봉표 ${f.sched ? f.sched.map(x => fmt(x)).join('/') : '-'}`); }
    // C6 반지 사냥: 꽉 찬 우승 후보는 벤치 끝을 내보내는 조건으로 우승 중시 베테랑에게 최저 1년 제안, 서명하면 15명 유지
    { const t = ai[4], R = G.teams[t]; for (const x of ai) G.wins[x] = 30; G.wins[t] = 62; while (R.length < 15) R.push(makeFiller(t)); const cheap = R.filter(p => !p.tw && !(p.rookie && p.pick && p.pick <= 30) && (p.years || 0) <= 1 && p.sal <= minPay(p, y) * 2 + 1e-9 && !p.ext).sort((a, b) => a.est - b.est)[0];
      let c = G.fa.find(q => q.age >= 28 && negTop(q) === 'win' && q.est >= cheap.est + 2 && !q.slHold && !q.buyout);
      if (!c) { const src = ai.find(x => x !== t && G.teams[x].some(q => q.age >= 28 && negTop(q) === 'win' && q.est >= cheap.est + 2)); c = G.teams[src].find(q => q.age >= 28 && negTop(q) === 'win' && q.est >= cheap.est + 2); G.teams[src].splice(G.teams[src].indexOf(c), 1); c.team = null; G.fa.push(c); }
      G.fam = { y, d: 0, open: true, inst: true, off: {}, log: [], seen: {} }; G.hcap = null; faRing(t, faPool(y), y); const o = faOffs(c.id).find(q => q.t === t) || Object.values(G.fam.off).flat().find(q => q.t === t);
      const tgt = o ? findPlayer(o.cut) : null, who = o ? allPlayers().concat(G.fa).find(q => faOffs(q.id).includes(o)) : null;
      ok('C6', o && o.ring && o.yrs === 1 && Math.abs(o.sal - minPay(who, y)) < 1e-9 && tgt && tgt.team === t && who.age >= 28 && negTop(who) === 'win', o ? `${who.name}(${who.age}세) 최저 1년 · 내보낼 선수 ${tgt && tgt.name}` : '제안 없음');
      const done = o && faSignAI(who, o, y); ok('C6b', done && who.team === t && R.length === 15 && !R.includes(tgt), `서명 ${done} · 로스터 ${R.length}명 · 내보낸 선수 ${tgt && tgt.team}`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
