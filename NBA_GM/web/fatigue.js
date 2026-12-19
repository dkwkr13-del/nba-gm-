'use strict';
/* 플레이오프 피로·부상·출전 시간 관리 (룰_시즌수상 §16 피로도 누적·구간별 페널티, 룰_선수시스템 §54 부상 확률 공식, 룰_경기엔진 연장 피로 +10·연장 많을수록 부상 ↑,
   통합개발프롬프트 A.2 '정규시즌과 플레이오프의 로테이션·경기 준비 차이', '목표 분·파울·부상·연장으로 합리적 조정').
   - 범위: 플레이오프(정규시즌 피로·백투백은 load.js). 피로(0~130, 숨김)는 실제 출전 분에서 쌓인다.
     시작값: 정규시즌 평균 30분 초과분 × 2.5(최대 20)와 정규시즌 막판 피로 × 0.4(최대 30, load.js) 중 큰 값. 경기마다 +5×(분/36) + (분−28)×0.8(28분 초과분) + 연장 1회당 +10(30분 이상 뛴 선수, 룰).
     경기 다음 날(1일 휴식) −10(룰 §16), 경기가 없는 날(시리즈를 일찍 끝내고 기다림, 2일 휴식) −25(룰).
   - 구간(룰 §16): 31~60 '피로 누적' OVR −2, 61~80 '무거움' −4, 81~100 '한계 근접' −7, 100 초과 '한계 — 휴식 권고' −10.
     룰의 능력치 −5/−10/−20%를 경기력(OVR 점수)으로 옮긴 설계 추정값. 부상 확률은 §54 공식대로 60 초과 ×1.5, 80 초과 ×2.0.
   - 경기 중 부상: 출전 예정 분이 있는 선수마다 0.45% × PO_INJ_K × (예정 분 ÷ 30) × 의료진·시설 보정 × 피로 보정(경기별 해시, 주 난수 미사용).
     다친 선수는 그 경기의 25~75%만 뛰고(나머지는 동료가 나눠 맡는다), 전력도 그만큼 깎인다(대체 수준 OVR 72 가정). 결장 경기 수는 정규시즌과 같은 분포,
     플레이오프에서는 팀이 치른 경기 수로 센다. 정규시즌에서 다친 선수도 플레이오프 경기마다 하루씩 회복한다(이전에는 플레이오프 내내 멈춰 있었다).
   - 출전 시간 결정은 감독 권한(tactics.js 권한 표): 감독이 피로 구간을 보고 주전 분을 줄인다(36분·32분·휴식). 데이터 분석가·선수 조련가는 10만큼 일찍,
     베테랑 멘토는 10만큼 늦게 줄이고, 탈락 위기 경기는 15만큼 더 버틴다. 7차전은 휴식 없이 최대 36분 제한까지만. 복귀 관리 출전 제한(staff.js) 중이면 26분.
     GM은 감독·트레이너와의 대화(stafftalk.js)로 요청하고, 합의 또는 직권 지시가 S.poCap에 남는다. */
const FAT_WORD = ['정상', '피로 누적', '무거움', '한계 근접', '한계 — 휴식 권고'], FAT_PEN = [0, 2, 4, 7, 10];
const fatBand = f => f > 100 ? 4 : f > 80 ? 3 : f > 60 ? 2 : f > 30 ? 1 : 0;
const fatOf = (S, id) => (S && S.fat && S.fat[id]) || 0;
const fatInjMul = f => f > 80 ? 2 : f > 60 ? 1.5 : 1;   // 룰 §54
/* 플레이오프 부상 보정(2026-12-12, 실제 수준 맞춤 — 룰_경기엔진 [ENG-PX] '플레이오프 부상'):
   PO_INJ_K 경기 중 부상 확률 배수 — 플레이오프에선 가벼운 충돌·통증은 참고 뛴다(20분 이상 뛰는 플레이오프 선수 중 플레이오프 부상으로 1경기 이상 빠진 비율 9%, OJSM 2017).
   PO_THRU 이 경기 수 이하로 끝날 부상은 결장 없이 참고 뛴다(그 경기 중 출전 감소는 그대로). PO_GAP 정규시즌 끝 → 플레이오프 시작 사이 쉬는 날(플레이-인 포함 약 4~6일)을 경기 수로 환산한 회복.
   PO_PUSH 그 회복 뒤 남은 결장이 이 경기 수 이하인 선수는 플레이오프 1차전에 맞춰 복귀한다. PO_URG 그보다 긴 부상(시즌 아웃 제외)과 플레이오프 중 부상의 남은 결장 배수 — 플레이오프엔 복귀를 앞당긴다(설계 추정).
   경기 없는 날(시리즈를 일찍 끝내고 기다림)도 부상 1경기씩 회복한다. */
const PO_INJ_K = .45, PO_THRU = 1, PO_GAP = 3, PO_PUSH = 10, PO_URG = .7;
function poInjHeal(S, ts, n) { for (const t of ts) for (const p of G.teams[t]) { const o = S.inj[p.id]; if (!o || o.g === 999) continue; o.g -= n; if (o.g <= 0) { delete S.inj[p.id]; if (t === G.user) say(`${p.name} 부상 복귀`, 'injury'); if (typeof stfReturn === 'function') stfReturn(S, p, o); } } }
function fatInit(S) {   // playoffsAll: 정규시즌 부하를 시작값으로(+ 플레이오프 전 쉬는 날 부상 회복)
  const TS0 = Object.keys(G.teams).map(Number); poInjHeal(S, TS0, PO_GAP); for (const t of TS0) for (const p of G.teams[t]) { const o = S.inj[p.id]; if (!o || o.g === 999) continue; if (o.g <= PO_PUSH) o.g = 0; else o.g = Math.max(1, Math.round(o.g * PO_URG)); } poInjHeal(S, TS0, 0); S.fat = {}; S.poCap = {}; for (const t in G.teams) for (const p of G.teams[t]) { const ss = p.ss, mpg = ss && ss.g ? ss.min / ss.g : 0; const v = Math.max(mpg > 30 ? Math.min(20, Math.round((mpg - 30) * 2.5)) : 0, typeof rlPoSeed === 'function' ? rlPoSeed(p.id) : 0); if (v > 0) S.fat[p.id] = v; }
}
function fatPen(S, p) {   // strength 단위(OVR 점수). 플레이오프에서만
  let v = FAT_PEN[fatBand(fatOf(S, p.id))]; const h = S.poHurt && S.poHurt[p.id]; if (h != null) v += (1 - h) * Math.max(0, p.ovr - 72); return v;
}
const FAT_SHIFT = { '데이터 분석가': -10, '선수 조련가': -10, '베테랑 멘토': 10 };
function poCoachCap(S, t, p) {   /* 감독 판단 출전 상한(분, 0 = 휴식, 48 = 제한 없음) */
  const x = stfOf(t, 'hc'), f = fatOf(S, p.id) - (FAT_SHIFT[x && x.arch] || 0) - (S.poElim && S.poElim[t] ? 15 : 0), g7 = S.poGi === 7, ret = S.ret && S.ret[p.id];
  let c = f > 100 ? (g7 ? 36 : 0) : f > 80 ? (g7 ? 36 : 32) : f > 60 ? 36 : 48; if (ret && ret.lim > 0) c = Math.min(c, 26); return c;
}
function poCapOf(S, t, p) {   /* 실제 적용 상한: 우리 팀은 대화로 정한 것이 우선 */
  const c = t === G.user && S.poCap && S.poCap[p.id]; if (c) return c.v === 'rest' ? 0 : c.v === 'none' ? 48 : c.v; return poCoachCap(S, t, p);
}
const poCapWord = c => c === 0 ? '휴식(결장)' : c >= 48 ? '제한 없음' : c <= 26 ? `약 ${c}분(출전 제한)` : `약 ${c}분까지`;
function poMins(S, t, act) {   /* 플레이오프 출전 분 계획(합 240): 감독 로테이션 틀 → 휴식 선수 제외 → 상한 → 남는 시간은 벤치부터, 그다음 여유 있는 선수에게 */
  const M = poGMPG(t), cap = act.map(p => poCapOf(S, t, p)), out = act.map(() => 0); let k = 0;
  act.forEach((p, i) => { if (cap[i] === 0) return; out[i] = M[k] || 0; k++; });
  let ex = 0; act.forEach((p, i) => { if (out[i] > cap[i]) { ex += out[i] - cap[i]; out[i] = cap[i]; } });
  for (let pass = 0; pass < 3 && ex > .01; pass++) {
    const used = out.filter(v => v > 0).length; let nb = 0;   /* 벤치 투입은 출전 인원이 9명(플레이오프 로테이션 상한)이 될 때까지만 */
    const room = act.map((p, i) => cap[i] === 0 ? 0 : out[i] === 0 ? (used + nb++ < 9 ? (pass === 0 ? 14 : 20) : 0) : pass === 0 ? 0 : Math.max(0, cap[i] - out[i]));
    const tot = room.reduce((a, b) => a + b, 0); if (!tot) continue; const give = Math.min(ex, tot); act.forEach((p, i) => { out[i] += give * room[i] / tot; }); ex -= give;
  }
  return out;
}
function poMinsAdj(S, t, act, mins) {   /* 박스: 경기 중 부상 선수는 일찍 빠지고 동료가 나눠 맡는다 */
  const H = S.poHurt || {}; let d = 0; const m = mins.map((v, i) => { const h = H[act[i].id]; if (h == null) return v; d += v * (1 - h); return v * h; });
  if (d <= 0) return mins; const os = m.reduce((a, v, i) => H[act[i].id] != null ? a : a + v, 0); return m.map((v, i) => H[act[i].id] != null || !os ? v : v + d * v / os);
}
function fatPre(S, s, sid, g) {   /* 경기 전: 탈락 위기·경기 중 부상(해시) */
  S.poElim = {}; if (s.wb === 3) S.poElim[s.a] = 1; if (s.wa === 3) S.poElim[s.b] = 1; S.poHurt = {}; S.poThru = {};
  for (const t of [s.a, s.b]) { const R = promoteTargets(activeOf(S, t).sort((x, y) => y.est - x.est), t, poGMPG(t)).slice(0, 10), Mm = poMins(S, t, R);
    R.forEach((p, i) => { if (!Mm[i]) return; const pr = INJ_P * PO_INJ_K * Mm[i] / 30 * (typeof stfInjMul === 'function' ? stfInjMul(S, p, t) : 1) * (typeof facInjRate === 'function' && G.user != null ? facInjRate(t) : 1) * fatInjMul(fatOf(S, p.id)) * (typeof bioInjMul === 'function' ? bioInjMul(p) : 1);
      if (hrand(hsalt(), 'poinj', G.year, s.round, sid, g, p.id) < pr) S.poHurt[p.id] = .25 + .5 * hrand(hsalt(), 'poinjf', G.year, s.round, sid, g, p.id); }); }
}
function fatPost(S, s, sid, g, x, bx) {   /* 경기 뒤: 피로 누적·휴식 1일, 부상 확정, 결장 경기 차감, 합의된 출전 조정 기간 차감 */
  S.fat = S.fat || {}; const ot = (x && x.ot) || 0, played = {};
  if (bx) for (const L of [bx.bh, bx.ba]) for (const z of L) { played[z.id] = 1; const gain = 5 * z.min / 36 + Math.max(0, z.min - 28) * .8 + (z.min >= 30 ? 10 * ot : 0); S.fat[z.id] = clamp(fatOf(S, z.id) + gain, 0, 130); }
  for (const t of [s.a, s.b]) for (const p of G.teams[t]) {
    S.fat[p.id] = Math.max(0, fatOf(S, p.id) - 10); if (!S.fat[p.id]) delete S.fat[p.id];
    const o = S.inj[p.id]; if (o) { if (o.g !== 999) o.g--; if (o.g <= 0) { delete S.inj[p.id]; if (t === G.user) say(`${p.name} 부상 복귀`, 'injury'); if (typeof stfReturn === 'function') stfReturn(S, p, o); } }
  }
  for (const id of Object.keys(S.poHurt || {})) { const p = findPlayer(+id); if (!p || typeof p.team !== 'number') continue; const t = p.team, k = ['poinjg', G.year, s.round, sid, g, id].join('|'), r = hrand(k, 'r');
    let hi = 0; const ir = injRoll(() => hrand(k, 'u' + (hi++)), false, p); let n = ir.g;
    if (n !== 999 && typeof facInjLen === 'function' && G.user != null) n = Math.max(1, Math.round(n * facInjLen(t))); if (n !== 999 && typeof stfInjLen === 'function') n = Math.max(1, Math.round(n * stfInjLen(t)));
    let txt = ir.txt; const re = typeof stfReinj === 'function' ? stfReinj(S, p, n) : null; if (re) { n = re.g; txt = '재발 — ' + txt; }
    if (n !== 999 && n > PO_THRU) n = Math.max(PO_THRU + 1, Math.round(n * PO_URG));
    if (n !== 999 && n <= PO_THRU) { (S.poThru || (S.poThru = {}))[p.id] = 1; if (t === G.user) say(`[부상] ${p.name} — ${txt} (플레이오프 ${G.po.rounds[s.round]} ${g + 1}차전), 참고 뛰기로 함`, 'injury'); continue; }
    S.inj[p.id] = { g: n, txt, g0: n, po: 1, d: 82 + (s.round || 0) * 12 + g }; if (n === 999) S.inj[p.id].mt = ir.mt || 'oth'; if (typeof stfInjRec === 'function') stfInjRec(S, p, t, n, txt);
    const when = `플레이오프 ${G.po.rounds[s.round]} ${g + 1}차전 경기 중 부상`, len = n === 999 ? '시즌 아웃' : `약 ${n}경기 결장`;
    if (t === G.user) say(`[부상] ${p.name} — ${txt} (${when}, ${len})`, 'injury'); else if (p.ovr >= 80) say(`${p.name}(${ABBR[t]}) ${txt} — ${when}, ${len}`); }
  if (S.poCap) for (const id of Object.keys(S.poCap)) { const c = S.poCap[id]; if (c.sid === sid) { if (c.n != null) c.n--; if ((c.n != null && c.n <= 0) || !s.live) delete S.poCap[id]; } }
}
function fatIdle(S, rest) { S.fat = S.fat || {}; for (const t of rest) for (const p of G.teams[t]) { const v = fatOf(S, p.id) - 25; if (v > 0) S.fat[p.id] = v; else delete S.fat[p.id]; } poInjHeal(S, rest, 1); }   // 경기 없는 날(2일 휴식)
/* 화면용(말만): 우리 로테이션 각 선수의 피로 구간·감독 계획·부상 */
function poLoadRows(t) {
  const S = G.S; if (!S || !G.po) return []; const R = promoteTargets(G.teams[t].filter(p => !S.inj[p.id]).sort((x, y) => y.est - x.est), t, poGMPG(t)).slice(0, 10), Mm = poMins(S, t, R);
  return R.map((p, i) => ({ p, f: fatBand(fatOf(S, p.id)), cap: poCapOf(S, t, p), coach: poCoachCap(S, t, p), plan: Mm[i] >= 2 ? Math.round(Mm[i]) : 0, dir: S.poCap && S.poCap[p.id] })).concat(G.teams[t].filter(p => S.inj[p.id]).map(p => ({ p, inj: S.inj[p.id] })));
}
