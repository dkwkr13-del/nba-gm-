// 전술 차별화·감독 면접 테스트 (tactics.js)
// 실행: node NBA_GM/web/tests/tactics_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; const u = me(); let n = 0;
    while (G.phase !== 'reg' && n++ < 400) stepOne();
    const snapReg = JSON.stringify(G), rsReg = RNG.s; const freshReg = () => { G = JSON.parse(snapReg); RNG.s = rsReg; G.easy = true; UI.modal = null; };
    const season = setup => { freshReg(); if (setup) setup(); let k = 0; while (G.phase === 'reg' && G.S.day < 82 && k++ < 900) stepOne(); return G.S.rec[u].slice(); };
    // T1 적합도는 리그 대비: 전술마다 맞는 팀·안 맞는 팀이 있고, AI 감독 선택이 여러 전술로 갈린다
    { freshReg(); const Cs = [...Array(30).keys()].map(t => tacComp(tacRotOf(null, t)));
      const spread = [...Object.keys(TAC_OFF).map(s => Cs.map(C => tacFitOff(C, s))), ...Object.keys(TAC_DEF).map(s => Cs.map(C => tacFitDef(C, s)))].every(v => Math.max(...v) > .3 && Math.min(...v) < -.3);
      const offs = new Set([...Array(30).keys()].map(t => tacOf(t).off)), defs = new Set([...Array(30).keys()].map(t => tacOf(t).def));
      ok('T1', spread && offs.size >= 4 && defs.size >= 3, `전술 11종 모두 리그 안에 맞는 팀(>+.3)·안 맞는 팀(<−.3) ${spread} · AI 선택 공격 ${offs.size}종·수비 ${defs.size}종`); }
    // T2 전술만 바꾸면 성적이 실제로 달라진다 — 시즌 한 번은 표본 잡음이 커서(시드별 최고-최저 차이 −5~+14승) 시드 1~12 평균으로 본다(아래 별도 페이지에서 실행)
    out.push(['T2-placeholder', true, '']);
    // T3 템포: 빠르게 > 느리게(우리 경기 평균 득점, 이 세이브 기록) · 경기 한 판의 주 난수 호출 수는 전술과 무관
    { const ppg = () => { const L = Object.values(G.tac.log); const g = L.reduce((a, z) => a + z.g, 0); return L.reduce((a, z) => a + z.pf, 0) / g; };
      season(() => { tacSetMode('gm'); tacSet('pace', 'fast'); }); const f = ppg(); season(() => { tacSetMode('gm'); tacSet('pace', 'slow'); }); const s = ppg();
      freshReg(); const op = (u + 1) % 30, r0 = RNG.s; tacSetMode('gm'); tacSet('off', 'iso'); tacSet('pace', 'fast'); playGame(G.S, u, op); const r1 = RNG.s; RNG.s = r0; tacSet('off', 'motion'); tacSet('pace', 'slow'); playGame(G.S, u, op); const r2 = RNG.s;
      ok('T3', f - s >= 3 && r1 === r2, `평균 득점 빠르게 ${f.toFixed(1)} · 느리게 ${s.toFixed(1)} · 난수열 같은 위치 ${r1 === r2}`); }
    // T4 기록 분배: 아이솔레이션은 최다 득점자 비중↑, 모션은 분산·어시스트↑ (같은 난수로 박스 비교)
    { freshReg(); tacSetMode('gm'); const share = (off) => { tacSet('off', off); let top = 0, tot = 0, ast = 0; const rs0 = RNG.s; RNG.s = 12345;
        for (let i = 0; i < 60; i++) { const L = boxFor(G.S, u, 110); const pts = L.map(z => z.pts); top += Math.max(...pts); tot += pts.reduce((a, c) => a + c, 0); ast += L.reduce((a, z) => a + z.ast, 0); } RNG.s = rs0; return [top / tot, ast / 60]; };
      for (const p of G.teams[u]) p.ss = null; const iso = share('iso'), mo = share('motion');
      ok('T4', iso[0] > mo[0] + .01 && mo[1] > iso[1], `최다 득점자 비중 아이솔레이션 ${(iso[0] * 100).toFixed(1)}% · 모션 ${(mo[0] * 100).toFixed(1)}% / 팀 어시스트 ${iso[1].toFixed(1)} · ${mo[1].toFixed(1)}`); }
    // T5 접전: 3점 차 이내 비율이 현실 범위(12~30%) · 같은 경기 재현 동일 · 클로저·클러치 감독이 접전 승률에 반영
    { freshReg(); let k = 0; while (G.phase === 'reg' && G.S.day < 82 && k++ < 900) stepOne(); const C = G.S.close, cw = Object.values(C).reduce((a, z) => a + z[0], 0), sh = cw / 1230;
      freshReg(); const S = G.S, H = tacTeam(S, 0), A = tacTeam(S, 1), g0 = S.gn; const a1 = tacClutch(S, 0, 1, 100, 99, { H, A }); S.gn = g0; const a2 = tacClutch(S, 0, 1, 100, 99, { H, A });
      const hiC = Object.assign({}, H, { sk: { clu: 1 }, C: Object.assign({}, H.C, { clo: { ovr: 92 } }) }), loC = Object.assign({}, A, { sk: { clu: 0 }, C: Object.assign({}, A.C, { clo: null }) });
      let wins = 0; for (let i = 0; i < 200; i++) { const r = tacClutch(S, 0, 1, 99, 100, { H: hiC, A: loC }); if (r[0] > r[1]) wins++; }
      ok('T5', sh >= .12 && sh <= .3 && JSON.stringify(a1) === JSON.stringify(a2) && wins >= 120, `접전 비율 ${(sh * 100).toFixed(1)}% · 재현 동일 · 클러치 우위 팀 접전 ${wins}/200승`); }
    // T6 플레이오프: 로테이션 8명 안팎(합 240)·시리즈 진 팀 조정·종료 후 해제
    { freshReg(); const S = G.S, base = strength(S, u); S.poOn = true; const po = strength(S, u); S.poOn = false; tacSeriesStart(S); tacSeriesGame(S, 1, u); const adj = S.poAdj[u];
      let k = 0; while (G.phase !== 'draft' && k++ < 900) stepOne();
      ok('T6', PO_GMPG.reduce((a, c) => a + c, 0) === 240 && PO_GMPG.filter(m => m >= 10).length === 8 && po !== base && adj > 0 && !G.S.poOn && G.po.champ != null, `PO 가중 합 240 · 8명 · 우리 전력 지표 정규 ${base.toFixed(2)} → PO ${po.toFixed(2)} · 진 팀 조정 보너스 ${adj > 0} · 종료 후 해제 ${!G.S.poOn}`); }
    // T7 권한: 위임 중에는 직접 지정 불가 · 직접 지정·위임 전환 · 새 전술 적응 10경기(오프시즌 변경은 캠프에서 적응)
    { freshReg(); const r0 = tacSet('off', 'iso'), m = tacSetMode('gm'), r1 = tacSet('off', ob1 = Object.keys(TAC_OFF).find(s => s !== tacOf(u).off)), a0 = tacAdapt(u, 'off');
      for (let i = 0; i < 10; i++) stepOne(); const a1 = tacAdapt(u, 'off'); const m2 = tacSetMode('coach'), back = tacOf(u).off === coachChoice(u).off;
      ok('T7', !r0.ok && m.ok && r1.ok && a0 < .5 && a1 === 1 && m2.ok && back, `위임 중 지정 거부 · GM 지정 "${r1.msg}" · 적응 ${a0.toFixed(1)} → 10경기 뒤 ${a1} · 위임 복귀 → 감독 선택 ${TAC_OFF[tacOf(u).off]}`); }
    var ob1;
    // 오프시즌 상태(드래프트)로: 면접·협상
    freshReg(); while (G.phase !== 'draft' && n++ < 2000) stepOne(); const snapD = JSON.stringify(G), rsD = RNG.s; const freshD = () => { G = JSON.parse(snapD); RNG.s = rsD; G.easy = true; UI.modal = null; };
    // T8 면접: 6개 항목(철학·주력 전술·로스터 진단·기용·평판 조회·조건), 시즌당 3명, 숨은 값 비노출 · 진단 정확도는 감독 역량을 따른다
    { freshD(); const L = ensureStaff().fa.filter(x => x.role === 'hc'); const iv = L.slice(0, 4).map(x => hcInterview(x.id)), a = iv[0].iv.a, txt = a.map(z => z.join(' ')).join(' ');
      const x0 = L[0], leak = [x0.q, x0.pub].some(v => txt.includes(v.toFixed(2)) || txt.includes(String(Math.round(v * 100)) + '%')) || /\b0\.\d{2,}/.test(txt);
      const C = tacComp(tacRotOf(null, u)), truth = Object.keys(TAC_OFF).sort((p, q) => tacFitOff(C, q) - tacFitOff(C, p))[0]; let hit = [0, 0];
      for (let i = 0; i < 80; i++) for (const [j, q] of [[0, .95], [1, .1]]) { const fx = { id: 'TST' + i + '_' + j, q }; const pick = Object.keys(TAC_OFF).map(s => ({ s, v: tacFitView(fx, u, 'off', s, C) })).sort((p, r) => r.v - p.v)[0].s; if (pick === truth) hit[j]++; }
      ok('T8', iv.slice(0, 3).every(r => r.ok) && !iv[3].ok && a.length === 6 && a.map(z => z[0]).join() === '철학,주력 전술,우리 로스터 진단,기용 성향,전 소속 관계자 평판 조회,조건' && !leak && hit[0] > hit[1] + 15, `3명 면접 · 4번째 "${iv[3].msg}" · 숨은 값 노출 ${leak} · 로스터 진단 정확 역량 높음 ${hit[0]}/80 · 낮음 ${hit[1]}/80`); }
    // T9 협상: 면접 전 불가 · 낮은 제안은 말로 거절(하한 수치 없음) · 3번 실패 시 결렬 · 수락하면 조건(연봉·기간·권한)대로 선임
    { freshD(); const L = ensureStaff().fa.filter(x => x.role === 'hc'), c = L[1], k = price(G.year), pre = hcOffer(c.id, 99, 3, true); hcInterview(c.id); const dm = hcDemand(c);
      const r = [1, 2, 3].map(() => hcOffer(c.id, dm.sal * k * .3, dm.yrs, dm.auto)), words = r.slice(0, 2).every(z => !z.ok && /"/.test(z.msg) && !/\$\d/.test(z.msg)), ended = r[2].end && c.decl === G.year;
      const d = L[2]; hcInterview(d.id); const dd = hcDemand(d), ok2 = hcOffer(d.id, dd.sal * k * 1.02, dd.yrs, true), hc = stfOf(u, 'hc');
      ok('T9', !pre.ok && /면접/.test(pre.msg) && words && ended && ok2.ok && hc.id === d.id && hc.auto && hc.yrs === dd.yrs && Math.abs(hc.sal - dd.sal * 1.02) < .02, `면접 전 "${pre.msg}" · 낮은 제안 "${r[0].msg}" · 3번째 결렬 ${ended} · 수락 "${ok2.msg}"`); }
    // T10 전술 권한 보장: 보장받은 감독이 오면 위임으로 전환, 직접 지정하면 약속 위반(관계·입지)
    { freshD(); tacSetMode('gm'); const L = ensureStaff().fa.filter(x => x.role === 'hc'), d = L[0]; hcInterview(d.id); const dd = hcDemand(d), k = price(G.year); hcOffer(d.id, dd.sal * k * 1.05, dd.yrs, true);
      const mode = G.tac.mode, tr0 = cPerson(d).trust, hs0 = hsOf(u), r = tacSetMode('gm'), tr1 = cPerson(d).trust, hs1 = hsOf(u), mem = G.mem.some(m => m.who === 'CO' + d.id && /전술 권한/.test(m.text));
      ok('T10', mode === 'coach' && /약속/.test(r.msg) && tr1 <= tr0 - 3 && hs1 > hs0 && mem, `선임 후 ${mode} · 직접 지정 "${r.msg}" · 관계 기억 ${mem} · 입지 흔들림 ${hs1 > hs0}`); }
    // T11 화면: 전술·권한 탭(권한 명시·감독 의견·숙련/진단은 말로) · select로 지정 · 면접 모달 → 제안
    { freshReg(); UI.started = true; go('staff', 'tac'); const txt = document.querySelector('.main').textContent;
      const auth = /공격·수비 전술·템포/.test(txt) && /감독에게 위임/.test(txt) && /선발·로테이션·출전 시간/.test(txt), words = /감독 진단/.test(txt) && /(주력 전술|익숙한 편|낯선 전술|자기 시스템|써 본 전술)/.test(txt), nums = /\b0\.\d{2}\b/.test(txt);
      document.querySelector('[data-a=tacmode][data-v=gm]').click(); const sel = document.querySelector('select[data-a=tacsel][data-v=off]'); const tgt = [...sel.options].map(o => o.value).find(v => v !== tacOf(u).off); sel.value = tgt; sel.dispatchEvent(new Event('change', { bubbles: true }));
      const set = tacOf(u).off === tgt;
      freshD(); UI.started = true; UI.stfRole = 'hc'; go('staff', 'crew'); document.querySelector('[data-a=hciv]:not([disabled])').click(); const mtxt = document.querySelector('#modal').textContent, mid = UI.modal && UI.modal.v;
      UI.modal.ext.sal = 99; document.querySelector('[data-a=hcgo]').click(); const lim = /상한/.test(UI.modal.msg || '');
      ok('T11', auth && words && !nums && set && /감독 면접/.test(mtxt) && /우리 로스터 진단/.test(mtxt) && !!mid && lim, `권한 명시 ${auth} · 말로 표시 ${words} · 소수 노출 ${nums} · select 지정 ${set} · 면접 모달 ${/감독 면접/.test(mtxt)} · 상한 초과 제안 거부 ${lim}`); }
    // T12 저장 왕복: 전술 상태·면접 기록 보존, 구조 검증 통과
    { freshD(); tacSetMode('gm'); tacSet('def', 'drop'); const L = ensureStaff().fa.filter(x => x.role === 'hc'); hcInterview(L[0].id); const g2 = JSON.parse(JSON.stringify(G)), v = validateSave(g2);
      ok('T12', !v.length && g2.tac.mode === 'gm' && g2.tac.set.def === 'drop' && g2.staff.iv.done[L[0].id], `검증 오류 ${v.length} · 모드 ${g2.tac.mode} · 수비 ${g2.tac.set.def} · 면접 기록 보존`); }
    return out;
  });
  { const idx = R.findIndex(r => r[0] === 'T2-placeholder'); const diffs = [];
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {   /* 부상 결장 실제 수준화(2026-12-12) 뒤 한 시즌 잡음이 커져 6→12시드 */ const pg2 = await b.newPage(); pg2.on('pageerror', e => errs.push(e.message)); await pg2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
      diffs.push(await pg2.evaluate(seed => { localStorage.clear(); previewLeague(seed, 'real'); startGame(4, seed); G.easy = true; const u = me(); let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
        const snap = JSON.stringify(G), rs = RNG.s, fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = true; UI.modal = null; };
        const season = setup => { fresh(); if (setup) setup(); let k = 0; while (G.phase === 'reg' && G.S.day < 82 && k++ < 900) stepOne(); return G.S.rec[u].slice(); };
        fresh(); const C = tacComp(tacRotOf(null, u)), ob = Object.keys(TAC_OFF).sort((a, c) => tacFitOff(C, c) - tacFitOff(C, a)), db = Object.keys(TAC_DEF).sort((a, c) => tacFitDef(C, c) - tacFitDef(C, a));
        const best = season(() => { tacSetMode('gm'); tacSet('off', ob[0]); tacSet('def', db[0]); }), worst = season(() => { tacSetMode('gm'); tacSet('off', ob[ob.length - 1]); tacSet('def', db[db.length - 1]); }); return best[0] - worst[0]; }, seed)); await pg2.close(); }
    const mean = diffs.reduce((a, x) => a + x, 0) / diffs.length; R[idx] = ['T2', mean >= 1.5 && diffs.filter(d => d > 0).length >= 7, `가장 맞는 전술 − 가장 안 맞는 전술 승수 차(시드 1~12): ${diffs.join(', ')} · 평균 ${mean.toFixed(1)}승`]; }
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
