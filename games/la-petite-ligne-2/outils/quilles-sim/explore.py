import sys, math, importlib
sys.path.insert(0,'.')
import quilles as Q
from collections import Counter
def rebuild(**kw):
    Q.R.update(kw)
    d=Q.R['spacing']/math.sqrt(2)
    Q.PINS.clear()
    for i in (-1,0,1):
        for j in (-1,0,1):
            Q.PINS.append((Q.R['front_u']+(i+j+2)*d,(j-i)*d))
    Q.CENTER=4
def departs():
    hits=[]
    for e in range(-2,3):
      for f in [x/100 for x in range(25,91,1)]:
        for th in [x/10 for x in range(-50,51)]:
          if Q.throw(th,e,f,0.0)['fallen']=={Q.CENTER}: hits.append((e,f,th))
    return hits
if __name__=='__main__':
    for kw in [dict(ball_r=0.06,pin_r=0.04,spacing=0.32), dict(ball_r=0.06,pin_r=0.04,spacing=0.32,effet_k=0.08), dict(ball_r=0.06,pin_r=0.04,spacing=0.34,effet_k=0.08)]:
        rebuild(**kw); h=departs(); print(kw,len(h),Counter(x[0] for x in h), h[:8])
