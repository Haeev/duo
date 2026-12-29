#!/usr/bin/env python3
"""Dessine plan.svg et plan.png: la ferme d'Aubrune remplie, vue du dessus, à l'échelle.

Usage: python3 -I dessiner_ferme.py     (une dizaine de secondes; ne pas retoucher le SVG à la main)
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
# Type: (couleur, forme)
STYLE = {'vache-au-pre': '#FFFFFF', 'genisse': '#E8C9A0', 'vache': '#FFFFFF', 'banc-de-ruches': '#F2B632', 'meule-de-foin': '#E3B94F',
         'rang-a-biner': '#5E8F3E', 'piquet-a-ruban': '#C8412F', 'cloture-de-pre': '#5A4632', 'barriere-de-pre': '#5A4632',
         'etable-ouverte': '#B86B4F', 'pompe': '#3F6F8F', 'abreuvoir-de-pierre': '#8FB4C8', 'banc-de-ferme': '#8A5A33',
         'tabouret-de-ferme': '#8A5A33', 'cabane-a-outils': '#8E6E53', 'buisson': '#4F7244', 'charrette-a-foin': '#B07A3C',
         'charrue': '#6B625A', 'balancoire': '#8A5A33', 'croix-de-chemin': '#A9A39A', 'epouvantail': '#A65B2A'}
LIEUX = [
    ('pre-des-laitieres', 'Le pré des laitières', (134, 190), "Quatre vaches, dehors de 8 h à 18 h 30. Fermé: haie à l'ouest et au sud, rivière au nord, clôture à l'est."),
    ('abreuvoir-du-pre', "La pompe et l'auge", (158.5, 146.5), "À 8 m de la rivière, l'eau est juste sous l'herbe: on pompe, elles boivent."),
    ('barriere-et-cloture', 'La barrière du pré', (158, 170.5), "En face de l'étable: 45 m de marche pour les bêtes, matin et soir."),
    ('etable', "L'étable ouverte", (194.5, 173), "Contre le pignon sud de la grange: abri du nord, foin à côté, logis à 25 m. Traite à 7 h et à 19 h."),
    ('pre-aux-foins', 'Le pré aux foins', (169.5, 167.5), "Entre le chemin et la grange: le foin attend là où on le rentre. Léon y saute le matin."),
    ('gros-noyer', 'Le Gros Noyer', (166.5, 191), "Une balançoire côté chemin, un banc à l'ombre côté bêtes."),
    ('vieille-route', 'La croix de chemin', (190, 197.5), "La vieille route continuait ici. Le banc de Martial est en face."),
    ('cour', 'La cour', (209.5, 160.2), "On y voit la grange, l'étal de Margot et qui arrive du gué."),
    ('champs', 'Les champs de Paulin', (247.5, 172), "Douze touffes à biner dans les rangs, l'épouvantail au centre, la charrue au bout des sillons."),
    ('chemin-des-champs', 'La rive et le regain', (262, 150), "Le chemin fait 120 m: des étapes, face à l'eau."),
    ('rucher', 'Le rucher', (277.5, 177), "Six ruches vers le sud-est, dos au vent d'ouest, à 15 m du chemin, au bord du pré en fleurs."),
    ('pre-bas', 'Le pré bas', (304, 176.5), "Quatre génisses au piquet, loin de l'étable: on ne les trait pas. Le reste est fauché."),
]
CADRES = [(150, 168, 'le pré'), (189, 178.5, "l'étable"), (237, 176, 'le labour'), (277, 178, 'le rucher'), (306, 172, 'le pré bas'), (247, 150, 'la rive')]


def esc(s):
    return str(s).replace('&', '&amp;').replace('<', '&lt;')


def t(x, y, s, k, coul=ENCRE, gras=False, ancre='middle', halo=True):
    h = ' paint-order="stroke" stroke="#FFFDF5" stroke-width="%g" stroke-linejoin="round"' % (k * 0.28) if halo else ''
    return '<text x="%g" y="%g" %s font-size="%g" text-anchor="%s" fill="%s"%s%s>%s</text>' % (x, y, FONTE, k, ancre, coul, ' font-weight="bold"' if gras else '', h, esc(s))


def tourne(e, corps):
    return '<g transform="translate(%g %g) rotate(%d)">%s</g>' % (e['x'], e['y'], -90 * e['rotation'], corps)


def vache(l, robe, tache, piquet):
    """Vue du dessus, la tête à l'ouest (rotation 0), à l'échelle: l mètres du mufle à la queue."""
    k = l / 2.5
    s = '<g transform="scale(%g)" stroke="%s" stroke-width="0.09">' % (k, ENCRE)
    s += '<ellipse cx="0.2" cy="0" rx="0.95" ry="0.38" fill="%s"/><ellipse cx="-0.98" cy="0" rx="0.3" ry="0.17" fill="%s"/>' % (robe, robe)
    s += '<path d="M-0.86,-0.17 l-0.05,-0.18 M-0.86,0.17 l-0.05,0.18 M1.12,0 l0.2,0.12" fill="none"/><g stroke="none" fill="%s"><ellipse cx="0.05" cy="-0.12" rx="0.3" ry="0.2"/><ellipse cx="0.7" cy="0.1" rx="0.24" ry="0.2"/></g></g>' % tache
    if piquet:
        s += '<path d="M%g,0 q-0.5,0.8 -1.2,0.7" fill="none" stroke="#8A5A33" stroke-width="0.09"/><circle cx="%g" cy="0.7" r="0.14" fill="#8A5A33"/>' % (-1.25 * k, -1.25 * k - 1.2)
    return s


def element(e):
    (w, h), _, _, _ = MF.modele(e['type'])
    c, ty = STYLE[e['type']], e['type']
    trait = 'stroke="%s" stroke-width="0.12"' % ENCRE
    boite = '<rect x="%g" y="%g" width="%g" height="%g" rx="0.1" fill="%s" %s/>'
    if ty in ('vache-au-pre', 'vache'):
        return tourne(e, vache(2.5, '#FFFFFF', '#7A4A2B', False))
    if ty == 'genisse':
        return tourne(e, vache(2.0, '#C98A55', '#FFFFFF', True))
    if ty == 'banc-de-ruches':
        s = boite % (-1.3, -0.3, 2.6, 0.6, '#8A5A33', trait)
        for x in (-0.9, 0, 0.9):
            s += '<g transform="translate(%g 0) rotate(135)"><rect x="-0.27" y="-0.27" width="0.54" height="0.54" fill="%s" %s/><path d="M0.27,0 h0.35" stroke="#C8412F" stroke-width="0.12"/></g>' % (x, c, trait)
        return tourne(e, s)
    if ty == 'meule-de-foin':
        return tourne(e, '<circle r="0.95" fill="%s" %s/><path d="M-0.5,0.8 a0.6,0.5 0 0 1 1,0" fill="#B98F2F" %s/>' % (c, trait, trait))
    if ty == 'rang-a-biner':
        return tourne(e, '<path d="M-0.4,0.2 q0.1,-0.6 0.4,-0.2 q0.2,-0.6 0.4,0.2 q0,0.3 -0.4,0.3 q-0.4,0 -0.4,-0.3 z" fill="%s" stroke="%s" stroke-width="0.1"/>' % (c, ENCRE))
    if ty == 'piquet-a-ruban':
        return tourne(e, '<circle r="0.28" fill="#8A5A33" %s/><path d="M0.2,-0.1 l0.8,-0.35 M0.2,0 l0.85,0.15" stroke="%s" stroke-width="0.22"/>' % (trait, c))
    if ty == 'cloture-de-pre':
        return tourne(e, '<path d="M-2.5,0 h5" stroke="%s" stroke-width="0.3"/>' % c + ''.join('<circle cx="%g" r="0.24" fill="%s"/>' % (x, c) for x in (-2.5, 0, 2.5)))
    if ty == 'barriere-de-pre':
        return '<path d="M161.5,167.9 L158.1,167.3 M161.5,167.9 L158.1,166.9" stroke="#8A5A33" stroke-width="0.25"/>'
    if ty == 'etable-ouverte':
        s = '<rect x="-3.5" y="-2" width="7" height="4" fill="%s" fill-opacity="0.45" stroke="%s" stroke-width="0.2" stroke-dasharray="0.6 0.35"/>' % (c, ENCRE)
        return tourne(e, s + ''.join('<circle cx="%g" cy="1.8" r="0.16" fill="%s"/>' % (x, ENCRE) for x in (-3.3, 0, 3.3)))
    if ty in ('pompe', 'buisson', 'epouvantail', 'croix-de-chemin'):
        return tourne(e, '<circle r="%g" fill="%s" %s/>' % (0.45, c, trait) + ('<path d="M-0.5,0 h1 M0,-0.3 v0.6" stroke="%s" stroke-width="0.14"/>' % ENCRE if ty in ('epouvantail', 'croix-de-chemin') else ''))
    if ty == 'balancoire':
        return tourne(e, '<path d="M-3.2,-0.4 H0.9" stroke="#6E5235" stroke-width="0.35"/><rect x="-0.3" y="-0.2" width="0.6" height="0.35" fill="%s" %s/>' % (c, trait))
    l, p = {'charrette-a-foin': (3.6, 1.8), 'charrue': (2.6, 0.8), 'banc-de-ferme': (1.9, 0.5), 'tabouret-de-ferme': (0.4, 0.4), 'abreuvoir-de-pierre': (0.96, 0.8)}.get(ty, (w, h))
    s = boite % (-l / 2, -p / 2, l, p, c, trait)
    if ty in ('banc-de-ferme', 'cabane-a-outils'):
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
    s = ['<circle cx="%g" cy="%g" r="2" fill="#6E9A5B" fill-opacity="0.55" stroke="#4F7244" stroke-width="0.12"/>' % tuple(a) for a in FERME['arbres_semes']]
    s.append('<circle cx="161" cy="187" r="3.3" fill="#5E8F3E" fill-opacity="0.6" stroke="#4F7244" stroke-width="0.2"/><circle cx="161" cy="187" r="0.7" fill="#6E5235"/>')
    for o in MV.CARTE['objects']:
        if o.get('when') or not (VX < o['x'] < VX + VW and 139 < o['y'] < 207) or o['type'] in ('obstacle-de-verrou', 'gros-chene'):
            continue
        (w, h), _, _, _ = MF.modele(o['type'])
        if o['rotation'] % 2:
            w, h = h, w
        s.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#6B625A" fill-opacity="0.5" stroke="#FFFDF5" stroke-width="0.06"/>' % (o['x'] - w / 2, o['y'] - h / 2, w, h))
    return s


def principal():
    o = DP.fond(0.6, noms_bat=False, sans_poi=True, zones_teinte=False)
    o = ['<rect x="%d" y="%d" width="%d" height="%d" fill="#B9CC86"/>' % (VX, VY, VW, VH)] + [x for x in o if 'fill="#A7B38F"' not in x and 'fill="#B7CC8E"' not in x and 'polygon points' not in x[:15]]
    o += ['<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.04" opacity="0.3"/>' % (x, VY, x, VY + VH, ENCRE) for x in range(130, 337, 10)]
    o += ['<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.04" opacity="0.3"/>' % (VX, y, VX + VW, y, ENCRE) for y in range(140, 207, 10)]
    o += existants()
    # le chemin des bêtes, de l'étable à la barrière
    o.append('<path d="M188.5,178 L188.5,182.7 L168.5,181.3 L166,169.5 L160,169.5" fill="none" stroke="#7A4A2B" stroke-width="0.35" stroke-dasharray="1.1 0.8"/>')
    o += [cadre(x, y, 18, 13.2, '#1F3A8A', 0.26, '1.1 0.6') for x, y, _ in CADRES]
    ordre = sorted(FERME['elements'], key=lambda e: e['type'] not in ('etable-ouverte', 'cloture-de-pre'))
    o += [element(e) for e in ordre]
    o += [t(192.4, 180.2, nom, 1.25, '#1F3A8A', True) if nom == "l'étable" else t(x, y - 9.6 if y > 152 else y + 10.6, nom, 1.25, '#1F3A8A', True) for x, y, nom in CADRES]
    o += [t(188, 167.4, 'grange', 1.5, gras=True), t(204.5, 150.6, 'logis', 1.5, gras=True), t(196, 152.8 + 4, 'cour', 1.3), t(222, 140.6 - 3.2, "l'Aubrune", 1.8, '#FFFFFF', True, halo=False),
          t(182.5, 144.8, 'le gué', 1.2), t(310, 145.6, 'passerelle', 1.2), t(216, 155.8, 'potager', 1.1), t(196.4, 187.9, "pompe de la ferme", 1.1)]
    for i, (_, nom, (x, y), _) in enumerate(LIEUX):
        o.append('<circle cx="%g" cy="%g" r="1.35" fill="#FFFDF5" stroke="#9B2F1E" stroke-width="0.28"/>' % (x, y) + t(x, y + 0.6, i + 1, 1.65, '#9B2F1E', True, halo=False))
    o += [t(x, VY + 1.4, 'x %d' % x, 0.95) for x in range(140, 337, 20)] + [t(VX + 0.4, y + 0.3, 'y %d' % y, 0.95, ancre='start') for y in range(140, 207, 10)]
    return o


def legende(x, y):
    o, exemples = [], [('vache-au-pre', 'vache laitière, 2,5 m'), ('genisse', 'génisse au piquet, 2 m'), ('banc-de-ruches', 'banc de trois ruches'), ('meule-de-foin', "meule de foin (s'asseoir)"),
                       ('piquet-a-ruban', 'piquet au ruban rouge'), ('rang-a-biner', 'herbes à biner'), ('banc-de-ferme', 'banc, flèche: on regarde'), ('pompe', 'pompe')]
    for i, (ty, nom) in enumerate(exemples):
        cx, cy = x + (i % 4) * 285, y + (i // 4) * 36
        o.append('<g transform="translate(%g %g) scale(%g)">%s</g>' % (cx, cy, 11, element(dict(type=ty, x=0, y=0, rotation=0))))
        o.append(t(cx + 24, cy + 5, nom, 14.5, ancre='start', halo=False))
    return o


def planche():
    mesures = {v: MF.mesurer(v) for v in ('avant', 'petite', 'pleine')}
    hp = VH * E
    o = ['<rect width="100%" height="100%" fill="#FFFDF5"/>', t(20, 36, "La ferme d'Aubrune remplie: des vaches au pré, du miel au rucher (version pleine)", 27, gras=True, ancre='start', halo=False),
         '<path d="M2270,42 L2270,12 M2270,6 l-7,13 h14 Z" stroke="%s" stroke-width="2.5" fill="%s"/>' % (ENCRE, ENCRE), t(2284, 36, 'N', 16, gras=True, ancre='start', halo=False),
         '<rect x="2040" y="28" width="%g" height="8" fill="%s"/>' % (20 * E, ENCRE) + t(2040 - 10, 38, '20 m', 15, ancre='end', halo=False),
         '<svg x="20" y="52" width="%g" height="%g" viewBox="%d %d %d %d">' % (W - 40, hp, VX, VY, VW, VH)] + principal() + ['</svg>']
    y = 52 + hp + 38
    o += legende(40, y)
    o += [cadre(1235, y + 3, 40, 29, '#1F3A8A', 2.5, '8 5'), t(1270, y + 5, "un écran du jeu (18 m sur 13 m)", 14.5, ancre='start', halo=False),
          '<path d="M1205,%g h55" stroke="#7A4A2B" stroke-width="4" stroke-dasharray="12 8"/>' % (y + 38), t(1270, y + 42, 'le trajet des bêtes, matin et soir', 14.5, ancre='start', halo=False),
          '<rect x="1590" y="%g" width="16" height="16" fill="#6B625A" fill-opacity="0.5"/>' % (y - 8), t(1616, y + 5, 'déjà en place', 14.5, ancre='start', halo=False),
          '<circle cx="1598" cy="%g" r="10" fill="#6E9A5B" fill-opacity="0.6" stroke="#4F7244"/>' % (y + 37), t(1616, y + 42, 'arbre semé par le jeu (relevé sur le rendu)', 14.5, ancre='start', halo=False)]
    y += 86
    bas = y
    for i, (_, nom, _, dit) in enumerate(LIEUX):
        cx, cy = 40 + (i % 4) * 588, y + (i // 4) * 98
        o.append('<circle cx="%g" cy="%g" r="13" fill="#FFFDF5" stroke="#9B2F1E" stroke-width="2.6"/>' % (cx + 4, cy - 5) + t(cx + 4, cy + 1, i + 1, 15.5, '#9B2F1E', True, halo=False))
        o.append(t(cx + 26, cy, nom, 16.5, gras=True, ancre='start', halo=False))
        for j, l in enumerate(textwrap.wrap(dit, 60)):
            o.append(t(cx + 26, cy + 21 + j * 19, l, 14.5, ancre='start', halo=False))
        bas = cy + 90
    vw = (W - 40 - 2 * 24) / 3
    vh = vw * VH / VW
    leger = DP.fond(0.6, noms_bat=False, sans_poi=True, attenue=True)
    noms = {'avant': "Aujourd'hui", 'petite': 'Version de 3 000 octets', 'pleine': 'Version pleine'}
    for i, v in enumerate(('avant', 'petite', 'pleine')):
        r, cartes, _ = mesures[v]
        x = 20 + i * (vw + 24)
        o.append(t(x + 2, bas + 24, '%s, hiver: %s %% des écrans sans rien à faire' % (noms[v], str(r['rien_a_faire']['winter']['toute la ferme']).replace('.', ',')), 17.5, gras=True, ancre='start', halo=False))
        o.append('<svg x="%g" y="%g" width="%g" height="%g" viewBox="%d %d %d %d">' % (x, bas + 36, vw, vh, VX, VY, VW, VH))
        o += leger + [tache(cartes['winter'])]
        o += ['<circle cx="%g" cy="%g" r="0.9" fill="#1F3A8A"/>' % tuple(p) for p in MF.buts(v, 'winter') if VX < p[0] < VX + VW and p[1] > 139]
        o.append('</svg>')
        o.append(t(x + 2, bas + 36 + vh + 23, 'Plus grande surface sans rien à voir ni à faire: %s m²' % format(r['rien_a_voir']['winter']['plus_grande_surface'][0], ',').replace(',', ' '), 17.5, gras=True, ancre='start', halo=False))
    haut = bas + 36 + vh + 76
    o.append(t(20, haut - 14, "En rouge: les places d'où un cadre de 14 m sur 10 m (mesure de l'essai QC01) ne montre rien à faire. Points bleus: ce qui se fait. La surface se mesure à l'écran du jeu (18 m sur 13 m). Ni habitants, ni pêche, ni insectes.", 15, ancre='start', halo=False))
    return ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W, haut, W, haut)] + o + ['</svg>']


if __name__ == '__main__':
    svg, png = os.path.join(ICI, 'plan.svg'), os.path.join(ICI, 'plan.png')
    with open(svg, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(planche()) + '\n')
    subprocess.run(['rsvg-convert', svg, '-o', png], check=True)
    subprocess.run(['convert', png, '-strip', '-colors', '256', 'PNG8:' + png], check=True)
