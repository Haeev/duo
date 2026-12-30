#!/usr/bin/env python3
"""Contrôle les places du plan de la ferme: rien dans l'eau, un mur, un chemin, un arbre semé ou un autre objet.

Usage: python3 -I controler_ferme.py     (code 1 s'il y a une faute)
"""
import math
import sys

import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import mesurer_ferme as MF  # noqa: E402

MV, F = MF.MV, MF.FERME
LARGEURS = {'route': 5, 'rue': 4, 'chemin': 3}
# Voulu: les vaches du soir sont sous l'étable; la barrière touche la clôture; la clôture s'accroche au noyer.
VOULU = {frozenset(p) for p in (('etable', 'vache-%d-soir' % i) for i in range(1, 5))} | {frozenset(('barriere-du-pre', 'cloture-pre-5'))}


def boite(e):
    w, h, _ = MF.emprise(e)
    return e['x'] - w / 2, e['y'] - h / 2, e['x'] + w / 2, e['y'] + h / 2


def croise(a, b, j=0.01):
    return a[0] < b[2] - j and b[0] < a[2] - j and a[1] < b[3] - j and b[1] < a[3] - j


def au_segment(p, a, b):
    l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
    t = max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)) if l2 else 0
    return math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1]))


fautes = []
libres = MF.libre('avant')
els = F['elements']
noeuds = MV.PLAN['noeuds']
for i, e in enumerate(els):
    b = boite(e)
    for x in range(math.floor(b[0] + 0.01), math.ceil(b[2] - 0.01)):
        for y in range(math.floor(b[1] + 0.01), math.ceil(b[3] - 0.01)):
            if not libres[y, x]:
                fautes.append('%s: case prise ou hors de la ferme (%d ; %d)' % (e['id'], x, y))
    for o in els[i + 1:]:
        if croise(b, boite(o)) and frozenset((e['id'], o['id'])) not in VOULU:
            fautes.append('%s et %s se chevauchent' % (e['id'], o['id']))
    coins = [(x, y) for x in (b[0], (b[0] + b[2]) / 2, b[2]) for y in (b[1], (b[1] + b[3]) / 2, b[3])]
    for a in MV.PLAN['aretes']:
        p, q = noeuds[a['a']], noeuds[a['b']]
        d = min(au_segment(c, (p['x'], p['y']), (q['x'], q['y'])) for c in coins)
        if d < LARGEURS.get(a['classe'], 2) / 2:
            fautes.append('%s: sur le chemin %s (%.1f m de son axe)' % (e['id'], a['nom'], d))
    for ax, ay in F['arbres_semes']:
        d = math.hypot(max(b[0] - ax, 0, ax - b[2]), max(b[1] - ay, 0, ay - b[3]))
        if d < 0.8:
            fautes.append('%s: contre le tronc semé en (%g ; %g)' % (e['id'], ax, ay))
print('%d éléments, %d faute(s)' % (len(els), len(fautes)))
print('\n'.join(sorted(set(fautes))))
sys.exit(1 if fautes else 0)
