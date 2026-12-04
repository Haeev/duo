"""Trophées de collection (2026-12-04): un meuble par catégorie du carnet, récompense d'une
collection complète (fiches `donnees/commun/meubles/trophee-*.json`).

Chaque trophée se lit d'un coup d'oeil à la caméra du jeu (35 à 50 degrés de plongée): une
silhouette nette, deux ou trois teintes franches, un détail qui dit la collection.

Muraux (`appui = "mur"`): dos contre le mur en z = -0,5, centre à 1,60 m comme les autres cadres.
Posés sur un plateau: origine au centre de l'emprise, base à y = 0. Au sol: même origine.

Raisons d'être:
- poissons: la truite est en relief sur sa planchette (dos vert, ventre crème, flanc rose, points
  rouges) et la plaque de laiton est au-dessous, là où un pêcheur grave le nom du bief;
- insectes: les spécimens sont piqués sur un fond de toile verte, sous une vitre dont on ne voit
  que deux reflets (une vitre pleine cacherait ce qu'elle montre); chaque étiquette est sous son
  spécimen;
- trésors: le feutre rouge est incliné vers le visiteur (on lit les pièces de haut), l'étiquette
  datée est devant, la planche du fond porte le cartel;
- fleurs: le ruban est noué autour du col, ses brins retombent sur la panse (ils la suivent);
- tenues: la veste est sur le buste, la mercière y a piqué son ruban; le mannequin est tourné de
  face (+z);
- recettes: le plan du pupitre est incliné de 35 degrés (on lit un cahier posé de haut), le
  rebord retient le cahier, deux taches (beurre, confiture) disent la cuisine;
- cartes postales: les six cartes sont celles d'Aubrune (clocher, moulin, quai de la halte,
  étang, château d'eau, tilleul), punaisées de travers comme on les accroche;
- boîte à musique: la manivelle sort du flanc droit (+x), le couvercle porte une étoile en
  marqueterie de crème, le fermoir est devant.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import barre, boite, colonne, prisme
from formes import Atelier, at, ton

MUR = -0.5
CENTRE = 1.6


# ---------------------------------------------------------------------- outils
def plaque(s: Atelier, x0, x1, y0, y1, z, mat, couleur):
    """Plaque plate tournée vers +z."""
    s.morceau([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat, couleur, coeur=((x0 + x1) / 2, (y0 + y1) / 2, z - 1.0))


def poly(s: Atelier, pts, z, mat, couleur):
    """Polygone convexe à plat, tourné vers +z."""
    n = len(pts)
    cx = sum(p[0] for p in pts) / n
    cy = sum(p[1] for p in pts) / n
    s.morceau([(x, y, z) for x, y in pts], [tuple(range(n))], mat, couleur, coeur=(cx, cy, z - 1.0))


def disque(cx, cy, rx, ry, n=8, phase=0.0):
    return [(cx + math.cos(phase + k / n * math.tau) * rx, cy + math.sin(phase + k / n * math.tau) * ry) for k in range(n)]


class Pente:
    """Plan incliné (plateau d'un pupitre, feutre d'un présentoir): `u` le long de x, `v` en
    montant la pente, `h` au-dessus du plan."""

    def __init__(self, origine, vers):
        self.o = np.array(origine, float)
        e = np.array(vers, float) - self.o
        self.long = float(np.linalg.norm(e))
        self.ey = e / self.long
        self.ex = np.array((1.0, 0.0, 0.0))
        self.n = np.cross(self.ex, self.ey)

    def decale(self, h):
        return Pente(self.o + self.n * h, self.o + self.n * h + self.ey * self.long)

    def pt(self, u, v, h=0.0):
        return tuple(float(c) for c in self.o + u * self.ex + v * self.ey + h * self.n)

    def bloc(self, s, u0, u1, v0, v1, h0, h1, mat, couleur, dessus=None):
        c = [self.pt(u, v, h) for h in (h0, h1) for v in (v0, v1) for u in (u0, u1)]
        faces = [(0, 1, 3, 2), (4, 5, 7, 6), (0, 1, 5, 4), (2, 3, 7, 6), (0, 2, 6, 4), (1, 3, 7, 5)]
        s.morceau(c, faces, mat, couleur, dessus=dessus)

    def plaque(self, s, u0, u1, v0, v1, h, mat, couleur):
        pts = [self.pt(u0, v0, h), self.pt(u1, v0, h), self.pt(u1, v1, h), self.pt(u0, v1, h)]
        s.morceau(pts, [(0, 1, 2, 3)], mat, couleur, coeur=self.pt((u0 + u1) / 2, (v0 + v1) / 2, h - 1.0))

    def poly(self, s, uv, h, mat, couleur):
        pts = [self.pt(u, v, h) for u, v in uv]
        cu = sum(p[0] for p in uv) / len(uv)
        cv = sum(p[1] for p in uv) / len(uv)
        s.morceau(pts, [tuple(range(len(pts)))], mat, couleur, coeur=self.pt(cu, cv, h - 1.0))

    def disque(self, s, u, v, r, h0, h1, pans, mat, couleur, dessus=None):
        s.tube([(*self.pt(u, v, h0), r), (*self.pt(u, v, h1), r)], pans, mat, couleur, bouts=(False, True), coupe=dessus)


def tete(s: Atelier, centre, normale, rayon, pointes, couleur, bombe=0.006, creux=0.5):
    """Corolle plate en étoile (pointes longues et creux), vue des deux côtés."""
    n = np.array(normale, float)
    n /= np.linalg.norm(n)
    ref = np.array((0.0, 0.0, 1.0)) if abs(n[2]) < 0.9 else np.array((1.0, 0.0, 0.0))
    a = np.cross(n, ref)
    a /= np.linalg.norm(a)
    b = np.cross(n, a)
    c = np.array(centre, float) + n * bombe
    pts = [c]
    for k in range(2 * pointes):
        t = k / (2 * pointes) * math.tau
        r = rayon if k % 2 == 0 else rayon * creux
        pts.append(np.array(centre, float) + (a * math.cos(t) + b * math.sin(t)) * r)
    faces = [(0, 1 + k, 1 + (k + 1) % (2 * pointes)) for k in range(2 * pointes)]
    s.morceau(pts, faces, "fleur", couleur, coeur=c - n, double=True, envers=ton(couleur, 0.8))


# ---------------------------------------------------------------------- muraux
def _poissons(s, ctx):
    """Truite sculptée en relief sur une planchette de chêne, plaque de laiton gravée dessous
    (0,5 x 0,05 x 0,25 m, centre à 1,60 m)."""
    chene = ctx.un("bois_clair", 1)
    laiton = ctx.un("laiton")
    vert = ctx.un("peint_vert")
    ventre = ctx.un("creme")
    rose = ctx.un("peint_rose")
    rouge = ctx.un("feu_rouge")
    nuit = ctx.un("noir")
    z0 = MUR
    boite(s, -0.25, 0.25, CENTRE - 0.125, CENTRE + 0.125, z0, z0 + 0.03, "bois", chene, tremble=0.0, dessus=ctx.un("bois_clair", 3))
    # Bande sombre le long du haut et du bas de la planche: elle donne le fil du chêne.
    for y0, y1 in ((CENTRE + 0.1, CENTRE + 0.112),):
        plaque(s, -0.238, 0.238, y0, y1, z0 + 0.0305, "bois", ctx.un("bois_meuble", 1))
    # La truite est dessinée autour de y = 0, puis posée un peu haut sur la planche (elle laisse sa place à la plaque).
    with s.groupe(at(0, CENTRE + 0.034, 0, echelle=(0.88, 0.88, 1.0))):
        yc = 0.0
        za, zb = z0 + 0.028, z0 + 0.046
        prisme(s, "z", za, zb, [(-0.215, yc - 0.012), (-0.18, yc + 0.04), (-0.08, yc + 0.066), (0.04, yc + 0.056), (0.125, yc + 0.014), (0.125, yc - 0.006), (-0.215, yc - 0.012)], "bois", vert)
        prisme(s, "z", za, zb, [(-0.215, yc - 0.012), (0.125, yc - 0.006), (0.125, yc - 0.016), (0.03, yc - 0.052), (-0.08, yc - 0.066), (-0.18, yc - 0.05)], "bois", ventre)
        # Queue fourchue, nageoires (dorsale, pectorale, anale).
        prisme(s, "z", za, zb - 0.004, [(0.12, yc + 0.014), (0.21, yc + 0.056), (0.185, yc)], "bois", vert)
        prisme(s, "z", za, zb - 0.004, [(0.12, yc - 0.016), (0.185, yc), (0.21, yc - 0.056)], "bois", rose)
        prisme(s, "z", za, zb - 0.006, [(-0.04, yc + 0.06), (0.04, yc + 0.054), (-0.005, yc + 0.095)], "bois", vert)
        prisme(s, "z", za, zb - 0.006, [(-0.09, yc - 0.062), (-0.02, yc - 0.056), (-0.075, yc - 0.1)], "bois", rose)
        prisme(s, "z", za, zb - 0.006, [(0.04, yc - 0.05), (0.095, yc - 0.03), (0.07, yc - 0.082)], "bois", rose)
        # Flanc rose, oeil, points rouges.
        zt = zb + 0.0005
        plaque(s, -0.12, 0.1, yc - 0.012, yc + 0.003, zt, "etoffe", rose)
        plaque(s, -0.178, -0.152, yc + 0.012, yc + 0.038, zt, "etoffe", ventre)
        plaque(s, -0.172, -0.158, yc + 0.018, yc + 0.032, zt + 0.0005, "etoffe", nuit)
        for x, dy in ((-0.1, 0.03), (-0.04, 0.04), (0.02, 0.034), (-0.07, 0.016), (0.07, 0.02)):
            plaque(s, x - 0.007, x + 0.007, yc + dy - 0.007, yc + dy + 0.007, zt, "etoffe", rouge)
    # Plaque de laiton au nom du bief, vissée.
    py = CENTRE - 0.088
    boite(s, -0.09, 0.09, py - 0.02, py + 0.02, z0 + 0.03, z0 + 0.038, "metal", laiton, tremble=0.0, sans="y- z-")
    for y, x1 in ((py + 0.007, 0.06), (py - 0.007, 0.035)):
        plaque(s, -0.06, x1, y - 0.0025, y + 0.0025, z0 + 0.0385, "etoffe", nuit)
    for x in (-0.077, 0.077):
        plaque(s, x - 0.003, x + 0.003, py - 0.003, py + 0.003, z0 + 0.0385, "etoffe", nuit)


def _papillon(s, cx, cy, e, aile, bord, tache, z, ctx):
    """Papillon épinglé, ailes ouvertes, vu de face."""
    nuit = ctx.un("fond")
    with s.groupe(at(cx, cy, z, echelle=e)):
        for sx in (-1, 1):
            haut = [(sx * 0.004, 0.0), (sx * 0.072, 0.012), (sx * 0.088, 0.062), (sx * 0.046, 0.084), (sx * 0.004, 0.046)]
            bas = [(sx * 0.004, -0.002), (sx * 0.07, 0.0), (sx * 0.074, -0.05), (sx * 0.032, -0.064), (sx * 0.004, -0.03)]
            poly(s, haut, 0.0, "etoffe", aile)
            poly(s, bas, 0.0, "etoffe", bord)
            poly(s, [(sx * 0.044, 0.038), (sx * 0.074, 0.038), (sx * 0.074, 0.068), (sx * 0.044, 0.068)], 0.001, "etoffe", nuit)
            poly(s, [(sx * 0.05, 0.044), (sx * 0.068, 0.044), (sx * 0.068, 0.062), (sx * 0.05, 0.062)], 0.002, "etoffe", tache)
            # Antenne.
            poly(s, [(sx * 0.003, 0.05), (sx * 0.005, 0.05), (sx * 0.036, 0.108)], 0.001, "etoffe", nuit)
        boite(s, -0.005, 0.005, -0.045, 0.062, -0.002, 0.006, "etoffe", nuit, tremble=0.0, sans="")
        s.octa(0.006, 0.006, 0.006, at(0, 0.024, 0.01), "metal", ctx.un("laiton"))


def _lucane(s, cx, cy, e, z, ctx):
    """Lucane cerf-volant: élytres brun marron, tête noire, mandibules en pinces."""
    brun = ctx.un("livree_teck")
    nuit = ctx.un("fond")
    with s.groupe(at(cx, cy, z, echelle=e)):
        for sx in (-1, 1):
            poly(s, [(sx * 0.052, -0.04), (sx * 0.034, -0.083), (sx * 0.004, -0.09), (sx * 0.004, 0.02), (sx * 0.035, 0.012)], 0.0, "etoffe", ctx.un("livree_teck", 1))
            # Pattes, deux brins par côté.
            for y in (-0.03, 0.0):
                poly(s, [(sx * 0.03, y), (sx * 0.034, y + 0.006), (sx * 0.09, y + 0.026)], 0.0, "etoffe", nuit)
            # Mandibule: une corne qui se recourbe vers le milieu.
            poly(s, [(sx * 0.012, 0.052), (sx * 0.02, 0.05), (sx * 0.056, 0.105), (sx * 0.046, 0.113), (sx * 0.026, 0.092)], 0.0, "etoffe", brun)
        poly(s, [(-0.034, 0.012), (0.034, 0.012), (0.03, 0.054), (-0.03, 0.054)], 0.001, "etoffe", nuit)
        poly(s, [(-0.03, 0.054), (0.03, 0.054), (0.02, 0.07), (-0.02, 0.07)], 0.001, "etoffe", nuit)
        s.octa(0.006, 0.006, 0.006, at(0, 0.03, 0.01), "metal", ctx.un("laiton"))


def _coccinelle(s, cx, cy, z, ctx):
    nuit = ctx.un("fond")
    with s.groupe(at(cx, cy, z)):
        poly(s, disque(0, 0, 0.022, 0.02, 8), 0.0, "etoffe", ctx.un("feu_rouge"))
        poly(s, [(-0.014, 0.0), (0.014, 0.0), (0.016, 0.0007), (-0.016, 0.0007)], 0.0, "etoffe", nuit)
        poly(s, [(-0.012, 0.019), (0.012, 0.019), (0.009, 0.03), (-0.009, 0.03)], 0.0, "etoffe", nuit)
        plaque(s, -0.0015, 0.0015, -0.02, 0.02, 0.001, "etoffe", nuit)
        for x, y in ((-0.011, 0.008), (0.011, 0.008), (-0.011, -0.01), (0.011, -0.01)):
            plaque(s, x - 0.003, x + 0.003, y - 0.003, y + 0.003, 0.001, "etoffe", nuit)


def _etiquette(s, x, y, long_, z, ctx):
    plaque(s, x - long_ / 2, x + long_ / 2, y - 0.008, y + 0.008, z, "etoffe", ctx.un("creme"))
    plaque(s, x - long_ / 2 + 0.006, x + long_ / 2 - 0.006, y - 0.0015, y + 0.003, z + 0.0005, "etoffe", ctx.un("fond"))


def _insectes(s, ctx):
    """Boîte vitrée d'insectes épinglés (0,4 x 0,06 x 0,3 m, centre à 1,60 m): cadre de noyer,
    fond de toile verte, paon-du-jour, citron, lucane, coccinelle, étiquettes."""
    cadre = ctx.un("noyer")
    z0 = MUR
    x, y0, y1, c = 0.2, CENTRE - 0.15, CENTRE + 0.15, 0.03
    boite(s, -x, x, y1 - c, y1, z0, z0 + 0.06, "bois", cadre, tremble=0.0, dessus=ctx.un("bois_meuble"))
    boite(s, -x, x, y0, y0 + c, z0, z0 + 0.06, "bois", cadre, tremble=0.0, sans="y-")
    for xa, xb in ((-x, -x + c), (x - c, x)):
        boite(s, xa, xb, y0 + c, y1 - c, z0, z0 + 0.06, "bois", cadre, tremble=0.0, sans="y- y+")
    # Fond de toile, enfoncé dans le cadre.
    boite(s, -x + c - 0.002, x - c + 0.002, y0 + c - 0.002, y1 - c + 0.002, z0, z0 + 0.014, "etoffe", ctx.un("peint_vert"), tremble=0.0, sans="x+ x- y+ y-")
    zs = z0 + 0.0155
    _papillon(s, -0.075, CENTRE + 0.025, 0.9, ctx.un("feu_rouge"), ctx.un("livree_teck", 1), ctx.un("peint_bleu"), zs, ctx)
    _papillon(s, 0.095, CENTRE + 0.072, 0.6, ctx.un("peint_jaune"), ctx.un("peint_jaune", 1), ctx.un("fond"), zs, ctx)
    _lucane(s, 0.105, CENTRE - 0.045, 0.8, zs, ctx)
    _coccinelle(s, -0.1, CENTRE - 0.07, zs, ctx)
    for ex, ey, el in ((-0.075, CENTRE - 0.105, 0.075), (0.105, CENTRE - 0.1, 0.06), (-0.1, CENTRE - 0.105, 0.0)):
        if el:
            _etiquette(s, ex, ey, el, zs, ctx)
    # Deux reflets de vitre dans les coins: le verre se dit par ce qu'il renvoie.
    zv = z0 + 0.0585
    glace = ctx.un("glace")
    poly(s, [(-x + c, y1 - c - 0.058), (-x + c + 0.058, y1 - c), (-x + c, y1 - c)], zv, "vitre", glace)
    poly(s, [(x - c - 0.05, y0 + c), (x - c, y0 + c), (x - c, y0 + c + 0.05)], zv, "vitre", glace)


def _cartes(s, ctx):
    """Cadre de bois et de liège, six cartes postales punaisées (0,7 x 0,04 x 0,5 m, centre à
    1,60 m): clocher, moulin, quai de la halte, étang, château d'eau, tilleul."""
    cadre = ctx.un("bois_sombre")
    z0 = MUR
    x, y0, y1, c = 0.35, CENTRE - 0.25, CENTRE + 0.25, 0.03
    boite(s, -x, x, y1 - c, y1, z0, z0 + 0.035, "bois", cadre, tremble=0.0, dessus=ctx.un("bois_clair"))
    boite(s, -x, x, y0, y0 + c, z0, z0 + 0.035, "bois", cadre, tremble=0.0, sans="y-")
    for xa, xb in ((-x, -x + c), (x - c, x)):
        boite(s, xa, xb, y0 + c, y1 - c, z0, z0 + 0.035, "bois", cadre, tremble=0.0, sans="y- y+")
    boite(s, -x + c - 0.002, x - c + 0.002, y0 + c - 0.002, y1 - c + 0.002, z0, z0 + 0.025, "bois", ctx.un("liege"), tremble=0.0, sans="x+ x- y+ y-")
    zc = z0 + 0.026
    ciel = [ctx.un("peint_bleu"), ctx.un("peint_bleu"), ctx.un("peint_rose"), ctx.un("peint_bleu"), ctx.un("peint_jaune"), ctx.un("peint_bleu")]
    sol = [ctx.un("haie"), ctx.un("haie", 1), ctx.un("gravier_berge"), ctx.un("eau_sombre"), ctx.un("gazon_berge"), ctx.un("gazon_berge", 1)]
    place = [(-0.2, CENTRE + 0.11, 0.05), (0.0, CENTRE + 0.115, -0.04), (0.2, CENTRE + 0.108, 0.035), (-0.2, CENTRE - 0.108, -0.04), (0.0, CENTRE - 0.113, 0.05), (0.2, CENTRE - 0.11, -0.03)]
    punaises = [ctx.un("feu_rouge"), ctx.un("peint_bleu"), ctx.un("peint_jaune")]
    for i, (cx, cy, ang) in enumerate(place):
        w, h = 0.18, 0.12
        with s.groupe(at(cx, cy, zc, rz=ang)):
            plaque(s, -w / 2, w / 2, -h / 2, h / 2, 0.0, "etoffe", ctx.un("creme"))
            a, b, p, q = -w / 2 + 0.008, w / 2 - 0.008, -h / 2 + 0.008, h / 2 - 0.008
            plaque(s, a, b, p, q, 0.001, "etoffe", ciel[i])
            plaque(s, a, b, p, p + 0.032, 0.002, "etoffe", sol[i])
            _motif(s, i, ctx, 0.003)
            s.octa(0.0075, 0.0075, 0.0075, at(0, h / 2 - 0.006, 0.0045), "metal", punaises[i % 3])


def _motif(s, i, ctx, z):
    """Ce que montre chaque carte, en plaques plates (repère local: centre de la carte, base de
    l'image à y = -0,052)."""
    toit = ctx.un("tuile")
    pierre = ctx.un("pierre_claire")
    nuit = ctx.un("fond")
    if i == 0:  # clocher
        plaque(s, -0.014, 0.014, -0.02, 0.026, z, "etoffe", pierre)
        poly(s, [(-0.02, 0.026), (0.02, 0.026), (0.0, 0.056)], z, "etoffe", toit)
        plaque(s, -0.005, 0.005, 0.0, 0.016, z + 0.001, "etoffe", nuit)
        plaque(s, -0.06, -0.025, -0.02, -0.002, z, "etoffe", ctx.un("crepi"))
    elif i == 1:  # moulin et sa roue
        plaque(s, -0.05, -0.006, -0.02, 0.016, z, "etoffe", ctx.un("crepi"))
        poly(s, [(-0.056, 0.016), (0.0, 0.016), (-0.028, 0.04)], z, "etoffe", toit)
        poly(s, disque(0.03, -0.004, 0.026, 0.026, 8), z, "etoffe", ctx.un("bois_sombre"))
        poly(s, disque(0.03, -0.004, 0.012, 0.012, 6), z + 0.001, "etoffe", ctx.un("creme"))
    elif i == 2:  # quai de la halte: rails, lampadaire
        plaque(s, -0.075, 0.075, -0.044, -0.034, z, "etoffe", ctx.un("fer"))
        plaque(s, -0.075, 0.075, -0.026, -0.02, z, "etoffe", ctx.un("fer"))
        plaque(s, 0.04, 0.046, -0.02, 0.034, z, "etoffe", nuit)
        poly(s, disque(0.043, 0.04, 0.012, 0.01, 6), z, "etoffe", ctx.un("peint_jaune"))
        plaque(s, -0.06, -0.01, -0.019, 0.0, z, "etoffe", ctx.un("peint_vert"))
    elif i == 3:  # étang: roseaux, canard
        for x in (-0.06, -0.048, -0.036):
            plaque(s, x - 0.0015, x + 0.0015, -0.02, 0.012 + (x + 0.06) * 0.6, z, "etoffe", ctx.un("tige"))
        poly(s, disque(0.02, -0.03, 0.022, 0.011, 8), z, "etoffe", ctx.un("creme"))
        poly(s, disque(0.04, -0.015, 0.009, 0.009, 6), z, "etoffe", ctx.un("creme"))
        poly(s, [(0.048, -0.016), (0.062, -0.014), (0.048, -0.012)], z, "etoffe", ctx.un("peint_jaune"))
    elif i == 4:  # château d'eau: cuve sur pieds
        poly(s, [(-0.026, 0.008), (0.026, 0.008), (0.03, 0.038), (-0.03, 0.038)], z, "etoffe", ctx.un("tole"))
        poly(s, [(-0.032, 0.038), (0.032, 0.038), (0.0, 0.058)], z, "etoffe", toit)
        for x in (-0.022, 0.022):
            plaque(s, x - 0.002, x + 0.002, -0.026, 0.008, z, "etoffe", nuit)
    else:  # tilleul de la place: houppier et tronc
        plaque(s, -0.005, 0.005, -0.03, 0.002, z, "etoffe", ctx.un("ecorce_chene"))
        poly(s, disque(0.0, 0.026, 0.04, 0.034, 8), z, "etoffe", ctx.un("feuille_chene"))
        poly(s, disque(0.012, 0.034, 0.02, 0.016, 6), z + 0.001, "etoffe", ctx.un("feuille_chene", 1))


# ---------------------------------------------------------------------- à poser
def _tresors(s, ctx):
    """Présentoir de bois à plan de feutre incliné (0,4 x 0,25 x 0,2 m): ammonite, dent de requin,
    clou de voie, étiquette datée devant, cartel sur la planche du fond."""
    bois = ctx.un("bois_meuble")
    clair = ctx.un("bois_clair")
    sombre = ctx.un("bois_sombre")
    feutre = ctx.un("velours")
    nuit = ctx.un("fond")
    boite(s, -0.2, 0.2, 0.0, 0.03, -0.125, 0.125, "bois", bois, tremble=0.0, dessus=clair)
    boite(s, -0.2, 0.2, 0.028, 0.2, -0.125, -0.1, "bois", sombre, tremble=0.0, dessus=clair)
    plaque(s, -0.07, 0.07, 0.135, 0.18, -0.0995, "etoffe", ctx.un("creme"))
    for y, x1 in ((0.162, 0.05), (0.15, 0.03)):
        plaque(s, -0.05, x1, y - 0.003, y + 0.003, -0.099, "etoffe", nuit)
    # Flancs en coin, feutre en pente entre eux, rebord devant.
    pente = [(0.125, 0.028), (-0.1, 0.028), (-0.1, 0.125), (0.125, 0.052)]
    for x0, x1 in ((-0.2, -0.183), (0.183, 0.2)):
        prisme(s, "x", x0, x1, pente, "bois", bois, dessus=clair)
    boite(s, -0.2, 0.2, 0.03, 0.062, 0.105, 0.125, "bois", bois, tremble=0.0, dessus=clair)
    P = Pente((0, 0.052, 0.125), (0, 0.125, -0.1))
    P.bloc(s, -0.186, 0.186, 0.023, P.long, -0.02, -0.008, "etoffe", feutre)
    F = P.decale(-0.008)
    # Ammonite: quatre disques décroissants, côtes radiales sur le dernier tour.
    ocre, clair_o = ctx.un("limnee", 1), ctx.un("limnee", 2)
    ua, va = -0.1, 0.125
    F.disque(s, ua, va, 0.075, 0.0, 0.012, 10, "bois", ocre, dessus=ocre)
    F.disque(s, ua, va, 0.056, 0.008, 0.021, 10, "bois", clair_o, dessus=clair_o)
    F.disque(s, ua, va, 0.037, 0.017, 0.028, 10, "bois", ocre, dessus=ocre)
    F.disque(s, ua, va, 0.018, 0.024, 0.033, 8, "bois", clair_o, dessus=clair_o)
    for k in range(10):
        a = k / 10 * math.tau + 0.2
        c, sn = math.cos(a), math.sin(a)
        d = a + 0.04
        F.poly(s, [(ua + c * 0.058, va + sn * 0.058), (ua + c * 0.074, va + sn * 0.074), (ua + math.cos(d) * 0.074, va + math.sin(d) * 0.074)], 0.0126, "bois", ton(ocre, 0.62))
    # Dent de requin: couronne claire, racine sombre.
    ut, vt = 0.085, 0.145
    couronne = [F.pt(ut - 0.019, vt, 0.0), F.pt(ut + 0.019, vt, 0.0), F.pt(ut, vt + 0.07, 0.0), F.pt(ut, vt + 0.008, 0.016)]
    s.morceau(couronne, [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)], "pierre", ctx.un("quartz"))
    F.bloc(s, ut - 0.026, ut + 0.026, vt - 0.026, vt, 0.0, 0.012, "pierre", ctx.un("coquille_greve", 2))
    # Clou de voie: tête plate, tige carrée qui s'affine en pointe, couché en biais.
    a0, a1 = (-0.012, 0.05), (0.14, 0.078)
    pas = (a1[0] - a0[0], a1[1] - a0[1])
    L = math.hypot(*pas)
    d = (pas[0] / L, pas[1] / L)
    p = lambda t: (a0[0] + d[0] * t, a0[1] + d[1] * t)
    pts = [(*F.pt(*p(0.0), 0.006), 0.017), (*F.pt(*p(0.008), 0.006), 0.017), (*F.pt(*p(0.012), 0.006), 0.0062), (*F.pt(*p(L * 0.8), 0.006), 0.0062), (*F.pt(*p(L), 0.0035), 0.0012)]
    s.tube(pts, 4, "metal", ctx.un("fer"), bouts=(True, True), coupe=ctx.un("fer_clair"))
    # Étiquette datée, devant.
    F.plaque(s, 0.0, 0.14, 0.008, 0.036, 0.0008, "etoffe", ctx.un("creme"))
    for v, u1 in ((0.026, 0.12), (0.016, 0.07)):
        F.plaque(s, 0.012, u1, v - 0.0022, v + 0.0022, 0.0016, "etoffe", nuit)


def _r_vase(y, profil):
    for (y0, r0), (y1, r1) in zip(profil, profil[1:]):
        if y0 <= y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return profil[-1][1]


def _fleurs(s, ctx):
    """Vase de grès garni de fleurs séchées (0,25 x 0,25 x 0,45 m): rose au milieu, deux soucis, trois
    bleuets, un brin de muguet qui retombe, deux feuilles; ruban crème noué au col."""
    gres = ctx.tons("gres")
    profil = [(0.0, 0.05), (0.012, 0.066), (0.07, 0.093), (0.13, 0.082), (0.18, 0.042), (0.2, 0.046)]
    s.tube([(0, y, 0, r) for y, r in profil], 8, "bois", gres[0], bouts=(True, True), coupe=ctx.un("fond"), dessus=gres[2])
    tige = ton(ctx.un("tige"), 1.12)
    # Les têtes sont grosses et franches (la caméra du jeu est à 35 degrés, un bouquet de petites
    # fleurs y devient une masse): une tête par couleur, étagées en dôme, chacune penchée vers
    # l'extérieur et vers le joueur; les tiges, courtes, se perdent derrière les têtes.
    fleurs = [
        ("rose", 0.0, 0.4, -0.02),
        ("souci", -0.066, 0.355, 0.03),
        ("souci", 0.072, 0.35, 0.03),
        ("bleuet", -0.07, 0.305, -0.055),
        ("bleuet", 0.085, 0.29, -0.03),
        ("bleuet", 0.005, 0.315, 0.076),
    ]
    for kind, x, y, z in fleurs:
        s.tube([(x * 0.15, 0.19, z * 0.15, 0.0045), (x, y, z, 0.0038)], 3, "tige", tige, rond=True)
        nm = (x * 4.0, 1.0, 0.55 + z * 3.0)
        if kind == "rose":
            rose = ctx.un("peint_rose")
            s.tube([(x, y - 0.012, z, 0.046), (x, y + 0.02, z, 0.04)], 6, "fleur", rose, bouts=(False, True), coupe=ton(rose, 1.12))
            s.tube([(x, y + 0.014, z, 0.026), (x, y + 0.032, z, 0.018)], 5, "fleur", ton(rose, 0.82), bouts=(False, True), coupe=ton(rose, 0.66))
        elif kind == "souci":
            tete(s, (x, y, z), nm, 0.052, 7, ctx.un("souci"), creux=0.62)
            tete(s, (x, y, z), nm, 0.022, 4, ton(ctx.un("souci", 1), 0.78), bombe=0.012, creux=0.8)
        else:
            tete(s, (x, y, z), nm, 0.046, 5, ctx.un("bleuet"), creux=0.62)
    # Muguet: une hampe blanche qui monte puis retombe sur l'épaule gauche, trois clochettes.
    blanc = ctx.un("marguerite")
    s.tube([(-0.03, 0.19, 0.03, 0.0045), (-0.075, 0.27, 0.05, 0.004), (-0.1, 0.325, 0.05, 0.0035), (-0.108, 0.31, 0.05, 0.003)], 3, "tige", tige, rond=True)
    for y in (0.305, 0.275, 0.245):
        s.octa(0.017, 0.02, 0.017, at(-0.106 + (0.305 - y) * 0.1, y, 0.05), "fleur", blanc)
    # Deux feuilles courtes et claires, nées du col.
    feuille = ton(ctx.un("feuille_potager"), 1.1)
    s.feuille((0.01, 0.19, 0.0), (0.8, 0.8, 0.5), 0.1, 0.035, "tige", feuille, cambre=0.3)
    s.feuille((-0.01, 0.19, 0.0), (-0.3, 0.9, 0.9), 0.09, 0.035, "tige", feuille, cambre=0.3)
    # Ruban crème noué au col, brins qui suivent la panse.
    ruban = ctx.un("creme")
    s.tube([(0, 0.168, 0, _r_vase(0.168, profil) + 0.004), (0, 0.19, 0, _r_vase(0.19, profil) + 0.004)], 6, "etoffe", ruban, bouts=(True, True))
    rc = _r_vase(0.18, profil) + 0.005
    for sx in (-1, 1):
        s.morceau([(0, 0.18, rc), (sx * 0.034, 0.196, rc), (sx * 0.05, 0.18, rc), (sx * 0.034, 0.164, rc)], [(0, 1, 2, 3)], "etoffe", ruban, coeur=(0, 0.18, rc - 1.0), double=True, envers=ton(ruban, 0.85))
    for x0, x1, y1 in ((-0.012, -0.03, 0.12), (0.004, 0.026, 0.125)):
        pts = [(x0 - 0.007, 0.176, rc), (x0 + 0.007, 0.176, rc), (x1 + 0.007, y1, _r_vase(y1, profil) + 0.005), (x1 - 0.007, y1, _r_vase(y1, profil) + 0.005)]
        s.morceau(pts, [(0, 1, 2, 3)], "etoffe", ruban, coeur=(x0, 0.15, 0.0), double=True, envers=ton(ruban, 0.85))


def _musiques(s, ctx):
    """Boîte à musique de noyer ouverte (0,26 x 0,2 x 0,15 m): le mécanisme se voit d'en haut
    (cylindre de laiton à picots, peigne d'acier à dents), le couvercle relevé au fond porte
    l'étoile de marqueterie, la manivelle de laiton sort du flanc gauche (-x), celui qu'on voit
    de trois quarts avec la caméra du jeu."""
    noyer = ton(ctx.un("noyer"), 1.3)
    noyer2 = ton(ctx.un("noyer", 1), 1.3)
    laiton = ctx.un("laiton")
    clair = ctx.un("bois_clair", 1)
    for x in (-0.09, 0.09):
        for z in (-0.075, 0.075):
            s.octa(0.013, 0.012, 0.013, at(x, 0.008, z), "metal", laiton)
    # Caisse: fond plein, quatre parois, dessus ouvert; filet de laiton au ras des parois.
    boite(s, -0.11, 0.11, 0.012, 0.05, -0.1, 0.1, "bois", noyer, tremble=0.0, dessus=clair)
    boite(s, -0.11, 0.11, 0.05, 0.085, 0.088, 0.1, "bois", noyer, tremble=0.0, sans="y-", dessus=noyer2)
    boite(s, -0.11, 0.11, 0.05, 0.085, -0.1, -0.088, "bois", noyer, tremble=0.0, sans="y-", dessus=noyer2)
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.11, sx * 0.098))
        boite(s, xa, xb, 0.05, 0.085, -0.088, 0.088, "bois", noyer, tremble=0.0, sans="y-", dessus=noyer2)
    boite(s, -0.113, 0.113, 0.062, 0.07, 0.1, 0.103, "metal", laiton, tremble=0.0, sans="y-")
    # Cylindre de laiton couché sur la longueur, ses tourillons dans les parois, des picots dessus.
    barre(s, (-0.098, 0.07, -0.02), (0.098, 0.07, -0.02), 0.02, 8, "metal", laiton)
    pic = ton(ctx.un("fer"), 0.9)
    for k, (x, a) in enumerate(((-0.075, -0.5), (-0.06, 0.2), (-0.042, -0.1), (-0.025, 0.55), (-0.008, -0.35), (0.01, 0.3), (0.028, -0.55), (0.045, 0.05), (0.062, 0.45), (0.078, -0.2))):
        s.octa(0.0042, 0.0058, 0.0042, at(x, 0.07 + 0.021 * math.cos(a), -0.02 + 0.021 * math.sin(a)), "metal", pic)
    # Peigne d'acier devant le cylindre: une lame, neuf fentes sombres entre les dents.
    boite(s, -0.088, 0.088, 0.05, 0.058, 0.026, 0.078, "metal", ctx.un("zinc", 1), tremble=0.0, sans="y-")
    for k in range(9):
        x = -0.07 + k * 0.0175
        plaque_haut(s, x - 0.0014, x + 0.0014, 0.034, 0.078, 0.0583, ctx.un("fond"))
    # Couvercle relevé au fond (charnières de laiton), étoile de marqueterie sur sa face intérieure.
    zl = -0.1 + 0.007
    boite(s, -0.11, 0.11, 0.085, 0.15, -0.1, zl, "bois", noyer2, tremble=0.0, sans="y-")
    for x in (-0.07, 0.07):
        boite(s, x - 0.014, x + 0.014, 0.08, 0.094, -0.1, zl + 0.004, "metal", laiton, tremble=0.0, sans="y-")
    yc = 0.119
    pts = [(0.0, yc, zl)]
    for k in range(16):
        t_ = k / 16 * math.tau
        r = 0.03 if k % 2 == 0 else 0.0125
        pts.append((math.cos(t_) * r * 1.5, yc + math.sin(t_) * r, zl))
    s.morceau(pts, [(0, 1 + k, 1 + (k + 1) % 16) for k in range(16)], "bois", ctx.un("creme"), coeur=(0.0, yc, zl - 1.0))
    for sg in (-1, 1):
        s.morceau([(sg * 0.095 - 0.003, 0.09, zl), (sg * 0.095 + 0.003, 0.09, zl), (sg * 0.095 + 0.003, 0.145, zl), (sg * 0.095 - 0.003, 0.145, zl)], [(0, 1, 2, 3)], "metal", laiton, coeur=(sg * 0.095, 0.1, zl - 1.0))
    # Manivelle sur le flanc gauche: plaque d'axe, axe, bras, poignée (x >= -0.148).
    barre(s, (-0.108, 0.043, 0.0), (-0.116, 0.043, 0.0), 0.02, 8, "metal", laiton)
    barre(s, (-0.116, 0.043, 0.0), (-0.128, 0.043, 0.0), 0.005, 5, "metal", laiton)
    barre(s, (-0.126, 0.043, 0.0), (-0.126, 0.074, 0.03), 0.0055, 5, "metal", laiton)
    barre(s, (-0.124, 0.074, 0.03), (-0.148, 0.074, 0.03), 0.011, 6, "metal", ton(laiton, 1.12))


def plaque_haut(s, x0, x1, z0, z1, y, couleur):
    """Plaque plate tournée vers le haut (fente du peigne)."""
    s.morceau([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(0, 3, 2, 1)], "metal", couleur, coeur=((x0 + x1) / 2, y - 1.0, (z0 + z1) / 2))


# ---------------------------------------------------------------------- au sol
def _tenues(s, ctx):
    """Buste de couturière sur pied de bois (0,5 x 0,5 x 1,6 m): veste verte épinglée, ruban rose
    pendu à l'épaule, col crème, pommeau de bois au sommet."""
    bois = ctx.un("bois_meuble")
    clair = ctx.un("bois_clair")
    toile = ctx.un("creme")
    veste = ctx.un("peint_vert")
    laiton = ctx.un("laiton")
    # Pied en croix, fût, collier.
    boite(s, -0.25, 0.25, 0.0, 0.04, -0.035, 0.035, "bois", bois, tremble=0.0, dessus=clair)
    boite(s, -0.035, 0.035, 0.0, 0.04, -0.25, -0.0345, "bois", bois, tremble=0.0, dessus=clair)
    boite(s, -0.035, 0.035, 0.0, 0.04, 0.0345, 0.25, "bois", bois, tremble=0.0, dessus=clair)
    colonne(s, 0, 0, 0.036, 0.97, 0.024, 6, "bois", bois, dessus=clair)
    colonne(s, 0, 0, 0.5, 0.54, 0.036, 6, "bois", ctx.un("bois_sombre"), dessus=clair)
    s.octa(0.02, 0.02, 0.02, at(0.05, 0.52, 0.0), "bois", clair)
    # Hanches de toile, puis la veste (même ellipse, un peu plus large), manches qui pendent.
    ell = at(0, 0, 0)
    ell[:3, 0] *= 1.3
    s.tube([(0, 0.95, 0, 0.16), (0, 1.1, 0, 0.125)], 12, "etoffe", toile, matrice=ell, bouts=(True, True), coupe=toile)
    corps = [(0, 1.07, 0, 0.138), (0, 1.22, 0, 0.168), (0, 1.35, 0, 0.15), (0, 1.41, 0, 0.1)]
    s.tube(corps, 12, "etoffe", veste, matrice=ell, bouts=(True, True), coupe=ton(veste, 0.9))
    for sx in (-1, 1):
        s.tube([(sx * 0.195, 1.37, 0.0, 0.046), (sx * 0.208, 1.17, 0.012, 0.042)], 6, "etoffe", ton(veste, 0.92), bouts=(True, True), coupe=ton(veste, 0.8))
    # Col et pommeau.
    s.tube([(0, 1.395, 0, 0.056), (0, 1.43, 0, 0.056), (0, 1.5, 0, 0.044)], 8, "etoffe", toile, bouts=(False, True), coupe=toile)
    s.octa(0.04, 0.05, 0.04, at(0, 1.55, 0), "bois", clair)

    def z_corps(x, y):
        """z de la veste en (x, y): ellipse de demi-largeur 1,3 r."""
        pas = corps
        r = pas[-1][3]
        for a, b in zip(pas, pas[1:]):
            if a[1] <= y <= b[1]:
                r = a[3] + (b[3] - a[3]) * (y - a[1]) / (b[1] - a[1])
        return r * math.sqrt(max(1 - (x / (1.3 * r)) ** 2, 0.0))

    # Boutons de laiton et revers crème.
    for y in (1.12, 1.2, 1.28):
        s.octa(0.012, 0.012, 0.007, at(0.0, y, z_corps(0, y) + 0.005), "metal", laiton)
    for sx in (-1, 1):
        pts = [(sx * 0.01, 1.37), (sx * 0.075, 1.35), (sx * 0.03, 1.24)]
        s.morceau([(x, y, z_corps(x, y) + 0.007) for x, y in pts], [(0, 1, 2)], "etoffe", toile, coeur=(sx * 0.04, 1.3, 0.0), double=True, envers=toile)
    # Ruban rose pendu à l'épaule droite, deux épingles à tête rouge.
    rose = ctx.un("peint_rose")
    rangs = [(1.38, 0.1, 0.13), (1.3, 0.103, 0.133), (1.22, 0.106, 0.136), (1.16, 0.108, 0.14)]
    pts = [(x, y, z_corps(x, y) + 0.008) for y, xa, xb in rangs for x in (xa, xb)]
    s.morceau(pts, [(2 * k, 2 * k + 1, 2 * k + 3, 2 * k + 2) for k in range(3)], "etoffe", rose, coeur=(0.12, 1.27, 0.0), double=True, envers=ton(rose, 0.8))
    for x, y in ((0.115, 1.36), (0.124, 1.18), (-0.08, 1.17)):
        s.octa(0.008, 0.008, 0.008, at(x, y, z_corps(x, y) + 0.012), "metal", ctx.un("feu_rouge"))


def _recettes(s, ctx):
    """Pupitre de bois, cahier de recettes ouvert (0,5 x 0,4 x 1,2 m): pied en croix, fût, plan
    incliné de 33 degrés avec son rebord, cahier relié de rouge, lignes d'encre, taches de beurre
    et de confiture, signet."""
    bois = ctx.un("bois_meuble")
    clair = ctx.un("bois_clair")
    sombre = ctx.un("bois_sombre")
    nuit = ctx.un("fond")
    boite(s, -0.25, 0.25, 0.0, 0.04, -0.035, 0.035, "bois", bois, tremble=0.0, dessus=clair)
    boite(s, -0.035, 0.035, 0.0, 0.04, -0.2, -0.0345, "bois", bois, tremble=0.0, dessus=clair)
    boite(s, -0.035, 0.035, 0.0, 0.04, 0.0345, 0.2, "bois", bois, tremble=0.0, dessus=clair)
    colonne(s, 0, 0, 0.036, 0.97, 0.032, 8, "bois", bois, dessus=clair)
    colonne(s, 0, 0, 0.3, 0.34, 0.05, 8, "bois", sombre, dessus=clair)
    # Plan: dalle de 3 cm, du rebord (z = 0,15) vers le haut du dos (z = -0,15).
    yf, yb = 0.975, 1.165
    prisme(s, "x", -0.05, 0.05, [(0.05, 0.95), (-0.05, 0.95), (-0.05, 1.085), (0.05, 1.02)], "bois", sombre, dessus=clair)
    prisme(s, "x", -0.25, 0.25, [(0.15, yf), (-0.15, yb), (-0.15, yb - 0.03), (0.15, yf - 0.03)], "bois", bois, dessus=clair)
    P = Pente((0.0, yf, 0.15), (0.0, yb, -0.15))
    P.bloc(s, -0.25, 0.25, 0.0, 0.03, -0.003, 0.03, "bois", sombre, dessus=clair)
    # Cahier: couverture rouge, deux piles de pages, reliure au milieu.
    rouge = ctx.un("velours")
    papier = ctx.un("papier")
    P.bloc(s, -0.235, 0.235, 0.04, 0.3, -0.003, 0.012, "etoffe", rouge, dessus=ton(rouge, 1.1))
    for u0, u1 in ((-0.22, -0.012), (0.012, 0.22)):
        P.bloc(s, u0, u1, 0.055, 0.285, 0.012, 0.03, "etoffe", papier, dessus=ton(papier, 1.05))
    h = 0.0306
    # Page de gauche: titre, ingrédients, lignes de recette; page de droite: étapes.
    P.plaque(s, -0.18, -0.07, 0.262, 0.273, h, "etoffe", nuit)
    for k, u1 in enumerate((-0.04, -0.06, -0.035, -0.05, -0.04)):
        P.plaque(s, -0.19, u1 - 0.0, 0.232 - k * 0.026, 0.236 - k * 0.026, h, "etoffe", nuit)
    for k in range(7):
        P.plaque(s, 0.03, 0.2 - (k % 3) * 0.02, 0.262 - k * 0.026, 0.266 - k * 0.026, h, "etoffe", nuit)
    # Taches: beurre sur la page de gauche, confiture sur celle de droite.
    P.poly(s, [(-0.15 + x, 0.1 + y) for x, y in disque(0, 0, 0.034, 0.024, 8, 0.3)], h + 0.0004, "etoffe", ctx.un("peint_jaune", 1))
    P.poly(s, [(0.12 + x, 0.09 + y) for x, y in disque(0, 0, 0.026, 0.022, 7, 0.1)], h + 0.0004, "etoffe", ctx.un("feu_rouge"))
    # Signet rouge qui sort du cahier par le bas.
    P.plaque(s, 0.05, 0.062, 0.02, 0.2, h + 0.0004, "etoffe", ctx.un("peint_rouge"))
    P.plaque(s, 0.05, 0.062, 0.02, 0.055, 0.0, "etoffe", ctx.un("peint_rouge"))


TROPHEES = {
    "trophee-poissons": _poissons,
    "trophee-insectes": _insectes,
    "trophee-tresors": _tresors,
    "trophee-fleurs": _fleurs,
    "trophee-tenues": _tenues,
    "trophee-recettes": _recettes,
    "trophee-cartes-postales": _cartes,
    "trophee-musiques": _musiques,
}
