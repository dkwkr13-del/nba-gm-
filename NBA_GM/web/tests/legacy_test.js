// 레전드 은퇴 시즌(legacy.js, 2026-12-19): 예고·페어웰 투어·올스타 특별 선발·마지막 홈경기·번복·영구결번·명예의 전당·우리 구단 선택
// 실행: node NBA_GM/web/tests/legacy_test.js   (먼저 python3 NBA_GM/web/build.py)
const path = require('path');
const W = path.resolve(__dirname, '..'), { loadCore } = require(path.join(W, 'sim_node.js'));
let fail = 0; const ok = (id, c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + n); if (!c) fail++; };
const mk = () => { const E = loadCore(path.join(W, 'nba_core.js')); E.ev(`globalThis.__step = cond => { let k = 0; while (!cond() && k++ < 8000) { const r = stepOne(); if (r === 'pause') continue; if (!r) { if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } } return k; };`); return E; };
const E = mk(), J = s => JSON.parse(E.ev(`JSON.stringify(${s})`));
E.ev(`previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true;`);

// L1 실제 경력이 명예의 전당 점수에 들어간다(2025-26까지 B-Ref 수상)
{ const r = J(`(() => { const f = n => allPlayers().find(p => p.name === n); const lb = f('LeBron James'), sc = f('Stephen Curry'), rk = allPlayers().find(p => p.real && p.real.yos === 0);
  return { lb: hofPts(lb), sc: hofPts(sc), rk: rk ? hofPts(rk) : 0, leg: !!lgLegend(lb), rkLeg: rk ? !!lgLegend(rk) : false, ten: lgTenure(lb) }; })()`);
  ok('L1', r.lb >= 250 && r.sc >= 120 && r.rk < 10 && r.leg && !r.rkLeg && r.ten.CLE >= 11 && r.ten.LAL >= 7, `르브론 ${r.lb} · 커리 ${r.sc} · 신인 ${r.rk} · 르브론 구단별 ${JSON.stringify(r.ten)}`); }

// 정규시즌 끝까지
E.ev(`__step(() => G.phase === 'po')`);
// L2 예고는 레전드(34세+)만, 방식은 시즌 전·편지·올스타 무렵
{ const r = J(`(() => { const F = Object.values(G.lg.ft).filter(f => f.y === G.year); return { n: F.length, all: F.every(f => { const p = findPlayer(f.id); return p && p.age >= 34 && lgLegend(p) && ['pre', 'letter', 'asg'].includes(f.sty); }), names: F.map(f => f.n + '/' + f.sty) }; })()`);
  ok('L2', r.n >= 1 && r.n <= 5 && r.all, `예고 ${r.n}명: ${r.names.join(', ')}`); }

// L3 페어웰 투어: 원정 도시마다 한 번, 마지막 홈경기 박스, 올스타 특별 선발(뽑히지 않았던 경우)
{ const r = J(`(() => { const F = Object.values(G.lg.ft).filter(f => f.y === G.year), S = G.S; return F.map(f => { const cities = f.v.map(v => v[0]); return { n: f.n, v: f.v.length, uniq: new Set(cities).size === cities.length, home: !cities.includes(f.t), hm: f.hm, as: S.allstar && (S.allstar.E.includes(f.id) || S.allstar.W.includes(f.id)) }; }); })()`);
  const late = r.filter(x => x.hm);
  ok('L3', r.length && r.every(x => x.uniq && x.home && x.v <= 29 && x.as) && late.length && late.every(x => x.hm.ln.min >= 34), r.map(x => `${x.n} 원정 ${x.v}곳 · 올스타 ${x.as} · 마지막 홈 ${x.hm ? x.hm.ln.min + '분 ' + x.hm.ln.pts + '점 야투 ' + x.hm.ln.fga : '-'}`).join(' / ')); }

// L4 마지막 홈경기만 바뀐다: 레전드 출전 보정을 끈 같은 시드와 정규시즌 주 난수·성적 비교
{ const E2 = mk(); E2.ev(`previewLeague(11, 'real'); newGame(4, 11, 'fixed'); G.easy = true; lgMins = (S, t, a, m) => m; lgUsg = () => {}; lgHomePid = () => null; __step(() => G.phase === 'po');`);
  const a = J(`({ rng: RNG.s, rec: G.S.rec })`), b = JSON.parse(E2.ev(`JSON.stringify({ rng: RNG.s, rec: G.S.rec })`));
  const hmT = J(`Object.values(G.lg.ft).filter(f => f.y === G.year && f.hm).map(f => [f.t, f.hm.opp])`).flat(); let diff = []; for (let t = 0; t < 30; t++) if (a.rec[t][0] !== b.rec[t][0]) diff.push(t);
  ok('L4', a.rng === b.rng && diff.every(t => hmT.includes(t)), `주 난수 같음 ${a.rng === b.rng} · 성적이 달라진 팀 ${diff.length}곳(모두 마지막 홈경기 두 팀: ${diff.every(t => hmT.includes(t))})`); }

// 시즌 끝·은퇴(오프시즌)까지
E.ev(`__step(() => G.phase === 'reg' && G.S.day >= 3)`);
// L5 예고한 선수는 은퇴(번복 제외), 은퇴 기록·영구결번(1~3년 뒤)·명예의 전당 후보(4년 뒤)
{ const r = J(`(() => { const Y = G.year - 1, F = Object.values(G.lg.ft).filter(f => f.y === Y), R = G.lg.ret;
  const gone = F.filter(f => !f.rev).every(f => !allPlayers().some(p => p.id === f.id) && R.some(e => e.id === f.id && e.fw)), rev = F.filter(f => f.rev).every(f => allPlayers().some(p => p.id === f.id));
  const jr = G.lg.jr.filter(j => R.some(e => e.id === j.id && e.y === Y)), jy = jr.every(j => j.y >= Y + 1 && j.y <= Y + 3);
  const hq = G.lg.hq.filter(q => R.some(e => e.id === q.id && e.y === Y)), hy = hq.every(q => q.ey === Y + 4 && q.sp >= 30);
  return { F: F.length, gone, rev, jr: jr.map(j => j.n + '@' + ABBR[j.t]), jy, hq: hq.length, hy, ret: R.filter(e => e.y === Y).length }; })()`);
  ok('L5', r.F && r.gone && r.rev && r.jy && r.hy && r.jr.length >= 1, `예고 ${r.F}명 은퇴 ${r.gone} · 번복자는 현역 ${r.rev} · 은퇴 기록 ${r.ret}명 · 영구결번 예정 ${r.jr.join(', ')} · 헌액 후보 ${r.hq}명`); }

// L6 번복은 드물다(해시 4%) · 같은 상태면 같은 결정
{ const r = J(`(() => { let n = 0; for (let i = 0; i < 5000; i++) { const p = { id: 900000 + i, fw: { y: G.year }, age: 38 }; if (!lgRetDecide(p, 0, .99, 0)) n++; } return n / 5000; })()`);
  ok('L6', r > .025 && r < .055, `번복 비율 ${(r * 100).toFixed(1)}%`); }

// L7 우리 구단 선택: 마지막 시즌 역할(주전 보장이면 출전 +), 영구결번 결정, 은퇴 뒤 고문 제안
{ const r = J(`(() => { const u = G.user, R = G.teams[u], p = R.slice().sort((a, b) => b.est - a.est)[2]; const keep = { age: p.age, real: p.real };
  p.age = 38; const fake = { as: 10, a1: 6, mvp: 3, y: [] }; const h0 = p.hon; p.hon = Object.assign({ dpoy: 0, a2: 0, a3: 0 }, fake); const lg = !!lgLegend(p);
  G.inbox = []; const was = G.easy; G.easy = false; delete G.lg.ft[p.id]; lgAnnounce(p, u, 'pre'); const m = G.inbox.find(x => x.type === 'lg_role');
  const act = R.slice(0, 8), mins = act.map(() => 30); const i = act.indexOf(p) >= 0 ? act.indexOf(p) : (act[7] = p, 7);
  m && lgByMsg(m, 'star'); const up = lgRoleMins(u, act, mins)[i]; m && lgByMsg(m, 'mentor'); const dn = lgRoleMins(u, act, mins)[i]; const tot = lgRoleMins(u, act, mins).reduce((a, b) => a + b, 0);
  G.inbox = []; lgRetired(p, u); const o = G.inbox.find(x => x.type === 'lg_ofc'), j = G.lg.jr.find(x => x.id === p.id && x.t === u);
  if (o) lgByMsg(o, 'amb'); const amb = G.lg.ofc.some(x => x.id === p.id && x.k === 'amb');
  G.easy = was; Object.assign(p, keep); p.hon = h0; delete G.lg.ft[p.id]; return { lg, msg: !!m, up, dn, tot: Math.round(tot), ofc: !!o, amb, jr: j ? j.st : null }; })()`);
  ok('L7', r.lg && r.msg && r.up > 30 && r.dn < 30 && r.tot === 240 && r.ofc && r.amb && (r.jr === null || r.jr === 'ask'), `역할 결정 메시지 ${r.msg} · 주전 보장 ${r.up}분 · 멘토 ${r.dn}분(합 ${r.tot}) · 고문 제안 ${r.ofc}·홍보대사 ${r.amb} · 영구결번 ${r.jr || '대상 아님'}`); }

// L8 몇 시즌 더: 영구결번식·명예의 전당 발표가 실제 빈도 범위
{ E.ev(`__step(() => G.phase === 'reg' && G.year >= 4 && G.S.day >= 3)`);
  const r = J(`(() => { const L = G.lg, ys = G.year; return { jr: L.jr.filter(j => j.st === 'done').length, hof: L.hof.length, hofY: [...new Set(L.hof.map(h => h.y))], early: L.hof.every(h => { const e = L.ret.find(x => x.id === h.id); return !e || h.y >= e.y + 4; }), seasons: ys, ft: Object.keys(L.ft).length }; })()`);
  ok('L8', r.jr >= 3 && r.jr <= 20 && r.early && r.ft <= 12, `${r.seasons}시즌: 영구결번식 ${r.jr}건 · 명예의 전당 ${r.hof}명(헌액 해 ${r.hofY.join(',') || '-'}) · 은퇴 4년 전 헌액 없음 ${r.early} · 페어웰 투어 ${r.ft}명`); }

console.log(fail ? `FAIL ${fail}` : 'ALL PASS'); process.exit(fail ? 1 : 0);
