#!/usr/bin/env python3
import unicodedata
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

# ---- injury report (BBR, as of the fetch date): keep injuries that began before opening night (2026-10-20)
OPEN = datetime.date(2026, 10, 20); FETCH = datetime.date(2026, 12, 5)
MON = {m: i + 1 for i, m in enumerate(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])}
PART = [(r'ACL|Anterior Cruciate', 'kneeL', '전방십자인대 파열'), (r'Achilles', 'achilles', '아킬레스건 부상'), (r'Knee|Meniscus|Patell', 'kneeL', '무릎 부상'),
        (r'Ankle', 'ankle', '발목 부상'), (r'Foot|Toe|Heel|Plantar', 'foot', '발 부상'), (r'Hamstring|Calf|Groin|Quad|Thigh|Hip|Adductor', 'hamstring', '하체 근육 부상'),
        (r'Back|Spine|Disc', 'back', '허리 부상'), (r'Shoulder|Wrist|Hand|Finger|Elbow|Thumb|Arm|Hamate', 'shoulder', '상체 부상')]
injuries = {}
GAME0 = datetime.date(2026, 10, 21)   # game day 0 (first day of the season calendar)
GLDIR = sys.argv[3] if len(sys.argv) > 3 else None
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gamelog
NUM = {'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5, 'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10, 'twelve': 12}
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
def timeline(note, upd):
    # reported return timeline: "expected to miss 6 months" / "re-evaluated in six months" (from the report date),
    # "return between January and February" (the boundary between the two months)
    m = re.search(r'(?:miss|re-evaluated in|out)\s+(?:about |approximately )?(\d+|[a-z]+)(?:-to-\d+)?\s+(week|month)s?', note, re.I)
    if m:
        k = int(m.group(1)) if m.group(1).isdigit() else NUM.get(m.group(1).lower())
        if k: return upd + datetime.timedelta(days=round(k * (30.4 if m.group(2).lower() == 'month' else 7))), f'보고된 예상 기간({m.group(0)}, {upd} 보고)'
    m = re.search(r'between (' + '|'.join(MONTHS) + r') and (' + '|'.join(MONTHS) + r')', note)
    if m:
        mo = MONTHS.index(m.group(2)) + 1; y = 2026 if mo >= 7 else 2027
        return datetime.date(y, mo, 1), f'보고된 복귀 시점({m.group(1)}~{m.group(2)}, 두 달의 경계로 계산)'
    return None, None
try:
    ip = read('friv_injuries.fcgi') if os.path.exists(os.path.join(src, 'friv_injuries.fcgi')) else read('friv_injuries.html')
    for r in rows_of(ip, 'injuries'):
        c = cells(r); n = text(c.get('player')); note = text(c.get('note'))
        if not n or not note: continue
        try: upd = datetime.datetime.strptime(text(c.get('date_update')), '%a, %b %d, %Y').date()
        except ValueError: continue
        dates = [upd]
        for m, d in re.findall(r'\((Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d+)\)', note):
            mo = MON[m]; dates.append(datetime.date(2026 if mo >= 7 else 2027, mo, int(d)))
        began = min(dates)
        if began > OPEN: continue                     # happened after the season started: not part of the starting state
        season_out = 'Out For Season' in note
        part, label = next(((p, l) for rx, p, l in PART if re.search(rx, note.split(' - ')[0] + ' ' + note[:160], re.I)), ('foot', '부상'))
        # v0.45: days out from the first game day, from real sources only — season-ending report; else the reported
        # timeline; else the games the BBR game log shows him missing up to the fetch date (return date not announced)
        pm = re.search(r'/players/\w/(\w+)\.html', c.get('player') or '')
        log = gamelog.parse(os.path.join(GLDIR, f'{pm.group(1)}_2027.html')) if pm and GLDIR and os.path.exists(os.path.join(GLDIR, f'{pm.group(1)}_2027.html')) else None
        missed = [x for x in (log or []) if x['status'] != 'played']
        back = next((x for x in (log or []) if x['status'] == 'played'), None)
        seen_to = datetime.date.fromisoformat(missed[-1]['date']) if missed and not back else None
        ret, basis = None, None
        if season_out: days, basis = 175, '시즌 아웃 보고'
        elif back: ret, basis = datetime.date.fromisoformat(back['date']), f"{back['date']} 복귀(BBR 경기 기록)"
        else: ret, basis = timeline(note, upd)
        if not season_out:
            if ret is None and seen_to: ret, basis = seen_to + datetime.timedelta(days=1), f'{seen_to} 까지 결장 확인(BBR 경기 기록), 복귀 일정 미발표'
            if ret is None: ret, basis = FETCH, f'{FETCH} 부상 보고 기준 결장, 복귀 일정 미발표'
            if seen_to and ret <= seen_to: ret = seen_to + datetime.timedelta(days=1)
            days = max(1, (ret - GAME0).days)
        injuries[n] = {'part': part, 'label': label, 'days': days, 'seasonOut': season_out, 'note': note[:200], 'updated': str(upd),
                       'missed': len(missed), 'missedTo': missed[-1]['date'] if missed else None, 'basis': basis, 'openEnded': '미발표' in (basis or '')}
except FileNotFoundError: pass

# ---- 2027 draft picks (Tankathon, as of the fetch date): owner from the full order, protections from team pages
TKA = {'NO': 'NOP', 'NY': 'NYK', 'GS': 'GSW', 'SA': 'SAS', 'BKN': 'BKN', 'PHX': 'PHX', 'UTA': 'UTA', 'CHA': 'CHA'}
TKSLUG = {'ATL': 'hawks', 'BOS': 'celtics', 'BKN': 'nets', 'CHA': 'hornets', 'CHI': 'bulls', 'CLE': 'cavaliers', 'DAL': 'mavericks', 'DEN': 'nuggets', 'DET': 'pistons', 'GSW': 'warriors',
          'HOU': 'rockets', 'IND': 'pacers', 'LAC': 'clippers', 'LAL': 'lakers', 'MEM': 'grizzlies', 'MIA': 'heat', 'MIL': 'bucks', 'MIN': 'timberwolves', 'NOP': 'pelicans', 'NYK': 'knicks',
          'OKC': 'thunder', 'ORL': 'magic', 'PHI': 'sixers', 'PHX': 'suns', 'POR': 'blazers', 'SAC': 'kings', 'SAS': 'spurs', 'TOR': 'raptors', 'UTA': 'jazz', 'WAS': 'wizards'}
CITY = {}
for bt in base['teams']: CITY[bt['city']] = bt['abbr']
CITY.update({'LA Clippers': 'LAC', 'LA Lakers': 'LAL', 'Los Angeles': 'LAL', 'Golden State': 'GSW', 'Oklahoma City': 'OKC', 'New York': 'NYK', 'New Orleans': 'NOP', 'San Antonio': 'SAS', 'Brooklyn': 'BKN'})
def tkab(x): return TKA.get(x, x if len(x) <= 3 else CITY.get(x))
picks27 = {}
def tktext(name):
    p = os.path.join(src, name)
    if not os.path.exists(p): return ''
    t = open(p, encoding='utf-8', errors='replace').read()
    return re.sub(r'(\|\s*)+', '|', html.unescape(re.sub(r'<[^>]+>', '|', t)))
full = tktext('tk_full-draft.html')
if full:
    body = full[full.find('|1|'):]
    for m in re.finditer(r'\|(\d{1,2})\|([A-Za-z .]+?)\|([A-Za-z .]+?)(?:\|([A-Z]{2,3}))?(?=\|)', body):
        n = int(m.group(1))
        if n < 1 or n > 60 or n in [k[2] for k in picks27.values()]: continue
        owner = tkab(m.group(2)) or CITY.get(m.group(3)); orig = tkab(m.group(4)) if m.group(4) else owner
        if not owner or not orig: continue
        rnd = 1 if n <= 30 else 2
        picks27[(orig, rnd)] = [owner, None, n, '']
for ab, slug in TKSLUG.items():
    t = tktext(f'tk_{slug}.html'); i = t.find('|Outgoing|'); j = t.find('Upcoming Games')
    if i < 0: continue
    for m in re.finditer(r'\|(\d{1,2})\|([A-Z]{2,3})\|([A-Z]{2,3})\|(Prot\. 1-(\d+)|Unprotected|[^|]*)\|([^|]*)\|', t[i:j]):
        n, frm, to, prot, top, desc = int(m.group(1)), tkab(m.group(2)), tkab(m.group(3)), m.group(4), m.group(5), m.group(6)
        rnd = 1 if n <= 30 else 2; k = picks27.get((frm, rnd))
        if not k or frm != ab: continue
        if top and k[0] == frm and not k[1]: k[0] = to          # protected and projected to stay home: the rights still belong to the receiver
        if top and k[0] == to: k[1] = int(top)
        if not k[3] and desc.strip() != 'Details': k[3] = desc[:140]
print('2027 picks', len(picks27), 'traded', sum(1 for (o, r), k in picks27.items() if k[0] != o), 'protected', sum(1 for k in picks27.values() if k[1]))

# Partial guarantees reported by Hoops Rumors (2025-06 … 2026-10): amount, and when the rest becomes guaranteed.
# fullAt 'opening' = opening night, 'jan10' = league-wide guarantee date; step = a higher partial from opening night.
PARTIAL_SRC = {
    'Neemias Queta': {2027: {'amount': 1333972, 'fullAt': 'opening', 'source': 'Hoops Rumors 2026-06: 절반 보장, 개막일 전액 보장'}},
    'Jabari Walker': {2027: {'amount': 250000, 'fullAt': 'jan10', 'source': 'Hoops Rumors 2026-09: $250K 부분 보장'}},
    'Duncan Robinson': {2027: {'amount': 2000000, 'fullAt': 'jan10', 'source': 'Hoops Rumors 2025-07·2026-11: $2M 보장, 1월 10일까지'}},
    'Oso Ighodaro': {2027: {'amount': 250000, 'step': 500000, 'fullAt': 'jan10', 'source': 'Hoops Rumors 2026-06: $250K, 개막일 로스터 잔류 시 $500K'}},
    'Jaylen Wells': {2027: {'amount': 300000, 'fullAt': 'opening', 'source': 'Hoops Rumors 2026-10: $300K → 개막일 전액 보장'}},
    'Moussa Cisse': {2027: {'full': True, 'source': 'Hoops Rumors 2026-07: 10월 1일 잔류로 전액 보장'}},
    'Luke Kornet': {2028: {'amount': 2550000, 'fullAt': 'jan10', 'source': 'Hoops Rumors 2025-06: 3년차 $2.55M 부분 보장'}},
}

def gyears(note, kind):
    # "2026-27 is not guaranteed", "2025-26 and 2026-27 are partially guaranteed", "2027-28, 2028-29 and 2029-30 are not guaranteed"
    out = set()
    for m in re.finditer(r'((?:\d{4}-\d{2}(?:, | and |, and ))*\d{4}-\d{2}) (?:is|are) (?:a )?' + kind, note):
        for y in re.findall(r'\d{4}-\d{2}', m.group(1)): out.add(S0 + int(y[:4]) - 2026)
    return sorted(y for y in out if y >= S0)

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
        ng, pg = gyears(note, 'not guaranteed'), gyears(note, 'partially guaranteed')
        pg = [y for y in pg if y not in ng]
        # contract type: two-way / rookie scale (1st-rounder within four seasons of the draft) / minimum / veteran
        sal = deal['salaries']
        if tw: kind = 'twoway'
        elif d.get('round') == 1 and d.get('year') and d['year'] >= S0 - 4: kind = 'rookie'  # rookie scale runs four seasons (an extension follows in the salary list)
        elif sal and sal[0] <= MIN[min(yos, 10)] * CAPK * 1.02: kind = 'min'  # at the league minimum for his service years
        else: kind = 'vet'
        if not sal and not tw: sal = [0]; kind = 'min'  # on the roster without a listed salary (camp/Exhibit 10): league minimum
        # partial guarantee amount: guaranteed total minus the fully guaranteed seasons, spread over the partial ones;
        # when that does not add up (the source column is not always consistent) fall back to an estimated half
        pamt = {}
        src_pg = PARTIAL_SRC.get(unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode(), {})
        for y, v in src_pg.items():   # amounts and guarantee dates reported by Hoops Rumors
            if y in pg or v.get('full'): pamt[str(y)] = dict(v, estimated=False)
        pg = [y for y in pg if not (src_pg.get(y) or {}).get('full')]   # already fully guaranteed before the game starts
        if pg and sal and not src_pg:
            yrs = list(range(S0, S0 + len(sal))); optyrs = {o['season'] for o in deal['options']}
            full = sum(v for y, v in zip(yrs, sal) if y not in ng and y not in pg and y not in optyrs)
            left = (deal['gtd'] or 0) - full; psal = {y: sal[y - S0] for y in pg if 0 <= y - S0 < len(sal)}
            tot = sum(psal.values())
            for y, v in psal.items():
                share = round(left * v / tot) if tot and 0 < left < tot else None
                # consistent with the guaranteed-total column: use it; otherwise the amount is unknown (counted as fully guaranteed)
                pamt[str(y)] = {'amount': share, 'fullAt': 'jan10', 'source': 'BBR 보장 총액'} if share is not None else {'amount': None, 'unknown': True}
        trade = re.search(r'Traded from (\w{3}) to (\w{3}) ([A-Z][a-z]+ \d+, \d{4})', note)
        players.append({
            'name': name, 'bbr': pid, 'pos': text(c.get('pos')) or 'SF', 'age': age_at(born) if born else None, 'born': bd,
            'ht': ht_cm(text(c.get('height'))), 'wt': round(int(text(c.get('weight')) or 0) * 0.4536) or None,
            'country': COUNTRY.get(cc, cc.upper()), 'countryCode': cc, 'college': text(c.get('college')) or None, 'yos': yos,
            'draft': {k: d.get(k) for k in ('year', 'round', 'pick', 'tid')},
            'contract': {'salaries': sal if not tw else [], 'options': deal['options'], 'type': kind, 'notGuaranteed': ng, 'partialGuaranteed': pg, 'partialAmounts': pamt, 'guaranteedTotal': deal['gtd'], 'raw': note[:260]},
            'injury': injuries.get(name), 'number': text(c.get('number')) or None, 'acquired': {'from': TEAMMAP.get(trade.group(1), trade.group(1)), 'date': trade.group(3)} if trade else None,
        })
    t = {k: bt[k] for k in ('name', 'abbr', 'city', 'nick', 'market', 'division', 'conf', 'picks')}
    if picks27:  # replace the old 2027 entries with the current ones
        t['picks'] = [k for k in t['picks'] if k['year'] != 2027]
        for rnd in (1, 2):
            k = picks27.get((ab, rnd))
            if k: t['picks'].append({'year': 2027, 'round': rnd, 'original': ab, 'owner': k[0], 'protection': k[1], 'note': (f"Tankathon 2026-12-05: {k[3]}" if k[3] else ('Own' if k[0] == ab else f'{k[0]} 보유')) + (f" (Top-{k[1]} 보호)" if k[1] else ''), 'certain': True, 'source': 'tankathon'})
            else: t['picks'].append({'year': 2027, 'round': rnd, 'original': ab, 'owner': None, 'forfeited': True, 'protection': None, 'note': '2027 지명 순서에 없음(박탈)', 'certain': True})
    t['players'] = players
    t['payroll'] = sum(p['contract']['salaries'][0] for p in players if p['contract']['salaries'])
    teams.append(t)

# ---- conditional pick terms, structured from the pick notes (swap rights, "best/worst of" groups, rollover rules).
# Swap: the holder may exchange its own 1st for the best eligible granter pick; protection = granter's pick protected 1..N.
SWAPS = [
    (2028, 'SAS', ['BOS'], 1, 'BOS 1R 스왑 권리 (Top-1 보호)'), (2028, 'BKN', ['NYK'], None, 'NYK 1R 스왑 권리 (브리지스 트레이드)'),
    (2028, 'UTA', ['CLE'], None, 'CLE 1R 스왑 권리 (미첼 트레이드)'), (2028, 'POR', ['MIL'], None, 'MIL 1R 스왑 권리 (릴라드 트레이드)'),
    (2030, 'POR', ['MIL'], None, 'MIL 1R 스왑 권리 (릴라드 트레이드)'), (2029, 'PHI', ['LAC'], 3, 'LAC 1R 스왑 권리 (Top-3 보호, 하든 트레이드)'),
    (2029, 'MEM', ['ORL'], 2, 'ORL 1R 스왑 권리 (Top-2 보호, 베인 트레이드)'), (2028, 'BKN', ['PHX'], None, 'PHX 1R 스왑 권리 (듀랜트 트레이드)'),
    (2028, 'WAS', ['PHX'], None, 'PHX 1R 스왑 권리 (빌 트레이드, BKN 스왑 다음 순위)'), (2030, 'WAS', ['PHX'], None, 'PHX 1R 스왑 권리 (빌 트레이드)'),
    (2028, 'OKC', ['DAL'], None, 'DAL 1R 스왑 권리'), (2030, 'SAS', ['DAL', 'MIN'], 1, 'DAL·MIN 중 유리한 1R과 스왑 (Top-1 보호)'),
    (2031, 'SAS', ['SAC'], None, 'SAC 1R 스왑 권리 (드로잔 트레이드)'),
]
# Group: the picks are ranked by draft position and handed out in this order (best first); protect = original keeps it.
GROUPS = [
    (2027, 1, ['UTA', 'CLE', 'MIN'], None, {'UTA': 5}, 'MEM은 UTA(Top-5 보호)·CLE·MIN 중 최고, UTA는 다음, PHX는 최하'),
    (2027, 2, ['OKC', 'HOU', 'IND', 'MIA'], None, {}, 'OKC·HOU·IND·MIA 2R 4장 순위 정렬 (최고 순위는 PHI 권리였으나 WAS로 넘어감)'),
    (2027, 2, ['GSW', 'PHX'], None, {}, 'PHI가 GSW·PHX 2R 중 유리한 쪽, WAS가 나머지'),
    (2029, 1, ['CLE', 'MIN'], ['UTA', 'CHA'], {'CLE': 5, 'MIN': 5}, 'UTA는 CLE·MIN 중 유리한 픽, CHA는 불리한 픽 (각 Top-5 보호)'),
    (2029, 1, ['POR', 'MIL', 'BOS'], ['POR', 'WAS', 'POR'], {}, 'POR·MIL·BOS 3장 정렬: POR 최고+최저, WAS 중간'),
    (2029, 1, ['HOU', 'DAL', 'PHX'], ['HOU', 'HOU', 'BKN'], {}, 'HOU·DAL·PHX 3장 정렬: HOU 유리한 2장, BKN 최하'),
    (2030, 2, ['UTA', 'LAC'], ['CHA', 'UTA'], {}, 'UTA·LAC 2R: CHA가 유리한 쪽, UTA가 불리한 쪽'),
]
# Rollover rules for protected picks that differ from the default (next year unprotected).
CHAINS = [(2027, 1, 'DEN', [5, 5, 5], 'two-seconds', 'Top-5 보호, 미컨베이 시 다음 해도 Top-5 보호로 이월'),
          (2027, 1, 'LAL', [], 'one-second', 'Top-4 보호, 미컨베이 시 LAL 2라운드 픽으로 전환')]
deals = {'swaps': [], 'groups': [], 'chains': []}
for y, h, gs, prot, note in SWAPS: deals['swaps'].append({'year': y, 'holder': h, 'granters': gs, 'protection': prot, 'note': note})
for y, r, ps, order, prot, note in GROUPS:
    if order is None:  # 2027: the Tankathon order already shows who gets which slot
        order = [picks27[(o, r)][0] for o in sorted(ps, key=lambda o: picks27[(o, r)][2])]
    deals['groups'].append({'year': y, 'round': r, 'picks': ps, 'order': order, 'protect': prot, 'note': note})
for y, r, o, chain, fb, note in CHAINS: deals['chains'].append({'year': y, 'round': r, 'original': o, 'chain': chain, 'fallback': fb, 'note': note})
print('pick deals', {k: len(v) for k, v in deals.items()}, [g['order'] for g in deals['groups'] if g['year'] == 2027])

# ---- v0.45: real availability over the last three seasons from BBR game logs. Only games he missed while out of
# uniform ("Did Not Dress") or off the active list ("Inactive") count against him; "Did Not Play" (dressed, coach's
# decision), "Not With Team" and suspensions are left out of both sides. Seasons with 80+ games were not fetched: the
# one or two games he missed are counted as absences.
RC = json.loads(re.search(r'G\.REAL_CAREERS=(\{.*\});\}\)', open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'real-careers.js'), encoding='utf-8').read(), re.S).group(1))
RCBY = {p['id']: p for p in (RC['players'].values() if isinstance(RC['players'], dict) else RC['players'])}
GLGDIR = sys.argv[4] if len(sys.argv) > 4 else None
_glc, nglmatch = {}, [0, 0]
def _nk(x): return re.sub(r'[^a-z]', '', unicodedata.normalize('NFKD', x).encode('ascii', 'ignore').decode().lower())
def _nparts(x):
    w = [t for t in re.sub(r"[^a-z ]", "", unicodedata.normalize('NFKD', x.replace(' G-League Stats', '')).encode('ascii', 'ignore').decode().lower()).split() if t not in ('jr', 'sr', 'ii', 'iii', 'iv')]
    return (w[0] if w else ''), (w[-1] if w else '')
def _same(a, b):
    """Same person: same last name and one first name a prefix of the other (Nic/Nicolas, Svi/Sviatoslav, Jr. dropped)."""
    (fa, la), (fb, lb) = _nparts(a), _nparts(b)
    return la == lb and fa and fb and (fa.startswith(fb) or fb.startswith(fa))
_glidx = None
def glg(p):
    """G League games per season for this player. The page under his own id is used only if it is really him;
    BBR G League ids do not always follow NBA ids (Jabari Walker is walkeja02d), so otherwise the fetched pages are
    searched by exact name."""
    global _glidx
    if p['bbr'] in _glc: return _glc[p['bbr']]
    r = {}
    if GLGDIR:
        if _glidx is None:
            _glidx = {}
            for f in os.listdir(GLGDIR):
                nm, g = gamelog.gleague_games(os.path.join(GLGDIR, f))
                if nm and g: _glidx.setdefault(_nk(nm.replace(' G-League Stats', '')), []).append(g)
        nm, r = gamelog.gleague_games(os.path.join(GLGDIR, p['bbr'] + '.html'))
        if r and not (nm and _same(nm, p['name'])):
            alt = _glidx.get(_nk(p['name']), [])
            if len(alt) == 1: r = alt[0]; nglmatch[0] += 1; print('  G League page by name', p['name'], '(own id is', nm, ')')
            else: nglmatch[1] += 1; print('  G League page name mismatch', p['bbr'], nm, '!=', p['name']); r = {}
        elif r: nglmatch[0] += 1
    _glc[p['bbr']] = r; return r
nlog, nmiss = 0, 0
for t in teams:
    for p in t['players']:
        c = RCBY.get(p.get('bbr'))
        if not c: continue
        a = {'played': 0, 'out': 0, 'dnp': 0, 'other': 0, 'min': 0, 'seasons': 0, 'logs': 0}
        for y in (S0 - 3, S0 - 2, S0 - 1):
            rows = [r for r in c['rows'] if r[0] == y]
            if not rows: continue
            tot = next((r for r in rows if r[1] == 'TOT'), None)
            gp = tot[2] if tot else sum(r[2] for r in rows); mn = tot[4] if tot else sum(r[4] for r in rows)
            a['seasons'] += 1; a['min'] += mn
            log = gamelog.parse(os.path.join(GLDIR, f"{p['bbr']}_{y}.html")) if GLDIR and os.path.exists(os.path.join(GLDIR, f"{p['bbr']}_{y}.html")) else None
            if log:
                a['logs'] += 1; nlog += 1
                a['played'] += sum(1 for x in log if x['status'] == 'played')
                ina = sum(1 for x in log if x['status'] == 'Inactive')
                # v0.46: Inactive also covers G League assignments. Each G League game he played that season stands for one
                # Inactive NBA game that was an assignment, not an injury (count-based: BBR has no assignment dates).
                gl = min(ina, glg(p).get(y, 0))
                a['out'] += sum(1 for x in log if x['status'] == 'Did Not Dress') + ina - gl
                if gl: a['gleague'] = a.get('gleague', 0) + gl
                a['dnp'] += sum(1 for x in log if x['status'] == 'Did Not Play')
                a['other'] += sum(1 for x in log if x['status'] in ('Not With Team', 'Player Suspended'))
            elif gp >= 80: a['played'] += gp; a['out'] += 82 - gp
            else: nmiss += 1; a = None; break      # a season without its game log: no availability for this player
        if a and a['played']: p['avail'] = a
ok = [p['avail'] for t in teams for p in t['players'] if p.get('avail') and p['avail']['min'] / max(1, p['avail']['played']) >= 24]
AVAIL_CENTER = round(sum(a['out'] / (a['out'] + a['played']) for a in ok) / max(1, len(ok)), 4)
print('G League pages matched', nglmatch[0], 'rejected', nglmatch[1], 'assignment games removed', sum(p['avail'].get('gleague', 0) for t in teams for p in t['players'] if p.get('avail')))
print('availability: logs', nlog, 'players', sum(1 for t in teams for p in t['players'] if p.get('avail')), 'missing logs', nmiss, 'starter mean miss rate', AVAIL_CENTER)

data = {
    'source': {'rosterAsOf': '2026-12-05', 'startSeason': S0, 'site': 'Basketball-Reference (team rosters, team contract pages, draft pages, salary cap history)',
               'fetched': '2026-12-05', 'picksFrom': base['source'].get('rosterAsOf'),
               'caveat': '로스터·계약은 2026-12-05에 받은 Basketball-Reference 자료입니다. 2026-27 개막 뒤 바뀐 이동이 일부 섞여 있을 수 있습니다. 2027 지명권은 Tankathon(2026-12-05), 2028년 이후 지명권은 이전 자료(2026-02-28) 기준입니다.'},
    'cap2027': cap, 'availCenter': AVAIL_CENTER, 'pickDeals': deals, 'teams': teams, 'ratings': base['ratings'], 'draft2026': None,
}
js = '// AUTO-GENERATED by tools/build-seed.py from Basketball-Reference (2026-27 rosters, contracts, profiles)\n(function(G){G.SEED=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';})(globalThis.NBAGM=globalThis.NBAGM||{});\n'
open(out, 'w', encoding='utf-8').write(js)
n = sum(len(t['players']) for t in teams)
from collections import Counter
print('teams', len(teams), 'players', n, 'twoway', sum(p['contract']['type'] == 'twoway' for t in teams for p in t['players']),
      'types', Counter(p['contract']['type'] for t in teams for p in t['players']), 'no draft match', unmatched_draft, 'cap', cap, 'bytes', len(js))
print('opening-night injuries', sum(1 for t in teams for p in t['players'] if p.get('injury')), 'of', len(injuries), 'ng years', sum(len(p['contract']['notGuaranteed']) for t in teams for p in t['players']), 'partial', sum(1 for t in teams for p in t['players'] for v in p['contract']['partialAmounts'].values() if v.get('amount')), 'unknown', sum(1 for t in teams for p in t['players'] for v in p['contract']['partialAmounts'].values() if v.get('unknown')))
print('payroll range', min(t['payroll'] for t in teams), max(t['payroll'] for t in teams))
