// AI 구단 자체 드래프트 보드 테스트: 빅보드 대비 현실적 괴리·1~3순위 규칙·정보 접근권한(N11)·재현성(세이브 스컴 방지)·니즈·스카우팅 투자·화면
// 실행: node NBA_GM/web/tests/aidraft_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, cond, note) => out.push([id, !!cond, note || '']);
    const setWins = s => { G.wins = {}; for (let t = 0; t < 30; t++) G.wins[t] = 20 + Math.floor(hrand('w', s, t) * 45); };
    const runDraft = () => { const d = G.draft; while (d.i < 60) aiPickAt(d.i); return d.log.map(e => e.id); };
    // D1 현실적 괴리: 1라운드 평균 |빅보드-지명| 2~7, 최대 REACH 15 이내, 1~3순위는 빅보드 존중(클래스당 서프라이즈 최대 1회)
    { const st = []; let surp = 0, top3ok = true;
      for (const s of [3, 7, 11, 19, 23]) { previewLeague(s, 'fict'); startGame(4, s); G.user = 99; setWins(s); draftSetup(makeClass(G.year)); runDraft(); const L = G.draft.log;
        const dv = L.filter(e => e.n <= 30).map(e => e.bb - e.n); st.push([dv.reduce((a, x) => a + Math.abs(x), 0) / 30, Math.max(...dv)]);
        const t3 = L.slice(0, 3).filter(e => e.why === '서프라이즈 픽').length; surp += t3; if (t3 > 1 || L.slice(0, 3).some(e => e.why === '빅보드 존중' && e.bb > 3)) top3ok = false; }
      const m = st.map(x => x[0]); ok('D1', m.every(x => x >= 2 && x <= 7) && st.every(x => x[1] <= 15) && top3ok,
        `5개 클래스 1라운드 평균 괴리 ${m.map(x => x.toFixed(1)).join('/')}위, 최대 REACH ${Math.max(...st.map(x => x[1]))}위, 1~3순위 서프라이즈 ${surp}회(클래스당 ≤1)`); }
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s;
    // D3 재현성: 같은 시점 저장/불러오기 → 같은 결과 / 드래프트 당일 시드가 다르면 → 다른 결과
    const a = runDraft(); G = JSON.parse(snap); RNG.s = rs; const a2 = runDraft(); G = JSON.parse(snap); RNG.s = rs; G.draft.salt = (G.draft.salt + 12345) >>> 0; const a3 = runDraft();
    ok('D3', JSON.stringify(a) === JSON.stringify(a2) && JSON.stringify(a) !== JSON.stringify(a3), `같은 시점 재실행 동일, 드래프트 당일 시드만 바꾸면 ${a.filter((x, i) => x !== a3[i]).length}/60픽 달라짐`);
    // D2 N11: 사용자 스카우트 평가(est·estCeil)를 바꿔도 AI 지명 불변 (AI는 자기 스카우팅만 사용)
    /* 우리 팀 자동 지명은 우리 스카우트 평가를 쓰는 게 맞으므로(그 픽이 바뀌면 뒤 AI 픽도 연쇄로 바뀜) 비교는 우리 팀 없이: 60픽 모두 AI */
    G = JSON.parse(snap); RNG.s = rs; G.user = 99; const b0 = runDraft(); G = JSON.parse(snap); RNG.s = rs; G.user = 99; for (const p of G.draft.cls) { p.est = 40 + (p.id % 50); p.estCeil = 99 - (p.id % 40); } const a4 = runDraft();
    ok('D2', JSON.stringify(a4) === JSON.stringify(b0), '우리 스카우트 평가(추정 OVR·상한)를 임의로 바꿔도 60픽 전부 동일 — AI는 자기 스카우팅만 사용');
    // D4 니즈: 빅맨이 없는 팀은 빅맨 후보를 니즈 픽으로 본다, 과잉이면 감점
    { G = JSON.parse(snap); RNG.s = rs; const t = G.draft.seq.find(x => x !== me()), big = G.draft.cls.find(p => posGrp(p) === 'B'), keep = G.teams[t];
      G.teams[t] = keep.filter(p => posGrp(p) !== 'B'); const n1 = teamNeed(t, big); G.teams[t] = keep.concat([...Array(8)].map(() => Object.assign(makeFiller(t), { arch: big.arch }))); const n2 = teamNeed(t, big); G.teams[t] = keep;
      ok('D4', n1[0] >= 2 && n2[0] < 0, `빅맨 0명 → ${n1[1]}(+${n1[0]}), 빅맨 과잉 → ${n2[1]}(${n2[0]})`); }
    // D5 팀 상황: 승수에 따라 BPA/니즈·현재/상한 비중이 달라진다 (룰 §42 표)
    { const sit = w => { G.wins[0] = w; return teamSit(0); }; const r = sit(20), c = sit(60);
      ok('D5', r[1] === .75 && c[1] === .15 && r[2] < c[2], `25승 이하 BPA ${r[1]}·현재 비중 ${r[2]} / 56승+ BPA ${c[1]}·현재 비중 ${c[2]}`); }
    // D6 스카우팅 투자: 투자 큰 팀의 관측이 더 정확 (리그 전체 표본)
    { const cls = makeClass(0).concat(makeClass(0)), err = k => { const ts = [...Array(30).keys()].filter(t => teamScoutTier(t) === k); const e = []; for (const t of ts) for (const p of cls) e.push((aiView(t, p).ceil - p.tc) / p.sig); return Math.sqrt(e.reduce((a, x) => a + x * x, 0) / e.length); };
      const h = err('H'), m = err('M'), l = err('L'); ok('D6', h < m && m < l, `상한 관측 오차(기본 불확실성 대비): 투자 큼 ${h.toFixed(3)} < 보통 ${m.toFixed(3)} < 작음 ${l.toFixed(3)}`); }
    // D7 화면·소식: 지명 현황에 빅보드 순위·괴리·지명 이유, 내부 점수 없음 / 드래프트 후 결과 분석
    { G = JSON.parse(snap); RNG.s = rs; runDraft(); const h = draftLogHtml(G.draft.log); draftFinish(); const m = G.inbox.find(x => /드래프트 결과 분석/.test(x.title));
      ok('D7', /빅보드 \d+위/.test(h) && /(BPA|니즈|빅보드 존중)/.test(h) && !/\bsc\b|bpa|needW|aiView|\d+\.\d{2,}/.test(h) && m && /최대 REACH/.test(m.body) && /최대 STEAL/.test(m.body), `지명 현황 표기·결과 분석 소식: ${m ? m.body.split('\n')[1] : '-'}`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of R) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
