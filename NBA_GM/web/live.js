'use strict';
/* 실시간 경기 보기(중계). 포제션 엔진(engine.js pxGame)이 우리 경기를 치르며 남긴 사건 기록으로 경기를 다시 흘려 보여 준다.
   - 기록: 슛(구역·성공·어시스트·블록·속공·컷인·킥아웃·슛 시계 막판 — y의 32)·자유투·리바운드(팀 리바운드 포함)·실책(스틸)·파울(일반·슛 동작·앤드원·3점슛 동작·보너스·작전)·포제션 시작 시각. 엔진은 기록만 하고 난수를 더 쓰지 않는다 → 결과는 기록이 없을 때와 똑같다.
   - 저장: 한 경기 약 3KB 문자열(사건 하나 = 4글자). 정규시즌은 최근 LV_KEEP경기만 기록을 남기고, 플레이오프 우리 경기는 그 시즌 동안 남긴다.
   - 시각: 엔진은 포제션 시작 시각만 안다. 한 포제션 안의 사건은 다음 포제션 시작까지 고르게 나눠 보여 준다(화면용 근사).
   - 슛 위치: 엔진은 구역(골밑 0~3피트·근거리 3~10피트·중거리 10피트~3점 선 안·3점)만 정한다. 점의 정확한 자리는 구역 안에서 기록 순번 해시로 찍는다(화면용, 결과와 무관).
     3점 중 코너 비율 25%는 설계 추정(실제 리그 코너 3점 비중 자료를 여기서 열지 못함). */
const LV_B = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', LV_KEEP = 10, LV_CORNER = .25;
const LV_I = (() => { const m = {}; for (let i = 0; i < 64; i++) m[LV_B[i]] = i; return m; })();
function lvPack(EV, TM, ot) {   /* 엔진 기록 → 저장용 {e, p(선수 id), n(이름), sl(1분 단위 코트 위 5명 + 연장 5명), ot} */
  let e = ''; for (const v of EV) e += LV_B[v & 63];
  const sl = TM.map(k => k.SL.map(I => { let s = ''; for (let j = 0; j < 5; j++) s += I[j] != null ? LV_B[I[j]] : '.'; return s; }).join('') + (k.OT ? '|' + k.OT.map(i => LV_B[i]).join('') : ''));
  return { e, p: TM.map(k => k.act.map(p => p.id)), n: TM.map(k => k.act.map(p => p.name)), sl, ot };
}
function lvTrim(L) {   /* 정규시즌 기록은 최근 LV_KEEP경기만 사건 기록을 남긴다(세이브 크기) */
  let n = 0; for (let i = L.length - 1; i >= 0; i--) if (L[i].ev) { if (++n > LV_KEEP) L[i].ev = null; }
}
function lvDecode(P) {   /* 저장 문자열 → 사건 목록 [{t, c, k, i, x, y}] — 포제션 안 사건 시각은 다음 포제션까지 고르게 나눈다 */
  if (!P || !P.e) return []; const s = P.e, R = [], poss = []; let cur = null;
  for (let j = 0; j + 3 < s.length; j += 4) { const v = LV_I[s[j]], c = v >> 1, k = v & 1, i = LV_I[s[j + 1]], x = LV_I[s[j + 2]], y = LV_I[s[j + 3]];
    if (c === 0) { cur = { t: x * 64 + y, k, E: [] }; poss.push(cur); continue; } if (!cur) { cur = { t: 0, k, E: [] }; poss.push(cur); } cur.E.push({ c, k, i: i === 63 ? -1 : i, x, y }); }
  const qEnd = t => t < 2880 ? (Math.floor(t / 720) + 1) * 720 : 2880 + (Math.floor((t - 2880) / 300) + 1) * 300;
  poss.forEach((p, n) => { const nx = poss[n + 1], end = Math.min(qEnd(p.t), nx ? Math.max(p.t, nx.t) : qEnd(p.t)), m = p.E.length;
    p.E.forEach((z, j) => { z.t = p.t + (end - p.t) * (j + 1) / (m + .3); z.o = p.k; R.push(z); }); });
  for (let j = 0; j < R.length; j++) { const z = R[j];   /* 화면용 표시(기록 해석만): 자유투 몇 번째 구인지(fn/ft), 슛 동작 등 파울에 자유투를 받은 선수(fd) */
    if (z.c === 2 && !(j && R[j - 1].c === 2 && R[j - 1].k === z.k && R[j - 1].i === z.i)) { let n = j; while (n < R.length && R[n].c === 2 && R[n].k === z.k && R[n].i === z.i) n++; for (let m2 = j; m2 < n; m2++) { R[m2].fn = m2 - j + 1; R[m2].ft = n - j; } }
    if (z.c === 5 && z.x) for (let n = j + 1; n < Math.min(R.length, j + 4); n++) if (R[n].c === 2 && R[n].k !== z.k) { z.fd = R[n].i; break; } }
  return R;
}
const lvQ = t => t < 2880 ? Math.min(3, Math.floor(t / 720)) : 4 + Math.floor((t - 2880) / 300);   // 쿼터 번호(0부터, 4 = 1차 연장)
const lvClock = t => { const q = lvQ(t), len = q < 4 ? 720 : 300, st = q < 4 ? q * 720 : 2880 + (q - 4) * 300, r = Math.max(0, Math.round(len - (t - st))); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };
const LV_QN = ['1Q', '2Q', '3Q', '4Q', 'OT', '2OT', '3OT'];
function lvPts(z) { return z.c === 1 && (z.x & 4) ? ((z.x & 3) === 0 ? 3 : 2) : z.c === 2 && z.x ? 1 : 0; }
function lvState(g, c) {   /* 커서 c(사건 수)까지: 점수·시각·쿼터 */
  const E = lvEvents(g), sc = [0, 0]; for (let j = 0; j < Math.min(c, E.length); j++) { const z = E[j], p = lvPts(z); if (p) sc[z.k] += p; }
  const last = c > 0 ? E[Math.min(c, E.length) - 1] : null; return { sc, t: last ? last.t : 0, E, done: c >= E.length };
}
let LV_CACHE = null;
function lvEvents(g) { if (LV_CACHE && LV_CACHE.g === g) return LV_CACHE.E; const E = lvDecode(g.ev); LV_CACHE = { g, E }; return E; }
const lvNm = (g, k, i) => { const n = g.ev && g.ev.n[k] && g.ev.n[k][i]; if (!n) return '—'; const sp = n.indexOf(' '); return sp > 0 && sp < n.length - 1 ? n[0] + '. ' + n.slice(sp + 1) : n; };
const LV_PT = ['', '속공 ', '컷인 ', '킥아웃 '], LV_ZN = ['3점슛', '골밑 슛', '근거리 슛', '중거리 슛'], LV_FOUL = ['', ' (슛 동작, 자유투 2개)', ' — 앤드원', ' (3점슛 동작, 자유투 3개)', ' (팀 파울 보너스, 자유투 2개)', ' (작전 반칙, 자유투 2개)'];
const LV_FD = ['', '자유투 2개 (슛 동작)', '앤드원, 자유투 1개', '3점슛 동작, 자유투 3개', '자유투 2개 (팀 파울 보너스)', '자유투 2개 (작전 반칙)'];   // 파울 당한 선수를 알 때: 'A 파울 → B 앤드원, 자유투 1개'
function lvText(g, z) {   /* 사건 한 줄(기록에 있는 것만) */
  const t = [g.h, g.a][z.k], N = (k, i) => esc(lvNm(g, k, i));
  if (z.c === 1) { const made = z.x & 4, zn = z.x & 3, hv = z.x & 8, kind = (hv ? (made ? '버저비터 ' : '버저 직전 ') : (z.y & 32 ? '슛 시계에 쫓긴 ' : '') + LV_PT[(z.x >> 4) & 3]) + LV_ZN[zn], y = z.y & 31;
    return made ? `${N(z.k, z.i)} ${kind} 성공${y ? ` (어시스트 ${N(z.k, y - 1)})` : ''}` : `${N(z.k, z.i)} ${kind} 실패${y ? ` — ${N(1 - z.k, y - 1)} 블록` : ''}`; }
  if (z.c === 2) return `${N(z.k, z.i)} 자유투 ${z.ft > 1 ? z.fn + '/' + z.ft + ' ' : ''}${z.x ? '성공' : '실패'}`;
  if (z.c === 3) return z.i < 0 ? `${ABBR[t]} 팀 ${z.x ? '공격' : '수비'} 리바운드` : `${N(z.k, z.i)} ${z.x ? '공격' : '수비'} 리바운드`;
  if (z.c === 4) return `${N(z.k, z.i)} 실책${z.x ? ` — ${N(1 - z.k, z.x - 1)} 스틸` : ''}`;
  if (z.c === 5) return z.x && z.fd != null && z.fd >= 0 && LV_FD[z.x] ? `${N(z.k, z.i)} 파울 → ${N(1 - z.k, z.fd)} ${LV_FD[z.x]}` : `${N(z.k, z.i)} 파울${LV_FOUL[z.x] || ''}`;
  return '';
}
function lvXY(g, j, z) {   /* 슛 점 자리(코트 94×50피트, 원정은 왼쪽 골대·홈은 오른쪽 골대) — 구역 안에서 해시로 */
  let h = (j + 1) * 2654435761 ^ (g.ph * 131 + g.pa * 7 + (g.day | 0)); const r = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
  const zn = z.x & 3; let dx, dy;
  if (zn === 0 && !(z.x & 8) && r() < LV_CORNER) { dx = r() * 12; dy = (r() < .5 ? -1 : 1) * (22.2 + r() * 1.5); }
  else { const R0 = zn === 1 ? [0.5, 3] : zn === 2 ? [3, 10] : zn === 3 ? [10, 21] : z.x & 8 ? [30, 44] : [23.9, 27.5], rr = R0[0] + r() * (R0[1] - R0[0]), a = (r() - .5) * (zn === 0 ? 2.3 : 2.9);
    dx = Math.max(.3, rr * Math.cos(a)); dy = clamp(rr * Math.sin(a), -24.5, 24.5); if (zn === 0 && Math.abs(dy) > 21.9 && dx < 14) dx = 14 + r() * 4; }
  const bx = 5.25; return z.k === 0 ? [94 - bx - dx, 25 + dy] : [bx + dx, 25 - dy];
}
function lvCourt(g, E, c) {   /* 지금 쿼터의 슛 점(성공 채움·실패 빈 원) */
  const cur = c > 0 ? lvQ(E[Math.min(c, E.length) - 1].t) : 0; let dots = '';
  for (let j = 0; j < Math.min(c, E.length); j++) { const z = E[j]; if (z.c !== 1 || lvQ(z.t) !== cur) continue; const [x, y] = lvXY(g, j, z), col = z.k === 0 ? 'var(--acc)' : 'var(--tx2)', last = j === c - 1;
    dots += z.x & 4 ? `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${last ? 1.5 : 1}" fill="${col}"/>` : `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${last ? 1.5 : 1}" fill="none" stroke="${col}" stroke-width=".4"/>`; }
  const ln = 'fill="none" stroke="var(--line2)" stroke-width=".35"', arc = (bx, s) => `<path d="M${bx - s * 5.25 + s * 0},3 L${bx + s * 8.75},3 A23.75 23.75 0 0 ${s > 0 ? 1 : 0} ${bx + s * 8.75},47 L${bx - s * 5.25},47" ${ln}/>`;
  return `<svg viewBox="0 0 94 54" width="100%" role="img" aria-label="이번 쿼터 슛 위치" style="max-height:216px"><rect x=".2" y=".2" width="93.6" height="49.6" ${ln}/><line x1="47" y1="0" x2="47" y2="50" ${ln}/><circle cx="47" cy="25" r="6" ${ln}/>
  <rect x="0" y="17" width="19" height="16" ${ln}/><rect x="75" y="17" width="19" height="16" ${ln}/>${arc(5.25, 1)}${arc(88.75, -1)}<circle cx="5.25" cy="25" r=".75" ${ln}/><circle cx="88.75" cy="25" r=".75" ${ln}/>${dots}
  <text x=".5" y="53" font-size="2.8" fill="var(--tx2)">← ${ABBR[g.a]} 공격</text><text x="93.5" y="53" font-size="2.8" fill="var(--tx2)" text-anchor="end">${ABBR[g.h]} 공격 →</text></svg>`;
}
function lvOnCourt(g, k, t) {   /* 그 시각 코트 위 5명 이름 */
  const s = g.ev && g.ev.sl && g.ev.sl[k]; if (!s) return ''; const [reg, ot] = s.split('|'), sl = t < 2880 ? Math.min(47, Math.floor(t / 60)) : -1, str = sl >= 0 ? reg.slice(sl * 5, sl * 5 + 5) : ot || '';
  return [...str].filter(ch => ch !== '.').map(ch => esc(lvNm(g, k, LV_I[ch]))).join(', ');
}
function lvLive(g, st) {   /* 중계 화면에서 재생 중 바뀌는 부분(점수·시각·코트·장면). 타이머는 이 부분만 다시 그린다 → 아래 조작 줄(선수 고르기 목록 등)이 재생 중에도 닫히지 않는다 */
  const S = lvState(g, st.c), E = S.E, n = Math.min(st.c, E.length), t = S.t, q = n ? lvQ(t) : 0, rows = [];
  const K = lvKeep(g, st), ks = K ? new Set(K) : null;
  for (let j = n - 1; j >= 0 && rows.length < 9; j--) { if (ks && !ks.has(j)) continue; const z = E[j], p = lvPts(z), sc = lvState(g, j + 1).sc;
    rows.push(`<tr${j === n - 1 ? ' class="hl"' : ''}><td class="small muted">${LV_QN[lvQ(z.t)]} ${lvClock(z.t)}</td><td>${logo([g.h, g.a][z.k], 'sm')}</td><td class="small">${lvText(g, z)}${p ? ` <b>+${p}</b>` : ''}</td><td class="r small muted">${sc[1]}-${sc[0]}</td></tr>`); }
  return `<div id="lvLive"><div class="fx fx-c fx-around"><div class="tc">${logo(g.a, 'sm')} <b>${ABBR[g.a]}</b> <span class="bignum">${S.sc[1]}</span></div>
    <div class="tc"><b>${n ? (S.done ? '경기 끝' : `${LV_QN[q]} ${lvClock(t)}`) : '경기 전'}</b></div><div class="tc"><span class="bignum">${S.sc[0]}</span> <b>${ABBR[g.h]}</b> ${logo(g.h, 'sm')}</div></div>
    ${lvCourt(g, E, n)}${n ? `<div class="small muted">코트 위 · ${ABBR[g.a]}: ${lvOnCourt(g, 1, t)}<br>${ABBR[g.h]}: ${lvOnCourt(g, 0, t)}</div>` : ''}
    <table class="mt-8 small lvpbp"><tbody>${rows.join('') || '<tr><td class="muted">재생을 누르면 경기가 시작됩니다.</td></tr>'}</tbody></table></div>`;
}
function lvCard(g, st) {   /* 중계 화면(경기센터 안) */
  const S = lvState(g, st.c), ctl = S.done ? `${btn('처음부터 다시', 'lvctl', { s: 1, v: 'restart' })}${btn('중계 닫기', 'lvctl', { s: 1, v: 'off' })}`
    : `${btn(st.play ? '⏸ 멈춤' : '▶ 재생', 'lvctl', { s: 1, v: st.play ? 'pause' : 'play' })}${btn(`속도 ${st.sp}배`, 'lvctl', { s: 1, v: 'speed' })}${btn('이 쿼터 끝까지', 'lvctl', { s: 1, v: 'qend' })}${btn('결과 바로 보기', 'lvctl', { s: 1, v: 'end' })}`;
  return `<div class="card flat" id="lvBox">${lvLive(g, st)}
    <div class="row" style="justify-content:flex-start">${ctl}</div>${lvRpCtl(g, st)}<div class="small dim">슛 점: 채운 원 성공 · 빈 원 실패(이번 쿼터). 슛 구역·순서·결과는 엔진 기록 그대로이고, 점의 정확한 자리와 포제션 안 시각은 화면용 근사입니다.</div></div>`;
}
/* ── 리플레이(2026-12-14): 장면 걸러 보기·쿼터 건너뛰기·명경기 보관함 ──
   - 하이라이트: 기록에서만 고른다 — 3점 성공, 블록, 스틸, 버저 직전 슛, 4쿼터·연장 마지막 5분 6점 차 이내 득점, 역전·동점 득점.
   - 선수별: 그 선수가 슛·어시스트·리바운드·블록·스틸·실책·파울로 기록된 장면만.
   - 보관함: 우리 경기 중 고른 경기를 시즌이 지나도 남긴다(최대 RP_MAX경기, 박스·쿼터·승리 확률·중계 기록을 통째로 복사). */
const RP_MAX = 12;
function lvHl(E, j) {   /* 하이라이트 장면인가 */
  const z = E[j]; if (z.c === 1 && (z.x & 8)) return true; if (z.c === 5 && z.x === 2) return true; if (z.c === 1 && !(z.x & 4) && (z.y & 31)) return true; if (z.c === 4 && z.x) return true; const p = lvPts(z); if (!p) return false;
  if (z.c === 1 && (z.x & 3) === 0) return true; let a = 0, b = 0; for (let i = 0; i < j; i++) { const q = lvPts(E[i]); if (q) { if (E[i].k === 0) a += q; else b += q; } }
  const d0 = a - b, d1 = d0 + (z.k === 0 ? p : -p); if ((d0 <= 0 && d1 > 0) || (d0 >= 0 && d1 < 0) || (d0 !== 0 && d1 === 0)) return true;   // 역전·동점
  const left = z.t < 2880 ? 2880 - z.t : 300 - ((z.t - 2880) % 300); return lvQ(z.t) >= 3 && left <= 300 && Math.abs(d0) <= 6;
}
const lvWho = (z, k, i) => (z.k === k && (z.i === i || (z.c === 1 && (z.x & 4) && (z.y & 31) - 1 === i))) || (z.k !== k && ((z.c === 1 && !(z.x & 4) && (z.y & 31) - 1 === i) || (z.c === 4 && z.x - 1 === i)));
function lvKeep(g, st) {   /* 지금 거름 조건에 맞는 사건 번호 목록(없으면 null = 전부) */
  if (!st.f) return null; const E = lvEvents(g), key = st.f; if (st._fk === key && st._fg === g) return st._fl;
  const L = []; if (key === 'hl') { for (let j = 0; j < E.length; j++) if (lvHl(E, j)) L.push(j); } else { const [k, i] = key.split(':').map(Number); for (let j = 0; j < E.length; j++) if (lvWho(E[j], k, i)) L.push(j); }
  st._fk = key; st._fg = g; st._fl = L; return L;
}
function lvRpCtl(g, st) {   /* 리플레이 조작: 쿼터 건너뛰기·장면 거르기 */
  const nq = 4 + (g.ot || 0), cur = st.c ? lvQ(lvEvents(g)[Math.min(st.c, lvEvents(g).length) - 1].t) : -1;
  const qb = Array.from({ length: nq }, (_, q) => btn(LV_QN[q], 'lvctl', { s: 1, v: 'q' + q, cls: q === cur ? 'p' : '' })).join('');
  const P = k => (g.ev.n[k] || []).map((n, i) => [i, n]).filter(([i]) => lvEvents(g).some(z => lvWho(z, k, i)));
  const opt = [[g.a, 1], [g.h, 0]].map(([t, k]) => `<optgroup label="${ABBR[t]}">${P(k).map(([i, n]) => `<option value="${k}:${i}" ${st.f === k + ':' + i ? 'selected' : ''}>${esc(n)}</option>`).join('')}</optgroup>`).join('');
  return `<div class="row" style="flex-wrap:wrap;justify-content:flex-start">${qb}${btn(st.f === 'hl' ? '★ 하이라이트만 (켜짐)' : '☆ 하이라이트만', 'lvctl', { s: 1, v: st.f === 'hl' ? 'fall' : 'fhl' })}
    <select data-a="lvsel" aria-label="선수 장면만"><option value="">모든 장면</option>${opt}</select></div>`;
}
function rpFind(g) { return (G.replays || []).findIndex(r => r.src === rpKey(g)); }
const rpKey = g => `${g.rpy || G.year}|${g.po ? 'p' + g.sid + '-' + g.gi : g.day}|${g.h}|${g.a}`;
function rpLabel(g) { const u = G.user, opp = g.h === u ? g.a : g.h, vs = `${g.h === u ? 'vs' : '@'} ${ABBR[opp]}`;
  if (g.po) return `${seasonLabel()} 플레이오프 ${G.po && G.po.rounds ? G.po.rounds[g.rd] : ''} ${g.gi}차전 ${vs}`;
  return `${seasonLabel()} 정규시즌 ${g.day + 1}번째 경기일 ${vs}`; }
function rpToggle(g) {   /* 명경기 보관/빼기 */
  G.replays = G.replays || []; const i = rpFind(g); if (i >= 0) { G.replays.splice(i, 1); return { ok: true, msg: '보관함에서 뺐습니다' }; }
  if (!g.ev) return { ok: false, msg: '중계 기록이 없는 경기입니다' }; if (G.replays.length >= RP_MAX) return { ok: false, msg: `보관함이 가득 찼습니다(최대 ${RP_MAX}경기) — 하나를 빼고 다시 보관하세요` };
  const c = JSON.parse(JSON.stringify(g)); c.src = rpKey(g); c.rp = rpLabel(g); c.rpy = G.year; delete c.po; delete c.sw; delete c.lock; G.replays.push(c); return { ok: true, msg: '명경기 보관함에 넣었습니다' };
}
function rpListCard() {   /* 일정 > 다시 보기: 중계 기록이 남은 경기 + 보관함 */
  const u = G.user, row = (g, v, lbl) => { const home = g.h === u, mf = home ? g.ph : g.pa, of = home ? g.pa : g.ph; return `<tr class="clk" data-a="rpopen" data-v="${v}"><td class="${mf > of ? 'good' : 'bad'}"><b>${mf > of ? '승' : '패'}</b></td><td class="small lvwrap">${esc(lbl)}</td><td class="r">${mf} : ${of}</td><td class="muted small">▶</td></tr>`; };
  const opp = g => `${g.h === u ? 'vs' : '@'} ${ABBR[g.h === u ? g.a : g.h]}`;
  const po = (G.poLog || []).map((g, i) => [g, i]).filter(([g]) => g.ev).reverse().map(([g, i]) => row(g, 'p' + i, `플레이오프 ${G.po && G.po.rounds ? G.po.rounds[g.rd] : ''} ${g.gi}차전 ${opp(g)}`));
  const rs = G.userLog.filter(g => g.ev).slice().reverse().map(g => row(g, g.day, `${g.day + 1}번째 경기일 ${opp(g)}`));
  const sv = (G.replays || []).map((g, i) => row(g, 'r' + i, g.rp)).reverse();
  return `<div class="card"><h3>다시 보기</h3><div class="small muted">중계 기록은 우리 팀 최근 ${LV_KEEP}경기와 이번 플레이오프만 남습니다. 오래 남기려면 경기센터에서 '명경기 보관'을 누르세요(최대 ${RP_MAX}경기).</div>
    ${po.length + rs.length ? `<table class="mt-8">${po.join('')}${rs.join('')}</table>` : '<div class="scrow empty">다시 볼 경기가 없습니다.</div>'}
    <h3 class="mt-14">명경기 보관함</h3>${sv.length ? `<table>${sv.join('')}</table>` : '<div class="scrow empty">보관한 경기가 없습니다.</div>'}</div>`;
}
/* ── 재생 ── */
let LV_TIMER = null;
const lvActive = () => UI.modal && UI.modal.t === 'box' && UI.modal.lv;
const lvGame = () => lvFind(UI.modal.v);
function lvFind(v) { const c = String(v)[0]; return c === 'p' ? (G.poLog || [])[+String(v).slice(1)] : c === 'r' ? (G.replays || [])[+String(v).slice(1)] : G.userLog.find(x => x.day === +v); }
function lvSync(g, st) {   /* 끝난 쿼터 수를 경기센터 쿼터 표(UI.modal.qs)와 맞춘다 → 바뀌면 전체 다시 그리기 */
  const E = lvEvents(g), nq = 4 + (g.ot || 0), nx = E[st.c], q = !nx ? nq : lvQ(nx.t);   // 다음 사건의 쿼터 앞까지가 끝난 쿼터
  if (UI.modal.qs !== q) { UI.modal.qs = q; return true; } return false;
}
function lvTick() {
  const st = lvActive(); if (!st || !st.play) { lvStop(); return; } const g = lvGame(); if (!g || !g.ev) { lvStop(); return; } const E = lvEvents(g);
  const K = lvKeep(g, st); if (K) { const nx = K.find(j => j >= st.c); st.c = nx == null ? E.length : nx + 1; } else st.c = Math.min(E.length, st.c + 1); if (st.c >= E.length) st.play = false;
  if (lvSync(g, st) || !st.play) { lvRender(); return; } const el = document.getElementById('lvLive'); if (el) el.outerHTML = lvLive(g, st); else lvRender();
}
function lvRender() {   /* 쿼터가 바뀌어 경기센터 전체를 다시 그릴 때 보던 자리(스크롤)를 지킨다 */
  const m = typeof document !== 'undefined' && document.querySelector ? document.querySelector('#modal .modal') : null, y = m ? m.scrollTop : 0; render();
  const m2 = m && document.querySelector('#modal .modal'); if (m2 && y) m2.scrollTop = y;
}
function lvStop() { if (LV_TIMER) { clearInterval(LV_TIMER); LV_TIMER = null; } }
function lvStart() { lvStop(); const st = lvActive(); if (!st || !st.play) return; LV_TIMER = setInterval(lvTick, Math.round(900 / st.sp)); }
function lvOpen(v, auto) {   /* 경기센터를 중계 모드로 연다 */
  lvStop(); UI.modal = { t: 'box', v, qs: 0, lv: { c: 0, play: !!auto, sp: 1 } }; render(); if (auto) lvStart();
}
function lvCtl(v) {
  const st = lvActive(); if (!st) return; const g = lvGame(); if (!g) return; const E = lvEvents(g);
  if (v === 'play') { if (st.c >= E.length) st.c = 0; st.play = true; } else if (v === 'pause') st.play = false;
  else if (v === 'speed') st.sp = st.sp === 1 ? 3 : st.sp === 3 ? 8 : 1;
  else if (v === 'qend') { const q = st.c ? lvQ(E[Math.min(st.c, E.length) - 1].t) : 0; let j = st.c; while (j < E.length && lvQ(E[j].t) <= q) j++; st.c = j; }
  else if (v === 'end') { st.c = E.length; st.play = false; } else if (v === 'restart') { st.c = 0; st.play = true; }
  else if (/^q\d$/.test(v)) { const q = +v.slice(1); let j = 0; while (j < E.length && lvQ(E[j].t) < q) j++; st.c = j; }   // 쿼터 건너뛰기: 그 쿼터 시작으로
  else if (v === 'fhl') st.f = 'hl'; else if (v === 'fall') st.f = null; else if (/^\d:\d+$/.test(v)) st.f = v; else if (v === 'fnone') st.f = null;
  else if (v === 'off') { lvStop(); delete UI.modal.lv; UI.modal.qs = null; render(); return; }
  lvSync(g, st); lvRender(); if (st.play) lvStart(); else lvStop();
}
const lvAuto = () => !!(G && G.lvAuto && G.user != null);
function lvResume() {   /* 중계를 보느라 멈춘 진행: 닫으면 이어 간다 */
  lvStop(); const A = UI.anim; if (A && A.lw && A.pause) { A.lw = false; A.pause = false; setTimeout(A.resume, 30); }
}
function lvQuarterList(snap, k) {   /* 직접 지휘 화면: 방금 끝난 쿼터 사건(최근 순) */
  if (!snap || !snap.ev) return ''; const g = { ev: snap.ev, h: snap.T[0].t, a: snap.T[1].t }, E = lvDecode(snap.ev), q = snap.stop, L = E.filter(z => lvQ(z.t) === q && z.c !== 5).reverse();
  return `<details class="mt-8"><summary class="small">${q + 1}쿼터 중계 (${L.length}개 장면)</summary><div class="ovf" style="max-height:220px"><table class="small lvpbp">${L.map(z => `<tr><td class="muted">${lvClock(z.t)}</td><td>${ABBR[[g.h, g.a][z.k]]}</td><td>${lvText(g, z)}</td></tr>`).join('')}</table></div></details>`;
}
