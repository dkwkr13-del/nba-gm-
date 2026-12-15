// 트레이드 요청 테스트 (market.js trq* · game.js 연결 · app.js 표시)
// 실행: node NBA_GM/web/tests/treq_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(41, 'real'); startGame(4, 41); G.easy = true; const u = me(); let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne(); while (G.S.day < 20) stepOne(); G.easy = false;
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; G.treqs = []; G.ob = G.ob || {}; G.ob.pay = 9999; };
    const ts = () => Object.keys(G.teams).map(Number).filter(t => t !== u);
    const star = t => { const rk = trqRanks(); return G.teams[t].filter(p => trqElig(t, p, rk[p.id]) && rk[p.id] <= TRQ_STAR)[0]; };
    // R1 계기: 같은 선수라도 지는 팀·리빌딩이면 가중치가 크고, 막 FA로 온 선수·계약 마지막 해·신인 계약은 요청하지 않는다
    { fresh(); const rk = trqRanks(), t = ts().find(x => star(x)), p = star(t);
      const rec = G.S.rec[t].slice(); G.S.rec[t] = [4, 16]; const wBad = trqWeight(t, p, rk[p.id]); G.S.rec[t] = [16, 4]; const wGood = trqWeight(t, p, rk[p.id]); G.S.rec[t] = rec;
      const e0 = trqElig(t, p, rk[p.id]); p.fasY = G.year; const e1 = trqElig(t, p, rk[p.id]); p.fasY = null; const y0 = p.years; p.years = 1; const e2 = trqElig(t, p, rk[p.id]); p.years = y0;
      const rook = Object.values(G.teams).flat().find(q => q.rookie && q.age >= 23 && rk[q.id] <= TRQ_ROLE);
      ok('R1', wBad > wGood * 4 && e0 && !e1 && !e2 && (!rook || !trqElig(rook.team, rook, rk[rook.id])), `${p.name}: 4-16 가중 ${wBad.toFixed(2)} · 16-4 ${wGood.toFixed(2)} · FA 직후 ${e1} · 계약 마지막 해 ${e2}`); }
    // R2 요청 생성: 공개 소식·선호 행선지 2곳·중복 요청 없음
    { fresh(); const t = ts().find(x => star(x)), p = star(t), q = trqMake(t, p, true, 'reg'), rk = trqRanks();
      const news = G.news.slice(-3).some(x => x.txt.includes('[트레이드 요청]') && x.txt.includes(p.name));
      ok('R2', trqOpen(p) && q.want.length === 2 && !q.want.includes(t) && q.want[0] !== q.want[1] && news && !trqElig(t, p, rk[p.id]) && p.flag.includes('trade_req'), `${p.name}(${ABBR[t]}) 선호 ${q.want.map(x => ABBR[x]).join('·')} · ${q.why}`); }
    // R3 판매 팀 평가: 요청 선수는 원소속 구단이 10% 낮게 보고(오래 끌수록 20%까지) 요구치도 낮다 — 실제 요청 스타 거래는 시장가에 가깝다
    { fresh(); const t = ts().find(x => star(x)), p = star(t), e0 = aiTradeEval(t, [], [p], [], []); trqMake(t, p, true, 'reg'); const e1 = aiTradeEval(t, [], [p], [], []), e2 = aiTradeEval(t, [], [p], [], [], { req: true });
      ok('R3', e1.gain > e0.gain && Math.abs((e1.gain - e0.gain) - (1 - trqDisc(p)) * Math.max(0, aiVal(t, p))) < .01 && Math.abs(1 - trqDisc(p) - (1 - TRQ_DISC)) < .01 && TRQ_DISC >= .85 && TRQ_DISC < 1 && Math.abs(e2.need - TRQ_NEED * e1.need) < .01, `내줄 때 손실 ${(-e0.gain).toFixed(1)} → ${(-e1.gain).toFixed(1)} · 요구치 ${e1.need.toFixed(1)} → ${e2.need.toFixed(1)}`); }
    // R4 AI 구단: 마감 주간엔 요청 선수를 실제 입찰로 판다 → 요청 종료(이적)·표시 해제
    { fresh(); let done = null; for (const t of ts()) { const rk = trqRanks(); for (const p of G.teams[t].filter(q => trqElig(t, q, rk[q.id]))) { trqMake(t, p, rk[p.id] <= TRQ_STAR, 'reg'); } }
      while (G.S.day < DEADLINE_DAY - 4) stepOne(); const open0 = G.treqs.filter(q => q.st === 'open').length; trqTick(); const tr = G.treqs.filter(q => q.st === 'traded');
      done = tr.find(q => { const x = findPlayer(q.pid); return x && x.team === q.to; }) || tr[0]; const p = done && findPlayer(done.pid);   /* 예시: 요청 이적 뒤 다른 거래로 다시 옮겨진 선수(실제로도 있음 — 오프시즌 거래가 늘며 생김)는 빼고 고른다 */
      ok('R4', tr.length > 0 && p && p.team === done.to && !trqOpen(p) && !p.flag.includes('trade_req') && G.tradeLog.some(x => x.tag === 'treq'), `요청 ${open0}건 중 마감 주간 첫날 ${tr.length}건 이적${p ? ` (예: ${p.name} ${ABBR[done.t]}→${ABBR[done.to]})` : ''}`); }
    // R5 우리 선수 요청: 중요 메시지 · 잔류 설득은 기분·분위기 하락 · 연장 협상 거부
    { fresh(); const rk = trqRanks(), p = G.teams[u].filter(q => !q.rookie && !q.td && !q.tw && q.years >= 2).sort((a, c) => rk[a.id] - rk[c.id])[0]; const m0 = p.mood, sh0 = G.chem ? G.chem.shock[u] || 0 : 0;
      const q = trqMake(u, p, rk[p.id] <= TRQ_STAR, 'reg'), m = G.inbox.find(x => x.type === 'treq' && x.data.pid === p.id); resolve(m.id, 'keep');
      p.years = 1; const ex = extendOffer(p.id, 99, 4);
      ok('R5', m && m.crit && q.ans === 'keep' && p.mood < m0 && (!G.chem || (G.chem.shock[u] || 0) < sh0) && !ex.ok && /트레이드를 요청/.test(ex.msg), `${p.name}: 기분 ${m0} → ${p.mood} · 연장 "${ex.msg}"`); }
    // R6 요청 수용 → 다른 구단 문의가 소식함으로 · 1년 안에 못 보내면 잔류 + 약속 불이행
    { fresh(); const rk = trqRanks(), p = G.teams[u].filter(q => !q.rookie && !q.td && !q.tw && q.years >= 2 && q.est >= 70).sort((a, c) => rk[a.id] - rk[c.id])[1]; const q = trqMake(u, p, false, 'reg'); resolve(G.inbox.find(x => x.type === 'treq' && x.data.pid === p.id).id, 'shop');
      let c = 0; while (!G.inbox.some(x => x.type === 'trade_prop' && x.data.give && x.data.give.includes(p.id)) && c++ < 300) { G.clock++; trqTick(); }
      const prop = G.inbox.find(x => x.type === 'trade_prop' && x.data.give && x.data.give.includes(p.id));
      G.year++; const m1 = p.mood; trqExpire();
      ok('R6', prop && q.st === 'stay' && p.mood < m1 && memOf('PL' + p.id, 'promise_broken').length > 0, `${p.name}: 문의 ${prop ? prop.from : '없음'} · 1년 뒤 ${q.st} · 기분 ${m1} → ${p.mood}`); }
    // R7 화면: 트레이드 화면 요청 카드 · 선수 카드 표시
    { fresh(); const t = ts().find(x => star(x)), p = star(t); trqMake(t, p, true, 'reg'); const h = trqCard(), pm = playerModal(p.id);
      ok('R7', h.includes(p.name) && h.includes('트레이드 요청 선수') && pm.includes('트레이드 요청 중'), h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 160)); }
    // R8 같은 시드면 같은 결과(해시 난수)
    { fresh(); const a = trqRoll('off'), A = G.treqs.map(q => q.pid).join(); fresh(); const b2 = trqRoll('off'), B = G.treqs.map(q => q.pid).join(); ok('R8', a === b2 && A === B, `오프시즌 1회 ${a}건, 재실행 같음`); }
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) console.log('pageerror', errs.slice(0, 3));
  console.log(`${R.length - f}/${R.length}`); await b.close(); process.exit(f ? 1 : 0);
})();
