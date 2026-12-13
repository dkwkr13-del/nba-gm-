// N4 2단계 트레이드 협상실 테스트 (빌드된 nba_gm.html 안에서 실행)
// 실행: node NBA_GM/web/tests/trade_talk_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = false;
    let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 4; i++) stepOne();
    const U = () => G.teams[me()], last = c => c.turns[c.turns.length - 1].txt, them = c => c.turns.filter(t => t.who === 'them').slice(-1)[0].txt;
    const snap = () => JSON.stringify(Object.keys(G.teams).map(t => G.teams[t].map(p => p.id).sort()));
    const others = [...Array(30).keys()].filter(t => t !== me());
    // 비핵심 상대 선수 + 비슷한 연봉의 우리 선수(합법) 찾기
    function pair(t, lowball) { const tg = G.teams[t].filter(p => !isCore(t, p) && p.est >= 70 && p.sal > 3).sort((a, b) => b.est - a.est);
      for (const p of tg) { const mine = U().filter(q => Math.abs(q.sal - p.sal) < p.sal * .3 + 1).sort((a, b) => lowball ? a.est - b.est : b.est - a.est);
        for (const q of mine) if (tradeLegal(me(), [q.id], t, [p.id]).ok) return [q.id, p.id]; } return null; }
    // N05 규정 위반 거절 + 확정 전 소유권 불변
    const t5 = others[0], big = U().slice().sort((a, b) => a.sal - b.sal)[0], star = G.teams[t5].slice().sort((a, b) => b.sal - a.sal)[0];
    const c5 = openTradeTalk(t5, [big.id], [star.id]); const s0 = snap(); const r5 = talkAct(c5.id, { k: 'offer' }); const s1 = snap();
    ok('N05a', !r5.ok && /규정 검토/.test(last(c5)) && s0 === s1 && !c5.offer, `최저연봉 ${big.name} ↔ 최고연봉 ${star.name}: "${last(c5).slice(0, 50)}…"`); talkAct(c5.id, { k: 'end' });
    // N03 다회차: 낮은 제안 → 역제안 → 그 조건으로 → 확정 대기 → 확정 → 이동
    let c3 = null, pr = null, t3 = null;
    for (const t of others.slice(1)) { const pp = pair(t, true); if (!pp) continue; const c = openTradeTalk(t, [pp[0]], [pp[1]]); talkAct(c.id, { k: 'offer' }); if (c.st === 'open' && c.last && c.pat >= 2) { c3 = c; pr = pp; t3 = t; break; } talkAct(c.id, { k: 'end' }); }
    if (!c3) ok('N03', false, '역제안 나오는 상황을 못 찾음');
    else {
      const ctr = c3.last, n0 = c3.turns.length; const s2 = snap();
      // N06 같은 제안 반복
      const pat0 = c3.pat; talkAct(c3.id, { k: 'offer' }); const rep = them(c3);
      ok('N06', rep.includes('같은 제안') && c3.pat === pat0 - 1 && c3.st !== 'tentative', `반복 → "${rep}", 인내 ${pat0}→${c3.pat}`);
      // N14 직렬화 왕복 후 같은 다음 답
      const js = JSON.stringify({ G, rng: RNG.s }); talkAct(c3.id, { k: 'take' }); const A = c3.turns.slice(-3).map(t => t.txt).join('|'), stA = c3.st;
      const o = JSON.parse(js); G = o.G; RNG.s = o.rng; const c3b = G.convs.find(x => x.id === c3.id); talkAct(c3b.id, { k: 'take' }); const B = c3b.turns.slice(-3).map(t => t.txt).join('|');
      ok('N14', A === B && stA === c3b.st, `저장/복원 후 '역제안대로' 응답 동일 (${c3b.st})`);
      const s3 = snap(); const gv = c3b.tent ? c3b.tent.give.map(id => findPlayer(id).name) : [], gt = c3b.tent ? c3b.tent.get.map(id => findPlayer(id).name) : [];
      const nL = (G.tradeLog || []).length, rc = talkAct(c3b.id, { k: 'confirm' });   /* nL: 확정 전 거래 원장(프리시즌 AI 거래가 있을 수 있음) */ const moved = c3b.tent && c3b.tent.give.every(id => findPlayer(id).team === t3) && c3b.tent.get.every(id => findPlayer(id).team === me());
      ok('N03', ctr && c3b.st === 'closed' && rc.ok && moved && s2 === s3 && (G.tradeLog || []).length === nL + 1, `${c3b.turns.length}턴: 보냄 ${gv.join(', ')} ↔ 받음 ${gt.join(', ')} / 확정 전 소유권 불변 ${s2 === s3}`);
      ok('N05b', memOf(c3b.who, 'trade_done').length === 1 && /트레이드 체결/.test(c3b.summary), c3b.summary);
    }
    // N02 기억: 무리한 제안 → 다음 대화 첫마디·인내 변화
    const lowPair = t => { let c = null, g = null; for (const x of G.teams[t]) for (const q of U()) if ((!g || x.est - q.est > g.est - c.est) && tradeLegal(me(), [q.id], t, [x.id]).ok) { c = q; g = x; } return g ? [c, g, g.est - c.est] : null; };
    /* 무리한 제안을 낼 수 있는 상대: 기억이 없는 구단 중 연봉이 맞는 조합의 추정 차가 가장 큰 곳 */
    const t2 = others.filter(t => t !== t3 && t !== t5 && !memOf('GM' + t).length && pair(t, true)).map(t => [t, lowPair(t)]).filter(z => z[1]).sort((a, b) => b[1][2] - a[1][2])[0][0]; const p2 = pair(t2, true);
    const fresh = openTradeTalk(t2, [], []); const patFresh = fresh.pat, open1 = fresh.turns[0].txt; talkAct(fresh.id, { k: 'end' });
    const [cheap, tgt] = lowPair(t2);
    const cl = openTradeTalk(t2, [cheap.id], [tgt.id]); talkAct(cl.id, { k: 'offer' }); const lowMem = memOf('GM' + t2, 'trade_lowball').length; if (cl.st !== 'closed') talkAct(cl.id, { k: 'end' });
    const again = openTradeTalk(t2, [], []);
    ok('N02', lowMem === 1 && /무리한 제안/.test(again.turns[0].txt) && again.pat < patFresh, `처음 "${open1.slice(0, 30)}…" / 무리한 제안 뒤 "${again.turns[0].txt.slice(0, 45)}…" 인내 ${patFresh}→${again.pat}`); talkAct(again.id, { k: 'end' });
    // N01 다른 단장 → 다른 반응
    const opens = others.slice(0, 12).map(t => { const c = openTradeTalk(t, [], []); const x = c.turns[0].txt; talkAct(c.id, { k: 'want' }); const y = them(c); talkAct(c.id, { k: 'end' }); return [x.split('.')[0], y.slice(-30), G.people['GM' + t].tone]; });
    ok('N01', new Set(opens.map(x => x[0])).size >= 3 && new Set(opens.map(x => x[1])).size >= 2, `단장 12명: 첫마디 ${new Set(opens.map(x => x[0])).size}종, '누구를 원하나' 답 ${new Set(opens.map(x => x[1])).size}종`);
    // 번복: 확정 대기 중 상황 변화(우리 선수 평가 급락) → 확정 시 재검토로 번복, 이동 없음
    const t6 = others.find(t => t !== t3 && t !== t2 && pair(t, false)); let reneged = 'skip';
    if (t6 == null) ok('RENEGE', false, '후보 팀 없음 ' + others.filter(t => t !== t3 && t !== t2).map(t => !!pair(t, false)).join(''));
    let c6 = null; for (const t of others.filter(t => ![t3, t2].includes(t))) { const p6 = pair(t, false); if (!p6) continue; const c = openTradeTalk(t, [p6[0]], [p6[1]]); talkAct(c.id, { k: 'offer' }); if (c.st === 'tentative' && !c.hid.own) { c6 = c; break; }   /* 우리 제안으로 합의된 건만(상대가 먼저 낸 조건은 번복하지 않는 게 규칙) */ if (c.st !== 'closed') talkAct(c.id, { k: 'end' }); }
    if (t6 != null) {
      if (c6.st === 'tentative') { const gp = c6.tent.give.map(findPlayer), e0 = gp.map(p => p.est); gp.forEach(p => { p.est = Math.min(p.est - 15, 45); }); const s = snap(); const r = talkAct(c6.id, { k: 'confirm' }); gp.forEach((p, i) => { p.est = e0[i]; });   /* 평가 급락(하한 45 — 처음 거래가 AI에 크게 유리하면 −15로는 안 뒤집힌다) */
        reneged = !r.ok && snap() === s && c6.st === 'open' && /번복|바뀌어/.test(them(c6)); ok('RENEGE', reneged, `확정 시 재평가 번복: "${them(c6).slice(0, 40)}…", 소유권 불변`); talkAct(c6.id, { k: 'end' }); }
      else ok('RENEGE', false, '확정 대기까지 못 감'); }
    // N07 시간: 만료 / 대상 이동
    const t7 = others.find(t => ![t3, t2, t6].includes(t)), p7 = G.teams[t7].find(p => !isCore(t7, p)), q7 = U()[5];
    const c7 = openTradeTalk(t7, [q7.id], [p7.id]); for (let i = 0; i < 12 && c7.st !== 'closed'; i++) stepOne();
    const t8 = others.find(t => ![t3, t2, t6, t7].includes(t)), p8 = G.teams[t8].find(p => !isCore(t8, p)), q8 = U()[6], c8 = openTradeTalk(t8, [q8.id], [p8.id]);
    const dst = others.find(t => t !== t8); G.teams[t8].splice(G.teams[t8].indexOf(p8), 1); p8.team = dst; G.teams[dst].push(p8); stepOne();
    ok('N07', c7.result === 'expired' && c8.result === 'void', `무응답 → ${c7.result} (${c7.summary}), 대상 선수 타 팀 이동 → ${c8.result}`);
    // 자연어: 이름 + 추가/빼기
    const t9 = others.find(t => ![t3, t2, t6, t7, t8].includes(t)), p9 = pair(t9, true);
    let nl = 'skip'; if (p9) { const c9 = openTradeTalk(t9, [p9[0]], [p9[1]]); const extra = U().find(p => !c9.deal.give.includes(p.id) && p.est < 72); talkAct(c9.id, { text: '아무 말이나 해 봄' }); const help = /이해할 수 있는 말/.test(last(c9));
      talkAct(c9.id, { text: `${extra.name} 추가해서 이 조건 어때` }); const added = c9.deal.give.includes(extra.id); talkAct(c9.id, { text: `${extra.name} 빼고` }); const removed = !c9.deal.give.includes(extra.id);
      nl = added && removed && help; ok('N04T', nl, `"${extra.name} 추가" ${added}, "빼고" ${removed}, 미해석 시 안내 ${help}`); if (c9.st !== 'closed') talkAct(c9.id, { k: 'end' }); }
    // N11 화면에 숨은 값이 없는지 (트레이드 화면·협상 모달 HTML)
    UI.page = 'trade'; UI.tradeTeam = t9; const cc = openTradeTalk(t9, p9 ? [p9[0]] : [], p9 ? [p9[1]] : []); UI.modal = { t: 'talk', cid: cc.id, f: {} };
    const html = pageTrade() + talkModal(); const v = tradeView(cc, cc.deal);
    const leaks = ['AI 평가', '수락할 것', '수락 확률', '필요 +', 'gain', 'need'].filter(s => html.includes(s)).concat([v.gain, v.need].map(x => x.toFixed(1)).filter(s => html.includes(s + ' ') || html.includes('+' + s)));
    ok('N11', !leaks.length, leaks.length ? '노출: ' + leaks.join(',') : '트레이드 화면·협상창에 내부 평가·수락 기준 문구 없음');
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
