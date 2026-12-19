// 로터리 추첨의 밤(lotnight.js) 테스트 — 추첨 시점(플레이오프 중), 대상 16팀·공 37개, 발표 소식, 드래프트 순번과 일치, 저장 왕복
// 실행: node NBA_GM/web/tests/lotnight_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(31, 'real'); startGame(3, 31); G.easy = true; let n = 0;
    while (G.phase !== 'po' && n++ < 3000) { if (!stepOne()) break; }
    // L1 정규시즌 끝까지는 추첨하지 않는다
    ok('L1', G.phase === 'po' && !(G.lot && G.lot.y === 2027 + G.year), `단계 ${G.phase} · 추첨 ${G.lot ? G.lot.y : '없음'}`);
    let k = 0, atRound = null; while (!(G.lot && G.lot.y === 2027 + G.year) && G.phase === 'po' && k++ < 200) { poReveal(); atRound = G.po.mode === 'day' ? G.po.day : G.poShown; }
    const L = G.lot;
    // L2 추첨 시점: 파이널 전(플레이오프 진행 중), 대상 16팀·공 37개, 추첨 전 순서 = 성적 역순
    const tot = L ? L.balls.reduce((a, c) => a + c, 0) : 0, preOk = L && L.pre.every((t, i) => i === 0 || G.wins[L.pre[i - 1]] <= G.wins[t]);
    ok('L2', L && G.phase === 'po' && L.pre.length === 16 && tot === 37 && preOk && L.seq.length === 60, `시점 ${G.po.mode === 'day' ? '경기일 ' : '라운드 '}${atRound} · 대상 ${L && L.pre.length}팀 · 공 ${tot}개 · 성적 역순 ${preOk}`);
    // L3 발표: 리그 사무국 소식 한 통(16순위부터), 1순위 기사
    const m = G.inbox.find(x => /드래프트 로터리 추첨 결과/.test(x.title)), lines = m ? m.body.split('\n').filter(x => /^\d+순위 /.test(x)) : [];
    ok('L3', m && lines.length === 16 && /^16순위/.test(lines[0]) && /^1순위/.test(lines[15]) && new RegExp(teamName(L.seq[0])).test(lines[15]), `소식 ${m ? m.title : '없음'} · 줄 ${lines.length} · 첫 줄 ${lines[0]}`);
    // L4 저장 왕복 뒤에도 같은 결과, 드래프트 원구단 순번(d.orig — 지명권 이동 반영 전) = 추첨 결과
    const pk = await packSave('t'), up = await unpackSave(pk.str); const same = up.ok && up.G.lot && up.G.lot.seq.join() === L.seq.join();
    let j = 0; while (G.phase === 'po' && j++ < 400) poReveal();
    ok('L4', same && G.phase === 'draft' && (G.draft.orig || G.draft.seq).join() === L.seq.join(), `저장 왕복 ${same} · 드래프트 원구단 순번 일치 ${G.draft && (G.draft.orig || G.draft.seq).join() === L.seq.join()}`);
    // L5 대상 팀이면 우리 구단 줄(확률·결과), 아니면 줄 없음
    const u = me(), inLot = L.pre.includes(u);
    ok('L5', inLot ? /우리 구단: 추첨 전 \d+번째 자리\(공 \d개 · 1순위 확률 약 \d+%\) → \d+순위/.test(m.body) : !/우리 구단:/.test(m.body), inLot ? (m.body.match(/우리 구단:[^\n]*/) || [''])[0] : '우리 구단 대상 아님');
    // L6 번인(요약 시즌)은 추첨 저장 없이도 순번이 정해진다
    { const y0 = G.year; let q = 0; while (G.draft && G.draft.i < 60 && q++ < 100) aiPickAt(G.draft.i); draftFinish(); }
    ok('L6', typeof lotSeq === 'function' && lotSeq().length === 60, `다음 시즌 대비 lotSeq 길이 ${lotSeq().length}`);
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
