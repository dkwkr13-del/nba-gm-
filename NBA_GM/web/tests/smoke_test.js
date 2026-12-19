// 연막과 정보전(smoke.js) 테스트 — 드래프트 전 보도(기자 등급·적중률), 지명 때 판정, 우리 연막(1회·앞 순번 반응·들통), 종료 정리, 화면
// 실행: node NBA_GM/web/tests/smoke_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(19, 'real'); startGame(4, 19); G.easy = true; let n = 0;
    while (G.phase !== 'draft' && n++ < 4000) { if (!stepOne()) { if (G.phase === 'po') { poReveal(); continue; } break; } }
    const S = G.smk, d = G.draft;
    // P1 드래프트가 열리면 1~14순위 보도(우리 순번 제외), 기자 등급·대상은 남은 후보
    ok('P1', S && S.R.length >= 5 && S.R.length <= 14 && S.R.every(r => r.i < 14 && d.seq[r.i] !== me() && d.cls.some(p => p.id === r.pid) && 'SABCD'.includes(r.tier)), `보도 ${S && S.R.length}건 · 등급 ${S && S.R.map(r => r.tier).join('')}`);
    // P2 적중률이 기자 정확도를 따른다(여러 해 합산 — 맞는 보도 비율: S·A > C·D)
    let hi = [0, 0], lo = [0, 0]; for (let yy = 0; yy < 12; yy++) { const dy = 100 * (yy + 1); G.smk = null; G.year += dy; smkSetup(); for (const r of G.smk.R) { const o = 'SA'.includes(r.tier) ? hi : 'CD'.includes(r.tier) ? lo : null; if (o) { o[1]++; o[0] += r.real; } } G.year -= dy; }
    ok('P2', hi[1] >= 5 && lo[1] >= 5 && hi[0] / hi[1] > lo[0] / lo[1] + .25, `S·A 맞는 보도 ${hi[0]}/${hi[1]} · C·D ${lo[0]}/${lo[1]}`);
    if (d.seq[d.i] === me()) { const j = d.seq.findIndex((t, k) => k > d.i + 3 && k < 30 && t !== me()); [d.seq[d.i], d.seq[j]] = [d.seq[j], d.seq[d.i]]; }   /* 로터리로 우리 차례가 바로 지금이면 연막을 흘릴 수 없다 → 시나리오용으로 순번만 뒤로 */
    G.smk = null; smkSetup(); const S2 = G.smk;
    // P3 우리 연막: 우리 다음 지명 전 1번, 앞 순번 일부 구단의 점수 +0.7, 두 번째는 거절
    const nx = d.seq.findIndex((t, k) => k >= d.i && t === me()), Y = d.cls.filter(p => !p.drafted).sort((a, c) => c.board - a.board)[8];
    const r1 = smkLeak(Y.id), r2 = smkLeak(Y.id), before = [...new Set(d.seq.slice(d.i, nx))].filter(t => t !== me()), bon = before.map(t => smkBonus(t, Y)), after = smkBonus(d.seq[nx + 1] != null ? d.seq[nx + 1] : 0, Y);
    const outd = S2.leak && S2.leak.out;
    ok('P3', r1.ok && !r2.ok && (outd ? bon.every(v => v === 0) : before.length >= 1 && bon.every((v, k) => v === (hrand('smkb', G.year, before[k], Y.id) < ({ H: .35, M: .5, L: .65 }[typeof teamScoutTier === 'function' ? teamScoutTier(before[k]) : 'M'] || .5) ? SMK_BON : 0)))   /* 구단마다 믿을지는 스카우트 수준별 확률 — 앞 순번이 2팀뿐이면 아무도 안 믿을 수 있어 '하나 이상'이 아니라 팀마다 규칙대로인지 본다(2026-12-19) */ && after === 0, `${r1.msg.slice(0, 30)} · 두 번째 ${r2.ok} · 앞 순번 ${before.length}팀 중 반응 ${bon.filter(v => v > 0).length} · 들통 ${!!outd}`);
    // P4 지명마다 보도 판정, 드래프트 종료 뒤 정리 소식
    while (d.i < 60) { if (d.seq[d.i] === me()) draftUserPick(d.cls.find(x => !x.drafted).id); else aiPickAt(d.i); }
    const judged = S2.R.every(r => r.st === 'hit' || r.st === 'miss'), hits = S2.R.filter(r => r.st === 'hit').length; draftFinish();
    const m = G.inbox.find(x => /드래프트 정보전 결과/.test(x.title));
    ok('P4', judged && m && new RegExp(`보도 ${S2.R.length}건 중 ${hits}건`).test(m.body) && /우리 연막/.test(m.body), `판정 ${judged} · 적중 ${hits}/${S2.R.length} · ${m ? m.body.split('\n').slice(0, 3).join(' / ') : '소식 없음'}`);
    return out;
  });
  let fail = 0; for (const [id, okv, n] of R) { console.log((okv ? 'PASS' : 'FAIL') + ' ' + id + ' ' + n); if (!okv) fail++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); fail++; }
  console.log(`${R.length - fail}/${R.length} pass`); await b.close(); process.exit(fail ? 1 : 0);
})();
