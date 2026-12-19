'use strict';
/* 드래프트 컴바인·메디컬 (드래프트/드래프트_컴바인시스템.txt §0~§8·§10, 룰_드래프트 '메디컬 Red Flag', 통합개발프롬프트 C.2 '컴바인·메디컬 검사는 정보 획득 경로'·C.5)
   - 시점: 플레이오프 중 5월 중순(경기별 진행 12일째 ≈ 5월 12일). 플레이오프가 먼저 끝나면 드래프트 직전에 연다(cmbEnsure).
   - 대상: 공개 빅보드 상위 80명 초청(생성 리그 단순화). 빅보드 20위 안 10%는 불참 선언, 해외 선수 50%는 신체 측정·메디컬만 참가.
     5대5 스크리미지는 빅보드 21위 밖 참가자만(상위권은 보통 뛰지 않는다).
   - 측정값은 공개 정보로 생성한다(포지션·아키타입 기준 해시 — 생성 리그 값이며 실존 선수 측정이 아니다). 운동능력 테스트는 아키타입에서 나오고 농구 실력과 따로 논다('워크아웃 전사' 함정).
     슈팅 드릴은 숨은 슈팅 효율, 스크리미지·P&R IQ는 실제 기량에 소음을 섞은 관측값이다.
   - 메디컬: 숨은 부상 이력 p.medH(engine.js makeClass — 정점 손실 원인이 부상이었는지, 0/1/2)을 검사가 일부만 잡는다.
       medH 2 → 중대 80%·경미 15%·클린 5% / medH 1 → 경미 55%·중대 10%·클린 35% / medH 0 → 경미 8%(대수롭지 않은 소견)·클린 92%  (설계 추정)
     컴바인 메디컬은 30개 구단이 공유하는 공개 정보. 불참 선수는 '미확보' — 우리 개인 워크아웃에서 우리 의료진이 따로 본다.
     실제 위험(medH)은 입단 뒤 3시즌 동안 정규시즌 부상 확률 ×1.15(경미 이력)·×1.4(중대 이력)로 이어진다(medInjMul, 설계 추정).
   - 종합 점수(100점: 신체 15·운동 25·스킬 20·스크리미지 25·메디컬 10·인터뷰 5)와 등급 → 공개 빅보드 이동(§10 표·Top 5 상한), 메디컬 중대 소견 추가 −5~10,
     서프라이즈(빅보드 31~60위 참가자 1명 +10~20). 빅보드 값은 순위표를 다시 나눠 주는 방식(값 분포 유지)이라 AI 보드(p.board 가중)에 바로 반영된다.
   - AI 구단: 메디컬 소견을 팀별 위험 회피 성향(해시)만큼 지명 점수에서 뺀다(중대 −2·경미 −.6 × .5~1.5). 숨은 medH는 보지 않는다.
   - 인터뷰 등급(S/A/B/C)은 우리 구단 15분 면담 결과(비공개, 성격 축에서 말로). 숨은 값(실제 OVR·medH·확률)은 화면에 내지 않는다. 난수 미사용(hrand). */
const CMB_INV = 80, CMB_DAY = 12;
const CMB_GR = s => s >= 90 ? [5, '컴바인 킹'] : s >= 80 ? [4, '컴바인 엘리트'] : s >= 65 ? [3, '컴바인 통과'] : s >= 50 ? [2, '컴바인 우려'] : [1, '컴바인 폭탄'];
const CMB_MED_KO = { clean: '클린', minor: '경미한 이슈', major: '중대한 이슈(레드 플래그)', na: '미확보', hid: '미공유(선수 측 거부)' };
const cmbMedSeen = p => typeof stAvoid === 'function' && G && G.user != null && stAvoid(G.user, p) ? 'hid' : p.cmb.med;   /* 우리 구단이 보는 메디컬(steer.js: 선수 측이 자료를 주지 않은 구단은 모름) */
const cmbStars = n => '★'.repeat(n) + '☆'.repeat(5 - n);
const cmbH = (p, k) => hrand('cmb', p.id, k);
/* 신체(공개, 2026-12-19 사용자 규칙): 아키타입별 실제 분포(data/tools/build_real_league.py meta.archBody — 실제 로스터·FA의 그 아키타입 선수 등록 키·몸무게·윙스팬−키 평균·표준편차)
   + 실제 선수 한 명의 아키타입 대비 z점수 묶음(키·몸무게·윙스팬 차를 함께, 선수 id 해시로 고름). 그래서 돌연변이(윙스팬 |z| ≥ 2)·틀을 깨는 체격(키 |z| ≥ 2)이 실제 빈도(각 약 3%)로 나온다.
   실존 2027 후보: 학교 등록 키(실측), 공개 실측 윙스팬이 있으면 그 값, 몸무게·윙스팬은 그 키에 아키타입 분포. 맨발 키 = 등록 키 − 1.5cm(실제 로스터 컴바인 평균 차).
   체격은 OVR·잠재·아키타입에 쓰지 않는다(경기 엔진 매치업·컴바인 점수·화면만). 자료가 없으면 옛 포지션 기준. */
function cmbBody(p) {
  if (p.body) return p.body; const pos = posP(p), z = k => nrmH('cmbb', p.id, k), AB = typeof REALDATA !== 'undefined' && REALDATA.meta && REALDATA.meta.archBody, b = AB && AB.by[p.arch], q = p.pros || {};
  let lt, wt, ws, zh = 0, zd = 0;
  if (b) { const Z = AB.z, r = Z[Math.floor(hrand('cmbz', p.id) * Z.length)], WZ = Z.filter(x => x[2] != null); zh = r[0]; zd = r[2] != null ? r[2] : WZ[Math.floor(hrand('cmbzw', p.id) * WZ.length)][2];
    lt = q.ht || b[0] + b[1] * zh; if (q.ht) zh = (q.ht - b[0]) / Math.max(.5, b[1]); wt = b[2] + b[3] * r[1] + (lt - (b[0] + b[1] * r[0])) * .9; ws = q.ws || lt + b[4] + b[5] * zd; if (q.ws) zd = (q.ws - lt - b[4]) / Math.max(.5, b[5]); }
  else { const base = { PG: 190, SG: 194.5, SF: 200.5, PF: 205.5, C: 210.5 }[pos]; lt = q.ht || base + z('h') * 3.2; ws = q.ws || lt * (1.045 + z('w') * .022); wt = { PG: 86, SG: 91, SF: 98, PF: 105, C: 113 }[pos] + (lt - base) * .7 + z('k') * 5; }
  /* 학교 등록 키 vs 맨발 실측(2026-12-19): 2026 컴바인에 나온 뒤 학교로 돌아온 2027 후보 11명의 RealGM 등록 키 − 맨발 실측 = 평균 2.76cm·표준편차 1.26cm.
     실존 후보: 그 11명은 실제 맨발 값, 나머지는 등록 키 − (2.76 + 1.26 × 해시 정규값). 생성 후보: 맨발 = (NBA 등록 기준 키) − 1.5, 학교 등록 = 맨발 + 같은 분포 */
  const lg = 2.76 + 1.26 * z('lb'), ht = q.ht ? (q.bf || q.ht - lg) : lt - 1.5, reach = ht * 1.315 + (ws - ht) * .45 + z('r') * 2, hand = 21.6 + (ht - 185) * .05 + z('d') * .7;
  p.body = { ht: +ht.toFixed(1), ws: +ws.toFixed(1), reach: +reach.toFixed(1), wt: +wt.toFixed(1), hand: +hand.toFixed(1), list: +(q.ht || ht + lg).toFixed(0) };   // list: 학교·소속팀 등록 키
  if (Math.abs(zd) >= 2) p.body.mut = zd > 0 ? 'long' : 'short'; if (Math.abs(zh) >= 2) p.body.brk = zh > 0 ? 'tall' : 'small';
  return p.body;
}
const CMB_MUT_KO = { long: '아키타입 대비 윙스팬이 매우 긴 돌연변이급 체격', short: '아키타입 대비 윙스팬이 매우 짧은 체격' }, CMB_BRK_KO = { tall: '포지션 틀을 깨는 큰 체격', small: '포지션 틀을 깨는 작은 체격' };
function cmbAthletic(p) {   /* 운동능력(아키타입·포지션·해시) — 농구 기량과 별개 */
  const ts = typeof TS !== 'undefined' ? TS : null, g = posGrp(p), a = clamp(.45 + (ts && ts.ath.has(p.arch) ? .25 : 0) - (ts && ts.slow.has(p.arch) ? .22 : 0) + (g === 'G' ? .05 : 0) + nrmH('cmba', p.id, 'a') * .17, 0, 1), big = g === 'B';
  const vert = 78 + a * 30 + nrmH('cmba', p.id, 'v') * 3 - (big ? 3 : 0), lane = 11.85 - a * 1.35 + (big ? .35 : 0) + nrmH('cmba', p.id, 'l') * .12, spr = 3.48 - a * .46 + (big ? .08 : 0) + nrmH('cmba', p.id, 's') * .04;
  const bench = Math.max(0, Math.round(3 + 10 * cmbH(p, 'bench') + (big ? 4 : 0)));
  return { vert: Math.round(vert), lane: +lane.toFixed(2), spr: +spr.toFixed(2), bench };
}
const cmbGrade = (v, S, A, B, low) => low ? (v <= S ? 'S' : v <= A ? 'A' : v <= B ? 'B' : 'C') : (v >= S ? 'S' : v >= A ? 'A' : v >= B ? 'B' : 'C');
function cmbSkills(p) {   /* 슈팅(숨은 효율에서)·핸들링·P&R IQ·패스 — 관측값(소음 포함) */
  const ts = typeof TS !== 'undefined' ? TS : null, has = k => ts && ts[k].has(p.arch);
  const shot = Math.round(clamp(15 * (.56 + (p.ts - .555) * 4 + (has('sh') ? .14 : 0) + nrmH('cmbs', p.id, 'sh') * .1), 3, 15));
  const hv = (has('pm') ? .35 : 0) + (has('iso') ? .2 : 0) + (posGrp(p) === 'G' ? .15 : 0) + nrmH('cmbs', p.id, 'hd') * .2, hand = hv >= .45 ? 'A' : hv >= .15 ? 'B' : 'C';
  const iq = Math.round(clamp(4.5 + (p.ovr - 68) * .25 + (has('iq') ? 1.5 : 0) + nrmH('cmbs', p.id, 'iq') * 1.3, 1, 10));
  const pass = Math.round(clamp(5.5 + (has('iq') ? 1.5 : 0) + (has('pm') ? 1 : 0) + nrmH('cmbs', p.id, 'ps') * 1.4, 1, 10));
  return { shot, hand, iq, pass };
}
function cmbScrim(p) {   /* 24분 스크리미지(실제 기량 + 소음) */
  const z = k => nrmH('cmbg', p.id, k), q = p.ovr - 66, g = posGrp(p);
  const pts = Math.max(0, Math.round(7 + q * .55 + z('p') * 3.5)), reb = Math.max(0, Math.round((g === 'B' ? 6 : g === 'W' ? 4 : 2.5) + q * .12 + z('r') * 1.8)), ast = Math.max(0, Math.round((g === 'G' ? 3.5 : 1.5) + q * .1 + z('a') * 1.3));
  const stl = Math.max(0, Math.round(.8 + z('s') * .8)), blk = Math.max(0, Math.round((g === 'B' ? 1 : .3) + z('b') * .7)), to = Math.max(0, Math.round(1.8 + z('t') * 1.1));
  const T = typeof chTraits === 'function' ? chTraits(p) : { coach: .5, work: .5 }, coach = +clamp(5.2 + q * .12 + (T.coach - .5) * 2 + (T.work - .5) * 1.5 + z('c') * .9, 2, 10).toFixed(1);
  return { pts, reb, ast, stl, blk, to, coach };
}
function cmbMedical(p, salt) {   /* 숨은 부상 이력을 검사가 일부만 잡는다 */
  const h = hrand('cmbm', salt || 'c', p.id), m = p.medH || 0;
  return m === 2 ? (h < .8 ? 'major' : h < .95 ? 'minor' : 'clean') : m === 1 ? (h < .55 ? 'minor' : h < .65 ? 'major' : 'clean') : (h < .08 ? 'minor' : 'clean');
}
function cmbInterview(p) { const T = typeof chTraits === 'function' ? chTraits(p) : null; if (!T) return 'B'; const v = T.work * .45 + T.coach * .35 + (1 - T.media) * .2 + (cmbH(p, 'iv') - .5) * .25; return v >= .7 ? 'S' : v >= .55 ? 'A' : v >= .38 ? 'B' : 'C'; }
function cmbScore(c) {
  const B = c.body, wsr = B.ws / B.ht, er = { PG: 247, SG: 254, SF: 262, PF: 268, C: 274 }[c.pos];
  let s = clamp(10 + (wsr - 1.045) * 110 + (B.reach - er) * .25 - .8 * ((B.list || B.ht + 2.76) - B.ht - 2.76), 0, 15);   /* 등록 키보다 보통(2.76cm)보다 더 작게 재면 감점, 크게 재면 가점 */
  if (c.ath) { const G4 = [cmbGrade(c.ath.vert, 104, 95, 80), cmbGrade(c.ath.lane, 10.5, 11, 11.8, 1), cmbGrade(c.ath.spr, 3.0, 3.2, 3.5, 1), cmbGrade(c.ath.bench, 15, 10, 5)]; c.athG = G4; s += G4.reduce((a, g) => a + { S: 6.25, A: 5.6, B: 4.6, C: 2.8 }[g], 0); } else s += 18;
  if (c.sk) s += c.sk.shot / 3 + { A: 5, B: 4, C: 2.5 }[c.sk.hand] + c.sk.iq / 2 + c.sk.pass / 2; else s += 14;
  s += c.scr ? clamp(c.scr.coach * 1.7 + Math.min(10, c.scr.pts * .75) - c.scr.to * .4, 0, 25) : 17;
  s += { clean: 10, minor: 5, major: 0, na: 7 }[c.med]; s += { S: 5, A: 4.5, B: 3.5, C: 1.5 }[c.iv];
  return +clamp(71 + (s - 67) * 1.3, 0, 100).toFixed(1);   // 원점수 → 등급표 척도(생성 클래스 평균 약 71, 통과 구간이 가운데 — 설계 추정 보정)
}
const cmbMove = (sc, rk, h) => { const r = (a, b) => a + Math.floor(h * (b - a + 1)); let m = sc >= 95 ? r(4, 5) : sc >= 90 ? r(3, 4) : sc >= 85 ? r(2, 3) : sc >= 80 ? r(1, 2) : sc >= 65 ? 0 : sc >= 55 ? -r(1, 3) : sc >= 45 ? -r(3, 7) : -r(7, 15);
  if (rk <= 5) m = Math.min(m, sc >= 95 ? 2 : sc >= 90 ? 1 : 0); return m; };

/* 컴바인 진행: 결과를 p.cmb에 남기고 공개 빅보드를 재조정한다 */
function cmbRun(cls) {
  cls = cls || (G.phase === 'draft' && G.draft ? G.draft.cls : G.scout); if (!cls || !cls.length) return null;
  const y = cls[0].draftYear; if (G.cmb && G.cmb.y === y) return G.cmb;
  const inv = cls.slice(0, CMB_INV), ev = { skip: [], king: [], red: [], star: null, vrec: null, part: [] }, rk0 = new Map(cls.map((p, i) => [p, i + 1]));
  for (const p of inv) { const rk = rk0.get(p), pos = posP(p);
    if (rk <= 20 && hrand('cmbskip', y, p.id) < .1) { p.cmb = { y, skip: 1, rk0: rk, pos, med: 'na', body: null }; ev.skip.push(p.id); continue; }
    const part = p.overseas && hrand('cmbos', y, p.id) < .5;   // 해외: 신체·메디컬만
    if (typeof bioGrowPros === 'function') bioGrowPros(p, y);   /* 대학 시즌 중 키 성장(늦은 성장, bio.js) — 측정에 반영 */
    const c = { y, rk0: rk, pos, part: part ? 1 : 0, body: typeof bioMeasured === 'function' ? bioMeasured(p) : cmbBody(p), ath: part ? null : cmbAthletic(p), sk: part ? null : cmbSkills(p), scr: !part && rk > 20 ? cmbScrim(p) : null, med: cmbMedical(p), iv: cmbInterview(p) };
    c.sc = cmbScore(c); p.cmb = c; ev.part.push(p.id); if (c.med === 'major') ev.red.push(p.id); }
  // 서프라이즈: 빅보드 31~60위 참가자 1명(해시) — 무명 선수의 폭발(점수 92 이상으로 기록)
  const pool = inv.filter(p => p.cmb && !p.cmb.skip && !p.cmb.part && p.cmb.rk0 > 30 && p.cmb.med !== 'major'); if (pool.length) { const s = pool.slice().sort((a, b) => hrand('cmbsur', y, a.id) - hrand('cmbsur', y, b.id))[0]; s.cmb.sur = 1; s.cmb.sc = Math.max(s.cmb.sc, 92 + Math.round(hrand('cmbsur2', y, s.id) * 6)); ev.star = s.id; }
  const v = inv.filter(p => p.cmb && p.cmb.ath).sort((a, b) => b.cmb.ath.vert - a.cmb.ath.vert)[0]; if (v && hrand('cmbvrec', y) < .01) { v.cmb.vrec = 1; ev.vrec = v.id; }
  // 빅보드 재조정: 목표 순위로 다시 줄 세우고, 원래 빅보드 값들을 새 순서에 다시 나눠 준다
  const vals = cls.map(p => p.board).sort((a, b) => b - a), tgt = new Map();
  for (const p of cls) { const c = p.cmb, rk = rk0.get(p); let m = 0;
    if (c && !c.skip) { m = c.sur ? 10 + Math.floor(hrand('cmbsm', y, p.id) * 11) : cmbMove(c.sc, rk, hrand('cmbmv', y, p.id)); if (c.med === 'major') m -= 5 + Math.floor(hrand('cmbrf', y, p.id) * 6); c.mv = m; c.gr = CMB_GR(c.sc)[0]; if (c.gr === 5) ev.king.push(p.id); }
    tgt.set(p, rk - m + (m > 0 ? -.5 : m < 0 ? .5 : 0)); }
  cls.sort((a, b) => tgt.get(a) - tgt.get(b) || rk0.get(a) - rk0.get(b)); cls.forEach((p, i) => { p.board = vals[i]; if (p.cmb) p.cmb.rk1 = i + 1; });
  G.cmb = { y, d: dateStr(), ev }; cmbNews(cls); if (typeof eeWithdraw === 'function') eeWithdraw(cls); if (typeof bustWarn === 'function') bustWarn(cls); if (typeof stSetup === 'function') stSetup(cls); return G.cmb;
}
function cmbNews(cls) {
  const E = G.cmb.ev, F = id => cls.find(p => p.id === id), nm = id => (F(id) || {}).name;
  if (E.star) { const p = F(E.star); say(`📰 컴바인 스타: 빅보드 ${p.cmb.rk0}위 ${p.name}, 예상 밖의 퍼포먼스 — 빅보드 ${p.cmb.rk1}위로 급등`, 'news'); }
  if (E.vrec) say(`📰 컴바인 최고 수직점프 기록: ${nm(E.vrec)} (${F(E.vrec).cmb.ath.vert}cm)`, 'news');
  for (const p of cls.filter(x => x.cmb && x.cmb.body && x.cmb.rk0 <= 40 && Math.abs(x.cmb.body.list - x.cmb.body.ht - 2.76) >= 2.5).slice(0, 3)) { const B = p.cmb.body, d = B.list - B.ht;   /* 실측 반전 */
    say(`📰 컴바인 실측: ${p.name} — 등록 ${B.list}cm, 맨발 ${B.ht.toFixed(1)}cm(${d > 2.76 ? `보통보다 ${(d - 2.76).toFixed(1)}cm 더 작게` : `등록보다 ${d < 0 ? '오히려 크게' : '거의 그대로'}`} 측정) · 윙스팬 ${B.ws.toFixed(1)}cm · 스탠딩 리치 ${B.reach.toFixed(1)}cm${p.cmb.ath ? ` · 버티컬 ${p.cmb.ath.vert}cm` : ''}`, 'news'); }
  for (const p of cls.filter(x => x.cmb && x.cmb.body && (x.cmb.body.mut || x.cmb.body.brk) && x.cmb.rk0 <= 60).slice(0, 3)) { const B = p.cmb.body;   /* 체격 이상치(2026-12-19) */
    say(`📰 컴바인 측정: ${p.name}(${posP(p)}) — ${B.mut ? CMB_MUT_KO[B.mut] : CMB_BRK_KO[B.brk]} · 키 ${(B.ht + 1.5).toFixed(0)}cm · 윙스팬 ${B.ws.toFixed(1)}cm`, 'news'); }
  for (const id of E.red.slice(0, 3)) { const p = F(id); if (p.cmb.rk0 <= 40) say(`📰 메디컬 레드 플래그: ${p.name} — 정밀 검사에서 과거 부상 후유증 소견. 빅보드 ${p.cmb.rk0}위 → ${p.cmb.rk1}위`, 'news'); }
  if (G.user == null) return;
  const mv = cls.filter(p => p.cmb && p.cmb.mv).sort((a, b) => b.cmb.mv - a.cmb.mv), up = mv.filter(p => p.cmb.mv > 0).slice(0, 3), dn = mv.filter(p => p.cmb.mv < 0).slice(-3).reverse();
  addMsg({ from: '스카우트팀', title: `${seasonLabel()} 드래프트 컴바인 결과`, body: `${G.cmb.d} 시카고 컴바인 · 초청 ${CMB_INV}명 중 참가 ${E.part.length}명${E.skip.length ? `, 불참 선언 ${E.skip.length}명(${E.skip.map(nm).join(', ')})` : ''}.\n` +
    `빅보드 상승: ${up.map(p => `${p.name} ${p.cmb.rk0}→${p.cmb.rk1}위`).join(', ') || '없음'}\n빅보드 하락: ${dn.map(p => `${p.name} ${p.cmb.rk0}→${p.cmb.rk1}위`).join(', ') || '없음'}\n` +
    `메디컬 레드 플래그: ${E.red.map(id => `${nm(id)}(${F(id).cmb.rk1}위)`).join(', ') || '없음'}\n컴바인 킹: ${E.king.map(nm).join(', ') || '없음'}${E.star ? `\n컴바인 스타(서프라이즈): ${nm(E.star)}` : ''}\n\n` +
    `측정·드릴·메디컬은 30개 구단이 함께 보는 공개 정보이고, 인터뷰 등급은 우리 구단 면담 결과입니다. 운동능력 테스트는 경기력과 다를 수 있고, 메디컬 소견은 실제 위험을 다 잡아내지 못할 수 있습니다.` });
}
function cmbTick() { if (G && G.phase === 'po' && G.scout && (!G.cmb || G.cmb.y !== G.scout[0].draftYear) && (!G.po || G.po.mode !== 'day' || G.po.day >= CMB_DAY)) cmbRun(G.scout); }
function cmbEnsure() { if (G && G.phase === 'draft' && G.draft && G.draft.i === 0 && !G.draft.log.length) { const c = G.draft.cls; if (c && c.length && (!G.cmb || G.cmb.y !== c[0].draftYear)) cmbRun(c); } }

/* 우리 워크아웃의 의료진 검사: 컴바인 메디컬이 없는 선수만(다른 해시 — 우리 의료진 판단) */
function cmbOurMed(p) { const c = p.cmb; if (typeof stAvoid === 'function' && stAvoid(G.user, p)) return null; if (c && c.med !== 'na') return null; return cmbMedical(p, 'wk' + G.user); }
/* AI 지명 점수 보정: 공개 메디컬 소견 × 팀별 위험 회피 성향 */
function cmbAIPenalty(t, p) { const c = p.cmb; if (!c || c.y !== p.draftYear) return 0; if (typeof stAIPenalty === 'function') { const v = stAIPenalty(t, p); if (v != null) return v; } const av = .5 + hrand('medav', t); return c.med === 'major' ? -2 * av : c.med === 'minor' ? -.6 * av : 0; }
/* 정규시즌 부상 확률 배율: 숨은 부상 이력, 입단 뒤 3시즌 */
function medInjMul(p) { const m = p.medH; if (!m || p.draftYear == null || p.real) return 1; const k = G.year - p.draftYear; return k >= 1 && k <= 3 ? (m === 2 ? 1.4 : 1.15) : 1; }

// ── 화면 ──
const cmbMedTag = p => p.cmb && p.cmb.y === p.draftYear ? (cmbMedSeen(p) === 'hid' ? ' <span class="warn small" title="선수 측이 우리에게 메디컬 자료를 주지 않음">🔒</span>' : p.cmb.med === 'major' ? ' <span class="bad small" title="컴바인 메디컬 레드 플래그">🚩</span>' : p.cmb.med === 'minor' ? ' <span class="warn small" title="컴바인 메디컬 경미한 이슈">⚕</span>' : '') : '';
