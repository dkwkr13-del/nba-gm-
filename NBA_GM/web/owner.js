'use strict';
/* 구단주 예산 협상 (N4: D.4 / E.6). talk.js(대화 엔진)·scouting.js 다음, logos.js 이전에 로드.
   - 구단주(Person 'OWN'): 성향 6종(숨김, 팀 해시 고정). 말·태도로만 드러나고, 면담에서 들은 발언만 '관측된 입장'으로 남긴다.
   - 예산 원장 G.ob: 페이롤 상한(사치세 예산) · 스카우트 운영 예산(인건비+파견비) · 약속 · 변경 이력.
   - 시즌 시작 시 구단주가 예산을 정하고(성향·신뢰·팀 방향), 단장은 면담으로 증액을 요청한다(시즌당 3회).
   - 예산 승인은 CBA 합법성과 별개: 상한을 넘기는 영입·트레이드는 막히지만, 승인으로 CBA 위반이 합법화되지는 않는다.
   - 증액엔 대가가 따른다: 근거 검증(허위 근거는 신뢰 손상) · 성과 약속(시즌 말 판정) · 택스 초과 지출은 시즌 말 구단주 신뢰에 반영.
   - 협상 난수는 사용하지 않는다(응답 임계값은 상태·기억으로 결정, 문구 선택만 해시). */

const OWN_ARCH = {   // base/cap: 샐러리캡~2차 에이프런 구간의 비율. flex: 설득 여지. sc/scCap: 스카우트 운영 예산(M$). pat: 인내. sens: 택스 초과 민감도
  win:    { ko: '우승 집착형',   base: .85, cap: .97, flex: .6,  sc: 5.2, scCap: 7.5, inv: 8, invCap: 16, like: 'contend', pat: 2, sens: .25 },
  penny:  { ko: '수익 중시형',   base: .60, cap: .66, flex: .1,  sc: 3.8, scCap: 5.0, inv: 3, invCap: 6, like: 'value',   pat: 1, sens: 1.6 },
  data:   { ko: '데이터 경영형', base: .62, cap: .72, flex: .3,  sc: 6.0, scCap: 8.0, inv: 9, invCap: 18, inv: 10, invCap: 20, like: 'value',   pat: 3, sens: 1 },
  legacy: { ko: '전통 중시형',   base: .63, cap: .74, flex: .3,  sc: 4.8, scCap: 6.2, inv: 7, invCap: 14, like: 'fans',    pat: 3, sens: .8 },
  pat:    { ko: '장기 투자형',   base: .55, cap: .66, flex: .25, sc: 5.5, scCap: 7.5, like: 'dev',     pat: 4, sens: 1 },
  media:  { ko: '화제성 추구형', base: .72, cap: .85, flex: .45, sc: 4.5, scCap: 6.0, inv: 6, invCap: 12, like: 'star',    pat: 2, sens: .6 } };
const OWN_KEYS = ['win', 'penny', 'data', 'legacy', 'pat', 'media'], OWN_W = [.15, .2, .2, .15, .15, .15];
const OWN_MEET = 3, TRIP_COST = .15;
const OWN_ITEM_KO = { pay: '페이롤 상한', scout: '스카우트 운영 예산', invest: '시설·의료 투자 예산' };
const ownNow = (o, i) => i === 'pay' ? o.pay : i === 'scout' ? o.scout : o.inv, ownHard = i => i === 'pay' ? P.AP2 * price(G.year) : i === 'scout' ? 12 : 60 * price(G.year);
const OWN_RSN = [['contend', '우승 도전 가능성'], ['fans', '팬·입장 수익'], ['value', '샐러리 효율'], ['dev', '유망주 육성'], ['star', '스타·화제성']];
const OWN_STANCE = {
  win: ['돈은 문제가 아닙니다. 이기기만 하세요. 다만 못 이기면 이야기가 달라집니다.', '우승 가능성이 보이면 사치세 정도는 낼 수 있습니다.'],
  penny: ['세금은 제가 가장 싫어하는 지출입니다. 사치세 라인을 넘길 거면 정말 납득할 이유가 필요합니다.', '이익이 남아야 팀도 있는 겁니다. 낭비는 용납하지 않겠습니다.'],
  data: ['숫자로 설명해 주세요. 지출 대비 효율이 보이면 예산은 열려 있습니다.', '직관이 아니라 근거를 가져오세요.'],
  legacy: ['이 팀의 전통과 팬들이 먼저입니다. 연고 팬이 열광할 일이라면 투자하겠습니다.', '구단의 얼굴이 되는 팀을 만들어 주세요.'],
  pat: ['길게 봅니다. 성장의 근거가 있으면 기다릴 수 있고, 거기엔 투자도 합니다.', '당장의 성적보다 3년 뒤를 보고 싶습니다.'],
  media: ['화제가 되는 팀이어야 합니다. 이름값 있는 선수라면 돈은 쓰겠습니다.', '조용한 팀은 구단주도 지루합니다.'] };
const OWN_STANCE_OBS = { win: '우승 가능성을 중시하고 지출에 관대한 편', penny: '사치세·지출에 매우 민감한 편', data: '효율과 근거를 따지는 편', legacy: '팬·지역 연고를 중시하는 편', pat: '장기 육성에 호의적인 편', media: '스타·화제성에 관심이 큰 편' };

// ── 구단주·예산 원장 ──
function ownerArchOf(t) { const h = hrand('own', t, 'arch'); let a = 0; for (let i = 0; i < 5; i++) { a += OWN_W[i]; if (h < a) return OWN_KEYS[i]; } return OWN_KEYS[5]; }
function ensureOwner() {
  if (!G || G.user == null) return null; if (G.ob && G.ob.arch) { if (G.ob.inv == null) { G.ob.inv = ownerInvLine(); G.ob.invSp = 0; } return G.ob; }
  if (!G.people) G.people = {}; const t = me(), arch = ownerArchOf(t), A = OWN_ARCH[arch];
  G.ob = { arch, y: G.year, pay: 0, scout: 0, inv: 0, invSp: 0, n: 0, tripSp: 0, prom: [], log: [], obs: [] };
  G.people.OWN = { id: 'OWN', kind: 'owner', name: `${teamName(t)} 구단주`, tone: ['직설적', '차분한', '직설적', '차분한', '차분한', '유머러스'][OWN_KEYS.indexOf(arch)], trust: 0, tension: 0 };
  G.ob.pay = Math.max(ownerPayLine(), payroll(t));                  // 취임·기존 세이브: 승계한 계약은 존중
  G.ob.scout = Math.max(ownerScoutLine(), (G.scouts ? scoutCost() : 0) + .6); G.ob.inv = ownerInvLine();
  ownerLog('season', `${seasonLabel()} 초기 예산: 페이롤 상한 ${fmt(G.ob.pay)}, 스카우트 운영 ${fmt(G.ob.scout)}`); return G.ob;
}
const ownerLog = (kind, text) => { const o = G.ob; o.log.push({ d: dateStr(), y: G.year, kind, text }); if (o.log.length > 60) o.log.shift(); };
function ownerPayLine() { const o = G.ob, A = OWN_ARCH[o.arch]; let g = A.base + (G.metrics.owner - 55) * .0025 - (o.arch === 'pat' && G.goal && !G.goal.po ? .1 : 0); g = clamp(g + (typeof finGradeAdj === 'function' ? finGradeAdj() : 0), .35, A.cap); return (P.CAP + (P.AP2 - P.CAP) * g) * price(G.year); }
function ownerInvLine() { const A = OWN_ARCH[G.ob.arch]; return Math.round(clamp(A.inv * (1 + (G.metrics.owner - 55) * .01) * (typeof finInvMul === 'function' ? finInvMul() : 1), 1, A.invCap) * price(G.year) * 2) / 2; }
function ownerScoutLine() { const A = OWN_ARCH[G.ob.arch]; return Math.round(clamp(A.sc + (G.metrics.owner - 55) * .02, 3, A.scCap) * 10) / 10; }
const ownerPayCap = () => Math.min(P.AP2 * price(G.year) * .995, (P.CAP + (P.AP2 - P.CAP) * OWN_ARCH[G.ob.arch].cap) * price(G.year));
const ownerPay = () => { const o = ensureOwner(); return o ? o.pay : null; };
const ownerScout = () => { const o = ensureOwner(); return o ? o.scout : 0; };
const ownerTripSp = () => (G && G.ob ? G.ob.tripSp : 0);
function ownerSeason() {   // 새 시즌(프리시즌) 예산 설정
  const o = ensureOwner(); if (!o) return; o.y = G.year; o.n = 0; o.tripSp = 0; o.prom.forEach(q => { if (q.st === 'open' && q.y < G.year) q.st = 'void'; });
  const op = o.pay, os = o.scout, oi = o.inv; o.invSp = 0; o.pay = ownerPayLine(); o.scout = ownerScoutLine(); o.inv = ownerInvLine();
  ownerLog('season', `${seasonLabel()} 예산 설정: 페이롤 상한 ${fmt(op)} → ${fmt(o.pay)}, 스카우트 ${fmt(os)} → ${fmt(o.scout)}, 시설 투자 ${fmt(oi)} → ${fmt(o.inv)}`);
  const pay = payroll(me()), tax = P.TAX * price(G.year), over = pay > o.pay + 1e-9;
  addMsg({ from: '구단주실', type: 'budget', title: `${seasonLabel()} 운영 예산`, body: `페이롤 상한 ${fmt(o.pay)} (사치세 라인 ${fmt(tax)}, 현재 페이롤 ${fmt(pay)})\n스카우트 운영 예산 ${fmt(o.scout)} (인건비 ${fmt(scoutCost())} + 파견비)\n시설·의료 투자 예산 ${fmt(o.inv)} (재정 화면에서 집행)\n${over ? '현재 페이롤이 상한을 넘었습니다. 상한 아래로 줄이기 전에는 연봉 총액을 늘리는 영입·트레이드가 막힙니다.\n' : ''}예산 승인은 CBA 합법 여부와 별개입니다. 증액이 필요하면 면담을 요청하세요(시즌당 ${OWN_MEET}회).`, opts: [{ k: 'talk', l: '예산 면담' }, { k: 'skip', l: '그대로 승인' }], def: 'skip' });
}

// ── 확정적 규칙: 페이롤 상한 게이트 (CBA와 별개의 구단 내부 승인) ──
function ownerGate(delta) {
  if (!(delta > 1e-9)) return { ok: true }; const o = ensureOwner(); if (!o) return { ok: true }; const pay = payroll(me());
  if (pay + delta <= o.pay + 1e-9) return { ok: true };
  return { ok: false, owner: true, msg: `구단주 예산 상한 초과: 이 계약 후 페이롤 ${fmt(pay + delta)} > 승인 상한 ${fmt(o.pay)}. 구단주 > 예산 면담에서 증액을 요청하거나 연봉을 먼저 줄이세요. (CBA 합법 여부와는 별개)` };
}
function ownerTripCharge() {
  const o = ensureOwner(); if (!o) return null; const need = scoutCost() + o.tripSp + TRIP_COST;
  if (need > o.scout + 1e-9) return { ok: false, msg: `스카우트 운영 예산 부족: 인건비 ${fmt(scoutCost())} + 파견비 ${fmt(o.tripSp)} + 이번 파견 ${fmt(TRIP_COST)} > 예산 ${fmt(o.scout)}. 구단주 면담에서 증액을 요청할 수 있습니다.` };
  o.tripSp = Math.round((o.tripSp + TRIP_COST) * 100) / 100; return null;
}

// ── 시즌 말 정산: 약속 판정 + 택스 초과 ──
function ownerEval(res) {
  const o = ensureOwner(); if (!o) return; const M = G.metrics, A = OWN_ARCH[o.arch], notes = []; let d = 0;
  for (const q of o.prom) { if (q.st !== 'open' || q.y !== G.year) continue; q.W = res.W;
    if (res.W >= q.wins) { q.st = 'kept'; d += 4; remember('OWN', 'promise_kept', `${q.wins}승 약속 이행(${res.W}승)`); notes.push(`약속 이행: ${q.wins}승 → ${res.W}승 (+4.0)`); }
    else { q.st = 'broken'; const pen = Math.round((4 + Math.min(6, (q.wins - res.W) * .5)) * 10) / 10; d -= pen; remember('OWN', 'promise_broken', `${q.wins}승 약속 불이행(${res.W}승)`); notes.push(`약속 불이행: ${q.wins}승 → ${res.W}승 (−${pen.toFixed(1)})`); } }
  const pay = payroll(me()), tax = P.TAX * price(G.year);
  if (pay > tax) { let pen = Math.min(8, (pay - tax) / tax * 45 * A.sens); if (pay <= o.pay + 1e-9) pen *= .5; pen = Math.round(pen * 10) / 10;
    if (pen >= .1) { d -= pen; notes.push(`사치세 라인 초과 지출 ${fmt(pay - tax)}${pay <= o.pay + 1e-9 ? ' (승인된 예산 안 — 부담 절반)' : ''} (−${pen.toFixed(1)})`); } }
  if (!notes.length) return; M.owner = clampN(M.owner + d, 0, 100); res.dOwner += d; res.ownerNote = notes; ownerLog('eval', `${seasonLabel()} 정산: ${notes.join(' / ')}`);
  if (M.owner < 20) G.over = true;
  addMsg({ from: '구단주실', title: `${seasonLabel()} 예산 정산`, body: notes.join('\n') + `\n구단주 신뢰 ${d >= 0 ? '+' : ''}${d.toFixed(1)} 반영` });
}

// ── 면담 ──
function reasonOk(k) {
  const R = rosterMe(), M = G.metrics;
  if (k === 'contend') return G.goal.rank <= 8; if (k === 'fans') return M.fan >= 50; if (k === 'value') return payroll(me()) <= P.TAX * price(G.year);
  if (k === 'dev') return R.filter(p => p.age <= 24 && p.est >= 60).length >= 3; if (k === 'star') return R.some(p => p.est >= 82); return false;
}
const REASON_OK = { contend: '우리 전력이 상위권이라는 건 인정합니다.', fans: '팬 여론이 나쁘지 않다는 보고는 받았습니다.', value: '페이롤이 택스 라인 안에 있는 건 사실이군요.', dev: '키울 만한 젊은 선수들이 있다는 건 압니다.', star: '확실히 간판 선수가 있긴 합니다.' };
const REASON_BAD = { contend: '우승 도전이라기엔 전력이 그 정도는 아닌데요.', fans: '팬 여론이 그 정도로 뜨겁진 않습니다.', value: '이미 택스 라인을 넘겼는데 효율 이야기를 하시는 건가요?', dev: '키울 만한 젊은 선수가 그리 많아 보이지 않습니다.', star: '팀을 대표할 스타는 아직 없습니다.' };
const REASON_LIKE = { win: '바로 제가 중요하게 보는 점입니다.', penny: '비용 대비 말이 되는 이야기군요.', data: '그런 근거를 원했습니다.', legacy: '팬들이 반길 이야기입니다.', pat: '그런 시각이 마음에 듭니다.', media: '화제가 될 만한 이야기네요.' };
function startBudgetTalk(m) {
  const o = ensureOwner(); if (!o) return { ok: false, msg: '구단을 먼저 선택하세요.' }; if (G.over) return { ok: false, msg: '구단주 면담을 할 수 없습니다.' }; ensureTalk();
  const open = G.convs.find(c => c.topic === 'budget' && c.st !== 'closed'); if (open) { if (m && !open.msg) open.msg = m.id; return { ok: true, c: open }; }
  if (o.n >= OWN_MEET) return { ok: false, msg: `이번 시즌 예산 면담 ${OWN_MEET}회를 모두 사용했습니다. 구단주는 같은 이야기를 반복하는 것을 좋아하지 않습니다.` };
  o.n++; const A = OWN_ARCH[o.arch], kept = Math.min(2, memOf('OWN', 'promise_kept').length), broke = Math.min(2, memOf('OWN', 'promise_broken').length), walked = memOf('OWN', 'meeting_walked').length;
  const c = { id: ++G.cid, topic: 'budget', pid: null, who: 'OWN', pl: 'OWN', msg: m ? m.id : null, st: 'open', round: 0, pat: Math.max(2, A.pat + (G.metrics.owner >= 70 ? 1 : 0) - broke - (walked ? 1 : 0)), turns: [], offer: null, rev: 0, last: null, tent: null, flags: {}, d0: dateStr(), dm: 0,
    hid: { mem: kept * .05 - broke * .08, rs: 0, pb: 0 } }; G.convs.push(c);
  const pay = payroll(me()), tax = P.TAX * price(G.year);
  say1(c, 'them', `${hpick(['앉으세요.', '바쁜 시기인데 와 줬군요.', '예산 이야기라고요?'], c.id, 'g')} 올해 페이롤 상한은 ${fmt(o.pay)}, 스카우트 운영 예산은 ${fmt(o.scout)}, 시설·의료 투자 예산은 ${fmt(o.inv)}입니다. 지금 페이롤은 ${fmt(pay)}${pay > tax ? ' — 이미 사치세 라인을 넘었군요' : ''}. 무슨 일입니까?`);
  if (broke) say1(c, 'them', '그리고 지난번 약속은 아직 기억하고 있습니다.'); else if (kept) say1(c, 'them', '지난번 약속을 지켜 준 건 고맙게 생각합니다.');
  return { ok: true, c };
}
function budgetActions(c) {
  const A = [], f = c.flags;
  A.push({ k: 'ask', l: '예산 증액을 요청한다…', input: 'budget' });
  if (!f.why) A.push({ k: 'why', l: '올해 예산 기조를 묻는다' });
  for (const [k, l] of OWN_RSN) if (!f['r_' + k]) A.push({ k: 'r_' + k, l: '근거: ' + l });
  if (!f.prom && ['off', 'pre', 'reg'].includes(G.phase)) A.push({ k: 'prom', l: '성과를 약속한다…', input: 'wins' });
  A.push({ k: 'end', l: '면담을 마친다' }); return A;
}
function budgetIntent(c, text) {
  const t = String(text || '').trim(); if (!t) return { k: 'unclear' };
  if (c.st === 'tentative') { if (/확정|좋아|그렇게 하|오케이|ok|감사/i.test(t)) return { k: 'confirm' }; if (/취소|보류|잠깐|아니/.test(t)) return { k: 'cancel' }; }
  const w = t.match(/(\d+)\s*승/); if (w) return { k: 'prom', wins: +w[1] };
  const n = t.match(/(\d+(?:\.\d+)?)/); if (n && /예산|상한|페이롤|연봉|스카우|시설|의료|투자|경기장|\$|M\b|밀리언|올려|증액|늘려/.test(t)) return { k: 'ask', item: /스카우/.test(t) ? 'scout' : /시설|의료|투자|경기장/.test(t) ? 'invest' : 'pay', amt: +n[1] };
  if (/우승|도전/.test(t)) return { k: 'r_contend' }; if (/팬|관중|입장|수익/.test(t)) return { k: 'r_fans' }; if (/효율|가성비|가치|잉여/.test(t)) return { k: 'r_value' };
  if (/유망주|육성|미래|성장/.test(t)) return { k: 'r_dev' }; if (/스타|화제|흥행/.test(t)) return { k: 'r_star' };
  if (/기조|방침|올해|왜|생각/.test(t)) return { k: 'why' }; if (/끝|그만|마치|나가/.test(t)) return { k: 'end' };
  return { k: 'unclear' };
}
INTENT_HELP.budget = '이해할 수 있는 말: "페이롤 215로 올려 주세요", "스카우트 6.5", "시설 투자 12", "40승 약속하겠습니다", "우승 도전/팬/효율/유망주/스타 때문입니다", "올해 기조가 뭔가요", "그만"';
function ownerG(c) { const A = OWN_ARCH[G.ob.arch]; return clamp(A.flex + (G.metrics.owner - 55) * .004 + c.hid.mem + c.hid.rs + c.hid.pb, 0, 1); }
function ownerLim(c, item) {
  const o = G.ob, A = OWN_ARCH[o.arch]; if (item === 'invest') { const cap = A.invCap * price(G.year), now = o.inv; return cap <= now ? now : now + (cap - now) * clamp(ownerG(c) + .05, 0, 1); }
  if (item === 'scout') { const cap = A.scCap, now = o.scout; return cap <= now ? now : now + (cap - now) * clamp(ownerG(c) + .1, 0, 1); }
  const cap = ownerPayCap(), now = o.pay; return cap <= now ? now : now + (cap - now) * ownerG(c);
}
function budgetTurn(c, act) {
  const o = ensureOwner(), A = OWN_ARCH[o.arch]; c.round++;
  if (act.text != null) { say1(c, 'gm', act.text); const it = budgetIntent(c, act.text);
    if (it.k === 'unclear') { say1(c, 'them', hpick(['무슨 말씀인지 정확히 모르겠군요. 금액이나 근거를 구체적으로 말해 주세요.', '돌려 말하지 말고 숫자와 이유를 대세요.'], c.id, c.round)); say1(c, 'sys', INTENT_HELP.budget); return { ok: true }; }
    act = Object.assign(it, { said: true }); }
  const k = act.k, M = G.metrics, item = ['scout', 'invest'].includes(act.item) ? act.item : 'pay', say = t => say1(c, 'them', t);
  if (!act.said) { if (k === 'ask') say1(c, 'gm', `${OWN_ITEM_KO[item]}을(를) ${fmt(act.amt)}로 올려 주십시오.`); else if (k === 'prom') say1(c, 'gm', `올 시즌 ${act.wins}승 이상을 약속하겠습니다.`);
    else if (k === 'why') say1(c, 'gm', '올해 예산에 대한 구단주님의 생각을 듣고 싶습니다.'); else if (k === 'end') say1(c, 'gm', '오늘은 여기까지 하겠습니다.'); else if (k.startsWith('r_')) say1(c, 'gm', `이유는 ${OWN_RSN.find(x => 'r_' + x[0] === k)[1]}입니다.`); }
  if (k === 'why') { c.flags.why = true; const L = OWN_STANCE[o.arch]; say(L[0]); say(hpick(L.slice(1), c.id, 'why2') || L[0]);
    if (!o.obs.some(x => x.a === o.arch)) o.obs.push({ a: o.arch, d: dateStr(), text: OWN_STANCE_OBS[o.arch] }); return { ok: true }; }
  if (k.startsWith('r_')) { const r = k.slice(2); if (c.flags[k] || !OWN_RSN.some(x => x[0] === r)) return { ok: false, msg: '이미 말한 근거입니다.' }; c.flags[k] = true; const good = reasonOk(r), like = A.like === r;
    if (good) { c.hid.rs += like ? .09 : .03; say(REASON_OK[r] + (like ? ' ' + REASON_LIKE[o.arch] : '')); }
    else { c.hid.rs -= .03; c.pat--; c.flags.bluff = true; M.owner = clampN(M.owner - .5, 0, 100); say(REASON_BAD[r] + ' 사실과 다른 근거는 곤란합니다.'); remember('OWN', 'bluff', `근거가 사실과 달랐음(${OWN_RSN.find(x => x[0] === r)[1]})`); return patienceB(c); }
    return { ok: true }; }
  if (k === 'prom') {
    if (c.flags.prom) { say1(c, 'sys', '이미 이번 면담에서 성과를 약속했습니다.'); return { ok: false }; } if (!['off', 'pre', 'reg'].includes(G.phase)) { say1(c, 'sys', '플레이오프·드래프트 기간에는 다음 시즌 성과를 약속할 수 없습니다. 오프시즌에 다시 오세요.'); return { ok: false }; }
    const W = Math.round(act.wins), lo = 15, hi = Math.min(70, G.goal.wins + 12); if (!(W >= lo && W <= hi)) { say1(c, 'sys', `약속할 수 있는 승수는 ${lo}~${hi}승 범위입니다(구단 목표 ${G.goal.wins}승 +12까지).`); return { ok: false }; }
    c.flags.prom = true; c.promise = { wins: W }; const gain = clamp((W - G.goal.wins) * .035, 0, .2); c.hid.pb = gain;
    if (gain <= 0) say(`${W}승이요? 그 정도는 목표 안에 들어 있는 숫자입니다. 약속으로 쳐 주긴 어렵습니다.`);
    else { say(hpick([`${W}승… 그 숫자를 기억해 두겠습니다. 시즌 끝에 확인하죠.`, `${W}승이라. 말로만 하는 약속이 아니길 바랍니다.`], c.id, 'pm')); if (W > G.goal.wins + 8) c.pat--; }
    say1(c, 'sys', `성과 약속 ${W}승이 협상에 반영됩니다. 증액이 확정되면 시즌 말에 판정(이행 +4, 불이행 −4~−10)됩니다.`); return { ok: true }; }
  if (k === 'ask') {
    const now = ownNow(o, item), amt = Math.round(act.amt * 10) / 10, hard = ownHard(item);
    if (!(amt > now + .05)) { say1(c, 'sys', `현재 승인된 ${OWN_ITEM_KO[item]}은 ${fmt(now)}입니다. 그보다 높은 금액을 제시하세요.`); return { ok: false }; }
    if (amt > hard) { say1(c, 'sys', item === 'pay' ? `페이롤 상한은 2차 에이프런(${fmt(hard)})을 넘길 수 없습니다. 구단주가 승인해도 CBA 위반은 합법화되지 않습니다.` : `${OWN_ITEM_KO[item]}은 ${fmt(hard)} 이하만 가능합니다.`); return { ok: false }; }
    if (!c.flags.asked && !Object.keys(c.flags).some(x => x.startsWith('r_')) && !c.flags.prom) { c.flags.asked = true; say('이유부터 들어 봅시다. 그 돈을 왜, 어디에 쓰려는 겁니까? 근거가 있으면 말해 보세요.'); return { ok: true }; }
    const prev = c.offer, same = prev && prev.item === item && prev.amt === amt; c.offer = { item, amt, rev: ++c.rev }; const lim = ownerLim(c, item);
    if (amt <= lim + 1e-9) { c.st = 'tentative'; c.tent = { kind: 'budget', item, amt, prom: c.promise || null };
      say(item === 'pay' && amt > P.TAX * price(G.year) ? `사치세 라인을 넘기는 금액이로군요… ${hpick(['이번 한 번만입니다.', '결과로 증명하세요.', '그 대신 성적은 책임지셔야 합니다.'], c.id, c.rev)}` : hpick(['좋습니다. 그 정도라면 승인하죠.', '알겠습니다. 쓸 만한 곳에 쓰세요.', '그 선이면 받아들이겠습니다.'], c.id, c.rev));
      say1(c, 'sys', `확정 요약: ${OWN_ITEM_KO[item]} ${fmt(now)} → ${fmt(amt)}${c.promise ? ` · 성과 약속 ${c.promise.wins}승 이상(시즌 말 판정)` : ''}. 확정 시 예산 원장에 기록되며 이번 시즌 면담 횟수는 돌아오지 않습니다.${item === 'pay' && amt > P.TAX * price(G.year) ? ' 사치세 라인 초과분은 시즌 말 구단주 신뢰에 부담이 됩니다.' : ''}`); return { ok: true }; }
    if (same) { c.pat--; say('같은 금액을 다시 들어도 대답은 같습니다.'); return patienceB(c); }
    if (lim <= now + .05) { c.pat--; say(hpick(['더는 어렵습니다. 지금 예산이 제가 생각하는 한계입니다.', '올려 줄 생각이 없습니다. 지금 주어진 안에서 해결하세요.'], c.id, c.rev)); return patienceB(c); }
    if (amt > lim * 1.12 + 4) { c.pat--; M.owner = clampN(M.owner - .3, 0, 100); }
    const anchor = now + (lim - now) * .6, raw = anchor + (lim - anchor) * Math.min(1, c.rev * .34), step = item === 'pay' ? .5 : .1, counter = Math.floor(raw / step + 1e-9) * step; c.last = counter > now + 1e-9 ? { item, amt: Math.round(counter * 10) / 10 } : null;
    say(c.last ? `${fmt(amt)}은 무리입니다. ${fmt(c.last.amt)}까지라면 생각해 보겠습니다.` : '그 금액은 곤란합니다. 근거를 더 보여 주세요.');
    return patienceB(c); }
  if (k === 'confirm' && c.st === 'tentative') { const r = cmdBudget(c); if (!r.ok) { say1(c, 'sys', '확정 실패: ' + r.msg); c.st = 'open'; c.tent = null; return r; } say('좋습니다. 서류에 올리겠습니다.'); closeConv(c, 'approved', r.msg); return r; }
  if (k === 'cancel' && c.st === 'tentative') { c.st = 'open'; c.tent = null; c.pat--; say('합의해 놓고 물러서는 겁니까?'); return patienceB(c); }
  if (k === 'end') { say(hpick(['그래요. 필요하면 다시 오세요. 횟수가 남아 있다면.', '알겠습니다. 결과로 이야기하죠.'], c.id, 'end')); closeConv(c, 'ended', '결론 없이 면담 종료'); return { ok: true }; }
  return { ok: false, msg: '지금은 할 수 없는 행동입니다.' };
}
function patienceB(c) {
  if (c.pat > 0) return { ok: true }; const M = G.metrics; M.owner = clampN(M.owner - 1.5, 0, 100); remember('OWN', 'meeting_walked', '예산 면담 도중 구단주가 자리를 뜸');
  say1(c, 'them', hpick(['오늘은 여기까지 하겠습니다. 시간 낭비였군요.', '더 들을 이야기가 없습니다. 나가 보세요.'], c.id, 'walk')); closeConv(c, 'walked', '구단주가 면담을 끝냄 (신뢰 −1.5)'); return { ok: true, ended: true };
}
function cmdBudget(c) {   // 확정: 검증 통과 시에만 원장 변경
  const t = c.tent, o = ensureOwner(); if (!t || c.st !== 'tentative') return { ok: false, msg: '확정할 합의가 없습니다.' }; if (G.over) return { ok: false, msg: '더 이상 단장이 아닙니다.' };
  const now = ownNow(o, t.item), hard = ownHard(t.item);
  if (!(t.amt > now + .05) || t.amt > hard + 1e-9) return { ok: false, msg: '규정 또는 현재 승인 예산과 맞지 않는 금액입니다.' };
  if (t.prom && !['off', 'pre', 'reg'].includes(G.phase)) return { ok: false, msg: '지금은 성과 약속을 등록할 수 없는 시기입니다.' };
  if (t.item === 'pay') o.pay = t.amt; else if (t.item === 'invest') o.inv = t.amt; else o.scout = t.amt;
  if (t.prom) o.prom.push({ id: o.prom.length + 1, y: G.year, wins: t.prom.wins, st: 'open', d: dateStr(), item: t.item, amt: t.amt });
  const txt = `${OWN_ITEM_KO[t.item]} ${fmt(now)} → ${fmt(t.amt)}${t.prom ? ` (성과 약속 ${t.prom.wins}승)` : ''}`;
  ownerLog('raise', txt); remember('OWN', 'budget_ok', txt); say(`[예산] ${txt}`, 'trade'); return { ok: true, msg: `증액 승인: ${txt}` };
}
function ownerStanceText() { const o = G.ob; return o && o.obs.length ? o.obs.map(x => `${x.d} 면담 발언 기준 — ${x.text}`).join(' / ') : null; }
if (typeof module !== 'undefined') module.exports = { ownerArchOf, OWN_ARCH };
