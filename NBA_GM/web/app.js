'use strict';
/* UI — 단일 페이지. 상태 변경 후 render() 호출. */
const UI = { page: 'home', tab: {}, modal: null, menu: false, anim: null, toast: null, sel: {}, msgSel: null, tradeTeam: null, give: [], get: [], gp: [], tp: [], cs: [0, 0], draftTimer: null, started: false, teamPick: null, hist: [], sort: {}, ibx: { f: 'all', cat: '', q: '' }, digest: null, flt: {} };
const $ = s => document.querySelector(s);
const hue = t => (t * 47 + 8) % 360;
const logo = (t, c = '') => { const a = ABBR[t]; return `<span class="logo ${c}" style="background:hsl(${hue(t)},55%,36%)"><img src="${LOGOS[a]}" alt="${a}"><b>${a}</b></span>`; };
const chip = l => l ? `<span class="chip c-${l}">${l}</span>` : '';
const sigNow = p => o2kSig(p.est, p.sdN != null ? p.sdN : p.sig * .6 * (p.m || 1)), sigCeil = p => o2kSig(p.estCeil, p.sdC != null ? p.sdC : p.sig * (p.m || 1));   /* 화면 눈금(2K식, game.js o2k) 기준 ± */

function toast(t) { UI.toast = t; render(); setTimeout(() => { if (UI.toast === t) { UI.toast = null; render(); } }, 2800); }
function go(p, sub) { if (UI.modal && UI.modal.t === 'team') UI.modal = null; histPush(p); if (p === 'inbox') UI.digest = null; UI.page = p; if (sub) UI.tab[p] = sub; else if (p === 'roster') UI.tab.roster = 'list';   /* 다른 화면에서 오면 명단부터(체력·휴식·부상자 안내가 명단 탭에 있음) */ UI.menu = false; render(); const m = $('.main'); if (m) m.scrollTop = 0; }
const tab = (p, d) => UI.tab[p] || d;

// ── 시작 화면 ──
function renderStart() {
  if (UI.teamPick) return teamPickHtml();
  return `<div class="start"><img class="nbalogo" src="${LOGOS.NBA}" alt="NBA"><h1>GM <span>단장 시뮬레이터</span></h1><p>로스터를 짜고, 드래프트하고, 계약을 협상하라. 모든 OVR은 <b>추정치</b>다 — 스틸과 버스트는 늘 있다.</p>
  <button class="btn p" data-a="new" data-v="real">새 게임 · 실제 로스터<small>2026-27 실제 30구단 로스터·계약 (B-Ref 2026-12-05 기준) · OVR은 기록 기반 추정</small></button>
  <button class="btn" data-a="new" data-v="fict">새 게임 · 가상 리그<small>모든 선수·계약을 엔진이 생성 (15시즌 번인)</small></button>
  <button class="btn" data-a="loadmenu">불러오기<small>저장 슬롯 5개 + 자동 저장</small></button>
  <small class="dim">개인용 · 실제 데이터는 출처·기준일 표시 · 확인 못 한 값은 추정치로 표시</small></div>`;
}
function teamPickHtml() {
  if (!G || G.inbox.length) { return `<div class="start"><p>리그를 만드는 중…</p></div>`; }
  const rk = [...Array(30).keys()].map(t => [t, ratingEst(t)]).sort((a, b) => b[1] - a[1]);
  return `<div class="hfull oa"><div style="padding:22px 5vw 0"><button class="btn s" data-a="backstart">← 처음 화면</button><h2 class="m-12-2">맡을 구단을 고르세요</h2><div class="muted small">${G.mode === 'real' ? '실제 로스터 · 계약 기준일 2026-12-05(B-Ref) · ' : '가상 리그 · '}전력은 공개 추정 OVR 기준입니다. 꼴찌팀에서 시작하는 것도 재미있습니다.</div><div class="fx fx-c g8 mt-8"><span class="small">운영 방식</span><button class="btn s ${UI.carMode !== 'career' ? 'p' : ''}" data-a="carmode" data-v="fixed">고정 프랜차이즈</button><button class="btn s ${UI.carMode === 'career' ? 'p' : ''}" data-a="carmode" data-v="career">GM 커리어</button><span class="small muted">${UI.carMode === 'career' ? '경질·계약 만료·사임 뒤 다른 구단의 제안을 받아 옮길 수 있습니다.' : '한 구단만 맡습니다. 경질되면 게임이 끝납니다.'}</span></div></div>
  <div class="teams">${[...Array(30).keys()].map(t => { const r = rk.findIndex(x => x[0] === t) + 1; return `<button class="tcard" data-a="pickteam" data-v="${t}">${logo(t, 'lg')}<span><b>${TEAMS[t][1]}</b><small>전력 ${r}위 · 페이롤 ${mon(payroll(t))}</small><br><small>${conf(t) === 'E' ? '동부' : '서부'} · 최고 ${G.teams[t].slice().sort((a, b) => b.est - a.est)[0].name}</small></span></button>`; }).join('')}</div></div>`;
}

// ── 공통 틀 ──
const NAV = [['home', '🏠', '홈'], ['inbox', '✉️', '소식함'], ['roster', '👕', '선수단'], ['ops', '📋', '경기 운영'], ['staff', '🧑‍🏫', '직원·훈련'], ['--'], ['trade', '🔁', '트레이드'], ['market', '📝', '영입·계약'], ['scout', '🔍', '스카우트'], ['--'], ['league', '🏆', '리그'], ['finance', '💰', '재정'], ['owner', '👔', '구단주·목표'], ['system', '⚙️', '저장·설정']];
function shell(inner) {
  const dd = dests(), main = mainDest(), pend = pendingDecisions().length, newc = G.inbox.filter(m => m.st === 'new').length;
  const warn = critPending().length > 0;
  return `<a class="skip" href="#main" data-skip>본문으로 건너뛰기</a><div class="top" style="--hue:${hue(me())}">${logo(me(), '')}${UI.hist.length ? '<button class="ibtn" data-a="back" title="이전 화면 (Alt+←)">◀</button>' : ''}<div class="ttl"><small>${teamName(me())} · ${seasonLabel()}</small><b>${NAV.find(n => n[0] === UI.page)[2]}</b></div><span class="sp"></span>
  <button class="ibtn" data-a="go" data-v="inbox" title="소식함">✉️${newc ? `<span class="badge">${newc}</span>` : ''}</button>
  <button class="ibtn" data-a="go" data-v="league" title="리그">🏆</button><button class="ibtn" data-a="keys" title="단축키 (?)">⌨️</button><button class="ibtn" data-a="go" data-v="system" title="저장·설정 (,)">⚙️</button>
  <span class="small muted">${standLine()}</span><span class="date">${dateKo()}</span>
  <div class="adv ${warn ? 'warn' : ''} ${G.over ? 'dis' : ''}"><button data-a="advance" data-v="${main ? main.k : ''}"><b>${main ? main.l : '진행 불가'} ▸▸</b><small>${warn ? '확인할 결정 ' + critPending().length + '건' : advSub()}</small></button><button class="dd" data-a="menu">▾</button></div></div>
  ${UI.page !== 'inbox' ? digestHtml() : ''}<div class="body"><div class="side">${NAV.map(n => n[0] === '--' ? '<div class="sep"></div>' : `<button class="nav ${UI.page === n[0] ? 'on' : ''}" data-a="go" data-v="${n[0]}" title="${n[2]}${NAV_KEYS.includes(n[0]) ? ' (' + ((NAV_KEYS.indexOf(n[0]) + 1) % 10) + ')' : n[0] === 'system' ? ' (,)' : ''}">${n[1]} <span>${n[2]}</span>${n[0] === 'inbox' && pend ? `<span class="badge">${pend}</span>` : ''}${n[0] === 'market' && G.pending.length ? '<i class="dot"></i>' : ''}</button>`).join('')}</div>
  <div class="main" id="main" tabindex="-1">${inner}</div></div>${UI.menu ? `<div class="menu">${dd.map(d => `<button data-a="advance" data-v="${d.k}">${d.l}${d.s ? `<small>${d.s}</small>` : ''}</button>`).join('')}${G.phase === 'draft' ? '<button data-a="go" data-v="market" data-s="draft">드래프트룸 열기</button>' : ''}<button data-a="toggleeasy">쉬운 진행: <b>${G.easy ? '켜짐' : '꺼짐'}</b><small>켜면 일상 결정은 비서가 기본안으로 처리합니다</small></button>${typeof coToggle === 'function' ? `<button data-a="togglelive">우리 경기 중계: <b>${G.lvAuto ? '켜짐' : '꺼짐'}</b><small>켜면 우리 경기가 끝난 날 진행이 멈추고 경기를 중계로 보여 줍니다(결과는 똑같습니다). 닫으면 이어서 진행합니다</small></button><button data-a="togglecoach">직접 지휘: <b>${G.co && G.co.on ? '켜짐' : '꺼짐'}</b><small>켜면 우리 경기(정규시즌·플레이오프)가 1·2·3쿼터 끝에서 멈추고 작전·출전 시간을 바꿀 수 있습니다</small></button>` : ''}</div>` : ''}`;
}
function standLine() { if (G.phase !== 'reg') return ''; const r = G.S.rec[me()]; return `${r[0]}-${r[1]} · ${standings(conf(me())).indexOf(me()) + 1}위`; }
function mainDest() { const d = dests(); if (G.phase === 'draft') return { k: 'draft', l: '드래프트룸 열기' }; return d.find(x => x.k === 'n7') || d[d.length - 1] || null; }
function advSub() { if (G.phase === 'reg') return `${G.S.day}/82경기`; if (G.phase === 'pre') return `개막까지 ${22 - G.t}일`; if (G.phase === 'po') return '플레이오프'; if (G.phase === 'draft') return '지명 대기'; return '오프시즌'; }

// ── 홈 ──
function pageHome() {
  const todo = todoList(), S = G.S, M = G.metrics;
  const nx = nextGameCard();
  const confStand = G.phase === 'reg' || G.phase === 'po' ? standings(conf(me())) : null;
  const myTop = G.teams[me()].slice().sort((a, b) => (b.ss ? b.ss.pts / b.ss.g : 0) - (a.ss ? a.ss.pts / a.ss.g : 0) || b.est - a.est).slice(0, 4);
  const inj = G.S ? G.teams[me()].filter(p => S.inj[p.id]).length : 0;
  return `<div class="grid g3">${typeof briefCard === 'function' ? briefCard() : ''}
  ${typeof timelineCard === 'function' ? timelineCard() : ''}
  ${typeof watchCard === 'function' ? watchCard() : ''}
  <div class="card hl"><h3>이번 시즌 할 일 <span class="r">${phaseName()}</span></h3><ul class="todo">${todo.map(t => `<li class="${t.ok ? 'ok' : ''}"><span class="ck">${t.ok ? '✓' : ''}</span><div><b>${t.t}</b><span class="small muted">${t.s}</span></div>${t.go && !t.ok ? `<button class="btn s" data-a="go" data-v="${t.go}" data-s="${t.sub || ''}">하기</button>` : ''}</li>`).join('')}</ul>
   <div class="small muted mt-10">쉬운 진행 <b>${G.easy ? '켜짐' : '꺼짐'}</b> · 일상 결정은 ${G.easy ? '비서가 맡습니다' : '직접 처리합니다'} <button class="btn s ml-6" data-a="toggleeasy">${G.easy ? '끄기' : '켜기'}</button></div></div>
  ${nx}
  <div class="card"><h3>리그 순위 <span class="r"><button class="btn s" data-a="go" data-v="league">전체</button></span></h3>${confStand ? standTable(confStand.slice(0, 9)) : '<div class="scrow empty">시즌이 시작되면 표시됩니다.</div>'}</div>
  <div class="card"><h3>구단 지표 <span class="r"><button class="btn s" data-a="go" data-v="owner">자세히</button></span></h3><div class="small mb-8">구단주: ${ownerWords(M.owner)}</div>${meter('팬 여론', M.fan)}${meter('언론 논조', M.media)}<div class="small muted mt-8">목표: <b>${G.goal ? G.goal.txt : ''}</b></div></div>
  <div class="card"><h3>구단 뉴스 <span class="r"><button class="btn s" data-a="go" data-v="league" data-s="news">뉴스 허브</button></span></h3><ul class="news">${G.news.slice(-7).reverse().map(n => `<li><span class="d">${n.d.slice(5)}</span><span class="${n.kind}">${esc(n.txt)}</span></li>`).join('') || '<li class="muted">소식이 없습니다.</li>'}</ul></div>
  <div class="card"><h3>우리 팀 선수 <span class="r"><button class="btn s" data-a="go" data-v="roster">선수단</button></span></h3><table>${myTop.map(p => `<tr class="clk" data-a="player" data-v="${p.id}"><td><b>${p.name}</b> <span class="dim small">${posKo(p)}</span></td><td class="r">${ovrShow(p)}</td><td class="r muted">${p.ss && p.ss.g ? (p.ss.pts / p.ss.g).toFixed(1) + '점' : '-'}</td><td>${chip(estLabel(p))}</td></tr>`).join('')}</table></div>
  <div class="card"><h3>예산 <span class="r"><button class="btn s" data-a="go" data-v="finance">재정</button></span></h3>${payBar(payroll(me()))}<div class="kv small"><span>페이롤</span><b>${mon(payroll(me()))}</b><span>캡 여유</span><b class="${payroll(me()) > capNow() ? 'bad' : 'good'}">${(capNow() - payroll(me())) >= 0 ? mon(capNow() - payroll(me())) : '캡 초과 ' + mon(payroll(me()) - capNow())}</b><span>MLE</span><b>${G.mleUsed ? '사용함' : '사용 가능'} (${mon(P.NTMLE * price(G.year))})</b></div></div>
  <div class="card"><h3>선수단 현황</h3><div class="kv"><span>로스터</span><b>${G.teams[me()].length}명</b><span>평균 나이</span><b>${(G.teams[me()].reduce((a, p) => a + p.age, 0) / G.teams[me()].length).toFixed(1)}세</b><span>부상</span><b class="${inj ? 'bad' : ''}">${inj}명</b><span>재계약 대기</span><b>${G.pending.length}명</b><span>팀 전력(추정)</span><b>${ratingEst(me()).toFixed(1)}</b></div></div>
  <div class="card"><h3>최근 경기 <span class="r"><button class="btn s" data-a="go" data-v="league" data-s="sched">일정·결과</button></span></h3>${recentGames()}</div></div>`;
}
const phaseName = () => ({ pre: '프리시즌', reg: '정규시즌', po: '플레이오프', draft: '드래프트', off: '오프시즌' }[G.phase]);
function payBar(pay) { const max = P.AP2 * 1.12 * price(G.year), m = x => (x * price(G.year) / max * 100).toFixed(1); return `<div class="pay"><div class="f" style="width:${Math.min(100, pay / max * 100)}%"></div><div class="m" style="left:${m(P.CAP)}%"><span>캡</span></div><div class="m" style="left:${m(P.TAX)}%"><span>택스</span></div><div class="m" style="left:${m(P.AP2)}%"><span>2차</span></div></div>`; }
function standTable(list) { return `<table>${list.map((t, i) => `<tr class="${t === me() ? 'me' : ''}"><td class="dim">${i + 1}</td><td>${logo(t, 'sm')} ${ABBR[t]}</td><td class="r">${G.S.rec[t][0]}-${G.S.rec[t][1]}</td></tr>`).join('')}</table>`; }
function recentGames() { const L = G.userLog.slice(-5).reverse(); return L.length ? `<table>${L.map(g => { const home = g.h === me(), opp = home ? g.a : g.h, mf = home ? g.ph : g.pa, of = home ? g.pa : g.ph, w = mf > of; return `<tr class="clk" data-a="box" data-v="${g.day}"><td class="${w ? 'good' : 'bad'}"><b>${w ? '승' : '패'}</b></td><td>${home ? 'vs' : '@'} ${ABBR[opp]}</td><td class="r">${mf}:${of}</td></tr>`; }).join('')}</table>` : '<div class="scrow empty">경기 기록이 없습니다.</div>'; }
function nextGameCard() {
  if (G.phase === 'reg') { const S = G.S, g = S.sched[Math.min(81, S.day)].find(x => x.includes(me())), opp = g[0] === me() ? g[1] : g[0], home = g[0] === me();
    return `<div class="card"><h3>다음 경기 <span class="r">${home ? '홈' : '원정'}</span></h3><div class="fx fx-c fx-around my-8">${tcol(me())}<b class="muted">VS</b>${tcol(opp)}</div><div class="small muted tc">${S.day + 1}/82경기 · ${home ? '홈 경기' : '원정 경기'}</div>${typeof rlNext === 'function' ? (z => z ? `<div class="tc mt-6">${rlBadges(z)}</div>${(R => R.length ? `<div class="small tc mt-6">감독 휴식 계획: <b>${R.map(r => esc(findPlayer(r.id).name)).join(', ')}</b> ${btn('체력·휴식', 'go', { s: 1, v: 'roster' })}</div>` : '')(rlUserPlan(S, S.day, rlRecov(S, me(), S.day)))}` : '')(rlNext(1)[0]) : ''}</div>`; }
  if (G.phase === 'pre') return `<div class="card"><h3>개막까지</h3><div class="bignum my-6">${22 - G.t}일</div><div class="small muted">10월 20일 개막 · 82경기 · 플레이오프 4월 14일~</div><div class="small mt-8">${G.goal ? G.goal.txt : ''}</div></div>`;
  if (G.phase === 'po') { const mine = G.po.series.filter(s => [s.w, s.l, s.a, s.b].includes(me())); return `<div class="card"><h3>플레이오프</h3>${piHtml(true)}<div class="small muted">${G.po.mode === 'day' ? `${G.po.ran}/4 라운드 완료 · 플레이오프 ${G.po.day}일째` : `${G.poShown}/4 라운드 진행`}</div>${mine.filter(s => poShownOK(s.round)).map(s => `<div class="clk" data-a="series" data-v="${G.po.series.indexOf(s)}">${G.po.rounds[s.round]}: ${s.live ? `${ABBR[s.a]} ${s.wa}-${s.wb} ${ABBR[s.b]} <span class="small gold">진행 중</span>` : `${ABBR[s.w]} def. ${ABBR[s.l]} ${s.x}-${s.y}`} <span class="muted small">시리즈 ›</span></div>`).join('') || '<div class="scrow empty">진행하면 결과가 공개됩니다.</div>'}${typeof poNextOpp === 'function' && poNextOpp(me()) ? (N => `<div class="small mt-8">다음: ${G.po.rounds[N.r]}${N.gi ? ` ${N.gi}차전 (${[0, 1, 4, 6].includes(N.gi - 1) === (N.live.a === me()) ? '홈' : '원정'})` : ''} vs ${teamName(N.opp)} ${btn('게임 플랜', 'go', { s: 1, v: 'staff', sub: 'tac' })}</div>`)(poNextOpp(me())) : ''}</div>`; }
  if (G.phase === 'draft') return `<div class="card hl"><h3>신인 드래프트</h3><div class="small muted">우리 지명 순번: ${G.draft.seq.map((t, i) => t === me() ? i + 1 : 0).filter(Boolean).join(', ')}번</div><button class="btn g mt-10" data-a="go" data-v="market" data-s="draft">드래프트룸 열기</button></div>`;
  return `<div class="card"><h3>오프시즌</h3><div class="small muted">FA 시장과 재계약을 정리하세요. 9월 말 캠프로 넘어갑니다.</div></div>`;
}
function tcol(t) { const r = G.phase === 'reg' ? G.S.rec[t] : [0, 0]; return `<div class="tc">${logo(t, 'lg')}<div><b>${ABBR[t]}</b></div><div class="small muted">${r[0]}-${r[1]} · 전력 ${ratingEst(t).toFixed(1)}</div></div>`; }
function todoList() {
  const R = G.teams[me()], n = R.length, pay = payroll(me()), tax = P.TAX * price(G.year), L = [], ph = G.phase, crit = critPending().length;
  if (ph === 'pre' || ph === 'off') { L.push({ t: '로스터 14~15명 유지', s: `현재 ${n}명${n > 15 ? ' — 개막 전 방출 필요(미조치 시 자동 방출)' : ''}`, ok: n >= 14 && n <= 15, go: 'roster' });
    L.push({ t: '재계약 대기 선수 처리', s: G.pending.length ? G.pending.map(p => p.name).join(', ') : '대기 없음', ok: !G.pending.length, go: 'market', sub: 'resign' });
    L.push({ t: '페이롤 택스 라인 이하', s: `${mon(pay)} / 택스 ${mon(tax)}`, ok: pay <= tax, go: 'finance' });
    L.push({ t: 'FA 시장 점검', s: `상위 FA ${G.fa.filter(p => p.est >= 74).length}명 (${grL(o2k(74))} 이상) 대기 중`, ok: G.flags.fa, go: 'market', sub: 'fa' });
    L.push({ t: '스카우트 배치 점검', s: uncoveredRegions().length ? '미담당: ' + uncoveredRegions().join(', ') : '모든 지역 담당 배치', ok: !uncoveredRegions().length || G.flags.scoutLook, go: 'scout', sub: 'team' });
    L.push({ t: '결정할 일 처리', s: crit ? `${crit}건` : '없음', ok: !crit, go: 'inbox' }); }
  if (ph === 'reg') { L.push({ t: '결정할 일 처리', s: crit ? `${crit}건 대기` : '없음', ok: !crit, go: 'inbox' }); L.push({ t: '로스터 14명 이상', s: `현재 ${n}명`, ok: n >= 14, go: 'roster' });
    L.push({ t: '트레이드 마감 전 보강', s: G.flags.deadlinePassed ? '마감됨' : `마감까지 ${Math.max(0, DEADLINE_DAY - G.S.day)}경기`, ok: G.flags.deadlinePassed || G.flags.tradeLook, go: 'trade' }); L.push({ t: '부상자 확인', s: `${G.teams[me()].filter(p => G.S.inj[p.id]).length}명 결장 중`, ok: !G.teams[me()].some(p => G.S.inj[p.id] && p.est >= 78), go: 'roster' }); }
  if (ph === 'po') L.push({ t: '플레이오프 진행', s: G.po && G.po.mode === 'day' ? '경기일마다 진행 — 경기 사이에 게임 플랜을 바꿀 수 있습니다.' : '진행 버튼으로 라운드를 넘기세요.', ok: false });
  if (ph === 'draft') L.push({ t: '신인 드래프트 지명', s: '드래프트룸에서 우리 차례에 선수를 지명합니다.', ok: false, go: 'market', sub: 'draft' });
  return L;
}

// ── 소식함 ──
function talkInfo(m) { if (!G.convs) return ''; const c = G.convs.find(x => x.msg === m.id); if (!c) return '';
  return `<div class="talkst"><span class="tag ${c.st === 'closed' ? 'done' : ''}">${c.st === 'closed' ? '대화 종료 — ' + esc(c.summary || '') : c.st === 'tentative' ? '대화 중 · 확정 대기' : '대화 중 · ' + c.round + '번 발언'}</span> <button class="btn" data-a="tview" data-v="${c.id}">${c.st === 'closed' ? '대화 기록 보기' : '대화 이어가기'}</button></div>`; }

// ── 선수단 ──
function pRow(p, extra = '') {
  const ss = p.ss, S = G.S, ij = S && S.inj[p.id];
  return `<tr class="clk" data-a="player" data-v="${p.id}"><td class="nm">${typeof wtStar === 'function' ? wtStar(p) : ''}<b>${p.name}</b>${ij ? ` <span class="bad small">🩹${ij.txt}</span>` : ''}${p.flag.includes('폭발') ? ' <span class="good small">🔥폭발</span>' : ''}${p.flag.includes('거품') ? ' <span class="small warn">거품?</span>' : ''}</td><td class="muted">${posKo(p)}</td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="r muted hm">${p.age <= 24 ? '↗' : p.age >= 32 ? '↘' : '→'}</td><td class="muted small hm">${ARCH_KO[p.arch] || p.arch}</td><td class="r hm">${ss && ss.g ? (ss.pts / ss.g).toFixed(1) : '-'}${typeof formTag === 'function' && G.phase === 'reg' ? formTag(p) : ''}</td><td class="r muted hm">${ss && ss.g ? (ss.reb / ss.g).toFixed(1) : '-'}/${ss && ss.g ? (ss.ast / ss.g).toFixed(1) : '-'}</td><td class="r" data-l="계약">${p.salEst ? '<span class="muted small">예상 </span>' : ''}${mon(p.sal)}×${p.years}</td><td>${chip(estLabel(p))}</td>${extra}</tr>`;
}
function twCard() {
  if (typeof twOf !== 'function' || !G.tw) return ''; const L = twOf(me()).slice().sort((a, b) => b.est - a.est), S = G.S, k = G.phase === 'po' || G.phase === 'draft';
  const MODE = [['auto', '자동(공백 시 콜업)'], ['up', '콜업 고정'], ['down', 'G리그 고정']];
  const row = p => { const ij = S && S.inj[p.id], ss = p.ss, g = p.gl;
    return `<tr><td class="clk" data-a="player" data-v="${p.id}"><b>${p.name}</b>${ij ? ` <span class="bad small">🩹${ij.txt}</span>` : ''}${p.twReady === G.year ? ' <span class="good small">NBA 준비</span>' : ''}${p.twExp ? ' <span class="small warn">계약 만료 — 결정 대기</span>' : ''}</td><td class="muted">${posKo(p)}</td><td class="r">${p.age}</td><td class="r"><b>${ovrShow(p)}</b></td>
    <td class="r ${(p.twG || 0) >= twLimOf(p) - 5 ? 'bad' : ''}">${p.twG || 0}/${twLimOf(p)}</td><td class="r muted">${ss && ss.g ? (ss.pts / ss.g).toFixed(1) + '점' : '-'}</td><td class="small">${glLine(g)}</td>
    <td><select data-a="twmode" data-v="${p.id}" ${k ? 'disabled' : ''}>${MODE.map(([v, l]) => `<option value="${v}" ${p.twMode === v ? 'selected' : ''}>${l}</option>`).join('')}</select></td>
    <td><button class="btn s p" data-a="twconv" data-v="${p.id}" ${k ? 'disabled' : ''}>정식 전환</button> <button class="btn s d" data-a="twrel" data-v="${p.id}" ${k ? 'disabled' : ''}>방출</button></td></tr>`; };
  return `<div class="card mt-12"><h3>투웨이 계약 <span class="r">${L.length}/${TW_MAX} · 정규 로스터·캡 밖 · ${mon(twSal())}</span></h3><div class="oa"><table><tr><th>이름</th><th>포지션</th><th class="r">나이</th><th class="r">OVR</th><th class="r">NBA 출전</th><th class="r">NBA PTS</th><th>G리그 기록</th><th>운용</th><th></th></tr>${L.map(row).join('')}${L.length < TW_MAX ? `<tr><td colspan="9" class="muted">빈 슬롯 ${TW_MAX - L.length}개 — 영입·계약 > FA 시장의 '투웨이 후보'에서 계약할 수 있습니다.</td></tr>` : ''}</table></div>
  <div class="small muted mt-8">NBA 정규시즌 출전은 50경기까지(시즌 중 계약은 남은 기간만큼 줄어듦), 정규 계약 선수가 15명 미만인 날에는 투웨이 전원 합계 90경기까지, 플레이오프 출전 불가.${G.phase === 'reg' && G.teams[me()].length < 15 ? ` 지금 합계 ${twU15(G.S, me())}/${TW_U15}경기.` : ''} '자동'은 부상 등으로 정규 로스터 가용 인원이 13명 미만일 때만 콜업합니다. 콜업돼도 출전시간은 추정 OVR 상위 10명 안에 들 때만 받습니다. 정식 전환은 최저 연봉 2년(시즌 중에는 이번 시즌분이 남은 기간만큼 일할)이며 정규 로스터 자리가 필요합니다. G리그 기록은 게임 내 시뮬 결과(관측값)입니다.</div></div>`;
}
/* 정규 계약 선수 G리그 파견(twoway.js glaToggle): NBA 경력 3시즌 미만만 */
function glaCard() {
  if (typeof glaOk !== 'function') return ''; const S = G.S, L = G.teams[me()].filter(glaOk).sort((a, b) => b.est - a.est); if (!L.length) return '';
  const win = typeof glaWin === 'function' && glaWin(S);
  const row = p => { const on = glaOn(S, p), ij = S && S.inj[p.id], g = p.gl || (p.glLast && p.glLast.y === G.year ? p.glLast : null);
    return `<tr><td class="clk" data-a="player" data-v="${p.id}"><b>${p.name}</b>${on ? ' <span class="pill">G리그 파견 중</span>' : ''}${ij ? ` <span class="bad small">🩹${ij.txt}</span>` : ''}</td><td class="muted">${posKo(p)}</td><td class="r">${p.age}</td><td class="r"><b>${ovrShow(p)}</b></td><td class="r muted">${yosOf(p)}시즌</td><td class="r muted">${p.ss && p.ss.g ? (p.ss.min / p.ss.g).toFixed(1) + '분' : '-'}</td><td class="small">${glLine(g)}</td>
    <td><button class="btn s${on ? ' p' : ''}" data-a="glatog" data-v="${p.id}" ${win || on ? '' : 'disabled'}>${on ? 'NBA 복귀' : 'G리그 파견'}</button></td></tr>`; };
  return `<div class="card mt-12"><h3>G리그 파견 (정규 계약) <span class="r">NBA 경력 3시즌 미만 · 동의 없이 파견·복귀</span></h3><div class="oa"><table><tr><th>이름</th><th>포지션</th><th class="r">나이</th><th class="r">OVR</th><th class="r">경력</th><th class="r">NBA 출전</th><th>G리그 기록</th><th></th></tr>${L.map(row).join('')}</table></div>
  <div class="small muted mt-8">파견 중에도 정규 로스터·연봉은 그대로이고 그날 NBA 경기에는 못 나섭니다. 횟수 제한은 없고 언제든 불러올릴 수 있습니다. G리그 정규시즌(11월 중순~3월 말)에만 보낼 수 있고, 부상자가 생겨 뛸 선수가 모자라면 자동으로 복귀합니다. 25세 이하는 G리그에서 뛴 만큼 다음 오프시즌 성장에 조금 도움이 됩니다. 실제로는 시즌마다 약 100~115명이 평균 다섯 번쯤 오갑니다.</div></div>`;
}
function twFaCard() {
  if (typeof twEligible !== 'function' || !G.tw) return ''; const L = G.fa.filter(p => twEligible(p) && !(G.phase === 'off' && typeof slNow === 'function' && slNow() && isUdfa(p))).sort((a, b) => b.est - a.est).slice(0, 15), n = twOf(me()).length;
  const late = G.phase === 'reg' && G.S && G.S.day >= TW_SIGN_LAST;
  return `<div class="card mt-12"><h3>투웨이 후보 <span class="r">NBA 경력 3년 이하·26세 이하 · 슬롯 ${n}/${TW_MAX}</span></h3>${L.length ? `<div class="oa"><table><tr><th>이름</th><th>포지션</th><th class="r">나이</th><th class="r">OVR</th><th class="r">경력</th><th>아키타입</th><th></th></tr>${L.map(p => `<tr><td class="clk" data-a="player" data-v="${p.id}"><b>${p.name}</b></td><td class="muted">${posKo(p)}</td><td class="r">${p.age}</td><td class="r"><b>${ovrShow(p)}</b></td><td class="r muted">${yosOf(p)}년</td><td class="muted small">${ARCH_KO[p.arch] || p.arch}</td><td><button class="btn s" data-a="twsign" data-v="${p.id}" ${n >= TW_MAX || late ? 'disabled' : ''}>투웨이 계약</button></td></tr>`).join('')}</table></div>` : '<div class="scrow empty">자격을 갖춘 FA가 없습니다.</div>'}
  <div class="small muted mt-8">투웨이 연봉 ${mon(twSal())}(캡 미산입), 1년. ${late ? '3월 초가 지나 이번 시즌 투웨이 계약은 마감됐습니다.' : '3월 초까지 계약할 수 있습니다.'}</div></div>`;
}
function twInfo(p) {
  if (!p.tw && !p.glLast) return ''; const g = p.gl, ss = p.ss;
  return panel(p.tw ? '투웨이 계약' : '투웨이 이력', `<div class="kv">${p.tw ? `<span>계약</span><b>투웨이 ${mon(twSal())} (캡 미산입) · 잔여 ${Math.max(0, p.twYears || 0)}년</b><span>NBA 출전</span><b>${p.twG || 0}/${twLimOf(p)}경기${ss && ss.g ? ` · 평균 ${(ss.pts / ss.g).toFixed(1)}점 ${(ss.min / ss.g).toFixed(1)}분` : ''}</b><span>이번 시즌 G리그</span><b>${glLine(g)}</b>` : ''}${p.glLast ? `<span>${seasonLabel(p.glLast.y)} G리그</span><b>${glLine(p.glLast)}</b>` : ''}</div><div class="small dim mt-6">G리그 기록은 게임 내 시뮬 결과입니다.</div>`);
}
/* 해외 스태시 권리 카드: 보유 권리(공개 정보: 지명 순번·연도·만료)와 관측 기록(득점·역할 라벨), 합류 계약 */
/* 제한 FA(RFA, rookie.js): AI 구단이 붙잡은 루키 출신 선수에게 오퍼시트 */
function rfaHtml() {
  const L = typeof rfaPoolAI === 'function' ? rfaPoolAI() : [];
  return `<div class="card"><h3>제한 FA <span class="r">${L.length}명 · 오프시즌·프리시즌 · 로스터 ${G.teams[me()].length}/15 · 캡 여유 ${mon(capNow() - payroll(me()))}</span></h3>${L.length ? `<table class="mrows">${L.map(p => `<tr><td class="nm clk" data-a="player" data-v="${p.id}"><b>${p.name}</b> <span class="small dim">${posKo(p)} · ${ABBR[p.team]}${p.rkExp && p.rkExp.pick ? ' · ' + p.rkExp.pick + '순위 출신' : ''}</span></td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="r" data-l="요구">${mon(p.sal)}×${p.years}</td><td>${chip(estLabel(p))}</td><td>${p.rfaTry === G.year ? '<span class="small dim">오퍼시트 제출함</span>' : btn('오퍼시트', 'rfa', { s: 1, p: 1, v: p.id })}</td></tr>`).join('')}</table>` : '<div class="scrow empty">지금 오퍼시트를 낼 수 있는 제한 FA가 없습니다(오프시즌에 루키 계약이 끝나 원 소속이 붙잡은 선수).</div>'}
  <div class="small muted mt-8">오퍼시트는 캡 공간 또는 NT-MLE 범위에서 낼 수 있고, 선수 요구 연봉 이상이어야 합니다. 원 소속이 오퍼시트 조건 그대로 매칭하면 선수는 잔류하고, 매칭하지 않으면 우리 선수가 됩니다. 매칭 여부는 구단 사정(페이롤 한도·금액)에 따라 정해지며 알 수 없습니다. 48시간 매칭 기간은 즉시 결정으로 단순화했고, 독소 조항은 없습니다.</div></div>`;
}
function rfaModal(pid) {
  const p = findPlayer(+pid); if (!p || !rfaPoolAI().includes(p)) return `<div class="modal"><h2>오퍼시트</h2><div class="small muted">지금은 낼 수 없습니다.</div><div class="row"><button class="btn" data-a="close">닫기</button></div></div>`;
  const d = UI.modal.ext || (UI.modal.ext = { sal: Math.round(p.sal * 10) / 10, yrs: Math.max(2, Math.min(4, p.years)) });
  return `<div class="modal"><div class="k">제한 FA 오퍼시트 (${ABBR[p.team]} 매칭권)</div><h2>${p.name}</h2><div class="small muted">${p.age}세 · 추정 OVR ${ovrShow(p)} · 요구 ≈ ${mon(p.sal)} × ${p.years}년 · 원 소속 ${teamName(p.team)}</div>
  <div class="fx fx-c fx-wrap g16 my-14"><label>연봉 ($M) <input type="number" step="0.1" min="1" max="${Math.round(maxFor(p) * 10) / 10}" value="${d.sal}" data-in="sal"></label><label>기간 <select data-in="yrs">${[1, 2, 3, 4].map(y => `<option ${y === d.yrs ? 'selected' : ''}>${y}</option>`).join('')}</select>년</label></div>
  <div class="small">${UI.modal.msg || ''}</div><div class="row"><button class="btn" data-a="close">나중에</button><button class="btn p" data-a="rfago" data-v="${p.id}">오퍼시트 제출</button></div></div>`;
}
/* FA 조건 협상(wait.js negOffer): 연봉·기간·마지막 해 옵션·트레이드 거부권 — 선수 요구와 비교해 수락/역제안/거절 */
function negModal(M) {
  const kind = M.k, p = (kind === 'fa' ? G.fa : G.pending).find(q => q.id === +M.v); if (!p) return `<div class="modal"><h2>계약 협상</h2><div class="small muted">지금은 협상할 수 없습니다.</div><div class="row"><button class="btn" data-a="close">닫기</button></div></div>`;
  const a = negAsk(p, kind), R = negRange(p, kind), d = UI.modal.ext || (UI.modal.ext = { sal: Math.round(a.sal * 10) / 10, yrs: clampN(a.yrs, R.ymin, R.ymax), opt: a.opt || '', ntc: '0', kk: '0', ib: '' });
  const T = negTerms(d.sal, d.yrs, d.opt, d.ntc, d.kk, d.ib), dry = kind === 'fa' ? signFA(p.id, true, T) : resign(p.id, true, T), lg = negLegal(p, kind, T), nt = negNtcOk(p, kind);
  const sel = (k, L) => `<select data-in="${k}">${L.map(([v, l]) => `<option value="${v}" ${String(v) === String(d[k]) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  return `<div class="modal"><div class="k">${kind === 'fa' ? 'FA 영입' : '재계약'} 조건 협상${kind === 'resign' ? ` · ${BIRD_KO[birdType(p)]}` : ''}</div><h2>${p.name}</h2><div class="small muted">${p.age}세 · 추정 OVR ${ovrShow(p)} · 경력 ${yosAt(p)}년 · 요구 ≈ ${mon(a.sal)} × ${a.yrs}년${a.opt === 'PO' ? ' (마지막 해 선수 옵션)' : ''} · 맥스 ${mon(R.max)}</div>${typeof negTopSay === 'function' ? `<div class="small mt-4">${esc(negTopSay(p))}</div>` : ''}
  <div class="fx fx-c fx-wrap g16 my-14"><label>첫해 연봉 ($M) <input type="number" step="0.1" min="${Math.round(R.min * 10) / 10}" max="${Math.round(R.max * 10) / 10}" value="${d.sal}" data-in="sal"></label><label>기간 ${sel('yrs', [...Array(R.ymax - R.ymin + 1).keys()].map(i => [R.ymin + i, `${R.ymin + i}년`]))}</label><label>마지막 해 옵션 ${sel('opt', [['', '없음'], ['PO', '선수 옵션'], ['TO', '팀 옵션']])}</label>${nt ? `<label>트레이드 거부권 ${sel('ntc', [['0', '없음'], ['1', '넣기']])}</label>` : ''}<label>트레이드 키커 ${sel('kk', [['0', '없음'], ['5', '5%'], ['10', '10%'], ['15', '15%']])}</label>${typeof INC_OPTS !== 'undefined' ? `<label>수상 보너스 ${sel('ib', INC_OPTS)}</label>` : ''}</div>${T.ib ? `<div class="small">수상 보너스: 달성한 시즌에 첫해 연봉의 ${T.ib.pct}%(${fmt(T.sal * T.ib.pct / 100)})를 지급합니다. ${incGot(p, T.ib.k, G.year - 1) ? '<span class="gold">직전 시즌에 이미 달성해 \'가능성 높음\'으로 캡에 들어갑니다.</span>' : '직전 시즌에 달성하지 않아 \'가능성 낮음\' — 캡에는 들어가지 않습니다.'}</div>` : ''}
  <div class="small">${!lg.ok ? `<span class="bad">${lg.msg}</span>` : dry.ok ? `영입 방식: ${dry.how || (kind === 'resign' ? '버드 권리·캡' : '-')}` : `<span class="bad">${dry.msg}</span>`}</div>
  <div class="small muted mt-8">연봉은 해마다 5% 오릅니다. 선수는 요구보다 짧은 기간(특히 30세 이상), 팀 옵션을 싫어하고 선수 옵션·거부권·트레이드 키커(트레이드되면 남은 연봉의 최대 15%를 보내는 팀이 지급)를 반깁니다. 요구에 못 미치면 역제안이나 거절이 오고, 크게 낮으면 기분과 대리인 신뢰가 떨어집니다. 거부권은 리그 8년·우리 팀 4년 이상 선수와의 Full Bird 재계약에만 넣을 수 있습니다.</div>
  <div class="small mt-8">${UI.modal.msg || ''}</div><div class="row"><button class="btn" data-a="close">나중에</button>${UI.modal.ct ? `<button class="btn" data-a="negct">역제안 수락 (${mon(UI.modal.ct.sal)} × ${UI.modal.ct.yrs}년)</button>` : ''}<button class="btn p" data-a="neggo">${waitOn() ? '제안 보내기' : '제안'}</button></div></div>`;
}
/* 사인 앤 트레이드(wait.js sntRun) — dir 'in': 다른 팀이 권리를 쥔 FA를 데려온다 · 'out': 우리 재계약 대기 선수를 사인해 보낸다 */
function sntModal(M) {
  const pool = M.dir === 'in' ? G.fa : G.pending, p = pool.find(q => q.id === +M.v); if (!p || !sntOpen()) return `<div class="modal"><h2>사인 앤 트레이드</h2><div class="small muted">지금은 할 수 없습니다.</div><div class="row"><button class="btn" data-a="close">닫기</button></div></div>`;
  const a = negAsk(p, M.dir === 'out' ? 'resign' : 'fa'), d = UI.modal.ext || (UI.modal.ext = { sal: Math.round(a.sal * 10) / 10, yrs: 4, opt: '', tm: M.dir === 'in' ? sntFrom(p) : '', give: [], get: [] });
  const aT = d.tm === '' || d.tm == null ? null : +d.tm, T = negTerms(d.sal, d.yrs, d.opt, 0), chk = aT != null ? sntRun(M.dir, p.id, T, aT, d.give, d.get, [], [], true) : { msg: '상대 구단을 고르세요.' };
  const sel = (k, L) => `<select data-in="${k}">${L.map(([v, l]) => `<option value="${v}" ${String(v) === String(d[k]) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  const tog = (L, on, act) => L.length ? L.map(q => `<button class="btn s ${on.includes(q.id) ? 'p' : ''}" data-a="${act}" data-v="${q.id}">${q.name} ${mon(q.sal)}</button>`).join(' ') : '<span class="dim">없음</span>';
  const ours = G.teams[me()].filter(q => q.id !== p.id && !q.td && !q.tw).sort((x, y) => y.sal - x.sal), theirs = aT != null ? G.teams[aT].filter(q => q.id !== p.id && !q.td && !q.tw).sort((x, y) => y.sal - x.sal) : [];
  const teams = Object.keys(G.teams).map(Number).filter(t => t !== me()).map(t => [t, `${ABBR[t]} (페이롤 ${mon(payroll(t))})`]);
  return `<div class="modal"><div class="k">사인 앤 트레이드 · ${M.dir === 'in' ? `${ABBR[sntFrom(p)]} 권리` : '우리 권리'}</div><h2>${p.name}</h2><div class="small muted">${p.age}세 · 추정 OVR ${ovrShow(p)} · 요구 ≈ ${mon(a.sal)} × ${a.yrs}년 · 맥스 ${mon(maxFor(p))}</div>
  <div class="fx fx-c fx-wrap g16 my-14"><label>첫해 연봉 ($M) <input type="number" step="0.1" value="${d.sal}" data-in="sal"></label><label>기간 ${sel('yrs', [[3, '3년'], [4, '4년']])}</label><label>마지막 해 옵션 ${sel('opt', [['', '없음'], ['PO', '선수 옵션'], ['TO', '팀 옵션']])}</label>${M.dir === 'out' ? `<label>보낼 구단 ${sel('tm', [['', '고르기']].concat(teams))}</label>` : ''}</div>
  <div class="small">우리가 더 보낼 선수: ${tog(ours, d.give, 'sntg')}</div>${aT != null ? `<div class="small mt-8">${ABBR[aT]}에서 더 받을 선수: ${tog(theirs, d.get, 'sntq')}</div>` : ''}
  <div class="small mt-8">${chk.ok ? '<span class="good">조건이 맞습니다 — 제안하면 바로 체결됩니다.</span>' : `<span class="${chk.ev === 'counter' || chk.ai === false ? 'hot' : 'bad'}">${chk.msg}</span>`}</div>
  <div class="small muted mt-8">규정: 오프시즌·프리시즌 · 지난 시즌을 보내는 팀에서 마친 선수 · 옵션 해를 빼고 3년 이상, 최대 4년 · 거부권 불가 · 받는 팀은 거래 뒤 1차 에이프런 아래, 그 시즌 1차 에이프런 하드캡 · 급여 매칭은 새 계약 연봉 기준.</div>
  <div class="small mt-8">${UI.modal.msg || ''}</div><div class="row"><button class="btn" data-a="close">나중에</button>${chk.ct ? `<button class="btn" data-a="sntct">역제안 조건으로 (${mon(chk.ct.sal)})</button>` : ''}<button class="btn p" data-a="sntgo" ${chk.ok ? '' : 'disabled'}>제안</button></div></div>`;
}
/* 슈퍼맥스(지명선수 연장, cba.js): 자격은 게임 내 수상·선정 기록 기준 */
function smaxCard() {
  if (typeof smaxElig !== 'function' || G.user == null) return ''; const L = G.teams[me()].filter(p => smaxElig(p) || p.smax != null); if (!L.length) return ''; const open = ['off', 'pre'].includes(G.phase);
  return `<div class="card mt-12"><h3>슈퍼맥스 <span class="r">캡의 35% × 최대 5년 · 오프시즌~프리시즌</span></h3><table class="mrows">${L.map(p => { const e = smaxElig(p);
    return `<tr><td class="nm clk" data-a="player" data-v="${p.id}"><b>${p.name}</b></td><td class="r" data-l="나이">${p.age}</td><td class="small" data-l="근거">${e ? smaxWhy(e) : honText(p)}</td><td class="small" data-l="상태">${p.smax != null ? `<span class="gold">슈퍼맥스 계약(${seasonLabel(p.smax)} 합의)</span> — 트레이드에 본인 동의 필요` : p.smaxTry === G.year ? '<span class="dim">이번 오프시즌 결정 끝</span>' : `${fmt(e.sal)} × ${btn('5년', 'smaxo', { s: 1, p: 1, v: p.id, k: 5, dis: !open })} ${btn('4년', 'smaxo', { s: 1, v: p.id, k: 4, dis: !open })}`}</td></tr>`; }).join('')}</table>
  <div class="small muted mt-8">자격: 7~9시즌 경력, 수상 기준(직전 시즌 올-NBA 또는 DPOY, 최근 3시즌 올-NBA·DPOY 2회, 최근 3시즌 MVP 1회 중 하나, 65경기 출전 시즌만 인정), 이 팀과 FA 계약으로 온 선수가 아님(룰_CBA재정 지명선수 연장). 수락 여부는 선수 의사에 달려 있고, 거절하거나 제시하지 않으면 관계가 나빠집니다. 연봉은 평탄화(8% 인상 미반영).</div></div>`;
}
/* 루키 맥스 연장(DRPE, rookie.js): 3시즌을 마친 1라운드 지명자 — 이력은 게임 내 시즌 기록 기준 */
function drpeCard() {
  if (typeof drpeList !== 'function') return ''; const L = drpeList(); if (!L.length) return '';
  return `<div class="card mt-12"><h3>루키 연장 대상 <span class="r">${L.length}명 · 오프시즌~프리시즌 협상</span></h3><table class="mrows">${L.map(p => { const i = drpeInfo(p), o = drpeAsk(p);
    return `<tr><td class="nm clk" data-a="player" data-v="${p.id}"><b>${p.name}</b> <span class="small dim">${posKo(p)} · ${p.pick}순위</span></td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="small" data-l="이력">${honText(p) || '<span class="dim">수상·선정 이력 없음</span>'}</td><td class="small" data-l="연장">${i.des ? '<span class="hot">지정 루키 연장</span>' : '일반 연장'} · 상한 ${mon(i.max)}(캡 ${Math.round(i.pct * 100)}%) · 최대 ${i.maxYrs}년</td><td>${btn('연장 협상', 'drpe', { s: 1, p: 1, v: p.id })}</td></tr>`; }).join('')}</table>
  <div class="small muted mt-8">루키 계약 마지막 해(4년차)에 들어가기 전 연장을 맺습니다(룰_CBA재정 §79). 지정 자격: 슈퍼맥스와 같은 수상 기준을 채우면 캡의 30%, 아니면 25%(룰_CBA재정 §79-B, 게임 내 시즌 기록 기준, 실제 과거 수상 이력은 데이터가 없어 반영하지 않음). 합의하면 현 계약이 끝난 뒤부터 적용됩니다.</div></div>`;
}
function drpeModal(pid) {
  const p = findPlayer(+pid), i = drpeInfo(p); if (!p || !i) return `<div class="modal"><h2>루키 연장</h2><div class="small muted">지금은 연장 대상이 아닙니다.</div><div class="row"><button class="btn" data-a="close">닫기</button></div></div>`;
  const o = drpeAsk(p), d = UI.modal.ext || (UI.modal.ext = { sal: Math.round(Math.min(i.max, o.sal) * 10) / 10, yrs: Math.min(i.maxYrs, o.yrs) });
  return `<div class="modal"><div class="k">${i.des ? '지정 루키 연장' : '루키 연장'} (현 계약 종료 후 적용)</div><h2>${p.name}</h2><div class="small muted">${p.age}세 · 추정 OVR ${ovrShow(p)} · ${honText(p) || '수상·선정 이력 없음'} · 에이전트 요구 ≈ ${mon(o.sal * 1.02)} × ${o.yrs}년 (기분 ${p.mood >= 70 ? '좋음' : p.mood >= 45 ? '보통' : '불만'})<br>연봉 상한 ${mon(i.max)} (캡의 ${Math.round(i.pct * 100)}%) · 최대 ${i.maxYrs}년</div>
  <div class="fx fx-c fx-wrap g16 my-14"><label>연봉 ($M) <input type="number" step="0.1" min="1" max="${Math.round(i.max * 10) / 10}" value="${d.sal}" data-in="sal"></label><label>기간 <select data-in="yrs">${[1, 2, 3, 4, 5].filter(y => y <= i.maxYrs).map(y => `<option ${y === d.yrs ? 'selected' : ''}>${y}</option>`).join('')}</select>년</label></div>
  <div class="small">${UI.modal.msg || ''}</div><div class="row"><button class="btn" data-a="close">나중에</button><button class="btn p" data-a="drpego" data-v="${p.id}">이 조건으로 제안</button></div></div>`;
}
/* 2라운드 지명자 비보장 계약: 서머리그 관측 등급을 보고 개막 전 보장 전환/방출 */
function ng2Card() {
  if (typeof ng2Of !== 'function') return ''; const L = ng2Of(me()); if (!L.length) return ''; const on = ['off', 'pre'].includes(G.phase), GK = typeof SL_GRADE_KO !== 'undefined' ? SL_GRADE_KO : {};
  return `<div class="card mt-12"><h3>2라운드 비보장 계약 <span class="r">${L.length}명 · 개막 전 방출 시 데드캡 없음</span></h3><table class="mrows">${L.map(p => { const g = ng2Grade(p), a = typeof slNow === 'function' && slNow() && slNow().box && slNow().box[p.id];
    return `<tr><td class="nm clk" data-a="player" data-v="${p.id}"><b>${p.name}</b> <span class="small dim">${posKo(p)} · ${p.pick}순위</span>${p.campFight ? ' <span class="small warn">보장 요구 거부 · 캠프 경쟁</span>' : ''}</td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="r" data-l="계약">${p.salEst ? '<span class="muted small">예상 </span>' : ''}${mon(p.sal)}×${p.years}</td><td class="small" data-l="서머리그">${g ? `${GK[g]} (${slLine(a)})` : '<span class="dim">기록 없음</span>'}</td><td>${btn('보장 전환', 'ng2g', { s: 1, p: 1, v: p.id })} ${p.pick > 30 && !p.dr2Ask ? btn('투웨이 제안', 'dr2o', { s: 1, v: p.id }) : p.dr2Ask && p.dr2Ask.st === 'open' ? '<span class="small dim">투웨이 답 대기</span>' : ''} ${btn('방출', 'ng2c', { s: 1, v: p.id })}</td></tr>`; }).join('')}</table>
  <div class="small muted mt-8">2라운드 지명자는 2~4년 비보장 계약입니다(룰_드래프트 프로세스 4). 정규시즌 개막과 함께 보장으로 전환되므로, 서머리그 기록(관측값)과 캠프 평가를 보고 그 전에 정리하세요. 보장 전환은 기분이 오르지만 이후 방출 시 잔여 연봉이 데드캡이 됩니다.${on ? '' : ' (오프시즌·프리시즌에만 가능)'}</div></div>`;
}
function stashCard() {
  const L = stashOfTeam(me()); if (!L.length) return '';
  return `<div class="card mt-12"><h3>해외 스태시 권리 <span class="r">${L.length}명 · 로스터·페이롤 미포함</span></h3><table class="mrows">${L.map(p => { const s = p.stash, r = s.rec[s.rec.length - 1];
    return `<tr class="clk" data-a="player" data-v="${p.id}"><td class="nm"><b>${p.name}</b> <span class="small dim">${posKo(p)} · ${regOf(p)}</span>${s.ready ? ' <span class="small hot">NBA 데뷔 선언</span>' : ''}</td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="muted small" data-l="${p.draftYear} ${p.pick}순위">권리 ${s.exp}년까지(${stashLeft(p)}년 남음)</td><td class="small">${r ? (r.inj ? '<span class="bad">부상 결장</span>' : `${r.ppg}점 · ${r.role}${r.dom ? ' · 지배적' : ''}`) : '<span class="dim">첫 시즌 기록 전</span>'}${typeof olStashTxt === 'function' ? olStashTxt(p) : ''}${s.dom ? ` <span class="dim">(지배적 ${s.dom}연속)</span>` : ''}${(s.tr || []).length ? ` <span class="dim">· ${ABBR[s.tr[s.tr.length - 1].from]}에서 트레이드로 획득</span>` : ''}</td><td class="small" data-l="해외 계약">${typeof osLeft === 'function' ? (osLeft(p) ? `${seasonOf(osOC(p).end - 1)}까지 <span class="dim">(바이아웃 필요)</span>` : '<span class="good">만료 — 바이아웃 없음</span>') : ''}${s.osNo === G.year ? ' <span class="bad">구단 협상 종료(올해)</span>' : s.osPl === G.year ? ' <span class="bad">선수 잔류 결정(올해)</span>' : ''}</td><td>${typeof osOpen === 'function' ? btn('합류 협상', 'osopen', { s: 1, p: 1, v: p.id }) : btn('NBA 합류', 'stsign', { s: 1, p: 1, v: p.id })}</td></tr>`; }).join('')}</table>
  <div class="small muted mt-8">해외 리그 기록은 게임 내 시뮬 관측값입니다. 권리 기간(지명 후 ${STASH_YEARS}년)이 끝나면 권리가 소멸하고 선수는 다음 드래프트에 재진입합니다. 합류하면 지명 순번 기준 루키 계약(1라운드 4년·2라운드 2년)을 맺고 로스터 자리를 씁니다. 권리는 트레이드 화면에서 다른 구단과 거래할 수 있습니다(급여 0·로스터 미포함). 데려오려면 해외 소속 구단과 바이아웃을, 선수 본인과 합류 의사를 협상해야 합니다. 구단은 바이아웃 중 EIPPA 한도(2025-26 $875K, 매년 $25K 상승 — 검색 결과 기준·원문 미열람, 이후 시즌은 추정)까지 캡 밖에서 부담하고 넘는 금액은 선수가 냅니다. 해외 계약 기간·바이아웃 금액은 게임 내 추정 모델입니다.</div></div>`;
}
/* 선수단 화면 탭(2026-12-19): 선수 명단 / 계약·구성(선수단 한눈에 — overview.js glanceCard). 탭 상태는 UI.tab(게임 저장 밖) */
function pageRoster() {
  const t = tab('roster', 'list'), tabs = [['list', '선수 명단'], ['glance', '계약·구성']], R = G.teams[me()].slice().sort((a, b) => b.est - a.est);
  const sub = `<div class="sub">${tabs.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="tab" data-v="roster" data-s="${k}">${l}</button>`).join('')}<span class="info">${R.length}명 · 페이롤 ${mon(payroll(me()))}</span></div>`;
  if (t === 'glance') return sub + (typeof glanceCard === 'function' ? glanceCard() : '');
  return `${sub}${typeof campCard === 'function' ? campCard() : ''}${typeof chemCard === 'function' && G.phase !== 'off' ? chemCard() : ''}${typeof rlCard === 'function' ? rlCard() : ''}<div class="card"><h3>${teamName(me())} 로스터 <span class="r">${R.length}명 · 페이롤 ${mon(payroll(me()))}</span></h3>${ptable('roster', R, p => `<td>${btn('방출', 'waivem', { s: 1, d: 1, v: p.id })}</td>`)}
  <div class="small muted mt-10">OVR은 스카우트 <b>추정치</b>입니다. 실제 능력은 ±1~3 오차가 있고, 어린 선수일수록 잠재력의 불확실성이 큽니다. 라벨(혜자/악성/독약)은 추정 OVR 기준 시장가치 대비 연봉입니다.</div></div>
  ${drpeCard()}${smaxCard()}${ng2Card()}${stashCard()}${glaCard()}${twCard()}
  ${e10Card()}
  ${G.pending.length ? `<div class="card mt-12"><h3>재계약 대기 <span class="r"><button class="btn s" data-a="go" data-v="market" data-s="resign">재계약 화면</button></span></h3>${G.pending.map(p => p.name + ' (' + ovrShow(p) + ')').join(', ')}</div>` : ''}`;
}

// ── 경기 운영 ──
function pageOps() {
  const R = G.teams[me()].slice().sort((a, b) => b.est - a.est), S = G.S;
  const up = S ? S.sched.slice(S.day, S.day + 7).map((d, i) => { const g = d.find(x => x.includes(me())); return `<tr><td class="dim">${S.day + i + 1}</td><td>${g[0] === me() ? '홈' : '원정'}</td><td>${logo(g[0] === me() ? g[1] : g[0], 'sm')} ${teamName(g[0] === me() ? g[1] : g[0])}</td><td class="r muted">${S.rec[g[0] === me() ? g[1] : g[0]].join('-')} · ${ratingEst(g[0] === me() ? g[1] : g[0]).toFixed(1)}</td></tr>`; }).join('') : '';
  return `<div class="grid g2"><div class="card"><h3>로테이션 · 역할 <span class="r">감독이 추정 OVR 순으로 분 배분</span></h3><table><tr><th>#</th><th>이름</th><th class="r">분</th><th class="r">USG</th><th class="r">예상 득점</th><th>역할</th></tr>${R.slice(0, 10).map((p, i) => { const tc = p.usgVis; return `<tr class="clk" data-a="player" data-v="${p.id}"><td class="dim">${i < 5 ? '주전' : '벤치'}</td><td>${p.name}</td><td class="r">${p.mpg}</td><td class="r">${(p.usg * 100).toFixed(0)}%</td><td class="r">${p.ppg ? p.ppg.toFixed(1) : '-'}</td><td class="small muted">${p.usg > tc + .015 ? '<span class="bad">공개 상한 초과(효율↓ 우려)</span>' : p.usg > tc - .01 ? '공개 상한 근접' : p.mpg <= 10 ? '후보' : '여유'}</td></tr>`; }).join('')}</table>
  <div class="small muted mt-8">스타가 떠나거나 사용률이 비면 남은 선수들에게 재분배됩니다. 새 역할이 상한 안이면 <b class="good">폭발</b>, 넘으면 <b class="warn">거품</b>(볼륨↑ 효율↓)이 됩니다.</div></div>
  <div class="card"><h3>이번 주 일정</h3>${S && G.phase === 'reg' ? `<table>${up}</table>` : '<div class="scrow empty">정규시즌에 표시됩니다.</div>'}<h3 class="mt-16">팀 정보</h3><div class="kv"><span>팀 전력(추정)</span><b>${ratingEst(me()).toFixed(1)}</b><span>리그 전력 순위</span><b>${[...Array(30).keys()].sort((a, b) => ratingEst(b) - ratingEst(a)).indexOf(me()) + 1}위</b><span>감독 교체 여부</span><b>${G.coachNew.includes(me()) ? '신임 감독(역할 재평가)' : '유임'}</b></div></div></div>`;
}

// ── 트레이드 ──
function pkTable(t, side) { const arr = UI[side], L = picksOf(t); return `<details ${arr.length ? 'open' : ''} class="mt-10"><summary class="small"><b>지명권 ${L.length}장</b> ${arr.length ? `· 선택 ${arr.length}` : ''}</summary><table>${L.map(k => { const on = arr.includes(k.id); return `<tr class="clk ${on ? 'sel' : ''}" data-a="tsel" data-v="${k.id}" data-k="${side}"><td>${on ? '☑' : '☐'}</td><td>${pickName(k, true)}</td><td class="small dim">${k.own !== k.orig ? '' : '자체'}</td></tr>${on && side === 'gp' ? protRow(k, UI.pr = UI.pr || {}, 'tprot') : ''}`; }).join('')}</table></details>`; }
const protOk = k => k && k.rd === 1 && !k.cur && k.orig === me() && k.own === me() && !k.prot;
function protRow(k, map, a) {   /* 보낼 자체 1라운드 픽: 보호 조건 고르기(trade_talk.js protErr) */
  if (!protOk(k)) return ''; const pr = map[k.id];
  return `<tr><td></td><td colspan="2" class="small">보호 <select data-a="${a}" data-v="${k.id}"><option value="">없음</option>${PROT_N.map(n => `<option value="${n}" ${pr && +pr.n === n ? 'selected' : ''}>Top-${n}</option>`).join('')}</select>${pr ? ` 걸리면 <select data-a="${a}fb" data-v="${k.id}">${Object.entries(PROT_FB).map(([v, l]) => `<option value="${v}" ${pr.fb === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}</td></tr>`; }
/* 해외 스태시 드래프트 권리(거래 가능, 급여 0·로스터 미포함): 공개 정보(원 지명·만료·최근 해외 관측 기록)만 */
function rtTable(t, side) { if (typeof stashOfTeam !== 'function') return ''; const L = stashOfTeam(t), arr = side === 'g' ? UI.give : UI.get; if (!L.length) return ''; const n = L.filter(p => arr.includes(p.id)).length;
  return `<details ${n ? 'open' : ''} class="mt-10"><summary class="small"><b>해외 스태시 권리 ${L.length}명</b> ${n ? `· 선택 ${n}` : ''} <span class="dim">급여 0 · 로스터 미포함</span></summary><table class="mrows">${L.map(p => { const on = arr.includes(p.id), s = p.stash, r = s && s.rec[s.rec.length - 1];
    return `<tr class="clk ${on ? 'sel' : ''}" data-a="tsel" data-v="${p.id}" data-k="${side}"><td>${on ? '☑' : '☐'}</td><td class="nm">${p.name} <span class="small dim">${posKo(p)} · ${p.age}세</span>${s && s.ready ? ' <span class="small hot">데뷔 선언</span>' : ''}</td><td class="small muted" data-l="지명">${p.draftYear} ${p.pick}순위 · 권리 ${s ? s.exp : '-'}년까지</td><td class="small" data-l="해외">${r ? (r.inj ? '<span class="bad">부상 결장</span>' : `${r.ppg}점 · ${r.role}`) : '<span class="dim">기록 전</span>'}</td></tr>`; }).join('')}</table></details>`; }
function pageTrade() {   /* 스왑 권리 카드는 지명권 표 바로 아래, 규정 확인·협상 버튼 위에(고른 뒤 바로 버튼을 누르도록) */
  const h = pageTrade0(), sw = typeof swCard === 'function' && G.picks ? swCard(UI.tradeTeam, UI.sw || []) : '', mk = '<div class="card mt-12 fx fx-c g14 fx-wrap">', i = h.indexOf(mk);
  return i >= 0 ? h.slice(0, i) + sw + h.slice(i) : h + sw; }
function pageTrade0() {
  G.flags.tradeLook = true; if (UI.tradeTeam == null || UI.tradeTeam === me()) UI.tradeTeam = (me() + 1) % 30; const aT = UI.tradeTeam; if (UI.swT !== aT) { UI.sw = []; UI.swT = aT; }
  const mine = G.teams[me()].slice().sort((a, b) => b.est - a.est), their = G.teams[aT].slice().sort((a, b) => b.est - a.est);
  ensurePicks(); UI.gp = UI.gp.filter(id => pickById(id)); UI.tp = UI.tp.filter(id => pickById(id)); UI.cs = UI.cs || [0, 0]; const chk = (UI.give.length || UI.get.length || UI.gp.length || UI.tp.length || UI.cs[0] > 0 || UI.cs[1] > 0) ? legalD({ give: UI.give, get: UI.get, gp: UI.gp, tp: UI.tp, cs: UI.cs, pr: UI.pr || {}, sw: UI.sw || [] }, aT) : null; ensureTalk(); const oc = G.convs.filter(c => c.topic === 'trade' && c.st !== 'closed'), cur = oc.find(c => c.team === aT); const gv = UI.give.map(findPlayer), gt = UI.get.map(findPlayer);
  const row = (p, side) => { const on = (side === 'g' ? UI.give : UI.get).includes(p.id); return `<tr class="clk ${on ? 'sel' : ''}" data-a="tsel" data-v="${p.id}" data-k="${side}"><td>${on ? '☑' : '☐'}</td><td class="nm">${p.name}${freshRight(p) ? ' <span class="small hot">지명 권리</span>' : ''}${typeof trqOpen === 'function' && trqOpen(p) ? ' <span class="small bad">트레이드 요청</span>' : ''}</td><td class="muted">${posKo(p)}</td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="r" data-l="계약">${p.salEst ? '<span class="muted small">예상 </span>' : ''}${mon(p.sal)}×${p.years}</td><td>${chip(estLabel(p))}</td></tr>`; };
  const ban = oc.length ? `<div class="card talkst mb-12"><b class="small">진행 중인 협상</b>${oc.map(c => `<button class="btn" data-a="tview" data-v="${c.id}">${ABBR[c.team]} 단장 · ${c.wait ? `답 대기 · ${c.wait.when ? c.wait.when + ' 답 예정' : waitLeft(c.wait) + '일 안'}` : `${c.st === 'tentative' ? '확정 대기' : c.round + '번 발언'} · 만료까지 ${Math.max(0, c.exp - (G.clock || 0))}${G.phase === 'reg' ? '경기일' : '단계'}`}</button>`).join('')}</div>` : '';
  return ban + trqCard() + (typeof tbCard === 'function' ? tbCard() : '') + `<div class="card mb-12"><h3>상대 구단 <span class="r">${G.phase === 'reg' && G.flags.deadlinePassed ? '<span class="bad">트레이드 마감</span>' : G.phase === 'draft' ? '드래프트 당일 · 올해 순번·지명 권리 거래 가능' : '트레이드 가능'}</span></h3><select data-a="tteam">${[...Array(30).keys()].filter(t => t !== me()).map(t => `<option value="${t}" ${t === aT ? 'selected' : ''}>${TEAMS[t][1]} (${G.phase === 'reg' ? G.S.rec[t].join('-') : ''} 전력 ${ratingEst(t).toFixed(1)} · 페이롤 ${mon(payroll(t))})</option>`).join('')}</select> ${btn('구단 카드', 'team', { s: 1, v: aT })}${typeof glStanceLine === 'function' && glStanceLine(aT) ? `<div class="small muted mt-6">${esc(glStanceLine(aT))}</div>` : ''}</div>
  <div class="grid g2"><div class="card"><h3>보낼 선수 (우리) <span class="r">${mon(gv.reduce((a, p) => a + tradeSal(p), 0))}</span></h3>${filterBar('tm', { sort: 1 })}<table class="mrows">${fApply('tm', mine, UI.give).map(p => row(p, 'g')).join('')}</table>${pkTable(me(), 'gp')}${rtTable(me(), 'g')}${cashBox(me(), aT, 0)}</div><div class="card"><h3>받을 선수 (${ABBR[aT]}) <span class="r">${mon(gt.reduce((a, p) => a + tradeSal(p), 0))}</span></h3>${filterBar('tt', { sort: 1 })}<table class="mrows">${fApply('tt', their, UI.get).map(p => row(p, 't')).join('')}</table>${pkTable(aT, 'tp')}${rtTable(aT, 't')}${cashBox(aT, me(), 1)}</div></div>
  <div class="card mt-12 fx fx-c g14 fx-wrap"><div class="fl1 minw260"><b class="${chk ? (chk.ok ? 'good' : 'bad') : 'muted'}">${chk ? (chk.ok ? `규정 통과 · 거래 후 페이롤 우리 ${mon(chk.pu)} / ${ABBR[aT]} ${mon(chk.pa)} · 로스터 ${chk.nU}명 / ${chk.nA}명${chk.tpeU != null ? ' · 우리 트레이드 예외(TPE) 사용' : ''}${chk.tpeA != null ? ` · ${ABBR[aT]} TPE 사용` : ''}` : esc(chk.msg)) : '양쪽에서 선수를 고르거나, 빈 상태로 협상을 시작해 상대 의중을 물어볼 수 있습니다.'}</b><div class="small muted">급여 매칭(거래 뒤 연봉 구간별 한도 · 2년 이하 최저 연봉 계약은 받을 때 $0)·로스터 12~15명·2차 에이프런 제한은 여기서 바로 확인됩니다. 상대가 받아들일지는 협상 테이블에서 상대 단장과 이야기해야 알 수 있습니다.</div></div><button class="btn g" data-a="tneg" ${G.phase === 'reg' && G.flags.deadlinePassed || G.phase === 'po' || G.phase === 'draft' ? 'disabled' : ''}>${cur ? (cur.st === 'tentative' ? '협상 테이블 (확정 대기)' : '협상 테이블로 (조건 반영)') : '협상 테이블로'}</button></div>${mtPanel()}`;
}

// 트레이드 현금 입력: 보내는 팀 보내기 한도와 받는 팀 받기 한도 중 작은 쪽까지 (룰_트레이드FA §78-E)
function cashBox(from, to, k) {
  const v = (UI.cs || [0, 0])[k], mx = Math.min(cashRoom(from, 's'), cashRoom(to, 'r'));
  return `<div class="mt-10 small"><b>${k ? '받을' : '보낼'} 현금</b> <input type="number" min="0" step="0.05" max="${mx.toFixed(2)}" value="${v ? +v.toFixed(3) : ''}" placeholder="0" data-a="tcash" data-k="${k}" style="width:90px"> $M <span class="dim">· 이번 리그 해 남은 한도 ${fmtC(mx)} (${ABBR[from]} 보내기 ${fmtC(cashRoom(from, 's'))} · ${ABBR[to]} 받기 ${fmtC(cashRoom(to, 'r'))})</span></div>`;
}
// ── 영입·계약 ──
// ── 서머리그 · 미지명 신인 · Exhibit 10 (summer.js) ──
function e10Card() {
  if (typeof e10Of !== 'function') return ''; const L = e10Of(me()), on = G.phase === 'off' || G.phase === 'pre', R = G.teams[me()];
  if (!L.length) return '';
  return `<div class="card mt-12"><h3>Exhibit 10 (캠프 계약) <span class="r">${L.length}명 · 비보장 · 정규+Exhibit 10 ${R.length + L.length}/${E10_ROSTER}</span></h3><div class="oa"><table><tr><th>이름</th><th>포지션</th><th class="r">나이</th><th class="r">OVR</th><th>서머리그</th><th>캠프 평가</th><th></th></tr>${L.map(p => `<tr><td class="clk" data-a="player" data-v="${p.id}"><b>${p.name}</b></td><td class="muted">${posKo(p)}</td><td class="r">${p.age}</td><td class="r"><b>${ovrShow(p)}</b></td><td class="small">${p.sl && p.sl.y === G.year ? slLine(p.sl) : '-'}</td><td class="small">${p.e10 && p.e10.gr ? E10_GRADE_KO[p.e10.gr] : '캠프 전(프리시즌 10일차)'}</td>
    <td><button class="btn s p" data-a="e10mv" data-k="tw" data-v="${p.id}" ${on && twOf(me()).length < TW_MAX ? '' : 'disabled'}>투웨이 전환</button> <button class="btn s" data-a="e10mv" data-k="std" data-v="${p.id}" ${on && R.length < 15 ? '' : 'disabled'}>정식 계약</button> <button class="btn s d" data-a="e10mv" data-k="cut" data-v="${p.id}">방출</button></td></tr>`).join('')}</table></div>
  <div class="small muted mt-8">Exhibit 10: 최저 연봉 비보장 캠프 계약(이 게임에서는 캡 미산입으로 단순화). 개막까지 전환하지 않으면 방출되며 G리그 합류 장려금 ${mon(E10_BONUS * price(G.year))}을 지급합니다(룰_시즌수상 Phase 4.5 $75K × 물가). 오프시즌 로스터 한도는 정규+Exhibit 10 ${E10_ROSTER}명(투웨이 제외).</div></div>`;
}
function slGamesHtml(S, u) {   // 우리 경기 결과 + 4강
  if (!S.games) return ''; const K = { reg: '조별', semi: '준결승', final: '결승', cons: '순위전' }, row = x => { const us = x.a === u ? 0 : x.b === u ? 1 : -1, me1 = us < 0 ? null : us === 0 ? x.pa > x.pb : x.pb > x.pa;
    return `<tr><td class="small dim">${K[x.k]}</td><td>${ABBR[x.a]} <b>${x.pa}</b> : <b>${x.pb}</b> ${ABBR[x.b]}</td><td class="${me1 == null ? 'muted' : me1 ? 'good' : 'bad'} small">${me1 == null ? '' : me1 ? '승' : '패'}</td></tr>`; };
  const ours = S.games.filter(x => x.a === u || x.b === u), po = S.games.filter(x => x.k === 'semi' || x.k === 'final');
  return `<div class="grid g2 mt-8"><div><b class="small">우리 경기</b><table>${ours.map(row).join('')}</table></div><div><b class="small">4강 (조별 성적 ${(S.seed || []).map(t => ABBR[t]).join('·')})</b><table>${po.map(row).join('')}</table></div></div>`;
}
function summerHtml() {
  if (typeof slNow !== 'function') return ''; const S = slNow(), u = me();
  if (!S) return `<div class="card"><h3>서머리그</h3><div class="muted">서머리그는 드래프트가 끝난 뒤 오프시즌에 열립니다(7월 라스베이거스, 팀당 4경기 뒤 준결승·결승 또는 순위전). 미지명 신인 시장도 그때 열립니다.</div></div>${e10Card()}`;
  const tag = p => p.e10 ? 'Exhibit 10' : p.tw ? '투웨이' : p.team == null ? '초청' : p.draftYear === G.year - 1 && p.pick ? `${p.pick}순위 루키` : '저연차';
  const off = (pid, k) => (S.offers || []).some(o => o.pid === pid && o.kind === k && !o.ok);
  const btns = p => { const R = G.teams[u], twn = twOf(u).length; return ['std', 'tw', 'e10'].map(k => `<button class="btn s ${k === 'std' ? 'p' : ''}" data-a="slsign" data-k="${k}" data-v="${p.id}" ${off(p.id, k) || (k === 'std' && R.length >= 15) || (k === 'tw' && twn >= TW_MAX) || (k === 'e10' && R.length + e10Of(u).length >= E10_ROSTER) ? 'disabled' : ''}>${off(p.id, k) ? '거절됨' : { std: '2년', tw: '투웨이', e10: 'E10' }[k]}</button>`).join(' '); };
  const src = '<div class="small dim mt-6">서머리그 기록은 게임 내 시뮬 결과(관측값)입니다. 등급 기준: 룰_시즌수상 Phase 4.5 (Elite 평균 18점+ 또는 MVP · Strong 12~17 · Average 8~11 · Poor 8 미만). 빅보드는 드래프트 당시 공개 순위.</div>';
  let body = '';
  if (S.st === 'inv') {
    const mine = S.inv[u] || [], ros = slRoster(u), pool = G.fa.filter(isUdfa).sort((a, b) => b.est - a.est).slice(0, 30);
    body = `<div class="card"><h3>서머리그 준비 <span class="r">초청 ${mine.length}/${SL_INV} · 오프시즌 2일차 개막 <button class="btn s p" data-a="slsim">서머리그 시뮬</button></span></h3>
    <table><tr><th>우리 출전 명단</th><th>구분</th><th class="r">나이</th><th class="r">OVR</th></tr>${ros.map(p => `<tr><td class="clk" data-a="player" data-v="${p.id}">${p.name} <span class="dim small">${posKo(p)}</span></td><td class="small">${tag(p)}</td><td class="r">${p.age}</td><td class="r">${ovrShow(p)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">출전 대상 없음</td></tr>'}</table>
    <div class="small muted mt-6">출전: 루키·2년차(추정 76 미만)·투웨이·Exhibit 10·초청 미지명 신인, 최대 12명. AI 구단은 우리가 고른 뒤 남은 선수를 초청합니다(하위 팀일수록 많이).</div></div>
    <div class="card mt-12"><h3>미지명 신인 <span class="r">${G.fa.filter(isUdfa).length}명 · 초청 또는 즉시 계약</span></h3><div class="oa"><table><tr><th class="r">BB</th><th>이름</th><th>포지션</th><th class="r">나이</th><th class="r">OVR</th><th>초청</th><th>즉시 계약</th></tr>${pool.map(p => { const on = mine.includes(p.id); return `<tr><td class="r dim">${slBoard(p) || '-'}</td><td class="clk" data-a="player" data-v="${p.id}"><b>${p.name}</b></td><td class="muted">${posKo(p)}</td><td class="r">${p.age}</td><td class="r"><b>${ovrShow(p)}</b></td><td><button class="btn s ${on ? 'g' : ''}" data-a="slinv" data-k="${on ? 'off' : 'on'}" data-v="${p.id}" ${!on && mine.length >= SL_INV ? 'disabled' : ''}>${on ? '초청됨 ✓' : '초청'}</button></td><td>${btns(p)}</td></tr>`; }).join('')}</table></div>
    <div class="small muted mt-6">초청은 계약이 아닙니다. 서머리그 뒤 오프시즌 ${SL_WIN_DAY}일차까지 독점 협상권을 얻습니다. 즉시 계약은 지금 바로 묶어 두지만, 빅보드 상위(70위 안) 선수는 캠프 계약(E10)을 거절할 수 있습니다. 2년 = 최저 연봉 2년 보장(정규 로스터 자리 필요).</div></div>`;
  } else {
    const rec = S.rec[u] || [0, 0, 0], mv = S.mvp != null ? findPlayer(S.mvp) : null, ours = Object.entries(S.box).filter(([, a]) => a.t === u).map(([id, a]) => [findPlayer(+id), a]).filter(([p]) => p).sort((x, y) => y[1].pts / y[1].g - x[1].pts / x[1].g);
    const rows = Object.entries(S.res).map(([id, r]) => [findPlayer(+id), r, S.box[id]]).filter(([p]) => p).sort((x, y) => (y[2] ? y[2].pts / y[2].g : 0) - (x[2] ? x[2].pts / x[2].g : 0));
    const can = (p, r) => isUdfa(p) && G.fa.includes(p) && !(p.slHold && r.t !== u) && !(r.t !== u && S.win && !r.out && p.slHold);
    const outTxt = (p, r) => r.out ? `${ABBR[r.out.t]} ${SL_KIND_KO[r.out.kind]}` : !isUdfa(p) ? (p.team != null ? `${ABBR[p.team]} 계약` : '-') : r.t === u && S.win ? '<span class="gold">우리 독점 협상 중</span>' : r.g === 'poor' ? '계약 제안 없음(G리그)' : '미계약';
    body = `<div class="card"><h3>서머리그 결과 <span class="r">${teamName(u)} ${rec[0]}승 ${rec[1]}패 ${S.win ? '<button class="btn s" data-a="slclose">독점 협상 종료</button>' : ''}</span></h3><div class="small">${S.log.map(esc).join('<br>')}</div>
    <table class="mt-8"><tr><th>우리 선수</th><th>구분</th><th>기록 (평균)</th><th>등급</th></tr>${ours.map(([p, a]) => `<tr><td class="clk" data-a="player" data-v="${p.id}">${p.name}</td><td class="small">${tag(p)}</td><td class="small">${slLine(a)}${a.mvp ? ' ⭐MVP' : ''}</td><td>${SL_GRADE_KO[slGrade(a)]}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">출전 없음</td></tr>'}</table>${slGamesHtml(S, u)}${src}</div>
    <div class="card mt-12"><h3>미지명 신인 계약 현황 <span class="r">${S.win ? `독점 협상 기간 (오프시즌 ${SL_WIN_DAY}일차까지)` : '리그 경쟁 종료 · 남은 선수는 일반 FA'}</span></h3><div class="oa"><table><tr><th>이름</th><th>초청</th><th>서머리그</th><th>등급</th><th>결과</th><th></th></tr>${rows.map(([p, r, a]) => `<tr ${r.t === u ? 'class="me"' : ''}><td class="clk" data-a="player" data-v="${p.id}"><b>${p.name}</b> <span class="dim small">${posKo(p)} · ${p.age}세 · OVR ${ovrShow(p)}</span></td><td>${ABBR[r.t]}</td><td class="small">${slLine(a)}</td><td>${SL_GRADE_KO[r.g]}</td><td class="small">${outTxt(p, r)}</td><td>${can(p, r) ? btns(p) : ''}</td></tr>`).join('')}</table></div>
    <div class="small muted mt-6">각 팀이 자기 초청 선수와 먼저 계약합니다(48시간 독점 협상권, 룰_시즌수상 Phase 4.5). Elite는 보장 계약 경쟁, Strong은 투웨이 이상을 원합니다. 같은 선수에게 같은 조건을 다시 내도 답은 같습니다.</div></div>`;
  }
  return body + e10Card();
}
function pageMarket() {
  const t = tab('market', G.phase === 'draft' ? 'draft' : 'fa'), tabs = [['fa', 'FA 시장'], ['resign', `재계약${G.pending.length ? ' (' + G.pending.length + ')' : ''}`], ['rfa', `제한 FA${typeof rfaPoolAI === 'function' && rfaPoolAI().length ? ' (' + rfaPoolAI().length + ')' : ''}`], ['draft', '신인 드래프트'], ['contracts', '우리 계약'], ['picks', '지명권'], ['summer', '서머리그']];
  let body = '';
  if (t === 'fa') { G.flags.fa = true; const pool = fApply('fa', G.fa.slice().sort((a, b) => b.est - a.est)), L = pool.slice(0, 40); L.forEach(p => { if (!(p.sal > 0)) { const o = marketEst(p, G.year); p.sal = o.sal; p.years = o.yrs; p.salEst = true; } });   /* 그리기 격리 안: 표시용 예상치만(실제 요구액은 협상 때) */
    body = `${typeof faMktCard === 'function' ? faMktCard() : ''}${typeof waitCard === 'function' ? waitCard() : ''}<div class="card"><h3>FA 시장 <span class="r">${fActive(fget('fa')) ? `조건 ${pool.length}명 중 ` : ''}상위 ${L.length}명 · 로스터 ${G.teams[me()].length}/15 · 캡 여유 ${mon(capNow() - payroll(me()) - capHolds())}${capHolds() > 0 ? ' (캡 홀드 반영)' : ''}</span></h3>${filterBar('fa')}${L.length ? '' : empty('조건에 맞는 FA가 없습니다.')}${ptable('fa', L, p => { const w = typeof waitFor === 'function' && waitFor(p.id); return `<td>${typeof faMktTag === 'function' ? faMktTag(p) : ''}${w ? `<span class="tag ${w.st === 'agreed' ? 'good' : 'gold'}">${w.st === 'agreed' ? '서명 대기' : '답 대기'}</span>` : btn(typeof waitOn === 'function' && waitOn() ? '영입 제안' : '영입', 'sign', { s: 1, p: 1, v: p.id })}${typeof sntFrom === 'function' && sntOpen() && sntFrom(p) != null ? ' ' + btn('사인 앤 트레이드', 'snt', { s: 1, v: p.id, k: 'in', title: `${ABBR[sntFrom(p)]}가 권리를 가진 선수` }) : ''}${typeof tdOpen === 'function' && G.S && tdOpen(G.S.day) && G.teams[me()].length < 15 && !p.tw ? ' ' + btn(tdCnt(p, me()) >= 2 ? '10일 2회 끝' : '10일', 'tdsign', { s: 1, v: p.id, dis: tdCnt(p, me()) >= 2 }) : ''}</td>`; })}<div class="small muted mt-8">영입 조건: 캡 공간 / 베테랑 미니멈 / NT-MLE(${mon(P.NTMLE * price(G.year))}, 시즌 1회). 10일 계약: 1월 5일부터 정규시즌 10일 전까지, 빈 자리 필요 · 경력별 최저 연봉 ÷ 174 × 10일 · 같은 선수와 시즌 2번까지(그 뒤엔 정식 계약) · 트레이드 불가.</div></div>${twFaCard()}`; }
  else if (t === 'resign') body = `${typeof faMktCard === 'function' ? faMktCard() : ''}${typeof waitCard === 'function' ? waitCard() : ''}<div class="card"><h3>재계약 대기 <span class="r">다른 구단도 첫날부터 제안할 수 있습니다 · 시즌 시작 전까지 남으면 FA로 풀립니다</span></h3>${G.pending.length ? `${ptable('resign', G.pending, p => `<td>${typeof faMktTag === 'function' ? faMktTag(p) : ''}<span class="small">${BIRD_KO[birdType(p)]}${birdN(p).est ? '(추정)' : ''} · 홀드 ${mon(holdOf(p))}</span> ${typeof waitFor === 'function' && waitFor(p.id) ? `<span class="tag gold">${waitFor(p.id).st === 'agreed' ? '서명 대기' : '답 대기'}</span>` : btn(typeof waitOn === 'function' && waitOn() ? '재계약 제안' : '재계약', 'resign', { s: 1, p: 1, v: p.id })}${typeof sntOpen === 'function' && sntOpen() && !p.rfa ? ' ' + btn('사인 앤 트레이드', 'snt', { s: 1, v: p.id, k: 'out' }) : ''} ${btn('권리 포기', 'renounce', { s: 1, d: 1, v: p.id, dis: !!p.rfa })}${p.rkExp ? (p.rfa ? ` ${btn('QO 철회', 'qow', { s: 1, v: p.id })} <span class="small hot">RFA · QO ${mon(p.rfa.qo)}${p.rfa.sheet ? ' · 오퍼시트 도착' : ''}</span>` : ` ${btn('QO 제출', 'qo', { s: 1, v: p.id })} <span class="small dim">${mon(p.rkExp.qo)}${p.rkExp.sc === 'up' ? ' · 선발 기준 충족으로 인상' : p.rkExp.sc === 'down' ? ' · 선발 기준 미달로 인하' : ''}</span>`) : ''}</td>`)}<div class="small mt-8">캡 홀드 합계 <b>${mon(capHolds())}</b> · 캡 여유(홀드 반영) <b>${mon(capNow() - payroll(me()) - capHolds())}</b> — 재계약 대기 선수의 권리를 쥐고 있는 동안 홀드(이전 연봉의 Full Bird 190%·리그 평균 초과면 150%, Early Bird 130%, Non-Bird 120%, 루키 계약이 끝난 1라운드 300%·250%)가 캡 공간 계산에 잡힙니다. 권리를 포기하면 홀드가 사라지지만 버드 권리 없이 FA가 됩니다. 캡을 넘겨 재계약할 수 있는 한도: Full Bird 제한 없음, Early Bird 이전 연봉 175%(또는 리그 평균 105%), Non-Bird 120% — 넘는 금액은 캡 공간이 있어야 합니다.</div><div class="small muted mt-8">요구 연봉은 시장가이며 기분(mood)이 낮은 선수는 더 요구합니다. 루키 스케일이 끝난 선수는 QO(1라운드 4년차 연봉의 140%(1순위)~160%(30순위), 2라운드·언드래프트 135% 또는 최저 연봉 + $200K 중 큰 금액. 직전 시즌 선발 41경기 또는 2,000분(두 시즌 평균도 인정)을 채우면 오르고, 1~14순위가 못 채우면 15순위 금액으로 내려갑니다)를 제출하면 제한 FA가 되어 타 팀 오퍼시트를 매칭할 수 있습니다. 매칭하지 않으면 이적하고, 개막까지 오퍼시트가 없으면 QO 1년 계약을 맺고 다음 해 UFA가 됩니다(QO를 내지 않으면 지금처럼 재계약하거나 FA로 나갑니다).</div>` : '<div class="scrow empty">재계약 대기 선수가 없습니다.</div>'}</div>`;
  else if (t === 'rfa') body = rfaHtml();
  else if (t === 'draft') body = draftRoom();
  else if (t === 'picks') body = picksHtml();
  else if (t === 'summer') body = summerHtml();
  else body = contractsHtml();
  return `<div class="sub">${tabs.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="tab" data-v="market" data-s="${k}">${l}</button>`).join('')}<span class="info">${payBarMini()}</span></div>${body}`;
}
const payBarMini = () => `페이롤 ${mon(payroll(me()))} / 캡 ${mon(capNow())}`;
function picksHtml() {
  ensurePicks(); const T = UI.pickTeam != null ? UI.pickTeam : me(), mine = picksOf(T), out = G.picks.filter(k => k.orig === T && k.own !== T).sort((a, b) => a.y - b.y || a.rd - b.rd);
  const sw = (G.pickSwaps || []).filter(s => s.holder === T || s.granters.includes(T)), gr = (G.pickGroups || []).filter(g => g.picks.includes(T) || g.order.includes(T));
  const SRC = { bbr: 'B-Ref 2026-02-28', tankathon: 'Tankathon 2026-12-05', gen: '게임 생성' };
  const row = k => `<tr><td>${k.y}</td><td>${k.rd}R</td><td>${logo(k.orig, 'sm')} ${ABBR[k.orig]}</td><td>${k.own !== T ? `→ ${ABBR[k.own]}` : ''}</td><td>${k.prot ? `Top-${k.prot} 보호${k.fb === '2R' ? ' (발동 시 2R로 전환)' : k.fb === '2x2R' ? ' (이월 후 2R 2장)' : k.chain && k.chain.length ? ` (이월 시 Top-${k.chain.join('→Top-')})` : k.fbGuess ? ' (발동 시 이월 — 처리 조건 추정)' : ' (발동 시 이월)'}` : '무보호'}</td><td class="small dim">${esc(k.note || '')}</td><td class="small dim">${SRC[k.src] || k.src}${k.certain ? '' : ' · 추정'}</td></tr>`;
  return `<div class="card"><h3>지명권 원장 <span class="r"><select data-a="pteam">${[...Array(30).keys()].map(t => `<option value="${t}" ${t === T ? 'selected' : ''}>${TEAMS[t][1]}</option>`).join('')}</select></span></h3>
  <div class="small muted">다가오는 ${draftYearNow()} 드래프트부터 7개 연도. ${G.mode === 'real' ? '실제 리그 초기 원장은 2027년 Tankathon(2026-12-05), 2028~2032년 Basketball-Reference(2026-02-28) 기준이며, 이후 연도와 그 뒤 거래는 게임 안에서 생깁니다.' : '가상 리그는 각 팀 자체 지명권으로 시작합니다.'} 스텝이언 룰(1라운드 연속 2년 공백 금지)은 트레이드 때 검사합니다.</div>
  <h3 class="mt-12">보유 지명권 (${mine.length})</h3><table><tr><th>연도</th><th>R</th><th>원 소속</th><th></th><th>보호</th><th>비고</th><th>출처</th></tr>${mine.map(row).join('')}</table>
  ${out.length ? `<h3 class="mt-12">다른 팀에 넘어간 자체 지명권 (${out.length})</h3><table>${out.map(row).join('')}</table>` : ''}
  ${sw.length || gr.length ? `<h3 class="mt-12">스왑·묶음 권리</h3><ul class="small">${sw.map(s => `<li>${s.y} 1R: ${ABBR[s.holder]}가 ${s.granters.map(x => ABBR[x]).join('·')} 1R과 바꿀 권리${s.prot ? ` (Top-${s.prot} 보호)` : ''} — ${esc(s.note)}</li>`).join('')}${gr.map(g => `<li>${g.y} ${g.rd}R 묶음: ${esc(g.note)}</li>`).join('')}</ul>` : ''}
  ${(G.pickHist || []).length ? `<h3 class="mt-12">지난 드래프트 실제 행사</h3><table>${G.pickHist.filter(h => h.orig === T || h.own === T).slice(-12).reverse().map(h => `<tr><td>${h.y}</td><td>${h.rd}R ${h.slot}순위</td><td>${ABBR[h.orig]} 픽</td><td>${h.own !== h.orig ? '→ ' + ABBR[h.own] : '자체 행사'}</td></tr>`).join('')}</table>` : ''}</div>`;
}
function contractsHtml() {
  const R = G.teams[me()].slice().sort((a, b) => b.sal - a.sal), sur = R.reduce((a, p) => a + (value(p, G.year, p.est) - p.sal), 0);
  return `<div class="card"><h3>우리 계약 <span class="r">추정 잉여가치 합 ${sur >= 0 ? '+' : ''}${sur.toFixed(0)}M</span></h3><table><tr><th>선수</th><th class="r">OVR</th><th class="r">연봉</th><th class="r">잔여</th><th class="r">추정 가치</th><th class="r">트레이드 가치</th><th>덤프 비용</th><th>라벨</th></tr>${R.map(p => { const tv = tvEst(p); return `<tr class="clk" data-a="player" data-v="${p.id}"><td>${p.name}</td><td class="r">${ovrShow(p)}</td><td class="r">${mon(p.sal)}</td><td class="r">${p.td ? `10일 ${p.td.n}/2${p.td.hs ? ' (하드십)' : ''}` : p.years + '년'}</td><td class="r">${mon(value(p, G.year, p.est))}</td><td class="r ${tv < 0 ? 'bad' : 'good'}">${tv >= 0 ? '+' : ''}${tv.toFixed(0)}</td><td class="small muted">${tv < -3 ? dumpCost(tv) : '-'}</td><td>${chip(estLabel(p))}</td></tr>`; }).join('')}</table></div>`;
}
// ── 드래프트 데이 트레이드업/다운 (dtrade.js) ──
function dtCard() {
  if (typeof ensureDT !== 'function') return ''; const d = G.draft; if (!d || d.i >= 60) return ''; const dt = ensureDT(), i = d.i, mine = d.seq[i] === me();
  UI.dt = UI.dt || { slot: null, give: [] }; const up = []; for (let k = d.i; k < Math.min(60, d.i + 20); k++) if (d.seq[k] !== me()) up.push(k);
  if (UI.dt.slot == null || !up.includes(UI.dt.slot)) UI.dt.slot = up[0] != null ? up[0] : null;
  const calls = mine ? dtUserOffers(i, false) : [], inq = mine && dt.inq[i] ? dtUserOffers(i, true) : [], rt = typeof dtRightsOpen === 'function' ? dtRightsOpen() : null;
  const offRow = (o, n, k) => `<div class="scrow"><div>${logo(o.U, 'sm')} <b>${teamName(o.U)}</b><div class="small muted">우리 ${i + 1}번 ↔ ${esc(o.txt)}</div></div><button class="btn s p" data-a="dtacc" data-k="${k}" data-v="${n}">수락</button></div>`;
  const mineA = []; for (let k = d.i; k < 60; k++) if (d.seq[k] === me()) mineA.push(['s:' + k, `올해 ${k + 1}번 (${k < 30 ? 1 : 2}R)`]); for (const k of picksOf(me())) if (!k.cur) mineA.push(['k:' + k.id, pickName(k, true)]);
  UI.dt.give = UI.dt.give.filter(g => mineA.some(x => x[0] === g));
  return `<div class="card mt-12"><h3>드래프트 데이 트레이드 <span class="r small muted">순번 교환·미래 지명권</span></h3>
  ${mine && calls.length ? `<div class="small"><b>📞 ${calls.race ? '여러 팀이 동시에' : ''} 올라오고 싶다는 전화가 왔습니다</b></div>${calls.map((o, n) => offRow(o, n, 'call')).join('')}<button class="btn s" data-a="dtno">모두 거절</button>` : ''}
  ${mine ? (dt.inq[i] ? (inq.length ? `<div class="small mt-6"><b>트레이드다운 문의 결과</b></div>${inq.map((o, n) => offRow(o, n, 'inq')).join('')}` : '<div class="small muted mt-6">지금 이 순번으로 올라오려는 팀이 없습니다.</div>') : `<button class="btn s mt-6" data-a="dtinq">트레이드다운 문의</button>`) : ''}
  ${up.length && (mineA.length || cashRoom(me(), 's') > 0) ? `<div class="mt-10"><b class="small">트레이드업 제안</b><div class="row g6 fx-c fx-wrap"><select data-a="dtslot">${up.map(k => `<option value="${k}" ${k === UI.dt.slot ? 'selected' : ''}>${k + 1}번 · ${ABBR[d.seq[k]]}${d.via && d.via[k] != null ? `(${ABBR[d.via[k]]} 픽)` : ''}</option>`).join('')}</select>
    ${mineA.map(([g, l]) => `<label class="small"><input type="checkbox" data-a="dtgive" data-v="${g}" ${UI.dt.give.includes(g) ? 'checked' : ''}> ${esc(l)}</label>`).join(' ')}
    <label class="small">현금 <input type="number" min="0" step="0.05" value="${UI.dt.cash ? +UI.dt.cash.toFixed(3) : ''}" placeholder="0" data-a="dtcash" style="width:80px"> $M <span class="dim">(남은 한도 ${fmtC(cashRoom(me(), 's'))})</span></label>
    <button class="btn s p" data-a="dtprop">제안</button></div></div>` : ''}
  ${rt ? `<div class="mt-10"><b class="small">📝 방금 지명한 ${esc(rt.name)}의 권리를 원하는 팀이 있습니다 <span class="muted">(다음 지명 전까지 유효)</span></b>${rt.offs.map((o, n) => `<div class="scrow"><div>${logo(o.B, 'sm')} <b>${teamName(o.B)}</b><div class="small muted">${esc(rt.name)} 권리 ↔ ${esc(o.txt)}</div></div><button class="btn s p" data-a="rtacc" data-v="${n}">수락</button></div>`).join('')}<button class="btn s" data-a="rtno">모두 거절</button></div>` : ''}
  ${dt.msg ? `<div class="small mt-6">${esc(dt.msg)}</div>` : ''}
  <div class="small mt-8">선수를 끼운 거래·지명한 선수의 권리 거래는 <button class="btn s" data-a="go" data-v="trade">트레이드 화면</button>에서 — 올해 남은 순번도 지명권 목록에 '올해 N번'으로 나옵니다. 방금 지명한 선수는 계약 전 권리라 급여 매칭에서 0으로 계산하고, 드래프트 중 로스터는 ${DRAFT_ROSTER_MAX}명까지 허용합니다. 협상은 최대 2라운드.</div>
  ${dt.log.length ? `<div class="small mt-8"><b>오늘의 트레이드</b>${dt.log.map(e => `<div>${e.at}번 차례: ${ABBR[e.a]} ${esc(e.ga)} ↔ ${ABBR[e.b]} ${esc(e.gb)}${{ race: ' · 복수 구단 경쟁', vet: ' · 순번↔베테랑', rights: ' · 권리 트레이드', player: ' · 선수 포함' }[e.kind] || ''}</div>`).join('')}</div>` : ''}
  <div class="small dim mt-6">상대는 자기 보드의 선수가 남을지, 팀 상황(우승 경쟁/리빌딩)에 따라 판단합니다. 같은 순번 제안은 ${DT_TRY}번까지. 미래 1라운드 지명권은 스텝이언 룰을 따릅니다.</div></div>`;
}
function draftRoom() {
  const d = G.draft; if (G.phase !== 'draft' || !d) return `<div class="card"><h3>신인 드래프트</h3><div class="muted">지금은 드래프트 기간이 아닙니다. 정규시즌이 끝나면 열립니다. 스카우트 화면에서 후보를 미리 볼 수 있습니다.</div>${G.drafted && G.drafted.length ? '<div class="mt-12"><b>지난 드래프트</b>' + draftLogHtml(G.draft ? G.draft.log : []) + '</div>' : ''}</div>`;
  const i = d.i, cur = d.seq[i], mine = cur === me(), rem = d.cls.filter(x => !x.drafted), myNext = d.seq.findIndex((t, k) => k >= i && t === me());
  const rec = rem.length ? draftRecommend() : null;
  return `<div class="grid g2"><div class="card ${mine ? 'hl' : ''}"><h3>${i < 60 ? `${i < 30 ? 1 : 2}라운드 ${(i % 30) + 1}순위 · 전체 ${i + 1}번` : '드래프트 종료'}<span class="r">${myNext >= 0 && !mine ? `우리 차례까지 ${myNext - i}픽` : ''}</span></h3>
  ${i < 60 ? `<div class="fx fx-c g12 my-6">${logo(cur, 'lg')}<div><b class="fs-18">${mine ? '지금 우리 차례입니다' : teamName(cur) + ' 지명 중'}</b><div class="small muted">${mine ? '오른쪽 후보에서 지명하세요 · 추정 오차를 감안하세요' : ''}</div></div></div>${mine ? `<button class="btn g" data-a="dpick" data-v="${rec.id}">추천 지명: ${rec.name}</button>${passOk() ? `<div class="mt-8 small muted">로스터가 ${G.teams[me()].length}명으로 가득 찼습니다. 2라운드 지명은 포기할 수 있습니다.</div><div class="mt-6">${btn('지명 포기', 'dpass', { s: 1 })} ${btn('포기하고 현금 수령', 'dpass', { s: 1, k: 'cash', title: '$1M × 물가' })}</div>` : ''}` : `<button class="btn p" data-a="dtomine">${myNext >= 0 ? '우리 차례로' : '드래프트 마무리'}</button>`}` : `<button class="btn g" data-a="dfinish">오프시즌으로 →</button>`}
  ${dtCard()}
  ${typeof smkCard === 'function' ? smkCard(UI.smk) : ''}
  <div class="mt-14"><b class="small">지명 현황</b>${draftLogHtml(d.log.slice(-14).reverse())}</div></div>
  <div class="card"><h3>남은 후보 <span class="r">공개 빅보드 순 · 🛋 그린룸 초청(상위 20명 중 일부는 자택 대기) · 추정은 우리 스카우트</span></h3><div class="mh620 oa"><table class="mrows"><tr><th>BB</th><th>이름</th><th class="r">나이</th><th class="r">현재</th><th class="r">상한</th>${mine ? '<th></th>' : ''}</tr>${rem.slice(0, 24).map(p => `<tr><td class="dim">${d.cls.indexOf(p) + 1}</td><td class="clk nm" data-a="prospect" data-v="${p.id}">${p.name}${pressGreenTag(p)}${typeof wkTag === 'function' ? wkTag(p) : ''}${typeof cmbMedTag === 'function' ? cmbMedTag(p) : ''}${curReports(p).length > 1 && repSplit(p) ? ' <span class="bad small">엇갈림</span>' : ''}<div class="small muted">${posKo(p)} · ${ARCH_KO[p.arch] || p.arch}${p.overseas ? ' · 해외' : ''}</div></td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="현재"><b>${ovrRng(p)}</b></td><td class="r" data-l="상한"><b>${ceilShow(p)}</b></td>${mine ? `<td><button class="btn s p" data-a="dpick" data-v="${p.id}">지명</button></td>` : ''}</tr>`).join('')}</table></div></div></div>`;
}
const draftLogHtml = L => `<table>${L.map(x => x.pass ? `<tr class="${x.t === me() ? 'me' : ''}"><td class="dim">${x.n}</td><td>${logo(x.t, 'sm')} ${ABBR[x.t]}</td><td class="muted" colspan="2">지명 포기${x.cash ? ' (현금 수령)' : ''} — 미지명 처리</td></tr>` : `<tr class="${x.t === me() ? 'me' : ''}"><td class="dim">${x.n}</td><td>${logo(x.t, 'sm')} ${ABBR[x.t]}${x.via != null ? ` <span class="dim small">(${ABBR[x.via]} 픽)</span>` : ''}${x.rt != null ? ` <span class="small">→ ${ABBR[x.rt]} <span class="dim">(권리 이적)</span></span>` : ''}</td><td>${x.name}${x.stash ? ` <span class="small hot">${x.stash === 'decl' ? '해외 잔류 선언' : '해외 스태시'}</span>` : ''}${x.bb ? `<div class="small dim">빅보드 ${x.bb}위${dvTag(x.bb - x.n)}${x.why && x.t !== me() ? ' · ' + x.why + (x.fit && x.why !== '빅보드 존중' ? ' (' + x.fit + ')' : '') : ''}</div>` : ''}</td><td class="r muted">${x.age}세 · ${grL(o2k(x.est))}/${grL(o2k(x.ec))}</td></tr>`).join('')}</table>`;
const dvTag = df => df >= 6 ? ' <span class="bad" title="공개 빅보드보다 ' + df + '순위 일찍 뽑힘">▲' + df + ' 이른 지명</span>' : df >= 3 ? ' ▲' + df : df <= -6 ? ' <span class="good" title="공개 빅보드보다 ' + (-df) + '순위 늦게 뽑힘">▼' + (-df) + ' 늦은 지명</span>' : df <= -3 ? ' ▼' + (-df) : '';   /* 지명 당일 빅보드 대비(2026-12-19: 나중 재평가의 스틸·버스트와 헷갈리지 않게 한국어로) */

// ── 스카우트 ──
const scoutProfile = c => c.spec ? `<div class="small muted">전문 ${SPEC_KO[c.spec]} · 강점 ${strengthTxt(c)} · 성향 ${BIAS_KO[c.bias]} · 경력 ${esc(expTxt(c))}</div>` : '';
function prospectModal(id) {
  const cls = (G.draft && G.phase === 'draft' ? G.draft.cls : G.scout) || [], p = cls.find(x => x.id === +id); if (!p) return '';
  ensureScoutTraits(); const L = (G.sreps[p.id] || []).slice().reverse(), cur = curReports(p), sp = repSplit(p), can = scoutCls() && scoutCls().includes(p);
  const card = (r, old) => { const c = G.scouts.find(x => x.id === r.sid); return `<div class="card" style="margin-top:8px${old ? ';opacity:.6' : ''}"><div><b>${esc(r.nm)}</b> <span class="gold small">${stars(r.gr)}</span> <span class="small muted">${SPEC_KO[r.spec]} 전문 · 성향 ${BIAS_KO[r.bias]}${old ? ' · ' + (c ? '이전 보고서(과거 관측)' : '퇴사한 스카우트의 보고서') : ''}</span></div>
    <div class="small mt-4"><b>관찰</b> ${esc(r.how)} ${r.n}경기 · ${r.d} 기준</div><div class="small"><b>의견</b> ${esc(repOpinion(r))}</div><div class="small muted">이 스카우트의 추정 범위: 현재 기량 ${rng1(r.est, r.sdN)} · 상한 ${rng1(r.ceil, r.sdC)}</div></div>`; };
  const pend = G.sreq.filter(q => q.pid === p.id).map(q => { const nm = (G.scouts.find(c => c.id === q.sid) || {}).name; return nm ? nm + (q.gm ? ` (${q.gm.txt} 직관)` : '') : ''; }).filter(Boolean);
  const pend2 = G.sreq.filter(q => q.pid !== p.id && q.gm && q.gm.ids.includes(p.id)).map(q => { const nm = (G.scouts.find(c => c.id === q.sid) || {}).name; return nm ? `${nm} (${q.gm.txt})` : ''; }).filter(Boolean);
  const gm = can && typeof scoutGame === 'function' ? scoutGame(p) : null, gmO = gm ? gm.ids.filter(i => i !== p.id).length : 0;   /* 시즌 중이면 파견 = 그 후보의 다음 경기 직관 */
  return `<div class="modal wide pcard">${summaryHeader({ kicker: `${seasonLabel()} 드래프트 후보 · ${posKo(p)} · ${p.age}세 · ${regOf(p)}${p.cty && !p.pros ? ' · ' + esc(p.cty) : ''} · 공개 빅보드 ${cls.indexOf(p) + 1}위`, title: esc(p.name), sub: ARCH_KO[p.arch] || p.arch,
    chips: [`우리 평가 (종합) 현재 ${gradeTxt(ovrRng(p), grL(o2k(obsV(p))))} · 상한 <b>${ceilShow(p)}</b>`, `근거: 현재 보고서 ${cur.length}건 + 공개 정보${cur.length ? '' : ' (담당 스카우트 없음 — 추가 관찰 필요)'}`] })}
  ${p.pros ? `<div class="small muted mt-6">실존 유망주 · ${esc(p.pros.col)}(${esc(p.pros.lg)})${p.pros.ht ? ' · ' + p.pros.ht + 'cm' : ''}${p.pros.cty ? ' · ' + esc(p.pros.cty) : ''}${p.pros.mk ? ` · 모의 드래프트 합의 ${p.pros.mk}위 (${esc(D27_SRC)})` : ''} — 능력치는 스카우팅 추정</div>` : ''}
  ${sp ? `<div class="small bad mt-8">${esc(sp.txt)}</div>` : ''}${typeof pstText === 'function' ? pstText(p) : ''}
  <div class="mt-6">${cur.map(r => card(r, false)).join('')}${L.filter(r => !cur.includes(r)).map(r => card(r, true)).join('')}${!L.length ? '<div class="scrow empty">아직 우리 스카우트 보고서가 없습니다.</div>' : ''}</div>
  <div class="card mt-10"><h3>추가 관찰 요청 <span class="r">${gm ? '시즌 중 경기 직관' : `약 ${TRIP_DAYS}일 소요`} · 스카우트당 시즌 ${TRIP_MAX}회</span></h3>${gm ? `<div class="small mb-10">파견하면 <b>${esc(gm.txt)}</b> 경기를 직접 봅니다. 경기 다음 날 소식함으로 보고가 옵니다${gmO ? ` · 같은 경기에 뛰는 후보 ${gmO}명도 함께 관찰` : ''}.</div>` : ''}${!can ? '<div class="scrow empty">드래프트 기간에는 파견할 수 없습니다.</div>' : G.scouts.map(c => { const busy = G.sreq.some(q => q.sid === c.id); return `<div class="scrow"><div><b>${c.name}</b> <span class="gold small">${stars(c.grade)}</span>${scoutProfile(c)}</div><button class="btn s" data-a="sobs" data-v="${p.id}" data-k="${c.id}" ${busy || (c.trips || 0) >= TRIP_MAX ? 'disabled' : ''}>${busy ? '파견 중' : '파견'}</button></div>`; }).join('')}${pend.length ? `<div class="small gold mt-6">관찰 중: ${pend.join(', ')}</div>` : ''}${pend2.length ? `<div class="small muted mt-6">다른 후보 직관 때 함께 볼 예정: ${pend2.join(', ')}</div>` : ''}
  <div class="small dim mt-6">추가 관찰은 그 스카우트의 오차를 줄이지만 미래를 확정하지는 않습니다. 성향에 따른 쏠림은 남습니다.</div></div>${typeof cmbCard === 'function' ? cmbCard(p) : ''}${typeof wkCard === 'function' ? wkCard(p) : ''}
  <div class="row"><button class="btn" data-a="close">닫기</button></div></div>`;
}
function pageScout() {
  G.flags.scoutLook = true; const t = tab('scout', 'cls');
  const tabs = [['cls', '드래프트 후보'], ['ncaa', '대학 리그'], ['ol', '해외 리그'], ['team', `스카우트팀 (${G.scouts.length}/${SCOUT_MAX})`]];
  return `<div class="sub">${tabs.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="tab" data-v="scout" data-s="${k}">${l}</button>`).join('')}<span class="info">${uncoveredRegions().length ? `<span class="bad">⚠ 미담당 지역 ${uncoveredRegions().length}곳</span>` : '모든 지역 담당 배치 완료'}</span></div>` + (t === 'cls' ? scoutClass() : t === 'ncaa' && typeof clPage === 'function' ? clPage() : t === 'ol' && typeof olPage === 'function' ? olPage() : scoutTeam());
}
const stars = g => '★'.repeat(g) + '<span class="dim">' + '★'.repeat(5 - g) + '</span>';
function scoutTeam() {
  const cost = scoutCost(), RS = scoutRegionStats();
  return `<div class="grid g2"><div class="card"><h3>우리 스카우트 <span class="r">인건비 ${mon(cost)}${typeof ownerTripSp === 'function' && ownerTripSp() ? ' + 파견비 ' + mon(ownerTripSp()) : ''} / 운영 예산 ${mon(scoutBudget())}</span></h3>
  <div class="bar ${cost + (typeof ownerTripSp === 'function' ? ownerTripSp() : 0) > scoutBudget() * .9 ? 'gold' : ''}" style="margin:2px 0 12px"><i style="width:${Math.min(100, (cost + (typeof ownerTripSp === 'function' ? ownerTripSp() : 0)) / scoutBudget() * 100)}%"></i></div>
  ${G.scouts.map(c => `<div class="scrow"><div><b>${c.name}</b> <span class="gold small">${stars(c.grade)}</span><div class="small muted">${mon(c.sal)} · 잔여 ${c.years}년${G.sreq && G.sreq.some(q => q.sid === c.id) ? ' · <span class="gold">파견 중</span>' : ''} · 파견 ${c.trips || 0}/${TRIP_MAX}</div>${scoutProfile(c)}</div>
   <select data-a="sassign" data-v="${c.id}"><option value="">미배치</option>${REGIONS.map(r => `<option ${c.reg === r ? 'selected' : ''}>${r}</option>`).join('')}</select><button class="btn s d" data-a="sfire" data-v="${c.id}">해지</button></div>`).join('') || '<div class="scrow empty">스카우트가 없습니다.</div>'}
  ${Array(Math.max(0, SCOUT_MAX - G.scouts.length)).fill('<div class="scrow empty">빈자리 — 아래 후보에서 영입</div>').join('')}
  <div class="small muted mt-10">한 지역에 스카우트를 여러 명 붙이면 오차가 계속 줄지만 효과는 점점 작아집니다(등급 합계 기준). 담당이 없는 지역은 오차가 25% 커집니다. 노이즈는 스카우트·선수별로 고정이라 재배치로 결과를 다시 뽑을 수 없습니다. 전문 포지션 후보는 더 정확히 보고, 담당 경력이 쌓일수록 그 지역 정보망이 넓어집니다. 성향(쏠림)은 관찰을 늘려도 사라지지 않습니다.</div></div>
  <div class="card"><h3>지역별 정확도 <span class="r">현재 시점 우리 평가의 평균 범위(±OVR)</span></h3><table><tr><th>지역</th><th class="r">후보</th><th>담당</th><th class="r">평균 오차</th></tr>${RS.map(s => `<tr><td>${s.r}</td><td class="r">${s.n}</td><td class="small">${s.sc.length ? s.sc.map(c => c.name + ' ' + '★'.repeat(c.grade)).join('<br>') : '<span class="bad">⚠ 미담당</span>'}</td><td class="r"><b>±${s.err.toFixed(1)}</b></td></tr>`).join('')}</table>
  <div class="small muted mt-8">시즌이 진행될수록 모든 지역의 오차가 함께 줄어듭니다. 고교·프렙 후보는 어려서 원래 불확실성이 큽니다.</div></div></div>
  <div class="card mt-12"><h3>영입 후보 <span class="r">오프시즌마다 갱신 · 정원 ${G.scouts.length}/${SCOUT_MAX}</span></h3><table class="mrows"><tr><th>이름</th><th>등급</th><th>특징</th><th class="r">연봉</th><th class="r">계약</th><th></th></tr>${G.scoutPool.map(c => `<tr><td class="nm"><b>${c.name}</b></td><td class="gold">${stars(c.grade)}</td><td class="wr full">${scoutProfile(c)}</td><td class="r" data-l="연봉">${mon(c.sal)}</td><td class="r" data-l="계약">${c.years}년</td><td class="r"><button class="btn s p" data-a="shire" data-v="${c.id}">영입</button></td></tr>`).join('') || '<tr><td class="muted">후보가 없습니다.</td></tr>'}</table></div>${typeof dhScoutCard === 'function' ? dhScoutCard() : ''}`;
}
function scoutClass() {
  const cls = G.draft && G.phase === 'draft' ? G.draft.cls : G.scout; if (!cls) return `<div class="card"><h3>드래프트 후보</h3><div class="scrow empty">다음 드래프트 후보 클래스는 프리시즌이 시작되면 공개됩니다.</div><div class="row mt-8">${btn('지난 드래프트 결과 보기', 'mlink', { s: 1, k: 'page', v: 'league:draft' })}</div></div>`;
  const unc = uncoveredRegions();
  return `${typeof cmbSummary === 'function' ? cmbSummary() : ''}${typeof wkSummary === 'function' ? wkSummary() : ''}<div class="card"><h3>${seasonLabel()} 드래프트 클래스${typeof clsLabel === 'function' && clsLabel(cls) ? ` <span class="gold small">${clsLabel(cls)}</span>` : ''} <span class="r">상위 40명 · 오차는 담당 스카우트와 시점에 따라 달라집니다</span></h3>
  <div class="small muted mb-10">이름을 누르면 스카우트별 보고서와 추가 관찰 요청 화면이 열립니다. 「BB」는 다른 구단이 보는 공개 빅보드 순위 — 우리 평가와 다르면 <b class="gold">스틸 후보</b>(저평가) 또는 <b class="bad">거품 의심</b>입니다. ⚠ 표시는 담당 스카우트가 없는 지역입니다.</div>
  <div class="oa"><table class="mrows"><tr><th>BB</th><th>이름</th><th>포지션·유형</th><th>지역</th><th class="small">시즌 기록</th><th class="r">나이</th><th class="r">현재</th><th class="r">상한</th><th class="r">우리 순위</th><th>보고</th><th>메모</th></tr>${(() => { const by = cls.slice().sort((a, b) => (.5 * b.estCeil + .5 * b.est) - (.5 * a.estCeil + .5 * a.est)); return cls.slice(0, 40).map((p, i) => { const mr = by.indexOf(p) + 1, df = (i + 1) - mr, rg = regOf(p); const nr = curReports(p).length, sp = nr > 1 && repSplit(p); return `<tr><td class="dim">${i + 1}${typeof mkTag === 'function' ? mkTag(p) : ''}</td><td class="clk nm" data-a="prospect" data-v="${p.id}"><b>${p.name}</b>${p.bust === p.draftYear ? ' <span class="bad small">버스트 우려</span>' : ''}${p.eeBack ? ' <span class="muted small">복귀</span>' : ''}${p.clFrom && p.clY === p.draftYear ? ' <span class="muted small" title="4월 이적 포털로 학교를 옮김">이적</span>' : ''}</td><td class="muted small">${posKo(p)} · ${ARCH_KO[p.arch] || p.arch}</td><td class="small ${unc.includes(rg) ? 'bad' : 'muted'}">${unc.includes(rg) ? '⚠ ' : ''}${rg}</td><td class="small" data-l="기록">${typeof pstText === 'function' ? pstText(p, 1) : ''}</td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="현재"><b>${ovrRng(p)}</b></td><td class="r" data-l="상한"><b>${ceilShow(p)}</b></td><td class="r" data-l="우리 순위">${mr}</td><td class="small">${nr ? nr + '건' : '<span class="dim">공개 정보뿐</span>'}${sp ? ' <span class="bad">엇갈림</span>' : ''}${typeof wkStatusWord === 'function' && wkStatusWord(p.id) ? `<div class="${wkEntry(p.id).st === 'no' ? 'bad' : 'gold'}">${wkStatusWord(p.id)}</div>` : ''}</td><td class="small">${df >= 8 ? '<span class="gold">저평가 스틸 후보</span>' : df <= -8 ? '<span class="bad">거품 의심</span>' : ''}${typeof cmbMemo === 'function' && cmbMemo(p) ? `<div>${cmbMemo(p)}</div>` : ''}</td></tr>`; }).join(''); })()}</table></div></div>`;
}

// ── 리그 ──
function pageLeague() {
  const t = tab('league', G.phase === 'reg' ? 'stand' : 'hist'), tabs = [['stand', '순위'], ['sched', '일정·결과'], ['stats', '기록'], ['po', '플레이오프'], ['prk', '파워 랭킹'], ['cup', 'NBA 컵'], ['asw', '올스타 주말'], ['awd', '수상'], ['atr', '역대 기록'], ['hist', '역대·어워드'], ['draft', '드래프트'], ['news', '뉴스 허브'], ['rumor', '소문·보도'], ['front', '구단 방향']]; let b = '';
  if (t === 'stand') b = G.S ? `<div class="grid g2">${['E', 'W'].map(c => `<div class="card"><h3>${c === 'E' ? '동부' : '서부'}</h3><table><tr><th></th><th>팀</th><th class="r">승-패</th><th class="r">승률</th><th class="r">전력</th></tr>${standings(c).map((tt, i) => `<tr class="clk ${tt === me() ? 'me' : ''} ${i === 7 ? 'cut' : ''}" data-a="team" data-v="${tt}"><td class="dim">${i + 1}</td><td>${logo(tt, 'sm')} ${TEAMS[tt][1]}</td><td class="r">${G.S.rec[tt][0]}-${G.S.rec[tt][1]}</td><td class="r muted">${(G.S.rec[tt][0] / Math.max(1, G.S.rec[tt][0] + G.S.rec[tt][1])).toFixed(3).slice(1)}</td><td class="r muted">${ratingEst(tt).toFixed(1)}</td></tr>`).join('')}</table></div>`).join('')}</div>` : '<div class="card muted">시즌이 시작되면 표시됩니다.</div>';
  else if (t === 'sched') b = `${typeof timelineCard === 'function' ? timelineCard() : ''}${typeof calendarCard === 'function' ? calendarCard() : ''}${typeof rpListCard === 'function' ? rpListCard() : ''}<div class="card"><h3>우리 경기 결과</h3>${G.userLog.length ? `<table>${G.userLog.slice().reverse().map(g => { const home = g.h === me(), opp = home ? g.a : g.h, mf = home ? g.ph : g.pa, of = home ? g.pa : g.ph; return `<tr class="clk" data-a="box" data-v="${g.day}"><td class="dim">${g.day + 1}</td><td class="${mf > of ? 'good' : 'bad'}"><b>${mf > of ? '승' : '패'}</b></td><td>${home ? 'vs' : '@'} ${teamName(opp)}</td><td class="r">${mf} : ${of}</td><td class="muted small">경기센터 ›</td></tr>`; }).join('')}</table>` : '<div class="scrow empty">경기가 없습니다.</div>'}</div>`;
  else if (t === 'cup') b = typeof cupHtml === 'function' ? cupHtml() : '';
  else if (t === 'prk') b = typeof prkHtml === 'function' ? prkHtml() : '';
  else if (t === 'asw') b = typeof aswHtml === 'function' ? aswHtml() : '';
  else if (t === 'stats') b = G.S ? statsHtml() : '<div class="card muted">시즌 기록이 없습니다.</div>';
  else if (t === 'po') b = G.po ? `<div class="card"><h3>${seasonLabel()} 플레이오프</h3>${piHtml(false)}${G.po.series.map((s, i) => [s, i]).filter(([s]) => poShownOK(s.round)).map(([s, i]) => `<div class="clk" data-a="series" data-v="${i}" style="padding:5px 0;${[s.w, s.l, s.a, s.b].includes(me()) ? 'color:var(--gold)' : ''}">${G.po.rounds[s.round]} · ${s.c !== '-' ? (s.c === 'E' ? '동부' : '서부') + ' · ' : ''}${s.live ? `<b>${TEAMS[s.a][1]}</b> ${s.wa}-${s.wb} <b>${TEAMS[s.b][1]}</b> <span class="small gold">진행 중</span>` : `<b>${TEAMS[s.w][1]}</b> def. ${TEAMS[s.l][1]} ${s.x}-${s.y}`}${typeof poTags === 'function' ? poTags(s).map(z => ` <span class="tag">${z}</span>`).join('') : ''} <span class="muted small">시리즈 ›</span></div>`).join('') || '<div class="scrow empty">진행하면 공개됩니다.</div>'}</div>` : '<div class="card muted">플레이오프 전입니다.</div>';
  else if (t === 'hist') b = `<div class="grid g2"><div class="card"><h3>우리 시즌 기록</h3><table><tr><th>시즌</th><th class="r">성적</th><th>결과</th><th>구단주 반응</th></tr>${G.hist.map(h => `<tr><td>${h.label}${h.t != null && h.t !== me() ? ` <span class="muted small">(${ABBR[h.t]})</span>` : ''}</td><td class="r">${h.W}-${h.L}</td><td>${h.champ ? '🏆 우승' : h.po ? ['1라운드', '2라운드', '컨퍼런스 파이널', '파이널'][Math.min(3, h.round)] + ' 탈락' : '플레이오프 실패'}</td><td class="${h.dOwner >= 2 ? 'good' : h.dOwner <= -2 ? 'bad' : 'muted'}">${dWords(h.dOwner)}</td></tr>`).join('') || '<tr><td class="muted">기록이 없습니다.</td></tr>'}</table></div>
  <div class="card"><h3>역대 우승 · 어워드</h3>${G.champs.map(c => `<div>${c.y} <b>${TEAMS[c.t][1]}</b></div>`).join('') || '<div class="scrow empty">아직 없습니다.</div>'}${G.awardsLast ? '<h3 class="mt-14">직전 시즌 어워드</h3>' + Object.entries(G.awardsLast).map(([k, id]) => { const p = id && findPlayer(id); return p ? `<div>${k}: <b>${p.name}</b> <span class="dim">(${p.team != null ? ABBR[p.team] : 'FA'})</span>${G.awardsLine && G.awardsLine[k] ? ` <span class="small muted">${G.awardsLine[k]}</span>` : ''}</div>` : ''; }).join('') : ''}${G.retired && G.retired.length ? `<h3 class="mt-14">최근 은퇴</h3><div class="small">${G.retired.slice(-12).reverse().join(' · ')}</div>` : ''}</div></div>`;
  else if (t === 'awd') b = typeof awvPage === 'function' ? awvPage() : '';
  else if (t === 'atr') b = typeof atPage === 'function' ? atPage() : '';
  else if (t === 'draft') b = typeof dhPage === 'function' ? dhPage() : '';
  else if (t === 'rumor') b = typeof rumorPage === 'function' ? rumorPage() : '';
  else if (t === 'front') b = typeof glFrontHtml === 'function' ? glFrontHtml() : '';
  else b = `<div class="card"><h3>뉴스 허브</h3><ul class="news">${G.news.slice(-80).reverse().map(n => `<li><span class="d">${n.d.slice(2)}</span><span class="${n.kind}">${esc(n.txt)}</span></li>`).join('')}</ul></div>`;
  return `<div class="sub">${tabs.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="tab" data-v="league" data-s="${k}">${l}</button>`).join('')}</div>${b}`;
}
function statsHtml() {
  const pl = allPlayers().filter(p => p.ss && p.ss.g >= 10); const cat = (n, f, d = 1) => `<div class="card"><h3>${n}</h3><table>${pl.slice().sort((a, b) => f(b) - f(a)).slice(0, 8).map((p, i) => `<tr class="clk ${p.team === me() ? 'me' : ''}" data-a="player" data-v="${p.id}"><td class="dim">${i + 1}</td><td>${p.name} <span class="dim small">${ABBR[p.team]}</span></td><td class="r"><b>${f(p).toFixed(d)}</b></td></tr>`).join('')}</table></div>`;
  return `<div class="grid g3">${cat('득점', p => p.ss.pts / p.ss.g)}${cat('리바운드', p => p.ss.reb / p.ss.g)}${cat('어시스트', p => p.ss.ast / p.ss.g)}</div>`;
}

// ── 재정 / 구단주 / 시스템 ──
function tpeCard() {   /* 트레이드 예외(cba.js tpe*) */
  if (typeof tpeList !== 'function') return ''; const L = tpeList(me()), k = price(G.year), pay = payroll(me());
  return `<div class="card"><h3>트레이드 예외(TPE) <span class="r">${L.length}개 · 합계 ${mon(L.reduce((a, x) => a + x.left, 0))}</span></h3>${L.length ? `<table>${L.map(x => `<tr><td>${esc(x.from)}</td><td class="r">${mon(x.left)}${x.left < x.amt - 1e-6 ? ` <span class="dim small">/ ${mon(x.amt)}</span>` : ''}</td><td class="small">${x.d} 생성 · ${tpeExpTxt(x)}까지${x.snt ? ' · S&T' : ''}${!tpeUsable(x, pay) ? ' · <span class="hot">지금 페이롤로는 사용 불가</span>' : ''}</td><td class="r">${btn('포기', 'tpex', { s: 1, d: 1, v: x.id })}</td></tr>`).join('')}</table>` : '<div class="scrow empty">보유한 TPE가 없습니다.</div>'}
  <div class="small muted mt-8">캡 위 팀이 선수를 보내고 연봉을 덜 받으면 생깁니다. 1년 안에 받는 연봉 합이 남은 금액(1차 에이프런 아래면 +${mon(.25 * k)}) 안인 트레이드에서 매칭 없이 흡수하고, 남은 금액은 계속 씁니다. 다른 예외·선수 연봉과 합칠 수 없고 FA 서명에는 못 씁니다. 거래 뒤 1차 에이프런 위면 지난 리그 해 TPE는 못 쓰고, 사인 앤 트레이드 TPE는 2차 에이프런 위면 못 씁니다. 보유 중에는 캡 공간 계산에 잡힙니다(포기하면 풀림).</div></div>`;
}
function lbCard() {   /* 단체협약(CBA) 현황 — labor.js */
  const v = typeof lbView === 'function' ? lbView() : null; if (!v) return ''; const r = v.r, h = v.hist[v.hist.length - 1];
  return `<div class="card"><h3>단체협약(CBA) <span class="r">${esc(v.st)}</span></h3><table><tr><td>현재 협약</td><td class="r">${esc(v.name)} · ${v.from} ~ ${v.to}</td></tr><tr><td>탈퇴 가능</td><td class="r">${v.opt} 시즌 뒤</td></tr><tr><td>선수 몫(BRI)</td><td class="r">${r.bri}%</td></tr><tr><td>맥스 비율</td><td class="r">${r.maxP.map(x => Math.round(x * 100) + '%').join(' / ')}</td></tr><tr><td>드래프트 나이 · 수상 최소 경기</td><td class="r">${r.age}세 · ${r.g65}경기</td></tr></table>${h ? `<div class="small muted mt-8">지난 협상(${esc(h.at)}): ${esc(h.L.join(' · '))}</div>` : ''}<div class="small muted mt-8">만료 3년 전부터 협상 소식이 나오고, 탈퇴 가능 시즌 12월 중순에 탈퇴 여부가 정해집니다. 협상이 깨지면 직장 폐쇄로 트레이드·FA·재계약이 멈출 수 있습니다.</div></div>`;
}
function financeCap() {
  const pay = payroll(me()), k = price(G.year), L = [['샐러리캡', P.CAP], ['럭셔리 택스', P.TAX], ['1차 에이프런', P.AP1], ['2차 에이프런', P.AP2]];
  return `<div class="grid g2"><div class="card"><h3>페이롤 vs 기준선</h3>${payBar(pay)}<table>${L.map(([n, v]) => `<tr><td>${n}</td><td class="r">${mon(v * k)}</td><td class="r ${pay > v * k ? 'bad' : 'good'}">${pay > v * k ? '+' : ''}${mon(pay - v * k)}</td></tr>`).join('')}<tr><td><b>우리 페이롤</b></td><td class="r"><b>${mon(pay)}</b></td><td></td></tr>${typeof ensureOwner === 'function' && ensureOwner() ? `<tr><td>구단주 승인 상한</td><td class="r">${mon(G.ob.pay)}</td><td class="r ${pay > G.ob.pay + 1e-9 ? 'bad' : 'good'}">${pay > G.ob.pay + 1e-9 ? '+' : ''}${mon(pay - G.ob.pay)}</td></tr>` : ''}</table></div>
  <div class="card"><h3>예외조항 (2026-27 기준 × 물가)</h3><table>${(() => { const F = excFree(me()), L = excLed(me()), lv = (u, a) => u > 1e-6 ? `남은 ${mon(a)}` : '사용 가능'; return `<tr><td>NT-MLE</td><td class="r">${mon(P.NTMLE * k)}</td><td class="muted small">${F.room ? '캡 공간을 써서 못 씀' : `${lv(L.mle, F.nt)} · 최대 4년 · 서명 뒤 1차 에이프런 이하(하드캡)`}</td></tr><tr><td>Taxpayer MLE</td><td class="r">${mon(P.TPMLE * k)}</td><td class="muted small">${F.room ? '캡 공간을 써서 못 씀' : `1·2차 에이프런 사이 팀 · 최대 2년 · MLE와 한 묶음(남은 ${mon(F.tp)})`}</td></tr><tr><td>BAE</td><td class="r">${mon(P.BAE * k)}</td><td class="muted small">${F.room ? '캡 공간을 써서 못 씀' : F.bae > 1e-6 ? `${lv(L.bae, F.bae)} · 최대 2년 · 2년에 한 번 · 1차 에이프런 이하` : L.bae > 0 ? '올해 다 씀' : '지난해에 써서 올해는 못 씀'}</td></tr><tr><td>Room</td><td class="r">${mon(P.RMLE * k)}</td><td class="muted small">${F.room ? `${lv(L.rm, F.rm)} · 최대 3년` : '캡 공간을 쓴 팀만'}</td></tr>`; })()}<tr><td>최저 연봉</td><td class="r">${mon(MIN_SC[0] * k)}~${mon(MIN_SC[10] * k)}</td><td class="muted small">경력별 · 3년+ 1년 계약은 캡 ${mon(MIN_SC[2] * k)}</td></tr></table></div></div><div class="mt-12">${deadCard()}</div><div class="mt-12">${tpeCard()}</div><div class="mt-12">${lbCard()}</div><div class="mt-12">${contractsHtml()}</div>`;
}
function ownerBudgetCard() {
  const o = ensureOwner(); if (!o) return ''; const pay = payroll(me()), k = price(G.year), tax = P.TAX * k, st = ownerStanceText(), open = G.convs && G.convs.find(c => c.topic === 'budget' && c.st !== 'closed');
  const prom = o.prom.slice(-3).reverse().map(q => `<tr><td>${q.y === G.year ? '이번 시즌' : seasonLabel(q.y)}</td><td>${q.wins}승 이상 약속</td><td class="r ${q.st === 'kept' ? 'good' : q.st === 'broken' ? 'bad' : ''}">${{ open: '진행 중', kept: '이행', broken: '불이행', void: '무효' }[q.st]}${q.W != null ? ' (' + q.W + '승)' : ''}</td></tr>`).join('');
  return `<div class="card span-all"><h3>구단주 예산 <span class="r"><button class="btn s p" data-a="obtalk">${open ? '진행 중인 면담 계속' : `예산 면담 요청 (${o.n}/${OWN_MEET})`}</button></span></h3>
  <div class="grid g2"><div><table><tr><td>페이롤 상한</td><td class="r"><b>${mon(o.pay)}</b></td><td class="r ${pay > o.pay + 1e-9 ? 'bad' : 'good'}">현재 ${mon(pay)} · 여유 ${mon(o.pay - pay)}</td></tr>
  <tr><td>사치세 라인</td><td class="r">${mon(tax)}</td><td class="r muted small">${o.pay > tax ? '상한이 라인 위 — 초과분은 시즌 말 신뢰에 반영' : '상한이 라인 아래'}</td></tr>
  <tr><td>스카우트 운영 예산</td><td class="r"><b>${mon(o.scout)}</b></td><td class="r muted small">인건비 ${mon(scoutCost())} + 파견비 ${mon(o.tripSp)}</td></tr>
  <tr><td>시설·의료 투자 예산</td><td class="r"><b>${mon(o.inv)}</b></td><td class="r muted small">집행 ${mon(o.invSp)}</td></tr></table>
  <div class="small muted mt-8">예산 승인은 CBA 합법 여부와 별개입니다. 상한을 넘기는 영입·재계약·트레이드는 막히며, 증액은 면담으로 요청합니다(시즌당 ${OWN_MEET}회). ${st ? '<br><b>관측된 입장</b>: ' + esc(st) : '<br>구단주의 성향은 면담에서 들은 말로만 알 수 있습니다.'}</div></div>
  <div>${prom ? `<table>${prom}</table>` : '<div class="scrow empty">성과 약속 기록 없음</div>'}<table class="mt-8">${o.log.slice(-6).reverse().map(l => `<tr><td class="muted small">${l.d}</td><td class="small">${esc(l.text)}</td></tr>`).join('')}</table></div></div></div>`;
}
const sgn = x => (x >= 0 ? '+' : '−') + mon(Math.abs(x));
function financeBooks() {
  const f = ensureFin(), live = G.phase === 'reg' || G.phase === 'pre' || G.phase === 'off' ? finEstimate() : null, H = f.hist.slice().reverse(), inj = finInjStat();
  const rows = (st, lab) => `<table><tr><th>${lab}</th><th class="r">금액</th></tr><tr><td colspan="2" class="muted small">수입</td></tr>${[['gate', '입장권(가격·관중 반영)'], ['tv', '중계권'], ['spon', '스폰서'], ['oth', '굿즈·기타'], ['po', '플레이오프'], ['dist', '택스 분배금'], ['trc', '트레이드 현금(받은 돈 − 보낸 돈)']].map(([k, n]) => `<tr><td>${n}</td><td class="r">${(st.rev[k] || 0) < 0 ? '−' + mon(-st.rev[k]) : mon(st.rev[k] || 0)}</td></tr>`).join('')}<tr><td><b>수입 합계</b></td><td class="r"><b>${mon(st.R)}</b></td></tr>
    <tr><td colspan="2" class="muted small">지출</td></tr>${[['pay', '선수 페이롤(시즌 평균)'], ['dead', '데드캡(방출·바이아웃 잔여)'], ['tax', '럭셔리 택스'], ['ops', '운영비(경기장·이동·일반 직원)'], ['staff', '코칭·의료 스태프(급여·개인 트레이너·해임 잔여)'], ['fac', '시설 유지비'], ['scout', '스카우트(인건비+파견)'], ['capex', '시설 투자(공사비)'], ['e10', 'Exhibit 10 방출 장려금'], ['osb', '해외 바이아웃(EIPPA 한도 구단 부담)'], ['floor', '샐러리 플로어 미달금(리그 납부)']].map(([k, n]) => `<tr><td>${n}</td><td class="r">${mon(st.exp[k] || 0)}</td></tr>`).join('')}<tr><td><b>지출 합계</b></td><td class="r"><b>${mon(st.X)}</b></td></tr>
    <tr><td><b>손익</b></td><td class="r ${st.net >= 0 ? 'good' : 'bad'}"><b>${sgn(st.net)}</b> <span class="small">(${(st.m * 100).toFixed(1)}%)</span></td></tr></table>`;
  const last = H[0];
  return `${typeof tixHtml === 'function' ? tixHtml() : ''}<div class="grid g2"><div class="card"><h3>${seasonLabel()} 시즌 예상 <span class="r small muted">현재 성적·페이롤 기준 전체 시즌 추정 · 플레이오프·택스 분배금은 시즌 말 확정</span></h3>${live ? rows(live, '항목') : ''}
  <div class="small muted mt-8">수입 규모·시장 규모 지수는 설계 추정값이며 실측이 아닙니다. 택스 요율·분배는 룰 문서(CBA 요율표) 기준입니다. 투자 공사비는 착공 시즌의 지출로 잡습니다.</div></div>
  <div class="card"><h3>재정 등급 ${last ? `<span class="r"><b class="${['AAA', 'AA'].includes(last.grade) ? 'good' : last.grade === 'A' ? '' : 'bad'}">${last.grade} · ${FIN_GRADE_KO[last.grade]}</b></span>` : ''}</h3>
  ${H.length ? `<table><tr><th>시즌</th><th class="r">수입</th><th class="r">지출</th><th class="r">손익</th><th class="r">등급</th></tr>${H.map(h => `<tr><td>${h.label}</td><td class="r">${mon(h.R)}</td><td class="r">${mon(h.X)}</td><td class="r ${h.net >= 0 ? 'good' : 'bad'}">${sgn(h.net)}</td><td class="r">${h.grade}</td></tr>`).join('')}</table>` : '<div class="muted">아직 정산된 시즌이 없습니다. 시즌이 끝나면 확정 원장과 등급이 기록됩니다.</div>'}
  <div class="small muted mt-8">등급: AAA(지출 대비 +20% 이상) · AA(+5%~) · A(−10%~+5%) · B(−25%~−10%) · C(−25% 이하). B·C는 구단주의 페이롤 상한·시설 투자 예산을 줄이고, AAA는 여유를 줍니다. 구단주 신뢰에도 매 시즌 반영됩니다.</div>
  <h3 class="mt-14">최근 원장</h3><table>${f.led.slice(-8).reverse().map(l => `<tr><td class="muted small">${l.d}</td><td class="small">${esc(l.text)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">기록 없음</td></tr>'}</table>
  <div class="small muted mt-8">관측: 이번 시즌 ${inj.days}경기일 동안 우리 팀 부상 결장 ${inj.me}선수-경기 · 리그 평균 ${inj.lg.toFixed(0)} (30개 팀, ${seasonLabel()} 현재까지 집계)</div></div>${leagueTaxCard()}</div>`;
}
function leagueTaxCard() {   // 공개 정보만: 각 구단 페이롤과 택스 라인 (등급·예산·시설은 비공개)
  const line = P.TAX * price(G.year), L = [...Array(30).keys()].map(t => [t, payroll(t)]), over = L.filter(x => x[1] > line).sort((a, b) => b[1] - a[1]), non = L.length - over.length;
  const pool = over.reduce((a, [t, p]) => a + taxOf(p, t === me() ? finRepeater() : finRepeaterAI(t)), 0);
  return `<div class="card span-all"><h3>리그 택스 현황 <span class="r small muted">공개 페이롤 기준 · 지금 정산한다면</span></h3>${over.length ? `<table><tr><th>구단</th><th class="r">페이롤</th><th class="r">초과</th><th class="r">예상 택스</th></tr>${over.slice(0, 10).map(([t, p]) => `<tr class="${t === me() ? 'sel' : ''}"><td>${TEAMS[t][1]}</td><td class="r">${mon(p)}</td><td class="r">${mon(p - line)}</td><td class="r">${mon(taxOf(p, t === me() ? finRepeater() : finRepeaterAI(t)))}</td></tr>`).join('')}</table>` : '<div class="scrow empty">택스 라인을 넘긴 구단이 없습니다.</div>'}
  <div class="small muted mt-6">납부 ${over.length}개 구단 · 택스 풀 ${mon(pool)}의 50%를 비납세 ${non}개 구단이 균등 분배(약 ${mon(non ? pool * .5 / non : 0)}). 다른 구단의 재정 등급·예산 한도·시설 수준은 공개되지 않습니다. 재정이 어려운 구단은 급여 덤프에 적극적이고 증액에는 소극적인 경향이 있다고 알려져 있습니다.</div></div>`;
}
// ── 직원·훈련 (staff.js) — 역량 수치는 공개하지 않는다: 유형·경력·리그 평판(말)·관측 기록만 ──
function pageStaff() {
  ensureStaff(); const t = tab('staff', 'crew'), tabs = [['crew', '코칭·의료 스태프'], ['tac', '전술·권한'], ['coach', '감독 대화'], ['train', '훈련 계획'], ['inj', '부상·복귀 관리']];
  return `<div class="sub">${tabs.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="tab" data-v="staff" data-s="${k}">${l}</button>`).join('')}</div>${t === 'train' ? staffTrain() : t === 'inj' ? staffInj() : t === 'coach' ? staffCoach() : t === 'tac' ? staffTac() : staffCrew()}`;
}
// ── 전술·권한 (tactics.js) — 적합도·숙련·감독 능력은 말로만 ──
function poPlanCard() {   /* 플레이오프 게임 플랜 (tactics.js poPlan*) — 룰_경기엔진 '플레이오프 전술 조정' */
  if (!['reg', 'po'].includes(G.phase) || typeof poPlanOf !== 'function') return ''; const u = me(), gm = ensureTac().mode === 'gm', x = stfOf(u, 'hc'), N = poNextOpp(u), S = G.S, p = G.poPlan || { lock: false, g7: false, sw2: true };
  if (G.phase === 'po' && !N) return card('플레이오프 게임 플랜', '<div class="small muted">남은 플레이오프 경기가 없습니다.</div>', { mt: 12 });
  const A = N ? poAce(S, N.opp) : null, aceT = A ? `${ABBR[N.opp]} ${esc(A.p.name)}(시즌 평균 ${A.ppg.toFixed(1)}점) — ${poShareWord(A.sh)}` : '상대가 정해지면 상대 득점 1위 선수';
  const items = [['lock', '에이스 잠금', `상대 1옵션 집중 수비: 그 선수 득점 −15%. 한 선수에 기대는 팀일수록 효과가 크고, 득점이 고른 팀 상대로는 수비 집중 소모로 손해. 대상: ${aceT}`],
    ['g7', '7차전 에이스 몰아주기', '7차전 접전에서 확실한 클로저(클러치에 강한 스타)에게 공을 몰아준다(그런 선수가 없으면 오히려 손해)'], ['sw2', '2패 뒤 감독 전술 전환 허용', '시리즈 2패째에 뒤지고 있으면 감독이 다른 공격 전술로 바꾼다(한 시리즈 한 번, 결과는 감독 조정 능력에 달림)']];
  const cp = !gm && N ? poPlanOf(S, u, N.opp) : null;
  const body = gm ? items.map(([k, l, d]) => `<label class="fx g8 my-6"><input type="checkbox" data-a="poplan" data-v="${k}" ${p[k] ? 'checked' : ''}><span><b>${l}</b><br><span class="small muted">${d}</span></span></label>`).join('')
    : `<div class="small">${x ? esc(x.name) + ' 감독이' : '코치진이'} 시리즈마다 정합니다${cp ? ` — ${ABBR[N.opp]}전 계획: ${[cp.lock ? `에이스 잠금(${esc(A.p.name)})` : '에이스 잠금 안 함', cp.g7 ? '7차전 몰아주기' : '7차전 평소대로', '2패 뒤 전술 전환 가능'].join(' · ')}` : ''}.</div><ul class="small muted mt-6">${items.map(([, l, d]) => `<li><b>${l}</b>: ${d}</li>`).join('')}</ul><div class="small mt-6">직접 정하려면 전술 권한을 'GM 직접 지정'으로 바꾸세요.</div>`;
  const dep = `<div class="small mt-8">${x ? esc(x.name) + ' 감독의' : '코치진'} 플레이오프 로테이션: <b>${poDepthWord(poDepth(u))}</b> <span class="dim">(정규시즌 10명 → 플레이오프에서 감독 성향대로 줄임 · 로테이션은 감독 권한)</span></div>`;
  return card(`플레이오프 게임 플랜${N ? ` <span class="small dim">${G.po.rounds[N.r]}${N.gi ? ` ${N.gi}차전 · 시리즈 ${N.live.a === u ? N.live.wa : N.live.wb}-${N.live.a === u ? N.live.wb : N.live.wa}` : ''} vs ${teamName(N.opp)}</span>` : ''}`, `${body}${dep}<div class="small dim mt-8">자동 규칙: 플레이오프 홈 경기는 공격 전술 효과 +3%, 원정은 수비 전술 효과 +3%. 플레이오프는 경기일마다 진행하므로 플랜은 다음 경기 전에 바꿀 수 있습니다(위임 중이면 감독이 시리즈 시작 때 정함). 효과 크기는 설계 추정값입니다.</div>`, { mt: 12 });
}
function staffTac() {
  const u = me(), T = ensureTac(), x = stfOf(u, 'hc'), o = tacOf(u), S = G.S, reg = G.phase === 'reg' && S, C = tacComp(tacRotOf(reg ? S : null, u)), gm = T.mode === 'gm';
  const auth = kv([['선발·로테이션·출전 시간', '감독 <span class="dim small">(GM은 감독 대화 탭에서 요청·직권 지시)</span>'], ['공격·수비 전술·템포', gm ? '<span class="gold">GM 직접 지정</span>' : '감독에게 위임'], ['훈련 포커스·개인 트레이너', 'GM <span class="dim small">(기본: 코치진 재량)</span>'], ['부상 복귀 출전 제한', 'GM'], ['투웨이 콜업', 'GM']]);
  const modeB = `${btn('감독에게 위임', 'tacmode', { s: 1, v: 'coach', p: !gm })} ${btn('GM 직접 지정', 'tacmode', { s: 1, v: 'gm', p: gm })}`;
  const sel = (kind, D) => gm ? `<select data-a="tacsel" data-v="${kind}" aria-label="${kind === 'off' ? '공격 전술' : kind === 'def' ? '수비 전술' : '템포'}">${Object.keys(D).map(s => `<option value="${s}" ${s === o[kind] ? 'selected' : ''}>${D[s]}</option>`).join('')}</select>` : `<b>${D[o[kind]]}</b>`;
  const adapt = ['off', 'def'].filter(k => tacAdapt(u, k) < 1).map(k => k === 'off' ? '공격' : '수비');
  const tbl = (kind, D, TXT) => `<table class="mt-8"><tr><th>${kind === 'off' ? '공격 전술' : '수비 전술'}</th><th>특징</th><th>감독 숙련</th><th>감독 진단(로스터 적합)</th></tr>${Object.keys(D).map(s => `<tr${s === o[kind] ? ' class="hl"' : ''}><td><b>${D[s]}</b>${s === o[kind] ? ' <span class="gold small">사용 중</span>' : ''}</td><td class="small" data-l="특징">${TXT[s]}</td><td data-l="숙련">${x ? mastWords(x, kind, s) : '—'}</td><td data-l="진단">${fitWords(tacFitView(x, u, kind, s, C))} <span class="small dim">${tacWhy(kind, s, C)}</span></td></tr>`).join('')}</table>`;
  const Y = G.year, L = Object.values(T.log).filter(z => z.y === Y), cl = S && S.close && S.close[u];
  const obs = L.length ? `<table class="mt-8"><tr><th>공격 · 수비</th><th class="r">경기</th><th class="r">승패</th><th class="r">평균 득점</th><th class="r">평균 실점</th></tr>${L.map(z => `<tr><td>${TAC_OFF[z.off]} · ${TAC_DEF[z.def]}</td><td class="r" data-l="경기">${z.g}</td><td class="r" data-l="승패">${z.w}-${z.g - z.w}</td><td class="r" data-l="득점">${(z.pf / z.g).toFixed(1)}</td><td class="r" data-l="실점">${(z.pa / z.g).toFixed(1)}</td></tr>`).join('')}</table>` : empty('이번 시즌 경기 기록이 아직 없습니다');
  let nxt = ''; if (reg && S.day < 82) { for (let d = S.day; d < Math.min(82, S.day + 6) && !nxt; d++) { const g = (S.sched[d] || []).find(([h, a]) => h === u || a === u); if (g) { const op = g[0] === u ? g[1] : g[0], oo = tacOf(op), m1 = TAC_MU[o.off][oo.def], m2 = TAC_MU[oo.off][o.def];
    nxt = card(`다음 상대: ${teamName(op)} <span class="small dim">(${d === S.day ? '오늘' : d - S.day + '일 뒤'})</span>`, `<div class="small">상대 경향(경기 관찰): ${tacPub(op)}</div><div class="small mt-6">${x ? x.name + ' 감독: ' : ''}"${m1 > .05 ? `우리 ${gcJo(TAC_OFF[o.off], '은', '는')} 상대 ${gcJo(TAC_DEF[oo.def], '을', '를')} 상대로 풀어 갈 길이 있습니다.` : m1 < -.05 ? `상대 ${gcJo(TAC_DEF[oo.def], '은', '는')} 우리 ${TAC_OFF[o.off]}에 까다롭습니다.` : '공격 쪽 상성은 크게 기울지 않습니다.'} ${m2 > .05 ? `수비는 상대 ${TAC_OFF[oo.off]}에 고전할 수 있습니다.` : m2 < -.05 ? `수비는 상대 ${gcJo(TAC_OFF[oo.off], '을', '를')} 잘 막을 수 있는 구조입니다.` : ''}"</div>`, { mt: 12 }); } } }
  return `<div class="small muted mb-12">전술은 로스터 구성(공개된 선수 유형)·감독 숙련·상대 전술 상성·템포에 따라 경기 결과와 기록 분배(누가 득점·어시스트하나)를 바꿉니다. 새 전술은 선수들이 익히는 데 10경기쯤 걸립니다(오프시즌·프리시즌에 바꾸면 캠프에서 익힘). 3점 차 이내 접전은 감독의 클러치 운영과 클로저형 선수가 가릅니다. 플레이오프에는 로테이션이 8명 안팎으로 줄고, 시리즈에서 진 팀 감독이 다음 경기를 조정합니다. 감독 진단은 감독의 눈이라 틀릴 수 있습니다. 효과 크기는 설계 추정값입니다.</div>
  <div class="grid g2">${card('권한', `${auth}<div class="mt-8">${modeB}</div>${x && x.auto ? `<div class="small gold mt-6">${x.name} 감독은 부임 때 전술 권한을 보장받았습니다 — 직접 지정하면 약속 위반(관계 악화·입지 흔들림).</div>` : ''}`)}
  ${card('현재 전술', `${kv([['공격', sel('off', TAC_OFF)], ['수비', sel('def', TAC_DEF)], ['템포', sel('pace', TAC_PACE)]])}${adapt.length ? `<div class="small gold mt-6">${adapt.join('·')} 전술 적응 중 — 아직 몸에 덜 붙었습니다</div>` : ''}<div class="small mt-8"><b>${x ? x.name + ' 감독의 의견' : '코치진'}</b><ul class="mt-4">${tacOpinion(u).map(z => `<li>"${z}"</li>`).join('')}</ul></div>`)}</div>
  ${nxt}${poPlanCard()}${poLoadCard()}
  ${card('공격 전술', tbl('off', TAC_OFF, TAC_OFF_TXT), { mt: 12 })}${card('수비 전술', tbl('def', TAC_DEF, TAC_DEF_TXT), { mt: 12 })}
  ${card(`관측 기록 — ${seasonLabel(Y)} 전술별 성적`, `${obs}<div class="small mt-6">3점 차 이내 접전: ${cl ? `${cl[0]}승 ${cl[1]}패` : '아직 없음'} <span class="dim">(정규시즌, 이 세이브 경기 기록)</span></div>`, { mt: 12 })}`;
}
function hcIvModal(id) {
  const S = ensureStaff(), x = S.fa.find(z => z.id === id), iv = ivState().done[id], k = price(G.year); if (!iv) return '';
  const dm = x ? hcDemand(x) : null, d = UI.modal.ext || (UI.modal.ext = dm ? { sal: Math.round(dm.sal * k * 10) / 10, yrs: dm.yrs, auto: dm.auto } : {});
  const form = x && x.decl !== G.year ? `<div class="fx fx-c fx-wrap g16 my-14"><label>연봉 ($M) <input type="number" step="0.1" min="1" max="${Math.round(STF_SAL.hc[1] * 1.3 * k * 10) / 10}" value="${d.sal}" data-in="sal"></label><label>기간 <select data-in="yrs">${[1, 2, 3, 4, 5].map(y => `<option ${y === +d.yrs ? 'selected' : ''}>${y}</option>`).join('')}</select>년</label><label><input type="checkbox" data-in="auto" ${d.auto ? 'checked' : ''}> 전술 권한 보장</label></div>
    <div class="row"><button class="btn" data-a="close">닫기</button><button class="btn p" data-a="hcgo" data-v="${id}">이 조건으로 제안</button></div>` : `<div class="row"><button class="btn p" data-a="close">닫기</button></div>`;
  return `<div class="modal"><div class="k">감독 면접</div><h2>${iv.name} <span class="small dim">${iv.arch} · ${iv.age}세</span></h2>
  <div class="small muted">면접 답변은 후보 본인의 말입니다. 로스터 진단의 정확도는 그 사람의 실제 역량만큼입니다. 협상은 최대 3번, 못 맞추면 떠납니다. 전술 권한을 보장하면 전술은 감독에게 위임되고, 나중에 직접 지정하면 약속 위반입니다.</div>
  <div class="mt-8">${iv.a.map(([q, a]) => `<div class="mt-6"><b>${q}</b><div class="small">"${a}"</div></div>`).join('')}</div>${form}<div class="small">${UI.modal.msg || ''}</div></div>`;
}
function stkModal() {   /* 직원 반문 대화 (stafftalk.js) */
  const c = G.stk; if (!c) return ''; const p = findPlayer(c.pid), x = stfOf(me(), c.role), rk = STK_ROLE[c.topic][1], T = { ret: '복귀 제한', fat: '플레이오프 출전 시간', trn: '훈련 효과' }[c.topic], nm = x ? x.name : rk;
  const note = { ret: '출전 제한은 GM 권한입니다. 트레이너는 실제 부상 이력으로 판단하고, 반대 의견은 기록으로 남깁니다.', fat: '출전 시간은 감독 권한입니다. GM은 요청하거나 직권으로 지시할 수 있고, 직권 지시는 감독과의 관계를 해칠 수 있습니다.', trn: '코치의 진단은 그 사람의 역량만큼만 정확합니다. 합의하면 다음 오프시즌 훈련 포커스가 바뀝니다.' }[c.topic];
  return `<div class="modal wide talk"><div class="k">직원 대화 · ${T}${c.done ? ' · 종료' : ''}</div><h2>${esc(nm)} <span class="small dim">${rk}${x ? ' · ' + x.arch : ''}</span> — ${esc(p ? p.name : '')}</h2>
  <div class="small muted">${note} 관계: ${x ? relWords(stPerson(x, c.role)) : '—'}</div>
  <div class="chat" id="chat">${c.log.map(([w, t]) => `<div class="bub ${w === 'gm' ? 'gm' : 'them'}"><div class="who">${w === 'gm' ? '단장' : esc(nm)}</div>${esc(t)}</div>`).join('')}</div>
  ${c.done ? `<div class="small gold mt-8">결과: ${esc(c.res || '')}</div><div class="row"><button class="btn p" data-a="stkclose">닫기</button></div>`
    : `<div class="chips">${stkOpts(c).map(([kk, l]) => `<button class="chip2 ${kk === 'accept' ? 'p' : ''}" data-a="stkact" data-k="${kk}">${esc(l)}</button>`).join('')}</div>
  <div class="tform"><input type="text" class="tfree" placeholder="직접 말하기 (예: 왜 아직 안 되죠? / 다음 경기만 더 뛰게 해 주세요)" data-tin="stk"><button class="btn" data-a="stktxt">말하기</button></div>
  <div class="row"><button class="btn" data-a="stkclose">나중에 (대화 보류)</button></div>`}</div>`;
}
function osModal() {   /* 해외 권리 협상 (overseas.js) */
  const x = G.osx; if (!x) return ''; const p = findPlayer(x.pid); if (!p) return ''; const t = p.stash ? osTerms(x, p) : null, nm = osClub(p);
  const st = x.club === 'free' ? '해외 계약 만료 — 바이아웃 없음' : x.club === 'ok' ? `구단 합의 ${osM(x.ask)}` : x.club === 'closed' ? '구단 협상 종료' : `구단 요구 ${osM(x.ask)}${x.cut ? ` (처음 ${osM(x.ask0)})` : ''}`;
  return `<div class="modal wide talk"><div class="k">해외 권리 협상${x.done ? ' · 종료' : ''}</div><h2>${esc(p.name)} <span class="small dim">${posKo(p)} · ${regOf(p)} · ${p.draftYear} ${p.pick}순위</span></h2>
  <div class="small muted">${st}${t && x.club !== 'free' ? ` · 우리 부담 ${osM(t.pay)}(EIPPA 한도, 캡 제외) · 선수 부담 ${osM(t.share)}` : ''}${x.prom ? ' · 역할 약속' : ''}${x.scale ? ' · 루키 스케일 120%' : ''}<br>바이아웃 금액·해외 계약은 게임 내 추정 모델입니다. 선수의 마음은 숫자로 보이지 않습니다 — 직접 물어보세요.</div>
  <div class="chat" id="chat">${x.log.map(([w, tx]) => `<div class="bub ${w === 'gm' ? 'gm' : 'them'}"><div class="who">${w === 'gm' ? '단장' : w === 'club' ? esc(nm) : w === 'sys' ? '운영팀' : esc(p.name)}</div>${esc(tx)}</div>`).join('')}</div>
  ${x.done ? `<div class="small gold mt-8">결과: ${esc(x.res || '')}</div><div class="row"><button class="btn p" data-a="osclose">닫기</button></div>`
    : `<div class="chips">${osOpts(x).map(([kk, l]) => `<button class="chip2 ${kk === 'deal' ? 'p' : ''}" data-a="osact" data-k="${kk}">${esc(l)}</button>`).join('')}</div>
  <div class="tform"><input type="text" class="tfree" placeholder="직접 말하기 (예: 너무 비쌉니다 / 첫 시즌 출전 시간을 약속하죠)" data-tin="os"><button class="btn" data-a="ostxt">말하기</button></div>
  <div class="row"><button class="btn" data-a="osclose">나중에 (협상 보류)</button></div>`}</div>`;
}
function poLoadCard() {   /* 플레이오프 출전 시간·피로 (fatigue.js) — 숫자 대신 말 */
  if (G.phase !== 'po' || typeof poLoadRows !== 'function') return ''; const u = me(), N = poNextOpp(u); if (!N || !N.live) return '';
  const x = stfOf(u, 'hc'), rows = poLoadRows(u).map(r => r.inj ? `<tr><td><b>${esc(r.p.name)}</b></td><td data-l="상태"><span class="bad">결장</span> ${esc(r.inj.txt)} · ${r.inj.g >= 900 ? '시즌 아웃' : `약 ${r.inj.g}경기`}</td><td></td><td></td><td></td></tr>`
    : `<tr><td><b>${esc(r.p.name)}</b> <span class="small dim">${posKo(r.p)}</span></td><td data-l="몸 상태">${r.f >= 3 ? `<span class="bad">${FAT_WORD[r.f]}</span>` : r.f >= 2 ? `<span class="gold">${FAT_WORD[r.f]}</span>` : FAT_WORD[r.f]}</td><td data-l="다음 경기">${r.plan > 0 ? `약 ${Math.round(r.plan)}분` : '<span class="dim">결장(휴식)</span>'}</td><td class="small" data-l="조정">${r.dir ? `<span class="gold">${esc(r.dir.l)}</span>` : r.coach < 48 ? `감독: ${poCapWord(r.coach)}` : '<span class="dim">—</span>'}</td><td>${btn('감독과 상의', 'stkopen', { s: 1, v: 'fat|' + r.p.id })}</td></tr>`).join('');
  return card('플레이오프 출전 시간·몸 상태', `<div class="small muted">짧은 로테이션은 주전의 피로를 쌓습니다. 피로가 쌓이면 경기력이 떨어지고 부상 위험이 커집니다(트레이너 보고 — 말로만). 출전 시간은 ${x ? esc(x.name) + ' 감독' : '코치진'}이 정하고, 단장은 상의해서 요청하거나 직권으로 지시할 수 있습니다. 시리즈를 일찍 끝내면 쉬는 날에 회복합니다.</div>
  <table class="mt-8"><tr><th>선수</th><th>몸 상태</th><th>다음 경기 계획</th><th>조정</th><th></th></tr>${rows}</table>`, { mt: 12 });
}
function staffCoach() {
  const u = me(), S = ensureStaff(), x = S.t[u].hc, R = G.teams[u].slice().sort((a, b) => b.est - a.est), cv = UI.cconv != null ? coachRead(UI.cconv) : null;
  if (!x) return empty('감독이 공석입니다. 코칭·의료 스태프 탭에서 선임하세요.');
  const act = R.filter(p => p.cDir);
  const conv = cv && cv.ok ? `<div class="card hl mb-12"><h3>${x.name} 감독과의 대화 — ${cv.p.name} 출전 확대 <span class="r">${btn('닫기', 'cclose', { s: 1 })}</span></h3>
    <div><b>${C_STANCE[cv.stance]}</b></div><ul class="small mt-6">${cv.why.map(w => `<li>"${w}"</li>`).join('')}</ul>
    <div class="opts mt-8">${cv.stance === 'yes' ? btn('합의(역할 확대)', 'cact', { s: 1, p: 1, k: 'accept' }) : ''}${cv.stance !== 'health' ? btn('관찰 기간 10경기', 'cact', { s: 1, k: 'trial' }) + btn('훈련 과제로 돌리기', 'cact', { s: 1, k: 'train' }) + btn('직권 지시', 'cact', { s: 1, d: 1, k: 'force' }) : ''}${btn('철회', 'cact', { s: 1, k: 'drop' })}</div>
    <div class="small muted mt-6">관찰 기간 결과는 그 10경기의 실제 기록으로 판정합니다. 직권 지시는 감독과의 관계를 해칠 수 있고, 관계가 나쁘면 감독이 공개적으로 불편함을 드러낼 수 있습니다. 의료 제한 중인 선수는 지시할 수 없습니다.</div></div>`
    : cv && !cv.ok ? `<div class="card mb-12 small">${cv.msg} ${btn('닫기', 'cclose', { s: 1 })}</div>` : '';
  const rows = R.map((p, i) => `<tr><td><b>${p.name}</b> <span class="small dim">${posKo(p)}</span></td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR">${ovrShow(p)}</td><td class="r" data-l="분">${p.mpg || 0}</td><td data-l="상태">${p.cDir ? `<span class="gold">${cDirWords(p.cDir)}</span>` : i <= 6 ? '<span class="dim">주요 로테이션</span>' : ''}</td><td>${i > 6 && !p.cDir ? btn('출전 확대 요청', 'creq', { s: 1, v: p.id, dis: !['reg', 'pre'].includes(G.phase) }) : ''}</td></tr>`).join('');
  return `${conv}<div class="card"><h3>감독 대화 · 기용 협의 <span class="r">${x.name} (${x.arch})${x.interim ? ' · 대행' : ''}</span></h3>
  <div class="small muted">감독은 로테이션을 정할 때 GM의 요청에 무조건 따르지 않습니다. 실제 경기력·훈련 태도·순위 경쟁·의료 판단을 근거로 반론하거나 대안을 냅니다. 감독과의 관계: ${relWords(cPerson(x))}.</div>
  <table class="mt-8"><tr><th>선수</th><th class="r">나이</th><th class="r">OVR</th><th class="r">분</th><th>상태</th><th></th></tr>${rows}</table></div>`;
}

function stfCareer(x) {
  if (!x.car.length) return '<span class="dim">기록 없음(새 얼굴)</span>'; const last = x.car[x.car.length - 1], teams = [...new Set(x.car.map(c => ABBR[c.t]))];
  return `${teams.slice(-3).join('·')} ${x.car.length}시즌${x.role === 'hc' ? ` · 최근 ${seasonLabel(last.y)} ${last.W}승` : ''}`;
}
function staffCrew() {
  const S = ensureStaff(), u = me(), k = price(G.year), role = UI.stfRole || 'hc', can = stfCanHireRole(role), W = G.wins && G.wins[u] != null ? G.wins[u] : null, injL = S.injLast;
  const lg = injL ? Object.values(injL.v).reduce((a, b) => a + b, 0) / 30 : null;
  const obs = (r, x) => r === 'hc' ? `재임 중 성적: ${x.car.filter(c => c.t === u).map(c => `${seasonLabel(c.y)} ${c.W}승`).slice(-3).join(' · ') || '아직 없음'}`
    : r === 'med' ? (injL ? `${seasonLabel(injL.y)} 부상 결장(선수-경기): 우리 ${injL.v[u] || 0} · 리그 평균 ${lg.toFixed(0)}` : '시즌을 마치면 부상 결장 기록이 쌓입니다')
    : `지난 훈련 결과: ${(() => { const R = G.teams[u].map(p => S.res[p.id]).filter(z => z && z.tier != null && z.y === G.year - (G.phase === 'draft' ? 0 : 1)); if (!R.length) return '아직 없음'; return `기대 이상·뚜렷 ${R.filter(z => z.tier >= 2).length}명 · 소폭 ${R.filter(z => z.tier === 1).length}명 · 미미·역효과 ${R.filter(z => z.tier <= 0).length}명`; })()}`;
  const crew = STF_ROLES.map(r => { const x = S.t[u][r];
    const hcx = r === 'hc' && x ? kv([['입지', `${hsWords(hsOf(u))} <span class="dim small">(구단·언론 기류)</span>`]]) + `<div class="mt-6">${UI.cfireArm ? btn('정말 경질 — 잔여 계약 50% 지급', 'cfire', { s: 1, d: 1, k: 'go' }) + ' ' + btn('취소', 'cfire', { s: 1, k: 'no' }) : btn(x.interim ? '대행 체제 — 아래에서 선임' : '감독 경질', 'cfire', { s: 1, d: 1, dis: !!x.interim })}</div>` : '';
    return card(`${STF_KO[r]}`, x ? `<div><b>${x.name}</b> <span class="small dim">${x.interim ? '임시 감독(대행)' : x.arch} · ${x.age}세</span></div>${kv([['계약', `${x.yrs > 0 ? x.yrs + '년 남음' : '만료(재계약 결정 대기)'} · 연 ${mon(x.sal * k)}`], ['재임', x.since != null ? `${seasonLabel(x.since)}부터` : '—'], ['리그 평판', stfPubWords(x)], ['경력', stfCareer(x)]])}<div class="small mt-6">${obs(r, x)}</div>${hcx}`
      : `<div class="bad">공석 — 대행 체제</div><div class="small muted">후보를 영입할 때까지 이 분야는 낮은 수준으로 운영됩니다.</div>`, { right: btn('후보 보기', 'stfrole', { s: 1, v: r, p: role === r }) }) + '';
  }).join('');
  const cur = S.t[u][role], buy = cur ? cur.sal * Math.max(0, cur.yrs) * k : 0, L = S.fa.filter(x => x.role === role).sort((a, b) => b.pub - a.pub);
  const rows = L.map(x => `<tr><td><b>${x.name}</b> <span class="small dim">${x.arch}</span></td><td class="r" data-l="나이">${x.age}</td><td data-l="경력">${stfCareer(x)}</td><td data-l="평판">${stfPubWords(x)}</td><td class="r" data-l="요구">${role === 'hc' ? (dm => `${mon(dm.sal * k)} × ${dm.yrs}년${dm.auto ? '<br><span class="small gold">전술 권한 보장</span>' : ''}`)(hcDemand(x)) : `${mon(stfAsk(x) * k)} × ${x.yrs || 2}년`}</td><td>${role === 'hc' ? btn(ivState().done[x.id] ? '면접 기록·협상' : '면접', 'hciv', { s: 1, v: x.id, dis: !can || (!ivState().done[x.id] && ivState().n >= IV_MAX) }) + ' ' : ''}${btn(x.decl === G.year ? '거절함' : role === 'hc' ? '요구대로 영입' : '영입', 'stfhire', { s: 1, p: 1, v: x.id, k: role, dis: !can || x.decl === G.year })}</td></tr>`).join('');
  return `<div class="small muted mb-12">스태프의 실제 역량은 공개되지 않습니다. 리그 평판은 바깥의 인식이라 실제와 어긋날 수 있고, 재임 중 관측 기록(성적·부상 결장·훈련 결과)으로 판단해야 합니다. 급여는 재정의 '코칭·의료 스태프' 지출로 잡힙니다. 효과 크기는 설계 추정값입니다.</div>
  <div class="grid g3">${crew}</div>
  ${card(`${STF_KO[role]} 후보 (${L.length}명)`, `<div class="small muted">${STF_DESC[role]}. ${can ? (cur ? `교체하면 현 ${STF_KO[role]} ${cur.name}의 잔여 계약 ${mon(buy)}을 한 번에 지급합니다.` : '현재 공석입니다.') : '<span class="gold">스태프 교체는 오프시즌(드래프트~프리시즌)에만 할 수 있습니다.</span>'}${role === 'hc' ? ` 새 감독은 부임 첫 시즌 로테이션을 다시 평가합니다. 면접은 시즌당 ${IV_MAX}명(남은 ${Math.max(0, IV_MAX - ivState().n)}명) — 면접한 후보와는 연봉·기간·전술 권한을 협상할 수 있습니다.` : ''}</div>
  ${L.length ? `<table class="mt-8"><tr><th>이름</th><th class="r">나이</th><th>경력</th><th>리그 평판</th><th class="r">요구 조건</th><th></th></tr>${rows}</table>` : empty('후보가 없습니다')}`, { mt: 12 })}`;
}
function staffTrain() {
  const S = ensureStaff(), u = me(), k = price(G.year), R = G.teams[u].slice().sort((a, b) => b.est - a.est), dev = S.t[u].dev;
  const ptTot = R.reduce((a, p) => a + PT_COST[ptOf(p)], 0) * k;
  const rows = R.map(p => { const forced = trForced(p), f = trFocus(p), x = S.pt[p.id], decided = x && x.y === G.year, H = (p.injH || []).slice(-2);
    const sel = forced ? '<span class="gold">재활(장기 부상 — 강제)</span>' : `<select data-a="trsel" data-v="${p.id}" aria-label="${p.name} 훈련 포커스">${Object.keys(TR_KO).filter(z => z !== 'rehab').map(z => `<option value="${z}" ${z === f ? 'selected' : ''}>${TR_KO[z]}</option>`).join('')}</select>`;
    const pt = decided ? (x.ref ? '<span class="bad">거부함</span>' : `${PT_KO[x.tier]} 고용`) : `<select data-a="ptsel" data-v="${p.id}" aria-label="${p.name} 개인 트레이너"><option value="0">없음</option>${[1, 2, 3].map(i => `<option value="${i}">${PT_KO[i]} ${mon(PT_COST[i] * k)}</option>`).join('')}</select>`;
    return `<tr><td class="nm"><b>${p.name}</b> <span class="small dim">${posKo(p)}</span></td><td class="r" data-l="나이">${p.age}</td><td class="r" data-l="OVR">${ovrShow(p)}</td><td data-l="훈련 태도">${weWords(p)}</td><td data-l="포커스">${sel}</td><td data-l="개인 트레이너">${pt}</td><td class="small" data-l="지난 결과">${trResWords(p)}${G.staff.res[p.id] ? ' ' + btn('코치에게 묻기', 'stkopen', { s: 1, v: 'trn|' + p.id }) : ''}${H.length ? `<br><span class="dim">부상: ${H.map(h => `${seasonLabel(h.y)} ${h.k}${h.re ? '(재발)' : ''}`).join(', ')}</span>` : ''}</td></tr>`; }).join('');
  return `<div class="card"><h3>오프시즌 훈련 계획 <span class="r">개인 트레이너 이번 시즌 ${mon(ptTot)}</span></h3>
  <div class="small muted">포커스는 이번 시즌이 끝난 뒤 오프시즌 성장에 반영됩니다. 성과는 선수의 근면·성격(공개 안 됨)과 나이, 선수개발 코치, 개인 트레이너에 따라 달라지고, 결과는 다음 오프시즌에 말로 보고됩니다. 무리한 훈련은 다음 캠프 전 부상으로 이어질 수 있습니다. 훈련 태도는 선수개발 코치${dev ? ` ${dev.name}` : ''}의 평가라 틀릴 수 있습니다.</div>
  <div class="small mt-6">${Object.keys(TR_KO).map(z => `<b>${TR_KO[z]}</b>: ${TR_TXT[z]}`).join(' · ')}</div>
  <div class="small mt-6">개인 트레이너(시즌 단위, 비용은 즉시 스태프 지출): 스탠다드는 훈련 성과를 조금, 굿은 더 크게 돕고 베테랑 쇠퇴를 늦추며, 엘리트는 부상 위험도 줄입니다. 자기관리가 아주 나쁜 선수는 거부할 수 있습니다. 한 시즌에 한 번만 정할 수 있습니다.</div>
  <table class="mt-8"><tr><th>이름</th><th class="r">나이</th><th class="r">OVR</th><th>훈련 태도(코치 평가)</th><th>포커스</th><th>개인 트레이너</th><th>지난 결과·부상</th></tr>${rows}</table></div>${typeof mentorCard === 'function' ? mentorCard() : ''}`;
}
function staffInj() {
  const S = ensureStaff(), u = me(), Sx = G.S, md = S.t[u].med, R = G.teams[u];
  const cur = Sx && ['reg', 'po'].includes(G.phase) ? R.filter(p => Sx.inj[p.id] || (Sx.ret && Sx.ret[p.id])) : [];
  const rows = cur.map(p => { const ij = Sx.inj[p.id], r = Sx.ret && Sx.ret[p.id];
    return `<tr><td><b>${p.name}</b></td><td data-l="상태">${ij ? `<span class="bad">결장</span> ${ij.txt} · ${ij.g >= 900 ? '시즌 아웃' : `약 ${ij.g}경기 남음`}` : '복귀'}</td><td data-l="재발 위험">${r && r.g > 0 ? `${r.g}경기 남음` : '—'}</td><td data-l="출전 제한">${r && r.lim > 0 ? `${r.lim}경기` : r ? '없음' : '—'}${r && r.rust > 0 ? ` · 감각 회복 ${r.rust}경기` : ''}</td><td>${r && r.g > 0 && !ij ? btn(r.lim > 0 ? '제한 해제' : '제한 걸기', 'stflim', { s: 1, v: p.id }) + ' ' + btn('트레이너와 상의', 'stkopen', { s: 1, v: 'ret|' + p.id }) : ''}</td></tr>`; }).join('');
  const hist = R.filter(p => (p.injH || []).length).map(p => `<tr><td>${p.name}</td><td class="small">${p.injH.slice(-4).map(h => `${seasonLabel(h.y)} ${h.k}${h.re ? ' <span class="bad">재발</span>' : ''} (${h.g >= 900 ? '시즌 아웃' : h.g + '경기'})`).join(' · ')}${p.injB ? `<br><span class="muted">통산 부위별: ${injBodyTxt(p)}</span>` : ''}</td></tr>`).join('');
  return `<div class="card"><h3>부상·복귀 관리 <span class="r">${md ? `수석 트레이너 ${md.name}` : '수석 트레이너 공석'}</span></h3>
  <div class="small muted">10경기 이상 결장한 선수는 복귀 뒤 20경기 동안 재발 위험 구간입니다. 이 구간에 다시 다치면 결장이 길어집니다. 출전 제한을 걸면 재발 위험이 크게 줄지만 그동안 경기력 기여가 줄고, 복귀 직후 몇 경기는 감각이 떨어집니다. 같은 부상을 세 번 이상 당하면 취약해집니다. 다친 적 있는 부위는 은퇴할 때까지 그 부위를 다시 다치기 쉽습니다(통산 부위별 기록). 시즌 아웃 부상은 다음 시즌 초반에 관리 구간이 이어집니다.</div>
  ${cur.length ? `<table class="mt-8"><tr><th>선수</th><th>상태</th><th>재발 위험 구간</th><th>출전 제한</th><th></th></tr>${rows}</table>` : empty(['reg', 'po'].includes(G.phase) ? '결장·복귀 관리 중인 선수가 없습니다' : '정규시즌·플레이오프 중에 표시됩니다')}</div>
  ${card('부상 이력 (우리 선수)', hist ? `<table>${hist}</table>` : empty('기록된 부상이 없습니다'), { mt: 12 })}`;
}
function financeFac() {
  const f = ensureFin(), o = ensureOwner(), inj = finInjStat(), prev = f.hist.slice(-3).reverse();
  const card = k => { const x = f.fac[k], eff = facEff(me(), k), cost = x.lvl < 5 ? facCost(k, x.lvl) : 0, old = x.age > 7;
    return `<div class="card"><h3>${FAC_KO[k]} <span class="r">레벨 ${x.lvl}/5 ${stars(x.lvl)}</span></h3><div class="small muted">${FAC_TXT[k]}.</div>
    <table><tr><td>유지비</td><td class="r">${mon(FAC_OPS[k][x.lvl - 1] * price(G.year))}/시즌</td></tr><tr><td>마지막 개보수</td><td class="r ${old ? 'bad' : ''}">${x.age}시즌 전${old ? ' — 노후화로 효과 감소' : ''}</td></tr>
    <tr><td>다음 승격 공사비</td><td class="r">${x.lvl < 5 ? mon(cost) : '—'}</td></tr>${x.up ? `<tr><td>공사 중</td><td class="r gold">레벨 ${x.up.to} (다음 시즌 시작 완료)</td></tr>` : ''}</table>
    <div class="row mt-8"><button class="btn s p" data-a="facup" data-v="${k}" ${x.up || x.lvl >= 5 ? 'disabled' : ''}>승격 착공</button><button class="btn s d" data-a="facdown" data-v="${k}" ${x.up || x.lvl <= 1 ? 'disabled' : ''}>운영 축소</button></div></div>`; };
  return `<div class="card mb-12"><h3>시설·의료 투자 예산 <span class="r"><b>${mon(o.invSp)}</b> / ${mon(o.inv)} 집행</span></h3>
  <div class="bar ${o.invSp > o.inv * .9 ? 'gold' : ''}" style="margin:2px 0 8px"><i style="width:${Math.min(100, o.invSp / Math.max(.1, o.inv) * 100)}%"></i></div>
  <div class="small muted">공사비는 구단주가 승인한 투자 예산 안에서만 쓸 수 있고, 증액은 구단주 화면의 예산 면담에서 요청합니다. 공사는 다음 시즌 시작에 끝나며, 개보수 없이 7시즌이 지나면 노후화로 효과가 줄어듭니다. 효과의 크기는 공개되지 않으며 아래 관측 통계로 확인하세요. 승격에 든 공사비는 그 시즌 지출로 잡혀 재정 등급과 구단주 신뢰에 영향을 줍니다.</div></div>
  <div class="grid g3">${FAC_KEYS.map(card).join('')}</div>
  <div class="card mt-12"><h3>관측 통계</h3><div class="small">부상 결장(선수-경기): 이번 시즌 우리 팀 <b>${inj.me}</b> · 리그 평균 <b>${inj.lg.toFixed(0)}</b> (${inj.days}경기일 기준)${prev.map(h => `<br>${h.label}: 우리 ${h.inj.me} · 리그 평균 ${h.inj.lg.toFixed(0)}`).join('')}</div>
  <div class="small muted mt-6">부상은 무작위라 한 시즌 수치만으로 시설 효과를 단정할 수 없습니다. 3시즌 이상 비교하세요. 훈련 시설의 효과는 젊은 선수의 오프시즌 성장에 섞여 있어 직접 관측되지 않습니다.</div></div>`;
}
function pageFinance() {
  const t = tab('finance', 'cap'), tabs = [['cap', '샐러리캡·계약'], ['books', '수입·지출'], ['fac', '시설·의료']];
  return `<div class="sub">${tabs.map(([k, l]) => `<button class="${t === k ? 'on' : ''}" data-a="tab" data-v="finance" data-s="${k}">${l}</button>`).join('')}</div>${t === 'books' ? financeBooks() : t === 'fac' ? financeFac() : financeCap()}`;
}
function pageOwner() {
  const M = G.metrics; return `<div class="grid g2"><div class="card"><h3>구단주 목표</h3><div class="fs-18 my-8"><b>${G.goal ? G.goal.txt : ''}</b></div><div class="small muted">목표를 이루면 구단주의 신임이 두터워지고, 미달·약속 불이행·과도한 지출이 쌓이면 자리가 위태로워집니다(정확한 기준은 공개되지 않습니다).</div><div class="mt-14"><div class="small mb-8">구단주 기류: <b>${ownerWords(M.owner)}</b></div>${typeof gmWarnHtml === 'function' ? gmWarnHtml() : ''}${meter('팬 여론', M.fan)}${meter('언론 논조', M.media)}</div></div>
  ${ownerBudgetCard()}<div class="card"><h3>시즌 평가 기록</h3>${G.hist.length ? `<table>${G.hist.map(h => `<tr><td>${h.label}</td><td class="r">${h.W}-${h.L}</td><td class="muted small">${esc(h.goal)}${h.t != null && h.t !== me() ? ` · ${ABBR[h.t]}` : ''}</td><td class="${h.dOwner >= 2 ? 'good' : h.dOwner <= -2 ? 'bad' : 'muted'} small">구단주 반응 ${dWords(h.dOwner)}</td></tr>`).join('')}</table>` : '<div class="scrow empty">아직 평가된 시즌이 없습니다.</div>'}</div>${careerCard()}</div>`;
}
function pageSystem() {
  return `<div class="grid g2"><div class="card"><h3>저장 / 불러오기</h3><table id="slots"><tr><td colspan="3" class="muted">불러오는 중…</td></tr></table><div class="small muted mt-8">브라우저 저장소(localStorage)를 씁니다. 시즌 도중에도 저장됩니다. 저장할 때마다 SHA-256 무결성 값을 함께 기록하고, 불러올 때 내용·버전·구조를 검사해 통과한 세이브만 엽니다(실패하면 진행 중인 게임은 그대로).</div>
  <h3 class="mt-14">다른 기기로 옮기기</h3>${saveIoHtml(true)}<div class="small muted mt-8">${G.migr && G.migr.length ? ` · 이 게임의 형식 보강 기록 ${G.migr.length}건(${esc(G.migr.map(x => `v${x.from}→v${x.to}`).join(', '))})` : ''}</div></div>
  <div class="card"><h3>설정</h3><div class="opts m0"><button class="btn" data-a="toggleeasy">쉬운 진행: ${G.easy ? '켜짐' : '꺼짐'}</button><button class="btn" data-a="toggledelay">협상 응답: ${G.dealDelay === false ? '즉시' : '며칠 뒤(기본)'}</button><button class="btn d" data-a="quit">처음 화면으로</button></div><div class="small muted mt-10">쉬운 진행이 켜져 있으면 일상 결정(구단주 초대·감독 요청·면담·트레이드 제안)은 비서가 기본안으로 처리하고, 연장 협상·인터뷰만 직접 묻습니다.</div></div></div>`;
}
/* 세이브 파일·코드: 내려받은 파일(.txt)이나 복사한 코드를 다른 기기에서 가져오면 그대로 이어서 한다. 가져온 세이브는 진행 중인 게임을 대신한다 */
function saveIoHtml(inGame) {
  return `${inGame ? `<div class="opts m0"><button class="btn" data-a="export">세이브 파일 내려받기</button><button class="btn" data-a="savecode">세이브 코드 복사</button></div>` : ''}<div class="fx fx-c g8 mt-8"><input type="file" id="impf" class="fileinp"><button class="btn" data-a="importfile">파일 가져오기</button><button class="btn" data-a="pastecode">코드 붙여넣기</button></div>
  <div class="small muted mt-8">${inGame ? '파일은 약 1MB입니다. 휴대폰처럼 파일 저장이 안 되는 곳에서는 세이브 코드를 복사해 메모·메신저로 옮기세요. ' : '다른 기기에서 내려받은 세이브 파일이나 복사한 세이브 코드로 이어서 할 수 있습니다. '}가져온 세이브는 지금 게임을 대신합니다.</div>`;
}
async function copyText(t, el) {   // 클립보드(막혀 있으면 글 상자를 전체 선택해 두고 직접 복사하게 한다)
  try { await navigator.clipboard.writeText(t); return true; } catch (e) { if (el) { el.focus(); el.select(); try { if (document.execCommand('copy')) return true; } catch (e2) { /* 지원 안 함 */ } } return false; }
}
async function fillSlots() { const el = $('#slots'); if (!el) return; let h = ''; for (let k = 0; k <= SLOTS; k++) { const m = await slotMeta(k === 0 ? 'auto' : k); h += `<tr><td>${k === 0 ? '자동 저장' : '슬롯 ' + k}</td><td class="muted small">${m ? esc(m.meta) + ' · ' + new Date(m.t).toLocaleString() : '(비어 있음)'}</td><td class="r">${k ? `<button class="btn s" data-a="save" data-v="${k}">저장</button> ` : ''}${m ? `<button class="btn s p" data-a="load" data-v="${k === 0 ? 'auto' : k}">불러오기</button>` : ''}</td></tr>`; } el.innerHTML = h; }

// ── 모달 ──
const SRC_KO = { stats: '기록 기반 추정', draft: '기록 부족 — 지명 순위 기반 추정', salary: '기록 부족 — 연봉 기반 추정', twoway: '기록 부족 — 투웨이 기본값' };
function realInfo(p) {
  const r = p.real;   /* 연봉표는 선수 카드 '계약·부상' 탭(pfMiscCard)으로 옮김 */
  if (!r && p.pros) { const q = p.pros; return panel('실존 유망주 정보', `<div class="kv small"><span>포지션</span><b>${esc(posP(p))}</b><span>소속</span><b>${esc(q.col)} · ${esc(q.lg)}</b>${q.cty ? `<span>국적</span><b>${esc(q.cty)}</b>` : ''}${q.mk ? `<span>모의 드래프트</span><b>합의 ${q.mk}위</b>` : ''}</div><div class="small dim mt-8">${esc(D27_SRC)}. 이름·나이·포지션·소속은 실제, 능력치는 스카우팅 추정이라 실제와 다를 수 있습니다.</div>`, { mt: 0 }); }
  if (!r) return `<div class="small muted mt-12">${p.flag.includes('gen') || G.mode === 'real' ? '엔진이 생성한 가상 선수입니다.' : ''}</div>`;
  const b = r.b || {}; const dr = r.dr && r.dr[0] ? `${r.dr[0]} ${r.dr[1]}라운드 ${r.dr[2] || '-'}순위` : '미지명';
  return `<div class="grid g2 gtop">${panel('실측 정보', `<div class="kv small"><span>포지션</span><b>${esc(r.pos2 || r.pos)}</b><span>국적</span><b>${esc(r.cty || '-')}</b><span>출신</span><b>${esc(r.col || '-')}</b><span>드래프트</span><b>${dr}</b><span>경력</span><b>${r.yos != null ? r.yos + '년' : '-'}${r.num ? ' · #' + esc(r.num) : ''}</b>${r.inj ? `<span>부상 메모</span><b class="bad">${typeof r.inj === 'string' ? esc(r.inj) : `${esc(r.inj.label || r.inj.part || '부상')}${r.inj.basis ? ' · ' + esc(r.inj.basis) : ''}${r.inj.updated ? ` <span class="dim small">(보고 ${esc(r.inj.updated)})</span>` : ''}${r.inj.note ? `<div class="small muted fw-n">${esc(r.inj.note)}</div>` : ''}`}</b>` : ''}</div>
`, { mt: 0 })}${panel('최근 기록', `<div class="kv small"><span>경기·출전</span><b>${r.g || '-'}경기 · ${r.mp || 0}분</b><span>득점/리바/어시</span><b>${b.pts ?? '-'} / ${b.trb ?? '-'} / ${b.ast ?? '-'}</b><span>TS% · 3P%</span><b>${b.ts ? (b.ts * 100).toFixed(1) : '-'} · ${b.fg3 ? (b.fg3 * 100).toFixed(1) : '-'}</b><span>USG · PER · BPM</span><b>${b.usg ?? '-'} · ${b.per ?? '-'} · ${b.bpm ?? '-'}</b></div>
  <div class="small muted mt-8">OVR 출처: <b>${SRC_KO[r.src] || r.src}</b>${r.src === 'stats' ? ` (표본 ${r.mp}분${r.ss ? ', ' + r.ss.join('·') + ' 시즌' : ''})` : ''}. 실제 능력과는 차이가 있을 수 있습니다.</div>`, { mt: 0, right: 'B-Ref 2025~27 가중' })}</div>`;
}
function trqCard() {   /* 트레이드 요청 선수(리그 공개 정보): 시장에 나온 선수와 요청 뒤 경과 */
  const L = (G.treqs || []).filter(q => q.st === 'open'), D = (G.treqs || []).filter(q => q.st !== 'open' && q.ey >= G.year - 1).slice(-4).reverse(); if (!L.length && !D.length) return '';
  const ST = { traded: q => `${ABBR[q.to]}로 이적`, stay: () => '요청 접고 잔류', left: () => '팀을 떠남' };
  return `<div class="card mb-12"><b class="small">트레이드 요청 선수 (공개)</b>${L.map(q => { const p = findPlayer(q.pid); return p ? `<div class="small clk" data-a="player" data-v="${p.id}">${p.name} · ${ABBR[q.t]} · ${posKo(p)} ${p.age}세 · 추정 OVR ${ovrShow(p)} · ${q.d} 요청 · ${esc(q.why)} · 선호 ${q.want.map(b => ABBR[b]).join('·')}</div>` : ''; }).join('') || '<div class="small muted">지금 요청 중인 선수는 없습니다.</div>'}${D.length ? `<div class="small dim mt-6">최근 정리: ${D.map(q => `${q.n}(${ABBR[q.t]}) ${(ST[q.st] || (() => ''))(q)}`).join(' · ')}</div>` : ''}<div class="small dim">요청한 선수의 원소속 구단은 오래 끌기 어려워 평소보다 낮은 대가에도 응합니다.</div></div>`;
}
function talkCard(p) { if (!G.promises || p.team !== me()) return ''; const L = G.promises.filter(q => q.pid === p.id).slice(-3).reverse(), tr = p.flag.includes('trade_req') || (typeof trqOpen === 'function' && trqOpen(p)), soc = typeof chemSocial === 'function' ? chemSocial(p) : [];
  if (!L.length && !tr) return ''; const ST = { open: '진행 중', kept: '지킴', broken: '어김', void: '판정 보류' };
  return panel('GM과의 약속·관계', `${tr ? `<div class="small bad">${typeof trqOpen === 'function' && trqOpen(p) ? `공개적으로 트레이드를 요청했습니다(${trqOf(p).d}). 요청이 풀릴 때까지 연장 협상에 응하지 않습니다.` : '트레이드를 원한다는 뜻을 밝혔습니다.'}</div>` : ''}${L.map(q => `<div class="small">${q.d} · ${q.games}경기 평균 ${q.mpg}분 — <b class="${q.st === 'kept' ? 'good' : q.st === 'broken' ? 'bad' : ''}">${ST[q.st]}</b>${q.avg != null ? ` (실제 ${q.played}경기 ${q.avg}분)` : q.st === 'open' ? (q.from == null ? ' (개막 후 시작 — 해외 합류 때 약속)' : ` (${Math.max(0, q.until - G.S.day)}경기 남음)`) : ''}</div>`).join('')}`); }
/* 선수 카드 시즌별 기록·평가 추이(2026-12-14): p.hist [5~8](game.js histX). 숨은 OVR(h[1])은 보여 주지 않는다 — 평가는 그 시즌 우리 관측의 등급 범위 */
/* 선수 카드: 계약·부상·수상 한곳에(2026-12-14) — 모두 공개 정보(연봉표·옵션·버드 권리·트레이드 거부권, 부상 이력, 게임 내 수상) */
function pfMiscCard(p) {   /* 계약·부상(2026-12-19 부품화): 줄마다 하나 */
  const L = [], OPT = { PO: '선수 옵션', TO: '구단 옵션', ETO: '조기 해지 옵션' };
  if (p.team != null && p.sal > 0 && !p.tw) { const n = Math.max(1, Math.round(p.years || 1)), sc = p.sched && p.sched.length ? p.sched.slice(0, n) : [...Array(n).keys()].map(i => p.sal * Math.pow(raiseOf(p), i));
    L.push(statRow('연봉표', `<span>${sc.map((v, i) => { const o = (p.opt || []).find(x => x[0] === G.year + i); return `<span class="pill">${seasonLabel(G.year + i)} ${mon(v)}${o ? ' ' + (OPT[o[1]] || o[1]) : ''}</span>`; }).join('')}${!p.sched ? ' <span class="dim small">(해마다 5% 인상 기준)</span>' : p.real && p.real.salEst ? ` <span class="dim small">(추정 · ${esc(p.real.salEst)})</span>` : p.real && p.real.salSrc ? ` <span class="dim small">${esc(p.real.salSrc)}</span>` : ''}</span>`, { cls: 'srow-long' }));
    const bn = typeof birdN === 'function' ? birdN(p) : null, end = G.year + n - 1;
    L.push(statRow('계약 끝', `<span>${seasonLabel(end)} 시즌 뒤 ${p.rookie ? '제한 FA(우선 협상권)' : 'FA'}${bn ? ` · 버드 권리 ${bn.n >= 3 ? '완전' : bn.n === 2 ? '조기' : '없음(논버드)'}${bn.est ? '(추정)' : ''}` : ''}${p.ntc ? ' · ' + badge('트레이드 거부권', 'warn') : ''}</span>`)); }
  const IH = (p.injH || []).slice(-5).reverse();
  L.push(statRow('부상 이력', `<span>${IH.length ? IH.map(h => `${seasonLabel(h.y)} ${esc(h.k)}${h.re ? ' <span class="bad">재발</span>' : ''} (${h.g >= 900 ? '시즌 아웃' : h.g + '경기'})`).join('<br>') : '<span class="dim">게임 속 기록된 부상 없음</span>'}</span>`, { cls: 'srow-long' }));
  if (p.injB && typeof injBodyTxt === 'function') L.push(statRow('부위별 통산 부상', `<span>${injBodyTxt(p)}</span>`, { cls: 'srow-long' }));
  return panel('계약·부상', L.join(''));   /* 수상은 기록·수상 탭 awardsCard */
}
/* 선수 카드 최근 경기 로그(2026-12-14): 우리 팀 경기 박스(G.userLog — 우리 선수, 또는 우리와 맞붙은 상대 선수)에서 이번 시즌 최근 10경기.
   우리와 경기가 없던 다른 팀 선수는 공개 박스 요약(p.ss.f10 — 득점·리바·어시)만. 표시 전용 */
function gameLogP(p) {
  const out = []; if (G.phase === 'reg' && G.userLog) for (let i = G.userLog.length - 1; i >= 0 && out.length < 10; i--) { const g = G.userLog[i], zh = (g.bh || []).find(z => z.id === p.id), za = zh ? null : (g.ba || []).find(z => z.id === p.id); if (zh || za) out.push([g, zh || za, !!zh]); }
  const f10 = p.ss && p.ss.f10 && G.phase === 'reg' ? p.ss.f10 : null; if (!out.length && !(f10 && f10.length)) return '';
  const pc = (m, a) => a ? `${m}/${a}` : '-';
  const body = out.length ? `<div class="dtbl"><table><tr><th>경기</th><th>상대</th><th>결과</th><th class="r">분</th><th class="r">득점</th><th class="r">리바</th><th class="r">어시</th><th class="r hm">야투</th><th class="r hm">3점</th></tr>${out.map(([g, z, hm]) => { const mf = hm ? g.ph : g.pa, of = hm ? g.pa : g.ph, opp = hm ? g.a : g.h;
      return `<tr class="clk" data-a="box" data-v="${g.day}"><td class="dim">${g.day + 1}</td><td>${hm ? 'vs' : '@'} ${ABBR[opp]}</td><td class="${mf > of ? 'good' : 'bad'}">${mf > of ? '승' : '패'} ${mf}:${of}</td><td class="r">${Math.round(z.min || 0)}</td><td class="r"><b>${z.pts}</b></td><td class="r">${z.reb}</td><td class="r">${z.ast}</td><td class="r hm">${pc(z.fgm, z.fga)}</td><td class="r hm">${pc(z.tpm, z.tpa)}</td></tr>`; }).join('')}</table></div><div class="small dim mt-6">${p.team === me() ? '우리 경기 박스' : '우리와 맞붙은 경기만'}입니다. 줄을 누르면 경기센터가 열립니다.</div>`
    : `<div class="small">최근 ${f10.length}경기 (득점-리바-어시): ${f10.slice().reverse().map(x => x.join('-')).join(' · ')}</div><div class="small dim mt-6">다른 팀 경기는 공개 박스 요약만 있습니다.</div>`;
  return panel('최근 경기 로그', body, { fold: 1, right: out.length ? out.length + '경기' : '요약' });
}
/* 시즌별 기록(2026-12-19 다시 정리): 시즌마다 한 줄(팀·경기·분·득점·리바·어시·스틸·블록·야투·3점·자유투·TS%·평가), 플레이오프는 바로 아래 줄.
   게임 속 기록(p.hist [0]=연도 [3]=팀 [5][6]=그 시즌 관측 등급 [7]=정규 HX_F [8]=플레이오프) + 실제 기록(B-Ref 최근 시즌 가중 평균, 시즌별 분리 자료 없음) */
function careerCardP(p) {
  const H = (p.hist || []).slice(), f1 = (a, g) => g ? (a / g).toFixed(1) : '-', pc = (m, a) => a ? (m / a * 100).toFixed(1) : '-', ts = z => z[9] + z[13] ? (z[2] / (2 * (z[9] + .44 * z[13])) * 100).toFixed(1) : '-';
  const cur = p.ss && p.ss.g && ['reg', 'po'].includes(G.phase) ? [G.year, null, null, p.team, null, null, null, hxLine(p.ss), null, 1] : null; const R = cur ? H.concat([cur]) : H;
  const cells = z => `<td class="r">${z[0]}</td><td class="r">${f1(z[1], z[0])}</td><td class="r"><b>${f1(z[2], z[0])}</b></td><td class="r">${f1(z[3], z[0])}</td><td class="r">${f1(z[4], z[0])}</td><td class="r">${f1(z[5], z[0])}</td><td class="r">${f1(z[6], z[0])}</td><td class="r">${pc(z[8], z[9])}</td><td class="r">${pc(z[10], z[11])}</td><td class="r">${pc(z[12], z[13])}</td><td class="r">${ts(z)}</td>`;
  const dash = n => '<td class="r dim">-</td>'.repeat(n);
  const row = h => { const z = h[7], tm = h[3] != null ? ABBR[h[3]] : 'FA', ev = h[9] ? `<span class="dim">진행 중</span>` : h[5] != null ? `<b class="${grCls(grL(o2k(h[5])))}">${grRng(h[5], h[6] || 1)}</b>` : '<span class="dim">—</span>';
    const st = z ? cells(z) : `${dash(2)}<td class="r"><b>${h[2] != null ? h[2] : '-'}</b></td>${dash(8)}`;
    const po = h[8] ? `<tr class="po"><td class="small">↳ 플레이오프</td><td></td>${cells(h[8])}<td></td></tr>` : '';
    return `<tr><td>${seasonLabel(h[0])}</td><td>${tm}</td>${st}<td class="r">${ev}</td></tr>${po}`; };
  const r = p.real, b = r && r.b, rs = r && (r.ss || []).map(Number).filter(Boolean).sort((x, y) => x - y), rsLab = y => `${y - 1}-${String(y).slice(2)}`;   /* B-Ref 시즌 표기(끝 연도 2026 → 2025-26) */
  const real = b && r.g && r.src === 'stats' ? `<tr class="real"><td>${rs && rs.length ? (rs.length > 1 ? `${rsLab(rs[0])}~${rsLab(rs[rs.length - 1]).slice(-5)}` : rsLab(rs[0])) : '이전'}<div class="small dim">실제 · 가중 평균</div></td><td class="dim">NBA</td><td class="r">${Math.round(r.g)}</td><td class="r">${(r.mp / r.g).toFixed(1)}</td><td class="r"><b>${b.pts ?? '-'}</b></td><td class="r">${b.trb ?? '-'}</td><td class="r">${b.ast ?? '-'}</td>${dash(3)}<td class="r">${b.fg3 ? (b.fg3 * 100).toFixed(1) : '-'}</td><td class="r dim">-</td><td class="r">${b.ts ? (b.ts * 100).toFixed(1) : '-'}</td><td></td></tr>` : '';
  if (!R.length && !real) return panel('시즌별 기록', '<div class="small muted">기록이 아직 없습니다.</div>', { mt: 0 });
  const T = R.filter(h => h[7]).map(h => h[7]), sum = i => T.reduce((a, z) => a + z[i], 0), tz = T.length ? HX_F.map((f, i) => sum(i)) : null;
  const tot = T.length >= 2 ? `<tr class="tot"><td><b>게임 통산</b></td><td></td>${cells(tz)}<td></td></tr>` : '';
  const ev = H.filter(h => h[5] != null).slice(-6), trend = ev.length >= 2 ? `<div class="small mt-6"><b>평가 추이</b> ${ev.map(h => grL(o2k(h[5]))).join(' → ')} → 지금 ${ovrRng(p)}</div>` : '';
  const shown = R.slice(-6).reverse(), more = R.length > 6 ? R.slice(0, -6).reverse() : [];
  const head = [['시즌'], ['팀'], ['경기', 'r'], ['분', 'r'], ['득점', 'r'], ['리바', 'r'], ['어시', 'r'], ['스틸', 'r'], ['블록', 'r'], ['야투%', 'r'], ['3점%', 'r'], ['자유투%', 'r'], ['TS%', 'r'], ['평가', 'r']], tb = rows => dataTable(head, rows, { sticky: 1, cls: 'sst', minW: 720 });
  return panel('시즌별 기록', `${tb([shown.map(row).join(''), more.length ? '' : real, tot])}${more.length ? `<details class="mt-6"><summary class="small">이전 ${more.length}시즌 펼치기</summary>${tb([more.map(row).join(''), real])}</details>` : ''}${trend}<div class="small dim mt-6">평가는 그 시즌 끝에 우리가 본 등급 범위입니다(숨은 실제 능력치가 아님).${real ? ' "실제" 줄은 Basketball-Reference 최근 시즌을 출전 시간으로 가중한 평균이라 시즌별로 나뉘어 있지 않고, 스틸·블록·야투·자유투는 자료에 없습니다.' : ''}</div>`, { mt: 0, right: '경기당 평균' });
}
/* 선수 카드(2026-12-19 정리): 머리(이름·팀·포지션·나이·OVR 등급·계약 한 줄·기분·이번 시즌) + 탭 6개.
   탭은 보기 상태(UI.modal.tab)만 바꾸고, 모든 탭 내용은 그려 두되 고른 탭만 보인다(hidden). 게임 상태는 읽기만 한다. */
const PT_TABS = [['ov', '개요'], ['rt', '능력치'], ['per', '성향'], ['rec', '기록·수상'], ['con', '계약·부상'], ['bio', '프로필']];
function pcConShort(p) {   /* 머리용 계약 한 줄(자세한 건 계약·부상 탭) */
  if (p.stashOf != null) return '해외 스태시 권리';
  if (p.tw) return '투웨이 계약';
  if (p.holdout) return '<span class="bad">미계약 · 캠프 불참</span>';
  if (p.team == null) return `FA${p.sal > 0 ? ` · ${p.salEst ? '시장 예상 ' : '요구 '}${mon(p.sal)} × ${p.years}년` : ''}`;
  const n = Math.max(1, Math.round(p.years || 1)); return `${mon(p.sal)} × ${n}년 <span class="dim">(${seasonLabel(G.year + n - 1)}까지)</span>${p.td ? ' <span class="warn">10일 계약</span>' : p.ng2 ? ' <span class="warn">비보장</span>' : ''}`;
}
function playerModal(id) {
  const p = findPlayer(+id); if (!p) return ''; if (p.team == null && !(p.sal > 0) && G.fa.includes(p)) { const o = marketEst(p, G.year); p.sal = o.sal; p.years = o.yrs; p.salEst = true; }   /* 요구액 전 FA: 시장 예상(그리기 격리 안에서만) */
  const tv = tvEst(p), l = estLabel(p);
  const flags = p.flag.filter(f => ['폭발', '거품', '정체', 'major_inj'].includes(f)).map(f => badge(f === 'major_inj' ? '큰 부상 이력' : f === '폭발' ? '🔥 역할 폭발' : f === '거품' ? '거품 의심' : '정체', f === '폭발' ? 'good' : f === 'major_inj' ? 'bad' : 'warn')).join('') + (typeof trqOpen === 'function' && trqOpen(p) ? badge('트레이드 요청 중', 'bad') : '');
  const mood = p.mood >= 70 ? '😊 좋음' : p.mood >= 45 ? '😐 보통' : '😠 불만';
  const ij = G.S && ['reg', 'po'].includes(G.phase) && G.S.inj[p.id];
  const z0 = p.ss && p.ss.g && G.phase === 'reg' ? p.ss : null, f0 = v => (v / z0.g).toFixed(1);
  const vC = grL(o2k(obsV(p)));
  const key = [`OVR ${gradeTxt(ovrRng(p), vC)} <span class="dim">${obsWho(p)}</span>`, `${pcConShort(p)} ${p.team != null && !p.tw && p.stashOf == null ? chip(l) : ''}`, `기분 ${mood}`,
    ij ? `<span class="bad">🩹 ${esc(ij.txt)}</span>` : '', z0 ? `이번 시즌 ${z0.g}경기 · <b>${f0(z0.pts)}</b>점 ${f0(z0.reb)}리바 ${f0(z0.ast)}어시` : ''];
  const head = summaryHeader({ logo: p.team != null ? logo(p.team, 'sm') : '', kicker: `${p.team != null ? teamName(p.team) : p.stashOf != null ? teamName(p.stashOf) + ' 드래프트 권리 (해외 스태시)' : 'FA'} · ${posKo(p)} · ${p.age}세`,
    title: p.name, sub: `${ARCH_KO[p.arch]}${p.arch2 ? ' / ' + ARCH_KO[p.arch2] : ''}${typeof isClo === 'function' && isClo(p) ? ' · 클로저' : ''}`, extra: flags, chips: key });
  const cont = panel('계약·가치', [[p.salEst ? '연봉(시장 예상)' : '연봉', p.td && p.team != null ? `${mon(p.sal)} <span class="small warn">${p.td.hs ? '하드십 ' : ''}10일 계약 ${p.td.n}/2 · 트레이드 불가</span>` : p.slotK && p.team != null && p.rookie ? `${mon(p.sal)} × ${p.years}년 <span class="small ${p.slotK === 'chip' ? 'good' : 'warn'}">${{ chip: '하위 지명 자극 — 증명 의지', cap: '루키 스케일 120% (상한)', base: '루키 스케일 100%', agree: '합류 거부 뒤 설득', forced: '캠프 불참 뒤 합류', trq: '합류 거부 — 트레이드 요청', camp: '캠프 불참 중', low: '슬롯 80% 하한 수용' }[p.slotK] || ''}</span>` : p.holdout ? `미계약 <span class="small bad">캠프 불참 중 (슬롯 ${mon(p.slot || p.sal)})</span>` : p.ng2 && p.team != null ? `${mon(p.sal)} × ${p.years}년 <span class="small warn">비보장 (개막 전 방출 시 데드캡 없음)</span>` : p.stashOf != null ? `해외 스태시 (드래프트 권리만 보유${p.stash && (p.stash.tr || []).length ? ' · 권리 이동: ' + p.stash.tr.map(x => `${x.d} ${ABBR[x.from]}→${ABBR[x.to]}`).join(', ') : ''})` : p.tw ? '투웨이 계약 (캡 미산입)' : `${mon(p.sal)} × ${p.years}년 ${chip(l)}${typeof kickTag === 'function' ? kickTag(p) : ''}${typeof wvTag === 'function' ? wvTag(p) : ''}${p.ext && p.ext.rs != null && typeof extDesc === 'function' ? ` <span class="small dim">연장 합의: ${extDesc(p.ext)} (현 계약 뒤)</span>` : ''}`],
    ['시장 추정 가치', mon(value(p, G.year, p.est))], ['트레이드 가치', `<span class="${tv < 0 ? 'bad' : 'good'}">${tv >= 0 ? '+' : ''}${tv.toFixed(0)} ${tv < -3 ? '→ ' + dumpCost(tv) : ''}</span>`]].map(([k, v]) => statRow(k, `<span>${v}</span>`)).join(''), { mt: 0 });
  const ssn = z0 ? `<div class="small"><b>이번 시즌 (게임 내 기록)</b> ${z0.g}경기 · ${f0(z0.min)}분 · ${f0(z0.pts)}점 ${f0(z0.reb)}리바 ${f0(z0.ast)}어시${z0.fga != null ? ` · 야투 ${gcPct(z0.fgm, z0.fga)} · 3점 ${gcPct(z0.tpm, z0.tpa)} · 자유투 ${gcPct(z0.ftm, z0.fta)} · 스틸 ${(z0.stl / (z0.gx || z0.g)).toFixed(1)} 블록 ${(z0.blk / (z0.gx || z0.g)).toFixed(1)} 턴오버 ${(z0.tov / (z0.gx || z0.g)).toFixed(1)}` : ''}</div>` : '';
  const psn = p.ps && G.po && typeof poShownOK === 'function' ? (() => { const z = { g: 0, min: 0, pts: 0, reb: 0, ast: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 }; p.ps.forEach((r, k) => { if (r && poShownOK(k)) for (const f in z) z[f] += r[f] || 0; }); if (!z.g) return ''; const f = v => (v / z.g).toFixed(1);
    return `<div class="small mt-6"><b>${G.phase === 'po' ? '이번' : '최근'} 플레이오프 (게임 내 기록)</b> ${z.g}경기 · ${f(z.min)}분 · ${f(z.pts)}점 ${f(z.reb)}리바 ${f(z.ast)}어시 · 야투 ${gcPct(z.fgm, z.fga)} · 3점 ${gcPct(z.tpm, z.tpa)} · 자유투 ${gcPct(z.ftm, z.fta)}</div>`; })() : '';
  const form = typeof formOf === 'function' && G.phase === 'reg' && formOf(p) ? (f => panel('폼 (최근 10경기)', `<div class="small">${f.k === 'hot' ? '<span class="good">▲ 상승세</span>' : f.k === 'cold' ? '<span class="bad">▼ 하락세</span>' : '→ 평소 수준'} — 최근 10경기 평균 ${f.p10.toFixed(1)}점, 시즌 평균 ${f.ps.toFixed(1)}점. 흐름 표시일 뿐 능력치(OVR)는 바뀌지 않습니다.</div>`))(formOf(p)) : '';
  const opn = h => h;   /* 패널은 기본으로 펼쳐 둔다 */   /* 전용 탭 안에서는 펼친 채로 */
  const pub = panel('공개 지표', tiles([['사용률 상한', `${(p.usgVis * 100).toFixed(0)}%`], ['TS%', `${(p.ts * 100).toFixed(1)}%`]]), { mt: 0 });
  const rt = typeof rtCard === 'function' ? rtCard(p) : '';
  const draftRep = p.draftRep ? panel('지명 당시 우리 평가', `<div class="small">현재 기량 ${rng1(p.draftRep.est, p.draftRep.sdN)} · 상한 ${rng1(p.draftRep.ceil, p.draftRep.sdC)} · 보고서 ${p.draftRep.n}건 (${esc(p.draftRep.who.join(', ') || '공개 정보')})</div><div class="small dim">과거 관측입니다. 이후 성장·부상으로 지금과 다를 수 있습니다.</div>`, { right: `${p.draftRep.d} 기준` }) : '';
  const press = p.draftPress ? `<div class="small dim">지명 당시 언론 평가: ${p.draftPress.n}순위 · 공개 빅보드 ${p.draftPress.bb}위${p.draftPress.k ? ' · ' + PRESS_K[p.draftPress.k] : ''} (${p.draftPress.d} 기준 외부 여론)</div>` : '';
  const P = {
    ov: `${typeof scoutRepCard === 'function' ? scoutRepCard(p) : ''}${form}${typeof gevCard === 'function' ? gevCard(p) : ''}${talkCard(p)}${typeof rumorCard === 'function' ? rumorCard(p) : ''}`,
    rt: pub + rt + (typeof skCard === 'function' ? panel('특기', skCard(p), { right: '실제 기록 기준 · 능숙·뛰어남·리그 정상급' }) : ''),
    rec: `${ssn || psn ? panel(G.phase === 'po' ? '이번 시즌·플레이오프' : '이번 시즌', `${ssn}${psn}`, { right: '게임 내 기록' }) : ''}${typeof olStashCard === 'function' ? olStashCard(p) : ''}${careerCardP(p)}${typeof awardsCard === 'function' ? awardsCard(p) : ''}${typeof atCard === 'function' ? atCard(p) : ''}${typeof realHistCard === 'function' ? realHistCard(p) : ''}${opn(gameLogP(p))}`,
    con: `${cont}${pfMiscCard(p)}${typeof twInfo === 'function' ? twInfo(p) : ''}`,
    per: typeof traitsPane === 'function' ? traitsPane(p) : '',
    bio: `${typeof bioLine === 'function' ? bioLine(p) : ''}${realInfo(p)}${(c => c ? panel('드래프트 컴바인', c.replace('small muted mt-6', 'small'), { mt: 0 }) : '')(typeof cmbPlayerCard === 'function' ? cmbPlayerCard(p) : '')}${draftRep}${press}`
  };
  if (!P.ov) P.ov = '<div class="small muted">스카우팅 리포트가 아직 없습니다. 능력치·기록 탭을 보세요.</div>';
  const T = PT_TABS.filter(([k]) => k === 'ov' || /\S/.test(P[k].replace(/<[^>]*>/g, ''))), want = UI.modal && UI.modal.t === 'player' && String(UI.modal.v) === String(p.id) && UI.modal.tab, cur = T.some(([k]) => k === want) ? want : 'ov';
  const bar = tabBar(T, cur, 'ptab', { cls: 'ptabs' });
  const panes = T.map(([k]) => `<div class="ptp" role="tabpanel" data-p="${k}"${k === cur ? '' : ' hidden'}>${P[k]}</div>`).join('');
  return `<div class="modal wide pcard">${head}${bar}${panes}
  <div class="row">${typeof tbHas === 'function' && p.team === me() && !p.tw ? `<button class="btn" data-a="tblk" data-v="${p.id}" aria-pressed="${tbHas(p.id)}">${tbHas(p.id) ? '트레이드 블록에서 내리기' : '트레이드 블록에 올리기'}</button>` : ''}${typeof wtHas === 'function' ? `<button class="btn" data-a="watch" data-v="${p.id}" aria-pressed="${wtHas(p.id)}">${wtHas(p.id) ? '★ 관심 선수 해제' : '☆ 관심 선수 등록'}</button>` : ''}<button class="btn" data-a="close">닫기</button></div></div>`;
}
/* 구단 카드: 공개 정보만(성적·페이롤·로스터 추정 OVR·보유 지명권 수). 재정 등급·예산·시설·AI 평가값은 비공개 */
function teamModal(t) {
  t = +t; const rec = G.S ? G.S.rec[t] : null, pay = payroll(t), k = price(G.year), L = G.teams[t].slice().sort((a, b) => b.est - a.est), pk = typeof picksOf === 'function' ? picksOf(t).length : null;
  const tax = pay > P.TAX * k ? '<span class="bad">택스 초과</span>' : pay > capNow() ? '<span class="gold">캡 초과</span>' : '<span class="good">캡 아래</span>';
  const info = kv([['성적', rec ? `${rec[0]}-${rec[1]}` : '시즌 전'], ['컨퍼런스', conf(t) === 'E' ? '동부' : '서부'], ['페이롤', `${mon(pay)} ${tax}`], ['로스터', `${L.length}명`], ...(typeof tacPub === 'function' && G.phase === 'reg' && t !== me() ? [['경기 경향', tacPub(t)]] : []), ...(stashOfTeam(t).length ? [['해외 스태시 권리', `${stashOfTeam(t).length}명 (로스터 미포함)`]] : []), ...(pk != null ? [['보유 지명권', `${pk}장`]] : [])]);
  const roster = `<table>${L.map(p => `<tr class="clk" data-a="player" data-v="${p.id}"><td>${p.name}</td><td class="muted">${posKo(p)}</td><td class="r">${p.age}</td><td class="r"><b>${ovrShow(p)}</b></td><td class="r muted">${p.tw ? '투웨이' : mon(p.sal)}</td></tr>`).join('')}</table>`;
  const rv = typeof rivLv === 'function' ? Object.entries(G.riv || {}).map(([k, r]) => { const [x, y] = k.split('_').map(Number); return (x === t || y === t) && rivLv(r) ? [x === t ? y : x, r] : null; }).filter(Boolean).sort((p_, q_) => q_[1].h - p_[1].h) : [];
  const rvH = rv.length ? `<div class="small mt-8"><b>라이벌</b> ${rv.map(([o, r]) => `${ABBR[o]} <span class="muted">${rivLv(r)}${r.po.length ? ` · PO ${r.po.length}번(${r.po.filter(z => z[2] === t).length}승)` : ''}</span>`).join(' · ')}</div>` : '';
  return `<div class="modal wide pcard">${summaryHeader({ logo: logo(t, 'sm'), kicker: `구단 · ${conf(t) === 'E' ? '동부' : '서부'}`, title: TEAMS[t][1], chips: [rec ? `성적 <b>${rec[0]}-${rec[1]}</b>` : '시즌 전', `페이롤 ${mon(pay)} ${tax}`, `로스터 ${L.length}명`] })}<div class="grid g2 gtop">${panel('개요', info + rvH, { mt: 0 })}${panel('로스터 (추정 OVR)', `<div class="ovf">${roster}</div>`, { mt: 0 })}</div>
  <div class="row">${t !== me() ? btn('이 구단과 트레이드', 'mlink', { k: 'tteam', v: t, p: 1 }) : ''}<button class="btn" data-a="close">닫기</button></div></div>`;
}
function boxModal(day) {   /* 경기센터 (gamecenter.js): 스코어보드·쿼터·전술·박스·하이라이트·감독/팬·다음 경기 */
  const g = typeof lvFind === 'function' ? lvFind(day) : String(day)[0] === 'p' ? (G.poLog || [])[+String(day).slice(1)] : G.userLog.find(x => x.day === +day); if (!g || (g.po && !poShownOK(g.rd))) return ''; const u = me(), nx = typeof gcPost === 'function' && g.bh.length && g.bh[0].fga != null;
  const QN = ['1Q', '2Q', '3Q', '4Q', 'OT', '2OT', '3OT'], q = g.q, rp = UI.modal.qs, nq = q ? 4 + (g.ot || 0) : 0, shown = q && rp != null ? rp : nq;   // 쿼터별로 다시 보기: rp = 공개한 쿼터 수
  const qv = (side, i) => i < 4 ? q[side][i] : q[side === 'h' ? 'oh' : 'oa'] ? q[side === 'h' ? 'oh' : 'oa'][i - 4] : q[side === 'h' ? 'oth' : 'ota'], cum = side => { let v = 0; for (let i = 0; i < shown; i++) v += qv(side, i); return v; };
  const lv = UI.modal && UI.modal.lv && g.ev && typeof lvCard === 'function' ? UI.modal.lv : null, lvS = lv ? lvState(g, lv.c) : null;   // 중계 보기(live.js)
  let sh = q && shown < nq ? cum('h') : g.ph, sa = q && shown < nq ? cum('a') : g.pa; const done = lvS ? lvS.done : !q || shown >= nq;   // 중계 중에는 쿼터 표 합계 = 끝난 쿼터까지(지금 점수는 중계 칸이 보여 줌)
  const tags = done ? [g.ot ? `<span class="tag">${g.ot > 1 ? g.ot + '차 연장' : '연장'}</span>` : '', g.fo ? '<span class="tag">6반칙 퇴장</span>' : '', g.cl && g.cl.close ? '<span class="tag">3점 차 이내 접전</span>' : '', g.cl && g.cl.flip ? '<span class="tag">막판 역전</span>' : ''].join(' ') : `<span class="tag">${shown === 0 ? '경기 전' : shown <= 4 ? QN[shown - 1] + ' 종료' : QN[shown - 1] + ' 종료'}</span>`;
  const side = (t, v, w) => `<div class="tc">${logo(t, 'lg')}<div><b>${ABBR[t]}</b> <span class="small muted">${t === g.h ? '홈' : '원정'}</span></div><div class="bignum ${done ? (w ? 'good' : 'dim') : ''}">${v}</div></div>`;
  const board = lvS && !done ? '' : `<div class="fx fx-c fx-around my-8">${side(g.a, sa, g.pa > g.ph)}<b class="muted">@</b>${side(g.h, sh, g.ph > g.pa)}</div><div class="tc small">${tags}</div>`;
  const qt = q ? `<table class="mt-8 gc-q"><tr><th></th>${QN.slice(0, nq).map(z => `<th class="r">${z}</th>`).join('')}<th class="r">합계</th></tr>${[['a', g.a], ['h', g.h]].map(([sd, t]) => `<tr><td><b>${ABBR[t]}</b></td>${Array.from({ length: nq }, (_, i) => `<td class="r">${i < shown ? qv(sd, i) : '·'}</td>`).join('')}<td class="r"><b>${sd === 'h' ? sh : sa}</b></td></tr>`).join('')}</table>
    ${lv ? lvCard(g, lv) : `<div class="row">${g.ev ? btn('▶ 중계로 보기', 'lvgo', { s: 1 }) : ''}${shown < nq ? btn(shown === 0 ? '1쿼터 보기' : '다음 쿼터 ›', 'gcq', { s: 1, v: shown + 1 }) + btn('결과 바로 보기', 'gcq', { s: 1, v: nq }) : btn('쿼터별로 다시 보기', 'gcq', { s: 1, v: 0 })}</div>`}` : '<div class="small dim">이 경기는 쿼터 기록 이전 세이브에서 치러졌습니다.</div>';
  const wpC = g.wp && g.wp.length >= 48 && typeof gcWpSvg === 'function' ? card(`승리 확률 흐름 (${ABBR[u === g.a ? g.a : g.h]} 기준)`, gcWpSvg(g, u === g.a, shown), { cls: 'flat' }) : '';
  const xpC = done && g.xp && g.bh.length && g.ba.length ? (() => { const fp = L => { const T = gcSum(L); return T.pts - T.ftm; }, row = (t, x, a) => [ABBR[t], `기대 ${x.toFixed(1)} · 실제 ${a} (${a - x >= 0 ? '+' : ''}${(a - x).toFixed(1)})`];   /* 슛 품질(engine.js pxGame xp): 야투마다 성공 확률 × 2·3점의 합 */
    return card('슛 품질 (야투 기대 득점)', kv([row(g.a, g.xp[1], fp(g.ba)), row(g.h, g.xp[0], fp(g.bh))]) + '<div class="small muted mt-6">기대 득점은 슛마다 성공 확률(슈터·구역·수비·슛 시계)에 2점·3점을 곱해 더한 값입니다. 실제가 더 높으면 평소보다 잘 들어간 경기입니다.</div>', { cls: 'flat' }); })() : '';
  const luC = done && g.lu ? (() => { const nm = {}; for (const z of g.bh.concat(g.ba)) nm[z.id] = z.n; const sn = id => { const n = nm[id] || '?', i = n.lastIndexOf(' '); return esc(i > 0 ? n.slice(i + 1) : n); };   /* 5인 조합(engine.js pxGame lu): 함께 뛴 시간 상위 3 */
    const side = (t, U) => `<div class="small mt-6"><b>${ABBR[t]}</b></div>` + (U || []).map(([ids, m, pm]) => `<div class="small">${ids.map(sn).join(' · ')} — ${m.toFixed(1)}분 · <b class="${pm > 0 ? 'good' : pm < 0 ? 'neg' : ''}">${pm > 0 ? '+' : ''}${pm}</b></div>`).join('');
    return card('주요 5인 조합 (함께 뛴 시간 · 득실)', side(g.a, g.lu[1]) + side(g.h, g.lu[0]), { cls: 'flat' }); })() : '';
  const adC = done && g.ad && typeof coDesc === 'function' ? (() => { const nm = {}; for (const z of g.bh.concat(g.ba)) nm[z.id] = z.n;   /* 경기 중 전술 조정(engine.js pxGame ad, ingame.js aiCo): 쿼터 끝마다 감독(또는 직접 지휘)이 바꾼 설정 */
    return card('경기 중 전술 조정', g.ad.map(([qi, k, pace, off, def, rot, own, tr]) => `<div class="small">${qi + 2}쿼터부터 <b>${ABBR[k ? g.a : g.h]}</b>${own ? ' (직접 지휘)' : ''}: ${esc(coDesc({ pace, off, def, rot, trap: tr }, nm))}</div>`).join(''), { cls: 'flat' }); })() : '';
  const tac = o => o ? `${TAC_OFF[o.off]} · ${TAC_DEF[o.def]} · 템포 ${TAC_PACE[o.pace]}` : '—';
  const plN = g.po ? [g.lock ? Object.entries(g.lock).map(([t, id]) => `<div class="small mt-6">${ABBR[t === String(g.h) ? g.a : g.h]} 에이스 잠금 → ${ABBR[t]} ${esc((findPlayer(id) || { name: '?' }).name)}</div>`).join('') : '', (g.sw || []).map(([t, f, to]) => `<div class="small mt-6">${ABBR[t]}: 2패 뒤 공격 전환 ${TAC_OFF[f]} → ${TAC_OFF[to]}</div>`).join(''), g.g7 ? '<div class="small gold mt-6">7차전</div>' : ''].join('') : '';
  const adjN = plN + (g.adj ? [[g.h, g.adj[0]], [g.a, g.adj[1]]].filter(z => z[1]).map(([t]) => `<div class="small mt-6">${ABBR[t]}: 직전 경기 패배 뒤 감독이 조정한 경기</div>`).join('') : '');
  const tacC = g.th || g.ta ? card('양 팀 전술 (경기에서 드러난 것)', kv([[ABBR[g.a], tac(g.ta)], [ABBR[g.h], tac(g.th)]]) + adjN + (g.cl && g.cl.clo ? `<div class="small mt-6">막판 승부를 이긴 쪽 클로저형: <b>${esc(g.cl.clo)}</b></div>` : ''), { cls: 'flat' }) : '';
  const pfOn = g.bh.length && g.bh[0].pf != null, tbl = (t, L) => { const T = gcSum(L), R = z => nx ? `<td class="r" data-l="STL">${z.stl}</td><td class="r" data-l="BLK">${z.blk}</td><td class="r" data-l="TOV">${z.tov}</td><td class="r" data-l="FG">${z.fgm}-${z.fga}</td><td class="r" data-l="3P">${z.tpm}-${z.tpa}</td><td class="r" data-l="FT">${z.ftm}-${z.fta}</td>${pfOn ? `<td class="r" data-l="PF">${z.pf}</td>` : ''}` : '';
    return `<h3 class="m-12-4">${logo(t, 'sm')} ${TEAMS[t][1]}</h3><div class="oa"><table class="gc-box"><tr><th>선수</th><th class="r">MIN</th><th class="r">PTS</th><th class="r">REB</th><th class="r">AST</th>${nx ? '<th class="r">STL</th><th class="r">BLK</th><th class="r">TOV</th><th class="r">FG</th><th class="r">3P</th><th class="r">FT</th>' + (pfOn ? '<th class="r">PF</th>' : '') : ''}</tr>
    ${L.map(z => `<tr class="clk" data-a="player" data-v="${z.id}"><td>${esc(z.n)}${z.fo ? ' <span class="tag">6반칙 퇴장</span>' : ''}${z.hurt ? ' <span class="tag bad">경기 중 부상</span>' : ''}</td><td class="r" data-l="MIN">${z.min}</td><td class="r" data-l="PTS"><b>${z.pts}</b></td><td class="r" data-l="REB">${z.reb}</td><td class="r" data-l="AST">${z.ast}</td>${R(z)}</tr>`).join('')}
    <tr class="hl"><td><b>팀 합계</b></td><td class="r">${T.min}</td><td class="r"><b>${T.pts}</b></td><td class="r">${T.reb}</td><td class="r">${T.ast}</td>${R(T)}</tr>
    ${nx ? `<tr><td class="small muted">성공률</td><td colspan="7"></td><td class="r small">${gcPct(T.fgm, T.fga)}</td><td class="r small">${gcPct(T.tpm, T.tpa)}</td><td class="r small">${gcPct(T.ftm, T.fta)}</td></tr>` : ''}</table></div>${g.dnp && g.dnp[t] && g.dnp[t].length ? `<div class="small dim mt-6">휴식(DNP): ${g.dnp[t].map(z => `${esc(z[1])} <span class="small">(${RL_WHY[z[2]] || '휴식'})</span>`).join(', ')}</div>` : ''}${g.b2b && g.b2b[t === g.h ? 0 : 1] ? '<div class="small mt-6"><span class="tag warn">B2B</span> 백투백 2차전</div>' : ''}`; };
  let post = '';
  if (done && nx) { const hl = gcHighlights(g), cm = gcPost(g), x = stfOf(u, 'hc');
    post = `<div class="grid g2 gtop mt-8">${card('기록 하이라이트', hl.length ? `<ul>${hl.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : empty('눈에 띄는 개인 기록은 없었습니다'), { cls: 'flat' })}${card(`${x ? esc(x.name) + ' 감독' : '코치진'} 경기 후`, `<ul>${cm.map(z => `<li>"${esc(z)}"</li>`).join('')}</ul><div class="small muted mt-6">팬 반응: ${esc(gcFan(g))}</div>`, { cls: 'flat' })}</div>`; }
  let nxt = ''; const S = G.S;
  if (done && G.phase === 'reg' && S && S.day < 82 && g === G.userLog[G.userLog.length - 1]) { for (let d = S.day; d < Math.min(82, S.day + 6) && !nxt; d++) { const z = (S.sched[d] || []).find(([h, a]) => h === u || a === u); if (z) { const op = z[0] === u ? z[1] : z[0]; nxt = `<div class="small mt-8"><b>다음 경기</b> · ${z[0] === u ? 'vs' : '@'} ${teamName(op)} (${d === S.day ? '다음 경기일' : d - S.day + 1 + '번째 경기일'}) · 상대 경향(경기 관찰): ${tacPub(op)} ${btn('전술 준비', 'gcprep', { s: 1 })}</div>`; } } }
  const head = g.rp ? esc(g.rp) : g.po ? (() => { const [m, o] = poMy(g, u); return `플레이오프 ${G.po.rounds[g.rd]} ${g.gi}차전${done ? ` · 이 경기 후 시리즈 ${ABBR[u]} ${m}-${o}` : ''} ${btn('시리즈 보기', 'series', { s: 1, v: g.sid })}`; })() : `${g.day + 1}번째 경기일`;
  return `<div class="modal wide"><div class="k">경기센터 · ${head}</div>${board}${qt}${wpC}${xpC}${luC}${adC}${typeof tmCard === 'function' ? tmCard(g, shown) : ''}${done ? tacC + tbl(g.a, g.ba) + tbl(g.h, g.bh) : '<div class="small muted mt-8">다시 보기 중 — 박스스코어·하이라이트는 경기가 끝나면 나옵니다.</div>'}${post}${nxt}
  <div class="small dim mt-8">점수·쿼터·박스 기록은 포제션 단위 경기 엔진이 선수 세부 능력치·성향으로 치른 결과입니다(중계 기록은 우리 팀 최근 경기와 그 시즌 플레이오프만 남김). 슈팅 비중·성공률 기준은 2025-26 리그 평균(Basketball-Reference, 2026-12-10 열람)에 맞춘 설계 추정입니다.</div>
  <div class="row">${g.ev && typeof rpToggle === 'function' ? btn(g.rp || rpFind(g) >= 0 ? '보관함에서 빼기' : '★ 명경기 보관', 'rpsave', { s: 1 }) : ''}<button class="btn" data-a="close">닫기</button></div></div>`;
}
function seriesModal(i) {   /* 플레이오프 시리즈(gamecenter.js): 경기별 결과·서사·주요 선수·우리 시리즈 로테이션 */
  const s = poSeries(+i); if (!s) return ''; const u = me(), P = G.po, a = s.a != null ? s.a : s.games.length ? s.games[0][0] : s.w, b = s.b != null ? s.b : a === s.w ? s.l : s.w, mine = a === u || b === u;
  const wins = t => s.games.filter(([h, ph, pa]) => (ph > pa) === (h === t)).length, sd = t => poSeed(t);
  const side = t => `<div class="tc">${logo(t, 'lg')}<div><b>${ABBR[t]}</b> ${s.round < 3 && sd(t) ? `<span class="small muted">${sd(t)}번 시드</span>` : ''}</div><div class="bignum ${s.live ? '' : t === s.w ? 'good' : 'dim'}">${wins(t)}</div></div>`;
  const tags = poTags(s).map(z => `<span class="tag">${z}</span>`).join(' ');
  let wa = 0, wb = 0; const rows = s.games.map(([h, ph, pa, ot, cl], k) => { const aw = (ph > pa) === (h === a); if (aw) wa++; else wb++; const aw2 = h === a ? b : a, li = mine ? (G.poLog || []).findIndex(z => z.sid === +i && z.gi === k + 1) : -1;
    return `<tr${li >= 0 ? ` class="clk" data-a="box" data-v="p${li}"` : ''}><td>${k + 1}차전</td><td class="muted small" data-l="장소">${ABBR[h]} 홈</td><td data-l="점수">${ABBR[aw2]} <b>${pa}</b> @ ${ABBR[h]} <b>${ph}</b></td><td data-l="승">${ABBR[ph > pa ? h : aw2]}</td><td class="r" data-l="시리즈">${ABBR[a]} ${wa}-${wb}</td><td class="small" data-l="비고">${[ot ? '연장' : '', cl ? '접전' : ''].filter(Boolean).join(' · ')}${li >= 0 ? ' <span class="muted">경기센터 ›</span>' : ''}</td></tr>`; }).join('');
  const lead = s.lead ? `<div class="grid g2 gtop mt-8">${[a, b].map(t => card(`${TEAMS[t][1]} 주요 선수 (시리즈 평균)`, `<table><tr><th>선수</th><th class="r">MIN</th><th class="r">PTS</th><th class="r">REB</th><th class="r">AST</th></tr>${(s.lead[t] || []).map(e => `<tr class="clk" data-a="player" data-v="${e.id}"><td>${esc(e.n)}</td><td class="r">${(e.min / e.g).toFixed(1)}</td><td class="r"><b>${(e.pts / e.g).toFixed(1)}</b></td><td class="r">${(e.reb / e.g).toFixed(1)}</td><td class="r">${(e.ast / e.g).toFixed(1)}</td></tr>`).join('')}</table>`, { cls: 'flat' })).join('')}</div>` : '';
  const pname = id => { const p = findPlayer(id); return p ? esc(p.name) : '상대 에이스'; };
  const planT = t => { const o = t === a ? b : a, p = (s.plan || (s.st && s.st.plan) || {})[t], sw = (s.sw || (s.st && s.st.sw) || {})[t], lk = s.lock || (s.st && s.st.lock) || {}, L = [];
    if (p && p.lock) L.push(`에이스 잠금 — ${pname(lk[o])}`); if (p && p.g7 && s.x + s.y === 7) L.push('7차전 에이스 몰아주기');
    if (sw) { let w = 0, l = 0; s.games.slice(sw.gi - 1).forEach(([h, ph, pa]) => { if ((ph > pa) === (h === t)) w++; else l++; }); L.push(`${sw.gi}차전부터 공격 전환 ${TAC_OFF[sw.from]} → ${TAC_OFF[sw.to]} (전환 뒤 ${w}승 ${l}패)`); }
    return `<div class="small"><b>${ABBR[t]}</b> ${p ? `<span class="dim">(${p.by === 'gm' ? 'GM 지정' : '감독 결정'})</span>` : ''}: ${L.join(' · ') || '특별한 조정 없음'} <span class="dim">· 로테이션 ${poDepthWord(poDepth(t))}</span></div>`; };
  const plan = s.plan || s.st ? card('양 팀 게임 플랜 (시리즈에서 드러난 것)', planT(a) + planT(b), { cls: 'flat', mt: 8 }) : '';
  const fm = s.round === 3 && P.fmvp ? card('파이널 MVP', `<div><b class="clk" data-a="player" data-v="${P.fmvp.id}">${esc(P.fmvp.n)}</b> (${ABBR[P.fmvp.t]}) — 파이널 평균 ${(P.fmvp.pts / P.fmvp.g).toFixed(1)}점 ${(P.fmvp.reb / P.fmvp.g).toFixed(1)}리바 ${(P.fmvp.ast / P.fmvp.g).toFixed(1)}어시</div>${P.fmvp.alt ? `<div class="small muted mt-6">논란: ${esc(P.fmvp.alt.n)}(${ABBR[P.fmvp.alt.t]}, 평균 ${(P.fmvp.alt.pts / P.fmvp.alt.g).toFixed(1)}점 ${(P.fmvp.alt.reb / P.fmvp.alt.g).toFixed(1)}리바 ${(P.fmvp.alt.ast / P.fmvp.alt.g).toFixed(1)}어시)${P.fmvp.alt.t !== s.w ? '가 진 팀에서 더 나은 기록을 냈다는 목소리' : '도 받을 만했다는 목소리'}가 나옵니다.</div>` : ''}<div class="small dim mt-6">선정 기준(게임 내 기록): 우승팀 선수 중 파이널 평균 득점·리바운드·어시스트 합산 1위.</div>`, { cls: 'flat', mt: 8 }) : '';
  let rot = '';
  if (mine) { const L = (G.poLog || []).filter(z => z.sid === +i), M = {}; let adj = 0, adjO = 0;
    for (const g of L) { const my = g.h === u ? g.bh : g.ba; for (const z of my) { const e = M[z.id] = M[z.id] || { n: z.n, g: 0, min: 0 }; e.g++; e.min += z.min; } if (g.adj) { if (g.adj[g.h === u ? 0 : 1]) adj++; if (g.adj[g.h === u ? 1 : 0]) adjO++; } }
    const R = Object.values(M).sort((p, q) => q.min - p.min), g0 = L[0], tac = o => o ? `${TAC_OFF[o.off]} · ${TAC_DEF[o.def]} · 템포 ${TAC_PACE[o.pace]}` : '—', op = a === u ? b : a;
    rot = card('우리 시리즈 운영', `<div class="small">${R.length}명 출전 — ${R.map(e => `${esc(e.n)} ${(e.min / L.length).toFixed(0)}분`).join(' · ')}</div>
    ${g0 ? `<div class="small mt-6">전술(1차전에서 드러난 것): 우리 ${tac(g0.h === u ? g0.th : g0.ta)} / ${ABBR[op]} ${tac(g0.h === u ? g0.ta : g0.th)}</div>` : ''}
    <div class="small mt-6">직전 경기 패배 뒤 감독 조정: 우리 ${adj}경기 · ${ABBR[op]} ${adjO}경기</div><div class="small dim mt-6">플레이오프에는 감독이 로테이션을 8명 안팎으로 줄입니다. 경기별 박스는 표에서 경기를 누르면 경기센터로 열립니다.</div>`, { cls: 'flat', mt: 8 }); }
  return `<div class="modal wide"><div class="k">${seasonLabel()} 플레이오프 · ${P.rounds[s.round]}${s.c !== '-' ? ' · ' + (s.c === 'E' ? '동부' : '서부') : ''}</div><div class="fx fx-c fx-around my-8">${side(a)}<b class="muted">vs</b>${side(b)}</div><div class="tc small">${tags}</div>
  <div class="oa"><table class="mt-8"><tr><th>경기</th><th>장소</th><th>점수</th><th>승</th><th class="r">시리즈</th><th>비고</th></tr>${rows}</table></div>${fm}${plan}${lead}${rot}
  <div class="small dim mt-8">시리즈 결과·점수는 경기 엔진 결과입니다. 선수 기록은 그 결과를 나눈 게임 내 기록이고, 1·2·5·7차전은 상위 팀 홈입니다.</div><div class="row"><button class="btn" data-a="close">닫기</button></div></div>`;
}
function extModal(m) {
  const p = findPlayer(m.data.pid); G.extAsk = G.extAsk || {}; const o = G.extAsk[p.id] || (G.extAsk[p.id] = marketOffer(p, G.year + 1, 0)); const d = UI.modal.ext || (UI.modal.ext = { sal: Math.round(o.sal * 10) / 10, yrs: o.yrs });
  return `<div class="modal"><div class="k">연장 협상 (내년부터 적용)</div><h2>${p.name}</h2><div class="small muted">${p.age}세 · 추정 OVR ${ovrShow(p)} · 에이전트 요구 ≈ ${mon(o.sal * 1.02)} × ${o.yrs}년 (기분 ${p.mood >= 70 ? '좋음' : p.mood >= 45 ? '보통' : '불만'})</div>
  <div class="fx fx-c fx-wrap g16 my-14"><label>연봉 ($M) <input type="number" step="0.1" min="1" max="${Math.round((typeof extCap === 'function' ? extCap(p).sal : 70) * 10) / 10}" value="${d.sal}" data-in="sal"></label><label>기간 <select data-in="yrs">${[1, 2, 3, 4, 5].slice(0, typeof extCap === 'function' ? extCap(p).yrs : 5).map(y => `<option ${y === d.yrs ? 'selected' : ''}>${y}</option>`).join('')}</select>년</label></div>
  <div id="extmsg" class="small">${UI.modal.msg || ''}</div><div class="row"><button class="btn" data-a="close">나중에</button><button class="btn p" data-a="extgo" data-v="${m.id}">이 조건으로 제안</button></div></div>`;
}
function budgetTalkModal(c, who, f, lab) {
  const o = ensureOwner(), open = c.st !== 'closed', acts = open ? actionsFor(c) : [], turns = c.turns.map(t => `<div class="bub ${t.who}"><div class="who">${esc(lab[t.who])}</div>${esc(t.txt)}</div>`).join(''), pay = payroll(me());
  let form = '';
  if (UI.modal.inp === 'budget') { f.item = f.item || 'pay'; const dflt = f.item === 'pay' ? Math.ceil(o.pay + 3) : Math.round(((f.item === 'invest' ? o.inv + 4 : o.scout + 1)) * 10) / 10; if (f.amt == null || f.amtItem !== f.item) { f.amt = dflt; f.amtItem = f.item; }
    form = `<div class="tform"><select data-tin="item" data-a="bitem"><option value="pay" ${f.item === 'pay' ? 'selected' : ''}>페이롤 상한</option><option value="scout" ${f.item === 'scout' ? 'selected' : ''}>스카우트 운영 예산</option><option value="invest" ${f.item === 'invest' ? 'selected' : ''}>시설·의료 투자 예산</option></select> → $<input type="number" step="0.5" value="${f.amt}" data-tin="amt">M <button class="btn p" data-a="tsay" data-k="ask">이 금액으로 요청</button></div>`; }
  if (UI.modal.inp === 'wins') { f.wins = f.wins || G.goal.wins; form = `<div class="tform">시즌 <input type="number" min="15" max="70" value="${f.wins}" data-tin="wins">승 이상 <button class="btn p" data-a="tsay" data-k="prom">약속한다</button></div>`; }
  return `<div class="modal wide talk"><div class="k">구단주 예산 면담 · ${c.round}번째 발언 · ${c.st === 'tentative' ? '<b>합의 직전(확정 대기)</b>' : open ? '진행 중' : '종료: ' + esc(c.summary || '')}</div>
  <h2>${esc(who.name)}</h2><div class="small muted">현재 승인: 페이롤 상한 ${mon(o.pay)} (우리 ${mon(pay)}) · 스카우트 운영 ${mon(o.scout)} · 시설 투자 ${mon(o.inv)} · 이번 시즌 면담 ${o.n}/${OWN_MEET}회${o.prom.some(q => q.st === 'open') ? ' · 진행 중인 성과 약속 ' + o.prom.filter(q => q.st === 'open').map(q => q.wins + '승').join(', ') : ''}<br>관계: ${esc(relWords(G.people.OWN))}</div>
  <div class="chat" id="chat">${turns}</div>
  ${open ? `<div class="chips">${acts.map(x => `<button class="chip2 ${x.k === 'confirm' ? 'p' : ''}" data-a="tact" data-k="${x.k}"${x.input ? ` data-inp="${x.input}"` : ''}>${esc(x.l)}</button>`).join('')}</div>${form}
  <div class="tform"><input type="text" class="tfree" placeholder="직접 말하기 (예: 페이롤 215로 올려 주세요 / 40승 약속하겠습니다)" value="${esc(f.text || '')}" data-tin="text"><button class="btn" data-a="tsay" data-k="text">말하기</button></div>
  <div class="small dim">구단주의 말은 의견이며 실제 변경은 '확정'을 눌렀을 때만 일어납니다. 허위 근거는 신뢰를 깎고, 약속은 시즌 말에 판정됩니다.</div>` : ''}
  <div class="row">${open ? '<button class="btn" data-a="close">보류 (나중에 계속)</button>' : '<button class="btn p" data-a="close">닫기</button>'}</div></div>`;
}
function waiveModal(pid) {
  const p = findPlayer(pid); if (!p || p.team !== me()) return ''; const I = waiveInfo(p), A = guarAmts(p), k = price(G.year), pay = I.pay, dc = deadOf(me());
  const line = (lab, v) => `<tr><td>${lab}</td><td class="r ${v > P.AP2 * k ? 'bad' : v > P.TAX * k ? 'gold' : ''}">${mon(v)}</td></tr>`, lock = G.phase === 'reg' && G.teams[me()].length <= 13;
  const sched = A.map((a, i) => `<span class="pill">${seasonLabel(G.year + i)} ${mon(a)}</span>`).join(' ');
  const body = I.ng ? `<div class="card my-10"><b class="good">비보장 캠프 계약</b><div class="small muted">프리시즌·오프시즌의 최저 연봉급 1년 계약은 데드캡 없이 방출할 수 있습니다. 시즌이 시작되면 보장됩니다.</div></div>`
    : `<div class="small my-8">잔여 보장 연봉: ${sched} <b>합계 ${mon(I.plain.total)}</b></div>
    <table><tr><th></th><th class="r">올해 페이롤</th><th class="r">부담 기간</th></tr>
    <tr><td>현재</td><td class="r">${mon(pay)}</td><td class="r">—</td></tr>
    <tr><td>일반 방출</td><td class="r ${I.after > P.TAX * k ? 'gold' : ''}">${mon(I.after)}</td><td class="r">${I.plain.amts.length}시즌 (매년 연봉표대로)</td></tr>
    <tr><td>스트레치 방출</td><td class="r ${I.afterSt > P.TAX * k ? 'gold' : ''}">${mon(I.afterSt)}</td><td class="r">${I.st.noStr ? `<span class="bad small">${I.st.noStr}</span>` : `${I.st.amts.length}시즌 (${I.st.amts.length > 1 && Math.abs(I.st.amts[0] - I.st.amts[1]) > 1e-6 ? `올해 ${mon(I.st.amts[0])} 그대로, 이후 매년 ${mon(I.st.amts[1])}` : `매년 ${mon(I.st.amts[0])}`}, 잔여×2+1년)`}</td></tr></table>
    <div class="small muted mt-8">방출해도 보장 연봉은 사라지지 않고 데드캡으로 페이롤(캡·택스·에이프런·구단주 상한)에 남습니다. 스트레치는 올해 부담을 줄이지만 부담이 길게 이어집니다. 바이아웃은 선수와 협상해 보장액 일부를 포기시키는 방법입니다. 현재 우리 데드캡 ${mon(dc)}(페이롤의 ${(dc / Math.max(1, pay) * 100).toFixed(0)}%) — 20%를 넘으면 프런트 무능 논란이 됩니다.</div>`;
  return `<div class="modal"><div class="k">방출 · ${esc(p.name)}</div><h2>${esc(p.name)} <span class="small muted">${p.age}세 · ${mon(p.sal)} × ${p.years}년</span></h2>${body}${lock ? '<div class="bad small">시즌 중 로스터는 최소 13명이라 지금은 방출할 수 없습니다.</div>' : ''}
  <div class="row mt-12"><button class="btn d" data-a="wdo" data-k="plain" data-v="${p.id}" ${lock ? 'disabled' : ''}>${I.ng ? '방출 (비용 없음)' : '일반 방출'}</button>${I.ng ? '' : `<button class="btn" data-a="wdo" data-k="stretch" data-v="${p.id}" ${lock || I.st.noStr ? 'disabled' : ''}>스트레치 방출</button><button class="btn p" data-a="bostart" data-v="${p.id}" ${I.boOk && !lock ? '' : 'disabled'}>바이아웃 협상…</button>`}<button class="btn" data-a="close">취소</button></div></div>`;
}
function deadCard() {
  const L = deadList(me()), dc = deadOf(me()), pay = payroll(me()), lg = [...Array(30).keys()].filter(t => t !== me() && deadOf(t) > 0).sort((a, b) => deadOf(b) - deadOf(a)).slice(0, 6), nxt = [0, 1, 2, 3, 4];
  return `<div class="card"><h3>데드캡 <span class="r">올해 <b>${mon(dc)}</b>${dc ? ` · 페이롤의 ${(dc / Math.max(1, pay) * 100).toFixed(0)}%` : ''}</span></h3>${L.length ? `<table><tr><th>선수</th><th>방식</th>${nxt.map(i => `<th class="r">${seasonLabel(G.year + i)}</th>`).join('')}<th class="r">잔여</th></tr>${L.map(e => `<tr><td>${esc(e.name)}</td><td class="small muted">${DEAD_KIND[e.kind] || e.kind}</td>${nxt.map(i => `<td class="r">${e.amts[i] ? mon(e.amts[i]) : '—'}</td>`).join('')}<td class="r">${mon(e.amts.reduce((a, b) => a + b, 0))}</td></tr>`).join('')}<tr><td><b>합계</b></td><td></td>${nxt.map(i => `<td class="r"><b>${deadAfter(me(), i) ? mon(deadAfter(me(), i)) : '—'}</b></td>`).join('')}<td class="r"><b>${mon(L.reduce((a, e) => a + e.amts.reduce((x, y) => x + y, 0), 0))}</b></td></tr></table>` : '<div class="scrow empty">남아 있는 데드캡이 없습니다.</div>'}
  <div class="small muted mt-8">방출·바이아웃한 선수의 보장 연봉은 매 시즌 페이롤에 포함됩니다. 데드캡이 페이롤의 20%를 넘으면 프런트 무능 논란(구단주 신뢰·팬·언론 하락)이 일어납니다. 공개 정보: 데드캡이 큰 구단 ${lg.length ? lg.map(t => `${TEAMS[t][0]} ${mon(deadOf(t))}`).join(' · ') : '없음'}</div></div>`;
}
function buyoutTalkModal(c, who, f, lab) {
  const p = findPlayer(c.pid), open = c.st !== 'closed', acts = open ? actionsFor(c) : [], A = p && p.team === me() ? guarAmts(p) : [], T = c.hid.T;
  const turns = c.turns.map(t => `<div class="bub ${t.who}${t.claim ? ' claim' : ''}"><div class="who">${esc(lab[t.who])}${t.claim ? ' · 주장' : ''}</div>${esc(t.txt)}</div>`).join(''); let form = '';
  if (UI.modal.inp === 'buyout') { f.pct = f.pct || (c.last ? Math.round(c.last.pct * 100) : 70);
    form = `<div class="tform">잔여 보장의 <input type="number" min="1" max="100" value="${f.pct}" data-tin="pct">% 지급 (${fmt(T * (f.pct || 0) / 100)}) <button class="btn p" data-a="tsay" data-k="bo">이 조건으로 제시</button></div>`; }
  return `<div class="modal wide talk"><div class="k">바이아웃 협상 · ${c.round}번째 발언 · ${c.st === 'tentative' ? '<b>합의 직전(확정 대기)</b>' : open ? '진행 중' : '종료: ' + esc(c.summary || '')}</div>
  <h2>${esc(who.name)}</h2><div class="small muted">${p ? `${esc(p.name)} · ${p.age}세 · ${mon(p.sal)}×${p.years}년` : ''} · 말투: ${who.tone}<br>잔여 보장 ${A.map((a, i) => `${seasonLabel(G.year + i)} ${mon(a)}`).join(' / ')} (합계 ${mon(T)})${c.offer ? `<br>내 제안: ${Math.round(c.offer.pct * 100)}% (${fmt(T * c.offer.pct)})` : ''}</div>
  <div class="chat" id="chat">${turns}</div>
  ${open ? `<div class="chips">${acts.map(x => `<button class="chip2 ${x.k === 'confirm' ? 'p' : ''}" data-a="tact" data-k="${x.k}"${x.input ? ` data-inp="${x.input}"` : ''}>${esc(x.l)}</button>`).join('')}</div>${form}
  <div class="tform"><input type="text" class="tfree" placeholder="직접 말하기 (예: 70%를 지급하겠습니다 / 총 25M 드리죠)" value="${esc(f.text || '')}" data-tin="text"><button class="btn" data-a="tsay" data-k="text">말하기</button></div>
  <div class="small dim">에이전트의 말은 주장입니다. 실제 변경은 '확정'을 눌렀을 때만 일어나며, 지급액은 남은 계약 기간 동안 데드캡으로 남습니다. 합의가 깨지면 이번 시즌에는 같은 선수와 다시 협상할 수 없습니다.</div>` : ''}
  <div class="row">${open ? '<button class="btn" data-a="close">보류 (나중에 계속)</button>' : '<button class="btn p" data-a="close">닫기</button>'}</div></div>`;
}
function talkModal() {
  const c = G.convs.find(x => x.id === UI.modal.cid); if (!c) return ''; const p = findPlayer(c.pid), who = G.people[c.who], f = UI.modal.f || (UI.modal.f = {});
  const lab = { gm: '나 (GM)', them: who.name, sys: '시스템' };
  if (c.topic === 'trade') return tradeTalkModal(c, who, f, lab);
  if (c.topic === 'budget') return budgetTalkModal(c, who, f, lab);
  if (c.topic === 'buyout') return buyoutTalkModal(c, who, f, lab);
  const prof = c.topic === 'ext' ? `${esc(who.agency)} · 말투: ${who.tone} · 대리 선수 ${esc(p.name)}` : `${p.age}세 · ${posKo(p)} · 말투: ${who.tone} · 이번 시즌 평균 ${p.mpg}분 배정`;
  const rel = relWords(G.people[c.pl]), pr = (G.promises || []).filter(q => q.pid === c.pid && q.st === 'open');
  const turns = c.turns.map(t => `<div class="bub ${t.who}${t.claim ? ' claim' : ''}"><div class="who">${esc(lab[t.who])}${t.claim ? ' · 주장' : ''}</div>${esc(t.txt)}</div>`).join('');
  const acts = actionsFor(c); let form = '';
  if (UI.modal.inp === 'minutes') { f.mpg = f.mpg || Math.min(P.MPG[0], p.mpg + 6); f.games = f.games || 15;
    form = `<div class="tform">평균 <input type="number" min="6" max="${P.MPG[0]}" value="${f.mpg}" data-tin="mpg">분 × <input type="number" min="5" max="40" value="${f.games}" data-tin="games">경기 <button class="btn p" data-a="tsay" data-k="promise">이 조건으로 말한다</button></div>`; }
  if (UI.modal.inp === 'contract') { const last = c.offer || {}; f.sal = f.sal != null ? f.sal : (last.sal || Math.round(p.sal * 10) / 10); f.yrs = f.yrs || last.yrs || 3;
    if (f.rs == null) f.rs = last.rs != null ? last.rs : 5; if (f.op == null) f.op = last.op || ''; if (f.kk == null) f.kk = last.kk || 0;
    const sl = (k, L) => `<select data-tin="${k}">${L.map(([v, l]) => `<option value="${v}" ${String(v) === String(f[k]) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
    form = `<div class="tform">첫해 연봉 $<input type="number" step="0.1" value="${f.sal}" data-tin="sal">M × <select data-tin="yrs">${[1, 2, 3, 4, 5].slice(0, typeof extCap === 'function' && c.topic === 'ext' ? extCap(p).yrs : 5).map(y => `<option ${y === +f.yrs ? 'selected' : ''}>${y}</option>`).join('')}</select>년 · 해마다 ${sl('rs', (typeof EXT_RS !== 'undefined' ? EXT_RS : [5]).map(r => [r, `${r > 0 ? '+' : ''}${r}%`]))} · 마지막 해 ${sl('op', [['', '옵션 없음'], ['PO', '선수 옵션'], ['TO', '팀 옵션']])} · 트레이드 키커 ${sl('kk', (typeof KICK_PCTS !== 'undefined' ? KICK_PCTS : [0]).map(x => [x, x ? x + '%' : '없음']))} <button class="btn p" data-a="tsay" data-k="offer">이 조건으로 제시</button></div>
    <div class="small dim">규정: 해마다 첫해 연봉의 ±8% 안에서 인상·삭감 · 옵션은 마지막 해에만(2년 이상) · 키커는 트레이드될 때 남은 연봉의 최대 15%(맥스는 못 넘김). 선수는 인상폭이 크고 선수 옵션·키커가 있으면 첫해 연봉을 덜 요구하고, 팀 옵션이면 더 요구합니다.</div>`; }
  const open = c.st !== 'closed';
  return `<div class="modal wide talk"><div class="k">${c.topic === 'ext' ? '연장 협상' : '선수 면담 · 출전시간'} · ${c.round}번째 발언 · ${c.st === 'tentative' ? '<b>합의 직전(확정 대기)</b>' : open ? '진행 중' : '종료: ' + esc(c.summary || '')}</div>
  <h2>${esc(who.name)}</h2><div class="small muted">${prof}<br>관계: ${esc(rel)}${pr.length ? `<br>진행 중인 약속: ${pr.map(q => `${q.games}경기 평균 ${q.mpg}분 (${Math.max(0, q.until - G.S.day)}경기 남음)`).join(', ')}` : ''}</div>
  ${typeof waitBanner === 'function' ? waitBanner(c) : ''}<div class="chat" id="chat">${turns}</div>
  ${open ? `<div class="chips">${acts.map(x => `<button class="chip2 ${x.k === 'confirm' ? 'p' : ''}" data-a="tact" data-k="${x.k}"${x.input ? ` data-inp="${x.input}"` : ''}>${esc(x.l)}</button>`).join('')}</div>${form}
  <div class="tform"><input type="text" class="tfree" placeholder="직접 말하기 (예: ${c.topic === 'ext' ? '연봉 18 3년' : '25분 20경기 약속하지'})" value="${esc(f.text || '')}" data-tin="text"><button class="btn" data-a="tsay" data-k="text">말하기</button></div>
  <div class="small dim">상대의 말은 주장입니다. 실제 변경은 '확정'을 눌렀을 때만 일어납니다.</div>` : ''}
  <div class="row">${open ? '<button class="btn" data-a="close">보류 (나중에 계속)</button>' : '<button class="btn p" data-a="close">닫기</button>'}</div></div>`;
}
function dealCard(c) {
  fixC(c); const d = c.deal, lg = legalD(d, c.team), side = (ids, ttl, pks, cv) => `<div><b class="small">${ttl}</b><table>${ids.map(id => { const p = findPlayer(id); return p ? `<tr class="clk" data-a="player" data-v="${p.id}"><td>${esc(p.name)}</td><td class="muted">${posKo(p)}</td><td class="r">${p.age}세</td><td class="r">추정 ${ovrShow(p)}</td><td class="r">${mon(p.sal)}×${p.years}</td></tr>` : ''; }).join('')}${(pks || []).map(id => `<tr><td colspan="5">${pickName(id)}</td></tr>`).join('')}${cv > 0 ? `<tr><td colspan="5">현금 ${fmtC(cv)}</td></tr>` : ''}${!ids.length && !(pks || []).length && !(cv > 0) ? '<tr><td class="muted">없음</td></tr>' : ''}</table></div>`;
  const left = Math.max(0, c.exp - (G.clock || 0)), ver = c.wait ? `제안 전달됨 — 답 대기(${typeof waitLeft === 'function' ? waitLeft(c.wait) : ''}일 안)` : c.offer ? `제안 v${c.offer.rev}${dealSig(c.offer) === dealSig(d) ? '' : ' (수정 중 — 아직 전달 안 됨)'}` : '아직 제안 전';
  return `<div class="card deal"><div class="small muted">${ver} · ${c.st === 'closed' ? '종료' : `만료까지 ${left}${G.phase === 'reg' ? '경기일' : '단계'}`}</div><div class="grid g2">${side(d.give, '우리가 보냄', d.gp, csOf(d)[0])}${side(d.get, `${ABBR[c.team]}에서 받음`, d.tp, csOf(d)[1])}</div>
  <div class="small mt-6">${lg.ok ? `<span class="good">규정 통과</span> · 거래 후 페이롤 우리 ${mon(payroll(me()))} → <b>${mon(lg.pu)}</b> / ${ABBR[c.team]} ${mon(payroll(c.team))} → <b>${mon(lg.pa)}</b> · 캡 ${mon(capNow())} · 2차 에이프런 ${mon(P.AP2 * price(G.year))} · 로스터 ${lg.nU}명 / ${lg.nA}명` : `<span class="bad">규정 검토: ${esc(lg.msg)}</span>`}</div></div>`;
}
function tradeTalkModal(c, who, f, lab) {
  const S = G.S, rec = G.phase === 'reg' && S ? ` · ${S.rec[c.team].join('-')}` : '', rel = relWords(who);
  const turns = c.turns.map(t => `<div class="bub ${t.who}${t.claim ? ' claim' : ''}"><div class="who">${esc(lab[t.who])}${t.claim ? ' · 주장' : ''}</div>${esc(t.txt)}</div>`).join(''), open = c.st !== 'closed';
  return `<div class="modal wide talk"><div class="k">트레이드 협상 · ${c.round}번째 발언 · ${c.st === 'tentative' ? '<b>합의 직전(확정 대기)</b>' : open ? '진행 중' : '종료: ' + esc(c.summary || '')}</div>
  <h2 class="fx fx-c g8">${logo(c.team)} ${esc(who.name)}</h2><div class="small muted">${teamName(c.team)}${rec} · ${typeof glStance === 'function' && glStance(c.team) ? '언론 평가: ' + glStance(c.team).dir : '공개 기조: ' + MODE_KO[teamMode(c.team)]} · 말투: ${who.tone}<br>관계: ${esc(rel)}</div>
  ${dealCard(c)}${typeof waitBanner === 'function' ? waitBanner(c) : ''}<div class="chat" id="chat">${turns}</div>
  ${open ? `<div class="chips">${actionsFor(c).map(x => `<button class="chip2 ${x.k === 'confirm' ? 'p' : ''}" data-a="tact" data-k="${x.k}">${esc(x.l)}</button>`).join('')}</div>
  <div class="tform"><input type="text" class="tfree" placeholder="직접 말하기 (예: 선수 이름 + 추가/빼고, 누구를 원하나, 최종 제안)" value="${esc(f.text || '')}" data-tin="text"><button class="btn" data-a="tsay" data-k="text">말하기</button></div>
  <div class="small dim">상대 단장의 말은 주장입니다. 내부 평가는 공개되지 않으며, 실제 이적은 '확정'을 눌렀을 때만 일어납니다.</div>` : ''}
  <div class="row">${open ? '<button class="btn" data-a="close">보류 (나중에 계속)</button>' : '<button class="btn p" data-a="close">닫기</button>'}</div></div>`;
}
function startTalk(m) { if (m && m.type === 'budget') { const r = startBudgetTalk(m); if (!r.ok) { toast(r.msg); return; } UI.modal = { t: 'talk', cid: r.c.id, f: {} }; render(); return; } const c = openTalk(m); if (!c) { toast('대화를 시작할 수 없습니다 (대상이 팀에 없거나 거래 불가 시기).'); return; } UI.modal = { t: 'talk', cid: c.id, f: {} }; render(); }
function interviewModal(m) {
  const qs = interviewQs(m.data.kind, m), st = UI.modal.q || 0; if (st >= qs.length) return `<div class="modal"><h2>인터뷰 종료</h2><div class="small muted">팬 여론·언론·구단주 신뢰가 반영되었습니다.</div><div class="row"><button class="btn p" data-a="close">확인</button></div></div>`;
  const [q, ans] = qs[st]; return `<div class="modal"><div class="k">${esc(m.title)} · ${st + 1}/${qs.length}</div><h2>${q}</h2>${ans.map((a, i) => `<button class="ans" data-a="ans" data-v="${i}"><b>${a[0]}</b>${a[1]}</button>`).join('')}</div>`;
}
function confirmModal() { const c = critPending(); return `<div class="modal"><div class="k">진행 전 확인</div><h2>확인하지 않은 일이 있습니다</h2><ul>${c.map(m => `<li>${esc(m.title)}</li>`).join('')}</ul><div class="small muted">그대로 진행하면 기한이 지난 결정은 기본안으로 처리됩니다.</div><div class="row"><button class="btn" data-a="gotoinbox">확인하러 가기</button><button class="btn p" data-a="forceadv">그대로 진행</button></div></div>`; }
function staleModal(k) { return `<div class="modal"><h2>더 최근 세이브가 있습니다</h2><div class="small">${esc(SAVE_RES ? SAVE_RES.msg : '')}</div><div class="small muted mt-8">다른 탭에서 같은 게임을 이어 했을 수 있습니다. 덮어쓰면 그 진행은 이 슬롯에서 사라집니다.</div><div class="row"><button class="btn d" data-a="saveforce" data-v="${k}">그래도 덮어쓰기</button><button class="btn" data-a="close">취소</button></div></div>`; }
function careerCard() {
  const C = ensureCareer(); if (!C) return ''; const T = careerTotals(), on = careerOn();
  return `<div class="card"><h3>단장 커리어 <span class="r small muted">${on ? 'GM 커리어 모드' : '고정 프랜차이즈 모드'}</span></h3><div class="small">업계 평판: <b>${repWords(C.rep)}</b> <span class="muted">(언론·업계 반응 기준)</span></div>
  <div class="small mt-8">통산 ${T.W}승 ${T.L}패 · 플레이오프 ${T.po}회 · 우승 ${T.ch}회 · 계약 ${seasonLabel()}부터 ${Math.max(0, C.until - G.year) + 1}시즌 남음(${C.until - G.year > 0 ? '만료 시즌 종료 후 구단주가 재계약 여부를 정함' : '이번 시즌 종료 후 재계약 판단'})</div>
  <table class="mt-8"><tr><th>구단</th><th>기간</th><th class="r">성적</th><th>결과</th></tr>${C.stints.map(s => `<tr><td>${logo(s.t)} ${ABBR[s.t]}</td><td class="small">${seasonLabel(s.from)}~${s.to != null ? seasonLabel(s.to) : '재임 중'}</td><td class="r">${s.W}-${s.L}</td><td class="small muted">${s.ch ? '우승 ' + s.ch + '회 · ' : ''}${s.end ? { fired: '경질', resigned: '자진 사임', expired: '계약 만료', moved: '이직' }[s.end] || s.end : ''}</td></tr>`).join('')}</table>
  ${C.vac.length ? `<div class="small muted mt-8">현재 단장 공석(리그 발표): ${C.vac.map(t => ABBR[t]).join(', ')}</div>` : ''}
  <div class="opts m0 mt-8">${on ? `<button class="btn s" data-a="carset" data-v="fixed">고정 프랜차이즈로 전환</button>${careerWindow() && C.st === 'active' ? '<button class="btn s d" data-a="carresign">자진 사임…</button>' : ''}` : '<button class="btn s" data-a="carset" data-v="career">GM 커리어 모드 켜기</button>'}</div>
  <div class="small dim mt-8">사임·이직은 시즌 종료 직후(드래프트 첫 지명 전)에만 가능합니다. 평판과 구단주의 속내는 숫자로 공개되지 않습니다.</div></div>`;
}
function carResignModal() { const C = ensureCareer(); return `<div class="modal"><h2>자진 사임</h2><div class="small">${teamName(me())} 단장직에서 물러납니다. 되돌릴 수 없습니다.</div><div class="small mt-8">현재 단장 공석 ${C.vac.length}곳(${C.vac.map(t => ABBR[t]).join(', ') || '없음'}). 제안이 오지 않으면 은퇴(게임 종료)만 남습니다.</div><div class="row"><button class="btn d" data-a="carresigngo">사임 확정</button><button class="btn" data-a="close">취소</button></div></div>`; }
function careerModal() {
  const C = ensureCareer(); if (C.st !== 'market') { C.stints[C.stints.length - 1].end = C.stints[C.stints.length - 1].end || 'fired'; careerOpenMarket('fired'); }
  const why = { rest: '한 시즌을 쉬었습니다.', fired: '구단주가 단장 교체를 결정했습니다.', resigned: '단장직에서 물러났습니다.', expired: '계약이 끝났고 구단주가 재계약을 제안하지 않았습니다.', declined: '재계약 제안을 거절했습니다.' }[C.why] || '', T = careerTotals(), win = careerWindow();
  const offs = C.offers.filter(o => o.st === 'open'), sel = offs.find(o => o.t === UI.carSel);
  return `<div class="modal"><h2>구직 시장</h2><div class="small">${why} 통산 ${T.W}승 ${T.L}패 · 우승 ${T.ch}회. 업계에서는 ${repWords(C.rep)}.</div>
  ${!win ? '<div class="small bad mt-8">지금은 단장 공석이 없는 시기입니다(공석은 시즌 종료 직후에 나옵니다). 쉬면서 시즌 종료를 기다릴 수 있습니다.</div>' : ''}
  ${offs.length && win ? `<h3 class="mt-14">면접 제안 ${offs.length}곳</h3>${offs.map(o => `<div class="scrow"><div class="fx fx-c g8">${logo(o.t)}<div class="fl1 small">${esc(offerBody(o)).replace(/\n/g, '<br>')}</div><button class="btn s ${sel === o ? '' : 'p'}" data-a="carsel" data-v="${o.t}">검토</button></div></div>`).join('')}` : win ? `<div class="small muted mt-8">공석 ${C.vac.length}곳 중 제안을 보낸 구단이 없습니다.</div>` : ''}
  ${sel ? `<div class="card mt-8"><b>확정 요약</b><div class="small">${teamName(sel.t)} 단장 · 계약 ${sel.yrs}시즌 · 다음 시즌 목표는 취임 후 구단주가 정합니다. 스카우트 팀은 함께 옮기고, 이전 구단의 약속·면담은 종료됩니다.</div><div class="row"><button class="btn p" data-a="caracc" data-v="${sel.t}">${ABBR[sel.t]} 단장 취임 확정</button></div></div>` : ''}
  <div class="row"><button class="btn" data-a="carrest">${win ? '제안을 모두 거절하고 한 시즌 쉬기' : '쉬면서 시즌 종료까지 기다리기'}</button><button class="btn d" data-a="quit">은퇴하고 처음 화면으로</button></div><div class="small dim mt-8">쉬는 동안 세계는 계속 움직입니다(경기·거래·드래프트·단장 교체). 오래 쉬면 업계의 관심이 줄어듭니다.</div></div>`;
}
function careerIdleHtml() {
  const C = G.career; return `<div class="hfull oa"><div style="padding:22px 5vw"><h2>무직 · ${seasonLabel()}</h2>${C.st === 'market' ? careerModal().replace(/^<div class="modal">/, '<div class="card">') : `<div class="card"><div class="small">휴식 중입니다. 시즌을 진행하는 중…</div></div>`}<div class="card mt-8"><h3>최근 리그 소식</h3>${G.news.slice(-12).reverse().map(n => `<div class="small">${esc(n.d || '')} ${esc(n.txt)}</div>`).join('')}</div></div></div>`;
}
function overModal() { return `<div class="modal"><h2>해고되었습니다</h2><div class="small muted">구단주 신뢰가 바닥났습니다. ${G.hist.length}시즌 동안 GM을 맡았습니다.</div><div class="row"><button class="btn p" data-a="quit">처음 화면으로</button></div></div>`; }

// ── 진행 오버레이 ──
function progHtml() {
  if (!UI.anim) return ''; const last = G.news.slice(-5);
  return `<div class="prog"><div class="fx fx-c g14"><b>일정 진행 중 · ${dateKo()}</b><span class="muted small">${phaseName()} ${G.phase === 'reg' ? G.S.day + '/82경기' : ''}</span><span class="sp fl1"></span><button class="btn p" data-a="stop">진행 멈추기 ⏸</button></div><div class="days">${last.map((n, i) => `<div class="${i === last.length - 1 ? 'now' : ''}">${esc(n.txt)}</div>`).join('') || '<div>…</div>'}</div></div>`;
}

// ── 렌더 ──
/* 사용자가 본 것 기록(그리기 격리 밖, 2026-12-15): 화면을 열었다는 사실만 진짜 상태에 남긴다 — 할 일 점검 체크(FA 시장·트레이드·스카우트), 소식 읽음.
   예전에는 각 화면 함수가 그리면서 직접 썼다(pageMarket·pageTrade·pageScout·pageInbox) */
function uiNoteView() {
  if (!G || !UI.started || G.user == null || G.over) return; const p = UI.page;
  if (p === 'market' && tab('market', G.phase === 'draft' ? 'draft' : 'fa') === 'fa') G.flags.fa = true;
  if (p === 'trade') G.flags.tradeLook = true; if (p === 'scout') G.flags.scoutLook = true;
  if (p === 'inbox') { const m = inboxSelected(); if (m && m.st === 'new' && !m.opts) m.st = 'read'; }
  const M = UI.modal; if (!M) return;   /* 협상 창을 열면 선수 요구 조건이 정해진다(전에는 FA 목록을 그릴 때 정해졌다) */
  if ((M.t === 'neg' && M.k === 'fa') || (M.t === 'snt' && M.dir === 'in')) { const q = G.fa.find(x => x.id === +M.v); if (q) faQuote(q); }
  if (M.t === 'drpe') { const q = findPlayer(+M.v); if (q && typeof drpeAsk === 'function') drpeAsk(q); }
  if (M.t === 'ext' && M.m && M.m.data) { const q = findPlayer(M.m.data.pid); if (q) { G.extAsk = G.extAsk || {}; if (!G.extAsk[q.id]) G.extAsk[q.id] = marketOffer(q, G.year + 1, 0); } }
}
function render() { uiNoteView(); viewSandbox(render0); if (autosaveDue) { autosaveDue = false; saveSlot('auto'); } }   /* 그리기는 격리(ui.js viewSandbox) — 자동 저장은 격리 밖에서 진짜 상태로 */
function render0() {
  uiBeforeRender();
  const app = $('#app'); if (G && G.user == null && UI.started && G.career && G.career.mode === 'career') { app.innerHTML = careerIdleHtml(); $('#modal').innerHTML = ''; $('#toast').innerHTML = UI.toast ? `<div class="toast">${esc(UI.toast)}</div>` : ''; return; }
  if (!G || !G.user && G.user !== 0 || !UI.started) { app.innerHTML = renderStart(); document.documentElement.style.setProperty('--hue', 350); return; }
  document.documentElement.style.setProperty('--hue', hue(me()));
  const pages = { home: pageHome, inbox: pageInbox, roster: pageRoster, ops: pageOps, staff: pageStaff, trade: pageTrade, market: pageMarket, scout: pageScout, league: pageLeague, finance: pageFinance, owner: pageOwner, system: pageSystem };
  const sc = $('.main') ? $('.main').scrollTop : 0;
  app.innerHTML = shell(pages[UI.page]()) + progHtml();
  const mm = $('.main'); if (mm) mm.scrollTop = sc;
  let md = ''; const M = UI.modal;
  if (G.over && !UI.anim) md = careerOn() ? careerModal() : overModal(); else if (M) md = M.t === 'coach' ? coModal() : M.t === 'carresign' ? carResignModal() : M.t === 'stale' ? staleModal(M.v) : M.t === 'keys' ? keysModal() : M.t === 'bulk' ? bulkModal() : M.t === 'player' ? playerModal(M.v) : M.t === 'team' ? teamModal(M.v) : M.t === 'prospect' ? prospectModal(M.v) : M.t === 'box' ? boxModal(M.v) : M.t === 'series' ? seriesModal(M.v) : M.t === 'ext' ? extModal(M.m) : M.t === 'drpe' ? drpeModal(M.v) : M.t === 'rfa' ? rfaModal(M.v) : M.t === 'neg' ? negModal(M) : M.t === 'snt' ? sntModal(M) : M.t === 'talk' ? talkModal() : M.t === 'hciv' ? hcIvModal(M.v) : M.t === 'stk' ? stkModal() : M.t === 'os' ? osModal() : M.t === 'int' ? interviewModal(M.m) : M.t === 'confirm' ? confirmModal() : M.t === 'waive' ? waiveModal(M.v) : '';
  $('#modal').innerHTML = md ? `<div class="modalbg" data-a="bg">${md}</div>` : ''; $('#toast').innerHTML = UI.toast ? `<div class="toast">${esc(UI.toast)}</div>` : '';
  if (UI.page === 'system') fillSlots();
  { const ch = document.getElementById("chat"); if (ch) ch.scrollTop = ch.scrollHeight; const ti = document.querySelector(".tfree"); if (ti && UI.modal && UI.modal.t === "talk" && UI.modal.focus) { ti.focus(); UI.modal.focus = false; } }
  uiAfterRender(); if (typeof tlAfterRender === 'function') tlAfterRender();
}
let autosaveDue = false;

// ── 진행 제어 ──
function advance(k) {
  UI.menu = false; if (!G || G.over || UI.anim) return; if (k === 'draft') { go('market', 'draft'); return; }
  const d = dests().find(x => x.k === k) || mainDest(); if (!d) return;
  if (critPending().length && !UI.force) { UI.modal = { t: 'confirm', k }; render(); return; } UI.force = false;
  const before = new Set(G.inbox.map(m => m.id)), mark = G.news[G.news.length - 1]; let n = 0; const total = d.n || null;
  UI.anim = { stop: false }; render();
  const tick = () => {
    if (!UI.anim) return; const A = UI.anim; let steps = G.phase === 'reg' ? 1 : 1; let ok = true; const nU = G.userLog ? G.userLog.length : 0, nP = (G.poLog || []).length;
    for (let i = 0; i < steps && ok; i++) { const ph0 = G.phase; CO_LIVE = typeof coOn === 'function' && coOn(); try { ok = stepOne(); } finally { CO_LIVE = false; }
      if (ok === 'pause') { A.pause = true; UI.modal = { t: 'coach' }; render(); return; }   /* 직접 지휘: 우리 경기가 쿼터 끝에서 멈췄다 — 결정이 끝나면 A.resume으로 같은 날을 이어 간다 */
      n++; if (!ok) break; if (G.phase !== ph0 && G.phase !== 'reg') { A.stop = true; } }
    const newCrit = G.inbox.some(m => !before.has(m.id) && m.opts && m.st !== 'done' && m.crit);
    let done = A.stop || !ok || G.over || newCrit || (total && n >= total) || (d.until && d.until()) || G.phase === 'draft';
    if (G.phase === 'draft') { done = true; }
    if (!done && typeof lvAuto === 'function' && lvAuto() && (G.userLog.length !== nU || (G.poLog || []).length !== nP)) { const pg = (G.poLog || []).length !== nP, gl = pg ? G.poLog[G.poLog.length - 1] : G.userLog[G.userLog.length - 1];   /* 우리 경기 중계: 경기가 끝난 날 멈추고 중계로 보여 준다 — 닫으면 이어 간다 */
      if (gl && gl.ev) { A.pause = true; A.lw = true; lvOpen(pg ? 'p' + (G.poLog.length - 1) : gl.day, true); return; } }
    if (done) { UI.anim = null; autosaveDue = true; digestFrom(before, mark); if (newCrit) { toast('새로 확인할 결정이 있습니다 — 소식함을 확인하세요.'); } if (G.phase === 'draft') toast('드래프트가 열렸습니다 — 영입·계약 > 신인 드래프트'); render(); return; }
    render(); setTimeout(tick, G.phase === 'reg' ? 55 : 220);
  };
  UI.anim.resume = tick; setTimeout(tick, 50);
}

// ── 이벤트 위임 ──
document.addEventListener('click', async e => {
  const el = e.target.closest('[data-a]'); if (!el) return; const a = el.dataset.a, v = el.dataset.v, k = el.dataset.k; if (el.tagName === 'SELECT') return;
  if (a === 'bg') { if (e.target === el && !(G && G.over) && !(UI.modal && UI.modal.t === 'coach')) { UI.modal = null; lvResume(); render(); } return; }
  switch (a) {
    case 'new': UI.teamPick = true; render(); setTimeout(() => { previewLeague((Math.random() * 1e9) | 0, v || 'real'); render(); }, 30); break;
    case 'backstart': UI.teamPick = null; render(); break;
    case 'carmode': UI.carMode = v; render(); break;
    case 'pickteam': newGame(+v, 1, UI.carMode || 'fixed'); UI.hist = []; UI.sort = {}; UI.flt = {}; UI.started = true; UI.teamPick = null; UI.page = 'home'; autosaveDue = true; render(); break;
    case 'loadmenu': { let h = ''; for (const kk of ['auto', 1, 2, 3, 4, 5]) { const m = await slotMeta(kk); if (m) h += `<button class="btn btnfull" data-a="load" data-v="${kk}">${kk === 'auto' ? '자동 저장' : '슬롯 ' + kk}: ${esc(m.meta)}</button>`; } UI.modal = null; $('#modal').innerHTML = `<div class="modalbg" data-a="bg"><div class="modal"><h2>불러오기</h2>${h || '<div class="scrow empty">저장된 게임이 없습니다.</div>'}<h3 class="mt-14">파일·코드로 가져오기</h3>${saveIoHtml(false)}<div class="row"><button class="btn" onclick="document.querySelector('#modal').innerHTML=''">닫기</button></div></div></div>`; break; }
    case 'load': if (await loadSlot(v)) { UI.hist = []; UI.flt = {}; UI.started = true; UI.modal = null; UI.page = 'home'; $('#modal').innerHTML = ''; render(); toast(SAVE_RES.msg); } else toast('불러오기 실패 — ' + (SAVE_RES ? SAVE_RES.msg : '')); break;
    case 'save': { const ok = await saveSlot(+v); toast(ok ? `슬롯 ${v} 저장 완료` : SAVE_RES.msg); if (!ok && SAVE_RES.stale) { UI.modal = { t: 'stale', v: +v }; render(); } fillSlots(); break; }
    case 'saveforce': { UI.modal = null; const ok = await saveSlot(+v, true); toast(ok ? `슬롯 ${v}에 덮어썼습니다` : SAVE_RES.msg); render(); fillSlots(); break; }
    case 'carset': { const r = careerSetMode(v); toast(r.msg); render(); break; }
    case 'carresign': UI.modal = { t: 'carresign' }; render(); break;
    case 'carresigngo': { UI.modal = null; const r = careerResign(); toast(r.msg); render(); break; }
    case 'carrest': { const r = careerRest(); if (!r.ok) { toast(r.msg); break; } UI.carSel = null; render(); await new Promise(res => setTimeout(res, 30)); careerRestRun(); autosaveDue = true; toast(G.career.st === 'market' ? `휴식을 마쳤습니다 — ${seasonLabel()} 시즌 종료, 구직 시장` : '휴식 진행이 멈췄습니다.'); render(); break; }
    case 'carsel': UI.carSel = +v; render(); break;
    case 'caracc': { const r = careerAccept(+v); UI.carSel = null; if (r.ok) { UI.hist = []; UI.flt = {}; UI.page = 'home'; } toast(r.msg); render(); break; }
    case 'export': { const r = await exportSave(); toast(r.ok ? `내보냈습니다: ${r.name}` : r.msg); break; }
    case 'savecode': { const t = await saveCodeText(); $('#modal').innerHTML = `<div class="modalbg" data-a="bg"><div class="modal"><h2>세이브 코드</h2><div class="small muted mb-8">${(t.length / 1024 / 1024).toFixed(1)}MB 분량의 글입니다. 전부 복사해 메모나 메신저로 옮긴 뒤, 다른 기기의 '코드 붙여넣기'에 넣으세요.</div><textarea id="svc" class="codebox" readonly></textarea><div class="row"><button class="btn p" data-a="copycode">전부 복사</button><button class="btn" onclick="document.querySelector('#modal').innerHTML=''">닫기</button></div></div></div>`; $('#svc').value = t; break; }
    case 'copycode': { const el = $('#svc'); if (!el) break; const ok = await copyText(el.value, el); toast(ok ? '세이브 코드를 복사했습니다.' : '자동 복사가 막혀 있습니다. 글 상자가 전체 선택돼 있으니 길게 눌러 복사하세요.'); break; }
    case 'pastecode': $('#modal').innerHTML = `<div class="modalbg" data-a="bg"><div class="modal"><h2>세이브 코드 붙여넣기</h2><div class="small muted mb-8">복사해 둔 세이브 코드 전체를 붙여넣으세요. 줄바꿈이 섞여도 괜찮습니다. 가져오면 지금 게임을 대신합니다.</div><textarea id="impc" class="codebox"></textarea><div class="row"><button class="btn p" data-a="importcode">가져오기</button><button class="btn" onclick="document.querySelector('#modal').innerHTML=''">닫기</button></div></div></div>`; break;
    case 'importcode': { const el = $('#impc'), t = el ? el.value : ''; if (!t.trim()) { toast('세이브 코드를 붙여넣으세요.'); break; } const r = await importSaveText(t); if (r.ok) { UI.hist = []; UI.flt = {}; UI.started = true; UI.teamPick = null; UI.modal = null; UI.page = 'home'; $('#modal').innerHTML = ''; render(); } toast(r.ok ? r.msg : '가져오기 실패 — ' + r.msg); break; }
    case 'importfile': { const f = $('#impf'); if (!f || !f.files || !f.files[0]) { toast('가져올 파일을 고르세요.'); break; } const r = await importSaveText(await f.files[0].text()); if (r.ok) { UI.hist = []; UI.flt = {}; UI.started = true; UI.teamPick = null; UI.modal = null; UI.page = 'home'; $('#modal').innerHTML = ''; render(); } toast(r.ok ? r.msg : '가져오기 실패 — ' + r.msg); break; }
    case 'quit': UI.hist = []; UI.started = false; UI.teamPick = null; G = null; UI.modal = null; $('#modal').innerHTML = ''; render(); break;
    case 'go': go(v, el.dataset.s); break;
    case 'back': uiBack(); break;
    case 'keys': UI.modal = { t: 'keys' }; render(); break;
    case 'density': setDense(!uiDense()); render(); break;
    case 'sort': sortClick(v, k); render(); break;
    case 'tab': UI.tab[v] = el.dataset.s; render(); break;
    case 'menu': UI.menu = !UI.menu; render(); break;
    case 'rlpol': { const [pid, k2] = String(v).split('|'), r = rlSetPol(pid, k2); toast(r.msg || ''); autosaveDue = true; render(); break; }
    case 'rlord': { const [pid, k2] = String(v).split('|'), r = rlOrder(pid, k2); toast(r.msg); autosaveDue = true; render(); break; }
    case 'toggledelay': G.dealDelay = G.dealDelay === false ? true : false; autosaveDue = true; toast('협상 응답: ' + (G.dealDelay === false ? '즉시(조건을 내면 바로 답)' : '며칠 뒤(1~3일 뒤 소식함으로 답)')); render(); break;
    case 'toggleeasy': G.easy = !G.easy; UI.menu = false; toast('쉬운 진행 ' + (G.easy ? '켜짐' : '꺼짐')); break;
    case 'togglecoach': { const on = coToggle(); UI.menu = false; autosaveDue = true; toast('직접 지휘 ' + (on ? '켜짐 — 우리 경기마다 쿼터 사이에 멈춥니다' : '꺼짐')); break; }
    case 'coset': case 'cogo': case 'coauto': case 'cooff': { const r = typeof coAct === 'function' ? coAct(a, k, v) : false; if (r === 'run') { UI.modal = null; if (a === 'cooff') toast('직접 지휘 꺼짐 — 이 경기는 지금 설정으로 끝까지 치릅니다'); const A = UI.anim; if (A && A.resume) { A.pause = false; render(); setTimeout(A.resume, 30); } else render(); return; } if (r) render(); break; }
    case 'advance': advance(v); break;
    case 'stop': if (UI.anim) UI.anim.stop = true; break;
    case 'gotoinbox': { const c = critPending()[0]; UI.modal = null; UI.msgSel = c ? c.id : null; go('inbox'); break; }
    case 'forceadv': { for (const m of critPending()) { m.st = 'done'; m.res = '기본안으로 처리: ' + m.opts.find(o => o.k === m.def).l; resolveEffect(m, m.def, true); } const kk = UI.modal && UI.modal.k; UI.modal = null; UI.force = true; advance(kk); break; }
    case 'msg': UI.msgSel = +v; render(); break;
    case 'mtset': { const [mid, pid] = String(v).split(':').map(Number); const r = mtSet(mid, pid); toast(r.msg); if (r.ok) autosaveDue = true; render(); break; }
    case 'mtdel': { const r = mtDel(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'mlink': msgGo(k, v); break;
    case 'fpos': fget(v).pos = k; render(); break;
    case 'fclear': UI.flt[v] = { pos: '', q: '', age: '', sort: '' }; render(); break;
    case 'ibf': UI.ibx.f = v; render(); break;
    case 'ibclear': UI.ibx = { f: 'all', cat: '', q: '' }; render(); break;
    case 'ibnext': { const nx = nextPending(+v || -1); if (nx) { UI.msgSel = nx.id; UI.ibx.f = UI.ibx.f === 'new' ? 'all' : UI.ibx.f; } render(); break; }
    case 'ibbulk': UI.modal = { t: 'bulk' }; render(); break;
    case 'bulkgo': { const n = bulkDefault(); UI.modal = null; autosaveDue = true; toast(`일상 결정 ${n}건을 기본안으로 처리했습니다.`); break; }
    case 'digestx': UI.digest = null; render(); break;
    case 'bmsg': { const m = G.inbox.find(x => x.id === +v); UI.ibx = { f: 'all', cat: '', q: '' }; if (m) UI.msgSel = m.id; go('inbox'); break; }
    case 'bnews': UI.ibx = { f: 'all', cat: 'league', q: '' }; go('inbox'); break;
    case 'digestgo': { const f = UI.digest && UI.digest.first; if (f) UI.msgSel = f; go('inbox'); break; }
    case 'decide': { const m = G.inbox.find(x => x.id === +v); const key = k === '__sec' ? m.def : k;
      if (key === 'negotiate' || key === 'talk') { startTalk(m); break; } if (key === 'do' && m.type === 'interview') { UI.modal = { t: 'int', m, q: 0, effs: [] }; render(); break; }
      resolve(m.id, key); if (typeof expireConvs === 'function') expireConvs(); { const nx = m.opts && nextPending(m.id); if (nx && UI.page === 'inbox') UI.msgSel = nx.id; } render(); break; }
    case 'team': UI.modal = { t: 'team', v }; render(); break;
    case 'player': UI.modal = { t: 'player', v }; render(); break;
    case 'ptab': if (UI.modal && UI.modal.t === 'player') { UI.modal.tab = v; render(); } break;
    case 'calf': UI.cal = UI.cal || { opp: '', f: '' }; if (!v) UI.cal = { opp: '', f: '' }; else UI.cal.f = UI.cal.f === v ? '' : v; render(); break;
    case 'watch': if (typeof wtToggle === 'function') { wtToggle(+v); render(); } break;
    case 'tblk': if (typeof tbToggle === 'function') { const r = tbToggle(+v); toast(r.msg); autosaveDue = true; render(); } break;
    case 'prospect': UI.modal = { t: 'prospect', v }; render(); break;
    case 'wkinv': { const r = wkInvite(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'sobs': { const r = requestObs(+k, +v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'box': UI.modal = { t: 'box', v }; render(); break;
    case 'series': UI.modal = { t: 'series', v }; render(); break;
    case 'gcprep': UI.modal = null; go('staff', 'tac'); break;
    case 'gcq': if (UI.modal && UI.modal.t === 'box') { UI.modal.qs = +v; render(); } break;
    case 'lvgo': if (UI.modal && UI.modal.t === 'box') { UI.modal.lv = { c: 0, play: true, sp: 1 }; UI.modal.qs = 0; render(); lvStart(); } break;
    case 'lvctl': lvCtl(v); break;
    case 'rpopen': lvOpen(v, false); break;
    case 'rpsave': if (UI.modal && UI.modal.t === 'box') { const g0 = lvFind(UI.modal.v), r = g0 ? rpToggle(g0) : null; if (r) { if (g0.rp && r.ok) { UI.modal = null; lvStop(); } autosaveDue = true; toast(r.msg); } } break;
    case 'togglelive': G.lvAuto = !G.lvAuto; UI.menu = false; autosaveDue = true; toast('우리 경기 중계 ' + (G.lvAuto ? '켜짐 — 우리 경기가 끝날 때마다 멈추고 중계로 보여 줍니다' : '꺼짐')); break;
    case 'close': UI.modal = null; lvResume(); render(); break;
    case 'obtalk': { const r = startBudgetTalk(null); if (!r.ok) { toast(r.msg); break; } UI.modal = { t: 'talk', cid: r.c.id, f: {} }; render(); break; }
    case 'stfrole': UI.stfRole = v; render(); break;
    case 'cfire': { if (k === 'go') { const it = coachFire(me(), G.phase === 'reg'); UI.cfireArm = false; UI.stfRole = 'hc'; toast(it ? `감독 경질 — ${it.name} 대행 체제. 후보에서 새 감독을 선임하세요` : '경질할 감독이 없습니다'); autosaveDue = true; } else UI.cfireArm = k !== 'no'; render(); break; }
    case 'creq': UI.cconv = +v; render(); break;
    case 'cclose': UI.cconv = null; render(); break;
    case 'stkopen': { const [tp, pid] = String(v).split('|'); const r = stkOpen(tp, +pid); if (!r.ok) { toast(r.msg); break; } UI.modal = { t: 'stk' }; autosaveDue = true; render(); break; }
    case 'stkact': { const r = stkSay(k); if (!r.ok) toast(r.msg); else if (r.msg) toast(r.msg); autosaveDue = true; render(); break; }
    case 'stktxt': { const el = document.querySelector('[data-tin=stk]'); const r = stkText(el ? el.value : ''); if (!r.ok) toast(r.msg); else if (r.msg) toast(r.msg); autosaveDue = true; render(); break; }
    case 'osopen': { const r = osOpen(+v); if (!r.ok) { toast(r.msg); break; } UI.modal = { t: 'os' }; autosaveDue = true; render(); break; }
    case 'osact': { const r = osAct(k); if (!r.ok) toast(r.msg); else if (r.msg) toast(r.msg); autosaveDue = true; render(); break; }
    case 'ostxt': { const el = document.querySelector('[data-tin=os]'); const r = osText(el ? el.value : ''); if (!r.ok) toast(r.msg); else if (r.msg) toast(r.msg); autosaveDue = true; render(); break; }
    case 'rmbrief': { const r = rumorBrief(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'rmhold': { const r = rumorHold(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'rmask': { const r = rumorAsk(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'rmtalk': { const r = G.rumors.find(z => z.id === +v), X = r && findPlayer(r.pid); if (!X || X.team !== r.s) { toast('이미 상황이 바뀌었습니다.'); break; }
      UI.page = 'trade'; UI.tradeTeam = r.s; UI.give = []; UI.gp = []; UI.tp = []; UI.get = [X.id]; const c = openTradeTalk(r.s, [], [X.id]); if (!c) { toast('지금은 트레이드 협상을 할 수 없습니다.'); render(); break; }
      UI.tradeConv = c.id; UI.modal = { t: 'talk', cid: c.id, f: {} }; autosaveDue = true; render(); break; }
    case 'osclose': { if (G.osx && G.osx.done) G.osx = null; UI.modal = null; render(); break; }
    case 'stkclose': { if (G.stk && G.stk.done) G.stk = null; UI.modal = null; render(); break; }
    case 'cact': { const r = coachAct(UI.cconv, k); toast(r.msg); if (r.ok) UI.cconv = null; autosaveDue = true; render(); break; }
    case 'renounce': { const r = cbaRenounce(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'smaxo': { const r = smaxOffer(v, k); toast(r.msg); autosaveDue = true; render(); break; }
    case 'tacmode': { const r = tacSetMode(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'hciv': { const r = hcInterview(v); if (!r.ok) { toast(r.msg); render(); break; } UI.modal = { t: 'hciv', v }; autosaveDue = true; render(); break; }
    case 'hcgo': { const r = hcOffer(v, +UI.modal.ext.sal, +UI.modal.ext.yrs, !!UI.modal.ext.auto); if (r.ok) { UI.modal = null; toast(r.msg); } else UI.modal.msg = `<span class="bad">${r.msg}</span>`; autosaveDue = true; render(); break; }
    case 'stfhire': { const r = stfHire(k, v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'stflim': { const r = stfToggleLim(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'tixset': { const r = tixSet(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'facup': { const r = facUpgrade(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'facdown': { const r = facDowngrade(v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'tview': UI.modal = { t: 'talk', cid: +v, f: {} }; render(); break;
    case 'tact': { const c = G.convs.find(x => x.id === UI.modal.cid); if (k === 'edit') { fixC(c); UI.give = c.deal.give.slice(); UI.get = c.deal.get.slice(); UI.gp = c.deal.gp.slice(); UI.tp = c.deal.tp.slice(); UI.cs = csOf(c.deal); UI.tradeTeam = c.team; UI.tradeConv = c.id; UI.modal = null; go('trade'); break; } if (el.dataset.inp) { UI.modal.inp = UI.modal.inp === el.dataset.inp ? null : el.dataset.inp; render(); break; } UI.modal.inp = null; { const r = (typeof dealAct === 'function' ? dealAct : talkAct)(c.id, { k }); if (r && !r.ok && r.msg) toast(r.msg); } if (c.result === 'traded') { UI.give = []; UI.get = []; UI.gp = []; UI.tp = []; } autosaveDue = true; render(); break; }
    case 'tsay': { const c = G.convs.find(x => x.id === UI.modal.cid), f = UI.modal.f; let r;
      const TA = typeof dealAct === 'function' ? dealAct : talkAct;
      if (k === 'text') { if (!String(f.text || '').trim()) break; r = TA(c.id, { text: f.text }); f.text = ''; UI.modal.focus = true; }
      else if (k === 'bo') r = talkAct(c.id, { k, pct: +f.pct / 100 });
      else if (k === 'ask') r = talkAct(c.id, { k, item: f.item || 'pay', amt: +f.amt }); else if (k === 'prom') r = talkAct(c.id, { k, wins: +f.wins });
      else if (k === 'promise') r = talkAct(c.id, { k, mpg: +f.mpg, games: +f.games }); else r = TA(c.id, Object.assign({ k, sal: +f.sal, yrs: +f.yrs }, c.topic === 'ext' ? { rs: f.rs != null ? +f.rs : 5, op: f.op || '', kk: +f.kk || 0 } : {}));
      if (r && r.ok && k !== 'text') UI.modal.inp = null; autosaveDue = true; render(); break; }
    case 'ans': { const m = UI.modal.m, qs = interviewQs(m.data.kind, m), a = qs[UI.modal.q][1][+v]; UI.modal.effs.push(a[2]); UI.modal.q++; if (UI.modal.q >= qs.length) { applyInterview(UI.modal.effs); m.st = 'done'; m.res = '인터뷰 참여 완료'; } render(); break; }
    case 'extgo': { const m = G.inbox.find(x => x.id === +v), r = extendOffer(m.data.pid, +UI.modal.ext.sal, +UI.modal.ext.yrs); if (r.ok) { m.st = 'done'; m.res = '연장 합의: ' + r.msg; UI.modal = null; toast(r.msg); } else { UI.modal.msg = `<span class="bad">${r.msg}</span>`; } render(); break; }
    case 'shire': { const r = hireScout(+v); toast(r.msg); refreshScoutEst(); break; }
    case 'sfire': { const r = fireScout(+v); toast(r.msg); render(); break; }
    case 'waive': { const r = waive(+v); toast(r.msg); break; }
    case 'waivem': UI.modal = { t: 'waive', v: +v }; render(); break;
    case 'wdo': { const r = waive(+v, k); toast(r.msg); if (r.ok) UI.modal = null; autosaveDue = true; render(); break; }
    case 'bostart': { const r = startBuyoutTalk(+v); if (!r.ok) { toast(r.msg); break; } UI.modal = { t: 'talk', cid: r.c.id, f: {} }; render(); break; }
    case 'sign': { UI.modal = { t: 'neg', v: +v, k: 'fa' }; render(); break; }
    case 'neggo': case 'negct': { const M = UI.modal, T = a === 'negct' ? M.ct : negTerms(M.ext.sal, M.ext.yrs, M.ext.opt, M.ext.ntc, M.ext.kk, M.ext.ib), r = negOffer(M.v, M.k, T); if (r.ok) { UI.modal = null; toast(r.msg); autosaveDue = true; } else { M.ct = r.ct || null; M.msg = r.ct ? r.msg : `<span class="bad">${r.msg}</span>`; } render(); break; }
    case 'tdsign': { const r = tdSignUser(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'dwx': { const r = waitCancel(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'slinv': { const r = slInvite(+v, k === 'on'); toast(r.msg); autosaveDue = true; render(); break; }
    case 'slsign': { const r = udfaSign(+v, k); toast(r.msg); autosaveDue = true; render(); break; }
    case 'slsim': { const r = slSim(); toast(r.msg); autosaveDue = true; render(); break; }
    case 'slclose': { slCloseWindow(); toast('독점 협상 종료 — 남은 선수는 리그 경쟁으로'); autosaveDue = true; render(); break; }
    case 'e10mv': { const r = e10Move(me(), +v, k); toast(r.msg); autosaveDue = true; render(); break; }
    case 'camptw': { const r = campToTW(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'twsign': { const r = twSign(me(), +v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'glatog': { const r = glaToggle(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'twconv': { const r = twConvert(me(), +v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'twrel': { const r = twRelease(me(), +v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'resign': { UI.modal = { t: 'neg', v: +v, k: 'resign' }; render(); break; }
    case 'tpex': { const r = tpeRenounce(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'snt': { UI.modal = { t: 'snt', v: +v, dir: k }; render(); break; }
    case 'sntg': case 'sntq': { const L = UI.modal.ext[a === 'sntg' ? 'give' : 'get'], i = L.indexOf(+v); if (i >= 0) L.splice(i, 1); else L.push(+v); render(); break; }
    case 'sntct': { const d = UI.modal.ext, T = negTerms(d.sal, d.yrs, d.opt, 0), c = sntRun(UI.modal.dir, UI.modal.v, T, +d.tm, d.give, d.get, [], [], true); if (c.ct) d.sal = c.ct.sal; render(); break; }
    case 'sntgo': { const d = UI.modal.ext, r = sntRun(UI.modal.dir, UI.modal.v, negTerms(d.sal, d.yrs, d.opt, 0), +d.tm, d.give, d.get); if (r.ok) { UI.modal = null; toast(r.msg); autosaveDue = true; } else UI.modal.msg = `<span class="bad">${r.msg}</span>`; render(); break; }
    case 'tsel': { const arr = k === 'g' ? UI.give : k === 't' ? UI.get : UI[k], val = k === 'gp' || k === 'tp' ? v : +v, i = arr.indexOf(val); if (i >= 0) arr.splice(i, 1); else arr.push(val); render(); break; }
    case 'mtgo': { const M = UI.mt || { t: [] }, T = [me()].concat(M.t.filter(x => x != null)), r = mtPropose(T, mtMoves(), M.pr || {}); toast(r.msg); if (r.ok) UI.mt = { t: M.t, mv: {} }; autosaveDue = true; render(); break; }
    case 'mtclr': { UI.mt = { t: [], mv: {} }; render(); break; }
    case 'tsw': { const y = +v, L = (UI.sw || []).filter(x => x.y !== y), had = (UI.sw || []).some(x => x.y === y && x.dir === k); UI.sw = had ? L : L.concat({ y, dir: k }); render(); break; }
    case 'tneg': { const c = openTradeTalk(UI.tradeTeam, UI.give, UI.get, UI.gp, UI.tp, UI.cs || [0, 0], UI.pr || {}, UI.sw || []); if (!c) { toast('지금은 트레이드 협상을 할 수 없습니다.'); break; } UI.tradeConv = c.id; UI.modal = { t: 'talk', cid: c.id, f: {} }; if (dealHas(c.deal, 'give') && dealHas(c.deal, 'get') && !c.wait && (!c.offer || dealSig(c.offer) !== dealSig(c.deal))) (typeof dealAct === 'function' ? dealAct : talkAct)(c.id, { k: 'offer' }); autosaveDue = true; render(); break; }
    case 'dotrade': { const r = executeTrade(me(), UI.give, UI.tradeTeam, UI.get); toast(r.msg); if (r.ok) { UI.give = []; UI.get = []; } render(); break; }
    case 'qo': { const r = qoSubmit(+v); toast(r.msg); if (r.ok) autosaveDue = true; render(); break; }
    case 'qow': { const r = qoWithdraw(+v); toast(r.msg); render(); break; }
    case 'rfa': { UI.modal = { t: 'rfa', v: +v }; render(); break; }
    case 'rfago': { const r = rfaOffer(+v, +UI.modal.ext.sal, +UI.modal.ext.yrs); if (r.ok || r.matched) { UI.modal = null; toast(r.msg); autosaveDue = true; } else UI.modal.msg = `<span class="bad">${r.msg}</span>`; render(); break; }
    case 'drpe': { UI.modal = { t: 'drpe', v: +v }; render(); break; }
    case 'drpego': { const r = drpeOffer(+v, +UI.modal.ext.sal, +UI.modal.ext.yrs); if (r.ok) { UI.modal = null; toast(r.msg); autosaveDue = true; } else UI.modal.msg = `<span class="bad">${r.msg}</span>`; render(); break; }
    case 'ng2g': { const p = findPlayer(+v); if (p && p.ng2 && ng2Guarantee(p)) { toast(`${p.name} 2년 보장 계약으로 전환했습니다.`); autosaveDue = true; } render(); break; }
    case 'dhy': UI.dhy = +v; render(); break;
    case 'dhf': UI.dhf = v; render(); break;
    case 'dr2o': { const r = dr2Offer(+v); toast(r.msg); if (r.ok) autosaveDue = true; render(); break; }
    case 'ng2c': { const r = ng2Cut(findPlayer(+v)); toast(r.msg); if (r.ok) autosaveDue = true; render(); break; }
    case 'dpass': { if (draftUserPass(k === 'cash')) { toast(k === 'cash' ? `지명을 포기하고 현금 ${mon(PASS_CASH * price(G.year))}를 받았습니다.` : '지명을 포기했습니다.'); draftStepAIanim(); } else toast('지금은 지명을 포기할 수 없습니다.'); break; }
    case 'stsign': { const r = stashSignUser(+v); toast(r.msg); render(); break; }
    case 'dpick': { if (draftUserPick(+v)) { draftStepAIanim(); } break; }
    case 'dtomine': draftStepAIanim(true); break;
    case 'dtacc': { const r = dtAccept(+v, k === 'inq'); toast(r.msg); autosaveDue = true; render(); break; }
    case 'dtno': { dtDecline(); render(); break; }
    case 'rtacc': { const r = dtRightsAccept(+v); toast(r.msg); autosaveDue = true; render(); break; }
    case 'rtno': { dtRightsDecline(); render(); break; }
    case 'dtinq': { ensureDT().inq[G.draft.i] = true; render(); break; }
    case 'dtgive': { UI.dt = UI.dt || { slot: null, give: [] }; const g = v; UI.dt.give = UI.dt.give.includes(g) ? UI.dt.give.filter(x => x !== g) : UI.dt.give.concat(g); render(); break; }
    case 'smkleak': { const sel = document.querySelector('[data-a=smksel]'), r = smkLeak(sel ? +sel.value : UI.smk); toast(r.msg); autosaveDue = true; render(); break; }
    case 'dtprop': { const r = dtPropose(UI.dt.slot, UI.dt.give, UI.dt.cash || 0); toast(r.msg); if (r.ok) { UI.dt.give = []; UI.dt.cash = 0; } autosaveDue = true; render(); break; }
    case 'dfinish': draftFinish(); UI.tab.market = 'resign'; go('market', G.pending.length ? 'resign' : 'fa'); autosaveDue = true; render(); break;
  }
});
document.addEventListener('change', e => { const el = e.target; if (el.dataset.a === 'smksel') { UI.smk = +el.value; return; } if (el.dataset.a === 'lvsel') { if (typeof lvCtl === 'function') lvCtl(el.value || 'fnone'); return; } if (el.dataset.a === 'cosel') { if (typeof coAct === 'function' && coAct('cosel', el.dataset.k, el.value)) render(); return; } if (el.dataset.a === 'olk') { UI.olk = el.value; render(); return; } if (el.dataset.a === 'clcf') { UI.clcf = el.value; render(); return; } if (el.dataset.a === 'calopp') { UI.cal = UI.cal || { opp: '', f: '' }; UI.cal.opp = el.value; render(); return; } if (el.dataset.a === 'ptsort') { UI.sort = UI.sort || {}; const k = el.value; if (!k) delete UI.sort[el.dataset.v]; else UI.sort[el.dataset.v] = { k, dir: k === 'name' || k === 'pos' || k === 'arch' ? 'asc' : 'desc' }; render(); return; } if (el.dataset.a === 'fsel') { fget(el.dataset.v)[el.dataset.k] = el.value; render(); return; } if (el.dataset.a === 'ibcat') { UI.ibx.cat = el.value; render(); return; } if (el.dataset.a === 'bitem' && UI.modal && UI.modal.f) { UI.modal.f.item = el.value; render(); return; } if (el.dataset.a === 'sassign') { assignScout(+el.dataset.v, el.value); render(); } if (el.dataset.a === 'tteam') { UI.tradeTeam = +el.value; UI.get = []; UI.tp = []; UI.cs = [(UI.cs || [0, 0])[0], 0]; render(); } else if (['tprot', 'tprotfb', 'mtprot', 'mtprotfb'].includes(el.dataset.a)) { const m = el.dataset.a[0] === 't' ? (UI.pr = UI.pr || {}) : ((UI.mt = UI.mt || { t: [], mv: {} }).pr = UI.mt.pr || {}), id = el.dataset.v; if (/fb$/.test(el.dataset.a)) { if (m[id]) m[id].fb = el.value; } else if (!el.value) delete m[id]; else m[id] = { n: +el.value, fb: (m[id] && m[id].fb) || 'convey' }; render(); } else if (el.dataset.a === 'mtteam') { const M = UI.mt = UI.mt || { t: [], mv: {} }, i = +el.dataset.k; M.t[i] = el.value === '' ? null : +el.value; M.t = M.t.slice(0, 3); const T = [me()].concat(M.t.filter(x => x != null)); for (const key in M.mv) if (!T.includes(M.mv[key])) delete M.mv[key]; render(); } else if (el.dataset.a === 'mtto') { const M = UI.mt = UI.mt || { t: [], mv: {} }; if (el.value === '') delete M.mv[el.dataset.v]; else M.mv[el.dataset.v] = +el.value; render(); } if (el.dataset.a === 'mtsel') { UI.mtSel = +el.value; render(); return; } if (el.dataset.a === 'dtcash') { UI.dt = UI.dt || { slot: null, give: [] }; const x = parseFloat(el.value); UI.dt.cash = isFinite(x) && x > 0 ? Math.round(x * 1000) / 1000 : 0; render(); } if (el.dataset.a === 'tcash') { UI.cs = UI.cs || [0, 0]; const x = parseFloat(el.value); UI.cs[+el.dataset.k] = isFinite(x) && x > 0 ? Math.round(x * 1000) / 1000 : 0; render(); } if (el.dataset.a === 'pteam') { UI.pickTeam = +el.value; render(); } if (el.dataset.a === 'dtslot') { UI.dt.slot = +el.value; render(); } if (el.dataset.a === 'trsel') { stfSetFocus(+el.dataset.v, el.value); autosaveDue = true; render(); return; } if (el.dataset.a === 'poplan') { const r = poPlanSet(el.dataset.v, el.checked); toast(r.msg); autosaveDue = true; render(); return; } if (el.dataset.a === 'tacsel') { const r = tacSet(el.dataset.v, el.value); toast(r.msg); autosaveDue = true; render(); return; } if (el.dataset.a === 'ptsel') { if (+el.value) { const r = ptHire(+el.dataset.v, +el.value); toast(r.msg); autosaveDue = true; } render(); return; } if (el.dataset.a === 'twmode') { twSetMode(+el.dataset.v, el.value); autosaveDue = true; render(); } if (el.dataset.in && UI.modal && UI.modal.ext) { UI.modal.ext[el.dataset.in] = el.type === 'checkbox' ? el.checked : el.value; } if (el.dataset.tin && UI.modal && UI.modal.f) UI.modal.f[el.dataset.tin] = el.value; });
document.addEventListener('input', e => { const el = e.target; if (el.dataset.a === 'fq') { fget(el.dataset.v).q = el.value; render(); return; } if (el.dataset.a === 'ibq') { UI.ibx.q = el.value; render(); return; } if (el.dataset.in && UI.modal && UI.modal.ext && el.type !== 'checkbox') UI.modal.ext[el.dataset.in] = el.value; if (el.dataset.in && el.tagName === 'SELECT' && UI.modal && (UI.modal.t === 'neg' || UI.modal.t === 'snt')) { UI.modal.ct = null; if (el.dataset.in === 'tm') UI.modal.ext.get = []; render(); } if (el.dataset.tin && UI.modal && UI.modal.f) UI.modal.f[el.dataset.tin] = el.value; });
document.addEventListener('keydown', e => { const el = e.target; if (e.key === 'Enter' && el.dataset && el.dataset.tin === 'text') { e.preventDefault(); const b = document.querySelector('[data-a=tsay][data-k=text]'); if (b) b.click(); } if (e.key === 'Enter' && el.dataset && el.dataset.tin === 'os') { e.preventDefault(); const b = document.querySelector('[data-a=ostxt]'); if (b) b.click(); } if (e.key === 'Enter' && el.dataset && el.dataset.tin === 'stk') { e.preventDefault(); const b = document.querySelector('[data-a=stktxt]'); if (b) b.click(); } });
function draftStepAIanim(force) {
  if (UI.draftTimer) return; const d = G.draft;
  const t = () => { if (d.i >= 60) { UI.draftTimer = null; render(); return; } if (d.seq[d.i] === me()) { UI.draftTimer = null; render(); return; } aiPickAt(d.i); render(); UI.draftTimer = setTimeout(t, 90); };
  UI.draftTimer = setTimeout(t, 60);
}
document.addEventListener('keydown', e => { if (e.key === ' ' && UI.anim) { UI.anim.stop = true; e.preventDefault(); } if (e.key === 'Escape' && UI.modal && !G.over && UI.modal.t !== 'coach') { UI.modal = null; render(); } });
render();

function piHtml(mineOnly) {   /* 플레이인 토너먼트 결과(engine.js piPlayDay). 대시보드에는 우리 팀 경기만 */
  const I = G.po && G.po.pi; if (!I) return ''; const u = me(), lab = k => k === 0 ? '7-8위전' : k === 1 ? '9-10위전' : '8번 시드 결정전';
  const row = (c, g) => `<div style="padding:3px 0;${g.w === u || g.l === u ? 'color:var(--gold)' : ''}">플레이인 · ${c === 'E' ? '동부' : '서부'} ${lab(g.k)} · <b>${TEAMS[g.w][1]}</b> ${Math.max(g.ph, g.pa)}-${Math.min(g.ph, g.pa)} ${TEAMS[g.l][1]}${g.ot ? ' <span class="small dim">연장</span>' : ''}</div>`;
  const rows = ['E', 'W'].flatMap(c => I[c].g.filter(g => !mineOnly || g.w === u || g.l === u).map(g => row(c, g)));
  if (!I.done) { const c = conf(u), X = I[c]; if (X.t.includes(u) && !(X.g[1] && X.g[1].l === u)) rows.push(`<div class="small gold">${I.day === 0 ? `플레이인 ${X.t.indexOf(u) < 2 ? '7-8위전' : '9-10위전'} 대기 — ${ABBR[X.t[X.t.indexOf(u) < 2 ? 1 - X.t.indexOf(u) : 5 - X.t.indexOf(u)]]}와 단판` : X.g[0].w === u ? '7번 시드 확정 — 1라운드 2번 시드와 만납니다' : '8번 시드 결정전 대기'}</div>`); else if (!mineOnly) rows.push('<div class="small muted">플레이인 토너먼트(7~10위) 진행 중 — 끝나면 1라운드 대진이 나옵니다.</div>'); }
  return rows.length ? `<div class="mt-8">${rows.join('')}</div>` : ''; }

function mtMoves() {   /* UI.mt.mv { 'p:ID' | 'k:ID' → 받는 팀 } → mtLegal 형식 */
  const M = UI.mt || { t: [], mv: {} }, out = []; for (const key in M.mv) { const [k, id0] = key.split(':'), id = k === 'p' ? +id0 : id0, x = k === 'p' ? findPlayer(id) : pickById(id); if (!x) continue; out.push({ k, id, from: k === 'p' ? ownerOf(x) : x.own, to: M.mv[key] }); } return out; }
function mtPanel() {   /* 3·4팀 트레이드 (trade_talk.js mtLegal · mtPropose) — 자산마다 받는 팀을 고른다. 상대 단장들은 한 번에 판단(숨은 값은 결과만) */
  if (G.phase === 'po' || G.phase === 'draft') return ''; const M = UI.mt = UI.mt || { t: [], mv: {} }, u = me(), T = [u].concat(M.t.filter(x => x != null)), mv = mtMoves(), pr = M.pr || {};
  const sel = i => `<select data-a="mtteam" data-k="${i}"><option value="">${i === 2 ? '(4번째 팀 없음)' : '팀 선택'}</option>${[...Array(30).keys()].filter(t => t !== u && (M.t[i] === t || !T.includes(t))).map(t => `<option value="${t}" ${M.t[i] === t ? 'selected' : ''}>${TEAMS[t][1]}</option>`).join('')}</select>`;
  const dest = (key, from) => `<select data-a="mtto" data-v="${key}"><option value="">보내지 않음</option>${T.filter(t => t !== from).map(t => `<option value="${t}" ${M.mv[key] === t ? 'selected' : ''}>→ ${ABBR[t]}</option>`).join('')}</select>`;
  const box = t => { const R = G.teams[t].slice().sort((a, b) => b.est - a.est), K = picksOf(t).filter(k => !k.cur), n = R.filter(p => M.mv['p:' + p.id] != null).length + K.filter(k => M.mv['k:' + k.id] != null).length;
    return `<details ${n ? 'open' : ''} class="mt-10"><summary><b>${TEAMS[t][1]}</b> <span class="small dim">페이롤 ${mon(payroll(t))}${n ? ` · 보내는 것 ${n}` : ''}</span></summary><table class="mrows">${R.map(p => `<tr><td class="nm">${p.name}</td><td class="muted">${posKo(p)}</td><td class="r" data-l="OVR"><b>${ovrShow(p)}</b></td><td class="r" data-l="계약">${p.salEst ? '<span class="muted small">예상 </span>' : ''}${mon(p.sal)}×${p.years}</td><td>${dest('p:' + p.id, t)}</td></tr>`).join('')}</table>
      <table>${K.map(k => `<tr><td>${pickName(k, true)}</td><td>${dest('k:' + k.id, t)}</td></tr>${t === u && M.mv['k:' + k.id] != null ? protRow(k, M.pr = M.pr || {}, 'mtprot') : ''}`).join('')}</table></details>`; };
  const ready = T.length >= 3, lg = ready && mv.length ? mtLegal(T, mv, pr) : null;
  const sum = lg && lg.ok ? T.map(t => { const x = lg.per[t]; return `<div class="small">${ABBR[t]} 받음: ${x.iP.map(p => p.name).concat(x.iK.map(k => pickName(k, true))).join(', ')} · 거래 뒤 페이롤 ${mon(x.pay)} · 로스터 ${x.n}명${x.tpe != null ? ' · TPE 사용' : ''}</div>`; }).join('') : '';
  return `<details class="card mt-12" ${M.t.some(x => x != null) ? 'open' : ''}><summary><b>3·4팀 트레이드</b> <span class="small dim">자산마다 받는 팀을 고르고 한 번에 제안</span></summary><div class="row mt-8">${sel(0)} ${sel(1)} ${M.t[0] != null && M.t[1] != null ? sel(2) : ''}</div>
    ${ready ? T.map(box).join('') : '<div class="small muted mt-8">상대 두 팀(또는 세 팀)을 고르세요.</div>'}
    <div class="mt-10"><b class="${lg ? (lg.ok ? 'good' : 'bad') : 'muted'}">${lg ? (lg.ok ? '규정 통과' : esc(lg.msg)) : '각 팀이 하나 이상 보내고 하나 이상 받아야 합니다. 급여 매칭·로스터·에이프런은 팀마다 따로 봅니다.'}</b>${sum}</div>
    <div class="row mt-8"><button class="btn g" data-a="mtgo" ${lg && lg.ok ? '' : 'disabled'}>${T.length}팀 트레이드 제안</button> <button class="btn" data-a="mtclr">비우기</button></div></details>`; }
