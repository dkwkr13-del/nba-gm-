// 대화형 긴 협상(wait.js 달력 기준 답 대기·보류·재촉) 테스트
// 실행: node NBA_GM/web/tests/negwait_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(31, 'real'); startGame(2, 31); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 300) stepOne(); while (G.S.day < 10) stepOne(); G.easy = false; G.dealDelay = true;
    const u = me(), snap = JSON.stringify(G), rs0 = RNG.s, fresh = () => { G = JSON.parse(snap); RNG.s = rs0; G.easy = false; G.dealDelay = true; };
    const mine = () => G.teams[u].filter(p => !p.tw && !p.td && p.sal > 2 && !(typeof tradeBlockFA === 'function' && tradeBlockFA(p))).sort((a, c) => a.est - c.est);
    const open = (t) => { const x = mine()[3], q = G.teams[t].filter(p => !p.tw && !p.td && p.sal > 1 && Math.abs(p.sal - x.sal) < x.sal * .2 && !(typeof tradeBlockFA === 'function' && tradeBlockFA(p)))[0]; if (!q) return null; const c = openTradeTalk(t, [x.id], [q.id]); return c; };
    // W1 시즌 중 트레이드 제안: 답은 실제 3~12일 뒤 · 날짜로 안내 · 진행 횟수는 날짜 ÷ 약 2.1일
    { fresh(); let c = null, t = 0; for (; t < 30 && !c; t++) if (t !== u) c = open(t); const r = c && dealAct(c.id, { k: 'offer' }), w = c && c.wait;
      ok('W1', w && w.D >= 3 && w.D <= 12 && w.n === Math.max(1, Math.round(w.D / (173 / 81))) && /\d+월 \d+일께/.test(w.when) && /약 \d+일 뒤/.test(r.msg) && c.turns.some(x => x.who === 'sys' && x.txt.includes(w.when)), w ? `${w.D}일 → 진행 ${w.n}번 · ${w.when} · ${r.msg}` : '협상을 못 엶'); }
    // W2 마감 3일 전부터는 다음 날 답
    { fresh(); G.S.day = DEADLINE_DAY - 2; let c = null; for (let t = 0; t < 30 && !c; t++) if (t !== u) c = open(t); const r = c && dealAct(c.id, { k: 'offer' }), w = c && c.wait;
      ok('W2', w && w.D === 1 && w.n === 1, w ? `${w.D}일 · ${w.when}` : '협상을 못 엶'); }
    // W3 보류: 답할 때가 된 제안 여럿 중 일부는 한두 번 미뤄지고(보류 2번까지), 결국 답이 온다
    { fresh(); const C = []; for (let t = 0; t < 30; t++) if (t !== u) { const c = open(t); if (c) { dealAct(c.id, { k: 'offer' }); if (c.wait) C.push(c); } }
      let holds = 0, maxH = 0, answered = 0; const seen = new Set();
      for (let k = 0; k < 40; k++) { for (const c of C) if (c.wait) c.wait.due = Math.min(c.wait.due, G.clock); const m0 = G.inbox.length; waitTick();
        for (const m of G.inbox.slice(0, G.inbox.length - m0 + 0)) { if (seen.has(m.id)) continue; seen.add(m.id); if (/^\[보류\]/.test(m.title)) holds++; if (/^\[답신\]/.test(m.title) && m.type === 'deal_reply') answered++; }
        for (const c of C) if (c.wait) maxH = Math.max(maxH, c.wait.hold || 0); if (C.every(c => !c.wait)) break; }
      ok('W3', C.length >= 5 && holds >= 1 && holds < C.length * 2 && maxH <= 2 && answered === C.length, `협상 ${C.length}건 · 보류 ${holds}번 · 한 건 최대 ${maxH}번 · 답 ${answered}건`); }
    // W4 재촉: 상대 조건에 답이 없으면 기한 전에 한 번 재촉하고, 기한이 지나면 결렬
    { fresh(); let c = null; for (let t = 0; t < 30 && !c; t++) if (t !== u) c = open(t); c.last = Object.assign(DC(c.deal), { by: 'them' }); c.wait = null; c.exp = G.clock + 2; const m0 = G.inbox.length; waitTick(); waitTick();
      const rem = G.inbox.filter(m => /^\[재촉\]/.test(m.title)).length; G.clock = c.exp + 1; expireTradeConvs();
      ok('W4', rem === 1 && c.st === 'closed', `재촉 ${rem}번 · 기한 뒤 ${c.st}`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
