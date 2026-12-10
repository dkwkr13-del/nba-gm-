/* 드래프트 결과 보관·재평가 (drafthist.js)
   ─ 드래프트가 끝날 때(draftFinish) 60픽 결과를 G.dhist에 보관한다(최대 DH_KEEP개 클래스, 저장 포함).
     행: 순번·구단·원 소속(via)·권리 이적(rt)·선수·포지션·나이·지명 당시 공개 빅보드 순위(bb)·지명 직후 진로(f).
   ─ 진로(f): 1R 루키 계약(r1) / 정식 계약(std) / 비보장(ng2, 우리 구단 2라운드) / 투웨이(tw) / 캠프 경쟁(camp) / 해외 잔류(stash) / 지명 포기(pass).
     AI 2라운드 진로는 stash.js dr2AI 결과(p.dr2)와 계약 상태에서 읽는다. 공개 정보(계약 발표)만 쓴다.
   ─ 매 드래프트 종료 때 dhRefresh()가 이전 클래스의 "마지막으로 마친 시즌" 관측값(출전·득점·올스타/올-NBA 등 공개 이력)을 행에 저장해
     은퇴·방출 뒤에도 남긴다. 숨은 OVR·잠재·AI 값은 저장·표시하지 않는다.
   ─ 재평가(N년 뒤): 마친 시즌 수(c.k)와 관측 출전·이력으로 스타급/주전급/로테이션/벤치/후보/이탈로 나누고
     순번 기대와 비교해 '기대 이상·스틸·기대 미달·버스트'를 표시한다. 구간(분·이력)과 기대 등급은 설계 추정이다.
   ─ 화면: 리그 → 드래프트 탭(dhPage). 소식함 드래프트 메시지에서 바로 이동.
   ─ 스카우트 적중 기록: 드래프트 종료 직전(보고서 삭제 전) dhSnap()이 우리 보드 순위(bd = 우리 추정 현재·상한 평균 순위)와
     스카우트별 마지막 보고서(sr = [스카우트 id, 현재 추정, 상한 추정])를 지명자 행에 저장한다(스카우트 이름·전문분야는 G.dhsc).
     2시즌 이상 지난 클래스에서 스카우트가 자기 평가 상위 절반으로 본 선수와 하위 절반으로 본 선수의 결과(주전급 이상 인원)를 센다.
     우리 보드가 공개 빅보드보다 5순위 이상 높게/낮게 본 선수들의 결과도 센다. 인원수만 보이고 비율·정확도 점수는 만들지 않는다.
     출전 기회·성장·부상에 좌우되는 관측이라 표본이 작으면 '표본 부족'으로 둔다(구간은 설계 추정).
   난수 미사용(주 난수열 불변). */
const DH_KEEP = 12;
const dhList = () => G.dhist || (G.dhist = []);
const DH_FATE_KO = { r1: '1R 루키 계약', std: '정식 계약', ng2: '비보장 계약', tw: '투웨이', camp: '캠프 경쟁', stash: '해외 잔류', pass: '지명 포기', x: '확인 불가' };
const DH_TIER = { out: [0, '리그 이탈'], rsv: [1, '후보·유망주'], bench: [2, '벤치'], rot: [3, '로테이션'], st: [4, '주전급'], star: [5, '스타급'] };

function dhFate(e, p) {
  if (e.pass) return 'pass';
  if (!p) return 'x';
  if (p.stashOf != null) return 'stash';
  if (p.tw) return 'tw';
  if (e.n <= 30) return 'r1';
  if (p.dr2 === 'std') return 'std';
  if (p.dr2 === 'camp') return 'camp';
  return p.ng2 ? 'ng2' : 'std';
}
/* 드래프트 종료 직전(scoutPurge 전): 우리 보드 순위·스카우트별 마지막 보고서 스냅샷. 우리 구단이 있을 때만 */
function dhSnap() {
  const d = G.draft; if (!d || !d.cls || G.user == null) return; const m = {}, sc = G.dhsc || (G.dhsc = {});
  const B = d.cls.slice().sort((a, b) => (.5 * b.est + .5 * b.estCeil) - (.5 * a.est + .5 * a.estCeil));
  B.forEach((p, i) => { const R = {}; for (const r of (G.sreps && G.sreps[p.id]) || []) R[r.sid] = r;   /* 스카우트별 마지막 보고서 */
    const sr = Object.values(R).map(r => { if (!sc[r.sid]) sc[r.sid] = { nm: r.nm, spec: r.spec || null }; return [r.sid, +r.est.toFixed(1), +r.ceil.toFixed(1)]; });
    m[p.id] = { bd: i + 1, sr }; if (G.wk && G.wk.y === G.year && G.wk.done && G.wk.done[p.id]) m[p.id].wk = 1; });
  G.dhSnap = { y: G.year, m };
}
function dhArchive() {
  const d = G.draft; if (!d || !d.log || !d.log.length) return; const Y = G.year, L = dhList(); if (L.some(c => c.y === Y)) return;
  const sn = G.dhSnap && G.dhSnap.y === Y ? G.dhSnap.m : {};
  const rows = d.log.slice().sort((a, b) => a.n - b.n).map(e => { const p = e.pass ? null : findPlayer(e.id), q = !e.pass && sn[e.id];
    return Object.assign(q ? Object.assign({ bd: q.bd, sr: q.sr }, q.wk ? { wk: 1 } : {}) : {}, { n: e.n, t: e.t, via: e.via != null ? e.via : null, rt: e.rt != null ? e.rt : null, id: e.pass ? null : e.id, name: e.pass ? '' : e.name, pos: e.pass ? '' : (p ? posKo(p) : posOf(e.arch)), age: e.age || 0, bb: e.bb || 0, pass: !!e.pass, cash: !!e.cash, f: dhFate(e, p) }); });
  G.dhSnap = null;
  L.push({ y: Y, lb: seasonLabel(), rows, k: 0 }); while (L.length > DH_KEEP) L.shift();
}
function dhStatus(p) {
  if (!p) return null; if (p.stashOf != null) return { k: 'stash', t: p.stashOf }; if (p.tw) return { k: 'tw', t: p.team };
  if (p.team != null && G.teams[p.team] && G.teams[p.team].includes(p)) return { k: 'nba', t: p.team };
  return { k: 'fa', t: null };
}
/* 마친 시즌 직후(드래프트 종료 때, 은퇴 처리 전) 이전 클래스 행에 관측값 저장 */
function dhRefresh() {
  for (const c of dhList()) { c.k = (c.k || 0) + 1;
    for (const r of c.rows) { if (r.id == null) continue; const p = findPlayer(r.id), st = dhStatus(p), h = p && p.hon || {};
      if (!p) { if (r.s) r.s.k = 'out'; else r.s = { k: 'out', ppg: 0, mpg: 0, as: 0, a: 0, mvp: 0 }; continue; }
      const nba = st.k === 'nba'; r.s = { k: st.k, t: st.t, ppg: nba ? +(p.ppg || 0).toFixed(1) : 0, mpg: nba ? Math.round(p.mpg || 0) : 0,   /* 투웨이·FA·해외는 NBA 로스터 출전 기록으로 보지 않는다 */ as: h.as || 0, a: (h.a1 || 0) + (h.a2 || 0) + (h.a3 || 0), mvp: (h.mvp || 0) + (h.dpoy || 0) + (h.fmvp || 0) }; }
    if (DH_REVIEW_YEARS.includes(c.k) && typeof dhReview === 'function') dhReview(c); }
}
/* 관측 등급(공개 기록): 올스타·올-NBA·MVP 계열 이력 = 스타급, 평균 출전 26분↑ 주전급, 14분↑ 로테이션, 그 밖에 출전 기록 있음 = 벤치, 없음 = 후보 */
function dhTier(c, r) {
  if (r.pass || !c.k) return null; const s = r.s; if (!s || s.k === 'out') return 'out';
  if (s.as || s.a || s.mvp) return 'star'; if (s.mpg >= 26) return 'st'; if (s.mpg >= 14) return 'rot'; if (s.mpg > 0) return 'bench'; return 'rsv';
}
const dhExpect = n => n <= 5 ? 4 : n <= 14 ? 3 : n <= 30 ? 2 : 1;
function dhVerdict(c, r, tier) {
  if (!tier) return ''; const rk = DH_TIER[tier][0], d = rk - dhExpect(r.n);
  if (r.n > 14 && rk >= 4) return 'steal'; if (r.n <= 14 && c.k >= 3 && rk <= 2) return 'bust';
  return d >= 2 ? 'up' : d <= -2 && c.k >= 2 ? 'down' : '';
}
/* 적중 기록: 결과 = 주전급 이상(관측 등급 4↑). 스카우트 집계는 2시즌 이상 지난 클래스만 */
const dhGood = (c, r) => { const t = dhTier(c, r); return t ? DH_TIER[t][0] >= 4 : null; };
function dhBoardStats(c) {   /* 우리 보드 vs 공개 빅보드 — 클래스 하나 */
  const L = c.rows.filter(r => r.bd && !r.pass && dhTier(c, r)); if (!L.length) return null; const cnt = f => { const A = L.filter(f); return { n: A.length, g: A.filter(r => dhGood(c, r)).length }; };
  return { top: cnt(r => r.bd <= 10), hi: cnt(r => r.bb && r.bd <= r.bb - 5), lo: cnt(r => r.bb && r.bd >= r.bb + 5), all: L.length };
}
function dhScoutStats() {   /* 스카우트별 누적: 자기 평가(현재·상한 평균) 상위 절반 / 하위 절반의 결과 */
  const S = {}, sc = G.dhsc || {};
  for (const c of dhList()) { if ((c.k || 0) < 2) continue; const by = {};
    for (const r of c.rows) { if (!r.sr || r.pass || !dhTier(c, r)) continue; for (const [sid, e, ce] of r.sr) (by[sid] = by[sid] || []).push({ v: .5 * e + .5 * ce, g: dhGood(c, r) }); }
    for (const sid in by) { const A = by[sid].sort((a, b) => b.v - a.v); if (A.length < 4) continue; const h = Math.floor(A.length / 2), hi = A.slice(0, h), lo = A.slice(A.length - h), o = S[sid] || (S[sid] = { sid, nm: (sc[sid] || {}).nm || '스카우트', spec: (sc[sid] || {}).spec, hn: 0, hg: 0, ln: 0, lg: 0, cl: 0 });
      o.hn += hi.length; o.hg += hi.filter(x => x.g).length; o.ln += lo.length; o.lg += lo.filter(x => x.g).length; o.cl++; } }
  return Object.values(S).map(o => Object.assign(o, { cur: (G.scouts || []).some(x => String(x.id) === String(o.sid)), word: o.hn + o.ln < 12 ? '표본 부족' : (o.hg / o.hn - o.lg / o.ln >= .15 ? '높게 본 선수가 더 잘 풀림' : o.hg / o.hn - o.lg / o.ln <= -.05 ? '평가와 결과가 엇갈림' : '뚜렷한 경향 없음') }));
}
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
/* 1·3·5·10년 뒤 소식함 재평가(스카우트팀): 공개 기록 기준 스틸·버스트·우리 지명자 결과 */
const DH_REVIEW_YEARS = [1, 3, 5, 10];
function dhReview(c) {
  if (G.user == null) return; const sm = dhClassSum(c), v = { steal: [], bust: [], up: [], down: [] };
  for (const r of c.rows) { const k = dhVerdict(c, r, dhTier(c, r)); if (k) v[k].push(r); }
  const bs = dhBoardStats(c), nm = r => `${r.name}(${r.n}순위, ${r.t === me() ? '우리 지명' : ABBR[r.t]})`, top = (L, asc) => L.slice().sort((a, b) => asc ? a.n - b.n : b.n - a.n).slice(0, 3).map(nm).join(', ');
  const mine = c.rows.filter(r => r.t === me() && !r.pass).map(r => { const t = dhTier(c, r); return `${r.name}(${r.n}순위) — ${t ? DH_TIER[t][1] : '기록 전'}${dhVerdict(c, r, t) ? ' · ' + DH_V_KO[dhVerdict(c, r, t)] : ''}`; });
  const tsum = Object.keys(DH_TIER).sort((a, b) => DH_TIER[b][0] - DH_TIER[a][0]).filter(k => sm.T[k]).map(k => `${DH_TIER[k][1]} ${sm.T[k]}명`).join(' · ');
  addMsg({ from: '스카우트팀', title: `${c.lb} 드래프트 ${c.k}년 뒤 재평가`, body: `${c.lb} 드래프트 지명자 ${sm.n}명을 ${c.k}시즌 공개 기록(출전 시간·올스타·올-NBA 이력)으로 다시 봤습니다.\n${tsum}.\n${v.steal.length ? '스틸: ' + top(v.steal) + '\n' : ''}${v.bust.length ? '버스트: ' + top(v.bust, true) + '\n' : ''}${v.up.length && !v.steal.length ? '기대 이상: ' + top(v.up) + '\n' : ''}${v.down.length && !v.bust.length ? '기대 미달: ' + top(v.down, true) + '\n' : ''}${bs ? '우리 보드: 상위 10명 중 주전급↑ ' + bs.top.g + '명' + (bs.hi.n ? ', 시장보다 높게 본 ' + bs.hi.n + '명 중 ' + bs.hi.g + '명' : '') + '\n' : ''}${mine.length ? '우리 지명자: ' + mine.join(' / ') : '우리 구단은 이 클래스에서 지명한 선수가 없습니다.'}\n등급 구간은 설계 추정이며 이후 성장·부상으로 달라질 수 있습니다.` });
}
const DH_V_KO = { steal: '스틸', bust: '버스트', up: '기대 이상', down: '기대 미달' };
function dhClassSum(c) {
  const T = {}; let n = 0; for (const r of c.rows) { const k = dhTier(c, r); if (!k) continue; T[k] = (T[k] || 0) + 1; n++; }
  const F = {}; for (const r of c.rows) if (r.n > 30) F[r.f] = (F[r.f] || 0) + 1;
  return { T, F, n };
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
if (typeof module !== 'undefined') module.exports = { dhFate, dhTier, dhScoutStats, dhBoardStats };
