// Visual identity (v0.32): procedural team marks, fictional person avatars, and a small stroke icon set.
// Everything is generated from stable hashes — no real logos or photos are used.
(function (G) {
  'use strict';
  const UI = G.UI = G.UI || {};
  const h = (...k) => G.hash01('art', ...k);
  // Team palettes: [primary, secondary, ink-on-primary]. Assigned by hash, so marks are original, not real team logos.
  const PAL = [['#b3263a', '#f2c14e', '#fff'], ['#1f4e9c', '#e8eef7', '#fff'], ['#0f7a5c', '#d9e9e1', '#fff'], ['#5b2a86', '#f4b942', '#fff'], ['#c2571a', '#1d2a35', '#fff'], ['#1b2733', '#e24b3c', '#fff'],
    ['#0b6e99', '#f5d547', '#fff'], ['#8c1c13', '#e9d8a6', '#fff'], ['#2f6f3e', '#f0c808', '#fff'], ['#3d348b', '#e6e1ff', '#fff'], ['#d1495b', '#00798c', '#fff'], ['#14213d', '#fca311', '#fff'],
    ['#006d77', '#ffddd2', '#fff'], ['#7a1e48', '#f7b2ad', '#fff'], ['#4a4e69', '#c9ada7', '#fff'], ['#bc4b51', '#f4e285', '#fff'], ['#25587a', '#9bd1e5', '#fff'], ['#5c3d2e', '#e0c097', '#fff']];
  function colors(tid) { return PAL[Math.floor(h('team', tid) * PAL.length)]; }
  function mark(tid, size = 32, abbr) {
    const [p, s, ink] = colors(tid), t = String(abbr || tid || '?').slice(0, 3);
    const shape = Math.floor(h('shape', tid) * 3);
    const body = shape === 0 ? `<path d="M20 2 L36 7 V20 C36 30 29 36 20 39 C11 36 4 30 4 20 V7 Z" fill="${p}"/><path d="M6.2 30 H33.8" stroke="${s}" stroke-width="3"/>`
      : shape === 1 ? `<circle cx="20" cy="20" r="18" fill="${p}"/><circle cx="20" cy="20" r="14.5" fill="none" stroke="${s}" stroke-width="2.2"/>`
        : `<rect x="3" y="3" width="34" height="34" rx="9" fill="${p}"/><path d="M3 29 H37 V30 C37 34 34 37 30 37 H10 C6 37 3 34 3 30 Z" fill="${s}"/>`;
    return `<svg class="mark" width="${size}" height="${size}" viewBox="0 0 40 40" role="img" aria-label="${t}">${body}<text x="20" y="${shape === 2 ? 23 : 25}" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="${t.length > 2 ? 12.5 : 15}" fill="${ink}" letter-spacing=".5">${t}</text></svg>`;
  }
  // Fictional avatar. kind: 'player' | 'staff' | 'owner' | 'media' | 'agent'. tid tints the jersey for players.
  const SKIN = ['#f5d0b5', '#e9b896', '#d39a6f', '#b07850', '#8a5a3b', '#5e3b26'];
  const HAIR = ['#1d1a18', '#3a2a1e', '#5a3d25', '#8b6b47', '#c9a36a', '#9a9a9a', '#2b2b2b'];
  function avatar(key, opts = {}) {
    const size = opts.size || 40, r = k => h('av', key, k);
    const skin = SKIN[Math.floor(r('s') * SKIN.length)], hair = (opts.kind === 'owner' && r('g') < .6) ? '#b9b9b9' : HAIR[Math.floor(r('h') * HAIR.length)];
    const style = Math.floor(r('hs') * 6), fem = opts.fem != null ? opts.fem : r('f') < (opts.kind === 'player' ? 0 : 0.4);
    const bg = opts.bg || ['#dfe7ee', '#e8e1d8', '#dbe8df', '#e6dde9', '#e9e4d6'][Math.floor(r('bg') * 5)];
    const shirt = opts.kind === 'player' && opts.tid ? colors(opts.tid)[0] : opts.kind === 'media' ? '#2f5d8a' : opts.kind === 'agent' ? '#3a3f47' : '#2e3440';
    const collar = opts.kind === 'player' ? `<path d="M15 33 L20 37 L25 33" fill="none" stroke="#fff" stroke-width="1.6"/>` : `<path d="M16 32 L20 38 L24 32" fill="#f3f3f3"/><path d="M19.2 34 L20 40 L20.8 34 Z" fill="${opts.kind === 'owner' ? '#8c1c13' : '#456'}"/>`;
    const hairPath = fem ? [`<path d="M9 19 C9 8 31 8 31 19 L31 27 C28 22 12 22 9 27 Z" fill="${hair}"/>`, `<path d="M10 18 C10 8 30 8 30 18 L30 30 L26 30 L27 18 L13 18 L14 30 L10 30 Z" fill="${hair}"/>`, `<circle cx="20" cy="9" r="5" fill="${hair}"/><path d="M10 18 C10 9 30 9 30 18 C26 14 14 14 10 18 Z" fill="${hair}"/>`][style % 3]
      : [`<path d="M11 16 C11 8 29 8 29 16 C26 12 14 12 11 16 Z" fill="${hair}"/>`, `<path d="M11.5 15 C12 10 28 10 28.5 15 C25 13.5 15 13.5 11.5 15 Z" fill="${hair}" opacity=".85"/>`,
        `<g fill="${hair}"><circle cx="13" cy="13" r="3.2"/><circle cx="17" cy="10.5" r="3.4"/><circle cx="21.5" cy="10" r="3.4"/><circle cx="26" cy="12" r="3.2"/><circle cx="28" cy="15.5" r="2.6"/><circle cx="11.5" cy="16" r="2.4"/></g>`,
        '', `<path d="M11 17 C10 8 30 8 29 17 L27 14 L13 14 Z" fill="${hair}"/>`, `<path d="M11 15 C12 9 28 9 29 15 Z" fill="${hair}"/><rect x="11" y="13" width="18" height="2.5" rx="1" fill="${hair}"/>`][style];
    const beard = !fem && r('b') < 0.28 ? `<path d="M13 22 C13 30 27 30 27 22 C25 26 15 26 13 22 Z" fill="${hair}" opacity=".9"/>` : '';
    const glasses = r('gl') < (opts.kind === 'staff' || opts.kind === 'media' ? 0.35 : 0.08) ? `<g fill="none" stroke="#2b2b2b" stroke-width=".9"><circle cx="16.5" cy="19" r="2.6"/><circle cx="23.5" cy="19" r="2.6"/><path d="M19.1 19 H20.9"/></g>` : '';
    const mouth = r('m') < 0.55 ? `<path d="M17.5 25 C19 26.4 21 26.4 22.5 25" fill="none" stroke="#6b3a2a" stroke-width="1" stroke-linecap="round"/>` : `<path d="M17.8 25.4 H22.2" stroke="#6b3a2a" stroke-width="1" stroke-linecap="round"/>`;
    return `<svg class="avatar" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true"><rect width="40" height="40" rx="9" fill="${bg}"/>
      <path d="M5 40 C6 33 12 31 20 31 C28 31 34 33 35 40 Z" fill="${shirt}"/>${collar}
      <rect x="17" y="26" width="6" height="6" fill="${skin}"/><ellipse cx="10.6" cy="20" rx="1.8" ry="2.6" fill="${skin}"/><ellipse cx="29.4" cy="20" rx="1.8" ry="2.6" fill="${skin}"/>
      <ellipse cx="20" cy="19" rx="9" ry="10.2" fill="${skin}"/>${beard}${hairPath}
      <path d="M15 16.6 H18 M22 16.6 H25" stroke="${hair}" stroke-width="1.1" stroke-linecap="round"/><circle cx="16.5" cy="19.2" r="1.05" fill="#222"/><circle cx="23.5" cy="19.2" r="1.05" fill="#222"/>
      <path d="M20 19.8 L19.2 22.8 H20.8" fill="none" stroke="#00000033" stroke-width=".9"/>${mouth}${glasses}</svg>`;
  }
  // Stroke icons (24×24)
  const I = {
    home: 'M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', mail: 'M3 6h18v12H3z M3 7l9 6 9-6', users: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M2 21c0-4 3-6 7-6s7 2 7 6 M17 11a3 3 0 1 0 0-6 M22 20c0-3-2-5-5-5',
    crown: 'M3 8l4 4 5-7 5 7 4-4-2 11H5z', clipboard: 'M9 4h6v3H9z M7 5H5v16h14V5h-2 M8 12h8 M8 16h5', badge: 'M4 4h16v16H4z M9 10a3 3 0 1 0 6 0 3 3 0 0 0-6 0 M7 18c1-2 3-3 5-3s4 1 5 3',
    sprout: 'M12 21V11 M12 11C12 7 9 5 5 5c0 4 3 6 7 6z M12 13c0-3 3-5 7-5 0 3-3 5-7 5z', health: 'M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z', swap: 'M4 8h14l-3-3 M20 16H6l3 3',
    inbox: 'M3 13l3-8h12l3 8v6H3z M3 13h5l1 2h6l1-2h5', pen: 'M4 20l4-1 11-11-3-3L5 16z M14 6l3 3', dollar: 'M12 3v18 M16 7c-1-1.5-2.5-2-4-2-2.5 0-4 1.3-4 3s1.5 2.5 4 3 4 1.3 4 3-1.5 3-4 3c-2 0-3.5-.7-4.5-2',
    list: 'M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1', calendar: 'M4 5h16v16H4z M4 10h16 M9 3v4 M15 3v4', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M21 21l-5-5',
    columns: 'M4 4h7v16H4z M13 4h7v16h-7z', globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18', news: 'M4 5h13v15H6a2 2 0 0 1-2-2z M17 9h3v9a2 2 0 0 1-2 2 M7 9h7 M7 13h7 M7 16h4',
    book: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1z M12 6v14', briefcase: 'M3 8h18v12H3z M9 8V5h6v3 M3 13h18', log: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M19 12l2-1-1-3-2 .3-1.5-1.5.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L6.8 8.3 5 8 4 11l2 1v2l-2 1 1 3 2-.3 1.5 1.5-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.5-1.5 2 .3 1-3-2-1z',
    menu: 'M4 7h16 M4 12h16 M4 17h16', chevron: 'M6 9l6 6 6-6', play: 'M7 5l12 7-12 7z', forward: 'M5 6l7 6-7 6z M12 6l7 6-7 6z', x: 'M6 6l12 12 M18 6L6 18', check: 'M5 12l5 5 9-10', clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
    trophy: 'M8 4h8v5a4 4 0 0 1-8 0z M8 6H5c0 3 1 4 3 4 M16 6h3c0 3-1 4-3 4 M12 13v4 M8 20h8 M10 17h4', sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 2v2 M12 20v2 M4 12H2 M22 12h-2 M5 5l1.5 1.5 M17.5 17.5 19 19 M5 19l1.5-1.5 M17.5 6.5 19 5',
    moon: 'M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z',
  };
  function icon(name, size = 18) { const d = I[name] || I.list; return `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`; }
  UI.art = { colors, mark, avatar, icon, PAL };
})(globalThis.NBAGM = globalThis.NBAGM || {});
