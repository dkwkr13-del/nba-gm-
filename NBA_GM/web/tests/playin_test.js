// 플레이인 토너먼트 테스트 (engine.js playoffsAll · piPlayDay · app.js piHtml)
// 실행: node NBA_GM/web/tests/playin_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(5, 11); G.easy = true; let n = 0; while (G.phase !== 'po' && n++ < 1600) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s, P = G.po, S = G.S, st = { E: standings('E'), W: standings('W') }, rec0 = JSON.stringify(S.rec), gp = {}; for (const t in G.teams) for (const p of G.teams[t]) gp[p.id] = p.ss ? p.ss.g : 0;
    // P1 정규시즌 직후: 1~6위만 시드, 7~10위는 플레이인 명단, 1라운드 대진은 아직 없다
    ok('P1', P.pi && ['E', 'W'].every(c => P.seeds[c].join() === st[c].slice(0, 6).join() && P.pi[c].t.join() === st[c].slice(6, 10).join() && !P.br[c].length) && !P.series.length,
      `동부 플레이인 ${P.pi.E.t.map(t => ABBR[t]).join('·')} / 서부 ${P.pi.W.t.map(t => ABBR[t]).join('·')}`);
    // P2 첫날: 7-8위전(7위 홈), 9-10위전(9위 홈) 단판. 시리즈·전적·개인 기록은 그대로
    poReveal(); const ok2 = ['E', 'W'].every(c => { const X = P.pi[c], [g1, g2] = X.g; return X.g.length === 2 && g1.h === X.t[0] && g1.a === X.t[1] && g2.h === X.t[2] && g2.a === X.t[3] && g1.ph !== g1.pa && g2.ph !== g2.pa; });
    ok('P2', ok2 && !P.series.length && P.pi.day === 1 && !P.pi.done, `동부 ${P.pi.E.g.map(g => `${ABBR[g.h]} ${g.ph}-${g.pa} ${ABBR[g.a]}`).join(', ')}`);
    // P3 둘째 날: 7-8전 패자(홈) vs 9-10전 승자 → 7번 = 7-8전 승자, 8번 = 결정전 승자. 대진 1-8 2-7 3-6 4-5
    poReveal(); const ok3 = ['E', 'W'].every(c => { const X = P.pi[c], [g1, g2, g3] = X.g, sd = P.seeds[c]; return g3 && g3.h === g1.l && g3.a === g2.w && sd.length === 8 && sd[6] === g1.w && sd[7] === g3.w && X.out.includes(g2.l) && X.out.includes(g3.l) && P.br[c].map(z => z.join()).join('|') === [0, 1, 2, 3].map(i => [sd[i], sd[7 - i]].join()).join('|'); });
    ok('P3', ok3 && P.pi.done && JSON.stringify(S.rec) === rec0 && Object.keys(gp).every(id => { const p = findPlayer(+id); return !p || !p.ss || p.ss.g === gp[id]; }), `동부 7번 ${ABBR[P.seeds.E[6]]} · 8번 ${ABBR[P.seeds.E[7]]} · 탈락 ${P.pi.E.out.map(t => ABBR[t]).join('·')} · 전적·개인 경기 수 변화 없음`);
    // P4 우리 팀 상태와 화면
    const mine = piStatus(me()), h = piHtml(false).replace(/<[^>]+>/g, ' ');
    ok('P4', /플레이인/.test(h) && /8번 시드 결정전/.test(h) && (mine === null || mine === 'in' || mine === 'out'), `우리 ${ABBR[me()]} 상태 ${mine} · ${h.slice(0, 90)}`);
    // P5 플레이오프를 끝까지: 우승 팀은 시드 16팀 안, 플레이인 탈락 팀은 드래프트 로터리 대상
    let k = 0; while (G.phase === 'po' && k++ < 60) poReveal(); const all = P.seeds.E.concat(P.seeds.W), lot = typeof lotteryOrder === 'function' ? lotteryOrder() : [];
    const outs = P.pi.E.out.concat(P.pi.W.out), lotSet = new Set(Object.keys(G.teams).map(Number).filter(t => !all.includes(t)));
    ok('P5', P.champ != null && all.includes(P.champ) && all.length === 16 && outs.every(t => lotSet.has(t)) && lotSet.size === 14, `우승 ${ABBR[P.champ]} · 로터리 ${lotSet.size}팀(플레이인 탈락 ${outs.map(t => ABBR[t]).join('·')} 포함)`);
    // P6 같은 시점에서 다시 치르면 같은 결과(경기별 해시 시드) — 진행 전 다른 난수를 써도 같다
    { const g0 = JSON.stringify([P.pi.E.g, P.pi.W.g]); G = JSON.parse(snap); RNG.s = rs ^ 12345; rnd(); poReveal(); poReveal(); const g1 = JSON.stringify([G.po.pi.E.g, G.po.pi.W.g]); ok('P6', g0 === g1, `다시 치른 플레이인 결과 같음 ${g0 === g1}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
