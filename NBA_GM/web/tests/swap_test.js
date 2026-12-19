// 1R 스왑 권리 거래(swap.js) 테스트 — 규정(연도·자기 1R·중복), 가치(받는 팀 +·내주는 팀 −, 약팀 1R과 바꿀수록 큼), 협상 평가 반영, 체결 뒤 원장, 드래프트 정산
// 실행: node NBA_GM/web/tests/swap_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(23, 'real'); startGame(7, 23); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S && G.S.day >= 12) && n++ < 400) stepOne(); ensurePicks();
    const u = me(), Y = swYears(), snap = JSON.stringify(G), fresh = () => { G = JSON.parse(snap); };
    const aT = [...Array(30).keys()].find(t => t !== u && Y.every(y => swOwn1(t, y) && swOwn1(u, y) && !swExists(y, u, t)));
    // W1 규정: 4개 연도만, 자기 1R 보유, 같은 해 중복 금지
    const e1 = swErr(u, aT, [{ y: Y[0], dir: 'get' }]), e2 = swErr(u, aT, [{ y: Y[0] - 1, dir: 'get' }]), e3 = swErr(u, aT, [{ y: Y[1], dir: 'get' }, { y: Y[1], dir: 'give' }]);
    const k = G.picks.find(q => q.y === Y[2] && q.rd === 1 && q.orig === u); const own0 = k.own; k.own = aT; const e4 = swErr(u, aT, [{ y: Y[2], dir: 'give' }]); k.own = own0;
    ok('W1', aT != null && e1 === null && e2 && e3 && e4, `상대 ${ABBR[aT]} · 정상 ${e1} · 범위 밖 ${!!e2} · 중복 ${!!e3} · 자기 1R 없음 ${!!e4}`);
    // W2 가치: 받는 팀 +, 내주는 팀 −1.1배, 상대가 약할수록(투영 순번이 앞일수록) 크다
    const tw = [...Array(30).keys()].sort((a, c) => projSlot(a) - projSlot(c)), weak = tw[0], strong = tw[29];
    const vW = swVal(strong, strong, weak, Y[0]), vS = swVal(weak, weak, strong, Y[0]), g1 = swGain(aT, { sw: [{ y: Y[0], dir: 'give' }] }, u), g2 = swGain(aT, { sw: [{ y: Y[0], dir: 'get' }] }, u);
    ok('W2', vW > vS && vW > 0 && g1 > 0 && g2 < 0 && Math.abs(g2 + 1.1 * swVal(aT, u, aT, Y[0])) < 1e-9, `강팀이 약팀 1R 스왑 ${vW.toFixed(2)} > 약팀이 강팀 1R ${vS.toFixed(2)} · ${ABBR[aT]} 받을 때 ${g1.toFixed(2)} · 줄 때 ${g2.toFixed(2)}`);
    // W3 협상 평가에 반영 · 문장에 스왑이 보인다
    const mine = G.teams[u].slice().sort((a, c) => a.est - c.est)[3], c = openTradeTalk(aT, [mine.id], [], [], [], [0, 0], {}, []), base = tradeView(c, c.deal).gain;
    const d2 = DC(Object.assign({}, c.deal, { sw: [{ y: Y[1], dir: 'give' }], swT: aT })), gv = tradeView(c, d2).gain, txt = sideStr(d2, 'give');
    ok('W3', gv > base && /스왑 권리/.test(txt) && dealSig(d2) !== dealSig(c.deal), `기본 ${base.toFixed(2)} → 스왑 포함 ${gv.toFixed(2)} · ${txt}`);
    // W4 체결: 원장에 스왑이 생기고, 그해 지명권 이름에 '스왑 걸림'
    { fresh(); G.ob = G.ob || {}; G.ob.pay = 9999; const their = G.teams[aT].slice().sort((a, c2) => a.est - c2.est), give = [G.teams[u].slice().sort((a, c2) => b2(a) - b2(c2))[0].id]; function b2(p) { return p.est; }
      const cc = openTradeTalk(aT, give, [their[0].id], [], [], [0, 0], {}, [{ y: Y[0], dir: 'get' }]); const t = DC(cc.deal); cc.tent = t; cc.st = 'tentative'; cc.flags = cc.flags || {}; cc.flags.final = true;
      const n0 = (G.pickSwaps || []).length, r = cmdTrade(cc, G.people[cc.who]), s = (G.pickSwaps || []).slice(n0)[0], kk = G.picks.find(q => q.y === Y[0] && q.rd === 1 && q.orig === u);
      ok('W4', r.ok ? s && s.y === Y[0] && s.holder === u && s.granters[0] === aT && /스왑 걸림/.test(pickName(kk)) : /규정|급여|로스터|번복/.test(r.msg), r.ok ? `체결 · 원장 ${s && `${s.y} ${ABBR[s.holder]}←${ABBR[s.granters[0]]}`} · ${pickName(kk)}` : `체결 안 됨(${r.msg}) — 규정상 정상 거절`); }
    // W5 드래프트 정산: 받은 팀 1R이 더 뒤면 맞바꾼다(picks.js resolveDraftPicks 3단계)
    { fresh(); const D = draftYearNow(); G.pickSwaps = (G.pickSwaps || []).concat({ y: D, holder: u, granters: [aT], src: 'trade' }); const seq = [...Array(30).keys()].filter(t => t !== u && t !== aT); seq.unshift(aT); seq.push(u); const full = seq.concat(seq);
      const ka = G.picks.find(q => q.y === D && q.rd === 1 && q.orig === aT), ku = G.picks.find(q => q.y === D && q.rd === 1 && q.orig === u), ownA = ka ? ka.own : aT, ownU = ku ? ku.own : u;
      const d = { seq: full.slice(), cls: [] }; resolveDraftPicks(d); ok('W5', ownU === u && d.seq[0] === u && d.seq[29] === ownA, `1순위 ${ABBR[d.seq[0]]}(받은 팀) · 30순위 ${ABBR[d.seq[29]]}(${ABBR[aT]} 1R 보유 구단 ${ABBR[ownA]})`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
