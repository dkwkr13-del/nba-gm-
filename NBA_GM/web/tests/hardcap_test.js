// 하드캡 발동 테스트 (engine.js hcAfterTrade, 룰_CBA재정 §4 [하드캡 발동 조건]) — 2023 CBA: 캡 위 팀이 트레이드에서
//   보낸 연봉보다 많이 받으면 1차 에이프런 하드캡, 2명 이상 연봉을 묶어(가장 큰 한 명보다 많이) 받으면 2차 에이프런 하드캡
// 실행: node NBA_GM/web/tests/hardcap_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(3, 7); const k = price(G.year), over = P.CAP * k + 20, under = P.CAP * k - 5, pl = s => ({ sal: s, id: -1 });
    const reset = () => { G.hcap = null; };
    reset(); hcAfterTrade(5, 30, 32, over, [pl(20), pl(12)]); ok('C1', hcOf(5) === 2, `캡 위 · 20+12를 보내고 30을 받음(보낸 합보다 적지만 가장 큰 한 명 20보다 많음) → 합산 → 2차 (${hcOf(5)})`);
    reset(); hcAfterTrade(5, 18, 32, over, [pl(20), pl(12)]); ok('C2', hcOf(5) === 0, `캡 위 · 받은 18 ≤ 한 명 20 → 합산 아님, 하드캡 없음 (${hcOf(5)})`);
    reset(); hcAfterTrade(5, 30, 25, over, [pl(25)]); ok('C3', hcOf(5) === 1, `캡 위 · 한 명(25) 보내고 30 받음 → 1차 (${hcOf(5)})`);
    reset(); hcAfterTrade(5, 40, 32, over, [pl(20), pl(12)]); ok('C4', hcOf(5) === 1, `캡 위 · 묶어서 더 받음 → 1차가 더 엄격해 1차 유지 (${hcOf(5)})`);
    reset(); hcAfterTrade(5, 30, 32, under, [pl(20), pl(12)]); ok('C5', hcOf(5) === 0, `거래 뒤 캡 아래 → 매칭 자체가 없으니 하드캡 없음 (${hcOf(5)})`);
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  console.log(`\n${R.length - f}/${R.length} passed${errs.length ? ' · page errors: ' + errs.slice(0, 3).join(' | ') : ''}`); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
