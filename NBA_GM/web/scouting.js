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
const posGrp = p => { const o = posOf(p.arch); return o === 'PG' || o === 'SG' ? 'G' : o === 'SF' ? 'W' : 'B'; };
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
    p.est = sN / wN; p.estCeil = sC / wC; p.sdN = 1 / Math.sqrt(wN); p.sdC = 1 / Math.sqrt(wC);
    if (V.length >= 2) {   // 보고서끼리 엇갈리면 종합 범위도 넓힌다 (가중 분산)
      const dN = Math.sqrt(V.reduce((a, v) => a + (v.est - p.est) ** 2 / v.sdN ** 2, 0) / V.reduce((a, v) => a + 1 / v.sdN ** 2, 0)), dC = Math.sqrt(V.reduce((a, v) => a + (v.ceil - p.estCeil) ** 2 / v.sdC ** 2, 0) / V.reduce((a, v) => a + 1 / v.sdC ** 2, 0));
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
const rng1 = (x, s) => `${Math.round(x - s)}~${Math.round(x + s)}`;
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
if (typeof module !== 'undefined') module.exports = { posGrp };
