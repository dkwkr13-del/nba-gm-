// 직접 지휘 테스트(ingame.js): 아무것도 안 바꾸면 결과가 끈 것과 똑같다(정규시즌·플레이오프 한 시즌) · 멈춘 화면 = 실제 경기 그 쿼터 · 결정이 출전 시간·작전에 반영 · 결정 효과 크기 · 멈춘 동안 저장 막음
// 실행: node NBA_GM/web/tests/ingame_test.js [시드=7]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEED = +(process.argv[2] || 7);
(async () => {
  const b = await chromium.launch(), errs = [];
  const season = async (mode) => { const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    return pg.evaluate(async ([SEED, mode]) => {
      previewLeague(SEED, 'real'); const T = ABBR.indexOf('OKC'); startGame(T, SEED); G.easy = true;
      let n = 0; while (G.phase !== 'reg' && n++ < 900) stepOne();
      if (mode) G.co = { on: true }; const P = { reg: 0, po: 0 }, chk = []; let save = null, rsKeep = true, modal = 0;
      for (let i = 0; i < 4000 && G.phase !== 'draft' && G.phase !== 'off'; i++) {
        CO_LIVE = !!mode; let r = stepOne(); CO_LIVE = false;
        if (r === 'pause') { const C = coPend(); P[C.kind]++; const rs = RNG.s, v = [0, 1, 2].map(q => coView(q)); if (RNG.s !== rs) rsKeep = false;
          if (chk.length < 3) { const f = pxGame(G.S, C.h, C.a, C.prep.ctx); RNG.s = rs; chk.push([0, 1].every(j => [0, 1, 2].every(q => f.q[j ? 'a' : 'h'][q] === v[2].Q[j][q])) && v[0].Q[0][0] === f.q.h[0]); }
          if (save == null) { save = await saveSlot(3); modal = coModal().length; }
          while (coAct('cogo') !== 'run'); CO_LIVE = true; r = stepOne(); CO_LIVE = false; if (coPend()) return { err: '이어 치른 뒤에도 멈춘 경기가 남음' }; }
      }
      const po = G.po ? G.po.series.map(z => [z.a, z.b, z.w, (z.games || []).map(g => g.join(':')).join(',')].join('|')).join(';') : '';
      const sig = JSON.stringify([G.S.rec, G.userLog.map(g => [g.day, g.ph, g.pa, (g.bh || []).length]), po, G.po && G.po.champ, RNG.s, G.news.length, G.teams[T].map(p => [p.id, p.ovr])]);
      return { sig, P, chk, save, rsKeep, modal, ph: G.phase };
    }, [SEED, mode]); };
  const A = await season(false), B = await season(true);
  const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate((SEED) => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), M = [];
    previewLeague(SEED, 'real'); const T = ABBR.indexOf('OKC'); startGame(T, SEED); G.easy = true;
    let n = 0; while (G.phase !== 'reg' && n++ < 900) stepOne(); while (G.S.day < 5) stepOne();
    const S = G.S, opp = ABBR.indexOf('DEN'), d0 = { pace: 0, off: 'base', def: 'base', rot: 'base', out: null, more: null }, N = 400;
    const game = (i, D) => pxGame(S, T, opp, { seed: 5000 + i * 7919, fo: null, e: 0, pace: 0, cl: [0, 0], co: D ? { k: 0, D } : undefined });
    const run = D => { let m = 0, pts = 0; for (let i = 0; i < N; i++) { const r = game(i, D); m += r.ph - r.pa; pts += r.ph + r.pa; } return { m: m / N, pts: pts / N }; };
    const at = (q, d) => { const D = [null, null, null]; D[q] = Object.assign({}, d0, d); return D; };
    // I3 결정이 출전 시간에 반영 · 출전 시간 정합
    const star = G.teams[T].filter(p => !S.inj[p.id]).sort((a, b) => b.est - a.est)[0]; let bad = [], tightUp = 0, outMax = 0;
    for (let i = 0; i < 150; i++) {
      const D = [Object.assign({}, d0, { rot: ['tight', 'rest', 'base'][i % 3], more: i % 5 === 0 ? G.teams[T][3].id : null }), i % 2 ? Object.assign({}, d0, { out: star.id, def: 'zone' }) : null, i % 4 === 0 ? Object.assign({}, d0, { pace: 1, off: 'three' }) : null];
      const r = game(i, D), base = game(i, null), ot = r.ot, L = r.L[0], tot = L.reduce((a, z) => a + z.min, 0);
      if (Math.abs(tot - (240 + 25 * ot)) > 0 || L.some(z => z.min > 42 + 5 * ot)) bad.push(`${i}: 합 ${tot} OT ${ot}`);
      if (i % 2) { const z = L.find(x => x.id === star.id), v = pxGame(S, T, opp, { seed: 5000 + i * 7919, fo: null, e: 0, pace: 0, cl: [0, 0], co: { k: 0, D, stop: 1 } }), m2 = v.T[0].P.find(x => x.id === star.id).min; outMax = Math.max(outMax, (z ? z.min : 0) - m2 - 5 * ot); }
      if (i % 3 === 0 && i % 2 === 0) { const top = x => x.slice().sort((a, c) => c.min - a.min).slice(0, 5).reduce((a, z) => a + z.min, 0); tightUp += top(L) - top(base.L[0]); }
    }
    ok('I3', !bad.length && outMax <= 8 && tightUp > 0, `출전 합 = 240 + 연장(어긋남 ${bad.length}건 ${bad.slice(0, 2).join(' / ')}) · 뺀 선수는 2쿼터 뒤 거의 안 뜀(가비지 타임 최대 ${outMax}분) · 주전 더 쓰기 → 주전 5명 출전 합 ${tightUp > 0 ? '증가' : '그대로'}`);
    // I4 효과 크기
    const base = run(null), E = {};
    for (const [nm, d] of [['fast', { pace: 1 }], ['slow', { pace: -1 }], ['star', { off: 'star' }], ['three', { off: 'three' }], ['paint', { off: 'paint' }], ['press', { def: 'press' }], ['zone', { def: 'zone' }], ['tight', { rot: 'tight' }], ['rest', { rot: 'rest' }]]) { const r = run(at(0, d)); E[nm] = { dm: r.m - base.m, dp: r.pts - base.pts }; }
    const outS = run(at(0, { out: star.id })).m - base.m;
    M.push('2쿼터부터 적용 시 우리 득실 변화: ' + Object.entries(E).map(([k, v]) => `${k} ${v.dm >= 0 ? '+' : ''}${v.dm.toFixed(2)}`).join(' · ') + ` · 에이스 빼기 ${outS.toFixed(2)} · 템포 빠르게 총점 ${E.fast.dp >= 0 ? '+' : ''}${E.fast.dp.toFixed(1)} 느리게 ${E.slow.dp.toFixed(1)}`);
    const tac = ['fast', 'slow', 'star', 'three', 'paint', 'press', 'zone', 'tight'].filter(k => Math.abs(E[k].dm) > 2);
    ok('I4', !tac.length && E.rest.dm < 0 && outS < -1 && E.fast.dp >= 6 && E.fast.dp <= 16 && E.slow.dp <= -5 && E.slow.dp >= -15, `작전 하나가 경기당 득실을 2점 넘게 바꾸지 않음(${tac.join(',') || '없음'}) · 주전 쉬게 ${E.rest.dm.toFixed(2)} · 에이스 빼기 ${outS.toFixed(2)} · 템포(3쿼터 동안) 총점 ${E.fast.dp.toFixed(1)}/${E.slow.dp.toFixed(1)}(실제 빠른·느린 팀 페이스 차 ±4포제션 근사)`);
    return { out, M };
  }, SEED);
  const out = [];
  out.push(['I1', !A.err && !B.err && A.sig === B.sig && B.P.reg >= 60, `직접 지휘 켜고 아무것도 안 바꾼 시즌 = 끈 시즌(정규시즌 ${B.P.reg}경기·플레이오프 ${B.P.po}경기 멈춤, ${A.sig === B.sig ? '기록·박스·플레이오프·난수 같음' : '다름'}) ${A.err || B.err || ''}`]);
  out.push(['I2', B.chk.length === 3 && B.chk.every(Boolean) && B.rsKeep, `멈춘 화면의 쿼터 점수 = 실제 경기(${B.chk.join(',')}) · 화면 계산이 주 난수를 안 건드림 ${B.rsKeep}`]);
  out.push(['I5', B.save === false && B.modal > 1000 && B.P.po >= 1, `멈춘 동안 저장 막힘 ${B.save === false} · 지휘 화면 ${B.modal}자 · 플레이오프도 멈춤 ${B.P.po}`]);
  let f = 0; for (const [id, p, n] of out.concat(R.out)) { console.log(`${p ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!p) f++; }
  for (const m of R.M) console.log('측정 ' + m);
  const pe = errs.filter(e => !/innerHTML/.test(e)); if (pe.length) console.log('페이지 오류: ' + pe.slice(0, 3).join(' | '));
  console.log(f ? `${f}개 실패` : '모두 통과'); await b.close();
})();
