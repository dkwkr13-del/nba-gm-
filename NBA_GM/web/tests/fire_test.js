// 단장·감독 해임 테스트: 실제 빈도(감독 교체·시즌 중 경질·AI 단장 경질) · 단장 경고 단계 · 해임/선임 기자회견
// 실행: node NBA_GM/web/tests/fire_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), has = re => G.inbox.some(m => re.test(m.title));
    previewLeague(5, 'real'); startGame(4, 5); careerInit('fixed'); const u = me();
    // F1 기자회견 질문: 네 종류 모두 질문 2개·답 3개씩, 효과는 작게(±4 이내)
    { const ks = ['coachfire', 'coachhire', 'gmhire', 'gmwarn'], qs = ks.map(k => interviewQs(k, { data: { kind: k, name: '테스트', team: 'X' } }));
      ok('F1', qs.every(q => q.length === 2 && q.every(x => x[1].length === 3 && x[1].every(a => ['f', 'm', 'o'].every(k => Math.abs(a[2][k] || 0) <= 4)))), '네 종류 × 질문 2개 × 답 3개'); }
    // F2 시즌 중 경고 → 최후통첩
    { let n = 0; while (!(G.phase === 'reg' && G.S.day >= 1) && n++ < 3000) { if (G.phase === 'draft') { while (G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); } stepOne(); }
      G.metrics.owner = 26; G.S.rec[u] = [9, 32]; gmWarnDay(41); const w1 = has(/구단주 경고: 단장 거취/); gmWarnDay(62); const w2 = has(/구단주 최후통첩/);
      const keep = G.inbox.length; gmWarnDay(41); G.metrics.owner = 70; G.S.rec[u] = [30, 11]; gmWarnDay(62);
      ok('F2', w1 && w2 && G.inbox.length === keep && G.ownWarn.last && G.ownWarn.last.lvl === 'ult', `경고 ${w1}, 최후통첩 ${w2}, 같은 시즌 중복 없음, 성적 좋으면 없음`); }
    // F3 시즌 말: 신임 35 → 경고 + 기자회견, 25 → 최후통첩, 바닥(경질) → 통보
    { const res = { W: 25, L: 57 }; G.ownWarn = null; G.over = false; G.metrics.owner = 35; gmWarnSeason(res); const a = has(/다음 시즌 결과로 판단/) && G.inbox.some(m => m.type === 'interview' && m.data.kind === 'gmwarn');
      G.metrics.owner = 25; gmWarnSeason(res); const c = has(/마지막 기회/); G.metrics.owner = 15; G.over = true; gmWarnSeason(res); const d = has(/단장 경질 통보/); G.over = false;
      G.metrics.owner = 30; const html = pageOwner();
      ok('F3', a && c && d && /최후통첩/.test(html) && /경질됩니다/.test(html), `경고 ${a}, 최후통첩 ${c}, 경질 통보 ${d}, 구단주 화면 표시`); }
    // F4 우리 감독 경질 → 기자회견 요청, 새 감독 선임 → 취임 기자회견
    { const S = ensureStaff(), x = S.t[u].hc; coachFire(u, true); const a = G.inbox.some(m => m.type === 'interview' && m.data.kind === 'coachfire' && m.data.name === x.name);
      const c = S.fa.filter(y => y.role === 'hc' && !y.interim).sort((p, q) => q.q - p.q)[0], r = stfHire('hc', c.id, { sal: c.sal || 5, yrs: 3, auto: false });
      const h = G.inbox.some(m => m.type === 'interview' && m.data.kind === 'coachhire' && m.data.name === c.name);
      ok('F4', a && r.ok && h, `경질 회견 ${a}, 선임 ${r.msg}, 취임 회견 ${h}`); }
    // F5 AI 단장 경질 소식에 구단 성명
    { const t = (u + 1) % 30; aiGmFire(t, 20); ok('F5', G.inbox.some(m => /단장 경질/.test(m.title) && /구단 성명:/.test(m.body)), '성명 포함'); }
    // F6 실제 빈도(4시즌): 감독 교체 한 해 평균 3~9명(실제 2023~2025 약 6~8), 시즌 중 경질 평균 0.5~4명(실제 1~3), AI 단장 경질 평균 1~5명(실제 3~5)
    { previewLeague(5, 'real'); startGame(4, 5); careerInit('fixed'); G.easy = true; let mid = 0, gm = 0; const ch = [], mids = [], gms = [];
      const cf = coachFire; coachFire = function (t, m) { if (m && G.phase === 'reg' && t !== G.user) mid++; return cf(t, m); }; const gf = aiGmFire; aiGmFire = function (t, W) { gm++; return gf(t, W); };
      const hcIds = () => [...Array(30).keys()].map(t => { const x = ensureStaff().t[t].hc; return x ? x.id : null; });
      let prev = null; for (let s = 0; s < 5; s++) { let n = 0; while (!(G.phase === 'reg' && G.S.day === 0) && n++ < 3000) { if (G.phase === 'draft' && G.draft && G.draft.i < 60) { while (G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); } stepOne(); }
        const ids = hcIds(); if (prev) { ch.push(ids.filter((x, i) => i !== G.user && x !== prev[i]).length); mids.push(mid); gms.push(gm); } prev = ids; mid = 0; gm = 0; G.over = false; stepOne(); }
      coachFire = cf; aiGmFire = gf; const av = L => L.reduce((a, x) => a + x, 0) / L.length;
      ok('F6', av(ch) >= 3 && av(ch) <= 9 && av(mids) >= .5 && av(mids) <= 4 && av(gms) >= 1 && av(gms) <= 5, `감독 교체 ${ch.join(',')} (평균 ${av(ch).toFixed(1)}), 시즌 중 경질 ${mids.join(',')}, AI 단장 경질 ${gms.join(',')}`); }
    return out;
  });
  let fail = 0; for (const [id, p, note] of R) { console.log(`${p ? 'PASS' : 'FAIL'} ${id} ${note}`); if (!p) fail++; }
  const real = errs.filter(e => !/innerHTML/.test(e)); if (real.length) { console.log('page errors:', real.slice(0, 5)); fail++; }
  console.log(`${R.length - fail}/${R.length} PASS`); await b.close(); process.exit(fail ? 1 : 0);
})();
