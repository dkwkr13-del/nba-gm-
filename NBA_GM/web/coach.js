'use strict';
/* 감독 핫시트·경질·감독 대화 (룰_AI시스템UI §12-C 핫시트 & 경질, 룰_팀운영 §22 핫시트, 내러티브_팀다이나믹 CO-01/CO-02, 통합개발프롬프트 A.2·D.6).
   - 핫시트(0~100, 숨김): 30구단 감독 모두. 10경기마다 최근 성적(.400 이하 +12, .600 이상 −12), 5연패 +10, 우승 집착형 구단주 + 부진 +10,
     시즌 말 플레이오프 진출 −30·30승 미만 +15 후 절반으로 감쇠. AI는 80+이면 7일마다 30% 확률, 100이면 즉시 경질(시즌 중) → 대행 → 7일 뒤 후보 시장에서 선임.
     오프시즌 경질도 핫시트를 따른다(무작위 교체 + 핫시트 35 이상, 또는 70 이상). 우리 감독은 우리가 정한다: 핫시트 80+면 구단주가 거취를 묻는다(경질/신임 표명).
     화면: 우리 감독은 '입지'(말), 다른 구단은 70 넘을 때 언론 보도만. 수치 비공개.
   - 우리 감독 경질(시즌 중 가능): 잔여 계약 50% 지급(룰 12-C), 선수단 불안(기분 소폭 하락), 대행 체제 → 후보 시장에서 즉시 선임 가능.
   - 감독 대화(D.6): GM이 출전 확대를 요청하면 감독이 실제 상태(로테이션 격차·의료 제한·훈련 태도·순위 경쟁·감독 유형·GM과의 신뢰)를 근거로
     수용/관찰 기간 제안/반대한다. GM은 관찰 기간(10경기, 결과는 실제 기록으로 판정)·훈련 과제·직권 지시·철회 중 고른다. 결과는 로테이션(promoteTargets)과 관계에 반영.
     의료 제한 중인 선수는 직권 지시도 불가(건강 우선). 직권 지시가 쌓이면 감독이 공개적으로 불편함을 드러낼 수 있다(핫시트 상승).
   - 수치는 설계 추정값. 주 난수 미사용(hrand). staff.js 다음에 로드. */

function hsOf(t) { const S = ensureStaff(); if (!S) return 0; S.hs = S.hs || {}; if (S.hs[t] == null) S.hs[t] = 12 + Math.floor(hrand('hs0', S.salt, t) * 20); return S.hs[t]; }
function hsAdd(t, d) { const S = ensureStaff(); if (!S) return; const v = hsOf(t); S.hs[t] = clamp(v + d, 0, 100); }
const hsWords = v => v < 30 ? '안정' : v < 55 ? '압박을 받는 중' : v < 80 ? '흔들리는 중' : '위태(경질 여론)';
const ownArchT = t => t === G.user && typeof ensureOwner === 'function' && ensureOwner() ? ensureOwner().arch : typeof ownerArchOf === 'function' ? ownerArchOf(t) : 'legacy';

function coachDay(S) {   // playDay 끝(S.day 증가 뒤)
  const St = ensureStaff(); if (!St) return; S.hsW = S.hsW || {}; S.hsN = S.hsN || {}; const d = S.day;
  for (let t = 0; t < 30; t++) {
    S.hsSk = S.hsSk || {}; const sk = S.streak[t]; if (sk > -5) delete S.hsSk[t]; else if (sk % 5 === 0 && S.hsSk[t] !== sk) { S.hsSk[t] = sk; hsAdd(t, 10); }   /* 연패가 끊기면 다시 셈 */
    if (d % 10 === 0) { const p = S.hsW[t] || [0, 0], W = S.rec[t][0] - p[0], L = S.rec[t][1] - p[1], g = W + L; S.hsW[t] = S.rec[t].slice();
      if (g >= 6) { const pct = W / g; if (pct <= .4) hsAdd(t, 12 + (ownArchT(t) === 'win' ? 10 : 0)); else if (pct >= .6) hsAdd(t, -12); }
      if (t !== G.user && hsOf(t) >= 70 && !S.hsN[t] && St.t[t].hc && !St.t[t].hc.interim) { S.hsN[t] = 1; say(`[언론] ${teamName(t)} ${St.t[t].hc.name} 감독 입지 흔들 — ${S.rec[t][0]}승 ${S.rec[t][1]}패, 구단 안팎에서 교체론`, 'news'); } }
    const x = St.t[t].hc;
    if (t !== G.user && x && !x.interim && d % 7 === 0 && d >= 21 && d <= 70 && hrand('hsfire', St.salt, t, G.year, d) < (hsOf(t) >= 100 ? .12 : hsOf(t) >= 85 ? .02 : 0)) coachFire(t, true);   /* 2026-12-14 실제 수준: 시즌 중 경질은 한 해 1~3명(2024-25 SAC·MEM·DEN, 2023-24 WAS), 대개 12월 이후 → 21경기일 이후 · 핫시트 100은 주 12%, 85+는 주 2% */
    if (t !== G.user && x && x.interim && St.intD && St.intD[t] != null && d - St.intD[t] >= 7) { delete St.intD[t]; St.t[t].hc = null; aiStfHire(t, 'hc'); const n = St.t[t].hc; if (n) { n.since = G.year; St.hs[t] = 10; say(`[스태프] ${teamName(t)}, 새 감독 ${n.name}(${n.arch}) 선임 — 대행 체제 종료`); } }
  }
  const u = G.user; if (u != null && hsOf(u) >= 80 && !S.hsOwn && St.t[u].hc && !St.t[u].hc.interim) { S.hsOwn = 1; const x = St.t[u].hc;
    addMsg({ from: '구단주', type: 'coach_hot', crit: true, title: `구단주: ${x.name} 감독 거취`, body: `구단 안팎에서 ${x.name} 감독 교체론이 커지고 있습니다(현재 ${S.rec[u][0]}승 ${S.rec[u][1]}패). 단장의 판단을 듣고 싶습니다.\n경질하면 잔여 계약의 50%를 지급하고 대행 체제로 가며, 후보 시장에서 바로 새 감독을 선임할 수 있습니다. 신임을 표명하면 감독에게 힘이 실리지만, 성적이 계속 나쁘면 책임은 단장에게 돌아옵니다.`,
      opts: [{ k: 'fire', l: '감독 경질' }, { k: 'back', l: '신임 표명' }], def: 'back', data: { sid: x.id } }); }
  for (const p of G.teams[u] || []) if (p.cDir && p.cDir.kind === 'trial' && d >= p.cDir.to) coachTrialEnd(p);
}
function coachHotDecide(m, key) {
  const u = G.user, x = ensureStaff().t[u].hc; if (!x || x.id !== m.data.sid) { m.res = '해당 감독이 이미 바뀌었습니다'; return; }
  if (key === 'fire') { coachFire(u, true); m.res = `${x.name} 감독 경질`; }
  else { hsAdd(u, -15); G.metrics.owner = clamp(G.metrics.owner - 2, 0, 100); cTrust(x, +1, '구단주 앞에서 단장이 신임을 표명했다'); m.res = `${x.name} 감독 신임 표명`; }
}
function coachFire(t, mid) {
  const S = ensureStaff(), x = S.t[t].hc, k = price(G.year); if (!x) return null;
  if (t === G.user && typeof ensureFin === 'function') { const f = ensureFin(), buy = x.sal * Math.max(0, x.yrs) * k * .5; if (f && buy > 0) { f.cur.stf = (f.cur.stf || 0) + buy; finLog('staff', `감독 ${x.name} 경질 — 잔여 계약 50% 지급`, -buy); }
    for (const p of G.teams[t]) { p.mood = Math.max(0, (p.mood || 60) - 3); if (p.cDir && p.cDir.kind !== 'force') p.cDir = null; } }
  x.team = null; x.yrs = 0; x.exT = t; x.exY = G.year; x.pub = clamp(x.pub - .1, 0, 1); x.fired = (x.fired || 0) + 1; S.fa.push(x);
  const it = stfNew('hc', 'int' + t + '_' + G.year + '_' + (G.S ? G.S.day : 'off')); it.q = .3 + hrand('intq', S.salt, it.id) * .2; it.pub = .2; it.interim = true; it.team = t; it.since = G.year; it.yrs = 0; it.sal = STF_SAL.hc[0];
  S.t[t].hc = it; S.hs[t] = 10; S.intD = S.intD || {}; if (mid && G.S) S.intD[t] = G.S.day; if (!G.coachNew.includes(t)) G.coachNew.push(t); if (G.phase === 'reg' || G.phase === 'pre') assignRoles(t);
  if (t === G.user && typeof pressCall === 'function') pressCall('coachfire', `[기자회견 요청] ${x.name} 감독 경질`, `${x.name} 감독 경질을 두고 기자회견 요청이 들어왔습니다. 답변에 따라 팬 여론·언론·구단주 신뢰가 달라집니다.`, { name: x.name });
  say(mid ? `속보: ${teamName(t)}, ${x.name} 감독 해임. 구단 성명: "이 시점에서 변화가 필요하다고 판단했다." ${it.name} 코치가 임시 감독을 맡는다.` : `[스태프] ${teamName(t)}, ${x.name} 감독과 결별`, 'hot');
  return it;
}
function coachSeasonEnd() {   // stfOffseason 앞부분(AI 경질 판정 전): 시즌 결과 반영 후 감쇠
  const S = ensureStaff(); if (!S) return; const po = G.po, made = t => po && po.seeds && (po.seeds.E.includes(t) || po.seeds.W.includes(t));
  for (let t = 0; t < 30; t++) { const W = G.wins[t] != null ? G.wins[t] : 41; let v = hsOf(t); if (made(t)) v -= 30; else if (W < 30) v += 15; S.hs[t] = clamp(v, 0, 100); }
}
function coachSeasonDecay() { const S = ensureStaff(); for (let t = 0; t < 30; t++) S.hs[t] = Math.round(hsOf(t) * .5); for (const p of G.teams[G.user] || []) p.cDir = null; }

// ── 감독 대화 ──
function cPerson(x) { ensureTalk(); const id = 'CO' + x.id; return G.people[id] || (G.people[id] = { id, kind: 'coach', name: x.name, tone: TONES[Math.floor(hrand('ctone', x.id) * 4)], trust: 0, tension: 0 }); }
function cTrust(x, d, why) { const q = cPerson(x); q.trust = clamp(q.trust + d, -10, 10); if (why) remember(q.id, 'coach', why); }
const cView = (x, p) => p.ovr + (hrand('cview', x.id, p.id, G.year) - .5) * (1 - x.q) * 5;   // 감독의 눈(숨김): 역량 낮을수록 어긋남
function coachRead(pid) {
  const u = G.user, p = findPlayer(+pid), St = ensureStaff(), x = St && St.t[u].hc; if (!p || p.team !== u) return { ok: false, msg: '우리 선수가 아닙니다' }; if (!x) return { ok: false, msg: '감독이 공석입니다' };
  if (!['reg', 'pre'].includes(G.phase)) return { ok: false, msg: '출전 시간 논의는 프리시즌·정규시즌에 합니다' };
  if (p.cDir) return { ok: false, msg: `${p.name}은(는) 이미 ${p.cDir.kind === 'trial' ? '관찰 기간' : p.cDir.kind === 'force' ? '직권 지시' : '합의된 역할'} 중입니다` };
  const R = G.teams[u].slice().sort((a, b) => b.est - a.est), cut = R[6] || R[R.length - 1], idx = R.indexOf(p); if (idx <= 6) return { ok: false, msg: `${p.name}은(는) 이미 주요 로테이션(7번째 안)에 있습니다` };
  const S = G.S, ret = S && S.ret && S.ret[p.id], why = []; let sc = 0;
  if (ret && ret.lim > 0) return { ok: true, p, x, stance: 'health', why: [`의료진이 출전 제한(${ret.lim}경기 남음)을 걸어 둔 상태입니다. 건강 문제가 먼저입니다.`] };
  const gap = cView(x, cut) - cView(x, p); if (gap > 4) { sc -= 1.2; why.push(`지금 로테이션 선수들(${cut.name} 등)과는 아직 격차가 큽니다.`); } else if (gap > 1.5) { sc -= .5; why.push(`${cut.name}보다 조금 모자란다고 봅니다.`); } else { sc += .5; why.push(`${cut.name}과(와) 비교해 해볼 만하다고 봅니다.`); }
  const we = workEthic(p); if (we < .35) { sc -= .5; why.push('훈련 태도가 기대에 못 미칩니다.'); } else if (we > .7) { sc += .3; why.push('훈련 태도는 좋습니다.'); }
  if (S && S.day >= 40 && G.phase === 'reg') { const rk = standings(conf(u)).indexOf(u) + 1; if (rk >= 5 && rk <= 10) { sc -= .6; why.push(`플레이오프 경쟁 중(컨퍼런스 ${rk}위)이라 실험이 부담스럽습니다.`); } else if (rk >= 12) { sc += .6; why.push('지금 순위라면 젊은 선수에게 기회를 줄 수 있는 시기입니다.'); } }
  if (x.arch === '선수 조련가' && p.age <= 24) { sc += .6; why.push('어린 선수를 키우는 건 제 일이기도 합니다.'); } else if (x.arch === '베테랑 멘토' && p.age <= 24) { sc -= .5; why.push('저는 검증된 선수로 경기를 운영하는 편입니다.'); } else if (x.arch === '데이터 분석가') why.push('기록으로 확인하고 싶습니다.');
  const tr = cPerson(x).trust; sc += tr * .08; if (tr <= -4) why.push('솔직히 최근 기용 간섭이 잦다고 느낍니다.');
  const stance = sc >= .5 ? 'yes' : sc >= -.6 ? 'trial' : 'no'; return { ok: true, p, x, stance, why };
}
const C_STANCE = { yes: '수용 — 역할을 늘려 보겠습니다', trial: '조건부 — 10경기 관찰 기간을 두고 판단하자고 합니다', no: '반대 — 지금은 아니라고 봅니다. 훈련 과제로 돌리자고 제안합니다', health: '불가 — 의료진 판단이 우선입니다' };
function coachAct(pid, act) {
  const r = coachRead(pid); if (!r.ok) return r; const { p, x, stance } = r, S = G.S, d = S ? S.day : 0;
  if (stance === 'health' && act !== 'drop') return { ok: false, msg: '의료 제한 중에는 출전 지시를 할 수 없습니다(건강 우선)' };
  if (act === 'accept') { if (stance !== 'yes') return { ok: false, msg: '감독이 수용하지 않았습니다' }; p.cDir = { kind: 'role', mpg: 18, from: d, y: G.year }; cTrust(x, +1, `${p.name} 기용 확대를 합의했다`); p.mood = Math.min(100, (p.mood || 60) + 6); assignRoles(G.user); return { ok: true, msg: `${x.name} 감독: "${p.name}에게 역할을 늘려 보겠습니다."` }; }
  if (act === 'trial') { const g0 = p.ss ? p.ss.g : 0, pts0 = p.ss ? p.ss.pts : 0, W0 = S ? S.rec[G.user][0] : 0, L0 = S ? S.rec[G.user][1] : 0;
    p.cDir = { kind: 'trial', mpg: 18, from: d, to: d + 10, y: G.year, g0, pts0, W0, L0 }; cTrust(x, stance === 'no' ? 0 : +1, `${p.name} 10경기 관찰 기간에 합의했다`); assignRoles(G.user); return { ok: true, msg: `관찰 기간 시작: ${p.name} 10경기 (결과는 실제 기록으로 판단)` }; }
  if (act === 'train') { const St = ensureStaff(); St.trn[p.id] = p.age <= 27 ? 'skill' : 'cond'; cTrust(x, +1, `${p.name}은(는) 훈련 과제로 돌리기로 했다`); p.mood = Math.max(0, (p.mood || 60) - 2); return { ok: true, msg: `${p.name}: 출전 대신 훈련 과제(${TR_KO[St.trn[p.id]]}) — 오프시즌 훈련 계획에 반영` }; }
  if (act === 'force') { p.cDir = { kind: 'force', mpg: 22, from: d, y: G.year }; cTrust(x, stance === 'yes' ? 0 : -2, `${p.name} 기용을 단장이 직권으로 지시했다`); p.mood = Math.min(100, (p.mood || 60) + 8); assignRoles(G.user);
    const q = cPerson(x); let pub = ''; if (q.trust <= -4 && hrand('cfeud', x.id, G.year, d, p.id) < .5) { hsAdd(G.user, 10); G.metrics.media = clamp((G.metrics.media || 50) - 2, 0, 100); pub = ' — 감독이 기자들 앞에서 불편한 기색을 보였다는 보도'; say(`[언론] ${teamName(G.user)} ${x.name} 감독, 기용 간섭에 불편한 기색 — "로테이션은 코칭스태프가 정한다"`, 'hot'); }
    return { ok: true, msg: `직권 지시: ${p.name} 출전 확대${pub}` }; }
  if (act === 'drop') { cTrust(x, +.5, null); return { ok: true, msg: '요청 철회' }; }
  return { ok: false, msg: '알 수 없는 선택' };
}
function coachTrialEnd(p) {
  const c = p.cDir, S = G.S, x = ensureStaff().t[G.user].hc; if (!c || !S) return; const g = (p.ss ? p.ss.g : 0) - c.g0, pts = (p.ss ? p.ss.pts : 0) - c.pts0, W = S.rec[G.user][0] - c.W0, L = S.rec[G.user][1] - c.L0, ppg = g ? pts / g : 0;
  const good = g >= 6 && (ppg >= 8 || (ppg >= 5 && W >= L)); p.cDir = good ? { kind: 'role', mpg: 18, from: S.day, y: G.year } : null; if (x) cTrust(x, good ? +1 : 0, `${p.name} 관찰 기간 결과: ${g}경기 평균 ${ppg.toFixed(1)}점, 팀 ${W}승 ${L}패`);
  addMsg({ from: x ? `${x.name} 감독` : '코치진', type: 'info', title: `관찰 기간 결과: ${p.name}`, body: `${g}경기 평균 ${ppg.toFixed(1)}점, 그 기간 팀 ${W}승 ${L}패 (이 세이브 경기 기록).\n${good ? '역할을 유지하겠습니다.' : '원래 역할로 돌아갑니다. 훈련으로 더 다듬어야 합니다.'}` });
  if (G.user != null) assignRoles(G.user);
}
const cDirWords = c => !c ? '' : c.kind === 'trial' ? `관찰 기간(~${c.to}일차)` : c.kind === 'force' ? '직권 지시(시즌 끝까지)' : '합의된 역할 확대';
