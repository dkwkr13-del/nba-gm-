// 부상 치료 선택 테스트(surg.js): 우리 팀 편지·결장 경기 수·복귀 뒤 재부상 위험·AI 결정·주 난수 불변 + 시즌 결장 총량(켬/끔 비교)
// 실행: node NBA_GM/web/tests/surg_test.js [시즌 수=2]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEASONS = +(process.argv[2] || 2);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const runTo = (ph, lim = 900) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; runTo('reg'); const S = G.S, u = me();
    for (let i = 0; i < 10; i++) stepOne();
    const hurt = (p, txt, g) => { S.inj[p.id] = { g, txt, g0: g, d: S.day }; };
    const L = G.teams[u].slice().sort((a, b) => b.est - a.est), r0 = RNG.s;
    // S1 우리 팀: 반월판 손상 → 편지(두 선택지, 권고 = 30세 이하 봉합), 봉합 선택 → 50~72경기
    const p1 = L[0]; hurt(p1, '반월판 손상', 40); const n0 = G.inbox.length; sgOffer(S, p1, u); const m1 = G.inbox[0];
    const okMsg = G.inbox.length === n0 + 1 && m1.type === 'sg' && m1.opts.length === 2 && m1.def === (p1.age <= 30 ? 'b' : 'a');
    resolveEffect(m1, 'b'); const g1 = S.inj[p1.id].g;
    ok('S1', okMsg && g1 >= 50 && g1 <= 72 && S.inj[p1.id].sg === 'fix' && !(S.sg && S.sg[p1.id]), `${p1.name}(${p1.age}세) 편지 권고 ${m1.def} → 봉합술 ${g1}경기 결장, 복귀 뒤 위험 추가 없음 (${m1.res})`);
    // S2 절제술: 14~20경기, 복귀 뒤 50경기 동안 부상 위험 ×1.3
    const p2 = L[1]; hurt(p2, '반월판 손상', 40); sgOffer(S, p2, u); resolveEffect(G.inbox[0], 'a'); const g2 = S.inj[p2.id].g, x2 = S.sg[p2.id];
    const inj = sgInjMul(S, p2); delete S.inj[p2.id]; const back = sgInjMul(S, p2);
    ok('S2', g2 >= 14 && g2 <= 20 && x2 && x2.m === 1.3 && inj === 1 && back === 1.3, `절제술 ${g2}경기 결장, 결장 중 곱 ${inj}, 복귀 뒤 곱 ${back} (${x2 ? x2.until - S.day : 0}경기 동안)`);
    // S3 손가락 골절 보호대: 1~3경기, 감각 저하(rust) 15경기·재부상 위험
    const p3 = L[2]; hurt(p3, '손가락 골절', 20); sgOffer(S, p3, u); resolveEffect(G.inbox[0], 'a'); const g3 = S.inj[p3.id].g;
    ok('S3', g3 >= 1 && g3 <= 3 && S.ret[p3.id] && S.ret[p3.id].rust === 15 && S.sg[p3.id].m === 1.25, `보호대 출전: ${g3}경기 뒤 복귀, 감각 저하 ${S.ret[p3.id] ? S.ret[p3.id].rust : 0}경기, 재부상 곱 ${S.sg[p3.id] ? S.sg[p3.id].m : '-'}`);
    // S4 답이 늦으면 그만큼 뺀다 · 복귀한 뒤 답하면 적용 안 함 · 표에 없는 부상은 묻지 않음
    const p4 = L[3]; hurt(p4, '어깨 와순 파열', 30); sgOffer(S, p4, u); const m4 = G.inbox[0]; m4.data.d = S.day - 5; resolveEffect(m4, 'b'); const g4 = S.inj[p4.id].g0, left4 = S.inj[p4.id].g;
    const p5 = L[4]; hurt(p5, '발 골절', 30); sgOffer(S, p5, u); const m5 = G.inbox[0]; delete S.inj[p5.id]; resolveEffect(m5, 'a');
    const p6 = L[5]; hurt(p6, '발목 염좌', 4); const n6 = G.inbox.length; sgOffer(S, p6, u);
    ok('S4', left4 === g4 - 5 && /이미 복귀/.test(m5.res) && G.inbox.length === n6, `5경기 늦은 답: 총 ${g4} → 남은 ${left4}경기 · 복귀 뒤 답 "${m5.res}" · 발목 염좌는 묻지 않음`);
    // S5 주 난수 불변(결정은 해시)
    ok('S5', RNG.s === r0, '치료 결정이 주 난수를 쓰지 않음');
    for (const p of [p1, p2, p3, p4, p6]) delete S.inj[p.id];
    // S6 AI: 바로 결정, 두 쪽 모두 나옴(해시)
    const T = [...Array(30).keys()].filter(t => t !== u); let A = 0, B = 0;
    for (const t of T) for (const p of G.teams[t].slice(0, 6)) { hurt(p, '발 피로골절', 25); sgOffer(S, p, t); if (S.inj[p.id].sg === 'rest') A++; else if (S.inj[p.id].sg === 'screw') B++; delete S.inj[p.id]; }
    ok('S6', A > 0 && B > A, `AI 발 피로골절 174명: 보존 ${A} · 수술 ${B} (권고는 수술)`);
    return out;
  });
  for (const [id, c, n] of R) console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`);
  const M = await pg.evaluate(async (SEASONS) => {
    const res = {};
    for (const on of [true, false]) {
      const keep = { o: sgOffer }; if (!on) sgOffer = () => {};
      previewLeague(11, 'real'); startGame(3, 11); G.easy = true; let lost = 0, dec = 0; const T0 = {};
      for (let s = 0; s < 1; s++) { let n = 0; while (G.phase !== 'reg' && n++ < 900) stepOne();
        n = 0; while (G.phase === 'reg' && n++ < 400) { lost += Object.keys(G.S.inj).filter(id => { const p = findPlayer(+id); return p && typeof p.team === 'number'; }).length; stepOne(); } }
      dec = G.sgLog ? Object.values(G.sgLog).reduce((a, x) => a + x.a + x.b, 0) : 0;
      res[on ? 'on' : 'off'] = { lost, dec };
      sgOffer = keep.o;
    }
    return res;
  }, SEASONS);
  console.log(`측정(1시즌): 정규시즌 결장 선수·경기 수 켬 ${M.on.lost} / 끔 ${M.off.lost} (${((M.on.lost / M.off.lost - 1) * 100).toFixed(1)}%) · 치료 선택 시즌당 ${M.on.dec}건`);
  if (errs.length) console.log('FAIL 페이지 오류: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})();
