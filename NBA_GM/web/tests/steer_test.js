// 메디컬·워크아웃 회피(steer.js) 테스트 — 컴바인 때 상위 14명 중 일부가 1~2개 구단을 피함, 피한 구단은 메디컬 미공유·워크아웃 거절·AI 보정, 지명되면 첫 인상, 결정성·저장
// 실행: node NBA_GM/web/tests/steer_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(13, 'real'); startGame(9, 13); G.easy = true; let n = 0;
    while (G.phase !== 'po' && n++ < 3000) { if (!stepOne()) break; }
    let k = 0; while (!(G.lot && G.lot.y === 2027 + G.year) && G.phase === 'po' && k++ < 200) poReveal();
    G.cmb = null; G.steer = null; const cls = G.scout; cmbRun(cls); const S = G.steer, y = cls[0].draftYear;
    const ids = Object.keys(S ? S.L : {}).map(Number), top = cls.slice(0, ST_TOP).map(p => p.id);
    // S1 대상: 상위 14명 안에서만, 피하는 구단 1~2곳, 예상 순번 근처(±3칸 지명 구단)
    const ord = stOrder(y), near = ids.every(id => { const r = cls.findIndex(p => p.id === id) + 1, win = ord.slice(Math.max(0, r - 4), Math.min(30, r + 3)); return S.L[id].every(t => win.includes(t)); });
    ok('S1', S && ids.every(id => top.includes(id)) && ids.every(id => S.L[id].length >= 1 && S.L[id].length <= 2) && near, `회피 ${ids.length}명 · ${ids.map(id => findPlayer(id) ? '' : '').length ? ids.map(id => (cls.find(p => p.id === id) || {}).name + '→' + S.L[id].map(t => ABBR[t]).join('/')).join(', ') : '없음'}`);
    // S2 비율(여러 클래스): 상위 14명 중 대략 10~30%(클래스당 1~4명)
    let tot = 0, hit = 0; for (let yy = 1; yy <= 8; yy++) { const c2 = makeClass(yy); G.steer = null; stSetup(c2); tot += ST_TOP; hit += Object.keys(G.steer.L).length; }
    ok('S2', hit / tot >= .08 && hit / tot <= .3, `8개 클래스 상위 14명 중 회피 ${hit}/${tot} = ${(100 * hit / tot).toFixed(0)}%`);
    // S3 우리가 피해진 경우: 메디컬 🔒 · 우리 의료진 검사 불가 · 워크아웃 거절 · AI 보정은 '모르는 위험'
    G.steer = null; G.cmb = null; cmbRun(cls); const p = cls[0], t2 = (me() + 1) % 30; G.steer.L[p.id] = [me(), t2];
    const tag = cmbMedTag(p), our = cmbOurMed(p), wk = wkAgent(p, 1), pen = cmbAIPenalty(t2, p), av = .5 + hrand('medav', t2);
    ok('S3', /🔒/.test(tag) && our === null && wk && /워크아웃을 하지 않겠다/.test(wk.why) && Math.abs(pen - (-.8 * av - .5)) < 1e-9 && cmbMedSeen(p) === 'hid', `태그 ${tag.replace(/<[^>]+>/g, '')} · 우리 검사 ${our} · 워크아웃 ${wk && wk.why.slice(0, 20)} · AI 보정 ${pen.toFixed(2)}`);
    // S4 지명되면 기분 −15, 피하지 않은 구단이면 그대로
    { const m0 = p.mood == null ? 70 : p.mood; stOnDraft(p, me()); const m1 = p.mood; const q = cls[20], q0 = q.mood; stOnDraft(q, me()); ok('S4', Math.abs(m1 - (m0 - 15)) < 1e-9 && q.mood === q0, `기분 ${m0}→${m1} · 대상 아님 ${q0}→${q.mood}`); }
    // S5 결정성(같은 클래스 같은 결과)·저장 왕복
    { const a = JSON.stringify(G.steer.L); G.steer = null; stSetup(cls); G.steer.L[p.id] = [me(), t2]; const b2 = JSON.stringify(G.steer.L); const pk = await packSave('t'), up = await unpackSave(pk.str);
      ok('S5', a === b2 && up.ok && JSON.stringify(up.G.steer.L) === a, `재계산 같음 ${a === b2} · 저장 ${up.ok}`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
