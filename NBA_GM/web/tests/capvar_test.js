// 샐러리캡 변동(engine.js price/capGrowth/capNews) + 루키 스케일·최저 연봉 연동 테스트
// 실행: node NBA_GM/web/tests/capvar_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']), near = (a, b, e = 1e-9) => Math.abs(a - b) <= e * Math.max(1, Math.abs(b));
    previewLeague(4242, 'real');
    // V1 새 리그는 변동 캡 · 해마다 2~10% · 여러 리그 평균 7% 안팎(장기 물가 그대로)
    { const l0 = G.lseed; let n = 0, sum = 0, bad = 0, lo = 1, hi = 0, same = 0;
      for (let s = 1; s <= 300; s++) { G.lseed = 9000 + s; for (let y = 1; y <= 30; y++) { const g = price(y) / price(y - 1) - 1; n++; sum += g; if (g < .02 - 1e-12 || g > .10 + 1e-12) bad++; lo = Math.min(lo, g); hi = Math.max(hi, g); if (Math.abs(g - .07) < 1e-9) same++; } }
      G.lseed = l0; const m = sum / n;
      ok('V1', G.capV === 1 && !bad && m > .068 && m < .072 && hi - lo > .05 && same < n / 10, `평균 ${(m * 100).toFixed(2)}% · 범위 ${(lo * 100).toFixed(1)}~${(hi * 100).toFixed(1)}%`); }
    // V2 예전 저장(G.capV 없음)은 예전처럼 해마다 7% 고정
    { const v = G.capV; delete G.capV; const okOld = [1, 2, 5, 10, 2.5].every(y => near(price(y), Math.pow(P.GROW, y))); G.capV = v;
      const okNew = [1, 2, 5, 10].some(y => !near(price(y), Math.pow(P.GROW, y), 1e-6));
      ok('V2', okOld && okNew, `예전 ${okOld} · 새 리그는 다름 ${okNew}`); }
    // V3 루키 스케일·최저 연봉·캡이 같은 물가를 따라간다(2023 CBA: 캡 인상률만큼 루키 스케일도 오름)
    { const t = 3, r = price(t) / price(0); const okR = [1, 5, 14, 30, 40, 55].every(pk => near(rookieSal(pk, t) / rookieSal(pk, 0), r));
      const y0 = G.year; G.year = t; const c = capNow(); G.year = y0;
      ok('V3', okR && near(c, P.CAP * price(t)) && near(rookieSal(1, t) / c, rookieSal(1, 0) / P.CAP), `${t}년 뒤 캡 ${c.toFixed(1)} · 1순위 ${rookieSal(1, t).toFixed(2)}`); }
    // V4 리그 시드로만 정해짐 · 주 난수 미사용 · 시즌 중간 값은 앞 시즌에서 7%로 이어짐
    { const rs = RNG.s, a = [1, 2, 3, 4, 5, 6].map(y => price(y)); G.lseed = G.lseed; const l0 = G.lseed; G.lseed = 77; price(9); G.lseed = l0; const b2 = [1, 2, 3, 4, 5, 6].map(y => price(y));
      ok('V4', RNG.s === rs && a.every((v, i) => v === b2[i]) && near(price(2.5), price(2) * Math.pow(P.GROW, .5)) && price(0) === 1 && near(price(-1), 1 / P.GROW), '결정적·난수 미사용'); }
    // V5 7월 캡 확정 뉴스: 금액과 인상률이 물가와 맞음, 첫 시즌엔 없음
    { const NW = [], s0 = say; say = function (t, ...a) { NW.push(t); return s0(t, ...a); }; const y0 = G.year;
      G.year = 0; capNews(); const n0 = NW.length; G.year = 2; capNews(); say = s0; G.year = y0; const txt = NW.join(' '), pc = ((price(2) / price(1) - 1) * 100).toFixed(1);
      ok('V5', n0 === 0 && NW.length === 1 && /샐러리캡 확정/.test(txt) && txt.includes('+' + pc + '%') && /루키 스케일/.test(txt), txt.slice(0, 90)); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
