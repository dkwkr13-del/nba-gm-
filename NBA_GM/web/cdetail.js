'use strict';
/* 계약 세부 (2026-12-13): 연장 계약 조건 · 트레이드 키커 · 웨이버 클레임 우선순위.
   실제 규칙(2023 CBA, Hoops Rumors 정리 기준):
   - 연장 계약: 해마다 인상·삭감은 첫해 연봉의 ±8% 이내, 옵션은 마지막 해에만. 트레이드 거부권은 연장에 넣을 수 없다(이 게임도 연장에는 없음).
   - 트레이드 키커: 남은 기본 연봉(옵션 해 제외, 시즌 중이면 이번 시즌은 남은 날 몫만)의 최대 15%. 받는 팀 캡에는 남은 비옵션 연도에 똑같이 나눠 더한다.
     맥스 연봉을 넘게 만들 수 없어 넘는 만큼은 사라진다(맥스 선수의 키커는 사실상 무효). 보내는 팀이 지급, 한 계약에 한 번만.
     급여 매칭: 보내는 팀은 원래 연봉, 받는 팀은 키커를 더한 연봉으로 센다.
   - 웨이버: 방출 뒤 48시간(게임: 진행 2번) 동안 다른 팀이 계약을 그대로 넘겨받을 수 있다. 우선순위는 승률이 낮은 팀부터
     (12월 1일 전에는 지난 시즌 성적, 그 뒤에는 이번 시즌 성적). 캡 공간이 연봉 이상이거나, 그 연봉을 받을 수 있는 TPE가 있거나,
     2년 이하 최저 연봉 계약일 때만 클레임할 수 있다. 클레임되면 방출한 팀의 데드캡은 사라지고, 클레임한 팀은 30일 동안 그 선수를 트레이드할 수 없다.
     실제 클레임 수: 시즌당 3~7건(2021-22 6, 2022-23 6, 2023-24 3, 2024-25 7).
     바이아웃·10일 계약 종료는 게임에서 웨이버를 거치지 않는다(실제로도 바이아웃 선수 클레임은 거의 없음 — 남은 계약 전액을 떠안아야 해서).
   이 모듈은 주 난수열을 소비하지 않는다(해시 난수 hrand). */

// ── 1. 연장 계약 조건 ──
const EXT_RS = [8, 5, 3, 0, -3, -5, -8], KICK_PCTS = [0, 5, 10, 15];
/* 선수가 받아들이는 첫해 연봉 배율(기준: 해마다 +5%·옵션 없음·키커 없음). 총액이 같아지도록 인상률을 환산하고,
   선수 옵션은 선수에게 유리(−5%), 팀 옵션은 불리(+8%) — FA 협상(wait.js negNeed)과 같은 값. 키커 15%는 연봉 약 1.2% 양보로 본다(설계 추정) */
function extNeedMul(yrs, rs, op, kk) {
  let s5 = 0, sr = 0; for (let i = 0; i < yrs; i++) { s5 += Math.pow(1.05, i); sr += Math.pow(1 + (rs == null ? 5 : rs) / 100, i); }
  return (s5 / sr) * (op === 'PO' ? .95 : op === 'TO' ? 1.08 : 1) * (1 - (kk || 0) * .0008);
}
function extTermsErr(yrs, rs, op, kk) {
  if (rs != null && !(rs >= -8 && rs <= 8)) return '연봉 인상·삭감은 해마다 첫해 연봉의 ±8% 안에서만 가능합니다.';
  if (op && yrs < 2) return '옵션은 2년 이상 연장의 마지막 해에만 넣을 수 있습니다.';
  if (op && op !== 'PO' && op !== 'TO') return '옵션은 선수 옵션·팀 옵션만 있습니다.';
  if (kk && !(kk >= 0 && kk <= 15)) return '트레이드 키커는 0~15%입니다.';
  return null;
}
/* 베테랑 연장 한도(2023 CBA, Hoops Rumors 연장 용어집): 새 계약 기간은 최대 4년(지명 선수 연장 = 슈퍼맥스만 5년), 첫해 연봉은 현재 연봉의 140%와
   리그 평균 연봉의 140% 중 큰 값까지. 루키 스케일 선수는 루키 연장 규칙(rookie.js)이라 이 한도를 쓰지 않는다. 예전에는 누구나 5년·맥스까지 연장할 수 있었다 */
function extCap(p, y = G.year + 1) {
  const mx = typeof maxFor === 'function' ? maxFor(p, y) : P.MAXSAL * price(y);
  if (!p || p.rookie) return { yrs: 5, sal: mx, vet: false };
  const avg = typeof leagueAvgSal === 'function' ? leagueAvgSal() : p.sal;
  return { yrs: 4, sal: Math.min(mx, Math.max(p.sal, avg) * 1.4), vet: true };
}
function extDesc(t) {
  const rs = t.rs == null ? 5 : t.rs;
  return `${fmt(t.sal)} × ${t.yrs || t.years}년 · 해마다 ${rs > 0 ? '+' : ''}${rs}%${t.op || t.opt ? ` · 마지막 해 ${(t.op || t.opt) === 'PO' ? '선수' : '팀'} 옵션` : ''}${t.kk > 0 ? ` · 트레이드 키커 ${t.kk}%` : ''}`;
}
/* 연장 발효(engine.js offseasonRest, Y = 끝난 시즌): 조건이 있는 연장은 연봉표·옵션·키커를 남긴다. 조건 없는 연장(AI·슈퍼맥스·루키 연장)은 해마다 8%(p.rz) */
function extActivate(p, Y) {
  const e = p.ext; p.sal = e.sal; p.years = e.years; p.ext = null; p.sched = null; p.rookie = false;   /* 루키 연장이 시작되면 더는 루키 스케일 계약이 아니다(2026-12-19: 꼬리표가 남아 인상·최대 연봉 검사·루키 연장 계획이 연장 뒤에도 루키로 다뤘다) */
  if (e.rs == null) { p.rz = 8; return; }   /* 조건 없는 연장(슈퍼맥스·루키 연장·AI)은 해마다 8%(2023 CBA 연장 최대 인상) — 예전 5% */
  delete p.rz;
  p.sched = [...Array(e.years).keys()].map(i => e.sal * Math.pow(1 + e.rs / 100, i)); p.opt = e.opt ? [[Y + e.years, e.opt]] : null;
  if (e.kk > 0) p.kick = { pct: e.kk, end: Y + e.years, paid: false, src: 'ext' }; else delete p.kick; p.kseen = Y + e.years;
}

// ── 2. 트레이드 키커 ──
/* 실제 키커 보유 선수(Hoops Rumors 2025-08-01 '2025-26 트레이드 키커' 목록 + 2026-27부터 시작하는 연장 3명).
   목록 뒤 이 게임의 시작 데이터(2026-12-05)에서 팀이 바뀐 선수는 이미 키커를 받았거나 새 계약이라 뺐다
   (LaMelo Ball·Dorian Finney-Smith·Paul George·Kawhi Leonard·Klay Thompson·Ja Morant·James Harden·Trae Young·Jonathan Kuminga·Ivica Zubac·Darius Garland·Jaylen Brown 등).
   새 계약으로 바뀐 선수(Austin Reaves·LeBron James·Bradley Beal·Matisse Thybulle)도 뺐다 — 새 계약의 키커는 확인하지 못함.
   맥스 연봉 선수(Jokić·Tatum·Curry·Mobley·Barnes)는 키커가 있어도 맥스를 넘길 수 없어 지금은 무효 — 연봉이 맥스 아래로 내려가는 해에만 효력. */
const KICK_REAL = { 'Nickeil Alexander-Walker': 7.5, 'OG Anunoby': 15, 'Nicolas Batum': 15, 'Devin Booker': 10, 'Jalen Brunson': 15, 'Clint Capela': 5, 'Anthony Edwards': 15,
  'Shai Gilgeous-Alexander': 15, 'Rudy Gobert': 7.5, 'Aaron Gordon': 3, 'Draymond Green': 15, 'Tyrese Haliburton': 15, 'Al Horford': 15, 'Kyrie Irving': 15, 'Ty Jerome': 15,
  'Derrick Jones Jr.': 5, 'Naji Marshall': 5, 'Myles Turner': 15, 'Derrick White': 15, 'Mikal Bridges': 5.69, 'Aaron Nesmith': 7.5, 'Jakob Poeltl': 5,
  'Nikola Jokić': 15, 'Jayson Tatum': 15, 'Stephen Curry': 15, 'Evan Mobley': 15, 'Scottie Barnes': 15 };
const KICK_SRC = 'Hoops Rumors, NBA Players With Trade Kickers In 2025/26 (2025-08-01)';
const kickEnd = p => G.year + (p.years || 0) - 1;
const kickValid = p => !!(p && p.kick && p.kick.pct > 0 && p.years > 0 && p.team != null && p.kick.end === kickEnd(p) && !p.tw);
function kickInit() {   // 실제 리그 생성 직후(real.js newRealLeague): 실제 키커 부여 + 모든 기존 계약을 '확인함'으로 표시(새 계약만 AI 키커 추첨)
  for (const t in G.teams) for (const p of G.teams[t]) { p.kseen = kickEnd(p); const k = KICK_REAL[p.name]; if (k && p.years > 0) p.kick = { pct: k, end: kickEnd(p), paid: false, src: 'real' }; }
  for (const t in (G.tw || {})) for (const p of G.tw[t]) p.kseen = kickEnd(p);
}
/* 새 계약의 키커(AI 팀): 실제로 키커는 고액·베테랑 계약에 몰려 있다(2025-26 활성 약 30명 + 맥스로 무효 9명). 연봉 비중별 확률(설계값 — 리그 전체 활성 키커 수가 실제 수준으로 유지되도록 맞춤) */
function kickRollP(p) { const s = p.sal / (P.CAP * price(G.year)); return p.rookie || p.years < 2 ? 0 : s >= .25 ? .32 : s >= .15 ? .24 : s >= .08 ? .13 : s >= .04 ? .05 : 0; }
function kickSeason() {   // 개막(game.js startReg): 계약이 바뀐 선수의 지난 키커 정리 + AI 새 계약 키커 추첨
  for (const t in G.teams) for (const p of G.teams[t]) {
    const end = kickEnd(p); if (p.kick && p.kick.end !== end) delete p.kick; if (p.kseen === end) continue; p.kseen = end;
    if (+t === G.user || p.kick || !(p.years > 0)) continue;
    if (hrand('kick', p.id, G.year, end) < kickRollP(p)) { const u = hrand('kickp', p.id, G.year); p.kick = { pct: u < .65 ? 15 : u < .8 ? 10 : u < .92 ? 7.5 : 5, end, paid: false, src: 'ai' }; }
  }
}
function kickBase(p) { const sch = p.sched && Math.abs(p.sal - p.sched[0]) < 1e-6; return i => sch ? (p.sched[i] != null ? p.sched[i] : p.sched[p.sched.length - 1] * (p.rookie ? 1 : raiseOf(p))) : p.sal * (p.rookie ? 1 : Math.pow(raiseOf(p), i)); }
/* 지금 트레이드되면: 보너스 총액(실제 지급액)과 연도별 캡 가산(add[i] — i = 이번 시즌부터) */
function kickCalc(p) {
  if (!kickValid(p) || p.kick.paid) return null; const n = Math.round(p.years), base = kickBase(p), draft = G.phase === 'draft';
  const f = G.phase === 'reg' && G.S ? seasonFrac(G.S.day) : 1, isOpt = i => (p.opt || []).some(o => o[0] === G.year + i);
  const yrs = []; let rem = 0; for (let i = draft ? 1 : 0; i < n; i++) { if (isOpt(i)) continue; rem += base(i) * (i === 0 ? f : 1); yrs.push(i); }
  if (!yrs.length || !(rem > 0)) return null; const per = rem * p.kick.pct / 100 / yrs.length, add = Array(n).fill(0); let bonus = 0;
  for (const i of yrs) { add[i] = Math.max(0, Math.min(per, (typeof maxFor === 'function' ? maxFor(p, G.year + i) : Infinity) - base(i))); bonus += add[i]; }
  if (!(bonus > 1e-6)) return { bonus: 0, add, base, void: true };
  return { bonus, add, base };
}
const kickNow = p => { const c = kickCalc(p); return c && !c.void && G.phase !== 'draft' ? c.add[0] : 0; };   /* 받는 팀 이번 시즌 캡 가산(매칭·페이롤 판정용) */
function kickPay(p, from, to) {   // 트레이드 체결(trade_talk.js moveAsset · game.js executeTrade): 연봉표에 더하고 보내는 팀이 지급
  const c = kickCalc(p); if (!c) return; const k = p.kick;
  if (c.void) { k.paid = true; k.amt = 0; k.y = G.year; if (from === G.user || to === G.user) say(`[트레이드 키커] ${p.name} — 맥스 연봉이라 키커 ${k.pct}%는 효력이 없습니다`, 'trade'); return; }
  const n = Math.round(p.years); p.sched = [...Array(n).keys()].map(i => c.base(i) + c.add[i]); p.sal = p.sched[0]; k.paid = true; k.amt = Math.round(c.bonus * 1000) / 1000; k.y = G.year;
  const f = typeof ensureFin === 'function' ? ensureFin() : null;
  if (f) for (const [t, v] of [[from, -c.bonus], [to, c.bonus]]) { if (G.user != null && t === me()) { f.cur.trc = (f.cur.trc || 0) + v; if (typeof finLog === 'function') finLog('kick', `트레이드 키커 ${p.name}: ${v < 0 ? '지급' : '연봉 인상분 보전'} ${fmt(Math.abs(v))}`, v); } else { const o = f.cur.trcAI || (f.cur.trcAI = {}); o[t] = (o[t] || 0) + v; } }
  if (from === G.user || to === G.user || c.bonus >= 2 * price(G.year)) say(`[트레이드 키커] ${p.name} ${k.pct}% → ${fmt(c.bonus)} (${ABBR[from]} 지급, ${ABBR[to]} 캡에 남은 ${c.add.filter(x => x > 0).length}시즌 나눠 반영)`, from === G.user || to === G.user ? 'trade' : 'news');
}
const kickActive = () => { let n = 0, v = 0; for (const t in G.teams) for (const p of G.teams[t]) if (kickValid(p) && !p.kick.paid) { const c = kickCalc(p); if (c && c.void) v++; else n++; } return { n, v }; };

// ── 3. 웨이버 클레임 ──
const WV_STEPS = 2;   // 48시간 = 진행 2번(정규시즌 2경기일 · 오프시즌·프리시즌 2단계)
const wvList = () => G.wv || (G.wv = []);
function wvOn(t, p, o) { return ['off', 'pre', 'reg'].includes(G.phase) && !o.buyout && o.kind !== 'td' && p.sal > 0 && !p.tw && G.teams[t] != null; }
/* cutPlayer(deadcap.js)가 부른다: 계약을 보관하고 웨이버 명단에 올린다(FA 풀 대신). e = 방출 팀 데드캡 항목 */
function wvPut(t, p, snap, e) {
  wvList().push({ p, from: t, c0: G.clock || 0, d: dateStr(), dead: e ? e.id : null, snap, uc: false });
  if (t !== G.user && G.user != null && G.teams[G.user] && p.est >= 70 && wvCanClaim(G.user, p, snap)) addMsg({ type: 'waiver', from: '운영팀', title: `웨이버: ${p.name} (${ABBR[t]} 방출)`,
    body: `${ABBR[t]}이(가) ${p.name}(${p.age}세, 추정 ${typeof ovrShow === 'function' ? ovrShow(p) : Math.round(p.est)})을(를) 방출했습니다. 48시간 안에 클레임하면 남은 계약(${fmt(snap.sal)} × ${snap.years}년)을 그대로 넘겨받습니다.\n우선순위는 승률이 낮은 팀부터라 더 앞선 팀이 먼저 데려갈 수 있습니다. 클레임한 선수는 30일 동안 트레이드할 수 없습니다.`,
    opts: [{ k: 'claim', l: '클레임 신청' }, { k: 'pass', l: '넘긴다' }], def: 'pass', crit: p.est >= 75, data: { pid: p.id } });
}
function wvUserAns(m, key) { const w = wvList().find(x => x.p.id === m.data.pid); if (!w) { m.res = '이미 웨이버가 끝났습니다.'; return; } w.uc = key === 'claim'; if (w.uc) m.res = '클레임 신청 — 48시간 뒤 우선순위대로 결정'; }
function wvSnap(p) { return { sal: p.sal, years: p.years, sched: p.sched ? p.sched.slice() : null, opt: p.opt ? p.opt.map(x => x.slice()) : null, mxNo: p.mxNo, kick: p.kick ? Object.assign({}, p.kick) : null, ng2: p.ng2 }; }
const dec1Day = () => { const y0 = 2026 + G.year; for (let d = 0; d < 82; d++) { const [y, m] = dayDate(y0, d); if (y > y0 || m === 12) return d; } return 82; };
function wvOrder() {   // 우선순위: 승률 낮은 팀부터. 12월 1일 전(오프시즌·프리시즌 포함)은 지난 시즌 성적
  const S = G.S, cur = G.phase === 'reg' && S && S.day >= dec1Day(), pct = t => { if (cur) { const r = S.rec[t]; return r[0] / Math.max(1, r[0] + r[1]); } return (G.wins && G.wins[t] != null ? G.wins[t] : 41) / 82; };
  return [...Array(30).keys()].sort((a, b) => pct(a) - pct(b) || hrand('wvo', G.year, a) - hrand('wvo', G.year, b));
}
function wvCanClaim(t, p, s) {   // 자격: 로스터 자리 + (캡 공간 ≥ 연봉 · TPE · 2년 이하 최저 연봉) + 하드캡
  const R = G.teams[t]; if (!R || R.length >= (G.phase === 'reg' ? 15 : 21)) return false; const pay = payroll(t), e = 1e-6;
  if (typeof hcLine === 'function' && pay + s.sal > hcLine(t) + e) return false;
  if (pay + s.sal <= capNow() + e) return true;
  if (s.years <= 2 && s.sal <= minPay(p, G.year) * 1.001 + e) return true;
  return typeof tpeFor === 'function' && !!tpeFor(t, s.sal, pay + s.sal);
}
/* AI가 클레임을 원하는가: 남은 계약값만큼 뛰어나고(공개 추정 기준 가치 ≥ 연봉) 로스터 하위권보다 확실히 나은 선수. 해시 난수로 구단마다 판단이 다르다 */
function wvAiWants(t, p, s, c0) {
  const R = G.teams[t], k = price(G.year), v = value(p, G.year, p.est), low = R.slice().sort((a, b) => a.est - b.est), nth = low[Math.min(low.length - 1, 2)];
  if (v < s.sal * 1.05 && s.sal > minPay(p, G.year) * 1.01) return false;
  if (R.length >= 13 && nth && p.est < nth.est + 2) return false;
  if (payroll(t) + s.sal > P.TAX * k && s.sal > 2 * k) return false;   // 택스 팀은 비싼 계약을 떠안지 않는다
  return hrand('wvai', t, p.id, G.year, c0 || 0) < (p.age <= 25 ? .6 : .45);
}
function wvResolve(w) {
  const L = wvList(); L.splice(L.indexOf(w), 1); const p = w.p, s = w.snap; let to = null;
  for (const t of wvOrder()) { if (t === w.from || !wvCanClaim(t, p, s)) continue; if (t === G.user ? w.uc : wvAiWants(t, p, s, w.c0)) { to = t; break; } }
  const m = G.inbox.find(x => x.type === 'waiver' && x.data && x.data.pid === p.id && x.st !== 'done');
  if (to == null) { G.fa.push(p); if (m) { m.st = 'done'; m.res = '웨이버 통과 — FA'; } if (w.uc) say(`[웨이버] ${p.name} 클레임 실패 — 자격을 잃어 FA로 풀렸습니다`, 'trade'); return null; }
  Object.assign(p, { team: to, sal: s.sal, years: s.years, sched: s.sched, opt: s.opt, wvc: { y: G.year, d: G.phase === 'reg' && G.S ? G.S.day : -1, from: w.from } }); if (s.mxNo) p.mxNo = true; if (s.kick) p.kick = s.kick; else delete p.kick; if (s.ng2) p.ng2 = s.ng2;
  delete p.buyout; G.teams[to].push(p); if (typeof markFA === 'function') markFA(p, to); if (typeof assignRoles === 'function') assignRoles(to);
  if (w.dead != null && G.dead && G.dead[w.from]) G.dead[w.from] = G.dead[w.from].filter(e => e.id !== w.dead);   // 남은 계약은 클레임한 팀이 진다 → 방출 팀 데드캡 없음
  if (to === G.user && typeof finLog === 'function') finLog('waiver', `웨이버 클레임: ${p.name} (${ABBR[w.from]}에서, ${fmt(s.sal)} × ${s.years}년)`, 0);
  if (w.from === G.user && typeof finLog === 'function') finLog('waiver', `${p.name}을(를) ${ABBR[to]}이(가) 웨이버 클레임 — 데드캡 없음`, 0);
  if (m) { m.st = 'done'; m.res = to === G.user ? '클레임 성공' : `${ABBR[to]}이(가) 클레임`; }
  G.wvLog = G.wvLog || {}; G.wvLog[G.year] = (G.wvLog[G.year] || 0) + 1;
  say(`[웨이버] ${ABBR[to]}, ${ABBR[w.from]}이(가) 방출한 ${p.name} 클레임 (${fmt(s.sal)} × ${s.years}년 그대로)`, to === G.user || w.from === G.user ? 'trade' : p.est >= 72 ? 'news' : '');
  return to;
}
function wvTick(all) {   // 진행 1번마다(game.js stepOne): 48시간 지난 웨이버 정리. 오프시즌·프리시즌·정규시즌 밖으로 넘어가면 모두 정리
  if (!G.wv || !G.wv.length) return; const now = G.clock || 0, flush = all || !['off', 'pre', 'reg'].includes(G.phase) || (G.phase === 'reg' && G.S && G.S.day >= 82);
  for (const w of G.wv.slice().sort((a, b) => a.c0 - b.c0)) if (flush || now - w.c0 >= WV_STEPS) wvResolve(w);
}
/* 클레임 뒤 트레이드 제한: 30일(정규시즌 약 14경기일). 오프시즌·프리시즌 클레임은 시즌 30번째 날(약 14경기일)까지 */
function wvTradeBlock(p) { const c = p && p.wvc; if (!c || c.y !== G.year) return false; if (G.phase === 'off' || G.phase === 'pre') return c.d < 0; if (G.phase !== 'reg' || !G.S) return false; return G.S.day < (c.d < 0 ? 14 : c.d + 14); }
const wvTag = p => { const w = G.wv && G.wv.find(x => x.p === p); return w ? ` <span class="small warn">웨이버 중 (${ABBR[w.from]} 방출 · 남은 계약 ${mon(w.snap.sal)} × ${w.snap.years}년)</span>` : p.wvc && wvTradeBlock(p) ? ` <span class="small warn">웨이버 클레임 — 30일 트레이드 불가</span>` : ''; };
