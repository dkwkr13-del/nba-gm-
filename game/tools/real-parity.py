#!/usr/bin/env python3
"""v0.48: real NBA title concentration and playoff series results from Basketball-Reference pages, as the reference
for the balance report. Pages (fetched 2026-12-05, 3.3 s apart): /leagues/ (champions), /leagues/NBA_<y>.html
(standings), /playoffs/NBA_<y>.html (series), /leagues/NBA_<y>_games-<month>.html (scores, 2023-25).
usage: python3 tools/real-parity.py <pages dir> reports/real-parity.json"""
import re, sys, json, statistics as st
D, OUT = sys.argv[1], sys.argv[2]
rd = lambda f: open(f'{D}/{f}', encoding='utf-8', errors='replace').read()
idx = rd('index.html'); champ = {}
for m in re.finditer(r'<tr[^>]*>(.*?)</tr>', idx, re.S):
    y = re.search(r'/leagues/NBA_(\d{4})\.html', m.group(1)); c = re.search(r'data-stat="champion"\s*><a href="/teams/([A-Z]{3})/', m.group(1))
    if y and c: champ[int(y.group(1))] = c.group(1)
def standings(y):
    t = rd(f'NBA_{y}.html').replace('<!--', '').replace('-->', ''); teams = {}
    for tbl in ('confs_standings_E', 'confs_standings_W', 'divs_standings_E', 'divs_standings_W'):
        i = t.find(f'id="{tbl}"')
        if i < 0: continue
        for m in re.finditer(r'<tr[^>]*>(.*?)</tr>', t[i:t.find('</table>', i)], re.S):
            a = re.search(r'/teams/([A-Z]{3})/', m.group(1)); w = re.search(r'data-stat="wins"[^>]*>(\d+)', m.group(1)); l = re.search(r'data-stat="losses"[^>]*>(\d+)', m.group(1))
            if a and w: teams[a.group(1)] = int(w.group(1)) / (int(w.group(1)) + int(l.group(1)))
    return teams
seasons, series = {}, []
for y in range(1980, 2027):
    p = standings(y); ch = champ.get(y)
    seasons[y] = {'champ': ch, 'rank': 1 + sum(1 for v in p.values() if v > p[ch])}   # ties share the better rank
    if y < 1996: continue
    body = re.sub(r'\s+', ' ', rd(f'PO_{y}.html')); body = body[body.find('id="all_playoffs"'):]
    for m in re.finditer(r"<strong>([^<]+)</strong>(?:(?!<strong>).)*?/teams/([A-Z]{3})/\d+\.html'>[^<]*</a> over <a href='/teams/([A-Z]{3})/\d+\.html'>[^<]*</a> ?&nbsp;\((\d)-(\d)\)", body):
        r_, w, l, a, b = m.groups()
        if w in p and l in p: series.append({'y': y, 'round': r_, 'gap': round((p[w] - p[l]) * 82, 1), 'games': int(a) + int(b), 'bo': 2 * int(a) - 1})
def share(ranks, f): return round(sum(1 for r in ranks if f(r)) / len(ranks), 3)
r30 = [seasons[y]['rank'] for y in range(1996, 2026)]
fav = [(x['gap'] > 0, abs(x['gap'])) for x in series if x['gap'] != 0]
fr = lambda lo, hi: round(sum(f for f, d in fav if lo <= d < hi) / max(1, sum(1 for f, d in fav if lo <= d < hi)), 3)
b7 = [x for x in series if x['bo'] == 7]
noise = {}
for y in (2023, 2024, 2025):
    rows = []
    for mo in ['october', 'november', 'december', 'january', 'february', 'march', 'april']:
        t = rd(f'G_{y}_{mo}.html'); t = t[t.find('id="schedule"'):]
        for r in re.findall(r'<tr ?>(.*?)</tr>', t, re.S):
            hp = re.search(r'data-stat="home_pts"[^>]*>(\d+)', r); vp = re.search(r'data-stat="visitor_pts"[^>]*>(\d+)', r)
            if hp and vp: rows.append(int(hp.group(1)) - int(vp.group(1)))
    rows = rows[:1230]; noise[y] = {'games': len(rows), 'marginSd': round(st.pstdev(rows), 1), 'homeWin': round(sum(1 for x in rows if x > 0) / len(rows), 3)}
out = {'source': 'Basketball-Reference, fetched 2026-12-05', 'seasons': seasons,
       'champRank_1996_2025': {'n': 30, 'rank1': share(r30, lambda r: r == 1), 'top4': share(r30, lambda r: r <= 4), 'rank6plus': share(r30, lambda r: r >= 6), 'mean': round(sum(r30) / 30, 2)},
       'series_1996_2026': {'n': len(series), 'betterRecordWins': fr(0, 99), 'byGap': {'0-4': fr(0, 4), '4-8': fr(4, 8), '8-14': fr(8, 14), '14+': fr(14, 99)},
                            'bestOf7Length': {str(n): round(sum(1 for x in b7 if x['games'] == n) / len(b7), 3) for n in (4, 5, 6, 7)}},
       'regularSeason': noise}
json.dump(out, open(OUT, 'w'), ensure_ascii=False)
print(json.dumps({k: v for k, v in out.items() if k != 'seasons'}, ensure_ascii=False))
