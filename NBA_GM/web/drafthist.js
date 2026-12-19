/* 드래프트 결과 보관·재평가 (drafthist.js)
   ─ 드래프트가 끝날 때(draftFinish) 60픽 결과를 G.dhist에 보관한다(최대 DH_KEEP개 클래스, 저장 포함).
     행: 순번·구단·원 소속(via)·권리 이적(rt)·선수·포지션·나이·지명 당시 공개 빅보드 순위(bb)·지명 직후 진로(f).
   ─ 진로(f): 1R 루키 계약(r1) / 정식 계약(std) / 비보장(ng2, 우리 구단 2라운드) / 투웨이(tw) / 캠프 경쟁(camp) / 해외 잔류(stash) / 지명 포기(pass).
     AI 2라운드 진로는 stash.js dr2AI 결과(p.dr2)와 계약 상태에서 읽는다. 공개 정보(계약 발표)만 쓴다.
   ─ 매 드래프트 종료 때 dhRefresh()가 이전 클래스의 "마지막으로 마친 시즌" 관측값(출전·득점·올스타/올-NBA 등 공개 이력)을 행에 저장해
     은퇴·방출 뒤에도 남긴다. 숨은 OVR·잠재·AI 값은 저장·표시하지 않는다.
   ─ 재평가(N년 뒤): 마친 시즌 수(c.k)와 관측 출전·이력으로 스타급/주전급/로테이션/벤치/후보/이탈로 나누고
     순번 기대와 비교해 '기대 이상·스틸·대형 스틸·기대 미달·버스트'를 표시한다(순번별 기준은 dhVerdict 주석). 구간(분·이력)은 설계 추정이다.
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
/* 순번별 기대치 판정(2026-12-19 사용자 정의): "최상위 픽은 기대치가 최소 올스타·올-NBA급이니 그 정도 안 되면 버스트",
   "로터리·중후반 픽은 주전급으로만 안착해도 성공", "2라운더·언드래프티는 살아만 있어도 스틸, 올스타 이상이면 대형 스틸".
   1~3순위: 3년 뒤 로테이션 이하 또는 4년 뒤 올스타급 미만 = 버스트. 4~14순위: 4년 뒤 주전급 미만 = 버스트(2~3년 뒤 벤치 이하는 기대 미달), 스타급 = 기대 이상.
   15~30순위: 3년 뒤 벤치 이하·이탈 = 버스트, 주전급↑ = 스틸. 2라운드: 3년 뒤 NBA 로스터에 남아 있으면 스틸, 스타급(올스타·올-NBA 이력) = 대형 스틸.
   비교(게임 3시드×15시즌 실측 vs 실제): 1~3순위 올스타 미만 57%(실제 절반 안팎), 2라운드 6~8년 뒤 잔류 32%(실제 약 20%, 2009~14 지명자). */
function dhVerdict(c, r, tier) {
  if (!tier) return ''; const rk = DH_TIER[tier][0], k = c.k || 0, n = r.n, nba = r.s && (r.s.k === 'nba' || r.s.k === 'tw');
  if (n > 30) return rk >= 5 ? 'bigsteal' : k >= 3 && nba ? 'steal' : rk >= 4 ? 'up' : '';
  if (n > 14) return rk >= 4 ? 'steal' : k >= 3 && rk <= 2 ? 'bust' : k >= 2 && rk === 0 ? 'down' : '';
  if (n > 3) return rk >= 5 ? 'up' : k >= 4 && rk < 4 ? 'bust' : k >= 3 && rk <= 2 ? 'bust' : k >= 2 && rk <= 2 ? 'down' : '';
  return rk >= 5 ? '' : (k >= 3 && rk <= 3) || (k >= 4 && rk < 5) ? 'bust' : k >= 2 && rk <= 3 ? 'down' : '';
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
/* 1·3·5·10년 뒤 소식함 재평가(스카우트팀): 공개 기록 기준 스틸·버스트·우리 지명자 결과 */
const DH_REVIEW_YEARS = [1, 3, 5, 10];
function dhReview(c) {
  if (G.user == null) return; const sm = dhClassSum(c), v = { bigsteal: [], steal: [], bust: [], up: [], down: [] };
  for (const r of c.rows) { const k = dhVerdict(c, r, dhTier(c, r)); if (k) v[k].push(r); }
  const bs = dhBoardStats(c), nm = r => `${r.name}(${r.n}순위, ${r.t === me() ? '우리 지명' : ABBR[r.t]})`, top = (L, asc) => L.slice().sort((a, b) => asc ? a.n - b.n : b.n - a.n).slice(0, 3).map(nm).join(', ');
  const mine = c.rows.filter(r => r.t === me() && !r.pass).map(r => { const t = dhTier(c, r); return `${r.name}(${r.n}순위) — ${t ? DH_TIER[t][1] : '기록 전'}${dhVerdict(c, r, t) ? ' · ' + DH_V_KO[dhVerdict(c, r, t)] : ''}`; });
  const tsum = Object.keys(DH_TIER).sort((a, b) => DH_TIER[b][0] - DH_TIER[a][0]).filter(k => sm.T[k]).map(k => `${DH_TIER[k][1]} ${sm.T[k]}명`).join(' · ');
  addMsg({ from: '스카우트팀', title: `${c.lb} 드래프트 ${c.k}년 뒤 재평가`, body: `${c.lb} 드래프트 지명자 ${sm.n}명을 ${c.k}시즌 공개 기록(출전 시간·올스타·올-NBA 이력)으로 다시 봤습니다.\n${tsum}.\n${v.bigsteal.length ? '대형 스틸: ' + top(v.bigsteal) + '\n' : ''}${v.steal.length ? '스틸: ' + top(v.steal) + '\n' : ''}${v.bust.length ? '버스트: ' + top(v.bust, true) + '\n' : ''}${v.up.length && !v.steal.length && !v.bigsteal.length ? '기대 이상: ' + top(v.up) + '\n' : ''}${v.down.length && !v.bust.length ? '기대 미달: ' + top(v.down, true) + '\n' : ''}${bs ? '우리 보드: 상위 10명 중 주전급↑ ' + bs.top.g + '명' + (bs.hi.n ? ', 시장보다 높게 본 ' + bs.hi.n + '명 중 ' + bs.hi.g + '명' : '') + '\n' : ''}${mine.length ? '우리 지명자: ' + mine.join(' / ') : '우리 구단은 이 클래스에서 지명한 선수가 없습니다.'}\n등급 구간은 설계 추정이며 이후 성장·부상으로 달라질 수 있습니다.` });
}
const DH_V_KO = { bigsteal: '대형 스틸', steal: '스틸', bust: '버스트', up: '기대 이상', down: '기대 미달' };
function dhClassSum(c) {
  const T = {}; let n = 0; for (const r of c.rows) { const k = dhTier(c, r); if (!k) continue; T[k] = (T[k] || 0) + 1; n++; }
  const F = {}; for (const r of c.rows) if (r.n > 30) F[r.f] = (F[r.f] || 0) + 1;
  return { T, F, n };
}
if (typeof module !== 'undefined') module.exports = { dhFate, dhTier, dhScoutStats, dhBoardStats };
