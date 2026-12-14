// 지명권 원장·드래프트 정산·지명권 트레이드·연봉 $0 보정 테스트 (빌드된 nba_gm.html 안에서 실행)
// 실행: node NBA_GM/web/tests/picks_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    previewLeague(31, 'real'); startGame(2, 31); UI.started = true; G.easy = false;
    // P1 원장 초기화
    const yrs = [...new Set(G.picks.map(k => k.y))].sort(), per = yrs.map(y => G.picks.filter(k => k.y === y).length);
    const uniq = new Set(G.picks.map(k => k.y + '-' + k.rd + '-' + k.orig)).size;
    ok('P1', G.picks.length === 420 && uniq === 420 && yrs[0] === 2027 && yrs[6] === 2033 && per.every(n => n === 60) && G.pickSwaps.length && G.pickGroups.length && G.picks.some(k => k.src === 'tankathon') && G.picks.some(k => !k.certain),
      `${G.picks.length}장(중복 없음 ${uniq}), ${yrs[0]}~${yrs[6]}, 스왑 ${G.pickSwaps.length}·묶음 ${G.pickGroups.length}, 추정 표시 ${G.picks.filter(k => !k.certain).length}장`);
    // S0 연봉 $0 보정
    const zero = Object.values(G.teams).flat().filter(p => !(p.sal > 0)), est = Object.values(G.teams).flat().filter(p => p.real && p.real.salEst);
    const esp = Object.values(G.teams).flat().filter(p => p.real && p.real.salSrc);   // ESPN 2026-27 연봉표로 첫해를 바로잡은 계약(최저 연봉 추정 4명 포함)
    ok('SAL0', !zero.length && est.length === 1 && est.every(p => p.years === 1 && p.sal > 2) && esp.length === 14 && esp.every(p => p.sal > 2), `정식 로스터 연봉 0 선수 ${zero.length}명, 추정 연봉 표시 ${est.length}명 (${est.map(p => p.name + ' ' + fmt(p.sal)).join(', ')}) · ESPN 반영 ${esp.length}명`);
    // P3·P4 보호·스왑 정산 (고정 순번으로 직접 검증, 사본에서)
    const js0 = JSON.stringify({ G, rng: RNG.s });
    { const Y = draftYearNow(), den = G.picks.find(k => k.y === Y && k.rd === 1 && k.orig === ABBR.indexOf('DEN')), to = den.own, n28 = G.picks.find(k => k.y === Y + 1 && k.rd === 1 && k.orig === den.orig);
      const seq = [den.orig].concat([...Array(30).keys()].filter(t => t !== den.orig)); const d = { seq: seq.concat(seq), i: 0, log: [] }; resolveDraftPicks(d);
      ok('P3', d.seq[0] === den.orig && n28.own === to && n28.prot === 5, `DEN 1순위 → Top-5 보호 발동, DEN 행사 / ${Y + 1} DEN 1R이 ${ABBR[to]}로 이월(Top-${n28.prot}, 남은 체인 ${JSON.stringify(n28.chain)})`); }
    let o = JSON.parse(js0); G = o.G; RNG.s = o.rng;
    { G.pickSwaps.push({ y: draftYearNow(), holder: 0, granters: [1], prot: null, note: '테스트 스왑' }); const k0 = G.picks.find(k => k.y === draftYearNow() && k.rd === 1 && k.orig === 0), k1 = G.picks.find(k => k.y === draftYearNow() && k.rd === 1 && k.orig === 1);
      const o0 = k0.own, o1 = k1.own; const seq = [1, 0].concat([...Array(30).keys()].filter(t => t > 1)); const d = { seq: seq.concat(seq), i: 0, log: [] }; resolveDraftPicks(d);
      ok('P4', d.seq[0] === o0 && d.seq[1] === o1, `스왑(${ABBR[0]} 권리): ${ABBR[1]} 1순위 ↔ ${ABBR[0]} 2순위 맞교환 → 1순위는 ${ABBR[0]} 픽 보유자 ${ABBR[o0]}, 2순위는 ${ABBR[o1]}`); }
    o = JSON.parse(js0); G = o.G; RNG.s = o.rng;
    // P5 지명권 트레이드: 소유권은 확정 뒤에만 이동, 남의 지명권·스텝이언 위반 거절
    const me0 = me(), mine = picksOf(me0), t5 = [...Array(30).keys()].find(t => t !== me0 && picksOf(t).some(k => k.rd === 2));
    const theirs = picksOf(t5).find(k => k.rd === 2), my1 = mine.filter(k => k.rd === 1);
    const notMine = tradeLegal(me0, [], t5, [G.teams[t5][0].id], [theirs.id], []);
    const Y1 = draftYearNow() + 1, p1s = my1.filter(k => k.y === Y1 || k.y === Y1 + 1).map(k => k.id);
    let st = tradeLegal(me0, [], t5, [], p1s, [theirs.id]);
    ok('P5a', !notMine.ok && /우리 소유가 아닌/.test(notMine.msg) && !st.ok && /스텝이언/.test(st.msg), `남의 지명권: "${notMine.msg}" / 연속 2년 1R 내보내기: "${st.msg}"`);
    // 협상으로 지명권 포함 거래 성사
    let done = null;
    for (const t of [...Array(30).keys()].filter(t => t !== me0)) {
      const tg = G.teams[t].filter(p => !isCore(t, p) && p.est >= 68 && p.sal < 12).sort((a, b) => b.est - a.est)[0]; if (!tg) continue;
      const q = G.teams[me0].filter(p => Math.abs(p.sal - tg.sal) < tg.sal * .3 + 1).sort((a, b) => a.est - b.est).find(p => tradeLegal(me0, [p.id], t, [tg.id]).ok); if (!q) continue;
      const js = JSON.stringify({ G, rng: RNG.s }); const c = openTradeTalk(t, [q.id], [tg.id]); talkAct(c.id, { k: 'offer' });
      if (c.st === 'open' && c.last && c.last.gp.length) { const pk = pickById(c.last.gp[0]), own0 = pk.own, snap = JSON.stringify(G.picks.map(k => k.own)); talkAct(c.id, { k: 'take' }); const mid = JSON.stringify(G.picks.map(k => k.own));
        if (c.st === 'tentative') { talkAct(c.id, { k: 'confirm' }); done = { c, pk, own0, same: snap === mid, t }; break; } }
      o = JSON.parse(js); G = o.G; RNG.s = o.rng; }
    ok('P5b', done && done.same && done.pk.own === done.t && done.c.result === 'traded' && /지명권|R/.test(done.c.summary), done ? `역제안에 ${pickName(done.pk, true)} 포함 → 확정 전 소유 불변, 확정 후 ${ABBR[done.pk.own]} 소유 · ${done.c.summary}` : '지명권 역제안 상황 못 찾음');
    // P7 자연어로 지명권 추가
    { const t = [...Array(30).keys()].find(t => t !== me0 && t !== (done && done.t)); const pk = picksOf(me()).find(k => k.rd === 2); const c = openTradeTalk(t, [], []);
      talkAct(c.id, { text: `우리 ${pk.y} 2라운드 추가` }); const added = c.deal.gp.includes(pk.id); talkAct(c.id, { text: `${pk.y} 2라운드 빼고` }); const removed = !c.deal.gp.includes(pk.id);
      talkAct(c.id, { text: '우리 2031 1라운드' }); ok('P7', added && removed, `"우리 ${pk.y} 2라운드 추가" ${added}, "빼고" ${removed}, 마지막 응답: ${c.turns.slice(-1)[0].txt.slice(0, 40)}`); if (c.st !== 'closed') talkAct(c.id, { k: 'end' }); }
    // N11 화면에 지명권 내부 가치 없음
    UI.page = 'trade'; UI.tradeTeam = 5; UI.gp = [picksOf(me())[0].id]; UI.tp = [picksOf(5)[0].id]; UI.tab.market = 'picks'; const html = pageTrade() + picksHtml();
    const vals = [aiPickVal(5, UI.gp[0]), aiPickVal(5, UI.tp[0])].map(v => v.toFixed(2)); UI.gp = []; UI.tp = [];
    ok('N11P', !vals.some(v => html.includes(v)) && !/수락|가치 \+|AI 평가/.test(html), '트레이드 화면·지명권 원장에 지명권 내부 평가 없음');
    // P2 실제 시즌 → 드래프트 정산 → 원장 롤오버
    const owners = {}; for (const k of G.picks.filter(k => k.y === draftYearNow())) owners[k.rd + '-' + k.orig] = k.own;
    let n = 0; while (G.phase !== 'draft' && n++ < 500) stepOne(); const d = G.draft;
    const mism = d.orig.map((t, i) => { const k = owners[(i < 30 ? 1 : 2) + '-' + t]; return d.via[i] == null ? (d.seq[i] === t ? null : i) : (d.seq[i] === d.orig[i] ? i : null); }).filter(x => x != null);
    const PK = G.picks.filter(k => !k.cur), yrsAfter = [...new Set(PK.map(k => k.y))].sort();   /* 드래프트 중 '올해 N번' 항목(cur)은 제외 */
    ok('P2', d.seq.length === 60 && !mism.length && yrsAfter[0] === 2028 && yrsAfter[6] === 2034 && PK.length === 420 && G.picks.filter(k => k.cur).length === 60 && G.pickHist.length === 60, `양도 지명 ${d.via.filter(x => x != null).length}건, 정산 이벤트 ${d.pickEv.length}건, 원장 ${yrsAfter[0]}~${yrsAfter[6]} ${PK.length}장 + 올해 순번 ${G.picks.length - PK.length}개`);
    // P8 저장 왕복 + 옛 세이브(원장 없음) 마이그레이션
    const js1 = JSON.stringify({ G, rng: RNG.s }); o = JSON.parse(js1); G = o.G; const same = JSON.stringify(G.picks) === JSON.stringify(JSON.parse(js1).G.picks);
    delete G.picks; delete G.pickSwaps; delete G.pickGroups; ensurePicks(); ok('P8', same && G.picks.length === 420 && G.picks.every(k => k.own === k.orig), `왕복 동일 ${same}, 옛 세이브는 자체 지명권 ${G.picks.length}장으로 초기화`);
    // 가상 리그
    previewLeague(77, 'fict'); startGame(3, 77); ok('P9', G.picks && G.picks.length === 420 && G.picks.every(k => k.own === k.orig), `가상 리그 원장 ${G.picks.length}장 (${[...new Set(G.picks.map(k => k.y))].sort().join(',')})`);
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
