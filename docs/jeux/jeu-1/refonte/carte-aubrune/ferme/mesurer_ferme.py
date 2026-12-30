#!/usr/bin/env python3
"""Mesure les vides de la ferme d'Aubrune, avant et après le plan `ferme.json`, saison par saison, à midi et à 21 h.

Usage: python3 -I mesurer_ferme.py [--json]     (une trentaine de secondes; écrit mesures.json avec --json)

Deux mesures, à chaque case où l'on marche dans la zone de la ferme (tous verrous levés, ferme habitée):
1. « Rien à faire »: la méthode de l'essai QC01 (`tests/friche-du-tunnel.test.ts`). Un cadre de 14 m sur
   10,28 m, tourné de 45 degrés, centré sur le joueur; il est vide s'il ne contient aucun meuble qui a une
   brique, une récolte sans butin dans la saison ne comptant pas. La ferme est coupée en quatre quarts.
   Une touffe qui met deux jours ou plus à revenir est tenue pour cueillie: elle ne compte pas. Ce qui ne paraît
   qu'une fois (le veau) non plus. Donnée aussi sans petits gestes (piquets, choses à lire), sans sièges (bancs,
   meule de Léon), et sans fourrage (trèfle, liseron, meules à foin) ni sièges: puis
   sans les gestes répétés non plus (noisetiers, tas de pierres, tout type posé plus de trois fois):
   c'est cette dernière que l'on vise. La plus dure retire aussi ce qui ne fait que se lire ou se regarder.
   La version pleine se mesure à sa première livraison: ce qui attend l'étape 2 ou 3 ne compte pas.
2. « Rien à voir ni à faire »: la méthode de `../ajouts-2026-12-28/mesurer_vides.py`. Le cadre par défaut du
   jeu (18 m sur 13,2 m) ne contient ni objet, ni bâtiment, ni repère, ni eau; plus grande surface d'un
   seul tenant. Les arbres semés ne comptent pas.
Les insectes se comptent à part: la mesure visée, puis la même avec les zones d'insectes du jeu, puis avec celles du plan.
Seul le cœur d'une zone compte (la moitié au centre), si une espèce peut s'y poser à cette heure et en cette saison.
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


def dossier(*c):
    d = os.path.join(MV.JEU, 'donnees', 'commun', *c)
    return {f[:-5]: MV.lire(d, f) for f in os.listdir(d) if f.endswith('.json')}


FERME, FICHES, RESSOURCES, INSECTES = MV.lire(ICI, 'ferme.json'), dossier('meubles'), dossier('ressources'), dossier('insectes')
SAISONS = ('spring', 'summer', 'autumn', 'winter')
NOMS = {'spring': 'printemps', 'summer': 'été', 'autumn': 'automne', 'winter': 'hiver'}
MIDI, SOIR = 720, 1260
PETITS = [k for k, f in FERME['fiches_neuves'].items() if f.get('famille') == 'petit']
FOURRAGE = [k for k, f in FERME['fiches_neuves'].items() if f.get('famille') == 'fourrage']
X0, X1, Y0, Y1 = 130, 334, 138, 204
COUPE_X, COUPE_Y = 214, 172


def modele(type_):
    """Ce que le plan dit d'un type: (taille, solide, saisons où il y a un geste)."""
    if type_ in FERME['fiches_neuves']:
        n = FERME['fiches_neuves'][type_]
        return n['taille'], n['solide'], n['saisons']
    f, saisons = FICHES[type_], set()
    for b in f['bricks']:
        if b['brick'] != 'harvest':
            saisons |= set(SAISONS)
        else:
            for l in RESSOURCES[b['resource']]['loot']:
                saisons |= set(l['seasons'] or SAISONS)
    return [f['size']['w'], f['size']['h']], f['solid'], [s for s in SAISONS if s in saisons]


def present(e, saison, minute):
    q = FERME['conditions'].get(e.get('quand') or '', {})
    if q.get('defait'):
        return False  # un piquet sur trois jours: jamais compté
    plages = q.get('plages', [[0, 1440]])
    if not any(a <= minute < b if a <= b else minute >= a or minute < b for a, b in plages):
        return False
    return saison in q.get('saisons', SAISONS)


def repetes():
    """Les gestes qui se répètent: noisetiers, tas de pierres, et tout type posé plus de trois fois."""
    n = {}
    for e in FERME['elements']:
        if 'pleine' in e['versions']:
            n[e['type']] = n.get(e['type'], 0) + 1
    return ['noisetier', 'tas-de-pierres'] + [t for t, k in n.items() if k > 3 and t not in ('banc-de-ferme',)]


def rare(e):
    """Ce qui ne paraît qu'une fois, plus tard dans l'histoire (le veau)."""
    return bool(FERME['conditions'].get(e.get('quand') or '', {}).get('rare'))


def elements(version, etape=1):
    return [e for e in FERME['elements'] if version in e['versions'] and e.get('etape', 1) <= etape]


def emprise(e):
    (w, h), solide, _ = modele(e['type'])
    return (h, w, solide) if e['rotation'] % 2 else (w, h, solide)


def boite(e, j=0.01):
    w, h, _ = emprise(e)
    return e['x'] - w / 2 + j, e['y'] - h / 2 + j, w - 2 * j, h - 2 * j


def zone_ferme():
    z = np.zeros((MV.H, MV.L), bool)
    z[Y0:Y1, X0:X1] = True
    return z & MV.polygone(MV.PLAN['zones']['F']['poly'])


def pleins():
    legende, codes = MV.sols()
    plein = np.isin(codes, [legende.index(n) for n in MV.PLEINS if n in legende])
    plein |= MV.rectangles([(r['x'], r['y'], r['w'], r['h']) for r in MV.CARTE['blocked'] if r['y'] < MV.H])
    return plein | MV.solides()


PLEIN, ZONE = pleins(), zone_ferme()


def libre(version, saison='winter', minute=MIDI):
    boites = [boite(e) for e in elements(version) if present(e, saison, minute) and emprise(e)[2]]
    return MV.atteintes(PLEIN | MV.rectangles(boites)) & ZONE


def anciens(version):
    otes = set(FERME['echanges'].get(version, []))
    return [o for o in MV.CARTE['objects'] if o['id'] not in otes and o['type'] != 'obstacle-de-verrou'
            and not (o.get('when') and o['id'].startswith('fete'))]


def siege(type_):
    """Un meuble où l'on ne fait que s'asseoir."""
    if type_ in FERME['fiches_neuves']:
        return FERME['fiches_neuves'][type_].get('famille') == 'siege'
    b = FICHES[type_]['bricks']
    return bool(b) and all(k['brick'] == 'sit' for k in b)


def cueillie(type_):
    """Cueillie, elle met deux jours ou plus à revenir: elle ne compte pas."""
    return FERME['fiches_neuves'].get(type_, {}).get('repousse', 1) > 1


def buts(version, saison, minute=MIDI, sans=(), sieges=True):
    pts = [(o['x'], o['y']) for o in anciens(version) if saison in modele(o['type'])[2] and (sieges or not siege(o['type']))]
    pts += [(e['x'], e['y']) for e in elements(version)
            if e['type'] not in sans and not cueillie(e['type']) and not rare(e) and present(e, saison, minute) and saison in modele(e['type'])[2] and (sieges or not siege(e['type']))]
    return np.array(pts, float)


def dans_le_cadre(px, py, x, y, large, profond):
    r = math.sqrt(0.5)
    return abs(px - x + py - y) * r <= large / 2 and abs(px - x - py + y) * r <= profond / 2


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


def quarts(cases):
    ys, xs = np.mgrid[0:MV.H, 0:MV.L]
    return {'nord-ouest': cases & (xs < COUPE_X) & (ys < COUPE_Y), 'nord-est': cases & (xs >= COUPE_X) & (ys < COUPE_Y),
            'sud-ouest': cases & (xs < COUPE_X) & (ys >= COUPE_Y), 'sud-est': cases & (xs >= COUPE_X) & (ys >= COUPE_Y)}


def fixes():
    """Bâtiments, repères et eau: ce que la mesure « à voir » compte en plus des objets."""
    base = MV.presents(True)
    n = sum(1 for o in MV.CARTE['objects'] if not o.get('when') and o['type'] not in ('obstacle-de-verrou', 'terre-cultivable'))
    return [p for p in base[n:] if X0 - 12 < p[0] < X1 + 12 and Y0 - 12 < p[1] < Y1 + 12]


FIXES = fixes()


def a_voir(version, saison, minute):
    pts = [(o['x'], o['y']) for o in anciens(version) if not o.get('when') and o['type'] != 'terre-cultivable'] + FIXES
    for e in elements(version):
        if present(e, saison, minute) and not rare(e):
            w, h, _ = emprise(e)
            pts += [(e['x'] - w / 2 + 0.5 + i, e['y'] - h / 2 + 0.5 + j) for i in range(max(1, int(w))) for j in range(max(1, int(h)))]
    return np.array(pts, float)


def zones_insectes(saison, minute, neuves):
    """Le cœur des zones où une espèce d'Aubrune peut se poser maintenant: celles du jeu, puis celles du plan."""
    ici = [z for z in MV.lire(MV.JEU, 'donnees', 'lieux', 'aubrune', 'nature.json')['zones'] if z['terrain'] != 'reverberes']
    pts = []
    for z in ici + (FERME['zones_insectes'] if neuves else []):
        for i in INSECTES.values():
            r = i['rarity']
            a, b = r['hours']['from'], r['hours']['to']
            heure = a == b or (a <= minute < b if a < b else minute >= a or minute < b)
            if 'aubrune' in i['places'] and z['terrain'] in i['terrains'] and heure and saison in (r['seasons'] or SAISONS):
                q = z['area']
                pts += [(x, y) for x in np.arange(q['x'] + q['w'] / 4, q['x'] + 3 * q['w'] / 4 + 0.1) for y in np.arange(q['y'] + q['h'] / 4, q['y'] + 3 * q['h'] / 4 + 0.1)]
                break
    return np.array(pts or [(-99, -99)], float)


def part(vide, cases):
    return round(100 * float((vide & cases).sum()) / float(cases.sum()), 1)


def mesurer(version, minute=MIDI):
    out, cartes = {}, {}
    for s in SAISONS:
        cases = libre(version, s, minute)
        vide = cadre(cases, buts(version, s, minute), 14, 10.28)
        seche = cadre(cases, buts(version, s, minute, PETITS), 14, 10.28)
        debout = cadre(cases, buts(version, s, minute, (), False), 14, 10.28)
        nu = cadre(cases, buts(version, s, minute, FOURRAGE, False), 14, 10.28)
        muet = [k for k, f in FERME['fiches_neuves'].items() if s in f.get('lecture', [])]
        prise = cadre(cases, buts(version, s, minute, FOURRAGE + PETITS + muet + repetes(), False), 14, 10.28)
        varie = cadre(cases, buts(version, s, minute, FOURRAGE + repetes(), False), 14, 10.28)
        points = buts(version, s, minute, FOURRAGE + repetes(), False)
        volent = [cadre(cases, np.vstack([points, zones_insectes(s, minute, neuves)]), 14, 10.28) for neuves in (False, version == 'pleine')]
        voir = cadre(cases, a_voir(version, s, minute), MV.LARGE, MV.PROFOND)
        cartes[s] = varie
        faire, vu = MV.morceaux(vide) or [(0, 0, 0)], MV.morceaux(voir) or [(0, 0, 0)]
        out[s] = {'praticable': int(cases.sum()),
                  'rien_a_faire': dict({q: part(vide, m) for q, m in quarts(cases).items()}, toute=part(vide, cases),
                                       sans_petits_gestes=part(seche, cases), sans_sieges=part(debout, cases),
                                       sans_fourrage_ni_sieges=part(nu, cases), sans_gestes_repetes=part(varie, cases),
                                       avec_insectes_du_jeu=part(volent[0], cases), avec_insectes_du_plan=part(volent[1], cases), sans_lecture_non_plus=part(prise, cases), plus_grand_vide=list(faire[0]),
                                       plus_grand_vide_sans_fourrage_ni_sieges=list((MV.morceaux(nu) or [(0, 0, 0)])[0]),
                                       plus_grand_vide_sans_gestes_repetes=list((MV.morceaux(varie) or [(0, 0, 0)])[0]),
                                       plus_grand_vide_sans_lecture=list((MV.morceaux(prise) or [(0, 0, 0)])[0])),
                  'rien_a_voir_ni_a_faire': {'plus_grand_vide': list(vu[0]), 'total': int(voir.sum()), 'part': part(voir, cases)}}
    return out, cartes


if __name__ == '__main__':
    res = {}
    for v in ('avant', 'petite', 'pleine'):
        res[v] = {'midi': mesurer(v)[0], '21 h': mesurer(v, SOIR)[0]}
        for quand, r in res[v].items():
            for s in SAISONS:
                print('%-6s %-5s %-9s' % (v, quand, NOMS[s]), 'faire', list(r[s]['rien_a_faire'].values()), '| voir', list(r[s]['rien_a_voir_ni_a_faire'].values()))
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'mesures.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump(res, f, ensure_ascii=False, indent=1)
            f.write('\n')
