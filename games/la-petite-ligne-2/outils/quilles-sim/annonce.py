import sys, random, pickle; sys.path.insert(0,'.')
import quilles as Q
PLI_STEP=0.04; PLI_W={-3:1,-2:2,-1:2,0:2,1:2,2:2,3:1}
OUTER=[1,2,3,5,6,7]; BONUS=3; DEPART=10; GT=3
TH=[x/10 for x in range(-50,51)]
cache={}
def res(th,f,slope):
    k=(round(th,1),round(f,2),slope)
    if k not in cache:
        cache[k]=(frozenset(),None) if f>0.9 else (lambda r:(frozenset(r['fallen']),r['first']))(Q.throw(th,0,f,slope))
    return cache[k]
def pts(fallen,first,ann):
    s=len(fallen)+(GT if len(fallen)==9 else 0)+(DEPART if first==4 else 0)
    if ann is not None and first==ann: s+=BONUS
    return s
plan={}
def best(slope_est, sth, sf, tf, use_ann):
    key=(slope_est,sth,sf,use_ann)
    if key in plan: return plan[key]
    rng=random.Random(1)
    noise=[(rng.gauss(0,sth),min(1,max(0.2,rng.gauss(tf,sf)))) for _ in range(40)]
    opts=[None]+(OUTER if use_ann else [])
    bestv=None
    for ann in opts:
        for th in TH[::2]:
            v=sum(pts(*res(max(-5,min(5,th+a)),round(f,2),slope_est),ann) for a,f in noise)
            if bestv is None or v>bestv[0]: bestv=(v,th,ann)
    plan[key]=bestv[1:]; return plan[key]
SK={'debutant':dict(sth=1.6,sf=0.13,know=0.0,tf=0.65,ann=False),
    'moyen':dict(sth=0.9,sf=0.08,know=0.7,tf=0.7,ann=True),
    'habile':dict(sth=0.5,sf=0.05,know=1.0,tf=0.72,ann=True),
    'gd':dict(sth=0.5,sf=0.13,know=1.0,tf=0.65,ann=True),
    'gm':dict(sth=0.35,sf=0.08,know=1.0,tf=0.7,ann=True),
    'debutant-aide':dict(sth=1.0,sf=0.065,know=0.5,tf=0.65,ann=False)}
def partie(rng,a,b=None):
    k=rng.choices(list(PLI_W),weights=list(PLI_W.values()))[0]; slope=round(k*PLI_STEP,2); tot=0
    for i in range(6):
        sk=SK[a] if (b is None or i%2==0) else SK[b]
        est=round(round(slope*sk['know']/PLI_STEP)*PLI_STEP,2)
        th,ann=best(est,sk['sth'],sk['sf'],sk['tf'],sk['ann'])
        th=max(-5,min(5,round(th+rng.gauss(0,sk['sth']),1)))
        f=round(min(1,max(0.2,rng.gauss(sk['tf'],sk['sf']))),2)
        tot+=pts(*res(th,f,slope),ann)
    return tot
if __name__=='__main__':
    rng=random.Random(9); OUT={}
    for name,(a,b) in {'seul debutant':('debutant',None),'seul debutant aide50':('debutant-aide',None),'seul moyen':('moyen',None),'seul habile':('habile',None),'duo debutant+moyen':('gd','gm'),'duo moyen+moyen':('gm','gm')}.items():
        r=sorted(partie(rng,a,b) for _ in range(3000)); n=len(r); OUT[name]=r
        print(f"{name:22s} moy {sum(r)/n:5.1f} p10 {r[n//10]} p25 {r[n//4]} p50 {r[n//2]} p75 {r[3*n//4]} p90 {r[9*n//10]} max {r[-1]}")
    pickle.dump(OUT,open('dist2.pkl','wb'))
