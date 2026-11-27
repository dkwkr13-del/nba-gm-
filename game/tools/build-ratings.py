"""Build real-stat ratings from Basketball-Reference tables: last three seasons (2024-25, 2025-26, 2026-27 to date), recency-weighted.
Profile (shape of the 30 attributes) comes from league percentiles of 1st-tier (box score) and 2nd-tier (advanced,
shot-location) stats, shrunk toward league average when the sample is small. The overall level is set later in JS
(players.js ovr search) from an impact target built from BPM/minutes, so the profile is preserved.
Usage: python3 -I tools/build-ratings.py <stats.json> <out.js>"""
import sys, json, math

stats = json.load(open(sys.argv[1]))
OUT = sys.argv[2]

def tot(r, key, games):
    v = r.get(key)
    return (v or 0) * (games or 0)

def season_rows(y):
    out = {}
    for k, r in stats[y].items():
        pg, adv, sh, pp = r.get('per_game', {}), r.get('advanced', {}), r.get('shooting', {}), r.get('per_poss', {})
        g = pg.get('games') or 0
        mp = (pg.get('mp_per_g') or 0) * g
        if mp < 60: continue
        out[k] = dict(pg=pg, adv=adv, sh=sh, pp=pp, g=g, mp=mp, name=pg.get('name'), pos=pg.get('pos') or '', age=pg.get('age'))
    return out

SEASONS = (('2025', 0.6), ('2026', 1.0), ('2027', 1.5))  # recency weights (x minutes)
S = {y: season_rows(y) for y, _ in SEASONS}

def merged(k):
    """Minute-weighted blend of the last three seasons; newer seasons weigh more (0.6 / 1.0 / 1.5)."""
    parts = []
    for y, w in SEASONS:
        r = S[y].get(k)
        if r: parts.append((r, r['mp'] * w))
    if not parts: return None
    W = sum(w for _, w in parts)
    def avg(tab, key, wkey=None):
        num = den = 0.0
        for r, w in parts:
            v = r[tab].get(key)
            if v is None or v == '': continue
            ww = w * (r[tab].get(wkey) or 0) if wkey else w
            num += float(v) * ww; den += ww
        return num / den if den else None
    def total(tab, key):  # season totals summed
        return sum((r[tab].get(key) or 0) * r['g'] for r, _ in parts)
    m = dict(mp=sum(r['mp'] for r, _ in parts), g=sum(r['g'] for r, _ in parts), name=parts[-1][0]['name'], pos=parts[-1][0]['pos'], age=parts[-1][0]['age'],
             seasons=[y for y, _ in SEASONS if S[y].get(k)])
    m['pf_per_poss'] = avg('pp', 'pf_per_poss')
    # recent role: games-weighted minutes and start rate, newest season heaviest
    rw = [(r, r['g'] * wt) for (r, _), wt in zip(parts, [dict(SEASONS)[y] for y in m['seasons']])]
    den = sum(w for _, w in rw) or 1
    m['role_mpg'] = sum((r['pg'].get('mp_per_g') or 0) * w for r, w in rw) / den
    m['role_start'] = sum(((r['pg'].get('games_started') or 0) / max(1, r['g'])) * w for r, w in rw) / den
    for key in ('pts_per_g', 'mp_per_g', 'trb_per_g', 'ast_per_g', 'stl_per_g', 'blk_per_g', 'tov_per_g', 'fga_per_g', 'fg3a_per_g', 'fta_per_g'): m[key] = avg('pg', key)
    for key in ('per', 'ts_pct', 'usg_pct', 'ast_pct', 'tov_pct', 'stl_pct', 'blk_pct', 'orb_pct', 'drb_pct', 'bpm', 'obpm', 'dbpm', 'ws_per_48', 'fg3a_per_fga_pct', 'fta_per_fga_pct'): m[key] = avg('adv', key)
    for key in ('pct_fga_00_03', 'pct_fga_03_10', 'pct_fga_10_16', 'pct_fga_16_xx', 'pct_fga_dunk', 'pct_ast_fg2', 'pct_ast_fg3', 'avg_dist'): m[key] = avg('sh', key)
    for key in ('fg_pct_00_03', 'fg_pct_03_10', 'fg_pct_10_16', 'fg_pct_16_xx'): m[key] = avg('sh', key)
    m['fg3'] = total('pg', 'fg3_per_g'); m['fg3a'] = total('pg', 'fg3a_per_g'); m['ft'] = total('pg', 'ft_per_g'); m['fta'] = total('pg', 'fta_per_g'); m['fga'] = total('pg', 'fga_per_g')
    return m

keys = set().union(*[set(S[y]) for y, _ in SEASONS])
M = {k: merged(k) for k in keys}
M = {k: v for k, v in M.items() if v}

def shrink(made, att, prior, n):
    return (made + prior * n) / (att + n) if att is not None else prior

# Derived raw features
F = {}
for k, m in M.items():
    fga = m['fga'] or 0
    per36 = lambda x: (x or 0) / max(1e-6, m['mp_per_g'] or 1e-6) * 36
    rim_att = fga * (m['pct_fga_00_03'] or 0)
    close_att = fga * (m['pct_fga_03_10'] or 0)
    mid_att = fga * ((m['pct_fga_10_16'] or 0) + (m['pct_fga_16_xx'] or 0))
    mid_pct = None
    if mid_att > 0:
        a1 = fga * (m['pct_fga_10_16'] or 0); a2 = fga * (m['pct_fga_16_xx'] or 0)
        mid_pct = ((m['fg_pct_10_16'] or 0) * a1 + (m['fg_pct_16_xx'] or 0) * a2) / mid_att
    big = 'C' in m['pos'] or m['pos'] == 'PF'
    F[k] = dict(
        three=shrink(m['fg3'], m['fg3a'], 0.335, 60) + 0.065 * math.log1p(per36(m['fg3a_per_g'])),
        mid=shrink((mid_pct or 0.40) * mid_att, mid_att, 0.40, 40),
        ft=shrink(m['ft'], m['fta'], 0.74, 40),
        close=shrink((m['fg_pct_03_10'] or 0.42) * close_att, close_att, 0.42, 30),
        layup=shrink((m['fg_pct_00_03'] or 0.64) * rim_att, rim_att, 0.64, 40) + 0.05 * math.log1p(rim_att / max(1, m['g'])),
        dunk=(m['pct_fga_dunk'] or 0) * per36(m['fga_per_g']),
        rimvol=(m['pct_fga_00_03'] or 0) * per36(m['fga_per_g']),
        post=(m['pct_fga_03_10'] or 0) * per36(m['fga_per_g']) * (1.0 if big else 0.6) * (0.5 + (m['fg_pct_03_10'] or 0.4)),
        pass_=(m['ast_pct'] or 0),
        handle=(m['ast_pct'] or 0) * 0.5 + (m['usg_pct'] or 0) * 0.8 - (m['tov_pct'] or 12) * 0.6,
        spdball=(m['usg_pct'] or 0) * 0.5 + (m['pct_fga_00_03'] or 0) * 30 * (0 if big else 1) + (m['fta_per_fga_pct'] or 0) * 20,
        offball=(m['pct_ast_fg2'] or 0) * 0.5 + (m['pct_ast_fg3'] or 0) * 0.5 + (m['ts_pct'] or 0.55) * 1.5,
        stl=(m['stl_pct'] or 0), blk=(m['blk_pct'] or 0), oreb=(m['orb_pct'] or 0), dreb=(m['drb_pct'] or 0),
        dbpm=(m['dbpm'] or 0) * m['mp'] / (m['mp'] + 400),
        usg=(m['usg_pct'] or 0), ts=(m['ts_pct'] or 0.55), ws48=(m['ws_per_48'] or 0), mpg=(m['mp_per_g'] or 0), g=m['g'],
        tov=(m['tov_pct'] or 12), fta_rate=(m['fta_per_fga_pct'] or 0), big=big,
    )
    f = F[k]
    f['siq'] = (f['ts'] - 0.56) * 100 + (f['usg'] - 20) * 0.3
    f['biq'] = f['ws48'] * 100 + (m['bpm'] or 0) * 0.8 - (f['tov'] - 12) * 0.3
    f['perim'] = f['dbpm'] * (0.35 if big else 1) + f['stl'] * (0.6 if big else 0.8) - (2.5 if 'C' in m['pos'] else 0)
    f['intd'] = f['dbpm'] * (1 if big else 0.4) + f['blk'] * 1.0 + f['dreb'] * 0.08
    f['vert'] = f['dunk'] * 3 + f['blk'] * 0.8 + f['oreb'] * 0.25
    f['str'] = f['oreb'] * 0.5 + f['dreb'] * 0.3 + f['fta_rate'] * 10 + (6 if big else 0)
    f['sta'] = f['mpg'] + min(f['g'], 82) * 0.05
    f['hus'] = f['oreb'] * 0.6 + f['stl'] * 2.5
    f['spd'] = f['spdball'] * 0.5 + f['stl'] * 2 - (8 if big else 0)
    f['acc'] = f['spd'] + f['fta_rate'] * 10
    f['lat'] = f['perim'] - (5 if big else 0)
    f['diq'] = f['dbpm'] * 1.2 + (f['stl'] + f['blk']) * 0.5

# Percentile maps computed over players with a reasonable sample (>= 400 min)
ref = [k for k in F if M[k]['mp'] >= 400]
def pct_map(feat):
    vals = sorted(F[k][feat] for k in ref)
    n = len(vals)
    def p(x):
        lo, hi = 0, n
        while lo < hi:
            mid = (lo + hi) // 2
            if vals[mid] < x: lo = mid + 1
            else: hi = mid
        return lo / n
    return p
MAP = {  # attribute: (feature, low, high) → rating = low + (high-low)*percentile
    'three': ('three', 30, 95), 'mid': ('mid', 35, 92), 'ft': ('ft', 40, 96), 'close': ('close', 35, 90), 'layup': ('layup', 38, 95),
    'dunk': ('dunk', 25, 95), 'sdunk': ('vert', 25, 92), 'hook': ('post', 25, 88), 'postc': ('post', 28, 90),
    'pass': ('pass_', 35, 97), 'handle': ('handle', 35, 95), 'spdball': ('spdball', 35, 94), 'offball': ('offball', 40, 92),
    'perim': ('perim', 32, 94), 'lat': ('lat', 35, 93), 'diq': ('diq', 35, 95), 'intd': ('intd', 25, 95), 'blk': ('blk', 20, 97), 'stl': ('stl', 30, 95),
    'spd': ('spd', 45, 94), 'acc': ('acc', 45, 94), 'vert': ('vert', 40, 95), 'str': ('str', 40, 95), 'sta': ('sta', 50, 96), 'hus': ('hus', 40, 94),
    'biq': ('biq', 40, 97), 'siq': ('siq', 35, 95), 'clutch': ('biq', 50, 88), 'oreb': ('oreb', 20, 96), 'dreb': ('dreb', 25, 97),
}
PM = {f: pct_map(f) for f in set(v[0] for v in MAP.values())}

out = {}
for k, f in F.items():
    m = M[k]
    # shrink percentile toward 0.5 for small samples (1500 min ~ full trust)
    trust = m['mp'] / (m['mp'] + 700)
    attrs = {}
    for a, (feat, lo, hi) in MAP.items():
        p = 0.5 + (PM[feat](f[feat]) - 0.5) * trust
        attrs[a] = round(lo + (hi - lo) * p)
    # size/role caps: box-score proxies cannot turn a guard into an interior anchor (no height data in the tables)
    pos = m['pos'].split('-')[0]
    caps = {'PG': dict(intd=62, blk=72, postc=60, hook=58, sdunk=60, oreb=70, dreb=72, str=72), 'SG': dict(intd=66, blk=76, postc=64, hook=62, sdunk=66, oreb=74, dreb=76, str=76),
            'SF': dict(intd=76, postc=74, hook=72), 'C': dict(perim=78, lat=76, spd=80, acc=80, handle=88, spdball=80), 'PF': dict(perim=84, lat=82)}.get(pos, {})
    for a, c in caps.items(): attrs[a] = min(attrs[a], c)
    bpm = (M[k]['bpm'] or 0) * m['mp'] / (m['mp'] + 600)
    # impact → overall level target (calibrated to the game's OVR scale: MVP ~97, starter ~78, end of bench ~62)
    target = 76.5 + 2.15 * bpm + 0.22 * ((f['mpg'] or 0) - 22) + (f['usg'] - 20) * 0.12
    # play tendencies straight from the record (shot diet, usage, creation, fouling), shrunk toward league norms for small samples
    tw = m['mp'] / (m['mp'] + 500)
    def sh_(v, prior): return round(prior + ((v if v is not None else prior) - prior) * tw, 3)
    tend = dict(three=sh_(m['fg3a_per_fga_pct'], 0.39), rim=sh_(m['pct_fga_00_03'], 0.30), short=sh_(m['pct_fga_03_10'], 0.14), mid=sh_((m['pct_fga_10_16'] or 0) + (m['pct_fga_16_xx'] or 0), 0.17),
                usg=sh_(m['usg_pct'], 19.0), ast=sh_(m['ast_pct'], 14.0), tov=sh_(m['tov_pct'], 12.0), ftr=sh_(m['fta_per_fga_pct'], 0.25), dunk=sh_(m['pct_fga_dunk'], 0.06),
                orb=sh_(m['orb_pct'], 5.0), drb=sh_(m['drb_pct'], 15.0), stl=sh_(m['stl_pct'], 1.4), blk=sh_(m['blk_pct'], 1.6), pf=sh_(m['pf_per_poss'], 4.0), astd3=sh_(m['pct_ast_fg3'], 0.85))
    out[k] = dict(name=m['name'], pos=m['pos'], age=m['age'], attrs=attrs, tend=tend, role=dict(mpg=round(m['role_mpg'], 1), start=round(m['role_start'], 2)), target=round(max(48, min(98, target)), 1), mp=round(m['mp']), g=m['g'], seasons=m['seasons'],
                  basis=dict(pts=round(m['pts_per_g'] or 0, 1), trb=round(m['trb_per_g'] or 0, 1), ast=round(m['ast_per_g'] or 0, 1), ts=round(f['ts'], 3), usg=round(f['usg'], 1),
                             bpm=round(M[k]['bpm'] or 0, 1), per=round(M[k]['per'] or 0, 1), ws48=round(f['ws48'], 3), fg3=round(f['three'] - 0.02 * math.log1p(0), 3), stl_pct=f['stl'], blk_pct=f['blk']))
open(OUT, 'w').write('// AUTO-GENERATED by tools/build-ratings.py from Basketball-Reference (2024-25, 2025-26, 2026-27 to date, recency-weighted)\n(function(G){G.REAL=' + json.dumps({'source': 'Basketball-Reference NBA_2025, NBA_2026, NBA_2027 per_game/advanced/shooting/per_poss (weights 0.6/1.0/1.5 x minutes)', 'fetched': '2026-11-27', 'players': out}, separators=(',', ':')) + ';})(globalThis.NBAGM=globalThis.NBAGM||{});\n')
print('players', len(out))
for k in ('nikolajokic', 'jalenbrunson', 'shaigilgeousalexander', 'rudygobert', 'stephencurry', 'cooperflagg', 'darrynpeterson', 'cameronboozer', 'paytonpritchard', 'victorwembanyama', 'lukadoncic', 'derrickwhite'):
    o = out.get(k)
    if o: print(o['name'], o['target'], o['mp'], {a: o['attrs'][a] for a in ('three', 'layup', 'pass', 'handle', 'perim', 'intd', 'blk', 'dreb', 'biq')}, o['basis']['bpm'])
