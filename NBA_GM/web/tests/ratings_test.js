// 세부 능력치·기록 성향(ratings.js) 테스트 — 실제 기록 연결, OVR 정합, 성장·쇠퇴 분배, 옛 세이브 이전, 박스 기록 현실성
// 실행: node NBA_GM/web/tests/ratings_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(24, 31); G.easy = true;
    const all = () => Object.values(G.teams).flat().concat(G.fa);
    // R9 화면 눈금(2K식): 공개 추정 OVR → 2K26 분포(Top 100: 1위 98 · 10위 93 · 24위 90 · 50위 85 · 100위 81, 90+ 24명 · 85+ 52명), 단조, 세부 능력치 화면 값 25~99
    { const L = Object.values(G.teams).flat().map(p => o2kR(p.est)).sort((a, b) => b - a), c = v => L.filter(x => x >= v).length;
      let mono = true; for (let x = 40; x < 100; x += .25) if (o2k(x + .25) < o2k(x)) mono = false;
      const S = all().filter(p => p.real && p.real.src === 'stats').map(rtShown).filter(Boolean), lo = Math.min(...S.flat()), hi = Math.max(...S.flat()), per = RT_AT.map((k, i) => Math.max(...S.map(a => a[i])));
      ok('R9', mono && L[0] >= 96 && L[9] >= 91 && L[9] <= 95 && L[23] >= 88 && L[23] <= 92 && L[49] >= 83 && L[49] <= 87 && L[99] >= 79 && L[99] <= 83 && c(90) >= 18 && c(90) <= 30 && c(85) >= 44 && c(85) <= 60 && lo >= 25 && hi <= 99 && Math.min(...per) >= 90,
        `화면 OVR 1위 ${L[0]} · 10위 ${L[9]} · 24위 ${L[23]} · 50위 ${L[49]} · 100위 ${L[99]} · 90+ ${c(90)}명 · 85+ ${c(85)}명 · 단조 ${mono} · 세부 능력치 ${lo}~${hi}(능력치별 최고의 최솟값 ${Math.min(...per)})`); }
    // R1 실제 선수: 자료의 능력치·성향을 그대로 받고, OVR = 식(능력치) + 숨은 기여
    { const L = all().filter(p => p.real && p.real.src === 'stats'); let miss = 0, bad = 0, n = 0; const DB = rtDB();
      for (const p of L) { rtSync(p); const d = DB.by[p.name]; if (!d || !d.at) { miss++; continue; } n++; if (JSON.stringify(d.at) !== JSON.stringify(p.at) || Math.abs(rtF(p.at, rtGrp(p)) + p.ir - p.ovr) > 1e-3) bad++; }
      ok('R1', n > 400 && !bad, `실제 기록 선수 ${n}명 연결(자료 없음 ${miss}) · 능력치 불일치 또는 OVR≠식+숨은 기여 ${bad}명`); }
    // R2 공개 추정 OVR과 식 값의 차이: 실제 선수(식을 맞춘 출전 500분+)는 회귀 잔차 수준, 생성 선수는 0 근처.
    //    2026-12-19 재구성(실제 기록 근거 능력치, 체력·클러치를 식에서 뺌) 뒤 식 R² 0.86 · 잔차 2.3~2.5(포지션군별) — 종전 1.8보다 숨은 기여가 맡는 몫이 크다
    { const L = all().filter(p => p.real && p.real.src === 'stats' && (p.real.mp || 0) >= 500).map(p => rtF(rtSync(p).at, rtGrp(p)) - p.est), sd = Math.sqrt(L.reduce((a, x) => a + x * x, 0) / L.length);
      const gen = all().filter(p => !p.real).map(p => rtSync(p).ir), gmax = Math.max(...gen.map(Math.abs));
      ok('R2', sd < 2.7 && gmax < 1.5, `실제 선수 식 값 − 공개 추정 OVR 표준편차 ${sd.toFixed(2)} · 생성 선수 숨은 기여 최대 |${gmax.toFixed(2)}|`); }
    // R3 시즌 진행·오프시즌 성장: 바뀐 OVR을 능력치가 따라감(항상 OVR = 식 + 숨은 기여), 젊은 성장은 넓게, 노장 쇠퇴는 운동능력이 슈팅·IQ보다 크게
    { const snap = {}; for (const p of all()) { rtSync(p); snap[p.id] = { at: p.at.slice(), ovr: p.ovr, age: p.age }; }
      let n = 0; while (G.year === 0 && n++ < 6000) { if (G.phase === 'draft') { const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); } let bad = 0, up = { ATH: 0, SHO: 0, IQ: 0, k: 0 }, dn = { ATH: 0, SHO: 0, IQ: 0, k: 0 };
      for (const p of all()) { const s = snap[p.id]; if (!s) continue; rtSync(p); if (Math.abs(rtF(p.at, rtGrp(p)) + p.ir - p.ovr) > 1e-3) bad++; const d = p.ovr - s.ovr; if (Math.abs(d) < 1.5) continue;
        const g = k => { const ks = RT_AT.filter(x => RT_GRPK[x] === k); return ks.reduce((a, x) => a + p.at[RT_IX[x]] - s.at[RT_IX[x]], 0) / ks.length / d; };
        const T = s.age <= 23 && d > 0 ? up : s.age >= 31 && d < 0 ? dn : null; if (T) { T.ATH += g('ATH'); T.SHO += g('SHO'); T.IQ += g('IQ'); T.k++; } }
      const f = (T, k) => T.k ? T[k] / T.k : NaN;
      ok('R3', !bad && up.k >= 10 && dn.k >= 10 && f(dn, 'ATH') > f(dn, 'SHO') && f(dn, 'ATH') > f(dn, 'IQ') && f(up, 'ATH') > 0 && f(up, 'SHO') > 0,
        `1년 뒤 식 불일치 ${bad} · 23세 이하 성장 ${up.k}명(OVR 1당 운동 ${f(up, 'ATH').toFixed(2)}·슈팅 ${f(up, 'SHO').toFixed(2)}·IQ ${f(up, 'IQ').toFixed(2)}) · 31세 이상 쇠퇴 ${dn.k}명(운동 ${f(dn, 'ATH').toFixed(2)}·슈팅 ${f(dn, 'SHO').toFixed(2)}·IQ ${f(dn, 'IQ').toFixed(2)})`); }
    // R4 옛 세이브: 능력치가 없는 선수도 처음 쓰일 때 만들어지고, 실제 선수는 자료와 같은 값을 받는다(결정적)
    { const p = all().find(q => q.real && q.real.src === 'stats' && q.age >= 26), a0 = JSON.stringify([p.at, p.tn]), g = all().find(q => !q.real), g0 = JSON.stringify(g.at);
      const strip = q => { delete q.at; delete q.tn; delete q.ir; delete q.rtv; delete q.p3; };
      for (const q of all()) strip(q); rtSync(p); rtSync(g); const gs = JSON.stringify(g.at);
      strip(g); rtSync(g);
      ok('R4', p.at && g.at && JSON.stringify(g.at) === gs && Math.abs(rtF(g.at, rtGrp(g)) + g.ir - g.ovr) < 1e-3 && Math.abs(rtF(p.at, rtGrp(p)) + p.ir - p.ovr) < 1e-3, `능력치 지운 세이브 → 다시 만들어짐 · 생성 선수 재생성 동일 ${JSON.stringify(g.at) === gs} (옛 값과 같음 ${gs === g0})`); }
    // R5 공개 표시는 숨은 OVR을 새지 않는다: 관측 능력치(원 눈금, 화면 값의 바탕)의 식 값 + 숨은 기여 ≈ 공개 추정 OVR
    { const L = all().filter(p => p.at); let mx = 0; for (const p of L) { const A = rtObs(p), v = rtF(A, rtGrp(p)) + p.ir; mx = Math.max(mx, Math.abs(v - p.est)); }
      ok('R5', mx < 1.6, `관측 능력치로 계산한 OVR − 공개 추정 OVR 최대 ${mx.toFixed(2)} (반올림·20~99 경계 오차)`); }
    // R6 저장 왕복: 능력치·성향이 그대로, 저장 크기 증가 확인
    { const s = JSON.stringify(G), G2 = JSON.parse(s), p = all()[0], q = Object.values(G2.teams).flat()[0]; ok('R6', s.length < 4.5e6 && JSON.stringify(Object.values(G.teams).flat()[0].at) === JSON.stringify(q.at), `세이브 ${(s.length / 1e6).toFixed(2)}MB · 왕복 동일`); }
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  if (errs.length) { console.log('FAIL 페이지 오류', errs.slice(0, 3)); f++; }
  console.log(f ? `FAIL ${f}` : 'ALL PASS'); await b.close(); process.exit(f ? 1 : 0);
})();
