'use strict';
/* 연막과 정보전 (2026-12-19 사용자 승인 "드래프트 재밌는 로직" 3번)
   ─ 실제 드래프트 직전에는 "○○ 구단이 X를 유력 후보로 본다"는 보도가 쏟아지고, 일부는 구단이 일부러 흘린 연막이다.
   ─ 드래프트가 열릴 때(draftSetup 뒤 첫 화면) 1~14순위 지명 구단마다 70% 확률로 보도 1건. 기자는 rumor.js 기자단(정확도 S 0.9 … D 0.15).
     맞는 보도 = 그 순번까지 남아 있을 만한 후보 중 그 구단이 가장 높게 보는 선수(aiBoardScore), 틀린 보도(연막) = 빅보드 상위 20명 중 다른 선수. 맞을 확률 = 기자 정확도.
   ─ 지명이 나오면 그 보도가 맞았는지 바로 판정하고, 드래프트가 끝나면 기자별 적중 결과를 소식함에 정리한다.
   ─ 우리 연막(드래프트당 1번, 우리 다음 지명 전): 원하지 않는 선수 Y에게 관심이 크다고 흘린다. 우리보다 앞에서 뽑는 AI 구단 중
     연막을 믿는 구단(해시 50%, 스카우트 투자가 큰 구단일수록 덜 믿음)은 Y의 지명 점수 +0.7 — Y를 먼저 데려가 우리 진짜 목표가 남을 수 있다.
     15%는 연막이 들통난다(언론 관계 −1, 효과 없음). 수치는 설계 추정.
   ─ 숨은 값은 화면에 내지 않는다(보도는 말로만, 정확도 등급만 공개). 난수 미사용(hrand). */
const SMK_N = 14, SMK_P = .7, SMK_BON = .7;
function smkState() { const d = G.draft; if (!d) return null; if (!G.smk || G.smk.y !== G.year) G.smk = { y: G.year, R: [], leak: null, done: 0 }; return G.smk; }
function smkSetup() {
  const d = G.draft, S = smkState(); if (!S || S.done || d.i > 0) return; S.done = 1;
  const reps = typeof RM_REP !== 'undefined' ? RM_REP : null; if (!reps) return;
  const rem = d.cls.filter(p => !p.drafted), top20 = rem.slice().sort((a, b) => b.board - a.board).slice(0, 20);
  for (let i = 0; i < SMK_N; i++) { const t = d.seq[i]; if (t === G.user || hrand('smk', G.year, i) >= SMK_P) continue;
    const rep = wpickH(reps, reps.map(r => r.w), 'smkr', G.year, i), byB = rem.slice().sort((a, b) => b.board - a.board), pool = byB.slice(Math.max(0, i - 1)), best = pool.map(p => [p, aiBoardScore(t, p, d.salt).sc]).sort((a, b) => b[1] - a[1])[0][0];   /* 그 순번에 남아 있을 만한 후보(앞 순번 수만큼 빅보드 상위를 뺀 뒤) 중 그 구단 1순위 */
    const truth = hrand('smkt', G.year, i) < rep.acc, alt = top20.filter(p => p !== best), X = truth || !alt.length ? best : alt[Math.floor(hrand('smka', G.year, i) * alt.length)];
    S.R.push({ i, t, pid: X.id, nm: X.name, rep: rep.id, tier: rep.tier, real: truth ? 1 : 0, st: 'open' });
    say(`📰 [드래프트 소문] ${rep.outlet}(${rep.tier}등급) ${rep.name}: ${teamName(t)}, ${i + 1}순위로 ${X.name} 유력`, 'rumor'); }
}
function wpickH(arr, w, ...k) { const s = w.reduce((a, b) => a + b, 0); let r = hrand(...k) * s; for (let i = 0; i < arr.length; i++) { r -= w[i]; if (r <= 0) return arr[i]; } return arr[arr.length - 1]; }
/* 지명 직후(draftApply): 그 순번 보도 판정 */
function smkOnPick(i, p) {
  const S = G.smk; if (!S || S.y !== G.year) return;
  for (const r of S.R) if (r.st === 'open' && r.i === i) { r.st = r.pid === p.id ? 'hit' : 'miss'; if (r.st === 'hit' || r.tier === 'S' || r.tier === 'A') say(`[드래프트 소문] ${r.tier}등급 보도 ${r.st === 'hit' ? '적중' : '빗나감'} — ${ABBR[r.t]} ${i + 1}순위 ${p.name}${r.st === 'miss' ? ` (보도 ${r.nm})` : ''}`, 'rumor'); }
  if (S.leak && S.leak.pid === p.id && !S.leak.res) { S.leak.res = G.draft.seq[i] === G.user ? 'self' : 'taken'; S.leak.by = G.draft.seq[i];
    if (S.leak.res === 'taken') say(`[드래프트] 우리 연막의 주인공 ${p.name}, ${teamName(G.draft.seq[i])}이(가) ${i + 1}순위로 지명`, 'hot'); }
}
/* 드래프트 종료: 기자별 결과 */
function smkWrap() {
  const S = G.smk; if (!S || S.y !== G.year || S.wrap) return; S.wrap = 1; if (!S.R.length || G.user == null) return;
  const hit = S.R.filter(r => r.st === 'hit').length, by = {}; for (const r of S.R) { const o = by[r.tier] = by[r.tier] || [0, 0]; o[1]++; if (r.st === 'hit') o[0]++; }
  const lk = S.leak ? `\n우리 연막(${S.leak.nm}): ${S.leak.out ? '들통나 효과가 없었습니다' : S.leak.res === 'taken' ? `${teamName(S.leak.by)}이(가) 먼저 지명했습니다` : S.leak.res === 'self' ? '결국 우리가 지명했습니다' : '앞 순번 구단들이 넘어가지 않았습니다'}.` : '';
  addMsg({ from: '홍보팀', title: `${2027 + G.year} 드래프트 정보전 결과`, body: `드래프트 전 보도 ${S.R.length}건 중 ${hit}건이 맞았습니다.\n${['S', 'A', 'B', 'C', 'D'].filter(k => by[k]).map(k => `${k}등급 ${by[k][0]}/${by[k][1]}`).join(' · ')}${lk}\n틀린 보도 가운데 일부는 구단이 일부러 흘린 연막으로 보입니다.` });
}
/* 우리 연막 */
function smkCanLeak() { const d = G.draft, S = smkState(); if (!S || G.user == null) return false; const nx = d.seq.findIndex((t, k) => k >= d.i && t === G.user); return !S.leak && nx > d.i; }
function smkLeak(pid) {
  const d = G.draft, S = smkState(); if (!S) return { ok: false, msg: '드래프트 기간이 아닙니다.' }; if (S.leak) return { ok: false, msg: '연막은 드래프트마다 한 번만 흘릴 수 있습니다.' };
  if (!smkCanLeak()) return { ok: false, msg: '우리 지명 차례가 바로 지금이거나 남은 지명이 없습니다.' };
  const p = d.cls.find(x => x.id === +pid && !x.drafted); if (!p) return { ok: false, msg: '남은 후보가 아닙니다.' };
  const out = hrand('smko', G.year, p.id) < .15; S.leak = { pid: p.id, nm: p.name, at: d.i, out: out ? 1 : 0 };
  if (out) { if (G.metrics) G.metrics.media = clamp((G.metrics.media || 50) - 1, 0, 100); say(`📰 [드래프트 소문] ${teamName(G.user)}의 ${p.name} 관심설, 연막으로 드러났다는 반응`, 'rumor'); return { ok: true, msg: `${p.name} 관심설을 흘렸지만 다른 구단들이 연막으로 보고 넘어가지 않았습니다(언론 관계 소폭 하락).` }; }
  say(`📰 [드래프트 소문] ${teamName(G.user)}, ${p.name}을(를) 강하게 원한다는 보도`, 'rumor');
  return { ok: true, msg: `${p.name}에게 관심이 크다는 이야기를 흘렸습니다. 우리보다 앞에서 뽑는 구단 일부가 반응할 수 있습니다.` };
}
/* aiBoardScore 보정: 우리 연막을 믿은 앞 순번 구단 */
function smkBonus(t, p) {
  const S = G.smk, d = G.draft; if (!S || !S.leak || S.leak.out || S.y !== G.year || !d || S.leak.pid !== p.id || t === G.user) return 0;
  const nx = d.seq.findIndex((x, k) => k >= d.i && x === G.user); if (nx < 0 || d.i >= nx || !d.seq.slice(d.i, nx).includes(t)) return 0;   /* 우리 다음 지명 전에 뽑는 구단만 */
  const tier = typeof teamScoutTier === 'function' ? teamScoutTier(t) : 'M', belief = { H: .35, M: .5, L: .65 }[tier] || .5;
  return hrand('smkb', G.year, t, p.id) < belief ? SMK_BON : 0;
}
function smkCard(sel) {   /* sel: 화면에서 고른 후보 id (app.js가 넘김) */
  const d = G.draft; if (!d || G.phase !== 'draft' || d.i >= 60) return ''; const S = smkState(); if (!S) return '';
  const open = S.R.filter(r => r.st === 'open' && r.i >= d.i).slice(0, 8), can = smkCanLeak(), rem = d.cls.filter(p => !p.drafted).sort((a, b) => b.board - a.board).slice(0, 30);
  return `<div class="card mt-12"><h3>정보전 <span class="r small muted">드래프트 전 보도 · 연막</span></h3>
  ${open.length ? open.map(r => `<div class="small">${r.i + 1}순위 ${ABBR[r.t]} → ${esc(r.nm)} <span class="dim">(${r.tier}등급 기자)</span></div>`).join('') : '<div class="small muted">남은 순번 보도가 없습니다.</div>'}
  ${S.leak ? `<div class="small mt-6">우리 연막: ${esc(S.leak.nm)}${S.leak.out ? ' — 들통남' : ''}</div>` : can ? `<div class="row g6 fx-c mt-8"><select data-a="smksel">${rem.map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn s" data-a="smkleak">관심 흘리기</button><span class="small dim">드래프트당 1번 · 우리보다 앞 순번 구단이 반응할 수 있음</span></div>` : ''}</div>`;
}
