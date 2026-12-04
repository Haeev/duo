import sys; sys.path.insert(0,'.')
import random
from skill import *
SKILLS['debutant-aide']=dict(sth=1.0,sf=0.065,know=0.5,tf=0.65)
rng=random.Random(3)
P={'seul debutant':('debutant',None),'seul debutant aide50':('debutant-aide',None),'seul moyen':('moyen',None),'seul habile':('habile',None),
   'duo debutant+moyen':('duo-guetteur-debutant','duo-guetteur-moyen'),'duo moyen+moyen':('duo-guetteur-moyen','duo-guetteur-moyen')}
OUT={}
for name,(a,b) in P.items():
    r=sorted(partie(rng,SKILLS[a],SKILLS[b] if b else None) for _ in range(5000)); n=len(r)
    OUT[name]=r
    print(f"{name:22s} moy {sum(r)/n:5.1f} p10 {r[n//10]} p25 {r[n//4]} p50 {r[n//2]} p75 {r[3*n//4]} p90 {r[9*n//10]} max {r[-1]}")
import pickle; pickle.dump(OUT,open('dist.pkl','wb'))
