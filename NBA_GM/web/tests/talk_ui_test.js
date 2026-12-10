// N4 1단계 UI 흐름: 소식함 → 대화 → 제시 → 확정 → 연장 반영, 면담 자유 입력, 보류 후 재개
// 실행: node NBA_GM/web/tests/talk_ui_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 860 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await pg.click('[data-a=new][data-v=real]'); await pg.waitForSelector('.tcard'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top');
  await pg.evaluate(() => { G.dealDelay = false; /* 즉시 응답 모드의 UI 흐름 — 대기 흐름은 chem_wait_test */ let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 3; i++) stepOne(); render(); });
  const ids = await pg.evaluate(() => { G.easy = false; const T = G.teams[me()], ex = T.filter(p => p.years <= 1 && !p.ext).sort((a, b) => b.est - a.est)[0], bn = T.filter(p => p.mpg > 0 && p.mpg < 20 && p !== ex)[0];
    const m1 = addMsg({ from: '에이전트', type: 'ext', title: `${ex.name} 측, 다년계약 요구`, body: '테스트', opts: [{ k: 'talk', l: '연장 협상하기 (대화)' }, { k: 'later', l: '시즌 끝나고 이야기하자' }], def: 'later', crit: true, data: { pid: ex.id }, due: G.S.day + 8 });
    const m2 = addMsg({ from: bn.name, type: 'meeting', title: `${bn.name} 면담 요청`, body: '테스트', opts: [{ k: 'talk', l: '면담하기 (대화)' }, { k: 'coach', l: '감독에게 기용 건의' }], def: 'coach', data: { pid: bn.id }, due: G.S.day + 5 }); render();
    return { ex: ex.id, m1: m1.id, m2: m2.id, bn: bn.id }; });
  const log = [];
  // 1) 연장 협상
  await pg.click('.nav[data-v=inbox]'); await pg.click(`[data-a=msg][data-v="${ids.m1}"]`); await pg.click(`[data-a=decide][data-v="${ids.m1}"][data-k=talk]`);
  await pg.waitForSelector('.talk .chat .bub.them'); log.push('대화 열림: ' + (await pg.textContent('.talk .bub.them')).slice(0, 40));
  await pg.click('[data-a=tact][data-k=priority]'); await pg.click('[data-a=tact][data-k=offer]'); await pg.waitForSelector('[data-tin=sal]');
  const res = await pg.evaluate(() => { const c = G.convs[G.convs.length - 1]; return { res: c.hid.res, yrs: c.hid.yrs, cid: c.id }; });   // 테스트 전용
  await pg.fill('[data-tin=sal]', String(Math.round(res.res * 8.5) / 10)); await pg.selectOption('[data-tin=yrs]', String(res.yrs)); await pg.click('[data-a=tsay][data-k=offer]');
  log.push('1차 응답: ' + (await pg.textContent('.talk .bub.them >> nth=-1')).slice(0, 50));
  // 보류 → 소식함에서 이어가기
  await pg.click('.talk [data-a=close]'); await pg.waitForSelector('[data-a=tview]'); log.push('소식함 상태: ' + (await pg.textContent('.talkst .tag')));
  await pg.click('[data-a=tview]'); await pg.waitForSelector('.talk');
  for (let i = 0; i < 6; i++) { const st = await pg.evaluate(cid => G.convs.find(c => c.id === cid).st, res.cid); if (st !== 'open') break;
    const last = await pg.evaluate(cid => { const c = G.convs.find(c => c.id === cid); return c.last ? c.last.sal : null; }, res.cid);
    if (!(await pg.$('[data-tin=sal]'))) await pg.click('[data-a=tact][data-k=offer]');
    await pg.fill('[data-tin=sal]', String(last != null ? last : Math.round(res.res * 10) / 10)); await pg.selectOption('[data-tin=yrs]', String(res.yrs)); await pg.click('[data-a=tsay][data-k=offer]'); }
  const beforeExt = await pg.evaluate(id => !!findPlayer(id).ext, ids.ex);
  await pg.click('[data-a=tact][data-k=confirm]');
  const after = await pg.evaluate(id => { const p = findPlayer(id); return { ext: p.ext, st: G.convs[G.convs.length - 1].st }; }, ids.ex);
  log.push(`확정 전 ext=${beforeExt}, 확정 후 ${JSON.stringify(after)}`);
  await pg.click('.talk [data-a=close]'); const tag = await pg.textContent('.talkst .tag'); log.push('소식함: ' + tag);
  await pg.screenshot({ path: path.resolve(process.env.SHOT_DIR || '/tmp', 'talk_inbox.png') });
  // 2) 면담: 자유 입력
  await pg.click(`[data-a=msg][data-v="${ids.m2}"]`); await pg.click(`[data-a=decide][data-v="${ids.m2}"][data-k=talk]`); await pg.waitForSelector('.talk .tfree');
  await pg.fill('.tfree', '왜 더 뛰어야 한다고 생각하지?'); await pg.press('.tfree', 'Enter'); await pg.waitForTimeout(100);
  await pg.fill('.tfree', '아무말 대잔치'); await pg.press('.tfree', 'Enter'); await pg.waitForTimeout(100);
  await pg.fill('.tfree', '30분 15경기 약속하지'); await pg.press('.tfree', 'Enter'); await pg.waitForTimeout(100);
  const bubs = await pg.$$eval('.talk .bub', L => L.map(x => x.className.replace('bub ', '') + ': ' + x.textContent.slice(0, 60)));
  log.push(...bubs.map(x => '  ' + x));
  await pg.screenshot({ path: path.resolve(process.env.SHOT_DIR || '/tmp', 'talk_meeting.png') });
  const ok = !beforeExt && after.ext && after.st === 'closed' && /대화 종료/.test(tag) && bubs.some(x => /^sys/.test(x) && /이해할 수 있는 말/.test(x)) && bubs.some(x => /claim/.test(x));
  console.log(log.join('\n')); console.log('page errors:', errs.length ? errs : 'none'); console.log(ok ? 'PASS UI_FLOW' : 'FAIL UI_FLOW'); await b.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
