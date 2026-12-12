'use strict';
/* 드래프트 언론 반응 (룰: 드래프트_드래프트데이 1-2 슬라이드/서프라이즈, 5-3 팀 반응 이벤트, 6-1 지명 순위 반응)
   - 기대치는 '공개 빅보드 순위'(외부 여론, 지명 직전 기준)만 쓴다. 숨은 실제 OVR·잠재·AI 평가값은 사용하지 않는다.
   - 개별 지명: df = 공개 빅보드 순위 - 지명 순번. df ≥ 10 오버드래프트 논란, 5 ≤ df < 10 서프라이즈(대담한 픽), df ≤ -5 슬라이드(추락, 구단엔 횡재).
   - 우리 지명: 홍보팀 언론 반응 메시지 + 선수 기분 보정(6-1, 표의 범위를 기분 0~100 척도로 축소 적용) + 팬 여론·언론 논조 소폭 변동.
   - 드래프트 종료: 1라운드 구단별 언론 평가 등급(공개 빅보드 대비 지명 순번 평균) 총평 메시지. 실제 성과와 다를 수 있음을 명시.
   게임 저장: e.press(지명 로그 항목), p.draftPress(우리 지명 선수), G.draft.pressG. 새 난수는 hash(hrand)만 사용. */
/* 그린룸(룰 1-2): 지명 직전 공개 빅보드 상위 20명을 초청, 일부(해시 15%)는 자택 대기. 공개 정보만 사용, G.draft.green에 보관(없는 옛 저장은 처음 필요할 때 만든다) */
function pressGreen() {
  const d = G.draft; if (!d || !d.cls) return null;
  if (!d.green) { const inn = [], out = []; d.cls.slice(0, 20).forEach(p => (hrand('green', G.year, p.id) < .15 ? out : inn).push(p.id)); d.green = { in: inn, out: out }; }
  return d.green;
}
const pressGreenOf = p => { const g = pressGreen(); return !g ? 'none' : g.in.includes(p.id) ? 'in' : g.out.includes(p.id) ? 'out' : 'none'; };
const pressGreenTag = p => { const k = pressGreenOf(p); return k === 'in' ? ' <span class="small dim" title="그린룸 초청">🛋</span>' : k === 'out' ? ' <span class="small dim" title="자택 대기">🏠</span>' : ''; };
const PRESS_K = { over: '오버드래프트 논란', surp: '서프라이즈 픽', slide: '슬라이드', dark: '깜짝 지명' };
function pressKind(df) { return df >= 10 ? 'over' : df >= 5 ? 'surp' : df <= -5 ? 'slide' : null; }
function pressHead(k, e, p) {
  const T = TEAMS[e.t][1], N = p.name, v = Math.floor(hrand('press', G.year, e.n, k) * 3);
  if (k === 'over') return [`"왜 이 픽에 이 선수?" ${T}의 ${e.n}순위 ${N} 지명에 의문`, `${T}, ${N}를 ${e.n}순위에 — 외부 평가보다 크게 앞선 선택`, `${N} ${e.n}순위 지명, ${T} 결정에 갑론을박`][v];
  if (k === 'surp') return [`${T}의 대담한 픽 — ${N}에게 무엇을 봤나`, `${T}가 ${e.n}순위로 ${N} 선택, 예상 밖 카드`, `깜짝 지명: ${T}, ${N}에게 ${e.n}순위를 걸었다`][v];
  return [`${N}의 믿기 힘든 추락, ${e.n}순위에서 ${T} 품으로`, `${N}, ${e.n}순위까지 밀렸다 — ${T}는 웃는다`, `기다림 끝에 ${e.n}순위 ${N}, ${T} 유니폼`][v];
}
/* 지명 직후 호출(scouting.js draftNote, e.bb 설정 뒤). 우리 지명이면 즉시 반응도 처리 */
function pressPick(e, p) {
  if (!e || !e.bb || (e.n > 30 && e.t !== G.user)) return; const df = e.bb - e.n, gr = pressGreenOf(p), dh = gr === 'none' && e.n <= 10; let k = pressKind(df); e.press = { k: k, df: df, gr: gr, dh: dh };
  const mv = k === 'slide' && gr === 'in' ? 10 : 0, mv2 = df <= -8 ? 15 : 0; if (Math.max(mv, mv2)) p.motiv = { v: Math.max(mv, mv2), n: 2 };
  if (e.t !== G.user) return;
  const M = G.metrics, r = hrand('pressfx', G.year, e.n, p.id); let mood = 0, fan = 0, media = 0, line;
  if (k === 'slide') { mood = df <= -8 ? -(15 + Math.round(r * 10)) : -(5 + Math.round(r * 5)); fan = 2; line = `${p.name}: "예상보다 늦게 불렸지만, 입증해 보이겠다."`; }
  else if (k === 'surp') { mood = 10 + Math.round(r * 10); fan = 1; line = `${p.name}: "기대보다 높은 순번이라 영광입니다. 기대에 보답하겠습니다."`; }
  else if (k === 'over') { mood = 10 + Math.round(r * 10); fan = -2; media = -1; line = `${p.name}: "순번은 신경 쓰지 않습니다. 코트에서 보여 드리겠습니다."`; }
  else line = `${p.name}: "구단의 선택에 감사합니다."`;
  p.mood = Math.max(0, Math.min(100, (p.mood || 60) + mood)); M.fan = Math.max(0, Math.min(100, M.fan + fan)); M.media = Math.max(0, Math.min(100, M.media + media));
  p.draftPress = { n: e.n, bb: e.bb, k: k, d: dateStr() };
  if (k === 'over') addMsg({ from: '홍보팀', type: 'interview', crit: true, title: `[기자회견 요청] ${p.name} 지명 해명`, body: `${p.name}(${e.n}순위, 공개 빅보드 ${e.bb}위) 지명을 두고 매체들이 해명을 요구합니다. 응하지 않으면 논란이 길어질 수 있습니다.`, opts: [{ k: 'do', l: '기자회견 응하기' }, { k: 'skip', l: '응하지 않음 (언론 논조 소폭 하락)' }], def: 'skip', data: { kind: 'draft', pid: p.id, n: e.n, bb: e.bb } });
  const grLine = gr === 'in' ? (k === 'slide' ? `그린룸에서 이름이 늦게 불리는 동안 카메라가 ${p.name}를 오래 비췄습니다.` : `${p.name}는 그린룸에서 가족과 함께 연단으로 올라갔습니다.`) : gr === 'out' ? `${p.name}는 자택에서 전화로 지명 소식을 받았습니다. 연단 입장 장면은 없고, 현장 팬 반응은 SNS 반응으로 대체됐습니다.` : dh ? `초청 명단에 없던 선수의 깜짝 지명입니다.` : '';
  const sorted = G.teams[me()].filter(q => q !== p).sort((a, b) => b.est - a.est), contender = [...Array(30).keys()].sort((a, b) => ratingEst(b) - ratingEst(a)).indexOf(me()) < 8, ready = contender && sorted.length >= 8 && p.est > sorted[7].est;
  if (ready) { M.fan = Math.max(0, Math.min(100, M.fan + 1)); p.draftPress.ready = 1; }
  const head = k ? pressHead(k, e, p) : `${ABBR[e.t]}의 ${e.n}순위 지명 ${p.name} — 무난하다는 평가`;
  const fanTxt = k === 'slide' ? '팬들은 "순번 대비 횡재"라는 반응입니다.' : k === 'surp' ? '팬 반응은 기대 반, 우려 반입니다.' : k === 'over' ? '일부 팬과 매체는 의문을 제기합니다. 증명은 코트에서 해야 합니다.' : '팬 반응은 차분합니다.';
  addMsg({ from: '홍보팀', title: `지명 언론 반응: ${p.name} (${e.n}순위)`, data: { pid: p.id }, body: `${head}\n공개 빅보드는 ${e.bb}위였습니다(지명 직전 기준). ${fanTxt}\n${grLine ? grLine + '\n' : ''}${ready ? `즉시 전력감: 컨텐더인 우리 팀에서 곧바로 로테이션 경쟁이 가능하다는 평가입니다(우리 스카우트 추정 기준, 오차 있음).\n` : ''}${p.motiv ? `${p.name}는 늦은 순번에 자극받아 "반발 심리"를 보이고 있습니다.\n` : ''}${line}\n언론 평가는 외부 여론일 뿐이며, 실제 성장은 몇 시즌 뒤에 드러납니다.` });
}
/* 우리 지명 해명 기자회견 질문(game.js interviewQs가 위임). 근거 답변은 실제로 모은 스카우트 보고서가 있을 때만 통한다 */
function pressQs(m) {
  const d = m.data, p = findPlayer(d.pid), N = p ? p.name : '선수', rep = p && typeof curReports === 'function' ? curReports(p).length : 0;
  const evid = rep >= 2 ? { f: 1, m: 3, o: 2 } : rep === 1 ? { f: 0, m: 1, o: 1 } : { f: -1, m: -3, o: -1 };
  return [[`${N}를 ${d.n}순위에 지명한 이유는? 외부 빅보드는 ${d.bb}위였습니다.`, [['스카우트 근거', '"우리 스카우트 보고서와 평가를 근거로 한 선택입니다."', evid], ['잠재력·적합성', '"잠재력과 우리 시스템과의 궁합을 봤습니다."', { f: 1, m: 2, o: 0 }], ['결과로 증명', '"순번 논쟁은 몇 시즌 뒤 결과가 답하게 하겠습니다."', { f: 0, m: 1, o: 2 }], ['답변 거부', '"구단 내부 판단이라 설명하지 않겠습니다."', { f: -2, m: -3, o: -1 }]]],
    [`${N}에게 신인 시즌 기대는?`, [['즉시 경쟁', '"로테이션 경쟁에 바로 뛰어들 것입니다."', { f: 2, m: 1, o: 0 }], ['육성', '"시간을 주고 키우겠습니다."', { f: 0, m: 2, o: 1 }], ['말 아끼기', '"개인 기대치는 시즌 중에 말씀드리겠습니다."', { f: 0, m: -1, o: 1 }]]]];
}
const pressGrade = s => s >= 4 ? 'A' : s >= 1.5 ? 'B+' : s >= -1.5 ? 'B' : s >= -4 ? 'C' : 'D';
/* 드래프트 종료 직전 호출: 1라운드 구단별 언론 평가 총평 */
function pressRoundup() {
  const d = G.draft; if (!d || !d.log || G.user == null) return; const L = d.log.filter(e => e.n <= 30 && e.bb), by = {};
  L.forEach(e => (by[e.t] = by[e.t] || []).push(e));
  const gr = Object.keys(by).map(t => { const a = by[t], s = -a.reduce((x, e) => x + (e.bb - e.n), 0) / a.length; return { t: +t, s: s, g: pressGrade(s), n: a.length }; }).sort((a, b) => b.s - a.s || a.t - b.t);
  if (!gr.length) return; d.pressG = {}; gr.forEach(x => d.pressG[x.t] = x.g);
  const my = gr.find(x => x.t === me()), top = gr.slice(0, 3), low = gr.slice(-3).reverse(), fmt = x => `${ABBR[x.t]} ${x.g}`;
  const pick = (k, f) => L.filter(e => e.press && e.press.k === k).sort(f)[0];
  const sl = pick('slide', (a, b) => a.press.df - b.press.df), su = pick('surp', (a, b) => b.press.df - a.press.df), ov = pick('over', (a, b) => b.press.df - a.press.df);
  const st = [];
  const dk = L.filter(e => e.press && e.press.dh).sort((a, b) => a.n - b.n)[0]; if (dk) { const h = `깜짝 지명: 그린룸 명단에 없던 ${dk.name}, ${TEAMS[dk.t][1]}가 ${dk.n}순위로 호명`; st.push(`· ${h} (빅보드 ${dk.bb}위)`); say(`📰 ${h}`, 'news'); }
  [['slide', sl], ['surp', su], ['over', ov]].forEach(([k, e]) => { if (e) { const p = { name: e.name }; const h = pressHead(k, e, p); st.push(`· ${h} (빅보드 ${e.bb}위)`); say(`📰 ${h}`, 'news'); } });
  addMsg({ from: '홍보팀', title: `${seasonLabel()} 드래프트 언론 총평`, body: `1라운드 지명 구단 ${gr.length}곳을 공개 빅보드 대비 지명 순번으로 평가한 외부 여론입니다.\n우리 구단: ${my ? my.g + ' (' + my.n + '명)' : '1라운드 지명 없음'}\n높은 평가: ${top.map(fmt).join(', ')}\n낮은 평가: ${low.map(fmt).join(', ')}\n${st.length ? '화제 스토리\n' + st.join('\n') + '\n' : ''}니즈·자체 스카우팅·재정 사정은 반영되지 않은 겉보기 평가입니다. 몇 년 뒤 결과와 다를 수 있습니다.` });
}
if (typeof module !== 'undefined') module.exports = { pressKind, pressGrade };
