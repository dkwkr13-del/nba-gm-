// 드래프트 컴바인·메디컬 테스트 (combine.js): 시점·초청/불참·빅보드 재정렬·메디컬 판정·부상 위험·AI 보정·화면 비노출·난수·결정성·드래프트 직전 보완·저장·워크아웃 의료진
// 실행: node NBA_GM/web/tests/combine_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const start = s => { previewLeague(s, 'real'); startGame(4, s); UI.started = true; G.easy = true; };
    // C0 시점: 플레이오프 12일째(5월 중순) 전에는 없고, 그때 열린다. 정규시즌 중엔 없음
    start(4242); let n = 0; while (G.phase !== 'po' && n++ < 400) stepOne(); const none = !G.cmb;
    while (G.po.day < CMB_DAY - 1) stepOne(); const before = !G.cmb, vals0 = G.scout.map(p => p.board).sort((a, c) => c - a), ids0 = G.scout.map(p => p.id), r0 = RNG.s;
    const inv0 = new Set(G.scout.slice(0, CMB_INV).map(p => p.id)), rk0 = new Map(G.scout.map((p, i) => [p.id, i + 1]));
    stepOne(); const C = G.cmb, cls0 = G.scout, W = (G.eeRet || []).filter(p => p.draftYear === cls0[0].draftYear), cls = cls0.concat(W).sort((a, c) => c.board - a.board);   // 컴바인 직후 얼리 엔트리 철회(draftmock.js)로 빠진 선수도 컴바인 참가자
    ok('C0', none && before && C && C.y === cls[0].draftYear && /\.5\./.test(C.d) && cls.filter(p => p.cmb && p.cmb.y === C.y).length === CMB_INV && cls.filter(p => p.cmb).every(p => inv0.has(p.id)),
      `플레이오프 ${G.po.day}일째 ${C && C.d} · 초청 ${cls.filter(p => p.cmb).length}명(빅보드 상위 ${CMB_INV}명)`);
    // C1 빅보드 재정렬: 값 분포 유지·내림차순·rk1 일치·불참 선언은 빅보드 20위 안에서만·Top 5 상승 상한 2
    { const vals1 = cls.map(p => p.board), sorted = vals1.every((v, i) => !i || vals1[i - 1] >= v), same = JSON.stringify(vals1.slice().sort((a, c) => c - a)) === JSON.stringify(vals0);
      const sk = cls.filter(p => p.cmb && p.cmb.skip), top5 = cls.filter(p => p.cmb && !p.cmb.skip && rk0.get(p.id) <= 5), moved = cls.filter(p => p.cmb && p.cmb.mv).length;
      ok('C1', W.every(p => !cls0.includes(p)) && sorted && same && cls.every((p, i) => !p.cmb || p.cmb.skip || p.cmb.rk1 === i + 1) && sk.every(p => p.cmb.rk0 <= 20) && top5.every(p => p.cmb.mv <= 2) && moved >= 20 && ids0.length === cls.length,
        `값 분포 유지 ${same} · 순위 이동 ${moved}명 · 불참 ${sk.length}명(모두 20위 안) · 상위 5명 상승 ≤2`); }
    // C2 메디컬 판정: 숨은 부상 이력 없는 선수는 '중대' 없음, 중대 이력은 대부분 레드 플래그. 레드 플래그는 빅보드 하락
    { const P = cls.filter(p => p.cmb && !p.cmb.skip), t = {}; for (const p of P) { const k = (p.medH || 0) + p.cmb.med; t[k] = (t[k] || 0) + 1; }
      const h2 = P.filter(p => p.medH === 2), red = P.filter(p => p.cmb.med === 'major');
      ok('C2', !t['0major'] && h2.filter(p => p.cmb.med === 'major').length >= h2.length * .6 && red.every(p => p.cmb.mv <= -5) && P.some(p => p.cmb.med === 'clean'),
        `판정표 ${Object.entries(t).map(([k, v]) => k + ':' + v).join(' ')} · 레드 플래그 ${red.length}명 모두 5계단 이상 하락`); }
    // C3 난수: 컴바인이 주 난수열을 쓰지 않음 / 등급 분포가 한쪽으로 쏠리지 않음
    { const G5 = {}; for (const p of cls) if (p.cmb && p.cmb.gr) G5[p.cmb.gr] = (G5[p.cmb.gr] || 0) + 1;
      ok('C3', RNG.s !== undefined && (G5[3] || 0) >= 25 && (G5[2] || 0) + (G5[1] || 0) >= 5 && (G5[4] || 0) + (G5[5] || 0) >= 5, `등급 분포 ${[5, 4, 3, 2, 1].map(k => '★' + k + ' ' + (G5[k] || 0)).join(' · ')}`); }
    // C4 AI 보정은 공개 소견만 본다: 숨은 이력을 바꿔도 같은 값, 중대 < 경미 < 클린(0)
    { const red = cls.find(p => p.cmb && p.cmb.med === 'major'), mn = cls.find(p => p.cmb && p.cmb.med === 'minor'), cl = cls.find(p => p.cmb && p.cmb.med === 'clean'); const t = (G.user + 3) % 30;
      const a = cmbAIPenalty(t, red), h = red.medH; red.medH = 0; const a2 = cmbAIPenalty(t, red); red.medH = h;
      ok('C4', a < 0 && a === a2 && cmbAIPenalty(t, mn) < 0 && cmbAIPenalty(t, mn) > a && cmbAIPenalty(t, cl) === 0, `중대 ${a.toFixed(2)} · 경미 ${cmbAIPenalty(t, mn).toFixed(2)} · 클린 0 · 숨은 이력과 무관`); }
    // C5 부상 위험: 입단 1~3년차만, 중대 이력 1.4·경미 1.15, 실존 선수·이력 없음 1
    { const y = G.year, f = (m, k, real) => medInjMul({ medH: m, draftYear: y - k, real }); ok('C5', f(2, 1) === 1.4 && f(1, 3) === 1.15 && f(2, 0) === 1 && f(2, 4) === 1 && f(0, 1) === 1 && f(2, 1, true) === 1, '1~3년차 배율 1.4/1.15, 그 밖 1'); }
    // C6 화면: 컴바인 리포트·요약·메모, 숨은 값(medH·실제 OVR·확률) 비노출
    { const p = cls.find(x => x.cmb && x.cmb.scr && !x.cmb.part), h = cmbCard(p), s = scoutClass(), m = prospectModal(p.id), sk = cls.find(x => x.cmb && x.cmb.skip);
      ok('C6', /컴바인 리포트/.test(h) && /윙스팬/.test(h) && /5대5/.test(h) && /메디컬/.test(h) && /드래프트 컴바인/.test(s) && /컴바인 [★☆]{5}/.test(s) && /컴바인 리포트/.test(m) && !/medH|실제 OVR|확률|"ovr"/.test(h + m) && (!sk || /불참/.test(cmbCard(sk))),
        `리포트(${p.name})·요약·표 메모 표시, 숨은 값 없음`); }
    // C7 소식함: 컴바인 결과 1건(공개·비공개 구분 문구)
    { const m = G.inbox.filter(x => /드래프트 컴바인 결과/.test(x.title)); ok('C7', m.length === 1 && /공개 정보/.test(m[0].body) && /레드 플래그/.test(m[0].body), `소식 ${m.length}건`); }
    { const save = G.cmb, n0 = G.inbox.length; delete G.cmb; const cl = cls.map(p => Object.assign({}, p, { cmb: undefined })), rs = RNG.s; cmbRun(cl); const same = RNG.s === rs && G.cmb.ev.part.length > 0;
      G.cmb = save; while (G.inbox.length > n0) G.inbox.shift(); ok('C3b', same, '컴바인 진행 중 주 난수열 불변(복제 클래스로 재실행)'); }
    // C8 저장 왕복
    { const pk = await packSave('t'), up = await unpackSave(pk.str); const q = up.ok && up.G.scout.find(x => x.cmb && !x.cmb.skip); ok('C8', up.ok && up.G.cmb && up.G.cmb.y === G.cmb.y && q && q.body && q.cmb.sc, `저장 왕복 ${up.ok}`); }
    // C9 워크아웃 의료진: 컴바인 불참 선수는 우리 의료진 메디컬, 참가 선수는 없음(컴바인 공유 정보 사용)
    { const noAv = x => !(typeof stAvoid === 'function' && stAvoid(G.user, x)), sk = cls.find(x => x.cmb && x.cmb.skip && noAv(x)) || cls.find(noAv),   /* 우리 워크아웃을 거부하는 선수(steer.js)는 검사 대상이 아니다 — 시나리오마다 갈려서 제외 */ pt = cls.find(x => x.cmb && !x.cmb.skip); const was = sk.cmb && sk.cmb.skip; if (!was) { sk.cmb = { y: G.cmb.y, skip: 1, med: 'na' }; }
      const a = cmbOurMed(sk), c = cmbOurMed(pt); ok('C9', ['clean', 'minor', 'major'].includes(a) && c === null, `불참 선수 우리 검사 ${a} · 참가 선수 ${c}`); }
    // C10 결정성 + 드래프트 직전 보완: 같은 시드 → 같은 결과 / 컴바인 전에 플레이오프가 끝나면 드래프트 직전에 연다
    { const sig = () => JSON.stringify(G.scout.slice(0, 60).map(p => [p.id, p.cmb ? [p.cmb.sc, p.cmb.med, p.cmb.mv] : 0])); const a = sig();
      start(4242); let k = 0; while (!G.cmb && k++ < 600) stepOne(); const bb = sig();
      start(4242); const o = window.cmbTick; window.cmbTick = () => {}; k = 0; while (G.phase !== 'draft' && k++ < 600) stepOne(); window.cmbTick = o;
      ok('C10', a === bb && G.cmb && G.cmb.y === G.draft.cls[0].draftYear && G.draft.i === 0 && G.draft.cls.concat((G.eeRet || []).filter(p => p.draftYear === G.draft.cls[0].draftYear)).filter(p => p.cmb).length === CMB_INV, `같은 시드 동일 ${a === bb} · 드래프트 직전 보완 ${!!G.cmb}`); }
    // C11 지명 뒤 선수 카드에 공개 컴바인 기록이 남고, 숨은 부상 이력이 생성 클래스에 있다(약 10~25%)
    { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); const p = d.cls.find(x => x.drafted && x.cmb && !x.cmb.skip), h = playerModal(p.id); draftFinish();
      let k = 0; while (!G.scout && k++ < 60) stepOne(); const cl = G.scout, r = cl.filter(x => x.medH).length / cl.length;
      ok('C11', /드래프트 컴바인\(\d{4}\)/.test(h) && r >= .08 && r <= .28, `카드 기록 (${p.name}) · 새 클래스 부상 이력 비율 ${(r * 100).toFixed(0)}%`); }
    return out;
  });
  let pass = 0, fail = 0; for (const [id, o, n] of R) { console.log(`${o ? 'PASS' : 'FAIL'} ${id} ${n}`); o ? pass++ : fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`combine: pass=${pass} fail=${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})();
