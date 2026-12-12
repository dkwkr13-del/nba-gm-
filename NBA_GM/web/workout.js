'use strict';
/* 개인 워크아웃 초청 (드래프트_컴바인시스템 §9 Private Workout, 통합개발프롬프트 C.2 '워크아웃은 정보 획득 경로'·C.3 실제/관측 분리·C.5 워크아웃으로 평가가 바뀐다)
   - 기간: 플레이오프 기간(정규시즌 종료 ~ 드래프트 전). 초청 → 에이전트 답신(1~3 진행일 뒤, 소식함) → 수락 시 2~4 진행일 뒤 워크아웃 → 보고서(소식함).
     플레이오프가 끝날 때 남은 답신·일정은 드래프트 직전에 마저 처리한다(wkFlush).
   - 규칙(§9): 구단당 최대 8명, 선수 1명은 최대 6개 구단. 상위 투영 선수의 에이전트는 지명 예상 범위 밖 구단의 초청을 거절할 수 있고(에이전트 통제),
     상위 14명은 해시 8%로 일정 핑계 거절 → 우리와 관계 냉각(지명하면 첫 기분 −5).
   - 결과: 1:1 드릴·시스템 적합도·심층 인터뷰. 우리 평가에 '워크아웃 관찰' 1건이 더해져 현재 기량 오차가 크게, 상한 오차가 조금 줄어든다(scoutApply가 wkTerm을 부른다).
     임팩트 워크아웃(해시 5%)은 관찰을 부풀린다(+1.5/+2) — 1대1 드릴은 실전과 다르다(룰_드래프트 40 '워크아웃 전사'). 운동능력형 아키타입도 드릴에서 조금 좋아 보인다(+.8).
     인터뷰는 성격 4축 중 가장 뚜렷한 축의 관찰 단서 1건을 G.psObs에 남긴다(persona.js psObs). 계약 태도는 금전 축을 말로만.
   - 비공개 내용 유출(해시 2%): 뉴스가 나고 다른 29개 구단도 그 선수를 워크아웃한 것처럼 본다(우리 정보 우위 상실).
   - AI 구단도 예상 순번 주변 후보 최대 8명을 워크아웃한다(G.wk.ai). 워크아웃한 후보는 그 구단 자체 관측 오차가 줄어든다(aiView ×.85).
   - 숨은 값은 내지 않는다: 보고서는 우리 코치진이 본 추정 범위와 말. 확률·실제 OVR·AI 평가 비공개. 난수 미사용(hrand) — 주 난수열 불변.
   - 수치(8명·6구단·8%·5%·2%·오차 배율)는 설계 문서 값 또는 설계 추정. */
const WK_MAX = 8, WK_PLAYER_MAX = 6;
const wkDays = n => n * (G.phase === 'po' && G.po && G.po.mode === 'day' ? 2 : 1);   // 경기별 플레이오프는 진행 1회 = 이틀
function wkState() {
  if (!G) return null; const y = G.year;
  if (!G.wk || G.wk.y !== y) G.wk = { y, L: [], done: {}, ai: null, leak: [], cold: [] };
  return G.wk;
}
const wkCls = () => G.phase === 'draft' && G.draft ? G.draft.cls : G.scout;
const wkOpenNow = () => G && G.user != null && G.phase === 'po' && !!G.scout;
const wkEntry = pid => { const W = G.wk && G.wk.y === G.year ? G.wk : null; return W ? W.L.find(e => e.pid === pid) : null; };
const wkUsed = W => W.L.filter(e => e.st !== 'no').length;

/* 예상 순번: 정규시즌 성적 역순(로터리·보호·스왑 미반영 — 화면에도 '예상'으로만). t의 이번 드래프트 지명권 */
function wkRankOf() {
  const S = G.S, w = t => S && S.rec ? S.rec[t][0] : (G.wins && G.wins[t] != null ? G.wins[t] : 41);
  const ord = [...Array(30).keys()].sort((a, b) => w(a) - w(b) || hrand('wkord', G.year, a) - hrand('wkord', G.year, b)); const R = {}; ord.forEach((t, i) => R[t] = i + 1); return R;
}
function wkSlots(t, R) {
  if (G.phase === 'draft' && G.draft && G.draft.seq) return G.draft.seq.map((x, i) => x === t ? i + 1 : 0).filter(Boolean);   // 로터리 뒤: 실제 순번
  R = R || wkRankOf(); const D = typeof draftYearNow === 'function' ? draftYearNow() : 2027 + G.year;
  const K = (G.picks || []).filter(k => k.y === D && k.own === t && !k.cur);
  if (!G.picks) return [R[t], 30 + R[t]];
  return K.map(k => (k.rd === 1 ? 0 : 30) + R[k.orig]).sort((a, b) => a - b);
}

/* AI 구단 워크아웃 명단 (플레이오프 시작 시 1회, 해시). 좋은 순번 팀부터 — 선수당 최대 6구단 */
function wkAIPlan() {
  const W = wkState(), cls = wkCls(); if (!W || W.ai || !cls) return W; const R = wkRankOf(), ai = {}, cnt = {};
  const teams = [...Array(30).keys()].filter(t => t !== G.user).map(t => [t, wkSlots(t, R)]).sort((a, b) => (a[1][0] || 99) - (b[1][0] || 99));
  for (const [t, sl] of teams) { let n = 0; const want = sl.length ? WK_MAX - Math.floor(hrand('wkn', G.year, t) * 3) : 3;   // 지명권이 없는 구단은 미지명 영입용 3명
    const C = cls.slice(0, 60).map((p, i) => [p, i + 1]).filter(([, r]) => sl.length ? sl.some(s => r >= s - 3 && r <= s + 10) : r >= 30)
      .sort((a, b) => hrand('wkp', G.year, t, a[0].id) - hrand('wkp', G.year, t, b[0].id));
    for (const [p] of C) { if (n >= want) break; if ((cnt[p.id] || 0) >= WK_PLAYER_MAX) continue; (ai[p.id] = ai[p.id] || []).push(t); cnt[p.id] = (cnt[p.id] || 0) + 1; n++; } }
  W.ai = ai; return W;
}
const wkAICount = pid => { const W = wkAIPlan(); return W && W.ai ? (W.ai[pid] || []).length : 0; };
/* aiView 보정: 그 구단이 워크아웃했거나 유출된 선수는 관측 오차 ×.85 */
function wkAIMul(t, p) {
  const W = G && G.wk; if (!W || W.y !== p.draftYear || !W.ai) return 1;
  return (W.ai[p.id] || []).includes(t) || W.leak.includes(p.id) ? .85 : 1;
}

// ── 초청 ──
function wkInvite(pid) {
  if (!wkOpenNow()) return { ok: false, msg: G.phase === 'reg' ? '개인 워크아웃은 정규시즌이 끝난 뒤(플레이오프 기간) 초청할 수 있습니다.' : '지금은 워크아웃 기간이 아닙니다(플레이오프 기간 ~ 드래프트 전).' };
  const W = wkAIPlan(), p = G.scout.find(x => x.id === pid); if (!p) return { ok: false, msg: '드래프트 후보가 아닙니다.' };
  if (W.L.some(e => e.pid === pid)) return { ok: false, msg: `${p.name}에게는 이미 초청장을 보냈습니다.` };
  if (wkUsed(W) >= WK_MAX) return { ok: false, msg: `이번 드래프트 워크아웃 ${WK_MAX}명을 모두 잡았습니다.` };
  const k = 1 + Math.floor(hrand('wkans', G.year, pid) * 3); W.L.push({ pid, nm: p.name, st: 'ask', d: dateStr(), due: (G.clock || 0) + k });
  return { ok: true, msg: `${p.name} 측에 워크아웃 초청장을 보냈습니다 — 에이전트 답은 약 ${wkDays(k)}일 안에 소식함으로 옵니다 (${wkUsed(W)}/${WK_MAX}명).` };
}
/* 에이전트 판단 (숨은 계산, 해시). 반환 null = 수락, 아니면 거절 사유 */
function wkAgent(p, rank) {
  if (wkAICount(p.id) >= WK_PLAYER_MAX) return { why: `이미 ${WK_PLAYER_MAX}개 구단 워크아웃 일정이 잡혀 더 받지 않는다고 합니다(체력·일정 관리).` };
  const best = wkSlots(G.user)[0] || 61, gap = best - rank;
  if (rank <= 5 && gap > 8) return { why: '에이전트가 지명 예상 범위 밖 구단의 워크아웃은 받지 않겠다고 합니다. 상위 지명이 유력한 선수라 일정을 몇 구단으로 좁혔습니다.' };
  if (rank <= 14 && gap > 14 && hrand('wkag', G.year, p.id) < .6) return { why: '에이전트가 우리 예상 순번에서는 지명이 어렵다며 정중히 사양했습니다.' };
  if (rank <= 14 && hrand('wkcold', G.year, p.id) < .08) return { why: '에이전트 측이 일정을 이유로 거절했습니다. 다른 구단과는 워크아웃을 잡은 것으로 알려져, 우리와의 관계가 다소 냉각됐습니다.', cold: true };
  if (rank > 14 && rank <= 30 && hrand('wkhurt', G.year, p.id) < .04) return { why: '가벼운 부상 관리 중이라 워크아웃 일정을 모두 취소했다고 합니다.' };
  return null;
}
function wkTick(flush) {
  const W = G && G.wk; if (!W || W.y !== G.year || G.user == null) return; const cls = wkCls(); if (!cls) return; const now = G.clock || 0;
  for (const e of W.L) { const p = cls.find(x => x.id === e.pid); if (!p || p.drafted) continue;
    if (e.st === 'ask' && (flush || now >= e.due)) {
      const r = wkAgent(p, cls.indexOf(p) + 1); e.ad = dateStr();
      if (r) { e.st = 'no'; e.why = r.why; if (r.cold && !W.cold.includes(p.id)) W.cold.push(p.id);
        addMsg({ from: '스카우트팀', title: `워크아웃 거절: ${p.name}`, body: `${r.why}${r.cold ? '\n지명하게 되면 첫 인상이 좋지 않을 수 있습니다.' : ''}\n초청 횟수(${WK_MAX}명)는 차감되지 않았습니다.` }); }
      else { const k = 2 + Math.floor(hrand('wkset', G.year, p.id) * 3); e.st = 'set'; e.due = now + k;
        addMsg({ from: '스카우트팀', title: `워크아웃 수락: ${p.name}`, body: `${p.name} 측이 초청을 받아들였습니다. ${flush ? '드래프트 직전에' : `약 ${wkDays(k)}일 뒤`} 우리 시설에서 1:1 드릴·시스템 적합도 테스트·심층 인터뷰를 진행합니다.${wkAICount(p.id) ? `\n보도에 따르면 다른 구단 ${wkAICount(p.id)}곳과도 워크아웃 일정이 있습니다.` : ''}` }); } }
    if (e.st === 'set' && (flush || now >= e.due)) wkRun(p, e, flush); }
}
function wkFlush() { if (!G || G.user == null) return; wkAIPlan(); wkTick(true); if (G.wk && G.wk.L.some(e => e.st === 'done')) refineScout(G.draft ? G.draft.cls : G.scout, G.scoutT || .6); }

// ── 워크아웃 진행·보고서 ──
const WK_OFF = { motion: ['iq', 'sh'], iso: ['iso', 'sh'], pnr: ['pm', 'fin', 'sh'], space: ['sh', 'ath'], post: ['post', 'sh'], prince: ['iq', 'sh'] };
const WK_DEF = { man: ['dw'], zone: ['rim'], switch: ['dw', 'ath'], blitz: ['dw', 'ath'], drop: ['rim'] };
function wkFit(p) {   /* 우리 현재 전술에서 맞는 역할(공개 아키타입 기준, 말로만) */
  if (typeof tacOf !== 'function' || typeof TS === 'undefined') return '전술 정보가 없어 적합도를 보지 못했습니다.';
  const o = tacOf(G.user), on = (WK_OFF[o.off] || []).filter(k => TS[k].has(p.arch)), dn = (WK_DEF[o.def] || []).filter(k => TS[k].has(p.arch)), w = k => TS_KO[k];
  const A = `${TAC_OFF[o.off]} 공격`, B = `${TAC_DEF[o.def]} 수비`;
  if (on.length && dn.length) return `우리 ${A}의 ${w(on[0])}, ${B}의 ${w(dn[0])} 역할이 모두 맞습니다.`;
  if (on.length) return `우리 ${A}에서 ${w(on[0])} 역할이 맞습니다. ${B}에서는 뚜렷한 역할이 보이지 않았습니다.`;
  if (dn.length) return `우리 ${B}에서 ${w(dn[0])} 역할이 맞습니다. ${A}에서는 쓰임새가 애매합니다.`;
  return `우리 ${A}·${B}에서 맞는 역할이 뚜렷하지 않았습니다. 전술이 바뀌면 달라질 수 있습니다.`;
}
const WK_AXTXT = { 'work+': '훈련 루틴과 몸 관리 이야기를 먼저 꺼냈다', 'work-': '오프시즌 훈련 계획을 묻자 답이 모호했다', 'media+': '미디어·브랜드 이야기를 길게 했다', 'media-': '조명받는 것보다 조용히 농구하고 싶다고 했다',
  'coach+': '코치 지적을 바로 받아들이고 다음 드릴에서 고쳤다', 'coach-': '코치 지적에 자기 방식이 편하다고 답했다' };
function wkRun(p, e, flush) {
  const W = G.wk, imp = hrand('wkimp', G.year, p.id) < .05, ath = typeof TS !== 'undefined' && TS.ath.has(p.arch), T = typeof chTraits === 'function' ? chTraits(p) : null;
  const sdN = p.sig * .6 * .25, sdC = Math.hypot(p.sig, 5) * .6, bN = (imp ? 1.5 : 0) + (ath ? .8 : 0), bC = imp ? 2 : 0;
  const est = p.ovr + nrmH('wk', p.id, 'n') * sdN + bN, ceil = p.tc + (nrmH('wk', p.id, 'c') * p.sig + nrmH('wk', p.id, 'c2') * 5) * .6 + bC;
  let clue = null, ax = null;
  if (T) { const c = ['work', 'coach', 'media'].map(k => [k, T[k] - .5]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0]; if (Math.abs(c[1]) > .22) { ax = c[0] + (c[1] > 0 ? '+' : '-'); clue = WK_AXTXT[ax];
    if (typeof psObs === 'function') psObs(p, c[0], c[1] > 0 ? '+' : '-', '개인 워크아웃 면담', clue, true); } }
  const imprW = T ? (T.work + T.coach >= 1.25 ? '좋음 — 코치진이 다시 보고 싶다고 합니다' : T.work + T.coach <= .75 ? '아쉬움 — 집중력이 드릴 후반에 떨어졌습니다' : '보통') : '보통';
  const deal = T ? (T.money > .72 ? '낮음 — 계약 조건을 먼저 물었습니다' : T.money < .28 ? '높음 — 어디든 지명되면 바로 사인하겠다고 했습니다' : '보통') : '보통';
  const leak = hrand('wkleak', G.year, p.id) < .02, med = typeof cmbOurMed === 'function' ? cmbOurMed(p) : null;   // 컴바인 메디컬이 없는 선수만 우리 의료진 검사(combine.js)
  e.st = 'done'; e.wd = dateStr();
  W.done[p.id] = { d: dateStr(), est: +est.toFixed(1), ceil: +ceil.toFixed(1), sdN: +sdN.toFixed(2), sdC: +sdC.toFixed(2), imp, ath, fit: wkFit(p), clue, ax, impr: imprW, deal, leak, med };
  if (leak && !W.leak.includes(p.id)) { W.leak.push(p.id); say(`📰 비공개 워크아웃 유출 — ${p.name}의 ${TEAMS[G.user][1]} 워크아웃 영상이 SNS에 퍼졌습니다`, 'news'); }
  if (imp) say(`📰 ${p.name}, ${TEAMS[G.user][1]} 개인 워크아웃에서 강한 인상 — 구단 관계자 "오늘 본 것 중 최고"`, 'news');
  if (!flush) refineScout(G.scout, G.scoutT || 1);
  const D = W.done[p.id];
  addMsg({ from: '스카우트팀', title: `워크아웃 보고: ${p.name}`, body: `${D.d} 우리 시설 · 코치진·스카우트 참관\n① 1:1 드릴: ${imp ? '압도적인 워크아웃이었습니다. 다만 1대1 드릴은 실전과 다릅니다 — 수비 상대·경기 흐름이 없습니다.' : ath ? '운동능력이 드릴에서 돋보였습니다. 드릴은 운동능력형 선수를 좋아 보이게 하는 편입니다.' : '드릴 내용은 기존 보고서와 크게 다르지 않았습니다.'}\n   코치진 추정 범위: 현재 기량 ${rng1(D.est, D.sdN)} · 상한 ${rng1(D.ceil, D.sdC)}\n② 시스템 적합도: ${D.fit}\n③ 심층 인터뷰: 코치진 인상 ${D.impr}. 루키 계약 의지 ${D.deal}.${clue ? `\n   관찰 단서: ${clue}.` : '\n   뚜렷한 성향 단서는 얻지 못했습니다.'}${med ? `\n④ 메디컬(우리 의료진): ${CMB_MED_KO[med]}${med === 'major' ? ' — 과거 부상 후유증 소견. 입단 뒤 부상 위험이 클 수 있습니다.' : med === 'minor' ? ' — 관리가 필요한 소견이 있습니다.' : ''}` : ''}${leak ? '\n\n⚠ 워크아웃 영상이 외부로 유출됐습니다. 다른 구단도 같은 장면을 봤습니다.' : ''}\n\n워크아웃은 현재 기량 오차를 줄이지만 상한(미래)은 여전히 불확실합니다.` });
}
/* scoutApply 보조: 워크아웃 관찰 1건(역분산 가중에 더할 값). 없으면 null */
function wkTerm(p) {
  const W = G && G.wk; if (!W || W.y !== p.draftYear) return null; const D = W.done && W.done[p.id]; return D ? { est: D.est, ceil: D.ceil, sdN: D.sdN, sdC: D.sdC } : null;
}
/* 지명 직후(우리 지명): 워크아웃을 한 선수는 첫 기분 +3, 관계 냉각 선수는 −5 */
function wkAtPick(e, p) {
  const W = G.wk; if (!W || W.y !== G.year || e.t !== G.user) return;
  if (W.done[p.id]) { p.mood = Math.min(100, (p.mood || 70) + 3); e.wk = 1; }
  else if (W.cold.includes(p.id)) { p.mood = Math.max(0, (p.mood || 70) - 5); e.wk = -1; addMsg({ from: '스카우트팀', title: `관계 냉각 선수 지명: ${p.name}`, body: `워크아웃을 거절했던 ${p.name}을(를) 지명했습니다. 에이전트와의 첫 관계가 매끄럽지 않아 선수의 첫 인상이 좋지 않습니다.` }); }
}

// ── 화면 ──
function wkStatusWord(pid) {
  const e = wkEntry(pid); if (!e) return ''; return { ask: '워크아웃 답 대기', set: '워크아웃 예정', done: '워크아웃 완료', no: '워크아웃 거절' }[e.st] || '';
}
function wkTag(p) { const e = wkEntry(p.id); return e && e.st === 'done' ? ' <span class="tag" title="우리 개인 워크아웃 완료">W</span>' : ''; }
function wkSummary() {
  const W = G.wk && G.wk.y === G.year ? G.wk : null, open = wkOpenNow(), L = W ? W.L : [];
  const n = k => L.filter(e => e.st === k).length, used = W ? wkUsed(W) : 0;
  const sl = G.user != null && (G.phase === 'po' || G.phase === 'reg') ? wkSlots(G.user) : [];
  const head = open ? `초청 ${used}/${WK_MAX}명 · 답 대기 ${n('ask')} · 예정 ${n('set')} · 완료 ${n('done')}${n('no') ? ` · 거절 ${n('no')}` : ''}` : G.phase === 'reg' ? '정규시즌이 끝나면(플레이오프 기간) 초청할 수 있습니다' : G.phase === 'draft' && used ? `완료 ${n('done')}명${n('no') ? ` · 거절 ${n('no')}` : ''}` : '워크아웃 기간이 아닙니다';
  return `<div class="card mb-10"><h3>개인 워크아웃 <span class="r small muted">${head}</span></h3><div class="small muted">후보 이름을 눌러 초청합니다. 구단당 ${WK_MAX}명, 선수 1명은 최대 ${WK_PLAYER_MAX}개 구단. 에이전트 답은 며칠 뒤 소식함으로 옵니다. 상위 지명이 유력한 선수는 예상 순번이 먼 구단을 거절할 수 있습니다.${sl.length ? ` 우리 예상 순번(정규시즌 성적 기준, 로터리·보호 미반영): ${sl.slice(0, 3).join(', ')}번.` : G.phase === 'po' ? ' 이번 드래프트 지명권이 없습니다 — 미지명 영입 대비로만 의미가 있습니다.' : ''}</div></div>`;
}
function wkCard(p) {
  const e = wkEntry(p.id), W = G.wk, D = e && e.st === 'done' && W.done[p.id], ai = G.phase === 'po' || G.phase === 'draft' ? wkAICount(p.id) : 0;
  let b = '';
  if (D) b = `<div class="small"><b>${D.d}</b> 우리 시설 · 코치진 추정 범위: 현재 기량 ${rng1(D.est, D.sdN)} · 상한 ${rng1(D.ceil, D.sdC)}${D.imp ? ' <span class="gold">임팩트 워크아웃</span>' : ''}</div><div class="small">시스템 적합도: ${esc(D.fit)}</div><div class="small">인터뷰: 코치진 인상 ${esc(D.impr)} · 루키 계약 의지 ${esc(D.deal)}${D.clue ? ` · 관찰 단서: ${esc(D.clue)}` : ''}</div>${D.med ? `<div class="small ${D.med === 'major' ? 'bad' : ''}">메디컬(우리 의료진): ${CMB_MED_KO[D.med]}</div>` : ''}${D.leak ? '<div class="small bad">워크아웃 영상 유출 — 다른 구단도 같은 장면을 봤습니다.</div>' : ''}`;
  else if (e && e.st === 'no') b = `<div class="small bad">거절 (${e.ad}): ${esc(e.why)}</div>`;
  else if (e && e.st === 'ask') b = `<div class="small gold">초청장 발송 (${e.d}) — 에이전트 답 대기 중</div>`;
  else if (e && e.st === 'set') b = `<div class="small gold">수락 — 워크아웃 예정 (약 ${wkDays(Math.max(0, e.due - (G.clock || 0)))}일 뒤)</div>`;
  else if (wkOpenNow()) { const full = wkUsed(wkState()) >= WK_MAX; b = `<div class="scrow"><div class="small muted">1:1 드릴·시스템 적합도·심층 인터뷰. 현재 기량 판단에 도움이 되고, 상한은 조금만 좁혀집니다.</div><button class="btn s p" data-a="wkinv" data-v="${p.id}" ${full ? 'disabled' : ''}>${full ? `${WK_MAX}명 다 씀` : '워크아웃 초청'}</button></div>`; }
  else b = `<div class="scrow empty">${G.phase === 'reg' ? '정규시즌이 끝나면(플레이오프 기간) 초청할 수 있습니다.' : '워크아웃 기간이 아닙니다.'}</div>`;
  return `<div class="card mt-10"><h3>개인 워크아웃 <span class="r small muted">${ai ? `다른 구단 ${ai}곳 (보도·예정 포함)` : ''}</span></h3>${b}</div>`;
}
function wkBriefItem() {
  if (!wkOpenNow()) return null; const W = wkState(), used = wkUsed(W); if (used >= WK_MAX || !wkSlots(G.user).length) return null;
  return { tone: 'gold', t: `개인 워크아웃 초청 ${used}/${WK_MAX}명`, s: '드래프트 전까지 — 후보를 불러 직접 확인할 수 있습니다', a: { act: 'go', v: 'scout', sub: 'cls', label: '드래프트 후보' } };
}
function wkEnd() { if (G && G.wk && G.wk.y !== G.year) G.wk = null; }   // 드래프트 종료(연도 증가) 뒤 지난 기록 정리
