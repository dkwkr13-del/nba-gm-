// 선수단 탭 분리 · 선수 카드 탭 정리(2026-12-19) 테스트 — 화면만, 게임 상태 불변
// 실행: node NBA_GM/web/tests/pcard_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']), wait = () => new Promise(r => setTimeout(r, 30));
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 30) stepOne();
    const u = me(); let A = JSON.stringify(G); const RS = RNG.s;
    // T1 선수단: 기본 탭은 명단(표 있음, 한눈에 없음), 계약·구성 탭은 한눈에만
    UI.modal = null; UI.tab = {}; UI.page = 'roster'; render(); const l1 = !!document.querySelector('table[data-table=roster]'), o1 = !!document.querySelector('.ov');
    document.querySelector('.sub button[data-v=roster][data-s=glance]').click(); await wait(); const l2 = !!document.querySelector('table[data-table=roster]'), o2 = !!document.querySelector('.ov .ov-board');
    ok('T1', l1 && !o1 && !l2 && o2, `명단 ${l1}/${l2}, 한눈에 ${o1}/${o2}`);
    document.querySelector('.sub button[data-s=list]').click(); await wait(); ok('T1b', !!document.querySelector('table[data-table=roster]') && UI.tab.roster === 'list', '명단으로 돌아옴');
    // T2 선수 카드 머리: 이름·포지션·나이·OVR 등급·계약 한 줄·기분
    const p = G.teams[u].slice().sort((a, c) => c.est - a.est)[0]; UI.modal = { t: 'player', v: p.id }; render();
    const m = document.querySelector('#modal .modal.pcard'), key = m && m.querySelector('.schips').textContent;
    ok('T2', m && m.querySelector('h2').textContent.includes(p.name) && /OVR/.test(key) && key.includes(mon(p.sal)) && /기분/.test(key), key);
    // T3 탭: 개요 기본, 누르면 그 탭만 보임, 모든 탭에 내용
    const vis = () => [...document.querySelectorAll('.ptp')].filter(x => !x.hidden).map(x => x.dataset.p), tabs = [...document.querySelectorAll('.ptabs button')].map(x => x.dataset.v);
    let okT = vis().join() === 'ov'; for (const k of tabs) { document.querySelector(`.ptabs button[data-v=${k}]`).click(); await wait(); const v = vis(), pane = document.querySelector(`.ptp[data-p=${k}]`); if (v.join() !== k || !pane.textContent.trim()) okT = false; }
    ok('T3', okT && tabs.length >= 4, `탭 ${tabs.join(',')}`);
    // T4 예전 내용이 모두 카드 안에 남아 있음
    const html = document.querySelector('#modal').innerHTML, need = ['스카우팅 리포트', '한눈에', '신체·운동능력', '시즌별 기록', '수상 내역', '계약·부상', '계약·가치', '시장 추정 가치', '트레이드 가치', '공개 지표', '계약 성향', '성향 관찰', '플레이 경향', '관심 선수'];
    const miss = need.filter(x => !html.includes(x)); ok('T4', !miss.length, miss.length ? '빠짐: ' + miss.join(',') : '모두 있음');
    // T5 같은 내용이 두 번 나오지 않음: 수상 줄은 한 곳, OVR 범위는 머리·스카우팅에만
    const t5 = document.querySelector('#modal').textContent; ok('T5', (t5.match(/수상·선정/g) || []).length <= 1 && !/OVR 평가/.test(t5), `수상 ${(t5.match(/수상·선정/g) || []).length}회`);
    // T6 다른 선수를 열면 개요로
    const q = G.teams[u].slice().sort((a, c) => c.est - a.est)[1]; UI.modal = { t: 'player', v: q.id }; render(); ok('T6', vis().join() === 'ov', '새 카드는 개요부터');
    // T7 FA·상대 팀 선수 카드도 오류 없이
    let e7 = ''; try { for (const x of G.fa.slice(0, 5).concat(G.teams[(u + 3) % 30].slice(0, 5))) { UI.modal = { t: 'player', v: x.id }; render(); if (!document.querySelector('.pcard .ptabs')) e7 = '탭 없음 ' + x.name; } } catch (e) { e7 = e.message; } ok('T7', !e7, e7 || 'FA·상대 선수 10명');
    // T7b 세부 능력치: 줄마다 하나(30줄), 묶음 7개에 평균 등급 / 시즌별 기록: 실제 기록 줄 + 경기·스틸·블록·TS% 칸
    { UI.modal = { t: 'player', v: p.id }; render(); const rows = document.querySelectorAll('.rtc .rtr').length, grs = document.querySelectorAll('.rtc .rtgp .rtsum b').length, th = [...document.querySelectorAll('.sst th')].map(x => x.textContent).join(',');
      const real = !p.real || p.real.src !== 'stats' || !!document.querySelector('.sst tr.real');
      const tp = document.querySelector('.ptp[data-p=per]'), shot = !p.tn || !!tp.querySelector('.shotbar i'), rtop = document.querySelectorAll('.rttop .tile').length;
      ok('T7b0', shot && rtop === 1 + RT_TOP.length && !/플레이 스타일/.test(document.querySelector('.ptp[data-p=ov]').textContent), `슛 막대 ${shot}, 한눈에 칸 ${rtop}`);
      ok('T7b', rows === RT_AT.length && grs === RT_SECT.reduce((a, x) => a + x[1].length, 0) && /스틸/.test(th) && /블록/.test(th) && /TS%/.test(th) && /자유투%/.test(th) && real, `능력치 ${rows}줄·묶음 ${grs}, 실제 줄 ${real}`); }
    // T7c 수상 내역: 시즌 끝 수상이 시즌별로 표시(신인왕·득점왕 기록 포함)
    { const B = JSON.stringify(G), BR = RNG.s; const x = G.teams[u][3]; const h = honOf(x); h.y.push({ y: G.year, k: 'roy' }, { y: G.year, k: 'as' }); h.as++; h.roy = 1; UI.modal = { t: 'player', v: x.id }; render();
      const t = document.querySelector('.ptp[data-p=rec]').textContent; ok('T7c', /수상 내역/.test(t) && /신인왕/.test(t) && /올스타/.test(t) && t.includes(seasonLabel(G.year)), '신인왕·올스타 줄'); G = JSON.parse(B); RNG.s = BR; }
    // T8 그리기·탭 전환만으로 상태 변화 없음
    UI.modal = null; render(); ok('T8', JSON.stringify(G) === A && RNG.s === RS, '상태·난수 그대로');
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
