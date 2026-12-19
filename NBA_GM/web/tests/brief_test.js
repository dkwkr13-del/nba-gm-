// 홈 '오늘의 브리핑'(brief.js) 테스트
// 실행: node NBA_GM/web/tests/brief_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1360, height: 1000 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = false; let n = 0;
    const u = me(), txt = () => { UI.page = 'home'; render(); const el = document.querySelector('.brief'); return el ? el.innerText.replace(/\s+/g, ' ') : ''; }, el = () => document.querySelector('.brief');
    // B0 개막 직전(프리시즌): 브리핑 존재, 개막까지 남은 일수 = 22 − G.t, 기존 '시즌 할 일' 카드 유지
    { const t = txt(); ok('B0', /오늘의 브리핑/.test(t) && t.includes(`정규시즌 개막 ${22 - G.t}일 뒤`) && /구단 상황/.test(t) && !!document.querySelector('.todo'), `프리시즌: 개막 ${22 - G.t}일 뒤 표시, 기존 '시즌 할 일' 카드 유지`); }
    G.easy = true; n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); G.easy = false; while (G.S.day < 33) stepOne();
    const SNAP = JSON.stringify(G), RS = RNG.s, reset = () => { G = JSON.parse(SNAP); RNG.s = RS; G.easy = false; };
    // B1 정규시즌: 결정 대기·마감·다음 경기·순위가 실제 상태와 일치
    { reset(); const S = G.S, crit = critPending(), t = txt(), g = S.sched[S.day].find(z => z.includes(u)), opp = g[0] === u ? g[1] : g[0], st = standings(conf(u)), rk = st.indexOf(u) + 1, r = S.rec[u];
      const items = [...el().querySelectorAll('.bcol:first-child .bi')], badges = el().querySelector('.bc');
      ok('B1', crit.length && crit.slice(0, 3).every(m => t.includes(m.title)) && t.includes(`다음 경기 ${g[0] === u ? 'vs' : '@'} ${teamName(opp)}`) && t.includes(`트레이드 마감 ${DEADLINE_DAY - S.day}경기 뒤`) && t.includes(`${DEADLINE_DAY - S.day}경기 뒤 — 마감`)
        && t.includes(`${rk}위 · ${r[0]}승 ${r[1]}패`) && badges && +badges.textContent === items.length, `결정 ${crit.length}건 중 3건 표시·다음 경기 ${teamName(opp)}·마감 ${DEADLINE_DAY - S.day}경기 뒤·${rk}위 ${r[0]}-${r[1]}·배지 ${badges && badges.textContent}=항목 ${items.length}`); }
    // B2 부상·몸 상태·복귀 관리가 실제 상태에서 나온다
    { reset(); const S = G.S; for (const p of G.teams[u]) delete S.inj[p.id]; S.rf = {}; S.ret = {};   /* 스냅숏 시점의 실제 부상·복귀 관리를 비우고 시험 상태만 둔다 */
      const R = rlTop(u).filter(p => p.mpg > 0); S.inj[R[2].id] = { g: 9, txt: '발목 염좌', g0: 9 }; S.rf[R[0].id] = 95; S.ret = S.ret || {}; S.ret[R[1].id] = { g: 12, lim: 4, rust: 0 }; const t = txt();
      ok('B2', t.includes('부상 결장 1명') && t.includes(`${R[2].name} 약 9경기`) && t.includes('몸이 무거운 주전') && t.includes(R[0].name) && t.includes('복귀 관리 중 1명') && t.includes(R[1].name), `부상 ${R[2].name} 9경기·무거운 ${R[0].name}·복귀 관리 ${R[1].name}`);
      // 부상 선수가 없어지면 항목도 사라진다
      delete S.inj[R[2].id]; S.rf = {}; S.ret = {}; const t2 = txt(); ok('B2b', !t2.includes('부상 결장') && !t2.includes('몸이 무거운') && !t2.includes('복귀 관리 중'), '상태가 풀리면 항목도 사라짐'); }
    // B3 응답 대기 중인 협상·제안이 '곧 닥칠 일'에 남은 일수와 함께 나오고, 답이 오면 사라진다
    { reset(); const g = (() => { for (const t of [...Array(30).keys()].filter(t => t !== u)) for (const x of G.teams[u].filter(p => p.est >= 70).sort((a, b) => a.est - b.est)) for (const q of G.teams[t].filter(p => !isCore(t, p)).sort((a, b) => a.est - b.est).slice(0, 4)) { const d = { give: [x.id], get: [q.id], gp: [], tp: [] }; if (!legalD(d, t).ok) continue; const e = aiTradeEval(t, [x], [q], [], []); if (e.gain >= e.need + 4) return { t, x, q }; } return null; })();
      const c = openTradeTalk(g.t, [g.x.id], [g.q.id]); dealAct(c.id, { k: 'offer' }); const d0 = waitLeft(c.wait), t = txt(), has = t.includes(`${teamName(g.t)} 트레이드 제안 — 답 대기`) && t.includes(`${c.wait.when} 소식함으로 답이 옵니다`);
      const btn = [...el().querySelectorAll('[data-a=tview]')].find(z => +z.dataset.v === c.id); let k = 0; while (c.wait && k++ < 6) stepOne(); const t2 = txt(); ok('B3', has && !!btn && !t2.includes('트레이드 제안 — 답 대기'), `대기 ${d0}일 표시·대화 버튼 ${!!btn}·답신 뒤 항목 사라짐 ${!t2.includes('트레이드 제안 — 답 대기')}`); }
    // B4 숨은 값 비노출: (a) 케미·감독 입지는 같은 말 구간 안에서 숨은 값만 바꿔도 같은 말(추세 문구 제외) (b) 피로 값(회복 반영값 포함)은 화면에 나오지 않는다
    { reset(); const S = G.S, C = ensureChem(), R = rlTop(u).filter(p => p.mpg > 0); S.rf = {};
      const norm = h => h.replace(/ · (좋아지는 중|나빠지는 중|큰 변화 없음)/g, '');   /* 라커룸 추세 문구는 값에 따라 바뀌는 '말'이다 */
      const setH = (ch, hs) => { C.v[u] = ch; C.shock[u] = 0; hsAdd(u, hs - hsOf(u)); };
      setH(52, 34); txt(); const A = norm(el().innerHTML); setH(62, 51); const a = txt(), B1 = norm(el().innerHTML);
      const sameBand = chWord(52) === chWord(62) && hsWords(34) === hsWords(51);
      for (const p of R.slice(0, 8)) S.rf[p.id] = 88.37; const Fm = rlRecov(S, u, S.day), c = txt(), vals = [88.37, ...Object.values(Fm)], leaks = vals.flatMap(v => [v.toFixed(2), v.toFixed(1)]).filter(x => c.includes(x));
      ok('B4', sameBand && A === B1 && !/%|신뢰도|수락|확률|OVR|잠재/.test(c) && !leaks.length, `케미·입지 같은 말 구간 → 같은 말 ${A === B1}, 피로 88.37·회복 반영값 ${vals.length}개가 화면에 노출 ${leaks.length}건`); }
    // B5 읽기 전용: 그리는 동안 게임 상태·난수열 불변
    { reset(); const s0 = JSON.stringify(G), r0 = RNG.s; for (let i = 0; i < 3; i++) { briefCard(); txt(); } ok('B5', JSON.stringify(G) === s0 && RNG.s === r0, '브리핑 3번 그려도 G·RNG.s 불변'); }
    // B6 클릭: 소식함 항목 → 소식함 + 그 메시지 선택, 이동 버튼 → 해당 화면, 소식 더 보기 → 리그 분류
    { reset(); txt(); const m0 = critPending()[0], bm = el().querySelector('[data-a=bmsg]'); bm.click(); const toInbox = UI.page === 'inbox' && UI.msgSel === m0.id;
      const res = []; for (const [act, v, sub] of [['go', 'roster'], ['go', 'trade'], ['go', 'staff', 'tac'], ['go', 'league']]) { txt(); const b = [...el().querySelectorAll(`[data-a=${act}]`)].find(z => z.dataset.v === v && (!sub || z.dataset.s === sub)); if (b) { b.click(); res.push(UI.page === v && (!sub || UI.tab[v] === sub)); } }
      txt(); el().querySelector('[data-a=bnews]').click(); const news = UI.page === 'inbox' && UI.ibx.cat === 'league';
      ok('B6', toInbox && res.length >= 3 && res.every(Boolean) && news, `소식함 메시지 열기 ${toInbox}, 이동 버튼 ${res.length}개 ${res.every(Boolean)}, 리그 소식 더 보기 ${news}`); }
    // B7 비어 있을 때: 처리할 일이 없으면 그렇게 말한다(없는 일을 만들지 않는다)
    { reset(); for (const m of G.inbox) if (m.opts && m.st !== 'done') { m.st = 'done'; m.res = 'x'; } G.S.inj = {}; G.S.rf = {}; G.S.ret = {}; const t = txt(); ok('B7', t.includes('지금 처리할 일이 없습니다') && !/처리할 일 있음/.test(t) && !el().querySelector('.bc').textContent, '결정·부상 없음 → 빈 상태 문구, 헤더 경고 없음'); }
    // B8 모든 단계에서 렌더(오류 없음): 프리시즌 → 정규시즌 → 플레이오프 → 드래프트 → 오프시즌, 단계별 고유 항목
    { reset(); G.easy = true; const seen = {}; let k = 0; const look = ph => { seen[ph] = txt(); };
      while (G.phase !== 'po' && k++ < 400) stepOne(); look('po'); const N = typeof poNextOpp === 'function' ? poNextOpp(u) : null;
      while (G.phase !== 'draft' && k++ < 2500) stepOne(); look('draft'); const d = G.draft; const mine = d.seq.map((t, i) => t === u ? i + 1 : 0).filter(Boolean);
      while (d.i < 60) { if (d.seq[d.i] === u) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); } draftFinish(); k = 0; while (G.phase !== 'off' && k++ < 50) stepOne(); look('off');
      ok('B8', (!N || seen.po.includes(`vs ${teamName(N.opp)}`)) && /플레이오프/.test(seen.po) && seen.draft.includes(`우리 지명 순번 ${mine.join(', ')}번`) && seen.off.includes('오늘의 브리핑') && seen.off.includes('페이롤') && !!document.querySelector('.brief'),
        `플레이오프(${N ? teamName(N.opp) : '대진 대기'})·드래프트(순번 ${mine.join(',')})·오프시즌 모두 렌더`);
      G.easy = false; }
    // B9 사용자 구단이 없을 때(휴식 시즌) 오류 없이 빈 문자열
    { reset(); const keep = G.user; G.user = null; let r, err = null; try { r = briefCard(); } catch (e) { err = e.message; } G.user = keep; ok('B9', r === '' && !err, `사용자 구단 없음 → '' (${err || '오류 없음'})`); }
    // B8b 플레이오프 진출 구단: 다음 상대·시리즈 전적이 브리핑에 나온다(경기 사이 갱신)
    { let hit = null; for (const t0 of [4, 9, 13, 20, 23, 1, 2]) { localStorage.clear(); previewLeague(7, 'real'); startGame(t0, 7); UI.started = true; G.easy = true; let k = 0; while (G.phase !== 'po' && k++ < 1400) stepOne(); const me0 = me(); if (!G.po.seeds.E.concat(G.po.seeds.W).includes(me0)) continue;
        k = 0; while (!(poNextOpp(me0) && poNextOpp(me0).live) && k++ < 30) stepOne(); if (poNextOpp(me0) && poNextOpp(me0).live) { hit = t0; break; } }
      const N = hit != null ? poNextOpp(me()) : null; const t = N ? (UI.page = 'home', render(), document.querySelector('.brief').innerText.replace(/\s+/g, ' ')) : '';
      let t2 = ''; if (N) { const gi0 = N.gi; let k = 0; while (poNextOpp(me()) && poNextOpp(me()).gi === gi0 && k++ < 6) stepOne(); const N2 = poNextOpp(me()); UI.page = 'home'; render(); t2 = N2 ? document.querySelector('.brief').innerText.replace(/\s+/g, ' ') : 'end'; var N2v = N2; }
      ok('B8b', !!N && t.includes(`${G.po.rounds[N.r]} ${N.gi}차전 vs ${teamName(N.opp)}`) && t.includes('시리즈') && (t2 === 'end' || (N2v && t2.includes(`${N2v.gi}차전`) && N2v.gi !== N.gi)), `팀 ${hit}: ${N ? `${G.po.rounds[N.r]} ${N.gi}차전 vs ${teamName(N.opp)}` : '진출 팀 못 찾음'} → 다음 경기 뒤 갱신`); }
    return out;
  });
  // B10 좁은 화면: 360/390/768/1024에서 가로 넘침 없음 + 브리핑 카드가 화면 안
  const W = [];
  for (const w of [360, 390, 768, 1024, 1360]) { await pg.setViewportSize({ width: w, height: 900 }); const r = await pg.evaluate(() => { previewLeague(4242, 'real'); startGame(4, 4242); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 60) stepOne(); while (G.S.day < 33) stepOne(); G.easy = false; UI.page = 'home'; render(); const e = document.querySelector('.brief').getBoundingClientRect(), d = document.documentElement; return { over: d.scrollWidth - d.clientWidth, right: Math.round(e.right), vw: d.clientWidth }; }); W.push([w, r.over <= 0 && r.right <= r.vw, `${w}px 가로 넘침 ${r.over}px · 카드 오른쪽 ${r.right}/${r.vw}`]); }
  R.push(['B10', W.every(x => x[1]), W.map(x => x[2]).join(' / ')]);
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} ${n}`); if (c) pass++; }
  console.log(`${pass}/${R.length} PASS, 페이지 오류 ${errs.length}`); if (errs.length) console.log(errs.slice(0, 5).join('\n'));
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
