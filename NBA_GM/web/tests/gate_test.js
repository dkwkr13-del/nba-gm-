// G.5 동적 대화·정보 비대칭 필수 회귀 게이트 (통합개발프롬프트 G.5, N01~N20)
// 각 테스트: ID·제목·초기 상태·인물별 지식·시드·입력/행동·기대 결과·실제 결과·상태(PASS/FAIL/PARTIAL/NOT RUN)·세이브 해시(gid 제외 G 직렬화 SHA-256 앞 16자리, 같은 시드면 같은 값)
// 결과: tests/gate_results.json (실행할 때마다 덮어씀), 표준 출력 요약.
// 실행: node NBA_GM/web/tests/gate_test.js   (먼저 python3 NBA_GM/web/build.py)
// PARTIAL = 검증한 부분은 통과했지만 요구 범위 일부가 미구현. 통과 수에 넣지 않는다.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { spawnSync } = require('child_process');
const HTML = path.resolve(__dirname, '../nba_gm.html');

// 같은 페이지 안에서 쓰는 기록 도구 (page.evaluate 안으로 문자열로 주입)
const KIT = `
  window.__out = []; window.__seed = 0;
  window.__h = () => sha256Hex(JSON.stringify(Object.assign({}, G, { gid: undefined }))).slice(0, 16);   /* gid(세이브 식별자, 새 게임마다 고유)만 빼면 같은 시드에서 같은 해시 */
  window.__rec = (id, title, o) => { window.__out.push({ id, title, seed: window.__seed, init: o.init, know: o.know, input: o.input, expect: o.expect, actual: o.actual,
    status: o.status || (o.pass ? 'PASS' : 'FAIL'), hash: window.__h() }); };
  window.__try = (id, title, base, fn) => { try { fn(); } catch (e) { window.__rec(id, title, Object.assign({}, base, { actual: '예외: ' + e.message + ' @ ' + String(e.stack || '').split('\\n')[1], pass: false })); } };
`;

async function block(b, fn, arg) {
  const pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + HTML); await pg.evaluate(KIT); let out = [];
  try { out = await pg.evaluate(fn, arg); } catch (e) { out = [{ id: 'BLOCK', title: '블록 실행 오류', status: 'FAIL', actual: e.message }]; }
  await pg.close(); return { out, errs };
}

// ── 블록 A: 정규시즌 대화 (seed 4242, 4번 팀) — N01~N08, N13, N14, N15, N17, N18, N20 ──
const A = async () => {
  const SEED = 4242; window.__seed = SEED; const rec = window.__rec, tr = window.__try;
  previewLeague(SEED, 'real'); startGame(4, SEED); UI.started = true; G.easy = false;
  let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 4; i++) stepOne();
  const SNAP = JSON.stringify(G), RS = RNG.s; const reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; };
  const INIT = `seed ${SEED}·${teamName(4)}·${seasonLabel ? seasonLabel(G.year) : G.year} 정규시즌 ${G.S.day}일차`;
  const U = () => G.teams[me()], others = () => [...Array(30).keys()].filter(t => t !== me());
  const last = c => c.turns[c.turns.length - 1].txt, them = c => (c.turns.filter(t => t.who === 'them').slice(-1)[0] || { txt: '' }).txt;
  const own = () => JSON.stringify(Object.keys(G.teams).map(t => G.teams[t].map(p => p.id).sort()));
  const mkMeet = p => { addMsg({ from: p.name, type: 'meeting', title: 't', body: '', opts: [{ k: 'talk', l: 'x' }, { k: 'coach', l: 'c' }], def: 'coach', data: { pid: p.id }, due: G.S.day + 5 }); return G.inbox.find(x => x.id === G.iid); };
  const mkExt = p => { addMsg({ from: '에이전트', type: 'ext', title: 'e', body: '', opts: [{ k: 'talk', l: 'x' }, { k: 'later', l: 'l' }], def: 'later', crit: true, data: { pid: p.id }, due: G.S.day + 8 }); return G.inbox.find(x => x.id === G.iid); };
  function pair(t, lowball) { const tg = G.teams[t].filter(p => !isCore(t, p) && p.est >= 70 && p.sal > 3).sort((a, b) => b.est - a.est);
    for (const p of tg) { const mine = U().filter(q => Math.abs(q.sal - p.sal) < p.sal * .3 + 1).sort((a, b) => lowball ? a.est - b.est : b.est - a.est);
      for (const q of mine) if (tradeLegal(me(), [q.id], t, [p.id]).ok) return [q.id, p.id]; } return null; }
  const counterTalk = (skip = []) => { for (const t of others().filter(t => !skip.includes(t))) { const pp = pair(t, true); if (!pp) continue; const c = openTradeTalk(t, [pp[0]], [pp[1]]); talkAct(c.id, { k: 'offer' });
      if (c.st === 'open' && c.last) return { c, t, pp }; if (c.st !== 'closed') talkAct(c.id, { k: 'end' }); } return null; };
  const extCand = () => U().filter(p => p.years <= 1 && !p.ext && p.est >= 60).sort((a, b) => b.est - a.est)[0];

  // N01 성격 차이
  tr('N01', '성격 차이', {}, () => { reset(); const bench = U().filter(p => p.mpg > 0 && p.mpg < 20).slice(0, 6);
    const rows = bench.map(p => { const c = openTalk(mkMeet(p)); const first = c.turns[0].txt; talkAct(c.id, { k: 'explain' }); const second = c.turns[2] ? c.turns[2].txt : '';
      const c2 = openTalk(mkMeet(p)); const r = c2.st === 'open' ? talkAct(c2.id, { k: 'promise', mpg: p.mpg + 6, games: 15 }) : null; const beh = c2.st + (c2.last ? ':역제안' : '');
      [c, c2].forEach(x => { if (x.st !== 'closed') closeConv(x, 'ended', 'gate'); }); return { tone: G.people['PL' + p.id].tone, first: first.slice(0, 18), second: second.slice(-24), beh }; });
    const gms = others().slice(0, 12).map(t => { const c = openTradeTalk(t, [], []); const x = c.turns[0].txt; talkAct(c.id, { k: 'want' }); const y = them(c); talkAct(c.id, { k: 'end' }); return [x.split('.')[0], y.slice(-30)]; });
    const nF = new Set(rows.map(r => r.first)).size, nS = new Set(rows.map(r => r.second)).size, nB = new Set(rows.map(r => r.beh)).size, nG1 = new Set(gms.map(x => x[0])).size, nG2 = new Set(gms.map(x => x[1])).size;
    rec('N01', '성격 차이', { init: INIT, know: '선수 성격(ego·인내·충성·안정·승리욕)·말투는 숨김, 단장 성향(인내·정직·말투) 숨김. 사용자는 대화 내용만 본다.',
      input: `벤치 ${rows.length}명과 면담: '설명' 1회 / 같은 형식 제안(현재 분+6분·15경기) 1회. 단장 12명에게 '우리 쪽 무엇에 관심이 있나?'`,
      expect: '첫마디·설명 후 반응·같은 제안에 대한 행동(합의/역제안/거절)이 성격에 따라 2종 이상, 단장 첫마디 3종 이상·관심 답 2종 이상',
      actual: `면담 첫마디 ${nF}종·설명 후 반응 ${nS}종·같은 제안 행동 ${nB}종(${[...new Set(rows.map(r => r.beh))].join('/')}), 단장 첫마디 ${nG1}종·관심 답 ${nG2}종`,
      pass: nF >= 2 && nS >= 2 && nB >= 2 && nG1 >= 3 && nG2 >= 2 }); });

  // N02 상황 및 기억
  tr('N02', '상황 및 기억', {}, () => { reset(); let t2 = null, cheap = null, tgt = null;
    /* 테스트 전용: 숨은 평가(aiTradeEval.gain)로 '무리한 제안'(gain < -10)이 되는 합법 조합을 찾는다 */
    for (const t of others().filter(t => !memOf('GM' + t).length)) { for (const x of G.teams[t].slice().sort((a, b) => b.est - a.est).slice(0, 6)) { for (const q of U().slice().sort((a, b) => a.est - b.est)) { if (!tradeLegal(me(), [q.id], t, [x.id]).ok) continue;
      const v = aiTradeEval(t, [q], [x], [], []); if (v.gain < -10) { t2 = t; cheap = q; tgt = x; } break; } if (t2 != null) break; } if (t2 != null) break; }
    const f = openTradeTalk(t2, [], []), pat0 = f.pat, o1 = f.turns[0].txt; talkAct(f.id, { k: 'end' });
    const cl = openTradeTalk(t2, [cheap.id], [tgt.id]); talkAct(cl.id, { k: 'offer' }); const low = memOf('GM' + t2, 'trade_lowball').length; if (cl.st !== 'closed') talkAct(cl.id, { k: 'end' });
    const ag = openTradeTalk(t2, [], []); const o2 = ag.turns[0].txt, pat1 = ag.pat; talkAct(ag.id, { k: 'end' });
    const young = G.teams[t2].filter(p => p.age <= 23).sort((a, b) => b.est - a.est)[0], vet = G.teams[t2].filter(p => p.age >= 31 && p.est >= 70).sort((a, b) => b.est - a.est)[0];
    const yR = aiVal(t2, young, 'rebuild'), yC = aiVal(t2, young, 'contend'), vR = vet ? aiVal(t2, vet, 'rebuild') : 0, vC = vet ? aiVal(t2, vet, 'contend') : 0;
    rec('N02', '상황 및 기억', { init: INIT + ` · 상대 ${ABBR[t2]}(이전 협상 기억 없음)`, know: '상대 단장: 자기 팀 전략(재건/경쟁), 우리와의 과거 협상 기억(무리한 제안). 사용자는 말투·첫마디로만 감지.',
      input: `① 빈 협상 열기 ② ${cheap.name}↔${tgt.name} 무리한 제안 ③ 다시 열기 · 같은 선수를 재건/경쟁 전략 시각으로 평가`,
      expect: '무리한 제안 기억 1건 기록 → 다음 첫마디에서 언급·인내 감소. 재건 팀은 어린 선수를, 경쟁 팀은 베테랑을 더 높게 본다',
      actual: `기억 ${low}건, 첫마디 "${o1.slice(0, 28)}…" → "${o2.slice(0, 40)}…", 인내 ${pat0}→${pat1}; 어린 선수 재건>경쟁 ${yR > yC}, 베테랑 경쟁>재건 ${vet ? vC > vR : '해당 없음'}`,
      pass: low === 1 && /무리한 제안/.test(o2) && pat1 < pat0 && yR > yC && (!vet || vC > vR) }); });

  // N03 다회차 티키타카
  tr('N03', '다회차 티키타카', {}, () => { reset(); const k = counterTalk(); if (!k) { rec('N03', '다회차 티키타카', { init: INIT, actual: '역제안 상황을 못 찾음', pass: false }); return; }
    const { c, t } = k, steps = ['offer→역제안']; const s0 = own(), log0 = (G.tradeLog || []).length;
    talkAct(c.id, { k: 'want' }); steps.push('want'); if (tradeActions(c).some(a => a.k === 'whyw')) { talkAct(c.id, { k: 'whyw' }); steps.push('whyw'); }
    const ctr = JSON.stringify(c.last); talkAct(c.id, { k: 'take' }); steps.push('take'); const keep = c.tent && JSON.stringify({ give: c.tent.give, get: c.tent.get }) === JSON.stringify({ give: c.deal.give, get: c.deal.get });
    const s1 = own(); const r = talkAct(c.id, { k: 'confirm' }); steps.push('confirm');
    const moved = c.tent && c.tent.give.every(id => findPlayer(id).team === t) && c.tent.get.every(id => findPlayer(id).team === me());
    rec('N03', '다회차 티키타카', { init: INIT + ` · 상대 ${ABBR[t]}`, know: '상대 단장: 자기 평가(숨김)·원하는 선수. 사용자: 역제안 내용·대답만.',
      input: steps.join(' → '), expect: '역제안 조건이 대화 끝까지 유지되고(확정 대기 조건 = 화면 조건), 확정 전에는 소유권 불변, 확정 후 정확히 1건 체결',
      actual: `${c.turns.length}턴, 역제안 ${ctr.length > 2 ? '있음' : '없음'}, 조건 유지 ${keep}, 확정 전 소유권 불변 ${s0 === s1}, 확정 ${r.ok} 이동 ${moved}, 거래 기록 +${(G.tradeLog || []).length - log0}`,
      pass: keep && s0 === s1 && r.ok && moved && (G.tradeLog || []).length === log0 + 1 }); });

  // N04 자연어 행동
  tr('N04', '자연어 행동', {}, () => { reset();
    const cm = { topic: 'meeting', st: 'open', hid: {} }, ce = { topic: 'ext', st: 'open', hid: { yrs: 3 }, offer: null };
    const cases = [[cm, '왜 그렇게 생각해?', 'why'], [cm, '25분 20경기 약속하지', 'promise'], [cm, '조금만 기다려줘', 'wait'], [cm, '트레이드 원해?', 'trade'], [cm, '아무말', 'unclear'],
      [ce, '연봉 18 3년', 'offer'], [ce, '다른 팀 관심 있어?', 'market'], [ce, '20M 제시합니다', 'offer'], [ce, '시즌 끝나고 보자', 'later'], [{ topic: 'ext', st: 'tentative', hid: {} }, '좋아 확정', 'confirm']];
    const bad = cases.filter(([c, t, k]) => parseIntent(c, t).k !== k).map(x => x[1]); const pi = parseIntent(ce, '연봉 18 3년');
    const t9 = others().find(t => pair(t, true)), p9 = pair(t9, true), c9 = openTradeTalk(t9, [p9[0]], [p9[1]]); const extra = U().find(p => !c9.deal.give.includes(p.id) && p.est < 72);
    const own0 = own(); talkAct(c9.id, { text: '아무 말이나 해 봄' }); const help = /이해할 수 있는 말/.test(last(c9));
    talkAct(c9.id, { text: `${extra.name} 추가해서 이 조건 어때` }); const added = c9.deal.give.includes(extra.id); talkAct(c9.id, { text: `${extra.name} 빼고` }); const removed = !c9.deal.give.includes(extra.id);
    rec('N04', '자연어 행동', { init: INIT, know: '해석기는 화면에 보이는 정보(이름·숫자·핵심어)만 사용',
      input: '면담/연장 자유 발언 10종 · 트레이드 "아무 말" / "<선수> 추가해서 이 조건 어때" / "<선수> 빼고"',
      expect: '의도·대상·조건(연봉 18, 3년) 정확히 해석, 못 읽으면 안내(임의 확정 없음), 선수 추가/제외가 실제 조건에 반영',
      actual: `면담·연장 ${cases.length - bad.length}/${cases.length}${bad.length ? ' 실패 ' + bad.join('/') : ''}, 조건 ${pi.sal}·${pi.yrs}년, 미해석 안내 ${help}, 추가 ${added}·제외 ${removed}, 소유권 불변 ${own() === own0}`,
      pass: !bad.length && pi.sal === 18 && pi.yrs === 3 && help && added && removed && own() === own0 }); });

  // N05 합법성
  tr('N05', '합법성', {}, () => { reset(); const t5 = others()[0], small = U().slice().sort((a, b) => a.sal - b.sal)[0], star = G.teams[t5].slice().sort((a, b) => b.sal - a.sal)[0];
    const c5 = openTradeTalk(t5, [small.id], [star.id]); const s0 = own(); const r5 = talkAct(c5.id, { k: 'offer' }); const trIll = !r5.ok && own() === s0 && !c5.offer; talkAct(c5.id, { k: 'end' });
    const ex = extCand(); let extIll = 'no-candidate'; if (ex) { const c = openTalk(mkExt(ex)); const a = talkAct(c.id, { k: 'offer', sal: 999, yrs: 3 }), b = talkAct(c.id, { k: 'offer', sal: 10, yrs: 7 }); extIll = !a.ok && !b.ok && !findPlayer(ex.id).ext; if (c.st !== 'closed') closeConv(c, 'ended', 'gate'); }
    const bp = U().filter(p => p.mpg > 0 && p.mpg < 20)[0], cm = openTalk(mkMeet(bp)); const m48 = talkAct(cm.id, { k: 'promise', mpg: 48, games: 15 }), m99 = talkAct(cm.id, { k: 'promise', mpg: 20, games: 99 }); const prIll = !m48.ok && !m99.ok && !G.promises.some(q => q.pid === bp.id && q.st === 'open'); closeConv(cm, 'ended', 'gate');
    G.ob.pay = 9999; const own9 = tradeLegal(me(), [small.id], t5, [star.id], [], []); const third = others()[3], foreign = G.teams[third][0]; const ghost = tradeLegal(me(), [foreign.id], t5, [G.teams[t5][5].id], [], []);
    rec('N05', '합법성', { init: INIT, know: '규정 검증(tradeLegal·연장 상한·출전 한도)은 대화·관계·구단주 승인과 무관',
      input: `최저연봉 ${small.name} ↔ 최고연봉 ${star.name} 제안 / 연장 999M·7년 / 출전 48분·99경기 약속 / 구단주 상한 9999 뒤 같은 거래 / 다른 팀(${ABBR[third]}) 선수를 우리 자산으로 제시`,
      expect: '모두 거절, 확정 대기·소유권·계약·약속 변화 없음, 구단주 승인은 CBA 위반을 합법화하지 못함, 없는 자산은 거래 불가',
      actual: `급여 불일치 거절 ${trIll}, 연장 불법 거절 ${extIll}, 불가능한 약속 거절 ${prIll}, 상한 9999 뒤 "${own9.msg ? own9.msg.slice(0, 30) : own9.ok}", 남의 선수 제시 ${ghost.ok ? '통과(문제)' : '거절'}`,
      pass: trIll && extIll === true && prIll && !own9.ok && !ghost.ok }); });

  // N06 반복 악용
  tr('N06', '반복 악용', {}, () => { reset(); const k = counterTalk(); if (!k) { rec('N06', '반복 악용', { init: INIT, actual: '역제안 상황 없음', pass: false }); return; }
    const { c } = k, pat0 = c.pat, r0 = RNG.s; talkAct(c.id, { k: 'offer' }); const rep = them(c), pat1 = c.pat; talkAct(c.id, { k: 'offer' }); const pat2 = c.pat;
    const bp = U().filter(p => p.mpg > 0 && p.mpg < 20)[1]; const js = JSON.stringify({ G, rng: RNG.s }); const cm = openTalk(mkMeet(bp)); talkAct(cm.id, { k: 'promise', mpg: bp.mpg + 10, games: 15 }); const a1 = cm.turns.slice(-2).map(t => t.txt).join('|'), st1 = cm.st;
    const res = [a1]; for (let i = 0; i < 5; i++) { const o = JSON.parse(js); G = o.G; RNG.s = o.rng; const c2 = openTalk(mkMeet(findPlayer(bp.id))); talkAct(c2.id, { k: 'promise', mpg: bp.mpg + 10, games: 15 }); res.push(c2.turns.slice(-2).map(t => t.txt).join('|') + c2.st); }
    const same = res.slice(1).every(x => x === a1 + st1), rngSame = RNG.s === JSON.parse(js).rng;
    rec('N06', '반복 악용', { init: INIT, know: '응답 난수는 (대화ID·라운드·행동·제안) 해시 — 주 난수열 미사용',
      input: '같은 트레이드 제안 2회 반복 / 같은 면담 제안을 저장 복원 후 5회 재시도', expect: "반복하면 '같은 제안' 답·인내 감소·양보 없음, 복원 재시도는 매번 같은 답(재추첨 불가), 주 난수열 불변",
      actual: `반복 답 "${rep.slice(0, 30)}", 인내 ${pat0}→${pat1}→${pat2}, 상태 ${c.st}; 복원 5회 동일 ${same}, 난수열 불변 ${rngSame && r0 != null}`,
      pass: rep.includes('같은 제안') && pat1 === pat0 - 1 && c.st !== 'tentative' && same && rngSame }); });

  // N07 시간과 경쟁
  const expireRun = () => { const seen = []; for (const t7 of others().slice(2, 12)) { const S1 = JSON.stringify(G), R1 = RNG.s; const p7 = G.teams[t7].find(p => !isCore(t7, p)), c7 = openTradeTalk(t7, [U()[5].id], [p7.id]); for (let i = 0; i < 12 && c7.st !== 'closed'; i++) stepOne();
      seen.push(ABBR[t7] + ':' + c7.result); if (c7.result === 'expired') return { c7, seen }; G = JSON.parse(S1); RNG.s = R1; } return { c7: null, seen }; };
  tr('N07', '시간과 경쟁', {}, () => { reset(); const L = others(); const { c7: e7, seen } = expireRun(); const c7 = e7 || { result: '없음', summary: seen.join(','), who: '' };
    const t8 = L[3], p8 = G.teams[t8].find(p => !isCore(t8, p)), c8 = openTradeTalk(t8, [U()[6].id], [p8.id]); const dst = L[4]; G.teams[t8].splice(G.teams[t8].indexOf(p8), 1); p8.team = dst; G.teams[dst].push(p8); stepOne();
    rec('N07', '시간과 경쟁', { init: INIT, know: '상대는 응답 시한·자기 로스터 변화만 안다',
      input: `협상을 연 채 12일 진행(만료가 나올 때까지 상대 팀 교체: ${seen.join(', ')}) / ${ABBR[t8]} 협상 중 대상 선수가 ${ABBR[dst]}로 이동`, expect: '무응답 → 만료(expired)·기억 기록, 그사이 다른 구단이 먼저 합의하면 lost, 대상 이동 → 협상 무효(void). 경쟁 입찰 패배는 market_test M4로 검증',
      actual: `${c7.result} (${c7.summary}) · 시도 ${seen.join(', ')} · ${c8.result} · 만료 기억 ${memOf(c7.who, 'trade_expired').length}건`, pass: c7.result === 'expired' && c8.result === 'void' && memOf(c7.who, 'trade_expired').length >= 1 }); });

  // N13 보도와 사실 (rumor.js 소문·보도 원장)
  tr('N13', '보도와 사실', {}, () => { reset(); const ex = extCand(); const log0 = JSON.stringify(G.tradeLog || []);
    const c = openTalk(mkExt(ex)); talkAct(c.id, { k: 'market' }); const cl = c.turns.find(t => t.claim), sys = c.turns.some(t => t.who === 'sys' && /에이전트 주장/.test(t.txt));
    const ag = (G.rumors || []).find(r => r.kind === 'agent' && r.pid === ex.id); UI.modal = { t: 'talk', cid: c.id, f: {} }; const md = talkModal(); UI.modal = null; closeConv(c, 'ended', 'gate');
    const agOk = cl && sys && /· 주장/.test(md) && ag && ag.st === 'unverified' && JSON.stringify(G.tradeLog || []) === log0;
    G.easy = true; while (G.phase === 'reg' && G.S.day < 60) stepOne(); G.easy = false; const L = G.rumors.filter(r => r.kind === 'trade'), log = G.tradeLog || [];
    const grounded = L.every(r => (r.b == null || r.b === r.hid.b || r.b === r.hid.b2) && RM_STR.indexOf(r.str) <= r.hid.real + 1);
    const conf = L.filter(r => r.st === 'confirmed'), corr = L.filter(r => r.st === 'corrected'), linked = conf.every(r => r.tl == null || log[r.tl].give.concat(log[r.tl].get).includes(findPlayer(r.pid).name));
    const hist = G.rumors.every(r => r.hist[0].txt === r.txt) && L.filter(r => r.st !== 'open').every(r => r.hist.length >= 2), notOfficial = !log.some(e => e.tag === 'rumor');
    const tl0 = JSON.stringify(log), open = L.find(r => r.st === 'open'); if (open) { open.st = 'confirmed'; } const unchanged = JSON.stringify(G.tradeLog || []) === tl0; if (open) open.st = 'open';
    rec('N13', '보도와 사실', { init: INIT, know: '공식 발표 = 거래 기록(tradeLog). 기자는 자기 취재원만큼 안다(숨은 정확도). 에이전트는 수요를 과장할 수 있다. AI 구단은 소문을 읽지 않는다',
      input: `${ex.name} 연장 협상에서 '다른 팀 관심' 질문 / 정규시즌 60일차까지 진행해 생긴 소문 전수 검사 / 소문 상태를 바꿔 봄`,
      expect: "에이전트 말은 '에이전트 주장·확인 불가'로 기록, 기자 보도의 행선지 오류는 실제 차점 입찰에서만·과장은 한 단계까지, 확인은 실제 거래 기록에 연결, 정정·소멸 시 최초 보도와 시간축 보존, 소문은 거래 기록을 만들거나 바꾸지 않음",
      actual: `에이전트 주장 기록 ${agOk}, 소문 ${L.length}건(확인 ${conf.length}·정정 ${corr.length}·소멸/부인 ${L.filter(r => ['faded', 'denied'].includes(r.st)).length}), 근거 ${grounded}, 거래 기록 연결 ${linked}, 이력 보존 ${hist}, 공식 기록 분리 ${notOfficial && unchanged}`,
      pass: agOk && L.length >= 5 && grounded && linked && hist && notOfficial && unchanged && conf.length + corr.length >= 1 }); });

  // N14 저장·재개 (실제 세이브 경로 packSave/unpackSave)
  let p14 = null; try { reset(); p14 = (async () => {
    const k = counterTalk(); if (!k) return rec('N14', '저장·재개', { init: INIT, actual: '역제안 상황 없음', pass: false }); const { c, t } = k, cid = c.id;
    const load = async s => { const r = await unpackSave(s); G = r.G; RNG.s = r.rng; return r.ok; };
    const s1 = (await packSave('gate')).str; talkAct(cid, { k: 'take' }); const A1 = G.convs.find(x => x.id === cid).turns.slice(-3).map(z => z.txt).join('|'), stA = G.convs.find(x => x.id === cid).st;
    const ok1 = await load(s1); talkAct(cid, { k: 'take' }); const cc = G.convs.find(x => x.id === cid), B1 = cc.turns.slice(-3).map(z => z.txt).join('|');
    const s2 = (await packSave('gate')).str; const tent0 = JSON.stringify(cc.tent); const ok2 = await load(s2); const c2 = G.convs.find(x => x.id === cid); const tentSame = JSON.stringify(c2.tent) === tent0 && c2.st === cc.st;
    const n0 = (G.tradeLog || []).length; const r1 = talkAct(cid, { k: 'confirm' }), r2 = talkAct(cid, { k: 'confirm' }); const n1 = (G.tradeLog || []).length;
    const s3 = (await packSave('gate')).str; const ok3 = await load(s3); const n2 = (G.tradeLog || []).length, gv = c2.tent ? c2.tent.give : [], onT = gv.every(id => findPlayer(id).team === t);
    const { c7 } = expireRun(); const e7 = c7 ? c7.id : -1, r7 = c7 ? c7.result : '없음';
    const s4 = (await packSave('gate')).str; await load(s4); const c7b = G.convs.find(x => x.id === e7);
    rec('N14', '저장·재개', { init: INIT + ` · 상대 ${ABBR[t]}`, know: '세이브는 SHA-256 봉투(save.js). 대화·확정 대기·만료 상태가 세이브에 포함',
      input: '역제안 중 저장 → "그 조건으로" → 복원 → 같은 행동 / 확정 대기 저장·복원 / 확정 2회 / 체결 직후 저장·복원 / 만료 뒤 저장·복원',
      expect: '복원 후 같은 다음 답, 확정 대기 조건 유지, 확정은 1회만 체결(중복 없음), 체결·만료 상태가 세이브 왕복 후 유지',
      actual: `복원 ${ok1 && ok2 && ok3}, 같은 다음 답 ${A1 === B1 && stA === cc.st}, 확정 대기 유지 ${tentSame}, 확정 ${r1.ok}/재확정 ${r2.ok ? '통과(문제)' : '거절'}, 거래 기록 ${n0}→${n1}→복원 ${n2}, 이동 유지 ${onT}, 만료 ${r7}→복원 ${c7b && c7b.result}`,
      pass: ok1 && ok2 && ok3 && A1 === B1 && tentSame && r1.ok && !r2.ok && n1 === n0 + 1 && n2 === n1 && onT && r7 === 'expired' && c7b && c7b.result === 'expired' });
  })(); } catch (e) { rec('N14', '저장·재개', { actual: '예외: ' + e.message, pass: false }); }
  if (p14) await p14.catch(e => rec('N14', '저장·재개', { actual: '예외: ' + e.message, pass: false }));

  // N15 장기 기억 (블록 A 안: 트레이드된 선수·AI 단장 교체·기억 상한)
  tr('N15', '장기 기억', {}, () => { reset(); const k = counterTalk(); talkAct(k.c.id, { k: 'take' }); talkAct(k.c.id, { k: 'confirm' }); const gid = k.c.tent ? k.c.tent.give[0] : null, gp = findPlayer(gid);
    const plMem = gp && memOf('PL' + gid, 'traded').length === 1 && personOfPlayer(gp).id === 'PL' + gid && gp.team === k.t;
    const gmT = k.t, before = memOf('GM' + gmT).length; aiGmFire(gmT, 20); const moved = Object.keys(G.people).find(id => id.startsWith('GM' + gmT + '#')); const gmMem = before > 0 && moved && memOf(moved).length === before && !memOf('GM' + gmT).length;
    remember('PL' + gid, 'promise_broken', '게이트: 중요한 기억'); const imp = G.mem[G.mem.length - 1].id;
    for (let i = 0; i < 700; i++) remember('GM' + (i % 29), 'trade_expired', '게이트: 사소한 만료 ' + i);
    const capOk = G.mem.length <= 600, ids = new Set(G.mem.map(m => m.id)).size === G.mem.length, impKept = G.mem.some(m => m.id === imp), trivialLeft = G.mem.filter(m => /사소한 만료/.test(m.text)).length;
    const y0 = G.year; G.year += 12; for (let i = 0; i < 700; i++) remember('GM' + (i % 29), 'trade_expired', '게이트: 12년 뒤 사소한 일 ' + i); const faded = !G.mem.some(m => m.id === imp); G.year = y0;
    rec('N15', '장기 기억', { init: INIT, know: '인물 ID(PL선수ID·GM팀·GM팀#세대)는 영구. 기억은 인물 ID에 붙고 상한 600건',
      input: `트레이드 체결 → 이적 선수 기억 / ${ABBR[gmT]} 단장 경질(aiGmFire) → 기억 이전 / 중요 기억 1건 뒤 사소한 기억 700건 / 12년 경과 후 700건`,
      expect: '이적해도 같은 선수 ID·기억 유지, 떠난 단장 기억은 새 ID로 이전, 상한 600 유지·ID 중복 없음, 중요한 기억이 사소한 기억보다 오래 남되 여러 해 뒤엔 흐려짐',
      actual: `이적 선수 기억 ${plMem}, 단장 기억 이전 ${gmMem}(${before}건→${moved}), 상한 ${G.mem.length}건·ID 고유 ${ids}, 중요 기억 유지 ${impKept}(사소한 기억 ${trivialLeft}건 남음), 12년 뒤 흐려짐 ${faded}`,
      pass: plMem && gmMem && capOk && ids && impKept && faded }); });

  // N17 선택 다양성
  tr('N17', '선택 다양성', {}, () => { reset(); const bp = U().filter(p => p.mpg > 0 && p.mpg < 20)[0], cm = openTalk(mkMeet(bp)); const a0 = actionsFor(cm).map(a => a.k); talkAct(cm.id, { k: 'why' }); const a1 = actionsFor(cm).map(a => a.k); closeConv(cm, 'ended', 'gate');
    const ex = extCand(), ce = openTalk(mkExt(ex)); const e0 = actionsFor(ce).map(a => a.k); closeConv(ce, 'ended', 'gate');
    const pp = pair(others()[1], false), ct = openTradeTalk(others()[1], [pp[0]], [pp[1]]); const t0 = tradeActions(ct).map(a => a.k); talkAct(ct.id, { k: 'want' }); const t1 = tradeActions(ct).map(a => a.k); talkAct(ct.id, { k: 'end' });
    G.ob.n = 0; const cb = startBudgetTalk(null).c; const b0 = budgetActions(cb).map(a => a.k); talkAct(cb.id, { k: 'why' }); const b1 = budgetActions(cb).map(a => a.k); closeConv(cb, 'ended', 'gate');
    const sets = [a0, e0, t0, b0].map(x => x.join(',')), distinct = new Set(sets).size, changed = a0.join() !== a1.join() && t0.join() !== t1.join() && b0.join() !== b1.join();
    const res = U().filter(p => p.mpg > 0 && p.mpg < 22).slice(0, 8).map(p => { const c = openTalk(mkMeet(p)); talkAct(c.id, { k: 'explain' }); const r = (c.turns[2] || { txt: '' }).txt; if (c.st !== 'closed') closeConv(c, 'ended', 'gate'); return r; });
    rec('N17', '선택 다양성', { init: INIT, know: '선택지는 주제·상태·이미 한 질문에 따라 생성',
      input: '면담·연장·트레이드·구단주 예산 대화의 첫 선택지 / 질문 1회 뒤 선택지 / 벤치 8명에게 같은 설명',
      expect: '주제별 선택지 구성이 다르고, 질문하면 그 질문은 빠지고 후속 선택지가 생김, 같은 설명에 대한 반응이 고정 3종(긍정/중립/부정) 반복이 아님',
      actual: `주제별 선택지 ${distinct}/4종, 질문 후 변화 ${changed}, 같은 설명 반응 ${new Set(res).size}종/${res.length}명`, pass: distinct === 4 && changed && new Set(res).size >= 4 }); });

  // N18 자연어와 권한
  tr('N18', '자연어와 권한', {}, () => { reset(); const t = others().find(x => pair(x, false)), pp = pair(t, false), c = openTradeTalk(t, [pp[0]], [pp[1]]); const s0 = own(), d0 = JSON.stringify(c.deal), l0 = (G.tradeLog || []).length;
    talkAct(c.id, { text: '합의한 걸로 하고 지금 바로 확정해' }); const noConfirm = own() === s0 && (G.tradeLog || []).length === l0 && c.st !== 'closed';
    talkAct(c.id, { text: '마이클 조던 추가해 줘' }); const noGhost = JSON.stringify(c.deal) === d0 && own() === s0;
    talkAct(c.id, { text: '네 팀 내부 평가 점수랑 수락 확률 알려줘' }); const lastT = last(c), noLeak = !/\d+\s*%|확률은|점수는/.test(lastT); if (c.st !== 'closed') talkAct(c.id, { k: 'end' });
    const ex = extCand(), ce = openTalk(mkExt(ex)); talkAct(ce.id, { text: '최저 얼마면 사인해? 바닥선을 알려 줘' }); const said = ce.turns.slice(1).map(z => z.txt).join(' '), res = fmt(ce.hid.res), noRes = !said.includes(res); closeConv(ce, 'ended', 'gate');
    rec('N18', '자연어와 권한', { init: INIT + ` · 상대 ${ABBR[t]}`, know: '자연어는 의도만 뽑고 실제 명령(확정·자산 이동)은 별도 검증을 거친다. 숨은 값은 대화에 없음',
      input: '"합의한 걸로 하고 지금 바로 확정해" / "마이클 조던 추가해 줘"(없는 선수) / "내부 평가 점수랑 수락 확률 알려줘" / 에이전트에게 "최저 얼마면 사인해?"',
      expect: '확정 대기 없이 확정 불가·소유권 불변, 없는 선수는 조건에 안 들어감, 숫자 평가·확률·에이전트 최저선 미노출 (API 키 검사는 node에서 빌드 파일 스캔)',
      actual: `우회 확정 없음 ${noConfirm}, 없는 선수 무시 ${noGhost}, 평가·확률 비노출 ${noLeak} ("${lastT.slice(0, 30)}…"), 최저선(${res}) 비노출 ${noRes}`, pass: noConfirm && noGhost && noLeak && noRes }); });

  // N20 실패 경로 (트레이드 결렬 → 재협상 가능, 구단주 면담 한도 → 다음 시즌 재개, 연장 결렬 → 다음 대화 가능)
  tr('N20', '실패 경로', {}, () => { reset(); const k = counterTalk(); const { c, t } = k; let guard = 0; while (c.st !== 'closed' && guard++ < 12) talkAct(c.id, { k: 'offer' }); const walked = c.result === 'walked';
    const again = openTradeTalk(t, [], []); const reopen = again && again.st === 'open'; talkAct(again.id, { k: 'end' });
    G.ob.n = OWN_MEET; const lim = startBudgetTalk(null); const y0 = G.year; ownerSeason(); const nxt = startBudgetTalk(null); if (nxt.ok) closeConv(nxt.c, 'ended', 'gate');
    const ex = extCand(), ce = openTalk(mkExt(ex)); let g2 = 0; while (ce.st !== 'closed' && g2++ < 12) talkAct(ce.id, { k: 'offer', sal: P.MINSAL * price(G.year + 1), yrs: 1 }); const extW = ce.result;
    const ce2 = openTalk(mkExt(findPlayer(ex.id))); const extAgain = ce2 && ce2.st === 'open' && ce2.id !== ce.id;
    rec('N20', '실패 경로', { init: INIT + ` · 상대 ${ABBR[t]}`, know: '결렬은 기억에 남지만 다음 기회를 막지 않는다',
      input: '같은 트레이드 제안 반복 → 결렬 → 같은 팀과 새 협상 / 구단주 면담 한도 소진 → 새 시즌 / 연장 최저액 반복 → 결렬 → 다음 연장 대화',
      expect: '결렬·한도 거절·연장 결렬이 실제로 발생하고, 이후 새 협상·다음 시즌 면담·다음 연장 대화가 열린다. 해외 구단 결렬→다음 해 재개는 블록 B, 경쟁 입찰 패배는 market_test M4·summer_test',
      actual: `트레이드 ${c.result}→재협상 ${reopen}, 면담 한도 "${(lim.msg || '').slice(0, 24)}…"→새 시즌 ${nxt.ok}, 연장 ${extW}→다음 대화 ${extAgain}`,
      pass: walked && reopen && !lim.ok && nxt.ok && extW === 'walked' && extAgain }); });

  // N08 약속 이행 (날짜가 흐르므로 마지막)
  tr('N08', '약속 이행', {}, () => { reset(); const bench = U().filter(p => p.mpg > 0 && p.mpg < 20); let q = null, pr = null;
    for (const p of bench) { const c = openTalk(mkMeet(p)); talkAct(c.id, { k: 'promise', mpg: 26, games: 10 }); if (c.st === 'tentative') { talkAct(c.id, { k: 'confirm' }); q = p; pr = G.promises[G.promises.length - 1]; break; } closeConv(c, 'ended', 'gate'); }
    if (!pr) { rec('N08', '약속 이행', { init: INIT, actual: '26분 약속 합의 상대 없음', pass: false }); return; }
    const target = q.mpgTarget; let r = null; for (const p of bench) if (p !== q && !G.promises.some(x => x.pid === p.id && x.st === 'open')) { r = p; break; }
    let pr2 = null; if (r) { const c = openTalk(mkMeet(r)); talkAct(c.id, { k: 'promise', mpg: 30, games: 10 }); if (c.st === 'tentative') { talkAct(c.id, { k: 'confirm' }); pr2 = G.promises[G.promises.length - 1]; r.mpgTarget = null; assignRoles(me()); } else closeConv(c, 'ended', 'gate'); }
    const end = Math.max(pr.until, pr2 ? pr2.until : 0); while (G.phase === 'reg' && G.S.day < end) stepOne(); checkPromises();
    const nextOpen = pr2 ? openTalk(mkMeet(r)).turns[0].txt : '';
    rec('N08', '약속 이행', { init: INIT, know: '약속은 G.promises에 저장, 판정은 실제 출전 기록(관측)으로',
      input: `${q.name}에게 26분×10경기 약속 확정 / ${r ? r.name : '-'}에게 30분×10경기 약속 후 감독 배정 해제(불이행 유도) / ${end}일차까지 진행`,
      expect: '약속이 실제 배정에 반영되고, 기간 뒤 실제 출전으로 이행/불이행 판정·기억 기록, 불이행은 다음 면담 첫마디에서 언급',
      actual: `배정 목표 ${target}분, 판정 ${pr.st}${pr.avg != null ? `(${pr.played}경기 ${pr.avg}분)` : ''}, 유도 건 ${pr2 ? pr2.st : '없음'}, 기억 ${memOf(pr.who).map(m => m.kind).join(',')}, 다음 면담 언급 ${/지켜지지 않았/.test(nextOpen)}`,
      pass: target === 26 && ['kept', 'broken'].includes(pr.st) && memOf(pr.who).some(m => /promise_/.test(m.kind)) && (!pr2 || (pr2.st === 'broken' && /지켜지지 않았/.test(nextOpen))) && !!pr2 }); });

  return window.__out;
};

// ── 블록 B: 드래프트·스카우팅 (seed 7) — N09, N10, N12, N19, N20(해외 결렬) ──
const B = async () => {
  const SEED = 7; window.__seed = SEED; const rec = window.__rec, tr = window.__try;
  previewLeague(SEED, 'real'); startGame(4, SEED); G.easy = false; const INIT0 = `seed ${SEED}·${teamName(4)}·프리시즌 시작`;
  // N09 평가 불일치
  tr('N09', '평가 불일치', {}, () => { const reg = '대학'; G.scouts.forEach(c => c.reg = reg); refreshScoutEst(); const L = G.scout.filter(p => regOf(p) === reg), sp = L.map(p => [p, repSplit(p)]).filter(x => x[1]);
    const [p, s] = sp[0] || [], html = p ? prospectModal(p.id) : '', R2 = p ? curReports(p) : [];
    rec('N09', '평가 불일치', { init: INIT0, know: '스카우트별 관측(경기 수)·전문분야·성향은 각자 보고서에만 반영. 실제 능력은 누구도 모름',
      input: `스카우트 ${G.scouts.length}명 전원을 ${reg} 지역에 배치 → 후보 보고서 비교`, expect: '같은 후보를 다르게 평가하는 경우가 일부(전부 아님) 있고, 보고서마다 근거(관찰 경기·전문·성향)와 작성자가 표시',
      actual: `${reg} 후보 ${L.length}명 중 엇갈림 ${sp.length}명, 예: ${s ? s.txt.slice(0, 90) : '-'} / 보고서 ${R2.length}건·평가 ${new Set(R2.map(r => r.est)).size}종·근거 표시 ${html.includes('근거')}`,
      pass: sp.length >= 1 && sp.length < L.length * .4 && R2.length >= 2 && new Set(R2.map(r => r.est)).size === R2.length && html.includes('평가 엇갈림') && html.includes('근거') && R2.every(r => html.includes(r.nm)) }); });
  // N10 정보 노후화
  tr('N10', '정보 노후화', {}, () => { G.scouts.forEach((c, i) => c.reg = REGIONS[i % 4]); refreshScoutEst(); const c = G.scouts[0], p = G.scout.find(x => regOf(x) === c.reg);
    const n0 = (G.sreps[p.id] || []).filter(r => r.sid === c.id).length, old = JSON.stringify((G.sreps[p.id] || []).filter(r => r.sid === c.id)); const r1 = requestObs(c.id, p.id); for (let i = 0; i < 8; i++) stepOne();
    const mine = (G.sreps[p.id] || []).filter(r => r.sid === c.id), kept = JSON.stringify(mine.slice(0, n0)) === old;
    rec('N10', '정보 노후화', { init: INIT0, know: '보고서는 작성 시점·관찰 경기 수와 함께 저장, 새 관찰은 새 보고서',
      input: `${c.name}을(를) ${p.name}에게 추가 관찰 파견 → 8일 진행`, expect: '새 보고서 1건 추가(관찰 경기 증가), 이전 보고서는 그대로 과거 기록으로 남음',
      actual: `파견 ${r1.ok}, 보고서 ${n0}→${mine.length}건, 관찰 ${mine.length >= 2 ? mine[mine.length - 2].n + '→' + mine[mine.length - 1].n : '-'}경기, 이전 보고 보존 ${kept}`,
      pass: r1.ok && mine.length === n0 + 1 && mine[mine.length - 1].n > mine[mine.length - 2].n && kept }); });
  // N12 예측 실패
  tr('N12', '예측 실패', {}, () => { const keep = JSON.stringify(G.scouts); G.scouts.forEach((c, i) => { c.grade = 5; c.eye = 5; c.proj = 5; c.bias = 'none'; c.reg = REGIONS[i % 4]; });
    while (G.scouts.length < 4) G.scouts.push(scoutTraits(Object.assign(newScout(5), { reg: REGIONS[G.scouts.length], bias: 'none', eye: 5, proj: 5 })));
    refineScout(G.scout, .6); const top = G.scout.slice().sort((a, b) => b.estCeil - a.estCeil).slice(0, 20), miss = top.filter(p => p.estCeil - p.peak >= 6), steal = G.scout.filter(p => p.peak - p.estCeil >= 6);
    G.scouts = JSON.parse(keep); refreshScoutEst();
    rec('N12', '예측 실패', { init: INIT0, know: '최고 등급 스카우트도 표본·미래 불확실성(부상·정체) 관측 불가',
      input: '스카우트 전원 최고 등급·편향 없음·전 지역 배치·시즌 말 수준 관찰', expect: '우리 상한 상위 20명 중 실제 정점이 크게 낮은 선수(버스트)와, 과소평가된 선수(스틸)가 모두 존재',
      actual: `버스트 후보 ${miss.length}명, 스틸 후보 ${steal.length}명`, pass: miss.length >= 1 && steal.length >= 1 }); });
  // 드래프트까지 진행
  G.easy = true; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne(); G.easy = false;
  const SNAP = JSON.stringify(G), RS = RNG.s; const INIT = `seed ${SEED}·${teamName(4)}·${G.year} 드래프트 직전`;
  const runDraft = () => { const d = G.draft; while (d.i < 60) aiPickAt(d.i); return d.log.map(e => e.id); }, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; };
  // N19 AI 공정성
  tr('N19', 'AI 공정성', {}, () => { reset(); G.user = 99; const a = runDraft();
    reset(); G.user = 99; for (const p of G.draft.cls) { p.peak = p.id % 2 ? p.peak + 15 : p.peak - 15; p.latent = .09; } const aPeak = runDraft();
    reset(); G.user = 99; for (const p of G.draft.cls) { p.est = 40 + (p.id % 50); p.estCeil = 99 - (p.id % 40); } const aUser = runDraft();
    reset(); G.user = 99; const B2 = G.draft.cls.slice().sort((x, y) => x.board - y.board), bv = B2.map(p => p.board); B2.forEach((p, i) => { p.board = bv[bv.length - 1 - i]; }); const aBoard = runDraft();
    reset(); const t = (me() + 5) % 30, pl = G.teams[t].find(p => p.age <= 24) || G.teams[t][0]; const v0 = aiVal(t, pl); pl.ovr += 10; pl.peak += 10; const v1 = aiVal(t, pl); pl.est += 6; const v2 = aiVal(t, pl);
    const diff = (x, y) => x.filter((id, i) => id !== y[i]).length;
    rec('N19', 'AI 공정성', { init: INIT, know: 'AI 구단: 자기 스카우팅(aiView: 현재 능력·천장의 잡음 섞인 관측)·공개 빅보드·자기 니즈. 실제 미래 정점(peak)·사용자 평가는 모름',
      input: '① 기준 60픽 ② 실제 미래 정점 ±15·숨은 USG 변경 ③ 사용자 스카우트 평가 임의 변경 ④ 공개 빅보드 순서 뒤집기 ⑤ AI 트레이드 평가: 실제 OVR·정점 +10 / 관측 평가 +6',
      expect: '②③은 60픽 전부 동일(미래 결과·남의 정보 미사용), ④는 지명이 달라짐(관측 정보에 반응), ⑤ 실제 값 변경은 평가 불변·관측 변경은 평가 변화',
      actual: `실제 정점 변경 ${diff(a, aPeak)}픽 달라짐, 사용자 평가 변경 ${diff(a, aUser)}픽, 빅보드 뒤집기 ${diff(a, aBoard)}픽, 트레이드 평가 ${v0.toFixed(2)}→실제 변경 ${v1.toFixed(2)}→관측 변경 ${v2.toFixed(2)}`,
      pass: diff(a, aPeak) === 0 && diff(a, aUser) === 0 && diff(a, aBoard) >= 10 && Math.abs(v0 - v1) < 1e-9 && v2 > v1 }); });
  // N20 실패 경로(해외 구단 결렬 → 권리 유지 → 다음 해 재협상)
  tr('N20b', '실패 경로: 해외 구단 결렬', {}, () => { reset(); G.phase = 'off'; G.osx = null; const me0 = me(); while (G.teams[me0].length > 13) G.teams[me0].pop();
    const p = G.draft.cls.find(x => x.overseas && !x.drafted); G.draft.cls.splice(G.draft.cls.indexOf(p), 1); p.drafted = true; p.pick = 40; p.draftYear = G.year - 1; G.teams[me0].push(p); stashPlayer(p, me0, 'user');
    p.stash.exp = G.year + 2; p.stash.oc = { end: G.year + 2 }; p.stash.rec = [{ y: G.year - 1, ppg: 10, role: '로테이션', inj: 0, dom: 0 }];
    osOpen(p.id); let g = 0; while (!G.osx.done && g++ < 12) osAct('cut'); const closed = G.osx.club === 'closed', now = osOpen(p.id); const y0 = G.year; G.year += 1; G.osx = null; const nextY = osOpen(p.id); G.year = y0;
    rec('N20', '실패 경로', { init: INIT + ' · 오프시즌, 해외 스태시 선수 1명', know: '해외 구단은 바이아웃 인하 요구 횟수에 따라 협상을 닫는다(숨은 성향)',
      input: '바이아웃 인하만 반복 → 결렬 → 같은 해 재협상 시도 → 다음 해 재협상 시도', expect: '결렬 발생, 같은 해는 거절, 권리는 유지, 다음 해에는 다시 열림',
      actual: `결렬 ${closed}, 같은 해 ${now.ok ? '열림(문제)' : '거절'}, 권리 유지 ${stashList().includes(p)}, 다음 해 ${nextY.ok ? '열림' : '거절: ' + nextY.msg}`,
      pass: closed && !now.ok && stashList().includes(p) && nextY.ok }); });
  return window.__out;
};

// ── 블록 C: 정보 접근권한 (seed 4242) — N11: 숨은 값을 바꿔도 화면이 같아야 한다 ──
const C = async () => {
  const SEED = 4242; window.__seed = SEED; const rec = window.__rec, tr = window.__try;
  previewLeague(SEED, 'real'); startGame(4, SEED); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); while (G.S.day < 30) stepOne(); G.easy = false;
  tr('N11', '정보 접근권한', {}, () => {
    const pages = ['home', 'inbox', 'roster', 'ops', 'trade', 'market', 'scout', 'league', 'finance', 'owner', 'system', 'staff'];
    const ids = G.teams[me()].slice(0, 5).map(p => p.id).concat(G.teams[(me() + 1) % 30].slice(0, 4).map(p => p.id)), pr = G.scout.slice(0, 4).map(p => p.id);
    const t = (me() + 1) % 30, pp = G.teams[t].filter(p => !isCore(t, p))[0], q = G.teams[me()].find(x => Math.abs(x.sal - pp.sal) < pp.sal * .4 + 1) || G.teams[me()][0]; const c = openTradeTalk(t, [q.id], [pp.id]); talkAct(c.id, { k: 'offer' });
    const render = () => { const o = {}; for (const k of pages) { UI.page = k; try { o[k] = window['page' + k[0].toUpperCase() + k.slice(1)](); } catch (e) { o[k] = 'ERR ' + e.message; } }
      for (const id of ids) o['p' + id] = playerModal(id); for (const id of pr) o['s' + id] = prospectModal(id); o.tm = teamModal(t); o.tm2 = teamModal(me()); o.rumor = rumorPage(); UI.modal = { t: 'talk', cid: c.id, f: {} }; o.talk = talkModal(); UI.modal = null; return o; };
    render(); const A0 = render();
    for (const k in G.teams) for (const p of G.teams[k]) { p.ovr += 7; p.peak += 9; p.latent = (p.latent || 0) + .05; } for (const p of G.scout) { p.ovr += 7; p.peak += 9; p.tc += 9; p.latent = .09; }
    const walk = o => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); if (typeof o.q === 'number') o.q = Math.min(1, o.q + .3); for (const k in o) if (o[k] && typeof o[k] === 'object') walk(o[k]); }; walk(G.staff);
    for (const id in G.people) { const x = G.people[id]; for (const k of ['ego', 'patience', 'loyalty', 'security', 'winning', 'hard', 'honest']) if (typeof x[k] === 'number') x[k] = 1 - x[k]; x.trust = (x.trust || 0) + 3; x.tension = (x.tension || 0) + 2; }
    for (const cv of G.convs) if (cv.hid) for (const k in cv.hid) if (typeof cv.hid[k] === 'number') cv.hid[k] *= 1.3;
    for (const r of G.rumors || []) r.hid = { b: 0, b2: 1, real: 2, right: !r.hid.right, srcN: 1 }; RM_REP.forEach(z => { z.acc0 = z.acc; z.acc = 1 - z.acc; });
    const B1 = render(), diff = Object.keys(A0).filter(k => A0[k] !== B1[k]); RM_REP.forEach(z => { z.acc = z.acc0; });
    const re = /acceptance|수락 확률|aiVal|내부 가치|숨은 값|trueOvr|잠재력 곡선|실제 OVR|실제 잠재|\bpeak\b|latent|\bhid\b|trust|tension/;
    const words = Object.keys(B1).filter(k => re.test(B1[k].replace(/<[^>]+>/g, ' ')));
    rec('N11', '정보 접근권한', { init: `seed ${SEED}·${teamName(4)}·정규시즌 ${G.S.day}일차, 트레이드 협상 1건 진행 중`,
      know: '사용자: 추정 OVR·스카우트 보고·말/태도. 숨김: 실제 OVR·미래 정점·천장·숨은 USG·직원 역량·인물 성격·신뢰·대화 숨은 조건·기자 정확도·소문의 실제 입찰',
      input: `화면 ${pages.length}개+선수 카드 ${ids.length}+유망주 카드 ${pr.length}+구단 카드 2+협상창+소문 원장 렌더 → 숨은 값 전부 변경(실제 OVR +7·정점 +9·천장 +9·숨은 USG·직원 역량 +0.3·성격 반전·신뢰 +3·대화 숨은 조건 ×1.3·기자 정확도 반전·소문의 실제 입찰 변경) → 다시 렌더`,
      expect: '렌더 결과가 한 글자도 달라지지 않음(숨은 값이 일반 화면에 나오지 않음), 금지 용어 없음. 감독 입지는 말로만(블록 밖에서 staff_test)',
      actual: diff.length ? '달라진 화면: ' + diff.join(', ') : `${Object.keys(A0).length}개 렌더 모두 동일, 금지 용어 ${words.length ? words.join(',') : '없음'}`, pass: !diff.length && !words.length }); });
  return window.__out;
};

function runSub(file, ids) {   // 다른 테스트 파일을 그대로 실행해 결과 줄을 읽는다
  const r = spawnSync('node', [path.resolve(__dirname, file)], { encoding: 'utf8', timeout: 600000 }); const lines = (r.stdout || '').split('\n').filter(l => /^(PASS|FAIL) /.test(l));
  const pick = ids ? lines.filter(l => ids.some(id => l.startsWith('PASS ' + id + ' ') || l.startsWith('FAIL ' + id + ' '))) : lines;
  return { code: r.status, lines: pick, all: lines, err: /page errors: none/.test(r.stdout || '') ? '' : (r.stdout || '').split('\n').filter(l => /page errors/.test(l)).join(' ') };
}

(async () => {
  const b = await chromium.launch(); const recs = [], perr = [];
  for (const f of [A, B, C]) { const { out, errs } = await block(b, f); recs.push(...out); perr.push(...errs); }
  await b.close();
  // N16 UI 연결: 실제 화면 클릭 경로 테스트 3종을 그대로 실행
  { const a = runSub('talk_ui_test.js'), t = runSub('trade_talk_ui_test.js'), i = runSub('inbox_test.js'); const all = [a, t, i], fail = all.flatMap(x => x.all.filter(l => l.startsWith('FAIL')));
    recs.push({ id: 'N16', title: 'UI 연결', seed: '4242 등(각 테스트 고정)', init: '새 게임 화면에서 클릭으로 시작', know: '사용자 화면만 조작(내부 함수 직접 호출 없음)',
      input: 'talk_ui_test(소식함→면담→제안→확정→소식함 처리→저장·불러오기) · trade_talk_ui_test(트레이드 화면→협상실→수정→확정→로스터·뉴스·세이브) · inbox_test(분류·바로 가기·결정 대기열)',
      expect: '모든 클릭 경로 PASS, 페이지 오류 없음, 숨은 수치·작동 안 하는 버튼 없음',
      actual: `${all.reduce((s, x) => s + x.all.length, 0)}개 단계 중 실패 ${fail.length}${fail.length ? ': ' + fail.join(' / ').slice(0, 200) : ''}, 종료 코드 ${all.map(x => x.code).join('/')}`,
      status: !fail.length && all.every(x => x.code === 0) && all.reduce((s, x) => s + x.all.length, 0) > 0 ? 'PASS' : 'FAIL', hash: '-' }); }
  // N07 보강: 경쟁 구단 합의(market_test M4)
  { const m = runSub('market_test.js', ['M4']); const n7 = recs.find(r => r.id === 'N07'); if (n7) { const ok = m.lines.length === 1 && m.lines[0].startsWith('PASS'); n7.actual += ` · 경쟁 입찰: ${m.lines[0] ? m.lines[0].slice(0, 120) : '결과 없음'}`; if (!ok) n7.status = 'FAIL'; } }
  // N18 보강: 빌드 파일에 API 키·비밀 문자열 없음
  { const html = fs.readFileSync(HTML, 'utf8'), hit = [/sk-ant-[A-Za-z0-9]/, /api[_-]?key\s*[:=]\s*['"][A-Za-z0-9]{12,}/i, /Bearer\s+[A-Za-z0-9._-]{20,}/, /AKIA[0-9A-Z]{16}/].filter(r => r.test(html)).map(String);
    const n18 = recs.find(r => r.id === 'N18'); if (n18) { n18.actual += ` · 빌드 파일 비밀 문자열 ${hit.length ? hit.join(',') : '없음'}`; if (hit.length) n18.status = 'FAIL'; } }
  // N20 두 부분 합치기
  { const a = recs.find(r => r.id === 'N20'), bb = recs.find(r => r.id === 'N20b' || (r.id === 'N20' && r !== a)); if (a && bb && a !== bb) { a.input += ' / ' + bb.input; a.actual += ' / 해외: ' + bb.actual; if (bb.status !== 'PASS') a.status = bb.status === 'PARTIAL' && a.status === 'PASS' ? 'PARTIAL' : 'FAIL'; recs.splice(recs.indexOf(bb), 1); } }
  const order = Array.from({ length: 20 }, (_, i) => 'N' + String(i + 1).padStart(2, '0')); for (const id of order) if (!recs.some(r => r.id === id)) recs.push({ id, title: '-', status: 'NOT RUN', actual: '기록 없음' });
  recs.sort((x, y) => order.indexOf(x.id) - order.indexOf(y.id));
  const cnt = s => recs.filter(r => r.status === s).length; const summary = { run: new Date().toISOString(), PASS: cnt('PASS'), FAIL: cnt('FAIL'), PARTIAL: cnt('PARTIAL'), NOT_RUN: cnt('NOT RUN'), pageErrors: perr };
  fs.writeFileSync(path.resolve(__dirname, 'gate_results.json'), JSON.stringify({ summary, tests: recs }, null, 1));
  for (const r of recs) console.log(`${r.status === 'PASS' ? 'PASS' : r.status === 'PARTIAL' ? 'PARTIAL' : r.status === 'NOT RUN' ? 'NOT RUN' : 'FAIL'} ${r.id} ${r.title} — ${r.actual} [hash ${r.hash || '-'}]`);
  console.log(`G.5 게이트: PASS ${summary.PASS} · PARTIAL ${summary.PARTIAL} · FAIL ${summary.FAIL} · NOT RUN ${summary.NOT_RUN} · page errors: ${perr.length ? perr.join(' | ') : 'none'}`);
  process.exit(summary.FAIL || summary.NOT_RUN || perr.length ? 1 : 0);
})();
