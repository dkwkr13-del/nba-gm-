// 생년월일·신체(bio.js, 2026-12-19): 실제 생년월일·시즌 나이 일치, 생성 선수 날짜, 드래프트 자격, 옛 세이브 채우기, 카드 한 줄, 신체 효과(엔진) 평균
// 실행: node NBA_GM/web/tests/bio_test.js   (먼저 python3 NBA_GM/web/build.py)
const path = require('path'); const S = require(path.join(__dirname, '../sim_node.js')); const E = S.loadCore(path.join(__dirname, '../nba_core.js'));
require('vm').runInContext(require('fs').readFileSync(path.join(__dirname, '../cards.js'), 'utf8'), E.ctx);   /* bioLine(카드 한 줄)은 화면 파일 cards.js(2026-12-19 완전 분리 1단계) */
const out = [], ok = (id, c, n) => { out.push([id, !!c, n || '']); };
E.ev(`previewLeague(7, 'real'); newGame(4, 7, 'fixed');`);
const chk = () => JSON.parse(E.ev(`JSON.stringify((() => { const all = []; for (const t in G.teams) all.push(...G.teams[t]); for (const t in G.tw) all.push(...G.tw[t]); all.push(...G.fa, ...(G.scout || []));
  let bad = 0, none = 0; const Sy = 2027 + G.year; for (const p of all) { const b = bdOf(p); if (!b) { none++; continue; } if (bioAgeOn(b, Sy, 2, 1) !== p.age) bad++; }
  const inel = (G.scout || []).filter(p => p.draftYear === G.year && bioAgeOn(bdOf(p), Sy, 12, 31) < 19).length;
  return { n: all.length, bad, none, inel }; })())`));
{ const r = chk(); ok('B1', r.bad === 0 && r.none === 0 && r.n > 700, `시작: ${r.n}명 중 날짜 없음 ${r.none}·시즌 나이 불일치 ${r.bad}`); ok('B2', r.inel === 0, `드래프트 자격(12월 31일까지 만 19세) 위반 ${r.inel}`); }
{ const r = JSON.parse(E.ev(`JSON.stringify((() => { const f = n => [...Object.values(G.teams).flat(), ...G.fa].find(p => p.name === n);
    const a = f('Payton Pritchard'), b = f('Nikola Jokić'), c = f('Bruce Brown'); return { a: a && bdOf(a), aE: a && bdEst(a), b: b && bodyOf(b), c: c && [bdOf(c), c.age] }; })())`));
  ok('B3', r.a === '1998-01-28' && !r.aE, `실제 생년월일(Pritchard ${r.a})`);
  ok('B4', r.b && r.b.wsS !== 'est' && r.b.ws > 215, `실측 윙스팬(요키치 ${r.b && r.b.ws} · ${r.b && r.b.wsS})`);
  ok('B5', r.c && r.c[0] === '1996-08-15' && r.c[1] === 30, `FA 나이 생년월일 기준(Bruce Brown ${r.c})`); }
{ const r = JSON.parse(E.ev(`JSON.stringify((() => { const p = G.teams[0][0], b0 = bdOf(p); delete p.real.bd; delete p.real.ws; bioFill(); const q = G.scout[0], l = bioLine(q);
    return { same: bdOf(p) === b0, ws: !!p.real.ws || bodyOf(p).wsS === 'est', line: /생년월일/.test(l) && /윙스팬/.test(l) }; })())`));
  ok('B6', r.same && r.ws, '옛 세이브: 원자료에서 생년월일·윙스팬 다시 채움'); ok('B7', r.line, '카드 한 줄(생년월일·키·윙스팬)'); }
S.runSeasons(E, { seed: 7, team: 4, seasons: 2 });
{ const r = chk(); ok('B8', r.bad === 0 && r.inel === 0, `2시즌 뒤: ${r.n}명 시즌 나이 불일치 ${r.bad}·자격 위반 ${r.inel}`); }
{ const r = JSON.parse(E.ev(`JSON.stringify((() => { let n = 0, sL = 0; for (const t in G.teams) for (const p of G.teams[t].slice(0, 8)) { const b = pxBody(p); n++; sL += b.dL; } return { mL: sL / n }; })())`));
  ok('B9', Math.abs(r.mL) < 3, `주전급 길이 편차 평균 ${r.mL.toFixed(2)}cm(포지션 평균 기준 0 근처)`); }
// B10~B12 체격은 OVR에 닿지 않는다(사용자 규칙 2026-12-19): 체격 자료를 지운 리그와 OVR·추정·잠재·아키타입·트레이드 가치·성장 결과가 같다
{ const snap = code => JSON.parse(E.ev(`JSON.stringify((() => { ${code}; previewLeague(31, 'real'); newGame(4, 31, 'fixed'); const all = [...Object.values(G.teams).flat(), ...G.fa, ...G.scout];
    const v = all.map(p => [p.name, p.ovr, p.est, p.peak, p.arch]), w = all.map(p => vpCls(p.arch) === '3D' || vpCls(p.arch) === 'BIGW' ? null : +tradeValue(p).toFixed(4));
    const C = JSON.parse(JSON.stringify(all.slice(0, 120))), rs = RNG.s; C.forEach(p => grow(p)); const g = C.map(p => [p.ovr, p.peak, p.est]); RNG.s = rs; return { v, g, w }; })())`));
  const A = snap(''), B = snap(`globalThis.__b = bodyOf; globalThis.__c = cmbBody; bodyOf = () => null; cmbBody = p => (p.body = { ht: 200, ws: 210, reach: 265, wt: 100, hand: 22, list: 205 });
    for (const ab in REALDATA.teams) for (const d of REALDATA.teams[ab].players) { d._ws = d.ws; delete d.ws; } for (const d of REALDATA.fa) { d._ws = d.ws; delete d.ws; }`);
  E.ev(`bodyOf = globalThis.__b; cmbBody = globalThis.__c; for (const ab in REALDATA.teams) for (const d of REALDATA.teams[ab].players) if (d._ws) d.ws = d._ws; for (const d of REALDATA.fa) if (d._ws) d.ws = d._ws;`);
  const dv = A.v.filter((x, i) => JSON.stringify(x) !== JSON.stringify(B.v[i])).length, dg = A.g.filter((x, i) => JSON.stringify(x) !== JSON.stringify(B.g[i])).length;
  const dw = A.w.filter((x, i) => x !== B.w[i]).length;
  ok('B10', dv === 0 && A.v.length > 700, `체격 없앤 리그와 OVR·추정·잠재·아키타입 다른 선수 ${dv}명 / ${A.v.length}`);
  ok('B10b', dw === 0, `체격이 가치에 닿는 건 윙(3&D·빅윙) 길이 몫뿐: 그 밖 선수 트레이드 가치 다른 선수 ${dw}명`);
  ok('B11', dg === 0, `성장 1회 결과 다른 선수 ${dg}명 / ${A.g.length}`); }
{ const r = JSON.parse(E.ev(`JSON.stringify((() => { previewLeague(55, 'real'); newGame(4, 55, 'fixed'); let n = 0, m = 0, k = 0; for (let y = 0; y < 6; y++) { const c = makeClass(y); for (const p of c) { const b = cmbBody(p); n++; if (b.mut) m++; if (b.brk) k++; } } return { n, m, k }; })())`));
  ok('B12', r.m / r.n > .01 && r.m / r.n < .07 && r.k / r.n > .01 && r.k / r.n < .07, `생성 후보 ${r.n}명: 윙스팬 돌연변이 ${(100 * r.m / r.n).toFixed(1)}% · 틀 깨는 키 ${(100 * r.k / r.n).toFixed(1)}%(실제 선수 각 약 3.3%)`); }
// B13~B16 체격 변화 4종: 늦은 키 성장(실제 젊은 선수 포함)·컴바인 등록 vs 실측·비시즌 몸 관리·무거운 선수 부상 배수 — OVR은 그대로
{ const r = JSON.parse(E.ev(`JSON.stringify((() => { previewLeague(77, 'real'); newGame(4, 77, 'fixed'); const all = [...Object.values(G.teams).flat(), ...G.fa];
    const y = all.filter(p => p.age <= 21), o0 = all.map(p => p.ovr + '|' + p.est + '|' + p.peak).join(); all.forEach(p => { p.lastMpg = p.mpg || p.lastMpg || 20; });
    let grew = 0, gy = 0, chg = 0, rot = 0; for (let k = 0; k < 4; k++) { G.year = k; bioOffseason(); }
    for (const p of y) if (p.bAdj && p.bAdj.ht > 0) grew++; for (const p of all) { if (p.bChg) chg++; }
    const real = y.filter(p => p.real && p.bAdj && p.bAdj.ht > 0).length, o1 = all.map(p => p.ovr + '|' + p.est + '|' + p.peak).join();
    const c = makeClass(5), L = c.map(p => { const B = cmbBody(p); return B.list - B.ht; }), mL = L.reduce((a, b) => a + b, 0) / L.length;
    const im = all.map(p => bioInjMul(p) / (p.durM || 1)), dm = all.map(p => p.durM || 1), heavy = all.filter(p => bioBMI(p) > 27).length;
    return { young: y.length, grew, real, chg, n: all.length, same: o0 === o1, mL, imMax: Math.max(...im), imMin: Math.min(...im), dMin: Math.min(...dm), dMax: Math.max(...dm), heavy, bpos: all.filter(p => p.bPos).length }; })())`));
  ok('B13', r.grew > 0 && r.real > 0 && r.grew / r.young < .45, `21세 이하 ${r.young}명 중 4오프시즌 동안 키가 큰 선수 ${r.grew}명(실제 선수 ${r.real}명) · 경기 포지션이 바뀐 선수 ${r.bpos}명`);
  ok('B14', Math.abs(r.mL - 2.76) < .6, `생성 후보 학교 등록 키 − 맨발 실측 평균 ${r.mL.toFixed(2)}cm(실제 2.76)`);
  ok('B15', r.chg / r.n > .1 && r.chg / r.n < .35 && r.same, `4오프시즌 몸 관리 소식 ${r.chg}명 / ${r.n} · OVR·추정·잠재 그대로 ${r.same}`);
  ok('B16', r.imMin === 1 && r.imMax <= 1.1 && r.heavy > 0 && r.dMin >= .75 && r.dMax <= 1.4, `체격 부상 배수 ${r.imMin}~${r.imMax.toFixed(3)} · BMI 27 초과 ${r.heavy}명 · 실제 결장 기록 내구성 배수 ${r.dMin}~${r.dMax}`); }
// B17 역할·체격 가치 프리미엄: OVR 그대로, 가치만 — 같은 OVR이면 3&D 윙 > 기타, 긴 윙 > 짧은 윙, 림 프로텍터는 시장대로 낮게
{ const r = JSON.parse(E.ev(`JSON.stringify((() => { previewLeague(9, 'real'); newGame(4, 9, 'fixed'); const all = [...Object.values(G.teams).flat()];
    const mk = (arch, ws) => { const p = Object.assign(JSON.parse(JSON.stringify(all.find(q => q.real && q.real.pos === 'SF'))), { arch, ovr: 80, est: 80, peak: 80, age: 27, sal: 20, years: 3 }); p.real = Object.assign({}, p.real, { ht: 201, wt: 98, ws, pos: 'SF' }); return p; };
    const tv = p => tradeValue(p), a = tv(mk('AS-01', 214)), b = tv(mk('AS-07', 214)), c = tv(mk('AS-01', 224)), d = tv(mk('AS-09', 214)), mb = all.find(p => p.name === 'Mikal Bridges');
    return { a, b, c, d, mb: mb ? [mb.est, +valPrem(mb).toFixed(2)] : null }; })())`));
  ok('B17', r.a > r.b && r.c > r.a && r.d < r.b, `같은 OVR 80 가치: 3&D 윙 ${r.a.toFixed(1)} > 기타 ${r.b.toFixed(1)} · 긴 3&D ${r.c.toFixed(1)} · 림 프로텍터 ${r.d.toFixed(1)} · 미칼 브리지스 추정 ${r.mb && r.mb[0]} + 프리미엄 ${r.mb && r.mb[1]}`); }
let f = 0; for (const [id, c, n] of out) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
console.log(`${out.length - f}/${out.length} 통과`); process.exit(f ? 1 : 0);
