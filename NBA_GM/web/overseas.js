'use strict';
/* 해외 권리 협상 (stash.js 확장): 스태시 선수를 데려오려면 ① 해외 소속 구단과 바이아웃 ② 선수 본인의 합류 의사, 두 협상을 모두 통과해야 한다.
   제도 근거 — Excluded International Player Payment Amount(EIPPA): NBA 구단은 해외 구단 바이아웃 중 이 한도까지 부담할 수 있고 샐러리캡에 잡히지 않는다.
     한도를 넘는 금액은 선수가 낸다. 2024-25 $850,000, 매년 $25,000씩 오름 → 2025-26 $875,000.
     (NBA CBA 101·CBA Guide·Hoops Rumors 등 검색 결과 기준, 원문 미열람. 2026-27 $900,000부터는 같은 증가 폭으로 이어 붙인 추정치)
   해외 계약·바이아웃 금액은 실존 데이터가 아니라 게임 내 추정 모델이다:
     - 해외 계약 만료 연도(공개 정보): 지명 시점에 해시로 0~2년 남음. 만료되면 바이아웃 없음.
     - 구단 요구액: 최근 해외 역할(주전/로테이션/벤치)·데뷔 선언·남은 계약 연수·물가로 정한다. 인하 여지(구단 성향)는 숨김.
     - 인하 요구는 구단 성향만큼만 통하고, 그 뒤로도 밀어붙이면 구단이 올해 협상을 닫는다. '계약 만료까지 기다리겠다'는 실제로 우리가 기다릴 수 있을 때(권리 기간이 해외 계약보다 길 때)만 통한다.
     - 선수 의사(숨김, 말로만): 데뷔 선언·해외 역할·우리 팀 같은 포지션 경쟁·우승 욕심과 팀 기조·자기 부담금(안정 성향일수록 민감)·잔류 선언 이력.
       역할 약속(정규시즌 첫 20경기 평균 20분, talk.js 약속 이행 판정에 실제로 걸린다)·1라운드 루키 스케일 120% 계약으로 마음을 돌릴 수 있다.
     - 합의하면 우리 부담분은 구단 지출(재정 원장 '해외 바이아웃')로, 선수 부담분은 선수 기분에 반영되고 루키 계약으로 합류한다(stashSignUser).
   AI: 데뷔 선언·마지막 해 합류 때 EIPPA 한도까지 부담하고, 선수 의사가 크게 낮으면 1년 미룬다(데뷔 선언·마지막 해는 더 관대, 해시, 주 난수 미사용).
   저장: p.stash.oc(해외 계약), p.stash.osNo/osPl(올해 협상 종료), G.osx(진행 중 협상). */
const EIPPA0 = .900, EIPPA_STEP = .025, OS_PROM = { mpg: 20, games: 20 };
const eippa = (y = G.year) => EIPPA0 + EIPPA_STEP * y;   // 시즌 인덱스 0 = 2026-27 (2025-26 $875K + $25K)
const osM = x => x < .0005 ? '$0' : x < .995 ? '$' + Math.round(x * 1000) + 'K' : '$' + x.toFixed(2) + 'M';
const osTs = () => G.phase === 'draft' ? G.year + 1 : G.year;   // 합류할 시즌
function osOC(p) { const s = p.stash; if (!s) return null; if (!s.oc) s.oc = { end: p.draftYear + 1 + Math.floor(hrand('osoc', p.id) * 3) }; return s.oc; }
const osLeft = (p, ts = osTs()) => { const oc = osOC(p); return oc ? Math.max(0, oc.end - ts) : 0; };
const osLast = p => { const r = p.stash && p.stash.rec; return r && r.length ? r[r.length - 1] : null; };
function osAsk0(p, ts = osTs()) {   /* 구단 첫 요구액($M) */
  const n = osLeft(p, ts); if (!n) return 0; const r = osLast(p), role = r ? r.role : stashRole(p.ovr);
  const b = (role === '주전' ? 2.0 : role === '로테이션' ? 1.2 : .6) * (p.stash.ready ? 1.25 : 1) * (n >= 3 ? 2.0 : n === 2 ? 1.5 : 1) * (.85 + .3 * hrand('osba', p.id));
  return Math.round(b * price(ts) * 100) / 100;
}
const osFlex = p => hrand('osflex', p.id);   /* 숨김: 구단 인하 여지 */
const osCuts = p => 1 + Math.floor(osFlex(p) * 2.2);
const osClub = p => `${regOf(p) === '유럽' ? '유럽' : '해외'} 소속 구단`;
/* 선수 의사(숨김 점수)와 근거 문장 */
function osWill(p, t, o = {}) {
  const pl = personOfPlayer(p), s = p.stash, r = osLast(p), why = [], ts = o.ts != null ? o.ts : osTs(); let w = (hrand('oswill', p.id) - .5) * 20;
  if (s.ready) { w += 20; why.push(['+', 'NBA에 도전하겠다고 이미 선언했습니다.']); }
  else if (r && r.role === '주전') { w -= 8; why.push(['-', '지금 팀에서 주전이라 자리를 내려놓기가 쉽지 않습니다.']); }
  else if (r && r.role === '벤치') { w += 6; why.push(['+', '해외에서도 출전 시간이 적어 새 기회를 원합니다.']); }
  if (s.why === 'decl' && ts <= p.draftYear + 1) { w -= 10; why.push(['-', '지명 때 해외에 남겠다고 선언한 지 얼마 안 됐습니다.']); }
  const ps = posP(p), dep = G.teams[t].filter(q => q !== p && posP(q) === ps && q.est >= p.est - 2).length;
  if (dep >= 2) { w -= Math.min(20, 5 * dep); why.push(['-', `같은 포지션에 앞선 선수가 ${dep}명이라 뛸 자리가 보이지 않습니다.`]); } else { w += 4; why.push(['+', '포지션 경쟁이 심하지 않아 출전 기회가 있어 보입니다.']); }
  const md = typeof teamMode === 'function' ? teamMode(t) : 'mid';
  if (pl.winning > .6 && md === 'contend') { w += 6; why.push(['+', '우승을 노리는 팀이라는 점이 끌립니다.']); } else if (pl.winning > .6 && md === 'rebuild') { w -= 4; why.push(['-', '리빌딩 팀이라는 점이 망설여집니다.']); }
  const sh = Math.max(0, (o.share || 0) - (o.comp || 0)), k = price(ts);
  if (sh > .01) { w -= sh / k * (4 + 6 * pl.security); why.push(['-', `바이아웃 중 ${osM(sh)}를 제 돈으로 내야 합니다.`]); }
  if (o.comp > 0) { w += 3; why.push(['+', '루키 계약을 상한(120%)으로 맞춰 주면 부담이 줄어듭니다.']); }
  if (o.prom) { w += 6 + 10 * pl.ego; why.push(['+', '첫 시즌 역할을 약속받으면 결정이 쉬워집니다.']); }
  if (o.push) w -= 3 * o.push;
  return { w, why };
}
const osWillWord = w => w >= 15 ? '적극적으로 오고 싶어 합니다' : w >= 0 ? '합류할 뜻이 있습니다' : w >= -12 ? '망설이고 있습니다' : '해외에 남는 쪽으로 기울어 있습니다';
const osWillSelf = w => w >= 15 ? '꼭 NBA에서 뛰고 싶습니다.' : w >= 0 ? '합류할 생각이 있습니다.' : w >= -12 ? '아직 마음을 정하지 못했습니다.' : '솔직히 올해는 남고 싶습니다.';
const osOpen_ = () => ['draft', 'off', 'pre'].includes(G.phase);

// ── 협상 진행 (G.osx) ──
function osOpen(pid) {
  const p = stashList().find(x => x.id === pid && x.stashOf === me()); if (!p) return { ok: false, msg: '해당 권리를 찾을 수 없습니다.' };
  if (!osOpen_()) return { ok: false, msg: '해외 구단·선수 협상은 드래프트 이후 오프시즌·프리시즌에만 할 수 있습니다.' };
  const s = p.stash; if (G.osx && G.osx.pid === pid && !G.osx.done) return { ok: true };
  if (s.osNo === G.year) return { ok: false, msg: `${osClub(p)}이(가) 올해는 더 이상 협상하지 않겠다고 했습니다. 다음 오프시즌에 다시 시도하세요.` };
  if (s.osPl === G.year) return { ok: false, msg: `${p.name}이(가) 올해는 해외에 남겠다고 했습니다. 다음 오프시즌에 다시 이야기하세요.` };
  const n = osLeft(p), ask = osAsk0(p), x = G.osx = { pid, ask, ask0: ask, n, cut: 0, waited: 0, club: n ? 'open' : 'free', pay: 'full', scale: 0, prom: 0, push: 0, heard: 0, said: {}, log: [], done: 0 };
  osSay(x, 'club', n ? `${osClub(p)}입니다. ${p.name}은(는) 우리와 ${seasonOf(osOC(p).end - 1)}시즌까지 계약돼 있습니다(${n}년 남음). 바이아웃 금액은 ${osM(ask)}입니다.`
    : `${osClub(p)}입니다. ${p.name}의 계약은 끝났습니다. 바이아웃 없이 보내 드릴 수 있습니다. 남은 건 선수 본인의 결정입니다.`);
  osSay(x, 'sys', `NBA 구단은 바이아웃 중 EIPPA 한도(${seasonOf(osTs())} ${osM(eippa(osTs()))}, 추정 포함)까지 부담할 수 있고 샐러리캡에 잡히지 않습니다. 넘는 금액은 선수가 냅니다.`);
  return { ok: true };
}
const seasonOf = y => `${2026 + y}-${String(2027 + y).slice(2)}`;
function osSay(x, who, t) { x.log.push([who, t]); if (x.log.length > 40) x.log.shift(); }
function osPay(x) { const e = eippa(osTs()), c = Math.min(x.ask, e); return x.pay === 'half' ? Math.round(c * 50) / 100 : c; }
function osTerms(x, p) { const pay = osPay(x), share = Math.max(0, x.ask - pay), comp = x.scale && (p.pick || 45) <= 30 ? rookieSal(p.pick, G.phase === 'draft' ? G.year + 1 : G.year) / 6 : 0; return { pay, share, comp }; }
function osOpts(x) {
  const p = findPlayer(x.pid), O = [], r1 = (p.pick || 45) <= 30;
  if (x.club === 'open') { O.push(['cut', '바이아웃 인하 요구']); if (x.n === 1 && !x.waited) O.push(['wait', '계약 만료까지 기다리겠다고 말하기']); O.push(['agree', `구단 요구액 ${osM(x.ask)} 수용`]); }
  O.push([x.pay === 'full' ? 'half' : 'full', x.pay === 'full' ? '우리 부담을 한도의 절반으로' : `우리 부담을 한도까지 (${osM(Math.min(x.ask, eippa(osTs())))})`]);
  O.push(['player', '선수에게 의사 묻기']); if (!x.prom) O.push(['prom', `첫 시즌 역할 약속 (첫 ${OS_PROM.games}경기 평균 ${OS_PROM.mpg}분)`]);
  if (r1 && !x.scale) O.push(['scale', '루키 스케일 120%로 계약 제안']);
  if (x.club === 'ok' || x.club === 'free') O.push(['deal', '합류 계약 체결']);
  return O;
}
const OS_KEY = [['cut', /인하|깎|낮춰|비싸|줄여/], ['wait', /기다|만료|내년/], ['prom', /역할|출전|약속|분/], ['scale', /120|스케일|상한/], ['agree', /수용|받아들|그 금액|좋습니다/], ['deal', /계약|서명|체결|합류/], ['player', /의사|생각|어때|오고 싶/], ['half', /절반|덜 내/], ['full', /한도|전액/]];
function osText(t) { const x = G.osx; if (!x || x.done) return { ok: false, msg: '진행 중인 협상이 없습니다.' }; t = String(t || '').trim(); if (!t) return { ok: false, msg: '할 말을 입력하세요.' };
  osSay(x, 'gm', t); const k = (OS_KEY.find(([kk, re]) => re.test(t) && osOpts(x).some(o => o[0] === kk)) || [])[0];
  if (!k) { osSay(x, 'club', '무슨 말씀인지 정확히 모르겠습니다. 금액 이야기입니까, 선수 이야기입니까?'); return { ok: true }; } return osAct(k, true); }
function osAct(k, quiet) {
  const x = G.osx; if (!x || x.done) return { ok: false, msg: '진행 중인 협상이 없습니다.' }; const p = findPlayer(x.pid); if (!p || p.stashOf !== me() || !p.stash) { x.done = 1; x.res = '권리가 더 이상 우리에게 없습니다'; return { ok: false, msg: x.res }; }
  if (!osOpts(x).some(o => o[0] === k)) return { ok: false, msg: '지금은 할 수 없는 말입니다.' };
  const L = Object.fromEntries(osOpts(x)); if (!quiet) osSay(x, 'gm', L[k]); const s = p.stash, rep = x.said[k] = (x.said[k] || 0) + 1;
  if (k === 'cut') {
    if (x.cut < osCuts(p)) { x.cut++; const f = .06 + .1 * osFlex(p), a = Math.round(x.ask * (1 - f) * 100) / 100; x.ask = a; osSay(x, 'club', x.cut === osCuts(p) ? `좋습니다, ${osM(a)}. 이게 우리가 할 수 있는 마지막 숫자입니다.` : `${osM(a)}까지는 생각해 보겠습니다. 그 아래는 어렵습니다.`); }
    else if (x.push < 1) { x.push++; osSay(x, 'club', `이미 말씀드렸습니다. ${osM(x.ask)}입니다. 계속 깎자고 하시면 대화를 이어 가기 어렵습니다.`); }
    else { x.club = 'closed'; s.osNo = G.year; osEnd(x, p, `${osClub(p)}이(가) 올해 협상을 닫음`); osSay(x, 'club', '우리 선수를 그렇게 싸게 보신다면 올해는 이야기할 게 없습니다.'); remember('PL' + p.id, 'os_club_closed', '해외 구단 바이아웃 협상 결렬'); }
    return { ok: true };
  }
  if (k === 'wait') { x.waited = 1;
    if (osTs() + 1 <= s.exp) { const a = Math.round(x.ask * .75 * 100) / 100; x.ask = a; osSay(x, 'club', `…내년이면 계약이 끝나고 우리는 한 푼도 못 받죠. 알겠습니다. ${osM(a)}로 하죠.`); }
    else { x.push++; osSay(x, 'club', `기다리시면 그 전에 권리가 끝나지 않습니까(${s.exp}년). 그건 협상 카드가 안 됩니다.`); }
    return { ok: true }; }
  if (k === 'agree') { x.club = 'ok'; osSay(x, 'club', `${osM(x.ask)}에 합의합니다. 선수만 동의하면 서류를 보내겠습니다.`); return { ok: true }; }
  if (k === 'half' || k === 'full') { x.pay = k; const t = osTerms(x, p); osSay(x, 'sys', `우리 부담 ${osM(t.pay)} · 선수 부담 ${osM(t.share)}`); return { ok: true }; }
  if (k === 'prom') { x.prom = 1; osSay(x, 'them', hpick(['첫 시즌부터 뛸 수 있다면 이야기가 달라집니다.', '역할을 약속해 주신다면 진지하게 생각해 보겠습니다.'], p.id, 'osprom')); return { ok: true }; }
  if (k === 'scale') { x.scale = 1; osSay(x, 'them', '루키 계약을 상한으로 맞춰 주시면 바이아웃 부담을 어느 정도 메울 수 있겠네요.'); return { ok: true }; }
  const t = osTerms(x, p), v = osWill(p, me(), { share: x.club === 'free' ? 0 : t.share, comp: t.comp, prom: x.prom, push: Math.max(0, (x.said.player || 0) - 2) });
  if (k === 'player') { x.heard = 1; const neg = v.why.filter(z => z[0] === '-'), pos = v.why.filter(z => z[0] === '+');
    osSay(x, 'them', `${osWillSelf(v.w)} ${[...pos.slice(0, 2), ...neg.slice(0, 2)].map(z => z[1]).join(' ')}`); if (rep >= 3) osSay(x, 'them', '같은 질문을 계속 하시네요. 제 생각은 그대로입니다.'); return { ok: true }; }
  if (k === 'deal') {
    if (v.w < 0) { s.osPl = G.year; osEnd(x, p, `${p.name}이(가) 올해는 해외 잔류를 택함`); osSay(x, 'them', `죄송합니다. 올해는 남겠습니다. ${(v.why.find(z => z[0] === '-') || [0, ''])[1]}`); remember('PL' + p.id, 'os_declined', '해외 잔류를 택함'); return { ok: true }; }
    const r = stashSignUser(p.id); if (!r.ok) { osSay(x, 'sys', r.msg); return { ok: false, msg: r.msg }; }
    if ((p.pick || 45) <= 30) { if (x.scale) p.slotK = 'cap'; else { const v = Math.round(p.sal / 1.2 * 1000) / 1000; if (typeof rkSetSal === 'function') rkSetSal(p, v); else p.sal = v; p.slotK = 'base'; } }   /* 슬롯(rookieSal) = 스케일 120% 상한. 이 협상에선 기본 100%로 사인하고, '120%' 카드는 상한까지 올려 주는 양보(2026-12-16: 전엔 상한에 다시 ×1.2 = 144%로 규정 초과) */
    if (t.pay > 0 && x.club !== 'free') { const f = ensureFin(); if (f) { const kk = G.phase === 'pre' ? 'osb' : 'osbOff'; f.cur[kk] = (f.cur[kk] || 0) + t.pay; finLog('osbuy', `${p.name} 해외 바이아웃 ${osM(x.ask)} 중 구단 부담(EIPPA 한도, 캡 제외)`, -t.pay); } }
    const sh = x.club === 'free' ? 0 : Math.max(0, t.share - t.comp); if (sh > 0) p.mood = clamp(p.mood - Math.min(10, sh / price(G.year) * 4), 0, 100); else p.mood = clamp(p.mood + 4, 0, 100);
    if (x.prom) { ensureTalk(); G.promises.push({ id: G.promises.length + 1, pid: p.id, who: 'PL' + p.id, kind: 'minutes', mpg: OS_PROM.mpg, games: OS_PROM.games, from: null, until: null, g0: 0, min0: 0, st: 'open', os: 1, d: dateStr() }); }
    remember('PL' + p.id, 'os_signed', x.club === 'free' ? '해외 계약 만료 후 합류' : `해외 바이아웃 합의(선수 부담 ${osM(t.share)})`);
    osEnd(x, p, `${r.msg}${x.club === 'free' ? '' : ` · 바이아웃 ${osM(x.ask)}(구단 ${osM(t.pay)} / 선수 ${osM(t.share)})`}`); osSay(x, 'them', '감사합니다. 빨리 합류해서 보여 드리겠습니다.'); return { ok: true, msg: x.res };
  }
  return { ok: false, msg: '알 수 없는 행동' };
}
function osEnd(x, p, res) { x.done = 1; x.res = res; say(`[해외 권리] ${res}`, 'trade'); }
/* 오프시즌에 걸린 역할 약속은 개막 첫 경기에 기간을 시작한다 (talk.js checkPromises에서 호출) */
function osPromStart(q, p) { if (q.from != null) return; const ss = p.ss || { g: 0, min: 0 }; q.from = G.S.day; q.until = G.S.day + q.games; q.g0 = ss.g; q.min0 = ss.min; p.mpgTarget = q.mpg; if (typeof assignRoles === 'function') assignRoles(me()); }
/* AI 합류 판단 (stash.js stashSeason): EIPPA 한도까지 부담, 선수 의사가 크게 낮으면 미룬다(마지막 해 제외) */
function osAIOk(p, t, Y) { const ts = Y + 1, ask = osAsk0(p, ts), share = Math.max(0, ask - Math.min(ask, eippa(ts))), v = osWill(p, t, { share, ts }); return v.w >= (p.stash.ready || Y + 2 > p.stash.exp ? -25 : -8); }
if (typeof module !== 'undefined') module.exports = { eippa, osM };
