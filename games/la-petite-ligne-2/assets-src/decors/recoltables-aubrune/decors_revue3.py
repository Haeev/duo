"""Modèles de la troisième revue visuelle (2026-12-04, défauts L1, L2, L3, L4, L7, L9 et N6):
coursier encastré du moulin, foyer de forge, enseigne de forge, levier d'aiguille à contrepoids,
roseaux en lames, nénuphars en deux tailles de plus, douche à rideau de toile. Cahier:
`docs/jeux/jeu-1/refonte/revue-visuelle-3-2026-12-04.md`. Remplace le coursier en auge et les
roseaux de `decors_revue2b.py`, le levier à cible ronde de `decors_revue2.py`, la cabine à rideau
crème de `salle_d_eau.py`.

Repères: origine au centre de l'emprise, au sol, x vers l'est, +z vers l'avant (rotation 0), comme
les lots précédents. Un objet mural a son dos contre le mur en z = -0,5 (comme la hotte). Chaque
pièce touche sa voisine (joint de 1 à 3 mm) ou s'y enfonce par un bout sans la traverser.

Raisons d'être (cotes):
- coursier: le fond du bief lui-même, posé au même point que l'axe de la roue (138; 127,6), donc
  sur le fond de l'eau (relief: fond à -0,62 m, surface à -0,30 m, soit l'eau à 32 cm au-dessus de
  l'origine). Deux joues de moellons gris des berges de 34 cm d'épaisseur, arasées à 67 cm (4 cm
  au-dessus du pré: elles prolongent la rive, rien ne monte au-dessus de l'eau qu'elles), qui
  resserrent le canal de 2,24 m à l'entrée (amont, -x) à 1,40 m au droit de la roue (jantes à 1,22
  m: 9 cm de jeu de chaque côté), puis le rouvrent à 2,04 m à la sortie. Sous la roue, la joue
  s'arrête à 1 cm des piles de l'axe (z = 1,05), qui s'y lisent comme des contreforts. Aucun
  fond ni plan d'eau: l'eau est celle du bief. Vanne de chêne en amont, entre deux poteaux plantés
  contre les joues, levée de 8 cm au-dessus de l'eau (l'eau passe dessous), crémaillère passée par
  la fente du chapeau et treuil à manivelle sur le chapeau (manivelle à 1,6 m: on la tourne debout
  sur la joue);
- foyer de forge: aire de brique sombre de 0,96 x 0,88 m à hauteur de hanche (rebord à 0,82 m),
  ouverte dessus: le lit de braise rouge orangé (52 x 44 cm) est cerné de charbon noir, ce qui le
  détache vu de haut; deux flammes courtes (18 cm) au-dessus. Contrecoeur de brique contre le mur
  jusqu'à 1,30 m (la hotte est à 1,80 m). Tuyère de fonte sur le flanc ouest, passée dans une
  échancrure du rebord: son bout extérieur est en x = -0,5, à 0,81 m, là où arrive la buse du
  soufflet (case voisine à l'ouest). Cendrier sombre au bas de la façade;
- enseigne de forge: platine scellée au mur de 0,55 m, potence de 0,95 m (bras à 2,78 m) et sa
  jambe de force, fer à cheval de fer forgé de 50 cm, branches en bas, pendu par un anneau: le bas
  du fer est à 2,12 m (on passe dessous), vu de profil depuis la rue;
- levier d'aiguille: deux bouts de traverse de chêne (12 cm) côte à côte, chaise de fonte, bras de
  fonte bas (axe à 30 cm) couché vers l'est, contrepoids en boule de 16 cm peinte en blanc posé
  sur la traverse; une tringle part vers l'ouest au ras des traverses (elle mène aux lames). Petite
  palette de 26 x 18 cm, blanche à bord noir, à 0,6 m, face à la voie: aucun disque rouge;
- roseaux: douze lames vert-jaune (plus claires que l'herbe) de 0,75 à 1,15 m qui montent puis
  s'arquent vers le dehors (vues de haut, on voit leur dessus et non leur tranche), quatre tiges
  de massette de 6 mm (plus épaisses, l'encre en fait des bâtons noirs) qui portent leur épi brun
  de 22 cm au-dessus des feuilles, entre 1,5 et 1,75 m;
- nénuphars petits: trois feuilles seules de 30 à 50 cm, écartées, sans fleur;
- nénuphars larges: tache de 2 m, neuf feuilles de 24 à 64 cm qui ne se chevauchent pas (l'eau se
  voit entre elles), une fleur ouverte de 20 cm;
- douche: rideau de toile bleu de lin à ourlet crème, plissé (une onde tous les 9 cm: il se lit
  comme une étoffe, plus comme des lattes), tiré sur le flanc libre et le tiers de la façade
  seulement: bac de zinc, caillebotis et pomme se voient de la caméra. Le bas pend à 32 cm, au-dessus
  du rebord du bac. Bac, tuyau, robinet, pomme et tringle sont ceux de la cabine d'avant.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import barre, boite, colonne
from decors_revue2b import _feuille_plate
from formes import Atelier, at, entre, penche, ton


# ---------------------------------------------------------------------- outils
def _prisme_plan(s: Atelier, quad, y0, y1, mat, couleur, dessus=None, sans_bas=True):
    """Prisme droit sur un quadrilatère convexe `quad` de points (x, z), de y0 à y1."""
    v = [(x, y0, z) for x, z in quad] + [(x, y1, z) for x, z in quad]
    faces = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    if not sans_bas:
        faces.append((0, 1, 2, 3))
    s.morceau(v, faces, mat, couleur, dessus=dessus)


def _parallele(ligne, normales, d):
    """Ligne brisée décalée de `d` le long des normales de ses tronçons, avec onglets aux coudes
    (deux tronçons voisins se rejoignent sur le même plan de coupe)."""
    out = []
    for i, (x, z) in enumerate(ligne):
        if i == 0:
            nx, nz = normales[0]
            f = 1.0
        elif i == len(ligne) - 1:
            nx, nz = normales[-1]
            f = 1.0
        else:
            ax, az = normales[i - 1]
            bx, bz = normales[i]
            nx, nz = ax + bx, az + bz
            m = math.hypot(nx, nz)
            nx, nz = nx / m, nz / m
            f = 1.0 / (nx * bx + nz * bz)
        out.append((x + nx * d * f, z + nz * d * f))
    return out


def _lerp(p, q, t):
    return (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)


# ---------------------------------------------------------------------- coursier encastré
# Revue n° 4 (N1): la roue qui tourne au pignon sud est celle du moulin (`batiments-aubrune`, pièce
# « roue » de 5 m, axe à 1,90 m au-dessus du seuil, aubes de 0,29 à 1,31 m du nu du mur), pas le
# repère `mill-wheel` (masqué par le bâtiment). Mesurée sur `moulin.glb`, dans le repère du coursier
# (origine sur le fond, 0,62 m sous le seuil): aubes de z = -1,31 à -0,29, cercle des aubes de rayon
# 2,74 autour de (x 0, y 2,52), nu du mur en z = -1,50. Le mur du moulin tient le canal au nord.
ROUE_Z = (-1.31, -0.29)
ROUE_AXE = (0.0, 2.52)
ROUE_R = 2.74
# Parement de la joue sud: 15 cm des aubes au droit de la roue, évasé en amont et en aval.
# Revue n° 5, N11: la joue va d'un bout à l'autre de l'emprise (x = -2,49 à 2,49), comme l'assise
# maçonnée de la berge du plan (x 135,5 à 140,5): un seul quai, sans redan à l'ouest.
XJ = 2.49
BORD_SUD = ((-XJ, 0.10), (-1.75, -0.14), (1.45, -0.14), (XJ, 0.12))
# Dos de la joue: elle passe sur l'assise de la berge (sol `batiment`, z >= 1,40) jusqu'au bord de
# l'emprise. La terre que le relief remonte contre l'assise (tablier de 0,6 m) dépassait le dallage,
# arasé à 1 cm au-dessus d'elle, en une bande brune entre les deux plateaux: dallage arasé à 2,5 cm
# au-dessus de l'assise (seuil = 0,62 au-dessus de l'origine), qui recouvre son bord de 9 cm.
DOS = 1.49
ARASE = 0.645
XV = -2.38  # vanne: au plus loin en amont dans l'emprise (x >= -2,5) et sous le cercle des aubes


def _prisme_poly(s: Atelier, poly, y0, y1, mat, couleur, dessus=None, sans_bas=True):
    """Prisme droit sur un polygone convexe `poly` de points (x, z), de y0 à y1."""
    n = len(poly)
    v = [(x, y0, z) for x, z in poly] + [(x, y1, z) for x, z in poly]
    faces = [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    if not sans_bas:
        faces.append(tuple(range(n)))
    cx = sum(p[0] for p in poly) / n
    cz = sum(p[1] for p in poly) / n
    s.morceau(v, faces, mat, couleur, dessus=dessus, coeur=(cx, (y0 + y1) / 2, cz))


def _coupe(poly, a, b):
    """Garde la partie du polygone `poly` à gauche de la droite orientée a -> b (Sutherland-Hodgman)."""
    def cote(p):
        return (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        cp, cq = cote(p), cote(q)
        if cp >= 0:
            out.append(p)
        if (cp >= 0) != (cq >= 0):
            t = cp / (cp - cq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def _aire(poly):
    return abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(poly, poly[1:] + poly[:1]))) / 2


def _joue_sud(s: Atelier, ctx):
    """Joue sud en quai de pierre, de la même matière que l'assise de la berge: deux assises sur le
    canal, un couronnement en blocs de 55 cm qui déborde de 3 cm côté eau, puis un dallage en rangs
    décalés jusqu'au dos, tout arasé à `ARASE`. Joints de 3 mm."""
    pierre = ctx.tons("pierre_assise")
    bord = list(BORD_SUD)
    normales = []
    for p, q in zip(bord, bord[1:]):
        dx, dz = q[0] - p[0], q[1] - p[1]
        n = math.hypot(dx, dz)
        nx, nz = -dz / n, dx / n
        if nz < 0:
            nx, nz = -nx, -nz
        normales.append((nx, nz))
    c_in, c_out = _parallele(bord, normales, -0.03), _parallele(bord, normales, 0.34)
    assises = ((0.0, 0.28, pierre[3]), (0.282, 0.56, pierre[1]))
    for k in range(3):
        L = math.hypot(bord[k + 1][0] - bord[k][0], bord[k + 1][1] - bord[k][1])
        e = 0.0015 / L
        ia, ib = _lerp(bord[k], bord[k + 1], e), _lerp(bord[k], bord[k + 1], 1 - e)
        quad = [ia, ib, (ib[0], DOS), (ia[0], DOS)]
        for y0, y1, c in assises:
            _prisme_poly(s, quad, y0, y1, "moellon", c, dessus=pierre[0])
        # Couronnement: blocs d'environ 55 cm le long du parement.
        nb = max(1, round(L / 0.55))
        for i in range(nb):
            t0, t1 = i / nb + e, (i + 1) / nb - e
            bloc = [_lerp(c_in[k], c_in[k + 1], t0), _lerp(c_in[k], c_in[k + 1], t1),
                    _lerp(c_out[k], c_out[k + 1], t1), _lerp(c_out[k], c_out[k + 1], t0)]
            _prisme_poly(s, bloc, 0.562, ARASE, "moellon", pierre[(i + k) % 2 * 2], dessus=pierre[(i + k) % 2 * 2], sans_bas=False)
    # Dallage: rangs de 32 cm, dalles de 50 cm décalées d'un rang à l'autre, coupées par le dos du
    # couronnement (3 mm de joint).
    bornes = [(x, z + 0.003) for x, z in c_out]
    rangs = (0.2, 0.52, 0.84, 1.16, DOS)
    for r in range(len(rangs) - 1):
        za, zb = rangs[r] + (0.0015 if r else 0.0), rangs[r + 1] - 0.0015
        x = -XJ - (0.25 if r % 2 else 0.0)
        i = 0
        while x < XJ:
            xa, xb = max(x, -XJ) + 0.0015, min(x + 0.5, XJ) - 0.0015
            poly = [(xa, za), (xb, za), (xb, zb), (xa, zb)]
            for p, q in zip(bornes, bornes[1:]):
                if poly:
                    # Garder le côté du dos (+z): droite orientée de q vers p.
                    poly = _coupe(poly, q, p)
            if len(poly) >= 3 and _aire(poly) > 0.006:
                ton_dalle = pierre[(i * 3 + r) % 3]
                _prisme_poly(s, poly, 0.562, ARASE - 0.002, "moellon", ton_dalle, dessus=ton_dalle)
            x += 0.5
            i += 1
    return c_in


def _coursier_encastre(s: Atelier, ctx):
    bois = ctx.tons("bois_grise")
    sombre = ctx.un("bois_sombre")
    clair = ctx.un("bois_clair")
    fer = ctx.tons("fer")
    clair_fer = ctx.un("fer_clair")
    c_in = _joue_sud(s, ctx)
    # Face de la joue (couronnement compris) au droit de la vanne.
    t = (XV - c_in[0][0]) / (c_in[1][0] - c_in[0][0])
    z_joue = c_in[0][1] + (c_in[1][1] - c_in[0][1]) * t
    zn0, zn1 = -1.49, -1.39  # poteau nord, contre le nu du mur
    zs0, zs1 = z_joue - 0.102, z_joue - 0.002  # poteau sud, contre la joue (2 mm du couronnement)
    for za, zb in ((zn0, zn1), (zs0, zs1)):
        boite(s, XV - 0.07, XV + 0.07, 0.0, 0.86, za, zb, "bois", sombre, tremble=0.0, sans="y-", dessus=clair)
    # Vanne levée: cinq planches de chêne grisé entre les poteaux, bas à 0,40 m (l'eau à 0,32 passe
    # dessous); deux bandes de fer côté aval.
    za, zb = zn1 + 0.002, zs0 - 0.002
    n = 5
    pas = (zb - za) / n
    for k in range(n):
        boite(s, XV - 0.03, XV + 0.03, 0.40, 0.82, za + k * pas + 0.001, za + (k + 1) * pas - 0.001, "bois", bois[(k + 1) % len(bois)], tremble=0.0, sans="")
    for y in (0.47, 0.73):
        boite(s, XV + 0.031, XV + 0.045, y, y + 0.06, za + 0.02, zb - 0.02, "metal", fer[0], tremble=0.0, sans="")
    # Chapeau en deux moises posées sur les poteaux, la fente de la crémaillère entre elles.
    zc = -0.16  # crémaillère, entre les aubes (z <= -0,29) et le poteau sud
    # Revue n° 5, N11: le chapeau dépasse de 20 cm la joue côté sud, hors de l'ombre de la roue
    # (à la caméra du jeu la vanne n'était qu'un poteau noir); il porte au-dessus de la joue.
    for z0, z1 in ((zn0, zc - 0.025), (zc + 0.025, zs1 + 0.20)):
        boite(s, XV - 0.08, XV + 0.08, 0.862, 0.96, z0, z1, "bois", bois[0], tremble=0.0, sans="", dessus=clair)
    # Crémaillère: barre de chêne du haut de la vanne jusque dans la colonne de manoeuvre.
    boite(s, XV - 0.02, XV + 0.02, 0.81, 1.30, zc - 0.02, zc + 0.02, "bois", bois[1], tremble=0.0, sans="")
    # Colonne de manoeuvre en fonte sur le chapeau, à cheval sur la fente, hors du plan des aubes.
    boite(s, XV - 0.07, XV + 0.07, 0.962, 1.66, zc - 0.06, zc + 0.06, "metal", fer[0], tremble=0.0, sans="y-", dessus=clair_fer)
    boite(s, XV - 0.09, XV + 0.09, 1.662, 1.70, zc - 0.08, zc + 0.08, "metal", fer[1], tremble=0.0, sans="", dessus=clair_fer)
    # Arbre du pignon vers le sud, au-dessus de la joue; manivelle au bout, à 0,8 m au-dessus du
    # dallage: on la tourne debout sur la joue.
    ya = 1.56
    barre(s, (XV, ya, zc + 0.03), (XV, ya, 0.42), 0.022, 6, "metal", fer[1], bouts=(False, True))
    barre(s, (XV, ya, 0.42), (XV, ya - 0.17, 0.42), 0.016, 5, "metal", fer[1])
    barre(s, (XV, ya - 0.17, 0.40), (XV, ya - 0.17, 0.54), 0.022, 6, "bois", clair)
    return {}


# ---------------------------------------------------------------------- foyer de forge
def _foyer_forge(s: Atelier, ctx):
    brique = ctx.tons("brique_forge")
    charbon = ctx.tons("charbon")
    braise = ctx.tons("braise")
    fer = ctx.tons("fer")
    j = 0.0015
    X, Z0, Z1 = 0.48, -0.47, 0.41
    # Corps de brique en quatre assises de 18 cm (deux tons alternés), sous la sole à 0,72 m.
    for k in range(4):
        y0, y1 = k * 0.18 + (j if k else 0.0), (k + 1) * 0.18 - j
        boite(s, -X, X, y0, y1, Z0, Z1, "moellon", brique[k % 2], tremble=0.0, sans="y-")
    # Cendrier: bouche sombre au bas de la façade, 4 mm devant la brique.
    s.morceau([(-0.2, 0.06, Z1 + 0.004), (0.2, 0.06, Z1 + 0.004), (0.2, 0.3, Z1 + 0.004), (-0.2, 0.3, Z1 + 0.004)], [(0, 1, 2, 3)], "pierre", ctx.un("fond"), coeur=(0, 0.18, Z1 - 1.0))
    # Rebord de 10 cm autour du lit: fond (contre le mur), est, façade, et l'ouest en deux pièces
    # avec l'échancrure de la tuyère.
    y0, y1 = 0.72 + j, 0.82
    boite(s, -X, X, y0, y1, Z0, -0.33, "moellon", brique[2], tremble=0.0, sans="y-", dessus=brique[0])
    boite(s, 0.38, X, y0, y1, -0.33 + j, 0.30, "moellon", brique[1], tremble=0.0, sans="y-", dessus=brique[0])
    boite(s, -X, X, y0, y1, 0.30 + j, Z1, "moellon", brique[2], tremble=0.0, sans="y-", dessus=brique[0])
    boite(s, -X, -0.38, y0, y1, -0.33 + j, -0.07, "moellon", brique[1], tremble=0.0, sans="y-", dessus=brique[0])
    boite(s, -X, -0.38, y0, y1, 0.03, 0.30, "moellon", brique[1], tremble=0.0, sans="y-", dessus=brique[0])
    # Cornière de fer sur l'arête de la façade (on y appuie les fers).
    boite(s, -X - 0.005, X + 0.005, 0.821, 0.834, 0.33, Z1 + 0.012, "metal", fer[1], tremble=0.0, sans="y-", dessus=ctx.un("fer_clair"))
    # Contrecoeur contre le mur, deux assises jusqu'à 1,30 m.
    for k, (ya, yb) in enumerate(((0.82 + j, 1.06), (1.06 + j, 1.30))):
        boite(s, -0.4, 0.4, ya, yb, -0.5, -0.36, "moellon", brique[(k + 1) % 2], tremble=0.0, sans="y-", dessus=brique[0])
    # Lit de charbon noir, puis la braise au milieu: le rouge orangé se détache vu de haut.
    s.galet(0.4, 0.045, 0.3, at(0.0, 0.72, -0.015, 0.1), "pierre", charbon[0], 7, points=12, pose=0.5, dessus=charbon[1])
    s.galet(0.32, 0.07, 0.25, at(0.02, 0.735, -0.02, 0.4), "braise", braise[0], 11, points=11, pose=0.45, dessus=braise[1])
    for k in range(6):
        a = 0.2 + k / 6 * math.tau
        r = entre(0.03, 0.042, k * 2.3)
        s.octa(r, r * 0.7, r, at(math.cos(a) * 0.31, 0.75, -0.015 + math.sin(a) * 0.235, a), "pierre", charbon[k % 2])
    # Deux flammes courtes au-dessus de la braise.
    from feu import langue  # import tardif, comme les autres lots

    langue(s, (0.0, 0.79, -0.03), 0.18, 0.035, ctx.un("flamme_coeur"), 3)
    langue(s, (0.1, 0.785, 0.03), 0.12, 0.028, ctx.un("flamme", 1), 5)
    # Tuyère de fonte: entre par l'échancrure ouest, bout extérieur en x = -0,5 à 0,81 m (buse du
    # soufflet), bout intérieur dans le charbon; collerette au dehors.
    s.tube([(-0.494, 0.81, -0.02, 0.045), (-0.43, 0.8, -0.02, 0.04), (-0.27, 0.765, -0.02, 0.035)], 6, "metal", fer[0], bouts=(True, True), coupe=ctx.un("noir"))
    return {"top": 0.82}


# ---------------------------------------------------------------------- enseigne de forge
def _enseigne_forge(s: Atelier, ctx):
    """Revue n° 4: le fer de 50 cm n'était qu'une volute à la caméra du jeu (18 m de large). Fer à
    cheval de 0,82 m, bande de 13 cm et 8 cm d'épaisseur, bas à 2,15 m (on passe dessous); potence
    de fer plat de 6 x 5 cm à 3,05 m, jambe de force de 5 cm. Mêmes champs de pose: 12 cm le long
    du mur, 0,98 m de saillie, dos au mur en z = -0,5."""
    fer = ctx.tons("fer")
    clair = ctx.un("fer_clair")
    # Platine scellée au mur (dos fermé contre le mur en z = -0,5).
    boite(s, -0.06, 0.06, 2.72, 3.16, -0.5, -0.46, "metal", fer[0], tremble=0.0, sans="", dessus=clair)
    # Potence: bras de fer plat, jambe de force du bas de la platine au bras.
    yb = 3.05
    boite(s, -0.025, 0.025, yb - 0.03, yb + 0.03, -0.461, 0.44, "metal", fer[1], tremble=0.0, sans="", dessus=clair)
    barre(s, (0.0, 2.78, -0.465), (0.0, yb - 0.025, -0.12), 0.025, 6, "metal", fer[1], bouts=(True, True))
    # Bout du bras roulé en volute: une boule de fer.
    s.octa(0.05, 0.05, 0.05, at(0.0, yb, 0.43), "metal", fer[0])
    # Fer à cheval, branches vers le bas, dans le plan (z, y): lu de profil depuis la rue. Arc de 300
    # degrés autour du centre, branches un peu évasées vers le bas, comme un vrai fer.
    zc, cy, R, r, ep = 0.03, 2.50, 0.39, 0.26, 0.04
    n = 14
    a0, a1 = math.radians(-60), math.radians(240)
    ext, intr = [], []
    for i in range(n + 1):
        a = a0 + (a1 - a0) * i / n
        k = 1.0 + 0.06 * max(0.0, -math.sin(a))
        ext.append((zc + math.cos(a) * R * k, cy + math.sin(a) * R))
        intr.append((zc + math.cos(a) * r * k, cy + math.sin(a) * r))
    for i in range(n):
        quad = [ext[i], ext[i + 1], intr[i + 1], intr[i]]
        v = [(-ep, y, z) for z, y in quad] + [(ep, y, z) for z, y in quad]
        faces = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (2, 3, 7, 6)]
        if i == 0:
            faces.append((3, 0, 4, 7))
        if i == n - 1:
            faces.append((1, 2, 6, 5))
        s.morceau(v, faces, "metal", fer[0] if i % 2 == 0 else fer[1], dessus=clair, coeur=(0.0, (quad[0][1] + quad[2][1]) / 2, (quad[0][0] + quad[2][0]) / 2))
    # Anneau de suspension: deux brins du bras au haut du fer (pris dans l'un et dans l'autre).
    for dz in (-0.05, 0.05):
        barre(s, (0.0, yb - 0.029, zc + dz), (0.0, cy + R - 0.02, zc), 0.012, 4, "metal", fer[1])
    # Huit étampes (trous des clous): carrés de fer clair plaqués à 1 mm des deux faces.
    for i in (1, 3, 4, 6, 8, 10, 11, 13):
        a = a0 + (a1 - a0) * (i + 0.5) / n
        rr = (R + r) / 2
        k = 1.0 + 0.06 * max(0.0, -math.sin(a))
        y, z, d = cy + math.sin(a) * rr, zc + math.cos(a) * rr * k, 0.022
        for sx in (-1, 1):
            x = sx * (ep + 0.001)
            s.morceau([(x, y - d, z - d), (x, y - d, z + d), (x, y + d, z + d), (x, y + d, z - d)], [(0, 1, 2, 3)], "metal", clair, coeur=(0.0, y, z))
    return {}


# ---------------------------------------------------------------------- levier d'aiguille
def _levier_contrepoids(s: Atelier, ctx):
    fer = ctx.tons("fer")
    clair = ctx.un("fer_clair")
    blanc = ctx.un("creme")
    noir = ctx.un("noir")
    chene = ctx.un("bois_sombre")
    # Deux bouts de traverse de chêne côte à côte, 12 cm.
    for za, zb in ((-0.2, -0.02), (0.02, 0.2)):
        boite(s, -0.48, 0.48, 0.0, 0.12, za, zb, "bois", chene, tremble=0.0, sans="y-", dessus=ton(chene, 1.15))
    # Chaise de fonte: semelle sur les deux traverses, deux flasques jusqu'à l'axe.
    boite(s, -0.18, 0.18, 0.121, 0.15, -0.16, 0.16, "metal", fer[0], tremble=0.0, sans="y-", dessus=clair)
    for sz in (-1, 1):
        za, zb = sorted((sz * 0.035, sz * 0.06))
        s.morceau([(-0.13, 0.151, za), (0.13, 0.151, za), (0.05, 0.34, za), (-0.05, 0.34, za),
                   (-0.13, 0.151, zb), (0.13, 0.151, zb), (0.05, 0.34, zb), (-0.05, 0.34, zb)],
                  [(0, 1, 2, 3), (4, 5, 6, 7), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "metal", fer[1], dessus=clair)
    # Bras de fonte couché vers l'est: de 6 cm derrière l'axe jusque dans le contrepoids (son bout
    # y est pris), qui repose à cheval sur les deux traverses.
    bx, by = 0.40, 0.20
    ux, uy = bx, by - 0.30
    long = math.hypot(ux, uy)
    ux, uy = ux / long, uy / long
    p0 = (-0.06 * ux, 0.30 - 0.06 * uy)
    p1 = (bx - 0.03 * ux, by - 0.03 * uy)
    cx, cy = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    demi = math.hypot(p1[0] - p0[0], p1[1] - p0[1]) / 2
    boite(s, cx - demi, cx + demi, cy - 0.0175, cy + 0.0175, -0.028, 0.028, "metal", fer[0], tremble=0.0, sans="", rz=math.atan2(uy, ux))
    # Axe: deux tourillons, chacun pris dans une flasque et dans le bras (aucun ne le traverse).
    for sz in (-1, 1):
        barre(s, (0.0, 0.30, sz * 0.055), (0.0, 0.30, sz * 0.015), 0.022, 6, "metal", fer[0])
    # Contrepoids: boule de 16 cm peinte en blanc.
    anneaux = ((-0.077, 0.022), (-0.055, 0.057), (0.0, 0.08), (0.055, 0.057), (0.077, 0.022))
    s.tube([(bx, by + dy, 0.0, r) for dy, r in anneaux], 8, "metal", blanc, bouts=(True, True), rond=True)
    # Bielle de l'axe vers la tringle, tringle au ras des traverses vers l'ouest.
    barre(s, (0.0, 0.29, 0.0), (-0.09, 0.145, 0.0), 0.014, 4, "metal", fer[1])
    barre(s, (-0.09, 0.145, 0.0), (-0.48, 0.145, 0.0), 0.012, 4, "metal", fer[1], bouts=(False, True))
    # Palette: tige plantée dans la traverse sud, plaque noire et deux faces blanches.
    colonne(s, -0.32, 0.11, 0.12, 0.505, 0.012, 5, "metal", fer[0])
    boite(s, -0.335, -0.305, 0.5, 0.68, -0.02, 0.24, "metal", noir, tremble=0.0, sans="")
    for x0, x1 in ((-0.339, -0.3355), (-0.3045, -0.301)):
        boite(s, x0, x1, 0.52, 0.66, 0.0, 0.22, "metal", blanc, tremble=0.0, sans="")
    return {}


# ---------------------------------------------------------------------- roseaux en lames
def _lame(s: Atelier, pied, azimut, H, R, chute, larg, couleur, envers):
    """Feuille de roseau en lame: monte, s'arque vers le dehors (`azimut`) et retombe de `chute`.
    Pliée sur sa nervure, faite des deux côtés. 3 tronçons et une pointe: 24 triangles."""
    ux, uz = math.cos(azimut), math.sin(azimut)
    cote = np.array((-uz, 0.0, ux))
    ts = (0.0, 0.3, 0.62, 0.86, 1.0)
    largeurs = (larg * 0.75, larg, larg * 0.85, larg * 0.45, 0.0)
    pts = []
    for t in ts:
        d = R * t ** 1.1
        y = H * (1 - (1 - t) ** 2) - chute * t ** 3
        pts.append(np.array((pied[0] + ux * d, y, pied[1] + uz * d)))
    v, faces = [], []
    for i, (c, w) in enumerate(zip(pts, largeurs)):
        if i < len(pts) - 1:
            v += [c + cote * w / 2 + np.array((0, -w * 0.25, 0)), c, c - cote * w / 2 + np.array((0, -w * 0.25, 0))]
        else:
            v.append(c)
    n = len(pts) - 1
    for i in range(n - 1):
        a, b = 3 * i, 3 * (i + 1)
        faces += [(a, a + 1, b + 1, b), (a + 1, a + 2, b + 2, b + 1)]
    a, t = 3 * (n - 1), 3 * (n - 1) + 3
    faces += [(a, a + 1, t), (a + 1, a + 2, t)]
    mi = pts[2]
    s.morceau(v, faces, "tige", couleur, coeur=(mi[0], mi[1] - 0.4, mi[2]), double=True, envers=envers)


def _roseaux_lames(s: Atelier, ctx):
    roseau = ctx.tons("roseau")
    massette = ctx.un("massette")
    g = 41.0
    for i in range(12):
        a = g + i * (math.tau / 12) + penche(g + i, 0.25)
        d = entre(0.0, 0.04, g + i * 1.7)
        pied = (math.cos(a + 1.3) * d, math.sin(a + 1.3) * d)
        H = entre(0.75, 1.15, g + i * 2.9)
        R = entre(0.34, 0.42, g + i * 3.7)
        couleur = roseau[i % len(roseau)]
        _lame(s, pied, a, H, R, H * 0.16, entre(0.07, 0.09, g + i), ton(couleur, 1.04), ton(couleur, 0.9))
    # Les tiges partent en éventail (quatre directions à 90 degrés): les épis ne se touchent pas.
    for i, h in enumerate((1.75, 1.6, 1.68, 1.5)):
        a = g + i * math.pi / 2
        d = 0.04 + 0.02 * (i % 2)
        x, z = math.cos(a) * d, math.sin(a) * d
        dx, dz = math.cos(a) * 0.09, math.sin(a) * 0.09
        s.tube([(x, 0.0, z, 0.007), (x + dx * 0.5, h * 0.5, z + dz * 0.5, 0.006), (x + dx, h - 0.235, z + dz, 0.005)], 3, "tige", roseau[0], rond=True)
        s.tube([(x + dx, h - 0.24, z + dz, 0.02), (x + dx, h - 0.2, z + dz, 0.04), (x + dx, h - 0.05, z + dz, 0.038), (x + dx, h - 0.02, z + dz, 0.012)], 5, "fleur", massette, bouts=(True, True))
    return {"jitter": {"yaw": True, "scale": [0.9, 1.1]}}


# ---------------------------------------------------------------------- nénuphars
def _fleur_nenuphar(s: Atelier, ctx, fx, fz):
    ombelle = ctx.tons("ombelle")
    rose = ctx.un("peint_rose")
    for k in range(8):
        a = k / 8 * math.tau + 0.2
        s.feuille((fx, 0.012, fz), (math.cos(a), 0.55, math.sin(a)), 0.16, 0.075, "fleur", ombelle[k % 2], envers=ton(rose, 1.0), cambre=0.3, pli=0.004)
    s.octa(0.04, 0.03, 0.04, at(fx, 0.03, fz), "fleur", ctx.un("bouton_or"))


def _nenuphars_petits(s: Atelier, ctx):
    feuille = ctx.tons("feuille_potager")
    for k, (x, z, r, a) in enumerate(((-0.2, -0.12, 0.25, 1.1), (0.24, 0.18, 0.19, 3.4), (-0.12, 0.3, 0.15, 5.0))):
        _feuille_plate(s, x, z, r, k, "feuillage", ton(feuille[k % len(feuille)], 1.0 - 0.05 * k), ton(feuille[0], 0.8), a, bombe=0.03, pans=9)
    return {"jitter": {"yaw": True, "scale": [0.9, 1.1]}}


def _nenuphars_larges(s: Atelier, ctx):
    feuille = ctx.tons("feuille_potager")
    # Neuf feuilles de tailles variées, écartées de 3 cm au moins: le bord de la tache est découpé.
    disques = ((-0.35, -0.3, 0.32, 0.4), (0.3, -0.42, 0.26, 2.1), (0.08, 0.2, 0.3, 3.3), (-0.6, 0.28, 0.22, 5.1),
               (0.68, 0.06, 0.24, 1.6), (-0.2, 0.75, 0.17, 4.4), (0.45, 0.66, 0.15, 0.9), (-0.82, -0.25, 0.12, 2.7),
               (0.05, -0.8, 0.14, 5.7))
    for k, (x, z, r, a) in enumerate(disques):
        _feuille_plate(s, x, z, r, k, "feuillage", ton(feuille[k % len(feuille)], entre(0.92, 1.06, k * 1.3)), ton(feuille[0], 0.8), a, bombe=0.02 + r * 0.06, pans=10 if r > 0.2 else 8)
    _fleur_nenuphar(s, ctx, -0.18, 0.12)
    return {"jitter": {"yaw": True, "scale": [0.95, 1.05]}}


# ---------------------------------------------------------------------- douche à rideau de toile
def _rideau_plisse(s: Atelier, chemin, bas, haut, pas, ampleur, couleur, ourlet, h_ourlet, coeur):
    """Rideau plissé le long de la ligne brisée `chemin` (points x, z): une onde de `ampleur` tous
    les `pas` m, de `bas` à `haut`; bande d'ourlet de `h_ourlet` en bas, teinte `ourlet`."""
    pts = []
    for (x0, z0), (x1, z1) in zip(chemin, chemin[1:]):
        L = math.hypot(x1 - x0, z1 - z0)
        n = max(2, round(L / (pas / 2)))
        nx, nz = -(z1 - z0) / L, (x1 - x0) / L
        for i in range(n):
            t = i / n
            off = ampleur * (1 if (len(pts) % 2) else -1)
            pts.append((x0 + (x1 - x0) * t + nx * off, z0 + (z1 - z0) * t + nz * off))
    pts.append(chemin[-1])
    niveaux = (bas, bas + h_ourlet, haut)
    v = [(x, y, z) for y in niveaux for x, z in pts]
    m = len(pts)
    faces, couleurs = [], []
    for r in range(2):
        for i in range(m - 1):
            faces.append((r * m + i, r * m + i + 1, (r + 1) * m + i + 1, (r + 1) * m + i))
            couleurs.append(ourlet if r == 0 else (couleur if i % 2 == 0 else ton(couleur, 0.88)))
    s.morceau(v, faces, "etoffe", couleurs, coeur=coeur, double=True, envers=ton(couleur, 0.8))


def douche_rideau(s: Atelier, ctx) -> None:
    zinc = ctx.tons("zinc")
    cuivre = ctx.un("cuivre")
    laiton = ctx.un("laiton")
    bois = ctx.tons("bois_clair")
    toile = ctx.un("peint_bleu")
    # Bac de zinc: un fond et quatre rebords (joints de 1 mm, aucune face confondue).
    boite(s, -0.399, 0.399, 0.0, 0.04, -0.419, 0.379, "metal", ton(zinc[0], 0.85), tremble=0.0)
    boite(s, -0.44, 0.44, 0.0, 0.12, 0.38, 0.42, "metal", zinc[1], tremble=0.0, dessus=zinc[0])
    boite(s, -0.44, 0.44, 0.0, 0.12, -0.46, -0.42, "metal", zinc[1], tremble=0.0, dessus=zinc[0])
    for x0, x1 in ((-0.44, -0.401), (0.401, 0.44)):
        boite(s, x0, x1, 0.0, 0.12, -0.419, 0.379, "metal", zinc[0], tremble=0.0, dessus=zinc[1])
    # Caillebotis de lattes posées sur le fond.
    for k in range(5):
        z = -0.34 + k * 0.165
        boite(s, -0.36, 0.36, 0.04, 0.062, z - 0.05, z + 0.05, "bois", bois[k % len(bois)], tremble=0.0, sans="")
    # Tuyau d'arrivée contre le mur derrière le bac, robinet à hauteur de main, pomme au-dessus du bac.
    x_t, z_t = 0.3, -0.478
    colonne(s, x_t, z_t, 0.0, 1.93, 0.014, 6, "metal", cuivre)
    barre(s, (x_t, 1.05, z_t), (x_t, 1.05, -0.42), 0.01, 5, "metal", laiton)
    s.octa(0.035, 0.012, 0.035, at(x_t, 1.05, -0.412), "metal", ctx.un("peint_bleu"), dessus=ctx.un("peint_bleu"))
    s.tube([(x_t, 1.92, z_t, 0.012), (x_t, 1.99, z_t + 0.02, 0.012), (0.04, 1.99, -0.12, 0.012)], 6, "metal", cuivre, bouts=(True, True))
    colonne(s, 0.04, -0.12, 1.905, 1.982, 0.075, 10, "metal", laiton, r1=0.026, dessus=laiton)
    # Tringle en L à 2,05 m sur trois montants plantés dans les rebords du bac.
    r = 0.012
    for x, z in ((0.4, -0.44), (0.4, 0.4), (-0.4, 0.4)):
        colonne(s, x, z, 0.1, 2.056, 0.011, 6, "metal", laiton)
    s.tube([(0.4, 2.05, -0.44, r), (0.4, 2.05, 0.4, r), (-0.4, 2.05, 0.4, r)], 6, "metal", laiton, bouts=(True, True))
    # Rideau de toile bleu de lin, plissé, tiré sur le flanc est et le tiers de la façade; l'ourlet
    # crème en bas. Pendu 1 cm sous la tringle, bas à 32 cm (au-dessus du rebord de 12 cm).
    _rideau_plisse(s, [(0.4, -0.4), (0.4, 0.4), (0.12, 0.4)], 0.32, 2.035, 0.09, 0.022, toile, ctx.un("creme"), 0.1, coeur=(0.0, 1.2, 0.0))


DECORS_REVUE3 = {
    "coursier-encastre": _coursier_encastre,
    "foyer-de-forge": _foyer_forge,
    "enseigne-de-forge": _enseigne_forge,
    "levier-a-contrepoids": _levier_contrepoids,
    "roseaux-en-lames": _roseaux_lames,
    "nenuphars-petits": _nenuphars_petits,
    "nenuphars-larges": _nenuphars_larges,
}
