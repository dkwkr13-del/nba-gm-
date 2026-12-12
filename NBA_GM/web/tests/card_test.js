// 디자인 시스템 2단계 테스트: 선수 카드 구조, 구단 카드(공개 정보만), 인라인 간격 → 유틸 클래스, 순위표 행 클릭
// 실행: node NBA_GM/web/tests/card_test.js   (먼저 python3 NBA_GM/web/build.py)
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 1440, height: 900 } }); const errs = [], out = [], ok = (id, c, n) => out.push([id, !!c, n || '']);
  pg.on('pageerror', e => errs.push(e.message)); await pg.goto('file://' + path.resolve(__dirname, '../nba_gm.html'));
  await pg.click('[data-a=new][data-v=real]'); await pg.click('.tcard >> nth=12'); await pg.waitForSelector('.top');
  const R = (f, a) => pg.evaluate(f, a);
  // C1 선수 카드: 머리말·평가/계약 카드·최근 시즌, 숨은 값 문구 없음
  { const pid = await R(() => G.teams[me()][0].id); await R(id => { UI.modal = { t: 'player', v: id }; render(); }, pid);
    const h = await pg.$eval('.modal', e => ({ cards: [...e.querySelectorAll('.card h3')].map(x => x.textContent.replace(/\s+/g, ' ').trim()), head: !!e.querySelector('.pcard-h'), html: e.innerHTML }));
    ok('C1', h.head && ['평가', '계약·공개 지표', '최근 시즌'].every(t => h.cards.some(c => c.startsWith(t))) && !/잠재|potential|realOvr/i.test(h.html), `카드 ${h.cards.join(' | ')}`);
    await pg.keyboard.press('Escape'); }
  // C2 순위표 → 구단 카드 → 로스터 선수 클릭 → 선수 카드
  { await R(() => { UI.modal = null; UI.tradeTeam = (me() + 2) % 30; go('trade'); }); await pg.click('[data-a=team]');
    {  const m = await pg.$eval('.modal', e => ({ t: e.textContent, rows: e.querySelectorAll('tr[data-a=player]').length, html: e.innerHTML }));
      ok('C2', m.rows >= 10 && /개요/.test(m.t) && !/재정 등급|AI 가치|잠재/.test(m.html), `구단 카드 로스터 ${m.rows}명`);
      await pg.click('.modal tr[data-a=player] >> nth=0'); const t2 = await R(() => UI.modal && UI.modal.t); ok('C2b', t2 === 'player', `선수 카드로 전환 ${t2}`); }
  }
  { const has = (await pg.evaluate(() => 1)) && fs.readFileSync(path.resolve(__dirname, '../app.js'), 'utf8').includes('data-a="team" data-v="${tt}"'); ok('C2c', has, '순위표 행이 구단 카드로 연결(시즌 중 화면)'); }
  // C3 구단 카드의 트레이드 버튼 → 트레이드 화면에서 해당 구단 선택
  { await R(() => { UI.modal = { t: 'team', v: (me() + 4) % 30 }; render(); }); const T = await R(() => (me() + 4) % 30); await pg.click('.modal [data-a=mlink]'); const r = await R(() => ({ p: UI.page, t: UI.tradeTeam, m: UI.modal }));
    ok('C3', r.p === 'trade' && r.t === T && !r.m, `이동 ${r.p}, 상대 ${r.t}, 모달 ${JSON.stringify(r.m)}`); }
  // C4 인라인 margin-top 제거(유틸 클래스)
  { const src = fs.readFileSync(path.resolve(__dirname, '../app.js'), 'utf8'); const n = (src.match(/style="margin-top:\d+px"/g) || []).length; ok('C4', n <= 3, `app.js 남은 인라인 margin-top ${n}건`); }
  // C6 3단계: 빈 상태는 .scrow.empty, 게이지는 meter 컴포넌트 하나, 복합 인라인 스타일 정리
  { const src = fs.readFileSync(path.resolve(__dirname, '../app.js'), 'utf8'); const st = (src.match(/style="[^"$]*"/g) || []).length; const gauge = /function gauge\(/.test(src);
    await R(() => { go('league'); }); const emp = await pg.$$eval('.scrow.empty', e => e.length); const gl = await R(() => { go('owner'); return [...document.querySelectorAll('.gauge')].filter(e => !/구단주/.test(e.textContent)).length; });   /* 구단주 신뢰는 숨은 값 — 게이지 대신 말(팬·언론 2개) */
    ok('C6', st <= 4 && !gauge && emp >= 1 && gl >= 2, `app.js 고정값 인라인 style ${st}건, 중복 gauge 함수 ${gauge}, 리그 빈 상태 ${emp}개, 구단주 화면 meter ${gl}개`); }
  ok('C5', errs.length === 0, `페이지 오류 ${errs.length}건 ${errs.slice(0, 2).join(' | ')}`);
  for (const [id, c, n] of out) console.log(c ? 'PASS' : 'FAIL', id, n); console.log(out.filter(x => x[1]).length + '/' + out.length); await b.close();
})();
