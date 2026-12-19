// 트레이드 블록(tblock.js) 테스트 — 우리 블록 등록·보도·문의 제안, AI 블록·판매 제안, 결정성, 화면
// 실행: node NBA_GM/web/tests/tblock_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(31, 'real'); startGame(2, 31); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 300) stepOne(); while (G.S.day < 3) stepOne(); G.easy = false;
    const u = me(), R0 = G.teams[u];
    // B1 등록·해제·한도·투웨이 불가
    { const L = R0.filter(p => !p.tw && !p.td).sort((a, c) => c.est - a.est), p = L[3];
      const r1 = tbToggle(p.id), on = tbHas(p.id), r2 = tbToggle(p.id), off = !tbHas(p.id);
      for (const q of L.slice(4, 9)) tbToggle(q.id); const r3 = tbToggle(L[10].id);
      const tw = (typeof twOf === 'function' ? twOf(u) : [])[0], r4 = tw ? tbToggle(tw.id) : { ok: false };
      for (const x of tbOf(u).slice()) tbToggle(x.pid);
      ok('B1', r1.ok && on && r2.ok && off && !r3.ok && /5명/.test(r3.msg) && !r4.ok && tbOf(u).length === 0, `등록 ${r1.ok} · 해제 ${r2.ok} · 6번째 ${r3.ok} · 투웨이 ${r4.ok}`); }
    // B2 보도: 1~3일 안에 기자 보도(소문 원장 kind 'block')
    const X = R0.filter(p => !p.tw && !p.td && p.years >= 1 && !(typeof tradeBlockFA === 'function' && tradeBlockFA(p))).sort((a, c) => c.est - a.est)[2];
    { tbToggle(X.id); const d0 = G.S.day; while (G.S.day < d0 + 4) stepOne(); const r = (G.rumors || []).find(z => z.kind === 'block' && z.pid === X.id);
      ok('B2', r && /트레이드/.test(r.txt) && tbOf(u)[0].news === 1, r ? r.txt.slice(0, 60) : '보도 없음'); }
    // B3 문의 제안: 3주 안에 실제 패키지 제안(소식함 trade_prop, 규정 통과)
    { const d0 = G.S.day; let m = null; while (G.S.day < d0 + 21 && !m) { stepOne(); m = G.inbox.find(z => z.type === 'trade_prop' && z.data && z.data.tb && (z.data.give || []).includes(X.id)); }
      const lg = m ? tradeLegal(u, m.data.give, m.data.t, m.data.get, m.data.gp, m.data.tp) : null;
      ok('B3', m && lg && lg.ok && m.opts.some(o => o.k === 'talk'), m ? `${m.title} · ${ABBR[m.data.t]} · 규정 ${lg.ok}` : `21일 안에 제안 없음 (${X.name}, 추정 ${X.est.toFixed(0)})`); }
    // B4 AI 블록: 일주일 안에 여러 구단이 블록을 정한다 · 구단당 3명 이하 · 모두 그 구단 소속
    { const d0 = G.S.day; while (G.S.day < d0 + 8) stepOne(); const A = tbList().filter(x => x.src === 'ai'), per = {}; for (const x of A) per[x.t] = (per[x.t] || 0) + 1;
      const bad = A.filter(x => { const p = findPlayer(x.pid); return !p || p.team !== x.t; });
      ok('B4', Object.keys(per).length >= 5 && Math.max(...Object.values(per)) <= 3 && !bad.length && A.some(x => x.news), `AI 블록 ${A.length}명 · ${Object.keys(per).length}개 구단 · 보도 ${A.filter(x => x.news).length}`); }
    // B5 AI 판매 제안: 나왔다면 규정 통과 · 받을 선수는 그 구단 블록 선수
    { const d0 = G.S.day; let ms = []; while (G.S.day < d0 + 28 && !G.flags.deadlinePassed) { stepOne(); ms = G.inbox.filter(z => z.type === 'trade_prop' && z.data && z.data.tb && (z.data.get || []).length === 1 && !(z.data.give || []).includes(X.id)); if (ms.length) break; }
      const m = ms[0], lg = m ? tradeLegal(u, m.data.give, m.data.t, m.data.get, m.data.gp, m.data.tp) : null;
      ok('B5', !m || (lg.ok && /블록/.test(m.body)), m ? `${m.title} · 규정 ${lg.ok}` : '28일 동안 판매 제안 없음(드물게 정상)'); }
    // B6 결정성: 블록 처리는 주 난수열을 쓰지 않는다
    { const rs = RNG.s, s0 = JSON.stringify(G.tblk); tbTick(); tbTick(); ok('B6', RNG.s === rs, `난수 ${RNG.s === rs} · 블록 ${s0 === JSON.stringify(G.tblk) ? '같음' : '변함'}`); }
    // B7 화면: 트레이드 화면 카드에 우리 블록·알려진 블록, 숨은 값 단어 없음
    { const h = tbCard(); ok('B7', /트레이드 블록/.test(h) && /우리 팀/.test(h) && !/실제|확률|est|aiVal/.test(h.replace(/<[^>]+>/g, '')), h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 90)); }
    // B8 저장 왕복: 블록 원장 유지
    { const g2 = JSON.parse(JSON.stringify(G)); ok('B8', Array.isArray(g2.tblk) && g2.tblk.length === G.tblk.length, `블록 ${g2.tblk.length}명`); }
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
