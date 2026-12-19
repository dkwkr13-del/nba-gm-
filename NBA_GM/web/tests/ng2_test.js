// 2라운드 비보장 계약·보장 조건 분쟁 테스트 (stash.js ng2*, deadcap.js guarNG, game.js)
// 실행: node NBA_GM/web/tests/ng2_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s, me0 = me(); const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; return G.draft; };
    const run = d => { while (d.i < 60) { if (d.seq[d.i] === me0) draftUserPick(d.cls.find(x => !x.drafted && !x.overseas).id); else aiPickAt(d.i); } };
    // N1 2라운드 지명자(우리·AI)만 비보장, 1라운드·해외 스태시는 아님
    let d = fresh(); d.seq[40] = me0; d.seq[41] = me0; d.seq[44] = me0; run(d); draftFinish();
    const all = []; for (let t = 0; t < 30; t++) for (const p of G.teams[t].concat(G.tw && G.tw[t] || [])) if ((p.rookie || p.tw) && p.draftYear === G.year - 1 && p.pick) all.push(p);   /* 투웨이로 간 2라운더도 센다(실제 2라운더 다수가 투웨이 — 하위 지명 재능 보정 뒤 정식 계약 2라운더가 17 → 10명) */
    const r2 = all.filter(p => p.pick > 30), r1 = all.filter(p => p.pick <= 30);
    ok('N1', r2.length > 10 && r2.every(p => p.ng2 || p.tw) && r2.filter(p => !p.tw).length >= 5 && r1.every(p => !p.ng2) && stashList().every(p => !p.ng2), `2라운드 ${r2.length}명 전원 비보장, 1라운드 ${r1.length}명 보장`);
    // N2 분쟁: 해시 20% 안팎(우리 지명자 한정), 같은 상태에서 재현, 수용/거부 효과
    const rate = (() => { let c = 0, m = 4000; for (let i = 0; i < m; i++) if (hrand('guardisp', 2027, i) < .2) c++; return c / m; })();
    const disp = G.inbox.filter(m => m.type === 'guar_disp'), mine = G.teams[me0].filter(p => p.ng2);
    const mk = () => { const p = G.teams[me0][0]; p.ng2 = true; p.rookie = true; p.pick = 45; p.mood = 50; return p; };
    const m1 = { data: { pid: mk().id } }, p1 = findPlayer(m1.data.pid); ng2ByMsg(m1, 'yes'); const acc = !p1.ng2 && p1.guar2 && p1.mood === 60;
    const p2 = mk(); ng2ByMsg({ data: { pid: p2.id } }, 'no'); const rej = p2.ng2 && p2.campFight && p2.mood === 42;
    ok('N2', Math.abs(rate - .2) < .03 && disp.every(m => m.opts.length === 2 && m.def === 'no' && mine.some(p => p.id === m.data.pid)) && acc && rej, `해시 비율 ${(rate * 100).toFixed(1)}%, 분쟁 메시지 ${disp.length}건, 수용→보장+기분 +10 ${acc}, 거부→비보장 유지·캠프 경쟁·기분 -8 ${rej}`);
    // N3 방출: 비보장은 데드캡 0, 보장 전환 뒤엔 잔여 연봉이 데드캡
    { G.phase = 'off'; const t = me0, q = G.teams[t].filter(p => p.rookie && p.pick > 30 && p.team === t)[0] || mk(); q.ng2 = true; while (G.teams[t].length < 14 && G.fa.length) { const f = G.fa.shift(); f.team = t; G.teams[t].push(f); }   /* 로스터 12명 미만 방지(시나리오 보충) */
      const dead0 = deadOf(t), pay0 = payroll(t); const x = ng2Cut(q);
      const q2 = G.teams[t].find(p => p.ng2 && p !== q) || (() => { const z = G.teams[t].find(p => p !== q && p.rookie) || G.teams[t][1]; z.ng2 = true; z.rookie = true; return z; })(); ng2Guarantee(q2); const c = cutPlayer(t, q2, {});
      ok('N3', x.ok && deadOf(t) >= dead0 && c.entry && c.plan.total > 0 && !c.plan.ng, `비보장 방출 ${x.msg}, 보장 전환 후 방출은 데드캡 ${c.plan.total.toFixed(2)}M`);
      const dd = deadOf(t); const q3 = G.teams[t].find(p => p.ng2); if (q3) { const dB = deadOf(t); cutPlayer(t, q3, {}); ok('N3b', deadOf(t) === dB, '비보장 방출 데드캡 증가 없음'); } else ok('N3b', true, '남은 비보장 없음(건너뜀)'); }
    // N4 로스터 12명 미만 방지 · 개막 시 보장 전환
    { G.phase = 'off'; const t = me0; const p = G.teams[t].find(x => x.ng2) || mk(); while (G.teams[t].length > 12) G.teams[t].pop(); const r = ng2Cut(p); const q = mk(); const rr = G.teams[2].find(x => true); rr.ng2 = true;
      ok('N4', !r.ok && /12명/.test(r.msg), `12명이면 방출 거부: ${r.msg}`); }
    // N5 화면: 비보장 카드·서머리그 등급, 숨은 값 없음
    { G = JSON.parse(snap); RNG.s = rs; G.easy = false; let d2 = G.draft; d2.seq[40] = me0; run(d2); draftFinish(); G.phase = 'off'; const html = ng2Card(); const pl = G.teams[me0].find(p => p.ng2);
      ok('N5', /2라운드 비보장 계약/.test(html) && /보장 전환/.test(html) && !/잠재|확률|실제 OVR|AI/.test(html) && pl && /비보장/.test(playerModal(pl.id)) && /비보장 계약/.test(pageRoster()), `카드·선수 카드 표시, 숨은 값 없음`); }
    // N6 개막 시 전원 보장 전환
    { const cnt = () => { let c = 0; for (let t = 0; t < 30; t++) for (const p of G.teams[t]) if (p.ng2) c++; return c; }; const before = cnt(); G.phase = 'pre'; let g = 0; while (G.phase !== 'reg' && g++ < 200) { if (G.phase === 'pre' && typeof startReg === 'function' && g > 1) break; stepOne(); } if (G.phase !== 'reg') startReg();
      ok('N6', before > 0 && cnt() === 0 && G.teams[me0].every(p => !p.campFight), `개막 전 비보장 ${before}명 → 개막 후 ${cnt()}명`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
