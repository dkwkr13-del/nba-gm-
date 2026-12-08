// UI components (v0.80): the shared building blocks the views are assembled from. Each returns an HTML string and
// emits exactly the markup the views used to write by hand, so the stylesheet (ui/css/components.css) and the tests'
// selectors keep working. Text arguments are already-escaped HTML, as they were in the templates; pass user text
// through UI.esc first. Class lists use the design-system names: tones good / bad / warn / info / acc.
(function (G) {
  'use strict';
  const UI = G.UI = G.UI || {}; // v0.82: loaded before the shell (app.js) so it can use the components too
  const cls = (...xs) => xs.filter(Boolean).join(' ');
  const attrs = o => Object.entries(o || {}).filter(([, v]) => v != null && v !== false).map(([k, v]) => ` ${k}="${v}"`).join('');
  const C = UI.c = {
    // KPI tile: label, value, optional sub-line. o.cls → extra tile class, o.v → value class (e.g. 'err').
    // o.v === '' keeps the "v " spelling some screens had; s === undefined omits the sub-line.
    kpi(k, v, s, o = {}) {
      return `<div class="${cls('kpi', o.cls)}"><div class="k">${k}</div><div class="v${o.v != null ? ' ' + o.v : ''}">${v}</div>${s !== undefined ? `<div class="s">${s}</div>` : ''}</div>`;
    },
    kpis: (items, extra) => `<div class="${cls('kpis', extra)}">${items.join('')}</div>`,
    // Panel: title, body, o.note (muted header text), o.cls (extra class), o.tools (header controls after the note)
    panel(title, body, o = {}) {
      return `<section class="${cls('panel', o.cls)}"><header><h3>${title}</h3>${o.note != null ? `<span class="note">${o.note}</span>` : ''}${o.tools || ''}</header>${body}</section>`;
    },
    chip: (text, tone, extra) => `<span class="${cls('chip', tone, extra)}">${text}</span>`,
    // Button: label, action name, data attributes ({ id, v, … } → data-id …), o.variant pri|danger|ghost, o.size sm|big
    btn(label, act, data = {}, o = {}) {
      const d = Object.entries(data).filter(([, v]) => v != null).map(([k, v]) => ` data-${k}="${v}"`).join('');
      return `<button class="${cls('btn', o.size, o.variant, o.cls)}"${act ? ` data-a="${act}"` : ''}${d}${attrs(o.attrs)}${o.pressed != null ? ` aria-pressed="${o.pressed ? 'true' : 'false'}"` : ''}${o.disabled ? ' disabled' : ''}${o.title ? ` title="${o.title}"` : ''}>${label}</button>`;
    },
    // Icon button in the top bar: icon HTML, action, data attributes, o.title (tooltip), o.label (aria-label), o.badge (count), o.cls
    iconBtn(icon, act, data = {}, o = {}) {
      const d = Object.entries(data).map(([k, v]) => ` data-${k}="${v}"`).join('');
      return `<button class="${cls('iconbtn', o.cls)}" data-a="${act}"${d}${o.title ? ` title="${o.title}"` : ''}${o.label ? ` aria-label="${o.label}"` : ''}>${icon}${o.badge ? `<span class="dot">${o.badge > 99 ? '99+' : o.badge}</span>` : ''}</button>`;
    },
    // Segmented control: items [[value, label], …], the selected value, the action, and extra data attributes
    seg(items, on, act, data = {}) {
      const d = Object.entries(data).map(([k, v]) => ` data-${k}="${v}"`).join('');
      return `<div class="seg">${items.map(([v, l]) => `<button class="${on === v ? 'on' : ''}" data-a="${act}"${d} data-v="${v}">${l}</button>`).join('')}</div>`;
    },
    // Meter bar: 0–100 fill, optional tone class on the bar
    bar: (pct, tone) => `<div class="${cls('bar', tone)}"><i style="width:${pct}%"></i></div>`,
    callout: (body, tone) => `<div class="${cls('callout', tone)}">${body}</div>`,
    note: text => `<p class="note">${text}</p>`,
    // Table wrapper: head cells (strings; prefix 'n:' for a numeric column), body rows HTML, o.cls on the scroller
    table(head, rows, o = {}) {
      const th = head.map(h => h.startsWith('n:') ? `<th class="n">${h.slice(2)}</th>` : `<th>${h}</th>`).join('');
      return `<div class="${cls('tw', o.cls)}"><table><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table></div>`;
    },
    // v0.85 player-profile building blocks. src is a key of G.PlayerProfile.SRC (real/game/obs/staff/press); it is shown
    // as a small source mark so the reader knows how we know each fact.
    srcMark: src => src ? `<small class="src src-${src}" title="출처: ${(G.PlayerProfile && G.PlayerProfile.SRC[src]) || src}">${(G.PlayerProfile && G.PlayerProfile.SRC[src]) || src}</small>` : '',
    // fact grid: [{ label, v, sub?, src? }] (label/value/sub are escaped HTML)
    facts: (items, extra) => `<div class="${cls('prof', extra)}">${items.map(f => `<div><span>${f.label}${C.srcMark(f.src)}</span><b>${f.v}</b>${f.sub ? `<i>${f.sub}</i>` : ''}</div>`).join('')}</div>`,
    // tag row: [{ label, tone?, src? }] → chips with the source as a tooltip
    tags: items => `<div class="row wrap tags">${items.map(t => `<span class="${cls('chip', t.tone)}"${t.src ? ` title="${(G.PlayerProfile && G.PlayerProfile.SRC[t.src]) || t.src}"` : ''}>${t.label}</span>`).join('')}</div>`,
    // timeline: [{ when, text, kind?, src? }] oldest first
    timeline: (items, empty) => items.length ? `<ol class="tl">${items.map(e => `<li class="${cls('tl-i', e.kind && 'tl-' + e.kind)}"><span class="tl-w">${e.when}</span><span class="tl-t">${e.text}</span>${C.srcMark(e.src)}</li>`).join('')}</ol>` : `<p class="note">${empty || '기록 없음'}</p>`,
  };
  C.version = 2;
})(globalThis.NBAGM = globalThis.NBAGM || {});
