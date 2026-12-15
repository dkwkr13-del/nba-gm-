// 계약 뒤 트레이드 제한·연봉 합산 제한·스타 트레이드 가치 테스트 (trade_talk.js tradeBlockWhy·aggErr · cba.js markFA·markRS·extMark · engine.js tradeValue)
// 실행: node NBA_GM/web/tests/tradeelig_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(2, 31); G.easy = true; const u = me(); let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne(); while (G.S.day < 5) stepOne();
    const k = price(G.year), cap = P.CAP * k, ts = () => Object.keys(G.teams).map(Number).filter(t => t !== u);
    // S1 스타 가치: 92+ 슈퍼스타(31세 이하·맥스 이하)는 AI에게 연봉보다 훨씬 값지다(예전: 연봉 곡선이 맥스에 눌려 잉여 0 근처)
    { const L = []; for (const t of ts()) for (const p of G.teams[t]) if (p.est >= 92 && p.age <= 31 && !(G.S.inj && G.S.inj[p.id])) L.push([t, p]);
      const v = L.map(([t, p]) => aiVal(t, p)); ok('S1', L.length && v.every(x => x > 15), L.map(([t, p], i) => `${p.name} ${v[i].toFixed(1)}`).join(' · ')); }
    // S2 같은 스타를 주전급 2명(추정 78~82) + 1라운드 1장에 내주지 않는다
    { let bad = []; const mine = G.teams[u].filter(p => p.est >= 78 && p.est <= 82 && !tradeBlockFA(p)).sort((a, c) => c.est - a.est).slice(0, 2), k1 = picksOf(u).filter(q => q.rd === 1).slice(0, 1);
      for (const t of ts()) { const X = G.teams[t].slice().sort((a, c) => c.est - a.est)[0]; if (X.est < 92 || X.age > 31 || (G.S.inj && G.S.inj[X.id])) continue; const e = aiTradeEval(t, mine, [X], k1, []); if (e.ok) bad.push(X.name); }
      ok('S2', mine.length === 2 && !bad.length, `제시 ${mine.map(p => p.name).join('+')} + 1R → 수락한 스타 ${bad.join(', ') || '없음'}`); }
    // A1 연봉 합산 제한: 트레이드로 막 데려온 선수는 두 달 동안 다른 선수 연봉과 합쳐 보낼 수 없다(캡 위 팀끼리).
    //    받는 선수 Z의 연봉은 두 선수 연봉 합으로 맞춘다(테스트 구성) — 매칭은 통과하고 합산 제한만 걸리게
    { const snap = JSON.stringify(G), rs = RNG.s, free = p => !tradeBlockFA(p) && !p.td && !p.tw && !p.ntc && p.smax == null;
      const mid = ts().filter(t => payroll(t) > cap + 1 && payroll(t) < P.AP1 * k - 12).sort((a, c) => payroll(a) - payroll(c)), B = mid.filter(t => G.teams[t].length <= 14)[0], C = mid.filter(t => t !== B)[0], A = ts().filter(t => t !== B && t !== C)[0];
      const X = B == null || C == null ? null : G.teams[A].filter(p => p.sal > 4 * k && p.sal < 10 * k && free(p))[0], Y = X && G.teams[B].filter(p => p.sal > 4 * k && p.sal < 10 * k && free(p))[0];
      if (C != null) while (G.teams[C].length > 13) { const q = G.teams[C].slice().sort((a, c) => a.est - c.est)[0]; G.teams[C].splice(G.teams[C].indexOf(q), 1); }   /* 받는 쪽 로스터 자리(테스트 구성) */
      let msg = `시험할 거래 없음(캡~1차 에이프런 팀 ${mid.length})`, pass = false;
      const Z = X && G.teams[C].filter(p => free(p) && p.sal > 2 * k).sort((a, c) => c.sal - a.sal)[3];
      if (X && Y && Z) { moveAsset(X, A, B, false); Z.sal = X.sal + Y.sal; const r1 = tradeLegal(B, [X.id, Y.id], C, [Z.id]); X.trD -= 61; const r2 = tradeLegal(B, [X.id, Y.id], C, [Z.id]);
        pass = !r1.ok && /두 달/.test(r1.msg) && r2.ok; msg = `${ABBR[B]}: ${X.name}(막 영입)+${Y.name} → ${ABBR[C]} ${Z.name} · 2주 안: ${r1.msg || '통과'} · 61일 뒤: ${r2.ok ? '통과' : r2.msg}`; }
      ok('A1', pass, msg); G = JSON.parse(snap); RNG.s = rs; }
    // X1 베테랑 연장: 첫해 20% 넘게 오르면 6개월 트레이드 금지, 한도 안 연장은 제한 없음
    { const p = G.teams[u].filter(q => !q.rookie && q.years <= 1 && !q.ext && q.sal > 3 * k)[0]; if (p) { p.ext = { sal: p.sal * 1.3, years: 3 }; extMark(p); const w1 = tradeBlockWhy(p); p.ext = { sal: p.sal * 1.1, years: 3 }; extMark(p); const w2 = tradeBlockWhy(p); p.ext = null; delete p.extD; delete p.extX;
      ok('X1', /6개월/.test(w1 || '') && !w2, `${p.name}: 30% 인상 → ${w1 || '제한 없음'} · 10% 인상 → ${w2 || '제한 없음'}`); } else ok('X1', false, '연장 대상 없음'); }
    // F1·F2·F3 다음 오프시즌: AI 첫 FA 물결 계약은 이번 시즌 계약으로 찍혀 12월 15일까지 막히고, 재계약도 막힌다(20% 초과 버드 재계약은 1월 15일) — FA 시장이 며칠 열리므로(famkt.js) 시장이 닫힌 프리시즌 시작에서 본다
    { let g = 0; while (G.phase !== 'pre' && g++ < 9000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } if (!stepOne()) { if (G.phase === 'po') poReveal(); } }
      const all = Object.keys(G.teams).map(Number).filter(t => t !== u).flatMap(t => G.teams[t]), fa = all.filter(p => p.fasY === G.year), rsg = all.filter(p => p.rsY === G.year), rj = rsg.filter(p => p.rsJ);
      ok('F1', fa.length >= 20 && fa.every(p => tradeBlockFA(p)) && fa.every(p => birdN(p).n === 0), `AI FA 계약 ${fa.length}명 · 모두 제한 ${fa.every(p => tradeBlockFA(p))} · 버드 0년 ${fa.filter(p => birdN(p).n === 0).length}`);
      ok('F2', rsg.length >= 5 && rsg.every(p => /재계약/.test(tradeBlockWhy(p) || '')), `AI 재계약 ${rsg.length}명 (1월 15일 대상 ${rj.length}명)`);
      while (!(G.phase === 'reg' && G.S && dayDate(2026 + G.year, G.S.day)[1] === 12 && dayDate(2026 + G.year, G.S.day)[2] >= 16) && g++ < 9000) stepOne();
      const f2 = fa.filter(p => p.team != null && G.teams[p.team] && G.teams[p.team].includes(p)), r2 = rsg.filter(p => G.teams[p.team] && G.teams[p.team].includes(p));
      ok('F3', f2.every(p => !/FA 계약/.test(tradeBlockWhy(p) || '')) && r2.every(p => p.rsJ ? /1월 15일/.test(tradeBlockWhy(p) || '') : !/재계약/.test(tradeBlockWhy(p) || '')), `12월 16일: FA ${f2.length}명 풀림 · 재계약 ${r2.length}명 중 1월 15일까지 ${r2.filter(p => /1월 15일/.test(tradeBlockWhy(p) || '')).length}명`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
