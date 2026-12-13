// 플레이오프 게임 플랜·라운드별 진행·파이널 MVP 테스트 (tactics.js poPlan*/poLockGain, engine.js poRound, gamecenter.js poFinalsMVP)
// 실행: node NBA_GM/web/tests/poplan_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    for (const t0 of [4, 9, 13, 20, 23, 1, 2]) {   // 우리 팀이 플레이오프에 나가는 출발 상태(엔진이 바뀌면 진출 팀도 바뀐다)
      localStorage.clear(); previewLeague(7, 'real'); startGame(t0, 7); G.easy = true; let n = 0; while (G.phase !== 'po' && n++ < 1400) stepOne(); while (G.po.pi && !G.po.pi.done) poPlayDay();   /* 플레이인(7~10위, 이틀)을 마치고 1라운드 대진이 나온 상태에서 시작 */
      if (G.po.seeds.E.includes(me()) || G.po.seeds.W.includes(me())) break; }
    const u = me();
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = true; UI.modal = null; };
    const sig = () => JSON.stringify(G.po.series.map(z => [z.round, z.w, z.l, z.x, z.y, z.games.map(g => g.slice(0, 3))]));
    // P1 경기별 진행: 시작 땐 대진만, 진행할 때마다 시리즈마다 1경기. 결과는 진행 시점의 주 난수 상태와 무관하고 주 난수 위치를 바꾸지 않는다
    { fresh(); const s0 = G.po.series.length, md = G.po.mode; const keep = []; let k = 0; while (G.po.ran < 4 && k++ < 40) { RNG.s = 999 + k * 7; const before = RNG.s; poPlayDay(); keep.push(RNG.s === before); }
      const A = sig(), days = G.po.day; fresh(); poRound(3); const B = sig(); fresh(); stepOne(); const one = G.po.series.filter(z => z.round === 0).map(z => z.games.length);
      ok('P1', s0 === 0 && md === 'day' && keep.every(Boolean) && A === B && one.length === 8 && one.every(x => x === 1) && days >= 16 && days <= 28, `시작 시리즈 ${s0}(${md}) · 첫 진행 뒤 1라운드 시리즈 8개 각 ${one.join('')}경기 · 진행 ${days}일 · 주 난수 위치 보존 ${keep.every(Boolean)} · 진행 시점 무관 ${A === B}`); }
    // P2 GM 지정 플랜은 경기마다 다시 읽는다: 시리즈 중간에 에이스 잠금을 끄면 다음 경기부터 풀린다. 위임 중엔 지정 거부
    { fresh(); const r0 = poPlanSet('lock', true); tacSetMode('gm'); const r1 = poPlanSet('lock', true); stepOne(); stepOne(); const L1 = G.poLog.slice(), on = L1.every(g => g.lock && Object.keys(g.lock).some(t => +t !== u));
      poPlanSet('lock', false); poPlanSet('sw2', false); stepOne(); const g3 = G.poLog[2], off = g3 && !(g3.lock && Object.keys(g3.lock).some(t => +t !== u)); const s = G.po.series.find(z => z.round === 0 && (z.a === u || z.b === u));
      ok('P2', !r0.ok && r1.ok && L1.length === 2 && on && (!g3 || off), `위임 중 거부 · 1·2차전 잠금 ${on} → 해제 뒤 3차전 잠금 없음 ${!g3 || off} · 시리즈 ${s.wa}-${s.wb}`); }
    // P2b 감독별 단축 로테이션: 정규시즌 10명 → 플레이오프 7~9명(감독마다 다름), 박스 출전 인원 = 그 팀 로테이션 길이, 합 240
    { fresh(); poRound(3); const D = [...Array(30).keys()].map(poDepth), kinds = new Set(D); let bad = 0, n = 0;
      for (const s of G.po.series) for (const t of [s.w, s.l]) { const k = poDepth(t); if (PO_ROT[k].reduce((x, y) => x + y, 0) !== 240) bad++; }
      for (const g of G.poLog) for (const [t, L] of [[g.h, g.bh], [g.a, g.ba]]) { n++; if (L.length > poDepth(t) + 2 || L.length < 7) bad++; }   /* 피로 상한으로 계획 인원이 240분을 못 채우면 벤치가 이어받는다(최대 +2명) */
      ok('P2b', kinds.size >= 2 && D.every(k => k >= 7 && k <= 9) && !bad && n > 0, `로테이션 분포 7명 ${D.filter(k => k === 7).length}·8명 ${D.filter(k => k === 8).length}·9명 ${D.filter(k => k === 9).length} · 우리 경기 박스 ${n}개 위반 ${bad}`); }
    // P2c 플레이오프는 득점이 낮고 접전이 많다(같은 팀들의 정규시즌 대비), 리그 평균 득점 B-Ref 2026 플레이오프 107.9 근처
    { fresh(); poRound(3); let pp = 0, pg = 0, pc = 0; for (const s of G.po.series) for (const g of s.games) { pp += g[1] + g[2]; pg += 2; if (Math.abs(g[1] - g[2]) <= 3) pc++; }
      const S = G.S; let rp = 0, rg = 0, rc = 0, qp = 0, qc = 0; const N = 600; for (let k = 0; k < N; k++) { const h = G.po.seeds.E[k % 8], a = G.po.seeds.W[(k * 3) % 8]; RNG.s = 5000 + k; S.gn = k; const r = playGame(S, h, a, false); RNG.s = 5000 + k; S.gn = k; S.poOn = true; const q = playGame(S, h, a, false); S.poOn = false; rp += r.ph + r.pa; qp += q.ph + q.pa; rg += 2; if (Math.abs(r.ph - r.pa) <= 3) rc++; if (Math.abs(q.ph - q.pa) <= 3) qc++; }
      const po = pp / pg, rs = rp / rg, cp = qc / N, cr = rc / N;
      ok('P2c', po < rs - 4 && Math.abs(po - 107.9) < 3 && cp > cr, `실제 플레이오프 평균 ${po.toFixed(1)}점(목표 107.9) · 같은 대진·같은 난수 ${N}경기: 정규 조건 ${rs.toFixed(1)}점·3점 차 이내 ${(cr * 100).toFixed(1)}% → 플레이오프 조건 ${(qp / rg).toFixed(1)}점·${(cp * 100).toFixed(1)}%`); }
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
    { fresh(); let k = 0; while (G.phase === 'po' && k++ < 40) stepOne(); const P = G.po, f = P.fmvp, p = f && findPlayer(f.id), news = G.news.some(z => z.txt.includes('파이널 MVP') && z.txt.includes(f.n));
      ok('P7', f && f.t === P.champ && p && p.hon && p.hon.fmvp === 1 && /파이널 MVP 1/.test(honText(p)) && news, `${f && f.n} (${f && ABBR[f.t]}, 우승 ${ABBR[P.champ]}) · 이력 ${p && honText(p)} · 소식 ${news}${f && f.alt ? ' · 논란 후보 ' + f.alt.n : ''}`); }
    // P8 화면: 전술 탭 게임 플랜(위임=감독 계획 설명, GM=체크박스 저장), 시리즈 화면 게임 플랜·파이널 MVP, 숨은 소수 없음
    { fresh(); UI.started = true; go('staff', 'tac'); const t0 = document.querySelector('.main').textContent, coachV = /플레이오프 게임 플랜/.test(t0) && /시리즈마다 정합니다/.test(t0) && /계획:/.test(t0);
      tacSetMode('gm'); render(); const cb = document.querySelector('input[data-a=poplan][data-v=lock]'); cb.checked = true; cb.dispatchEvent(new Event('change', { bubbles: true })); const saved = G.poPlan && G.poPlan.lock === true;
      let k = 0; while (G.phase === 'po' && k++ < 40) stepOne(); const fi = G.po.series.findIndex(z => z.round === 3); UI.modal = { t: 'series', v: fi }; render(); const t1 = document.querySelector('#modal').textContent;
      ok('P8', coachV && saved && /양 팀 게임 플랜/.test(t1) && /파이널 MVP/.test(t1) && !/\b0\.\d{2,}\b/.test(t0 + t1), `위임 화면 감독 계획 ${coachV} · 체크박스 저장 ${saved} · 시리즈 화면 플랜/파이널 MVP ${/양 팀 게임 플랜/.test(t1) && /파이널 MVP/.test(t1)}`); UI.modal = null; }
    // P9 이전 세이브: 라운드 일괄 방식(mode 없음)으로 이미 다 치른 플레이오프는 다시 치르지 않고 라운드별 공개만
    { fresh(); poRound(3); const S1 = sig(), n1 = G.po.series.length; delete G.po.mode; delete G.po.ran; G.poShown = 0; let k = 0; while (G.phase === 'po' && k++ < 10) stepOne();
      ok('P9', sig() === S1 && G.po.series.length === n1 && G.phase === 'draft' && k === 4, `시리즈 ${n1}개 그대로 · ${k}번 진행으로 완료`); }
    // P10 저장 왕복(시리즈 도중): 진행 중 시리즈 상태(플랜·조정·전환) 보존, 불러온 뒤 이어서 같은 결과
    { fresh(); tacSetMode('gm'); poPlanSet('g7', true); stepOne(); stepOne(); stepOne(); const g2 = JSON.parse(JSON.stringify(G)), v = validateSave(g2), keepPlan = g2.poPlan.g7 === true, liveSt = g2.po.series.some(z => z.live && z.st);
      let k = 0; while (G.phase === 'po' && k++ < 40) stepOne(); const A = sig(); G = g2; k = 0; while (G.phase === 'po' && k++ < 40) stepOne(); const B = sig();
      ok('P10', !v.length && keepPlan && liveSt && A === B, `검증 오류 ${v.length} · 진행 중 시리즈 상태 보존 · 불러와 이어 진행해도 같은 결과 ${A === B}`); }
    // P11 진행 목적지: 다음 경기일·우리 시리즈 끝까지·이 라운드 끝까지·포스트시즌 끝까지
    { fresh(); stepOne(); const ks = dests().map(d => d.k); ok('P11', ['n1', 'ser', 'rnd', 'po'].every(k => ks.includes(k)) || (['n1', 'rnd', 'po'].every(k => ks.includes(k)) && !G.po.seeds.E.concat(G.po.seeds.W).includes(u)), `목적지 ${ks.join(',')}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
