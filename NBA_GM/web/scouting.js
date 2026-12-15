'use strict';
/* 스카우트 전문분야·성향·지역 경험·개별 보고서 (통합개발프롬프트 C.2·C.3, 검증 N09 평가 불일치·N10 정보 노후화·N12 예측 실패)
   - 스카우트마다 포지션 전문분야(가드/윙/빅맨), 강점(현재 기량 판별 vs 잠재력 판단), 성향(편향), 지역별 담당 경력이 다르다.
   - 같은 후보라도 스카우트마다 따로 평가한다: 오차는 (스카우트, 선수)별로 고정(재배치·재요청으로 리롤 불가), 관찰이 쌓일수록 줄어든다.
   - 성향은 계통 오차라 관찰을 늘려도 사라지지 않는다. 화면에는 성향을 말로만 알린다(수치 비공개).
   - 우리 평가 = 공개 정보 + 현재 스카우트 보고의 신뢰도 가중 합. 보고서는 관찰 방법·경기 수·기준일과 의견을 분리해 기록한다.
   - 추가 관찰 요청: 스카우트를 특정 후보에게 파견(7일 소요, 시즌당 3회) → 새 보고서, 이전 보고서는 과거 관측으로 남음.
   engine.js refineScout가 scoutApply를 부른다. twoway.js 다음, logos.js 앞에 로드. */
const SPEC_KO = { G: '가드', W: '윙', B: '빅맨' };
const BIAS_KO = { upside: '잠재력 낙관파', polish: '완성도 중시', homer: '담당 지역에 후한 편', none: '균형형' };
const BIAS_TXT = { upside: '어린 선수의 상한을 높게 보는 경향이 있습니다', polish: '완성된 선수를 선호하고 원석의 상한에는 보수적입니다', homer: '자기 지역 선수를 전반적으로 후하게 보는 경향이 있습니다', none: '뚜렷한 쏠림이 없습니다' };
const TRIP_DAYS = 7, TRIP_MAX = 3;
const posGrp = p => { const o = posP(p); return o === 'PG' || o === 'SG' ? 'G' : o === 'SF' ? 'W' : 'B'; };
const nrmH = (...k) => (hrand(...k, 1) + hrand(...k, 2) + hrand(...k, 3) + hrand(...k, 4) - 2) * 1.732;   // 해시 기반 표준정규 근사 (주 난수열 불변)

// 스카우트 특성 (옛 세이브도 id 해시로 같은 값을 얻는다)
function scoutTraits(c, vet) {
  if (c.spec) return c; const h = k => hrand('sc', c.id, k);
  c.spec = ['G', 'W', 'B'][Math.floor(h('spec') * 3)];
  const b = h('bias'); c.bias = b < .4 ? 'none' : b < .62 ? 'upside' : b < .84 ? 'polish' : 'homer';
  c.eye = clamp(c.grade + Math.round(nrmH('sc', c.id, 'eye') * .8), 1, 5); c.proj = clamp(c.grade + Math.round(nrmH('sc', c.id, 'proj') * .8), 1, 5);
  c.exp = c.exp || {}; if (vet && c.reg) c.exp[c.reg] = 1 + Math.floor(h('vet') * 4);
  else if (!c.reg) { const r = REGIONS[Math.floor(h('preg') * REGIONS.length)], y = Math.floor(h('pexp') * 5); if (y) c.exp[r] = y; }
  c.trips = c.trips || 0; return c;
}
function ensureScoutTraits() { if (!G || !G.scouts) return; for (const c of G.scouts) scoutTraits(c, true); for (const c of G.scoutPool || []) scoutTraits(c); G.sreps = G.sreps || {}; G.sobs = G.sobs || {}; G.sreq = G.sreq || []; }
const strengthTxt = c => c.proj > c.eye ? '잠재력 판단' : c.eye > c.proj ? '현재 기량 판별' : '현재·잠재 고르게';
const expTxt = c => Object.entries(c.exp || {}).filter(([, y]) => y > 0).sort((a, b) => b[1] - a[1]).map(([r, y]) => `${r} ${y}년`).join(', ') || '없음';

// 한 스카우트의 한 후보 평가 (숨은 계산). 담당 지역이거나 파견 관찰한 경우만
function scoutView(c, p, m) {
  const reg = regOf(p), on = c.reg === reg, ex = (G.sobs[p.id] && G.sobs[p.id][c.id]) || 0; if (!on && !ex) return null;
  const sm = posGrp(p) === c.spec, xp = on ? Math.min(2, .5 * ((c.exp && c.exp[reg]) || 0)) : 0;
  const qN = c.eye + (sm ? 1.5 : 0) + xp, qC = c.proj + (sm ? 1 : 0) + xp, mt = m * (on ? 1 : 1.15) / (1 + .2 * ex);
  const fN = 1.25 / (1 + .2 * qN), fC = 1.25 / (1 + .2 * qC);
  const sdN = p.sig * .6 * mt * fN, sdC = Math.hypot(p.sig, 5) * mt * fC;
  let bN = 0, bC = 0;   // 성향 = 계통 오차
  if (c.bias === 'upside') { bC = p.age <= 19 ? 2.5 : p.age <= 20 ? 1.5 : 0; bN = p.age <= 19 ? -.5 : 0; }
  else if (c.bias === 'polish') { bC = p.age <= 19 ? -2 : p.age >= 22 ? 1 : 0; bN = p.age >= 21 ? 1 : 0; }
  else if (c.bias === 'homer' && on) { bN = 1; bC = 1.5; }
  const est = p.ovr + nrmH('sv', c.id, p.id, 'n') * sdN + bN, ceil = p.tc + (nrmH('sv', c.id, p.id, 'c') * p.sig + nrmH('sv', c.id, p.id, 'c2') * 5) * mt * fC + bC;
  const base = m >= .99 ? 2 : m >= .8 ? 7 : 14, n = (on ? Math.round(base * (.7 + .1 * c.grade)) : 0) + 4 * ex;
  return { sid: c.id, est, ceil, sdN, sdC, n, how: ex && !on ? '파견 현장 관찰' : n <= 3 ? '영상·공개 기록' : ex ? '현장 관찰·영상 + 파견 관찰' : '현장 관찰·영상', sm, on, ex };
}
// 우리 평가 = 공개 정보(오차 큼) + 스카우트 보고의 역분산 가중 (가중치는 스카우트가 밝힌 불확실성 — 실제 오차가 아님)
function scoutApply(cls, m) {
  if (!G || !G.scouts) return; ensureScoutTraits(); const date = dateStr();
  for (const p of cls) { if (p.drafted) continue;
    const pN = p.sig * .6 * m * 1.25, pC = Math.hypot(p.sig, 5) * m * 1.25;
    let wN = 1 / pN ** 2, wC = 1 / pC ** 2, sN = (p.ovr + p.z1 * pN) * wN, sC = (p.tc + (p.z2 * p.sig + p.z3 * 5) * m * 1.25) * wC;
    const V = []; for (const c of G.scouts) { const v = scoutView(c, p, m); if (!v) continue; V.push(v);
      sN += v.est / v.sdN ** 2; wN += 1 / v.sdN ** 2; sC += v.ceil / v.sdC ** 2; wC += 1 / v.sdC ** 2; fileReport(p, c, v, date); }
    const wk = typeof wkTerm === 'function' ? wkTerm(p) : null; if (wk) { V.push(Object.assign({ wk: 1 }, wk)); sN += wk.est / wk.sdN ** 2; wN += 1 / wk.sdN ** 2; sC += wk.ceil / wk.sdC ** 2; wC += 1 / wk.sdC ** 2; }   // 우리 개인 워크아웃 관찰(workout.js)
    const ps = typeof pstObs === 'function' ? pstObs(p) : null; if (ps) { sN += ps.est / ps.sdN ** 2; wN += 1 / ps.sdN ** 2; }   // 공개 경기 기록(pstat.js): 현재 기량만. 공개 정보라 보고서 엇갈림(V) 계산에는 넣지 않는다
    p.est = sN / wN; p.estCeil = sC / wC; p.sdN = 1 / Math.sqrt(wN); p.sdC = 1 / Math.sqrt(wC);
    if (V.length >= 2) {   // 보고서끼리 엇갈리면 종합 범위도 넓힌다 (가중 분산)
      const dN = Math.sqrt(V.reduce((a, v) => a + (v.est - p.est) ** 2 / v.sdN ** 2, 0) / V.reduce((a, v) => a + 1 / v.sdN ** 2, 0)), VC = V.filter(v => !v.wk), dC = VC.length >= 2 ? Math.sqrt(VC.reduce((a, v) => a + (v.ceil - p.estCeil) ** 2 / v.sdC ** 2, 0) / VC.reduce((a, v) => a + 1 / v.sdC ** 2, 0)) : 0;   // 워크아웃은 상한 엇갈림 계산에서 뺀다(드릴은 상한을 거의 말하지 않음)
      p.sdN = Math.max(p.sdN, dN); p.sdC = Math.max(p.sdC, dC); }
    p.m = p.sdN / (p.sig * .6); }
}
// 보고서 기록: 관찰 내용이 달라졌을 때만 새로 쌓는다 (이전 보고서는 과거 관측으로 남음, 스카우트별 최근 3건)
function fileReport(p, c, v, date) {
  const L = G.sreps[p.id] = G.sreps[p.id] || [], mine = L.filter(r => r.sid === c.id), last = mine[mine.length - 1];
  if (last && last.n === v.n && last.how === v.how && Math.abs(last.sdC - v.sdC) < .05) return;
  L.push({ sid: c.id, nm: c.name, gr: c.grade, d: date, y: G.year, n: v.n, how: v.how, est: +v.est.toFixed(1), ceil: +v.ceil.toFixed(1), sdN: +v.sdN.toFixed(2), sdC: +v.sdC.toFixed(2), sm: v.sm, bias: c.bias, spec: c.spec });
  if (mine.length >= 3) L.splice(L.indexOf(mine[0]), 1);
}
// 현재 유효한 보고서 (재직 중인 스카우트의 최신본)
function curReports(p) { ensureScoutTraits(); const L = (G.sreps && G.sreps[p.id]) || [], out = []; for (const c of G.scouts) { const r = L.filter(x => x.sid === c.id).pop(); if (r && scoutView(c, p, G.scoutT || 1)) out.push(r); } return out; }
// 의견 문장 (관측 사실과 분리)
function repOpinion(r) {
  const now = r.est >= 74 ? '바로 로테이션에 들 수 있는 기량' : r.est >= 68 ? '1~2년 육성하면 로테이션 경쟁' : '장기 육성이 필요한 단계';
  const up = r.ceil >= 86 ? '올스타급까지 갈 수 있는 상한' : r.ceil >= 80 ? '주전급 상한' : r.ceil >= 74 ? '로테이션 선수 상한' : '벤치 자원 수준의 상한';
  const conf = r.n <= 3 && r.sdC > 3 ? '영상·기록 위주라 직접 볼 필요가 있습니다' : r.sdC <= 4 ? '확신이 있는 편입니다' : r.sdC <= 6 ? '표본이 조금 더 필요합니다' : '아직 판단을 유보하는 단계입니다';
  return `${now}, ${up}으로 봅니다. ${conf}.${r.sm ? ` (${SPEC_KO[r.spec]} 전문)` : ''}`;
}
const rng1 = (x, s) => grRng(x, s);   /* 등급 범위(game.js grRng — 화면 2K식 눈금을 등급으로) */
// 평가 엇갈림: 현재 보고서끼리 상한 4 이상 또는 현재 기량 3 이상 차이
function repSplit(p) {
  const R = curReports(p); if (R.length < 2) return null; let a = null, b = null, gap = 0;
  for (const x of R) for (const y of R) if (x !== y) { const dc = Math.abs(x.ceil - y.ceil), dn = Math.abs(x.est - y.est);   // 각자 밝힌 불확실성을 감안해도 크게 다를 때만
    const g = Math.max(dc >= 5 ? dc / (2 * Math.hypot(x.sdC, y.sdC)) : 0, dn >= 3.5 ? dn / (2 * Math.hypot(x.sdN, y.sdN)) : 0); if (g > gap) { gap = g; a = x.ceil >= y.ceil ? x : y; b = a === x ? y : x; } }
  if (gap < 1) return null;
  const why = r => `${r.nm}: ${r.how} ${r.n}경기${r.sm ? `, ${SPEC_KO[r.spec]} 전문` : ''}, 성향 ${BIAS_KO[r.bias]}`;
  return { hi: a, lo: b, txt: `평가 엇갈림 — ${a.nm}는 상한 ${rng1(a.ceil, a.sdC)}, ${b.nm}는 ${rng1(b.ceil, b.sdC)}로 봅니다. 근거: ${why(a)} / ${why(b)}.` };
}

// ── 추가 관찰 요청 ──
function scoutCls() { return G.phase === 'draft' && G.draft ? null : G.scout; }
function requestObs(sid, pid) {
  ensureScoutTraits(); const c = G.scouts.find(x => x.id === sid), cls = scoutCls(), p = cls && cls.find(x => x.id === pid);
  if (!c) return { ok: false, msg: '그 스카우트가 없습니다.' }; if (!p) return { ok: false, msg: '지금은 파견할 수 없습니다(드래프트 기간이거나 대상이 없음).' };
  if (G.sreq.some(q => q.sid === sid)) return { ok: false, msg: `${c.name}은(는) 이미 다른 파견 중입니다.` };
  if ((c.trips || 0) >= TRIP_MAX) return { ok: false, msg: `${c.name}의 이번 시즌 파견 횟수(${TRIP_MAX}회)를 다 썼습니다.` };
  if (typeof ownerTripCharge === 'function') { const tg = ownerTripCharge(); if (tg) return tg; }
  c.trips = (c.trips || 0) + 1; G.sreq.push({ sid, pid, due: (G.clock || 0) + TRIP_DAYS, d: dateStr() });
  return { ok: true, msg: `${c.name}을(를) ${p.name} 관찰에 파견 — 약 ${TRIP_DAYS}일 뒤 보고 (이번 시즌 ${c.trips}/${TRIP_MAX}회)` };
}
function scoutTick() {
  if (!G || !G.sreq || !G.sreq.length) return; const cls = scoutCls();
  for (const q of G.sreq.slice()) { if ((G.clock || 0) < q.due) continue; G.sreq.splice(G.sreq.indexOf(q), 1);
    const c = G.scouts.find(x => x.id === q.sid), p = cls && cls.find(x => x.id === q.pid); if (!c || !p) continue;
    G.sobs[p.id] = G.sobs[p.id] || {}; G.sobs[p.id][c.id] = (G.sobs[p.id][c.id] || 0) + 1; refineScout(cls, G.scoutT || 1);
    const r = (G.sreps[p.id] || []).filter(x => x.sid === c.id).pop(), sp = repSplit(p);
    addMsg({ from: '스카우트팀', title: `추가 관찰 보고: ${p.name} (${c.name})`, body: `관찰: ${r.how} 누적 ${r.n}경기 (${r.d} 기준)\n의견: ${repOpinion(r)}\n현재 기량 ${rng1(r.est, r.sdN)} · 상한 ${rng1(r.ceil, r.sdC)} (이 스카우트의 추정 범위)${sp ? '\n\n' + sp.txt : ''}\n\n스카우트 > 드래프트 후보에서 보고서 전체를 볼 수 있습니다.` }); }
}
function scoutSeason() { for (const c of G.scouts || []) { if (c.reg) { c.exp = c.exp || {}; c.exp[c.reg] = (c.exp[c.reg] || 0) + 1; } c.trips = 0; } }   // 시즌 경과: 담당 지역 경력 +1 (지역을 옮겨도 경력 유지)
// 드래프트 종료: 보고서 정리. 우리 지명 선수는 지명 당시 우리 평가를 남긴다
function scoutPurge() {
  if (!G.sreps) return;
  for (const pid of Object.keys(G.sreps)) { const p = findPlayer(+pid); if (p && p.team === me() && p.draftYear === G.year) { const R = G.sreps[pid]; p.draftRep = { d: dateStr(), est: +p.est.toFixed(1), ceil: +p.estCeil.toFixed(1), sdN: +(p.sdN || 0).toFixed(2), sdC: +(p.sdC || 0).toFixed(2), n: R.length, who: [...new Set(R.map(r => r.nm))] }; } }
  G.sreps = {}; G.sobs = {}; G.sreq = [];
}

// ═══ AI 구단 자체 드래프트 보드 (룰_드래프트 §42, 드래프트데이 8-2·8-4) ═══
// - 각 AI 구단은 자기 스카우팅(예산 등급에 따른 오차)으로 후보를 보고, 공개 빅보드(외부 여론)와 섞어 BPA를 만든다.
// - 팀 상황(승수)별 BPA/니즈 가중치, 포지션·아키타입 니즈 매칭. 1~3순위는 빅보드 존중, 클래스당 최대 1회 서프라이즈.
// - 드래프트 당일 변동은 드래프트 시작 시점의 별도 시드(G.draft.salt) — 같은 시점 저장/불러오기면 같은 결과.
// - AI는 사용자 스카우트 평가(p.est/estCeil)를 보지 않는다. 화면에는 지명 이유(BPA/니즈)와 빅보드 대비 괴리만 표시.
const SCB_KO = { H: '스카우팅 투자 큼', M: '스카우팅 투자 보통', L: '스카우팅 투자 작음' };
const teamScoutTier = t => { const h = hrand('scb', t); return h < .3 ? 'H' : h < .75 ? 'M' : 'L'; };
const SIT = [[25, .75, .2], [38, .6, .3], [45, .4, .45], [55, .25, .6], [99, .15, .7]];   // [승수 이하, BPA 가중치, 현재 기량 비중]
function teamSit(t) { const w = (G.wins && G.wins[t] != null) ? G.wins[t] : 41; return SIT.find(x => w <= x[0]); }
// 팀 t가 보는 후보 p (숨은 계산: 실제 능력 + 팀·선수별 고정 관측 오차)
function aiView(t, p) {
  const f = { H: .55, M: .75, L: 1 }[teamScoutTier(t)] * (p.overseas ? 1.3 : 1) * .6 * (typeof wkAIMul === 'function' ? wkAIMul(t, p) : 1);   // 그 구단이 워크아웃한 후보는 오차 감소(workout.js)   // 드래프트 시점(시즌 말) 관측
  const sA = p.sig * .6 * f, eA = p.ovr + nrmH('ai', t, p.id, 'n') * sA, ps = typeof pstObs === 'function' ? pstObs(p) : null;   // 공개 경기 기록(pstat.js)은 모든 구단이 본다
  return { est: ps ? (eA / sA ** 2 + ps.est / ps.sdN ** 2) / (1 / sA ** 2 + 1 / ps.sdN ** 2) : eA, ceil: p.tc + (nrmH('ai', t, p.id, 'c') * p.sig + nrmH('ai', t, p.id, 'c2') * 5) * f };
}
// 로스터 니즈: 포지션군(가드/윙/빅맨) 인원·최고 추정 OVR, 아키타입 보유 여부 (관측값만)
function teamNeed(t, p) {
  const R = G.teams[t], g = posGrp(p), same = R.filter(q => posGrp(q) === g), seen = q => q.drafted && G.phase === 'draft' && q.draftYear === G.year ? aiView(t, q).est : q.est;   // 방금 지명한 신인은 AI 자기 관측(우리 스카우트 추정 아님)
  const best = same.reduce((a, q) => Math.max(a, seen(q)), 0);
  const crit = same.length <= 2 || best < 76, archGap = !R.some(q => q.arch === p.arch);
  if (crit && archGap) return [3, 'Perfect Fit']; if (crit || archGap) return [2, 'Good Fit']; if (same.length <= 3) return [1, '대체 가능'];
  if (same.length >= 7) return [-1.5, '포지션 과잉']; return [0, '니즈 무관'];
}
function aiBoardScore(t, p, salt) {
  const [, bpaW, a] = typeof glDraftSit === 'function' ? glDraftSit(t) : teamSit(t), v = aiView(t, p), own = a * v.est + (1 - a) * v.ceil, wOwn = { H: .5, M: .4, L: .3 }[teamScoutTier(t)];   // 투자가 작은 팀일수록 외부 여론(빅보드)에 기댐
  const bpa = wOwn * own + (1 - wOwn) * p.board, [np, fit] = teamNeed(t, p), needW = 1 - bpaW;
  const ch = draftChemTerm(t, p);
  const med = typeof cmbAIPenalty === 'function' ? cmbAIPenalty(t, p) : 0;   // 공개 메디컬 소견 × 팀 위험 회피(combine.js)
  return { sc: bpa + np * needW * 1.1 + nrmH('dday', salt, t, p.id) * .5 + ch + med, bpa, np, fit, needW, ch };
}
/* 케미·성격 고려(aichem.js 재사용): 그 팀의 로테이션과 맞는지(−3~+2.5점)를 지명 점수에 더한다. 신인은 성격을 덜 알기에 반영을 줄인다(스카우팅 투자가 큰 팀일수록 더 본다).
   신인의 추정 OVR은 우리 스카우트 값이 아니라 그 팀 자체 관측(aiView)을 쓴다(N11). 반환은 지명 점수에 더할 값(−1.5~+1.3). 난수 미사용. */
function draftChemTerm(t, p) {
  if (typeof achFit !== 'function' || p.team != null && !p.stashOf) return 0;
  const v = aiView(t, p), f = achFit(t, Object.assign({}, p, { est: v.est })); return f.v * { H: .5, M: .4, L: .28 }[teamScoutTier(t)];
}
function aiDraftChoice(i) {
  const d = G.draft, t = d.seq[i], rem = d.cls.filter(x => !x.drafted); if (!rem.length) return null;
  if (d.salt == null) d.salt = RNG.s >>> 0;
  if (d.surp == null) d.surp = hrand('surp', d.salt) < .12 ? Math.floor(hrand('surpi', d.salt) * 3) : -1;
  if (i < 3 && i !== d.surp) { d.why = d.why || {}; d.why[rem[0].id] = ['빅보드 존중', null]; return rem[0]; }
  const win = rem.slice(0, i < 30 ? 12 : 18);   // 현실적 후보 범위: 빅보드 기준 남은 상위 12명(2라운드 18명) 안에서 자체 보드로 고른다
  let best = null; for (const p of win) { const r = aiBoardScore(t, p, d.salt); if (!best || r.sc > best.r.sc) best = { p, r }; }
  const byBpa = win.map(p => [p, aiBoardScore(t, p, d.salt).bpa]).sort((a, b) => b[1] - a[1])[0][0];
  const noCh = win.map(p => [p, aiBoardScore(t, p, d.salt)]).sort((a, b) => (b[1].sc - b[1].ch) - (a[1].sc - a[1].ch))[0][0], chemPick = i >= 3 && best.p !== noCh && best.r.ch >= .4;   // 케미 점수가 아니었다면 다른 선수를 골랐을 때만 '케미 고려'
  d.why = d.why || {}; d.why[best.p.id] = [chemPick ? '케미 고려' : i < 3 ? (best.p === rem[0] ? '빅보드 존중' : '서프라이즈 픽') : best.p === byBpa ? (best.r.np > 0 ? '복합(BPA+니즈)' : 'BPA') : '니즈 우선', best.r.fit];
  return best.p;
}
// 지명 직후: 빅보드 대비 괴리 표시·소식 (1라운드 REACH/STEAL)
function draftNote(e, p) {
  const d = G.draft, bb = d.cls.indexOf(p) + 1, w = d.why && d.why[p.id]; e.bb = bb; if (w) { e.why = w[0]; e.fit = w[1]; }
  if (typeof pressPick === 'function') pressPick(e, p);
  if (typeof stashAtPick === 'function') stashAtPick(e, p);
  if (typeof wkAtPick === 'function') wkAtPick(e, p);
  if (e.t === G.user || e.n > 30) return; const df = bb - e.n;
  if (df >= 6) say(`🔥 REACH? ${ABBR[e.t]} ${e.n}순위 ${p.name} (빅보드 ${bb}위)${e.why === '니즈 우선' ? ' — 니즈 픽' : ''}`, 'news');
  else if (df <= -6) say(`🚨 STEAL! ${ABBR[e.t]} ${e.n}순위 ${p.name} (빅보드 ${bb}위)`, 'hot');
}
function draftSummary() {
  const L = (G.draft && G.draft.log || []).filter(e => e.n <= 30 && e.bb); if (!L.length || G.user == null) return;
  const reach = L.slice().sort((a, b) => (b.bb - b.n) - (a.bb - a.n))[0], steal = L.slice().sort((a, b) => (a.bb - a.n) - (b.bb - b.n))[0];
  const off = L.filter(e => Math.abs(e.bb - e.n) >= 3).length;
  addMsg({ from: '스카우트팀', title: `${seasonLabel()} 드래프트 결과 분석 — 빅보드 vs 실제 지명`, body: `1라운드 30명 중 빅보드와 3순위 이상 차이 난 지명: ${off}명.\n최대 REACH: ${ABBR[reach.t]} ${reach.n}순위 ${reach.name} (빅보드 ${reach.bb}위${reach.why ? ', ' + reach.why : ''})\n최대 STEAL: ${ABBR[steal.t]} ${steal.n}순위 ${steal.name} (빅보드 ${steal.bb}위)\n각 구단은 자체 스카우팅과 팀 니즈로 보드를 짭니다. 빅보드는 외부 여론일 뿐이며, 누가 옳았는지는 몇 년 뒤에 드러납니다.` });
}

/* ═══ 선수 카드 스카우팅 리포트 (2026-12-14, 사용자 요청 "선수카드에 스카우팅 리포트 상세하게") ═══
   실제 프런트가 보는 것만: 우리 관측(game.js obsV·obsSd — 우리 선수는 코치진, 다른 팀은 공개 추정, 후보는 스카우트 종합), 공개 기록 성향(p.tn), 공개 컴바인·경기 기록.
   숨은 OVR·잠재·정점·성장 난수는 쓰지 않는다. 잠재력은 숫자 대신 말과 등급 범위(스카우트 상한 추정이 있는 젊은 선수만).
   같은 포지션군 리그 평균과 비교해 강점·약점을 고른다(평균은 원 능력치에서 바로 — rtSync를 부르지 않아 상태 불변). 표시 전용, 주 난수 미사용. */
let SR_REF = null;
function srRef() {   /* 포지션군별 화면 능력치 평균·표준편차(하루 한 번 계산) */
  const key = G.year + ':' + (G.S ? G.S.day : -1) + ':' + G.phase; if (SR_REF && SR_REF.key === key) return SR_REF;
  const acc = { G: [], W: [], B: [] }; for (const L of Object.values(G.teams)) for (const q of L) if (q.at) acc[rtGrp(q)].push(q.at.map((v, i) => rt2k(RT_AT[i], v)));
  const ref = { key }; for (const g in acc) { const A = acc[g], n = A.length || 1; const m = RT_AT.map((k, i) => A.reduce((a, r) => a + r[i], 0) / n), sd = RT_AT.map((k, i) => Math.max(4, Math.sqrt(A.reduce((a, r) => a + (r[i] - m[i]) ** 2, 0) / n))); ref[g] = { m, sd }; }
  return (SR_REF = ref);
}
const SR_ROLE = [[93, '리그 최상위 스타'], [88, '올스타급'], [84, '확실한 주전'], [80, '주전급'], [76, '로테이션 핵심'], [72, '로테이션 선수'], [68, '벤치 자원'], [0, '로스터 끝자리·육성 대상']];
const SR_POS = { PG: '포인트가드', SG: '슈팅가드', SF: '스몰포워드', PF: '파워포워드', C: '센터' };
const srRole = v => SR_ROLE.find(([t]) => v >= t)[1];
function srConf(p) { const s = obsSd(p); return s <= .6 ? '확신 높음' : s <= 1.2 ? '어느 정도 확신' : s <= 2 ? '표본이 더 필요' : '판단 유보 단계'; }
function srStyle(p) {   /* 기록 성향(공개 기록 비율)을 말로: 리그 평균 대비 뚜렷한 것만 */
  const t = p.tn; if (!t) return []; const o = [];
  if (t[0] >= .5) o.push('슛의 절반 이상을 3점으로 던지는 슈터형'); else if (t[0] <= .12) o.push('3점을 거의 던지지 않음');
  if (t[1] >= .42) o.push('림 근처 마무리 위주'); if (t[3] >= .2) o.push('중거리 비중이 큰 편');
  if (t[4] >= 28) o.push('팀 공격의 중심(사용률 높음)'); else if (t[4] <= 14) o.push('공을 오래 쥐지 않는 역할');
  if (t[5] >= 28) o.push('주 볼 배급원'); else if (t[5] >= 20) o.push('패스로 기회를 만드는 편');
  if (t[7] >= .4) o.push('파울을 잘 얻어냄'); if (t[10] >= 22) o.push('수비 리바운드를 적극적으로 걷어냄'); if (t[9] >= 9) o.push('공격 리바운드 가담이 많음');
  if (t[12] >= 4) o.push('골밑 블록 위협'); if (t[11] >= 2.2) o.push('스틸로 공을 뺏는 수비'); if (t[6] >= 15) o.push('턴오버가 잦은 편');
  return o.slice(0, 4);
}
function srOutlook(p) {   /* 발전 전망: 나이·관측 추이·스카우트 상한(범위)만 */
  const a = p.age, H = (p.hist || []).filter(h => h[5] != null), tr = H.length >= 2 ? H[H.length - 1][5] - H[H.length - 2][5] : null;
  const ceil = p.estCeil != null && a <= 24 && (p.draftYear != null ? G.year - p.draftYear <= 3 : true) ? ` 스카우트가 본 상한은 ${ceilShow(p)} 범위입니다.` : '';
  const base = a <= 21 ? '아직 몸과 기술이 다 자라지 않은 나이라 성장 여지가 큽니다.' : a <= 24 ? '성장 구간이 남아 있어 한두 단계 더 오를 수 있습니다.' : a <= 27 ? '전성기에 들어서는 나이입니다. 큰 변화보다 지금 수준이 이어질 가능성이 큽니다.' : a <= 30 ? '전성기 나이입니다. 운동능력은 서서히 꺾이기 시작할 수 있습니다.' : a <= 33 ? '운동능력부터 하락이 시작되는 나이입니다. 슈팅·농구 IQ가 버팀목입니다.' : '하락 위험이 큰 나이입니다. 큰 부상 뒤에는 기량이 크게 꺾일 수 있습니다.';
  const t = tr == null ? '' : tr >= 1.5 ? ' 지난 시즌보다 평가가 올라 상승세입니다.' : tr <= -1.5 ? ' 지난 시즌보다 평가가 내려갔습니다.' : '';
  return base + t + ceil;
}
function scoutRepCard(p) {
  if (!p || typeof obsV !== 'function') return ''; const A = typeof rtShown === 'function' ? rtShown(p) : null, v = o2k(obsV(p)), g = A ? rtGrp(p) : null;
  const who = obsWho(p), own = isOwnObs(p), R = p.team == null && p.tc != null && typeof curReports === 'function' && G.scouts ? curReports(p) : [];
  let str = [], wk = [];
  if (A) { const ref = srRef()[g], z = RT_AT.map((k, i) => [k, (A[i] - ref.m[i]) / ref.sd[i], A[i]]).filter(([k]) => !(g === 'G' && ['intd', 'blk', 'oreb', 'postc', 'hook'].includes(k)));
    const nm = ([k, , x]) => `${RT_KO[k]} <b class="${grCls(grL(x))}">${grL(x)}</b>`;
    str = z.filter(x => x[1] >= .6 && x[2] >= 69.5).sort((a, b) => b[1] - a[1]).slice(0, 4).map(nm); wk = z.filter(x => x[1] <= -.6 || x[2] < 49.5).sort((a, b) => a[1] - b[1]).slice(0, 3).map(nm); }   /* 강점 = 포지션 평균보다 뚜렷이 높고 리그 기준 C+ 이상, 약점 = 뚜렷이 낮거나 F */
  const grp = (ks) => { if (!A) return '—'; const x = ks.reduce((a, k) => a + A[RT_IX[k]], 0) / ks.length; return grL(x); };
  const sty = srStyle(p), arch = ARCH_KO[p.arch] ? ARCH_KO[p.arch] + (p.arch2 && ARCH_KO[p.arch2] ? ' / ' + ARCH_KO[p.arch2] : '') : '';
  const src = own ? '코치진 평가 — 훈련·경기를 매일 지켜본 판단이라 범위가 좁습니다' : p.team == null && p.tc != null && !obsMin(p) ? `스카우트 종합 — 현재 보고서 ${R.length}건${R.length ? ` (${[...new Set(R.map(r => r.nm))].join(', ')})` : ', 담당 스카우트 없이 공개 정보뿐'}` : `프로 스카우팅 — 공개 기록·영상 기준(리그 누적 출전 ${Math.round(obsMin(p)).toLocaleString()}분)`;
  return `<div class="card mt-10"><h3>스카우팅 리포트 <span class="r small dim">${who} · ${srConf(p)}</span></h3>
  <div class="small"><b>${SR_POS[posKo(p)] || posKo(p)} · ${esc(arch)}</b> — 지금 기량은 <b>${srRole(v)}</b>(OVR ${ovrRng(p)})로 봅니다.</div>
  <div class="small mt-6"><b>강점</b> ${str.length ? str.join(' · ') : '<span class="dim">리그 수준에서 내세울 무기는 아직 없음</span>'}</div>${wk.length ? `<div class="small mt-4"><b>약점</b> ${wk.join(' · ')}</div>` : ''}
  <div class="small mt-4"><b>묶음 평가</b> 슈팅 ${grp(['three', 'mid', 'ft'])} · 마무리 ${grp(['close', 'layup', 'dunk'])} · 플레이메이킹 ${grp(['pass', 'handle', 'spdball'])} · 외곽 수비 ${grp(['perim', 'lat', 'stl'])} · 골밑 수비 ${grp(['intd', 'blk', 'diq'])} · 리바운드 ${grp(['oreb', 'dreb'])} · 운동능력 ${grp(['spd', 'acc', 'vert', 'str'])}</div>
  ${sty.length ? `<div class="small mt-4"><b>플레이 스타일</b> ${sty.join(' · ')}</div>` : ''}
  <div class="small mt-4"><b>전망</b> ${srOutlook(p)}</div>
  <div class="small dim mt-6">${src}. 강점·약점은 같은 포지션 리그 선수와 비교한 것입니다. 어디까지 클지는 정해진 숫자가 아니라 관측이 쌓이며 바뀌는 판단입니다.</div></div>`;
}
if (typeof module !== 'undefined') module.exports = { posGrp };
