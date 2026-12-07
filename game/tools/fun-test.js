// v0.64 재미 테스트(§19): 플레이어처럼 "다음 이벤트까지 진행"만 반복하며 세 가지 출발점(우승 후보·중위권·리빌딩)을
// 2시즌씩 돌리고, 체감 지표를 기록한다. 실제 기준이 있는 항목은 BBR 2023~25 정규시즌 경기 결과(3,690경기)와 비교한다.
// 사용: node tools/fun-test.js [seeds=fun1,fun2,fun3] [seasons=2] [out=reports/fun-test.json]  (reports/fun-test.md도 같이 씀)
'use strict';
const fs = require('fs'), path = require('path');
const G = require(path.join(__dirname, '../tests/load.js'));
const SEEDS = (process.argv[2] || 'fun1,fun2,fun3').split(','); let SEED = SEEDS[0]; const SEASONS = +(process.argv[3] || 2), OUT = process.argv[4] || path.join(__dirname, '../reports/fun-test.json');
// 실제 2023~25 정규시즌(BBR 경기 일정 페이지, 3,690경기): 점수 차 3점 이내·5점 이내·20점 이상, 연장 비율
const REAL = { close3: 0.149, close5: 0.253, blowout20: 0.186, ot: 0.054 };

function pickTeams() {
  const w = G.Game.newGame({ seed: SEED, userTid: 'BOS', mode: 'real' });
  const str = t => { const a = w.teamRoster[t].map(id => w.players[id]).filter(p => p && p.attrs && p.contract && p.contract.type !== 'twoway').map(p => G.Players.ovrOf(p.attrs)).sort((a, b) => b - a).slice(0, 8); return a.reduce((x, y) => x + y, 0) / 8; };
  const order = Object.keys(w.teams).sort((a, b) => str(b) - str(a));
  return [{ key: 'contender', name: '우승 후보', tid: order[0] }, { key: 'middle', name: '중위권', tid: order[Math.floor(order.length / 2)] }, { key: 'rebuild', name: '리빌딩', tid: order[order.length - 1] }];
}

function category(reason) {
  const r = String(reason || '');
  if (/트레이드 제안/.test(r)) return '트레이드 제안';
  if (/수신함|답장/.test(r)) return '답장 필요한 편지';
  if (/결장|부상/.test(r)) return '부상';
  if (/트레이드 마감/.test(r)) return '트레이드 마감';
  if (/개막|정규시즌 종료|플레이오프|드래프트|FA|자유계약|서머|시즌/.test(r)) return '시즌 단계';
  return '기타';
}

function run(sc) {
  const w = G.Game.newGame({ seed: SEED, userTid: sc.tid, mode: 'real' });
  w.settings.autoDraftUser = true;
  const games = [], mine = [];
  const orig = G.Match.simGame;
  G.Match.simGame = function (world, h, a, opts = {}) {
    const g = orig.apply(this, arguments);
    if (world === w && world.phase === 'regular' && !opts.playoffs) {
      const q3 = g.quarters[0].slice(0, 3).reduce((x, y) => x + y, 0) - g.quarters[1].slice(0, 3).reduce((x, y) => x + y, 0);
      const row = { m: g.hs - g.as, ot: g.ot, q3 };
      games.push(row);
      if ((h === w.userTid || a === w.userTid) && g.flow) {
        const sign = h === w.userTid ? 1 : -1; let worst = 0, best = 0;
        for (const [, hs, as] of g.flow) { const d = sign * (hs - as); worst = Math.min(worst, d); best = Math.max(best, d); }
        mine.push({ won: sign * row.m > 0, margin: sign * row.m, worst, best, ot: g.ot });
      }
    }
    return g;
  };
  const stops = [], startSeason = w.season; let lastStopDay = null, it = 0;
  const seasons = [];
  try {
    while (w.season < startSeason + SEASONS && it++ < 4000) {
      const before = w.season, phase = w.phase, day = w.day;
      if (phase === 'preseason') { G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15); } // 플레이어가 로스터를 채우는 단계
      const r = G.Game.advance(w, { until: 'event' });
      const reason = r && (r.stopReason || r.reason) || '';
      if (w.phase === 'regular' && phase === 'regular') { stops.push({ cat: category(reason), gap: lastStopDay == null ? null : w.day - lastStopDay }); lastStopDay = w.day; }
      else stops.push({ cat: category(reason), gap: null });
      for (const i of w.inbox) if (i.stop && !i.read) i.read = true; // 플레이어가 읽고 넘어감(트레이드 제안·편지는 무응답 → 만료·기본 답장)
      if (w.gm.fired && w.jobOffers) { G.Owner.takeJob(w, w.jobOffers[0]); sc.fired = (sc.fired || 0) + 1; }
      if (w.season !== before) lastStopDay = null;
      if (w.history.seasons.length > seasons.length && w.history.seasons.length <= SEASONS) {
        const hs = w.history.seasons[w.history.seasons.length - 1], rank = hs.standings.findIndex(x => x.tid === w.userTid) + 1, st = hs.standings[rank - 1];
        const ch = w.history.champions[w.history.champions.length - 1];
        seasons.push({ season: hs.season, w: st && st.w, l: st && st.l, rank, champion: ch && ch.champion === w.userTid });
      }
      if (day === w.day && phase === w.phase && before === w.season && !(r && r.simmed)) { /* 아무것도 진행되지 않음 */ if (++sc.stuck > 20) break; }
    }
  } finally { G.Match.simGame = orig; }
  const offers = w.inbox.filter(i => i.kind === 'trade-offer').length; // 멈춤 사유에 가려진 제안까지 수신함에서 직접 셈
  return { games, mine, stops, seasons, offers, userTid: w.userTid };
}

const pct = (n, d) => d ? n / d : 0;
function summarize(sc, r) {
  const g = r.games, n = g.length;
  const league = {
    games: n, close3: pct(g.filter(x => Math.abs(x.m) <= 3).length, n), close5: pct(g.filter(x => Math.abs(x.m) <= 5).length, n),
    blowout20: pct(g.filter(x => Math.abs(x.m) >= 20).length, n), ot: pct(g.filter(x => x.ot > 0).length, n),
    q4Comeback: pct(g.filter(x => x.q3 !== 0 && Math.sign(x.q3) !== Math.sign(x.m)).length, g.filter(x => x.q3 !== 0).length),
    q4Comeback10: pct(g.filter(x => Math.abs(x.q3) >= 10 && Math.sign(x.q3) !== Math.sign(x.m)).length, g.filter(x => Math.abs(x.q3) >= 10).length),
  };
  const m = r.mine, wins = m.filter(x => x.won);
  let sw = 0, sl = 0, cw = 0, cl = 0; for (const x of m) { if (x.won) { cw++; cl = 0; } else { cl++; cw = 0; } sw = Math.max(sw, cw); sl = Math.max(sl, cl); }
  const user = {
    games: m.length, close5Games: m.filter(x => Math.abs(x.margin) <= 5).length, close5Wins: m.filter(x => Math.abs(x.margin) <= 5 && x.won).length,
    comeback10: wins.filter(x => x.worst <= -10).length, comeback15: wins.filter(x => x.worst <= -15).length, blown15: m.filter(x => !x.won && x.best >= 15).length,
    otGames: m.filter(x => x.ot > 0).length, longestWin: sw, longestLoss: sl,
  };
  const reg = r.stops.filter(x => x.gap != null), gaps = reg.map(x => x.gap).sort((a, b) => a - b);
  const cats = {}; for (const s of r.stops) cats[s.cat] = (cats[s.cat] || 0) + 1;
  const pacing = { stops: r.stops.length, perSeason: r.stops.length / SEASONS, byKind: cats, medianDaysBetween: gaps.length ? gaps[Math.floor(gaps.length / 2)] : null, maxDaysBetween: gaps.length ? gaps[gaps.length - 1] : null, offers: r.offers };
  return { key: sc.key, name: sc.name, tid: sc.tid, seasons: r.seasons, league, user, pacing, fired: sc.fired || 0 };
}

if (require.main === module) {
  const out = { version: G.VERSION.game, seeds: SEEDS, seasons: SEASONS, real: REAL, runs: [] };
  for (const sd of SEEDS) { SEED = sd; for (const sc of pickTeams()) { sc.stuck = 0; const t0 = Date.now(); out.runs.push({ seed: sd, ...summarize(sc, run(sc)) }); console.error(sd, sc.name, sc.tid, ((Date.now() - t0) / 1000).toFixed(0) + 's'); } }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  const f = x => (x * 100).toFixed(1) + '%', avg = (a, fn) => a.reduce((t, x) => t + fn(x), 0) / a.length, R = out.runs;
  const L = k => avg(R, x => x.league[k]);
  const md = [`# 재미 테스트 기록 (v${out.version})`, '',
    `\`node tools/fun-test.js\`: 플레이어처럼 "다음 이벤트까지 진행"만 누르고, 멈출 때마다 알림을 읽고 넘어갑니다(트레이드 제안·편지에는 응답하지 않음, 드래프트는 자동). 출발점 3곳(시즌 전 상위 8명 OVR 1위·중간·꼴찌) × 시드 ${SEEDS.length}개 × ${SEASONS}시즌. 플레이어가 직접 거래·계약을 하지 않으므로 '아무것도 안 한 단장'의 체감입니다.`, '',
    '## 경기 체감 (정규시즌 전체 경기)', '', '| 지표 | 게임 | 실제(BBR 2023~25, 3,690경기) |', '|---|---|---|',
    `| 3점 차 이내 | ${f(L('close3'))} | ${f(REAL.close3)} |`, `| 5점 차 이내 | ${f(L('close5'))} | ${f(REAL.close5)} |`, `| 20점 차 이상 | ${f(L('blowout20'))} | ${f(REAL.blowout20)} |`, `| 연장 | ${f(L('ot'))} | ${f(REAL.ot)} |`,
    `| 3쿼터 뒤진 팀 역전승 | ${f(L('q4Comeback'))} | 실제 기준 없음 |`, `| 3쿼터 10점+ 뒤진 팀 역전승 | ${f(L('q4Comeback10'))} | 실제 기준 없음 |`, '',
    '## 우리 팀 (2시즌 합계, 시드 평균)', '', '| 출발점 | 성적 | 5점 이내 승/경기 | 10점+ 역전승 | 15점+ 역전승 | 15점+ 리드 역전패 | 최장 연승 | 최장 연패 |', '|---|---|---|---|---|---|---|---|'];
  for (const key of ['contender', 'middle', 'rebuild']) { const a = R.filter(x => x.key === key); if (!a.length) continue; const u = k => avg(a, x => x.user[k]).toFixed(1);
    md.push(`| ${a[0].name}(${a[0].tid}) | ${a.map(x => x.seasons.map(s => `${s.w}-${s.l}${s.champion ? '🏆' : ''}`).join('→')).join(' / ')} | ${u('close5Wins')}/${u('close5Games')} | ${u('comeback10')} | ${u('comeback15')} | ${u('blown15')} | ${u('longestWin')} | ${u('longestLoss')} |`); }
  md.push('', '## 진행 흐름 (멈춤)', '', '| 출발점 | 시즌당 멈춤 | 정규시즌 멈춤 간격 중앙/최대(일) | 받은 트레이드 제안(2시즌) | 멈춤 종류(2시즌 합계, 시드 평균) |', '|---|---|---|---|---|');
  for (const key of ['contender', 'middle', 'rebuild']) { const a = R.filter(x => x.key === key); if (!a.length) continue; const kinds = {}; a.forEach(x => Object.entries(x.pacing.byKind).forEach(([k, v]) => kinds[k] = (kinds[k] || 0) + v / a.length));
    md.push(`| ${a[0].name} | ${avg(a, x => x.pacing.perSeason).toFixed(1)} | ${avg(a, x => x.pacing.medianDaysBetween).toFixed(1)} / ${Math.max(...a.map(x => x.pacing.maxDaysBetween))} | ${avg(a, x => x.pacing.offers).toFixed(1)} | ${Object.entries(kinds).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')} |`); }
  fs.writeFileSync(OUT.replace(/\.json$/, '.md'), md.join('\n') + '\n');
  console.log(md.join('\n'));
}
module.exports = { REAL, category };
