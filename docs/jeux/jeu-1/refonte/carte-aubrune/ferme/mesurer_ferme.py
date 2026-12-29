#!/usr/bin/env python3
"""Mesure les vides de la ferme d'Aubrune, avant et après le plan `ferme.json`, saison par saison.

Usage: python3 -I mesurer_ferme.py [--json]     (écrit mesures.json avec --json)

Deux mesures, à chaque case où l'on marche dans la zone de la ferme (tous verrous levés):
1. « Rien à faire »: la méthode de l'essai QC01 (`tests/friche-du-tunnel.test.ts`). Un cadre de 14 m sur
   10,28 m, tourné de 45 degrés, centré sur le joueur; il est vide s'il ne contient aucun meuble qui a une
   brique, une récolte sans butin dans la saison ne comptant pas. La ferme est coupée en quatre quarts.
2. « Rien à voir ni à faire »: la méthode de `../ajouts-2026-12-28/mesurer_vides.py`. Le cadre par défaut du
   jeu (18 m sur 13,2 m) ne contient ni objet, ni bâtiment, ni repère, ni eau; plus grande surface d'un
   seul tenant. Les arbres semés ne comptent pas.
Heure de la mesure: midi. Un meuble conditionné (`quand`) absent à midi ne compte pas.
"""
import importlib.util
import json
import math
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('mv', os.path.join(ICI, '..', 'ajouts-2026-12-28', 'mesurer_vides.py'))
MV = importlib.util.module_from_spec(spec)
spec.loader.exec_module(MV)
FERME = MV.lire(ICI, 'ferme.json')
FICHES = {f[:-5]: MV.lire(MV.JEU, 'donnees', 'commun', 'meubles', f)
          for f in os.listdir(os.path.join(MV.JEU, 'donnees', 'commun', 'meubles')) if f.endswith('.json')}
RESSOURCES = {f[:-5]: MV.lire(MV.JEU, 'donnees', 'commun', 'ressources', f)
              for f in os.listdir(os.path.join(MV.JEU, 'donnees', 'commun', 'ressources'))}
SAISONS = ('spring', 'summer', 'autumn', 'winter')
NOMS = {'spring': 'printemps', 'summer': 'été', 'autumn': 'automne', 'winter': 'hiver'}
MIDI = 720
X0, X1, Y0, Y1 = 130, 334, 138, 204
COUPE_X, COUPE_Y = 214, 172


def modele(type_):
    """Ce que le plan dit d'un type: fiche livrée, ou fiche neuve de `ferme.json`."""
    if type_ in FERME['fiches_neuves']:
        n = FERME['fiches_neuves'][type_]
        return n['taille'], n['solide'], n['saisons'], n['geste']
    f = FICHES[type_]
    saisons = set()
    for b in f['bricks']:
        if b['brick'] != 'harvest':
            saisons |= set(SAISONS)
        else:
            for l in RESSOURCES[b['resource']]['loot']:
                saisons |= set(l['seasons'] or SAISONS)
    return [f['size']['w'], f['size']['h']], f['solid'], [s for s in SAISONS if s in saisons], None


def present(e, saison):
    q = FERME['conditions'].get(e.get('quand') or '', {})
    h = q.get('heures')
    if h and not (h[0] <= MIDI < h[1] if h[0] <= h[1] else MIDI >= h[0] or MIDI < h[1]):
        return False
    return saison in q.get('saisons', SAISONS)


def elements(version):
    if version == 'avant':
        return []
    return [e for e in FERME['elements'] if version == 'pleine' or e['petite']]


def emprise(e):
    (w, h), solide, _, _ = modele(e['type'])
    return (h, w, solide) if e['rotation'] % 2 else (w, h, solide)


def libre(version):
    legende, codes = MV.sols()
    plein = np.isin(codes, [legende.index(n) for n in MV.PLEINS if n in legende])
    plein |= MV.rectangles([(r['x'], r['y'], r['w'], r['h']) for r in MV.CARTE['blocked'] if r['y'] < MV.H])
    plein |= MV.solides()
    boites = []
    for e in elements(version):
        w, h, solide = emprise(e)
        if solide:
            boites.append((e['x'] - w / 2 + 0.01, e['y'] - h / 2 + 0.01, w - 0.02, h - 0.02))
    vu = MV.atteintes(plein | MV.rectangles(boites))
    zone = np.zeros_like(vu)
    zone[Y0:Y1, X0:X1] = True
    zone &= MV.polygone(MV.PLAN['zones']['F']['poly'])
    return vu & zone


def anciens(version):
    otes = set(FERME['echanges']['petite' if version == 'petite' else 'pleine']) if version != 'avant' else set()
    return [o for o in MV.CARTE['objects'] if o['id'] not in otes and o['type'] != 'obstacle-de-verrou'
            and not (o.get('when') and o['id'].startswith('fete'))]


def buts(version, saison, sans=()):
    pts = [(o['x'], o['y']) for o in anciens(version) if saison in modele(o['type'])[2]]
    pts += [(e['x'], e['y']) for e in elements(version)
            if e['type'] not in sans and present(e, saison) and saison in modele(e['type'])[2]]
    return np.array(pts, float)


def cadre(cases, pts, large, profond):
    ys, xs = np.nonzero(cases)
    r = math.sqrt(0.5)
    vide = np.zeros_like(cases)
    for d in range(0, len(xs), 2000):
        cx, cy = xs[d:d + 2000] + 0.5, ys[d:d + 2000] + 0.5
        dx, dy = pts[None, :, 0] - cx[:, None], pts[None, :, 1] - cy[:, None]
        dedans = (np.abs(dx + dy) * r <= large / 2) & (np.abs(dx - dy) * r <= profond / 2)
        vide[ys[d:d + 2000], xs[d:d + 2000]] = ~dedans.any(axis=1)
    return vide


def au_plus_loin(cases, pts):
    """La case la plus éloignée de toute chose à faire: (mètres à vol d'oiseau, x, y)."""
    ys, xs = np.nonzero(cases)
    d = np.sqrt(((np.stack([xs + 0.5, ys + 0.5], 1)[:, None, :] - pts[None, :, :]) ** 2).sum(2)).min(1)
    i = int(np.argmax(d))
    return [round(float(d[i]), 1), int(xs[i]), int(ys[i])]


def quarts(cases):
    ys, xs = np.mgrid[0:MV.H, 0:MV.L]
    return {'nord-ouest': cases & (xs < COUPE_X) & (ys < COUPE_Y), 'nord-est': cases & (xs >= COUPE_X) & (ys < COUPE_Y),
            'sud-ouest': cases & (xs < COUPE_X) & (ys >= COUPE_Y), 'sud-est': cases & (xs >= COUPE_X) & (ys >= COUPE_Y)}


def a_voir(version, saison):
    otes = {o['id'] for o in MV.CARTE['objects']} - {o['id'] for o in anciens(version)}
    pts = [(o['x'], o['y']) for o in MV.CARTE['objects'] if not o.get('when') and o['id'] not in otes
           and o['type'] not in ('obstacle-de-verrou', 'terre-cultivable')]
    base = MV.presents(True)
    fixes = base[sum(1 for o in MV.CARTE['objects'] if not o.get('when') and o['type'] not in ('obstacle-de-verrou', 'terre-cultivable')):]
    pts += fixes
    for e in elements(version):
        if present(e, saison):
            w, h, _ = emprise(e)
            pts += [(e['x'] - w / 2 + 0.5 + i, e['y'] - h / 2 + 0.5 + j) for i in range(max(1, int(w))) for j in range(max(1, int(h)))]
    return np.array(pts, float)


def mesurer(version):
    cases = libre(version)
    out = {'praticable': int(cases.sum()), 'rien_a_faire': {}, 'rien_a_voir': {}}
    cartes = {}
    for s in SAISONS:
        vide = cadre(cases, buts(version, s), 14, 10.28)
        cartes[s] = vide
        ligne = {q: round(100 * float((vide & m).sum()) / float(m.sum()), 1) for q, m in quarts(cases).items()}
        ligne['toute la ferme'] = round(100 * float(vide.sum()) / float(cases.sum()), 1)
        mor = MV.morceaux(vide)
        ligne['plus_grande_surface'] = list(mor[0]) if mor else [0]
        ligne['au_plus_loin'] = au_plus_loin(cases, buts(version, s))
        out['rien_a_faire'][s] = ligne
        v2 = cadre(cases, a_voir(version, s), MV.LARGE, MV.PROFOND)
        mor = MV.morceaux(v2)
        out['rien_a_voir'][s] = {'plus_grande_surface': list(mor[0]) if mor else [0], 'total': int(v2.sum()),
                                 'part': round(100 * float(v2.sum()) / float(cases.sum()), 1)}
        if s == 'winter':
            cartes['voir'] = v2
    return out, cartes, cases


if __name__ == '__main__':
    res = {}
    for v in ('avant', 'petite', 'pleine'):
        res[v] = mesurer(v)[0]
        print(v, res[v]['praticable'])
        for s in SAISONS:
            print('  %-9s faire' % NOMS[s], res[v]['rien_a_faire'][s], '| voir', res[v]['rien_a_voir'][s])
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'mesures.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(res, f, ensure_ascii=False, indent=1)
            f.write('\n')
