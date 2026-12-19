'use strict';
/* 레전드 은퇴 시즌(2026-12-19): 은퇴 예고 · 페어웰 투어 · 올스타 특별 선발 · 마지막 홈경기 · 은퇴 번복 · 영구결번 · 명예의 전당 헌액 · 우리 구단 선택지.
   awards.js(명예의 전당 점수 hofPts)·realhon.js(실제 경력 요약) 다음에 로드. 주 난수 미사용(해시 hrand) — 결과가 바뀌는 곳은
   ① 마지막 홈경기 그 한 경기(출전 시간·슛 시도 증가, 경기 전용 난수 안에서만) ② 예고한 선수의 은퇴 확정·드문 번복 ③ 우리가 고른 마지막 시즌 역할뿐이다.
   실제 사례(설계 근거):
   - 은퇴를 미리 알린 마지막 시즌: 코비 브라이언트 2015-16(11월 29일 편지), 폴 피어스 2016-17(시즌 전), 드웨인 웨이드 2018-19(시즌 전 'One Last Dance'),
     빈스 카터 2019-20(시즌 전), 유도니스 해슬럼 2022-23(시즌 전) — 레전드급 예고 은퇴는 대략 1~2시즌에 1명. 팀 던컨 2016·마누 지노빌리 2018·토니 파커 2019·
     파우 가솔 2021은 예고 없이 시즌 뒤 발표. 노비츠키 2019는 마지막 홈경기에서 발표.
   - 원정 헌정: 코비·웨이드·노비츠키 마지막 시즌, 원정 구장마다 헌정 영상·기념 선물, 원정 매진(재판매 가격 급등).
   - 2019 올스타: 커미셔너가 노비츠키·웨이드를 특별 선발(로스터 정원 밖 1명씩, 동·서).
   - 마지막 홈경기: 코비 2016-04-13 60점(42분, 야투 50개 시도), 웨이드 2019 마지막 홈경기 30점, 노비츠키 30점.
   - 영구결번: 은퇴 1~3년 뒤가 보통(던컨 2016-12 은퇴 반년 뒤, 코비 2017-12, 노비츠키 2022-01, 웨이드 2020-02, 가솔 2023-03). 리그 전체 한 시즌 2~4건 안팎.
   - 명예의 전당: 은퇴 뒤 세 시즌을 다 쉬고 네 번째 해 봄 발표·가을 헌액(노비츠키·웨이드·가솔: 2019 은퇴 → 2023 헌액). 해마다 NBA 선수 2~4명.
   빈도는 위 사례를 바탕으로 한 설계값이고 장기 시뮬레이션으로 확인한다(룰_시즌수상 §18-F). */

const LG_HOF_SURE = 75, LG_STAR = 25, LG_FR_YRS = 10;   /* 명예의 전당 확실권(레전드 점수) · 프랜차이즈 스타 최소 '스타 점수' · 한 구단 시즌 수 */
/* 스타 점수 = 명예의 전당 점수 − 우승 반지 1개당 7.5: 반지는 레거시 표(§18)에서 15점이라 반지가 많은 롤플레이어(예: 우승 3회 벤치 빅맨)가 영구결번·헌액 후보로 올라오는 것을 막는다 */
function lgRings(p) { const rh = lgReal(p); return (rh && rh.h && rh.h.ring || 0) + (G.champs ? (p.hist || []).filter(x => G.champs.some(c => c.y === seasonLabel(x[0]) && c.t === x[3])).length : 0); }
const lgStarPts = (p, hp) => (hp != null ? hp : hofPts(p)) - 7.5 * lgRings(p);
const LG_REV = .04;   /* 예고 뒤 은퇴 번복(1년 더) 확률 — 실제로 드묾(설계 추정) */
const lgOf = () => G.lg || (G.lg = { ft: {}, ret: [], jr: [], hof: [], hq: [], ofc: [] });
const lgH = (...k) => hrand('lg', hsalt(), ...k);
/* 실제 경력 요약(realhon.js — 엔진 파일). 없으면 null */
const lgReal = p => (p && p.real && p.real.bbr && typeof REALHON !== 'undefined' && REALHON[p.real.bbr]) || null;
/* 구단별 시즌 수(실제 2025-26까지 + 게임 속 시즌 기록) */
function lgTenure(p) {
  const o = Object.assign({}, (lgReal(p) || {}).ten || {}); for (const h of (p.hist || [])) { const ab = ABBR[h[3]]; if (ab) o[ab] = (o[ab] || 0) + 1; } return o;
}
function lgTenureT(p, t) { return typeof t === 'number' ? (lgTenure(p)[ABBR[t]] || 0) : 0; }
/* 레전드 판정: 명예의 전당 확실권, 또는 한 구단 10시즌+ 프랜차이즈 스타 */
function lgLegend(p) {
  if (!p || typeof hofPts !== 'function') return null; const hp = hofPts(p), ten = lgTenure(p), best = Object.entries(ten).sort((a, b) => b[1] - a[1])[0];
  if (hp >= LG_HOF_SURE) return { hp, kind: 'hof', fr: best ? best[0] : null };
  if (best && best[1] >= LG_FR_YRS && lgStarPts(p, hp) >= LG_STAR) return { hp, kind: 'fr', fr: best[0] };
  return null;
}
const lgFT = (pid) => { const L = lgOf(); return L.ft[pid] && L.ft[pid].y === G.year ? L.ft[pid] : null; };

/* ── 은퇴 예고(시즌 전 · 시즌 중 편지 · 올스타 무렵) ── 다음 오프시즌 은퇴 가능성이 높은 레전드만. 성격(해시)에 따라 예고 방식이 다르고, 일부는 끝까지 말하지 않는다 */
function lgNextRet(p) { return typeof retireProb === 'function' ? retireProb(Object.assign({}, p, { age: p.age + 1, ovr: p.ovr - 1.5, flag: p.flag || [] }), G.teams[p.team]) : 0; }
function lgPlan() {   /* 개막 때: 올해 레전드 후보의 예고 방식을 정해 둔다(시즌 전 발표는 바로) */
  const L = lgOf(), S = G.S; S.lgp = {};
  for (let t = 0; t < 30; t++) for (const p of G.teams[t]) { if (p.age < 34 || (p.fw && p.fw.y === G.year - 1 && p.fw.rev)) continue; const lg = lgLegend(p); if (!lg) continue;
    const nr = lgNextRet(p); if (nr < .45) continue; const u = lgH('sty', p.id, G.year);
    const sty = u < .5 ? 'pre' : u < .7 ? 'letter' : u < .82 ? 'asg' : 'quiet';   /* 시즌 전 발표 50% · 시즌 중 편지 20% · 올스타 무렵 12% · 말없이 18% */
    if (sty === 'quiet') continue; const d = sty === 'pre' ? -1 : sty === 'letter' ? 10 + Math.floor(lgH('ld', p.id, G.year) * 20) : ALLSTAR_DAY - 3;
    S.lgp[p.id] = { sty, d }; if (sty === 'pre') lgAnnounce(p, t, 'pre'); }
}
function lgAnnounce(p, t, sty) {
  const L = lgOf(), lg = lgLegend(p); if (!lg || lgFT(p.id)) return; const ten = lgTenureT(p, t);
  L.ft[p.id] = { y: G.year, id: p.id, n: p.name, t, sty, hp: lg.hp, kind: lg.kind, ten, v: [], hm: null, as: false };
  p.fw = { y: G.year };
  const how = sty === 'pre' ? '시즌 개막을 앞두고' : sty === 'letter' ? '팬들에게 보내는 편지로' : '올스타 휴식기를 앞두고';
  say(`[은퇴 예고] ${p.name}(${ABBR[t]}, ${p.age}세)이(가) ${how} "이번 시즌이 마지막"이라고 발표했습니다 — ${lg.kind === 'hof' ? '명예의 전당 확실권 레전드' : `${ABBR[t]}에서 ${ten}시즌을 뛴 프랜차이즈 스타`}`, 'hot');
  if (t === G.user) addMsg({ from: '구단 프런트', type: 'lg_role', title: `마지막 시즌: ${p.name}`, data: { pid: p.id }, opts: [{ k: 'coach', l: '감독에게 맡기기' }, { k: 'star', l: '주전 출전 보장' }, { k: 'mentor', l: '출전 줄이고 젊은 선수 멘토' }], def: 'coach',
    body: `${p.name}이(가) 이번 시즌을 끝으로 은퇴합니다. 원정 경기마다 상대 구단이 헌정 행사를 준비하고, 우리 홈 마지막 경기는 은퇴 행사로 치릅니다.\n마지막 시즌 역할을 정해 주세요. 주전 보장은 출전 시간을 늘리고, 멘토는 출전을 줄이는 대신 젊은 선수 기분이 조금 오릅니다.` });
}
/* ── 하루 진행(awvDay 다음): 편지·올스타 무렵 예고, 영구결번식 ── */
function lgDay(S) {
  if (!S || S !== G.S || G.phase !== 'reg') return; const P = S.lgp || {};
  for (const id in P) { const x = P[id]; if (x.sty === 'pre' || x.done || S.day < x.d) continue; x.done = 1; const p = findPlayer(+id); if (p && typeof p.team === 'number') lgAnnounce(p, p.team, x.sty); }
  for (const j of lgOf().jr) if (j.st === 'sched' && j.y === G.year && S.day >= j.d) lgJersey(j);
}
/* ── 경기마다(정규시즌): 원정 헌정 · 원정 매진 수입 · 마지막 홈경기 기록 ── */
function lgGame(S, h, a, r) {
  const L = G.lg; if (!L || !S || S.poOn) return; const fs = Object.values(L.ft).filter(f => f.y === G.year); if (!fs.length) return;
  for (const f of fs) { const p = findPlayer(f.id); if (!p || (p.team !== h && p.team !== a)) continue; const box = p.team === h ? r.bh : r.ba, ln = box && box.find(x => x.id === p.id); if (!ln) continue;
    if (p.team === a) {   /* 원정: 그 도시 마지막 방문 */
      if (f.v.some(v => v[0] === h)) continue; f.v.push([h, S.day, ln.pts]); const former = lgTenureT(p, h) > 0, n = f.v.length;
      if (h === G.user) { const ff = typeof ensureFin === 'function' ? ensureFin() : null; if (ff) { const amt = Math.round(.6 * price(G.year) * 1000) / 1000; ff.cur.fw = (ff.cur.fw || 0) + amt; if (typeof finLog === 'function') finLog('fw', `${p.name} 페어웰 원정 매진 수입 ${fmt(amt)}`, amt); } }
      if (former || h === G.user || n === 1 || n % 6 === 0) say(`[페어웰 투어] ${p.name}, ${teamName(h)} 원정 마지막 방문 — ${former ? '친정 팬들의 기립 박수와 헌정 영상' : '헌정 영상과 기념 선물'} · ${ln.pts}점 (원정 매진)`, h === G.user ? 'hot' : 'news'); }
    else if (!f.hm && lgLastHome(S, h, p) === S.day) {   /* 마지막 홈경기: 박스 기록을 따로 남긴다 */
      const opp = a, win = r.ph > r.pa; f.hm = { d: S.day, opp, ph: r.ph, pa: r.pa, ln: { min: ln.min, pts: ln.pts, reb: ln.reb, ast: ln.ast, fgm: ln.fgm, fga: ln.fga, tpm: ln.tpm, tpa: ln.tpa } };
      say(`[마지막 홈경기] ${p.name} — 경기 전 은퇴 행사, ${ln.min}분 ${ln.pts}점 ${ln.reb}리바 ${ln.ast}어시(야투 ${ln.fgm}/${ln.fga}) · ${ABBR[h]} ${r.ph}-${r.pa} ${ABBR[opp]} ${win ? '승' : '패'}`, 'hot'); } }
}
/* 그 팀의 정규시즌 마지막 홈경기 날(일정에서) */
function lgLastHome(S, t, p) { const c = S.lgLH = S.lgLH || {}; if (c[t] == null) { let d = -1; S.sched.forEach((day, i) => { if (day.some(([h]) => h === t)) d = i; }); c[t] = d; } return c[t]; }
/* 마지막 홈경기 출전·사용률 보정(engine pxMins·pxGame이 부른다) — 그 경기만: 감독이 40분 안팎을 주고(정규 상한 42분) 슛 기회를 몰아준다 */
function lgHomePid(S, t) { const L = G.lg; if (!L || !S || S.poOn || S !== G.S) return null; for (const f of Object.values(L.ft)) { if (f.y !== G.year || f.hm) continue; const p = findPlayer(f.id); if (p && p.team === t && lgLastHome(S, t, p) === S.day) return p.id; } return null; }
function lgMins(S, t, act, mins, cap) {
  const pid = lgHomePid(S, t), i = pid == null ? -1 : act.findIndex(p => p.id === pid); if (i < 0) return mins;
  const want = Math.min(cap, Math.max(mins[i], 38 + 4 * lgH('hm', pid, G.year))), d = want - mins[i]; if (d <= 0) return mins; const os = mins.reduce((a, m, j) => j === i ? a : a + m, 0);
  return mins.map((m, j) => j === i ? want : Math.max(0, m - d * m / os));
}
function lgUsg(S, t, act, tgt, mins) {
  const pid = lgHomePid(S, t), i = pid == null ? -1 : act.findIndex(p => p.id === pid); if (i < 0) return; const tot = tgt.reduce((a, u, j) => a + u * mins[j], 0);
  tgt[i] = Math.min(.5, tgt[i] * 1.7); const rest = tot - tgt[i] * mins[i], r0 = tgt.reduce((a, u, j) => j === i ? a : a + u * mins[j], 0); if (r0 > 0) tgt.forEach((u, j) => { if (j !== i) tgt[j] = u * rest / r0; });
}
/* 우리 구단 마지막 시즌 역할(lg_role): 주전 보장 +4분 · 멘토 −6분(그 선수만, 다른 선수 비례) */
function lgRoleMins(t, act, mins) {
  if (t !== G.user || !G.lg) return mins; let out = mins;
  act.forEach((p, i) => { const f = lgFT(p.id); if (!f || !f.role || f.role === 'coach') return; const d = f.role === 'star' ? 4 : -6, w = clamp(out[i] + d, 0, 40), dd = w - out[i]; const os = out.reduce((a, m, j) => j === i ? a : a + m, 0);
    out = out.map((m, j) => j === i ? w : Math.max(0, m - dd * m / os)); });
  return out;
}
/* ── 올스타 특별 선발(2019 노비츠키·웨이드): 예고한 레전드가 뽑히지 않았으면 컨퍼런스 로스터에 한 명 더 ── */
function lgAllStar(sel) {
  const L = G.lg; if (!L) return; const ex = [];
  for (const f of Object.values(L.ft)) { if (f.y !== G.year) continue; const p = findPlayer(f.id); if (!p || typeof p.team !== 'number') continue; const c = conf(p.team);
    if (sel[c].includes(p.id)) continue; if (sel[c].length >= 14) continue;   /* 같은 컨퍼런스에 레전드가 둘이면 둘 다(전에는 13명에서 막혀 두 번째가 빠졌다, 2026-12-19) */ sel[c].push(p.id); f.as = true; ex.push(p); }
  if (ex.length) say(`올스타 특별 선발: 커미셔너가 ${ex.map(p => p.name).join(', ')}을(를) 특별 추천 — 마지막 시즌 레전드 헌정(정원 밖 추가)`, 'hot');
}
/* ── 오프시즌 은퇴 결정(engine offseasonRest가 부른다): 예고한 선수는 은퇴(드물게 번복), 나머지는 기존 확률 ── */
function lgRetDecide(p, t, u, pr) {
  const f = p.fw && p.fw.y === G.year ? p.fw : null; if (!f || f.rev) return u < pr;   /* offseasonRest는 G.year가 오르기 전(방금 끝난 시즌)에 돈다 */
  if (lgH('rev', p.id, G.year) < LG_REV && !p.injRet) { f.rev = 1; const L = lgOf(), x = L.ft[p.id]; if (x) x.rev = 1; say(`[은퇴 번복] ${p.name}이(가) "몸이 아직 된다"며 은퇴를 1년 미루기로 했습니다`, 'hot'); return false; }
  return true;
}
/* 은퇴 기록: 은퇴 목록·영구결번 예정·명예의 전당 후보·우리 구단 고문 제안 */
function lgRetired(p, t) {
  if (typeof atRetire === 'function') atRetire(p);   /* 역대 통산 기록 보관(atrec.js) */
  const L = lgOf(), hp = typeof hofPts === 'function' ? hofPts(p) : 0, ten = lgTenure(p), Y = G.year;   /* Y: 마지막으로 뛴 시즌(offseasonRest는 G.year가 오르기 전) */
  const sp = lgStarPts(p, hp); if (hp < 15 && !Object.values(ten).some(n => n >= LG_FR_YRS)) return;
  const e = { id: p.id, n: p.name, y: Y, t: typeof t === 'number' ? t : null, hp, sp, ten, num: p.real && p.real.num || null, fw: !!(p.fw && p.fw.y === Y) };
  L.ret.push(e); if (L.ret.length > 200) L.ret.shift();
  /* 영구결번: 그 구단 10시즌+ 이고 스타 점수 25+, 또는 7시즌+ 이고 스타 점수 50+ (구단마다, 은퇴 1~3년 뒤 홈경기) */
  for (const [ab, n] of Object.entries(ten)) { const tt = ABBR.indexOf(ab); if (tt < 0) continue; if (!((n >= LG_FR_YRS && sp >= 25) || (n >= 7 && sp >= 50))) continue;
    const dy = 1 + Math.floor(lgH('jry', p.id, ab) * 3); L.jr.push({ id: p.id, n: p.name, t: tt, num: e.num, seasons: n, y: Y + dy, d: 5 + Math.floor(lgH('jrd', p.id, ab) * 70), st: tt === G.user ? 'ask' : 'plan' }); }
  if (sp >= 30) L.hq.push({ id: p.id, n: p.name, t: e.t, hp, sp, ey: Y + 4, tries: 0 });
  if (typeof t === 'number' && t === G.user) addMsg({ from: '구단 프런트', type: 'lg_ofc', title: `은퇴 뒤 자리 제안: ${p.name}`, data: { pid: p.id, n: p.name }, opts: [{ k: 'none', l: '제안하지 않음' }, { k: 'adv', l: '구단 고문(연 $0.5M)' }, { k: 'amb', l: '홍보대사(연 $0.3M)' }], def: 'none',
    body: `${p.name}이(가) 우리 구단에서 은퇴했습니다. 구단 고문은 젊은 선수들의 기분을 조금 올리고, 홍보대사는 팬 지지를 조금 올립니다. 3시즌 계약입니다.` });
}
/* 영구결번식 */
function lgJersey(j) {
  if (j.st === 'done' || j.st === 'no') return; j.st = 'done'; const tm = teamName(j.t);
  say(`[영구결번] ${tm}이(가) ${j.n}의 ${j.num ? j.num + '번' : '등번호'}을 영구결번했습니다 — 구단에서 ${j.seasons}시즌`, j.t === G.user ? 'hot' : 'news');
  if (j.t === G.user && G.metrics) G.metrics.fan = Math.min(100, G.metrics.fan + 2);
}
/* ── 시즌 시작(개막): 영구결번 일정 · 지난 헌액 클래스 헌액식 · 은퇴 고문 효과 · 예고 계획 ── */
function lgSeasonStart() {
  const L = lgOf();
  for (const j of L.jr) { if (j.y !== G.year) continue; if (j.st === 'ask') { j.st = 'asking'; addMsg({ from: '구단 프런트', type: 'lg_jr', title: `영구결번 결정: ${j.n}`, data: { jn: j.n, jt: j.t, jy: j.y }, opts: [{ k: 'yes', l: '영구결번식 열기' }, { k: 'no', l: '하지 않음' }], def: 'yes',
      body: `${j.n}이(가) 우리 구단에서 ${j.seasons}시즌을 뛰고 은퇴했습니다. 이번 시즌 홈경기에서 ${j.num ? j.num + '번을 ' : ''}영구결번할까요? 행사하면 팬 지지가 조금 오릅니다.` }); }
    else if (j.st === 'plan') j.st = 'sched'; }
  const cls = L.hof.filter(h => h.y === G.year - 1 && !h.ind); if (cls.length) { for (const h of cls) h.ind = 1; say(`[명예의 전당] ${seasonLabel(G.year - 1)} 클래스 헌액식 — ${cls.map(h => h.n).join(', ')}`, 'hot'); }
  for (const o of L.ofc) { if (o.until < G.year) continue; if (o.since !== G.year) { const f = typeof ensureFin === 'function' ? ensureFin() : null; if (f) f.cur.osb = (f.cur.osb || 0) + (o.k === 'adv' ? .5 : .3) * price(G.year); } if (o.k === 'adv' && G.user != null) for (const p of G.teams[G.user]) if (p.age <= 24) p.mood = Math.min(100, (p.mood || 60) + 2); if (o.k === 'amb' && G.metrics) G.metrics.fan = Math.min(100, G.metrics.fan + 1); }
  lgPlan();
}
/* ── 명예의 전당 발표(플레이오프 중, 실제 4월): 은퇴 뒤 네 번째 해. 스타 점수 65+ 첫해 확정, 45~64 첫해 60%(뒤로 35%, 10번까지), 30~44 첫해 6%(뒤로 3%, 5번까지) ── */
function lgHofTick() {
  const L = G.lg; if (!L || !L.hq.length || L.hy === G.year || !G.po || ((G.po.day || 0) < 6 && !(G.poShown >= 2))) return; L.hy = G.year; const cls = [];
  for (const q of L.hq.slice()) { if (q.ey > G.year) continue; q.tries++; const u = lgH('hof', q.id, G.year), s = q.sp != null ? q.sp : q.hp, pr = s >= 65 ? 1 : s >= 45 ? (q.tries === 1 ? .6 : .35) : (q.tries === 1 ? .06 : .03);
    if (u < pr) { cls.push(q); L.hq.splice(L.hq.indexOf(q), 1); L.hof.push({ id: q.id, n: q.n, t: q.t, hp: q.hp, y: G.year, first: q.tries === 1 }); } else if (q.tries >= (s >= 45 ? 10 : 5)) L.hq.splice(L.hq.indexOf(q), 1); }
  if (L.hof.length > 120) L.hof.splice(0, L.hof.length - 120);
  if (cls.length) say(`[명예의 전당] ${seasonLabel()} 헌액자 발표 — ${cls.map(q => `${q.n}${q.tries === 1 ? '(첫 해)' : ''}`).join(', ')} · 헌액식은 다음 시즌 개막 전`, 'hot');
}
/* 소식함 결정 */
function lgByMsg(m, key) {
  const L = lgOf(), d = m.data || {};
  if (m.type === 'lg_role') { const f = lgFT(d.pid); if (f) f.role = key; m.res = key === 'star' ? '주전 출전 보장' : key === 'mentor' ? '멘토 역할(출전 감소)' : '감독에게 맡김'; if (key === 'mentor' && G.user != null) for (const p of G.teams[G.user]) if (p.age <= 24) p.mood = Math.min(100, (p.mood || 60) + 2); }
  else if (m.type === 'lg_jr') { const j = L.jr.find(x => x.n === d.jn && x.t === d.jt && x.y === d.jy); if (j) j.st = key === 'yes' ? 'sched' : 'no'; }
  else if (m.type === 'lg_ofc') { if (key !== 'none') { L.ofc.push({ id: d.pid, n: d.n, k: key, since: G.year, until: G.year + 2 }); const f = typeof ensureFin === 'function' ? ensureFin() : null, amt = (key === 'adv' ? .5 : .3) * price(G.year); if (f) f.cur.osb = (f.cur.osb || 0) + amt; say(`${d.n}, 우리 구단 ${key === 'adv' ? '고문' : '홍보대사'}로 합류`, 'hot'); } }
}
if (typeof module !== 'undefined') module.exports = { lgLegend, hofPts: typeof hofPts === 'function' ? hofPts : null };
