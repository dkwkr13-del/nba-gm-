// 3-2-1 드래프트 로터리 테스트 (engine.js lotteryOrder · draftSetup · trade_talk.js PROT_N)
// 실행: node NBA_GM/web/tests/lottery_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(5, 11); G.easy = true; let n = 0; while (G.phase !== 'po' && n++ < 1600) stepOne();
    let k = 0; while (G.phase === 'po' && k++ < 60) poReveal();
    const P = G.po, d = G.draft, seq = d.orig || d.seq, lot = seq.slice(0, 16), Y = draftYearNow();
    // L1 대상 16팀 = 플레이인 못 간 10팀 + 9·10위 4팀 + 7-8위전 패자 2팀. 1라운드 17~30은 나머지 14팀 성적 역순, 2라운드 30팀
    const want = new Set(); for (const c of ['E', 'W']) { const X = P.pi[c], six = P.seeds[c].slice(0, 6); for (let t = 0; t < 30; t++) if (conf(t) === c && !six.includes(t) && !X.t.includes(t)) want.add(t); want.add(X.t[2]); want.add(X.t[3]); want.add(X.g[0].l); }
    const rest = seq.slice(16, 30), restOk = rest.every((t, i) => i === 0 || G.wins[rest[i - 1]] <= G.wins[t]);
    ok('L1', want.size === 16 && lot.every(t => want.has(t)) && new Set(lot).size === 16 && rest.every(t => !want.has(t)) && restOk && seq.length === 60 && new Set(seq.slice(30)).size === 30,
      `${Y} 로터리 16팀 · 1순위 ${ABBR[seq[0]]} · 7-8위전 패자 ${ABBR[P.pi.E.g[0].l]}·${ABBR[P.pi.W.g[0].l]} 포함`);
    // L2 실제 리그 시작: 2026 1순위 WAS는 2027 1순위 불가, 2025·2026 Top-5 UTA는 2027 Top-5 불가. 기록은 최근 3년만
    const H = G.lotHist, ab = a => ABBR.indexOf(a);
    ok('L2', Y === 2027 && seq[0] !== ab('WAS') && !seq.slice(0, 5).includes(ab('UTA')) && H[2027].join() === seq.slice(0, 5).join() && Object.keys(H).length === 3, `2026 원구단 Top-5 ${H[2026].map(t => ABBR[t]).join('·')} · 2027 Top-5 ${seq.slice(0, 5).map(t => ABBR[t]).join('·')}`);
    // L3 추첨 확률(몬테카를로, 플레이인 기록 없이 정규시즌 순위): 공 37개 — 강등 3팀 1순위 각 2/37, 3개 팀 3/37, 7-8 패자 1/37. 강등 팀은 12순위 밑으로 안 떨어진다
    G.phase = 'off'; G.lotHist = {}; const w = {}; for (let t = 0; t < 30; t++) w[t] = 10 + t + (t >= 15 ? .5 : 0); G.wins = w;   // 승수 = 팀 번호 순(동률 없음)
    const N = 30000, first = {}, worst = {}, top4 = {}; for (let t = 0; t < 30; t++) { first[t] = 0; worst[t] = 0; top4[t] = 0; }
    let relLow = 0; for (let i = 0; i < N; i++) { const s = lotteryOrder(); first[s[0]]++; for (let j = 0; j < 4; j++) top4[s[j]]++; for (let j = 0; j < 16; j++) worst[s[j]] = Math.max(worst[s[j]], j + 1); }
    const byC = c => [...Array(30).keys()].filter(t => conf(t) === c).sort((a, b) => w[b] - w[a]), E = byC('E'), Wc = byC('W');
    const non = E.slice(10).concat(Wc.slice(10)).sort((a, b) => w[a] - w[b]), rel = non.slice(0, 3), three = non.slice(3), nine = [E[8], E[9], Wc[8], Wc[9]], l78 = [E[7], Wc[7]];
    const avg = L => L.reduce((a, t) => a + first[t], 0) / L.length / N, mx = L => Math.max(...L.map(t => worst[t]));
    ok('L3', Math.abs(avg(rel) - 2 / 37) < .006 && Math.abs(avg(three) - 3 / 37) < .006 && Math.abs(avg(nine) - 2 / 37) < .006 && Math.abs(avg(l78) - 1 / 37) < .005 && mx(rel) <= 12 && mx(three) === 16 && [E[6], Wc[6], ...E.slice(0, 6)].every(t => first[t] === 0),
      `1순위 확률: 강등 ${(avg(rel) * 100).toFixed(1)}%(실제 5.4) · 일반 ${(avg(three) * 100).toFixed(1)}%(8.1) · 9·10위 ${(avg(nine) * 100).toFixed(1)}%(5.4) · 7-8 패자 ${(avg(l78) * 100).toFixed(1)}%(2.7) · 강등 팀 최저 ${mx(rel)}순위`);
    // L4 연속 제한: 작년 1순위 팀은 1순위 불가, 2년 연속 Top-5 팀은 Top-5 불가(원구단 기준)
    { const a = rel[0], b2 = three[0], Yn = draftYearNow(); G.lotHist = { [Yn - 1]: [a, b2, 1, 2, 3], [Yn - 2]: [b2, 4, 5, 6, 7] }; let a1 = 0, b5 = 0, aT = 0; for (let i = 0; i < 4000; i++) { const s = lotteryOrder(); if (s[0] === a) a1++; if (s.slice(0, 5).includes(b2)) b5++; if (s[1] === a) aT++; }
      ok('L4', a1 === 0 && b5 === 0 && aT > 0, `작년 1순위 ${ABBR[a]} 올해 1순위 ${a1}회 · 2년 연속 Top-5 ${ABBR[b2]} 올해 Top-5 ${b5}회 · ${ABBR[a]} 2순위 ${aT}회`); }
    // L5 새 거래 보호는 Top-12~15 불가
    ok('L5', !PROT_N.some(x => x >= 12 && x <= 15) && PROT_N.includes(16) && /Top-12~15/.test(protErr(me(), { rd: 1, cur: false, orig: me(), own: me() }, { n: 14, fb: '2x2R' })), `보호 선택지 ${PROT_N.join('·')}`);
    return out;
  });
  let fail = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) fail++; }
  if (errs.length) console.log('page errors:', errs.slice(0, 3)); await b.close(); process.exit(fail ? 1 : 0);
})();
