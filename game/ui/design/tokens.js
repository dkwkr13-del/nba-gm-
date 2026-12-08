// Design tokens — the single source for every colour, space, radius, type size and layer in the UI (v0.80).
// tools/build.js turns this into CSS custom properties: `base` + `light` on :root, `dark` both for the system dark
// preference (unless the user picked light) and for the explicit dark toggle. Before v0.80 the dark set was written
// out twice by hand in style.css. Names keep the pre-v0.80 spellings (--bg, --r, --r-lg …) so no rule had to change
// meaning; scale tokens (--sp-*, --fs-*, --fd-*, --r-*) were added and the stylesheet now uses them instead of raw px.
'use strict';
const space = { 1: 2, 2: 4, 3: 6, 4: 8, 5: 10, 6: 12, 7: 14, 8: 16, 9: 18, 10: 20, 12: 24 }; // --sp-N (px)
// text sizes in use (px). 12 steps is more than a design system should have; folding them is a visible change and is
// left for a design pass (see DEVLOG v0.80). Display sizes (headings, numbers) are a separate scale.
const text = { 1: 10, 2: 10.5, 3: 11, 4: 11.5, 5: 12, 6: 12.5, 7: 13, 8: 13.5, 9: 14, 10: 14.5, 11: 15, 12: 16 }; // --fs-N
const display = { 1: 17, 2: 18, 3: 19, 4: 20, 5: 21, 6: 22, 7: 26, 8: 28, 9: 30, 10: 34, 11: 46 }; // --fd-N
const radius = { xs: 2, sm: 6, '': 8, md: 10, lg: 12, badge: 9, pill: 999 }; // --r-xs … --r (8) … --r-pill
const base = {
  'font-body': '"IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif',
  'font-display': '"Barlow Condensed", "Arial Narrow", "IBM Plex Sans KR", sans-serif',
  team: '#34404a', // replaced at runtime with the user team's colour
  // fixed colours that do not change with the theme (they sit on the team-tinted bar or are alert badges)
  'on-team': '#fff', 'team-shade': '#07090b',
  // categorical palette for stacked bars (fixed across themes)
  'cat-0': '#2a66a8', 'cat-1': '#3c84c9', 'cat-2': '#1d8f4e', 'cat-3': '#42ab6f', 'cat-4': '#a86a12', 'cat-5': '#c98a2e', 'cat-6': '#8a9099', 'cat-7': '#c23b33',
  notify: '#e5484d', 'notify-ink': '#fff', stop: '#d9534f',
  // stacking order
  'z-sticky': '1', 'z-top': '30', 'z-pop': '40', 'z-scrim': '49', 'z-drawer': '50',
};
const light = {
    'bg': '#f2f1ed',
    'surface': '#ffffff',
    'surface2': '#f8f7f4',
    'sunken': '#ebe9e3',
    'line': '#e3e0d8',
    'line2': '#d2cdc2',
    'fg': '#1b1f24',
    'muted': '#5d646d',
    'dim': '#8a9099',
    'accent': '#c8620f',
    'accent-ink': '#ffffff',
    'accent-soft': '#fbead9',
    'go': '#1d8f4e',
    'go-ink': '#ffffff',
    'good': '#1d7f52',
    'good-soft': '#e1f2e8',
    'bad': '#c23b33',
    'bad-soft': '#fbe5e3',
    'warn': '#a86a12',
    'warn-soft': '#fbefd6',
    'info': '#2a66a8',
    'info-soft': '#e3edf8',
    'o-hi': '#2a66a8',
    'o-mid': '#1d7f52',
    'o-lo': '#a86a12',
    'o-min': '#8a9099',
    'shadow': '0 1px 2px rgba(25, 22, 15, .06), 0 6px 18px rgba(25, 22, 15, .05)',
};
const dark = {
    'bg': '#0f1316',
    'surface': '#161c21',
    'surface2': '#1b2329',
    'sunken': '#11171b',
    'line': '#252f37',
    'line2': '#34414b',
    'fg': '#e4e9ed',
    'muted': '#9aa6b1',
    'dim': '#67747f',
    'accent': '#f0a03a',
    'accent-ink': '#1a1206',
    'accent-soft': '#33261a',
    'go': '#2fae67',
    'go-ink': '#04140a',
    'good': '#5cc28f',
    'good-soft': '#15291f',
    'bad': '#ef7d74',
    'bad-soft': '#321b1a',
    'warn': '#e3b55a',
    'warn-soft': '#2f2615',
    'info': '#79b2ea',
    'info-soft': '#172634',
    'o-hi': '#79b2ea',
    'o-mid': '#5cc28f',
    'o-lo': '#e3b55a',
    'o-min': '#7d8a95',
    'shadow': '0 1px 2px rgba(0, 0, 0, .35), 0 8px 22px rgba(0, 0, 0, .25)',
};
function css() {
  const line = o => Object.entries(o).map(([k, v]) => `--${k}: ${v};`).join(' ');
  const scale = (p, o, u = 'px') => Object.entries(o).map(([k, v]) => `--${p}${k === '' ? '' : '-' + k}: ${v}${u};`).join(' ');
  const root = [line(base), scale('sp', space), scale('fs', text), scale('fd', display), scale('r', radius)].join('\n  ');
  return `/* generated from ui/design/tokens.js — edit there */\n:root {\n  ${root}\n  ${line(light)}\n  color-scheme: light;\n}\n` +
    `@media (prefers-color-scheme: dark) {\n  :root:not([data-theme="light"]) { ${line(dark)} color-scheme: dark; }\n}\n:root[data-theme="dark"] { ${line(dark)} color-scheme: dark; }\n`;
}
module.exports = { space, text, display, radius, base, light, dark, css };
