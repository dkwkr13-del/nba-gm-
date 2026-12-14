/* 직접 지휘(경기 중 코칭). 켜 두면 우리 팀 정규시즌·플레이오프 경기가 1·2·3쿼터 끝에서 멈추고, 남은 경기의 작전과 출전 시간을 바꿀 수 있다.
   엔진(pxGame)은 한 경기를 쿼터 단위로 이어 계산한다: 멈출 때는 같은 시드로 그 쿼터 끝까지 다시 계산해 상황만 보여 주고, 결정이 모이면 처음부터 결정을 넣어 끝까지 치른다.
   아무것도 바꾸지 않으면 난수 호출·결과가 직접 지휘를 끈 경기와 똑같다(같은 시드, 같은 순서). 플레이인 단판은 자동으로 치른다.
   결정의 크기는 설계 추정값이다(실제 감독 조정 효과를 경기 단위로 잰 공개 자료가 없음). 잰 결과(ingame_test I4, 2쿼터부터 적용, 400경기 짝 비교): 작전·템포·주전 더 쓰기는 경기당 득실 ±1점 안팎, 주전 쉬게 −2.5점, 에이스 빼기 −4.7점, 템포는 총점 +11/−10.
   - 템포: 빠르게 = 포제션 길이 −6%(양 팀 공격 횟수 늘어남), 속공 기회로 슛 +0.01 로짓, 실책 ×1.03 / 느리게 = 반대
   - 공격: 에이스 중심 = 1옵션 공격 비중 ×1.35, 그 선수 슛 −0.03 로짓(사용률이 오르면 효율이 떨어진다) / 3점 늘리기 = 3점 시도 비율 ×1.25 / 골밑 공략 = 3점 ×0.8, 자유투 얻기 ×1.12, 공격 리바운드 ×1.05
   - 수비: 압박 = 상대 실책 ×1.10, 대신 쉬운 슛 허용 +0.015 로짓, 비슈팅 파울 ×1.35 / 지역 수비 = 상대 3점 시도 ×1.12, 상대 골밑·근거리 −0.05 로짓, 상대 공격 리바운드 ×1.08 / 에이스 봉쇄 = 상대 최다 득점자에게 더블팀(엔진 PX.tp*)
   - 직접 바꾸지 않은 쿼터는 우리 감독이 aiCo로 조정한다(상대 감독은 늘). 한 번 직접 바꾸면 그 뒤로 우리 팀 자동 조정은 멈춘다
   - 출전 시간: 주전 더 쓰기 = 주전 5명이 남은 쿼터마다 2분씩 더 / 주전 쉬게 = 2분씩 덜 / 한 명 빼기·한 명 더 쓰기(쿼터마다 3분)
   - 피로: 원래 계획보다(30분 미만이면 30분부터) 더 뛴 분마다 코트 위에서 슛 −0.012 로짓(1인당, 5명 평균), 수비 쪽은 그 60%. 정규시즌은 경기 뒤 누적 피로(load.js)도 실제 뛴 분으로 바꾼다(플레이오프는 원래 박스 분으로 쌓인다) */
let COP = null, CO_LIVE = false;   /* COP: 멈춘 경기(저장하지 않는다 — 멈춘 동안엔 저장 불가). CO_LIVE: 화면 진행(advance)에서만 켠다 — 일괄 시뮬·테스트는 멈추지 않는다 */
const CO_FAT = .012;
const coOn = () => !!(G && G.co && G.co.on && G.user != null);
const coPend = k => COP && (!k || COP.kind === k) ? COP : null;
const coWant = (h, a) => CO_LIVE && coOn() && (h === G.user || a === G.user);
const coDef = () => ({ pace: 0, off: 'base', def: 'base', rot: 'base', out: null, more: null });
const coSame = (x, y) => x.pace === y.pace && x.off === y.off && x.def === y.def && x.rot === y.rot && x.out === y.out && x.more === y.more;
function coBegin(kind, S, h, a, ex) { COP = Object.assign({ kind, h, a, prep: pgPrep(S, h, a), k: h === G.user ? 0 : 1, D: [null, null, null], q: 0, cur: coDef(), snap: {}, box: kind === 'reg', auto: false }, ex); return COP; }
function coFinish(S) {
  const C = COP; COP = null; const used = C.D.some(Boolean), r = pxGame(S, C.h, C.a, used ? Object.assign({}, C.prep.ctx, { co: { k: C.k, D: C.D } }) : C.prep.ctx), out = pgEnd(S, C.prep, r, C.box);
  if (used && r.co && C.kind === 'reg' && S.rf) { const L = r.L[C.k], g = m => 5 * m / 36 + Math.max(0, m - 28) * .8;   /* 정규시즌 누적 피로: 계획 분 대신 실제로 뛴 분(load.js rlGain의 분 항) */
    for (const [id, pm] of r.co.plan) { const z = L.find(x => x.id === id); if (!z) continue; const d = g(z.min) - g(pm); if (d) S.rf[id] = clamp(rlF(S, id) + d, 0, 130); } }
  if (used) say(`[직접 지휘] ${ABBR[C.a]} @ ${ABBR[C.h]} ${r.pa}-${r.ph}${r.ot ? ' (연장)' : ''} — 경기 중 ${C.D.filter(Boolean).length}번 조정`, 'hot');
  return out;
}
function coView(q) { const C = COP; if (!C) return null; if (!C.snap[q]) { const S = G.S, rs = RNG.s; C.snap[q] = pxGame(S, C.h, C.a, Object.assign({}, C.prep.ctx, { co: { k: C.k, D: C.D, stop: q } })); RNG.s = rs; } return C.snap[q]; }
const coCnt = (SL, i, a, b) => { let c = 0; for (let s = a; s < b; s++) if (SL[s].includes(i)) c++; return c; };

/* ── 엔진 쪽 도우미(pxGame이 부른다) ── */
function coSnap(TM, sc, Q, qi, k, ev, ad, dc) {   /* 쿼터 끝 상황(바꾸지 않고 복사만). ev: 이 쿼터까지 중계 기록(live.js, 우리 경기만) */
  const s0 = (qi + 1) * 12;
  return { ev, stop: qi, sc: sc.slice(), Q: [Q[0].slice(), Q[1].slice()], k, ad: (ad || []).slice(), dc: (dc || [null, null]).slice(), T: TM.map(m => ({ t: m.t, on: m.SL[s0].slice(), P: m.act.map((p, i) => ({ id: p.id, n: p.name, pos: posP(p), est: p.est, min: coCnt(m.SL, i, 0, s0), rem: coCnt(m.SL, i, s0, 48), fo: i === m.fi, s: Object.assign({}, m.st[i]) })) })) };
}
function coSet(k, d, qi) {   /* 결정 적용: 다음 쿼터부터 끝까지(연장 포함). 매번 처음 계획에서 다시 계산 — 결정은 '지금부터의 설정'이다 */
  const s0 = (qi + 1) * 12, n = k.act.length;
  if (!k.SL0) { k.SL0 = k.SL.map(I => I.slice()); k.X.forEach(x => { x.uw0 = x.uw; }); k.plan = k.act.map((p, i) => coCnt(k.SL0, i, 0, 48)); }
  k.X.forEach(x => { x.uw = x.uw0; x.cs = 0; });
  const m = { sh: 0, to: 1, q: 1, t3: 1, or: 1, osh: 0, oto: 1, oq: 1, ot3: 1, ozin: 0, oor: 1, ns: 1 }; let pf = 1;
  if (d.pace > 0) { pf = .94; m.sh += .01; m.to *= 1.03; } else if (d.pace < 0) { pf = 1.06; m.sh -= .01; m.to *= .97; }
  if (d.off === 'star') { const R = [...Array(k.nr).keys()].filter(i => i !== k.fi && k.plan[i] > 0), top = R.sort((a, b) => k.X[b].uw0 * k.plan[b] - k.X[a].uw0 * k.plan[a])[0]; if (top != null) { k.X[top].uw *= 1.35; k.X[top].cs = -.03; } }
  else if (d.off === 'three') m.t3 *= 1.25; else if (d.off === 'paint') { m.t3 *= .8; m.q *= 1.12; m.or *= 1.05; }
  if (d.def === 'press') { m.oto *= 1.1; m.osh += .015; m.ns *= 1.35; } else if (d.def === 'zone') { m.ot3 *= 1.12; m.ozin -= .05; m.oor *= 1.08; }
  else if (d.def === 'trap' && d.trap != null) m.tr = d.trap;   /* 에이스 봉쇄: 상대 한 명(엔진이 고른 그 경기 최다 득점자) — 효과는 엔진 슛 단계(PX.tp*) */
  if (d.rot === 'base' && d.out == null && d.more == null) for (let s = s0; s < 48; s++) k.SL[s] = k.SL0[s].slice();
  else coFill(k, coRem(k, d, s0), s0);
  k.mins = k.act.map((p, i) => coCnt(k.SL, i, 0, 48));
  m.thr = k.plan.map(v => Math.max(v, 30)); m.cum = k.act.map((p, i) => { const c = [0]; for (let s = 0; s < 48; s++) c.push(c[s] + (k.SL[s].includes(i) ? 1 : 0)); return c; });
  return { mod: m, pf };
}
function coRem(k, d, s0) {   /* 남은 출전 분(1분 칸 수) 다시 나누기 */
  const n = k.act.length, left = 48 - s0, nq = left / 12, rem = k.act.map((p, i) => coCnt(k.SL0, i, s0, 48)), done = k.act.map((p, i) => coCnt(k.SL, i, 0, s0)), r = rem.slice();
  const ok = i => i < k.nr && i !== k.fi, cap = i => Math.max(0, Math.min(left, k.cap - done[i]));
  const st = [...Array(n).keys()].filter(ok).sort((a, b) => k.plan[b] - k.plan[a] || k.act[b].est - k.act[a].est).slice(0, 5), bn = [...Array(n).keys()].filter(i => ok(i) && !st.includes(i));
  const move = (to, from, amt, wTo, wFrom) => {   /* from 쪽에서 amt만큼 덜어 to 쪽에 나눠 준다(한도 지킴) */
    let take = 0; const fw = from.map(i => Math.max(0, r[i]) * (wFrom ? wFrom(i) : 1)), ft = fw.reduce((a, b) => a + b, 0); if (ft <= 0) return;
    const want = Math.min(amt, from.reduce((a, i) => a + r[i], 0)); from.forEach((i, j) => { const x = Math.min(r[i], want * fw[j] / ft); r[i] -= x; take += x; });
    for (let pass = 0; pass < 4 && take > 1e-9; pass++) { const room = to.map(i => Math.max(0, cap(i) - r[i]) * (wTo ? wTo(i) : 1)), rt = room.reduce((a, b) => a + b, 0); if (rt <= 0) break; const g = Math.min(take, rt); to.forEach((i, j) => { r[i] += g * room[j] / rt; }); take -= g; }
    if (take > 1e-9) from.forEach((i, j) => { const x = take * (fw[j] / ft); r[i] += x; });   /* 줄 곳이 없으면 되돌린다 */
  };
  if (d.rot === 'tight') move(st, bn, 2 * nq * st.length);
  else if (d.rot === 'rest') move(bn.length ? bn : st, st, 2 * nq * st.length, i => 1 + r[i]);
  const ix = id => k.act.findIndex(p => p.id === id);
  if (d.out != null) { const i = ix(d.out); if (i >= 0 && i !== k.fi) move([...Array(n).keys()].filter(j => ok(j) && j !== i), [i], r[i], j => 1 + r[j]); }
  if (d.more != null) { const i = ix(d.more); if (i >= 0 && i !== k.fi && i !== ix(d.out)) { const oth = [...Array(n).keys()].filter(j => ok(j) && j !== i && j !== ix(d.out)).sort((a, b) => k.act[a].est - k.act[b].est); move([i], oth.slice(0, Math.max(1, oth.length - 3)), 3 * nq); } }
  /* 정수로: 합 = 5 × 남은 칸, 1인 ≤ 남은 칸 */
  const lim = i => ok(i) ? cap(i) : left;   /* 반올림도 1인 상한(42/46분)을 넘지 않는다(2026-12-14 고침: 반올림이 1분 넘겨 43분이 나올 수 있었다) */
  const T = 5 * left, base = r.map((v, i) => Math.max(0, Math.min(lim(i), Math.floor(v + 1e-9)))); let need = T - base.reduce((a, b) => a + b, 0);
  const fr = i => r[i] - base[i], ord = [...Array(n).keys()].sort((a, b) => fr(b) - fr(a));
  for (const i of ord) { if (need <= 0) break; if (base[i] < lim(i) && fr(i) > 1e-9) { base[i]++; need--; } }
  for (const i of [...Array(n).keys()].sort((a, b) => ok(b) - ok(a) || r[b] - r[a])) { while (need > 0 && base[i] < lim(i)) { base[i]++; need--; } }
  for (const i of [...Array(n).keys()].sort((a, b) => r[b] - r[a])) { while (need > 0 && base[i] < left) { base[i]++; need--; } }   /* 그래도 모자라면(거의 없음) 전과 같이 */
  while (need < 0) { const i = [...Array(n).keys()].filter(j => base[j] > 0).sort((a, b) => base[a] - base[b])[0]; base[i]--; need++; }
  return base;
}
function coFill(k, rem, s0) {   /* 남은 칸에 5명씩: 끝 6분은 클로저(추정 OVR 상위), 3쿼터 시작은 주전 우선 — pxSlots와 같은 규칙 */
  const n = k.act.length, r = rem.slice(), est = k.act.map(p => p.est), st = new Set([...Array(n).keys()].sort((a, b) => k.plan[b] - k.plan[a] || est[b] - est[a]).slice(0, 5)), cl = new Set([...Array(n).keys()].filter(i => i !== k.fi && r[i] >= 4).sort((a, b) => est[b] - est[a]).slice(0, 5));
  const order = []; for (let s = 47; s >= Math.max(42, s0); s--) order.push(s); for (let s = s0; s < 48; s++) if (!order.includes(s)) order.push(s);
  let U = 48 - s0;
  for (const s of order) { const pref = s >= 42 ? cl : s >= 24 && s < 28 ? st : null, pick = new Set([...Array(n).keys()].filter(i => r[i] >= U && r[i] > 0));
    if (pref) for (const i of [...pref].sort((a, b) => r[b] - r[a])) { if (pick.size >= 5) break; if (r[i] > 0) pick.add(i); }
    for (const i of [...Array(n).keys()].sort((a, b) => r[b] - r[a])) { if (pick.size >= 5) break; if (r[i] > 0) pick.add(i); }
    k.SL[s] = [...pick].slice(0, 5); for (const i of k.SL[s]) r[i]--; U--; }
}
function coFat(m, I, sl) { const c = Math.min(48, sl); let s = 0; for (const i of I) { const o = m.cum[i][c] - m.thr[i]; if (o > 0) s += o; } return s * CO_FAT / 5; }
function coPoss(mo, md, O, D, IO, ID, sl) {   /* 이번 포제션 보정(공격 팀 설정 mo, 수비 팀 설정 md) */
  const fo = mo ? coFat(mo, IO, sl) : 0, fd = md ? coFat(md, ID, sl) : 0;
  return { tr: md && md.tr != null ? md.tr : null, sh: (mo ? mo.sh - fo : 0) + (md ? md.osh + fd * .6 : 0), ns: md ? md.ns : 1, to: (mo ? mo.to : 1) * (md ? md.oto : 1), q: (mo ? mo.q : 1) * (md ? md.oq : 1), t3: (mo ? mo.t3 : 1) * (md ? md.ot3 : 1), zin: md ? md.ozin : 0, or: (mo ? mo.or : 1) * (md ? md.oor : 1) };
}

/* ── 감독의 경기 중 조정(2026-12-14, 상대 대응 전술). 양 팀 모두(우리 팀도 우리가 직접 바꾸기 전까지는 우리 감독이) 1·2·3쿼터 끝에 판단한다.
   - 판단 근거는 그 시점 점수·박스와 상대의 현재 설정뿐(숨은 능력치 안 봄). 상황을 읽는 빠르기 = 감독 조정 능력(숨김): 항목마다 0.3 + 0.6 × 조정 능력 확률(해시 — 주 난수·경기 난수 안 씀)
   - 템포: 뒤지면(1Q 끝 14점·2Q 끝 11점·3Q 끝 7점 이상) 빠르게, 앞서면(18·14·10점 이상) 느리게, 상대가 압박하면(앞서거나 동점) 느리게 풀어 간다
   - 공격: 3쿼터 끝 10점 이상 뒤지면 3점 늘리기 / 상대가 경기 중 에이스 봉쇄로 바꾸면(슈터가 있으면) 3점 늘리기 / 경기 중 지역 수비로 바꾸면(슈팅 공간 .50 이상) 3점 늘리기(경기 전 전술 상성은 tactics.js가 이미 반영)
   - 수비: 상대 최다 득점자가 쿼터 끝 15·25·33점 이상이고 팀 득점 33% 이상이면 에이스 봉쇄(12·20·27점 아래나 28% 아래로 식으면 푼다) / 상대 2점이 58% 이상 들어가고 3점 비중이 낮으면 지역 수비 / 2·3쿼터 끝 14·10점 이상 뒤지면 압박
   - 출전 시간은 건드리지 않는다(출전 분 계획이 이미 실제 평균 — 가비지 타임은 엔진이 따로 처리)
   - 문턱·확률은 설계 추정값(쿼터별 감독 조정을 잰 공개 자료 없음). 실제 경향(뒤진 팀이 템포·3점 시도를 늘리고 앞선 팀이 늦춘다)만 따른다 */
const coEq = (x, y) => coSame(x, y) && (x.def !== 'trap' || x.trap === y.trap);
function aiCo(TM, k, sc, qi, AI, DC, po, seed) {
  const me = AI[k], M = TM[k], O = TM[1 - k], P = DC[k] || coDef(), od = DC[1 - k] || coDef(), df = sc[k] - sc[1 - k], q = qi + 1;
  const go = f => hrand('aico', seed, k, qi, f) < .3 + .6 * me.adj;
  const tot = O.st.reduce((a, z) => ({ p: a.p + z.pts, ta: a.ta + z.tpa, tm: a.tm + z.tpm, fa: a.fa + z.fga, fm: a.fm + z.fgm }), { p: 0, ta: 0, tm: 0, fa: 0, fm: 0 });
  let oi = 0; O.st.forEach((z, i) => { if (z.pts > O.st[oi].pts) oi = i; });
  const ms = M.X.reduce((a, x, i) => a + x.sc * (M.mins[i] || 0), 0) / 240, ozn = od.def === 'zone';
  const pace = df <= -[14, 11, 7][qi] ? 1 : df >= [18, 14, 10][qi] || (od.def === 'press' && df >= 0) ? -1 : 0;
  const off = (qi === 2 && df <= -10) || (od.def === 'trap' && ms >= .45) || (ozn && ms >= .5) ? 'three' : 'base';
  let def = 'base', tr = null; const o2a = tot.fa - tot.ta, o2m = tot.fm - tot.tm;
  if (O.st[oi].pts >= [15, 25, 33][qi] && O.st[oi].pts >= .33 * tot.p) { def = 'trap'; tr = O.act[oi].id; }
  else if (P.def === 'trap') { const j = O.act.findIndex(p => p.id === P.trap); if (j >= 0 && O.st[j].pts >= [12, 20, 27][qi] && O.st[j].pts >= .28 * tot.p) { def = 'trap'; tr = P.trap; } }
  if (def === 'base') { if (me.def !== 'zone' && o2a >= 12 * q && o2m / o2a >= .58 && tot.ta < .38 * tot.fa) def = 'zone'; else if (qi >= 1 && df <= -[99, 14, 10][qi]) def = 'press'; }
  const d = Object.assign({}, P);
  if (pace !== P.pace && go('p')) d.pace = pace;
  if (off !== P.off && go('o')) d.off = off;
  if ((def !== P.def || (def === 'trap' && tr !== P.trap)) && go('d')) { d.def = def; if (def === 'trap') d.trap = tr; else delete d.trap; }
  return d;
}
function coDesc(d, names) {   /* 설정 → 말(기본값은 뺀다). names: id → 이름 */
  if (!d) return ''; const lab = (key, v) => (CO_OPT[key].find(o => o[0] === v) || [, ''])[1], out = [];
  if (d.pace) out.push(lab('pace', d.pace)); if (d.off !== 'base') out.push(lab('off', d.off));
  if (d.def !== 'base') out.push(d.def === 'trap' && d.trap != null && names && names[d.trap] ? `${names[d.trap]} 봉쇄` : lab('def', d.def)); if (d.rot !== 'base') out.push(lab('rot', d.rot));
  return out.join(' · ') || '평소대로';
}

/* ── 화면 ── */
const CO_OPT = { pace: [[-1, '느리게'], [0, '보통'], [1, '빠르게']], off: [['base', '평소대로'], ['star', '에이스 중심'], ['three', '3점 늘리기'], ['paint', '골밑 공략']], def: [['base', '평소대로'], ['press', '압박 수비'], ['zone', '지역 수비'], ['trap', '에이스 봉쇄']], rot: [['base', '계획대로'], ['tight', '주전 더 쓰기'], ['rest', '주전 쉬게']] };
const CO_TIP = { pace: '빠르게: 공격 횟수가 늘어 점수 차가 크게 흔들린다(뒤질 때) · 느리게: 반대(앞설 때)', off: '에이스 중심은 1옵션 효율이 조금 떨어진다 · 3점은 결과가 크게 흔들린다 · 골밑은 자유투가 늘고 3점이 준다',
  def: '압박: 실책을 더 끌어내지만 쉬운 슛과 파울을 더 내준다 · 지역: 골밑을 막는 대신 3점과 공격 리바운드를 더 내준다 · 에이스 봉쇄: 상대 최다 득점자에게 두 명이 붙는다(공이 빠지면 다른 선수가 편하게 쏜다)', rot: '계획보다 많이 뛰면(30분 넘게) 지쳐서 슛이 떨어지고, 정규시즌엔 다음 경기 피로도 쌓인다' };
function coModal() {
  const C = COP; if (!C) return ''; const v = coView(C.q); if (!v) return ''; const me = v.T[C.k], op = v.T[1 - C.k], qn = C.q + 1, cur = C.cur;
  const line = j => `<tr><td>${ABBR[v.T[j].t]}</td>${[0, 1, 2].map(i => `<td>${v.Q[j][i] != null ? v.Q[j][i] : '-'}</td>`).join('')}<td><b>${v.sc[j]}</b></td></tr>`;
  const fg = s => `${s.fgm}/${s.fga}${s.tpa ? ` · 3점 ${s.tpm}/${s.tpa}` : ''}`;
  const rows = me.P.filter(z => z.min > 0 || z.rem > 0).sort((a, b) => (me.on.includes(me.P.indexOf(b)) - me.on.includes(me.P.indexOf(a))) || b.min - a.min).map(z => { const i = me.P.indexOf(z), on = me.on.includes(i);
    return `<tr${on ? ' class="on"' : ''}><td>${on ? '● ' : ''}${esc(z.n)} <span class="muted small">${z.pos}</span></td><td>${z.min}분</td><td>${z.s.pts}</td><td>${z.s.reb}</td><td>${z.s.ast}</td><td>${z.s.pf >= 4 ? `<b class="neg">${z.s.pf}</b>` : z.s.pf}</td><td class="small">${fg(z.s)}</td><td class="small muted">${z.rem}분</td></tr>`; }).join('');
  const oppTop = op.P.slice().sort((a, b) => b.s.pts - a.s.pts).slice(0, 3).map(z => `${esc(z.n)} ${z.s.pts}점`).join(' · ');
  const tot = P => P.reduce((a, z) => ({ fgm: a.fgm + z.s.fgm, fga: a.fga + z.s.fga, tpm: a.tpm + z.s.tpm, tpa: a.tpa + z.s.tpa, tov: a.tov + z.s.tov, reb: a.reb + z.s.reb }), { fgm: 0, fga: 0, tpm: 0, tpa: 0, tov: 0, reb: 0 });
  const tm = tot(me.P), to = tot(op.P), pc = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
  const grp = (key, lab) => `<div class="coRow"><span class="coLab">${lab}</span>${CO_OPT[key].map(([val, l]) => `<button class="btn sm ${cur[key] === val ? 'p' : ''}" data-a="coset" data-k="${key}" data-v="${val}">${l}</button>`).join('')}</div>`;
  const pl = me.P.map((z, i) => ({ z, i })).filter(o => o.z.min > 0 || o.z.rem > 0).filter(o => !o.z.fo);
  const sel = (key, lab) => `<div class="coRow"><span class="coLab">${lab}</span><select data-a="cosel" data-k="${key}"><option value="">없음</option>${pl.map(o => `<option value="${o.z.id}" ${cur[key] === o.z.id ? 'selected' : ''}>${esc(o.z.n)}</option>`).join('')}</select></div>`;
  const myS = v.sc[C.k], opS = v.sc[1 - C.k], df = myS - opS;
  return `<div class="modal coach"><h2>직접 지휘 · ${qn}쿼터 끝</h2>
  <div class="muted small">${ABBR[C.a]} @ ${ABBR[C.h]}${C.kind === 'po' ? ' · 플레이오프' : ''} — ${df > 0 ? `${df}점 앞섬` : df < 0 ? `${-df}점 뒤짐` : '동점'}${(() => { const m0 = C.prep && C.prep.ctx && C.prep.ctx.m0; if (m0 == null || typeof wpNow !== 'function') return ''; const p = wpNow(m0, v.sc[0] - v.sc[1], 2880 - 720 * qn), w = C.k === 0 ? p : 1 - p; return ` · 지금 승리 확률 <b>${Math.round(w * 100)}%</b>`; })()}</div>
  <table class="tbl small"><tr><th></th><th>1Q</th><th>2Q</th><th>3Q</th><th>합계</th></tr>${line(1)}${line(0)}</table>
  ${(() => { const nm = {}; v.T.forEach(T => T.P.forEach(z => { nm[z.id] = z.n; })); const dc = v.dc || [null, null], own = C.D.some((x, i) => x && i < qn);
    return `<div class="small">상대 감독 설정: <b>${coDesc(dc[1 - C.k] || coDef(), nm)}</b> · 우리 ${own ? '직접 지휘' : '감독'} 설정: <b>${coDesc(dc[C.k] || coDef(), nm)}</b>${own ? '' : ' <span class="muted">(직접 바꾸기 전까지는 감독이 쿼터마다 상황을 보고 조정한다)</span>'}</div>`; })()}
  <div class="small">우리 야투 ${pc(tm.fgm, tm.fga)} · 3점 ${tm.tpm}/${tm.tpa} · 리바 ${tm.reb} · 실책 ${tm.tov} / 상대 야투 ${pc(to.fgm, to.fga)} · 3점 ${to.tpm}/${to.tpa} · 리바 ${to.reb} · 실책 ${to.tov}</div>
  <div class="small muted">상대 득점: ${oppTop}</div>${typeof lvQuarterList === 'function' ? lvQuarterList(v, C.k) : ''}
  <table class="tbl small"><tr><th>선수 (● 다음 쿼터 시작)</th><th>출전</th><th>득점</th><th>리바</th><th>어시</th><th>파울</th><th>야투</th><th>남은 계획</th></tr>${rows}</table>
  <h3>${qn + 1}쿼터부터 남은 경기</h3>
  ${grp('pace', '템포')}${grp('off', '공격')}${grp('def', '수비')}${grp('rot', '출전 시간')}${sel('out', '빼기')}${sel('more', '더 쓰기')}
  <div class="small muted">${Object.values(CO_TIP).join('<br>')}</div>
  <div class="fx g8" style="margin-top:10px;flex-wrap:wrap"><button class="btn p" data-a="cogo">${C.q < 2 ? `이대로 ${qn + 1}쿼터 진행 ▸` : '이대로 끝까지 ▸'}</button>${C.q < 2 ? '<button class="btn" data-a="coauto">남은 경기 이 설정으로 맡기기</button>' : ''}<button class="btn" data-a="cooff">직접 지휘 끄기</button></div></div>`;
}
function coAct(a, k, v) {   /* app.js 클릭: 결정 바꾸기·진행 */
  const C = COP; if (!C) return false;
  if (a === 'coset') { C.cur[k] = k === 'pace' ? +v : v; return true; }
  if (a === 'cosel') { C.cur[k] = v ? +v : null; if (k === 'out' && C.cur.more === C.cur.out) C.cur.more = null; if (k === 'more' && C.cur.out === C.cur.more) C.cur.out = null; return true; }
  if (a === 'cogo' || a === 'coauto' || a === 'cooff') {
    let prev = coDef(); for (let i = 0; i < C.q; i++) if (C.D[i]) prev = C.D[i];
    C.D[C.q] = coSame(C.cur, prev) ? null : Object.assign({}, C.cur);
    if (a === 'cooff') { G.co.on = false; C.auto = true; } if (a === 'coauto') C.auto = true;
    if (C.q < 2 && !C.auto) { C.q++; return true; }
    C.ready = true; return 'run'; }
  return false;
}
function coToggle() { G.co = G.co || { on: false }; G.co.on = !G.co.on; return G.co.on; }
