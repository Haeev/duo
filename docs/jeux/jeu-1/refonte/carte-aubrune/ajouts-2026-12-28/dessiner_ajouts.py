#!/usr/bin/env python3
"""Dessine les planches des ajouts proposés à Aubrune (plan vu du dessus, à l'échelle), sur le fond du plan actuel.

Usage: python3 -I dessiner_ajouts.py     (une vingtaine de secondes)
Sources: `ajouts.json` (la proposition), `plan.json` et `carte.json` du lieu (l'existant), `mesurer_vides.py`
(les vides avant et après). Le fond est celui de `../dessiner_plan.py`. Ne pas retoucher les SVG ni les PNG.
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
MV = module('mesurer_vides', os.path.join(ICI, 'mesurer_vides.py'))
AJ = MV.AJOUTS
NEUF, LIVRE, DEJA = '#D9622B', '#2F7F86', '#6B625A'
CONTOUR = {'haie': '#4F7244', 'talus': '#8C6A45', 'bois': '#3F6453', 'blé': '#D9B44A'}
PLAN_W, PANNEAU = 1240, 700
FONTE = 'font-family="DejaVu Sans"'


def esc(s):
    return DP.esc(str(s))


def etiquette(x, y, s, t, coul='#2E2A26', gras=False):
    return DP.texte(x, y, s, t, coul=coul, gras=gras)


def boite(m, t):
    """L'emprise à l'échelle, et la flèche de la façade (0 sud, 1 est, 2 nord, 3 ouest)."""
    c = NEUF if m['neuf'] else LIVRE
    x, y, w, h = m['x'], m['y'], m['w'], m['h']
    rond = m['type'] in ('balle-de-foin', 'frene', 'pommier-d-automne', 'coquelicots', 'ronces', 'poteau-telegraphique', 'tonneau', 'point-de-fouille')
    s = ['<%s fill="%s" fill-opacity="0.85" stroke="#2E2A26" stroke-width="%g"/>' % (
        ('ellipse cx="%g" cy="%g" rx="%g" ry="%g"' % (x, y, w / 2, h / 2)) if rond else ('rect x="%g" y="%g" width="%g" height="%g"' % (x - w / 2, y - h / 2, w, h)), c, 0.09 * t)]
    if m['type'] in ('frene', 'pommier-d-automne'):
        s.insert(0, '<circle cx="%g" cy="%g" r="2.6" fill="#6E9A5B" opacity="0.55"/>' % (x, y))
    if not rond and m['type'] not in ('gros-rocher', 'pile-de-traverses', 'borne', 'muret', 'cloture', 'muret-3', 'muret-5', 'essieu', 'eboulis', 'arrosoir-de-zinc', 'beche-plantee'):
        dx, dy = ((0, 1), (1, 0), (0, -1), (-1, 0))[m['rotation'] % 4]
        px, py = x + dx * w / 2, y + dy * h / 2
        s.append('<path d="M%g,%g L%g,%g M%g,%g L%g,%g L%g,%g" fill="none" stroke="#2E2A26" stroke-width="%g"/>' % (
            px, py, px + dx * 0.9 * t, py + dy * 0.9 * t,
            px + (dx * 0.5 - dy * 0.35) * t, py + (dy * 0.5 - dx * 0.35) * t, px + dx * 0.9 * t, py + dy * 0.9 * t, px + (dx * 0.5 + dy * 0.35) * t, py + (dy * 0.5 + dx * 0.35) * t, 0.13 * t))
    return ''.join(s)


def numero(x, y, n, t):
    return '<circle cx="%g" cy="%g" r="%g" fill="#FFFDF5" stroke="#9B2F1E" stroke-width="%g"/>' % (x, y, 1.25 * t, 0.2 * t) + \
        '<text x="%g" y="%g" %s font-size="%g" font-weight="bold" text-anchor="middle" fill="#9B2F1E">%d</text>' % (x, y + 0.55 * t, FONTE, 1.5 * t, n)


def cadre_du_jeu(x, y, t):
    """Ce que la caméra du jeu montre au sol: 18 m sur 13,2 m, tourné de 45 degrés; et un joueur au milieu."""
    a, b = MV.LARGE / 2, MV.PROFOND / 2
    r = math.sqrt(0.5)
    coins = [(x + (i * a + j * b) * r, y + (i * a - j * b) * r) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return '<polygon points="%s" fill="none" stroke="#1F3A8A" stroke-width="%g" stroke-dasharray="%g %g"/>' % (DP.pts(coins), 0.22 * t, 0.9 * t, 0.6 * t) + \
        '<circle cx="%g" cy="%g" r="0.35" fill="#1F3A8A"/>' % (x, y)


def tache(masque, vue, couleur):
    x0, y0, w, h = [int(v) for v in vue]
    s = []
    for y in range(max(0, y0), min(MV.H, y0 + h)):
        ligne = masque[y, max(0, x0):x0 + w]
        d = np.diff(np.concatenate([[0], ligne.astype(int), [0]]))
        for a, b in zip(np.nonzero(d == 1)[0], np.nonzero(d == -1)[0]):
            s.append('M%d,%dh%dv1h-%dz' % (max(0, x0) + a, y, b - a, b - a))
    return '<path d="%s" fill="%s"/>' % (''.join(s), couleur)


def existants(vue):
    x0, y0, w, h = vue
    s = []
    for o in MV.CARTE['objects']:
        if o['id'].startswith(MV.POSES):
            continue
        if o.get('when') or not (x0 <= o['x'] <= x0 + w and y0 <= o['y'] <= y0 + h) or o['type'] == 'obstacle-de-verrou':
            continue
        t = DP.TAILLES.get(o['type'], {'w': 1, 'h': 1})
        l, p = (t['w'], t['h']) if o['rotation'] % 2 == 0 else (t['h'], t['w'])
        s.append('<rect x="%g" y="%g" width="%g" height="%g" fill="%s" fill-opacity="0.55" stroke="#FFFDF5" stroke-width="0.08"/>' % (o['x'] - l / 2, o['y'] - p / 2, l, p, DEJA))
    return s


class Panneau:
    def __init__(self, x, y):
        self.x, self.y, self.o = x, y, []

    def ligne(self, s, t=12, gras=False, coul='#2E2A26', dx=0, car=None, pas=None):
        for bout in textwrap.wrap(s, car or int((PANNEAU - 30 - dx) / (t * 0.545))) or ['']:
            self.y += pas or t * 1.32
            self.o.append('<text x="%g" y="%g" %s font-size="%g" fill="%s"%s>%s</text>' % (self.x + dx, self.y, FONTE, t, coul, ' font-weight="bold"' if gras else '', esc(bout)))

    def champ(self, nom, s):
        if s and s != 'rien':
            self.ligne('%s: %s' % (nom, s), 12, dx=26)


def planche(sec, res, tab):
    x0, y0, w, h = sec['vue']
    ech = PLAN_W / w
    t = w / 60.0
    lieux = [l for l in AJ['lieux'] if l['secteur'] == sec['id']]
    el = DP.fond(w / 250.0, noms_bat=False, sans_poi=True)
    el += ['<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#2E2A26" stroke-width="0.04" opacity="0.35"/>' % l for l in
           [(x, y0, x, y0 + h) for x in range(math.ceil(x0 / 10) * 10, int(x0 + w) + 1, 10)] + [(x0, y, x0 + w, y) for y in range(math.ceil(y0 / 10) * 10, int(y0 + h) + 1, 10)]]
    # la vieille route prolongée sous la barrière, jusqu'à la haie du sud
    el.append('<rect x="180" y="197" width="5" height="8" fill="#B9A27A" stroke="%s" stroke-width="0.25" stroke-dasharray="1 0.6"/>' % NEUF)
    for c in AJ['contours']:
        plein = {'haie': '#A7B38F'}.get(c['habillage'], CONTOUR[c['habillage']])
        large = 1.8 if c['habillage'] == 'haie' else 0.35 * t
        el.append('<polygon points="%s" fill="%s" fill-opacity="%g" stroke="%s" stroke-width="%g"/>' % (DP.pts(c['poly']), plein, 0.95 if c['habillage'] == 'haie' else 0.55, CONTOUR[c['habillage']], large))
    el += existants(sec['vue'])
    for m in AJ['meubles']:
        if m.get('dans') is None:
            el.append(boite(m, t))
    el += [etiquette(x + 0.2 * t, y0 + 1.3 * t, 'x %d' % x, 0.95 * t).replace('middle', 'start') for x in range(math.ceil((x0 + 1) / 10) * 10, int(x0 + w - 3), 10)]
    el += [etiquette(x0 + 0.3 * t, y - 0.25 * t, 'y %d' % y, 0.95 * t).replace('middle', 'start') for y in range(math.ceil((y0 + 3) / 10) * 10, int(y0 + h), 10)]
    cx, cy = sec.get('cadre', (x0 + w - 10.5, y0 + h - 11.5))
    el.append(cadre_du_jeu(cx, cy, t))
    el.append(etiquette(cx, cy + 1.6 * t, 'un écran', 0.95 * t, '#1F3A8A'))
    pris = []
    for i, l in enumerate(lieux):
        es = [m for m in AJ['meubles'] if m['lieu'] == l['id'] and m.get('dans') is None]
        if not es:
            continue
        gx, gy = sum(m['x'] for m in es) / len(es), sum(m['y'] for m in es) / len(es)
        proche = min(es, key=lambda m: (m['x'] - gx) ** 2 + (m['y'] - gy) ** 2)
        for dx, dy in ((0, -2.3), (2.6, 0), (-2.6, 0), (0, 2.6), (2.6, -2.6), (-2.6, -2.6), (4.5, 0), (-4.5, 0), (0, -4.8), (0, 5)):
            px, py = proche['x'] + dx * t, proche['y'] + dy * t
            gene = any(abs(px - m['x']) < m['w'] / 2 + 1.2 * t and abs(py - m['y']) < m['h'] / 2 + 1.2 * t for m in AJ['meubles'] if m.get('dans') is None)
            if not gene and all(math.hypot(px - a, py - b) > 2.8 * t for a, b in pris) and x0 + 2 * t < px < x0 + w - 2 * t and y0 + 2 * t < py < y0 + h - 2 * t:
                break
        pris.append((px, py))
        el.append(numero(px, py, i + 1, t))
    # le nom des objets, un par sorte et par lieu, à la première place libre autour de l'objet
    k = 0.85 * t
    boites = [(px - 1.4 * t, py - 1.4 * t, px + 1.4 * t, py + 1.4 * t) for px, py in pris] + [(cx - 2.2 * t, cy - 0.5 * t, cx + 2.2 * t, cy + 1.9 * t)]
    boites += [(m['x'] - m['w'] / 2, m['y'] - m['h'] / 2, m['x'] + m['w'] / 2, m['y'] + m['h'] / 2) for m in AJ['meubles'] if m.get('dans') is None]
    nommes = set()
    for m in AJ['meubles']:
        if m.get('dans') is not None or m['secteur'] != sec['id'] or (m['lieu'], m['type']) in nommes:
            continue
        nommes.add((m['lieu'], m['type']))
        nom = m['nom'].split(' (')[0]
        demi, hx, hy = len(nom) * k * 0.3, m['w'] / 2, m['h'] / 2
        essais = [(0, hy + 1.2 * t), (0, -hy - 0.5 * t), (hx + demi + 0.4 * t, 0.3 * t), (-hx - demi - 0.4 * t, 0.3 * t), (0, hy + 2.4 * t), (0, -hy - 1.7 * t), (hx + demi + 0.4 * t, 1.7 * t), (-hx - demi - 0.4 * t, 1.7 * t), (hx + demi + 0.4 * t, -1.2 * t), (0, hy + 3.6 * t), (0, -hy - 2.9 * t)]
        for dx, dy in essais:
            bx = (m['x'] + dx - demi, m['y'] + dy - k, m['x'] + dx + demi, m['y'] + dy + 0.25 * k)
            if bx[0] > x0 + 3.5 * t and bx[2] < x0 + w and bx[1] > y0 + 1.5 * t and bx[3] < y0 + h and not any(bx[0] < b[2] and bx[2] > b[0] and bx[1] < b[3] and bx[3] > b[1] for b in boites):
                break
        else:
            dx, dy = essais[0]
        boites.append(bx)
        el.append(etiquette(m['x'] + dx, m['y'] + dy, nom, k))
    p = Panneau(PLAN_W + 18, 52)
    a = tab[sec['id']]
    p.ligne('Constats traités: %s' % ', '.join(sec['constats']), 13, True)
    p.ligne('Plus grand vide: %s m² avant, %s m² après (un écran = 238 m²).' % (a['avant']['plus_grand_vide'], a['apres']['plus_grand_vide']), 12, coul='#9B2F1E', gras=True)
    p.ligne('Sol praticable: %s m² avant, %s m² après.' % (a['avant']['praticable'], a['apres']['praticable']), 11)
    p.y += 6
    for coul, s in ((NEUF, 'modèle neuf, à fabriquer'), (LIVRE, 'modèle déjà livré, à poser'), (DEJA, 'déjà en place')):
        p.y += 15
        p.o.append('<rect x="%g" y="%g" width="16" height="11" fill="%s"/>' % (p.x, p.y - 10, coul))
        p.o.append('<text x="%g" y="%g" %s font-size="11" fill="#2E2A26">%s</text>' % (p.x + 24, p.y, FONTE, s))
    p.ligne('Flèche: la façade. Emprises à l\'échelle, une maille = 10 m. Bord vert ou brun: lisière avancée. V7, V8, V10: portes de l\'histoire, inchangées.', 11.5)
    for i, l in enumerate(lieux):
        p.y += 9
        p.ligne('%d. %s' % (i + 1, l['nom']), 13, True)
        for nom, k in (('À voir', 'voir'), ('À faire', 'faire'), ('À ramasser', 'ramasser'), ('Quête ou texte', 'quete'), ('Pourquoi là', 'pourquoi')):
            p.champ(nom, l[k])
    cs = [c for c in AJ['contours'] if c['secteur'] == sec['id']]
    if cs:
        p.y += 9
        p.ligne('Lisières', 13, True)
        for c in cs:
            p.ligne('%s (%s): %s' % (c['nom'], {'haie': 'haie de 2 à 3 m, puis le champ voisin, en décor'}.get(c['habillage'], c['habillage']), c['pourquoi']), 12, dx=26)
    # les deux vignettes des vides, sous le plan
    vw = (PLAN_W - 24) / 2
    vh = vw * h / w
    haut_plan = h * ech
    haut = max(haut_plan + vh + 90, p.y + 24)
    fond_leger = DP.fond(w / 250.0, noms_bat=False, sans_poi=True, attenue=True)
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (PLAN_W + PANNEAU, haut, PLAN_W + PANNEAU, haut),
         '<rect width="100%" height="100%" fill="#FFFDF5"/>',
         '<text x="12" y="24" %s font-size="17" font-weight="bold" fill="#2E2A26">%s</text>' % (FONTE, esc(sec['titre'])),
         '<path d="M%d,30 L%d,8 M%d,4 l-5,9 h10 Z" stroke="#2E2A26" stroke-width="2" fill="#2E2A26"/><text x="%d" y="26" %s font-size="12" font-weight="bold">N</text>' % (PLAN_W + 20, PLAN_W + 20, PLAN_W + 20, PLAN_W + 28, FONTE),
         '<rect x="%d" y="18" width="%g" height="6" fill="#2E2A26"/><text x="%d" y="13" %s font-size="11">10 m</text>' % (PLAN_W + 60, 10 * ech, PLAN_W + 60, FONTE),
         '<svg x="0" y="36" width="%d" height="%g" viewBox="%g %g %g %g">' % (PLAN_W, haut_plan, x0, y0, w, h)] + el + ['</svg>'] + p.o
    for i, (quand, titre) in enumerate((('avant', 'Avant'), ('apres', 'Après'))):
        vx, vy = i * (vw + 24), 36 + haut_plan + 34
        o.append('<text x="%g" y="%g" %s font-size="13" font-weight="bold" fill="#2E2A26">%s: en rouge, les endroits d\'où l\'écran ne montre rien (%s m²)</text>' % (vx + 4, vy - 9, FONTE, titre, a[quand]['vide_total']))
        o.append('<svg x="%g" y="%g" width="%g" height="%g" viewBox="%g %g %g %g">' % (vx, vy, vw, vh, x0, y0, w, h))
        o += fond_leger
        if quand == 'apres':
            o += ['<polygon points="%s" fill="%s" fill-opacity="0.45"/>' % (DP.pts(c['poly']), CONTOUR[c['habillage']]) for c in AJ['contours']]
            o += ['<circle cx="%g" cy="%g" r="%g" fill="%s"/>' % (m['x'], m['y'], 0.5 * t, NEUF if m['neuf'] else LIVRE) for m in AJ['meubles'] if m.get('dans') is None]
        o.append(tache(res[quand], sec['vue'], '#C62828').replace('/>', ' fill-opacity="0.6"/>'))
        o.append('</svg>')
    ecrire('secteur-' + sec['id'], o + ['</svg>'])


def ecrire(nom, o):
    svg = os.path.join(ICI, nom + '.svg')
    with open(svg, 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(o) + '\n')
    png = os.path.join(ICI, nom + '.png')
    subprocess.run(['rsvg-convert', svg, '-o', png], check=True)
    subprocess.run(['convert', png, '-strip', '-colors', '256', 'PNG8:' + png], check=True)


def interieur_du_tunnel():
    """Le plan de la galerie: x de 0 à 9, y de 0 (éboulis) à 40 (portail), 1 m = 30 points; plan couché, nord à gauche."""
    e = 30
    X = lambda y: 40 + y * e
    Y = lambda x: 90 + (9 - x) * e
    r = lambda x, y, w, h, c, plus='': '<rect x="%g" y="%g" width="%g" height="%g" fill="%s" %s/>' % (X(y), Y(x + w), h * e, w * e, c, plus)
    t = lambda x, y, s, k=12, g=False, a='middle': '<text x="%g" y="%g" %s font-size="%g" text-anchor="%s"%s fill="#2E2A26">%s</text>' % (X(y), Y(x), FONTE, k, a, ' font-weight="bold"' if g else '', esc(s))
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="1300" height="760" viewBox="0 0 1300 760">', '<rect width="100%" height="100%" fill="#FFFDF5"/>',
         '<text x="12" y="26" %s font-size="17" font-weight="bold" fill="#2E2A26">Le tunnel couvert, dedans: plan de la galerie (nord à gauche)</text>' % FONTE,
         '<rect x="1010" y="14" width="%d" height="6" fill="#2E2A26"/><text x="1010" y="36" %s font-size="11">10 m</text>' % (10 * e, FONTE),
         r(0, 0, 9, 40, '#5B5470'), r(2, 0, 5, 40, '#C9BFA9')]
    for y in range(4, 40):
        o.append(r(3.2, y + 0.3, 2.6, 0.25, '#6B4A32'))
    o += [r(3.75, 0, 0.12, 40, '#3D3833'), r(5.13, 0, 0.12, 40, '#3D3833')]
    for y in range(8, 40, 6):
        o += [r(1.7, y, 0.3, 0.5, '#8E8576'), r(7, y, 0.3, 0.5, '#8E8576')]
    for m in AJ['meubles']:
        if m.get('dans') != 'tunnel':
            continue
        if m['type'] == 'niche':
            o.append(r(7 if m['x'] > 4.5 else 0.5, m['y'] - 1, 1.5, 2, '#C9BFA9', 'stroke="%s" stroke-width="3"' % NEUF))
            o.append('<circle cx="%g" cy="%g" r="5" fill="#F2C230"/>' % (X(m['y'] - 0.6), Y(m['x'])))
            if m['libelle'] != 'tu2':
                o.append(t(9.3, m['y'], {'tu1': 'première niche', 'tu3': 'dernière niche: la cachette'}[m['libelle']], 12, True))
        elif m['type'] == 'eboulis':
            o.append(r(2, 0, 5, 4, NEUF, 'fill-opacity="0.85" stroke="#2E2A26"'))
            o.append(t(4.4, 2, 'éboulis', 12, True))
        else:
            o.append(r(8, m['y'] - 0.2, 0.3, 0.4, NEUF, 'stroke="#2E2A26"'))
    o += [t(-0.6, 18.5, 'deuxième niche: l\'escalier de service, il monte au belvédère', 12, True),
          r(2, 39.6, 5, 0.4, '#3F6F8F'), t(-0.6, 38.6, 'portail (porte)', 12, True, 'end')]
    o += ['<circle cx="%g" cy="%g" r="6" fill="#1F3A8A"/><circle cx="%g" cy="%g" r="6" fill="#1F3A8A"/>' % (X(22), Y(2.7), X(22.9), Y(2.7)), t(2.2, 22.4, 'deux joueurs', 10)]
    for a, b, s in ((24, 39.6, '16 m'), (18.5, 24, '5,5 m'), (6, 18.5, '12,5 m')):
        yy = Y(-1.6)
        o.append('<path d="M%g,%g H%g M%g,%g v-10 M%g,%g v-10" stroke="#2E2A26" fill="none"/>' % (X(a), yy, X(b), X(a), yy + 5, X(b), yy + 5))
        o.append('<text x="%g" y="%g" %s font-size="12" text-anchor="middle">%s</text>' % (X((a + b) / 2), yy + 18, FONTE, s))
    p = Panneau(40, 455)
    l = next(l for l in AJ['lieux'] if l['id'] == 'interieur')
    for nom, k in (('À voir', 'voir'), ('À faire', 'faire'), ('À ramasser', 'ramasser'), ('Quête', 'quete'), ('Pourquoi ainsi', 'pourquoi')):
        p.ligne('%s: %s' % (nom, l[k]), 13, car=165)
    p.y += 10
    p.ligne('Pourquoi un intérieur, et non un coteau creux dehors:', 13, True)
    for s in ('il fait vraiment noir: la lampe et les niches éclairent, comme le dit la scène; dehors, le soleil entrerait à midi;',
              'le jeu sait déjà le faire (l\'église, la cave): murs, portes, lampes, escalier; seule la pièce se dessine, donc moins de pixels que dehors;',
              'au-dessus, le bois du coteau se referme: la voie ne ressort plus de l\'autre côté de la butte.'):
        p.ligne('- ' + s, 12.5, car=170, dx=10)
    p.y += 6
    p.ligne('À vérifier au temps 2: les points tu1, tu2 et tu3 passent dedans (quêtes, scènes et poste de Jeanne les citent par leur nom, sans changer); le verrou V10 devient celui de l\'escalier; la draisine s\'arrête 4 m avant le portail et n\'y entre pas.', 12.5, car=165)
    ecrire('secteur-tunnel-dedans', o + p.o + ['</svg>'])


if __name__ == '__main__':
    RES = MV.calculer()
    TAB = MV.resume(RES)
    for SEC in AJ['secteurs']:
        if SEC['id'] in MV.CONSTRUITS:
            continue  # posé: sa planche reste celle du plan validé, le jeu fait foi
        planche(SEC, RES, TAB)
    interieur_du_tunnel()
