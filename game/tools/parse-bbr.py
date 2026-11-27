"""Parse Basketball-Reference league tables (per_game, advanced, shooting, per_poss) into JSON.
Usage: python3 -I tools/parse-bbr.py <dir with NBA_<year>_<table>.html> <out.json>"""
import sys, re, json, html, unicodedata
src, out = sys.argv[1], sys.argv[2]
def norm(n):
    n = unicodedata.normalize('NFKD', n).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z]', '', n.lower().replace(' jr.', '').replace(' sr.', '').replace(' iii', '').replace(' ii', '').replace(' iv', ''))
def parse(path):
    t = open(path, encoding='utf-8', errors='ignore').read()
    t = t.replace('<!--', '').replace('-->', '')
    rows = {}
    m = re.search(r'<table[^>]*id="(per_game_stats|advanced|shooting|per_poss)"[^>]*>(.*?)</table>', t, re.S)
    body = m.group(2) if m else t
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', body, re.S):
        cells = dict(re.findall(r'<t[dh][^>]*data-stat="([^"]+)"[^>]*>(.*?)</t[dh]>', tr, re.S))
        name = cells.get('name_display') or cells.get('player')
        if not name: continue
        name = html.unescape(re.sub('<[^>]+>', '', name)).strip().rstrip('*')
        if not name or name == 'Player' or name == 'League Average': continue
        rec = {}
        for k, v in cells.items():
            v = html.unescape(re.sub('<[^>]+>', '', v)).strip()
            try: rec[k] = float(v) if v not in ('',) else None
            except ValueError: rec[k] = v
        team = rec.get('team_name_abbr') or rec.get('team_id') or ''
        key = norm(name)
        # keep combined row for traded players (2TM/3TM/TOT), else first row
        if key in rows and not re.match(r'\dTM|TOT', str(team)): continue
        rec['name'] = name
        rows[key] = rec
    return rows
res = {}
for y in (2025, 2026, 2027):
    res[y] = {}
    for tb in ('per_game', 'advanced', 'shooting', 'per_poss'):
        rows = parse(f'{src}/NBA_{y}_{tb}.html')
        for k, r in rows.items():
            res[y].setdefault(k, {})[tb] = r
    print(y, len(res[y]))
json.dump(res, open(out, 'w'))
k = 'nikolajokic'
for y in (2025, 2026, 2027):
    r = res[y].get(k, {})
    print(y, {t: {kk: r[t].get(kk) for kk in ('g', 'mp_per_g', 'pts_per_g', 'per', 'ts_pct', 'bpm', 'fg3a_per_fga_pct', 'pct_fga_00_03') if kk in r[t]} for t in r})
