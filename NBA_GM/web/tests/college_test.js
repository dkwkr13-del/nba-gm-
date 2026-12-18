// 대학·해외 리그 테스트(college.js · oleague.js): 결정성·주 난수 불변 · 대학 시즌(경기 수·점수·76팀 토너먼트·이변 비율 실제 수준) · 후보 기록 = 경기 평균 · 소식
//   · 해외 9개 리그(실제 경기 수·점수·플레이오프가 드래프트 전에 끝남) · 스태시 선수 시즌 평균 = 스태시 보고 득점 · 화면 · 저장 크기
// 실행: node NBA_GM/web/tests/college_test.js [시드=7]   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
const SEED = +(process.argv[2] || 7);
(async () => {
  const b = await chromium.launch(), errs = []; const pg = await b.newPage(); pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate((SEED) => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']), NW = [], s0 = say;
    say = function (t, ...a) { if (/NCAA|AP|컨퍼런스|셀렉션|파이널 포|🔥|🏆|🌍|🏫/.test(t)) NW.push(t); return s0(t, ...a); };
    previewLeague(SEED, 'real'); startGame(4, SEED); G.easy = true;
    const sz0 = JSON.stringify(G).length; let n = 0; while (G.phase !== 'reg' && n++ < 200) stepOne();
    // C1 결정성·주 난수 불변: 같은 시즌을 두 번 지어도 같고, 짓는 동안 RNG를 쓰지 않는다
    { const r0 = RNG.s; CLS = null; const A = clSeason(); CLS = null; const B = clSeason(); const h = C => C.G.map(g => g.sa + ':' + g.sb).join(',') + '|' + C.champ;
      for (const k in OLS) delete OLS[k]; const o1 = Object.keys(OL_L).map(k => olSeason(k).champ).join(','); for (const k in OLS) delete OLS[k]; const o2 = Object.keys(OL_L).map(k => olSeason(k).champ).join(',');
      ok('C1', h(A) === h(B) && o1 === o2 && RNG.s === r0, `대학·해외 시즌 두 번 지어도 동일 · 주 난수 ${RNG.s === r0 ? '불변' : '변함'}`); }
    // C2 대학 시즌 구조: 경기 수·평균 점수·76팀(오프닝 라운드 12경기)·64강 32경기·우승 1팀
    { const C = clSeason(), { T } = clTeams(), st = C.stand(99), gp = T.map(t => st.W[t.i] + st.L[t.i]), reg = C.G.filter(g => g.k !== 'ncaa'), avg = reg.reduce((a, g) => a + g.sa + g.sb, 0) / reg.length / 2;
      const field = new Set(C.seedOf.keys());
      ok('C2', T.length >= 150 && Math.min(...gp) >= 27 && Math.max(...gp) <= 41 && avg >= 66 && avg <= 79 && field.size === 76 && C.rounds.or.length === 12 && C.rounds.r64.length === 32 && C.rounds.f.length === 1 && C.champ != null,
        `${T.length}개 팀 · 팀당 ${Math.min(...gp)}~${Math.max(...gp)}경기(실제 30~40) · 평균 ${avg.toFixed(1)}점(실제 약 72) · 출전 ${field.size}팀 · 오프닝 ${C.rounds.or.length}경기 · 64강 ${C.rounds.r64.length}경기`); }
    // C3 토너먼트가 실제 수준: 50시즌 평균 64강 이변(12번 시드 승률 약 35%, 16번 1~2%), 파이널 포의 1번 시드 수, 무패 정규시즌 드묾
    { const up = {}, cnt = {}; let ones = 0, unb = 0; const cls = G.scout, { T } = clTeams();
      for (let y = 20; y < 70; y++) { const C = clSeason(y, cls), st = C.stand(67);
        for (const g of C.rounds.r64) { const sa = C.seedOf.get(g.a)[1], sb = C.seedOf.get(g.b)[1], lo = Math.max(sa, sb), w = g.sa > g.sb ? sa : sb; cnt[lo] = (cnt[lo] || 0) + 1; up[lo] = (up[lo] || 0) + (w === lo ? 1 : 0); }
        ones += C.rounds.ff.flatMap(g => [g.a, g.b]).filter(t => C.seedOf.get(t)[1] === 1).length; unb += T.filter(t => st.L[t.i] === 0 && st.W[t.i] > 20).length; }
      const r = s => up[s] / cnt[s]; CLP = null;
      ok('C3', r(16) <= .07 && r(15) <= .15 && r(12) >= .18 && r(12) <= .5 && r(9) >= .33 && r(9) <= .62 && ones / 50 >= .8 && ones / 50 <= 2.3 && unb / 50 <= .5,
        `64강 하위 시드 승률 9번 ${(r(9) * 100).toFixed(0)}% · 12번 ${(r(12) * 100).toFixed(0)}%(실제 약 35%) · 13번 ${(r(13) * 100).toFixed(0)}% · 15번 ${(r(15) * 100).toFixed(0)}% · 16번 ${(r(16) * 100).toFixed(0)}%(실제 1~2%) · 파이널 포 1번 시드 ${(ones / 50).toFixed(2)}팀(실제 약 1.5) · 무패 ${(unb / 50).toFixed(2)}팀/시즌`); }
    while (G.S.day < 20) stepOne();
    // C11 스카우트 직관: 시즌 중 파견은 후보의 다음 경기 직관 → 경기 다음 날 보고, 그 경기에 뛴 양 팀 후보 모두 관찰 1회, 주 난수 불변
    { ensureScoutTraits(); const sc = G.scouts, tg = G.scout.filter(p => pstKind(p) === '대학').sort((a, c) => c.board - a.board).find(p => { const g = scoutGame(p); return g && g.ids.length >= 2; }), r0 = RNG.s;
      const m = requestObs(sc[0].id, tg.id), r1 = RNG.s, q = G.sreq.find(x => x.pid === tg.id), ids = q && q.gm ? q.gm.ids : [], b0 = ids.map(i => (G.sobs[i] && G.sobs[i][sc[0].id]) || 0), wait = q ? q.due - G.clock : 0;
      for (let i = 0; i < 12; i++) stepOne(); const b1 = ids.map(i => (G.sobs[i] && G.sobs[i][sc[0].id]) || 0), msg = G.inbox.find(x => /^직관 보고/.test(x.title));
      ok('C11', r1 === r0 && m.ok && /직관/.test(m.msg) && ids.length >= 2 && wait >= 3 && wait <= 10 && b1.every((v, i) => v === b0[i] + 1) && msg && /같은 경기에서 본 후보/.test(msg.body) && !/ovr|확률/i.test(msg.body), `${m.msg} · ${wait}일 뒤 보고 · 관찰 ${ids.length}명 +1 · 파견 때 주 난수 ${r1 === r0 ? '불변' : '변함'}`); }
    while (G.S.day < 40) stepOne();
    // C4 대학 후보 기록 = 지금까지 출전한 경기들의 평균, 주 난수 불변
    { const r0 = RNG.s, col = G.scout.filter(p => pstKind(p) === '대학'); let bad = 0, chk = 0;
      for (const p of col.slice(0, 40)) { const L = pstLine(p), GL = clGames(p).filter(e => e.d <= clDay()); if (!L || !GL.length) { bad++; continue; } chk++; const av = GL.reduce((a, e) => a + e.pts, 0) / GL.length; if (Math.abs(av - L.pts) > .06 || L.g !== GL.length) bad++; }
      ok('C4', chk >= 35 && !bad && RNG.s === r0, `40일째 대학 후보 ${chk}명 기록 = 경기 평균(어긋남 ${bad}) · 주 난수 ${RNG.s === r0 ? '불변' : '변함'}`); }
    // C5 해외 후보도 경기 기록(국내 리그 평균 · 유로리그 따로)
    { const ov = G.scout.filter(p => pstKind(p) === '해외'), L = ov.map(p => pstLine(p)).filter(Boolean), withC = L.filter(x => x.club && x.ol), avgM = L.reduce((a, x) => a + x.mpg, 0) / L.length;
      ok('C5', ov.length && withC.length >= ov.length * .8 && avgM >= 8 && avgM <= 26 && withC.every(x => x.g === x.ol.dom.g), `해외 후보 ${ov.length}명 중 구단 경기 기록 ${withC.length}명 · 평균 ${avgM.toFixed(1)}분`); }
    n = 0; while (G.phase !== 'draft' && n++ < 2000) stepOne();
    // C6 해외 리그: 실제 경기 수 · 점수 · 결승이 드래프트(6월 25일) 전에 끝남 · 우승 소식
    { const want = { EL: 38, ACB: 34, LNB: 30, BBL: 34, LBA: 30, ABA: 30, NBL: 33, BJ: 60, CBA: 42 }, bad = [];
      for (const k of Object.keys(OL_L)) { const S = olSeason(k), T = olStand(S, 999), reg = S.games.filter(g => g.rd === 'reg'), avg = reg.reduce((a, g) => a + g.sa + g.sb, 0) / reg.length / 2;
        if (!T.every(x => x.w + x.l === want[k]) || avg < 76 || avg > 104 || S.end > 266 || S.champ == null) bad.push(`${k} ${T[0].w + T[0].l}경기 ${avg.toFixed(0)}점 끝 ${S.end}`); }
      const ch = NW.filter(t => /^🏆 .*(유로리그|ACB|LNB|BBL|LBA|ABA|NBL|B리그|CBA).*우승/.test(t)).length;
      ok('C6', !bad.length && ch >= 8, `9개 리그 경기 수·점수·결승 일정 ${bad.length ? bad.join(' / ') : '정상'} · 해외 우승 소식 ${ch}건`); }
    // C7 대학 소식: 개막·AP·셀렉션·파이널 포·우승, 지나치게 많지 않음
    { const c = NW.filter(t => !/🌍|🏫|유로리그|ACB|LNB|BBL|LBA|ABA|NBL|B리그|CBA/.test(t)), has = re => c.some(t => re.test(t));
      ok('C7', has(/NCAA 우승/) && has(/셀렉션/) && has(/파이널 포/) && c.length >= 8 && c.length <= 60, `대학 소식 ${c.length}건 · 우승·셀렉션·파이널 포 포함`); }
    // C8 스태시 선수 시즌 기록 평균 = 스태시 보고 득점(stashProj, 시즌 끝 보고와 같은 값)
    { const P = G.teams[G.user].slice(0, 6), Y = G.year; let bad = 0, chk = 0; const keep = P.map(p => [p.stash, p.stashOf]);
      P.forEach((p, i) => { p.stash = { y: Y, rec: [], exp: Y + 3 }; p.stashOf = G.user; p.olc = null; });
      for (const p of P) { const pr = stashProj(p, Y), L = olLine(p, 999); if (pr.inj) continue; chk++; const all = L.gs, av = all.reduce((a, e) => a + e.pts, 0) / all.length; if (!all.length || Math.abs(av - pr.ppg) > .06) bad++; }
      P.forEach((p, i) => { p.stash = keep[i][0]; p.stashOf = keep[i][1]; delete p.olc; }); for (const k in (OLS.memo || {})) delete OLS.memo[k];
      ok('C8', chk >= 3 && !bad, `스태시 ${chk}명 시즌 평균 득점 = 보고 득점(어긋남 ${bad})`); }
    // C9 화면: 대학 리그·해외 리그 탭과 후보 카드, 숨은 값 없음
    { const strip = h => h.replace(/class="[^"]*"/g, '').replace(/data-[a-z]+="[^"]*"/g, ''); const hc = clPage(), ho = olPage(), col = G.draft.cls.find(p => pstKind(p) === '대학'), hp = prospectModal(col.id);
      ok('C9', /AP/.test(hc) && /토너먼트|64강|파이널/.test(hc) && /순위/.test(ho) && /최근|상대/.test(hp) && ![hc, ho, hp].some(h => /ovr|실제 능력치|확률/i.test(strip(h))), `대학 ${hc.length}자 · 해외 ${ho.length}자 · 후보 카드 경기 기록`); }
    // C12 이적 포털: 다음 클래스(7월)에서 상급생·복귀 선수 일부가 학교를 옮기고 소식, 1학년·실존 유망주는 그대로, 옮긴 선수는 새 학교 경기 기록
    { const d = G.draft; careerDraftStart(); while (d.i < 60) aiPickAt(d.i); draftFinish(); let k = 0; while (G.phase !== 'pre' && k++ < 400) stepOne();
      const col = (G.scout || []).filter(p => pstKind(p) === '대학'), mv = col.filter(p => p.clFrom), fr = col.filter(p => p.age < 20 && !p.eeBack && p.clFrom), nw = NW.find(t => /이적 포털/.test(t));
      const sh = mv.length / Math.max(1, col.filter(p => p.age >= 20 || p.eeBack).length), stay = mv.every(p => clTeamOf(p) === p.cl && clName(p.cl) !== p.clFrom);
      ok('C12', col.length > 80 && sh >= .15 && sh <= .55 && !fr.length && nw && stay, `다음 클래스 대학 후보 ${col.length}명 중 이적 ${mv.length}명(상급생·복귀 선수의 ${(sh * 100).toFixed(0)}%) · 1학년 이적 ${fr.length} · 소식 "${(nw || '').slice(0, 50)}…"`); }
    // C10 저장 크기: 시즌 동안 늘어난 대학·해외 저장 데이터가 작다
    { const add = JSON.stringify({ a: G.clHist || [], b: G.olHist || [], c: G.clD || null, d: G.olD || null }).length; ok('C10', add < 20000, `대학·해외 저장 데이터 ${add}바이트`); }
    say = s0; return { out, sz0 };
  }, SEED);
  let fail = 0; for (const [id, pass, note] of R.out) { if (!pass) fail++; console.log(`${pass ? 'PASS' : 'FAIL'} ${id} ${note}`); }
  console.log('page errors:', errs.length ? errs.slice(0, 3).join(' | ') : 'none');
  console.log(`college: pass=${R.out.length - fail} fail=${fail}`); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
