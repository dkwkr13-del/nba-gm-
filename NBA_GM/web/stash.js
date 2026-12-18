'use strict';
/* 드래프트 심화: 해외 잔류(Draft-and-Stash) 권리 · 2라운드 지명 포기
   룰: 룰_드래프트 §41·드래프트 프로세스 4, 드래프트_드래프트데이 2-3(포기 픽·국제 선수 권리)·4(해외 잔류 선언 15%)·7-1③, 룰_드래프트 해외 스태시 시뮬(성과 롤·3시즌 연속 Dominant 데뷔 선언·부상 시 성장 정지)
   ─ 스태시: 해외 출신(p.overseas) 지명자는 ① 선수 '해외 잔류 선언'(해시 15%, 강제) ② 우리는 선택(즉시 합류/스태시), AI는 순번별 확률로 스태시.
     스태시 선수는 로스터·페이롤·캡에서 빠지고(G.stash), 구단이 드래프트 권리를 최대 3시즌(지명 연도+3) 보유한다.
     매 오프시즌(offseasonRest): 해외 성장(난수 소모 없는 해시 롤)·부상 8%(그 해 성장 정지)·관측 기록(득점·역할)·3시즌 연속 지배적 활약이면 NBA 데뷔 선언.
     합류 계약: 루키 스케일(지명 순번 기준, 1라운드 4년·해마다 인상·3·4년차 팀 옵션/2라운드 2~4년), 로스터 자리 필요. 권리가 만료되면 다음 드래프트 클래스로 재진입(G.reentry).
     AI는 데뷔 선언 또는 마지막 해에 자리가 있으면 합류시킨다.
   ─ 권리 트레이드(드래프트_드래프트데이 2-3: 기간 내 가능, 픽 가치의 20~50%): 트레이드 화면·협상실·AI 시장에서 선수처럼 거래(급여 0·로스터 미포함, trade_talk.js isRight/moveAsset).
     AI 평가(stashVal, 숨은 값)는 원 지명 순번 가치표×20~50%: 공개 관측(해외 역할·연속 지배적 활약·데뷔 선언·부상·남은 기간)만 본다. AI끼리 지명권 1~2장으로 사고팔고, 우리 권리에도 매입 제안을 보낸다. 급여가 오가지 않는 거래는 에이프런 제한에서 제외(trade_talk.js).
   ─ 지명 포기: 2라운드 차례에 로스터가 이미 15명 이상이면 포기(또는 포기 대신 현금 $1M×물가) 가능. AI도 같은 조건에서 해시 3%로만 포기(실제로 거의 없음 — 대부분 지명 후 해외 잔류·투웨이). 포기한 순번은 '미지명'(선수는 UDFA 시장으로).
   ─ 2라운드 계약(드래프트_드래프트데이 4-1·4-2, 룰_드래프트 프로세스 4): 2라운드 지명자는 2~4년 비보장 계약(p.ng2, engine r2Years) — 정규시즌 개막 전 방출하면 데드캡 없음.
     '보장 조건 분쟁'(해시 20%, 우리 지명자): 수용 → 완전 보장(계약 연수 그대로, p.ng2 해제·기분 상승) / 거부 → 비보장 유지, 캠프 경쟁 구도(기분 하락·캠프 버블 대상).
     서머리그 기록 등급(summer.js)을 보고 개막 전 '보장 전환' 또는 방출을 선수단 화면에서 결정. AI는 분쟁 없이 비보장으로 두고 로스터 정리 때 데드캡 없이 방출.
   ─ 1라운드 계약·합류(2026-12-16 실제 규칙으로 수정): 1라운드 연봉은 루키 스케일의 80~120%이고 거의 모두 120%(게임 슬롯 = rookieSal = 상한)에 사인한다.
     신인이 돈으로 버틸 여지는 없다 — 사인하지 않으면 지명 구단이 권리를 쥐고 있어 NBA 다른 팀에서 뛸 수 없다. 그래서 실제 갈등은 '행선지'다:
     [합류 거부] 우리 상위 10픽 3%(해시): 선수 측이 우리 팀 합류를 원치 않아 사인을 미루고 트레이드를 원함(1999 2순위 스티브 프랜시스 → 밴쿠버 거부, 두 달 만에 휴스턴 트레이드).
       트레이드 추진 → 공개 트레이드 요청(market.js trq, 우리가 '추진' 답한 상태로)으로 시장에 나옴 / 설득 → 해시 50% 합류(기분 -3), 아니면 캠프 불참(기분 -10·캠프 점수 감점, 그 사이 트레이드 추진 전환 가능)
       캠프 불참이 개막까지 이어지면 슬롯대로 합류(기분 -6, 캠프를 건너뛴 컨디션 조절로 5경기 결장).
     [하위 지명 자극] 빅보드보다 5순위 이상 밀린 지명자 10%: 연봉은 그대로(슬롯), '증명하겠다'는 반발 심리 성장 가산 v15 — 알림만.
   저장: G.stash(선수 객체 배열, p.stash 상태), G.reentry, 지명 로그 항목 e.stash/e.pass. 숨은 OVR은 화면에 쓰지 않는다(관측 득점·역할 라벨과 추정 OVR만). */
const STASH_YEARS = 3, PASS_CASH = 1.0, PASS_ROSTER = 15;
const stashList = () => G.stash || (G.stash = []);
const stashOfTeam = t => stashList().filter(p => p.stashOf === t);
const stashLeft = p => p.stash ? Math.max(0, p.stash.exp - G.year) : 0;

function stashPlayer(p, t, why) {
  const R = G.teams[t], i = R.indexOf(p); if (i >= 0) R.splice(i, 1);
  p.stashOf = t; p.team = null; p.sal = 0; p.years = 0; p.rookie = false; p.ng2 = false;
  p.stash = { y: p.draftYear, exp: p.draftYear + STASH_YEARS, why, dom: 0, inj: 0, rec: [], ready: false }; if (!stashList().includes(p)) stashList().push(p);
}
/* ── 1라운드 합류: 합류 거부(행선지 갈등)·캠프 불참 / 하위 지명 자극 ── */
const SLOT_REFUSE = .03, SLOT_CAMP_G = 5;
function slotAtPick(e, p) {
  if (e.t !== G.user || e.n > 30 || p.overseas || p.stashOf != null || !p.rookie) return; const slot = rookieSal(e.n, (p.draftYear != null ? p.draftYear : G.year) + 1), slide = e.bb ? e.n - e.bb : 0;
  p.slot = slot;
  if (e.n <= 10 && hrand('slotcap', G.year, p.id) < SLOT_REFUSE) {
    addMsg({ from: '에이전트', type: 'slot_cap', title: `합류 거부: ${p.name} (${e.n}순위)`, data: { pid: p.id }, body: `${p.name} 측이 우리 팀에서 뛰고 싶지 않다며 루키 계약 사인을 미루고 트레이드를 원합니다. 1라운드 신인 연봉은 규정상 루키 스케일의 120%(${mon(slot)})가 최대라 돈으로 달랠 수는 없습니다. 사인하지 않으면 다른 NBA 팀에서 뛸 수 없어 대개 결국 합류하지만, 버티면 훈련캠프에 나오지 않을 수 있습니다. 1999년 2순위 스티브 프랜시스는 밴쿠버 합류를 거부해 두 달 뒤 트레이드됐습니다.`, opts: [{ k: 'yes', l: '트레이드 추진' }, { k: 'no', l: '설득한다' }], def: 'no' }); return; }
  if (slide >= 5 && hrand('slotlow', G.year, p.id) < .1) {
    p.slotK = 'chip'; p.motiv = p.motiv && p.motiv.v >= 15 ? p.motiv : { v: 15, n: 2 };
    addMsg({ from: '에이전트', title: `하위 지명 자극: ${p.name} (${e.n}순위)`, data: { pid: p.id }, body: `${p.name}은(는) 공개 빅보드(${e.bb}위)보다 낮은 순위에 지명된 데 자극받았습니다. 슬롯 연봉 ${mon(p.sal)}에 바로 사인했고, 지나친 팀들에게 증명하겠다는 의지가 강합니다.` });
  }
}
function slotShop(p) {   /* 합류 거부 → 트레이드 추진: 공개 트레이드 요청으로 시장에 내놓고 우리 답은 '추진'으로 둔다(같은 질문을 두 번 묻지 않음) */
  p.holdout = false; p.slotK = 'trq';
  if (typeof trqMake !== 'function') return; const q = trqMake(G.user, p, false, 'off', '지명 구단 합류 거부'); q.ans = 'shop';
  const i = G.inbox.findIndex(x => x.type === 'treq' && x.data && x.data.q === q.id); if (i >= 0) G.inbox.splice(i, 1);
  if (typeof remember === 'function') remember('PL' + p.id, 'trade_req', '구단이 트레이드 추진을 약속함');
}
function slotByMsg(m, key) {
  const p = findPlayer(m.data.pid); if (!p || p.team !== me() || (p.slotK && !(m.type === 'holdout' && p.holdout))) return; const slot = p.slot || rookieSal(p.pick, (p.draftYear != null ? p.draftYear : G.year) + 1);
  if (m.type === 'slot_cap') {
    if (key === 'yes') { slotShop(p); return; }
    if (hrand('slotneg', G.year, p.id) < .5) { p.slotK = 'agree'; p.mood = Math.max(0, p.mood - 3); addMsg({ from: '에이전트', title: `합류 결정: ${p.name}`, body: `${p.name} 측이 마음을 돌려 슬롯 연봉 ${mon(slot)}에 사인했습니다. 다소 섭섭해하지만 큰 문제는 없습니다.` }); return; }
    p.holdout = true; p.slotK = 'camp'; p.mood = Math.max(0, p.mood - 10);
    addMsg({ from: '에이전트', type: 'holdout', title: `캠프 불참: ${p.name}`, data: { pid: p.id }, body: `설득이 통하지 않았습니다. ${p.name}은(는) 사인하지 않고 훈련캠프에 나오지 않을 생각입니다. 지금이라도 트레이드를 추진하거나 계속 버틸 수 있습니다. 개막까지 버티면 결국 슬롯 연봉에 사인하지만 불만이 남고, 캠프를 건너뛴 만큼 초반 ${SLOT_CAMP_G}경기를 결장합니다.`, opts: [{ k: 'yes', l: '트레이드 추진' }, { k: 'no', l: '계속 버틴다' }], def: 'no' });
  } else if (m.type === 'holdout' && p.holdout) { if (key === 'yes') slotShop(p); }
}
function slotHoldoutEnd() {   /* startReg (G.S 생성 뒤): 개막까지 남은 캠프 불참은 슬롯대로 합류 */
  for (const p of G.teams[G.user == null ? 0 : me()] || []) if (p.holdout) { p.holdout = false; p.slotK = 'forced'; p.mood = Math.max(0, p.mood - 6); if (G.S) G.S.inj[p.id] = { g: SLOT_CAMP_G, txt: '캠프 불참 후 컨디션 조절' };
    addMsg({ from: '에이전트', title: `합류: ${p.name}`, body: `${p.name}이(가) 개막에 맞춰 슬롯 연봉에 사인했습니다. 캠프를 건너뛴 컨디션 조절로 초반 ${SLOT_CAMP_G}경기를 결장하고, 구단에 대한 섭섭함이 남아 있습니다.` }); }
}
/* ── 2라운드 비보장 계약·보장 조건 분쟁 ── */
const ng2Of = t => G.teams[t].filter(p => p.ng2 && p.rookie);
function ng2AtPick(e, p) {   /* 지명 직후(draftNote): 2라운드 지명자는 비보장 */
  if (e.n <= 30 || e.t == null || p.stashOf != null) return; p.ng2 = true; if (e.t !== G.user) return;
  if (hrand('guardisp', G.year, p.id) >= .2) return;
  addMsg({ from: '에이전트', type: 'guar_disp', title: `보장 조건 분쟁: ${p.name} (${e.n}순위)`, data: { pid: p.id }, body: `${p.name}의 에이전트가 ${p.years}년 비보장 대신 완전 보장 ${p.years}년 계약을 요구합니다. 수용하면 선수 만족도가 오르지만 개막 전에 방출해도 연봉(${mon(p.sal)} × ${p.years}년)이 데드캡으로 남습니다. 거부하면 비보장으로 트레이닝캠프에서 로스터 경쟁을 하게 되고, 선수는 섭섭해합니다.`, opts: [{ k: 'yes', l: `보장 ${p.years}년 수용` }, { k: 'no', l: '거부 (캠프 경쟁)' }], def: 'no' });
}
function ng2Guarantee(p, why) { if (!p || !p.ng2) return false; p.ng2 = false; p.guar2 = true; p.mood = Math.min(100, p.mood + (why === 'disp' ? 10 : 6)); return true; }
function ng2ByMsg(m, key) {
  const p = findPlayer(m.data.pid); if (!p || p.team !== me() || !p.ng2) return;
  if (key === 'yes') ng2Guarantee(p, 'disp'); else { p.mood = Math.max(0, p.mood - 8); p.campFight = true; }
}
/* 서머리그 등급(우리 출전 선수) — 관측 득점 기반 */
const ng2Grade = p => { const S = typeof slNow === 'function' ? slNow() : null, a = S && S.box && S.box[p.id]; return a && a.g ? slGrade(a) : null; };
function ng2Cut(p) {   /* 개막 전 방출: 비보장이므로 데드캡 없음 */
  if (!p || !p.ng2 || p.team !== me() || !['off', 'pre'].includes(G.phase)) return { ok: false, msg: '지금은 방출할 수 없습니다.' };
  if (G.teams[me()].length <= 12) return { ok: false, msg: '로스터 12명 미만이 됩니다.' }; const nm = p.name; cutPlayer(me(), p, { kind: 'waive' }); say(`[2라운드] ${nm} 비보장 계약 방출 (데드캡 없음)`, 'info'); return { ok: true, msg: `${nm} 방출 — 데드캡 없음` };
}
/* 지명 직후(scouting.js draftNote에서 호출) */
function stashAtPick(e, p) {
  ng2AtPick(e, p); slotAtPick(e, p);
  if (!p.overseas || e.t == null) return; const t = e.t, decl = hrand('stashdecl', G.year, p.id) < .15;
  if (decl) { stashPlayer(p, t, 'decl'); e.stash = 'decl';
    if (t === G.user) addMsg({ from: '운영팀', title: `해외 잔류 선언: ${p.name}`, data: { pid: p.id }, body: `${p.name}(${e.n}순위)가 해외 리그에 남겠다고 선언했습니다. 이번 시즌 로스터에는 합류하지 않으며, 우리 구단이 드래프트 권리를 ${p.stash.exp}년까지 보유합니다. 선수단 화면의 '해외 스태시 권리'에서 관리하세요.` });
    return; }
  if (t === G.user) { addMsg({ from: '운영팀', type: 'stash_opt', title: `해외 선수 지명: ${p.name} — 스태시 여부`, data: { pid: p.id }, body: `${p.name}(${e.n}순위, ${regOf(p)} 출신)을(를) 바로 데려올지, 해외에 두고 권리만 보유할지(최대 ${STASH_YEARS}시즌) 정하세요. 스태시하면 로스터 자리와 페이롤을 쓰지 않고 해외에서 성장하지만, 기량은 보장되지 않고 부상 위험이 있습니다.`, opts: [{ k: 'join', l: '즉시 합류 (루키 계약)' }, { k: 'stash', l: '해외 스태시 (권리 보유)' }], def: 'join' }); return; }
  const pr = e.n > 30 ? .5 : e.n > 15 ? .25 : .05; if (hrand('stashai', G.year, p.id) < pr) { stashPlayer(p, t, 'ai'); e.stash = 'ai'; }
}
function stashByMsg(m) {   // 메시지 결정 'stash' (game.js resolveEffect)
  const p = findPlayer(m.data.pid); if (!p || p.team !== me() || !p.rookie) return; stashPlayer(p, me(), 'user'); say(`[드래프트] ${p.name}을(를) 해외 스태시로 보냈습니다 (권리 ${p.stash.exp}년까지)`, 'trade');
}
const stashRole = o => o >= 64 ? '주전' : o >= 56 ? '로테이션' : '벤치';
/* 시즌 Y 해외 성과(해시, 주 난수 미사용): 부상 8%(성장 정지)·성장 뒤 기량 o·득점·역할·지배적 활약. 오프시즌 보고(stashSeason)와 시즌 중 경기 기록(oleague.js)이 같은 값을 쓴다 */
function stashProj(p, Y) {
  const inj = hrand('stinj', Y, p.id) < .08; let o = p.ovr;
  if (!inj) { const g = p.age <= 26 ? (p.peak - p.ovr) / Math.max(1, 27 - p.age) + (hrand('stg', Y, p.id) - .5) * 2 + .3 : (hrand('stg', Y, p.id) - .5) * 2 - .3; o = Math.min(99, p.ovr + Math.max(-2, Math.min(5, g))); }
  const ppg = Math.round(Math.max(1.5, Math.min(26, (o - 48) * .55 + (hrand('stp', Y, p.id) - .5) * 5)) * 10) / 10, role = stashRole(o);
  return { inj, o, ppg, role, dom: role === '주전' && ppg >= 12 && !inj };
}
/* 오프시즌마다(engine.js offseasonRest 시작): 해외 성장·성과 롤·데뷔 선언·AI 합류·권리 만료 */
function stashSeason(Y) {
  const L = stashList().slice(); if (!L.length) return; const rep = [];
  for (const p of L) {
    const s = p.stash; if (!s) { stashList().splice(stashList().indexOf(p), 1); continue; } if (Y >= s.exp) { stashLapse(p); continue; }
    const o0 = p.ovr, P = stashProj(p, Y), inj = P.inj;
    if (!inj) { p.ovr = P.o; p.maxOvr = Math.max(p.maxOvr, p.ovr); }
    p.age++; p.est += (p.ovr - o0) + (hrand('stn', Y, p.id) - .5) * 1.2;
    const ppg = P.ppg, role = P.role, dom = P.dom;
    s.dom = dom ? s.dom + 1 : 0; s.inj = inj ? 1 : 0; s.rec.push({ y: Y, ppg, role, inj: inj ? 1 : 0, dom: dom ? 1 : 0 }); if (s.rec.length > 4) s.rec.shift();
    if (s.dom >= 3 && !s.ready) { s.ready = true; if (p.stashOf === G.user) addMsg({ from: '스카우트팀', title: `${p.name} NBA 데뷔 선언`, data: { pid: p.id }, body: `${p.name}이(가) 3시즌 연속 해외 리그에서 지배적인 활약을 보였고 NBA 도전을 선언했습니다. 선수단 화면에서 루키 계약으로 합류시킬 수 있습니다(권리 ${s.exp}년까지).` }); }
    if (p.stashOf === G.user) rep.push(`${p.name} (${p.age}세): ${inj ? '부상으로 시즌 대부분 결장 — 성장 정체' : `${ppg}점, ${role}${dom ? ' · 지배적 활약' : ''}`} · 권리 ${s.exp}년까지`);
  }
  for (const p of stashList().slice()) { const t = p.stashOf; if (t === G.user || t == null) continue; const s = p.stash; if ((s.ready || Y + 1 >= s.exp) && G.teams[t].length < PASS_ROSTER && (s.ready || p.ovr >= 60) && (typeof osAIOk !== 'function' || osAIOk(p, t, Y))) stashSign(p, t, Y + 1); }
  if (rep.length) addMsg({ from: '스카우트팀', title: `${Y + 1}시즌 해외 스태시 보고`, body: rep.join('\n') + '\n해외 리그 관측 기록(게임 내 시뮬)입니다. 실제 능력은 추정이며 오차가 있습니다.' });
}
function stashLapse(p) {
  const t = p.stashOf, i = stashList().indexOf(p); if (i >= 0) stashList().splice(i, 1); p.stashOf = null; p.stash = null; (G.reentry = G.reentry || []).push(p);
  if (t === G.user) addMsg({ from: '스카우트팀', title: `드래프트 권리 소멸: ${p.name}`, data: { pid: p.id }, body: `${p.name}의 드래프트 권리 보유 기간(${STASH_YEARS}년)이 끝나 권리가 소멸했습니다. 선수는 다음 드래프트에 재진입할 수 있습니다.` });
}
function stashSign(p, t, y0) {   // 루키 스케일로 로스터 합류. y0 = 계약 첫 시즌(오프시즌 처리·드래프트 중이면 다음 시즌, 오프시즌·프리시즌이면 이번 시즌)
  const i = stashList().indexOf(p); if (i >= 0) stashList().splice(i, 1); const pk = p.pick || 45; y0 = y0 == null ? (G.phase === 'draft' ? G.year + 1 : G.year) : y0;
  p.team = t; p.stashOf = null; p.rookie = true; p.sal = rookieSal(pk, y0); p.years = pk <= 30 ? 4 : r2Years(pk, p.id); p.sched = null; p.opt = null; if (pk <= 30 && typeof rookieContract === 'function') rookieContract(p, p.sal, y0); else if (pk > 30) r2Contract(p, y0); if (y0 > G.year) p.rkY = y0; p.stash = null; p.stashed = true; p.stashedY = G.year; G.teams[t].push(p);
}
function stashSignUser(id) {
  const p = stashList().find(x => x.id === id && x.stashOf === me()); if (!p) return { ok: false, msg: '해당 권리를 찾을 수 없습니다.' };
  if (!['draft', 'off', 'pre'].includes(G.phase)) return { ok: false, msg: '정규시즌 중에는 합류시킬 수 없습니다. 시즌이 끝난 뒤 가능합니다.' };
  const max = G.phase === 'draft' ? 21 : PASS_ROSTER; if (G.teams[me()].length >= max) return { ok: false, msg: `로스터가 가득 찼습니다(${max}명). 자리를 비운 뒤 합류시키세요.` };
  const nm = p.name; stashSign(p, me()); say(`[스태시] ${nm} 루키 계약으로 NBA 합류 (${mon(p.sal)} × ${p.years}년)`, 'hot'); return { ok: true, msg: `${nm} 합류: ${mon(p.sal)} × ${p.years}년` };
}
/* 권리가 만료된 선수는 다음 드래프트 클래스로 재진입 (game.js startPre에서 호출) */
function stashReentry(cls) {
  const L = G.reentry || []; if (!L.length) return; G.reentry = [];
  for (const p of L) { p.draftYear = G.year; p.drafted = false; p.pick = null; p.team = null; p.rookie = false; p.overseas = true; p.reentry = true; p.sal = 0; p.years = 0; if (G.sreps) delete G.sreps[p.id];
    p.board = .5 * p.tc + .35 * p.ovr + .15 * (p.ovr + (p.age - 20) * 2.5) + (hrand('streb', G.year, p.id) - .5) * 3; cls.push(p); }
  cls.sort((a, b) => b.board - a.board);
}
/* 2라운드 지명 포기 */
function passOk() { const d = G.draft; return G.phase === 'draft' && !!d && d.i >= 30 && d.i < 60 && d.seq[d.i] === me() && G.teams[me()].length >= PASS_ROSTER; }
function draftSlotPass(i, cash) {
  const d = G.draft, t = d.seq[i]; d.log.push({ n: i + 1, t, via: d.via ? d.via[i] : null, pass: true, cash: !!cash });
  if (G.picks && G.picks.some(k => k.cur)) { G.picks = G.picks.filter(k => !(k.cur && k.slot === i)); curPickVoid(id => id === curPickId(draftYearNow(), i)); }
}
function aiPass(i) { const d = G.draft, t = d.seq[i]; if (i < 30 || t === G.user || G.teams[t].length < PASS_ROSTER) return false; return hrand('aipass', d.salt, i) < .03; }   /* 실제 NBA는 2라운드도 거의 전부 지명(포기는 극히 드묾) — 로스터가 꽉 찬 팀도 보통 해외 잔류·투웨이로 지명한다 */
function draftUserPass(cash) {
  if (!passOk()) return false; const d = G.draft, i = d.i; draftSlotPass(i, cash);
  if (cash) { const f = ensureFin(), amt = PASS_CASH * price(G.year); if (f) { f.cur.cash = (f.cur.cash || 0) + amt; finLog('draft', `${G.year} 드래프트 ${i + 1}번 지명 포기 대신 현금 수령`, amt); } }
  if (typeof ensureDT === 'function') ensureDT().rtOff = null; d.i++; return true;
}
/* ── 권리 트레이드 ── */
/* AI 관점 권리 가치(숨은 값, 화면 노출 금지): 원 지명 순번 가치 × 20~50% × 팀 기조 */
function stashFactor(p) {
  const s = p.stash; if (!s) return .2; const last = s.rec[s.rec.length - 1], left = s.exp - G.year;
  let f = .2 + (s.ready ? .3 : Math.min(.22, .06 * s.dom + (last ? (last.role === '주전' ? .1 : last.role === '로테이션' ? .05 : 0) : .04))) + (left >= 2 ? .04 : 0) - (last && last.inj ? .06 : 0);
  return Math.max(.2, Math.min(.5, f));
}
/* 기조 보정은 지명권(1.3/0.75)보다 가파르다: 몇 년 뒤에야 합류할 권리를 우승 경쟁 팀은 더 낮게, 리빌딩 팀은 더 높게 본다 → 경쟁 팀이 리빌딩 팀에 권리를 지명권과 바꾸는 거래가 생긴다 */
function stashVal(t, p, mo) { const m = mo || teamMode(t); return slotVal(p.pick || 45) * stashFactor(p) * (m === 'rebuild' ? 1.4 : m === 'contend' ? .55 : 1); }
const stashTradeOpen = () => (G.phase === 'off' || G.phase === 'pre' || (G.phase === 'reg' && !G.flags.deadlinePassed)) && !!G.picks && G.user != null;
/* 구매 팀 b가 권리 R의 대가로 낼 지명권 1~2장: 판매 팀이 받아들이고(aiTradeEval) 구매 팀도 이득인 조합 중 구매 팀에 가장 싼 것 */
function stashBid(b, R, toUser) {
  const s = R.stashOf, vb = aiVal(b, R); if (b === s || vb < .3) return null; let best = null;
  const P = picksOf(b).filter(k => !k.cur).map(k => [k, aiPickVal(b, k)]).filter(x => x[1] <= vb - .2).sort((x, y) => x[1] - y[1]).slice(0, 12), combos = P.map(x => [x]);
  for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) if (P[i][1] + P[j][1] <= vb - .2) combos.push([P[i], P[j]]);
  for (const cb of combos) { const ks = cb.map(x => x[0]), c = cb.reduce((a, x) => a + x[1], 0); if (best && c >= best.c) continue;
    if (toUser ? c < .55 * vb : !aiTradeEval(s, [], [R], ks, []).ok) continue;   /* 우리에게: 우리 내부 사정은 모르므로 자기 평가의 55% 이상 '공정가' 제안 */
    if (!tradeLegal(s, [R.id], b, [], [], ks.map(k => k.id)).ok) continue; best = { b, s, R, ks, k: ks[0], c }; }
  return best;
}
/* 매 진행 단계(market.js aiMarketTick): AI 간 권리 거래, AI → 우리 권리 매입 제안. 메인 난수 미사용(해시) */
function stashMarketTick() {
  if (!stashTradeOpen() || !stashList().length) return; const ck = G.clock || 0, pr = G.phase === 'reg' ? .02 : .06;
  if (hrand('stmk', G.year, ck) < pr) {
    const L = stashList().filter(p => p.stashOf != null && p.stashOf !== G.user && p.stash).sort((a, b) => a.id - b.id);
    if (L.length) { const R = L[Math.floor(hrand('stmkr', G.year, ck) * L.length)]; let best = null;
      for (let b = 0; b < 30; b++) { if (b === G.user || b === R.stashOf) continue; const x = stashBid(b, R); if (x && (!best || aiVal(b, R) - x.c > aiVal(best.b, R) - best.c)) best = x; }
      if (best) { const from = R.stashOf, r = execTradeAB(from, best.b, [R.id], [], [], best.ks.map(k => k.id), 'ai'); if (r.ok) say(`[권리 트레이드] ${ABBR[from]} → ${ABBR[best.b]} ${R.name} 드래프트 권리 / ${ABBR[best.b]} → ${ABBR[from]} ${best.ks.map(k => pickName(k, true)).join(' + ')}`, 'trade'); } }
  }
  const mine = stashOfTeam(G.user); if (!mine.length || ck - (G.stmkU == null ? -99 : G.stmkU) < 20 || hrand('stmku', G.year, ck) >= pr * .6) return;
  if ((G.inbox || []).some(m => m.type === 'trade_prop' && m.data && m.data.stash && m.st !== 'done')) return;
  const R = mine.sort((a, b) => a.id - b.id)[Math.floor(hrand('stmkur', G.year, ck) * mine.length)]; let best = null;
  for (let b = 0; b < 30; b++) { if (b === G.user) continue; const x = stashBid(b, R, true); if (x && (!best || x.c > best.c)) best = x; }
  if (!best) return; G.stmkU = ck; const s = R.stash, last = s.rec[s.rec.length - 1];
  addMsg({ from: `${teamName(best.b)} 단장`, type: 'trade_prop', title: `트레이드 제안: ${R.name} 드래프트 권리 문의`,
    body: `${teamName(best.b)}이(가) 해외에 있는 ${R.name}(${R.draftYear} ${R.pick}순위 지명, 권리 ${s.exp}년까지)의 드래프트 권리를 원합니다.\n우리가 보낼 것: ${R.name} 드래프트 권리 (최근 해외 기록: ${last ? (last.inj ? '부상 결장' : `${last.ppg}점 · ${last.role}`) : '기록 전'})\n우리가 받을 것: ${best.ks.map(k => pickName(k)).join(', ')}\n\n권리 거래는 로스터·급여에 영향이 없습니다. 대화로 조건을 바꿔 볼 수도 있습니다.`,
    opts: [{ k: 'talk', l: '협상하기 (대화)' }, { k: 'yes', l: '그대로 수락' }, { k: 'no', l: '거절' }], def: 'no', due: G.phase === 'reg' ? G.S.day + 5 : null, data: { give: [R.id], t: best.b, get: [], gp: [], tp: best.ks.map(k => k.id), stash: 1 } });
}

/* ── 2라운드 지명자 진로 (배치: 2라운드 현실화) ─────────────────────────────────────────────
   실제 NBA: 2라운드 지명자는 순수 포기가 거의 없고, 대부분 투웨이 계약(구단당 3자리)으로 시작하며 일부만 정식(비보장) 계약, 일부는 해외 잔류.
   ─ AI 구단(오프시즌 시작, twOffseasonGrow 뒤·FA 영입 전): 이번 2라운드 지명자를 자체 관측 가치(aiView, 팀 상황별 현재/잠재 비중)로 줄 세워
     ① 정식: 자체 관측 추정이 로스터 최하위권과 맞먹거나(−1 이내) 상위 지명(≤36)에 잠재가 높을 때, 팀당 1명(로스터 13명 미만이면 2명)
     ② 투웨이: 빈 자리, 없으면 기존 투웨이 중 가장 약한 선수보다 2 이상 낫다고 볼 때 교체
     ③ 나머지: 비보장 계약으로 캠프 경쟁(로스터 정리 때 밀리면 방출). 해외 잔류 권리 선수는 건드리지 않는다.
     우리 스카우트 추정(p.est)을 쓰지 않는다(N11). 난수 미사용.
   ─ 우리 구단: 2라운드 비보장 카드에서 '투웨이 제안' → 1~3일 뒤 에이전트 답(소식함). 금전 지향·자존심이 강하거나 상위 지명이면 정식 계약을 고집할 수 있다.
     수락 → 투웨이 2년(로스터 자리 비움), 거절 → 비보장 유지·기분 하락(이번 오프시즌 재제안 불가). */
function dr2Val(t, p) { const v = aiView(t, p), a = teamSit(t)[2]; return { v: a * v.est + (1 - a) * v.ceil, est: v.est, ceil: v.ceil }; }
function twFromDraft(t, p, yrs = 2) {
  const R = G.teams[t], i = R.indexOf(p); if (i < 0 || typeof ensureTW !== 'function') return false; ensureTW(); if (twOf(t).length >= TW_MAX) return false;
  R.splice(i, 1); Object.assign(p, { tw: true, team: t, sal: 0, years: 0, sched: null, opt: null, ng2: false, rookie: false, twYears: yrs, twMode: 'auto', twG: 0, gl: null, ss: null, twExp: false, dr2: 'tw' }); G.tw[t].push(p); assignRoles(t);
  if (t !== G.user) say(`${ABBR[t]} 2라운드 ${p.pick}순위 ${p.name}과(와) 투웨이 계약`, 'news'); return true;
}
function dr2AI() {
  if (!G || !G.teams || typeof twOf !== 'function') return; const Y = G.year;
  for (let t = 0; t < 30; t++) { if (t === G.user) continue; const R = G.teams[t];
    const L = R.filter(p => p.ng2 && p.draftYear === Y && p.pick > 30).map(p => Object.assign({ p }, dr2Val(t, p))).sort((a, b) => b.v - a.v); if (!L.length) continue;
    const floor = R.filter(q => !(q.ng2 && q.draftYear === Y)).map(q => q.est).sort((a, b) => a - b), low = floor.length ? floor[Math.min(2, floor.length - 1)] : 0;   // 기존 로스터 하위 3번째
    let std = 0; const stdMax = R.length - L.length < 13 ? 2 : 1;
    for (const x of L) { const p = x.p;
      if (std < stdMax && (x.est >= low - 1 || (p.pick <= 36 && x.ceil >= 80))) { std++; p.dr2 = 'std'; continue; }
      if (twOf(t).length < TW_MAX) { twFromDraft(t, p); continue; }
      const weak = twOf(t).filter(q => !q.dr2 || q.draftYear !== Y).sort((a, b) => a.est - b.est)[0];
      if (weak && x.v >= weak.est + 2) { twRelease(t, weak.id, true); twFromDraft(t, p); continue; }
      p.dr2 = 'camp'; } }
}
/* 우리 2라운드 지명자에게 투웨이 제안 → 1~3일 뒤 답 */
function dr2Offer(pid) {
  const p = findPlayer(+pid), u = me(); if (!p || p.team !== u || !p.ng2 || !(p.pick > 30)) return { ok: false, msg: '투웨이를 제안할 수 있는 2라운드 지명자가 아닙니다.' };
  if (!['off', 'pre'].includes(G.phase)) return { ok: false, msg: '오프시즌·프리시즌에만 제안할 수 있습니다.' };
  if (p.dr2Ask) return { ok: false, msg: p.dr2Ask.st === 'open' ? '이미 제안했습니다. 답을 기다리는 중입니다.' : '이번 오프시즌에는 다시 제안할 수 없습니다.' };
  if (twOf(u).length >= TW_MAX) return { ok: false, msg: `투웨이 ${TW_MAX}자리가 모두 찼습니다. 먼저 자리를 비우세요.` };
  const days = 1 + Math.floor(hrand('dr2d', p.id, G.year) * 3); p.dr2Ask = { st: 'open', due: (G.clock || 0) + days, d: dateStr() };
  return { ok: true, msg: `${p.name} 측에 투웨이 계약을 제안했습니다. ${days}일 안에 에이전트 답이 옵니다.` };
}
function dr2Accept(p) { const T = typeof chTraits === 'function' ? chTraits(p) : { money: .5, ego: .5 }; return .9 - (T.money > .7 ? .35 : 0) - (T.ego > .75 ? .2 : 0) - (p.pick <= 35 ? .2 : 0); }
function dr2Tick() {
  const u = G.user; if (u == null) return; const clk = G.clock || 0;
  for (const p of G.teams[u] || []) { const a = p.dr2Ask; if (!a || a.st !== 'open' || a.due > clk) continue;
    if (twOf(u).length >= TW_MAX) { a.st = 'void'; addMsg({ from: '운영팀', title: `투웨이 제안 무산: ${p.name}`, body: '그사이 투웨이 자리가 모두 찼습니다. 제안은 없던 일이 됐습니다.', data: { pid: p.id } }); continue; }
    if (hrand('dr2a', p.id, G.year) < dr2Accept(p)) { a.st = 'yes'; twFromDraft(u, p); p.mood = Math.max(0, (p.mood || 60) - 2); remember('PL' + p.id, 'contract', '드래프트 뒤 투웨이 계약에 동의');
      addMsg({ from: `${p.name} 에이전트`, title: `[계약] ${p.name} 투웨이 수락`, body: `${p.name} 측이 투웨이 계약(2년, 캡 미산입)에 동의했습니다. 정규 로스터 자리 하나가 비었습니다. G리그와 NBA를 오가며 50경기 한도 안에서 뛸 수 있습니다.`, data: { pid: p.id } }); }
    else { a.st = 'no'; p.mood = Math.max(0, (p.mood || 60) - 5); remember('PL' + p.id, 'contract', '투웨이 제안을 거절하고 정식 계약을 원함');
      addMsg({ from: `${p.name} 에이전트`, title: `[계약] ${p.name} 투웨이 거절`, body: `${p.name} 측은 정식 계약으로 캠프 경쟁을 하겠다며 투웨이를 거절했습니다. 비보장 계약은 그대로이며, 선수가 조금 서운해합니다.`, data: { pid: p.id } }); } }
}
if (typeof module !== 'undefined') module.exports = { stashRole, ng2Of };
