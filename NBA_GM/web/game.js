'use strict';
/* 게임 흐름: 달력·진행·소식함 결정·GM 조작·저장. engine.js 이후에 로드. */
const clampN = (x, a, b) => Math.min(b, Math.max(a, x));
const me = () => G.user;
const teamName = t => TEAMS[t][1];
const estLabel = (p, t = G.year) => { if (!(p.sal > 0)) return null; const d = value(p, t, p.est) - p.sal, cap = P.CAP * price(t);
  if (d >= Math.max(.25 * p.sal, .01 * cap)) return '혜자'; if (p.years >= 2 && d <= -Math.max(.4 * p.sal, .03 * cap)) return '독약'; if (d <= -Math.max(.15 * p.sal, .01 * cap)) return '악성'; return '적정'; };
const tvEst = p => tradeValue(Object.assign({}, p, { ovr: p.est, peak: p.est + Math.max(0, 24 - p.age) * 1.2 }), G.year);   // 관측값만 (실제 잠재 미사용)
/* 화면 OVR 눈금(2K식) — 내부 OVR(엔진·경제·성장이 쓰는 값)은 그대로 두고, 보여 줄 때만 2K26 눈금으로 옮긴다.
   시즌 1 실제 리그(투웨이 제외 440명)의 공개 추정 OVR 순위 r번째 값 → 같은 순위의 2K26 OVR(상위 100명: NBA 2K26 공식 Top 100,
   101위 아래: 2K26 출시 로스터 4팀(PHX·UTA·BKN·BOS) 80 이하 57명의 분포를 같은 분위로)로 만든 고정 단조 표. 해마다 다시 순위를 매기지 않으므로
   상한 인원 제한이 없다: 내부 OVR이 오르면 화면 값도 오른다. 끝 구간 밖은 기울기 1(위)·0.67(아래) 연장, 화면 범위 25~99.
   결과(시즌 1): 1위 98 · 10위 93 · 24위 90 · 50위 85 · 100위 80 · 90+ 24명 · 85+ 52명(2K26 Top 100: 98 · 93 · 90 · 85 · 81, 90+ 24 · 85+ 52). */
const O2K = [[64.2, 67.6], [66.9, 69.6], [70.1, 71.3], [72.2, 72.3], [73.8, 73.5], [75.4, 75.0], [77.4, 77.3], [78.2, 78.8], [79.2, 80.5], [80.3, 81.7], [81.2, 82.7], [82.2, 84.6], [83.4, 86.3], [84.3, 87.8], [85.4, 89.6], [87.9, 92.4], [88.9, 93.4], [91.7, 94.8], [94.7, 97.7]];
function o2k(x) { const K = O2K, n = K.length; let y;
  if (x >= K[n - 1][0]) y = K[n - 1][1] + (x - K[n - 1][0]);
  else if (x <= K[0][0]) y = K[0][1] + (x - K[0][0]) * (K[1][1] - K[0][1]) / (K[1][0] - K[0][0]);
  else { let i = 1; while (K[i][0] < x) i++; const [x0, y0] = K[i - 1], [x1, y1] = K[i]; y = y0 + (y1 - y0) * (x - x0) / (x1 - x0); }
  return Math.max(25, Math.min(99, y)); }
const o2kR = x => Math.round(o2k(x));
const o2kSig = (x, s) => Math.max(0, Math.round((o2k(x + s) - o2k(x - s)) / 2));   /* 화면 눈금의 ± 폭 */
/* 등급 표시(2026-12-14, 사용자 요청 "능력치 숫자로 x 등급으로 표시(불확실성)"): 화면에는 OVR·세부 능력치를 숫자 대신 등급과 범위로 보여 준다.
   내부 OVR·능력치·공개 추정(est)은 그대로 — 엔진·AI·경제는 이전과 같은 값을 쓴다(결과·밸런스 불변). 보여 주는 값만 바뀐다.
   등급 눈금(화면 2K식 값 기준): A+ 95 · A 90 · A- 86 · B+ 82 · B 78 · B- 74 · C+ 70 · C 66 · C- 62 · D+ 58 · D 54 · D- 50 · 그 아래 F.
   OVR로는 A+ 리그 최상위 몇 명 · A 올스타급 · A-/B+ 주전 · B/B- 로테이션 · C 벤치 끝.
   불확실성(1 표준편차, 내부 OVR 단위):
   - 드래프트 후보(팀 없음·지명 전): 스카우트 종합 평가의 폭 sdN(scouting.js — 보고서 수·관찰 경기·파견·워크아웃·엇갈림이 반영).
   - 리그 선수: 공개 추정 오차 0.8 + 2.2·e^(−누적 출전분/2000)(engine.js grow와 같은 식). 신인·출전 적은 선수는 넓고, 오래 뛴 선수는 좁다.
   - 우리 선수: 코치진이 매일 보므로 공개 추정과 숨은 실제 값의 가운데를 보고(관측 오차 절반), 폭도 절반.
   표시 계산은 해시·결정적 — 주 난수 미사용. */
const GR_T = [[95, 'A+'], [90, 'A'], [86, 'A-'], [82, 'B+'], [78, 'B'], [74, 'B-'], [70, 'C+'], [66, 'C'], [62, 'C-'], [58, 'D+'], [54, 'D'], [50, 'D-']];
function grL(v) { for (const [t, l] of GR_T) if (v >= t - .5) return l; return 'F'; }   /* 화면 값(25~99) → 등급 */
const grR = (lo, hi) => { const a = grL(Math.min(lo, hi)), b = grL(Math.max(lo, hi)); return a === b ? a : `${a}~${b}`; };
const grCls = l => l[0] === 'A' ? 'good' : l[0] === 'F' || l[0] === 'D' ? 'dim' : '';
const isOwnObs = p => !!(G && p && p.team != null && p.team === G.user);
const obsMin = p => (p.cmin != null ? p.cmin : (p.real && p.real.mp) || 0);
function obsSd(p) {   /* 우리 추정의 1 표준편차(내부 OVR 단위) */
  if (p.team == null && p.tc != null && p.sdN != null && !obsMin(p)) return Math.max(.6, p.sdN);
  const s = .8 + 2.2 * Math.exp(-obsMin(p) / 2000); return isOwnObs(p) ? s * .5 : s;
}
function obsV(p) { const e = p.est != null ? p.est : p.ovr; return isOwnObs(p) ? e + .5 * (p.ovr - e) : e; }   /* 화면 중심값(내부 단위) */
function ovrShow(p) { return grL(o2k(obsV(p))); }   /* 목록·문장용: 가운데 등급 */
const obsWho = p => isOwnObs(p) ? '코치진 평가' : p.team == null && p.tc != null && !obsMin(p) ? '스카우트 종합' : obsMin(p) < 1500 ? '표본 적은 추정' : '공개 추정';   /* 범위의 근거(말) */
const grRng = (x, s) => grR(o2k(x - s), o2k(x + s));   /* 추정치 x ± s(내부 단위) → 등급 범위 */
/* 선수 카드 시즌 기록(2026-12-14): 시즌 끝(labelsAndHist) p.hist 항목 뒤에 붙인다 — [5] 그 시즌 화면 평가 중심값(obsV) · [6] 폭(obsSd) · [7] 정규시즌 줄 · [8] 플레이오프 줄.
   줄 = [경기, 분, 득점, 리바, 어시, 스틸, 블록, 턴오버, 야투 성공, 시도, 3점 성공, 시도, 자유투 성공, 시도](합계). 표시 전용 — 엔진·AI는 읽지 않는다(cba birdN은 항목 수만 센다). */
const HX_F = ['g', 'min', 'pts', 'reb', 'ast', 'stl', 'blk', 'tov', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'gs'];   /* gs(선발 출전)는 2026-12-18 추가 — 예전 기록은 14칸 */
const hxLine = z => z && z.g ? HX_F.map(f => Math.round(z[f] || 0)) : null;   /* 저장 크기: 선수-시즌당 약 60바이트 */
function histX(p) {
  let po = null; if (p.ps) { const z = {}; for (const r of p.ps) if (r) for (const f of HX_F) z[f] = (z[f] || 0) + (r[f] || 0); po = hxLine(z); }
  return [+obsV(p).toFixed(1), +obsSd(p).toFixed(2), hxLine(p.ss), po, typeof atHistX === 'function' ? atHistX(p) : null];   /* [9] 그 시즌 WS·VORP·MVP 점유율·팀 내 WS 비중(역대 순위, 2026-12-19) */
}
const ceilShow = p => grRng(p.estCeil, p.sdC != null ? p.sdC : p.sig * (p.m || 1));

// ── 소식함 ──
function addMsg(m) {
  const msg = Object.assign({ id: ++G.iid, d: dateStr(), st: 'new', kind: 'info', crit: false, opts: null, def: null, data: {}, due: null }, m);
  if (msg.opts && G.easy && !msg.crit) { msg.st = 'done'; msg.res = '비서가 기본안 처리: ' + msg.opts.find(o => o.k === msg.def).l; resolveEffect(msg, msg.def, true); }
  G.inbox.unshift(msg); if (G.inbox.length > 250) G.inbox.pop(); return msg;
}
const pendingDecisions = () => G.inbox.filter(m => m.opts && m.st !== 'done');
const critPending = () => pendingDecisions().filter(m => m.crit);
function resolve(id, key) { const m = G.inbox.find(x => x.id === id); if (!m || m.st === 'done') return; m.st = 'done'; m.res = m.opts.find(o => o.k === key).l; resolveEffect(m, key, false); }
function resolveEffect(m, key, auto) {
  const M = G.metrics, d = m.data, p = d.pid ? findPlayer(d.pid) : null;
  if (m.type === 'gm_renew') { careerRenew(key, m); return; }
  if (m.type === 'gm_offer') { if (key === 'yes') { const r = careerAccept(d.t); m.res = r.ok ? m.res : '처리 실패: ' + r.msg; } else { const o = G.career.offers.find(x => x.t === d.t && x.st === 'open'); if (o) o.st = 'declined'; } return; }
  if (m.type === 'owner_invite') { if (key === 'yes') { M.owner += 3; M.fan += 1; } else { M.owner -= 1; } }
  else if (m.type === 'coach_req' && p) { if (key === 'yes') { p.roleBoost = (p.roleBoost || 0) + uni(.3, 1); p.mood = Math.min(100, p.mood + 12); M.owner += 1; } else { p.mood -= 5; } }
  else if (m.type === 'meeting' && p) { if (key === 'meet') p.mood = Math.min(100, p.mood + 12); else if (key === 'coach') { p.mood = Math.min(100, p.mood + 6); p.roleBoost = (p.roleBoost || 0) + .4; } else p.mood -= 14; }
  else if (m.type === 'ext' && p) { if (key === 'later') { p.mood -= 4; p.flag.includes('ext_later') || p.flag.push('ext_later'); } else if (key === 'cheap') { /* 협상은 모달에서 */ } }
  else if (m.type === 'trade_prop') { if (key === 'yes') { const r = typeof execTradeAB === 'function' && G.picks ? execTradeAB(me(), d.t, d.give, d.get, d.gp || [], d.tp || [], 'user') : executeTrade(me(), d.give, d.t, d.get, true); m.res = r.ok ? '수락 — 트레이드 성사' : '수락 시도 실패: ' + r.msg; } }
  else if (m.type === 'waiver' && typeof wvUserAns === 'function') wvUserAns(m, key);
  else if (m.type === 'stash_opt') { if (key === 'stash') stashByMsg(m); }
  else if (m.type === 'treq' && typeof trqUserAns === 'function') trqUserAns(m, key);
  else if ((m.type === 'slot_cap' || m.type === 'holdout') && typeof slotByMsg === 'function') slotByMsg(m, key);
  else if (m.type === 'rfa_match' && typeof rfaMatchByMsg === 'function') rfaMatchByMsg(m, key);
  else if (m.type === 'rk_opt' && typeof rkOptByMsg === 'function') rkOptByMsg(m, key);
  else if (m.type && m.type.startsWith('lg_') && typeof lgByMsg === 'function') lgByMsg(m, key);
  else if (m.type === 'guar_disp' && typeof ng2ByMsg === 'function') ng2ByMsg(m, key);
  else if (m.type === 'interview') { if (d.kind === 'draft' && key !== 'do') M.media = clampN(M.media - 1, 0, 100); if (d.kind === 'contra' && key !== 'do') { M.media = clampN(M.media - 3, 0, 100); const s = (G.pubSay || []).find(x => x.id === d.sid); if (s) { s.ans = '답변 회피'; if (s.rep && typeof rmRelAdd === 'function') rmRelAdd(s.rep, -4, '기자회견 불응'); } say('[언론] 단장, 발언 번복 질문에 답변 회피', 'news'); } /* 참여한 인터뷰는 모달에서 이미 반영 */ }
  else if (m.type === 'tw_exp' && typeof twExpDecide === 'function') twExpDecide(m, key);
  else if (m.type === 'td_exp' && typeof tdDecide === 'function') tdDecide(m, key);
  else if (m.type === 'camp_inj' && typeof campInjDecide === 'function') campInjDecide(m, key);
  else if (m.type === 'stf_ret' && typeof stfRetDecide === 'function') stfRetDecide(m, key);
  else if (m.type === 'sg' && typeof sgDecide === 'function') sgDecide(m, key);
  else if (m.type === 'stf_exp' && typeof stfExpDecide === 'function') stfExpDecide(m, key);
  else if (m.type === 'coach_hot' && typeof coachHotDecide === 'function') coachHotDecide(m, key);
  else if (m.type === 'chem_clash' && typeof chemClashDecide === 'function') chemClashDecide(m, key);
  else if (m.type === 'rest' && typeof rlDecide === 'function') rlDecide(m, key);
  else if ((m.type === 'deal_reply' || m.type === 'fa_reply') && typeof waitDecide === 'function') waitDecide(m, key);
  else if (m.type === 'smax' && typeof smaxByMsg === 'function') smaxByMsg(m, key);
  else if (m.type === 'scout_ren') { const c = G.scouts.find(x => x.id === d.sid); if (c) { if (key === 'renew') { c.years = 2; } else { G.scouts = G.scouts.filter(x => x !== c); refreshScoutEst(); } } }
}


// ── 스카우트팀 ──
const REGIONS = ['고교·프렙', '대학', '유럽', '아시아·기타'], SCOUT_MAX = 4, SCOUT_BUDGET = 4.5;
const regOf = p => p.pros ? p.pros.reg : p.overseas ? (p.id % 3 === 0 ? '아시아·기타' : '유럽') : (p.age <= 18 ? '고교·프렙' : '대학');
function regMult(reg) { if (!G || !G.scouts) return 1; let s = 0; for (const c of G.scouts) if (c.reg === reg) s += c.grade; return s > 0 ? 1 / (1 + .16 * s) : 1.25; }
const scoutBudget = () => (typeof ownerScout === 'function' && ownerScout()) || SCOUT_BUDGET;
const scoutSal = g => Math.round((.35 + .3 * g) * 100) / 100;
function newScout(grade) { const g = grade || (wpick([1, 2, 3, 4, 5], [.25, .3, .25, .15, .05])); return { id: ++G.iid + 100000, name: mkName(), grade: g, sal: scoutSal(g), years: 1 + Math.floor(rnd() * 3), reg: null }; }
function genScoutPool() { G.scoutPool = [...Array(6)].map(() => newScout()); }
function ensureScouts() { if (G.scouts) { if (typeof ensureScoutTraits === 'function') ensureScoutTraits(); return; } G.scouts = [newScout(3), newScout(2), newScout(2)]; G.scouts[0].reg = '대학'; G.scouts[1].reg = '유럽'; G.scouts[2].reg = '대학'; genScoutPool(); if (typeof ensureScoutTraits === 'function') ensureScoutTraits(); }
const scoutCost = () => G.scouts.reduce((a, c) => a + c.sal, 0);
function refreshScoutEst() { const cls = G.draft && G.phase === 'draft' ? G.draft.cls : G.scout; if (cls) refineScout(cls, G.scoutT || 1); }
function hireScout(id) { const c = G.scoutPool.find(x => x.id === id); if (!c) return { ok: false, msg: '후보가 없습니다.' };
  if (G.scouts.length >= SCOUT_MAX) return { ok: false, msg: `정원(${SCOUT_MAX}명)이 가득 찼습니다.` };
  const sb = scoutBudget(), tsp = typeof ownerTripSp === 'function' ? ownerTripSp() : 0;
  if (scoutCost() + c.sal + tsp > sb + 1e-9) return { ok: false, msg: `스카우트 운영 예산(${fmt(sb)}, 인건비+파견비)을 넘습니다. 구단주 면담에서 증액을 요청할 수 있습니다.` };
  G.scoutPool = G.scoutPool.filter(x => x !== c); G.scouts.push(c); return { ok: true, msg: `${c.name} 영입 — 담당 지역을 배정하세요.` }; }
function fireScout(id) { const c = G.scouts.find(x => x.id === id); if (!c) return { ok: false, msg: '' }; G.scouts = G.scouts.filter(x => x !== c); refreshScoutEst(); return { ok: true, msg: `${c.name} 계약 해지` }; }
function assignScout(id, reg) { const c = G.scouts.find(x => x.id === id); if (!c) return; c.reg = reg || null; refreshScoutEst(); }
const uncoveredRegions = () => REGIONS.filter(r => !G.scouts.some(c => c.reg === r));
function scoutRegionStats() { const cls = (G.draft && G.phase === 'draft' ? G.draft.cls : G.scout) || []; return REGIONS.map(r => { const L = cls.filter(p => !p.drafted && regOf(p) === r), top = L.filter(p => p.board <= 40 || cls.indexOf(p) < 40); const err = L.length ? L.reduce((a, p) => a + p.sig * .6 * p.m, 0) / L.length : 0; return { r, n: L.length, top: top.length, err, sc: G.scouts.filter(c => c.reg === r) }; }); }
function scoutOffseason() {   // 계약 만료 처리 + 후보 풀 갱신
  if (typeof scoutSeason === 'function') scoutSeason(); for (const c of G.scouts) c.years--; const ex = G.scouts.filter(c => c.years <= 0);
  for (const c of ex) addMsg({ from: '스카우트팀', type: 'scout_ren', title: `스카우트 ${c.name} 계약 만료`, body: `${c.name}(등급 ${c.grade}, ${c.reg || '미배치'})의 계약이 끝났습니다. 연봉 $${c.sal}M으로 2년 재계약하시겠습니까?`, opts: [{ k: 'renew', l: '재계약' }, { k: 'go', l: '놓아준다' }], def: 'renew', data: { sid: c.id } });
  genScoutPool(); if (typeof ensureScoutTraits === 'function') ensureScoutTraits(); }
function scoutAlert() { const u = uncoveredRegions(); if (u.length) addMsg({ from: '스카우트팀', title: '스카우트 빈자리: 담당 없는 지역', body: `담당 스카우트가 없는 지역: ${u.join(', ')}.\n미담당 지역 후보는 추정 오차가 25% 커집니다. 스카우트 > 스카우트팀에서 배치·영입하세요. (정원 ${SCOUT_MAX}명 · 예산 $${SCOUT_BUDGET}M)` }); }

// ── 목표/지표 ──
function setGoal() {
  const r = [...Array(30).keys()].map(t => [t, teamRating(t)]).sort((a, b) => b[1] - a[1]).findIndex(x => x[0] === me()) + 1;
  const wins = Math.round(62 - (r - 1) * 1.3);
  G.goal = { rank: r, wins, txt: r <= 4 ? `우승 도전 · ${wins}승 이상, 컨퍼런스 파이널 진출` : r <= 14 ? `플레이오프 진출 · ${wins}승 이상` : `재건 · ${Math.max(20, wins)}승 이상, 유망주 육성`, po: r <= 14 };
}
function evalSeason(res) {
  const M = G.metrics, g = G.goal, W = res.W, diff = W - g.wins; let o = clampN(diff * .5, -10, 10), f = clampN(diff * .4, -8, 8);
  if (res.champ) { o += 15; f += 10; } else if (res.round >= 2) o += 6; else if (res.po) o += g.po ? 2 : 4; else if (g.po) o -= 4;
  M.owner = clampN(M.owner + o, 0, 100); M.fan = clampN(M.fan + f, 0, 100); M.media = clampN(M.media + f * .6, 0, 100); res.dOwner = o;
  if (M.owner < 20) { G.over = true; }
}

// ── 단계 전환 ──
function previewLeague(seed, mode = 'real') { if (mode === 'real' && typeof newRealLeague === 'function') newRealLeague(seed, null); else newLeague(seed, null); G.phase = 'pre'; G.t = 0; return G; }
function startGame(user, seed) {
  if (!G || G.user != null || G.inbox.length) newLeague(seed, user); G.user = user; G.v = G_VER; ensureGid(); G.phase = 'pre'; G.t = 0; setGoal();
  ensureScouts(); refreshScoutEst(); if (typeof ensureTalk === 'function') ensureTalk(); if (typeof ensureOwner === 'function') ensureOwner(); if (typeof ensureFin === 'function') ensureFin(); if (typeof ensurePicks === 'function') ensurePicks(); if (typeof ensureTW === 'function') ensureTW(); const gs = G.goal;
  addMsg({ from: '구단주실', title: '구단주 서신', body: `GM님, 취임을 축하합니다. 이번 시즌 목표는 [${gs.txt}] 입니다. 결과와 약속, 지출을 모두 지켜보겠습니다. 믿음이 무너지면 자리를 지키기 어렵습니다.\n\n수익·팬 여론·성적, 어느 하나만 보지 말고 균형을 맞춰 주세요.`, kind: 'letter' });
  addMsg({ from: '비서 한소라', title: '취임을 축하드립니다', body: '홈 화면의 「이번 시즌 할 일」부터 확인해 주세요. 어렵다면 「쉬운 진행」을 켜 두시면 연봉·재계약·일상 결정은 제가 맡겠습니다. 큰 결정(연장 협상, 인터뷰)은 꼭 여쭙겠습니다.' });
  const tm = G.teams[me()].slice().sort((a, b) => b.est - a.est);
  scoutAlert();
  addMsg({ from: '스카우트팀', title: `${seasonLabel()} 드래프트 클래스 개요`, body: `이번 클래스 후보 ${G.scout.length}명을 1차 평가했습니다. 추정치는 시즌이 진행될수록 정확해집니다. 스카우트 화면에서 확인하세요.` });
  addMsg({ from: '홍보팀', type: 'interview', title: '[인터뷰 요청] 시즌 전망', body: '지역 매체가 시즌 전망 인터뷰를 요청했습니다. 답변에 따라 팬 여론·언론·구단주 신뢰가 달라집니다.', opts: [{ k: 'do', l: '인터뷰 참여' }, { k: 'no', l: '정중히 거절' }], def: 'no', crit: true, data: { kind: 'preview' } });
  say(`${teamName(me())} GM으로 취임`);
}
function ratingEst(t) { return 70 + G.teams[t].reduce((a, p) => a + ((typeof freshRight === 'function' && freshRight(p) && typeof aiView === 'function' ? aiView(t, p).est : p.est) - 70) * p.mpg, 0) / 240; }   // 드래프트 당일 방금 지명한 신인은 그 팀 자체 관측(우리 스카우트 추정 아님)
function aiRosterFloor() {   // 개막: AI 구단 로스터가 15명을 넘으면 정리하고, 14명 미만이면(룰_팀운영 §34 최소 14명) FA를 최저 연봉 1년으로 채운다(프리시즌 재정 정리·캠프·거래로 빈 자리). 난수 미사용
  const k = price(G.year);
  for (let t = 0; t < 30; t++) { if (t === G.user) continue; const R = G.teams[t]; let n = 0;
    while (R.length > 15 && typeof cutPlayer === 'function') {   // 정규 로스터 최대 15명(§34) — 실제 데이터가 거래·계약 시점 차이로 16명인 팀도 개막 전 정리. 1라운드 신인 제외, 추정 OVR 낮고 남은 연봉 적은 선수부터
      const c = R.filter(p => !(p.rookie && p.pick && p.pick <= 30)).sort((a, b) => (a.est + a.sal * Math.max(1, a.years) * .05) - (b.est + b.sal * Math.max(1, b.years) * .05))[0]; if (!c) break;
      cutPlayer(t, c, { kind: 'cut' }); say(`[로스터] ${teamName(t)}, 개막 전 15명 정리 — ${c.name} 방출`); }
    while (R.length < 14) { const c = G.fa.filter(p => p.age < 35 && !p.slHold).sort((a, b) => b.est - a.est)[0]; if (!c) break;
      G.fa.splice(G.fa.indexOf(c), 1); Object.assign(c, { team: t, sal: minHit(c, G.year, 1), years: 1, sched: null, opt: null, ext: null }); R.push(c); if (typeof markFA === 'function') markFA(c, t); n++; }
    if (n) { assignRoles(t); say(`[로스터] ${teamName(t)}, 개막 전 최저 연봉 계약 ${n}명으로 로스터 14명 충족`); } }
}
function startReg() {
  if (G.fam && G.fam.open && !(typeof lbLocked === 'function' && lbLocked()) && typeof faClose === 'function') { const F = G.fam, was = F.inst; F.inst = true; faRunAll(F.y, 2); F.inst = was; faClose(true); }   /* 비시즌 직장 폐쇄가 프리시즌 중에 풀려 짧게 열렸던 FA 시장 닫기 */
  for (let t = 0; t < 30; t++) for (const p of G.teams[t]) { if (p.ng2) p.ng2 = false; p.campFight = false; }   /* 개막과 함께 2라운드 비보장 계약은 보장으로 전환 */
  if (typeof campFinal === 'function') campFinal();
  if (typeof e10Finalize === 'function') e10Finalize();
  aiRosterFloor(); if (typeof floorFill === 'function') for (let t = 0; t < 30; t++) floorFill(t);
  if (typeof kickSeason === 'function') kickSeason();   /* 트레이드 키커: 바뀐 계약 정리·AI 새 계약 키커(cdetail.js) */
  G.S = newSeason(); injCarryIn(G.S); G.S.roles = beginSeason(); G.phase = 'reg'; G.userLog = []; G.flags.deadlinePassed = false; if (typeof campReg === 'function') campReg(); if (typeof stfSeasonStart === 'function') stfSeasonStart(G.S); if (typeof cbaSeasonStart === 'function') cbaSeasonStart(); if (typeof floorOpen === 'function') floorOpen(); if (typeof slotHoldoutEnd === 'function') slotHoldoutEnd(); if (typeof cupSetup === 'function') cupSetup(G.S); if (typeof lgSeasonStart === 'function') lgSeasonStart();
  addMsg({ from: '구단주실', title: `${seasonLabel()} 시즌 개막`, body: '개막했습니다. 목표 달성을 기대합니다.' }); say(`${seasonLabel()} 시즌 개막!`, 'hot');
}
function endReg() {
  const S = G.S; for (const t in G.teams) for (const p of G.teams[t]) { if (p.ss && p.ss.g >= 10) { p.ppg = p.ss.pts / p.ss.g; p.mpg = p.ss.min / p.ss.g; } }
  if (typeof frzSeason === 'function' && G.picks) frzSeason();   // 동결 픽: 정규시즌 종료 시점 2차 에이프런 판정(picks.js)
  if (typeof trqSeasonEnd === 'function') trqSeasonEnd();
  if (typeof awvVote === 'function') awvVote(); G.po = playoffsAll(); G.phase = 'po'; G.t = 0; G.poShown = 0; if (typeof wkAIPlan === 'function') wkAIPlan();   // AI 구단 개인 워크아웃 일정(workout.js)
  if (G.user == null) return;
  const st = standings(conf(me())), rk = st.indexOf(me()) + 1; say(`정규시즌 종료 — 우리 팀 ${S.rec[me()][0]}승 ${S.rec[me()][1]}패 (컨퍼런스 ${rk}위)`, 'hot'); if (rk >= 7 && rk <= 10) say(rk <= 8 ? `플레이인 토너먼트 ${rk}위 — 7-8위전에서 이기면 7번 시드, 지면 한 번 더 기회` : `플레이인 토너먼트 ${rk}위 — 9-10위전에서 지면 탈락, 이기면 8번 시드 결정전`, 'hot');
}
function finishSeasonIdle() {   // 무직(휴식) 시즌 말: 리그 기록·AI 정산·드래프트 준비만(우리 구단 평가 없음)
  const S = G.S, po = G.po, aw = awards(); G.awardsLast = aw; G.awardsLine = awardsLine(aw); if (typeof honorsSeason === 'function') honorsSeason(aw); G.champs.push({ y: seasonLabel(), t: po.champ });
  const wins = {}; for (let t = 0; t < 30; t++) wins[t] = S.rec[t][0]; G.labelsLast = labelsAndHist(wins); if (typeof finAIRest === 'function') finAIRest();
  say(`🏆 ${seasonLabel()} 우승: ${teamName(po.champ)}`, 'hot'); refineScout(G.scout, .6); draftSetup(G.scout); G.scout = null; G.phase = 'draft'; G.t = 0; if (typeof smkSetup === 'function') smkSetup(); if (typeof curPickSync === 'function') curPickSync(); if (typeof cmbEnsure === 'function') cmbEnsure(); if (typeof wkFlush === 'function') wkFlush();
  if (typeof careerSeasonEnd === 'function') careerSeasonEnd(null);
}
/* 새 게임 시작(엔진 진입점, 2026-12-15): 화면이든 화면 없는 실행기(sim_node.js)든 이 함수 하나로 같은 게임을 만든다.
   코치진(ensureStaff)·팀 케미(ensureChem)를 여기서 만든다 — 예전엔 홈·스태프 화면을 처음 그린 시점에 만들어져(코치진 추첨이 그때의 난수 상태를 씀)
   화면을 언제 열었는지에 따라 코치진이 달라졌다. 테스트가 쓰는 startGame 단독 호출은 그대로(기존 결과 유지). */
function newGame(user, seed, mode) {
  startGame(user, seed); if (typeof careerInit === 'function') careerInit(mode || 'fixed');
  if (typeof ensureStaff === 'function') ensureStaff(); if (typeof ensureChem === 'function') ensureChem(); return G;
}
function poReveal() {
  const po = G.po;
  if (po.mode === 'day') {   // 경기별 진행: 하루에 진행 중인 시리즈마다 1경기
    const r = po.ran, done = poPlayDay(); if (done === 'pause') return 'pause'; G.t = po.day; if (typeof lotTick === 'function') lotTick(); for (const s of done) say(`[${po.rounds[s.round]}] ${ABBR[s.w]} def. ${ABBR[s.l]} ${s.x}-${s.y}`, s.w === me() || s.l === me() ? 'hot' : 'news');
    if (typeof awvTick === 'function') awvTick(); if (typeof lgHofTick === 'function') lgHofTick(); if (po.ran > r) { G.poShown = po.ran; if (r === 3 && po.fmvp) say(`🏅 파이널 MVP: ${po.fmvp.n} (${ABBR[po.fmvp.t]}) — 파이널 평균 ${(po.fmvp.pts / po.fmvp.g).toFixed(1)}점 ${(po.fmvp.reb / po.fmvp.g).toFixed(1)}리바 ${(po.fmvp.ast / po.fmvp.g).toFixed(1)}어시`, 'hot'); if (po.ran >= 4) finishSeason(); }
    return; }
  const r = G.poShown; if (typeof poRound === 'function') poRound(r); const names = po.rounds[r];
  for (const s of po.series.filter(x => x.round === r)) say(`[${names}] ${ABBR[s.w]} def. ${ABBR[s.l]} ${s.x}-${s.y}`, s.w === me() || s.l === me() ? 'hot' : 'news');
  if (r === 3 && po.fmvp) say(`🏅 파이널 MVP: ${po.fmvp.n} (${ABBR[po.fmvp.t]}) — 파이널 평균 ${(po.fmvp.pts / po.fmvp.g).toFixed(1)}점 ${(po.fmvp.reb / po.fmvp.g).toFixed(1)}리바 ${(po.fmvp.ast / po.fmvp.g).toFixed(1)}어시`, 'hot');
  G.poShown++; G.t = G.poShown; if (typeof awvTick === 'function') awvTick(G.poShown >= 4); if (typeof lgHofTick === 'function') lgHofTick(); if (typeof lotTick === 'function') lotTick(); if (G.poShown >= 4) finishSeason();
}
function finishSeason() {
  if (G.user == null) { finishSeasonIdle(); return; }
  const S = G.S, po = G.po, W = S.rec[me()][0], L = S.rec[me()][1];
  let round = -1, made = po.seeds.E.includes(me()) || po.seeds.W.includes(me()); if (made) { round = 0; for (const s of po.series) if (s.w === me()) round = Math.max(round, s.round + 1); }
  const champ = po.champ === me(); const aw = awards(); G.awardsLast = aw; G.awardsLine = awardsLine(aw); if (typeof honorsSeason === 'function') honorsSeason(aw);
  const res = { year: G.year, t: me(), label: seasonLabel(), W, L, po: made, round, champ, champTeam: po.champ, goal: G.goal.txt, goalWins: G.goal.wins, aw };
  evalSeason(res); if (typeof ownerEval === 'function') ownerEval(res); if (typeof finClose === 'function') finClose(res); G.hist.push(res); G.champs.push({ y: seasonLabel(), t: po.champ });
  const wins = {}; for (let t = 0; t < 30; t++) wins[t] = S.rec[t][0];
  G.labelsLast = labelsAndHist(wins); if (typeof atSeasonEnd === 'function') atSeasonEnd(); G.rosterAtEnd = G.teams[me()].map(p => p.id);
  say(`🏆 ${seasonLabel()} 우승: ${teamName(po.champ)}`, 'hot');
  const r1 = champ ? '우승' : round < 0 ? '플레이오프 탈락(진출 실패)' : ['1라운드 탈락', '2라운드 탈락', '컨퍼런스 파이널 탈락', '파이널 준우승'][Math.min(3, round)];
  addMsg({ from: '구단주실', title: `${seasonLabel()} 시즌 평가`, body: `성적 ${W}승 ${L}패 · ${r1}\n목표: ${G.goal.txt}\n구단주 반응: 신임이 ${dWords(res.dOwner)} — ${ownerWords(G.metrics.owner)}.` });
  if (G.over) { say('구단주가 GM 교체를 결정했습니다.', 'hot'); }
  if (typeof gmWarnSeason === 'function') gmWarnSeason(res);
  refineScout(G.scout, .6); draftSetup(G.scout); G.scout = null; G.phase = 'draft'; G.t = 0; if (typeof smkSetup === 'function') smkSetup(); if (typeof curPickSync === 'function') curPickSync(); if (typeof cmbEnsure === 'function') cmbEnsure(); if (typeof wkFlush === 'function') wkFlush();
  if (typeof careerSeasonEnd === 'function') careerSeasonEnd(res);
  addMsg({ from: '스카우트팀', title: '신인 드래프트가 열립니다', body: `우리 팀 지명 순번: ${G.draft.seq.map((t, i) => t === me() ? (i + 1) + '번' + (G.draft.via && G.draft.via[i] != null ? `(${ABBR[G.draft.via[i]]}에서 받은 픽)` : '') : null).filter(Boolean).join(', ') || '없음'}.${G.draft.pickEv && G.draft.pickEv.length ? '\n\n지명권 정산:\n' + G.draft.pickEv.join('\n') : ''}\n영입·계약 > 신인 드래프트에서 드래프트룸을 여세요.` });
}
function draftStepAI() {   // 우리 차례 전까지 AI 지명. 우리 차례면 false
  if (typeof careerDraftStart === 'function') careerDraftStart();
  const d = G.draft; while (d.i < 60) { if (d.seq[d.i] === me()) return false; aiPickAt(d.i); } return true;
}
function draftUserPick(id) {
  if (typeof careerDraftStart === 'function') careerDraftStart();
  const d = G.draft; if (d.i >= 60 || d.seq[d.i] !== me()) return false; const p = d.cls.find(x => x.id === id && !x.drafted); if (!p) return false; draftApply(d.i, p); if (typeof dtRightsUser === 'function') dtRightsUser(d.i, p); d.i++; return true;
}
function draftRecommend() { const rem = G.draft.cls.filter(x => !x.drafted); return rem.slice().sort((a, b) => (.5 * b.estCeil + .5 * b.est) - (.5 * a.estCeil + .5 * a.est))[0]; }
function draftFinish() {
  if (typeof smkWrap === 'function') smkWrap();
  if (typeof dhSnap === 'function') dhSnap(); if (typeof scoutPurge === 'function') scoutPurge(); if (typeof draftSummary === 'function') draftSummary(); if (typeof pressRoundup === 'function') pressRoundup(); if (typeof dhRefresh === 'function') dhRefresh(); draftEnd(); if (typeof lbExpiry === 'function') lbExpiry(); offseasonRest(); if (typeof dhArchive === 'function') dhArchive(); G.year++; if (typeof capNews === 'function') capNews(); if (typeof wkEnd === 'function') wkEnd(); G.phase = 'off'; G.t = 0; G.draft.done = true; if (typeof dtCloseDraft === 'function') dtCloseDraft(); if (typeof slSetup === 'function') slSetup(); if (typeof cbaOffseason === 'function') cbaOffseason(); if (typeof trqRoll === 'function' && G.picks) trqRoll('off');   /* 트레이드 요청: FA 개장 무렵(market.js) */
  if (G.user == null) return;   /* 무직(휴식) 시즌: 우리 구단 안내 없음 */
  const rk = G.teams[me()].filter(p => p.draftYear === G.year - 1 && p.pick);
  addMsg({ from: '운영팀', title: '드래프트 종료 · 오프시즌 시작', body: `우리 팀 신인: ${rk.map(p => `${p.name}(${p.pick}순위)`).join(', ') || '없음'}\n재계약 대기 선수: ${G.pending.map(p => p.name).join(', ') || '없음'}\n7월 FA 시장이 열렸습니다. 다른 구단은 오늘부터 제안을 내고, 선수들은 며칠 비교해 정합니다(우리 재계약 대상도 마찬가지). 시장은 프리시즌 시작과 함께 닫힙니다. 영입·계약 화면에서 살펴보세요.` });
}
function startPre() {
  if (typeof slFinishAll === 'function') slFinishAll(); if (typeof faClose === 'function' && !(typeof lbLocked === 'function' && lbLocked())) faClose();   /* 직장 폐쇄 중이면 FA 시장은 풀릴 때까지 닫지 않는다(labor.js) */   /* FA 시장 닫기·로스터 정리·AI 연장 계획(famkt.js) */
  G.phase = 'pre'; G.t = 0; if (typeof trqExpire === 'function') trqExpire(); if (typeof chemSeason === 'function') chemSeason(); G.scout = makeClass(G.year); if (typeof stashReentry === 'function') stashReentry(G.scout); if (typeof eeReturn === 'function') eeReturn(G.scout); refineScout(G.scout, 1); if (typeof clPortal === 'function') clPortal(G.scout); if (typeof clsNews === 'function') clsNews(G.scout); scoutOffseason(); scoutAlert(); if (G.user != null) setGoal(); if (typeof finSeason === 'function') finSeason(); if (typeof ownerSeason === 'function') ownerSeason(); G.flags = {}; G.S = null;
  if (G.goal && G.user != null) addMsg({ from: '구단주실', title: `${seasonLabel()} 시즌 목표`, body: `목표: ${G.goal.txt}` });
  addMsg({ from: '스카우트팀', title: '새 드래프트 클래스 1차 평가', body: `후보 ${G.scout.length}명 1차 평가 완료.` });
}

// ── 이벤트 생성 (하루 단위) ──
function rosterMe() { return G.teams[me()]; }
function genEvents() {
  if (G.user == null) return;   /* 무직 시즌: 우리 구단 사건 없음 */
  const ph = G.phase, S = G.S;
  if (ph === 'pre') {
    if (G.t === 7) addMsg({ from: '홍보팀', type: 'interview', title: '[인터뷰 요청] 캠프 근황', body: '캠프 기간 근황 인터뷰 요청입니다.', opts: [{ k: 'do', l: '인터뷰 참여' }, { k: 'no', l: '정중히 거절' }], def: 'no', crit: true, data: { kind: 'camp' } });
    if (G.t === 12) { const m = rosterMe(); const r = m.filter(p => p.age <= 22).sort((a, b) => b.est - a.est)[0]; if (r) addMsg({ from: '코치진', title: '캠프 보고: 젊은 선수', body: `${r.name}(${r.age}세)이(가) 캠프에서 가능성을 보여 줍니다. (추정 OVR ${ovrShow(r)})` }); }
    if (G.t === 14) { const hp = rosterMe().filter(p => p.ovr >= 78).length; addMsg({ from: '비서 한소라', title: '개막 2주 전 점검', body: `로스터 ${rosterMe().length}명 · 페이롤 ${fmt(payroll(me()))} (캡 ${fmt(capNow())} / 택스 ${fmt(P.TAX * price(G.year))}).\n홈의 「이번 시즌 할 일」에서 남은 항목을 확인하세요.` }); }
    return;
  }
  if (ph !== 'reg') return; const d = S.day, M = rosterMe();
  if (d === 8) addMsg({ from: '구단주실', type: 'owner_invite', title: '구단주의 초대: 홈 경기 함께 보기', body: '구단주께서 이번 홈 경기를 함께 보자고 하십니다.', opts: [{ k: 'yes', l: '수락' }, { k: 'no', l: '정중히 거절' }], def: 'yes', data: {} });
  if (d === 30 || d === 65) addMsg({ from: '홍보팀', type: 'interview', title: d === 30 ? '[인터뷰 요청] 시즌 초반 평가' : '[인터뷰 요청] 후반기 전망', body: '데일리 매체가 인터뷰를 요청했습니다.', opts: [{ k: 'do', l: '인터뷰 참여' }, { k: 'no', l: '정중히 거절' }], def: 'no', crit: true, data: { kind: d === 30 ? 'early' : 'late' } });
  if (typeof gmWarnDay === 'function') gmWarnDay(d);
  if (d === 20) { const w = S.rec[me()]; addMsg({ from: '비서 한소라', title: '20경기 점검', body: `${w[0]}승 ${w[1]}패. 구단주 목표: ${G.goal.txt}.` }); refineScout(G.scout, .85); }
  if (d === 40) { addMsg({ from: '스카우트팀', title: '드래프트 후보 추정 갱신', body: '후반기 관찰로 상위 후보 평가가 정교해졌습니다.' }); }
  if (d === DEADLINE_DAY - 3) addMsg({ from: '비서 한소라', title: '트레이드 마감 임박', body: '트레이드 마감이 3일 남았습니다. 이후에는 FA 영입만 가능합니다.' });
  // 연장 협상 요청
  if (d > 5 && d < 70 && rnd() < .05) { const c = M.filter(p => p.ovr >= 74 && p.years <= 1 && p.age <= 33 && !p.flag.includes('asked' + G.year) && !(typeof trqOpen === 'function' && trqOpen(p))); if (c.length) { const p = pick(c); p.flag.push('asked' + G.year);
    addMsg({ from: '에이전트', type: 'ext', title: `${p.name} 측, 다년계약 요구`, body: `올 시즌 뒤 FA가 되는 ${p.name}(${p.age}세, ${posP(p)})의 에이전트가 시즌 중 연장 협상을 원합니다.\n최근 기록: 평균 ${p.ppg ? p.ppg.toFixed(1) : '-'}점 · 추정 OVR ${ovrShow(p)}\n\n1. 연장 협상하기: 에이전트와 대화하며 조건을 조율합니다. 확정 전까지는 아무것도 바뀌지 않습니다.\n2. 시즌 끝나고 이야기하자: 기분이 조금 내려가고 FA 시장에 나갈 가능성이 커집니다.`, opts: [{ k: 'talk', l: '연장 협상하기 (대화)' }, { k: 'later', l: '시즌 끝나고 이야기하자' }], def: 'later', crit: true, data: { pid: p.id }, due: d + 8 }); } }
  // 면담 / 기용 요청
  if (rnd() < .018) { const c = M.filter(p => p.mpg <= 14 && p.ovr >= 71 && p.age >= 22 && !S.inj[p.id]); if (c.length) { const p = pick(c);
    addMsg({ from: p.name, type: 'meeting', title: `${p.name} 면담 요청`, body: `${p.name}(${p.age}세)이(가) 출전 시간이 적다며 단장님과 이야기하고 싶어 합니다.`, opts: [{ k: 'talk', l: '면담하기 (대화)' }, { k: 'coach', l: '감독에게 기용 건의' }, { k: 'ignore', l: '이번엔 넘기기' }], def: 'coach', data: { pid: p.id } }); } }
  if (rnd() < .014) { const c = M.filter(p => p.mpg <= 12 && p.ovr >= 73 && p.age <= 25); if (c.length) { const p = pick(c);
    addMsg({ from: '감독', type: 'coach_req', title: `감독 요청: ${p.name} 기용 확대`, body: `${p.name}의 훈련 태도가 좋습니다. 로테이션에 더 넣어 보고 싶습니다. (OVR 추정 ${ovrShow(p)}, ${p.age}세)`, opts: [{ k: 'yes', l: '수용' }, { k: 'no', l: '현행 유지' }], def: 'yes', data: { pid: p.id } }); } }
  // 트레이드 제안 (마감 전)
  if (!G.flags.deadlinePassed && rnd() < .03) tradeProposal();
}
function tradeProposal() {
  if ((typeof lbLocked === 'function' && lbLocked())) return;
  if (typeof aiProposalToUser === 'function' && G.picks) { const bid = aiProposalToUser(); if (!bid) return; const t = bid.b, X = bid.X, gets = bid.outs, ks = bid.ks;
    const desc = p => `${p.name} (${p.age}세, 추정 OVR ${ovrShow(p)}, ${fmt(p.sal)}×${p.years}년)`;
    addMsg({ from: `${teamName(t)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${X.name} 영입 문의`, body: `${teamName(t)}이(가) ${X.name} 영입을 제안합니다.\n우리가 보낼 선수: ${desc(X)}\n우리가 받을 것: ${gets.map(desc).concat(ks.map(k => pickName(k))).join(', ')}\n\n제안은 ${G.phase === 'reg' ? '5경기' : '당분간'} 유효합니다. 대화로 조건을 바꿔 볼 수도 있습니다.`,
      opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', due: G.phase === 'reg' ? G.S.day + 5 : null, data: { give: [X.id], t, get: gets.map(p => p.id), gp: [], tp: ks.map(k => k.id) } }); return; }
  const t = pick([...Array(30).keys()].filter(x => x !== me())), X = G.teams[t].filter(p => p.ovr >= 71), mine = G.teams[me()]; if (!X.length) return;
  const get = pick(X); const want = mine.filter(p => tvEst(p) > tvEst(get) + 4 && p.ovr < 90).sort((a, b) => tvEst(a) - tvEst(b))[0]; if (!want) return;
  const r = tradeCheck(me(), [want.id], t, [get.id]); if (!r.ok) return;
  addMsg({ from: `${teamName(t)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${want.name} ↔ ${get.name}`, body: `${teamName(t)}이(가) 제안합니다.\n우리가 보낼 선수: ${want.name} (추정 OVR ${ovrShow(want)}, ${fmt(want.sal)}×${want.years}년, ${estLabel(want)})\n우리가 받을 선수: ${get.name} (추정 OVR ${ovrShow(get)}, ${fmt(get.sal)}×${get.years}년, ${estLabel(get)})`, opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', data: { give: [want.id], t, get: [get.id] } });
}

// ── 진행 ──
function stepOne() { const r = stepCore(); if (r === 'pause') return r; if (r && typeof lbTick === 'function') lbTick(); if (r && typeof aiPlanTick === 'function') aiPlanTick(); if (r && typeof finDay === 'function') finDay(); if (r && typeof tixDay === 'function') tixDay(); if (r && typeof scoutTick === 'function') scoutTick(); if (r && typeof pstTick === 'function') pstTick(); if (r && typeof wkTick === 'function') wkTick(); if (r && typeof cmbTick === 'function') cmbTick(); if (r && typeof lotTick === 'function') lotTick(); if (r && typeof tkTick === 'function') tkTick(); if (r && G.phase === 'reg' && G.S && G.S.day === 30 && G.faUpD !== G.year && typeof faUpgrade === 'function') { G.faUpD = G.year; faUpgrade('reg'); } if (r && typeof aiMarketTick === 'function') aiMarketTick(); if (r && typeof chemDay === 'function') chemDay(); if (r && typeof rumorTick === 'function') rumorTick(); if (r && typeof waitTick === 'function') waitTick(); if (r && typeof dr2Tick === 'function') dr2Tick(); if (r && typeof wtScan === 'function') wtScan(); if (r && typeof expireTradeConvs === 'function') expireTradeConvs(); if (r && typeof wvTick === 'function') wvTick(); if (r && typeof cbaxTick === 'function') cbaxTick(); if (r && typeof tbTick === 'function') tbTick(); return r; }
function stepCore() {
  if (G.over) return false; const ph = G.phase, cp = typeof coPend === 'function' && coPend(); if (!cp) G.clock = (G.clock || 0) + 1;   /* 직접 지휘로 멈췄던 날을 이어 갈 때는 하루를 다시 세지 않는다 */
  if (ph === 'pre') { G.t++; genEvents(); if (typeof faTick === 'function') faTick(); if (typeof faExtTick === 'function') faExtTick(); if (typeof campTick === 'function') campTick(); else if (G.t === 10 && typeof e10Camp === 'function') e10Camp(); if (G.t >= 22) startReg(); return true; }
  if (ph === 'reg') { if (!cp) genEvents(); if (playDay() === 'pause') return 'pause'; if (typeof campRegDay === 'function') campRegDay(); if (typeof checkPromises === 'function') checkPromises(); if (G.S.day >= 82) endReg(); expireDecisions(); if (typeof expireConvs === 'function') expireConvs(); return true; }
  if (ph === 'po') { return poReveal() === 'pause' ? 'pause' : true; }
  if (ph === 'off') { G.t++; if (typeof slTick === 'function') slTick(); if (typeof rfaTick === 'function') rfaTick(); if (G.t === 2 && G.pending.length) addMsg({ from: '비서 한소라', title: '재계약 대기 선수', body: `${G.pending.map(p => p.name).join(', ')} — 다른 구단도 제안을 낼 수 있어 늦으면 놓칠 수 있습니다. 시즌 시작 전까지 남아 있으면 FA 시장으로 나갑니다.` }); if (typeof faTick === 'function') faTick(); if (G.t >= 6) startPre(); return true; }
  return false;     // draft 등은 수동
}
function expireDecisions() { if (G.phase !== 'reg') return; for (const m of G.inbox) if (m.opts && m.st !== 'done' && m.due != null && G.S.day >= m.due) { m.st = 'done'; m.res = '기한 지남 — 기본안: ' + m.opts.find(o => o.k === m.def).l; resolveEffect(m, m.def, true); } }
function dests() {          // 현재 단계에서 고를 수 있는 진행 목적지
  const ph = G.phase, S = G.S, out = [];
  if (ph === 'pre') { out.push({ k: 'n1', l: '하루', s: '', n: 1 }, { k: 'n7', l: '1주일', s: '중요한 결정이 오면 멈춤', n: 7 }, { k: 'open', l: '개막 전날까지', s: dateAt('pre', 21), until: () => G.phase !== 'pre' || G.t >= 21 }); }
  if (ph === 'reg') { out.push({ k: 'n1', l: '하루(다음 경기)', s: '', n: 1 }, { k: 'n7', l: '1주일', s: '', n: 7 }, { k: 'n30', l: '한 달', s: '', n: 30 });
    if (S.day < DEADLINE_DAY - 1) out.push({ k: 'dl', l: '트레이드 마감 전날까지', s: '', until: () => G.phase !== 'reg' || G.S.day >= DEADLINE_DAY - 1 });
    if (S.day < ALLSTAR_DAY) out.push({ k: 'as', l: '올스타 선정까지', s: '', until: () => G.phase !== 'reg' || G.S.day >= ALLSTAR_DAY });
    out.push({ k: 'end', l: '정규시즌 종료까지', s: '', until: () => G.phase !== 'reg' }); }
  if (ph === 'po') { if (G.po && G.po.mode === 'day') { const r0 = G.po.ran, mine = () => G.po.series.some(z => z.live && (z.a === me() || z.b === me()));
      out.push({ k: 'n1', l: '다음 경기일', s: '', n: 1 }); if (mine()) out.push({ k: 'ser', l: '우리 시리즈 끝까지', s: '', until: () => G.phase !== 'po' || !mine() }); out.push({ k: 'rnd', l: '이 라운드 끝까지', s: '', until: () => G.phase !== 'po' || G.po.ran > r0 }); }
    out.push({ k: 'po', l: '포스트시즌 끝까지', s: '', until: () => G.phase !== 'po' }); }
  if (ph === 'off') out.push({ k: 'camp', l: '다음 시즌 캠프까지', s: '', until: () => G.phase !== 'off' });
  return out;
}
function dateAt() { return ''; }

// ── GM 조작 ──
function faQuote(p) { if (!(p.sal > 0)) { const o = marketOffer(p, G.year); p.sal = o.sal; p.years = o.yrs; } return p; }   /* FA 요구 조건 확정(협상 창을 열 때·서명할 때) */
function signFA(pid, dry, T) {   /* T: 협상 조건(wait.js negTerms) — 없으면 선수 요구 조건 */
  if ((typeof lbLocked === 'function' && lbLocked())) return lbBlock();
  const t = me(), p = G.fa.find(q => q.id === pid); if (!p) return { ok: false, msg: '그런 FA가 없습니다.' }; const R = G.teams[t];
  if (R.length >= 15) return { ok: false, msg: '로스터가 가득 찼습니다(15명). 먼저 방출하세요.' };
  if (typeof tdBanned === 'function' && G.S && tdBanned(p, t, G.S.day)) return { ok: false, msg: '10일 계약을 일찍 끝낸 선수는 그 10일이 끝나기 전에 다시 계약할 수 없습니다.' };
  if (G.phase === 'off' && typeof slNow === 'function' && slNow() && isUdfa(p)) return { ok: false, msg: '미지명 신인은 영입·계약 > 서머리그에서 계약하세요.' };
  faQuote(p);
  const sal = T ? T.sal : p.sal, pay = payroll(t), cap = capNow(), hold = typeof capHolds === 'function' ? capHolds() : 0;
  const k = price(G.year);   /* 수단·기간은 서명 뒤 연봉 기준(engine.js excPick): 캡 공간 → 미니멈 → BAE → NT-MLE(1차 에이프런 이하) → TP-MLE(2차 이하) → 룸 예외(캡 공간을 쓴 팀) */
  const ex = excPick(t, sal, T ? T.yrs : null, pay, hold, G.year, minPay(p, G.year)), how = ex.how;
  if (!how) return { ok: false, msg: ex.msg ? `연봉 ${fmt(sal)}: ${ex.msg}` : `연봉 ${fmt(sal)}: 캡 공간·미니멈·예외 어느 것으로도 영입 불가 (페이롤 ${fmt(pay)}${hold > 0 ? ` + 캡 홀드 ${fmt(hold)}` : ''} / 캡 ${fmt(cap)}${(() => { const F = excFree(t); return F.room ? ` · 캡 공간을 써서 남은 건 룸 예외 ${fmt(F.rm)}` : ` · 남은 MLE ${fmt(pay + Math.min(F.nt, sal) <= P.AP1 * k ? F.nt : F.tp)}${F.bae > 0 ? ` · BAE ${fmt(F.bae)}` : ''}`; })()})` };
  if (pay + sal > hcLine(t, k) + 1e-6) return { ok: false, msg: `이번 시즌 ${hcOf(t) === 1 ? '1차' : '2차'} 에이프런 하드캡이 걸려 있어 서명 뒤 ${fmt(hcLine(t, k))}를 넘을 수 없습니다.` };
  if (typeof buyoutBlock === 'function') { const bb = buyoutBlock(t, p); if (bb) return { ok: false, msg: bb }; }
  if (typeof ownerGate === 'function') { const og = ownerGate(sal); if (!og.ok) return og; }
  if (dry) return { ok: true, how, msg: '' };
  excUse(t, how, sal); if (!T && p.years > Math.min(4, ex.yrsMax)) p.years = Math.min(4, ex.yrsMax);   /* 예외 장부 · 요구 조건 그대로 서명할 때도 FA 최대 4년·예외별 기간 */
  if (T && typeof negApply === 'function') negApply(p, T); G.fa.splice(G.fa.indexOf(p), 1); p.team = t; R.push(p); if (typeof markFA === 'function') markFA(p, t); assignRoles(t); say(`FA 영입: ${p.name} (${how}, ${fmt(p.sal)}×${p.years}년)`, 'trade'); return { ok: true, msg: `${p.name} 영입 완료 (${how}, ${fmt(p.sal)} × ${p.years}년)` };
}
function resign(pid, dry, T) { if ((typeof lbLocked === 'function' && lbLocked())) return lbBlock(); const p = G.pending.find(q => q.id === pid), R = G.teams[me()]; if (!p) return { ok: false, msg: '대기 명단에 없습니다.' }; if (R.length >= 15) return { ok: false, msg: '로스터가 가득 찼습니다.' };
  const bump = 1 + Math.max(0, (60 - (p.mood || 60))) * .004, sal = T ? T.sal : p.sal * bump; if (typeof birdCheck === 'function') { const bc = birdCheck(p, sal); if (!bc.ok) return bc; } if (typeof ownerGate === 'function') { const og = ownerGate(sal); if (!og.ok) return og; } if (dry) return { ok: true, msg: '' }; if (T && typeof negApply === 'function') negApply(p, T); else p.sal = sal; p.rfa = null; p.rkExp = null; G.pending.splice(G.pending.indexOf(p), 1); p.team = me(); R.push(p); if (typeof markRS === 'function') markRS(p, me(), prevSalOf(p)); assignRoles(me()); return { ok: true, msg: `${p.name} 재계약 (${fmt(p.sal)} × ${p.years}년)` }; }
function extendOffer(pid, sal, yrs) {      // 연장 협상: 선수 요구(ask)와 비교
  if ((typeof lbLocked === 'function' && lbLocked())) return lbBlock();
  const p = findPlayer(pid); if (p && typeof trqOpen === 'function' && trqOpen(p)) return { ok: false, msg: '트레이드를 요청한 선수라 연장 협상에 응하지 않습니다.' }; const o = G.extAsk && G.extAsk[pid] || (G.extAsk = G.extAsk || {}, G.extAsk[pid] = marketOffer(p, G.year + 1, 0)); const ask = o.sal * (1 + Math.max(0, 60 - p.mood) * .004);
  const need = ask * (yrs >= o.yrs ? .97 : yrs < 2 ? 1.04 : 1.0);
  { const xc = typeof extCap === 'function' ? extCap(p) : null; if (xc && (yrs > xc.yrs || sal > xc.sal + 1e-9)) return { ok: false, msg: `연장 한도: 최대 ${xc.yrs}년, 첫해 ${fmt(xc.sal)}까지${xc.vet ? '(현재 연봉·리그 평균 연봉 중 큰 값의 140%, 맥스 이내)' : ''}.`, ask }; }
  if (sal >= need) { p.ext = { sal, years: yrs }; if (typeof extMark === 'function') extMark(p); say(`연장 합의: ${p.name} (${fmt(sal)}×${yrs}년, 내년부터)`, 'trade'); return { ok: true, msg: `연장 합의! ${fmt(sal)} × ${yrs}년 (내년부터 적용)`, ask }; }
  p.mood -= 3; return { ok: false, msg: sal >= need * .93 ? '근접했지만 부족합니다. 조금 더 올려 주세요.' : '요구 조건과 차이가 큽니다.', ask };
}
function payrollAfter(t, out, inn) { return payroll(t) - out.reduce((a, p) => a + p.sal, 0) + inn.reduce((a, p) => a + p.sal + (typeof kickNow === 'function' ? kickNow(p) : 0), 0); }   /* 받는 선수의 트레이드 키커는 받는 팀 캡에 더한다(cdetail.js) */
function tradeCheck(uT, give, aT, get) {
  if (G.phase === 'reg' && G.flags.deadlinePassed) return { ok: false, msg: '트레이드 마감이 지났습니다.' }; if (G.phase === 'po' || G.phase === 'draft') return { ok: false, msg: '지금은 트레이드할 수 없습니다.' };
  const gv = give.map(findPlayer), gt = get.map(findPlayer); if (!gv.length && !gt.length) return { ok: false, msg: '선수를 선택하세요.' }; if (gv.some(p => !p || p.team !== uT) || gt.some(p => !p || p.team !== aT)) return { ok: false, msg: '잘못된 선수 선택' };
  if (typeof ntcConsent === 'function') { const nt = gv.find(p => p && p.ntc && !ntcConsent(p, aT)) || gt.find(p => p && p.ntc && !ntcConsent(p, uT)); if (nt) return { ok: false, msg: `${nt.name}은(는) 트레이드 거부권이 있어 본인 동의가 필요한데, 이 행선지는 거부했습니다.` }; }
  { const tdp = gv.concat(gt).find(p => p && p.td); if (tdp) return { ok: false, msg: `${tdp.name}은(는) 10일 계약 선수라 트레이드할 수 없습니다.` }; }
  const nU = G.teams[uT].length - gv.length + gt.length, nA = G.teams[aT].length - gt.length + gv.length; if (nU > 15 || nA > 15) return { ok: false, msg: '로스터 15명을 초과합니다.' }; if (G.phase === 'reg' && (nU < 12 || nA < 12)) return { ok: false, msg: '로스터가 너무 적어집니다(최소 12명).' };
  const cap = capNow(), ap2 = P.AP2 * price(G.year), pu = payrollAfter(uT, gv, gt), pa = payrollAfter(aT, gt, gv), inU = gt.reduce((a, p) => a + p.sal, 0), outU = gv.reduce((a, p) => a + p.sal, 0), mS = p => typeof minExcOk === 'function' && minExcOk(p) ? 0 : p.sal + (typeof kickNow === 'function' ? kickNow(p) : 0), inUm = gt.reduce((a, p) => a + mS(p), 0), inAm = gv.reduce((a, p) => a + mS(p), 0);   /* 최저 연봉 예외 영입분은 받는 쪽 매칭에서 $0 */
  const mx = L => L.reduce((a, p) => Math.max(a, p.sal), 0), mU = tradeMatchErr(uT, inUm, outU, gv.filter(p => p.sal > 0).length, pu, mx(gv), inU), mA = tradeMatchErr(aT, inAm, inU, gt.filter(p => p.sal > 0).length, pa, mx(gt), outU);   /* 룰_트레이드FA §5 매칭 밴드(거래 뒤 연봉 기준) */
  if (mU) return { ok: false, msg: `급여 매칭 위반(우리 팀): ${mU}` }; if (mA) return { ok: false, msg: `급여 매칭 위반: ${mA}` };
  if (typeof ownerGate === 'function') { const og = ownerGate(pu - payroll(uT)); if (!og.ok) return og; }
  const tvIn = gt.reduce((a, p) => a + tvEst(p), 0), tvOut = gv.reduce((a, p) => a + tvEst(p), 0), aiGain = tvOut - tvIn, need = 3 + .05 * (Math.abs(tvIn) + Math.abs(tvOut));
  return { ok: aiGain >= need, aiGain, need, msg: aiGain >= need ? '상대 수락' : '상대 거절', gv, gt };
}
function executeTrade(uT, give, aT, get, quiet) {
  const r = tradeCheck(uT, give, aT, get); if (!r.ok) return r;
  { const mS = p => typeof minExcOk === 'function' && minExcOk(p) ? 0 : p.sal, iU = r.gt.reduce((a, p) => a + p.sal, 0), oU = r.gv.reduce((a, p) => a + p.sal, 0), iUm = r.gt.reduce((a, p) => a + mS(p), 0), oUm = r.gv.reduce((a, p) => a + mS(p), 0); hcAfterTrade(uT, iUm, oU, payrollAfter(uT, r.gv, r.gt), r.gv); hcAfterTrade(aT, oUm, iU, payrollAfter(aT, r.gt, r.gv), r.gt); }
  if (typeof kickPay === 'function') { for (const p of r.gv) kickPay(p, uT, aT); for (const p of r.gt) kickPay(p, aT, uT); }
  for (const p of r.gv) { G.teams[uT].splice(G.teams[uT].indexOf(p), 1); p.team = aT; G.teams[aT].push(p); } for (const p of r.gt) { G.teams[aT].splice(G.teams[aT].indexOf(p), 1); p.team = uT; G.teams[uT].push(p); } for (const p of r.gv.concat(r.gt)) delete p.ntc;
  assignRoles(uT); assignRoles(aT); say(`트레이드: ${r.gv.map(p => p.name).join(', ') || '-'} ↔ ${r.gt.map(p => p.name).join(', ') || '-'} (${ABBR[aT]})`, 'trade'); return Object.assign(r, { msg: '트레이드 성사!' });
}
function interviewQs(kind, m) {
  if (kind === 'draft' && typeof pressQs === 'function') return pressQs(m);
  if (kind === 'contra' && typeof contraQs === 'function') return contraQs(m);
  if (typeof firePressQs === 'function') { const fq = firePressQs(kind, m); if (fq) return fq; }
  const Q = { preview: [['올 시즌 목표는 무엇입니까?', [['방향', '"우승권으로 끌어올리겠습니다."', { f: 4, m: 2, o: -1, say: 'contend', sayTxt: '"우승권으로 끌어올리겠습니다."' }], ['현실', '"한 경기씩 차근차근 가겠습니다."', { f: 1, m: 3, o: 2 }], ['겸손', '"리빌딩의 첫걸음입니다."', { f: -2, m: 2, o: 1, say: 'rebuild', sayTxt: '"리빌딩의 첫걸음입니다."' }]]]],
    camp: [['캠프에서 가장 눈에 띄는 선수는?', [['신인', '"젊은 선수들의 성장이 반갑습니다."', { f: 3, m: 1, o: 0 }], ['베테랑', '"베테랑들이 중심을 잡고 있습니다."', { f: 1, m: 2, o: 2 }], ['비공개', '"개인 평가는 시즌 중에 말씀드리겠습니다."', { f: 0, m: -2, o: 1 }]]]],
    early: [['초반 성적을 어떻게 보십니까?', [['낙관', '"잘 되고 있습니다. 더 높이 가겠습니다."', { f: 3, m: 2, o: 1 }], ['냉정', '"아직 부족한 점이 많습니다."', { f: 0, m: 3, o: 2 }], ['불만', '"기대에 못 미칩니다. 변화가 필요합니다."', { f: -3, m: 4, o: -2 }]]]],
    late: [['후반기 트레이드·FA 계획은?', [['적극', '"필요하면 과감히 움직이겠습니다."', { f: 3, m: 2, o: -1 }], ['유지', '"지금 전력으로 간다."', { f: 0, m: 1, o: 2 }], ['매각', '"유망주 확보를 우선하겠습니다."', { f: -2, m: 2, o: 1 }]]]] };
  return Q[kind] || Q.early;
}
function applyInterview(effs) { for (const e of effs) { G.metrics.fan = clampN(G.metrics.fan + (e.f || 0), 0, 100); G.metrics.media = clampN(G.metrics.media + (e.m || 0), 0, 100); G.metrics.owner = clampN(G.metrics.owner + (e.o || 0), 0, 100); if (typeof interviewExtra === 'function') interviewExtra(e); } }

// ── 저장 ──
const SLOTS = 5;
async function gz(str) { if (typeof CompressionStream === 'undefined') return 'R' + str; const cs = new Blob([str]).stream().pipeThrough(new CompressionStream('gzip')); const buf = new Uint8Array(await new Response(cs).arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192)); return 'Z' + btoa(s); }
async function ungz(s) { if (s[0] === 'R') return s.slice(1); const bin = atob(s.slice(1)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
/* slim() 제거: 저장이 선수 연도별 기록(p.hist)·FA 명단을 잘라 상태를 바꾸지 않게 한다(H.2 기록 보존). FA 상한은 오프시즌 엔진(400명)이 관리. */
/* saveSlot·loadSlot·lsGet·slotInfo·slotMeta는 save.js(무결성 봉투)로 옮김 */
