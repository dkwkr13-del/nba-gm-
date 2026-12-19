// 성향별 계약 요구(wait.js negAsk·negNeed·negEval·negTopSay) 테스트
// 실행: node NBA_GM/web/tests/negstyle_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(31, 'real'); startGame(2, 31); G.phase = 'off';
    const all = Object.values(G.teams).flat().filter(p => !p.tw && p.sal > 0 && p.team !== me());
    const by = k => all.filter(p => negTop(p) === k), cnt = {}; for (const p of all) { const t = negTop(p); cnt[t] = (cnt[t] || 0) + 1; }
    // S1 성향이 고루 나뉜다(한 성향이 절반을 넘지 않음)
    ok('S1', Object.keys(cnt).length >= 5 && Math.max(...Object.values(cnt)) < all.length * .5, JSON.stringify(cnt));
    // S2 안정 중시·돈 중시 베테랑은 길게, 돈 중시 젊은 주전급은 짧게 + 선수 옵션
    { const sec = by('secure').filter(p => p.age <= 30), mY = by('money').filter(p => p.age <= 27 && p.est >= 74), mO = by('money').filter(p => p.age >= 30 && p.age <= 33);
      const aS = sec.map(p => negAsk(p, 'fa')), aY = mY.map(p => negAsk(p, 'fa')), aO = mO.map(p => negAsk(p, 'fa'));
      const okS = aS.every(a => a.yrs >= 4), okY = aY.every(a => a.yrs <= 2 && a.opt === 'PO'), okO = aO.every(a => a.yrs >= 3);
      ok('S2', sec.length && okS && (!mY.length || okY) && (!mO.length || okO), `안정 중시 ${sec.length}명 ${okS} · 돈 중시 젊은 주전 ${mY.length}명 ${okY} · 돈 중시 30~33세 ${mO.length}명 ${okO}`); }
    // S3 안정 중시는 짧은 기간 제안에 더 많이 요구한다(같은 조건 비교: 요구보다 1년 짧게)
    { const f = (p) => { const a = negAsk(p, 'fa'); if (a.yrs < 2) return null; const T0 = negTerms(a.sal, a.yrs, a.opt, 0), T1 = negTerms(a.sal, a.yrs - 1, a.opt, 0); return negNeed(p, 'fa', T1) / negNeed(p, 'fa', T0); };
      const rs = by('secure').filter(p => p.age < 30).map(f).filter(Boolean), ro = by('win').filter(p => p.age < 30).map(f).filter(Boolean), m = a => a.reduce((x, y) => x + y, 0) / a.length;
      ok('S3', rs.length && ro.length && m(rs) > m(ro), `1년 짧은 제안의 요구 상승: 안정 중시 ×${m(rs).toFixed(3)} · 우승 중시 ×${m(ro).toFixed(3)}`); }
    // S4 선수 옵션을 원한 선수: 옵션 없는 제안엔 더 요구하고, 역제안에 선수 옵션을 붙인다
    { const L = all.filter(p => negAsk(p, 'fa').opt === 'PO').slice(0, 20); let up = 0, po = 0, n = 0;
      for (const p of L) { const a = negAsk(p, 'fa'), T0 = negTerms(a.sal, a.yrs, 'PO', 0), T1 = negTerms(a.sal, a.yrs, '', 0); { const n1 = negNeed(p, 'fa', T1), n0 = negNeed(p, 'fa', T0); if (n1 > n0 || (n1 === n0 && (n0 >= maxFor(p) - 1e-9 || n0 <= minHit(p, G.year, a.yrs) + 1e-9))) up++;   /* 맥스·최저 연봉에 걸리면 같다 */ }
        const ev = negEval(p, 'fa', negTerms(negNeed(p, 'fa', T1) * .92, a.yrs, '', 0)); if (ev.res === 'counter') { n++; if (ev.ct.opt === 'PO') po++; } delete p.negC; }
      ok('S4', L.length && up === L.length && (!n || po === n), `대상 ${L.length}명 · 옵션 빠지면 더 요구 ${up} · 역제안 ${n}건 중 선수 옵션 ${po}`); }
    // S5 대리인 말: 성향을 말로만(숫자·숨은 값 없음), 주 난수열 미사용
    { const rs = RNG.s, L = all.slice(0, 40).map(negTopSay), t = L.join(' ');
      ok('S5', L.every(x => /"/.test(x)) && !/\d|확률|실제|OVR/i.test(t.replace(/[A-Za-z.'\- ]+:/g, '')) && RNG.s === rs, L[0]); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
