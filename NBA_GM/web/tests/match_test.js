// 트레이드 연봉 매칭 테스트 (engine.js tradeMatchErr·matchMax, game.js tradeCheck) — 룰_트레이드FA §5 [트레이드 매칭 밴드]
// 실행: node NBA_GM/web/tests/match_test.js   (먼저 python3 NBA_GM/web/build.py)
// 기준: 1차 에이프런 이하 한도 = max(min(200%+$0.25M, 나간+확장 TPE $9.096M), 125%+$0.25M) (hoopsrumors TPE 용어집, 2026-27 캡 연동)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(8, 11); G.easy = true; G.hcap = null;
    const k = price(G.year), cap = P.CAP * k, a1 = P.AP1 * k, a2 = P.AP2 * k, t = 3, E = (inS, outS, pay, n = 1, mo) => tradeMatchErr(t, inS, outS, n, pay, mo);
    const mid = (cap + a1) / 2;   // 거래 뒤 캡 위·1차 에이프런 아래
    // M1 거래 뒤 캡 이하: 매칭 없음
    ok('M1', E(30, 3, cap - 1) === null, '거래 뒤 캡 아래면 얼마를 받아도 통과');
    // M2 1구간(~$8.85M): 200%+$0.25M — $3.2M → $6.65M
    ok('M2', near(matchMax(3.2, k), 6.65) && E(6.65, 3.2, mid) === null && E(6.7, 3.2, mid) !== null && E(10.6, 3.2, mid) !== null, `$3.2M 보냄 → 한도 ${matchMax(3.2, k).toFixed(3)}M, $10.6M 수령 거부`);
    // M3 2구간: 나간+$9.096M — $20M → $29.096M (예전 버그는 $40.25M 허용)
    ok('M3', near(matchMax(20, k), 29.096) && E(29.09, 20, mid) === null && E(29.2, 20, mid) !== null && E(40.25, 20, mid) !== null, `$20M 보냄 → 한도 ${matchMax(20, k).toFixed(3)}M`);
    // M4 3구간(약 $35.38M 초과): 125%+$0.25M — $40M → $50.25M
    ok('M4', near(matchMax(40, k), 50.25) && E(50.25, 40, mid) === null && E(50.3, 40, mid) !== null, `$40M 보냄 → 한도 ${matchMax(40, k).toFixed(3)}M`);
    // M5 구간 경계가 이어지는지(끊김 없음)
    ok('M5', near(matchMax(8.846, k), 8.846 + 9.096) && near(matchMax(35.384, k), 35.384 + 9.096, .01), '경계 $8.85M·$35.38M에서 식이 이어짐');
    // M6 거래 뒤 1차 에이프런 초과: 100%까지
    ok('M6', E(20, 20, a1 + 1) === null && E(20.01, 20, a1 + 1) !== null && /1차 에이프런/.test(E(20.01, 20, a1 + 1) || ''), '1차 초과: 보낸 만큼만');
    // M7 거래 뒤 2차 에이프런 초과: 100% + 합산 금지
    ok('M7', E(20, 20, a2 + 1, 1) === null && E(20.01, 20, a2 + 1, 1) !== null && /합산/.test(E(15, 20, a2 + 1, 2, 10) || '') && E(9, 20, a2 + 1, 2, 10) === null,
      '2차 초과: 한 명 연봉($10M)을 넘는 $15M은 두 명($10M+$10M)을 묶어도 거부, $9M은 허용');
    // M8 2차 에이프런 아래면 합산 가능
    ok('M8', E(15, 20, a1 + 1, 2, 10) === null && E(25, 20, mid, 2, 10) === null, '1차 초과·에이프런 아래 팀은 두 명을 묶어 받을 수 있음');
    // M9 하드캡: 1차 하드캡 팀은 거래 뒤 1차 에이프런을 넘으며 더 받을 수 없음
    hcSet(t, 1); const h1 = E(12, 10, a1 + .5), h2 = E(12, 10, a1 - .5); G.hcap = null;
    ok('M9', h1 && /하드캡/.test(h1) && h2 === null, '하드캡 팀: 에이프런 넘으면 거부, 아래면 통과');
    // M10 실제 tradeCheck: 캡 위·1차 아래 두 팀, $3M 보내고 $9M 받기 → 거부(한도 $6.25M, 예전 버그 한도 $12.1M) / $6.2M 받기 → 통과
    { const u = me(), aT = (u + 1) % 30, x = G.teams[u][0], y = G.teams[aT][0], tgt = cap + 5 * k;
      const setPay = (T, keep, sal) => { keep.sal = sal * k; keep.sched = null; const R0 = G.teams[T].filter(p => p !== keep); R0.forEach(p => { p.sal = 1.5 * k; p.sched = null; }); R0[0].sal += tgt - payroll(T); };
      setPay(u, x, 3); setPay(aT, y, 9); const bad = tradeCheck(u, [x.id], aT, [y.id]);
      setPay(aT, y, 6.2); const good = tradeCheck(u, [x.id], aT, [y.id]);
      ok('M10', !bad.ok && /매칭/.test(bad.msg) && good.ok, `$3M→$9M: ${bad.ok ? '통과(버그)' : '거부 — ' + bad.msg} / $3M→$6.2M: ${good.ok ? '통과' : '거부 — ' + good.msg}`); }
    return out;
    function near(a, b, e = 1e-6) { return Math.abs(a - b) < e; }
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  console.log(`\n${R.length - f}/${R.length} passed${errs.length ? ' · page errors: ' + errs.slice(0, 3).join(' | ') : ''}`); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
