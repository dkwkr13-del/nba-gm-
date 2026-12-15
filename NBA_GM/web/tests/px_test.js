// 포제션 경기 엔진 테스트 (engine.js pxGame·playGame, 룰_경기엔진 §PX)
// 실행: node NBA_GM/web/tests/px_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(5, 'real'); startGame(2, 5); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs0 = RNG.s, fresh = () => { G = JSON.parse(snap); RNG.s = rs0; G.easy = true; delete G.pxRef; };
    const ctx0 = (seed, o = {}) => Object.assign({ seed, fo: null, e: 0, pace: 0, cl: [0, 0] }, o);
    const sim = (h, a, N, o = {}, each) => { const S = G.S; let w = 0, ph = 0, pa = 0; for (let k = 0; k < N; k++) { const r = pxGame(S, h, a, ctx0(9000 + k, o)); if (r.ph > r.pa) w++; ph += r.ph; pa += r.pa; if (each) each(r); } return { w: w / N, ph: ph / N, pa: pa / N }; };
    // X1 재현·난수: 같은 시드 = 같은 경기, playGame 한 판이 쓰는 주 난수는 1회
    { fresh(); const S = G.S, A = JSON.stringify(pxGame(S, 3, 9, ctx0(77))), B = JSON.stringify(pxGame(S, 3, 9, ctx0(77))); const r0 = RNG.s; rnd(); const r1 = RNG.s; RNG.s = r0; playGame(S, 3, 9); const r2 = RNG.s;
      ok('X1', A === B && r1 === r2, `같은 시드 같은 박스 ${A === B} · playGame 주 난수 1회 ${r1 === r2}`); }
    // X2 박스 정합: 득점 = 2FGM+3PM+FTM, 팀 득점 = 최종 점수, 쿼터 합 = 최종, 출전 합 240+25×연장, 한 경기 5명 배치
    { fresh(); const S = G.S; let bad = 0, g = 0, ot = 0; for (let k = 0; k < 120; k++) { const r = pxGame(S, k % 30, (k * 7 + 3) % 30 === k % 30 ? (k + 1) % 30 : (k * 7 + 3) % 30, ctx0(500 + k)); g++; if (r.ot) ot++;
        r.L.forEach((L, j) => { const pts = L.reduce((a, z) => a + z.pts, 0), mn = L.reduce((a, z) => a + z.min, 0), q = (j ? r.q.a : r.q.h).reduce((a, v) => a + v, 0) + (r.ot ? (j ? r.q.ota : r.q.oth) : 0);
          if (pts !== (j ? r.pa : r.ph) || q !== pts || mn !== 240 + 25 * r.ot || L.some(z => z.pts !== 2 * z.fgm + z.tpm + z.ftm || z.fgm > z.fga || z.tpm > z.tpa || z.ftm > z.fta)) bad++; }); if (r.ph === r.pa) bad++; }
      ok('X2', bad === 0, `${g}경기(연장 ${ot}) 박스·쿼터·출전 합 위반 ${bad}`); }
    // X3 성향이 기록으로: 3점 시도 비중·자유투 비율·리바운드·어시스트 비율이 선수 성향을 따른다(상관)
    { fresh(); const S = G.S, A = {}; for (let k = 0; k < 450; k++) { const h = k % 30, a = (h + 1 + k % 13) % 30, r = pxGame(S, h, a, ctx0(1500 + k)); for (const L of r.L) for (const z of L) { const e = A[z.id] = A[z.id] || { fga: 0, tpa: 0, fta: 0, reb: 0, ast: 0, min: 0 }; for (const f in e) e[f] += z[f]; } }
      const cor = (x, y) => { const mx = x.reduce((a, v) => a + v, 0) / x.length, my = y.reduce((a, v) => a + v, 0) / y.length; let s = 0, sx = 0, sy = 0; x.forEach((v, i) => { s += (v - mx) * (y[i] - my); sx += (v - mx) ** 2; sy += (y[i] - my) ** 2; }); return s / Math.sqrt(sx * sy); };
      const P = allPlayers().filter(p => A[p.id] && A[p.id].min >= 400 && p.tn), t3 = cor(P.map(p => p.tn[0]), P.map(p => A[p.id].tpa / Math.max(1, A[p.id].fga))), rb = cor(P.map(p => p.tn[9] + p.tn[10]), P.map(p => A[p.id].reb / A[p.id].min)), as = cor(P.map(p => p.tn[5]), P.map(p => A[p.id].ast / A[p.id].min)), ft = cor(P.map(p => p.tn[7]), P.map(p => A[p.id].fta / Math.max(1, A[p.id].fga)));
      ok('X3', P.length > 200 && t3 > .85 && rb > .85 && as > .85 && ft > .6, `${P.length}명 상관: 3점 비중 ${t3.toFixed(2)} · 리바운드 ${rb.toFixed(2)} · 어시스트 ${as.toFixed(2)} · 자유투 비율 ${ft.toFixed(2)}`); }
    // X4 세부 능력치가 결과를 바꾼다: 한 팀 수비 능력치(외곽·횡이동·수비 IQ·골밑·블록)를 +15 하면 상대 야투율↓·승률↑, 슈팅(3점·중거리·레이업) 능력치·3P%·TS를 올리면 득점↑
    { fresh(); const S = G.S, h = 7, a = 21, N = 300, fg = r => { const L = r.L[1]; return [L.reduce((s, z) => s + z.fgm, 0), L.reduce((s, z) => s + z.fga, 0)]; };
      let m0 = [0, 0]; const b0 = sim(h, a, N, {}, r => { const f = fg(r); m0[0] += f[0]; m0[1] += f[1]; });
      for (const p of G.teams[h]) { rtSync(p); for (const k of ['perim', 'lat', 'diq', 'intd', 'blk']) p.at[RT_IX[k]] = Math.min(99, p.at[RT_IX[k]] + 15); }
      let m1 = [0, 0]; const b1 = sim(h, a, N, {}, r => { const f = fg(r); m1[0] += f[0]; m1[1] += f[1]; });
      fresh(); for (const p of G.teams[h]) { rtSync(p); p.ts += .04; p.p3 = Math.min(.47, (p.p3 || .34) + .03); } const b2 = sim(h, a, N);
      ok('X4', m1[0] / m1[1] < m0[0] / m0[1] - .01 && b1.w > b0.w && b2.ph > b0.ph + 3, `수비 +15: 상대 FG ${(m0[0] / m0[1]).toFixed(3)} → ${(m1[0] / m1[1]).toFixed(3)} · 승률 ${(b0.w * 100).toFixed(0)}% → ${(b1.w * 100).toFixed(0)}% / 슈팅 효율↑: 득점 ${b0.ph.toFixed(1)} → ${b2.ph.toFixed(1)}`); }
    // X5 숨은 기여·OVR: 한 팀 전원 숨은 기여 +3(OVR +3)이면 승률↑ — 박스 능력치는 그대로
    { fresh(); const S = G.S, h = 12, a = 4, N = 300, b0 = sim(h, a, N); for (const p of G.teams[h]) { rtSync(p); p.ir = (p.ir || 0) + 3; p.ovr += 3; p.rtv = p.ovr; } const b1 = sim(h, a, N);
      ok('X5', b1.w > b0.w + .05, `숨은 기여 +3: 승률 ${(b0.w * 100).toFixed(0)}% → ${(b1.w * 100).toFixed(0)}%`); }
    // X6 경기 보정: 홈·전술 기대 점수 차(e)와 템포(pace)가 점수에 반영, 클러치 우위 팀이 접전(3점 차 이내)을 더 많이 잡는다
    //    클러치 기준(2026-12-13): 실제 팀 접전 성적은 다음 시즌까지 거의 이어지지 않고(대부분 운), 득실 마진으로 본 승수 오차 표준편차는 약 2.6승(nbaanalytic 2023-24).
    //    그래서 리그 안 팀 클러치 값 상위 10%(.6)·하위 10%(.1) 맞대결에서 접전 승률 차가 0보다 크고 .15보다 작아야 한다(옛 기준 '+.6 대 −.2에서 .1 초과'는 근거 없는 값이었고, −.2는 게임에 없는 값).
    //    2026-12-13 게임: 팀 클러치 값 .02~.70(평균 .34), 득실 마진 대비 승수 오차 표준편차 2.83승, 접전 승률 전·후반기 상관 .04
    { fresh(); const h = 10, a = 11, N = 400, b0 = sim(h, a, N), b1 = sim(h, a, N, { e: 6 }), f = sim(h, a, N, { pace: 6 }); let cw = 0, cn = 0, dw = 0, dn = 0;
      sim(h, a, 3000, { cl: [.6, .1] }, r => { if (Math.abs(r.ph - r.pa) <= 3) { cn++; if (r.ph > r.pa) cw++; } }); sim(h, a, 3000, { cl: [.1, .6] }, r => { if (Math.abs(r.ph - r.pa) <= 3) { dn++; if (r.ph > r.pa) dw++; } });
      ok('X6', b1.ph - b1.pa > b0.ph - b0.pa + 3 && f.ph + f.pa > b0.ph + b0.pa + 6 && cw / cn > dw / dn && cw / cn < dw / dn + .15, `기대 점수 차 +6: 득실 ${(b0.ph - b0.pa).toFixed(1)} → ${(b1.ph - b1.pa).toFixed(1)} · 템포 +6: 합계 ${(b0.ph + b0.pa).toFixed(0)} → ${(f.ph + f.pa).toFixed(0)} · 클러치 상위 10% 팀 접전 승률 ${(cw / cn * 100).toFixed(1)}% vs 하위 10% 팀 쪽일 때 ${(dw / dn * 100).toFixed(1)}% (차이 0~15%p)`); }
    // X7 전술 분배: 아이솔레이션 = 최다 득점자 비중↑, 모션 = 어시스트↑ / 에이스 잠금(플레이오프) = 그 선수 득점↓
    { fresh(); const S = G.S, u = me(), op = (u + 5) % 30; tacSetMode('gm'); const share = off => { tacSet('off', off); let top = 0, tot = 0, ast = 0; for (let k = 0; k < 200; k++) { const L = pxGame(S, u, op, ctx0(3000 + k)).L[0], p = L.map(z => z.pts); top += Math.max(...p); tot += p.reduce((a, c) => a + c, 0); ast += L.reduce((a, z) => a + z.ast, 0); } return [top / tot, ast / 200]; };
      const iso = share('iso'), mo = share('motion'); const ace = G.teams[op].slice().sort((x, y) => y.usg - x.usg)[0]; S.poOn = true; let a0 = 0, a1 = 0; for (let k = 0; k < 150; k++) { S.poLock = {}; a0 += pxGame(S, u, op, ctx0(4000 + k)).L[1].filter(z => z.id === ace.id).reduce((s, z) => s + z.pts, 0); S.poLock = { [op]: ace.id }; a1 += pxGame(S, u, op, ctx0(4000 + k)).L[1].filter(z => z.id === ace.id).reduce((s, z) => s + z.pts, 0); } S.poOn = false; S.poLock = null;
      ok('X7', iso[0] > mo[0] + .005 && mo[1] > iso[1] && a1 < a0 * .95, `최다 득점자 비중 아이솔레이션 ${(iso[0] * 100).toFixed(1)}% · 모션 ${(mo[0] * 100).toFixed(1)}% / 어시스트 ${iso[1].toFixed(1)} · ${mo[1].toFixed(1)} / 잠금 ${ace.name} 득점 ${a0} → ${a1}`); }
    // X8 클로저: 마지막 4분 코트 위 5명은 추정 OVR 상위(출전 6분 이상) — 1분 배치표
    { fresh(); const S = G.S; let okN = 0, nT = 0; for (let t = 0; t < 30; t++) { const m = pxMins(S, t, pxRng(t + 1), null), L = pxSlots(m.mins, m.act.map(p => p.est), m.fi), top = new Set([...m.act.keys()].filter(i => m.mins[i] >= 6).sort((x, y) => m.act[y].est - m.act[x].est).slice(0, 5)); nT++;
        const cnt = m.mins.map(() => 0); for (const I of L) for (const i of I) cnt[i]++; if (L.every(I => I.length === 5 && new Set(I).size === 5) && cnt.every((c, i) => c === m.mins[i]) && L.slice(44).every(I => I.filter(i => top.has(i)).length >= 4)) okN++; }
      ok('X8', okN === nT, `팀 ${okN}/${nT}: 48칸 모두 5명·배치 분 = 출전 분·마지막 4분 클로저 4명 이상`); }
    // X9 포제션 보완: 앤드원·3점 슛 파울(자유투 3개)·팀 파울 보너스·속공 — 리그 수준(추정 목표, 엔진 주석 참고)과 파울 규칙·중계 기록
    { fresh(); const S = G.S, K = globalThis.PXK = { pos: 0, fb: 0, fbp: 0, ft: 0, pf: 0, f2: 0, f3: 0, a1: 0, bon: 0, za: [0, 0, 0, 0], zm: [0, 0, 0, 0], cut: 0, cutM: 0, ko: 0, koM: 0, hl: 0, hlM: 0 }; let g = 0, fta = 0, pts = 0, last = 0, badP = 0, badN = 0, seqA = 0, badA = 0; const ty = [0, 0, 0, 0, 0, 0];
      for (let k = 0; k < 600; k++) { const h = k % 30, a = (h + 1 + k % 17) % 30, r = pxGame(S, h, a, ctx0(4200 + k, { pbp: k < 80 })); g += 2; pts += r.ph + r.pa; for (const L of r.L) for (const z of L) fta += z.fta; if (r.ot >= 3 && r.q.oh.length === 3 && r.ph !== r.pa && Math.abs(r.ph - r.pa) === 1) last++;
        if (!r.ev) continue; const s = r.ev.e, I = c => LV_I[c], E = []; for (let j = 0; j + 3 < s.length; j += 4) { const v = I(s[j]); E.push({ c: v >> 1, k: v & 1, i: I(s[j + 1]), x: I(s[j + 2]), y: I(s[j + 3]) }); }
        let t = 0, per = -1; const TF = [0, 0], T2 = [0, 0];
        E.forEach((z, j) => { if (z.c === 0) { t = z.x * 64 + z.y; const p = t < 2880 ? Math.floor(t / 720) : 4 + Math.floor((t - 2880) / 300); if (p !== per) { per = p; TF[0] = TF[1] = T2[0] = T2[1] = 0; } return; }
          if (z.c !== 5) return; const end = per < 4 ? (per + 1) * 720 : 2880 + (per - 3) * 300, inP = TF[z.k] >= (per < 4 ? 4 : 3) || (end - t <= 120 && T2[z.k] >= 1); ty[z.x]++;
          if (z.x === 4 && !inP) badP++; if (z.x === 0 && inP) badN++; TF[z.k]++; if (end - t <= 120) T2[z.k]++;
          if (z.x === 2) { const sh = E[j - 1], f = E[j + 1]; if (sh && sh.c === 1 && (sh.x & 4) && sh.k !== z.k && f && f.c === 2 && f.k === sh.k && f.i === sh.i && !(E[j + 2] && E[j + 2].c === 2)) seqA++; else badA++; } }); }
      const pg = v => v / g, fbF = K.fb / K.pos, fbP = K.fbp / K.fb, ppp = pts / K.pos;
      const lvl = pg(K.a1) >= 1.6 && pg(K.a1) <= 3.4 && pg(K.f3) >= .3 && pg(K.f3) <= 1.2 && pg(K.f2) >= 5.5 && pg(K.f2) <= 9 && pg(K.bon) >= 1 && pg(K.bon) <= 4 && fbF >= .11 && fbF <= .19 && fbP >= ppp + .05 && pg(fta) >= 20 && pg(fta) <= 27;
      ok('X9', lvl && fta === K.ft + last && !badP && !badN && !badA && seqA > 0 && ty[1] && ty[3] && ty[4] && ty[5] >= 0, `팀 경기당 앤드원 ${pg(K.a1).toFixed(2)} · 3점 슛 파울 ${pg(K.f3).toFixed(2)} · 2점 슛 파울 ${pg(K.f2).toFixed(2)} · 보너스 ${pg(K.bon).toFixed(2)} · 자유투 ${pg(fta).toFixed(1)} (엔진 자유투 ${K.ft} + 3OT 마지막 ${last} = 박스 ${fta}) · 속공 비중 ${(fbF * 100).toFixed(1)}% 득점/포제션 ${fbP.toFixed(2)} (전체 ${ppp.toFixed(2)}) · 중계 기록 파울 종류 ${ty.join('/')} · 보너스 규칙 위반 ${badP}/${badN} · 앤드원 순서 ${seqA}건(어긋남 ${badA})`);
      globalThis.PXK = null; }
    // X10 매치업·도움 수비·공간·오프볼: 리그 수준(추정 목표) + 스토퍼가 상대 1옵션을 맡는다 + 슈터가 많으면 골밑이 넓다
    { fresh(); const S = G.S, nK = () => ({ pos: 0, fb: 0, fbp: 0, ft: 0, pf: 0, f2: 0, f3: 0, a1: 0, bon: 0, za: [0, 0, 0, 0], zm: [0, 0, 0, 0], cut: 0, cutM: 0, ko: 0, koM: 0, hl: 0, hlM: 0 }); let K = globalThis.PXK = nK(), g = 0;
      for (let k = 0; k < 400; k++) { const h = k % 30, a = (h + 3 + k % 13) % 30; pxGame(S, h, a, ctx0(5200 + k)); g += 2; }
      const pg = v => v / g, rimFG = K.zm[1] / K.za[1], tp = K.zm[0] / K.za[0], cutF = K.cutM / K.cut, koF = K.koM / K.ko, hlF = K.hlM / K.hl;
      const L0 = `팀 경기당 컷인 ${pg(K.cut).toFixed(2)}(성공 ${(cutF * 100).toFixed(1)}%) · 킥아웃 3점 ${pg(K.ko).toFixed(2)}(${(koF * 100).toFixed(1)}%, 전체 3점 ${(tp * 100).toFixed(1)}%) · 도움 수비에 막힌 골밑 ${pg(K.hl).toFixed(2)}(${(hlF * 100).toFixed(1)}%, 전체 골밑 ${(rimFG * 100).toFixed(1)}%)`;
      const lvl = pg(K.cut) >= 3.5 && pg(K.cut) <= 8 && cutF >= .6 && cutF <= .82 && pg(K.ko) >= 1 && pg(K.ko) <= 4 && koF >= tp + .02 && pg(K.hl) >= 2 && pg(K.hl) <= 6 && hlF <= rimFG - .1;
      // 스토퍼: 상대 1옵션(빅맨 아님) 담당 수비수의 외곽 수비를 크게 올리면 그 선수 3점·중거리가 떨어진다(같은 난수 시드)
      const u = me(), op = (u + 7) % 30, ace = G.teams[op].filter(p => !BIGS.has(p.arch)).sort((x, y) => (y.usg || 0) - (x.usg || 0))[0], o = pxP;
      const st = G.teams[u].slice().sort((x, y) => y.ovr - x.ovr).slice(0, 8).filter(p => pxPn(p) < 4.5).sort((x, y) => pxDef(y)[0] - pxDef(x)[0])[0];
      const run = boost => { pxP = (S2, p) => { const x = o(S2, p); if (boost && p.id === st.id) x.dP += 40; return x; }; const r = [0, 0, 0, 0]; globalThis.PXK = null;
        for (let k = 0; k < 300; k++) for (const z of pxGame(S, u, op, ctx0(6100 + k)).L[1]) { const j = z.id === ace.id ? 0 : 2; r[j] += z.fgm - 0; r[j + 1] += z.fga; } pxP = o; return [r[0] / r[1], r[2] / r[3]]; };
      const b0 = run(false), b1 = run(true), dA = b0[0] - b1[0], dT = b0[1] - b1[1];
      // 공간: 모두 슈터(0~1 값 1) vs 아무도 슈터 아님 — 골밑 성공률·도움 수비 빈도
      const sp = v => { pxP = (S2, p) => { const x = o(S2, p); x.sc = v; return x; }; K = globalThis.PXK = nK(); for (let k = 0; k < 250; k++) { const h = k % 30, a = (h + 5) % 30; pxGame(S, h, a, ctx0(7100 + k)); } pxP = o; return [K.zm[1] / K.za[1], K.hl / K.pos]; };
      const s1 = sp(1), s0 = sp(0); globalThis.PXK = null;
      ok('X10', lvl && dA >= .01 && dA > dT + .005 && s1[0] > s0[0] + .03 && s1[1] < s0[1], `${L0} / 스토퍼 ${st.name} → ${ace.name} FG% ${(b0[0] * 100).toFixed(1)} → ${(b1[0] * 100).toFixed(1)} (나머지 ${(b0[1] * 100).toFixed(1)} → ${(b1[1] * 100).toFixed(1)}) / 슈터 5명 vs 0명 골밑 ${(s1[0] * 100).toFixed(1)}% vs ${(s0[0] * 100).toFixed(1)}% · 도움 수비 ${(s1[1] * 100).toFixed(1)}% vs ${(s0[1] * 100).toFixed(1)}%`); }
    // X11 슛 품질(xPTS): 기대 득점 합 = 실제 야투 득점(편향 없음) · 슛 시계 막판 슛 비중·효율 · 슈팅 IQ가 높으면 나쁜 슛을 덜 쏜다(같은 난수 시드)
    { fresh(); const S = G.S, K = globalThis.PXK = { pos: 0, fb: 0, fbp: 0, ft: 0, pf: 0, f2: 0, f3: 0, a1: 0, bon: 0, za: [0, 0, 0, 0], zm: [0, 0, 0, 0], cut: 0, cutM: 0, ko: 0, koM: 0, hl: 0, hlM: 0, pu: 0, late: 0, lateM: 0 }; let xp = 0, fp = 0, fga = 0, fgm = 0;
      for (let k = 0; k < 500; k++) { const h = k % 30, a = (h + 2 + k % 11) % 30, r = pxGame(S, h, a, ctx0(8200 + k)); xp += r.xp[0] + r.xp[1]; for (const L of r.L) for (const z of L) { fp += z.pts - z.ftm; fga += z.fga; fgm += z.fgm; } }
      globalThis.PXK = null; const lr = K.late / fga, lf = K.lateM / K.late, bias = (xp - fp) / fp;
      const u = me(), op = (u + 9) % 30, o = pxP, run = d => { pxP = (S2, p) => { const x = o(S2, p); if (p.tid === u || G.teams[u].includes(p)) x.siq = clamp(x.siq + d, 25, 99); return x; }; let pts = 0, fa = 0;
        for (let k = 0; k < 500; k++) { const L = pxGame(S, u, op, ctx0(9100 + k)).L[0]; for (const z of L) { pts += z.pts - z.ftm; fa += z.fga; } } pxP = o; return pts / fa; };
      const hi = run(30), lo = run(-30);
      ok('X11', Math.abs(bias) < .012 && lr >= .04 && lr <= .09 && lf < fgm / fga - .05 && K.pu > 0 && hi > lo + .01, `기대 득점 ${xp.toFixed(0)} vs 실제 야투 득점 ${fp} (차 ${(bias * 100).toFixed(2)}%) · 슛 시계 막판 ${(lr * 100).toFixed(1)}% (성공 ${(lf * 100).toFixed(1)}%, 전체 ${(fgm / fga * 100).toFixed(1)}%) · 다시 고른 슛 ${(K.pu / fga * 100).toFixed(1)}% / 슈팅 IQ +30 vs −30 야투당 득점 ${hi.toFixed(3)} vs ${lo.toFixed(3)}`); }
    // X12 로테이션·라인업: 에이스 둘을 엇갈려 쉬게(둘 다 없는 시간↓)·빅맨 3명 조합↓, 배치 불변식 · 5인 조합 기록 · 볼 핸들러 없는 조합은 실책↑ 득점↓
    { fresh(); const S = G.S; let n0 = 0, n1 = 0, b0 = 0, b1 = 0, sl = 0, bad = 0;
      for (let t = 0; t < 30; t++) for (let g = 0; g < 4; g++) { const m = pxMins(S, t, pxRng(t * 10 + g + 1), null), X = m.act.map(p => pxP(S, p)), est = m.act.map(p => p.est), ro = { pn: X.map(x => x.pn), bh: X.map(x => x.bh) };
        const A = pxSlots(m.mins, est, m.fi), B = pxSlots(m.mins, est, m.fi, ro), top = [...est.keys()].filter(i => i !== m.fi && m.mins[i] >= 20).sort((a, c) => est[c] - est[a]).slice(0, 2);
        const cl = new Set([...m.act.keys()].filter(i => i !== m.fi && m.mins[i] >= 6).sort((a, c) => est[c] - est[a]).slice(0, 5)), cnt = m.mins.map(() => 0);
        for (const I of B) for (const i of I) cnt[i]++; if (!(B.every(I => I.length === 5 && new Set(I).size === 5) && cnt.every((c, i) => c === m.mins[i]) && B.slice(44).every(I => I.filter(i => cl.has(i)).length >= 4))) bad++;
        for (let k = 0; k < 48; k++) { sl++; if (!A[k].some(i => top.includes(i))) n0++; if (!B[k].some(i => top.includes(i))) n1++; if (A[k].filter(i => ro.pn[i] >= 4).length >= 3) b0++; if (B[k].filter(i => ro.pn[i] >= 4).length >= 3) b1++; } }
      let lm = 0, ln = 0, lbad = 0; for (let k = 0; k < 120; k++) { const r = pxGame(S, k % 30, (k + 4) % 30, ctx0(10100 + k)); for (const U of r.lu) { if (!U.length || U[0][1] > 48 + 5 * r.ot || U.some(u => u[0].length !== 5)) lbad++; lm += U[0][1]; ln++; } }
      const u = me(), op = (u + 11) % 30, o = pxP, run = nb => { pxP = (S2, p) => { const x = o(S2, p); if (nb && G.teams[u].includes(p)) x.bh = false; return x; }; let pts = 0, to = 0; for (let k = 0; k < 300; k++) { const L = pxGame(S, u, op, ctx0(11100 + k)).L[0]; for (const z of L) { pts += z.pts; to += z.tov; } } pxP = o; return [pts / 300, to / 300]; };
      const w = run(false), wo = run(true);
      ok('X12', !bad && n1 / sl <= .12 && n1 < n0 * .5 && b1 < b0 && !lbad && lm / ln >= 8 && lm / ln <= 25 && wo[1] > w[1] + .8 && wo[0] < w[0] - 1, `에이스 둘 다 없는 시간 ${(n0 / sl * 100).toFixed(1)}% → ${(n1 / sl * 100).toFixed(1)}% · 빅맨 3명 조합 ${(b0 / sl * 100).toFixed(1)}% → ${(b1 / sl * 100).toFixed(1)}% · 배치 위반 ${bad} / 가장 많이 뛴 5인 평균 ${(lm / ln).toFixed(1)}분(기록 오류 ${lbad}) / 볼 핸들러 없음: 득점 ${w[0].toFixed(1)} → ${wo[0].toFixed(1)} · 실책 ${w[1].toFixed(1)} → ${wo[1].toFixed(1)}`); }
    return out;
  });
  for (const [id, c, n] of R) console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`);
  if (errs.length) console.log('page errors:', errs.slice(0, 3));
  console.log(`${R.filter(x => x[1]).length}/${R.length} passed`); await b.close(); process.exit(R.every(x => x[1]) && !errs.length ? 0 : 1);
})();
