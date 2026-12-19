// 엔진·화면 분리(2026-12-15, V6 2026-12-19) 테스트: 화면을 그려도 게임 상태와 난수가 바뀌지 않고, 같은 시드면 화면을 보든 안 보든 결과가 같다
// 실행: node NBA_GM/web/tests/viewpure_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const H = () => JSON.stringify(G) + '|' + RNG.s;
    const diff = (a, b) => { const D = []; const walk = (x, y, p, d) => { if (D.length > 8) return; if (JSON.stringify(x) === JSON.stringify(y)) return; if (d > 7 || typeof x !== 'object' || typeof y !== 'object' || !x || !y) { D.push(p); return; } for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walk(x[k], y[k], p + '.' + k, d + 1); }; walk(a, b, 'G', 0); return D; };
    const PAGES = { home: pageHome, inbox: pageInbox, roster: pageRoster, ops: pageOps, staff: pageStaff, trade: pageTrade, market: pageMarket, scout: pageScout, league: pageLeague, finance: pageFinance, owner: pageOwner, system: pageSystem };
    const views = () => { const S0 = JSON.stringify(G), R0 = RNG.s, V = []; for (const p in PAGES) { UI.page = p; UI.modal = null; UI.tab = {}; let html = ''; try { html = viewSandbox(PAGES[p]); } catch (e) {} V.push([p, null]); for (const m of html.matchAll(/data-a="tab" data-v="([a-z]+)" data-s="([a-z0-9_]+)"/g)) if (m[1] === p && !V.some(x => x[0] === p && x[1] === m[2])) V.push([p, m[2]]); } G = JSON.parse(S0); RNG.s = R0; UI.tab = {}; return V; };
    const modals = () => { const u = G.user, M = [], top = G.fa.slice().sort((a, b) => b.est - a.est).slice(0, 3);
      for (const p of G.teams[u].slice(0, 3).concat(top)) M.push({ t: 'player', v: p.id }); M.push({ t: 'team', v: (u + 1) % 30 });
      if (G.scout && G.scout[0]) M.push({ t: 'prospect', v: G.scout[0].id }); if (G.userLog && G.userLog.length) M.push({ t: 'box', v: G.userLog[G.userLog.length - 1].day });
      for (const p of top) { M.push({ t: 'neg', v: p.id, k: 'fa' }); M.push({ t: 'snt', v: p.id, dir: 'in' }); }
      for (const p of (G.pending || []).slice(0, 2)) { M.push({ t: 'neg', v: p.id, k: 'resign' }); M.push({ t: 'snt', v: p.id, dir: 'out' }); }
      for (const p of G.teams[u]) if (typeof drpeInfo === 'function' && drpeInfo(p)) { M.push({ t: 'drpe', v: p.id }); break; }
      M.push({ t: 'waive', v: G.teams[u][G.teams[u].length - 1].id }); for (const m of G.inbox || []) if (m.type === 'ext' && m.data && m.data.pid != null) { M.push({ t: 'ext', m }); break; }
      if (typeof rfaPoolAI === 'function') for (const p of rfaPoolAI().slice(0, 1)) M.push({ t: 'rfa', v: p.id }); return M; };
    /* render()가 바꿔도 되는 것: 사용자가 본 표시(체크리스트·읽음)와, 협상 창을 열 때 정해지는 요구 조건 */
    const ALLOWED = /^G\.(flags\.(fa|tradeLook|scoutLook)|inbox\.\d+\.st|fa\.\d+\.(sal|years)|draft\.cls\.\d+\.(sal|years)|drafted\.\d+\.(sal|years)|extAsk(\.\d+)?)$/;
    const res = { n: 0, bad: [], err: [], notes: [], nm: 0 };
    /* render() 한 번: 바뀐 게 있을 때만 어디가 바뀌었는지 따진다(G를 매번 복사본으로 바꾸면 계산 캐시가 매번 새로 만들어져 아주 느려진다) */
    const chk = id => { const s0 = JSON.stringify(G); try { render(); } catch (e) { res.err.push(id + ' render ' + e.message); } const s1 = JSON.stringify(G); if (s0 === s1) return; const d = diff(JSON.parse(s0), JSON.parse(s1)).filter(x => !ALLOWED.test(x)); if (d.length) res.notes.push(id + ' ' + d.join(',')); };
    const probe = tag => { const V = views(), M = modals(); res.n += V.length; res.nm += M.length;
      for (const [p, s] of V) { UI.page = p; UI.tab = s ? { [p]: s } : {}; UI.modal = null; const h0 = H(); try { viewSandbox(render0); viewSandbox(render0); } catch (e) { res.err.push(tag + ' ' + p + '/' + s + ' ' + e.message); } if (H() !== h0) res.bad.push(tag + ' ' + p + '/' + s);
        chk(tag + ' ' + p + '/' + s); }
      for (const Md of M) { UI.page = 'home'; UI.tab = {}; UI.modal = Md; const h0 = H(); try { viewSandbox(render0); viewSandbox(render0); } catch (e) { res.err.push(tag + ' modal ' + Md.t + ' ' + e.message); } if (H() !== h0) res.bad.push(tag + ' modal ' + Md.t);
        chk(tag + ' modal ' + Md.t); }
      UI.modal = null; UI.tab = {}; UI.page = 'home'; };
    const adv = cond => { let k = 0; while (!cond() && k++ < 3000) { const ok2 = stepOne(); if (!ok2) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } } };
    const start = () => { localStorage.clear(); previewLeague(11, 'real'); newGame(4, 11, 'fixed'); UI.started = true; G.easy = true; };

    // V3 새 게임을 만들면 코치진·케미가 시작할 때 바로 생긴다(전에는 첫 화면을 그릴 때 생겼다)
    start(); { const st = !!G.staff && !!G.people, h0 = H(); UI.page = 'home'; render(); ok('V3', st && H() === h0, `코치진 ${st}, 첫 화면 뒤 상태 불변 ${H() === h0}`); }

    // V1 7개 시점 × 모든 화면·탭·창: 그리기 격리 안에서는 상태·난수가 그대로
    probe('pre0'); adv(() => G.phase === 'reg' && G.S.day >= 30); probe('reg30'); adv(() => G.phase === 'po'); probe('po'); adv(() => G.phase === 'draft'); probe('draft'); adv(() => G.phase === 'off'); probe('off'); adv(() => G.phase === 'pre'); probe('pre1');
    ok('V1', res.bad.length === 0 && res.err.length === 0 && res.n >= 200, `화면 ${res.n}개·창 ${res.nm}개, 상태가 바뀐 곳 ${res.bad.length}${res.bad.length ? ' ' + res.bad.slice(0, 4).join(' | ') : ''}, 오류 ${res.err.length}${res.err.length ? ' ' + res.err.slice(0, 3).join(' | ') : ''}`);
    // V2 render() 전체도 허용된 표시·요구 조건 말고는 바꾸지 않는다
    ok('V2', res.notes.length === 0, `허용 밖 변경 ${res.notes.length}${res.notes.length ? ' ' + res.notes.slice(0, 4).join(' | ') : ''}`);

    // V5 FA 목록은 예상 연봉(난수 없음)을 보여 주고, 협상 창을 열 때 실제 요구가 정해진다
    { start(); adv(() => G.phase === 'off'); const p = G.fa.filter(q => !(q.sal > 0)).sort((a, b) => b.est - a.est)[0]; UI.page = 'market'; UI.tab = { market: 'fa' }; UI.modal = null; const r0 = RNG.s; render();
      const fa0 = G.fa; G.fa = fa0.filter(q => !(q.sal > 0)); const html = viewSandbox(pageMarket); G.fa = fa0;   /* 상위 40명이 모두 요구액을 낸 해도 있어, 목록은 요구 전 선수만으로 그린다(p가 맨 위) */
      const e = marketEst(p, G.year), quoted0 = p.sal > 0; UI.modal = { t: 'neg', v: p.id, k: 'fa' }; render(); const q1 = p.sal > 0, s1 = p.sal; render(); UI.modal = null;
      ok('V5', p && !quoted0 && /예상/.test(html) && e.sal > 0 && q1 && p.sal === s1 && RNG.s !== r0, `${p.name}: 목록 전 요구 없음, 예상 ${e.sal.toFixed(1)}, 창을 연 뒤 요구 ${s1.toFixed(1)}(다시 그려도 같음)`); }

    return out; });
  /* V4 같은 시드: 매일 여러 화면을 그리며 한 시즌+오프시즌을 진행한 결과 = 화면 없이 진행한 결과(각자 새 페이지에서 — 한 페이지에서 리그를 두 번 만들면 계산 캐시가 이어질 수 있다) */
  const run = async draw => { const p2 = await b.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    const r = await p2.evaluate(draw => { const P = ['home', 'inbox', 'roster', 'ops', 'staff', 'trade', 'market', 'scout', 'league', 'finance', 'owner', 'system']; let i = 0;
      localStorage.clear(); previewLeague(11, 'real'); newGame(4, 11, 'fixed'); UI.started = true; G.easy = true; const t0 = Date.now(); let tr = 0;
      /* draw === 'all'(V6): 단계가 바뀔 때마다 모든 화면의 하위 탭을 모아 돌아가며 그리고, 3걸음마다 창(선수 카드 탭별·구단·드래프트 후보·박스스코어)도 연다 */
      let V = [], vi = 0, mi = 0, ph = null; const PT = PT_TABS.map(x => x[0]);
      const scan = () => { V = []; for (const p of P) { UI.page = p; UI.tab = {}; UI.modal = null; let html = ''; try { html = viewSandbox(window['page' + p[0].toUpperCase() + p.slice(1)]); } catch (e) {} V.push([p, null]);
        for (const m of html.matchAll(/data-a="tab" data-v="([a-z]+)" data-s="([a-z0-9_]+)"/g)) if (m[1] === p && !V.some(x => x[0] === p && x[1] === m[2])) V.push([p, m[2]]); } UI.tab = {}; };
      const modal = () => { const u = G.user, k = mi++, T = G.teams[k % 2 ? (u + 1 + k) % 30 : u], M = [];
        if (T[k % T.length]) M.push({ t: 'player', v: T[k % T.length].id, tab: PT[k % PT.length] }); if (G.fa.length) M.push({ t: 'player', v: G.fa[k % G.fa.length].id, tab: PT[(k + 3) % PT.length] });
        M.push({ t: 'team', v: (u + 1 + k) % 30 }); if (G.scout && G.scout.length) M.push({ t: 'prospect', v: G.scout[k % G.scout.length].id }); if (G.userLog && G.userLog.length) M.push({ t: 'box', v: G.userLog[G.userLog.length - 1].day }); return M[k % M.length]; };
      const tickAll = () => { if (G.phase !== ph) { ph = G.phase; scan(); } const [p, s] = V[vi++ % V.length]; UI.page = p; UI.tab = s ? { [p]: s } : {}; UI.modal = null; render(); if (vi % 3 === 0) { UI.modal = modal(); render(); UI.modal = null; } };
      const tick = () => { if (!draw) return; const a = Date.now(); if (draw === 'all') tickAll(); else { UI.page = P[i++ % P.length]; UI.tab = {}; UI.modal = null; render(); if (i % 7 === 0 && G.fa.length) { UI.modal = { t: 'player', v: G.fa[0].id }; render(); UI.modal = null; } } tr += Date.now() - a; };
      const Y0 = G.year; let k = 0; tick(); while (!(G.phase === 'pre' && G.year > Y0) && k++ < 3000) { const ok2 = stepOne(); tick(); if (!ok2) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } }
      const g = JSON.parse(JSON.stringify(G)); delete g.gid; if (g.flags) { delete g.flags.fa; delete g.flags.tradeLook; delete g.flags.scoutLook; } for (const m of g.inbox || []) if (m.st === 'read') m.st = 'new';
      return { s: JSON.stringify(g) + '|' + RNG.s, y: G.year, ph: G.phase, k, ms: Date.now() - t0 - tr, tr, leak: VIEW_LEAK }; }, draw); await p2.close(); return r; };
  { const A = await run(false), B = await run(true), C = await run('all'); let at = -1; if (A.s !== B.s) { at = 0; while (A.s[at] === B.s[at]) at++; }
    /* V6(2026-12-19): 모든 하위 탭·창까지 그려도 같다 — 12-15 뒤 생긴 계산 캐시(역대 기록 순위표·대학 시즌)가 격리 밖에 있어 결과가 갈리거나 끝난 대리 객체가 남았던 것 */
    { let at6 = -1; if (A.s !== C.s) { at6 = 0; while (A.s[at6] === C.s[at6]) at6++; } R.push(['V6', A.s === C.s && A.k === C.k && C.leak === 0, `하위 탭·창 포함 그리기: 같음 ${A.s === C.s}${at6 >= 0 ? ' 첫 차이 …' + A.s.slice(Math.max(0, at6 - 60), at6 + 20) : ''} · 그리기 ${(C.tr / 1000).toFixed(1)}s · 남은 대리 객체 사용 ${C.leak}`]); }
    R.push(['V4', A.s === B.s && A.ph === 'pre' && A.k === B.k && B.leak === 0, `${A.y}년 ${A.ph} 걸음 ${A.k}/${B.k} · 같음 ${A.s === B.s}${at >= 0 ? ' 첫 차이 …' + A.s.slice(Math.max(0, at - 60), at + 20) : ''} · 진행 ${(A.ms / 1000).toFixed(1)}s/${(B.ms / 1000).toFixed(1)}s, 그리기 ${(B.tr / 1000).toFixed(1)}s, 남은 대리 객체 사용 ${B.leak}`]); }
  for (const [id, c, n] of R) console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n);
  console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); await b.close(); process.exit(R.some(r => !r[1]) || errs.length ? 1 : 0);
})();
