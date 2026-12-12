// 스카우트 적중 기록 테스트 (drafthist.js dhSnap·dhBoardStats·dhScoutStats·dhScoutCard): 스냅샷·통계 단위·표본 가드·화면·저장·난수
// 실행: node NBA_GM/web/tests/scouthit_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']), w = ms => new Promise(r => setTimeout(r, ms));
    const toDraft = () => { let n = 0; while (G.phase !== 'draft' && n++ < 4000) stepOne(); careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); };
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; toDraft();
    // 스냅샷 시점 확인(종료 직전): 우리 보드 순위·스카우트별 보고서가 들어 있다
    dhSnap(); const sn = G.dhSnap, ids = Object.keys(sn.m), nR = Object.values(sn.m).reduce((a, x) => a + x.sr.length, 0), bds = ids.map(i => sn.m[i].bd).sort((a, c) => a - c);
    const rs = RNG.s; dhSnap(); const same = RNG.s === rs; G.dhSnap = null;
    ok('T0', ids.length === G.draft.cls.length && bds[0] === 1 && bds[bds.length - 1] === ids.length && new Set(bds).size === ids.length && nR > 0 && same, `스냅샷 ${ids.length}명 · 보드 순위 1~${bds.length} 중복 없음 · 보고서 ${nR}건 · 난수 불변 ${same}`);
    draftFinish(); const c0 = G.dhist[0], P = c0.rows.filter(r => !r.pass);
    ok('T1', G.dhSnap === null && P.every(r => r.bd >= 1 && Array.isArray(r.sr)) && P.some(r => r.sr.length > 0) && P.every(r => r.sr.every(x => typeof x[0] === 'number' && typeof x[1] === 'number' && typeof x[2] === 'number')) && Object.keys(G.dhsc).length > 0 && Object.values(G.dhsc).every(x => x.nm), `행 ${P.length}명에 우리 보드 순위·보고서 기록 · 스카우트 ${Object.keys(G.dhsc).length}명 이름 보관 · 스냅샷 정리 ${G.dhSnap === null}`);
    { const top = P.filter(r => r.n <= 10).map(r => r.bd).sort((a, c) => a - c); ok('T1b', top[Math.floor(top.length / 2)] <= 40, `상위 10순번의 우리 보드 중앙값 ${top[Math.floor(top.length / 2)]}위(대체로 상위권)`); }
    { const js = JSON.stringify(G.dhist) + JSON.stringify(G.dhsc); ok('T1c', !/"(ovr|peak|tc|board|avail)"/.test(js), '보관 데이터에 OVR·잠재·숨은 키 없음'); }
    // 두 시즌을 더 돌려 k=2 클래스 만들기
    toDraft(); draftFinish(); toDraft(); draftFinish();
    const cc = G.dhist.find(c => c.y === c0.y); ok('T2', cc.k === 2 && G.dhist.length === 3, `첫 클래스 ${cc.k}시즌 경과 · 클래스 ${G.dhist.length}개`);
    const S = dhScoutStats(), B = dhBoardStats(cc);
    ok('T3', Array.isArray(S) && S.every(o => o.hn > 0 && o.ln > 0 && o.hg <= o.hn && o.lg <= o.ln && o.nm && ['표본 부족', '높게 본 선수가 더 잘 풀림', '평가와 결과가 엇갈림', '뚜렷한 경향 없음'].includes(o.word)) && B && B.top.n === 10 && B.top.g <= 10, `스카우트 ${S.length}명 집계 · 우리 보드 상위10 중 주전급↑ ${B && B.top.g}명 · 시장보다 높게 본 ${B && B.hi.n}명 중 ${B && B.hi.g}`);
    // 단위: 합성 클래스로 집계·경향·표본 가드 검증
    { const keep = G.dhist, keepS = G.dhsc; G.dhsc = { 7: { nm: '높게본A', spec: null }, 8: { nm: '거꾸로B', spec: null }, 9: { nm: '적게C', spec: null }, 10: { nm: '셋D', spec: null } };
      const rows = []; for (let n = 1; n <= 20; n++) { const sr = [[7, 80 - n, 80 - n], [8, 60 + n, 60 + n]]; if (n <= 6) sr.push([9, 70 - n, 70 - n]); if (n <= 3) sr.push([10, 70 - n, 70 - n]); rows.push({ n, t: 3, id: n, name: 'P' + n, pos: 'SF', age: 20, bb: n + (n % 2 ? 6 : -6) < 1 ? 1 : n + (n % 2 ? 6 : -6), bd: n, pass: false, f: 'r1', sr, s: { k: 'nba', t: 3, ppg: 10, mpg: n <= 10 ? 30 : 5, as: 0, a: 0, mvp: 0 } }); }
      G.dhist = [{ y: 1, lb: 'T', k: 3, rows }]; const A = dhScoutStats(), g = id => A.find(o => o.nm === id), bs = dhBoardStats(G.dhist[0]);
      ok('T4', g('높게본A').hn === 10 && g('높게본A').hg === 10 && g('높게본A').lg === 0 && g('높게본A').word === '높게 본 선수가 더 잘 풀림' && g('거꾸로B').hg === 0 && g('거꾸로B').lg === 10 && g('거꾸로B').word === '평가와 결과가 엇갈림' && g('적게C').word === '표본 부족' && !g('셋D'), `A ${g('높게본A').word} · B ${g('거꾸로B').word} · C ${g('적게C').word} · 3명뿐인 D 제외 ${!g('셋D')}`);
      ok('T4b', bs.top.n === 10 && bs.top.g === 10 && bs.hi.n > 0 && bs.lo.n > 0, `우리 보드 상위10 ${bs.top.g}/${bs.top.n} · 시장과 다르게 본 ${bs.hi.n}+${bs.lo.n}명`);
      G.dhist[0].k = 1; ok('T4c', dhScoutStats().length === 0, '1시즌 경과 클래스는 스카우트 집계에서 제외(2시즌부터)'); G.dhist = keep; G.dhsc = keepS; }
    // 화면: 드래프트 탭·스카우트팀 탭 카드, 숨은 값 비노출, 우리 보드 순위 열
    UI.dhy = c0.y; go('league', 'draft'); await w(150); const t1 = document.body.innerText; go('scout', 'team'); await w(150); const t2 = document.body.innerText;
    ok('T5', /스카우트 적중 기록/.test(t1) && /우리 보드/.test(t1) && /우리 \d+위/.test(t1) && /스카우트 적중 기록/.test(t2) && !/정확도 점수|\d+\.\d{3}/.test(t1.split('스카우트 적중 기록')[1] || ''), `드래프트 탭 카드·우리 보드 줄·우리 N위 열 표시, 스카우트팀 탭 카드 표시`);
    // 소식함: 재평가 메시지에 우리 보드 줄
    { const m = G.inbox.find(x => /드래프트 [12]년 뒤 재평가/.test(x.title) && /우리 보드/.test(x.body)); ok('T6', !!m, m ? m.title + ' — ' + m.body.split('\n').find(l => /우리 보드/.test(l)) : '우리 보드 줄 없음'); }
    // 구 세이브(보드·보고서 기록 없는 클래스)도 안전
    { const keep = JSON.stringify(G.dhist); for (const c of G.dhist) for (const r of c.rows) { delete r.bd; delete r.sr; } go('league', 'draft'); await w(100); const t = document.body.innerText; ok('T7', /기록이 없습니다|드래프트 결과/.test(t) && !/undefined|NaN/.test(t), '보드·보고서 기록 없는 구 클래스도 오류 없이 표시'); G.dhist = JSON.parse(keep); }
    // 저장 왕복
    { const pk = await packSave('t'), up = await unpackSave(pk.str); ok('T8', up.ok && up.G.dhsc && Object.keys(up.G.dhsc).length === Object.keys(G.dhsc).length && up.G.dhist[0].rows.some(r => r.sr && r.sr.length), '저장 왕복 후 스카우트 이름·보고서 기록 유지'); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
