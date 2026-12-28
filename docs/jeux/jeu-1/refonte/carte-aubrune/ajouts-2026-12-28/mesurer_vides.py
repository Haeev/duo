#!/usr/bin/env python3
"""Mesure les vides d'Aubrune à la caméra du jeu, avant et après les ajouts proposés (audit du 28 décembre 2026).

Usage: python3 -I mesurer_vides.py [--json]     (3 s; écrit mesures.json avec --json)

La règle: à chaque case où le joueur peut aller (tous verrous levés), le cadre du jeu montre au sol un
rectangle de 18 m sur 13,2 m (18 m de large, 16:9, plongée de 50 degrés), tourné de 45 degrés, centré sur
lui. Le cadre est « vide » s'il ne contient ni objet présent toute l'année, ni bâtiment, ni repère, ni eau.
Ne comptent pas: les décors de fête ou d'histoire (conditionnels), les arbres et les fleurs semés
d'habillage, les rails, les lisières, les repères de quête sans objet. La mesure est donc sévère.
Deux nombres par secteur: la plus grande surface d'un seul tenant de cases au cadre vide (m²), et le
total de ces cases. Le calcul lit la carte fabriquée; « après » y ajoute `ajouts.json`.
Les objets de ce lot déjà posés (POSES) sont ôtés de la carte pour ces deux mesures. Les secteurs
construits gardent ces deux mesures, relues de mesures.json (le sol a pu changer depuis), et en reçoivent une
troisième, « construit »: la carte entière, ses meubles solides fermés au pas.
"""
import json
import math
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
JEU = os.path.join(ICI, '..', '..', '..', '..', '..', '..', 'games', 'la-petite-ligne-2')
LARGE, PROFOND = 18.0, 18.0 * 9 / 16 / math.sin(math.radians(50))
CONSTRUITS = ('voie', 'cimetiere', 'ligne-morte', 'tunnel')
# Débuts des identifiants posés par ce lot, à compléter à chaque pose.
POSES = ('wagon-', 'garage-', 'dalle-des-lacombe', 'tombe-', 'mur-cimetiere-', 'cimetiere-',
         'escalier-du-tunnel', 'guerite-', 'fil-', 'depot-traverses', 'borne-kilometre-5', 'signal-carre', 'fond-',
         'pierre-levee', 'oratoire-', 'roche-aux-fossiles', 'coupe-chevalet', 'abreuvoir-du-haut')
PLEINS = ('hors-jeu', 'eau', 'batiment', 'lisiere')


def lire(*chemin):
    with open(os.path.join(*chemin), encoding='utf-8') as f:
        return json.load(f)


CARTE = lire(JEU, 'donnees', 'lieux', 'aubrune', 'carte.json')
PLAN = lire(JEU, 'donnees', 'lieux', 'aubrune', 'plan.json')
AJOUTS = lire(ICI, 'ajouts.json')
L, H = PLAN['taille']['largeur'], PLAN['taille']['hauteur']


def polygone(poly):
    """Masque (H, L) des cases dont le centre est dans le polygone."""
    ys, xs = np.mgrid[0:H, 0:L] + 0.5
    r = np.zeros((H, L), bool)
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if y1 == y2:
            continue
        r ^= ((y1 > ys) != (y2 > ys)) & (xs < x1 + (ys - y1) * (x2 - x1) / (y2 - y1))
    return r


def rectangles(liste):
    m = np.zeros((H, L), bool)
    for x, y, w, h in liste:
        m[max(0, math.floor(y)):math.ceil(y + h), max(0, math.floor(x)):math.ceil(x + w)] = True
    return m


def sols():
    legende, suite = CARTE['terrain']['legend'], CARTE['terrain']['runs']
    codes = np.repeat(np.array(suite[0::2]), np.array(suite[1::2]))[:L * H].reshape(H, L)
    return legende, codes


def solides():
    """Cases prises par les meubles solides de la carte (emprise de leur fiche, tournée)."""
    fiches, out = os.path.join(JEU, 'donnees', 'commun', 'meubles'), []
    for o in CARTE['objects']:
        if o.get('when') or o['type'] == 'obstacle-de-verrou':
            continue
        f = lire(fiches, o['type'] + '.json')
        if f['solid']:
            w, h = f['size']['w'], f['size']['h']
            if o['rotation'] % 2:
                w, h = h, w
            out.append((o['x'] - w / 2 + 0.01, o['y'] - h / 2 + 0.01, w - 0.02, h - 0.02))
    return rectangles(out)


def atteintes(plein, depart=(204, 102)):
    """Cases atteintes à pied depuis le quai (4 voisins), par remplissage de proche en proche."""
    vu = np.zeros_like(plein)
    vu[depart[1], depart[0]] = True
    pile = [(depart[1], depart[0])]
    while pile:
        y, x = pile.pop()
        for j, i in ((y - 1, x), (y + 1, x), (y, x - 1), (y, x + 1)):
            if 0 <= j < H and 0 <= i < L and not vu[j, i] and not plein[j, i]:
                vu[j, i] = True
                pile.append((j, i))
    return vu


def presents(construit=False):
    """Points à voir: chaque chose est échantillonnée tous les mètres sur son emprise."""
    pts = [(o['x'], o['y']) for o in CARTE['objects']
           if not o.get('when') and o['type'] not in ('obstacle-de-verrou', 'terre-cultivable')
           and (construit or not o['id'].startswith(POSES))]
    pts += [(r['x'], r['y']) for r in PLAN['reperes']]
    for b in PLAN['batiments']:
        x, y, w, h = b['rect']
        pts += [(x + i, y + j) for i in range(int(w) + 1) for j in range(int(h) + 1)]
    legende, codes = sols()
    ys, xs = np.nonzero(codes == legende.index('eau'))
    pts += list(zip(xs[::3] + 0.5, ys[::3] + 0.5))
    return pts


def cadre_vide(libre, pts):
    """Cases libres dont le cadre du jeu ne contient aucun des points."""
    p = np.array(pts, float)
    ys, xs = np.nonzero(libre)
    vide = np.zeros_like(libre)
    r = math.sqrt(0.5)
    for deb in range(0, len(xs), 2000):
        cx, cy = xs[deb:deb + 2000] + 0.5, ys[deb:deb + 2000] + 0.5
        dx, dy = p[None, :, 0] - cx[:, None], p[None, :, 1] - cy[:, None]
        dedans = (np.abs(dx + dy) * r <= LARGE / 2) & (np.abs(dx - dy) * r <= PROFOND / 2)
        vide[ys[deb:deb + 2000], xs[deb:deb + 2000]] = ~dedans.any(axis=1)
    return vide


def morceaux(m):
    """Surfaces d'un seul tenant, de la plus grande à la plus petite: (m², centre x, centre y)."""
    reste, out = m.copy(), []
    for y, x in zip(*np.nonzero(m)):
        if not reste[y, x]:
            continue
        reste[y, x] = False
        pile, vus = [(y, x)], []
        while pile:
            j, i = pile.pop()
            vus.append((j, i))
            for b, a in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)):
                if 0 <= b < H and 0 <= a < L and reste[b, a]:
                    reste[b, a] = False
                    pile.append((b, a))
        c = np.array(vus)
        milieu = c[np.argmin(((c - c.mean(0)) ** 2).sum(1))]
        out.append((len(vus), int(milieu[1]), int(milieu[0])))
    return sorted(out, reverse=True)


def calculer():
    legende, codes = sols()
    # Les solides de la carte (murs et bâtiments, sans les meubles), verrous levés.
    plein = np.isin(codes, [legende.index(n) for n in PLEINS if n in legende])
    plein |= rectangles([(r['x'], r['y'], r['w'], r['h']) for r in CARTE['blocked'] if r['y'] < H])
    avant_libre = atteintes(plein)
    pts = presents()
    ferme = np.zeros((H, L), bool)
    for c in AJOUTS['contours']:
        if c['secteur'] == 'tunnel':
            continue  # posé: le sol de la zone T s'arrête déjà au portail
        ferme |= polygone(c['poly'])
    for m in AJOUTS['meubles']:
        if m.get('dans') is None and m['solide'] and m['secteur'] != 'tunnel':
            ferme |= rectangles([(m['x'] - m['w'] / 2 + 0.01, m['y'] - m['h'] / 2 + 0.01, m['w'] - 0.02, m['h'] - 0.02)])
    apres_libre = atteintes(plein | ferme)
    plus = [(m['x'], m['y']) for m in AJOUTS['meubles'] if m.get('dans') is None and not m.get('quand')]
    construit_libre = atteintes(plein | solides())
    av, ap = cadre_vide(avant_libre, pts), cadre_vide(apres_libre, pts + plus)
    return dict(avant_libre=avant_libre, apres_libre=apres_libre, construit_libre=construit_libre,
                avant=av, apres=ap, construit=cadre_vide(construit_libre, presents(True)), ferme=ferme)


def resume(r):
    out, releve = {}, lire(ICI, 'mesures.json')['secteurs']
    for s in AJOUTS['secteurs']:
        x0, y0, w, h = s['mesure']
        m = np.zeros((H, L), bool)
        m[y0:y0 + h, x0:x0 + w] = True
        if 'hors_zone' in s:
            m &= ~polygone(PLAN['zones'][s['hors_zone']]['poly'])
        pose = s['id'] in CONSTRUITS
        ligne = {q: releve[s['id']][q] for q in ('avant', 'apres')} if pose else {}
        for quand in ('construit',) if pose else ('avant', 'apres'):
            v = r[quand] & m
            mor = morceaux(v)
            ligne[quand] = {'praticable': int((r[quand + '_libre'] & m).sum()), 'vide_total': int(v.sum()),
                            'plus_grand_vide': mor[0][0] if mor else 0, 'ou': list(mor[0][1:]) if mor else None,
                            'suivants': [list(q) for q in mor[1:4]]}
        out[s['id']] = ligne
    return out


if __name__ == '__main__':
    res = calculer()
    tab = resume(res)
    for k, v in tab.items():
        print('%-10s avant: praticable %5d, plus grand vide %5d m² %s, total %5d | après: praticable %5d, plus grand vide %4d m² %s, total %4d %s' % (
            k, v['avant']['praticable'], v['avant']['plus_grand_vide'], v['avant']['ou'], v['avant']['vide_total'],
            v['apres']['praticable'], v['apres']['plus_grand_vide'], v['apres']['ou'], v['apres']['vide_total'], v['apres']['suivants']))
        if 'construit' in v:
            c = v['construit']
            print('%-10s construit: praticable %5d, plus grand vide %4d m² %s, total %4d %s' % (
                k, c['praticable'], c['plus_grand_vide'], c['ou'], c['vide_total'], c['suivants']))
    cote = polygone(PLAN['zones']['C']['poly'])
    for quand in ('avant', 'construit'):
        v = res[quand] & cote
        print('la Côte, %s: vide %d m² sur %d, plus grand %s' % (quand, v.sum(), (res[quand + '_libre'] & cote).sum(), morceaux(v)[:4]))
    # Rien ne doit être coupé: les nœuds et les points du plan atteints avant le restent.
    perdus = [n for n, p in CARTE['points'].items() if p['y'] < H and res['avant_libre'][int(p['y']), int(p['x'])]
              and not (res['apres_libre'] & res['construit_libre'])[int(p['y']), int(p['x'])]]
    print('points du plan coupés par les ajouts:', perdus or 'aucun')
    if '--json' in sys.argv:
        with open(os.path.join(ICI, 'mesures.json'), 'w', encoding='utf-8', newline='\n') as f:
            json.dump({'cadre': [LARGE, round(PROFOND, 1)], 'secteurs': tab, 'points_coupes': perdus}, f, ensure_ascii=False, indent=1)
            f.write('\n')
