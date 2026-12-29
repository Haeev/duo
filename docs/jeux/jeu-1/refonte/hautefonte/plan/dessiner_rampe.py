#!/usr/bin/env python3
"""Plan de la rampe du tram à ciel ouvert (proposition, avant tout volume): vue du dessus, profil en long, coupe.

Lancer: python3 -I dessiner_rampe.py   (écrit rampe-du-tram.svg; rsvg-convert pour le PNG). Coordonnées du lieu, en mètres.
Chaque règle du bas du fichier est contrôlée: une valeur qui ne tient pas arrête le script.
"""
import math
import os

ICI = os.path.dirname(os.path.abspath(__file__))
RAMPE = (200, 316, 8, 41)              # emprise gardée
MUR = 0.25                             # une brique d'épaisseur: avec 0,35 m il ne resterait que 0,43 m de jeu
VOIES = {'Rapide (B)': 202.0, 'Ceinture (A)': 206.0}
CAISSE, LONGUEUR = 2.44, 6.6           # une voiture, mesurée sur le modèle (tram-city-motor): largeur, longueur
PENTE = 0.095                          # le plus raide admis (PENTE_MAX du plan): il faut 5,5 m dès le bord de la voie 9
PIED = 357.7                           # la pente part 0,7 m avant les murs (7 cm de pavé), juste au nord du quai de l'arrêt (y 358)
LONG = PIED - 316
N = 84                                 # pas de tracé sur la rampe
HAUT = LONG * PENTE                    # 4,0 m en haut de la rampe (le tramway demandait 3,8)
CENTRE = (226.0, 316.0)                # la courbe du viaduc, d'un seul centre: les voies restent à 4 m l'une de l'autre
ANGLE = math.asin(15 / 20)             # 48,6 degrés: la Ceinture sort de la courbe au bord de la voie 9 (y 301)
SORTIE = 50                            # m de voie après le dernier endroit où l'on marche (demandé: 40)
QUAI_9 = (108, 301.75, 110, 14.25)
TABLIER = 0.5                          # épaisseur du tablier du viaduc
PILES = [(206.4, 306.0, 'sur le quai 9, au nord du chemin (y 309), contre le banc'), (223.7, 290.0, 'sur le quai 7-8'),
         (239.35, 276.2, 'au bout du quai 5-6')]     # jamais entre deux voies: il n'y aurait que 0,3 m avec un train

QUAIS = [QUAI_9, (118, 286.25, 122, 7.5), (118, 270.75, 122, 7.5)]
ARCHE = (317.9, 320.4)                 # passage à pied sous la rampe: 2,5 m de large, là où le tablier est le plus haut
CLE = 2.6                              # hauteur de l'arche à la clé
# Le long du mur: (côté, y, nom, ce qu'on y fait, posé aujourd'hui ?)
MUR_OUEST = [(320.9, 'pigeons', 'nourrir', True), (324.5, 'affiches', 'lire', False), (328.5, 'banc en niche', "s'asseoir", False),
             (332, 'tarif des voitures', 'lire', False), (335, 'abreuvoir', 'voir boire les chevaux', True), (338.5, 'feu des cochers', 'se réchauffer (nuit)', True),
             (344, 'escalier de service', 'porte fermée, écriteau', False), (348.5, 'avis de la rampe', 'lire', True), (352.5, 'banc adossé', "s'asseoir", False)]
MUR_EST = [(326, 'vieilles affiches', 'lire', False), (335.5, 'caisse de pièces', 'fouiller', False), (353, 'banc adossé', "s'asseoir", False)]


def axe(x0, pas=0.5):
    """L'axe d'une voie, du pied de la rampe à la sortie de la vue: [(x, y, distance depuis le pied)]."""
    r = CENTRE[0] - x0
    pts = [(x0, PIED - LONG * k / N, LONG * k / N) for k in range(N + 1)]
    n = int(r * ANGLE / pas)
    for k in range(1, n + 1):
        a = ANGLE * k / n
        pts.append((CENTRE[0] - r * math.cos(a), CENTRE[1] - r * math.sin(a), LONG + r * a))
    ux, uy = math.sin(ANGLE), -math.cos(ANGLE)
    x, y, s = pts[-1]
    fin = None
    k = 0
    while fin is None or s + k * pas < fin:
        k += 1
        p = (x + ux * k * pas, y + uy * k * pas, s + k * pas)
        pts.append(p)
        if fin is None and p[1] <= QUAI_9[1]:
            fin = p[2] + SORTIE
    return pts


def z(s):
    """Hauteur du rail: 9,5 % jusqu'à 6 m, puis à plat (la hauteur de la rue Neuve)."""
    return min(6.0, s * PENTE)


AXES = {nom: axe(x0) for nom, x0 in VOIES.items()}


def au_passage(pts, y):
    return min(pts, key=lambda p: abs(p[1] - y))


FLECHE = LONGUEUR ** 2 / (8 * (CENTRE[0] - 206))      # ce que la caisse mord en courbe
DEMI_LIBRE = CAISSE / 2 + FLECHE + 0.5
CONTROLES = [
    ("passage au nord et au sud des piles, le plus étroit", min(min(y - 0.45 - q[1], q[1] + q[3] - y - 0.45) for (x, y, _), q in zip(PILES, QUAIS)), 1.5),
    ("matière au-dessus de l'arche, côté le plus bas", (PIED - ARCHE[1]) * PENTE - CLE, 0.5),
    ('mur ouest: plus long morceau nu (10 au plus)', -max(b - a for a, b in zip([ARCHE[1]] + [m[0] for m in MUR_OUEST], [m[0] for m in MUR_OUEST] + [357])), -10),
    ('jeu entre la caisse et le mur, en ligne', 202 - CAISSE / 2 - (200 + MUR), 0.5),
    ('jeu entre deux caisses qui se croisent, en courbe', 4 - CAISSE - 2 * FLECHE, 0.5),
    ('hauteur libre sous le tablier, au bord sud du quai 9 (sol à 0,55)', HAUT - TABLIER - 0.55, 2.2),
    ('hauteur du rail au bord de la voie 9, y 301 (règle du plan: 5,5)', min(z(au_passage(p, 301)[2]) for p in AXES.values()), 5.5),
    ('hauteur libre sous le tablier au même endroit (plus haut train: 3,95)', min(z(au_passage(p, 301)[2]) for p in AXES.values()) - TABLIER, 4.6),
    ('rayon de courbe de la voie la plus serrée', CENTRE[0] - 206, 20),
]

K = 12
OX, OY = 194.0, 260.0


def P(x, y):
    return '%.1f,%.1f' % ((x - OX) * K + 20, (y - OY) * K + 60)


def ligne(pts, style):
    return '<polyline points="%s" fill="none" %s/>' % (' '.join(P(x, y) for x, y in pts), style)


def rect(r, style):
    return '<polygon points="%s" %s/>' % (' '.join(P(*q) for q in ((r[0], r[1]), (r[0] + r[2], r[1]), (r[0] + r[2], r[1] + r[3]), (r[0], r[1] + r[3]))), style)


def texte(x, y, t, taille=13, encre='#231A17'):
    a, b = P(x, y).split(',')
    return '<text x="%s" y="%s" font-size="%d" font-family="sans-serif" fill="%s">%s</text>' % (a, b, taille, encre, t)


def cote(pts, d):
    """La courbe à la distance d d'un axe (positif: à droite en montant)."""
    out = []
    for i, p in enumerate(pts):
        a, b = pts[max(0, i - 1)], pts[min(len(pts) - 1, i + 1)]
        l = math.hypot(b[0] - a[0], b[1] - a[1])
        out.append((p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d))
    return out


def dessin():
    L, H = 1560, 1350
    o = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %d %d"><rect width="%d" height="%d" fill="#F6F0E2"/>' % (L, H, L, H),
         '<text x="20" y="34" font-size="22" font-weight="bold" font-family="sans-serif" fill="#231A17">Rampe du tram à ciel ouvert: proposition (vue du dessus, nord en haut)</text>']
    o.append('<clipPath id="c"><rect x="20" y="60" width="800" height="1240"/></clipPath><g clip-path="url(#c)">')
    o.append(rect((194, 316, 6, 50), 'fill="#D8CDB4"'))
    o.append(rect((208, 316, 4, 50), 'fill="#E4DAC2"'))
    o.append(rect((200, 357, 8, 9), 'fill="#D8CDB4"'))
    o.append(rect((212, 318, 12, 40), 'fill="#B98C6A" stroke="#231A17"'))
    o.append(rect((197, 316, 3, 41), 'fill="#E4DAC2"'))
    o.append(rect((194, 301.75, 24, 14.25), 'fill="#CFC6B6" stroke="#8A8070"'))
    for y in (286.25, 270.75):
        o.append(rect((194, y, 46, 7.5), 'fill="#CFC6B6" stroke="#8A8070"'))
    for nom, y, x0 in (('voie 9', 300, 194), ('voie 8', 295.5, 194), ('voie 7', 284.5, 194), ('voie 6', 280, 194), ('voie 5', 269, 194), ('voie 4', 264.5, 194), ('voie 10', 304.5, 218), ('voie 11', 313.5, 218)):
        o.append(ligne([(x0, y), (262, y)], 'stroke="#5B5248" stroke-width="3" stroke-dasharray="9 4"'))
        o.append(texte(x0 + 0.4 if x0 > 200 else 194.4, y - 0.4, nom, 11))
    # viaduc
    b, a = AXES['Rapide (B)'][N:], AXES['Ceinture (A)'][N:]
    bord = cote(b, -(DEMI_LIBRE + MUR)) + cote(a, DEMI_LIBRE + MUR)[::-1]
    o.append('<polygon points="%s" fill="#C9B48F" fill-opacity="0.82" stroke="#231A17" stroke-width="2"/>' % ' '.join(P(*q) for q in bord))
    # rampe
    o.append(rect(RAMPE, 'fill="#D9C39B"'))
    o.append(rect((200, 316, MUR, 41), 'fill="#6E6257"'))
    o.append(rect((208 - MUR, 316, MUR, 41), 'fill="#6E6257"'))
    for y in range(320, 357, 6):
        o.append(texte(203.1, y + 0.4, ('%.1f m' % ((PIED - y) * PENTE)).replace('.', ','), 11))
        o.append(ligne([(200.5, y), (202.9, y)], 'stroke="#A58C62" stroke-width="1"'))
    o.append(rect((200, ARCHE[0], 8, ARCHE[1] - ARCHE[0]), 'fill="#A9C6D8" stroke="#3E5A6B" stroke-dasharray="5 4"'))
    o.append(ligne([(198, 352), (198, 319.2), (210, 319.2), (210, 344), (212, 344)], 'stroke="#3E5A6B" stroke-width="3" stroke-dasharray="3 5"'))
    o.append(ligne([(198, 352), (198, 366)], 'stroke="#8A8070" stroke-width="3" stroke-dasharray="3 5"'))
    o.append(ligne([(210, 366), (210, 344)], 'stroke="#8A8070" stroke-width="3" stroke-dasharray="3 5"'))
    for x, lot in ((199.5, MUR_OUEST), (208.6, MUR_EST)):
        for y, t, _, deja in lot:
            if not deja:
                cx, cy = P(x, y).split(',')
                o.append('<circle cx="%s" cy="%s" r="5" fill="#A9C6D8" stroke="#231A17"/>' % (cx, cy))
    for nom, pts in AXES.items():
        o.append(ligne([(p[0], p[1]) for p in pts], 'stroke="%s" stroke-width="3.5"' % ('#B5452F' if 'B' in nom else '#2F6B4F')))
    o.append(ligne([(206, 357), (206, 366)], 'stroke="#2F6B4F" stroke-width="3.5"'))
    o.append(ligne([(202, 357), (202, 362.6)], 'stroke="#B5452F" stroke-width="3.5"'))
    for x, y, _ in PILES:
        o.append(rect((x - 0.45, y - 0.45, 0.9, 0.9), 'fill="#231A17"'))
    o.append(rect((200, 357, 8, 0.6), 'fill="#3E5A6B"'))
    for x, y, t in ((199.5, 348.5, 'avis'), (199, 335, 'abreuvoir'), (199.5, 338.5, 'feu'), (208, 304.5, 'banc'), (204, 313.5, 'banc'), (212, 305.5, 'pigeons'), (211.5, 323.5, 'avis'), (211.5, 332, 'plan')):
        cx, cy = P(x, y).split(',')
        o.append('<circle cx="%s" cy="%s" r="5" fill="#E0A53A" stroke="#231A17"/>' % (cx, cy) + texte(x + (0.6 if x > 203 else -3.6), y + 0.3, t, 11))
    o += [texte(194.3, 325, 'boulevard', 13), texte(208.3, 350, 'ruelle 4 m', 12), texte(213, 338, 'maison des', 13), texte(213, 339.6, 'Tramways', 13), texte(194.2, 311, 'quai 9', 13),
          texte(230, 291, 'quai 7-8', 13), texte(195, 275.5, 'quai 5-6', 13), texte(200.3, 359.3, 'grille de voie: la rame passe, pas les piétons', 12), texte(219, 306.6, 'pile sur le quai 9 (206,4; 306)', 12),
          texte(226, 299, 'viaduc: 5 m sous le tablier', 13), '</g>']
    for nom, pts, c in (('A', AXES['Ceinture (A)'], '#2F6B4F'), ('B', AXES['Rapide (B)'], '#B5452F')):
        x, y, s = pts[-1]
        o.append(texte(x + 0.6, y + 0.6, '%s: %.0f m depuis le pied' % (nom, s), 12, c))
    # profil en long
    X0, Y0, E = 860, 330, 5.2
    o.append('<text x="860" y="90" font-size="18" font-weight="bold" font-family="sans-serif" fill="#231A17">Profil en long de la Ceinture (hauteurs x 4)</text>')
    pts = AXES['Ceinture (A)']
    f = lambda s, h: '%.1f,%.1f' % (X0 + s * E, Y0 - h * E * 4)
    o.append('<polyline points="%s" fill="none" stroke="#2F6B4F" stroke-width="4"/>' % ' '.join(f(p[2], z(p[2])) for p in pts))
    o.append('<polyline points="%s" fill="none" stroke="#6E6257" stroke-width="2" stroke-dasharray="6 4"/>' % ' '.join(f(p[2], z(p[2]) + 1) for p in pts))
    o.append('<line x1="860" y1="%d" x2="%.1f" y2="%d" stroke="#231A17"/>' % (Y0, X0 + pts[-1][2] * E, Y0))
    for s, t in ((0, 'pied, y 357,7'), (LONG, 'haut, y 316'), (au_passage(pts, 300)[2], 'voie 9'), (au_passage(pts, 302)[2] + 40, 'hors de vue')):
        o.append('<line x1="%.1f" y1="%d" x2="%.1f" y2="%.1f" stroke="#231A17" stroke-dasharray="3 3"/>' % (X0 + s * E, Y0 + 6, X0 + s * E, Y0 - 34 * E))
        decal = {'voie 9': 34, 'hors de vue': 18}.get(t, 18)
        o.append('<text x="%.1f" y="%d" font-size="12" font-family="sans-serif" fill="#231A17">%s: %s m</text>' % (X0 + s * E - 8, Y0 + decal, t, ('%.1f' % z(s)).replace('.', ',')))
    # coupe
    C, X1, Y1 = 34, 900, 640
    o.append('<text x="860" y="430" font-size="18" font-weight="bold" font-family="sans-serif" fill="#231A17">Coupe en travers de la rampe, à y 336 (tablier à 2,1 m)</text>')
    q = lambda x, h, l, e, s: '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" %s/>' % (X1 + x * C, Y1 - (h + e) * C, l * C, e * C, s)
    o += [q(0, 0, 8, 2.1, 'fill="#D9C39B" stroke="#231A17"'), q(0, 0, MUR, 3.1, 'fill="#6E6257"'), q(8 - MUR, 0, MUR, 3.1, 'fill="#6E6257"')]
    for x, c in ((2, '#B5452F'), (6, '#2F6B4F')):
        o.append(q(x - CAISSE / 2, 2.2, CAISSE, 3.1, 'fill="%s" fill-opacity="0.35" stroke="%s"' % (c, c)))
    o.append('<text x="900" y="%d" font-size="12" font-family="sans-serif" fill="#231A17">mur 0,25 | jeu 0,53 | caisse 2,44 | 1,56 | caisse 2,44 | jeu 0,53 | mur 0,25 = 8 m; murs 1 m au-dessus du tablier</text>' % (Y1 + 20))
    # contrôles
    y = 720
    o.append('<text x="860" y="%d" font-size="18" font-weight="bold" font-family="sans-serif" fill="#231A17">Contrôles (valeur, minimum)</text>' % y)
    for nom, v, m_ in [c for c in CONTROLES if c[1] >= 0] + [('pente (au plus 9,5 %)', PENTE * 100, None)]:
        y += 24
        t = ('%s: %.2f%s' % (nom, v, '' if m_ is None else ', %.2f' % m_)).replace('.', ',')
        o.append('<text x="860" y="%d" font-size="13" font-family="sans-serif" fill="#231A17">%s</text>' % (y, t))
    # élévation du mur, vue du boulevard
    y += 60
    U, V, F = 870, y + 150, 15.5
    e = lambda yy, h: '%.1f,%.1f' % (U + (yy - 316) * F, V - h * F)
    o.append('<text x="860" y="%d" font-size="18" font-weight="bold" font-family="sans-serif" fill="#231A17">Le mur vu du boulevard (nord à gauche)</text>' % y)
    o.append('<polygon points="%s %s %s %s" fill="#D9C39B" stroke="#231A17"/>' % (e(316, 0), e(316, HAUT + 1), e(357, 1), e(357, 0)))
    o.append('<polyline points="%s %s" stroke="#6E6257" fill="none" stroke-dasharray="5 4"/>' % (e(316, HAUT), e(357.7, 0)))
    o.append('<path d="M%s L%s A%.1f %.1f 0 0 1 %s L%s Z" fill="#5B5248"/>' % (e(ARCHE[0], 0), e(ARCHE[0], CLE - 1.25), 1.25 * F, 1.25 * F, e(ARCHE[1], CLE - 1.25), e(ARCHE[1], 0)))
    for k, (yy, t, quoi, deja) in enumerate(MUR_OUEST):
        cx = U + (yy - 316) * F
        o.append('<circle cx="%.1f" cy="%.1f" r="9" fill="%s" stroke="#231A17"/><text x="%.1f" y="%.1f" font-size="11" text-anchor="middle" font-family="sans-serif" fill="#231A17">%d</text>' % (cx, V - 9, '#E0A53A' if deja else '#A9C6D8', cx, V - 5, k + 1))
    y = V + 22
    for lot, deb in ((MUR_OUEST, 'Côté boulevard: '), (MUR_EST, 'Côté ruelle: ')):
        mots = ['%s%s (%s)' % ('%d ' % (k + 1) if lot is MUR_OUEST else '', t, q) for k, (_, t, q, _) in enumerate(lot)]
        for i in range(0, len(mots), 3):
            o.append('<text x="860" y="%d" font-size="13" font-family="sans-serif" fill="#231A17">%s%s</text>' % (y, deb if i == 0 else '', ', '.join(mots[i:i + 3])))
            y += 20
    y += 14
    for t in ('Vert: Ceinture, voie est. Rouge: Rapide, voie ouest.', 'Noir: piles. Bleu: grille au ras du pavé, au pied.', 'Jaune: déjà posé, ne bouge pas. Bleu clair: proposé (arche comprise).', 'Pointillé bleu: à pied par l\'arche. Pointillé gris: à pied par le passage de l\'arrêt (y 379).'):
        o.append('<text x="860" y="%d" font-size="13" font-family="sans-serif" fill="#231A17">%s</text>' % (y, t))
        y += 22
    return '\n'.join(o + ['</svg>'])


if __name__ == '__main__':
    for nom, v, m_ in CONTROLES:
        print('%-70s %.2f (min %.2f)' % (nom, v, m_))
        if v < m_ - 1e-9:
            raise SystemExit('ne tient pas: ' + nom)
    for nom, p in AXES.items():
        print(nom, 'fin', [round(v, 1) for v in p[-1]], 'courbe finie en', [round(v, 1) for v in p[N + int((CENTRE[0] - VOIES[nom]) * ANGLE / 0.5)]])
    open(os.path.join(ICI, 'rampe-du-tram.svg'), 'w', encoding='utf-8').write(dessin())
