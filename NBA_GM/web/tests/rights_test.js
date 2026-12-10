// 드래프트 당일 선수 포함 트레이드 · 지명 직후 권리 트레이드 테스트
// 원장 '올해 N번' 항목(생성·소멸·seq 일치)·AI↔AI 권리/베테랑 거래·결정성·급여 매칭 예외·로스터 한도·협상실 거래·AI→우리 권리 제안(수락/만료/저장)·드래프트 종료 정리·화면
// 실행: node NBA_GM/web/tests/rights_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const toDraft = (seed, team) => { previewLeague(seed, 'real'); startGame(team, seed); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); return me(); };
    const curs = () => G.picks.filter(k => k.cur);
    const seqOk = () => { const d = G.draft; return curs().every(k => k.own === d.seq[k.slot] && k.slot >= d.i) && curs().length === 60 - d.log.length; };
    const runAll = () => { const d = G.draft; while (d.i < 60) { if (!draftStepAI()) draftUserPick(draftRecommend().id); } };

    // R1 드래프트가 열리면 남은 60개 순번이 원장에 '올해 N번'으로 올라오고, 소유자는 d.seq와 같으며 스텝이언 판정에 끼지 않는다
    toDraft(7, 4); { const d = G.draft, L = curs(), ids = new Set(L.map(k => k.id)), mine = L.filter(k => k.own === me());
      const noCur = G.picks.filter(k => !k.cur), gapsSame = [...Array(30).keys()].every(t => stepienGaps(t, G.picks).length === stepienGaps(t, noCur).length);
      ok('R1', L.length === 60 && ids.size === 60 && seqOk() && gapsSame && mine.every(k => /^올해 \d+번/.test(pickName(k, true))) && aiPickVal(0, L[0]) > aiPickVal(0, L[40]),
        `항목 ${L.length}개(중복 없음 ${ids.size}), seq 일치 ${seqOk()}, 스텝이언 영향 없음 ${gapsSame}, 우리 표기 ${mine.map(k => pickName(k, true)).join(', ')}`); }

    // R2 지명할 때마다 그 순번 항목이 사라지고 끝까지 seq와 일치, 드래프트 뒤 0개 · 주 난수열 불변 · 지명 기록 팀 = seq
    { const d = G.draft, r0 = RNG.s; let good = true, n = 0; while (d.i < 60) { if (!draftStepAI()) draftUserPick(draftRecommend().id); if (!seqOk()) good = false; n++; }
      const logOk = d.log.every((x, i) => x.t === d.seq[i]), r1 = RNG.s; draftFinish();
      ok('R2', good && logOk && r0 === r1 && curs().length === 0, `매 지명 후 일치 ${good}, 기록=seq ${logOk}, 난수열 불변 ${r0 === r1}, 종료 후 항목 ${curs().length}개`); }

    // R3 AI↔AI 권리·베테랑 거래: 여러 드래프트에서 발생, 한도 이하, 선수는 산 팀 로스터에, 넘긴 순번은 판 팀 지명으로 기록 · 같은 시드 → 같은 결과
    { let rt = 0, vet = 0, bad = [], ex = []; const sig = [];
      for (const [s, t] of [[11, 9], [3, 20], [13, 15], [21, 2], [8, 27], [17, 11], [7, 4], [5, 1], [9, 6], [29, 3]]) { toDraft(s, t); runAll();   /* 10개 드래프트: 권리 거래는 드래프트당 0~3건이라 표본을 넉넉히 */ const d = G.draft, L = d.dt.log;
        const R = L.filter(e => e.kind === 'rights'), V = L.filter(e => e.kind === 'vet'); rt += R.length; vet += V.length;
        if (R.length > DT_MAX_RT || V.length > DT_MAX_VET) bad.push(`${s}: 한도 초과`);
        for (const x of d.log.filter(x => x.rt != null && x.t !== me() && x.rt !== me())) { if (!G.teams[x.rt].some(p => p.id === x.id) || G.teams[x.t].some(p => p.id === x.id)) bad.push(`${s}: ${x.name} 위치 이상`); }
        for (const e of R) { const slots = e.gb.match(/(\d+)번/g) || []; for (const m of slots) { const j = +m.replace('번', '') - 1; if (d.log[j] && d.log[j].t !== e.a && !L.some(z => z !== e && (z.at === j + 1 || String(z.ga).includes((j + 1) + '번') || String(z.gb).includes((j + 1) + '번')))) bad.push(`${s}: ${j + 1}번 기록팀 ${ABBR[d.log[j].t]}≠${ABBR[e.a]}`); } }
        if (R[0]) ex.push(`${R[0].at}번 ${ABBR[R[0].a]} ${R[0].ga} ↔ ${ABBR[R[0].b]} ${R[0].gb}`); if (V[0]) ex.push(`${V[0].at}번 ${ABBR[V[0].a]} ${V[0].ga} ↔ ${ABBR[V[0].b]} ${V[0].gb}`);
        if (s === 11) sig.push(JSON.stringify([L, d.log.map(x => [x.id, x.t, x.rt])])); }
      toDraft(11, 9); runAll(); sig.push(JSON.stringify([G.draft.dt.log, G.draft.log.map(x => [x.id, x.t, x.rt])]));
      ok('R3', rt >= 3 && vet >= 1 && !bad.length && sig[0] === sig[1], `10개 드래프트: 권리 ${rt}건·베테랑 ${vet}건, 이상 ${bad.slice(0, 3).join('; ') || '없음'}, 재실행 동일 ${sig[0] === sig[1]} · 예) ${ex.slice(0, 3).join(' / ')}`); }

    // R4·R5 방금 지명한 선수는 급여 매칭 0 · 드래프트 중 로스터 21명까지 (정규시즌 규칙이면 15명 초과로 막힘)
    { toDraft(5, 1); const d = G.draft; if (!draftStepAI()) draftUserPick(draftRecommend().id);
      const rk = G.teams[me()].find(p => p.drafted && p.draftYear === G.year && p.sal > 1);
      let found = null; for (let t = 0; t < 30 && rk && !found; t++) { if (t === me() || G.teams[t].length < 15 || payroll(t) <= capNow()) continue; const k = curs().find(x => x.own === t && x.rd === 2); if (k) found = { t, k }; }
      if (!rk || !found) ok('R4', false, '조건 맞는 거래를 못 찾음');
      else { const lg = tradeLegal(me(), [rk.id], found.t, [], [], [found.k.id]); const ph = G.phase; G.phase = 'pre'; const lg2 = tradeLegal(me(), [rk.id], found.t, [], [], [found.k.id]); G.phase = ph;
        ok('R4', tradeSal(rk) === 0 && lg.ok, `${rk.name}(${rk.pick}순위, 연봉 ${rk.sal.toFixed(1)}M) 매칭 연봉 ${tradeSal(rk)} → 캡 초과 ${ABBR[found.t]}에 ${pickName(found.k, true)}과 교환: ${lg.ok ? '통과' : lg.msg}`);
        ok('R5', lg.ok && lg.nA > 15 && /15명 초과/.test(lg2.msg || ''), `거래 후 ${ABBR[found.t]} ${lg.nA}명 허용, 같은 거래를 프리시즌 규칙으로 보면 "${lg2.msg}"`); } }

    // R6 협상실: 드래프트 중에도 열리고(최대 2라운드), 우리 순번으로 AI가 방금 지명한 선수의 권리를 산다 → seq·원장·로스터·기록 반영
    { let done = null, tried = 0;
      for (const [s, t] of [[13, 15], [21, 2], [8, 27], [3, 20], [17, 11], [5, 9], [11, 24], [29, 6], [2, 18], [14, 7]]) { toDraft(s, t); const d = G.draft; if (draftStepAI()) continue; const my = curs().filter(k => k.own === me());
        for (const x of d.log.slice(-10).reverse()) { if (x.t === me() || x.rt != null) continue; const p = G.teams[x.t].find(q => q.id === x.id); if (!p) continue;
          for (const give of [[my[0]], [my[0], my[1]]].filter(g => g.every(Boolean))) { tried++; const c = openTradeTalk(x.t, [], [p.id], give.map(k => k.id), []); if (!c) continue;
            const pat0 = c.pat; talkAct(c.id, { k: 'offer' }); if (c.st === 'tentative') { talkAct(c.id, { k: 'confirm' }); if (c.st === 'closed' && p.team === me()) { done = { s, p, give, from: x.t, pat0, slot: give[0].slot }; break; } } else talkAct(c.id, { k: 'end' }); }
          if (done) break; }
        if (done) break; }
      if (!done) ok('R6', false, `성사되는 권리 매입을 못 찾음(${tried}회 시도)`);
      else { const d = G.draft, e = d.dt.log.find(e => e.kind === 'player'), lgE = d.log.find(x => x.id === done.p.id);
        ok('R6', d.seq[done.slot] === done.from && !curs().some(k => k.own === me() && done.give.some(g => g.id === k.id)) && G.teams[me()].includes(done.p) && lgE.rt === me() && e && done.pat0 <= 2 && seqOk(),
          `${ABBR[done.from]}의 ${done.p.name}(${lgE.n}번) 권리 ← 우리 ${done.give.map(k => pickName(k, true)).join(' + ')} · 협상 인내 ${done.pat0}라운드, 기록 "${e && e.ga} ↔ ${e && e.gb}"`);
        // 이어서 AI 지명이 정상 진행되는지 (내준 순번은 상대가 지명)
        runAll(); ok('R6b', d.log[done.slot].t !== me() && d.log.every((x, i) => x.t === d.seq[i]),   /* 넘긴 순번은 상대가 다시 AI끼리 거래할 수 있다 → 우리 손을 떠났고 지명 기록이 원장(seq)과 일치하면 통과 */ `${done.slot + 1}번은 ${ABBR[d.log[done.slot].t]}가 지명 (넘긴 상대 ${ABBR[done.from]}, seq ${ABBR[d.seq[done.slot]]}, 불일치 ${d.log.map((x, i) => x.t === d.seq[i] ? "" : i + 1 + ":" + ABBR[x.t] + "/" + ABBR[d.seq[i]]).filter(Boolean).join(",")}, 넘긴 순번 ${done.give.map(k => k.slot + 1).join("+")})`); } }

    // R7 AI→우리 권리 제안: 우리 지명 직후 전화 → 저장/불러오기 뒤 수락 → 선수는 산 팀, 순번은 우리
    // R8 다음 지명이 나오면 제안 만료 · 거절하면 사라짐
    { const snaps = [], load = js => { const o = JSON.parse(js); G = o.G; RNG.s = o.rng; ensurePicks(); };
      for (const [s, t] of [[7, 4], [8, 27], [11, 9], [21, 2], [13, 15], [5, 1], [3, 20], [17, 11], [9, 6], [4, 22], [12, 18], [19, 25], [23, 7], [6, 13], [31, 3], [32, 8], [33, 12], [34, 16], [35, 19], [36, 24], [37, 28], [38, 5], [39, 10], [40, 14]]) { if (snaps.length >= 2) break; toDraft(s, t); const d = G.draft;
        while (d.i < 60 && snaps.length < 2) { if (!draftStepAI()) { draftUserPick(draftRecommend().id); if (dtRightsOpen() && d.seq[d.i] !== me()) snaps.push({ s, js: JSON.stringify({ G, rng: RNG.s }) }); } } }
      if (!snaps[0]) ok('R7', false, '권리 제안이 나온 상황을 못 찾음');
      else { load(snaps[0].js); const o = dtRightsOpen(), x = o.offs[0], pid = o.pid, r = dtRightsAccept(0), d2 = G.draft, lgE = d2.log.find(z => z.id === pid);
        ok('R7', r.ok && G.teams[x.B].some(p => p.id === pid) && !G.teams[me()].some(p => p.id === pid) && x.S.every(s2 => d2.seq[s2] === me()) && x.K.every(id => pickById(id).own === me()) && lgE.rt === x.B && seqOk() && !dtRightsOpen(),
          `불러온 세이브에서 수락: ${ABBR[me()]} ${o.i + 1}번 ${o.name} → ${ABBR[x.B]}, 받은 것 ${x.txt} (${r.msg})`); }
      const sn = snaps[1] || snaps[0];
      if (!sn) ok('R8', false, '제안 상황을 못 찾음');
      else { load(sn.js); const d = G.draft, o = dtRightsOpen(); aiPickAt(d.i); const gone = !dtRightsOpen(), acc = dtRightsAccept(0);
        load(sn.js); const dec = dtRightsDecline();
        ok('R8', o && gone && !acc.ok && dec.ok && !dtRightsOpen(), `제안 ${o.offs.length}건 → 다음 지명 후 ${gone ? '만료' : '남음'}, 만료 뒤 수락 "${acc.msg}", 거절 후 제안 없음`); } }

    // R9 옛 세이브(드래프트 중, 원장 항목 없음)를 불러와도 seq에서 다시 만든다
    { toDraft(7, 4); const d = G.draft; draftStepAI(); const o = JSON.parse(JSON.stringify({ G, rng: RNG.s })); G = o.G; RNG.s = o.rng; G.picks = G.picks.filter(k => !k.cur); ensurePicks();
      ok('R9', G.draft.i < 60 && curs().length > 0 && seqOk() && curs().length === 60 - G.draft.log.length, `불러온 뒤 항목 ${curs().length}개 (남은 순번 ${60 - G.draft.log.length})`); }

    // R10 드래프트 종료: 올해 순번이 걸린 협상 종료, 항목 0, 이후 급여 매칭은 실제 연봉
    { toDraft(11, 9); const d = G.draft; draftStepAI(); const t = (me() + 3) % 30, k = curs().find(x => x.own === t), mine = curs().find(x => x.own === me());
      const c = mine && k ? openTradeTalk(t, [], [], [mine.id], [k.id]) : null; runAll(); draftFinish(); const rk = G.teams[me()].find(p => p.draftYear === G.year - 1 && p.pick);
      ok('R10', c && c.st === 'closed' && curs().length === 0 && rk && tradeSal(rk) === rk.sal && !tradeLegal(me(), [], t, [], [mine.id], []).ok, `협상 ${c ? c.st : '없음'}, 항목 ${curs().length}개, 신인 매칭 연봉 ${rk ? tradeSal(rk).toFixed(2) : '-'}`); }

    return out;
  });
  // R11 화면: 드래프트룸 안내·권리 제안 카드, 트레이드 화면에 '올해 N번'·'지명 권리'·드래프트 당일 표시, 숨은 값 없음 → 권리 제안 수락 버튼
  { const p2 = await b.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    await p2.click('[data-a=new][data-v=real]'); await p2.click('.tcard >> nth=12'); await p2.waitForSelector('.top');
    const info = await p2.evaluate(() => { let n = 0; while (G.phase !== 'draft' && n++ < 800) stepOne(); const d = G.draft; if (!d.seq.slice(d.i).includes(me())) { d.seq[d.i + 2] = me(); curPickSync(); }   /* 우리 지명권이 없는 리그면 한 장 배정(화면 확인용 fixture) */
      draftStepAI(); draftUserPick(draftRecommend().id);
      if (!dtRightsOpen()) { const p = G.teams[me()].find(q => q.id === d.log[d.i - 1].id), B = (me() + 5) % 30, j = d.seq.findIndex((t, k) => k > d.i && t !== me());
        d.seq[j] = B; curPickSync(); d.dt.rtOff = { i: d.i - 1, pid: p.id, name: p.name, at: d.i, offs: [{ B, S: [j], K: [], txt: `올해 ${j + 1}번` }] }; }   /* 이 리그에서 전화가 안 오면 화면 확인용 제안을 직접 심는다 */
      go('market', 'draft'); return { B: dtRightsOpen().offs[0].B, pid: dtRightsOpen().pid, tradeT: (me() + 1) % 30 }; });
    const t1 = await p2.textContent('.main'); await p2.click('[data-a=rtacc][data-v="0"]');
    const moved = await p2.evaluate(x => G.teams[x.B].some(p => p.id === x.pid) && !dtRightsOpen(), info); const t1b = await p2.textContent('.main');
    await p2.evaluate(() => { const d = G.draft; UI.tradeTeam = d.log[d.i - 2] ? d.log[d.i - 2].t : (me() + 1) % 30; if (UI.tradeTeam === me()) UI.tradeTeam = (me() + 1) % 30; go('trade'); });
    const t2 = await p2.textContent('.main'); await p2.screenshot({ path: '/tmp/claude-0/s/903207424513/scratchpad/rights.png', fullPage: true });
    const hid = /need|edge|aiVal|aiView|sc=/.test(t1 + t2);
    R.push(['R11', /트레이드 화면/.test(t1) && /권리를 원하는 팀/.test(t1) && moved && /권리 트레이드/.test(t1b) && /올해 \d+번/.test(t2) && /드래프트 당일/.test(t2) && !hid,
      `드래프트룸 안내·권리 제안 카드 ${/권리를 원하는 팀/.test(t1)} → 수락 버튼으로 이동 ${moved}, 기록 표시 ${/권리 트레이드/.test(t1b)}, 트레이드 화면 올해 순번 ${/올해 \d+번/.test(t2)}·드래프트 당일 ${/드래프트 당일/.test(t2)}·지명 권리 표시 ${/지명 권리/.test(t2)}, 숨은 값 노출 ${hid}`]); }
  let f = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) f++; }
  console.log(errs.length ? 'page errors: ' + errs.slice(0, 5).join(' | ') : 'page errors: none'); console.log(`${R.length - f}/${R.length} passed`); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
