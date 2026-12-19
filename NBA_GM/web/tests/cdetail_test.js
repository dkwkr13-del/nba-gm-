// 계약 세부 테스트(cdetail.js): 연장 조건(인상·옵션·키커) · 트레이드 키커(실제 자료·매칭·지급) · 웨이버 클레임(우선순위·자격·데드캡) + 여러 시즌 실제 수준 측정
// 실행: node NBA_GM/web/tests/cdetail_test.js [시즌 수=4]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEASONS = +(process.argv[2] || 4);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), near = (a, b2, e = 1e-6) => Math.abs(a - b2) < e;
    const runTo = (ph, lim = 600) => { let n = 0; while (G.phase !== ph && n++ < lim) stepOne(); };
    const fresh = (team = 4) => { previewLeague(7, 'real'); startGame(team, 7); G.easy = false; return me(); };
    const byName = n => { for (const t in G.teams) { const p = G.teams[t].find(q => q.name === n); if (p) return p; } return null; };
    // K1 실제 키커 자료: 시작 리그에 실제 선수 키커가 붙고, 맥스 선수는 무효
    let t = fresh(); { const br = byName('Jalen Brunson'), jk = byName('Nikola Jokić'), lb = byName('LeBron James'), a = kickActive();
      ok('K1', br && br.kick && br.kick.pct === 15 && jk && jk.kick && kickCalc(jk) && kickCalc(jk).void && lb && !lb.kick && a.n >= 18 && a.n <= 30, `Brunson ${br && br.kick && br.kick.pct}% · Jokić 맥스 무효 ${!!(jk && kickCalc(jk) && kickCalc(jk).void)} · 활성 ${a.n}명 / 맥스로 무효 ${a.v}명`); }
    // K2 트레이드 키커: 매칭에선 받는 쪽만 가산, 체결 시 남은 비옵션 연도에 나눠 더하고 보내는 팀이 지급
    { runTo('reg'); G.S.day = 20; const p = byName('Derrick White') || byName('Jalen Brunson'), from = p.team, to = (from + 3) % 30; const s0 = p.sal, c = kickCalc(p), f = seasonFrac(20);
      const n = Math.round(p.years), base = kickBase(p), rem = [...Array(n).keys()].filter(i => !(p.opt || []).some(o => o[0] === G.year + i)).reduce((a, i) => a + base(i) * (i === 0 ? f : 1), 0);
      const inS = tradeInSal(p), outS = tradeSal(p);
      moveAsset(p, from, to); const okSched = p.sched && near(p.sal, s0 + c.add[0], 1e-6);
      ok('K2', c && near(c.bonus, Math.min(rem * p.kick.pct / 100, c.add.reduce((a, x) => a + x, 0)), 1e-6) && near(inS, s0 + c.add[0], 1e-6) && near(outS, s0) && okSched && p.kick.paid,
        `${p.name} ${p.kick.pct}%: 남은 연봉 ${fmt(rem)} → 보너스 ${fmt(c.bonus)}, 올해 캡 ${fmt(s0)} → ${fmt(p.sal)}, 받는 팀 매칭 ${fmt(inS)} / 보내는 팀 ${fmt(outS)}`);
      const s1 = p.sal; moveAsset(p, to, from); ok('K3', near(p.sal, s1), `한 계약에 한 번만: 두 번째 트레이드 뒤 연봉 ${fmt(p.sal)} 그대로`); }
    // K4 맥스 상한: 맥스 선수의 키커는 연봉을 맥스 위로 올리지 않는다
    { const p = byName('Nikola Jokić'), s0 = p.sal; moveAsset(p, p.team, (p.team + 1) % 30); ok('K4', near(p.sal, s0) && p.kick.paid && p.kick.amt === 0, `Jokić ${fmt(s0)} → ${fmt(p.sal)}`); }
    // E1 연장 조건: +8%·선수 옵션·키커 15% → 선수가 첫해 연봉을 덜 요구, 발효 때 연봉표·옵션·키커
    { const m1 = extNeedMul(4, 8, 'PO', 15), m2 = extNeedMul(4, 5, '', 0), m3 = extNeedMul(4, 0, 'TO', 0);
      ok('E1', m1 < m2 && m2 === 1 && m3 > 1.1 && extTermsErr(3, 9, '', 0) && extTermsErr(1, 5, 'PO', 0) && !extTermsErr(3, -8, 'TO', 10), `요구 배율 +8%·PO·키커15 ${m1.toFixed(3)} / 기본 ${m2} / 0%·TO ${m3.toFixed(3)}`);
      const p = G.teams[me()].slice().sort((a, b2) => b2.est - a.est).find(q => q.years >= 1 && !q.rookie); p.years = 1; p.ext = { sal: 20, years: 4, rs: 8, opt: 'PO', kk: 15 };
      const Y = G.year; extActivate(p, Y);
      ok('E2', p.sched.length === 4 && near(p.sched[3], 20 * Math.pow(1.08, 3)) && p.opt[0][0] === Y + 4 && p.opt[0][1] === 'PO' && p.kick && p.kick.pct === 15 && p.kick.end === Y + 4, `연봉표 ${p.sched.map(x => x.toFixed(1)).join('/')} · 옵션 ${p.opt[0]} · 키커 끝 ${p.kick.end}`); }
    // E3 협상 대화: 조건이 담긴 제시 → 확정 → p.ext에 조건
    { const p = G.teams[me()].find(q => !q.rookie && q.est >= 70 && !q.ext && marketEst(q, G.year + 1).sal * 1.3 < extCap(q).sal) || G.teams[me()][0];   /* 베테랑 연장 한도(현재 연봉·리그 평균의 140%) 안에서 넉넉히 받아들일 선수 */ p.years = 1; p.ext = null; p.flag = p.flag.filter(f => f !== 'ext_later'); const c = newConv('ext', p, null);
      const o = marketOffer(p, G.year + 1, 0); talkAct(c.id, { k: 'offer', sal: Math.floor(Math.min(maxFor(p, G.year + 1), extCap(p).sal, o.sal * 1.6) * 10) / 10   /* 한도 금액을 반올림하면 한도를 넘을 수 있어 내림(2026-12-19) */, yrs: 3, rs: 8, op: 'PO', kk: 10 }); const st = c.st; if (st === 'tentative') talkAct(c.id, { k: 'confirm' });
      ok('E3', st === 'tentative' && p.ext && p.ext.rs === 8 && p.ext.opt === 'PO' && p.ext.kk === 10, `대화 상태 ${st} · 연장 ${p.ext ? extDesc(p.ext) : '없음'}`);
      const c2 = newConv('ext', G.teams[me()].find(q => q !== p && !q.ext) || p, null), r2 = talkAct(c2.id, { k: 'offer', sal: 10, yrs: 1, rs: 5, op: 'TO', kk: 0 }); ok('E4', !r2.ok, '1년 연장에 옵션은 거절'); }
    // W1 웨이버: 정규시즌 AI 방출 → FA가 아니라 웨이버 명단, 2번 진행 뒤 정리. 클레임되면 방출 팀 데드캡이 사라지고 30일 트레이드 금지
    { const tA = (me() + 5) % 30, R = G.teams[tA], p = R.slice().sort((a, b2) => b2.est - a.est)[3]; const snap = { sal: p.sal, years: p.years }, d0 = deadList(tA).length;
      cutPlayer(tA, p, { kind: 'cut' }); const onW = G.wv.some(w => w.p === p) && !G.fa.includes(p) && findPlayer(p.id) === p;
      for (let i = 0; i < 30; i++) if (G.teams[i].length >= 15 && i !== tA) { const lo = G.teams[i].slice().sort((a, b2) => a.est - b2.est)[0]; G.teams[i].splice(G.teams[i].indexOf(lo), 1); G.fa.push(lo); lo.team = null; break; }
      const ord = wvOrder(), elig = ord.filter(x => x !== tA && wvCanClaim(x, p, snap)); stepOne(); stepOne();
      const gone = !G.wv.some(w => w.p === p), claimed = p.team != null;
      ok('W1', onW && gone && (claimed ? p.team !== tA && near(p.sal, snap.sal) && deadList(tA).length === d0 && wvTradeBlock(p) && ord.indexOf(p.team) <= ord.indexOf(elig[elig.length - 1]) : G.fa.includes(p)),
        `${p.name}(${fmt(snap.sal)}×${snap.years}) 웨이버 → ${claimed ? ABBR[p.team] + ' 클레임(트레이드 금지 ' + wvTradeBlock(p) + ')' : 'FA'} · 자격 팀 ${elig.length}`); }
    // W2 우선순위와 우리 클레임: 우리가 자격이 있고 신청하면, 우리보다 앞선 AI가 원하지 않는 한 우리가 데려온다
    { const u = me(), tA = (u + 7) % 30, p = G.teams[tA].slice().sort((a, b2) => b2.est - a.est)[5]; while (G.teams[u].length >= 15) { const lo = G.teams[u].slice().sort((a, b2) => a.est - b2.est)[0]; G.teams[u].splice(G.teams[u].indexOf(lo), 1); lo.team = null; G.fa.push(lo); }
      const sal = p.sal; cutPlayer(tA, p, { kind: 'cut' }); const w = G.wv.find(x => x.p === p), can = wvCanClaim(u, p, w.snap); w.uc = true; const ord = wvOrder(), ahead = ord.slice(0, ord.indexOf(u)).filter(x => x !== tA && wvCanClaim(x, p, w.snap) && wvAiWants(x, p, w.snap, w.c0));
      // 우선순위는 결정 순간의 성적으로 매긴다(그 사이 경기·로스터가 바뀔 수 있음) → 결정 직전에 기대 팀을 다시 계산
      let exp = null; const wvR0 = wvResolve; wvResolve = function (x) { if (x === w) { const o2 = wvOrder(), a2 = o2.slice(0, o2.indexOf(u)).filter(y => y !== tA && wvCanClaim(y, p, w.snap) && wvAiWants(y, p, w.snap, w.c0)); exp = { a: a2, can: wvCanClaim(u, p, w.snap) }; } return wvR0(x); };
      stepOne(); stepOne(); wvResolve = wvR0; const e2 = exp || { a: ahead, can };
      ok('W2', !e2.can || (e2.a.length ? p.team === e2.a[0] : p.team === u && near(p.sal, sal)), `자격 ${can} · 앞선 AI 희망 ${ahead.map(x => ABBR[x]).join(',') || '없음'} (결정 때 ${e2.a.map(x => ABBR[x]).join(',') || '없음'}) → ${p.team != null ? ABBR[p.team] : 'FA'}`); }
    // W3 바이아웃·10일 계약 종료는 웨이버를 거치지 않는다
    { const tA = (me() + 9) % 30, p = G.teams[tA].slice().sort((a, b2) => a.est - b2.est)[2]; cutPlayer(tA, p, { plan: waivePlan(p, 'buyout', .8), buyout: true }); ok('W3', G.fa.includes(p) && !G.wv.some(w => w.p === p), '바이아웃 → 바로 FA'); }
    { const E = validateSave(G, RNG.s); ok('S1', !E.length, E.slice(0, 2).join(' / ') || '저장 구조 정상'); }
    return out;
  });
  // 여러 시즌 측정(GM 휴식 모드 — AI끼리): 시즌당 웨이버 클레임 수, 활성 키커 수, 키커 지급 건수
  const M = await pg.evaluate(async (SEASONS) => {
    previewLeague(11, 'real'); startGame(3, 11); careerInit('career'); G.easy = true; const C = G.career; C.st = 'market'; careerRest(); const rows = [];
    for (let s = 0; s < SEASONS; s++) { let rs = 0, kp = 0; const said = G.news.length; let kStart = null;
      while (C.st === 'rest' && rs++ < 8000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } if (G.phase === 'reg' && G.S && G.S.day === 1 && !kStart) kStart = kickActive(); if (!stepOne()) break; }
      const paid = allPlayers().filter(p => p.kick && p.kick.paid && p.kick.y === G.year && p.kick.amt > 0).length;
      rows.push({ y: seasonLabel(G.year), claims: (G.wvLog || {})[G.year] || 0, kick: kStart, paid, wvLeft: (G.wv || []).length, champ: ABBR[G.po.champ] });
      if (C.st !== 'market') break; C.st = 'market'; careerRest(); }
    return rows;
  }, SEASONS);
  for (const [id, c, n] of R) console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`);
  for (const r of M) console.log(`측정 ${r.y}: 웨이버 클레임 ${r.claims}건(실제 3~7) · 개막 활성 키커 ${r.kick ? r.kick.n : '-'}명(맥스로 무효 ${r.kick ? r.kick.v : '-'}) · 키커 지급 ${r.paid}건 · 우승 ${r.champ}`);
  if (errs.length) console.log('FAIL 페이지 오류: ' + errs.slice(0, 3).join(' | '));
  await b.close();
})();
