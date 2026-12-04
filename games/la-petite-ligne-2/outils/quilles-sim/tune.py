import sys; sys.path.insert(0,'.')
import quilles as Q
from explore import rebuild
base=dict(ball_r=0.06, pin_r=0.04, spacing=0.32, lane_len=5.4)
variants=[dict(), dict(head_reach=0.09), dict(head_reach=0.09,chain_keep=0.85), dict(head_reach=0.12,chain_keep=0.85), dict(head_reach=0.09,chain_keep=0.85,pin_h=0.38)]
for v in variants:
    rebuild(**{**base,**v}); Q.R.update(v)
    print(v)
    for f in [0.4,0.7]:
        row=[]
        for th in [x*0.25 for x in range(-12,13)]:
            r=Q.throw(th,0,f,0.0); row.append('G' if r['gutter'] else str(len(r['fallen'])))
        print(' ',f,' '.join(row))
    # reset
    Q.R.update(dict(head_reach=0.06,chain_keep=0.75,pin_h=0.35))
