import sys; sys.path.insert(0, ".")
import random
from skill import *
TIERS=[(32,6),(24,4),(16,2),(0,0)]
def prize(s):
    for t,p in TIERS:
        if s>=t: return p
rng=random.Random(11)
profiles={'seul debutant':('debutant',None),'seul moyen':('moyen',None),'seul habile':('habile',None),
          'duo debutant+moyen':('duo-guetteur-debutant','duo-guetteur-moyen'),'duo moyen+moyen':('duo-guetteur-moyen','duo-guetteur-moyen'),
          'seul debutant aide50':('debutant-aide',None)}
SKILLS['debutant-aide']=dict(sth=1.0,sf=0.065,know=0.5,tf=0.65)
for name,(a,b) in profiles.items():
    res=[partie(rng,SKILLS[a],SKILLS[b] if b else None) for _ in range(4000)]
    pz=[prize(s) for s in res]; n=len(res)
    dist={p:sum(1 for x in pz if x==p)/n for p in (0,2,4,6)}
    ev=sum(pz)/n-2
    # trois échecs de suite sur 10 parties
    fail=sum(1 for x in pz if x==0)/n
    rec=sum(1 for s in res if s>=40)/n
    print(f"{name:22s} gain net moyen {ev:+.2f} EUR/partie, jour (3 parties) {3*ev:+.2f}; tiers {dist}; P(ratee) {fail:.2f}; P(>=40) {rec:.3f}")
# durée moyenne de roulement
ts=[Q.throw(th/10,0,f/100,0)['t'] for th in range(-20,21,4) for f in range(40,90,5)]
print('roulement moyen', sum(ts)/len(ts), min(ts), max(ts))
