// 투웨이 계약 테스트: 50경기 한도·플레이오프 제외·G리그 기록·성장·전환·영입·방출·AI 슬롯 관리·결정성·저장·화면
// 실행: node NBA_GM/web/tests/twoway_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const allTW = () => [...Array(30).keys()].flatMap(t => twOf(t));
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false;
    const mine = twOf(me()), X = mine.slice().sort((a, b) => b.est - a.est)[0]; X.twMode = 'up';
    // W5 영입: 자격(경력 3년 이하) 검사·슬롯 한도·캡 미산입
    { while (twOf(me()).length > 1) twRelease(me(), twOf(me()).find(p => p !== X).id);
      const pay0 = payroll(me()), vet = G.fa.find(p => yosOf(p) > 3), r1 = vet ? twSign(me(), vet.id) : { ok: false };
      const el = G.fa.filter(p => twEligible(p)).sort((a, b) => b.est - a.est), n0 = mine.length; let last = null;
      for (const p of el) { if (twOf(me()).length >= TW_MAX) { last = twSign(me(), p.id); break; } twSign(me(), p.id); }
      ok('W5', !r1.ok && /자격/.test(r1.msg) && n0 === 1 && twOf(me()).length === TW_MAX && last && !last.ok && Math.abs(payroll(me()) - pay0) < 1e-9, `경력 ${vet ? yosOf(vet) : '?'}년 FA 거절(${r1.msg}); 슬롯 ${n0}→${twOf(me()).length}/3, 4번째 거절(${last && last.msg}); 페이롤 불변`); }
    // W1 고정: 정규 로스터를 15명으로 채운다 — 15명 미만인 날엔 투웨이 3명 합계 90경기 한도(TW_U15)가 따로 걸려, 경기 결과(부상·콜업)에 따라 X가 50경기 전에 막힐 수 있다(2026-12-14 포제션 보완 뒤 45/50으로 드러남)
    while (G.teams[me()].length < 15) G.teams[me()].push(makeFiller(me())); assignRoles(me());
    // 정규시즌 끝까지
    let n = 0, overLimitBox = 0, warn = 0; while (G.phase !== 'po' && n++ < 200) { stepOne();
      if (G.phase === 'reg' && (X.twG || 0) >= TW_GAMES) { const g = G.userLog[G.userLog.length - 1]; if (g && g.day > X.twDay) for (const L of [g.bh, g.ba]) if (L.some(l => l.id === X.id)) overLimitBox++; } }
    const ttl = G.inbox.map(m => m.title);
    // W1 50경기 한도 (콜업 고정 선수)
    ok('W1', X.twG === TW_GAMES && overLimitBox === 0 && ttl.some(t => t.includes(X.name) && t.includes('5경기 남음')) && ttl.some(t => t.includes(X.name) && t.includes('한도 도달')),
      `${X.name}: 현역 등록 ${X.twG}/${TW_GAMES}, 한도 뒤 박스스코어 등장 ${overLimitBox}회, 45·50경기 알림 ${ttl.filter(t => t.includes(X.name)).length}건`);
    // W2 G리그: 콜업되지 않은 날에 약 50경기, NBA 등록일과 합쳐 82 이하
    //    25경기 하한은 개막 전 계약 투웨이만 본다. 시즌 중 계약(출전 한도가 일할돼 50 미만)은 남은 G리그 일정이 짧다 — 예전 !p.gl0 조건은 설정하는 곳이 없어 아무도 빼지 못했다
    const tw = allTW(), gl = tw.map(p => p.gl ? p.gl.g : 0), both = tw.filter(p => (p.gl ? p.gl.g : 0) + (p.twG || 0) > 82);
    ok('W2', Math.min(...tw.filter(p => (p.twG || 0) < 5 && !(p.twLim < TW_GAMES)).map(p => p.gl ? p.gl.g : 0)) >= 25 && Math.max(...gl) <= 60 && !both.length,
      `G리그 경기수 평균 ${(gl.reduce((a, b) => a + b, 0) / gl.length).toFixed(1)} (범위 ${Math.min(...gl)}~${Math.max(...gl)}), NBA+G리그 82 초과 ${both.length}명`);
    // W11 플레이오프 출전 불가
    ok('W11', [...Array(30).keys()].every(t => twActive(G.S, t, 0).length === 0) && tw.every(p => !p.ss || p.ss.g <= p.twG), `정규시즌 종료 후 콜업 명단 0, 투웨이 NBA 출전 ≤ 등록일`);
    // W8 결정성: G리그 한 경기는 선수·날짜 해시로 결정
    { const p = tw[0], s0 = p.gl, r0 = RNG.s; p.gl = null; glGame(p, 30); const a = JSON.stringify(p.gl); p.gl = null; glGame(p, 30); const c = JSON.stringify(p.gl); p.gl = s0;
      ok('W8', a === c && RNG.s === r0, 'G리그 경기 결과 재현 가능, 주 난수열 불변'); }
    // W12 N11: AI 판단 함수가 실제 OVR·잠재를 읽지 않음
    { const src = [twAI, twOffseasonFill, twEligible, twActive, twMinStd, twReadyCheck].map(f => f.toString()).join('\n');
      ok('W12', !/\.ovr\b|\.peak\b|\.tc\b/.test(src), 'AI 콜업·전환·영입·NBA 준비 판정은 추정 OVR·관측 기록만 사용'); }
    // W4 정식 전환: 로스터 15명이면 거절, 자리 비우면 성공·캡 산입·슬롯 해방
    while (G.phase === 'po') stepOne();
    { while (G.draft && G.draft.i < 60) aiPickAt(G.draft.i); const ages = new Map(allTW().map(p => [p.id, [p.age, p.est]])); draftFinish();
      // W3 오프시즌: 나이 증가·성장 반영 (이전엔 투웨이가 나이를 먹지 않았음)
      const stay = allTW().filter(p => ages.has(p.id)), aged = stay.filter(p => p.age === ages.get(p.id)[0] + 1).length, dEst = stay.map(p => p.est - ages.get(p.id)[1]);
      ok('W3', stay.length && aged === stay.length && dEst.some(d => d !== 0), `남은 투웨이 ${stay.length}명 모두 나이 +1 (${aged}), 추정 OVR 변화 평균 ${(dEst.reduce((a, b) => a + b, 0) / dEst.length).toFixed(2)}`);
      // W7 AI 슬롯 관리·중복 없음
      const ids = Object.values(G.teams).flat().concat(allTW(), G.fa).map(p => p.id), aiN = [...Array(30).keys()].filter(t => t !== me()).map(t => twOf(t).length);
      const left = G.fa.filter(p => twEligible(p) && p.age <= 25 && p.est < 75 && !p.slHold).length, fillOk = aiN.every(k => k === TW_MAX) || left === 0;   /* 1차 채우기(서머리그 전, 채우기 시점 기준 나이+1 ≤ 26): 슬롯이 다 찼거나 자격 후보 소진 — 고정 인원 기준은 세계 상태에 따라 흔들려 의도(최대한 채움)로 바꿈 */
      ok('W7', new Set(ids).size === ids.length && aiN.every(k => k <= TW_MAX) && fillOk && aiN.reduce((a, b) => a + b, 0) >= 60 && allTW().every(p => p.tw && p.team != null),
        `AI 구단 투웨이 ${aiN.reduce((a, b) => a + b, 0)}명 (팀당 최대 ${Math.max(...aiN)}), 남은 자격 후보 ${left}명, 선수 ID 중복 없음`); }
    { let w = n = 0; while (G.phase === 'off' && n++ < 10) stepOne(); for (const m of pendingDecisions()) resolve(m.id, m.def);
      if (!twOf(me()).length) { const p = G.fa.find(q => twEligible(q)); twSign(me(), p.id); }
      const Y = twOf(me())[0], R = G.teams[me()]; while (R.length < 15) { const f = G.fa.find(q => !twEligible(q) && q.sal > 0) || G.fa[0]; if (!signFA(f.id).ok) R.push(makeFiller(me())); }
      const r1 = twConvert(me(), Y.id), pay0 = payroll(me()), worst = R.slice().sort((a, b) => a.est - b.est)[0]; waive(worst.id); const pay1 = payroll(me()); const r2 = twConvert(me(), Y.id);
      ok('W4', !r1.ok && r2.ok && R.includes(Y) && !twOf(me()).includes(Y) && !Y.tw && Math.abs(payroll(me()) - pay1 - Y.sal) < 1e-9 && Y.years === 2, `15명일 때 거절(${r1.msg}) → 방출 후 전환: ${r2.msg}`);
      // W6 방출 → FA
      if (!twOf(me()).length) twSign(me(), G.fa.find(q => twEligible(q)).id); const Z = twOf(me())[0]; if (Z) { const r = twRelease(me(), Z.id); ok('W6', r.ok && G.fa.includes(Z) && Z.team == null && !Z.tw, r.msg); } else ok('W6', false, '방출할 투웨이 없음'); }
    // W9 저장 호환: JSON 왕복 유지, G.tw 없는 옛 세이브는 빈 슬롯으로
    { const s = JSON.stringify(G), G0 = G; G = JSON.parse(s); const k = allTW().length; ensureTW(); const same = allTW().length === k; delete G.tw; ensureTW(); const empty = allTW().length === 0 && Object.keys(G.tw).length === 30; G = G0;
      ok('W9', same && empty, `저장 왕복 후 투웨이 ${k}명 유지, 옛 세이브(G.tw 없음) → 30팀 빈 슬롯`); }
    // W10 화면: 투웨이 카드·출전 한도·G리그 기록 표시, 숨은 값 없음
    { if (twOf(me()).length < 2) for (const p of G.fa.filter(q => twEligible(q)).slice(0, 2)) twSign(me(), p.id);
      const p = twOf(me())[0]; p.gl = { g: 10, min: 300, pts: 150, reb: 50, ast: 30 }; const h = twCard(), m = playerModal(p.id), fa = twFaCard();
      // "잠재력 재평가"는 성장 사건 이름(수치 비공개)이라 숨긴 값 노출이 아니다
      ok('W10', /투웨이 계약/.test(h) && pageRoster().includes(h) && /NBA 출전/.test(h) && h.includes('15.0점') && /G리그/.test(m) && /투웨이 후보/.test(fa) && !/잠재(?!력 재평가)|peak|실제 OVR/.test(h + m + fa) && h.includes(`<b>${ovrShow(p)}</b>`),
        '로스터 투웨이 카드(출전 한도·G리그 기록·운용·전환/방출), 선수 카드 G리그, FA 투웨이 후보 — 추정 OVR만 표시'); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
