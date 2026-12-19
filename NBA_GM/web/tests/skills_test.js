// 특기·능력치 재구성 테스트 (skills.js · engine.js pxSkAdj · ratings 재구성)
// 실행: node NBA_GM/web/tests/skills_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(4, 7); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 400) stepOne();
    const all = []; for (const t in G.teams) all.push(...G.teams[t]); for (const p of G.fa) all.push(p);
    const by = nm => all.find(p => p.name === nm), A = (p, k) => { if (!p) return -1; rtSync(p); return p.at ? p.at[RT_IX[k]] : -1; };
    // K1 실제 선수 특기: 실제 기록 근거가 붙고, 스타는 많고 롤플레이어는 적다
    { const real = all.filter(p => p.real && p.sk && Object.keys(p.sk).length), cnt = p => Object.keys(skOf(p)).length;
      const stars = all.filter(p => p.real && p.ovr >= 88), role = all.filter(p => p.real && p.ovr >= 70 && p.ovr < 76 && p.mpg >= 0);
      const ms = stars.map(cnt).sort((a, c) => a - c)[Math.floor(stars.length / 2)], mr = role.map(cnt).sort((a, c) => a - c)[Math.floor(role.length / 2)];
      const cur = by('Stephen Curry'), gob = by('Rudy Gobert');
      ok('K1', real.length > 350 && ms >= 12 && mr <= 8 && skTier(cur, 'S1') >= 2 && skTier(gob, 'D1') >= 2 && real.every(p => Object.values(p.sk).every(v => v[0] >= 1 && v[0] <= 3)),
        `특기 있는 실제 선수 ${real.length}명 · 스타 중앙 ${ms}개 · 롤플레이어 중앙 ${mr}개 · 커리 캐치앤슛 ${SK_TIER[skTier(cur, 'S1')]} · 고베어 림 프로텍터 ${SK_TIER[skTier(gob, 'D1')]}`); }
    // K2 특기 상황 효과는 기대값 0: 그 선수 시도 비율로 가중하면 3점·2점 보정 합이 0
    { let bad = 0, nn = 0; for (const p of all.slice(0, 300)) { const s = skEng(p); if (!s) continue; nn++; const x = { sk: s, ad3: clamp((p.tn || [])[14] || .85, .3, 1), cw: [.4, .7] };
        const x3 = Object.assign({}, x, { sk: [s[0], 0, 0] }), e3 = x.ad3 * pxSkAdj(x3, true, -1, 3, false) + (1 - x.ad3) * pxSkAdj(x3, true, -1, 0, false); const sr = .4 / (.4 + .3), e2 = sr * pxSkAdj(Object.assign({}, x, { sk: [0, s[1], 0] }), false, 0, 0, false) + (1 - sr) * pxSkAdj(Object.assign({}, x, { sk: [0, s[1], 0] }), false, 2, 0, false);
        const ef = .14 * pxSkAdj(Object.assign({}, x, { sk: [0, 0, s[2]] }), false, 1, 0, true) + .86 * pxSkAdj(Object.assign({}, x, { sk: [0, 0, s[2]] }), false, 1, 0, false);
        if (Math.abs(e3) > 1e-9 || Math.abs(e2) > 1e-9 || Math.abs(ef) > 1e-9) bad++; }
      ok('K2', nn > 50 && bad === 0, `특기 엔진 보정 ${nn}명 기대값 0 위반 ${bad}명 (상황별로 나눠 줄 뿐 실력을 더하지 않음)`); }
    // K3 OVR은 특기와 무관: OVR = 식(능력치) + 숨은 기여, 특기 지워도 OVR 그대로
    { const p = by('Nikola Jokić'), o0 = p.ovr, sk = p.sk; p.sk = {}; rtSync(p); const o1 = p.ovr; p.sk = sk; ok('K3', o0 === o1, `요키치 OVR ${o0} → 특기 지운 뒤 ${o1}`); }
    // K4 운동능력: 컴바인은 데뷔 기준값 — 노장 운동능력이 최상급으로 남지 않는다(커리 38세 스피드·가속, 르브론 42세 점프)
    { const cur = by('Stephen Curry'), lbj = by('LeBron James'), fox = by("De'Aaron Fox"), luka = by('Luka Dončić'), gob = by('Rudy Gobert');
      ok('K4', A(cur, 'spd') >= 65 && A(cur, 'spd') < 85 && A(cur, 'acc') < 85 && A(lbj, 'vert') < 85 && A(fox, 'spd') > A(luka, 'spd') && A(luka, 'lat') < 75 && A(gob, 'spd') < 65,
        `커리 스피드 ${A(cur, 'spd')}·가속 ${A(cur, 'acc')} · 르브론 점프 ${A(lbj, 'vert')} · 폭스 스피드 ${A(fox, 'spd')} > 돈치치 ${A(luka, 'spd')} · 돈치치 횡이동 ${A(luka, 'lat')} · 고베어 스피드 ${A(gob, 'spd')}`); }
    // K5 카드: 특기 칸이 그려지고 근거 기록이 나오며, 화면을 그려도 상태가 바뀌지 않는다
    { const p = by('Stephen Curry'), g0 = JSON.stringify(G), h = skCard(p), q = all.find(x => !x.real && x.at), h2 = skCard(q), g1 = JSON.stringify(G);
      ok('K5', /캐치앤슛 저격수/.test(h) && /캐치앤슛 3P%/.test(h) && /상위/.test(h) && typeof h2 === 'string' && g0 === g1, `커리 카드 특기 ${(h.match(/<summary>/g) || []).length}개 · 근거 표시 · 상태 불변 ${g0 === g1}`); }
    // K6 성장·쇠퇴: 연결 능력치가 4 이상 오르면 등급이 오르고, 운동능력이 떨어지면 운동능력 특기가 약해진다
    { all.forEach(x => rtSync(x)); const p = all.find(x => x.real && x.sk && x.sk.F2 && x.sk.F2[0] === 1), q = all.find(x => x.real && x.sk && !x.sk.S6 && A(x, 'ft') >= 80);
      skGrow(); const t0 = p.sk.F2 ? p.sk.F2[0] : 0; p.at[RT_IX.dunk] -= 6; p.at[RT_IX.vert] -= 6; skGrow(); const t1 = p.sk.F2 ? p.sk.F2[0] : 0;
      let t2 = 'x'; if (q) { q.at[RT_IX.ft] += 6; skGrow(); t2 = skTier(q, 'S6'); }
      ok('K6', t0 === 1 && t1 === 0 && (!q || t2 >= 1), `${p.name} 덩커 ${t0} → 점프·덩크 하락 뒤 ${t1} · ${q ? q.name + ' 자유투 +6 → 자유투 명사수 ' + t2 : '대상 없음'}`); }
    // K7 유망주: 스카우트 보고서 전에는 특기가 숨는다
    { const p = { id: 999999, name: 'x', age: 19, team: null, at: Array(30).fill(95), tn: null }; const v0 = skVisible(p).length, all0 = Object.keys(skOf(p)).length;
      ok('K7', skHidden(p) && v0 === 0 && all0 > 10, `유망주 특기 ${all0}개 중 보고서 0건일 때 ${v0}개 보임`); }
    return out;
  });
  let pass = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (c) pass++; }
  console.log(errs.length ? 'page errors: ' + errs.join(' | ') : 'page errors: none'); console.log(`${pass}/${R.length} passed`);
  await b.close(); process.exit(pass === R.length && !errs.length ? 0 : 1);
})();
