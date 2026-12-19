// 트레이드 현금 2차 테스트: 우리 팀 트레이드 화면·협상의 현금(trade_talk.js csOf·tradeView·cmdTrade, app.js cashBox)과
// 드래프트 당일 AI 2라운드 지명권 현금 매입(dtrade.js dtCashAI). 근거: 룰_트레이드FA §78-E·§78-H
// 실제: 리그 해마다 보내기·받기 한도 각 캡의 약 5.15%, 2026 드래프트 당일 2라운드 현금 매입 7건 $1.5M~$2.5M
// 실행: node NBA_GM/web/tests/cash_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(8, 'real'); startGame(2, 8); G.easy = true; let n = 0; while (G.phase !== 'pre' && n++ < 400) stepOne();
    const u = me(), k = price(G.year), e = 1e-6, L0 = cashLim();
    const T = [...Array(30).keys()].find(t => t !== u && picksOf(t).some(q => q.rd === 2 && !q.cur && !(typeof frzOf === 'function' && frzOf(q)))), k2 = picksOf(T).find(q => q.rd === 2 && !q.cur && !(typeof frzOf === 'function' && frzOf(q)));
    // U1 거래 묶음에 현금이 들어간다: 서명·표기
    { const a = DC({ give: [], get: [], gp: [], tp: [k2.id], cs: [1.5, 0] }), b0 = DC({ give: [], get: [], gp: [], tp: [k2.id] });
      ok('U1', dealSig(a) !== dealSig(b0) && /현금 \$1\.50M/.test(sideStr(a, 'give')) && dealHas(a, 'give') && !dealHas(b0, 'give'), `현금만 내는 쪽도 '내놓음'으로 침 · 표기 "${sideStr(a, 'give')}"`); }
    // U2 규정: 한도 안 통과, 한도 넘으면 막힘
    { const a = legalD({ give: [], get: [], gp: [], tp: [k2.id], cs: [1, 0] }, T), b2 = legalD({ give: [], get: [], gp: [], tp: [k2.id], cs: [L0 + .5, 0] }, T);
      ok('U2', a.ok && !b2.ok && /보내기 한도 초과/.test(b2.msg), `현금 $1M 통과 · 한도(${fmtC(L0)}) 넘는 $${(L0 + .5).toFixed(2)}M 막힘`); }
    // U3 상대 판단: 우리가 얹는 현금만큼 상대 이득이 늘고, 받아 가면 준다
    { const c = newTradeConv(T, [], [], null, false, [], [k2.id]), v0 = tradeView(c, DC({ give: [], get: [], gp: [], tp: [k2.id] })).gain, v1 = tradeView(c, DC({ give: [], get: [], gp: [], tp: [k2.id], cs: [2, 0] })).gain, v2 = tradeView(c, DC({ give: [], get: [], gp: [], tp: [k2.id], cs: [0, 2] })).gain;
      ok('U3', Math.abs(v1 - v0 - CASH_V * 2 / k) < .01 && Math.abs(v0 - v2 - CASH_V * 2 / k) < .01, `상대 평가 변화: 현금 $2M 얹음 +${(v1 - v0).toFixed(2)} · $2M 받아 감 −${(v0 - v2).toFixed(2)}`);
      closeConv(c, 'void', 'test'); }
    // U4 역제안: 간격이 작으면 상대 단장이 현금을 얹으라고 한다 / U5 체결: 한도 장부·우리 원장·기록
    { const c = newTradeConv(T, [], [], null, false, [], [k2.id], [.5, 0]), gm = G.people[c.who]; c.pat = 9; const r = tradeOffer(c, gm), ask = c.last && csOf(c.last)[0];
      ok('U4', c.st !== 'tentative' && !!c.last && ask > .5 && ask <= L0 + e && c.turns.some(t => /현금 \$[0-9.]+M을\(를\) 얹어/.test(t.txt || '')), `2라운드 하나에 현금 $500K 제안 → 역제안 현금 ${ask ? fmtC(ask) : '-'} (${r.msg || ''} ${c.st} ${c.turns.slice(-2).map(t => t.txt).join(' / ').slice(0, 160)})`);
      if (c.last) { c.deal = DC(c.last); tradeOffer(c, gm); }
      const F = ensureFin(), s0 = (cashBook().s[u] || 0), r0 = (cashBook().r[T] || 0), trc0 = F.cur.trc || 0, x = c.st === 'tentative' ? cmdTrade(c, gm) : { ok: false, msg: c.st };
      const sent = csOf(c.tent || c.deal)[0], lg = (G.tradeLog || []).slice(-1)[0] || {};
      ok('U5', x.ok && k2.own === u && Math.abs((cashBook().s[u] || 0) - s0 - ask) < e && Math.abs((cashBook().r[T] || 0) - r0 - ask) < e && Math.abs((F.cur.trc || 0) - trc0 + ask) < e && lg.cash && Math.abs(lg.cash[0] - ask) < e && lg.give.some(s => /현금/.test(s)),
        `체결 ${x.msg} (${c.turns.slice(-3).map(t => t.txt).join(' / ').slice(0, 160)}) · ${pickName(k2, true)} 받고 현금 ${ask ? fmtC(ask) : '-'} 보냄 · 우리 원장 트레이드 현금 ${fmt(F.cur.trc || 0)}`); }
    // U6 화면: 양쪽 현금 입력칸과 남은 한도, 숨은 평가값 없음
    { UI.page = 'trade'; UI.tradeTeam = T; UI.cs = [1, 0]; const h = pageTrade();
      ok('U6', (h.match(/data-a="tcash"/g) || []).length === 2 && /남은 한도/.test(h) && /보낼 현금/.test(h) && /받을 현금/.test(h) && !/CASH_V|gain|need/.test(h), '트레이드 화면: 보낼·받을 현금 입력, 남은 한도 표시'); UI.cs = [0, 0]; }
    // D1~D4 드래프트 당일 AI 2라운드 현금 매입
    n = 0; while (G.phase !== 'draft' && n++ < 1400) stepOne(); G.easy = true; const kD = capNow() / 154.647;   /* 매입가는 실제 2025-26 금액($1.5~2.5M, 그해 캡 $154.647M)을 드래프트 때 캡(capNow)에 비례해 정한다(dtrade.js dtCashPrice) — 2026-27 캡 $164.961M이면 ×1.067 */
    const snap = JSON.stringify(G), rs = RNG.s, res = [];
    for (const salt of [0, 101, 202, 303, 404, 505]) { G = JSON.parse(snap); RNG.s = rs; G.user = 99; G.draft.salt = (G.draft.salt + salt) >>> 0; const d = G.draft, cb0 = JSON.stringify(cashBook()); while (d.i < 60) aiPickAt(d.i);
      const L = ensureDT().log.filter(x => x.kind === 'cash'), B = cashBook();
      res.push({ n: L.length, at: L.map(x => x.at), amt: L.map(x => +x.gb.replace(/[^0-9.]/g, '')), book: L.every(x => (B.r[x.a] || 0) > 0 && (B.s[x.b] || 0) > 0), own: L.every(x => d.log.some(q => q.n === x.at && q.t === x.b) || d.seq[x.at - 1] === x.b), rs: RNG.s, log: JSON.stringify(L) }); }
    const avg = res.reduce((a, x) => a + x.n, 0) / res.length, all = res.flatMap(x => x.amt), at = res.flatMap(x => x.at);
    ok('D1', avg >= 4 && avg <= 10 && res.every(x => x.n <= DT_MAX_CASH), `드래프트당 현금 매입 평균 ${avg.toFixed(1)}건(실제 2026 7건) · ${res.map(x => x.n).join('/')}`);
    ok('D2', all.length && Math.min(...all) >= 1.3 * kD - e && Math.max(...all) <= 2.9 * kD + e && at.every(a => a >= 31 && a <= 58), `값 $${Math.min(...all).toFixed(2)}~${Math.max(...all).toFixed(2)}M(캡 비례 ${kD.toFixed(3)}, 실제 2025-26 $1.5~2.5M) · 순번 ${Math.min(...at)}~${Math.max(...at)}번`);
    ok('D3', res.every(x => x.book && x.own), '한도 장부: 파는 팀 받기·사는 팀 보내기에 기록, 순번은 사는 팀이 지명');
    { G = JSON.parse(snap); RNG.s = rs; G.user = 99; const d = G.draft; while (d.i < 60) aiPickAt(d.i); const again = JSON.stringify(ensureDT().log.filter(x => x.kind === 'cash'));
      ok('D4', again === res[0].log, '같은 시점 재실행 같은 결과(드래프트 해시)'); }
    // D5 우리 팀 드래프트 당일 현금 매입: 적은 현금은 거절, 실제 수준(약 $2~3.5M)이면 2라운드 순번을 산다
    { G = JSON.parse(snap); RNG.s = rs; const d = G.draft, iT = [...Array(60).keys()].find(j => j >= 44 && d.seq[j] !== me()), H = d.seq[iT], rz = (cashBook().r[H] = 0), r1 = dtPropose(iT, [], .3),   /* 픽스처: 파는 팀이 이번 리그 해에 이미 받은 현금(리그 상태에 따라 다름)은 비우고 시작 — 한도 검사는 D6 */
      s0 = cashBook().s[me()] || 0, r2 = dtPropose(iT, [], 3.5);
      ok('D5', !r1.ok && r2.ok && d.seq[iT] === me() && Math.abs((cashBook().s[me()] || 0) - s0 - 3.5) < e && (cashBook().r[H] || 0) >= 3.5 - e && ensureDT().log.some(x => /현금 \$3\.50M/.test(x.ga)), `${iT + 1}번(${ABBR[H]}): 현금 $300K 거절(${r1.msg}) · $3.5M 수락(${r2.msg})`);
      const r3 = dtPropose([...Array(60).keys()].find(j => j > iT && d.seq[j] !== me()), [], cashLim() + 1); ok('D6', !r3.ok && /한도 초과/.test(r3.msg), `한도 넘는 현금 제안 막힘: ${r3.msg}`); }
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
