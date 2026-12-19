// AI 구단 계획·선수 평가 고도화(aiplan.js) 테스트
// 실행: node NBA_GM/web/tests/aiplan_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0;
    while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 24) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; UI.modal = null; AIPL_ON = true; }, u = me();
    const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
    const AI = () => Object.keys(G.teams).map(Number).filter(t => t !== u), setPl = (t, st) => { G.aiPl = G.aiPl || {}; G.aiPl[t] = { st, nx: null, y: G.year, ph: G.phase, wk: Math.floor(G.S.day / 7), d: G.S.day }; };
    const all = () => { const L = []; for (const t in G.teams) for (const p of G.teams[t]) L.push([+t, p]); return L; };
    // L0 구단 계획: 결정적(난수 미사용)이고 공개 기조와 맞물린 범위 안에서만 나온다(우승 쪽→contend/winnow, 리빌딩 쪽→rebuild/tank, 중위권→retool/tween)
    { reset(); const rs = RNG.s, d1 = [...Array(30).keys()].map(t => aiPlan(t)), d2 = [...Array(30).keys()].map(t => aiPlan(t)); const cnt = {}; d1.forEach(s => { cnt[s] = (cnt[s] || 0) + 1; });
      const okTier = [...Array(30).keys()].every(t => { const tm = teamMode(t), st = planCalc(t); return tm === 'contend' ? ['contend', 'winnow'].includes(st) : tm === 'rebuild' ? ['rebuild', 'tank'].includes(st) : ['retool', 'tween'].includes(st); });
      ok('L0', RNG.s === rs && JSON.stringify(d1) === JSON.stringify(d2) && okTier && Object.keys(cnt).length >= 4, `분포 ${JSON.stringify(cnt)}, 공개 기조와 범위 일치 ${okTier}, RNG 불변`); }
    // L1 관성: 다른 판정은 두 번 연속 나와야 바뀌고, 국면(연도·단계)이 바뀌면 즉시 바뀐다. 한 시즌 동안 한 팀이 계획을 바꾸는 횟수는 적다
    { reset(); delete G.aiPl; aiPlanTick(); const t = 3, st0 = G.aiPl[t].st; const other = ['contend', 'winnow', 'retool', 'tween', 'rebuild', 'tank'].find(x => x !== st0), orig = planCalc;
      planCalc = () => other; G.S.day += 7; aiPlanTick(); const after1 = G.aiPl[t].st, nx1 = G.aiPl[t].nx; G.S.day += 7; aiPlanTick(); const after2 = G.aiPl[t].st; planCalc = orig;
      const ph0 = G.phase; G.phase = 'po'; planCalc = () => st0; aiPlanTick(); planCalc = orig; const imm = G.aiPl[t].st === st0 && G.aiPl[t].ph === 'po'; G.phase = ph0;
      reset(); let ch = 0, teams = 0; delete G.aiPl; aiPlanTick(); const prev = {}; for (let t2 = 0; t2 < 30; t2++) prev[t2] = G.aiPl[t2].st; G.easy = true; let k = 0; while (G.S.day < 78 && k++ < 200) { stepOne(); for (let t2 = 0; t2 < 30; t2++) { if (G.aiPl[t2].st !== prev[t2]) { ch++; prev[t2] = G.aiPl[t2].st; } } } G.easy = false;
      ok('L1', after1 === st0 && nx1 === other && after2 === other && imm && ch / 30 <= 2.2, `1회 다른 판정 유지(${after1 === st0}), 2회 연속 전환(${after2 === other}), 국면 전환 즉시(${imm}), 팀당 평균 변경 ${(ch / 30).toFixed(2)}회/시즌 중반`); }
    // L2 성장: 구단별 관측 천장이 높을수록 같은 선수가 높게 평가된다. 일률 공식과 평균이 같아(±30%) 시장 전체 수준은 유지, 스카우팅 등급이 낮은 구단일수록 관측 오차가 크다
    { reset(); const t = AI()[2], X = G.teams[AI()[9]].filter(p => p.age <= 22).sort((a, b) => a.age - b.age)[0] || G.teams[AI()[9]][0]; X.est = 66; const lo = (() => { X.tc = 70; return aiVal(t, X); })(), hi = (() => { X.tc = 84; return aiVal(t, X); })();
      const ys = all().filter(([, p]) => p.age >= 19 && p.age <= 23), mNew = mean(ys.map(([tt, p]) => plGrowth(tt, p, p.est))), mOld = mean(ys.map(([, p]) => (24 - p.age) * 1.2));
      const byTier = { H: [], M: [], L: [] }; all().filter(([, p]) => p.age <= 25).forEach(([tt, p]) => byTier[teamScoutTier(tt)].push(aiView(tt, p).ceil - p.tc)); const sH = sd(byTier.H), sL = sd(byTier.L);
      ok('L2', hi > lo + 3 && Math.abs(mNew / mOld - 1) < .3 && sL > sH, `천장 70→84: ${lo.toFixed(1)}→${hi.toFixed(1)}, 성장 항 평균 ${mNew.toFixed(2)} vs 기존 ${mOld.toFixed(2)}, 관측 오차 편차 등급 H ${sH.toFixed(2)} < L ${sL.toFixed(2)}`); }
    // L3 N19 정보 접근: 실제 OVR·정점·숨은 avail 을 바꿔도 AI 평가는 불변, 공개 추정(est)을 바꾸면 변한다
    { reset(); const t = AI()[4], pl = G.teams[t].find(p => p.age <= 24) || G.teams[t][0], v0 = aiVal(t, pl); pl.ovr += 10; pl.peak += 10; pl.avail = .2; const v1 = aiVal(t, pl); pl.est += 6; const v2 = aiVal(t, pl);
      ok('L3', Math.abs(v0 - v1) < 1e-9 && v2 > v1, `${v0.toFixed(2)} → 실제 값 변경 ${v1.toFixed(2)} → 추정 변경 ${v2.toFixed(2)}`); }
    // L4 출전 가능성: 공개된 부상 이력이 쌓이면 가치가 내려가고, 이력 없는 선수는 숨은 avail 과 무관(이전엔 avail 을 읽었다)
    { reset(); const t = AI()[5], pl = G.teams[t].slice().sort((a, b) => aiVal(t, b) - aiVal(t, a))[3], v0 = aiVal(t, pl);   /* 가치가 양수인 선수(계약이 가치보다 큰 선수는 할인할 몫이 없다) */ pl.injH = [{ y: G.year, d: 10, k: '무릎', g: 40, re: false }, { y: G.year - 1, d: 30, k: '발목', g: 30, re: false }]; const v1 = aiVal(t, pl); pl.injH = [];
      AIPL_ON = false; const o0 = aiVal(t, pl); pl.avail = .4; const o1 = aiVal(t, pl); AIPL_ON = true;
      ok('L4', v1 < v0 && v1 > v0 * .6 && plAvail({ injH: [] }) === 1 && o1 < o0, `부상 이력 70경기: ${v0.toFixed(2)}→${v1.toFixed(2)} (하락 ${((1 - v1 / v0) * 100).toFixed(0)}%), (이전 평가는 숨은 avail 을 읽음 ${o0.toFixed(2)}→${o1.toFixed(2)})`); }
    // L5 현재 부상 할인: 장기 부상일수록·우승 쪽일수록 크게 깎인다. 단기 부상은 무시
    { reset(); const t = AI()[6], pl = G.teams[t].slice().sort((a, b) => aiVal(t, b) - aiVal(t, a))[2]; const val = st => { setPl(t, st); return aiVal(t, pl); }; const base = { c: val('contend'), r: val('rebuild') }; G.S.inj[pl.id] = { g: 5, txt: '단기', g0: 5 }; const sh = val('contend'); G.S.inj[pl.id] = { g: 50, txt: '장기', g0: 50 }; const lg = { c: val('contend'), r: val('rebuild') }; delete G.S.inj[pl.id];
      const dc = base.c - lg.c, dr = base.r - lg.r; ok('L5', sh === base.c && lg.c < base.c && lg.r < base.r && dc > dr && plW(t, 'contend').rk > plW(t, 'rebuild').rk, `장기 부상(50경기) 할인액 우승 쪽 ${dc.toFixed(1)} > 리빌딩 ${dr.toFixed(1)}, 단기(5경기) 무시 ${sh === base.c}`); }
    // L6 계획별 선호: 탱킹은 젊은 선수·지명권을, 윈나우는 베테랑을 더 높게 본다. 지명권 배율 탱킹>리빌딩>재정비>우승 도전>윈나우
    { reset(); const t = AI()[7], Y = all().find(([tt, p]) => tt !== t && tt !== u && p.age <= 22 && p.est >= 64)[1], V = all().find(([tt, p]) => tt !== t && tt !== u && p.age >= 30 && p.est >= 76)[1];
      const vv = (p, st) => { setPl(t, st); return aiVal(t, p); }, k = G.picks.find(x => x.own === AI()[10] && x.rd === 1), pm = st => { setPl(t, st); return aiPickVal(t, k); };
      const pick = ['tank', 'rebuild', 'retool', 'contend', 'winnow'].map(pm);
      ok('L6', vv(Y, 'tank') > vv(Y, 'contend') && vv(Y, 'rebuild') > vv(Y, 'retool') && vv(V, 'winnow') > vv(V, 'tank') && vv(V, 'contend') > vv(V, 'rebuild') && pick.every((x, i) => !i || x < pick[i - 1]), `젊은 선수 탱킹 ${vv(Y, 'tank').toFixed(1)} > 우승 ${vv(Y, 'contend').toFixed(1)}, 베테랑 윈나우 ${vv(V, 'winnow').toFixed(1)} > 탱킹 ${vv(V, 'tank').toFixed(1)}, 지명권 ${pick.map(x => x.toFixed(1)).join(' > ')}`); }
    // L7 핵심 선수: 리빌딩·탱킹 팀은 자체 관측 천장이 높은 젊은 선수를 핵심으로 보고, 우승 쪽은 아니다. 옛 명시 기조('rebuild' 등)도 그대로 해석된다
    { reset(); const t = AI()[8], X = G.teams[t].filter(p => !G.teams[t].slice().sort((a, b) => b.est - a.est).slice(0, 2).includes(p))[0]; X.age = 21; X.est = 68; X.tc = 92; const r = (() => { setPl(t, 'tank'); return isCore(t, X); })(), c = (() => { setPl(t, 'contend'); return isCore(t, X); })();
      const leg = ['contend', 'rebuild', 'middle'].every(m => typeof aiVal(t, X, m) === 'number' && isFinite(aiVal(t, X, m)));
      ok('L7', r && !c && leg, `탱킹 핵심 ${r}, 우승 도전 핵심 ${c}, 옛 기조 이름 해석 ${leg}`); }
    // L8 시장: 우승 쪽(contend·winnow)은 판매자 후보가 되지 않고, 리빌딩·탱킹은 26세 이상 주력을 내놓는다
    { reset(); let t = null; for (const tt of AI()) { setPl(tt, 'tank'); if (sellCands(tt).length) { t = tt; break; } } let a = [], c = [], w = [];
      if (t != null) { setPl(t, 'tank'); a = sellCands(t); setPl(t, 'contend'); c = sellCands(t); setPl(t, 'winnow'); w = sellCands(t); }
      ok('L8', t != null && a.length > 0 && c.length === 0 && w.length === 0 && plSells(t) === false, `탱킹 판매 후보 ${a.length}명, 우승 도전 ${c.length}명, 윈나우 ${w.length}명`); }
    // L9 말로 드러나는 곳은 협상 첫 발언 한 줄뿐 — 계획 이름·가중치·점수는 나오지 않는다
    { reset(); const t = AI()[1], mine = G.teams[u][3], give = G.teams[t][3]; ensureTalk(); const line = st => { setPl(t, st); const c = newTradeConv(t, [mine.id], [give.id], null, false), tx = c.turns[0].txt; c.st = 'closed'; return tx; };
      const lt = line('tank'), lw = line('winnow'), lc = line('contend'), lw2 = line('tween'); const all2 = [lt, lw, lc, lw2].join(' ');
      ok('L9', /육성과 지명권/.test(lt) && /지명권은 이미 꽤 썼습니다/.test(lw) && /방향은 아직 정하지 못했습니다/.test(lw2) && !/육성과 지명권|지명권은 이미|아직 정하지/.test(lc) && !/winnow|tank|tween|retool|aiPl|가중|plW|점수/.test(all2), `탱킹 “${lt.slice(-26)}” · 우승 도전: 추가 문장 없음`); }
    // L10 난수 미사용·읽기 전용: 평가·계획 조회는 RNG 와 상태를 바꾸지 않는다
    { reset(); const rs = RNG.s, s0 = JSON.stringify(G, (k, v) => k === 'people' ? undefined : v); for (const t of AI().slice(0, 10)) { aiPlan(t); plW(t); for (const p of G.teams[t].slice(0, 6)) aiVal(t, p); aiPickVal(t, G.picks[0]); isCore(t, G.teams[t][0]); sellCands(t); }
      ok('L10', RNG.s === rs && JSON.stringify(G, (k, v) => k === 'people' ? undefined : v) === s0, 'RNG 불변·상태 불변'); }
    // L11 저장 왕복·옛 세이브: 계획 상태(G.aiPl)가 저장되고 불러온 뒤 같은 값이 나온다. 없는 세이브도 오류 없이 계산한다
    { reset(); aiPlanTick(); const before = JSON.stringify(G.aiPl), v0 = aiVal(AI()[3], G.teams[AI()[7]][2]); const pk = await packSave({ slot: 0 }); const ld = await unpackSave(pk.str); G = ld.G; RNG.s = ld.rng; const same = JSON.stringify(G.aiPl) === before && Math.abs(aiVal(AI()[3], G.teams[AI()[7]][2]) - v0) < 1e-9;
      reset(); delete G.aiPl; const s = [...Array(30).keys()].map(t => aiPlan(t)), v1 = aiVal(AI()[3], G.teams[AI()[7]][2]); ok('L11', same && s.every(x => PL_W[x] || x === 'tween') && isFinite(v1), `저장 왕복 동일 ${same}, 옛 세이브(계획 없음) 계산 ${s.length}팀 정상`); }
    // L12 되돌리기 스위치: AIPL_ON=false 는 이전 평가(일률 성장 공식·3종 기조·숨은 avail)와 정확히 같다
    { reset(); AIPL_ON = false; let okAll = true, cnt = 0; for (const t of AI().slice(0, 12)) for (const p of G.teams[t].slice(0, 8)) { const m = teamMode(t), est = p.est, base = tradeValue(Object.assign({}, p, { ovr: est, peak: est + Math.max(0, 24 - p.age) * 1.2, _vp: valPremTeam(t, p) }), G.year); let v = base;
        if (m === 'rebuild') { if (p.age <= 24) v += Math.max(0, base) * .25 + 2; if (p.age >= 30) v -= Math.max(0, base) * .4; } else if (m === 'contend') { if (est >= 74 && p.age >= 26) v += Math.max(0, base) * .2 + 1.5; if (p.age <= 22 && est < 70) v -= 1.5; }
        cnt++; if (Math.abs(aiVal(t, p) - v) > 1e-9) okAll = false; } const pk = aiPickVal(AI()[0], G.picks[0]); AIPL_ON = true; ok('L12', okAll && cnt > 80 && isFinite(pk), `${cnt}명 이전 평가와 일치`); }
    // L13 오프시즌 통합: 켠 채 두 번 돌리면 결과가 같다(결정적). 켜고 끄면 거래가 달라지되 시즌당 거래 수는 현실적 범위, 리그 전력 편차는 거의 불변
    { const run = on => { reset(); AIPL_ON = on; const L0 = (G.tradeLog || []).length; G.easy = true; let k = 0; while (G.phase !== 'off' && k++ < 6000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } stepOne(); } G.easy = false;
        const m = {}; for (const t in G.teams) for (const p of G.teams[t]) m[p.id] = +t; const L = Object.keys(G.teams).map(t => mean(G.teams[t].map(p => p.est).sort((a, b) => b - a).slice(0, 8))); AIPL_ON = true; return { m, n: (G.tradeLog || []).length - L0, sd: sd(L), ph: G.phase }; };
      const a = run(true), b2 = run(true), c = run(false); const same = JSON.stringify(a.m) === JSON.stringify(b2.m);
      ok('L13', a.ph === 'off' && same && a.n >= 3 && a.n <= 45 && Math.abs(a.sd - c.sd) < .8, `끝 단계 ${a.ph}, 재실행 동일 ${same}, 거래 ${a.n}건(끔 ${c.n}건), 팀 전력 편차 ${a.sd.toFixed(2)} vs ${c.sd.toFixed(2)}`); }
    return out; });
  for (const [id, c, n] of R) console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await b.close(); process.exit(R.some(r => !r[1]) || errs.length ? 1 : 0);
})();
