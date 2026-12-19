// 시즌 수상 — 기자 100명 투표(awards.js, 2026-12-19)
// 실행: node NBA_GM/web/tests/awards_test.js   (먼저 python3 NBA_GM/web/build.py)
const path = require('path');
const W = path.resolve(__dirname, '..'), { loadCore } = require(path.join(W, 'sim_node.js'));
let fail = 0; const ok = (id, c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n); if (!c) fail++; };
const E = loadCore(path.join(W, 'nba_core.js')), ev = E.ev;
const J = s => JSON.parse(ev(`JSON.stringify(${s})`));
ev(`previewLeague(23, 'real'); newGame(4, 23, 'fixed'); G.easy = true;
  globalThis.__step = cond => { let k = 0; while (!cond() && k++ < 6000) { const r = stepOne(); if (r === 'pause') continue; if (!r) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } } return k; };`);

// 정규시즌 끝까지
ev(`__step(() => G.phase === 'po')`);
// A1 공개 기록이 쌓였다: +/-·클러치·수비 상대 야투·팀 득실·클러치 전적
{ const r = J(`(() => { const L = allPlayers().filter(p => p.ss && p.ss.g >= 40); const pm = L.reduce((a, p) => a + (p.ss.pm || 0), 0), cg = L.filter(p => p.ss.cg > 0).length, df = L.filter(p => p.ss.dfa > 50).length;
  const S = G.S, tp = S.tp.reduce((a, x) => a + x[0] - x[1], 0), tg = S.tp.reduce((a, x) => a + x[2], 0), cl = S.clr.reduce((a, x) => a + x[0] + x[1], 0); return { n: L.length, pm, cg, df, tp, tg, cl }; })()`);
  ok('A1', r.cg > 150 && r.df > 150 && r.tp === 0 && r.tg === 2460 && r.cl > 600 && r.cl < 2460, `40경기+ ${r.n}명 · 클러치 출전 ${r.cg}명 · 수비 추적 ${r.df}명 · 팀 득실 합 ${r.tp} · 팀 경기 ${r.tg} · 클러치 경기(팀) ${r.cl}`); }

// A2 투표가 끝났다: 기자 100명 배점 합이 실제 배점과 같다
{ const r = J(`(() => { const V = G.awv, s = k => V.R[k].reduce((a, x) => a + x.pts, 0), t = k => V[k].flat().reduce((a, x) => a + x.pts, 0) + (k === 'an' ? V.anx.reduce((a, x) => a + x.pts, 0) : 0);
  return { y: V.y === G.year, mvp: s('mvp'), dpoy: s('dpoy'), roy: s('roy'), coy: s('coy'), an: t('an'), an15: V.an.flat().length, ad10: V.ad.flat().length, ar10: V.ar.flat().length, p1: V.R.mvp.reduce((a, x) => a + x.p1, 0), sh: V.R.mvp[0].sh }; })()`);
  ok('A2', r.y && r.mvp <= 2600 && r.mvp >= 2500 && r.dpoy <= 900 && r.dpoy >= 850 && r.roy <= 900 && r.coy <= 900 && r.coy >= 850 && r.p1 === 100 && r.an15 === 15 && r.ad10 === 10 && r.ar10 === 10 && r.sh > .4 && r.sh <= 1,
    `MVP 배점 합 ${r.mvp}/2600(상위 15명) · 1위 표 합 ${r.p1} · 수비수 ${r.dpoy}/900 · 신인 ${r.roy} · 감독 ${r.coy} · 올NBA ${r.an15}명 · 올디펜시브 ${r.ad10} · 올루키 ${r.ar10} · MVP 득표율 ${r.sh}`); }

// A3 자격: 65경기 상은 자격자, 신인왕은 신인, 식스맨은 벤치 출전이 더 많은 선수
{ const r = J(`(() => { const V = G.awv, P = id => findPlayer(id), e = k => V.R[k].every(x => awElig(P(x.id)));
  return { mvp: e('mvp'), dpoy: e('dpoy'), mip: e('mip'), cpoy: e('cpoy'), an: V.an.flat().every(x => awElig(P(x.id))), ad: V.ad.flat().every(x => awElig(P(x.id))),
    roy: V.R.roy.every(x => P(x.id).draftYear === G.year - 1), smoy: V.R.smoy.every(x => { const s = P(x.id).ss; return s.g - (s.gs || 0) > (s.gs || 0); }) }; })()`);
  ok('A3', Object.values(r).every(Boolean), JSON.stringify(r)); }

// A4 숨은 능력치는 보지 않는다: OVR·세부 능력치·숨은 기여를 모두 흔들어도 같은 결과 / 같은 상태면 같은 결과
{ const r = J(`(() => { const V0 = JSON.stringify(G.awv.R) + JSON.stringify(G.awv.an); const keep = allPlayers().map(p => [p, p.ovr, p.est, p.imp, p.at && p.at.slice()]);
  for (const [p] of keep) { p.ovr = 40 + (p.id * 7) % 50; p.est = p.ovr; if (p.imp != null) p.imp = -p.imp; if (p.at) p.at = p.at.map(v => 100 - v); }
  delete G.awv; awvVote(); const V1 = JSON.stringify(G.awv.R) + JSON.stringify(G.awv.an);
  for (const [p, o, e, i, a] of keep) { p.ovr = o; p.est = e; if (i != null) p.imp = i; if (a) p.at = a; } delete G.awv; awvVote(); const V2 = JSON.stringify(G.awv.R) + JSON.stringify(G.awv.an); return { same: V0 === V1, again: V0 === V2 }; })()`);
  ok('A4', r.same && r.again, `능력치를 바꿔도 같은 투표 ${r.same} · 다시 해도 같음 ${r.again}`); }

// A5 시즌 중 상: 이주의 선수(동·서, 2경기+)·이달의 선수·이달의 신인·MVP 래더·경쟁 순위
{ const r = J(`(() => { const A = G.S.awp || [], w = A.filter(x => x.k === 'w'), m = A.filter(x => x.k === 'm'), N = G.news.map(n => n.txt);
  return { w: w.length, m: m.length, ml: m.map(x => x.lb), conf: w.every(x => (!x.E || conf(x.E.t) === 'E') && (!x.W || conf(x.W.t) === 'W')), rk: m.filter(x => x.rE || x.rW).length,
    lad: G.S.aws.nl, race: G.S.aws.nr, awl: !!G.S.awl && G.S.awl.mvp.length === 5 }; })()`);
  ok('A5', r.w >= 22 && r.w <= 27 && r.m === 5 && r.conf && r.rk >= 4 && r.lad >= 8 && r.race >= 3 && r.awl, `이주 ${r.w}회 · 이달 ${r.m}회(${r.ml.join(',')}) · 이달의 신인 ${r.rk} · 래더 소식 ${r.lad} · 경쟁 현황 ${r.race} · 컨퍼런스 맞음 ${r.conf}`); }

// A6 발표: 플레이오프 시작 전엔 없고, 진행하면서 실제 순서대로, MVP는 올NBA보다 먼저
{ const n0 = J(`G.news.filter(n => /^🏅 (MVP|올해의|신인왕|기량발전상|올NBA)/.test(n.txt)).length`);
  ev(`__step(() => G.phase !== 'po')`);
  const r = J(`(() => { const N = G.news.map(n => n.txt), i = re => N.findIndex(t => re.test(t)); return { cl: i(/^🏅 올해의 클러치/), sm: i(/^🏅 올해의 식스맨/), dp: i(/^🏅 올해의 수비수/), roy: i(/^🏅 신인왕/), mvp: i(/^🏅 MVP:/), an: i(/^🏅 올NBA 발표/), rv: (G.awvLast || {}).rv }; })()`);
  ok('A6', n0 === 0 && r.cl >= 0 && r.sm >= 0 && r.cl < r.dp && r.dp < r.roy && r.roy < r.mvp && r.mvp < r.an && r.rv === 8, `플레이오프 전 발표 ${n0} · 순서(소식 위치) 클러치 ${r.cl} < 수비수 ${r.dp} < 신인왕 ${r.roy} < MVP ${r.mvp} < 올NBA ${r.an}`); }

// A7 수상 기록(p.hon)·역대 수상·슈퍼맥스 기준(desAward)
{ const r = J(`(() => { const V = G.awvLast, y = V.y, P = id => findPlayer(id), has = (id, k) => { const p = P(id); return !!(p && p.hon && p.hon.y.some(e => e.y === y && e.k === k)); };
  const an = V.an.every((T, i) => T.every(x => has(x.id, 'a' + (i + 1)))), ad = V.ad.every((T, i) => T.every(x => has(x.id, 'ad' + (i + 1)))), ar = V.ar.every((T, i) => T.every(x => has(x.id, 'ar' + (i + 1))));
  const G0 = G.year; G.year = y + 1; const des = V.an.flat().filter(x => P(x.id) && desAward(P(x.id))).length; G.year = G0;
  const h = G.awh[G.awh.length - 1]; return { mvp: has(V.R.mvp[0].id, 'mvp'), smoy: has(V.R.smoy[0].id, 'smoy'), cpoy: has(V.R.cpoy[0].id, 'cpoy'), an, ad, ar, des, awh: h && h.y === y && h.mvp.id === V.R.mvp[0].id, aw: G.awardsLast.MVP === V.R.mvp[0].id && G.awardsLast.식스맨 === V.R.smoy[0].id,
    hof: hofPts(P(V.R.mvp[0].id)) >= 10, card: honText(P(V.R.mvp[0].id)).includes('MVP') }; })()`);
  ok('A7', Object.entries(r).every(([k, v]) => k === 'des' ? v === 15 : v), JSON.stringify(r)); }

// A8 수상 보너스 조항: 가능성만큼 연봉 양보, 달성하면 지급, 직전 시즌 달성이면 캡 포함
{ const r = J(`(() => { const V = G.awvLast, w = findPlayer(V.an[0][0].id), q = allPlayers().filter(p => !(p.hon && p.hon.y.some(e => e.y === V.y && /^a[123]$/.test(e.k))) && p.est < 70)[0];
  const T0 = negTerms(10, 3, '', 0, 0, ''), T1 = negTerms(10, 3, '', 0, 0, 'an:15');
  const y = G.year; G.year = V.y + 1; const c1 = incChance(w, 'an'), c0 = incChance(q, 'an'); const lk = (w.inc = { k: 'an', pct: 10, end: G.year + 2, src: 't' }, incLikely(w)), cap = incCap(w.team); delete w.inc; G.year = y;
  G.year = V.y; w.inc = { k: 'an', pct: 10, end: V.y + 1, src: 't' }; incSeason(); const paid = (w.inc.paid || []).includes(V.y) && G.news.slice(-5).some(n => /수상 보너스 달성/.test(n.txt)); delete w.inc; G.year = y;
  return { ib: T1.ib && T1.ib.k === 'an' && T1.ib.pct === 15, none: T0.ib === null, c1, c0, lk, cap: +cap.toFixed(3), sal: +(w.sal * .1).toFixed(3), paid }; })()`);
  ok('A8', r.ib && r.none && r.c1 >= .6 && r.c0 < .1 && r.lk && Math.abs(r.cap - r.sal) < 1e-6 && r.paid, `조항 ${r.ib} · 가능성(올NBA 선수 ${r.c1.toFixed(2)} / 평범한 선수 ${r.c0.toFixed(2)}) · 가능성 높음 ${r.lk} 캡 ${r.cap}=${r.sal} · 지급 ${r.paid}`); }

// A9 옛 저장(수상 기록 필드 없음)을 시즌 중에 이어 해도 오류 없이 수상이 나온다
{ ev(`__step(() => G.phase === 'reg' && G.S && G.S.day >= 30)`);
  const r = J(`(() => { const S = G.S; delete S.tp; delete S.clr; delete S.st0; delete S.aws; delete S.awl; delete S.awp; delete G.awh; delete G.awvLast; delete G.awv;
    for (const p of allPlayers()) { if (p.ss) for (const k of ['pm', 'cg', 'cp', 'cfa', 'cfm', 'cpm', 'dfa', 'dfm', 'dfx']) delete p.ss[k]; delete p.advH; }
    let err = null; try { __step(() => G.phase !== 'reg' && G.phase !== 'po'); } catch (e) { err = String(e); } const V = G.awvLast;
    return { err, ok: !!V && V.R.mvp.length > 0 && V.an.flat().length === 15, tg: S.tp ? S.tp[0][2] : null }; })()`);
  ok('A9', !r.err && r.ok, `오류 ${r.err || '없음'} · 수상 ${r.ok} · 불러온 뒤 센 팀 경기 ${r.tg}`); }

console.log(fail ? `FAIL ${fail}` : 'ALL PASS'); process.exit(fail ? 1 : 0);
