// Parses the uploaded source text files (ㅇㅇ/로스터, ㅇㅇ/드래프트, ㅇㅇ/add_stats.js)
// into a seed JSON used by the "real data" start mode.
// Usage: node tools/parse-data.js  -> writes src/seed-data.js
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.resolve(__dirname, '../../ㅇㅇ');
const OUT = path.resolve(__dirname, '../src/seed-data.js');

const TEAM_META = {
  'ATLANTA HAWKS': ['ATL', 'Atlanta', 'Hawks', 3], 'BOSTON CELTICS': ['BOS', 'Boston', 'Celtics', 4],
  'BROOKLYN NETS': ['BKN', 'Brooklyn', 'Nets', 5], 'CHARLOTTE HORNETS': ['CHA', 'Charlotte', 'Hornets', 2],
  'CHICAGO BULLS': ['CHI', 'Chicago', 'Bulls', 4], 'CLEVELAND CAVALIERS': ['CLE', 'Cleveland', 'Cavaliers', 2],
  'DALLAS MAVERICKS': ['DAL', 'Dallas', 'Mavericks', 4], 'DENVER NUGGETS': ['DEN', 'Denver', 'Nuggets', 3],
  'DETROIT PISTONS': ['DET', 'Detroit', 'Pistons', 3], 'GOLDEN STATE WARRIORS': ['GSW', 'Golden State', 'Warriors', 5],
  'HOUSTON ROCKETS': ['HOU', 'Houston', 'Rockets', 4], 'INDIANA PACERS': ['IND', 'Indiana', 'Pacers', 2],
  'LA CLIPPERS': ['LAC', 'LA', 'Clippers', 4], 'LOS ANGELES LAKERS': ['LAL', 'Los Angeles', 'Lakers', 5],
  'MEMPHIS GRIZZLIES': ['MEM', 'Memphis', 'Grizzlies', 1], 'MIAMI HEAT': ['MIA', 'Miami', 'Heat', 3],
  'MILWAUKEE BUCKS': ['MIL', 'Milwaukee', 'Bucks', 2], 'MINNESOTA TIMBERWOLVES': ['MIN', 'Minnesota', 'Timberwolves', 2],
  'NEW ORLEANS PELICANS': ['NOP', 'New Orleans', 'Pelicans', 1], 'NEW YORK KNICKS': ['NYK', 'New York', 'Knicks', 5],
  'OKLAHOMA CITY THUNDER': ['OKC', 'Oklahoma City', 'Thunder', 1], 'ORLANDO MAGIC': ['ORL', 'Orlando', 'Magic', 2],
  'PHILADELPHIA 76ERS': ['PHI', 'Philadelphia', '76ers', 4], 'PHOENIX SUNS': ['PHX', 'Phoenix', 'Suns', 3],
  'PORTLAND TRAIL BLAZERS': ['POR', 'Portland', 'Trail Blazers', 2], 'SACRAMENTO KINGS': ['SAC', 'Sacramento', 'Kings', 2],
  'SAN ANTONIO SPURS': ['SAS', 'San Antonio', 'Spurs', 2], 'TORONTO RAPTORS': ['TOR', 'Toronto', 'Raptors', 4],
  'UTAH JAZZ': ['UTA', 'Utah', 'Jazz', 1], 'WASHINGTON WIZARDS': ['WAS', 'Washington', 'Wizards', 3],
};
const ABBRS = Object.values(TEAM_META).map(m => m[0]);

function parseRatingLine(line) {
  const m = line.match(/FIN:([\d/]+)\s*\|\s*SHT:([\d/]+)\s*\|\s*PLY:([\d/]+)\s*\|\s*DEF:([\d/]+)\s*\|\s*ATH:([\d/]+)\s*\|\s*IQ:([\d/]+)/);
  if (!m) return null;
  const g = m.slice(1).map(s => s.split('/').map(Number));
  return { FIN: g[0], SHT: g[1], PLY: g[2], DEF: g[3], ATH: g[4], IQ: g[5] };
}

function parseContract(text, salary) {
  const c = { raw: text.trim(), start: null, end: null, type: 'vet', options: [], ntc: /NTC/.test(text) };
  // last (yyyy-yy) group wins (extensions list the newest deal last)
  const ranges = [...text.matchAll(/\((\d{4})-(\d{2})\)/g)];
  if (ranges.length) {
    const r = ranges[ranges.length - 1];
    c.start = Number(r[1]) + 1; // season label = ending year
    c.end = 2000 + Number(r[2]);
  }
  if (/RS/.test(text)) c.type = 'rookie';
  if (/min/.test(text)) c.type = 'min';
  const po = text.match(/PO (\d{2})-(\d{2})/);
  if (po) c.options.push({ season: 2000 + Number(po[2]), kind: 'PO' });
  const to = text.match(/TO (\d{2})-(\d{2})/);
  if (to) { const a = 2000 + Number(to[1]) + 1, b = 2000 + Number(to[2]); for (let s = a; s <= b; s++) c.options.push({ season: s, kind: 'TO' }); }
  if (/\bexp\b/.test(text)) c.end = 2026;
  if (!c.end) c.end = 2026;
  if (c.end < 2026) c.end = 2026;
  c.salary = salary;
  return c;
}

function parseDraft(text) {
  const m = text.match(/(\d{4}) R(\d)(?: #(\d+))?/);
  if (m) return { year: Number(m[1]), round: Number(m[2]), pick: m[3] ? Number(m[3]) : null };
  const u = text.match(/UDFA,? debut (\d{4})/);
  if (u) return { year: Number(u[1]) - 1, round: 0, pick: null };
  return { year: null, round: 0, pick: null };
}

function teamCodeIn(s) {
  const m = s.match(/\b([A-Z]{3})\b/g) || [];
  return m.filter(x => ABBRS.includes(x));
}

function parsePickLine(owner, round, year, body) {
  // Returns a pick record from the ORIGINAL team's point of view.
  const p = { year, round, original: owner, owner, protection: null, note: body.trim(), certain: true };
  const prot = body.match(/Top-(\d+) protected/i);
  if (/^Own/.test(body)) {
    // "Own 1R (Top-5 protected → 미컨베이 시 OKC행...)" means owed to another team with protection
    const head = body.split('|')[0];
    if (prot && /행/.test(head)) { const t = teamCodeIn(head); if (t.length) { p.owner = t[0]; p.protection = Number(prot[1]); } }
  } else if (/^없음|^TO /.test(body)) {
    const head = body.split('|')[0];
    const t = teamCodeIn(head.replace(/원래 [A-Z]{3}→/, ''));
    if (/몰수/.test(body)) { p.owner = null; p.forfeited = true; }
    else if (t.length) {
      // "UTA→MEM행" style chains: last arrow destination
      const chain = head.match(/([A-Z]{3})→([A-Z]{3})행/);
      p.owner = chain ? chain[2] : t[0];
      if (prot) p.protection = Number(prot[1]);
      if (/Lottery protected/i.test(head)) p.protection = 14;
    } else { p.owner = '?'; p.certain = false; }
  }
  return p;
}

function parseRosterFile(file) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  const teams = [];
  let t = null, mode = null, round = 1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const hm = line.match(/^\[([A-Z0-9 .]+)\] \| (\w+) Division \| (East|West)/);
    if (hm && TEAM_META[hm[1]]) {
      const meta = TEAM_META[hm[1]];
      t = { name: hm[1], abbr: meta[0], city: meta[1], nick: meta[2], market: meta[3], division: hm[2], conf: hm[3], players: [], picks: [], notes: [] };
      teams.push(t); mode = null; continue;
    }
    if (!t) continue;
    if (/^#|^\[FA_MARKET|^\[TWO_WAY/.test(line) && /FA_MARKET|TWO_WAY/.test(line)) { t = null; continue; }
    if (/^Payroll:/.test(line)) { t.payrollNote = line.trim(); continue; }
    if (/^Dead Cap:/.test(line)) { t.deadNote = line.trim(); const dm = line.match(/~\$([\d.]+)M/); t.deadCap = dm ? Math.round(Number(dm[1]) * 1e6) : 0; continue; }
    if (/^Note:/.test(line)) { t.notes.push(line.replace(/^Note:\s*/, '').trim()); continue; }
    if (/^Name\s+\|/.test(line)) { mode = 'players'; continue; }
    if (/^-{5}/.test(line)) continue;
    if (/^Two-Way:/.test(line)) {
      const body = line.replace(/^Two-Way:\s*/, '');
      for (const m of body.matchAll(/([^,(]+?)\s*\((\w+(?:\/\w+)?),\s*(\d+),\s*([^)]+)\)/g)) {
        t.players.push({ name: m[1].trim(), pos: m[2], age: Number(m[3]), salary: 636435, contract: { raw: 'Two-Way', start: 2026, end: 2026, type: 'twoway', options: [], salary: 636435 }, draft: parseDraft(m[4]), twoWay: true });
      }
      mode = null; continue;
    }
    if (/^Draft Pick Assets/.test(line)) { mode = 'picks'; continue; }
    if (mode === 'picks') {
      if (/\[1st Round\]/.test(line)) { round = 1; continue; }
      if (/\[2nd Round\]/.test(line)) { round = 2; continue; }
      const pm = line.match(/^\s+- (\d{4}): (.*)$/);
      if (pm) t.picks.push(parsePickLine(t.abbr, round, Number(pm[1]), pm[2]));
      continue;
    }
    if (mode === 'players' && line.includes('|')) {
      const cols = line.split('|').map(s => s.trim());
      if (cols.length < 6 || !/^\d+$/.test(cols[2])) continue;
      const salary = Number(cols[3].replace(/[$,]/g, '')) || 0;
      t.players.push({ name: cols[0], pos: cols[1], age: Number(cols[2]), salary, contract: parseContract(cols[4], salary), draft: parseDraft(cols[5]) });
    }
  }
  return teams;
}

function parseAddStats() {
  const txt = fs.readFileSync(path.join(SRC, 'add_stats.js'), 'utf8');
  const out = {};
  for (const m of txt.matchAll(/'([^']+)': \[\s*'  ▶ OVR:(\d+)[^']*',\s*'[^']*',\s*'  ▶ 포텐셜: 피크OVR (\d+)[^']*',\s*'  ▶ \[능력치\] ([^']+)'/g)) {
    out[m[1]] = { ovr: Number(m[2]), peak: Number(m[3]), ratings: parseRatingLine(m[4]) };
  }
  return out;
}

const GRADE = { 'S': 96, 'A+': 92, 'A': 87, 'B+': 82, 'B': 77, 'B-': 72, 'C+': 67, 'C': 60 };
function parseDraft2026() {
  const lines = fs.readFileSync(path.join(SRC, '드래프트/드래프트_2026.txt'), 'utf8').split(/\r?\n/);
  const out = [];
  let cur = null;
  for (const line of lines) {
    const h = line.match(/^#(\d+) ([^|]+?) \| ([A-Z/]+) \| (\d+)cm ?\/ ?(\d+)kg ?\/ ?윙스팬 ?(\d+)cm(.*)$/);
    if (h) {
      cur = { rank: Number(h[1]), name: h[2].trim().split(' ').map(w => w.charAt(0) + w.slice(1).toLowerCase()).join(' '), pos: h[3], ht: Number(h[4]), wt: Number(h[5]), ws: Number(h[6]) };
      const rest = h[7];
      const ag = rest.match(/\| (\d{2}) \|/); if (ag) cur.age = Number(ag[1]);
      const cf = rest.match(/\| ([A-C][+-]?|S)\/([A-C][+-]?|S)\s*$/); if (cf) { cur.ceil = GRADE[cf[1]]; cur.floor = GRADE[cf[2]]; }
      const org = rest.match(/^\s*\| ([^|]+) \|/); if (org) cur.origin = org[1].trim();
      out.push(cur); continue;
    }
    if (!cur) continue;
    const ag = line.match(/나이: (\d+)/); if (ag) cur.age = Number(ag[1]);
    const og = line.match(/^출신: ([^|]+)/) || line.match(/^([^|]+) \| 나이/); if (og && !cur.origin) cur.origin = og[1].trim();
    const pt = line.match(/Ceiling ([A-C][+-]?|S) \/ Floor ([A-C][+-]?|S)/); if (pt) { cur.ceil = GRADE[pt[1]]; cur.floor = GRADE[pt[2]]; }
    if (/\[입문능력치\]|^\s*FIN:/.test(line)) { const r = parseRatingLine(line); if (r) cur.ratings = r; }
  }
  return out.filter(p => p.ratings);
}

const teams = parseRosterFile(path.join(SRC, '로스터/로스터_동부.txt')).concat(parseRosterFile(path.join(SRC, '로스터/로스터_서부.txt')));
const stats = parseAddStats();
const draft2026 = parseDraft2026();

// Picks: resolve unknown destinations using other teams' "+ XXX 1R" acquisitions.
for (const t of teams) for (const p of t.picks) {
  if (p.owner === '?') {
    const tag = `${p.original} ${p.round}R`;
    const holder = teams.find(o => o.abbr !== p.original && o.picks.some(q => q.year === p.year && q.round === p.round && q.note.includes(tag)));
    if (holder) { p.owner = holder.abbr; p.certain = true; p.resolvedBy = 'acquirer-line'; }
    else { p.owner = p.original; p.certain = false; p.unresolved = true; }
  }
}
const seed = {
  source: {
    rosterAsOf: '2026-02-28',
    files: ['ㅇㅇ/로스터/로스터_동부.txt', 'ㅇㅇ/로스터/로스터_서부.txt', 'ㅇㅇ/드래프트/드래프트_2026.txt', 'ㅇㅇ/add_stats.js'],
    caveat: '업로드된 이전 프로젝트 자료 기준. 공식 데이터로 재검증되지 않음. 연도별 세부 연봉 구조는 원문에 없어 연 5% 인상(신인 규모는 고정)으로 추정.',
  },
  teams: teams.map(t => ({ ...t })),
  ratings: stats,
  draft2026,
};
fs.writeFileSync(OUT, '// AUTO-GENERATED by tools/parse-data.js — do not edit by hand\n(function(G){G.SEED=' + JSON.stringify(seed) + ';})(globalThis.NBAGM=globalThis.NBAGM||{});\n');
const nPlayers = teams.reduce((a, t) => a + t.players.length, 0);
const unresolved = teams.flatMap(t => t.picks).filter(p => p.unresolved).length;
console.log(`teams=${teams.length} players=${nPlayers} picks=${teams.reduce((a, t) => a + t.picks.length, 0)} unresolvedPicks=${unresolved} ratedPlayers=${Object.keys(stats).length} draft2026=${draft2026.length}`);
for (const t of teams) if (t.players.length < 13) console.log('short roster', t.abbr, t.players.length);
