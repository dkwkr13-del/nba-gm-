// Balance report: long-run metrics vs. approximate real-NBA reference ranges (from memory, not an exact dataset).
// Usage: node tools/balance.js [reports/longrun.json] [reports/balance.md]
'use strict';
const fs = require('fs'), path = require('path');
const file = process.argv[2] || path.join(__dirname, '../reports/longrun.json');
const out = process.argv[3] || path.join(__dirname, '../reports/balance.md');
const J = JSON.parse(fs.readFileSync(file, 'utf8'));
const A = J.results.map(r => r.analysis), R = J.results.map(r => r.rows);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// v0.47: title metrics from the larger parity probe (tools/parity-probe.js, 8 seeds) when present. 3 seeds alone swing by
// ±2~3 distinct champions, which is wider than the gap the range is meant to catch.
const PF = path.join(path.dirname(out), 'parity.json');
const P = fs.existsSync(PF) ? JSON.parse(fs.readFileSync(PF, 'utf8')) : null;
const PR = P ? Object.values(P.results) : null;
const RPF = path.join(path.dirname(out), 'real-parity.json');
const RP = fs.existsSync(RPF) ? JSON.parse(fs.readFileSync(RPF, 'utf8')) : null;
const sd = a => Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / Math.max(1, a.length - 1));
const title = (k, ak) => PR ? mean(PR.map(x => x[k])) : mean(A.map(a => a[ak]));
const perRow = k => mean(R.map(rows => mean(rows.map(x => x[k] || 0))));
const M = [
  ['평균 득점(PPG)', perRow('ppg'), [108, 117], '2020~25 실제 약 111~115'],
  ['3점 시도 비중', perRow('tpaShare'), [0.38, 0.46], '2023-24 약 0.39, 2024-25 약 0.42'],
  ['최고 승률 팀 승수', perRow('topWins'), [57, 68], '실제 1996~2025 평균 63.9승(58~73, BBR)'],
  ['최저 승률 팀 승수', perRow('botWins'), [10, 24], '대체로 15~20승'],
  ['평균 나이(로스터)', perRow('avgAge'), [25.5, 27.5], '약 26~27세'],
  ['30시즌 우승 구단 수', title('distinct', 'distinctChampions'), [10, 18], '1996~2025 13곳'],
  ...(PR && PR[0].champRecordRank ? [
    ['우승팀이 정규시즌 승률 1위인 비율', mean(PR.flatMap(x => x.champRecordRank).map(r => r === 1 ? 1 : 0)), [0.33, 0.55], `실제 ${RP ? Math.round(RP.champRank_1996_2025.rank1 * 100) : 43}%(1996~2025, BBR)`],
    ['우승팀이 정규시즌 승률 4위 이내인 비율', mean(PR.flatMap(x => x.champRecordRank).map(r => r <= 4 ? 1 : 0)), [0.8, 0.97], `실제 ${RP ? Math.round(RP.champRank_1996_2025.top4 * 100) : 90}%(1996~2025, BBR)`],
  ] : []),
  ...(PR ? [['전년도 우승팀이 다시 우승한 비율', mean(PR.flatMap(x => x.champs.slice(1).map((c, i) => c === x.champs[i] ? 1 : 0))), [0.12, 0.3], (() => { if (!RP || !RP.seasons) return '실제 24%(1996~2025)'; const ys = Object.keys(RP.seasons).map(Number).filter(y => y >= 1997 && y <= 2025); const r = ys.filter(y => RP.seasons[y] && RP.seasons[y - 1] && RP.seasons[y].champ === RP.seasons[y - 1].champ).length / ys.length; return `실제 ${Math.round(r * 100)}%(1997~2025, BBR)`; })()]] : []), // v0.66
  ['30시즌 최다 우승', title('maxTitles', 'maxTitles'), [3, 7], 'LAL 6회'],
  ['최장 연속 우승', title('longestStreak', 'longestStreak'), [1, 4], '3연패(CHI·LAL)'],
  ['시즌당 트레이드', perRow('trades'), [25, 70], '연간 약 40~60건(드래프트·오프시즌 포함)'],
  ['시즌당 3구단 이상 트레이드', perRow('multi'), [2, 10], '연간 수 건'],
  ['연간 로스터 이동률', perRow('turnoverYear'), [0.3, 0.5], '선수의 약 1/3 이상이 매년 소속이 바뀜'],
  ['시즌당 단장 교체', perRow('gmChanges'), [2, 6], '연간 3~5회 안팎'],
  ['리빌딩 기간 중앙값(시즌)', mean(A.map(a => a.rebuildSeasonsMedian || 0)), [4, 8], '수년'],
];
const rows = M.map(([k, v, [lo, hi], ref]) => ({ k, v, lo, hi, ref, ok: v >= lo && v <= hi, dir: v < lo ? '낮음' : v > hi ? '높음' : '' }));
const f = v => Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2);
const md = [`# 밸런스 종합 리포트 (${J.seasons}시즌 × ${J.seeds.length}시드, 버전 ${J.version.game})`, '',
  '실제 NBA 기준 범위는 기억에 기반한 근사치입니다(정확한 통계 집계가 아님). 범위를 벗어나면 "조정 대상"으로 표시합니다.', '',
  '| 지표 | 게임 | 기준 범위 | 실제 참고 | 판정 |', '|---|---|---|---|---|',
  ...rows.map(r => `| ${r.k} | ${f(r.v)} | ${r.lo}~${r.hi} | ${r.ref} | ${r.ok ? '정상' : `조정 대상(${r.dir})`} |`), '',
  `정상 ${rows.filter(r => r.ok).length}/${rows.length}`, '',
  ...(RP ? [`실제 플레이오프(${RP.series_1996_2026.n}개 시리즈, 1996~2026): 승률이 높은 팀의 시리즈 승률 ${Math.round(RP.series_1996_2026.betterRecordWins * 100)}%, 승수 차이 14승 이상 ${Math.round(RP.series_1996_2026.byGap['14+'] * 100)}%. 실제 정규시즌 경기 점수 차 표준편차 ${Object.values(RP.regularSeason).map(x => x.marginSd).join('·')}점(2023~25). 게임 비교는 DEVLOG v0.48 참고.`, ''] : []),
  ...(PR ? [`우승 관련 3개 지표(우승 구단 수·최다 우승·최장 연속)는 우승 전용 프로브 ${PR.length}시드 × ${P.seasons}시즌(버전 ${P.version}) 평균. 우승 구단 수 시드별 ${PR.map(x => x.distinct).join('·')}, 표준편차 ${sd(PR.map(x => x.distinct)).toFixed(2)}. 장기 테스트 ${A.length}시드만의 값은 ${f(mean(A.map(a => a.distinctChampions)))}.`, ''] : [])].join('\n');
fs.writeFileSync(out, md);
console.log(md);
