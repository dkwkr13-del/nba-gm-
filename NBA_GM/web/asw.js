/* 파워 랭킹 · 올스타 주말 행사. 경기 결과·능력치·성장은 바꾸지 않는다(소식·화면·팬 반응만). 주 난수 미사용(해시).
   파워 랭킹: 실제 NBA.com처럼 매주(경기일 3일마다, 7일째부터) 1~30위. 점수 = 승률 + 경기당 득실차 + 최근 10경기 + 지금 전력(부상 반영).
   올스타 주말(올스타 선정 직후, 2월 중순):
   - 3점슛 콘테스트 8명: 3점 성공이 많고 3점 능력치가 높은 선수(올스타 여부 무관). 1라운드 상위 3명 결선. 만점 40점, 실제 우승 점수 대체로 24~31점.
   - 슬램덩크 콘테스트 4명: 26세 이하, 덩크·점프력 높은 선수(실제처럼 올스타급 스타는 거의 안 나옴). 2번씩 덩크, 상위 2명 결선, 덩크마다 30~50점.
   - 올스타 게임: 선정된 동·서 12명씩. 실제 형식은 해마다 바뀌어(2024 동서 211-186, 2025 4팀 토너먼트, 2026 미국 대 세계) 여기서는 동서 한 경기. MVP는 이긴 쪽 최고 선수. */
const PRK_EVERY = 3, PRK_START = 6;
function prkScore(S, t) {
  const [w, l] = S.rec[t], g = Math.max(1, w + l), pd = S.pd ? S.pd[t] / g : 0, L = (S.l10 && S.l10[t]) || [], l10 = L.length ? L.reduce((a, x) => a + x, 0) / L.length : .5;
  const z = S.sd ? (strength(S, t) - S.mu) / S.sd : 0, k = Math.min(1, g / 30);   /* 시즌 초에는 전력 비중이 크고, 30경기 뒤에는 성적이 거의 전부 */
  return k * (w / g * 30 + pd * 1.1 + (l10 - .5) * 8) + (1 - k * .6) * z * 4;
}
function prkAfterDay(S) {
  if (!S || S.poOn) return; S.l10 = S.l10 || {}; for (const r of G.lastDay || []) { const hw = r.ph > r.pa ? 1 : 0; for (const [t, v] of [[r.h, hw], [r.a, 1 - hw]]) { const L = S.l10[t] = S.l10[t] || []; L.push(v); if (L.length > 10) L.shift(); } }
  const d = S.day + 1; if (d < PRK_START || (d - PRK_START) % PRK_EVERY) return;
  const T = [...Array(30).keys()], sc = {}; for (const t of T) sc[t] = prkScore(S, t); T.sort((a, b) => sc[b] - sc[a] || a - b);
  const prev = S.prk ? S.prk.r : null; S.prk = { d, r: T, prev, wk: (S.prk ? S.prk.wk : 0) + 1 };
  const u = G.user; if (u == null) return; const i = T.indexOf(u), j = prev ? prev.indexOf(u) : -1, mv = j >= 0 ? j - i : 0;
  if (!prev || Math.abs(mv) >= 3 || i < 3 || (prev && prev[0] !== T[0])) say(`[파워 랭킹 ${S.prk.wk}주차] 1위 ${ABBR[T[0]]}${prev && prev[0] !== T[0] ? `(새 1위, 지난주 ${ABBR[prev[0]]})` : ''} · 우리 팀 ${i + 1}위${j >= 0 ? (mv > 0 ? ` (▲${mv})` : mv < 0 ? ` (▼${-mv})` : ' (그대로)') : ''}`, i < 3 || Math.abs(mv) >= 5 ? 'hot' : 'news');
}
function prkHtml() {
  const S = G.S; if (!S || !S.prk) return '<div class="card"><h3>파워 랭킹</h3><div class="small muted">정규시즌 2주째부터 매주 발표합니다.</div></div>';
  const P = S.prk, u = G.user, row = (t, i) => { const j = P.prev ? P.prev.indexOf(t) : -1, mv = j >= 0 ? j - i : 0, [w, l] = S.rec[t], L = (S.l10 && S.l10[t]) || [];
    return `<tr class="clk ${t === u ? 'me' : ''}" data-a="team" data-v="${t}"><td class="dim">${i + 1}</td><td>${TEAMS[t][1]}</td><td class="r">${w}-${l}</td><td class="r">${L.reduce((a, x) => a + x, 0)}-${L.length - L.reduce((a, x) => a + x, 0)}</td><td class="r ${mv > 0 ? 'good' : mv < 0 ? 'bad' : 'dim'}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : '–'}</td></tr>`; };
  return `<div class="card"><h3>파워 랭킹 ${P.wk}주차 <span class="r">승률·득실차·최근 10경기·지금 전력</span></h3><table><tr><th></th><th>팀</th><th class="r">승-패</th><th class="r">최근 10</th><th class="r">변동</th></tr>${P.r.map(row).join('')}</table></div>`;
}
/* ── 올스타 주말 ── */
const aswH = (...k) => hrand(hsalt(), 'asw', G.year, ...k);
function aswGauss(...k) { const a = aswH(...k, 'g1'), b = aswH(...k, 'g2'); return Math.sqrt(-2 * Math.log(Math.max(1e-9, a))) * Math.cos(2 * Math.PI * b); }
function aswRun() {
  const S = G.S; if (!S || !S.allstar || (G.asw && G.asw.y === G.year)) return; const ok = p => p && typeof p.team === 'number' && !S.inj[p.id] && p.ss && p.ss.g >= 20;
  const pool = allPlayers().filter(ok), A = { y: G.year };
  /* 3점슛 콘테스트 */
  const tpS = p => (p.ss.tpm || 0) / p.ss.g * 6 + rtA(p, 'three') * .5 + aswH('tpi', p.id) * 4;
  const tp = pool.filter(p => (p.ss.tpa || 0) / p.ss.g >= 4).sort((a, b) => tpS(b) - tpS(a)).slice(0, 8);
  const shoot = (p, r) => Math.round(Math.max(8, Math.min(40, 21 + (rtA(p, 'three') - 80) * .45 + 3.6 * aswGauss('tp', p.id, r))));
  if (tp.length >= 3) { const r1 = tp.map(p => [p, shoot(p, 1)]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id), fin = r1.slice(0, 3).map(([p]) => [p, shoot(p, 2)]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id);
    A.tp = { r1: r1.map(([p, s]) => [p.id, p.name, p.team, s]), fin: fin.map(([p, s]) => [p.id, p.name, p.team, s]), w: fin[0][0].id }; }
  /* 슬램덩크 콘테스트 */
  const dkS = p => rtA(p, 'dunk') + rtA(p, 'vert') * .8 - (p.ovr >= 82 ? 25 : 0) + aswH('dki', p.id) * 12;
  const dk = pool.filter(p => p.age <= 26).sort((a, b) => dkS(b) - dkS(a)).slice(0, 4);
  const dunk = (p, r) => { const q = (rtA(p, 'dunk') + rtA(p, 'vert')) / 2; return Math.round(Math.max(30, Math.min(50, 42 + (q - 80) * .2 + 3.5 * aswGauss('dk', p.id, r)))); };
  if (dk.length >= 2) { const r1 = dk.map(p => [p, dunk(p, 1) + dunk(p, 2)]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id), fin = r1.slice(0, 2).map(([p]) => [p, dunk(p, 3) + dunk(p, 4)]).sort((a, b) => b[1] - a[1] || a[0].id - b[0].id);
    A.dk = { r1: r1.map(([p, s]) => [p.id, p.name, p.team, s]), fin: fin.map(([p, s]) => [p.id, p.name, p.team, s]), w: fin[0][0].id }; }
  /* 올스타 게임(동서) */
  const sideQ = c => S.allstar[c].map(findPlayer).filter(Boolean).reduce((a, p) => a + p.ovr, 0) / Math.max(1, S.allstar[c].length);
  const e = Math.round(178 + (sideQ('E') - sideQ('W')) * 1.2 + 12 * aswGauss('asg', 'E')), w = Math.round(178 + (sideQ('W') - sideQ('E')) * 1.2 + 12 * aswGauss('asg', 'W')), ws = e === w ? (aswH('asgt') < .5 ? 'E' : 'W') : e > w ? 'E' : 'W';
  const mvp = S.allstar[ws].map(findPlayer).filter(Boolean).sort((a, b) => (b.ovr + (b.ss.pts / b.ss.g) * .6 + aswH('mvp', b.id) * 10) - (a.ovr + (a.ss.pts / a.ss.g) * .6 + aswH('mvp', a.id) * 10))[0];
  A.asg = { e: Math.max(e, w) === e && ws === 'E' ? e : ws === 'E' ? Math.max(e, w) + 1 : e, w: ws === 'W' ? Math.max(e, w) + (e === w ? 1 : 0) : w, ws, mvp: mvp ? mvp.id : null, mvpN: mvp ? mvp.name : '' };
  if (A.asg.ws === 'E' && A.asg.e <= A.asg.w) A.asg.e = A.asg.w + 1; if (A.asg.ws === 'W' && A.asg.w <= A.asg.e) A.asg.w = A.asg.e + 1;
  if (mvp && typeof honOf === 'function') honOf(mvp).y.push({ y: G.year, k: 'asgmvp' });
  G.asw = A; (G.aswHist = G.aswHist || []).push({ y: G.year, tp: A.tp ? A.tp.fin[0][1] : '', tps: A.tp ? A.tp.fin[0][3] : 0, dk: A.dk ? A.dk.fin[0][1] : '', mvp: A.asg.mvpN, s: `동부 ${A.asg.e} - ${A.asg.w} 서부` }); if (G.aswHist.length > 40) G.aswHist.shift();
  const nm = x => `${x[1]}(${ABBR[x[2]]})`;
  if (A.tp) say(`[올스타 주말] 3점슛 콘테스트 우승 ${nm(A.tp.fin[0])} — 결선 ${A.tp.fin[0][3]}점`, 'hot');
  if (A.dk) say(`[올스타 주말] 슬램덩크 콘테스트 우승 ${nm(A.dk.fin[0])} — 결선 ${A.dk.fin[0][3]}점`, 'hot');
  say(`[올스타 게임] 동부 ${A.asg.e} - ${A.asg.w} 서부 · MVP ${A.asg.mvpN}`, 'hot');
  const u = G.user; if (u != null) { const mine = [...(A.tp ? A.tp.r1 : []), ...(A.dk ? A.dk.r1 : [])].filter(x => x[2] === u).length, won = [A.tp && A.tp.fin[0], A.dk && A.dk.fin[0]].filter(x => x && x[2] === u).length + (mvp && mvp.team === u ? 1 : 0);
    if (mine || won) { G.metrics.fan = Math.min(100, G.metrics.fan + Math.min(3, mine * .5 + won)); if (won) say(`우리 팀 선수가 올스타 주말에서 ${won}개 부문 우승 — 팬들이 들떴습니다`, 'hot'); } }
}
function aswHtml() {
  const A = G.asw && G.S && G.asw.y === G.year ? G.asw : null, u = G.user, nm = x => `<span style="${x[2] === u ? 'color:var(--gold)' : ''}">${x[1]} <span class="dim small">${ABBR[x[2]]}</span></span>`;
  const H = (G.aswHist || []).slice().reverse().slice(0, 10).map(h => `<div class="small">${2026 + h.y}-${String(2027 + h.y).slice(2)} · 3점 ${h.tp} · 덩크 ${h.dk} · 올스타 MVP ${h.mvp} (${h.s})</div>`).join('');
  if (!A) return `<div class="card"><h3>올스타 주말</h3><div class="small muted">올스타 선정(2월 중순) 직후 3점슛·슬램덩크 콘테스트와 올스타 게임이 열립니다. 경기력·능력치에는 영향이 없습니다.</div>${H ? `<h3 class="mt-14">지난 기록</h3>${H}` : ''}</div>`;
  const tbl = (X, unit) => X ? `<table><tr><th>선수</th><th class="r">1라운드</th><th class="r">결선</th></tr>${X.r1.map(x => { const f = X.fin.find(y => y[0] === x[0]); return `<tr><td>${nm(x)}${X.w === x[0] ? ' 🏆' : ''}</td><td class="r">${x[3]}</td><td class="r">${f ? f[3] : ''}</td></tr>`; }).join('')}</table>` : '<div class="small muted">참가자가 모자라 열리지 않았습니다.</div>';
  return `<div class="card"><h3>${typeof seasonLabel === 'function' ? seasonLabel() : ''} 올스타 주말</h3><div class="grid g2"><div><b>3점슛 콘테스트</b> <span class="small dim">만점 40</span>${tbl(A.tp)}</div><div><b>슬램덩크 콘테스트</b> <span class="small dim">덩크 2개 합(덩크당 30~50)</span>${tbl(A.dk)}</div></div>
  <div class="mt-8"><b>올스타 게임</b>: 동부 ${A.asg.e} - ${A.asg.w} 서부 · MVP ${A.asg.mvpN}</div>${H ? `<h3 class="mt-14">지난 기록</h3>${H}` : ''}</div>`;
}
