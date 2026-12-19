// 선수 성장·쇠퇴·은퇴 테스트 (engine.js driftExp·growFrac·declineShift·minutesRb·retireProb)
// 기준 문서: 룰_선수시스템 §7(32~34)·§55(루키 연차표·나이별 쇠퇴 곡선·쇠퇴 가속/방어·은퇴 결정), 룰_팀운영 §유망주 개발 곡선·개발 트리거
// 실행: node NBA_GM/web/tests/growth_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    // G1 기대 변화표가 §55 정본표 범위 안(2026-12-13 실제 기록으로 쇠퇴 완화: 32세+ 20점 선수 다음 시즌 득점 실제 약 −1.5~−2, 35세+ 출전 선수 해마다 10~20명) — 정점 유지 구간에 큰 하락 없음
    { const bad = []; const R0 = { 27: [-1, 1], 28: [-1, 1], 29: [-1, 0], 30: [-1, 0], 31: [-1.5, -.5], 32: [-1.5, -.5], 33: [-2, -1], 34: [-2.5, -1], 35: [-3, -2], 36: [-4, -2.5], 38: [-6, -4], 40: [-6, -4] };
      for (const [a, [lo, hi]] of Object.entries(R0)) { const d = driftExp(+a); if (d < lo || d > hi) bad.push(a + ':' + d); }
      ok('G1', !bad.length && driftExp(27) >= 0 && driftExp(28) >= 0, `나이별 기대 변화 문서 범위 밖 ${bad.length ? bad.join(' ') : '없음'} · 27·28세 ${driftExp(27)}/${driftExp(28)}`); }
    // G2 잠재까지의 차이를 개발기(18~22)에 앞당겨 메우고 26세에 정점 도달
    { let g = 1, at22 = 0; for (let a = 19; a <= 26; a++) { g *= 1 - growFrac(a); if (a === 22) at22 = 1 - g; }
      ok('G2', at22 >= .7 && g < 1e-9 && growFrac(19) > 1 / 8, `19세 기준 22세까지 메운 비율 ${(at22 * 100).toFixed(0)}% · 26세 남은 차이 ${g.toFixed(3)} (종전 선형: 22세까지 50%)`); }
    // G3 은퇴 확률표(§55): 나이 보정 36 5%·37 15%·38 35%·39 55%·40+ 70% + OVR 73 이하 +20% + 끄트머리 +15% + 성실성 S −10%/F +20% · 32세 미만 0
    { previewLeague(3, 'real'); startGame(4, 3); const base = { real: 1, ovr: 80, lastMpg: 30, hist: [] }; let we = null, idN = null, idS = null, idF = null;
      for (let i = 1; i < 4000 && !(idN && idS && idF); i++) { const w = hrand('trait', i, 'work'); if (!idN && w >= .3 && w < .7) idN = i; if (!idS && w >= .85) idS = i; if (!idF && w < .15) idF = i; }
      const P0 = (o) => retireProb(Object.assign({}, base, { id: idN }, o), []);
      const tab = [36, 37, 38, 39, 41].map(a => +P0({ age: a }).toFixed(2)), exp = [.05, .15, .35, .55, .70];
      const mods = [+(P0({ age: 37, ovr: 72 }) - P0({ age: 37 })).toFixed(2), +(P0({ age: 37, lastMpg: 5 }) - P0({ age: 37 })).toFixed(2),
        +(retireProb(Object.assign({}, base, { id: idF, age: 37 }), []) - P0({ age: 37 })).toFixed(2), +(retireProb(Object.assign({}, base, { id: idS, age: 38 }), []) - P0({ age: 38 })).toFixed(2), P0({ age: 28, ovr: 60, lastMpg: 0 })];
      ok('G3', tab.join() === exp.join() && mods.join() === [.2, .15, .2, -.1, 0].join(), `나이별 ${tab.join('/')} · OVR73↓ ${mods[0]} · 끄트머리 ${mods[1]} · 성실 F ${mods[2]} · 성실 S ${mods[3]} · 28세 ${mods[4]}`); }
    // G4 쇠퇴 시작 나이 보정·큰 부상 가속이 성장식에 들어감(같은 난수에서 비교)
    { previewLeague(3, 'real'); const mk = (id, fl) => ({ id, age: 33, ovr: 80, peak: 80, flag: fl || [], hist: [], avail: 1, maxOvr: 80 }); let idS = null, idN = null, idF = null;
      const same = i => Math.abs(hrand('dsp', i) - .5) < .03 && hrand('dur', i) >= .07;   /* 2026-12-19: 쇠퇴 속도가 선수마다 다르다(dsp, 장수형 dur) — 같은 조건에서 비교하려고 그 두 값이 같은 선수만 고른다 */
      for (let i = 1; i < 40000 && !(idS && idN && idF); i++) { if (!same(i)) continue; if (declineShift({ id: i }) === 2 && !idS) idS = i; if (declineShift({ id: i }) === 0 && !idN) idN = i; if (declineShift({ id: i }) === -2 && !idF) idF = i; }
      const run = p => { const s = RNG.s; grow(p); RNG.s = s; return p.ovr - 80; };
      const dS = run(mk(idS)), dN = run(mk(idN)), dF = run(mk(idF)), dI = run(mk(idN, ['major_inj']));
      ok('G4', dS > dN && dN > dF && dI < dN, `33세 같은 난수 변화: 성실 S ${dS.toFixed(2)} · 보통 ${dN.toFixed(2)} · 성실 D/F ${dF.toFixed(2)} · 큰 부상 경험 ${dI.toFixed(2)}`); }
    // G5 리그 시뮬(2시드×7시즌): 나이대별 평균 변화·정점 나이·노장 잔류 — 범위는 §55 정본표(2026-12-13 실제 기록으로 쇠퇴 완화)에 맞춤. 은퇴한 큰 하락은 빠지므로 표 평균보다 작게 잡힌다
    const D = {}, ret35 = [], H = {}, mins = { hi: [], lo: [] }; let seasons = 0, hint = 0;
    for (const sd of [11, 44]) { previewLeague(sd, 'real'); startGame(4, sd); UI.started = true; G.easy = true; let prev = null;
      for (let s = 0; s < 7; s++) { let k = 0; while (G.phase !== 'po' && k++ < 4000) { if (G.phase === 'draft') { careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); if (s === 6) hint += G.news.filter(n => /마지막이 될 수도/.test(n.txt)).length + G.inbox.filter(m => /^은퇴 고민/.test(m.title)).length; continue; } stepOne(); }
        const S = {}; for (const t in G.teams) for (const p of G.teams[t]) { S[p.id] = [p.age, p.ovr, p.mpg || 0, p.avail]; (H[sd + '|' + p.id] = H[sd + '|' + p.id] || []).push([p.age, p.ovr]); }
        ret35.push(Object.values(S).filter(v => v[0] >= 35).length); seasons++;
        if (prev) for (const [id, v] of Object.entries(prev)) { const w = S[id]; if (!w) continue; const a = v[0], k2 = a <= 22 ? '19-22' : a <= 26 ? '23-26' : a <= 29 ? '27-29' : a <= 31 ? '30-31' : a <= 34 ? '32-34' : '35+'; (D[k2] = D[k2] || []).push(w[1] - v[1]);
          if (a <= 23 && v[3] >= .9) (v[2] >= 28 ? mins.hi : v[2] < 12 ? mins.lo : []).push(w[1] - v[1]); }
        prev = S; if (s === 5) for (const p of G.teams[G.user].filter(x => x.years >= 2).sort((x, y) => (x.mpg || 0) - (y.mpg || 0)).slice(0, 3)) { p.age = 35; p.ovr = Math.min(p.ovr, 72); }   /* 계약이 남은 선수 중에서(만료 선수는 오프시즌에 FA로 떠나 예고 대상이 아니다) */
        let m = 0; while (G.phase === 'po' && m++ < 400) stepOne(); } }
    const mean = a => a && a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN, M = k => mean(D[k]);
    const pk = {}; for (const h of Object.values(H)) { if (h[0][0] > 23 || h[h.length - 1][0] < 30) continue; let bb = h[0]; for (const v of h) if (v[1] > bb[1]) bb = v; pk[bb[0]] = (pk[bb[0]] || 0) + 1; }
    const line = ['19-22', '23-26', '27-29', '30-31', '32-34', '35+'].map(k => `${k} ${M(k).toFixed(2)}(${(D[k] || []).length})`).join(' · ');
    ok('G5', M('19-22') >= 1.0 && M('19-22') > M('23-26') && Math.abs(M('27-29')) <= .8 && M('30-31') <= -.2 && M('30-31') >= -1.5 && M('32-34') <= -.5 && M('32-34') >= -2.5 && M('35+') <= -1.5, `나이대별 평균 OVR 변화 ${line}`);
    const r35 = mean(ret35);
    ok('G6', r35 >= 8 && r35 <= 30, `35세+ 로스터 선수 시즌당 ${r35.toFixed(1)}명 (B-Ref 2023-24~2025-26 500분+ 35세+ 15~17명, 시뮬은 전 로스터 기준·허용 8~30)`);
    ok('G7', mean(mins.hi) > mean(mins.lo), `23세 이하 건강 시즌 다음 해 변화: 28분+ ${mean(mins.hi).toFixed(2)}(${mins.hi.length}) vs 12분 미만 ${mean(mins.lo).toFixed(2)}(${mins.lo.length})`);
    ok('G8', hint >= 1, `우리 구단 노장 은퇴 예고(뉴스+소식함) ${hint}건 (계약 2년+ 남은 출전 최소 3명을 35세·OVR 72 이하로 만든 뒤 오프시즌)`);
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
