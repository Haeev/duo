"""Modèle déterministe des quilles de la Halte (essai de réglage, game designer)."""
import math, random, itertools
R = dict(
    dt=0.01, lane_len=5.4, half_w=0.50, ball_r=0.07, pin_r=0.045, pin_h=0.35,
    spacing=0.32, front_u=4.50,
    s_min=1.6, s_span=2.8, mu=0.55,
    effet_k=0.05, effet_ref=2.0, effet_floor=0.6,
    hit_keep=0.35, hit_speed_keep=0.9, s_stop=0.25,
    e_fall=0.45, chain_keep=0.8, head_reach=0.06, e_ref=1.5, cone_min=20, cone_gain=30, reach_min=0.6, reach_max=1.6,
)
d = R['spacing'] / math.sqrt(2)
PINS = []
for i in (-1, 0, 1):
    for j in (-1, 0, 1):
        PINS.append((R['front_u'] + (i + j + 2) * d, (j - i) * d))
# index 0 front ... center = index of (0,0)
CENTER = PINS.index((R['front_u'] + 2 * d, 0.0))

def unit(x, y):
    n = math.hypot(x, y)
    return (x / n, y / n) if n > 1e-9 else (0.0, 0.0)

def throw(theta_deg, effet, force, slope):
    s0 = R['s_min'] + R['s_span'] * force
    th = math.radians(theta_deg)
    u, v = 0.0, 0.0
    vu, vv = s0 * math.cos(th), s0 * math.sin(th)
    fallen = {}
    hit = set()
    first = None
    t = 0.0
    while True:
        s = math.hypot(vu, vv)
        if s < R['s_stop'] or u > R['lane_len']:
            break
        a_lat = slope + R['effet_k'] * effet * R['effet_ref'] / max(s, R['effet_floor'])
        au = -R['mu'] * vu / s
        av = -R['mu'] * vv / s + a_lat
        vu += au * R['dt']; vv += av * R['dt']
        u += vu * R['dt']; v += vv * R['dt']
        t += R['dt']
        if abs(v) > R['half_w']:
            return dict(fallen=set(), gutter=True, t=t, first=first)
        for k, (pu, pv) in enumerate(PINS):
            if k in hit: continue
            if math.hypot(pu - u, pv - v) < R['ball_r'] + R['pin_r']:
                hit.add(k)
                if first is None: first = k
                n = unit(pu - u, pv - v)
                s = math.hypot(vu, vv)
                vh = (vu / s, vv / s)
                cos = n[0] * vh[0] + n[1] * vh[1]
                energy = s * (0.5 + 0.5 * max(cos, 0))
                direction = unit(0.6 * n[0] + 0.4 * vh[0], 0.6 * n[1] + 0.4 * vh[1])
                if energy >= R['e_fall']:
                    topple(k, direction, energy, fallen)
                dot = vu * n[0] + vv * n[1]
                vu -= R['hit_keep'] * dot * n[0]; vv -= R['hit_keep'] * dot * n[1]
                vu *= R['hit_speed_keep']; vv *= R['hit_speed_keep']
    return dict(fallen=set(fallen), gutter=False, t=t, first=first)

def topple(k, direction, energy, fallen):
    """Une quille tombe dans `direction`; elle renverse les quilles debout dans son cône."""
    if k in fallen: return
    fallen[k] = direction
    pu, pv = PINS[k]
    L = R['pin_h'] + R['pin_r']
    half = math.radians(R['cone_min'] + R['cone_gain'] * min(1.0, energy / R['e_ref']))
    cands = []
    for m, (qu, qv) in enumerate(PINS):
        if m in fallen: continue
        dist = math.hypot(qu - pu, qv - pv)
        if dist > L + R['pin_r']: continue
        n2 = unit(qu - pu, qv - pv)
        cosang = n2[0] * direction[0] + n2[1] * direction[1]
        if cosang >= math.cos(half):
            cands.append((dist, m, n2))
    for dist, m, n2 in sorted(cands):
        e2 = energy * R['chain_keep']
        if e2 < R['e_fall'] or m in fallen: continue
        d2 = unit(0.5 * direction[0] + 0.5 * n2[0], 0.5 * direction[1] + 0.5 * n2[1])
        topple(m, d2, e2, fallen)

def score(res, announced=None, rules=None):
    rules = rules or dict(pin=1, depart=9, all_bonus=3, announced=2)
    f = res['fallen']
    if f == {CENTER}:
        return rules['depart']
    sc = len(f) * rules['pin']
    if len(f) == 9: sc += rules['all_bonus']
    if announced is not None and announced in f: sc += rules['announced']
    return sc
