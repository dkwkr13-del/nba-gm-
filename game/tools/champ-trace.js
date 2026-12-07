// 우승팀 추적: 시즌별 우승팀의 정규시즌 순위와 시점별 상위 8명 평균 OVR 순위(개막·마감일·PO 직전 건강/전체)를 JSONL로 출력.
// 사용: node tools/champ-trace.js <seed> <seasons>
const G = require(require('path').join(__dirname, '../tests/load.js'));
const seed = process.argv[2], N = +process.argv[3];
const w = G.Game.newGame({ seed, userTid: 'BOS', mode: 'real' }); w.settings.autoDraftUser = true; w.settings.notify = { injuries: false, offers: false, owner: false, draft: false };
const ovr = p => G.Players.ovrOf(p.attrs);
const top8 = (tid, healthy) => { const a = w.teamRoster[tid].map(id => w.players[id]).filter(p => p && p.attrs && p.contract && p.contract.type !== 'twoway' && (!healthy || !(p.injury && p.injury.days > 0))).map(ovr).sort((a, b) => b - a).slice(0, 8); return a.reduce((x, y) => x + y, 0) / 8; };
const snap = healthy => Object.fromEntries(Object.keys(w.teams).map(t => [t, top8(t, healthy)]));
const rk = (m, t) => Object.keys(m).sort((a, b) => m[b] - m[a]).indexOf(t) + 1;
for (let s = 0; s < N; s++) {
  G.AI.fillRoster(w, w.userTid, 14); G.AI.trimRoster(w, w.userTid, 15); G.Game.startRegularSeason(w);
  const pre = snap(false);
  let g = 0; while (w.phase === 'regular' && w.day <= w.calendar.tradeDeadline && g++ < 400) G.Game.advance(w, { until: 'deadline' });
  G.Game.advance(w, { days: 1 }); const dl = snap(false);
  g = 0; while (w.phase === 'regular' && g++ < 400) G.Game.advance(w, { until: 'season-end' });
  const po = snap(true), full = snap(false);
  g = 0; while (w.phase !== 'draft' && g++ < 300) G.Game.advance(w, { until: 'playoffs-end' });
  const hs = w.history.seasons[w.history.seasons.length - 1], c = w.history.champions[w.history.champions.length - 1], ch = c.champion;
  const rank = hs.standings.findIndex(x => x.tid === ch) + 1, best = hs.standings[0].tid;
  console.log(JSON.stringify({ seed, season: hs.season, ch, rank, w: hs.standings[rank - 1].w, preRk: rk(pre, ch), dlRk: rk(dl, ch), poRk: rk(po, ch), fullRk: rk(full, ch), dlGain: +(dl[ch] - pre[ch]).toFixed(2), best, bestPoRk: rk(po, best), bestFullRk: rk(full, best) }));
  G.Game.advance(w, { until: 'event' }); while (w.phase === 'freeagency') G.Game.advance(w, { until: 'event' });
  if (w.gm.fired && w.jobOffers) G.Owner.takeJob(w, w.jobOffers[0]);
}
