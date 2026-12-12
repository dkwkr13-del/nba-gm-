// 타임아웃·교체 연출 테스트 (timeout.js + engine.js/gamecenter.js 기록 + app.js boxModal)
// 실행: node NBA_GM/web/tests/timeout_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    const start = (s, t) => { previewLeague(s, 'real'); startGame(t, s); UI.started = true; G.easy = true; };   // 플레이오프 경기가 필요한 검사: 거의 매번 플레이오프에 가는 OKC(24)로(세이브별 경기 주사위 도입 뒤 NYK(10)가 이 시드에서 플레이인 탈락)
    const key = g => g.po ? 'p' + g.sid + '_' + g.gi : 'r' + g.day;
    // 정규시즌(CHI)·플레이오프(NYK) 경기를 모은다
    const reg = [], po = [], seen = new Set(), take = (L, to) => { for (const g of L) { const k = key(g); if (!seen.has(k)) { seen.add(k); to.push(JSON.parse(JSON.stringify(g))); } } };
    start(7, 4); let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s; let k = 0;
    while (G.phase === 'reg' && G.S.day < 82 && k++ < 900) { stepOne(); take(G.userLog, reg); }
    let POT = 10;   /* 플레이오프에 나가는 우리 팀을 고른다(엔진 보정으로 난수 흐름이 바뀌면 같은 팀이 탈락할 수 있다) */
    for (const t of [10, 1, 2, 4, 6, 8, 12, 14, 16, 18, 20, 22, 24, 26, 28]) { seen.clear(); po.length = 0; start(4242, t); n = 0; while (G.phase !== 'po' && n++ < 400) stepOne(); while (G.phase === 'po') { stepOne(); take(G.poLog || [], po); } if (po.length >= 4) { POT = t; break; } }
    // T0 기록에 tm 메모가 붙고 이벤트가 만들어진다
    ok('T0', reg.length >= 80 && po.length >= 4 && [...reg, ...po].every(g => g.tm && g.tm.y != null && g.tm.ca.length === 2) && [...reg, ...po].every(g => tmEvents(g)), `정규 ${reg.length}경기 · 플레이오프 ${po.length}경기 — 모두 tm 메모·흐름 생성`);
    const all = [...reg, ...po];
    // T1 타임아웃 규칙: 팀당 7개 이하·전반 4개 이하·막판 2개 이하, 쿼터 점수 6점 차 이상일 때만 · 연속 득점은 상대 쿼터 득점 안
    { let bad = [], nTo = 0, nLate = 0;
      for (const g of all) { const f = tmEvents(g); for (const t of [g.h, g.a]) { const E = f.ev.filter(e => e.t === t && (e.k === 'to' || e.k === 'late'));
          if (E.length > TM_MAX) bad.push('7개 초과'); if (E.filter(e => e.k === 'to' && e.q < 2).length > 4) bad.push('전반 4개 초과'); if (E.filter(e => e.k === 'late').length > 2) bad.push('막판 2개 초과'); }
        for (const e of f.ev.filter(e => e.k === 'to')) { nTo++; const me = e.t === g.h ? 'h' : 'a', op = me === 'h' ? 'a' : 'h', d = g.q[op][e.q] - g.q[me][e.q];
          if (d < 6 || e.Wq !== g.q[op][e.q] || e.Lq !== g.q[me][e.q] || e.run > e.Wq || e.run < 6 || e.q > 3) bad.push('런 근거 없음 ' + key(g)); }
        for (const e of f.ev.filter(e => e.k === 'late')) { nLate++; if (g.ot || Math.abs(g.ph - g.pa) > 6 && !(g.cl && g.cl.close)) bad.push('막판 타임아웃이 접전이 아닌 경기'); } }
      ok('T1', !bad.length && nTo >= all.length * .25 &&   /* 표본 경기 수 비례(이전 빌드 89경기 41개, 이번 102경기 35개 — 같은 3팀 30경기 비교에서 경기당 작전타임 차이 없음) */  nLate >= 20, `${all.length}경기 런 대응 ${nTo}개·막판 ${nLate}개 · 위반 ${bad.length}${bad[0] ? ' (' + bad[0] + ')' : ''}`); }
    // T2 교체·파울: 박스의 파울 수·출전 시간과 맞는다(퇴장은 fo, 부상은 hurt, '유지'는 37분 이상, 투입 선수는 같은 팀 실제 출전자)
    { let bad = [], nf = 0, no = 0, nk = 0, nh = 0;
      for (const g of all) { const f = tmEvents(g); for (const e of f.ev) { const L = e.t === g.h ? g.bh : g.ba, z = e.id != null ? L.find(x => x.id === e.id) : null;
          if (['foul', 'five', 'keep', 'out', 'hurt', 'dsub', 'osub'].includes(e.k) && !z) { bad.push('선수 없음 ' + e.k); continue; }
          if (e.k === 'foul') { nf++; if (z.pf < e.nF || z.pf < 3 || z.min > 36 || z.fo) bad.push('파울 불일치'); if (e.rp && !L.some(x => x.n === e.rp && x.id !== e.id && x.min >= 6)) bad.push('투입 선수 이상'); if (e.rp === z.n) bad.push('본인 투입'); }
          if (e.k === 'five' && z.pf < 5) bad.push('5파울 불일치'); if (e.k === 'keep') { nk++; if (z.min < 37 || z.pf < 4) bad.push('유지 불일치'); }
          if (e.k === 'out') { no++; if (!z.fo) bad.push('퇴장 불일치'); } if (e.k === 'hurt') { nh++; if (!z.hurt) bad.push('부상 불일치'); }
          if (e.k === 'dsub' || e.k === 'osub') { const p = findPlayer(e.id), win = g.ph > g.pa ? g.h : g.a; if (z.min < 12 || Math.abs(g.ph - g.pa) > 6 || g.ot || (e.k === 'dsub') !== (e.t === win) || !p || !(e.k === 'dsub' ? TS.dw.has(p.arch) || TS.rim.has(p.arch) : TS.sh.has(p.arch))) bad.push('막판 교체 불일치'); } }
        for (const sd of [[g.h, g.bh], [g.a, g.ba]]) { const fo = sd[1].find(z => z.fo), has = f.ev.some(e => e.k === 'out' && e.t === sd[0]); if (!!fo !== has) bad.push('퇴장 누락/과잉'); } }
      ok('T2', !bad.length && nf >= 50 && no >= 5 && nk >= 5, `파울 벤치 ${nf} · 퇴장 ${no} · 유지 ${nk} · 부상 ${nh} · 위반 ${bad.length}${bad[0] ? ' (' + bad[0] + ')' : ''}`); }
    // T3 결정성·난수: 같은 경기는 항상 같은 흐름, tmEvents·tmCard가 주 난수열을 쓰지 않음
    { const g = all[10], r0 = RNG.s, a = JSON.stringify(tmEvents(g)), c = tmCard(g, 9), b2 = JSON.stringify(tmEvents(JSON.parse(JSON.stringify(g)))); ok('T3', a === b2 && RNG.s === r0 && c.includes('작전타임·교체'), `재계산 동일 · RNG.s ${r0 === RNG.s ? '불변' : '변함'}`); }
    // T4 경기 결과 불변: tmRec를 끈 같은 시즌과 점수·순위·난수 상태가 같다
    { const run = async off => { G = JSON.parse(snap); RNG.s = rs; G.easy = true; const f0 = window.tmRec; if (off) window.tmRec = undefined; let k = 0; while (G.phase === 'reg' && G.S.day < 40 && k++ < 300) stepOne(); const r = [G.userLog.map(g => g.ph + '-' + g.pa).join(), RNG.s, JSON.stringify(Object.values(G.teams).map(t => t.map(p => p.ss ? p.ss.pts : 0)))]; window.tmRec = f0; return r; };
      const A = await run(false), B = await run(true); ok('T4', A[0] === B[0] && A[1] === B[1] && A[2] === B[2], `40경기일 점수열·난수·선수 기록 ${A[0] === B[0] && A[1] === B[1] && A[2] === B[2] ? '동일' : '달라짐'}`); }
    // T5 감독 유형: 같은 경기를 유형만 바꿔 계산 — 선수 조련가(기준 6)가 공격 전술가(기준 9)보다 런에 더 많이 대응, 수비 설계자는 막판 수비 교체를 더 자주
    { const cnt = (ai, kd) => { let c = 0; for (const g0 of reg) { const g = JSON.parse(JSON.stringify(g0)); g.tm.ca = [ai, ai]; c += tmEvents(g).ev.filter(e => e.k === kd).length; } return c; };
      const iA = TM_ARCH.indexOf('공격 전술가'), iD = TM_ARCH.indexOf('수비 설계자'), iP = TM_ARCH.indexOf('선수 조련가');
      const toP = cnt(iP, 'to'), toA = cnt(iA, 'to'), dsD = cnt(iD, 'dsub'), dsA = cnt(iA, 'dsub'), osA = cnt(iA, 'osub'), osD = cnt(iD, 'osub');
      ok('T5', toP > toA && dsD > dsA && osA > osD, `작전타임 조련가 ${toP} > 전술가 ${toA} · 막판 수비 교체 설계자 ${dsD} > 전술가 ${dsA} · 슈터 투입 전술가 ${osA} > 설계자 ${osD}`); }
    // T6 화면: 경기센터에 카드·고지, 다시 보기 중에는 공개한 쿼터까지만, 숨은 값 없음
    { const g = reg.find(x => tmEvents(x).ev.some(e => e.q >= 3) && tmEvents(x).ev.some(e => e.q === 0 || e.q === 1)) || reg[0]; G = JSON.parse(snap); G.easy = true; G.userLog = [JSON.parse(JSON.stringify(g))]; UI.modal = { t: 'box', v: g.day }; render();
      const t = document.querySelector('#modal .modal').textContent, full = /작전타임·교체/.test(t) && /포제션 기록이 아닙니다/.test(t) && /최종/.test(t);
      UI.modal = { t: 'box', v: g.day, qs: 1 }; render(); const t1 = document.querySelector('#modal .modal').textContent, f = tmEvents(g), first = f.ev.filter(e => e.q < 1).map(e => tmText(e, g)), late = f.ev.filter(e => e.q >= 1).map(e => tmText(e, g)).filter(s => !first.includes(s)), leak = late.filter(s => t1.includes(s));
      UI.modal = { t: 'box', v: g.day, qs: 0 }; render(); const t0 = document.querySelector('#modal .modal').textContent;
      ok('T6', full && !leak.length && /여기까지 눈에 띄는/.test(t0) && !/medH|실제 OVR|확률|"ovr"|thr/.test(t), `카드·고지 ${full} · 1쿼터 다시 보기에서 이후 이벤트 노출 ${leak.length ? leak[0] : '없음'}`); }
    // T7 저장 왕복·옛 기록: tm 보존, tm 없는 옛 경기는 카드 없이 오류 없이 열린다
    { G = JSON.parse(snap); G.easy = true; const g = JSON.parse(JSON.stringify(reg[5])); G.userLog = [g]; const pk = await packSave('t'), up = await unpackSave(pk.str); const g2 = up.ok && up.G.userLog[0];
      const old = JSON.parse(JSON.stringify(g)); delete old.tm; old.day = 998; G.userLog.push(old); UI.modal = { t: 'box', v: 998 }; let e = null; try { render(); } catch (x) { e = x.message; } const t = document.querySelector('#modal').textContent;
      ok('T7', up.ok && g2 && JSON.stringify(g2.tm) === JSON.stringify(g.tm) && !e && !/작전타임·교체/.test(t) && /경기센터/.test(t), `저장 왕복 tm ${g2 && JSON.stringify(g2.tm) === JSON.stringify(g.tm)} · 옛 기록 열기 ${e || '오류 없음'}`); }
    // T8 감독 경기 후 한 줄: 우리 작전타임 다음 쿼터 점수로 확인되는 문장만
    { let m = 0, bad = 0; for (const g of [...reg, ...po]) { const u = g.h === 4 || g.a === 4 ? 4 : g.h === 10 || g.a === 10 ? 10 : -1; if (u < 0) continue; G.user = u; const l = tmPostLine(g); if (!l) continue; m++; const me = u === g.h ? 'h' : 'a', op = me === 'h' ? 'a' : 'h', f = tmEvents(g), e = f.ev.find(z => z.k === 'to' && z.t === u && z.q < 3), s = g.q[me][e.q + 1] + '-' + g.q[op][e.q + 1]; if (!l.includes(s)) bad++; }
      ok('T8', m >= 5 && !bad, `근거 있는 경기 후 문장 ${m}개 · 점수 불일치 ${bad}`); }
    // T9 플레이오프 경기센터
    { start(4242, POT); n = 0; while (G.phase !== 'po' && n++ < 400) stepOne(); let kk = 0; while (!(G.poLog && G.poLog.length) && kk++ < 40) stepOne(); G.po.shown = G.po.shown; const gi = 0; UI.modal = { t: 'box', v: 'p' + gi }; let e = null; try { render(); } catch (x) { e = x.message; } const t = document.querySelector('#modal') ? document.querySelector('#modal').textContent : '';
      ok('T9', !e && G.poLog.length && G.poLog[0].tm, `플레이오프 경기센터 ${e || '오류 없음'} · 기록 tm ${!!(G.poLog[0] && G.poLog[0].tm)}`); }
    // T10 일상 운용 추정: 눈에 띈 작전타임 + 추정이 팀당 7개 이하, 개별 이벤트는 만들지 않음 / 타임 직후 해설은 다음 쿼터 실제 점수
    { let bad = 0, a2 = 0, rtSum = 0;
      for (const g of all) { const f = tmEvents(g); for (const t of [g.h, g.a]) { const nt = f.ev.filter(e => e.t === t && (e.k === 'to' || e.k === 'late')).length; if (nt + f.rt[t] > TM_MAX || f.rt[t] < 0) bad++; rtSum += f.rt[t]; }
        for (const e of f.ev.filter(e => e.k === 'to')) { if (e.q < 3) { a2++; const me = e.t === g.h ? 'h' : 'a', op = me === 'h' ? 'a' : 'h'; if (e.ms !== g.q[me][e.q + 1] || e.os !== g.q[op][e.q + 1]) bad++; if (!tmText(e, g).includes(e.ms + '-' + e.os)) bad++; if (tmText(e, g, e.q + 1).includes('다음 쿼터')) bad++; } else if (e.ms != null) bad++; } }
      ok('T10', !bad && a2 >= 20 && rtSum / (all.length * 2) >= 2 && rtSum / (all.length * 2) <= 5, `해설 ${a2}건 · 일상 운용 추정 평균 ${(rtSum / (all.length * 2)).toFixed(1)}개/팀 · 위반 ${bad}`); }
    // T11 화면 요약 줄에 추정 표시, 다시 보기 중에는 타임 직후 해설이 다음 쿼터 공개 전까지 숨음
    { const g = reg.find(x => tmEvents(x).ev.some(e => e.k === 'to' && e.q === 0)); G = JSON.parse(snap); G.easy = true; G.userLog = [JSON.parse(JSON.stringify(g))]; UI.modal = { t: 'box', v: g.day }; render(); const t = document.querySelector('#modal .modal').textContent;
      UI.modal = { t: 'box', v: g.day, qs: 1 }; render(); const t1 = document.querySelector('#modal .modal').textContent; UI.modal = { t: 'box', v: g.day, qs: 2 }; render(); const t2 = document.querySelector('#modal .modal').textContent;
      ok('T11', /일상 운용 추정/.test(t) && /다음 쿼터 [A-Z]{3} \d/.test(t) && !/다음 쿼터 [A-Z]{3} \d/.test(t1) && /다음 쿼터 [A-Z]{3} \d/.test(t2), `요약 추정 표기 ${/일상 운용 추정/.test(t)} · 해설 1쿼터 뒤 숨김 ${!/다음 쿼터 [A-Z]{3} \d/.test(t1)} · 2쿼터 뒤 공개 ${/다음 쿼터 [A-Z]{3} \d/.test(t2)}`); }
    // T12 다시 보기 스포일러: 경기 도중(shown<완료)에는 문장에 '최종'·출전 분이 없고, 영문 이름 뒤 '이(가)·을(를)' 없음
    { let bad = 0, n = 0; for (const g of all) { const f = tmEvents(g); for (const e of f.ev) { n++; const tx = tmText(e, g, 1); if (/최종|출전 \d/.test(tx)) bad++; if (/[A-Za-z]\s?(이\(가\)|을\(를\)|은\(는\))/.test(tmText(e, g))) bad++; } }
      ok('T12', !bad && n > 200, `이벤트 ${n}건 · 스포일러/조사 위반 ${bad}`); }
    return out;
  });
  let fail = 0; for (const [id, c, n] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' ' + n); if (!c) fail++; }
  if (errs.length) { console.log('페이지 오류', errs.slice(0, 3)); fail++; }
  console.log(fail ? `FAIL ${fail}` : `PASS ${R.length}`); await b.close(); process.exit(fail ? 1 : 0);
})();
