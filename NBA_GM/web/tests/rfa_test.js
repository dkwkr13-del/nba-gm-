// 제한 FA(RFA)·QO·오퍼시트 테스트 (rookie.js rfa*/qo*)
// 실행: node NBA_GM/web/tests/rfa_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    let n8 = ''; const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; const me0 = me(); let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me0) draftUserPick(d.cls.find(x => !x.drafted && !x.overseas).id); else aiPickAt(d.i); }
    const snap0 = JSON.stringify(G); const fresh = () => { G = JSON.parse(snap0); G.easy = false; };
    const findId = f => { for (let x = 700000; x < 900000; x++) if (f(x)) return x; return -1; };
    const setExp = (t, k, o) => { const p = G.teams[t].filter(x => !x.rookie)[k]; Object.assign(p, { years: 1, rookie: true, sched: null, opt: null, ext: null, drpe: false, sal: 5, draftYear: G.year - 4 }, o); return p; };
    // F1 QO 정보(2023 CBA): 1라운드 140%(1순위)~160%(30순위) — 8순위 140% + 20%×7/29, 2라운드·언드래프트 max(135%, 최저 연봉 + $200K), 일반 계약은 해당 없음. 최저 연봉 = 그 선수 다음 시즌 경력의 최저 연봉(engine.js minPay)
    fresh(); const u1 = setExp(me0, 0, { pick: 8, sal: 5, est: 75 }), u2 = setExp(me0, 1, { pick: 44, sal: 2, est: 70, ovr: 70 }), u3 = setExp(me0, 2, { pick: null, sal: 1 }), u4 = G.teams[me0].find(x => !x.rookie && x.years > 1); const u4y = u4.years;
    for (const [p, g] of [[u1, 82], [u2, 0], [u3, 0]]) { p.ss = Object.assign({}, p.ss || {}, { gs: g, min: g ? 2500 : 0 }); p.hist = (p.hist || []).filter(e => e[0] < G.year - 1); }   /* 선발 기준: 8순위는 충족(기본 QO), 2라운드·언드래프트는 미달 — 기준에 따른 인상·인하는 cbax_test Q1~Q3 */
    const k0 = price(G.year + 1), m1 = minPay(u1, G.year + 1), m2 = minPay(u2, G.year + 1), m3 = minPay(u3, G.year + 1);
    draftFinish(); const pend = G.pending.map(x => x.id);
    ok('F1', pend.includes(u1.id) && Math.abs(u1.rkExp.qo - Math.max(5 * (1.4 + .2 * 7 / 29), m1)) < 1e-9 && u1.rkExp.r1 && Math.abs(u2.rkExp.qo - Math.max(2 * 1.35, m2 + .2 * k0)) < 1e-9 && !u2.rkExp.r1 && Math.abs(u3.rkExp.qo - Math.max(1.35, m3 + .2 * k0)) < 1e-9 && !u4.rkExp, `QO 1R ${fmt(u1.rkExp.qo)}(8순위 ×1.448) · 2R ${fmt(u2.rkExp.qo)} · 언드래프트 ${fmt(u3.rkExp.qo)}(최저) · 일반 계약 없음`);
    const snapOff = JSON.stringify(G); const freshOff = () => { G = JSON.parse(snapOff); G.easy = false; const P_ = id => G.pending.find(x => x.id === id); return P_; };
    // F2 QO 제출·철회·대상 아님 (u2는 OVR·추정 70의 2라운드 출신으로 고정: 로스터 둘째 선수가 스타면 요구 연봉이 커서 오퍼시트를 낼 캡 여유 팀이 없고, 오퍼시트 확률은 추정 62 이상 35%·미만 8%)
    { const P_ = freshOff(); const p = P_(u1.id); G.phase = 'off'; const r = qoSubmit(p.id), again = qoSubmit(p.id), has = p.rfa && Math.abs(p.rfa.qo - p.rkExp.qo) < 1e-9; const w = qoWithdraw(p.id), after = !p.rfa; const fa = G.fa.find(x => !x.rkExp); const bad = qoSubmit(fa ? fa.id : -1); G.phase = 'reg'; const late = qoSubmit(p.id);
      ok('F2', r.ok && has && !again.ok && w.ok && after && !bad.ok && !late.ok, `제출 ${r.ok} · 중복 거부 ${!again.ok} · 철회 ${w.ok} · 대상 아님/시즌 중 거부`); }
    // F3~F5 오퍼시트 도착·매칭·포기
    const room = () => { /* 리그 상태와 무관하게: 캡 여유가 가장 큰 AI 팀 한 곳에 로스터 빈자리 1개를 만든다 */ const lo = [...Array(30).keys()].filter(t => t !== me0).sort((a, b) => payroll(a) - payroll(b))[0]; while (G.teams[lo].length > 14) { const x = G.teams[lo].pop(); x.team = null; G.fa.push(x); } };
    const mkSheet = () => { const P_ = freshOff(); const p = P_(u1.id); G.phase = 'off'; room(); p.id = findId(x => hrand('rfaosh', G.year, x, 3) < .3); qoSubmit(p.id); G.t = 3; G.inbox.length = 0; rfaTick(); return [p, G.inbox.find(m => m.type === 'rfa_match')]; };
    { const [p, m] = mkSheet(), sh = p.rfa.sheet; ok('F3', m && m.crit && m.opts.length === 2 && m.def === 'no' && sh && sh.t !== me0 && sh.sal >= p.sal && sh.yrs >= 2 && !/잠재|확률|실제 OVR|AI 가치/.test(m.body) && (() => { G.t = 4; const c = G.inbox.length; rfaTick(); return G.inbox.length === c; })(), `오퍼시트 ${m ? m.title : '없음'} (${sh ? fmt(sh.sal) + '×' + sh.yrs : '-'}), 중복 없음`); }
    { const [p, m] = mkSheet(), sh = p.rfa.sheet; G.ob.pay = 9999; while (G.teams[me0].length > 13) G.teams[me0].pop(); resolve(m.id, 'yes'); ok('F4', G.teams[me0].includes(p) && p.team === me0 && Math.abs(p.sal - sh.sal) < 1e-9 && p.years === sh.yrs && !G.pending.includes(p) && !p.rfa, `매칭: 오퍼시트 조건 그대로 잔류 ${fmt(p.sal)}×${p.years}`); }
    { const [p, m] = mkSheet(), sh = p.rfa.sheet, T = G.teams[sh.t], n0 = T.length; resolve(m.id, 'no'); ok('F5', T.includes(p) && p.team === sh.t && !G.teams[me0].includes(p) && !G.pending.includes(p) && Math.abs(p.sal - sh.sal) < 1e-9 && T.length <= 15, `포기 → ${ABBR[sh.t]} 이적 ${fmt(p.sal)}×${p.years}`); }
    // F6 개막까지 오퍼시트 없음 → QO 1년 계약, 미해결 오퍼시트는 포기 처리, QO 없는 선수는 FA
    { const P_ = freshOff(); const p = P_(u1.id), q = P_(u2.id); G.phase = 'off'; qoSubmit(p.id); const [p2, m2] = (() => { q.id = findId(x => hrand('rfaosh', G.year, x, 3) < .3 && hrand('rfaosh', G.year, x, 4) >= .3); qoSubmit(q.id); room(); G.t = 3; G.inbox.length = 0; rfaTick(); return [q, G.inbox.find(m => m.type === 'rfa_match')]; })();
      const qo1 = p.rfa.qo, sh = q.rfa.sheet; const unr = P_(u3.id); normalizeUser();
      ok('F6', G.teams[me0].includes(p) && Math.abs(p.sal - qo1) < 1e-9 && p.years === 1 && !p.rookie && p.qo === G.year && !G.pending.length && m2.st === 'done' && sh && G.teams[sh.t].includes(q) && (!unr || G.fa.includes(unr)), `QO 수락 ${fmt(p.sal)}×1 (다음 해 UFA), 미해결 오퍼시트 포기·이적 ${G.teams[sh.t].includes(q)}, QO 없는 선수는 FA`); }
    // F7 AI RFA: 루키 출신을 붙잡은 AI 선수, 오프시즌에만
    fresh(); const aiT = (me0 + 1) % 30, ai = []; for (let t = 0; t < 30; t++) if (t !== me0) for (let k = 0; k < 4; k++) { const p = G.teams[t].filter(x => !x.rookie)[k]; if (p) ai.push(Object.assign(p, { years: 1, rookie: true, sched: null, opt: null, ext: null, sal: 4, est: 99, ovr: 90, draftYear: G.year - 4, pick: 12 })); }
    draftFinish(); const pool = rfaPoolAI(); G.phase = 'off'; const pool2 = rfaPoolAI(); G.phase = 'reg'; const pool3 = rfaPoolAI(); G.phase = 'off';
    ok('F7', pool2.length > 0 && pool2.every(p => p.team !== me0 && p.rfaT === p.team && p.rkExp) && pool3.length === 0, `AI RFA ${pool2.length}명 (off·pre만), 시즌 중 0`);
    // F8 오퍼시트(우리→AI): 검증, 매칭(소액 잔류)/미매칭(고액 이적), 재제출 불가
    { const snap8 = JSON.stringify(G); const f8 = () => { G = JSON.parse(snap8); G.easy = false; G.phase = 'off'; G.ob.pay = 9999; while (G.teams[me0].length > 13) G.teams[me0].pop(); for (const h of (G.pending || []).filter(p => !p.rfa)) cbaRenounce(h.id); };   /* 캡 홀드(cba.js)를 비워 캡 공간 경로를 시험 */ f8(); const p0 = rfaPoolAI().find(x => yosOf(x) >= 3) || rfaPoolAI()[0], ask = p0.sal;   /* 픽스처: 경력 1~2년이면 아레나스 조항(NT-MLE 상한)이 먼저 걸려 '낮은 제안' 거부를 볼 수 없다(리그 상태에 따라 1순위 RFA가 2년차일 수 있음, 2026-12-19) */
      const low = rfaOffer(p0.id, ask * .5, 3), over = rfaOffer(p0.id, P.MAXSAL * price(G.year) + 1, 3), ng = rfaOffer(-5, 5, 2); while (G.teams[me0].length < 15) G.teams[me0].push(makeFiller(me0)); const full = rfaOffer(p0.id, ask, 3);
      f8(); const qOk = x => payroll(x.team) <= aiPayCap(x.team, G.year) && G.teams[x.team].length >= 12 && x.sal <= capNow() - payroll(me0), q = rfaPoolAI().find(x => yosOf(x) >= 3 && qOk(x)) || rfaPoolAI().find(qOk), t = q.team;   /* 아레나스 조항(경력 1~2년)을 피해 매칭 경로만 본다(2026-12-19 — 리그 상태에 따라 첫 후보가 2년차일 수 있음) */ const m = rfaOffer(q.id, q.sal, 3); const again = rfaOffer(q.id, q.sal * 2, 3), stay = !m.ok && m.matched && q.team === t && G.teams[t].includes(q);
      f8(); const w = rfaPoolAI()[0], t2 = w.team, aps = w.sal; w.sal = Math.min(aps, 2); const big = rfaOffer(w.id, w.sal * 1.5, 4); if (G.fam && G.fam.open) faClose();   /* FA 시장이 며칠 열리므로(famkt.js) AI 로스터는 시장이 닫힐 때 채워진다 — 닫은 뒤 확인 */ const moved = big.ok && w.team === me0 && G.teams[me0].includes(w) && !G.teams[t2].includes(w) && G.teams[t2].length >= 13 && Math.abs(w.sal - w.sal) < 1e-9 && !rfaPoolAI().includes(w);
      ok('F8', !low.ok && /응하지/.test(low.msg) && !over.ok && !ng.ok && !full.ok && stay && !again.ok && moved, ` 낮은 제안·맥스 초과·로스터 가득 거부, 소액은 매칭(잔류 ${stay}), 고액은 미매칭 영입 ${moved}`); }
    // F9 화면·세이브
    { G = JSON.parse(snapOff); G.easy = false; G.phase = 'off'; const p = G.pending.find(x => x.id === u1.id); qoSubmit(p.id); const G2 = JSON.parse(JSON.stringify(G)), p2 = G2.pending.find(x => x.id === u1.id); UI.tab = UI.tab || {}; UI.tab.market = 'resign'; const h1 = pageMarket ? pageMarket() : ''; const h2 = rfaHtml();
      ok('F9', /QO 철회/.test(h1) && /RFA · QO/.test(h1) && /제한 FA/.test(h1) && /오퍼시트/.test(h2) && !/잠재|실제 OVR|AI 가치|확률/.test(h1 + h2) && p2.rfa && p2.rkExp, '재계약 탭 QO 표시·제한 FA 탭·세이브 보존'); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
