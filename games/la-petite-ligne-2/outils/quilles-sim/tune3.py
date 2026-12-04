import sys; sys.path.insert(0,'.')
import quilles as Q
from explore import rebuild
from collections import Counter
base=dict(ball_r=0.06, pin_r=0.04, spacing=0.32, lane_len=5.4)
for v in [dict(), dict(cone_min=20,cone_gain=25), dict(cone_min=20,cone_gain=30,chain_keep=0.8), dict(cone_min=25,cone_gain=25,chain_keep=0.8)]:
    Q.R.update(dict(e_ref=1.5,chain_keep=0.75,cone_min=15,cone_gain=25))
    rebuild(**{**base,**v})
    print(v)
    for f in [0.3,0.45,0.6,0.75,0.88]:
        row=[]
        for th in [x*0.25 for x in range(-12,13)]:
            r=Q.throw(th,0,f,0.0); row.append('G' if r['gutter'] else str(len(r['fallen'])))
        print(' ',f,' '.join(row))
    c=Counter()
    for e in range(-2,3):
      for f in [x/20 for x in range(5,19)]:
        for th in [x/4 for x in range(-20,21)]:
          c[len(Q.throw(th,e,f,0.0)['fallen'])]+=1
    print('  ',sorted(c.items()))
