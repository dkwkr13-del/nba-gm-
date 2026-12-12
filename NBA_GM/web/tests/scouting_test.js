// 스카우트 전문분야·성향·보고서 테스트: N09 평가 불일치·N10 정보 노후화·N12 예측 실패·리롤 방지·저장·화면
// 실행: node NBA_GM/web/tests/scouting_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false;
    const rms = a => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / Math.max(1, a.length)), mean = a => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);
    // S1 특성·옛 세이브 이식 결정성
    { const c = G.scouts[0], keep = JSON.stringify([c.spec, c.bias, c.eye, c.proj]); const all = G.scouts.concat(G.scoutPool).every(x => x.spec && x.bias && x.eye && x.proj && x.exp);
      delete c.spec; delete c.bias; delete c.eye; delete c.proj; ensureScoutTraits();
      ok('S1', all && JSON.stringify([c.spec, c.bias, c.eye, c.proj]) === keep, `스카우트·후보 전원 전문분야·강점·성향·경력 보유, 옛 세이브 이식 시 같은 값 (${SPEC_KO[c.spec]}/${BIAS_KO[c.bias]})`); }
    // 큰 표본: 가상 클래스 3개 + 시험용 스카우트
    const big = makeClass(0).concat(makeClass(0), makeClass(0)); for (const p of big) { p.z1 = 0; p.z2 = 0; p.z3 = 0; } G.sobs = {};
    let sid = 900000; const mk = (o) => scoutTraits(Object.assign({ id: ++sid, name: 'T', grade: 3, sal: 1, years: 2, reg: null, exp: {} }, o));
    // S3 전문분야: 전문 포지션 후보를 더 정확히 본다 (같은 스카우트, 모든 지역 파견 관찰로 비교)
    { const cs = [...Array(20)].map(() => mk({ spec: 'B', bias: 'none', eye: 3, proj: 3 })); for (const p of big) G.sobs[p.id] = Object.fromEntries(cs.map(c => [c.id, 2]));
      const e = g => rms(big.filter(p => (posGrp(p) === 'B') === g).flatMap(p => cs.map(c => (scoutView(c, p, .85).est - p.ovr) / p.sig))); const a = e(true), bb = e(false);   // 후보별 기본 불확실성(나이·해외)으로 정규화
      ok('S3', a < bb * .9, `빅맨 전문 스카우트 20명의 현재 기량 오차(기본 불확실성 대비): 빅맨 ${a.toFixed(3)} vs 비전문 ${bb.toFixed(3)}`); }
    // S4 성향: 계통 오차 — 관찰을 늘려도 남는다 (낙관파는 어린 후보 상한을 높게, 완성도파는 낮게)
    { const u = mk({ spec: 'G', bias: 'upside', eye: 3, proj: 3 }), q = mk({ spec: 'G', bias: 'polish', eye: 3, proj: 3 }); const y = big.filter(p => p.age <= 19);
      for (const p of y) G.sobs[p.id] = { [u.id]: 6, [q.id]: 6 };
      const mu = mean(y.map(p => scoutView(u, p, .6).ceil - p.tc)), mq = mean(y.map(p => scoutView(q, p, .6).ceil - p.tc));
      ok('S4', mu - mq > 3, `19세 이하 상한 평균 편차: 낙관파 ${mu >= 0 ? '+' : ''}${mu.toFixed(2)} / 완성도파 ${mq >= 0 ? '+' : ''}${mq.toFixed(2)} (파견 6회·시즌 말에도 유지)`); }
    G.sobs = {}; refreshScoutEst();
    // S2 N09: 같은 지역 두 스카우트가 같은 후보를 다르게 평가하고, 이유(관찰·전문·성향)가 표시된다
    { const reg = '대학'; G.scouts.forEach(c => c.reg = reg); refreshScoutEst(); const L = G.scout.filter(p => regOf(p) === reg), sp = L.map(p => [p, repSplit(p)]).filter(x => x[1]);
      const [p, s] = sp[0] || [], html = p ? prospectModal(p.id) : '', R2 = p ? curReports(p) : [];
      ok('S2', sp.length >= 1 && sp.length < L.length * .4 && R2.length >= 2 && new Set(R2.map(r => r.est)).size === R2.length && html.includes('평가 엇갈림') && html.includes('근거') && R2.every(r => html.includes(r.nm)),
        `대학 후보 ${L.length}명 중 엇갈림 ${sp.length}명 — 예: ${s ? s.txt.slice(0, 120) : '-'}`); }
    // S6 리롤 방지·주 난수열 불변: 재배치 후 원위치 → 같은 평가
    { const p = G.scout[0], a = [p.est, p.estCeil], r0 = RNG.s; const c = G.scouts[0], o = c.reg; assignScout(c.id, '유럽'); assignScout(c.id, o); refreshScoutEst();
      ok('S6', Math.abs(p.est - a[0]) < 1e-9 && Math.abs(p.estCeil - a[1]) < 1e-9 && RNG.s === r0, '재배치 후 원위치 시 평가 동일, 주 난수열 불변'); }
    // S5 N10 추가 관찰: 새 보고서 생성, 이전 보고서 보존, 시즌 3회 한도·동시 파견 금지
    { G.scouts.forEach((c, i) => c.reg = REGIONS[i % 4]); refreshScoutEst(); const c = G.scouts[0], p = G.scout.find(x => regOf(x) === c.reg);
      const n0 = (G.sreps[p.id] || []).filter(r => r.sid === c.id).length, r1 = requestObs(c.id, p.id), r2 = requestObs(c.id, G.scout[5].id);
      for (let i = 0; i < 8; i++) stepOne(); const mine = (G.sreps[p.id] || []).filter(r => r.sid === c.id), msg = G.inbox.find(m => m.title.includes('추가 관찰 보고') && m.title.includes(p.name));
      c.trips = TRIP_MAX - 1; const r3 = requestObs(c.id, p.id); G.sreq = G.sreq.filter(q => q.sid !== c.id); const r4 = requestObs(c.id, p.id);
      ok('S5', r1.ok && !r2.ok && mine.length === n0 + 1 && mine[mine.length - 1].n > mine[mine.length - 2].n && msg && /관찰: .*기준/.test(msg.body) && /의견:/.test(msg.body) && r3.ok && !r4.ok,
        `보고서 ${n0}→${mine.length}건 (관찰 ${mine[mine.length - 2].n}→${mine[mine.length - 1].n}경기, 이전 보고 보존), 동시 파견 거절, 시즌 ${TRIP_MAX}회 초과 거절(${r4.msg})`); }
    // S7 N12: 최고 등급 스카우트를 모든 지역에 붙이고 시즌 말까지 관찰해도 실제 성장 결과는 틀릴 수 있다
    { const keep = G.scouts.map(c => Object.assign({}, c)); G.scouts.forEach((c, i) => { c.grade = 5; c.eye = 5; c.proj = 5; c.bias = 'none'; c.reg = REGIONS[i % 4]; });
      while (G.scouts.length < 4) G.scouts.push(scoutTraits(Object.assign(newScout(5), { reg: REGIONS[G.scouts.length], bias: 'none', eye: 5, proj: 5 })));
      refineScout(G.scout, .6); const top = G.scout.slice().sort((a, b) => b.estCeil - a.estCeil).slice(0, 20), miss = top.filter(p => p.estCeil - p.peak >= 6);
      ok('S7', miss.length >= 1, `우리 상한 상위 20명 중 실제 정점이 6 이상 낮은 선수 ${miss.length}명 (부상·정체 등 관측 불가 요인)`);
      G.scouts = keep.slice(0, 3).map((c, i) => Object.assign(G.scouts[i], c)); refineScout(G.scout, .85); }
    // S8 담당 경력: 시즌마다 +1, 지역을 옮겨도 이전 경력 유지
    { const c = G.scouts[1], r0 = c.reg, e0 = (c.exp[r0] || 0); scoutSeason(); const e1 = c.exp[r0]; assignScout(c.id, REGIONS.find(r => r !== r0)); scoutSeason();
      ok('S8', e1 === e0 + 1 && c.exp[r0] === e1 && c.exp[c.reg] >= 1 && c.trips === 0, `${r0} 경력 ${e0}→${e1}년, 지역 이동 후에도 유지 (${expTxt(c)})`); }
    // S11 저장 왕복
    { const s = JSON.stringify(G), G0 = G; G = JSON.parse(s); const p = G.scout[0], n = curReports(p).length, a = p.est; refreshScoutEst(); const same = Math.abs(G.scout[0].est - a) < 1e-9; G = G0;
      ok('S11', same, `저장 왕복 후 보고서·평가 동일 (보고서 ${n}건)`); }
    // S10 화면: 성향은 말로만, 내부 수치(실제 OVR·성향 크기·강점 점수) 비노출
    { const p = G.scout.find(x => curReports(x).length), h = prospectModal(p.id) + pageScout(), t = scoutTeam();
      ok('S10', /보고서|관찰/.test(h) && /성향 /.test(t) && /전문 /.test(t) && !/\b(eye|proj|bias|z1)\b|\.tc\b|실제 OVR|정점/.test(h + t) && !h.includes(`>${Math.round(p.ovr)}±`),
        '후보 보고서·스카우트 카드: 관찰 근거·의견·범위만 표시, 성향은 말로만'); }
    // S9 드래프트 후: 보고서 정리, 우리 지명 선수에 지명 당시 평가 보존
    { let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne(); while (G.draft.i < 60) { if (G.draft.seq[G.draft.i] === me()) draftUserPick(draftRecommend().id); else aiPickAt(G.draft.i); }
      const mine = G.draft.log.filter(x => x.t === me()).map(x => x.id); draftFinish(); const ps = mine.map(findPlayer).filter(Boolean);
      ok('S9', Object.keys(G.sreps).length === 0 && ps.length && ps.every(p => p.draftRep && p.draftRep.d) && playerModal(ps[0].id).includes('지명 당시 우리 평가'), `우리 신인 ${ps.length}명 지명 당시 평가 보존, 보고서 원장 정리`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
