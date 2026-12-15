// 경기센터 테스트 (gamecenter.js + engine.js boxFor/playGame + app.js boxModal)
// 실행: node NBA_GM/web/tests/gamecenter_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; const u = me(); let n = 0;
    while (G.phase !== 'reg' && n++ < 400) stepOne();
    const snapReg = JSON.stringify(G), rsReg = RNG.s; const freshReg = () => { G = JSON.parse(snapReg); RNG.s = rsReg; G.easy = true; UI.modal = null; };
    // 한 시즌을 돌리며 우리 경기 기록을 모두 모은다(userLog는 최근 30경기만 보관)
    freshReg(); const games = []; let seen = 0, k = 0;
    while (G.phase === 'reg' && G.S.day < 82 && k++ < 900) { stepOne(); const L = G.userLog, last = L.length ? L[L.length - 1].day : -1; for (const g of L) if (g.day >= seen) games.push(g); seen = last + 1; }
    const snapEnd = JSON.stringify(G), rsEnd = RNG.s; const toPO = () => { G = JSON.parse(snapEnd); RNG.s = rsEnd; G.easy = true; UI.modal = null; let j = 0; while (G.phase !== 'po' && j++ < 400) stepOne(); poRound(3); };   // 플레이오프는 라운드 공개 직전에 치르므로 여기서 4라운드를 미리 치른다(공개는 안 함)
    // G1 리그 평균 슈팅·수비 기록이 B-Ref 2025-26 평균 근처
    { const T = { fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0, stl: 0, blk: 0, tov: 0, pts: 0 }; for (const p of allPlayers()) if (p.ss) for (const f in T) T[f] += p.ss[f] || 0;
      const N = 30 * 82, a = f => T[f] / N, fg = T.fgm / T.fga, tp = T.tpm / T.tpa, ft = T.ftm / T.fta;
      const okk = Math.abs(a('fga') - 89.1) < 3.5 && Math.abs(a('tpa') - 37) < 3.5 && Math.abs(a('fta') - 23.5) < 3 && Math.abs(fg - .471) < .015 && Math.abs(tp - .36) < .015 && Math.abs(ft - .783) < .03 && Math.abs(a('stl') - 8.4) < 1 && Math.abs(a('blk') - 4.8) < 1 && Math.abs(a('tov') - 14.5) < 1 && 2 * T.fgm + T.tpm + T.ftm === T.pts;
      ok('G1', okk, `팀당 FGA ${a('fga').toFixed(1)} · 3PA ${a('tpa').toFixed(1)} · FTA ${a('fta').toFixed(1)} · FG% ${fg.toFixed(3)} · 3P% ${tp.toFixed(3)} · FT% ${ft.toFixed(3)} · STL ${a('stl').toFixed(1)} BLK ${a('blk').toFixed(1)} TOV ${a('tov').toFixed(1)} (목표 89.1/37.0/23.5/.471/.360/.783/8.4/4.8/14.5)`); }
    // G2 박스 불변식: 출전 합 240(+연장 25)·선수별 득점 = 2×FGM + 3PM + FTM·성공 ≤ 시도·팀 득점 = 최종 점수
    { let bad = 0, nl = 0; for (const g of games) for (const [L, pts] of [[g.bh, g.ph], [g.ba, g.pa]]) { const s = gcSum(L); if (s.min !== 240 + 25 * g.ot || s.pts !== pts) bad++; for (const z of L) { nl++; if (2 * z.fgm + z.tpm + z.ftm !== z.pts || z.fgm > z.fga || z.tpm > z.tpa || z.ftm > z.fta || z.tpm > z.fgm || !Number.isInteger(z.min)) bad++; } }
      ok('G2', games.length === 82 && !bad, `우리 경기 ${games.length} · 선수 줄 ${nl} · 위반 ${bad}`); }
    // G3 쿼터 흐름은 엔진 결과와 일치: 쿼터 합 = 최종, 연장은 정규 동점, 클러치 역전은 3쿼터까지 진 쪽이 앞섬
    { const sum = (Q, o) => Q.reduce((a, c) => a + c, 0) + (o || 0); let bad = 0, ot = 0, fl = 0;
      const chk = (g, x, lo = 10) => { const q = g.q; if (sum(q.h, q.oth) !== g.ph || sum(q.a, q.ota) !== g.pa || q.h.some(v => v < lo) || q.a.some(v => v < lo)) bad++;
        if (x.ot) { ot++; if (sum(q.h) !== sum(q.a) || Math.sign(q.oth - q.ota) !== Math.sign(g.ph - g.pa)) bad++; }
        if (!x.ot && x.flip) { fl++; const W = g.ph > g.pa ? q.h : q.a, L = W === q.h ? q.a : q.h; if (W[0] + W[1] + W[2] >= L[0] + L[1] + L[2]) bad++; } };
      for (const g of games) chk(g, { ot: g.ot, flip: g.cl && g.cl.flip }, 6);   /* 실경기는 엔진이 센 쿼터 점수: 한 자릿수 쿼터도 드물게 나온다(리그 전체 시즌당 3~4번, 2026-12-15 측정). 분해 경로(합성)는 10점 이상 */
      for (let d = 0; d < 60; d++) { G.S.day = d; const ph = 100 + d % 17, pa = ph + (d % 2 ? 2 : -3); chk({ ph, pa, q: gcFlow(G.S, 3, 9, ph, pa, { ot: 0, flip: true }) }, { flip: true }); const p2 = 104 + d % 9, q2 = p2 + [-2, 3, 1][d % 3]; chk({ ph: p2, pa: q2, q: gcFlow(G.S, 3, 9, p2, q2, { ot: 1 }) }, { ot: 1 }); }
      ok('G3', !bad && fl >= 60 && ot >= 60, `실경기 ${games.length} + 합성 120 · 연장 ${ot} · 역전 ${fl} · 위반 ${bad}`); }
    // G4 주 난수 불변: 경기센터 분해(gcMins·gcLines·gcFlow)를 끄고 같은 시즌을 돌려도 점수·승패·난수 위치가 같다
    { const keep = [gcMins, gcLines, gcFlow]; freshReg(); let j = 0; while (G.phase === 'reg' && G.S.day < 40 && j++ < 900) stepOne(); const A = JSON.stringify(G.S.w) + G.lastDay.map(z => z.ph + '-' + z.pa).join(',') + '|' + RNG.s;
      freshReg(); gcMins = undefined; gcLines = undefined; gcFlow = undefined; j = 0; while (G.phase === 'reg' && G.S.day < 40 && j++ < 900) stepOne(); const B = JSON.stringify(G.S.w) + G.lastDay.map(z => z.ph + '-' + z.pa).join(',') + '|' + RNG.s; [gcMins, gcLines, gcFlow] = keep;
      ok('G4', A === B, `40경기일 점수·난수 위치 동일 ${A === B}`); }
    // G5 경기센터 화면: 스코어보드·쿼터·양 팀 전술·박스(STL~FT)·하이라이트·감독/팬·다음 경기·출처 문구, 숨은 수치 없음
    G = JSON.parse(snapEnd); G.easy = true; UI.started = true;
    { const g = G.userLog[G.userLog.length - 1]; UI.modal = { t: 'box', v: g.day }; render(); const m = document.querySelector('#modal .modal'), t = m.textContent;
      const has = ['경기센터', '1Q', '4Q', '합계', '양 팀 전술', 'STL', 'BLK', 'TOV', '3P', 'FT', '팀 합계', '성공률', '기록 하이라이트', '경기 후', '팬 반응', 'Basketball-Reference', '포제션 단위 경기 엔진'].filter(s => !t.includes(s));
      const hidden = /\b0\.\d{2,}\b|적합도 [+-]?\d|숙련 \d|OVR \d+\.\d/.test(t), rows = m.querySelectorAll('.gc-box').length;
      ok('G5', !has.length && !hidden && rows === 2 && document.documentElement.scrollWidth <= window.innerWidth + 1, `빠진 항목 [${has.join(',')}] · 숨은 수치 ${hidden} · 박스 표 ${rows} · 가로 넘침 없음`); }
    // G6 쿼터별로 다시 보기: 처음엔 0:0·박스 숨김 → 쿼터마다 누적 → 끝나면 최종 점수와 박스
    { const g = G.userLog[G.userLog.length - 1]; UI.modal = { t: 'box', v: g.day }; render(); document.querySelector('[data-a=gcq]').click();
      const t0 = document.querySelector('#modal .modal').textContent, box0 = document.querySelectorAll('.gc-box').length; let steps = 0, okc = true;
      while (document.querySelector('[data-a=gcq]') && UI.modal.qs < 4 + (g.ot ? 1 : 0) && steps++ < 6) { document.querySelector('[data-a=gcq]').click(); const qs = UI.modal.qs, cum = s => g.q[s].slice(0, Math.min(4, qs)).reduce((a, c) => a + c, 0) + (qs > 4 ? g.q[s === 'h' ? 'oth' : 'ota'] : 0);
        const big = [...document.querySelectorAll('#modal .bignum')].map(e => +e.textContent); if (big[0] !== cum('a') || big[1] !== cum('h')) okc = false; }
      const box1 = document.querySelectorAll('.gc-box').length;
      ok('G6', box0 === 0 && /경기 전/.test(t0) && okc && box1 === 2 && steps === 4 + (g.ot ? 1 : 0), `시작 박스 숨김 ${box0 === 0} · 쿼터 ${steps}단계 누적 점수 일치 ${okc} · 종료 후 박스 ${box1}`); }
    // G7 감독 코멘트·팬 반응·하이라이트는 기록과 일치(승패·연장·30점)
    { let bad = 0, hl30 = 0, n30 = 0; for (const g of G.userLog) { const F = gcFacts(g, u), c = gcPost(g)[0], f = gcFan(g), H = gcHighlights(g);
        if (F.win && /(놓쳤|내줬|모자랐|변명의 여지|못 했)/.test(c)) bad++; if (!F.win && /(버텨 냈|뒤집었|넘겼습니다|우리 경기였|준비한 대로)/.test(c)) bad++;
        if (g.ot && !/연장/.test(c)) bad++; if (!F.win && /승리/.test(f) && !/연패/.test(f)) bad++;
        for (const z of g.bh.concat(g.ba)) if (z.pts >= 30) { n30++; if (H.some(h => h.includes(z.n) && h.includes(z.pts + '점'))) hl30++; } }
      ok('G7', !bad && hl30 >= n30 * .9, `불일치 ${bad} · 30점 이상 ${n30}건 중 하이라이트 ${hl30}`); }
    // G8 선수 카드: 이번 시즌 야투·3점·자유투 성공률(게임 내 기록)
    { const p = G.teams[u].filter(z => z.ss && z.ss.g).sort((a, c) => c.ss.pts - a.ss.pts)[0]; G.phase = 'reg'; UI.modal = { t: 'player', v: p.id }; render(); const t = document.querySelector('#modal').textContent;
      ok('G8', /이번 시즌 \(게임 내 기록\)/.test(t) && /야투 \d+\.\d%/.test(t) && /3점 \d+\.\d%/.test(t) && /자유투 \d+\.\d%/.test(t), `${p.name}: ${(t.match(/이번 시즌 \(게임 내 기록\)[^]*?턴오버 [\d.]+/) || [''])[0]}`); }
    // G9 이전 세이브 경기(쿼터·슈팅 기록 없음)도 오류 없이 예전 열로 표시
    { const g = JSON.parse(JSON.stringify(G.userLog[0])); delete g.q; delete g.ot; delete g.cl; delete g.th; delete g.ta; for (const z of g.bh.concat(g.ba)) for (const f of ['fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'stl', 'blk', 'tov']) delete z[f];
      g.day = 999; G.userLog.push(g); UI.modal = { t: 'box', v: 999 }; let e = null; try { render(); } catch (x) { e = x.message; } const t = document.querySelector('#modal').textContent;
      ok('G9', !e && /쿼터 기록 이전 세이브/.test(t) && /PTS/.test(t) && !/STL/.test(t), `오류 ${e} · 예전 표시`); G.userLog.pop(); UI.modal = null; }
    // G10 저장 왕복: 경기 기록 확장 필드 보존, 구조 검증 통과
    { const g2 = JSON.parse(JSON.stringify(G)), v = validateSave(g2), L = g2.userLog[g2.userLog.length - 1];
      ok('G10', !v.length && L.q && L.q.h.length === 4 && L.bh[0].fga != null && L.th && L.th.off, `검증 오류 ${v.length} · 쿼터·슈팅·전술 보존`); }
    // ── 플레이오프 경기센터 ──
    // G11 플레이오프는 같은 상태에서 다시 돌려도 결과·경기 점수가 같고, 주 난수 위치를 바꾸지 않는다
    //     (박스 출전 분이 피로(fatigue.js)로 다음 경기에 이어지므로 박스는 이제 시뮬레이션의 일부 — 끄고 비교하지 않는다)
    { toPO(); const A = JSON.stringify(G.po.series.map(z => [z.w, z.x, z.y, z.games.map(g => g.slice(0, 3))])) + '|' + RNG.s;
      G = JSON.parse(snapEnd); RNG.s = rsEnd; let j = 0; while (G.phase !== 'po' && j++ < 400) stepOne(); const r0 = RNG.s; poRound(3); const r1 = RNG.s;
      const B = JSON.stringify(G.po.series.map(z => [z.w, z.x, z.y, z.games.map(g => g.slice(0, 3))])) + '|' + RNG.s;
      ok('G11', A === B && r0 === r1, `시리즈 ${G.po.series.length}개 결과·점수 재현 ${A === B} · 주 난수 위치 보존 ${r0 === r1}`); }
    toPO(); const snapPO = JSON.stringify(G);
    // G12 플레이오프 박스 불변식: 출전 합 240/265·9명 이하·득점 분해, 라운드별 선수 플레이오프 기록 합 = 그 라운드 실제 점수 합
    { let bad = 0; for (const g of G.poLog) for (const [L, pts] of [[g.bh, g.ph], [g.ba, g.pa]]) { const t = gcSum(L); if (t.min !== 240 + 25 * g.ot || t.pts !== pts || L.length > 9) bad++; for (const z of L) if (2 * z.fgm + z.tpm + z.ftm !== z.pts) bad++; }
      const rs = [0, 1, 2, 3].map(r => G.po.series.filter(z => z.round === r).reduce((a, z) => a + z.games.reduce((b, g) => b + g[1] + g[2], 0), 0)), ps = [0, 1, 2, 3].map(r => allPlayers().reduce((a, p) => a + (p.ps && p.ps[r] ? p.ps[r].pts : 0), 0));
      const mine = G.po.series.filter(z => z.w === u || z.l === u).reduce((a, z) => a + z.x + z.y, 0);
      ok('G12', !bad && G.poLog.length === mine && rs.join() === ps.join() && G.po.series.every(z => z.lead), `우리 플레이오프 경기 ${G.poLog.length}/${mine} · 위반 ${bad} · 라운드 점수 합 ${rs.join('/')} = 선수 기록 ${ps.join('/')}`); }
    // G13 경기별 공개: 치르기 전엔 시리즈·경기센터·선수 플레이오프 기록이 없고, 한 경기일 진행 뒤 바로 보인다. 플레이오프 박스는 개인 기록 소식을 내지 않는다
    { G = JSON.parse(snapEnd); RNG.s = rsEnd; G.easy = true; UI.started = true; let j = 0; while (G.phase !== 'po' && j++ < 400) stepOne(); const inPO = G.po.seeds.E.concat(G.po.seeds.W).includes(u);
      UI.modal = { t: 'series', v: 0 }; render(); const s0 = document.querySelector('#modal').textContent.length; UI.modal = { t: 'box', v: 'p0' }; render(); const b0 = document.querySelector('#modal').textContent.length;
      const n0 = G.news.length; stepOne(); const sid = G.poLog.length ? G.poLog[0].sid : 0, star = G.teams[u].slice().sort((a, c) => (c.ps && c.ps[0] ? c.ps[0].pts : 0) - (a.ps && a.ps[0] ? a.ps[0].pts : 0))[0];
      UI.modal = { t: 'series', v: sid }; render(); const s1 = document.querySelector('#modal').textContent.length; UI.modal = { t: 'box', v: 'p0' }; render(); const b1 = document.querySelector('#modal').textContent.length; UI.modal = { t: 'player', v: star.id }; render(); const c1 = /플레이오프 \(게임 내 기록\)/.test(document.querySelector('#modal').textContent);
      const hot = G.news.slice(n0).filter(z => /폭발|트리플더블/.test(z.txt)).length; UI.modal = null;
      ok('G13', s0 === 0 && b0 === 0 && s1 > 100 && (!inPO || (b1 > 100 && c1 && G.poLog.length === 1)) && hot === 0, `치르기 전 시리즈 ${s0}자·경기 ${b0}자 → 1경기일 뒤 시리즈 ${s1}자·경기센터 ${b1}자·선수 기록 ${c1} · 개인 기록 소식 ${hot}`); }
    G = JSON.parse(snapPO);
    // G14 시리즈 화면: 경기 수만큼 행·우리 경기는 경기센터로 연결·주요 선수·로테이션, 서사 태그는 기록과 일치
    { G = JSON.parse(snapPO); G.easy = true; UI.started = true; G.poShown = 4; G.phase = 'po'; let bad = 0;
      for (const z of G.po.series) { const T = poTags(z); if (T.includes('스윕') !== (z.y === 0) || T.includes('7차전') !== (z.x + z.y === 7)) bad++; }
      const sid = G.poLog.length ? G.poLog[0].sid : G.po.series.findIndex(z => z.round === 0), sz = G.po.series[sid]; UI.modal = { t: 'series', v: sid }; render(); const m = document.querySelector('#modal .modal'), t = m.textContent;
      const rows = m.querySelectorAll('tr[data-a=box]').length, mineN = G.poLog.filter(z => z.sid === sid).length; m.querySelector('tr[data-a=box]') && m.querySelector('tr[data-a=box]').click(); const toBox = !mineN || (UI.modal.t === 'box' && /플레이오프/.test(document.querySelector('#modal').textContent));
      ok('G14', !bad && rows === mineN && /주요 선수/.test(t) && (!mineN || /우리 시리즈 운영/.test(t)) && toBox && !/\b0\.\d{2,}\b/.test(t), `태그 불일치 ${bad} · 경기 행 ${sz.x + sz.y}·연결 ${rows}/${mineN} · 경기센터 이동 ${toBox}`); }
    // G15 플레이오프 감독 코멘트·팬 반응은 시리즈 상황과 일치(탈락·시리즈 승리·탈락 위기)
    { let bad = 0, n = 0; for (const g of G.poLog) { const [m, o] = poMy(g, u), c = gcPost(g)[0], f = gcFan(g); n++;
        if (m === 4 && !/시리즈를 끝냈/.test(c)) bad++; if (o === 4 && !/시즌이 여기서 끝/.test(c)) bad++; if (o === 3 && m < 4 && !/질 수 없습니다/.test(c)) bad++; if (o === 4 && !/탈락/.test(f)) bad++; }
      ok('G15', !bad, `플레이오프 우리 경기 ${n} · 불일치 ${bad}`); }
    // G16 저장 왕복: 플레이오프 기록(poLog·시리즈 주요 선수·선수 라운드 기록) 보존, 구조 검증 통과
    { const g2 = JSON.parse(JSON.stringify(G)), v = validateSave(g2); ok('G16', !v.length && Array.isArray(g2.poLog) && g2.po.series[0].lead, `검증 오류 ${v.length} · poLog ${g2.poLog.length} · 주요 선수 보존`); }
    // G17 슛 품질 카드: 우리 경기 기록에 팀별 야투 기대 득점(xp)이 남고 경기센터에 보인다(정규·플레이오프)
    { const L = G.userLog.concat(G.poLog || []).filter(g => g.xp), g = L[L.length - 1]; let html = '';
      if (g) { UI.modal = { qs: null }; html = g.po ? '' : boxModal(g.day); }
      const okX = L.length && L.every(g => g.xp.length === 2 && g.xp.every(v => v > 30 && v < 150)), okH = !g || g.po || (/슛 품질/.test(html) && (!g.lu || /주요 5인 조합/.test(html)));
      ok('G17', okX && okH, `기대 득점 기록 ${L.length}경기 · 최근 ${g ? g.xp.join(' / ') : '—'} · 카드 ${okH}`); }
    // G18 경기 중 전술 조정 카드: 우리 경기 기록에 쿼터 끝 감독 조정(ad)이 남고 경기센터에 보인다
    { const U = G.userLog.filter(g => g.bh), L = U.filter(g => g.ad), g = L[L.length - 1]; let html = '';
      if (g) { UI.modal = { qs: null }; html = boxModal(g.day); }
      const okA = L.every(g => g.ad.every(x => x.length === 8 && x[0] >= 0 && x[0] <= 2 && (x[1] === 0 || x[1] === 1))), okH = !g || /경기 중 전술 조정/.test(html);
      ok('G18', U.length && L.length && okA && okH, `조정 있는 우리 경기 ${L.length}/${U.length} · 형식 ${okA} · 카드 ${okH}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
