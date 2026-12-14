// 기기 옮기기 테스트(save.js·app.js): 세이브 파일(.txt 압축)·세이브 코드 왕복, 메신저를 거친 줄바꿈·공백 복구, 변조 거부, 구형 JSON 파일 호환, 화면 버튼
// 실행: node NBA_GM/web/tests/savemove_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(), errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(11, 'real'); startGame(6, 11); careerInit('fixed'); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S.day >= 15) && n++ < 400) stepOne();
    const code = await saveCodeText(), json = await exportSaveText(), s0 = JSON.stringify(G), r0 = RNG.s;
    // M1 코드 왕복: 진행 뒤 코드로 가져오면 코드 만든 순간과 같은 상태·난수
    for (let i = 0; i < 4; i++) stepOne(); const r1 = await importSaveText(code);
    ok('M1', r1.ok && JSON.stringify(G) === s0 && RNG.s === r0, `${r1.msg} · 코드 ${(code.length / 1024).toFixed(0)}KB / JSON ${(json.length / 1024).toFixed(0)}KB`);
    // M2 메신저를 거친 코드: 70자마다 줄바꿈 · CRLF · 머리말 뒤 줄바꿈 없음 · 앞뒤 공백 → 모두 같은 상태로 열림
    const wrap = code.replace(/(.{70})/g, '$1\n'), crlf = code.replace(/\n/g, '\r\n'), oneLine = code.replace('\n', ''), spaced = '  \n' + code.split('\n')[0] + '\n  ' + code.split('\n')[1].replace(/(.{500})/g, '$1 ') + '\n\n';
    const res = []; for (const t of [wrap, crlf, oneLine, spaced]) { for (let i = 0; i < 2; i++) stepOne(); const r = await importSaveText(t); res.push(r.ok && JSON.stringify(G) === s0); }
    ok('M2', res.every(x => x), `줄바꿈 섞임 ${res[0]} · CRLF ${res[1]} · 머리말 줄바꿈 없음 ${res[2]} · 공백 섞임 ${res[3]}`);
    // M3 변조·잘린 코드는 거부하고 진행 중인 게임은 그대로
    for (let i = 0; i < 2; i++) stepOne(); const cur = JSON.stringify(G); const cut = await importSaveText(code.slice(0, code.length - 2000)), junk = await importSaveText('hello'), hb = code.split('\n'), h = JSON.parse(hb[0].slice(1)); h.sha = h.sha.replace(/^./, c => c === 'a' ? 'b' : 'a'); const bad = await importSaveText('E' + JSON.stringify(h) + '\n' + hb[1]);
    ok('M3', !cut.ok && !junk.ok && !bad.ok && JSON.stringify(G) === cur, `잘림: ${cut.msg} · 엉뚱한 글: ${junk.msg} · 해시 불일치: ${bad.msg}`);
    // M4 예전 JSON 내보내기 파일도 그대로 열림
    const r4 = await importSaveText(json); ok('M4', r4.ok && JSON.stringify(G) === s0, r4.msg);
    // M5 파일 내려받기: 뷰어 밖에서는 일반 링크(.txt, 압축 형식), 크기는 JSON의 절반 이하
    const e = await exportSave(); ok('M5', e.ok && /^nbagm_[A-Z]{3}_[0-9-]+_reg\.txt$/.test(e.name) && e.n < json.length * .5, `${e.name} · ${(e.n / 1024).toFixed(0)}KB`);
    // M6 화면: 시스템 화면에 내려받기·코드 복사·파일 가져오기·코드 붙여넣기, 처음 화면 불러오기에도 가져오기
    const sys = pageSystem(), t = saveIoHtml(false); ok('M6', ['data-a="export"', 'data-a="savecode"', 'id="impf"', 'data-a="importfile"', 'data-a="pastecode"'].every(k => sys.includes(k)) && t.includes('data-a="pastecode"') && t.includes('id="impf"') && !t.includes('data-a="export"'), '버튼 모두 있음');
    return out;
  });
  let fail = 0; for (const [id, c, nt] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${nt}`); if (!c) fail++; }
  const pe = errs.filter(m => !/innerHTML/.test(m)); if (pe.length) { console.log('FAIL 페이지 오류: ' + pe.join(' | ')); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();
