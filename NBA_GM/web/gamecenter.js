'use strict';
/* 경기센터 (통합개발프롬프트 A.3 게임형 경기센터, A.1 기록 정합, 룰_경기엔진 §41 쿼터 흐름·박스스코어 형식, 룰_AI시스템UI 박스스코어·경기 시뮬 출력, 내러티브_경기플레이오프 CMT-CLUTCH-01).
   - 원칙: 별도의 가짜 결과·하이라이트를 만들지 않는다. 2026-12-12부터 경기는 포제션 엔진(engine.js pxGame, 룰_경기엔진 [ENG-PX])이 치르고,
     박스·쿼터 점수·연장은 엔진이 센 그대로 쓴다(gcFlow는 x.q를 돌려준다). 아래 분해 함수(gcLines·gcShoot·gcMins와 gcFlow의 분해 경로)는
     엔진 박스가 없는 옛 경로(boxFor 예전 분배 — 테스트·경계 fixture)와 옛 기록에만 쓰인다.
   - 박스스코어: 출전 시간은 정수로 팀 합 240분(연장 1회 +25분)에 맞춘다. 득점 = 2×2점 성공 + 3×3점 성공 + 자유투 성공을 선수마다 정확히 맞춘다.
     2점·3점·자유투 비중과 성공률은 선수 유형(공개 아키타입)과 슛 효율(TS)로, 스틸·블록·턴오버는 팀 합(리그 평균 근처)을 출전 시간·유형 가중으로 나눈다.
     리그 평균 목표: Basketball-Reference NBA League Averages – Per Game, 2025-26 정규시즌(2026-12-10 열람) 팀당 FGA 89.1·3PA 37.0·FTA 23.5·FG% .471·3P% .360·FT% .783·STL 8.4·BLK 4.8·TOV 14.5.
   - 연장: 엔진에서 정규 시간 동점이 나온 경기(기존 동점 처리)를 연장 1회로 기록한다. 연장 점수는 최종 점수 차를 유지하도록 나눈다.
   - 쿼터 점수: 최종(정규) 점수를 쿼터로 나눈 것(해시). 클러치 판정으로 승패가 뒤집힌 접전은 3쿼터까지 진 쪽이 앞서 있던 흐름으로 맞춘다(엔진 판정과 일치).
     3쿼터 비중은 감독의 경기 중 조정 능력(숨김)을 소폭 따른다(§41 하프타임 조정). 화면에는 '쿼터 단위 분해'라고 밝힌다.
   - 경기 후: 감독 코멘트·팬 반응·다음 경기 준비는 이 경기 기록(점수·쿼터·박스·전술·접전)에서만 문장을 만든다. 지표(팬/구단주 수치)는 바꾸지 않는다.
   - 주 난수 미사용(hrand) — 경기 한 판의 주 난수 호출 수 불변. tactics.js 다음에 로드. */

const GC_LG = { pf: 19.9, fga: 89.1, tpa: 37.0, fta: 23.5, fg: .471, tp: .360, ft: .783, stl: 8.4, blk: 4.8, tov: 14.5, src: 'Basketball-Reference NBA League Averages – Per Game, 2025-26 정규시즌 (2026-12-10 열람)' };
/* 플레이오프 목표: Basketball-Reference 2026 NBA Playoffs 팀 경기당 리그 평균(2026-12-10 열람) — 득점 수준은 engine.js PO_PTS_K */
const GC_PO = { pf: 22.0, pts: 107.9, fga: 85.1, tpa: 34.4, fta: 24.8, fg: .452, tp: .348, ft: .768, stl: 8.0, blk: 5.1, tov: 14.4, ast: 23.3, reb: 42.5, src: 'Basketball-Reference 2026 NBA Playoffs Summary 팀 경기당 리그 평균 (2026-12-10 열람)' };
function gcMins(m, T, cap) {   /* 정수 분, 합 = T(240 + 25×연장), 1인 상한 cap */
  const fl = m.map(x => Math.min(cap, Math.floor(x))); let rem = T - fl.reduce((a, b) => a + b, 0);
  const ord = m.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).map(z => z[1]);
  const fill = ok => { for (let ex = 0; rem > 0 && ex < 8;) { let moved = false; for (const i of ord) { if (rem <= 0) break; if (ok(i) && fl[i] < cap + ex) { fl[i]++; rem--; moved = true; } } if (!moved) ex++; } };
  fill(i => m[i] > 0); fill(() => true);   /* 계획된 로테이션 선수가 상한 아래에서 먼저 받고, 상한을 풀기 전에도 계획에 없던 벤치는 그다음(이전엔 전원에게 한 분씩 퍼져 감독 로테이션 인원을 넘겼다) */
  for (const i of ord) { if (rem >= 0) break; if (fl[i] > 0) { fl[i]--; rem++; } }
  return fl;
}
function gcDraw(total, w, key) {   /* 확률 비례 추첨(해시): 팀 합이 작은 기록(스틸·블록·턴오버)에서 최대 나머지 반올림이 상위 선수에게 몰아 주던 치우침을 없앤다 — 기대값 = 합 × 가중 비중 */
  const s = w.reduce((a, b) => a + Math.max(0, b), 0), out = w.map(() => 0); if (!s) return out;
  for (let k = 0; k < total; k++) { let u = hrand(key, 'd', k) * s; for (let i = 0; i < w.length; i++) { u -= Math.max(0, w[i]); if (u <= 0 || i === w.length - 1) { out[i]++; break; } } }
  return out;
}
function gcAlloc(total, w, key) {   /* 결정적 분배(해시 가중, 최대 나머지) */
  const v = w.map((x, i) => Math.max(1e-6, x * (.6 + .8 * hrand(key, i)))), s = v.reduce((a, b) => a + b, 0), raw = v.map(x => total * x / s), fl = raw.map(Math.floor);
  let rem = total - fl.reduce((a, b) => a + b, 0); raw.map((x, i) => [x - fl[i], i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, rem)).forEach(([, i]) => fl[i]++); return fl;
}
const gcK = S => S.poOn ? 'p' + (S.pgn || 0) : S.day;   // 경기 해시 키: 정규시즌은 경기일, 플레이오프는 플레이오프 경기 번호
const GC_TS = .575;   // 실제 로스터 TS 분포 중심(설계 추정)
function gcShoot(p, pts, min, key, po) {   /* 득점을 2점·3점·자유투로 정확히 분해 + 시도 수 */
  const r = k => hrand(key, p.id, k), a = p.arch, ts = (p.ts || GC_TS) - (typeof rkTs === 'function' ? rkTs(p) : 0), sh = TS.sh.has(a), big = BIGS.has(a), gd = GUARDS.has(a), RB = typeof rtBox === 'function' ? rtBox(p) : null;
  let p2, p3, pf, s3, sF;
  if (RB) {   /* 실제 기록 성향(ratings.js): 3점 시도 비중·자유투 비율·3점%·자유투%. 야투당 득점 E = 2·TS·(1 + 0.44·FTr)에서 2점%를 풀어 선수 TS를 맞춘다 */
    const t3 = RB.t3 * (po ? .95 : 1), ftr = RB.ftr * (po ? 1.08 : 1), q3 = RB.p3 - (po ? .012 : 0), qf = clamp(RB.pft + (r('fp') - .5) * .04, .4, .95), E = 2 * ts * (po ? .955 : 1) * (1 + .44 * ftr);   /* 플레이오프 TS: 실제 리그 PO/정규 = 0.562/0.581 (boxaudit 기준값) */
    p3 = q3; pf = qf; p2 = clamp((E - 3 * q3 * t3 - qf * ftr) / (2 * Math.max(.05, 1 - t3)), .38, .75); s3 = 3 * q3 * t3 / E; sF = qf * ftr / E;
  } else {
    p2 = clamp((po ? .482 : .508) + (ts - GC_TS) * 1.1 + (big ? .06 : gd ? -.03 : 0), .4, .72); p3 = clamp((po ? .34 : .36) + (ts - GC_TS) * .5 + (sh ? .015 : 0), .25, .46); pf = clamp((po ? .79 : .815) + (big ? -.07 : gd ? .04 : 0) + (ts - GC_TS) * .5 + (r('fp') - .5) * .08, .5, .93);
    s3 = (sh ? .68 : big ? .16 : gd ? .56 : .48) * (po ? .92 : 1); sF = big || TS.post.has(a) || TS.ath.has(a) ? .22 : sh ? .12 : .175;
  }
  let ftm = Math.min(pts, Math.round(pts * sF * (RB ? 1 : po ? 1.13 : 1.05) * (.55 + .9 * r('f')))), R = pts - ftm, tpm = Math.min(Math.floor(R / 3), Math.round((RB ? pts : R) * s3 * (.55 + .9 * r('t')) / 3));
  let r2 = R - 3 * tpm; const u3 = RB ? r('par3') < s3 / 3 / Math.max(1e-6, s3 / 3 + sF) : false;
  if (r2 % 2 && u3 && (r2 >= 3 || tpm > 0)) { if (r2 >= 3) { tpm++; r2 -= 3; } else { tpm--; r2 += 3; } }   /* 기록 성향 경로: 홀수는 3점 성공·자유투 성공 기대 개수 비율대로 3점(±1) 또는 자유투(±1)로 맞춘다 */
  if (r2 % 2) { if (RB && r2 > 0 && (ftm === 0 || r('par') < .5)) { ftm++; r2--; } else if (ftm > 0) { ftm--; r2++; } else if (tpm > 0) { tpm--; r2 += 3; } else { ftm++; r2--; } }   /* 홀수 맞추기: 기록 성향 경로는 자유투를 반반 확률로 ±1(한쪽으로만 빼면 자유투가 체계적으로 줄어든다) */
  const fgm2 = r2 / 2, miss = (m, pc, k) => Math.max(0, Math.round(m * (1 - pc) / pc + (r(k) - .5) * 1.6));
  let tpa = tpm + miss(tpm, p3, 'm3'), fga2 = fgm2 + miss(fgm2, p2, 'm2'); const fta = ftm + miss(ftm, pf, 'mf');
  if (min >= 6) { const extra3 = Math.floor(r('x3') * (RB ? 8 * RB.t3 * min / 36 : (sh ? 4 : gd ? 3 : big ? 1 : 2) * min / 30)), extra2 = pts === 0 ? 1 + Math.floor(r('x2') * 2) : 0; tpa += tpm === 0 ? extra3 : 0; fga2 += extra2; }
  return { fgm: fgm2 + tpm, fga: fga2 + tpa, tpm, tpa, ftm, fta };
}
function gcLines(S, t, act, mins, Pp) {   /* boxFor에서: 슈팅·스틸·블록·턴오버 */
  const key = [hsalt(), 'gcb', G.year, gcK(S), t].join('|'), sh = act.map((p, i) => gcShoot(p, Pp[i], mins[i], key, S.poOn)), LG = S.poOn ? GC_PO : GC_LG, r = k => hrand(key, k);
  const n = (m, sp) => Math.max(0, Math.round(m + (r(sp) - .5) * 2 * Math.sqrt(m) * 1.2));
  /* 실제 기록 비율이 있으면(ratings.js): 스틸 ∝ 출전 × STL%, 블록 ∝ 출전 × BLK%, 턴오버 ∝ TOV%/(100−TOV%) × (야투 시도 + 0.44 × 자유투 시도), 파울 ∝ 출전 × 100포제션당 파울 */
  const RB = act.map(p => typeof rtBox === 'function' ? rtBox(p) : null);
  const stl = (RB.some(x => x) ? gcDraw : gcAlloc)(n(LG.stl, 's'), act.map((p, i) => mins[i] * (RB[i] ? RB[i].stl : (GUARDS.has(p.arch) ? 1.3 : 1) * (TS.dw.has(p.arch) ? 1.4 : 1))), key + '|st');
  const blk = (RB.some(x => x) ? gcDraw : gcAlloc)(n(LG.blk, 'b'), act.map((p, i) => mins[i] * (RB[i] ? RB[i].blk : BIGS.has(p.arch) ? 3 : TS.rim.has(p.arch) ? 2.5 : GUARDS.has(p.arch) ? .3 : 1)), key + '|bk');
  const tov = (RB.some(x => x) ? gcDraw : gcAlloc)(n(LG.tov, 'v'), act.map((p, i) => RB[i] ? RB[i].tov / Math.max(50, 100 - RB[i].tov) * (sh[i].fga + .44 * sh[i].fta + mins[i] / 48 * 2) : mins[i] * (p.usg || .18) * (GUARDS.has(p.arch) ? 1.3 : 1)), key + '|tv');
  const FO = (S._fo || {})[t], HU = S.poOn && S.poHurt || {}, base = n(LG.pf || 19.9, 'pf'), fi = act.findIndex(p => p.id === FO);   /* 개인 파울: 팀 합 = 리그 평균 근처, 6개면 퇴장(룰) — 퇴장 선수 외에는 5개까지 */
  const pw = act.map((p, i) => i === fi ? 0 : mins[i] * (RB[i] ? RB[i].pf : BIGS.has(p.arch) ? 1.35 : GUARDS.has(p.arch) ? .85 : 1)), pf = gcAlloc(Math.max(0, base - (fi >= 0 ? 6 : 0)), pw, key + '|pf').map(v => Math.min(5, v)); if (fi >= 0) pf[fi] = 6;
  act.forEach((p, i) => { if (mins[i] === 0) pf[i] = 0; });
  return act.map((p, i) => Object.assign(sh[i], { stl: stl[i], blk: blk[i], tov: tov[i], pf: pf[i], fo: i === fi && mins[i] > 0, hurt: !!HU[p.id] }));
}
/* 6반칙 퇴장(룰_경기엔진 '파울 아웃 6개'): 경기 전 해시로 판정해 결과(전력)와 박스가 같은 사건을 쓴다. 팀당 경기 1명까지.
   선수별 확률(설계 추정 — 팀 경기당 약 0.1명 목표, 실제 리그 퇴장 빈도 미확인): 빅맨 2.1%·가드 0.6%·그 외 1.1% × 출전 비중(정규 분 ÷ 32), 플레이오프 ×1.1(파울 22.0 vs 19.9, B-Ref). 핵심 선수(팀 OVR 상위 3) 퇴장 −6점(룰 '승률 −20%' 근사), 그 외 −1.5점. */
function gcFoulOut(S, h, a) {
  const key = [hsalt(), 'gfo', G.year, gcK(S), h, a].join('|'); let m = 0; const ids = {};
  for (const [t, sg] of [[h, 1], [a, -1]]) {
    const M = S.poOn && typeof poGMPG === 'function' ? poGMPG(t) : P.GMPG, R = promoteTargets(activeOf(S, t).sort((x, y) => y.est - x.est), t, M).slice(0, 10), top = R.slice().sort((x, y) => y.ovr - x.ovr).slice(0, 3);   // 박스와 같은 출전 순서
    for (let i = 0; i < R.length; i++) { const p = R[i], mm = M[i] || 0; if (!mm) continue; const pr = (BIGS.has(p.arch) ? .021 : GUARDS.has(p.arch) ? .006 : .011) * mm / 32 * (S.poOn ? 1.1 : 1);
      if (hrand(key, t, p.id) < pr) { ids[t] = p.id; m -= sg * (top.includes(p) ? 6 : 1.5); break; } }
  }
  return Object.keys(ids).length ? { m, ids } : null;
}
function gcFlow(S, h, a, ph, pa, x) {   /* 쿼터 점수(정규 4쿼터 + 연장) — 포제션 엔진 경기는 엔진이 센 쿼터 점수(x.q) 그대로, 없으면(옛 기록) 최종 점수를 분해 */
  if (x && x.q) return { h: x.q.h.slice(), a: x.q.a.slice(), ot: x.q.ot, ...(x.q.ot ? { oh: x.q.oh.slice(), oa: x.q.oa.slice(), oth: x.q.oth, ota: x.q.ota } : {}) };
  const key = [hsalt(), 'gcq', G.year, gcK(S), h, a].join('|'), out = { h: [], a: [], ot: x.ot || 0 };
  let rh = ph, ra = pa; if (x.ot) {   /* 연장 n회: 마지막 연장 전까지는 매번 동점(같은 점수), 마지막 연장에서 승부 */
    const n = x.ot, Lp = Array.from({ length: n }, (_, i) => (i < n - 1 ? 5 : 6) + Math.floor(hrand(key, 'oty', i) * (i < n - 1 ? 6 : 8))), y = Lp.reduce((s, v) => s + v, 0), lo = Math.min(ph, pa) - y, d = Math.abs(ph - pa);
    rh = ra = lo; out.oth = ph - lo; out.ota = pa - lo; const W = Lp.map((v, i) => i < n - 1 ? v : v + d); out.oh = ph > pa ? W : Lp; out.oa = ph > pa ? Lp : W; }
  const split = (tot, t, s) => { const adj = coachSk(stfOf(t, 'hc')).adj - .5, w = [0, 1, 2, 3].map(q => .25 + (hrand(key, s, q) - .5) * .07 + (q === 2 ? adj * .03 : 0)), sw = w.reduce((p, c) => p + c, 0); const v = w.map(z => Math.round(tot * z / sw)); v[3] += tot - v.reduce((p, c) => p + c, 0); return v; };
  out.h = split(rh, h, 'h'); out.a = split(ra, a, 'a');
  if (!x.ot && x.flip) {   /* 클러치 판정으로 뒤집힌 경기: 3쿼터까지는 진 쪽이 앞서 있었다 */
    const W = ph > pa ? out.h : out.a, L = W === out.h ? out.a : out.h, lead3 = W[0] + W[1] + W[2] - (L[0] + L[1] + L[2]);
    if (lead3 >= 0) { let mv = lead3 + 1 + Math.floor(hrand(key, 'fl') * 4); for (let q = 0; q < 3 && mv > 0; q++) { const c = Math.min(mv, Math.max(0, W[q] - 14)); W[q] -= c; W[3] += c; mv -= c; } }
  }
  return out;
}
const gcSum = L => L.reduce((a, z) => ({ min: a.min + z.min, pts: a.pts + z.pts, reb: a.reb + z.reb, ast: a.ast + z.ast, stl: a.stl + (z.stl || 0), blk: a.blk + (z.blk || 0), tov: a.tov + (z.tov || 0), fgm: a.fgm + (z.fgm || 0), fga: a.fga + (z.fga || 0), tpm: a.tpm + (z.tpm || 0), tpa: a.tpa + (z.tpa || 0), ftm: a.ftm + (z.ftm || 0), fta: a.fta + (z.fta || 0), pf: a.pf + (z.pf || 0) }), { pf: 0, min: 0, pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, tpm: 0, tpa: 0, ftm: 0, fta: 0 });
const gcJo = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1) - 0xAC00; if (c < 0 || c > 11171) return `${w}${a}(${b})`; const f = c % 28; return w + (b === '로' ? (f && f !== 8 ? a : b) : f ? a : b); };   // 한글 받침 조사(을/를·이/가·으로/로)
const gcRo = n => [0, 3, 6].includes(n % 10) ? '으로' : '로';   // 숫자 뒤 조사(영·삼·육 받침 → 으로)
const gcPct = (m, a) => a ? (m / a * 100).toFixed(1) + '%' : '—';

// ── 플레이오프 (playoffsAll에서 호출) ──
function poGameBox(S, o, agg) {   /* 플레이오프 한 경기 박스: 주 난수 상태를 경기별 해시 시드로 잠시 바꿨다가 되돌린다 → 시리즈 결과·이후 난수열 불변 */
  const s0 = RNG.s; let bh, ba; RNG.s = (hrand(hsalt(), 'pobox', G.year, S.pgn, o.h, o.a) * 4294967296) | 0;
  S._fo = o.x.fo; try { bh = boxFor(S, o.h, o.ph, o.x.ot || 0, o.bx && o.bx[0]); ba = boxFor(S, o.a, o.pa, o.x.ot || 0, o.bx && o.bx[1]); } finally { RNG.s = s0; delete S._fo; }
  for (const [t, L] of [[o.h, bh], [o.a, ba]]) for (const z of L) { const e = agg[z.id] = agg[z.id] || { id: z.id, n: z.n, t, g: 0, min: 0, pts: 0, reb: 0, ast: 0 }; e.g++; e.min += z.min; e.pts += z.pts; e.reb += z.reb; e.ast += z.ast; }
  const u = G.user; if (u == null || (o.h !== u && o.a !== u)) return { bh, ba };
  G.poLog.push({ wp: o.x.wp || null, ev: o.x.ev || null, xp: o.x.xp || null, lu: o.x.lu || null, ad: o.x.ad || null, po: 1, sid: o.sid, rd: o.rd, gi: o.gi, day: -1, h: o.h, a: o.a, ph: o.ph, pa: o.pa, bh, ba, ot: o.x.ot || 0, cl: o.x.close ? { close: true, flip: o.x.flip, clo: o.x.clo } : null, th: o.x.th, ta: o.x.ta, q: gcFlow(S, o.h, o.a, o.ph, o.pa, o.x), tm: typeof tmRec === 'function' ? tmRec(o.h, o.a) : null, adj: o.adj, sa: o.A, st: o.st, lock: S.poLock && Object.keys(S.poLock).length ? Object.assign({}, S.poLock) : null, sw: Object.entries(S.poSw || {}).filter(([, v]) => v.gi <= o.gi).map(([t, v]) => [+t, v.from, v.to]), g7: o.gi === 7, fo: o.x.fo || null, hurt: S.poHurt ? Object.keys(S.poHurt).map(Number) : null });
  return { bh, ba };
}
function poLeaders(agg, a, b) {   /* 시리즈 주요 선수(팀별 평균 득점 상위 3) */
  const L = Object.values(agg), top = t => L.filter(e => e.t === t).sort((p, q) => q.pts / q.g - p.pts / p.g).slice(0, 3);
  return { [a]: top(a), [b]: top(b) };
}
function poFinalsMVP(P, f) {   /* 파이널 MVP: 우승팀 선수 중 파이널 평균(득점 + 0.45×리바 + 0.6×어시, 공개 박스 기록) 1위. 상대 팀 포함 2위가 5% 안이면 '논란'(내러티브 PO-04, 문장만) */
  const agg = f.agg; if (!agg) return; const sc = e => (e.pts + .45 * e.reb + .6 * e.ast) / e.g, n = f.x + f.y, L = Object.values(agg).filter(e => e.g >= Math.min(3, n));
  const W = L.filter(e => e.t === f.w).sort((a, b) => sc(b) - sc(a)); if (!W.length) return; const m = W[0], ru = L.filter(e => e.id !== m.id).sort((a, b) => sc(b) - sc(a))[0], cut = e => ({ id: e.id, n: e.n, t: e.t, g: e.g, pts: e.pts, reb: e.reb, ast: e.ast });
  P.fmvp = Object.assign(cut(m), { alt: ru && sc(ru) >= sc(m) * .95 ? cut(ru) : null });
  const p = findPlayer(m.id); if (p && typeof honOf === 'function') { const h = honOf(p); h.fmvp = (h.fmvp || 0) + 1; h.y.push({ y: G.year, k: 'fmvp' }); }
}
const poShownOK = rd => !G.po || G.po.mode === 'day' || G.phase !== 'po' || rd < G.poShown;   // 경기별 진행은 치른 것이 곧 공개. 이전 세이브(라운드 일괄)는 공개된 라운드만
function poSeries(i) { const s = G.po && G.po.series[i]; return s && poShownOK(s.round) ? s : null; }
function poSeed(t) { const P = G.po; if (!P) return null; const c = P.seeds.E.includes(t) ? 'E' : P.seeds.W.includes(t) ? 'W' : null; return c ? P.seeds[c].indexOf(t) + 1 : null; }
function poMy(g, u) { const me = g.sa === u ? 0 : 1; return [g.st[me], g.st[1 - me]]; }   // 이 경기 후 우리 기준 시리즈 승패
function poTags(s) {   /* 시리즈 서사(기록만): 스윕·7차전·열세 뒤집기·하위 시드 이변·접전/연장 */
  if (s.live) { const T = [], ot = s.games.filter(z => z[3]).length; if (s.wa === 3 && s.wb === 3) T.push('7차전 예정'); else if (s.wa === 3 || s.wb === 3) T.push('탈락 위기 시리즈'); if (ot) T.push(`연장 ${ot}경기`); return T; }
  const T = []; let ww = 0, lw = 0, worst = 0, at = null;
  for (const [h, ph, pa] of s.games) { if ((ph > pa) === (h === s.w)) ww++; else lw++; if (ww - lw < worst) { worst = ww - lw; at = `${ww}-${lw}`; } }
  if (s.y === 0) T.push('스윕'); if (s.x + s.y === 7) T.push('7차전'); if (worst <= -2) T.push(`${at} 열세 뒤집기`);
  const sw = poSeed(s.w), sl = poSeed(s.l); if (s.round < 3 && sw && sl && sw >= 5 && sl <= 2) T.push('하위 시드 이변');
  const ot = s.games.filter(z => z[3]).length, cl = s.games.filter(z => z[4]).length; if (ot) T.push(`연장 ${ot}경기`); if (cl >= 3) T.push(`3점 차 이내 접전 ${cl}경기`);
  return T;
}

// ── 경기 후: 기록에서만 문장 만들기 ──
function gcFacts(g, u) {
  const home = g.h === u, opp = home ? g.a : g.h, my = home ? g.bh : g.ba, th = home ? g.ba : g.bh, mf = home ? g.ph : g.pa, of = home ? g.pa : g.ph, win = mf > of;
  const q = g.q ? { me: home ? g.q.h : g.q.a, op: home ? g.q.a : g.q.h } : null, diffs = q ? q.me.map((v, i) => v - q.op[i]) : [], swing = q ? diffs.reduce((b, d, i) => Math.abs(d) > Math.abs(diffs[b]) ? i : b, 0) : null;
  const top = L => L.slice().sort((a, b) => b.pts - a.pts)[0], ms = gcSum(my), os = gcSum(th);
  const dd = my.filter(z => [z.pts, z.reb, z.ast].filter(v => v >= 10).length >= 2);
  return { home, opp, my, th, mf, of, win, q, diffs, swing, ms, os, top: top(my), otop: top(th), dd, margin: Math.abs(mf - of), myTac: home ? g.th : g.ta, opTac: home ? g.ta : g.th };
}
function gcPost(g) {   /* 감독 경기 후 코멘트 */
  const u = G.user, F = gcFacts(g, u), x = stfOf(u, 'hc'), L = [], QN = ['1쿼터', '2쿼터', '3쿼터', '4쿼터'];
  if (g.po && g.st) { const [m, o] = poMy(g, u); L.push(m === 4 ? '시리즈를 끝냈습니다. 다음 라운드 준비에 들어갑니다.' : o === 4 ? '시즌이 여기서 끝났습니다. 선수들은 할 만큼 했습니다.' : o === 3 ? `시리즈 ${m}-${o}, 이제 한 경기도 질 수 없습니다.` : m === 3 ? `시리즈 ${m}-${o}, 한 경기 남았습니다.` : `시리즈 ${m}-${o}${m > o ? ' 리드' : m < o ? ' 열세' : ' 동률'}입니다.`); if (g.adj && g.adj[g.h === u ? 0 : 1]) L.push('지난 경기 뒤 준비한 조정이 이번 경기에 들어갔습니다.'); }
  if (g.po && g.lock) { const ol = g.lock[F.opp], ml = g.lock[u]; const z = ol != null ? F.th.find(e => e.id === ol) : null; if (z) { const p = findPlayer(z.id), avg = p && p.ss && p.ss.g ? p.ss.pts / p.ss.g : null; if (avg != null) L.push(z.pts <= avg * .85 ? `${z.n}을(를) ${z.pts}점에 묶었습니다 — 집중 수비가 먹혔습니다.` : z.pts >= avg * 1.15 ? `${z.n}에게 ${z.pts}점을 내줬습니다. 집중 수비로도 막지 못했습니다.` : `${z.n} 집중 수비 — ${z.pts}점, 평소 수준이었습니다.`); }
    const y = ml != null ? F.my.find(e => e.id === ml) : null; if (y) L.push(`상대가 ${y.n}에게 수비를 몰았습니다${F.win ? ' — 다른 선수들이 빈자리를 메웠습니다' : ''}.`); }
  if (g.po && g.sw) { const mine = g.sw.find(z => z[0] === u), prev = (G.poLog || []).find(z => z.sid === g.sid && z.gi === g.gi - 1), first = mine && !(prev && prev.sw && prev.sw.some(z => z[0] === u)); if (first) L.push(`2패 뒤라 공격을 ${TAC_OFF[mine[1]]}에서 ${gcJo(TAC_OFF[mine[2]], '으로', '로')} 바꿨습니다.`); }
  if (g.ot) L.push(F.win ? '연장까지 가서 버텨 냈습니다. 선수들 체력이 걱정되지만 이긴 경기입니다.' : '연장까지 끌고 갔는데 마무리를 못 했습니다.');
  else if (g.cl && g.cl.close) L.push(F.win ? (g.cl.flip ? '3쿼터까지 끌려가다 막판에 뒤집었습니다.' : '끝까지 접전이었는데 마지막 몇 분을 잘 넘겼습니다.') : (g.cl.flip ? '앞서다가 막판에 내줬습니다. 마지막 몇 분 운영은 제 책임입니다.' : '막판 승부에서 한 끗이 모자랐습니다.'));
  else if (F.margin >= 20) L.push(F.win ? '처음부터 끝까지 우리 경기였습니다.' : '변명의 여지가 없는 경기였습니다. 영상 다시 보겠습니다.');
  else L.push(F.win ? '준비한 대로 풀린 경기였습니다.' : '이길 수 있는 경기를 놓쳤습니다.');
  if (F.q && Math.abs(F.diffs[F.swing]) >= 6) L.push(`${QN[F.swing]}가 승부처였습니다 — 그 쿼터 ${F.q.me[F.swing]}-${F.q.op[F.swing]}${gcRo(F.q.op[F.swing])} ${F.diffs[F.swing] > 0 ? '벌렸습니다' : '밀렸습니다'}.`);
  if (F.top) L.push(`${F.top.n} — ${[`${F.top.pts}점`, F.top.reb >= 8 && `${F.top.reb}리바운드`, F.top.ast >= 7 && `${F.top.ast}어시스트`, F.top.tpm >= 4 && `3점 ${F.top.tpm}개`].filter(Boolean).join(', ')}. ${F.win ? '팀을 이끌었습니다' : '혼자서는 역부족이었습니다'}.`);
  const m3 = F.ms.tpa ? F.ms.tpm / F.ms.tpa : 0, o3 = F.os.tpa ? F.os.tpm / F.os.tpa : 0;
  if (x && x.arch === '데이터 분석가') L.push(`3점 ${F.ms.tpm}/${F.ms.tpa}, 상대는 ${F.os.tpm}/${F.os.tpa}. 숫자가 결과를 말해 줍니다.`);
  else if (x && x.arch === '수비 설계자') L.push(`상대 야투 ${gcPct(F.os.fgm, F.os.fga)}${F.os.fgm / Math.max(1, F.os.fga) < .45 ? ' — 수비는 계획대로 됐습니다' : ' — 수비에서 너무 쉽게 내줬습니다'}.`);
  else if (Math.abs(m3 - o3) >= .1) L.push(m3 > o3 ? '외곽이 잘 들어간 날이었습니다.' : '외곽 수비와 슛 감각 둘 다 아쉬웠습니다.');
  if (F.ms.tov - F.os.tov >= 5) L.push(`턴오버 ${F.ms.tov}개 — 공을 너무 쉽게 줬습니다.`);
  if (F.myTac && F.opTac) { const m1 = TAC_MU[F.myTac.off][F.opTac.def]; if (m1 > .05) L.push(`상대 ${gcJo(TAC_DEF[F.opTac.def], '을', '를')} 우리 ${gcJo(TAC_OFF[F.myTac.off], '으로', '로')} 공략한 게 통했습니다.`); else if (m1 < -.05 && !F.win) L.push(`상대 ${TAC_DEF[F.opTac.def]}에 우리 ${gcJo(TAC_OFF[F.myTac.off], '이', '가')} 막혔습니다. 다음엔 다른 답을 준비하겠습니다.`); }
  { const mf = (g.h === u ? g.bh : g.ba).find(z => z.fo), of = (g.h === u ? g.ba : g.bh).find(z => z.fo), won = (g.h === u ? g.ph > g.pa : g.pa > g.ph);
    if (mf) L.push(won ? `${gcJo(mf.n, '이', '가')} 파울 트러블로 빠졌는데도 버텼습니다. 벤치가 잘해 줬습니다.` : `${mf.n}의 6반칙 퇴장이 컸습니다. 파울 관리는 제 책임입니다.`); else if (of && won) L.push(`상대 ${gcJo(of.n, '을', '를')} 파울로 몰아낸 게 흐름을 바꿨습니다.`);
    if (g.ot >= 2) L.push(`${g.ot}차 연장까지 갔습니다. 주전들 다리가 무거울 겁니다 — 다음 경기 전 회복이 관건입니다.`);
    const mh = (g.h === u ? g.bh : g.ba).find(z => z.hurt); if (mh) L.push(`${gcJo(mh.n, '이', '가')} 경기 중 다쳤습니다. 트레이너 보고를 기다리고 있습니다.`); }
  { const tl = typeof tmPostLine === 'function' ? tmPostLine(g) : null; if (tl) L.push(tl); }   // 작전타임 뒤 다음 쿼터 점수로 확인되는 것만(timeout.js)
  return L;
}
function gcFan(g) {   /* 팬 반응(문장만, 지표 변화 없음) */
  const F = gcFacts(g, G.user), sk = G.S && !g.po ? G.S.streak[G.user] : 0;
  if (g.po && g.st) { const [m, o] = poMy(g, G.user); if (m === 4) return '시리즈 승리 — 도시 전체가 들썩입니다.'; if (o === 4) return '탈락 — 팬들은 박수로 시즌을 마무리했습니다.'; }
  if (sk >= 5) return `${sk}연승 — 홈 팬 분위기가 뜨겁습니다.`; if (sk <= -5) return `${-sk}연패 — 팬 게시판에 불만이 쌓이고 있습니다.`;
  if (g.ot || (g.cl && g.cl.close)) return F.win ? '접전 승리에 팬들이 열광했습니다.' : '아쉬운 패배에 탄식이 나왔습니다.';
  return F.margin >= 20 ? (F.win ? '대승에 팬들이 일찌감치 축제 분위기였습니다.' : '대패에 관중석이 일찍 비었습니다.') : F.win ? '무난한 승리.' : '평범한 패배 — 큰 반응은 없었습니다.';
}
function gcHighlights(g) {   /* 박스에서 뽑은 기록 하이라이트(실제 기록만) */
  const out = [], all = [[g.h, g.bh], [g.a, g.ba]];
  for (const [t, L] of all) for (const z of L) {
    if (z.fo) out.push(`${z.n}(${ABBR[t]}) 6반칙 퇴장 — ${z.min}분 출전`);
    if (z.hurt) out.push(`${z.n}(${ABBR[t]}) 경기 중 부상으로 ${z.min}분 만에 빠짐`);
    if (z.pts >= 30) out.push(`${z.n}(${ABBR[t]}) ${z.pts}점 — 야투 ${z.fgm}/${z.fga}${z.tpm ? `, 3점 ${z.tpm}/${z.tpa}` : ''}`);
    else if ([z.pts, z.reb, z.ast].filter(v => v >= 10).length >= 3) out.push(`${z.n}(${ABBR[t]}) 트리플더블 ${z.pts}-${z.reb}-${z.ast}`);
    else if (z.tpm >= 6) out.push(`${z.n}(${ABBR[t]}) 3점 ${z.tpm}개`);
    else if (z.reb >= 15) out.push(`${z.n}(${ABBR[t]}) ${z.reb}리바운드`);
    else if ((z.blk || 0) >= 5) out.push(`${z.n}(${ABBR[t]}) 블록 ${z.blk}개`);
    else if (t === G.user && [z.pts, z.reb, z.ast].filter(v => v >= 10).length >= 2) out.push(`${z.n}(${ABBR[t]}) 더블더블 ${z.pts}점 ${z.reb}리바운드 ${z.ast}어시스트`);
  }
  if (g.ot) out.push('정규 시간 동점 → 연장전'); if (g.cl && g.cl.close && g.cl.clo) out.push(`3점 차 이내 접전 — 이긴 쪽 클로저형 ${g.cl.clo}`);
  return out.slice(0, 6);
}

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
