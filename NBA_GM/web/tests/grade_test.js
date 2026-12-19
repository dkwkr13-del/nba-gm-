// 등급 표시(game.js grL·obsSd·obsV·ovrRng, ratings.js rtCard) 테스트 — 화면만 바뀌고 상태·결과는 그대로인지
// 실행: node NBA_GM/web/tests/grade_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 30) stepOne();
    const GR = /^(A\+|A|A-|B\+|B|B-|C\+|C|C-|D\+|D|D-|F)(~(A\+|A|A-|B\+|B|B-|C\+|C|C-|D\+|D|D-|F))?$/, ORD = ['F', 'D-', 'D', 'D+', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+'];
    // G1 등급 눈금: 화면 값이 오르면 등급이 내려가지 않는다, 양 끝
    { let mono = true, last = -1; for (let v = 25; v <= 99; v += .5) { const k = ORD.indexOf(grL(v)); if (k < last) mono = false; last = k; }
      ok('G1 등급 눈금 단조·끝값', mono && grL(99) === 'A+' && grL(25) === 'F' && grL(78) === 'B' && grL(77.4) === 'B-', `99 ${grL(99)} · 78 ${grL(78)} · 77.4 ${grL(77.4)} · 25 ${grL(25)}`); }
    // G2 불확실성 폭: 우리 선수 < 다른 팀 선수, 출전 적은 선수 > 오래 뛴 선수, 드래프트 후보는 스카우트 종합 폭
    { const u = me(), all = Object.entries(G.teams).flatMap(([t, L]) => L), own = all.filter(p => p.team === u), oth = all.filter(p => p.team !== u), avg = L => L.reduce((a, p) => a + obsSd(p), 0) / Math.max(1, L.length);
      const vet = oth.filter(p => obsMin(p) >= 4000), rk = oth.filter(p => obsMin(p) < 300), cls = (G.scout || []).filter(p => !p.drafted && p.sdN != null);
      const clsOk = cls.length ? cls.every(p => Math.abs(obsSd(p) - Math.max(.6, p.sdN)) < 1e-9) : true;
      ok('G2 불확실성 폭', avg(own) < avg(oth) * .7 && avg(rk) > avg(vet) * 2 && clsOk, `우리 ${avg(own).toFixed(2)} · 다른 팀 ${avg(oth).toFixed(2)} · 오래 뛴 ${vet.length}명 ${avg(vet).toFixed(2)} · 출전 적은 ${rk.length}명 ${avg(rk).toFixed(2)} · 후보 ${cls.length}명`); }
    // G3 선수 카드: OVR·세부 능력치가 등급(범위)로만 나온다
    { const L = Object.values(G.teams).flat().filter((p, i) => i % 7 === 0).slice(0, 40); let bad = [], cells = 0;
      for (const p of L) { const h = playerModal(p.id), d = document.createElement('div'); d.innerHTML = h;
        const m = h.match(/<span class="schip">OVR <b class="[^"]*">([^<]*)<\/b>/);   /* 2026-12-19 선수 카드 머리 줄 */ if (!m || !GR.test(m[1])) bad.push(p.name + ' OVR ' + (m && m[1]));
        const rc = typeof rtCard === 'function' ? rtCard(p) : '', V = [...rc.matchAll(/<div class="srow rtr"><span>[^<]+(?:<span class="rtuse"[^>]*>[^<]*<\/span>)?[^<]*(?:<span class="badge[^"]*">[^<]*<\/span>)?<\/span><b class="[^"]*">([^<]*)<\/b><\/div>/g)].map(x => x[1]);   /* 강점·약점 배지·경기 표시(2026-12-20) 포함 */   /* 2026-12-19 줄마다 하나 */ cells += V.length;
        for (const v of V) if (!GR.test(v)) bad.push(p.name + ' 세부 ' + v); }
      ok('G3 카드 = 등급만', !bad.length && cells >= L.length * 30, `${L.length}명 · 세부 칸 ${cells} · 어긋남 ${bad.slice(0, 3).join(', ')}`); }
    // G4 목록·문장도 등급: ovrShow는 등급 한 개
    { const L = Object.values(G.teams).flat(); const bad = L.filter(p => !/^(A\+|A|A-|B\+|B|B-|C\+|C|C-|D\+|D|D-|F)$/.test(ovrShow(p)));
      ok('G4 목록 등급', !bad.length, `${L.length}명 중 어긋남 ${bad.length}`); }
    // G6 시즌별 기록·로그·스카우팅 리포트: 숨은 OVR 열이 없고, 평가 칸은 등급, 리포트·계약 카드가 붙는다
    { const L = G.teams[me()].slice(0, 6); let bad = [];
      for (const p of L) { p.hist = (p.hist || []).concat([[G.year - 1, 99.9, 20.1, me(), null, p.est, 1, [60, 1800, 1200, 300, 240, 60, 30, 120, 450, 900, 120, 330, 240, 300], null]]);
        const c = careerCardP(p), h = playerModal(p.id); if (/<th class="r">OVR<\/th>/.test(c) || c.includes('99.9') || c.includes('>100<')) bad.push(p.name + ' 숨은 값');
        const m = [...c.matchAll(/<td class="r"><b class="[^"]*">([^<]*)<\/b><\/td><\/tr>/g)].map(x => x[1]); if (!m.length || m.some(v => !GR.test(v))) bad.push(p.name + ' 평가 ' + m.join(','));
        if (!/스카우팅 리포트/.test(h) || !/계약·부상/.test(h) || !/수상 내역/.test(h) || !/시즌별 기록/.test(h)) bad.push(p.name + ' 카드 구성');
        p.hist.pop(); }
      ok('G6 시즌별 기록·카드 구성', !bad.length, bad.slice(0, 3).join(', ')); }
    // G5 표시만: 카드·로스터를 그려도 게임 상태와 주 난수열이 그대로
    { for (const p of Object.values(G.teams).flat()) rtSync(p);   /* 능력치 따라잡기(rtSync)는 엔진도 부르는 기존 동작이라 먼저 맞춰 두고, 등급 표시가 더 바꾸는 것이 없는지 본다 */
      const S0 = JSON.stringify(G), r0 = RNG.s; for (const p of Object.values(G.teams).flat().slice(0, 60)) { playerModal(p.id); ovrRng(p); }
      UI.page = 'roster'; render(); UI.page = 'home'; render();
      ok('G5 상태·난수 불변', JSON.stringify(G) === S0 && RNG.s === r0, ''); }
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  console.log('page errors:', errs.length ? errs.slice(0, 3).join(' | ') : 'none'); console.log(`${R.length - f}/${R.length}`); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
