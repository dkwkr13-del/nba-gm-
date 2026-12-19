'use strict';
/* 메디컬·워크아웃 회피 (2026-12-19 사용자 승인 "드래프트 재밌는 로직" 6번)
   ─ 실제 드래프트에서 상위 유망주 측(에이전트)은 가고 싶지 않은 구단에 메디컬 자료와 개인 워크아웃을 주지 않아 지명 순번을 '조종'하려 한다.
     그래도 구단은 정보가 부족한 채로 지명할 수 있다(이 게임에는 지명 거부 선언은 넣지 않았다 — 사용자 결정).
   ─ 언제: 컴바인이 끝날 때(cmbRun) 한 번. 로터리 추첨(lotnight.js)이 먼저라 예상 순번이 정해져 있다(없으면 성적 역순).
   ─ 누가: 공개 빅보드 1~14위 중 해시로 12%(숨은 부상 이력이 있으면 +15% — 본인은 자기 몸을 안다, 관심 욕구가 크면 +5%).
     예상 순번 ±3칸 안에서 지명할 구단 중 1~2곳을 피한다. 싫어하는 이유(공개 정보): 약팀(승률), 작은 시장(MKT), 같은 포지션 주전이 이미 있음.
   ─ 효과(피한 구단만): ① 컴바인 메디컬을 받지 못한다(화면 🔒 미공유, 우리 의료진 검사도 못 함) ② 개인 워크아웃 거절
     ③ AI 구단 지명 점수: 공개 메디컬 보정 대신 '모르는 위험' −0.8 × 위험 회피 성향, 선수 본인 기피 −0.5(설계 추정)
     ④ 우리가 그래도 지명하면 입단 때 기분 −15(첫 인상).
   ─ 리그 뉴스: 피한 사실은 보도된다(어느 구단인지까지 — 실제로도 대개 새어 나온다). 이유와 숨은 부상 이력은 공개하지 않는다.
   ─ 난수 미사용(hrand). 숨은 값(medH)은 확률에만 쓰고 화면에 내지 않는다. */
const ST_TOP = 14;
function stState(y) { if (!G.steer || G.steer.y !== y) G.steer = { y, L: {} }; return G.steer; }
function stOrder(y) {   /* 예상 1라운드 지명 구단(지명권 보유 구단) 30곳 */
  const W = typeof lotWinsNow === 'function' ? lotWinsNow() : G.wins, seq = G.lot && G.lot.y === y && G.lot.seq ? G.lot.seq.slice(0, 30) : Object.keys(G.teams).map(Number).sort((a, b) => (W[a] || 0) - (W[b] || 0));
  return seq.map(o => { const k = (G.picks || []).find(q => q.y === y && q.rd === 1 && q.orig === o && !q.cur); return k ? k.own : o; });
}
function stDislike(t, p) {
  const W = typeof lotWinsNow === 'function' ? lotWinsNow() : G.wins, w = W && W[t] != null ? W[t] / 82 : .5, ab = ABBR[t], mk = typeof MKT !== 'undefined' && MKT[ab] ? MKT[ab] : 1.05;
  const g = typeof posGrp === 'function' ? posGrp(p) : null, crowd = g != null ? G.teams[t].filter(q => posGrp(q) === g && q.est >= 78).length : 0;
  return (1 - w) * 1.2 + (1.1 - mk) * 1.5 + crowd * .5 + hrand('stdl', p.id, t) * .6;
}
function stSetup(cls) {
  if (!cls || !cls.length) return; const y = cls[0].draftYear, S = stState(y); if (S.done) return; S.done = 1;
  const ord = stOrder(y), news = [];
  cls.slice(0, ST_TOP).forEach((p, i) => { const rk = i + 1;
    const T = typeof chTraits === 'function' ? chTraits(p) : null, pr = .12 + (p.medH ? .15 : 0) + (T && T.media > .6 ? .05 : 0);
    if (hrand('steer', y, p.id) >= pr) return;
    const win = [...new Set(ord.slice(Math.max(0, rk - 4), Math.min(30, rk + 3)))]; if (win.length < 2) return;
    const n = hrand('stn', y, p.id) < .35 ? 2 : 1, av = win.map(t => [t, stDislike(t, p)]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
    S.L[p.id] = av; news.push([p, av]); });
  for (const [p, av] of news) { const mine = av.includes(G.user);
    say(`📰 [드래프트] ${p.name} 측, ${av.map(t => teamName(t)).join('·')}에 메디컬 자료·워크아웃을 주지 않기로 — 지명 순번 조종 시도라는 분석`, mine ? 'hot' : 'news');
    if (mine) addMsg({ from: '스카우트팀', title: `${p.name} 측, 우리에게 메디컬·워크아웃 거부`, body: `${p.name}(공개 빅보드 ${cls.indexOf(p) + 1}위) 에이전트가 우리 구단에는 컴바인 메디컬 자료를 넘기지 않고 개인 워크아웃도 받지 않겠다고 통보했습니다. 같은 통보를 받은 구단: ${av.map(t => ABBR[t]).join(', ')}.\n우리 의료진도 직접 검사할 수 없어, 지명한다면 몸 상태를 모른 채 뽑게 됩니다. 지명은 할 수 있지만, 선수는 처음부터 실망한 상태로 합류합니다.` }); }
}
const stAvoid = (t, p) => { const S = G && G.steer; return !!(S && p && S.y === p.draftYear && S.L[p.id] && S.L[p.id].includes(t)); };
/* AI 지명 점수 보정(cmbAIPenalty에서): 피한 구단은 메디컬 대신 '모르는 위험' + 본인 기피 */
function stAIPenalty(t, p) { if (!stAvoid(t, p)) return null; const av = .5 + hrand('medav', t); return -.8 * av - .5; }
/* 지명 뒤: 피했던 구단에 뽑히면 첫 인상 */
function stOnDraft(p, t) { if (!stAvoid(t, p)) return; p.mood = clamp((p.mood == null ? 70 : p.mood) - 15, 0, 100); if (t === G.user) say(`${p.name}, 피하려던 구단에 지명돼 실망한 기색 — 첫 인상이 좋지 않다`, 'news'); }
