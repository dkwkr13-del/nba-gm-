/* 역대 통산 기록·GOAT 순위 (2026-12-19) — 룰_시즌수상 §18-G
   실제 자료(alltime.js, B-Ref 1946-47~2025-26 정규시즌) + 게임 시즌(p.hist [7] 정규 · [8] 플레이오프 · [9] 고급 지표)을 이어 붙인다.
   - 공식 통산 순위는 NBA(BAA 포함)만 센다. ABA는 따로 두고 GOAT 점수에만 넣는다.
   - 게임에서 은퇴한 선수는 G.atr에 통산 기록을 남긴다(실존 선수는 실제 기록과 합친 값으로 정적 자료를 대신한다).
   - 표시·소식 전용: 경기 결과·AI 판단에 쓰지 않고, 난수를 쓰지 않는다(같은 시드 결과 그대로).
   - GOAT 점수: 통산 WS·전성기(시즌 WS 상위 5)·MVP 득표 점유율·수상·반지(그 시즌 팀 내 WS 비중으로 무게). 가중치는 ESPN NBA 75(2022)·디 애슬레틱 Top 75 등
     실제 역대 순위의 상위권과 맞도록 손으로 맞춘 추정(상위 10명 중 10명 일치, 상위 20명 중 17명 일치 — 시작 때 조던 1위 343.5·르브론 2위 335.3). */
const AT_W = { w: .13, wa: .8, pk: .9, m: 8, mvp: 4, fmvp: 7, rw: 6, a1: 3.5, a2: 2.2, a3: 1.2, d1: .8, d2: .4, as: .6, dpoy: 2, scor: .8, amvp: 2, aa1: 1.5, aa2: .8, aas: .3 };
/* alltime.js 칸(ATD.f): g mp pts trb ast stl blk tov x3p fg fga ft fta x3pa gs ← 게임 HX_F: g min pts reb ast stl blk tov fgm fga tpm tpa ftm fta gs */
const AT_HX = [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 8, 13, 11, 12, 14];
const AT_SS = ['g', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'tpm', 'fgm', 'fga', 'ftm', 'fta', 'tpa', 'gs'];   /* AT 칸 → p.ss 이름 */
const AT_CAT = { g: [0, '경기'], mp: [1, '출전 시간'], pts: [2, '득점'], trb: [3, '리바운드'], ast: [4, '어시스트'], stl: [5, '스틸'], blk: [6, '블록'], tov: [7, '턴오버'], x3p: [8, '3점 성공'], ft: [11, '자유투 성공'] };
const AT_MS = { pts: [10000, 15000, 20000, 25000, 30000, 35000, 40000, 45000, 50000], trb: [10000, 12500, 15000, 17500, 20000], ast: [5000, 7500, 10000, 12500, 15000],
  stl: [1500, 2000, 2500, 3000], blk: [1500, 2000, 2500, 3000], x3p: [1500, 2000, 2500, 3000, 3500, 4000, 4500, 5000], g: [1000, 1250, 1500] };
const atZ = () => Array(15).fill(0);
const atYr = y => 2027 + y;   /* 게임 시즌 y → 시즌 끝 연도(실제 자료와 같은 표기) */
const atHon = { mvp: 'mvp', fmvp: 'fmvp', dpoy: 'dpoy', roy: 'roy', smoy: 'smoy', mip: 'mip', scor: 'scor', a1: 'a1', a2: 'a2', a3: 'a3', ad1: 'd1', ad2: 'd2', as: 'as' };
let AT_ST = null;   /* 정적 자료 → 기록 객체(한 번만) */
function atStatic() {
  if (AT_ST) return AT_ST; AT_ST = {}; if (typeof ATD === 'undefined') return AT_ST;
  for (const k in ATD.p) { const d = ATD.p[k]; AT_ST[k] = { k, n: d.n, f: d.f, t: d.t, act: false, N: d.N, A: d.A || null, w: d.w, wa: d.wa || 0, v: d.v, pk: d.pk, m: d.m, rw: d.rw, x: d.x || {}, h: d.h || 0, po: null, gy: 0 }; }
  return AT_ST;
}
const atKey = p => (p.real && p.real.bbr) || 'g' + p.id;
/* 시즌 줄(정규·PO)을 AT 칸으로 더한다 */
function atAdd(N, ln) { if (!ln) return; for (let i = 0; i < ln.length && i < 15; i++) N[AT_HX[i]] += ln[i] || 0; }
function atSsAdd(N, s) { if (!s || !s.g) return; for (let i = 0; i < 15; i++) N[i] += s[AT_SS[i]] || 0; }
/* 게임 속 선수의 통산 기록(실제 + 게임 시즌). live: 진행 중 시즌(p.ss·p.ps)도 더한다 */
function atRec(p, live) {
  const k = atKey(p), b = p.real && p.real.bbr ? atStatic()[p.real.bbr] : null, H = p.hist || [];
  const N = b ? b.N.slice() : atZ(), po = atZ(), x = Object.assign({}, b ? b.x : {}); let w = b ? b.w : 0, v = b ? b.v : 0, m = b ? b.m : 0, rw = b ? b.rw : 0; const pk = b ? b.pk.slice() : [];
  let gy = 0, f = b ? b.f : null, t = b ? b.t : null;
  for (const h of H) {
    if (!h[7]) continue; gy++; atAdd(N, h[7]); atAdd(po, h[8]); const y = atYr(h[0]); if (f == null) f = y; t = y;
    const a = h[9]; if (a) { w += a[0]; v += a[1]; m += a[2]; pk.push(a[0]); }
    if (G.champs && G.champs.some(c => c.y === seasonLabel(h[0]) && c.t === h[3])) { x.ring = (x.ring || 0) + 1; rw += a ? clamp(a[3] / .7, 0, 1) : .5; }
  }
  const cur = !(H.length && H[H.length - 1][0] === G.year);
  if (live && cur && p.ss && p.ss.g) { atSsAdd(N, p.ss); if (f == null) f = atYr(G.year); t = atYr(G.year); }
  if (live && cur && p.ps) for (const r of p.ps) atSsAdd(po, r);
  const hn = p.hon || {}; for (const q in atHon) if (hn[q]) x[atHon[q]] = (x[atHon[q]] || 0) + hn[q];
  pk.sort((a2, b2) => b2 - a2);
  return { k, pid: p.id, n: p.name, f: f == null ? atYr(G.year) : f, t: t == null ? atYr(G.year) : t, act: true, tm: p.team, N, A: b ? b.A : null, w: +w.toFixed(1), wa: b ? b.wa : 0, v: +v.toFixed(1), pk: pk.slice(0, 5), m: +m.toFixed(3), rw: +rw.toFixed(2), x, h: b ? b.h : 0, po, gy, real: !!b };
}
function atScore(r) {
  const W = AT_W, x = r.x || {}, wa = r.wa || 0; let s = W.w * (r.w - wa + W.wa * wa) + W.pk * r.pk.slice(0, 5).reduce((a, b) => a + b, 0) + W.m * r.m + W.rw * r.rw;
  for (const q of ['mvp', 'fmvp', 'a1', 'a2', 'a3', 'd1', 'd2', 'dpoy', 'scor', 'amvp', 'aa1', 'aa2', 'aas', 'as']) s += (W[q] || 0) * (x[q] || 0);
  return Math.round(s * 10) / 10;
}
/* 은퇴 기록 보관(legacy.js lgRetired에서 부른다) — 실존 선수이거나 통산 기록이 남을 만한 선수만 */
function atRetire(p) {
  if (!G) return; const r = atRec(p, false); r.act = false; r.tm = null; r.ry = G.year; delete r.pid;
  const big = r.real || r.N[2] >= 8000 || r.w >= 30 || ['mvp', 'fmvp', 'a1', 'a2', 'a3', 'dpoy', 'as'].some(q => r.x[q]) || r.gy >= 12;
  if (!big) return; r.sc = atScore(r); (G.atr = G.atr || {})[r.k] = r; AT_C = null;
}
/* 모든 기록: 정적(실제) + 게임 속 선수 + 게임에서 은퇴한 선수. 하루 단위로 캐시 */
let AT_C = null;
engCache('AT_C', () => AT_C, v => { AT_C = v; });
function atAll() {
  const ck = `${G.lseed}|${G.year}|${G.phase}|${G.S ? G.S.day : -1}|${G.po ? G.po.ran || 0 : 0}|${Object.keys(G.atr || {}).length}`; if (AT_C && AT_C.ck === ck && AT_C.g === G) return AT_C.L;
  const M = new Map(), pl = []; for (const t in G.teams) pl.push(...G.teams[t]); for (const t in G.tw || {}) pl.push(...G.tw[t]); pl.push(...(G.fa || []));
  for (const p of pl) { if (!(p.real && p.real.bbr && atStatic()[p.real.bbr]) && !(p.hist || []).some(h => h[7]) && !(p.ss && p.ss.g)) continue; const r = atRec(p, true); if (p.team == null) r.fa = 1; M.set(r.k, r); }
  for (const k in G.atr || {}) if (!M.has(k)) M.set(k, G.atr[k]);
  const S = atStatic(); for (const k in S) if (!M.has(k)) M.set(k, S[k]);
  const L = [...M.values()]; for (const r of L) if (r.sc == null || r.act) r.sc = atScore(r);
  AT_C = { ck, g: G, L }; return L;
}
const atVal = (r, i, po) => (po ? r.po : r.N) ? (po ? r.po : r.N)[i] : 0;
/* 통산 순위: cat(AT_CAT 키 또는 ws·pts_g·trb_g·ast_g·fg·ft3·ft), opt.act 현역만 · opt.po 플레이오프(게임 시즌만) */
function atBoard(cat, opt = {}, L0) {   /* L0: 기록 목록을 직접 줄 때(순위표 다시 짓기) */
  let L = L0 || atAll(); if (opt.act) L = L.filter(r => r.act && !r.fa); if (opt.po) L = L.filter(r => r.po && r.po[0]);
  let val, q = () => true, fmt1 = v => Math.round(v).toLocaleString('en-US');
  const N = r => opt.po ? r.po : r.N;
  if (cat === 'ws') val = r => r.w; else if (cat === 'goat') val = r => r.sc;
  else if (/_g$/.test(cat)) { const i = AT_CAT[cat.slice(0, -2)][0]; val = r => N(r)[i] / Math.max(1, N(r)[0]); q = r => opt.po ? N(r)[0] >= 80 : (N(r)[0] >= 400 || N(r)[2] >= 10000); fmt1 = v => v.toFixed(1); }
  else if (cat === 'fgp') { val = r => N(r)[9] / Math.max(1, N(r)[10]); q = r => N(r)[9] >= (opt.po ? 300 : 2000); fmt1 = v => (v * 100).toFixed(1) + '%'; }
  else if (cat === 'tpp') { val = r => N(r)[8] / Math.max(1, N(r)[13]); q = r => N(r)[8] >= (opt.po ? 50 : 250); fmt1 = v => (v * 100).toFixed(1) + '%'; }
  else if (cat === 'ftp') { val = r => N(r)[11] / Math.max(1, N(r)[12]); q = r => N(r)[11] >= (opt.po ? 150 : 1200); fmt1 = v => (v * 100).toFixed(1) + '%'; }
  else { const i = AT_CAT[cat][0]; val = r => N(r)[i]; }
  const out = L.filter(r => N(r) && q(r)).map(r => ({ r, v: val(r) })).filter(z => z.v > 0).sort((a, b) => b.v - a.v);
  out.forEach((z, i) => { z.rk = i + 1; z.s = fmt1(z.v); }); return out;
}
/* 한 시즌 기록: 실제(ATD.ss) + 게임 시즌(G.ats) */
function atSeasonBoard(cat) {
  const S = atStatic(), A = ((typeof ATD !== 'undefined' && ATD.ss[cat]) || []).map(([k, y, v, tm]) => ({ k, n: S[k] ? S[k].n : k, y, v, tm, real: 1 }));
  const B = ((G.ats || {})[cat] || []).map(([k, y, v, tm, n]) => ({ k, n, y, v, tm }));
  const L = A.concat(B).sort((a, b) => b.v - a.v).slice(0, 25); L.forEach((z, i) => { z.rk = i + 1; }); return L;
}
const AT_SCAT = ['pts', 'trb', 'ast', 'stl', 'blk', 'x3p', 'pts_g', 'trb_g', 'ast_g', 'stl_g', 'blk_g', 'x3p_g'];
const AT_SSK = { pts: 'pts', trb: 'reb', ast: 'ast', stl: 'stl', blk: 'blk', x3p: 'tpm' };
/* 시즌 끝(labelsAndHist 뒤): 한 시즌 기록 갱신 · GOAT 순위 변화 소식 */
function atSeasonEnd() {
  if (!G) return; G.ats = G.ats || {}; const Y = atYr(G.year), news = [];
  const mx = {}; let maxg = 0; for (const t in G.teams) for (const p of G.teams[t]) { const h = p.hist && p.hist[p.hist.length - 1]; if (h && h[0] === G.year && h[7]) maxg = Math.max(maxg, h[7][0]); }
  for (const t in G.teams) for (const p of G.teams[t]) {
    const h = p.hist && p.hist[p.hist.length - 1]; if (!h || h[0] !== G.year || !h[7]) continue; const ln = h[7], g = ln[0];
    for (const c of AT_SCAT) {
      const per = /_g$/.test(c), base = per ? c.slice(0, -2) : c, hi = AT_HX.indexOf(AT_CAT[base][0]); let v = ln[hi] || 0; if (!v) continue;
      if (per) { if (g < .7 * maxg) continue; v = Math.round(v / g * 10) / 10; }
      const B = atSeasonBoard(c), cut = B.length >= 25 ? B[24].v : 0; if (v <= cut) continue;
      const L = G.ats[c] = G.ats[c] || []; L.push([atKey(p), Y, v, ABBR[h[3]] || '', p.name]); L.sort((a, b) => b[2] - a[2]); if (L.length > 25) L.length = 25;
      const rk = atSeasonBoard(c).findIndex(z => z.k === atKey(p) && z.y === Y) + 1;
      if (rk && rk <= 5 && !news.some(z => z[2] === p.id)) news.push([rk, `[역대 기록] ${p.name}, 한 시즌 ${AT_CAT[base][1]}${per ? '(경기당)' : ''} ${per ? v.toFixed(1) : v.toLocaleString('en-US')} — NBA 역대 ${rk}위${rk === 1 ? ' 신기록' : ''}`, p.id]);
    }
  }
  news.sort((a, b) => a[0] - b[0]).slice(0, 3).forEach(([rk, s]) => say(s, rk === 1 ? 'hot' : 'news'));
  /* GOAT 순위: 현역 선수가 100·50·25·10·5·3·1위 안으로 들어오면 소식 */
  AT_C = null; const L = atAll().filter(r => r.sc > 0).sort((a, b) => b.sc - a.sc), R = {}; L.forEach((r, i) => { R[r.k] = i + 1; });
  const old = G.atRk; if (old) { const T = [100, 50, 25, 10, 5, 3, 1];
    for (const r of L.slice(0, 100)) { if (!r.act) continue; const a = old[r.k] || 999, b = R[r.k], th = T.filter(x => b <= x && a > x).pop(); if (th == null) continue;
      const pass = L[b] && old[L[b].k] && old[L[b].k] < a ? L[b] : null;
      say(`[역대 순위] ${r.n}, 역대 GOAT 순위 ${b}위${th === 1 ? ' — 역대 1위로 올라섰다는 평가' : ` — ${th}위 안 진입`}${pass ? ` (${pass.n} 추월)` : ''}`, b <= 10 || r.tm === G.user ? 'hot' : 'news'); } }
  G.atRk = {}; for (const r of L.slice(0, 300)) G.atRk[r.k] = R[r.k];
}
function atRkSnap() { const L = atAll().filter(r => r.sc > 0).sort((a, b) => b.sc - a.sc); G.atRk = {}; L.slice(0, 300).forEach((r, i) => { G.atRk[r.k] = i + 1; }); }
/* 통산 마일스톤·역대 순위 추월(정규시즌, 날마다) — 감시 목록은 시즌 첫날 만든다(S.atw) */
const AT_MK = ['pts', 'trb', 'ast', 'stl', 'blk', 'x3p', 'g'];
const AT_BIG = { pts: 20000, trb: 12500, ast: 7500, stl: 2000, blk: 2000, x3p: 2500, g: 1250 };   /* 리그 전체 소식으로 낼 만한 기준(그 아래는 우리 선수만) */
function atWatchFor(p, cat, pre) {
  const i = AT_CAT[cat][0], out = []; const ms = AT_MS[cat].find(x => x > pre); if (ms) out.push([p.id, cat, ms, 'm', 0]);
  const B = atBoardCache(cat), lim = p.team === G.user ? 50 : 25; const ab = B.filter(z => z.k !== atKey(p) && z.v > pre); if (ab.length && ab.length <= lim) { const z = ab[ab.length - 1]; out.push([p.id, cat, z.v + 1, 'r', z.n]); }
  return out;
}
let AT_BC = null;
engCache('AT_BC', () => AT_BC && { ck: AT_BC.ck, m: Object.assign({}, AT_BC.m) }, v => { AT_BC = v; });
/* 순위표는 그해 처음 쓸 때(정규시즌 첫날 감시 목록을 만들 때) 한 번 만든다. 그때의 현역 선수 값(그날 경기까지)은 시즌 객체에 남겨(S.atbd),
   시즌 중간에 저장을 불러와도 같은 순위표를 다시 짓는다(2026-12-19 — 전에는 불러온 날의 통산으로 다시 지어 소식의 순위·감시 기준이 달라졌다).
   남기는 것은 감시 기준(AT_CUT) 이상인 현역만: 순위를 세는 곳은 모두 그 기준 이상 값만 본다. 은퇴(G.atr)·실제 자료는 시즌 중 바뀌지 않아 다시 지어도 같다
   (그때 현역이 아니던 실존 선수가 시즌 중 계약해도, 그 선수의 실제 자료 줄은 원래 순위표처럼 남는다). */
const AT_CUT = { pts: 8000, trb: 4000, ast: 4000, stl: 1000, blk: 1000, x3p: 1000, g: 700 };
function atBoardCache(cat) {
  const ck = `${G.lseed}|${G.year}`; if (!AT_BC || AT_BC.ck !== ck) AT_BC = { ck, m: {} }; if (AT_BC.m[cat]) return AT_BC.m[cat];
  const S = G.S, sv = S && S.atbd && S.atbd.y === G.year && S.atbd.c[cat];
  if (sv) {   /* 불러온 시즌: 남긴 현역 값 + 지금 다시 지은 비현역(은퇴·실제 자료). 같은 값이면 현역이 앞(원래 목록에서 현역이 먼저 들어간다) */
    const A = sv.map(([k, v, n]) => ({ k, n, v })), has = new Set(sv.map(x => x[0])), R = [], st = atStatic(), ar = G.atr || {};
    for (const k in ar) if (!has.has(k)) R.push(ar[k]); for (const k in st) if (!has.has(k) && !(k in ar)) R.push(st[k]);   /* 원래 목록 순서(은퇴 기록 → 실제 자료). 그때 현역이던 선수의 실제 자료는 남긴 현역 값이 대신한다 */
    const N = atBoard(cat, {}, R).map(z => ({ k: z.r.k, n: z.r.n, v: z.v })), B = []; let i = 0, j = 0;
    while (i < A.length || j < N.length) B.push(j >= N.length || (i < A.length && A[i].v >= N[j].v) ? A[i++] : N[j++]);
    return (AT_BC.m[cat] = B);
  }
  const L = atBoard(cat); AT_BC.m[cat] = L.map(z => ({ k: z.r.k, n: z.r.n, v: z.v }));
  if (S && AT_CUT[cat]) { if (!S.atbd || S.atbd.y !== G.year) S.atbd = { y: G.year, c: {} }; S.atbd.c[cat] = L.filter(z => z.r.act && z.v >= AT_CUT[cat]).map(z => [z.r.k, z.v, z.r.n]); }
  return AT_BC.m[cat];
}
function atPre(p, cat) { const r = atRec(p, false); return r.N[AT_CAT[cat][0]]; }
function atDay(S) {
  if (!S || S.poOn || !G.teams) return;
  if (!G.atRk) atRkSnap();   /* 첫 시즌: 시작 때 순위를 잡아 두어야 시즌 끝 순위 변화(예: 르브론 역대 1위 평가)를 알릴 수 있다 */
  if (!S.atw) { S.atw = []; for (const t in G.teams) for (const p of G.teams[t]) for (const c of AT_MK) { const pre = atPre(p, c); if (pre >= (c === 'g' ? 700 : c === 'pts' ? 8000 : c === 'trb' || c === 'ast' ? 4000 : 1000)) S.atw.push(...atWatchFor(p, c, pre)); } }
  if (!S.atw.length) return; const done = [];
  for (let j = 0; j < S.atw.length; j++) { const [id, c, v, ty, nm] = S.atw[j]; const p = findPlayer(id); if (!p || p.team == null) continue; const cur = atPre(p, c) + ((p.ss && p.ss[AT_SS[AT_CAT[c][0]]]) || 0); if (cur < v) continue; done.push(j);
    const B = atBoardCache(c), rk = B.filter(z => z.k !== atKey(p) && z.v > cur).length + 1, lab = AT_CAT[c][1];
    if (ty === 'm') { if (p.team === G.user || v >= AT_BIG[c]) say(`[통산 기록] ${p.name}(${ABBR[p.team]}), NBA 통산 ${lab} ${v.toLocaleString('en-US')} 돌파 — 역대 ${rk}위`, p.team === G.user || rk <= 10 ? 'hot' : 'news'); }
    else say(`[통산 기록] ${p.name}(${ABBR[p.team]}), 통산 ${lab} 역대 ${rk}위로 — ${nm} 추월(${cur.toLocaleString('en-US')})`, p.team === G.user || rk <= 10 ? 'hot' : 'news');
    S.atw.push(...atWatchFor(p, c, cur).filter(w => w[3] === ty));
  }
  if (done.length) S.atw = S.atw.filter((_, j) => !done.includes(j));
}
/* 시즌 줄 [9]: 그 시즌 WS·VORP·MVP 득표 점유율·팀 내 WS 비중(awards.js awvVote가 p.advH에 남긴 값) — 표시·역대 순위 전용 */
function atHistX(p) {
  const a = p.advH; if (!a || a[0] !== G.year || a.length < 5) return null;
  const mv = G.awv && G.awv.y === G.year && G.awv.R && G.awv.R.mvp ? G.awv.R.mvp.find(z => z.id === p.id) : null;
  return [a[2], a[3], mv ? mv.sh : 0, a[4]];
}
/* 한 경기 기록(게임 경기만): 득점·리바·어시·스틸·블록·3점 상위 10 (정규·플레이오프 따로) */
const AT_GK = [['pts', '득점'], ['reb', '리바운드'], ['ast', '어시스트'], ['stl', '스틸'], ['blk', '블록'], ['tpm', '3점 성공']];
function atGameRec(S, h, a, r) {
  if (!r || !r.bh || !r.ba) return; const po = !!S.poOn, R = (G.atg = G.atg || { r: {}, p: {} })[po ? 'p' : 'r'];
  for (const [box, t, o] of [[r.bh, h, a], [r.ba, a, h]]) for (const ln of box) for (const [k, l] of AT_GK) {
    const v = ln[k] || 0; if (!v) continue; const L = R[k] = R[k] || []; if (L.length >= 10 && v <= L[L.length - 1][1]) continue;
    const p = findPlayer(ln.id); L.push([ln.id, v, atYr(G.year), S.day, t, o, p ? p.name : '']); L.sort((x, y) => y[1] - x[1]); if (L.length > 10) L.length = 10;
    if (!po && L[0][0] === ln.id && L[0][3] === S.day && L[0][1] === v && L.length >= 10 && k === 'pts' && v >= 70) say(`[역대 기록] ${p ? p.name : ''} 한 경기 ${v}점 — 게임 속 최다 득점`, 'hot');
  }
}
/* 선수 카드용: GOAT·통산 순위 */
function atRanks(p) {
  const k = atKey(p), L = atAll().slice().sort((a, b) => b.sc - a.sc), i = L.findIndex(r => r.k === k); if (i < 0) return null;
  const act = L.filter(r => r.act && !r.fa), ai = act.findIndex(r => r.k === k), out = { goat: i + 1, act: ai >= 0 ? ai + 1 : null, sc: L[i].sc, r: L[i], cat: [] };
  for (const c of ['pts', 'trb', 'ast', 'stl', 'blk', 'x3p', 'g']) { const B = atBoardCache(c), v = L[i].N[AT_CAT[c][0]], rk = B.filter(z => z.k !== k && z.v > v).length + 1; if (rk <= 50 && v > 0) out.cat.push([c, rk, v]); }
  return out;
}
if (typeof module !== 'undefined') module.exports = { atRec, atScore, atAll, atBoard, atSeasonBoard, atSeasonEnd, atDay, atRetire, atRanks, atHistX, atGameRec, AT_W, AT_CAT };
