// 문서에만 있던 규칙 3종 테스트: 동결 픽(picks.js frzSeason, 룰_CBA재정 §4) · 폼 표시(engine.js formOf, 룰_선수시스템 §75-A) · 24세 이하 올스타 휴식기 ±1(engine.js midU24)
// 실행: node NBA_GM/web/tests/rules3_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(21, 'real'); startGame(4, 21); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne();
    // ── 폼 ──
    while (G.S.day < 30 && n++ < 400) stepOne();
    const FP = Object.values(G.teams).flat().filter(p => formOf(p)), P_ = FP, hot = FP.filter(p => formOf(p).k === 'hot'), cold = FP.filter(p => formOf(p).k === 'cold');
    const chk = FP.every(p => { const f = formOf(p), ss = p.ss, v = (a, b, c) => a + .7 * b + .7 * c, l = ss.f10.reduce((a, x) => a + v(x[0], x[1], x[2]), 0) / 10; return ss.f10.length === 10 && Math.abs(f.r - l / ((v(ss.pts, ss.reb, ss.ast) - 10 * l) / (ss.g - 10))) < 1e-9; });
    ok('M1', FP.length > 150 && chk && hot.length > 0 && cold.length > 0, `30경기 뒤 폼 대상 ${FP.length}명 · 상승 ${hot.length} · 하락 ${cold.length} · 최근 10경기 비율 계산 일치 ${chk}`);
    const P0 = FP[0], ovr0 = P0.ovr; formOf(P0); ok('M2', P0.ovr === ovr0 && typeof formTag(hot[0]) === 'string' && /▲/.test(formTag(hot[0])), '폼은 OVR을 바꾸지 않고 선수단 표에 ▲/▼로만 표시');
    // ── 24세 이하 올스타 휴식기 ±1 ──
    while (G.S.day < ALLSTAR_DAY - 1 && n++ < 600) stepOne();
    const young = Object.values(G.teams).flat().concat(...Object.values(G.tw || {})).filter(p => p.age <= 24).map(p => [p.id, p.ovr]); stepOne();   // 올스타 휴식기 직전 스냅샷(투웨이 포함 — 그날 정식 전환되는 선수도 같은 검사) → 그날 한 번 진행
    const mv = Object.values(G.teams).flat().filter(p => p.midG && p.midG.y === G.year), up = mv.filter(p => p.midG.v > 0).length, dn = mv.length - up;
    const ok1 = mv.every(p => { const o = young.find(x => x[0] === p.id); return (!o || p.ovr - o[1] === p.midG.v) && p.age <= 24 && p.ss.g >= 20; }) && mv.filter(p => !young.find(x => x[0] === p.id)).length <= 2;   // 그날 로스터에 들어온 선수(투웨이 콜업 등)는 스냅샷에 없을 수 있음
    ok('U1', mv.length >= 5 && ok1, `올스타 휴식기 조정 ${mv.length}명 (+1 ${up} / −1 ${dn}), 모두 24세 이하·20경기 이상, 변화폭 ±1`);
    const q = mv[0]; if (q) { const snap = JSON.stringify(q), x = JSON.parse(snap); x.flag = x.flag || []; const y = JSON.parse(snap); delete y.midG; y.ovr -= q.midG.v;   // 같은 선수를 조정 전/후로 두고 같은 난수로 성장
      const s0 = RNG.s; grow(x, 0, 0); RNG.s = s0; grow(y, 0, 0); ok('U2', Math.abs(x.ovr - y.ovr) < 1e-9 && !x.midG, `오프시즌 성장에서 앞당긴 만큼 빼서 연말 OVR 같음 (${x.ovr.toFixed(2)} vs ${y.ovr.toFixed(2)})`); }
    else ok('U2', false, '조정 선수 없음');
    // ── 동결 픽 ──
    const t = 7, line = P.AP2 * price(G.year), Y = draftYearNow(); G.frz = [];
    const pad = { id: -999, sal: line - payroll(t) + 5 }; G.teams[t].push(Object.assign({}, G.teams[t][0], pad)); frzSeason(); G.teams[t].pop();
    const e = G.frz.find(z => z.t === t); ok('F1', e && e.dy === Y + 7 && e.st === 'frz' && payroll(t) <= line + 1e9, `정규시즌 종료 시점 2차 에이프런 초과 → ${Y + 7} 1라운드 동결 (${e ? e.st : '없음'})`);
    const fk = { id: 'KX', y: Y + 7, rd: 1, orig: t, own: t }; G.picks.push(fk); const other = G.picks.find(k => k.own === 3 && k.rd === 2);
    G.flags.deadlinePassed = false; const lg = tradeLegal(t, [], 3, [], ['KX'], [other.id]); ok('F2', !lg.ok && /동결/.test(lg.msg), `동결 픽 트레이드 거부: ${lg.msg}`);
    G.picks = G.picks.filter(k => k.id !== 'KX');
    // 다음 4시즌 판정: 2시즌 초과 → 맨 끝, 3시즌 이하 → 해제
    const sim = (overs) => { const z = { t, dy: Y + 7, y0: G.year - 1, n: 0, ov: 0, un: 0, st: 'frz' }; for (const o of overs) { if (z.st !== 'frz') break; z.n++; if (o) z.ov++; else z.un++; if (z.ov >= 2) z.st = 'last'; else if (z.un >= 3) z.st = 'free'; } return z.st; };
    G.frz = [{ t, dy: Y + 7, y0: G.year - 1, n: 1, ov: 1, un: 0, st: 'frz' }]; G.teams[t].push(Object.assign({}, G.teams[t][0], pad)); frzSeason(); G.teams[t].pop();
    ok('F3', G.frz.find(z => z.dy === Y + 7 && z.t === t).st === 'last' && sim([0, 0, 0]) === 'free', `동결 뒤 두 번째 초과 → 1라운드 맨 끝(${G.frz.find(z => z.dy === Y + 7 && z.t === t).st}); 3시즌 이하 → 해제(${sim([0, 0, 0])})`);
    G.frz = [{ t, dy: Y, y0: G.year - 5, n: 4, ov: 2, un: 2, st: 'last' }]; const d = { seq: [t].concat([...Array(30).keys()].filter(x => x !== t), [...Array(30).keys()]) }; frzDraftOrder(d);
    ok('F4', d.seq[29] === t && d.seq[0] !== t && d.seq.length === 60 && new Set(d.seq.slice(0, 30)).size === 30, `맨 끝 판정 픽: 원래 1순위 → 30순위 (${d.seq.indexOf(t) + 1})`);
    G.frz = []; return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  console.log(`\n${R.length - f}/${R.length} passed${errs.length ? ' · page errors: ' + errs.slice(0, 3).join(' | ') : ''}`); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
