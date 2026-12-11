// 구단 재정·시설 투자 테스트: 택스 요율·원장·정산·등급·시설 승격/축소/노후화·효과·구단주 연동·저장·화면
// 실행: node NBA_GM/web/tests/finance_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const near = (a, b2, e = 1e-6) => Math.abs(a - b2) < e;
    const runTo = (ph, lim = 600) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; const f = G.fin, o = G.ob, t = me(), k = price(G.year);
    // F1 시장 규모 30개 구단·시설 초기 레벨(시장 규모·해시로 고정)
    ok('F1', TEAMS.length === 30 && TEAMS.every(x => typeof MKT[x[0]] === 'number') && FAC_KEYS.every(q => f.fac[q].lvl >= 1 && f.fac[q].lvl <= 5 && f.fac[q].lvl === facAI(t, q)) && facAI(10, 'arena') >= facAI(29, 'arena'),
      `시장 지수 30팀 정의, 우리 시설 ${FAC_KEYS.map(q => q + f.fac[q].lvl).join(' ')}, 대시장 경기장 레벨 ≥ 소시장`);
    // F2 럭셔리 택스: 2025-26부터 요율표 (1.00/1.25/3.50/4.75, 이후 구간당 +0.50, 리피터 3.00/3.25/5.50/6.75), 구간 폭 6.064M(2026-27 추정)×물가
    { const line = P.TAX * k, tx = d => taxOf(line + d, false), rp = d => taxOf(line + d, true), W = 6.064 * k;
      const ex = (d, R) => { let s = 0, i = 0; while (d > 0) { const r = i < 4 ? R[i] : R[3] + .5 * (i - 3); s += Math.min(d, W) * r; d -= W; i++; } return s; }, S0 = [1, 1.25, 3.5, 4.75], S1 = [3, 3.25, 5.5, 6.75];
      ok('F2', near(tx(-5), 0) && near(tx(3), 3) && [7, 12, 17, 22, 27, 33].every(d => near(tx(d), ex(d, S0))) && near(rp(3), 9) && near(rp(15), ex(15, S1)),
        `초과 3M→${tx(3).toFixed(2)}, 7M→${tx(7).toFixed(2)}, 22M→${tx(22).toFixed(2)}, 리피터 3M→${rp(3).toFixed(2)}리피터 3M→${rp(3).toFixed(2)}`); }
    // F3 원장 항등식·시설 영향: 합계 일치, 경기장↑ → 수입↑(+유지비↑), 훈련·의료는 수입 무관
    { const base = finStatement({ W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 170, payEnd: 170 }); const sR = Object.values(base.rev).reduce((a, b2) => a + b2, 0), sX = Object.values(base.exp).reduce((a, b2) => a + b2, 0);
      const a0 = f.fac.arena.lvl, tr0 = f.fac.train.lvl; f.fac.arena.lvl = 5; const hi = finStatement({ W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 170, payEnd: 170 }); f.fac.arena.lvl = a0;
      f.fac.train.lvl = 5; const tr = finStatement({ W: 41, L: 41, made: false, round: -1, champ: false, payAvg: 170, payEnd: 170 }); f.fac.train.lvl = tr0;
      ok('F3', near(base.R, sR) && near(base.X, sX) && near(base.net, sR - sX) && hi.rev.gate > base.rev.gate && hi.exp.fac > base.exp.fac && near(tr.R, base.R) && tr.exp.fac > base.exp.fac,
        `수입 ${fmt(base.R)} 지출 ${fmt(base.X)} 손익 ${fmt(base.net)}; 경기장 5레벨 입장권 +${fmt(hi.rev.gate - base.rev.gate)}, 유지비 +${fmt(hi.exp.fac - base.exp.fac)}`); }
    // F4 시즌 진행 중 표본: 페이롤 평균·부상 결장 집계, 시즌 말 정산 1건
    { const r0 = RNG.s; finEstimate(); ok('F4a', RNG.s === r0, '재정 계산은 주 난수열을 소비하지 않음'); }
    G.easy = true; runTo('draft'); const row = f.hist[f.hist.length - 1];
    ok('F4b', f.hist.length === 1 && row.y === 0 && ['AAA', 'AA', 'A', 'B', 'C'].includes(row.grade) && near(row.R - row.X, row.net) && row.exp.pay > P.CAP * .5 && row.inj.days === 82 && row.inj.lg > 0 && G.inbox.some(m => /재정 정산/.test(m.title)),
      `${row.label}: 수입 ${fmt(row.R)} 지출 ${fmt(row.X)} → ${fmt(row.net)} ${row.grade}, 부상 결장 ${row.inj.me}/리그 ${row.inj.lg.toFixed(0)}`);
    // F5 택스 분배금: 비납세 팀만, 풀의 50%를 균등 분배
    { const line = P.TAX * price(G.year); let pool = 0, non = 0; for (let q = 0; q < 30; q++) { const p = payroll(q); pool += taxOf(p, q === t ? finRepeater() : false); if (p <= line) non++; }
      const expect = payroll(t) <= line ? pool * .5 / non : 0; ok('F5', near(row.rev.dist, expect, 1e-6) && (payroll(t) > line ? row.rev.dist === 0 : true), `택스 풀 ${fmt(pool)} 중 50% → 비납세 ${non}팀 균등, 우리 ${fmt(row.rev.dist)}`); }
    // F6 정산이 구단주 신뢰에 반영: 지출 대비 손익률×10, [-4, +2.5]
    { const M = G.metrics; M.owner = 55; const res = { W: 50, L: 32, po: true, round: 1, champ: false, dOwner: 0 }; const n0 = f.hist.length; finClose(res); const r = f.hist[n0];
      ok('F6', near(res.dOwner, clamp(r.m * 10, -4, 2.5)) && near(M.owner, clamp(55 + res.dOwner + facE(t, 'arena') * .0, 0, 100)) && res.fin.grade === r.grade, `손익률 ${(r.m * 100).toFixed(1)}% → 신뢰 ${res.dOwner >= 0 ? '+' : ''}${res.dOwner.toFixed(1)}`); f.hist.pop(); f.led.pop(); }
    // F7 등급 → 다음 시즌 구단주 예산: B/C는 상한·투자 예산 축소, AAA는 확대
    { const base = () => { f.hist.push({ grade: 'A', exp: { tax: 0 } }); const r = [ownerPayLine(), ownerInvLine()]; f.hist.pop(); return r; };
      const [p0, i0] = base(), by = g => { f.hist.push({ grade: g, exp: { tax: 0 } }); const r = [ownerPayLine(), ownerInvLine()]; f.hist.pop(); return r; };
      const [pB, iB] = by('B'), [pC, iC] = by('C'), [pA3, iA3] = by('AAA');
      ok('F7', pC < pB && pB < p0 && p0 <= pA3 && iC < iB && iB < i0 && i0 < iA3, `상한 C ${fmt(pC)} < B ${fmt(pB)} < A ${fmt(p0)} ≤ AAA ${fmt(pA3)}; 투자 예산 ${fmt(iC)} < ${fmt(iB)} < ${fmt(i0)} < ${fmt(iA3)}`); }
    // 새 시즌으로 (프리시즌)
    while (G.draft && G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); startPre(); const f2 = G.fin, o2 = G.ob;
    // F8 시설 승격: 투자 예산 안에서만, 공사 중 중복 불가, 확정 전 효과 없음, 비용은 그 시즌 지출
    { o2.inv = 100; o2.invSp = 0; f2.cur.capex = 0; const x = f2.fac.train, l0 = x.lvl; x.lvl = 2; x.age = 3; const cost = facCost('train', 2), r1 = facUpgrade('train'), r2 = facUpgrade('train');
      ok('F8a', r1.ok && x.up && x.up.to === 3 && x.lvl === 2 && near(o2.invSp, cost) && near(f2.cur.capex, cost) && !r2.ok && /공사 중/.test(r2.msg), `레벨 2→3 착공(공사비 ${fmt(cost)}), 완공 전 레벨 유지, 중복 착공 거절`);
      o2.inv = 1; o2.invSp = 0; const y = f2.fac.med, ml = y.lvl, n0 = o2.invSp, r3 = facUpgrade('med');
      ok('F8b', !r3.ok && /투자 예산 부족/.test(r3.msg) && !y.up && y.lvl === ml && o2.invSp === n0, `예산 부족: "${r3.msg.slice(0, 48)}…" — 상태 불변`);
      // 완공: 다음 시즌 시작(프리시즌)에 레벨 상승·노후화 초기화·메시지
      G.year++; x.age = 5; const m0 = G.inbox.length; finSeason(); ok('F8c', x.lvl === 3 && x.up === null && x.age === 0 && G.inbox.slice(0, G.inbox.length - m0 + 1).some(m => /공사 완료/.test(m.title)), '다음 시즌 시작에 공사 완료 → 레벨 3, 노후화 초기화, 알림'); G.year--;
      // 오프시즌 착공은 같은 시즌 시작에 완공
      const z = f2.fac.arena; z.lvl = 2; z.up = { to: 3, y: G.year, ph: 'off' }; finSeason(); ok('F8d', z.lvl === 3, '오프시즌에 착공한 공사는 곧 열리는 시즌에 완공'); x.lvl = l0; }
    // F9 노후화·운영 축소
    { const x = f2.fac.med; x.lvl = 3; x.age = 7; const e0 = facEff(t, 'med'); x.age = 12; const e1 = facEff(t, 'med'); x.age = 3;
      ok('F9a', near(e0, 3) && near(e1, 2) && e1 < e0, `개보수 7시즌 이내 유효 레벨 ${e0}, 12시즌 경과 ${e1} (최대 −1)`);
      x.lvl = 4; x.up = null; x.down = -1; const inv0 = o2.invSp, r1 = facDowngrade('med'), r2 = facDowngrade('med');
      ok('F9b', r1.ok && x.lvl === 3 && !r2.ok && /이미/.test(r2.msg) && o2.invSp === inv0, '운영 축소: 즉시 반영·환불 없음(예산 집행액 불변)·같은 시즌 재축소 불가'); }
    // F10 효과식: 모든 구단 동일 규칙, 레벨↑ → 부상 감소·어린 선수 성장 보조, 시설 효과는 난수 미소비
    { const x = f2.fac; x.med.lvl = 5; x.med.age = 0; const a5 = [facInjRate(t), facInjLen(t)]; x.med.lvl = 1; const a1 = [facInjRate(t), facInjLen(t)]; x.med.lvl = 3; const a3 = [facInjRate(t), facInjLen(t)];
      const yp = G.teams[t].find(p => p.age <= 25) || G.teams[t][0], vet = Object.assign({}, yp, { age: 31 }); x.train.age = 0; x.train.lvl = 5; const g5 = facGrow(yp), gv = facGrow(vet); x.train.lvl = 1; const g1 = facGrow(yp); x.train.lvl = 3; const g3 = facGrow(yp);
      const ai = (G.teams[(t + 1) % 30])[0]; const aiE = facE((t + 1) % 30, 'train');
      ok('F10a', a5[0] < a3[0] && a3[0] < a1[0] && a5[1] < a3[1] && a3[1] < a1[1] && near(a3[0], 1) && g5 > g3 && g3 === 0 && g1 < 0 && gv === 0 && near(facGrow(Object.assign({}, ai, { age: 22, team: (t + 1) % 30 })), aiE * .15),
        `의료 5레벨 부상빈도 ×${a5[0].toFixed(2)}·기간 ×${a5[1].toFixed(2)} (1레벨 ×${a1[0].toFixed(2)}/×${a1[1].toFixed(2)}), 훈련 성장 보정 5레벨 ${g5.toFixed(2)} / 1레벨 ${g1.toFixed(2)} / 31세 ${gv}`);
      // grow()에 실제 반영: 같은 난수열에서 훈련 5레벨과 1레벨의 성장 차이 = 0.6
      const q1 = Object.assign({}, yp, { flag: yp.flag.slice() }), q2 = Object.assign({}, yp, { flag: yp.flag.slice() }); const s0 = RNG.s; x.train.lvl = 5; grow(q1); RNG.s = s0; x.train.lvl = 1; grow(q2); RNG.s = s0; x.train.lvl = 3;
      ok('F10b', near(q1.ovr - q2.ovr, .6, 1e-9), `같은 난수열에서 훈련 5레벨 − 1레벨 성장 차이 ${(q1.ovr - q2.ovr).toFixed(2)}`); }
    // F11 의료 효과 관측: 리그 29개 구단 의료 레벨 1 vs 5로 같은 시즌을 돌려 부상 결장을 비교(AI 구단에 같은 식 적용)
    // 한 시즌·한 시드는 거래 흐름에 따라 ±5%p 흔들리므로 시드 7·8 합산으로 관측
    { const run1 = (sd, lvl) => { previewLeague(sd, 'real'); startGame(4, sd); G.easy = true; for (let q = 0; q < 30; q++) _facAI[q + 'med'] = lvl; runTo('po'); const c = G.fin.cur; return [...Array(30).keys()].filter(q => q !== me()).reduce((a, q) => a + (c.inj[q] || 0), 0); };
      const run = lvl => run1(7, lvl) + run1(8, lvl) + run1(9, lvl) + run1(10, lvl);   // 4시드 합산(시즌 흐름에 따른 ±5%p 흔들림 축소)
      const lo = run(1), hi = run(5); for (let q = 0; q < 30; q++) delete _facAI[q + 'med'];
      ok('F11', hi < lo * .85, `AI 29개 구단(4시드 합산) 의료 1레벨 부상 결장 ${lo} vs 5레벨 ${hi} (−${((1 - hi / lo) * 100).toFixed(0)}%)`); }
    // F12 구단주 연동: 시설·의료 투자 예산도 면담 항목, 상한·역제안·확정 규칙 동일
    { previewLeague(7, 'real'); startGame(4, 7); G.easy = false; const o3 = G.ob; ensureTalk(); const c = startBudgetTalk(null).c, inv0 = o3.inv, lim = ownerLim(c, 'invest'), cap = OWN_ARCH[o3.arch].invCap * price(G.year);
      talkAct(c.id, { k: 'ask', item: 'invest', amt: inv0 + 2 }); talkAct(c.id, { k: 'why' }); talkAct(c.id, { k: 'ask', item: 'invest', amt: 80 * price(G.year) });
      const hard = c.turns.some(t2 => t2.who === 'sys' && /투자 예산은/.test(t2.txt)), ask = Math.ceil(lim) + 1; let tent = false; for (let i = 0; i < 4 && c.st === 'open'; i++) { talkAct(c.id, { k: 'ask', item: 'invest', amt: ask + i * .1 }); if (c.st === 'tentative') { tent = true; break; } if (c.last) { talkAct(c.id, { k: 'ask', item: 'invest', amt: c.last.amt }); if (c.st === 'tentative') { tent = true; break; } } }
      let raised = false; if (tent) { talkAct(c.id, { k: 'confirm' }); raised = o3.inv > inv0 && o3.inv <= lim + 1e-6 + 6 && c.result === 'approved'; }
      ok('F12', hard && tent && raised && !c.turns.map(x => x.txt).join(' ').includes(lim.toFixed(3)), `투자 예산 ${fmt(inv0)} → ${fmt(o3.inv)} (규정 상한 초과 요청 거절 ${hard}, 합의 ${tent}), 한도 비공개`); }
    // F13 저장·기존 세이브: JSON 왕복 후 원장 유지, G.fin 없는 세이브는 지연 생성
    { const f4 = G.fin; f4.hist.push({ y: 99, label: 'x', grade: 'A', exp: { tax: 0 }, inj: {}, rev: {} }); f4.fac.med.lvl = 4; const g2 = JSON.parse(JSON.stringify(G)); G = g2; const okA = G.fin.fac.med.lvl === 4 && G.fin.hist.some(h => h.y === 99); G.fin.hist.pop();
      delete G.fin; delete G.ob.inv; delete G.ob.invSp; const nf = ensureFin(), ob2 = ensureOwner(); ok('F13', okA && nf && nf.fac.train.lvl >= 1 && ob2.inv > 0 && ob2.invSp === 0, '저장 왕복 후 시설·원장 유지, 구 세이브(재정·투자 예산 없음)는 필요할 때 생성'); }
    // F14 N11: 재정·시설 기능은 주 난수열을 소비하지 않음
    { const r0 = RNG.s; ensureOwner().inv = 100; ensureOwner().invSp = 0; finEstimate(); finDay(); facUpgrade('arena'); facDowngrade('train'); finSeason(); finInjStat(); ok('F14', RNG.s === r0, '시설 승격·축소·정산 계산이 주 난수열을 소비하지 않음'); }
    return out;
  });
  let uiOut = [];
  try {
    const pg2 = await b.newPage({ viewport: { width: 1280, height: 900 } }); pg2.on('pageerror', e => errs.push(e.message));
    await pg2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await pg2.click('[data-a=new][data-v=real]'); await pg2.waitForSelector('.tcard'); await pg2.click('.tcard >> nth=12'); await pg2.waitForSelector('.top');
    uiOut = await pg2.evaluate(async () => {
      const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), w = ms => new Promise(r => setTimeout(r, ms));
      G.easy = false; go('finance'); await w(80); const cap = document.body.innerText;
      ok('F15a', /샐러리캡·계약/.test(cap) && /수입·지출/.test(cap) && /시설·의료/.test(cap) && /우리 페이롤/.test(cap), '재정 화면: 탭 3개, 기존 샐러리캡 화면 유지');
      document.querySelector('[data-a=tab][data-s=books]').click(); await w(80); const bk = document.body.innerText;
      ok('F15b', /수입 합계/.test(bk) && /지출 합계/.test(bk) && /럭셔리 택스/.test(bk) && /설계 추정값/.test(bk) && /AAA/.test(bk), '수입·지출 화면: 항목별 원장, 추정치 표기, 등급표');
      document.querySelector('[data-a=tab][data-s=fac]').click(); await w(80); const fc = document.body.innerText;
      ok('F15c', /시설·의료 투자 예산/.test(fc) && FAC_KEYS.every(q => fc.includes(FAC_KO[q])) && /관측 통계/.test(fc) && !/×0\.|\.15|facE|Rate/.test(fc), '시설 화면: 3종 카드·예산·관측 통계, 효과 계수는 비공개');
      const o = G.ob; o.inv = 100; o.invSp = 0; const x = G.fin.fac.train; x.lvl = Math.min(x.lvl, 4); x.up = null; render(); const sp0 = o.invSp; document.querySelector('[data-a=facup][data-v=train]').click(); await w(80);
      ok('F15d', G.fin.fac.train.up && o.invSp > sp0 && /공사 중/.test(document.body.innerText), '승격 착공 버튼: 공사비 집행·공사 중 표시');
      o.inv = 0; document.querySelector('[data-a=tab][data-s=fac]').click(); G.fin.fac.med.up = null; render(); const mp = G.fin.fac.med.lvl; document.querySelector('[data-a=facup][data-v=med]').click(); await w(80);
      ok('F15e', G.fin.fac.med.lvl === mp && !G.fin.fac.med.up, '예산이 없으면 착공되지 않음');
      go('owner'); await w(80); ok('F15f', /시설·의료 투자 예산/.test(document.body.innerText), '구단주 화면에 시설·의료 투자 예산 표시');
      return out; });
  } catch (e) { uiOut = [['F15', false, 'UI 오류: ' + e.message]]; }
  for (const [id, ok, note] of R.concat(uiOut)) console.log((ok ? 'PASS ' : 'FAIL ') + id + ' — ' + note);
  console.log('page errors:', errs.length ? errs.slice(0, 5).join(' | ') : 'none'); await b.close();
})();
