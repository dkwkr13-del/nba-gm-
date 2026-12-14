'use strict';
/* 직원·훈련 (룰_팀운영 §22 감독 능력치·유형, §36/§56 훈련 시스템·개인 트레이너, 룰_선수시스템 부상 심각도·재부상, 룰_CBA재정 코칭 스태프 급여).
   - 30개 구단 모두 감독·선수개발 코치·수석 트레이너 3명을 둔다. 역량(q)은 숨김: 화면에는 유형·나이·경력·리그 평판(말, 실제 역량과 어긋날 수 있음)·재임 중 관측 기록만.
     AI 구단도 같은 효과식을 쓰고, 고용할 때 숨은 역량이 아니라 공개 평판으로 고른다.
   - 감독: 전술 유형이면 팀 경기력에 작게(±0.35 OVR 상당), 선수 조련가/베테랑 멘토는 어린 선수 성장/베테랑 쇠퇴에 반영. 우리 감독은 우리가 정한다(무작위 경질 없음).
   - 오프시즌 훈련: 선수별 포커스 1개(코치진 재량 기본). 성공 정도 = 근면(숨김)·인내(숨김)·나이·선수개발 코치·개인 트레이너. 결과는 말로만 보고.
     장기 부상(40경기+)을 당한 시즌에는 재활이 강제된다(§36). 과훈련은 다음 캠프 전 부상으로 이어질 수 있다.
   - 개인 트레이너(§56): 스탠다드 $0.5M · 굿 $1.0M · 엘리트 $2.0M/시즌(물가 반영). 훈련 성공 +5/+10/+20%p, 쇠퇴 완화(굿·엘리트), 엘리트는 부상 위험 -15%. 자기관리가 아주 나쁜 선수는 거부할 수 있다.
   - 부상: 수석 트레이너가 발생률·결장 기간에 작용. 10경기 이상 결장 뒤 복귀하면 20경기 재발 위험 구간(재발 시 심각도 상향), 같은 부상 3회 이상이면 취약.
     복귀 직후 출전 제한(기본 8경기)·감각 저하는 경기력에 작게 반영. 우리 선수는 제한 유지/즉시 정상 출전을 고른다.
   - 효과 계수는 설계 추정값(실측 아님). 주 난수열을 쓰지 않는다(hrand). career.js 다음에 로드. */

const STF_KO = { hc: '감독', dev: '선수개발 코치', med: '수석 트레이너' }, STF_ROLES = ['hc', 'dev', 'med'];
const STF_ARCH = { hc: ['공격 전술가', '수비 설계자', '선수 조련가', '시스템 코치', '베테랑 멘토', '데이터 분석가'], dev: ['유망주 육성', '슈팅 교정', '베테랑 관리'], med: ['부상 예방', '재활 전문', '체력 관리'] };
const STF_DESC = { hc: '팀 경기력·로테이션 운영. 선수 조련가는 어린 선수 성장, 베테랑 멘토는 베테랑 관리에 강점', dev: '오프시즌 훈련 성과와 선수 훈련 태도 평가의 정확도', med: '부상 빈도·결장 기간·복귀 관리' };
const STF_SAL = { hc: [3, 10], dev: [.6, 2], med: [.8, 2.5] };   /* 2026-27 M$. 감독급 $3~10M(룰_CBA재정 §코칭 스태프 급여), 코치·트레이너는 설계 추정 */
const STF_BASE = 9;                                               /* 평균 구단 스태프 인건비(운영비에서 분리해 '스태프' 항목으로) */
const TR_KO = { auto: '코치진 재량', skill: '기술 훈련', shoot: '슈팅 정밀', body: '체형 관리(내구)', cond: '컨디셔닝(체력)', rehab: '재활' };
const TR_TXT = { auto: '27세 이하는 기술 훈련, 28세 이상은 컨디셔닝', skill: '전반적인 기량 향상', shoot: '슛 효율(TS) 개선, 기량 향상은 작게', body: '다음 시즌 부상 위험 감소(누적 최대 3단계), 기량 향상 없음', cond: '베테랑 쇠퇴 완화·컨디션 유지', rehab: '부상 회복(장기 부상 시즌에는 강제)' };
const PT_KO = ['없음', '스탠다드', '굿', '엘리트'], PT_COST = [0, .5, 1, 2], PT_SUC = [0, .05, .10, .20], PT_DEC = [0, 0, .2, .3];

function ensureStaff() {
  if (!G || !G.teams) return null; if (G.staff && G.staff.t) return G.staff;
  const S = G.staff = { n: 0, salt: RNG.s >>> 0, t: {}, fa: [], trn: {}, pt: {}, res: {}, inj: {}, injLast: null, hcHired: null };
  for (let t = 0; t < 30; t++) { S.t[t] = {}; for (const r of STF_ROLES) { const x = stfNew(r, 't' + t); x.team = t; x.since = G.year - Math.floor(hrand('stfsince', S.salt, x.id) * 4); S.t[t][r] = x; } }
  stfPool(); return S;
}
function stfNew(role, salt) {
  const S = G.staff, id = 'S' + (++S.n), r = k => hrand('stf', S.salt, id, salt, k);
  const q = clamp(.5 + (r('q') - .5) * .9 + (r('q2') - .5) * .3, .05, .98), pub = clamp(q + (r('pub') - .5) * .5, 0, 1), [lo, hi] = STF_SAL[role];
  return { id, role, name: hpick(FIRST, 'sfn', S.salt, id) + ' ' + hpick(LAST, 'sln', S.salt, id), arch: hpick(STF_ARCH[role], 'sar', S.salt, id), q, pub,
    age: 34 + Math.floor(r('age') * 28), sal: +clamp(lo + (hi - lo) * (.15 + .85 * pub) * (.85 + .3 * r('s')), lo, hi).toFixed(2), yrs: 1 + Math.floor(r('y') * 4), team: null, since: null, car: [] };
}
function stfPool() {   // 무소속 후보: 역할별 10~14명 유지
  const S = G.staff; for (const r of STF_ROLES) { let n = S.fa.filter(x => x.role === r).length; while (n++ < 10) S.fa.push(stfNew(r, 'fa' + G.year));
    const L = S.fa.filter(x => x.role === r).sort((a, b) => b.pub - a.pub); for (const x of L.slice(14)) S.fa.splice(S.fa.indexOf(x), 1); }
}
const stfOf = (t, r) => { const S = ensureStaff(); return S && S.t[t] ? S.t[t][r] || null : null; };
const stfQ = (t, r) => { const x = stfOf(t, r); return x ? x.q : .3; };   // 공석 = 대행 체제(낮은 수준)
const stfArch = (t, r) => { const x = stfOf(t, r); return x ? x.arch : null; };
const stfAsk = x => +(x.sal * (x.team == null ? 1 : 1.05)).toFixed(2);   // 2026-27 M$
const stfCanHire = () => G && G.user != null && ['draft', 'off', 'pre'].includes(G.phase);
const stfCanHireRole = r => stfCanHire() || (G && G.user != null && r === 'hc' && G.phase === 'reg' && (!stfOf(G.user, 'hc') || stfOf(G.user, 'hc').interim));
function stfPubWords(x) { const v = x.pub; return v >= .8 ? '리그 정상급으로 평가받음' : v >= .62 ? '평가 좋음' : v >= .4 ? '무난하다는 평' : v >= .22 ? '물음표가 붙음' : '평판 낮음'; }

// ── 경기력·부상 (engine.js strength/playDay에서 호출) ──
function stfTeamAdj(t) {   // strength 단위(로테이션 평균 OVR−70 스케일)
  const x = stfOf(t, 'hc'); if (!x) return -.15; const tac = ['공격 전술가', '수비 설계자', '시스템 코치', '데이터 분석가'].includes(x.arch) ? 1 : .5; return (x.q - .5) * .7 * tac;
}
function stfPen(S, p) { const r = S.ret && S.ret[p.id]; if (!r) return 0; return (r.lim > 0 ? 3 : 0) + (r.rust > 0 ? 1.5 : 0); }   // 출전 제한(분 감소)·복귀 감각 저하
const ptOf = p => { const S = G.staff, x = S && S.pt[p.id]; return x && x.y === G.year && p.team === G.user ? x.tier : 0; };
function stfInjMul(S, p, t) {
  const mq = stfQ(t, 'med'); let m = (1 - .3 * (mq - .5)) * (stfArch(t, 'med') === '부상 예방' ? .94 : 1) * (1 - .06 * (p.dur || 0));
  const r = S.ret && S.ret[p.id]; if (r && r.g > 0) m *= r.lim > 0 ? 1.12 : stfArch(t, 'med') === '재활 전문' ? 1.25 : 1.4;
  const H = p.injH || [], last = H.length ? H[H.length - 1].k : null; if (last && H.filter(x => x.k === last).length >= 3) m *= 1.5;
  if (ptOf(p) === 3) m *= .85; return m;
}
const stfInjLen = t => (1 - .3 * (stfQ(t, 'med') - .5)) * (stfArch(t, 'med') === '재활 전문' ? .92 : 1);
function stfReinj(S, p, g) { const r = S.ret && S.ret[p.id]; if (!r || r.g <= 0) return null; return { g: g === 999 ? 999 : Math.round(g * 1.6) + 3 }; }   // 재발: 심각도 한 단계 위
function stfInjRec(S, p, t, g, txt) {
  const k = txt.replace(/^재발 — /, ''); (p.injH = p.injH || []).push({ y: G.year, d: S.day, k, g: g === 999 ? 999 : g, re: txt !== k }); if (p.injH.length > 10) p.injH.shift(); if (typeof injBodyRec === 'function') injBodyRec(p, k, g);
  const St = ensureStaff(); St.inj[t] = (St.inj[t] || 0) + Math.min(g, 82 - S.day); if (S.ret) delete S.ret[p.id];
}
function stfDay(S) {   // 하루 한 번(playDay 시작): 복귀 관리 구간 차감
  if (!S.ret) return; for (const id of Object.keys(S.ret)) { if (S.inj[id]) continue; const r = S.ret[id]; r.g--; if (r.lim > 0) r.lim--; if (r.rust > 0) r.rust--; if (r.g <= 0 && r.lim <= 0 && r.rust <= 0) delete S.ret[id]; }
}
function stfReturn(S, p, o) {   // 부상 복귀 직후
  if (!o || !(o.g0 >= 10) || typeof p.team !== 'number') return; S.ret = S.ret || {}; const t = p.team, user = t === G.user;
  const lim = user ? 8 : hrand('stflim', p.id, G.year, S.day) < stfQ(t, 'med') ? 8 : 0; S.ret[p.id] = { g: 20, rust: o.g0 >= 30 ? 5 : 2, lim };
  if (user) { const md = stfOf(t, 'med');
    addMsg({ from: md ? `${md.name} (수석 트레이너)` : '의료진', type: 'stf_ret', title: `${p.name} 복귀 관리`, body: `${p.name}이(가) ${o.txt}에서 복귀했습니다(${o.g0}경기 결장). 앞으로 20경기는 재발 위험 구간입니다 — 재발하면 더 길게 빠질 수 있습니다.\n출전 제한(8경기)을 걸면 재발 위험이 크게 줄지만 그동안 경기력 기여가 줄어듭니다.`,
      opts: [{ k: 'lim', l: '출전 제한 유지(8경기)' }, { k: 'full', l: '즉시 정상 출전' }], def: 'lim', data: { pid: p.id } }); }
}
function stfRetDecide(m, key) {
  const S = G.S, p = findPlayer(m.data.pid); if (!S || !p) { m.res = '해당 없음'; return; } const r = (S.ret = S.ret || {})[p.id];
  if (!r) { m.res = '복귀 관리 기간이 이미 끝났습니다'; return; } r.lim = key === 'full' ? 0 : Math.max(r.lim, 8); m.res = key === 'full' ? `${p.name} 즉시 정상 출전` : `${p.name} 출전 제한 유지`;
}
function stfToggleLim(pid) {
  const S = G.S, p = findPlayer(+pid); if (!S || !p || p.team !== G.user) return { ok: false, msg: '대상이 아닙니다' }; const r = (S.ret = S.ret || {})[p.id];
  if (!r || r.g <= 0) return { ok: false, msg: '복귀 관리 구간이 아닙니다' }; r.lim = r.lim > 0 ? 0 : Math.min(8, r.g); return { ok: true, msg: r.lim ? `${p.name} 출전 제한(${r.lim}경기)` : `${p.name} 출전 제한 해제` };
}
function stfSeasonStart(S) {   // startReg: 시즌 아웃 부상자 복귀 관리·오프시즌 훈련 부상·미결 계약 메시지
  for (const m of G.inbox || []) if (m.type === 'stf_exp' && m.opts && m.st !== 'done') { m.st = 'done'; stfExpDecide(m, m.def); m.res = '개막 — 기본안: ' + m.res; }
  S.ret = S.ret || {};
  for (const t in G.teams) for (const p of G.teams[t]) {
    if (p.trInj && p.trInj.y === G.year) { S.inj[p.id] = { g: p.trInj.g, txt: '오프시즌 훈련 중 부상', g0: p.trInj.g }; p.trInj = null; if (+t === G.user) say(`[부상] ${p.name} — 오프시즌 훈련 중 부상 (약 ${S.inj[p.id].g}경기 결장)`, 'injury'); continue; }
    const H = p.injH || [], h = H[H.length - 1]; if (h && h.y === G.year - 1 && h.g >= 40) S.ret[p.id] = { g: 20, rust: 10, lim: +t === G.user || hrand('stflim0', p.id, G.year) < stfQ(+t, 'med') ? 8 : 0 };
  }
}

// ── 오프시즌 훈련 (grow에서 호출, 주 난수 미사용) ──
const workEthic = p => hrand('trait', p.id, 'work');
function weWords(p) {   // 선수개발 코치의 평가: 코치 역량이 낮을수록 어긋난다
  const x = stfOf(G.user, 'dev'); if (!x) return '평가 없음(공석)'; const v = workEthic(p) + (hrand('wex', p.id, x.id) - .5) * (.7 - .6 * x.q);
  return v > .75 ? '매우 성실' : v > .55 ? '성실' : v > .35 ? '보통' : '자기관리 아쉬움';
}
const trFocus = p => { const S = G.staff; return (S && p.team === G.user && S.trn[p.id]) || 'auto'; };
const trForced = p => (p.injH || []).some(x => x.y === G.year && x.g >= 40);
function stfGrow(p) {
  const S = ensureStaff(); if (!S || typeof p.team !== 'number' || !G.teams[p.team] || !G.teams[p.team].includes(p)) return 0;
  const t = p.team, a = p.age, user = t === G.user; let f = user ? trFocus(p) : 'auto'; if (trForced(p)) f = 'rehab'; else if (f === 'rehab' || f === 'auto') f = a <= 27 ? 'skill' : 'cond';
  const dq = stfQ(t, 'dev'), da = stfArch(t, 'dev'), hq = stfQ(t, 'hc'), ha = stfArch(t, 'hc'), pt = user ? ptOf(p) : 0, ageF = a <= 25 ? 1 : a <= 30 ? .77 : a <= 34 ? .62 : .38;
  const pr = workEthic(p) * .5 + hrand('trait', p.id, 'pat') * .3 + ageF * .2 + (dq - .5) * .2 + PT_SUC[pt] + (hrand('trn', p.id, G.year) - .5) * .3;
  const tier = pr >= .9 ? 3 : pr >= .7 ? 2 : pr >= .5 ? 1 : pr >= .3 ? 0 : -1, i = tier + 1; let rb = 0;
  if (f === 'skill') rb = [-.5, -.2, .1, .5, 1][i];
  else if (f === 'shoot') { rb = [-.3, 0, .05, .15, .25][i]; p.ts = clamp((p.ts || .54) + [-.002, 0, .003, .006, .009][i] + (da === '슈팅 교정' ? .002 * (tier > 0) : 0), .45, .68); }
  else if (f === 'body') { if (tier >= 1) p.dur = Math.min(3, (p.dur || 0) + 1); }
  else if (f === 'cond') { rb = (a >= 29 ? [0, .1, .3, .5, .7] : [-.2, 0, .1, .3, .4])[i]; p.condY = G.year; }
  else if (f === 'rehab') rb = (stfQ(t, 'med') - .5) * 1.2 + (stfArch(t, 'med') === '재활 전문' ? .3 : 0);
  if (a <= 24) rb += (dq - .5) * (da === '유망주 육성' ? .6 : .3) + (ha === '선수 조련가' ? (hq - .4) * .4 : 0);
  if (a >= 30) rb += (da === '베테랑 관리' ? (dq - .3) * .4 : 0) + (ha === '베테랑 멘토' ? (hq - .3) * .3 : 0) - driftExp(a) * PT_DEC[pt];
  if (a >= 35 && rb > 0) rb *= .5;
  let inj = false; if (tier === -1 && f !== 'rehab' && hrand('trinj', p.id, G.year) < .25) { p.trInj = { y: G.year + 1, g: 3 + Math.floor(hrand('trinjg', p.id, G.year) * 12) }; inj = true; }
  if (user) S.res[p.id] = { y: G.year, f, tier: f === 'rehab' ? null : tier, inj, pt };
  return rb;
}
function stfAfterGrow(p) { if (p.condY === G.year && p.avail < 1) p.avail = Math.min(1, p.avail + .2); }   // grow 끝(avail 판정 뒤)
const TIER_KO = { 3: '기대 이상의 큰 성과', 2: '뚜렷한 성과', 1: '소폭 향상', 0: '변화 미미', '-1': '역효과(과훈련)' };
function trResWords(p) {
  const r = G.staff && G.staff.res[p.id]; if (!r) return '<span class="dim">기록 없음</span>';
  const base = r.f === 'rehab' ? '재활 진행' : r.f === 'body' ? (r.tier >= 1 ? '내구도 관리 성과' : '내구도 변화 없음') : TIER_KO[r.tier];
  return `${seasonLabel(r.y)} ${TR_KO[r.f]}: ${base}${r.inj ? ' · <span class="bad">훈련 중 부상</span>' : ''}`;
}
function stfSetFocus(pid, f) { const p = findPlayer(+pid), S = ensureStaff(); if (!p || p.team !== G.user || !TR_KO[f] || f === 'rehab') return; if (f === 'auto') delete S.trn[p.id]; else S.trn[p.id] = f; }
function ptHire(pid, tier) {
  const p = findPlayer(+pid), S = ensureStaff(); if (!p || p.team !== G.user) return { ok: false, msg: '우리 선수가 아닙니다' }; tier = +tier;
  const cur = S.pt[p.id]; if (cur && cur.y === G.year) return { ok: false, msg: '이번 시즌 개인 트레이너 결정은 이미 내렸습니다' }; if (!(tier >= 1 && tier <= 3)) return { ok: false, msg: '등급을 고르세요' };
  if (workEthic(p) < .15 && hrand('ptref', p.id, G.year) < .5) { S.pt[p.id] = { tier: 0, y: G.year, ref: true }; return { ok: false, msg: `${p.name}이(가) 개인 트레이너를 거부했습니다` }; }
  const cost = PT_COST[tier] * price(G.year), f = typeof ensureFin === 'function' ? ensureFin() : null; S.pt[p.id] = { tier, y: G.year };
  if (f) { f.cur.stf = (f.cur.stf || 0) + cost; finLog('staff', `${p.name} 개인 트레이너(${PT_KO[tier]})`, -cost); }
  return { ok: true, msg: `${p.name} 개인 트레이너(${PT_KO[tier]}) 고용 — ${'$' + cost.toFixed(1)}M` };
}

// ── 재정 (finance.js finStatement) ──
function stfPay(t, user) { const k = price(G.year); let s = 0; for (const r of STF_ROLES) { const x = stfOf(t, r); s += (x ? x.sal : STF_SAL[r][0] * .6) * k; } return s + (user && G.fin ? (G.fin.cur.stf || 0) : 0); }

// ── 고용·해임 ──
function stfHire(role, id, terms) {   /* terms: 감독 면접 협상 결과 {sal, yrs, auto} (tactics.js hcOffer) — 없으면 후보의 요구 조건 그대로 */
  const S = ensureStaff(), c = S.fa.find(x => x.id === id && x.role === role); if (!stfCanHireRole(role)) return { ok: false, msg: '스태프 교체는 오프시즌(드래프트~프리시즌)에만 할 수 있습니다(감독 공석·대행 체제면 시즌 중에도 선임 가능)' }; if (!c) return { ok: false, msg: '후보를 찾을 수 없습니다' };
  const u = G.user, W = G.wins && G.wins[u] != null ? G.wins[u] : 41;
  if (c.decl === G.year || (!terms && c.pub >= .7 && W < 30 && hrand('stfdecl', c.id, G.year) < .5)) { c.decl = G.year; return { ok: false, msg: `${c.name}이(가) 제안을 거절했습니다 — 팀 상황을 이유로 들었습니다` }; }
  const k = price(G.year), f = typeof ensureFin === 'function' ? ensureFin() : null, old = S.t[u][role];
  if (old) { const buy = old.sal * Math.max(0, old.yrs) * k; if (f && buy > 0) { f.cur.stf = (f.cur.stf || 0) + buy; finLog('staff', `${STF_KO[role]} ${old.name} 해임 — 잔여 계약 지급`, -buy); }
    old.team = null; old.yrs = 0; old.exT = u; old.exY = G.year; old.sal = +(old.sal * .9).toFixed(2); if (!old.interim) S.fa.push(old); }
  const dm = role === 'hc' && !terms && typeof hcDemand === 'function' ? hcDemand(c) : null, tm = terms || (dm ? { sal: dm.sal, yrs: dm.yrs, auto: dm.auto } : null);
  S.fa.splice(S.fa.indexOf(c), 1); c.sal = tm ? tm.sal : stfAsk(c); c.yrs = tm ? tm.yrs : c.yrs || 2; c.auto = !!(tm && tm.auto); c.team = u; c.since = G.year; S.t[u][role] = c;
  if (role === 'hc' && c.auto && typeof ensureTac === 'function' && ensureTac().mode === 'gm') { G.tac.mode = 'coach'; say(`[전술] 전술 권한 보장 — 전술은 ${c.name} 감독에게 위임됩니다`); }
  if (role === 'hc') { if (G.phase === 'draft') S.hcHired = G.year; else if (!G.coachNew.includes(u)) G.coachNew.push(u); S.hs = S.hs || {}; S.hs[u] = 10; if (G.phase === 'reg') assignRoles(u); }
  if (role === 'hc' && typeof pressCall === 'function') pressCall('coachhire', `[기자회견] ${c.name} 감독 취임`, `${c.name} 감독 취임 기자회견이 열립니다. 단장도 함께 질문을 받습니다.`, { name: c.name });
  say(`[스태프] ${teamName(u)}, ${STF_KO[role]} ${c.name}(${c.arch}) 선임 — ${c.yrs}년`); return { ok: true, msg: `${STF_KO[role]} ${c.name} 선임${old ? ` (전임 ${old.name} 해임)` : ''}` };
}
function stfExpDecide(m, key) {
  const S = ensureStaff(), x = Object.values(S.t[G.user] || {}).find(y => y && y.id === m.data.sid); if (!x) { m.res = '해당 없음'; return; }
  if (key === 'renew') { x.sal = +(x.sal * 1.05).toFixed(2); x.yrs = 2; m.res = `${x.name} 재계약(2년)`; }
  else { S.t[G.user][x.role] = null; x.team = null; x.yrs = 0; S.fa.push(x); m.res = `${x.name}과(와) 결별 — ${STF_KO[x.role]} 공석(대행 체제)`; }
}
function aiStfHire(t, r) {   // AI: 공개 평판·예산으로 고른다(숨은 역량 모름)
  const S = G.staff, L = S.fa.filter(x => x.role === r && !(x.exT === t && x.exY >= G.year - 1)).sort((a, b) => (b.pub + hrand('aisf', t, b.id, G.year) * .2) - (a.pub + hrand('aisf', t, a.id, G.year) * .2)); const c = L[0]; if (!c) return;
  S.fa.splice(S.fa.indexOf(c), 1); c.team = t; c.auto = false; c.since = G.year + 1; c.yrs = 2 + Math.floor(hrand('aisy', t, c.id) * 3); c.sal = stfAsk(c); S.t[t][r] = c;
}
function stfOffseason() {   // offseasonRest(코치 교체 판정 뒤): 경력 기록·평판·계약 만료·AI 교체
  /* 2026-12-14 AI 감독 교체 빈도를 실제 수준으로: 한 해 감독 교체 약 6~7곳(시즌 중 1~3 + 시즌 뒤 4~5, 2024-25·2025-26 실제). 재건 팀은 감독을 남기기도 해 핫시트 80+여도 일부만 경질 */
  const S = ensureStaff(); if (!S) return; const Y = G.year;
  S.injLast = { y: Y, v: Object.assign({}, S.inj) }; S.inj = {};
  for (let t = 0; t < 30; t++) for (const r of STF_ROLES) { const x = S.t[t][r]; if (!x) continue; const W = G.wins[t] != null ? G.wins[t] : 41;
    x.car.push({ y: Y, t, W }); if (x.car.length > 15) x.car.shift();
    x.pub = clamp(x.pub + (x.q - x.pub) * .15 + (r === 'hc' ? clamp((W - 41) / 41, -1, 1) * .05 : 0) + (hrand('pubn', x.id, Y) - .5) * .06, 0, 1); x.age++; x.yrs--; }
  if (typeof coachSeasonEnd === 'function') coachSeasonEnd();
  for (const x of S.fa) { x.age++; x.pub = clamp(x.pub - .01, 0, 1); }
  S.fa = S.fa.filter(x => x.age < 72);
  const u = G.user, changed = []; if (u != null && S.hcHired === Y) changed.push(u); S.hcHired = null;
  for (let t = 0; t < 30; t++) { if (t === u) continue; const W = G.wins[t] != null ? G.wins[t] : 41;
    for (const r of STF_ROLES) { const hs = typeof hsOf === 'function' ? hsOf(t) : 50, x = S.t[t][r], fire = r === 'hc' ? !!x && (x.interim || (G.coachNew.includes(t) && hs >= 80 && hrand('hcnew', t, x.id, Y) < .5) || (hs >= 80 && hrand('hcoff', t, x.id, Y) < (hs >= 95 ? .65 : .3))) : x && x.yrs <= 0 && (W < 33 || hrand('aiexp', t, x.id, Y) < .35);
      if (x && (fire || x.age >= 70)) { x.team = null; x.yrs = 0; x.exT = t; x.exY = Y; if (!x.interim) { if (r === 'hc' && fire) x.pub = clamp(x.pub - .1, 0, 1); S.fa.push(x); } S.t[t][r] = null; if (r === 'hc') { changed.push(t); if (S.hs) S.hs[t] = 10; } } else if (x && x.yrs <= 0) { x.yrs = 2 + Math.floor(hrand('airen', t, x.id, Y) * 2); x.sal = +clamp(x.sal * (.95 + .2 * x.pub), STF_SAL[r][0], STF_SAL[r][1]).toFixed(2); }
      if (!S.t[t][r]) aiStfHire(t, r); } }
  if (u != null) for (const r of STF_ROLES) { const x = S.t[u][r]; if (!x || x.yrs > 0 || x.interim) continue;
    if (x.age >= 70) { S.t[u][r] = null; x.team = null; S.fa.push(x); say(`[스태프] ${STF_KO[r]} ${x.name} 은퇴 — 공석(대행 체제)`); continue; }
    addMsg({ from: '프런트', type: 'stf_exp', title: `${STF_KO[r]} ${x.name} 계약 만료`, body: `${STF_KO[r]} ${x.name}(${x.arch}, ${x.age}세)의 계약이 끝났습니다. 리그 평판: ${stfPubWords(x)}.\n재계약 조건: 2년 · 연 $${(x.sal * 1.05 * price(Y + 1)).toFixed(1)}M. 결별하면 직원·훈련 화면에서 후보를 영입할 때까지 대행 체제로 갑니다.`,
      opts: [{ k: 'renew', l: '재계약(2년)' }, { k: 'leave', l: '결별' }], def: 'renew', data: { sid: x.id } }); }
  G.coachNew = changed;   /* 실제로 감독이 바뀐 구단만 역할 재평가 */
  if (typeof coachSeasonDecay === 'function') coachSeasonDecay(); if (S.intD) S.intD = {};
  for (const p of allPlayers()) if (p.dur > 0 && hrand('durdec', p.id, Y) < .35) p.dur--;   // 내구 관리 효과는 서서히 옅어진다
  stfPool();
}
