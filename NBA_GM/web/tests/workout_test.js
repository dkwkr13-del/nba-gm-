// 개인 워크아웃 초청 테스트 (workout.js): 기간·8명 한도·에이전트 답신(며칠 뒤)·거절(예상 범위·6구단)·보고서·우리 평가 오차 감소·성향 단서·AI 워크아웃·드래프트 직전 정리·저장·결정성
// 실행: node NBA_GM/web/tests/workout_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const toReg = s => { previewLeague(s, 'real'); startGame(4, s); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 100) stepOne(); };
    const toPo = () => { let n = 0; while (G.phase !== 'po' && n++ < 400) stepOne(); };
    const pickTargets = () => G.scout.slice(14, 40).filter(p => !wkEntry(p.id)).slice(0, 9);
    // W0 기간: 정규시즌 중 거절, 플레이오프에 열림. AI 워크아웃 명단: 구단당 8명 이하, 선수당 6구단 이하, 우리 구단 없음
    toReg(4242); const pre = wkInvite(G.scout[20].id); toPo();
    const W = wkState(), cnt = {}, per = {}; for (const [pid, T] of Object.entries(W.ai || {})) { per[pid] = T.length; for (const t of T) cnt[t] = (cnt[t] || 0) + 1; }
    ok('W0', !pre.ok && /플레이오프/.test(pre.msg) && wkOpenNow() && Object.values(cnt).every(n => n <= WK_MAX) && Object.values(per).every(n => n <= WK_PLAYER_MAX) && !(G.user in cnt) && Object.keys(cnt).length >= 25,
      `정규시즌 초청 거절 · AI ${Object.keys(cnt).length}구단 · 구단당 최대 ${Math.max(...Object.values(cnt))} · 선수당 최대 ${Math.max(...Object.values(per))}`);
    // W1 초청: 8명까지, 9번째·중복 거절, 즉시 결과 없음(답 대기), 주 난수열 불변
    const T = pickTargets(), sd0 = {}; for (const p of T) sd0[p.id] = [p.sdN, p.sdC];
    const r0 = RNG.s, res = T.map(p => wkInvite(p.id)), dup = wkInvite(T[0].id);
    ok('W1', res.slice(0, 8).every(r => r.ok) && !res[8].ok && /8명/.test(res[8].msg) && !dup.ok && W.L.every(e => e.st === 'ask') && RNG.s === r0 && /소식함/.test(res[0].msg),
      `초청 8/8 · 9번째 "${res[8].msg.slice(0, 24)}…" · 중복 거절 · 난수 불변`);
    // 보고서 사이 평가가 엇갈리면 일부러 범위를 넓히므로(V 분산), 한 명 정도는 오차가 줄지 않을 수 있다
    // W2 답신·워크아웃: 며칠 뒤 수락/거절 소식 → 수락한 선수는 다시 며칠 뒤 보고서. 우리 평가의 현재 기량 오차가 줄어듦(같은 시점 워크아웃 제거 재계산과 비교)
    { let n = 0; const c0 = G.clock; while (G.phase === 'po' && W.L.some(e => e.st === 'ask' || e.st === 'set') && n++ < 30) stepOne();
      const done = W.L.filter(e => e.st === 'done'), no = W.L.filter(e => e.st === 'no'), rep = G.inbox.filter(m => /^워크아웃 보고: /.test(m.title)), ans = G.inbox.filter(m => /^워크아웃 (수락|거절): /.test(m.title));
      const first = Math.min(...done.map(e => e.due)) - c0;
      let red = 0, cmp = 0, rs = 0; for (const e of done) { const p = G.scout.find(x => x.id === e.pid), D = W.done[e.pid]; delete W.done[e.pid]; refineScout(G.scout, G.scoutT); const a = p.sdN, ac = p.sdC; W.done[e.pid] = D; refineScout(G.scout, G.scoutT); cmp++; if (p.sdN < a && p.sdC <= ac * 1.05) red++; rs += p.sdN / a; }
      ok('W2', done.length >= 5 && rep.length === done.length && ans.length === 8 && first >= 3 && red >= cmp - 1 && rs / cmp < .8 && rep.every(m => !/OVR|확률|ovr/.test(m.body) && /코치진 추정 범위/.test(m.body) && /시스템 적합도/.test(m.body)),
        `완료 ${done.length} · 거절 ${no.length} · 첫 보고까지 진행 ${first}회 · 오차 감소 ${red}/${cmp}(현재 기량 범위 평균 ×${(rs / cmp).toFixed(2)}) · 보고서 숨은 값 없음`); }
    // W3 에이전트 통제: 상위 3명은 예상 순번이 먼 구단(25번)을 거절, 가까운 구단(2번)은 거절 사유가 범위가 아님
    { const o = window.wkSlots, top = G.scout[0]; window.wkSlots = () => [25]; const far = wkAgent(top, 1); window.wkSlots = () => [2]; const near = wkAgent(top, 1); window.wkSlots = o;
      ok('W3', far && /범위/.test(far.why) && (!near || !/범위/.test(near.why)), `25번 구단 → "${far && far.why.slice(0, 22)}…" · 2번 구단 → ${near ? near.why.slice(0, 16) : '수락'}`); }
    // W4 선수당 6구단 한도
    { const p = G.scout[45], k = W.ai[p.id]; W.ai[p.id] = [0, 1, 2, 3, 5, 6].filter(t => t !== G.user).concat([7]).slice(0, 6); const r = wkAgent(p, 46); if (k) W.ai[p.id] = k; else delete W.ai[p.id];   /* 원래 방문 계획이 없던 선수면 항목을 지운다(undefined가 남으면 W8이 순회하다 멈춤) */
      ok('W4', r && /6개 구단/.test(r.why), r ? r.why.slice(0, 30) : '수락'); }
    // W5 인터뷰 성향 단서: 단서가 있으면 G.psObs에 '개인 워크아웃 면담' 출처로 남고, 없으면 남지 않음. 단서 축은 숨은 성격과 같은 방향
    { let okc = 0, all = 0, any = 0; for (const [pid, D] of Object.entries(W.done)) { all++; const L = (G.psObs || {})[pid] || [], o = L.find(x => x.src === '개인 워크아웃 면담'), p = G.scout.find(x => x.id === +pid), Tt = chTraits(p);
        if (D.clue) { any++; const ax = D.ax.slice(0, -1), sgn = D.ax.slice(-1); if (o && o.k === D.ax && (sgn === '+' ? Tt[ax] > .5 : Tt[ax] < .5)) okc++; } else if (!o) okc++; }
      ok('W5', okc === all && any >= 1, `일치 ${okc}/${all} · 단서 있음 ${any}`); }
    // W6 화면: 후보 카드에 워크아웃 결과(말·우리 추정 범위)·다른 구단 수(보도), 숨은 값 키워드 없음 / 드래프트 후보 표 요약
    { const pid = +Object.keys(W.done)[0], h = prospectModal(pid), p = G.scout.find(x => x.id === pid), s = scoutClass();
      ok('W6', /개인 워크아웃/.test(h) && /코치진 추정 범위/.test(h) && /인터뷰/.test(h) && !/실제|ovr|확률/i.test(h.replace(/class="[^"]*"/g, '')) && /초청 \d\/8명/.test(s) && /워크아웃 완료/.test(s), `카드·요약 표시 (${p.name})`); }
    // W7 저장 왕복: G.wk 보존
    { const pk = await packSave('t'), up = await unpackSave(pk.str); ok('W7', up.ok && up.G.wk && up.G.wk.L.length === W.L.length && Object.keys(up.G.wk.done).length === Object.keys(W.done).length, `저장 왕복 ${up.ok}`); }
    // W8 AI 워크아웃 효과: 워크아웃한 구단의 자체 관측 오차가 ×.85
    { const ratio = () => { let a = 0, bsum = 0; const ai = W.ai; for (const [pid, Ts] of Object.entries(ai)) { const p = G.scout.find(x => x.id === +pid); if (!p) continue; for (const t of Ts) { a += Math.abs(aiView(t, p).est - p.ovr); W.ai = {}; bsum += Math.abs(aiView(t, p).est - p.ovr); W.ai = ai; } } return bsum > 0 ? a / bsum : NaN; };
      const keep = typeof pstObs === 'function' ? pstObs : null; if (keep) pstObs = () => null; const r0 = ratio(); if (keep) pstObs = keep; const r1 = ratio();   /* 자체 관측만 보면 ×.85, 공개 경기 기록(pstat.js)과 합치면 그보다 덜 줄어든다 */
      ok('W8', Math.abs(r0 - .85) < .01 && r1 < .95 && r1 >= r0 - .01, `관측 오차 비율 ${r0.toFixed(3)}(자체 관측) · 공개 기록과 합친 뒤 ${r1.toFixed(3)}`); }
    // W9 드래프트 직전 정리: 플레이오프가 끝날 때 남은 답·일정이 처리된다(대기 0)
    { const e = W.L.find(x => x.st === 'done'); const extra = G.scout.slice(40, 60).find(p => !wkEntry(p.id)); W.L.push({ pid: extra.id, nm: extra.name, st: 'ask', d: dateStr(), due: G.clock + 999 });
      let n = 0; while (G.phase === 'po' && n++ < 400) stepOne(); const left = G.wk.L.filter(x => x.st === 'ask' || x.st === 'set').length, ex = G.wk.L.find(x => x.pid === extra.id);
      ok('W9', G.phase === 'draft' && left === 0 && ex && (ex.st === 'done' || ex.st === 'no') && G.draft.cls.some(p => p.id === e.pid), `대기 ${left} · 추가 초청 → ${ex && ex.st}`); }
    // W10 지명: 우리가 워크아웃 선수를 지명하면 기록에 남고(드래프트 보관 '워크아웃'), 연도가 넘어가면 원장 정리
    { careerDraftStart(); const d = G.draft, doneIds = Object.keys(G.wk.done).map(Number); let ours = null;
      while (d.i < 60) { if (d.seq[d.i] === G.user) { const c = d.cls.find(p => !p.drafted && doneIds.includes(p.id)) || d.cls.find(p => !p.drafted); draftUserPick(c.id); if (doneIds.includes(c.id)) ours = c.id; } else aiPickAt(d.i); }
      const e = d.log.find(x => x.id === ours); draftFinish(); const c = G.dhist[G.dhist.length - 1], rows = c.rows.filter(r => r.wk), drafted = doneIds.filter(id => c.rows.some(r => r.id === id)).length;
      ok('W10', rows.length === drafted && (!ours || (e && e.wk === 1)) && G.wk == null, `보관 '워크아웃' ${rows.length}명 · 우리 지명 워크아웃 선수 ${ours ? 1 : 0} · 원장 정리 ${G.wk == null}`); }
    // W11 결정성: 같은 시드·같은 초청이면 같은 답·같은 보고서
    { const run = () => { toReg(4242); toPo(); const T2 = pickTargets(); T2.slice(0, 8).forEach(p => wkInvite(p.id)); let n = 0; while (G.phase === 'po' && G.wk.L.some(e => e.st === 'ask' || e.st === 'set') && n++ < 30) stepOne(); return JSON.stringify(G.wk.L.map(e => [e.pid, e.st, e.why || ''])) + JSON.stringify(G.wk.done); };
      const a = run(), bb = run(); ok('W11', a === bb && a.length > 50, '같은 시드 두 번 결과 동일'); }
    return out;
  });
  let pass = 0, fail = 0; for (const [id, o, n] of R) { console.log(`${o ? 'PASS' : 'FAIL'} ${id} ${n}`); o ? pass++ : fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`workout: pass=${pass} fail=${fail}`); await b.close(); process.exit(fail ? 1 : 0);
})();
