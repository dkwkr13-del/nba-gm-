// 서머리그·미지명 신인 시장·Exhibit 10 테스트: 보류·초청·시뮬(결정성·주 난수열 불변)·등급·독점 협상·경쟁 입찰·계약 규칙·캠프 평가·개막 정리·재정·저장·화면
// 실행: node NBA_GM/web/tests/summer_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const toDraftEnd = (team = 4) => { previewLeague(7, 'real'); startGame(team, 7); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); while (G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); return me(); };
    const snap = JSON.stringify(G === undefined ? null : null);
    let u = toDraftEnd(); const S0 = G.sl, ud = G.fa.filter(isUdfa);
    // S1 드래프트 직후: 미지명 신인 전원 보류, AI 오프시즌 FA·투웨이가 데려가지 않음
    ok('S1', S0 && S0.st === 'inv' && ud.length >= 20 && ud.every(p => p.slHold) && !allPlayers().some(p => p.udfa === G.year - 1) && !Object.values(G.tw).flat().some(p => p.udfa === G.year - 1) && G.inbox.some(m => /서머리그 초청/.test(m.title)),
      `미지명 ${ud.length}명 보류, AI 로스터·투웨이 0명`);
    // S2 초청: 최대 4명, 취소 가능, 계약 아님
    { const top = ud.slice().sort((a, c) => c.est - a.est); const rs = top.slice(0, 5).map(p => slInvite(p.id, true)); const c1 = slInvite(top[0].id, false); slInvite(top[0].id, true);
      ok('S2', rs.slice(0, 4).every(r => r.ok) && !rs[4].ok && c1.ok && S0.inv[u].length === 4 && top.slice(0, 4).every(p => G.fa.includes(p)), `4명 초청 OK, 5번째 거절, 취소·재초청`); }
    // S3 시뮬: 주 난수열 불변·결정적(같은 상태에서 다시 돌려도 같은 결과)·5경기·우리 루키 출전
    const pre = JSON.stringify(G), r0 = RNG.s; slSim(); const S = G.sl, box1 = JSON.stringify(S.box);
    { const keep = G; G = JSON.parse(pre); slSim(); const same = JSON.stringify(G.sl.box) === box1; G = keep;
      const rk = G.teams[u].filter(p => p.draftYear === G.year - 1 && p.pick), allG = Object.values(S.box).every(a => a.g >= 1 && a.g <= SL_GAMES + 1);
      const gp = Object.values(S.rec).map(r => r[0] + r[1]), fin = S.games.find(x => x.k === 'final'), fw = fin && (fin.pa > fin.pb ? fin.a : fin.b);
      ok('S3', RNG.s === r0 && same && allG && S.games.length === 76 && gp.filter(n => n === 6).length === 2 && gp.filter(n => n === 5).length === 28 && rk.every(p => S.box[p.id]) && S.mvp != null && S.champ === fw && S.games.every(x => x.pa !== x.pb),
        `난수열 불변, 재실행 동일(${same}), 4경기 + 준결승·결승/순위전(팀당 5경기, 결승 두 팀 6경기), 우리 루키 ${rk.length}명 출전, 우승 = 결승 승자`); }
    // S3b 실제 수준: 팀 평균 득점(2026 라스베이거스 90.7) · 상위 지명은 몇 경기 뛰고 휴식(실제 로터리 평균 약 4경기) · 초청 선수는 끝까지
    { const pts = S.games.flatMap(x => [x.pa, x.pb]), avgP = pts.reduce((a, x) => a + x, 0) / pts.length, gOf = f => { const L = Object.entries(S.box).map(([id, a]) => [findPlayer(+id) || G.fa.find(q => q.id === +id), a]).filter(([p]) => p && f(p)); return L.reduce((x, [, a]) => x + a.g, 0) / Math.max(1, L.length); };
      const lot = gOf(p => p.draftYear === G.year - 1 && p.pick && p.pick <= 14), inv = gOf(p => p.team == null);
      const hv = summerHtml(); ok('S3b', avgP >= 86 && avgP <= 96 && lot >= 3 && lot <= 4.6 && inv >= 4.5 && /우리 경기/.test(hv) && /결승/.test(hv), `팀 평균 ${avgP.toFixed(1)}점 · 로터리 신인 평균 ${lot.toFixed(1)}경기 · 초청 선수 ${inv.toFixed(1)}경기`); }
    // S4 기록 수준: 1라운드 루키 > 2라운드 > 미지명 (평균 득점), MVP 기록 현실적
    { const avg = f => { const L = Object.entries(S.box).map(([id, a]) => [findPlayer(+id), a]).filter(([p]) => p && f(p)); return L.reduce((x, [, a]) => x + a.pts / a.g, 0) / Math.max(1, L.length); };
      const a1 = avg(p => p.pick && p.pick <= 30 && p.draftYear === G.year - 1), a2 = avg(p => p.pick > 30 && p.draftYear === G.year - 1), a3 = avg(p => p.udfa === G.year - 1), m = S.box[S.mvp];
      ok('S4', a1 > a2 && a2 > a3 && m.pts / m.g >= 16 && m.pts / m.g <= 34, `평균 득점 1R ${a1.toFixed(1)} > 2R ${a2.toFixed(1)} > 미지명 ${a3.toFixed(1)}, MVP ${(m.pts / m.g).toFixed(1)}점`); }
    // S5 AI 초청: 하위 팀이 더 많이, 한 선수는 한 팀만
    { const all = Object.values(S.inv).flat(), byW = [...Array(30).keys()].filter(t => t !== u).sort((a, c) => G.wins[a] - G.wins[c]), lo = byW.slice(0, 5).reduce((a, t) => a + (S.inv[t] || []).length, 0), hi = byW.slice(-5).reduce((a, t) => a + (S.inv[t] || []).length, 0);
      ok('S5', new Set(all).size === all.length && lo > hi, `중복 초청 없음, 하위 5팀 ${lo}명 > 상위 5팀 ${hi}명`); }
    // S6 효과: 참가자 추정치가 관측 경기력 쪽으로 이동(±3 이내), 성장 보너스 표식(MVP라고 잠재가 오르지는 않음)
    { const ids = Object.keys(S.box).map(Number), ps = ids.map(findPlayer).filter(Boolean), mv = findPlayer(S.mvp);
      ok('S6', ps.every(p => p.sl && p.sl.y === G.year) && mv.slRb === 1 && ps.some(p => p.slRb === .5), `참가 ${ps.length}명 기록 저장, MVP 성장 보너스 1, 돌풍 .5 표식`); }
    // S7 Phase 4.5: 등급 부여, AI는 자기 초청 선수와 먼저 계약(Poor는 제안 없음), 우리 초청 선수는 독점 기간 동안 보류
    { const rs = Object.entries(S.res), mine = rs.filter(([, r]) => r.t === u), ai = rs.filter(([, r]) => r.t !== u);
      ok('S7', rs.every(([, r]) => ['elite', 'strong', 'avg', 'poor'].includes(r.g)) && ai.filter(([, r]) => r.g === 'poor').every(([, r]) => !r.out) && ai.filter(([, r]) => r.g === 'elite' || r.g === 'strong').every(([, r]) => r.out || (G.teams[r.t].length + e10Of(r.t).length >= E10_ROSTER && twOf(r.t).length >= TW_MAX)) &&   /* 규칙 자체를 본다: 엘리트·스트롱 자기 초청은 자리가 있으면 계약(평균 등급은 60% 해시라 0건인 해도 있다) */ mine.every(([id]) => { const p = G.fa.find(q => q.id === +id); return !p || p.slHold; }) && S.win,
        `등급 ${rs.length}명, AI 계약 ${ai.filter(([, r]) => r.out).length}건(Poor 0), 우리 초청 ${mine.length}명 독점 보류`); }
    // S8 계약 규칙: Elite는 E10 거절·같은 제안 같은 답, 최저 2년은 수락 / Strong은 E10 거절(독점이면 일부 수락) / 타 팀 독점 중엔 불가
    { const [id] = Object.entries(S.res).find(([, r]) => r.t === u); const p = G.fa.find(q => q.id === +id); S.res[id].g = 'elite'; S.res[id].out = null; p.slHold = true;
      const a = udfaSign(+id, 'e10'), a2 = udfaSign(+id, 'e10'); while (G.teams[u].length >= 15) G.teams[u].pop(); const n0 = G.teams[u].length, c = udfaSign(+id, 'std');
      const other = G.fa.find(q => isUdfa(q) && !S.res[q.id]); let blocked = true; if (other) { S.res[other.id] = { t: (u + 1) % 30, g: 'avg', out: null }; other.slHold = true; blocked = !udfaSign(other.id, 'e10').ok; other.slHold = false; delete S.res[other.id]; }
      ok('S8', !a.ok && !a2.ok && a.msg === a2.msg && /보장/.test(a.msg) && c.ok && G.teams[u].length === n0 + 1 && p.years === 2 && near(p.sal, P.MINSAL * price(G.year)) && S.res[id].out.kind === 'std' && blocked,
        `Elite: E10 거절(반복 동일), 2년 보장 수락 → 로스터 ${n0 + 1}명; 타 팀 독점 중 차단(${blocked})`); }
    function near(a, c, e = 1e-9) { return Math.abs(a - c) < e; }
    // S9 Exhibit 10: 페이롤 미산입, findPlayer, 21인 한도
    { let q = G.fa.find(x => isUdfa(x) && !x.slHold); const pay0 = payroll(u); const r = q ? udfaSign(q.id, 'e10') : { ok: false };
      const lim = (() => { const save = G.e10[u].slice(); while (G.teams[u].length + G.e10[u].length < E10_ROSTER) G.e10[u].push({ id: -G.e10[u].length - 1, e10: {} }); const x = G.fa.find(y => isUdfa(y) && !y.slHold); const rr = x ? udfaSign(x.id, 'e10') : { ok: false, msg: '21' }; G.e10[u] = save; return !rr.ok && /21/.test(rr.msg); })();
      ok('S9', r.ok && G.e10[u].includes(q) && near(payroll(u), pay0) && findPlayer(q.id) === q && q.e10 && lim, `E10 계약: 페이롤 불변, 정규+E10 ${E10_ROSTER}명 한도`); }
    // S10 FA 화면·직접 영입 차단: 오프시즌 서머리그 진행 중 미지명 신인은 서머리그 탭으로
    { const x = G.fa.find(isUdfa); const r = x ? signFA(x.id) : { ok: false, msg: '서머리그' }; ok('S10', !r.ok && /서머리그/.test(r.msg), r.msg); }
    // S11 독점 종료(오프시즌 4일차): 남은 선수 경쟁 입찰, 보류 해제, 저장·불러오기 뒤에도 화면 유지
    { while (G.phase === 'off' && G.t < SL_WIN_DAY) stepOne(); const held = G.fa.filter(p => p.slHold).length; const keep = G; G = JSON.parse(JSON.stringify(keep)); const h = summerHtml(); G = keep;
      ok('S11', !S.win && held === 0 && /계약 현황/.test(h) && S.log.some(l => /미지명 신인 계약/.test(l)), `보류 ${held}명, 저장 복원 후 화면 OK`); }
    // S12 캠프 평가(프리시즌 10일차) → 투웨이 전환 / 미결정은 개막 때 방출 + 장려금 재정 기록
    { while (G.phase !== 'pre') stepOne(); while (G.t < 19) stepOne(); const L = G.e10[u], nL = L.length; const gr = nL > 0 && L.every(p => p.e10.gr);
      let tw = { ok: true }; if (L.length >= 2) { while (twOf(u).length >= TW_MAX) twRelease(u, twOf(u)[0].id, true); tw = e10Move(u, L[0].id, 'tw'); }
      const left = G.e10[u].length, f0 = (G.fin.cur.e10 || 0); while (G.phase === 'pre') stepOne(); const f1 = G.fin.cur.e10 || 0;
      ok('S12', gr && tw.ok && G.e10[u].length === 0 && near(f1 - f0, left * E10_BONUS * price(G.year), 1e-6) && Object.values(G.e10).flat().length === 0 && G.inbox.some(m => /캠프 평가/.test(m.title)),
        `캠프 평가 ${nL}명, 투웨이 전환, 개막 방출 ${left}명 장려금 ${fmt(f1 - f0)}, AI 캠프 계약 0명 남음`); }
    // S13 성장 보너스 1회 소비: 다음 오프시즌 grow에서 slRb 0
    { const p = allPlayers().concat(G.fa).find(x => x.slRb); const had = !!p; if (p) { const s0 = RNG.s; grow(p, 0); RNG.s = s0; }
      ok('S13', had && !p.slRb, '서머리그 보너스는 다음 성장에 한 번만 반영'); }
    // S14 가상 리그도 동작, 옛 세이브(서머리그 없음)는 프리시즌 진입 시 보류 해제
    { previewLeague(3, 'fic'); startGame(2, 3); let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); while (G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); delete G.sl; startPre();
      ok('S14', G.fa.every(p => !p.slHold) && typeof summerHtml() === 'string', '서머리그 정보가 없는 세이브: 보류 해제, 화면 안내'); }
    return out;
  });
  // UI: 서머리그 탭 → 초청 → 시뮬 → 결과
  const p2 = await b.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await p2.click('[data-a=new][data-v=real]'); await p2.click('.tcard >> nth=12'); await p2.waitForSelector('.top');
  await p2.evaluate(() => { let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); while (G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); go('market', 'summer'); });
  await p2.click('[data-a=slinv][data-k=on] >> nth=0'); const inv = await p2.evaluate(() => G.sl.inv[me()].length);
  await p2.click('[data-a=slsim]'); const txt = await p2.textContent('.main');
  R.push(['UI', inv === 1 && /서머리그 결과/.test(txt) && /계약 현황/.test(txt), `초청 ${inv}명 → 시뮬 → 결과 화면`]);
  await p2.screenshot({ path: '/tmp/claude-0/s/903207424513/scratchpad/summer.png', fullPage: false });
  await b.close();
  for (const [id, pass, note] of R) console.log(pass ? 'PASS' : 'FAIL', id, note);
  console.log(errs.length ? 'ERR ' + errs.join(' | ') : 'no page errors'); console.log(`${R.filter(r => r[1]).length}/${R.length}`);
})();
