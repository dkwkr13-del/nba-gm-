'use strict';
/* 유망주 리그 기록 (드래프트 후보의 이번 시즌 대학·해외·프렙 경기 기록). scouting.js 다음에 로드. 주 난수 미사용(해시), 저장 필드 없음(선수·날짜로 언제나 같은 값).
   - 실력 신호 z = 현재 기량(ovr) + 경기력 흔들림. 시즌을 6구간으로 나누고 구간마다 해시 정규 난수를 더해 평균한다 → 경기가 쌓일수록 기록이 실력에 가까워진다.
     시즌 전체 흔들림(표준편차): 대학 4.0 · 해외 성인 리그 3.5 · 고교·프렙 7.0 (상대 수준이 낮을수록 기록이 덜 말해 준다, 설계 추정).
   - 박스 기록은 z와 나이·세부 능력치(3점·자유투·패스·리바운드·스틸·블록)로 만든다. 같은 실력이면 나이 많은 선수가 대학에서 더 많이 넣는다.
     실제 맞춤(2025 드래프트, 대학 시즌): 1~5순위 평균 약 17~19점(플래그 19.2·하퍼 19.4·베일리 17.6·에지컴 15.0) · 로터리 하위~1라운드 12~15점 ·
     2라운드·미지명 4학년 10~15점. 해외 성인 리그 10대 후보는 15~25분 6~12점(에생게 BBL·트라오레 LNB·사라프 BBL 수준). 경기 수: 대학 31~37 · 해외 28~44 · 프렙 20~30.
   - 스카우트 반영: 공개 기록은 모든 구단이 보는 정보라 우리 종합 평가(scoutApply)와 AI 평가(aiView) 모두에 '현재 기량' 관측 하나로 더해진다. 잠재 상한에는 쓰지 않는다. */
const PST_SD = { 대학: 4, 해외: 3.5, 프렙: 7 }, PST_G = { 대학: [31, 37], 해외: [28, 44], 프렙: [20, 30] };
const PST_CONF = ['SEC', '빅텐', '빅12', 'ACC', '빅이스트'], PST_MID = ['마운틴웨스트', 'WCC', 'A-10', '아메리칸', '미주리밸리', '빅웨스트'];
const PST_EU = ['스페인 ACB', '프랑스 LNB', '독일 BBL', '아드리아틱 ABA', '이탈리아 LBA', '유로리그'], PST_AS = ['호주 NBL(넥스트 스타)', '일본 B리그', '중국 CBA'];
const pstH = (p, ...k) => hrand(hsalt(), 'pst', p.id, ...k);
const pstN = (p, ...k) => (pstH(p, ...k, 1) + pstH(p, ...k, 2) + pstH(p, ...k, 3) + pstH(p, ...k, 4) - 2) * 1.732;
const pstKind = p => p.overseas ? '해외' : p.age <= 18 ? '프렙' : '대학';
function pstLeague(p) {
  const k = pstKind(p), h = pstH(p, 'lg');
  if (k === '해외') return regOf(p) === '유럽' ? PST_EU[Math.floor(h * (p.ovr >= 72 ? 6 : 5))] : PST_AS[Math.floor(h * 3)];
  if (k === '프렙') return h < .45 ? '오버타임 엘리트' : '고교(프렙 스쿨)';
  return p.ovr + 6 * (h - .5) >= 64 ? PST_CONF[Math.floor(pstH(p, 'cf') * 5)] : PST_MID[Math.floor(pstH(p, 'cf') * 6)];
}
/* 시즌 진행(0~1): 대학 11월 초~4월 초 · 프렙 12월~3월 · 해외 10월~5월. 정규시즌 밖(플레이오프·드래프트)은 끝, 프리시즌은 0 */
function pstFrac(p) {
  if (!G) return 0; if (G.phase === 'po' || G.phase === 'draft' || (G.draft && G.draft.cls && G.draft.cls.includes(p))) return 1; if (G.phase !== 'reg' || !G.S) return 0;
  const d = G.S.day, k = pstKind(p); return clamp(k === '해외' ? (d + 2) / 90 : k === '프렙' ? (d - 18) / 55 : (d - 7) / 70, 0, 1);
}
/* 지금까지의 기록. null = 아직 시즌 전 */
function pstLine(p) {
  const f = pstFrac(p), K = Math.floor(f * 6 + 1e-9); if (K < 1) return null; const k = pstKind(p), sd = PST_SD[k];
  let z = 0; for (let i = 1; i <= K; i++) z += pstN(p, 'blk', i); z = p.ovr + z / K * sd * Math.sqrt(6);   /* K구간 평균의 표준편차 1/√K → 지금 흔들림 sd·√(6/K), 시즌 끝(K=6)에 sd */
  const [g0, g1] = PST_G[k], gF = Math.round(g0 + (g1 - g0) * pstH(p, 'gm')), g = Math.max(1, Math.round(gF * K / 6 - (K < 6 ? pstH(p, 'gk', K) * 2 : 0)));
  const r = q => typeof rtA === 'function' ? rtA(p, q) : 50, big = ['PF', 'C'].includes(posP(p)), a = p.age;
  const lv = k === '해외' ? .62 : k === '프렙' ? 1.1 : 1;   /* 성인 리그는 출전·득점 몫이 작다 */
  const mpg = clamp((k === '해외' ? 15 + (z - 66) * .55 + (a - 18) * 1.2 : 24 + (z - 64) * .45 + (a - 19) * 1.1) + 2.5 * pstN(p, 'min'), k === '해외' ? 8 : 14, k === '해외' ? 30 : 36);
  const pts = Math.max(1.5, (k === '해외' ? 8.5 + (z - 70) * .45 + (a - 19) * .5 : 14 + (z - 70) * .5 + (a - 20) * .8) * (k === '프렙' ? 1.4 : 1) + 1.8 * pstN(p, 'pts')) * Math.min(1, mpg / (k === '해외' ? 20 : 28) + .15);
  const m30 = mpg / 30, reb = Math.max(.8, (2 + (r('dreb') - 40) * .07 + (r('oreb') - 40) * .03 + (big ? 1.5 : 0)) * m30 * (k === '해외' ? .85 : 1) + .6 * pstN(p, 'reb'));
  const ast = Math.max(.3, (.8 + (r('pass') - 40) * .055 + (r('handle') - 40) * .025) * m30 * (k === '해외' ? .8 : 1) + .4 * pstN(p, 'ast'));
  const stl = Math.max(.1, (.5 + (r('stl') - 40) * .022) * m30 + .15 * pstN(p, 'stl')), blk = Math.max(0, (.15 + Math.max(0, r('blk') - 40) * .045) * m30 + .15 * pstN(p, 'bl'));
  const tpa = Math.max(0, (r('three') - 42) * .12 * m30 * lv + .5 * pstN(p, 'tpa')), tp = clamp(.29 + (r('three') - 50) * .0024 + .025 * pstN(p, 'tp') * Math.sqrt(6 / K) / 1.6, .15, .47);
  const fg = clamp(.42 + (z - 70) * .0025 + (big ? .07 : 0) - Math.min(.06, tpa / Math.max(4, pts) * .1) + .018 * pstN(p, 'fg'), .34, .66), ft = clamp(.6 + (r('ft') - 40) * .0045 + .03 * pstN(p, 'ft'), .45, .92);
  const o = v => Math.round(v * 10) / 10;
  return { k, lg: pstLeague(p), g, gF, K, z, sd: sd * Math.sqrt(6 / K), mpg: o(mpg), pts: o(pts), reb: o(reb), ast: o(ast), stl: o(stl), blk: o(blk), fg, tp: tpa >= .3 ? tp : null, tpa: o(tpa), ft };
}
/* 스카우트 반영용 관측: 기록에서 읽는 현재 기량과 그 불확실성 */
function pstObs(p) { const L = pstLine(p); return L ? { est: L.z, sdN: L.sd } : null; }
const pstPct = x => (x * 100).toFixed(1) + '%';
function pstText(p, short) {
  const L = pstLine(p); if (!L) return short ? '<span class="dim">시즌 전</span>' : '';
  if (short) return `${L.pts}점 ${L.reb}리 ${L.ast}어`;
  return `<div class="card mt-10"><h3>이번 시즌 기록 <span class="r small muted">${L.lg} · ${L.g}경기${L.K < 6 ? ' (시즌 중)' : ''}</span></h3>
  <div class="small">${L.mpg}분 · <b>${L.pts}점</b> · ${L.reb}리바운드 · ${L.ast}어시스트 · ${L.stl}스틸 · ${L.blk}블록</div>
  <div class="small">야투 ${pstPct(L.fg)} · 3점 ${L.tp != null ? `${pstPct(L.tp)} (경기당 ${L.tpa}개 시도)` : '거의 안 던짐'} · 자유투 ${pstPct(L.ft)}</div>
  <div class="small muted mt-6">${L.k === '해외' ? '성인 프로 리그라 출전 시간과 득점이 대학보다 적게 나옵니다.' : L.k === '프렙' ? '상대 수준이 낮아 기록이 실력을 덜 말해 줍니다.' : '같은 실력이면 나이 많은 선수가 대학에서 더 많이 넣습니다.'} 모든 구단이 보는 공개 기록이라 우리와 다른 구단 평가에 함께 반영됩니다.</div></div>`;
}
/* 대학 시즌 구간이 바뀌는 날 우리 종합 평가를 다시 계산(기록이 쌓인 만큼 반영) */
function pstTick() { if (!G || G.phase !== 'reg' || !G.scout || !G.scout.length) return; const K = Math.floor(pstFrac(G.scout.find(p => pstKind(p) === '대학') || G.scout[0]) * 6 + 1e-9); if (K !== G.pstK) { G.pstK = K; if (typeof refreshScoutEst === 'function') refreshScoutEst(); } }
