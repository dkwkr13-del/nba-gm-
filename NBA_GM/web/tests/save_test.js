// 세이브 무결성 테스트 (save.js: 봉투·SHA-256·검증·마이그레이션·내보내기/가져오기·쓰기 실패·다른 탭)
// 실행: node NBA_GM/web/tests/save_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path'); const crypto = require('crypto');
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext(), pg = await ctx.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  const url = 'file://' + path.resolve(__dirname, '../nba_gm.html'); await pg.goto(url);
  const vec = ['', 'abc', 'a'.repeat(1000), '한글 세이브 ✓', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64)];
  const want = vec.map(s => crypto.createHash('sha256').update(s, 'utf8').digest('hex'));
  const R = await pg.evaluate(async ({ vec, want }) => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    // S1 SHA-256: 표준 구현(node crypto)과 경계 길이(55/56/64바이트)·UTF-8 포함 일치
    const got = vec.map(sha256Hex); ok('S1', got.every((h, i) => h === want[i]), `${got.filter((h, i) => h === want[i]).length}/${vec.length} 일치 · sha256("abc")=${got[1].slice(0, 16)}…`);
    previewLeague(11, 'real'); startGame(6, 11); careerInit('fixed'); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S.day >= 20) && n++ < 400) stepOne();
    // S2 왕복: 저장 → 진행으로 상태 변경 → 불러오기 = 저장 시점과 같은 상태, 이후 진행도 동일(난수 상태 보존)
    { const ok1 = await saveSlot(1), s0 = JSON.stringify(G), r0 = RNG.s; for (let i = 0; i < 6; i++) stepOne(); const a = JSON.stringify(G);
      const l = await loadSlot(1), same = JSON.stringify(G) === s0 && RNG.s === r0; for (let i = 0; i < 6; i++) stepOne(); const b2 = JSON.stringify(G); const h = saveHead(lsGet(1));
      ok('S2', ok1 && l && same && a === b2 && h && h.f === 'nbagm' && h.fv === SAVE_FV && /^[0-9a-f]{64}$/.test(h.sha) && h.rev === 1 && G.v === G_VER, `저장 ${ok1} · 불러온 상태 동일 ${same} · 6일 재진행 동일 ${a === b2} · 머리말 fv${h && h.fv} rev${h && h.rev} sha ${h && h.sha.slice(0, 12)}… · ${SAVE_RES.msg}`); }
    // S3 변조: 내보낸 파일의 본문을 바꾸면(해시 그대로) 가져오기 거부, 진행 중인 게임 불변
    { const txt = await exportSaveText(), o = JSON.parse(txt), before = JSON.stringify(G); const nm = G.teams[me()][0].name;
      o.body = o.body.replace(JSON.stringify(nm), JSON.stringify(nm + 'X')); const r = await importSaveText(JSON.stringify(o));
      const good = await importSaveText(txt); const after = JSON.stringify(G);
      ok('S3', !r.ok && /무결성/.test(r.msg) && good.ok && after === before, `변조 → "${r.msg}" · 원본 파일 가져오기 ${good.ok} · 게임 상태 유지 ${after === before}`); }
    // S4 손상: 슬롯 문자열이 잘리면 불러오기 실패, 현재 게임 그대로
    { const s = lsGet(1), before = JSON.stringify(G); localStorage.setItem('nbagm_7', s.slice(0, Math.floor(s.length * .6))); const l = await loadSlot(7); const m = SAVE_RES.msg;
      localStorage.setItem('nbagm_8', 'E{"f":"nbagm"'); const l2 = await loadSlot(8);
      ok('S4', !l && !l2 && JSON.stringify(G) === before, `잘린 슬롯 → "${m}" · 머리말 손상 → "${SAVE_RES.msg}" · 게임 유지 ${JSON.stringify(G) === before}`); localStorage.removeItem('nbagm_7'); localStorage.removeItem('nbagm_8'); }
    // S5 버전: 더 새 형식(fv)·더 새 상태(G.v) 세이브는 열지 않음(해시가 맞아도)
    { const o = JSON.parse(await exportSaveText()); const f1 = Object.assign({}, o, { fv: 99 }); const r1 = await importSaveText(JSON.stringify(f1));
      const bo = JSON.parse(o.body); bo.G.v = 99; const body = JSON.stringify(bo); const f2 = Object.assign({}, o, { body, sha: sha256Hex(body), n: body.length }); const r2 = await importSaveText(JSON.stringify(f2));
      ok('S5', !r1.ok && /새 버전/.test(r1.msg) && !r2.ok && /새 버전/.test(r2.msg) && G.v === G_VER, `fv 99 → "${r1.msg}" · G.v 99 → "${r2.msg}"`); }
    // S6 구조 검증: 해시가 맞아도 선수 중복·구단 수 오류·잘못된 단계는 거부
    { const o = JSON.parse(await exportSaveText()), mk = f => { const bo = JSON.parse(o.body); f(bo.G); const body = JSON.stringify(bo); return JSON.stringify(Object.assign({}, o, { body, sha: sha256Hex(body), n: body.length })); };
      const r1 = await importSaveText(mk(g => g.teams[3].push(g.teams[4][0]))), r2 = await importSaveText(mk(g => { delete g.teams[29]; })), r3 = await importSaveText(mk(g => { g.phase = 'xx'; })), r4 = await importSaveText(mk(g => { g.picks.push(g.picks[0]); }));
      ok('S6', !r1.ok && /중복/.test(r1.msg) && !r2.ok && /30/.test(r2.msg) && !r3.ok && /단계/.test(r3.msg) && !r4.ok && /지명권/.test(r4.msg), `선수 중복 "${r1.msg.slice(0, 60)}" · 구단 29 "${r2.msg.slice(0, 40)}" · 단계 "${r3.msg.slice(0, 40)}" · 지명권 "${r4.msg.slice(0, 40)}"`); }
    // S7 구형식(머리말 없음, v2) → 읽고 마이그레이션 기록, 다음 저장부터 봉투 형식
    { const g = JSON.parse(JSON.stringify(G)); g.v = 2; delete g.gid; delete g.rev; delete g.migr; delete g.career; const old = await gz(JSON.stringify({ G: g, rng: RNG.s, meta: '구형식', t: 1 }));
      localStorage.setItem('nbagm_5', old); const l = await loadSlot(5), msg = SAVE_RES.msg, leg = SAVE_RES.legacy; const s5 = await saveSlot(5); const h = saveHead(lsGet(5));
      ok('S7', l && leg && /구형식/.test(msg) && G.v === G_VER && G.migr.length === 1 && G.migr[0].from === 2 && G.career && G.career.mode === 'fixed' && s5 && h && h.sha, `구형식 불러오기 "${msg}" · v2→v${G.v} 기록 ${G.migr.length}건 · 커리어 기본 ${G.career.mode} · 재저장 봉투 ${!!h}`); }
    // S8 쓰기 실패: 저장 공간 부족(setItem 예외) → false, 이전 슬롯 내용·저장 차수 그대로
    { const prev = lsGet(1), rev0 = G.rev, orig = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'nbagm_1') throw new DOMException('quota', 'QuotaExceededError'); return orig.call(this, k, v); };
      const r = await saveSlot(1); Storage.prototype.setItem = orig; ok('S8', !r && lsGet(1) === prev && G.rev === rev0 && /이전 세이브는 그대로/.test(SAVE_RES.msg), `실패 → "${SAVE_RES.msg}" · 슬롯 보존 ${lsGet(1) === prev} · rev ${rev0}→${G.rev}`); }
    // S9 다른 탭: 같은 게임(gid)이 더 최근(rev 큼)에 저장된 슬롯은 덮어쓰지 않음, 명시적 덮어쓰기만 허용
    { await saveSlot(2); const s = lsGet(2), h = saveHead(s), i = s.indexOf('\n'); const h2 = Object.assign({}, h, { rev: h.rev + 5 }); localStorage.setItem('nbagm_2', 'E' + JSON.stringify(h2) + s.slice(i));
      const r = await saveSlot(2), keep = saveHead(lsGet(2)).rev === h.rev + 5, m = SAVE_RES.msg; const f = await saveSlot(2, true);
      ok('S9', !r && SAVE_RES && keep && /더 최근/.test(m) && f && saveHead(lsGet(2)).rev === G.rev, `더 최근 세이브 → 거부 "${m.slice(0, 50)}…" · 강제 덮어쓰기 ${f}`); }
    // S10 기록 보존: 저장이 선수 연도별 기록(p.hist)·FA 명단을 자르지 않음(이전 slim 제거)
    { const p = G.teams[me()][0]; p.hist = [...Array(12)].map((_, i) => [i - 12, 70, 10, me(), null]); const fa0 = G.fa.length, extra = []; while (G.fa.length < 260) { const q = JSON.parse(JSON.stringify(G.fa[0])); q.id = 990000 + G.fa.length; G.fa.push(q); extra.push(q.id); }
      const before = JSON.stringify(G); await saveSlot(3); await loadSlot(3); const p2 = G.teams[me()].find(x => x.id === p.id);
      ok('S10', p2.hist.length === 12 && G.fa.length === 260 && JSON.stringify(G).length >= before.length - 50, `p.hist 12시즌 유지 ${p2.hist.length} · FA ${G.fa.length}명 유지`); G.fa = G.fa.filter(x => !extra.includes(x.id)); }
    // S11 슬롯 목록: 머리말만으로 메타 표시, 읽을 수 없는 값은 표시만(오류 없음)
    { localStorage.setItem('nbagm_4', 'Zgarbage'); const m1 = await slotMeta(1), m4 = await slotMeta(4); localStorage.removeItem('nbagm_4');
      ok('S11', m1 && m1.ok && /·/.test(m1.meta) && m4 && m4.bad, `슬롯1 "${m1.meta}" · 손상 슬롯 "${m4.meta}"`); }
    // S14 드래프트 뒤 왕복: 드래프트 클래스↔로스터·FA 선수가 같은 객체로 복원(G.drafted === G.draft.cls, slBoard), 본문 크기 감소
    { let k = 0; while (G.phase !== 'draft' && k++ < 900) { for (const m of G.inbox) if (m.opts && m.st !== 'done') resolve(m.id, m.def); if (!stepOne()) break; }
      const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me()) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish();
      const naive = JSON.stringify({ G, rng: RNG.s }).length, packed = packBody().length; await saveSlot(3); const s0 = JSON.stringify(G); await loadSlot(3);
      const pk = G.teams[me()].find(p => p.draftYear === G.year - 1 && p.pick) || allPlayers().find(p => p.draftYear === G.year - 1 && p.pick), udfa = G.fa.find(p => p.udfa === G.year - 1);
      const same = JSON.stringify(G) === s0, idA = G.drafted === G.draft.cls, idB = pk && G.draft.cls.includes(pk), idC = !udfa || slBoard(udfa) != null;
      ok('S14', same && idA && idB && idC && packed < naive * .9, `상태 동일 ${same} · drafted=cls ${idA} · 지명 선수 동일 객체 ${idB} · 미지명 보드 순위 ${udfa ? slBoard(udfa) : '-'} · 본문 ${Math.round(naive / 1024)}KB → ${Math.round(packed / 1024)}KB`); }
    return out;
  }, { vec, want });
  // S12 UI: 저장·설정 화면에 내보내기/가져오기, 저장 버튼 → 슬롯 표시, 가져오기 파일 입력으로 실제 불러오기
  { await pg.evaluate(() => { UI.started = true; go('system'); }); await pg.waitForSelector('#slots button'); const has = await pg.$('[data-a=export]') && await pg.$('#impf') && await pg.$('[data-a=importfile]');
    await pg.click('[data-a=save][data-v="1"]'); await pg.waitForTimeout(400); const toast1 = await pg.textContent('#toast');
    const txt = await pg.evaluate(async () => { const t = await exportSaveText(); G.year += 0; return t; }); const fs = require('fs'), tmp = path.join(require('os').tmpdir(), 'nbagm_import_test.json'); fs.writeFileSync(tmp, txt);
    const before = await pg.evaluate(() => { stepOne(); stepOne(); return G.clock; }); await pg.setInputFiles('#impf', tmp); await pg.click('[data-a=importfile]'); await pg.waitForTimeout(600);
    const after = await pg.evaluate(() => [G.clock, UI.page]); const toast2 = await pg.textContent('#toast');
    const hid = await pg.evaluate(() => { go('owner'); return /구단주 신뢰|신뢰 [+−-]?\d|신뢰Δ|20 아래/.test(document.querySelector('.main').textContent); });
    R.push(['S12', !!has && /저장 완료/.test(toast1) && after[0] === before - 2 && after[1] === 'home' && /무결성 확인/.test(toast2) && !hid, `버튼 ${!!has} · 저장 토스트 "${toast1.trim()}" · 가져오기 진행 시각 ${before}→${after[0]} · 토스트 "${toast2.trim()}" · 구단주 수치 노출 ${hid}`]); }
  // S13 다른 탭: 같은 컨텍스트의 두 번째 탭이 같은 게임을 더 최근에 저장하면 첫 탭에 경고, 첫 탭 저장은 멈춤
  { const p2 = await ctx.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto(url);
    await p2.evaluate(async () => { await loadSlot(1); stepOne(); await saveSlot(1); }); await pg.waitForTimeout(500); const t1 = await pg.textContent('#toast');
    const r = await pg.evaluate(async () => { const ok = await saveSlot(1); return [ok, SAVE_RES.msg]; });
    R.push(['S13', /다른 탭/.test(t1) && !r[0] && /더 최근/.test(r[1]), `첫 탭 경고 "${t1.trim().slice(0, 40)}" · 첫 탭 저장 ${r[0]} "${r[1].slice(0, 40)}"`]); await p2.close(); }
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
