'use strict';
/* 시즌 수상 — 실제 NBA 기자 투표 방식(2026-12-19). cba.js·coach.js 다음에 로드. 주 난수 미사용(투표 난수는 시즌·상마다 해시 시드 → pxRng).
   ─ 투표인단: 기자·방송인 100명(실제 NBA 2017-18~ 100명 패널). 배점은 실제와 같다
     MVP 1~5위 10·7·5·3·1 / 올해의 수비수·신인왕·식스맨·기량발전·클러치·감독상 1~3위 5·3·1 /
     올NBA 15명(1팀 5·2팀 3·3팀 1점, 포지션 없음 — 2023-24~) / 올디펜시브 10명(1팀 2·2팀 1) / 올루키 10명(1팀 2·2팀 1). 팀 배정은 총점 순.
   ─ 기자가 보는 것: 공개 기록만(박스 기록, 아래 고급 지표, 팀 순위·성적). 숨은 OVR·세부 능력치·숨은 기여는 쓰지 않는다.
     기자마다 기록·팀 성적·화제성 비중이 조금씩 다르고(가중치 흔들림), 후보마다 '눈으로 본 인상'(기자×후보 흔들림)이 있다 → 만장일치도 박빙도 나온다.
     MVP 피로감: 직전 시즌까지 연속 수상한 횟수만큼 점수가 조금 깎인다(실제 2023 요키치·2011 르브론 같은 사례의 근사, 크기는 설계 추정).
   ─ 고급 지표(공개 기록에서 계산, 실제 정의를 따른 근사 — 이름 옆 '추정'):
     박스 기여 = 게임 스코어 계수(득점 + 0.4야투 성공 − 0.7야투 시도 − 0.4자유투 실패 + 0.7공격 리바 + 0.3수비 리바 + 스틸 + 0.7어시 + 0.7블록 − 0.4파울 − 턴오버)를
     100포제션당으로 바꿔 리그 평균과의 차 × 계수, 여기에 BPM처럼 팀 보정(선수 출전 비중 합 = 팀 100포제션당 득실 × 1.2)을 더한 BPM(공격·수비 나눔).
     승리 기여(WS) = 출전/48 × (0.100 + 0.015 × BPM)을 팀 승수에 맞춰 나눈 값, VORP = (BPM + 2) × 출전 비중 × 팀 경기/82.
     수비 상대 야투(가장 가까운 수비수 추적 기록): 막은 슛 수·성공률과, 같은 슛을 그 슈터 평소 성공률로 넣었을 때 기대 성공과의 차.
   ─ 65경기 규칙(awElig, engine.js): MVP·올해의 수비수·기량발전·클러치·올NBA·올디펜시브. 신인왕·올루키·식스맨·감독상은 적용 안 함.
     식스맨: 선발보다 벤치 출전이 많은 선수(실제 자격).
   ─ 시즌 중: 이주의 선수(월~일, 동·서 1명씩, 2경기 이상), 이달의 선수·이달의 신인(동·서, 10·11월 합침, 3·4월 합침 — 4월은 정규시즌 끝에 함께),
     MVP 래더(2주마다 상위 5명) · 다른 상 경쟁 순위(매달). 투표는 정규시즌이 끝나면 하고, 결과는 플레이오프 동안 실제 발표 순서로 공개한다.
   ─ 보정: 실제 2005-06~2025-26 수상자(Basketball-Reference 수상 페이지)의 기록·팀 성적·나이·득표율과 장기 시뮬레이션을 비교해 맞춘 설계값(룰_시즌수상 §51-V). */

const AWV_N = 100, AWV_PTS = { mvp: [10, 7, 5, 3, 1], s3: [5, 3, 1] };
const AWV_KO = { mvp: 'MVP', dpoy: '올해의 수비수', roy: '신인왕', smoy: '올해의 식스맨', mip: '기량발전상', cpoy: '올해의 클러치 선수', coy: '올해의 감독', an: '올NBA', ad: '올디펜시브', ar: '올루키' };
/* 실제 직전 MVP(피로감 계산용 — 게임 속 기록이 없는 시즌만): 2025-26 SGA, 2024-25 SGA, 2023-24 요키치, 2022-23 엠비드, 2021-22·2020-21 요키치 (B-Ref) */
const AWV_REAL_MVP = { '-1': 'Shai Gilgeous-Alexander', '-2': 'Shai Gilgeous-Alexander', '-3': 'Nikola Jokić', '-4': 'Joel Embiid', '-5': 'Nikola Jokić', '-6': 'Nikola Jokić' };
const AWV_PACE = 98.2;   /* 리그 페이스(PX.pace와 같은 값, 팀 100포제션 환산용) */
const AWV_K = { o: .62, d: .62, sh: 300 };   /* 박스 기여 → BPM 계수(공격·수비), 출전 적은 선수 축소(분) — 장기 시뮬레이션에서 상위 선수 BPM이 실제(+8~+13)와 같은 폭이 되도록 맞춘 값 */

function awvRng(key) { return pxRng(Math.floor(hrand('awv', hsalt(), G.year, key) * 4294967296) >>> 0); }
const awvGs = r => { let s = 0; for (let i = 0; i < 6; i++) s += r(); return (s - 3) * 1.414; };   // 정규분포 근사

/* ── 공개 기록 · 고급 지표 ── */
function awvTeamCtx(S) {
  const T = [], lg = { pf: 0, g: 0 };
  for (let t = 0; t < 30; t++) { const g = (S.rec[t][0] + S.rec[t][1]) || 0, tp = S.tp && S.tp[t]; const pf = tp ? tp[0] : 0, pa = tp ? tp[1] : 0, tg = tp ? tp[2] || 0 : 0; T.push({ g, tg, w: S.rec[t][0], pf, pa }); lg.pf += pf; lg.g += tg; }
  const lpg = lg.g ? lg.pf / lg.g : 115;
  for (const x of T) { x.off = x.tg ? (x.pf / x.tg - lpg) / AWV_PACE * 100 : 0; x.def = x.tg ? (lpg - x.pa / x.tg) / AWV_PACE * 100 : 0; x.net = x.off + x.def; x.wp = x.g ? x.w / x.g : .5; }
  const st = { E: standings('E'), W: standings('W') }; for (let t = 0; t < 30; t++) T[t].seed = st[conf(t)].indexOf(t) + 1;
  const dr = T.map((x, t) => [x.def, t]).sort((a, b) => b[0] - a[0]); dr.forEach(([, t], i) => { T[t].drk = i + 1; });
  return { T, lpg };
}
function awvBox(s) {   /* 게임 스코어 계수 → 공격·수비 기여(합계) */
  const fgm = s.fgm || 0, fga = s.fga || 0, fta = s.fta || 0, ftm = s.ftm || 0, orb = s.oreb || 0, drb = Math.max(0, (s.reb || 0) - orb);
  return { o: s.pts + .4 * fgm - .7 * fga - .4 * (fta - ftm) + .7 * orb + .7 * s.ast - (s.tov || 0), d: .3 * drb + (s.stl || 0) + .7 * (s.blk || 0) - .4 * (s.pf || 0) };
}
function awvAdv(S) {   /* 리그 전체 선수의 시즌 공개 기록 + 고급 지표. 반환: { A: Map(id → 기록), C: 팀 정보 } */
  S = S || G.S; const C = awvTeamCtx(S), A = new Map(), pl = allPlayers().filter(p => p.ss && p.ss.g > 0 && p.ss.min > 0);
  let M = 0, O = 0, D = 0, TP = 0, TA = 0;
  for (const p of pl) { const b = awvBox(p.ss); M += p.ss.min; O += b.o; D += b.d; TP += p.ss.pts; TA += 2 * ((p.ss.fga || 0) + .44 * (p.ss.fta || 0)); }
  const mo = M ? O / M : 0, md = M ? D / M : 0, lts = TA ? TP / TA : .58, m100 = 100 / AWV_PACE * 48;
  const tm = {}; for (const p of pl) { const t = p.team; if (typeof t !== 'number') continue; (tm[t] = tm[t] || []).push(p); }
  for (const p of pl) { const s = p.ss, b = awvBox(s), sh = s.min / (s.min + AWV_K.sh);
    const ro = AWV_K.o * (b.o / s.min - mo) * m100 * sh, rd = AWV_K.d * (b.d / s.min - md) * m100 * sh;
    const ts = (s.fga || s.fta) ? s.pts / (2 * ((s.fga || 0) + .44 * (s.fta || 0))) : 0;
    A.set(p.id, { p, t: p.team, g: s.g, gs: s.gs || 0, min: s.min, mpg: s.min / s.g, ppg: s.pts / s.g, rpg: s.reb / s.g, apg: s.ast / s.g, spg: (s.stl || 0) / s.g, bpg: (s.blk || 0) / s.g, tpg: (s.tov || 0) / s.g,
      tpm: (s.tpm || 0) / s.g, ts, lts, pm: s.pm || 0, ro, rd, cg: s.cg || 0, cp: s.cp || 0, cfa: s.cfa || 0, cfm: s.cfm || 0, cpm: s.cpm || 0, dfa: s.dfa || 0, dfm: s.dfm || 0, dfx: s.dfx || 0,
      drb: Math.max(0, s.reb - (s.oreb || 0)) / s.g, gs20: awCnt(s), el: awElig(p) }); }
  for (const t in tm) { const L = tm[t].map(p => A.get(p.id)), tot = L.reduce((a, x) => a + x.min, 0) || 1, x = C.T[t];
    const so = L.reduce((a, z) => a + z.min / tot * 5 * z.ro, 0), sd = L.reduce((a, z) => a + z.min / tot * 5 * z.rd, 0), ao = (x.off * 1.2 - so) / 5, ad = (x.def * 1.2 - sd) / 5;
    for (const z of L) { z.obpm = z.ro + ao; z.dbpm = z.rd + ad; z.bpm = z.obpm + z.dbpm; z.ws0 = z.min / 48 * (.1 + .015 * z.bpm); }
    const sw = L.reduce((a, z) => a + z.ws0, 0), f = sw > .5 ? clamp(x.w / sw, .5, 2) : 1;
    for (const z of L) { z.ws = z.ws0 * f; z.vorp = (z.bpm + 2) * z.min / Math.max(1, x.g * 48) * x.g / 82 * 5 / 5; z.tw = x.wp; z.seed = x.seed; z.drk = x.drk; z.tnet = x.net; } }
  for (const z of A.values()) { if (z.bpm == null) { z.obpm = z.ro; z.dbpm = z.rd; z.bpm = z.ro + z.rd; z.ws = z.min / 48 * (.1 + .015 * z.bpm); z.vorp = (z.bpm + 2) * z.min / (82 * 48); z.tw = .5; z.seed = 15; z.drk = 15; z.tnet = 0; }
    z.dfd = z.dfa >= 20 ? (z.dfx - z.dfm) / z.dfa * 100 : 0;   /* 수비 상대 야투 차(%p, +면 평소보다 덜 들어감) */
    z.cfg = z.cfa >= 8 ? z.cfm / z.cfa : null; }
  return { A, C };
}

/* ── 투표 ──
   후보마다 특징값(원값)을 후보군 안에서 표준화(z)하고, 기자 v의 점수 = Σ (평균 가중치 × (1 + 흔들림)) × z + 인상 흔들림. 기자별 순위로 배점. */
function awvBallot(key, cand, feat, W, opt) {
  opt = opt || {}; const n = cand.length; if (!n) return [];
  const K = Object.keys(W), F = cand.map(feat), Z = cand.map(() => ({}));
  for (const k of K) { const v = F.map(f => f[k] || 0), mu = v.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / n) || 1; F.forEach((f, i) => { Z[i][k] = ((f[k] || 0) - mu) / sd; }); }
  const r = awvRng(key), wv = opt.wv == null ? .3 : opt.wv, sig = opt.sig == null ? .35 : opt.sig, pts = opt.pts, places = pts.length * (opt.per || 1), per = opt.per || 1;
  const adj = cand.map(c => opt.adj ? opt.adj(c) : 0), T = cand.map(c => ({ c, pts: 0, p1: 0, nv: 0, pl: Array(pts.length).fill(0) })), sw = K.reduce((a, k) => a + W[k], 0) || 1;   /* 점수 = 가중 평균 z(가중치 합으로 나눔) — 흔들림 sig는 z 단위 */
  const base = cand.map((c, i) => K.reduce((a, k) => a + W[k] * Z[i][k], 0) / sw + adj[i]);
  for (let v = 0; v < AWV_N; v++) {
    const w = {}; for (const k of K) w[k] = W[k] * Math.max(0, 1 + wv * awvGs(r));
    const sc = cand.map((c, i) => K.reduce((a, k) => a + w[k] * Z[i][k], 0) / sw + adj[i] + sig * awvGs(r));
    const ord = sc.map((s, i) => [s, i]).sort((a, b) => b[0] - a[0]).slice(0, places);
    ord.forEach(([, i], j) => { const slot = Math.floor(j / per), x = T[i]; x.pts += pts[slot]; x.nv++; x.pl[slot]++; if (slot === 0) x.p1++; }); }
  T.forEach((x, i) => { x.base = base[i]; });
  return T.filter(x => x.pts > 0).sort((a, b) => b.pts - a.pts || b.p1 - a.p1 || b.base - a.base).map(x => Object.assign(x, { sh: x.pts / (AWV_N * pts[0]) }));
}
/* 평균 기자 순위(시즌 중 경쟁 순위 — 흔들림 없이) */
function awvRank(cand, feat, W, adj) {
  const n = cand.length; if (!n) return []; const K = Object.keys(W), F = cand.map(feat);
  const Z = cand.map(() => ({})); for (const k of K) { const v = F.map(f => f[k] || 0), mu = v.reduce((a, b) => a + b, 0) / n, sd = Math.sqrt(v.reduce((a, b) => a + (b - mu) ** 2, 0) / n) || 1; F.forEach((f, i) => { Z[i][k] = ((f[k] || 0) - mu) / sd; }); }
  const sw = K.reduce((a, k) => a + W[k], 0) || 1; return cand.map((c, i) => [c, K.reduce((a, k) => a + W[k] * Z[i][k], 0) / sw + (adj ? adj(c) : 0)]).sort((a, b) => b[1] - a[1]).map(x => x[0]);
}

/* 상별 후보·특징·가중치 (가중치는 기자 평균. 실제 수상자 분포에 맞춘 설계값 — 룰_시즌수상 §51-V)
   pace: 시즌 중(경쟁 순위)이면 65경기 규칙을 '남은 경기를 다 뛰면 채울 수 있나'로 본다 */
function awvElig(z, pace) { if (!pace) return z.el; const S = G.S, t = z.t, tg = typeof t === 'number' ? S.rec[t][0] + S.rec[t][1] : 0; return z.gs20 + Math.max(0, 82 - (S.lock || 0) - tg) >= (typeof lbG65 === 'function' ? lbG65() : 65); }   /* CBA 수상 최소 경기·직장 폐쇄 단축 시즌(labor.js) */
const AWV_DEF = {
  mvp: { W: { bpm: 1.0, ws: .9, vorp: .5, ppg: .55, tw: 2.0, top: 1.8 }, sig: .26, wv: .4, pool: 25 },
  an: { W: { bpm: 1.0, ws: .8, vorp: .6, ppg: .7, tw: .35 }, sig: .35, wv: .3, pool: 45 },
  dpoy: { W: { dbpm: .9, blk: .4, stl: .6, drb: .25, dfd: .65, drk: .55, mpg: .3, star: .2 }, sig: .38, wv: .35, pool: 25 },
  ad: { W: { dbpm: .9, blk: .45, stl: .45, drb: .25, dfd: .45, drk: .4, mpg: .35, star: .15 }, sig: .45, wv: .35, pool: 40 },
  roy: { W: { ppg: 1.0, bpm: .55, ws: .45, rpg: .2, apg: .2, g: .35, mpg: .3, tw: .15 }, sig: .3, wv: .3, pool: 15 },
  ar: { W: { ppg: .9, bpm: .6, ws: .5, mpg: .5, g: .4 }, sig: .4, wv: .3, pool: 30 },
  smoy: { W: { ppg: 1.4, bpm: .45, ws: .3, mpg: .2, tw: .25 }, sig: .45, wv: .3, pool: 20 },
  mip: { W: { dppg: 1.0, dbpm: .55, dmpg: .25, ppg: .45, young: .3, soph: .35, tw: .15 }, sig: .5, wv: .35, pool: 20 },
  cpoy: { W: { cp: 1.0, cfg: .35, cpm: .45, cw: .45, ppg: .45 }, sig: .5, wv: .35, pool: 20 },
  coy: { W: { wp: .8, dw: .75, ox: .85, top: .25 }, sig: .4, wv: .4, pool: 30 },
};
function awvCands(key, A, pace) {
  const L = [...A.values()], Y = G.year, rk = z => z.p.draftYear === Y - 1, el = z => awvElig(z, pace);
  if (key === 'mvp' || key === 'an') return L.filter(z => el(z) && z.mpg >= 24).sort((a, b) => (b.bpm * b.min) - (a.bpm * a.min)).slice(0, AWV_DEF[key].pool);
  if (key === 'dpoy' || key === 'ad') return L.filter(z => el(z) && z.mpg >= 20).sort((a, b) => (b.dbpm + b.bpg + b.spg) * b.min - (a.dbpm + a.bpg + a.spg) * a.min).slice(0, AWV_DEF[key].pool);
  if (key === 'roy' || key === 'ar') return L.filter(z => rk(z) && z.g >= (pace ? 5 : 25)).sort((a, b) => b.ppg * b.g - a.ppg * a.g).slice(0, AWV_DEF[key].pool);
  if (key === 'smoy') return L.filter(z => z.g >= (pace ? 8 : 40) && z.g - z.gs > z.gs && z.mpg >= 14).sort((a, b) => b.ppg - a.ppg).slice(0, AWV_DEF.smoy.pool);
  if (key === 'mip') return L.filter(z => el(z) && awvPrevPpg(z.p) != null && z.mpg >= 20).sort((a, b) => (b.ppg - awvPrevPpg(b.p)) - (a.ppg - awvPrevPpg(a.p))).slice(0, AWV_DEF.mip.pool);
  if (key === 'cpoy') return L.filter(z => el(z) && z.cg >= (pace ? 5 : 20)).sort((a, b) => b.cp - a.cp).slice(0, AWV_DEF.cpoy.pool);
  return [];
}
const awvPrevPpg = p => p.lastPpg != null && (p.lastMpg || 0) >= 6 ? p.lastPpg : G.year === 0 && p.real && p.real.b && p.real.g >= 20 ? p.real.b.pts : null;
const awvPrevMpg = p => p.lastMpg != null ? p.lastMpg : G.year === 0 && p.real && p.real.g ? p.real.mp / p.real.g : 0;
function awvFeat(key, C, A) {
  /* 직전 시즌: 게임 속 기록(p.advH·lastPpg), 첫 시즌은 실제 최근 시즌 평균(p.real.b — 실제 기록 데이터) */
  const prevB = z => (z.p.advH && z.p.advH[0] === G.year - 1 ? z.p.advH[1] : z.p.real && z.p.real.b && G.year === 0 ? z.p.real.b.bpm : null);
  return z => {
    if (key === 'mvp' || key === 'an') return { bpm: z.bpm, ws: z.ws, vorp: z.vorp, ppg: z.ppg, tw: z.tw, top: AWV_TIER[Math.min(z.seed, 15)] };
    if (key === 'dpoy' || key === 'ad') return { dbpm: z.dbpm, blk: z.bpg, stl: z.spg, drb: z.drb, dfd: z.dfd * Math.min(1, z.dfa / z.g / 8), drk: -z.drk, mpg: z.mpg, star: Math.min(z.ppg, 25) };
    if (key === 'roy' || key === 'ar') return { ppg: z.ppg, bpm: z.bpm, ws: z.ws, rpg: z.rpg, apg: z.apg, g: Math.min(82, z.g), mpg: z.mpg, tw: z.tw };
    if (key === 'smoy') return { ppg: z.ppg, bpm: z.bpm, ws: z.ws, mpg: z.mpg, tw: z.tw };
    if (key === 'mip') { const pb = prevB(z); return { dppg: z.ppg - awvPrevPpg(z.p), dbpm: pb == null ? 0 : z.bpm - pb, dmpg: z.mpg - awvPrevMpg(z.p), ppg: z.ppg, young: -Math.max(0, z.p.age - 24), soph: typeof yosOf === 'function' && yosOf(z.p) === 1 ? -1 : 0, tw: z.tw }; }   /* soph: 2년차 도약은 기자들이 '예상된 성장'으로 보는 편(실제 수상자 중 2년차는 드묾) */
    if (key === 'cpoy') { const t = z.t, cr = typeof t === 'number' && G.S.clr ? G.S.clr[t] : [0, 0]; return { cp: z.cp, cfg: z.cfg == null ? .45 : (z.cfm + 4) / (z.cfa + 9), cpm: z.cpm, cw: (cr[0] + 3) / (cr[0] + cr[1] + 6), ppg: z.ppg }; }
    return {};
  };
}
/* MVP 피로감: 직전 시즌부터 거꾸로 연속 MVP 횟수(게임 속 기록, 없으면 실제 기록) */
function awvStreak(p) {
  let n = 0; for (let y = G.year - 1; y >= G.year - 6; y--) { const own = (G.awh || []).find(h => h.y === y); const won = own ? own.mvp && own.mvp.id === p.id : AWV_REAL_MVP[String(y)] === p.name; if (won) n++; else break; } return n;
}
/* 팀 순위 문턱(MVP 서사 — '상위 시드 팀의 최고 선수'): 컨퍼런스 시드별 가점, 6위 밖은 감점(설계값) */
globalThis.AWV_TIER = [0, 1, 1, .6, 0, 0, 0, -1, -1.5, -1.5, -1.5, -2, -2, -2, -2, -2];
const AWV_FAT = .12;   /* 연속 수상 1회당 감점(가중 평균 z 단위, 설계 추정 — 3연속 수상자는 같은 기록의 첫 후보보다 약 0.36 z 낮게 본다) */

function awvCoachCands(C) {
  const st = G.staff && G.staff.t, S = G.S, X = [];
  /* 기대 승률: 개막 때 팀 전력 순위(S.st0)를 이번 시즌 실제 승률 분포에 그대로 얹은 값(전력 n위 팀 = n번째로 높은 승률) — 기자의 '시즌 전 예상' 근사 */
  const xw = {}; if (S.st0) { const wp = C.T.map(x => x.wp).sort((a, b) => b - a), ord = [...Array(30).keys()].sort((a, b) => S.st0[b] - S.st0[a]); ord.forEach((t, i) => { xw[t] = wp[i]; }); }
  for (let t = 0; t < 30; t++) { const hc = st && st[t] && st[t].hc, x = C.T[t]; if (!hc || hc.interim) continue;
    const prev = G.wins && G.wins[t] != null ? G.wins[t] / 82 : .5, xwt = xw[t] != null ? xw[t] : .5;
    X.push({ id: hc.id, n: hc.name, t, c: hc, w: x.w, g: x.g, feat: { wp: x.wp, dw: x.wp - prev, ox: x.wp - xwt, top: x.seed <= 1 ? 1 : x.seed <= 4 ? .5 : x.seed <= 8 ? 0 : -1 } }); }
  return X;
}

/* 한 상의 투표(시즌 끝) */
function awvRun(key, A, C) {
  const D = AWV_DEF[key], s3 = AWV_PTS.s3;
  if (key === 'coy') { const X = awvCoachCands(C); return awvBallot('coy', X, c => c.feat, D.W, { pts: s3, sig: D.sig, wv: D.wv }); }
  const cand = awvCands(key, A, false), feat = awvFeat(key, C, A);
  if (key === 'mvp') return awvBallot('mvp', cand, feat, D.W, { pts: AWV_PTS.mvp, sig: D.sig, wv: D.wv, adj: z => -AWV_FAT * awvStreak(z.p) });
  if (key === 'an') return awvBallot('an', cand, feat, D.W, { pts: [5, 3, 1], per: 5, sig: D.sig, wv: D.wv });
  if (key === 'ad' || key === 'ar') return awvBallot(key, cand, feat, D.W, { pts: [2, 1], per: 5, sig: D.sig, wv: D.wv });
  return awvBallot(key, cand, feat, D.W, { pts: s3, sig: D.sig, wv: D.wv });
}
function awvLine(z) { return z ? `${z.ppg.toFixed(1)}점 ${z.rpg.toFixed(1)}리바 ${z.apg.toFixed(1)}어시 · ${z.g}경기` : ''; }
function awvPack(x) {   /* 저장용: 이름·팀을 함께(선수가 은퇴·이적해도 남게) */
  const z = x.c; if (z.c) return { id: z.id, n: z.n, t: z.t, pts: x.pts, p1: x.p1, nv: x.nv, sh: Math.round(x.sh * 1000) / 1000, ln: `${z.w}승 ${z.g - z.w}패` };
  return { id: z.p.id, n: z.p.name, t: z.t, pts: x.pts, p1: x.p1, nv: x.nv, sh: Math.round(x.sh * 1000) / 1000, ln: awvLine(z), pl: x.pl };
}
function awvTeams(res, k) {   /* 총점 순 5명씩 팀 */
  const L = res.slice(0, 5 * k); return [...Array(k).keys()].map(i => L.slice(i * 5, i * 5 + 5).map(awvPack));
}
/* 정규시즌 끝(endReg): 기자 투표 — 결과는 G.awv에 담고 플레이오프 동안 공개 */
function awvVote() {
  const S = G.S; if (!S || (G.awv && G.awv.y === G.year)) return G.awv; const { A, C } = awvAdv(S);
  const R = {}; for (const k of ['mvp', 'dpoy', 'roy', 'smoy', 'mip', 'cpoy', 'coy']) R[k] = awvRun(k, A, C).slice(0, 15).map(awvPack);
  const an = awvRun('an', A, C), ad = awvRun('ad', A, C), ar = awvRun('ar', A, C);
  const V = G.awv = { y: G.year, R, an: awvTeams(an, 3), ad: awvTeams(ad, 2), ar: awvTeams(ar, 2), anx: an.slice(15, 22).map(awvPack), rv: 0 };
  /* 득점왕: 투표가 아닌 기록 순위(58경기 이상 — 실제 기록 순위 자격 70%) */
  const sc = [...A.values()].filter(z => z.g >= 58); const top = (sc.length ? sc : [...A.values()]).sort((a, b) => b.ppg - a.ppg)[0]; V.scor = top ? { id: top.p.id, n: top.p.name, t: top.t, ln: awvLine(top) } : null;
  const tmx = {}; for (const z of A.values()) if (typeof z.t === 'number') tmx[z.t] = Math.max(tmx[z.t] || 0, z.ws || 0);
  for (const z of A.values()) z.p.advH = [G.year, Math.round(z.bpm * 10) / 10, Math.round((z.ws || 0) * 10) / 10, Math.round((z.vorp || 0) * 10) / 10, tmx[z.t] ? Math.round((z.ws || 0) / tmx[z.t] * 100) / 100 : 0];   /* [1] 다음 시즌 기량발전상(BPM 변화)용 · [2~4] WS·VORP·팀 내 WS 비중(역대 기록 atrec.js) */
  return V;
}
/* 공개 순서(실제 2024-25 발표 순서 근사: 클러치·식스맨 → 수비수 → 기량발전 → 신인왕 → 감독상 → 올디펜시브·올루키 → MVP → 올NBA), 플레이오프 날짜 기준 */
const AWV_REV = [[2, ['cpoy', 'smoy']], [4, ['dpoy']], [6, ['mip']], [8, ['roy']], [10, ['coy']], [13, ['ad', 'ar']], [17, ['mvp']], [24, ['an']]];
function awvTick(all) {
  const V = G.awv; if (!V || V.y !== G.year) return; const d = all ? 999 : (G.po && G.po.day) || 0;
  while (V.rv < AWV_REV.length && AWV_REV[V.rv][0] <= d) { for (const k of AWV_REV[V.rv][1]) awvAnnounce(k); V.rv++; }
}
function awvAnnounce(k) {
  const V = G.awv, u = G.user, ab = t => (typeof t === 'number' ? ABBR[t] : 'FA');
  if (V.R[k]) { const w = V.R[k][0]; if (!w) return; const s2 = V.R[k][1];
    const lead = k === 'mvp' ? `1위 표 ${w.p1}/${AWV_N} · ${w.pts}점(득표율 ${(w.sh * 100).toFixed(1)}%)${w.p1 === AWV_N ? ' — 만장일치' : ''}${s2 ? ` · 2위 ${s2.n} ${s2.pts}점` : ''}` : `1위 표 ${w.p1}/${AWV_N}${s2 ? ` · 2위 ${s2.n}` : ''}`;
    say(`🏅 ${AWV_KO[k]}: ${w.n} (${ab(w.t)}) — ${lead}`, 'hot');
    if (u != null && (w.t === u || (V.R[k].slice(0, 3).some(x => x.t === u)))) addMsg({ from: '홍보팀', title: `${AWV_KO[k]} 발표`, body: V.R[k].slice(0, 5).map((x, i) => `${i + 1}. ${x.n} (${ab(x.t)}) ${x.pts}점 · 1위 표 ${x.p1}${x.t === u ? ' ← 우리 팀' : ''}`).join('\n') });
    return; }
  const L = V[k]; if (!L) return; const nm = ['1팀', '2팀', '3팀'];
  say(`🏅 ${AWV_KO[k]} 발표 — 1팀: ${L[0].map(x => x.n).join(', ')}`, 'hot');
  const mine = L.flat().filter(x => x.t === u); if (u != null && mine.length) addMsg({ from: '홍보팀', title: `${AWV_KO[k]} 선정`, body: L.map((T, i) => `${nm[i]}: ${T.map(x => `${x.n}${x.t === u ? '(우리)' : ''} ${x.pts}점`).join(', ')}`).join('\n') });
}

/* 시즌 끝 결과 → 예전 형식(awards(): 선수 id) + 기록 */
function awvResult() {
  const V = G.awv && G.awv.y === G.year ? G.awv : awvVote(); if (!V) return {};
  const w = k => (V.R[k] && V.R[k][0] ? V.R[k][0].id : null);
  return { MVP: w('mvp'), 득점왕: V.scor && V.scor.id, 올해의수비수: w('dpoy'), 신인왕: w('roy'), 기량발전상: w('mip'), 식스맨: w('smoy'), 클러치: w('cpoy') };
}
/* 수상 기록(p.hon)·역대 수상(G.awh): finishSeason의 honorsSeason이 부른다 */
function awvHonors() {
  const V = G.awv; if (!V || V.y !== G.year || V.hon) return; V.hon = true; awvTick(true);
  const rec = (id, k) => { const p = id != null && findPlayer(id); if (!p) return; const h = honOf(p); h[k] = (h[k] || 0) + 1; h.y.push({ y: G.year, k }); };
  for (const [k, hk] of [['mvp', 'mvp'], ['dpoy', 'dpoy'], ['roy', 'roy'], ['smoy', 'smoy'], ['mip', 'mip'], ['cpoy', 'cpoy']]) if (V.R[k] && V.R[k][0]) rec(V.R[k][0].id, hk);
  if (V.scor) rec(V.scor.id, 'scor');
  V.an.forEach((T, i) => T.forEach(x => rec(x.id, 'a' + (i + 1)))); V.ad.forEach((T, i) => T.forEach(x => rec(x.id, 'ad' + (i + 1)))); V.ar.forEach((T, i) => T.forEach(x => rec(x.id, 'ar' + (i + 1))));
  const c = V.R.coy && V.R.coy[0]; if (c && G.staff && G.staff.t && G.staff.t[c.t] && G.staff.t[c.t].hc && G.staff.t[c.t].hc.id === c.id) { const hc = G.staff.t[c.t].hc; hc.coy = (hc.coy || 0) + 1; }
  const one = k => V.R[k] && V.R[k][0] ? { id: V.R[k][0].id, n: V.R[k][0].n, t: V.R[k][0].t } : null;
  (G.awh = G.awh || []).push({ y: G.year, mvp: one('mvp'), dpoy: one('dpoy'), roy: one('roy'), smoy: one('smoy'), mip: one('mip'), cpoy: one('cpoy'), coy: one('coy'), scor: V.scor ? { id: V.scor.id, n: V.scor.n, t: V.scor.t } : null,
    an: V.an.map(T => T.map(x => x.n)), fmvp: G.po && G.po.fmvp ? { n: G.po.fmvp.n, t: G.po.fmvp.t } : null });
  if (G.awh.length > 60) G.awh.shift();
  G.awvLast = V;   // 지난 시즌 득표 화면
  incSeason();
}

/* ── 시즌 중: 이주의 선수·이달의 선수·이달의 신인·경쟁 순위 ── */
const awvOrd = (y, m, d) => Math.floor(Date.UTC(y, m - 1, d) / 864e5);
const awvWeek = n => Math.floor((n + 3) / 7);   // 월요일 시작 주 번호(1970-01-01 = 목요일)
function awvSnap(S) { const o = {}; for (const p of allPlayers()) { const s = p.ss; if (s && s.g) o[p.id] = [s.g, s.pts, s.reb, s.ast, s.stl || 0, s.blk || 0, s.tov || 0, s.fga || 0, s.fgm || 0, s.fta || 0, s.ftm || 0, s.oreb || 0, s.pf || 0]; } return { p: o, w: [...Array(30).keys()].map(t => S.rec[t][0]), l: [...Array(30).keys()].map(t => S.rec[t][1]) }; }
function awvSpan(S, base, minG) {   /* 기간 기록: 선수별 경기·게임 스코어 평균·기간 팀 성적 */
  const out = [];
  for (const p of allPlayers()) { const s = p.ss, t = p.team; if (!s || !s.g || typeof t !== 'number') continue; const b = (base && base.p[p.id]) || Array(13).fill(0);
    const g = s.g - b[0]; if (g < minG) continue;
    const pts = s.pts - b[1], reb = s.reb - b[2], ast = s.ast - b[3], stl = (s.stl || 0) - b[4], blk = (s.blk || 0) - b[5], tov = (s.tov || 0) - b[6], fga = (s.fga || 0) - b[7], fgm = (s.fgm || 0) - b[8], fta = (s.fta || 0) - b[9], ftm = (s.ftm || 0) - b[10], orb = (s.oreb || 0) - b[11], pf = (s.pf || 0) - b[12];
    const gm = pts + .4 * fgm - .7 * fga - .4 * (fta - ftm) + .7 * orb + .3 * (reb - orb) + stl + .7 * ast + .7 * blk - .4 * pf - tov;
    const tw = S.rec[t][0] - (base ? base.w[t] : 0), tl = S.rec[t][1] - (base ? base.l[t] : 0);
    out.push({ p, t, g, pts, reb, ast, gm: gm / g, tw, tl, sc: gm / g + 2.2 * (tw - tl) / Math.max(1, tw + tl) * Math.min(1, g / 3) + .15 * g + .25 * pts / g + (hrand('awvsp', p.id, S.day) - .5) * .4 }); }
  return out;
}
function awvPickConf(L, c, rk) { return L.filter(x => conf(x.t) === c && (!rk || x.p.draftYear === G.year - 1)).sort((a, b) => b.sc - a.sc)[0] || null; }
const awvShort = x => `${x.p.name}(${ABBR[x.t]}) ${(x.pts / x.g).toFixed(1)}점 ${(x.reb / x.g).toFixed(1)}리바 ${(x.ast / x.g).toFixed(1)}어시 · 팀 ${x.tw}승 ${x.tl}패`;
function awvHonSmall(p, k) { const h = honOf(p); h[k] = (h[k] || 0) + 1; h.y.push({ y: G.year, k }); }
function awvPeriod(S, kind, base, label) {
  const L = awvSpan(S, base, kind === 'w' ? 2 : 6), A = S.awp = S.awp || [];
  const E = awvPickConf(L, 'E'), Wn = awvPickConf(L, 'W'); if (!E && !Wn) return;
  const row = { k: kind, lb: label, d: S.day, E: E && { id: E.p.id, n: E.p.name, t: E.t, ln: awvShort(E) }, W: Wn && { id: Wn.p.id, n: Wn.p.name, t: Wn.t, ln: awvShort(Wn) } };
  if (kind === 'm') { const re = awvPickConf(L, 'E', true), rw = awvPickConf(L, 'W', true); row.rE = re && { id: re.p.id, n: re.p.name, t: re.t, ln: awvShort(re) }; row.rW = rw && { id: rw.p.id, n: rw.p.name, t: rw.t, ln: awvShort(rw) }; }
  A.push(row); if (A.length > 60) A.shift();
  const nm = kind === 'w' ? '이주의 선수' : '이달의 선수';
  for (const [x, k] of [[E, kind === 'w' ? 'pow' : 'pom'], [Wn, kind === 'w' ? 'pow' : 'pom']]) if (x) awvHonSmall(x.p, k);
  if (kind === 'm') for (const x of [row.rE, row.rW]) if (x) { const p = findPlayer(x.id); if (p) awvHonSmall(p, 'rom'); }
  say(`${nm}(${label}): 동부 ${E ? awvShort(E) : '-'} / 서부 ${Wn ? awvShort(Wn) : '-'}`, (E && E.t === G.user) || (Wn && Wn.t === G.user) ? 'hot' : 'news');
  if (kind === 'm' && (row.rE || row.rW)) say(`이달의 신인(${label}): 동부 ${row.rE ? row.rE.ln : '-'} / 서부 ${row.rW ? row.rW.ln : '-'}`, 'news');
}
/* 경쟁 순위(래더): 평균 기자 기준 상위, 시즌 중 자격은 '남은 경기를 다 뛰면 65경기' */
function awvRace(S) {
  const { A, C } = awvAdv(S), out = {};
  for (const k of ['mvp', 'dpoy', 'roy', 'smoy', 'mip', 'cpoy']) { const D = AWV_DEF[k], c = awvCands(k, A, true); out[k] = awvRank(c, awvFeat(k, C, A), D.W, k === 'mvp' ? z => -AWV_FAT * awvStreak(z.p) : null).slice(0, 5).map(z => ({ id: z.p.id, n: z.p.name, t: z.t, ln: awvLine(z) })); }
  const X = awvCoachCands(C); out.coy = awvRank(X, c => c.feat, AWV_DEF.coy.W).slice(0, 3).map(c => ({ id: c.id, n: c.n, t: c.t, ln: `${c.w}승 ${c.g - c.w}패` }));
  out.d = S.day; return out;
}
function awvDay(S) {   /* engine 하루 진행 끝(S.day가 이미 1 늘어난 뒤). 정규시즌만 */
  if (!S || S !== G.S || G.phase !== 'reg' || S.poOn) return; const y0 = 2026 + G.year;
  const a = dayDate(y0, S.day - 1), b = dayDate(y0, Math.min(81, S.day)), na = awvOrd(...a), nb = awvOrd(...b), end = S.day >= 82;
  if (!S.aws) S.aws = { w: null, m: null, ld: -99 };   /* 기간 시작 스냅샷(주·달) — null이면 시즌 시작부터 */
  const Z = S.aws;
  if (awvWeek(na) !== awvWeek(nb) || end) { const st = na - ((na + 3) % 7), sd = new Date(st * 864e5), ed = new Date((st + 6) * 864e5);
    awvPeriod(S, 'w', Z.w, `${sd.getUTCMonth() + 1}/${sd.getUTCDate()}~${ed.getUTCMonth() + 1}/${ed.getUTCDate()}`); Z.w = awvSnap(S); }
  const mA = a[1], mB = b[1];
  if ((mA !== mB && !(mA === 10 && mB === 11) && !(mA === 3 && mB === 4)) || end) { const lb = mA === 11 ? '10·11월' : (mA === 4 || (end && mA === 3)) ? '3·4월' : `${mA}월`; awvPeriod(S, 'm', Z.m, lb); Z.m = awvSnap(S);
    if (S.day >= 20 && !end) { S.awl = awvRace(S); Z.nr = (Z.nr || 0) + 1; const r = S.awl; const f = k => (r[k] || []).slice(0, 3).map((x, i) => `${i + 1}. ${x.n}(${ABBR[x.t]})`).join(' '); say(`수상 경쟁 현황 — 올해의 수비수 ${f('dpoy')} / 신인왕 ${f('roy')} / 식스맨 ${f('smoy')} / 기량발전 ${f('mip')}`, 'news'); } }
  if (S.day >= 14 && S.day - Z.ld >= 6 && !end) { Z.ld = S.day; Z.nl = (Z.nl || 0) + 1; S.awl = awvRace(S); const m = S.awl.mvp; if (m.length) say(`MVP 래더: ${m.map((x, i) => `${i + 1}. ${x.n}(${ABBR[x.t]})`).join(' ')}`, m.some(x => x.t === G.user) ? 'hot' : 'news'); }
}

/* ── 명예의 전당 점수(레거시 포인트, 룰_시즌수상 §18 표): 우승 15·파이널 MVP 12·MVP 10·DPOY 6·올NBA 1팀 5·2·3팀 3·올스타 2·올루키 1팀 1 +
   신인왕 2·올디펜시브 1팀 2·2팀 1·식스맨 1·기량발전 1·클러치 1(표에 없는 상 — 설계 추정, 작게) · 통산 득점 1만점당 2 */
function hofPts(p) {   /* 실제 선수는 2025-26까지의 실제 경력(realhon.js)을 더한다 */
  const h = p && p.hon; if (!p) return 0; const RH = p.real && p.real.bbr && typeof REALHON !== 'undefined' ? REALHON[p.real.bbr] : null, rh = (RH && RH.h) || {}, c = k => ((h && h[k]) || 0) + (rh[k] || 0);
  const rings = (G.champs ? (p.hist || []).filter(x => G.champs.some(cc => cc.y === seasonLabel(x[0]) && cc.t === x[3])).length : 0) + (rh.ring || 0);
  let s = rings * 15 + c('fmvp') * 12 + c('mvp') * 10 + c('dpoy') * 6 + c('a1') * 5 + (c('a2') + c('a3')) * 3 + c('as') * 2 + c('ar1') + c('roy') * 2 + c('ad1') * 2 + c('ad2') + c('smoy') + c('mip') + c('cpoy');
  const tp = (p.hist || []).reduce((a, x) => a + (Array.isArray(x[7]) ? x[7][2] : 0), 0) + (RH ? RH.pts : 0); s += Math.floor(tp / 10000) * 2; return s;   /* 통산 득점: 게임 속 시즌 기록(p.hist[7]) */
}
const hofWord = v => v >= 75 ? '입성 확실' : v >= 50 ? '유력' : v >= 30 ? '후보' : '';
if (typeof module !== 'undefined') module.exports = { awvAdv, awvVote };

/* ── 수상 보너스(인센티브) 계약 조항 (2023 CBA: 개인 인센티브는 기본 연봉의 15%까지. '달성 가능성 높음(likely)' = 직전 시즌에 이미 달성 → 캡·페이롤에 포함,
   '낮음(unlikely)' = 캡 밖, 달성하면 그해 연봉으로 지급). FA·재계약 협상에서 우리가 넣는다(AI 계약은 실제 조항 데이터가 없어 넣지 않는다).
   선수는 보너스를 받을 가능성만큼 첫해 연봉을 양보한다(가능성 × 보너스 × 0.9, 설계 추정 — 확실한 돈을 조금 더 친다). */
const INC_KO = { as: '올스타 선정', an: '올NBA 선정', ad: '올디펜시브 선정', mvp: 'MVP' }, INC_OPTS = [['', '없음'], ['as:5', '올스타 선정 +5%'], ['as:10', '올스타 선정 +10%'], ['an:10', '올NBA 선정 +10%'], ['an:15', '올NBA 선정 +15%'], ['ad:5', '올디펜시브 선정 +5%'], ['ad:10', '올디펜시브 선정 +10%'], ['mvp:15', 'MVP +15%']];
const incParse = v => { const m = /^(as|an|ad|mvp):(\d+)$/.exec(String(v || '')); return m ? { k: m[1], pct: Math.min(15, +m[2]) } : null; };
function incGot(p, k, y) { const L = ((p && p.hon && p.hon.y) || []).filter(e => e.y === y); return L.some(e => k === 'as' ? e.k === 'as' : k === 'an' ? /^a[123]$/.test(e.k) : k === 'ad' ? /^ad[12]$/.test(e.k) : e.k === 'mvp'); }
function incChance(p, k) {   /* 선수·대리인이 보는 달성 가능성(공개 수상 이력·평판) */
  const last = incGot(p, k, G.year - 1), n3 = [1, 2, 3].filter(d => incGot(p, k, G.year - d)).length, e = p.est || 60;
  const rep = k === 'as' ? clamp((e - 76) / 10, 0, .6) : k === 'an' ? clamp((e - 82) / 8, 0, .45) : k === 'ad' ? clamp((e - 78) / 12, 0, .3) : clamp((e - 88) / 6, 0, .25);
  return clamp(last ? .7 : n3 ? .35 + .1 * n3 : rep, 0, .85);
}
const incLikely = p => !!(p.inc && incGot(p, p.inc.k, G.year - 1));
const incValid = p => !!(p && p.inc && p.inc.end >= G.year && p.years > 0 && typeof p.team === 'number');
function incCap(t) { let s = 0; for (const p of G.teams[t] || []) if (incValid(p) && incLikely(p)) s += p.sal * p.inc.pct / 100; return s; }   /* likely 보너스는 페이롤에 포함 */
function incSeason() {   /* 시즌 수상 확정(awvHonors) 뒤: 달성한 보너스 지급 — 우리 구단은 재정 원장(지출 '수상 보너스')에, 소식 */
  for (const t in G.teams) for (const p of G.teams[t]) { if (!incValid(p)) { if (p.inc && p.inc.end < G.year) delete p.inc; continue; } if (!incGot(p, p.inc.k, G.year)) continue;
    const amt = Math.round(p.sal * p.inc.pct / 100 * 1000) / 1000; (p.inc.paid = p.inc.paid || []).push(G.year);
    if (+t === G.user) { const f = typeof ensureFin === 'function' ? ensureFin() : null; if (f) { f.cur.inc = (f.cur.inc || 0) + amt; if (typeof finLog === 'function') finLog('inc', `수상 보너스 ${p.name} ${INC_KO[p.inc.k]} ${fmt(amt)}`, -amt); } }
    say(`[계약] ${p.name}(${ABBR[+t]}) 수상 보너스 달성 — ${INC_KO[p.inc.k]} ${fmt(amt)}`, +t === G.user ? 'hot' : 'news'); }
}
