# 세부 능력치 → OVR 식(RT_W)과 능력치 → 기록 비율 곡선(RT_MAP) 맞추기. 출력을 web/ratings.js 상수로 옮긴다.
# 실행: python3 NBA_GM/data/tools/fit_ratings.py NBA_GM/web/realdata.js   (numpy 필요)
# 방법: 포지션군별, 출전 500분 이상 선수의 공개 추정 OVR(est)을 표준화한 능력치 30종으로 음수 없는 선형 회귀(능선 벌점 λ=4, 사영 경사법).
import json, numpy as np
s=open(__import__('sys').argv[1],encoding='utf-8').read(); D=json.loads(s[s.index('{'):s.rindex('}')+1])
AT=['three','mid','ft','close','layup','dunk','sdunk','hook','postc','pass','handle','spdball','offball','perim','lat','diq','intd','blk','stl','spd','acc','vert','str','sta','hus','biq','siq','clutch','oreb','dreb']
rows=[p for t in D['teams'].values() for p in t['players'] if p.get('src')=='stats' and 'at' in p and p.get('mp',0)>=500] + [p for p in D['fa'] if 'at' in p and p.get('mp',0)>=500]
grp=lambda pos: 'G' if pos in ('PG','SG') else 'W' if pos=='SF' else 'B'
out={}
for g in 'GWB':
    P=[p for p in rows if grp(p['pos'])==g]; x=np.array([p['at'] for p in P],float); y=np.array([p['est'] for p in P],float)
    xm=x.mean(0); xs=x.std(0)+1e-9; z=(x-xm)/xs; n=len(y)
    for a in ('sta',): z[:,AT.index(a)]=0   # 2026-12-19: 체력(출전 시간 대용)은 OVR 식에서 뺀다 → 숨은 기여가 흡수. 클러치는 2026-12-20부터 실제 근거(아이솔·풀업·자유투)라 식에 넣는다
    b=np.zeros(z.shape[1]); c=y.mean(); lam=4.0; L=np.linalg.eigvalsh(z.T@z/n).max()+lam/n
    for it in range(20000):
        r=z@b+c-y; gb=z.T@r/n+lam/n*b; b=np.maximum(0,b-gb/L); c-=r.mean()
    pred=z@b+c; r2=1-((y-pred)**2).sum()/((y-y.mean())**2).sum()
    w=b/xs; c0=c-(b*xm/xs).sum()
    out[g]=dict(w=[round(float(v),5) for v in w], c=round(float(c0),3), r2=round(float(r2),3), sd=round(float(np.std(y-pred)),2), n=n)
    print(g,n,'R2',round(r2,3),'sd',round(float(np.std(y-pred)),2),'nonzero',int((b>0).sum()),sorted([(a,round(float(v),2)) for a,v in zip(AT,b) if v>0],key=lambda t:-t[1]))
json.dump(out,open('ovrw.json','w'))

# ── 능력치 → 기록 비율 곡선 ──
import json, numpy as np
s=open(__import__('sys').argv[1],encoding='utf-8').read(); D=json.loads(s[s.index('{'):s.rindex('}')+1])
AT=['three','mid','ft','close','layup','dunk','sdunk','hook','postc','pass','handle','spdball','offball','perim','lat','diq','intd','blk','stl','spd','acc','vert','str','sta','hus','biq','siq','clutch','oreb','dreb']
TN=['three','rim','short','mid','usg','ast','tov','ftr','dunk','orb','drb','stl','blk','pf','astd3']
rows=[p for t in D['teams'].values() for p in t['players'] if 'at' in p and p.get('mp',0)>=500] + [p for p in D['fa'] if 'at' in p and p.get('mp',0)>=500]
pairs={'orb':'oreb','drb':'dreb','ast':'pass','stl':'stl','blk':'blk','three':'three'}
M={}
for tk,ak in pairs.items():
    a=np.array([p['at'][AT.index(ak)] for p in rows],float); r=np.array([p['tn'][TN.index(tk)] for p in rows],float)
    xs=list(range(20,100,5)); pts=[]
    for x in xs:
        m=np.abs(a-x)<=6
        if m.sum()>=5: pts.append([x, float(np.median(r[m]))])
    # monotone (isotonic by running max), positive
    out=[]; cur=-1
    for x,v in pts: cur=max(cur,v); out.append([x, round(cur,3)])
    corr=np.corrcoef(a,r)[0,1]
    M[tk]=out; print(tk,ak,'corr',round(corr,2),out)
json.dump(M,open('maps.json','w'))

# ── 능력치 → 기록 비율 추가 연결(2026-12-20, web/ratings.js RT_TNB): log(비율) ~ 능력치 몇 개 + 사용률, 부분 기울기(능력치 1당) ──
usg=np.array([p['tn'][TN.index('usg')] for p in rows],float)
def tnfit(tk, ks):
    y=np.log(np.maximum(np.array([p['tn'][TN.index(tk)] for p in rows],float),1e-3)); x=np.array([[p['at'][AT.index(k)] for k in ks] for p in rows],float)
    Z=np.hstack([x,usg[:,None],np.ones((len(rows),1))]); b,*_=np.linalg.lstsq(Z,y,rcond=None); pred=Z@b; r2=1-((y-pred)**2).sum()/((y-y.mean())**2).sum()
    print('TNB',tk,'R2 %.2f'%r2,{k:round(float(v),4) for k,v in zip(ks,b)})
for tk,ks in (('tov',['handle','pass','biq','offball']),('ftr',['str','acc','layup','three']),('rim',['layup','dunk','acc','three','mid']),('dunk',['dunk','vert','layup']),('pf',['diq','hus','biq']),('mid',['mid','handle','three']),('short',['close','hook','postc','three'])):
    tnfit(tk,ks)
# RT_TNB에는 성장 때 그 선수의 실력 변화로 볼 수 있는 능력치만 옮긴다(턴오버 ← 볼 핸들링·농구 IQ: 패스 능력치의 + 기울기는 패스를 많이 하는 역할 효과라 뺌, 림 비중 ← 레이업·덩크 등)
