# v0.45: parse a Basketball-Reference player game log (regular season table).
# Each team game is one row: played (minutes) or a missed-game label —
#   'Did Not Play'  : dressed but not used (coach's decision, sometimes a minor knock)
#   'Did Not Dress' : in street clothes (injury/illness/rest)
#   'Inactive'      : off the active list (injury, or G League assignment)
#   'Not With Team' : away from the team (personal, suspension, trade pending)
import re, html

def parse(path):
    t = open(path, encoding='utf-8', errors='replace').read()
    i = t.find('id="player_game_log_reg"')
    if i < 0: return None
    t = t[i:t.find('</table>', i)]
    rows = []
    for m in re.finditer(r'<tr[^>]*>(.*?)</tr>', t, re.S):
        cells = dict((k, re.sub(r'<[^>]+>', '', v).strip()) for k, v in re.findall(r'data-stat="([a-z_0-9]+)"[^>]*>(.*?)</t[dh]>', m.group(1), re.S))
        if not cells.get('date') or not (cells.get('team_game_num_season') or '').isdigit(): continue
        label = next((l for l in ('Did Not Play', 'Did Not Dress', 'Inactive', 'Not With Team', 'Player Suspended') if l in m.group(1)), None)
        mp = cells.get('mp', '')
        rows.append({'date': cells['date'], 'g': int(cells['team_game_num_season'] or 0), 'team': cells.get('team_name_abbr'),
                     'status': label or ('played' if mp else 'unknown'), 'mp': mp})
    return rows

def gleague_games(path):
    """G League games per season (end year) from a BBR G League player page: Tip-Off Tournament + regular season.
    Returns (name, {year: games}) or (None, {}) for a missing page."""
    import os
    if not os.path.exists(path) or os.path.getsize(path) == 0: return None, {}
    t = open(path, encoding='utf-8', errors='replace').read().replace('<!--', '').replace('-->', '')
    name = re.search(r'<h1[^>]*>\s*<span>([^<]+)</span>', t)
    out = {}
    for tbl in ('nbdl_totals-sc', 'nbdl_totals-reg'):
        i = t.find('id="' + tbl + '"')
        if i < 0: continue
        for m in re.finditer(r'<tr[^>]*>(.*?)</tr>', t[i:t.find('</table>', i)], re.S):
            c = dict((k, re.sub(r'<[^>]+>', '', v).strip()) for k, v in re.findall(r'data-stat="([a-z_0-9]+)"[^>]*>(.*?)</t[dh]>', m.group(1), re.S))
            s = c.get('season', '')
            if re.match(r'^\d{4}-\d{2}$', s) and c.get('g', '').isdigit():
                y = int(s[:4]) + 1; out[y] = out.get(y, 0) + int(c['g'])
    return (html.unescape(name.group(1)) if name else None), out
