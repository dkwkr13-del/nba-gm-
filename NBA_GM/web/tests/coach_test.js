// 감독 핫시트·경질·감독 대화 테스트 (coach.js)
// 실행: node NBA_GM/web/tests/coach_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(9, 'real'); startGame(6, 9); G.easy = false; const u = me(); let n = 0;
    while (!(G.phase === 'reg' && G.S.day >= 21) && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; UI.cconv = null; UI.cfireArm = false; };
    const outside = () => G.teams[u].slice().sort((a, b) => b.est - a.est).slice(8).find(p => !(G.S.ret && G.S.ret[p.id]) && !G.S.inj[p.id]);
    // C1 30구단 핫시트(숨김) · 우리 감독 입지는 말로만
    { fresh(); const hs = [...Array(30).keys()].map(hsOf); UI.started = true; go('staff', 'crew'); const txt = document.querySelector('.main').textContent;
      ok('C1', hs.every(v => v >= 0 && v <= 100) && /입지/.test(txt) && txt.includes(hsWords(hsOf(u))) && !txt.includes('핫시트') && !new RegExp('입지[^\\d]{0,12}' + hsOf(u) + '\\b').test(txt), `핫시트 ${hs.slice(0, 5).join(',')}… · 화면 "${hsWords(hsOf(u))}"`); }
    // C2 10경기 부진 +12(우승 집착형 구단주 +10), 5연패 +10은 한 번만(경기 없는 날 중복 없음), 주 난수 미사용
    { fresh(); const S = G.S, t = (u + 3) % 30; S.streak[t] = 0; if (S.hsSk) delete S.hsSk[t]; S.hsW = S.hsW || {};   /* 시작 시점의 실제 연패 상태와 무관하게 */ const h0 = hsOf(t); S.hsW[t] = [S.rec[t][0], S.rec[t][1]]; S.rec[t][0] += 2; S.rec[t][1] += 8; S.day = 30; const s0 = RNG.s; coachDay(S); const h1 = hsOf(t);
      S.streak[t] = -5; S.day = 31; coachDay(S); const h2 = hsOf(t); S.day = 32; coachDay(S); const h3 = hsOf(t);
      ok('C2', h1 - h0 === (ownArchT(t) === 'win' ? 22 : 12) && h2 - h1 === 10 && h3 === h2 && RNG.s === s0, `${ABBR[t]} ${h0}→부진 ${h1}→5연패 ${h2}→다음 날 ${h3} · 주 난수 그대로 ${RNG.s === s0}`); }
    // C3 AI 시즌 중 경질: 100 → 즉시, 대행 체제 → 7일 뒤 후보 시장에서 선임, 경질 감독은 평판 하락·후보 시장으로
    { fresh(); const S = G.S, St = ensureStaff(), t = (u + 5) % 30, old = St.t[t].hc, p0 = old.pub; St.hs[t] = 100; S.day = 28; coachDay(S); const it = St.t[t].hc;
      const news = G.news.slice(-6).some(x => /해임/.test(x.txt) && x.txt.includes(old.name)); for (let d = 29; d <= 35; d++) { S.day = d; coachDay(S); } const nw = St.t[t].hc;
      ok('C3', it.interim && it !== old && St.fa.includes(old) && old.pub < p0 && news && G.coachNew.includes(t) && nw && !nw.interim && nw !== it && nw.team === t, `${ABBR[t]} ${old.name} 해임 → 대행 ${it.name} → 7일 뒤 ${nw && nw.name}(${nw && nw.arch})`); }
    // C4 우리: 80+ → 구단주 거취 질문(시즌 1회) · 신임 표명 → 입지 회복·구단주 반응 · 경질 → 잔여 50% 지급·대행·시즌 중 선임 가능
    { fresh(); const S = G.S, St = ensureStaff(); St.hs[u] = 85; S.day = 33; coachDay(S); coachDay(S); const ms = G.inbox.filter(m => m.type === 'coach_hot'); const o0 = G.metrics.owner;
      coachHotDecide(ms[0], 'back'); const back = hsOf(u) === 70 && G.metrics.owner < o0;
      fresh(); const S2 = G.S, St2 = ensureStaff(), x = St2.t[u].hc, f = ensureFin(), st0 = f.cur.stf || 0, can0 = stfCanHireRole('hc'), due = x.sal * x.yrs * price(G.year) * .5; const it = coachFire(u, true); const paid = (f.cur.stf || 0) - st0, can1 = stfCanHireRole('hc');
      const c = St2.fa.filter(y => y.role === 'hc' && y !== x).sort((a, b) => b.pub - a.pub).find(y => !(y.pub >= .7 && G.wins[u] < 30)); const h = stfHire('hc', c.id);
      ok('C4', ms.length === 1 && back && Math.abs(paid - due) < 1e-6 && due > 0 && it.interim && !can0 && can1 && h.ok && St2.t[u].hc === c && !St2.fa.includes(it),
        `질문 ${ms.length}회 · 신임 표명 후 입지 "${hsWords(70)}" · 경질 지급 ${paid.toFixed(1)}M(잔여 50%) · 시즌 중 선임 ${h.msg}`); }
    // C5 감독 대화: 근거 있는 반론(실제 상태), 의료 제한이면 불가·직권 지시도 거부
    { fresh(); const S = G.S, p = outside(); const r = coachRead(p.id); S.ret = S.ret || {}; S.ret[p.id] = { g: 15, lim: 5, rust: 0 }; const h = coachRead(p.id), f = coachAct(p.id, 'force'); delete S.ret[p.id];
      const top = coachRead(G.teams[u].slice().sort((a, b) => b.est - a.est)[0].id);
      ok('C5', r.ok && r.why.length >= 1 && ['yes', 'trial', 'no'].includes(r.stance) && h.stance === 'health' && !f.ok && !top.ok, `${p.name}: ${r.stance} — ${r.why.join(' / ')} · 의료 제한 → ${h.stance}, 직권 "${f.msg}" · 주전 요청 "${top.msg}"`); }
    // C6 관찰 기간: 로테이션 진입(실제 출전 분) → 10경기 뒤 실제 기록으로 판정·메시지
    { fresh(); const p = outside(); const m0 = p.mpg; const a = coachAct(p.id, 'trial'); const m1 = p.mpg; let k = 0; while (p.cDir && p.cDir.kind === 'trial' && k++ < 14) stepOne();
      const msg = G.inbox.find(m => /관찰 기간 결과/.test(m.title) && m.title.includes(p.name));
      ok('C6', a.ok && m1 >= 18 && m1 > m0 && msg && /경기 평균/.test(msg.body) && (p.cDir == null || p.cDir.kind === 'role'), `${p.name} ${m0}분 → ${m1}분 · 결과: ${msg && msg.body.split('\n')[0]} → ${p.cDir ? '역할 유지' : '복귀'}`); }
    // C7 직권 지시: 관계 악화 · 관계가 나쁘면 공개 불편(핫시트 상승) 가능 · 훈련 과제는 훈련 계획 반영
    { fresh(); const x = ensureStaff().t[u].hc, q = cPerson(x); q.trust = -6; const L = G.teams[u].slice().sort((a, b) => b.est - a.est).slice(7); let feud = false, tr = [];
      for (const p of L) { if (p.cDir || (G.S.ret && G.S.ret[p.id])) continue; const h0 = hsOf(u), r = coachAct(p.id, 'force'); tr.push(q.trust); if (/불편/.test(r.msg) && hsOf(u) === Math.min(100, h0 + 10)) feud = true; }
      fresh(); const p2 = outside(); coachAct(p2.id, 'train'); const tf = ensureStaff().trn[p2.id];
      ok('C7', tr.length && tr[tr.length - 1] < -6 && feud && (tf === 'skill' || tf === 'cond'), `직권 ${tr.length}회 관계 ${tr.join('→')} · 공개 불편 보도 ${feud} · 훈련 과제 → ${tf}`); }
    // C8 오프시즌: AI 감독 교체는 핫시트 기준, 실제로 바뀐 구단만 역할 재평가, 우리 감독 유지, 기용 지시 해제
    { fresh(); const St = ensureStaff(), hot = (u + 7) % 30, calm = (u + 8) % 30; G.wins = {}; for (let t = 0; t < 30; t++) G.wins[t] = 41; G.po = { seeds: { E: [], W: [] } };
      St.hs[hot] = 90; St.hs[calm] = 5; G.coachNew = [calm]; const h0 = St.t[hot].hc, c0 = St.t[calm].hc, u0 = St.t[u].hc; const p = outside(); p.cDir = { kind: 'force', mpg: 22 }; stfOffseason();
      ok('C8', St.t[hot].hc !== h0 && St.t[calm].hc === c0 && St.t[u].hc === u0 && G.coachNew.includes(hot) && !G.coachNew.includes(calm) && !G.coachNew.includes(u) && p.cDir == null && St.hs[hot] <= 10,
        `과열 ${ABBR[hot]} 교체 ${St.t[hot].hc !== h0} · 무작위 대상이지만 안정 ${ABBR[calm]} 유지 ${St.t[calm].hc === c0} · 역할 재평가 ${G.coachNew.map(t => ABBR[t]).join(',')}`); }
    // C9 UI: 감독 대화 탭 → 요청 → 감독 답변·근거·선택지 → 관찰 기간 클릭
    { fresh(); UI.started = true; UI.modal = null; go('staff', 'coach'); const btnR = document.querySelector('[data-a=creq]:not([disabled])'); btnR.click(); const txt = document.querySelector('.main').textContent;
      const tb = [...document.querySelectorAll('[data-a=cact]')].find(e => e.dataset.k === 'trial'); const pid = UI.cconv; tb.click(); const p = findPlayer(pid);
      ok('C9', /감독과의 대화/.test(txt) && /"/.test(txt) && p.cDir && p.cDir.kind === 'trial' && UI.cconv == null, `대화 창 ${/감독과의 대화/.test(txt)} · 관찰 기간 → ${p.cDir && p.cDir.kind}`); }
    // C10 우리 감독 경질 버튼: 확인 두 단계
    { fresh(); UI.started = true; go('staff', 'crew'); const x0 = ensureStaff().t[u].hc; document.querySelector('[data-a=cfire]').click(); const armed = UI.cfireArm, same = ensureStaff().t[u].hc === x0;
      [...document.querySelectorAll('[data-a=cfire]')].find(e => e.dataset.k === 'go').click(); const it = ensureStaff().t[u].hc;
      ok('C10', armed && same && it.interim && it !== x0, `첫 클릭 확인 대기 ${armed} · 두 번째 → 대행 ${it.name}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
