/* NBA 컵(시즌 중 토너먼트, 2023-24 시작 · 실제 규정 2025-26 기준, NBA 공식 발표 2026-12-13 확인).
   - 컨퍼런스마다 5팀씩 3개 조(모두 6개 조). 조 편성은 지난 시즌 성적으로 나눈 5개 포트에서 한 팀씩(추첨).
   - 조별 리그 4경기(조 안 다른 4팀과 한 번씩)는 11월 '컵 나이트'(화·금)에 치르고 정규시즌 성적에 들어간다.
     여기서는 10월 31일~11월 26일 5일(경기일 5·8·11·14·17)에 조마다 2경기씩(한 팀은 쉬고, 쉬는 6팀은 일반 경기).
   - 조 순위: 승패 → 맞대결 → 조별 득실차 → 조별 득점 → 지난 시즌 성적. 조 1위 3팀 + 조 2위 중 최고 1팀(와일드카드)이 컨퍼런스 8강.
   - 8강(12월 9~10일, 경기일 23, 상위 시드 홈) 1-4·2-3, 4강(12월 13일, 경기일 25)은 컨퍼런스 안. 8강·4강은 정규시즌 성적에 들어간다.
   - 결승(12월 16일, 경기일 26 뒤)은 정규시즌 성적·개인 기록에 들어가지 않는다. 결승 MVP는 우승 팀 최고 선수(이 게임 단순화).
   - 상금(2025-26, 선수 1인당): 우승 $530,933 · 준우승 $212,373 · 4강 $106,187 · 8강 $53,093 — 리그가 선수에게 주는 돈이라 구단 캡·재정과 무관(소식으로만).
   주 난수를 쓰지 않는다: 조 추첨·홈 배정은 해시, 결승은 플레이오프처럼 해시 난수로 치르고 주 난수 상태를 되돌린다. */
const CUP_GD = [5, 8, 11, 14, 17], CUP_QF = 23, CUP_SF = 25, CUP_F = 26;
const CUP_PRIZE = [530933, 212373, 106187, 53093];
const cupOn = S => !!(S && S.cup);
function cupPrevW(t) { return G.wins && G.wins[t] != null ? G.wins[t] : 41; }
function cupSetup(S) {
  if (!S || !S.sched || S.sched.length < 82) return;
  const C = S.cup = { grp: [], gd: {}, g: [], ko: {}, done: false };
  for (const cf of ['E', 'W']) {
    const T = [...Array(30).keys()].filter(t => conf(t) === cf), str = t => cupPrevW(t) + (G.wins ? 0 : strength(S, t) * .01);
    T.sort((a, b) => str(b) - str(a) || a - b);
    const pots = [0, 1, 2, 3, 4].map(i => T.slice(i * 3, i * 3 + 3).sort((a, b) => hrand(hsalt(), 'cupdraw', G.year, a) - hrand(hsalt(), 'cupdraw', G.year, b)));
    for (let k = 0; k < 3; k++) C.grp.push({ c: cf, n: (cf === 'E' ? '동부 ' : '서부 ') + 'ABC'[k] + '조', t: pots.map(P => P[k]) });
  }
  /* 5팀 원형 배정(빈자리 1개) → 5라운드, 라운드마다 2경기 + 휴식 1팀 */
  for (let r = 0; r < 5; r++) {
    const d = CUP_GD[r], fix = [];
    for (const g of C.grp) {
      const arr = [0, 1, 2, 3, 4, 5]; for (let k = 0; k < r; k++) arr.splice(1, 0, arr.pop());
      for (let i = 0; i < 3; i++) { const x = arr[i], y = arr[5 - i]; if (x === 5 || y === 5) continue;
        const a = g.t[x], b = g.t[y], home = hrand(hsalt(), 'cuphome', G.year, Math.min(a, b), Math.max(a, b)) < .5 ? a : b; fix.push([home, home === a ? b : a]); }
    }
    cupSetDay(S, d, fix); C.gd[d] = fix.map(([h, a]) => h + '_' + a);
  }
}
/* 그날 대진: 정한 경기는 그대로, 나머지 팀은 원래 일정 순서대로 둘씩 짝 */
function cupSetDay(S, d, fix) {
  const used = new Set(fix.flat()), rest = S.sched[d].flat().filter(t => !used.has(t)), day = fix.map(x => x.slice());
  for (let i = 0; i + 1 < rest.length; i += 2) day.push([rest[i], rest[i + 1]]);
  S.sched[d] = day;
}
function cupGrpTable(S, g) {
  const C = S.cup, R = {}; for (const t of g.t) R[t] = { t, w: 0, l: 0, pd: 0, pf: 0 };
  for (const x of C.g) if (x.k === 'g' && R[x.h] && R[x.a]) { const hw = x.ph > x.pa; R[x.h][hw ? 'w' : 'l']++; R[x.a][hw ? 'l' : 'w']++; R[x.h].pd += x.ph - x.pa; R[x.a].pd += x.pa - x.ph; R[x.h].pf += x.ph; R[x.a].pf += x.pa; }
  const h2h = (a, b) => { const m = C.g.find(x => x.k === 'g' && ((x.h === a && x.a === b) || (x.h === b && x.a === a))); return m ? ((m.ph > m.pa ? m.h : m.a) === a ? -1 : 1) : 0; };
  return Object.values(R).sort((x, y) => y.w - x.w || (x.w === y.w ? h2h(x.t, y.t) : 0) || y.pd - x.pd || y.pf - x.pf || cupPrevW(y.t) - cupPrevW(x.t) || x.t - y.t);
}
function cupSeeds(S, cf) {
  const G3 = S.cup.grp.filter(g => g.c === cf).map(g => cupGrpTable(S, g)), ord = (x, y) => y.w - x.w || y.pd - x.pd || y.pf - x.pf || cupPrevW(y.t) - cupPrevW(x.t) || x.t - y.t;
  const win = G3.map(L => L[0]).sort(ord), wc = G3.map(L => L[1]).sort(ord)[0];
  return [...win.map(r => r.t), wc.t];
}
const cupLab = k => ({ g: '조별 리그', qf: '8강', sf: '4강', f: '결승' })[k];
function cupNews(x) {
  const w = x.ph > x.pa ? x.h : x.a, l = w === x.h ? x.a : x.h, us = w === G.user || l === G.user;
  if (x.k === 'g' && !us) return;
  say(`[NBA 컵 ${cupLab(x.k)}] ${ABBR[w]} ${Math.max(x.ph, x.pa)}-${Math.min(x.ph, x.pa)} ${ABBR[l]}`, us || x.k !== 'g' ? 'hot' : 'news');
}
function cupAfterDay(S) {
  if (!cupOn(S) || S.cup.done) return; const C = S.cup, d = S.day, res = G.lastDay || [];
  const take = (k, keys) => { for (const r of res) if (keys.includes(r.h + '_' + r.a)) { const x = { k, d, h: r.h, a: r.a, ph: r.ph, pa: r.pa }; C.g.push(x); cupNews(x); } };
  if (C.gd[d]) take('g', C.gd[d]);
  if (d === CUP_GD[CUP_GD.length - 1]) {
    const qf = [];
    for (const cf of ['E', 'W']) { const s = cupSeeds(S, cf); C.ko[cf] = s; qf.push([s[0], s[3]], [s[1], s[2]]); }
    C.qf = qf; cupSetDay(S, CUP_QF, qf);
    const mine = qf.find(p => p.includes(G.user)), names = ['E', 'W'].map(cf => C.ko[cf].map(t => ABBR[t]).join('·')).join(' / ');
    say(`[NBA 컵] 8강 확정: ${names}${mine ? ` — 우리 팀 진출! 12월 9일 ${ABBR[mine[0] === G.user ? mine[1] : mine[0]]}와 단판 (${mine[0] === G.user ? '홈' : '원정'})` : ''}`, mine ? 'hot' : 'news');
    if (G.user != null && !mine && S.cup.grp.some(g => g.t.includes(G.user))) say('[NBA 컵] 우리 팀은 조별 리그에서 탈락했습니다 (8강 실패)', 'news');
  }
  if (d === CUP_QF && C.qf) {
    take('qf', C.qf.map(([h, a]) => h + '_' + a));
    const W = C.g.filter(x => x.k === 'qf').map(x => x.ph > x.pa ? x.h : x.a), sf = [];
    for (const cf of ['E', 'W']) { const s = C.ko[cf], a = W.find(t => t === s[0] || t === s[3]), b = W.find(t => t === s[1] || t === s[2]); if (a != null && b != null) sf.push(s.indexOf(a) < s.indexOf(b) ? [a, b] : [b, a]); }
    C.sf = sf; if (sf.length === 2) cupSetDay(S, CUP_SF, sf);
  }
  if (d === CUP_SF && C.sf) { take('sf', C.sf.map(([h, a]) => h + '_' + a)); C.fin = C.g.filter(x => x.k === 'sf').map(x => x.ph > x.pa ? x.h : x.a); }
  if (d === CUP_F && C.fin && C.fin.length === 2) cupFinal(S);
}
/* 결승: 라스베이거스 중립 경기 — 정규시즌·개인 기록 미반영. 해시 난수로 치르고 주 난수 상태는 되돌린다 */
function cupFinal(S) {
  const C = S.cup, [a, b] = C.fin, s0 = RNG.s; let r;
  try { RNG.s = (hrand(hsalt(), 'cupfinal', G.year) * 4294967296) | 0; const sw = cupPrevW(b) > cupPrevW(a), h = sw ? b : a, aw = sw ? a : b; const g = playGame(S, h, aw, false); r = { h, a: aw, ph: g.ph, pa: g.pa, ot: (g.x || {}).ot || 0 }; }
  finally { RNG.s = s0; }
  const x = Object.assign({ k: 'f', d: S.day }, r); C.g.push(x); C.done = true;
  const w = x.ph > x.pa ? x.h : x.a, l = w === x.h ? x.a : x.h, mvp = G.teams[w].filter(p => !S.inj[p.id]).sort((p, q) => q.ovr - p.ovr)[0] || G.teams[w][0];
  C.w = w; C.l = l; C.mvp = mvp ? mvp.id : null;
  (G.cupHist = G.cupHist || []).push({ y: G.year, w, l, s: `${Math.max(x.ph, x.pa)}-${Math.min(x.ph, x.pa)}`, mvp: mvp ? mvp.name : '', mt: mvp ? w : null });
  if (mvp) { const h = typeof honOf === 'function' ? honOf(mvp) : null; if (h) h.y.push({ y: G.year, k: 'cupmvp' }); }
  say(`[NBA 컵 결승] ${TEAMS[w][1]} 우승! ${Math.max(x.ph, x.pa)}-${Math.min(x.ph, x.pa)} ${TEAMS[l][1]}${x.ot ? ' (연장)' : ''} · MVP ${mvp ? mvp.name : '-'} · 선수당 상금 $${CUP_PRIZE[0].toLocaleString()} (결승은 정규시즌 성적에 들어가지 않습니다)`, 'hot');
  if (w === G.user) { G.metrics.fan = Math.min(100, G.metrics.fan + 3); if (G.metrics.media != null) G.metrics.media = Math.min(100, G.metrics.media + 2); }
  else if (l === G.user) G.metrics.fan = Math.min(100, G.metrics.fan + 1);
}
/* 우리 팀 경기 표시용: 그날 경기가 컵 경기인지 */
function cupTag(S, d, h, a) { if (!cupOn(S)) return ''; const C = S.cup, k = h + '_' + a;
  if (C.gd[d] && C.gd[d].includes(k)) return '컵 조별'; if (d === CUP_QF && (C.qf || []).some(p => p[0] === h && p[1] === a)) return '컵 8강'; if (d === CUP_SF && (C.sf || []).some(p => p[0] === h && p[1] === a)) return '컵 4강'; return ''; }
function cupHtml() {
  const S = G.S, u = typeof me === 'function' ? me() : G.user, hist = (G.cupHist || []).slice().reverse();
  const H = hist.length ? `<h3 class="mt-14">역대 NBA 컵</h3>${hist.map(c => `<div>${2026 + c.y}-${String(2027 + c.y).slice(2)} <b>${TEAMS[c.w][1]}</b> ${c.s} ${TEAMS[c.l][1]} <span class="small muted">MVP ${c.mvp}</span></div>`).join('')}` : '';
  if (!cupOn(S)) return `<div class="card"><h3>NBA 컵</h3><div class="small muted">11월 조별 리그 → 12월 8강·4강·결승(라스베이거스). 조별·8강·4강은 정규시즌 성적에 들어가고, 결승만 빠집니다.</div>${H || '<div class="scrow empty">아직 기록이 없습니다.</div>'}</div>`;
  const C = S.cup, row = (r, i, g) => `<tr class="${r.t === u ? 'me' : ''}"><td class="dim">${i + 1}</td><td>${TEAMS[r.t][1]}</td><td class="r">${r.w}-${r.l}</td><td class="r">${r.pd > 0 ? '+' : ''}${r.pd}</td></tr>`;
  const grp = `<div class="grid g2">${C.grp.map(g => `<div><b>${g.n}</b><table><tr><th></th><th>팀</th><th class="r">승-패</th><th class="r">득실</th></tr>${cupGrpTable(S, g).map((r, i) => row(r, i, g)).join('')}</table></div>`).join('')}</div>`;
  const ko = C.g.filter(x => x.k !== 'g').map(x => { const w = x.ph > x.pa ? x.h : x.a, l = w === x.h ? x.a : x.h; return `<div style="${w === u || l === u ? 'color:var(--gold)' : ''}">${cupLab(x.k)} · <b>${TEAMS[w][1]}</b> ${Math.max(x.ph, x.pa)}-${Math.min(x.ph, x.pa)} ${TEAMS[l][1]}</div>`; }).join('');
  const nxt = C.done ? `<div class="gold">우승 ${TEAMS[C.w][1]} · MVP ${(findPlayer(C.mvp) || {}).name || '-'}</div>` : C.fin ? `<div class="small">결승: ${C.fin.map(t => ABBR[t]).join(' vs ')} (12월 16일, 정규시즌 미반영)</div>` : C.qf ? '' : `<div class="small muted">조별 리그 경기일: 10월 31일 · 11월 6·13·19·26일. 조 1위 3팀 + 조 2위 중 최고 1팀이 컨퍼런스 8강.</div>`;
  return `<div class="card"><h3>${typeof seasonLabel === 'function' ? seasonLabel() : ''} NBA 컵</h3>${nxt}${ko ? `<div class="mt-8">${ko}</div>` : ''}<div class="mt-8">${grp}</div><div class="small muted mt-8">상금(선수 1인당): 우승 $530,933 · 준우승 $212,373 · 4강 $106,187 · 8강 $53,093 — 리그가 선수에게 주며 구단 캡·재정과는 관계없습니다.</div>${H}</div>`;
}
