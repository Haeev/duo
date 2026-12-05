"""Modèles de la quatrième revue visuelle (2026-12-05, manque n° 5: « trappe et goulotte au-dessus
des meules non faites »): l'étage du moulin reçoit la trémie où l'on verse le grain et la trappe
par où montent les sacs. Cahier: `docs/jeux/jeu-1/refonte/revue-visuelle-4-2026-12-05.md`. Le
coursier et l'enseigne de forge de cette revue (N1, enseigne illisible à la caméra du jeu) sont
retouchés dans `decors_revue3.py`, d'où ils viennent.

Repères: origine au centre de l'emprise (1 x 1), au plancher, x vers l'est, +z vers l'avant
(rotation 0: le sud). Chaque pièce touche sa voisine (joint de 1 à 3 mm) ou s'y enfonce par un
bout sans la traverser. Rien sous le plancher: ce qui y descend s'arrête sur une trémie de
plancher (chevêtre et trou sombre), le plancher n'est pas percé pour de bon.

Raisons d'être (cotes):
- trémie du moulin: au grenier, à l'aplomb des meules du rez-de-chaussée (le moulin à l'anglaise
  monte le grain en haut, la gravité le descend). Trémie de planches en pyramide renversée de 0,92 m
  au carré en haut, bord à 1,16 m (on y vide un sac de 50 kg depuis l'épaule sans le hisser), blé au
  ras à 1,08 m; elle repose par ses flancs sur la ceinture d'un bâti de quatre pieds (0,85 m) tenus
  par deux entretoises. Son fond verse dans une goulotte de planches qui descend en biais vers le
  coin nord-est de la case et entre dans le plancher par un chevêtre: en rotation 0, posée dans la
  case au sud-ouest de l'axe des meules, la goulotte tombe à 0,3 m de l'oeillard, dans la trémie
  des meules d'en bas (1,1 m de côté);
- trappe à sacs: trou de 0,66 m au carré dans le plancher (un sac de 50 kg y passe avec du jeu),
  cerné d'un chevêtre de 8 cm; l'abattant de trois planches et deux barres est relevé contre le
  bord nord, penché de 8 degrés vers l'arrière (il tient seul, ses pentures en bas). Potence de
  chêne sur le bord ouest, bras à 1,90 m (la poulie au-dessus de la tête, le sac sort du trou et
  se pose à côté), jambe de force; poulie dans sa chape de fer au-dessus du milieu du trou, corde
  de chanvre: un brin descend au sac qui monte, l'autre au taquet du poteau où l'on tire.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import barre, boite, orientees
from formes import Atelier, at, ton


# ---------------------------------------------------------------------- outils
def _boite_axes(s: Atelier, o, a, b, c, mat, couleur, dessus=None):
    """Boîte orientée: coin `o`, arêtes `a`, `b`, `c` (vecteurs), six faces."""
    o, a, b, c = (np.array(v, dtype=float) for v in (o, a, b, c))
    v = [o, o + a, o + a + b, o + b, o + c, o + a + c, o + a + b + c, o + b + c]
    faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    s.morceau([tuple(p) for p in v], faces, mat, couleur, dessus=dessus, coeur=tuple(o + (a + b + c) / 2))


def _chevetre(s: Atelier, ctx, cx, cz, dedans, dehors, haut):
    """Chevêtre de plancher: quatre planches autour d'un trou carré de demi-côté `dedans`, trou
    sombre au fond (plus clair sur les deux bords du fond, vus de la caméra: la profondeur)."""
    bois = ctx.tons("bois_meuble")
    for sz in (-1, 1):
        za, zb = sorted((cz + sz * dedans, cz + sz * dehors))
        boite(s, cx - dehors, cx + dehors, 0.0, haut, za, zb, "bois", bois[0], tremble=0.0, dessus=bois[2])
    for sx in (-1, 1):
        xa, xb = sorted((cx + sx * dedans, cx + sx * dehors))
        boite(s, xa, xb, 0.0, haut, cz - dedans + 0.002, cz + dedans - 0.002, "bois", bois[1], tremble=0.0, dessus=bois[2])
    d = dedans - 0.001
    y = 0.002
    noir, fond = ctx.un("noir"), ctx.un("fond")
    s.morceau([(cx - d, y, cz - d), (cx + d, y, cz - d), (cx + d, y, cz + d), (cx - d, y, cz + d)], [(0, 1, 2, 3)], "pierre", noir, coeur=(cx, -1.0, cz))
    # Bords du fond (nord et est): le flanc du trou, vu en biais.
    e = d * 0.4
    y2 = 0.003
    s.morceau([(cx - d, y2, cz - d), (cx + d, y2, cz - d), (cx + d - e, y2, cz - d + e), (cx - d + e, y2, cz - d + e)], [(0, 1, 2, 3)], "pierre", fond, coeur=(cx, -1.0, cz))
    s.morceau([(cx + d, y2, cz - d), (cx + d, y2, cz + d), (cx + d - e, y2, cz + d - e), (cx + d - e, y2, cz - d + e)], [(0, 1, 2, 3)], "pierre", ton(fond, 0.85), coeur=(cx, -1.0, cz))


# ---------------------------------------------------------------------- trémie du moulin
def _tremie(s: Atelier, ctx):
    """Revue n° 5, N6: plus de tréteau (on y lisait une petite table). Un caisson de planches
    posé sur le plancher, bord à 0,5 m, dont l'entonnoir plonge dans le plancher (trou sombre au
    fond), au coin nord-est de la case; un sac ouvert appuyé contre son flanc ouest."""
    bois = ctx.tons("bois_meuble")
    cl = ctx.tons("bois_clair")
    paille = ctx.tons("paille")
    toile = ctx.tons("toile")
    tx, tz, ep, haut = 0.22, -0.22, 0.045, 0.5  # (tx, tz): le trou, coin nord-est de la case
    X0, X1, Z0, Z1 = -0.20, 0.495, -0.495, 0.20  # caisson de 0,70 m, calé dans l'angle nord-est
    x0, x1, z0, z1 = X0 + ep, X1 - ep, Z0 + ep, Z1 - ep
    # Caisson: quatre murs de trois planches superposées (joints de 2 mm), sans fond ni pieds.
    pas = haut / 3
    for k in range(3):
        y0, y1 = k * pas + (0.002 if k else 0.0), (k + 1) * pas - (0.002 if k < 2 else 0.0)
        for zz in ((Z0, z0), (z1, Z1)):
            boite(s, X0, X1, y0, y1, zz[0], zz[1], "bois", bois[(k + (zz[0] > 0)) % 2], tremble=0.0, sans="y-", dessus=bois[2])
        for xx in ((X0, x0), (x1, X1)):
            boite(s, xx[0], xx[1], y0, y1, z0 + 0.002, z1 - 0.002, "bois", bois[(k + (xx[0] > 0) + 1) % 2], tremble=0.0, sans="y-", dessus=bois[2])
    # Entonnoir de planches, un peu de biais: de l'arête intérieure du bord (y = 0,47) au trou
    # dans le plancher, au coin nord-est de la case (la goulotte de la fiche).
    yh, yb, hb = 0.47, 0.012, 0.05
    haut_c = [(x0 + 0.002, z0 + 0.002), (x1 - 0.002, z0 + 0.002), (x1 - 0.002, z1 - 0.002), (x0 + 0.002, z1 - 0.002)]
    v = [(x, yh, z) for x, z in haut_c]
    v += [(tx + sx * hb, yb, tz + sz * hb) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    centre = (sum(p[0] for p in haut_c) / 4, sum(p[1] for p in haut_c) / 4)
    faces, vers, teintes = [], [], []
    for i in range(4):
        j = (i + 1) % 4
        mx = (v[i][0] + v[j][0]) / 2 - centre[0]
        mz = (v[i][2] + v[j][2]) / 2 - centre[1]
        faces.append((i, j, 4 + j, 4 + i))
        vers.append(np.array((-mx, 0.6, -mz)))
        teintes.append(cl[i % len(cl)])
    s.morceau(v, orientees(v, faces, vers), "bois", teintes, garde=True)
    # Trou sombre au fond: la goulotte descend dans le plancher, aux meules (rien n'est dessous).
    noir = ctx.un("noir")
    s.morceau([(tx - hb, yb + 0.001, tz - hb), (tx + hb, yb + 0.001, tz - hb), (tx + hb, yb + 0.001, tz + hb), (tx - hb, yb + 0.001, tz + hb)],
              [(0, 1, 2, 3)], "pierre", noir, coeur=(tx, -1.0, tz))
    # Blé: volume plein qui épouse l'entonnoir (flancs sur les planches), surface creusée en
    # cuvette vers le trou, 11 cm sous le bord.
    yg, k = 0.36, 0.76
    g = [(tx + (x - tx) * k, yg, tz + (z - tz) * k) for x, z in haut_c] + [(tx, 0.25, tz)]
    g += [(tx + sx * hb * 0.97, yb + 0.003, tz + sz * hb * 0.97) for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    gf = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)] + [(i, (i + 1) % 4, 5 + (i + 1) % 4, 5 + i) for i in range(4)] + [(5, 6, 7, 8)]
    gv = [np.array((0.0, 1.0, 0.0))] * 4 + [np.array((g[i][0] - tx, 0.0, g[i][2] - tz)) for i in range(4)] + [np.array((0.0, -1.0, 0.0))]
    s.morceau(g, orientees(g, gf, gv), "bois", [paille[0], paille[1], paille[0], paille[1]] + [paille[1]] * 5, garde=True)
    # Sac de toile ouvert, appuyé contre le flanc ouest du caisson: il penche vers lui au-dessus
    # du bord, le haut roulé en collerette, le grain au ras de la bouche.
    zs = -0.14
    anneaux = [(-0.37, 0.0, zs, 0.10), (-0.365, 0.15, zs, 0.13), (-0.355, 0.35, zs, 0.14), (-0.345, 0.50, zs, 0.14),
               (-0.30, 0.58, zs, 0.14), (-0.265, 0.68, zs, 0.125), (-0.25, 0.73, zs, 0.14)]
    s.tube(anneaux, 8, "etoffe", toile[0], bouts=(True, True), coupe=paille[0])
    return {}


# ---------------------------------------------------------------------- trappe à sacs
def _trappe(s: Atelier, ctx):
    bois = ctx.tons("bois_meuble")
    chene = ctx.un("bois_sombre")
    clair = ctx.un("bois_clair")
    grise = ctx.tons("bois_grise")
    fer = ctx.tons("fer")
    corde = ctx.tons("toile")
    # Trou de 0,66 m, chevêtre de 8 cm et 2,5 cm d'épaisseur.
    D, E, H = 0.33, 0.41, 0.025
    _chevetre(s, ctx, 0.0, 0.0, D, E, H)
    # Abattant relevé contre le bord nord, penché de 8 degrés en arrière: trois planches et deux
    # barres sur la face qui regardait le trou (elle regarde le sud), pentures de fer en bas.
    a = math.radians(8.0)
    haut = np.array((0.0, math.cos(a), -math.sin(a)))
    epais = np.array((0.0, math.sin(a), math.cos(a)))
    base = np.array((0.0, H + 0.001, -D - 0.035 - 0.002))
    for k in range(3):
        x0 = -D + k * (2 * D / 3) + 0.0015
        _boite_axes(s, base + (x0, 0.0, 0.0), (2 * D / 3 - 0.003, 0.0, 0.0), haut * 0.66, epais * 0.035, "bois", bois[k % len(bois)], dessus=bois[2])
    for t in (0.26, 0.52):
        _boite_axes(s, base + (-D + 0.04, 0.0, 0.0) + haut * t + epais * 0.036, (2 * D - 0.08, 0.0, 0.0), haut * 0.08, epais * 0.025, "bois", ton(bois[0], 0.8))
    for sx in (-1, 1):
        x0 = sx * 0.2 - 0.02
        _boite_axes(s, base + (x0, 0.0, 0.0) + haut * 0.02 + epais * 0.036, (0.04, 0.0, 0.0), haut * 0.2, epais * 0.008, "metal", fer[0])
    # Potence de chêne au bord ouest: poteau, bras dessus, jambe de force.
    px0, px1 = -0.49, -0.414
    boite(s, px0, px1, 0.0, 1.9, -0.038, 0.038, "bois", chene, tremble=0.0, sans="y-", dessus=clair)
    boite(s, px0, 0.06, 1.902, 1.98, -0.035, 0.035, "bois", chene, tremble=0.0, sans="", dessus=clair)
    barre(s, (px1 - 0.02, 1.48, 0.0), (-0.13, 1.92, 0.0), 0.024, 4, "bois", grise[1])
    # Taquet sur la face est du poteau, où le brin tiré se tourne.
    boite(s, px1 + 0.001, px1 + 0.04, 0.98, 1.12, -0.05, 0.05, "bois", grise[2], tremble=0.0, sans="")
    # Chape de fer sous le bras, poulie entre ses deux joues (1 mm de jeu).
    xp, yp, rp = -0.08, 1.74, 0.08
    for sz in (-1, 1):
        za, zb = sorted((sz * 0.028, sz * 0.036))
        boite(s, xp - 0.025, xp + 0.025, yp - 0.03, 1.905, za, zb, "metal", fer[1], tremble=0.0, sans="")
    s.tube([(xp, yp, -0.027, rp), (xp, yp, 0.027, rp)], 8, "bois", grise[2], bouts=(True, True), coupe=ton(grise[2], 0.8))
    # Corde: le brin du sac tombe du bord est de la poulie au milieu du trou, l'autre va au taquet.
    barre(s, (xp + rp - 0.005, yp, 0.0), (xp + rp - 0.005, 0.9, 0.0), 0.011, 4, "etoffe", corde[1], bouts=(False, True))
    barre(s, (xp - rp + 0.005, yp, 0.0), (px1 + 0.02, 1.05, 0.0), 0.011, 4, "etoffe", corde[1], bouts=(False, False))
    # Crochet et sac de toile qui monte, sorti à mi-hauteur du trou.
    xs = xp + rp - 0.005
    s.octa(0.025, 0.03, 0.025, at(xs, 0.885, 0.0), "metal", fer[0])
    toile = ctx.tons("toile")
    s.tube([(xs, 0.36, 0.0, 0.11), (xs, 0.42, 0.0, 0.15), (xs, 0.56, 0.0, 0.16), (xs, 0.7, 0.0, 0.14), (xs, 0.8, 0.0, 0.07), (xs, 0.86, 0.0, 0.03)], 8, "etoffe", toile[0], bouts=(True, True), coupe=toile[1])
    return {}


DECORS_REVUE4 = {
    "tremie-du-moulin": _tremie,
    "trappe-a-sacs": _trappe,
}
