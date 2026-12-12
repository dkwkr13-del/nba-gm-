"""세이브/로드 (5슬롯, JSON). 시즌 도중 저장 가능."""
import json, os, random, core
from core import Player
from league import League
from engine import Season

DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'saves')
SLOTS = 5
F = [s for s in Player.__slots__]

def pdump(p):
    d = {k: getattr(p, k) for k in F}
    d['flag'] = sorted(p.flag or []); d['hist'] = [list(h) for h in (p.hist or [])]
    return d
def pload(d):
    d = dict(d); d['flag'] = set(d.get('flag') or []); d['hist'] = [tuple(h) for h in d.get('hist') or []]
    return Player(**d)

def save(slot, L, S, meta=''):
    os.makedirs(DIR, exist_ok=True)
    st = L.rng.getstate()
    data = dict(meta=meta, year=L.year, user=L.user, mle_used=L.mle_used, wins={str(k): v for k, v in L.wins.items()},
        coach_new=sorted(L.coach_new), rng=[st[0], list(st[1]), st[2]], next_id=next(core._id), champs=L.champs, news=L.news[-300:],
        teams={str(t): [pdump(p) for p in R] for t, R in L.teams.items()}, fa=[pdump(p) for p in L.fa],
        pending=[pdump(p) for p in L.pending], drafted=[[pdump(p) for p in c] for c in L.drafted[-2:]],
        log=[dict(year=r['year'], labels=r['labels'], wins={str(k): v for k, v in r['wins'].items()}) for r in L.log[-6:]])
    if S:
        data['season'] = dict(schedule=S.schedule, day=S.day, inj={str(k): v for k, v in S.inj.items()}, news=S.news[-300:],
            rec={str(k): v for k, v in S.rec.items()}, streak={str(k): v for k, v in S.streak.items()}, mu=S.mu, sd=S.sd,
            deadline_done=S.deadline_done, checked20=S.checked20,
            allstar=({c: [p.id for p in v] for c, v in S.allstar.items()} if S.allstar else None),
            roles=[[r[0], r[1].id, *r[2:]] for r in S.roles])
    json.dump(data, open(os.path.join(DIR, 'slot%d.json' % slot), 'w'), ensure_ascii=False)

def info(slot):
    f = os.path.join(DIR, 'slot%d.json' % slot)
    if not os.path.exists(f): return None
    return json.load(open(f))['meta']

def load(slot):
    d = json.load(open(os.path.join(DIR, 'slot%d.json' % slot)))
    L = League.__new__(League)
    L.rng = random.Random(); L.rng.setstate((d['rng'][0], tuple(d['rng'][1]), d['rng'][2]))
    core._id = __import__('itertools').count(d['next_id'])
    L.year = d['year']; L.user = d['user']; L.mle_used = d['mle_used']; L.coach_new = set(d['coach_new'])
    L.wins = {int(k): v for k, v in d['wins'].items()}; L.champs = [tuple(c) for c in d['champs']]; L.news = d['news']
    L.teams = {int(t): [pload(x) for x in R] for t, R in d['teams'].items()}
    L.fa = [pload(x) for x in d['fa']]; L.pending = [pload(x) for x in d['pending']]
    L.drafted = [[pload(x) for x in c] for c in d['drafted']]; L.retired = []
    L.log = [dict(year=r['year'], labels=r['labels'], wins={int(k): v for k, v in r['wins'].items()}, roles=[]) for r in d['log']]
    S = None
    if 'season' in d:
        s = d['season']; byid = {p.id: p for R in L.teams.values() for p in R}
        S = Season.__new__(Season)
        S.L = L; S.rng = L.rng; S.schedule = [[tuple(g) for g in rd] for rd in s['schedule']]; S.day = s['day']
        S.inj = {int(k): v for k, v in s['inj'].items()}; S.news = s['news']; S.rec = {int(k): v for k, v in s['rec'].items()}
        S.streak = {int(k): v for k, v in s['streak'].items()}; S.mu = s['mu']; S.sd = s['sd']
        S.deadline_done = s['deadline_done']; S.checked20 = s['checked20']; S.done = False; S.box_last = []
        S.allstar = {c: [byid[i] for i in v if i in byid] for c, v in s['allstar'].items()} if s['allstar'] else None
        S.roles = [tuple([r[0], byid[r[1]], *r[2:]]) for r in s['roles'] if r[1] in byid]
    return L, S
