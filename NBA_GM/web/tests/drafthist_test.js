// 드래프트 결과 보관·재평가 테스트 (drafthist.js): 60픽 보관·2라운드 진로·숨은 값 비저장·시즌 뒤 재평가·저장 왕복·화면·난수 불변
// 실행: node NBA_GM/web/tests/drafthist_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1280, height: 900 } }); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    const toDraft = s => { previewLeague(s, 'real'); startGame(4, s); UI.started = true; G.easy = true; let n = 0; while (G.phase !== 'draft' && n++ < 600) stepOne(); careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); };
    toDraft(4242); const r0 = RNG.s; draftFinish();
    // H0 보관: 1개 클래스·60행·순번 1~60·포기 행은 선수 없음·진로 코드 유효
    const L = G.dhist || [], c = L[0];
    ok('H0', L.length === 1 && c.rows.length === 60 && c.rows.every((r, i) => r.n === i + 1) && c.rows.every(r => r.pass ? r.id == null : r.id != null && r.name) && c.rows.every(r => DH_FATE_KO[r.f]) && c.k === 0, `클래스 ${L.length}개 · 행 ${c.rows.length} · 진로 코드 유효`);
    // H1 진로 일관: 1R은 루키/해외, 2R 투웨이·정식·해외·캠프가 실제 선수 상태와 일치
    { let bad = 0; const F = {}; for (const r of c.rows) { if (r.pass) continue; const p = findPlayer(r.id); F[r.f] = (F[r.f] || 0) + 1; if (!p) { bad++; continue; }
        if (r.f === 'tw' && !p.tw) bad++; if (r.f === 'stash' && p.stashOf == null) bad++; if (r.f === 'r1' && (r.n > 30 || p.tw)) bad++; if (r.n > 30 && r.f === 'r1') bad++; if (r.f === 'camp' && p.dr2 !== 'camp') bad++; if (r.f === 'std' && (p.tw || p.stashOf != null)) bad++; }
      ok('H1', bad === 0 && (F.tw || 0) > 0 && (F.r1 || 0) + (F.stash || 0) >= 20, `불일치 ${bad} · ${Object.entries(F).map(([k, v]) => DH_FATE_KO[k] + ' ' + v).join(' · ')}`); }
    // H2 숨은 값 비저장: 보관 데이터 문자열에 OVR·잠재·추정치 키 없음
    { const js = JSON.stringify(G.dhist); ok('H2', !/"(ovr|peak|est|ec|estCeil|tc|board|avail|m)"/.test(js), '보관 행에 OVR·잠재·숨은 값 키 없음(스카우트 보고서 값 sr만, ' + js.length + '자)'); }
    // H3 난수·세이브: 보관 호출이 주 난수열을 쓰지 않음, 저장 왕복 유지
    { const rs = RNG.s; dhRefresh(); const same = RNG.s === rs; G.dhist[0].k = 0; const pk = await packSave('t'), up = await unpackSave(pk.str); ok('H3', same && up.ok && up.G.dhist && up.G.dhist[0].rows.length === 60 && up.G.dhist.length === 1, `난수 불변 ${same} · 저장 왕복 ${up.ok}`); }
    // H4 재평가 판정 단위: 1·3·5년 뒤 기대 대비
    { const mk = (k, n, s) => [{ k, rows: [] }, { n, s, id: 1, f: 'r1' }]; const T = (k, n, s) => { const [cc, r] = mk(k, n, s); return dhVerdict(cc, r, dhTier(cc, r)); };
      const a = T(3, 3, { k: 'nba', mpg: 8, ppg: 3, as: 0, a: 0, mvp: 0 }), bb2 = T(3, 40, { k: 'nba', mpg: 30, ppg: 15, as: 0, a: 0, mvp: 0 }), e = T(1, 20, { k: 'nba', mpg: 18, ppg: 8, as: 0, a: 0, mvp: 0 }), f = T(2, 8, { k: 'out', mpg: 0, ppg: 0, as: 0, a: 0, mvp: 0 }), g = T(3, 2, { k: 'nba', mpg: 33, ppg: 22, as: 1, a: 0, mvp: 0 });
      ok('H4', a === 'bust' && bb2 === 'steal' && e === '' && f === 'down' && dhTier({ k: 0 }, { n: 1, s: null }) === null && g === '', `3픽 벤치 3년 ${a} · 40픽 주전 ${bb2} · 20픽 로테이션 1년 "${e}" · 8픽 이탈 2년 ${f}`); }
    // H4b 순번별 기대치(사용자 정의): 최상위=올스타급 미만 버스트, 로터리=주전 미만 버스트, 2라운드=생존 스틸·올스타 대형 스틸
    { const T = (k, n, s) => { const cc = { k, rows: [] }, r = { n, s, id: 1, f: 'r1' }; return dhVerdict(cc, r, dhTier(cc, r)); }, S = (k, mpg, as) => ({ k, mpg, ppg: mpg / 2, as: as || 0, a: 0, mvp: 0 });
      const v = [T(5, 2, S('nba', 30)), T(4, 10, S('nba', 20)), T(4, 10, S('nba', 29)), T(3, 45, S('nba', 6)), T(3, 45, S('fa', 0)), T(6, 50, S('nba', 32, 1)), T(3, 25, S('nba', 8)), T(3, 25, S('nba', 29)), T(4, 6, S('nba', 31, 1))];
      ok('H4b', v.join(',') === 'bust,bust,,steal,,bigsteal,bust,steal,up', `2픽 주전 5년 ${v[0]} · 10픽 로테이션 4년 ${v[1]} · 10픽 주전 "${v[2]}" · 45픽 벤치 생존 ${v[3]} · 45픽 FA "${v[4]}" · 50픽 올스타 ${v[5]} · 25픽 벤치 3년 ${v[6]} · 25픽 주전 ${v[7]} · 6픽 올스타 ${v[8]}`); }
    // H5 한 시즌 뒤 재평가: 다음 드래프트 종료 때 이전 클래스에 관측값 저장·k=1, 등급 분포가 퇴화하지 않음
    { let n = 0; while (G.phase !== 'draft' && n++ < 4000) stepOne(); careerDraftStart(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish();
      const c1 = G.dhist[0], c2 = G.dhist[1], tiers = {}; for (const r of c1.rows) { const t = dhTier(c1, r); if (t) tiers[t] = (tiers[t] || 0) + 1; }
      const sm = dhClassSum(c1); const top = c1.rows.filter(r => r.n <= 10 && !r.pass).map(r => DH_TIER[dhTier(c1, r)] ? DH_TIER[dhTier(c1, r)][0] : -1);
      ok('H5', G.dhist.length === 2 && c1.k === 1 && c2.k === 0 && c1.rows.filter(r => r.id != null).every(r => r.s && r.s.k) && Object.keys(tiers).length >= 3 && (tiers.rot || 0) + (tiers.st || 0) + (tiers.star || 0) >= 3, `첫 클래스 1년 뒤 분포 ${Object.entries(tiers).map(([k, v]) => DH_TIER[k][1] + ' ' + v).join(' · ')}`);
      ok('H5b', top.length >= 8 && sm.n >= 40, `상위 10픽 등급 ${top.join(',')}`); }
    // H5c 재평가 소식: 1년 뒤 자동 발송(스카우트팀), 3년 뒤 형식 확인(스틸·버스트·우리 지명자), 숨은 값 비노출
    { const m1 = G.inbox.filter(x => /드래프트 1년 뒤 재평가/.test(x.title)); const c1 = G.dhist[0], k0 = c1.k; c1.k = 3; dhReview(c1); const m3 = G.inbox.find(x => /3년 뒤 재평가/.test(x.title)); c1.k = k0;
      ok('H5c', m1.length >= 1 && /우리 (지명자|구단)/.test(m1[0].body) && m3 && /등급 구간은 설계 추정/.test(m3.body) && !/OVR|잠재|est/.test(m1[0].body + m3.body), `1년 뒤 소식 ${m1.length}건 · 3년 뒤 본문 ${m3 ? m3.body.split('\n').length : 0}줄`); }
    // H6 보관 상한: 클래스 14개를 넣어도 12개까지만
    { const snap = JSON.stringify(G.dhist); for (let i = 0; i < 14; i++) { G.draft.log = G.dhist[1].rows.map(r => Object.assign({}, r, { e: 1 })).slice(0, 5).map(r => ({ n: r.n, t: r.t, id: r.id, name: r.name || 'x', age: 20, arch: 'AS-08', bb: 3 })); G.year += 1; dhArchive(); } ok('H6', G.dhist.length === 12, `클래스 보관 ${G.dhist.length}개(상한 12)`); G.dhist = JSON.parse(snap); }
    return out;
  });
  const R2 = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']), w = ms => new Promise(r => setTimeout(r, ms));
    // H7 화면: 리그 → 드래프트 탭, 1라운드·2라운드 표, 필터 칩, 숨은 값 비노출
    go('league', 'draft'); await w(120); const t = document.body.innerText, rows = document.querySelectorAll('table.mrows tr').length;
    ok('H7a', /드래프트 결과/.test(t) && /1라운드/.test(t) && /2라운드 진로/.test(t) && rows >= 60 && /투웨이/.test(t) && /년 뒤|재평가/.test(t), `표 행 ${rows} · 탭 표시`);
    const chip = document.querySelector('[data-a=dhf][data-v=tw]'); const n0 = document.querySelectorAll('table.mrows')[1].querySelectorAll('tr').length; if (chip) { chip.click(); await w(100); }
    const n1 = document.querySelectorAll('table.mrows')[1].querySelectorAll('tr').length; ok('H7b', chip && n1 < n0 && n1 > 1, `투웨이 필터 ${n0 - 1} → ${n1 - 1}행`);
    const ychip = [...document.querySelectorAll('[data-a=dhy]')]; ok('H7c', ychip.length === 2 && !/OVR|잠재|est|확률|\d+\.\d{4}/.test(document.body.innerText.split('드래프트 결과')[1] || ''), `연도 칩 ${ychip.length} · 숨은 값 비노출`);
    // H8 소식함 바로 가기: 드래프트 종료 메시지에서 리그 드래프트 탭으로
    { const m = G.inbox.find(x => /드래프트 종료/.test(x.title)), L = m ? msgLinks(m, new Map()) : []; ok('H8', m && L.some(l => l.v === 'league:draft'), `드래프트 종료 메시지 링크 ${L.map(l => l.t).join(' / ').slice(0, 80)}`); }
    return out;
  });
  let fail = 0; for (const [id, pass, note] of [...R, ...R2]) { console.log(`${pass ? 'PASS' : 'FAIL'} ${id} — ${note}`); if (!pass) fail++; }
  console.log('page errors:', errs.length ? errs : 'none'); await b.close(); process.exit(fail || errs.length ? 1 : 0);
})();
