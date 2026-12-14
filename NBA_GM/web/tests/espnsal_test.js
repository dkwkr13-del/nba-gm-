// ESPN 2026-27 연봉표 대조 테스트 (data/tools/build_real_league.py → realdata.js)
// 실행: node NBA_GM/web/tests/espnsal_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(5, 11);
    const all = Object.values(G.teams).flat(), by = n => all.find(p => p.name === n), tm = n => { for (const t in G.teams) if (G.teams[t].some(p => p.name === n)) return ABBR[t]; return null; };
    // E1 2026년 새 계약은 ESPN 첫해 연봉 + 총액 유지(예: 화이트 3년 $74M → 26.8/24.7/22.5, 하르텐슈타인 3년 $75M → 28.5/25.0/21.5)
    const w = by('Coby White'), h = by('Isaiah Hartenstein'), sum = p => p.sched ? p.sched.reduce((a, x) => a + x, 0) : p.sal * p.years;
    ok('E1', w && Math.abs(w.sal - 26.812) < .01 && Math.abs(sum(w) - 74.001) < .02 && h && Math.abs(h.sal - 28.5) < .01 && Math.abs(sum(h) - 75) < .02 && /ESPN/.test(w.real.salSrc),
      `화이트 ${w && w.sal} (총 ${w && sum(w).toFixed(2)}) · 하르텐슈타인 ${h && h.sal} (총 ${h && sum(h).toFixed(2)})`);
    // E2 2026-12-03 PHX↔NOP 트레이드: 그린 NOP, 머리 PHX, NOP 2033 2R → PHX
    const k = G.picks.find(x => x.y === 2033 && x.rd === 2 && x.orig === ABBR.indexOf('NOP'));
    ok('E2', tm('Jalen Green') === 'NOP' && tm('Dejounte Murray') === 'PHX' && k && k.own === ABBR.indexOf('PHX'), `그린 ${tm('Jalen Green')} · 머리 ${tm('Dejounte Murray')} · NOP 2033 2R 보유 ${k && ABBR[k.own]}`);
    // E3 기존 확정 연봉은 그대로(몽크 2024년 계약, 커리 등)
    const c = by('Stephen Curry'), m = by('Malik Monk');
    ok('E3', c && Math.abs(c.sal - 62.587) < .01 && m && Math.abs(m.sal - 20.19) < .01 && !m.real.salSrc, `커리 ${c && c.sal} · 몽크 ${m && m.sal}`);
    return out;
  });
  let fail = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) fail++; }
  if (errs.length) console.log('page errors:', errs.slice(0, 3)); await b.close(); process.exit(fail ? 1 : 0);
})();
