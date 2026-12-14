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
        if (z.c === 1) { const p = P(z.k, z.i), th = (z.x & 3) === 0; p.fga++; if (th) p.tpa++; if (z.x & 4) { p.fgm++; if (th) p.tpm++; p.pts += th ? 3 : 2; if (z.y & 31) P(z.k, (z.y & 31) - 1).ast++; } else if (z.y & 31) P(1 - z.k, (z.y & 31) - 1).blk++; }   /* y의 32 = 슛 시계 막판 표시 */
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
    ok('L5', /재생을 누르면/.test(h0) && !/gc-box/.test(h0) && /<svg viewBox="0 0 94 54"/.test(h1) && h1.includes(`>${mid.sc[0]}<`) && !/gc-box/.test(h1) && /경기 끝/.test(h2) && /gc-box/.test(h2) && /중계로 보기/.test((UI.modal = { t: 'box', v: g.day }, boxModal(g.day))) && UI.modal && lvState(g, E.length).sc[0] === g.ph && lvState(g, E.length).sc[1] === g.pa,
      `중간 ${mid.sc[1]}-${mid.sc[0]} · 끝 ${lvState(g, E.length).sc[1]}-${lvState(g, E.length).sc[0]} = 실제 ${g.pa}-${g.ph}`);
    // L6 직접 지휘 쿼터 끝 화면에 그 쿼터 중계가 나온다(우리 경기만 기록)
    const u = me(); let C = null; for (let d = 0; d < 6 && !C; d++) { const z = (S.sched[S.day] || []).find(([h, a]) => h === u || a === u); if (z) { C = coBegin('reg', S, z[0], z[1], {}); } else stepOne(); }
    const v = C ? coView(0) : null, hc = C ? coModal() : ''; if (C) COP = null;
    ok('L6', v && v.ev && /1쿼터 중계/.test(hc), `쿼터 끝 기록 ${v && v.ev ? v.ev.e.length / 4 : 0}개 사건`);
    // R1 리플레이: 하이라이트·선수별 거르기는 조건에 맞는 장면만, 재생은 그 장면만 차례로 밟는다
    const g2 = G.userLog.filter(x => x.ev).slice(-1)[0], E2 = lvEvents(g2); UI.modal = { t: 'box', v: g2.day, qs: 0, lv: { c: 0, play: true, sp: 1, f: 'hl' } }; const st = UI.modal.lv, K = lvKeep(g2, st);
    const steps = []; for (let i = 0; i < 6; i++) { const nx = K.find(j => j >= st.c); st.c = nx == null ? E2.length : nx + 1; steps.push(st.c - 1); }
    const hlOK = K.length > 5 && K.every(j => lvHl(E2, j)) && steps.every((j, i) => j === K[i]);
    const pl = g2.bh.slice().sort((x, y) => y.pts - x.pts)[0], pi = g2.ev.p[0].indexOf(pl.id); st.f = '0:' + pi; const KP = lvKeep(g2, st);
    const ptsP = KP.reduce((s2, j) => s2 + (E2[j].k === 0 && E2[j].i === pi ? lvPts(E2[j]) : 0), 0);
    ok('R1', hlOK && ptsP === pl.pts && KP.every(j => lvWho(E2[j], 0, pi)), `하이라이트 ${K.length}장면 · ${pl.n} 장면 ${KP.length}개(득점 합 ${ptsP} = 박스 ${pl.pts})`);
    // R2 쿼터 건너뛰기: 그 쿼터 첫 장면으로, 쿼터 표도 맞춤
    st.f = null; lvCtl('q2'); const fq = E2[st.c], prev = E2[st.c - 1];
    ok('R2', lvQ(fq.t) === 2 && lvQ(prev.t) === 1 && UI.modal.qs === 2, `3쿼터 시작 ${LV_QN[lvQ(fq.t)]} ${lvClock(fq.t)} · 끝난 쿼터 ${UI.modal.qs}`);
    // R3 명경기 보관: 다시 보기 목록에 나오고, 정규시즌 기록이 지워져도 보관본은 남아 그대로 재생된다
    const r1 = rpToggle(g2), card1 = rpListCard(), rp = G.replays[0]; G.userLog.forEach(x => x.ev = null); const card2 = rpListCard(); UI.modal = { t: 'box', v: 'r0', qs: 0, lv: { c: 0, play: false, sp: 1 } };
    const hb = boxModal('r0'), Er = lvEvents(lvFind('r0')); lvCtl('end'); const endS = lvState(lvFind('r0'), Er.length).sc, again = rpToggle(g2);
    ok('R3', r1.ok && rp.rp && /명경기 보관함/.test(card1) && card1.includes(rp.rp) && card2.includes(rp.rp) && hb.includes(esc(rp.rp)) && endS[0] === g2.ph && endS[1] === g2.pa && /중계 기록이 없는/.test(again.msg) === false,
      `보관 '${rp.rp}' · 원본 기록 지운 뒤에도 재생 ${endS[1]}-${endS[0]} · 다시 누르면 빼기 ${again.msg}`);
    // R4 보관함 한도
    // L7 화면 다듬기(2026-12-14): 자유투 몇 번째 구·파울 당한 선수 문장, 공격 방향 글자는 코트 밖(아래)·공격하는 골대 쪽 화살표, 중계 중 위쪽 큰 점수판 숨김(점수 두 개가 어긋나지 않게), 재생 틱은 바뀌는 부분(lvLive)만
    { G.replays = [rp]; const g3 = rp, E3 = lvEvents(g3), ftR = E3.filter(z => z.c === 2), fnOK = ftR.every(z => z.fn >= 1 && z.fn <= z.ft && z.ft <= 3), fo = E3.filter(z => z.c === 5 && z.x), fdOK = fo.length > 0 && fo.every(z => z.fd >= 0);
      const t2 = ftR.find(z => z.ft === 2), txF = t2 ? lvText(g3, t2) : '', a1 = fo.find(z => z.x === 2), txA = a1 ? lvText(g3, a1) : '', sv = lvCourt(g3, E3, E3.length);
      const lab = /<text x="\.5" y="53"[^>]*>← \w+ 공격<\/text>/.test(sv) && /y="53"[^>]*text-anchor="end">\w+ 공격 →<\/text>/.test(sv);
      UI.modal = { t: 'box', v: 'r0', qs: 0, lv: { c: 40, play: false, sp: 1 } }; lvSync(lvFind('r0'), UI.modal.lv); const hm = boxModal('r0'); UI.modal.lv.c = E3.length; lvSync(lvFind('r0'), UI.modal.lv); const he = boxModal('r0');
      const live1 = lvLive(lvFind('r0'), { c: 40, sp: 1 }), board = s2 => (s2.match(/class="bignum/g) || []).length;
      ok('L7', fnOK && fdOK && /자유투 [12]\/2 (성공|실패)/.test(txF) && (!a1 || / 파울 → .+ 앤드원, 자유투 1개/.test(txA)) && lab && board(hm) === 2 && board(he) === 4 && /id="lvLive"/.test(live1) && !/lvctl/.test(live1) && /class="mt-8 small lvpbp"/.test(hm),
        `자유투 ${ftR.length}개 번호 ${fnOK} · 파울 ${fo.length}개 대상 ${fdOK} · 예: '${txF.replace(/<[^>]+>/g, '')}' / '${txA.replace(/<[^>]+>/g, '')}' · 코트 글자 ${lab} · 점수판 중계 중 ${board(hm)}개·끝 ${board(he)}개`); }
    G.replays = []; const fake = Object.assign({}, g2, { ev: rp.ev }); let last; for (let i = 0; i < RP_MAX + 1; i++) last = rpToggle(Object.assign({}, fake, { day: 100 + i }));
    ok('R4', G.replays.length === RP_MAX && !last.ok, `보관 ${G.replays.length}경기 · 넘치면 '${last.msg}'`);
    return out;
  });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (!c) f++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); f++; } await b.close(); process.exit(f ? 1 : 0);
})();
