// 구단 목표(목표 지향 프런트오피스, aiplan.js aiGoalOf·glFin·glTradeAdj·glKeepP·glStance) 테스트
// 실행: node NBA_GM/web/tests/aigoal_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 24) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, u = me(), F0 = { ownerArchOf, glFin, planCalc };
    const reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; UI.modal = null; AIPL_ON = true; ownerArchOf = F0.ownerArchOf; glFin = F0.glFin; planCalc = F0.planCalc; MK_CACHE.k = null; };
    const AI = () => Object.keys(G.teams).map(Number).filter(t => t !== u), bust = () => { MK_CACHE.k = null; };
    const BAD = /contend|winnow|tween|retool|rebuild|tank|flex|apron|spend|aiPl|aiGoal|가중|점수|\bhor\b|undefined|null|NaN/;

    // G1 결정적·상태 불변: 같은 상태에서 두 번 계산해도 같고, RNG·게임 상태를 바꾸지 않는다. 방향 6종·재정 목표 5종 안에서만 나온다
    { reset(); const s0 = JSON.stringify(G), r0 = RNG.s, a = AI().map(t => JSON.stringify(aiGoalOf(t))); bust(); const b2 = AI().map(t => JSON.stringify(aiGoalOf(t)));
      const okV = AI().every(t => { const g = aiGoalOf(t); return GL_HOR[g.dir] != null && [null, 'tax', 'apron', 'flex', 'spend'].includes(g.fin) && Array.isArray(g.why) && g.hor === GL_HOR[g.dir]; });
      ok('G1', JSON.stringify(a) === JSON.stringify(b2) && RNG.s === r0 && JSON.stringify(G) === s0 && okV, `29팀 재계산 동일, RNG·상태 불변, 값 범위 정상 ${okV}`); }

    // G2 재정 목표는 페이롤 위치와 맞는다: 에이프런 목표는 2차 에이프런 위, 택스·감수는 택스 라인 근처 위, 캡 여유는 우승 쪽이 아닌 팀만
    { reset(); const k = price(G.year); let bad = 0; const cnt = {};
      for (const t of AI()) { const g = aiGoalOf(t), pay = payroll(t), win = g.dir === 'contend' || g.dir === 'winnow'; cnt[g.fin || '-'] = (cnt[g.fin || '-'] || 0) + 1;
        if (g.fin === 'apron' && !(pay > P.AP2 * k)) bad++; if ((g.fin === 'tax') && !(pay > P.TAX * k - 2 * k)) bad++; if (g.fin === 'flex' && win) bad++; if (g.fin === 'spend' && !win) bad++; }
      ok('G2', bad === 0, `불일치 ${bad} · 분포 ${JSON.stringify(cnt)}`); }

    // G3 구단주·단장: 승률 .355(경기일 24+)에서 기다릴 줄 아는 구단주(pat)만 탱킹, 우승 집착(win)은 .233에서도 탱킹 거부, 자리가 위태로운 단장은 .20에서도 탱킹 못 함
    { reset(); const t = AI()[5]; G.S.day = Math.max(G.S.day, 30); const at = (w, l, arch, hot) => { G.S.rec[t] = [w, l]; ownerArchOf = q => q === t ? arch : F0.ownerArchOf(q); G.career = G.career || { ai: {} }; G.career.ai = G.career.ai || {};
        G.career.ai[t] = hot ? { since: G.year - 4, gen: 1, recs: [30, 28] } : { since: G.year - 2, gen: 1, recs: [40, 41] }; bust(); return planCalc(t); };
      const a1 = at(11, 20, 'data'), a2 = at(11, 20, 'pat'), a3 = at(7, 23, 'win'), a4 = at(7, 23, 'data'), a5 = at(6, 24, 'data', true), a6 = at(6, 24, 'data');
      ok('G3', a1 === 'rebuild' && a2 === 'tank' && a3 === 'rebuild' && a4 === 'tank' && a5 === 'rebuild' && a6 === 'tank', `.355 data ${a1}/pat ${a2} · .233 win ${a3}/data ${a4} · .20 위태 ${a5}/보통 ${a6}`); }

    // G4 트레이드 보정: 택스 목표 팀은 연봉을 내보내면 +, 받으면 −. 캡 여유 목표는 다년 연봉을 받으면 −. 택스 감수(spend)·우리 구단은 0
    { reset(); const t = AI()[2], R = G.teams[t], k = price(G.year), p = R.slice().sort((a, b) => b.sal - a.sal)[3]; const add = P.TAX * k + 12 * k - payroll(t); R[0].sal += Math.max(0, add);
      const q = G.teams[AI()[9]].slice().sort((a, b) => b.sal - a.sal).find(x => x.years >= 3 && x.sal > 5 * k) || G.teams[AI()[9]][0];
      glFin = () => 'tax'; bust(); const out1 = glTradeAdj(t, [], [p]), in1 = glTradeAdj(t, [q], []);
      glFin = () => 'flex'; bust(); const fl = glTradeAdj(t, [q], []); glFin = () => 'spend'; bust(); const sp = glTradeAdj(t, [q], [p]); glFin = () => 'tax'; bust(); const us = glTradeAdj(u, [q], []);
      const ev = aiTradeEval(t, [], [p], [], []); glFin = F0.glFin; bust();
      ok('G4', out1 > 0 && in1 < 0 && fl < 0 && sp === 0 && us === 0 && Math.abs(ev.goalAdj - out1) < 1e-9, `택스 팀 내보냄 ${out1.toFixed(2)} · 받음 ${in1.toFixed(2)} · 캡 여유 받음 ${fl.toFixed(2)} · 감수 ${sp} · 우리 ${us} · 평가 반영 ${ev.goalAdj.toFixed(2)}`); }

    // G5 재계약: 리빌딩·탱킹은 30세+ 비핵심을 덜, 25세 이하를 더 붙잡고, 우승 쪽은 로테이션을 더 붙잡는다. 끄면 기본값(77.5%/25%)
    { reset(); const tr = AI()[1], tc = AI()[4], vet = { est: 60, age: 31, sal: 3 }, kid = { est: 60, age: 22, sal: 3 }, o = { sal: 2, yrs: 2 };
      planCalc = q => q === tr ? 'rebuild' : q === tc ? 'contend' : F0.planCalc(q); G.aiPl = {}; bust();
      const rv = glKeepP(tr, vet, 70, o), rk = glKeepP(tr, kid, 70, o), cv = glKeepP(tc, Object.assign({}, vet, { est: 99 }), 70, o); AIPL_ON = false; const off = glKeepP(tr, vet, 70, o), offc = glKeepP(tr, vet, 50, o); AIPL_ON = true; planCalc = F0.planCalc;
      ok('G5', rv < .25 && rk > .25 && cv > .775 && off === .25 && offc === .775, `리빌딩 노장 ${rv} · 리빌딩 유망주 ${rk.toFixed(2)} · 우승 핵심 ${cv} · 끔 ${off}/${offc}`); }

    // G6 FA·드래프트: 택스 목표 팀의 FA 한도는 사치세 라인, 탱킹 팀은 28세+와 1년, 드래프트는 탱킹=천장·우승=즉시 전력
    { reset(); const t = AI()[6], k = price(G.year + 1); glFin = () => 'tax'; bust(); const lim = glPayLim(t, G.year + 1); glFin = F0.glFin;
      planCalc = q => q === t ? 'tank' : F0.planCalc(q); G.aiPl = {}; bust(); const yrs = glFaYears(t, { age: 30, years: 3 }), yy = glFaYears(t, { age: 23, years: 3 }), ds = glDraftSit(t), ff = glFaFit(t, { age: 31, est: 70 }); planCalc = F0.planCalc;
      planCalc = q => q === t ? 'contend' : F0.planCalc(q); G.aiPl = {}; bust(); const dc = glDraftSit(t); planCalc = F0.planCalc;
      ok('G6', Math.abs(lim - P.TAX * k) < 1e-6 && glPayLim(u, G.year + 1) === 1e9 && yrs === 1 && yy === 3 && ds[2] < dc[2] && ds[1] > dc[1] && ff < 0, `한도 ${lim.toFixed(1)} · 탱킹 노장 ${yrs}년·젊은 ${yy}년 · 드래프트 현재 기량 비중 ${ds[2]} < ${dc[2]} · FA 노장 ${ff}`); }

    // G7 방향 전환 뉴스: 사는 쪽 → 파는 쪽으로 두 주 연속 판정이 나오면 셀러 전환 보도 한 건(계획 이름·점수 없음), 같은 쪽 안의 변화는 보도 없음
    { reset(); delete G.aiPl; aiPlanTick(); const t = AI()[3]; G.aiPl[t].st = 'contend'; G.news = []; const n0 = G.news.length;   /* 소식 400건 한도에 걸리면 slice(n0)가 비므로 비우고 센다 */
      planCalc = q => q === t ? 'rebuild' : F0.planCalc(q); G.S.day += 7; aiPlanTick(); G.S.day += 7; aiPlanTick(); const L = G.news.slice(n0).filter(x => x.goal === t);
      planCalc = q => q === t ? 'tank' : F0.planCalc(q); const n1 = G.news.length; G.S.day += 7; aiPlanTick(); G.S.day += 7; aiPlanTick(); const L2 = G.news.slice(n1).filter(x => x.goal === t);
      planCalc = q => q === t ? 'retool' : F0.planCalc(q); const n2 = G.news.length; G.S.day += 7; aiPlanTick(); G.S.day += 7; aiPlanTick(); const L3 = G.news.slice(n2).filter(x => x.goal === t); planCalc = F0.planCalc;
      const txt = L.concat(L2).map(x => x.txt).join(' / ');
      ok('G7', L.length === 1 && /셀러로 돌아섰다/.test(L[0].txt) && L2.length === 1 && /드래프트 순위/.test(L2[0].txt) && L3.length === 0 && !BAD.test(txt), `${txt} · 파는 쪽 안 변화 ${L3.length}건`); }

    // G8 팬이 보는 화면: 리그 「구단 방향」 탭은 우리 구단을 뺀 29팀, 트레이드 화면에 상대 구단 평가 한 줄, 협상 첫마디도 같은 방향. 내부 키·점수는 없다
    { reset(); UI.tab.league = 'front'; const h = pageLeague(), rows = (h.match(/data-a="team"/g) || []).length; UI.tradeTeam = AI()[0]; const tp = pageTrade(), line = glStanceLine(AI()[0]);
      const s = glStance(AI()[0]), plain = h.replace(/<[^>]+>/g, ' ');
      ok('G8', rows === 29 && !h.includes(`data-v="${u}"`) && tp.includes(esc(line)) && /^언론 평가: /.test(line) && line.includes(s.dir) && !BAD.test(plain) && !BAD.test(line) && glStance(u) === null, `${rows}팀 · "${line}"`); }

    // G9 덜기 거래: 택스를 감수하는 우승 쪽 팀은 덜기를 시도하지 않고, 우승권이 아닌 택스 팀은 더 자주·더 깊게 덜어 낸다
    { reset(); const t = AI()[8]; planCalc = q => q === t ? 'contend' : F0.planCalc(q); G.aiPl = {}; glFin = () => 'spend'; bust(); const ms = glDumpMul(t), ds = glDumpDeep(t);
      planCalc = q => q === t ? 'retool' : F0.planCalc(q); G.aiPl = {}; glFin = () => 'tax'; bust(); const mt = glDumpMul(t), dt = glDumpDeep(t); planCalc = F0.planCalc; glFin = F0.glFin; bust();
      ok('G9', ms === 0 && !ds && mt > 1 && dt, `감수 팀 배수 ${ms} · 비우승권 택스 팀 배수 ${mt}, 깊게 ${dt}`); }

    // G10 저장 왕복: 목표는 저장 없이 상태에서 다시 계산되므로 불러온 뒤 같다
    { reset(); const a = AI().map(t => JSON.stringify(aiGoalOf(t))); const pk = await packSave({ slot: 0 }); const ld = await unpackSave(pk.str); G = ld.G; RNG.s = ld.rng; bust(); const b2 = AI().map(t => JSON.stringify(aiGoalOf(t)));
      ok('G10', JSON.stringify(a) === JSON.stringify(b2), '저장·불러오기 뒤 29팀 목표 동일'); }
    return out; });
  for (const [id, c, n] of R) console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await b.close(); process.exit(R.some(r => !r[1]) || errs.length ? 1 : 0);
})();
