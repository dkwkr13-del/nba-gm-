'use strict';
/* 팀 케미스트리·선수 궁합 (룰_내러티브이벤트 Team Chemistry System·CM-01·LE-CNF-01, 룰_경기엔진 케미 보정, 룰_선수시스템 HD-03/04/10, 룰_팀운영 #60, 룰_AI시스템UI 케미 자동 갱신)
   ─ 숨은 값: 팀 케미(0~100), 선수 성격 축(기존 5축 ego·patience·loyalty·security·winning + 이번에 더한 사회성 2축 lead(리더십)·temper(다혈질)).
     화면에는 말(단단함/좋음/보통/균열/독성)·추세·드러난 사건만. 숫자·성격 점수는 내보내지 않는다.
   ─ 근거: 케미는 실제 로스터에서만 계산한다. ① 로테이션 선수 쌍의 궁합(주인공 경쟁·같은 자리 출전 경쟁·다혈질끼리·멘토) ② 리더·분위기 파괴자
           ③ 기분(출전 불만) ④ 최근 10경기 성적 ⑤ 새 얼굴 적응(함께 뛴 경기 수) ⑥ 감독 재임 ⑦ 사건 충격(소문을 들은 선수의 충돌 등, 서서히 회복).
   ─ 경기 영향: 엔진 마진(점수)에 작은 보정(chemEdge) — 보정 자체는 난수를 쓰지 않는다(정규 시간 동점이 바뀌면 기존 연장 규칙대로 난수 사용 → 같은 시드면 재현됨).
     룰의 ±8~15%보다 약하게 잡았다(밸런스 미확정, 장기 시뮬로 확인).
   ─ 주 난수열(RNG.s) 미사용(hrand). talk.js(personOfPlayer) 뒤, rumor.js 앞에 로드. */

const CH_BANDS = [[85, '단단함'], [65, '좋음'], [45, '보통'], [25, '균열'], [0, '독성']];
const chWord = v => CH_BANDS.find(b => v >= b[0])[1];
const CH_WHY = { ego: '주인공 경쟁', minutes: '같은 자리 출전시간 경쟁', temper: '불같은 성격끼리 부딪힘', tone: '말투가 맞지 않음', mentor: '베테랑이 어린 선수를 챙김', winning: '이기려는 마음이 통함', spotlight: '둘 다 관심의 중심에 서고 싶어 함', pro: '자기 관리에 철저한 선수끼리 서로 자극을 줌' };

function ensureChem() {
  if (!G || !G.teams) return null;
  if (!G.chem) { G.chem = { v: {}, shock: {}, form: {}, log: [], known: [], band: {}, ev: {} };
    for (const t in G.teams) { G.chem.v[t] = 55 + Math.round(hrand('chem0', G.year, t) * 12); for (const p of G.teams[t]) { p.chT = +t; p.chG = 30; } } }
  return G.chem;
}
/* 성격: 저장된 인물 기록이 있으면 그것(대화로 바뀌는 trust·tension 포함), 없으면 같은 해시로 계산만 한다(AI 선수 450명을 저장하지 않음) */
function chTraits(p) {
  const q = G.people && G.people['PL' + p.id], r = k => hrand('trait', p.id, k);
  const b = q || { ego: r('ego'), patience: r('pat'), loyalty: r('loy'), security: r('sec'), winning: r('win'), tone: TONES[Math.floor(r('tone') * 4)] };
  const lead = clamp(r('lead') * .75 + (p.age >= 29 ? .25 : p.age >= 26 ? .1 : 0), 0, 1), temper = r('tmp');
  if (q && q.lead == null) { q.lead = lead; q.temper = temper; }
  /* 세분화한 4축(룰: 성격 세분화) — 성실·자기관리(work), 금전 지향(money), 관심 욕구(media), 지시 순응(coach). 기존 축과 약하게 이어지게 해시로 계산하고, 저장된 인물 기록이 있으면 같은 값을 남긴다 */
  const x = { work: clamp(r('work') * .7 + b.winning * .3 + (p.age >= 30 ? .08 : 0), 0, 1), money: clamp(r('money') * .7 + (1 - b.loyalty) * .3 + (p.age >= 30 ? .06 : 0), 0, 1),
    media: clamp(r('media') * .7 + b.ego * .3 + (p.est >= 80 ? .12 : 0), 0, 1), coach: clamp(r('coach') * .55 + (1 - b.ego) * .3 + b.patience * .15, 0, 1) };
  if (q && q.work == null) Object.assign(q, x);
  return Object.assign({ lead, temper }, x, b, q ? { lead: q.lead, temper: q.temper } : {});
}
function chRot(t) { return (G.teams[t] || []).filter(p => p.mpg > 0).sort((a, b) => b.mpg - a.mpg).slice(0, 10); }
/* 쌍 궁합: 실제 역할(배정 출전시간·추정 능력·포지션·나이) × 성격. 반환 { v, why } (why: 가장 큰 요인) */
function chPair(a, b, A, B) {
  let v = 0, why = null, w = 0; const f = (d, k) => { v += d; if (Math.abs(d) > Math.abs(w)) { w = d; why = k; } };
  if (A.ego > .72 && B.ego > .72 && a.mpg >= 30 && b.mpg >= 30 && a.est >= 76 && b.est >= 76) f(-2.5, 'ego');           // CM-01: 주인공 둘
  if (posKo(a) === posKo(b) && Math.abs(a.est - b.est) <= 3) { const hi = a.mpg >= b.mpg ? [a, A, b, B] : [b, B, a, A];
    if (hi[2].mpg <= 22 && hi[3].ego > .6) f(-1.5, 'minutes'); }                                                           // 같은 자리, 비슷한 실력, 밀린 쪽이 자기주장 강함
  if (A.temper > .78 && B.temper > .78) f(-1, 'temper');
  if ((A.tone === '직설적' && B.tone === '감정적') || (A.tone === '감정적' && B.tone === '직설적')) f(-.5, 'tone');
  if (A.tone === '유머러스' || B.tone === '유머러스') v += .15;
  const vet = a.age >= 30 ? [a, A, b] : b.age >= 30 ? [b, B, a] : null; if (vet && vet[1].lead > .6 && vet[2].age <= 23) f(1.5, 'mentor');
  if (A.winning > .7 && B.winning > .7) f(.5, 'winning');
  if (A.media > .78 && B.media > .78 && a.est >= 74 && b.est >= 74) f(-1.2, 'spotlight');          // 성격 세분화: 스포트라이트를 나눠야 하는 두 스타
  if (A.work > .78 && B.work > .78) f(.8, 'pro');                                                      // 성실한 선수끼리 훈련 분위기를 만든다
  return { v, why };
}
function chPairs(t) { const R = chRot(t), T = R.map(chTraits), out = []; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const x = chPair(R[i], R[j], T[i], T[j]); if (x.v) out.push({ a: R[i], b: R[j], v: x.v, why: x.why }); } return out; }
const chLeaders = t => chRot(t).filter(p => { const T = chTraits(p); return T.lead > .75 && p.age >= 27 && (p.mood || 60) >= 45; });
const chDestroyers = t => chRot(t).filter(p => { const T = chTraits(p); return T.ego > .8 && T.temper > .7 && (p.mood || 60) < 45; });
/* 목표 케미: 요인별 기여(설명용 목록도 함께) */
function chTarget(t) {
  const C = ensureChem(), R = chRot(t), parts = []; if (!R.length) return { v: 50, parts };
  const pv = clamp(chPairs(t).reduce((a, x) => a + x.v, 0) * 1.2, -20, 15); parts.push(['pairs', pv]);
  const ld = Math.min(2, chLeaders(t).length) * 3.5, ds = chDestroyers(t).length * -6; parts.push(['lead', ld], ['destroy', ds]);
  const mood = (R.reduce((a, p) => a + (p.mood || 60), 0) / R.length - 60) * .4; parts.push(['mood', mood]);
  const fm = C.form[t] || [], form = fm.length >= 4 ? (fm.reduce((a, x) => a + x, 0) / fm.length - .5) * 20 : 0; parts.push(['form', form]);
  const cont = R.filter(p => (p.chG || 0) >= 15).length / R.length, ct = (cont - .85) * 20; parts.push(['new', ct]);
  const St = typeof ensureStaff === 'function' ? ensureStaff() : null, hc = St && St.t && St.t[t] && St.t[t].hc, co = hc && !hc.interim && hc.since != null && hc.since <= G.year - 2 ? 3 : 0; parts.push(['coach', co]);
  return { v: clamp(47 + pv + ld + ds + mood + form + ct + co, 0, 100), parts };   // 기준 47: 평범한 팀이 '보통'(45~64) 한가운데쯤
}
const chemOf = t => { const C = ensureChem(); return C ? (C.v[t] != null ? C.v[t] : 55) : 55; };
function chemEdge(t) { if (!G || !G.chem || G.chem.v[t] == null) return 0; const v = chemOf(t) + (G.chem.shock[t] || 0); return v >= 85 ? 1.5 : v >= 65 ? .7 : v >= 45 ? 0 : v >= 25 ? -.8 : -2; }   // 점수 마진(엔진). 15점 차 ≈ 승률 ±4%p 수준
function chemShock(t, d, why) { const C = ensureChem(); if (!C) return; C.shock[t] = clamp((C.shock[t] || 0) + d, -25, 15); if (t === G.user && why) chLog(why, d); }
function chLog(txt, d) { const C = ensureChem(); C.log.push({ d: dateStr(), txt, s: d > 0 ? 1 : d < 0 ? -1 : 0 }); if (C.log.length > 60) C.log.shift(); }
function chKnow(a, b, why, how) { const C = ensureChem(); if (C.known.some(k => k.y === G.year && ((k.a === a.id && k.b === b.id) || (k.a === b.id && k.b === a.id)))) return; C.known.push({ y: G.year, a: a.id, b: b.id, why, how, d: dateStr() }); if (C.known.length > 40) C.known.shift(); }

/* 매 경기일(playDay 뒤): 새 얼굴·함께 뛴 경기·최근 성적 갱신 → 목표로 8%씩 다가감, 충격은 하루 6%씩 회복 */
function chemDay() {
  const C = ensureChem(); if (!C || G.phase !== 'reg' || !G.S) return; const S = G.S, d = S.day;
  const played = new Set(); for (const g of G.lastDay || []) { played.add(g.h); played.add(g.a); const w = g.ph > g.pa ? g.h : g.a; for (const t of [g.h, g.a]) { const f = C.form[t] || (C.form[t] = []); f.push(t === w ? 1 : 0); if (f.length > 10) f.shift(); } }
  for (const t in G.teams) { const T = +t;
    for (const p of G.teams[t]) { if (p.chT !== T) { const tr = chTraits(p); p.chT = T; p.chG = 0; chemShock(T, -(1.5 + tr.ego * 2) + (tr.lead > .75 ? 1.5 : 0), T === G.user ? `새 얼굴 합류: ${p.name} — 손발을 맞추는 중` : null); } else if (played.has(T)) p.chG = (p.chG || 0) + 1; }
    if (T === G.user) for (const p of chRot(T)) { const tr = chTraits(p); if ((p.mood || 60) < 35 && tr.ego > .7) chemShock(T, -.3); }   // 출전 불만이 라커룸으로 번짐(월 −5 수준)
    const tg = chTarget(T).v; C.v[t] = clamp(Math.round((C.v[t] + (tg - C.v[t]) * .08) * 10) / 10, 0, 100); C.shock[t] = Math.round((C.shock[t] || 0) * .94 * 100) / 100; }
  chBandWatch(d);
}
// 우리 팀 분위기 단계가 바뀌면 감독 보고(내려갈 때 소식함 · 올라갈 때 뉴스). 단계당 시즌 1회
function chBandWatch(d) {
  const u = G.user; if (u == null || d < 8) return; const C = G.chem, w = chWord(chemOf(u) + (C.shock[u] || 0)), prev = C.band[u]; C.band[u] = w; if (!prev || prev === w) return;
  const order = CH_BANDS.map(b => b[1]), down = order.indexOf(w) > order.indexOf(prev), key = G.year + w; C.ev[key] = C.ev[key] || 0; if (C.ev[key]) return; C.ev[key] = 1;
  const why = chWhyWords(u).slice(0, 3).join(' · ') || '뚜렷한 한 가지 이유는 없습니다';
  if (down) addMsg({ from: coachName(u), type: 'chem', title: `[라커룸] 분위기가 '${w}' 쪽으로 기울었습니다`, body: `라커룸 분위기가 '${prev}'에서 '${w}'(으)로 바뀌었습니다. 코치진이 보는 이유: ${why}.\n선수 면담에서 '라커룸 분위기'를 물어보면 선수 시각을 들을 수 있습니다.` });
  else say(`[라커룸] ${teamName(u)} 분위기 '${w}' — ${why}`, 'hot');
}
const coachName = t => { const St = typeof ensureStaff === 'function' ? ensureStaff() : null, hc = St && St.t && St.t[t] && St.t[t].hc; return hc ? `${hc.name} 감독` : '코치진'; };
// 말로 된 이유(숫자 없음). 쌍 궁합은 드러난 것(사건·면담)만 이름을 밝힌다
function chWhyWords(t) {
  const { parts } = chTarget(t), C = ensureChem(), L = [];
  const P = Object.fromEntries(parts);
  if (P.form >= 4) L.push([P.form, '최근 성적이 좋아 분위기가 산다']); if (P.form <= -4) L.push([P.form, '연패가 쌓이며 서로 예민해졌다']);
  if (P.new <= -4) L.push([P.new, '새 얼굴이 많아 아직 손발이 덜 맞는다']); if (P.new >= 3) L.push([P.new, '오래 함께 뛴 선수가 많다']);
  if (P.lead > 0) L.push([P.lead, `라커룸 리더(${chLeaders(t).slice(0, 2).map(p => p.name).join(', ')})가 중심을 잡는다`]);
  if (P.destroy < 0) L.push([P.destroy, '불만을 겉으로 드러내는 선수가 있다']);
  if (P.mood <= -3) L.push([P.mood, '출전·역할 불만이 쌓여 있다']); if (P.mood >= 3) L.push([P.mood, '선수들 기분이 대체로 좋다']);
  if (P.pairs <= -3) L.push([P.pairs, '로테이션 안에 서로 맞지 않는 조합이 있다']); if (P.pairs >= 3) L.push([P.pairs, '서로 잘 맞는 조합이 많다']);
  if (P.coach > 0) L.push([P.coach, '감독 체제가 자리를 잡았다']);
  if ((C.shock[t] || 0) <= -3) L.push([C.shock[t], '최근 라커룸 사건의 여파가 남아 있다']);
  return L.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])).map(x => x[1]);
}
// 시즌 전환: 절반은 이어지고 절반은 평균(55)으로
function chemSeason() { const C = ensureChem(); if (!C) return; for (const t in C.v) { C.v[t] = Math.round((C.v[t] + 55) / 2); C.shock[t] = 0; C.form[t] = []; } C.band = {}; }

/* 소문을 들은 우리 선수: 기분 하락, 성격에 따라 동료와 충돌(룰_팀운영 #60 오보 → 케미 −5, LE-CNF-01 갈등 유출 선택지) */
function chemRumorHit(X, r) {
  if (!X || X.team !== G.user || G.phase !== 'reg') return; const C = ensureChem(), tr = chTraits(X), day = G.S.day;
  X.mood = clamp((X.mood || 60) - Math.round(1 + tr.media * 2), 0, 100);   // 관심 욕구가 큰 선수일수록 보도에 크게 흔들린다(1~3, 평균 2 유지·정수)
  const k = 'clash' + G.year + '_' + X.id; if (C.ev[k]) return;
  if (!(tr.patience < .4 || tr.temper > .7 || tr.media > .85) || hrand('chclash', r.id, X.id) >= .6) return; C.ev[k] = 1;
  const mates = chRot(G.user).filter(p => p !== X), pr = mates.map(p => [p, chPair(X, p, tr, chTraits(p))]).sort((a, b) => a[1].v - b[1].v), same = mates.filter(p => posKo(p) === posKo(X)).sort((a, b) => b.est - a.est)[0];
  const Y = pr.length && pr[0][1].v < 0 ? pr[0][0] : same || mates[0]; if (!Y) return; const why = pr.length && pr[0][0] === Y && pr[0][1].why ? pr[0][1].why : 'minutes';
  chemShock(G.user, -5, `${X.name}, 트레이드설 보도 뒤 훈련 중 ${Y.name}와 언쟁`); Y.mood = clamp((Y.mood || 60) - 2, 0, 100); chKnow(X, Y, why, '훈련 중 언쟁');
  remember('PL' + X.id, 'locker_clash', `트레이드설 뒤 ${Y.name}와 충돌`);
  addMsg({ from: coachName(G.user), type: 'chem_clash', crit: true, due: day + 3, title: `[라커룸] ${X.name}–${Y.name} 훈련 중 언쟁`, body: `${r.rep ? rmRep(r.rep).outlet + '의 ' : ''}트레이드설 보도 뒤 ${X.name}이(가) 예민해졌고, 오늘 훈련 중 ${Y.name}와 언성을 높였습니다. 코치진은 둘 사이를 '${CH_WHY[why]}'(으)로 봅니다. 기자들도 낌새를 챘습니다. 어떻게 하시겠습니까?`,
    opts: [{ k: 'joint', l: '둘을 불러 공동 면담' }, { k: 'player', l: `${X.name} 편에 선다(감독에게 자제 요청)` }, { k: 'coach', l: '감독에게 맡긴다(팀 규율 우선)' }, { k: 'press', l: `공개 성명: "${X.name}은(는) 트레이드 대상이 아니다"` }], def: 'coach', data: { pid: X.id, y: Y.id, rid: r.id } });
}
function chemClashDecide(m, key) {
  const X = findPlayer(m.data.pid), Y = findPlayer(m.data.y), u = G.user; if (!X || !Y || X.team !== u) { m.res = '대상 선수가 팀에 없습니다'; return; }
  const tx = chTraits(X), pl = personOfPlayer(X), St = typeof ensureStaff === 'function' ? ensureStaff() : null, hc = St && St.t[u] && St.t[u].hc;
  if (key === 'joint') { const ok = pl.trust >= 0 && tx.temper < .9; chemShock(u, ok ? 4 : 1, ok ? `공동 면담 — ${X.name}·${Y.name} 화해` : `공동 면담 — 어색하게 마무리`); X.mood = clamp(X.mood + (ok ? 3 : 0), 0, 100); Y.mood = clamp(Y.mood + (ok ? 3 : 0), 0, 100); m.res = ok ? '공동 면담 — 둘이 악수하고 끝냄' : '공동 면담 — 앙금이 남음'; remember(pl.id, 'meeting_joint', ok ? '단장이 중재해 화해' : '중재 면담이 어색하게 끝남'); }
  else if (key === 'player') { X.mood = clamp(X.mood + 6, 0, 100); Y.mood = clamp(Y.mood - 5, 0, 100); chemShock(u, 1, `${X.name} 편을 들어 진정시킴`); if (hc && typeof cTrust === 'function') cTrust(hc, -1, '선수 충돌에서 단장이 선수 편을 들었다'); m.res = `${X.name} 편 — 감독은 서운해함`; }
  else if (key === 'coach') { X.mood = clamp(X.mood - 4, 0, 100); chemShock(u, chLeaders(u).length ? 3 : 1, '감독이 팀 규율로 정리'); if (hc && typeof cTrust === 'function') cTrust(hc, 1, '선수 충돌 정리를 감독에게 맡겼다'); m.res = '감독에게 맡김'; }
  else if (key === 'press') { X.mood = clamp(X.mood + 8, 0, 100); chemShock(u, 3, `공개 성명으로 ${X.name} 잔류 의사 표명`); G.metrics.media = clamp(G.metrics.media + 1, 0, 100); if (typeof pubSayAdd === 'function') pubSayAdd({ kind: 'keep', pid: X.id, txt: `"${X.name}은(는) 트레이드 대상이 아니다."` }); remember(pl.id, 'gm_public_keep', '단장이 공개적으로 잔류를 약속'); m.res = '공개 성명 — 발언이 기록됨'; }
}

/* 면담 질문 '라커룸 분위기는 어떤가?' — 선수 시각(성격에 따라 말이 다름). 자기와 가장 안 맞는 동료가 있으면 이름을 말하고(드러난 궁합으로 기록), 없으면 좋은 쪽을 말한다 */
function chemMeetLine(p, pl) {
  const u = G.user, tr = chTraits(p), mates = chRot(u).filter(q => q !== p).map(q => [q, chPair(p, q, tr, chTraits(q))]).sort((a, b) => a[1].v - b[1].v), w = chWord(chemOf(u) + (ensureChem().shock[u] || 0));
  const worst = mates.find(x => x[1].v <= -1), best = mates.slice().reverse().find(x => x[1].v >= 1), ld = chLeaders(u).filter(q => q !== p)[0];
  let s = { 단단함: '분위기는 정말 좋습니다. 서로 믿고 뜁니다.', 좋음: '대체로 괜찮습니다.', 보통: '나쁘진 않은데, 아주 끈끈하다고 하긴 어렵네요.', 균열: '솔직히 말씀드리면 조금 갈라져 있습니다.', 독성: '지금 라커룸은 최악입니다. 다들 각자 놀아요.' }[w];
  if (worst && (pl.ego > .5 || pl.tone === '직설적' || hrand('chm', p.id, G.year) < .5)) { s += ` ${worst[0].name}와는 ${{ ego: '누가 공을 쥐느냐로 자주 부딪힙니다', minutes: '같은 자리라 아무래도 신경이 쓰입니다', temper: '둘 다 성격이 불같아서요', tone: '말하는 방식이 잘 안 맞습니다' }[worst[1].why] || '잘 안 맞습니다'}.`; chKnow(p, worst[0], worst[1].why, `${p.name} 면담`); }
  else if (best) { s += ` ${best[0].name}와는 ${{ mentor: '많이 배우고 있습니다', winning: '이기는 이야기만 합니다', ego: '잘 맞습니다' }[best[1].why] || '잘 맞습니다'}.`; }
  if (tr.media > .75 && hrand('chmm', p.id, G.year) < .7) { s += ' 요즘 취재진이 많이 찾아오는데, 저는 그게 나쁘지 않습니다.'; if (typeof psObs === 'function') psObs(p, 'media', '+', '면담(라커룸 분위기)', '취재진 관심이 늘어난 걸 반겼다'); }
  else if (tr.work > .75 && hrand('chmw', p.id, G.year) < .7) { s += ' 훈련 분위기만큼은 제가 앞장서서 챙기고 있습니다.'; if (typeof psObs === 'function') psObs(p, 'work', '+', '면담(라커룸 분위기)', '훈련 분위기를 스스로 챙긴다고 말했다'); }
  if (ld && !(best && best[0] === ld && !worst)) s += worst ? ` 그래도 ${ld.name}이(가) 중심을 잡아 줍니다.` : ` ${ld.name}이(가) 중심을 잘 잡아 주고요.`;
  return s;
}
/* FA: 라커룸 평판이 나쁜 팀은 이기고 싶어 하는 선수가 꺼린다(wait.js FA 답변에서 사용) */
function chemFaWorry(p) { const u = G.user, C = ensureChem(), w = chWord(chemOf(u) + ((C && C.shock[u]) || 0)), tr = chTraits(p); return (w === '독성' || w === '균열') && tr.winning > .6 ? w : null; }

// ── 화면: 선수단 '라커룸' 카드 (말·사건만) ──
function chemTrend(u) { const C = ensureChem(), tg = chTarget(u).v + (C.shock[u] || 0), v = chemOf(u) + (C.shock[u] || 0); return tg - v > 4 ? '좋아지는 중' : v - tg > 4 ? '나빠지는 중' : '큰 변화 없음'; }
function chemSocial(p) { const T = chTraits(p), L = []; if (T.lead > .75 && p.age >= 27) L.push('리더형'); if (T.temper > .78) L.push('다혈질'); if (T.ego > .8) L.push('자기주장 강함'); if (T.ego < .25 && T.winning > .6) L.push('팀 우선'); if (T.tone === '유머러스') L.push('분위기 메이커'); return L; }
function chemCard() {
  const C = ensureChem(), u = G.user; if (!C || u == null) return ''; const v = chemOf(u) + (C.shock[u] || 0), w = chWord(v), cls = w === '단단함' || w === '좋음' ? 'good' : w === '보통' ? '' : 'warn';
  const why = chWhyWords(u).slice(0, 4), news = G.teams[u].filter(p => (p.chG || 0) < 15 && p.chT === u).map(p => p.name), K = C.known.filter(k => k.y === G.year && [k.a, k.b].every(id => { const q = findPlayer(id); return q && q.team === u; })).slice(-4);
  const ld = chLeaders(u).map(p => p.name);
  return `<div class="card mb-12"><h3>라커룸 분위기 <span class="tag ${cls}">${w}</span> <span class="r small muted">${chemTrend(u)} · 코치진 보고(숫자 비공개)</span></h3>
    <div class="small">${why.length ? why.map(x => '· ' + esc(x)).join('<br>') : '· 아직 판단할 만큼 경기를 치르지 않았습니다.'}</div>
    ${news.length ? `<div class="small mt-6">적응 중인 새 얼굴: ${news.map(esc).join(', ')}</div>` : ''}${ld.length && !why.some(x => /라커룸 리더/.test(x)) ? `<div class="small mt-6">라커룸 리더: ${ld.map(esc).join(', ')}</div>` : ''}
    ${K.length ? `<div class="small mt-6">드러난 마찰: ${K.map(k => `${esc(findPlayer(k.a).name)} ↔ ${esc(findPlayer(k.b).name)} (${CH_WHY[k.why] || '불화'} · ${esc(k.how)})`).join(', ')}</div>` : ''}
    ${C.log.length ? `<div class="small muted mt-6">최근: ${C.log.slice(-3).reverse().map(l => `${l.d.slice(5)} ${esc(l.txt)}`).join(' / ')}</div>` : ''}
    <div class="small dim mt-6">분위기는 경기력에 작게 반영됩니다. 선수 성향·궁합 점수는 공개되지 않으며, 마찰은 사건이나 면담으로 드러난 것만 표시합니다.</div></div>`;
}
