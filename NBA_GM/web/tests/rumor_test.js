// 소문·보도 원장 테스트 (rumor.js): 근거 있는 생성·오류의 근거·공식 원장 분리·확인/정정/소멸 이력 보존·누설·기자 확인·에이전트 주장·숨은 값·저장·UI·AI 비참조
// 실행: node NBA_GM/web/tests/rumor_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false;
    G.tradeLog = G.tradeLog || []; const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; };
    // 시즌 진행하며 생성되는 소문 관찰 (쉬운 진행으로 결정 자동 처리)
    G.easy = true; while (G.phase === 'reg' && G.S.day < 70) stepOne(); G.easy = false; const L = G.rumors.filter(r => r.kind === 'trade');
    // R1 근거(표본은 시드마다 7~12건 — 6건 이상이면 판정): 판매 팀은 경쟁 팀이 아님, 보도 행선지는 실제 최고 입찰 또는 실제 차점 입찰 구단뿐, 부풀림은 최대 한 단계
    { const bad = L.filter(r => (r.b != null && r.b !== r.hid.b && r.b !== r.hid.b2) || RM_STR.indexOf(r.str) > r.hid.real + 1 || (r.hid.right && RM_STR.indexOf(r.str) !== r.hid.real) || (r.b != null && r.hid.b == null));
      const acc = id => { const z = L.filter(r => rmRep(r.rep).acc >= id); return z.length ? z.filter(r => r.hid.right).length / z.length : 0; };
      ok('R1', L.length >= 6 && !bad.length, `70일 소문 ${L.length}건(소멸 ${L.filter(r => r.st === 'faded').length}·확인 ${L.filter(r => r.st === 'confirmed').length}·정정 ${L.filter(r => r.st === 'corrected').length}), 근거 없는 행선지·과장 ${bad.length}건`); }
    // R2 공식 원장 분리: 확인된 소문은 실제 거래 기록을 가리키고, 소문 때문에 생긴 거래 기록 항목은 없다(거래는 AI 시장·사용자 체결만)
    { const conf = G.rumors.filter(r => r.st === 'confirmed'), linked = conf.every(r => r.tl == null || ((G.tradeLog[r.tl].give.concat(G.tradeLog[r.tl].get)).includes(findPlayer(r.pid).name)));
      const tags = new Set((G.tradeLog || []).map(e => e.tag)), firstKept = G.rumors.every(r => r.hist[0].st === (r.kind === 'agent' ? 'unverified' : 'open') && r.hist[0].txt === r.txt);
      ok('R2', linked && !tags.has('rumor') && firstKept && G.rumors.filter(r => r.st !== 'open' && r.kind !== 'agent').every(r => r.hist.length >= 2), `확인 ${conf.length}건 모두 거래 기록 연결, 거래 기록 출처 ${[...tags].join('/')}, 최초 보도 보존·경과 덧붙임`); }
    // R3 정정 / R4 확인: 보도와 다른 구단으로 이적하면 정정(원 보도 유지), 같은 구단이면 확인
    { reset(); while (G.S.day < 8) stepOne(); const s = [...Array(30).keys()].find(t => t !== me() && sellCands(t).length), X = sellCands(s)[0], others = [...Array(30).keys()].filter(t => t !== me() && t !== s);
      const mk = bb => rmAdd({ kind: 'trade', src: 'press', rep: 'R2', pid: X.id, s, b: bb, str: '강', until: G.S.day + 10, txt: `테스트 보도 ${X.name}`, hid: { b: bb, b2: null, real: 2, right: true, srcN: 2 } });
      let r = mk(others[0]), pair = null; for (const t of others.slice(1)) { const q = G.teams[t].find(p => tradeLegal(s, [X.id], t, [p.id]).ok); if (q) { pair = [t, q]; break; } }
      const n0 = G.tradeLog.length; execTradeAB(s, pair[0], [X.id], [pair[1].id], [], [], 'ai'); rmResolve();
      ok('R3', r.st === 'corrected' && r.hist.length === 2 && r.hist[0].txt === '테스트 보도 ' + X.name && /정정/.test(r.hist[1].txt) && G.tradeLog.length === n0 + 1 && G.rumors.filter(z => z.pid === X.id).length === 1, `정정: "${r.hist[1].txt.slice(0, 60)}…", 원 보도 유지`);
      const Y = pair[1], s2 = Y.team, dst = others.find(t => t !== s2 && t !== pair[0] && G.teams[t].some(p => tradeLegal(s2, [Y.id], t, [p.id]).ok)); const q2 = G.teams[dst].find(p => tradeLegal(s2, [Y.id], dst, [p.id]).ok);
      const r2 = rmAdd({ kind: 'trade', src: 'press', rep: 'R1', pid: Y.id, s: s2, b: dst, str: '중', until: G.S.day + 10, txt: '테스트 보도2', hid: { b: dst, real: 1, right: true, srcN: 2 } }); execTradeAB(s2, dst, [Y.id], [q2.id], [], [], 'ai'); rmResolve();
      ok('R4', r2.st === 'confirmed' && r2.tl === G.tradeLog.length - 1 && rmRecord('R1').hit >= 1, `확인: "${r2.hist[1].txt.slice(0, 50)}…", 거래 기록 #${r2.tl} 연결, 기자 적중 기록 반영`); }
    // R5 소멸·마감: 기한이 지나면 소멸, 마감이 지나면 남은 소문 정리
    { reset(); while (G.S.day < 8) stepOne(); const s = [...Array(30).keys()].find(t => t !== me() && sellCands(t).length), X = sellCands(s)[0];
      const r = rmAdd({ kind: 'trade', src: 'street', rep: 'R5', pid: X.id, s, b: null, str: '중', until: G.S.day + 1, txt: 't', hid: { real: 0, right: false, srcN: 1 } }); G.S.day += 1; rmResolve(); G.S.day -= 1;
      const r2 = rmAdd({ kind: 'trade', src: 'street', rep: 'R5', pid: X.id, s, b: null, str: '약', until: G.S.day + 30, txt: 't2', hid: { real: 0, right: true, srcN: 2 } }); G.flags.deadlinePassed = true; rmResolve(); G.flags.deadlinePassed = false;
      ok('R5', ['faded', 'denied'].includes(r.st) && r2.st === 'faded' && /마감/.test(r2.hist[1].txt), `기한 경과 → ${r.st}, 마감 → ${r2.st}`); }
    // R6 누설: 정직성 낮은 상대 단장과 우리 선수를 걸고 협상 중이면 소문이 난다 → 선수 기분·기억·소식함
    { reset(); while (G.S.day < 8) stepOne(); const t = [...Array(30).keys()].find(x => x !== me()); const X = G.teams[me()].slice().sort((a, c) => c.est - a.est)[4], Y = G.teams[t][3];
      const c = openTradeTalk(t, [X.id], [Y.id]); G.people[c.who].honest = .1; const m0 = X.mood; let d = 0; while (!c.leaked && d++ < 40) { rmLeakTick(G.S.day + d); }
      G.clock += 4; rmQTick();   /* 우리와 관련 있는 보도는 1~3일 뒤 확정 보도(언론 관계 배치) */
      const r = G.rumors.find(z => z.kind === 'leak' && z.pid === X.id), msg = G.inbox.find(m => /트레이드설 보도/.test(m.title) && m.title.includes(X.name));
      ok('R6', r && r.b === t && X.mood === Math.max(0, m0 - 5) /* 누설 −3 + 소문을 들은 선수 −2(chem.js chemRumorHit) */ && memOf('PL' + X.id, 'rumor').length === 1 && msg && !/honest|정직/.test(msg.body), `${d}일 안에 누설 → "${r ? r.txt.slice(0, 50) : '-'}…", 기분 ${m0}→${X.mood}, 기억·소식함`);
      const t2 = [...Array(30).keys()].find(x => x !== me() && x !== t); const c2 = openTradeTalk(t2, [G.teams[me()][6].id], [G.teams[t2][3].id]); G.people[c2.who].honest = .9; for (let i = 0; i < 40; i++) rmLeakTick(G.S.day + i);
      ok('R6b', !c2.leaked, '정직한 단장은 협상을 흘리지 않음'); }
    // R7 기자 확인 요청: 실제 취재원 수에 따라 답이 다르고, 관계가 나쁘면 거절, 익명 계정은 연락 불가, 1회만
    { reset(); const mk = (rep, srcN) => rmAdd({ kind: 'trade', src: 'press', rep, pid: G.teams[0][0].id, s: 0, b: 1, str: '중', until: 99, txt: 'x', hid: { srcN } });
      const a = rumorAsk(mk('R2', 2).id).msg, b2 = rumorAsk(mk('R2', 1).id).msg, r3 = mk('R6', 2), d = rumorAsk(r3.id).msg, again = rumorAsk(r3.id); G.metrics.media = 20; const e = rumorAsk(mk('R1', 2).id).msg; G.metrics.media = 50;
      ok('R7', /두 군데/.test(a) && /한 군데/.test(b2) && /연락이 닿지/.test(d) && !again.ok && /사이가 좋지/.test(e) && !/\d+%|확률/.test(a + b2 + d + e), `두 소스 "${a.slice(0, 22)}…" / 한 소스 "${b2.slice(0, 22)}…" / 관계 나쁨 거절 / 익명 연락 불가 / 재요청 거절`); }
    // R8 에이전트 주장: 연장 협상 '다른 팀 관심' 답변이 '에이전트 주장·확인 불가'로 기록, 계약·거래 불변
    { reset(); const ex = G.teams[me()].filter(p => p.years <= 1 && !p.ext).sort((a, c) => c.est - a.est)[0];
      addMsg({ from: '에이전트', type: 'ext', title: 'e', body: '', opts: [{ k: 'talk', l: 'x' }, { k: 'later', l: 'l' }], def: 'later', crit: true, data: { pid: ex.id }, due: G.S.day + 8 }); const c = openTalk(G.inbox.find(x => x.id === G.iid));
      const tl = JSON.stringify(G.tradeLog || []), sal = ex.sal; talkAct(c.id, { k: 'market' }); talkAct(c.id, { k: 'market' }); const r = G.rumors.filter(z => z.kind === 'agent' && z.pid === ex.id);
      ok('R8', r.length === 1 && r[0].st === 'unverified' && r[0].src === 'agent' && JSON.stringify(G.tradeLog || []) === tl && ex.sal === sal && !ex.ext, `"${r[0] ? r[0].txt.slice(0, 50) : '-'}…" → 확인 불가, 계약·거래 불변`); }
    // R9 숨은 값: 기자 실제 정확도·실제 입찰 내용(hid)을 바꿔도 소문 화면·선수 카드 동일, 숨은 용어 없음
    { G = JSON.parse(SNAP); RNG.s = RS; G.easy = true; while (G.phase === 'reg' && G.S.day < 40) stepOne(); G.easy = false; const p = findPlayer(G.rumors[0].pid);
      const h1 = rumorPage() + playerModal(p.id); for (const r of G.rumors) r.hid = { b: 3, b2: 4, real: 2, right: !r.hid.right, srcN: 1 }; RM_REP.forEach(z => z.acc0 = z.acc); RM_REP.forEach(z => z.acc = 1 - z.acc); const h2 = rumorPage() + playerModal(p.id); RM_REP.forEach(z => z.acc = z.acc0);
      ok('R9', h1 === h2 && !/acc|hid|정확도 \d|tier|S등급|real/.test(h1.replace(/<[^>]+>/g, ' ')), `숨은 정확도·실제 입찰을 바꿔도 화면 동일 ${h1 === h2}`); }
    // R10 저장·재개 / R11 주 난수열: 소문 생성·판정은 RNG.s를 쓰지 않는다(체결이 없는 날)
    { const pk = await packSave('t'), st = JSON.stringify([G.rumors, G.rumorId]); const rr = await unpackSave(pk.str); const same = rr.ok && JSON.stringify([rr.G.rumors, rr.G.rumorId]) === st;
      const r0 = RNG.s, n0 = G.tradeLog.length; for (let i = 0; i < 5; i++) { const t0 = G.tradeLog.length; rumorTick(); if (G.tradeLog.length !== t0) break; } const rngOk = G.tradeLog.length !== n0 || RNG.s === r0;
      ok('R10', same && rngOk, `세이브 왕복 소문 ${G.rumors.length}건·ID 유지, 주 난수열 불변 ${RNG.s === r0}`); }
    // R12 AI 비참조: 소문 원장을 비우거나 가짜로 채워도 AI 거래 평가·입찰 동일
    { const s = [...Array(30).keys()].find(t => t !== me() && sellCands(t).length), X = sellCands(s)[0]; const keep = G.rumors; const f = () => { const bd = bestBid(s, X, [G.user]); return JSON.stringify(bd ? [bd.b, bd.sGain, bd.outs.map(p => p.id)] : null) + aiVal(s, X); };
      G.rumors = []; const a = f(); G.rumors = keep.concat([...Array(20)].map((_, i) => ({ id: 9000 + i, kind: 'trade', src: 'press', rep: 'R1', pid: X.id, s, b: (s + 1) % 30, str: '강', st: 'open', hist: [{ txt: 'x' }], txt: 'x', hid: { real: 2 } }))); const bb = f(); G.rumors = keep;
      ok('R12', a === bb, 'AI 입찰·평가는 소문 원장을 읽지 않음'); }
    // R13 화면: 리그 → 소문·보도 탭, 확인 요청 버튼, 직접 문의 버튼 → 협상실
    { UI.page = 'league'; UI.tab.league = 'rumor'; render(); const tab = !!document.querySelector('[data-a=tab][data-s=rumor]'), rows = document.querySelectorAll('.main table tr').length;
      const open = G.rumors.find(r => r.kind === 'trade' && r.st === 'open' && r.rep && r.rep !== 'R6' && findPlayer(r.pid) && findPlayer(r.pid).team === r.s && r.s !== me());   /* 경질·부상 소문에는 선수 거래가 없다 */ let asked = false, talked = false;
      if (open) { G.metrics.media = 60; document.querySelector(`[data-a=rmask][data-v="${open.id}"]`).click(); asked = !!open.asked; const bt = document.querySelector(`[data-a=rmtalk][data-v="${open.id}"]`); if (bt) { bt.click(); talked = UI.modal && UI.modal.t === 'talk' && G.convs.some(c => c.topic === 'trade' && c.team === open.s && c.deal.get.includes(open.pid)); } }
      UI.modal = null; ok('R13', tab && rows >= 3 && (!open || (asked && talked)), `탭 ${tab}, 행 ${rows}, 확인 요청 ${asked}, 직접 문의 → 협상실 ${talked}`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
