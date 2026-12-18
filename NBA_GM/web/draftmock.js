'use strict';
/* 드래프트 시즌 흐름(2026-12-16, 문서 룰_드래프트 §44·§53, 드래프트_드래프트데이 5-1·5-2, 드래프트_자동생성 「특수 생성 이벤트」의 실제 버전). combine.js·pstat.js 다음에 로드. 주 난수 미사용(해시).
   1) 클래스 평가: 공개 빅보드 상위 10명 평균 값으로 역대급(상위 5%)·풍년(상위 20%)·평년·약체(하위 10%)·역대 최약(하위 3%)을 매긴다.
      기준값은 생성 클래스 300개 분포(상위 10명 평균 5%=77.3·10%≈78.3·20%=79.5·80%=83.3·95%=85.6)에서 잡았다. 빅맨 풍년(상위 5명 중 빅맨 3명 이상, 상위 10명 중 6명 이상)·
      해외파 강세(상위 5명 중 해외 2명 이상, 2024년 리세셰·사르 1·2순위 같은 해) 꼬리표. 언론 평가일 뿐 지명 행동은 바꾸지 않는다.
   2) 시즌 중 모의 드래프트: 대학 시즌 구간(pstat 6구간, 대략 12월~4월 토너먼트 뒤)마다 공개 빅보드를 다시 매긴다. 30개 구단 합의 = 시즌 전 평가 + 이번 시즌 기록.
      현재 기량 관측을 기록(오차 pstat sd)으로 보정하는 베이지안 가중 w = σ보드² / (σ보드² + σ기록²), 빅보드에서 현재 기량 몫은 0.5 → 이동 = 0.5·w·(기록 − 시즌 전 관측).
      값 분포는 그대로(컴바인과 같은 재배치)라 리그 재능 총량은 변하지 않는다. 실제 모의 드래프트도 로터리 바깥은 시즌 동안 ±5~15순위씩 움직인다.
   3) 얼리 엔트리 철회: 실제 NCAA 철회 마감(5월 말, 컴바인 뒤)·해외 마감(6월 중순)에 맞춰 컴바인 직후, 21세 이하 후보 중 빅보드 46~90위(2라운드 하위·미지명 예상)가
      학교·소속팀으로 돌아간다(46~60위 25% · 61~90위 35%, 해외 선수는 절반). 실제로 얼리 엔트리 신청자의 절반가량이 철회한다(2024 NCAA 신청 약 200명 중 100명 이상).
      다음 해 클래스에 한 살 많아져 다시 나오고, 1년 성장(나이별 미완성 폭 P.GAP 차이)과 줄어든 관측 오차가 붙는다. 정점은 그대로.
   4) 버스트 우려 경고: 드래프트 직전 공개 빅보드 상위 10명 중 공개 신호(메디컬 소견·시즌 기록 부진·컴바인 하위 등급)가 가장 나쁜 1명이 기준을 넘으면 전문가 경고 뉴스.
      실제로 거의 매년 상위권 한두 명에게 이런 평이 붙는다. 정보는 이미 공개된 것이라 AI 지명은 그대로 둔다(뉴스·카드 표시만). */
const CLS_CUT = [[85.5, '역대급'], [83.3, '풍년'], [78.3, '평년'], [77.0, '약체'], [-1e9, '역대 최약']];
function clsGrade(cls) {
  const L = (cls || []).filter(p => !p.drafted).slice().sort((a, b) => b.board - a.board); if (L.length < 10) return null;
  const m = L.slice(0, 10).reduce((s, p) => s + p.board, 0) / 10, g = CLS_CUT.find(c => m >= c[0])[1], tags = [];
  if (L.slice(0, 5).filter(p => BIGS.has(p.arch)).length >= 3 && L.slice(0, 10).filter(p => BIGS.has(p.arch)).length >= 6) tags.push('빅맨 풍년');
  if (L.slice(0, 5).filter(p => p.overseas).length >= 2) tags.push('해외파 강세');
  return { g, tags, m };
}
const clsLabel = cls => { const r = clsGrade(cls); return r ? r.g + (r.tags.length ? ' · ' + r.tags.join(' · ') : '') : ''; };
function clsNews(cls, when) {
  const r = clsGrade(cls); if (!r) return; const Y = typeof draftYearNow === 'function' ? draftYearNow() : 2027 + G.year, top = cls.slice().sort((a, b) => b.board - a.board).slice(0, 3).map(p => p.name).join('·');
  const txt = { 역대급: '전문가들이 역대급 클래스로 평가합니다. 하위권 팀들의 탱킹 경쟁이 거셀 전망', 풍년: '상위권이 두터운 풍년 클래스라는 평가', 평년: '예년 수준의 클래스라는 평가', 약체: '확실한 상위권이 적은 약체 클래스라는 평가', '역대 최약': '역대 최약 클래스 논란 — 일부 팀은 FA 시장으로 눈을 돌릴 전망' }[r.g];
  say(`📋 ${Y} 드래프트 클래스 ${when || '시즌 전'} 평가: ${txt}${r.tags.length ? ` (${r.tags.join(', ')})` : ''}. 상위권: ${top}`, 'news');
}
/* ── 모의 드래프트 ── */
const MOCK_LB = ['12월', '1월', '2월', '3월', '4월', '최종'];
function mockUpdate(K) {
  const cls = G.scout; if (!cls || !cls.length || typeof pstLine !== 'function') return;
  for (const p of cls) if (p.bd0 == null) { p.bd0 = p.board; p.en0 = p.en0 != null ? p.en0 : p.est; }
  const prev = new Map(cls.slice().sort((a, b) => b.board - a.board).map((p, i) => [p, i + 1])), vals = cls.map(p => p.bd0).sort((a, b) => b - a), sc = new Map();
  for (const p of cls) { const L = pstLine(p), se = (p.sig || 6) * .6; let s = p.bd0; if (L) { const w = se * se / (se * se + L.sd * L.sd); s += .5 * w * (L.z - p.en0); } sc.set(p, s); }
  cls.sort((a, b) => sc.get(b) - sc.get(a)); cls.forEach((p, i) => { p.board = vals[i]; p.mkD = prev.get(p) - (i + 1); p.mkR = i + 1; });
  G.mock = { y: cls[0].draftYear, K, d: dateStr() };
  const top = cls.slice(0, 60), up = top.slice().sort((a, b) => b.mkD - a.mkD)[0], dn = cls.slice(0, 45).sort((a, b) => a.mkD - b.mkD)[0], f = p => `${p.name} ${prev.get(p)}→${p.mkR}위`;
  const mo = +(String(dateStr()).split('.')[1] || 0); say(`📋 [${K === 6 ? '최종' : mo ? mo + '월' : MOCK_LB[K - 1]} 모의 드래프트] 1순위 예상 ${cls[0].name}${up && up.mkD >= 4 ? ` · 급상승 ${f(up)}` : ''}${dn && dn.mkD <= -4 ? ` · 급하락 ${f(dn)}` : ''}`, 'news');
  if (K === 6) clsNews(cls, '시즌 종료');
}
const mkTag = p => !p.mkD || !G.mock || G.mock.y !== p.draftYear ? '' : p.mkD > 0 ? ` <span class="good small">▲${p.mkD}</span>` : ` <span class="bad small">▼${-p.mkD}</span>`;
/* ── 얼리 엔트리 철회 → 다음 해 복귀 ── */
function eeWithdraw(cls) {
  if (!cls || !cls.length) return; const y = cls[0].draftYear; if (G.ee && G.ee.y === y) return; G.ee = { y, n: 0 }; G.eeRet = G.eeRet || [];
  const out = [];
  cls.forEach((p, i) => { const rk = i + 1; if (p.drafted || p.age > 21 || rk < 46 || rk > 90 || p.stash || p.reentry) return;
    const pr = (rk <= 60 ? .25 : .35) * (p.overseas ? .5 : 1); if (hrand('eewd', hsalt(), y, p.id) < pr) out.push(p); });
  for (const p of out) { if (typeof clTeamOf === 'function') { const t = clTeamOf(p); if (t >= 0) p.clPrev = t; } cls.splice(cls.indexOf(p), 1); G.eeRet.push(p); }   // 대학 복귀 선수는 원래 학교(이적 포털에서 옮길 수 있음)
  G.ee.n = out.length; if (!out.length) return;
  const nm = out.slice(0, 4).map(p => `${p.name}(${p.overseas ? (p.cty || '해외') : '대학'})`).join(', ');
  say(`📰 얼리 엔트리 철회 마감: ${nm}${out.length > 4 ? ` 외 ${out.length - 4}명` : ''}이 드래프트 신청을 철회하고 한 시즌 더 뜁니다`, 'news');
}
function eeReturn(cls) {
  if (!cls || !G.eeRet || !G.eeRet.length) return; const y = cls[0].draftYear, back = G.eeRet.filter(p => p.draftYear < y); if (!back.length) return;
  G.eeRet = G.eeRet.filter(p => !back.includes(p));
  for (const p of back) {
    const a0 = p.age, a1 = Math.min(24, a0 + 1), d = (P.GAP[a0] || 3) - (P.GAP[a1] || 3) + nrmH('eegr', hsalt(), y, p.id) * 1.5;
    const ovr0 = p.ovr, raw0 = p.ovr > P.RK_KNEE ? P.RK_KNEE + (p.ovr - P.RK_KNEE) / P.RK_SLOPE : p.ovr, raw = raw0 < p.peak ? Math.min(p.peak, raw0 + d) : raw0 + (p.peak - raw0) * .2;   /* 정점보다 높은 현재치(숨은 부상 손실 등)는 정점 쪽으로 조금 내려간다 */
    p.ovr = raw > P.RK_KNEE ? P.RK_KNEE + (raw - P.RK_KNEE) * P.RK_SLOPE : raw; p.maxOvr = p.ovr; p.age = a1; p.sig = P.EST_SIG[a1] + (p.overseas ? 2 : 0);
    p.board += .5 * (p.ovr - ovr0) + .375 - (P.BOARD_AGE || 0);   /* 빅보드 = .5·상한 + .5·현재 + 나이항: 현재 기량 성장분 절반, 한 살 많아진 감점 */
    p.draftYear = y; p.eeBack = 1; delete p.cmb; delete p.bd0; if (p.en0 != null) p.en0 += p.ovr - ovr0; delete p.mkD; delete p.mkR; delete p.bust; if (p.pros) p.pros.mk = null;
    cls.push(p);
  }
  cls.sort((a, b) => b.board - a.board);
  say(`📰 지난해 드래프트 신청을 철회했던 ${back.length}명이 ${back.slice(0, 3).map(p => p.name).join('·')}${back.length > 3 ? ' 등' : ''} 다시 드래프트 후보로 나옵니다`, 'news');
}
/* ── 버스트 우려 경고 ── */
function bustWarn(cls) {
  if (!cls || cls.length < 10) return; const y = cls[0].draftYear; if (G.bustW && G.bustW.y === y) return; G.bustW = { y, id: null };
  const T = cls.filter(p => !p.drafted).slice(0, 10), risk = p => { const c = p.cmb, L = typeof pstLine === 'function' ? pstLine(p) : null; let r = 0, why = [];
    if (c && c.med === 'major') { r += 2; why.push('메디컬 소견'); } else if (c && c.med === 'minor') { r += .7; why.push('부상 이력'); }
    if (L && p.en0 != null) { const g = (L.z - p.en0) / Math.max(1, L.sd); if (g < -.8) { r += -g * .8; why.push('시즌 기록 부진'); } }
    if (c && c.gr != null && c.gr <= 1) { r += .6; why.push('컴바인 하위 등급'); }
    return [r + hrand('bustw', hsalt(), y, p.id) * .4, why]; };
  const R = T.map(p => [p, ...risk(p)]).sort((a, b) => b[1] - a[1])[0]; if (!R || R[1] < 1.3 || !R[2].length) return;
  const p = R[0]; p.bust = y; G.bustW.id = p.id;
  say(`📰 버스트 우려: 빅보드 ${cls.indexOf(p) + 1}위 ${p.name} — 일부 구단 스카우트가 ${R[2].join('·')}을 이유로 기대치를 낮췄다는 보도`, 'news');
}
if (typeof module !== 'undefined') module.exports = { clsGrade, mockUpdate, eeWithdraw, eeReturn, bustWarn };
