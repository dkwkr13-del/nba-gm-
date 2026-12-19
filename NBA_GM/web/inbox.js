'use strict';
/* 소식함 · 진행 흐름 UX (통합개발프롬프트 F.1 "소식에서 즉시 관련 선수카드·팀카드·협상·운영 화면으로 이동하며 답변·위임·보류·처리 완료")
   ─ 분류·검색·필터: 상태(전체/결정 대기/안 읽음)·분류·검색어를 UI.ibx에 남겨 다른 화면에 다녀와도 유지(게임 저장 아님)
   ─ 바로 가기: 메시지 데이터(pid·트레이드 제안)와 본문에 나온 선수·구단, 제목 키워드로 관련 화면 링크를 만든다.
       선수 → 선수카드 / 구단 → 트레이드 화면(그 팀 선택) / 트레이드 제안 → 제안 내용을 트레이드 화면에 미리 채움 / 주제 → 재정·스카우트·구단주·영입·경기 운영
   ─ 결정 대기열: 결정하면 다음 결정 메시지로 자동 이동, '다음 결정', 일상 결정(핵심 아님) 일괄 기본안 처리
   ─ 진행 요약: 일정 진행이 멈추면 새 소식·결정·부상 수를 띄우고 소식함으로 연결
   숨은 값은 쓰지 않는다(링크·분류는 메시지에 이미 보이는 정보만 사용). 저장(G)에는 아무것도 쓰지 않는다. ui.js 다음, app.js 앞에 로드. */
const IBX_CATS = [['', '모든 분류'], ['league', '리그 소식'], ['owner', '구단주·재정'], ['scout', '스카우트'], ['ops', '코치·운영'], ['deal', '거래·협상'], ['player', '선수']];
const IBX_F = [['all', '전체'], ['decide', '결정'], ['new', '안 읽음']];
/* UI.ibx(상태·분류·검색)는 app.js의 UI 객체에서 초기화 */

function allNamed() {   // 이름으로 찾을 수 있는 선수들(우리·FA·투웨이·E10·드래프트 후보·타 구단)
  const L = []; for (const t in G.teams) for (const p of G.teams[t]) L.push(p); for (const p of G.fa || []) L.push(p);
  if (G.tw) for (const t in G.tw) for (const p of G.tw[t]) L.push(p); if (G.e10) for (const t in G.e10) for (const p of G.e10[t]) L.push(p);
  if (G.draft && G.draft.cls) for (const p of G.draft.cls) L.push(p); return L;
}
function msgCat(m, names) {
  const f = m.from || '';
  if (m.type === 'league') return 'league';
  if (m.type === 'trade_prop' || m.type === 'ext' || /단장$|에이전트/.test(f)) return 'deal';
  if (m.type === 'meeting' || (m.data && m.data.pid && !/팀$|진$|비서|감독/.test(f))) return 'player';
  if (/구단주/.test(f)) return 'owner'; if (/스카우트/.test(f)) return 'scout'; if (/코치|감독|의료|운영|홍보|비서/.test(f)) return 'ops';
  return names && names.has(f) ? 'player' : 'ops';
}
// 제목·분류 키워드 → 관련 화면 [화면, 탭, 이름]
const MSG_PAGES = [
  [/재계약/, 'market', 'resign', '재계약 화면'], [/서머리그|Exhibit|미지명/, 'market', 'summer', '서머리그·미지명 시장'], [/투웨이|G리그/, 'roster', null, '선수단(투웨이)'],
  [/캠프|프리시즌|로스터 경쟁|몸 상태/, 'roster', null, '선수단'], [/트레이드/, 'trade', null, '트레이드 화면'], [/재정|예산|사치세|데드캡|정산/, 'finance', null, '재정 화면'],
  [/스카우트|빅보드|관찰|워크아웃|드래프트 클래스|드래프트 결과/, 'scout', null, '스카우트 화면'], [/시즌 목표|시즌 평가|구단주|목표/, 'owner', null, '구단주·목표 화면'], [/부상|면담|기용|로테이션|출전/, 'ops', null, '경기 운영 화면']];
function msgLinks(m, names) {
  const L = [], seen = new Set(), add = l => { const k = l.a + ':' + l.v + ':' + (l.k || ''); if (!seen.has(k) && L.length < 7) { seen.add(k); L.push(l); } }, d = m.data || {}, txt = (m.title || '') + ' ' + (m.body || '');
  // 1) 메시지가 직접 가리키는 대상
  if (d.pid && findPlayer(d.pid)) add({ a: 'player', v: d.pid, t: '👤 ' + findPlayer(d.pid).name });
  if (m.type === 'trade_prop' && d.t != null) add({ a: 'mlink', k: 'trade', v: m.id, t: `🔁 제안 내용을 트레이드 화면에서 보기 (${ABBR[d.t]})` });
  if (m.type === 'scout_ren') add({ a: 'go', v: 'scout', t: '🔍 스카우트 화면' });
  /* 스카우트 직관·추가 관찰 보고 → 그 후보의 보고서, 같은 경기에서 본 후보(최대 3명) */
  if (m.from === '스카우트팀' && /^(직관 보고|추가 관찰 보고): /.test(m.title || '')) { const C = (G.phase === 'draft' && G.draft ? G.draft.cls : G.scout) || [], nm = (m.title || '').replace(/^[^:]+: /, '').replace(/ \([^)]*\)$/, '').replace(/ 결장$/, '');
    const p0 = C.find(x => x.name === nm); if (p0) add({ a: 'prospect', v: p0.id, t: `🔍 ${nm} 스카우트 보고서` });
    const i = (m.body || '').indexOf('같은 경기에서 본 후보'); if (i >= 0) { const tail = m.body.slice(i).split('\n')[0]; let n = 0; for (const x of C) { if (n >= 3) break; if (x !== p0 && x.name.length >= 4 && tail.includes(x.name)) { add({ a: 'prospect', v: x.id, t: `🔍 ${x.name}` }); n++; } } } }
  if (m.type === 'deal_reply' && d.cid && (G.convs || []).some(c => c.id === d.cid)) add({ a: 'tview', v: d.cid, t: '💬 협상 대화 열기' });
  if (/드래프트 종료|드래프트 결과 분석|드래프트 언론 총평|드래프트 \d+년 뒤 재평가/.test(m.title || '')) add({ a: 'mlink', k: 'page', v: 'league:draft', t: '📋 리그 → 드래프트 결과' });
  if (m.type === 'rest') add({ a: 'mlink', k: 'page', v: 'roster', t: '🔋 선수단 → 체력·휴식 관리' });
  if (m.type === 'fa_reply' || (m.type === 'league' && /\[소문\]/.test(m.title || ''))) add({ a: 'mlink', k: 'page', v: 'league:rumor', t: '📰 리그 → 소문·보도' });
  // 2) 본문에 나온 선수(이름이 긴 것부터 겹치지 않게) — 최대 4명
  if (names) { let n = 0; for (const [nm, p] of names) { if (n >= 4) break; if (nm.length >= 4 && txt.includes(nm) && !(d.pid && p.id === d.pid)) { add({ a: 'player', v: p.id, t: '👤 ' + nm }); n++; } } }
  // 3) 본문에 나온 구단 → 그 팀과 트레이드(최대 2팀)
  let tn = 0; for (let t = 0; t < 30 && tn < 2; t++) if (t !== me() && m.type !== 'rest' && txt.includes(teamName(t)) && !(m.type === 'trade_prop' && d.t === t)) { add({ a: 'mlink', k: 'tteam', v: t, t: `🔁 ${ABBR[t]}와 트레이드` }); tn++; }
  // 4) 주제 → 화면
  for (const [re, p, s, nm] of MSG_PAGES) if (re.test(m.title || '')) { if (!(p === 'trade' && L.some(x => x.k === 'trade' || x.k === 'tteam'))) add({ a: 'mlink', k: 'page', v: p + (s ? ':' + s : ''), t: '→ ' + nm }); break; }
  if (!L.some(x => x.k === 'page' || x.a === 'go')) { const c = msgCat(m, names), pg = { owner: ['owner', '구단주·목표 화면'], scout: ['scout', '스카우트 화면'], ops: ['ops', '경기 운영 화면'], deal: ['trade', '트레이드 화면'] }[c]; if (pg) add({ a: 'mlink', k: 'page', v: pg[0], t: '→ ' + pg[1] }); }
  return L;
}
function msgGo(kind, v) {
  if (kind === 'page') { const [p, s] = String(v).split(':'); go(p, s || undefined); return; }
  if (kind === 'tteam') { UI.tradeTeam = +v; UI.give = []; UI.get = []; UI.gp = []; UI.tp = []; go('trade'); return; }
  if (kind === 'trade') {
    const m = G.inbox.find(x => x.id === +v), d = m && m.data; if (!d) return; const T = d.t, mine = new Set(G.teams[me()].map(p => p.id)), theirs = new Set(G.teams[T].map(p => p.id));
    UI.tradeTeam = T; UI.give = (d.give || []).filter(id => mine.has(id)); UI.get = (d.get || []).filter(id => theirs.has(id)); UI.gp = (d.gp || []).filter(id => pickById(id) && pickById(id).own === me()); UI.tp = (d.tp || []).filter(id => pickById(id) && pickById(id).own === T); go('trade');
  }
}

// ── 결정 대기열 ──
const pendList = () => pendingDecisions().slice().sort((a, b) => (b.crit - a.crit) || a.id - b.id);   // 핵심 결정 먼저, 오래된 것 먼저
function nextPending(afterId) { const L = pendList().filter(m => m.id !== afterId); return L[0] || null; }
const routine = () => pendingDecisions().filter(m => !m.crit && !['interview', 'trade_prop', 'ext', 'meeting'].includes(m.type) && !['talk', 'negotiate', 'do'].includes(m.def));   // 일괄 처리 대상: 즉시 효과만 있는 일상 결정(대화·협상이 필요한 것은 제외)
function bulkDefault() {
  const L = routine(); let n = 0; for (const m of L) { m.st = 'done'; m.res = '일괄 기본안 처리: ' + m.opts.find(o => o.k === m.def).l; resolveEffect(m, m.def, true); n++; } return n;
}
function bulkModal() {
  const L = routine(); return `<div class="modal" role="dialog" aria-modal="true" aria-label="일상 결정 일괄 처리"><div class="k">결정 대기열</div><h2>일상 결정 ${L.length}건을 기본안으로 처리할까요?</h2>
  <ul>${L.map(m => `<li>${esc(m.title)} → <b>${esc(m.opts.find(o => o.k === m.def).l)}</b></li>`).join('') || '<li class="muted">처리할 일상 결정이 없습니다.</li>'}</ul>
  <div class="small muted">핵심 결정과 대화·협상이 필요한 건(트레이드 제안·연장 협상·면담·인터뷰)은 포함되지 않습니다. 되돌릴 수 없습니다.</div>
  <div class="row">${btn('취소', 'close')}${L.length ? btn('기본안으로 처리', 'bulkgo', { p: 1 }) : ''}</div></div>`;
}

// ── 필터 ──
function inboxFiltered(names) {
  const F = UI.ibx, q = F.q.trim().toLowerCase();
  return G.inbox.filter(m => (F.f === 'all' || (F.f === 'decide' && m.opts && m.st !== 'done') || (F.f === 'new' && m.st === 'new')) && (!F.cat || msgCat(m, names) === F.cat) && (!q || ((m.title || '') + ' ' + (m.from || '') + ' ' + (m.body || '')).toLowerCase().includes(q)));
}

// ── 화면 ──
function inboxSelected() { const names = new Map(); for (const p of allNamed()) if (!names.has(p.name)) names.set(p.name, p); const L = inboxFiltered(names), all = G.inbox; return all.find(m => m.id === UI.msgSel) || L[0] || all[0]; }
function pageInbox() {
  const names = new Map(); for (const p of allNamed()) if (!names.has(p.name)) names.set(p.name, p); const F = UI.ibx, L = inboxFiltered(names), all = G.inbox;
  const sel = all.find(m => m.id === UI.msgSel) || L[0] || all[0];   /* 읽음 표시는 그리기 밖(app.js uiNoteView → inboxSelected) */
  const nDec = pendingDecisions().length, nNew = all.filter(m => m.st === 'new').length, nRt = routine().length, cnt = { all: all.length, decide: nDec, new: nNew };
  const item = m => `<button class="mi ${m.st === 'new' ? 'new' : ''} ${sel && sel.id === m.id ? 'on' : ''}" data-a="msg" data-v="${m.id}"><div class="f">${esc(m.from)} · ${m.d.slice(5)} ${m.opts ? (m.st === 'done' ? '<span class="tag done">처리 완료</span>' : '<span class="tag">' + (m.crit ? '핵심 결정' : '결정') + '</span>') : ''}</div><div class="t">${esc(m.title)}</div></button>`;
  const links = sel ? msgLinks(sel, names) : [], nx = sel && sel.opts && sel.st !== 'done' ? nextPending(sel.id) : (nDec ? nextPending(-1) : null);
  return `<div class="inbox"><div class="mcol"><div class="ibar"><div class="row" role="tablist">${IBX_F.map(([k, l]) => `<button class="fchip ${F.f === k ? 'on' : ''}" data-a="ibf" data-v="${k}" role="tab" aria-selected="${F.f === k}">${l} <span class="dim">${cnt[k]}</span></button>`).join('')}</div>
    <div class="row"><select data-a="ibcat" aria-label="분류">${IBX_CATS.map(([k, l]) => `<option value="${k}" ${F.cat === k ? 'selected' : ''}>${l}</option>`).join('')}</select><input type="text" data-a="ibq" placeholder="검색" value="${esc(F.q)}" aria-label="소식 검색" style="flex:1;min-width:0"></div></div>
    <div class="mlist">${L.map(item).join('') || `<div class="muted" style="padding:20px">${all.length ? '조건에 맞는 소식이 없습니다.' + (F.f !== 'all' || F.cat || F.q ? ' ' + btn('필터 지우기', 'ibclear', { s: 1 }) : '') : '소식이 없습니다.'}</div>`}</div></div>
  <div class="mdet">${nDec ? `<div class="qbar"><span class="small">결정 대기 <b>${nDec}건</b></span>${nx ? btn('다음 결정 ▶', 'ibnext', { s: 1, p: 1, v: sel ? sel.id : '' }) : ''}${nRt ? btn(`일상 결정 ${nRt}건 기본안으로`, 'ibbulk', { s: 1 }) : ''}</div>` : ''}
  ${sel ? `<div class="muted small">${esc(sel.from)} · ${sel.d}</div><h2>${esc(sel.title)}</h2><span class="body">${esc(sel.body)}</span>${talkInfo(sel)}${links.length ? `<div class="links"><span class="small muted">바로 가기</span>${links.map(l => btn(esc(l.t), l.a, { s: 1, v: l.v, k: l.k })).join('')}</div>` : ''}
  ${sel.opts && sel.st !== 'done' ? `<div class="opts">${sel.opts.map(o => `<button class="btn p" data-a="decide" data-v="${sel.id}" data-k="${o.k}">${o.l}</button>`).join('')}<button class="btn" data-a="decide" data-v="${sel.id}" data-k="__sec">비서에게 맡기기</button></div>${sel.due != null && G.phase === 'reg' ? `<div class="small muted mt-2">${Math.max(0, sel.due - G.S.day)}경기 안에 정하지 않으면 기본안(${sel.opts.find(o => o.k === sel.def).l})으로 처리됩니다.</div>` : ''}` : sel.res ? `<div class="tag done" style="display:inline-block">${esc(sel.res)}</div>` : ''}` : ''}</div></div>`;
}

// ── 진행 요약 ──
function digestFrom(before, mark) {   // before: 진행 시작 때의 메시지 id 집합, mark: 그때의 마지막 뉴스 항목(뉴스는 400개에서 잘리므로 위치가 아니라 항목으로 찾는다)
  const msgs = G.inbox.filter(m => !before.has(m.id)), nw = G.news.slice(mark ? G.news.lastIndexOf(mark) + 1 : 0), inj = nw.filter(n => n.kind === 'injury').length, trades = nw.filter(n => n.kind === 'trade').length;
  if (!msgs.length && !inj && !trades) { UI.digest = null; return; }
  UI.digest = { n: msgs.length, dec: msgs.filter(m => m.opts && m.st !== 'done').length, crit: msgs.filter(m => m.opts && m.st !== 'done' && m.crit).length, inj, trades, d: dateKo(), first: (msgs.filter(m => m.opts && m.st !== 'done').pop() || msgs[msgs.length - 1] || {}).id };
}
function digestHtml() {
  const g = UI.digest; if (!g) return ''; const parts = [g.n ? `새 소식 <b>${g.n}건</b>` : '', g.dec ? `결정 대기 <b>${g.dec}건</b>${g.crit ? ' <span class="bad">(핵심 ' + g.crit + ')</span>' : ''}` : '', g.inj ? `부상 <b>${g.inj}건</b>` : '', g.trades ? `리그 트레이드 <b>${g.trades}건</b>` : ''].filter(Boolean);
  return `<div class="digest" role="status"><span class="small muted">${g.d}까지 진행</span><span>${parts.join(' · ')}</span><span class="sp"></span>${g.n ? btn('소식함 보기', 'digestgo', { s: 1, p: 1 }) : ''}${btn('닫기', 'digestx', { s: 1 })}</div>`;
}
