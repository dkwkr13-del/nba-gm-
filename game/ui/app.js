// UI shell: state, rendering, event delegation, simulation controls, saving.
(function (G) {
  'use strict';
  const { fmtM, seasonLabel, clamp } = G.util;
  const CBA = G.CBA;
  const UI = G.UI = G.UI || {};
  let W = null;
  const S = UI.S = {
    view: 'home', modal: null, toast: null, busy: null, start: { mode: 'real', tid: 'BOS', seed: '', difficulty: 'normal', gmName: '' },
    db: { q: '', team: '', pos: '', status: 'active', sort: 'ovr', dir: -1, page: 0 }, compare: [], newsTag: '', ledgerKind: '',
    trade: { partners: [], sel: {}, dest: {}, result: null, lastId: null }, fa: { pid: null, first: 0, years: 1, raise: 0.05, po: false, type: 'vet', result: null },
    seasonTab: 'standings', draftTab: 'board', histTab: 'league', boxGid: null, rosterTab: 'roster', slots: [], importText: '', exportText: '', confirm: null,
  };
  UI.world = () => W;
  UI.setWorld = w => { W = w; };

  const esc = UI.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
  UI.pct = pct;

  // ---------- helpers that all views use
  UI.team = tid => W.teams[tid];
  UI.abbr = (tid, season) => !tid ? '—' : season && G.League ? G.League.abbrAt(W, tid, season) + (W.teams[tid] ? '' : '†') : W.teams[tid] ? W.teams[tid].abbr : W.defunctTeams && W.defunctTeams[tid] ? W.defunctTeams[tid].abbr + '†' : tid;
  UI.tname = tid => (W.teams[tid] || (W.defunctTeams || {})[tid] || { name: tid || '—' }).name;
  UI.obs = p => G.Scouting.report(W, W.userTid, p);
  UI.ovrCell = p => {
    if (!p.attrs) return `<span class="band">최고 ${p.peak ? p.peak.ovr : '—'}</span>`;
    if (W.settings.debugTruth) return `<span class="ovr">${G.Scouting.trueOvr(p)}</span> <span class="band">진실</span>`;
    const r = UI.obs(p); const b = Math.round(r.sd * 1.3);
    return `<span class="ovr">${r.ovr}</span> <span class="band">±${b}</span>`;
  };
  UI.potCell = p => { if (!p.hidden) return '<span class="band">—</span>'; if (W.settings.debugTruth) return `<span class="band">${p.hidden.potential}</span>`; const r = G.Scouting.obsPotential(W, W.userTid, p); return `<span class="band">${r.lo}–${r.hi}</span>`; };
  UI.pname = (p, extra = '') => `<button class="link" data-a="player" data-id="${p.id}">${esc(p.name)}</button>${extra}`;
  UI.injChip = p => p.injury && p.injury.days > 0 ? `<span class="chip bad" title="${esc(p.injury.desc)}">부상 ${p.injury.estDays != null ? '~' + p.injury.estDays : p.injury.days}일</span>` : (p.rust ? '<span class="chip warn">복귀 직후</span>' : '');
  UI.contractShort = p => { const c = p.contract; if (!c || c.expired) return '—'; const yl = c.end - W.season + 1; const opts = (c.options || []).filter(o => o.season >= W.season && !o.decided).map(o => `${o.kind} ${String(o.season).slice(2)}`).join(' '); return `${fmtM(CBA.salaryIn(c, W.season) || c.salaries[0])} · ${Math.max(0, yl)}년${c.type === 'rookie' ? ' RS' : c.type === 'twoway' ? ' TW' : c.type === 'min' ? ' min' : c.type === 'ten-day' ? ` 10일(~${G.Season.dateOf(W, c.tenDay.until).slice(5)})` : ''}${c.guaranteed === false ? ` · 비보장(${G.Season.dateOf(W, c.gDay || 81).slice(5)})` : ''}${p.hardship ? ' · 하드십' : ''}${opts ? ' · ' + opts : ''}${c.estimated ? ' *' : ''}${c.kicker && !c.kickerUsed ? ` · 키커 ${Math.round(c.kicker * 100)}%` : ''}`; };
  UI.date = () => W.day < 0 ? `${W.season - 1} 오프시즌` : G.Season.dateOf(W, W.day);
  UI.record = tid => { const s = (W.standingsCache || {})[tid]; return s ? `${s.w}-${s.l}` : '0-0'; };
  UI.stratChip = s => `<span class="chip ${s === 'contend' ? 'acc' : s === 'rebuild' ? 'info' : ''}">${G.AI.label(s)}</span>`;
  UI.toast = (msg, kind) => { S.toast = { msg, kind, t: Date.now() }; render(); setTimeout(() => { if (S.toast && Date.now() - S.toast.t >= 4800) { S.toast = null; render(); } }, 5000); };

  // ---------- navigation
  const NAV = [
    ['운영', [['home', 'GM 홈'], ['mail', '수신함'], ['owner', '구단주·목표'], ['roster', '로스터'], ['coach', '감독·전술'], ['staff', '스태프·스카우팅'], ['gleague', '육성·G리그'], ['health', '건강·의료']]],
    ['거래', [['trade', '트레이드 센터'], ['inbox', '협상함'], ['fa', 'FA 시장'], ['cap', '계약·샐러리캡'], ['draft', '드래프트·픽 보드']]],
    ['리그', [['season', '경기·시즌'], ['players', '선수 데이터베이스'], ['compare', '선수 비교'], ['world', '리그 월드'], ['news', '뉴스'], ['history', '역사']]],
    ['기록', [['career', 'GM 커리어'], ['log', '결정 로그'], ['settings', '저장·설정']]],
  ];
  UI.NAV = NAV;

  function topBar() {
    const t = W.teams[W.userTid];
    const st = CBA.capStatus(W, W.userTid);
    if (G.Mail) G.Mail.sync(W);
    const unread = G.Mail ? G.Mail.unread(W) : W.inbox.filter(i => !i.read).length;
    const phase = G.Game.PHASE_KO[W.phase] || W.phase;
    return `<header class="top">
      <div class="brand">FRANCHISE ARCHITECT <small>${esc(t.name)}</small></div>
      <div class="board">
        <div class="cell"><span class="k">시즌</span><span class="v">${seasonLabel(W.season)}</span></div>
        <div class="cell"><span class="k">단계</span><span class="v acc">${esc(phase)}${W.phase === 'freeagency' ? ` D${W.faDay}` : ''}</span></div>
        <div class="cell"><span class="k">날짜</span><span class="v">${UI.date()}</span></div>
        <div class="cell"><span class="k">전적</span><span class="v">${UI.record(W.userTid)}</span></div>
        <div class="cell"><span class="k">페이롤</span><span class="v">${fmtM(st.payroll)}</span></div>
        <div class="cell"><span class="k">구단주 신뢰</span><span class="v">${W.gm.ownerTrust}</span></div>
      </div>
      <div class="controls">${simControls()}<button class="btn" data-a="nav" data-v="mail">수신함 ${unread ? `<span class="badge">${unread}</span>` : ''}</button></div>
    </header>`;
  }

  function simControls() {
    if (S.busy) return `<button class="btn" data-a="stop">중지</button>`;
    if (W.gm.fired && W.jobOffers) return `<button class="btn pri" data-a="nav" data-v="career">새 구단 선택</button>`;
    const b = (label, a, extra = '', pri = false) => `<button class="btn ${pri ? 'pri' : ''}" data-a="${a}" ${extra}>${label}</button>`;
    switch (W.phase) {
      case 'preseason': if (W.specialDraft && !W.specialDraft.done) return b(`${G.Franchise.KIND_KO[W.specialDraft.kind]} 화면`, 'nav', 'data-v="draft"', true); return b('정규시즌 개막', 'sim', 'data-until="event"', true);
      case 'regular': return b('1일', 'sim', 'data-days="1"') + b('1주', 'sim', 'data-days="7"') + b('다음 이벤트', 'sim', 'data-until="event"', true) + (W.day <= W.calendar.tradeDeadline ? b('트레이드 마감까지', 'sim', 'data-until="deadline"') : '') + b('정규시즌 끝까지', 'sim', 'data-until="season-end"');
      case 'playin': return b('플레이인 진행', 'sim', 'data-until="event"', true);
      case 'playoffs': return b('하루', 'sim', 'data-days="1"') + b('다음 이벤트', 'sim', 'data-until="event"', true) + b('플레이오프 끝까지', 'sim', 'data-until="playoffs-end"');
      case 'draft': { const s = W.draft && W.draft.order[W.draft.cursor]; return s && s.owner === W.userTid ? b(`${s.overall}순위 지명 화면`, 'nav', 'data-v="draft"', true) : b(W.draft.cursor ? '드래프트 계속' : '드래프트 시작', 'sim', 'data-until="event"', true); }
      case 'freeagency': if (W.specialDraft && !W.specialDraft.done) return b(`${G.Franchise.KIND_KO[W.specialDraft.kind]} 화면`, 'nav', 'data-v="draft"', true); return b('FA 1일', 'sim', 'data-days="1"') + b('다음 이벤트', 'sim', 'data-until="event"', true) + b(`FA 종료까지 (${G.Game.FA_DAYS - W.faDay}일)`, 'sim', `data-days="${G.Game.FA_DAYS - W.faDay}"`);
    }
    return '';
  }

  function nav() {
    const unread = W.inbox.filter(i => !i.read).length;
    const items = NAV.map(([g, list]) => `<div class="grp">${g}</div>` + list.map(([id, label]) => `<button class="${S.view === id ? 'on' : ''}" data-a="nav" data-v="${id}">${label}${id === 'inbox' && unread ? `<span class="badge">${unread}</span>` : ''}</button>`).join('')).join('');
    const sel = `<select class="navsel" id="navsel" data-a-change="navsel">${NAV.map(([g, list]) => `<optgroup label="${g}">${list.map(([id, label]) => `<option value="${id}" ${S.view === id ? 'selected' : ''}>${label}</option>`).join('')}</optgroup>`).join('')}</select>`;
    return { items, sel };
  }

  function shell() {
    const n = nav();
    const view = UI.views[S.view] || UI.views.home;
    let body;
    try { body = view(W); } catch (e) { console.error(e); body = `<div class="callout bad">화면 렌더링 오류: ${esc(e.message)}</div>`; }
    return `<div class="app">${topBar()}<nav class="nav">${n.items}</nav><main>${n.sel}${body}</main></div>${S.modal ? `<div class="scrim" data-a="close-modal-bg"><div class="modal" role="dialog" aria-modal="true">${S.modal()}</div></div>` : ''}${S.toast ? `<div class="toast">${S.toast.msg}</div>` : ''}${S.busy ? `<div class="busy">${esc(S.busy)}</div>` : ''}`;
  }

  // ---------- render (keeps focus on inputs)
  let root;
  function render() {
    if (!root) root = document.getElementById('root');
    const ae = document.activeElement; const fid = ae && ae.id; const sel = ae && ae.selectionStart != null ? [ae.selectionStart, ae.selectionEnd] : null;
    const mScroll = document.querySelector('.scrim') ? document.querySelector('.scrim').scrollTop : 0;
    root.innerHTML = W ? shell() : UI.startScreen();
    if (fid) { const el = document.getElementById(fid); if (el) { el.focus(); if (sel && el.setSelectionRange) try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { } } }
    const sc = document.querySelector('.scrim'); if (sc && mScroll) sc.scrollTop = mScroll;
  }
  UI.render = render;

  // ---------- simulation (chunked so the page stays responsive)
  let stopFlag = false;
  async function simulate(opts) {
    if (S.busy) return;
    stopFlag = false; S.busy = '진행 중…'; render();
    let total = 0, last = null;
    const target = opts.days || null;
    try {
      while (!stopFlag) {
        const chunk = target ? Math.min(4, target - total) : 4;
        if (target && chunk <= 0) break;
        const before = W.phase;
        const r = G.Game.advance(W, target ? { days: chunk } : { until: opts.until, maxDays: 4 });
        total += r.simmed; last = r;
        S.busy = `${G.Game.PHASE_KO[W.phase] || W.phase} · ${UI.date()} · ${UI.record(W.userTid)}`;
        render();
        await new Promise(res => setTimeout(res, 0));
        if (r.stopReason) break;
        if (target && (total >= target || before !== W.phase)) break;
        if (!r.simmed && before === W.phase) break;
      }
    } catch (e) { console.error(e); UI.toast(`<span class="err">진행 오류: ${esc(e.message)}</span>`); }
    S.busy = null;
    if (last && last.stopReason) UI.toast(esc(last.stopReason));
    if (W.phase === 'draft' && W.draft && W.draft.order[W.draft.cursor] && W.draft.order[W.draft.cursor].owner === W.userTid) S.view = 'draft';
    render();
    autosave();
  }
  UI.simulate = simulate;

  let saving = false;
  async function autosave() {
    if (!W || !W.settings.autoSave || saving) return;
    saving = true;
    try { await G.Save.saveSlot('auto', W, '자동 저장'); } catch (e) { UI.toast(`<span class="err">자동 저장 실패: ${esc(e.message)}</span>`); }
    saving = false;
  }
  UI.autosave = autosave;

  // ---------- events
  const A = UI.actions = {
    nav: d => { S.view = d.v; S.modal = null; S.help = false; if (W && G.Guide) G.Guide.visit(W, d.v); window.scrollTo(0, 0); render(); },
    sim: d => simulate(d.days ? { days: Number(d.days) } : { until: d.until }),
    stop: () => { stopFlag = true; },
    'close-modal': () => { S.modal = null; render(); },
    'close-modal-bg': (d, el, e) => { if (e.target === el) { S.modal = null; render(); } },
    player: d => { UI.openPlayer(d.id); },
  };
  UI.on = (name, fn) => { A[name] = fn; };

  function bind() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-a]');
      if (!el) return;
      const fn = A[el.dataset.a];
      if (fn) { if (el.tagName === 'A') e.preventDefault(); fn(el.dataset, el, e); }
    });
    document.addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.aChange && A[el.dataset.aChange]) return A[el.dataset.aChange](el.dataset, el, e);
      if (el.dataset.bind) { setPath(el.dataset.bind, el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value); if (!el.dataset.lazy) render(); }
    });
    let tmr = null;
    document.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.bind && el.dataset.live) { setPath(el.dataset.bind, el.value); clearTimeout(tmr); tmr = setTimeout(render, 180); }
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && S.modal) { S.modal = null; render(); } });
    A.navsel = (d, el) => { S.view = el.value; S.help = false; if (W && G.Guide) G.Guide.visit(W, el.value); render(); };
  }
  function setPath(path, v) { const ks = path.split('.'); let o = S; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; if (path.startsWith('db.') && path !== 'db.page') S.db.page = 0; }
  UI.setPath = setPath;

  UI.boot = function () {
    bind();
    const hot = typeof window !== 'undefined' && window.claude && window.claude.hot;
    const start = data => {
      if (data && data.world) { try { W = G.Save.deserialize(data.world); } catch (e) { W = null; } }
      render();
      G.Save.listSlots().then(s => { S.slots = s; if (!W) render(); }).catch(() => { });
    };
    if (hot && hot.snapshot) try { hot.snapshot(() => (W ? { world: G.Save.serialize(W) } : {})); } catch (e) { }
    if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
  };
})(globalThis.NBAGM = globalThis.NBAGM || {});
