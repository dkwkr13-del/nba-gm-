// AI 구단의 케미·성격 고려 영입(aichem.js) 테스트
// 실행: node NBA_GM/web/tests/aichem_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 20) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; UI.modal = null; achReset(); }, u = me();
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length, sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
    const mk = (p, o) => { const pl = personOfPlayer(p); chTraits(p); Object.assign(pl, o); achReset(); return pl; };
    const AI = () => Object.keys(G.teams).map(Number).filter(t => t !== u);
    // A0 점수는 결정적이고 범위·분포가 적당하다(난수 미사용, 평균 0 근처)
    { reset(); const rs = RNG.s, fits = [], prefs = []; for (const t of AI()) for (let k = 1; k <= 4; k++) { const o = G.teams[(t + k * 5) % 30][k]; if (!o) continue; fits.push(achFit(t, o).v); prefs.push(achPref(t, o)); }
      const f2 = []; for (const t of AI()) for (let k = 1; k <= 4; k++) { const o = G.teams[(t + k * 5) % 30][k]; if (!o) continue; f2.push(achFit(t, o).v); }
      ok('A0', RNG.s === rs && JSON.stringify(fits) === JSON.stringify(f2) && Math.min(...fits) >= -3 && Math.max(...fits) <= 2.5 && Math.abs(mean(fits)) < .6 && sd(fits) > .3 && Math.abs(mean(prefs)) < .4 && Math.max(...prefs.map(Math.abs)) <= 2.8, `궁합 평균 ${mean(fits).toFixed(2)} 편차 ${sd(fits).toFixed(2)} [${Math.min(...fits).toFixed(1)}, ${Math.max(...fits).toFixed(1)}], 선호 평균 ${mean(prefs).toFixed(2)}, RNG 불변`); }
    // A1 같은 후보 목록에서 성격 축만 바꾸면 선택이 달라진다 (궁합 좋은 쪽을 고른다)
    { reset(); const t = AI()[3], pool = Object.keys(G.teams).map(Number).filter(x => x !== t && x !== u).flatMap(x => G.teams[x]).sort((a, b) => b.est - a.est).slice(20, 80);
      const a = pool[0], c2 = pool.find(p => Math.abs(p.est - a.est) < .6 && p.id !== a.id) || pool[1]; a.est = c2.est = 70;
      mk(a, { ego: .95, temper: .95, media: .95, lead: .1 }); mk(c2, { ego: .2, temper: .2, media: .2, work: .9, lead: .8 }); const fa = achFit(t, a).v, fc = achFit(t, c2).v;
      const pickAC = aiFaPick(t, [a, c2], 0), pickCA = aiFaPick(t, [c2, a], 0);
      ok('A1', fc > fa && pickAC === c2 && pickCA === c2, `궁합 ${fa.toFixed(1)} vs ${fc.toFixed(1)}, 순서를 바꿔도 같은 선수 선택`); }
    // A2 큰 차이(추정 OVR)는 궁합이 뒤집지 못한다 — 궁합은 보정이지 결정이 아니다
    { reset(); const t = AI()[5], pool = Object.keys(G.teams).map(Number).filter(x => x !== t && x !== u).flatMap(x => G.teams[x]).sort((a, b) => b.est - a.est), star = pool[3], role = pool[60]; mk(star, { ego: .95, temper: .95, media: .95 }); mk(role, { ego: .2, temper: .2, work: .9, lead: .8 });
      ok('A2', star.est - role.est > 8 && aiFaPick(t, [star, role], 0) === star, `추정 격차 ${(star.est - role.est).toFixed(1)}점이면 성격이 나빠도 스타를 고른다`); }
    // A3 선수 쪽 선호가 아주 나쁘면 1~2차에서는 거절당하고 3차에서는 받아들인다. 선호는 승리/금전 축을 따른다
    { reset(); const t = AI()[2], pool = G.teams[AI()[9]].slice(0, 3), p = pool[0]; const orig = achPref; let r0, r1, r2, pr;
      achPref = () => -2.8; try { r0 = aiFaPick(t, [p], 0); r1 = aiFaPick(t, [p], 1); r2 = aiFaPick(t, [p], 2); } finally { achPref = orig; }
      const order = Object.keys(G.teams).map(Number).sort((x, y) => (G.wins[y] || 0) - (G.wins[x] || 0)), top = order[0], bot = order[29];
      mk(p, { winning: 1, money: .5 }); const pw = [achPref(top, p), achPref(bot, p)]; mk(p, { winning: .5, money: 1 }); const cap = P.CAP * price(G.year), rich = order.find(x => cap - payroll(x) > cap * .25), poor = order.slice().reverse().find(x => cap - payroll(x) < -cap * .25), pm = rich != null && poor != null ? [achPref(rich, p), achPref(poor, p)] : [1, -1];
      ok('A3', r0 === null && r1 === null && r2 === p && pw[0] > pw[1] && pm[0] > pm[1], `선호 −2.8: 1·2차 거절, 3차 수락 · 승리 지향 ${pw.map(x => x.toFixed(1)).join('→')} · 금전 지향 ${pm.map(x => x.toFixed(1)).join('→')}`); }
    // A4 트레이드 평가: 안 맞는 선수를 받으면 −, 같은 구단의 안 맞는 선수를 내주면 +; 합은 대칭(받을 때 f, 내줄 때 −f)
    { reset(); const t = AI()[4], o = G.teams[AI()[10]][2]; mk(o, { ego: .95, temper: .95, media: .95, lead: .1 }); const inn = aiChemAdj(t, [o], []);
      let mine = null, fm = 0; for (const q of G.teams[t]) { mk(q, { ego: .95, temper: .95, media: .95, lead: .1 }); const f = achFit(t, q).v; if (f < fm) { fm = f; mine = q; } }
      const outg = aiChemAdj(t, [], [mine]), sym = aiChemAdj(t, [mine], []);
      ok('A4', inn.adj < 0 && inn.note && inn.note.p === o && mine && outg.adj > 0 && Math.abs(outg.adj + sym.adj) < 1e-9, `받음 ${inn.adj.toFixed(1)} (${inn.note && inn.note.k}), 같은 구단 안 맞는 선수 내줌 ${outg.adj.toFixed(1)} / 받음 ${sym.adj.toFixed(1)}`); }
    // A5 aiTradeEval 의 gain 에 반영된다(같은 거래, 보정만 켜고 끔)
    { reset(); const t = AI()[6], o = G.teams[AI()[12]][3], mine = G.teams[t].slice(-3)[0]; mk(o, { ego: .95, temper: .95, media: .95, lead: .1 }); const on = aiTradeEval(t, [o], [mine], [], []); const orig = aiChemAdj; aiChemAdj = () => null; let off; try { off = aiTradeEval(t, [o], [mine], [], []); } finally { aiChemAdj = orig; }
      ok('A5', on.gain < off.gain && Math.abs((off.gain - on.gain) - -on.chemAdj) < 1e-9 && Math.abs(on.chemAdj) <= 5, `보정 있음 ${on.gain.toFixed(2)} / 없음 ${off.gain.toFixed(2)} (보정 ${on.chemAdj.toFixed(2)})`); }
    // A6 FA 경쟁 구단: 후보 구단 중 (난수 순위 − 궁합·선호) 최소 구단이 경쟁자가 된다. 궁합 보정을 끄면 달라지는 선수가 있다
    { reset(); const slots = AI().slice(0, 10); slots.forEach(t => { G.teams[t].length = 12; }); const orig = aiFaFits; aiFaFits = () => true;
      let same = 0, diff = 0, tot = 0; const pool = G.teams[AI()[15]].slice(0, 12), origFit = achFit;
      try { for (const p of pool) { const fits = [...Array(30).keys()].filter(t => t !== G.user && G.teams[t] && G.teams[t].length < 15), r1 = faRival(p), sc = t => hrand('farv', p.id, G.year, t) - .06 * (achFit(t, p).v + achPref(t, p)), best = fits.slice().sort((a, b) => sc(a) - sc(b))[0];
          achFit = () => ({ v: 0 }); const r0 = faRival(p); achFit = origFit; tot++; if (r1 === best) same++; if (r1 !== r0) diff++; } } finally { aiFaFits = orig; achFit = origFit; }
      ok('A6', same === tot && diff >= 1 && diff < tot, `${tot}명 중 규칙대로 선택 ${same}, 궁합을 끄면 달라지는 경우 ${diff}`); }
    // A7 협상 발언: 궁합이 결정적일 때만 말한다(점수·성격 이름 없음). 우리 선수 대상 발언은 성향 단서로 남는다. 간격이 크면 말하지 않는다
    { reset(); let t = null, mine = null, give = null; for (const tt of AI()) { for (const m of G.teams[u].slice().sort((a, b) => b.est - a.est).slice(0, 8)) { for (const g of G.teams[tt]) { if (Math.abs(g.sal - m.sal) < m.sal * .15 && legalD({ give: [m.id], get: [g.id], gp: [], tp: [] }, tt).ok) { t = tt; mine = m; give = g; break; } } if (t != null) break; } if (t != null) break; }
      const o2 = aiTradeEval, last = c => c.turns.filter(x => x.who === 'them').slice(-1)[0];
      const run = (gapAdd, chemAdj, k, pl) => { aiTradeEval = (...a) => { const e = o2(...a); return Object.assign(e, { gain: -999, core: [], bad: [], ok: false, chem: { k, p: pl }, chemAdj }); };
        try { ensureTalk(); const c = newTradeConv(t, [mine.id], [give.id], null, false); const gm = G.people[c.who]; c.hid.rival = null; aiTradeEval = (...a) => { const e = o2(...a); return Object.assign(e, { gain: e.need - gapAdd, core: [], bad: [], chem: { k, p: pl }, chemAdj }); }; tradeOffer(c, gm); return last(c) && (last(c).txt || last(c).t || ''); } finally { aiTradeEval = o2; } };
      const l1 = run(2, -3, 'spotlight', mine), obs = ((G.psObs || {})[mine.id] || []).filter(o => /스포트라이트/.test(o.t || o.txt || '')), l2 = run(2, -3, 'misfit', mine), l3 = run(2, -3, 'leaderOut', give), l4 = run(14, -3, 'spotlight', mine);
      const clean = [l1, l2, l3].every(l => l && !/\d|ego|media|temper|궁합|점수|OVR/i.test(l.replace(/[가-힣\s]*[A-Za-z' .-]+[은는이가의를을]*/g, '')));
      ok('A7', /주목받는 스타/.test(l1) && /성향이 우리 라커룸/.test(l2) && /중심을 잡아/.test(l3) && !/주목받는 스타|라커룸/.test(l4 || '') && obs.length >= 1 && clean, `스포트라이트 “${(l1 || '').slice(0, 40)}…” · 큰 격차 “${(l4 || '').slice(0, 30)}…” · 단서 ${obs.length}건`); }
    // A8 오프시즌 통합(FA 시장이 며칠 열리므로 시장이 닫히는 프리시즌 시작까지): 같은 시작점에서 켠 채 두 번 돌리면 결과가 같다(결정적). 끄면 일부 영입이 달라지고, 리그 전력 분포는 거의 변하지 않는다
    { const sig = () => { const m = {}; for (const t in G.teams) for (const p of G.teams[t]) m[p.id] = +t; return m; };
      const sd2 = () => { const L = Object.keys(G.teams).map(t => mean(G.teams[t].map(p => p.est).sort((a, b) => b - a).slice(0, 8))); return sd(L); };
      const run = off => { reset(); const orig = aiFaPick; if (off) aiFaPick = (t, e) => e[0] || null; try { G.easy = true; let k = 0; while (!(G.phase === 'pre') && k++ < 6000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); } G.easy = false; } finally { aiFaPick = orig; } const r = { sig: sig(), sd: sd2(), phase: G.phase, y: G.year }; return r; };
      const a = run(false), b2 = run(false), c = run(true);
      const diff = Object.keys(a.sig).filter(id => a.sig[id] !== c.sig[id]).length, same = JSON.stringify(a.sig) === JSON.stringify(b2.sig);
      ok('A8', a.phase === 'pre' && same && diff > 0 && diff < 120 && Math.abs(a.sd - c.sd) < .8, `끝 단계 ${a.phase}, 재실행 동일 ${same}, 끄면 달라지는 선수 ${diff}명, 팀 전력 편차 ${a.sd.toFixed(2)} vs ${c.sd.toFixed(2)}`); }
    // A9 저장 왕복·옛 세이브: 새 저장 항목이 없고(계산값만), 불러온 뒤에도 같은 점수가 나온다
    { reset(); const t = AI()[1], o = G.teams[AI()[11]][1], before = achFit(t, o).v, keys0 = Object.keys(G).sort().join(','); const pk = await packSave({ slot: 0 }); const ld = await unpackSave(pk.str); const keys1 = Object.keys(ld.G).sort().join(','); G = ld.G; RNG.s = ld.rng; achReset(); const o2 = findPlayer(o.id);
      ok('A9', before === achFit(t, o2).v && keys0 === keys1 && !('ach' in G) && !('achFit' in G), `저장 전 ${before.toFixed(2)} = 불러온 뒤 ${achFit(t, o2).v.toFixed(2)}, 저장 키 변화 없음`); }
    // A10 읽기 전용·숨은 값 비노출: 점수 계산은 G 를 바꾸지 않고, 화면 어디에도 궁합 점수·성격 값이 나오지 않는다
    { reset(); const s0 = JSON.stringify(G); for (const t of AI().slice(0, 8)) { achFit(t, G.teams[(t + 4) % 30][0]); achPref(t, G.teams[(t + 4) % 30][1]); aiChemAdj(t, [G.teams[(t + 2) % 30][0]], [G.teams[t][1]]); }
      const g0 = JSON.stringify(G, (k, v) => k === 'people' ? undefined : v), g1 = JSON.stringify(JSON.parse(s0), (k, v) => k === 'people' ? undefined : v);
      UI.tab = 'trade'; let txt = ''; try { render(); txt = document.body.innerText; } catch (e) { txt = 'ERR ' + e.message; }
      ok('A10', g0 === g1 && !/궁합 점수|achFit|aiChemAdj|ego|temper/i.test(txt) && !/ERR/.test(txt), `G 불변(인물 기록 제외) ${g0 === g1}, 트레이드 화면 숨은 값 없음`); }
    return out; });
  for (const [id, c, n] of R) console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await b.close(); process.exit(R.some(r => !r[1]) || errs.length ? 1 : 0);
})();
