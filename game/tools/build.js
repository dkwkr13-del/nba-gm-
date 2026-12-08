// Build: concatenates engine + UI into dist/app.js, writes the artifact page (dist/index.html) and a standalone file (dist/nba-gm.html).
'use strict';
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', p);
const engine = require(R('src/manifest.json')).map(f => fs.readFileSync(R('src/' + f), 'utf8'));
const ui = ['art.js', 'app.js', 'components.js', 'views1.js', 'views2.js', 'views3.js', 'views4.js', 'views5.js', 'start.js'].map(f => fs.readFileSync(R('ui/' + f), 'utf8'));
const js = engine.concat(ui).join('\n;\n') + '\n;NBAGM.UI.boot();\n';
fs.mkdirSync(R('dist'), { recursive: true });
fs.writeFileSync(R('dist/app.js'), js);
// v0.80: tokens come from ui/design/tokens.js; the stylesheet is split by layer and concatenated in cascade order
const CSS_ORDER = ['base', 'shell', 'components', 'start', 'responsive', 'views', 'utilities'];
const css = require(R('ui/design/tokens.js')).css() + '\n' + CSS_ORDER.map(f => fs.readFileSync(R('ui/css/' + f + '.css'), 'utf8')).join('\n');
const head = `<title>Franchise Architect</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="NBA GM 프런트 오피스 시뮬레이션">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans+KR:wght@400;500;600&display=swap">
<style>${css}</style>`;
const body = `<div id="root"><p style="padding:24px">불러오는 중…</p></div>`;
fs.writeFileSync(R('dist/index.html'), `${head}\n${body}\n<script src="app.js"></script>\n`);
fs.writeFileSync(R('dist/nba-gm.html'), `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${head}</head><body>${body}<script>${js.replace(/<\/script/gi, '<\\/script')}</script></body></html>`);
console.log('app.js', (js.length / 1024).toFixed(0) + 'KB', 'standalone', (fs.statSync(R('dist/nba-gm.html')).size / 1024).toFixed(0) + 'KB');
