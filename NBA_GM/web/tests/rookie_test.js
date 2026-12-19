// 루키 계약 후속 테스트 (rookie.js): 수상 이력·팀 옵션 결정·루키 맥스 연장(DRPE)
// 실행: node NBA_GM/web/tests/rookie_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; const me0 = me(); let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    // R1 수상 이력: 올스타 24명·올-NBA 15명(1·2·3팀 5명씩)·MVP·DPOY, 같은 해 재호출해도 중복 집계 없음
    const all = allPlayers().filter(p => p.hon), cnt = k => all.reduce((a, p) => a + p.hon[k], 0);
    const before = JSON.stringify(all.map(p => [p.id, p.hon.a1, p.hon.mvp])); honorsSeason(G.awardsLast); const same = before === JSON.stringify(allPlayers().filter(p => p.hon).map(p => [p.id, p.hon.a1, p.hon.mvp]));
    const asx = G.lg ? Object.values(G.lg.ft).filter(f => f.as && f.y === G.year).length : 0;   /* 은퇴 시즌 레전드 올스타 특별 선발(legacy.js, 실제 2019 노비츠키·웨이드처럼 올스타 경력에 들어감) */
    ok('R1', cnt('as') === 24 + asx && cnt('a1') === 5 && cnt('a2') === 5 && cnt('a3') === 5 && cnt('mvp') === 1 && cnt('dpoy') === 1 && same && all.some(p => honText(p)), `올스타 ${cnt('as')}(특별 선발 ${asx}) · 올-NBA ${cnt('a1')}/${cnt('a2')}/${cnt('a3')} · MVP ${cnt('mvp')} · DPOY ${cnt('dpoy')} · 중복 집계 없음 ${same}`);
    // 드래프트 진행 → 1라운드 루키 계약 구조
    const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me0) draftUserPick(d.cls.find(x => !x.drafted && !x.overseas).id); else aiPickAt(d.i); }
    const r1 = [], r2 = []; for (let t = 0; t < 30; t++) for (const p of G.teams[t]) if (p.rookie && p.draftYear === G.year && p.pick) (p.pick <= 30 ? r1 : r2).push(p);
    const Y = G.year; ok('R2', r1.length === 30 && r1.every(p => p.sched && p.sched.length === 4 && p.opt.length === 2 && p.opt[0][0] === Y + 3 && p.opt[1][0] === Y + 4 && Math.abs(p.sched[0] - p.sal) < 1e-9 && p.sched[3] > p.sched[0] * 1.3) && r2.every(p => p.tw || (p.years >= 2 && p.years <= 4 && (p.years >= 3 ? p.opt && p.opt.length === 1 && p.opt[0][0] === Y + p.years && p.opt[0][1] === 'TO' : !p.opt))), `1라운드 ${r1.length}명 4년(옵션 ${Y + 3}·${Y + 4}년, 4년차 인상), 2라운드 2~4년(3년 이상은 마지막 해 팀 옵션)`);
    const snap = JSON.stringify(G); const fresh = () => { G = JSON.parse(snap); G.easy = false; };
    // R3 우리 팀 옵션: 자동 처리 대신 메시지, 포기 → FA(데드캡 없음), 행사 → 유지, AI는 자동
    { fresh(); G.phase = 'off'; const p = G.teams[me0].find(x => x.rookie && x.pick <= 30) || (() => { const z = G.teams[me0][0]; z.rookie = true; z.pick = 12; return z; })(); p.sched = [5, 5, 5, 5]; p.sal = 5; p.years = 3; p.opt = [[G.year + 1, 'TO'], [G.year + 2, 'TO']]; p.draftYear = G.year - 2;
      const dead0 = deadOf(me0); contractOptions(p, G.year, me0); const m = G.inbox.find(x => x.type === 'rk_opt'); const consumed = !p.opt.some(o => o[0] === G.year + 1) && p.team === me0;
      const nR = G.teams[me0].length; resolve(m.id, 'no'); const gone = !G.teams[me0].includes(p) && G.fa.includes(p) && p.team == null && deadOf(me0) === dead0;
      fresh(); G.phase = 'off'; const q = G.teams[me0].find(x => x.rookie && x.pick <= 30) || G.teams[me0][0]; q.rookie = true; q.pick = 12; q.sched = [5, 5, 5, 5]; q.sal = 5; q.years = 3; q.opt = [[G.year + 1, 'TO']]; contractOptions(q, G.year, me0); const m2 = G.inbox.find(x => x.type === 'rk_opt'); resolve(m2.id, 'yes'); const kept = q.team === me0 && G.teams[me0].includes(q) && q.years === 3;
      const ai = (me0 + 1) % 30, a = G.teams[ai][0]; a.rookie = true; a.age = 22; a.est = 55; a.sched = [5, 5, 5, 5]; a.sal = 5; a.years = 3; a.opt = [[G.year + 1, 'TO']]; const msgs = G.inbox.length; contractOptions(a, G.year, ai);
      ok('R3', m && m.crit && m.opts.length === 2 && consumed && gone && kept && a.years === 1 && G.inbox.length === msgs, `메시지 ${m ? m.title : '-'} · 포기→FA·데드캡 없음 ${gone} · 행사 유지 ${kept} · AI 자동 ${a.years === 1}`); }
    // R4 미행사 팀 옵션 연도는 보장이 아님(방출 시 데드캡 계산)
    { fresh(); G.phase = 'off'; const p = G.teams[me0][0]; p.rookie = true; p.sched = [5, 5, 5, 5]; p.sal = 5; p.years = 4; p.opt = [[G.year + 2, 'TO'], [G.year + 3, 'TO']]; const g1 = guarAmts(p).length; p.opt = [[G.year + 1, 'TO']]; const g2 = guarAmts(p).length; p.opt = []; const g3 = guarAmts(p).length;
      ok('R4', g1 === 2 && g2 === 1 && g3 === 4, `보장 연수: 옵션 전 ${g1} / 바로 다음 해 옵션 ${g2} / 옵션 없음 ${g3}`); }
    // R5 DRPE 자격·상한·요구·합의
    { fresh(); G.phase = 'off'; const p = G.teams[me0][0]; Object.assign(p, { rookie: true, pick: 5, draftYear: G.year - 4, years: 1, ext: null, drpe: false, mood: 70 }); p.hon = null;
      const std = drpeInfo(p); { const h = honOf(p); h.a2 = 1; h.y.push({ y: G.year - 2, k: 'a2' }); } const des = drpeInfo(p); { const h = honOf(p); h.a1 = 1; h.y.push({ y: G.year - 1, k: 'a1' }); } const top = drpeInfo(p); const cap = capNow();   /* §79-B: 올-NBA 3시즌 중 1회(직전 시즌 아님)는 미충족, 직전 시즌 올-NBA는 충족 → 30%·5년 */
      const fail1 = drpeOffer(p.id, top.max + 1, 5); const o = drpeAsk(p); const low = drpeOffer(p.id, 1, 3), mood1 = p.mood;
      const good = drpeOffer(p.id, top.max, top.maxYrs);
      ok('R5', std && !std.des && std.maxYrs === 4 && Math.abs(std.pct - .25) < 1e-9 && !des.des && des.maxYrs === 4 && Math.abs(des.pct - .25) < 1e-9 && top.des && top.maxYrs === 5 && top.top && Math.abs(top.pct - .30) < 1e-9 && top.max <= cap * .3 + 1e-9 && !fail1.ok && /상한/.test(fail1.msg) && !low.ok && mood1 === 67 && (good.ok ? p.ext && p.ext.years === top.maxYrs && p.drpe && p.mood === 75 && !drpeInfo(p) : o.sal > top.max), `일반 25%/4년 → 2년 전 올-NBA 1회는 일반 그대로 → 직전 시즌 올-NBA 지정 30%·5년 상한 ${fmt(top.max)}, 상한 초과 거부, 낮은 제안 거부(기분 -3), 합의 ${good.ok}`); }
    // R6 대상 아님
    { fresh(); const p = G.teams[me0][0]; const mk = f => { Object.assign(p, { rookie: true, pick: 5, draftYear: G.year - 4, years: 1, ext: null, drpe: false }); f(); return drpeInfo(p); }; G.phase = 'off';
      const a = mk(() => p.pick = 40), b2 = mk(() => p.draftYear = G.year - 3), c = mk(() => p.ext = { sal: 5, years: 3 }), e = mk(() => p.years = 0), f = (() => { G.phase = 'reg'; return mk(() => { }); })(), g = (() => { G.phase = 'off'; return mk(() => p.team = (me0 + 1) % 30); })(); p.team = me0;
      ok('R6', !a && !b2 && !c && !e && !f && !g, `2라운드 ${!a} · 연차 불일치 ${!b2} · 이미 연장 ${!c} · 계약 종료 ${!e} · 시즌 중 ${!f} · 타팀 ${!g}`); }
    // R7 슬롯 협상과의 정합: 연봉 변경 시 연봉표도 같이 변함
    { fresh(); const p = G.teams[me0].find(x => x.sched) || G.teams[me0][0]; p.sched = [4, 4, 4, 4]; p.sal = 4; rkSetSal(p, 4.8); ok('R7', Math.abs(p.sal - 4.8) < 1e-9 && p.sched.every(x => Math.abs(x - 4.8) < 1e-9), `연봉 ${p.sal} · 연봉표 ${p.sched.join('/')}`); }
    // R8 화면과 세이브
    { fresh(); G.phase = 'off'; const p = G.teams[me0][0]; Object.assign(p, { rookie: true, pick: 5, draftYear: G.year - 4, years: 1, ext: null, drpe: false }); honOf(p).as = 2; honOf(p).a2 = 1; honOf(p).y.push({ y: G.year - 1, k: 'a2' }); const h = drpeCard(); UI.modal = { t: 'drpe', v: p.id }; const mdl = drpeModal(p.id); const pm = playerModal(p.id);
      const G2 = JSON.parse(JSON.stringify(G)); const r = drpeOffer(p.id, drpeInfo(p).max, 5); const G3 = JSON.parse(JSON.stringify(G)); const p3 = G3.teams[me0][0];
      ok('R8', /루키 연장 대상/.test(h) && /지정 루키 연장/.test(h) && !/잠재|확률|실제 OVR|AI 가치/.test(h + mdl) && /올스타 2회/.test(pm) && /연봉 상한/.test(mdl) && (!r.ok || (p3.ext && p3.drpe)), `카드·모달 표시, 숨은 값 없음, 선수 카드 이력, 세이브 보존`); }
    // R9 연장 적용: 현 계약이 끝나는 오프시즌에 p.ext가 새 계약으로 바뀐다
    { fresh(); const p = G.teams[me0].find(x => !x.rookie && x.team === me0 && x.age < 30); Object.assign(p, { years: 1, sched: null, opt: null, ext: { sal: 20, years: 5 }, drpe: true }); draftFinish(); ok('R9', p.team === me0 && Math.abs(p.sal - 20) < 1e-9 && p.years === 5 && !p.ext, `연장 계약 적용 ${p.sal}M × ${p.years}년`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
