#!/usr/bin/env python3
# v0.42: builds src/seed-data.js (G.SEED) for the 2026-27 start from Basketball-Reference pages fetched by
# tools/fetch-season.sh: team rosters (position, height, weight, birth date, country, college, experience, two-way),
# team contract pages (exact salaries 2026-27..2031-32, player/team options, payroll notes: non-guaranteed years,
# rookie scale, extensions, trades), draft pages 2005-2026 (year/round/pick/team) and the salary cap history.
# Team metadata (market size) and future draft-pick ownership (2027+) come from tools/seed-base.json
# (previous seed from the uploaded project files, as of 2026-02-28).
# Usage: python3 -I tools/build-seed.py <pagesdir> src/seed-data.js
import sys, os, re, json, html, datetime

src, out = sys.argv[1], sys.argv[2]
S0 = 2027  # first game season (2026-27)
base = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'seed-base.json'), encoding='utf-8'))
BBR = {'BOS': 'BOS', 'BKN': 'BRK', 'CHA': 'CHO', 'PHX': 'PHO'}
TEAMMAP = {'BRK': 'BKN', 'NJN': 'BKN', 'CHO': 'CHA', 'CHH': 'CHA', 'PHO': 'PHX', 'SEA': 'OKC', 'NOH': 'NOP', 'NOK': 'NOP', 'VAN': 'MEM'}
COUNTRY = {'us': '미국', 'ca': '캐나다', 'fr': '프랑스', 'au': '호주', 'de': '독일', 'rs': '세르비아', 'es': '스페인', 'gb': '영국', 'tr': '튀르키예', 'si': '슬로베니아',
           'gr': '그리스', 'lt': '리투아니아', 'lv': '라트비아', 'hr': '크로아티아', 'it': '이탈리아', 'cm': '카메룬', 'ng': '나이지리아', 'jp': '일본', 'nz': '뉴질랜드',
           'br': '브라질', 'ar': '아르헨티나', 'do': '도미니카', 'bs': '바하마', 'jm': '자메이카', 'ss': '남수단', 'cd': 'DR콩고', 'sn': '세네갈', 'ml': '말리',
           'fi': '핀란드', 'ua': '우크라이나', 'il': '이스라엘', 'ba': '보스니아', 'me': '몬테네그로', 'ge': '조지아', 'ch': '스위스', 'at': '오스트리아', 'cz': '체코',
           'pl': '폴란드', 'se': '스웨덴', 'dk': '덴마크', 'nl': '네덜란드', 'be': '벨기에', 'pt': '포르투갈', 'ru': '러시아', 'cn': '중국', 'kr': '대한민국', 'ph': '필리핀',
           'lc': '세인트루시아', 'gn': '기니', 'ao': '앙골라', 'eg': '이집트', 'pr': '푸에르토리코', 'mx': '멕시코', 'ht': '아이티', 'tt': '트리니다드토바고', 'gh': '가나',
           'cv': '카보베르데', 'sd': '수단', 'mk': '북마케도니아', 'ie': '아일랜드', 'hu': '헝가리', 'no': '노르웨이', 'vc': '세인트빈센트', 'lu': '룩셈부르크', 'ga': '가봉'}

def rows_of(page, tid):
    m = re.search(r'<table[^>]*id="%s"[^>]*>(.*?)</table>' % tid, page, re.S)
    return re.findall(r'<tr[^>]*>(.*?)</tr>', m.group(1), re.S) if m else []
def cells(row):
    return {a: b for a, b in re.findall(r'<t[dh][^>]*data-stat="([^"]+)"[^>]*>(.*?)</t[dh]>', row, re.S)}
def text(s): return html.unescape(re.sub(r'<[^>]+>', '', s or '')).replace('\xa0', ' ').strip()
def money(s):
    t = re.sub(r'[^\d]', '', text(s)); return int(t) if t else 0
def read(name):
    p = os.path.join(src, name)
    return open(p, encoding='utf-8', errors='replace').read().replace('<!--', '').replace('-->', '')

# ---- draft history: bbr id -> {year, round, pick, tid}
drafted = {}
for y in range(2005, 2027):
    try: page = read(f'draft_NBA_{y}.html')
    except FileNotFoundError: continue
    for r in rows_of(page, 'stats'):
        c = cells(r); m = re.search(r'/players/\w/([a-z0-9]+)\.html', c.get('player', ''))
        if not m: continue
        pk = int(text(c.get('pick_overall')) or 0)
        tm = re.search(r'/teams/([A-Z]{3})/', c.get('team_id', ''))
        drafted[m.group(1)] = {'year': y, 'round': 1 if pk <= 30 else 2, 'pick': pk if pk <= 30 else pk - 30, 'tid': TEAMMAP.get(tm.group(1), tm.group(1)) if tm else None}

# ---- salary cap history (2026-27 figure)
cap = None
try:
    for r in rows_of(read('contracts_salary-cap-history.html'), 'salary_cap_history'):
        c = cells(r)
        if text(c.get('year_id') or c.get('season')).startswith('2026-27'): cap = money(c.get('cap'))
except FileNotFoundError: pass

# 2025-26 minimum salary by years of service (2023 CBA), scaled to 2026-27 by the cap ratio
MIN = [1272870, 2048494, 2296274, 2296274, 2296274, 2296274, 2296274, 2296274, 2296274, 2296274, 3634153]
CAPK = (cap or 164961000) / 154647000
def ht_cm(s):
    m = re.match(r'(\d+)-(\d+)', s); return round((int(m.group(1)) * 12 + int(m.group(2))) * 2.54) if m else None
def age_at(born, ref=datetime.date(2027, 2, 1)):  # BBR season-age convention (age on Feb 1 of the season)
    return ref.year - born.year - ((ref.month, ref.day) < (born.month, born.day))

teams, unmatched_draft = [], 0
for bt in base['teams']:
    ab = bt['abbr']; code = BBR.get(ab, ab)
    roster = read(f'teams_{code}_2027.html'); con = read(f'contracts_{code}.html')
    # payroll notes per player
    notes = {}
    for r in rows_of(con, 'payroll-notes'):
        c = cells(r); n = text(c.get('player'))
        if n: notes[n] = re.sub(r'\s+', ' ', text(c.get('notes') or c.get('note') or ''))
    # contracts
    deals = {}
    for r in rows_of(con, 'contracts'):
        c = cells(r); n = text(c.get('player'))
        if not n or n in ('Player', 'Team Totals'): continue
        sal, opts = [], []
        for i in range(1, 7):
            cell = re.search(r'<td[^>]*data-stat="y%d"[^>]*>' % i, r)
            v = money(c.get(f'y{i}', ''))
            if not v: break
            sal.append(v)
            if i == 1: continue  # this season's option was already decided (exercised) before the season
            if cell and 'salary-pl' in cell.group(0): opts.append({'season': S0 + i - 1, 'kind': 'PO'})
            elif cell and 'salary-tm' in cell.group(0): opts.append({'season': S0 + i - 1, 'kind': 'TO'})
        deals[n] = {'salaries': sal, 'options': opts, 'gtd': money(c.get('remain_gtd', ''))}
    players = []
    for r in rows_of(roster, 'roster'):
        c = cells(r); raw = text(c.get('player'))
        if not raw or raw == 'Player': continue
        tw = '(TW)' in raw; name = re.sub(r'\s*\(TW\)', '', raw).strip()
        m = re.search(r'/players/\w/([a-z0-9]+)\.html', c.get('player', '')); pid = m.group(1) if m else None
        bd = text(c.get('birth_date'))
        try: born = datetime.datetime.strptime(bd, '%B %d, %Y').date()
        except ValueError: born = None
        flag = re.search(r'f-i f-(\w\w)', c.get('flag', '')) or re.search(r'>(\w\w)<', c.get('flag', ''))
        cc = (flag.group(1) if flag else text(c.get('flag')).split(' ')[0]).lower()
        exp = text(c.get('years_experience')); yos = 0 if exp in ('R', '') else int(exp)
        d = drafted.get(pid)
        if not d:
            old = base['oldPlayers'].get(name)
            d = old['draft'] if old and old['draft'].get('year') else {'year': None, 'round': 0, 'pick': None, 'tid': None}
            if not old: unmatched_draft += 1
        deal = deals.get(name, {'salaries': [], 'options': [], 'gtd': 0})
        note = notes.get(name, '')
        ng = sorted({S0 + int(y[:4]) - 2026 for y in re.findall(r'(\d{4}-\d{2}) is not guaranteed', note)})
        # contract type: two-way / rookie scale (1st-rounder within four seasons of the draft) / minimum / veteran
        sal = deal['salaries']
        if tw: kind = 'twoway'
        elif d.get('round') == 1 and d.get('year') and d['year'] >= S0 - 4: kind = 'rookie'  # rookie scale runs four seasons (an extension follows in the salary list)
        elif sal and sal[0] <= MIN[min(yos, 10)] * CAPK * 1.02: kind = 'min'  # at the league minimum for his service years
        else: kind = 'vet'
        if not sal and not tw: sal = [0]; kind = 'min'  # on the roster without a listed salary (camp/Exhibit 10): league minimum
        trade = re.search(r'Traded from (\w{3}) to (\w{3}) ([A-Z][a-z]+ \d+, \d{4})', note)
        players.append({
            'name': name, 'bbr': pid, 'pos': text(c.get('pos')) or 'SF', 'age': age_at(born) if born else None, 'born': bd,
            'ht': ht_cm(text(c.get('height'))), 'wt': round(int(text(c.get('weight')) or 0) * 0.4536) or None,
            'country': COUNTRY.get(cc, cc.upper()), 'countryCode': cc, 'college': text(c.get('college')) or None, 'yos': yos,
            'draft': {k: d.get(k) for k in ('year', 'round', 'pick', 'tid')},
            'contract': {'salaries': sal if not tw else [], 'options': deal['options'], 'type': kind, 'notGuaranteed': ng, 'guaranteedTotal': deal['gtd'], 'raw': note[:260]},
            'number': text(c.get('number')) or None, 'acquired': {'from': TEAMMAP.get(trade.group(1), trade.group(1)), 'date': trade.group(3)} if trade else None,
        })
    t = {k: bt[k] for k in ('name', 'abbr', 'city', 'nick', 'market', 'division', 'conf', 'picks')}
    t['players'] = players
    t['payroll'] = sum(p['contract']['salaries'][0] for p in players if p['contract']['salaries'])
    teams.append(t)

data = {
    'source': {'rosterAsOf': '2026-12-05', 'startSeason': S0, 'site': 'Basketball-Reference (team rosters, team contract pages, draft pages, salary cap history)',
               'fetched': '2026-12-05', 'picksFrom': base['source'].get('rosterAsOf'),
               'caveat': '로스터·계약은 2026-12-05에 받은 Basketball-Reference 자료입니다. 2026-27 개막 뒤 바뀐 이동이 일부 섞여 있을 수 있습니다. 미래 지명권 소유는 이전 자료(2026-02-28) 기준입니다.'},
    'cap2027': cap, 'teams': teams, 'ratings': base['ratings'], 'draft2026': None,
}
js = '// AUTO-GENERATED by tools/build-seed.py from Basketball-Reference (2026-27 rosters, contracts, profiles)\n(function(G){G.SEED=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';})(globalThis.NBAGM=globalThis.NBAGM||{});\n'
open(out, 'w', encoding='utf-8').write(js)
n = sum(len(t['players']) for t in teams)
from collections import Counter
print('teams', len(teams), 'players', n, 'twoway', sum(p['contract']['type'] == 'twoway' for t in teams for p in t['players']),
      'types', Counter(p['contract']['type'] for t in teams for p in t['players']), 'no draft match', unmatched_draft, 'cap', cap, 'bytes', len(js))
print('payroll range', min(t['payroll'] for t in teams), max(t['payroll'] for t in teams))
