# -*- coding: utf-8 -*-
"""상한 없는 능력치 재현(2026-12-19): game/tools/build-ratings.py(브랜치 claude/creation-request-c22zbu)의 특징식·백분위를
B-Ref 표(github.com/sumitrodatta/bball-reference-datasets Data/, 2026-12-01 갱신: Advanced·Player Shooting·Player Per Game, NBA_2025~2027)로 다시 내
포지션 상한에 걸렸던 능력치의 상한 없는 값을 source/ext/attrs_uncapped_2026-12-19.json에 남긴다. 상한 안 선수 재현 오차 MAE 0.2~0.8.
실행: python3 data/tools/uncap_ratings.py   (D 경로를 그 저장소 Data/로 바꿔서)"""
import csv, json, re, unicodedata, collections, math, sys
D='/tmp/ext/bbr/Data/'
def nk(s): s=unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower(); return re.sub(r'[^a-z]','',s)
def load(f):
    T=collections.defaultdict(dict)
    for r in csv.DictReader(open(D+f,encoding='utf-8')):
        if r['season'] not in ('2025','2026','2027') or r['lg']!='NBA': continue
        k=(r['player_id'],r['season']); multi=r['team'].endswith('TM') or r['team']=='TOT'
        if k in T and not multi: continue
        T[k]=r
    return T
ADV=load('Advanced.csv'); SH=load('Player Shooting.csv'); PG=load('Player Per Game.csv')
f=lambda x: float(x) if x not in ('','NA',None) else None
W={'2025':.6,'2026':1.0,'2027':1.5}
P=collections.defaultdict(list)
for (pid,y),a in ADV.items(): P[pid].append(y)
M={}
for pid,ys in P.items():
    parts=[]
    for y in ys:
        a=ADV[(pid,y)]; pg=PG.get((pid,y)); sh=SH.get((pid,y))
        g=f(pg['g']) if pg else None; mpg=f(pg['mp_per_game']) if pg else None
        if not g or not mpg: continue
        mp=g*mpg
        if mp<60: continue
        parts.append((a,pg,sh,mp*W[y],mp,g))
    if not parts: continue
    def avg(i,key):
        n=d=0
        for p in parts:
            t=p[i]
            if not t: continue
            v=f(t.get(key))
            if v is None: continue
            n+=v*p[3]; d+=p[3]
        return n/d if d else None
    m=dict(name=parts[-1][0]['player'],pos=parts[-1][0]['pos'],mp=sum(p[4] for p in parts))
    for k in ('usg_percent','ast_percent','tov_percent','stl_percent','blk_percent','orb_percent','drb_percent','dbpm','f_tr'): m[k]=avg(0,k)
    for k in ('fga_per_game','mp_per_game'): m[k]=avg(1,k)
    for k in ('percent_fga_from_x0_3_range','percent_fga_from_x3_10_range','fg_percent_from_x3_10_range','percent_dunks_of_fga'): m[k]=avg(2,k)
    M[nk(m['name'])]=m
F={}
for k,m in M.items():
    big='C' in m['pos'] or m['pos']=='PF'
    per36=lambda x:(x or 0)/max(1e-6,m['mp_per_game'] or 1e-6)*36
    o=dict(stl=m['stl_percent'] or 0,blk=m['blk_percent'] or 0,oreb=m['orb_percent'] or 0,dreb=m['drb_percent'] or 0,dbpm=(m['dbpm'] or 0)*m['mp']/(m['mp']+400),
           usg=m['usg_percent'] or 0,tov=m['tov_percent'] or 12,fta_rate=m['f_tr'] or 0)
    o['dunk']=(m['percent_dunks_of_fga'] or 0)*per36(m['fga_per_game'])
    o['post']=(m['percent_fga_from_x3_10_range'] or 0)*per36(m['fga_per_game'])*(1.0 if big else .6)*(.5+(m['fg_percent_from_x3_10_range'] or .4))
    o['handle']=(m['ast_percent'] or 0)*.5+o['usg']*.8-o['tov']*.6
    o['spdball']=o['usg']*.5+(m['percent_fga_from_x0_3_range'] or 0)*30*(0 if big else 1)+o['fta_rate']*20
    o['intd']=o['dbpm']*(1 if big else .4)+o['blk']+o['dreb']*.08
    o['perim']=o['dbpm']*(.35 if big else 1)+o['stl']*(.6 if big else .8)-(2.5 if 'C' in m['pos'] else 0)
    o['vert']=o['dunk']*3+o['blk']*.8+o['oreb']*.25
    o['str']=o['oreb']*.5+o['dreb']*.3+o['fta_rate']*10+(6 if big else 0)
    o['spd']=o['spdball']*.5+o['stl']*2-(8 if big else 0); o['acc']=o['spd']+o['fta_rate']*10; o['lat']=o['perim']-(5 if big else 0)
    F[k]=o
ref=[k for k in F if M[k]['mp']>=400]
def pm(feat):
    v=sorted(F[k][feat] for k in ref); n=len(v)
    import bisect
    return lambda x: bisect.bisect_left(v,x)/n
MAP={'sdunk':('vert',25,92),'hook':('post',25,88),'postc':('post',28,90),'handle':('handle',35,95),'spdball':('spdball',35,94),'perim':('perim',32,94),'lat':('lat',35,93),
     'intd':('intd',25,95),'blk':('blk',20,97),'spd':('spd',45,94),'acc':('acc',45,94),'str':('str',40,95),'oreb':('oreb',20,96),'dreb':('dreb',25,97)}
PM={a:pm(v[0]) for a,v in MAP.items()}
U={}
for k,o in F.items():
    t=M[k]['mp']/(M[k]['mp']+700); U[k]={a:round(lo+(hi-lo)*(.5+(PM[a](o[fe])-.5)*t)) for a,(fe,lo,hi) in MAP.items()}
json.dump(U,open('/tmp/work/uncapped.json','w'))
R=json.load(open('/home/user/repo/NBA_GM/data/source/real_ratings_bbr_2026-11-27.json'))['players']
CAPS={'PG': dict(intd=62, blk=72, postc=60, hook=58, sdunk=60, oreb=70, dreb=72, str=72), 'SG': dict(intd=66, blk=76, postc=64, hook=62, sdunk=66, oreb=74, dreb=76, str=76),'SF': dict(intd=76, postc=74, hook=72), 'C': dict(perim=78, lat=76, spd=80, acc=80, handle=88, spdball=80), 'PF': dict(perim=84, lat=82)}
diff=collections.defaultdict(list); miss=0
for k,v in R.items():
    u=U.get(k)
    if not u: miss+=1; continue
    cp=CAPS.get(v['pos'].split('-')[0],{})
    for a in MAP:
        if a in cp and v['attrs'][a]>=cp[a]: continue
        diff[a].append(u[a]-v['attrs'][a])
print('missing',miss,len(R))
for a,L in diff.items(): L.sort(); print(a,len(L),'mean %.2f'%(sum(L)/len(L)),'MAE %.2f'%(sum(abs(x) for x in L)/len(L)),'within2 %.0f%%'%(100*sum(abs(x)<=2 for x in L)/len(L)))
B=json.load(open('/home/user/repo/NBA_GM/data/source/bio_2026-12-19.json')); BI={}
for sec in ('roster','fa'):
    for n,v in B[sec].items(): BI[nk(n)]=v
rows=[]
for k,v in R.items():
    u=U.get(k); cp=CAPS.get(v['pos'].split('-')[0],{})
    if not u: continue
    for a,c in cp.items():
        if v['attrs'][a]>=c and u[a]>c: rows.append((a,v['pos'],v['name'],c,u[a],BI.get(k,{}).get('ht'),BI.get(k,{}).get('ws'),BI.get(k,{}).get('wt')))
print(len(rows))
for r in sorted(rows,key=lambda r:(r[0],-r[4]))[:400]:
    if r[0] in ('intd','handle','perim','lat','spd','dreb','blk','str'): print(r)
# 저장: 상한에 걸렸던 능력치의 상한 없는 값
OUTU={}
for k,v in R.items():
    u=U.get(k); cp=CAPS.get(v['pos'].split('-')[0],{})
    if not u: continue
    d={a:u[a] for a,c in cp.items() if v['attrs'][a]>=c and u[a]>c}
    if d: OUTU[v['name']]=d
json.dump({'meta':{'built':'2026-12-19','src':'sumitrodatta/bball-reference-datasets (B-Ref NBA_2025~2027, 2026-12-01) — game/tools/build-ratings.py 특징식·백분위 재현, 상한 없는 값','note':'원자료 능력치가 포지션 상한에 걸린 경우만'},'players':OUTU},open('/home/user/repo/NBA_GM/data/source/ext/attrs_uncapped_2026-12-19.json','w'),ensure_ascii=False,indent=0)
print('saved',len(OUTU))
