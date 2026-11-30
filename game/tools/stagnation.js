// Decompose long rebuild stagnation from a long-run JSON that has per-team snapshots (v0.21+).
// An episode starts when a team drops to ≤28 wins (82-game pace) after a >28 season and has ≥10 seasons left.
// "stuck": no ≥48-win season afterwards; "recovered": reaches ≥48 within the run. Features are averaged over the
// first 5 seasons of the episode and compared between the two groups.
// Usage: node tools/stagnation.js [reports/longrun.json] [out.md]
'use strict';
const fs = require('fs'), path = require('path');
const file = process.argv[2] || path.join(__dirname, '../reports/longrun.json');
const out = process.argv[3] || path.join(__dirname, '../reports/stagnation.md');
const J = JSON.parse(fs.readFileSync(file, 'utf8'));
const eps = [];
for (const r of J.results) {
  const rows = r.rows; if (!rows[0].snap) throw new Error('no snapshots in ' + file);
  const teams = Object.keys(rows[0].wins);
  for (const t of teams) {
    const w = rows.map(x => x.wins[t] == null ? null : x.wins[t] / ((x.games || 82) / 82));
    let openUntil = -1; // one episode per drought: dips inside an unrecovered drought are not new episodes
    for (let i = 0; i < w.length; i++) {
      if (i <= openUntil) continue;
      if (w[i] == null || !(w[i] <= 28 && (i === 0 || w[i - 1] > 28))) continue;
      const j = w.findIndex((x, k) => k > i && x != null && x >= 48);
      openUntil = j > 0 ? j : w.length;
      if (w.length - i < 10) continue;
      const span = rows.slice(i, Math.min(rows.length, i + 5)).map(x => x.snap && x.snap[t]).filter(Boolean);
      if (!span.length) continue;
      const avg = k => { const v = span.map(s => s[k]).filter(x => typeof x === 'number'); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
      const flips = span.reduce((n, s, k) => n + (k && s.st !== span[k - 1].st ? 1 : 0), 0);
      const rebuildShare = span.filter(s => s.st === 'rebuild').length / span.length;
      const topPicks = span.filter(s => s.pick != null && s.pick <= 5).length;
      eps.push({ seed: r.seed, t, start: rows[i].season, stuck: j < 0, len: j < 0 ? null : j - i,
        f: { market: avg('mk'), cash: avg('cash'), payOverCap: span.reduce((a, s) => a + (s.pay - s.cap), 0) / span.length, dead: avg('dead'), badContracts: avg('bad'), ovr8: avg('ovr8'), age8: avg('age8'), coach: avg('cq'), gmRisk: avg('risk'), firstRoundPicksOwned: avg('picks'), top5Picks: topPicks, rebuildShare, strategyFlips: flips } });
    }
  }
}
const stuck = eps.filter(e => e.stuck), rec = eps.filter(e => !e.stuck);
const mean = (arr, k) => { const v = arr.map(e => e.f[k]).filter(x => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
const sd = (arr, k) => { const m = mean(arr, k); const v = arr.map(e => e.f[k]).filter(x => x != null); return v.length > 1 ? Math.sqrt(v.reduce((a, x) => a + (x - m) ** 2, 0) / (v.length - 1)) : 0; };
const keys = Object.keys(eps[0] ? eps[0].f : {});
const rowsOut = keys.map(k => { const a = mean(stuck, k), b = mean(rec, k), s = Math.sqrt((sd(stuck, k) ** 2 + sd(rec, k) ** 2) / 2) || 1; return { k, stuck: a, rec: b, d: a != null && b != null ? (a - b) / s : 0 }; }).sort((x, y) => Math.abs(y.d) - Math.abs(x.d));
const KO = { market: '시장 규모(1~5)', cash: '구단 현금(M)', payOverCap: '페이롤−캡(M)', dead: '데드머니(M)', badContracts: '악성 계약 수', ovr8: '상위 8명 OVR', age8: '상위 8명 나이', coach: '감독 역량', gmRisk: '단장 위험 성향', firstRoundPicksOwned: '보유 1R 픽 수', top5Picks: '5순위 이내 지명 횟수', rebuildShare: '리빌딩 전략 유지 비율', strategyFlips: '전략 전환 횟수' };
const f = x => x == null ? '—' : (Math.abs(x) >= 10 ? x.toFixed(0) : x.toFixed(2));
const md = [`# 장기 정체 원인 분해 (${path.basename(file)}, 버전 ${J.version.game})`, '', `에피소드: 28승 이하로 떨어진 시점에 10시즌 이상 남아 있던 경우 ${eps.length}건 — 장기 정체 ${stuck.length}건 / 회복 ${rec.length}건(회복 기간 중앙값 ${rec.length ? rec.map(e => e.len).sort((a, b) => a - b)[Math.floor(rec.length / 2)] : '—'}시즌). 특징값은 에피소드 첫 5시즌 평균입니다.`, '',
  '| 특징 | 장기 정체 평균 | 회복 평균 | 표준화 차이(d) |', '|---|---|---|---|', ...rowsOut.map(r => `| ${KO[r.k] || r.k} | ${f(r.stuck)} | ${f(r.rec)} | ${r.d >= 0 ? '+' : ''}${r.d.toFixed(2)} |`), '',
  '|d|가 클수록 두 집단을 가르는 특징입니다(0.5 이상이면 뚜렷한 차이). 표본이 작아 인과가 아닌 연관입니다.', '',
  '장기 정체 사례: ' + stuck.map(e => `${e.seed}:${e.t}(${e.start})`).join(', '), ''].join('\n');
fs.writeFileSync(out, md);
console.log(md);
