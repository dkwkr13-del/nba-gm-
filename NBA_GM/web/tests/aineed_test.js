// AI 로스터 니즈·포지션 균형(aiplan.js aiNeedAdj) 테스트
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 24) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; AIPL_ON = true; }, u = me(), AI = () => Object.keys(G.teams).map(Number).filter(t => t !== u);
    const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
    const topGrp = (t, g) => G.teams[t].slice().sort((a, b) => b.est - a.est).slice(0, 8).filter(p => posGrp(p) === g);
    // D0 결정적·읽기 전용·범위(−4~+4)
    { reset(); const rs = RNG.s, s0 = JSON.stringify(G, (k, v) => k === 'people' ? undefined : v), v = []; for (const t of AI()) for (const x of G.teams[(t + 3) % 30].slice(0, 5)) v.push(aiNeedAdj(t, [x], [G.teams[t][4]]));
      const v2 = []; for (const t of AI()) for (const x of G.teams[(t + 3) % 30].slice(0, 5)) v2.push(aiNeedAdj(t, [x], [G.teams[t][4]]));
      ok('D0', RNG.s === rs && JSON.stringify(v) === JSON.stringify(v2) && s0 === JSON.stringify(G, (k, v) => k === 'people' ? undefined : v) && Math.min(...v) >= -4 && Math.max(...v) <= 4, `${v.length}건 범위 [${Math.min(...v)}, ${Math.max(...v)}], RNG·상태 불변`); }
    // D1 공백: 실제 로스터에서 공백을 가장 크게 만드는 거래는 감점, 부족한 군을 채우는 거래는 가점
    const search = () => { let worst = null, best = null; for (const t of AI()) for (const o of G.teams[t].slice().sort((a, b) => b.est - a.est).slice(0, 8)) for (const x of G.teams[(t + 5) % 30].slice(0, 10)) { const v = aiNeedAdj(t, [x], [o]); if (!worst || v < worst.v) worst = { t, o, x, v }; if (!best || v > best.v) best = { t, o, x, v }; } return { worst, best }; };
    { reset(); const { worst, best } = search(); ok('D1', worst.v < 0 && best.v > 0, `가장 나쁜 거래 ${worst.v} / 가장 좋은 거래 ${best.v} (한 팀 로스터의 같은 군 공백·과잉 기준)`); }
    // D2 과잉: 이미 4명을 넘은 군의 선수를 더 받으면 감점, 같은 군 선수를 내주면 가점
    { reset(); let r = null; for (const t of AI()) for (const g of ['G', 'W', 'B']) { if (topGrp(t, g).length >= 4) { const o = G.teams[(t + 4) % 30].find(p => posGrp(p) === g && p.est >= G.teams[t].slice().sort((a, b) => b.est - a.est)[7].est + 1), other = G.teams[t].filter(p => posGrp(p) !== g).sort((a, b) => a.est - b.est)[0]; if (o && other) { r = { t, o, other, g }; break; } } if (r) break; }
      const take = r ? aiNeedAdj(r.t, [r.o], [r.other]) : null; ok('D2', r && take <= 0, `이미 4명 이상인 ${r && r.g}군을 더 받는 거래 ${take}`); }
    // D3 지명권만 오가는 거래·같은 군 맞교환은 0 근처, 리그 평균은 중립(평균 |보정| 작고 부호 치우침 없음)
    { reset(); const t = AI()[2], same = aiNeedAdj(t, [], []); const v = []; for (const tt of AI()) for (const x of G.teams[(tt + 6) % 30].slice(0, 8)) v.push(aiNeedAdj(tt, [x], [G.teams[tt][8]]));
      ok('D3', same === 0 && Math.abs(mean(v)) < .8 && mean(v.map(Math.abs)) < 2, `빈 거래 ${same}, 평균 ${mean(v).toFixed(2)}, 평균 절댓값 ${mean(v.map(Math.abs)).toFixed(2)}`); }
    // D4 계획별 비중: 우승 쪽이 탱킹보다 크게 반영, 반영 후 aiTradeEval 에 정확히 더해진다, 끄면 0
    { reset(); const { worst } = search(), set = (tt, st) => { G.aiPl = G.aiPl || {}; G.aiPl[tt] = { st, nx: null, y: G.year, ph: G.phase, wk: Math.floor(G.S.day / 7), d: G.S.day }; };
      set(worst.t, 'contend'); const c = aiNeedAdj(worst.t, [worst.x], [worst.o]); set(worst.t, 'tank'); const k = aiNeedAdj(worst.t, [worst.x], [worst.o]);
      const e = aiTradeEval(worst.t, [worst.x], [worst.o], [], []); AIPL_ON = false; const off = aiNeedAdj(worst.t, [worst.x], [worst.o]); AIPL_ON = true;
      ok('D4', Math.abs(c) > Math.abs(k) && Math.abs(e.needAdj - k) < 1e-9 && off === 0, `우승 도전 ${c.toFixed(2)} vs 탱킹 ${k.toFixed(2)}, gain 반영 ${e.needAdj.toFixed(2)}, 끄면 ${off}`); }
    // D5 시즌 통합: 켠 채 재실행 동일. 포지션 공백(실제 NBA 로테이션 범위 PL_GRP_MIN 밖: 가드·빅 2명 미만, SF 0명) 군 수를
    //    로스터가 다 찬 플레이오프 시작 시점에 센다(오프시즌 첫날은 계약 만료 선수가 빠진 직후라 FA 전 빈자리까지 섞인다).
    //    실제 개막 로스터보다 3개 넘게 늘지 않는다(8개 리그: 개막 2.1 · 켬 2.9 · 끔 3.5). 켬·끔 한 시드 비교는 뺐다 — 2026-12-19 실제 출전 포지션으로 바꾼 뒤
//    개막 실제 로스터 공백이 6개(SF 없는 팀 5곳)가 됐고, 바꾸기 전 판에서도 시드 12는 켬 6 · 끔 1, 시드 11은 켬 3 · 끔 6으로 시드마다 방향이 바뀌었다.
    { const cnt = () => { let h = 0; for (const t in G.teams) for (const g of ['G', 'W', 'B']) if (topGrp(+t, g).length < PL_GRP_MIN[g]) h++; return h; };
      reset(); const base = cnt();
      const run = on => { reset(); AIPL_ON = on; G.easy = true; let k = 0, holes = null; while (G.phase !== 'off' && k++ < 6000) { if (G.phase === 'po' && holes === null) holes = cnt(); if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); } G.easy = false;
        const m = {}; for (const t in G.teams) for (const p of G.teams[t]) m[p.id] = +t; AIPL_ON = true; return { m, holes }; };
      const a = run(true), b2 = run(true), c = run(false); ok('D5', JSON.stringify(a.m) === JSON.stringify(b2.m) && a.holes !== null && a.holes <= base + 3, `재실행 동일, 플레이오프 시작 포지션 공백 군 ${a.holes}개(끔 ${c.holes}개 · 개막 실제 로스터 ${base}개)`); }
    // D6 협상 발언: 포지션 균형이 결정적일 때만 말하고, 점수·군 이름은 말하지 않는다
    { reset(); const { worst } = search(); let line = null, line2 = null; const o2 = aiTradeEval; const run = gapAdd => { aiTradeEval = (...a) => { const e = o2(...a); return Object.assign(e, { gain: e.need - gapAdd, core: [], bad: [], chem: null, chemAdj: 0, needAdj: -3 }); };
        try { ensureTalk(); let give = null, get = null; for (const o of G.teams[worst.t]) { const g = G.teams[u].find(p => legalD({ give: [p.id], get: [o.id], gp: [], tp: [] }, worst.t).ok); if (g) { give = g; get = o; break; } } if (!give) return 'NOLEGAL'; const c = newTradeConv(worst.t, [give.id], [get.id], null, false); c.hid.rival = null; tradeOffer(c, G.people[c.who]); const l = c.turns.filter(x => x.who === 'them').slice(-1)[0]; return l && l.txt; } finally { aiTradeEval = o2; } };
      line = run(2); line2 = run(14); ok('D6', /포지션 균형/.test(line || '') && !/포지션 균형/.test(line2 || '') && !/\d|가드|윙|빅|점수/.test((line || '').replace(/[A-Za-z' .-]+/g, '')), `결정적 “${(line || '').slice(0, 40)}…” · 큰 격차: 말 없음`); }
    return out; });
  for (const [id, c, n] of R) console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await b.close(); process.exit(R.some(r => !r[1]) || errs.length ? 1 : 0);
})();
