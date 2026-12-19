'use strict';
/* UI 컴포넌트 계층 + 상호작용 보조 (style.css의 디자인 토큰과 짝)
   ─ 컴포넌트: 문자열을 돌려주는 순수 헬퍼. 클래스·data-a 규약은 기존 화면·테스트와 동일하다.
       btn · card · kv · meter · empty · ptable(정렬되는 선수 표) · keysModal
   ─ 상호작용(render 직후 app.js가 uiAfterRender 호출): 되돌아가기 기록(화면·탭·스크롤), 키보드 단축키, 행 키보드 조작,
       포커스 복원, 모달 접근성(초점 가두기·원래 자리 복귀), 접힌 <details> 상태 유지, 표시 밀도(편안/촘촘, localStorage)
   ─ 정렬은 화면에 보이는 값(이름·포지션·나이·추정 OVR·성적·계약)만 쓴다. 숨은 값으로는 정렬하지 않는다.
   game.js 다음, app.js 앞에 로드. 게임 저장(G)에는 아무것도 쓰지 않는다. */

// ── 컴포넌트 ──
const attr = o => Object.entries(o || {}).filter(([, v]) => v != null && v !== false).map(([k, v]) => v === true ? k : `${k}="${esc(v)}"`).join(' ');
/* 버튼: btn('영입', 'sign', { v: p.id, k, s: 1, p: 1, g: 1, d: 1, dis: 1, title }) */
function btn(label, a, o = {}) {
  const cls = ['btn', o.s && 's', o.p && 'p', o.g && 'g', o.d && 'd', o.cls].filter(Boolean).join(' ');
  return `<button class="${cls}" ${attr({ 'data-a': a, 'data-v': o.v, 'data-k': o.k, 'data-s': o.sub, title: o.title, disabled: !!o.dis })}>${label}</button>`;
}
/* 카드: card('제목', 본문HTML, { right: '우측 보조', hl: 1, cls: '', mt: 3 }) */
function card(title, body, o = {}) {
  return `<div class="${['card', o.hl && 'hl', o.mt && 'mt-' + o.mt, o.cls].filter(Boolean).join(' ')}">${title != null ? `<h3>${title}${o.right != null ? `<span class="r">${o.right}</span>` : ''}</h3>` : ''}${body}</div>`;
}
/* 키-값 목록: kv([['로스터', '14명'], ['평균 나이', '27세']]) — 값은 이미 안전한 HTML */
const kv = pairs => `<div class="kv">${pairs.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}</div>`;
/* 게이지: meter('구단주 신뢰', 55) — 30 미만 빨강, 50 미만 금색 */
const meter = (label, v, o = {}) => `<div class="gauge"><span>${label}</span><div class="bar ${v < (o.red != null ? o.red : 30) ? 'red' : v < (o.gold != null ? o.gold : 50) ? 'gold' : ''}"><i style="width:${Math.max(0, Math.min(100, v))}%"></i></div><b>${Math.round(v)}</b></div>`;
const empty = t => `<div class="scrow empty">${t}</div>`;

/* 정렬되는 선수 표: ptable('roster', 선수목록, p => `<td>…행 끝 칸…</td>`, { head: '<th></th>', def: null })
   열 키는 화면에 보이는 값만. 같은 표(id)의 정렬 상태는 UI.sort에 남아 다시 그려도 유지된다. 한 번 더 누르면 반대, 세 번째는 기본 순서. */
const PT_COLS = [
  ['name', '이름', '', p => p.name], ['pos', '포지션', '', p => posKo(p)], ['age', '나이', 'r', p => p.age], ['ovr', 'OVR', 'r', p => obsV(p)],
  [null, '', 'hm'], ['arch', '아키타입', 'hm', p => ARCH_KO[p.arch] || p.arch], ['pts', 'PTS', 'r hm', p => p.ss && p.ss.g ? p.ss.pts / p.ss.g : -1],   /* hm: 좁은 화면에서 숨김 */
  ['rb', 'REB/AST', 'r hm', p => p.ss && p.ss.g ? (p.ss.reb + p.ss.ast) / p.ss.g : -1], ['sal', '계약', 'r', p => p.sal], [null, '라벨', '']];
function ptable(id, list, extra = () => '', o = {}) {
  UI.sort = UI.sort || {}; const st = UI.sort[id], col = st && PT_COLS.find(c => c[0] === st.k);
  let L = list.slice(); if (col) L.sort((a, b) => { const x = col[3](a), y = col[3](b); return (typeof x === 'string' ? x.localeCompare(y, 'ko') : x - y) * (st.dir === 'desc' ? -1 : 1); });
  const th = PT_COLS.map(([k, l, c]) => { if (!k) return `<th class="${c}">${l}</th>`; const on = st && st.k === k;
    return `<th class="${[c, on && st.dir].filter(Boolean).join(' ')}" data-sort data-a="sort" data-v="${id}" data-k="${k}" tabindex="0" aria-sort="${on ? (st.dir === 'asc' ? 'ascending' : 'descending') : 'none'}">${l}</th>`; }).join('');
  const msort = `<div class="ptsort"><select data-a="ptsort" data-v="${id}" aria-label="정렬">${[['', '기본 순서']].concat(PT_COLS.filter(c => c[0] && c[3]).map(c => [c[0], c[1] + (c[0] === 'name' || c[0] === 'pos' || c[0] === 'arch' ? ' 순' : ' 높은 순')])).map(([k, l]) => `<option value="${k}" ${(st ? st.k : '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  return `${msort}<div class="scroll"><table class="mrows" data-table="${id}"><tr>${th}${o.head != null ? o.head : '<th></th>'}</tr>${L.map(p => pRow(p, extra(p))).join('')}</table></div>`;
}
function sortClick(id, k) {
  UI.sort = UI.sort || {}; const s = UI.sort[id];
  if (!s || s.k !== k) UI.sort[id] = { k, dir: k === 'name' || k === 'pos' || k === 'arch' ? 'asc' : 'desc' };   // 숫자는 큰 것부터, 글자는 가나다 순
  else if (s.dir === 'desc' && !(k === 'name' || k === 'pos' || k === 'arch')) UI.sort[id] = { k, dir: 'asc' }; else if (s.dir === 'asc' && (k === 'name' || k === 'pos' || k === 'arch')) UI.sort[id] = { k, dir: 'desc' }; else delete UI.sort[id];
}


// ── 선수 목록 필터·검색(상태는 UI.flt[키]에 남아 화면을 오가도 유지, 게임 저장 아님) ──
// 포지션·이름·나이대·정렬은 화면에 보이는 값만 쓴다. 키: 'fa'(FA 시장), 'tm'(트레이드 우리), 'tt'(트레이드 상대)
const FPOS = [['', '전체'], ['G', '가드'], ['F', '포워드'], ['C', '센터']];
const FAGE = [['', '나이 전체'], ['y', '24세 이하'], ['m', '25–29세'], ['o', '30세 이상']];
const FSORT = [['', 'OVR 순'], ['age', '어린 순'], ['sal', '연봉 높은 순'], ['name', '이름 순']];
const fget = k => (UI.flt[k] = UI.flt[k] || { pos: '', q: '', age: '', sort: '' });
const fActive = f => !!(f.pos || f.q.trim() || f.age);
function fMatch(p, f) {
  const pos = String(posKo(p)); if (f.pos === 'G' && !/G/.test(pos)) return false; if (f.pos === 'F' && !/F/.test(pos)) return false; if (f.pos === 'C' && !/C/.test(pos)) return false;
  if (f.age === 'y' && p.age > 24) return false; if (f.age === 'm' && (p.age < 25 || p.age > 29)) return false; if (f.age === 'o' && p.age < 30) return false;
  const q = f.q.trim().toLowerCase(); return !q || p.name.toLowerCase().includes(q);
}
/* 필터를 적용한 목록. keep: 항상 보여 줄 선수 id(이미 고른 선수가 필터 때문에 사라지지 않게) */
function fApply(k, list, keep = []) {
  const f = fget(k); let L = list.filter(p => fMatch(p, f) || keep.includes(p.id));
  if (f.sort === 'age') L = L.slice().sort((a, b) => a.age - b.age || b.est - a.est); else if (f.sort === 'sal') L = L.slice().sort((a, b) => b.sal - a.sal); else if (f.sort === 'name') L = L.slice().sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  return L;
}
function filterBar(k, o = {}) {
  const f = fget(k);
  return `<div class="fbar">${FPOS.map(([v, l]) => `<button class="fchip ${f.pos === v ? 'on' : ''}" data-a="fpos" data-v="${k}" data-k="${v}" aria-pressed="${f.pos === v}">${l}</button>`).join('')}
  <select data-a="fsel" data-v="${k}" data-k="age" aria-label="나이대">${FAGE.map(([v, l]) => `<option value="${v}" ${f.age === v ? 'selected' : ''}>${l}</option>`).join('')}</select>
  ${o.sort ? `<select data-a="fsel" data-v="${k}" data-k="sort" aria-label="정렬">${FSORT.map(([v, l]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
  <input type="text" data-a="fq" data-v="${k}" placeholder="이름 검색" value="${esc(f.q)}" aria-label="이름 검색">${fActive(f) || f.sort ? btn('지우기', 'fclear', { s: 1, v: k }) : ''}</div>`;
}

// ── 단축키 도움말 ──
const SHORTCUTS = [['N', '다음 진행(상단 진행 버튼과 같음)'], ['1 … 9, 0', '홈·소식함·선수단·경기 운영·트레이드·영입·스카우트·리그·재정·구단주'], [',', '저장·설정'], ['Alt + ←', '이전 화면으로 (탭·스크롤 위치 복원)'],
  ['↑ ↓', '표에서 행 이동 · Enter 또는 Space로 열기'], ['Esc', '창 닫기'], ['D', '표시 밀도 전환(편안 ↔ 촘촘)'], ['?', '이 도움말']];
function keysModal() {
  return `<div class="modal" role="dialog" aria-modal="true" aria-label="단축키"><h2>단축키</h2><div class="k">입력칸에 글자를 치는 중에는 작동하지 않습니다.</div>
  <div class="keys mt-3">${SHORTCUTS.map(([k, d]) => `<kbd>${k}</kbd><span>${d}</span>`).join('')}</div>
  <div class="mt-3 small muted">표시 밀도: <b>${uiDense() ? '촘촘' : '편안'}</b> ${btn('전환', 'density', { s: 1 })}</div>
  <div class="row">${btn('닫기', 'close', { p: 1 })}</div></div>`;
}

// ── 표시 밀도 ──
const uiDense = () => document.body.classList.contains('dense');
function setDense(on) { document.body.classList.toggle('dense', !!on); try { localStorage.setItem('nbagm_density', on ? 'dense' : 'comfort'); } catch (e) { /* 저장소 없음: 이번 접속에만 적용 */ } }
try { if (localStorage.getItem('nbagm_density') === 'dense') document.body.classList.add('dense'); } catch (e) { /* noop */ }

// ── 되돌아가기 ──
/* UI.hist·UI.sort는 app.js의 UI 객체에서 초기화 */
function histPush(next) {
  if (!UI.started || !G || UI.page === next) return; const m = document.querySelector('.main');
  UI.hist.push({ page: UI.page, sub: UI.tab[UI.page], y: m ? m.scrollTop : 0 }); if (UI.hist.length > 30) UI.hist.shift();
}
function uiBack() {
  const h = UI.hist.pop(); if (!h) return false; UI.page = h.page; if (h.sub) UI.tab[h.page] = h.sub; UI.menu = false; render();
  const m = document.querySelector('.main'); if (m) m.scrollTop = h.y; return true;
}

// ── 포커스·접근성: render 직전/직후 ──
const NAV_KEYS = ['home', 'inbox', 'roster', 'ops', 'trade', 'market', 'scout', 'league', 'finance', 'owner'];
function focusKey(el) {
  if (!el || el === document.body || !el.closest || !el.closest('#app')) return null; const d = el.dataset || {};
  if (d.a) return `[data-a="${CSS.escape(d.a)}"]${d.v != null ? `[data-v="${CSS.escape(d.v)}"]` : ''}${d.k != null ? `[data-k="${CSS.escape(d.k)}"]` : ''}`; return null;
}
function uiBeforeRender() {
  const ae = document.activeElement, txt = ae && ae.tagName === 'INPUT' && ae.type === 'text' && ae.dataset.a, key = txt || !['INPUT', 'TEXTAREA'].includes(ae && ae.tagName) ? focusKey(ae) : null;   /* data-a 있는 검색칸은 글자 치는 중에도 포커스·커서 유지 */
  const det = [...document.querySelectorAll('#app details')].map(d => d.open), had = !!document.querySelector('#modal .modal');
  UI._r = { key, sel: txt ? [ae.selectionStart, ae.selectionEnd] : null, det, page: UI.page, had, opener: had ? UI._openerKey : focusKey(ae) };
}
function uiAfterRender() {
  const r = UI._r || {}; UI._r = null; if (!UI.started || !G) return;
  // 접힌 <details> 상태 유지(같은 화면 안에서만, 순서 기준)
  if (r.det && r.page === UI.page) document.querySelectorAll('#app details').forEach((d, i) => { if (r.det[i]) d.open = true; });
  // 표 행·헤더를 키보드로 쓸 수 있게
  document.querySelectorAll('#app tr.clk[data-a], #app th[data-a]').forEach(el => { if (!el.hasAttribute('tabindex')) el.tabIndex = 0; });
  document.querySelectorAll('#app .nav').forEach(el => { el.setAttribute('aria-current', el.classList.contains('on') ? 'page' : 'false'); });
  document.querySelectorAll('#app .ibtn[title]').forEach(el => el.setAttribute('aria-label', el.title));
  const mdl = document.querySelector('#modal .modal');
  if (mdl) {
    mdl.setAttribute('role', 'dialog'); mdl.setAttribute('aria-modal', 'true'); const h = mdl.querySelector('h2'); if (h && !mdl.hasAttribute('aria-label')) mdl.setAttribute('aria-label', h.textContent);
    if (!r.had) { UI._openerKey = r.opener; const f = mdl.querySelector('input:not([type=hidden]),button,select,textarea'); if (f && !mdl.contains(document.activeElement)) f.focus(); }
  } else if (r.had) { const k = UI._openerKey; UI._openerKey = null; const t = k && document.querySelector('#app ' + k); if (t) t.focus({ preventScroll: true }); return; }
  // 방금 누른 버튼/행으로 포커스 복귀(전체 다시 그리기로 사라지므로)
  if (r.key && !mdl && !document.activeElement.closest('#app [data-a]')) { const t = document.querySelector('#app ' + r.key); if (t) { t.focus({ preventScroll: true }); if (r.sel && t.setSelectionRange) t.setSelectionRange(r.sel[0], r.sel[1]); } }
}

// ── 키보드 ──
const typing = el => el && (['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || el.isContentEditable);
document.addEventListener('keydown', e => {
  if (!UI.started || !G || e.defaultPrevented) return; const el = e.target;
  // 모달 안에서 Tab이 밖으로 나가지 않게
  if (e.key === 'Tab') { const m = document.querySelector('#modal .modal'); if (m) { const f = [...m.querySelectorAll('button,input,select,textarea,[tabindex="0"],a[href]')].filter(x => !x.disabled && x.offsetParent); if (f.length) { const i = f.indexOf(document.activeElement); if (e.shiftKey && i <= 0) { f[f.length - 1].focus(); e.preventDefault(); } else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { f[0].focus(); e.preventDefault(); } } } return; }
  // 행·헤더·카드: Enter/Space로 누르기, 위아래로 이동
  if ((e.key === 'Enter' || e.key === ' ') && el.dataset && el.dataset.a && !['BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'A'].includes(el.tagName)) { e.preventDefault(); el.click(); return; }
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && el.tagName === 'TR' && el.classList.contains('clk')) { const rows = [...el.parentElement.querySelectorAll('tr.clk')], i = rows.indexOf(el), n = rows[i + (e.key === 'ArrowDown' ? 1 : -1)]; if (n) { n.focus(); e.preventDefault(); } return; }
  if (typing(el) || e.ctrlKey || e.metaKey) return;
  if (e.altKey) { if (e.key === 'ArrowLeft' && !UI.modal && uiBack()) e.preventDefault(); return; }
  if (UI.modal || UI.anim) { if (e.key === '?' && !UI.modal) { UI.modal = { t: 'keys' }; render(); } return; }
  const k = e.key;
  if (k === '?') { UI.modal = { t: 'keys' }; render(); e.preventDefault(); }
  else if (/^[0-9]$/.test(k)) { const p = NAV_KEYS[k === '0' ? 9 : +k - 1]; if (p) { go(p); e.preventDefault(); } }
  else if (k === ',') { go('system'); e.preventDefault(); }
  else if (k === 'n' || k === 'N') { const b = document.querySelector('.adv button[data-a=advance]'); if (b && !G.over) { b.click(); e.preventDefault(); } }
  else if (k === 'd' || k === 'D') { setDense(!uiDense()); toast('표시 밀도: ' + (uiDense() ? '촘촘' : '편안')); e.preventDefault(); }
});

/* ── 화면 그리기 격리 (2026-12-15, 엔진·화면 분리) ──
   화면은 게임 상태(G)와 난수를 읽기만 한다. 그리는 동안 G를 덧칠 프록시로 바꿔, 화면 코드가 게으른 초기화·캐시로 G에 쓰는 것은
   덧칠(overlay)에만 남기고 끝나면 버린다. 난수 상태(RNG.s)도 되돌린다. → 어떤 화면을 언제 몇 번 열어도 시뮬레이션 결과는 같다
   (예전: FA 시장을 열면 요구액 추첨에 난수를 써 그 뒤 시즌이 바뀌었고, 홈을 처음 그린 시점에 따라 코치진이 달라졌다).
   사용자 행동으로 남겨야 하는 것(읽음 표시·점검 체크)은 그리기 밖의 조작 처리(app.js uiNoteView)에서 쓴다. */
let VIEW_SB = 0, VIEW_LEAK = 0, VIEW_LEAK_THROW = false, VIEW_REAL = null;   /* 격리가 끝난 뒤에도 남은 대리 객체를 쓰면 진짜 객체로 그대로 넘기고 센다(테스트는 0이어야 한다) */
const viewRealG = () => VIEW_REAL || G;   /* 격리 안에서도 진짜 리그 객체(화면 전용 숫자 캐시의 열쇠로만 쓴다 — 읽거나 쓰지 말 것) */
function viewSandbox(fn) {
  if (VIEW_SB || typeof G === 'undefined' || !G || typeof G !== 'object') return fn();
  const real = G, rs = RNG.s, PX = new WeakMap(), st = { live: true };
  const dead = () => { VIEW_LEAK++; if (VIEW_LEAK_THROW) throw new Error('view proxy used after render'); };
  const wrap = o => {
    if (o === null || typeof o !== 'object') return o; let p = PX.get(o); if (p) return p;
    const ov = new Map(), del = new Set();
    p = new Proxy(o, {
      get(t, k) { if (!st.live) { dead(); return t[k]; } if (ov.has(k)) return ov.get(k); if (del.has(k)) return undefined; const v = t[k]; return v !== null && typeof v === 'object' ? wrap(v) : v; },
      set(t, k, v) { if (!st.live) { dead(); t[k] = v; return true; } del.delete(k); ov.set(k, v); return true; },
      has(t, k) { if (!st.live) { dead(); return k in t; } return ov.has(k) || (!del.has(k) && k in t); },
      deleteProperty(t, k) { if (!st.live) { dead(); return delete t[k]; } if (Array.isArray(t) && k === 'length') return false; ov.delete(k); del.add(k); return true; },
      ownKeys(t) { if (!st.live) { dead(); return Reflect.ownKeys(t); } const ks = Reflect.ownKeys(t).filter(k => !del.has(k)); for (const k of ov.keys()) if (!ks.includes(k)) ks.push(k); return ks; },
      getOwnPropertyDescriptor(t, k) {
        const d = Reflect.getOwnPropertyDescriptor(t, k); if (!st.live) { dead(); return d; }
        if (ov.has(k)) return { value: ov.get(k), writable: true, enumerable: d ? d.enumerable : true, configurable: d ? d.configurable : true };
        if (del.has(k)) return undefined; if (d && 'value' in d && d.value !== null && typeof d.value === 'object') d.value = wrap(d.value); return d;
      },
      defineProperty(t, k, d) { if (!st.live) { dead(); return Reflect.defineProperty(t, k, d); } del.delete(k); ov.set(k, d.value); return true; }
    });
    PX.set(o, p); return p;
  };
  /* 계산 캐시는 리그(G)별로 쌓이는데, 격리 안에서는 G가 대리 객체라 따로 계산된다 — 끝나면 엔진 쪽 캐시를 그대로 되돌린다(화면을 봐도 엔진 계산 순서·부수 효과가 같게) */
  const keep = [MK_CACHE, ACH, AIV_MEMO, MT_MEMO_CUR], kc = viewCacheSnap();
  VIEW_SB = 1; VIEW_REAL = real; G = wrap(real);
  try { return fn(); } finally { st.live = false; G = real; RNG.s = rs; VIEW_SB = 0; [MK_CACHE, ACH, AIV_MEMO, MT_MEMO_CUR] = keep; viewCacheLoad(kc); VIEW_REAL = null; }
}
/* 엔진 계산 캐시 2차(2026-12-19 분리 점검): 12-15 뒤에 생긴 캐시도 그리기 전 상태로 되돌린다.
   - 역대 기록 순위표(AT_BC)는 한 해에 한 번 만든다 → 화면이 먼저 만들면(예: 프리시즌 선수 카드) 엔진이 시즌 첫날 만드는 마일스톤 감시 목록(S.atw)이 달라졌다
   - 대학 시즌(CLS·CLP)은 만든 시점의 후보 능력치로 계산되고, 그리기 중에 만들면 대리 객체가 남아 다음 그리기·엔진이 끝난 대리 객체를 썼다
   - 나머지(AT_C·PST_M·OLS·LB·PRICE_C)는 값이 같아도 대리 객체가 남거나 엔진 쪽 캐시를 매번 버리게 해 함께 되돌린다 */
function viewCacheSnap() {
  return { atc: AT_C, atbc: AT_BC && { ck: AT_BC.ck, m: Object.assign({}, AT_BC.m) }, pst: PST_M && { g: PST_M.g, k: PST_M.k, m: new Map(PST_M.m) },
    cls: CLS, clsM: CLS && Object.assign({}, CLS.memo), clp: CLP, clpM: CLP && Object.assign({}, CLP.memo), ols: Object.assign({}, OLS), olsM: OLS.memo && Object.assign({}, OLS.memo),
    lb: LB, pc: PRICE_C && { k: PRICE_C.k, a: PRICE_C.a.slice() } };
}
function viewCacheLoad(s) {
  AT_C = s.atc; AT_BC = s.atbc; PST_M = s.pst; CLS = s.cls; if (CLS) CLS.memo = s.clsM; CLP = s.clp; if (CLP) CLP.memo = s.clpM;
  OLS = s.ols; if (s.olsM) OLS.memo = s.olsM; else delete OLS.memo; LB = s.lb; PRICE_C = s.pc;
}

/* ── 공통 부품 2차(2026-12-19 디자인 시스템 리팩토링) ──
   선수 카드부터 쓰는 부품. 모두 문자열을 돌려주는 순수 함수이고 게임 상태를 읽기만 한다.
   gradeChip · gradeTxt · statRow · panel · tabBar · dataTable · badge · summaryHeader · chipRow · tiles */
/* 등급 칩: 화면 값 v(25~99) ± sd → 범위(예 B~B+), 색은 가운데 값의 등급 글자(A~F) */
const grKey = l => { const c = String(l || 'F')[0]; return 'ABCD'.includes(c) ? c : 'F'; };
const gradeChip = (v, sd = 0, o = {}) => `<b class="gchip g-${grKey(grL(v))}${o.cls ? ' ' + o.cls : ''}">${grR(v - sd, v + sd)}</b>`;
/* 이미 만든 등급 글(범위)에 색만: gradeTxt('B~B+', 중심 등급 글자) */
const gradeTxt = (txt, center, o = {}) => `<b class="gchip g-${grKey(center || txt)}${o.cls ? ' ' + o.cls : ''}">${txt}</b>`;
/* 능력치 줄: 이름은 왼쪽, 값은 오른쪽 정렬 */
const statRow = (label, val, o = {}) => `<div class="srow${o.cls ? ' ' + o.cls : ''}"><span>${label}</span>${/^<b class="gchip[^>]*>[^<]*<\/b>$/.test(val) ? val : `<span class="sv">${val}</span>`}</div>`;   /* 값은 한 덩어리로(여러 요소면 감싼다) */
/* 구역 패널: panel('제목', 본문, { right: '보조 글', fold: 1, open: 1, cls, mt }) — 접기(fold)는 <details> */
function panel(title, body, o = {}) {
  const cls = ['card', 'pnl', o.mt !== 0 && 'mt-' + (o.mt || 10), o.cls].filter(Boolean).join(' '), right = o.right != null ? `<span class="pnl-r">${o.right}</span>` : '';
  if (o.fold) return `<details class="${cls}"${o.open === false ? '' : ' open'}><summary class="pnl-h"><b>${title}</b>${right}</summary><div class="pnl-b">${body}</div></details>`;
  return `<section class="${cls}">${title != null ? `<h3 class="pnl-h"><b>${title}</b>${right}</h3>` : ''}<div class="pnl-b">${body}</div></section>`;
}
/* 탭 줄: tabBar([[키, 이름]], 현재 키, 'data-a 이름', { cls }) — 폰에서는 옆으로 밀린다 */
const tabBar = (items, cur, act, o = {}) => `<div class="tbar${o.cls ? ' ' + o.cls : ''}" role="tablist">${items.map(([k, l]) => `<button role="tab" class="${k === cur ? 'on' : ''}" aria-selected="${k === cur}" data-a="${act}" data-v="${k}">${l}</button>`).join('')}</div>`;
/* 데이터 표: dataTable([[머리글, 'r']], 줄 HTML 배열, { minW: 720, sticky: 1, cls }) — 첫 칸 고정, 좁으면 가로 스크롤 */
const dataTable = (head, rows, o = {}) => `<div class="dtbl${o.sticky ? ' sticky1' : ''}${o.cls ? ' ' + o.cls : ''}"><table${o.minW ? ` style="min-width:${o.minW}px"` : ''}><tr>${head.map(([l, c]) => `<th${c ? ` class="${c}"` : ''}>${l}</th>`).join('')}</tr>${rows.join('')}</table></div>`;
/* 배지: badge('확인', 'good'|'warn'|'bad'|'gold'|'') */
const badge = (t, tone = '') => `<span class="badge${tone ? ' b-' + tone : ''}">${t}</span>`;
/* 요약 머리: summaryHeader({ logo, kicker, title, sub, extra, chips: [] }) */
const summaryHeader = o => `<div class="shead">${o.logo || ''}<div class="shead-id">${o.kicker ? `<div class="shead-k">${o.kicker}</div>` : ''}<h2>${o.title}${o.sub ? ` <span class="shead-sub">${o.sub}</span>` : ''}</h2>${o.extra ? `<div class="shead-x">${o.extra}</div>` : ''}</div></div>${o.chips && o.chips.length ? chipRow(o.chips) : ''}`;
/* 요약 칩 줄: chipRow(['OVR …', '…']) */
const chipRow = L => `<div class="schips">${L.filter(Boolean).map(x => `<span class="schip">${x}</span>`).join('')}</div>`;
/* 숫자 칸: tiles([['사용률', '25%']]) */
const tiles = L => `<div class="tiles">${L.map(([k, v]) => `<div class="tile"><span>${k}</span><b>${v}</b></div>`).join('')}</div>`;
