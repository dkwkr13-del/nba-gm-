'use strict';
/* 탱킹 견제 (2026-12-19 사용자 승인 "드래프트 재밌는 로직" 4번)
   ─ 근거: NBA는 노골적 탱킹을 리그 품위 문제로 다룬다. 실제 예 — 2018년 2월 댈러스 구단주가 "지는 게 낫다" 발언으로 벌금 $600,000(리그 발표).
     로터리 개편(2019 평탄화, 2027부터 3-2-1·최하위 3팀 공 2개)도 같은 목적이다. 선수 출전 정책(스타 휴식 벌금)은 load.js에 이미 있다.
   ─ 판정(정규시즌 올스타 휴식기 뒤, 경기일 ALLSTAR_DAY~82): 팀마다 매 경기일, 건강한 상위 3명(추정 OVR)이 부상 없이 결장하면(피로 한계 'limit' 제외) 의심 결장 1. 실제로 탱킹 벌금은 드물어(위 사례 정도) 리그 전체 시즌당 1~2팀이 걸리는 수준을 목표로 했다(설계 추정).
     3경기일마다 본다: 승률 .30 이하이고 최근 9경기일 의심 결장 4회 이상(AI의 '부상 관리' 셧다운은 0.5회)이면 '노골적 탱킹' 1회 적발. 적발 사이 최소 9경기일.
   ─ 결과: 1회 경고 · 2회 벌금 $250,000 · 3회+ $1,000,000(금액은 설계 추정, 실제 근거는 위 $600,000 사례).
     우리 구단: 적발마다 팬 관심 −2, 28세+·추정 72+ 베테랑 기분 −3(트레이드 요청 가능성이 오른다, market.js trqWhy), 팀 케미 −2. 적발 상태로 지는 동안 3경기일마다 팬 관심 −0.5.
     AI 구단: 2회부터 리그 뉴스. AI 탱킹 팀은 load.js에서 셧다운을 쓰므로 실제로 걸릴 수 있다.
   ─ 시즌마다 새로 센다. 난수 미사용. 숨은 값은 쓰지 않는다(판정은 공개 출전 기록·성적). */
const TK_WIN = .30, TK_SPAN = 9, TK_NEED = 4, TK_FINE = [0, .25, 1];   // M$
function tkState() { if (!G.tank || G.tank.y !== G.year) G.tank = { y: G.year, t: {} }; return G.tank; }
function tkTick() {
  const S = G.S, D = S && (S.dnpLast || S.dnp); if (!S || G.phase !== 'reg' || !D || S.day < ALLSTAR_DAY || S.day > 82) return;   /* 경기일이 끝나면 그날 결장 명단은 S.dnpLast(load.js) */
  const st = tkState(), d = S.day;
  for (let t = 0; t < 30; t++) {
    const x = st.t[t] || (st.t[t] = { s: 0, dn: [], last: -99, ev: -1 });
    if (x.ev !== d) { x.ev = d;
      const top = G.teams[t].filter(p => !S.inj[p.id] && !p.tw).sort((a, b) => b.est - a.est).slice(0, 3);
      for (const p of top) { const w = D[p.id]; if (w && w !== 'limit') x.dn.push([d, w === 'shut' ? .5 : 1]); }   /* AI '셧다운'은 부상 관리 명분이 붙어 절반만 센다 */
      x.dn = x.dn.filter(k => k[0] > d - TK_SPAN);
      if (d % 3 === 0) tkEval(t, x, d); }
  }
}
function tkEval(t, x, d) {
  const r = G.S.rec[t] || [0, 0], pct = r[0] / Math.max(1, r[0] + r[1]), u = t === G.user;
  if (pct > TK_WIN) return;
  if (u && x.s > 0 && G.metrics) G.metrics.fan = clamp(G.metrics.fan - .5, 0, 100);
  const nd = x.dn.reduce((a, k) => a + k[1], 0); if (nd < TK_NEED || d - x.last < TK_SPAN) return;
  x.s++; x.last = d; const fine = TK_FINE[Math.min(x.s, TK_FINE.length) - 1], amt = fine ? `$${Math.round(fine * 1000).toLocaleString()},000` : '';
  if (u) {
    if (fine) { const f = typeof ensureFin === 'function' ? ensureFin() : null; if (f) { f.cur.cash = (f.cur.cash || 0) - fine; if (typeof finLog === 'function') finLog('fine', `리그 벌금: 경쟁 의무 위반(탱킹) ${x.s}회째`, -fine); } }
    if (G.metrics) G.metrics.fan = clamp(G.metrics.fan - 2, 0, 100);
    const vets = G.teams[t].filter(p => p.age >= 28 && p.est >= 72); for (const p of vets) p.mood = clamp((p.mood == null ? 60 : p.mood) - 3, 0, 100);
    if (typeof chemShock === 'function') chemShock(t, -2, '노골적 탱킹 논란 — 베테랑들이 불편해한다');
    addMsg({ from: '리그 사무국', type: 'league', title: fine ? `벌금 ${amt} — 경쟁 의무 위반(탱킹) ${x.s}회째` : '경고: 경쟁 의무 위반(탱킹) 우려',
      body: `최근 ${TK_SPAN}경기일 동안 건강한 주축 선수가 ${x.dn.length}번 결장했고 팀 승률은 ${pct.toFixed(3).replace(/^0/, '')}입니다. 리그는 이를 노골적인 패배 의도로 보고 있습니다.\n${fine ? `벌금 ${amt}이 부과됐습니다. 계속되면 더 큰 벌금이 나옵니다.` : '다음에 다시 적발되면 벌금이 부과됩니다.'}\n팬 관심이 떨어지고, 베테랑 선수 ${vets.length}명이 불편한 기색을 보이고 있습니다(트레이드 요청 가능성).` });
    say(`[리그] 탱킹 ${fine ? '벌금 ' + amt : '경고'} — 우리 구단`, 'hot');
  } else if (x.s >= 2) say(`[리그] ${teamName(t)} 탱킹 벌금 ${amt} — 주축 결장·연패 논란`, 'news');
}
