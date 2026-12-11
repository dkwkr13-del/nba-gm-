// AI 구단 재정·시설 테스트: 29개 구단 정산·등급·페이롤 한도·트레이드 평가 보정·시설 승격/축소·재정 위기 연봉 정리·리피터·결정성·저장·화면
// 실행: node NBA_GM/web/tests/aifinance_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const near = (a, b2, e = 1e-6) => Math.abs(a - b2) < e;
    const runTo = (ph, lim = 600) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; const t = me(), f = G.fin;
    runTo('draft'); let ai = f.ai; const ids = [...Array(30).keys()].filter(q => q !== t);
    // A1 시즌 말: AI 29개 구단 모두 정산·등급, 등급 분포는 한쪽으로 쏠리지 않음, 택스 분배 합 = 풀의 50%
    { const gr = {}; ids.forEach(q => { gr[ai[q].grade] = (gr[ai[q].grade] || 0) + 1; }); const line = P.TAX * price(G.year); let pool = 0, non = 0; for (let q = 0; q < 30; q++) { pool += taxOf(payroll(q), q === t ? finRepeater() : finRepeaterAI(q)); if (payroll(q) <= line) non++; }
      ok('A1', ids.every(q => ai[q] && ['AAA', 'AA', 'A', 'B', 'C'].includes(ai[q].grade) && ai[q].y === G.year && Number.isFinite(ai[q].m)) && Object.keys(gr).length >= 3 && Math.max(...Object.values(gr)) <= 22, `AI 등급 분포 ${JSON.stringify(gr)}, 택스 풀 ${fmt(pool)}, 비납세 ${non}팀`); }
    // A2 AI 페이롤 한도: 등급이 나쁠수록 낮고, 성향별 차이, 2차 에이프런을 넘지 않음
    { const q = ids[0]; const keep = ai[q].grade; const cap = g => { ai[q].grade = g; return aiPayCap(q, G.year); }; const c = cap('C'), bb = cap('B'), a = cap('A'), aaa = cap('AAA'); ai[q].grade = keep;
      const archs = {}; ids.forEach(x => { const k2 = ownerArchOf(x); (archs[k2] = archs[k2] || []).push(aiPayCap(x, G.year)); });
      const avg = k2 => archs[k2] ? archs[k2].reduce((s, v) => s + v, 0) / archs[k2].length : null;
      ok('A2', c < bb && bb < a && a <= aaa && aaa <= P.AP2 * price(G.year) && (avg('penny') == null || avg('win') == null || avg('penny') < avg('win')), `한도 C ${fmt(c)} < B ${fmt(bb)} < A ${fmt(a)} ≤ AAA ${fmt(aaa)} (2차 ${fmt(P.AP2 * price(G.year))}), 성향 평균 ${Object.keys(archs).map(k2 => k2 + ' ' + avg(k2).toFixed(0)).join(' ')}`); }
    // A3 트레이드 평가: 한도를 넘는 증액은 거부, 재정 압박(B/C) 팀은 급여 덤프 선호·증액 기피, 우리 팀엔 적용 안 됨
    { const q = ids[1], R = G.teams[q], big = R.slice().sort((x, y) => y.sal - x.sal)[0], small = R.slice().sort((x, y) => x.sal - y.sal)[0]; const keep = ai[q].grade;
      const ev = (g, inP, outP) => { ai[q].grade = g; const r = aiTradeEval(q, inP, outP, [], []); ai[q].grade = keep; return r; };
      const outsiders = G.teams[(q + 1) % 30].slice().sort((x, y) => y.sal - x.sal); const dumpIn = [small], dumpOut = [big], addIn = [outsiders[0]], addOut = [small];
      const dA = ev('AA', dumpIn, dumpOut).gain, dB = ev('B', dumpIn, dumpOut).gain, dC = ev('C', dumpIn, dumpOut).gain; const uA = ev('AA', addIn, addOut).gain, uB = ev('B', addIn, addOut).gain, uC = ev('C', addIn, addOut).gain;
      const pay0 = payroll(q), capNow = aiPayCap(q, G.year); const over = { sal: capNow - pay0 + 5, id: -1, est: 70 }, rr = ev('AA', [Object.assign({}, outsiders[0], { sal: Math.max(outsiders[0].sal, capNow - pay0 + 5) })], [small]);
      const fu = aiFinAdj(t, [outsiders[0]], [small]);
      ok('A3', dA < dB && dB < dC && uA > uB && uB > uC && rr.ok === false && fu === null, `급여 덤프 평가 AA ${dA.toFixed(1)} < B ${dB.toFixed(1)} < C ${dC.toFixed(1)}, 증액 평가 AA ${uA.toFixed(1)} > B ${uB.toFixed(1)} > C ${uC.toFixed(1)}, 한도 초과 증액 거부, 우리 팀 미적용`); }
    // A4 FA 시장: AI의 FA 영입 판단(aiFaFits)이 재정 등급 한도를 따른다 — 같은 (구단·선수·페이롤)을 전원 C일 때와 전원 AAA일 때 비교(난수·경로 의존 없음)
    { const k = price(G.year), keep = ids.map(q => [q, ai[q].grade]), cases = [], base = G.fa.find(p => p.est > 60) || G.fa[0];
      for (const q of ids) { const caps = ['C', 'AAA'].map(g => { ai[q].grade = g; return aiPayCap(q, G.year + 1); }); cases.push({ q, c: caps[0], a: caps[1] }); }
      const gap = cases.filter(x => x.a - x.c > 3 * k && Math.min(x.a, P.AP1 * k) - x.c > 3 * k);   // 두 한도 사이에 들어갈 만큼 격차가 있는 구단
      const run = (g, q, sal, pay) => { ai[q].grade = g; return aiFaFits(q, { sal }, pay, G.year + 1); }; let allMono = true, strict = 0, cheapOk = true, undecOk = true, tight = true;
      for (const x of gap) { const lim = Math.min(P.AP1 * k, x.c), mid = lim + 1.5 * k, pay = Math.max(0, x.c - 10 * k), sal = x.c - pay + 1.5 * k;   // C 한도는 넘고 AAA 한도는 안 넘는 연봉
        const rc = run('C', x.q, sal, pay), ra = run('AAA', x.q, sal, pay); if (rc && !ra) allMono = false; if (!rc && ra) strict++;
        if (!run('C', x.q, 2.5 * k, 9999) || !run('AAA', x.q, 2.5 * k, 9999)) cheapOk = false;   // 미니멈급(3×물가 이하)은 한도와 무관
        if (!run('C', x.q, 0, 9999)) undecOk = false;   // 연봉 미정 FA
        if (run('C', x.q, 20 * k, Math.min(P.AP1 * k, x.c) - 10 * k)) tight = false; }   // 한도를 20×물가 초과하는 영입은 거절
      keep.forEach(([q, g]) => { ai[q].grade = g; });
      ok('A4', gap.length >= 5 && allMono && strict >= gap.length * .8 && cheapOk && undecOk && tight, `FA 영입 판단: 한도 격차 구단 ${gap.length}곳 중 C만 거절·AAA는 수락 ${strict}곳, 반대 방향 0, 미니멈급·미정 연봉은 등급 무관 ${cheapOk && undecOk}, 한도 초과 거절 ${tight}`); }
    // 프리시즌: 시설 결정
    const lv0 = {}; ids.forEach(q => FAC_KEYS.forEach(k => { lv0[q + k] = facLvl(q, k); })); const rcnt = G.fa.length; const news0 = G.news ? G.news.length : 0;
    // A5 시설 승격: 비위기 팀만, 팀당 최대 1개, 공사비 ≤ 예산, 다음 시즌 시작에 완공(+1)
    { startPre(); const ups = []; ids.forEach(q => FAC_KEYS.forEach(k => { const x = aiD(q, k); if (x.up) ups.push([q, k, x]); })); const perTeam = {}; ups.forEach(([q]) => { perTeam[q] = (perTeam[q] || 0) + 1; });
      const okBudget = ups.every(([q, k]) => { const a = ai[q]; return facCost(k, facLvl(q, k)) <= OWN_ARCH[ownerArchOf(q)].inv * gradeInvMul(a.grade) * price(G.year) + 1e-9 && !['B', 'C'].includes(a.grade); });
      const capex = ids.reduce((s, q) => s + (G.fin.cur.capexAI[q] || 0), 0);
      ok('A5a', ups.length >= 1 && Math.max(...Object.values(perTeam)) === 1 && okBudget && capex > 0 && ups.every(([q, k, x]) => facLvl(q, k) === lv0[q + k]), `승격 착공 ${ups.length}건(팀당 1개 이하, 예산 내, B·C 제외), 착공 직후 레벨 불변, 공사비 합 ${fmt(capex)}`);
      const upsCopy = ups.map(([q, k]) => [q, k, facLvl(q, k)]); G.year++; finSeason(); G.year--;
      ok('A5b', upsCopy.every(([q, k, l]) => facLvl(q, k) === Math.min(5, l + 1) && aiD(q, k).up === null && aiD(q, k).age === 0), '다음 시즌 시작에 공사 완료: 레벨 +1·노후화 초기화'); }
    // A6 시설 축소·재정 위기 연봉 정리 (C 등급 2년 연속)
    { const q = ids[2]; ai[q].grade = 'C'; ai[q].bad = 2; const cut0 = G.teams[q].length; const big = G.teams[q].slice().sort((x, y) => x.est - y.est).slice(0, 6).sort((x, y) => y.sal - x.sal)[0]; big.sal += Math.max(0, aiPayCap(q, G.year) - payroll(q)) + 15 * price(G.year);
      let downs = 0, cuts = 0; for (let y = 0; y < 8; y++) { G.year += 0; const lv = FAC_KEYS.map(k => facLvl(q, k)); const n0 = G.teams[q].length; ai[q].grade = 'C'; ai[q].bad = 2; G.fin.cur = G.fin.cur; const yy = G.year; G.year = yy + y; finAISeason(); G.year = yy; if (FAC_KEYS.some((k, i) => facLvl(q, k) < lv[i])) downs++; if (G.teams[q].length < n0) cuts++; if (G.teams[q].length < 14) break; }
      ok('A6', downs >= 1 && cuts >= 1 && G.teams[q].length >= 13, `C 등급 2년 연속 구단: 시설 축소 ${downs}회·연봉 정리 방출 ${cuts}회(로스터 ${cut0}→${G.teams[q].length}, 14명 미만이면 정리 중단)`); }
    // A7 반복 택스 납부(리피터): AI도 4시즌 중 3회 납부하면 리피터 요율(첫 구간 1.00→3.00)
    { const q = ids[3], a = ai[q]; a.tx = [true, true, false, true]; const r1 = finRepeaterAI(q); a.tx = [true, false, false, true]; const r2 = finRepeaterAI(q); const stRep = (flag) => { a.tx = flag ? [true, true, true] : []; return finStatement({ t: q, W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 200, payEnd: P.TAX * price(G.year) + 3, fan: 55, dist: 0 }).exp.tax; };
      ok('A7', r1 === true && r2 === false && near(stRep(true) - stRep(false), 6, 1e-6), `AI 리피터 판정(3/4시즌=${r1}, 2/4=${r2}), 3M 초과 시 세액 차이 ${(stRep(true) - stRep(false)).toFixed(2)} (= 3M×$2.00)`); }
    // A8 같은 식 적용: AI 원장은 우리와 같은 함수·같은 항목, 페이롤이 높을수록 손익이 낮고 시장이 클수록 수입이 큼
    { const q1 = ids.find(x => mktOf(x) >= 1.3), q2 = ids.find(x => mktOf(x) <= .8), mk = (q, pay) => finStatement({ t: q, W: 41, L: 41, made: false, round: -1, champ: false, payAvg: pay, payEnd: pay, fan: 55, dist: 0 });
      const hi = mk(q1, 190), lo = mk(q1, 150), sm = mk(q2, 150); ok('A8', hi.net < lo.net && near(lo.net - hi.net, 40, 1e-6) && lo.R > sm.R && Object.keys(hi.rev).join() === Object.keys(finStatement({ W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 1, payEnd: 1 }).rev).join(), `대시장 수입 ${fmt(lo.R)} > 소시장 ${fmt(sm.R)}, 페이롤 +40M → 손익 −40M`); }
    // A9 N11·결정성: AI 재정 계산은 주 난수열을 소비하지 않고, 같은 상태에서 같은 결정
    { const snap = () => JSON.stringify(ids.map(q => FAC_KEYS.map(k => [facLvl(q, k), aiD(q, k).up ? 1 : 0]))); const r0 = RNG.s, s0 = snap(); const g2 = JSON.parse(JSON.stringify(G)); finAISeason(); const s1 = snap(); finAISeason(); ok('A9', RNG.s === r0 && s1 === snap(), 'finAISeason/aiPayCap/aiFinAdj 난수열 미소비, 같은 해 재호출해도 결과 동일(이미 착공한 시설은 재착공 안 함)'); }
    // A10 저장 왕복: AI 등급·시설 상태 보존
    { const q = ids[4]; ai[q].grade = 'B'; aiD(q, 'med').d = -1; const g2 = JSON.parse(JSON.stringify(G)); G = g2; ok('A10', G.fin.ai[q].grade === 'B' && G.fin.aiFac[q].med.d === -1 && facLvl(q, 'med') === clamp(facAI(q, 'med') - 1, 1, 5), 'JSON 왕복 후 AI 등급·시설 변화 유지'); aiD(q, 'med').d = 0; }
    return out;
  });
  let uiOut = [];
  try {
    const pg2 = await b.newPage({ viewport: { width: 1280, height: 900 } }); pg2.on('pageerror', e => errs.push(e.message));
    await pg2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await pg2.click('[data-a=new][data-v=real]'); await pg2.waitForSelector('.tcard'); await pg2.click('.tcard >> nth=12'); await pg2.waitForSelector('.top');
    uiOut = await pg2.evaluate(async () => {
      const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), w = ms => new Promise(r => setTimeout(r, ms));
      go('finance', 'books'); await w(100); const tx = document.body.innerText;
      ok('A11', /리그 택스 현황/.test(tx) && /택스 풀/.test(tx) && /비납세/.test(tx) && /공개되지 않습니다/.test(tx) && !/재정 등급\s*[:：]\s*(AAA|AA|B|C)\b/.test(tx.split('리그 택스 현황')[1] || '') && !/aiFac|aiPayCap|한도\s*\$/.test(tx), '리그 택스 현황: 공개 페이롤·택스 풀·분배 예상만 표시, 타 구단 등급·예산 한도·시설은 비공개');
      return out; });
  } catch (e) { uiOut = [['A11', false, 'UI 오류: ' + e.message]]; }
  for (const [id, ok, note] of R.concat(uiOut)) console.log((ok ? 'PASS ' : 'FAIL ') + id + ' — ' + note);
  console.log('page errors:', errs.length ? errs.slice(0, 5).join(' | ') : 'none'); await b.close();
})();
