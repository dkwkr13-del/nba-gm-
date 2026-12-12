// AI 드래프트 지명의 케미 고려 테스트 (scouting.js draftChemTerm, aichem.js 재사용): 작은 보정·결정적일 때만 '케미 고려'·N11·재현성
// 실행: node NBA_GM/web/tests/aidraftchem_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const setWins = s => { G.wins = {}; for (let t = 0; t < 30; t++) G.wins[t] = 20 + Math.floor(hrand('w', s, t) * 45); };
    const run = () => { const d = G.draft; while (d.i < 60) aiPickAt(d.i); return d.log.map(e => ({ id: e.id, t: e.t, why: e.why })); };
    const seeds = [3, 7, 11, 19, 23, 29, 31, 37]; let chg = 0, tot = 0, labeled = 0, labelOk = true, lo = 9, hi = -9, rngOk = true;
    for (const s of seeds) {
      previewLeague(s, 'fict'); startGame(4, s); G.user = 99; setWins(s); draftSetup(makeClass(G.year)); const snap = JSON.stringify(G), rs = RNG.s;
      const a = run(); const r1 = RNG.s; rngOk = rngOk && r1 === rs;   // 지명은 주 난수열을 쓰지 않는다
      G = JSON.parse(snap); RNG.s = rs; const o2 = draftChemTerm; draftChemTerm = () => 0; const base = run(); draftChemTerm = o2;
      a.forEach((e, i) => { if (i < 30) tot++; if (e.id !== base[i].id) { if (i < 30) chg++; } if (e.why === '케미 고려') { labeled++; if (e.id === base[i].id) labelOk = false; } });
      G = JSON.parse(snap); RNG.s = rs; for (const t of [1, 8, 15, 22]) for (const p of G.draft.cls.slice(0, 40)) { const v = draftChemTerm(t, p); lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    ok('C0', lo >= -1.8 && hi <= 1.5 && lo < 0 && hi > 0, `케미 항 범위 ${lo.toFixed(2)}~${hi.toFixed(2)}(−1.8~+1.5 이내, 맞는 선수 +·안 맞는 선수 −)`);
    ok('C1', labeled >= 1 && labeled / (seeds.length * 60) < .15, `'케미 고려' 지명 ${labeled}/${seeds.length * 60}(${(labeled / (seeds.length * 60) * 100).toFixed(1)}%) — 직접 영향은 작은 비율(연쇄 효과로 1라운드 지명 ${chg}/${tot}이 달라짐)`);
    // C2 라벨 정확성: 지명 직전 같은 후보 풀에서 케미를 뺀 최선과 비교해, 달랐고 케미 항이 +0.4 이상일 때만 '케미 고려'
    { previewLeague(11, 'fict'); startGame(4, 11); G.user = 99; setWins(11); draftSetup(makeClass(G.year)); const d = G.draft; let bad = 0, lab = 0, n = 0;
      while (d.i < 60) { const i = d.i, rem = d.cls.filter(x => !x.drafted), win = rem.slice(0, i < 30 ? 12 : 18), t0 = d.seq[i], S = new Map(win.map(p => [p.id, aiBoardScore(t0, p, d.salt)])); aiPickAt(i); const e = d.log[d.log.length - 1];
        if (i >= 3 && e.t === t0 && S.has(e.id)) { const noCh = win.slice().sort((x, y) => (S.get(y.id).sc - S.get(y.id).ch) - (S.get(x.id).sc - S.get(x.id).ch))[0]; n++; const want = e.id !== noCh.id && S.get(e.id).ch >= .4; if ((e.why === '케미 고려') !== want) bad++; if (e.why === '케미 고려') lab++; } }
      ok('C2', n > 40 && bad === 0, `${n}건 검사, '케미 고려' ${lab}건, 라벨 불일치 ${bad}건`); }
    // C3 N11: 우리 스카우트 추정(est·estCeil)을 바꿔도 케미 항 불변(AI 자체 관측)
    { previewLeague(7, 'fict'); startGame(4, 7); G.user = 99; setWins(7); draftSetup(makeClass(G.year)); const ps = G.draft.cls.slice(0, 15), a = ps.map(p => draftChemTerm(5, p)); ps.forEach(p => { p.est = 99 - p.id % 40; p.estCeil = 40 + p.id % 50; }); const c = ps.map(p => draftChemTerm(5, p));
      ok('C3', JSON.stringify(a) === JSON.stringify(c), '우리 스카우트 추정을 바꿔도 케미 항 동일(N11)'); }
    ok('C4', rngOk, '드래프트 지명 전체에서 주 난수열 불변');
    // C5 화면 비노출: 지명 기록에는 이유 말만(케미 점수 없음)
    { previewLeague(7, 'fict'); startGame(4, 7); G.user = 99; setWins(7); draftSetup(makeClass(G.year)); run(); const e = G.draft.log[10]; ok('C5', e && !('ch' in e) && typeof e.why === 'string', `지명 기록 키 ${Object.keys(e).join(',')} — 이유 "${e.why}"`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
