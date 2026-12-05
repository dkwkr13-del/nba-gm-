#!/usr/bin/env python3
# v0.41: builds src/real-careers.js (G.REAL_CAREERS) from Basketball-Reference pages fetched by tools/fetch-careers.sh.
# Real pre-game careers (2003-04 .. 2025-26, playoffs included since v0.42) for the players in src/real-ratings.js: season totals, award wins,
# vote finishes, All-Star selections, championships and Finals MVPs; plus all-time / single-season leader tables.
# Usage: python3 -I tools/build-careers.py <pagesdir> src/real-careers.js
import sys, os, re, json, html, unicodedata

src, out = sys.argv[1], sys.argv[2]
THROUGH = 2026  # last real season before the game starts (game season 2027 = 2026-27)
TEAM = {'BRK': 'BKN', 'NJN': 'BKN', 'CHO': 'CHA', 'CHH': 'CHA', 'PHO': 'PHX', 'SEA': 'OKC', 'NOH': 'NOP', 'NOK': 'NOP', 'VAN': 'MEM'}

def norm(n):
    n = unicodedata.normalize('NFKD', n)
    n = ''.join(c for c in n if not unicodedata.combining(c)).lower()
    n = re.sub(r' (jr|sr)\.?$', '', n); n = re.sub(r' (iii|ii|iv)$', '', n)
    return re.sub(r'[^a-z]', '', n)

def cells(row):
    out = {}
    for m in re.finditer(r'<(?:td|th)[^>]*data-stat="([a-z_0-9]+)"[^>]*>(.*?)</(?:td|th)>', row, re.S):
        out[m.group(1)] = m.group(2)
    return out

def text(s): return html.unescape(re.sub(r'<[^>]+>', '', s or '')).strip()
def num(s):
    t = text(s)
    try: return float(t) if t else 0.0
    except ValueError: return 0.0

real_js = open(os.path.join(os.path.dirname(__file__), '..', 'src', 'real-ratings.js'), encoding='utf-8').read()
REAL = json.loads(real_js[real_js.index('G.REAL=') + 7: real_js.rindex('};') + 1])['players']
want = set(REAL.keys())

FIELDS = [('games', 'gp'), ('games_started', 'gs'), ('mp', 'min'), ('fg', 'fgm'), ('fga', 'fga'), ('fg3', 'tpm'), ('fg3a', 'tpa'), ('ft', 'ftm'), ('fta', 'fta'), ('orb', 'orb'), ('drb', 'drb'), ('ast', 'ast'), ('stl', 'stl'), ('blk', 'blk'), ('tov', 'tov'), ('pf', 'pf'), ('pts', 'pts')]
WIN = {'MVP': 'MVP', 'DPOY': '올해의 수비수', 'ROY': '올해의 신인', '6MOY': '식스맨', 'MIP': '기량발전상'}
TEAMS = {'NBA1': 'All-NBA 1st', 'NBA2': 'All-NBA 2nd', 'NBA3': 'All-NBA 3rd', 'DEF1': 'All-Defensive 1st', 'DEF2': 'All-Defensive 2nd'}

by_id = {}
for y in range(2004, THROUGH + 1):
    page = open(os.path.join(src, f'NBA_{y}_totals.html'), encoding='utf-8', errors='replace').read()
    rows = re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.S)
    pending = set()  # ids whose combined multi-team row awaits its last team
    for r in rows:
        m = re.search(r'data-append-csv="([^"]+)"', r)
        if not m: continue
        c = cells(r); pid = m.group(1); name = text(c.get('name_display') or c.get('player'))
        team = text(c.get('team_name_abbr') or c.get('team_id'))
        if not name or name == 'League Average': continue
        rec = by_id.setdefault(pid, {'name': name, 'rows': {}, 'aw': set()})
        stats = [round(num(c.get(k))) for k, _ in FIELDS]
        if re.match(r'^(TOT|\dTM)$', team):
            rec['rows'][y] = [y, None] + stats; pending.add(pid)      # combined row; team = last one listed below
        elif pid in pending:
            rec['last'] = TEAM.get(team, team)                        # per-team split rows: keep the latest
        elif y not in rec['rows']:
            rec['rows'][y] = [y, TEAM.get(team, team)] + stats
        aw = text(c.get('awards'))
        for tok in [t.strip() for t in aw.split(',') if t.strip()]:
            rec['aw'].add((y, tok))
    # resolve combined rows to the last team listed that season
    for pid in pending:
        rec = by_id[pid]; rec['rows'][y][1] = rec.pop('last', None) or 'FA'

# playoff totals (v0.42): one row per player and season (the last team listed)
po = {}
for y in range(2004, THROUGH + 1):
    p = os.path.join(src, f'PO_{y}_totals.html')
    if not os.path.exists(p): continue
    page = open(p, encoding='utf-8', errors='replace').read()
    for r in re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.S):
        m = re.search(r'data-append-csv="([^"]+)"', r)
        if not m: continue
        c = cells(r); pid = m.group(1); team = text(c.get('team_name_abbr') or c.get('team_id'))
        stats = [round(num(c.get(k) if k in c else c.get({'games': 'g', 'games_started': 'gs'}.get(k, k)))) for k, _ in FIELDS]
        if not stats[0]: continue
        rows = po.setdefault(pid, {})
        if re.match(r'^(TOT|\dTM)$', team) or y not in rows: rows[y] = [y, TEAM.get(team, team)] + stats
        elif rows[y][1] in ('TOT',) or re.match(r'^\dTM$', str(rows[y][1])): rows[y][1] = TEAM.get(team, team)

# champions & Finals MVP
champ = {}
page = open(os.path.join(src, 'playoffs.html'), encoding='utf-8', errors='replace').read()
for r in re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.S):
    c = cells(r)
    yr = text(c.get('year_id') or c.get('season'))
    if not re.match(r'^\d{4}$', yr): continue
    y = int(yr)
    if y < 2004 or y > THROUGH: continue
    ch = c.get('champion', '')
    tm = re.search(r'/teams/([A-Z]{3})/', ch)
    fm = re.search(r'/players/\w/([a-z0-9]+)\.html', c.get('finals_mvp', '') or c.get('mvp_finals', '') or '')
    champ[y] = {'tid': TEAM.get(tm.group(1), tm.group(1)) if tm else None, 'fmvp': fm.group(1) if fm else None}

# pick one BBR id per game key (same normalised name: the most recent career wins)
key_of = {}
for pid, rec in by_id.items():
    k = norm(rec['name'])
    last = max(rec['rows']) if rec['rows'] else 0
    if k not in want and last < THROUGH - 1: continue  # rated players, plus anyone active in the last two seasons
    prev = key_of.get(k)
    if not prev or last > max(by_id[prev]['rows']) or (last == max(by_id[prev]['rows']) and sum(r[2] for r in rec['rows'].values()) > sum(r[2] for r in by_id[prev]['rows'].values())):
        key_of[k] = pid

players = {}
for k, pid in key_of.items():
    rec = by_id[pid]
    rows = [rec['rows'][y] for y in sorted(rec['rows'])]
    aw, votes, allstar = [], [], []
    for (y, tok) in sorted(rec['aw']):
        m = re.match(r'^(MVP|DPOY|ROY|6MOY|MIP)-(\d+)$', tok)
        if m:
            rank = int(m.group(2))
            if rank == 1: aw.append([y, WIN[m.group(1)]])
            if rank <= 5: votes.append([y, m.group(1), rank])
        elif tok == 'AS': allstar.append(y)
        elif tok in TEAMS: aw.append([y, TEAMS[tok]])
    rings = [y for y, ch in champ.items() if ch['tid'] and rec['rows'].get(y) and (rec['rows'][y][1] == ch['tid'])]
    for y, ch in champ.items():
        if ch['fmvp'] == pid: aw.append([y, '파이널 MVP'])
    players[k] = {'id': pid, 'rows': rows, 'aw': sorted(aw), 'v': votes, 'as': allstar, 'rings': sorted(rings), 'po': [po[pid][y] for y in sorted(po.get(pid, {}))]}

def leaders(fname, season=False):
    p = os.path.join(src, fname)
    if not os.path.exists(p): return []
    page = open(p, encoding='utf-8', errors='replace').read()
    out = []
    for r in re.findall(r'<tr[^>]*>(.*?)</tr>', page, re.S):
        tds = re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)
        if len(tds) < 2: continue
        nm_raw = next((t for t in tds if '/players/' in t), None)
        if not nm_raw: continue
        nm = text(nm_raw).replace('*', '').strip()
        active = '<strong>' in r or '<b>' in nm_raw
        vals = [text(t) for t in tds if re.match(r'^[\d,]+$', text(t))]
        if not vals: continue
        val = int(vals[-1].replace(',', ''))
        if season:
            sm = re.search(r'(\d{4})-(\d{2})', text(r))
            ym = re.findall(r'<td>(\d{4})</td>', r)  # playoff tables list the year alone
            if sm: out.append([nm, val, int(sm.group(1)) + 1])
            elif ym and len(vals) >= 2: out.append([nm, int(vals[-2].replace(',', '')), int(ym[-1])])
            else: continue
        else:
            out.append([nm, val, 1 if active else 0])
        if len(out) >= 25: break
    return out

lead = {'career': {}, 'season': {}, 'careerP': {}, 'seasonP': {}}
for s in ['pts', 'trb', 'ast', 'stl', 'blk', 'fg3', 'g']:
    lead['career'][s] = leaders(f'career_{s}.html')
    lead['season'][s] = leaders(f'season_{s}.html', True)
    lead['careerP'][s] = leaders(f'career_p_{s}.html')
    lead['seasonP'][s] = leaders(f'season_p_{s}.html', True)

data = {'source': 'Basketball-Reference season and playoff totals 2003-04..2025-26 (awards column), playoffs index, career/season leaders (regular season and playoffs)', 'fetched': '2026-12-05', 'through': THROUGH,
        'fields': ['season', 'tid'] + [f for _, f in FIELDS], 'players': players, 'champs': champ, 'leaders': lead}
js = '// AUTO-GENERATED by tools/build-careers.py from Basketball-Reference (real careers before the game start)\n(function(G){G.REAL_CAREERS=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';})(globalThis.NBAGM=globalThis.NBAGM||{});\n'
open(out, 'w', encoding='utf-8').write(js)
print('players', len(players), 'of', len(want), 'rows', sum(len(p['rows']) for p in players.values()), 'awards', sum(len(p['aw']) for p in players.values()), 'champs', len(champ), 'bytes', len(js))
print('leaders', {g: {k: len(v) for k, v in lead[g].items()} for g in lead}, 'po rows', sum(len(p['po']) for p in players.values()))
