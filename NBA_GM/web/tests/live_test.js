// 실시간 경기 보기(중계) 테스트 (engine.js pxGame 사건 기록, live.js 풀기·화면, app.js 경기센터·자동 중계, ingame.js 쿼터 중계)
// 실행: node NBA_GM/web/tests/live_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const S = G.S, N = 300, key = r => JSON.stringify({ ph: r.ph, pa: r.pa, L: r.L, q: r.q, wp: r.wp });
    // L1 기록을 켜도 결과·승리 확률·박스가 똑같다(난수를 더 쓰지 않는다)
    let same = 0, bad = [], sizes = [], qok = 0, otN = 0;
    for (let k = 0; k < N; k++) { const h = k % 30, a = (k * 11 + 5) % 30 === h ? (h + 1) % 30 : (k * 11 + 5) % 30, c0 = { seed: 5000 + k * 7, fo: null, e: 2.3, pace: 0, cl: [0, 0], m0: 1 };
      const r0 = pxGame(S, h, a, c0), r1 = pxGame(S, h, a, Object.assign({}, c0, { pbp: true })); if (key(r0) === key(r1) && !r0.ev && r1.ev) same++;
      // L2 사건 기록만으로 박스 기록·쿼터 점수를 그대로 다시 만든다
      const E = lvDecode(r1.ev), B = [{}, {}], F = ['pts', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'reb', 'orb', 'ast', 'stl', 'blk', 'tov', 'pf'], Q = [[], []];
      const P = (k2, i) => { const id = r1.ev.p[k2][i]; return B[k2][id] = B[k2][id] || Object.fromEntries(F.map(f => [f, 0])); };
      for (const z of E) { const qi = lvQ(z.t), pt = lvPts(z); if (pt) Q[z.k][qi] = (Q[z.k][qi] || 0) + pt;
        if (z.c === 1) { const p = P(z.k, z.i), th = (z.x & 3) === 0; p.fga++; if (th) p.tpa++; if (z.x & 4) { p.fgm++; if (th) p.tpm++; p.pts += th ? 3 : 2; if (z.y) P(z.k, z.y - 1).ast++; } else if (z.y) P(1 - z.k, z.y - 1).blk++; }
        else if (z.c === 2) { const p = P(z.k, z.i); p.fta++; if (z.x) { p.ftm++; p.pts++; } } else if (z.c === 3) { if (z.i >= 0) { const p = P(z.k, z.i); p.reb++; if (z.x) p.orb++; } }
        else if (z.c === 4) { P(z.k, z.i).tov++; if (z.x) P(1 - z.k, z.x - 1).stl++; } else if (z.c === 5) P(z.k, z.i).pf++; }
      let mis = 0; r1.L.forEach((L, k2) => L.forEach(z => { const e = B[k2][z.id] || Object.fromEntries(F.map(f => [f, 0])); for (const f of F) { if (f === 'pf' && z.fo) continue; if ((e[f] || 0) !== (z[f] || 0)) { mis++; if (bad.length < 4) bad.push(`${k}:${z.n}:${f} ${e[f]}≠${z[f]}`); } } }));
      const qq = [r1.q.h.concat(r1.q.oh || []), r1.q.a.concat(r1.q.oa || [])]; if (r1.ot) otN++;
      if (!mis && [0, 1].every(k2 => qq[k2].every((v, i) => v === (Q[k2][i] || 0)))) qok++; else if (!mis && bad.length < 4) bad.push(`${k}: 쿼터 ${JSON.stringify(qq)} vs ${JSON.stringify(Q)}`);
      sizes.push(JSON.stringify(r1.ev).length); }
    ok('L1', same === N, `기록 켜도 같은 결과 ${same}/${N}`);
    ok('L2', qok === N, `사건으로 다시 만든 박스·쿼터 점수 일치 ${qok}/${N} (연장 ${otN}경기)${bad.length ? ' · ' + bad.join(' / ') : ''}`);
    sizes.sort((x, y) => x - y); ok('L3', sizes[N - 1] < 5000, `한 경기 기록 크기 중앙 ${sizes[N >> 1]}자 · 최대 ${sizes[N - 1]}자`);
    // L4 시즌 결과가 기록 유무와 무관(우리 경기만 기록) — 같은 시드로 25일 진행 비교, 최근 경기만 기록 유지
    const run = off => { previewLeague(9, 'real'); startGame(6, 9); G.easy = true; let m = 0; while (G.phase !== 'reg' && m++ < 400) stepOne();
      const orig = pxGame; if (off) pxGame = (S2, h, a, c) => orig(S2, h, a, Object.assign({}, c, { pbp: false }));
      try { for (let d = 0; d < 25; d++) stepOne(); } finally { pxGame = orig; } return { rec: JSON.stringify(G.S.rec), ul: JSON.stringify(G.userLog.map(g => [g.ph, g.pa, g.bh])), ev: G.userLog.filter(g => g.ev).length, n: G.userLog.length }; };
    const Bf = run(true), A = run(false);
    ok('L4', A.rec === Bf.rec && A.ul === Bf.ul && A.ev === Math.min(LV_KEEP, A.n) && Bf.ev === 0, `순위·우리 경기 같음 ${A.rec === Bf.rec && A.ul === Bf.ul} · 기록 남은 경기 ${A.ev}/${A.n} (최근 ${LV_KEEP}경기)`);
    // L5 경기센터 중계 화면: 열기·재생 단계·끝, 쿼터 표와 맞춤, 박스는 끝나야 나온다
    const g = G.userLog[G.userLog.length - 1]; UI.modal = { t: 'box', v: g.day, qs: 0, lv: { c: 0, play: false, sp: 1 } }; let h0 = boxModal(g.day);
    const E = lvEvents(g); UI.modal.lv.c = Math.floor(E.length / 2); lvSync(g, UI.modal.lv); const h1 = boxModal(g.day), mid = lvState(g, UI.modal.lv.c);
    UI.modal.lv.c = E.length; lvSync(g, UI.modal.lv); const h2 = boxModal(g.day);
    ok('L5', /재생을 누르면/.test(h0) && !/gc-box/.test(h0) && /<svg viewBox="0 0 94 50"/.test(h1) && h1.includes(`>${mid.sc[0]}<`) && !/gc-box/.test(h1) && /경기 끝/.test(h2) && /gc-box/.test(h2) && /중계로 보기/.test((UI.modal = { t: 'box', v: g.day }, boxModal(g.day))) && UI.modal && lvState(g, E.length).sc[0] === g.ph && lvState(g, E.length).sc[1] === g.pa,
      `중간 ${mid.sc[1]}-${mid.sc[0]} · 끝 ${lvState(g, E.length).sc[1]}-${lvState(g, E.length).sc[0]} = 실제 ${g.pa}-${g.ph}`);
    // L6 직접 지휘 쿼터 끝 화면에 그 쿼터 중계가 나온다(우리 경기만 기록)
    const u = me(); let C = null; for (let d = 0; d < 6 && !C; d++) { const z = (S.sched[S.day] || []).find(([h, a]) => h === u || a === u); if (z) { C = coBegin('reg', S, z[0], z[1], {}); } else stepOne(); }
    const v = C ? coView(0) : null, hc = C ? coModal() : ''; if (C) COP = null;
    ok('L6', v && v.ev && /1쿼터 중계/.test(hc), `쿼터 끝 기록 ${v && v.ev ? v.ev.e.length / 4 : 0}개 사건`);
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); f++; } await b.close(); process.exit(f ? 1 : 0);
})();
