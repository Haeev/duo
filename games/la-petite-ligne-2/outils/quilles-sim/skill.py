import sys, math, random
sys.path.insert(0,'.')
import quilles as Q
from explore import rebuild
from collections import Counter
pass
Q.R['f_jump']=0.9
PLI_STEP=0.04
PLI_W={-3:1,-2:2,-1:2,0:2,1:2,2:2,3:1}
TH=[x/10 for x in range(-50,51)]
cache={}
def pins(th,e,f,slope):
    key=(round(th,1),e,round(f,2),slope)
    if key not in cache:
        if f>Q.R['f_jump']: cache[key]=(set(),True)
        else:
            r=Q.throw(th,e,f,slope); cache[key]=(r['fallen'],r['gutter'])
    return cache[key]
best_aim={}
def ideal(slope,e):
    k=(slope,e)
    if k not in best_aim:
        # visée qui maximise les quilles à f=0.7, à 0,1 degré près, lissée sur +-0.3 degré
        def val(th): return sum(len(pins(th+dd,e,f,slope)[0]) for dd in (-0.2,0,0.2) for f in (0.62,0.7,0.78))
        best_aim[k]=max(TH,key=val)
    return best_aim[k]
SKILLS={
 'debutant':dict(sth=1.6,sf=0.13,know=0.0,tf=0.65),
 'moyen':dict(sth=0.9,sf=0.08,know=0.7,tf=0.7),
 'habile':dict(sth=0.5,sf=0.05,know=1.0,tf=0.72),
 'duo-guetteur-moyen':dict(sth=0.35,sf=0.08,know=1.0,tf=0.7),
 'duo-guetteur-debutant':dict(sth=0.5,sf=0.13,know=1.0,tf=0.65),
}
def boule(rng,sk,slope,announced=None):
    est=slope*sk['know']
    th=ideal(round(est/PLI_STEP)*PLI_STEP if sk['know']<1 else est,0)+rng.gauss(0,sk['sth'])
    th=max(-5,min(5,round(th,1)))
    f=round(min(1,max(0.2,rng.gauss(sk['tf'],sk['sf']))),2)
    fallen,g=pins(th,0,f,slope)
    return Q.score(dict(fallen=fallen),announced)
def partie(rng,skA,skB=None,n=6,announce=True):
    k=rng.choices(list(PLI_W),weights=list(PLI_W.values()))[0]
    slope=k*PLI_STEP; tot=0
    for i in range(n):
        sk=skA if (skB is None or i%2==0) else skB
        ann=rng.choice([0,1,3]) if announce else None  # quille annoncée: une quille du premier rang
        tot+=boule(rng,sk,slope,ann)
    return tot
if __name__=='__main__':
    rng=random.Random(7)
    for name,(a,b) in {'seul debutant':('debutant',None),'seul moyen':('moyen',None),'seul habile':('habile',None),
                       'duo debutant+moyen':('duo-guetteur-debutant','duo-guetteur-moyen'),'duo moyen+moyen':('duo-guetteur-moyen','duo-guetteur-moyen')}.items():
        res=[partie(rng,SKILLS[a],SKILLS[b] if b else None) for _ in range(4000)]
        res.sort(); n=len(res)
        print(f"{name:22s} moy {sum(res)/n:5.1f}  p10 {res[n//10]} p50 {res[n//2]} p90 {res[9*n//10]} max {res[-1]}")
