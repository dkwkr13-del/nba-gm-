// AI 트레이드 시장 테스트: AI 간 거래·불변식·정보 접근권한·지명권 가치·경쟁 입찰(N07)·AI 제안·결정성
// 실행: node NBA_GM/web/tests/market_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const run = (seed, team, seasons, chk, pre) => { previewLeague(seed, 'real'); startGame(team, seed); G.easy = false; let s = 0;
      while (G.hist.length < seasons && s++ < 900) { if (G.phase === 'draft') { while (G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); } if (pre) pre(); const n0 = (G.tradeLog || []).length; stepOne(); if (chk) chk(n0); } };
    // M1 3시즌: AI 간 거래 발생 + 매 거래 직후 불변식
    const bad = []; let preCnt = null;
    /* 로스터 인원은 거래가 기록되는 순간(선수 이동 직후)에 본다 — 같은 날 오프시즌 FA 영입으로 16명이 되는 건 거래 불변식이 아니다(실제 오프시즌 로스터 상한 21명). 다자 거래는 모든 팀. 드래프트 중 거래는 드래프트 로스터 한도(21명)라 종전처럼 보지 않는다 */
    const rosterHook = () => { const L = G.tradeLog || (G.tradeLog = []); if (L.__h) return; Object.defineProperty(L, '__h', { value: 1 }); const p0 = L.push;
      Object.defineProperty(L, 'push', { value: function (...xs) { const r = p0.apply(this, xs); if (G.phase !== 'draft') for (const x of xs) for (const t of (x.multi || [x.a, x.b])) if (t != null) { const n = G.teams[t].length; if (n > 15 || (n < 12 && G.phase === 'reg')) bad.push(`${ABBR[t]} ${n}명 (${x.d})`); } return r; } }); };
    run(5, 9, 3, n0 => {
      const ids = Object.values(G.teams).flat().map(p => p.id); if (new Set(ids).size !== ids.length) bad.push('중복 선수 ' + G.clock);
      const PK = G.picks.filter(k => !k.cur); if (PK.length !== 420 || new Set(PK.map(k => k.y + '-' + k.rd + '-' + k.orig)).size !== 420) bad.push('지명권 원장 ' + PK.length); }, rosterHook);   /* 드래프트 중 '올해 N번' 항목(cur)은 제외 */
    const L = G.tradeLog || [], tags = L.reduce((a, x) => (a[x.tag] = (a[x.tag] || 0) + 1, a), {}), wp = L.filter(x => x.give.concat(x.get).some(s => /\dR/.test(s))).length;
    ok('M1', L.length >= 6 && tags.deadline && tags.ai && wp >= 1 && !bad.length, `3시즌 AI 거래 ${L.length}건 ${JSON.stringify(tags)}, 지명권 포함 ${wp}건, 불변식 위반 ${bad.length} ${bad.slice(0, 3).join(' / ')}`);
    // M7 결정성: 같은 시드 재실행 → 같은 거래 기록
    const sig = JSON.stringify(L.map(x => [x.d, x.a, x.b, x.give, x.get])); run(5, 9, 3); ok('M7', JSON.stringify((G.tradeLog || []).map(x => [x.d, x.a, x.b, x.give, x.get])) === sig, '같은 시드 3시즌 재실행 시 AI 거래 기록 동일');
    // 새 리그(정규시즌 초반)
    previewLeague(11, 'real'); startGame(20, 11); G.easy = false; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 15; i++) stepOne();
    // M2 N11: 숨은 실제 OVR·잠재를 바꿔도 AI 평가 불변
    { const s = [...Array(30).keys()].find(t => t !== me() && sellCands(t).length) ?? 0, X = (sellCands(s)[0] || G.teams[s][3]), bb = (s + 1) % 30 === me() ? (s + 2) % 30 : (s + 1) % 30, P = G.teams[bb].slice(0, 2);
      const e1 = JSON.stringify(aiTradeEval(s, P, [X], picksOf(bb).slice(0, 1), [])); const saved = Object.values(G.teams).flat().map(p => [p, p.ovr, p.peak]);
      saved.forEach(([p]) => { p.ovr = 40 + Math.random() * 59; p.peak = 99; }); const e2 = JSON.stringify(aiTradeEval(s, P, [X], picksOf(bb).slice(0, 1), [])); saved.forEach(([p, o, k]) => { p.ovr = o; p.peak = k; });
      ok('M2', e1 === e2, '실제 OVR·잠재를 임의로 바꿔도 AI 거래 평가 동일 (관측값만 사용)'); }
    // M3 지명권 가치 보정
    { const mono = PICK_VAL.every((v, i) => i === 0 || v <= PICK_VAL[i - 1]); const ord = [...Array(30).keys()].sort((a, b) => projSlot(a) - projSlot(b)); const Y = draftYearNow();
      const worst = G.picks.find(k => k.y === Y && k.rd === 1 && k.orig === ord[0]), best = G.picks.find(k => k.y === Y && k.rd === 1 && k.orig === ord[29]), r2 = G.picks.find(k => k.y === Y && k.rd === 2 && k.orig === ord[0]);
      const far = G.picks.find(k => k.y === Y + 5 && k.rd === 1 && k.orig === ord[0]), t = (me() + 1) % 30, v = k => aiPickVal(t, k);
      const prot = Object.assign({}, worst, { prot: 10, fb: 'convey' });
      ok('M3', mono && v(worst) > v(best) && v(best) > v(r2) && v(prot) < v(worst) && v(far) < v(worst), `가치표 단조 ${mono}; 같은 팀 시각에서 하위팀 1R > 상위팀 1R > 2R, Top-10 보호 < 무보호, 5년 뒤 < 올해 (#1 ${PICK_VAL[0]}, #14 ${PICK_VAL[13]}, #30 ${PICK_VAL[29]}, 2R ${PICK_VAL[44]})`); }
    // M4·M5 경쟁 입찰(N07): 사용자가 노리는 선수에 실제 경쟁 제안이 있고, 오래 끌면 다른 팀이 먼저 합의
    { const snapM = JSON.stringify(G), rsM = RNG.s, cands = []; for (let s = 0; s < 30; s++) { if (s === me()) continue; for (const p of sellCands(s)) if (bestBid(s, p, [me()])) { cands.push([s, p.id]); break; } }
      let c = null, X = null, rv = null, T = null, need = 0, k = 0;   // 경쟁 관심은 시간이 지나며 사라질 수도 있다(정상) — 경쟁안이 끝까지 유효한 대상을 앞에서부터 시도
      for (const [s, pid] of cands.slice(0, 4)) { G = JSON.parse(snapM); RNG.s = rsM; X = findPlayer(pid); c = openTradeTalk(s, [], [pid]); rv = c.hid.rival; T = c.team; need = tradeView(c, { give: [], get: [X.id], gp: [], tp: [] }).need; k = 0; while (c.st !== 'closed' && k++ < 40 && G.phase === 'reg') stepOne(); if (c.result === 'lost') break; }
      if (!c) ok('M4', false, '경쟁 입찰이 있는 대상 못 찾음');
      else {
        const msg = G.inbox.find(m => /협상 무산/.test(m.title));
        ok('M4', rv && need >= rv.gain + .5 - 1e-9 && c.result === 'lost' && X.team !== T && X.team !== me() && msg, `대상 ${X.name}(${ABBR[T]}): 경쟁 제안 ${rv ? ABBR[rv.b] : '-'} → 요구 기준이 경쟁안 이상, ${k}단계 뒤 ${c.result} → ${X.team != null ? ABBR[X.team] : '?'} 이적, 소식함 "${msg ? msg.title : ''}"`); } }
    // M6 AI → 사용자 제안: 실제 패키지, 수락 시 규정 통과 후 체결
    { let bid = null; for (let i = 0; i < 20 && !bid; i++) bid = aiProposalToUser();
      if (!bid) ok('M6', false, 'AI 제안 없음');
      else { const m = addMsg({ from: 'x', type: 'trade_prop', title: 't', body: '', opts: [{ k: 'yes', l: 'y' }, { k: 'no', l: 'n' }], def: 'no', data: { give: [bid.X.id], t: bid.b, get: bid.outs.map(p => p.id), gp: [], tp: bid.ks.map(k => k.id) } });
        resolve(m.id, 'yes'); const moved = bid.X.team === bid.b && bid.outs.every(p => p.team === me()) && bid.ks.every(k => k.own === me());
        ok('M6', moved && /성사/.test(m.res), `${ABBR[bid.b]}가 ${bid.X.name} 영입 제안: ${bid.outs.map(p => p.name).concat(bid.ks.map(k => pickName(k, true))).join(', ')} → 수락 결과 "${m.res}"`); } }
    // M8 N11 화면: 트레이드·소식함 화면에 AI 평가 수치 없음
    UI.page = 'trade'; const html = pageTrade(); ok('M8', !/AI 평가|수락 확률|sGain|bGain|surplus/.test(html), '트레이드 화면에 AI 내부 평가 문구 없음');
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
