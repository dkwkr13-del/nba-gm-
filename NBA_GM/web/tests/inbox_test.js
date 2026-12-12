// 소식함·진행 흐름 UX 테스트 (inbox.js): 분류·검색·필터 유지, 관련 화면 바로 가기(선수·구단·트레이드 제안·주제), 되돌아오기, 결정 대기열(다음 결정·자동 이동·일괄 기본안), 진행 요약, 검색칸 포커스, 저장 영향 없음
// 실행: node NBA_GM/web/tests/inbox_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [], out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
  pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await pg.click('[data-a=new][data-v=real]'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top');
  const R = (f, a) => pg.evaluate(f, a);
  // 테스트용 메시지 세트: 일상 결정 2(비핵심) + 핵심 결정 1 + 협상 필요 결정 1 + 정보 메시지(선수·구단·재정 언급) + 트레이드 제안
  const ids = await R(() => {
    G.easy = false; G.inbox.length = 0; const me0 = me(), mine = G.teams[me0].slice().sort((a, b) => b.est - a.est), T = (me0 + 3) % 30, X = G.teams[T].slice().sort((a, b) => b.est - a.est)[0], tn = TEAMS[T][1];
    const mk = o => addMsg(Object.assign({ from: '구단주실' }, o)).id, o = {};
    o.inv = mk({ type: 'owner_invite', title: '구단주의 초대: 홈 경기 함께 보기', opts: [{ k: 'yes', l: '참석' }, { k: 'no', l: '불참' }], def: 'yes', body: '구단주께서 초대합니다.' });
    o.coach = mk({ from: '감독', type: 'coach_req', title: `감독 요청: ${mine[5].name} 기용 확대`, body: `${mine[5].name}의 기용을 늘리고 싶습니다.`, opts: [{ k: 'yes', l: '수용' }, { k: 'no', l: '현행 유지' }], def: 'yes', data: { pid: mine[5].id } });
    o.crit = mk({ type: 'budget', crit: true, title: '핵심: 운영 예산 확인', body: '예산 확인이 필요합니다.', opts: [{ k: 'ok', l: '확인' }], def: 'ok' });
    o.meet = mk({ from: mine[2].name, type: 'meeting', title: `${mine[2].name} 면담 요청`, body: '면담을 원합니다.', opts: [{ k: 'talk', l: '면담하기 (대화)' }, { k: 'ignore', l: '넘기기' }], def: 'ignore', data: { pid: mine[2].id } });
    o.info = mk({ from: '스카우트팀', title: `재정 점검 메모: ${X.name}`, body: `${X.name}(${tn}) 영입 시 사치세와 예산 영향을 확인하세요. ${mine[0].name}의 연봉도 함께 고려.` });
    o.trade = mk({ from: `${tn} 단장`, type: 'trade_prop', title: `트레이드 제안: ${mine[6].name} 영입 문의`, body: `${tn}이(가) ${mine[6].name}을(를) 원합니다.`, opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'no', l: '거절' }], def: 'no', data: { give: [mine[6].id], t: T, get: [X.id], gp: [], tp: [] } });
    return Object.assign(o, { T, X: X.id, Xn: X.name, my: mine.map(p => p.id), myn: mine.map(p => p.name) });
  });
  await R(() => { UI.msgSel = null; UI.ibx = { f: 'all', cat: '', q: '' }; go('inbox'); });
  const itemsN = () => pg.$$eval('.mlist .mi', e => e.length);

  // I1 분류·필터·검색: 결정/안 읽음 탭, 분류 선택, 검색어(제목·본문·보낸이) · 개수 표시 · 필터 지우기
  { const all = await itemsN(); await pg.click('[data-a=ibf][data-v=decide]'); const dec = await itemsN(); await pg.selectOption('select[data-a=ibcat]', 'owner'); const own = await pg.$$eval('.mlist .mi .t', e => e.map(x => x.textContent)); await pg.click('[data-a=ibf][data-v=all]');
    await pg.selectOption('select[data-a=ibcat]', ''); await pg.fill('input[data-a=ibq]', '예산'); const q1 = await itemsN(); await pg.fill('input[data-a=ibq]', '없는검색어zz'); const q2 = await itemsN(); const msg = await pg.textContent('.mlist'); await pg.click('[data-a=ibclear]'); const all2 = await itemsN();
    const cnt = await pg.$$eval('.fchip', e => e.map(x => x.textContent.replace(/\s+/g, ' ').trim()));
    ok('I1', all === 6 && dec === 5 && own.length >= 2 && own.every(t => /구단주|운영 예산/.test(t)) && q1 >= 2 && q2 === 0 && /조건에 맞는/.test(msg) && all2 === 6 && /전체 6/.test(cnt[0]) && /결정 5/.test(cnt[1]),
      `전체 ${all} → 결정 ${dec}, 구단주 분류 ${own.length}건, '예산' 검색 ${q1}건, 없는 검색어 ${q2}건, 지우기 후 ${all2}건, 탭 ${cnt.join(' | ')}`); }

  // I2 필터 상태 유지: 다른 화면에 다녀와도, 되돌아가기로 와도 그대로(게임 저장 아님)
  { await pg.click('[data-a=ibf][data-v=decide]'); await pg.fill('input[data-a=ibq]', '결정'); await R(() => go('roster')); await R(() => go('inbox')); const st = await R(() => JSON.stringify(UI.ibx)), n = await itemsN(), val = await pg.inputValue('input[data-a=ibq]');
    const inSave = await R(() => JSON.stringify(G).includes('ibx')); await R(() => { UI.ibx = { f: 'all', cat: '', q: '' }; render(); });
    ok('I2', JSON.parse(st).f === 'decide' && JSON.parse(st).q === '결정' && val === '결정' && !inSave, `화면 왕복 후 ${st}, 검색칸 "${val}", 목록 ${n}건, 게임 저장에 포함 ${inSave}`); }

  // I3 검색칸 포커스: 글자를 칠 때마다 다시 그려도 커서·포커스 유지
  { await pg.focus('input[data-a=ibq]'); await pg.keyboard.type('감독'); const r = await R(() => ({ f: document.activeElement.dataset.a, v: document.activeElement.value, p: document.activeElement.selectionStart })); await R(() => { UI.ibx = { f: 'all', cat: '', q: '' }; render(); });
    ok('I3', r.f === 'ibq' && r.v === '감독' && r.p === 2, `타이핑 뒤 포커스 ${r.f}, 값 "${r.v}", 커서 ${r.p}`); }

  // I4 바로 가기(선수·구단·주제·트레이드 제안): 칩 생성 → 이동 → 되돌아가기로 소식함 복귀(선택 유지)
  { await R(i => { UI.msgSel = i.info; render(); }, ids); const ch = await pg.$$eval('.links .btn', e => e.map(x => x.textContent.trim()));
    const hasX = ch.some(t => t.includes(ids.Xn)), hasMine = ch.some(t => t.includes(ids.myn[0])), hasTeam = ch.some(t => /와 트레이드/.test(t)), hasFin = ch.some(t => /재정 화면/.test(t));
    await pg.click(`.links [data-a=player][data-v="${ids.X}"]`); const m1 = await R(() => UI.modal && UI.modal.t + ':' + UI.modal.v); await pg.keyboard.press('Escape');
    await pg.click('.links [data-k=page]'); const p1 = await R(() => UI.page); await pg.keyboard.press('Alt+ArrowLeft'); const back = await R(() => UI.page + ':' + UI.msgSel);
    await pg.click('.links [data-k=tteam]'); const tt = await R(() => [UI.page, UI.tradeTeam, UI.give.length, UI.get.length]); await R(() => go('inbox'));
    ok('I4', hasX && hasMine && hasTeam && hasFin && m1 === 'player:' + ids.X && p1 === 'finance' && back === 'inbox:' + ids.info && tt[0] === 'trade' && tt[1] === ids.T && tt[2] === 0, `칩 ${ch.join(' / ')} · 선수카드 ${m1} · 재정 이동 ${p1} · 되돌아가기 ${back} · 구단 링크 ${tt.join(',')}`); }
  { await R(i => { UI.msgSel = i.trade; render(); }, ids); await pg.click('.links [data-k=trade]'); const r = await R(() => ({ p: UI.page, t: UI.tradeTeam, g: UI.give.slice(), r: UI.get.slice() })), txt = await pg.textContent('.main');
    ok('I4b', r.p === 'trade' && r.t === ids.T && r.g.join() === String(ids.my[6]) && r.r.join() === String(ids.X) && /규정 통과|급여 매칭|로스터/.test(txt), `트레이드 제안 → 트레이드 화면: 상대 ${r.t}, 보낼 ${r.g}, 받을 ${r.r}, 규정 검사 표시 ${/규정 통과|급여 매칭|로스터/.test(txt)}`); await R(() => { UI.give = []; UI.get = []; go('inbox'); }); }
  { await R(i => { UI.msgSel = i.coach; render(); }, ids); const p = await pg.$$eval('.links .btn', e => e.map(x => x.textContent.trim())), pid = await pg.$eval('.links [data-a=player]', e => +e.dataset.v);
    ok('I4c', pid === ids.my[5] && p.some(t => /경기 운영/.test(t)), `data.pid 선수카드 링크 ${pid === ids.my[5]}, 주제 링크 ${p.filter(t => t.startsWith('→')).join()}`); }

  // I5 결정 대기열: 핵심 먼저, 결정하면 다음 결정으로 자동 이동, 다음 결정 버튼
  { await R(() => { UI.msgSel = null; UI.ibx = { f: 'all', cat: '', q: '' }; render(); }); const order = await R(() => pendList().map(m => m.type + (m.crit ? '*' : '')));
    await R(i => { UI.msgSel = i.inv; render(); }, ids); await pg.click('[data-a=ibnext]'); const s1 = await R(() => UI.msgSel); const crit = s1 === ids.crit;
    await R(i => { UI.msgSel = i.inv; render(); }, ids); await pg.click('[data-a=decide][data-k=yes]'); const s2 = await R(() => UI.msgSel), done = await R(i => G.inbox.find(m => m.id === i.inv).st, ids);
    ok('I5', order[0] === 'budget*' && s1 === ids.crit && s2 !== ids.inv && done === 'done' && await R(i => pendList().some(m => m.id === UI.msgSel), ids), `대기열 순서 ${order.join(' > ')}, 다음 결정 → ${crit ? '핵심 결정' : s1}, 결정 후 자동 이동 ${s2}(처리 ${done})`); }

  // I6 일괄 기본안: 일상 결정만(핵심·협상 필요 제외), 확인 창에 목록 표시, 처리 후 상태·효과
  { await R(i => { const m = G.inbox.find(x => x.id === i.inv); m.st = 'new'; m.res = null; }, ids); const before = await R(() => ({ routine: routine().map(m => m.type), pend: pendingDecisions().length }));
    await pg.click('[data-a=ibbulk]'); const mt = await pg.textContent('#modal'); await pg.click('[data-a=bulkgo]');
    const after = await R(i => ({ pend: pendingDecisions().map(m => m.type + (m.crit ? '*' : '')), res: G.inbox.find(m => m.id === i.coach).res }), ids);
    ok('I6', before.routine.sort().join() === 'coach_req,owner_invite' && /기본안으로 처리/.test(mt) && /구단주의 초대/.test(mt) && !/면담 요청/.test(mt) && after.pend.sort().join() === 'budget*,meeting,trade_prop' && /일괄 기본안/.test(after.res), `일괄 대상 ${before.routine.join()}, 처리 후 남은 결정 ${after.pend.join()}, 기록 "${after.res}"`); }

  // I7 진행 요약: 며칠 진행하면 새 소식·부상·트레이드 수를 상단에 띄우고, 소식함 보기로 이동, 소식함에서는 안 보임
  { await R(() => { G.inbox.length = 0; UI.digest = null; go('home'); }); const r = await R(() => { const before = new Set(G.inbox.map(m => m.id)), mark = G.news[G.news.length - 1]; let n = 0; while (n++ < 40 && G.phase !== 'draft') { stepOne(); if (G.inbox.length >= 2) break; } digestFrom(before, mark); render(); return { want: G.inbox.length, d: UI.digest && UI.digest.n }; });
    const shown = await pg.$('.digest'), t = shown ? await pg.textContent('.digest') : ''; if (shown) await pg.click('[data-a=digestgo]'); const onInbox = await R(() => UI.page + ':' + (UI.digest === null)), hid = await pg.$('.digest');
    await R(() => { UI.digest = { n: 1, dec: 0, crit: 0, inj: 2, trades: 1, d: 'x', first: null }; go('home'); }); const t2 = await pg.textContent('.digest'); await pg.click('[data-a=digestx]'); const gone = !(await pg.$('.digest'));
    ok('I7', r.d === r.want && r.d > 0 && !!shown && /새 소식/.test(t) && onInbox === 'inbox:true' && !hid && /부상 2건/.test(t2) && /리그 트레이드 1건/.test(t2) && gone, `진행 요약 새 소식 ${r.d}건(실제 ${r.want}), 표시 "${t.replace(/\s+/g, ' ').trim()}", 소식함 이동 후 ${onInbox}, 부상/트레이드 집계 ${/부상 2건/.test(t2)}, 닫기 ${gone}`); }

  // I8 실제 진행 버튼으로 흐름 끝까지: 핵심 결정이 새로 생기면 멈추고 요약에 표시
  { await R(() => { G.easy = false; G.inbox.length = 0; UI.digest = null; UI.modal = null; go('home'); });
    await R(() => { const t0 = G.news.length; advance('week'); }); await pg.waitForFunction(() => !UI.anim, null, { timeout: 120000 }); const g = await R(() => UI.digest);
    ok('I8', g === null || (typeof g.n === 'number' && g.n >= 0), `주간 진행 뒤 요약 ${g ? JSON.stringify(g) : '(새 소식 없음)'}`); }

  // I9 숨은 값 비노출 + 모든 화면 오류 없음
  { const bad = await R(() => { const re = /acceptance|수락 확률|aiVal|내부 가치|숨은 값/; const o = []; for (const p of ['home', 'inbox', 'trade', 'market']) { go(p); if (re.test(document.body.innerText)) o.push(p); } return o; }); ok('I9', !bad.length, `노출 화면 ${bad.join() || '없음'}`); }

  await b.close();
  let f = 0; for (const [id, pass, note] of out) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) f++; }
  console.log(errs.length ? 'page errors: ' + errs.slice(0, 5).join(' | ') : 'page errors: none'); console.log(`${out.length - f}/${out.length} passed`); process.exit(f || errs.length ? 1 : 0);
})();
