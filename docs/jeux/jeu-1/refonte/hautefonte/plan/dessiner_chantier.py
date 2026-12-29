#!/usr/bin/env python3
"""Plan du chantier de l'ouest (proposition, avant toute pose): la rue neuve et son égout.

Lancer: python3 -I dessiner_chantier.py   (écrit chantier-ouest.svg; rsvg-convert pour le PNG). Coordonnées du lieu, en mètres.
Le script calcule ce que la caméra peut montrer derrière la palissade et mesure le vide, aujourd'hui et au plan.
"""
import json
import math
import os

ICI = os.path.dirname(os.path.abspath(__file__))
PLAN = os.path.join(ICI, *['..'] * 6, 'games', 'la-petite-ligne-2', 'donnees-src', 'lieux', 'hautefonte')
RUES = {'rue de la Compagnie': (320, 334), 'rue du Terminus': (413, 427)}       # trottoirs compris
CHAUSSEES = {'rue de la Compagnie': (323, 331), 'rue du Terminus': (416, 424)}
PALISSADE = 5.5                        # déjà posée, au bout des deux rues
FACADE = 6                             # façade ouest de l'îlot des Aiguilleurs, vitrines au rez-de-chaussée
ILOT = (334, 413)
PLANCHES = (4.0, 6.0)                  # passage de planches devant les vitrines
PISTE = (1.0, 3.6)                     # tombereaux: 2,6 m
FOUILLE = (-4.0, 0.0, 322.0, 425.0)    # l'égout: x0, x1, y0, y1
PONTS = [(325, 329), (418, 422)]       # tablier de madriers sur la fouille, dans l'axe de chaque chaussée
JOUEUR_X = 6.5                         # au plus près de la palissade
TRAVERS, PROF = 9.0, 6.6               # demi-cadre de la caméra du jeu (18 m)

# (modèle ou « à faire », x, y, pourquoi)
OBJETS = [
    ('street-lantern', 1.5, 322.5, "déjà là: la rangée de la rue continue au-delà du chantier"),
    ('sleeper-stack', 3.0, 321.4, "les étais de la fouille, déchargés à l'entrée de la piste, sur le trottoir nord"),
    ('barrel', 0.6, 330.3, "l'eau du mortier, au bord de la fouille, au sud du pont"),
    ('flour-sacks', 0.6, 331.7, "la chaux, contre le tonneau: les maçons gâchent ici"),
    ('à faire: chèvre et treuil', -2.0, 332.6, "trois perches et un treuil au-dessus de la fouille: on remonte la terre au seau"),
    ('covered-barrow', 0.7, 334.6, "la brouette sous le treuil: le seau s'y vide"),
    ('à faire: tas de terre', 0.55, 333.2, "la terre remontée, en petit tas du côté de la piste: le tombereau l'emporte, rien ne reste à l'ouest"),
    ('miller-ladder', -0.3, 335.9, "l'échelle par où l'on descend, contre l'étai"),
    ('site-hoarding', 3.8, 336.5, "garde-corps entre la piste et le passage de planches"),
    ('site-hoarding', 3.8, 339.5, "garde-corps, suite"),
    ('delivery-cart', 2.3, 337.6, "un tombereau en charge, sur la piste, tourné vers le sud: il sort par la rue du Terminus"),
    ('à faire: jalons et lanterne rouge', 0.2, 324.4, "la lanterne rouge au coin du pont: la nuit, on voit le trou"),
    ('lineman-hut', 3.6, 429.6, "la cabane du gardien, au sud de la rue du Terminus: il voit le pont, la fouille et qui passe la palissade"),
    ('brazier', 1.6, 428.4, "son feu, la nuit, devant sa porte"),
    ('street-lantern', 4.6, 415.4, "déjà là, à reculer de 3 m vers l'est: les tombereaux tournent à sa place d'aujourd'hui (x 1,5)"),
    ('site-hoarding', 3.8, 406.5, "garde-corps du passage de planches"),
    ('site-hoarding', 3.8, 409.5, "garde-corps, suite"),
    ('plank-stack', 0.6, 408.0, "les cintres de la voûte: ce tronçon, plus avancé, se maçonne"),
    ('low-stone-wall', 0.6, 411.2, "la pierre de taille prête à descendre"),
    ('à faire: chèvre et treuil', -2.0, 411.0, "le second treuil: ici il descend la pierre"),
    ('barrel', 0.6, 425.4, "l'eau du second mortier, au sud du pont"),
    ('delivery-cart', 2.3, 412.0, "le tombereau vide, qui attend que le pont soit libre"),
    ('sleeper-stack', 3.0, 426.0, "les étais repris au tronçon fini, à remonter au nord"),
    ('crate', 0.7, 414.0, "les outils, au bord de la fouille, à portée du second treuil"),
    ('sleeper-stack', 2.0, 312.5, "au nord de la grille: les traverses de réserve de la voie 9, chez la Compagnie, pas au chantier"),
]


def vu_depuis(p, q):
    dx, dy = q[0] - p[0], q[1] - p[1]
    return abs((dx + dy) * 0.7071) <= TRAVERS and abs((dx - dy) * 0.7071) <= PROF


def cases_vues():
    """Les cases d'un mètre derrière la palissade que la caméra peut montrer, selon où l'on marche."""
    joueurs = [(x, y) for a, b in RUES.values() for y in range(a, b + 1, 1) for x in (JOUEUR_X, 9, 12, 15)]
    return {(x + 0.5, y + 0.5) for x in range(-20, 6) for y in range(296, 452) if any(vu_depuis(p, (x + 0.5, y + 0.5)) for p in joueurs)}


def dans_ouvrage(p):
    x, y = p
    if FOUILLE[0] <= x <= FOUILLE[1] and FOUILLE[2] <= y <= FOUILLE[3]:
        return True
    return PLANCHES[0] <= x <= PLANCHES[1] and ILOT[0] <= y <= ILOT[1]


def bords():
    """Ce qui se regarde sans être un objet posé: les façades et la palissade, un point par mètre."""
    out = [(FACADE, y + 0.5) for y in range(*ILOT)]
    out += [(8, y + 0.5) for y in range(296, 320)] + [(x + 0.5, 320) for x in range(-16, 6)]      # le siège, la grille des voies
    out += [(FACADE, y + 0.5) for y in range(427, 452)]
    return out + [(PALISSADE, y + 0.5) for a, b in RUES.values() for y in range(a, b)]


def plus_grand_vide(objets, ouvrage):
    pts = [(o[0], o[1]) for o in objets] + bords()
    pire = (0, None)
    for c in cases_vues():
        if ouvrage and dans_ouvrage(c):
            continue
        d = min(math.dist(c, q) for q in pts)
        if ouvrage:      # le bord de la fouille se regarde: on y travaille
            if FOUILLE[2] <= c[1] <= FOUILLE[3]:
                d = min(d, abs(c[0] - FOUILLE[1]), abs(c[0] - FOUILLE[0]))
            else:
                d = min(d, min(math.dist(c, (x, y)) for x in (FOUILLE[0], -2, FOUILLE[1]) for y in FOUILLE[2:]))
        pire = max(pire, (d, c))
    return pire


def aujourd_hui():
    with open(os.path.join(PLAN, 'lieu-du-jeu.json'), encoding='utf-8') as f:
        a = [(o['x'], o['y']) for o in json.load(f).get('beyond', [])]
    with open(os.path.join(PLAN, 'plan', 'dehors', 'mobilier.json'), encoding='utf-8') as f:
        return a + [(m['x'], m['y']) for m in json.load(f)['meubles'] if m['x'] < PALISSADE]


K, X0 = 15, -16.0
HAUTS = [(302.0, 346.0, 60), (400.0, 440.0, 760)]


def dessin(avant, apres):
    vues = cases_vues()
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1240 1400" font-family="sans-serif" fill="#231A17"><rect width="1240" height="1400" fill="#F6F0E2"/>',
         '<text x="20" y="34" font-size="21" font-weight="bold">Chantier de l\'ouest: la rue neuve et son égout (proposition, rien de posé; nord en haut)</text>']
    for n, (ya, yb, haut) in enumerate(HAUTS):
        P = lambda x, y: ((x - X0) * K + 20, (y - ya) * K + haut)

        def rect(x0, y0, x1, y1, c, extra=''):
            y0, y1 = max(y0, ya), min(y1, yb)
            if y1 > y0:
                a, b = P(x0, y0)
                o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" %s/>' % (a, b, (x1 - x0) * K, (y1 - y0) * K, c, extra))
        rect(X0, ya, 16, yb, '#DCC796')
        rect(X0, 296, 8, 320, '#BDB4A4')
        rect(X0, ILOT[0], -7, ILOT[1], '#C9A97A')
        for nom in RUES:
            rect(X0, RUES[nom][0], 16, RUES[nom][1], '#E4DAC2')
            rect(X0, CHAUSSEES[nom][0], 16, CHAUSSEES[nom][1], '#BFB6A6')
        rect(8, 296, 16, 320, '#B98C6A', 'stroke="#231A17"')
        rect(FACADE, ILOT[0], 16, ILOT[1], '#B98C6A', 'stroke="#231A17"')
        rect(PLANCHES[0], ILOT[0], PLANCHES[1], ILOT[1], '#D9B06A', 'stroke="#8A6A3A" stroke-dasharray="2 5"')
        rect(FOUILLE[0], FOUILLE[2], FOUILLE[1], FOUILLE[3], '#5B4636', 'stroke="#231A17" stroke-width="2"')
        y = FOUILLE[2] + 1.5
        while y < FOUILLE[3]:
            rect(FOUILLE[0], y, FOUILLE[1], y + 0.25, '#D9B06A')
            y += 2.5
        for a, b in PONTS:
            rect(FOUILLE[0] - 0.6, a, FOUILLE[1] + 0.6, b, '#D9B06A', 'stroke="#231A17"')
        for dx in (-0.7, 0.7):       # les ornières: d'ouest en est sur un pont, la piste, puis l'autre pont
            xs = sum(PISTE) / 2 + dx
            trace = [(X0, 327 - dx), (0, 327 - dx), (xs, 330 - dx), (xs, 417 + dx), (0, 420 + dx), (X0, 420 + dx)]
            seg = [q for q in trace if ya - 80 <= q[1] <= yb + 80]
            o.append('<clipPath id="k%d"><rect x="20" y="%d" width="%d" height="%d"/></clipPath>' % (n, haut, 32 * K, (yb - ya) * K))
            o.append('<polyline clip-path="url(#k%d)" points="%s" fill="none" stroke="#7A6038" stroke-width="2.5" stroke-dasharray="9 4"/>' % (n, ' '.join('%.1f,%.1f' % P(*q) for q in seg)))
        for nom in RUES:
            rect(PALISSADE - 0.15, RUES[nom][0], PALISSADE + 0.15, RUES[nom][1], '#7A4B22')
        for x, y in vues:
            if ya <= y < yb:
                a, b = P(x, y)
                o.append('<circle cx="%.1f" cy="%.1f" r="1.5" fill="#3E5A6B"/>' % (a, b))
        for k, (mod, x, y, _) in enumerate(OBJETS):
            if ya <= y < yb:
                a, b = P(x, y)
                o.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s" stroke="#231A17"/><text x="%.1f" y="%.1f" font-size="11" text-anchor="middle">%d</text>' % (a, b, '#E58E73' if 'à faire' in mod else '#E0A53A', a, b + 4, k + 1))
        for x, y, t in ((-15.6, 326, 'rue de la Compagnie,'), (-15.6, 329, 'vers la ville basse'), (-15.6, 418.2, 'rue du Terminus,'), (-15.6, 423.4, 'vers la ville basse'), (-15.6, 312, 'emprise des voies'), (8.3, 312, 'siège'), (8.3, 340, 'îlot des'), (8.3, 341.4, 'Aiguilleurs'),
                        (8.3, 405, 'îlot des'), (8.3, 406.4, 'Aiguilleurs'), (-15.6, 340, 'terrain de Belair:'), (-15.6, 341.4, "l'immeuble viendra là"), (-15.6, 405, 'terrain de Belair')):
            if ya <= y < yb:
                a, b = P(x, y)
                o.append('<text x="%.1f" y="%.1f" font-size="13">%s</text>' % (a, b, t))
    y = 84
    T = lambda t, g=13, w='': o.append('<text x="530" y="%d" font-size="%d" %s>%s</text>' % (y, g, w, t))
    T('Les objets', 16, 'font-weight="bold"')
    for k, (mod, _, _, pq) in enumerate(OBJETS):
        y += 21
        T('%d. %s' % (k + 1, pq[0].upper() + pq[1:]))
    y += 40
    T("Coupe en travers, à y 338 (ouest à gauche)", 16, 'font-weight="bold"')
    U, V, F = 830, y + 130, 24
    for x0, x1, h0, h1, c in ((-7, -4, -4.2, 0, '#C9A97A'), (-4, 0, -4.2, -3.6, '#C9A97A'), (0, 6, -4.2, 0, '#C9A97A'), (0.1, 0.9, 0, 0.6, '#A88A5C'), (-3.4, -0.6, -3.6, -1.7, '#A65F46'), (-4, 0, -1.0, -0.8, '#8A6A3A'), (4, 6, 0, 0.12, '#8A6A3A'), (3.7, 3.85, 0, 1.6, '#7A4B22'), (6, 8, 0, 4.4, '#B98C6A'), (1.2, 3.4, 0.3, 1.5, '#5B4636')):
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="#231A17" stroke-width="0.7"/>' % (U + x0 * F, V - h1 * F, (x1 - x0) * F, (h1 - h0) * F, c))
    y = V + 125
    T('fouille 4 m, profonde de 3,6 m, étais tous les 2,5 m, voûte de brique au fond')
    y += 19
    T('| bord 1 m (terre à charger) | piste 2,6 m | garde-corps | planches 2 m | vitrines')
    y += 36
    T('Ce que montre la caméra (points bleus)', 16, 'font-weight="bold"')
    lx = min(c[0] for c in vues) - 0.5
    for t in ('Au plus près de la palissade, le cadre de 18 m va jusqu\'à x %s.' % ('%.0f' % lx),
              'Entre y %d et y %d, on ne voit jamais rien: inutile de l\'habiller.' % (max(c[1] for c in vues if c[1] < 380) + 1, min(c[1] for c in vues if c[1] > 380) - 0.5),
              'Plus grand vide dans ce qui se voit: %s m aujourd\'hui, %s m au plan.' % tuple(('%.1f' % v[0]).replace('.', ',') for v in (avant, apres))):
        y += 21
        T(t)
    y += 40
    T('Qui y travaille, et quand', 16, 'font-weight="bold"')
    for t in ('7 h à 12 h et 13 h à 18 h, du lundi au samedi: deux hommes au treuil nord, un puisatier',
              'dans la fouille, deux maçons au treuil sud, un charretier. 12 h à 13 h: assis sur les étais.',
              '20 h à 5 h: le gardien et son feu. Dimanche: personne, le tombereau dételé.',
              'Tombereaux: ils entrent par la rue de la Compagnie (pont nord), descendent la piste, sortent',
              'par la rue du Terminus (pont sud). Un seul sens: ils ne se croisent pas. Tirets bruns: ornières.'):
        y += 21
        T(t)
    y += 34
    for c, t in (('#E0A53A', 'modèle existant'), ('#E58E73', 'modèle nouveau: treuils et lanterne faits, tas de terre à faire')):
        o.append('<circle cx="538" cy="%d" r="8" fill="%s" stroke="#231A17"/><text x="554" y="%d" font-size="13">%s</text>' % (y, c, y + 4, t))
        y += 22
    return '\n'.join(o + ['</svg>'])


if __name__ == '__main__':
    avant, apres = plus_grand_vide(aujourd_hui(), False), plus_grand_vide([(o[1], o[2]) for o in OBJETS], True)
    v = cases_vues()
    print('vu jusqu\'à x', min(c[0] for c in v) - 0.5, '| y nord', min(c[1] for c in v), max(c[1] for c in v if c[1] < 380), '| y sud', min(c[1] for c in v if c[1] > 380), max(c[1] for c in v), '|', len(v), 'm²')
    print('plus grand vide: aujourd\'hui %.1f m en %s, au plan %.1f m en %s' % (*avant, *apres))
    for i, a in enumerate(OBJETS):
        for b in OBJETS[i + 1:]:
            if math.dist(a[1:3], b[1:3]) < 1.2:
                raise SystemExit('trop près: %s, %s' % (a[0], b[0]))
        if (math.floor(a[1]) + 0.5, math.floor(a[2]) + 0.5) not in v:
            raise SystemExit('hors de ce que la caméra montre: %s (%s; %s)' % a[:3])
    open(os.path.join(ICI, 'chantier-ouest.svg'), 'w', encoding='utf-8').write(dessin(avant, apres))
