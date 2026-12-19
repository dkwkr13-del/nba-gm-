// 역대 통산 기록·GOAT 순위(alltime.js·atrec.js, 2026-12-19)
// 실행: node NBA_GM/web/tests/alltime_test.js   (먼저 python3 NBA_GM/web/build.py)
const path = require('path');
const W = path.resolve(__dirname, '..'), { loadCore } = require(path.join(W, 'sim_node.js'));
let fail = 0; const ok = (id, c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n); if (!c) fail++; };
const mk = () => { const E = loadCore(path.join(W, 'nba_core.js')); E.ev(`globalThis.__step = cond => { let k = 0; while (!cond() && k++ < 8000) { const r = stepOne(); if (r === 'pause') continue; if (!r) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { if (typeof careerDraftStart === 'function') careerDraftStart(); while (G.draft && G.draft.i < 60) aiPickAt(G.draft.i); draftFinish(); continue; } break; } } }`); return E; };
const E = mk(), J = s => JSON.parse(E.ev(`JSON.stringify(${s})`));
E.ev(`previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true;`);

// T1 실제 자료: 통산 1위·기록이 B-Ref와 같다, 시작 때 GOAT 상위 10명이 실제 역대 순위 상위 10명과 같다
{ const r = J(`(() => { const b = c => atBoard(c).slice(0, 2).map(z => [z.r.n, Math.round(z.v)]), G10 = atAll().slice().sort((a, c) => c.sc - a.sc).slice(0, 10).map(x => x.n);
  return { pts: b('pts'), ast: b('ast'), trb: b('trb'), x3p: b('x3p'), mj: ATD.p.jordami01.N[2], wilt: atSeasonBoard('pts_g')[0], g10: G10 }; })()`);
  const CONS = ['Michael Jordan', 'LeBron James', 'Kareem Abdul-Jabbar', 'Magic Johnson', 'Wilt Chamberlain', 'Larry Bird', 'Bill Russell', 'Tim Duncan', 'Kobe Bryant', "Shaquille O'Neal"];
  const hit = r.g10.filter(n => CONS.includes(n)).length;
  ok('T1', r.mj === 32292 && r.pts[0][0] === 'LeBron James' && r.pts[1][0] === 'Kareem Abdul-Jabbar' && r.pts[1][1] === 38387 && r.ast[0][1] === 15806 && r.trb[0][1] === 23924 && r.x3p[0][0] === 'Stephen Curry'
    && r.wilt.v === 50.4 && hit === 10 && r.g10[0] === 'Michael Jordan',
    `득점 ${r.pts.map(x => x.join(' ')).join(', ')} · 어시 1위 ${r.ast[0].join(' ')} · 리바 1위 ${r.trb[0].join(' ')} · 3점 1위 ${r.x3p[0][0]} · 한 시즌 경기당 득점 1위 ${r.wilt.n} ${r.wilt.v} · GOAT 상위 10 일치 ${hit}/10 (${r.g10.slice(0, 3).join(', ')})`); }

E.ev(`__step(() => G.phase === 'po')`);
// T2 시즌 중: 현역 통산 = 실제(2025-26까지) + 이번 시즌 기록
{ const r = J(`(() => { const p = allPlayers().filter(q => q.real && q.real.bbr && ATD.p[q.real.bbr] && q.ss && q.ss.g >= 40).sort((a, c) => c.ss.pts - a.ss.pts)[0]; const R = atRec(p, true);
  return { n: p.name, base: ATD.p[p.real.bbr].N[2], cur: p.ss.pts, tot: R.N[2], g: R.N[0] - ATD.p[p.real.bbr].N[0], sg: p.ss.g }; })()`);
  ok('T2', r.tot === r.base + r.cur && r.g === r.sg, `${r.n}: 실제 통산 ${r.base} + 이번 시즌 ${r.cur} = ${r.tot}점, 경기 +${r.g}`); }

E.ev(`__step(() => G.phase !== 'po')`);
// T3 시즌 줄 [9]: WS·VORP·MVP 점유율·팀 내 WS 비중, MVP 수상자는 점유율이 있다 · 시즌을 마친 뒤에는 이중 집계 없음
{ const r = J(`(() => { const Y = G.year, P = allPlayers().filter(p => p.hist.length && p.hist[p.hist.length - 1][0] === Y && p.hist[p.hist.length - 1][7]), w9 = P.filter(p => p.hist[p.hist.length - 1][9]);
  const mv = G.awv && G.awv.R.mvp[0], mp = mv && findPlayer(mv.id), mh = mp && mp.hist[mp.hist.length - 1][9];
  const q = P.find(p => p.real && p.real.bbr && ATD.p[p.real.bbr]); const R = q ? atRec(q, true) : null, base = q ? ATD.p[q.real.bbr].N[2] : 0;
  const tws = {}; for (const p of w9) { const h = p.hist[p.hist.length - 1]; tws[h[3]] = (tws[h[3]] || 0) + h[9][0]; } const tw = Object.values(tws), avg = tw.reduce((a, b) => a + b, 0) / tw.length;
  return { n: P.length, w9: w9.length, mv: mv ? mv.n : '', sh: mh ? mh[2] : null, dup: R ? R.N[2] - base - q.hist.reduce((a, h) => a + (h[7] ? h[7][2] : 0), 0) : 0, avg: Math.round(avg * 10) / 10 }; })()`);
  ok('T3', r.w9 >= r.n * .9 && r.sh > .4 && r.dup === 0 && r.avg >= 38 && r.avg <= 44, `[9] 있는 선수 ${r.w9}/${r.n} · MVP ${r.mv} 점유율 ${r.sh} · 시즌 뒤 이중 집계 ${r.dup} · 팀 WS 합 평균 ${r.avg}(실제 ≈ 승수 41)`); }

E.ev(`__step(() => G.phase === 'reg' && G.S.day >= 3)`);
// T4 은퇴 보관: 실존 은퇴 선수는 실제+게임 기록으로 정적 자료를 대신하고, 순위에 한 번만 나온다
{ const r = J(`(() => { const A = Object.values(G.atr || {}), real = A.filter(x => x.real), L = atAll(), ks = L.map(x => x.k), dup = ks.length - new Set(ks).size;
  const x = real.sort((a, c) => c.sc - a.sc)[0], st = x && ATD.p[x.k];
  return { n: A.length, real: real.length, dup, top: x ? [x.n, x.N[2], st ? st.N[2] : 0, x.gy] : null }; })()`);
  ok('T4', r.n >= 5 && r.real >= 3 && r.dup === 0 && r.top && r.top[1] > r.top[2] && r.top[3] >= 1, `은퇴 보관 ${r.n}명(실존 ${r.real}) · 중복 ${r.dup} · 예: ${r.top ? `${r.top[0]} 통산 ${r.top[1]}점(실제 ${r.top[2]} + 게임 ${r.top[3]}시즌)` : '-'}`); }

// T5 소식: 통산 기록·역대 순위 소식이 나오되 너무 많지 않다(시즌당 25건 이하)
{ const r = J(`(() => { const N = G.news.filter(n => /\\[통산 기록\\]|\\[역대 (기록|순위)\\]/.test(n.txt)); return { n: N.length, ex: N.slice(0, 3).map(n => n.txt.slice(0, 70)) }; })()`);
  ok('T5', r.n >= 1 && r.n <= 25, `소식 ${r.n}건: ${r.ex.join(' / ')}`); }

// T6 결과 불변: 역대 기록 갈래를 모두 끈 같은 시드와 정규시즌 주 난수·성적이 같다
{ const E2 = mk(); E2.ev(`previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true; atDay = () => {}; atGameRec = () => {}; atSeasonEnd = () => {}; atRetire = () => {}; atHistX = () => null; __step(() => G.phase === 'reg' && G.year === 1 && G.S.day >= 30);`);
  const E3 = mk(); E3.ev(`previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true; __step(() => G.phase === 'reg' && G.year === 1 && G.S.day >= 30);`);
  const a = JSON.parse(E3.ev(`JSON.stringify({ rng: RNG.s, rec: G.S.rec, ch: G.champs })`)), b = JSON.parse(E2.ev(`JSON.stringify({ rng: RNG.s, rec: G.S.rec, ch: G.champs })`));
  ok('T6', a.rng === b.rng && JSON.stringify(a.rec) === JSON.stringify(b.rec) && JSON.stringify(a.ch) === JSON.stringify(b.ch), `주 난수 같음 ${a.rng === b.rng} · 둘째 시즌 30일 성적·우승 같음`); }

// T7 한 경기 기록(게임 경기): 정규·플레이오프 각 부문 10개까지, 큰 값부터
{ const r = J(`(() => { const A = G.atg || { r: {}, p: {} }; const okL = L => L && L.length <= 10 && L.every((e, i) => i === 0 || L[i - 1][1] >= e[1]); return { r: (A.r.pts || []).length, p: (A.p.pts || []).length, top: A.r.pts && A.r.pts[0], ok: ['pts', 'reb', 'ast'].every(k => okL(A.r[k]) && okL(A.p[k])) }; })()`);
  ok('T7', r.r === 10 && r.p === 10 && r.ok && r.top[1] >= 45, `정규 ${r.r}개 · 플레이오프 ${r.p}개 · 최다 득점 ${r.top ? r.top[6] + ' ' + r.top[1] + '점' : '-'}`); }

process.exit(fail ? 1 : 0);
