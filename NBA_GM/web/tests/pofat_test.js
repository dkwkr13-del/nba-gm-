// 플레이오프 피로·부상·출전 시간 관리(fatigue.js) + 직원 반문 대화(stafftalk.js) 테스트
// 실행: node NBA_GM/web/tests/pofat_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    for (const t0 of [4, 9, 13, 20, 23, 1, 2]) { localStorage.clear(); previewLeague(7, 'real'); startGame(t0, 7); G.easy = true; let n = 0; while (G.phase !== 'po' && n++ < 1400) stepOne(); while (G.po.pi && !G.po.pi.done) poPlayDay();   /* 플레이인(7~10위, 이틀)을 마치고 1라운드 대진이 나온 상태에서 시작 */ if (G.po.seeds.E.includes(me()) || G.po.seeds.W.includes(me())) break; }
    const u = me(), snap = JSON.stringify(G), rs = RNG.s; const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = true; UI.modal = null; };
    const runPO = () => { let k = 0; const hist = []; while (G.phase === 'po' && G.po.ran < 4 && k++ < 40) { const r0 = G.po.ran; poPlayDay(); const h = Object.assign({}, G.S.fat); Object.defineProperty(h, 'r0', { value: r0 }); hist.push(h); } return hist; };
    // F1 피로는 실제 출전 분에서 쌓이고, 짧게 돌리는 감독의 주전일수록 많이 쌓인다. 숫자는 화면에 없다
    { fresh(); const S = G.S, f0 = Object.keys(S.fat).length; const hist = runPO(); const peak = {}, pk1 = {}; for (const h of hist) for (const id in h) { peak[id] = Math.max(peak[id] || 0, h[id]); if (h.r0 === 0) pk1[id] = Math.max(pk1[id] || 0, h[id]); }
      const byDepth = { 7: [], 8: [], 9: [] }; for (const s of G.po.series.filter(s => s.round === 0)) for (const t of [s.a, s.b]) { const top = G.teams[t].filter(p => !G.S.inj[p.id] && !(G.S.ret && G.S.ret[p.id] && G.S.ret[p.id].lim > 0)).sort((a, c) => c.est - a.est)[0];   /* 부상으로 빠진 에이스는 출전 분이 없으니 뛰는 1옵션을 본다(부상 복귀 출전 제한 중인 선수도 같은 이유로 뺀다) */ if (top && pk1[top.id] != null) byDepth[poDepth(t)].push(pk1[top.id]); }   /* 같은 1라운드 안의 최고치로 비교 — 누가 더 오래 살아남았는지(경기 수)가 섞이지 않게 */
      const av = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, a7 = av(byDepth[7]), a9 = av(byDepth[9]), hi = Object.values(peak).filter(v => v > 60).length;
      ok('F1', f0 > 0 && hi > 0 && (a7 == null || a9 == null || a7 > a9), `시작값 ${f0}명 · 피로 '무거움' 이상 도달 ${hi}명 · 팀 1옵션 최고 피로 평균: 7인 로테이션 ${a7 == null ? '-' : a7.toFixed(0)} vs 9인 ${a9 == null ? '-' : a9.toFixed(0)}(숨김 값, 검증 로그만)`); }
    // F2 감독 판단: 피로 구간에 따라 출전 상한, 유형·탈락 위기·7차전에 따라 다르다. 상한은 출전 분 계획(합 240)에 반영
    { fresh(); const S = G.S; for (const q of G.teams[u]) { delete S.inj[q.id]; if (S.ret) delete S.ret[q.id]; } const p = G.teams[u].slice().sort((a, c) => c.est - a.est)[0], x = stfOf(u, 'hc'), a0 = x.arch;   /* 부상 중이면 활성 명단에서 빠지고, 복귀 직후 출전 제한(S.ret, 26분)이 걸려 있으면 피로 상한 대신 그 제한이 적용되므로 둘 다 정리 */
      S.fat[p.id] = 85; x.arch = '시스템 코치'; const c85 = poCoachCap(S, u, p); S.poElim = { [u]: 1 }; const cE = poCoachCap(S, u, p); S.poElim = {}; x.arch = '데이터 분석가'; S.fat[p.id] = 75; const cA = poCoachCap(S, u, p); x.arch = '베테랑 멘토'; const cV = poCoachCap(S, u, p);
      S.fat[p.id] = 110; x.arch = '시스템 코치'; const cR = poCoachCap(S, u, p); S.poGi = 7; const c7 = poCoachCap(S, u, p); S.poGi = 0;
      const act = promoteTargets(activeOf(S, u).sort((a, c) => c.est - a.est), u, poGMPG(u)).slice(0, 10), Mr = poMins(S, u, act), sumR = Mr.reduce((a, v) => a + v, 0); S.fat[p.id] = 0; const M0 = poMins(S, u, act); x.arch = a0;
      ok('F2', c85 === 32 && cE === 36 && cA === 32 && cV === 36 && cR === 0 && c7 === 36 && Math.abs(sumR - 240) < .01 && Mr[act.indexOf(p)] === 0 && M0[act.indexOf(p)] > 30, `피로 85: 시스템 코치 ${c85}분 · 탈락 위기 ${cE}분 · 피로 75: 분석가 ${cA}분/베테랑 멘토 ${cV}분 · 110: ${cR === 0 ? '휴식' : cR} · 7차전 ${c7}분 · 휴식 시 계획 합 ${sumR.toFixed(0)}분`); }
    // F3 경기 중 부상: 그 경기 박스에 일찍 빠진 표시, 다음 경기부터 결장(1경기짜리는 참고 뛴다, 룰_경기엔진 '플레이오프 부상'). 정규시즌 부상도 플레이오프 경기마다 회복
    { fresh(); const S = G.S, q = G.teams[u].slice().sort((a, c) => c.est - a.est)[1]; S.inj[q.id] = { g: 2, txt: '발목 염좌', g0: 2 }; const seen = []; let k = 0;
      while (S.inj[q.id] && k++ < 10) { poPlayDay(); seen.push(S.inj[q.id] ? S.inj[q.id].g : 0); }
      fresh(); const ofp = fatPost; let nh = 0, nThru = 0, injOk = true; fatPost = function (S, s, sid, g, x, bx) { const H = Object.keys(S.poHurt || {}).map(Number); nh += H.length; ofp(S, s, sid, g, x, bx); for (const id of H) { if (S.inj[id]) continue; if (S.poThru && S.poThru[id]) nThru++; else injOk = false; } };
      let hurt = null, after = null; for (let i = 0; i < 40 && G.po.ran < 4; i++) { poPlayDay(); for (const g of G.poLog) for (const z of g.bh.concat(g.ba)) if (z.hurt && !hurt) hurt = { z, gi: G.poLog.indexOf(g) }; if (hurt) break; }
      if (!hurt) { /* 우리 경기에서 안 나왔으면 리그 전체 결장 기록으로 */ }
      while (G.po.ran < 4) poPlayDay(); fatPost = ofp; const poInj = nh; if (hurt) { poPlayDay(); const nx = G.poLog.slice(hurt.gi + 1).find(g => g.bh.concat(g.ba).length); after = nx ? !nx.bh.concat(nx.ba).some(z => z.id === hurt.z.id) : null; }
      ok('F3', seen.length === 2 && seen[0] === 1 && seen[1] === 0 && nh > 0 && injOk && nThru < nh && (hurt ? hurt.z.min < 36 : true), `정규시즌 부상(2경기) → 플레이오프 경기마다 ${seen.join('→')} · 우리 경기 중 부상 ${hurt ? `${hurt.z.n} ${hurt.z.min}분 출전 뒤 이탈, 다음 경기 ${after === null ? '시리즈 종료' : after ? '결장' : '출전(오류)'}` : '없음(이 시드)'} · 리그 플레이오프 경기 중 부상 ${poInj}건 → 결장 등록 ${poInj - nThru}건·1경기짜리 참고 뛰기 ${nThru}건(그 밖 누락 없음 ${injOk})`); }
    // F4 먼저 끝낸 팀은 쉬는 날 회복(−25)
    { fresh(); const S = G.S; let idle = null; for (let i = 0; i < 30 && G.po.ran < 4; i++) { const r = G.po.ran, before = Object.assign({}, S.fat); poPlayDay(); const done = G.po.series.filter(z => z.round === r && !z.live && z.games.length < 7 && G.po.ran === r);
        for (const z of done) { const w = G.teams[z.w].find(p => before[p.id] > 30); if (w && !z.games.slice(-1)[0].includes(-1) && S.fat[w.id] != null && G.po.series.filter(y => y.round === r && y.live).length) { const b0 = S.fat[w.id]; poPlayDay(); if (G.po.ran === r) idle = [b0, fatOf(S, w.id)]; break; } } if (idle) break; }
      ok('F4', !idle || idle[1] <= Math.max(0, idle[0] - 24.9), idle ? `시리즈를 먼저 끝낸 팀 선수 피로 ${idle[0].toFixed(0)} → 쉬는 날 뒤 ${idle[1].toFixed(0)}(숨김 값)` : '대기 상황 없음(이 시드)'); }
    // F5 트레이너 대화(복귀 제한): 위험 높으면 단축 거절·같은 요청 반복엔 같은 답, 위험 낮으면 타협안 → 수락 시 실제 제한 경기 수 변경. 직권 해제는 관계 악화
    { fresh(); G.phase = 'reg'; const S = G.S, p = G.teams[u].slice().sort((a, c) => c.est - a.est)[2]; S.ret = S.ret || {}; delete S.inj[p.id];
      p.injH = [{ y: G.year, d: 30, k: '햄스트링', g: 40 }, { y: G.year - 1, d: 20, k: '햄스트링', g: 12 }, { y: G.year - 2, d: 20, k: '햄스트링', g: 9, re: true }]; S.ret[p.id] = { g: 20, rust: 2, lim: 8 };
      const o1 = stkOpen('ret', p.id), w1 = stkSay('why'), why = G.stk.log.slice(-1)[0][1]; stkSay('short'); const a1 = G.stk.log.slice(-1)[0][1], off1 = G.stk.offer; stkSay('short'); const a2 = G.stk.log.slice(-1)[0][1];
      const tr0 = stPerson(stfOf(u, 'med'), 'med').trust; stkSay('force'); const lim1 = S.ret[p.id].lim, tr1 = stPerson(stfOf(u, 'med'), 'med').trust;
      p.injH = [{ y: G.year, d: 30, k: '발목 염좌', g: 11 }]; S.ret[p.id] = { g: 20, rust: 2, lim: 8 }; stkOpen('ret', p.id); stkSay('short'); const off2 = G.stk.offer; stkSay('accept'); const lim2 = S.ret[p.id].lim;
      ok('F5', o1.ok && /3번째/.test(why) && !off1 && /어렵/.test(a1) && /같습니다/.test(a2) && lim1 === 0 && tr1 < tr0 && off2 && lim2 === off2.v && lim2 < 8 && !/\d+\.\d/.test(why),
        `근거: "${why.slice(0, 60)}…" · 고위험 단축 → "${a1.slice(0, 24)}…" · 반복 → "${a2.slice(0, 16)}…" · 직권 해제 제한 ${lim1}·관계 ${tr0}→${tr1} · 저위험 타협 "${off2 && off2.l}" 수락 → 제한 ${lim2}경기`); }
    // F6 감독 대화(플레이오프 출전 시간): 피로 큰 주전 '더 뛰게' 거절(탈락 위기 아님), '줄여 달라' 수용 → 실제 출전 계획 변경. 시리즈 논거는 상황이 맞을 때만
    { fresh(); poPlayDay(); const S = G.S, N = poNextOpp(u), p = G.teams[u].filter(z => !S.inj[z.id]).sort((a, c) => c.est - a.est)[0]; S.fat[p.id] = 88; const k = stkFatCtx(p);
      stkOpen('fat', p.id); stkSay('more'); const m1 = G.stk.log.slice(-1)[0][1], o1 = G.stk.offer; stkSay('series'); const s1 = G.stk.log.slice(-1)[0][1];
      stkSay('less'); const off = G.stk.offer; stkSay('accept'); const capSet = S.poCap[p.id], act = promoteTargets(activeOf(S, u).sort((a, c) => c.est - a.est), u, poGMPG(u)).slice(0, 10), plan = poMins(S, u, act)[act.indexOf(p)];
      ok('F6', N && N.live && (k.elim || k.g7 || (!o1 && /반대/.test(m1))) && /논리는 잘 안 맞|지면 끝|여유/.test(s1) && off && capSet && capSet.v === off.v && (off.v === 'rest' ? plan === 0 : plan <= off.v + .01),
        `'${FAT_WORD[fatBand(88)]}' 주전 더 뛰게 → "${m1.slice(0, 30)}…" · 시리즈 논거(${k.my.join('-')}) → "${s1.slice(0, 26)}…" · 줄이기 합의 "${off && off.l}" → 다음 경기 계획 ${plan.toFixed(0)}분`); }
    // F7 직권 지시: 감독 관계 악화, 우리 지시가 감독 판단보다 우선
    { fresh(); poPlayDay(); const S = G.S, p = G.teams[u].filter(z => !S.inj[z.id]).sort((a, c) => c.est - a.est)[0], x = stfOf(u, 'hc'); S.fat[p.id] = 70 + (FAT_SHIFT[x && x.arch] || 0); const t0 = stPerson(x, 'hc').trust;   /* 감독 유형별 피로 기준 차(FAT_SHIFT)를 더해 감독이 보는 피로를 70으로 맞춘다 */
      stkOpen('fat', p.id); stkSay('more'); stkSay('force'); const t1 = stPerson(x, 'hc').trust, c = S.poCap[p.id];
      ok('F7', c && c.v === 'none' && c.by === 'force' && poCapOf(S, u, p) === 48 && poCoachCap(S, u, p) < 48 && t1 < t0 && G.mem.some(m => m.who === 'CO' + x.id && /직권/.test(m.text)), `감독 판단 ${poCapWord(poCoachCap(S, u, p))} → 직권 ${poCapWord(poCapOf(S, u, p))} · 관계 ${t0}→${t1}`); }
    // F8 개발 코치 대화(훈련 효과): 나이에 안 맞는 포커스였으면 인정하고 다음 시즌 포커스 제안 → 수락 시 실제 포커스 변경. 맞았으면 방어
    { fresh(); G.phase = 'off'; const St = ensureStaff(), x = St.t[u].dev, q0 = x.q; x.q = .8; const p = G.teams[u].slice().sort((a, c) => c.age - a.age)[0]; St.res[p.id] = { y: G.year, f: 'skill', tier: 0, inj: false, pt: 0 }; stPerson(x, 'dev').trust = 0;
      stkOpen('trn', p.id); stkSay('why'); const w = G.stk.log.slice(-1)[0][1]; stkSay('method'); const m = G.stk.log.slice(-1)[0][1], off = G.stk.offer; stkSay('accept'); const f1 = trFocus(p);
      const y = G.teams[u].slice().sort((a, c) => a.age - c.age)[0]; St.res[y.id] = { y: G.year, f: 'skill', tier: 0, inj: false, pt: 0 }; stkOpen('trn', y.id); stkSay('method'); const m2 = G.stk.log.slice(-1)[0][1], off2 = G.stk.offer; x.q = q0;
      ok('F8', p.age >= 30 && /맞지는 않았|인정/.test(w + m) && off && f1 === off.v && !off2 && /맞았|바꿀 이유/.test(m2), `${p.name}(${p.age}세, 기술 훈련) → "${m.slice(0, 30)}…" · 수락 → 포커스 ${TR_KO[f1]} · ${y.name}(${y.age}세) → "${m2.slice(0, 30)}…"`); }
    // F9 자연어: 핵심어로 의도, 못 읽으면 되묻는다. 숨은 수치는 대화에 없다
    { fresh(); G.phase = 'reg'; const S = G.S, p = G.teams[u][3]; S.ret = S.ret || {}; delete S.inj[p.id]; p.injH = [{ y: G.year, d: 30, k: '무릎 타박상', g: 14 }]; S.ret[p.id] = { g: 18, rust: 1, lim: 6 };
      stkOpen('ret', p.id); stkText('그렇게 판단한 이유가 뭐죠?'); const a = G.stk.log.slice(-1)[0][1]; stkText('오늘 날씨 좋네요'); const b = G.stk.log.slice(-1)[0][1]; stkText('좀 줄일 수 없을까요'); const c = G.stk.log.slice(-1)[0][1];
      const all = G.stk.log.map(z => z[1]).join(' '); ok('F9', /무릎 타박상/.test(a) && /무엇을 원하시는지/.test(b) && /줄|어렵|풀죠/.test(c) && !/\d\.\d|위험 점수|피로 \d/.test(all), `"이유" → "${a.slice(0, 26)}…" · 무관한 말 → "${b.slice(0, 20)}…" · "줄일 수" → "${c.slice(0, 22)}…"`); }
    // F10 UI: 전술 탭 플레이오프 출전 시간 카드(말만) → '감독과 상의' 버튼 → 대화 모달 칩·입력 → 닫기. 부상 탭 '트레이너와 상의'
    { fresh(); poPlayDay(); UI.started = true; go('staff', 'tac'); const main = document.querySelector('.main').textContent, has = /플레이오프 출전 시간·몸 상태/.test(main);
      const bt = document.querySelector('[data-a=stkopen]'); bt.click(); const md = document.querySelector('#modal').textContent, chips = document.querySelectorAll('#modal [data-a=stkact]').length;
      document.querySelector('#modal [data-a=stkact][data-k=why]').click(); const md2 = document.querySelector('#modal .chat').textContent; document.querySelector('#modal [data-a=stkclose]').click();
      const card = [...document.querySelectorAll('.card')].find(e => /플레이오프 출전 시간·몸 상태/.test(e.textContent)), ct = card ? card.textContent : '', noNum = !/피로 ?\d|\d+\.\d/.test(ct) && FAT_WORD.some(w => ct.includes(w));
      ok('F10', has && chips >= 5 && /감독/.test(md) && md2.length > 40 && !UI.modal && noNum, `카드 ${has} · 대화 선택지 ${chips}개 · 근거 답변 ${md2.length}자 · 화면에 피로 수치 없음 ${noNum}`); }
    // F11 세이브 왕복: 진행 중 대화·피로·출전 조정 유지
    { fresh(); poPlayDay(); const S = G.S, p = G.teams[u].filter(z => !S.inj[z.id])[0]; stkOpen('fat', p.id); stkSay('why'); const pk = await packSave('t'); const st = JSON.stringify([G.stk, S.fat, S.poCap]);
      const r = await unpackSave(pk.str); const same = r && r.ok !== false ? JSON.stringify([r.G ? r.G.stk : G.stk, (r.G || G).S.fat, (r.G || G).S.poCap]) === st : null;
      ok('F11', same === true, `세이브 봉투 왕복 ${same === null ? '(unpack 형식 미확인)' : same}`); }
    return out;
  });
  for (const [id, c, n] of R) console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`);
  if (errs.length) console.log('page errors:', errs.slice(0, 3));
  const p = R.filter(x => x[1]).length; console.log(`${p}/${R.length} passed`); await b.close(); process.exit(p === R.length && !errs.length ? 0 : 1);
})();
