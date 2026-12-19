'use strict';
/* 수상 화면(리그 → 수상): 시즌 중 수상 경쟁 순위, 이번 시즌 발표된 상, 지난 시즌 득표 결과 전체, 이주·이달의 선수, 역대 수상. 읽기 전용(awards.js 결과만 그린다) */
const awvAb = t => (typeof t === 'number' ? ABBR[t] : 'FA');
const awvNm = x => x && x.id != null && findPlayer(x.id) ? `<span class="clk" data-a="player" data-v="${x.id}"><b>${esc(x.n)}</b></span>` : `<b>${esc(x ? x.n : '-')}</b>`;
function awvTable(k, L, coach) {
  const pts = k === 'mvp' ? '10·7·5·3·1' : '5·3·1';
  return `<div class="card"><h3>${AWV_KO[k]} <span class="r small muted">기자 ${AWV_N}명 · 배점 ${pts}</span></h3><div class="oa"><table class="mrows"><tr><th>#</th><th>${coach ? '감독' : '선수'}</th><th>팀</th><th class="r">1위 표</th><th class="r">총점</th><th class="r">득표율</th><th class="small">기록</th></tr>${L.map((x, i) => `<tr class="${x.t === G.user ? 'me' : ''}"><td class="dim">${i + 1}</td><td class="nm">${coach ? `<b>${esc(x.n)}</b>` : awvNm(x)}</td><td data-l="팀">${awvAb(x.t)}</td><td class="r" data-l="1위 표">${x.p1}</td><td class="r" data-l="총점"><b>${x.pts}</b></td><td class="r" data-l="득표율">${(x.sh * 100).toFixed(1)}%</td><td class="small muted" data-l="기록">${esc(x.ln || '')}</td></tr>`).join('')}</table></div></div>`;
}
function awvTeamsHtml(k, L) {
  const nm = ['1팀', '2팀', '3팀'], max = k === 'an' ? 5 : 2;
  return `<div class="card"><h3>${AWV_KO[k]} <span class="r small muted">포지션 구분 없음 · ${k === 'an' ? '1팀 5·2팀 3·3팀 1점' : '1팀 2·2팀 1점'} · 총점 순</span></h3>${L.map((T, i) => `<div class="mt-8"><span class="tag">${nm[i]}</span> ${T.map(x => `${awvNm(x)} <span class="small dim">${awvAb(x.t)} ${x.pts}점</span>`).join(' · ')}</div>`).join('')}<div class="small dim mt-6">최대 ${max * AWV_N}점(모든 기자가 1팀에 넣었을 때)</div></div>`;
}
function awvRaceHtml(S) {
  const r = S && S.awl; if (!r) return `<div class="card"><h3>수상 경쟁</h3><div class="scrow empty">시즌 초반(20경기 전후)부터 경쟁 순위가 나옵니다.</div></div>`;
  const row = (k, L) => `<div class="mt-8"><b>${AWV_KO[k]}</b> ${L.length ? L.map((x, i) => `<span class="small">${i + 1}. ${k === 'coy' ? `<b>${esc(x.n)}</b>` : awvNm(x)} <span class="dim">${awvAb(x.t)} · ${esc(x.ln)}</span></span>`).join(' &nbsp; ') : '<span class="small muted">후보 없음</span>'}</div>`;
  return `<div class="card"><h3>수상 경쟁 현황 <span class="r small muted">${S.awl.d}경기째 기준 · 기자들의 평균 시각 추정</span></h3>${['mvp', 'dpoy', 'roy', 'smoy', 'mip', 'cpoy', 'coy'].map(k => row(k, r[k] || [])).join('')}
  <div class="small dim mt-8">MVP·올해의 수비수·기량발전·클러치·올NBA·올디펜시브는 65경기(20분 이상 경기, 15~19분은 2경기까지) 규칙이 걸립니다. 시즌 중에는 남은 경기를 다 뛰면 채울 수 있는 선수까지 보여 줍니다.</div></div>`;
}
function awvPeriodHtml(S) {
  const A = (S && S.awp) || []; if (!A.length) return '';
  const cell = x => x ? `${awvNm(x)} <span class="small dim">${esc(x.ln.replace(/^[^(]*\([A-Z]+\) /, ''))} · ${awvAb(x.t)}</span>` : '-';
  return `<div class="card"><h3>이주·이달의 선수 <span class="r small muted">동부 / 서부</span></h3><div class="oa"><table class="mrows"><tr><th>기간</th><th>동부</th><th>서부</th></tr>${A.slice().reverse().slice(0, 14).map(r => `<tr><td class="dim">${r.k === 'w' ? '이주' : '이달'} ${esc(r.lb)}</td><td data-l="동부">${cell(r.E)}${r.rE ? `<div class="small">신인: ${cell(r.rE)}</div>` : ''}</td><td data-l="서부">${cell(r.W)}${r.rW ? `<div class="small">신인: ${cell(r.rW)}</div>` : ''}</td></tr>`).join('')}</table></div></div>`;
}
function awvVoteHtml(V, upto) {
  if (!V) return ''; const ks = upto == null ? null : new Set(AWV_REV.slice(0, upto).flatMap(x => x[1]));
  const on = k => !ks || ks.has(k), out = [];
  for (const k of ['mvp', 'dpoy', 'roy', 'smoy', 'mip', 'cpoy', 'coy']) if (on(k) && V.R[k] && V.R[k].length) out.push(awvTable(k, V.R[k].slice(0, 10), k === 'coy'));
  for (const k of ['an', 'ad', 'ar']) if (on(k) && V[k]) out.push(awvTeamsHtml(k, V[k]));
  if (!upto && V.scor) out.push(`<div class="card"><h3>득점왕 <span class="r small muted">기록 순위(58경기 이상)</span></h3>${awvNm(V.scor)} <span class="small dim">${awvAb(V.scor.t)} · ${esc(V.scor.ln)}</span></div>`);
  return out.join('');
}
function awvHistHtml() {
  const H = (G.awh || []).slice().reverse(); if (!H.length) return '';
  const c = x => x ? `${awvNm(x)} <span class="small dim">${awvAb(x.t)}</span>` : '-';
  return `<div class="card"><h3>역대 수상</h3><div class="oa"><table class="mrows"><tr><th>시즌</th><th>MVP</th><th>파이널 MVP</th><th>수비수</th><th>신인왕</th><th>식스맨</th><th>기량발전</th><th>클러치</th><th>감독</th></tr>${H.map(h => `<tr><td class="dim">${seasonLabel(h.y)}</td><td data-l="MVP">${c(h.mvp)}</td><td data-l="파이널 MVP">${h.fmvp ? `<b>${esc(h.fmvp.n)}</b> <span class="small dim">${awvAb(h.fmvp.t)}</span>` : '-'}</td><td data-l="수비수">${c(h.dpoy)}</td><td data-l="신인왕">${c(h.roy)}</td><td data-l="식스맨">${c(h.smoy)}</td><td data-l="기량발전">${c(h.mip)}</td><td data-l="클러치">${c(h.cpoy)}</td><td data-l="감독">${h.coy ? `<b>${esc(h.coy.n)}</b> <span class="small dim">${awvAb(h.coy.t)}</span>` : '-'}</td></tr>`).join('')}</table></div></div>`;
}
function awvPage() {
  const S = G.S, V = G.awv, cur = V && V.y === G.year && !V.hon, ph = G.phase;
  let top = '';
  if (ph === 'reg') top = awvRaceHtml(S) + awvPeriodHtml(S);
  else if (ph === 'po' && cur) top = `<div class="card"><h3>${seasonLabel()} 수상 발표 <span class="r small muted">투표는 정규시즌 직후 마감 · 플레이오프 동안 차례로 발표</span></h3>${V.rv ? '' : '<div class="scrow empty">첫 발표(클러치·식스맨)는 플레이오프 1라운드 초반입니다.</div>'}</div>${awvVoteHtml(V, V.rv)}${awvPeriodHtml(S)}`;
  const last = G.awvLast, lastHtml = last && (!cur || last.y !== G.year) ? `<h2 class="mt-14">${seasonLabel(last.y)} 투표 결과</h2>${awvVoteHtml(last)}` : '';
  return `<div class="small muted mb-10">기자·방송인 100명이 정규시즌 기록과 팀 성적만 보고 투표합니다(실제 NBA 방식). 고급 지표(BPM·승리 기여·VORP)는 공개 박스 기록으로 계산한 추정치입니다.</div>${top}${lastHtml}${awvHistHtml()}` || '<div class="card muted">아직 수상 기록이 없습니다.</div>';
}
