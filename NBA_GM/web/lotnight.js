'use strict';
/* 로터리 추첨의 밤 (2026-12-19 사용자 승인 "드래프트 재밌는 로직" 2번)
   ─ 실제 NBA 드래프트 로터리는 플레이오프 2라운드 무렵 5월 중순에 열린다(2025년 5월 12일). 종전 게임은 우승 직후 조용히 순번을 정했다.
   ─ 경기별 플레이오프는 LOT_DAY(10일째 ≈ 5월 10일, 컴바인 CMB_DAY 12일 바로 앞), 라운드 단위 진행은 1라운드 결과 공개 뒤 추첨한다(poReveal에서 호출).
     추첨 규칙은 engine.js lotteryOrder 그대로(3-2-1 로터리, 공 37개). 결과는 G.lot에 보관하고 드래프트 때(draftSetup) 그대로 쓴다.
   ─ 발표: 16위부터 1위까지 차례로 공개(소식함 한 통 + 리그 뉴스). 추첨 전 순위(성적 역순)보다 크게 뛴 팀, 밀린 최하위 팀, 우리 팀 결과를 기사로 낸다.
     우리 팀이 대상이면 추첨 전 1순위 확률(공 개수 ÷ 37)을 미리 알린다. 팬 반응: 우리 순번이 예상보다 3칸 이상 오르면 팬 관심 +2~4, 밀리면 −1~2.
   ─ 주 난수열: 추첨은 원래도 rnd()를 썼다(호출 시점만 앞당김). 발표 문구는 해시. 숨은 값은 쓰지 않는다. */
const LOT_DAY = 10;
const lotY = () => typeof draftYearNow === 'function' ? draftYearNow() : 2027 + G.year;
function lotBalls() {   /* 추첨 전 대상 16팀과 공 개수(lotteryOrder와 같은 분류) — 발표·확률 안내용 */
  const ids = Object.keys(G.teams).map(Number), order = ids.slice().sort((a, b) => G.wins[a] - G.wins[b]);
  const P = G.po, live = P && P.pi && P.pi.done && P.pi.E && P.pi.W, grp = {};
  for (const c of ['E', 'W']) {
    const byC = order.filter(t => conf(t) === c).reverse(), pc = live && P.pi[c].t.length === 4 && P.pi[c].g[0];
    const top6 = pc ? P.seeds[c].slice(0, 6) : byC.slice(0, 6), s7_10 = pc ? P.pi[c].t : byC.slice(6, 10), l78 = pc ? P.pi[c].g[0].l : s7_10[1];
    grp[l78] = 1; grp[s7_10[2]] = 2; grp[s7_10[3]] = 2; for (const t of byC) if (!top6.includes(t) && !s7_10.includes(t)) grp[t] = 3;
  }
  const lot = order.filter(t => grp[t]), rel = new Set(order.filter(t => grp[t] === 3).slice(0, 3));
  return lot.map(t => ({ t, b: rel.has(t) ? 2 : grp[t] }));
}
function lotTick() {
  if (!G || G.phase !== 'po' || !G.po || !G.wins) return; const Y = lotY(); if (G.lot && G.lot.y === Y) return;
  if (G.po.mode === 'day' ? (G.po.day || 0) < LOT_DAY : (G.poShown || 0) < 1) return;   /* 라운드 단위: 1라운드가 끝난 뒤(5월 중순) */
  lotDraw(Y);
}
/* 플레이오프 중 G.wins는 아직 지난 시즌 값이다(finishSeason에서 갱신) — 추첨은 이번 정규시즌 성적(G.S.rec)으로 */
function lotWinsNow() { const S = G.S; if (G.phase !== 'po' || !S || !S.rec) return G.wins; const w = {}; for (let t = 0; t < 30; t++) w[t] = S.rec[t][0]; return w; }
function lotDraw(Y) {
  const W0 = G.wins; G.wins = lotWinsNow(); let pre, seq; try { pre = lotBalls(); seq = lotteryOrder(); } finally { G.wins = W0; }
  G.lot = { y: Y, seq, pre: pre.map(x => x.t), balls: pre.map(x => x.b), d: dateStr() };
  lotAnnounce();
}
function lotAnnounce() {
  const L = G.lot, n = L.pre.length, tot = L.balls.reduce((a, b) => a + b, 0), u = me(), pos = t => L.seq.indexOf(t) + 1, preR = t => L.pre.indexOf(t) + 1;
  const ownName = t => { const k = typeof G.picks !== 'undefined' && G.picks ? G.picks.find(q => q.y === L.y && q.rd === 1 && q.orig === t) : null; return k && k.own !== t ? ` (지명권 보유: ${ABBR[k.own]})` : ''; };
  const rows = []; for (let s = n; s >= 1; s--) { const t = L.seq[s - 1], d = preR(t) - s; rows.push(`${s}순위 ${teamName(t)}${d >= 3 ? ` ▲${d}` : d <= -3 ? ` ▼${-d}` : ''}${ownName(t)}`); }
  const jump = L.seq.slice(0, 4).map(t => ({ t, d: preR(t) - pos(t) })).sort((a, b) => b.d - a.d)[0], worst = L.pre[0];
  const head = [];
  head.push(`1순위 지명권: ${teamName(L.seq[0])}${preR(L.seq[0]) > 1 ? ` — 추첨 전 ${preR(L.seq[0])}번째 자리에서 뛰어올랐다` : ''}`);
  if (jump && jump.d >= 4 && jump.t !== L.seq[0]) head.push(`${teamName(jump.t)}, 추첨 전 ${preR(jump.t)}번째 자리에서 ${pos(jump.t)}순위로`);
  if (pos(worst) >= 4) head.push(`최하위 ${teamName(worst)}는 ${pos(worst)}순위로 밀렸다`);
  for (const h of head) say(`🎱 [로터리] ${h}`, 'news');
  let mine = '';
  const ui = L.pre.indexOf(u);
  if (u != null && ui >= 0) { const b = L.balls[ui], s = pos(u), d = preR(u) - s;
    mine = `\n\n우리 구단: 추첨 전 ${preR(u)}번째 자리(공 ${b}개 · 1순위 확률 약 ${Math.round(100 * b / tot)}%) → ${s}순위.`;
    if (G.metrics && G.metrics.fan != null) { const f = d >= 3 ? 2 + 2 * hrand('lotf', L.y) : d <= -3 ? -(1 + hrand('lotf', L.y)) : 0; if (f) { G.metrics.fan = clamp(G.metrics.fan + f, 0, 100); mine += f > 0 ? ' 팬들이 들썩입니다. 시즌권 문의가 늘었습니다.' : ' 팬 게시판이 가라앉았습니다.'; } }
    say(`🎱 [로터리] 우리 구단 ${s}순위${d >= 3 ? ` — ${d}칸 상승!` : d <= -3 ? ` — ${-d}칸 하락` : ''}`, 'hot'); }
  addMsg({ from: '리그 사무국', type: 'league', title: `${L.y} 드래프트 로터리 추첨 결과`, body: `오늘 밤 드래프트 로터리 추첨(3-2-1 방식, 공 ${tot}개, 대상 ${n}팀)이 열렸습니다. 16순위부터 발표합니다.\n${rows.join('\n')}${mine}\n\n17~30순위는 나머지 팀 성적 역순, 2라운드는 30팀 성적 역순입니다. 드래프트는 파이널이 끝난 뒤 열립니다.` });
}
/* draftSetup이 쓰는 순번: 올해 추첨 결과가 있으면 그것, 없으면(번인·옛 저장) 그 자리에서 추첨 */
function lotSeq() { const Y = lotY(); return G.lot && G.lot.y === Y && G.lot.seq ? G.lot.seq.slice() : lotteryOrder(); }
