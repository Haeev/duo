"""Mobilier encré: les meubles qui venaient de l'ancienne chaîne arrondie (`assets-src/decors/`,
retirée le 2026-11-11), refaits dans le style encré, mêmes identifiants, mêmes cotes de jeu.

Famille `mobilier` (`aubrune-mobilier.glb`): lits, chaise, table, armoire, coffre, banc de quai,
baignoire, barrière de la voie, poteau de quai, pompe à eau, et l'intérieur de la voiture du
train de nuit (parois, porte, angle, applique, banquettes, couchette, tablette, porte-bagages).
Origine au centre de l'emprise, au sol, avant vers +z (le côté d'où l'on s'en sert). Chaque
pièce est un bloc fermé: on peut tourner autour dans la visionneuse sans voir à travers.

Cotes tenues (le jeu les lit au manifeste): assise à 45 cm (`seat`, bord avant), plateau de table
à 75 cm (`top`), couchage à 50 cm (48 pour la couchette du train, `bed`). Voiture du train: les
parois, la porte et l'angle sont au bord avant de leur case (z de 0,36 à 0,5), leur face
intérieure tournée vers +z; l'applique, la tablette et le porte-bagages ont leur dos en z le plus
bas (la carte les cale contre la paroi).

Raisons d'être:
- la pompe verse VERS LE BAS: son bec sort du corps de fonte, se coude et s'ouvre à 25 cm au-dessus
  de l'eau de l'auge de pierre; le bras de levier est derrière, on pompe face à l'auge;
- la baignoire se reconnaît à son robinet (col de cygne au-dessus de la bonde, deux croisillons
  rouge et bleu), à sa bonde et sa chaînette, et à ses quatre pieds de fonte;
- la barrière de la voie est un module de 2 m (le rendu les met bout à bout): deux poteaux à
  50 cm des bouts, trois lisses qui courent d'un bout à l'autre et rejoignent celles du voisin.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import _modele, _table, barre, boite, colonne, glace_reflet, orientees, prisme
from formes import Atelier, at, entre, penche, ton
from decor_bourg import DECOR_BOURG, muret
from lettres import GLYPHES
from ligne_morte import LIGNE_MORTE
from ligne_oubliee import LIGNE_OUBLIEE
from decors_revue2 import DECORS_REVUE2
from decors_revue2b import DECORS_REVUE2B
from decors_revue3 import DECORS_REVUE3
from decors_revue4 import DECORS_REVUE4
from quilles import QUILLES
from trophees import TROPHEES


# ---------------------------------------------------------------------- outils
def plaque(s: Atelier, x0, x1, y0, y1, z, mat, couleur):
    """Plaque plate tournée vers +z (posée sur une face: carte, papier, cadre)."""
    s.morceau([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat, couleur, coeur=((x0 + x1) / 2, (y0 + y1) / 2, z - 1.0))


def _arrondi(a, b, r, n=4):
    """Rectangle arrondi (demi-longueur a en x, demi-largeur b en z, rayon r aux coins)."""
    pts = []
    for cx, cz, a0 in ((a - r, b - r, 0.0), (-(a - r), b - r, math.pi / 2), (-(a - r), -(b - r), math.pi), (a - r, -(b - r), 1.5 * math.pi)):
        for k in range(n + 1):
            t = a0 + k / n * math.pi / 2
            pts.append((cx + math.cos(t) * r, cz + math.sin(t) * r))
    return pts


def cuve(s: Atelier, dehors, dedans, mat, couleur, couleur_dedans, fond=None):
    """Cuve à paroi épaisse (baignoire, auge): anneaux du dehors de bas en haut, puis du dedans du
    haut vers le fond; chaque anneau = (a, b, rayon de coin, y). Lèvre plate entre le haut du
    dehors et le haut du dedans, fond plat dessous et dedans. Fermée de partout."""
    anneaux = [(_arrondi(a, b, r), y) for a, b, r, y in dehors]
    dedans_ = [(_arrondi(a, b, r), y) for a, b, r, y in dedans]
    n = len(anneaux[0][0])
    v, faces, vers, couleurs = [], [], [], []

    def ajoute(contour, y):
        i = len(v)
        v.extend((x, y, z) for x, z in contour)
        return i

    exts = [ajoute(c, y) for c, y in anneaux]
    ints = [ajoute(c, y) for c, y in dedans_]
    for liste, signe, teinte in ((exts, 1.0, couleur), (ints, -1.0, couleur_dedans)):
        for r in range(len(liste) - 1):
            a, b = liste[r], liste[r + 1]
            for k in range(n):
                j = (k + 1) % n
                faces.append((a + k, a + j, b + j, b + k))
                p = np.array(v[a + k]) + np.array(v[a + j])
                vers.append(np.array((p[0], 0.0, p[2])) * signe)
                couleurs.append(teinte)
    # Lèvre: du haut du dehors au haut du dedans.
    a, b = exts[-1], ints[0]
    for k in range(n):
        j = (k + 1) % n
        faces.append((a + k, a + j, b + j, b + k))
        vers.append(np.array((0.0, 1.0, 0.0)))
        couleurs.append(couleur)
    # Dessous et fond du dedans.
    for i0, haut in ((exts[0], -1.0), (ints[-1], 1.0)):
        c = len(v)
        y = v[i0][1]
        v.append((0.0, y, 0.0))
        for k in range(n):
            faces.append((i0 + k, i0 + (k + 1) % n, c))
            vers.append(np.array((0.0, haut, 0.0)))
            couleurs.append(couleur if haut < 0 else (fond if fond is not None else couleur_dedans))
    s.morceau(v, orientees(v, faces, vers), mat, couleurs, garde=True)


# ---------------------------------------------------------------------- meubles
def _lit(s, ctx, w, places):
    bois = ctx.tons("bois_meuble")
    d = 2.0
    # Montants (les pieds), tête au nord (-z, contre le mur), pied au sud.
    for sx in (-1, 1):
        x = sx * (w / 2 - 0.04)
        boite(s, x - 0.04, x + 0.04, 0, 0.95, -d / 2, -d / 2 + 0.08, "bois", bois[0], dessus=ctx.un("bois_clair"))
        boite(s, x - 0.04, x + 0.04, 0, 0.62, d / 2 - 0.08, d / 2, "bois", bois[0], dessus=ctx.un("bois_clair"))
        boite(s, x - 0.025, x + 0.025, 0.2, 0.36, -d / 2 + 0.08, d / 2 - 0.08, "bois", bois[1])
    # Tête de lit à panneau, pied plus bas.
    boite(s, -w / 2 + 0.08, w / 2 - 0.08, 0.36, 0.86, -d / 2 + 0.015, -d / 2 + 0.065, "bois", bois[2 % len(bois)])
    boite(s, -w / 2 + 0.08, w / 2 - 0.08, 0.86, 0.92, -d / 2 + 0.005, -d / 2 + 0.075, "bois", bois[0], dessus=ctx.un("bois_clair"))
    boite(s, -w / 2 + 0.08, w / 2 - 0.08, 0.36, 0.56, d / 2 - 0.065, d / 2 - 0.015, "bois", bois[2 % len(bois)])
    # Matelas, édredon (il couvre les deux tiers et tombe sur les côtés), drap retourné, oreillers.
    m = 0.075
    boite(s, -w / 2 + m, w / 2 - m, 0.36, 0.5, -d / 2 + 0.08, d / 2 - 0.08, "etoffe", ctx.un("creme"))
    edredon = ctx.un("etoffes", 0.4 if places > 1 else 0.7)
    boite(s, -w / 2 + m - 0.02, w / 2 - m + 0.02, 0.3, 0.535, -0.3, d / 2 - 0.07, "etoffe", edredon, dessus=ton(edredon, 1.08))
    boite(s, -w / 2 + m - 0.03, w / 2 - m + 0.03, 0.502, 0.55, -0.36, -0.26, "etoffe", ctx.un("creme"), dessus=ctx.un("creme"))
    for k in range(places):
        x = 0.0 if places == 1 else (k - 0.5) * (w - 2 * m) / 2
        s.box((w - 2 * m) / places - 0.06, 0.11, 0.3, at(x, 0.545, -0.72, 0.03 * (k - 0.5)), "etoffe", ctx.un("creme"), tremble=0.01, sans="")


def _chaise(s, ctx):
    bois = ctx.tons("bois_meuble")
    for sx in (-1, 1):
        x = sx * 0.18
        boite(s, x - 0.02, x + 0.02, 0, 0.425, 0.15, 0.19, "bois", bois[0], sans="y-")
        boite(s, x - 0.02, x + 0.02, 0, 0.92, -0.2, -0.16, "bois", bois[0], dessus=ctx.un("bois_clair"))
        boite(s, x - 0.012, x + 0.012, 0.14, 0.17, -0.16, 0.15, "bois", bois[1])
    boite(s, -0.16, 0.16, 0.18, 0.205, 0.155, 0.185, "bois", bois[1])
    # Assise paillée, bord avant à 21 cm du centre, dessus à 45 cm.
    boite(s, -0.21, 0.21, 0.425, 0.45, -0.2, 0.21, "bois", ctx.un("paille"), dessus=ctx.un("paille", 1))
    for y in (0.6, 0.78):
        boite(s, -0.16, 0.16, y, y + 0.07, -0.19, -0.17, "bois", bois[2 % len(bois)])


def _armoire(s, ctx):
    bois = ctx.tons("bois_meuble")
    w, z0, z1 = 0.98, -0.3, 0.26
    for sx in (-1, 1):
        for zz in (z0 + 0.03, z1 - 0.03):
            boite(s, sx * (w / 2 - 0.05) - 0.03, sx * (w / 2 - 0.05) + 0.03, 0, 0.1, zz - 0.03, zz + 0.03, "bois", bois[1], sans="y-")
    boite(s, -w / 2 + 0.02, w / 2 - 0.02, 0.1805, 1.8195, z0, z1, "bois", bois[0], tremble=0.002)

    boite(s, -w / 2, w / 2, 1.82, 1.95, z0 - 0.0, z1 + 0.04, "bois", bois[1], dessus=ctx.un("bois_clair"))
    boite(s, -w / 2, w / 2, 0.1, 0.18, z0, z1 + 0.03, "bois", bois[1])
    # Deux portes à panneaux, boutons de laiton, entrée de serrure.
    for sx in (-1, 1):
        xa, xb = (0.004, w / 2 - 0.04) if sx > 0 else (-w / 2 + 0.04, -0.004)
        boite(s, xa, xb, 0.2, 1.8, z1, z1 + 0.02, "bois", ctx.un("bois_meuble", 2))
        for ya, yb in ((0.3, 0.95), (1.07, 1.7)):
            boite(s, xa + 0.06, xb - 0.06, ya, yb, z1 + 0.02, z1 + 0.035, "bois", ctx.un("bois_clair", 1))
        s.octa(0.018, 0.018, 0.014, at(sx * 0.04, 1.0, z1 + 0.035), "metal", ctx.un("laiton"))


def _coffre(s, ctx):
    bois = ctx.tons("bois_meuble")
    fer = ctx.un("fer")
    w, z0, z1 = 0.82, -0.22, 0.22
    boite(s, -w / 2 + 0.02, w / 2 - 0.02, 0.0, 0.44, z0, z1, "bois", bois[0])
    # Couvercle bombé: un demi-tonneau couché le long de x.
    arc = [(z0 - 0.01 + (z1 - z0 + 0.02) * (1 - math.cos(t)) / 2, 0.44 + 0.12 * math.sin(t)) for t in np.linspace(0, math.pi, 7)]
    prisme(s, "x", -w / 2, w / 2, arc, "bois", bois[1])
    for x in (-0.27, 0.27):
        for (za, ya), (zb, yb) in zip(arc, arc[1:]):
            a = math.atan2(yb - ya, zb - za)
            s.box(0.05, 0.012, math.hypot(zb - za, yb - ya) + 0.004, at(x, (ya + yb) / 2 + 0.006 * math.cos(a), (za + zb) / 2 - 0.006 * math.sin(a), 0, -a), "metal", fer, tremble=0.0, sans="")
        boite(s, x - 0.025, x + 0.025, 0.02, 0.44, z1, z1 + 0.012, "metal", fer, tremble=0.0)
    boite(s, -0.05, 0.05, 0.32, 0.43, z1 + 0.006, z1 + 0.02, "metal", ctx.un("laiton"), tremble=0.0)
    # Poignées de fer sur les flancs.
    for sx in (-1, 1):
        xa, xb = sorted((sx * (w / 2 - 0.02), sx * (w / 2 + 0.02)))
        boite(s, xa, xb, 0.3, 0.33, -0.07, 0.07, "metal", fer, tremble=0.0)


def _banc(s, ctx):
    fonte = ctx.un("peint_vert")
    bois = ctx.tons("bois_clair")
    for sx in (-1, 1):
        x = sx * 0.72
        boite(s, x - 0.03, x + 0.03, 0, 0.38, 0.12, 0.18, "metal", fonte, tremble=0.0)
        boite(s, x - 0.03, x + 0.03, 0, 0.38, -0.24, -0.18, "metal", fonte, tremble=0.0)
        boite(s, x - 0.032, x + 0.032, 0.379, 0.42, -0.245, 0.2, "metal", fonte, tremble=0.0)
        # Montant du dossier, penché vers l'arrière; accoudoir.
        a = 0.2
        s.box(0.06, 0.48, 0.05, at(x, 0.64, -0.26, 0, -a), "metal", fonte, tremble=0.0, sans="")
        boite(s, x - 0.03, x + 0.03, 0.6, 0.64, -0.2, 0.19, "metal", fonte, tremble=0.0)
        boite(s, x - 0.025, x + 0.025, 0.451, 0.601, 0.15, 0.19, "metal", fonte, tremble=0.0)
    # Lattes de l'assise (dessus à 45 cm, bord avant à 21 cm), posées sur les traverses de fonte;
    # le montant de l'accoudoir se pose sur la latte de devant.
    for k in range(4):
        z = -0.21 + k * 0.105
        boite(s, -0.85, 0.85, 0.4205, 0.45, z, z + 0.09, "bois", bois[k % len(bois)], tremble=0.0)
    for k in range(3):
        y = 0.52 + k * 0.12
        # Devant les montants du dossier (ils les portent), au fil de leur pente.
        zz = -0.26 - (y + 0.0425 - 0.64) * math.tan(0.2)
        boite(s, -0.85, 0.85, y, y + 0.085, zz + 0.026, zz + 0.05, "bois", bois[(k + 1) % len(bois)], tremble=0.0)


def _baignoire(s, ctx):
    email = ctx.un("email")
    blanc = ctx.un("creme")
    laiton = ctx.un("laiton")
    cuve(s,
         [(0.68, 0.3, 0.26, 0.12), (0.74, 0.35, 0.3, 0.48), (0.75, 0.36, 0.3, 0.56)],
         [(0.7, 0.31, 0.27, 0.56), (0.64, 0.26, 0.23, 0.32), (0.6, 0.23, 0.21, 0.2)],
         "metal", email, blanc)
    # Pieds de fonte (griffes), sous le ventre.
    for sx in (-1, 1):
        for sz in (-1, 1):
            s.tube([(sx * 0.52, 0.0, sz * 0.2, 0.05), (sx * 0.53, 0.06, sz * 0.21, 0.035), (sx * 0.52, 0.14, sz * 0.2, 0.045)], 6, "metal", ctx.un("fer"), bouts=(True, True))
    # Bonde et sa chaînette, au pied du robinet (bout ouest).
    colonne(s, -0.48, 0.0, 0.2, 0.206, 0.035, 8, "metal", laiton, dessus=ctx.un("fond"))
    s.tube([(-0.48, 0.205, -0.012, 0.006), (-0.48, 0.225, 0.0, 0.006), (-0.48, 0.205, 0.012, 0.006)], 4, "metal", laiton, bouts=(True, True))
    # Robinet: un col de cygne de laiton posé sur la lèvre, bec au-dessus de la bonde, qui verse
    # vers le bas; deux croisillons, rouge (chaude) et bleu (froide).
    s.tube([(-0.72, 0.55, 0.0, 0.022), (-0.72, 0.74, 0.0, 0.02), (-0.66, 0.79, 0.0, 0.018), (-0.58, 0.76, 0.0, 0.017), (-0.555, 0.69, 0.0, 0.016)], 6, "metal", laiton, bouts=(True, True), coupe=ctx.un("fond"))
    for sz, c in ((-1, "peint_bleu"), (1, "feu_rouge")):
        barre(s, (-0.72, 0.62, 0.0), (-0.72, 0.62, sz * 0.09), 0.012, 5, "metal", laiton)
        s.octa(0.03, 0.012, 0.03, at(-0.72, 0.645, sz * 0.09), "metal", ctx.un(c), dessus=ctx.un(c))
        barre(s, (-0.72, 0.62, sz * 0.09), (-0.72, 0.64, sz * 0.09), 0.01, 4, "metal", laiton)


def _barriere(s, ctx):
    bois = ctx.tons("bois_grise")
    for x in (-0.5, 0.5):
        boite(s, x - 0.05, x + 0.05, 0, 1.1, -0.05, 0.05, "bois", bois[0], dessus=ctx.un("bois_coupe"))
    for k, y in enumerate((0.3, 0.62, 0.94)):
        boite(s, -1.0, 1.0, y, y + 0.1, 0.05, 0.085, "bois", bois[(k + 1) % len(bois)], tremble=0.0)


def _poteau_quai(s, ctx, entree):
    fonte = ctx.un("peint_vert")
    for sx in (-1, 1):
        x = sx * 0.4
        colonne(s, x, 0, 0, 0.12, 0.07, 8, "metal", fonte)
        colonne(s, x, 0, 0.12, 2.68, 0.04, 8, "metal", fonte, r1=0.032)
        s.octa(0.05, 0.07, 0.05, at(x, 2.72, 0), "metal", fonte)
    # Plaque émaillée du nom de la halte: fond crème, filet et bord bleus.
    # Plaque fixée devant les colonnettes (elle ne les traverse pas), émaillée des deux faces.
    boite(s, -0.49, 0.49, 2.22, 2.62, 0.037, 0.097, "metal", ctx.un("peint_bleu"), tremble=0.0)
    for z in (0.097, 0.037):
        sgn = 1 if z > 0 else -1
        v = [(-0.44, 2.27, z + sgn * 0.002), (0.44, 2.27, z + sgn * 0.002), (0.44, 2.57, z + sgn * 0.002), (-0.44, 2.57, z + sgn * 0.002)]
        s.morceau(v, [(0, 1, 2, 3)], "metal", ctx.un("email"), coeur=(0, 2.4, z - sgn))
        # Le nom (`texte` du modèle), lisible des deux côtés: au dos, x va dans l'autre sens.
        nom = entree["texte"]
        pas = min(0.12, 0.84 / len(nom))
        l = pas * 0.72
        for k, lettre in enumerate(nom):
            x0 = (k - len(nom) / 2) * pas + (pas - l) / 2
            for a, b, c, d in GLYPHES[lettre]:
                xs = [sgn * (x0 + a * l), sgn * (x0 + c * l)]
                y0, y1 = 2.42 + (b / 1.6 - 0.5) * 0.19, 2.42 + (d / 1.6 - 0.5) * 0.19
                s.morceau([(xs[0], y0, z + sgn * 0.004), (xs[1], y0, z + sgn * 0.004), (xs[1], y1, z + sgn * 0.004), (xs[0], y1, z + sgn * 0.004)], [(0, 1, 2, 3)], "metal", ctx.un("ardoise"), coeur=(0, 2.4, z - sgn))


def _croix_saint_andre(s, ctx):
    """Croix de Saint-André d'un passage à niveau non gardé (2,75 m): poteau de bois blanchi sur
    son dé de pierre, deux planches de 1,14 m croisées à 2,20 m, blanches à bouts rouges, au-dessus
    des têtes. Les bouts rouges et le croisement se lisent des deux côtés de la route. Un X vu de
    face (+z): la croix se tourne vers qui arrive par la route."""
    blanc, rouge, fer = ctx.un("creme"), ctx.un("feu_rouge"), ctx.un("fer")
    boite(s, -0.15, 0.15, 0, 0.14, -0.15, 0.15, "pierre", ctx.un("pierre", 1), tremble=0.004, dessus=ctx.un("pierre_dessus"))
    boite(s, -0.055, 0.055, 0.141, 2.75, -0.055, 0.055, "bois", ctx.un("peint_creme"), tremble=0.002)
    # Pied goudronné: le bois qui touche la pierre mouillée.
    boite(s, -0.062, 0.062, 0.141, 0.42, -0.062, 0.062, "bois", fer, tremble=0.0)
    y, demi, bout = 2.2, 0.57, 0.21
    # Une planche devant le poteau, l'autre derrière: elles ne se traversent pas.
    for angle, z in ((math.radians(38), 0.0725), (-math.radians(38), -0.0725)):
        with s.groupe(at(0, y, z, 0, 0, angle)):
            boite(s, -demi + bout, demi - bout, -0.07, 0.07, -0.0165, 0.0165, "bois", blanc, tremble=0.0, sans="x-x+")
            for c in (-1, 1):
                x0, x1 = sorted((c * (demi - bout), c * demi))
                boite(s, x0, x1, -0.07, 0.07, -0.0165, 0.0165, "bois", rouge, tremble=0.0, sans="x-" if c > 0 else "x+")
        # Le boulon qui la tient au poteau.
        sens = 1 if z > 0 else -1
        barre(s, (0, y, z + sens * 0.017), (0, y, z + sens * 0.03), 0.025, 6, "metal", fer)


def _pompe(s, ctx):
    pierre = ctx.tons("pierre")
    fonte = ctx.un("fer")
    fonte_c = ctx.un("fer", 1)
    # Auge de pierre devant la pompe: fond, quatre bords, l'eau au ras du fond.
    z0, z1, x0 = 0.02, 0.46, 0.4
    boite(s, -x0, x0, 0, 0.22, z0, z1, "pierre", pierre[0], tremble=0.004, dessus=ctx.un("eau_sombre"))
    boite(s, -x0, x0, 0.22, 0.34, z1 - 0.06, z1, "pierre", pierre[1], tremble=0.003, dessus=ctx.un("pierre_dessus"))
    boite(s, -x0, x0, 0.22, 0.34, z0, z0 + 0.06, "pierre", pierre[1], tremble=0.003, dessus=ctx.un("pierre_dessus"))
    for sx in (-1, 1):
        boite(s, sx * x0 - 0.06 if sx > 0 else -x0, sx * x0 if sx > 0 else -x0 + 0.06, 0.22, 0.34, z0 + 0.06, z1 - 0.06, "pierre", pierre[2 % len(pierre)], tremble=0.003, dessus=ctx.un("pierre_dessus"))
    # Corps de fonte sur son dé de pierre, derrière l'auge.
    zc = -0.24
    boite(s, -0.16, 0.16, 0, 0.12, zc - 0.16, zc + 0.16, "pierre", pierre[1], dessus=ctx.un("pierre_dessus"))
    s.tube([(0, 0.12, zc, 0.11), (0, 0.2, zc, 0.09), (0, 0.98, zc, 0.075), (0, 1.02, zc, 0.095)], 8, "metal", fonte, bouts=(False, True))
    s.tube([(0, 1.02, zc, 0.085), (0, 1.12, zc, 0.07), (0, 1.17, zc, 0.03)], 8, "metal", fonte_c, bouts=(False, True))
    s.octa(0.035, 0.05, 0.035, at(0, 1.2, zc), "metal", fonte)
    # Bec: sort du corps vers l'auge, se coude et s'ouvre vers le bas, au-dessus de l'eau.
    s.tube([(0, 0.66, zc + 0.03, 0.04), (0, 0.66, 0.06, 0.038), (0, 0.63, 0.15, 0.036), (0, 0.55, 0.19, 0.034), (0, 0.48, 0.195, 0.034)], 7, "metal", fonte, bouts=(True, True), coupe=ctx.un("fond"))
    colonne(s, 0, zc, 0.6, 0.72, 0.09, 8, "metal", fonte_c)
    # Bras de levier: chape derrière la tête, bras qui descend vers l'arrière, poignée.
    for sx in (-1, 1):
        boite(s, sx * 0.032 - 0.01, sx * 0.032 + 0.01, 0.95, 1.06, zc - 0.13, zc - 0.06, "metal", fonte_c, tremble=0.0)
    s.tube([(0, 1.02, -0.31, 0.02), (0, 1.03, -0.37, 0.02), (0, 0.98, -0.43, 0.018), (0, 0.9, -0.46, 0.017)], 6, "metal", fonte, bouts=(True, True))
    s.tube([(0, 0.91, -0.46, 0.022), (0, 0.82, -0.466, 0.022)], 6, "bois", ctx.un("bois_meuble"), bouts=(True, True))


def _paroi_train(s, ctx, sorte):
    """Paroi de voiture (1 m), de 14 cm, au bord de sa case (z de 0,36 à 0,5), face intérieure à +z:
    soubassement de teck, lisse, haut crème, corniche; rien ne dépasse z = 0,5."""
    teck = ctx.tons("livree_teck")
    z0, z1 = 0.36, 0.47
    # Trois blocs empilés (1 mm de joint): soubassement de teck, haut crème, corniche.
    boite(s, -0.5, 0.5, 0, 0.9, z0, z1 + 0.012, "bois", teck[0], tremble=0.0)
    boite(s, -0.5, 0.5, 0.901, 0.959, z0, z1 + 0.022, "bois", teck[1], tremble=0.0)
    boite(s, -0.5, 0.5, 0.96, 1.999, z0, z1, "bois", ctx.un("livree_creme"), tremble=0.0)
    boite(s, -0.5, 0.5, 2.0, 2.15, z0, z1 + 0.025, "bois", teck[1], tremble=0.0)
    for x in (-0.25, 0.25):
        boite(s, x - 0.18, x + 0.18, 0.12, 0.78, z1 + 0.011, z1 + 0.02, "bois", teck[1], tremble=0.0)
    if sorte == "fenetre":
        # Fenêtre: cadre de teck, glace de nuit (on ne voit pas dehors), deux reflets; embrasses.
        boite(s, -0.4, 0.4, 1.0, 1.08, z1, z1 + 0.028, "bois", teck[1], tremble=0.0)
        boite(s, -0.4, 0.4, 1.74, 1.8, z1, z1 + 0.022, "bois", teck[1], tremble=0.0)
        for x in (-0.4, 0.34):
            boite(s, x, x + 0.06, 1.08, 1.74, z1, z1 + 0.022, "bois", teck[1], tremble=0.0)
        nuit = ctx.tons("nuit")
        glace_reflet(s, -0.343, 0.343, 1.077, 1.743, z1 + 0.006, nuit[0], nuit[1], bandes=((-0.2, -0.12), (0.0, 0.03)))

        for sx in (-1, 1):
            s.tube([(sx * 0.455, 1.05, z1 + 0.004, 0.024), (sx * 0.45, 1.4, z1 + 0.004, 0.02), (sx * 0.445, 1.78, z1 + 0.004, 0.024)], 6, "etoffe", ctx.un("velours"), bouts=(True, True))
    elif sorte == "plan":
        # Plan de la ligne sous verre: cadre, papier, la ligne et ses haltes.
        boite(s, -0.34, 0.34, 1.12, 1.62, z1, z1 + 0.02, "bois", teck[1], tremble=0.0)
        plaque(s, -0.3, 0.3, 1.16, 1.58, z1 + 0.021, "etoffe", ctx.un("papier"))
        pts = [(-0.25, 1.3), (-0.12, 1.42), (0.02, 1.36), (0.14, 1.47), (0.25, 1.4)]
        for (xa, ya), (xb, yb) in zip(pts, pts[1:]):
            a = math.atan2(yb - ya, xb - xa)
            lg = math.hypot(xb - xa, yb - ya)
            s.box(lg + 0.012, 0.012, 0.004, at((xa + xb) / 2, (ya + yb) / 2, z1 + 0.024, 0, 0, a), "etoffe", ctx.un("feu_rouge"), tremble=0.0, sans="z-")
        for x, y in pts:
            s.box(0.026, 0.026, 0.005, at(x, y, z1 + 0.025), "etoffe", ctx.un("ardoise"), tremble=0.0, sans="z-")


def _porte_train(s, ctx):
    teck = ctx.tons("livree_teck")
    z0, z1 = 0.354, 0.47
    boite(s, -0.5, -0.4, 0, 2.15, z0, z1, "bois", ctx.un("bois_sombre"), tremble=0.0)
    boite(s, 0.4, 0.5, 0, 2.15, z0, z1, "bois", ctx.un("bois_sombre"), tremble=0.0)
    boite(s, -0.4, 0.4, 2.0, 2.15, z0, z1, "bois", ctx.un("bois_sombre"), tremble=0.0)
    boite(s, -0.399, 0.399, 0.0, 1.999, z0 + 0.04, z1 - 0.02, "bois", teck[0], tremble=0.0)

    boite(s, -0.3, 0.3, 0.15, 0.9, z1 - 0.021, z1 - 0.005, "bois", teck[1], tremble=0.0)
    boite(s, -0.3, 0.3, 1.15, 1.75, z1 - 0.021, z1, "bois", teck[1], tremble=0.0)
    glace_reflet(s, -0.24, 0.24, 1.2, 1.7, z1 + 0.001, ctx.un("nuit"), ctx.tons("nuit")[1], bandes=((-0.15, -0.08),))
    barre(s, (0.3, 1.0, z1 - 0.02), (0.3, 1.0, z1 + 0.012), 0.01, 4, "metal", ctx.un("laiton"))
    barre(s, (0.24, 1.0, z1 + 0.017), (0.33, 1.0, z1 + 0.017), 0.011, 5, "metal", ctx.un("laiton"))



def _applique(s, ctx):
    laiton = ctx.un("laiton")
    boite(s, -0.045, 0.045, 1.46, 1.66, -0.089, -0.075, "metal", laiton, tremble=0.0)
    s.tube([(0, 1.56, -0.08, 0.012), (0, 1.56, -0.02, 0.012), (0, 1.53, 0.01, 0.012)], 5, "metal", laiton, bouts=(True, True))
    # Tulipe de verre dépoli: elle luit quand on allume (`flamme`).
    s.tube([(0, 1.46, 0.01, 0.02), (0, 1.5, 0.01, 0.05), (0, 1.58, 0.01, 0.07), (0, 1.62, 0.01, 0.055)], 8, "flamme", ctx.un("verre_lampe"), bouts=(True, True))
    colonne(s, 0, 0.01, 1.52, 1.535, 0.03, 6, "metal", laiton)


def _porte_bagages(s, ctx, vide):
    laiton = ctx.un("laiton")
    fer = ctx.un("fer")
    for x in (-1.15, 1.15):
        boite(s, x - 0.02, x + 0.02, 1.72, 2.02, -0.2, -0.185, "metal", fer, tremble=0.0)
        s.box(0.03, 0.03, 0.4, at(x, 1.74, -0.0), "metal", fer, tremble=0.0, sans="")
        barre(s, (x, 1.75, 0.17), (x, 1.98, -0.185), 0.012, 4, "metal", fer)
    for z in (-0.15, -0.05, 0.05, 0.15):
        barre(s, (-1.3, 1.76, z), (1.3, 1.76, z), 0.01, 4, "metal", laiton)
    barre(s, (-1.3, 1.77, 0.18), (1.3, 1.77, 0.18), 0.014, 5, "metal", laiton)
    if not vide:
        # Deux valises posées à plat: une rouge sangle de cuir, une bleu-vert.
        for x, w, c in ((-0.55, 0.62, "peint_rouge"), (0.35, 0.5, "peint_volet")):
            boite(s, x - w / 2, x + w / 2, 1.773, 1.95, -0.16, 0.14, "etoffe", ctx.un(c), dessus=ton(ctx.un(c), 1.1), tremble=0.0)
            # Sangles de cuir posées sur le dessus et le devant; poignée.
            for dx in (-w / 4, w / 4):
                boite(s, x + dx - 0.02, x + dx + 0.02, 1.95, 1.955, -0.16, 0.14, "etoffe", ctx.un("cuir"), tremble=0.0)
                boite(s, x + dx - 0.02, x + dx + 0.02, 1.773, 1.955, 0.14, 0.145, "etoffe", ctx.un("cuir"), tremble=0.0)
            s.box(0.12, 0.02, 0.03, at(x, 1.965, -0.01), "etoffe", ctx.un("cuir"), tremble=0.0, sans="")



def _tablette(s, ctx):
    teck = ctx.tons("livree_teck")
    boite(s, -0.225, 0.225, 0.72, 0.75, -0.275, 0.275, "bois", teck[1], dessus=ctx.un("bois_clair"), tremble=0.002)
    boite(s, -0.15, 0.15, 0.55, 0.72, -0.275, -0.25, "bois", teck[0], tremble=0.0)
    s.tube([(0, 0.0, 0.12, 0.08), (0, 0.03, 0.12, 0.06), (0, 0.05, 0.12, 0.025), (0, 0.72, 0.12, 0.022)], 6, "metal", ctx.un("fer"), bouts=(False, True))


def _banquette_train(s, ctx):
    teck = ctx.tons("livree_teck")
    velours = ctx.tons("velours")
    # Rien ne dépasse z = -0,32 derrière (la banquette est adossée à une paroi ou à une couchette)
    # ni les bords de sa case: tremblé nul sur le pourtour.
    boite(s, -0.48, 0.48, 0, 0.3, -0.3, 0.29, "bois", teck[0], tremble=0.0)
    boite(s, -0.46, 0.46, 0.3, 0.45, -0.24, 0.325, "etoffe", velours[0], dessus=velours[1], tremble=0.0)
    a = 0.14
    s.box(0.92, 0.72, 0.12, at(0, 0.8, -0.2, 0, -a), "etoffe", velours[0], tremble=0.0, sans="")
    # Appui-tête: un boudin posé sur le haut du dossier (à moitié dedans), moins large que lui.
    s.tube([(-0.44, 1.16, -0.25, 0.055), (0.44, 1.16, -0.25, 0.055)], 8, "etoffe", velours[1], bouts=(True, True))
    for sx in (-1, 1):
        boite(s, sx * 0.48 - 0.025 if sx > 0 else -0.5, sx * 0.48 + 0.02 if sx > 0 else -0.455, 0, 0.62, -0.315, 0.3, "bois", teck[1], dessus=ctx.un("bois_clair"), tremble=0.0)


def _couchette(s, ctx):
    teck = ctx.tons("livree_teck")
    boite(s, -0.48, 0.48, 0, 0.36, -0.96, 0.96, "bois", teck[0], tremble=0.0)
    boite(s, -0.5, 0.5, 0, 1.15, -1.0, -0.96, "bois", teck[1], dessus=ctx.un("bois_clair"), tremble=0.0)
    boite(s, -0.5, 0.5, 0, 0.7, 0.96, 1.0, "bois", teck[1], dessus=ctx.un("bois_clair"), tremble=0.0)

    boite(s, -0.46, 0.46, 0.361, 0.48, -0.959, 0.959, "etoffe", ctx.un("creme"), tremble=0.0)
    s.box(0.6, 0.1, 0.3, at(0, 0.52, -0.75), "etoffe", ctx.un("creme"), tremble=0.008, sans="")
    # Couverture pliée sur le pied: elle va jusqu'au panneau du pied (le matelas finit dessous).
    couverture = ctx.un("peint_volet")
    boite(s, -0.47, 0.47, 0.3, 0.505, -0.2, 0.97, "etoffe", couverture, dessus=ton(couverture, 1.1), tremble=0.0)
    boite(s, -0.455, 0.455, 0.42, 0.51, -0.25, -0.2, "etoffe", ton(couverture, 0.8), tremble=0.0)
    boite(s, -0.46, 0.46, 0.49, 0.515, 0.35, 0.38, "etoffe", ton(couverture, 0.8), tremble=0.0)


# ---------------------------------------------------------------------- volumes de révolution
def revolution(s: Atelier, profil, pans, mat, couleurs, haut=None, bas=None, phase=0.5, cercles=(), cercle_mat="metal", cercle_couleur=None, saillie=0.011, creux=()):
    """Volume fermé autour de l'axe y: `profil` = [(y, rayon)] de bas en haut. `couleurs`: une par
    pan (douelles), répétée sur la hauteur; `haut`, `bas`: teinte des fonds (None: pas de fond).
    `phase` 0,5: un milieu de pan face à +z (une bonde, une marque y tombent à plat).

    `cercles` = [(y0, y1)]: cercles de fer en saillie de `saillie`, faits dans le même volume (mêmes
    sommets, matériau `cercle_mat`): un cercle posé à part serait traversé par les arêtes du fût.

    `creux` = [(y, rayon, teinte)]: anneaux qui redescendent dans le fût ouvert (bord, paroi du dedans);
    `haut` est alors la teinte de ce qui le remplit, au dernier anneau."""
    ys = [p[0] for p in profil]
    rs = [p[1] for p in profil]

    def rayon(y):
        return float(np.interp(y, ys, rs))

    # Profil complet: (y, rayon, le tronçon au-dessus est-il un cercle). Sans cercle, le profil tel
    # quel (il peut avoir des marches: deux rayons à la même hauteur, une roue et son boudin).
    points = sorted({y for y in ys} | {y for c in cercles for y in c}) if cercles else []
    anneaux = [] if cercles else [(y, r, False) for y, r in profil]
    for y in points:
        dans = [c for c in cercles if c[0] - 1e-9 <= y <= c[1] + 1e-9]
        debut_c = any(abs(c[0] - y) < 1e-9 for c in cercles)
        fin_c = any(abs(c[1] - y) < 1e-9 for c in cercles)
        r = rayon(y)
        if debut_c:
            anneaux += [(y, r, False), (y, r + saillie, True)]
        elif fin_c:
            anneaux += [(y, r + saillie, False), (y, r, False)]
        else:
            anneaux.append((y, r, bool(dans)))
    ouverture = len(anneaux) - 1
    anneaux += [(y, r, False) for y, r, _ in creux]
    v, faces, vers, teintes, mats = [], [], [], [], []
    angles = [(k + phase) / pans * math.tau for k in range(pans)]
    for y, r, _ in anneaux:
        v.extend((math.cos(a) * r, y, math.sin(a) * r) for a in angles)
    for i in range(len(anneaux) - 1):
        (ya, ra, cercle), (yb, rb, _) = anneaux[i], anneaux[i + 1]
        dy, dr = yb - ya, rb - ra
        for k in range(pans):
            j = (k + 1) % pans
            faces.append((i * pans + k, i * pans + j, (i + 1) * pans + j, (i + 1) * pans + k))
            a = (k + 0.5 + phase) / pans * math.tau
            # Normale du dehors dans le plan du profil: (dy, -dr) en (rayon, y).
            vers.append(np.array((math.cos(a) * dy, -dr, math.sin(a) * dy)))
            if i >= ouverture:
                teintes.append(creux[i - ouverture][2])
                mats.append(mat)
                continue
            fer = cercle or (bool(cercles) and dy == 0 and max(ra, rb) > rayon(ya) + saillie / 2)
            teintes.append(cercle_couleur if fer else couleurs[k % len(couleurs)])
            mats.append(cercle_mat if fer else mat)
    for rang, c, signe in ((len(anneaux) - 1, haut, 1.0), (0, bas, -1.0)):
        if c is not None:
            faces.append(tuple(rang * pans + k for k in range(pans)))
            vers.append(np.array((0.0, signe, 0.0)))
            teintes.append(c)
            mats.append(mat)
    faces = orientees(v, faces, vers)
    premier = True
    for m in dict.fromkeys(mats):
        choisies = [i for i, x in enumerate(mats) if x == m]
        if not premier:
            s.morceaux -= 1
        s.morceau(v, [faces[i] for i in choisies], m, [teintes[i] for i in choisies], garde=True)
        premier = False


def bloc_arc(s: Atelier, a0, a1, r_in, r_out, y0, y1, mat, couleur, dedans=None, dessus=None, segments=2, tremble=0.0):
    """Pierre taillée en arc de cercle autour de l'axe y (margelle): fermée de partout."""
    v, faces, vers, teintes = [], [], [], []
    n = segments + 1
    angles = [a0 + (a1 - a0) * k / segments for k in range(n)]
    for y, r in ((y0, r_out), (y1, r_out), (y1, r_in), (y0, r_in)):
        v.extend((math.cos(a) * r, y, math.sin(a) * r) for a in angles)
    for k in range(segments):
        am = (angles[k] + angles[k + 1]) / 2
        radial = np.array((math.cos(am), 0.0, math.sin(am)))
        for c, (b0, b1) in enumerate(((0, 1), (1, 2), (2, 3), (3, 0))):
            faces.append((b0 * n + k, b0 * n + k + 1, b1 * n + k + 1, b1 * n + k))
            vers.append([radial, np.array((0.0, 1.0, 0.0)), -radial, np.array((0.0, -1.0, 0.0))][c])
            teintes.append([couleur, dessus or couleur, dedans or couleur, couleur][c])
    for k, signe in ((0, -1.0), (segments, 1.0)):
        a = angles[k]
        faces.append((k, n + k, 2 * n + k, 3 * n + k))
        vers.append(np.array((-math.sin(a), 0.0, math.cos(a))) * signe)
        teintes.append(couleur)
    s.morceau(v, orientees(v, faces, vers), mat, teintes, garde=True, tremble=tremble)


def rondin_z(s: Atelier, x, y, z0, z1, r, pans, ecorce, bout, mat="bois", phase=0.0, coeur=None):
    """Bûche couchée le long de z, bouts en bois de coupe, celui de devant (+z) cerclé d'écorce (le
    liseré sombre du bout dit « bûche » de loin), le coeur plus foncé. `phase` (en pans): rotation de la section;
    0 met un pan à plat dessous (elle repose sur le sol)."""
    v, faces, vers, teintes = [], [], [], []
    angles = [(k + 0.5 + phase) / pans * math.tau - math.pi / 2 for k in range(pans)]
    for z in (z0, z1):
        v.extend((x + math.cos(a) * r, y + math.sin(a) * r, z) for a in angles)
    for k in range(pans):
        j = (k + 1) % pans
        a = (k + 1 + phase) / pans * math.tau - math.pi / 2
        faces.append((k, j, pans + j, pans + k))
        vers.append(np.array((math.cos(a), math.sin(a), 0.0)))
        teintes.append(ecorce)
    for rang, z, signe in ((0, z0, -1.0), (1, z1, 1.0)):
        # Liseré d'écorce sur le bout de devant seul (celui que la caméra du jeu voit).
        base = rang * pans
        if signe > 0:
            base = len(v)
            v.extend((x + math.cos(a) * r * 0.8, y + math.sin(a) * r * 0.8, z) for a in angles)
            for k in range(pans):
                j = (k + 1) % pans
                faces.append((rang * pans + k, rang * pans + j, base + j, base + k))
                vers.append(np.array((0.0, 0.0, signe)))
                teintes.append(ton(ecorce, 0.8))
        faces.append(tuple(base + k for k in range(pans)))
        vers.append(np.array((0.0, 0.0, signe)))
        teintes.append(bout)
        if coeur is not None:
            c = len(v)
            v.extend((x + math.cos(a) * r * 0.16, y + math.sin(a) * r * 0.16, z + signe * 0.0008) for a in angles[::2])
            faces.append(tuple(range(c, c + len(angles[::2]))))
            vers.append(np.array((0.0, 0.0, signe)))
            teintes.append(coeur)
    s.morceau(v, orientees(v, faces, vers), mat, teintes, garde=True)


# ---------------------------------------------------------------------- meubles du bourg
def _abreuvoir(s, ctx):
    """Abreuvoir de pierre: une auge massive d'un seul bloc creusé (lèvre à 85 cm, à hauteur de
    mufle) sur deux dés bas, l'eau à 11 cm sous la lèvre; derrière, la borne de pierre et sa
    goulotte de fer qui la remplit (sans elle, d'où viendrait l'eau ?). Tient dans sa case."""
    pierre = ctx.tons("pierre")
    for sx in (-1, 1):
        boite(s, sx * 0.3 - 0.15, sx * 0.3 + 0.15, 0, 0.2, -0.27, 0.27, "pierre", pierre[1], tremble=0.004, dessus=ctx.un("pierre_dessus"))
    cuve(s,
         [(0.45, 0.285, 0.05, 0.19), (0.475, 0.305, 0.055, 0.8), (0.48, 0.31, 0.055, 0.85)],
         [(0.4, 0.235, 0.045, 0.85), (0.385, 0.22, 0.04, 0.74)],
         "pierre", pierre[0], ton(pierre[2], 0.86), fond=ctx.un("eau_sombre"))
    # Borne-fontaine au nord, contre l'auge: pilier, chapeau, goulotte coudée au-dessus de l'eau.
    boite(s, -0.09, 0.09, 0, 1.1, -0.48, -0.318, "pierre", pierre[2 % len(pierre)], tremble=0.003)
    boite(s, -0.115, 0.115, 1.098, 1.17, -0.495, -0.3, "pierre", pierre[1], tremble=0.003, sans="", dessus=ctx.un("pierre_dessus"))
    fer = ctx.un("fer")
    s.tube([(0, 0.98, -0.4, 0.022), (0, 0.98, -0.24, 0.022), (0, 0.955, -0.17, 0.021), (0, 0.9, -0.145, 0.02)], 6, "metal", fer, bouts=(True, True), coupe=ctx.un("noir"))
    # Le filet d'eau, de la bouche de la goulotte à l'eau de l'auge (il y entre).
    s.tube([(0, 0.905, -0.145, 0.009), (0, 0.82, -0.143, 0.008), (0, 0.735, -0.14, 0.009)], 5, "vitre", ctx.un("glace"), bouts=(True, True))


def _banc_ferme(s, ctx):
    """Banc de ferme sans dossier: deux planches épaisses (dessus à 45 cm, bord avant à 17 cm) sur
    quatre pieds écartés dont les tenons affleurent le dessus, et leurs entretoises."""
    bois = ctx.tons("bois_meuble")
    for k, (za, zb) in enumerate(((-0.17, -0.0015), (0.0015, 0.17))):
        boite(s, -0.93, 0.93, 0.39, 0.45, za, zb, "bois", bois[k], tremble=0.0, sans="", dessus=ctx.un("bois_clair", 2 - k))
    for sx in (-1, 1):
        for sz in (-1, 1):
            barre(s, (sx * 0.8, 0, sz * 0.15), (sx * 0.71, 0.425, sz * 0.105), 0.03, 6, "bois", bois[1], bouts=(True, True), coupe=ctx.un("bois_coupe"))
            # Tenon traversant: son bout de bois et son coin affleurent le dessus du plateau.
            x, z = sx * 0.706, sz * 0.103
            s.morceau([(x - 0.026, 0.4512, z - 0.022), (x + 0.026, 0.4512, z - 0.022), (x + 0.026, 0.4512, z + 0.022), (x - 0.026, 0.4512, z + 0.022)], [(0, 1, 2, 3)], "bois", ctx.un("bois_coupe", 1), coeur=(x, 0.0, z))
            s.morceau([(x - 0.004, 0.4515, z - 0.024), (x + 0.004, 0.4515, z - 0.024), (x + 0.004, 0.4515, z + 0.024), (x - 0.004, 0.4515, z + 0.024)], [(0, 1, 2, 3)], "bois", ctx.un("bois_sombre"), coeur=(x, 0.0, z))
        # Entretoise de bout (dans les deux pieds), à 15 cm du sol.
        y = 0.15
        x = sx * (0.8 - 0.09 * y / 0.425)
        zz = 0.15 - 0.045 * y / 0.425
        barre(s, (x, y, -zz), (x, y, zz), 0.02, 5, "bois", bois[2 % len(bois)])
    # Entretoise longue, d'une entretoise de bout à l'autre.
    barre(s, (-0.784, 0.17, 0.0), (0.784, 0.17, 0.0), 0.018, 5, "bois", bois[1])


def _caisse(s, ctx):
    """Caisse à claire-voie (0,7 x 0,5, couvercle à 60 cm): lattes jointives par trois, tasseaux
    d'angle, couvercle de trois planches; l'intérieur sombre se voit entre les lattes. Marque au
    pochoir sur le devant."""
    clair = ctx.tons("bois_clair")
    coeur = ton(ctx.un("bois_sombre"), 0.62)
    boite(s, -0.33, 0.33, 0, 0.578, -0.23, 0.23, "bois", coeur, tremble=0.0)
    for k, (y0, y1) in enumerate(((0.02, 0.18), (0.21, 0.37), (0.4, 0.556))):
        for sz in (-1, 1):
            za, zb = sorted((sz * 0.2312, sz * 0.2492))
            boite(s, -0.33, 0.33, y0, y1, za, zb, "bois", clair[(k + (sz > 0)) % len(clair)], tremble=0.0, sans="")
        for sx in (-1, 1):
            xa, xb = sorted((sx * 0.3312, sx * 0.3492))
            boite(s, xa, xb, y0, y1, -0.23, 0.23, "bois", clair[(k + 2 + (sx > 0)) % len(clair)], tremble=0.0, sans="")
    for sx in (-1, 1):
        for sz in (-1, 1):
            boite(s, sx * 0.338 - 0.022, sx * 0.338 + 0.022, 0, 0.58, sz * 0.238 - 0.022, sz * 0.238 + 0.022, "bois", ctx.un("bois_meuble", sx + sz), tremble=0.0, dessus=ctx.un("bois_coupe"))
    # Tasseaux du haut et du bas, cloués par-dessus les lattes devant et derrière, entre les montants.
    for sz in (-1, 1):
        za, zb = sorted((sz * 0.2496, sz * 0.2616))
        for y0, y1 in ((0.02, 0.085), (0.49, 0.556)):
            boite(s, -0.314, 0.314, y0, y1, za, zb, "bois", ctx.un("bois_meuble", 1), tremble=0.0, sans="")
    for k in range(3):
        z0 = -0.27 + k * 0.183
        boite(s, -0.37, 0.37, 0.581, 0.6, z0, z0 + 0.169, "bois", clair[(k + 1) % len(clair)], tremble=0.0, sans="")
    # Marque au pochoir: un losange et deux traits, peints sur la latte du milieu.
    encre = ctx.un("fond")
    s.morceau([(-0.2, 0.29, 0.2502), (-0.14, 0.33, 0.2502), (-0.08, 0.29, 0.2502), (-0.14, 0.25, 0.2502)], [(0, 1, 2, 3)], "etoffe", encre, coeur=(-0.14, 0.29, 0.0))
    for y in (0.27, 0.31):
        s.morceau([(-0.03, y - 0.008, 0.2502), (0.2, y - 0.008, 0.2502), (0.2, y + 0.008, 0.2502), (-0.03, y + 0.008, 0.2502)], [(0, 1, 2, 3)], "etoffe", encre, coeur=(0.08, y, 0.0))


def _puits(s, ctx):
    """Puits du bourg (2 x 2 cases): margelle de deux assises de pierre (80 cm, on s'y accoude),
    l'eau sombre au fond; deux montants posés sur la margelle portent un petit toit de tuiles à
    deux pans; entre eux le treuil, sa corde enroulée et sa manivelle à l'est; le seau pend à la
    corde au-dessus de l'eau, prêt à descendre."""
    pierre = ctx.tons("pierre")
    sombre = ton(pierre[0], 0.62)
    n = 8
    joint = 0.012
    for k in range(n):
        a0, a1 = k / n * math.tau + joint, (k + 1) / n * math.tau - joint
        bloc_arc(s, a0, a1, 0.5, 0.72, 0.0, 0.62, "pierre", pierre[k % len(pierre)], dedans=sombre, tremble=0.003)
        b0, b1 = a0 + math.pi / n, a1 + math.pi / n
        bloc_arc(s, b0, b1, 0.48, 0.76, 0.623, 0.8, "pierre", pierre[(k + 1) % len(pierre)], dedans=sombre, dessus=ctx.un("pierre_dessus"), tremble=0.003)
    # L'eau, au fond du puits (le cuvelage descend dessous: on la voit loin sous la margelle).
    eau = [(math.cos(k / 12 * math.tau) * 0.496, 0.12, math.sin(k / 12 * math.tau) * 0.496) for k in range(12)]
    s.morceau(eau, [tuple(range(12))], "pierre", ctx.un("eau_sombre"), coeur=(0, -1, 0))
    # Montants, posés dans la margelle, jusque sous le toit.
    bois = ctx.tons("bois_grise")
    for sx in (-1, 1):
        boite(s, sx * 0.61 - 0.055, sx * 0.61 + 0.055, 0.785, 2.25, -0.055, 0.055, "bois", bois[0], tremble=0.002)
    # Toit à deux pans (faîte le long de x à 2,30 m, égouts à 1,92 m): une dalle d'un seul tenant,
    # rangs de tuiles en bandes de teintes; faîtière posée dessus.
    tuile = ctx.tons("tuile")
    e, zf, ye, yf, xl = 0.07, 0.68, 1.92, 2.3, 0.82
    v, faces, vers, teintes = [], [], [], []

    def pt(x, z, y):
        v.append((x, y, z))
        return len(v) - 1

    rangs = 4
    for sz in (-1, 1):
        pente = (yf - ye) / zf
        nrm = np.array((0.0, 1.0, sz * pente))
        nrm /= np.linalg.norm(nrm)
        for r in range(rangs):
            t0, t1 = r / rangs, (r + 1) / rangs
            za, zb = sz * zf * t0, sz * zf * t1
            ya, yb = yf - (yf - ye) * t0, yf - (yf - ye) * t1
            q = [pt(-xl, za, ya), pt(xl, za, ya), pt(xl, zb, yb), pt(-xl, zb, yb)]
            faces.append(tuple(q))
            vers.append(nrm)
            teintes.append(tuile[(r + (sz > 0)) % 3])
        # Dessous, chant de l'égout, pignons.
        b = [pt(-xl, 0, yf - e), pt(xl, 0, yf - e), pt(xl, sz * zf, ye - e), pt(-xl, sz * zf, ye - e)]
        faces.append(tuple(b))
        vers.append(np.array((0.0, -1.0, -sz * pente)))
        teintes.append(ctx.un("bois_grise", 1))
        h = [pt(-xl, sz * zf, ye), pt(xl, sz * zf, ye), pt(xl, sz * zf, ye - e), pt(-xl, sz * zf, ye - e)]
        faces.append(tuple(h))
        vers.append(np.array((0.0, 0.0, sz)))
        teintes.append(tuile[3])
        for sx in (-1, 1):
            g = [pt(sx * xl, 0, yf), pt(sx * xl, sz * zf, ye), pt(sx * xl, sz * zf, ye - e), pt(sx * xl, 0, yf - e)]
            faces.append(tuple(g))
            vers.append(np.array((sx, 0.0, 0.0)))
            teintes.append(tuile[3])
    s.morceau(v, orientees(v, faces, vers), "tuile", teintes, garde=True)
    barre(s, (-0.8, yf + 0.005, 0), (0.8, yf + 0.005, 0), 0.05, 6, "tuile", tuile[3])
    # Pignons de planches au droit des montants: ils ferment le dessous du toit de côté. Chacun en
    # deux moitiés prises dans le montant (une planche entière le traverserait).
    def sous_toit(z):
        return yf - e - 0.006 - (yf - ye) * abs(z) / zf

    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.59, sx * 0.63))
        for sz in (-1, 1):
            prisme(s, "x", xa, xb, [(sz * 0.62, sous_toit(0.62)), (sz * 0.02, sous_toit(0.62)), (sz * 0.02, sous_toit(0.02))], "bois", bois[2 % len(bois)])
    # Treuil: un tambour entre les montants (ses bouts y sont pris), la corde enroulée au milieu.
    yt = 1.32
    corde = ctx.un("paille", 1)
    # Les spires de la corde: des anneaux alternés, clairs et sombres, sur le tambour.
    spires = 5
    tambour = [(-0.58, yt, 0, 0.075), (-0.2, yt, 0, 0.075)]
    for k in range(spires + 1):
        x = -0.18 + 0.36 * k / spires
        tambour.append((x, yt, 0, 0.092 if k % 2 == 0 else 0.086))
    tambour += [(0.2, yt, 0, 0.075), (0.58, yt, 0, 0.075)]
    pans = 8
    treuil = ctx.un("bois_meuble", 1)
    teintes = [treuil] * (2 * pans) + [c for k in range(spires) for c in [corde if k % 2 == 0 else ton(corde, 0.85)] * pans] + [treuil] * (2 * pans) + [ctx.un("bois_coupe")] * 2
    s.tube(tambour, pans, "bois", teintes, bouts=(True, True))
    # Linteau entre les têtes des montants, sous le faîte: il tient l'écart des montants.
    boite(s, -0.57, 0.57, 2.12, 2.2, -0.045, 0.045, "bois", bois[1], tremble=0.0)
    # Manivelle à l'est: bout d'axe de fer, bras, poignée de bois.
    fer = ctx.un("fer")
    barre(s, (0.64, yt, 0), (0.74, yt, 0), 0.022, 6, "metal", fer)
    barre(s, (0.725, yt, 0), (0.725, yt - 0.2, 0.09), 0.016, 4, "metal", fer)
    barre(s, (0.71, yt - 0.195, 0.088), (0.82, yt - 0.195, 0.088), 0.022, 6, "bois", ctx.un("bois_meuble"))
    # Seau cerclé, pendu à la corde au-dessus de l'eau (son fond sous la margelle).
    yb, hb = 0.74, 0.24
    revolution(s, [(yb, 0.11), (yb + hb, 0.13)], 10, "bois", ctx.tons("bois_meuble"), haut=ctx.un("eau_sombre"), bas=ctx.un("bois_sombre"),
               cercles=((yb + 0.03, yb + 0.055), (yb + hb - 0.075, yb + hb - 0.05)), cercle_couleur=fer)
    # Anse de fer prise dans les douelles au-dessus du cercle haut.
    anse = [(-0.115, yb + hb - 0.025, 0.0, 0.007), (-0.1, yb + hb + 0.06, 0.0, 0.007), (0.0, yb + hb + 0.095, 0.0, 0.007), (0.1, yb + hb + 0.06, 0.0, 0.007), (0.115, yb + hb - 0.025, 0.0, 0.007)]
    s.tube(anse, 4, "metal", fer, bouts=(True, True))
    barre(s, (0.0, yb + hb + 0.099, 0.0), (0.0, yt - 0.082, 0.0), 0.011, 5, "bois", corde)


def _tas_de_buches(s, ctx):
    """Tas de bûches rangé en pyramide (5, 4, 3, 2), bûches couchées le long de z: leurs bouts de
    bois frais regardent l'avant et l'arrière, l'écorce fait les flancs."""
    ecorce = ctx.tons("ecorce_chene") + ctx.tons("bois_mort")[:1]
    coupe = ctx.tons("bois_coupe")
    pas, rc, pans = 0.15, 0.077, 8
    ri = rc * math.cos(math.pi / pans)
    for rang, nombre in enumerate((5, 4, 3, 2)):
        y = ri + rang * pas * math.sqrt(3) / 2
        for k in range(nombre):
            x = (k - (nombre - 1) / 2) * pas
            g = rang * 7 + k
            z0 = -0.4 + penche(g * 1.7, 0.035)
            z1 = 0.4 + penche(g * 2.9, 0.035)
            # Le rang du bas a un pan à plat sur le sol; au-dessus, la section tourne au hasard.
            phase = 0.0 if rang == 0 else entre(0.0, 1.0, g * 3.3)
            rondin_z(s, x, y, z0, z1, rc, pans, ecorce[g % len(ecorce)], coupe[g % len(coupe)], phase=phase, coeur=ton(coupe[g % len(coupe)], 0.82))


def _tonneau(s, ctx, ouvert=False):
    """Tonneau debout (85 cm, on pose dessus): douelles de deux tons, ventre, quatre cercles de fer,
    la bonde sur le ventre côté avant, le fond de planches. `ouvert`: sans ce fond, l'eau dedans."""
    bois = ctx.tons("bois_meuble")
    profil = [(0.0, 0.25), (0.14, 0.287), (0.425, 0.307), (0.71, 0.287), (0.85, 0.25)]
    pans = 12
    creux = ((0.85, 0.224, ctx.un("bois_coupe")), (0.77, 0.23, ctx.un("bois_sombre"))) if ouvert else ()
    revolution(s, profil, pans, "bois", [bois[0], bois[2 % len(bois)], bois[1]], haut=ctx.un("eau_sombre") if ouvert else ctx.un("bois_clair", 1), bas=bois[1], creux=creux,
               cercles=((0.05, 0.1), (0.2, 0.245), (0.605, 0.65), (0.75, 0.8)), cercle_couleur=ctx.un("fer"))
    # Bonde de bois sur le ventre, face à l'avant.
    barre(s, (0, 0.425, 0.27), (0, 0.425, 0.318), 0.032, 6, "bois", ctx.un("bois_sombre"), coupe=ctx.un("bois_coupe"))
    if ouvert:
        return
    # Fond: deux joints de planches en traits sombres.
    for x in (-0.07, 0.07):
        s.morceau([(x - 0.006, 0.8502, -0.22), (x + 0.006, 0.8502, -0.22), (x + 0.006, 0.8502, 0.22), (x - 0.006, 0.8502, 0.22)], [(0, 1, 2, 3)], "bois", ctx.un("bois_sombre"), coeur=(x, 0.0, 0.0))


def _poutre_x(s: Atelier, xs, demi_y, demi_z, y, z, mat, couleurs, bouts=None):
    """Poutre de section rectangulaire le long de x, d'un seul morceau, coupée en tronçons
    (`xs` croissants), un ton par tronçon (bandes d'une lisse); `bouts`: teinte des deux bouts."""
    v, faces, vers, teintes = [], [], [], []
    coins = [(-demi_y, -demi_z), (demi_y, -demi_z), (demi_y, demi_z), (-demi_y, demi_z)]
    normales = [np.array((0.0, 0.0, -1.0)), np.array((0.0, 1.0, 0.0)), np.array((0.0, 0.0, 1.0)), np.array((0.0, -1.0, 0.0))]
    for x in xs:
        v.extend((x, y + dy, z + dz) for dy, dz in coins)
    for i in range(len(xs) - 1):
        for k in range(4):
            j = (k + 1) % 4
            faces.append((4 * i + k, 4 * i + j, 4 * (i + 1) + j, 4 * (i + 1) + k))
            vers.append(normales[k])
            teintes.append(couleurs[i % len(couleurs)])
    for i, signe in ((0, -1.0), (len(xs) - 1, 1.0)):
        faces.append(tuple(4 * i + k for k in range(4)))
        vers.append(np.array((signe, 0.0, 0.0)))
        teintes.append(bouts if bouts is not None else couleurs[0])
    s.morceau(v, orientees(v, faces, vers), mat, teintes, garde=True)


def _lisse(s, ctx):
    """Lisse de passage à niveau relevable (5 cases le long de x): socle et poteau à l'ouest, sa
    lanterne en haut; la lisse rayée rouge et blanc de 4 m, son contrepoids de fonte derrière le
    pivot, repose baissée dans la fourche à l'est. Le nœud `lisse` tourne autour de z, à son
    pivot: 0 baissée en travers de la route, +80 degrés levée (le bras monte, le contrepoids
    descend à côté du poteau, sans le toucher). Avant (+z): le côté de la route d'où l'on arrive."""
    fer = ctx.tons("fer")
    px, py, zb = -1.95, 1.0, 0.19
    boite(s, px - 0.2, px + 0.2, 0, 0.12, -0.18, 0.18, "pierre", ctx.un("pierre", 1), tremble=0.003, dessus=ctx.un("pierre_dessus"))
    boite(s, px - 0.09, px + 0.09, 0.121, 1.3, -0.09, 0.09, "metal", ctx.un("peint_creme"), tremble=0.0)
    boite(s, px - 0.11, px + 0.11, 1.301, 1.34, -0.11, 0.11, "metal", fer[0], tremble=0.0, sans="")
    barre(s, (px, py, 0.05), (px, py, zb), 0.03, 6, "metal", ctx.un("fer_clair"))
    _lanterne_pn(s, ctx, px, 1.342)
    # Fourche d'appui à l'est: la lisse baissée y repose, entre ses deux dents.
    fx = px + 3.85
    dy = 0.06
    boite(s, fx - 0.07, fx + 0.07, 0, 0.06, zb - 0.09, zb + 0.09, "pierre", ctx.un("pierre", 2), tremble=0.002, dessus=ctx.un("pierre_dessus"))
    boite(s, fx - 0.04, fx + 0.04, 0.061, py - dy - 0.004, zb - 0.065, zb + 0.065, "metal", ctx.un("peint_creme"), tremble=0.0)
    for c in (-1, 1):
        za, zb_ = sorted((zb + c * 0.045, zb + c * 0.065))
        boite(s, fx - 0.03, fx + 0.03, py - dy - 0.003, py + 0.04, za, zb_, "metal", fer[0], tremble=0.0, sans="")
    with s.noeud("lisse", (px, py, zb), axe="z", baissee=0, levee=80):
        rouge, blanc = ctx.un("feu_rouge"), ctx.un("creme")
        xs = [px - 0.3, px] + [px + 0.5 * (k + 1) for k in range(8)]
        _poutre_x(s, xs, dy, 0.04, py, zb, "bois", [fer[1]] + [rouge, blanc] * 4, bouts=blanc)
        boite(s, px - 0.4, px - 0.18, py - 0.12, py + 0.1, zb - 0.07, zb + 0.07, "metal", fer[0], tremble=0.0, sans="")
        # Disque rouge bordé de blanc au milieu de la lisse, tourné vers la route.
        xd = px + 2.0
        barre(s, (xd, py, zb + 0.041), (xd, py, zb + 0.053), 0.13, 12, "metal", blanc)
        barre(s, (xd, py, zb + 0.0535), (xd, py, zb + 0.058), 0.095, 12, "metal", rouge)


def _lanterne_pn(s, ctx, x, y):
    """Lanterne du poteau: verre rouge vers la route (+z) et vers la voie, blanc sur les côtés."""
    fer = ctx.tons("fer")
    c = 0.065
    boite(s, x - c - 0.02, x + c + 0.02, y, y + 0.04, -c - 0.02, c + 0.02, "metal", fer[0], tremble=0.0, sans="")
    v = [(x - c, y + 0.04, -c), (x + c, y + 0.04, -c), (x + c, y + 0.04, c), (x - c, y + 0.04, c)]
    v += [(px, py + 0.16, pz) for px, py, pz in v]
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    rouge, verre = ctx.un("feu_rouge"), ctx.un("verre_lampe")
    s.morceau(v, faces, "flamme", [rouge, verre, rouge, verre], coeur=(x, y + 0.12, 0.0))
    for sx in (-1, 1):
        for sz in (-1, 1):
            boite(s, x + sx * c - 0.012, x + sx * c + 0.012, y + 0.04, y + 0.2, sz * c - 0.012, sz * c + 0.012, "metal", fer[1], tremble=0.0, sans="y- y+")
    d = c + 0.05
    pts = [(x - d, y + 0.2, -d), (x + d, y + 0.2, -d), (x + d, y + 0.2, d), (x - d, y + 0.2, d), (x, y + 0.28, 0.0)]
    s.morceau(pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 3, 2, 1)], "metal", fer[0], coeur=(x, y + 0.23, 0.0))
    s.octa(0.025, 0.035, 0.025, at(x, y + 0.3, 0.0), "metal", fer[1])


def _pupitre(s, ctx):
    """Pupitre de fanfare: trépied et tige de fer, plateau penché vers l'arrière (on le lit debout,
    de l'avant), rebord où tient le cahier ouvert; deux pages de portées."""
    fer = ctx.tons("fer")
    for k in range(3):
        a = k / 3 * math.tau + math.pi / 2
        barre(s, (math.cos(a) * 0.26, 0, math.sin(a) * 0.26), (math.cos(a) * 0.018, 0.36, math.sin(a) * 0.018), 0.012, 5, "metal", fer[0], bouts=(False, True))
    barre(s, (0, 0.32, 0), (0, 0.41, 0), 0.026, 6, "metal", fer[1])
    # Tige en deux brins coulissants, serrés par la bague à vis (la hauteur se règle).
    barre(s, (0, 0.39, 0), (0, 0.735, 0), 0.011, 6, "metal", fer[0])
    barre(s, (0, 0.745, 0), (0, 1.08, 0), 0.009, 6, "metal", fer[0])
    barre(s, (0, 0.72, 0), (0, 0.76, 0), 0.02, 6, "metal", fer[1])
    s.octa(0.016, 0.016, 0.03, at(0, 0.74, 0.035), "metal", ctx.un("laiton"))
    inc = -0.35
    with s.groupe(at(0, 1.1, 0.0143, 0, inc)):
        boite(s, -0.03, 0.03, -0.06, 0.02, -0.04, -0.0065, "metal", fer[1], tremble=0.0, sans="")
        boite(s, -0.25, 0.25, -0.17, 0.17, -0.006, 0.006, "metal", fer[0], tremble=0.0, sans="")
        boite(s, -0.25, 0.25, -0.19, -0.171, -0.006, 0.05, "metal", fer[0], tremble=0.0, sans="")
        papier = ctx.un("papier")
        encre = ctx.un("fond")
        for x0, x1 in ((-0.22, -0.006), (0.006, 0.22)):
            boite(s, x0, x1, -0.165, 0.15, 0.0065, 0.009, "etoffe", papier, tremble=0.0, sans="z-")
            for portee in range(3):
                for ligne in range(5):
                    yl = 0.11 - portee * 0.09 - ligne * 0.012
                    s.morceau([(x0 + 0.015, yl, 0.0095), (x1 - 0.015, yl, 0.0095), (x1 - 0.015, yl + 0.003, 0.0095), (x0 + 0.015, yl + 0.003, 0.0095)], [(0, 1, 2, 3)], "etoffe", encre, coeur=((x0 + x1) / 2, yl, -1.0))
                for n in range(4):
                    xn = x0 + 0.04 + n * (x1 - x0 - 0.06) / 4
                    yn = 0.11 - portee * 0.09 - 0.012 * ((n * 3 + portee) % 5)
                    s.morceau([(xn - 0.007, yn - 0.004, 0.0098), (xn + 0.007, yn - 0.004, 0.0098), (xn + 0.007, yn + 0.004, 0.0098), (xn - 0.007, yn + 0.004, 0.0098)], [(0, 1, 2, 3)], "etoffe", encre, coeur=(xn, yn, -1.0))


def _bibliotheque(s, ctx):
    """Bibliothèque basse à trois rayons (86 x 33 cm, 1,45 m: on voit le dessus et on atteint le
    rayon du haut), les montants à plat sur le sol, le dos contre le mur (z le plus bas) comme
    l'armoire. Rayon du bas: livres debout et un coffret; du milieu: un bocal, un pot de plante,
    des livres couchés; du haut: du linge plié et des livres. Les planches sont des volumes
    fermés, le dos aussi: on tourne autour sans voir à travers."""
    bois = ctx.tons("bois_meuble")
    clair = ctx.tons("bois_clair")
    w, z0, z1, h = 0.86, -0.3, 0.03, 1.45
    e = 0.03
    for sx in (-1, 1):
        boite(s, sx * (w / 2 - e / 2) - e / 2, sx * (w / 2 - e / 2) + e / 2, 0.0, h - 0.03, z0, z1, "bois", bois[1], tremble=0.002, sans="")
    boite(s, -w / 2 + e - 0.002, w / 2 - e + 0.002, 0.1, h - 0.02, z0, z0 + 0.016, "bois", bois[2], tremble=0.0, sans="")
    boite(s, -w / 2 - 0.01, w / 2 + 0.01, h - 0.035, h, z0 - 0.0, z1 + 0.02, "bois", bois[0], tremble=0.0, dessus=clair[0], sans="")
    boite(s, -w / 2 + e - 0.002, w / 2 - e + 0.002, 0.0, 0.1, z1 - 0.025, z1 - 0.002, "bois", ctx.un("bois_sombre"), tremble=0.0, sans="")
    rayons = (0.1, 0.55, 1.0)
    for y in rayons:
        boite(s, -w / 2 + e - 0.002, w / 2 - e + 0.002, y, y + 0.03, z0 + 0.014, z1, "bois", bois[0], tremble=0.0, dessus=clair[1], sans="")
    livres = ctx.tons("etoffes")
    def pile(x0, y0, kinds):
        """Livres debout côte à côte à partir de x0: (épaisseur, hauteur) de chacun."""
        x = x0
        for k, (ep, ha) in enumerate(kinds):
            boite(s, x, x + ep, y0, y0 + ha, z0 + 0.05, z0 + 0.25, "etoffe", livres[(k + int(10 * x)) % len(livres)], tremble=0.0, sans="")
            x += ep + 0.002
        return x
    y1 = rayons[0] + 0.03
    fin = pile(-0.38, y1, ((0.035, 0.3), (0.045, 0.34), (0.03, 0.28), (0.04, 0.32), (0.05, 0.36), (0.032, 0.3), (0.04, 0.33)))
    # Coffret de bois clair posé à côté des livres, couvercle et fermoir.
    boite(s, 0.12, 0.36, y1, y1 + 0.17, z0 + 0.06, z0 + 0.26, "bois", clair[2], tremble=0.0, sans="")
    boite(s, 0.115, 0.365, y1 + 0.17, y1 + 0.2, z0 + 0.055, z0 + 0.265, "bois", bois[1], tremble=0.0, sans="")
    boite(s, 0.2, 0.28, y1 + 0.1, y1 + 0.14, z0 + 0.26, z0 + 0.268, "metal", ctx.un("laiton"), tremble=0.0, sans="")
    y2 = rayons[1] + 0.03
    # Bocal de confiture, pot de plante (feuilles sur une tige courte), livres couchés en pile.
    colonne(s, -0.3, z0 + 0.16, y2, y2 + 0.17, 0.065, 7, "vitre", ctx.un("confiture"), dessus=ctx.un("etoffes", 2))
    colonne(s, -0.12, z0 + 0.16, y2, y2 + 0.12, 0.055, 7, "vitre", ctx.un("gres", 1), dessus=ctx.un("terre_mouillee"))
    for k, (a, rr) in enumerate(((0.3, 0.1), (2.2, 0.09), (4.0, 0.085))):
        s.feuille((-0.12, y2 + 0.11, z0 + 0.16), (math.cos(a), 0.9, math.sin(a)), rr * 2.2, 0.06, "tige", ctx.un("tige", k), cambre=0.3)
    haut_pile = y2
    for k, (ep, larg) in enumerate(((0.05, 0.28), (0.045, 0.25), (0.04, 0.22))):
        boite(s, 0.05, 0.05 + larg, haut_pile, haut_pile + ep, z0 + 0.04, z0 + 0.26, "etoffe", livres[(k + 1) % len(livres)], tremble=0.0, sans="")
        haut_pile += ep
    boite(s, 0.18, 0.4, haut_pile, haut_pile + 0.05, z0 + 0.05, z0 + 0.25, "etoffe", ctx.un("craie"), tremble=0.0, sans="")
    y3 = rayons[2] + 0.03
    # Linge plié: trois piles de couleurs, puis des livres debout à droite.
    for k, (x, ha, col) in enumerate(((-0.36, 0.2, ctx.un("craie")), (-0.18, 0.15, ctx.un("etoffes", 1)), (0.0, 0.22, ctx.un("craie")))):
        boite(s, x, x + 0.15, y3, y3 + ha * 0.5, z0 + 0.05, z0 + 0.25, "etoffe", col, tremble=0.0, sans="")
        boite(s, x, x + 0.15, y3 + ha * 0.5, y3 + ha, z0 + 0.05, z0 + 0.25, "etoffe", ton(col, 0.9), tremble=0.0, sans="")
    pile(0.19, y3, ((0.04, 0.3), (0.035, 0.26), (0.045, 0.32), (0.04, 0.28)))


def _chevet(s, ctx):
    """Table de chevet (46 x 55 cm, plateau à 75 cm, pour la fiche): quatre pieds courts, un tiroir
    à bouton de laiton sous le plateau, une niche ouverte dessous (on y range un livre ou des
    pantoufles), le fond plus sombre. Tout en volumes fermés; le côté ouvert est vers +z."""
    bois = ctx.tons("bois_meuble")
    clair = ctx.tons("bois_clair")
    w, z0, z1 = 0.46, -0.275, 0.275
    for sx in (-1, 1):
        for sz in (-1, 1):
            boite(s, sx * 0.2 - 0.02, sx * 0.2 + 0.02, 0.0, 0.13, sz * 0.235 - 0.02, sz * 0.235 + 0.02, "bois", bois[1], tremble=0.0, sans="")
    c0, c1 = 0.12, 0.725
    # Corps: deux flancs pleins, fond, tablette du bas et tablette du milieu.
    for sx in (-1, 1):
        xa, xb = sorted((sx * (w / 2 - 0.03), sx * w / 2))
        boite(s, xa, xb, c0, c1, z0 + 0.01, z1 - 0.01, "bois", bois[1], tremble=0.0, sans="")
    boite(s, -w / 2 + 0.028, w / 2 - 0.028, c0 + 0.02, c1, z0 + 0.01, z0 + 0.03, "bois", ton(bois[2], 0.62), tremble=0.0, sans="")
    boite(s, -w / 2 + 0.028, w / 2 - 0.028, c0, c0 + 0.03, z0 + 0.012, z1 - 0.01, "bois", bois[0], tremble=0.0, sans="", dessus=clair[1])
    boite(s, -w / 2 + 0.028, w / 2 - 0.028, 0.4, 0.43, z0 + 0.012, z1 - 0.01, "bois", bois[0], tremble=0.0, sans="", dessus=clair[1])
    # Tiroir: façade en léger relief, deux filets, bouton de laiton.
    boite(s, -0.2, 0.2, 0.44, 0.69, z1 - 0.012, z1 + 0.012, "bois", clair[1], tremble=0.0, sans="")
    boite(s, -0.165, 0.165, 0.475, 0.655, z1 + 0.011, z1 + 0.018, "bois", clair[2], tremble=0.0, sans="")
    s.octa(0.018, 0.018, 0.016, at(0, 0.565, z1 + 0.03), "metal", ctx.un("laiton"))
    # Plateau qui déborde de 1 cm sur les quatre côtés.
    boite(s, -w / 2 - 0.01, w / 2 + 0.01, 0.72, 0.75, z0 - 0.01, z1 + 0.01, "bois", bois[0], tremble=0.0, dessus=clair[0], sans="")


# ---------------------------------------------------------------------- baquet, nichoir, poteau, boîte, trouvailles
def _cuve_ronde(s: Atelier, r_haut, r_eau, y_haut, y_eau, pans, couleur_levre, couleur_dedans, couleur_eau, phase=0.5, mat="bois"):
    """Lèvre plate, paroi de dedans et nappe d'eau d'une cuve ronde ouverte (un seul morceau). Le
    dehors est fait à part (`revolution`, sans fond du haut): les deux se rejoignent à la lèvre.
    `r_eau` = (rayon du dedans en haut, rayon de la nappe)."""
    angles = [(k + phase) / pans * math.tau for k in range(pans)]
    v, faces, vers, teintes = [], [], [], []
    for r, y in ((r_haut, y_haut), (r_eau[0], y_haut), (r_eau[1], y_eau)):
        v.extend((math.cos(a) * r, y, math.sin(a) * r) for a in angles)
    for k in range(pans):
        j = (k + 1) % pans
        faces.append((k, j, pans + j, pans + k))
        vers.append(np.array((0.0, 1.0, 0.0)))
        teintes.append(couleur_levre)
    for k in range(pans):
        j = (k + 1) % pans
        faces.append((pans + k, pans + j, 2 * pans + j, 2 * pans + k))
        a = (k + 0.5 + phase) / pans * math.tau
        vers.append(np.array((-math.cos(a), 0.0, -math.sin(a))))
        teintes.append(couleur_dedans)
    c = len(v)
    v.append((0.0, y_eau, 0.0))
    for k in range(pans):
        faces.append((2 * pans + k, 2 * pans + (k + 1) % pans, c))
        vers.append(np.array((0.0, 1.0, 0.0)))
        teintes.append(couleur_eau)
    s.morceau(v, orientees(v, faces, vers), mat, teintes, garde=True)


def _baquet_rond(s, ctx):
    """Baquet rond de douelles cerclé de fer (80 cm, 45 cm de haut): un peu plus large en haut,
    trois cercles, deux oreilles de prise, de l'eau à 11 cm sous la lèvre."""
    bois = ctx.tons("bois_meuble")
    pans, h, r0, r1, e = 14, 0.45, 0.36, 0.4, 0.032
    revolution(s, [(0.0, r0), (h, r1)], pans, "bois", [bois[0], bois[2 % len(bois)], bois[1]], haut=None, bas=ctx.un("bois_sombre"),
               cercles=((0.03, 0.085), (0.19, 0.245), (0.355, 0.415)), cercle_couleur=ctx.un("fer"))
    _cuve_ronde(s, r1, (r1 - e, r1 - e - 0.012), h, h - 0.11, pans, ctx.un("bois_clair", 1), ton(bois[1], 0.82), ctx.un("eau_sombre"))
    # Oreilles de prise: deux tasseaux enfoncés dans la paroi, sous la lèvre.
    boite(s, 0.385, 0.45, 0.31, 0.39, -0.07, 0.07, "bois", bois[1], tremble=0.0, sans="")
    boite(s, -0.45, -0.385, 0.31, 0.39, -0.07, 0.07, "bois", bois[1], tremble=0.0, sans="")


def _nichoir(s, ctx):
    """Nichoir de planches sur son piquet (1,66 m): piquet, caisse, toit à deux pentes (faîtage
    de l'avant à l'arrière, pignon face à la porte), trou rond sur le pignon, bâton d'envol."""
    bois = ctx.tons("bois_meuble")
    clair = ctx.tons("bois_clair")
    colonne(s, 0, 0, 0, 1.32, 0.045, 6, "bois", ctx.un("bois_grise"), dessus=ctx.un("bois_coupe"))
    boite(s, -0.12, 0.12, 1.24, 1.52, -0.1, 0.1, "bois", clair[0], tremble=0.0, sans="y- y+")
    # Joints de planches sur le pignon avant.
    for x in (-0.04, 0.04):
        boite(s, x - 0.004, x + 0.004, 1.25, 1.51, 0.1, 0.103, "bois", bois[1], tremble=0.0, sans="")
    prisme(s, "z", -0.15, 0.15, [(-0.18, 1.5), (0.18, 1.5), (0.0, 1.66)], "bois", bois[0], dessus=ctx.un("bois_clair", 2))
    # Trou d'envol: disque sombre sur le pignon, bâton d'envol dessous.
    cx, cy, r = 0.0, 1.4, 0.04
    disque = [(cx + math.cos(t / 10 * math.tau) * r, cy + math.sin(t / 10 * math.tau) * r, 0.1035) for t in range(10)]
    s.morceau(disque, [tuple(range(10))], "bois", ctx.un("noir"), coeur=(cx, cy, 0.0))
    barre(s, (0, 1.33, 0.09), (0, 1.33, 0.17), 0.012, 5, "bois", bois[1])


def _caillou_de_pied(s, ctx, x, z, rx, ry, rz, cap, graine):
    """Pierre calée au pied d'un piquet (un piquet planté tient par ses cailloux)."""
    pierre = ctx.tons("pierre")
    s.galet(rx, ry, rz, at(x, 0, z, ry=cap), "pierre", pierre[int(graine) % len(pierre)], graine, points=10, pose=0.35)


def _mot(s, ctx, x0, x1, y, z, sens, graine):
    """Un nom de lieu à l'encre sur une planche: des lettres de largeurs inégales (blocs de 3,6 à
    5 cm de haut sur 1,3 à 2,5 cm de large), du bord x0 au bord x1; `sens` +1 tourné vers +z, -1
    vers -z."""
    x = min(x0, x1) + 0.012
    fin = max(x0, x1) - 0.012
    k = 0
    while True:
        larg = 0.013 + 0.012 * ((k * 5 + graine * 3) % 3) / 2
        if x + larg > fin:
            break
        haut = 0.05 if (k + graine) % 4 else 0.036
        s.morceau([(x, y - 0.025, z), (x + larg, y - 0.025, z), (x + larg, y - 0.025 + haut, z), (x, y - 0.025 + haut, z)], [(0, 1, 2, 3)], "etoffe", ctx.un("cafe"),
                  coeur=(x + larg / 2, y, z - sens * 1.0))
        x += larg + 0.011 + 0.008 * ((k + graine) % 2)
        k += 1


def _poteau_indicateur(s, ctx):
    """Poteau indicateur de carrefour (2,55 m): un piquet carré calé de cailloux, deux colliers de
    fer, un chapeau, et trois bras de planche à bout pointu à 2,30, 2,04 et 1,78 m (le plus bas
    passe au-dessus d'une tête de 1,70 m: on le lit de loin, sans lever le bras). Deux bras vont
    vers l'est, un vers l'ouest; chacun porte son nom de lieu à l'encre des deux côtés. Largeur
    hors tout inférieure à 1 m: il tient dans sa case."""
    clair = ctx.tons("bois_clair")
    fer = ctx.tons("fer")
    haut = 2.55
    boite(s, -0.06, 0.06, 0, haut, -0.06, 0.06, "bois", ctx.un("bois_grise"), tremble=0.003, dessus=ctx.un("bois_coupe"), sans="y-")
    # Chapeau à quatre pans, un peu plus large que le piquet: il jette l'eau.
    s.octa(0.085, 0.055, 0.085, at(0, haut + 0.01, 0), "bois", ctx.un("bois_grise", 1), dessus=ctx.un("bois_coupe", 1))
    for y in (0.34, 1.5):
        # Collier: quatre plaques fermées autour du piquet (celle de devant et celle de derrière
        # prennent les coins), collées à ses faces.
        for z0, z1 in ((0.06, 0.066), (-0.066, -0.06)):
            boite(s, -0.066, 0.066, y, y + 0.035, z0, z1, "metal", fer[0], tremble=0.0, sans="")
        for x0, x1 in ((0.06, 0.066), (-0.066, -0.06)):
            boite(s, x0, x1, y, y + 0.035, -0.06, 0.06, "metal", fer[0], tremble=0.0, sans="")
    # Cailloux de calage au pied (la fouille du piquet), du côté des bras comme du côté du dos.
    for k, (x, z, rx, rz, cap) in enumerate(((0.12, 0.05, 0.07, 0.06, 0.4), (-0.11, 0.07, 0.065, 0.055, 1.1), (0.03, 0.14, 0.06, 0.05, 0.2),
                                              (-0.02, -0.13, 0.07, 0.06, 2.0), (0.13, -0.08, 0.06, 0.05, 0.9), (-0.14, -0.05, 0.055, 0.05, 1.7))):
        _caillou_de_pied(s, ctx, x, z, rx, 0.05 + 0.01 * (k % 2), rz, cap, 31 + k)
    o = 0.056
    for k, (y, sens, long) in enumerate(((2.3, 1, 0.37), (2.04, -1, 0.3), (1.78, 1, 0.25))):
        h = 0.15
        pointe = 0.07
        profil = [(sens * o, y - h / 2), (sens * (o + long), y - h / 2), (sens * (o + long + pointe), y), (sens * (o + long), y + h / 2), (sens * o, y + h / 2)]
        # Bras: planche de 3,5 cm vissée devant le piquet (enfoncée de 4 mm), bout pointu.
        prisme(s, "z", 0.052, 0.087, profil, "bois", clair[k % len(clair)], dessus=ctx.un("bois_clair", 2))
        for z, sg in ((0.0875, 1), (0.0515, -1)):
            _mot(s, ctx, sens * (o + 0.012), sens * (o + long - 0.004), y, z + sg * 0.0012, sg, k)
        # Deux clous à tête ronde sur le bras, près du piquet.
        for dy in (-0.045, 0.045):
            s.octa(0.007, 0.007, 0.004, at(sens * (o + 0.034), y + dy, 0.0885), "metal", fer[1])


def _boite_aux_lettres(s, ctx):
    """Boîte aux lettres jaune sur son piquet, tournée vers la rue (avant vers +z): caisse à toit
    arrondi (35 x 20 cm, 30 cm de haut) dont le fond est à 1,00 m; la fente est à 1,25 m (une main
    d'adulte l'atteint sans lever le coude, un enfant de dix ans aussi), surmontée d'un auvent de
    zinc contre la pluie; la porte de relève se rabat sur deux gonds, fermée par un loquet; un
    drapeau rouge se lève sur le côté quand il y a du courrier; une lettre dépasse de la fente. Le
    piquet est calé de cailloux et soutenu par une jambe de force."""
    jaune = ctx.un("peint_jaune")
    jaune2 = ctx.un("peint_jaune", 1)
    fer = ctx.tons("fer")
    gris = ctx.un("bois_grise")
    boite(s, -0.045, 0.045, 0, 1.03, -0.045, 0.045, "bois", gris, tremble=0.003, dessus=ctx.un("bois_coupe"), sans="y-")
    # Jambe de force: du piquet vers l'arrière, sous la caisse.
    barre(s, (0, 0.55, -0.04), (0, 1.0, -0.17), 0.015, 5, "bois", gris, bouts=(False, True))
    for k, (x, z, rx, rz, cap) in enumerate(((0.1, 0.04, 0.06, 0.05, 0.3), (-0.1, 0.05, 0.055, 0.05, 1.2), (0.0, 0.11, 0.05, 0.045, 0.7), (-0.03, -0.1, 0.06, 0.05, 2.1))):
        _caillou_de_pied(s, ctx, x, z, rx, 0.045, rz, cap, 51 + k)
    # Caisse: corps de 1,00 à 1,30 m, toit en berceau jusqu'à 1,39 m.
    boite(s, -0.175, 0.175, 1.0, 1.3, -0.1, 0.1, "bois", jaune, tremble=0.0, sans="y-")
    prisme(s, "x", -0.18, 0.18, [(-0.105, 1.3), (0.105, 1.3), (0.092, 1.345), (0.0, 1.39), (-0.092, 1.345)], "bois", jaune, dessus=jaune2)
    # Porte de relève sur la face avant: panneau en léger relief, deux gonds à gauche, loquet à droite.
    boite(s, -0.15, 0.15, 1.03, 1.2, 0.1, 0.108, "bois", jaune2, tremble=0.0, sans="y-")
    for y in (1.055, 1.175):
        boite(s, -0.152, -0.09, y - 0.009, y + 0.009, 0.108, 0.113, "metal", fer[0], tremble=0.0, sans="")
    boite(s, 0.1, 0.13, 1.09, 1.13, 0.108, 0.114, "metal", fer[0], tremble=0.0, sans="")
    # Fente (1,25 m): trait sombre sur la face avant, auvent de zinc en saillie dessus.
    plaque(s, -0.11, 0.11, 1.238, 1.262, 0.1002, "metal", ctx.un("noir"))
    boite(s, -0.125, 0.125, 1.268, 1.282, 0.1, 0.14, "metal", ctx.un("zinc"), tremble=0.0, sans="")
    # Lettre engagée dans la fente: l'enveloppe sort de 5 cm, son timbre rouge dans le coin.
    boite(s, -0.045, 0.045, 1.246, 1.252, 0.092, 0.152, "etoffe", ctx.un("papier"), tremble=0.0, sans="")
    boite(s, 0.02, 0.04, 1.2461, 1.2519, 0.13, 0.15, "etoffe", ctx.un("coquelicot"), tremble=0.0, sans="")
    # Plaque du nom sur la porte: étiquette et deux filets d'encre.
    plaque(s, -0.08, 0.08, 1.1, 1.17, 0.1085, "etoffe", ctx.un("papier"))
    for y in (1.145, 1.115):
        plaque(s, -0.06, 0.06, y, y + 0.011, 0.1088, "etoffe", ctx.un("cafe"))
    # Drapeau levé sur le flanc droit: tige verticale sur un pivot, fanion rouge tourné vers l'avant.
    boite(s, 0.175, 0.19, 1.07, 1.26, -0.02, 0.012, "metal", fer[1], tremble=0.0, sans="")
    boite(s, 0.175, 0.19, 1.2, 1.26, 0.012, 0.09, "etoffe", ctx.un("coquelicot"), tremble=0.0, sans="")
    s.octa(0.012, 0.012, 0.012, at(0.19, 1.085, -0.004), "metal", fer[0])


def _lit_de_berge(s, ctx, rx, rz, ton_sol, graine, mat="terre", dessus=None, decale=(0.0, 0.0)):
    """Lit de la trouvaille: une plaque irrégulière de terre mouillée ou de gravier de 2 cm,
    enfoncée dans le sol. Les trouvailles y sont posées: rien ne flotte, et la tache se lit de
    loin (le reste du sol est plus clair)."""
    s.galet(rx, 0.014, rz, at(decale[0], 0, decale[1], ry=graine * 0.7), mat, ton_sol, graine, points=12, pose=0.5, dessus=dessus)


def _plumes_heron(s, ctx):
    """Cinq plumes de héron couchées sur un lit de boue de berge, entre des brins de roseau: trois
    grises, deux presque blanches (les couvertures), chacune sur son tuyau."""
    plume = ctx.tons("plume_heron")
    boue = ctx.tons("terre_mouillee")
    _lit_de_berge(s, ctx, 0.3, 0.24, boue[0], 81, dessus=ctx.un("terre_mouillee_dessus"))
    y = 0.012
    for k, (x, z, cap, long, clair) in enumerate(((-0.12, 0.07, 0.6, 0.38, False), (0.1, -0.08, -0.5, 0.32, False), (0.0, 0.17, 2.3, 0.28, True),
                                                   (-0.05, -0.13, 3.6, 0.3, False), (0.16, 0.12, 1.4, 0.24, True))):
        d = (math.cos(cap), 0.06, math.sin(cap))
        haut = ctx.un("os_plume") if clair else plume[k % len(plume)]
        s.feuille((x, y, z), d, long, 0.1, "fleur", haut, envers=plume[(k + 1) % len(plume)], cambre=0.1)
        barre(s, (x, y, z), (x + d[0] * long * 0.97, y + 0.012, z + d[2] * long * 0.97), 0.006, 4, "tige", ctx.un("os_plume"), bouts=(True, True))
    herbe = ctx.tons("herbe_berge")
    for k in range(7):
        a = k * 0.9
        x0 = -0.26 + 0.07 * k
        z0 = -0.2 + 0.05 * math.sin(k * 1.7)
        s.brin((x0, 0.0, z0), (x0 + 0.05 * math.cos(a), 0.2 + 0.04 * (k % 3), z0 + 0.05 * math.sin(a)), 0.035, "tige", herbe[k % len(herbe)])


def _peigne(s, x, z, cap, r, clair, sombre):
    """Coquille striée (peigne) couchée, charnière à l'origine, éventail ouvert vers +x: sept
    côtes en relief, une sur deux plus claire, bord festonné. Solide fermé, posé au sol."""
    n = 7
    angles = [math.radians(-68 + 136 * i / n) for i in range(n + 1)]
    v = [(0.0, 0.018, 0.0)]
    for i, a in enumerate(angles):
        v.append((r * math.cos(a), 0.03 if i % 2 == 0 else 0.016, r * math.sin(a)))
    v.append((0.0, 0.0, 0.0))
    v.extend((r * math.cos(a), 0.0, r * math.sin(a)) for a in angles)
    m = n + 1
    faces, vers, teintes = [], [], []
    for i in range(n):
        faces.append((0, 1 + i, 2 + i))
        vers.append(np.array((0.0, 1.0, 0.0)))
        teintes.append(clair if i % 2 == 0 else sombre)
    for i in range(n):
        a = (angles[i] + angles[i + 1]) / 2
        faces.append((1 + i, 2 + i, m + 2 + i + 1, m + 2 + i))
        vers.append(np.array((math.cos(a), 0.0, math.sin(a))))
        teintes.append(sombre if i % 2 == 0 else clair)
    for j, (h, b0) in enumerate(((1, m + 2), (n + 1, m + 2 + n))):
        faces.append((0, h, b0, m + 1))
        a = angles[0] if j == 0 else angles[-1]
        vers.append(np.array((-math.sin(a), 0.0, math.cos(a))) * (-1.0 if j == 0 else 1.0))
        teintes.append(sombre)
    s.morceau(v, orientees(v, faces, vers), "pierre", teintes, at(x, 0, z, ry=cap), garde=True)


def _coquilles_greve(s, ctx):
    """Coquilles de la grève: cinq peignes striés couchés sur un lit de gravier clair, deux
    coquillages enroulés, un galet de la rivière."""
    co = ctx.tons("coquille_greve")
    grav = ctx.tons("gravier_berge")
    _lit_de_berge(s, ctx, 0.3, 0.25, grav[0], 41, mat="pierre", dessus=grav[1])
    for k, (x, z, cap, r) in enumerate(((-0.16, -0.06, 0.4, 0.1), (0.07, -0.13, 2.0, 0.085), (0.0, 0.1, -0.8, 0.095), (-0.15, 0.13, 1.3, 0.08), (0.17, 0.08, 3.4, 0.075))):
        _peigne(s, x, z, cap, r, co[k % 2], co[2])
    for x, z, cap in ((0.12, 0.17, 0.2), (-0.03, -0.18, 2.6)):
        s.tube([(-0.05, 0.036, 0, 0.0), (-0.02, 0.04, 0, 0.026), (0.02, 0.042, 0, 0.034), (0.06, 0.04, 0, 0.03)], 7, "pierre", co[-1], matrice=at(x, -0.01, z, ry=cap), bouts=(False, True), coupe=ctx.un("fond"))
    s.galet(0.06, 0.04, 0.05, at(0.22, 0, -0.1, ry=0.5), "pierre", ctx.un("galet_veine"), 47, points=10, pose=0.3)


def _mulettes(s, ctx):
    """Mulettes du bief: cinq moules d'eau douce, sombres dehors, nacrées dedans, valves
    entrouvertes, sur un lit de gravier clair du bord de l'eau (le gris sombre des valves s'y lit)."""
    moule = ctx.tons("moule")
    nacre = ctx.un("nacre")
    grav = ctx.tons("gravier_berge")
    _lit_de_berge(s, ctx, 0.31, 0.25, grav[0], 62, mat="pierre", dessus=grav[1])
    for k, (x, z, cap, e) in enumerate(((-0.15, -0.05, 0.3, 1.0), (0.1, -0.13, 2.5, 0.95), (0.13, 0.12, 1.1, 1.0), (-0.1, 0.14, 3.7, 0.9), (0.0, 0.0, 5.2, 0.7))):
        s.galet(0.1 * e, 0.045 * e, 0.058 * e, at(x, 0.01, z, ry=cap), "pierre", moule[k % len(moule)], 53 + k, points=10, pose=0.2,
                coupe=((0, 0.15, 0), (0, 1, 0)), frais=nacre)


def _limnees(s, ctx):
    """Limnées de l'étang: huit coquilles en spirale, ambrées, sur le flanc, sur un lit de gravier
    clair (l'ambre s'y lit), avec une feuille de nénuphar échouée."""
    amb = ctx.tons("limnee")
    grav = ctx.tons("gravier_berge")
    _lit_de_berge(s, ctx, 0.3, 0.25, grav[1], 66, mat="pierre", dessus=grav[0])
    for k, (x, z, cap, e) in enumerate(((-0.15, -0.08, 0.5, 1.0), (0.04, -0.15, 2.0, 0.85), (0.16, 0.0, -0.4, 1.0), (-0.04, 0.06, 3.3, 0.9), (0.1, 0.16, 1.2, 0.8),
                                        (-0.18, 0.15, 2.7, 0.75), (0.2, -0.12, 4.4, 0.7), (-0.08, -0.2, 5.5, 0.65))):
        s.tube([(-0.06 * e, 0.045 * e, 0, 0.0), (-0.035 * e, 0.045 * e, 0, 0.028 * e), (0.0, 0.045 * e, 0, 0.04 * e), (0.045 * e, 0.045 * e, 0, 0.042 * e), (0.075 * e, 0.045 * e, 0, 0.03 * e)],
               7, "pierre", amb[k % len(amb)], matrice=at(x, 0.0, z, ry=cap), bouts=(False, True), coupe=ctx.un("fond"))
    herbe = ctx.tons("herbe_berge")
    s.feuille((-0.1, 0.02, 0.0), (0.4, 0.05, 0.9), 0.2, 0.2, "tige", herbe[1], envers=herbe[0], cambre=0.05)


def _tessons(s, ctx):
    """Tessons du lavoir: sept éclats de faïence blanche à filet bleu, éparpillés sur la pierre
    mouillée de la rigole, et le bord d'une assiette (un arc de rebord bleu)."""
    blanc = ctx.un("email")
    bleu = ctx.un("peint_bleu")
    boue = ctx.tons("terre_mouillee")
    _lit_de_berge(s, ctx, 0.36, 0.3, boue[0], 91, dessus=ctx.un("terre_mouillee_dessus"))
    formes = (
        ((-0.2, -0.1), (0.0, -0.14), (0.12, -0.02), (0.02, 0.1), (-0.16, 0.05)),
        ((0.04, 0.0), (0.16, -0.06), (0.2, 0.06), (0.1, 0.12)),
        ((-0.06, 0.0), (0.04, 0.02), (0.0, 0.1), (-0.1, 0.08)),
        ((0.0, 0.0), (0.1, 0.0), (0.06, 0.07)),
        ((0.0, 0.0), (0.08, -0.02), (0.1, 0.05), (0.02, 0.07)),
        ((0.0, 0.0), (0.07, 0.01), (0.04, 0.06)),
        ((0.0, 0.0), (0.09, 0.0), (0.09, 0.05), (0.01, 0.06)),
    )
    places = ((0.0, 0.0), (0.0, 0.0), (-0.3, 0.2), (0.28, 0.18), (0.26, -0.22), (-0.3, -0.2), (-0.02, 0.28))
    for k, (poly, (ox, oz)) in enumerate(zip(formes, places)):
        pts = [(x + ox, z + oz) for x, z in poly]
        n = len(pts)
        base = 0.0
        v = [(x, base, z) for x, z in pts] + [(x, base + 0.024 + 0.002 * (k % 3), z) for x, z in pts]
        faces = [tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
        cx = sum(p[0] for p in pts) / n
        cz = sum(p[1] for p in pts) / n
        s.morceau(v, faces, "pierre", blanc, coeur=(cx, base + 0.005, cz), dessus=bleu if k % 3 == 0 else None)


def _galets_veines(s, ctx):
    """Galets veinés: six galets gris, chacun traversé d'une veine de quartz blanc, sur un lit de
    gravier de rivière."""
    gris = ctx.tons("galet_veine")
    veine = ctx.un("quartz")
    boue = ctx.tons("terre_mouillee")
    _lit_de_berge(s, ctx, 0.32, 0.26, boue[2], 77, dessus=ctx.un("terre_mouillee_dessus"))
    for k, (x, z, cap, e) in enumerate(((-0.16, -0.08, 0.3, 1.0), (0.1, -0.14, 1.4, 0.8), (0.14, 0.08, 2.2, 0.95), (-0.06, 0.14, 0.9, 0.75), (-0.24, 0.12, 2.9, 0.6), (0.02, -0.01, 1.9, 0.65))):
        s.galet(0.12 * e, 0.07 * e, 0.09 * e, at(x, 0.0, z, ry=cap), "pierre", gris[k % len(gris)], 71 + k, points=12, pose=0.3, veine=(veine, 0.22))


# ---------------------------------------------------------------------- famille
# ---------------------------------------------------------------------- tableau, autel, cloche, leviers, meules (2026-12-04)
def _craie_plaque(s, x0, x1, y0, y1, z, couleur):
    """Trait de craie: plaque plate sur l'ardoise, tournée vers +z."""
    plaque(s, x0, x1, y0, y1, z, "etoffe", couleur)


def _tableau_noir(s, ctx):
    """Tableau noir d'école (2 x 1 cases, au mur, bas du cadre à 0,92 m, haut à 2,00 m): ardoise
    sombre en retrait dans un cadre de chêne, rigole à craies dessous avec craies et brosse, un peu
    d'écriture à la craie (date, deux lignes, une addition) et un coin mal essuyé."""
    bois = ctx.tons("bois_meuble")
    z0 = -0.5
    craie = ctx.un("craie")
    ardoise = ton(ctx.un("ardoise"), 0.78)
    x0, x1, y0, y1, c = -0.95, 0.95, 0.92, 2.0, 0.07
    boite(s, x0, x1, y1 - c, y1, z0, z0 + 0.06, "bois", bois[1], tremble=0.0, dessus=ctx.un("bois_clair"))
    boite(s, x0, x1, y0, y0 + c, z0, z0 + 0.06, "bois", bois[1], tremble=0.0, sans="y-")
    for xa, xb in ((x0, x0 + c), (x1 - c, x1)):
        boite(s, xa, xb, y0 + c, y1 - c, z0, z0 + 0.06, "bois", bois[0], tremble=0.0, sans="y- y+")
    # Ardoise: une seule face, en retrait de 1,5 cm du cadre.
    boite(s, x0 + c, x1 - c, y0 + c, y1 - c, z0, z0 + 0.045, "pierre", ardoise, tremble=0.0, sans="x+ x- y+ y-")
    zc = z0 + 0.0458
    # Coin mal essuyé, en travers.
    s.morceau([(0.42, 1.04, zc), (0.8, 1.1, zc), (0.78, 1.36, zc), (0.46, 1.3, zc)], [(0, 1, 2, 3)], "pierre", ton(ardoise, 1.28), coeur=(0.6, 1.2, zc - 1.0))
    # Écriture: la date, deux lignes de leçon, l'addition du jour (2 + 3 = 5).
    zt = zc + 0.0006
    _craie_plaque(s, -0.78, -0.3, 1.8, 1.82, zt, craie)
    for y, xb in ((1.62, 0.52), (1.5, 0.28)):
        _craie_plaque(s, -0.78, xb, y, y + 0.014, zt, craie)
    ya = 1.2
    _craie_plaque(s, -0.78, -0.74, ya, ya + 0.07, zt, craie)
    _craie_plaque(s, -0.74, -0.68, ya, ya + 0.012, zt, craie)
    _craie_plaque(s, -0.74, -0.7, ya + 0.058, ya + 0.07, zt, craie)
    _craie_plaque(s, -0.6, -0.52, ya + 0.03, ya + 0.042, zt, craie)
    _craie_plaque(s, -0.567, -0.553, ya + 0.003, ya + 0.069, zt, craie)
    _craie_plaque(s, -0.42, -0.36, ya, ya + 0.07, zt, craie)
    # Rigole à craies: planche sous le cadre, rebord devant, trois craies, la brosse.
    boite(s, x0 + 0.02, x1 - 0.02, 0.88, y0, z0, z0 + 0.13, "bois", bois[2], tremble=0.0, sans="y-")
    boite(s, x0 + 0.02, x1 - 0.02, y0, y0 + 0.035, z0 + 0.1, z0 + 0.13, "bois", ctx.un("bois_sombre"), tremble=0.0, sans="")
    for xa, long_, dz in ((-0.55, 0.07, 0.0), (-0.44, 0.05, 0.012), (-0.35, 0.07, -0.005)):
        boite(s, xa, xa + long_, y0, y0 + 0.012, z0 + 0.07 + dz, z0 + 0.082 + dz, "etoffe", craie, tremble=0.0, sans="")
    boite(s, 0.4, 0.56, y0, y0 + 0.012, z0 + 0.065, z0 + 0.098, "etoffe", ctx.un("feutre"), tremble=0.0, sans="")
    boite(s, 0.4, 0.56, y0 + 0.012, y0 + 0.05, z0 + 0.065, z0 + 0.098, "bois", ctx.un("bois_clair", 1), tremble=0.0, sans="")


def _autel(s, ctx):
    """Autel de village (2 x 1 cases, 1 m): table de pierre claire (mensa) sur un massif plein et
    un degré, nappe blanche tombant devant et aux deux bouts, liseré bleu pâle au bas, une croix
    de bois au milieu du fond et deux chandeliers de laiton. Rien d'orné: une paroisse pauvre."""
    # Pierre un ton plus soutenu que la nappe: au rendu encré, une pierre claire et un linge blanc
    # se fondaient en une seule masse.
    pierre = [ton(c, 0.84) for c in ctx.tons("pierre")]
    haut = ton(ctx.un("pierre_dessus"), 0.84)
    boite(s, -0.98, 0.98, 0.0, 0.14, -0.48, 0.48, "pierre", pierre[1], dessus=haut)
    boite(s, -0.74, 0.74, 0.14, 0.86, -0.24, 0.24, "pierre", pierre[0], sans="y- y+")
    # Deux panneaux en creux sur le massif (face au peuple).
    for xa, xb in ((-0.64, -0.06), (0.06, 0.64)):
        boite(s, xa, xb, 0.28, 0.78, 0.24, 0.252, "pierre", ton(pierre[0], 0.9), tremble=0.0, sans="z-")
    boite(s, -0.9, 0.9, 0.86, 0.97, -0.32, 0.32, "pierre", pierre[2], dessus=haut)
    blanc = ton(ctx.un("creme"), 1.06)
    boite(s, -0.92, 0.92, 0.97, 0.985, -0.335, 0.335, "etoffe", blanc, tremble=0.0)
    boite(s, -0.92, 0.92, 0.52, 0.985, 0.32, 0.335, "etoffe", blanc, tremble=0.0, sans="y- y+")
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.9, sx * 0.92))
        boite(s, xa, xb, 0.52, 0.985, -0.32, 0.32, "etoffe", blanc, tremble=0.0, sans="y- y+")
    # Liseré bleu de nuit, large, au bas de la nappe: devant et aux deux bouts.
    lis = ctx.tons("reliure")[1]
    plaque(s, -0.9, 0.9, 0.545, 0.6, 0.3365, "etoffe", lis)
    for sx in (-1, 1):
        x = sx * 0.9205 + (0.0005 if sx > 0 else -0.0005)
        s.morceau([(x, 0.545, -0.3), (x, 0.545, 0.3), (x, 0.6, 0.3), (x, 0.6, -0.3)], [(0, 1, 2, 3)], "etoffe", lis, coeur=(0.0, 0.57, 0.0))
    # Croix de bois et chandeliers, sur la nappe.
    sombre = ctx.un("bois_sombre")
    boite(s, -0.07, 0.07, 0.985, 1.01, -0.2, -0.12, "bois", sombre, tremble=0.0, sans="y-")
    boite(s, -0.018, 0.018, 1.01, 1.18, -0.178, -0.142, "bois", sombre, tremble=0.0, sans="y- y+")
    boite(s, -0.1, 0.1, 1.18, 1.225, -0.178, -0.142, "bois", sombre, tremble=0.0, sans="y-")
    boite(s, -0.018, 0.018, 1.225, 1.31, -0.178, -0.142, "bois", sombre, tremble=0.0, sans="y-")
    laiton, cire = ctx.un("laiton"), ctx.un("cire")
    for x in (-0.55, 0.55):
        colonne(s, x, 0.0, 0.985, 0.995, 0.05, 6, "metal", laiton)
        colonne(s, x, 0.0, 0.995, 1.12, 0.014, 5, "metal", laiton)
        colonne(s, x, 0.0, 1.12, 1.27, 0.025, 6, "etoffe", cire)


def _cloche(s, ctx):
    """Cloche de la chambre des cloches (1 x 1 case): bronze à deux cordons, lèvre évasée, battant
    sous un fond sombre, suspendue à son joug de chêne (sangles de fer) entre deux montants du
    beffroi; un levier de bois sort du joug vers le sud et porte la corde du sonneur, qui descend
    à la base du clocher en traversant le plancher (à 0,42 m de la cloche, hors de son volume)."""
    # Bronze: plus rouge et plus clair que le chêne du joug, sinon la cloche se fond dans sa charpente.
    bronze = ton(ctx.un("cuivre"), 0.98, ctx.un("laiton"), 0.6)
    fer = ctx.tons("fer")
    chene = ctx.tons("bois_grise")
    sombre = ctx.un("bois_sombre")
    # Beffroi: deux semelles, deux montants, une entretoise au sommet.
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.43, sx * 0.5))
        boite(s, xa, xb, 0.0, 0.1, -0.5, 0.5, "bois", chene[1], tremble=0.0)
        boite(s, xa, xb, 0.1, 1.74, -0.06, 0.06, "bois", chene[0], tremble=0.0, sans="y-")
    boite(s, -0.43, 0.43, 1.6, 1.72, -0.05, 0.05, "bois", chene[2], tremble=0.0, sans="x+ x-")
    # Joug, ses sangles, le canon de fer qui tient la cloche.
    boite(s, -0.45, 0.45, 1.2, 1.36, -0.09, 0.09, "bois", sombre, tremble=0.0, sans="y-")
    for x in (-0.2, 0.2):
        boite(s, x - 0.015, x + 0.015, 1.36, 1.362, -0.09, 0.09, "metal", fer[0], tremble=0.0, sans="x+ x- y- z+ z-")
        boite(s, x - 0.015, x + 0.015, 1.2, 1.36, 0.09, 0.092, "metal", fer[0], tremble=0.0, sans="x+ x- y- y+ z-")
    colonne(s, 0.0, 0.0, 1.1, 1.2, 0.045, 6, "metal", fer[1], haut=False)
    # Bronze: couronne plate, épaule arrondie, panse qui s'amincit, pince évasée et épaissie; trois
    # cordons (épaule, panse, pince) et le fond sombre sous la lèvre (l'intérieur). Seize pans.
    profil = [(0.4, 0.37), (0.43, 0.372), (0.455, 0.35), (0.5, 0.31), (0.56, 0.27), (0.65, 0.235), (0.75, 0.215), (0.85, 0.2), (0.93, 0.18), (1.0, 0.145), (1.06, 0.1), (1.1, 0.06)]
    revolution(s, profil, 16, "metal", [bronze, ton(bronze, 0.93)], haut=ton(bronze, 1.15), bas=ctx.un("fond"), cercles=((0.56, 0.59), (0.9, 0.93)), cercle_couleur=ton(bronze, 0.72), phase=0.0)
    s.octa(0.04, 0.045, 0.04, at(0, 0.36, 0), "metal", fer[1])
    # Levier du sonneur, au sud.
    # (la corde du sonneur est un meuble à part, `bell-rope`, qui pend du plafond à 0,3 m du bâti)
    boite(s, 0.3, 0.36, 1.22, 1.28, 0.0, 0.5, "bois", sombre, tremble=0.0, sans="z-")


def _leviers(s, ctx):
    """Bâti de leviers d'aiguillage (2 x 1 cases, au mur): bâti de fonte à deux joues, cinq leviers
    qui sortent de leur fente (poignées d'un rouge, d'un noir et d'un bleu passés, hauteur de
    poitrine, 1,30 m), un tableau d'étiquettes derrière. Deux leviers sont tirés (penchés vers
    l'aiguilleur): le poste a servi."""
    fer = ctx.tons("fer")
    z0 = -0.49
    boite(s, -0.94, 0.94, 0.0, 0.34, z0, 0.14, "metal", ton(fer[0], 1.25), tremble=0.0, dessus=ctx.un("fer_clair"))
    boite(s, -0.85, 0.85, 0.06, 0.28, 0.14, 0.152, "metal", fer[1], tremble=0.0, sans="z-")
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.94, sx * 0.88))
        boite(s, xa, xb, 0.34, 0.66, z0, -0.08, "metal", fer[1], tremble=0.0, sans="y-")
    # Tableau du fond et ses cinq étiquettes (papier, un filet d'encre).
    boite(s, -0.88, 0.88, 0.34, 1.0, z0, z0 + 0.06, "metal", ctx.un("fer_clair"), tremble=0.0, sans="y-")
    zl = z0 + 0.0605
    xs = (-0.72, -0.36, 0.0, 0.36, 0.72)
    for x in xs:
        plaque(s, x - 0.13, x + 0.13, 0.8, 0.92, zl, "etoffe", ctx.un("papier"))
        plaque(s, x - 0.09, x + 0.09, 0.855, 0.866, zl + 0.0006, "etoffe", ctx.un("fond"))
    # Leviers: fente sombre, tige de fer, poignée peinte; (tiré ?, couleur).
    poignees = [ctx.un("peint_rouge"), ctx.un("noir"), ctx.un("peint_bleu"), ctx.un("noir"), ctx.un("peint_rouge")]
    poignees = [c if c != ctx.un("noir") else ton(ctx.un("fer"), 0.8) for c in poignees]
    tires = (False, True, False, False, True)
    zp = -0.2
    for x, col, tire in zip(xs, poignees, tires):
        s.morceau([(x - 0.03, 0.3405, -0.32), (x + 0.03, 0.3405, -0.32), (x + 0.03, 0.3405, 0.1), (x - 0.03, 0.3405, 0.1)], [(0, 1, 2, 3)], "metal", ctx.un("noir"), coeur=(x, 0.0, 0.0))
        haut = (x, 1.17, 0.28) if tire else (x, 1.3, -0.17)
        base = (x, 0.3, zp)
        t = 0.42
        milieu = tuple(base[i] + (haut[i] - base[i]) * t for i in range(3))
        s.tube([(*base, 0.014), (*milieu, 0.014)], 5, "metal", fer[1])
        s.tube([(*milieu, 0.036), (*haut, 0.036)], 5, "metal", col, bouts=(True, True))


def _meules(s, ctx):
    """Meules du moulin (2 x 2 cases, 1,88 m): socle de madriers, archure à dix pans cerclée de fer
    qui enferme la paire de meules (on voit le dessus de la courante, son oeillard, son anille de
    fer et ses rayons), bec de la farine devant avec un sac, et au-dessus la trémie de planches
    dont le fond verse dans l'auget; elle repose sur un cadre porté par quatre poteaux."""
    bois = ctx.tons("bois_meuble")
    grise = ctx.tons("bois_grise")
    fer = ctx.un("fer")
    gres = ctx.tons("gres_meule")
    boite(s, -0.96, 0.96, 0.0, 0.5, -0.96, 0.96, "bois", bois[1], tremble=0.0, dessus=grise[0])
    for x in (-0.3, 0.3):
        plaque(s, x, x + 0.012, 0.03, 0.47, 0.9605, "bois", bois[0])
    # Archure: douelles de deux tons, deux cerclages, lèvre, dedans, courante en nappe.
    revolution(s, [(0.5, 0.84), (1.0, 0.86)], 8, "bois", [bois[0], bois[2]], haut=None, bas=None, cercles=((0.56, 0.62), (0.92, 0.98)), cercle_couleur=fer)
    _cuve_ronde(s, 0.86, (0.8, 0.79), 1.0, 0.9, 8, ctx.un("bois_clair", 1), ton(bois[1], 0.8), gres[0])
    n = 8
    oeil = [(math.cos(k / n * math.tau) * 0.1, 0.9015, math.sin(k / n * math.tau) * 0.1) for k in range(n)]
    s.morceau(oeil, [tuple(range(n))], "pierre", ctx.un("fond"), coeur=(0, -1, 0))
    for k in range(6):
        a = (k + 0.5) / 6 * math.tau
        c, sn = math.cos(a), math.sin(a)
        p0, p1, w = 0.16, 0.74, 0.014
        s.morceau([(c * p0 - sn * w, 0.9012, sn * p0 + c * w), (c * p1 - sn * w, 0.9012, sn * p1 + c * w), (c * p1 + sn * w, 0.9012, sn * p1 - c * w), (c * p0 + sn * w, 0.9012, sn * p0 - c * w)],
                  [(0, 1, 2, 3)], "pierre", ton(gres[1], 0.78), coeur=(0, -1, 0))
    boite(s, -0.13, 0.13, 0.9015, 0.915, -0.024, 0.024, "metal", fer, tremble=0.0, sans="y-")
    # Bec de la farine, au sud, et un sac posé au pied de l'archure.
    prisme(s, "x", -0.09, 0.09, [(0.7, 0.66), (0.97, 0.6), (0.97, 0.66), (0.7, 0.72)], "bois", bois[2])
    # Sac de toile écrue: ventru, noué d'une ficelle sous deux oreilles (0,28 x 0,32 x 0,28 m, sur le socle).
    toile = ctx.tons("toile")
    cx, cz = -0.76, 0.76
    s.tube([(cx, 0.5, cz, 0.12), (cx, 0.56, cz, 0.14), (cx - 0.004, 0.64, cz, 0.146), (cx - 0.01, 0.71, cz, 0.12), (cx - 0.014, 0.752, cz, 0.075), (cx - 0.016, 0.775, cz, 0.048)], 8, "etoffe", toile[0], bouts=(True, False), coupe=toile[1])
    s.tube([(cx - 0.016, 0.768, cz, 0.054), (cx - 0.016, 0.784, cz, 0.054)], 8, "etoffe", ctx.un("cuir"), bouts=(True, True))
    # Gueule froncée au-dessus du noeud, terminée par deux oreilles de toile qui retombent.
    s.tube([(cx - 0.016, 0.784, cz, 0.046), (cx - 0.016, 0.8, cz, 0.036)], 8, "etoffe", toile[1], bouts=(False, True), coupe=toile[1])
    for sg in (-1, 1):
        s.octa(0.026, 0.05, 0.02, at(cx - 0.016 + sg * 0.036, 0.825, cz + sg * 0.006, 0.0, 0.0, -sg * 0.8), "etoffe", toile[1] if sg < 0 else toile[0])
    # Quatre poteaux, deux longerons, un cadre carré: la trémie y repose.
    for sx in (-1, 1):
        for sz in (-1, 1):
            xa, xb = sorted((sx * 0.85, sx * 0.95))
            za, zb = sorted((sz * 0.85, sz * 0.95))
            boite(s, xa, xb, 0.5, 1.6, za, zb, "bois", grise[1], tremble=0.0, sans="y-")
        xa, xb = sorted((sx * 0.86, sx * 0.94))
        boite(s, xa, xb, 1.4, 1.48, -0.9, 0.9, "bois", bois[0], tremble=0.0, sans="y- z+ z-")
        boite(s, min(sx * 0.387, sx * 0.86), max(sx * 0.387, sx * 0.86), 1.4, 1.48, -0.05, 0.05, "bois", bois[1], tremble=0.0, sans="x+ x- y-")
        xa, xb = sorted((sx * 0.287, sx * 0.387))
        boite(s, xa, xb, 1.42, 1.5, -0.387, 0.387, "bois", bois[2], tremble=0.0, sans="y-")
        za, zb = sorted((sx * 0.287, sx * 0.387))
        boite(s, -0.287, 0.287, 1.42, 1.5, za, zb, "bois", bois[2], tremble=0.0, sans="x+ x- y-")
    # Trémie: tronc de pyramide renversé, planches, fond fermé, blé au ras.
    yb, yt, hb, ht = 1.2, 1.88, 0.07, 0.557
    cl = ctx.tons("bois_clair")

    def demi(y):
        return hb + (ht - hb) * (y - yb) / (yt - yb)

    def bague(y, d):
        return [(-d, y, -d), (d, y, -d), (d, y, d), (-d, y, d)]

    v = bague(yb, hb) + bague(yt, ht) + bague(yb + 0.02, hb - 0.03) + bague(yt, ht - 0.03)
    faces, vers, teintes = [], [], []
    for i in range(4):
        j = (i + 1) % 4
        mid = np.array([(v[i][c] + v[j][c]) / 2 for c in range(3)])
        faces.append((i, j, 4 + j, 4 + i))
        vers.append(np.array((mid[0], 0.0, mid[2])))
        teintes.append(cl[i % len(cl)])
        faces.append((8 + i, 8 + j, 12 + j, 12 + i))
        vers.append(-np.array((mid[0], 0.0, mid[2])))
        teintes.append(ton(cl[0], 0.8))
        faces.append((4 + i, 4 + j, 12 + j, 12 + i))
        vers.append(np.array((0.0, 1.0, 0.0)))
        teintes.append(ctx.un("bois_clair", 2))
    faces.append((0, 1, 2, 3))
    vers.append(np.array((0.0, -1.0, 0.0)))
    teintes.append(cl[1])
    s.morceau(v, orientees(v, faces, vers), "bois", teintes, garde=True)
    s.morceau(bague(1.7, demi(1.7) - 0.03), [(0, 1, 2, 3)], "bois", ctx.un("paille"), coeur=(0, -1.0, 0))
    # Auget: du fond de la trémie vers l'oeillard.
    prisme(s, "x", -0.05, 0.05, [(-0.03, 1.2), (0.03, 1.2), (0.28, 1.04), (0.28, 1.0)], "bois", cl[2])


def _un_meuble(sorte: str, entree: dict, ctx, vide: bool):
    s = Atelier(entree["graine"])
    notice: dict = {}
    if sorte == "lit":
        _lit(s, ctx, entree["largeur"], entree["places"])
        notice["bed"] = {"height": 0.5, "places": entree["places"]}
    elif sorte == "chaise":
        _chaise(s, ctx)
        notice["seat"] = {"height": 0.45, "front": 0.21}
    elif sorte == "table":
        _table(s, ctx, 1.4, 0.8, 0.75, epaisseur=0.05, plateau="bois_clair")
        notice["top"] = 0.75
    elif sorte == "armoire":
        _armoire(s, ctx)
    elif sorte == "coffre":
        _coffre(s, ctx)
    elif sorte == "banc":
        _banc(s, ctx)
        notice["seat"] = {"height": 0.45, "front": 0.21}
    elif sorte == "baignoire":
        _baignoire(s, ctx)
    elif sorte == "barriere":
        _barriere(s, ctx)
    elif sorte == "poteau-quai":
        _poteau_quai(s, ctx, entree)
    elif sorte == "pompe":
        _pompe(s, ctx)
        notice["top"] = 0.34
    elif sorte in ("paroi", "paroi-fenetre", "paroi-plan"):
        _paroi_train(s, ctx, {"paroi": "", "paroi-fenetre": "fenetre", "paroi-plan": "plan"}[sorte])
    elif sorte == "angle-caisse":
        boite(s, 0.36, 0.5, 0, 2.15, 0.36, 0.5, "bois", ctx.un("bois_sombre"), tremble=0.0)
        boite(s, 0.355, 0.5, 2.0, 2.15, 0.355, 0.5, "bois", ctx.un("livree_teck", 1), tremble=0.0)
    elif sorte == "porte-train":
        _porte_train(s, ctx)
    elif sorte == "applique":
        _applique(s, ctx)
    elif sorte == "porte-bagages":
        _porte_bagages(s, ctx, entree.get("vide", False))
    elif sorte == "tablette":
        _tablette(s, ctx)
        notice["top"] = 0.75
    elif sorte == "banquette-train":
        _banquette_train(s, ctx)
        notice["seat"] = {"height": 0.45, "front": 0.325}
    elif sorte == "couchette":
        _couchette(s, ctx)
        notice["bed"] = {"height": 0.48, "places": 1}
    elif sorte == "abreuvoir":
        _abreuvoir(s, ctx)
        notice["top"] = 0.85
    elif sorte == "banc-ferme":
        _banc_ferme(s, ctx)
        notice["seat"] = {"height": 0.45, "front": 0.17}
    elif sorte == "caisse":
        _caisse(s, ctx)
        notice["top"] = 0.6
    elif sorte == "puits":
        _puits(s, ctx)
    elif sorte == "tas-de-buches":
        _tas_de_buches(s, ctx)
    elif sorte == "tonneau-d-eau":
        _tonneau(s, ctx, ouvert=True)
    elif sorte == "tonneau":
        _tonneau(s, ctx)
        notice["top"] = 0.85
    elif sorte == "table-de-chevet":
        _chevet(s, ctx)
        notice["top"] = 0.75
    elif sorte == "bibliotheque":
        _bibliotheque(s, ctx)
    elif sorte == "baquet-rond":
        _baquet_rond(s, ctx)
    elif sorte == "nichoir":
        _nichoir(s, ctx)
    elif sorte == "poteau-indicateur":
        _poteau_indicateur(s, ctx)
    elif sorte == "boite-aux-lettres":
        _boite_aux_lettres(s, ctx)
    elif sorte == "plumes-heron":
        with s.groupe(at(echelle=1.25)):
            _plumes_heron(s, ctx)
    elif sorte == "coquilles-greve":
        with s.groupe(at(echelle=1.4)):
            _coquilles_greve(s, ctx)
    elif sorte == "mulettes":
        with s.groupe(at(echelle=1.4)):
            _mulettes(s, ctx)
    elif sorte == "limnees":
        with s.groupe(at(echelle=1.4)):
            _limnees(s, ctx)
    elif sorte == "tessons":
        _tessons(s, ctx)
    elif sorte == "galets-veines":
        with s.groupe(at(echelle=1.4)):
            _galets_veines(s, ctx)
    elif sorte == "lisse":
        _lisse(s, ctx)
    elif sorte == "croix-saint-andre":
        _croix_saint_andre(s, ctx)
    elif sorte == "pupitre":
        _pupitre(s, ctx)
    elif sorte == "tableau-noir":
        _tableau_noir(s, ctx)
    elif sorte == "autel":
        _autel(s, ctx)
    elif sorte == "cloche":
        _cloche(s, ctx)
    elif sorte == "leviers":
        _leviers(s, ctx)
    elif sorte == "meules":
        _meules(s, ctx)
    elif sorte == "muret":
        muret(s, ctx, entree.get("longueur", 1.0))
    elif sorte in DECOR_BOURG:
        DECOR_BOURG[sorte](s, ctx)
    elif sorte in LIGNE_MORTE:
        LIGNE_MORTE[sorte](s, ctx)
    elif sorte in LIGNE_OUBLIEE:
        LIGNE_OUBLIEE[sorte](s, ctx)
    elif sorte in DECORS_REVUE2:
        notice.update(DECORS_REVUE2[sorte](s, ctx))
    elif sorte in DECORS_REVUE2B:
        notice.update(DECORS_REVUE2B[sorte](s, ctx))
    elif sorte in DECORS_REVUE3:
        notice.update(DECORS_REVUE3[sorte](s, ctx))
    elif sorte in DECORS_REVUE4:
        notice.update(DECORS_REVUE4[sorte](s, ctx))
    elif sorte in TROPHEES:
        TROPHEES[sorte](s, ctx)
    elif sorte in QUILLES:
        QUILLES[sorte](s, ctx)
    else:
        raise SystemExit(f"{entree['id']}: sorte de mobilier inconnue « {sorte} »")
    return s, notice


def mobilier(entree: dict, ctx) -> list[dict]:
    s, notice = _un_meuble(entree["sorte"], entree, ctx, False)
    return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"), **notice)]


FAMILLES_MOBILIER = {"mobilier": mobilier}
