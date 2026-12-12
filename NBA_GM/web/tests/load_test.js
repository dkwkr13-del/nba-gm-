// 정규시즌 피로·백투백 휴식 관리(load.js) 테스트
// 실행: node NBA_GM/web/tests/load_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4243, 'real'); startGame(4, 4243); UI.started = true;   /* 시드 4243: 세이브별 경기 주사위 도입 뒤 4242에서는 휴식시킨 선수가 그날 1경기 부상(확률 절반이어도 0은 아님)을 입어 L3~L6 시나리오가 성립하지 않았다 */ G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false;
    while (G.S.day < 6) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; }, u = () => me();
    const top = () => rlTop(u()).filter(p => p.mpg > 0);
    const stepTo = d => { let k = 0; while (G.phase === 'reg' && G.S.day < d && k++ < 90) stepOne(); };
    const lastBox = () => { const g = G.userLog[G.userLog.length - 1]; return g ? (g.h === u() ? g.bh : g.ba) : []; };
    const nextDay = f => { for (let d = G.S.day; d < 80; d++) if (f(d)) return d; return -1; };

    // L1 일정: 팀당 백투백 14~16회·연속 없음·올스타 휴식기·결정적(다시 만들어도 같음)
    { reset(); const S = G.S, cnt = [], bad = []; for (let t = 0; t < 30; t++) { const a = rlGaps(S, t); cnt.push(a.filter(x => x === 0).length); a.forEach((x, k) => { if (x === 0 && a[k - 1] === 0) bad.push(t + '@' + k); }); }
      const a0 = JSON.stringify(S.gap); delete S.gap; for (let t = 0; t < 30; t++) rlGaps(S, t); const same = JSON.stringify(S.gap) === a0;
      ok('L1', Math.min(...cnt) >= 14 && Math.max(...cnt) <= 16 && !bad.length && rlGap(S, 0, ALLSTAR_DAY) === 7 && same, `팀당 백투백 ${Math.min(...cnt)}~${Math.max(...cnt)}회, 연속 ${bad.length}건, 올스타 휴식 ${rlGap(S, 0, ALLSTAR_DAY)}일, 재생성 일치 ${same}`); }
    // L2 피로: 출전 분·백투백에서 쌓이고 휴식일에 풀림, 경기력 페널티는 경기 중(S._rl)에만
    { reset(); let S = G.S; const p = top()[0], f00 = rlF(S, p.id), f0 = rlRecov(S, u(), S.day)[p.id] || 0; stepOne(); S = G.S; const f1 = rlF(S, p.id), played = lastBox().find(z => z.id === p.id);
      S.rf[p.id] = 50; const g = rlGap(S, u(), S.day); const R1 = rlRecov(S, u(), S.day)[p.id]; const pen0 = rlPen(S, p); S._rl = 1; const pen1 = rlPen(S, p); delete S._rl;
      // 백투백 2차전 출전분 30 → +15 이상 추가
      const t = u(), dB = nextDay(x => rlB2B(G.S, t, x)), dN = nextDay(x => !rlB2B(G.S, t, x) && x > G.S.day), gB = G.S.sched[dB].find(z => z.includes(t)), gN = G.S.sched[dN].find(z => z.includes(t));
      const fb = rlGain(G.S, t, dB, 30, gB[0] === t, gB[0]), fn = rlGain(G.S, t, dN, 30, gN[0] === t, gN[0]) - (gN[0] !== t && rlRoad(G.S, t, dN) >= 5 ? 10 : 0) - (gN[0] === RL_DEN && gN[0] !== t ? 8 : 0);
      ok('L2', (!played || f1 > f0) && R1 === Math.max(0, 50 - RL_REC[Math.min(3, g)] * (p.age >= 32 ? .8 : p.age <= 24 ? 1.15 : 1)) && pen0 === 0 && pen1 >= 2 && fb >= fn + 15, `${p.name}: 경기 전 ${f00.toFixed(1)}→회복 ${f0.toFixed(1)}→경기 뒤(${played ? played.min : 0}분) ${f1.toFixed(1)}, 휴식 ${g}일 회복 50→${R1.toFixed(1)}, 페널티 경기 밖 ${pen0}/경기 중 ${pen1}, 백투백 30분 +${fb.toFixed(1)} vs 보통 +${fn.toFixed(1)}`); }
    // L3 휴식(DNP): 박스에 없음·출전 기록 불변·부상 확률 절반·그날 뒤 activeOf 복귀
    { reset(); const S = G.S, p = top()[0], g0 = p.ss ? p.ss.g : 0, m0 = p.ss ? p.ss.min : 0; rlOrder(p.id, 'rest'); stepOne(); const inBox = lastBox().some(z => z.id === p.id);
      S.dnp = { [p.id]: 'gm' }; const im = rlInjMul(S, p, u()); S.dnp = null; const back = activeOf(G.S, u()).includes(p);
      ok('L3', !inBox && (p.ss ? p.ss.g : 0) === g0 && (p.ss ? p.ss.min : 0) === m0 && Math.abs(im - .5 * RL_INJ_NORM) < 1e-9 && back && G.S.dnpLast[p.id] === 'gm', `${p.name} 휴식: 박스 ${inBox ? '있음' : '없음'}, 경기수 ${g0}→${p.ss ? p.ss.g : 0}, 부상 배수 ${im.toFixed(2)}, 다음 날 가용 ${back}`); }
    // L4 방침: 백투백 휴식(전국 중계 제외) → 그 경기 결장 · 휴식 없음 → 한계여도 출전 · 감독과 어긋나면 한마디·관계 악화
    { /* 그 백투백 전에 부상으로 빠지는 선수는 시나리오가 성립하지 않는다(경기 엔진 난수에 따라 달라짐) — 그날 건강한 상위 선수 중 첫 사람으로 본다. 판정 자체는 그대로 */
      let p, d, r1, rested = false; for (const k of [1, 2, 3, 4]) { reset(); const t = u(); p = top()[k]; d = nextDay(x => rlB2B(G.S, t, x) && !rlTVof(G.S, t, x)); r1 = rlSetPol(p.id, 'b2b'); stepTo(d + 1); if (G.S.inj[p.id]) continue; rested = G.S.dnpLast[p.id] === 'pol'; break; }
      reset(); const q = top()[0], x = stfOf(u(), 'hc'), tr0 = x ? cPerson(x).trust : 0; G.S.rf[q.id] = 200; const r2 = rlSetPol(q.id, 'none'); stepOne(); const playedHot = lastBox().some(z => z.id === q.id);
      const r3 = (() => { reset(); const z = top()[0]; z.age = 33; const xx = stfOf(u(), 'hc'), t0 = xx ? cPerson(xx).trust : 0, r = rlSetPol(z.id, 'none'); return { r, d: xx ? cPerson(xx).trust - t0 : 0 }; })();
      ok('L4', r1.ok && rested && r2.ok && playedHot && /감독/.test(r3.r.msg) && r3.d < 0, `백투백 방침 → ${d + 1}경기 결장 ${rested}; 휴식 없음 → 한계 상태 출전 ${playedHot}; 33세 휴식 없음 방침 → "${r3.r.msg.slice(-50)}" 관계 ${r3.d}`); }
    // L5 소식함: 감독 휴식 계획(핵심 선수 한계) → 직권 출전 → 실제 출전·감독 관계 악화
    { reset(); const p = top()[0], x = stfOf(u(), 'hc'), tr0 = x ? cPerson(x).trust : 0; G.S.rf[p.id] = 200; rlPlanMsg(G.S); const m = G.inbox.find(z => z.type === 'rest' && z.data.ids && z.data.ids.includes(p.id));
      const cat = m ? msgCat(m) : '', links = m ? msgLinks(m).map(l => l.v).join() : ''; resolve(m.id, 'play'); stepOne(); const played = lastBox().some(z => z.id === p.id), tr1 = x ? cPerson(x).trust : 0;
      // 기본안(감독 계획) → 휴식
      reset(); const q = top()[0]; G.S.rf[q.id] = 200; rlPlanMsg(G.S); const m2 = G.inbox.find(z => z.type === 'rest' && z.data.ids && z.data.ids.includes(q.id)); stepOne(); const rest2 = G.S.dnpLast[q.id] === 'limit' && m2.st === 'done';
      ok('L5', m && m.opts && m.def === 'ok' && /휴식 계획/.test(m.title) && played && tr1 < tr0 && rest2 && links.includes('roster'), `"${m && m.title}" (분류 ${cat}) → 직권 출전 ${played}, 감독 신뢰 ${tr0}→${tr1}; 기본안 → 휴식 ${rest2}`); }
    // L5b 실제 진행 흐름: 하루 진행 끝에 온 휴식 계획이 같은 진행에서 기한 처리되지 않고 다음 경기 전까지 열려 있다
    { reset(); const p = top()[0]; G.S.rf[p.id] = 200; const n0 = G.inbox.length; stepOne(); const m = G.inbox.slice(0, G.inbox.length - n0 + 1).find(z => z.type === 'rest' && z.data.ids && z.data.ids.includes(p.id) && z.data.d === G.S.day);
      const open = m && m.st !== 'done', links = m ? msgLinks(m).map(l => l.k || l.a).join() : '', key = m && m.opts.some(o => o.k === 'play') ? 'play' : 'rest'; if (m) resolve(m.id, key); stepOne(); const played = lastBox().some(z => z.id === p.id) === (key === 'play');
      ok('L5b', open && !/tteam/.test(links) && played, `진행 뒤 계획 "${m && m.title}" 열림 ${open}, 트레이드 링크 없음 ${!/tteam/.test(links)}, 직권 ${key} 반영 ${played}`); }
    // L6 전국 중계 경기 스타 휴식 → 리그 벌금 $100,000(재정 원장) · L7 시즌 5회째 경고·팬 −3
    { reset(); const t = u(), p = top()[0]; p.est = Math.max(p.est, 95); const d = nextDay(x => rlTVof(G.S, t, x) && x > G.S.day); stepTo(d); const c0 = (G.fin.cur.cash || 0); rlOrder(p.id, 'rest'); stepOne();
      const fm = G.inbox.find(m => m.type === 'league' && /벌금/.test(m.title)), c1 = G.fin.cur.cash || 0, led = G.fin.led.some(l => l.kind === 'fine');
      reset(); const q = top()[0]; q.est = Math.max(q.est, 95); G.S.rn[q.id] = 4; const d2 = nextDay(x => !rlTVof(G.S, t, x)); stepTo(d2); const f0 = G.metrics.fan; rlOrder(q.id, 'rest'); stepOne(); const wm = G.inbox.find(m => m.type === 'league' && /남용/.test(m.title));
      ok('L6', fm && Math.abs((c0 - c1) - RL_FINE) < 1e-9 && led, `${d + 1}경기(전국 중계) ${p.name} 휴식 → "${fm && fm.title}", 현금 ${(c1 - c0).toFixed(2)}M, 원장 기록 ${led}`);
      ok('L7', wm && G.S.rn[q.id] === 5 && G.metrics.fan <= f0 - 3 + 1e-9, `5번째 휴식 → "${wm && wm.title}", 팬 ${f0.toFixed(1)}→${G.metrics.fan.toFixed(1)}`); }
    // L8 결정성: 같은 시작에서 20일 진행 → 같은 결과·같은 휴식
    { reset(); stepTo(26); const a = JSON.stringify([G.S.rec, G.S.rn, Object.keys(G.S.inj).sort()]); reset(); stepTo(26); const b2 = JSON.stringify([G.S.rec, G.S.rn, Object.keys(G.S.inj).sort()]);
      ok('L8', a === b2, `20일 진행 두 번: 성적·휴식·부상 일치 ${a === b2}`); }
    // L9 세이브 왕복(피로·휴식·방침 보존) · 예전 세이브(필드 없음)도 진행
    { reset(); stepTo(14); const p = top()[0]; rlSetPol(p.id, 'b2b'); const before = JSON.stringify([G.S.rf, G.S.rn]); const sv = await packSave({ slot: 0 }), un = await unpackSave(sv.str); G = un.G; RNG.s = un.rng;
      const kept = JSON.stringify([G.S.rf, G.S.rn]) === before && findPlayer(p.id).rlp === 'b2b'; delete G.S.rf; delete G.S.rn; delete G.S.gap; delete G.S.tvw; delete G.S.rlFine; let err = null; try { for (let i = 0; i < 3; i++) stepOne(); } catch (e) { err = e.message; }
      ok('L9', kept && !err && G.S.rf && G.S.gap, `왕복 보존 ${kept}, 예전 세이브 3일 진행 오류 ${err || '없음'}`); }
    // L10 시즌 전체(AI): 스타 휴식·백투백 2차전 승률 < 50%·화면에 숫자 없음
    { reset(); const S0 = G.S; let w = 0, gN = 0; while (G.phase === 'reg') { const S = G.S, d = S.day, b2 = [...Array(30).keys()].map(t => rlB2B(S, t, d)); stepOne(); if (G.phase !== 'reg') break; for (const z of G.lastDay) { if (b2[z.h]) { gN++; w += z.ph > z.pa; } if (b2[z.a]) { gN++; w += z.pa > z.ph; } } if (G.S.day === 70) { G.__card = rlCard(); G.__rows = rlRows(); } }
      const rn = Object.values(S0.rn || {}).reduce((a, b) => a + b, 0), card = G.__card || '', cells = (card.match(/data-l="몸 상태">([^<]*<[^>]*>)?[^<]*/g) || []).join(' ');
      const words = (G.__rows || []).every(r => r.inj || FAT_WORD.includes(FAT_WORD[r.f])), noNum = !/\d/.test(cells.replace(/data-l="[^"]*"/g, ''));
      ok('L10', rn > 50 && gN > 300 && w / gN < .5 && w / gN > .35 && words && noNum && /B2B|휴식/.test(card), `시즌 휴식 ${rn}경기, 백투백 2차전 ${gN}경기 승률 ${(w / gN).toFixed(3)}, 몸 상태 칸 숫자 없음 ${noNum}`); }
    // L11 플레이오프 시작 피로에 정규시즌 막판 피로 반영
    { reset(); const p = top()[0]; G.S.rf[p.id] = 70; const S = G.S; fatInit(S); ok('L11', S.fat[p.id] >= rlPoSeed(p.id) && rlPoSeed(p.id) === 28, `정규시즌 피로 70 → 플레이오프 시작값 ${S.fat[p.id]}`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
