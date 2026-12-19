// N4 1단계 대화 엔진 테스트 (Playwright로 빌드된 nba_gm.html 안에서 실행)
// 실행: node NBA_GM/web/tests/talk_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    previewLeague(777, 'real'); startGame(13, 777); UI.started = true;
    let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); for (let i = 0; i < 5; i++) stepOne();
    const T = G.teams[me()], bench = T.filter(p => p.mpg < 25).slice(0, 9);   /* 출전표 240분(6~10번째 24/22/18/14/12분) 벤치 5명 + 로테이션 밖 — 5명만이면 성격이 비슷한 해에 설명 후 반응이 한 종류로 겹친다(2026-12-19) */
    const mkMeet = p => { addMsg({ from: p.name, type: 'meeting', title: 't', body: '', opts: [{ k: 'talk', l: 'x' }, { k: 'coach', l: 'c' }], def: 'coach', data: { pid: p.id }, due: G.S.day + 5 }); return G.inbox.find(x => x.id === G.iid); };
    const snap = () => JSON.stringify({ T: T.map(p => [p.id, p.sal, p.years, p.ext, p.mpg, p.mood, p.mpgTarget]), pr: G.promises.length });
    // N04 의도 해석
    const cm = { topic: 'meeting', st: 'open', hid: {} }, ce = { topic: 'ext', st: 'open', hid: { yrs: 3 }, offer: null };
    const cases = [[cm, '왜 그렇게 생각해?', 'why'], [cm, '25분 20경기 약속하지', 'promise'], [cm, '조금만 기다려줘', 'wait'], [cm, '트레이드 원해?', 'trade'], [cm, '아무말', 'unclear'],
      [ce, '연봉 18 3년', 'offer'], [ce, '다른 팀 관심 있어?', 'market'], [ce, '20M 제시합니다', 'offer'], [ce, '시즌 끝나고 보자', 'later'], [{ topic: 'ext', st: 'tentative', hid: {} }, '좋아 확정', 'confirm']];
    const bad = cases.filter(([c, t, k]) => parseIntent(c, t).k !== k).map(x => x[1]);
    const pi = parseIntent(ce, '연봉 18 3년'); ok('N04', !bad.length && pi.sal === 18 && pi.yrs === 3, bad.join('/') || '10/10 해석');
    // N01 성격 차이 → 다른 반응
    const opens = bench.map(p => { const c = openTalk(mkMeet(p)); talkAct(c.id, { k: 'explain' }); return c; });
    const firsts = new Set(opens.map(c => c.turns[0].txt.split(' ')[0] + c.turns[0].txt.slice(-8))), seconds = new Set(opens.map(c => c.turns[2].txt.slice(-25)));
    ok('N01', firsts.size >= 2 && seconds.size >= 2, `면담 ${opens.length}건: 첫 반응 ${firsts.size}종, 설명 후 반응 ${seconds.size}종`);
    // N05 불법 조건 거절 + 확정 전 상태 불변
    const c5 = opens[0], s0 = snap(); const r5a = talkAct(c5.id, { k: 'promise', mpg: 48, games: 15 }), r5b = talkAct(c5.id, { k: 'promise', mpg: 20, games: 99 });
    const s1 = snap(); talkAct(c5.id, { k: 'promise', mpg: 34, games: 15 }); const tent = c5.st === 'tentative', s2 = snap();
    ok('N05a', !r5a.ok && !r5b.ok && s0 === s1 && tent && s1 === s2, `48분·99경기 거절, 합의 직전(tentative)에도 로스터·약속 불변`);
    // 약속 확정 → 로테이션 반영 → 이행 판정
    const p5 = findPlayer(c5.pid), mpg0 = p5.mpg; const r5c = talkAct(c5.id, { k: 'confirm' });
    ok('PROMISE_CMD', r5c.ok && G.promises.length === 1 && p5.mpgTarget === 34 && p5.mpg >= 30, `확정 후 배정 ${mpg0}→${p5.mpg}분`);
    // N06 같은 제안 반복 → 같은 답, 인내 감소, 수락 뒤집힘 없음
    const c6 = opens[1]; talkAct(c6.id, { k: 'promise', mpg: 8, games: 15 }); const a1 = c6.turns[c6.turns.length - 1].txt, pat1 = c6.pat, st1 = c6.st;
    talkAct(c6.id, { k: 'promise', mpg: 8, games: 15 }); const a2 = c6.turns[c6.turns.length - 1].txt;
    ok('N06', c6.pat < pat1 && c6.st !== 'tentative' && st1 !== 'tentative' && /같은 말씀|대화|실례|이만|됐습니다|연장전/.test(a2), `1차 "${a1.slice(0, 22)}…" → 반복 "${a2.slice(0, 22)}…", 인내 ${pat1}→${c6.pat}`);
    // N03 다회차 연장 협상: 수정·역제안
    const exP = T.filter(p => p.years <= 1 && !p.ext && p.est >= 60 && marketEst(p, G.year + 1).sal * 1.35 < extCap(p).sal).sort((a, b) => b.est - a.est)[0];   /* 연장 한도(베테랑: 현재 연봉·리그 평균의 140%) 안에서 합의할 수 있는 선수 */
    let r3 = 'no-candidate', N14 = 'no-candidate';
    if (exP) {
      addMsg({ from: '에이전트', type: 'ext', title: 'e', body: '', opts: [{ k: 'talk', l: 'x' }, { k: 'later', l: 'l' }], def: 'later', crit: true, data: { pid: exP.id }, due: G.S.day + 8 });
      const m3 = G.inbox.find(x => x.id === G.iid), c3 = openTalk(m3); const mn = P.MINSAL * price(G.year + 1);
      const rIll = talkAct(c3.id, { k: 'offer', sal: 999, yrs: 3 }), rIll2 = talkAct(c3.id, { k: 'offer', sal: 10, yrs: 7 });
      talkAct(c3.id, { k: 'priority' }); const hres = c3.hid.res; /* 테스트 전용: 숨은 값으로 현실적인 제안 범위 설정 */ talkAct(c3.id, { k: 'offer', sal: Math.max(mn, Math.round(hres * 8.6) / 10), yrs: c3.hid.yrs }); const ctr1 = c3.last && c3.last.sal;
      // N14 직렬화 왕복: 같은 다음 발언
      const json = JSON.stringify({ G, rng: RNG.s }); const nx = { k: 'offer', sal: Math.max(mn, Math.round(hres * 9.2) / 10), yrs: c3.hid.yrs };
      talkAct(c3.id, nx); const ansA = c3.turns.slice(-2).map(t => t.txt).join('|');
      const o = JSON.parse(json); G = o.G; RNG.s = o.rng; const c3b = G.convs.find(x => x.id === c3.id); talkAct(c3b.id, nx); const ansB = c3b.turns.slice(-2).map(t => t.txt).join('|');
      N14 = ansA === ansB ? '저장/복원 뒤 같은 다음 답' : 'DIFF ' + ansA + ' ## ' + ansB; ok('N14', ansA === ansB, N14);
      const ctr2 = c3b.last && c3b.last.sal; let rounds = c3b.round, done = false, ex = findPlayer(exP.id);
      for (let i = 0; i < 6 && c3b.st === 'open'; i++) talkAct(c3b.id, { k: 'offer', sal: Math.min(P.MAXSAL * price(G.year + 1), (c3b.last ? c3b.last.sal : ex.sal) + .05), yrs: c3b.hid.yrs });
      const ext0 = ex.ext; if (c3b.st === 'tentative') { talkAct(c3b.id, { k: 'confirm' }); done = !!ex.ext; }
      r3 = `불법 제안 거절 ${!rIll.ok && !rIll2.ok}, 역제안 ${ctr1}→${ctr2}, 확정 전 ext ${ext0 ? '있음' : '없음'}, 확정 후 ${done ? fmt(ex.ext.sal) + '×' + ex.ext.years + '년' : c3b.st}`;
      ok('N03', !rIll.ok && !rIll2.ok && ctr1 && ctr2 && ctr2 <= ctr1 && !ext0 && done, r3);
      const m3b = G.inbox.find(x => x.id === m3.id); ok('N05b', m3b.st === 'done' && /연장 합의/.test(m3b.res || ''), '확정 시 소식함 처리 완료: ' + m3b.res);
    }
    // 약속 이행 판정: 기간 진행
    const pr = G.promises[0], pp = findPlayer(pr.pid); while (G.phase === 'reg' && G.S.day < pr.until) stepOne(); checkPromises();
    ok('PROMISE_JUDGE', pr.st !== 'open', `${pr.games}경기 약속 판정: ${pr.st}${pr.avg != null ? ` (실제 ${pr.played}경기 ${pr.avg}분)` : ''} · 기억 ${memOf(pr.who).map(m => m.kind).join(',')}`);
    // 깨진 약속 판정 강제: 약속 걸고 mpgTarget 해제
    const q = G.teams[me()].find(p => p.mpg > 0 && p.mpg < 18 && !G.promises.some(x => x.pid === p.id && x.st === 'open'));
    if (q && 82 - G.S.day >= 10) { const c = openTalk(mkMeet(q)); talkAct(c.id, { k: 'promise', mpg: 34, games: 10 }); if (c.st === 'tentative') { talkAct(c.id, { k: 'confirm' }); q.mpgTarget = null; assignRoles(me());
      const pr2 = G.promises[G.promises.length - 1]; while (G.phase === 'reg' && G.S.day < pr2.until) stepOne(); checkPromises();
      const c2 = openTalk(mkMeet(q)); ok('BROKEN_MEMORY', pr2.st === 'broken' && /지켜지지 않았/.test(c2.turns[0].txt), `${pr2.st}, 다음 면담 첫마디에 언급: ${/지켜지지 않았/.test(c2.turns[0].txt)}`); }
      else ok('BROKEN_MEMORY', false, '34분 약속이 tentative가 안 됨: ' + c.turns.slice(-1)[0].txt); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
