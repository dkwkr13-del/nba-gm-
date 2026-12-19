/* 화면 카드·표시 조각(2026-12-19 완전 분리 1단계): 엔진 파일 안에 남아 있던 HTML 그리기 함수를 옮겨 왔다.
   엔진 상태를 읽기만 하고(그리기는 viewSandbox 격리 안에서 돈다) 문자열을 돌려준다. 엔진 파일에는 HTML이 없다(tests/headless_test.js H6). */
'use strict';
/* ── bio.js에서 옮김 ── */
/* 선수 카드 한 줄: 생년월일(나이) · 키 · 몸무게 · 윙스팬 */
function bioLine(p) {
  const b = bdOf(p), B = bodyOf(p); if (!b && !B) return '';
  const est = bdEst(p) ? ' <span class="dim small">(추정)</span>' : '';
  const ws = B ? `${B.ws.toFixed(1)}cm <span class="dim small">(${B.ws - B.ht >= 0 ? '+' : ''}${(B.ws - B.ht).toFixed(1)} · ${BIO_WS_KO[B.wsS] || B.wsS}${B.wsY ? ' ' + B.wsY : ''})</span>` : '-';
  const tag = p.body && (p.body.mut || p.body.brk) && typeof CMB_MUT_KO !== 'undefined' ? `<div class="small gold mt-4">스카우트 메모: ${p.body.mut ? CMB_MUT_KO[p.body.mut] : CMB_BRK_KO[p.body.brk]}</div>` : '';
  const ch = (B && B.grew >= 1 ? `<div class="small mt-4">키 변화: 처음보다 +${B.grew.toFixed(1)}cm${p.bPos && p.bPos !== posP(p) ? ` · 경기 포지션 ${p.bPos}` : ''}</div>` : '') + (p.bChg && G && p.bChg.y === G.year ? `<div class="small mt-4">이번 시즌 몸 관리: ${BIO_CHG_KO[p.bChg.k]}(${p.bChg.kg > 0 ? '+' : ''}${p.bChg.kg}kg)</div>` : '');
  return tag + ch + `<div class="kv small mt-8"><span>생년월일</span><b>${bdKo(b)} (만 ${ageNow(p)}세)${est}</b><span>키 · 몸무게</span><b>${B ? B.ht + 'cm' : '-'} · ${B && B.wt ? B.wt + 'kg' : '-'}</b><span>윙스팬</span><b>${ws}</b></div>`;
}
/* 실제 선수 시즌별 정규시즌 기록·수상(realhist.js, 화면 전용 — 능력치·경기 결과에 쓰지 않는다) */
const RH_AW = [['ring', '우승'], ['fmvp', '파이널 MVP'], ['mvp', 'MVP'], ['dpoy', '올해의 수비수'], ['roy', '신인왕'], ['smoy', '식스맨'], ['mip', '기량발전상'], ['clutch', '클러치 선수'], ['scor', '득점왕'], ['as', '올스타']];
const rhSeason = y => `${y - 1}-${String(y).slice(2)}`;
function realHistCard(p) {
  const id = p && p.real && p.real.bbr, H = id && typeof REALHIST !== 'undefined' ? REALHIST[id] : null; if (!H) return '';
  const A = H.a || {}, pc = v => v == null ? '-' : (v * 100).toFixed(1), n1 = v => v == null ? '-' : v.toFixed(1);
  const aw = RH_AW.filter(([k]) => A[k]).map(([k, t]) => `<span class="pill">${t} ${A[k].length}회 <span class="dim">${A[k].map(rhSeason).join(', ')}</span></span>`)
    .concat([['nba', 'All-NBA'], ['def', 'All-Defense'], ['rook', 'All-Rookie']].filter(([k]) => A[k]).map(([k, t]) => `<span class="pill">${t} ${A[k].map(([y, n]) => `${rhSeason(y)} ${n === '1st' ? '1st' : n === '2nd' ? '2nd' : '3rd'}`).join(', ')}</span>`)).join(' ');
  const rows = H.s.slice().reverse().map(r => `<tr><td>${rhSeason(r[0])}</td><td>${r[1]}</td><td class="r">${r[2]}</td><td class="r">${n1(r[4])}</td><td class="r">${n1(r[5])}</td><td class="r">${n1(r[6])}</td><td class="r">${n1(r[7])}</td><td class="r">${n1(r[8])}</td><td class="r">${n1(r[9])}</td><td class="r">${pc(r[10])}</td><td class="r">${pc(r[11])}</td><td class="r">${pc(r[12])}</td><td class="r">${pc(r[13])}</td></tr>`).join('');
  return `<div class="card mt-10"><h3>실제 NBA 경력 <span class="r small dim">Basketball-Reference 기반 · 2026-12-01 기준</span></h3>${aw ? `<div class="small">${aw}</div>` : ''}
  <div class="tblwrap mt-8"><table class="small"><tr><th>시즌</th><th>팀</th><th class="r">경기</th><th class="r">분</th><th class="r">득점</th><th class="r">리바</th><th class="r">어시</th><th class="r">스틸</th><th class="r">블록</th><th class="r">FG%</th><th class="r">3P%</th><th class="r">FT%</th><th class="r">TS%</th></tr>${rows}</table></div>
  <div class="small dim mt-4">정규시즌 기록입니다. 플레이오프 시즌 기록은 원자료에 없어 넣지 못했고, 2025-26 시즌 수상·2026 파이널은 아직 반영되지 않았습니다(올스타·득점왕은 반영).</div></div>`;
}
/* ── tblock.js에서 옮김 ── */
/* 화면: 트레이드 화면 카드 — 우리 블록(상태)·리그에 알려진 블록(보도/소문 구분) */
function tbCard() {
  tbClean(); const u = me(), mine = tbOf(u), known = tbList().filter(x => x.src === 'ai' && x.news);
  const R = typeof ensureRumor === 'function' ? ensureRumor() : [], srcOf = x => { const r = R.filter(z => z.kind === 'block' && z.pid === x.pid).pop(); return r ? (r.src === 'press' ? '기자 보도' : '업계 소문') : '소문'; };
  const row = x => { const p = findPlayer(x.pid); return p ? `<div class="small clk lnk-row" data-a="player" data-v="${p.id}"><b>${esc(p.name)}</b> · ${ABBR[x.t]} · ${posKo(p)} ${p.age}세 · 추정 OVR ${ovrShow(p)} · ${fmt(p.sal)}×${p.years}년 <span class="dim">(${srcOf(x)})</span></div>` : ''; };
  return `<div class="card mb-12"><h3>트레이드 블록 <span class="r small muted">우리 ${mine.length}명 · 알려진 다른 구단 ${known.length}명</span></h3>
    <div class="small"><b>우리 팀</b> ${mine.length ? mine.map(x => { const p = findPlayer(x.pid); return p ? `<span class="pill clk lnk-row" data-a="player" data-v="${p.id}">${esc(p.name)} · ${x.news ? `문의 ${x.nq}건` : '보도 전'}</span>` : ''; }).join(' ') : '<span class="dim">올린 선수 없음 — 선수 카드에서 올릴 수 있습니다.</span>'}</div>
    <div class="mt-6">${known.length ? known.slice(-12).reverse().map(row).join('') : '<div class="small muted">알려진 다른 구단 블록 선수가 없습니다.</div>'}</div>${tbOpen() ? '' : '<div class="small dim mt-6">지금은 트레이드할 수 없는 기간이라 블록 문의가 멈춰 있습니다.</div>'}</div>`;
}
/* ── skills.js에서 옮김 ── */
function skIrPart(p) { const s = skOf(p); const n = Object.values(s).reduce((a, v) => a + v[0], 0); const ir = p.ir || 0; return ir > 0 ? Math.min(ir, n * SK_IRB) : 0; }
function skCard(p) {
  const s = skOf(p), vis = skVisible(p), hid = skHidden(p);
  if (!vis.length) return hid ? `<div class="small muted">특기: 스카우트 보고서가 쌓이면 드러납니다.</div>` : `<div class="small muted">눈에 띄는 특기가 없습니다.</div>`;
  const by = {}; for (const c of vis) (by[SK_DEF[c][0]] = by[SK_DEF[c][0]] || []).push(c);
  const fmtV = (v, u) => v == null ? '-' : u === '%' ? v.toFixed(1) + '%' : u === 'pp' ? (v > 0 ? '+' : '') + v.toFixed(1) + '%p' : String(v);
  const rows = Object.keys(SK_GRP).filter(g => by[g]).map(g => `<div class="small mt-6"><b>${SK_GRP[g]}</b> ${by[g].sort((a, b) => s[b][0] - s[a][0]).map(c => {
    const v = s[c], e = v.length > 2 ? v.slice(2) : skEv(p, c), ev = e ? SK_DEF[c][2].map(([l, u], i) => `${l} ${fmtV(e[i], u)}`).join(' · ') + (v[1] != null ? ` · 자격 선수 중 상위 ${100 - v[1]}%` : '') : v[1] != null ? `실제 기록 기준 · 자격 선수 중 상위 ${100 - v[1]}%` : '능력치로 판단(실제 기록 없음)';
    return `<details class="skd"><summary>${esc(SK_DEF[c][1])} <span class="muted">${SK_TIER[v[0]]}</span></summary><div class="small dim">${esc(ev)}</div></details>`; }).join('')}</div>`).join('');
  const part = skIrPart(p);
  return `${rows}${hid && vis.length < Object.keys(s).length ? '<div class="small muted mt-6">스카우트가 더 지켜보면 특기가 더 드러날 수 있습니다.</div>' : ''}${part > .3 ? `<div class="small dim mt-6">특기가 능력치 밖 기여 중 약 ${part.toFixed(1)}점을 설명합니다(OVR은 그대로).</div>` : ''}`;
}
/* ── smoke.js에서 옮김 ── */
function smkCard(sel) {   /* sel: 화면에서 고른 후보 id (app.js가 넘김) */
  const d = G.draft; if (!d || G.phase !== 'draft' || d.i >= 60) return ''; const S = smkState(); if (!S) return '';
  const open = S.R.filter(r => r.st === 'open' && r.i >= d.i).slice(0, 8), can = smkCanLeak(), rem = d.cls.filter(p => !p.drafted).sort((a, b) => b.board - a.board).slice(0, 30);
  return `<div class="card mt-12"><h3>정보전 <span class="r small muted">드래프트 전 보도 · 연막</span></h3>
  ${open.length ? open.map(r => `<div class="small">${r.i + 1}순위 ${ABBR[r.t]} → ${esc(r.nm)} <span class="dim">(${r.tier}등급 기자)</span></div>`).join('') : '<div class="small muted">남은 순번 보도가 없습니다.</div>'}
  ${S.leak ? `<div class="small mt-6">우리 연막: ${esc(S.leak.nm)}${S.leak.out ? ' — 들통남' : ''}</div>` : can ? `<div class="row g6 fx-c mt-8"><select data-a="smksel">${rem.map(p => `<option value="${p.id}" ${sel === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select><button class="btn s" data-a="smkleak">관심 흘리기</button><span class="small dim">드래프트당 1번 · 우리보다 앞 순번 구단이 반응할 수 있음</span></div>` : ''}</div>`;
}
/* ── swap.js에서 옮김 ── */
/* 트레이드 화면 카드 */
function swCard(aT, L = []) {   /* L: 화면에서 고른 스왑 [{y, dir}] (app.js가 넘김) */
  if (typeof draftYearNow !== 'function') return ''; const u = me(), on = (y, dir) => L.some(x => x.y === y && x.dir === dir);
  const rows = swYears().map(y => { const ok = swOwn1(u, y) && swOwn1(aT, y) && !swExists(y, u, aT);
    return `<div class="small row g6 fx-c">${y} 1R ${ok ? `<button class="btn s ${on(y, 'get') ? 'p' : ''}" data-a="tsw" data-v="${y}" data-k="get">우리가 받기</button><button class="btn s ${on(y, 'give') ? 'p' : ''}" data-a="tsw" data-v="${y}" data-k="give">우리가 주기</button>` : '<span class="dim">불가 — 한쪽에 그해 자기 1라운드 지명권이 없거나 이미 스왑이 있음</span>'}</div>`; }).join('');
  return `<div class="card mt-12"><h3>1라운드 스왑 권리 <span class="r small muted">받은 팀이 두 1R 중 높은 순번을 갖는다</span></h3>${rows}${L.length ? `<div class="small gold mt-6">고른 스왑: ${L.map(x => `${x.y} 1R ${x.dir === 'get' ? '우리가 받음' : '우리가 줌'}`).join(' · ')}</div>` : ''}<div class="small dim mt-4">스왑만으로는 한쪽 대가가 될 수 없습니다(선수·지명권·현금과 함께).</div></div>`;
}
/* ── wait.js에서 옮김 ── */
const waitBanner = c => c.wait ? `<div class="card talkst mb-8 small">📨 ${c.wait.d} 제안 전달 — <b>${c.wait.when ? `${c.wait.when} 답` : `${waitLeft(c.wait)}일 안에 답`}</b>이 옵니다(소식함). 기다리는 동안 질문·소문 확인은 가능하고, 조건을 바꾸려면 먼저 철회하세요.</div>` : '';
/* ── press.js에서 옮김 ── */
const pressGreenTag = p => { const k = pressGreenOf(p); return k === 'in' ? ' <span class="small dim" title="그린룸 초청">🛋</span>' : k === 'out' ? ' <span class="small dim" title="자택 대기">🏠</span>' : ''; };
/* ── load.js에서 옮김 ── */
const rlBadges = z => [z.b2b ? '<span class="tag warn">B2B</span>' : '', z.tv ? '<span class="tag">전국 중계</span>' : '', z.road >= 3 ? `<span class="tag muted">원정 ${z.road}연속</span>` : '', z.alt ? '<span class="tag muted">고지대</span>' : ''].filter(Boolean).join(' ');
/* ── engine.js에서 옮김 ── */
const formTag = p => { const f = formOf(p); if (!f || f.k === 'norm') return ''; return f.k === 'hot' ? ` <span class="good small" title="최근 10경기 평균 ${f.p10.toFixed(1)}점 (시즌 ${f.ps.toFixed(1)}점)">▲</span>` : ` <span class="bad small" title="최근 10경기 평균 ${f.p10.toFixed(1)}점 (시즌 ${f.ps.toFixed(1)}점)">▼</span>`; };
/* ── draftmock.js에서 옮김 ── */
const mkTag = p => !p.mkD || !G.mock || G.mock.y !== p.draftYear ? '' : p.mkD > 0 ? ` <span class="good small">▲${p.mkD}</span>` : ` <span class="bad small">▼${-p.mkD}</span>`;
/* ── combine.js에서 옮김 ── */
const cmbMedTag = p => p.cmb && p.cmb.y === p.draftYear ? (cmbMedSeen(p) === 'hid' ? ' <span class="warn small" title="선수 측이 우리에게 메디컬 자료를 주지 않음">🔒</span>' : p.cmb.med === 'major' ? ' <span class="bad small" title="컴바인 메디컬 레드 플래그">🚩</span>' : p.cmb.med === 'minor' ? ' <span class="warn small" title="컴바인 메디컬 경미한 이슈">⚕</span>' : '') : '';
/* ── cdetail.js에서 옮김 ── */
const wvTag = p => { const w = G.wv && G.wv.find(x => x.p === p); return w ? ` <span class="small warn">웨이버 중 (${ABBR[w.from]} 방출 · 남은 계약 ${mon(w.snap.sal)} × ${w.snap.years}년)</span>` : p.wvc && wvTradeBlock(p) ? ` <span class="small warn">웨이버 클레임 — 30일 트레이드 불가</span>` : ''; };
