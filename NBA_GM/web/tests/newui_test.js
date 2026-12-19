// 새 화면 점검(2026-12-19) 테스트: 대학·해외 순위 후보 이름 → 보고서 링크·줄바꿈 칸, 토너먼트 지난 라운드 접기, 직관 안내·소식함 바로 가기,
//   보낸 제안 날짜 표시, 소문·보도 좁은 화면 카드형, 화면 그려도 상태·난수 불변
// 실행: node NBA_GM/web/tests/newui_test.js [시드=7]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEED = +(process.argv[2] || 7);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate((SEED) => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const view = (page, tb) => { UI.page = page; UI.tab = tb ? { [page]: tb } : {}; UI.modal = null; return viewSandbox({ scout: pageScout, league: pageLeague, market: pageMarket, trade: pageTrade }[page]); };
    const adv = cond => { let k = 0; while (!cond() && k++ < 4000) { const ok2 = stepOne(); if (!ok2) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } } };
    localStorage.clear(); previewLeague(SEED, 'real'); newGame(4, SEED, 'fixed'); UI.started = true; G.easy = true;
    adv(() => G.phase === 'reg' && G.S.day >= 30);
    const H = () => JSON.stringify(G) + '|' + RNG.s, h0 = H();
    // U1 대학 순위: 후보 이름은 보고서 링크(지금 클래스의 후보), 후보 칸은 줄바꿈 칸, AP 컨퍼런스 칸은 좁은 화면에서 숨김
    { const h = view('scout', 'ncaa'), ids = [...h.matchAll(/data-a="prospect" data-v="(\d+)"/g)].map(m => +m[1]), bad = ids.filter(i => !G.scout.some(p => p.id === i));
      ok('U1', ids.length >= 5 && !bad.length && /<td class="wr">/.test(h) && /<th class="hm">컨퍼런스/.test(h), `후보 링크 ${ids.length}개 · 클래스 밖 ${bad.length} · 줄바꿈 칸 ${/<td class="wr">/.test(h)}`); }
    // U2 해외 순위: 후보 이름 링크
    { const h = view('scout', 'ol'), n = (h.match(/data-a="prospect"/g) || []).length; ok('U2', n >= 1 && /<td class="wr">/.test(h), `해외 후보 링크 ${n}개`); }
    { view('league', 'rumor'); view('trade'); ok('U5', H() === h0, `화면을 그려도 상태·난수 불변 ${H() === h0}`); }
    // U3 시즌 중 후보 창: 파견하면 볼 경기 안내 → 파견 → 관찰 중에 경기 표시 → 보고 메시지 바로 가기 = 그 후보 보고서
    { const p = G.scout.find(q => pstKind(q) === '대학' && scoutGame(q)), c = G.scouts.find(x => !G.sreq.some(q => q.sid === x.id) && (x.trips || 0) < TRIP_MAX);
      UI.modal = { t: 'prospect', v: p.id }; const m0 = viewSandbox(() => prospectModal(p.id)), gm = scoutGame(p); const r = requestObs(c.id, p.id); const m1 = viewSandbox(() => prospectModal(p.id));
      let k = 0; while (G.sreq.some(q => q.sid === c.id) && k++ < 30) stepOne(); const msg = G.inbox.find(x => /^직관 보고: /.test(x.title) && x.title.includes(p.name));
      const L = msg ? msgLinks(msg, null) : []; UI.modal = null;
      ok('U3', m0.includes(esc(gm.txt)) && /시즌 중 경기 직관/.test(m0) && r.ok && m1.includes('직관)') && msg && L.some(l => l.a === 'prospect' && +l.v === p.id),
        `안내 "${gm.txt}" · 파견 ${r.ok} · 관찰 중 표시 ${m1.includes('직관)')} · 보고 ${!!msg} · 바로 가기 ${L.map(l => l.t).join(' / ')}`); }
    // U4 소문·보도·기자 표: 좁은 화면 카드형
    { const h = view('league', 'rumor'); ok('U4', (h.match(/<table class="mrows">/g) || []).length >= 1 && /기자 · 매체/.test(h), `카드형 표 ${(h.match(/<table class="mrows">/g) || []).length}개`); }
    // U6 토너먼트: 지난 라운드는 접힘
    { adv(() => G.phase === 'po'); const h = view('scout', 'ncaa'), n = (h.match(/<details class="rd/g) || []).length; ok('U6', n >= 3 && /NCAA 토너먼트/.test(h), `접힌 라운드 ${n}개`); }
    // U7 오프시즌: 보낸 FA 제안은 답 예정 날짜, 드래프트 후보 탭 빈 화면 안내
    { adv(() => G.phase === 'off'); const h0c = view('scout', 'cls'); const p = G.fa.slice().sort((a, c) => a.est - c.est).find(q => q.sal > 0 && signFA(q.id, true).ok);
      const r = p ? faOffer(p.id, 'fa') : { ok: false }; const w = viewSandbox(() => waitCard());
      ok('U7', /프리시즌이 시작되면 공개/.test(h0c) && r.ok && /\d+월 \d+일께 답 예정/.test(w) && !/1~3일/.test(w), `빈 탭 안내 ${/프리시즌이 시작되면 공개/.test(h0c)} · 제안 ${r.ok ? '보냄' : r.msg} · 날짜 표시 ${/\d+월 \d+일께 답 예정/.test(w)}`); }
    return out; }, SEED);
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  console.log('page errors:', errs.length ? errs.slice(0, 3).join(' | ') : 'none'); console.log(`newui: pass=${R.length - f} fail=${f}`); await b.close(); process.exit(f ? 1 : 0);
})();
