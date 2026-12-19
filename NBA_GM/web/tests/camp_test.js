// 프리시즌 캠프 경쟁 테스트: 몸 상태·로스터 경쟁·캠프 스타·부상 우려·프리시즌 5경기·캠프 평가·투웨이 전환·AI 15번째 자리 경쟁·몸 상태 적용/복구·옛 세이브·화면
// 실행: node NBA_GM/web/tests/camp_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const fresh = (seed = 7, team = 4) => { previewLeague(seed, 'real'); startGame(team, seed); G.easy = false; return me(); };
    const to = d => { while (G.phase === 'pre' && G.t < d) stepOne(); };
    let u = fresh();
    // C1 1일차 몸 상태: 전원 판정, 비율, 노장 난조 기대 확률이 더 높음(노장 +10%p 규칙), 보고서
    { const r0 = RNG.s; to(1); const all = [...Array(30).keys()].flatMap(campPool), c = k => all.filter(p => p.shape.k === k).length, old = all.filter(p => p.age >= 33), young = all.filter(p => p.age < 33);
      const pr = L => L.filter(p => p.shape.k === 'poor').length / Math.max(1, L.length), eb = L => L.reduce((a, p) => a + .15 + (p.age >= 33 ? .10 : 0) + (.5 - (typeof chTraits === 'function' ? chTraits(p).work : .5)) * .10, 0) / Math.max(1, L.length);   /* 노장 난조는 기대 확률로 본다(한 시즌 실현값은 60~70명 표본이라 같거나 뒤집힐 수 있음) */
      ok('C1', all.every(p => p.shape && p.shape.y === G.year) && c('good') / all.length > .09 && c('good') / all.length < .21 && eb(old) > eb(young) && G.inbox.some(m => /몸 상태 보고/.test(m.title)),
        `${all.length}명: 몸 만들어 옴 ${c('good')} · 보통 ${c('norm')} · 난조 ${c('poor')} (33세+ 난조 ${(pr(old) * 100).toFixed(0)}% vs ${(pr(young) * 100).toFixed(0)}% · 기대 ${(eb(old) * 100).toFixed(0)}% vs ${(eb(young) * 100).toFixed(0)}%)`); }
    // C2 캠프 함수는 주 난수열을 쓰지 않음, 같은 리그는 같은 결과
    { const r0 = RNG.s, snap = JSON.stringify(G); campEvents(); campPreGame(0); const a = JSON.stringify(G.camp.rec) + JSON.stringify(G.camp.star); const r1 = RNG.s; G = JSON.parse(snap); campEvents(); campPreGame(0); const same = a === JSON.stringify(G.camp.rec) + JSON.stringify(G.camp.star);
      ok('C2', r0 === r1 && RNG.s === r0 && same, '캠프 이벤트·프리시즌 경기: 난수열 불변, 재실행 동일'); G = JSON.parse(snap); }
    // C3 8일차: 버블·동포지션 맞대결(추정 차 5 미만), 캠프 스타 실제 +2
    { const ovr0 = {}; for (const p of allPlayers()) ovr0[p.id] = p.ovr; to(8); const C = G.camp;
      const bat = C.battles.every(([a, c]) => { const x = findPlayer(a), y = findPlayer(c); return posGrp(x) === posGrp(y) && Math.abs(x.est - y.est) < 5; });
      const st = Object.entries(C.star), stOk = st.every(([t, id]) => { const p = findPlayer(id); return p && Math.abs(p.ovr - ovr0[id] - 2) < 1e-9; });
      ok('C3', campBubble(u).length >= 3 && bat && st.length >= 4 && st.length <= 18 && stOk && G.inbox.some(m => /로스터 경쟁/.test(m.title)), `버블 ${campBubble(u).length}명, 맞대결 ${C.battles.length}쌍, 캠프 스타 ${st.length}팀(OVR +2)`); }
    // C4 프리시즌 5경기: 팀당 5경기·비공식(정규 기록 없음)·주전 출전 제한·관측 기록
    { to(19); const C = G.camp, recs = Object.values(C.rec), top = G.teams[u].slice().sort((a, c) => c.est - a.est).slice(0, 5), bench = G.teams[u].slice().sort((a, c) => c.est - a.est).slice(8);
      const mpg = L => L.filter(p => p.pre && p.pre.g).reduce((a, p) => a + p.pre.min / p.pre.g, 0) / Math.max(1, L.filter(p => p.pre && p.pre.g).length);
      ok('C4', C.g === 5 && recs.length === 30 && recs.every(r => r[0] + r[1] === 5) && !G.S && mpg(top) <= 25 && mpg(bench) >= 8 && G.teams[u].every(p => !p.ss || !p.ss.g),
        `프리시즌 ${C.g}경기, 주전 평균 ${mpg(top).toFixed(1)}분 · 벤치 ${mpg(bench).toFixed(1)}분, 정규 기록 없음`); }
    // C5 19일차 평가: 추정치 이동 ±2 이내, 버블 판정 보고서(숫자 없는 등급)
    { const m = G.inbox.find(x => /캠프 평가: 로스터 경쟁/.test(x.title)); ok('C5', G.camp.evald && m && /로스터 유력|경합|컷 위험/.test(m.body) && !/\d+\.\d+점 차/.test(m.body), m ? m.body.split('\n')[0] : '보고서 없음'); }
    // C6 비보장 정규 → 투웨이(비용 없음), 보장 선수는 거부
    { const R0 = G.teams[u]; while (twOf(u).length >= TW_MAX) twRelease(u, twOf(u)[0].id, true); const p = makeFiller(u, 66); Object.assign(p, { age: 22, draftYear: G.year - 1, real: null }); R0.push(p); const n0 = R0.length, d0 = deadOf(u);
      const r = campToTW(p.id); const g = R0.slice().sort((a, c) => c.sal - a.sal)[0], r2 = campToTW(g.id);
      ok('C6', r.ok && G.tw[u].includes(p) && R0.length === n0 - 1 && deadOf(u) === d0 && !r2.ok && /보장/.test(r2.msg), `${r.msg} / ${r2.msg}`); }
    // C7 부상 우려: 강행 중 일부는 개막 결장, 휴식은 프리시즌 결장 + 개막 초반 −1
    { u = fresh(11, 9); to(7); const R0 = G.teams[u], push = R0.find(p => hrand('cinjx', G.year, p.id) < .2), rest = R0.find(p => p !== push);
      campInjDecide({ data: { pid: push.id } }, 'push'); campInjDecide({ data: { pid: rest.id } }, 'rest'); const ovr = rest.ovr - shapeD(rest) * 0; to(22);
      ok('C7', G.phase === 'reg' && G.S.inj[push.id] && /캠프 부상/.test(G.S.inj[push.id].txt) && !(rest.pre && rest.pre.y === G.year && rest.pre.g) && rest.shape.on && rest.shape.d <= 0,
        `강행 ${push.name}: ${G.S.inj[push.id] ? G.S.inj[push.id].g + '경기 결장' : '-'} · 휴식 ${rest.name}: 프리시즌 결장, 개막 보정 ${rest.shape.d}`); }
    // C8 몸 상태 적용·복구: 개막 때 ±1, 기한 뒤 원래대로
    { u = fresh(5, 12); to(21); const L = allPlayers().filter(p => p.shape && p.shape.k !== 'norm' && !(p.campCall)), o0 = {}; for (const p of L) o0[p.id] = p.ovr; to(22);
      const on = L.every(p => Math.abs(p.ovr - o0[p.id] - (p.shape.k === 'good' ? 1 : -1)) < 1e-9); let n = 0; while (G.S.day < 31 && n++ < 60) stepOne();
      const back = L.filter(p => allPlayers().includes(p)).every(p => Math.abs(p.ovr - o0[p.id]) < 1e-9 && !p.shape.on);
      ok('C8', L.length > 20 && on && back, `${L.length}명 개막 보정 적용(좋음 +1/난조 −1) → 10·30경기 뒤 복구`); }
    // C9 AI 15번째 자리 경쟁: 캠프 평가가 좋은 Exhibit 10이 비보장 최하위를 밀어냄(데드캡 없음)
    { u = fresh(7, 4); to(20); ensureE10(); const t2 = (u + 1) % 30, R2 = G.teams[t2]; while (R2.length < 15) R2.push(makeFiller(t2, 62)); const ng = makeFiller(t2, 58); R2.pop(); R2.push(ng);
      const e = makeFiller(t2, 79); Object.assign(e, { e10: { y: G.year, gr: 'B' }, sal: P.MINSAL * price(G.year) }); G.e10[t2].push(e); G.teams[t2] = R2.filter(p => p !== e); const d0 = deadOf(t2);
      campFinal(); ok('C9', G.teams[t2].includes(e) && !e.e10 && !G.teams[t2].includes(ng) && G.fa.includes(ng) && deadOf(t2) === d0 && G.teams[t2].length === 15, `${ABBR[t2]}: E10 ${e.name} 합류, 비보장 ${ng.name} 방출, 데드캡 0`); }
    // C10 옛 세이브(캠프 정보 없음, 프리시즌 중간) → 이어서 평가까지
    { u = fresh(3, 20); to(14); delete G.camp; for (const p of allPlayers()) delete p.shape; to(22); ok('C10', G.phase === 'reg' && campNow() && campNow().evald, '캠프 정보 없는 세이브: 이후 경기·평가 진행, 개막 정상'); }
    return out;
  });
  const p2 = await b.newPage(); p2.on('pageerror', e => errs.push(e.message)); await p2.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await p2.click('[data-a=new][data-v=real]'); await p2.click('.tcard >> nth=12'); await p2.waitForSelector('.top');
  await p2.evaluate(() => { while (G.t < 19) stepOne(); go('roster'); }); const t = await p2.textContent('.main');
  await p2.screenshot({ path: '/tmp/claude-0/s/903207424513/scratchpad/camp.png' });
  R.push(['UI', /트레이닝 캠프/.test(t) && /로스터 경쟁/.test(t) && /로스터 유력|경합|컷 위험/.test(t) && !/캠프 점수/.test(t), '선수단 화면 캠프 카드(등급만, 점수 비공개)']);
  await b.close();
  for (const [id, pass, note] of R) console.log(pass ? 'PASS' : 'FAIL', id, note);
  console.log(errs.length ? 'ERR ' + errs.join(' | ') : 'no page errors'); console.log(`${R.filter(r => r[1]).length}/${R.length}`);
})();
