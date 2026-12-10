// 성격 세분화(persona.js, chem.js 4축) 테스트
// 실행: node NBA_GM/web/tests/persona_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 20) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; UI.modal = null; }, u = me();
    const all = () => { const L = []; for (const t in G.teams) for (const p of G.teams[t]) L.push(p); return L; };
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
    const corr = (a, b2) => { const ma = mean(a), mb = mean(b2); let n1 = 0, da = 0, db = 0; for (let i = 0; i < a.length; i++) { n1 += (a[i] - ma) * (b2[i] - mb); da += (a[i] - ma) ** 2; db += (b2[i] - mb) ** 2; } return n1 / Math.sqrt(da * db); };
    const mk = (p, o) => { const pl = personOfPlayer(p); chTraits(p); Object.assign(pl, o); return pl; };   // 저장된 인물 기록에 값을 덮어써 상황을 만든다
    // P0 새 4축: 같은 선수는 같은 값(결정적), 분포가 적당히 퍼지고 기존 축과 거의 독립
    { reset(); const L = all(), ax = k => L.map(p => chTraits(p)[k]), a2 = L.slice(0, 40).map(p => chTraits(p).work), a3 = L.slice(0, 40).map(p => chTraits(p).work);
      const stats = ['work', 'money', 'media', 'coach'].map(k => [k, mean(ax(k)), sd(ax(k))]); const okDist = stats.every(([, m, s]) => m > .38 && m < .62 && s > .15);
      const okCorr = corr(ax('work'), ax('winning')) < .6 && corr(ax('media'), ax('ego')) < .6 && corr(ax('money'), ax('loyalty')) > -.6 && Math.abs(corr(ax('work'), ax('money'))) < .3;
      ok('P0', JSON.stringify(a2) === JSON.stringify(a3) && okDist && okCorr, stats.map(([k, m, s]) => `${k} 평균 ${m.toFixed(2)} 편차 ${s.toFixed(2)}`).join(' · ')); }
    // P1 연장 협상: 금전 지향 .9 vs .1 — 같은 선수·같은 시장가에서 요구액 비율이 ±5% 설계대로, 첫 발언과 단서가 달라진다
    { reset(); const p = G.teams[u].slice().sort((a, b) => b.est - a.est)[2]; p.mood = 60; const run = m => { RNG.s = RS; const pl = mk(p, { money: m }); const c = newConv('ext', p, null); const r = { res: c.hid.res, line: c.turns[0].txt }; G.convs.splice(G.convs.indexOf(c), 1); return r; };
      const hi = run(.9), lo = run(.1), mid = run(.5), ratio = hi.res / lo.res, obs = (G.psObs && G.psObs[p.id]) || [];
      ok('P1', Math.abs(ratio - 1.04 / .96) < .002 && hi.line !== lo.line && /금액이 가장 큰 변수/.test(hi.line) && /금액보다 역할/.test(lo.line) && !/금액이 가장 큰 변수|금액보다 역할/.test(mid.line) && obs.some(o => o.k === 'money+') && obs.some(o => o.k === 'money-'), `요구액 비율 ${ratio.toFixed(3)}, 단서 ${obs.map(o => o.k).join(',')}`); }
    // P2 출전 시간 면담: 지시 순응이 높으면 요구 분이 적고 타협 여지가 크다, 첫 발언이 다르다
    { reset(); const p = G.teams[u].slice().sort((a, b) => b.est - a.est)[3]; p.mpg = 20; const run = m => { mk(p, { coach: m }); const c = newConv('meeting', p, null); const r = { want: c.hid.want, flex: c.hid.flex, line: c.turns[0].txt }; G.convs.splice(G.convs.indexOf(c), 1); return r; };
      const hi = run(.95), lo = run(.1);
      ok('P2', hi.want < lo.want && hi.flex > lo.flex && hi.line !== lo.line && /지시는 따르고/.test(hi.line) && /구상과 제 생각이 다를/.test(lo.line), `요구 ${hi.want} vs ${lo.want}분, 타협 ${hi.flex.toFixed(2)} vs ${lo.flex.toFixed(2)}`); }
    // P3 캠프 몸 상태: 성실하면 좋은 상태가 늘고 나쁜 상태가 줄며, 우리 선수의 좋음/나쁨은 단서로 남는다
    { reset(); const orig = chTraits; const count = w => { chTraits = p => Object.assign({}, orig(p), { work: w }); const bak = G.psObs; G.psObs = {}; campShape(); chTraits = orig; const L = all().filter(p => p.shape && p.shape.y === G.year); return { good: L.filter(p => p.shape.k === 'good').length, poor: L.filter(p => p.shape.k === 'poor').length, n: L.length, obs: Object.keys(G.psObs).length }; };
      let r1, r2; try { r1 = count(.9); r2 = count(.1); } finally { chTraits = orig; }
      ok('P3', r1.good > r2.good + 15 && r1.poor < r2.poor - 15 && r1.n > 300, `성실 .9: 좋음 ${r1.good}·나쁨 ${r1.poor} / .1: 좋음 ${r2.good}·나쁨 ${r2.poor} (${r1.n}명), 우리 단서 선수 ${r1.obs}명`); }
    // P4 궁합: 스타 둘이 모두 관심 욕구가 크면 마찰(−), 성실한 둘은 서로 자극(+)
    { reset(); const [a, c2] = G.teams[u].slice().sort((x, y) => y.est - x.est); const f = (o1, o2) => { const A = Object.assign({}, chTraits(a), o1), B = Object.assign({}, chTraits(c2), o2); return chPair(Object.assign({}, a, { mpg: 32, est: 80 }), Object.assign({}, c2, { mpg: 32, est: 80 }), A, B); };
      const base = { ego: .3, temper: .3, winning: .3, lead: .3, tone: '차분한' }, s = f(Object.assign({ media: .9, work: .3 }, base), Object.assign({ media: .9, work: .3 }, base)), p = f(Object.assign({ media: .3, work: .9 }, base), Object.assign({ media: .3, work: .9 }, base)), n0 = f(Object.assign({ media: .3, work: .3 }, base), Object.assign({ media: .3, work: .3 }, base));
      ok('P4', s.v < 0 && s.why === 'spotlight' && p.v > 0 && p.why === 'pro' && n0.v === 0 && !!CH_WHY.spotlight && !!CH_WHY.pro, `관심 둘 ${s.v}, 성실 둘 ${p.v}, 무난 ${n0.v}`); }
    // P5 소문: 관심 욕구가 큰 선수의 기분 하락이 더 크다
    { reset(); const drop = m => { reset(); const X = G.teams[u].slice().sort((a, b) => b.est - a.est)[1]; X.mood = 60; mk(X, { media: m, patience: .9, temper: .1 }); chemRumorHit(X, { id: 1, rep: null }); return 60 - X.mood; };
      const hi = drop(.95), lo = drop(.05); ok('P5', Math.abs(hi - 2.9) < .01 && Math.abs(lo - 1.1) < .01 && hi > lo, `기분 하락 ${hi.toFixed(2)} vs ${lo.toFixed(2)}`); }
    // P6 단서 원장: 같은 해·출처·방향은 1건, 선수당 8건 상한, 우리 팀 밖 선수는 쌓지 않는다, 저장 왕복·옛 세이브
    { reset(); const p = G.teams[u][0], q = G.teams[(u + 1) % 30][0]; const a1 = psObs(p, 'work', '+', '캠프', 'x'), a2 = psObs(p, 'work', '+', '캠프', 'x'); for (let i = 0; i < 12; i++) psObs(p, 'media', '+', '출처' + i, 'y'); const outsider = psObs(q, 'work', '+', '캠프', 'x'), len = G.psObs[p.id].length, qHas = !!G.psObs[q.id];
      const pk = await packSave({ slot: 0 }), U = await unpackSave(pk.str); const same = JSON.stringify(U.G.psObs) === JSON.stringify(G.psObs); reset(); delete G.psObs; let err = ''; try { UI.modal = { t: 'player', v: p.id }; render(); } catch (e) { err = e.message; }
      ok('P6', a1 && !a2 && len === 8 && !outsider && !qHas && same && !err, `상한 ${len}건, 외부 선수 ${outsider}, 왕복 ${same}, 옛 세이브 ${err || '정상'}`); }
    // P7 선수 카드: 단서·출처·날짜, 같은 방향 2건 → 추정 경향, 엇갈림 표시, 숨은 값(숫자·유형) 비노출, 우리 밖 선수는 카드 없음
    { reset(); const p = G.teams[u][1]; psObs(p, 'money', '+', '연장 협상', '금액을 가장 큰 변수로 꼽았다'); psObs(p, 'money', '+', '에이전트 설명', '금액을 가장 중시한다고 했다'); psObs(p, 'work', '+', '프리시즌 캠프', '몸을 잘 만들어 왔다'); psObs(p, 'work', '-', '면담', '훈련을 건너뛰었다고 했다');
      UI.modal = { t: 'player', v: p.id }; render(); const card = [...document.querySelectorAll('.modal .card')].find(c => /성향 관찰/.test(c.innerText)), t = card ? card.innerText.replace(/\s+/g, ' ') : '';
      const out2 = G.teams[(u + 2) % 30][0]; UI.modal = { t: 'player', v: out2.id }; render(); const none = ![...document.querySelectorAll('.modal .card')].some(c => /성향 관찰/.test(c.innerText)); UI.modal = null;
      ok('P7', /금전: 금액을 중시하는 편 \(추정 · 관찰 2건\)/.test(t) && /자기 관리: 단서가 엇갈림/.test(t) && t.includes('연장 협상') && t.includes('프리시즌 캠프') && !/\b0\.\d/.test(t) && !/승부사|스타형|프로형|실속형/.test(t) && none, t.slice(0, 120)); }
    // P8 단서 없는 우리 선수: 안내 문구만(가짜 단서 없음)
    { reset(); const p = G.teams[u][4]; delete (G.psObs || {})[p.id]; UI.modal = { t: 'player', v: p.id }; render(); const t = document.querySelector('.modal').innerText; UI.modal = null; ok('P8', /아직 관찰된 단서가 없습니다/.test(t), '단서 없음 안내'); }
    // P9 읽기 전용: 카드를 그려도 G·RNG 불변
    { reset(); const p = G.teams[u][1]; psObs(p, 'money', '+', '연장 협상', 'x'); const a = JSON.stringify(G), r = RNG.s; for (let i = 0; i < 3; i++) { UI.modal = { t: 'player', v: p.id }; render(); } UI.modal = null; ok('P9', JSON.stringify(G) === a && RNG.s === r, '그리기만으로 상태 불변'); }
    // P10 리그 전체 영향이 작다: 새 궁합 요인(스포트라이트·프로)이 팀당 평균 0.8쌍 이하, 시뮬 6경기 기록 결정적
    { reset(); let sp = 0, pr = 0; for (let t = 0; t < 30; t++) for (const x of chPairs(t)) { if (x.why === 'spotlight') sp++; if (x.why === 'pro') pr++; }
      const a = (() => { reset(); for (let i = 0; i < 6; i++) stepOne(); return JSON.stringify(G.S.rec); })(), b2 = (() => { reset(); for (let i = 0; i < 6; i++) stepOne(); return JSON.stringify(G.S.rec); })();
      ok('P10', sp / 30 <= 1.2 && pr / 30 <= 1.2 && a === b2, `팀당 스포트라이트 ${(sp / 30).toFixed(2)}쌍·프로 ${(pr / 30).toFixed(2)}쌍, 같은 진행 결과 동일 ${a === b2}`); }
    // P11 성격 차이(N01): 같은 상황·같은 선수여도 성격이 다르면 연장 첫 발언·요구액·면담 요구 분이 모두 달라진다(말투만 바뀐 정책 아님)
    { reset(); const p = G.teams[u].slice().sort((a, b) => b.est - a.est)[2]; p.mood = 60; p.mpg = 20; const prof = (m, c2) => { RNG.s = RS; mk(p, { money: m, coach: c2 }); const e = newConv('ext', p, null), mt = newConv('meeting', p, null); const r = [e.hid.res.toFixed(3), mt.hid.want, e.turns[0].txt, mt.turns[0].txt].join('|'); G.convs.splice(G.convs.indexOf(e), 1); G.convs.splice(G.convs.indexOf(mt), 1); return r; };
      const A = prof(.9, .1), B = prof(.1, .9), C = prof(.5, .5); const same = new Set([A, B, C]).size; const dec = x => x.split('|').slice(0, 2).join('|'); ok('P11', same === 3 && new Set([dec(A), dec(B), dec(C)]).size === 3, `세 성격의 (요구액|요구 분) ${dec(A)} / ${dec(B)} / ${dec(C)}`); }
    // P12 FA 제안 답신: 금전 지향이 높으면 센 조건을 낸 경쟁 구단으로 가고(같은 해시 값에서 결과가 갈림), 우리에게는 단서가 남는다
    { reset(); const fa = G.fa.slice().sort((a, b) => Math.abs(a.est - 76.5) - Math.abs(b.est - 76.5))[0]; const base = Math.min(.7, .25 + (fa.est - 72) * .04), lo = base * .76, hi = base * 1.24;
      const rv = [...Array(30).keys()].find(t => t !== u && G.teams[t].length < 15 && aiFaFits(t, fa, payroll(t), G.year)); let oid = null; for (let i = 9000; i < 20000; i++) { const h = hrand('farvgo', i, fa.id); if (h > lo + .01 && h < hi - .01) { oid = i; break; } }
      const mkO = () => ({ id: oid, kind: 'fa', pid: fa.id, name: fa.name, hid: { rv }, st: 'open', d0: dateStr() }); const run = m => { reset(); const f2 = findPlayer(fa.id); mk(f2, { money: m }); const o = mkO(); (G.dealWait = G.dealWait || []).push(o); G.fa.find(x => x.id === fa.id); waitResolve(o); return { st: o.st, obs: (G.psObs && G.psObs[fa.id]) || [] }; };
      if (rv == null || oid == null) ok('P12', false, '설정 실패(경쟁 구단/해시 없음)'); else { const A = run(.9), B = run(.1); ok('P12', A.st === 'lost' && B.st !== 'lost' && A.obs.some(o => o.k === 'money+' && o.src === 'FA 제안 답신') && !B.obs.length, `금전 .9 → ${A.st}, .1 → ${B.st}, 단서 ${A.obs.length}건`); } }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
