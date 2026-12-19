'use strict';
/* 홈 '오늘의 브리핑' (통합개발프롬프트 F.1 '홈에는 날짜, 다음 경기, 구단 상황, 중요 소식, 부상, 관심 선수, 재정과 마감일을 표시한다',
   F.1 '관련 데이터가 연결된 게임형 탐색 구조', 숨은 값 노출 금지).
   - 새 상태를 만들지 않는다: 게임 상태(G)를 읽기만 하고 아무것도 쓰지 않는다. 화면을 그릴 때마다 현재 상태에서 계산한다.
   - 세 묶음: ① 지금 처리할 일(결정 대기·로스터 인원·부상·몸 상태·재계약·드래프트) ② 곧 닥칠 일(다음 경기·마감·답신 예정·계약 만료 — 남은 날 순)
     ③ 구단 상황(순위·몸 상태·라커룸 분위기·감독 입지·재정 추정 — 말로만) + 리그 소식(소식함 '리그 소식' 최근 3건).
   - 항목은 모두 클릭하면 관련 화면으로 간다(소식함 해당 메시지·선수단·협상 대화·재정·FA 시장·드래프트룸·게임 플랜).
   - 숫자는 공개 정보(순위·경기 수·마감까지 남은 경기·페이롤)만. 피로·케미·핫시트·구단주 신뢰·AI 평가는 말로만 — 값은 계산에 쓰되 화면에 내지 않는다.
   - '관심 선수'는 이 카드가 아니라 홈의 별도 카드(`watch.js`)로 있고, 관심 선수의 이적·부상·복귀·보도는 소식함 '리그 소식'(발신 '관심 선수')으로 와서 ③의 리그 소식에도 나온다. */
const BR_TONE = { bad: '지금', gold: '곧', ok: '' };
const brLeft = d => d <= 0 ? '오늘' : d === 1 ? '내일' : `${d}경기 뒤`;
function brItem(o) {   /* {tone, t, s, a: {act, v, sub, label}} */
  const act = o.a ? btn(o.a.label || '열기', o.a.act, { s: 1, v: o.a.v, sub: o.a.sub }) : '';
  return `<div class="bi ${o.tone || ''}"><div class="bt"><b>${o.t}</b>${o.s ? `<span class="small muted">${o.s}</span>` : ''}</div>${act}</div>`;
}
const brDue = m => { if (m.due == null || G.phase !== 'reg' || !G.S) return ''; const d = m.due - G.S.day; return d <= 0 ? ' · 이번 경기 전에 정하지 않으면 기본안으로 처리' : ` · ${d}경기 안에`; };
function brActs() {   /* ① 지금 처리할 일 */
  const u = G.user, R = G.teams[u], n = R.length, S = G.S, ph = G.phase, L = [], P0 = pendingDecisions(), crit = P0.filter(m => m.crit);
  for (const m of crit.slice(0, 3)) L.push({ tone: 'bad', t: esc(m.title), s: `${esc(m.from || '')}${brDue(m)}`, a: { act: 'bmsg', v: m.id, label: '열기' } });
  if (crit.length > 3) L.push({ tone: 'bad', t: `핵심 결정 ${crit.length - 3}건 더`, s: '소식함에서 확인', a: { act: 'bmsg', v: crit[3].id, label: '소식함' } });
  const rest = P0.filter(m => !m.crit);
  if (rest.length) { const next = rest.filter(m => m.due != null).sort((a, b) => a.due - b.due)[0]; L.push({ tone: 'gold', t: `일상 결정 ${rest.length}건 대기`, s: `${rest.slice(0, 2).map(m => esc(m.title)).join(' · ')}${rest.length > 2 ? ' 외' : ''}${next ? brDue(next) : ''}`, a: { act: 'bmsg', v: (next || rest[0]).id, label: '열기' } }); }
  if ((ph === 'pre' || ph === 'off') && (n < 14 || n > 15)) L.push({ tone: 'bad', t: `로스터 ${n}명 — 14~15명으로 맞추세요`, s: n > 15 ? '개막 전까지 방출하지 않으면 자동 방출됩니다' : '정규시즌 개막 전까지 채워야 합니다', a: { act: 'go', v: 'roster', label: '선수단' } });
  else if (ph === 'reg' && n < 14) L.push({ tone: 'bad', t: `로스터 ${n}명 — 14명 이상 필요`, s: n === 13 ? '13명은 2주까지만 허용됩니다(룰_팀운영 §34)' : '인원이 모자라면 경기에 나설 수 없습니다', a: { act: 'go', v: 'market', sub: 'fa', label: 'FA 시장' } });
  if ((ph === 'off' || ph === 'draft') && G.pending.length) L.push({ tone: 'gold', t: `재계약 대기 ${G.pending.length}명`, s: G.pending.slice(0, 3).map(p => esc(p.name)).join(', ') + (G.pending.length > 3 ? ' 외' : ''), a: { act: 'go', v: 'market', sub: 'resign', label: '재계약' } });
  if (ph === 'draft' && G.draft) { const mine = G.draft.seq.map((t, i) => t === u ? i + 1 : 0).filter(Boolean); if (mine.length) L.push({ tone: 'gold', t: `우리 지명 순번 ${mine.join(', ')}번`, s: '드래프트룸에서 지명합니다', a: { act: 'go', v: 'market', sub: 'draft', label: '드래프트룸' } }); }
  if (ph === 'po' && typeof wkBriefItem === 'function') { const x = wkBriefItem(); if (x) L.push(x); }   // 개인 워크아웃(workout.js)
  if (S && (ph === 'reg' || ph === 'po')) {   // 부상·몸 상태(로테이션 10명)
    const top = R.slice().sort((a, b) => b.est - a.est).slice(0, 10), hurt = top.filter(p => S.inj[p.id]);
    if (hurt.length) L.push({ tone: hurt.some(p => top.indexOf(p) < 3) ? 'bad' : 'gold', t: `부상 결장 ${hurt.length}명`, s: hurt.slice(0, 3).map(p => `${esc(p.name)} ${S.inj[p.id].g >= 900 ? '시즌 아웃' : `약 ${S.inj[p.id].g}경기`}`).join(' · '), a: { act: 'go', v: 'roster', label: '선수단' } });
    const lim = typeof S.ret === 'object' && S.ret ? top.filter(p => S.ret[p.id] && S.ret[p.id].lim > 0 && !S.inj[p.id]) : [];
    if (lim.length) L.push({ tone: 'gold', t: `복귀 관리 중 ${lim.length}명`, s: `${lim.slice(0, 3).map(p => esc(p.name)).join(', ')} — 트레이너가 출전 제한을 권고 중`, a: { act: 'go', v: 'staff', sub: 'crew', label: '직원' } });
    if (ph === 'reg' && typeof rlRows === 'function') { const heavy = rlRows().filter(r => !r.inj && r.f >= 3); if (heavy.length) L.push({ tone: 'gold', t: `몸이 무거운 주전 ${heavy.length}명`, s: `${heavy.slice(0, 3).map(r => esc(r.p.name)).join(', ')} — 휴식 여부를 정할 때`, a: { act: 'go', v: 'roster', label: '체력·휴식' } }); } }
  if ((ph === 'pre' || ph === 'off') && payroll(u) > P.TAX * price(G.year)) L.push({ tone: 'gold', t: '페이롤이 택스 라인 위', s: `${mon(payroll(u))} / 택스 ${mon(P.TAX * price(G.year))} — 럭셔리 택스 대상`, a: { act: 'go', v: 'finance', label: '재정' } });
  return L;
}
function brSoon() {   /* ② 곧 닥칠 일 (남은 날·경기 순) */
  const u = G.user, S = G.S, ph = G.phase, L = [];
  if (ph === 'reg' && S && S.day < 82 && typeof rlNext === 'function') { const z = rlNext(1)[0]; if (z) L.push({ k: 0, tone: z.b2b ? 'gold' : '', t: `다음 경기 ${z.home ? 'vs' : '@'} ${esc(teamName(z.opp))}`, s: `${z.home ? '홈' : '원정'}${z.b2b ? ' · 백투백 2차전' : ''}${z.tv ? ' · 전국 중계' : ''}${z.road >= 3 ? ` · 원정 ${z.road}연속` : ''}${z.alt ? ' · 고지대' : ''}`, a: { act: 'go', v: 'staff', sub: 'tac', label: '전술' } }); }
  if (ph === 'po' && typeof poNextOpp === 'function') { const N = poNextOpp(u); if (N) L.push({ k: 0, tone: '', t: `${G.po.rounds[N.r]}${N.gi ? ` ${N.gi}차전` : ''} vs ${esc(teamName(N.opp))}`, s: N.live ? `시리즈 ${N.live.a === u ? N.live.wa : N.live.wb}-${N.live.a === u ? N.live.wb : N.live.wa}` : '대진 확정', a: { act: 'go', v: 'staff', sub: 'tac', label: '게임 플랜' } }); }
  if (ph === 'reg' && S) {
    if (!S.deadlineDone && S.day < DEADLINE_DAY) L.push({ k: DEADLINE_DAY - S.day, tone: DEADLINE_DAY - S.day <= 5 ? 'gold' : '', t: '트레이드 마감', s: `${DEADLINE_DAY - S.day}경기 뒤 — 마감 전 보강·정리를 끝내세요`, a: { act: 'go', v: 'trade', label: '트레이드' } });
    if (!S.allstar && S.day < ALLSTAR_DAY) L.push({ k: ALLSTAR_DAY - S.day, tone: '', t: '올스타 선정', s: `${ALLSTAR_DAY - S.day}경기 뒤`, a: { act: 'go', v: 'league', sub: 'sched', label: '리그' } });
    L.push({ k: 82 - S.day, tone: '', t: '정규시즌 종료', s: `${82 - S.day}경기 남음 — 동·서 8위까지 플레이오프`, a: { act: 'go', v: 'league', label: '순위' } });
    const exp = G.teams[u].filter(p => p.years <= 1 && !p.tw).sort((a, b) => b.est - a.est);
    if (exp.length) L.push({ k: 82 - S.day, tone: '', t: `계약 만료 예정 ${exp.length}명`, s: `${exp.slice(0, 3).map(p => esc(p.name)).join(', ')}${exp.length > 3 ? ' 외' : ''} — 시즌 뒤 재계약·FA`, a: { act: 'go', v: 'roster', label: '선수단' } }); }
  if (ph === 'pre') L.push({ k: 22 - G.t, tone: '', t: '정규시즌 개막', s: `${Math.max(0, 22 - G.t)}일 뒤`, a: null });
  for (const c of (G.convs || []).filter(c => c.wait && c.st !== 'closed').slice(0, 3)) { const p = c.pid != null ? findPlayer(c.pid) : null; const d = typeof waitLeft === 'function' ? waitLeft(c.wait) : 1;
    L.push({ k: -1, tone: '', t: `📨 ${c.topic === 'trade' ? esc(teamName(c.team)) + ' 트레이드 제안' : (p ? esc(p.name) : '선수') + ' 연장 제안'} — 답 대기`, s: c.wait.when ? `${c.wait.when} 소식함으로 답이 옵니다` : `${d}일 안에 소식함으로 답이 옵니다`, a: { act: 'tview', v: c.id, label: '대화' } }); }
  for (const o of (G.dealWait || []).filter(o => o.st === 'open').slice(0, 2)) L.push({ k: -1, tone: '', t: `📨 ${esc(o.name)} ${o.kind === 'fa' ? 'FA 영입' : '재계약'} 제안 — 답 대기`, s: o.when ? `${o.when} 답` : `${typeof waitLeft === 'function' ? waitLeft(o) : 1}일 안에`, a: { act: 'go', v: 'market', sub: o.kind === 'fa' ? 'fa' : 'resign', label: '보기' } });
  return L.sort((a, b) => a.k - b.k).slice(0, 7);
}
function brState() {   /* ③ 구단 상황 — 말로만 */
  const u = G.user, S = G.S, ph = G.phase, L = [];
  if (S && (ph === 'reg' || ph === 'po')) { const r = S.rec[u], st = standings(conf(u)), rk = st.indexOf(u) + 1, e8 = S.rec[st[7]], gb = ((r[0] - e8[0]) + (e8[1] - r[1])) / 2, sk = S.streak[u];
    L.push(['순위', `${conf(u) === 'E' ? '동부' : '서부'} ${rk}위 · ${r[0]}승 ${r[1]}패${Math.abs(sk) >= 3 ? ` · ${Math.abs(sk)}${sk > 0 ? '연승' : '연패'}` : ''}${ph === 'reg' ? ` · ${rk <= 8 ? '플레이오프권' : '8위와 ' + Math.abs(gb) + '경기 차'}` : ''}`]); }
  if (ph === 'reg' && typeof rlRows === 'function') { const rows = rlRows().filter(r => !r.inj), hv = rows.filter(r => r.f >= 2).length; L.push(['몸 상태', hv ? `로테이션 ${hv}명이 무거운 편` : '로테이션 대체로 정상']); }
  if (typeof chemOf === 'function' && ph !== 'off') L.push(['라커룸', `${chWord(chemOf(u))}${typeof chemTrend === 'function' ? ' · ' + chemTrend(u) : ''}`]);
  if (typeof hsWords === 'function' && typeof hsOf === 'function' && stfOf(u, 'hc')) L.push(['감독 입지', hsWords(hsOf(u))]);
  if (typeof finEstimate === 'function' && ph === 'reg') { try { const st = finEstimate(); L.push(['재정(추정)', `${FIN_GRADE_KO[finGrade(st.m)]} · 페이롤 ${mon(payroll(u))}${payroll(u) > P.TAX * price(G.year) ? ' (택스 초과)' : ''}`]); } catch (e) { /* 재정 미초기화 */ } }
  else if (ph !== 'reg') L.push(['페이롤', `${mon(payroll(u))} / 택스 ${mon(P.TAX * price(G.year))}`]);
  return L;
}
function brNews() { return G.inbox.filter(m => m.type === 'league').slice(0, 3); }
function briefCard() {
  if (G.user == null || !G.teams[G.user]) return '';
  const A = brActs(), Sn = brSoon(), St = brState(), N = brNews();
  const col = (h, body) => `<div class="bcol"><div class="bh">${h}</div>${body}</div>`;
  const acts = A.length ? A.slice(0, 7).map(brItem).join('') : `<div class="bi ok"><div class="bt"><b>지금 처리할 일이 없습니다</b><span class="small muted">진행해도 됩니다</span></div></div>`;
  const soon = Sn.length ? Sn.map(brItem).join('') : `<div class="bi"><div class="bt"><span class="small muted">곧 닥칠 마감은 없습니다</span></div></div>`;
  const news = N.length ? N.map(m => `<div class="bn clk" data-a="bmsg" data-v="${m.id}" tabindex="0" role="button"><span class="small dim">${esc(m.d.slice(5))}</span> ${m.st === 'new' ? '<span class="blue" aria-label="새 소식">●</span> ' : ''}${esc(m.title)}</div>`).join('') : '<div class="small muted">새 리그 소식이 없습니다.</div>';
  const state = `<div class="kv">${St.map(([k, v]) => `<span>${k}</span><b class="nb">${esc(v)}</b>`).join('')}</div>`;
  return `<div class="card hl span-all brief"><h3>오늘의 브리핑 <span class="r small muted">${dateKo()} · ${phaseName()}${A.some(a => a.tone === 'bad') ? ' · <span class="bad">처리할 일 있음</span>' : ''}</span></h3>
  <div class="bgrid">${col(`지금 처리할 일 <span class="bc">${A.length || ''}</span>`, acts)}${col('곧 닥칠 일', soon)}${col('구단 상황', state + `<div class="bh mt-10">리그 소식 ${btn('더 보기', 'bnews', { s: 1 })}</div>` + news)}</div>
  <div class="small dim mt-8">몸 상태·라커룸·감독 입지·재정은 단장이 들은 보고(말)이며 정확한 수치가 아닙니다. 마감·경기 수·순위·페이롤은 공개 정보입니다.</div></div>`;
}
