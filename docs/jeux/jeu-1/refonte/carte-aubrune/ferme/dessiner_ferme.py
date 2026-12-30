#!/usr/bin/env python3
"""Dessine la ferme d'Aubrune remplie, vue du dessus, à l'échelle: plan-t1 (la tranche 1 seule) et plan (les trois).

Usage: python3 -I dessiner_ferme.py     (une minute; ne pas retoucher le SVG à la main)
Sources: `ferme.json` (le plan), `plan.json` et `carte.json` du lieu (l'existant), `mesurer_ferme.py` (les vides).
"""
import importlib.util
import math
import os
import subprocess
import textwrap

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))


def module(nom, chemin):
    spec = importlib.util.spec_from_file_location(nom, chemin)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


DP = module('dessiner_plan', os.path.join(ICI, '..', 'dessiner_plan.py'))
MF = module('mesurer_ferme', os.path.join(ICI, 'mesurer_ferme.py'))
MV, FERME = MF.MV, MF.FERME
VX, VY, VW, VH = 127, 135, 210, 72
W = 2400
E = (W - 40) / VW
FONTE = 'font-family="DejaVu Sans"'
ENCRE = '#2E2A26'
COUL = {k: v['couleur'] for k, v in FERME['fiches_neuves'].items()}
COUL.update({'pompe': '#3F6F8F', 'abreuvoir-de-pierre': '#8FB4C8', 'banc-de-ferme': '#8A5A33', 'tabouret-de-ferme': '#8A5A33', 'cabane-a-outils': '#8E6E53',
             'seau': '#9FB4C0', 'portillon-de-jardin': '#B07A3C', 'lanterne-de-quai': '#F2C230', 'table-a-manger': '#B07A3C', 'caisse-de-legumes': '#5E8F3E',
             'corde-a-linge': '#FFFFFF', 'ronces': '#6B4A6E', 'laisse-de-crue': '#8E7B6B', 'cloture': '#5A4632', 'branches': '#7A5A3C', 'plumes-de-heron': '#D8DEE2', 'coquelicots': '#D8402F', 'rocher': '#A9A39A', 'buisson': '#5E8F3E', 'pommier-d-automne': '#7BA05B'})
FICHES = FERME['fiches_neuves']
BETES = {k for k, v in FICHES.items() if v.get('famille') == 'bete'}
NUIT, OUVERTE = 'laitieres-rentrees', 'barriere-ouverte'


def esc(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;')


def t(x, y, s, k, coul=ENCRE, gras=False, ancre='middle', halo=True):
    h = ' paint-order="stroke" stroke="#FFFDF5" stroke-width="%g" stroke-linejoin="round"' % (k * 0.28) if halo else ''
    return '<text x="%g" y="%g" %s font-size="%g" text-anchor="%s" fill="%s"%s%s>%s</text>' % (x, y, FONTE, k, ancre, coul, ' font-weight="bold"' if gras else '', h, esc(s))


def tourne(e, corps):
    dx, dy = FICHES.get(e['type'], {}).get('decal', (0, 0))
    return '<g transform="translate(%g %g) rotate(%d)">%s</g>' % (e['x'] + dx, e['y'] + dy, -90 * e['rotation'], corps)


def bete(l, robe, tache, couchee, motif=None):
    """Vue du dessus, la tête à l'ouest (rotation 0), à l'échelle: l mètres du mufle à la queue."""
    k = l / 2.5
    s = '<g transform="scale(%g)" stroke="%s" stroke-width="0.09">' % (k, ENCRE)
    if couchee:
        s += '<ellipse cx="0.2" cy="0" rx="0.95" ry="0.62" fill="%s"/><path d="M-0.3,0.55 q0.4,0.35 0.8,0.05" fill="%s"/>' % (robe, robe)
    else:
        s += '<ellipse cx="0.2" cy="0" rx="0.95" ry="0.38" fill="%s"/>' % robe
    s += '<ellipse cx="-0.98" cy="0" rx="0.3" ry="0.17" fill="%s"/><path d="M-0.86,-0.17 l-0.05,-0.18 M-0.86,0.17 l-0.05,0.18 M1.12,0 l0.2,0.12" fill="none"/>' % robe
    marques = '<ellipse cx="0.05" cy="-0.12" rx="0.3" ry="0.2"/><ellipse cx="0.7" cy="0.1" rx="0.24" ry="0.2"/>'
    if motif == 'raie':
        marques = '<rect x="-0.6" y="-0.09" width="1.6" height="0.18" rx="0.09"/>'
    return s + '<g stroke="none" fill="%s">%s</g></g>' % (tache, marques)


def element(e):
    """Un élément de `ferme.json`, à sa place, dans son sens, à l'échelle: rien n'est placé ici à la main."""
    (w, h), _, _ = MF.modele(e['type'])
    c, ty = COUL[e['type']], e['type']
    trait = 'stroke="%s" stroke-width="0.12"' % ENCRE
    pave = '<rect x="%g" y="%g" width="%g" height="%g" rx="0.1" fill="%s" %s/>'
    if ty in BETES:
        s, l = '', 2.64 if h == 3 else 2.0 if ty != 'veau' else 1.5
        if e.get('piquet'):
            a = math.radians(90 * e['rotation'])
            nez = (e['x'] + math.sin(a) * l * 0.45, e['y'] + math.cos(a) * l * 0.45)
            s = '<path d="M%g,%g L%g,%g" stroke="#8A5A33" stroke-width="0.12"/><circle cx="%g" cy="%g" r="0.2" fill="#8A5A33"/>' % (*nez, *e['piquet'], *e['piquet'])
        # `bete` se dessine la tête à l'ouest: un quart de tour la met au sud.
        return s + tourne(dict(e, rotation=e['rotation'] + 1), bete(l, c, FICHES[ty]['tache'], FICHES[ty].get('couchee'), FICHES[ty].get('motif')))
    if ty == 'banc-de-ruches':
        s = pave % (-1.3, -0.3, 2.6, 0.6, '#8A5A33', trait)
        for x in (-0.9, 0, 0.9):
            s += '<g transform="translate(%g 0) rotate(135)"><rect x="-0.27" y="-0.27" width="0.54" height="0.54" fill="%s" %s/><path d="M0.27,0 h0.45" stroke="#C8412F" stroke-width="0.14"/></g>' % (x, c, trait)
        return tourne(e, s)
    if ty == 'meule-de-foin':
        return tourne(e, '<circle r="0.95" fill="%s" %s/><path d="M-0.5,0.8 a0.6,0.5 0 0 1 1,0" fill="#B98F2F" %s/>' % (c, trait, trait))
    if ty == 'meule-a-foin':
        return tourne(e, '<circle r="0.95" fill="%s" %s/><path d="M-0.55,0.1 l0.55,-0.55 l0.55,0.55 M-0.35,0.5 l0.35,-0.35 l0.35,0.35" fill="none" stroke="#8A6A1E" stroke-width="0.12"/>' % (c, trait))
    if ty == 'trefle':
        return tourne(e, ''.join('<circle cx="%g" cy="%g" r="0.24" fill="#4F8A3C"/>' % q for q in ((-0.28, 0.1), (0.28, 0.12), (0, -0.25))) + '<circle r="0.2" fill="%s"/><circle cx="0.32" cy="-0.22" r="0.14" fill="%s"/>' % (c, c))
    if ty == 'rang-de-poireaux':
        return tourne(e, ''.join('<circle cx="%g" r="0.19" fill="%s" stroke="%s" stroke-width="0.07"/>' % (x, c, ENCRE) for x in (-0.42, 0, 0.42)))
    if ty in ('feuilles-mortes', 'plumes-de-heron', 'pigeons-du-toit', 'coquelicots'):
        return tourne(e, ''.join('<circle cx="%g" cy="%g" r="0.15" fill="%s" stroke="%s" stroke-width="0.06"/>' % (*q, c, ENCRE) for q in ((-0.36, 0.1), (0.02, -0.28), (0.36, 0.05), (0, 0.28))))
    if ty == 'pommier-d-automne':
        return tourne(e, '<circle r="1.3" fill="%s" stroke="#4F7244" stroke-width="0.12"/>' % c + ''.join('<circle cx="%g" cy="%g" r="0.2" fill="#C8412F"/>' % q for q in ((-0.5, 0.3), (0.5, -0.2), (0.1, 0.7), (-0.2, -0.6))))
    if ty == 'carre-prete':
        return tourne(e, pave % (-3, -2, 6, 4, c, trait) + ''.join('<path d="M-2.6,%g h5.2" stroke="#8E3B5E" stroke-width="0.3" stroke-dasharray="0.5 0.5"/>' % y for y in (-1.2, 0, 1.2)))
    if ty == 'branches':
        return tourne(e, '<path d="M-0.55,0.2 L0.55,-0.15 M-0.4,-0.25 L0.45,0.3" stroke="%s" stroke-width="0.22"/>' % c)
    if ty == 'orniere':
        return tourne(e, '<path d="M-0.6,-0.15 h1.2 M-0.6,0.2 h1.2" stroke="%s" stroke-width="0.17"/>' % c)
    if ty == 'mare':
        return tourne(e, '<ellipse rx="0.5" ry="0.42" fill="%s" stroke="#3F5F6F" stroke-width="0.12"/>' % c)
    if ty == 'cloture-a-relier':
        return tourne(e, '<circle r="0.3" fill="%s"/><path d="M-0.45,0 h0.9" stroke="#E9C46A" stroke-width="0.16"/>' % c)
    if ty == 'bois-de-la-grange':
        return tourne(e, ''.join('<circle cx="%g" cy="%g" r="0.2" fill="%s" stroke="%s" stroke-width="0.07"/>' % (*q, c, ENCRE) for q in ((-0.3, 0.15), (0.1, 0.15), (-0.1, -0.18))))
    if ty == 'linge-de-margot':
        return tourne(e, '<path d="M-1.5,0 h3" stroke="%s" stroke-width="0.15"/>' % ENCRE + ''.join(pave % (x, -0.12, 0.8, 0.24, c, trait) for x in (-1.35, -0.4, 0.55)))
    if ty in ('noisetier', 'noisetier-en-haie', 'ronces-de-la-ferme'):
        s = ''.join('<circle cx="%g" cy="%g" r="0.5" fill="%s" stroke="#2F4A2A" stroke-width="0.1"/>' % (*q, c) for q in ((-0.35, 0.2), (0.35, 0.25), (0, -0.3)))
        return tourne(e, s + ('' if ty == 'noisetier-en-haie' else '<circle cx="-0.3" cy="0.15" r="0.14" fill="%s"/><circle cx="0.25" cy="-0.2" r="0.14" fill="%s"/>' % (('#D9A441',) * 2 if ty == 'noisetier' else ('#2B1B33',) * 2)))
    if ty == 'saule-tetard':
        return tourne(e, ''.join('<path d="M0,0 L%g,%g" stroke="%s" stroke-width="0.16"/>' % (1.1 * math.cos(k * math.pi / 6), 1.1 * math.sin(k * math.pi / 6), c) for k in range(12)) + '<circle r="0.42" fill="#6E5235" %s/>' % trait)
    if ty in ('tas-de-pierres', 'taupinieres'):
        return tourne(e, ''.join('<circle cx="%g" cy="%g" r="0.3" fill="%s" stroke="%s" stroke-width="0.08"/>' % (*q, c, ENCRE) for q in ((-0.28, 0.12), (0.28, 0.14), (0, -0.24))))
    if ty == 'tas-de-fumier':
        return tourne(e, '<path d="M-0.9,0.3 q0.1,-1.1 0.9,-1.1 q0.9,0 0.9,1 q-0.2,0.7 -0.9,0.7 q-0.8,0 -0.9,-0.6 z" fill="%s" %s/><path d="M-0.4,-0.2 h0.5 M0,0.2 h0.5" stroke="#D9B44A" stroke-width="0.14"/>' % (c, trait))
    if ty == 'herse':
        return tourne(e, '<path d="M-0.85,-0.8 v1.6 M-0.3,-0.8 v1.6 M0.3,-0.8 v1.6 M0.85,-0.8 v1.6 M-0.85,-0.6 h1.7 M-0.85,0.6 h1.7" stroke="%s" stroke-width="0.2"/>' % ENCRE)
    if ty == 'quai-aux-bidons':
        return tourne(e, pave % (-0.9, -0.45, 1.8, 0.9, '#8A5A33', trait) + ''.join('<circle cx="%g" r="0.24" fill="%s" stroke="%s" stroke-width="0.1"/>' % (x, c, ENCRE) for x in (-0.55, 0, 0.55)))
    if ty == 'nichoir-des-champs':
        return tourne(e, pave % (-0.28, -0.28, 0.56, 0.56, c, trait) + '<circle r="0.12" fill="%s"/>' % ENCRE)
    if ty == 'cloche-de-la-cour':
        return tourne(e, '<circle r="0.45" fill="%s" %s/><circle r="0.14" fill="%s"/>' % (c, trait, ENCRE))
    if ty == 'piquet-de-pature':
        return '<circle cx="%g" cy="%g" r="0.2" fill="#8A5A33"/><circle cx="%g" cy="%g" r="%g" fill="none" stroke="#8A5A33" stroke-width="0.09" stroke-dasharray="0.3 0.3"/>' % (e['x'], e['y'], e['x'], e['y'], FERME['corde'])
    if ty == 'seau':
        return tourne(e, '<circle r="0.22" fill="%s" %s/>' % (c, trait))
    if ty == 'rang-a-biner':
        return tourne(e, '<path d="M-0.4,0.2 q0.1,-0.6 0.4,-0.2 q0.2,-0.6 0.4,0.2 q0,0.3 -0.4,0.3 q-0.4,0 -0.4,-0.3 z" fill="%s" stroke="%s" stroke-width="0.1"/>' % (c, ENCRE))
    if ty == 'ruban-defait':
        return ''
    if ty == 'piquet-a-ruban':
        return tourne(e, '<circle r="0.3" fill="#8A5A33" %s/><path d="M0.2,-0.1 l0.9,-0.4 M0.2,0 l0.95,0.15" stroke="%s" stroke-width="0.25"/>' % (trait, c))
    if ty in ('cloture-de-pre', 'cloture', 'barriere-de-pre', 'barriere-ouverte', 'portillon-de-jardin'):
        large = {'cloture-de-pre': 0.3, 'cloture': 0.3, 'barriere-de-pre': 0.42, 'barriere-ouverte': 0.42, 'portillon-de-jardin': 0.5}[ty]
        tirets = ' stroke-dasharray="0.5 0.3"' if e.get('quand') == OUVERTE else ''
        return tourne(e, '<path d="M%g,0 h%g" stroke="%s" stroke-width="%g"%s/><circle cx="%g" r="0.24" fill="%s"/><circle cx="%g" r="0.24" fill="%s"/>' % (-w / 2, w, c, large, tirets, -w / 2, ENCRE, w / 2, ENCRE))
    if ty == 'etable-ouverte':
        s = '<rect x="%g" y="%g" width="%g" height="%g" fill="%s" fill-opacity="0.4" stroke="%s" stroke-width="0.2" stroke-dasharray="0.6 0.35"/>' % (-w / 2, -h / 2, w, h, c, ENCRE)
        return tourne(e, s) + ''.join('<circle cx="%g" cy="%g" r="0.16" fill="%s"/>' % (*q, ENCRE) for q in e['poteaux'])
    if ty == 'pompe':
        return tourne(e, pave % (-0.4, -0.15, 0.8, 0.6, '#8FB4C8', trait) + '<circle cy="-0.2" r="0.3" fill="%s" %s/>' % (c, trait))
    if ty == 'lanterne-de-quai':
        return tourne(e, '<circle r="1.1" fill="%s" fill-opacity="0.35"/><circle r="0.35" fill="%s" %s/>' % (c, c, trait))
    if ty in ('epouvantail-des-delmas', 'croix-de-chemin'):
        return tourne(e, '<circle r="0.45" fill="%s" %s/>' % (c, trait) + '<path d="M-0.5,0 h1 M0,-0.3 v0.6" stroke="%s" stroke-width="0.14"/>' % ENCRE)
    if ty == 'corde-a-linge':
        return tourne(e, '<path d="M-1.5,0 h3" stroke="%s" stroke-width="0.15"/>' % ENCRE + ''.join(pave % (x, -0.12, 0.8, 0.24, c, trait) for x in (-1.35, -0.4, 0.55)))
    l, p = {'banc-de-ferme': (1.9, 0.5), 'tabouret-de-ferme': (0.4, 0.4), 'abreuvoir-de-pierre': (0.96, 0.8),
            'panneau-du-rucher': (0.7, 0.2), 'ardoise-du-troupeau': (0.7, 0.2), 'table-a-manger': (1.4, 0.8), 'caisse-de-legumes': (0.63, 0.43)}.get(ty, (w, h))
    s = pave % (-l / 2, -p / 2, l, p, c, trait)
    if ty in ('banc-de-ferme', 'cabane-du-rucher', 'panneau-du-rucher', 'ardoise-du-troupeau'):
        s += '<path d="M0,%g v0.75 m-0.28,-0.3 l0.28,0.3 l0.28,-0.3" fill="none" stroke="%s" stroke-width="0.13"/>' % (p / 2, ENCRE)
    return tourne(e, s)


def cadre(x, y, large, profond, coul, larg, tirets):
    a, b, r = large / 2, profond / 2, math.sqrt(0.5)
    coins = [(x + (i * a + j * b) * r, y + (i * a - j * b) * r) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return '<polygon points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-dasharray="%s"/>' % (DP.pts(coins), coul, larg, tirets)


def tache(masque):
    s = []
    for y in range(VY, min(MV.H, VY + VH)):
        d = np.diff(np.concatenate([[0], masque[y, VX:VX + VW].astype(int), [0]]))
        s += ['M%d,%dh%dv1h-%dz' % (VX + a, y, b - a, b - a) for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0])]
    return '<path d="%s" fill="#C62828" fill-opacity="0.62"/>' % ''.join(s)


def existants():
    n = FERME['noyer']
    s = ['<circle cx="%g" cy="%g" r="2" fill="#6E9A5B" fill-opacity="0.55" stroke="#4F7244" stroke-width="0.12"/>' % tuple(a) for a in FERME['arbres_semes']]
    s.append('<circle cx="%g" cy="%g" r="%g" fill="#5E8F3E" fill-opacity="0.6" stroke="#4F7244" stroke-width="0.2"/><circle cx="%g" cy="%g" r="%g" fill="#6E5235"/>' % (n['x'], n['y'], n['houppier'], n['x'], n['y'], n['tronc']))
    for r in MV.PLAN['reperes']:
        if r['nature'] == 'pigeonnier':
            s.append('<rect x="%g" y="%g" width="3" height="3" fill="#B86B4F" stroke="#5A4632" stroke-width="0.35"/>' % (r['x'] - 1.5, r['y'] - 1.5))
    for o in MV.CARTE['objects']:
        if (o.get('when') and o['id'] != 'ardoise-ferme') or not (VX < o['x'] < VX + VW and 139 < o['y'] < 207) or o['type'] in ('obstacle-de-verrou', 'gros-chene'):
            continue
        (w, h), _, _ = MF.modele(o['type'])
        if o['rotation'] % 2:
            w, h = h, w
        s.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#6B625A" fill-opacity="0.5" stroke="#FFFDF5" stroke-width="0.06"/>' % (o['x'] - w / 2, o['y'] - h / 2, w, h))
    return s


def principal(T):
    o = DP.fond(0.6, noms_bat=False, sans_poi=True, zones_teinte=False)
    o = ['<rect x="%d" y="%d" width="%d" height="%d" fill="#B9CC86"/>' % (VX, VY, VW, VH)] + [x for x in o if 'fill="#A7B38F"' not in x and 'fill="#B7CC8E"' not in x and 'polygon points' not in x[:15]]
    o += ['<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.04" opacity="0.3"/>' % (x, VY, x, VY + VH, ENCRE) for x in range(130, 337, 10)]
    o += ['<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.04" opacity="0.3"/>' % (VX, y, VX + VW, y, ENCRE) for y in range(140, 207, 10)]
    # Les bords de la ferme sont une orée d'arbres dans le jeu, pas une haie: on la dessine telle qu'on la voit.
    o = [x for x in o if not any(k in x for k in ('x1="334" y1="153"', 'x1="334" y1="204"', 'x1="130" y1="204"'))]
    bord = [(x, 205.5) for x in range(128, 338, 4)] + [(128.6, y) for y in range(150, 205, 4)] + [(335.6, y) for y in range(156, 205, 4)]
    o += ['<circle cx="%g" cy="%g" r="%g" fill="#5C8A4E" fill-opacity="0.8" stroke="#3F6437" stroke-width="0.15"/>' % (x + (k * 7 % 5 - 2) * 0.35, y + (k * 5 % 4 - 1.5) * 0.4, 1.7 + (k * 3 % 4) * 0.25) for k, (x, y) in enumerate(bord)]
    o += existants()
    o += ['<polyline points="%s" fill="none" stroke="#7A4A2B" stroke-width="0.35" stroke-dasharray="1.1 0.8"/>' % DP.pts(j['points']) for j in FERME['trajets']]
    o += [cadre(c['x'], c['y'], 18, 13.2, '#1F3A8A', 0.26, '1.1 0.6') for c in FERME['cadres'] if c['tranche'] <= T]
    fonds = ('etable-ouverte', 'cloture-de-pre', 'cloture', 'lanterne-de-quai')
    v = FERME['vol']
    for q in FERME['elements']:
        if T > 1 and q['id'] in v['depuis']:
            n = v['longueur'] * math.sqrt(0.5)
            o.append('<path d="M%g,%g l%g,%g" stroke="#F2B632" stroke-opacity="0.35" stroke-width="%g"/>' % (q['x'], q['y'], n, n, 2 * v['demi_largeur']))
    for z in FERME['zones_insectes'] if T > 1 else []:
        a = z['area']
        o.append('<rect x="%g" y="%g" width="%g" height="%g" rx="1" fill="#FFFFFF" fill-opacity="0.13" stroke="#FFFDF5" stroke-width="0.18" stroke-dasharray="0.25 0.45"/>' % (a['x'], a['y'], a['w'], a['h']) + t(a['x'] + a['w'] / 2, a['y'] + a['h'] + 1, 'insectes', 0.85, '#5B4A1E'))
    tous = MF.elements(T)
    for e in sorted(tous, key=lambda e: e['type'] not in fonds):
        pale = e.get('quand') in (NUIT, 'veau-ne', 'grelot-grand')
        o.append('<g opacity="0.5">%s</g>' % element(e) if pale else element(e))
        if e['tranche'] == T > 2:
            o.append('<circle cx="%g" cy="%g" r="1.2" fill="none" stroke="#C2571A" stroke-width="0.16" stroke-dasharray="0.4 0.3"/>' % (e['x'], e['y']) + t(e['x'] + 1.5, e['y'] + 0.4, 'tranche %d' % T, 0.9, '#C2571A', True, 'start'))
    if T > 2:
        q = FERME['tenue']
        o.append('<circle cx="%g" cy="%g" r="0.4" fill="#C2571A" stroke="#FFFDF5" stroke-width="0.14"/>' % (q['x'], q['y']) + t(q['x'] + 0.8, q['y'] - 0.3, 'qui tient', 0.9, '#C2571A', True, 'start'))
    for h in FERME['habitants']:
        o.append('<circle cx="%g" cy="%g" r="0.45" fill="#8E3B8E" stroke="#FFFDF5" stroke-width="0.14"/>' % (h['x'], h['y']) + t(h['x'], h['y'] - 0.75, h['qui'], 0.95, '#6A2A6A', True))
    o += [t(c['ex'], c['ey'], c['nom'], 1.25, '#1F3A8A', True) for c in FERME['cadres'] if c['tranche'] <= T]
    o += [t(e['x'], e['y'], e['texte'], e['taille'], '#FFFFFF' if 'Aubrune' in e['texte'] else ENCRE, e['taille'] > 1.4, halo='Aubrune' not in e['texte']) for e in FERME['etiquettes']]
    for i, l in enumerate(FERME['lieux']):
        if l['tranche'] > T:
            continue
        o.append('<circle cx="%g" cy="%g" r="1.35" fill="#FFFDF5" stroke="#9B2F1E" stroke-width="0.28"/>' % (l['x'], l['y']) + t(l['x'], l['y'] + 0.6, i + 1, 1.65, '#9B2F1E', True, halo=False))
    o += [t(x, VY + 1.4, 'x %d' % x, 0.95) for x in range(140, 337, 20)] + [t(VX + 0.4, y + 0.3, 'y %d' % y, 0.95, ancre='start') for y in range(140, 207, 10)]
    return o


def milliers(n):
    return format(n, ',').replace(',', ' ')


def legende(x, y, T):
    o, exemples = [], [('duchesse', 'Duchesse'), ('reglisse', 'Réglisse'), ('biscotte', 'Biscotte'), ('lune', 'Lune'), ('comtesse', 'Comtesse'),
                       ('noisette', 'génisse, 2 m'), ('banc-de-ruches', 'banc de trois ruches'), ('meule-a-foin', 'meule: prendre du foin'), ('trefle', 'trèfle à cueillir'), ('noisetier', 'noisetier'),
                       ('ronces-de-la-ferme', 'ronces'), ('saule-tetard', 'saule'), ('rang-de-poireaux', 'poireaux'), ('feuilles-mortes', 'feuilles à fouiller'), ('nichoir-des-champs', 'nichoir à garnir'),
                       ('tas-de-fumier', 'tas de fumier'), ('orniere', 'ornière à combler'), ('quai-aux-bidons', 'quai aux bidons'), ('piquet-a-ruban', 'piquet au ruban'), ('banc-de-ferme', "banc et ce qu'il regarde")]
    la = {e['type'] for e in MF.elements(T)}
    for i, (ty, nom) in enumerate(x_ for x_ in exemples if x_[0] in la):
        cx, cy = x + (i % 5) * 232, y + (i // 5) * 36
        o.append('<g transform="translate(%g %g) scale(%g)">%s</g>' % (cx, cy, 11, element(dict(type=ty, x=0, y=0, rotation=3 if ty in BETES else 0))))
        o.append(t(cx + 24, cy + 5, nom, 14.5, ancre='start', halo=False))
    return o


SAISON = 'spring'
VIGNETTES = {1: [(0, MF.MIDI, "Aujourd'hui, midi, printemps"), (1, MF.MIDI, 'Tranche 1, midi, printemps')],
             3: [(0, MF.MIDI, "Aujourd'hui, midi, printemps"), (1, MF.MIDI, 'Tranche 1, midi, printemps'), (3, MF.MIDI, 'Tranches 1 à 3, midi, printemps')]}
TITRES = {1: "La ferme d'Aubrune, tranche 1 « le lait »: un midi d'été", 3: "La ferme d'Aubrune, les trois tranches: un midi d'été"}


def planche(T, garde={}):
    mes = [garde.setdefault((v, m), MF.mesurer(v, m)) for v, m, _ in VIGNETTES[T]]
    hp = VH * E
    o = ['<rect width="100%" height="100%" fill="#FFFDF5"/>', t(20, 36, TITRES[T] + ' (plan, version 8, complétée)', 27, gras=True, ancre='start', halo=False),
         '<path d="M2270,42 L2270,12 M2270,6 l-7,13 h14 Z" stroke="%s" stroke-width="2.5" fill="%s"/>' % (ENCRE, ENCRE), t(2284, 36, 'N', 16, gras=True, ancre='start', halo=False),
         '<rect x="1980" y="28" width="%g" height="8" fill="%s"/>' % (20 * E, ENCRE) + t(1970, 38, '20 m', 15, ancre='end', halo=False),
         '<svg x="20" y="52" width="%g" height="%g" viewBox="%d %d %d %d">' % (W - 40, hp, VX, VY, VW, VH)] + principal(T) + ['</svg>']
    y = 52 + hp + 38
    o += legende(40, y, T)
    o += [cadre(1235, y + 3, 40, 29, '#1F3A8A', 2.5, '8 5'), t(1270, y + 5, "un écran du jeu (18 m sur 13 m)", 14.5, ancre='start', halo=False),
          '<path d="M1205,%g h55" stroke="#7A4A2B" stroke-width="4" stroke-dasharray="12 8"/>' % (y + 38), t(1270, y + 42, 'le trajet des laitières, matin et soir', 14.5, ancre='start', halo=False),
          '<rect x="1590" y="%g" width="16" height="16" fill="#6B625A" fill-opacity="0.5"/>' % (y - 8), t(1616, y + 5, 'déjà en place', 14.5, ancre='start', halo=False),
          '<circle cx="1598" cy="%g" r="10" fill="#6E9A5B" fill-opacity="0.6" stroke="#4F7244"/>' % (y + 37), t(1616, y + 42, 'arbre semé par le jeu (relevé sur le rendu)', 14.5, ancre='start', halo=False),
          '<circle cx="1998" cy="%g" r="7" fill="#8E3B8E"/>' % y, t(2014, y + 5, "un habitant, à l'un de ses postes", 14.5, ancre='start', halo=False),
          '<path d="M1980,%g h38" stroke="#8A5A33" stroke-width="6" stroke-dasharray="7 4"/>' % (y + 37), t(2030, y + 42, 'la barrière ouverte, au passage des bêtes', 14.5, ancre='start', halo=False)]
    o += ['<circle cx="1254" cy="%g" r="11" fill="none" stroke="#C2571A" stroke-width="2.4" stroke-dasharray="6 4"/>' % (y + 74), t(1270, y + 79, "en pâle: la nuit (étable) ou un printemps (le veau)" + ("; en orange, ce que la tranche 3 ajoute" if T > 2 else ""), 14.5, ancre='start', halo=False)]
    y += 160
    bas = y
    for k_, (i, l) in enumerate((i, l) for i, l in enumerate(FERME['lieux']) if l['tranche'] <= T):
        cx, cy = 40 + (k_ % 4) * 588, y + (k_ // 4) * 98
        o.append('<circle cx="%g" cy="%g" r="13" fill="#FFFDF5" stroke="#9B2F1E" stroke-width="2.6"/>' % (cx + 4, cy - 5) + t(cx + 4, cy + 1, i + 1, 15.5, '#9B2F1E', True, halo=False))
        o.append(t(cx + 26, cy, l['nom'], 16.5, gras=True, ancre='start', halo=False))
        for k, s in enumerate(textwrap.wrap(l['dit'], 60)):
            o.append(t(cx + 26, cy + 21 + k * 19, s, 14.5, ancre='start', halo=False))
        bas = cy + 94
    n = len(VIGNETTES[T])
    vw = min(780, (W - 40 - (n - 1) * 20) / n)
    vh = vw * VH / VW
    leger = DP.fond(0.6, noms_bat=False, sans_poi=True, attenue=True)
    for i, ((v, minute, nom), (r, cartes)) in enumerate(zip(VIGNETTES[T], mes)):
        x, faire, voir = 20 + i * (vw + 20), r[SAISON]['rien_a_faire'], r[SAISON]['rien_a_voir_ni_a_faire']
        o.append(t(x + 2, bas + 22, nom, 18, gras=True, ancre='start', halo=False))
        o.append('<svg x="%g" y="%g" width="%g" height="%g" viewBox="%d %d %d %d">' % (x, bas + 32, vw, vh, VX, VY, VW, VH))
        o += leger + [tache(cartes[SAISON])]
        o += ['<circle cx="%g" cy="%g" r="1" fill="#1F3A8A"/>' % tuple(p) for p in MF.buts(v, SAISON, minute) if VX < p[0] < VX + VW and p[1] > 139]
        o.append('</svg>')
        yy = bas + 32 + vh + 24
        o.append(t(x + 2, yy, 'Le vrai vide (en rouge): %s %% des écrans' % str(faire['vrai']).replace('.', ','), 16, '#9B2F1E', True, 'start', False))
        o.append(t(x + 2, yy + 20, '%s %% si les gestes posés trois fois et plus comptent' % str(faire['avec_repetes']).replace('.', ','), 14.5, '#9B2F1E', False, 'start', False))
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#C9BFA9" stroke-width="1.5"/>' % (x + 2, yy + 31, x + vw - 60, yy + 31))
        o.append(t(x + 2, yy + 52, 'Rien à voir ni à faire (hors dessin): %s %%' % str(voir['part']).replace('.', ','), 16, ENCRE, True, 'start', False))
        o.append(t(x + 2, yy + 72, "d'un seul tenant, au plus %s m²" % milliers(voir['plus_grand_vide'][0]), 14.5, ENCRE, False, 'start', False))
    haut = bas + 32 + vh + 24 + 72 + 46
    o.append(t(20, haut - 14, "Le vrai vide: écran de 14 m sur 10 m sans aucun geste, une fois retirés le fourrage, les sièges, ce qui se lit, ce qui met deux jours à revenir et tout geste posé trois fois ou plus. « Rien à voir ni à faire »: écran du jeu, 18 m sur 13 m. Points bleus: ce qui compte. Ni habitants, ni pêche, ni insectes.", 15, ancre='start', halo=False))
    return ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W, haut, W, haut)] + o + ['</svg>']


if __name__ == '__main__':
    for T, nom in ((1, 'plan-t1'), (3, 'plan')):
        svg, png = os.path.join(ICI, nom + '.svg'), os.path.join(ICI, nom + '.png')
        with open(svg, 'w', encoding='utf-8', newline='\n') as f:
            f.write('\n'.join(planche(T)) + '\n')
        subprocess.run(['rsvg-convert', svg, '-o', png], check=True)
        subprocess.run(['convert', png, '-strip', '-colors', '256', 'PNG8:' + png], check=True)
