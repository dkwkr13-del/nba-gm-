// 1라운드 합류 테스트 (stash.js slot*): 합류 거부(트레이드 추진·설득·캠프 불참)·하위 지명 자극 — 연봉은 스케일 120% 상한을 넘지 않는다
// 실행: node NBA_GM/web/tests/slot_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s, me0 = me(); const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; return G.draft; };
    const findId = f => { for (let x = 700000; x < 900000; x++) if (f(x)) return x; return -1; };
    // 지정한 해시 조건을 만족하도록 선수 id를 바꿔 우리 n순위 지명으로 만든다
    const pickAs = (d, n0, f) => { while (d.i < n0 - 1) aiPickAt(d.i); d.seq[n0 - 1] = me0; const q = d.cls.find(x => !x.drafted && !x.overseas); if (f) q.id = findId(f); draftUserPick(q.id); return q; };
    const Y = () => G.year, capHit = x => hrand('slotcap', Y(), x) < SLOT_REFUSE, lowHit = x => hrand('slotlow', Y(), x) < .1;
    // S1 합류 거부 이벤트: 상위 10픽·우리·해시 3%, 메시지 옵션·기본 '설득', 숨은 값 없음, 연봉은 슬롯(스케일 120% 상한) 그대로
    let d = fresh(); let q = pickAs(d, 4, capHit); let m = G.inbox.find(x => x.type === 'slot_cap');
    ok('S1', m && m.opts.length === 2 && m.def === 'no' && m.data.pid === q.id && /합류 거부/.test(m.title) && !/잠재|확률|실제 OVR/.test(m.body) && Math.abs(q.slot - rookieSal(4, G.year + 1)) < 1e-9 && Math.abs(q.sal - q.slot) < 1e-9 && SLOT_REFUSE === .03, `합류 거부 메시지 ${m ? m.title : '없음'}`);
    // S2 트레이드 추진: 연봉 그대로(상한 초과 없음), 공개 트레이드 요청이 '추진' 답으로 열리고 같은 질문을 다시 묻지 않음
    { const s0 = q.sal; slotByMsg(m, 'yes'); const tq = trqOf(q); ok('S2', q.sal === s0 && q.sal <= rookieSal(4, G.year + 1) + 1e-9 && q.slotK === 'trq' && !q.holdout && tq && tq.ans === 'shop' && tq.t === me0 && !G.inbox.some(x => x.type === 'treq' && x.data && x.data.pid === q.id) && /트레이드 요청/.test(playerModal(q.id)), `추진: 연봉 ${q.sal.toFixed(2)}M (슬롯 ${q.slot.toFixed(2)}M), 요청 ${tq ? tq.why : '없음'}`); }
    // S3 설득 → 해시 50%로 합류 또는 캠프 불참
    { const mk = want => { d = fresh(); const id = findId(x => capHit(x) && (hrand('slotneg', Y(), x) < .5) === want); const q2 = pickAs(d, 4, x => x === id); return [q2, G.inbox.find(x => x.type === 'slot_cap')]; };
      const [qa, ma] = mk(true), s0 = qa.sal, md = qa.mood; slotByMsg(ma, 'no'); const agreed = qa.slotK === 'agree' && !qa.holdout && qa.sal === s0 && qa.mood === md - 3 && G.inbox.some(x => /합류 결정/.test(x.title));
      const [qb, mb] = mk(false), mb0 = qb.mood, sb = qb.sal; slotByMsg(mb, 'no'); const hm = G.inbox.find(x => x.type === 'holdout'); const hold = qb.holdout && qb.mood === mb0 - 10 && qb.sal === sb && hm && hm.def === 'no' && /캠프 불참 중/.test(playerModal(qb.id)) && Math.abs(campScore(Object.assign({}, qb, { holdout: false })) - campScore(qb) - 6) < 1e-9;
      ok('S3', agreed && hold, `설득: 합류 ${agreed} / 캠프 불참 ${!!hold}`);
      // S4 캠프 불참 중 트레이드 추진 전환: 불참 해제·연봉 그대로·요청 열림
      slotByMsg(hm, 'yes'); const s4a = !qb.holdout && qb.sal === sb && qb.slotK === 'trq' && trqOf(qb) && trqOf(qb).ans === 'shop';
      // S5 끝까지 버티면 개막에 슬롯대로 합류(기분 -6, 5경기 결장)
      d = fresh(); const id2 = findId(x => capHit(x) && hrand('slotneg', Y(), x) >= .5), q5 = pickAs(d, 4, x => x === id2); slotByMsg(G.inbox.find(x => x.type === 'slot_cap'), 'no'); const mm = q5.mood, slot5 = q5.slot;
      draftFinish(); G.phase = 'pre'; startReg(); const forced = q5.slotK === 'forced' && !q5.holdout && Math.abs(q5.sal - slot5) < 1e-9 && q5.mood === Math.max(0, mm - 6) && G.S.inj[q5.id] && G.S.inj[q5.id].g === SLOT_CAMP_G && SLOT_CAMP_G === 5;
      ok('S4', s4a, '캠프 불참 중 트레이드 추진 전환'); ok('S5', forced, `개막 합류: 슬롯 그대로·기분 -6·결장 ${G.S.inj[q5.id] ? G.S.inj[q5.id].g : '-'}경기`); }
    // S6 하위 지명 자극: 빅보드보다 5순위 이상 밀림 + 해시 10% → 연봉 그대로(슬롯), 반발 심리
    { d = fresh(); while (d.i < 19) aiPickAt(d.i); d.seq[19] = me0; const q6 = d.cls.find(x => !x.drafted && !x.overseas); q6.id = findId(lowHit);
      draftUserPick(q6.id); const e = d.log.find(x => x.id === q6.id), slide = e.n - e.bb;
      if (slide >= 5) ok('S6', Math.abs(q6.sal - q6.slot) < 1e-9 && q6.slotK === 'chip' && q6.motiv && q6.motiv.v >= 15 && G.inbox.some(x => /하위 지명 자극/.test(x.title)) && /하위 지명 자극/.test(playerModal(q6.id)), `슬라이드 ${slide}순위 → 슬롯 그대로 ${q6.sal.toFixed(2)}M`);
      else { const t = { t: me0, n: 20, bb: 8 }; q6.slotK = null; const s6 = q6.sal; G.inbox.length = 0; slotAtPick(t, q6); ok('S6', q6.sal === s6 && q6.slotK === 'chip' && q6.motiv && q6.motiv.v >= 15 && /하위 지명 자극/.test(G.inbox[0].title), `(직접 호출) 슬롯 그대로 ${q6.sal.toFixed(2)}M`); } }
    // S7 대상 아님: AI 지명·2라운드·11픽 이후 상한 이벤트·슬라이드 작음·해외 지명
    { d = fresh(); const id = findId(x => capHit(x) && lowHit(x)); const q7 = d.cls.find(x => !x.drafted && !x.overseas); q7.id = id; let i = d.i; while (d.seq[i] === me0) i++; while (d.i < i) aiPickAt(d.i); const c0 = G.inbox.length;   /* 기준은 AI 지명들 뒤(그 사이 다른 소식이 올 수 있다) — 검사는 slotAtPick이 소식을 만들지 않는지 */
      const e = { t: (me0 + 1) % 30, n: 5, bb: 40 }; slotAtPick(e, Object.assign(q7, { rookie: true }));
      const aiNo = G.inbox.length === c0; const e2 = { t: me0, n: 40, bb: 80 }; slotAtPick(e2, q7); const r2No = G.inbox.length === c0; const e3 = { t: me0, n: 15, bb: 15 }; slotAtPick(e3, q7); const noSlide = G.inbox.length === c0 && !q7.slotK; q7.overseas = true; slotAtPick({ t: me0, n: 5, bb: 40 }, q7); const ovNo = G.inbox.length === c0;
      ok('S7', aiNo && r2No && noSlide && ovNo, `AI ${aiNo} · 2라운드 ${r2No} · 11픽 이후 상한/슬라이드 없음 ${noSlide} · 해외 ${ovNo}`); }
    // S8 세이브 왕복
    { const q8 = G.teams[me0][0]; q8.slotK = 'cap'; q8.holdout = false; const G2 = JSON.parse(JSON.stringify(G)); const r = G2.teams[me0][0]; ok('S8', r.slotK === 'cap' && r.slot === q8.slot, '세이브 왕복'); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
