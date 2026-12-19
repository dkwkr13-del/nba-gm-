// 화면 없는 엔진 묶음(nba_core.js) 테스트 — 엔진·화면 분리(2026-12-15)
// 실행: node NBA_GM/web/tests/headless_test.js   (먼저 python3 NBA_GM/web/build.py)
const fs = require('fs'), path = require('path'), vm = require('vm');
const W = path.resolve(__dirname, '..'), { loadCore, runSeasons, stateHash } = require(path.join(W, 'sim_node.js'));
const out = [], ok = (id, c, n) => { out.push([id, !!c, n || '']); console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n); };
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, '""');
(async () => {
  const idx = fs.readFileSync(path.join(W, 'index.html'), 'utf8'), files = [...idx.matchAll(/src="([a-z_0-9]+\.js)"/g)].map(m => m[1]);
  const UIF = JSON.parse(fs.readFileSync(path.join(W, 'build.py'), 'utf8').match(/UI_FILES = (\[[^\]]*\])/)[1].replace(/'/g, '"')), core = files.filter(f => !UIF.includes(f));
  const bundle = fs.readFileSync(path.join(W, 'nba_core.js'), 'utf8');

  // H1 묶음이 최신이고 엔진 파일만 담았다: 머리말의 파일 목록 = index.html에서 화면 파일을 뺀 목록, 내용 = 그 파일들을 이은 것
  { const hdr = bundle.slice(0, bundle.indexOf('\n')), L = (hdr.match(/파일: (.*) \*\//) || [])[1] || '';
    const body = core.map(f => fs.readFileSync(path.join(W, f), 'utf8').replace(/\r\n/g, '\n') + '\n').join('').replace(/if \(typeof module !== 'undefined'\) module\.exports/g, 'if (false) module.exports');
    ok('H1', L === core.join(' ') && bundle.slice(hdr.length + 1) === body && !UIF.some(f => L.split(' ').includes(f)), `엔진 파일 ${core.length}개, 화면 파일 ${UIF.length}개 제외, 내용 일치 ${bundle.slice(hdr.length + 1) === body}`); }

  // H2 엔진 파일은 브라우저·화면 이름을 쓰지 않는다(주석·문자열 밖 코드 기준)
  { const BAD = /(?<![\w.$])(document|window|localStorage|sessionStorage|navigator|requestAnimationFrame|setInterval|UI|render|render0|toast|viewSandbox)(?![\w$])\s*[.(]/; const hit = [];
    for (const f of core) strip(fs.readFileSync(path.join(W, f), 'utf8')).split('\n').forEach((l, i) => { const m = l.match(BAD); if (m && !/typeof\s+\w+\s*[!=]==/.test(l.slice(Math.max(0, m.index - 30), m.index + m[0].length))) hit.push(`${f}:${i + 1} ${m[1]}`); });
    ok('H2', hit.length === 0, `브라우저·화면 이름 사용 ${hit.length}${hit.length ? ' ' + hit.slice(0, 5).join(' | ') : ''}`); }

  // H6 엔진 파일에 HTML 조각이 없다(2026-12-19 완전 분리 1단계 — 화면 카드·표시 조각은 cards.js·views.js 등 화면 파일에)
  { const TAG = /<(div|span|table|tr|td|th|h[1-6]|b|i|button|details|summary|select|option|input|label|section|p|br|small|em|strong|a)[\s>\/]/, hit = [];
    for (const f of core) fs.readFileSync(path.join(W, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '').split('\n').forEach((l, i) => { if (TAG.test(l)) hit.push(`${f}: ${l.trim().slice(0, 60)}`); });
    ok('H6', hit.length === 0, `엔진 파일의 HTML 줄 ${hit.length}${hit.length ? ' ' + hit.slice(0, 4).join(' | ') : ''}`); }

  // H3 DOM 없는 node vm에서 새 게임 → 한 시즌 + 오프시즌을 오류 없이 진행하고, 같은 시드는 늘 같은 결과
  const E1 = loadCore(), t1 = Date.now(), r1 = runSeasons(E1, { seed: 11, team: 4, seasons: 1 }), s1 = (Date.now() - t1) / 1000;
  const E2 = loadCore(), r2 = runSeasons(E2, { seed: 11, team: 4, seasons: 1 });
  const noDom = vm.runInContext("typeof document === 'undefined' && typeof window === 'undefined' && typeof UI === 'undefined' && typeof render === 'undefined'", E1.ctx);
  ok('H3', noDom && r1.seasons.length === 1 && r1.seasons[0].champ && E1.ev("G.phase") === 'pre' && E1.ev("G.year") === r1.seasons[0].season + 1 && r1.hash === r2.hash, `${r1.seasons[0].label} 우승 ${r1.seasons[0].champ}, ${r1.steps}단계 ${s1.toFixed(1)}초, 두 번 돌린 지문 같음 ${r1.hash === r2.hash}, DOM 없음 ${noDom}`);

  // H4 브라우저 단일 파일(화면 포함)에서 화면 없이 같은 시드로 진행한 결과와 상태 지문이 같다
  { const { chromium } = require('playwright'); const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.join(W, 'nba_gm.html'));
    const h = await pg.evaluate(() => { localStorage.clear(); previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true; const y0 = G.year; let k = 0;
      while (!(G.phase === 'pre' && G.year > y0) && k++ < 4000) { const ok = stepOne(); if (ok === 'pause') continue; if (!ok) { if (G.over) break; if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } }
      const g = JSON.parse(JSON.stringify(G)); delete g.gid; return sha256Hex(JSON.stringify(g) + '|' + RNG.s); });
    await b.close(); ok('H4', h === r1.hash && !errs.length, `브라우저 ${h.slice(0, 12)} · node ${r1.hash.slice(0, 12)}${errs.length ? ' 오류 ' + errs[0] : ''}`); }

  // H5 node에서 세이브 묶기·풀기 왕복: 불러온 상태 지문이 같고, 불러온 게임을 이어서 진행할 수 있다
  //    (불러온 뒤의 진행이 원래 게임과 한 걸음부터 조금 달라지는 것은 이번 분리 전부터 그렇다 — 저장하지 않는 계산 캐시 때문. 여기서는 확인하지 않는다)
  { const pk = await E1.ev('packSave({ slot: 0 })'), E3 = loadCore(); E3.ctx.__s = pk.str; const ld = await E3.ev('unpackSave(__s)');
    E3.ctx.__ld = ld; E3.ev('G = __ld.G; RNG.s = __ld.rng; afterLoad();'); const hA = stateHash(E1), hB = stateHash(E3);
    const d0 = E3.ev("G.phase + (G.S ? G.S.day : 0)"), x0 = stateHash(E3); E3.ev("(() => { for (let i = 0; i < 12; i++) stepOne(); return 1; })()"); const d1 = E3.ev("G.phase + (G.S ? G.S.day : 0)"), x1 = stateHash(E3);
    ok('H5', ld.ok && hA === hB && x1 !== x0, `불러오기 ${ld.ok}, 지문 같음 ${hA === hB}, 이어서 12단계 진행 ${d0} → ${d1}`); }

  process.exit(out.some(r => !r[1]) ? 1 : 0);
})().catch(e => { console.log('FAIL crash — ' + (e && e.stack || e)); process.exit(1); });
