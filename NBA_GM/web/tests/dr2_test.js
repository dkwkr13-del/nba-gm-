// 2라운드 지명자 진로 테스트 (stash.js dr2AI·dr2Offer·dr2Tick, twoway.js): 투웨이 중심 분포·N11·난수·우리 투웨이 제안(며칠 뒤 답)·저장·화면
// 실행: node NBA_GM/web/tests/dr2_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const toDraft = s => { previewLeague(s, 'real'); startGame(4, s); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'draft' && n++ < 500) stepOne(); careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); };
    const fate = (Y, u) => { const f = { std: 0, tw: 0, stash: 0, other: 0, pass: 0 }; for (const e of G.draft.log) { if (e.n <= 30 || e.t === u) continue; if (e.pass) { f.pass++; continue; } const p = findPlayer(e.id) || (G.fa || []).find(x => x.id === e.id);
      if (!p) f.other++; else if (p.stashOf != null) f.stash++; else if (p.tw) f.tw++; else if (p.team != null) f.std++; else f.other++; } return f; };
    // E0 AI 분포: 투웨이 중심, 정식은 일부, 순수 포기 거의 없음, 구단당 투웨이 3자리 이하
    { const F = { std: 0, tw: 0, stash: 0, other: 0, pass: 0 }; let cap = true; for (const s of [4242, 7, 11]) { toDraft(s); const u = G.user, Y = G.year; draftFinish(); const f = fate(Y, u); for (const k in F) F[k] += f[k]; for (let t = 0; t < 30; t++) if (twOf(t).length > 3) cap = false; }
      const n = F.std + F.tw + F.stash + F.other + F.pass; ok('E0', F.tw / n >= .4 && F.std / n <= .45 && F.pass / n <= .06 && cap, `3개 드래프트 AI 2라운드 ${n}명: 투웨이 ${F.tw} · 정식 ${F.std} · 해외 잔류 ${F.stash} · 기타 ${F.other} · 포기 ${F.pass}, 투웨이 3자리 한도 ${cap}`); }
    // E1·E2 N11·난수: 우리 스카우트 추정을 바꿔도 AI 진로 결정 동일, 주 난수열 불변
    { toDraft(7); const snap = JSON.stringify(G), rs = RNG.s, Y = G.year; const run = mod => { G = JSON.parse(snap); RNG.s = rs; if (mod) for (const p of G.draft.cls) { p.est = 40 + p.id % 50; p.estCeil = 99 - p.id % 40; } dr2AI(); const r = RNG.s === rs; const m = []; for (let t = 0; t < 30; t++) for (const p of twOf(t)) if (p.dr2 === 'tw') m.push(p.id); for (const t in G.teams) for (const p of G.teams[t]) if (p.dr2) m.push(p.id + p.dr2); return { m: m.sort().join(','), r }; };
      const a = run(false), c = run(true); ok('E1', a.m === c.m && a.m.length > 0, `진로 결정 ${a.m.split(',').length}건, 우리 추정 변경 후 동일 ${a.m === c.m}`); ok('E2', a.r && c.r, '주 난수열 불변'); }
    // 우리 구단 오프시즌: 2라운드 비보장 지명자 준비
    toDraft(4242); draftFinish(); const u = me(); let X = G.teams[u].find(p => p.ng2 && p.pick > 30); if (!X) { X = G.teams[u].slice().sort((a, c) => a.est - c.est)[0]; Object.assign(X, { ng2: true, pick: 45, draftYear: G.year - 1, rookie: true }); }
    while (twOf(u).length >= 3) twRelease(u, twOf(u)[0].id, true);
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; return findPlayer(X.id); };
    // E3 투웨이 제안은 바로 결정되지 않고 1~3일 뒤 답: 수락 → 투웨이 2년·로스터 자리 비움, 거절 → 비보장 유지·기분 하락·재제안 불가
    { let p = reset(); const o = dr2Accept; dr2Accept = () => 1; const r = dr2Offer(p.id), same = G.teams[u].includes(p) && !p.tw, due = p.dr2Ask.due - G.clock; let d = 0; while (p.dr2Ask.st === 'open' && d++ < 5) { G.clock++; dr2Tick(); }
      const yes = p.tw && twOf(u).includes(p) && !G.teams[u].includes(p) && p.twYears === 2 && !p.ng2 && G.inbox.some(m => /투웨이 수락/.test(m.title));
      p = reset(); dr2Accept = () => 0; const m0 = p.mood; dr2Offer(p.id); d = 0; while (p.dr2Ask.st === 'open' && d++ < 5) { G.clock++; dr2Tick(); } dr2Accept = o; const no = !p.tw && G.teams[u].includes(p) && p.ng2 && p.mood < m0 && !dr2Offer(p.id).ok && G.inbox.some(m => /투웨이 거절/.test(m.title));
      ok('E3', r.ok && same && due >= 1 && due <= 3 && yes && no, `제안 시점 미결정, ${due}일 뒤 답 · 수락 → 투웨이 2년 · 거절 → 비보장 유지·기분 ${m0}→${p.mood}·재제안 불가`); }
    // E4 자리: 꽉 찼으면 제안 불가, 기다리는 사이 차면 무산 안내
    { let p = reset(); for (const q of G.fa.filter(q => twEligible(q)).slice(0, 3)) twSign(u, q.id); const full = !dr2Offer(p.id).ok; p = reset(); dr2Offer(p.id); for (const q of G.fa.filter(q => twEligible(q)).slice(0, 3)) twSign(u, q.id); G.clock += 4; dr2Tick();
      ok('E4', full && p.dr2Ask.st === 'void' && G.teams[u].includes(p) && G.inbox.some(m => /투웨이 제안 무산/.test(m.title)), '자리 없음 → 제안 불가, 대기 중 자리 참 → 무산 안내'); }
    // E5 저장 왕복: 대기 중 제안·투웨이 지명자
    { const p = reset(); dr2Offer(p.id); const pk = await packSave('t'), up = await unpackSave(pk.str); const q = Object.values(up.G.teams).flat().find(z => z.id === p.id);
      ok('E5', q && q.dr2Ask && q.dr2Ask.st === 'open' && q.dr2Ask.due === p.dr2Ask.due, '대기 중 투웨이 제안 저장 왕복'); }
    // E6 화면: 2라운드 비보장 카드에 '투웨이 제안' 버튼, 누르면 대기 표시, 수락 확률 등 숨은 값 비노출
    { const p = reset(); UI.page = 'roster'; render(); let host = [...document.querySelectorAll('[data-a=dr2o]')]; if (!host.length) { UI.page = 'market'; UI.tab.market = 'mine'; render(); host = [...document.querySelectorAll('[data-a=dr2o]')]; }
      const bt = host.find(x => +x.dataset.v === p.id); if (bt) bt.click(); render(); const t = document.querySelector('.main').innerText; UI.modal = null;
      ok('E6', bt && p.dr2Ask && /투웨이 답 대기/.test(t) && !/수락 확률|dr2Accept|%/.test(t.split('2라운드 비보장')[1] || ''), `버튼 ${!!bt}, 대기 표시 ${/투웨이 답 대기/.test(t)}`); }
    // E7 투웨이 지명자 2년: 다음 오프시즌 성장 처리 뒤에도 남는다(1년 남음)
    { const p = reset(); const o = dr2Accept; dr2Accept = () => 1; dr2Offer(p.id); G.clock += 4; dr2Tick(); dr2Accept = o; twOffseasonGrow(); ok('E7', twOf(u).includes(p) && p.twYears === 1, `한 시즌 뒤 남은 투웨이 ${p.twYears}년`); }
    // E8 2라운드 지명권 시장 가치: 순번 가치가 단조 감소, 2라운드 2~3장 ≈ 늦은 1라운드(26~30번) 1장, 60번도 0보다 큼
    { let mono = true; for (let i = 2; i <= 60; i++) if (slotVal(i) > slotVal(i - 1) + 1e-9) mono = false;
      const two = slotVal(40) + slotVal(45), three = slotVal(40) + slotVal(45) + slotVal(50), late1 = slotVal(28);
      ok('E8', mono && two <= late1 * 1.2 && three >= late1 * .9 && slotVal(60) >= .9, `40+45번 ${two.toFixed(1)}, 3장 ${three.toFixed(1)} vs 28번 ${late1.toFixed(1)}, 60번 ${slotVal(60).toFixed(1)}`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
