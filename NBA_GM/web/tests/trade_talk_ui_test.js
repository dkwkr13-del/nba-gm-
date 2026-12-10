// N4 2단계 UI 흐름: 트레이드 화면 → 협상 테이블 → 질문·자연어 → 역제안 반영 → 확정 → 로스터 반영 / 소식함 AI 제안 → 협상
// 실행: node NBA_GM/web/tests/trade_talk_ui_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await pg.click('[data-a=new][data-v=real]'); await pg.waitForSelector('.tcard'); await pg.click('.tcard >> nth=7'); await pg.waitForSelector('.top');
  await pg.evaluate(() => { G.easy = false; G.dealDelay = false; /* 즉시 응답 모드 — 대기 흐름은 chem_wait_test */ let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 3; i++) stepOne(); render(); });
  // 역제안이 나오는 상대·선수 조합 찾기 (테스트 전용: 숨은 평가 사용)
  const pick = await pg.evaluate(() => { for (const t of [...Array(30).keys()].filter(t => t !== me())) { for (const p of G.teams[t].filter(p => !isCore(t, p) && p.est >= 70 && p.sal > 3)) {
      const q = G.teams[me()].filter(q => Math.abs(q.sal - p.sal) < p.sal * .3 + 1).sort((a, b) => a.est - b.est).find(q => tradeLegal(me(), [q.id], t, [p.id]).ok); if (!q) continue;
      const js = JSON.stringify({ G, rng: RNG.s }); const c = openTradeTalk(t, [q.id], [p.id]); talkAct(c.id, { k: 'offer' }); const good = c.st === 'open' && c.last; const o = JSON.parse(js); G = o.G; RNG.s = o.rng; if (good) return { t, give: q.id, get: p.id, gn: q.name, tn: p.name }; } } });
  const log = [`상대 ${pick.t}: ${pick.gn} ↔ ${pick.tn}`];
  await pg.click('.nav[data-v=trade]'); await pg.selectOption('[data-a=tteam]', String(pick.t)); await pg.waitForTimeout(100);
  await pg.click(`[data-a=tsel][data-v="${pick.give}"][data-k=g]`); await pg.click(`[data-a=tsel][data-v="${pick.get}"][data-k=t]`);
  log.push('트레이드 화면: ' + (await pg.textContent('.card b.good, .card b.bad')).slice(0, 70));
  const before = await pg.evaluate(() => G.teams[me()].map(p => p.id).sort().join());
  await pg.click('[data-a=tneg]'); await pg.waitForSelector('.talk .deal');
  log.push('첫 응답: ' + (await pg.textContent('.talk .bub.them >> nth=-1')).slice(0, 70));
  if (await pg.$('[data-a=tact][data-k=want]')) { await pg.click('[data-a=tact][data-k=want]'); log.push('누구를 원하나: ' + (await pg.textContent('.talk .bub.them >> nth=-1')).slice(0, 60)); }
  await pg.fill('.tfree', '그 선수를 왜 원하는지 이유가 궁금하네'); await pg.press('.tfree', 'Enter'); await pg.waitForTimeout(80); log.push('자연어(왜): ' + (await pg.textContent('.talk .bub.them >> nth=-1')).slice(0, 60));
  // 보류 → 트레이드 화면 배너로 재개
  await pg.click('.talk [data-a=close]'); await pg.waitForSelector('[data-a=tview]'); log.push('배너: ' + (await pg.textContent('[data-a=tview]')));
  await pg.click('[data-a=tview]'); await pg.waitForSelector('.talk');
  for (let i = 0; i < 4; i++) { if (await pg.$('[data-a=tact][data-k=confirm]')) break; if (await pg.$('[data-a=tact][data-k=take]')) await pg.click('[data-a=tact][data-k=take]'); else if (await pg.$('[data-a=tact][data-k=final]')) await pg.click('[data-a=tact][data-k=final]'); else break; }
  const tent = !!(await pg.$('[data-a=tact][data-k=confirm]')); const mid = await pg.evaluate(() => G.teams[me()].map(p => p.id).sort().join());
  await pg.screenshot({ path: path.resolve(process.env.SHOT_DIR || '/tmp', 'trade_talk.png') });
  if (tent) await pg.click('[data-a=tact][data-k=confirm]');
  const after = await pg.evaluate(() => ({ ids: G.teams[me()].map(p => p.id).sort().join(), c: G.convs.filter(c => c.topic === 'trade').slice(-1)[0] }));
  log.push(`확정 대기 도달 ${tent}, 확정 전 로스터 불변 ${before === mid}, 결과: ${after.c.summary}`);
  const modalTxt = await pg.textContent('.talk'); const leak = /AI 평가|수락할 것|수락 확률|필요 \+/.test(modalTxt);
  await pg.click('.talk [data-a=close]');
  // 소식함 AI 제안 → 협상하기
  const mid2 = await pg.evaluate(() => { const t = [...Array(30).keys()].find(t => t !== me() && t !== G.tradeLog?.[0]?.with); const get = G.teams[t].find(p => !isCore(t, p)), give = G.teams[me()].find(q => tradeLegal(me(), [q.id], t, [get.id]).ok);
    if (!give) return null; return addMsg({ from: `${teamName(t)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${give.name} ↔ ${get.name}`, body: '테스트', opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', data: { give: [give.id], t, get: [get.id] } }).id; });
  let inboxOk = 'skip'; if (mid2) { await pg.evaluate(() => render()); await pg.click('.nav[data-v=inbox]'); await pg.click(`[data-a=msg][data-v="${mid2}"]`); await pg.click(`[data-a=decide][data-v="${mid2}"][data-k=talk]`); await pg.waitForSelector('.talk .deal');
    const t0 = await pg.textContent('.talk .bub.them'); await pg.click('[data-a=tact][data-k=offer]').catch(() => {}); const st = await pg.evaluate(() => G.convs.slice(-1)[0].st);
    inboxOk = /제안서 보셨/.test(t0) && st === 'tentative'; log.push(`소식함 제안 → 협상: "${t0.slice(0, 50)}…" / 상대 자기 제안 그대로 제시 시 ${st}`); }
  const ok = tent && before === mid && after.ids !== before && after.c.result === 'traded' && !leak && inboxOk === true;
  console.log(log.join('\n')); console.log('page errors:', errs.length ? errs : 'none'); console.log(ok ? 'PASS TRADE_UI_FLOW' : 'FAIL TRADE_UI_FLOW'); await b.close(); process.exit(ok && !errs.length ? 0 : 1);
})();
