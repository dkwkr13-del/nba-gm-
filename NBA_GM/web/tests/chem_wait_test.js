// 응답 대기(wait.js)·팀 케미(chem.js)·소문 확장/기자 모순 지적(rumor.js 확장) 테스트
// 실행: node NBA_GM/web/tests/chem_wait_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false;
    while (G.S.day < 8) stepOne(); G.tradeLog = G.tradeLog || [];
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; }, u = () => me();
    const steps = (k, f) => { for (let i = 0; i < k; i++) { stepOne(); if (f && f()) return i + 1; } return k; };
    // 받아들일 만한 거래 찾기(우리가 더 주는 쪽)
    const goodDeal = () => { for (const t of [...Array(30).keys()].filter(t => t !== u())) for (const x of G.teams[u()].filter(p => p.est >= 70).sort((a, b) => a.est - b.est)) for (const q of G.teams[t].filter(p => !isCore(t, p)).sort((a, b) => a.est - b.est).slice(0, 4)) {
      const d = { give: [x.id], get: [q.id], gp: [], tp: [] }; if (!legalD(d, t).ok) continue; const e = aiTradeEval(t, [x], [q], [], []); if (e.gain >= e.need + 4) return { t, x, q }; } return null; };

    // W1 트레이드 제안 → 즉답 없음 → 1~3일 뒤 답신(대화·소식함) → 확정은 그 뒤 사용자 결정
    { reset(); const g = goodDeal(), ids0 = G.teams[u()].map(p => p.id).sort().join(); const c = openTradeTalk(g.t, [g.x.id], [g.q.id]), n0 = c.turns.length;
      const r = dealAct(c.id, { k: 'offer' }), waited = !!c.wait && !c.offer && c.st === 'open', ack = c.turns.slice(n0).map(t => t.who).join(','), due = c.wait.due - G.clock;
      const acts = actionsFor(c).map(a => a.k); const k = steps(4, () => !c.wait);
      const rep = G.inbox.find(m => m.type === 'deal_reply' && m.data.cid === c.id), mid = G.teams[u()].map(p => p.id).sort().join();
      const tent = c.st === 'tentative'; let done = null; if (tent) { done = talkAct(c.id, { k: 'confirm' }); }
      ok('W1', r.wait && waited && ack === 'gm,them,sys' && due >= 1 && due <= 3 && acts[0] === 'wdraw' && !acts.includes('offer') && k === due && rep && rep.crit && rep.opts && ids0 === mid && tent && done.ok && G.teams[u()].some(p => p.id === g.q.id),
        `대기 ${due}일 → ${k}일 뒤 답신 "${rep && rep.title}", 대기 중 행동 [${acts.join(',')}], 답 전 로스터 불변 ${ids0 === mid}, 확정 후 체결 ${done && done.ok}`); }
    // W2 규정 위반·같은 제안은 대기 없이 즉답(되묻지 않고 바로 알려 줌)
    { reset(); let hit = null; for (const t of [...Array(30).keys()].filter(t => t !== u())) { const big = G.teams[t].slice().sort((a, b) => b.sal - a.sal)[0], sm = G.teams[u()].slice().sort((a, b) => a.sal - b.sal)[0]; const d = { give: [sm.id], get: [big.id], gp: [], tp: [] }; if (!legalD(d, t).ok) { hit = { t, d }; break; } }
      const c = openTradeTalk(hit.t, hit.d.give, hit.d.get), r = dealAct(c.id, { k: 'offer' }), sys = c.turns.filter(t => t.who === 'sys').map(t => t.txt).join(' ');
      ok('W2', !c.wait && /규정/.test(sys), `규정 위반 → 대기 없이 "${sys.slice(0, 50)}…"`); }
    // W3 철회 · 대기 중 질문은 가능 · 자연어 조건 수정은 지금 반영하고 제안만 대기
    { reset(); const g = goodDeal(), c = openTradeTalk(g.t, [g.x.id], [g.q.id]); dealAct(c.id, { k: 'offer' }); const qa = dealAct(c.id, { k: 'want' }), again = dealAct(c.id, { k: 'offer' });
      const w = dealAct(c.id, { k: 'wdraw' }), back = actionsFor(c).some(a => a.k === 'offer'); const T2 = G.teams[g.t]; while (T2.length > 13) { const z = T2.filter(p => p.id !== g.q.id).reduce((a, b) => a.est < b.est ? a : b); T2.splice(T2.indexOf(z), 1); z.team = null; G.fa.push(z); } const extra = G.teams[u()].filter(p => p.id !== g.x.id && p.est < 70 && legalD({ give: [g.x.id, p.id], get: [g.q.id], gp: [], tp: [] }, g.t).ok)[0];
      const t2 = dealAct(c.id, { text: `${extra.name} 추가` }), mod = c.deal.give.includes(extra.id) && !!c.wait;
      ok('W3', qa.ok && !again.ok && w.ok && back && mod, `대기 중 질문 ${qa.ok} · 중복 제안 거절 ${!again.ok} · 철회 ${w.ok} 후 제안 가능 ${back} · "추가" 발언 → 조건 반영+대기 ${mod}`); }
    // W4 연장 조건 제시도 대기 → 답신 → 확정 시 등록
    { reset(); const p = G.teams[u()].filter(p => p.years <= 1 && !p.ext && marketEst(p, G.year + 1).sal * 1.35 < extCap(p).sal).sort((a, b) => b.est - a.est)[0];   /* 연장 한도(베테랑: 현재 연봉·리그 평균의 140%) 안에서 합의할 수 있는 선수 */ const m = addMsg({ from: '에이전트', type: 'ext', title: 't', body: 't', opts: [{ k: 'talk', l: 't' }, { k: 'later', l: 'l' }], def: 'later', data: { pid: p.id } }), c = openTalk(m);
      const sal = Math.min(P.MAXSAL * price(G.year + 1), Math.ceil(c.hid.res * 1.08 * 10) / 10), r = dealAct(c.id, { k: 'offer', sal, yrs: c.hid.yrs }), w = !!c.wait && !c.offer; steps(4, () => !c.wait);
      const rep = G.inbox.find(x => x.type === 'deal_reply' && x.data.cid === c.id), cf = c.st === 'tentative' ? talkAct(c.id, { k: 'confirm' }) : null;
      ok('W4', r.wait && w && rep && /에이전트/.test(rep.from) && msgCat(rep) === 'deal' && cf && cf.ok && p.ext && p.ext.sal === sal, `연장 ${sal}M×${c.hid.yrs} → 답신 "${rep && rep.title}" (분류 ${rep && msgCat(rep)}) → 확정 ${cf && cf.ok}`); }
    // W5 FA 영입 제안 → 답(합의/경쟁 구단 계약/거절) → 합의면 서명해야 등록 · 재계약도 같은 흐름
    { reset(); const R0 = G.teams[u()]; while (R0.length >= 15) { const c0 = R0.reduce((a, b) => a.est < b.est ? a : b); R0.splice(R0.indexOf(c0), 1); c0.team = null; G.fa.push(c0); }
      const f = G.fa.filter(p => !isUdfa(p) && signFA(p.id, true).ok).sort((a, b) => b.est - a.est)[0], mle0 = G.mleUsed, r = faOffer(f.id), o = G.dealWait[G.dealWait.length - 1], still = G.fa.includes(f) && f.team !== u() && G.mleUsed === mle0;
      steps(4, () => o.st !== 'open'); const m = G.inbox.find(x => x.type === 'fa_reply' && x.data.oid === o.id); let fin = o.st;
      if (o.st === 'agreed') { const pre = f.team; resolve(m.id, 'sign'); fin = o.st + (pre !== u() && f.team === u() ? '+등록' : ''); }
      const good = o.st === 'signed' ? f.team === u() : o.st === 'lost' ? f.team === o.hid.rv : o.st === 'declined' ? G.fa.includes(f) : false;
      ok('W5', r.ok && still && m && good, `FA ${f.name}: 제안 직후 미등록 ${still} → ${fin} (경쟁 구단 ${o.hid.rv != null ? ABBR[o.hid.rv] : '없음'})`); }
    // W6 '즉시 응답' 설정: 대기 없이 바로 답 · 드래프트 당일도 즉석
    { reset(); G.dealDelay = false; const g = goodDeal(), c = openTradeTalk(g.t, [g.x.id], [g.q.id]); dealAct(c.id, { k: 'offer' }); const inst = !c.wait && c.st === 'tentative'; G.dealDelay = true; const ph = G.phase; G.phase = 'draft'; const off = waitOn(); G.phase = ph;
      ok('W6', inst && !off, `즉시 모드 바로 합의 ${inst} · 드래프트 중 대기 ${off}`); }
    // W7 저장 왕복: 대기 중 제안이 저장되고 불러온 뒤에도 같은 날 답이 온다
    { reset(); const g = goodDeal(), c = openTradeTalk(g.t, [g.x.id], [g.q.id]); dealAct(c.id, { k: 'offer' }); const due = c.wait.due, s = await packSave({ slot: 0 }), un = await unpackSave(s.str); G = un.G; RNG.s = un.rng;
      const c2 = G.convs.find(x => x.id === c.id), ok1 = !!c2.wait && c2.wait.due === due; steps(4, () => !c2.wait); const rep = G.inbox.find(m => m.type === 'deal_reply' && m.data.cid === c.id);
      ok('W7', un.ok && ok1 && rep && G.clock >= due, `저장 후 대기 유지 ${ok1}, 답신 ${!!rep}`); }

    // C1 케미: 범위·말 단계·경기 보정 크기, 주 난수열 불변(케미가 바뀌어도 난수 호출 수 동일)
    { reset(); steps(20); const vs = Object.values(G.chem.v), inR = vs.every(v => v >= 0 && v <= 100), ed = [...Array(30).keys()].map(chemEdge), edOk = ed.every(x => [-2, -.8, 0, .7, 1.5].includes(x));
      const S1 = JSON.stringify(G), R1 = RNG.s, run = () => { G = JSON.parse(S1); RNG.s = R1; steps(6); return RNG.s + '|' + G.userLog.map(g => g.ph + ':' + g.pa).join() + '|' + JSON.stringify(G.chem.v); };
      const a = run(), a2 = run(), keep = chemEdge; chemEdge = () => 0; const z = run(); chemEdge = keep;
      ok('C1', inR && edOk && a === a2 && vs.length === 30, `30구단 케미 범위 ${inR}, 보정값 ${[...new Set(ed)].join('/')}, 같은 시드 재현 ${a === a2}, 케미 보정 유무에 따라 결과 ${a === z ? '같음(이 구간 영향 없음)' : '달라짐'}`); }
    // C2 새 얼굴: 트레이드로 온 선수는 적응 중(함께 뛴 경기 0부터), 충격 음수, 카드에 이름
    { reset(); const g = goodDeal(); execTradeAB(u(), g.t, [g.x.id], [g.q.id], [], [], 'user'); const s0 = G.chem.shock[u()] || 0; chemDay(); const q = g.q, card = chemCard();
      ok('C2', q.chT === u() && q.chG === 0 && (G.chem.shock[u()] || 0) < s0 + 0.01 && card.includes(q.name) && /적응 중/.test(card), `${q.name} 합류 → 함께 뛴 경기 ${q.chG}, 충격 ${(G.chem.shock[u()] || 0).toFixed(1)}, 카드 '적응 중' 표시`); }
    // C3 소문 → 라커룸 충돌 → 공개 성명 → 그 선수를 트레이드 → 기자 모순 지적 기자회견(맥락 효과)
    { reset(); let X = null, msg = null; const cand = G.teams[u()].filter(p => p.mpg > 0).filter(p => { const T = chTraits(p); return T.patience < .4 || T.temper > .7; });
      for (const p of cand) { for (let id = 90000; id < 90020 && !msg; id++) { const n0 = G.inbox.length; chemRumorHit(p, { id, rep: 'R2' }); if (G.inbox.length > n0 && G.inbox[0].type === 'chem_clash') { msg = G.inbox[0]; X = p; } } if (msg) break; }
      const opts = msg ? msg.opts.map(o => o.k).join(',') : ''; resolve(msg.id, 'press'); const s = G.pubSay && G.pubSay[G.pubSay.length - 1];
      let tt = null; for (const t of [...Array(30).keys()].filter(t => t !== u())) { const q = G.teams[t].find(q => tradeLegal(u(), [X.id], t, [q.id]).ok); if (q) { tt = [t, q]; break; } }
      steps(1); const k0 = G.inbox.length; execTradeAB(u(), tt[0], [X.id], [tt[1].id], [], [], 'user'); rumorTick(); const im = G.inbox.find(m => m.type === 'interview' && m.data.kind === 'contra');
      const qs = im ? interviewQs('contra', im) : [], f0 = G.metrics.media, ans = qs[0] && qs[0][1][1]; if (ans) applyInterview([ans[2]]);
      ok('C3', msg && opts === 'joint,player,coach,press' && s && s.kind === 'keep' && s.pid === X.id && s.st === 'broken' && im && qs[0][0].includes(s.d) && qs[0][1].length === 4 && s.ans === '사과' && G.metrics.media === Math.min(100, f0 + 2),
        `충돌 "${msg && msg.title}" 선택지 ${opts} → 공개 성명 기록 → ${X && X.name} 트레이드 → 기자회견 "${qs[0] ? qs[0][0].slice(0, 60) : ''}…" → 사과 기록`); }
    // C4 면담 '라커룸 분위기' 질문: 선수 시각 답변(주장 표시) · 드러난 마찰만 카드에
    { reset(); const p = G.teams[u()].find(p => p.mpg > 0 && p.mpg < 22), m = addMsg({ from: p.name, type: 'meeting', title: 't', body: 't', opts: [{ k: 'talk', l: 't' }], def: 'talk', data: { pid: p.id } }), c = openTalk(m);
      const has = actionsFor(c).some(a => a.k === 'locker'), r = talkAct(c.id, { k: 'locker' }), last = c.turns[c.turns.length - 1];
      ok('C4', has && r.ok && last.who === 'them' && last.claim && last.txt.length > 10 && !actionsFor(c).some(a => a.k === 'locker'), `"${last.txt.slice(0, 60)}…"`); }
    // C5 숨은 값: 케미 숫자·성격 점수를 바꿔도(같은 단계 안) 화면 동일, 카드에 케미 수치 없음
    { reset(); steps(10); const u0 = u(), v = G.chem.v[u0], band = chWord(v + (G.chem.shock[u0] || 0)), h1 = chemCard() + pageRoster(); let dv = 0; const tr0 = chemTrend(u0); for (const d of [.4, -.4, .2, -.2]) { G.chem.v[u0] = v + d; const sameTr = chemTrend(u0) === tr0; G.chem.v[u0] = v; if (chWord(v + d + (G.chem.shock[u0] || 0)) === band && sameTr) { dv = d; break; } }   /* 공개 단계와 공개 추세(±4 구간) 둘 다 그대로인 범위에서만 흔든다 */
      G.chem.v[u0] = v + dv; const h2 = chemCard() + pageRoster(); G.chem.v[u0] = v; const leak = new RegExp('\\b' + Math.round(v) + '\\b').test(chemCard().replace(/\d{2}-\d{2}/g, ''));
      ok('C5', h1 === h2 && !leak, `단계 '${band}' 안에서 숨은 값 ±${Math.abs(dv)} → 화면 동일 ${h1 === h2}, 카드 수치 노출 ${leak}`); }

    // X1 스타 부상: 소식함 '리그 소식' + 기자 결장 기간 보도 → 복귀 시 확인/정정(정확한 기자만 맞음)
    { reset(); const t = [...Array(30).keys()].find(t => t !== u() && G.teams[t].some(rmStar)), p = G.teams[t].filter(rmStar).sort((a, b) => b.est - a.est)[0];
      G.S.inj[p.id] = { g: 20, txt: '테스트 부상', g0: 20 }; rmInjury(p, t, 20, '테스트 부상'); const m = G.inbox[0], r = G.rumors.filter(z => z.kind === 'inj' && z.pid === p.id).pop();
      r.hid.d0 = G.S.day - 20; delete G.S.inj[p.id]; rmResolve(); const exp = r.hid.right ? 'confirmed' : 'corrected';
      ok('X1', m.type === 'league' && msgCat(m) === 'league' && /결장 기간 미정/.test(m.body) && !/20경기/.test(m.title) && r && r.st === exp && r.hist.length === 2, `"${m.title}" · 보도 "${r.txt.slice(0, 50)}…" → ${RM_ST[r.st]}(정확한 기자 ${r.hid.right})`); }
    // X2 감독 경질설: 실제 핫시트가 높은 구단만 · 경질되면 확인
    { reset(); const t = [...Array(30).keys()].find(t => t !== u()); ensureStaff().hs[t] = 92; let r = null; for (let d = 13; d <= 73 && !r; d += 5) { for (let k = 0; k < 30; k++) if (k !== t && k !== u()) ensureStaff().hs[k] = Math.min(ensureStaff().hs[k], 40); rmCoachTick(d); r = G.rumors.find(z => z.kind === 'coach' && z.s === t); }
      const bad = G.rumors.filter(z => z.kind === 'coach' && z.hid.hs < 50).length; coachFire(t, true); rmResolve();
      ok('X2', r && bad === 0 && r.st === 'confirmed' && r.hist.length === 2, `"${r && r.txt.slice(0, 50)}…" → ${r && RM_ST[r.st]}, 근거 없는(핫시트 50 미만) 경질설 ${bad}건`); }
    // X3 시즌 진행: 리그 소식은 스타만, 스타 트레이드설·공식 트레이드·부상이 소식함에 (55일 안에 소식이 없는 난수 궤적이 있어, 시작 난수를 바꿔 최대 4번 본다)
    { let L = [], nonStar = 0, tries = 0; for (; tries < 4 && L.length < 2; tries++) { reset(); RNG.s = RS + tries; G.easy = true; steps(55); G.easy = false; L = G.inbox.filter(m => m.type === 'league'); nonStar = L.filter(m => m.data.pid != null && findPlayer(m.data.pid) && !rmStar(findPlayer(m.data.pid)) && !/\[공식\]|\[소문\]/.test(m.title)).length; }
      ok('X3', L.length >= 2 && nonStar === 0, `55일 리그 소식 ${L.length}건(시도 ${tries}회) — 부상 ${L.filter(m => /^\[부상\]/.test(m.title)).length} · 소문 ${L.filter(m => /^\[소문\]/.test(m.title)).length} · 공식 ${L.filter(m => /^\[공식\]/.test(m.title)).length}, 비스타 부상 알림 ${nonStar}`); }
    // X4 FA 소문: 우리가 보낸 FA 제안에서만 생기고, 결과로 판정
    { reset(); const L = G.fa.filter(p => p.est >= 70 && signFA(p.id, true).ok); let r = null, o = null; while (G.teams[u()].length >= 15) { const c0 = G.teams[u()].reduce((a, b) => a.est < b.est ? a : b); G.teams[u()].splice(G.teams[u()].indexOf(c0), 1); c0.team = null; G.fa.push(c0); }
      for (const p of L) { const x = faOffer(p.id); if (!x.ok) continue; o = G.dealWait[G.dealWait.length - 1]; r = G.rumors.find(z => z.kind === 'fa' && z.oid === o.id); if (r) break; waitCancel(o.id); }
      if (r) { steps(4, () => o.st !== 'open'); }
      ok('X4', !L.length || (r ? r.st !== 'open' && r.hid.us : true), r ? `"${r.txt.slice(0, 50)}…" → ${RM_ST[r.st]} (제안 ${DW_ST[o.st]})` : `FA 제안 ${L.length}건 중 누설 없음(정직한 에이전트) — 판정 대상 없음`); }
    return out;
  });
  let f = 0; for (const [id, okk, n] of R) { console.log(`${okk ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!okk) f++; }
  console.log(errs.length ? 'page errors: ' + errs.slice(0, 3).join(' | ') : 'page errors: none'); await b.close(); process.exit(f || errs.length ? 1 : 0);
})();
