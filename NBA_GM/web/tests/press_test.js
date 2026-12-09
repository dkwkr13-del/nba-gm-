// 드래프트 언론 반응 테스트 (press.js): 분류 기준·우리 지명 반응(기분·팬·언론)·종료 총평 등급·숨은 값 비노출·재현성·저장 왕복·선수 카드 표시
// 실행: node NBA_GM/web/tests/press_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    ok('P1', pressKind(12) === 'over' && pressKind(10) === 'over' && pressKind(9) === 'surp' && pressKind(5) === 'surp' && pressKind(4) === null && pressKind(-4) === null && pressKind(-5) === 'slide' && pressKind(-20) === 'slide', '기준: ≥10 오버드래프트, 5~9 서프라이즈, ≤-5 슬라이드, 그 사이 없음');
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const me0 = me(); if (!G.draft.seq.slice(0, 30).includes(me0)) G.draft.seq[11] = me0;
    const snap = JSON.stringify(G), rs = RNG.s;
    const run = () => { const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me()) { draftUserPick(d.cls.find(x => !x.drafted).id); } else aiPickAt(d.i); } const msgs = G.inbox.filter(m => /언론/.test(m.title)).map(m => m.title + '|' + m.body); const prs = d.log.filter(e => e.t !== me()).map(e => e.press ? e.press.k + ':' + e.press.df : '-'); draftFinish(); return { msgs: G.inbox.filter(m => /언론/.test(m.title)).map(m => m.title + '|' + m.body), prs, d0: msgs }; };
    const mood0 = G.teams[me0].map(p => p.mood).join(); const fan0 = G.metrics.fan, med0 = G.metrics.media;
    const A = run(); const mine = G.inbox.filter(m => /^지명 언론 반응/.test(m.title)), roundup = G.inbox.find(m => /드래프트 언론 총평/.test(m.title));
    const rk = G.teams[me()].filter(p => p.draftPress);
    // P2 우리 지명 반응
    ok('P2', mine.length >= 1 && rk.length >= 1 && rk.every(p => p.mood >= 0 && p.mood <= 100) && Math.abs(G.metrics.fan - fan0) <= 12 && G.metrics.media >= 0 && /공개 빅보드는 \d+위/.test(mine[0].body) && mine[0].data && mine[0].data.pid, `우리 지명 반응 ${mine.length}건, 지명 기록 ${rk.map(p => p.draftPress.n + '순위 BB' + p.draftPress.bb + ' ' + (p.draftPress.k || '무난')).join(', ')}, 팬 ${fan0}→${G.metrics.fan}`);
    // P3 총평
    const d = G.draft, gk = Object.keys(d.pressG || {});
    ok('P3', !!roundup && gk.length >= 20 && gk.every(t => ['A', 'B+', 'B', 'C', 'D'].includes(d.pressG[t])) && /우리 구단: (A|B\+|B|C|D) /.test(roundup.body) && /높은 평가/.test(roundup.body) && /외부 여론|겉보기/.test(roundup.body), `등급 ${gk.length}개 구단, 분포 ${['A', 'B+', 'B', 'C', 'D'].map(g => g + ':' + gk.filter(t => d.pressG[t] === g).length).join(' ')}`);
    // P4 숨은 값 비노출 + 사용자 스카우트 평가가 바뀌어도 언론 결과 동일(공개 빅보드만 사용)
    const all = A.msgs.join('\n'); const hidden = !/잠재|estCeil|realOvr|hidden|추정 OVR/.test(all);
    G = JSON.parse(snap); RNG.s = rs; for (const p of G.draft.cls) { p.est = 40 + (p.id % 50); p.estCeil = 99 - (p.id % 40); } const B = run();
    ok('P4', hidden && JSON.stringify(A.prs) === JSON.stringify(B.prs), `언론 문구에 숨은 값 없음 ${hidden}, 스카우트 평가를 바꿔도 AI 구단 지명의 언론 분류 동일 ${JSON.stringify(A.prs) === JSON.stringify(B.prs)}`);
    // P5 재현성 + P6 저장 왕복
    G = JSON.parse(snap); RNG.s = rs; const C = run(); ok('P5', JSON.stringify(A.msgs) === JSON.stringify(C.msgs), '같은 시점 재실행 → 언론 메시지 동일');
    const rt = JSON.parse(JSON.stringify(G)); ok('P6', G.teams[me()].filter(p => p.draftPress).every(p => { const q = rt.teams[me()].find(x => x.id === p.id); return q && q.draftPress && q.draftPress.n === p.draftPress.n; }) && !!rt.draft.pressG, '저장·불러오기 왕복 후 지명 당시 언론 평가·등급 보존');
    // P7 선수 카드 표시
    const p = G.teams[me()].find(x => x.draftPress); UI.modal = { t: 'player', v: p.id }; const html = playerModal(p.id); ok('P7', /지명 당시 언론 평가: \d+순위 · 공개 빅보드 \d+위/.test(html), '선수 카드에 지명 당시 언론 평가 한 줄');
    // P8 우리 지명 효과(분류별): 서프라이즈·오버는 기분↑, 슬라이드는 기분↓(심각하면 더 크게), 팬·언론은 소폭만
    { const mk = df => { const q = G.teams[me()][0], e = { n: 12, t: me(), bb: 12 + df, id: q.id, name: q.name }; q.mood = 60; const f0 = G.metrics.fan, m0 = G.metrics.media, n0 = G.inbox.length; pressPick(e, q); return { k: e.press.k, dm: q.mood - 60, df: G.metrics.fan - f0, dmed: G.metrics.media - m0, msg: G.inbox.length - n0 }; };
      const s = mk(7), o = mk(14), l = mk(-6), L = mk(-10), z = mk(2);
      ok('P8', s.k === 'surp' && s.dm >= 10 && s.dm <= 20 && o.k === 'over' && o.dm >= 10 && o.df < 0 && l.k === 'slide' && l.dm <= -5 && l.dm >= -10 && L.dm <= -15 && L.dm >= -25 && l.df > 0 && z.k === null && z.dm === 0 && [s, o, l, L, z].every(x => x.msg === (x.k === 'over' ? 2 : 1) && Math.abs(x.df) <= 3 && Math.abs(x.dmed) <= 1), `서프라이즈 기분 ${s.dm}, 오버 ${o.dm}(팬 ${o.df}), 슬라이드 ${l.dm}/심각 ${L.dm}(팬 +${l.df}), 무난 ${z.dm}`); }
    // P9 해명 기자회견: 오버드래프트 우리 지명 → 인터뷰 요청(핵심), 질문 2개, 근거 답변은 보고서 수에 따라 효과가 다름, 거부/불참은 논조 하락, 슬라이드·서프라이즈엔 요청 없음
    { const q = G.teams[me()][1], mkE = df => ({ n: 14, t: me(), bb: 14 + df, id: q.id, name: q.name }); G.easy = false;
      const n0 = G.inbox.filter(m => m.type === 'interview').length; pressPick(mkE(4), q); pressPick(mkE(-8), q); const nOther = G.inbox.filter(m => m.type === 'interview').length - n0;
      pressPick(mkE(14), q); const im = G.inbox.find(m => m.type === 'interview' && m.data.kind === 'draft'); const qs = interviewQs('draft', im);
      const real = curReports; curReports = () => [1, 2, 3]; const hi = interviewQs('draft', im)[0][1][0][2]; curReports = () => []; const lo = interviewQs('draft', im)[0][1][0][2]; curReports = real;
      UI.modal = { t: 'int', m: im, q: 0, effs: [] }; const html = interviewModal(im); const med0 = G.metrics.media; resolve(im.id, 'skip'); const dm = G.metrics.media - med0;
      ok('P9', nOther === 0 && !!im && im.crit && qs.length === 2 && qs[0][1].length === 4 && hi.m > lo.m && hi.o > lo.o && lo.m < 0 && /지명한 이유/.test(html) && /빅보드는 \d+위/.test(html) && dm === -1, `기자회견 요청 ${!!im}(핵심 ${im && im.crit}), 슬라이드·서프라이즈 요청 ${nOther}건, 근거 답변 보고서 있음 m${hi.m}/없음 m${lo.m}, 불참 논조 ${dm}`); }
    // P10 그린룸·즉시 전력: 상위 20명 초청(일부 자택), 옛 저장에도 지연 생성, 지명 메시지 연출 문구, 초청 밖 상위 지명은 깜짝 지명, 컨텐더의 즉시 전력감
    { const d = G.draft; delete d.green; const g = pressGreen(), g2 = JSON.stringify(g); delete d.green; const same = JSON.stringify(pressGreen()) === g2;
      const inn = d.cls.slice(0, 20).filter(p => pressGreenOf(p) === 'in'), out = d.cls.slice(0, 20).filter(p => pressGreenOf(p) === 'out'), none = d.cls.slice(20).every(p => pressGreenOf(p) === 'none');
      const mkP = (cls, n) => { const q = G.teams[me()][2]; const e = { n, t: me(), bb: cls, id: q.id, name: q.name }; const before = G.inbox.length; return { q, e, get m() { return G.inbox.slice(0, G.inbox.length - before + 0)[0]; }, run() { const b = G.inbox.length; pressPick(e, q); return G.inbox.find(m => /^지명 언론 반응/.test(m.title)); } }; };
      const pIn = d.cls[0], pOut = out[0] || d.cls[19], pNo = d.cls[30];
      const call = (pl, n) => { const bb = d.cls.indexOf(pl) + 1; const e = { n, t: me(), bb, id: pl.id, name: pl.name }; G.inbox = G.inbox.filter(m => !/^지명 언론 반응/.test(m.title)); const keep = G.teams[me()].slice(); G.teams[me()].push(pl); pressPick(e, pl); G.teams[me()] = keep; return { e, msg: G.inbox.find(m => /^지명 언론 반응/.test(m.title)) }; };
      const a = call(pIn, 3), b = call(pOut, 15), c = call(pNo, 6);
      ok('P10', g.in.length + g.out.length === 20 && same && none && inn.length >= 10 && /그린룸/.test(a.msg.body) && /자택에서 전화로/.test(b.msg.body) && c.e.press.dh && /깜짝 지명/.test(c.msg.body) && a.e.press.gr === 'in' && b.e.press.gr === 'out', `그린룸 ${inn.length}명 초청·${out.length}명 자택, 지연 생성 재현 ${same}, 깜짝 지명 ${c.e.press.dh}`); }
    { const rE = ratingEst; ratingEst = t => t === me() ? 999 : rE(t); const top = true; const d = G.draft, pl = d.cls[5]; const keep = G.teams[me()].slice(), est0 = pl.est; pl.est = 99; G.teams[me()].push(pl); G.inbox = []; pressPick({ n: 6, t: me(), bb: 6, id: pl.id, name: pl.name }, pl); const msg = G.inbox.find(m => /^지명 언론 반응/.test(m.title)); G.teams[me()] = keep; pl.est = est0; ratingEst = rE;
      ok('P11', !top || (/즉시 전력감/.test(msg.body) && pl.draftPress.ready === 1), top ? '컨텐더(전력 순위 8위 안)이고 로테이션 8번째보다 강한 신인 → 즉시 전력감 문구·표지' : '이 시드의 우리 팀은 컨텐더가 아님(문구 없음이 정상)'); }
    // P12 슬라이드 반발 심리: 그린룸 슬라이드 +10, 심각한 슬라이드(-8 이하) +15, 그 외 없음 → 첫 두 오프시즌 성장에 소폭 가산(난수 소모 없음), 세 번째부터 없음
    { const d = G.draft, pl = d.cls[2], mk = (bb, n, gr) => { const q = JSON.parse(JSON.stringify(pl)); delete q.motiv; const g0 = d.green; d.green = { in: gr === 'in' ? [q.id] : [], out: gr === 'out' ? [q.id] : [] }; pressPick({ n, t: (me() + 1) % 30, bb, id: q.id, name: q.name }, q); d.green = g0; return q; };
      const a = mk(5, 12, 'in'), b = mk(5, 12, 'out'), c = mk(5, 20, 'out'), z = mk(12, 12, 'in'), s0 = RNG.s;
      const base = JSON.parse(JSON.stringify(pl)); base.age = 20; delete base.motiv; const q1 = JSON.parse(JSON.stringify(base)); q1.motiv = { v: 15, n: 2 }; const q0 = JSON.parse(JSON.stringify(base));
      RNG.s = s0; grow(q0); RNG.s = s0; grow(q1); const d1 = q1.ovr - q0.ovr; RNG.s = s0; const t0 = JSON.parse(JSON.stringify(q0)), t1 = JSON.parse(JSON.stringify(q1)); grow(t0); RNG.s = s0; grow(t1); const d2 = t1.motiv.n; RNG.s = s0; const u1 = JSON.parse(JSON.stringify(t1)); u1.motiv.n = 0; const u0 = JSON.parse(JSON.stringify(t1)); u0.motiv = null; RNG.s = s0; grow(u0); RNG.s = s0; grow(u1);
      ok('P12', a.motiv && a.motiv.v === 10 && !b.motiv && c.motiv && c.motiv.v === 15 && !z.motiv && Math.abs(d1 - 15 * .035) < 1e-9 && q1.motiv.n === 1 && Math.abs(u1.ovr - u0.ovr) < 1e-9, `그린룸 슬라이드 ${a.motiv && a.motiv.v}, 자택 -7 ${b.motiv ? 'O' : '없음'}, 심각 ${c.motiv && c.motiv.v}, 무난 ${z.motiv ? 'O' : '없음'}, 성장 가산 ${d1.toFixed(3)}, 소진 후 가산 없음`); }
    return out;
  });
  for (const [id, c, n] of R) console.log(c ? 'PASS' : 'FAIL', id, n); console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); console.log(R.filter(x => x[1]).length + '/' + R.length); await b.close();
})();
