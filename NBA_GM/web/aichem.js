'use strict';
/* AI 구단의 케미·성격 고려 영입 (통합개발프롬프트 N19 'AI 공정성'·숨은 값 비노출, 룰_AI시스템 케미 자동 갱신, 룰_트레이드FA).
   - AI 구단은 같은 숨은 성격 축(chem.js chTraits)과 로테이션 궁합(chPair)·리더/분위기 파괴자 계산으로 '이 선수가 우리 로스터에 맞는가'를 본다.
     사용자 구단에 쓰는 것과 같은 규칙이며 AI만 특혜를 받지 않는다(사용자는 이 값을 직접 보지 못하고, AI 단장의 말·결과로만 짐작한다).
   - ① FA 영입(engine.js offseasonRest): 팀이 고를 수 있는 상위 6명 중 '추정 OVR + 궁합 점수 + 선수 쪽 선호' 최고를 고른다. 선수 선호 = 이기고 싶은 선수는 성적 좋은 팀, 금전 지향 선수는 연봉 여유가 있는 팀.
        선호가 아주 나쁜 팀(−2.5 이하)은 처음 두 차례에서 거절당한다(셋째 차례엔 남은 선수를 받는다).
     ② 트레이드 평가(market.js aiTradeEval): 받는 선수의 궁합 점수를 더하고, 내주는 선수의 궁합 점수를 뺀다(잘 안 맞는 선수는 정리, 라커룸 중심은 지킨다). 점수는 −3~+2.5점 규모로 가치 평가에 비해 작다.
     ③ FA 경쟁 구단(wait.js faRival): 궁합·선호가 좋은 구단이 경쟁자로 나설 가능성이 높다.
   - 말로 드러나는 곳: 트레이드 협상에서 AI 단장이 '이 선수가 우리 라커룸과 맞을지 확신이 없다'/'이미 주목받는 스타가 있다'/'라커룸 중심이라 내줄 수 없다'고 말한다(실제 평가에서 그 요인이 결정적일 때만).
     우리 선수에 대한 그 말은 선수 카드 '성향 관찰'의 단서로 남는다(관심 욕구 단서). 점수·성격 값은 어디에도 내지 않는다.
   - 난수 미사용: 모두 상태에서 계산하는 값(캐시는 로스터 구성이 바뀌면 자동 무효). */
let ACH = { ctx: new Map(), fit: new Map() };
engCache('ACH', () => ACH, v => { ACH = v; });   /* 리그(G)별 — 그리기 안에서는 G가 대리 객체라 새로 만들고 버린다 */
const achSig = (t, R) => t + '|' + R.map(p => p.id).join(',');
function achCtx(t) {
  if (ACH.g !== G) ACH = { ctx: new Map(), fit: new Map(), g: G };   /* 캐시는 리그(G) 단위: 같은 시드로 새 리그를 만들면 선수 id가 겹쳐 이전 리그의 로테이션·출전 시간을 재사용하던 문제(재실행 결정성) */
  const R = chRot(t), k = G.year + '|' + achSig(t, R) + '|' + (G.chem && G.chem.v[t] != null ? Math.round(chemOf(t)) : '-'); let c = ACH.ctx.get(k);
  if (!c) { if (ACH.ctx.size > 400) { ACH.ctx.clear(); ACH.fit.clear(); } const T = R.map(chTraits), mp = R.map(p => p.mpg).sort((a, b) => b - a);
    c = { R, T, mp, leaders: R.filter((q, i) => T[i].lead > .75 && q.age >= 27 && (q.mood || 60) >= 45).length, chem: chemOf(t), k }; ACH.ctx.set(k, c); }
  return c;
}
/* 선수 p가 구단 t 로스터에 들어갔을 때의 궁합 점수(가치 평가에 더하는 점수, −3~+2.5)와 결정적 요인 */
function achFit(t, p) {
  const c = achCtx(t), key = c.k + '#' + p.id; let f = ACH.fit.get(key); if (f) return f;
  const sn = q => q.drafted && G.phase === 'draft' && q.draftYear === G.year && typeof aiView === 'function' ? aiView(t, q).est : q.est;   /* 올해 막 지명된 신인은 AI 자기 관측으로(우리 스카우트 추정이 AI 판단에 새지 않게 — aidraft_test D2) */
  const Tp = chTraits(p), slot = c.R.filter(q => q.id !== p.id && sn(q) > p.est).length, ex = Object.assign({}, p, { mpg: c.mp[Math.min(slot, c.mp.length - 1)] || 8 });
  let pair = 0, worst = 0, why = null;
  c.R.forEach((q, i) => { if (q.id === p.id) return; const e = sn(q), x = chPair(ex, e !== q.est ? Object.assign({}, q, { est: e }) : q, Tp, c.T[i]); pair += x.v; if (x.v < worst) { worst = x.v; why = x.why; } });
  let v = clamp(pair * .7, -3, 2.5), note = null;
  if (Tp.lead > .75 && p.age >= 27 && c.leaders === 0 && c.chem < 70) { v += 1.5; note = 'leader'; }
  if (Tp.ego > .8 && Tp.temper > .7) { v -= 1.5 + (c.chem < 50 ? 1 : 0); note = 'misfit'; }
  v = clamp(v, -3, 2.5); if (v <= -1 && !note) note = why === 'spotlight' ? 'spotlight' : v <= -2 ? 'misfit' : null; if (note === 'misfit' && why === 'spotlight') note = 'spotlight';
  f = { v, note }; ACH.fit.set(key, f); return f;
}
/* 선수 쪽 선호(−2.7~+2.7): 이기고 싶은 선수는 성적 좋은 팀, 금전 지향 선수는 연봉 여유가 있는 팀 */
function achPref(t, p, yi) {
  const T = chTraits(p), y = yi != null ? yi : G.year, order = Object.keys(G.teams).map(Number).sort((a, b) => (G.wins[b] || 0) - (G.wins[a] || 0)), rank = order.indexOf(t), wr = G.wins && order.length ? (14.5 - rank) / 14.5 : 0;
  const cap = P.CAP * price(y), space = clamp((cap - payroll(t)) / (cap * .25), -1, 1);
  return (T.winning - .5) * 2 * wr * 1.5 + (T.money - .5) * 2 * space * 1.2;
}
/* FA 영입: 후보(이미 규정을 통과한 목록, 추정 OVR 순) 중 구단 t가 고르는 선수. pass 0~2(셋째 차례엔 거절당해도 받는다) */
function aiFaPick(t, elig, pass) {
  const cand = elig.slice(0, 6); let best = null, bs = -1e9;
  cand.forEach((p, i) => { const pr = achPref(t, p, G.year + 1); if (pr <= -2.5 && pass < 2) return; const s = p.est - i * .01 + achFit(t, p).v * .8 + pr * .8 + (typeof glFaFit === 'function' ? glFaFit(t, p) : 0); if (s > bs) { bs = s; best = p; } });
  return best || (pass >= 2 ? cand[0] || null : null);
}
/* 트레이드 평가 보정: 받는 선수 궁합 +, 내주는 선수 궁합 − (잘 안 맞는 선수는 정리). note: 결정적일 때 협상 발언에 쓰는 요인 */
function aiChemAdj(t, inP, outP) {
  if (!G || !G.teams || !G.teams[t]) return null; let adj = 0, note = null, np = null;
  for (const p of inP) { if (!p) continue; const f = achFit(t, p); adj += f.v; if (f.v <= -2 && (!np || f.v < np.v)) { np = { v: f.v, p, k: f.note || 'misfit' }; } }
  for (const p of outP) { if (!p || p.team !== t) continue; const f = achFit(t, p); adj -= f.v; if (f.v >= 1.5 && f.note === 'leader' && (!np || -f.v < np.v)) np = { v: -f.v, p, k: 'leaderOut' }; }
  adj = clamp(adj, -5, 4); if (np && adj <= -1.5) note = { k: np.k, p: np.p }; return { adj, note };
}
function achReset() { ACH = { ctx: new Map(), fit: new Map(), g: null }; }
