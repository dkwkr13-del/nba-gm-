/* 부상 치료 선택: 수술 vs 보존 재활(실제 NBA 의료진·선수가 고르는 대표 사례 5가지).
   근거(설계 추정, 스포츠의학 일반 기준): 반월판 절제술 4~6주 vs 봉합술 4~6개월(장기적으로 무릎 보존) ·
   발 골절(존스 골절 등) 보존 6~8주는 재골절이 잦고 나사 고정 수술 8~12주는 재골절이 적다 ·
   손가락·손목 골절은 보호대를 끼고 뛰거나 수술(3~6주) · 어깨 탈구·와순 파열은 재활 3~6주 뒤 재탈구가 잦고 수술은 4~6개월 ·
   추간판 탈출은 보존 치료가 먼저, 미세 수술은 복귀가 조금 늦지만 재발이 적다.
   - 우리 팀: 부상 직후 받은 편지로 묻는다(기본안 = 수석 트레이너 권고). 답하기 전에는 원래 결장 기간이 흐른다.
   - AI 구단: 해시로 정한다(우승 경쟁 팀은 시즌 후반 빠른 복귀 쪽, 탱킹 팀은 수술 쪽).
   - 선택은 이번 결장 경기 수와 복귀 뒤 재부상 위험(S.sg, 그 시즌 안)만 바꾼다. 능력치·성장·잠재력은 건드리지 않는다. 주 난수 미사용. 정규시즌만. */
const SG_T = {
  '반월판 손상': { a: { k: 'cut', l: '절제술(4~6주)', g: [14, 20], w: 50, m: 1.3 }, b: { k: 'fix', l: '봉합술(4~6개월)', g: [50, 72], w: 0, m: 1 }, why: '절제는 빨리 돌아오지만 연골이 줄어 무릎 부상이 잦아집니다. 봉합은 오래 쉬지만 무릎을 지킵니다.' },
  '발 피로골절': { a: { k: 'rest', l: '보존 치료(6~8주)', g: [20, 28], w: 45, m: 1.6 }, b: { k: 'screw', l: '나사 고정 수술(8~12주)', g: [28, 40], w: 0, m: .85 }, why: '보존 치료는 수술보다 짧지만 같은 자리가 다시 부러지는 일이 잦습니다.' },
  '발 골절': { a: { k: 'rest', l: '보존 치료(6~8주)', g: [20, 28], w: 45, m: 1.6 }, b: { k: 'screw', l: '나사 고정 수술(8~12주)', g: [28, 40], w: 0, m: .85 }, why: '보존 치료는 수술보다 짧지만 같은 자리가 다시 부러지는 일이 잦습니다.' },
  '손가락 골절': { a: { k: 'play', l: '보호대 끼고 출전(1~2경기 뒤)', g: [1, 3], w: 25, m: 1.25, rust: 15 }, b: { k: 'op', l: '수술(3~5주)', g: [10, 17], w: 0, m: 1 }, why: '보호대를 끼면 곧 뛰지만 슛 감각이 떨어지고 다시 다치기 쉽습니다.' },
  '손목 골절': { a: { k: 'play', l: '보호대 끼고 출전(2~3주)', g: [6, 10], w: 30, m: 1.3, rust: 15 }, b: { k: 'op', l: '수술(6~8주)', g: [20, 28], w: 0, m: 1 }, why: '보호대를 끼면 일찍 돌아오지만 경기력이 떨어지고 다시 다치기 쉽습니다.' },
  '어깨 탈구': { a: { k: 'rehab', l: '재활(3~4주)', g: [9, 14], w: 60, m: 1.8 }, b: { k: 'op', l: '수술(4~6개월, 시즌 아웃 가능)', g: [50, 72], w: 0, m: 1 }, why: '재활로 돌아오면 다시 빠지는 일이 잦습니다. 수술하면 재탈구가 드뭅니다.' },
  '어깨 와순 파열': { a: { k: 'rehab', l: '재활(4~6주)', g: [14, 20], w: 60, m: 1.6 }, b: { k: 'op', l: '수술(4~6개월, 시즌 아웃 가능)', g: [55, 75], w: 0, m: 1 }, why: '재활은 빠르지만 통증이 남거나 다시 찢어질 수 있습니다.' },
  '추간판 탈출': { a: { k: 'rest', l: '보존 치료(주사·재활)', g: null, w: 40, m: 1.4 }, b: { k: 'op', l: '미세 수술(+2~3주)', g: 'x1.25', w: 0, m: .9 }, why: '보존 치료가 먼저지만 허리 통증이 다시 올 수 있습니다. 수술은 조금 늦게 돌아와도 재발이 적습니다.' },
};
const sgKey = txt => (txt || '').replace(/^재발 — /, '');
const sgFor = txt => SG_T[sgKey(txt)] || null;
function sgGames(o, base, p, S) { if (o.g == null) return base; if (o.g === 'x1.25') return Math.round(base * 1.25) + 3; const [a, b] = o.g; return a + Math.floor(hrand(hsalt(), 'sgg', p.id, G.year, S.day, o.k) * (b - a + 1)); }
/* 수석 트레이너 권고 */
function sgRec(T, p, t, S) {
  const k = sgKey((S.inj[p.id] || {}).txt);
  if (k === '반월판 손상') return p.age <= 30 ? 'b' : 'a';
  if (k === '발 피로골절' || k === '발 골절') return 'b';
  if (k === '손가락 골절' || k === '손목 골절') return 'a';
  if (k === '어깨 탈구') return (p.injH || []).filter(x => /어깨/.test(x.k)).length >= 2 ? 'b' : 'a';
  if (k === '어깨 와순 파열') return 'b';
  return /^재발/.test((S.inj[p.id] || {}).txt) ? 'b' : 'a';
}
/* 부상 직후(engine.js playDay): 우리 팀은 묻고, AI는 바로 정한다 */
function sgOffer(S, p, t) {
  if (!S || S.poOn || !S.inj[p.id] || S.inj[p.id].g === 999) return; const T = sgFor(S.inj[p.id].txt); if (!T) return;
  const rec = sgRec(T, p, t, S);
  if (t === G.user) {
    const md = typeof stfOf === 'function' ? stfOf(t, 'med') : null, o = T[rec];
    addMsg({ from: md ? `${md.name} (수석 트레이너)` : '의료진', type: 'sg', title: `${p.name} 치료 방법 결정`, crit: p.est >= 75,
      body: `${p.name}: ${sgKey(S.inj[p.id].txt)}. 치료 방법을 정해 주세요.\n· ${T.a.l}\n· ${T.b.l}\n${T.why}\n의료진 권고: ${o.l}. 답하기 전에는 지금 진단(${S.inj[p.id].g}경기 결장)대로 갑니다.`,
      opts: [{ k: 'a', l: T.a.l }, { k: 'b', l: T.b.l }], def: rec, data: { pid: p.id, d: S.day, y: G.year } });
    return;
  }
  const [w, l] = S.rec[t] || [0, 0], pct = w / Math.max(1, w + l), late = S.day >= 45;
  let pb = rec === 'b' ? .75 : .25; if (pct >= .58 && late) pb -= .3; else if (pct <= .4) pb += .2;
  sgApply(S, p, hrand(hsalt(), 'sgai', p.id, G.year, S.day) < pb ? 'b' : 'a', S.day, false);
}
function sgApply(S, p, side, d0, user) {
  const I = S.inj[p.id], T = I && sgFor(I.txt); if (!T || I.sg) return null; const o = T[side], el = Math.max(0, S.day - d0), g = sgGames(o, I.g0, p, S), left = Math.max(1, g - el);
  I.g = left; I.g0 = g; I.sg = o.k; I.txt = I.txt + ` · ${o.l.replace(/\(.*\)/, '').trim()}`;
  if (o.w > 0) (S.sg = S.sg || {})[p.id] = { until: S.day + left + o.w, m: o.m, k: o.k };
  else if (o.m !== 1) (S.sg = S.sg || {})[p.id] = { until: S.day + left + 40, m: o.m, k: o.k };
  if (o.rust) { S.ret = S.ret || {}; S.ret[p.id] = { g: o.w, rust: o.rust, lim: 0 }; }
  (G.sgLog = G.sgLog || {})[G.year] = G.sgLog[G.year] || { a: 0, b: 0 }; G.sgLog[G.year][side]++;
  if (user) say(`[치료] ${p.name}: ${o.l} — 약 ${left}경기 결장 예정`, 'injury');
  else if (p.est >= 79) say(`${p.name}(${ABBR[p.team]}) ${sgKey(I.txt.split(' · ')[0])} — ${o.l.replace(/\(.*\)/, '').trim()} 결정, 약 ${left}경기 결장`, 'news');
  return o;
}
function sgDecide(m, key) {
  const S = G.S, p = findPlayer(m.data.pid); if (!S || G.phase !== 'reg' || m.data.y !== G.year || !p || !S.inj[p.id]) { m.res = '이미 복귀했거나 시즌이 지나 적용하지 않았습니다'; return; }
  const o = sgApply(S, p, key, m.data.d, true); m.res = o ? o.l : '이미 정해졌습니다';
}
/* 복귀 뒤 재부상 위험(engine.js 부상 판정 곱). 부상 중이 아닐 때, 그 시즌 안에서만 */
function sgInjMul(S, p) { const x = S.sg && S.sg[p.id]; if (!x || S.inj[p.id]) return 1; if (S.day > x.until) { delete S.sg[p.id]; return 1; } return x.m; }
