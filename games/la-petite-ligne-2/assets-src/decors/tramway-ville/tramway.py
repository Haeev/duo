"""Formes du tramway d'Hautefonte (numpy seul; Blender ne fait que l'écrire).

Même langage que le mobilier de ville et les trains d'Aubrune, dont on reprend l'atelier et les
outils: un ton en aplat par morceau, un trait fin entre deux morceaux. Repère d'une caisse, celui
de `draisine` et de `railcar`: origine au sol, au centre; +z vers l'avant, +x à gauche en regardant
l'avant. Les rails sont noyés: les roues se posent à y = 0.

Une caisse se dessine pan par pan (`pan`): un repère local (u le long du pan, y vers le haut, n vers
le dehors), le même code pour les flancs, les bouts et leurs biais.

Ce qui coulisse a son couloir: les vantaux passent DEVANT la caisse, de 1,4 à 5,6 cm du flanc;
rien d'autre n'y dépasse de plus de 1,2 cm entre le seuil et le linteau (sauf les mains courantes,
hors du trajet). Les marches glissent entre deux joues, sous le bas de caisse, devant les roues.
"""

from __future__ import annotations

import math
import os
import sys
from contextlib import contextmanager

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
for voisin in ("mobilier-ville", "recoltables-aubrune"):
    sys.path.insert(0, os.path.join(ICI, "..", voisin))

from amenagements import boite  # noqa: E402
from formes import Atelier  # noqa: E402

# ---------------------------------------------------------------------- mesures d'une caisse (m)
DEMI = 1.15  # demi-largeur de la caisse
BOUT = 3.30  # du centre au plat du tampon
PLANCHER = 0.55
BAS = 0.52  # bas de caisse
CEINTURE = (1.36, 1.44)  # filet moutarde
VITRES = (1.44, 2.32)
HAUT = 2.68  # haut des parois, sous le toit
TOIT = 3.05
PORTES = (1.9, -1.9)  # centres des portières
BAIE = 0.475  # demi-largeur de l'ouverture (0,95 m)
LINTEAU = 2.60  # ouverture de 2,05 m
VANTAIL = 0.485  # demi-largeur du vantail
COURSE = 0.80
MARCHE = 0.30
SORTIE = 0.70
AVANT = ((DEMI, 2.62), (0.62, 3.12), (-0.62, 3.12), (-DEMI, 2.62))
ARRIERE = ((-DEMI, -3.19), (-0.62, -3.22), (0.62, -3.22), (DEMI, -3.19))
ESSIEU = 0.95
RAYON = 0.32


# ---------------------------------------------------------------------- outils
@contextmanager
def pan(s: Atelier, a, b):
    """Repère d'une paroi verticale de `a` à `b` (x, z), le dehors loin de l'axe du véhicule.
    Rend la longueur du pan."""
    a, b = np.array(a, float), np.array(b, float)
    longueur = float(np.linalg.norm(b - a))
    u = (b - a) / longueur
    n = np.array((u[1], -u[0]))
    if np.dot(n, (a + b) / 2) < 0:
        n = -n
    m = np.eye(4)
    m[:3, 0] = (u[0], 0, u[1])
    m[:3, 2] = (n[0], 0, n[1])
    m[:3, 3] = (a[0], 0, a[1])
    with s.groupe(m):
        yield longueur


def tube(s: Atelier, points, pans, mat, couleur, bouts=(False, False), coupe=None):
    """Tube de l'atelier, dans le repère courant. Le repère d'un pan peut être un miroir, qui
    retournerait ses faces: les points passent d'abord dans celui du modèle."""
    m = s.base
    s.base = np.eye(4)
    try:
        s.tube([(*(m[:3, :3] @ np.array(p[:3], float) + m[:3, 3]), p[3]) for p in points], pans, mat, couleur, bouts=bouts, coupe=coupe)
    finally:
        s.base = m


def barre(s: Atelier, a, b, r, pans, mat, couleur, bouts=(True, True)):
    tube(s, [(*a, r), (*b, r)], pans, mat, couleur, bouts=bouts)


def plaque(s: Atelier, u0, u1, y0, y1, n, mat, couleur):
    """Rectangle plat tourné vers le dehors, à `n` m du nu du pan."""
    s.morceau([(u0, y0, n), (u1, y0, n), (u1, y1, n), (u0, y1, n)], [(0, 1, 2, 3)], mat, couleur, coeur=((u0 + u1) / 2, (y0 + y1) / 2, n - 1))


def relief(s: Atelier, u0, u1, y0, y1, n0, n1, mat, couleur, sans="z- y-"):
    """Pièce en saillie de `n0` à `n1` (sans son dos ni son dessous)."""
    boite(s, u0, u1, y0, y1, n0, n1, mat, couleur, tremble=0.0, sans=sans)


def cadre(s: Atelier, u0, u1, y0, y1, e, n, mat, couleur):
    """Filet peint en rectangle, d'un seul tenant."""
    dehors = [(u0, y0, n), (u1, y0, n), (u1, y1, n), (u0, y1, n)]
    dedans = [(u0 + e, y0 + e, n), (u1 - e, y0 + e, n), (u1 - e, y1 - e, n), (u0 + e, y1 - e, n)]
    s.morceau(dehors + dedans, [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)], mat, couleur, coeur=((u0 + u1) / 2, (y0 + y1) / 2, n - 1))


def disque(s: Atelier, u, y, r, n, pans, mat, couleur):
    """Polygone régulier, un côté plat en haut: un verre `flamme` fini en pointe passerait pour une
    langue de feu (`conversion.ts`, `fireTongues`)."""
    phase = 0.0 if pans % 4 == 2 else 0.5
    pts = [(u + r * math.cos((k + phase) * math.tau / pans), y + r * math.sin((k + phase) * math.tau / pans), n) for k in range(pans)]
    s.morceau(pts, [tuple(range(pans))], mat, couleur, coeur=(u, y, n - 1))


def glyphe(s: Atelier, traits, u, y, largeur, haut, n, mat, couleur):
    """Signe d'un seul tenant: `traits` en quadrilatères dans un carré de 0 à 1."""
    sommets, faces = [], []
    for trait in traits:
        k = len(sommets)
        sommets += [(u + (a - 0.5) * largeur, y + (b - 0.5) * haut, n) for a, b in trait]
        faces.append(tuple(range(k, k + len(trait))))
    s.morceau(sommets, faces, mat, couleur, coeur=(u, y, n - 1))


SEPT = [((0, 0.8), (1, 0.8), (1, 1), (0, 1)), ((0.2, 0), (0.48, 0), (1, 0.8), (0.72, 0.8))]
# Lettres de girouette: larges et maigres, le trait d'encre du moteur les engraisse de chaque côté.
LETTRE_A = [((0, 0), (0.13, 0), (0.56, 1), (0.44, 1)), ((0.87, 0), (1, 0), (0.56, 1), (0.44, 1)), ((0.13, 0.2), (0.87, 0.2), (0.82, 0.32), (0.18, 0.32))]
LETTRE_B = [
    ((0, 0), (0.15, 0), (0.15, 1), (0, 1)),
    ((0.15, 0.88), (0.85, 0.88), (0.95, 1), (0.15, 1)),
    ((0.15, 0.45), (0.85, 0.45), (0.85, 0.57), (0.15, 0.57)),
    ((0.15, 0), (1, 0), (0.86, 0.12), (0.15, 0.12)),
    ((0.8, 0.57), (0.95, 0.57), (0.95, 1), (0.8, 0.88)),
    ((0.85, 0.12), (1, 0), (1, 0.57), (0.85, 0.45)),
]


def decale(points, d: float):
    """Contour convexe (sens direct ou non) écarté de `d` vers le dehors, angles en onglet."""
    p = np.array(points, float)
    centre = p.mean(0)
    droites = []
    for k in range(len(p)):
        a, b = p[k], p[(k + 1) % len(p)]
        u = (b - a) / np.linalg.norm(b - a)
        n = np.array((u[1], -u[0]))
        if np.dot(n, (a + b) / 2 - centre) < 0:
            n = -n
        droites.append((n, float(np.dot(n, a)) + d))
    out = []
    for k in range(len(p)):
        (n0, c0), (n1, c1) = droites[k - 1], droites[k]
        out.append(tuple(np.linalg.solve(np.array((n0, n1)), np.array((c0, c1)))))
    return out


# ---------------------------------------------------------------------- caisse
def _flanc(s: Atelier, t, c: int):
    """Un flanc (c = +1: gauche): panneaux verts à filets, vitres en retrait entre montants crème,
    deux baies ouvertes sur leur plate-forme sombre, glissières des portes, mains courantes."""
    vert, bas, creme, moutarde = t.tons("compagnie"), t.un("compagnie_bas"), t.un("creme"), t.un("moutarde")
    laiton, fer = t.un("laiton"), t.tons("fer")
    with pan(s, (c * DEMI, -3.19), (c * DEMI, 2.62)):

        def u(z):
            return z + 3.19

        baies = [(z - BAIE, z + BAIE) for z in sorted(PORTES)]
        pleins = [(-3.19, baies[0][0]), (baies[0][1], baies[1][0]), (baies[1][1], 2.62)]
        for z0, z1 in pleins:
            plaque(s, u(z0), u(z1), BAS, CEINTURE[0], 0.0, "metal", vert[0])
            plaque(s, u(z0), u(z1), *CEINTURE, 0.0, "metal", moutarde)
            plaque(s, u(z0), u(z1), VITRES[1], HAUT, 0.0, "metal", creme)
            plaque(s, u(z0), u(z1), BAS, BAS + 0.1, 0.006, "metal", bas)
        # Pilier d'angle avant: plein, sans vitre.
        plaque(s, u(pleins[2][0]), u(pleins[2][1]), *VITRES, 0.0, "metal", creme)
        for (z0, z1), n in ((pleins[0], 1), (pleins[1], 3)):
            plaque(s, u(z0), u(z1), *VITRES, -0.045, "vitrage", t.un("glace"))
            # Appui: le dessus du panneau bas, entre le nu de la caisse et la vitre.
            s.morceau([(u(z0), VITRES[0], -0.045), (u(z1), VITRES[0], -0.045), (u(z1), VITRES[0], 0), (u(z0), VITRES[0], 0)], [(0, 1, 2, 3)], "metal", moutarde, coeur=(u(z0), 0, 0))
            pas = (z1 - z0) / n
            for k in range(n + 1):
                m0 = max(z0, z0 + k * pas - 0.045) if k else z0
                m1 = min(z1, z0 + k * pas + 0.045) if k < n else z1
                if k in (0, n):
                    m0, m1 = (z0, z0 + 0.08) if k == 0 else (z1 - 0.08, z1)
                relief(s, u(m0), u(m1), *VITRES, -0.045, 0.0, "metal", creme, sans="z- y- y+")
            # Imposte: la traverse qui coupe les vitres aux trois quarts.
            plaque(s, u(z0), u(z1), 2.06, 2.1, -0.03, "metal", creme)
            for k in range(n):
                a, b = z0 + k * pas + 0.09, z0 + (k + 1) * pas - 0.09
                plaque(s, u(a), u(b), 0.7, 1.28, 0.006, "metal", vert[1])
                cadre(s, u(a), u(b), 0.7, 1.28, 0.022, 0.011, "metal", moutarde)
        for z0, z1 in baies:
            plaque(s, u(z0), u(z1), LINTEAU, HAUT, 0.0, "metal", creme)
            plaque(s, u(z0), u(z1), BAS, PLANCHER, 0.0, "metal", bas)
            _plate_forme(s, t, u(z0), u(z1))
        for z in PORTES:
            # Glissières: la portière y est tenue fermée et ouverte (elle recule de 0,80 m).
            a, b = z - VANTAIL - COURSE, z + VANTAIL
            relief(s, u(a), u(b), 2.612, 2.66, 0.0, 0.056, "metal", fer[1])
            relief(s, u(a), u(b), 0.495, 0.532, 0.0, 0.056, "metal", fer[1])
            # Main courante du côté qui reste libre.
            p = u(z + BAIE + 0.055)
            barre(s, (p, 0.95, 0.03), (p, 1.75, 0.03), 0.016, 3, "metal", laiton, bouts=(False, False))


def _plate_forme(s: Atelier, t, u0, u1):
    """Ce qu'on voit par une portière ouverte: plancher de bois, cloison sombre et sa banquette,
    lucarne éclairée la nuit, barre de laiton."""
    fond = t.tons("fond_baie")
    p = -0.62
    coeur = ((u0 + u1) / 2, 1.5, 0.3)
    m = (u0 + u1) / 2

    def face(pts, mat, couleur):
        # Dedans d'une niche: les faces regardent vers son milieu.
        q = np.array(pts, float)
        n = np.cross(q[1] - q[0], q[2] - q[0])
        s.morceau(pts, [(0, 1, 2, 3)], mat, couleur, coeur=tuple(q.mean(0) - (n if np.dot(n, np.array(coeur) - q.mean(0)) > 0 else -n)))

    face([(u0, PLANCHER, 0), (u1, PLANCHER, 0), (u1, PLANCHER, p), (u0, PLANCHER, p)], "bois", t.un("plancher_tram"))
    face([(u0, PLANCHER, p), (u1, PLANCHER, p), (u1, HAUT, p), (u0, HAUT, p)], "metal", fond[1])
    for u in (u0, u1):
        face([(u, PLANCHER, 0), (u, PLANCHER, p), (u, HAUT, p), (u, HAUT, 0)], "metal", fond[0])
    plaque(s, m - 0.3, m + 0.3, 1.5, 2.2, p + 0.008, "vitrage", t.un("glace"))
    boite(s, u0 + 0.06, u1 - 0.06, 0.93, 0.99, p + 0.002, p + 0.3, "bois", t.un("bois_lattes"), tremble=0.0, sans="z-")
    boite(s, u0 + 0.1, u1 - 0.1, PLANCHER, 0.93, p + 0.002, p + 0.24, "metal", fond[0], tremble=0.0, sans="z- y- y+")
    barre(s, (m, PLANCHER, -0.2), (m, HAUT, -0.2), 0.018, 3, "metal", t.un("laiton"), bouts=(False, False))


def _portes(s: Atelier, t, c: int):
    """Les deux vantaux d'un flanc, fermés (un seul nœud): ils reculent ensemble, devant la caisse."""
    vert, laiton = t.tons("compagnie"), t.un("laiton")
    nom = "portes-gauche" if c > 0 else "portes-droite"
    with s.noeud(nom, (0.0, 0.0, 0.0), axe="z", course=-COURSE):
        for z in PORTES:
            with pan(s, (c * DEMI, z - VANTAIL), (c * DEMI, z + VANTAIL)) as l:
                relief(s, 0, l, 0.535, 2.609, 0.014, 0.044, "metal", vert[1], sans="z- y-")
                plaque(s, 0.13, l - 0.13, 1.5, 2.44, 0.05, "vitrage", t.un("glace"))
                plaque(s, 0.13, l - 0.13, 2.06, 2.1, 0.056, "metal", vert[1])
                plaque(s, 0, l, *CEINTURE, 0.05, "metal", t.un("moutarde"))
                cadre(s, 0.13, l - 0.13, 0.7, 1.28, 0.022, 0.05, "metal", t.un("moutarde"))
                relief(s, l - 0.095, l - 0.06, 1.0, 1.3, 0.044, 0.056, "metal", laiton, sans="z- y- x- x+")


def _marches(s: Atelier, t, c: int):
    """Marchepied rentré sous la caisse, une marche par portière (un seul nœud par flanc). 0,78 m de
    profondeur: sortie de 0,70 m, elle s'arrête à 13 cm du bord d'un quai à 2 m de l'axe et son
    dedans reste sous la caisse."""
    nom = "marchepied-gauche" if c > 0 else "marchepied-droite"
    with s.noeud(nom, (0.0, 0.0, 0.0), axe="x", course=c * SORTIE):
        for z in PORTES:
            boite(s, *sorted((c * 0.39, c * 1.17)), MARCHE - 0.055, MARCHE, z - 0.44, z + 0.44, "bois", t.un("bois_lattes"), tremble=0.0, sans="y-")
            # Nez de laiton: on voit où poser le pied.
            boite(s, *sorted((c * 1.11, c * 1.174)), MARCHE - 0.03, MARCHE + 0.006, z - 0.44, z + 0.44, "metal", t.un("laiton"), tremble=0.0, sans="y- z+ z- " + ("x-" if c > 0 else "x+"))


def _dessous(s: Atelier, t):
    """Truck à deux essieux entre les portières: roues sur le rail, longeron et boîtes d'essieu;
    joues des marchepieds; jupes aux bouts."""
    fer, bas = t.tons("fer"), t.un("compagnie_bas")
    boite(s, -0.64, 0.64, 0.16, BAS, -1.4, 1.4, "metal", t.un("ardoise"), tremble=0.0)
    for c in (-1, 1):
        for z in (-ESSIEU, ESSIEU):
            bouts = [(c * 0.66, RAYON, z, RAYON), (c * 0.79, RAYON, z, RAYON)]
            s.tube(bouts, 10, "metal", fer[0], bouts=(False, True), coupe=t.un("toit_tram"))
            boite(s, *sorted((c * 0.88, c * 0.96)), 0.22, 0.44, z - 0.1, z + 0.1, "metal", fer[1], tremble=0.0, sans="y- " + ("x-" if c > 0 else "x+"))
        boite(s, *sorted((c * 0.80, c * 0.88)), 0.3, 0.42, -1.36, 1.36, "metal", fer[0], tremble=0.0, sans="y- " + ("x-" if c > 0 else "x+"))
        for z in PORTES:
            for d in (-0.465, 0.465):
                boite(s, *sorted((c * 0.86, c * 1.12)), 0.2, BAS, z + d - 0.012, z + d + 0.012, "metal", fer[1], tremble=0.0, sans="y- y+ " + ("x-" if c > 0 else "x+"))
        with pan(s, (c * DEMI, -3.19), (c * DEMI, 2.62)):
            for z0, z1 in ((-3.19, -2.4), (2.4, 2.62)):
                plaque(s, z0 + 3.19, z1 + 3.19, 0.3, BAS, 0.0, "metal", bas)


def _bout(s: Atelier, t, plan, verre: str, cabine: bool):
    """Paroi d'un bout en trois pans: panneau bas, ceinture, vitres en retrait entre montants."""
    vert, bas, creme, moutarde = t.tons("compagnie"), t.un("compagnie_bas"), t.un("creme"), t.un("moutarde")
    for k in range(3):
        with pan(s, plan[k], plan[k + 1]) as l:
            plaque(s, 0, l, 0.3, BAS, 0.0, "metal", bas)
            plaque(s, 0, l, BAS, CEINTURE[0], 0.0, "metal", vert[0])
            plaque(s, 0, l, *CEINTURE, 0.0, "metal", moutarde)
            plaque(s, 0, l, VITRES[1], HAUT, 0.0, "metal", creme)
            plaque(s, 0, l, *VITRES, -0.035, verre, t.un("vitre_sombre" if cabine else "glace"))
            s.morceau([(0, VITRES[0], -0.035), (l, VITRES[0], -0.035), (l, VITRES[0], 0), (0, VITRES[0], 0)], [(0, 1, 2, 3)], "metal", moutarde, coeur=(l / 2, 0, 0))
            for a, b in ((0, 0.06), (l - 0.06, l)):
                relief(s, a, b, *VITRES, -0.035, 0.0, "metal", creme, sans="z- y- y+")
            if k != 1:
                a, b = 0.08, l - 0.08
                plaque(s, a, b, 0.7, 1.28, 0.006, "metal", vert[1])
                cadre(s, a, b, 0.7, 1.28, 0.022, 0.011, "metal", moutarde)


def _tampon(s: Atelier, t, e: int):
    """Tampon central et attelage: le plat est à 3,30 m, il touche celui de la caisse voisine."""
    fer = t.tons("fer")
    nu = 3.12 if e > 0 else 3.22
    s.tube([(0, 0.43, e * nu, 0.055), (0, 0.43, e * 3.255, 0.055)], 6, "metal", fer[1], bouts=(False, False))
    boite(s, -0.2, 0.2, 0.34, 0.52, *sorted((e * 3.25, e * BOUT)), "metal", fer[0], tremble=0.0)


def _phare(s: Atelier, t, u, y, r, couleur, cercle, pans=8):
    """Feu rond en saillie de 5 cm: cuvelage et verre `flamme`, repère d'un pan."""
    tube(s, [(u, y, 0.0, r), (u, y, 0.05, r)], pans, "metal", cercle, bouts=(False, True))
    disque(s, u, y, r * 0.76, 0.055, pans, "flamme", couleur)


def _chasse_corps(s: Atelier, t, e: int, lames: int):
    """Claie inclinée au ras du pavé, pendue sous la jupe du bout."""
    fer = t.tons("fer")
    z0, z1 = (3.1, 3.27) if e > 0 else (3.2, 3.27)
    barre(s, (-0.72, 0.3, e * z0), (0.72, 0.3, e * z0), 0.022, 3, "metal", fer[1], bouts=(True, True))
    barre(s, (-0.8, 0.07, e * z1), (0.8, 0.07, e * z1), 0.024, 4, "metal", fer[1], bouts=(True, True))
    for k in range(lames):
        x = -0.72 + 1.44 * k / (lames - 1)
        barre(s, (x, 0.31, e * z0), (x, 0.07, e * z1), 0.02, 3, "metal", fer[1], bouts=(False, False))


def _toit(s: Atelier, t):
    """Toit bombé au contour de la caisse (débord de 7 cm), lanterneau vitré, faîte à 3,05 m."""
    clair = t.un("toit_tram")
    plan = [AVANT[0], AVANT[1], AVANT[2], AVANT[3], (-DEMI, -3.22), (DEMI, -3.22)]
    n = len(plan)
    anneaux = [(0.07, HAUT - 0.02), (0.07, HAUT + 0.035), (-0.32, 2.775), (-0.66, 2.8)]
    v = [(x, y, z) for d, y in anneaux for x, z in decale(plan, d)]
    faces, teintes = [], []
    for r in range(len(anneaux) - 1):
        for k in range(n):
            j = (k + 1) % n
            faces.append((r * n + k, r * n + j, (r + 1) * n + j, (r + 1) * n + k))
            teintes.append(t.un("compagnie_bas") if r == 0 else clair)
    faces.append(tuple(range((len(anneaux) - 1) * n, len(anneaux) * n)))
    teintes.append(clair)
    s.morceau(v, faces, "metal", teintes, coeur=(0, 2.4, 0))
    creme = t.un("creme")
    boite(s, -0.46, 0.46, 2.76, 3.01, -2.35, 1.95, "metal", creme, tremble=0.0, sans="y- y+")
    for c in (-1, 1):
        with pan(s, (c * 0.46, -2.35), (c * 0.46, 1.95)) as l:
            for k in range(4):
                a = 0.12 + k * (l - 0.12) / 4
                plaque(s, a, a + (l - 0.12) / 4 - 0.12, 2.825, 2.965, 0.006, "vitrage", t.un("glace"))
    boite(s, -0.5, 0.5, 3.01, TOIT, -2.39, 1.99, "metal", clair, tremble=0.0, sans="")


def _caisse(s: Atelier, t):
    for c in (-1, 1):
        _flanc(s, t, c)
        _portes(s, t, c)
        _marches(s, t, c)
    _dessous(s, t)
    _toit(s, t)
    for e in (-1, 1):
        _tampon(s, t, e)


def _pantographe(s: Atelier, t):
    """Losange articulé et archet large en travers. Dessiné déployé: son dessus est à 1,00 m
    exactement de l'origine du nœud, posée sur le toit; le jeu l'étire ou le tasse en y."""
    fer, laiton = t.tons("fer"), t.un("laiton")
    with s.noeud("pantographe", (0.0, TOIT, 0.0), axe="y", hauteur=1.0):
        o = TOIT
        for z in (-0.3, 0.3):
            barre(s, (-0.4, o + 0.05, z), (0.4, o + 0.05, z), 0.035, 4, "metal", fer[1])
        for c in (-1, 1):
            boite(s, c * 0.36 - 0.05, c * 0.36 + 0.05, o, o + 0.05, -0.36, 0.36, "metal", t.un("creme"), tremble=0.0)
            for e in (-1, 1):
                barre(s, (c * 0.34, o + 0.05, e * 0.3), (c * 0.38, o + 0.5, e * 0.72), 0.022, 3, "metal", fer[0], bouts=(False, False))
                barre(s, (c * 0.38, o + 0.5, e * 0.72), (c * 0.3, o + 0.92, e * 0.1), 0.018, 3, "metal", fer[0], bouts=(False, False))
        for e in (-1, 1):
            barre(s, (-0.4, o + 0.5, e * 0.72), (0.4, o + 0.5, e * 0.72), 0.022, 4, "metal", fer[1])
            # Archet: palette droite au milieu, cornes retombantes aux bouts.
            profil = [(-0.86, 0.8), (-0.7, 0.93), (-0.56, 0.97), (0.56, 0.97), (0.7, 0.93), (0.86, 0.8)]
            v = [(x, o + y + dy, e * 0.1 + dz) for x, y in profil for dy, dz in ((0.0, -0.03), (0.03, -0.03), (0.03, 0.03), (0.0, 0.03))]
            faces = [(k * 4 + a, k * 4 + (a + 1) % 4, k * 4 + 4 + (a + 1) % 4, k * 4 + 4 + a) for k in range(5) for a in range(3)]
            faces += [(0, 1, 2, 3), (20, 21, 22, 23)]
            _bande(s, v, faces, [(x, o + y + 0.015, e * 0.1) for x, y in profil], "metal", laiton)


def _bande(s: Atelier, v, faces, axe, mat, couleur):
    """Barre plate coudée: chaque face regarde loin de l'axe de son tronçon (la barre n'est pas
    convexe, un seul coeur en retournerait)."""
    v, axe = np.array(v, float), np.array(axe, float)
    tournees = []
    for f in faces:
        q = v[list(f)]
        rangs = sorted({k // 4 for k in f})
        dedans = axe[rangs].mean(0)
        if len(rangs) == 1:
            voisin = 1 if rangs[0] == 0 else rangs[0] - 1
            dedans = (axe[rangs[0]] + axe[voisin]) / 2
        n = np.cross(q[1] - q[0], q[2] - q[0])
        tournees.append(f if np.dot(n, q.mean(0) - dedans) >= 0 else tuple(reversed(f)))
    s.morceau(v, tournees, mat, couleur, garde=True)


def _lampe(e):
    l = e["lumiere"]
    return {"light": {"at": [float(c) for c in l["en"]], "radius": float(l["rayon"]), "gain": float(l["force"])}}


def motrice(e, t):
    s = Atelier(0)
    _caisse(s, t)
    _bout(s, t, AVANT, "vitre", True)
    _bout(s, t, ARRIERE, "vitrage", False)
    laiton, bas = t.un("laiton"), t.un("compagnie_bas")
    with pan(s, AVANT[1], AVANT[2]) as l:
        # Phares bas, disque de la voiture 7. `pan` va de gauche à droite de la motrice, donc de
        # droite à gauche pour qui la regarde: les signes se posent dans un repère retourné.
        for u in (0.2, l - 0.2):
            _phare(s, t, u, 0.82, 0.13, t.un("verre_lampe"), laiton)
        disque(s, l / 2, 1.04, 0.2, 0.006, 10, "metal", t.un("creme"))
        # Les autres voitures le cachent: le médaillon dessous est entier.
        with s.noeud("numero-7", (0.0, 0.0, 0.0)):
            _face(s, SEPT, l / 2, 1.04, 0.17, 0.26, 0.012, bas)
        # Visière au-dessus du pare-brise.
        relief(s, 0.0, l, 2.36, 2.4, 0.0, 0.09, "metal", bas)
    # Girouette de ligne au bord du toit: caisson, fond clair allumé la nuit, la lettre de la ligne.
    with pan(s, (0.4, 3.0), (-0.4, 3.0)) as l:
        relief(s, 0.0, l, 2.7, 3.04, -0.2, 0.0, "metal", bas, sans="y-")
        plaque(s, 0.05, l - 0.05, 2.74, 3.0, 0.006, "vitrage", t.un("creme"))
        # Une lettre par ligne, à la même place: le jeu n'en montre qu'une. Origine au pied de
        # la caisse, comme elle: ailleurs, le moteur en ferait un autre objet et le cernerait d'un trait
        # épais qui bouche la lettre.
        for nom, lettre in (("girouette-a", LETTRE_A), ("girouette-b", LETTRE_B)):
            with s.noeud(nom, (0.0, 0.0, 0.0)):
                _face(s, lettre, l / 2, 2.87, 0.34 if lettre is LETTRE_A else 0.26, 0.235, 0.012, t.un("laque"))
    # Coffre des résistances, entre la girouette et le lanterneau.
    boite(s, -0.3, 0.3, 2.77, 2.89, 2.2, 2.6, "metal", t.un("ardoise"), tremble=0.0, sans="y- z-")
    _chasse_corps(s, t, 1, 5)
    _pantographe(s, t)
    return s, _lampe(e)


def _face(s: Atelier, traits, u, y, largeur, haut, n, couleur):
    """Signe lu du dehors: `u` croît vers la gauche de qui regarde un bout de caisse."""
    glyphe(s, [[(1 - a, b) for a, b in trait] for trait in traits], u, y, largeur, haut, n, "metal", couleur)


def remorque(e, t):
    s = Atelier(0)
    _caisse(s, t)
    _bout(s, t, AVANT, "vitrage", False)
    _bout(s, t, ARRIERE, "vitre", True)
    with pan(s, ARRIERE[1], ARRIERE[2]) as l:
        for u in (0.24, l - 0.24):
            _phare(s, t, u, 0.82, 0.11, t.un("verre_lampe"), t.un("laiton"))
        relief(s, 0.0, l, 2.36, 2.4, 0.0, 0.065, "metal", t.un("compagnie_bas"))
    # Feux rouges de queue, aux deux pans de côté: hauts, on les voit au-dessus d'une charrette.
    for k in (0, 2):
        with pan(s, ARRIERE[k], ARRIERE[k + 1]) as l:
            _phare(s, t, l / 2, 1.0, 0.1, t.un("feu_rouge"), t.tons("fer")[0], pans=6)
    _chasse_corps(s, t, -1, 4)
    return s, _lampe(e)


# ---------------------------------------------------------------------- ouvrages
def tete_de_rampe(e, t):
    """Module de 4 m de la tête de rampe: piédroits en assises, arc de neuf claveaux, frise à la
    plaque de la Compagnie, couronnement. Les bords (x = 2 et -2) n'ont ni joint ni changement de
    ton: deux modules côte à côte se lisent comme un seul mur."""
    s = Atelier(0)
    pierre, joint = t.tons("pierre_rampe"), t.un("joint_rampe")
    r0, r1, naissance = 1.55, 1.88, 2.30
    mur, nu = 0.33, 0.38
    # Fond de tunnel, au ras du mur existant.
    n = 8
    arc = [(r0 * 1.02 * math.cos(math.pi * k / n), naissance + r0 * 1.02 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    fond = [(1.62, 0.0), (1.62, naissance)] + arc[1:-1] + [(-1.62, naissance), (-1.62, 0.0)]
    s.morceau([(x, y, 0.02) for x, y in fond], [tuple(range(len(fond)))], "metal", t.un("tunnel"), coeur=(0, 2, -1))
    # Mur en retrait derrière les pierres: il se voit dans les joints et aux écoinçons.
    haut = 4.24
    arc = [(1.7 * math.cos(math.pi * k / n), naissance + 1.7 * math.sin(math.pi * k / n)) for k in range(n + 1)]
    bord = [(2.0, naissance), (2.0, 3.2), (2.0, haut), (0.9, haut), (0.0, haut), (-0.9, haut), (-2.0, haut), (-2.0, 3.2), (-2.0, naissance)]
    v = [(x, y, mur) for x, y in arc + bord]
    m = n + 1
    s.morceau(v, [(k, k + 1, m + k + 1, m + k) for k in range(n)], "pierre", pierre[1], coeur=(0, 3, -1))
    for c in (-1, 1):
        boite(s, *sorted((c * 1.565, c * 2.0)), 0.0, naissance, 0.0, mur, "pierre", joint, tremble=0.0, sans="y- y+ z-")
        s.morceau([(c * 2, naissance, 0), (c * 2, naissance, mur), (c * 2, haut, mur), (c * 2, haut, 0)], [(0, 1, 2, 3)], "pierre", pierre[1], coeur=(0, 3, 0.1))
        assises = [(0.0, 0.46), (0.475, 0.92), (0.935, 1.38), (1.395, 1.84), (1.855, 2.29)]
        for k, (y0, y1) in enumerate(assises):
            z = 0.43 if k == 0 else nu
            x0 = 1.53 if k == 0 else 1.55
            # Devant, tableau de l'arche, chant du dehors.
            pts = [(c * x0, y0, 0.021), (c * x0, y0, z), (c * 2, y0, z), (c * 2, y0, 0.021)]
            pts += [(x, y1, zz) for x, _, zz in pts]
            faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)] + ([(4, 5, 6, 7)] if k == 0 else [])
            s.morceau(pts, faces, "pierre", pierre[(k * 2) % 3], coeur=(c * 1.8, (y0 + y1) / 2, 0.1))
    # Claveaux: devant et intrados; la clef est plus haute et plus saillante.
    nb = 9
    for k in range(nb):
        jeu = 0.006
        a0, a1 = math.pi * k / nb + jeu, math.pi * (k + 1) / nb - jeu
        clef = k == nb // 2
        ra, rb, z = (r0 - 0.03, 1.95, 0.47) if clef else (r0, r1, nu)
        pts = [(r * math.cos(a), naissance + r * math.sin(a), zz) for zz in (z, 0.021) for r, a in ((ra, a0), (rb, a0), (rb, a1), (ra, a1))]
        faces = [(0, 1, 2, 3), (3, 0, 4, 7)] + ([(0, 1, 5, 4), (2, 3, 7, 6)] if clef else [(1, 2, 6, 5)] if k in (3, 5) else [])
        s.morceau(pts, faces, "pierre", pierre[2] if clef else pierre[(k if k < 5 else nb - 1 - k) % 2], coeur=((ra + rb) / 2 * math.cos((a0 + a1) / 2), naissance + (ra + rb) / 2 * math.sin((a0 + a1) / 2), 0.2))
    # Frise et couronnement en pierres d'un mètre: le moteur trace un trait entre deux objets, donc
    # entre deux modules; il tombe ici sur un joint de plus, au même pas que les autres.
    for y0, y1, z, ton in ((haut, 4.48, 0.47, 0), (4.48, 4.6, 0.6, 2)):
        for k in range(4):
            sans = "y- z-" + (" y+" if ton == 0 else "") + ("" if k == 0 else " x-") + ("" if k == 3 else " x+")
            boite(s, k - 2.0, k - 1.0, y0, y1, 0.0, z, "pierre", pierre[(ton + k % 2 * (1 if ton else 2)) % 3] if k in (1, 2) else pierre[ton], tremble=0.0, sans=sans)
    # Plaque émaillée de la Compagnie: fond vert, filet moutarde, losange crème.
    with pan(s, (-0.62, 0.47), (0.62, 0.47)) as l:
        relief(s, 0, l, 4.265, 4.455, 0.0, 0.03, "metal", t.un("moutarde"))
        plaque(s, 0.025, l - 0.025, 4.285, 4.435, 0.036, "metal", t.un("compagnie"))
        glyphe(s, [((0.5, 0), (1, 0.5), (0.5, 1), (0, 0.5))], l / 2, 4.36, 0.22, 0.12, 0.042, "metal", t.un("creme"))
        for a in (0.12, l - 0.42):
            plaque(s, a, a + 0.3, 4.345, 4.375, 0.042, "metal", t.un("creme"))
    for c in (-1, 1):
        _applique(s, t, c * 1.775, 1.98, nu)
    return s, {}


def _applique(s: Atelier, t, x, y, z):
    """Lanterne d'applique: console de fonte, verre `flamme`, chapeau en pointe."""
    fonte = t.tons("fonte")
    a = 0.075
    zc = z + 0.12
    boite(s, x - 0.09, x + 0.09, y - 0.05, y, z, zc + 0.09, "metal", fonte[0], tremble=0.0, sans="y- z-")
    boite(s, x - a, x + a, y, y + 0.27, zc - a, zc + a, "flamme", t.un("verre_lampe"), tremble=0.0, sans="y- y+ z-")
    b = 0.095
    s.morceau([(x - b, y + 0.27, zc - b), (x + b, y + 0.27, zc - b), (x + b, y + 0.27, zc + b), (x - b, y + 0.27, zc + b), (x, y + 0.42, zc)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "metal", fonte[0], coeur=(x, y + 0.2, zc))


def porte_de_depot(e, t):
    """Porte du dépôt, ouverte: baie de 3,60 x 4,20 m au fond sombre, vantaux roulés sur les côtés
    et pendus par leurs galets au rail."""
    s = Atelier(0)
    fer, bois = t.tons("fer"), t.tons("bois_porte")
    fond = t.tons("fond_depot")
    plaque(s, -1.8, 1.8, 0.0, 4.2, 0.012, "metal", fond[0])
    # Dans l'ombre, les deux files de rails qui entrent: on lit un lieu où rentrent des voitures.
    for x in (-0.72, 0.72):
        s.morceau([(x - 0.05, 0.0, 0.018), (x + 0.05, 0.0, 0.018), (x * 0.5 + 0.02, 0.9, 0.018), (x * 0.5 - 0.02, 0.9, 0.018)], [(0, 1, 2, 3)], "metal", fond[1], coeur=(x, 0.4, -1))
    # Linteau de fer rivé contre la façade, rail devant.
    boite(s, -1.9, 1.9, 4.2, 4.5, 0.0, 0.06, "metal", fer[1], tremble=0.0, sans="y- z-")
    boite(s, -3.6, 3.6, 4.32, 4.4, 0.06, 0.2, "metal", fer[0], tremble=0.0, sans="y-")
    for c in (-1, 1):
        # Consoles du rail au bout, contre la brique.
        boite(s, *sorted((c * 3.42, c * 3.56)), 4.28, 4.44, 0.0, 0.06, "metal", fer[1], tremble=0.0, sans="y- z-")
        x0, x1 = 1.83, 3.57
        a, b = sorted((c * x0, c * x1))
        with pan(s, (a, 0.07), (b, 0.07)) as l:
            relief(s, 0, l, 0.03, 4.22, -0.04, 0.06, "bardage", bois[0], sans="y- z-")
            # Bâti: deux montants, trois traverses, deux jours vitrés en haut.
            for u0, u1 in ((0.0, 0.14), (l - 0.14, l)):
                plaque(s, u0, u1, 0.03, 4.22, 0.075, "bois", bois[1])
            for y0, y1 in ((0.03, 0.25), (1.95, 2.13), (4.04, 4.22)):
                plaque(s, 0.14, l - 0.14, y0, y1, 0.075, "bois", bois[1])
            for u0 in (0.24, l / 2 + 0.05):
                plaque(s, u0, u0 + l / 2 - 0.29, 2.45, 3.75, 0.066, "vitre", t.un("vitre_sombre"))
                plaque(s, u0, u0 + l / 2 - 0.29, 3.08, 3.12, 0.072, "bois", bois[1])
            # Écharpe du panneau bas, poignée.
            s.morceau([(0.14, 0.25, 0.072), (0.32, 0.25, 0.072), (l - 0.14, 1.95, 0.072), (l - 0.32, 1.95, 0.072)], [(0, 1, 2, 3)], "bois", bois[1], coeur=(l / 2, 1, -1))
            p = 0.07 if c > 0 else l - 0.07
            relief(s, p - 0.02, p + 0.02, 1.0, 1.35, 0.075, 0.12, "metal", fer[0], sans="y- z-")
            for u in (0.35, l - 0.35):
                relief(s, u - 0.05, u + 0.05, 4.14, 4.32, 0.076, 0.1, "metal", fer[1], sans="y- z- y+")
    return s, {}


SORTES = {
    "motrice": motrice,
    "remorque": remorque,
    "tete-de-rampe": tete_de_rampe,
    "porte-de-depot": porte_de_depot,
}
