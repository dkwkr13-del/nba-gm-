// 성장 이벤트 테스트 (growev.js: 브레이크아웃·소포모어 슬럼프·3년차 도약·멘토링·30세 전후 반등·잠재력 이동·31~35세 급락·역할 확대·계약 마지막 해·시즌 중 폼 소식 + engine.js cbEvt 잠재력 돌파 — 룰_선수시스템 §55)
// 실행: node NBA_GM/web/tests/growev_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(9, 'real'); startGame(4, 9); UI.started = true; G.easy = true;
    const findId = f => { for (let i = 1; i < 20000; i++) if (f(i)) return i; return null; };
    const mk = (id, o) => Object.assign({ id, name: 'T' + id, age: 21, ovr: 70, peak: 84, est: 70, arch: 'AS-11', flag: [], hist: [], avail: 1, maxOvr: 70, draftYear: G.year - 2, mpg: 30, prevMpg: 20, pre: { y: G.year, g: 5, perf: 80 * 5 } }, o || {});
    // E1 브레이크아웃 조건 5개·확률표(§55: 3개 25% · 4개 45% · 5개 70%)
    { const p = mk(1); const c = boConds(p);
      ok('E1', c.length >= 4 && GEV_BO_P[3] === .25 && GEV_BO_P[4] === .45 && GEV_BO_P[5] === .70 && boConds(mk(2, { age: 26 })).length < c.length, `조건 충족 ${c.length}개: ${c.join(' · ')} · 26세는 나이 조건 탈락`); }
    // E2 브레이크아웃 상승폭: 2 이상 9 이하, 잠재까지 남은 폭 +1을 넘지 않음, 주 난수 소비 없음
    { const id = findId(i => hrand('trait', i, 'work') >= .6 && hrand('gev', 'bo', i, G.year, 0) < .45);
      const p = mk(id), s0 = RNG.s, add = gevStep(p, 1.5), same = RNG.s === s0, room = p.peak - p.ovr - 1.5 + 1;
      ok('E2', add >= 2 && add <= 9 && add <= room + 1e-9 && same && (p.gev || []).some(e => e.k === 'bo'), `상승 ${add.toFixed(2)} (잠재까지 +1 한도 ${room.toFixed(1)}) · 주 난수 그대로 ${same}`); }
    // E3 소포모어 슬럼프: 루키 시즌 성장 SL_MIN+ · 멘탈 낮음/성실 C 이하 → −2~3, 다음 오프시즌 극복(+d+1) 또는 절반 회복
    { const id = findId(i => hrand('trait', i, 'work') < .3 && hrand('gev', 'bo', i, G.year, 0) >= .70 && hrand('gev', 'sl', i, G.year, 0) < .3);
      const p = mk(id, { draftYear: G.year - 1, peak: 72, prevMpg: 30, mpg: 30, pre: null }), add = gevStep(p, SL_MIN + .2), d = p.slump && p.slump.d;
      G.year++; const back = gevStep(p, 0); G.year--;
      ok('E3', add < -1.99 && add > -3.01 && d && (Math.abs(back - (d + 1)) < 1e-9 || Math.abs(back - d * .5) < 1e-9), `슬럼프 ${add.toFixed(2)} · 다음 오프시즌 회복 ${back.toFixed(2)} (${(p.gev || []).map(e => GEV_KO[e.k]).join('→')})`); }
    // E4 3년차 도약: 성실성 A 이상 · 2년차 시즌 뒤 → 5~10(잠재 한도 안), 성실성 낮으면 없음
    { const id = findId(i => hrand('trait', i, 'work') >= .7 && hrand('gev', 'y3', i, G.year, 0) < .35 && hrand('gev', 'bo', i, G.year, 0) >= .70);
      const lo = findId(i => hrand('trait', i, 'work') < .5 && hrand('gev', 'bo', i, G.year, 0) >= .70);
      const p = mk(id, { draftYear: G.year - 2, age: 25, peak: 85 }), q = mk(lo, { draftYear: G.year - 2, age: 25, peak: 85 }), a = gevStep(p, 1), z = gevStep(q, 1);
      ok('E4', a >= 2 && a <= 10 && z === 0 && p.gev.some(e => e.k === 'y3'), `도약 ${a.toFixed(2)} · 성실성 낮은 선수 ${z}`); }
    // E5 멘토링: 같은 포지션군·7세+·평가 10+·리더십 등급, 우리 지정 → 성장 가산·3시즌 종료·트레이드 시 해제
    { const u = me(), R = G.teams[u]; let pair = null;
      for (const p of R) for (const m of R) if (!pair && p.age <= 24 && mtOk(m, p)) pair = [m, p];
      if (!pair) { const p = R.filter(x => x.age <= 24).sort((a, c) => a.est - c.est)[0] || R[R.length - 1]; const m = R.filter(x => x !== p && posGrp(x) === posGrp(p)).sort((a, c) => c.age - a.age)[0];
        if (p && m) { p.age = Math.min(p.age, 22); m.age = Math.max(m.age, p.age + 8); m.est = Math.max(m.est, p.est + 12); pair = mtTier(m) ? [m, p] : null; } }
      if (!pair) ok('E5', false, '조건 맞는 짝을 만들지 못함');
      else { const [m, p] = pair, r = mtSet(m.id, p.id), bad = mtSet(p.id, m.id), tierOk = ['L', 'S', 'V'].includes(mtPairOf(p).tier);
        const s0 = RNG.s; let sum = 0; for (let k = 0; k < 3; k++) { sum += gevStep(Object.assign(p, { draftYear: -9, peak: p.ovr }), 0); } const ended = !mtPairOf(p);
        mtSet(m.id, p.id); m.team = (u + 1) % 30; gevOffseason(); const cut = !mtPairOf(p); m.team = u;
        ok('E5', r.ok && !bad.ok && tierOk && sum > 0 && ended && cut, `${r.msg} · 역지정 거부 · 3시즌 가산 합 ${sum.toFixed(1)} 뒤 종료 ${ended} · 팀 이동 시 해제 ${cut}`); } }
    // E6 리그 시뮬(3시즌, 시드 2개): 이벤트 빈도·AI 자동 멘토링·화면은 말로만
    const C = {}; let seasons = 0, pairs = 0;
    for (const sd of [11, 33]) { previewLeague(sd, 'real'); startGame(4, sd); UI.started = true; G.easy = true;
      for (let s = 0; s < 4; s++) { let k = 0; while (G.phase !== 'po' && k++ < 4000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); }
        let m = 0; while (G.phase === 'po' && m++ < 400) stepOne(); if (s) { seasons++; pairs += G.ment.pairs.filter(x => x.t !== G.user).length; } }
      for (const p of [...allPlayers(), ...G.fa]) for (const e of p.gev || []) C[e.k] = (C[e.k] || 0) + 1; }
    const per = k => (C[k] || 0) / (seasons + 2);
    ok('E6', per('bo') >= 2 && per('bo') <= 16 && per('y3') >= .3 && per('y3') <= 6 && pairs / seasons >= 5, `시즌당 브레이크아웃 ${per('bo').toFixed(1)} · 3년차 도약 ${per('y3').toFixed(1)} · 슬럼프 ${per('sl').toFixed(2)} · AI 멘토링 ${(pairs / seasons).toFixed(1)}쌍`);
    { const p = allPlayers().find(q => (q.gev || []).some(e => e.k !== 'mt')); UI.page = 'staff'; UI.tab = UI.tab || {}; UI.tab.staff = 'train'; render(); const html = String(typeof document.body.innerText === "string" ? document.body.innerText : document.body.innerHTML), card = p ? gevCard(p) : '';
      const leak = /OVR \d|잠재 \d|\+\d\.\d|\d+%/.test(card) || /\+1\.2|\+0\.8|\+0\.4/.test(html);
      ok('E7', html.includes('멘토링') && !!card && !leak, `훈련 계획 화면 멘토링 카드 · 선수 카드 성장 기록(${p ? p.name : '-'}) · 수치 노출 없음`); }
    // E8 잠재력 돌파(engine.js cbEvt, 합치기 2026-12-12): 판정은 해시만(주 난수 불변) · 잠재 +2~4 · 기록 남김
    { previewLeague(11, 'real'); startGame(5, 11); G.easy = true; const all = Object.values(G.teams).flat(), s0 = RNG.s; let n = 0; for (const p of all) if (cbEvt(p)) n++;
      const same = RNG.s === s0, orig = cbEvt, p = Object.assign(makeFiller(0, 80), { age: 25, peak: 82, draftYear: G.year - 4, avail: 1, mpg: 30, flag: [] });
      const oP = gevPot; cbEvt = () => ({ k: 'cb', v: 3 }); gevPot = () => 0; grow(p); cbEvt = orig; gevPot = oP;   /* 잠재력 이동(E11)은 따로 본다 */
      ok('E8', same && p.peak >= 85 - 1e-9 && p.peak <= 85.3 && (p.gev || []).some(e => e.k === 'cb'), `전 선수 ${all.length}명 판정(돌파 ${n}건) 후 주 난수 불변 ${same} · 잠재 82 → ${p.peak.toFixed(1)}`); }
    // E9 연간 순증가 상한 +8(§55)은 성장 이벤트까지 포함한 값
    { const orig = gevStep; let cap = true; for (let i = 0; i < 20; i++) { const p = Object.assign(makeFiller(0, 70), { age: 21, peak: 95, draftYear: G.year - 3, avail: 1, mpg: 24, flag: [] }); gevStep = () => 20; const o0 = p.ovr; grow(p); gevStep = orig; if (p.ovr - o0 > 8 + 1e-9) cap = false; }
      ok('E9', cap, `이벤트 +20을 붙여도 한 해 순증가 ≤ +8: ${cap}`); }
    // E10 30세 전후 반등(2026-12-13): 늦게 꽃피기 +3~5(28~33세, 성실성 B+ 이상) · 3점 장착(윙·빅맨, 3점 능력치 +8~12, 3점 시도 비중↑, OVR은 식만큼) · 주 난수 불변
    { const hv = (k, id) => hrand('gev', k, hsalt(), id, G.year);
      const id1 = findId(i => hrand('trait', i, 'work') >= .85 && hv('lb', i) < LB_P_S && hrand('gev', 'bo', i, G.year, 0) >= .7);
      const p1 = Object.assign(makeFiller(0, 76), { id: id1, age: 30, peak: 76, draftYear: G.year - 9, avail: 1, mpg: 28, flag: [] }); const a1 = gevStep(p1, 0);
      const id2 = findId(i => hrand('trait', i, 'work') >= .5 && hrand('trait', i, 'work') < .6 && hv('r3', i) < R3_P);
      const p2 = Object.assign(makeFiller(0, 74), { id: id2, gpos: 'C', age: 30, peak: 74, draftYear: G.year - 8, avail: 1, mpg: 26, flag: [] }); rtSync(p2);
      p2.at[RT_IX.three] = 50; p2.at[RT_IX.ft] = 75; p2.tn[RT_TX.three] = .08; p2.ovr = rtF(p2.at, rtGrp(p2)) + (p2.ir || 0); const t0 = p2.at[RT_IX.three], s3 = p2.tn[RT_TX.three], r0 = RNG.s, a2 = gevStep(p2, 0), same = RNG.s === r0, dt = p2.at[RT_IX.three] - t0;
      const p3 = Object.assign(makeFiller(0, 74), { id: id2, gpos: 'PG', age: 30, peak: 74, draftYear: G.year - 8, avail: 1, mpg: 26, flag: [] }); rtSync(p3); p3.tn[RT_TX.three] = .08; p3.at[RT_IX.three] = 50; const a3 = gevStep(p3, 0);
      ok('E10', a1 >= 3 && a1 <= 5 && gevHas(p1, 'lb') && dt >= 8 && dt <= 12 && p2.tn[RT_TX.three] >= s3 * 1.5 && Math.abs(a2 - RT_W[rtGrp(p2)].w[RT_IX.three] * dt) < 1e-9 && gevHas(p2, 'r3') && a3 === 0 && same,
        `늦게 꽃피기 +${a1.toFixed(2)} · 3점 장착 3점 +${dt.toFixed(1)}, 시도 비중 ${s3} → ${p2.tn[RT_TX.three]}, OVR +${a2.toFixed(2)} · 가드는 대상 아님 ${a3} · 주 난수 그대로 ${same}`); }
    // E11 잠재력 이동(2026-12-13): 26세 이하만 · 리그 평균 ≈ POT_C(−0.1, 500명 해시 표본) · 구단 관측 천장(tc)도 같이 · 27세+ 0 · 주 난수 불변 (잠재는 OVR 아래로도 내려갈 수 있다 — 막지 않음)
    { const r0 = RNG.s; let sum = 0, n = 0, tcOk = true; for (let i = 1; i <= 500; i++) { const p = mk(30000 + i, { age: 19 + i % 8, ovr: 68, peak: 80, tc: 79, mpg: i % 37, avail: i % 15 ? 1 : .3 }); const d = gevPot(p); sum += d; n++; if (Math.abs((p.tc - 79) - d) > 1e-9) tcOk = false; }
      const old = mk(39999, { age: 27, peak: 80, tc: 79 }), z = gevPot(old), m = sum / n, same = RNG.s === r0;
      ok('E11', POT_C === -.1 && Math.abs(m - POT_C) < .35 && tcOk && z === 0 && old.peak === 80 && same, `평균 이동 ${m.toFixed(2)} (500명) · tc 같이 움직임 ${tcOk} · 27세 ${z} · 주 난수 그대로 ${same}`); }
    // E12 31~35세 급락: 확률표 31세 2% → 35세 6% · 급락 −4~−7 · 나머지 보정으로 평균 변화 ≈ 0(2,000명 해시 표본) · 30세는 해당 없음
    { let sum = 0, cl = 0, bad = 0; const N = 2000; for (let i = 1; i <= N; i++) { const p = mk(40000 + i, { age: 33, ovr: 75, peak: 75, draftYear: G.year - 12, mpg: 26, avail: .3 }); const a = gevStep(p, 0); sum += a; if (gevHas(p, 'cl')) { cl++; if (a > -3.9 || a < -7.1) bad++; } }
      const p30 = mk(49999, { age: 30, ovr: 75, peak: 75, draftYear: G.year - 9, avail: .3 }), a30 = gevStep(p30, 0);
      ok('E12', CL_P[0] === .02 && CL_P[4] === .06 && Math.abs(sum / N) < .12 && cl / N > .02 && cl / N < .06 && !bad && !gevHas(p30, 'cl'), `33세 급락 ${cl}/${N} · 평균 변화 ${(sum / N).toFixed(3)} · 크기 벗어남 ${bad} · 30세 ${a30.toFixed(2)}`); }
    // E13 역할 확대: 지난 시즌 15점+ 떠난 팀에서 후보 1명 공개 사용률 상한 ↑(+1.2~3.5%p, 최대 34%) · 떠난 득점 없으면 그대로 · 기록 남김
    { const keep = JSON.stringify(G.teams[3].map(p => [p.id, p.usgVis])), T = G.teams[3], gone = { id: 98765 }, y0 = G.year;
      const top = T.filter(p => p.age <= 33 && p.usgVis < RC_MAXU && p.ovr >= 70 && !(p.draftYear === y0 && p.pick)).sort((a, b) => (b.est + 50 * b.usgVis) - (a.est + 50 * a.usgVis))[0]; let hit = null;
      for (let y = 1; y < 60 && !hit; y++) { G.year = y0 + y; if (hrand('gev', 'rc', hsalt(), top.id, G.year) < RC_P && !(top.draftYear === G.year - 1 && top.pick)) hit = G.year; }
      const S = {}; S[3] = { 98765: 24 }; for (const p of T) S[3][p.id] = 10; G.roleSnap = { y: hit - 1, S }; G.year = hit;
      const u0 = Object.fromEntries(T.map(p => [p.id, p.usgVis])), n = gevRole(), up = T.filter(p => p.usgVis > u0[p.id]);
      const dU = up.map(p => p.usgVis - u0[p.id]);
      G.roleSnap = { y: hit - 1, S: { 3: Object.fromEntries(T.map(p => [p.id, 10])) } }; const v1 = Object.fromEntries(T.map(p => [p.id, p.usgVis])); const n2 = gevRole(), same = T.every(p => p.usgVis === v1[p.id]);
      G.year = y0; for (const [id, u] of JSON.parse(keep)) { const p = T.find(q => q.id === id); if (p) p.usgVis = u; }
      ok('E13', n >= 1 && up.length === 1 && dU.every(d => d >= .012 - 1e-9 && d <= .055) && up.every(p => p.usgVis <= .34 && gevHas(p, 'rc')) && n2 === 0 && same, `떠난 득점 24점 → ${up.map(p => p.name + ' +' + (dU[0] * 100).toFixed(1) + '%p').join(', ')} · 떠난 득점 없으면 ${n2}명`); }
    // E14 계약 마지막 해 효과: 남은 계약 1년(또는 다음 해가 선수 옵션) → +1(TS +0.6%p·사용률 ×1.02), 만료/FA 뒤 다년 계약 첫해 → −1(TS −0.4%p), 투웨이·21세 이하·연장 계약 맺은 선수·다음 해 팀 옵션 0
    { const p = mk(50001, { age: 27, years: 1 }), q = mk(50002, { age: 28, years: 3, yEnd: 1, yEndY: G.year - 1 }), r = mk(50003, { age: 28, years: 3, yEnd: 3, yEndY: G.year - 1 }), w = mk(50004, { age: 27, years: 1, tw: true });
      G.teams[5].push(q, r); gevRole(); G.teams[5].splice(G.teams[5].indexOf(q), 2);
      ok('E14', gevCY(p) === 1 && gevCY(q) === -1 && gevCY(r) === 0 && gevCY(w) === 0 && gevCY(mk(50005, { age: 21, years: 1 })) === 0 && gevCY(mk(50006, { age: 27, years: 2, opt: [[G.year + 1, 'PO']] })) === 1 && gevCY(mk(50007, { age: 27, years: 2, opt: [[G.year + 1, 'TO']] })) === 0 && gevCY(mk(50008, { age: 27, years: 1, ext: { sal: 20, years: 3 } })) === 0 && CY_TS === .006 && CY_POST === -.004, `마지막 해 ${gevCY(p)} · 새 계약 첫해 ${gevCY(q)} · 계약 중 ${gevCY(r)} · 투웨이 ${gevCY(w)}`); }
    // E15 시즌 중 부진·부진 탈출 소식: 7일마다 · 최근 10경기 종합 80% 이하+득점 4점+ 낮으면 부진, 90%+로 돌아오면 탈출 · OVR 그대로
    { const t = me(), p = G.teams[t].slice().sort((a, b) => b.est - a.est)[0], o0 = p.ovr, n0 = G.news.length, ph = G.phase, S0 = G.S; G.phase = 'reg'; G.S = { day: 14 };
      p.ss = { g: 30, pts: 20 * 20 + 8 * 10, reb: 30 * 5, ast: 30 * 4, f10: Array.from({ length: 10 }, () => [8, 4, 3]) }; gevForm(G.S); const c1 = !!p.ss.fm;
      p.ss = Object.assign(p.ss, { f10: Array.from({ length: 10 }, () => [21, 5, 4]) }); p.ss.pts = 20 * 20 + 21 * 10; G.S.day = 35; gevForm(G.S); const c2 = !p.ss.fm;
      const L = G.news.slice(n0).map(x => x.txt); G.phase = ph; G.S = S0; p.ss = null;
      ok('E15', c1 && c2 && L.some(x => x.includes('부진 —')) && L.some(x => x.includes('부진 탈출')) && p.ovr === o0, L.join(' / ')); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
