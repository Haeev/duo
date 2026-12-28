"""Petits décors du bourg qui change (2026-12-04): pot de fleurs, jardinière de fenêtre, corde à
linge avec son linge, sacs de farine empilés. Cahier: `docs/jeux/jeu-1/refonte/bourg-qui-change.md`.

Repères: origine au centre de l'emprise, au sol, x vers l'est, +z vers l'avant (rotation 0).
La jardinière est murale: son dos est contre le mur, en z = -0,5, comme les autres objets muraux.

Raisons d'être:
- le pot est un pot de terre cuite de 26 cm (lèvre de 35 cm) avec un géranium: il garde un seuil
  habité, on ne plante pas un pot devant une porte que personne n'ouvre;
- la jardinière (0,9 x 0,2 x 0,22) pose son fond à 1,0 m, l'appui d'une fenêtre de rez-de-chaussée:
  deux équerres de fer la tiennent au mur, les fleurs retombent devant;
- la corde tient à hauteur de bras levé (1,78 m aux poteaux, elle fléchit de 6 cm au milieu): les
  draps de 0,9 x 1,2 y sont pincés par deux pinces de bois, leur bas à un demi-mètre du sol;
- un sac de farine de 50 kg se couche: 42 cm de large, 20 cm d'épaisseur, 60 cm de long, col lié
  d'une ficelle; la pile alterne (deux dessous, un dessus en travers) comme on les range.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import boite, colonne
from formes import at, entre, penche, ton


# ---------------------------------------------------------------------- pot de fleurs
def _pot(s, ctx):
    from mobilier import revolution  # import tardif: mobilier.py importe ce module

    cuite = ctx.tons("terre_cuite")
    # Pot: fond étroit, lèvre de 35 cm, bourrelet de lèvre en saillie; le dessus est la terre, 2,5 cm
    # sous la lèvre (marche rentrante du profil: pas de dedans de pot vu de dos).
    revolution(s, [(0.0, 0.1), (0.2, 0.15), (0.205, 0.16), (0.26, 0.175), (0.26, 0.15), (0.235, 0.15)], 12, "terre", [cuite[0], cuite[1]], haut=ctx.un("terre_billon_dessus"), bas=ton(cuite[1], 0.8))
    # Géranium: touffe de feuilles rondes, tiges et fleurs en ombelles.
    s.touffe(0.0, 0.29, 0.0, 0.15, 2.0, ctx.tons("feuille_potager"), festons=4, segments=9, dome=0.8, dents=0.1, laches=0, fond=0.78)
    fleurs = ctx.tons("geranium")
    for k, (x, z, h) in enumerate(((-0.06, 0.03, 0.55), (0.07, -0.03, 0.57), (0.0, 0.08, 0.5), (0.02, -0.07, 0.52))):
        s.tube([(x * 0.7, 0.34, z * 0.7, 0.007), (x, h - 0.045, z, 0.006)], 5, "tige", ctx.un("tige"), rond=True)
        s.octa(0.05, 0.036, 0.05, at(x, h, z), "fleur", fleurs[k % len(fleurs)])


# ---------------------------------------------------------------------- jardinière de fenêtre
def _jardiniere(s, ctx):
    bois = ctx.tons("bois_meuble")
    fer = ctx.un("fer")
    z0, z1 = -0.5, -0.3
    zm = (z0 + z1) / 2
    # Caisse de planches (0,9 x 0,2 x 0,18), fond à 1,0 m (appui de la fenêtre), fermée de partout;
    # la terre est une dalle posée dessus, en retrait de 2 cm.
    boite(s, -0.45, 0.45, 1.0, 1.18, z0, z1, "bois", bois[0], tremble=0.0, sans="")
    boite(s, -0.43, 0.43, 1.176, 1.215, z0 + 0.02, z1 - 0.02, "terre", ctx.un("terre_billon"), tremble=0.0, sans="y-", dessus=ctx.un("terre_billon_dessus"))
    # Deux équerres de fer sous la caisse, contre le mur.
    for x in (-0.3, 0.3):
        boite(s, x - 0.012, x + 0.012, 0.9, 1.0, z0, z0 + 0.02, "metal", fer, tremble=0.0, sans="y+")
    fleurs = ctx.tons("geranium")
    for k, x in enumerate((-0.28, 0.0, 0.28)):
        yf = 1.4 + (k % 2) * 0.03
        s.touffe(x, 1.23, zm + 0.02, 0.08, 5.0 + k * 2.1, ctx.tons("feuille_potager"), festons=3, segments=8, dome=0.8, laches=0)
        s.tube([(x, 1.27, zm + 0.02, 0.006), (x, yf - 0.025, zm + 0.02, 0.005)], 5, "tige", ctx.un("tige"), rond=True)
        s.octa(0.045, 0.034, 0.045, at(x, yf, zm + 0.02), "fleur", fleurs[k % len(fleurs)])
    # Feuilles retombant devant la caisse.
    for x in (-0.36, -0.1, 0.18, 0.38):
        s.feuille((x, 1.16, z1), (0.0, -0.8, 0.6), 0.1, 0.06, "feuillage", ctx.un("feuille_potager", x * 10), cambre=0.2)


# ---------------------------------------------------------------------- corde à linge
def _corde(s, ctx):
    pied, haut, bout = 0.045, 1.85, 1.5
    for sg in (-1, 1):
        colonne(s, sg * bout, 0.0, 0.0, haut, pied, 6, "bois", ctx.un("bois_grise", sg), dessus=ctx.un("bois_coupe"))

    def corde_y(x: float) -> float:
        return 1.78 - 0.06 * (1 - (x / bout) ** 2)

    xs = np.linspace(-bout + 0.02, bout - 0.02, 9)
    s.tube([(float(x), corde_y(float(x)), 0.0, 0.007) for x in xs], 5, "metal", ctx.un("osier", 2), bouts=(True, True), rond=True)
    draps = ((-0.97, 0.9, ctx.un("creme")), (0.0, 0.84, ctx.tons("etoffes")[1]), (0.97, 0.9, ctx.un("papier")))
    for k, (cx, large, teinte) in enumerate(draps):
        haut_drap = 1.2
        y1 = corde_y(cx) - 0.02
        boite(s, cx - large / 2, cx + large / 2, y1 - haut_drap, y1, -0.007, 0.007, "etoffe", teinte, tremble=0.0, sans="")
        # Ourlet du bas: une bande plus sombre collée au drap.
        boite(s, cx - large / 2, cx + large / 2, y1 - haut_drap, y1 - haut_drap + 0.04, 0.006, 0.0075, "etoffe", ton(teinte, 0.88), tremble=0.0, sans="")
        # Deux pinces de bois à cheval sur la corde et le haut du drap, devant lui.
        for dx in (-0.3, 0.3):
            x = cx + dx
            boite(s, x - 0.012, x + 0.012, y1 - 0.045, corde_y(x) + 0.006, 0.004, 0.024, "bois", ctx.un("bois_clair", k), tremble=0.0, sans="")


# ---------------------------------------------------------------------- sacs de farine
def _sac(s, ctx, x, y, z, long, large, haut, cap, teinte, bande, cou=True, graine=0.0):
    """Sac couché de long en large (axe z local, cap en radians autour de y): coussin à section
    arrondie, fond plat, col lié d'une ficelle au bout (+z local), bande peinte au milieu."""
    p, n_ang = 4.0, 12
    rings = ((-1.0, 0.8), (-0.6, 0.97), (0.0, 1.0), (0.6, 0.97), (1.0, 0.8))
    v, faces, couleurs = [], [], []
    for t, f in rings:
        for k in range(n_ang):
            a = k / n_ang * math.tau
            c, sn = math.cos(a), math.sin(a)
            r = (abs(c) ** p + abs(sn) ** p) ** (-1 / p)
            v.append((c * r * large / 2 * f, sn * r * haut / 2 * f, t * long / 2))
    for i in range(len(rings) - 1):
        for k in range(n_ang):
            j = (k + 1) % n_ang
            faces.append((i * n_ang + k, i * n_ang + j, (i + 1) * n_ang + j, (i + 1) * n_ang + k))
            couleurs.append(bande if i in (1, 2) else ton(teinte, 0.97 + 0.06 * entre(0, 1, graine + i * 3 + k)))
    for i in (0, len(rings) - 1):
        faces.append(tuple(i * n_ang + k for k in range(n_ang)))
        couleurs.append(ton(teinte, 0.92))
    m = at(x, y + haut / 2, z, cap)
    s.morceau(v, faces, "etoffe", couleurs, matrice=m, coeur=(0, 0, 0), lisse=True, sol=False)
    if cou:
        zc = long / 2
        pts = [(0.0, 0.0, zc, 0.06), (0.0, 0.0, zc + 0.05, 0.045), (0.0, 0.0, zc + 0.09, 0.043), (0.0, 0.0, zc + 0.14, 0.07)]
        s.tube(pts, 6, "etoffe", ton(teinte, 0.96), matrice=m, bouts=(False, True))
        s.tube([(0.0, 0.0, zc + 0.055, 0.052), (0.0, 0.0, zc + 0.075, 0.052)], 6, "etoffe", ctx.un("cuir"), matrice=m, bouts=(True, True))


def _sacs(s, ctx):
    toile = ctx.tons("toile")
    rouge = ctx.un("peint_rouge")
    long, large, haut = 0.6, 0.42, 0.2
    _sac(s, ctx, -0.215, 0.0, 0.0, long, large, haut, 0.0, toile[0], rouge, graine=1.0)
    _sac(s, ctx, 0.215, 0.0, -0.01, long, large, haut, 0.0, ton(toile[0], 1.03), ctx.tons("etoffes")[1], graine=2.0)
    # Sac du dessus: en travers, son col vers l'est.
    _sac(s, ctx, 0.0, haut - 0.004, 0.0, long, large, haut, math.pi / 2, toile[1], rouge, graine=3.0)


# ---------------------------------------------------------------------- muret de moellons
def muret(s, ctx, longueur=1.0):
    """Module de muret de 1 m, ou pan de `longueur` d'un seul tenant (un seul appel de dessin) (revue 8, N21, 2026-12-05): même appareil que l'édicule de l'escalier
    du tunnel et que les murets du portillon de la berge (matériau `moellon`, teintes
    `pierre_claire`), 0,4 m d'épaisseur, 1 m de haut sous une couvertine de 5 cm qui déborde de
    3 cm. Les modules se posent bout à bout; les bouts sont fermés, car celui d'un muret qui bute
    sur des arbres ou un talus reste visible."""
    pierre = ctx.tons("pierre_claire")
    d = longueur / 2
    boite(s, -d, d, 0.0, 0.95, -0.2, 0.2, "moellon", pierre[0], tremble=0.0, sans="y-")
    boite(s, -d, d, 0.95, 1.0, -0.23, 0.23, "moellon", pierre[2], tremble=0.0, sans="y-", dessus=ctx.un("pierre_dessus"))


def _muret_d_angle(s, ctx):
    """L'angle de deux pans de muret, dans sa case de 1 m: une branche vers +x, une vers +z, chacune
    jusqu'au bord de la case où le pan voisin commence. Sans lui, deux pans laissent 30 cm de jour."""
    pierre = ctx.tons("pierre_claire")
    boite(s, -0.2, 0.5, 0.0, 0.95, -0.2, 0.2, "moellon", pierre[0], tremble=0.0, sans="y-")
    boite(s, -0.2, 0.2, 0.0, 0.95, 0.2, 0.5, "moellon", pierre[0], tremble=0.0, sans="y-z-")
    dessus = ctx.un("pierre_dessus")
    boite(s, -0.23, 0.5, 0.95, 1.0, -0.23, 0.23, "moellon", pierre[2], tremble=0.0, sans="y-", dessus=dessus)
    boite(s, -0.23, 0.23, 0.95, 1.0, 0.23, 0.5, "moellon", pierre[2], tremble=0.0, sans="y-z-", dessus=dessus)


DECOR_BOURG = {
    "muret": muret,
    "muret-d-angle": _muret_d_angle,
    "pot-de-fleurs": _pot,
    "jardiniere-de-fenetre": _jardiniere,
    "corde-a-linge": _corde,
    "sacs-de-farine": _sacs,
}
