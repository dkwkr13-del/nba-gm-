// 직원·훈련 테스트 (staff.js: 스태프 30구단·숨은 역량·고용/해임·훈련 포커스·개인 트레이너·부상 재발/복귀 관리·오프시즌·재정·세이브·UI)
// 실행: node NBA_GM/web/tests/staff_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; const u = me(); let n = 0;
    while (!(G.phase === 'reg' && G.S.day >= 30) && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; };
    // T1 30구단 × 3역할, 후보 풀, 숨은 역량은 화면에 없음
    { fresh(); const S = ensureStaff(); const full = [...Array(30).keys()].every(t => ['hc', 'dev', 'med'].every(r => S.t[t][r] && S.t[t][r].team === t)), pool = ['hc', 'dev', 'med'].every(r => S.fa.filter(x => x.role === r).length >= 10);
      UI.started = true; go('staff'); const txt = document.querySelector('.main').textContent, x = S.t[u].hc;
      ok('T1', full && pool && txt.includes(x.name) && txt.includes('리그 평판') && !txt.includes(x.q.toFixed(2)) && !txt.includes(String(Math.round(x.q * 100)) + '점') && !/역량\s*\d/.test(txt), `스태프 ${full} · 후보 ${pool} · 화면에 감독 ${x.name} · 숨은 역량 비노출`); }
    // T2 고용: 정규시즌에는 불가, 오프시즌 영입 → 전임 해임·잔여 계약 지급·감독은 역할 재평가 대상
    { fresh(); const S = ensureStaff(), c = S.fa.filter(x => x.role === 'hc').sort((a, b) => a.pub - b.pub)[0], r0 = stfHire('hc', c.id);
      G.phase = 'off'; const old = S.t[u].hc, yrs = old.yrs, sal = old.sal, f = ensureFin(), st0 = f.cur.stf || 0; const r1 = stfHire('hc', c.id);
      ok('T2', !r0.ok && r1.ok && S.t[u].hc === c && c.team === u && old.team == null && S.fa.includes(old) && Math.abs((f.cur.stf - st0) - sal * yrs * price(G.year)) < 1e-6 && G.coachNew.includes(u) && f.led.some(l => /해임/.test(l.text)),
        `정규시즌 거부 "${r0.msg}" · 오프시즌 "${r1.msg}" · 잔여 ${(sal * yrs * price(G.year)).toFixed(1)}M 지급`); }
    // T3 훈련: 포커스 반영·장기 부상 시즌 재활 강제·주 난수 미사용·결정적·결과는 말로
    { fresh(); const S = ensureStaff(), R = G.teams[u], p = R.find(q => q.age <= 25) || R[0], v = R.find(q => q !== p);
      stfSetFocus(p.id, 'shoot'); const ts0 = p.ts, s0 = RNG.s, a = stfGrow(p), ts1 = p.ts; p.ts = ts0; const a2 = stfGrow(p); const same = a === a2 && RNG.s === s0;
      (v.injH = v.injH || []).push({ y: G.year, d: 10, k: '피로골절', g: 45 }); stfSetFocus(v.id, 'skill'); stfGrow(v); const rv = S.res[v.id];
      ok('T3', S.trn[p.id] === 'shoot' && S.res[p.id].f === 'shoot' && (ts1 !== ts0 || S.res[p.id].tier === 0) && same && rv.f === 'rehab' && /재활/.test(trResWords(v)) && !/\d\.\d/.test(trResWords(p).replace(/\d{4}-\d{2}/, '')),
        `슈팅 정밀 → 결과 "${trResWords(p).replace(/<[^>]+>/g, '')}" · TS ${ts0.toFixed(3)}→${ts1.toFixed(3)} · 재계산 동일 ${same} · 장기 부상자 ${rv.f}`); }
    // T4 개인 트레이너: 비용 즉시 지출·시즌 1회·자기관리 나쁜 선수는 거부 가능
    { fresh(); const S = ensureStaff(), f = ensureFin(), R = G.teams[u], p = R.find(q => !(workEthic(q) < .15 && hrand('ptref', q.id, G.year) < .5)), st0 = f.cur.stf || 0;
      const r1 = ptHire(p.id, 3), r2 = ptHire(p.id, 1), paid = (f.cur.stf || 0) - st0; let bad = null;
      for (let i = 0; i < 5000 && !bad; i++) { const q = { id: 900000 + i }; if (workEthic(q) < .15 && hrand('ptref', q.id, G.year) < .5) bad = q.id; }
      const vic = R.find(q => q !== p); const oid = vic.id; vic.id = bad; const r3 = ptHire(bad, 2); vic.id = oid;
      ok('T4', r1.ok && !r2.ok && Math.abs(paid - 2 * price(G.year)) < 1e-6 && ptOf(p) === 3 && !r3.ok && /거부/.test(r3.msg), `엘리트 ${r1.msg} · 재결정 "${r2.msg}" · 거부 "${r3.msg}"`); }
    // T5 복귀 관리: 10경기+ 결장 복귀 → 재발 위험 20경기·출전 제한 8경기(경기력 감소)·메시지 · 제한 해제 · 재발 시 결장 연장
    { fresh(); const S = G.S, R = G.teams[u], p = R.slice().sort((a, b) => b.ovr - a.ovr)[0]; delete S.inj[p.id]; if (S.ret) delete S.ret[p.id];
      const s0 = strength(S, u); stfReturn(S, p, { g0: 25, txt: '피로골절' }); const r = S.ret[p.id], g0 = r.g, l0 = r.lim, s1 = strength(S, u), msg = G.inbox.find(m => m.type === 'stf_ret' && m.data.pid === p.id);
      const m0 = stfInjMul(S, p, u); const t1 = stfToggleLim(p.id), m1 = stfInjMul(S, p, u), s2 = strength(S, u); const re = stfReinj(S, p, 10);
      ok('T5', r && g0 === 20 && l0 === 8 && s1 < s0 && msg && msg.opts.length === 2 && t1.ok && r.lim === 0 && m1 > m0 && s2 > s1 && re && re.g > 10,
        `전력 ${s0.toFixed(2)}→제한 ${s1.toFixed(2)}→해제 ${s2.toFixed(2)} · 부상 배율 제한 ${m0.toFixed(2)}/해제 ${m1.toFixed(2)} · 재발 10→${re && re.g}경기`); }
    // T6 같은 부상 3회 → 취약 · 수석 트레이너 역량이 높을수록 부상 배율·결장 기간 감소(모든 구단 같은 식)
    { fresh(); const S = G.S, p = G.teams[u][3]; if (S.ret) delete S.ret[p.id]; p.injH = []; const a = stfInjMul(S, p, u); p.injH = [1, 2, 3].map(i => ({ y: G.year, d: i, k: '발목 염좌', g: 3 })); const b2 = stfInjMul(S, p, u);
      const St = ensureStaff(), md = St.t[u].med, q0 = md.q; md.q = .9; const hi = [stfInjMul(S, Object.assign({}, p, { injH: [] }), u), stfInjLen(u)]; md.q = .1; const lo = [stfInjMul(S, Object.assign({}, p, { injH: [] }), u), stfInjLen(u)]; md.q = q0;
      ok('T6', Math.abs(b2 / a - 1.5) < 1e-9 && hi[0] < lo[0] && hi[1] < lo[1], `취약 배율 ×${(b2 / a).toFixed(2)} · 트레이너 상 ${hi.map(x => x.toFixed(2)).join('/')} vs 하 ${lo.map(x => x.toFixed(2)).join('/')}`); }
    // T7 AI는 공개 평판으로 고른다(숨은 역량 아님) · AI 공석은 오프시즌에 채워진다
    { fresh(); const S = ensureStaff(), t = (u + 1) % 30, L = S.fa.filter(x => x.role === 'dev'); L.forEach((x, i) => { x.pub = i === 0 ? .99 : .1; x.q = i === 0 ? .05 : .95; }); S.fa.push(S.t[t].dev); S.t[t].dev.team = null; S.t[t].dev = null; aiStfHire(t, 'dev');
      ok('T7', S.t[t].dev === L[0] && L[0].team === t, `AI ${ABBR[t]} 선택: 평판 최상(역량 최하) ${S.t[t].dev && S.t[t].dev.name}`); }
    // T8 재정: 스태프 항목·운영비에서 분리(평균 구단 합계 거의 같음)
    { fresh(); const st = finEstimate(), S = ensureStaff(), base = STF_BASE * price(G.year); const avg = [...Array(30).keys()].reduce((a, t) => a + stfPay(t, false), 0) / 30;
      ok('T8', st.exp.staff > 0 && Math.abs(avg - base) < base * .35, `우리 스태프 지출 ${st.exp.staff.toFixed(1)}M · 30구단 평균 ${avg.toFixed(1)}M vs 운영비 분리액 ${base.toFixed(1)}M`); }
    // T9 세이브 왕복: 스태프·훈련 계획·복귀 관리 보존, 구조 검증 통과
    { fresh(); const S = ensureStaff(), p = G.teams[u][0]; stfSetFocus(p.id, 'body'); G.S.ret = { [p.id]: { g: 7, rust: 1, lim: 3 } }; const pk = await packSave({}); const r = await unpackSave(pk.str);
      const g = r.G; ok('T9', r.ok && g.staff && g.staff.trn[p.id] === 'body' && g.staff.t[u].hc.name === S.t[u].hc.name && g.S.ret[p.id].lim === 3 && !validateSave(g, RNG.s).length, `왕복 ${r.ok} · 포커스 ${g.staff && g.staff.trn[p.id]} · 제한 ${g.S.ret[p.id] && g.S.ret[p.id].lim}`); }
    // T10 시즌 진행: 시즌 끝까지·드래프트·오프시즌 — 오류 없음, 경력 기록, 우리 감독은 그대로(우리가 바꾸지 않으면), 훈련 결과 보고, 부상 이력
    { fresh(); G.easy = true; const S0 = ensureStaff(), hc0 = S0.t[u].hc.id; let k = 0; while (G.phase !== 'off' && k++ < 900) { if (G.phase === 'draft' && G.draft && !G.draft.done) { const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === u) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish(); continue; } if (!stepOne()) { if (G.phase === 'po') { poReveal(); continue; } break; } }
      const S = G.staff, rec = S.t[u].hc.car.length, res = G.teams[u].filter(p => S.res[p.id] && S.res[p.id].y === G.year - 1).length, injN = allPlayers().filter(p => (p.injH || []).length).length;
      while (G.phase !== 'reg' && k++ < 1200) if (!stepOne()) break; const regOk = G.phase === 'reg';
      ok('T10', G.staff.t[u].hc.id === hc0 && rec >= 1 && res >= 10 && injN > 20 && S.injLast && regOk, `단계 ${G.phase} · 감독 유지 ${G.staff.t[u].hc.id === hc0} · 경력 ${rec} · 훈련 결과 ${res}명 · 부상 이력 ${injN}명`); }
    // T11 계약 만료: 우리 스태프 만료 → 재계약/결별 메시지, 결별하면 공석(대행)·후보 시장으로
    { fresh(); const S = ensureStaff(); S.t[u].dev.yrs = 1; G.wins = Object.assign({}, G.wins); for (let t = 0; t < 30; t++) if (G.wins[t] == null) G.wins[t] = 41; stfOffseason(); const m = G.inbox.find(x => x.type === 'stf_exp'), x = S.t[u].dev;
      stfExpDecide(m, 'leave'); ok('T11', m && m.opts.length === 2 && S.t[u].dev === null && S.fa.includes(x) && stfQ(u, 'dev') === .3, `메시지 "${m && m.title}" → ${m && m.res}`); }
    // T12 UI 3개 탭: 포커스 선택 상자·트레이너 선택·복귀 관리 표
    { fresh(); UI.started = true; UI.modal = null; const S = G.S, p = G.teams[u][0]; delete S.inj[p.id]; stfReturn(S, p, { g0: 12, txt: '햄스트링' });
      go('staff', 'train'); const tr = document.querySelectorAll('select[data-a=trsel]').length, pt = document.querySelectorAll('select[data-a=ptsel]').length; const sel = document.querySelector('select[data-a=trsel]');
      sel.value = 'cond'; sel.dispatchEvent(new Event('change', { bubbles: true })); const fv = G.staff.trn[+sel.dataset.v];
      go('staff', 'inj'); const it = document.querySelector('.main').textContent, lim = !!document.querySelector('[data-a=stflim]');
      ok('T12', tr >= 10 && pt >= 10 && fv === 'cond' && it.includes(p.name) && it.includes('재발 위험') && lim, `포커스 상자 ${tr} · 트레이너 ${pt} · 변경 → ${fv} · 복귀 관리 표 ${it.includes(p.name)}`); }
    return out;
  });
  // T13 좁은 화면(360px): 직원·훈련 화면 가로 넘침 없음
  { await pg.setViewportSize({ width: 360, height: 760 }); const r = []; for (const s of ['crew', 'train', 'inj']) { const w = await pg.evaluate(s2 => { UI.modal = null; go('staff', s2); const m = document.querySelector('.main'); return [document.documentElement.scrollWidth, window.innerWidth]; }, s); r.push(w[0] <= w[1] + 1); }
    R.push(['T13', r.every(Boolean), `360px 탭별 넘침 없음 ${r.join('/')}`]); }
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
