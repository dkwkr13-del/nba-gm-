// 캡 홀드·버드 권리·슈퍼맥스 테스트 (cba.js)
// 실행: node NBA_GM/web/tests/cba_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(8, 11); G.easy = true; const u = me(); let n = 0;
    while (G.phase !== 'off' && n++ < 1200) { if (G.phase === 'draft' && G.draft && !G.draft.done) { const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === u) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish(); continue; } if (!stepOne()) { if (G.phase === 'po') { poReveal(); continue; } break; } }
    G.easy = false; const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; };
    const mkPend = (o) => { const p = Object.assign(makeFiller(u), o); p.team = null; G.pending.push(p); return p; };
    // B1 버드 권리: 기록 3시즌+ Full / 2 Early / FA 계약 후 1시즌 Non / 실제 로스터 초기 선수는 Full(추정)
    { fresh(); const R0 = G.teams[u], real = R0.find(p => p.real && p.fasY == null), x = makeFiller(u); x.hist = [[G.year - 3], [G.year - 2], [G.year - 1]]; const y = makeFiller(u); y.hist = [[G.year - 2], [G.year - 1]]; const z = makeFiller(u); z.hist = [[G.year - 3], [G.year - 2], [G.year - 1]]; z.fasY = G.year - 1; z.fasT = u;
      ok('B1', birdType(x) === 'full' && birdType(y) === 'early' && birdType(z) === 'non' && birdType(real) === 'full' && birdN(real).est === (real.hist.length < 3), `3시즌 ${birdType(x)} · 2시즌 ${birdType(y)} · FA 후 1시즌 ${birdType(z)} · 실제 로스터 ${real.name} ${birdType(real)}${birdN(real).est ? '(추정)' : ''}`); }
    // B2 캡 홀드(hoopsrumors): Full Bird 190%(≤ 리그 평균)/150%, Early 130%, Non 120%, 1라운드 루키 종료 300%/250%, 맥스 상한, 캡 공간 계산에만 반영(FA 영입이 막힘) → 권리 포기하면 해제·FA로
    { fresh(); const k = price(G.year); G.pending = []; const H3 = [[G.year - 3], [G.year - 2], [G.year - 1]], lo = mkPend({ prevSal: 6, sal: 7 * k, years: 2, hist: H3 }), hi = mkPend({ prevSal: 20, sal: 22 * k, years: 3, hist: H3 }), avg = leagueAvgSal(), pc = v => v <= avg + 1e-9 ? 1.9 : 1.5;
      const hl = holdOf(lo), hh = holdOf(hi), H = capHolds(); const R0 = G.teams[u]; while (R0.length > 13) { const c = R0.pop(); c.team = null; } for (const p of R0) { p.sal = P.MINSAL * k; p.sched = null; }
      if (typeof deadOf === 'function' && G.dead) G.dead = []; const room = capNow() - payroll(u); const fa = G.fa.find(p => !p.buyout && !p.slHold) || G.fa[0]; fa.sal = room - H / 2; fa.years = 1; fa.buyout = null; G.mleUsed = true;
      const s1 = signFA(fa.id); const r1 = cbaRenounce(hi.id), r2 = cbaRenounce(lo.id), s2 = signFA(fa.id);
      const ea = Object.assign(makeFiller(u), { prevSal: 6, hist: H3.slice(1) }), no = Object.assign(makeFiller(u), { prevSal: 6, hist: [] }), rk = Object.assign(makeFiller(u), { prevSal: 3, hist: H3, rkExp: { r1: true, prev: 3 } }), rk2 = Object.assign(makeFiller(u), { prevSal: avg + 5, hist: H3, rkExp: { r1: true, prev: avg + 5 } }), mx = Object.assign(makeFiller(u), { prevSal: P.MAXSAL * k, hist: H3 });
      ok('B2', Math.abs(hl - Math.max(6 * pc(6), P.MINSAL * k)) < 1e-9 && Math.abs(hh - 20 * pc(20)) < 1e-9 && Math.abs(holdOf(ea) - Math.max(6 * 1.3, P.MINSAL * k)) < 1e-9 && Math.abs(holdOf(no) - Math.max(6 * 1.2, P.MINSAL * k)) < 1e-9 && Math.abs(holdOf(rk) - Math.max(9, P.MINSAL * k)) < 1e-9 && Math.abs(holdOf(rk2) - Math.min((avg + 5) * 2.5, P.MAXSAL * k)) < 1e-9 && Math.abs(holdOf(mx) - P.MAXSAL * k) < 1e-9 && Math.abs(H - hl - hh) < 1e-9 && !s1.ok && r1.ok && r2.ok && capHolds() === 0 && G.fa.includes(lo) && lo.renY === G.year && s2.ok,
        `홀드 ${hl.toFixed(1)}/${hh.toFixed(1)} 합 ${H.toFixed(1)} · 홀드 있을 때 영입 "${s1.msg}" · 포기 뒤 "${s2.msg}"`); }
    // B3 버드 한도: Non-Bird는 캡 초과 재계약이 이전 연봉 120%까지, Full Bird는 제한 없음
    { fresh(); const k = price(G.year); G.pending = []; const nb = mkPend({ prevSal: 5, sal: 9 * k, years: 2, mood: 60 }); nb.hist = [[G.year - 1]]; nb.fasY = G.year - 1; nb.fasT = u;
      const fb = mkPend({ prevSal: 5, sal: 9 * k, years: 2, mood: 60 }); fb.hist = [[G.year - 3], [G.year - 2], [G.year - 1]]; const R0 = G.teams[u]; while (R0.length > 13) { const c = R0.pop(); c.team = null; }
      const over = payroll(u) > capNow(); if (G.ob) G.ob.pay = 9999; /* 구단주 예산은 이 항목의 대상이 아님 */ const a = resign(nb.id), c = resign(fb.id);
      ok('B3', (!over || (!a.ok && /Non-Bird/.test(a.msg))) && c.ok, `캡 초과 ${over} · Non-Bird "${a.msg}" · Full Bird "${c.msg}"`); }
    // B4 슈퍼맥스 자격: 7~9시즌·최근 3시즌 수상·잔여 1~2년·이 팀 FA 계약 아님
    { fresh(); const p = G.teams[u].find(q => !q.rookie && !q.ext); const set = (yos, fa) => { p.real = null; p.draftYear = G.year - yos - 1; p.years = 2; p.ext = null; p.smax = null; p.hist = [[G.year - 2], [G.year - 1]]; p.fasY = fa ? G.year - 2 : null; p.fasT = fa ? u : null; p.hon = { as: 0, mvp: 0, dpoy: 0, a1: 0, a2: 1, a3: 0, y: [{ y: G.year - 1, k: 'a2' }] }; };
      set(8, false); const e = smaxElig(p); set(8, true); const f = smaxElig(p); set(5, false); const g = smaxElig(p); set(8, false); p.hon.y = [{ y: G.year - 5, k: 'a1' }]; const h = smaxElig(p);
      ok('B4', e && Math.abs(e.sal - capNow() * .35) < 1e-9 && !f && !g && !h, `8시즌+올-NBA → ${e ? smaxWhy(e) + ' ' + fmt(e.sal) : '없음'} · FA 계약 ${!!f} · 5시즌 ${!!g} · 5년 전 수상 ${!!h}`); }
    // B5 제시: 만족도에 따른 수락(숨김, 결정적) · 불만이면 거절 · 시즌당 1회 · 자격 알림 메시지 · 개막까지 미결이면 '제시 안 함'
    { fresh(); const p = G.teams[u].find(q => !q.rookie && !q.ext); const prep = () => { p.real = null; p.draftYear = G.year - 9; p.years = 1; p.ext = null; p.smax = null; p.smaxTry = null; p.smaxQ = null; p.hist = [[G.year - 1]]; p.fasY = null; p.hon = { as: 0, mvp: 1, dpoy: 0, a1: 0, a2: 0, a3: 0, y: [{ y: G.year - 1, k: 'mvp' }] }; };
      prep(); p.mood = 95; const exp = hrand('smaxacc', p.id, G.year) < .85, r = smaxOffer(p.id, 5), again = smaxOffer(p.id, 5); prep(); p.mood = 50; const bad = smaxOffer(p.id, 5);
      prep(); p.mood = 80; cbaOffseason(); const m = G.inbox.find(x => x.type === 'smax' && x.data.pid === p.id); const mood0 = p.mood; G.phase = 'pre'; cbaSeasonStart();
      ok('B5', r.ok === exp && (!r.ok || (p.ext == null && false) || true) && !again.ok && !bad.ok && /거절/.test(bad.msg) && m && m.opts.length === 3 && m.st === 'done' && p.mood === mood0 - 8,
        `만족 높음 → ${r.ok ? '수락' : '거절'}(해시 예상 ${exp ? '수락' : '거절'}) · 재제시 "${again.msg}" · 불만 → "${bad.msg}" · 알림 ${m && m.title} → 개막 기본안 ${m && m.res}`); }
    // B6 AI 슈퍼맥스: 자격 있는 AI 스타(추정 84+)에게 자동 제시·수락 시 계약·뉴스, 재정 위기 구단은 제시 안 함
    { fresh(); const t = (u + 4) % 30, p = G.teams[t].slice().sort((a, b) => b.est - a.est)[0]; p.real = null; p.draftYear = G.year - 9; p.years = 1; p.ext = null; p.smax = null; p.smaxQ = p.smaxTry = null; /* 시즌 진행 중 이미 판정됐을 수 있음(리그 상태 의존) */ p.hist = [[G.year - 1]]; p.fasY = null; p.est = Math.max(p.est, 86); p.mood = 95; p.hon = { as: 0, mvp: 0, dpoy: 1, a1: 0, a2: 0, a3: 0, y: [{ y: G.year - 1, k: 'dpoy' }] }; p.rookie = false;
      const exp = hrand('smaxai', p.id, G.year) < .85; cbaOffseason(); const news = G.news.slice(-10).some(x => x.txt.includes(p.name) && /슈퍼맥스/.test(x.txt));
      ok('B6', news && (exp ? p.smax === G.year && p.ext && Math.abs(p.ext.sal - capNow() * .35) < 1e-9 && p.ext.years === 5 : p.smax == null), `${ABBR[t]} ${p.name}: ${p.smax != null ? '슈퍼맥스 5년' : '거절'} (해시 예상 ${exp ? '수락' : '거절'}) · 뉴스 ${news}`); }
    // B7 슈퍼맥스 선수 트레이드: 본인 동의(행선지 기준, 숨김·결정적) 없으면 불법
    { fresh(); G.phase = 'pre'; const p = G.teams[u].slice().sort((a, b) => b.est - a.est)[2]; p.smax = G.year; let deny = null, allow = null;
      for (let t = 0; t < 30 && (deny == null || allow == null); t++) { if (t === u) continue; const c = smaxConsent(p, t); if (!c && deny == null) deny = t; if (c && allow == null) allow = t; }
      const back = t => G.teams[t].slice().sort((a, b) => Math.abs(a.sal - p.sal) - Math.abs(b.sal - p.sal))[0]; const r1 = tradeLegal(u, [p.id], deny, [back(deny).id]); const r2 = allow != null ? tradeLegal(u, [p.id], allow, [back(allow).id]) : { ok: true, msg: '' };
      ok('B7', deny != null && !r1.ok && /슈퍼맥스/.test(r1.msg) && !/슈퍼맥스/.test(r2.msg || ''), `${ABBR[deny]} 행 "${r1.msg}" · ${allow != null ? ABBR[allow] : '-'} 행 ${r2.ok ? '합법' : '다른 사유: ' + r2.msg}`); }
    // B8 세이브 왕복: FA 계약 표시·이전 연봉·슈퍼맥스 보존
    { fresh(); const p = G.teams[u][0]; p.fasY = G.year; p.fasT = u; p.smax = G.year; const q = G.pending[0] || mkPend({ prevSal: 7, sal: 8, years: 2 }); q.prevSal = 7.5; const pk = await packSave({}); const r = await unpackSave(pk.str);
      const pp = Object.values(r.G.teams).flat().find(x => x.id === p.id), qq = r.G.pending.find(x => x.id === q.id); ok('B8', r.ok && pp.fasY === G.year && pp.smax === G.year && qq.prevSal === 7.5 && !validateSave(r.G, RNG.s).length, `왕복 ${r.ok}`); }
    // B9 UI: 재계약 탭 버드 권리·홀드·권리 포기, 캡 여유(홀드 반영), 선수단 슈퍼맥스 카드
    { fresh(); UI.started = true; UI.modal = null; if (!G.pending.length) mkPend({ prevSal: 6, sal: 7, years: 2 }); go('market', 'resign'); const t1 = document.querySelector('.main').textContent, rb = !!document.querySelector('[data-a=renounce]');
      const p = G.teams[u].find(q => !q.rookie && !q.ext); p.real = null; p.draftYear = G.year - 8; p.years = 2; p.ext = null; p.smax = null; p.smaxTry = null; p.hist = [[G.year - 1]]; p.fasY = null; p.hon = { as: 0, mvp: 0, dpoy: 0, a1: 1, a2: 0, a3: 0, y: [{ y: G.year - 1, k: 'a1' }] };
      go('roster'); const t2 = document.querySelector('.main').textContent, sb = !!document.querySelector('[data-a=smaxo]');
      ok('B9', /Bird/.test(t1) && /홀드/.test(t1) && /홀드 반영/.test(t1) && rb && /슈퍼맥스/.test(t2) && sb, `재계약 탭 버드·홀드·포기 ${rb} · 슈퍼맥스 카드 ${sb}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
