// 시즌 흐름 타임라인(timeline.js) 테스트
// 실행: node NBA_GM/web/tests/timeline_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false;
    const u = me(), cells = (lane) => [...document.querySelectorAll('.tl .tl-row')][lane].querySelectorAll('.tl-c'), card = () => { UI.page = 'home'; render(); return document.querySelector('.tl'); };
    // T0 개막 직후(0경기): 카드가 있고 82칸, 전부 남은 경기(홈/원정)
    { const c = card(), c1 = cells(0); ok('T0', c && c1.length === 82 && [...c1].filter(x => /\bf[ha]\b/.test(x.className)).length === 82 && !G.S.tlR, `82칸 전부 남은 경기, 로그 없음`); }
    while (G.S.day < 33) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; };
    // T1 기록 길이·승패 수가 순위표 기록과 일치
    { reset(); const S = G.S, w = [...S.tlR].filter(c => c === 'W').length, l = [...S.tlR].filter(c => c === 'L').length;
      ok('T1', S.tlR.length === S.day && S.tlI.length === S.day && S.tlD.length === S.day && w === S.rec[u][0] && l === S.rec[u][1], `기록 ${S.tlR.length}칸 = ${S.day}경기, ${w}승 ${l}패 = 순위표 ${S.rec[u]}`); }
    // T2 화면: 지난 칸 승/패 개수·남은 칸 홈/원정 개수·백투백/중계 표지가 상태와 일치
    { reset(); const S = G.S; card(); const c1 = [...cells(0)], wN = c1.filter(x => x.classList.contains('w')).length, lN = c1.filter(x => x.classList.contains('l')).length;
      const hN = c1.filter(x => x.classList.contains('fh')).length, aN = c1.filter(x => x.classList.contains('fa')).length;
      let b2b = 0, tv = 0, hh = 0, aa = 0; for (let d = S.day; d < 82; d++) { if (rlB2B(S, u, d)) b2b++; if (rlTVof(S, u, d)) tv++; rlGame(S, u, d)[0] === u ? hh++ : aa++; }
      const c2 = [...cells(1)], b2bN = c2.filter((x, i) => i >= S.day && /\bb2b\b|\bbt2\b/.test(x.className)).length, tvN = c2.filter((x, i) => i >= S.day && /\btv\b|\bbt2\b/.test(x.className)).length;
      ok('T2', wN === S.rec[u][0] && lN === S.rec[u][1] && hN === hh && aN === aa && b2bN === b2b && tvN === tv && c1[S.day].classList.contains('now'), `승 ${wN} 패 ${lN} 홈 ${hN} 원정 ${aN} 백투백 ${b2bN} 중계 ${tvN}`);
      const t = document.querySelector('.tl').innerText.replace(/\s+/g, ' ');
      ok('T2b', t.includes(`남은 ${82 - S.day}경기 · 홈 ${hh} 원정 ${aa}`) && t.includes(`남은 백투백 ${b2b}회`) && t.includes(`남은 전국 중계 ${tv}경기`), '칩 요약이 계산과 일치'); }
    // T3 연승/연패·최근 10경기 칩이 기록과 일치
    { reset(); const S = G.S, R2 = S.tlR; let bw = 0, bl = 0, cw = 0, cl = 0; for (const c of R2) { if (c === 'W') { cw++; cl = 0 } else { cl++; cw = 0 } bw = Math.max(bw, cw); bl = Math.max(bl, cl); }
      const L10 = R2.slice(-10), w10 = [...L10].filter(c => c === 'W').length; card(); const t = document.querySelector('.tl').innerText.replace(/\s+/g, ' ');
      ok('T3', t.includes(`최근 10경기 ${w10}승 ${10 - w10}패`) && t.includes(`시즌 최장 ${bw}연승 · ${bl}연패`), `최장 ${bw}연승 ${bl}연패, 최근10 ${w10}승`); }
    // T4 마감·올스타 깃발 위치, 지난 뒤엔 흐리게
    { reset(); card(); const fl = [...document.querySelectorAll('.tl .tl-f')], dl = fl.find(x => x.classList.contains('dl')), as = fl.find(x => x.classList.contains('as'));
      ok('T4', dl && as && dl.style.gridColumn.startsWith(`${DEADLINE_DAY + 1}`) && as.style.gridColumn.startsWith(`${ALLSTAR_DAY + 1}`) && !dl.classList.contains('pst'), '마감 53번째 칸·올스타 57번째 칸');
      while (G.S.day <= DEADLINE_DAY) stepOne(); card(); const dl2 = document.querySelector('.tl .tl-f.dl'); ok('T4b', dl2 && dl2.classList.contains('pst'), '마감 지나면 흐리게'); }
    // T5 부상: 막대·결장 칸이 생기고, 회복하면 사라진다. 부상 기간은 공개된 값 그대로
    { reset(); const S = G.S, R8 = G.teams[u].slice().sort((a, b) => b.est - a.est); for (const p of R8) delete S.inj[p.id]; S.inj[R8[1].id] = { g: 9, txt: '발목 염좌', g0: 9 }; card();
      const bar = document.querySelector('.tl .tl-b'), c4 = [...cells(3)], fu = c4.filter((x, i) => i >= S.day && /\bin\d/.test(x.className)).length;
      ok('T5', bar && bar.innerText.includes('발목 염좌') && bar.innerText.includes('9경기') && bar.style.gridColumn === `${S.day + 1} / ${S.day + 10}` && fu === 9, `막대 ${bar && bar.style.gridColumn}, 남은 결장 칸 ${fu}`);
      delete S.inj[R8[1].id]; card(); ok('T5b', !document.querySelector('.tl .tl-b') && [...cells(3)].filter((x, i) => i >= S.day && /\bin\d/.test(x.className)).length === 0, '회복하면 막대·표시 사라짐');
      S.inj[R8[0].id] = { g: 999, txt: '전방십자인대 파열', g0: 999 }; card(); const bar2 = document.querySelector('.tl .tl-b'); ok('T5c', bar2 && bar2.innerText.includes('시즌 아웃') && bar2.style.gridColumn === `${S.day + 1} / 83`, '시즌 아웃은 시즌 끝까지'); }
    // T6 옛 세이브(로그 없음): 지난 칸은 '기록 없음'으로 렌더되고 다음 경기부터 정렬해 쌓인다
    { reset(); const S = G.S, d0 = S.day; delete S.tlR; delete S.tlI; delete S.tlD; const c = card(), c1 = [...cells(0)];
      const nN = c1.filter(x => x.classList.contains('n')).length; ok('T6', c && nN === d0 && c1.length === 82 && /기록 없음/.test(document.querySelector('.tl').innerText), `기록 없음 ${nN}칸`);
      stepOne(); const S2 = G.S; ok('T6b', S2.tlR.length === d0 + 1 && S2.tlR.slice(0, d0) === '-'.repeat(d0) && /[WL]/.test(S2.tlR[d0]), '로그가 날짜에 맞춰 이어짐'); }
    // T7 저장·불러오기 왕복에서 기록 유지
    { reset(); const S = G.S, before = [S.tlR, S.tlI, S.tlD].join('|'); const pk = await packSave({ slot: 0 }), U = await unpackSave(pk.str); const S2 = U.G.S;
      ok('T7', [S2.tlR, S2.tlI, S2.tlD].join('|') === before, '세이브 왕복 후 동일'); }
    // T8 읽기 전용: 화면을 그려도 G·RNG가 변하지 않는다
    { reset(); const a = JSON.stringify(G), r = RNG.s; for (let i = 0; i < 3; i++) { card(); UI.page = 'league'; UI.tab = UI.tab || {}; UI.tab.league = 'sched'; render(); } ok('T8', JSON.stringify(G) === a && RNG.s === r, '그리기만으로 상태 변화 없음'); }
    // T9 지난 칸을 누르면 경기센터(박스) 모달, 일정 탭에도 카드가 있다
    { reset(); card(); const c = document.querySelector('.tl .tl-c.clk'); c.click(); await new Promise(r => setTimeout(r, 50)); const modal = UI.modal && UI.modal.t === 'box';
      UI.modal = null; UI.page = 'league'; UI.tab = UI.tab || {}; UI.tab.league = 'sched'; render(); ok('T9', modal && !!document.querySelector('.tl') && /우리 경기 결과/.test(document.body.innerText), `칸 클릭 → 경기센터 ${modal}, 리그 일정 탭 카드`); }
    // T10 숨은 값이 화면에 없다(피로·몸 상태 수치·추정 OVR 등)
    { reset(); const S = G.S; const p = G.teams[u].slice().sort((a, b) => b.est - a.est)[0]; S.rf[p.id] = 91.37; card(); const t = document.querySelector('.tl').innerHTML;
      ok('T10', !t.includes('91.37') && !/피로도|\brf\b|fatigue/i.test(t), t.length + ' ' + '피로 값 미노출(부상명 피로골절은 공개 정보)'); void(0, '피로 값 미노출'); }
    // T11 같은 시드·같은 진행이면 결과 동일(로그가 시뮬을 바꾸지 않는다) — 로그 문자열이 순위표와 동일한 승패 순서
    { reset(); const S = G.S; const seq = G.userLog.map(g => (g.h === u ? g.ph > g.pa : g.pa > g.ph) ? 'W' : 'L').join(''); ok('T11', S.tlR.endsWith(seq) && seq.length === Math.min(30, S.day), '최근 30경기 userLog와 로그 일치'); }
    // T12 시즌 끝까지: 82칸 모두 기록, 남은 경기 칩 없음
    { reset(); while (G.S.day < 82 && G.phase === 'reg') stepOne(); const S = G.S; card(); const t = document.querySelector('.tl') ? document.querySelector('.tl').innerText : '';
      ok('T12', S.tlR.length === 82 && !/남은 \d+경기/.test(t) && /정규시즌 종료/.test(t), `종료 시 ${S.tlR.length}칸`); }
    // T14 달력: 우리 경기 82개가 날짜 칸에 하나씩, 달 수는 경기 날짜 범위와 일치, 날짜는 dayDate와 같다
    const cal = () => { UI.page = 'league'; UI.tab = UI.tab || {}; UI.tab.league = 'sched'; render(); return document.querySelector('.cal'); };
    { reset(); UI.cal = null; const c = cal(), S = G.S, g = [...c.querySelectorAll('.cl-g')], ms = new Set(); for (let d = 0; d < 82; d++) { const [y, m] = dayDate(2026 + G.year, d); ms.add(y * 100 + m); }
      const t0 = g[0].title, [, m0, d0] = dayDate(2026 + G.year, 0);
      ok('T14', g.length === 82 && c.querySelectorAll('.cl-m').length === ms.size && t0.includes(`${m0}월 ${d0}일`), `경기 칸 ${g.length}, 달 ${c.querySelectorAll('.cl-m').length}`); }
    // T15 달력 표지 개수 = 일정 계산 (백투백·중계·마감·올스타 각각)
    { reset(); const c = cal(), S = G.S; let b2b = 0, tv = 0; for (let d = 0; d < 82; d++) { if (rlB2B(S, u, d)) b2b++; if (rlTVof(S, u, d)) tv++; }
      ok('T15', c.querySelectorAll('.cl-g .cl-b2b').length === b2b && c.querySelectorAll('.cl-g .cl-tv').length === tv && c.querySelectorAll('.cl-g .cl-dl').length === 1 && c.querySelectorAll('.cl-g .cl-as').length === 1, `백투백 ${b2b} 중계 ${tv}`); }
    // T16 지난 칸 승패 수 = 순위표 기록, 오늘 칸 1개
    { reset(); const c = cal(), S = G.S; ok('T16', c.querySelectorAll('.cl-g.w').length === S.rec[u][0] && c.querySelectorAll('.cl-g.l').length === S.rec[u][1] && c.querySelectorAll('.cl-g.now').length === 1, `승 ${c.querySelectorAll('.cl-g.w').length} 패 ${c.querySelectorAll('.cl-g.l').length}`); }
    // T17 필터: 전국 중계 / 백투백 / 홈 / 원정 / 상대 구단 — 맞는 칸만 선명, 개수 일치, 해제하면 복귀
    { reset(); UI.cal = null; const S = G.S, cnt = f => { UI.cal = { opp: '', f }; const c = cal(); return c.querySelectorAll('.cl-g:not(.off)').length; };
      let tv = 0, b2b = 0, hm = 0; for (let d = 0; d < 82; d++) { if (rlTVof(S, u, d)) tv++; if (rlB2B(S, u, d)) b2b++; if (rlGame(S, u, d)[0] === u) hm++; }
      const opp = rlGame(S, u, 0)[0] === u ? rlGame(S, u, 0)[1] : rlGame(S, u, 0)[0]; let oc = 0; for (let d = 0; d < 82; d++) { const g = rlGame(S, u, d); if (g[0] === opp || g[1] === opp) oc++; }
      UI.cal = { opp: String(opp), f: '' }; const c2 = cal(), on = c2.querySelectorAll('.cl-g:not(.off)').length;
      ok('T17', cnt('tv') === tv && cnt('b2b') === b2b && cnt('home') === hm && cnt('away') === 82 - hm && on === oc && cnt('') === 82, `중계 ${tv} 백투백 ${b2b} 홈 ${hm} / 상대 ${teamName(opp)} ${oc}경기`); }
    // T18 필터 버튼·셀렉트 클릭 동작
    { reset(); UI.cal = null; cal(); document.querySelector('.cal [data-a="calf"][data-v="tv"]').click(); await new Promise(r => setTimeout(r, 20)); const a1 = UI.cal.f === 'tv'; document.querySelector('.cal [data-a="calf"][data-v="tv"]').click(); await new Promise(r => setTimeout(r, 20)); const a2 = UI.cal.f === '';
      const sel = document.querySelector('.cal select[data-a="calopp"]'); sel.value = sel.options[2].value; sel.dispatchEvent(new Event('change', { bubbles: true })); await new Promise(r => setTimeout(r, 20)); ok('T18', a1 && a2 && UI.cal.opp === sel.options[2].value, '버튼 토글·상대 선택'); UI.cal = null; }
    // T19 달력 지난 칸 클릭 → 경기센터, 읽기 전용
    { reset(); UI.cal = null; const c = cal(), a = JSON.stringify(G), r = RNG.s; for (let i = 0; i < 3; i++) cal(); const same = JSON.stringify(G) === a && RNG.s === r; document.querySelector('.cal .cl-g.clk').click(); await new Promise(r2 => setTimeout(r2, 40)); ok('T19', same && UI.modal && UI.modal.t === 'box', `읽기 전용 ${same}, 칸 클릭 → 경기센터`); UI.modal = null; }
    return out;
  });
  // T13 360px 폭: 페이지 가로 넘침 없음(타임라인은 카드 안에서만 가로 스크롤)
  const m = await b.newPage({ viewport: { width: 360, height: 800 } }); m.on('pageerror', e => errs.push(e.message));
  await m.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const M = await m.evaluate(async () => { previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 20) stepOne(); UI.page = 'home'; render();
    const el = document.querySelector('.tl'); return { has: !!el, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, cardOver: el ? el.scrollWidth - el.clientWidth : -1 }; });
  R.push(['T13', M.has && M.over <= 1, `360px 페이지 가로 넘침 ${M.over}px`]);
  const M2 = await m.evaluate(() => { UI.page = 'league'; UI.tab = UI.tab || {}; UI.tab.league = 'sched'; render(); return { has: !!document.querySelector('.cal'), over: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
  R.push(['T20', M2.has && M2.over <= 1, `360px 일정 탭 가로 넘침 ${M2.over}px`]);
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
