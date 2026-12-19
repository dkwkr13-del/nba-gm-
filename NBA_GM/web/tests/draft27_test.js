// 2027 실제 유망주 클래스(real.js realClass27) + 드래프트 시즌 흐름(draftmock.js) + 해외 유망주 국적 이름(engine.js natName) 테스트
// 실행: node NBA_GM/web/tests/draft27_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], NW = [], s0 = say; say = function (t, ...a) { NW.push(t); return s0(t, ...a); }; const ok = (id, c, n) => out.push([id, !!c, n || '']), vs = c => c.map(p => p.board).sort((a, b) => b - a).map(v => v.toFixed(9)).join();
    // D1 실제 클래스: 상위 60명 = 합의 순위 그대로 · 실명·나이·포지션 · p.real 없음(현역 코드 경로 차단) · 빅보드 값 집합 불변 · 주 난수 미사용
    previewLeague(4242, 'real'); const c = G.scout, top = c.slice(0, D27.length);
    const order = top.every((p, i) => p.name === D27[i][0] && p.age === (REALDATA.d27 && REALDATA.d27[D27[i][0]] && REALDATA.d27[D27[i][0]].bd ? clamp(bioAgeOn(REALDATA.d27[D27[i][0]].bd, 2027, 2, 1), 18, 24) : D27[i][7]) && p.gpos === D27[i][1] && p.pros && p.pros.mk === i + 1 && !p.real && !!p.overseas === !!D27[i][6]);
    const jok = c.find(p => p.name === 'Stefan Joksimovic'), dash = c.find(p => /Dash Daniels/.test(p.name));
    ok('D1', order && jok && jok.cty === '슬로베니아' && regOf(jok) === '유럽' && dash && regOf(dash) === '아시아·기타' && typeof D27_SRC === 'string' && /ESPN/.test(D27_SRC), `상위 ${D27.length}명 순서·실명 ${order}`);
    { const s0 = RNG.s; G.year = 0; const a = makeClass(0), s1 = RNG.s; RNG.s = s0; const b2 = realClass27(makeClass(0)), s2 = RNG.s;
      ok('D2', vs(a) === vs(b2) && s1 === s2 && a.length === b2.length, `빅보드 값 집합 같음 ${vs(a) === vs(b2)} · 난수 상태 같음 ${s1 === s2}`); }
    // D3 이후 클래스는 생성(실명 없음) · 해외 생성 선수는 지역에 맞는 국적·이름, 국내는 국적 없음
    { const N27 = new Set(D27.map(r => r[0])), EU = new Set(NAT['유럽'].map(r => r[0])), AS = new Set(NAT['아시아·기타'].map(r => r[0])); let bad = 0, nOv = 0;
      for (let y = 1; y <= 4; y++) for (const p of makeClass(y)) { if (N27.has(p.name) || p.pros) bad++; if (p.overseas) { nOv++; if (!(regOf(p) === '유럽' ? EU : AS).has(p.cty)) bad++; } else if (p.cty) bad++; }
      ok('D3', !bad && nOv > 40, `위반 ${bad} · 해외 ${nOv}명`); }
    // D4 클래스 평가: 상위 10명 평균 기준 · 꼬리표
    { const mk = (v, n = 12) => Array.from({ length: n }, (_, i) => ({ board: v - i * .01, arch: 'RP-13', overseas: false })), g = v => clsGrade(mk(v)).g;
      const big = mk(81); for (let i = 0; i < 6; i++) big[i].arch = [...BIGS][0]; const ov = mk(81); ov[0].overseas = ov[1].overseas = true;
      ok('D4', g(86) === '역대급' && g(84) === '풍년' && g(81) === '평년' && g(77.8) === '약체' && g(76) === '역대 최약' && clsGrade(big).tags.includes('빅맨 풍년') && clsGrade(ov).tags.includes('해외파 강세') && clsGrade(mk(80, 5)) === null, '등급 경계·꼬리표'); }
    // 시즌 중으로 이동
    previewLeague(7, 'gen'); startGame(3, 7); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S && G.S.day >= 40) && n++ < 3000) stepOne();
    // D5 모의 드래프트: 값 집합 불변 · ▲▼ = 이전 순위 − 새 순위 · 주 난수 미사용 · 같은 상태면 같은 결과 · 숨은 값 노출 없음
    { const cls = G.scout, v0 = vs(cls), snap = JSON.stringify(G.scout.map(p => [p.id, p.board])), rs = RNG.s, pr = new Map(cls.slice().sort((a, b) => b.board - a.board).map((p, i) => [p.id, i + 1]));
      const nw = NW.length; mockUpdate(3); const d1 = cls.map(p => p.id + ':' + p.board).join(), mv = cls.filter(p => p.mkD).length, L6 = cls.filter(p => pstLine(p)).map(p => [pstLine(p).z - p.en0, p.mkD]);
      const consist = cls.every((p, i) => p.mkR === i + 1 && p.mkD === pr.get(p.id) - (i + 1)), txt = NW.slice(nw).join(' ');
      G.L6 = L6; mockUpdate(3); const d2 = cls.map(p => p.id + ':' + p.board).join();
      ok('D5', vs(cls) === v0 && consist && RNG.s === rs && d1 === d2 && mv > 10 && /모의 드래프트\]/.test(txt) && !/잠재|정점|OVR|peak/.test(txt) && G.mock && G.mock.K === 3, `움직인 선수 ${mv} · ${txt.slice(0, 80)}`); }
    // D6 시즌 기록이 좋으면 오른다(평균적으로): 기록 신호와 순위 변화의 상관이 양수
    { const L = G.L6, m = i => L.reduce((s, x) => s + x[i], 0) / L.length, mx = m(0), my = m(1);
      const cov = L.reduce((s, x) => s + (x[0] - mx) * (x[1] - my), 0); ok('D6', cov > 0 && L.length > 50, `n ${L.length} · 공분산 ${cov.toFixed(1)}`); }
    // D7 얼리 엔트리 철회: 21세 이하·빅보드 46~90위만, 클래스에서 빠지고 G.eeRet로 · 같은 해 두 번 안 함
    { const cls = G.scout, rk = new Map(cls.map((p, i) => [p, i + 1])), n0 = cls.length; G.ee = null; G.eeRet = []; eeWithdraw(cls); const W = G.eeRet.slice();
      const okW = W.every(p => p.age <= 21 && rk.get(p) >= 46 && rk.get(p) <= 90 && !cls.includes(p)) && cls.length === n0 - W.length; eeWithdraw(cls);
      ok('D7', W.length >= 1 && okW && G.eeRet.length === W.length && G.ee.n === W.length, `철회 ${W.length}명`);
      // D8 다음 해 복귀: 한 살 많아지고 현재 기량은 성장(정점 이하), 관측 오차 갱신, 새 시즌 기록, 실명 유망주는 지난 순위 표시 제거
      const before = W.map(p => [p, p.age, p.ovr, pstLine(p) ? pstLine(p).pts : null]); if (W[0]) W[0].pros = { mk: 50, reg: '대학', col: 'X', lg: 'Y' };
      const nx = makeClass(G.year + 1); nx.forEach(p => p.draftYear = G.year + 1); eeReturn(nx);
      const back = before.every(([p, a, o]) => nx.includes(p) && p.age === Math.min(24, a + 1) && p.ovr >= Math.min(o - 3, p.peak) - 1e-9 && p.ovr <= Math.max(o, p.peak) + 1e-9 && p.eeBack && p.draftYear === G.year + 1 && p.sig === P.EST_SIG[p.age] + (p.overseas ? 2 : 0));
      ok('D8', (G.D8 = before.map(([p, a, o]) => [nx.includes(p), p.age, a, +p.ovr.toFixed(1), +o.toFixed(1), +p.peak.toFixed(1), p.eeBack, p.draftYear, G.year + 1, p.sig, P.EST_SIG[p.age]])) && back && !G.eeRet.length && (!W[0] || W[0].pros.mk === null) && nx.indexOf(W[0]) >= 0, `복귀 ${W.length}명` + (back ? '' : ' ' + JSON.stringify(G.D8)).slice(0, 300)); }
    // D9 버스트 우려: 상위 10명 중에서만, 한 해 한 번, 이유 표시, 숨은 값 노출 없음
    { const cls = G.scout; let hit = null, txt = ''; for (let k = 0; k < 40 && !hit; k++) { G.bustW = null; cls.forEach(p => delete p.bust); const y = cls[0].draftYear; cls.slice(0, 10).forEach((p, i) => { if (i === (k % 10)) p.cmb = { y, med: 'major', gr: 0 }; else delete p.cmb; }); const nw = NW.length; bustWarn(cls); hit = cls.find(p => p.bust === y); txt = NW.slice(nw).join(' '); }
      const twice = (() => { const nw = NW.length; bustWarn(cls); return NW.length === nw; })(); delete G.L6;
      ok('D9', hit && cls.indexOf(hit) < 10 && /버스트 우려/.test(txt) && /메디컬/.test(txt) && !/잠재|정점|OVR/.test(txt) && twice, txt.slice(0, 90)); }
    // D10 세이브 왕복
    { G.eeRet = [G.scout[0]]; const G2 = JSON.parse(JSON.stringify({ eeRet: G.eeRet, mock: G.mock, ee: G.ee })); ok('D10', G2.eeRet[0].id === G.scout[0].id && G2.mock.K === 3, '세이브 왕복'); G.eeRet = []; }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
