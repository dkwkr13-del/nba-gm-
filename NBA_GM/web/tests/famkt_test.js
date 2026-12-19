// FA 시장 테스트 (famkt.js: 며칠에 걸친 제안·결정, 선수 성향, 구단 방향별 가치, 우리 재계약 대상 개방, AI 연장 · wait.js 경쟁·시간 요청)
// 실행: node NBA_GM/web/tests/famkt_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(41, 'real'); startGame(4, 41); G.easy = true; G.dealDelay = false; const u = me(); let n = 0;
    // F1 성향 가중치: 합 1, 리그 평균은 금액이 가장 크다(실제 FA 보도), 30대는 우승·기간 비중이 20대보다 크다
    { const A = allPlayers(), S = {}; let ok1 = true; for (const p of A) { const W = faPref(p); const s = FA_PK.reduce((a, k) => a + W[k], 0); if (Math.abs(s - 1) > 1e-9) ok1 = false; for (const k of FA_PK) S[k] = (S[k] || 0) + W[k] / A.length; }
      const av = (L, k) => L.reduce((a, p) => a + faPref(p)[k], 0) / L.length, old = A.filter(p => p.age >= 31), yg = A.filter(p => p.age <= 25);
      ok('F1', ok1 && FA_PK.every(k => k === 'money' || S.money > S[k]) && av(old, 'win') > av(yg, 'win') && av(old, 'secure') > av(yg, 'secure'), `평균 ${FA_PK.map(k => FA_PK_KO[k] + ' ' + S[k].toFixed(2)).join(' · ')} · 우승 30대 ${av(old, 'win').toFixed(2)} vs 25세 이하 ${av(yg, 'win').toFixed(2)}`); }
    // 오프시즌까지
    while (G.phase !== 'off' && n++ < 1500) { if (G.phase === 'draft' && G.draft && !G.draft.done) { const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === u) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish(); continue; } if (!stepOne()) { if (G.phase === 'po') { poReveal(); continue; } break; } }
    // F2 시장이 열린 채로 오프시즌 시작: AI 로스터가 아직 덜 찼고 FA가 남아 있다(즉시 전부 계약하지 않는다)
    const short0 = Object.keys(G.teams).map(Number).filter(t => t !== u && G.teams[t].length < 14).length, fa0 = G.fa.filter(p => p.est >= 74).length;
    ok('F2', G.phase === 'off' && FA_ON() && G.fam.log.length === 0 && short0 >= 5 && fa0 >= 3, `시장 열림 ${FA_ON()} · 계약 ${G.fam.log.length}건 · 14명 미만 AI 팀 ${short0} · 74+ FA ${fa0}명`);
    const base = JSON.stringify(G), rs0 = RNG.s, reset = () => { G = JSON.parse(base); RNG.s = rs0; };
    // F3 성향: 우승을 중시하는 베테랑은 금액이 조금 낮아도 강팀을 고르고, 금액을 중시하는 선수는 큰 금액을 고른다
    { const ts = Object.keys(G.teams).map(Number).filter(t => t !== u).sort((a, c) => ratingEst(c) - ratingEst(a)), good = ts[0], bad = ts[ts.length - 1];
      const L = G.fa.filter(p => p.est >= 70), byW = L.slice().sort((a, c) => faPref(c).win - faPref(a).win)[0], byM = (L.some(p => faPref(p).money >= .6) ? L : G.fa).slice().sort((a, c) => faPref(c).money - faPref(a).money)[0];   // 74+ FA 중 금액을 확실히 중시(0.6+)하는 선수가 없는 해는 FA 전체에서
      const pick = p => { const A = { t: good, sal: p.sal * .93, yrs: 2 }, B = { t: bad, sal: p.sal * 1.0, yrs: 2 }; return faUtil(p, A).u > faUtil(p, B).u ? 'good' : 'bad'; };
      ok('F3', pick(byW) === 'good' && pick(byM) === 'bad', `우승 중시 ${byW.name}(${faPref(byW).win.toFixed(2)}): ${pick(byW) === 'good' ? '강팀 93%' : '약팀 100%'} · 금액 중시 ${byM.name}(${faPref(byM).money.toFixed(2)}): ${pick(byM) === 'good' ? '강팀 93%' : '약팀 100%'}`); }
    // F4 구단 방향별 가치: 우승 도전 팀은 준비된 베테랑에, 리빌딩 팀은 젊은 선수에 더 낸다
    { const ts = Object.keys(G.teams).map(Number).filter(t => t !== u), con = ts.find(t => ['contend', 'winnow'].includes(aiGoalOf(t).dir)), reb = ts.find(t => ['rebuild', 'tank'].includes(aiGoalOf(t).dir));
      const vet = G.fa.concat(allPlayers()).find(p => p.age >= 30 && p.est >= 75), kid = G.fa.concat(allPlayers()).find(p => p.age <= 23 && p.est >= 68);
      ok('F4', con != null && reb != null && faTeamVal(con, vet) > faTeamVal(reb, vet) && faTeamVal(reb, kid) > faTeamVal(con, kid), `베테랑 ${vet.name}: 우승 도전 ${faTeamVal(con, vet).toFixed(2)} / 리빌딩 ${faTeamVal(reb, vet).toFixed(2)} · 젊은 ${kid.name}: 우승 도전 ${faTeamVal(con, kid).toFixed(2)} / 리빌딩 ${faTeamVal(reb, kid).toFixed(2)}`); }
    // F5 며칠에 걸쳐: 첫날 다 끝나지 않고, 프리시즌 시작에 시장이 닫히며 AI 로스터가 14명 이상
    { reset(); const by = []; let g = 0; while (G.phase === 'off' && g++ < 20) { const c0 = G.fam.log.length; stepOne(); by.push(G.fam.log.length - c0); }
      const closed = G.phase === 'pre' && !G.fam.open; g = 0; while (G.phase !== 'reg' && g++ < 40) stepOne(); const ros = Object.keys(G.teams).map(Number).filter(t => t !== u).map(t => G.teams[t].length);
      ok('F5', closed && by.filter((x, i) => i < 5 && x > 0).length >= 3 && Math.min(...ros) >= 14 && G.fam.log.length >= 25, `날짜별 계약 ${by.join('·')} · 전체 ${G.fam.log.length}건 · 개막 AI 로스터 최소 ${Math.min(...ros)}명`); }
    // F6 우리 재계약 대상도 다른 구단이 데려갈 수 있다(우리 제안 없이 두면)
    { let lost = 0, tot = 0; for (let s = 0; s < 3; s++) { reset(); for (const p of G.teams[u].filter(q => !q.rookie && q.est >= 70).slice(0, 4)) { G.teams[u].splice(G.teams[u].indexOf(p), 1); p.team = null; p.faFrom = u; p.sal = marketEst(p, G.year).sal; p.years = 3; p.rkExp = null; p.rfa = null; G.pending.push(p); }
        const ids = G.pending.filter(p => !p.rfa && !p.rkExp).map(p => p.id); tot += ids.length; G.fam.y = G.year; for (let d = 1; d <= 5; d++) { G.t = d; G.fam.d = d - 1; G.fam.seen = {}; faTick(); } lost += ids.filter(id => { const p = findPlayer(id); return p && p.team != null && p.team !== u; }).length; }
      ok('F6', lost >= 1 && G.inbox.some(m => /재계약 대상/.test(m.title)), `우리 재계약 대상 ${tot}명 중 ${lost}명이 시장 5일 안에 다른 구단과 계약 · 비서 알림 ${G.inbox.filter(m => /재계약 대상/.test(m.title)).length}건`); }
    // F7 우리 제안 vs 다른 구단: 더 나은 AI 제안이 있으면 우리 제안 답신일에 그쪽과 계약하고 이유를 말한다
    { reset(); G.dealDelay = true; G.pending = []; while (G.teams[u].length > 13) G.teams[u].pop(); const lim = Math.max(excFree(u).nt, P.CAP * price(G.year) - payroll(u)) * .95; const p = G.fa.filter(q => q.est >= 68 && !q.slHold && !q.buyout && q.sal > minPay(q, G.year) * 1.5 && q.sal <= lim && !(typeof isUdfa === 'function' && isUdfa(q))).sort((a, c) => faPref(c).money - faPref(a).money)[0], A = Object.keys(G.teams).map(Number).find(t => { if (t === u || G.teams[t].length >= 15) return false; const s0 = p.sal; p.sal = s0 * 1.15; const h = aiFaHow(t, p, payroll(t), G.year); p.sal = s0; return h.cap >= s0 * 1.15; });
      faOffs(p.id).push({ t: A, sal: p.sal * 1.15, yrs: 3, how: 'room', d: 1 }); G.fam.d = 4; p.faDue = 99; const r = faOffer(p.id, 'fa', negTerms(p.sal * .9, 2)); const o = waitFor(p.id) || { st: r.msg }; if (o.due != null) { G.clock = o.due; waitTick(); }
      const m = G.inbox.filter(x => x.type === 'fa_reply').slice(-1)[0];
      ok('F7', r.ok && o.st === 'lost' && p.team === A && m && /제안을 택했습니다/.test(m.body), `${p.name}: 우리 90%×2년 vs ${ABBR[A]} 115%×3년 → ${o.st} · ${m ? m.body.split('\n')[0] : ''}`); }
    // F8 스타는 시장을 지켜본다: 우리 제안만 있고 시장 초반이면 하루이틀 시간을 달라고 할 수 있다(한 번)
    { let asked = 0, tried = 0; for (const p0 of G.fa.filter(q => q.est >= 72 && !q.slHold && !q.buyout).slice(0, 20)) { reset(); G.dealDelay = true; G.fam.d = 1; while (G.teams[u].length > 13) G.teams[u].pop(); const p = G.fa.find(q => q.id === p0.id); G.fam.off[p.id] = []; p.faDue = 99; const lim = Math.max(excFree(u).nt, P.CAP * price(G.year) - payroll(u)); if (!(p.sal > 0) || p.sal * 1.05 > lim) continue;
        const r = faOffer(p.id, 'fa', negTerms(p.sal * 1.05, 2)); if (!r.ok) continue; tried++; const o = waitFor(p.id), d0 = o.due; G.clock = d0; waitTick(); if (o.st === 'open' && o.ask === 1 && o.due > d0) { asked++; G.clock = o.due; waitTick(); if (o.st === 'open') asked = -99; } }
      ok('F8', tried >= 3 && asked >= 1, `72+ FA ${tried}명에게 우리만 제안 → ${asked}명이 시간 요청(두 번째 답신일엔 결정)`); }
    // F9 AI 연장: 시장을 닫을 때 계획하고 프리시즌에 발표(루키 연장 포함)
    { reset(); let g = 0; while (G.phase !== 'reg' && g++ < 60) stepOne(); const ext = G.news.filter(x => /^연장 계약/.test(x.txt)), rk = ext.filter(x => /루키 연장/.test(x.txt)).length;
      const withExt = allPlayers().filter(p => p.ext && p.team !== u).length;
      ok('F9', rk >= 4 && ext.length - rk >= 6 && withExt >= ext.length * .9, `연장 발표 ${ext.length}건(루키 ${rk}·베테랑 ${ext.length - rk}) · 연장 보유 AI 선수 ${withExt}명`); }
    // F10 성향이 재계약 요구에 반영: 정을 중시하는 선수는 재계약 요구가 FA 요구보다 낮다
    { reset(); const L = G.teams[u].filter(p => !p.rookie).sort((a, c) => faPref(c).loyal - faPref(a).loyal), p = L[0], q = L[L.length - 1], T = negTerms(p.sal, 2), Tq = negTerms(q.sal, 2);
      const r1 = negNeed(p, 'resign', T) / negNeed(p, 'fa', T), r2 = negNeed(q, 'resign', Tq) / negNeed(q, 'fa', Tq);
      ok('F10', r1 < 1 && r1 < r2, `정 중시 ${p.name}(${faPref(p).loyal.toFixed(2)}) 재계약/FA ${r1.toFixed(3)} · 정 덜 중시 ${q.name}(${faPref(q).loyal.toFixed(2)}) ${r2.toFixed(3)}`); }
    // F11 화면: 선수 카드 계약 성향(등급 범위), 시장 현황 카드
    { reset(); const p = G.teams[u][0], h = faPrefCard(p), q = G.fa[0], h2 = faPrefCard(q), c = faMktCard();
      ok('F11', /계약 성향/.test(h) && /금액/.test(h) && !/\d\.\d\d/.test(h) && /~/.test(h2) && /FA 시장 \d+일째/.test(c), `우리 선수 카드 ${h.length}자 · FA 카드 범위 ${(h2.match(/<b[^>]*>([^<]*~[^<]*)<\/b>/) || [])[1] || '-'} · 시장 카드 ${c.length}자`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} passed${errs.length ? ' · page errors: ' + errs.join(' | ') : ''}`); await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
