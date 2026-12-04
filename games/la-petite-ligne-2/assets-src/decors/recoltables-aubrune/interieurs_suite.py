"""Objets d'intérieur d'Aubrune, suite (relevé du 2026-12-04 après l'ameublement de huit intérieurs):
église, clocher, halte, ferme, moulin, atelier de Basile.

Mêmes règles que `interieurs.py`: origine au centre de l'emprise, au plancher; avant vers +z; un
objet mural a son dos à z = -0,5 (hauteurs comptées depuis le plancher). Chaque pièce touche la
voisine (joint de 2 mm au plus) ou s'y enfonce: rien ne flotte, rien n'en traverse une autre.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import barre, boite, colonne, orientees
from formes import Atelier, at, ton
from mobilier import _cuve_ronde, revolution

MUR = -0.5


def _poutre(s: Atelier, a, b, larg, ep, mat, couleur, ref=(1.0, 0.0, 0.0), dessus=None):
    """Pièce de bois ou de fer à section rectangulaire d'un point à l'autre (montant d'échelle,
    jambe de chevalet, contreventement). `ref`: sens de la largeur."""
    a, b = np.array(a, float), np.array(b, float)
    u = (b - a) / np.linalg.norm(b - a)
    r = np.array(ref, float)
    r = r - u * np.dot(r, u)
    r /= np.linalg.norm(r)
    n = np.cross(u, r)
    coins = [p + r * larg / 2 * sl + n * ep / 2 * se for p in (a, b) for sl, se in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    faces = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    s.morceau(coins, faces, mat, couleur, coeur=(a + b) / 2, dessus=dessus)


def _fonts(s, ctx):
    # Cuve de pierre taillée à huit pans sur un pied court: la margelle à 1 m, de l'eau bénite à
    # 10 cm sous elle. Un socle large, un fût mince, une cuve qui s'évase: on la lit de loin.
    pierre = [ton(c, 0.9) for c in ctx.tons("pierre")]
    dessus = ton(ctx.un("pierre_dessus"), 0.9)
    revolution(s, [(0.0, 0.3), (0.1, 0.3), (0.1, 0.17), (0.56, 0.13), (0.56, 0.2), (0.7, 0.3), (0.84, 0.38), (1.0, 0.4)], 8, "pierre", [pierre[0], pierre[1 % len(pierre)]],
               haut=None, bas=pierre[0], phase=0.0)
    _cuve_ronde(s, 0.4, (0.34, 0.3), 1.0, 0.9, 8, dessus, ton(pierre[0], 0.8), ctx.un("eau_sombre"), phase=0.0, mat="pierre")


def _confessionnal(s, ctx):
    # Loge du prêtre au milieu (0,6 m, haute de 2 m sous son fronton), un compartiment de pénitent
    # de chaque côté, un rideau sur chacun et un agenouilloir devant. Dos au mur.
    bois = ctx.tons("bois_meuble")
    sombre = ctx.un("bois_sombre")
    clair = ctx.un("bois_clair")
    boite(s, -0.3, 0.3, 0.0, 1.84, -0.5, 0.4, "bois", sombre, dessus=clair, tremble=0.0)
    # Fronton: un prisme triangulaire qui déborde un peu de la loge (de 4 cm sur les côtés).
    s.morceau([(-0.34, 1.83, -0.5), (0.34, 1.83, -0.5), (0.34, 1.83, 0.43), (-0.34, 1.83, 0.43), (0.0, 1.99, -0.5), (0.0, 1.99, 0.43)],
              [(0, 1, 2, 3), (0, 4, 1), (3, 2, 5), (0, 3, 5, 4), (1, 4, 5, 2)], "bois", ton(sombre, 1.08), coeur=(0, 1.9, -0.03), dessus=clair)
    # Porte de la loge: un panneau en relief sur la face avant, sa poignée de laiton.
    boite(s, -0.2, 0.2, 0.12, 1.7, 0.398, 0.415, "bois", bois[0], sans="y- z-", tremble=0.0)
    boite(s, -0.13, 0.13, 0.3, 1.2, 0.413, 0.425, "bois", ton(bois[0], 1.15), sans="y- z-", tremble=0.0)
    s.octa(0.014, 0.014, 0.014, at(0.16, 0.95, 0.42), "metal", ctx.un("laiton"))
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.298, sx * 0.6))
        boite(s, xa, xb, 0.0, 1.4, -0.5, 0.2, "bois", bois[1 % len(bois)], dessus=clair, tremble=0.0)
        xa, xb = sorted((sx * 0.33, sx * 0.57))
        boite(s, xa, xb, 0.3, 1.3, 0.198, 0.213, "etoffe", ctx.un("velours"), sans="y- z-", tremble=0.0)
        boite(s, xa, xb, 0.0, 0.2, 0.198, 0.4, "bois", sombre, tremble=0.0)


def _porte_cierges(s, ctx):
    # Fer forgé: trois jambes qui s'écartent, un fût, un plateau rond où l'on plante les petits
    # cierges (un pour chaque intention); la plupart brûlent.
    fer = ctx.tons("fer")
    cire = ctx.un("cire")
    barre(s, (0, 0.04, 0), (0, 0.95, 0), 0.026, 6, "metal", fer[0], bouts=(True, True))
    for k in range(3):
        a = k / 3 * math.tau + 0.5
        barre(s, (math.cos(a) * 0.02, 0.4, math.sin(a) * 0.02), (math.cos(a) * 0.27, 0.0, math.sin(a) * 0.27), 0.018, 4, "metal", fer[1 % len(fer)], bouts=(True, True))
    revolution(s, [(0.92, 0.1), (0.95, 0.25), (0.99, 0.26)], 8, "metal", [fer[0], fer[1 % len(fer)]], haut=fer[1 % len(fer)], bas=fer[0], phase=0.0)
    places = [(0.0, 0.0)] + [(math.cos(k / 6 * math.tau) * 0.17, math.sin(k / 6 * math.tau) * 0.17) for k in range(6)]
    for k, (x, z) in enumerate(places):
        barre(s, (x, 0.985, z), (x, 1.07 - 0.01 * (k % 3), z), 0.014, 4, "etoffe", cire, bouts=(False, True))
        if k % 4 != 3:
            s.octa(0.012, 0.022, 0.012, at(x, 1.09 - 0.01 * (k % 3), z), "flamme", ctx.un("flamme_coeur"))


def _echelle(s, ctx):
    # Échelle de meunier: deux montants de chêne de 2,5 m, huit échelons, le haut contre le mur,
    # le pied à 50 cm (la pente d'une échelle qu'on monte sans la tenir).
    bois = ctx.tons("bois_grise")
    zt, zf = MUR + 0.03, MUR + 0.51
    for sx in (-1, 1):
        _poutre(s, (sx * 0.24, 0.0, zf), (sx * 0.24, 2.5, zt), 0.06, 0.036, "bois", bois[0])
    for k in range(8):
        y = 0.3 + k * 0.28
        z = zf + (zt - zf) * y / 2.5
        boite(s, -0.225, 0.225, y - 0.015, y + 0.015, z - 0.013, z + 0.013, "bois", bois[(1 + k) % len(bois)], sans="", tremble=0.0)


def _corde_brute(s, ctx):
    # Corde du sonneur, pendue du plafond (le rendu colle le haut du modèle au plafond): origine sur
    # l'axe de la corde, 2,4 m de haut. Une poulie de fer sous une chape scellée en haut, la corde
    # de chanvre (4 cm) qui en descend tout droit, une poignée de laine rouge et crème (le « sally »,
    # 30 cm, de 1,15 à 1,45 m: à hauteur de main), et le bout de la corde qui pend jusqu'à 1 m du sol.
    fer = ctx.un("fer")
    chanvre = ctx.un("paille", 1)
    laine = ctx.un("peint_rouge")
    creme = ctx.un("creme")
    boite(s, -0.045, 0.045, 3.37, 3.4, -0.05, 0.05, "metal", fer, sans="", tremble=0.0)
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.045, sx * 0.03))
        boite(s, xa, xb, 3.29, 3.372, -0.03, 0.03, "metal", fer, sans="", tremble=0.0)
    with s.groupe(at(0.0, 3.32, 0.0, rz=math.pi / 2)):
        s.tube([(0.0, -0.029, 0.0, 0.065), (0.0, 0.029, 0.0, 0.065)], 10, "metal", ton(fer, 1.35), bouts=(True, True))
    s.tube([(0.0, 3.29, 0.0, 0.028), (0.0, 1.42, 0.0, 0.028)], 5, "etoffe", chanvre, bouts=(False, True))
    # Poignée de laine: trois bandes, rouge, crème, rouge, plus grosses que la corde.
    for k, (y0, y1, c) in enumerate(((1.45, 1.35, laine), (1.35, 1.25, creme), (1.25, 1.15, laine))):
        s.tube([(0.0, y0, 0.0, 0.05), (0.0, y1, 0.0, 0.05)], 6, "etoffe", c, bouts=(True, True))
    s.tube([(0.0, 1.17, 0.0, 0.028), (0.0, 1.0, 0.0, 0.022)], 5, "etoffe", chanvre, bouts=(False, True))


def _corde(s, ctx):
    # Origine au bout pendant de la corde: le rendu colle le HAUT du modèle (2,4 m) au plafond, donc
    # sous 3,4 m de plafond le bout est à 1 m du sol et la poignée (0,15 à 0,45 m du modèle) à 1,15 et 1,45 m.
    with s.groupe(at(0.0, -1.0, 0.0)):
        _corde_brute(s, ctx)


def _malle(s, ctx):
    # Malle de voyage: caisse de planches sur quatre patins, couvercle bombé (un arc de 20 cm de
    # flèche, plus qu'un coffre), trois bandes de fer sur le couvercle, serrure devant, deux poignées.
    bois = ctx.tons("bois_meuble")
    fer = ctx.tons("fer")
    for sx in (-1, 1):
        for sz in (-1, 1):
            boite(s, sx * 0.4 - 0.04, sx * 0.4 + 0.04, 0.0, 0.05, sz * 0.2 - 0.04, sz * 0.2 + 0.04, "bois", bois[2 % len(bois)], tremble=0.0)
    boite(s, -0.45, 0.45, 0.04, 0.3, -0.25, 0.25, "bois", bois[0], tremble=0.0)
    for x in (-0.38, 0.38):
        boite(s, x - 0.025, x + 0.025, 0.04, 0.3, 0.248, 0.262, "metal", fer[0], sans="y- z-", tremble=0.0)
        boite(s, x - 0.025, x + 0.025, 0.04, 0.3, -0.262, -0.248, "metal", fer[0], sans="y- z+", tremble=0.0)
    rayon, flèche = 0.269, 0.2
    cy = 0.296 + flèche - rayon
    demi = math.asin(0.26 / rayon)
    angles = [-demi + 2 * demi * i / 4 for i in range(5)]

    def prisme(x0, x1, r_ext, r_int, mat, couleur, dessus=None):
        """Segment d'arc plein (`r_int` = 0: le couvercle) ou bande de fer (de `r_int` à `r_ext`),
        entre les plans x0 et x1: un volume fermé, faces tournées vers le dehors."""
        n = len(angles)
        rayons = [r_ext] if r_int == 0 else [r_ext, r_int]
        v = [(x, cy + math.cos(a) * r, math.sin(a) * r) for x in (x0, x1) for r in rayons for a in angles]
        pas = n * len(rayons)
        faces, vers = [], []
        for i in range(n - 1):
            am = (angles[i] + angles[i + 1]) / 2
            radial = np.array((0.0, math.cos(am), math.sin(am)))
            faces.append((i, i + 1, pas + i + 1, pas + i))
            vers.append(radial)
            if r_int != 0:
                faces.append((n + i, n + i + 1, pas + n + i + 1, pas + n + i))
                vers.append(-radial)
                for x, d in ((0, -1.0), (pas, 1.0)):
                    faces.append((x + i, x + i + 1, x + n + i + 1, x + n + i))
                    vers.append(np.array((d, 0.0, 0.0)))
        if r_int == 0:
            faces += [(n - 1, 0, pas, pas + n - 1), tuple(range(n)), tuple(pas + i for i in range(n))]
            vers += [np.array((0.0, -1.0, 0.0)), np.array((-1.0, 0.0, 0.0)), np.array((1.0, 0.0, 0.0))]
        else:
            for k, (a, d) in enumerate(((angles[0], -1.0), (angles[-1], 1.0))):
                i, j = (0, n) if k == 0 else (n - 1, 2 * n - 1)
                faces.append((i, j, pas + j, pas + i))
                vers.append(np.array((0.0, -d * math.sin(a), d * math.cos(a))))
        s.morceau(v, orientees(v, faces, vers), mat, couleur, garde=True, dessus=dessus)

    prisme(-0.45, 0.45, rayon, 0.0, "bois", bois[1 % len(bois)], dessus=ton(bois[1 % len(bois)], 1.12))
    for x in (-0.38, 0.0, 0.38):
        prisme(x - 0.025, x + 0.025, rayon + 0.012, rayon - 0.005, "metal", fer[1 % len(fer)])
    boite(s, -0.045, 0.045, 0.2, 0.29, 0.248, 0.28, "metal", ctx.un("laiton"), sans="y-", tremble=0.0)
    for sx in (-1, 1):
        x = sx * 0.45
        xa, xb = (x - sx * 0.01, x + sx * 0.03)
        s.tube([(xa, 0.22, -0.07, 0.01), (xb, 0.22, -0.07, 0.01), (xb, 0.22, 0.07, 0.01), (xa, 0.22, 0.07, 0.01)], 4, "metal", fer[0], bouts=(True, True))


def _baratte(s, ctx):
    # Baratte à piston: tonneau étroit de douelles, deux cercles de fer, couvercle percé où coulisse
    # le batteur (un manche et une traverse pour les deux mains). 0,9 m, la barattée se fait debout.
    bois = ctx.tons("bois_meuble")
    fer = ctx.un("fer")
    revolution(s, [(0.0, 0.19), (0.66, 0.14)], 7, "bois", [bois[0], bois[1 % len(bois)], ctx.un("bois_clair", 1)], haut=None, bas=bois[2 % len(bois)],
               cercles=((0.03, 0.08), (0.52, 0.57)), cercle_couleur=fer, phase=0.0)
    s.tube([(0, 0.652, 0, 0.15), (0, 0.7, 0, 0.15)], 7, "bois", ctx.un("bois_clair"), bouts=(True, True), coupe=ctx.un("bois_clair", 2))
    barre(s, (0, 0.69, 0), (0, 0.89, 0), 0.02, 5, "bois", ctx.un("bois_clair", 1), bouts=(True, True))
    boite(s, -0.1, 0.1, 0.86, 0.9, -0.02, 0.02, "bois", ctx.un("bois_clair", 2), tremble=0.0, sans="")


def _bascule(s, ctx):
    # Bascule de meunier: un plateau de planches sur un cadre de fer pour poser le sac, un montant
    # derrière, un fléau de fer qui porte le poids; une bielle le relie au plateau.
    fer = ctx.tons("fer")
    boite(s, -0.38, 0.38, 0.0, 0.05, -0.3, 0.24, "metal", fer[0], tremble=0.0)
    boite(s, -0.34, 0.34, 0.052, 0.11, -0.26, 0.2, "bois", ctx.un("bois_clair"), dessus=ctx.un("bois_clair", 1), tremble=0.0)
    boite(s, -0.1, 0.1, 0.0, 0.04, -0.4, -0.296, "metal", fer[1 % len(fer)], tremble=0.0)
    boite(s, -0.035, 0.035, 0.038, 1.2, -0.38, -0.32, "metal", fer[0], tremble=0.0)
    boite(s, -0.5, 0.42, 1.12, 1.15, -0.318, -0.282, "metal", fer[1 % len(fer)], sans="", tremble=0.0)
    barre(s, (-0.42, 1.125, -0.3), (-0.3, 0.1, -0.2), 0.012, 4, "metal", fer[1 % len(fer)], bouts=(True, True))
    colonne(s, 0.24, -0.3, 1.0, 1.118, 0.05, 6, "metal", fer[1 % len(fer)])


def _chevalet(s, ctx):
    # Chevalet de sciage: deux croix de bois (dans chaque croix, deux jambes l'une contre l'autre,
    # croisées au tiers de leur hauteur), une traverse, et une bille de chêne dans la fourche.
    bois = ctx.tons("bois_meuble")
    for sx in (-1, 1):
        for k, sz in enumerate((-1, 1)):
            x = sx * 0.3 + (k - 0.5) * 0.054
            _poutre(s, (x, 0.014, sz * 0.25), (x, 0.75, -sz * 0.2), 0.05, 0.045, "bois", bois[k % len(bois)], dessus=ctx.un("bois_clair"))
    boite(s, -0.262, 0.262, 0.402, 0.432, -0.01, 0.01, "bois", bois[2 % len(bois)], tremble=0.0, sans="x+ x-")
    s.tube([(-0.5, 0.628, 0.0, 0.1), (0.5, 0.628, 0.0, 0.1)], 6, "bois", ctx.un("ecorce_chene"), bouts=(True, True), coupe=ctx.un("bois_coupe"))


def _planches(s, ctx):
    # Pile de planches de chêne qui sèchent: cinq rangs de planches de 4 cm, séparés par des lattes
    # (l'air passe entre les rangs), le tout sur trois cales de bois.
    bois = ctx.tons("bois_clair")
    for x in (-0.85, 0.0, 0.85):
        boite(s, x - 0.04, x + 0.04, 0.0, 0.052, -0.28, 0.28, "bois", ctx.un("bois_meuble", 1), tremble=0.0)
    for rang in range(5):
        y = 0.05 + rang * 0.075
        boite(s, -1.0, 1.0, y, y + 0.04, -0.3, 0.3, "bois", bois[rang % len(bois)], dessus=ton(bois[(rang + 1) % len(bois)], 1.06), tremble=0.0)
        if rang < 4:
            for x in (-0.85, 0.0, 0.85):
                boite(s, x - 0.03, x + 0.03, y + 0.038, y + 0.077, -0.26, 0.26, "bois", ctx.un("bois_meuble", 2), tremble=0.0)


def _chantier(s, ctx):
    # Carcasse de buffet sans portes ni dessus fini: deux flancs, deux tablettes, deux traverses
    # en tête (le plateau se pose à la fin), une planche de fond clouée au bas, une planche de
    # contreventement provisoire clouée derrière. Bois neuf, clair.
    clair = ctx.tons("bois_clair")
    bois = ctx.un("bois_meuble")
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.5, sx * 0.47))
        boite(s, xa, xb, 0.0, 0.9, -0.25, 0.25, "bois", clair[0], tremble=0.0)
    for y, prof in ((0.1, 0.24), (0.5, 0.23)):
        boite(s, -0.473, 0.473, y, y + 0.03, -prof, prof, "bois", clair[1 % len(clair)], dessus=ton(clair[0], 1.1), tremble=0.0)
    for z0, z1 in ((-0.245, -0.19), (0.19, 0.245)):
        boite(s, -0.473, 0.473, 0.84, 0.9, z0, z1, "bois", clair[0], tremble=0.0)
    boite(s, -0.473, 0.473, 0.13, 0.3, -0.246, -0.231, "bois", bois, tremble=0.0, sans="y- z+")
    _poutre(s, (-0.49, 0.2, -0.2575), (0.49, 0.84, -0.2575), 0.035, 0.013, "bois", ton(clair[0], 0.8), ref=(0, 0, 1))


SUITE = {
    "fonts-baptismaux": _fonts,
    "confessionnal": _confessionnal,
    "porte-cierges": _porte_cierges,
    "echelle-de-meunier": _echelle,
    "corde-de-cloche": _corde,
    "malle-de-voyage": _malle,
    "baratte": _baratte,
    "bascule": _bascule,
    "chevalet-de-sciage": _chevalet,
    "pile-de-planches": _planches,
    "meuble-en-chantier": _chantier,
}
