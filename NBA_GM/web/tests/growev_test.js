// 성장 이벤트 테스트 (engine.js growEvt·mentorMap·grow, 룰_선수시스템 §55 브레이크아웃·3년차 도약·잠재력 돌파·멘토링)
// 실행: node NBA_GM/web/tests/growev_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(11, 'real'); startGame(5, 11); G.easy = true;
    const all = Object.values(G.teams).flat();
    // E1 판정은 해시만 쓴다: 전 선수 판정 후 주 난수 상태 불변
    { const s0 = RNG.s; let n = 0; for (const p of all) if (growEvt(p)) n++; ok('E1', RNG.s === s0, `전 선수 ${all.length}명 판정(이벤트 ${n}건) 후 주 난수 상태 불변`); }
    const mk = (o) => { const p = Object.assign(makeFiller(0, 70), { age: 21, peak: 82, draftYear: G.year - 3, avail: 1, mpg: 24, flag: [] }, o); return p; };
    const orig = growEvt;
    // E2 브레이크아웃: 남은 폭의 50~75%를 올해 메우고 잠재는 그대로, 연간 +8 상한, 기록 남김
    { const d = []; let peakOk = true, cap = true; for (let i = 0; i < 40; i++) { const p = mk(); growEvt = () => ({ k: 'bo', f: .6 }); const o0 = p.ovr; grow(p); growEvt = orig; d.push(p.ovr - o0); if (p.peak !== 82) peakOk = false; if (p.ovr - o0 > 8 + 1e-9) cap = false; }
      const q = []; for (let i = 0; i < 40; i++) { const p = mk(); growEvt = () => null; const o0 = p.ovr; grow(p); growEvt = orig; q.push(p.ovr - o0); }
      const av = a => a.reduce((x, y) => x + y, 0) / a.length, p2 = mk(); growEvt = () => ({ k: 'bo', f: .6 }); grow(p2); growEvt = orig;
      ok('E2', av(d) > av(q) + 2 && peakOk && cap && p2.gev && p2.gev[0].k === 'bo', `21세 남은 폭 12: 브레이크아웃 평균 +${av(d).toFixed(1)} vs 보통 +${av(q).toFixed(1)}, 잠재 불변 ${peakOk}, +8 상한 ${cap}`); }
    // E3 잠재력 돌파: 잠재 +2~4
    { const p = mk({ age: 25, ovr: 80, peak: 82 }); growEvt = () => ({ k: 'cb', v: 3 }); grow(p); growEvt = orig; ok('E3', p.peak === 85 && p.gev.some(e => e.k === 'cb'), `잠재 82 → ${p.peak}`); }
    // E4 멘토링: 같은 포지션 군 30세+ 리더(lead > .6)가 23세 이하와 짝, 성장 +0.4(남은 폭 이내)
    { const t = 7, R = G.teams[t]; let vet = null, yg = null; for (const v of all.filter(p => p.age >= 30)) { if (chTraits(v).lead > .6) { vet = v; break; } }
      const young = mk({ age: 20, draftYear: G.year - 1, arch: vet.arch, real: vet.real ? { pos: vet.real.pos } : null }), R2 = [vet, young]; mentorMap(R2);
      const paired = young._men && young._men.id === vet.id; const a = mk({ age: 20, ovr: 70, peak: 80 }), c = mk({ age: 20, ovr: 70, peak: 80 }); a._men = { id: vet.id, n: vet.name };
      growEvt = () => null; const s0 = RNG.s; grow(a); const sa = RNG.s; RNG.s = s0; grow(c); RNG.s = sa; growEvt = orig;
      const near = mk({ age: 20, ovr: 79.9, peak: 80 }); near._men = { id: vet.id, n: vet.name }; growEvt = () => null; const s1 = RNG.s; grow(near); growEvt = orig;
      ok('E4', paired && Math.abs((a.ovr - c.ovr) - .4) < 1e-9 && a.gev.some(e => e.k === 'mt' && e.by === vet.name) && !('_men' in a), `${vet.name}(${vet.age}세) → 20세 짝 ${paired}, 같은 난수에서 멘토 효과 +${(a.ovr - c.ovr).toFixed(2)}`); }
    // E5 실제 오프시즌 한 번: 리그 전체 이벤트 수가 드문 범위
    { let n = 0; while (G.phase !== 'draft' && n++ < 2000) stepOne(); const d = G.draft; while (d.i < 60) aiPickAt(d.i); draftFinish(); let m = 0; while (G.phase !== 'pre' && m++ < 200) stepOne();
      const c = {}; for (const p of Object.values(G.teams).flat().concat(G.fa)) for (const e of p.gev || []) c[e.k] = (c[e.k] || 0) + 1;
      ok('E5', (c.bo || 0) >= 1 && (c.bo || 0) <= 30 && (c.y3 || 0) <= 15 && (c.cb || 0) <= 8 && (c.mt || 0) >= 1, `오프시즌 1회: 브레이크아웃 ${c.bo || 0} · 3년차 도약 ${c.y3 || 0} · 잠재력 돌파 ${c.cb || 0} · 멘토링 ${c.mt || 0}`); }
    return out; });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); f++; }
  await b.close(); process.exit(f ? 1 : 0); })();
