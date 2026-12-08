// UI shell (v0.32 redesign): team-tinted top bar with search and an advance split button, icon sidebar, secretary
// briefing and pre-advance check, approval (결재) dialogs for irreversible or costly actions, theme switch.
(function (G) {
  'use strict';
  const { fmtM, seasonLabel, clamp } = G.util;
  const CBA = G.CBA;
  const UI = G.UI = G.UI || {};
  const C = UI.c;
  let W = null;
  const S = UI.S = {
    view: 'home', modal: null, toast: null, busy: null, start: { step: 0, mode: 'real', tid: 'BOS', seed: '', difficulty: 'normal', gmName: '' },
    db: { q: '', team: '', pos: '', status: 'active', sort: 'ovr', dir: -1, page: 0 }, compare: [], newsTag: '', ledgerKind: '',
    trade: { partners: [], sel: {}, dest: {}, result: null, lastId: null }, fa: { pid: null, first: 0, years: 1, raise: 0.05, po: false, type: 'vet', result: null },
    seasonTab: 'standings', draftTab: 'board', histTab: 'league', boxGid: null, rosterTab: 'roster', slots: [], importText: '', exportText: '', confirm: null,
    drawer: false, advMenu: false, advMode: null, advDate: '', precheck: null, approve: null, q: '',
  };
  UI.world = () => W;
  UI.setWorld = w => { W = w; S.view = 'home'; S.precheck = null; S.approve = null; };

  const esc = UI.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pct = (x, d = 1) => (x * 100).toFixed(d) + '%';
  UI.pct = pct;
  const A = () => UI.art;

  // ---------- helpers that all views use
  UI.team = tid => W.teams[tid];
  UI.abbr = (tid, season) => !tid ? '—' : season && G.League ? G.League.abbrAt(W, tid, season) + (W.teams[tid] ? '' : '†') : W.teams[tid] ? W.teams[tid].abbr : W.defunctTeams && W.defunctTeams[tid] ? W.defunctTeams[tid].abbr + '†' : tid;
  UI.tname = tid => (W.teams[tid] || (W.defunctTeams || {})[tid] || { name: tid || '—' }).name;
  UI.obs = p => G.Scouting.report(W, W.userTid, p);
  // v0.79 information boundary (master §0.2/F.3): internal scores (relationships, morale, trust, effect sizes, odds) are
  // shown as observable attitudes in normal play; the numbers appear only in the existing truth/debug mode.
  UI.truth = () => !!(W && W.settings && W.settings.debugTruth);
  const TONES = G.Text.TONES; // v0.84: one source with the engine's text guard
  UI.toneWord = G.Text.toneWord;
  UI.tone = (kind, v) => { const w = UI.toneWord(kind, v); return UI.truth() ? `${w} (${typeof v === 'number' ? (Math.abs(v) < 10 && kind === 'rel' ? (v >= 0 ? '+' : '') + v.toFixed(1) : Math.round(v)) : v})` : w; };
  // effect/odds text: in normal play drop the parts that state a hidden magnitude ("기분 +12", "관계 −1", "60%"); costs in
  // dollars, dates and plain consequences ("블록 등록", "20일 뒤 점검") stay.
  // stored message text from older versions (and a few engine lines) can carry internal numbers; strip them in normal play
  UI.scrub = t => UI.truth() ? (t || '') : G.Text.scrub(t);
  UI.effText = t => UI.truth() ? (t || '') : G.Text.effText(t);
  // v0.85: play-style label from our observed ratings (true ratings only in debug mode)
  UI.styleOf = p => !p || !p.attrs ? '—' : UI.truth() || !G.PlayerProfile ? G.Players.archetype(p.attrs, p.pos) : G.PlayerProfile.observedStyle(W, W.userTid, p);
  // v0.86 keyboard shortcuts (never while typing, never with Ctrl/Alt/Meta): N advance (the main button's default),
  // [ and ] previous/next menu, ? this list. Esc (close) and / (search) were already there.
  UI.SHORTCUTS = [['N', '진행하기 (지금 버튼에 보이는 기본 진행)'], ['[ / ]', '이전 / 다음 메뉴'], ['/', '선수·구단 검색'], ['Esc', '창·메뉴 닫기'], ['?', '단축키 안내']];
  UI.shortcut = e => {
    const tag = ((e.target && e.target.tagName) || '');
    if (!W || e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(tag) || (e.target && e.target.isContentEditable)) return false;
    if (e.key === '?') { e.preventDefault(); S.modal = () => `<div class="mh"><div><h2>단축키</h2></div><span class="spacer"></span>${UI.c.btn('닫기', 'close-modal')}</div>${UI.c.table(['키', '동작'], UI.SHORTCUTS.map(([k, v]) => `<tr><td><kbd>${k}</kbd></td><td>${v}</td></tr>`).join(''))}<p class="note">글을 입력하는 중에는 단축키가 동작하지 않습니다.</p>`; render(); return true; }
    if (S.modal || S.precheck || S.approve) return false;
    if (e.key === 'n' || e.key === 'N') { const b = document.querySelector('.adv [data-a="adv"]'); if (b && !S.busy) { e.preventDefault(); b.click(); } return true; }
    if (e.key === '[' || e.key === ']') {
      const vs = [...new Set([...document.querySelectorAll('nav.side [data-a="nav"]')].map(x => x.dataset.v))], i = vs.indexOf(S.view);
      if (!vs.length) return false; e.preventDefault();
      const v = vs[(Math.max(0, i) + (e.key === ']' ? 1 : vs.length - 1)) % vs.length]; const b = document.querySelector(`nav.side [data-a="nav"][data-v="${v}"]`); if (b) b.click(); return true;
    }
    return false;
  };
  UI.ovrCell = p => {
    if (!p.attrs) return `<span class="band">최고 ${p.peak ? p.peak.ovr : '—'}</span>`;
    if (W.settings.debugTruth) return `<span class="ovr">${G.Scouting.trueOvr(p)}</span> <span class="band">진실</span>`;
    const r = UI.obs(p); const b = Math.round(r.sd * 1.3);
    return `<span class="ovr ${r.ovr >= 80 ? 'o-hi' : r.ovr >= 70 ? 'o-mid' : r.ovr >= 60 ? 'o-lo' : 'o-min'}">${r.ovr}</span> <span class="band">±${b}</span>`;
  };
  UI.potCell = p => { if (!p.hidden) return '<span class="band">—</span>'; if (W.settings.debugTruth) return `<span class="band">${p.hidden.potential}</span>`; const r = G.Scouting.obsPotential(W, W.userTid, p); return `<span class="band">${r.lo}–${r.hi}</span>`; };
  UI.pname = (p, extra = '') => `<button class="link" data-a="player" data-id="${p.id}">${esc(p.name)}</button>${extra}`;
  UI.injChip = p => p.injury && p.injury.days > 0 ? `<span class="chip bad" title="${esc(p.injury.desc)}">부상 ${p.injury.estDays != null ? '~' + p.injury.estDays : p.injury.days}일</span>` : (p.rust ? C.chip('복귀 직후', 'warn') : '');
  UI.contractShort = p => { const c = p.contract; if (!c || c.expired) return '—'; const yl = c.end - W.season + 1; const opts = (c.options || []).filter(o => o.season >= W.season && !o.decided).map(o => `${o.kind} ${String(o.season).slice(2)}`).join(' '); return `${fmtM(CBA.salaryIn(c, W.season) || c.salaries[0])} · ${Math.max(0, yl)}년${c.type === 'rookie' ? ' RS' : c.type === 'twoway' ? ' TW' : c.type === 'min' ? ' min' : c.type === 'ten-day' ? ` 10일(~${G.Season.dateOf(W, c.tenDay.until).slice(5)})` : ''}${c.guaranteed === false ? ` · 비보장(${G.Season.dateOf(W, c.gDay || 81).slice(5)})` : (c.notGuaranteed || []).includes(W.season) && G.FA.ngShare(W, c, W.season) !== null ? ` · 비보장(${G.Season.dateOf(W, G.Contracts.GUARANTEE_DAY).slice(5)})` : ''}${p.hardship ? ' · 하드십' : ''}${opts ? ' · ' + opts : ''}${c.estimated ? ' *' : ''}${c.kicker && !c.kickerUsed ? ` · 키커 ${Math.round(c.kicker * 100)}%` : ''}`; };
  const korDate = iso => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };
  const dow = iso => '일월화수목금토'[new Date(iso + 'T00:00:00Z').getUTCDay()];
  UI.korDate = korDate;
  UI.date = () => W.day < 0 || !['regular', 'playin', 'playoffs'].includes(W.phase) ? `${seasonLabel(W.season)} 오프시즌` : `${korDate(G.Season.dateOf(W, W.day))} (${dow(G.Season.dateOf(W, W.day))})`;
  UI.record = tid => { const s = (W.standingsCache || {})[tid]; return s ? `${s.w}-${s.l}` : '0-0'; };
  UI.stratChip = s => `<span class="chip ${s === 'contend' ? 'acc' : s === 'rebuild' ? 'info' : ''}">${G.AI.label(s)}</span>`;
  // File saves (v0.59): inside the claude.ai artifact viewer through the `downloads` capability (the viewer confirms);
  // opened as a standalone file, a plain browser download. `claude.use` resolves null when the view cannot save.
  const dlCap = (typeof window !== 'undefined' && window.claude && typeof window.claude.use === 'function') ? window.claude.use('downloads').catch(() => null) : null;
  const DL_ERR = { declined: '저장을 취소했습니다.', rate_limited: '저장 확인 창이 이미 열려 있습니다. 잠시 후 다시 시도하세요.', host_unavailable: '이 앱에서는 파일을 저장할 수 없습니다. 브라우저나 컴퓨터에서 여세요.', rejected_extension: '이 파일 형식은 저장할 수 없습니다.', extension_not_enabled: '이 파일 형식은 여기서 저장할 수 없습니다.', too_large: '파일이 너무 큽니다.' };
  UI.saveFile = async (filename, data) => {
    const dl = dlCap ? await dlCap : null;
    if (dl) {
      try { await dl.save({ filename, data }); UI.toast(`${esc(filename)} 저장`); return true; }
      catch (e) { const c = e && e.code; UI.toast(`<span class="err">${esc(DL_ERR[c] || '이 화면에서는 파일 저장을 쓸 수 없습니다. 텍스트 복사를 이용하세요.')}</span>`); return false; }
    }
    if (dlCap) { UI.toast('<span class="err">이 화면에서는 파일 저장을 쓸 수 없습니다. 텍스트 복사를 이용하세요.</span>'); return false; }
    try { // standalone file: ordinary browser download
      const blob = data instanceof Blob ? data : new Blob([data], { type: /\.csv$/.test(filename) ? 'text/csv' : /\.json$/.test(filename) ? 'application/json' : 'text/plain' });
      const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
      return true;
    } catch (e) { UI.toast(`<span class="err">파일 저장 실패: ${esc(e.message)}</span>`); return false; }
  };
  UI.toast = (msg, kind) => { S.toast = { msg, kind, t: Date.now() }; render(); setTimeout(() => { if (S.toast && Date.now() - S.toast.t >= 4800) { S.toast = null; render(); } }, 5000); };
  UI.person = (key, opts = {}) => A() ? A().avatar(key, opts) : '';

  // ---------- secretary
  const SEC_NAMES = ['한서윤', '정다은', '윤지호', '김도연', '이수아', '박하준', '최유진', '오세린'];
  UI.secretary = w => { w.assistant = w.assistant || { name: SEC_NAMES[Math.floor(G.hash01('sec', w.seed) * SEC_NAMES.length)] }; return w.assistant; };
  // Everything waiting for the GM: decisions (answer or a default applies) and things worth reading.
  function dl(w, exp) {
    if (!exp) return null;
    if (exp.phase) return { label: `${G.Game.PHASE_KO[exp.phase] || exp.phase} 전까지`, days: 99 };
    if (exp.season === w.season && exp.day != null && ['regular', 'playin', 'playoffs'].includes(w.phase)) { const d = exp.day - Math.max(0, w.day); return { label: d <= 0 ? '오늘 마감' : `D-${d}`, days: d }; }
    return { label: '이번 단계', days: 50 };
  }
  function pending(w) {
    const out = [], u = w.userTid;
    if (G.Mail) for (const m of G.Mail.box(w).items) if (m.replies && !m.replied) out.push({ decision: true, kind: '답장', text: m.subject, who: m.from && m.from.name, dl: dl(w, m.expires), go: { view: 'mail', mail: m.id } });
    for (const t of Object.values(w.trades || {})) if (t.status === 'awaiting-user') out.push({ decision: true, kind: '트레이드', text: `${t.teams.filter(x => x !== u).map(x => UI.abbr(x)).join('·')}의 트레이드 제안`, dl: dl(w, t.expires), go: { view: 'inbox' } });
    for (const i of w.inbox || []) if (i.stop && !i.read) { const dec = ['scene', 'rfa-match'].includes(i.kind); out.push({ decision: dec, kind: dec ? '결정' : '소식', text: i.text, go: i.kind === 'scene' ? { scene: i.scene } : { view: i.kind === 'rfa-match' ? 'fa' : 'inbox' } }); }
    if (['preseason', 'freeagency'].includes(w.phase)) for (const p of G.Game.userRosterProblems(w)) out.push({ decision: true, kind: '로스터', text: p, go: { view: 'roster' }, block: w.phase === 'preseason' });
    const s = w.phase === 'draft' && w.draft && w.draft.order[w.draft.cursor];
    if (s && s.owner === u) out.push({ decision: true, kind: '드래프트', text: `${s.overall}순위 지명 차례`, go: { view: 'draft' } });
    return out.sort((a, b) => (b.decision - a.decision) || ((a.dl ? a.dl.days : 99) - (b.dl ? b.dl.days : 99)));
  }
  UI.pending = pending;
  UI.briefing = w => {
    const sec = UI.secretary(w), items = pending(w), dec = items.filter(x => x.decision);
    const unread = G.Mail ? G.Mail.unread(w) : 0;
    const next = milestones(w).filter(m => m.day != null && m.day > w.day).slice(0, 2);
    const line = dec.length ? `결정할 일이 ${dec.length}건 있습니다.${dec[0].dl ? ` 가장 급한 건 ${esc(dec[0].dl.label)}입니다.` : ''}` : unread ? `결정할 일은 없고, 읽지 않은 소식이 ${unread}건 있습니다.` : '지금은 처리할 일이 없습니다. 진행하셔도 됩니다.';
    return `<section class="panel brief"><div class="brief-h">${UI.person('sec' + w.seed, { kind: 'staff', fem: true, size: 44 })}<div><div class="brief-who">비서 ${esc(sec.name)}</div><div class="brief-line">${line}</div></div></div>
      ${dec.length ? `<ul class="todo">${dec.slice(0, 6).map(x => `<li><span class="chip ${x.dl && x.dl.days <= 2 ? 'bad' : 'warn'}">${esc(x.kind)}</span><span class="todo-t">${esc(x.text)}</span>${x.dl ? `<span class="todo-d">${esc(x.dl.label)}</span>` : ''}<button class="btn sm" data-a="go-pending" data-i="${items.indexOf(x)}">처리</button></li>`).join('')}</ul>` : ''}
      ${next.length ? `<p class="note">다가오는 일정: ${next.map(m => `${esc(m.label)} ${korDate(G.Season.dateOf(w, m.day))}`).join(' · ')}</p>` : ''}</section>`;
  };

  // ---------- navigation
  const NAV = [
    ['운영', [['home', 'GM 홈', 'home'], ['game', '경기 센터', 'play'], ['mail', '수신함', 'mail'], ['press', '언론·팬', 'news'], ['owner', '구단주·목표', 'crown'], ['roster', '로스터', 'users'], ['coach', '감독·전술', 'clipboard'], ['staff', '스태프·스카우팅', 'badge'], ['gleague', '육성·G리그', 'sprout'], ['health', '건강·의료', 'health']]],
    ['거래', [['trade', '트레이드 센터', 'swap'], ['inbox', '협상함', 'inbox'], ['fa', 'FA 시장', 'pen'], ['cap', '계약·샐러리캡', 'dollar'], ['draft', '드래프트·픽 보드', 'list']]],
    ['리그', [['season', '경기·시즌', 'calendar'], ['players', '선수 데이터베이스', 'search'], ['compare', '선수 비교', 'columns'], ['world', '리그 월드', 'globe'], ['news', '뉴스', 'news'], ['history', '역사', 'trophy'], ['awards', '시상식·결산', 'badge'], ['records', '기록실', 'book']]],
    ['기록', [['career', 'GM 커리어', 'briefcase'], ['log', '결정 로그', 'log'], ['settings', '저장·설정', 'gear']]],
  ];
  UI.NAV = NAV;
  const label = v => { for (const [, l] of NAV) for (const x of l) if (x[0] === v) return x[1]; return ''; };

  // ---------- advance: modes, milestones, dates
  function milestones(w) {
    const out = [];
    if (w.phase === 'regular' && w.calendar) {
      if (w.day < w.calendar.tradeDeadline) out.push({ key: 'deadline', label: '트레이드 마감', day: w.calendar.tradeDeadline });
      if (w.day < w.calendar.allStar) out.push({ key: 'allstar', label: '올스타 휴식', day: w.calendar.allStar });
      const last = Math.max(...w.schedule.map(s => s.day)); if (w.day < last) out.push({ key: 'end', label: '정규시즌 마지막 날', day: last });
    }
    return out.sort((a, b) => a.day - b.day);
  }
  function modes(w) {
    const d = w.day, iso = k => korDate(G.Season.dateOf(w, d + k));
    if (w.gm.fired && w.jobOffers) return [{ k: 'job', label: '새 구단 선택', nav: 'career' }];
    if ((w.phase === 'preseason' || w.phase === 'freeagency') && w.specialDraft && !w.specialDraft.done) return [{ k: 'sd', label: `${G.Franchise.KIND_KO[w.specialDraft.kind]} 화면`, nav: 'draft' }];
    switch (w.phase) {
      case 'preseason': return [{ k: 'open', label: '정규시즌 개막', sub: '훈련캠프 마무리', run: { until: 'event' } }];
      case 'regular': {
        const out = [{ k: 'day', label: '하루', sub: `${iso(1)}까지`, run: { days: 1 } }, { k: 'week', label: '1주일', sub: `${iso(7)}까지 · 중요한 소식이 오면 멈춤`, run: { days: 7, stopOnEvents: true } },
          { k: 'month', label: '한 달', sub: `${iso(30)}까지 · 중요한 소식이 오면 멈춤`, run: { days: 30, stopOnEvents: true } }, { k: 'event', label: '다음 이벤트', sub: '결정·중요 소식이 생길 때까지', run: { until: 'event' } }];
        for (const m of milestones(w).filter(x => x.key !== 'end')) out.push({ k: 'ms-' + m.key, label: `${m.label} 전날`, sub: `${korDate(G.Season.dateOf(w, m.day - 1))}까지 · 중요한 소식이 오면 멈춤`, run: { days: Math.max(1, m.day - 1 - d), stopOnEvents: true } });
        out.push({ k: 'season', label: '정규시즌 끝까지', sub: '플레이오프 직전', run: { until: 'season-end' } });
        return out;
      }
      case 'playin': return [{ k: 'event', label: '플레이인 진행', sub: '플레이오프 대진 확정', run: { until: 'event' } }];
      case 'playoffs': return [{ k: 'day', label: '하루', sub: '다음 경기일', run: { days: 1 } }, { k: 'event', label: '다음 이벤트', sub: '시리즈 결과·중요 소식', run: { until: 'event' } }, { k: 'po', label: '플레이오프 끝까지', sub: '챔피언 결정', run: { until: 'playoffs-end' } }];
      case 'draft': { const s = w.draft && w.draft.order[w.draft.cursor]; return s && s.owner === w.userTid ? [{ k: 'pick', label: `${s.overall}순위 지명`, nav: 'draft' }] : [{ k: 'draft', label: w.draft && w.draft.cursor ? '드래프트 계속' : '드래프트 시작', sub: '우리 지명 차례까지', run: { until: 'event' } }]; }
      case 'freeagency': { const left = G.Game.FA_DAYS - w.faDay; return [{ k: 'day', label: 'FA 하루', sub: `D${w.faDay + 1}`, run: { days: 1 } }, { k: 'week', label: 'FA 1주일', sub: `D${Math.min(G.Game.FA_DAYS, w.faDay + 7)}까지 · 중요한 소식이 오면 멈춤`, run: { days: Math.min(7, left), stopOnEvents: true } }, { k: 'event', label: '다음 이벤트', sub: '결정·중요 소식', run: { until: 'event' } }, { k: 'end', label: 'FA 종료까지', sub: `${left}일 · 훈련캠프`, run: { days: left } }]; }
    }
    return [];
  }
  UI.modes = modes; UI.milestones = milestones;
  function currentMode(w) { const ms = modes(w); return ms.find(m => m.k === S.advMode) || ms.find(m => m.k === 'event') || ms[0]; }

  // ---------- shell pieces
  function topBar() {
    const t = W.teams[W.userTid], [p1] = A().colors(W.userTid);
    if (G.Mail) G.Mail.sync(W);
    const unread = G.Mail ? G.Mail.unread(W) : 0;
    const cm = currentMode(W);
    const q = S.q.trim().toLowerCase();
    const hits = q.length >= 2 ? Object.values(W.players).filter(p => p.name && p.name.toLowerCase().includes(q) && p.status !== 'retired').slice(0, 8) : [];
    const thits = q.length >= 2 ? Object.values(W.teams).filter(x => x.name.toLowerCase().includes(q) || x.abbr.toLowerCase() === q).slice(0, 3) : [];
    return `<header class="top" style="--team:${p1}">
      ${C.iconBtn(A().icon('menu', 20), 'drawer', {}, { cls: 'm-only', label: '메뉴' })}
      <div class="ident">${A().mark(W.userTid, 34, t.abbr)}<div class="ident-t"><div class="tname">${esc(t.name)}</div><div class="ptitle">${esc(label(S.view) || '')}</div></div></div>
      <div class="gsearch"><span class="gs-ico">${A().icon('search', 16)}</span><input id="gq" type="search" autocomplete="off" placeholder="선수·구단 검색" aria-label="선수·구단 검색" data-bind="q" data-live="1" value="${esc(S.q)}"><kbd>/</kbd>
        ${hits.length || thits.length ? `<div class="gs-res">${thits.map(x => `<button data-a="gs-team" data-v="${x.tid}">${A().mark(x.tid, 20, x.abbr)}<span>${esc(x.name)}</span><span class="note">구단</span></button>`).join('')}${hits.map(p => `<button data-a="gs-player" data-id="${p.id}">${UI.person(p.id, { kind: 'player', tid: p.tid, size: 22 })}<span>${esc(p.name)}</span><span class="note">${esc(p.pos || '')} · ${p.tid ? esc(UI.abbr(p.tid)) : p.status === 'fa' ? 'FA' : p.status === 'prospect' ? '유망주' : ''}</span></button>`).join('')}</div>` : ''}</div>
      <div class="tools">
        ${C.iconBtn(A().icon('calendar'), 'nav', { v: 'season' }, { title: '일정·순위', label: '일정·순위' })}
        ${C.iconBtn(A().icon('mail'), 'nav', { v: 'mail' }, { title: '수신함', label: '수신함', badge: unread })}
        ${C.iconBtn(A().icon('users'), 'nav', { v: 'roster' }, { title: '로스터', label: '로스터' })}
        ${C.iconBtn(A().icon(isDark() ? 'sun' : 'moon'), 'theme', {}, { title: '밝게·어둡게', label: '테마 전환' })}
        ${C.iconBtn(A().icon('gear'), 'nav', { v: 'settings' }, { title: '저장·설정', label: '저장·설정' })}
      </div>
      <div class="when"><div class="w-d">${esc(UI.date())}</div><div class="w-p">${esc(G.Game.PHASE_KO[W.phase] || W.phase)}${W.phase === 'freeagency' ? ` D${W.faDay}` : ''} · ${UI.record(W.userTid)}</div></div>
      <div class="adv">${S.busy ? `<button class="advbtn stop" data-a="stop">${A().icon('x', 16)}<span><b>중지</b><small>${esc(S.busy)}</small></span></button>` : cm ? `<button class="advbtn" data-a="adv" data-k="${cm.k}" title="단축키 N · 전체 단축키 ?" aria-keyshortcuts="N"><span><b>${cm.nav ? esc(cm.label) : '진행하기'}</b><small>${esc(cm.nav ? '해당 화면으로' : cm.label + (cm.sub ? ' · ' + cm.sub.split(' · ')[0] : ''))}</small></span>${A().icon('forward', 18)}</button><button class="advmore" data-a="adv-menu" aria-label="진행 방식 선택" aria-expanded="${S.advMenu}">${A().icon('chevron', 16)}</button>` : ''}
        ${S.advMenu && !S.busy ? advMenu() : ''}</div>
    </header>`;
  }
  function advMenu() {
    const ms = modes(W), cm = currentMode(W), n = W.settings.notify;
    const lastDay = W.phase === 'regular' ? Math.max(...W.schedule.map(s => s.day)) : null;
    const dateRow = W.phase === 'regular' ? `<div class="am-date"><label class="f">날짜 지정<input type="date" min="${G.Season.dateOf(W, W.day + 1)}" max="${G.Season.dateOf(W, lastDay)}" value="${esc(S.advDate)}" data-bind="advDate"></label><button class="btn sm" data-a="adv-date" ${S.advDate ? '' : 'disabled'}>그날까지 진행</button></div>` : '';
    const stopRow = `<details class="am-stop"><summary>멈춤 조건</summary>${[['injuries', '주요 부상'], ['offers', '트레이드 제안 도착'], ['owner', '구단주 평가'], ['draft', '드래프트 알림'], ['mail', '답장이 필요한 편지']].map(([k, l]) => `<label><input type="checkbox" data-a-change="set-notify" data-k="${k}" ${(k === 'mail' ? n[k] !== false : n[k]) ? 'checked' : ''}> ${l}</label>`).join('')}<label><input type="checkbox" data-a-change="set-precheck" ${W.settings.precheck !== false ? 'checked' : ''}> 진행 전 확인 창 보기</label></details>`;
    return `<div class="am" role="menu">${ms.map(m => `<button role="menuitem" class="${m.k === cm.k ? 'on' : ''}" data-a="adv" data-k="${m.k}"><b>${esc(m.label)}</b>${m.sub ? `<small>${esc(m.sub)}</small>` : ''}</button>`).join('')}${dateRow}${stopRow}</div>`;
  }
  function sideNav() {
    const unread = G.Mail ? G.Mail.unread(W) : 0, offers = Object.values(W.trades || {}).filter(t => t.status === 'awaiting-user').length;
    const badge = id => id === 'mail' && unread ? `<span class="nb">${unread > 99 ? '99+' : unread}</span>` : id === 'inbox' && offers ? `<span class="nb">${offers}</span>` : '';
    return `<nav class="side ${S.drawer ? 'open' : ''}" aria-label="메뉴">${NAV.map(([g, list]) => `<div class="sg">${g}</div>${list.map(([id, l, ic]) => `<button class="${S.view === id ? 'on' : ''}" data-a="nav" data-v="${id}">${A().icon(ic)}<span>${l}</span>${badge(id)}</button>`).join('')}`).join('')}
      <div class="side-foot">버전 ${esc(G.VERSION.game)}</div></nav>${S.drawer ? '<div class="drawer-scrim" data-a="drawer"></div>' : ''}`;
  }
  function statusStrip() {
    const t = W.teams[W.userTid], st = CBA.capStatus(W, W.userTid), dec = pending(W).filter(x => x.decision).length;
    const lv = UI.levelKo ? UI.levelKo(st.level) : st.level;
    return `<div class="strip">
      <span class="sc"><i>시즌</i><b>${seasonLabel(W.season)}</b></span>
      <span class="sc"><i>페이롤</i><b>${fmtM(st.payroll)}</b><em class="${st.level === 'apron2' || st.level === 'apron1' ? 'bad' : st.level === 'tax' ? 'warn' : ''}">${esc(lv)}</em></span>
      <span class="sc"><i>사치세선까지</i><b class="${st.toTax < 0 ? 'err' : ''}">${fmtM(st.toTax)}</b></span>
      <span class="sc"><i>구단주 신뢰</i><b>${UI.tone('trust', W.gm.ownerTrust)}</b></span>
      <span class="sc"><i>구단 방향</i><b>${esc(G.AI.label(t.strategy))}</b></span>
      ${dec ? `<button class="sc sc-alert" data-a="nav" data-v="home"><i>결정 대기</i><b>${dec}건</b></button>` : ''}
    </div>`;
  }
  function overlays() {
    let out = '';
    if (S.precheck) {
      const sec = UI.secretary(W), it = S.precheck.items, dec = it.filter(x => x.decision), info = it.filter(x => !x.decision), block = it.find(x => x.block);
      out += `<div class="scrim center"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="pc-t">
        <div class="dlg-h">${UI.person('sec' + W.seed, { kind: 'staff', fem: true, size: 40 })}<div><div class="dlg-k">진행 전 확인 · 비서 ${esc(sec.name)}</div><h3 id="pc-t">${block ? '먼저 처리해야 할 일이 있습니다' : '확인하지 않은 일이 있습니다'}</h3></div></div>
        ${dec.length ? `<div class="dlg-sec"><b>결정 ${dec.length}건</b><ul>${dec.slice(0, 6).map(x => `<li><span class="chip warn">${esc(x.kind)}</span> ${esc(x.text)}${x.dl ? ` <span class="note">${esc(x.dl.label)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
        ${info.length ? `<div class="dlg-sec"><b>확인할 중요 소식 ${info.length}건</b><ul>${info.slice(0, 4).map(x => `<li>${esc(x.text)}</li>`).join('')}</ul></div>` : ''}
        <p class="note">${block ? '로스터 규정을 맞추기 전에는 개막할 수 없습니다.' : '그대로 진행하면 기한이 지난 결정은 기본안으로 처리됩니다.'}</p>
        <div class="dlg-b"><button class="btn" data-a="pc-go">확인하러 가기</button>${block ? '' : `<button class="btn pri" data-a="pc-run">그대로 진행</button>`}</div></div></div>`;
    }
    if (S.approve) {
      const a = S.approve.info;
      out += `<div class="scrim center"><div class="dialog appr" role="dialog" aria-modal="true" aria-labelledby="ap-t">
        <div class="dlg-k">결재 요청 · ${esc(a.dept || '운영팀')}</div><h3 id="ap-t">${esc(a.title)}</h3>
        <ul class="appr-l">${a.lines.map(l => `<li>${l}</li>`).join('')}</ul>
        ${a.warn ? `<p class="appr-w">${esc(a.warn)}</p>` : ''}
        <div class="dlg-b"><button class="btn" data-a="ap-cancel">취소</button><button class="btn pri" data-a="ap-ok">진행(결재)</button></div></div></div>`;
    }
    return out;
  }
  function shell() {
    const view = UI.views[S.view] || UI.views.home;
    let body;
    try { body = view(W); } catch (e) { console.error(e); body = `<div class="callout bad">화면 렌더링 오류: ${esc(e.message)}</div>`; }
    return `<div class="app">${topBar()}${sideNav()}<main>${statusStrip()}${body}</main></div>${S.modal ? `<div class="scrim" data-a="close-modal-bg"><div class="modal" role="dialog" aria-modal="true">${S.modal()}</div></div>` : ''}${overlays()}${S.toast ? `<div class="toast" role="status">${S.toast.msg}</div>` : ''}`;
  }

  // ---------- theme
  function prefTheme() { try { return localStorage.getItem('nbagm-theme'); } catch (e) { return null; } }
  function isDark() { const t = document.documentElement.dataset.theme; if (t) return t === 'dark'; return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches; }
  function applyTheme(t) { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; try { if (t) localStorage.setItem('nbagm-theme', t); else localStorage.removeItem('nbagm-theme'); } catch (e) { } }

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
    if (UI.finishLiveIfAny) UI.finishLiveIfAny(); // a live game in progress is played out first (v0.35)
    if (S.busy) return;
    stopFlag = false; S.busy = '진행 중…'; S.advMenu = false; render();
    let total = 0, last = null, reason = null;
    const target = opts.days || null;
    const stops0 = G.Game.pendingStops ? G.Game.pendingStops(W).length : 0;
    try {
      while (!stopFlag) {
        const chunk = target ? Math.min(opts.stopOnEvents ? 1 : 4, target - total) : 4;
        if (target && chunk <= 0) break;
        const before = W.phase;
        const r = G.Game.advance(W, target ? { days: chunk } : { until: opts.until, maxDays: 4 });
        total += r.simmed; last = r;
        S.busy = `${G.Game.PHASE_KO[W.phase] || W.phase} · ${UI.date()} · ${UI.record(W.userTid)}`;
        render();
        await new Promise(res => setTimeout(res, 0));
        if (r.stopReason) { reason = r.stopReason; break; }
        if (opts.stopOnEvents) { // week / month / milestone runs stop for important news, like "다음 이벤트"
          const ps = G.Game.pendingStops ? G.Game.pendingStops(W) : [];
          if (ps.length > stops0) { reason = ps[ps.length - 1].text; break; }
          const f = G.Mail && G.Mail.box(W).flags;
          if (f && f.replyStop && W.settings.notify.mail !== false) { const m = G.Mail.box(W).items.find(x => x.id === f.replyStop); f.replyStop = null; if (m && !m.replied) { reason = `답장이 필요한 편지: ${m.subject}`; break; } }
        }
        if (target && (total >= target || before !== W.phase)) break;
        if (!r.simmed && before === W.phase) break;
      }
    } catch (e) { console.error(e); UI.toast(`<span class="err">진행 오류: ${esc(e.message)}</span>`); }
    S.busy = null;
    if (reason) UI.toast(esc(reason));
    if (W.phase === 'draft' && W.draft && W.draft.order[W.draft.cursor] && W.draft.order[W.draft.cursor].owner === W.userTid) S.view = 'draft';
    render();
    autosave();
  }
  UI.simulate = simulate;
  function requestAdvance(run) {
    const items = pending(W), dec = items.filter(x => x.decision), block = items.find(x => x.block);
    if ((block || (dec.length && W.settings.precheck !== false)) && !run.skipCheck) { S.precheck = { run, items }; S.advMenu = false; render(); return; }
    simulate(run);
  }
  function goPending(x) {
    S.precheck = null; S.drawer = false;
    if (!x) return render();
    if (x.go.scene && UI.actions.scene) return UI.actions.scene({ id: x.go.scene });
    if (x.go.mail) { const m = G.Mail.box(W).items.find(y => y.id === x.go.mail); if (m) { m.read = true; S.mailSel = m.id; S.mailCat = 'reply'; } }
    S.view = x.go.view || 'home'; window.scrollTo(0, 0); render();
  }

  let saving = false;
  async function autosave() {
    if (!W || !W.settings.autoSave || saving) return;
    saving = true;
    try { await G.Save.saveSlot('auto', W, '자동 저장'); } catch (e) { UI.toast(`<span class="err">자동 저장 실패: ${esc(e.message)}</span>`); }
    saving = false;
  }
  UI.autosave = autosave;

  // ---------- approvals (결재): a summary of consequences before irreversible or costly actions
  const APPROVE = {
    'tr-accept': d => tradeInfo(d.id, '트레이드 수락'),
    'tr-finalize': d => tradeInfo(d.id, '트레이드 확정'),
    'fa-send': () => {
      const f = S.fa, p = W.players[f.pid]; if (!p || f.type === 'ten-day') return null;
      const season = G.FA.signingSeason(W), pay = CBA.payroll(W, W.userTid, season), r = CBA.rules(W, season);
      const first = f.type === 'min' ? CBA.minSalary(W, p.yos || 0, season) : f.type === 'twoway' ? r.twoWay : Math.round(Number(f.first) * 1e6);
      const yrs = f.type === 'vet' ? Number(f.years) : f.type === 'twoway' ? 2 : 1;
      const moratorium = G.FA.inMoratorium && G.FA.inMoratorium(W);
      return { dept: 'FA 협상팀', title: `${p.name}에게 계약 제안`, lines: [`${{ vet: '일반', min: '최저연봉', twoway: '투웨이' }[f.type] || f.type} · ${yrs}년 · 첫해 ${fmtM(first)}${f.type === 'vet' && yrs > 1 ? ` (총액 약 ${fmtM(first * yrs * (1 + Number(f.raise || 0) * (yrs - 1) / 2))})` : ''}`, f.type === 'twoway' ? '투웨이 연봉은 캡에 포함되지 않습니다.' : `${seasonLabel(season)} 페이롤 ${fmtM(pay)} → 약 ${fmtM(pay + first)} (사치세선 ${fmtM(r.tax)})`, moratorium ? `모라토리엄 중: 받아들이면 구두 합의, ${G.FA.moratoriumEnd(W)}일차에 서명됩니다.` : W.phase === 'freeagency' ? '선수가 경쟁 제안과 비교한 뒤 결정합니다.' : '선수가 받아들이면 바로 계약됩니다.'], warn: moratorium ? '합의를 철회하면 에이전시 관계가 나빠집니다.' : '계약되면 되돌릴 수 없습니다(방출 시 잔여 연봉은 데드캡).' };
    },
    'ext-send': d => { const p = W.players[d.id], x = S.ext || {}; if (!p) return null; const first = Math.round(Number(x.first) * 1e6); return { dept: 'FA 협상팀', title: `${p.name} 연장 계약 제안`, lines: [`${x.years}년 · 첫해 ${fmtM(first)} · ${seasonLabel(p.contract.end + 1)}부터`, `현재 연봉 ${fmtM(CBA.salaryIn(p.contract, W.season))}`], warn: '선수가 받아들이면 계약이 확정되어 되돌릴 수 없습니다.' }; },
    staff: d => { const t = W.teams[W.userTid], cur = t.staff[d.k], v = Number(d.v); if (cur === v) return null; const nm = { scouting: '스카우팅', medical: '의료', development: '육성' }[d.k] || d.k; return { dept: '재정팀', title: `${nm} 부서 수준 ${cur} → ${v}`, lines: [`스태프 비용 연 ${v > cur ? '+' : '−'}${fmtM(Math.abs(v - cur) * 2.5e6)} (시즌 결산 반영)`, d.k === 'scouting' ? `스카우트 인원 ${cur + 1}명 → ${v + 1}명` : d.k === 'development' ? `육성 프로그램 슬롯 ${cur + 1} → ${v + 1}` : '부상 위험·진단 정확도 변화'], warn: v < cur ? '수준을 낮추면 인원이 줄어듭니다(스카우트는 능력 낮은 순으로 정리).' : '' }; },
    'fire-coach': () => { const c = W.coaches[W.teams[W.userTid].coachId]; return { dept: '운영팀', title: `${c ? c.name : '감독'} 경질`, lines: ['구단주 동의가 필요한 결정입니다.', '새 감독을 바로 선임해야 합니다.'], warn: '경질하면 되돌릴 수 없습니다.' }; },
    'hire-coach': d => { const c = W.coaches[d.id]; return c ? { dept: '운영팀', title: `${c.name} 감독 선임`, lines: [`${c.age}세 · 지도 능력 ${c.quality} · 템포 ${Math.round(c.pace * 100)} · 3점 성향 ${Math.round(c.threeBias * 100)}`, `수비 체계: ${esc(c.scheme || '—')}`], warn: '선임하면 되돌릴 수 없습니다.' } : null; },
    'snt-go': () => { const p = W.players[S.snt && S.snt.pid]; return p ? { dept: 'FA 협상팀', title: `${p.name} 사인앤트레이드`, lines: [`${UI.abbr(p.lastTid)}에 보낼 보상: ${(S.snt.comp.picks || []).map(id => esc(G.Trade.assetName(W, id))).join(', ') || '없음'}`, '이번 시즌 우리 구단은 1차 에이프런 하드캡이 걸립니다.'], warn: '실행하면 되돌릴 수 없습니다.' } : null; },
    rfa: d => { if (d.m !== '1') return null; const p = W.players[d.pid], o = p && p.pendingMatch && W.offers[p.pendingMatch.offerId]; return o ? { dept: 'FA 협상팀', title: `${p.name} 오퍼시트 매칭`, lines: [`${o.years}년 총 ${fmtM(o.salaries.reduce((a, b) => a + b, 0))} · 첫해 ${fmtM(o.salaries[0])}`, `제안 구단 ${UI.abbr(o.tid)}의 조건을 그대로 떠안습니다.`], warn: '매칭하면 되돌릴 수 없습니다.' } : null; },
    renounce: d => { const p = W.players[d.id]; return p ? { dept: '재정팀', title: `${p.name} 권리 포기`, lines: ['캡홀드가 사라져 캡 여유가 생깁니다.', 'Bird 권리를 잃어 캡을 넘겨 재계약할 수 없습니다.'], warn: '포기하면 되돌릴 수 없습니다.' } : null; },
    'wire-claim': d => { if (d.v !== '1') return null; const p = W.players[d.id], e = G.Waivers && G.Waivers.wire(W).find(x => x.pid === d.id); return p && e ? { dept: '운영팀', title: `${p.name} 웨이버 클레임`, lines: [`남은 계약 승계: 올해 ${fmtM(e.salary)} · ${seasonLabel(p.contract.end)}까지`, '마감 때 우선권이 가장 높은 구단이 데려갑니다.'], warn: '클레임이 성사되면 계약을 떠안습니다.' } : null; },
    'take-job': d => ({ dept: '인사', title: `${UI.tname(d.v)} 단장 취임`, lines: [`현재 ${UI.record(d.v)} · 시장 ${W.teams[d.v].market}/5`], warn: '취임하면 되돌릴 수 없습니다.' }),
  };
  function tradeInfo(id, title) {
    const t = W.trades[id]; if (!t) return null;
    const u = W.userTid, lines = [];
    for (const tid of t.teams) {
      const out = [].concat(t.assets[tid].players || [], t.assets[tid].picks || [], t.assets[tid].swaps || []);
      if (out.length) lines.push(`<b>${esc(UI.abbr(tid))}</b> 보냄: ${out.map(x => esc(G.Trade.assetName(W, x)) + (t.teams.length > 2 ? ` → ${esc(UI.abbr(t.dest[x]))}` : '')).join(', ')}`);
    }
    try { const v = CBA.validateTrade(W, t), r = v.report[u]; if (r) lines.push(`우리 페이롤 ${fmtM(r.pre)} → ${fmtM(r.post)}${r.hardCapTrigger ? ` · 하드캡 발생(${r.hardCapTrigger === 'apron1' ? '1차 에이프런' : r.hardCapTrigger === 'apron2' ? '2차 에이프런' : esc(r.hardCapTrigger)})` : ''}`); if (!v.ok) lines.push(`<span class="err">${esc(v.errors.join(' '))}</span>`); } catch (e) { }
    return { dept: '운영팀', title, lines, warn: '트레이드가 확정되면 되돌릴 수 없습니다.' };
  }

  // ---------- events
  const AC = UI.actions = {
    nav: d => { S.view = d.v; S.modal = null; S.help = false; S.drawer = false; S.advMenu = false; S.q = ''; if (W && G.Guide) G.Guide.visit(W, d.v); window.scrollTo(0, 0); render(); },
    sim: d => simulate(d.days ? { days: Number(d.days) } : { until: d.until }),
    adv: d => { const m = modes(W).find(x => x.k === d.k); if (!m) return; S.advMode = m.k; S.advMenu = false; if (m.nav) { S.view = m.nav; return render(); } requestAdvance(m.run); },
    'adv-menu': () => { S.advMenu = !S.advMenu; render(); },
    'adv-date': () => { if (!S.advDate) return; const base = new Date(G.Season.dateOf(W, 0) + 'T00:00:00Z'), tgt = new Date(S.advDate + 'T00:00:00Z'); const day = Math.round((tgt - base) / 864e5); if (day <= W.day) return UI.toast('오늘 이후 날짜를 고르세요.'); S.advMenu = false; requestAdvance({ days: day - W.day, stopOnEvents: true }); },
    'pc-run': () => { const run = S.precheck && S.precheck.run; S.precheck = null; if (run) simulate({ ...run, skipCheck: true }); },
    'pc-go': () => { const it = S.precheck && S.precheck.items; goPending(it && (it.find(x => x.decision) || it[0])); },
    'go-pending': d => { goPending(pending(W)[Number(d.i)]); },
    'set-precheck': (d, el) => { W.settings.precheck = el.checked; },
    'ap-ok': () => { const a = S.approve; S.approve = null; if (a && AC[a.a]) AC[a.a](a.d, null, null); else render(); },
    'ap-cancel': () => { S.approve = null; render(); },
    stop: () => { stopFlag = true; },
    drawer: () => { S.drawer = !S.drawer; render(); },
    theme: () => { applyTheme(isDark() ? 'light' : 'dark'); render(); },
    'gs-player': d => { S.q = ''; UI.openPlayer(d.id); },
    'gs-team': d => { S.q = ''; S.view = d.v === W.userTid ? 'roster' : 'world'; render(); },
    'close-modal': () => { S.modal = null; render(); },
    'close-modal-bg': (d, el, e) => { if (e.target === el) { S.modal = null; render(); } },
    player: d => { UI.openPlayer(d.id); },
  };
  UI.on = (name, fn) => { AC[name] = fn; };

  function bind() {
    document.addEventListener('click', e => {
      const el = e.target.closest('[data-a]');
      if (!el) { if (S.advMenu && !e.target.closest('.am')) { S.advMenu = false; render(); } return; }
      const a = el.dataset.a, fn = AC[a];
      if (!fn) return;
      if (el.tagName === 'A') e.preventDefault();
      if (W && APPROVE[a] && W.settings.approvals !== false) { let info = null; try { info = APPROVE[a](el.dataset); } catch (err) { info = null; } if (info) { S.approve = { a, d: { ...el.dataset }, info }; render(); return; } }
      fn(el.dataset, el, e);
    });
    document.addEventListener('change', e => {
      const el = e.target;
      if (el.dataset.aChange && AC[el.dataset.aChange]) return AC[el.dataset.aChange](el.dataset, el, e);
      if (el.dataset.bind) { setPath(el.dataset.bind, el.type === 'checkbox' ? el.checked : el.type === 'number' ? Number(el.value) : el.value); if (!el.dataset.lazy) render(); }
    });
    let tmr = null;
    document.addEventListener('input', e => {
      const el = e.target;
      if (el.dataset.bind && el.dataset.live) { setPath(el.dataset.bind, el.value); clearTimeout(tmr); tmr = setTimeout(render, 180); }
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (S.approve) { S.approve = null; return render(); } if (S.precheck) { S.precheck = null; return render(); } if (S.advMenu) { S.advMenu = false; return render(); } if (S.modal) { S.modal = null; return render(); } if (S.q) { S.q = ''; return render(); } if (S.drawer) { S.drawer = false; return render(); } }
      if (e.key === 'Enter' && e.target && e.target.id === 'talkIn') { e.preventDefault(); const b = document.querySelector('[data-a="talk-type"]'); if (b) b.click(); return; }
      if (UI.shortcut(e)) return; // v0.86: N / [ ] / ?
      if (e.key === '/' && W && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '')) { const q = document.getElementById('gq'); if (q) { e.preventDefault(); q.focus(); } }
    });
    AC.navsel = (d, el) => { S.view = el.value; S.help = false; if (W && G.Guide) G.Guide.visit(W, el.value); render(); };
  }
  function setPath(path, v) { const ks = path.split('.'); let o = S; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = v; if (path.startsWith('db.') && path !== 'db.page') S.db.page = 0; }
  UI.setPath = setPath;

  UI.boot = function () {
    applyTheme(prefTheme());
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
