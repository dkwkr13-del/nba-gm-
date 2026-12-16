// 해외 권리 협상 테스트 (overseas.js): EIPPA·해외 계약/바이아웃·구단 인하/결렬·만료 대기 논거·선수 의사·역할 약속·120% 스케일·합의(재정·계약)·AI 합류 판단·자연어·UI·저장·주 난수 보존
// 실행: node NBA_GM/web/tests/overseas_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(async () => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
    previewLeague(7, 'real'); startGame(4, 7); G.easy = false; let n = 0; while (G.phase !== 'draft' && n++ < 400) stepOne();
    const snap = JSON.stringify(G), rs = RNG.s, me0 = me();
    const fresh = () => { G = JSON.parse(snap); RNG.s = rs; G.easy = false; G.phase = 'off'; G.osx = null; while (G.teams[me0].length > 13) G.teams[me0].pop(); };
    const mk = (t, o = {}) => { const p = G.draft.cls.find(x => x.overseas && !x.drafted && !stashList().includes(x)); G.draft.cls.splice(G.draft.cls.indexOf(p), 1); p.drafted = true; p.pick = o.pick || 40; p.draftYear = G.year - 1; G.teams[t].push(p); stashPlayer(p, t, o.why || 'user');
      p.stash.exp = o.exp != null ? o.exp : G.year + 2; p.stash.oc = { end: G.year + (o.n != null ? o.n : 1) }; if (o.role) p.stash.rec = [{ y: G.year - 1, ppg: 10, role: o.role, inj: 0, dom: 0 }]; if (o.ready) p.stash.ready = true; return p; };
    // O1 EIPPA: 2025-26 $875K(검색 결과 기준) → 2026-27 $900K, 매년 $25K
    ok('O1', Math.abs(eippa(-1) - .875) < 1e-9 && Math.abs(eippa(0) - .9) < 1e-9 && Math.abs(eippa(3) - .975) < 1e-9 && osM(.9) === '$900K' && osM(1.5) === '$1.50M', `EIPPA ${osM(eippa(-1))} → ${osM(eippa(0))} → ${osM(eippa(3))}`);
    // O2 해외 계약·요구액: 만료면 0, 역할·남은 연수에 따라 증가, 같은 선수 같은 값
    { fresh(); const a = mk(me0, { role: '주전', n: 2 }), c = mk(me0, { role: '벤치', n: 2 }), z = mk(me0, { role: '주전', n: 0 }); const a1 = osAsk0(a); a.stash.oc.end = G.year + 1; const a2 = osAsk0(a); a.stash.oc.end = G.year + 2;
      const c1 = osAsk0(c) / (.85 + .3 * hrand('osba', c.id)), a1n = a1 / (.85 + .3 * hrand('osba', a.id));
      ok('O2', osAsk0(z) === 0 && osLeft(z) === 0 && a1 > a2 && a1n > c1 * 3 && osAsk0(a) === a1, `주전 2년 ${osM(a1)} > 1년 ${osM(a2)}, 벤치 2년 ${osM(osAsk0(c))}, 만료 0`); }
    // O3 인하 요구: 구단 성향만큼 인하 → 마지막 숫자 → 경고 → 결렬(올해 재협상 불가, 권리는 유지)
    { fresh(); const p = mk(me0, { role: '로테이션', n: 2 }); osOpen(p.id); const x = G.osx, a0 = x.ask, cuts = osCuts(p), asks = [];
      for (let i = 0; i < cuts; i++) { osAct('cut'); asks.push(x.ask); } const low = x.ask; osAct('cut'); const warned = !x.done && x.ask === low; osAct('cut'); const r2 = osOpen(p.id);
      ok('O3', asks.every((v, i) => v < (i ? asks[i - 1] : a0)) && warned && x.done && p.stash.osNo === G.year && !r2.ok && stashList().includes(p) && p.stashOf === me0, `인하 ${cuts}회 ${osM(a0)}→${osM(low)}, 경고 후 결렬, 재협상 거부`); }
    // O4 '계약 만료까지 기다리겠다': 권리가 해외 계약보다 길 때만 25% 인하, 아니면 통하지 않음
    { fresh(); const p = mk(me0, { role: '주전', n: 1, exp: G.year + 2 }); osOpen(p.id); const a0 = G.osx.ask; osAct('wait'); const a1 = G.osx.ask;
      fresh(); const q = mk(me0, { role: '주전', n: 1, exp: G.year }); osOpen(q.id); const b0 = G.osx.ask; osAct('wait'); const b1 = G.osx.ask, refuse = /권리가 끝나/.test(G.osx.log[G.osx.log.length - 1][1]);
      ok('O4', Math.abs(a1 - Math.round(a0 * .75 * 100) / 100) < 1e-9 && b1 === b0 && refuse, `기다릴 수 있으면 ${osM(a0)}→${osM(a1)}, 권리가 먼저 끝나면 거절`); }
    // O5 선수 의사(숨김): 자기 부담↑ → 하락, 역할 약속·120% → 상승, 포지션 경쟁 → 하락, 데뷔 선언 → 상승
    { fresh(); const p = mk(me0, { role: '로테이션', n: 2 }); const w0 = osWill(p, me0, {}).w, w1 = osWill(p, me0, { share: 2 * price(G.year) }).w, w2 = osWill(p, me0, { share: 2 * price(G.year), prom: 1, comp: .5 }).w;
      const ps = posOf(p.arch); const add = []; for (let i = 0; i < 4; i++) { const f = Object.assign(makeFiller(me0), { id: 880000 + i, arch: p.arch, est: p.est + 10 }); G.teams[me0].push(f); add.push(f); } const w3 = osWill(p, me0, {}).w; add.forEach(f => G.teams[me0].splice(G.teams[me0].indexOf(f), 1));
      p.stash.ready = true; const w4 = osWill(p, me0, {}).w;
      ok('O5', w1 < w0 && w2 > w1 && w3 < w0 && w4 > w0 && posOf(p.arch) === ps, `기본/부담/약속+보전/경쟁/선언 순 ${[w0, w1, w2, w3, w4].map(v => v > w0 ? '↑' : v < w0 ? '↓' : '=').join('')}`); }
    // O6 선수에게 묻기: 말로만(숫자 점수 없음), 근거 문장 / 의사가 낮으면 합의 시 올해 잔류 결정(권리 유지)
    { fresh(); const p = mk(me0, { role: '주전', n: 3 }); for (let i = 0; i < 4; i++) G.teams[me0].push(Object.assign(makeFiller(me0), { id: 881000 + i, arch: p.arch, est: p.est + 10 })); while (G.teams[me0].length > 14) G.teams[me0].splice(G.teams[me0].findIndex(q => q.id < 881000 && q !== p), 1);
      osOpen(p.id); osAct('half'); osAct('player'); const said = G.osx.log[G.osx.log.length - 1][1], v = osWill(p, me0, { share: osTerms(G.osx, p).share }); osAct('agree'); osAct('deal');
      ok('O6', v.w < 0 && !/\d+점|점수|확률/.test(said) && /남고 싶|정하지 못/.test(said) && p.stash.osPl === G.year && stashList().includes(p) && !G.teams[me0].includes(p) && !osOpen(p.id).ok, `의사 낮음 → "${said.slice(0, 40)}…" → 잔류 결정, 권리 유지`); }
    // O7 합의: 구단 부담(EIPPA 한도)은 재정 원장, 선수 부담은 기분, 1라운드 120% 계약, 역할 약속은 개막 후 시작
    { fresh(); const p = mk(me0, { role: '벤치', n: 1, pick: 20, ready: true }); const f = ensureFin(); f.cur.osbOff = 0; const m0 = p.mood, led0 = f.led.length; osOpen(p.id); osAct('prom'); osAct('scale'); osAct('agree'); const t = osTerms(G.osx, p), ask = G.osx.ask; const r = osAct('deal');
      const q = G.promises.find(z => z.pid === p.id && z.os); const sal = rookieSal(20, G.year);   /* 120% 카드 = 스케일 상한(슬롯) 그대로, 상한 초과 없음 */
      ok('O7', r.ok && G.teams[me0].includes(p) && !stashList().includes(p) && Math.abs(p.sal - Math.round(sal * 1000) / 1000) < 1e-9 && p.slotK === 'cap' && Math.abs(f.cur.osbOff - Math.min(ask, eippa(G.year))) < 1e-9 && f.led.length === led0 + 1 && /해외 바이아웃/.test(f.led[f.led.length - 1].text)
        && q && q.from == null && q.mpg === 20 && (t.share - t.comp > 0 ? p.mood < m0 : p.mood >= m0), `바이아웃 ${osM(ask)}: 구단 ${osM(t.pay)} / 선수 ${osM(t.share)}, ${mon(p.sal)}(120%), 약속 대기`);
      // O8 오프시즌 바이아웃 → 프리시즌 새 원장의 지출로 이월, 개막 첫 경기에 약속 기간 시작
      const keep = f.cur.osbOff; finSeason(); const carry = Math.abs((G.fin.cur.osb || 0) - keep) < 1e-9 && !G.fin.cur.osbOff; const S0 = G.S; G.S = Object.assign({}, S0 || {}, { day: 4 }); osPromStart(q, p); const st = q.from === 4 && q.until === 24 && p.mpgTarget === 20; G.S = S0;
      ok('O8', carry && st, `이월 ${osM(G.fin.cur.osb || 0)}, 약속 ${q.from}~${q.until}일`); }
    // O9 바이아웃 없는 선수(해외 계약 만료): 구단 협상 없이 선수 결정만, 재정 지출 없음
    { fresh(); const p = mk(me0, { role: '벤치', n: 0, ready: true }); const f = ensureFin(); const l0 = f.led.length; osOpen(p.id); const opts = osOpts(G.osx).map(o => o[0]); const r = osAct('deal');
      ok('O9', G.osx.club === 'free' && !opts.includes('cut') && opts.includes('deal') && r.ok && G.teams[me0].includes(p) && f.led.length === l0, `선택지 ${opts.join(',')}`); }
    // O10 AI 합류 판단: 선수 의사가 크게 낮으면 미룸(마지막 해는 더 관대), 해시라 재현
    { fresh(); const ai = (me0 + 3) % 30; while (G.teams[ai].length > 13) G.teams[ai].pop(); const p = mk(ai, { role: '주전', n: 3, exp: G.year + 3 }); p.ovr = 70;
      for (let i = 0; i < 4; i++) G.teams[ai].push(Object.assign(makeFiller(ai), { id: 882000 + i, arch: p.arch, est: p.est + 10 })); const no = osAIOk(p, ai, G.year), again = osAIOk(p, ai, G.year);
      G.teams[ai].splice(G.teams[ai].length - 4, 4); p.stash.oc.end = G.year; p.stash.ready = true; const yes = osAIOk(p, ai, G.year); p.stash.ready = false;
      const L0 = G.teams[ai].length; p.stash.oc.end = G.year + 3; G.teams[ai].push(...[0, 1, 2, 3].map(i => Object.assign(makeFiller(ai), { id: 883000 + i, arch: p.arch, est: p.est + 10 }))); const before = stashList().includes(p);
      stashSeason(G.year); const kept = osAIOk(p, ai, G.year) ? true : stashList().includes(p);
      ok('O10', no === again && !no && yes && before && kept, `경쟁 심함+고액 바이아웃 → 보류 ${!no}, 계약 만료 → 합류 ${yes}`); }
    // O11 자연어: 핵심어로 의도, 못 읽으면 되묻기
    { fresh(); const p = mk(me0, { role: '로테이션', n: 2 }); osOpen(p.id); const a0 = G.osx.ask; osText('너무 비쌉니다. 좀 깎아 주세요'); const a1 = G.osx.ask; const n0 = G.osx.log.length; osText('날씨 좋네요'); const back = /모르겠습니다/.test(G.osx.log[G.osx.log.length - 1][1]); osText('첫 시즌 출전 시간을 약속하죠');
      ok('O11', a1 < a0 && back && G.osx.log.length > n0 && G.osx.prom === 1, '인하 요구·되묻기·역할 약속 인식'); }
    // O12 UI·저장·숨은 값·주 난수
    { fresh(); const p = mk(me0, { role: '로테이션', n: 2 }); const r0 = RNG.s; const html = pageRoster(); osOpen(p.id); osAct('player'); osAct('cut'); UI.modal = { t: 'os' }; const md = osModal(); const rngSame = RNG.s === r0;
      const pk = await packSave('t'); const st = JSON.stringify([G.osx, p.stash.oc]); const rr = await unpackSave(pk.str); const G2 = rr && rr.G ? rr.G : G; const same = JSON.stringify([G2.osx, G2.stash.find(z => z.id === p.id).stash.oc]) === st;
      const hid = /잠재|realOvr|수락 확률|의사 점수|\bw:\s*-?\d/.test(md + stashCard()); UI.modal = null;
      ok('O12', /data-a="osopen"/.test(html) && /바이아웃 필요/.test(html) && /EIPPA/.test(html) && /해외 권리 협상/.test(md) && /추정 모델/.test(md) && !hid && rngSame && same, `UI·저장 왕복 ${same}·주 난수 보존 ${rngSame}·숨은 값 없음 ${!hid}`); }
    return out;
  });
  for (const [id, c, n] of R) console.log(c ? 'PASS' : 'FAIL', id, n); console.log('page errors:', errs.length ? errs.join(' | ') : 'none'); console.log(R.filter(x => x[1]).length + '/' + R.length); await b.close();
})();
