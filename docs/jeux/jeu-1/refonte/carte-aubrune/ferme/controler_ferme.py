#!/usr/bin/env python3
"""Contrôle le plan de la ferme, version par version.

Usage: python3 -I controler_ferme.py     (code 1 s'il y a une faute)
Ce qui est refusé:
- un objet dans l'eau, un mur, un chemin, un arbre semé ou un autre objet présent à la même heure;
- un pré qui ne ferme pas: barrière et portillons fermés, une bête ne doit rejoindre aucune case du dehors;
- une ouverture qui n'a pas la largeur du vantail, un vantail ouvert qui n'est pas contre la clôture;
- une vache à traire sans un flanc où se tenir, un siège de traite hors du toit;
- un banc, un habitant ou un piquet dont l'objet n'est pas dans l'écran du jeu (18 m sur 13,2 m);
- une bête attachée qui n'atteint pas l'eau.
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
sys.dont_write_bytecode = True
import mesurer_ferme as MF  # noqa: E402

MV, F = MF.MV, MF.FERME
LARGEURS = {'route': 5, 'rue': 4, 'chemin': 3}
SOUS_LE_TOIT = {'vache', 'tabouret-de-ferme'}
fautes = []


def faute(version, texte):
    fautes.append('%s: %s' % (version, texte))


def rect(e):
    x, y, w, h = MF.boite(e, 0)
    return x, y, x + w, y + h


def croise(a, b, j=0.01):
    return a[0] < b[2] - j and b[0] < a[2] - j and a[1] < b[3] - j and b[1] < a[3] - j


def cases(r):
    return [(x, y) for x in range(math.floor(r[0] + 0.01), math.ceil(r[2] - 0.01)) for y in range(math.floor(r[1] + 0.01), math.ceil(r[3] - 0.01))]


def au_segment(p, a, b):
    l2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
    t = max(0, min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l2)) if l2 else 0
    return math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1]))


def au_rect(p, r):
    return math.hypot(max(r[0] - p[0], 0, p[0] - r[2]), max(r[1] - p[1], 0, p[1] - r[3]))


def ensemble(a, b):
    return any(MF.present(a, s, m) and MF.present(b, s, m) for s in MF.SAISONS for m in (MF.MIDI, MF.SOIR))


def places(version, els, sol):
    for i, e in enumerate(els):
        b = rect(e)
        for x, y in cases(b):
            if not sol[y, x]:
                faute(version, '%s: case prise ou hors de la ferme (%d ; %d)' % (e['id'], x, y))
        for o in els[i + 1:]:
            toit = 'etable-ouverte' in (e['type'], o['type']) and {e['type'], o['type']} & SOUS_LE_TOIT
            if croise(b, rect(o)) and not toit and ensemble(e, o):
                faute(version, '%s et %s se chevauchent' % (e['id'], o['id']))
        coins = [(x, y) for x in (b[0], (b[0] + b[2]) / 2, b[2]) for y in (b[1], (b[1] + b[3]) / 2, b[3])]
        for a in MV.PLAN['aretes']:
            p, q = MV.PLAN['noeuds'][a['a']], MV.PLAN['noeuds'][a['b']]
            d = min(au_segment(c, (p['x'], p['y']), (q['x'], q['y'])) for c in coins)
            if d < LARGEURS.get(a['classe'], 2) / 2 and e['id'] != 'fin-de-la-route':
                faute(version, '%s: sur le chemin %s (%.1f m de son axe)' % (e['id'], a['nom'], d))
        for arbre in F['arbres_semes']:
            if au_rect(arbre, b) < 0.8:
                faute(version, '%s: contre le tronc semé en (%g ; %g)' % (e['id'], *arbre))


def pre_ferme(version, els):
    """Remplit le pré depuis une laitière: le dehors ne doit pas être atteint quand tout est fermé."""
    clos = [e for e in els if e['type'] in ('cloture-de-pre', 'portillon-de-jardin') or e['id'] == 'barriere-fermee']
    if not any(e['id'] == 'barriere-fermee' for e in clos):
        return
    mur = MF.PLEIN | ~MF.ZONE | MV.rectangles([MF.boite(e) for e in clos])
    for e in els:
        if e['id'].startswith('vache-') and e.get('quand') == 'laitieres-au-pre':
            pris = MV.atteintes(mur, (math.floor(e['x']), math.floor(e['y'])))
            if pris[:, 165:].any():
                faute(version, 'le pré ne ferme pas: %s peut sortir' % e['id'])
    ferme, ouverte = (next(e for e in els if e['id'] == i) for i in ('barriere-fermee', 'barriere-ouverte'))
    pans = [rect(e) for e in els if e['type'] in ('cloture-de-pre', 'portillon-de-jardin') and abs(e['x'] - ferme['x']) < 0.1]
    haut, bas = max(r[3] for r in pans if r[3] <= ferme['y']), min(r[1] for r in pans if r[1] >= ferme['y'])
    vantail = MF.modele('barriere-de-pre')[0][0]
    if abs(bas - haut - vantail) > 0.01:
        faute(version, "l'ouverture fait %.1f m pour un vantail de %.1f m" % (bas - haut, vantail))
    r = rect(ouverte)
    if ouverte['rotation'] % 2 == 0 or not any(abs(r[2] - p[0]) < 0.01 and min(r[3], p[3]) > max(r[1], p[1]) for p in pans):
        faute(version, "le vantail ouvert n'est pas rangé le long de la clôture")


def betes(version, els):
    eaux = [rect(e) for e in els if e['type'] in ('pompe', 'abreuvoir-de-pierre')]
    toits = [rect(e) for e in els if e['type'] == 'etable-ouverte']
    for e in els:
        if e.get('piquet'):
            d = min((au_rect(e['piquet'], r) for r in eaux), default=99)
            if d > F['corde']:
                faute(version, "%s: l'eau est à %.1f m de son piquet, la corde fait %d m" % (e['id'], d, F['corde']))
            b = rect(e)
            if au_rect(e['piquet'], b) > F['corde']:
                faute(version, '%s: trop loin de son piquet' % e['id'])
        if e['type'] == 'vache':
            minute = MF.SOIR if e.get('quand') == 'laitieres-rentrees' else MF.MIDI
            sol, b = MF.libre(version, 'winter', minute), rect(e)
            if e['rotation'] % 2:
                flancs = [[(math.floor(x), y) for y in range(round(b[1]), round(b[3]))] for x in (b[0] - 0.5, b[2] + 0.5)]
            else:
                flancs = [[(x, math.floor(y)) for x in range(round(b[0]), round(b[2]))] for y in (b[1] - 0.5, b[3] + 0.5)]
            if max(sum(bool(sol[y, x]) for x, y in f) for f in flancs) < 2:
                faute(version, '%s: aucun flanc où se tenir pour traire' % e['id'])
        if e['type'] == 'tabouret-de-ferme' and toits and not any(t[0] <= e['x'] <= t[2] and t[1] <= e['y'] <= t[3] for t in toits):
            faute(version, '%s: hors du toit' % e['id'])


def vues(version, els):
    par = {e['id']: e for e in els}
    legende, codes = MV.sols()
    eau = [(x + 0.5, y + 0.5) for y in range(130, 160) for x in range(125, 340) if codes[y, x] == legende.index('eau')]
    for e in els:
        r = e.get('regarde')
        if e['type'] == 'banc-de-ferme' and not r:
            faute(version, '%s: ne dit pas ce que regarde ce banc' % e['id'])
        if not r:
            continue
        dx, dy = ((0, 1), (1, 0), (0, -1), (-1, 0))[e['rotation']]
        if r == 'eau':
            pts = eau
        elif r == 'labour':
            pts = [(x + 0.5, y + 0.5) for x in range(214, 262) for y in range(164, 190)]
        elif r in par:
            pts = [(par[r]['x'], par[r]['y'])]
        else:
            faute(version, '%s: regarde « %s », absent de cette version' % (e['id'], r))
            continue
        if not any(MF.dans_le_cadre(e['x'], e['y'], x, y, MV.LARGE, MV.PROFOND) and (x - e['x']) * dx + (y - e['y']) * dy > 0 for x, y in pts):
            faute(version, "%s: ne voit pas « %s » dans l'écran du jeu, ou lui tourne le dos" % (e['id'], r))
    if version == 'pleine':
        for h in F['habitants']:
            o = par[h['objet']]
            if not MF.dans_le_cadre(h['x'], h['y'], o['x'], o['y'], MV.LARGE, MV.PROFOND):
                faute(version, '%s: %s loin de %s' % (h['qui'], h['quoi'], h['objet']))
        leon = next(h for h in F['habitants'] if h['qui'] == 'Léon')
        if au_rect((leon['x'], leon['y']), rect(par[leon['objet']])) > 1.5:
            faute(version, 'Léon saute à plus de 1,5 m de sa meule')
    file = sorted((e for e in els if e['type'] == 'piquet-a-ruban'), key=lambda e: e['x'])
    for a, b in zip(file, file[1:]):
        if not MF.dans_le_cadre(a['x'], a['y'], b['x'], b['y'], MV.LARGE, MV.PROFOND):
            faute(version, 'de %s on ne voit pas %s' % (a['id'], b['id']))


for v in ('petite', 'pleine'):
    LISTE = MF.elements(v)
    places(v, LISTE, MF.libre('avant'))
    pre_ferme(v, LISTE)
    betes(v, LISTE)
    vues(v, LISTE)
    print('%s: %d éléments' % (v, len(LISTE)))
print('%d faute(s)' % len(set(fautes)))
print('\n'.join(sorted(set(fautes))))
sys.exit(1 if fautes else 0)
