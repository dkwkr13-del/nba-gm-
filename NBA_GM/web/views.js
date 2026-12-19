'use strict';
/* 화면 조각(2026-12-15 엔진·화면 분리): 엔진 파일 안에 있던 HTML 그리기 함수를 옮겨 왔다. 엔진 상태를 읽기만 한다(render는 ui.js viewSandbox 안에서 돈다). */

/* ── engine.js에서 옮김 ── */
function injBodyTxt(p) { const B = p.injB; if (!B) return ''; return Object.keys(B).map(Number).sort((a, b) => B[b].n - B[a].n || B[b].g - B[a].g).map(i => `${INJ_BODY[i]} ${B[i].n}회(누적 ${B[i].g}경기)${injBodyMul(p, i) >= 2 ? ' <span class="bad">재부상 위험</span>' : ''}`).join(' · '); }

/* ── ratings.js에서 옮김 ── */
function rtShown(p) { const A = rtObsRaw(p, typeof obsV === 'function' ? obsV(p) : null); return A && A.map((v, i) => rt2k(RT_AT[i], v)); }
/* 세부 능력치(2026-12-19 다시 정리): 묶음별 칸 — 줄마다 능력치 하나, 등급 범위는 오른쪽 정렬, 색은 등급에만. 묶음 제목에 묶음 평균 등급, 눌러서 접기 */
/* 능력치 탭(2026-12-19 3차 구성): '얼마나 잘하나' — 등급 범위(숨은 값 보호), 신체만 실측 숫자.
   구성은 키 목록(RT_SECT)으로만 정한다: 능력치 키가 늘거나 이름이 바뀌어도 RT_AT에 있고 RT_KO에 이름이 있으면 그대로 나오고,
   어디에도 안 속한 키는 '기타' 묶음에 모인다. 강점·약점 표시는 스카우팅 리포트와 같은 기준(같은 포지션 대비 ±0.6 표준편차, C+ 이상 / F). */
const RT_SECT = [
  ['신체·운동능력', [['운동능력', ['spd', 'acc', 'vert', 'str', 'sta']]], 'body'],
  ['공격', [['슈팅', ['three', 'mid', 'ft']], ['마무리', ['close', 'layup', 'dunk', 'sdunk']], ['플레이메이킹', ['pass', 'handle', 'spdball', 'offball']], ['포스트', ['hook', 'postc']]]],
  ['수비·리바운드', [['외곽 수비', ['perim', 'lat', 'stl']], ['골밑 수비', ['intd', 'blk', 'diq']], ['리바운드·허슬', ['oreb', 'dreb', 'hus']]]],
  ['멘탈', [['농구 IQ', ['biq', 'siq', 'clutch']]]]];
const RT_TOP = [['운동능력', ['spd', 'acc', 'vert', 'str', 'sta']], ['슈팅', ['three', 'mid', 'ft']], ['마무리', ['close', 'layup', 'dunk', 'sdunk']], ['플레이메이킹', ['pass', 'handle', 'spdball', 'offball']], ['수비', ['perim', 'lat', 'stl', 'intd', 'blk', 'diq']], ['리바운드', ['oreb', 'dreb', 'hus']]];
function rtMarks(p, A) {   /* 키 → 'up'(강점) | 'dn'(약점) — 스카우팅 리포트와 같은 목록(강점 최대 4, 약점 최대 3) */
  const out = {}; if (typeof srRef !== 'function') return out; const g = rtGrp(p), ref = srRef()[g]; if (!ref) return out; const up = [], dn = [];
  RT_AT.forEach((k, i) => { if (A[i] == null || !ref.sd[i]) return; if (g === 'G' && ['intd', 'blk', 'oreb', 'postc', 'hook'].includes(k)) return; const z = ref.n >= 20 ? (A[i] - ref.m[i]) / ref.sd[i] : (A[i] - 70) / 10;   /* 리그 표본이 모자라면(개막 전 등) 리그 중간 70 기준 */
    if (z >= .6 && A[i] >= 69.5) up.push([k, z]); else if (z <= -.6 || A[i] < 49.5) dn.push([k, z]); });
  up.sort((x, y) => y[1] - x[1]).slice(0, 4).forEach(([k]) => out[k] = 'up'); dn.sort((x, y) => x[1] - y[1]).slice(0, 3).forEach(([k]) => out[k] = 'dn');
  return out;
}
function bodyTiles(p) {   /* 신체 실측(공개): 실제 선수 기록 → 컴바인 측정 순. 있는 칸만 */
  const r = p.real || {}, B = p.body || {}, bi = p.bio || {}, L = [], cm = x => x ? `${(+x).toFixed(x % 1 ? 1 : 0)}cm` : '';
  const ht = bi.ht || r.ht || (B.ht ? B.ht + 3.2 : null), wt = bi.wt || r.wt || B.wt, ws = bi.ws || r.ws || B.ws;
  if (ht) L.push(['키', cm(ht)]); if (wt) L.push(['몸무게', `${Math.round(wt)}kg`]); if (ws) L.push(['윙스팬', cm(ws) + (ht ? ` <span class="dim small">(${ws - ht >= 0 ? '+' : ''}${(ws - ht).toFixed(1)})</span>` : '')]); if (B.reach) L.push(['스탠딩 리치', cm(B.reach)]);
  return L.length ? tiles(L) : '';
}
function rtCard(p) {
  const A = rtShown(p); if (!A) return ''; const sd = rtSdShown(p), M = rtMarks(p, A), has = k => RT_IX[k] != null && A[RT_IX[k]] != null, val = k => A[RT_IX[k]];
  const used = new Set(), avg = ks => { const q = ks.filter(has); return q.length ? q.reduce((a, k) => a + val(k), 0) / q.length : null; };
  const row = k => { used.add(k); const mk = M[k] === 'up' ? ' ' + badge('강점', 'good') : M[k] === 'dn' ? ' ' + badge('약점', 'bad') : ''; const use = typeof RT_USE !== 'undefined' && RT_USE[k] ? ` <span class="rtuse" title="경기: ${RT_USE[k]}">경기</span>` : ''; return statRow(`${RT_KO[k] || k}${use}${mk}`, gradeChip(val(k), sd), { cls: 'rtr' }); };
  const block = (g, ks) => { const q = ks.filter(has); if (!q.length) return ''; const m = avg(q); return `<details class="rtgp" open><summary><b>${g}</b><span class="rtsum">${gradeChip(m, sd)}</span></summary>${q.map(row).join('')}</details>`; };
  const top = RT_TOP.map(([g, ks]) => { const m = avg(ks); return m == null ? '' : `<div class="tile"><span>${g}</span>${gradeChip(m, sd)}</div>`; }).join('');
  const secs = RT_SECT.map(([t, subs, kind]) => { const inner = subs.map(([g, ks]) => block(g, ks)).join(''); if (!inner) return '';
    return panel(t, `${kind === 'body' ? bodyTiles(p) : ''}<div class="rtgrid${kind === 'body' ? ' mt-8' : ''}">${inner}</div>`, { cls: 'rtsec' }); }).join('');
  const rest = RT_AT.filter(k => !used.has(k) && has(k)), etc = rest.length ? panel('기타', `<div class="rtgrid">${block('기타 능력치', rest)}</div>`, { cls: 'rtsec' }) : '';
  const src = p.real && p.real.src === 'stats' ? '실제 기록(Basketball-Reference 최근 3시즌, 출전 가중)을 리그 백분위로 옮긴 값에서 출발해 게임 속 성장·쇠퇴를 반영' : '기록이 없어 같은 유형 실제 선수를 본뜬 추정';
  return `<div class="rtc">${panel('한눈에', `<div class="tiles rttop"><div class="tile"><span>OVR</span>${gradeTxt(ovrRng(p), grL(o2k(obsV(p))))}</div>${top}</div>`, { right: `${typeof obsWho === 'function' ? obsWho(p) : '공개 추정'} · 범위 = 불확실성`, mt: 0 })}${secs}${etc}
  <details class="mt-8"><summary class="small muted">등급 읽는 법</summary><div class="small dim mt-4">${src}. 등급은 리그 안 순위 기준(A 상위권 · C 중간 · D 하위권)이고, 범위가 넓을수록 확신이 적습니다. 우리 선수는 코치진이 매일 봐서 좁고, 다른 팀 선수는 리그에서 뛴 시간이 쌓일수록 좁아집니다. 묶음 옆 등급은 그 묶음의 평균, 강점·약점은 같은 포지션 선수와 비교한 것입니다. <span class="rtuse">경기</span> 표시가 있는 능력치는 경기 계산에 직접 들어가고, 없는 능력치는 OVR·특기·스카우팅 설명에만 쓰입니다.${typeof RT_USE !== 'undefined' ? `<div class="mt-4">${Object.entries(RT_USE).map(([k, u]) => `${RT_KO[k] || k}: ${u}`).join(' · ')}</div>` : ''} 색: <span class="gchip g-A">A</span> <span class="gchip g-B">B</span> <span class="gchip g-C">C</span> <span class="gchip g-D">D</span> <span class="gchip g-F">F</span></div></details></div>`;
}
/* 플레이 경향(공개 기록 성향 p.tn) — 작은 칸 묶음 */
/* 성향 탭 ① 플레이 경향(2026-12-19 3차 구성): '어떻게 뛰나' — 공개 기록 숫자. 이름(RT_TX)으로 읽어서, 경향 칸이 늘거나 바뀌어도
   아는 이름은 제자리에, 모르는 이름은 '기타'에 나온다 */
const TN_KO = { three: ['3점', 'pct'], rim: ['림 근처', 'pct'], short: ['근거리', 'pct'], mid: ['중거리', 'pct'], usg: ['사용률', 'p0'], ast: ['어시스트율', 'p0'], tov: ['턴오버율', 'p0'], ftr: ['자유투 얻는 비율', 'r2'], dunk: ['덩크 비중', 'pct'], orb: ['공격 리바운드율', 'p1'], drb: ['수비 리바운드율', 'p1'], stl: ['스틸율', 'p1'], blk: ['블록율', 'p1'], pf: ['파울', 'p1'], astd3: ['어시스트 받은 3점', 'pct'] };
const TN_SECT = [['역할', ['usg', 'ast', 'tov', 'ftr']], ['수비·리바운드', ['drb', 'orb', 'stl', 'blk', 'pf']]], TN_SHOT = ['three', 'mid', 'short', 'rim'];
function rtTendCard(p) {
  const t = p.tn; if (!t) return ''; const tv = k => RT_TX[k] != null && t[RT_TX[k]] != null ? +t[RT_TX[k]] : null;
  const fm = k => { const v = tv(k), f = (TN_KO[k] || [k, 'r2'])[1]; return v == null ? '-' : f === 'pct' ? Math.round(v * 100) + '%' : f === 'p0' ? v.toFixed(0) + '%' : f === 'p1' ? v.toFixed(1) + '%' : v.toFixed(2); };
  const used = new Set(TN_SHOT), sh = TN_SHOT.filter(k => tv(k) != null), tot = sh.reduce((a, k) => a + tv(k), 0) || 1, CLS = { three: 'b1', mid: 'b2', short: 'b3', rim: 'b4' };
  const bar = sh.length ? `<div class="shotbar">${sh.map(k => `<i class="${CLS[k]}" style="width:${(tv(k) / tot * 100).toFixed(1)}%"></i>`).join('')}</div><div class="shotkey">${sh.map(k => `<span><i class="${CLS[k]}"></i>${TN_KO[k][0]} <b>${fm(k)}</b></span>`).join('')}</div>` : '';
  const secs = TN_SECT.map(([g, ks]) => { const q = ks.filter(k => tv(k) != null); q.forEach(k => used.add(k)); return q.length ? `<div class="mt-8"><div class="small muted mb-4">${g}</div>${tiles(q.map(k => [TN_KO[k][0], fm(k)]))}</div>` : ''; }).join('');
  ['dunk', 'astd3'].forEach(k => used.add(k));
  const etc = RT_TN.filter(k => !used.has(k) && tv(k) != null), ex = ['dunk', 'astd3'].filter(k => tv(k) != null);
  const more = ex.length || etc.length ? `<div class="mt-8"><div class="small muted mb-4">슛 세부·기타</div>${tiles(ex.concat(etc).map(k => [(TN_KO[k] || [k])[0], fm(k)]))}</div>` : '';
  const sty = typeof srStyle === 'function' ? srStyle(p) : [];
  return panel('플레이 경향', `${sty.length ? `<div class="tchips mb-8">${sty.map(x => badge(x)).join('')}</div>` : ''}<div class="small muted mb-4">슛 구성</div>${bar}${secs}${more}<div class="small dim mt-6">공개 기록 기준입니다. 경기 기록(리바운드·어시스트·스틸·블록·슛 구성)은 이 경향대로 나뉩니다.</div>`, { right: '숫자 = 공개 기록' });
}
/* 성향 탭 한 번에(2026-12-19): 계약 성향(등급 범위) · 성격 관찰(단서만) · 라커룸 성향(우리 선수) · 플레이 경향 */
function traitsPane(p) {   /* 성향 탭: ① 플레이 경향(숫자) ② 성격(말: 실제 선수 성격·사건 단서·라커룸) ③ 계약 성향(등급 범위) */
  const fa = typeof faPrefCard === 'function' ? faPrefCard(p) : '', ps = typeof psCard === 'function' ? psCard(p) : '';   /* 단서가 없는 다른 팀 선수는 빈 카드를 두지 않는다(우리 선수는 psCard가 안내) */
  const soc = p.team === G.user && typeof chemSocial === 'function' ? chemSocial(p) : [], real = typeof realTraitsHtml === 'function' ? realTraitsHtml(p) : '';
  const per = real || soc.length ? panel('성격', `${real}${soc.length ? `<div class="${real ? 'mt-8' : ''}"><div class="small muted mb-4">라커룸 성향 (코치진 관찰)</div><div class="tchips">${soc.map(x => badge(esc(x))).join('')}</div></div>` : ''}`, { right: '말로만 · 점수 비공개' }) : '';
  return `${rtTendCard(p)}${per}${ps}${fa}`;
}
/* 수상 내역(2026-12-19): 게임 속 시즌별 수상(p.hon.y)과 우승. 실제 NBA 과거 수상 기록은 데이터가 없어 넣지 않는다 */
const AW_KO = { mvp: 'MVP', fmvp: '파이널 MVP', dpoy: '올해의 수비수', roy: '신인왕', smoy: '올해의 식스맨', mip: '기량발전상', cpoy: '올해의 클러치 선수', scor: '득점왕', a1: '올-NBA 1팀', a2: '올-NBA 2팀', a3: '올-NBA 3팀', ad1: '올디펜시브 1팀', ad2: '올디펜시브 2팀', ar1: '올루키 1팀', ar2: '올루키 2팀', as: '올스타', pom: '이달의 선수', rom: '이달의 신인', pow: '이주의 선수', asgmvp: '올스타전 MVP', cupmvp: 'NBA 컵 MVP', ring: '우승' };
const AW_ORD = ['ring', 'mvp', 'fmvp', 'dpoy', 'roy', 'smoy', 'mip', 'cpoy', 'scor', 'a1', 'a2', 'a3', 'ad1', 'ad2', 'ar1', 'ar2', 'as', 'asgmvp', 'cupmvp', 'pom', 'rom', 'pow'];
function awardsCard(p) {   /* 수상 내역: 게임 속 시즌별 수상(p.hon.y)과 우승. 실제 NBA 과거 수상은 데이터가 없어 넣지 않는다 */
  const by = {}, add = (y, k) => (by[y] = by[y] || []).push(k);
  for (const e of ((p.hon && p.hon.y) || [])) if (AW_KO[e.k]) add(e.y, e.k);
  if (G.champs) for (const h of (p.hist || [])) if (G.champs.some(c => c.y === seasonLabel(h[0]) && c.t === h[3])) add(h[0], 'ring');
  const Y = Object.keys(by).map(Number).sort((a, b) => b - a), cnt = {}; for (const y of Y) for (const k of by[y]) cnt[k] = (cnt[k] || 0) + 1;
  /* 합계는 수상 횟수(p.hon 카운터, honText) 기준 — 옛 세이브는 시즌별 기록(y)이 일부만 있을 수 있다 */
  const ht = typeof honText === 'function' && p.hon ? honText(p).split(' · ').filter(Boolean) : [], ext = ['asgmvp', 'cupmvp', 'pom', 'rom', 'pow'].filter(k => cnt[k]).map(k => `${AW_KO[k]}${cnt[k] > 1 ? ' ' + cnt[k] + '회' : ''}`);
  const TL = (cnt.ring ? [`우승 ${cnt.ring}회`] : []).concat(ht, ext), tot = TL.map(x => badge(x, /^(우승|MVP|파이널 MVP|DPOY)/.test(x) ? 'gold' : '')).join(' ');
  const body = Y.length || TL.length ? `<div class="tchips">${tot}</div>${Y.length ? dataTable([['시즌'], ['수상·선정']], Y.map(y => `<tr><td class="dim">${seasonLabel(y)}</td><td>${AW_ORD.filter(k => by[y].includes(k)).map(k => AW_KO[k]).join(' · ')}</td></tr>`), { cls: 'awt mt-8' }) : ''}` : '<div class="small muted">게임 속 수상·선정 기록이 아직 없습니다.</div>';
  const hp = typeof hofPts === 'function' ? hofPts(p) : 0, hw = hp && typeof hofWord === 'function' ? hofWord(hp) : '';
  return panel('수상 내역', body + (hp ? `<div class="small mt-6">명예의 전당 점수 <b>${hp}</b>${hw ? ` · ${hw}` : ''} <span class="dim">(우승·MVP·올NBA·올스타 같은 게임 속 기록 합산, 75점 이상이면 입성 확실)</span></div>` : '') + '<div class="small dim mt-6">게임을 시작한 시즌부터 쌓입니다. 실제 NBA의 지난 수상 기록은 아직 게임 데이터에 없습니다.</div>', { right: '게임 속 기록' });
}
/* ── game.js에서 옮김 ── */
function ovrRng(p) { const v = obsV(p), s = obsSd(p); return grR(o2k(v - s), o2k(v + s)); }   /* 카드용: 범위 */

/* ── chem.js에서 옮김 ── */
// ── 화면: 선수단 '라커룸' 카드 (말·사건만) ──
function chemTrend(u) { const C = ensureChem(), tg = chTarget(u).v + (C.shock[u] || 0), v = chemOf(u) + (C.shock[u] || 0); return tg - v > 4 ? '좋아지는 중' : v - tg > 4 ? '나빠지는 중' : '큰 변화 없음'; }
function chemCard() {
  const C = ensureChem(), u = G.user; if (!C || u == null) return ''; const v = chemOf(u) + (C.shock[u] || 0), w = chWord(v), cls = w === '단단함' || w === '좋음' ? 'good' : w === '보통' ? '' : 'warn';
  const why = chWhyWords(u).slice(0, 4), news = G.teams[u].filter(p => (p.chG || 0) < 15 && p.chT === u).map(p => p.name), K = C.known.filter(k => k.y === G.year && [k.a, k.b].every(id => { const q = findPlayer(id); return q && q.team === u; })).slice(-4);
  const ld = chLeaders(u).map(p => p.name);
  return `<div class="card mb-12"><h3>라커룸 분위기 <span class="tag ${cls}">${w}</span> <span class="r small muted">${chemTrend(u)} · 코치진 보고(숫자 비공개)</span></h3>
    <div class="small">${why.length ? why.map(x => '· ' + esc(x)).join('<br>') : '· 아직 판단할 만큼 경기를 치르지 않았습니다.'}</div>
    ${news.length ? `<div class="small mt-6">적응 중인 새 얼굴: ${news.map(esc).join(', ')}</div>` : ''}${ld.length && !why.some(x => /라커룸 리더/.test(x)) ? `<div class="small mt-6">라커룸 리더: ${ld.map(esc).join(', ')}</div>` : ''}
    ${K.length ? `<div class="small mt-6">드러난 마찰: ${K.map(k => `${esc(findPlayer(k.a).name)} ↔ ${esc(findPlayer(k.b).name)} (${CH_WHY[k.why] || '불화'} · ${esc(k.how)})`).join(', ')}</div>` : ''}
    ${C.log.length ? `<div class="small muted mt-6">최근: ${C.log.slice(-3).reverse().map(l => `${l.d.slice(5)} ${esc(l.txt)}`).join(' / ')}</div>` : ''}
    <div class="small dim mt-6">분위기는 경기력에 작게 반영됩니다. 선수 성향·궁합 점수는 공개되지 않으며, 마찰은 사건이나 면담으로 드러난 것만 표시합니다.</div></div>`;
}

/* ── persona.js에서 옮김 ── */
function psSummary(L) {   // 관찰 단서 → 축별 말(숫자 없음)
  const out = [];
  for (const [ax, name] of PS_AX) {
    const up = L.filter(o => o.k === ax + '+').length, dn = L.filter(o => o.k === ax + '-').length; if (!up && !dn) continue;
    if (up && dn) out.push(`${name}: 단서가 엇갈림(+${up}/−${dn}) — 아직 판단하기 이르다`);
    else { const k = ax + (up ? '+' : '-'), n = up || dn; out.push(n >= 2 ? `${name}: ${PS_WORD[k]} (추정 · 관찰 ${n}건)` : `${name}: ${PS_WORD[k]}일 수도 있다 (단서 1건)`); }
  }
  return out;
}
function psCard(p) {
  if (G.user == null || !p) return ''; const L = (G.psObs && G.psObs[p.id]) || [], mine = p.team === G.user; if (!L.length && !mine) return '';
  const sum = psSummary(L);
  const body = L.length ? `${sum.map(s => `<div class="small">· ${esc(s)}</div>`).join('')}${dataTable([['날짜'], ['출처'], ['단서']], L.slice().reverse().map(o => `<tr><td class="dim small">${esc(o.d.slice(2))}</td><td class="small muted">${esc(o.src)}</td><td class="small wr">${esc(o.txt)}</td></tr>`), { cls: 'mt-6' })}` : '<div class="small muted">아직 관찰된 단서가 없습니다. 면담·연장 협상·프리시즌 캠프·라커룸 이야기에서 드러납니다.</div>';
  return panel('성향 관찰', body + '<div class="small dim mt-6">성격 점수나 유형은 공개되지 않습니다. 단서는 우연일 수 있어 같은 방향이 쌓일수록 믿을 만해집니다.</div>', { right: '사건에서 드러난 단서만 · 추정' });
}
/* ── aiplan.js에서 옮김 ── */
function glFrontHtml() {
  const rows = [...Array(30).keys()].filter(t => t !== G.user).map(t => [t, glStance(t)]).filter(x => x[1]), ord = Object.keys(GL_KO), key = t => ord.indexOf(aiGoalOf(t).dir);
  rows.sort((a, b) => key(a[0]) - key(b[0]) || ratingEst(b[0]) - ratingEst(a[0]));
  return `<div class="card"><h3>구단 방향 <span class="r small muted">언론·업계 평가 기준</span></h3><table class="mrows"><tr><th>팀</th>${G.phase === 'reg' && G.S ? '<th class="r">승-패</th>' : ''}<th>방향</th><th>마감 시장</th><th>재정</th><th>이유</th></tr>${rows.map(([t, s]) => `<tr class="clk" data-a="team" data-v="${t}"><td class="nm"><b>${TEAMS[t][1]}</b></td>${G.phase === 'reg' && G.S ? `<td class="r" data-l="승-패">${G.S.rec[t].join('-')}</td>` : ''}<td><b>${s.dir}</b></td><td data-l="마감">${s.mk || '-'}</td><td data-l="재정">${s.fin || '-'}</td><td class="small wr full">${s.why.join(', ') || '-'}</td></tr>`).join('')}</table>
  <div class="small muted mt-6">보도와 업계 평가를 모은 것이라 실제 구단 내부 판단과 다를 수 있습니다. 성적·부상·연봉 사정에 따라 시즌 중에도 바뀝니다.</div></div>`;
}

/* ── rumor.js에서 옮김 ── */
// 기자별 공개 적중 기록(해결된 보도만 — 관측값)
/* 판정 대상: 진행 중인 거래(관심·논의·합의 임박)를 보도한 건만. '시장에 내놓았다'는 보도가 거래 없이 잦아든 것은 틀린 보도로 세지 않는다 */
function rmRecord(repId) { const L = ensureRumor().filter(r => r.rep === repId && ['confirmed', 'corrected', 'faded', 'denied'].includes(r.st) && (r.st === 'confirmed' || r.b != null || r.str !== '약'));
  return { n: L.length, hit: L.filter(r => r.st === 'confirmed').length, open: ensureRumor().filter(r => r.rep === repId && r.st === 'open').length }; }
// ── 화면: 리그 → 소문·보도 ──
function rumorPage() {
  const L = ensureRumor().slice().reverse(), chip = st => `<span class="tag ${st === 'confirmed' ? 'good' : st === 'corrected' ? 'warn' : st === 'open' ? 'gold' : 'muted'}">${RM_ST[st]}</span>`;
  const row = r => { const X = findPlayer(r.pid), rep = r.rep && rmRep(r.rep), mine = X && X.team === me();
    return `<tr><td class="dim small">${r.d.slice(2)}</td><td>${chip(r.st)}</td><td class="small">${RM_SRC[r.src]}${rep ? `<br><span class="dim">${rep.outlet}</span>` : ''}</td>
      <td class="nm" style="white-space:normal">${esc(r.hist[0].txt)}${r.hist.length > 1 ? `<div class="small mt-6">${r.hist.slice(1).map(h => `<div class="${h.st === 'corrected' ? 'warn' : h.st === 'confirmed' ? 'good' : 'muted'}">↳ ${h.d.slice(2)} ${esc(h.txt)}</div>`).join('')}</div>` : ''}</td>
      <td class="small"><div class="rmbt">${r.st === 'open' && rep && !r.asked ? `<button class="btn s" data-a="rmask" data-v="${r.id}">기자에게 확인</button>` : ''}${r.st === 'open' && X && !mine && X.team === r.s && r.s !== me() && G.phase === 'reg' && !G.flags.deadlinePassed ? `<button class="btn s" data-a="rmtalk" data-v="${r.id}">${ABBR[r.s]}에 직접 문의</button>` : ''}${X ? `<button class="btn s ghost" data-a="player" data-v="${X.id}">선수</button>` : ''}</div></td></tr>`; };
  const reps = RM_REP.map(rep => { const k = rmRecord(rep.id), rl = rmRel(rep.id), last = (G.mbrief || {})[rep.id], cd = last != null && (G.clock || 0) - last < 30; return `<tr><td class="nm"><b>${rep.name}</b> <span class="dim small">${rep.outlet}</span></td><td class="r" data-l="적중/판정">${k.n ? `${k.hit}/${k.n}` : '기록 없음'}</td><td class="r dim" data-l="진행 중">${k.open}</td><td class="r small" data-l="관계">${rmRelLabel(rl)}</td><td class="r">${rl == null ? '' : `<button class="btn s ghost" data-a="rmbrief" data-v="${rep.id}" ${cd ? 'disabled' : ''}>비공개 면담</button>`}</td></tr>`; }).join('');
  return `<div class="grid g2 gtop"><div class="card" style="grid-column:1/-1"><h3>소문·보도 원장 <span class="r small muted">공식 거래 기록과 별개 · 확인·정정 이력은 지우지 않음</span></h3>
    <div class="small muted mb-8">구분: <b>공식 발표</b>(거래 기록) · <b>기자 취재</b> · <b>업계 소문</b> · <b>에이전트 주장</b>. 보도는 기자가 실제로 들은 만큼만 맞습니다. 행선지가 틀리거나 진행 단계가 부풀려질 수 있습니다.</div>
    ${L.length ? `<table class="mrows"><tr><th>날짜</th><th>상태</th><th>출처</th><th>내용 · 이후 경과</th><th></th></tr>${L.slice(0, 60).map(row).join('')}</table>` : '<div class="scrow empty">아직 소문이 없습니다. 시즌이 진행되면 트레이드 시장 소식이 들려옵니다.</div>'}</div>
    ${rmQueueCard()}${pubSayCard()}${rmLogCard()}<div class="card"><h3>기자 적중 기록 <span class="r small muted">거래 진행을 보도한 건 중 공식 확인</span></h3><table class="mrows"><tr><th>기자 · 매체</th><th class="r">적중/판정</th><th class="r">진행 중</th><th class="r">관계</th><th></th></tr>${reps}</table>
    <div class="small muted mt-8">적중 기록은 지금까지 공개된 결과만으로 셉니다. 기자의 실제 정보력은 알 수 없습니다. 관계가 좋은 기자는 보도 전에 귀띔을 주기도 하지만, 귀띔도 틀릴 수 있습니다. 관계는 구단 미디어 평판과 개별 면담으로 쌓이고, 관리하지 않으면 식습니다.</div></div></div>`;
}
// 선수 카드용: 이 선수에 대한 소문
function rumorCard(p) { const L = ensureRumor().filter(r => r.pid === p.id).slice(-4).reverse(); if (!L.length) return '';
  return panel('보도·소문', L.map(r => `<div class="small rmrow">${badge(RM_ST[r.st], r.st === 'confirmed' ? 'good' : r.st === 'corrected' ? 'warn' : r.st === 'open' ? 'gold' : '')} <span class="dim">${r.d.slice(2)} · ${RM_SRC[r.src]}</span> — ${esc(r.hist[r.hist.length - 1].txt)}</div>`).join(''), { right: '확인되지 않은 정보 포함' }); }
function pubSayCard() { const L = (G.pubSay || []).slice(-8).reverse(); if (!L.length) return '';
  return `<div class="card"><h3>단장 공개 발언 <span class="r small muted">기자들이 기억합니다</span></h3><table>${L.map(s => `<tr><td class="dim small">${s.d.slice(2)}</td><td class="small" style="white-space:normal">${PS_TXT[s.kind]}${s.txt ? ` — ${esc(s.txt)}` : ''}${s.br ? `<div class="warn">↳ ${s.br.d.slice(2)} ${esc(s.br.name)} ${s.kind === 'rebuild' ? '영입' : '이적'}${s.ans ? ` · 해명: ${esc(s.ans)}` : ''}</div>` : ''}</td><td><span class="tag ${s.st === 'kept' ? 'good' : s.st === 'broken' ? 'warn' : s.st === 'open' ? 'gold' : 'muted'}">${PS_ST[s.st]}</span></td></tr>`).join('')}</table></div>`; }
/* 화면: 보도 예정 귀띔 카드(보류 요청) · 기자 관계 열 */
function rmLogCard() {
  const L = (G.mrelLog || []).slice(-8).reverse(); if (!L.length) return '';
  return `<div class="card"><h3>관계 변화 이력 <span class="r small muted">말과 행동이 쌓은 평판</span></h3>${L.map(z => `<div class="small"><span class="tag ${z.up ? 'good' : 'warn'}">${z.up ? '좋아짐' : '나빠짐'}</span> ${z.d.slice(2)} · ${z.rep ? rmRep(z.rep).name : '기자 전체'} — ${esc(z.why)}${z.from && z.from !== z.to ? ` <span class="dim">(${z.from} → ${z.to})</span>` : ''}</div>`).join('')}</div>`;
}
function rmQueueCard() {
  const L = (G.rmQ || []).filter(q => q.tip && q.k === 'leak'); if (!L.length) return '';
  return `<div class="card" style="grid-column:1/-1"><h3>보도 예정 <span class="r small muted">귀띔으로 먼저 알게 된 보도</span></h3>${L.map(q => { const X = findPlayer(q.o.pid), rep = rmRep(q.o.rep), left = Math.max(0, q.pub - (G.clock || 0));
    return `<div class="scrow"><div class="small"><b>${X ? esc(X.name) : '선수'}</b> 트레이드 논의 — ${rep.outlet}, ${left}일 안에 보도${q.held === 1 ? ' (보류 받아들여짐)' : q.held === 2 ? ' (보류 거절됨)' : ''}</div>
      ${q.held ? '' : `<button class="btn s" data-a="rmhold" data-v="${q.id}">보도 보류 요청</button>`}</div>`; }).join('')}</div>`;
}

/* ── wait.js에서 옮김 ── */
function waitCard() { const L = (G.dealWait || []).filter(o => o.st === 'open' || o.st === 'agreed' || o.st === 'countered' || (o.d1 && o.d1 === dateStr())).slice(-8).reverse(); if (!L.length) return '';
  return `<div class="card mb-12"><h3>보낸 계약 제안 <span class="r small muted">답은 예정일에 소식함으로</span></h3><table class="mrows">${L.map(o => `<tr><td class="nm"><b>${esc(o.name)}</b></td><td class="small">${o.kind === 'fa' ? 'FA' : '재계약'} · ${mon(o.sal)}×${o.yrs}년${o.T && o.T.opt ? ' ' + o.T.opt : ''}${o.T && o.T.ntc ? ' · NTC' : ''}</td><td class="small"><span class="tag ${o.st === 'agreed' ? 'good' : o.st === 'open' || o.st === 'countered' ? 'gold' : 'muted'}">${DW_ST[o.st]}</span>${o.st === 'open' ? ` <span class="dim">${o.when ? `${o.when} 답 예정` : `${waitLeft(o)}일 안`}</span>` : ''}</td><td class="r">${o.st === 'open' ? btn('철회', 'dwx', { s: 1, v: o.id }) : o.st === 'agreed' ? btn('소식함에서 서명', 'gotoinbox', { s: 1 }) : o.st === 'countered' ? btn('소식함에서 답', 'gotoinbox', { s: 1 }) : ''}</td></tr>`).join('')}</table></div>`; }

/* ── scouting.js에서 옮김 ── */
let SR_REF = null;   /* 화면 전용 캐시(숫자만 담는다) — 격리 밖 진짜 리그(viewRealG) 단위로 그리기 사이에 다시 쓴다 */
function srRef() {   /* 포지션군별 화면 능력치 평균·표준편차(하루 한 번 계산) */
  const key = G.year + ':' + (G.S ? G.S.day : -1) + ':' + G.phase; if (SR_REF && SR_REF.key === key && SR_REF.g === viewRealG()) return SR_REF;
  const acc = { G: [], W: [], B: [] }; for (const L of Object.values(G.teams)) for (const q of L) if (q.at) acc[rtGrp(q)].push(q.at.map((v, i) => rt2k(RT_AT[i], v)));
  const ref = { key, g: viewRealG() }; for (const g in acc) { const A = acc[g], n = A.length || 1; const m = RT_AT.map((k, i) => A.reduce((a, r) => a + r[i], 0) / n), sd = RT_AT.map((k, i) => Math.max(4, Math.sqrt(A.reduce((a, r) => a + (r[i] - m[i]) ** 2, 0) / n))); ref[g] = { m, sd, n: A.length }; }
  return (SR_REF = ref);
}
function srConf(p) { const s = obsSd(p); return s <= .6 ? '확신 높음' : s <= 1.2 ? '어느 정도 확신' : s <= 2 ? '표본이 더 필요' : '판단 유보 단계'; }
function srStyle(p) {   /* 기록 성향(공개 기록 비율)을 말로: 리그 평균 대비 뚜렷한 것만 */
  const t = p.tn; if (!t) return []; const o = [];
  if (t[0] >= .5) o.push('슛의 절반 이상을 3점으로 던지는 슈터형'); else if (t[0] <= .12) o.push('3점을 거의 던지지 않음');
  if (t[1] >= .42) o.push('림 근처 마무리 위주'); if (t[3] >= .2) o.push('중거리 비중이 큰 편');
  if (t[4] >= 28) o.push('팀 공격의 중심(사용률 높음)'); else if (t[4] <= 14) o.push('공을 오래 쥐지 않는 역할');
  if (t[5] >= 28) o.push('주 볼 배급원'); else if (t[5] >= 20) o.push('패스로 기회를 만드는 편');
  if (t[7] >= .4) o.push('파울을 잘 얻어냄'); if (t[10] >= 22) o.push('수비 리바운드를 적극적으로 걷어냄'); if (t[9] >= 9) o.push('공격 리바운드 가담이 많음');
  if (t[12] >= 4) o.push('골밑 블록 위협'); if (t[11] >= 2.2) o.push('스틸로 공을 뺏는 수비'); if (t[6] >= 15) o.push('턴오버가 잦은 편');
  return o.slice(0, 4);
}
function srOutlook(p) {   /* 발전 전망: 나이·관측 추이·스카우트 상한(범위)만 */
  const a = p.age, H = (p.hist || []).filter(h => h[5] != null), tr = H.length >= 2 ? H[H.length - 1][5] - H[H.length - 2][5] : null;
  const ceil = p.estCeil != null && a <= 24 && (p.draftYear != null ? G.year - p.draftYear <= 3 : true) ? ` 스카우트가 본 상한은 ${ceilShow(p)} 범위입니다.` : '';
  const base = a <= 21 ? '아직 몸과 기술이 다 자라지 않은 나이라 성장 여지가 큽니다.' : a <= 24 ? '성장 구간이 남아 있어 한두 단계 더 오를 수 있습니다.' : a <= 27 ? '전성기에 들어서는 나이입니다. 큰 변화보다 지금 수준이 이어질 가능성이 큽니다.' : a <= 30 ? '전성기 나이입니다. 운동능력은 서서히 꺾이기 시작할 수 있습니다.' : a <= 33 ? '운동능력부터 하락이 시작되는 나이입니다. 슈팅·농구 IQ가 버팀목입니다.' : '하락 위험이 큰 나이입니다. 큰 부상 뒤에는 기량이 크게 꺾일 수 있습니다.';
  const t = tr == null ? '' : tr >= 1.5 ? ' 지난 시즌보다 평가가 올라 상승세입니다.' : tr <= -1.5 ? ' 지난 시즌보다 평가가 내려갔습니다.' : '';
  return base + t + ceil;
}
function scoutRepCard(p) {
  if (!p || typeof obsV !== 'function') return ''; const A = typeof rtShown === 'function' ? rtShown(p) : null, v = o2k(obsV(p)), g = A ? rtGrp(p) : null;
  const who = obsWho(p), own = isOwnObs(p), R = p.team == null && p.tc != null && typeof curReports === 'function' && G.scouts ? curReports(p) : [];
  let str = [], wk = [], z0 = [];
  if (A) { const ref = srRef()[g], z = z0 = RT_AT.map((k, i) => [k, ref.n >= 20 ? (A[i] - ref.m[i]) / ref.sd[i] : (A[i] - 70) / 10, A[i]]).filter(([k]) => !(g === 'G' && ['intd', 'blk', 'oreb', 'postc', 'hook'].includes(k)));
    const nm = ([k, , x]) => `${RT_KO[k]} <b class="${grCls(grL(x))}">${grL(x)}</b>`;
    str = z.filter(x => x[1] >= .6 && x[2] >= 69.5).sort((a, b) => b[1] - a[1]).slice(0, 4).map(nm); wk = z.filter(x => x[1] <= -.6 || x[2] < 49.5).sort((a, b) => a[1] - b[1]).slice(0, 3).map(nm); }   /* 강점 = 포지션 평균보다 뚜렷이 높고 리그 기준 C+ 이상, 약점 = 뚜렷이 낮거나 F */
  const grp = (ks) => { if (!A) return '—'; const x = ks.reduce((a, k) => a + A[RT_IX[k]], 0) / ks.length; return grL(x); };
  const sty = srStyle(p), arch = ARCH_KO[p.arch] ? ARCH_KO[p.arch] + (p.arch2 && ARCH_KO[p.arch2] ? ' / ' + ARCH_KO[p.arch2] : '') : '';
  const src = own ? '코치진 평가 — 훈련·경기를 매일 지켜본 판단이라 범위가 좁습니다' : p.team == null && p.tc != null && !obsMin(p) ? `스카우트 종합 — 현재 보고서 ${R.length}건${R.length ? ` (${[...new Set(R.map(r => r.nm))].join(', ')})` : ', 담당 스카우트 없이 공개 정보뿐'}` : `프로 스카우팅 — 공개 기록·영상 기준(리그 누적 출전 ${Math.round(obsMin(p)).toLocaleString()}분)`;
  /* 2026-12-19 가독성: 강점·약점은 '이름 등급' 칩, 묶음 평가는 이름 바로 옆에 등급이 붙는 격자, 전망은 문단 */
  const nmc = ([k, , x]) => `<span class="gpill">${RT_KO[k]} ${gradeTxt(grL(x))}</span>`, B = [['슈팅', ['three', 'mid', 'ft']], ['마무리', ['close', 'layup', 'dunk']], ['플레이메이킹', ['pass', 'handle', 'spdball']], ['외곽 수비', ['perim', 'lat', 'stl']], ['골밑 수비', ['intd', 'blk', 'diq']], ['리바운드', ['oreb', 'dreb']], ['운동능력', ['spd', 'acc', 'vert', 'str']]];
  const strH = A ? z0.filter(x => x[1] >= .6 && x[2] >= 69.5).sort((a, b) => b[1] - a[1]).slice(0, 4).map(nmc) : [], wkH = A ? z0.filter(x => x[1] <= -.6 || x[2] < 49.5).sort((a, b) => a[1] - b[1]).slice(0, 3).map(nmc) : [];
  const sw = (l, L, cls) => `<div class="srep-sw ${cls}"><span class="srep-l">${l}</span><div class="srep-c">${L.length ? L.join('') : '<span class="dim small">리그 수준에서 내세울 무기는 아직 없음</span>'}</div></div>`;
  const body = `<div class="srep-lead"><b>${SR_POS[posKo(p)] || posKo(p)} · ${esc(arch)}</b> — 지금 기량은 <b>${srRole(v)}</b>(OVR ${gradeTxt(ovrRng(p), grL(v))})로 봅니다.</div>
  ${sw('강점', strH, 'up')}${wkH.length ? sw('약점', wkH, 'dn') : ''}
  <div class="srep-h">묶음 평가</div><div class="srep-grid">${B.map(([l, ks]) => `<div class="sg"><span>${l}</span>${A ? gradeTxt(grp(ks)) : '<b class="dim">—</b>'}</div>`).join('')}</div>
  <div class="srep-h">전망</div><div class="srep-out">${srOutlook(p)}</div>
  <div class="small dim mt-8">${src}. 강점·약점은 같은 포지션 리그 선수와 비교한 것입니다. 어디까지 클지는 정해진 숫자가 아니라 관측이 쌓이며 바뀌는 판단입니다.</div>`;
  return panel('스카우팅 리포트', body, { right: `${who} · ${srConf(p)}` });
}

/* ── college.js 화면 ── */
/* 후보 이름 → 스카우트 보고서(지금 클래스), 지명된 선수 → 선수 카드, 그 밖에는 글자만 */
function prLnk(p, cls) { const C = (G.phase === 'draft' && G.draft ? G.draft.cls : G.scout) || [];
  if (C.includes(p)) return `<span class="clk lnk ${cls || ''}" data-a="prospect" data-v="${p.id}">${esc(p.name)}</span>`;
  if (findPlayer(p.id) || (G.stash || []).includes(p)) return `<span class="clk lnk ${cls || ''}" data-a="player" data-v="${p.id}">${esc(p.name)}</span>`;
  return `<span class="${cls || ''}">${esc(p.name)}</span>`; }
/* 후보 카드: 팀 성적·토너먼트·최근 5경기 */
function clCard(p, L) {
  const X = clCtx(p); if (!X) return ''; const t = L.team, r = clRec(t, Math.min(X.d, 67), X.C), P = clPoll(Math.min(X.d, 68), X.C), rk = P.indexOf(t), fate = clFate(t, X.d, X.C);
  const last = L.games.slice(-5).reverse().map(e => `<tr><td class="muted">${clDateTxt(e.d, X.C.Y)}</td><td class="wr">${e.at === '원정' ? '@' : e.at === '중립' ? 'vs' : ''} ${esc(clName(e.opp))}${e.g.rd ? ` <span class="muted small">${e.g.k === 'ncaa' ? 'NCAA ' + CL_RD[e.g.rd] : esc(e.g.rd)}</span>` : ''}</td><td class="${e.w ? 'good' : 'bad'}">${e.w ? '승' : '패'} ${e.sc}</td><td class="r hm">${e.min}분</td><td class="r"><b>${e.pts}</b>점 ${e.reb}리 ${e.ast}어</td></tr>`).join('');
  return `<div class="small mt-6"><b>${esc(clName(t))}</b>${p.clFrom && p.clY === p.draftYear ? ` <span class="muted">(이적생 · 지난 시즌 ${esc(p.clFrom)})</span>` : ''} ${r ? `${r.w}승 ${r.l}패 (컨퍼런스 ${r.cw}-${r.cl})` : ''}${rk >= 0 ? ` · AP ${rk + 1}위` : ''}${fate ? ' · ' + fate : ''}</div>
  ${last ? `<div class="oa mt-4"><table class="small"><tr><th>날짜</th><th>상대</th><th>결과</th><th class="r hm">출전</th><th class="r">기록</th></tr>${last}</table></div>` : ''}`;
}
const clDateTxt = (d, Y) => { const [, m, dd] = dayDate(2026 + Y, d); return `${m}/${dd}`; };
/* 스카우트 › 대학 리그 탭: AP 25 · 컨퍼런스 순위 · NCAA 토너먼트 · 역대 우승 */
function clPage() {
  const V = typeof clView === 'function' ? clView() : null, C = V && V.C, hist = (G.clHist || []).slice().reverse();
  const H = hist.length ? `<div class="card mt-12"><h3>역대 NCAA 우승</h3>${hist.map(h => `<div class="small">${seasonLabel(h.y)} <b>${esc(h.ch)}</b> ${h.sc} ${esc(h.ru)}</div>`).join('')}</div>` : '';
  if (!C) return `<div class="card">대학 시즌은 드래프트 후보 클래스가 정해지면 시작합니다. 11월 초 개막 · 3월 중순 76팀 NCAA 토너먼트 · 4월 5일 결승.</div>` + H;
  const d = V.d, { T } = clTeams(), cls = V.cls, nP = t => cls.filter(p => clTeamOf(p) === t).sort((a, b) => b.board - a.board);
  if (d < 7) return `<div class="card"><h3>${seasonLabel(V.Y)} 대학 농구</h3><div class="small">11월 초에 개막합니다. 프리시즌 AP 1위 후보: ${clPoll(0).slice(0, 5).map(t => esc(clName(t))).join(', ')}</div></div>` + H;
  const dd = Math.min(d, 67), st = C.stand(dd), P = clPoll(d), cfSel = UI.clcf || (cls.length ? T[clTeamOf(cls.slice().sort((a, b) => b.board - a.board).find(p => clTeamOf(p) >= 0)) || 0].cf : 'SEC');
  const pr = t => { const L = nP(t); return L.length ? `<span class="small muted">${L.slice(0, 2).map(p => prLnk(p)).join(', ')}${L.length > 2 ? ` 외 ${L.length - 2}` : ''}</span>` : ''; };
  const ap = `<div class="card"><h3>AP 랭킹 <span class="r small muted">${d >= 68 ? '셀렉션 직전' : clDateTxt(d, V.Y) + ' 기준'}</span></h3><div class="oa"><table class="small"><tr><th>#</th><th>팀</th><th>기록</th><th class="hm">컨퍼런스</th><th>드래프트 후보</th></tr>${P.map((t, i) => `<tr><td>${i + 1}</td><td><b>${esc(T[t].n)}</b></td><td>${st.W[t]}-${st.L[t]}</td><td class="muted hm">${T[t].cf}</td><td class="wr">${pr(t)}</td></tr>`).join('')}</table></div></div>`;
  const mem = clTeams().by[cfSel].slice().sort((x, y) => (st.CW[y] - st.CL[y]) - (st.CW[x] - st.CL[x]) || (st.W[y] - st.L[y]) - (st.W[x] - st.L[x]));
  const cf = `<div class="card"><h3>컨퍼런스 순위 <span class="r"><select data-a="clcf">${CL_CF.map(c => `<option ${c[0] === cfSel ? 'selected' : ''}>${c[0]}</option>`).join('')}</select></span></h3><div class="oa"><table class="small"><tr><th>팀</th><th>컨퍼런스</th><th>전체</th><th>드래프트 후보</th></tr>${mem.map(t => `<tr><td>${esc(T[t].n)}${d >= CL_DAY.ct[2] && C.champs[cfSel] === t ? ' 🏆' : ''}</td><td>${st.CW[t]}-${st.CL[t]}</td><td>${st.W[t]}-${st.L[t]}</td><td class="wr">${pr(t)}</td></tr>`).join('')}</table></div></div>`;
  let br = '';
  if (d >= CL_DAY.sel) { const gl = (g, done) => { const sa = C.seedOf.get(g.a), sb = C.seedOf.get(g.b), wa = g.sa > g.sb; return `<div class="small">${sa ? `(${sa[1]})` : ''} ${done && wa ? '<b>' : ''}${esc(clName(g.a))}${done && wa ? '</b>' : ''} ${done ? `${g.sa}-${g.sb}` : 'vs'} ${done && !wa ? '<b>' : ''}${esc(clName(g.b))}${done && !wa ? '</b>' : ''} ${sb ? `(${sb[1]})` : ''}</div>`; };
    /* 지난 라운드는 접어 두고(폰에서 75경기가 한 줄씩 길게 늘어지지 않게) 가장 최근 라운드와 다음 라운드만 펼친다 */
    const RDs = Object.keys(CL_RD).filter(rd => CL_DAY[rd] <= d || rd === 'or' || rd === 'r64'), last = RDs.filter(rd => CL_DAY[rd] <= d).pop();
    const rows = RDs.map(rd => { const gs = C.rounds[rd], body = rd === 'r64' || rd === 'r32' ? CL_REG.map((rg, ri) => `<div class="small muted mt-4">${rg}</div>${gs.filter(g => g.reg === ri).map(g => gl(g, CL_DAY[rd] <= d)).join('')}`).join('') : gs.map(g => gl(g, CL_DAY[rd] <= d)).join('');
      return last && CL_DAY[rd] < CL_DAY[last] ? `<details class="rd mt-6"><summary><b>${CL_RD[rd]}</b> <span class="small muted">${gs.length}경기 · 눌러서 펼치기</span></summary>${body}</details>` : `<div class="mt-6"><b>${CL_RD[rd]}</b>${body}</div>`; }).join('');
    br = `<div class="card mt-12"><h3>NCAA 토너먼트 <span class="r small muted">76팀 · 개막 라운드 12경기 → 64강</span></h3>${d >= CL_DAY.f ? `<div>🏆 <b>${esc(clName(C.champ))}</b> 우승</div>` : ''}${rows}</div>`; }
  return `<div class="grid g2 gtop">${ap}${cf}</div>${br}${H}`;
}

/* ── oleague.js 화면 ── */
/* 해외 선수 카드: 구단·대회 성적, 유로리그 기록, 최근 5경기 */
function olCard(p, OLn) {
  const pc = olClubOf(p); if (!pc || !OLn) return ''; const c = olToday(), comps = olComps(pc[0], pc[1]);
  const st = comps.map(([k]) => { const S = olSeason(k), ci = S.cl.indexOf(pc[1]), T = olStand(S, c), r = T.find(x => x.i === ci), f = olFate(k, ci, c); return r ? `${OL_L[k][0]} ${r.w}승 ${r.l}패 (${T.indexOf(r) + 1}위)${f ? ' · ' + f : ''}` : ''; }).filter(Boolean).join(' / ');
  const last = OLn.gs.slice(-5).reverse().map(e => `<tr><td class="muted">${olDate(e.d, G.year)}</td><td class="wr">${e.at === '원정' ? '@' : ''} ${esc(e.oppN)} <span class="muted small">${e.k === 'EL' ? '유로리그' : ''}${e.g.rd !== 'reg' ? ' 플레이오프' : ''}</span></td><td class="${e.w ? 'good' : 'bad'}">${e.w ? '승' : '패'} ${e.sc}</td><td class="r hm">${e.min}분</td><td class="r"><b>${e.pts}</b>점 ${e.reb}리 ${e.ast}어</td></tr>`).join('');
  return `<div class="small mt-6"><b>${esc(pc[1])}</b> ${st}</div>${OLn.el ? `<div class="small">유로리그 ${OLn.el.g}경기 · ${OLn.el.min}분 · ${OLn.el.pts}점 ${OLn.el.reb}리바운드 ${OLn.el.ast}어시스트</div>` : ''}
  ${last ? `<div class="oa mt-4"><table class="small"><tr><th>날짜</th><th>상대</th><th>결과</th><th class="r hm">출전</th><th class="r">기록</th></tr>${last}</table></div>` : ''}`;
}
/* 스태시 선수: 이번 시즌 해외 기록 카드(선수 화면) · 한 줄(스태시 목록) */
function olStashCard(p) {
  if (!p.stash || p.stashOf == null || typeof olLine !== 'function') return ''; const L = olLine(p), pc = olClubOf(p); if (!pc) return '';
  if (!L || !L.gs.length) return panel('이번 시즌 해외 기록', '<div class="small dim">시즌 전입니다.</div>', { right: `${esc(pc[1])} · ${OL_L[pc[0]][0]}` });
  const D = L.dom || L.el; return panel('이번 시즌 해외 기록', `${tiles([['출전', D.min + '분'], ['득점', D.pts], ['리바운드', D.reb], ['어시스트', D.ast], ['스틸', D.stl], ['블록', D.blk]])}${olCard(p, L)}
  <div class="small muted mt-6">게임 안 해외 리그 경기 기록입니다. 실제 능력은 추정이며 오차가 있습니다.</div>`, { right: `${D.g}경기` });
}
const olStashTxt = p => { if (typeof olLine !== 'function') return ''; const L = olLine(p), pc = olClubOf(p); if (!pc || !L || !L.gs.length) return ''; const D = L.dom || L.el; return `<div class="small dim">이번 시즌 ${esc(pc[1])} ${D.g}경기 ${D.pts}점</div>`; };
/* 스카우트 › 해외 리그 탭 */
function olPage() {
  const c = olToday(), Y = c < -50 ? G.year - 1 : G.year, cc = c < -50 ? 999 : c, k = UI.olk || 'EL', S = olSeason(k, Y), T = olStand(S, cc), hist = (G.olHist || []).filter(h => h.k === k).slice().reverse();
  if (Y < 0) return `<div class="card">해외 리그는 10월에 개막합니다(호주 NBL은 9월).</div>`;
  const who = ci => { const P = []; for (const p of (G.stash || [])) { const pc = p.stash && p.stashOf != null ? olClubOf(p) : null; if (pc && olComps(pc[0], pc[1]).some(([kk, c2]) => kk === k && c2 === S.cl[ci])) P.push(`<span class="clk lnk ${p.stashOf === G.user ? 'gold' : 'dim'}" data-a="player" data-v="${p.id}">${esc(p.name)}</span>`); }
    for (const p of (G.scout || [])) { const pc = Y === G.year ? olClubOf(p) : null; if (pc && olComps(pc[0], pc[1]).some(([kk, c2]) => kk === k && c2 === S.cl[ci])) P.push(`${prLnk(p, 'muted')}<span class="muted">(후보)</span>`); } return P.join(', '); };
  const sel = `<select data-a="olk">${Object.keys(OL_L).map(x => `<option value="${x}" ${x === k ? 'selected' : ''}>${OL_L[x][0]}</option>`).join('')}</select>`;
  const tb = `<div class="card"><h3>${OL_L[k][0]} 순위 <span class="r">${sel}</span></h3><div class="small muted">${seasonLabel(Y)} · ${T.reduce((a, r) => a + r.w + r.l, 0) / 2}경기 진행${cc < 900 ? ` · ${olDate(Math.max(0, cc), Y)} 기준` : ''}</div><div class="oa"><table class="small"><tr><th>#</th><th>구단</th><th>기록</th><th>NBA 권리·후보</th></tr>${T.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(S.cl[r.i])}${S.champ === r.i && cc >= S.end ? ' 🏆' : ''}</td><td>${r.w}-${r.l}</td><td class="wr">${who(r.i)}</td></tr>`).join('')}</table></div></div>`;
  const lab = { pi: '플레이인', qf: '8강', sf: '4강', f: '결승' };
  const po = S.PO.filter(R => R.S.some(x => x.gs[0].d <= cc)).map(R => `<div class="mt-6"><b>${k === 'EL' && R.rd === 'sf' ? '파이널 포 4강' : lab[R.rd]}</b>${R.S.filter(x => x.gs[0].d <= cc).map(x => { const gs = x.gs.filter(g => g.d <= cc), done = gs.length === x.gs.length, wa = gs.filter(g => (g.sa > g.sb) === (g.a === x.a)).length, wb = gs.length - wa;
    return `<div class="small">${done && x.w === x.a ? '<b>' : ''}${esc(S.cl[x.a])}${done && x.w === x.a ? '</b>' : ''} ${x.gs.length > 1 ? `${wa}-${wb}` : `${gs[0].a === x.a ? gs[0].sa : gs[0].sb}-${gs[0].a === x.a ? gs[0].sb : gs[0].sa}`} ${done && x.w === x.b ? '<b>' : ''}${esc(S.cl[x.b])}${done && x.w === x.b ? '</b>' : ''}${done ? '' : ' <span class="dim">진행 중</span>'}</div>`; }).join('')}</div>`).join('');
  const mine = (G.stash || []).filter(p => p.stashOf === G.user && p.stash).map(p => { const L = Y === G.year ? olLine(p, cc) : null, pc = olClubOf(p), D = L && (L.dom || L.el); return `<div class="small"><b class="clk" data-a="player" data-v="${p.id}">${esc(p.name)}</b> ${esc(pc[1])} · ${OL_L[pc[0]][0]}${D ? ` · ${D.g}경기 ${D.min}분 ${D.pts}점 ${D.reb}리 ${D.ast}어` : ' · 기록 전'}</div>`; }).join('');
  return `<div class="grid g2 gtop">${tb}<div>${mine ? `<div class="card"><h3>우리 스태시 선수</h3>${mine}</div>` : ''}${po ? `<div class="card mt-12"><h3>플레이오프</h3>${po}</div>` : ''}${hist.length ? `<div class="card mt-12"><h3>역대 우승</h3>${hist.map(h => `<div class="small">${seasonLabel(h.y)} <b>${esc(h.ch)}</b></div>`).join('')}</div>` : ''}</div></div>`;
}

/* ── pstat.js에서 옮김 ── */
function pstText(p, short) {
  const L = pstLine(p); if (!L) return short ? '<span class="dim">시즌 전</span>' : '';
  if (short) return `${L.pts}점 ${L.reb}리 ${L.ast}어`;
  return `<div class="card mt-10"><h3>이번 시즌 기록 <span class="r small muted">${L.lg} · ${L.g}경기${L.K < 6 ? ' (시즌 중)' : ''}</span></h3>
  <div class="small">${L.mpg}분 · <b>${L.pts}점</b> · ${L.reb}리바운드 · ${L.ast}어시스트 · ${L.stl}스틸 · ${L.blk}블록</div>
  <div class="small">야투 ${pstPct(L.fg)} · 3점 ${L.tp != null ? `${pstPct(L.tp)} (경기당 ${L.tpa}개 시도)` : '거의 안 던짐'} · 자유투 ${pstPct(L.ft)}</div>${L.games ? clCard(p, L) : L.ol ? olCard(p, L.ol) : ''}
  <div class="small muted mt-6">${L.k === '해외' ? '성인 프로 리그라 출전 시간과 득점이 대학보다 적게 나옵니다.' : L.k === '프렙' ? '상대 수준이 낮아 기록이 실력을 덜 말해 줍니다.' : '같은 실력이면 나이 많은 선수가 대학에서 더 많이 넣습니다.'} 모든 구단이 보는 공개 기록이라 우리와 다른 구단 평가에 함께 반영됩니다.</div></div>`;
}

/* ── ingame.js에서 옮김 ── */
function coView(q) { const C = COP; if (!C) return null; if (!C.snap[q]) { const S = G.S, rs = RNG.s; C.snap[q] = pxGame(S, C.h, C.a, Object.assign({}, C.prep.ctx, { co: { k: C.k, D: C.D, stop: q } })); RNG.s = rs; } return C.snap[q]; }
function coDesc(d, names) {   /* 설정 → 말(기본값은 뺀다). names: id → 이름 */
  if (!d) return ''; const lab = (key, v) => (CO_OPT[key].find(o => o[0] === v) || [, ''])[1], out = [];
  if (d.pace) out.push(lab('pace', d.pace)); if (d.off !== 'base') out.push(lab('off', d.off));
  if (d.def !== 'base') out.push(d.def === 'trap' && d.trap != null && names && names[d.trap] ? `${names[d.trap]} 봉쇄` : lab('def', d.def)); if (d.rot !== 'base') out.push(lab('rot', d.rot));
  return out.join(' · ') || '평소대로';
}
function coModal() {
  const C = COP; if (!C) return ''; const v = coView(C.q); if (!v) return ''; const me = v.T[C.k], op = v.T[1 - C.k], qn = C.q + 1, cur = C.cur;
  const line = j => `<tr><td>${ABBR[v.T[j].t]}</td>${[0, 1, 2].map(i => `<td>${v.Q[j][i] != null ? v.Q[j][i] : '-'}</td>`).join('')}<td><b>${v.sc[j]}</b></td></tr>`;
  const fg = s => `${s.fgm}/${s.fga}${s.tpa ? ` · 3점 ${s.tpm}/${s.tpa}` : ''}`;
  const rows = me.P.filter(z => z.min > 0 || z.rem > 0).sort((a, b) => (me.on.includes(me.P.indexOf(b)) - me.on.includes(me.P.indexOf(a))) || b.min - a.min).map(z => { const i = me.P.indexOf(z), on = me.on.includes(i);
    return `<tr${on ? ' class="on"' : ''}><td>${on ? '● ' : ''}${esc(z.n)} <span class="muted small">${z.pos}</span></td><td>${z.min}분</td><td>${z.s.pts}</td><td>${z.s.reb}</td><td>${z.s.ast}</td><td>${z.s.pf >= 4 ? `<b class="neg">${z.s.pf}</b>` : z.s.pf}</td><td class="small">${fg(z.s)}</td><td class="small muted">${z.rem}분</td></tr>`; }).join('');
  const oppTop = op.P.slice().sort((a, b) => b.s.pts - a.s.pts).slice(0, 3).map(z => `${esc(z.n)} ${z.s.pts}점`).join(' · ');
  const tot = P => P.reduce((a, z) => ({ fgm: a.fgm + z.s.fgm, fga: a.fga + z.s.fga, tpm: a.tpm + z.s.tpm, tpa: a.tpa + z.s.tpa, tov: a.tov + z.s.tov, reb: a.reb + z.s.reb }), { fgm: 0, fga: 0, tpm: 0, tpa: 0, tov: 0, reb: 0 });
  const tm = tot(me.P), to = tot(op.P), pc = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
  const grp = (key, lab) => `<div class="coRow"><span class="coLab">${lab}</span>${CO_OPT[key].map(([val, l]) => `<button class="btn sm ${cur[key] === val ? 'p' : ''}" data-a="coset" data-k="${key}" data-v="${val}">${l}</button>`).join('')}</div>`;
  const pl = me.P.map((z, i) => ({ z, i })).filter(o => o.z.min > 0 || o.z.rem > 0).filter(o => !o.z.fo);
  const sel = (key, lab) => `<div class="coRow"><span class="coLab">${lab}</span><select data-a="cosel" data-k="${key}"><option value="">없음</option>${pl.map(o => `<option value="${o.z.id}" ${cur[key] === o.z.id ? 'selected' : ''}>${esc(o.z.n)}</option>`).join('')}</select></div>`;
  const myS = v.sc[C.k], opS = v.sc[1 - C.k], df = myS - opS;
  return `<div class="modal coach"><h2>직접 지휘 · ${qn}쿼터 끝</h2>
  <div class="muted small">${ABBR[C.a]} @ ${ABBR[C.h]}${C.kind === 'po' ? ' · 플레이오프' : ''} — ${df > 0 ? `${df}점 앞섬` : df < 0 ? `${-df}점 뒤짐` : '동점'}${(() => { const m0 = C.prep && C.prep.ctx && C.prep.ctx.m0; if (m0 == null || typeof wpNow !== 'function') return ''; const p = wpNow(m0, v.sc[0] - v.sc[1], 2880 - 720 * qn), w = C.k === 0 ? p : 1 - p; return ` · 지금 승리 확률 <b>${Math.round(w * 100)}%</b>`; })()}</div>
  <table class="tbl small"><tr><th></th><th>1Q</th><th>2Q</th><th>3Q</th><th>합계</th></tr>${line(1)}${line(0)}</table>
  ${(() => { const nm = {}; v.T.forEach(T => T.P.forEach(z => { nm[z.id] = z.n; })); const dc = v.dc || [null, null], own = C.D.some((x, i) => x && i < qn);
    return `<div class="small">상대 감독 설정: <b>${coDesc(dc[1 - C.k] || coDef(), nm)}</b> · 우리 ${own ? '직접 지휘' : '감독'} 설정: <b>${coDesc(dc[C.k] || coDef(), nm)}</b>${own ? '' : ' <span class="muted">(직접 바꾸기 전까지는 감독이 쿼터마다 상황을 보고 조정한다)</span>'}</div>`; })()}
  <div class="small">우리 야투 ${pc(tm.fgm, tm.fga)} · 3점 ${tm.tpm}/${tm.tpa} · 리바 ${tm.reb} · 실책 ${tm.tov} / 상대 야투 ${pc(to.fgm, to.fga)} · 3점 ${to.tpm}/${to.tpa} · 리바 ${to.reb} · 실책 ${to.tov}</div>
  <div class="small muted">상대 득점: ${oppTop}</div>${typeof lvQuarterList === 'function' ? lvQuarterList(v, C.k) : ''}
  <table class="tbl small"><tr><th>선수 (● 다음 쿼터 시작)</th><th>출전</th><th>득점</th><th>리바</th><th>어시</th><th>파울</th><th>야투</th><th>남은 계획</th></tr>${rows}</table>
  <h3>${qn + 1}쿼터부터 남은 경기</h3>
  ${grp('pace', '템포')}${grp('off', '공격')}${grp('def', '수비')}${grp('rot', '출전 시간')}${sel('out', '빼기')}${sel('more', '더 쓰기')}
  <div class="small muted">${Object.values(CO_TIP).join('<br>')}</div>
  <div class="fx g8" style="margin-top:10px;flex-wrap:wrap"><button class="btn p" data-a="cogo">${C.q < 2 ? `이대로 ${qn + 1}쿼터 진행 ▸` : '이대로 끝까지 ▸'}</button>${C.q < 2 ? '<button class="btn" data-a="coauto">남은 경기 이 설정으로 맡기기</button>' : ''}<button class="btn" data-a="cooff">직접 지휘 끄기</button></div></div>`;
}

/* ── workout.js에서 옮김 ── */
function wkTag(p) { const e = wkEntry(p.id); return e && e.st === 'done' ? ' <span class="tag" title="우리 개인 워크아웃 완료">W</span>' : ''; }
function wkSummary() {
  const W = G.wk && G.wk.y === G.year ? G.wk : null, open = wkOpenNow(), L = W ? W.L : [];
  const n = k => L.filter(e => e.st === k).length, used = W ? wkUsed(W) : 0;
  const sl = G.user != null && (G.phase === 'po' || G.phase === 'reg') ? wkSlots(G.user) : [];
  const head = open ? `초청 ${used}/${WK_MAX}명 · 답 대기 ${n('ask')} · 예정 ${n('set')} · 완료 ${n('done')}${n('no') ? ` · 거절 ${n('no')}` : ''}` : G.phase === 'reg' ? '정규시즌이 끝나면(플레이오프 기간) 초청할 수 있습니다' : G.phase === 'draft' && used ? `완료 ${n('done')}명${n('no') ? ` · 거절 ${n('no')}` : ''}` : '워크아웃 기간이 아닙니다';
  return `<div class="card mb-10"><h3>개인 워크아웃 <span class="r small muted">${head}</span></h3><div class="small muted">후보 이름을 눌러 초청합니다. 구단당 ${WK_MAX}명, 선수 1명은 최대 ${WK_PLAYER_MAX}개 구단. 에이전트 답은 며칠 뒤 소식함으로 옵니다. 상위 지명이 유력한 선수는 예상 순번이 먼 구단을 거절할 수 있습니다.${sl.length ? ` 우리 예상 순번(정규시즌 성적 기준, 로터리·보호 미반영): ${sl.slice(0, 3).join(', ')}번.` : G.phase === 'po' ? ' 이번 드래프트 지명권이 없습니다 — 미지명 영입 대비로만 의미가 있습니다.' : ''}</div></div>`;
}
function wkCard(p) {
  const e = wkEntry(p.id), W = G.wk, D = e && e.st === 'done' && W.done[p.id], ai = G.phase === 'po' || G.phase === 'draft' ? wkAICount(p.id) : 0;
  let b = '';
  if (D) b = `<div class="small"><b>${D.d}</b> 우리 시설 · 코치진 추정 범위: 현재 기량 ${rng1(D.est, D.sdN)} · 상한 ${rng1(D.ceil, D.sdC)}${D.imp ? ' <span class="gold">임팩트 워크아웃</span>' : ''}</div><div class="small">시스템 적합도: ${esc(D.fit)}</div><div class="small">인터뷰: 코치진 인상 ${esc(D.impr)} · 루키 계약 의지 ${esc(D.deal)}${D.clue ? ` · 관찰 단서: ${esc(D.clue)}` : ''}</div>${D.med ? `<div class="small ${D.med === 'major' ? 'bad' : ''}">메디컬(우리 의료진): ${CMB_MED_KO[D.med]}</div>` : ''}${D.leak ? '<div class="small bad">워크아웃 영상 유출 — 다른 구단도 같은 장면을 봤습니다.</div>' : ''}`;
  else if (e && e.st === 'no') b = `<div class="small bad">거절 (${e.ad}): ${esc(e.why)}</div>`;
  else if (e && e.st === 'ask') b = `<div class="small gold">초청장 발송 (${e.d}) — 에이전트 답 대기 중</div>`;
  else if (e && e.st === 'set') b = `<div class="small gold">수락 — 워크아웃 예정 (약 ${wkDays(Math.max(0, e.due - (G.clock || 0)))}일 뒤)</div>`;
  else if (wkOpenNow()) { const full = wkUsed(wkState()) >= WK_MAX; b = `<div class="scrow"><div class="small muted">1:1 드릴·시스템 적합도·심층 인터뷰. 현재 기량 판단에 도움이 되고, 상한은 조금만 좁혀집니다.</div><button class="btn s p" data-a="wkinv" data-v="${p.id}" ${full ? 'disabled' : ''}>${full ? `${WK_MAX}명 다 씀` : '워크아웃 초청'}</button></div>`; }
  else b = `<div class="scrow empty">${G.phase === 'reg' ? '정규시즌이 끝나면(플레이오프 기간) 초청할 수 있습니다.' : '워크아웃 기간이 아닙니다.'}</div>`;
  return `<div class="card mt-10"><h3>개인 워크아웃 <span class="r small muted">${ai ? `다른 구단 ${ai}곳 (보도·예정 포함)` : ''}</span></h3>${b}</div>`;
}

/* ── combine.js에서 옮김 ── */
function cmbMemo(p) { const c = p.cmb; if (!c || c.y !== p.draftYear) return ''; if (c.skip) return '<span class="dim">컴바인 불참</span>'; return `<span class="${c.gr >= 4 ? 'gold' : c.gr <= 2 ? 'bad' : 'muted'}">컴바인 ${cmbStars(c.gr)}</span>${c.mv ? ` <span class="dim">${c.mv > 0 ? '▲' + c.mv : '▼' + -c.mv}</span>` : ''}${c.med === 'major' ? ' <span class="bad">🚩 메디컬</span>' : ''}`; }
function cmbSummary() {
  const cls = G.phase === 'draft' && G.draft ? G.draft.cls : G.scout, y = cls && cls[0] ? cls[0].draftYear : null, C = G.cmb && G.cmb.y === y ? G.cmb : null;
  if (!C) return `<div class="card mb-10"><h3>드래프트 컴바인 <span class="r small muted">5월 중순 · 시카고</span></h3><div class="small muted">플레이오프 중 5월 중순에 열립니다. 신체 측정·운동능력·스킬 드릴·5대5·메디컬·구단 면담 결과가 나오고 공개 빅보드가 다시 정렬됩니다.</div></div>`;
  const E = C.ev; return `<div class="card mb-10"><h3>드래프트 컴바인 <span class="r small muted">${C.d} · 참가 ${E.part.length}명${E.skip.length ? ` · 불참 ${E.skip.length}` : ''} · 레드 플래그 ${E.red.length}</span></h3><div class="small muted">표의 BB는 컴바인 뒤 빅보드입니다. 메모의 ▲▼는 컴바인으로 움직인 순위. 측정·메디컬은 공개 정보, 인터뷰 등급은 우리 면담 결과입니다. 이름을 누르면 컴바인 리포트가 열립니다.</div></div>`;
}
function cmbCard(p) {
  const c = p.cmb, B = p.body || null, our = typeof wkEntry === 'function' && wkEntry(p.id) && wkEntry(p.id).st === 'done' && G.wk.done[p.id] && G.wk.done[p.id].med;
  if (!c || c.y !== p.draftYear) return `<div class="card mt-10"><h3>드래프트 컴바인</h3><div class="scrow empty">${G.phase === 'reg' || G.phase === 'pre' ? '컴바인은 플레이오프 중 5월 중순에 열립니다.' : '컴바인 초청 명단(빅보드 상위 ' + CMB_INV + '명) 밖입니다.'}</div></div>`;
  if (c.skip) return `<div class="card mt-10"><h3>드래프트 컴바인 <span class="r small muted">불참 선언</span></h3><div class="small">상위 지명이 유력해 컴바인에 나오지 않았습니다. 측정·메디컬 정보가 공개되지 않았습니다.${our ? ` 우리 워크아웃 의료진 검사: <b class="${our === 'major' ? 'bad' : ''}">${CMB_MED_KO[our]}</b>.` : ' 개인 워크아웃에서 우리 의료진이 직접 볼 수 있습니다.'}</div></div>`;
  const r = (k, v) => `<tr><td class="muted">${k}</td><td>${v}</td></tr>`, a = c.ath, s = c.sk, g = c.scr, gr = CMB_GR(c.sc);
  return `<div class="card mt-10"><h3>드래프트 컴바인 리포트 <span class="r small"><span class="gold">${cmbStars(gr[0])}</span> ${gr[1]} · 빅보드 ${c.rk0}위 → ${c.rk1}위${c.sur ? ' · <b class="gold">컴바인 스타</b>' : ''}</span></h3>
  <div class="grid g2"><table>${r('신장(신발)', `${(B.ht + 3.2).toFixed(1)}cm <span class="dim small">(등록 ${B.list}cm)</span>`)}${r('신장(맨발)', B.ht.toFixed(1) + 'cm')}${r('윙스팬', `${B.ws.toFixed(1)}cm <span class="dim small">(${B.ws - B.ht >= 0 ? '+' : ''}${(B.ws - B.ht).toFixed(1)})</span>${B.ws / B.ht >= 1.07 ? ' <span class="gold small">장완</span>' : ''}`)}${r('스탠딩 리치', B.reach.toFixed(1) + 'cm' + (B.reach >= 275 ? ' <span class="gold small">림 프로텍터 잠재력</span>' : ''))}${r('체중 · 핸드', `${B.wt.toFixed(1)}kg · ${B.hand.toFixed(1)}cm`)}</table>
  <table>${a ? r('맥스 버티컬', `${a.vert}cm (${c.athG[0]})${c.vrec ? ' <span class="gold small">컴바인 신기록</span>' : ''}`) + r('레인 어질리티', `${a.lane.toFixed(2)}초 (${c.athG[1]})`) + r('3/4 코트 스프린트', `${a.spr.toFixed(2)}초 (${c.athG[2]})`) + r('벤치프레스', `${a.bench}회 (${c.athG[3]})`) : r('운동능력·스킬', '<span class="dim">해외 일정 — 신체 측정·메디컬만 참가</span>')}
  ${r('메디컬', (m => `<b class="${m === 'major' ? 'bad' : m === 'minor' || m === 'hid' ? 'warn' : 'good'}">${CMB_MED_KO[m]}</b>`)(cmbMedSeen(p)))}${r('우리 면담', `${c.iv}등급`)}</table></div>
  ${s ? `<div class="small mt-6"><b>스킬 드릴</b> 슈팅 ${s.shot}/15${s.shot >= 11 ? ' ✓' : ''} · 핸들링 ${s.hand} · P&R IQ ${s.iq}/10 · 패스 ${s.pass}/10</div>` : ''}<div class="small mt-4"><b>5대5</b> ${g ? `${g.pts}점 ${g.reb}리바 ${g.ast}어시 ${g.stl}스틸 ${g.blk}블록 ${g.to}TO · 코치 점수 ${g.coach}/10` : '<span class="dim">참가하지 않음(빅보드 상위권은 보통 뛰지 않습니다)</span>'}</div>
  <div class="small dim mt-6">종합 ${c.sc}점(신체·운동능력·스킬·5대5·메디컬·면담). 운동능력 테스트는 경기력과 따로 놀 수 있고, 메디컬 소견은 실제 위험을 모두 잡지 못할 수 있습니다.</div></div>`;
}
function cmbPlayerCard(p) {   /* 선수 카드: 지명 뒤에도 남는 공개 컴바인 기록 */
  const c = p.cmb; if (!c || c.skip || !p.body) return ''; const B = p.body;
  return `<div class="small muted mt-6">드래프트 컴바인(${2027 + c.y}): 신장 ${(B.ht + 3.2).toFixed(1)}cm · 윙스팬 ${B.ws.toFixed(1)}cm${c.ath ? ` · 버티컬 ${c.ath.vert}cm` : ''} · 메디컬 ${CMB_MED_KO[cmbMedSeen(p)]} · ${CMB_GR(c.sc)[1]}</div>`;
}

/* ── tix.js에서 옮김 ── */
function tixHtml() {
  const f = ensureFin(); if (!f || G.user == null) return ''; const x = tixLv(), d = tixNow(), c = f.cur;
  const row = v => { const m = tixMul(v, d); return `<tr class="${v === x ? 'me' : ''}"><td>${Math.round(v * 100)}%${v === 1 ? ' (기본)' : ''}</td><td class="r">${Math.round(m.att * 100)}%</td><td class="r ${m.rev > 1.005 ? 'good' : m.rev < .995 ? 'bad' : 'dim'}">${m.rev >= 1 ? '+' : ''}${Math.round((m.rev - 1) * 100)}%</td><td class="r small">${v === 1 ? '–' : (v > 1 ? '−' : '+') + (Math.abs(v - 1) * TIX_FAN * 82).toFixed(1)}</td><td class="r">${v === x ? '<span class="gold">지금</span>' : `<button class="btn s" data-a="tixset" data-v="${v}">정하기</button>`}</td></tr>`; };
  return `<div class="card mb-12"><h3>입장권 가격 <span class="r small muted">${c.tN ? `이번 시즌 평균 좌석 점유율 ${Math.round(c.tAt / c.tN * 100)}%` : `지금 수요 기준 점유율 ${Math.round(tixMul(x, d).att * 100)}%`}</span></h3>
  <table><tr><th>가격(리그 평균 대비)</th><th class="r">예상 점유율</th><th class="r">입장권 수입</th><th class="r">시즌 팬 여론</th><th></th></tr>${TIX_LV.map(row).join('')}</table>
  <div class="small muted mt-6">팬 여론·성적·경기장 시설로 수요가 정해집니다. 매진되는 팀은 올려도 좌석이 차지만, 빈자리가 많은 팀은 올리면 관중과 수입이 함께 줄어듭니다. 매점·주차 수입도 관중 수를 따라갑니다. 수요 반응 크기는 설계 추정입니다.</div></div>`;
}

/* ── camp.js에서 옮김 ── */
function campCard() {
  const C = campNow(); if (!C || G.phase !== 'pre') return ''; const u = me(), B = C.g || C.evald ? campBubble(u) : [], rec = C.rec[u];
  const tag = p => p.e10 ? 'Exhibit 10' : p.tw ? '투웨이' : guarNG(p) ? '비보장' : '보장';
  const act = p => p.e10 || p.tw ? '' : `${guarNG(p) && twEligible(Object.assign({}, p, { tw: false, team: null })) ? `<button class="btn s" data-a="camptw" data-v="${p.id}" ${twOf(u).length >= TW_MAX ? 'disabled' : ''}>투웨이로</button> ` : ''}<button class="btn s d" data-a="waivem" data-v="${p.id}">방출</button>`;
  const shp = campPool(u).filter(p => p.shape && p.shape.y === G.year && p.shape.k !== 'norm');
  return `<div class="card" style="margin-bottom:12px"><h3>트레이닝 캠프 <span class="r">${G.t}일차 · 프리시즌 ${C.g}/${CAMP_PRE_DAYS.length}경기${rec ? ` (${rec[0]}승 ${rec[1]}패, 비공식)` : ''} · 정규 ${G.teams[u].length}/15 · 투웨이 ${twOf(u).length}/${TW_MAX}</span></h3>
  ${shp.length ? `<div class="small">몸 상태: ${shp.map(p => `${esc(p.name)} <span class="${p.shape.k === 'good' ? 'good' : 'bad'}">${SHAPE_KO[p.shape.k]}</span>`).join(' · ')}</div>` : ''}
  ${B.length ? `<table class="mt-8"><tr><th>로스터 경쟁</th><th>계약</th><th class="r">OVR</th><th>프리시즌</th><th>코치 평가</th><th></th></tr>${B.map(p => `<tr><td class="clk" data-a="player" data-v="${p.id}">${esc(p.name)} <span class="dim small">${posKo(p)}</span>${C.star[u] === p.id ? ' ⭐' : ''}</td><td class="small">${tag(p)}</td><td class="r">${ovrShow(p)}</td><td class="small">${preLine(p.pre && p.pre.y === G.year ? p.pre : null)}</td><td class="small">${C.evald ? BUBBLE_KO[bubbleOf(p, u)] : '평가 중'}</td><td>${act(p)}</td></tr>`).join('')}</table>` : `<div class="small muted">로스터 경쟁은 캠프 ${CAMP_EVENT_DAY}일차에 시작합니다.</div>`}
  <div class="small dim mt-6">프리시즌 기록은 게임 내 시뮬 결과(관측값, 순위 미반영). 코치 평가는 ${CAMP_EVAL_DAY}일차에 나오며 훈련·프리시즌 관찰 의견입니다. 비보장 = 프리시즌 중 최저 연봉 1년 비신인 계약(방출 비용 없음).</div></div>`;
}

/* ── drafthist.js에서 옮김 ── */
function dhScoutCard() {
  const S = dhScoutStats(), n2 = dhList().filter(c => (c.k || 0) >= 2 && c.rows.some(r => r.sr)).length;
  return `<div class="card mt-12"><h3>스카우트 적중 기록 <span class="r small muted">2시즌 이상 지난 클래스 ${n2}개 기준</span></h3>
  ${S.length ? `<table class="mrows"><tr><th>스카우트</th><th>높게 본 쪽</th><th>낮게 본 쪽</th><th>경향</th></tr>${S.map(o => `<tr><td class="nm"><b>${esc(o.nm)}</b> <span class="small dim">${o.spec ? SPEC_KO[o.spec] || '' : ''}${o.cur ? '' : ' · 퇴사'}</span></td><td data-l="높게 본 쪽" class="small">${o.hn}명 중 주전급↑ ${o.hg}명</td><td data-l="낮게 본 쪽" class="small">${o.ln}명 중 주전급↑ ${o.lg}명</td><td data-l="경향" class="small">${o.word}</td></tr>`).join('')}</table>`
  : '<div class="scrow empty">드래프트 지명자 중 2시즌이 지난 클래스가 생기면, 스카우트별로 자기 평가의 상위·하위 절반이 실제로 어떻게 풀렸는지 집계합니다.</div>'}
  <div class="small dim mt-6">각 스카우트가 보고서를 올린 드래프트 지명자 기준이며, 자기 평가(현재·상한 평균)의 상위 절반과 하위 절반으로 나눈 결과입니다. 출전 기회·성장·부상에 좌우되는 공개 기록이라 표본이 작으면 참고만 하세요. 경향 구분(표본 12명 이상)은 설계 추정입니다.</div></div>`;
}
function dhBoardCard(c) {
  const B = dhBoardStats(c); if (!B) return c.rows.some(r => r.bd) ? '<div class="small dim mt-6">우리 보드: 첫 시즌을 치른 뒤부터 결과와 비교합니다.</div>' : '<div class="small dim mt-6">이 클래스는 우리 보드 기록이 없습니다.</div>';
  return `<div class="small mt-6"><b>우리 보드</b> 상위 10명 중 주전급↑ ${B.top.g}명${B.hi.n ? ` · 시장(공개 빅보드)보다 5순위 이상 높게 본 ${B.hi.n}명 중 ${B.hi.g}명` : ''}${B.lo.n ? ` · 5순위 이상 낮게 본 ${B.lo.n}명 중 ${B.lo.g}명` : ''}${c.k < 2 ? ' <span class="dim">(첫 시즌 기준 참고)</span>' : ''}</div>`;
}
function dhCur(r) {
  if (r.pass) return '<span class="dim">—</span>'; const p = findPlayer(r.id), st = dhStatus(p);
  if (!p) return r.s ? '<span class="dim">은퇴·리그 이탈</span>' : '<span class="dim">확인 불가</span>';
  return st.k === 'nba' ? `${logo(st.t, 'sm')} ${ABBR[st.t]}` : st.k === 'tw' ? `${ABBR[st.t]} <span class="small dim">투웨이</span>` : st.k === 'stash' ? `${ABBR[st.t]} <span class="small dim">보유권(해외)</span>` : '<span class="small">FA</span>';
}
function dhRow(c, r) {
  const me_ = r.t === me(), tier = dhTier(c, r), vd = dhVerdict(c, r, tier), s = r.s, live = r.id != null && findPlayer(r.id);
  if (r.pass) return `<tr class="${me_ ? 'me' : ''}"><td class="nm"><span class="dim">${r.n}</span> <span class="muted">지명 포기${r.cash ? ' (현금 수령)' : ''}</span></td><td data-l="지명">${logo(r.t, 'sm')} ${ABBR[r.t]}</td></tr>`;
  const df = r.bb ? r.bb - r.n : 0, honor = s && (s.as || s.a || s.mvp) ? [s.as ? `올스타 ${s.as}` : '', s.a ? `올-NBA ${s.a}` : '', s.mvp ? `MVP·DPOY·파이널MVP ${s.mvp}` : ''].filter(Boolean).join(' · ') : '';
  return `<tr class="${me_ ? 'me' : ''}"><td class="nm ${live ? 'clk' : ''}" ${live ? `data-a="player" data-v="${r.id}"` : ''}><span class="dim">${r.n}</span> <b>${esc(r.name)}</b> <span class="small dim">${r.pos} · ${r.age}세</span></td>
  <td data-l="지명">${logo(r.t, 'sm')} ${ABBR[r.t]}${r.via != null ? ` <span class="dim small">(${ABBR[r.via]} 픽)</span>` : ''}${r.rt != null ? ` <span class="small dim">→ ${ABBR[r.rt]} 권리</span>` : ''}</td>
  <td data-l="빅보드" class="small">${r.bb ? `${r.bb}위${dvTag(df)}` : '<span class="dim">—</span>'}${r.bd ? `<div class="dim">우리 ${r.bd}위${r.wk ? ' · 워크아웃' : ''}</div>` : ''}</td>
  <td data-l="진로" class="small">${DH_FATE_KO[r.f]}</td><td data-l="현재" class="small">${dhCur(r)}</td>
  <td data-l="최근 시즌" class="small">${c.k && s && s.k !== 'out' && s.mpg ? `${s.ppg}점 · ${s.mpg}분${honor ? ` <span class="gold">${honor}</span>` : ''}` : c.k && s && s.k === 'out' ? '<span class="dim">기록 종료</span>' : '<span class="dim">—</span>'}</td>
  <td data-l="${c.k}년 뒤" class="small">${tier ? DH_TIER[tier][1] : '<span class="dim">첫 시즌 전</span>'}${vd ? ` <span class="${vd === 'bust' || vd === 'down' ? 'bad' : 'good'}">${DH_V_KO[vd]}</span>` : ''}</td></tr>`;
}
function dhPage() {
  const L = dhList(); if (!L.length) return `<div class="card"><h3>드래프트 결과</h3><div class="scrow empty">아직 마친 드래프트가 없습니다. 드래프트가 끝나면 60순번 결과와 2라운드 지명자의 진로가 여기에 쌓입니다.</div></div>`;
  let y = UI.dhy; if (!L.some(c => c.y === y)) y = L[L.length - 1].y; const c = L.find(x => x.y === y), sm = dhClassSum(c), f = UI.dhf || 'all';
  const r1 = c.rows.filter(r => r.n <= 30), r2 = c.rows.filter(r => r.n > 30 && (f === 'all' || r.f === f));
  const head = `<tr><th>순번·선수</th><th>지명</th><th>빅보드</th><th>진로</th><th>현재</th><th>최근 시즌</th><th>${c.k ? c.k + '년 뒤' : '재평가'}</th></tr>`;
  const mine = c.rows.filter(r => r.t === me() && !r.pass).map(r => `${r.n}순위 ${esc(r.name)}`).join(', ');
  const fkeys = ['std', 'tw', 'ng2', 'camp', 'stash', 'pass', 'x'].filter(k => sm.F[k]);
  const tsum = Object.keys(DH_TIER).sort((a, b) => DH_TIER[b][0] - DH_TIER[a][0]).filter(k => sm.T[k]).map(k => `${DH_TIER[k][1]} ${sm.T[k]}명`).join(' · ');
  return `<div class="card"><h3>드래프트 결과 <span class="r small muted">${L.length}개 클래스 보관 · 공개 기록 기준</span></h3>
  <div class="fbar">${L.slice().reverse().map(x => `<button class="fchip ${x.y === y ? 'on' : ''}" data-a="dhy" data-v="${x.y}" aria-pressed="${x.y === y}">${x.lb}</button>`).join('')}</div>
  <div class="small mt-8"><b>${c.lb} 드래프트</b> · 지명 ${c.rows.filter(r => !r.pass).length}명${mine ? ` · 우리 지명: ${mine}` : ''}</div>
  <div class="small mt-4">${c.k ? `${c.k}시즌을 마친 뒤의 관측입니다 — ${tsum || '기록 없음'}.` : '아직 첫 시즌을 치르기 전입니다. 시즌을 마치면 출전·이력으로 재평가합니다.'}</div>
  <div class="small dim mt-4">재평가는 공개 기록(출전 시간·올스타·올-NBA 이력)만으로 나눈 설계 추정 구간입니다. 진로는 지명 직후 계약 발표 기준입니다.</div>
  ${dhBoardCard(c)}</div>
  ${dhScoutCard()}
  <div class="card mt-12"><h3>1라운드 <span class="r small muted">1~30번</span></h3><table class="mrows">${head}${r1.map(r => dhRow(c, r)).join('')}</table></div>
  <div class="card mt-12"><h3>2라운드 진로 <span class="r small muted">31~60번</span></h3>
  <div class="small">${fkeys.map(k => `${DH_FATE_KO[k]} ${sm.F[k]}명`).join(' · ') || '—'}</div>
  <div class="fbar mt-8"><button class="fchip ${f === 'all' ? 'on' : ''}" data-a="dhf" data-v="all" aria-pressed="${f === 'all'}">전체</button>${fkeys.map(k => `<button class="fchip ${f === k ? 'on' : ''}" data-a="dhf" data-v="${k}" aria-pressed="${f === k}">${DH_FATE_KO[k]}</button>`).join('')}</div>
  <table class="mrows mt-8">${head}${r2.map(r => dhRow(c, r)).join('') || '<tr><td class="muted">해당하는 지명자가 없습니다.</td></tr>'}</table></div>`;
}

/* ── career.js에서 옮김 ── */
function gmWarnHtml() {
  const w = G.ownWarn, l = w && w.last; if (!l || G.user == null || G.metrics.owner >= 40 || l.y < G.year - 1) return '';
  return `<div class="small mt-8"><b>${l.lvl === 'ult' ? '최후통첩' : '경고'}</b> · ${l.lbl} ${l.txt} — 시즌 말 신임이 바닥나면 경질됩니다.</div>`;
}

/* ── staff.js에서 옮김 ── */
function trResWords(p) {
  const r = G.staff && G.staff.res[p.id]; if (!r) return '<span class="dim">기록 없음</span>';
  const base = r.f === 'rehab' ? '재활 진행' : r.f === 'body' ? (r.tier >= 1 ? '내구도 관리 성과' : '내구도 변화 없음') : TIER_KO[r.tier];
  return `${seasonLabel(r.y)} ${TR_KO[r.f]}: ${base}${r.inj ? ' · <span class="bad">훈련 중 부상</span>' : ''}`;
}

/* ── growev.js에서 옮김 ── */
/* ── 화면 ── */
function gevCard(p) {   /* 선수 카드: 성장 이벤트 기록(말로만) + 멘토링 */
  const L = (p.gev || []).filter(e => e.k !== 'mt'), pr = mtPairOf(p), mtees = mtPairs().filter(x => x.m === p.id).map(x => findPlayer(x.p)).filter(Boolean);
  if (!L.length && !pr && !mtees.length) return '';
  const rows = L.map(e => statRow(`${typeof seasonLabel === 'function' ? seasonLabel(e.y) : e.y} 오프시즌`, `<b>${GEV_KO[e.k]}</b>${e.m ? ` <span class="dim">(${e.m})</span>` : ''}`)).join('');
  return panel('성장 기록', `${rows}${pr ? statRow('멘토', `<b>${(findPlayer(pr.m) || {}).name || '?'}</b> (${MT_TIER[pr.tier].ko}) · ${pr.n}/${MT_MAX_SEASONS}시즌`) : ''}${mtees.length ? statRow('멘토 역할', mtees.map(q => q.name).join(', ')) : ''}`, { right: '사건만 · 수치 비공개' });
}
function mentorCard() {   /* 직원·훈련 → 훈련 계획: 멘토 지정(§55 [멘토 지정] 선수명A → 선수명B) */
  const u = me(), R = G.teams[u], mine = mtPairs().filter(x => x.t === u && mtValid(x));
  const young = R.filter(p => p.age <= 24).sort((a, b) => b.est - a.est), sel = UI.mtSel && R.find(p => p.id === UI.mtSel) ? UI.mtSel : (young.find(p => !mtPairOf(p)) || young[0] || {}).id;
  const mp = sel != null ? findPlayer(sel) : null, cands = mp ? mtCands(mp) : [];
  const pairRows = mine.map(x => { const v = mtValid(x); return `<tr><td><b>${v.m.name}</b> → <b>${v.p.name}</b></td><td>${MT_TIER[x.tier].ko}</td><td class="r" data-l="진행">${x.n}/${MT_MAX_SEASONS}시즌</td><td>${btn('해제', 'mtdel', { s: 1, v: v.p.id })}</td></tr>`; }).join('');
  return `<div class="card mt-10"><h3>멘토링 <span class="r small muted">룰 §55 · 다음 오프시즌 성장부터 반영</span></h3>
  <div class="small muted">같은 포지션군(가드·윙·빅맨)에서 나이 7세 이상·평가 10 이상 차이 나는 선배를 24세 이하 선수의 멘토로 지정합니다. 등급(레전드·스타·베테랑)은 선배의 평가·경력과 코치진이 본 리더십으로 정해지고, 높을수록 성장과 2년차 슬럼프 예방에 도움이 됩니다. 최대 ${MT_MAX_SEASONS}시즌, 트레이드·방출 시 끝납니다. 효과 수치는 공개하지 않습니다.</div>
  ${pairRows ? `<table class="mt-8"><tr><th>멘토 → 멘티</th><th>등급</th><th class="r">진행</th><th></th></tr>${pairRows}</table>` : '<div class="small mt-6 dim">지정된 멘토링이 없습니다.</div>'}
  ${young.length ? `<div class="row mt-8"><select data-a="mtsel" aria-label="멘티 선택">${young.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${p.name} (${p.age}세 · ${GRP_KO[posGrp(p)]})${mtPairOf(p) ? ' · 멘토 있음' : ''}</option>`).join('')}</select>
    ${cands.length ? cands.map(m => btn(`${m.name} — ${MT_TIER[mtTier(m)].ko}`, 'mtset', { s: 1, v: m.id + ':' + sel })).join(' ') : '<span class="small dim">조건에 맞는 선배가 없습니다.</span>'}</div>` : '<div class="small mt-6 dim">24세 이하 선수가 없습니다.</div>'}</div>`;
}

/* ── gamecenter.js에서 옮김 ── */
/* 승리 확률 흐름 그래프(engine.js wpNow로 경기 중 1분마다 기록한 홈 승리 확률). flip: 원정 팀 기준으로 뒤집기. shown: 공개한 쿼터 수(쿼터별 다시 보기) */
function gcWpSvg(g, flip, shown) {
  const W = g.wp.map(p => flip ? 1 - p : p), nq = 4 + (g.ot || 0), cut = shown >= nq ? W.length : Math.min(48, shown * 12), L = W.slice(0, cut);
  if (!L.length) return '<div class="small muted">1쿼터를 보면 흐름이 나옵니다.</div>';
  const n = W.length, X = i => (8 + (i + 1) / n * 284).toFixed(1), Y = p => (6 + (1 - p) * 78).toFixed(1);
  const pts = `8,${Y(.5)} ` + L.map((p, i) => `${X(i)},${Y(p)}`).join(' '), qx = [12, 24, 36, 48].filter(m => m < n).map(m => `<line x1="${X(m - 1)}" y1="4" x2="${X(m - 1)}" y2="86" stroke="var(--line)" stroke-width="1"/>`).join('');
  const lo = Math.min(...L), hi = Math.max(...L), last = L[L.length - 1], done = cut === W.length;
  const txt = done ? (last >= .5 ? (lo < .25 ? `한때 ${Math.round(lo * 100)}%까지 떨어졌다가 뒤집은 경기` : hi - lo < .35 ? '처음부터 끝까지 앞선 쪽' : `가장 낮을 때 ${Math.round(lo * 100)}%`) : (hi > .75 ? `한때 ${Math.round(hi * 100)}%까지 올랐다가 놓친 경기` : `가장 높을 때 ${Math.round(hi * 100)}%`)) : `지금 ${Math.round(last * 100)}%`;
  return `<svg viewBox="0 0 300 90" width="100%" height="90" role="img" aria-label="승리 확률 흐름"><line x1="8" y1="${Y(.5)}" x2="292" y2="${Y(.5)}" stroke="var(--line2)" stroke-dasharray="3 3"/>${qx}<polyline points="${pts}" fill="none" stroke="var(--acc)" stroke-width="2"/></svg>
  <div class="small muted">${txt} · 점수 차·남은 시간·경기 전 전력 차로 계산한 확률입니다.</div>`;
}

/* ── timeout.js에서 옮김 ── */
function tmText(e, g, shown) {
  const t = tmText0(e, g, shown), part = shown != null && shown < (g.ot ? 5 : 4);
  return part ? t.replace(/\((?:[^()]*?)(?:최종|출전)[^()]*\)/g, '').replace(/\s+([.·])/g, '$1').replace(/\s{2,}/g, ' ') : t;   // 다시 보기 중에는 최종 파울·출전·점수 차를 가린다
}
function tmCard(g, shown) {   /* 경기센터 카드: shown = 공개한 쿼터 수(다시 보기용) */
  const f = tmEvents(g); if (!f) return '';
  const ev = f.ev.filter(e => e.q < shown), by = {};
  ev.forEach(e => (by[e.q] = by[e.q] || []).push(e));
  const body = ev.length ? Object.keys(by).map(i => `<div class="small mt-6"><b>${TM_QN[i]}</b></div>${by[i].map(e => `<div class="small mt-6"><span class="tag">${tmTag(e.k)}</span> ${esc(tmText(e, g, shown))}</div>`).join('')}`).join('') : empty('여기까지 눈에 띄는 작전타임·교체는 없었습니다');
  const sum = shown >= (g.ot ? 5 : 4) ? `<div class="small mt-8 muted">눈에 띈 작전타임 ${ABBR[g.a]} ${f.to[g.a]}회 · ${ABBR[g.h]} ${f.to[g.h]}회 + 점수 흐름과 무관한 일상 운용 추정 ${ABBR[g.a]} ${f.rt[g.a]}개 · ${ABBR[g.h]} ${f.rt[g.h]}개 (팀당 상한 ${TM_MAX}개)</div>` : '';
  return card('작전타임·교체', body + sum + `<div class="small dim mt-8">경기 엔진의 점수·쿼터·박스(출전·파울)와 맞게 감독 유형별로 배치한 흐름입니다. 연속 득점의 크기와 시점은 쿼터 점수 안에서 정한 추정이며 포제션 기록이 아닙니다. 타임아웃 상한 7개는 룰(§82-B), 요청 기준은 설계 추정입니다. 일상 운용 작전타임은 개수만 추정했고 개별 장면은 적지 않았습니다(실제 사용량은 일반 관찰 팀당 5~6개, 통계 미확인).</div>`, { cls: 'flat', mt: 8 });
}

/* ── load.js에서 옮김 ── */
/* 일정 표시: 다음 n경기 */
function rlNext(n = 5) {
  const S = G.S, u = G.user, out = []; if (!rlOn() || u == null) return out;
  for (let d = S.day; d < Math.min(82, S.day + n); d++) { const g = rlGame(S, u, d); if (!g) continue; const home = g[0] === u; out.push({ d, opp: home ? g[1] : g[0], home, b2b: rlB2B(S, u, d), tv: rlTV(S, d, g[0], g[1]), road: home ? 0 : rlRoad(S, u, d), alt: !home && g[0] === RL_DEN, gap: rlGap(S, u, d) }); }
  return out;
}
function rlRows() {   /* 화면용(말만) */
  const S = G.S, u = G.user; if (!rlOn() || u == null) return []; const Fm = rlRecov(S, u, S.day), plan = rlUserPlan(S, S.day, Fm), O = S.rlo || {};   // 몸 상태 = 다음 경기 전(휴식일 회복 반영) — 계획과 같은 값
  return G.teams[u].filter(p => p.mpg > 0 || S.inj[p.id]).sort((a, b) => b.est - a.est).slice(0, 12).map(p => ({ p, inj: S.inj[p.id], f: fatBand(Fm[p.id] || 0), n: (S.rn && S.rn[p.id]) || 0, pol: p.rlp || 'coach', view: rlCoachView(S, p, Fm), next: plan.find(z => z.id === p.id), ord: O[p.id] && O[p.id].d === S.day ? O[p.id].v : null }));
}
function rlCard() {
  if (!rlOn() || G.user == null) return ''; const S = G.S, N = rlNext(5), x = stfOf(G.user, 'hc'), R = rlRows(), nb = N.filter(z => z.b2b).length;
  const strip = N.map(z => `<div class="rlg${z.b2b ? ' b2b' : ''}"><div class="small dim">${z.d + 1}경기${z.d === S.day ? ' · 다음' : ''}</div><b>${z.home ? 'vs' : '@'} ${ABBR[z.opp]}</b><div class="small">${z.gap === 0 ? '전날 경기' : `휴식 ${z.gap >= 7 ? '올스타 휴식기' : z.gap + '일'}`}</div><div>${rlBadges(z)}</div></div>`).join('');
  const fw = f => f >= 3 ? `<span class="bad">${FAT_WORD[f]}</span>` : f >= 2 ? `<span class="gold">${FAT_WORD[f]}</span>` : f === 1 ? FAT_WORD[f] : '<span class="dim">정상</span>';
  const rows = R.map(r => r.inj ? `<tr><td><b>${esc(r.p.name)}</b></td><td data-l="몸 상태"><span class="bad">부상</span> ${esc(r.inj.txt)}</td><td data-l="시즌 휴식">${r.n}경기</td><td data-l="감독 의견" class="small dim">—</td><td data-l="다음 경기">결장</td><td></td></tr>`
    : `<tr><td><b>${esc(r.p.name)}</b> <span class="small dim">${posKo(r.p)} · ${r.p.age}세</span></td><td data-l="몸 상태">${fw(r.f)}</td><td data-l="시즌 휴식">${r.n}경기</td><td data-l="감독 의견" class="small">${esc(r.view)}</td>
      <td data-l="다음 경기">${r.next ? `<span class="gold">휴식</span> <span class="small dim">${RL_WHY[r.next.why]}</span>` : '출전'}${r.ord ? ' <span class="tag">직권</span>' : ''}</td>
      <td data-l="방침·지시"><div class="fx fx-wrap rlbtn">${Object.keys(RL_POL).map(k => `<button class="btn s${r.pol === k ? ' p' : ''}" data-a="rlpol" data-v="${r.p.id}|${k}">${RL_POL[k]}</button>`).join('')}
      ${r.ord ? `<button class="btn s" data-a="rlord" data-v="${r.p.id}|clear">지시 취소</button>` : r.next ? `<button class="btn s" data-a="rlord" data-v="${r.p.id}|play">출전 지시</button>` : `<button class="btn s" data-a="rlord" data-v="${r.p.id}|rest">휴식 지시</button>`}</div></td></tr>`).join('');
  return card(`체력·휴식 관리 <span class="small dim">다음 5경기 백투백 ${nb}회</span>`, `<div class="rlstrip">${strip}</div>
  <table class="mt-8"><tr><th>선수</th><th>몸 상태(다음 경기 전)</th><th>시즌 휴식</th><th>감독 의견</th><th>다음 경기</th><th>방침·지시</th></tr>${rows}</table>
  <div class="small muted mt-8">출전 시간·휴식은 ${x ? esc(x.name) + ' 감독' : '코치진'}이 정합니다. 단장은 선수별 방침을 정하거나 다음 경기를 직권으로 지시할 수 있고, 감독 판단과 다르면 관계가 나빠집니다. 몸 상태는 트레이너 보고(말)이며 피로 수치는 보이지 않습니다.
  백투백 2차전에는 모든 선수의 경기력이 떨어지고 부상 위험이 커집니다. 스타를 부상 없이 전국 중계 경기에 쉬게 하면 리그 벌금($100,000), 시즌 5회째부터 리그 경고·팬 불만.
  경기 사이 휴식일은 게임 일정(경기일 82개) 위에 덧입힌 설계 추정이며 실제 NBA 일정이 아닙니다.</div>`, { mt: 12 });
}

/* ── cdetail.js에서 옮김 ── */
function kickTag(p) {
  if (!p || !p.kick || !(p.kick.pct > 0) || p.kick.end !== kickEnd(p)) return ''; const k = p.kick;
  if (k.paid) return ` <span class="small dim">트레이드 키커 ${k.pct}% (이번 계약에서 ${k.amt > 0 ? '이미 지급' : '맥스라 무효 처리'})</span>`;
  const c = kickCalc(p); return ` <span class="small warn" title="${k.src === 'real' ? esc(KICK_SRC) : '계약 조건'}">트레이드 키커 ${k.pct}%${c ? c.void ? ' · 맥스 연봉이라 지금은 무효' : ` · 지금 트레이드 시 ${fmt(c.bonus)}` : ''}</span>`;
}

/* ── cup.js에서 옮김 ── */
function cupHtml() {
  const S = G.S, u = typeof me === 'function' ? me() : G.user, hist = (G.cupHist || []).slice().reverse();
  const H = hist.length ? `<h3 class="mt-14">역대 NBA 컵</h3>${hist.map(c => `<div>${2026 + c.y}-${String(2027 + c.y).slice(2)} <b>${TEAMS[c.w][1]}</b> ${c.s} ${TEAMS[c.l][1]} <span class="small muted">MVP ${c.mvp}</span></div>`).join('')}` : '';
  if (!cupOn(S)) return `<div class="card"><h3>NBA 컵</h3><div class="small muted">11월 조별 리그 → 12월 8강·4강·결승(라스베이거스). 조별·8강·4강은 정규시즌 성적에 들어가고, 결승만 빠집니다.</div>${H || '<div class="scrow empty">아직 기록이 없습니다.</div>'}</div>`;
  const C = S.cup, row = (r, i, g) => `<tr class="${r.t === u ? 'me' : ''}"><td class="dim">${i + 1}</td><td>${TEAMS[r.t][1]}</td><td class="r">${r.w}-${r.l}</td><td class="r">${r.pd > 0 ? '+' : ''}${r.pd}</td></tr>`;
  const grp = `<div class="grid g2">${C.grp.map(g => `<div><b>${g.n}</b><table><tr><th></th><th>팀</th><th class="r">승-패</th><th class="r">득실</th></tr>${cupGrpTable(S, g).map((r, i) => row(r, i, g)).join('')}</table></div>`).join('')}</div>`;
  const ko = C.g.filter(x => x.k !== 'g').map(x => { const w = x.ph > x.pa ? x.h : x.a, l = w === x.h ? x.a : x.h; return `<div style="${w === u || l === u ? 'color:var(--gold)' : ''}">${cupLab(x.k)} · <b>${TEAMS[w][1]}</b> ${Math.max(x.ph, x.pa)}-${Math.min(x.ph, x.pa)} ${TEAMS[l][1]}</div>`; }).join('');
  const nxt = C.done ? `<div class="gold">우승 ${TEAMS[C.w][1]} · MVP ${(findPlayer(C.mvp) || {}).name || '-'}</div>` : C.fin ? `<div class="small">결승: ${C.fin.map(t => ABBR[t]).join(' vs ')} (12월 16일, 정규시즌 미반영)</div>` : C.qf ? '' : `<div class="small muted">조별 리그 경기일: 10월 31일 · 11월 6·13·19·26일. 조 1위 3팀 + 조 2위 중 최고 1팀이 컨퍼런스 8강.</div>`;
  return `<div class="card"><h3>${typeof seasonLabel === 'function' ? seasonLabel() : ''} NBA 컵</h3>${nxt}${ko ? `<div class="mt-8">${ko}</div>` : ''}<div class="mt-8">${grp}</div><div class="small muted mt-8">상금(선수 1인당): 우승 $530,933 · 준우승 $212,373 · 4강 $106,187 · 8강 $53,093 — 리그가 선수에게 주며 구단 캡·재정과는 관계없습니다.</div>${H}</div>`;
}

/* ── asw.js에서 옮김 ── */
function prkHtml() {
  const S = G.S; if (!S || !S.prk) return '<div class="card"><h3>파워 랭킹</h3><div class="small muted">정규시즌 2주째부터 매주 발표합니다.</div></div>';
  const P = S.prk, u = G.user, row = (t, i) => { const j = P.prev ? P.prev.indexOf(t) : -1, mv = j >= 0 ? j - i : 0, [w, l] = S.rec[t], L = (S.l10 && S.l10[t]) || [];
    return `<tr class="clk ${t === u ? 'me' : ''}" data-a="team" data-v="${t}"><td class="dim">${i + 1}</td><td>${TEAMS[t][1]}</td><td class="r">${w}-${l}</td><td class="r">${L.reduce((a, x) => a + x, 0)}-${L.length - L.reduce((a, x) => a + x, 0)}</td><td class="r ${mv > 0 ? 'good' : mv < 0 ? 'bad' : 'dim'}">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + (-mv) : '–'}</td></tr>`; };
  return `<div class="card"><h3>파워 랭킹 ${P.wk}주차 <span class="r">승률·득실차·최근 10경기·지금 전력</span></h3><table><tr><th></th><th>팀</th><th class="r">승-패</th><th class="r">최근 10</th><th class="r">변동</th></tr>${P.r.map(row).join('')}</table></div>`;
}
function aswHtml() {
  const A = G.asw && G.S && G.asw.y === G.year ? G.asw : null, u = G.user, nm = x => `<span style="${x[2] === u ? 'color:var(--gold)' : ''}">${x[1]} <span class="dim small">${ABBR[x[2]]}</span></span>`;
  const H = (G.aswHist || []).slice().reverse().slice(0, 10).map(h => `<div class="small">${2026 + h.y}-${String(2027 + h.y).slice(2)} · 3점 ${h.tp} · 덩크 ${h.dk} · 올스타 MVP ${h.mvp} (${h.s})</div>`).join('');
  if (!A) return `<div class="card"><h3>올스타 주말</h3><div class="small muted">올스타 선정(2월 중순) 직후 3점슛·슬램덩크 콘테스트와 올스타 게임이 열립니다. 경기력·능력치에는 영향이 없습니다.</div>${H ? `<h3 class="mt-14">지난 기록</h3>${H}` : ''}</div>`;
  const tbl = (X, unit) => X ? `<table><tr><th>선수</th><th class="r">1라운드</th><th class="r">결선</th></tr>${X.r1.map(x => { const f = X.fin.find(y => y[0] === x[0]); return `<tr><td>${nm(x)}${X.w === x[0] ? ' 🏆' : ''}</td><td class="r">${x[3]}</td><td class="r">${f ? f[3] : ''}</td></tr>`; }).join('')}</table>` : '<div class="small muted">참가자가 모자라 열리지 않았습니다.</div>';
  return `<div class="card"><h3>${typeof seasonLabel === 'function' ? seasonLabel() : ''} 올스타 주말</h3><div class="grid g2"><div><b>3점슛 콘테스트</b> <span class="small dim">만점 40</span>${tbl(A.tp)}</div><div><b>슬램덩크 콘테스트</b> <span class="small dim">덩크 2개 합(덩크당 30~50)</span>${tbl(A.dk)}</div></div>
  <div class="mt-8"><b>올스타 게임</b>: 동부 ${A.asg.e} - ${A.asg.w} 서부 · MVP ${A.asg.mvpN}</div>${H ? `<h3 class="mt-14">지난 기록</h3>${H}` : ''}</div>`;
}

/* ── famkt.js(FA 시장·계약 성향) 화면 ── */
const FA_AVG = { money: .31, win: .2, role: .19, loyal: .1, market: .07, secure: .14 };   /* 리그 평균 가중치(설계 추정) — 등급 기준 */
function faPrefCard(p) {
  if (G.user == null || !p || typeof faPref !== 'function') return ''; const W = faPref(p), mine = p.team === G.user, inMkt = G.fa.includes(p) || G.pending.includes(p);
  const nObs = ((G.psObs && G.psObs[p.id]) || []).length, sd = Math.max(3, (mine ? 3 : inMkt ? 7 : 11) - nObs);
  const v = k => clamp(70 + 30 * (W[k] / FA_AVG[k] - 1), 40, 99);
  const top = FA_PK.slice().sort((a, b) => v(b) - v(a)).slice(0, 2).map(k => FA_PK_KO[k]);
  return panel('계약 성향', `<div class="rtlist">${FA_PK.map(k => statRow(FA_PK_KO[k], gradeChip(v(k), sd), { cls: 'rtr' })).join('')}</div>
    <div class="small mt-8">계약을 정할 때 크게 따지는 것(추정): <b>${top.join(', ')}</b></div>
    <div class="small dim mt-6">FA·재계약·연장·트레이드 요청 판단에 쓰입니다. 가장 큰 금액이 늘 이기지는 않습니다. 우리 선수일수록, 사건으로 드러난 단서가 쌓일수록 범위가 좁아집니다.</div>`, { right: `${mine ? '구단 면담·대리인 기준' : '대리인·업계 평판 기준'} · 등급(범위 = 불확실성)` });
}
/* FA 목록 칸: 다른 구단 제안 현황(보도·업계 소문 수준 — 금액은 비공개) */
function faMktTag(p) {
  if (typeof FA_ON !== 'function' || !FA_ON()) return ''; const L = faOffs(p.id); if (!L.length) return '';
  const F = G.fam, soon = p.faDue == null || p.faDue <= F.d; return `<span class="tag ${G.pending.includes(p) ? 'warn' : ''}" title="${L.map(o => ABBR[o.t]).join('·')}">다른 구단 제안 ${L.length}곳${soon ? ' · 결정 임박' : ' · 고민 중'}</span> `;
}
function faMktCard() {
  if (typeof FA_ON !== 'function' || !FA_ON()) return ''; const F = G.fam, L = F.log.slice(-6).reverse(), own = G.pending.filter(p => faOffs(p.id).length);
  const hot = faPool(F.y).filter(p => p.est >= 74 && faOffs(p.id).length && !G.pending.includes(p)).slice(0, 5);
  return `<div class="card mb-12"><h3>FA 시장 ${F.d}일째 <span class="r small muted">프리시즌 시작과 함께 닫힘 · 지금까지 계약 ${F.log.length}건</span></h3>
    ${own.length ? `<div class="small"><span class="warn">다른 구단 제안을 받는 우리 재계약 대상:</span> ${own.map(p => `${esc(p.name)}(${faOffs(p.id).map(o => ABBR[o.t]).join('·')})`).join(', ')}</div>` : ''}
    ${hot.length ? `<div class="small mt-6">고민 중인 주요 FA: ${hot.map(p => `${esc(p.name)}(${faOffs(p.id).map(o => ABBR[o.t]).join('·')})`).join(', ')}</div>` : ''}
    ${L.length ? `<div class="small mt-6">최근 계약: ${L.map(x => `${esc(x.n)} → ${ABBR[x.t]} ${fmt(x.sal)}×${x.yrs}년`).join(' / ')}</div>` : '<div class="small mt-6 muted">아직 계약 소식이 없습니다. 구단들이 제안을 내고 있습니다.</div>'}
    <div class="small dim mt-6">선수는 제안을 며칠 비교해 정합니다(금액·우승 가능성·역할·정든 팀·시장·계약 기간을 성향대로 따짐). 우리 재계약 대상도 다른 구단이 첫날부터 데려갈 수 있습니다.</div></div>`;
}
