'use strict';
/* 드래프트 심화: 해외 잔류(Draft-and-Stash) 권리 · 2라운드 지명 포기
   룰: 룰_드래프트 §41·드래프트 프로세스 4, 드래프트_드래프트데이 2-3(포기 픽·국제 선수 권리)·4(해외 잔류 선언 15%)·7-1③, 룰_드래프트 해외 스태시 시뮬(성과 롤·3시즌 연속 Dominant 데뷔 선언·부상 시 성장 정지)
   ─ 스태시: 해외 출신(p.overseas) 지명자는 ① 선수 '해외 잔류 선언'(해시 15%, 강제) ② 우리는 선택(즉시 합류/스태시), AI는 순번별 확률로 스태시.
     스태시 선수는 로스터·페이롤·캡에서 빠지고(G.stash), 구단이 드래프트 권리를 최대 3시즌(지명 연도+3) 보유한다.
     매 오프시즌(offseasonRest): 해외 성장(난수 소모 없는 해시 롤)·부상 8%(그 해 성장 정지)·관측 기록(득점·역할)·3시즌 연속 지배적 활약이면 NBA 데뷔 선언.
     합류 계약: 루키 스케일(지명 순번 기준, 1라운드 4년/2라운드 2년), 로스터 자리 필요. 권리가 만료되면 다음 드래프트 클래스로 재진입(G.reentry).
     AI는 데뷔 선언 또는 마지막 해에 자리가 있으면 합류시킨다. 권리 트레이드는 미구현.
   ─ 지명 포기: 2라운드 차례에 로스터가 이미 15명 이상이면 포기(또는 포기 대신 현금 $1M×물가) 가능. AI도 같은 조건에서 해시 45%로 포기. 포기한 순번은 '미지명'(선수는 UDFA 시장으로).
   저장: G.stash(선수 객체 배열, p.stash 상태), G.reentry, 지명 로그 항목 e.stash/e.pass. 숨은 OVR은 화면에 쓰지 않는다(관측 득점·역할 라벨과 추정 OVR만). */
const STASH_YEARS = 3, PASS_CASH = 1.0, PASS_ROSTER = 15;
const stashList = () => G.stash || (G.stash = []);
const stashOfTeam = t => stashList().filter(p => p.stashOf === t);
const stashLeft = p => p.stash ? Math.max(0, p.stash.exp - G.year) : 0;

function stashPlayer(p, t, why) {
  const R = G.teams[t], i = R.indexOf(p); if (i >= 0) R.splice(i, 1);
  p.stashOf = t; p.team = null; p.sal = 0; p.years = 0; p.rookie = false;
  p.stash = { y: p.draftYear, exp: p.draftYear + STASH_YEARS, why, dom: 0, inj: 0, rec: [], ready: false }; if (!stashList().includes(p)) stashList().push(p);
}
/* 지명 직후(scouting.js draftNote에서 호출) */
function stashAtPick(e, p) {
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
/* 오프시즌마다(engine.js offseasonRest 시작): 해외 성장·성과 롤·데뷔 선언·AI 합류·권리 만료 */
function stashSeason(Y) {
  const L = stashList().slice(); if (!L.length) return; const rep = [];
  for (const p of L) {
    const s = p.stash; if (!s) { stashList().splice(stashList().indexOf(p), 1); continue; } if (Y >= s.exp) { stashLapse(p); continue; }
    const o0 = p.ovr, inj = hrand('stinj', Y, p.id) < .08;
    if (!inj) { const g = p.age <= 26 ? (p.peak - p.ovr) / Math.max(1, 27 - p.age) + (hrand('stg', Y, p.id) - .5) * 2 + .3 : (hrand('stg', Y, p.id) - .5) * 2 - .3; p.ovr = Math.min(99, p.ovr + Math.max(-2, Math.min(5, g))); p.maxOvr = Math.max(p.maxOvr, p.ovr); }
    p.age++; p.est += (p.ovr - o0) + (hrand('stn', Y, p.id) - .5) * 1.2;
    const ppg = Math.round(Math.max(1.5, Math.min(26, (p.ovr - 48) * .55 + (hrand('stp', Y, p.id) - .5) * 5)) * 10) / 10, role = stashRole(p.ovr), dom = role === '주전' && ppg >= 12 && !inj;
    s.dom = dom ? s.dom + 1 : 0; s.inj = inj ? 1 : 0; s.rec.push({ y: Y, ppg, role, inj: inj ? 1 : 0, dom: dom ? 1 : 0 }); if (s.rec.length > 4) s.rec.shift();
    if (s.dom >= 3 && !s.ready) { s.ready = true; if (p.stashOf === G.user) addMsg({ from: '스카우트팀', title: `${p.name} NBA 데뷔 선언`, data: { pid: p.id }, body: `${p.name}이(가) 3시즌 연속 해외 리그에서 지배적인 활약을 보였고 NBA 도전을 선언했습니다. 선수단 화면에서 루키 계약으로 합류시킬 수 있습니다(권리 ${s.exp}년까지).` }); }
    if (p.stashOf === G.user) rep.push(`${p.name} (${p.age}세): ${inj ? '부상으로 시즌 대부분 결장 — 성장 정체' : `${ppg}점, ${role}${dom ? ' · 지배적 활약' : ''}`} · 권리 ${s.exp}년까지`);
  }
  for (const p of stashList().slice()) { const t = p.stashOf; if (t === G.user || t == null) continue; const s = p.stash; if ((s.ready || Y + 1 >= s.exp) && G.teams[t].length < PASS_ROSTER && (s.ready || p.ovr >= 60)) stashSign(p, t); }
  if (rep.length) addMsg({ from: '스카우트팀', title: `${Y + 1}시즌 해외 스태시 보고`, body: rep.join('\n') + '\n해외 리그 관측 기록(게임 내 시뮬)입니다. 실제 능력은 추정이며 오차가 있습니다.' });
}
function stashLapse(p) {
  const t = p.stashOf, i = stashList().indexOf(p); if (i >= 0) stashList().splice(i, 1); p.stashOf = null; p.stash = null; (G.reentry = G.reentry || []).push(p);
  if (t === G.user) addMsg({ from: '스카우트팀', title: `드래프트 권리 소멸: ${p.name}`, data: { pid: p.id }, body: `${p.name}의 드래프트 권리 보유 기간(${STASH_YEARS}년)이 끝나 권리가 소멸했습니다. 선수는 다음 드래프트에 재진입할 수 있습니다.` });
}
function stashSign(p, t) {   // 루키 스케일로 로스터 합류
  const i = stashList().indexOf(p); if (i >= 0) stashList().splice(i, 1); const pk = p.pick || 45;
  p.team = t; p.stashOf = null; p.rookie = true; p.sal = rookieSal(pk, G.year); p.years = pk <= 30 ? 4 : 2; p.stash = null; p.stashed = true; p.stashedY = G.year; G.teams[t].push(p);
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
function aiPass(i) { const d = G.draft, t = d.seq[i]; if (i < 30 || t === G.user || G.teams[t].length < PASS_ROSTER) return false; return hrand('aipass', d.salt, i) < .45; }
function draftUserPass(cash) {
  if (!passOk()) return false; const d = G.draft, i = d.i; draftSlotPass(i, cash);
  if (cash) { const f = ensureFin(), amt = PASS_CASH * price(G.year); if (f) { f.cur.cash = (f.cur.cash || 0) + amt; finLog('draft', `${G.year} 드래프트 ${i + 1}번 지명 포기 대신 현금 수령`, amt); } }
  if (typeof ensureDT === 'function') ensureDT().rtOff = null; d.i++; return true;
}
if (typeof module !== 'undefined') module.exports = { stashRole };
