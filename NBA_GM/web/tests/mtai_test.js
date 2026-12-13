// AI끼리 3·4팀 트레이드 테스트 (market.js buildMulti·bestMulti·bestDeal·doDeal · trade_talk.js mtLegal·mtExec)
// 실행: node NBA_GM/web/tests/mtai_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(41, 'real'); startGame(8, 41); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne(); while (G.S.day < DEADLINE_DAY - 4) stepOne(); ensurePicks();
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; };
    // 판매 팀의 주전급을 차례로 보며 다자 구성이 나오는 첫 사례
    const find = () => { for (let s = 0; s < 30; s++) { if (s === G.user) continue; for (const X of G.teams[s].filter(p => p.est >= 72 && !isCore(s, p) && !p.td && !p.tw).sort((a, c) => c.est - a.est).slice(0, 3)) { const m = bestMulti(s, X, [], { panic: true }); if (m) return m; } } return null; };
    const m = find(), sig = d => d ? d.T.join() + '|' + d.mv.map(x => x.k + x.id + ':' + x.from + '>' + x.to).join() : '';
    ok('M1', m && (m.T.length === 3 || m.T.length === 4) && !m.T.includes(G.user) && mtLegal(m.T, m.mv).ok, m ? `${m.T.length}팀: ${m.T.map(t => ABBR[t]).join('·')} · ${m.X.name} ${ABBR[m.s]}→${ABBR[m.b]}` : '없음');
    if (!m) return out;
    // 팀별 판단: 판매 팀은 2팀 거래 + 마찰분, 흡수 팀은 손해가 없을 것(연봉 덜기 받는 팀 기준), 구매 팀은 2팀 기준(마감 패닉)
    const per = t => ({ iP: m.mv.filter(x => x.k === 'p' && x.to === t).map(x => findPlayer(x.id)), oP: m.mv.filter(x => x.k === 'p' && x.from === t).map(x => findPlayer(x.id)), iK: m.mv.filter(x => x.k === 'k' && x.to === t).map(x => pickById(x.id)), oK: m.mv.filter(x => x.k === 'k' && x.from === t).map(x => pickById(x.id)) });
    const ev = t => { const x = per(t); return aiTradeEval(t, x.iP, x.oP, x.iK, x.oK, t === m.s ? { panic: true } : {}); };
    const es = ev(m.s), ea = m.T.slice(2).map(ev), eb = ev(m.b), bNeed = ((typeof plWinNow === 'function' ? plWinNow(m.b) : teamMode(m.b) === 'contend') ? .5 : 2) - 3;
    ok('M2', es.ok && es.gain >= es.need + MT_FRICTION - 1e-9 && ea.every(e => e.gain >= 0 && !e.block) && aiVal(m.b, m.X) - per(m.b).oP.reduce((a, p) => a + aiVal(m.b, p), 0) + per(m.b).iK.reduce((a, k) => a + aiPickVal(m.b, k), 0) - per(m.b).oK.reduce((a, k) => a + aiPickVal(m.b, k), 0) >= bNeed - 1e-9,
      `판매 ${es.gain.toFixed(1)}/${(es.need + MT_FRICTION).toFixed(1)} · 흡수 ${ea.map(e => e.gain.toFixed(1)).join(',')} · 구매 ${eb.gain.toFixed(1)}`);
    // 체결: 자산 이동 · 거래 기록 · 로스터 15명 이하
    const F = m.mv.filter(x => x.k === 'p' && x.from === m.b && x.to !== m.s), L0 = (G.tradeLog || []).length, r = doDeal(m, 'deadline'), last = G.tradeLog[G.tradeLog.length - 1];
    ok('M3', r.ok && m.X.team === m.b && F.every(x => findPlayer(x.id).team === x.to) && G.tradeLog.length === L0 + 1 && last.multi && last.multi.length === m.T.length && m.T.every(t => G.teams[t].length <= 15), `${r.msg} · ${last.mv.map(x => x.n + '→' + ABBR[x.to]).join(', ')}`);
    // 같은 상태면 같은 구성(난수 없음) · 계산 캐시는 탐색이 끝나면 꺼진다
    fresh(); const m2 = find(); fresh(); const m3 = find();
    ok('M4', sig(m2) === sig(m) && sig(m3) === sig(m) && AIV_MEMO === null, `재실행 같음 · 캐시 ${AIV_MEMO === null ? '꺼짐' : '켜짐'}`);
    // 선택: 2팀 제안이 있을 때도 판매 팀 몫이 더 큰 쪽을 고른다
    fresh(); const two = bestBid(m.s, findPlayer(m.X.id), [], { panic: true }), d = bestDeal(m.s, findPlayer(m.X.id), [], { panic: true });
    ok('M5', d && (two ? d.sSurplus >= two.sSurplus - 1e-9 : d.multi), `2팀 ${two ? two.sSurplus.toFixed(1) : '없음'} · 고른 쪽 ${d ? (d.multi ? d.T.length + '팀' : '2팀') + ' ' + d.sSurplus.toFixed(1) : '없음'}`);
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) console.log('pageerror', errs.slice(0, 3));
  console.log(`${R.length - f}/${R.length}`); await b.close(); process.exit(f || R.length < 5 ? 1 : 0);
})();
