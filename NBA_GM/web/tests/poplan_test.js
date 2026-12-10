// 플레이오프 게임 플랜·라운드별 진행·파이널 MVP 테스트 (tactics.js poPlan*/poLockGain, engine.js poRound, gamecenter.js poFinalsMVP)
// 실행: node NBA_GM/web/tests/poplan_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; const u = me(); let n = 0;
    while (G.phase !== 'po' && n++ < 1400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = true; UI.modal = null; };
    const sig = () => JSON.stringify(G.po.series.map(z => [z.round, z.w, z.l, z.x, z.y, z.games.map(g => g.slice(0, 3))]));
    // P1 라운드별 진행: 시작 땐 대진만, 공개 직전에 그 라운드를 치름. 결과는 진행 시점의 난수 상태와 무관하고, 주 난수 위치를 바꾸지 않는다
    { fresh(); const s0 = G.po.series.length, r0 = G.po.ran; const a = []; for (let r = 0; r < 4; r++) { RNG.s = 12345 + r * 999; const before = RNG.s; poRound(r); a.push(RNG.s === before); }
      const A = sig(); fresh(); for (let r = 0; r < 4; r++) { RNG.s = 777 * (r + 1); poRound(r); } const B = sig(); fresh(); poRound(3); const C = sig();
      fresh(); const L = []; for (let r = 0; r < 4; r++) { stepOne(); L.push(G.po.ran + '/' + G.poShown); }
      ok('P1', s0 === 0 && r0 === 0 && a.every(Boolean) && A === B && B === C && L.join() === '1/1,2/2,3/3,4/4' && G.phase === 'draft', `시작 시리즈 ${s0}·진행 ${r0} · 라운드 치름이 주 난수 위치 보존 ${a.every(Boolean)} · 난수 상태 달라도 같은 결과 ${A === B} · 한꺼번에 치러도 같음 ${B === C} · 공개 흐름 ${L.join(' ')}`); }
    // P2 GM 지정 플랜: 우리 시리즈에 그대로 적용, 위임 중엔 지정 거부, 이미 치른 라운드는 그대로
    { fresh(); const r0 = poPlanSet('lock', true); tacSetMode('gm'); const r1 = poPlanSet('lock', true), r2 = poPlanSet('g7', true), r3 = poPlanSet('sw2', false); poRound(0);
      const mine0 = G.po.series.find(z => z.round === 0 && (z.w === u || z.l === u)), p0 = mine0.plan[u];
      poPlanSet('lock', false); const alive = mine0.w === u; if (alive) poRound(1); const mine1 = alive ? G.po.series.find(z => z.round === 1 && (z.w === u || z.l === u)) : null;
      ok('P2', !r0.ok && r1.ok && r2.ok && r3.ok && p0.by === 'gm' && p0.lock && p0.g7 && p0.sw2 === false && (!mine0.sw || !mine0.sw[u]) && mine0.lock && (!alive || (mine1.plan[u].lock === false && mine0.plan[u].lock === true)),
        `위임 중 거부 "${r0.msg}" · 1라운드 계획 잠금 ${p0.lock}·7차전 ${p0.g7}·전환 허용 ${p0.sw2} · 우리 전환 없음 · ${alive ? '2라운드는 바뀐 계획(잠금 해제) 적용, 1라운드 기록 유지' : '1라운드 탈락'}`); }
    // P3 에이스 잠금: 한 선수 의존 팀 상대로는 이득, 고른 팀 상대로는 손해. 같은 난수에서 잠긴 에이스 득점 비중 ↓(−15% 가중)
    { fresh(); const S = G.S, sh = [...Array(30).keys()].filter(t => t !== u).map(t => [t, poAce(S, t).sh]).sort((x, y) => y[1] - x[1]), hi = sh[0], lo = sh[sh.length - 1];
      S.poOn = true; S.poPlan = { [u]: { lock: true } }; const X = tacTeam(S, u), gHi = poLockGain(S, X, u, hi[0]), gLo = poLockGain(S, X, u, lo[0]);
      const ace = poAce(S, hi[0]).p; let a0 = 0, a1 = 0; for (let k = 0; k < 20; k++) { S.poLock = {}; RNG.s = 100 + k; const L0 = boxFor(S, hi[0], 110); S.poLock = { [hi[0]]: ace.id }; RNG.s = 100 + k; const L1 = boxFor(S, hi[0], 110); a0 += L0.find(z => z.id === ace.id).pts; a1 += L1.find(z => z.id === ace.id).pts; }
      S.poOn = false; S.poPlan = S.poLock = null;
      ok('P3', gHi > 0 && gLo < 0 && a1 < a0, `가장 의존 큰 상대(${ABBR[hi[0]]}, ${poShareWord(hi[1])}) 이득 ${gHi > 0} · 가장 고른 상대(${ABBR[lo[0]]}) 손해 ${gLo < 0} · 같은 난수 20경기 ${ace.name} 득점 ${a0} → 잠금 ${a1}`); }
    // P4 7차전 몰아주기: 클로저가 있으면 접전 승률 ↑, 없으면 ↓
    { fresh(); const S = G.S; S.poOn = true; S.poGi = 7; const clo = [...Array(30).keys()].filter(t => tacComp(tacRotOf(S, t)).clo), no = [...Array(30).keys()].filter(t => !tacComp(tacRotOf(S, t)).clo);
      const rate = (h, a, plan) => { S.poPlan = { [h]: { g7: plan } }; const ctx = tacGame(S, h, a); let w = 0; for (let k = 0; k < 400; k++) { S.gn = k; const [ph, pa] = tacClutch(S, h, a, 100, 99, ctx); if (ph > pa) w++; } return w / 400; };
      const cc = t => tacComp(tacRotOf(S, t)).clo, big = clo.filter(t => cc(t).ovr >= 80).sort((x, y) => cc(x).ovr - cc(y).ovr), h1 = big[0], a1 = clo.filter(t => t !== h1).sort((x, y) => cc(y).ovr - cc(x).ovr)[0], up = rate(h1, a1, true) - rate(h1, a1, false), h2 = no[0], a2 = no[1], dn = no.length > 1 ? rate(h2, a2, true) - rate(h2, a2, false) : -1;
      S.poOn = false; S.poGi = null; S.poPlan = null;
      ok('P4', up > 0 && dn < 0, `클로저 보유 ${ABBR[h1]} 접전 승률 변화 ${up > 0 ? '상승' : '하락'} · 클로저 없는 ${ABBR[h2]} ${dn < 0 ? '하락' : '상승'}`); }
    // P5 2패 뒤 전술 전환: 2패째에 뒤질 때만·한 번·전환 경기부터 공격 전술이 바뀜(우리 경기 기록과 일치)
    { fresh(); poRound(3); let bad = 0, nsw = 0; for (const z of G.po.series) for (const [t, v] of Object.entries(z.sw || {})) { nsw++; let w = 0, l = 0; z.games.slice(0, v.gi - 1).forEach(([h, ph, pa]) => { if ((ph > pa) === (h === +t)) w++; else l++; }); if (l !== 2 || w >= 2 || v.from === v.to) bad++; }
      for (const g of G.poLog) { const s = G.po.series[g.sid], v = s.sw && s.sw[u], o = g.h === u ? g.th : g.ta; if (v && g.gi >= v.gi && o.off !== v.to) bad++; if (v && g.gi < v.gi && o.off === v.to) bad++; }
      ok('P5', !bad && nsw > 0, `전환 ${nsw}건 · 규칙 위반 ${bad}`); }
    // P6 홈/원정 자동 규칙: 플레이오프에서 홈 공격 효과 +3%·원정 수비 효과 +3%
    { fresh(); const S = G.S, h = u, a = (u + 3) % 30; const r0 = tacGame(S, h, a); S.poOn = true; S.poAdj = {}; S.poPlan = {}; S.poSw = {}; const r1 = tacGame(S, h, a); S.poOn = false;
      const mh = r1.H.x && r1.H.x.arch === '베테랑 멘토' ? .08 : 0, ma = r1.A.x && r1.A.x.arch === '베테랑 멘토' ? .08 : 0, eh = .03 * Math.abs(r1.H.vo) + mh, ea = .03 * Math.abs(r1.A.vd) + ma;
      ok('P6', Math.abs((r1.dh - r0.dh) - eh) < 1e-9 && Math.abs((r1.da - r0.da) - ea) < 1e-9, `홈 보정 ${(r1.dh - r0.dh).toFixed(4)} = ${eh.toFixed(4)} · 원정 보정 ${(r1.da - r0.da).toFixed(4)} = ${ea.toFixed(4)}`); }
    // P7 파이널 MVP: 우승팀 선수·이력(파이널 MVP)·파이널 공개 때 소식
    { fresh(); let k = 0; while (G.phase === 'po' && k++ < 10) stepOne(); const P = G.po, f = P.fmvp, p = f && findPlayer(f.id), news = G.news.some(z => z.txt.includes('파이널 MVP') && z.txt.includes(f.n));
      ok('P7', f && f.t === P.champ && p && p.hon && p.hon.fmvp === 1 && /파이널 MVP 1/.test(honText(p)) && news, `${f && f.n} (${f && ABBR[f.t]}, 우승 ${ABBR[P.champ]}) · 이력 ${p && honText(p)} · 소식 ${news}${f && f.alt ? ' · 논란 후보 ' + f.alt.n : ''}`); }
    // P8 화면: 전술 탭 게임 플랜(위임=감독 계획 설명, GM=체크박스 저장), 시리즈 화면 게임 플랜·파이널 MVP, 숨은 소수 없음
    { fresh(); UI.started = true; go('staff', 'tac'); const t0 = document.querySelector('.main').textContent, coachV = /플레이오프 게임 플랜/.test(t0) && /시리즈마다 정합니다/.test(t0) && /계획:/.test(t0);
      tacSetMode('gm'); render(); const cb = document.querySelector('input[data-a=poplan][data-v=lock]'); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); const saved = G.poPlan && G.poPlan.lock === true;
      let k = 0; while (G.phase === 'po' && k++ < 10) stepOne(); const fi = G.po.series.findIndex(z => z.round === 3); UI.modal = { t: 'series', v: fi }; render(); const t1 = document.querySelector('#modal').textContent;
      ok('P8', coachV && saved && /양 팀 게임 플랜/.test(t1) && /파이널 MVP/.test(t1) && !/\b0\.\d{2,}\b/.test(t0 + t1), `위임 화면 감독 계획 ${coachV} · 체크박스 저장 ${saved} · 시리즈 화면 플랜/파이널 MVP ${/양 팀 게임 플랜/.test(t1) && /파이널 MVP/.test(t1)}`); UI.modal = null; }
    // P9 이전 세이브: 이미 다 치른 플레이오프(ran 없음)는 다시 치르지 않고 공개만
    { fresh(); poRound(3); const S1 = sig(), n1 = G.po.series.length; delete G.po.ran; let k = 0; while (G.phase === 'po' && k++ < 10) stepOne();
      ok('P9', sig() === S1 && G.po.series.length === n1 && G.phase === 'draft', `시리즈 ${n1}개 그대로 · 진행 완료 ${G.phase}`); }
    // P10 저장 왕복
    { fresh(); tacSetMode('gm'); poPlanSet('g7', true); stepOne(); const g2 = JSON.parse(JSON.stringify(G)), v = validateSave(g2);
      ok('P10', !v.length && g2.poPlan.g7 === true && g2.po.ran === 1 && g2.po.br && g2.po.series.length === 8, `검증 오류 ${v.length} · 플랜·대진·진행 보존`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
