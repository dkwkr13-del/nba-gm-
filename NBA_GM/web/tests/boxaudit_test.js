// 경기 기록 정합 검증 (통합개발프롬프트 A.1·A.3·G.1 '경기 불변식: 최소 1,000경기'): 여러 시드의 실제 시즌 전 경기 박스를 가로채 불변식·누적 기록·리그 평균을 대조
// 실행: node NBA_GM/web/tests/boxaudit_test.js [시드 목록=3,17,29]   (먼저 python3 NBA_GM/web/build.py)
// 판정: 불변식(출전 240+25×연장·파울 0~6·6반칙=퇴장·다중 연장 중간 동점·득점=2×FGM+3PM+FTM·시도≥성공·음수 없음·유령/부상/중복 출전 없음·쿼터 합=최종 점수·시즌/플레이오프 누적=박스 합)은 위반 0이어야 PASS.
//       리그 평균은 B-Ref 2025-26 정규시즌·2026 플레이오프 팀 경기당 평균(2026-12-10 열람) 대비 허용 폭 안이면 PASS.
const { chromium } = require('playwright'); const path = require('path');
const SEEDS = (process.argv[2] || '3,17,29').split(',').map(Number);
(async () => {
  const b = await chromium.launch(), errs = [], res = [];
  for (const seed of SEEDS) {
    const pg = await b.newPage(); pg.on('pageerror', e => errs.push(`seed ${seed}: ${e.message}`)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
    res.push(await pg.evaluate((seed) => {
      localStorage.clear(); previewLeague(seed, 'real'); startGame(seed % 30, seed); G.easy = true; let n = 0;
      while (G.phase !== 'reg' && n++ < 600) stepOne();
      const F = ['g', 'gx', 'min', 'pts', 'reb', 'ast', 'fgm', 'fga', 'tpm', 'tpa', 'ftm', 'fta', 'stl', 'blk', 'tov'], SH = F.slice(6);
      const V = [], viol = (k, m) => { V.push(k + ': ' + m); }, boxes = [], games = [], seen = new Map();   // seen: id → { p, base(정규 누적 시작값) }
      const tot = { r: { n: 0, pts: 0 }, p: { n: 0, pts: 0 } }; for (const f of [...SH, 'reb', 'ast', 'pf']) tot.r[f] = tot.p[f] = 0; const ex = { fo: 0, foMiss: 0, hurt: 0, ot2: 0, ot3: 0, otTie: 0 };
      const cum = { r: {}, p: {} };   // 박스 합: id → 필드 합 (플레이오프는 id|라운드)
      const orig = boxFor;
      boxFor = function (S, t, pts, ot = 0, pre) {   // 가로채기: 경기 직전 상태(로스터·부상)를 잡아 두고 원래 함수 실행(pre: 포제션 엔진 박스)
        const po = !!S.poOn, rd = S.poRound || 0, inj = new Set(Object.keys(S.inj).map(Number)), legal = new Set(activeOf(S, t).map(p => p.id));
        if (!po) for (const p of activeOf(S, t)) if (!seen.has(p.id)) { const s = p.ss || {}; seen.set(p.id, { p, base: Object.fromEntries(F.map(f => [f, s[f] || 0])) }); }
        const L = orig(S, t, pts, ot, pre); boxes.push({ po, t, pts, ot, rd, L, inj, legal }); return L;
      };
      const origPG = playGame;
      playGame = function (S, h, a, box = true) { const r = origPG(S, h, a, box); if (box) games.push({ r, h, a, q: gcFlow(S, h, a, r.ph, r.pa, r.x) }); return r; };
      try {
        let k = 0; while (G.phase === 'reg' && k++ < 2000) stepOne();
        const regEnd = new Map([...seen].map(([id, o]) => [id, Object.fromEntries(F.map(f => [f, (o.p.ss || {})[f] || 0]))]));
        const flowsReg = games.map(g => ({ q: g.q, ph: g.r.ph, pa: g.r.pa, ot: g.r.x.ot || 0 }));   // 정규시즌 쿼터 분해(경기 시점 해시 키)
        k = 0; while (G.phase === 'po' && k++ < 200) poReveal();
        // ── 박스 불변식
        for (const x of boxes) {
          const T = 240 + 25 * x.ot, CAP = (x.po ? 46 : 42) + 5 * x.ot, tag = `${x.po ? 'PO' : '정규'} ${ABBR[x.t]}`; let sm = 0, sp = 0; const ids = new Set();
          for (const z of x.L) {
            sm += z.min; sp += z.pts;
            if (ids.has(z.id)) viol('중복 출전', `${tag} ${z.n}`); ids.add(z.id);
            if (!x.legal.has(z.id)) viol('유령 출전', `${tag} ${z.n}`);
            if (x.inj.has(z.id)) viol('부상 출전', `${tag} ${z.n}`);
            for (const f of ['min', 'pts', 'reb', 'ast', ...SH]) if (!Number.isInteger(z[f]) || z[f] < 0) { viol('음수/비정수', `${tag} ${z.n} ${f}=${z[f]}`); break; }
            if (z.min > CAP) viol('1인 출전 상한', `${tag} ${z.n} ${z.min}분`);
            if (z.min === 0 && (z.pts || z.fga || z.fta || z.reb || z.ast)) viol('0분 기록', `${tag} ${z.n}`);
            if (z.fgm > z.fga || z.tpm > z.tpa || z.ftm > z.fta || z.tpm > z.fgm || z.tpa > z.fga) viol('시도<성공', `${tag} ${z.n} ${z.fgm}/${z.fga} ${z.tpm}/${z.tpa} ${z.ftm}/${z.fta}`);
            if (!Number.isInteger(z.pf) || z.pf < 0 || z.pf > 6) viol('파울 범위', `${tag} ${z.n} PF ${z.pf}`); if ((z.pf === 6) !== !!z.fo) viol('6반칙≠퇴장', `${tag} ${z.n} PF ${z.pf} 퇴장 ${!!z.fo}`); if (z.fo) ex.fo++; if (z.hurt) { ex.hurt++; if (!x.po) viol('정규시즌 경기 중 부상 표시', `${tag} ${z.n}`); }
            if (z.pts !== 2 * z.fgm + z.tpm + z.ftm) viol('득점≠2FGM+3PM+FTM', `${tag} ${z.n} ${z.pts} vs ${2 * z.fgm + z.tpm + z.ftm}`);
            const key = x.po ? z.id + '|' + x.rd : z.id, C = (x.po ? cum.p : cum.r)[key] = (x.po ? cum.p : cum.r)[key] || Object.fromEntries(F.map(f => [f, 0]));
            C.g++; C.gx++; for (const f of F.slice(2)) C[f] += z[f];
            const Tt = x.po ? tot.p : tot.r; for (const f of [...SH, 'reb', 'ast']) Tt[f] += z[f];
          }
          if (sm !== T) viol('팀 출전 합', `${tag} ${sm}분(연장 ${x.ot}) ≠ ${T}`);
          if (sp !== x.pts) viol('팀 득점 합', `${tag} ${sp} ≠ ${x.pts}`);
          if (x.L.length < 7) viol('출전 인원', `${tag} ${x.L.length}명`); if (x.L.filter(z => z.fo).length > 1) viol('퇴장 2명 이상', tag);
          { const Tt = x.po ? tot.p : tot.r; Tt.pf += x.L.reduce((a, z) => a + z.pf, 0); }
          const Tt = x.po ? tot.p : tot.r; Tt.n++; Tt.pts += x.pts;
        }
        // ── 쿼터 분해 = 최종 점수(정규: 박스와 같은 경기 결과, 플레이오프: 우리 경기 로그)
        let qn = 0; const qchk = (q, ph, pa, ot, tag) => { qn++; const sh = q.h.reduce((a, c) => a + c, 0) + (q.oth || 0), sa = q.a.reduce((a, c) => a + c, 0) + (q.ota || 0);
          if (sh !== ph || sa !== pa) viol('쿼터 합', `${tag} ${sh}-${sa} ≠ ${ph}-${pa}`); if ([...q.h, ...q.a].some(v => v < 0)) viol('쿼터 음수', tag);
          if (ot && q.h.reduce((a, c) => a + c, 0) !== q.a.reduce((a, c) => a + c, 0)) viol('연장인데 정규 동점 아님', tag); if (!ot && ph === pa) viol('무승부', tag); };
        flowsReg.forEach((f, i) => qchk(f.q, f.ph, f.pa, f.ot, `정규 ${i}`));
        for (const g of games) { const r = g.r, ot = r.x.ot || 0; if (ot >= 2) ex.ot2++; if (ot >= 3) ex.ot3++; if (ot > 3) viol('연장 4회 이상', '');
          if (ot >= 2) { const q = g.q; for (let i = 0; i < ot - 1; i++) if (q.oh[i] !== q.oa[i]) viol('다중 연장 중간 동점 아님', `${r.ph}-${r.pa}`); if (q.oh.length !== ot) viol('연장 쿼터 수', ''); ex.otTie++; }
          if (r.x.fo && r.bh) for (const [t, L] of [[g.h, r.bh], [g.a, r.ba]]) { const id = r.x.fo[t]; if (id == null) continue; if (!L.some(z => z.id === id && z.fo)) ex.foMiss++; } }
        for (const g of G.poLog || []) qchk(g.q, g.ph, g.pa, g.ot, `PO ${g.rd}-${g.gi}`);
        // ── 시즌 누적(p.ss) = 박스 합, 플레이오프 누적(p.ps[라운드]) = 박스 합
        let cn = 0; for (const [id, o] of seen) { const C = cum.r[id], E = regEnd.get(id); if (!C) continue; cn++;
          for (const f of F) if (E[f] - o.base[f] !== C[f]) { viol('시즌 누적≠박스 합', `${o.p.name} ${f} ${E[f] - o.base[f]} vs ${C[f]}`); break; } }
        let pn = 0; for (const key in cum.p) { const [id, rd] = key.split('|').map(Number), o = seen.get(id), p = o ? o.p : findPlayer(id), C = cum.p[key]; if (!p) continue; pn++;
          const R = (p.ps || [])[rd] || {}; for (const f of ['g', 'min', 'pts', 'reb', 'ast', ...SH]) if ((R[f] || 0) !== C[f]) { viol('PO 누적≠박스 합', `${p.name} R${rd} ${f} ${R[f] || 0} vs ${C[f]}`); break; } }
        // ── 경계 fixture: 2·3차 연장 박스(예전 분배 경로 boxFor의 분 정합 — 포제션 엔진 경기의 다중 연장은 위 B2·B10이 실제 경기로 확인)
        const S = G.S, s0 = RNG.s, po0 = S.poOn; S.poOn = false; let fx = [];
        try { for (const ot of [2, 3]) for (let t = 0; t < 30; t += 7) { RNG.s = 777 + ot * 31 + t; const L = orig(S, t, 120 + 9 * ot, ot); const sm = L.reduce((a, z) => a + z.min, 0), sp = L.reduce((a, z) => a + z.pts, 0);
          fx.push(sm === 240 + 25 * ot && sp === 120 + 9 * ot && L.every(z => z.min <= 42 + 5 * ot && z.pts === 2 * z.fgm + z.tpm + z.ftm)); } } finally { RNG.s = s0; S.poOn = po0; }
        const reg = boxes.filter(x => !x.po).length / 2, pog = boxes.filter(x => x.po).length / 2, otN = games.filter(g => g.r.x.ot).length;
        return { seed, reg, pog, otN, qn, cn, pn, V: V.length, vs: V.slice(0, 8), tot, fx: fx.every(Boolean), fxn: fx.length, phase: G.phase, ex };
      } finally { boxFor = orig; playGame = origPG; }
    }, seed));
    await pg.close();
  }
  const out = [], ok = (id, c, n) => out.push([id, !!c, n]);
  const sum = (k) => res.reduce((a, r) => a + r[k], 0), games = sum('reg') + sum('pog'), V = sum('V');
  ok('B1', games >= 1000 && res.every(r => r.phase !== 'po' && r.phase !== 'reg'), `시드 ${SEEDS.join(',')} · 정규 ${sum('reg')}경기 + 플레이오프 ${sum('pog')}경기 = ${games}경기(연장 ${sum('otN')}) · 시즌 종료 ${res.map(r => r.phase).join('/')}`);
  ok('B2', V === 0, `박스 불변식(출전 합·득점 분해·시도/성공·음수·유령/부상/중복 출전·1인 상한) 위반 ${V}건${V ? ' — ' + res.flatMap(r => r.vs).slice(0, 6).join(' | ') : ''}`);
  ok('B3', sum('qn') >= sum('reg') && !res.some(r => r.vs.some(s => /쿼터|무승부|연장인데/.test(s))), `쿼터 분해 = 최종 점수 ${sum("qn")}경기 확인(정규 전 경기 + 플레이오프 우리 경기)`);
  ok('B4', sum('cn') > 1000 && !res.some(r => r.vs.some(s => /누적/.test(s))), `시즌 누적 = 박스 합 ${sum('cn')}명 · 플레이오프 라운드 누적 = 박스 합 ${sum('pn')}건`);
  ok('B5', res.every(r => r.fx), `2·3차 연장 박스 fixture ${sum('fxn')}건(출전 290/315분·득점 분해)`);
  const avg = (s) => { const T = { n: 0, pts: 0 }; for (const r of res) for (const f in r.tot[s]) T[f] = (T[f] || 0) + r.tot[s][f]; const a = f => T[f] / T.n;
    return { pts: a('pts'), fga: a('fga'), tpa: a('tpa'), fta: a('fta'), fg: T.fgm / T.fga, tp: T.tpm / T.tpa, ft: T.ftm / T.fta, stl: a('stl'), blk: a('blk'), tov: a('tov'), reb: a('reb'), ast: a('ast'), pf: a('pf') }; };
  const chk = (A, R, tol) => Object.keys(tol).filter(f => Math.abs(A[f] - R[f]) > tol[f]);
  const TOL = { pts: 3, fga: 3.5, tpa: 3.5, fta: 3, fg: .015, tp: .015, ft: .03, stl: 1, blk: 1, tov: 1, reb: 2.5, ast: 2.5, pf: 1.5 };
  const LG = { pts: 115.6, fga: 89.1, tpa: 37.0, fta: 23.5, fg: .471, tp: .360, ft: .783, stl: 8.4, blk: 4.8, tov: 14.5, reb: 43.8, ast: 26.7, pf: 19.9 };   // B-Ref 2025-26 정규시즌
  const PO = { pts: 107.9, fga: 85.1, tpa: 34.4, fta: 24.8, fg: .452, tp: .348, ft: .768, stl: 8.0, blk: 5.1, tov: 14.4, reb: 42.5, ast: 23.3, pf: 22.0 };    // B-Ref 2026 플레이오프
  const fmt = (A, R) => Object.keys(R).map(f => `${f} ${f.length === 2 && f !== 'ft' && A[f] < 1 || ['fg', 'tp', 'ft'].includes(f) ? A[f].toFixed(3) : A[f].toFixed(1)}/${R[f]}`).join(' · ');
  const ar = avg('r'), ap = avg('p'), br = chk(ar, LG, TOL), bp = chk(ap, PO, TOL);
  ok('B6', !br.length, `정규 팀 경기당(게임/실제) ${fmt(ar, LG)}${br.length ? ' — 범위 밖 ' + br.join(',') : ''}`);
  ok('B7', !bp.length, `플레이오프 팀 경기당(게임/실제) ${fmt(ap, PO)}${bp.length ? ' — 범위 밖 ' + bp.join(',') : ''}`);
  const X = k => res.reduce((a, r) => a + r.ex[k], 0);
  ok('B9', X('foMiss') === 0 && X('fo') > 0 && X('fo') / (sum('reg') * 2 + sum('pog') * 2) < .15, `6반칙 퇴장 ${X('fo')}건(팀 경기당 ${(X('fo') / (sum('reg') * 2 + sum('pog') * 2)).toFixed(3)}, 설계 목표 약 0.1) · 엔진 판정과 박스 불일치 ${X('foMiss')} · PF 6 ⇔ 퇴장 표시`);
  ok('B10', X('ot2') > 0 && X('ot3') <= X('ot2') && X('ot2') <= sum('otN') * .3, `연장 ${sum('otN')}경기 중 2차 연장 이상 ${X('ot2')} · 3차 연장 ${X('ot3')} (최대 3OT, 중간 연장 동점 검사 ${X('otTie')}경기)`);
  ok('B11', X('hurt') > 0, `플레이오프 경기 중 부상 ${X('hurt')}건(박스 표시, 다음 경기부터 결장 — B2 부상 출전 위반 0으로 확인)`);
  ok('B8', !errs.length, `페이지 오류 ${errs.length}${errs.length ? ': ' + errs.slice(0, 2).join(' / ') : ''}`);
  for (const [id, c, n] of out) console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`);
  console.log(`${out.filter(x => x[1]).length}/${out.length} passed`); await b.close(); process.exit(out.every(x => x[1]) ? 0 : 1);
})();
