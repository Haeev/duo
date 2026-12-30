"""Les objets d'abandon de Combe-Veilleuse (numpy seul). Une fonction par `sorte` (`SORTES`).

Repère des décors du jeu: x vers l'est, y vers le haut, +z vers le sud (la façade), en mètres, origine
au sol et au milieu de l'emprise. Un objet mural a son mur en z = -0,5, comme l'enseigne de la forge.
Les bêtes reprennent le tronc, les jambes et la queue de la ferme d'Aubrune (`../ferme-aubrune/ferme.py`).
"""

from __future__ import annotations

import math
import os
import sys
from types import SimpleNamespace

ICI = os.path.dirname(os.path.abspath(__file__))
for voisin in ("recoltables-aubrune", "mobilier-ville", "ferme-aubrune"):
    sys.path.insert(0, os.path.join(ICI, "..", voisin))

import ferme  # noqa: E402
from amenagements import anneau, barre, boite  # noqa: E402
from formes import Atelier, at, penche, tirage  # noqa: E402
from mobilier import revolution  # noqa: E402
from ville import Teintes  # noqa: E402

# Ce que lira l'allure des deux bêtes (`src/rendu/circulation/allure.ts`), comme `ferme.ALLURE`.
ALLURE = {
    "chatte": {"hanche": 0.17, "genou": 0.09, "x": 0.042, "avant": 0.12, "arriere": -0.13, "foulee": 0.38},
    "chevre": {"hanche": 0.46, "genou": 0.25, "x": 0.11, "avant": 0.26, "arriere": -0.3, "foulee": 0.85},
}

# Lettres en polygones convexes, dans une case de 1 sur 1, le bas à y = 0.
_G = [(0, 0), (0.26, 0), (0.26, 1), (0, 1)]
_D = [(0.74, 0), (1, 0), (1, 1), (0.74, 1)]


def _r(x0, y0, x1, y1):
    return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]


LETTRES = {
    "A": [[(0, 0), (0.25, 0), (0.62, 1), (0.38, 1)], [(0.75, 0), (1, 0), (0.62, 1), (0.42, 0.88)], _r(0.24, 0.24, 0.76, 0.42)],
    "B": [_G, _r(0.26, 0.82, 0.86, 1), _r(0.26, 0.42, 0.86, 0.6), _r(0.26, 0, 0.86, 0.18), _r(0.7, 0.6, 0.94, 0.82), _r(0.74, 0.18, 1, 0.42)],
    "C": [_G, _r(0.26, 0.8, 1, 1), _r(0.26, 0, 1, 0.2)],
    "D": [_G, _r(0.26, 0.82, 0.8, 1), _r(0.26, 0, 0.8, 0.18), [(0.74, 0.12), (1, 0.28), (1, 0.72), (0.74, 0.88)]],
    "E": [_G, _r(0.26, 0.8, 1, 1), _r(0.26, 0.4, 0.84, 0.6), _r(0.26, 0, 1, 0.2)],
    "F": [_G, _r(0.26, 0.8, 1, 1), _r(0.26, 0.4, 0.84, 0.6)],
    "G": [_G, _r(0.26, 0.8, 1, 1), _r(0.26, 0, 1, 0.2), _r(0.74, 0.2, 1, 0.54), _r(0.52, 0.38, 0.74, 0.54)],
    "H": [_G, _D, _r(0.26, 0.4, 0.74, 0.6)],
    "I": [_r(0.36, 0, 0.64, 1)],
    "L": [_G, _r(0.26, 0, 1, 0.2)],
    "M": [_G, _D, [(0.26, 1), (0.26, 0.7), (0.5, 0.36), (0.5, 0.68)], [(0.74, 1), (0.5, 0.68), (0.5, 0.36), (0.74, 0.7)]],
    "N": [_G, _D, [(0.26, 1), (0.26, 0.62), (0.74, 0), (0.74, 0.38)]],
    "O": [_G, _D, _r(0.26, 0.8, 0.74, 1), _r(0.26, 0, 0.74, 0.2)],
    "R": [_G, _r(0.26, 0.8, 0.9, 1), _r(0.26, 0.4, 0.9, 0.58), _r(0.72, 0.58, 0.98, 0.8), [(0.42, 0.4), (0.7, 0.4), (1, 0), (0.7, 0)]],
    "S": [_r(0, 0.8, 1, 1), _r(0, 0.4, 1, 0.6), _r(0, 0, 1, 0.2), _r(0, 0.6, 0.27, 0.8), _r(0.73, 0.2, 1, 0.4)],
    "T": [_r(0, 0.79, 1, 1), _r(0.36, 0, 0.64, 0.79)],
    "U": [_G, _D, _r(0.26, 0, 0.74, 0.2)],
    "V": [[(0, 1), (0.36, 0), (0.6, 0), (0.27, 1)], [(1, 1), (0.73, 1), (0.42, 0.12), (0.62, 0)]],
    "-": [_r(0.15, 0.4, 0.85, 0.6)],
}


def mot(s: Atelier, texte, x, y, z, large, haut, pas, couleurs, sens=1):
    """Mot centré sur (x, y), au nu de `z`, tourné vers `sens` * z. `couleurs`: une par signe; `None`: rien."""
    n = len(texte)
    gauche = -(n * large + (n - 1) * pas) / 2
    for k, signe in enumerate(texte):
        c = couleurs[k]
        if signe != " " and c is not None:
            v, f = [], []
            for poly in LETTRES[signe]:
                f.append(tuple(range(len(v), len(v) + len(poly))))
                v += [(x + sens * (gauche + k * (large + pas) + px * large), y + (py - 0.5) * haut, z) for px, py in poly]
            s.morceau(v, f, "metal", c, coeur=(x, y, z - sens))


# ------------------------------------------------------------------------------- charroi
def _roue(s: Atelier, t: Teintes, r):
    """Roue de charron, axe x, centrée: jante de bois ferrée, huit rais, moyeu."""
    bois, fer = t.tons("bois_gris"), t.tons("fer")
    anneau(s, (0, 0, 0), r - 0.075, r - 0.012, 0.055, 12, "bois", bois[0], phase=0.13)
    anneau(s, (0, 0, 0), r - 0.014, r, 0.06, 12, "metal", fer[0], phase=0.13)
    for k in range(8):
        a = 0.13 + (k + 0.5) * math.tau / 8
        ca, sa = math.cos(a), math.sin(a)
        s.tube([(0, sa * 0.05, ca * 0.05, 0.026), (0, sa * (r - 0.07), ca * (r - 0.07), 0.02)], 4, "bois", bois[1])
    s.tube([(-0.1, 0, 0, 0.05), (-0.03, 0, 0, 0.075), (0.03, 0, 0, 0.075), (0.1, 0, 0, 0.05)], 7, "bois", bois[2], bouts=(True, True))


def charrette(e, t: Teintes):
    """Charrette à bras tombée sur son moyeu: une seule roue, au nord; l'essieu nu et un brancard
    touchent terre au sud. Une planche de ridelle manque, une cagette vide a glissé contre l'autre."""
    s = Atelier(e["graine"])
    bois, fer = t.tons("bois_gris"), t.tons("fer")
    r, zr = 0.4, 0.45
    penchee = math.asin((r - 0.035) / math.hypot(2 * zr, r)) if e.get("roues", 1) == 1 else 0.0
    with s.groupe(at(0, 0, -zr) @ at(0, 0, 0, rx=penchee) @ at(0, 0, zr)):
        s.tube([(-0.35, r, -zr - 0.08, 0.035), (-0.35, r, zr + 0.06, 0.035)], 6, "metal", fer[0], bouts=(True, True))
        for z in (-0.28, 0.28):
            boite(s, -0.95, 0.3, r + 0.03, r + 0.1, z - 0.035, z + 0.035, "bois", bois[2], tremble=0.0, sans="")
            s.tube([(0.28, r + 0.065, z, 0.035), (1.0, 0.3 if z > 0 else 0.36, z, 0.028)], 5, "bois", bois[1], bouts=(True, True))
        for k in range(5):
            x = -0.94 + k * 0.246
            boite(s, x, x + 0.236, r + 0.1, r + 0.135, -0.38, 0.38 - (0.12 if k == 3 else 0), "bois", bois[k % 3], tremble=0.004, sans="")
        for z in (-0.365, 0.365):
            for x in (-0.86, -0.32, 0.2):
                boite(s, x - 0.025, x + 0.025, r + 0.135, r + 0.42, z - 0.02, z + 0.02, "bois", bois[2], tremble=0.0)
            for rang, y in enumerate((0.19, 0.32)):
                if z < 0 and rang == 1:
                    continue
                dehors = z + math.copysign(0.032, z)
                boite(s, -0.93, 0.27, r + y, r + y + 0.09, dehors - 0.012, dehors + 0.012, "bois", bois[rang], tremble=0.004, sans="", rz=0.0 if z < 0 or rang == 0 else 0.03)
        # La cagette, ouverte: un fond sombre au creux de quatre planches.
        clair = t.un("bois_clair")
        for x0, x1, z0, z1 in ((-0.62, -0.2, 0.3, 0.325), (-0.62, -0.2, 0.025, 0.05), (-0.62, -0.595, 0.05, 0.3), (-0.225, -0.2, 0.05, 0.3)):
            boite(s, x0, x1, r + 0.143, r + 0.315, z0, z1, "bois", clair, tremble=0.0)
        boite(s, -0.594, -0.226, r + 0.143, r + 0.155, 0.051, 0.299, "bois", t.un("ombre"), tremble=0.0)
        with s.groupe(at(-0.35, r, -zr, ry=math.pi / 2)):
            _roue(s, t, r)
        if e.get("roues", 1) == 2:
            with s.groupe(at(-0.35, r, zr, ry=math.pi / 2)):
                _roue(s, t, r)
    return s, {}


def roue_seule(e, t: Teintes):
    """La roue de la charrette, couchée dans l'herbe, un bord sur une pierre."""
    s = Atelier(e["graine"])
    s.galet(0.15, 0.1, 0.12, at(0.27, 0, 0.05), "pierre", t.un("pierre"), 7, points=12)
    with s.groupe(at(0, 0.105, 0, rz=0.17) @ at(0, 0, 0, rz=math.pi / 2)):
        _roue(s, t, 0.4)
    return s, {}


# ------------------------------------------------------------------------------- écritures
def _planche_peinte(s: Atelier, t: Teintes, large, haut, fond, z0, epais=0.04):
    """Panneau de trois planches; la peinture est partie par plaques aux coins."""
    n = 3
    bois = t.tons("bois_gris")
    for k in range(n):
        y0 = -haut / 2 + k * haut / n
        boite(s, -large / 2 + penche(k + 3, 0.012), large / 2 + penche(k + 8, 0.012), y0, y0 + haut / n, z0, z0 + epais, "bois", fond[k % len(fond)], tremble=0.0, sans="")
    z = z0 + epais + 0.002
    for k, (x, y, w, h) in enumerate(((-0.42, -0.32, 0.13, 0.22), (0.36, 0.34, 0.2, 0.18), (0.44, -0.3, 0.09, 0.3), (-0.05, -0.41, 0.16, 0.1))):
        cx, cy, a, b = x * large, y * haut, w * large / 2, h * haut / 2
        s.morceau([(cx - a, cy - b * 0.6, z), (cx + a * 0.4, cy - b, z), (cx + a, cy + b * 0.3, z), (cx - a * 0.2, cy + b, z)], [(0, 1, 2, 3)], "bois", bois[k % 3], coeur=(cx, cy, z - 1))


def enseigne(e, t: Teintes):
    """Enseigne à plat sur le mur. `texte`: ce qu'on lit encore; `parti`: la suite, dont il ne reste
    que l'ombre plus claire du bois (les lettres que la Veilleuse montrera la nuit)."""
    s = Atelier(e["graine"])
    fond, encre, pale, fer = t.tons(e["fond"]), t.un("lettre"), t.un("lettre_partie"), t.tons("fer")
    lignes = e["lignes"]
    large, haut = e["large"], e["haut"]
    angle = math.radians(e.get("penche", 0.0))
    y = e["bas"] + haut / 2
    # `avance`: posée sur le bandeau d'une devanture, qui dépasse du mur d'autant.
    mur = -0.5 + e.get("avance", 0.0)
    # Pendue: elle a tourné autour du crochet de gauche, et son coin droit s'est posé sur la patte du bas.
    pivot = (-large / 2 + 0.1, y + haut / 2)
    with s.groupe(at(*pivot, 0) @ at(0, 0, 0, rz=-angle) @ at(-pivot[0], -haut / 2, 0)):
        _planche_peinte(s, t, large, haut, fond, mur + 0.035)
        z = mur + 0.035 + 0.04 + 0.005
        for rang, (reste, parti) in enumerate(lignes):
            texte = reste + parti
            h = haut * (0.58 if len(lignes) == 1 else 0.34)
            pas_total = (large - 0.16) / max(len(texte), 6)
            yl = (len(lignes) - 1) / 2 * haut * 0.43 - rang * haut * 0.43
            mot(s, texte, 0, yl, z, pas_total * 0.7, h, pas_total * 0.3, [encre] * len(reste) + [pale] * len(parti))
        if not angle:
            for x in (-large / 2 + 0.1, large / 2 - 0.1):
                boite(s, x - 0.025, x + 0.025, haut / 2 - 0.06, haut / 2 + 0.05, mur, mur + 0.035, "metal", fer[0], tremble=0.0, sans="")
    if angle:
        x, yp = pivot
        boite(s, x - 0.03, x + 0.03, yp - 0.02, yp + 0.12, mur, mur + 0.02, "metal", fer[0], tremble=0.0, sans="")
        barre(s, (x, yp + 0.05, mur + 0.01), (x, yp + 0.05, mur + 0.11), 0.014, 5, "metal", fer[1])
        barre(s, (x, yp + 0.05, mur + 0.1), (x, yp - 0.03, mur + 0.1), 0.012, 5, "metal", fer[1])
        # Le crochet de droite, vide, à la place où l'enseigne pendait.
        xd = large / 2 - 0.1
        boite(s, xd - 0.03, xd + 0.03, yp - 0.02, yp + 0.12, mur, mur + 0.02, "metal", fer[0], tremble=0.0, sans="")
        barre(s, (xd, yp + 0.05, mur + 0.01), (xd, yp + 0.05, mur + 0.11), 0.014, 5, "metal", fer[1])
        # La patte scellée qui la retient par son bord bas.
        bx = (large - 0.1) * 0.78
        xp = pivot[0] + bx * math.cos(angle) - haut * math.sin(angle)
        ypb = yp - bx * math.sin(angle) - haut * math.cos(angle)
        boite(s, xp - 0.05, xp + 0.05, ypb - 0.03, ypb - 0.002, mur, mur + 0.11, "metal", fer[1], tremble=0.0, sans="")
    return s, {}


def panneau_gare(e, t: Teintes):
    """Panneau de quai aux deux noms: colonnettes de fonte, plaque émaillée lisible des deux faces,
    deux éclats d'émail qui rouillent. Émile l'essuie: c'est le seul panneau du village qu'on lit en entier."""
    s = Atelier(e["graine"])
    fonte, email, encre, rouille = t.tons("fonte"), t.un("email"), t.un("lettre"), t.un("rouille")
    # Les colonnettes encadrent la plaque: devant elle, elles cacheraient une lettre au dos.
    for x in (-0.485, 0.485):
        s.tube([(x, 0, 0, 0.07), (x, 0.14, 0, 0.05), (x, 0.16, 0, 0.034), (x, 2.74, 0, 0.03)], 7, "metal", fonte[0], bouts=(False, True))
        s.octa(0.045, 0.06, 0.045, at(x, 2.76, 0), "metal", fonte[1])
    boite(s, -0.456, 0.456, 2.08, 2.64, -0.027, 0.027, "metal", fonte[1], tremble=0.0, sans="")
    for sens, z in ((1, 0.027), (-1, -0.027)):
        s.morceau([(-0.43, 2.11, z + sens * 0.002), (0.43, 2.11, z + sens * 0.002), (0.43, 2.61, z + sens * 0.002), (-0.43, 2.61, z + sens * 0.002)], [(0, 1, 2, 3)], "metal", email, coeur=(0, 2.36, z - sens))
        for texte, y in (("COMBE-", 2.475), ("VEILLEUSE", 2.245)):
            mot(s, texte, 0, y, z + sens * 0.004, 0.066, 0.15, 0.027, [encre] * len(texte), sens)
        for x, y, c in ((0.375, 2.145, 0.03), (-0.37, 2.55, 0.035)):
            pts = [(x + math.cos(k * math.tau / 5) * c * (0.7 + 0.5 * tirage(k + x * 9)), y + math.sin(k * math.tau / 5) * c, z + sens * 0.0045) for k in range(5)]
            s.morceau(pts, [(0, 1, 2, 3, 4)], "metal", rouille, coeur=(x, y, z - sens))
    return s, {}


def tableau_habitants(e, t: Teintes):
    """Tableau de la Porte basse: quatre colonnes, trente et un emplacements. Là où une famille a dévissé
    sa plaque, le bois est resté clair sous deux trous de vis; quatre plaques tiennent encore."""
    s = Atelier(e["graine"])
    bois, email, encre, rouille = t.tons("bois_gris"), t.un("email"), t.un("lettre"), t.un("rouille")
    for x in (-0.45, 0.45):
        boite(s, x - 0.04, x + 0.04, 0, 2.0, -0.05, 0.03, "bois", bois[2], tremble=0.0)
    boite(s, -0.53, 0.53, 2.0, 2.045, -0.1, 0.12, "bois", bois[1], tremble=0.0, sans="")
    # Le fond: planches larges, jointives, serrées entre les poteaux.
    haut, bas = 1.96, 0.68
    for k in range(4):
        y0 = bas + k * (haut - bas) / 4
        boite(s, -0.41, 0.41, y0, y0 + (haut - bas) / 4, -0.02, 0.02, "bois", bois[1], tremble=0.0, sans="")
    z = 0.022
    mot(s, e["titre"], 0, 1.875, z, 0.042, 0.075, 0.014, [t.un("bois_clair")] * len(e["titre"]))
    plaques = {tuple(p["place"]): p for p in e["plaques"]}
    l, h = 0.18, 0.094
    for k in range(e["emplacements"]):
        rang, col = divmod(k, 4)
        x, y = -0.3 + col * 0.2, 1.755 - rang * 0.138
        p = plaques.get((rang, col))
        if p is None:
            s.morceau([(x - l / 2, y - h / 2, z), (x + l / 2, y - h / 2, z), (x + l / 2, y + h / 2, z), (x - l / 2, y + h / 2, z)], [(0, 1, 2, 3)], "metal", t.un("bois_clair"), coeur=(x, y, -1))
            for dx in (-0.074, 0.074):
                s.morceau([(x + dx - 0.007, y, z + 0.002), (x + dx, y - 0.007, z + 0.002), (x + dx + 0.007, y, z + 0.002), (x + dx, y + 0.007, z + 0.002)], [(0, 1, 2, 3)], "metal", t.un("ombre"), coeur=(x, y, -1))
            continue
        boite(s, x - l / 2, x + l / 2, y - h / 2, y + h / 2, 0.02, 0.028, "metal", email, tremble=0.0, sans="z-")
        if p.get("nom"):
            for texte, dy, large, haute in ((p["nom"], 0.017, 0.0165, 0.034), (p["metier"], -0.024, 0.0115, 0.02)):
                mot(s, texte, x, y + dy, 0.03, large, haute, large * 0.35, [encre] * len(texte))
        else:
            # L'émail a sauté: la tôle rouillée, au milieu, là où était le nom.
            pts = [(x + math.cos(i * math.tau / 7) * 0.07 * (0.7 + 0.4 * tirage(i + k)), y + math.sin(i * math.tau / 7) * 0.036 * (0.7 + 0.4 * tirage(i * 3 + k)), 0.03) for i in range(7)]
            s.morceau(pts, [tuple(range(7))], "metal", rouille, coeur=(x, y, -1))
    return s, {}


# ------------------------------------------------------------------------------- le quai
def samovar(e, t: Teintes):
    """Le samovar d'Émile sur sa petite table: fût de laiton, robinet, théière sur sa couronne, deux
    tasses. Seul objet entretenu et chaud de couleur du village (ancre chaude, 10 P7)."""
    s = Atelier(e["graine"])
    bois, laiton, email = t.tons("bois_gris"), t.tons("laiton"), t.un("email")
    boite(s, -0.42, 0.42, 0.68, 0.72, -0.34, 0.34, "bois", t.un("bois_clair"), tremble=0.003, sans="")
    boite(s, -0.36, 0.36, 0.6, 0.68, -0.28, 0.28, "bois", bois[1], tremble=0.0, sans="y+")
    for x in (-0.34, 0.34):
        for z in (-0.26, 0.26):
            boite(s, x - 0.03, x + 0.03, 0, 0.6, z - 0.03, z + 0.03, "bois", bois[2], tremble=0.0)
    with s.groupe(at(-0.12, 0.72, -0.04)):
        for x in (-0.07, 0.07):
            for z in (-0.07, 0.07):
                boite(s, x - 0.015, x + 0.015, 0, 0.035, z - 0.015, z + 0.015, "metal", laiton[1], tremble=0.0)
        revolution(s, [(0.03, 0.095), (0.055, 0.095), (0.09, 0.06), (0.15, 0.12), (0.28, 0.135), (0.31, 0.1), (0.335, 0.075)], 10, "metal", [laiton[0]], haut=laiton[1], bas=laiton[1])
        for sens in (-1, 1):
            s.tube([(sens * 0.125, 0.25, 0, 0.012), (sens * 0.185, 0.255, 0, 0.012), (sens * 0.185, 0.19, 0, 0.012), (sens * 0.128, 0.18, 0, 0.012)], 4, "metal", laiton[1])
        barre(s, (0, 0.13, 0.095), (0, 0.13, 0.19), 0.014, 5, "metal", laiton[1])
        barre(s, (0, 0.13, 0.178), (0, 0.095, 0.178), 0.01, 5, "metal", laiton[1])
        boite(s, -0.028, 0.028, 0.148, 0.158, 0.15, 0.166, "metal", laiton[1], tremble=0.0, sans="")
        barre(s, (0, 0.14, 0.158), (0, 0.15, 0.158), 0.006, 4, "metal", laiton[1])
        # La théière du concentré, au chaud sur la couronne.
        with s.groupe(at(0, 0.335, 0)):
            revolution(s, [(0.0, 0.05), (0.045, 0.078), (0.085, 0.05), (0.095, 0.03)], 8, "pierre", [email], haut=email)
            s.octa(0.013, 0.018, 0.013, at(0, 0.108, 0), "pierre", t.un("lettre"))
            s.tube([(0.06, 0.035, 0, 0.016), (0.13, 0.085, 0, 0.009)], 5, "pierre", email, bouts=(False, True))
            s.tube([(-0.065, 0.07, 0, 0.008), (-0.115, 0.065, 0, 0.008), (-0.068, 0.025, 0, 0.008)], 4, "pierre", email)
    for x, z in ((0.14, 0.17), (0.3, -0.02)):
        with s.groupe(at(x, 0.72, z, ry=0.7 * x * 9)):
            revolution(s, [(0.0, 0.06), (0.012, 0.066)], 8, "pierre", [email], haut=email)
            revolution(s, [(0.012, 0.024), (0.07, 0.04)], 8, "pierre", [email], haut=t.un("the"), creux=[(0.058, 0.034, email)])
            s.tube([(0.036, 0.06, 0, 0.006), (0.06, 0.048, 0, 0.006), (0.032, 0.028, 0, 0.006)], 4, "pierre", email)
    return s, {}


# ------------------------------------------------------------------------------- la cour d'ardoise
def pont_bascule(e, t: Teintes):
    """Tablier au ras du sol: cadre de fer scellé, jour noir tout autour (il bouge, donc il pèse),
    platelage usé. 3 cm de haut: une roue et un pied passent sans marche."""
    s = Atelier(e["graine"])
    fer, bois = t.tons("fer"), t.tons("bois_gris")
    boite(s, -1.47, 1.47, 0, 0.004, -0.97, 0.97, "metal", t.un("ombre"), tremble=0.0)
    for x0, x1, z0, z1 in ((-1.5, 1.5, -1.0, -0.92), (-1.5, 1.5, 0.92, 1.0), (-1.5, -1.42, -0.92, 0.92), (1.42, 1.5, -0.92, 0.92)):
        boite(s, x0, x1, 0, 0.028, z0, z1, "metal", fer[1], tremble=0.0)
    n = 9
    for k in range(n):
        x0 = -1.38 + k * 2.76 / n
        boite(s, x0 + 0.004, x0 + 2.76 / n - 0.004, 0.004, 0.03, -0.88, 0.88, "bois", bois[int(tirage(k * 3 + 1) * 3)], tremble=0.0)
    for z in (-0.6, 0.6):
        boite(s, -1.37, 1.37, 0.031, 0.036, z - 0.05, z + 0.05, "metal", fer[0], tremble=0.0)
    return s, {}


def guerite(e, t: Teintes):
    """Guérite de pesée: planches grises sur sole de pierre, toit d'ardoise à un pan. Au sud, une baie
    sans vantail: on y voit le cadran et le levier qu'on tire. La fenêtre de l'ouest a perdu sa vitre."""
    s = Atelier(e["graine"])
    bois, fer, ardoise = t.tons("bois_gris"), t.tons("fer"), t.tons("ardoise")
    m, h = 0.66, 1.9
    boite(s, -0.72, 0.72, 0, 0.1, -0.72, 0.72, "pierre", t.un("pierre"), tremble=0.006)
    ep = 0.05
    # Parois de planches verticales, faites des deux côtés: on voit l'intérieur par la baie.
    def paroi(a, b, haut_a, haut_b, bas=0.1):
        (xa, za), (xb, zb) = a, b
        long = math.hypot(xb - xa, zb - za)
        n = max(1, round(long / 0.22))
        for k in range(n):
            f0, f1 = k / n, (k + 1) / n
            x, z = xa + (xb - xa) * (f0 + f1) / 2, za + (zb - za) * (f0 + f1) / 2
            haut = haut_a + (haut_b - haut_a) * (f0 + f1) / 2
            s.box(long / n - 0.006, haut - bas, ep, at(x, (haut + bas) / 2, z, ry=-math.atan2(zb - za, xb - xa)), "bois", bois[int(tirage(k * 5 + xa * 7 + za * 3 + bas) * 3)], tremble=0.004, sans="y-")
    haut_n, haut_s = h + 0.2, h
    paroi((-m, -m), (m, -m), haut_n, haut_n)
    paroi((m, -m + 0.03), (m, m), haut_n, haut_s)
    paroi((-m, -m + 0.03), (-m, -0.25), haut_n, haut_n - 0.06)
    paroi((-m, 0.3), (-m, m), haut_s + 0.06, haut_s)
    paroi((-m, -0.25), (-m, 0.3), 1.0, 1.0)
    paroi((-m, -0.25), (-m, 0.3), haut_n - 0.06, haut_s + 0.06, bas=1.6)
    paroi((-m + 0.03, m), (-0.4, m), haut_s, haut_s)
    paroi((0.4, m), (m - 0.03, m), haut_s, haut_s)
    boite(s, -0.42, 0.42, h - 0.12, h, m - 0.04, m + 0.04, "bois", bois[2], tremble=0.0, sans="")
    # Le bâti de pesée, au bord de la baie: plus au fond, le toit cacherait le cadran à la caméra du jeu.
    boite(s, -0.2, 0.12, 0.1, 0.86, 0.28, 0.5, "metal", fer[0], tremble=0.0)
    s.tube([(-0.04, 1.05, 0.32, 0.22), (-0.04, 1.05, 0.5, 0.22)], 12, "metal", fer[1], bouts=(True, True))
    s.tube([(-0.04, 1.05, 0.495, 0.185), (-0.04, 1.05, 0.508, 0.185)], 12, "metal", t.un("email"), bouts=(False, True))
    for k in range(7):
        a = math.radians(-30 + k * 40)
        x, y = -0.04 + math.cos(a) * 0.145, 1.05 + math.sin(a) * 0.145
        boite(s, x - 0.009, x + 0.009, y - 0.009, y + 0.009, 0.508, 0.511, "metal", t.un("lettre"), tremble=0.0, sans="z-")
    s.morceau([(-0.055, 1.04, 0.513), (-0.03, 1.03, 0.513), (0.055, 1.165, 0.513)], [(0, 1, 2)], "metal", t.un("lettre"), coeur=(0, 1.05, 0))
    s.octa(0.02, 0.02, 0.012, at(-0.04, 1.05, 0.513), "metal", fer[0])
    barre(s, (0.27, 0.1, 0.38), (0.27, 0.95, 0.52), 0.02, 5, "metal", fer[1])
    s.octa(0.045, 0.045, 0.045, at(0.27, 0.97, 0.523), "metal", t.un("rouille"))
    # Toit: une plaque et trois rangs d'ardoises, une manque.
    pente = math.atan2(0.2, 2 * m)
    with s.groupe(at(0, h + 0.13, 0, rx=pente)):
        boite(s, -0.76, 0.76, -0.025, 0.02, -0.82, 0.82, "bois", bois[2], tremble=0.0, sans="")
        for r in range(4):
            z = 0.62 - r * 0.41
            for k in range(4):
                if (r, k) == (1, 2):
                    continue
                s.box(0.372, 0.03, 0.44, at(-0.57 + k * 0.38, 0.049 + 0.004 * (k % 2), z, rx=0.05), "tuile", ardoise[int(tirage(r * 7 + k * 3) * 3)], tremble=0.003, sans="")
    return s, {}


# ------------------------------------------------------------------------------- le lavoir
def vanne(e, t: Teintes):
    """Vanne du lavoir: deux montants à glissière, pelle de bois baissée, vis et volant de fonte à
    hauteur de main (1,05 m), face à qui le tourne (+z)."""
    s = Atelier(e["graine"])
    bois, fer = t.tons("bois_gris"), t.tons("fer")
    boite(s, -0.5, 0.5, 0, 0.08, -0.2, 0.2, "pierre", t.un("pierre"), tremble=0.004)
    for x in (-0.4, 0.4):
        boite(s, x - 0.055, x + 0.055, 0.08, 0.92, -0.11, 0.05, "bois", bois[2], tremble=0.004)
    boite(s, -0.5, 0.5, 0.92, 1.03, -0.12, 0.06, "bois", bois[0], tremble=0.005, sans="")
    for k in range(3):
        boite(s, -0.345, 0.345, 0.08 + k * 0.15, 0.225 + k * 0.15, -0.055, -0.005, "bois", bois[(k + 1) % 3] if k else t.un("mousse"), tremble=0.0)
    boite(s, -0.025, 0.025, 0.53, 0.92, -0.045, -0.015, "metal", fer[0], tremble=0.0)
    # Le carter et son volant: rayons, jante, manivelle.
    boite(s, -0.08, 0.08, 0.95, 1.15, 0.06, 0.13, "metal", fer[0], tremble=0.0, sans="")
    barre(s, (0, 1.05, 0.13), (0, 1.05, 0.21), 0.022, 6, "metal", fer[1])
    anneau(s, (0, 1.05, 0.19), 0.13, 0.16, 0.03, 12, "metal", t.un("rouille"), axe="z")
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        barre(s, (math.cos(a) * 0.018, 1.05 + math.sin(a) * 0.018, 0.19), (math.cos(a) * 0.135, 1.05 + math.sin(a) * 0.135, 0.19), 0.011, 4, "metal", t.un("rouille"), bouts=(False, False))
    return s, {}


def bassin(e, t: Teintes):
    """Bassin du lavoir, à sec: margelles de pierre, l'une inclinée pour frotter le linge (au sud),
    fond vaseux et feuilles mortes. `eau`: le même, rempli (la vanne levée)."""
    s = Atelier(e["graine"])
    pierre, mousse = t.tons("pierre"), t.un("mousse")
    # Quatre murs en blocs: trois par long côté, deux par petit côté.
    for z0, z1 in ((-1.0, -0.76), (0.76, 1.0)):
        for k in range(3):
            x0, x1 = -1.5 + k, -0.5 + k
            c = pierre[(k + (z0 > 0)) % len(pierre)]
            y = 0.5 if z0 < 0 else 0.42
            boite(s, x0 + 0.004, x1 - 0.004, 0, y, z0, z1, "pierre", c, tremble=0.004)
            if z0 > 0:
                # Pierre à frotter: elle descend vers l'eau.
                a, b = x0 + 0.02, x1 - 0.02
                s.morceau([(a, 0.42, 0.99), (b, 0.42, 0.99), (b, 0.5, 0.99), (a, 0.5, 0.99), (a, 0.42, 0.62), (b, 0.42, 0.62), (b, 0.44, 0.62), (a, 0.44, 0.62)], [(0, 1, 2, 3), (3, 2, 6, 7), (4, 5, 6, 7), (0, 3, 7, 4), (1, 2, 6, 5), (0, 1, 5, 4)], "pierre", pierre[(k + 1) % len(pierre)])
    for x0, x1 in ((-1.5, -1.26), (1.26, 1.5)):
        for k in range(2):
            boite(s, x0, x1, 0, 0.5, -0.756 + k * 0.756, -0.004 + k * 0.756, "pierre", pierre[(k + (x0 > 0)) % len(pierre)], tremble=0.0)
    if e.get("eau"):
        boite(s, -1.26, 1.26, 0.0, 0.33, -0.76, 0.76, "vitre", t.un("eau"), tremble=0.0)
        for x, z, l in ((-0.6, -0.2, 0.5), (0.45, 0.25, 0.7), (0.7, -0.45, 0.35)):
            boite(s, x - l / 2, x + l / 2, 0.33, 0.333, z - 0.015, z + 0.015, "vitre", t.un("eau", 1), tremble=0.0)
    else:
        boite(s, -1.26, 1.26, 0.0, 0.12, -0.76, 0.76, "terre", t.un("vase"), tremble=0.0)
        # Le trait vert de l'ancien niveau d'eau, sur les parois qu'on voit (nord et ouest).
        s.morceau([(-1.25, 0.3, -0.757), (1.25, 0.3, -0.757), (1.25, 0.34, -0.757), (-1.25, 0.34, -0.757)], [(0, 1, 2, 3)], "pierre", mousse, coeur=(0, 0.3, -2))
        s.morceau([(-1.257, 0.3, -0.75), (-1.257, 0.3, 0.75), (-1.257, 0.34, 0.75), (-1.257, 0.34, -0.75)], [(0, 1, 2, 3)], "pierre", mousse, coeur=(-2, 0.3, 0))
        for k in range(14):
            x, z, a = -1.1 + tirage(k * 3) * 1.6, -0.65 + tirage(k * 5 + 1) * 0.9, tirage(k * 7) * 6.3
            c, d = math.cos(a) * 0.08, math.sin(a) * 0.08
            s.morceau([(x - c, 0.128, z - d), (x + d * 0.5, 0.135, z - c * 0.5), (x + c, 0.126, z + d), (x - d * 0.5, 0.14, z + c * 0.5)], [(0, 1, 2, 3)], "terre", t.un("feuille_morte", k), coeur=(x, -1, z))
    return s, {}


# ------------------------------------------------------------------------------- les bêtes
def _oreille(s, base, pointe, large, couleur, envers):
    x, y, z = base
    s.morceau([(x - large / 2, y, z), (x + large / 2, y, z), pointe], [(0, 1, 2)], "etoffe", couleur, double=True, envers=envers)


def chatte(e, t: Teintes):
    """La chatte grise du fournil: dos rayé, poitrail clair, queue levée (elle s'approche, elle n'attaque
    pas). La tête et la queue sont des parties mobiles, comme à la ferme."""
    s = Atelier(e["graine"])
    gris, raye = t.tons("poil_chatte")
    robe = SimpleNamespace(fond=gris, tache=raye, raie=raye, dos=raye, mufle=t.un("mufle"))
    a = ALLURE["chatte"]
    coupes = [(-0.17, 0.03, 0.225, 0.16, 0.5), (-0.13, 0.056, 0.25, 0.135, 0.6), (0.0, 0.052, 0.238, 0.135, 0.6), (0.12, 0.054, 0.246, 0.13, 0.55), (0.165, 0.032, 0.235, 0.16, 0.5)]
    ferme._corps(s, coupes, robe, set(), {0, 2})
    ferme._jambes(s, a, robe, t.un("poil_clair"), (0.024, 0.017, 0.014))
    ident, clair = e["ident"], t.un("poil_clair")
    with s.noeud(f"{ident}-tete", (0.0, 0.225, 0.15), axe="x", debattement=40):
        s.tube([(0, 0.215, 0.13, 0.04), (0, 0.262, 0.185, 0.035)], 6, "etoffe", robe.fond, bouts=(True, False))
        c = (0.0, 0.282, 0.2)
        s.octa(0.052, 0.046, 0.052, at(*c), "etoffe", robe.fond)
        s.octa(0.026, 0.02, 0.03, at(0, c[1] - 0.012, c[2] + 0.034), "etoffe", clair)
        for cote in (-1, 1):
            _oreille(s, (cote * 0.029, c[1] + 0.02, c[2] - 0.004), (cote * 0.037, c[1] + 0.072, c[2] - 0.01), 0.036, robe.tache, t.un("mufle"))
            s.octa(0.008, 0.009, 0.006, at(cote * 0.02, c[1] + 0.008, c[2] + 0.032), "etoffe", t.un("oeil_chatte"))
    with s.noeud(f"{ident}-queue", (0.0, 0.22, -0.165), axe="z", debattement=30):
        s.tube([(0, 0.22, -0.155, 0.017), (0, 0.27, -0.215, 0.016), (0, 0.38, -0.23, 0.014)], 5, "etoffe", robe.fond, bouts=(True, False))
        s.tube([(0, 0.375, -0.23, 0.0145), (0, 0.42, -0.215, 0.012), (0, 0.44, -0.19, 0.005)], 5, "etoffe", robe.tache, bouts=(True, True))
    return s, {}


def chatte_en_rond(e, t: Teintes):
    """La même, endormie: un anneau de fourrure, la queue sur le nez."""
    s = Atelier(e["graine"])
    fond, raie = t.tons("poil_chatte")
    pts = []
    for k in range(8):
        a = 0.5 + k * 0.72
        r, h = 0.115, (0.07, 0.082, 0.088, 0.086, 0.08, 0.06, 0.03, 0.02)[k]
        pts.append((math.cos(a) * r, h * 0.96, math.sin(a) * r * 0.92, h))
    s.tube(pts, 7, "etoffe", fond, bouts=(True, True), dessus=raie)
    s.octa(0.07, 0.05, 0.07, at(0, 0.05, 0), "etoffe", raie)
    # La tête posée sur les pattes, au bord de l'anneau, le museau clair vers la queue.
    c = (0.1, 0.128, 0.09)
    s.octa(0.054, 0.044, 0.054, at(*c, ry=0.6), "etoffe", fond)
    s.octa(0.028, 0.024, 0.034, at(c[0] - 0.02, c[1] - 0.012, c[2] + 0.034, ry=-0.5), "etoffe", t.un("poil_clair"))
    for dx, dz in ((0.034, 0.012), (-0.026, -0.022)):
        _oreille(s, (c[0] + dx, c[1] + 0.024, c[2] + dz), (c[0] + dx * 1.3, c[1] + 0.066, c[2] + dz * 1.2), 0.042, raie, t.un("mufle"))
    return s, {}


def chevre(e, t: Teintes):
    """Cabriole, la chèvre de personne: robe grise à raie sombre, cornes en arrière, barbiche, queue en
    l'air, et le collier à grelot des Vernet, qu'elle porte encore."""
    s = Atelier(e["graine"])
    fond, tache, raie = t.tons("poil_chevre")
    robe = SimpleNamespace(fond=fond, tache=tache, raie=raie, dos=raie, mufle=t.un("mufle", 1))
    a = ALLURE["chevre"]
    coupes = [(-0.45, 0.09, 0.66, 0.5, 0.5), (-0.38, 0.145, 0.7, 0.43, 0.6), (-0.05, 0.165, 0.67, 0.36, 0.5), (0.22, 0.14, 0.7, 0.4, 0.45), (0.36, 0.08, 0.68, 0.5, 0.5)]
    ferme._corps(s, coupes, robe, set(), {0, 1, 2, 3})
    ferme._jambes(s, a, robe, t.un("sabot"), (0.06, 0.034, 0.026))
    ident = e["ident"]
    with s.noeud(f"{ident}-tete", (0.0, 0.62, 0.3), axe="x", debattement=62):
        # L'encolure s'arrête dans le collier et en repart: aucune pièce n'en traverse une autre.
        s.tube([(0, 0.6, 0.26, 0.095), (0, 0.682, 0.362, 0.074)], 6, "etoffe", robe.fond, bouts=(True, False))
        s.tube([(0, 0.688, 0.371, 0.071), (0, 0.74, 0.424, 0.061), (0, 0.8, 0.46, 0.046)], 6, "etoffe", robe.fond, bouts=(False, True))
        s.tube([(0, 0.671, 0.349, 0.087), (0, 0.699, 0.384, 0.082)], 6, "etoffe", t.un("cuir"), bouts=(True, True))
        s.octa(0.032, 0.036, 0.032, at(0, 0.595, 0.428), "metal", t.un("laiton"))
        y, z = 0.81, 0.45
        coupes_t = [(z - 0.03, 0.055, y + 0.055, y - 0.055), (z + 0.07, 0.056, y + 0.045, y - 0.07), (z + 0.2, 0.034, y - 0.04, y - 0.115)]
        pts, faces, teintes = [], [], []
        for zz, w, h, b in coupes_t:
            pts += [(w * 0.8, h, zz), (w, (h + b) / 2, zz), (w * 0.6, b, zz), (-w * 0.6, b, zz), (-w, (h + b) / 2, zz), (-w * 0.8, h, zz)]
        for i in range(2):
            for k in range(6):
                p, q = i * 6 + k, i * 6 + (k + 1) % 6
                faces.append((p, q, q + 6, p + 6))
                teintes.append(robe.raie if k == 5 else robe.fond)
        faces += [tuple(range(6)), tuple(range(12, 18))]
        teintes += [robe.fond, robe.mufle]
        s.morceau(pts, faces, "etoffe", teintes, coeur=(0, y - 0.02, z + 0.07))
        # La barbiche.
        s.morceau([(-0.018, y - 0.1, z + 0.14), (0.018, y - 0.1, z + 0.14), (0, y - 0.105, z + 0.17), (0, y - 0.19, z + 0.14)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], "etoffe", robe.raie)
        corne = t.tons("corne")
        for cote in (-1, 1):
            s.tube([(cote * 0.026, y + 0.04, z + 0.0, 0.02), (cote * 0.04, y + 0.13, z - 0.05, 0.016), (cote * 0.062, y + 0.15, z - 0.15, 0.005)], 4, "etoffe", corne[0], bouts=(True, False))
            s.morceau([(cote * 0.05, y + 0.02, z), (cote * 0.1, y + 0.03, z + 0.025), (cote * 0.14, y, z - 0.02), (cote * 0.09, y + 0.0, z - 0.025)], [(0, 1, 2, 3)], "etoffe", robe.tache, double=True, envers=t.un("mufle"))
            s.octa(0.007, 0.013, 0.014, at(cote * 0.054, y + 0.008, z + 0.06), "etoffe", t.un("oeil"))
    with s.noeud(f"{ident}-queue", (0.0, 0.64, -0.44), axe="z", debattement=35):
        s.tube([(0, 0.63, -0.42, 0.034), (0, 0.72, -0.49, 0.026), (0, 0.76, -0.47, 0.006)], 5, "etoffe", robe.tache, bouts=(True, False))
    return s, {}


SORTES = {f.__name__: f for f in (charrette, roue_seule, enseigne, panneau_gare, tableau_habitants, samovar, pont_bascule, guerite, vanne, bassin, chatte, chatte_en_rond, chevre)}
