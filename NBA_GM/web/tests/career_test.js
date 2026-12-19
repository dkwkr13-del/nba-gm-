// GM 커리어 테스트 (career.js: 모드·AI 단장 교체·경질→구직 시장·이직·재계약·사임·제안 만료·숨은 값)
// 실행: node NBA_GM/web/tests/career_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(5, 'real'); startGame(12, 5); careerInit('career'); G.easy = false; const u0 = me(); let n = 0;
    while (G.phase !== 'po' && n++ < 400) stepOne(); while (G.poShown < 3) poReveal();   // 플레이오프 마지막 라운드 직전
    const snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; MK_CACHE = { k: null, mode: {}, slot: {} }; };
    const endSeason = () => { let k = 0; while (G.phase === 'po' && !G.over && k++ < 60) poReveal(); };   /* 플레이오프는 경기일 진행: 파이널 끝까지 */
    // K1 모드 기본값: 기존 세이브(G.career 없음)는 고정 프랜차이즈, 임기는 실제 시즌 기록으로만 복원
    { fresh(); const h = G.hist.slice(); delete G.career; G.hist = [{ year: G.year - 1, W: 40, L: 42, po: false, champ: false }]; const C = ensureCareer();
      ok('K1', C.mode === 'fixed' && C.stints[0].from === G.year - 1 && C.stints[0].W === 40 && C.stints[0].L === 42 && !careerOn(), `기본 ${C.mode} · 임기 시작 ${seasonLabel(C.stints[0].from)} · 기록 ${C.stints[0].W}-${C.stints[0].L}`); G.hist = h; }
    // K2 AI 단장 교체: 성적 나쁜 팀 위주, 결정적(같은 상태 → 같은 결과), 교체 팀 협상 인물 새로 생성·옛 인물 기억 보관
    { fresh(); const g0 = {}; for (let t = 0; t < 30; t++) if (t !== u0) { const q = gmOf(t); g0[t] = [q.tone, q.hard]; } remember('GM' + ((u0 + 1) % 30), 'test', '기억 확인');
      G.metrics.owner = 60; endSeason(); const C = G.career, v1 = C.vac.slice(), W1 = G.S.rec.map ? null : null, recs1 = [...Array(30).keys()].map(t => G.S.rec[t][0]), recW = t => recs1[t];
      fresh(); G.metrics.owner = 60; endSeason(); const v2 = G.career.vac.slice(); const all = [...Array(30).keys()].filter(t => t !== u0), avgV = v1.length ? v1.reduce((a, t) => a + recW(t), 0) / v1.length : 0, avgA = all.reduce((a, t) => a + recW(t), 0) / all.length;
      let many = 0; const pool = []; for (let s = 0; s < 6; s++) { fresh(); for (let t = 0; t < 30; t++) if (t !== u0) G.S.rec[t] = [hrand('k2', s, t) < .3 ? 20 + Math.floor(hrand('k2w', s, t) * 10) : 45, 0]; G.metrics.owner = 60; endSeason(); many += G.career.vac.length; pool.push(...G.career.vac.map(t => G.S.rec[t][0])); }
      ok('K2', JSON.stringify(v1) === JSON.stringify(v2) && (v1.length === 0 || avgV <= avgA) && many >= 6 && pool.every(w => w < 30 || w >= 45) && pool.filter(w => w < 30).length >= pool.length * .8, `실제 시즌 교체 ${v1.map(t => ABBR[t] + '(' + recW(t) + '승)').join(', ') || '없음'} · 재실행 동일 ${JSON.stringify(v1) === JSON.stringify(v2)} · 약팀 다수 표본 6시즌 교체 ${many}곳(약팀 ${pool.filter(w => w < 30).length})`); }
    { fresh(); const q0s = {}; for (let t = 0; t < 30; t++) if (t !== u0) { q0s[t] = Object.assign({}, gmOf(t)); remember('GM' + t, 'test', '옛 단장 기억 ' + t); G.S.rec[t] = [15, 67]; G.career.ai[t] = { since: null, gen: 0, recs: [18, 20] }; }
      G.metrics.owner = 60; endSeason(); const V = G.career.vac, tgt = V[0], q0 = q0s[tgt];
      const arch = tgt != null && G.people['GM' + tgt + '#0'], q1 = tgt != null ? gmOf(tgt) : null, memMoved = tgt != null && G.mem.some(m => m.who === 'GM' + tgt + '#0' && /옛 단장/.test(m.text));
      const elig = [...Array(30).keys()].filter(t => t !== u0 && !G.po.seeds.E.includes(t) && !G.po.seeds.W.includes(t) && G.po.champ !== t).length;   /* 시뮬의 플레이오프 진출 팀은 성적과 별개로 보호(.02) */
      ok('K2b', elig >= 8 && V.length >= elig * .6 && arch && arch.exTeam === tgt && memMoved && q1 && (q1.tone !== q0.tone || q1.hard !== q0.hard || q1.patience !== q0.patience) && G.inbox.some(m => /단장 경질/.test(m.title)) && G.career.ai[tgt].gen === 1, `전 AI 15승(3년 부진) → 교체 ${V.length}/${elig}곳(PO 비진출) · ${tgt != null ? ABBR[tgt] : '-'} 옛 단장 보관 ${!!arch} · 기억 이동 ${memMoved} · 성향 ${q0 && q0.tone}/${q0 && q0.hard.toFixed(2)} → ${q1 && q1.tone}/${q1 && q1.hard.toFixed(2)}`); }
    // K3 고정 프랜차이즈: 경질 = 게임 끝(구직 시장 없음)
    { fresh(); G.career.mode = 'fixed'; G.metrics.owner = -100; endSeason(); ok('K3', G.over && G.career.st === 'active' && !G.career.offers.length && /해고/.test(careerOn() ? '' : overModal()), `G.over ${G.over} · 시장 ${G.career.st}`); }
    // K4 커리어 경질 → 구직 시장 → 이직: 사용자 구단 교체, 원장 이전, 기존 세계 보존
    let K4snap = null;
    { fresh(); G.metrics.owner = -100; endSeason(); const C = G.career, natural = C.offers.length; if (!C.vac.length) { C.vac.push((u0 + 7) % 30); }
      C.rep = 95; C.offers = []; careerOpenMarket('fired'); const offs = C.offers.filter(o => o.st === 'open'), nt = offs.length ? offs[0].t : null;
      const md = careerModal(), oldPay = payroll(u0), newPay = nt != null ? payroll(nt) : 0, ids = JSON.stringify([...Array(30).keys()].map(t => G.teams[t].map(p => p.id).sort())), f = G.fin;
      const ulv = {}, alv = {}; for (const k of FAC_KEYS) { ulv[k] = f.fac[k].lvl; alv[k] = nt != null ? facLvl(nt, k) : 0; }
      const r = nt != null ? careerAccept(nt) : { ok: false, msg: '제안 없음' }; const lvOld = {}, lvNew = {}; for (const k of FAC_KEYS) { lvOld[k] = facLvl(u0, k); lvNew[k] = facLvl(me(), k); }
      const facOk = FAC_KEYS.every(k => lvOld[k] === ulv[k] && lvNew[k] === alv[k]), same = JSON.stringify([...Array(30).keys()].map(t => G.teams[t].map(p => p.id).sort())) === ids;
      ok('K4', r.ok && me() === nt && !G.over && C.st === 'active' && C.stints.length === 2 && C.stints[0].end === 'fired' && C.stints[1].t === nt && G.ob && G.people.OWN && G.people.OWN.name.includes(TEAMS[nt][1]) && Object.keys(G.people).some(k => k.startsWith('OWN' + u0 + '#')) && facOk && same && payroll(u0) === oldPay && payroll(nt) === newPay && /구직 시장/.test(md) && G.goal && G.inbox.some(m => /취임을 환영/.test(m.title)),
        `자연 제안 ${natural}곳 · 평판 높을 때 제안 ${offs.length}곳 → ${ABBR[nt]} 이직 "${r.msg}" · 시설 이전 ${facOk} · 로스터·페이롤 불변 ${same} · 구단주 ${G.people.OWN && G.people.OWN.name}`);
      K4snap = { nt, old: u0 }; }
    // K4b 이직 뒤 드래프트·다음 시즌: 옛 구단은 AI가 지명·운영, 오류 없이 한 시즌 진행
    { const nt = K4snap.nt, old = K4snap.old, d = G.draft, oldPicks = d.seq.map((t, i) => [t, i]).filter(x => x[0] === old).map(x => x[1]);
      while (d.i < 60) { if (d.seq[d.i] === me()) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } const oldDrafted = d.log.filter(e => e.t === old).length, oldHeld = d.seq.filter(t => t === old).length; draftFinish();   /* 드래프트 당일 거래로 순번이 오갈 수 있다: 끝날 때 가진 순번 기준 */
      let k = 0; while (!(G.phase === 'reg' && G.S.day >= 30) && k++ < 900) { for (const m of G.inbox) if (m.opts && m.st !== 'done') resolve(m.id, m.def); if (!stepOne()) break; }
      ok('K4b', oldDrafted === oldHeld && G.phase === 'reg' && G.S.day >= 30 && G.teams[old].length >= 13 && G.teams[old].length <= 15 && me() === nt && G.ob.y === G.year, `옛 구단 ${ABBR[old]} 지명 ${oldDrafted}/${oldHeld}(드래프트 전 ${oldPicks.length}) · 정규시즌 ${G.S.day}일 진행 · 옛 구단 로스터 ${G.teams[old].length}명 · 새 구단 예산 시즌 ${G.ob.y === G.year}`); }
    // K4c 이직 뒤 저장·불러오기: 커리어 상태·구조 검증 통과
    { const s = await saveSlot(1), j = JSON.stringify(G.career); const l = await loadSlot(1); ok('K4c', s && l && JSON.stringify(G.career) === j && validateSave(G, RNG.s).length === 0, `저장 ${s} · 불러오기 ${l} · 커리어 동일 ${JSON.stringify(G.career) === j}`); }
    // K5 재계약: 계약 마지막 시즌 → 구단주 제안(믿음 높으면 다년), 수락 시 연장 · 믿음 낮으면 재계약 없이 시장
    { fresh(); G.career.until = G.year; G.metrics.owner = 80; endSeason(); const m = G.inbox.find(x => x.type === 'gm_renew' && x.st !== 'done'); const y0 = G.year; resolve(m.id, 'yes'); const ext = G.career.until;
      fresh(); G.career.until = G.year; G.metrics.owner = 80; endSeason(); const m2 = G.inbox.find(x => x.type === 'gm_renew' && x.st !== 'done'); resolve(m2.id, 'no'); const dec = G.career.st === 'market' && G.over && G.career.why === 'declined';
      fresh(); G.career.until = G.year; G.metrics.owner = 28; G.goal.wins = 0; endSeason(); const exp = G.career.st === 'market' && G.career.why === 'expired' && !G.inbox.some(x => x.type === 'gm_renew' && x.st !== 'done');
      ok('K5', m && /재계약/.test(m.title) && ext - y0 >= 3 && dec && exp, `제안 "${m && m.title}" → 수락 후 만료 ${seasonLabel(ext)} · 거절 → 시장 ${dec} · 믿음 낮음 → 재계약 없음 ${exp}`); }
    // K6 사임: 시즌 종료 직후 창에서만, 확인 뒤 시장 / 창 밖·고정 모드 거부
    { fresh(); const mid = careerResign(); G.metrics.owner = 70; endSeason(); const r = careerResign(), st = G.career.st, end = G.career.stints[0].end;
      fresh(); G.career.mode = 'fixed'; G.metrics.owner = 70; endSeason(); const fx = careerResign();
      ok('K6', !mid.ok && r.ok && st === 'market' && end === 'resigned' && G.career.mode === 'fixed' && !fx.ok, `플레이오프 중 "${mid.msg}" · 종료 후 사임 ${r.ok} → ${st} · 고정 모드 "${fx.msg}"`); }
    // K7 재직 중 타 구단 접근: 평판 높고 공석이 있으면 제안 메시지, 수락하면 바로 이직(현 구단 사임 기록)
    { fresh(); G.metrics.owner = 70; G.career.rep = 100; const t7 = (u0 + 9) % 30; G.S.rec[t7] = [12, 70]; G.career.ai[t7] = { since: null, gen: 0, recs: [15, 14] }; endSeason();
      let m = G.inbox.find(x => x.type === 'gm_offer' && x.st !== 'done'); const natural = !!m; if (!m) { const vt = G.career.vac[0]; if (vt != null) { G.career.offers.push(mkOffer(vt, 'int')); m = addMsg({ type: 'gm_offer', crit: true, title: 't', body: '', opts: [{ k: 'yes', l: 'y' }, { k: 'no', l: 'n' }], def: 'no', data: { t: vt } }); } }
      const tt = m ? m.data.t : null; if (m) resolve(m.id, 'yes');
      ok('K7', m && me() === tt && G.career.stints[0].end === 'moved' && !G.over, `제안 자연 발생 ${natural} · ${tt != null ? ABBR[tt] : '-'}로 이직 ${me() === tt} · 이전 임기 종료 "${G.career.stints[0].end}"`); }
    // K8 만료: 첫 지명이 나오면 열린 제안 만료·공석 충원·답 없는 재계약은 수락 처리
    { fresh(); G.career.until = G.year; G.metrics.owner = 80; G.career.rep = 100; endSeason(); const C = G.career; if (C.vac.length) { C.offers.push(mkOffer(C.vac[0], 'int')); }
      const nOpen = C.offers.filter(o => o.st === 'open').length; draftStepAI(); const after = C.offers.filter(o => o.st === 'open').length, ren = G.inbox.find(x => x.type === 'gm_renew'); const acc = careerAccept(C.vac[0] != null ? C.vac[0] : 0);
      ok('K8', after === 0 && ren && ren.st === 'done' && C.until > G.year && C.vac.length === 0 && !acc.ok, `열린 제안 ${nOpen} → ${after} · 재계약 자동 수락(만료 ${seasonLabel(C.until)}) · 공석 남음 ${C.vac.length} · 늦은 수락 "${acc.msg}"`); }
    // K9 숨은 값: 구단주·커리어 카드·시장 모달에 평판/신뢰 숫자 없음, 말로만
    { fresh(); G.metrics.owner = -100; endSeason(); const md = careerModal(); UI.started = true; G.over = false; go('owner'); const txt = document.querySelector('.main').textContent; G.over = true;
      const bad = /평판\s*\d|신뢰\s*[+−-]?\d|rep|확률|\d+\s*%의 확률/.test(md + txt); ok('K9', !bad && /업계 평판/.test(txt) && /구단주 기류/.test(txt) && /업계에서는/.test(md), `숫자 노출 ${bad} · 카드 "${(txt.match(/업계 평판: [^(]+/) || [''])[0]}"`); }
    // K11 휴식: 경질 → 한 시즌 쉬기(사용자 구단 없음) → 세계 진행(드래프트·시즌·우승·AI 정산) → 시즌 종료 직후 다시 시장 → 취임 후 정상 진행
    { fresh(); G.metrics.owner = -100; endSeason(); const ch0 = G.champs.length, y0 = G.year; const r = careerRest(), nul = G.user === null; const ran = careerRestRun();
      const ai = G.fin.ai[u0], rost = [...Array(30).keys()].every(t => (n => n >= 13 && n <= 15)(G.teams[t].filter(p => !p.hship).length))   /* 플레이오프 하드십(시즌 끝까지 임시 계약)은 7월 만료 전까지 15인 밖 */;
      if (typeof CompressionStream === 'undefined') localStorage.removeItem('nbagm_1');   /* 테스트 브라우저(jsdom)는 압축이 없어 세이브가 원문(~2.5MB)으로 저장된다 — 두 슬롯이면 5M 한도를 넘음(실제 브라우저는 gzip ~0.9MB) */
      const sv = await saveSlot(6), svm = SAVE_RES && SAVE_RES.msg, ld = await loadSlot(6); if (!G.career.offers.some(o => o.st === 'open')) { if (!G.career.vac.length) G.career.vac.push((u0 + 3) % 30); G.career.rep = 95; careerOpenMarket('rest'); }
      const o = G.career.offers.find(x => x.st === 'open'), acc = careerAccept(o.t); const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me()) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish();
      let k = 0; while (!(G.phase === 'reg' && G.S.day >= 10) && k++ < 900) { for (const m of G.inbox) if (m.opts && m.st !== 'done') resolve(m.id, m.def); if (!stepOne()) break; }
      ok('K11', r.ok && nul && ran && G.champs.length === ch0 + 1 && ai && ai.y === y0 + 1 && rost && sv && ld && acc.ok && me() === o.t && G.phase === 'reg' && G.career.stints.length === 2 && G.career.stints[0].end === 'fired' && G.career.restN === 1,
        `휴식 ${r.ok} · 사용자 구단 없음 ${nul} · 한 시즌 진행 후 시장 ${ran}(우승 기록 +${G.champs.length - ch0}) · 옛 구단 AI 정산 ${ai && ai.grade} · 로스터 13~15 ${rost} · 무직 저장/불러오기 ${sv}/${ld}${sv ? '' : '(' + svm + ')'} · ${ABBR[o.t]} 취임 후 정규시즌 ${G.S && G.S.day}일`); }
    // K12 시즌 중 경질(데드캡 논란 등): 공석 없음 → 쉬면서 시즌 종료까지 → 시장
    { fresh(); G = JSON.parse(snap); RNG.s = rs; G.phase = 'po'; G.over = true; const md = careerModal(); const win = careerWindow(); const r = careerRest(); const ran = careerRestRun();
      ok('K12', /쉬면서 시즌 종료까지/.test(md) && !win && r.ok && ran && G.phase === 'draft' && G.career.st === 'market' && G.user === null, `시즌 중 시장 창 ${win} · 휴식 → 시즌 종료 직후 시장 ${ran} · ${G.phase}`); }
    return out;
  });
  // K13 휴식 UI: 시장 모달의 '한 시즌 쉬기' 버튼 → 무직 화면(구직 시장 카드) → 제안 검토·취임 버튼으로 복귀
  { const p3 = await b.newPage(); p3.on('pageerror', e => errs.push(e.message)); await p3.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await p3.click('[data-a=new][data-v=real]'); await p3.click('[data-a=carmode][data-v=career]'); await p3.click('.tcard >> nth=4'); await p3.waitForSelector('.top');
    await p3.evaluate(() => { let n = 0; while (G.phase !== 'po' && n++ < 400) stepOne(); while (G.poShown < 3) poReveal(); G.metrics.owner = -100; let k = 0; while (G.phase === 'po' && k++ < 60) poReveal(); render(); });
    await p3.waitForSelector('[data-a=carrest]'); await p3.click('[data-a=carrest]'); await p3.waitForFunction(() => G.career.st === 'market' && G.user === null, null, { timeout: 120000 }); await p3.waitForTimeout(300);
    const idle = await p3.textContent('#app'); await p3.evaluate(() => { if (!G.career.offers.some(o => o.st === 'open')) { if (!G.career.vac.length) G.career.vac.push(7); G.career.rep = 95; careerOpenMarket('rest'); } render(); });
    await p3.click('[data-a=carsel]'); await p3.click('[data-a=caracc]'); await p3.waitForSelector('.top'); const back = await p3.evaluate(() => [me(), G.career.st, !!document.querySelector('.top')]);
    R.push(['K13', /무직/.test(idle) && /구직 시장/.test(idle) && /한 시즌을 쉬었습니다/.test(idle) && back[0] != null && back[1] === 'active' && back[2], `무직 화면 ${/무직/.test(idle)} · 시장 카드 ${/구직 시장/.test(idle)} · 취임 후 구단 ${back[0]} 화면 복귀 ${back[2]}`]); await p3.close(); }
  // K10 UI: 구단 선택 화면의 운영 방식 버튼 → 커리어 모드로 시작, 저장·설정이 아닌 구단주 화면에 커리어 카드
  { const p2 = await b.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await p2.click('[data-a=new][data-v=real]'); await p2.click('[data-a=carmode][data-v=career]'); const lbl = await p2.textContent('.hfull'); await p2.click('.tcard >> nth=8'); await p2.waitForSelector('.top');
    const r = await p2.evaluate(() => { go('owner'); return [G.career.mode, !!document.querySelector('[data-a=carset][data-v=fixed]'), document.querySelector('.main').textContent.includes('단장 커리어')]; });
    R.push(['K10', /경질·계약 만료·사임 뒤/.test(lbl) && r[0] === 'career' && r[1] && r[2], `선택 화면 안내 ${/경질·계약 만료/.test(lbl)} · 모드 ${r[0]} · 커리어 카드 ${r[2]}`]); await p2.close(); }
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
