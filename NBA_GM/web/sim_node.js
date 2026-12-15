#!/usr/bin/env node
'use strict';
/* 화면 없이 게임 진행(2026-12-15 엔진·화면 분리). 브라우저·DOM 없이 엔진 묶음(nba_core.js, build.py가 만든다)만 node vm에서 돌린다.
   사용: node NBA_GM/web/sim_node.js --seed 11 --team 4 --seasons 2 [--mode real|fake] [--save out.txt] [--json out.json]
     --team: 우리 구단 번호(0~29). 우리 구단의 일상 결정은 '쉬운 진행'처럼 비서가 기본안으로 처리하고, 드래프트는 AI와 같은 방식으로 뽑는다.
     --save: 끝난 시점 세이브 문자열(게임에서 '세이브 코드 붙여넣기'로 불러올 수 있다) · --json: 시즌별 요약
   같은 시드·같은 구단·같은 시즌 수면 결과가 늘 같다(브라우저에서 화면을 보며 진행해도 같다 — tests/viewpure_test.js·headless_test.js). */
const fs = require('fs'), path = require('path'), vm = require('vm');

function loadCore(file) {
  const src = fs.readFileSync(file || path.join(__dirname, 'nba_core.js'), 'utf8');
  const ctx = vm.createContext({ console, TextEncoder, TextDecoder, CompressionStream, DecompressionStream, Response, Blob, atob, btoa, structuredClone, URL });
  vm.runInContext(src, ctx, { filename: 'nba_core.js' });
  const ev = code => vm.runInContext(code, ctx);   /* 엔진 안의 이름(G·RNG 등 최상위 let/const 포함)을 그대로 쓴다 */
  return { ctx, ev, get G() { return ev('G'); } };
}

/* 한 시즌 단계 진행: 플레이오프 공개·드래프트(우리 차례도 AI 방식)를 엔진 함수로 넘긴다 */
function runSeasons(E, { seed = 11, team = 4, seasons = 1, mode = 'real', onSeason } = {}) {
  E.ev(`previewLeague(${+seed}, ${JSON.stringify(mode)}); newGame(${+team}, ${+seed}, 'fixed'); G.easy = true;`);
  const y0 = E.ev('G.year'), out = []; let steps = 0;
  const stepTo = cond => E.ev(`(() => { let k = 0; while (!(${cond}) && k++ < 4000) { const ok = stepOne(); if (ok === 'pause') continue;
      if (!ok) { if (G.over) break; if (G.phase === 'po') { poReveal(); continue; } if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); continue; } break; } } return k; })()`);
  for (let s = 0; s < seasons; s++) {
    const lab = E.ev('seasonLabel()');
    steps += stepTo(`G.phase === 'po' || G.over`); const reg = E.ev(`JSON.stringify((() => { const R = G.S.rec, best = Object.keys(R).sort((a, b) => R[b][0] - R[a][0])[0]; return { best: ABBR[best], bestW: R[best][0], user: G.user != null ? R[G.user] : null }; })())`);
    steps += stepTo(`(G.phase === 'pre' && G.year > ${y0 + s}) || G.over`);
    const r = Object.assign({ season: y0 + s, label: lab }, JSON.parse(reg), JSON.parse(E.ev(`JSON.stringify((() => { const c = (G.champs || []).slice(-1)[0]; return { champ: c ? ABBR[c.t] : null, over: !!G.over }; })())`)));
    out.push(r); if (onSeason) onSeason(r); if (r.over) break;
  }
  return { seasons: out, steps, hash: stateHash(E) };
}
/* 상태 지문: 게임마다 다른 gid만 빼고 G 전체 + 난수 상태 */
function stateHash(E) { return E.ev(`(() => { const g = JSON.parse(JSON.stringify(G)); delete g.gid; return sha256Hex(JSON.stringify(g) + '|' + RNG.s); })()`); }

if (require.main === module) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : undefined; };
  const E = loadCore(), t0 = Date.now();
  const r = runSeasons(E, { seed: +(opt('seed') || 11), team: +(opt('team') || 4), seasons: +(opt('seasons') || 1), mode: opt('mode') || 'real',
    onSeason: s => console.log(`${s.label} 시즌: 우승 ${s.champ || '?'} · 최고 승률 ${s.best} ${s.bestW}승 · 우리 ${s.user ? s.user.join('-') : '-'}`) });
  console.log(`진행 ${r.steps}단계 · ${((Date.now() - t0) / 1000).toFixed(1)}초 · 상태 지문 ${r.hash.slice(0, 16)}`);
  if (opt('json')) fs.writeFileSync(opt('json'), JSON.stringify(r, null, 1));
  if (opt('save')) E.ev(`packSave(saveMetaText(), true)`).then(pk => { fs.writeFileSync(opt('save'), pk.str); console.log('세이브 저장:', opt('save')); });
}
module.exports = { loadCore, runSeasons, stateHash };
