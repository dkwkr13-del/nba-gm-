// 정규시즌 동률 타이브레이커 테스트 (engine.js standings·tbRec, 룰_경기시즌 순위 결정) — NBA Tiebreaker Procedures:
//   2팀: 상대 전적 → 디비전 1위 → 디비전 승률 → 컨퍼런스 승률 → PO권 상대 → 득실차 / 3팀+: 디비전 1위 → 합산 상대 전적 → …
// 실행: node NBA_GM/web/tests/tiebreak_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage(); const errs = []; pg.on('pageerror', e => errs.push(e.message));
  await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  const R = await pg.evaluate(() => {
    const out = [], ok = (id, c, n) => out.push([id, !!c, n || '']); localStorage.clear();
    previewLeague(7, 'real'); startGame(3, 7); G.easy = true; let m = 0; while (G.phase !== 'reg' && m++ < 300) stepOne(); const S = G.S, I = a => ABBR.indexOf(a);
    const clean = () => { for (let t = 0; t < 30; t++) S.rec[t] = [30 - t % 15, 20 + t % 15]; S.h2h = [...Array(30)].map(() => Array(30).fill(0)); S.pd = Array(30).fill(0); };
    const pos = (a, c) => standings(c).indexOf(I(a));
    // T1 두 팀 동률: 상대 전적이 먼저 (득실차가 반대여도)
    clean(); S.rec[I('BOS')] = [40, 20]; S.rec[I('MIA')] = [40, 20]; S.h2h[I('MIA')][I('BOS')] = 2; S.h2h[I('BOS')][I('MIA')] = 1; S.pd[I('BOS')] = 300;
    ok('T1', pos('MIA', 'E') < pos('BOS', 'E'), `BOS·MIA 40-20, MIA 상대 전적 2-1 → MIA ${pos('MIA', 'E') + 1}위, BOS ${pos('BOS', 'E') + 1}위`);
    // T2 상대 전적 같고 다른 디비전: 디비전 1위가 앞
    clean(); S.rec[I('BOS')] = [40, 20]; S.rec[I('MIA')] = [40, 20]; S.rec[I('ATL')] = [45, 15]; S.pd[I('MIA')] = 300;
    ok('T2', pos('BOS', 'E') < pos('MIA', 'E'), `MIA는 디비전 2위(ATL 1위), BOS는 대서양 1위 → BOS 앞 (MIA 득실차 +300이어도)`);
    // T3 같은 디비전: 디비전 승률 → 컨퍼런스 승률
    clean(); S.rec[I('BOS')] = [40, 20]; S.rec[I('NYK')] = [40, 20]; S.h2h[I('NYK')][I('PHI')] = 3; S.h2h[I('BOS')][I('PHI')] = 1; S.h2h[I('PHI')][I('BOS')] = 2;
    ok('T3', pos('NYK', 'E') < pos('BOS', 'E'), `BOS·NYK 같은 대서양, 디비전 승률 NYK 3-0 vs BOS 1-2 → NYK 앞`);
    // T4 세 팀 동률: 디비전 1위 먼저, 그다음 합산 상대 전적
    clean(); for (const a of ['DEN', 'GSW', 'DAL']) S.rec[I(a)] = [42, 18]; for (const a of ['MIN', 'OKC', 'POR', 'UTA']) S.rec[I(a)] = [30, 30]; S.rec[I('LAL')] = [50, 10]; S.rec[I('HOU')] = [50, 10];
    S.h2h[I('GSW')][I('DAL')] = 3; S.h2h[I('GSW')][I('DEN')] = 2; S.h2h[I('DEN')][I('GSW')] = 1; S.h2h[I('DAL')][I('DEN')] = 1;
    const o4 = ['DEN', 'GSW', 'DAL'].sort((a, b) => pos(a, 'W') - pos(b, 'W'));
    ok('T4', o4.join() === 'DEN,GSW,DAL', `DEN(북서부 1위)·GSW·DAL 42-18 → ${o4.join(' > ')} (GSW 합산 5-1, DAL 1-3)`);
    // T5 모두 같으면 득실차
    clean(); S.rec[I('CHI')] = [33, 27]; S.rec[I('CLE')] = [33, 27]; S.rec[I('DET')] = [50, 10]; S.pd[I('CLE')] = 50; S.pd[I('CHI')] = 10;
    ok('T5', pos('CLE', 'E') < pos('CHI', 'E'), `CHI·CLE 같은 디비전, 전적·승률 모두 같음 → 득실차 CLE +50 앞`);
    // T6 실제 시즌: 상대 전적·득실차가 쌓이고 순위가 승률 순을 지킴
    localStorage.clear(); previewLeague(9, 'real'); startGame(3, 9); G.easy = true; let n = 0; while (G.phase !== 'reg' && n++ < 300) stepOne(); while (G.S.day < 40 && n++ < 700) stepOne();
    const S2 = G.S, st = standings('W'), pc = t => S2.rec[t][0] / Math.max(1, S2.rec[t][0] + S2.rec[t][1]), sumW = S2.h2h.flat().reduce((a, x) => a + x, 0), sumR = [...Array(30).keys()].reduce((a, t) => a + S2.rec[t][0], 0), pd0 = S2.pd.reduce((a, x) => a + x, 0);
    ok('T6', sumW === sumR && pd0 === 0 && st.every((t, i) => !i || pc(st[i - 1]) >= pc(t) - 1e-12) && st.length === 15, `40일: 상대 전적 합 ${sumW} = 승 합 ${sumR}, 득실차 합 ${pd0}, 서부 15팀 승률 순`);
    return out; });
  let f = 0; for (const [id, c, n] of R) { console.log(`${c ? 'PASS' : 'FAIL'} ${id} — ${n}`); if (!c) f++; }
  if (errs.length) { console.log('page errors:', errs.slice(0, 3)); f++; }
  await b.close(); process.exit(f ? 1 : 0); })();
