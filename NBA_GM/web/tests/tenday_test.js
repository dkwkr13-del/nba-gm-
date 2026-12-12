// 10일 계약 테스트(twoway.js tdSign·tdDay·tdSignUser, engine.js hsTick, 룰_CBA재정 §4-2): 1월 5일 이전 불가·빈 자리 필요·연봉 최저/174×10·같은 팀 2번 한도·
// 트레이드 불가·만료 뒤 FA·조기 종료 전액 지급(데드캡)·기간 안 재계약 불가·정규시즌 10일 미만 남으면 불가·막바지 하드십은 남은 날만큼
// 실행: node NBA_GM/web/tests/tenday_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(8, 'real'); startGame(2, 8); G.easy = true; let n = 0; while (!(G.phase === 'reg' && G.S.day >= 3) && n++ < 400) stepOne();
    const S = G.S, u = me(), Ru = G.teams[u];
    while (Ru.length > 14) cutPlayer(u, Ru.slice().sort((a, b) => a.est - b.est)[0], {}); for (const id of Object.keys(S.inj)) delete S.inj[id];
    const fa = () => G.fa.filter(p => !p.tw && !p.overseas && p.age < 36 && !p.slHold).sort((a, b) => b.est - a.est);
    S.day = 30; const p1 = fa()[0]; let r = tdSignUser(p1.id); ok('T1', !r.ok && !p1.td, `1월 5일 전(경기일 30) 일반 10일 계약 불가: ${r.msg}`);
    S.day = 40; r = tdSignUser(p1.id); const k = minHit(p1, G.year, 1) * 10 / 174;
    ok('T2', r.ok && p1.team === u && p1.td && p1.td.n === 1 && Math.abs(p1.sal - k) < 1e-9 && p1.pro && Math.abs(p1.pro.f - 10 / 174) < 1e-12 && p1.years === 1, `경기일 40 계약: 연봉 ${p1.sal.toFixed(4)} = 경력별 최저 ÷ 174 × 10 (${k.toFixed(4)})`);
    r = tdSignUser(fa()[0].id); ok('T3', !r.ok && Ru.length === 15, `빈 자리 없으면 불가: ${r.msg}`);
    const o = (u + 1) % 30, other = G.teams[o].slice().sort((a, b) => a.est - b.est)[0], tl = tradeLegal(u, [p1.id], o, [other.id], [], []);
    ok('T4', !tl.ok && /10일/.test(tl.msg), `트레이드 불가: ${tl.msg}`);
    const end = p1.td.end; let guard = 0; while (p1.td && guard++ < 12) { tdDay(S); if (p1.td) S.day++; }
    ok('T5', !p1.td && p1.team === null && G.fa.includes(p1) && tdCal(S.day + 1) > end && tdCal(S.day) <= end, `만료(달력 ${end}일까지) → FA, 경기일 ${S.day}에 종료 · 데드캡 없음`);
    S.day++; r = tdSignUser(p1.id); ok('T6', r.ok && p1.td.n === 2, `두 번째 10일 계약 가능 (${r.msg})`);
    p1.td.ch = 'let'; guard = 0; while (p1.td && guard++ < 12) { tdDay(S); if (p1.td) S.day++; } S.day++;
    r = tdSignUser(p1.id); ok('T7', !r.ok && !p1.td && tdCnt(p1, u) === 2, `같은 팀과 세 번째 10일 계약 불가: ${r.msg}`);
    const p2 = fa().find(p => p !== p1); r = tdSignUser(p2.id); const s2 = p2.sal, d0 = deadList(u).length; waive(p2.id);
    const de = deadList(u).slice(d0); ok('T8', r.ok && !p2.td && p2.team === null && de.length === 1 && Math.abs(de[0].amts[0] - s2) <= .0005, `조기 종료: 10일치 ${s2.toFixed(4)} 전액 데드캡 (${de.length}건, 원장 $1K 단위 ${de[0] ? de[0].amts[0] : '-'})`);
    r = signFA(p2.id); const r2 = tdSignUser(p2.id); ok('T9', !r.ok && !r2.ok && p2.team === null, `조기 종료 뒤 그 10일 안에는 재계약 불가: ${r.msg}`);
    S.day = 78; const p3 = fa().find(p => p !== p1 && p !== p2); r = tdSignUser(p3.id); ok('T10', !r.ok && !p3.td, `정규시즌 10일 미만 남음(경기일 78) → 불가: ${r.msg}`);
    S.day = 79; const t = (u + 3) % 30, Rt = G.teams[t]; const days = 174 - tdCal(79), h = fa().find(p => p !== p1 && p !== p2 && p !== p3); tdSign(t, h, true, 79);
    ok('T11', h.td && h.td.hs && Math.abs(h.sal - minHit(h, G.year, 1) * days / 174) < 1e-9 && h.td.end === 173 && days < 10, `막바지 하드십 10일 계약: 남은 ${days}일만큼 일할, 정규시즌 마지막 날(달력 173일) 종료`);
    S.day = 81; tdDay(S); ok('T12', !Object.values(G.teams).some(L => L.some(p => p.td)), '정규시즌 마지막 날 10일 계약 전부 종료');
    return out;
  });
  let f = 0; for (const [id, c, m] of R) { console.log((c ? 'PASS ' : 'FAIL ') + id + ' — ' + m); if (!c) f++; }
  if (errs.length) { console.log('FAIL E — 페이지 오류', errs.slice(0, 3)); f++; } else console.log('PASS E — 페이지 오류 0');
  await b.close(); process.exit(f ? 1 : 0);
})();
