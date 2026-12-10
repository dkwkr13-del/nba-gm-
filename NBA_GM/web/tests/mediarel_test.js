// 언론 관계와 정보 속도 테스트 (rumor.js 확장): 관계 말·귀띔·보도 대기열·보류 요청·비공개 면담·식음·확인 요청·저장·비노출
// 실행: node NBA_GM/web/tests/mediarel_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(5151, 'real'); startGame(4, 5151); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false;
    while (G.S.day < 10) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; };
    const u = me(), mine = () => G.teams[u].slice().sort((a, c) => c.est - a.est)[5];
    const leakSpec = (X, rep, t) => ({ kind: 'leak', src: 'press', rep, pid: X.id, s: u, b: t, str: '중', until: G.S.day + 10, conv: 1, txt: `${rmRep(rep).name}: 테스트 협상 보도.`, hid: { b: t, real: 1, right: true, srcN: 2, leakBy: 0 } });
    const other = () => [...Array(30).keys()].find(t => t !== u);
    // M0 관계 말: 익명 계정은 해당 없음, 구단 미디어 평판·티어에 따라 달라지고 수치는 말로만
    { reset(); G.metrics.media = 50; const a = rmRelLabel(rmRel('R2')), s = rmRelLabel(rmRel('R1')), d = rmRelLabel(rmRel('R6')); G.metrics.media = 80; const hi = rmRelLabel(rmRel('R2')); G.metrics.media = 20; const lo = rmRelLabel(rmRel('R2'));
      ok('M0', a === '보통' && s === '보통' && d === '해당 없음' && hi === '우호적' && lo === '냉담', `기본 ${a}(S ${s}) · 익명 ${d} · 평판 높음 ${hi} · 낮음 ${lo}`); }
    // M1 우호적 기자: 보도 전에 귀정을 받고, 1~3일 뒤 보도가 확정된다(선수 기분 영향도 그때)
    { reset(); G.metrics.media = 80; const X = mine(), t = other(), m0 = X.mood, n0 = G.rumors.length, i0 = G.inbox.length; rmEmit('leak', leakSpec(X, 'R2', t), true);
      const q = G.rmQ[0], tip = G.inbox.find(m => /귀띔/.test(m.title) && m.title.includes(X.name));
      const early = G.rumors.length === n0 && X.mood === m0 && q && q.pub - G.clock >= 1 && q.pub - G.clock <= 3 && tip && /틀릴 수/.test(tip.body) && !/\d+(\.\d+)?\s*점/.test(tip.body);
      G.clock = q.pub; rmQTick(); const r = G.rumors[G.rumors.length - 1], msg = G.inbox.find(m => /트레이드설 보도/.test(m.title));
      ok('M1', early && r && r.pid === X.id && r.hid.tipped === true && X.mood < m0 && msg && /귀띔/.test(msg.body) && !G.rmQ.length, `귀띔 "${tip ? tip.title : '-'}" → ${q.pub - (q.c0)}일 뒤 보도, 기분 ${m0}→${X.mood}`); }
    // M2 냉담한 기자: 귀띔 없음, 보도는 같은 시각에 나간다(사용자만 늦게 안다)
    { reset(); G.metrics.media = 20; const X = mine(), t = other(), i0 = G.inbox.length; rmEmit('leak', leakSpec(X, 'R2', t), true);
      const noTip = !G.inbox.some(m => /귀띔/.test(m.title)), q = G.rmQ[0]; G.clock = q.pub; rmQTick(); const r = G.rumors[G.rumors.length - 1];
      ok('M2', noTip && r && r.pid === X.id && !r.hid.tipped, `냉담 → 귀띔 없음, 보도 당일에 소식함 ${G.inbox.length - i0}건`); }
    // M3 우리와 무관한 소문은 종전처럼 즉시, 귀띔 없음
    { reset(); G.metrics.media = 90; const Xs = Object.values(G.teams).flat().filter(p => p.team !== u).sort((a, c) => a.est - c.est)[0], n0 = G.rumors.length;
      rmEmit('trade', { kind: 'trade', src: 'press', rep: 'R2', pid: Xs.id, s: Xs.team, b: (Xs.team + 1) % 30, str: '약', until: G.S.day + 9, txt: 'x', hid: { real: 1, right: true, srcN: 2 } }, false);
      ok('M3', G.rumors.length === n0 + 1 && !(G.rmQ || []).length && !G.inbox.some(m => /귀띔/.test(m.title)), '무관한 소문 즉시 보도·대기열 비어 있음'); }
    // M4 보도 보류 요청: 1회, 받아줄 수도 거절할 수도, 받아주면 관계가 줄고 보도는 3일 미뤄진다
    { reset(); G.metrics.media = 62; const t = other(), roster = G.teams[u].slice(3, 17); let g = 0, d = 0, srel = null;
      for (const X of roster) { rmEmit('leak', leakSpec(X, 'R2', t), true); const q = G.rmQ[G.rmQ.length - 1], p0 = q.pub, rel0 = rmRel('R2'), r = rumorHold(q.id), again = rumorHold(q.id);
        if (r.ok) { g++; if (q.pub !== p0 + 3 || q.held !== 1 || !(rmRel('R2') < rel0) || again.ok) srel = 'bad'; } else { d++; if (q.pub !== p0 || q.held !== 2 || again.ok) srel = 'bad'; } G.mrel = {}; }
      const tr = rumorHold(-5), q2 = { id: 77, k: 'trade', o: {}, tip: true, held: 0, pub: 99 }; G.rmQ.push(q2); const r2 = rumorHold(77);
      ok('M4', g >= 1 && d >= 1 && srel !== 'bad' && !tr.ok && !r2.ok, `${roster.length}건 중 받아줌 ${g} · 거절 ${d}, 없는 보도·거래 보도 거절`); }
    // M5 비공개 면담: 30일 1회·관계 '보통→우호적'·가감치 상한·식음
    { reset(); G.metrics.media = 55; const l0 = rmRelLabel(rmRel('R3')), a = rumorBrief('R3'), b2 = rumorBrief('R3'), l1 = rmRelLabel(rmRel('R3')); G.clock += 30; const c2 = rumorBrief('R3'), l2 = rmRelLabel(rmRel('R3'));
      const off1 = G.mrel.R3; G.clock = 7 * 20; rmQTick(); const off2 = G.mrel.R3 || 0; const an = rumorBrief('R6');
      ok('M5', l0 === '보통' && a.ok && !b2.ok && /일 뒤/.test(b2.msg) && c2.ok && l2 === '우호적' && off1 === 10 && off2 < off1 && !an.ok, `${l0}→${l1}→${l2}, 같은 달 재면담 거절, 1주 후 ${off1}→${off2.toFixed(1)}(식음), 익명 거절`); }
    // M6 확인 요청: 우호적이면 더 구체적(실제 두 번째 입찰이 있을 때만), 냉담하면 거절, 요청이 관계를 깎지 않는다
    { reset(); const mk = (b2) => rmAdd({ kind: 'trade', src: 'press', rep: 'R2', pid: G.teams[0][0].id, s: 0, b: 1, str: '중', until: 99, txt: 'x', hid: { srcN: 2, b2 } });
      G.metrics.media = 80; const w = rumorAsk(mk(5).id).msg, w0 = rumorAsk(mk(null).id).msg; G.metrics.media = 50; const m = rumorAsk(mk(5).id).msg; G.metrics.media = 20; const c = rumorAsk(mk(5).id).msg; G.metrics.media = 80; const o0 = (G.mrel || {}).R2 || 0;
      ok('M6', /다른 구단 한 곳/.test(w) && !/다른 구단 한 곳/.test(w0) && !/다른 구단 한 곳/.test(m) && /사이가 좋지 않/.test(c) && o0 >= 1, `우호 "${w.slice(-30)}" / 입찰 없음·보통·냉담은 추가 정보 없음`); }
    // M7 보도 시점 재확인: 그 사이 선수가 떠났거나 마감이 지나면 조용히 폐기(없는 보도를 만들지 않는다)
    { reset(); G.metrics.media = 50; const X = mine(), Z = Object.values(G.teams).flat().filter(p => p.team !== u && rmStar(p))[0] || Object.values(G.teams).flat().filter(p => p.team !== u)[0], t = other(), n0 = G.rumors.length;
      rmEmit('leak', leakSpec(X, 'R2', t), true); const old = X.team; X.team = (u + 1) % 30; G.clock += 5; rmQTick(); X.team = old;
      rmEmit('trade', { kind: 'trade', src: 'press', rep: 'R2', pid: Z.id, s: Z.team, b: null, str: '약', until: G.S.day + 9, txt: 'x', hid: { real: 0, right: true, srcN: 1 } }, true); G.flags.deadlinePassed = true; G.clock += 5; rmQTick(); G.flags.deadlinePassed = false;
      ok('M7', G.rumors.length === n0 && !G.rmQ.length, `이적·마감 뒤에는 보도 없이 폐기, 대기열 비움`); }
    // M8 난수열·거래·계약 불변, 저장 왕복(대기열·관계·면담 기록)
    { reset(); G.metrics.media = 80; const X = mine(), t = other(), tl = (G.tradeLog || []).length, r0 = RNG.s; rmEmit('leak', leakSpec(X, 'R2', t), true); const q = G.rmQ[0]; rumorHold(q.id); rumorBrief('R4');
      const pk = await packSave('t'), up = await unpackSave(pk.str), g2 = up.G; if (!g2 || !g2.rmQ) { ok('M8', false, 'unpack ' + up.ok + ' ' + (up.msg || '') + ' ' + Object.keys(up).join() + ' q=' + (g2 && g2.rmQ)); } else
      ok('M8', RNG.s === r0 && (G.tradeLog || []).length === tl && g2.rmQ.length === 1 && g2.rmQ[0].id === q.id && g2.rmQ[0].held === q.held && g2.mbrief.R4 === G.mbrief.R4 && JSON.stringify(g2.mrel) === JSON.stringify(G.mrel), `주 난수열 불변 ${RNG.s === r0}, 대기열 ${g2.rmQ.length}건·보류 ${g2.rmQ[0].held}·관계 가감 저장`); }
    // M9 화면: 기자 표에 '관계' 말만(수치 없음), 면담 버튼, 보도 예정 카드·보류 버튼 동작
    { reset(); G.metrics.media = 80; const X = mine(), t = other(); rmEmit('leak', leakSpec(X, 'R2', t), true); UI.page = 'league'; UI.tab.league = 'rumor'; render();
      const txt = document.querySelector('.main').innerText, has = /관계/.test(txt) && /우호적|보통|냉담/.test(txt) && /보도 예정/.test(txt), btn = document.querySelector('[data-a=rmbrief][data-v=R2]'), hold = document.querySelector('[data-a=rmhold]');
      let clicked = false; if (btn) { btn.click(); clicked = !!(G.mbrief || {}).R2; } render(); const hold2 = document.querySelector('[data-a=rmhold]'); let held = false; if (hold2) { hold2.click(); held = G.rmQ[0].held > 0; }
      const t2 = document.querySelector('.main').innerText; UI.modal = null;
      ok('M9', has && !!btn && clicked && !!hold && held && !/적중|accuracy|acc\b/.test(t2.replace(/적중\/판정|적중 기록/g, '')) && !/관계 *\d/.test(t2), `표시 ${has}, 면담 ${clicked}, 보류 ${held}, 수치 비노출`); }
    // M10 실제 진행: 30일 시즌 진행 동안 대기열이 쌓이지 않고 모든 항목이 보도 또는 폐기, 같은 선수 중복 보도 없음
    { reset(); G.easy = true; let mx = 0; for (let i = 0; i < 60 && G.phase === 'reg'; i++) { stepOne(); mx = Math.max(mx, (G.rmQ || []).length); } G.easy = false;
      const open = {}; let dup = 0; for (const r of G.rumors) if (r.st === 'open' && r.kind === 'trade') { open[r.pid] = (open[r.pid] || 0) + 1; if (open[r.pid] > 1) dup++; }
      ok('M10', mx <= 6 && dup === 0 && (G.rmQ || []).every(q => q.pub > G.clock), `60일 진행, 대기열 최대 ${mx}건, 진행 중 중복 보도 ${dup}건, 소문 ${G.rumors.length}건`); }
    // N0~N5 공개 발언·기자회견 연동
    const brk = () => { reset(); G.metrics.media = 50; const X = G.teams[u].slice().sort((a, c) => c.est - a.est)[2]; pubSayAdd({ kind: 'keep', pid: X.id, txt: `${X.name} 트레이드 없다` });
      let tt = null; for (const t of [...Array(30).keys()].filter(t => t !== u)) { const q = G.teams[t].find(q => tradeLegal(u, [X.id], t, [q.id]).ok); if (q) { tt = [t, q]; break; } } if (!tt) return null;
      stepOne(); execTradeAB(u, tt[0], [X.id], [tt[1].id], [], [], 'user'); rumorTick(); const im = G.inbox.find(m => m.type === 'interview' && m.data.kind === 'contra'); const s = G.pubSay[G.pubSay.length - 1];
      return im && s && s.rep ? { im, s, rep: s.rep, X } : null; };
    // N0 발언 번복 → 질문한 기자와의 관계가 나빠지고 이력에 남는다(다른 기자는 그대로)
    { const w = brk(); if (!w) ok('N0', false, '시나리오 실패'); else { const oth = ['R1', 'R2', 'R3', 'R4'].find(x => x !== w.rep), off = (G.mrel || {})[w.rep] || 0, lg = (G.mrelLog || []).slice(-1)[0];
      ok('N0', off === -3 && !((G.mrel || {})[oth]) && lg && !lg.up && lg.rep === w.rep && /번복/.test(lg.why), `${w.rep} 가감 ${off}, 이력 "${lg && lg.why}"`); } }
    // N1 기자회견 불응 → 추가 악화, 응하되 사과 → 완화, 상대 탓 → 악화(답변마다 다름 — 고정 보상 아님)
    { const res = {}; for (const k of ['no', 'do']) { const w = brk(); if (!w) continue; if (k === 'no') { resolve(w.im.id, 'no'); res.no = (G.mrel || {})[w.rep]; } else { const qs = interviewQs('contra', w.im); const base = (G.mrel || {})[w.rep]; const A = qs[0][1]; const ap = A.find(a => a[0] === '사과'), bl = A.find(a => a[0] === '상대 탓'); applyInterview([ap[2]]); res.ap = (G.mrel[w.rep] || 0) - base; applyInterview([bl[2]]); res.bl = (G.mrel[w.rep] || 0) - base - res.ap; } }
      ok('N1', res.no === -7 && res.ap === 2 && res.bl === -2, `불응 → ${res.no}(−3−4), 사과 +${res.ap}, 상대 탓 ${res.bl}`); }
    // N2 번복 뒤 관계가 냉담해지면 확인 요청 거절에 이유가 붙는다
    { const w = brk(); G.metrics.media = 40; resolve(w.im.id, 'no'); const r = rmAdd({ kind: 'trade', src: 'press', rep: w.rep, pid: G.teams[0][0].id, s: 0, b: 1, str: '중', until: 99, txt: 'x', hid: { srcN: 2 } }), a = rumorAsk(r.id).msg;
      ok('N2', rmRelLabel(rmRel(w.rep)) === '냉담' && /지난번 일\(.*(번복|불응)/.test(a), `"${a.slice(0, 50)}…"`); }
    // N3 약속을 끝까지 지키면 모든 기자 평판이 조금 오른다
    { reset(); const X = G.teams[u][3]; pubSayAdd({ kind: 'keep', pid: X.id, txt: 't' }); G.flags.deadlinePassed = true; pubSayCheck(); const lg = G.mrelLog.slice(-1)[0], all = ['R1', 'R2', 'R3', 'R4', 'R5'].every(x => G.mrel[x] === 1); G.flags.deadlinePassed = false;
      ok('N3', all && !G.mrel.R6 && lg && lg.up && lg.rep === null && /지킴/.test(lg.why), `지킴 → 기자 5명 +1, 익명 제외, 이력 1줄`); }
    // N4 화면: 관계 변화 이력 카드(말·방향만, 수치 없음), 저장 왕복, 난수열 불변
    { const w = brk(); resolve(w.im.id, 'no'); UI.page = 'league'; UI.tab.league = 'rumor'; render(); const txt = document.querySelector('.main').innerText, r0 = RNG.s; rumorBrief('R2'); const pk = await packSave('t'), up = await unpackSave(pk.str);
      ok('N4', /관계 변화 이력/.test(txt) && /나빠짐/.test(txt) && /기자회견 불응/.test(txt) && !/[−-]\d/.test(txt.split('관계 변화 이력')[1] || '') && JSON.stringify(up.G.mrelLog) === JSON.stringify(G.mrelLog) && RNG.s === r0, '이력 카드·저장 왕복·난수열 불변'); }
    // N5 이력 상한 30, 면담·보류도 이력에 남는다
    { reset(); for (let i = 0; i < 40; i++) rmRelAdd('R3', i % 2 ? 1 : -1, 'x' + i); rumorBrief('R2'); ok('N5', G.mrelLog.length === 30 && G.mrelLog.some(z => z.why === '비공개 면담'), `이력 ${G.mrelLog.length}건 상한`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
