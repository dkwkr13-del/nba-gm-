// 드래프트 심화 테스트 (stash.js): 해외 스태시 권리(선언·선택·성장/부상/성과·데뷔 선언·합류·만료/재진입·AI 합류) + 2라운드 지명 포기(우리·AI·현금)
// 실행: node NBA_GM/web/tests/stash_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s, me0 = me(), D = () => G.draft;
    const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; return G.draft; };
    const findOv = (decl, pool) => pool.find(p => p.overseas && ((hrand('stashdecl', G.year, p.id) < .15) === decl));
    // S1 AI 지명 포기: 2라운드(31번~)에서만, 로스터 15명 이상 AI만, 같은 상태에서 재현, 포기 순번은 미지명 처리
    { let d = fresh(); const full = [...Array(30).keys()].filter(t => t !== me0); full.forEach(t => { while (G.teams[t].length < 16) G.teams[t].push(Object.assign(makeFiller(t), { id: 900000 + G.teams[t].length * 31 + t })); });
      while (d.i < 60) { if (d.seq[d.i] === me0) { draftUserPick(d.cls.find(x => !x.drafted).id); } else aiPickAt(d.i); }
      const P = d.log.filter(e => e.pass), early = P.some(e => e.n <= 30), ok1 = d.log.length === 60 && !early && P.every(e => e.t !== me0 && G.teams[e.t].length >= 15), picked = d.log.filter(e => !e.pass).length;
      const l1 = JSON.stringify(d.log.map(e => e.pass ? 'P' : e.id)); d = fresh(); full.forEach(t => { while (G.teams[t].length < 16) G.teams[t].push(Object.assign(makeFiller(t), { id: 900000 + G.teams[t].length * 31 + t })); }); while (d.i < 60) { if (d.seq[d.i] === me0) { draftUserPick(d.cls.find(x => !x.drafted).id); } else aiPickAt(d.i); }
      const same = l1 === JSON.stringify(d.log.map(e => e.pass ? 'P' : e.id)); const lastRem = d.cls.filter(x => !x.drafted).length; draftEnd(); const inFA = d.cls.filter(x => !x.drafted).every(x => G.fa.includes(x));
      const salt0 = d.salt; let cnt = 0; for (let k = 1; k <= 60; k++) { d.salt = k * 7919; for (let i = 30; i < 60; i++) if (d.seq[i] !== me0 && aiPass(i)) cnt++; } d.salt = salt0; const rate = cnt / (60 * 29);   /* 실제 NBA는 2라운드도 거의 전부 지명: AI 포기율은 1~6% */
      ok('S1', ok1 && rate > .01 && rate < .06 && same && inFA && picked + P.length === 60 && lastRem === 140 - picked, `포기 ${P.length}건(2라운드만), 지명 ${picked}명, 재현 ${same}, 포기 순번 선수는 미지명→FA ${inFA}`); }
    // S2 우리 지명 포기: 조건(2라운드·로스터 15명 이상·우리 차례), 현금 수령은 재정 원장·수입에 반영
    { const d = fresh(); d.seq[35] = me0; while (d.i < 35) { if (d.seq[d.i] === me0) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } d.seq[35] = me0;   /* AI 드래프트 당일 거래가 이 순번을 가져갈 수 있다: 시험 조건으로 다시 지정 */
      while (G.teams[me0].length > 14) G.teams[me0].pop(); const no1 = !passOk(); while (G.teams[me0].length < 15) G.teams[me0].push(Object.assign(makeFiller(me0), { id: 800000 + G.teams[me0].length })); const yes = passOk(), n0 = d.log.length; const r1 = draftUserPass(false), no2 = !passOk() || d.seq[d.i] !== me0;
      const d2 = fresh(); d2.seq[36] = me0; while (d2.i < 36) { if (d2.seq[d2.i] === me0) draftUserPick(d2.cls.find(x => !x.drafted).id); else aiPickAt(d2.i); } d2.seq[36] = me0; while (G.teams[me0].length < 15) G.teams[me0].push(Object.assign(makeFiller(me0), { id: 800100 + G.teams[me0].length })); const f = ensureFin(), c0 = f.cur.cash || 0, led0 = f.led.length, i0 = d2.i; const r2 = draftUserPass(true);
      const round1 = fresh(); round1.seq[10] = me0; while (round1.i < 10) aiPickAt(round1.i); round1.seq[10] = me0; while (G.teams[me0].length < 15) G.teams[me0].push(Object.assign(makeFiller(me0), { id: 800200 + G.teams[me0].length }));
      ok('S2', no1 && yes && r1 && d.log[n0].pass && d.log[n0].t === me0 && d.i === n0 + 1 && r2 && f.cur.cash > c0 && f.led.length === led0 + 1 && d2.i === i0 + 1 && d2.log[d2.log.length - 1].cash && !passOk(), `로스터<15 불가 ${no1}, 15명 가능 ${yes}, 포기 ${r1}, 현금 ${((f.cur.cash || 0) - c0).toFixed(2)}M 원장 +1, 1라운드에선 불가 ${!passOk()}`); }
    // S3 해외 잔류 선언(강제): 로스터·페이롤 제외, 권리 보유, 알림, findPlayer, 로스터 권리 트레이드 제안 생략
    let stP, stId;
    { const d = fresh(); const p = findOv(true, d.cls); if (!p) { ok('S3', false, '선언 대상 해외 선수 없음'); } else { const pay0 = payroll(me0), idx = d.seq.findIndex((t, k) => k >= d.i && t === me0 && k < 30); while (d.i < idx) aiPickAt(d.i); if (!p.drafted) { draftUserPick(p.id); }
      const e = d.log.find(x => x.id === p.id); stP = p.id; ok('S3', e && p.drafted && p.stashOf === me0 && !G.teams[me0].includes(p) && stashList().includes(p) && e.stash === 'decl' && findPlayer(p.id) === p && p.sal === 0 && p.stash.exp === p.draftYear + 3 && G.inbox.some(m => /해외 잔류 선언/.test(m.title)) && Math.abs(payroll(me0) - pay0) < 30, `${p.name} 선언 → 스태시, 권리 ${p.stash.exp}년, 알림 있음`); } }
    // S4 우리 선택(선언 아님): 메시지 결정 → 스태시/합류
    { const pre = fresh(), idx = pre.seq.findIndex((t, k) => k >= pre.i && t === me0 && k < 30); while (pre.i < idx) aiPickAt(pre.i); const left = new Set(pre.cls.filter(x => !x.drafted).map(x => x.id));   /* 우리 차례까지 남아 있는 해외 선수(AI가 먼저 데려가면 다음 후보) */
      const d = fresh(); const p = findOv(false, d.cls.filter(x => left.has(x.id))) || findOv(false, d.cls); while (d.i < idx) aiPickAt(d.i); const q = p.drafted ? null : p; if (!q) { ok('S4', false, '대상 이미 지명됨'); } else { draftUserPick(q.id); const m = G.inbox.find(x => x.type === 'stash_opt'); const stayed = G.teams[me0].includes(q); resolve(m.id, 'stash'); const st = q.stashOf === me0 && !G.teams[me0].includes(q);
        const d2 = fresh(); const q2 = d2.cls.find(x => x.id === q.id); while (d2.i < idx) aiPickAt(d2.i); if (!q2.drafted) { draftUserPick(q2.id); const m2 = G.inbox.find(x => x.type === 'stash_opt'); resolve(m2.id, 'join'); ok('S4', m && m.opts.length === 2 && m.def === 'join' && stayed && st && q2.stashOf == null && G.teams[me0].includes(q2), `기본은 합류, 스태시 선택 시 로스터에서 빠짐 ${st}, 합류 선택 시 유지 ${G.teams[me0].includes(q2)}`); } else ok('S4', false, '2차 대상 지명됨'); } }
    // S5~S6 오프시즌 성장·성과·부상·데뷔 선언 (난수 소모 없음)
    G = JSON.parse(snap); RNG.s = rs; G.easy = false; const mk = (extra) => { const p = G.draft.cls.find(x => x.overseas && !x.drafted && !stashList().includes(x) && !(G.stash || []).some(s => s.id === x.id)); G.draft.cls.splice(G.draft.cls.indexOf(p), 1); p.drafted = true; p.pick = 40; p.draftYear = G.year; G.teams[me0].push(p); stashPlayer(p, me0, 'user'); Object.assign(p, extra || {}); return p; };
    { const p = mk(), Y = G.year, injY = [...Array(60).keys()].map(k => Y + k).find(y => hrand('stinj', y, p.id) < .08), nonY = [...Array(60).keys()].map(k => Y + k).find(y => hrand('stinj', y, p.id) >= .08);
      const q = JSON.parse(JSON.stringify(p)); p.stash.exp = 9999; q.stash.exp = 9999; const s0 = RNG.s, o0 = p.ovr, a0 = p.age; stashSeason(nonY); const noRng = RNG.s === s0; const rec = p.stash.rec[0];
      G.stash = G.stash.filter(x => x !== p); G.stash.push(q); const o1 = q.ovr; stashSeason(injY); const rq = q.stash.rec[0];
      ok('S5', noRng && p.age === a0 + 1 && rec && !rec.inj && rec.ppg >= 1.5 && ['주전', '로테이션', '벤치'].includes(rec.role) && rq.inj === 1 && q.ovr === o1 && q.age === a0 + 1 && G.inbox.some(m => /해외 스태시 보고/.test(m.title)), `성장(주 RNG 소모 없음 ${noRng}), 관측 ${rec && rec.ppg}점 ${rec && rec.role}, 부상 시즌 성장 정지 ${q.ovr === o1}`); }
    { const p = mk({ ovr: 92, peak: 95, tc: 95 }); p.stash.dom = 2; p.stash.exp = 9999; const Y = [...Array(60).keys()].map(k => G.year + k).find(y => hrand('stinj', y, p.id) >= .08); G.inbox.length = 0; stashSeason(Y);
      ok('S6', p.stash.ready && p.stash.dom === 3 && G.inbox.some(m => /NBA 데뷔 선언/.test(m.title)) && /지배적/.test((() => { G.phase = 'off'; return pageRoster(); })()), `3시즌 연속 지배적 → 데뷔 선언 ${p.stash.ready}, 알림+선수단 화면 표시`); }
    // S7 합류 계약: 오프시즌 + 로스터 자리, 루키 스케일, 정규시즌·로스터 만석 불가
    { const p = mk({}); p.pick = 12; p.stash.exp = 9999; G.phase = 'reg'; const r0 = stashSignUser(p.id); G.phase = 'off'; while (G.teams[me0].length < 15) G.teams[me0].push(Object.assign(makeFiller(me0), { id: 700000 + G.teams[me0].length })); const r1 = stashSignUser(p.id); while (G.teams[me0].length > 13) G.teams[me0].pop(); const r2 = stashSignUser(p.id);
      ok('S7', !r0.ok && !r1.ok && r2.ok && G.teams[me0].includes(p) && p.stashOf == null && p.rookie && Math.abs(p.sal - rookieSal(12, G.year)) < 1e-9 && p.years === 4 && !stashList().includes(p), `정규시즌 불가·만석 불가, 합류 시 ${mon(p.sal)}×${p.years}년 루키 계약`); }
    // S8 권리 만료 → 다음 클래스 재진입
    { const p = mk({}); p.stash.exp = G.year; const Y = G.year; G.inbox.length = 0; stashSeason(Y); const lapsed = !stashList().includes(p) && (G.reentry || []).includes(p) && G.inbox.some(m => /권리 소멸/.test(m.title)); const cls = makeClass(G.year + 1), n0 = cls.length; G.year++; const yr = G.year; stashReentry(cls); G.year--;
      ok('S8', lapsed && cls.length === n0 + 1 && cls.includes(p) && !p.drafted && p.draftYear === yr && p.reentry && (G.reentry || []).length === 0 && cls.every((x, i) => !i || cls[i - 1].board >= x.board), `만료 → 재진입 풀 → 다음 클래스에 합류(${cls.length}명, 보드 순 정렬)`); }
    // S9 AI 구단: 데뷔 선언 또는 마지막 해에 자리가 있으면 합류
    { const t = (me0 + 5) % 30; const p = mk({ ovr: 70 }); stashPlayer(p, t, 'ai'); G.teams[me0] = G.teams[me0].filter(x => x !== p); p.stash.ready = true; p.stash.exp = 9999; while (G.teams[t].length > 13) G.teams[t].pop(); const Y = [...Array(60).keys()].map(k => G.year + k).find(y => hrand('stinj', y, p.id) >= .08); stashSeason(Y); const signed = G.teams[t].includes(p) && p.rookie && p.stashedY === G.year;
      const p2 = mk({ ovr: 70 }); stashPlayer(p2, t, 'ai'); p2.stash.ready = true; p2.stash.exp = 9999; while (G.teams[t].length < 15) G.teams[t].push(Object.assign(makeFiller(t), { id: 600000 + G.teams[t].length })); stashSeason(Y); const held = !G.teams[t].includes(p2) && stashList().includes(p2);
      ok('S9', signed && held, `AI 구단 합류 ${signed}, 자리 없으면 보유 ${held}`); }
    // S10 저장 왕복·UI
    { const p = mk({}); p.stash.exp = 9999; const rt = JSON.parse(JSON.stringify(G)); const q = rt.stash.find(x => x.id === p.id); G.phase = 'off'; const html = pageRoster(); UI.modal = { t: 'player', v: p.id }; const ph = playerModal(p.id); UI.modal = { t: 'team', v: me0 }; const th = teamModal(me0);
      const dbg = [!!q, q && !!q.stash, q && q.stashOf === me0, /해외 스태시 권리/.test(html), /data-a="(stsign|osopen)"/.test(html), /드래프트 권리 \(해외 스태시\)/.test(ph), /드래프트 권리만 보유/.test(ph), /해외 스태시 권리/.test(th), !/잠재|realOvr/.test(stashCard())].map(Number).join('');
      ok('S10', q && q.stash && q.stashOf === me0 && /해외 스태시 권리/.test(html) && /data-a="(stsign|osopen)"/.test(html) && /드래프트 권리 \(해외 스태시\)/.test(ph) && /드래프트 권리만 보유/.test(ph) && /해외 스태시 권리/.test(th) && !/잠재|realOvr/.test(stashCard()), '저장 왕복 보존, 선수단 카드·선수 카드·구단 카드 표시, 숨은 값 없음 ' + dbg); }
    return out;
  });
  for (const [id, c, n] of R) console.log(c ? 'PASS' : 'FAIL', id, n); console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); console.log(R.filter(x => x[1]).length + '/' + R.length); await b.close();
})();
