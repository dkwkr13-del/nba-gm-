// 장기 자체 시뮬레이션 검증 (통합개발프롬프트 G.1~G.3): 사용자 구단 없이(GM 휴식 모드) 30구단 세계를 여러 시즌·여러 시드로 진행
// 실행: node NBA_GM/web/tests/longsim_test.js [시즌 수=10] [시드 목록=11,22,33]   (먼저 python3 NBA_GM/web/build.py)
// 판정: 불변식(세이브 구조 검증 오류·로스터 13~15·중복 선수·페이지 오류)만 PASS/FAIL.
//       밸런스 지표는 sim/REPORT.md 목표 범위와 비교해 '범위 밖'을 표시만 한다(밸런스 미확정 — 목표는 Python 시뮬 문서 기준, 실제 NBA 대조 아님).
// 숨은 값(실제 OVR)은 검증 로그에만 쓴다(게임 화면 아님).
const { chromium } = require('playwright'); const path = require('path');
const SEASONS = +(process.argv[2] || 10), SEEDS = (process.argv[3] || '11,22,33').split(',').map(Number);
(async () => {
  const b = await chromium.launch(), errs = [], all = [];
  for (const seed of SEEDS) {
    const pg = await b.newPage(); pg.on('pageerror', e => errs.push(`seed ${seed}: ${e.message}`)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    const r = await pg.evaluate(async ({ seed, SEASONS }) => {
      previewLeague(seed, 'real'); startGame(seed % 30, seed); careerInit('career'); G.easy = true; const C = G.career; C.st = 'market'; careerRest();
      const rows = [], bad = []; const t0 = Date.now();
      for (let s = 0; s < SEASONS; s++) {
        const ts = Date.now(); let rs = 0, regSizes = null;
        while (C.st === 'rest' && rs++ < 8000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; }
          if (G.phase === 'reg' && G.S && G.S.day === 1 && !regSizes) regSizes = [...Array(30).keys()].map(t => G.teams[t].length); if (!stepOne()) break; }
        if (C.st !== 'market') { bad.push(`시즌 ${s + 1}: 진행이 시장 단계에 도달하지 못함(${G.phase})`); break; }
        const E = validateSave(G, RNG.s); if (E.length) bad.push(`시즌 ${s + 1} 구조 오류: ${E.slice(0, 2).join(' / ')}`);
        if (regSizes && s > 0 && regSizes.some(n => n < 13 || n > 15)) bad.push(   /* 시즌 1은 실제 로스터 스냅샷(2026-12-05, 일부 팀 16명) 그대로 — 원본 데이터라 제외 */
          `시즌 ${s + 1} 개막 로스터 범위 밖: ${regSizes.filter(n => n < 13 || n > 15).join(',')}`);
        const P0 = allPlayers(), k = price(G.year), S = G.S, W = [...Array(30).keys()].map(t => S.rec[t][0]), po = G.po;
        const poT = [...po.seeds.E, ...po.seeds.W], pays = [...Array(30).keys()].map(t => payroll(t) / k).sort((a, b) => a - b);
        const tier = x => P0.filter(p => p.ovr >= x).length, ages = P0.map(p => p.age), rot = [];
        for (let t = 0; t < 30; t++) rot.push(...G.teams[t].slice().sort((a, b) => b.ovr - a.ovr).slice(0, 9).map(p => p.ovr)); rot.sort((a, b) => a - b);
        const lab = G.labelsLast || {}, labN = Object.values(lab).reduce((a, b) => a + b, 0) || 1;
        rows.push({ y: seasonLabel(G.year), champ: ABBR[po.champ], poT, maxW: Math.max(...W), minW: Math.min(...W), t91: tier(91), t84: tier(84), t78: tier(78), rot10: rot[Math.floor(rot.length * .1)], med: rot[Math.floor(rot.length / 2)],
          age: ages.reduce((a, b) => a + b, 0) / ages.length, old40: P0.filter(p => p.age >= 40).length, payMed: pays[15], payMax: pays[29], payMin: pays[0], capR: pays[29] / P.CAP,
          vac: C.vac.length + (C.ai ? 0 : 0), fired: Object.values(C.ai).reduce((a, x) => a + (x.fired || 0), 0), lab: { h: (lab['혜자'] || 0) / labN, bad: ((lab['악성'] || 0) + (lab['독약'] || 0)) / labN, poison: (lab['독약'] || 0) / labN }, ms: Date.now() - ts });
        C.st = 'market'; careerRest();
      }
      const pk = await packSave('longsim'); return { rows, bad, size: pk.str.length, ms: Date.now() - t0 };
    }, { seed, SEASONS });
    all.push({ seed, ...r }); await pg.close();
  }
  // 집계
  const rng = (v, lo, hi) => v >= lo && v <= hi ? '' : ' ⚠범위 밖', f1 = x => x.toFixed(1), pct = x => (x * 100).toFixed(0) + '%';
  let fail = 0;
  for (const s of all) {
    const R = s.rows, n = R.length, avg = k => R.reduce((a, r) => a + r[k], 0) / n, champs = R.map(r => r.champ), uniqC = new Set(champs).size;
    const poSets = new Set(R.flatMap(r => r.poT)).size; let dyn = 1, run = 1; for (let i = 1; i < n; i++) { run = champs[i] === champs[i - 1] ? run + 1 : 1; dyn = Math.max(dyn, run); }
    const firedPer = n ? R[n - 1].fired / n : 0, lab = k => R.reduce((a, r) => a + r.lab[k], 0) / n;
    console.log(`\n── 시드 ${s.seed}: ${n}시즌 (${(s.ms / 1000).toFixed(1)}초, 시즌당 ${(s.ms / Math.max(1, n) / 1000).toFixed(2)}초) · 세이브 ${Math.round(s.size / 1024)}KB(압축)`);
    console.log(`  우승팀 ${uniqC}곳 [${champs.join(' ')}] · 최장 연속 우승 ${dyn} · 플레이오프 진출 경험 ${poSets}/30팀 · AI 단장 경질 시즌당 ${firedPer.toFixed(1)}곳`);
    console.log(`  91+ ${f1(avg('t91'))}${rng(avg('t91'), 3, 8)} · 84+ ${f1(avg('t84'))}${rng(avg('t84'), 25, 40)} · 78+ ${f1(avg('t78'))}${rng(avg('t78'), 110, 170)} · 로테이션 하위10% ${f1(avg('rot10'))}${rng(avg('rot10'), 70, 73)} · 중앙값 ${f1(avg('med'))}${rng(avg('med'), 74, 77)} · 평균 나이 ${f1(avg('age'))}${rng(avg('age'), 25.5, 27.5)} · 40세+ 최대 ${Math.max(...R.map(r => r.old40))}명`);
    console.log(`  최다승 평균 ${f1(avg('maxW'))}${rng(avg('maxW'), 60, 68)} · 최소승 평균 ${f1(avg('minW'))}${rng(avg('minW'), 14, 22)} · 페이롤(현재 달러) 중앙 ${f1(avg('payMed'))}M 최대 ${f1(avg('payMax'))}M 최소 ${f1(avg('payMin'))}M`);
    console.log(`  계약 라벨: 혜자 ${pct(lab('h'))}${rng(lab('h'), .15, .30)} · 악성+독약 ${pct(lab('bad'))}${rng(lab('bad'), .20, .35)} · 독약 ${pct(lab('poison'))}${rng(lab('poison'), 0, .10)}`);
    console.log(`  시즌별 91+/84+/78+: ${R.map(r => `${r.t91}/${r.t84}/${r.t78}`).join(' ')}`);
    const ok = !s.bad.length && n === SEASONS; if (!ok) fail++; console.log(`${ok ? 'PASS' : 'FAIL'} L-${s.seed} 불변식 — ${s.bad.length ? s.bad.slice(0, 4).join(' | ') : `${n}시즌 구조 검증 오류 0·개막 로스터 13~15(시즌 1 원본 스냅샷 제외)`}`);
  }
  console.log(`\n${all.length - fail}/${all.length} seeds passed${errs.length ? ' · page errors: ' + errs.slice(0, 5).join(' | ') : ' · page errors: none'}`); await b.close(); process.exit(!fail && !errs.length ? 0 : 1);
})();
