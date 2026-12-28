"""Formes du mobilier de ville encré (numpy seul; Blender ne fait que l'écrire, `construire.py`).

Même langage que les récoltables d'Aubrune (`../recoltables-aubrune/formes.py`, dont on reprend
l'atelier et les outils): des volumes simples, un ton en aplat par morceau, chaque morceau d'un
seul tenant (le rendu encré trace un trait fin entre deux morceaux). Repère: x vers l'est, y vers
le haut, z vers le sud (la façade d'une fiche de meuble), en mètres; origine au pied, au milieu de
l'emprise. Rien sous le sol, pas de dessous (la caméra plonge de 35 à 50 degrés).

Chaque sorte est une fonction `(entree, teintes) -> (atelier, notice)`; la notice va au manifeste
(`light`, `seat`). Ajouter une sorte: une fonction ici et son nom dans `SORTES`.
"""

from __future__ import annotations

import math
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "recoltables-aubrune"))

from amenagements import barre, boite, colonne  # noqa: E402
from formes import Atelier, at, hexa  # noqa: E402
from mobilier import revolution  # noqa: E402


class Teintes:
    """Nuancier du fichier de gabarits (`[teintes]`): une liste de tons par nom."""

    def __init__(self, table: dict[str, list[str]]):
        self.table = {nom: [hexa(c) for c in liste] for nom, liste in table.items()}

    def tons(self, nom: str):
        if nom not in self.table:
            raise SystemExit(f"teinte inconnue: {nom}")
        return self.table[nom]

    def un(self, nom: str, rang: int = 0):
        tons = self.tons(nom)
        return tons[rang % len(tons)]


def _lanterne(s: Atelier, t: Teintes, x, y, z, cote, haut):
    """Lanterne à quatre vitres (fond, verre `flamme` qui luit la nuit, montants, chapeau en
    pointe). (x, y, z): milieu du fond. Rend le milieu du verre."""
    c = cote / 2
    fonte = t.tons("fonte")
    boite(s, x - c - 0.025, x + c + 0.025, y - 0.05, y, z - c - 0.025, z + c + 0.025, "metal", fonte[0], tremble=0.0)
    boite(s, x - c, x + c, y, y + haut, z - c, z + c, "flamme", t.un("verre_lampe"), tremble=0.0, sans="y- y+")
    for sx in (-1, 1):
        for sz in (-1, 1):
            boite(s, x + sx * c - 0.016, x + sx * c + 0.016, y, y + haut, z + sz * c - 0.016, z + sz * c + 0.016, "metal", fonte[1], tremble=0.0, sans="y- y+")
    # Chapeau à peine plus large que la cage: vu de haut, il ne doit pas cacher le verre.
    d = c + 0.035
    pts = [(x - d, y + haut, z - d), (x + d, y + haut, z - d), (x + d, y + haut, z + d), (x - d, y + haut, z + d), (x, y + haut + cote * 0.55, z)]
    s.morceau(pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "metal", fonte[0], coeur=(x, y + haut - 0.3, z))
    s.octa(0.035, 0.05, 0.035, at(x, y + haut + cote * 0.55 + 0.025, z), "metal", fonte[1])
    return (x, y + haut / 2, z)


# ---------------------------------------------------------------------------------------------
def colonne_affiches(e, t: Teintes):
    """Colonne d'affiches (3,5 m): socle, fût couvert d'affiches en deux rangs (chaque affiche un
    pan d'une teinte), frise moutarde, corniche, dôme à côtes et épi. Pleine, lisible de partout."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    affiches = t.tons("affiches")
    pans = 12
    revolution(s, [(0.0, 0.5), (0.22, 0.5), (0.3, 0.46)], pans, "metal", [fonte[0]], haut=fonte[0])
    rang_bas = [affiches[(k * 3) % len(affiches)] for k in range(pans)]
    rang_haut = [affiches[(k * 5 + 2) % len(affiches)] for k in range(pans)]
    revolution(s, [(0.3, 0.45), (1.45, 0.45)], pans, "etoffe", rang_bas, phase=0.5)
    revolution(s, [(1.45, 0.45), (2.6, 0.45)], pans, "etoffe", rang_haut, phase=0.0)
    revolution(s, [(2.6, 0.47), (2.95, 0.47)], pans, "metal", [t.un("moutarde")])
    revolution(s, [(2.95, 0.47), (3.0, 0.54), (3.1, 0.54), (3.12, 0.5)], pans, "metal", [fonte[1]])
    revolution(s, [(3.12, 0.5), (3.28, 0.41), (3.4, 0.25), (3.46, 0.08)], pans, "metal", [t.un("fonte_claire"), fonte[0]], haut=fonte[0])
    s.tube([(0, 3.44, 0, 0.05), (0, 3.56, 0, 0.035), (0, 3.62, 0, 0.0)], 6, "metal", fonte[1], bouts=(False, False))
    return s, {}


def candelabre(e, t: Teintes):
    """Candélabre de place à trois lanternes (4,2 m): socle à pans, fût cannelé à bagues, crosse à
    trois bras (deux en croix vers l'est et l'ouest, un au milieu plus haut). La lumière est une:
    le foyer au milieu des trois verres."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    revolution(s, [(0.0, 0.3), (0.18, 0.3), (0.24, 0.24), (0.7, 0.16), (0.82, 0.11)], 8, "metal", [fonte[0], fonte[1]], haut=fonte[0])
    s.tube([(0, 0.82, 0, 0.08), (0, 3.0, 0, 0.055), (0, 3.15, 0, 0.09)], 8, "metal", fonte[1], bouts=(False, True))
    for y in (1.25, 2.4):
        revolution(s, [(y, 0.085), (y + 0.08, 0.085)], 8, "metal", [fonte[0]])
    foyers = []
    for cote in (-1, 1):
        # Bras en col de cygne: monte du fût, s'écarte, retombe au-dessus de la lanterne.
        s.tube([(0.05 * cote, 3.05, 0, 0.03), (0.18 * cote, 3.28, 0, 0.028), (0.3 * cote, 3.3, 0, 0.026), (0.33 * cote, 3.22, 0, 0.024)], 5, "metal", fonte[0], bouts=(False, True))
        foyers.append(_lanterne(s, t, 0.33 * cote, 2.86, 0.0, 0.24, 0.3))
    s.tube([(0, 3.1, 0, 0.05), (0, 3.45, 0, 0.04)], 6, "metal", fonte[0], bouts=(False, True))
    foyers.append(_lanterne(s, t, 0.0, 3.47, 0.0, 0.28, 0.34))
    foyer = np.mean(np.array(foyers), axis=0)
    lumiere = e["lumiere"]
    light = {"at": [round(float(c), 3) for c in foyer], "radius": float(lumiere["rayon"])}
    if "couleur" in lumiere:
        light["color"] = lumiere["couleur"]
    if "force" in lumiere:
        light["gain"] = float(lumiere["force"])
    return s, {"light": light}


def _roue(s: Atelier, x, y, z, r, epais, t: Teintes, rayons=8):
    """Roue de voiture: bandage et jante en un tube court le long de x, moyeu, rayons en croix."""
    fer = t.tons("fer")
    s.tube([(x - epais / 2, y, z, r), (x + epais / 2, y, z, r)], 10, "metal", fer[0], bouts=(False, False))
    s.tube([(x - epais / 2 - 0.005, y, z, r - 0.05), (x + epais / 2 + 0.005, y, z, r - 0.05)], 10, "bois", t.un("bois_sombre"), bouts=(True, True))
    s.tube([(x - 0.08, y, z, 0.06), (x + 0.08, y, z, 0.05)], 6, "metal", fer[1], bouts=(True, True))
    for k in range(rayons // 2):
        a = math.pi * k / (rayons // 2)
        dy, dz = math.cos(a) * (r - 0.06), math.sin(a) * (r - 0.06)
        barre(s, (x + epais / 2 + 0.012, y - dy, z - dz), (x + epais / 2 + 0.012, y + dy, z + dz), 0.016, 4, "metal", fer[1], bouts=(False, False))


def fiacre(e, t: Teintes):
    """Fiacre fermé à l'arrêt et son cheval attelé, tête au sud (+z). Caisse de laque sombre à
    vitres, siège du cocher haut devant, grandes roues derrière, brancards jusqu'au collier. Le
    cheval baisse un peu la tête: on lui tendra le picotin au bout sud de l'emprise."""
    s = Atelier(e["graine"])
    laque = t.tons("laque")
    fer = t.tons("fer")
    # Caisse: corps bas, panneaux vitrés, toit bombé débordant.
    boite(s, -0.62, 0.62, 0.62, 1.32, -2.3, -0.85, "bois", laque[0], tremble=0.002)
    boite(s, -0.6, 0.6, 1.32, 1.9, -2.28, -0.87, "bois", laque[1], tremble=0.002, sans="y-")
    for cote in (-1, 1):
        boite(s, cote * 0.6 - 0.012, cote * 0.6 + 0.012, 1.4, 1.82, -1.9, -1.22, "vitre", t.un("vitre_sombre"), tremble=0.0, sans="y- y+")
        boite(s, cote * 0.6 - 0.02, cote * 0.6 + 0.02, 0.7, 1.28, -1.62, -1.55, "metal", t.un("moutarde"), tremble=0.0, sans="y- y+")
    boite(s, -0.5, 0.5, 1.4, 1.82, -0.875, -0.86, "vitre", t.un("vitre_sombre"), tremble=0.0, sans="y- y+ z-")
    revolution_toit = [(-0.68, 1.9), (-0.4, 2.0), (0.0, 2.04), (0.4, 2.0), (0.68, 1.9)]
    v = [(x, y, z) for z in (-2.38, -0.78) for x, y in revolution_toit]
    n = len(revolution_toit)
    faces = [(i, i + 1, n + i + 1, n + i) for i in range(n - 1)]
    faces += [tuple(range(n)), tuple(range(n, 2 * n))]
    s.morceau(v + [], faces, "bois", laque[0], coeur=(0, 1.7, -1.58))
    # Siège du cocher et son marchepied, lanterne de chaque côté.
    boite(s, -0.5, 0.5, 0.95, 1.55, -0.85, -0.45, "bois", laque[1], tremble=0.002)
    boite(s, -0.48, 0.48, 1.55, 1.65, -0.82, -0.4, "etoffe", t.un("cuir"), tremble=0.0)
    boite(s, -0.5, 0.5, 0.62, 0.68, -0.45, -0.12, "bois", laque[0], tremble=0.0)
    for cote in (-1, 1):
        _lanterne(s, t, cote * 0.58, 1.6, -0.5, 0.1, 0.14)
    # Train de roues: grandes derrière, petites devant; essieux.
    for cote in (-1, 1):
        _roue(s, cote * 0.74, 0.56, -1.85, 0.56, 0.05, t, rayons=6)
        _roue(s, cote * 0.7, 0.42, -0.42, 0.42, 0.05, t, rayons=4)
    barre(s, (-0.74, 0.56, -1.85), (0.74, 0.56, -1.85), 0.025, 4, "metal", fer[0], bouts=(False, False))
    barre(s, (-0.7, 0.42, -0.42), (0.7, 0.42, -0.42), 0.025, 4, "metal", fer[0], bouts=(False, False))
    # Brancards, de la caisse au collier du cheval.
    for cote in (-1, 1):
        barre(s, (cote * 0.4, 0.78, -0.2), (cote * 0.4, 1.18, 1.55), 0.028, 5, "bois", t.un("bois_sombre"), bouts=(True, True))
    # Cheval: tronc, encolure, tête, jambes, queue, crinière, collier.
    robe = t.tons("robe_baie")
    crin = t.un("crin")
    s.tube([(0, 1.22, 0.05, 0.12), (0, 1.27, 0.25, 0.27), (0, 1.3, 0.75, 0.3), (0, 1.3, 1.3, 0.3), (0, 1.32, 1.62, 0.24), (0, 1.34, 1.76, 0.1)], 8, "etoffe", robe[0], bouts=(True, True))
    s.tube([(0, 1.4, 1.5, 0.24), (0, 1.66, 1.78, 0.19), (0, 1.86, 1.94, 0.14)], 8, "etoffe", robe[1], bouts=(False, True))
    s.tube([(0, 1.94, 1.9, 0.13), (0, 1.8, 2.14, 0.11), (0, 1.6, 2.34, 0.085), (0, 1.56, 2.4, 0.06)], 8, "etoffe", robe[0], bouts=(True, True))
    for cote in (-1, 1):
        s.morceau([(cote * 0.05, 2.02, 1.9), (cote * 0.11, 2.02, 1.96), (cote * 0.09, 2.18, 1.88)], [(0, 1, 2)], "etoffe", robe[1], double=True)
    s.tube([(0, 2.0, 1.86, 0.05), (0, 1.8, 1.7, 0.07), (0, 1.5, 1.48, 0.07)], 5, "etoffe", crin, bouts=(True, True))
    s.tube([(0, 1.36, 1.66, 0.25), (0, 1.5, 1.74, 0.23)], 8, "etoffe", t.un("cuir"), bouts=(True, True))
    for z, cote, pli in ((1.45, -1, 0.0), (1.45, 1, 0.08), (0.42, -1, 0.06), (0.42, 1, -0.04)):
        x = cote * 0.15
        s.tube([(x, 1.15, z, 0.09), (x, 0.62, z + pli, 0.06), (x, 0.12, z + pli * 0.5, 0.045)], 6, "etoffe", robe[1], bouts=(False, False))
        s.tube([(x, 0.13, z + pli * 0.5, 0.06), (x, 0.0, z + pli * 0.5 + 0.02, 0.065)], 6, "etoffe", crin, bouts=(False, True))
    s.tube([(0, 1.3, 0.08, 0.06), (0, 1.0, 0.0, 0.08), (0, 0.65, -0.05, 0.05)], 6, "etoffe", crin, bouts=(True, True))
    return s, {}


def abri_tram(e, t: Teintes):
    """Abri de tram (3 x 1,5 m, 2,7 m): quatre colonnes de fonte, toit de verre en pente vers le
    fond sur un cadre de fonte à crête, fond vitré à meneaux, banc dessous, horaires au flanc est.
    Ouvert au sud, vers la voie."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    for x in (-1.4, 1.4):
        for z in (-0.6, 0.6):
            haut = 2.62 if z > 0 else 2.38
            colonne(s, x, z, 0.0, haut, 0.05, 6, "metal", fonte[1], r1=0.04, dessus=fonte[0])
            boite(s, x - 0.09, x + 0.09, 0.0, 0.14, z - 0.09, z + 0.09, "metal", fonte[0], tremble=0.0)
    # Toit: cadre (deux longerons, deux traverses) et verre en pente (2,66 m devant, 2,42 au fond).
    pente = math.atan2(2.66 - 2.42, 1.5)
    toit = at(0.0, 2.55, 0.0, rx=pente)
    with s.groupe(toit):
        s.box(2.9, 0.035, 1.56, at(0, 0, 0), "vitre", t.un("verre"), tremble=0.0, sans="y-")
        for z in (-0.78, 0.78):
            s.box(2.96, 0.1, 0.07, at(0, 0.0, z), "metal", fonte[0], tremble=0.0, sans="")
        for x in (-1.45, -0.48, 0.48, 1.45):
            s.box(0.06, 0.07, 1.56, at(x, 0.0, 0), "metal", fonte[0], tremble=0.0, sans="y-")
        # Crête de fonte au bord avant: petits fers de lance.
        for k in range(13):
            x = -1.38 + k * 0.23
            s.morceau([(x - 0.04, 0.05, 0.78), (x + 0.04, 0.05, 0.78), (x, 0.17, 0.78)], [(0, 1, 2)], "metal", fonte[1], double=True)
        # Bandeau d'enseigne moutarde sous le bord avant.
        s.box(2.8, 0.16, 0.03, at(0, -0.12, 0.8), "metal", t.un("moutarde"), tremble=0.0, sans="y-")
    # Fond vitré: deux traverses et trois meneaux, verre entre.
    boite(s, -1.38, 1.38, 0.35, 2.3, -0.62, -0.6, "vitre", t.un("verre"), tremble=0.0, sans="y- y+")
    for y in (0.35, 2.3):
        boite(s, -1.4, 1.4, y - 0.03, y + 0.03, -0.64, -0.58, "metal", fonte[0], tremble=0.0, sans="y-")
    for x in (-0.47, 0.47):
        boite(s, x - 0.025, x + 0.025, 0.35, 2.3, -0.64, -0.58, "metal", fonte[0], tremble=0.0, sans="y- y+")
    # Banc contre le fond, pieds de fonte.
    boite(s, -1.1, 1.1, 0.42, 0.47, -0.55, -0.2, "bois", t.un("bois_lattes"), tremble=0.0)
    for x in (-0.95, 0.95):
        boite(s, x - 0.03, x + 0.03, 0.0, 0.42, -0.5, -0.25, "metal", fonte[0], tremble=0.0)
    # Horaires au flanc est: panneau crème cerclé, côté voie.
    boite(s, 1.36, 1.42, 1.0, 1.75, -0.35, 0.35, "metal", fonte[0], tremble=0.0, sans="y-")
    boite(s, 1.42, 1.44, 1.06, 1.69, -0.29, 0.29, "etoffe", t.un("creme"), tremble=0.0, sans="y- y+")
    return s, {}


def _caisse_tram(s: Atelier, t: Teintes, x0, x1, motrice: bool):
    """Une caisse de tram le long de x, de x0 à x1: châssis, panneaux bas vert Compagnie, filet
    moutarde, bandeau de vitres (`vitrage`: allumées la nuit) entre montants crème, bandeau
    d'enseigne, toit bombé et lanterneau, plates-formes aux bouts, bogies."""
    vert = t.tons("compagnie")
    creme = t.un("creme")
    fer = t.tons("fer")
    l = x1 - x0
    w = 1.1
    boite(s, x0 + 0.3, x1 - 0.3, 0.34, 0.6, -w + 0.12, w - 0.12, "metal", t.un("compagnie_bas"), tremble=0.0)
    boite(s, x0, x1, 0.6, 1.38, -w, w, "bois", vert[0], tremble=0.002)
    boite(s, x0 - 0.01, x1 + 0.01, 1.38, 1.46, -w - 0.01, w + 0.01, "metal", t.un("moutarde"), tremble=0.0, sans="y-")
    boite(s, x0 + 0.04, x1 - 0.04, 1.46, 2.34, -w + 0.04, w - 0.04, "vitrage", t.un("glace"), tremble=0.0, sans="y- y+")
    n = max(3, int(round((l - 1.2) / 0.9)))
    for k in range(n + 1):
        x = x0 + 0.6 + (l - 1.2) * k / n
        for z in (-w, w):
            boite(s, x - 0.05, x + 0.05, 1.46, 2.34, z - 0.02, z + 0.02, "bois", creme, tremble=0.0, sans="y- y+")
    for x in (x0, x1):
        for z in (-0.62, 0.0, 0.62):
            boite(s, x - 0.02, x + 0.02, 1.46, 2.34, z - 0.06, z + 0.06, "bois", creme, tremble=0.0, sans="y- y+")
    boite(s, x0 - 0.01, x1 + 0.01, 2.34, 2.6, -w - 0.01, w + 0.01, "bois", creme, tremble=0.0, sans="y-")
    profil = [(-w - 0.08, 2.6), (-0.7, 2.76), (0.0, 2.82), (0.7, 2.76), (w + 0.08, 2.6)]
    v = [(x, y, z) for x in (x0 - 0.12, x1 + 0.12) for z, y in profil]
    m = len(profil)
    faces = [(i, i + 1, m + i + 1, m + i) for i in range(m - 1)] + [tuple(range(m)), tuple(range(m, 2 * m))]
    s.morceau(v, faces, "metal", t.un("toit_tram"), coeur=((x0 + x1) / 2, 2.5, 0.0))
    boite(s, x0 + 1.0, x1 - 1.0, 2.8, 3.0, -0.45, 0.45, "metal", t.un("toit_tram"), tremble=0.0, sans="y-")
    boite(s, x0 + 1.02, x1 - 1.02, 2.84, 2.96, -0.46, 0.46, "vitrage", t.un("glace"), tremble=0.0, sans="y- y+")
    # Bogies: châssis sombre et roues vues du flanc.
    for xb in (x0 + 1.6, x1 - 1.6):
        boite(s, xb - 0.9, xb + 0.9, 0.18, 0.36, -0.82, 0.82, "metal", fer[0], tremble=0.0)
        for dx in (-0.55, 0.55):
            for z in (-0.78, 0.78):
                s.tube([(xb + dx, 0.36, z - 0.03 * np.sign(z), 0.34), (xb + dx, 0.36, z + 0.03 * np.sign(z), 0.34)], 10, "metal", fer[1], bouts=(False, True))
    if motrice:
        # Phare au bout ouest, perche au toit, inclinée vers l'arrière (est), roulette au bout.
        boite(s, x0 - 0.06, x0, 1.0, 1.2, -0.12, 0.12, "flamme", t.un("verre_lampe"), tremble=0.0)
        boite(s, x0 + l * 0.55 - 0.3, x0 + l * 0.55 + 0.3, 3.0, 3.12, -0.3, 0.3, "metal", fer[0], tremble=0.0)
        barre(s, (x0 + l * 0.55, 3.1, 0.0), (x0 + l * 0.55 + 3.4, 5.4, 0.0), 0.03, 5, "metal", fer[0], bouts=(False, True))
        s.tube([(x0 + l * 0.55 + 3.4, 5.42, -0.04, 0.07), (x0 + l * 0.55 + 3.4, 5.42, 0.04, 0.07)], 8, "metal", fer[1], bouts=(True, True))


def tram(e, t: Teintes):
    """Une caisse de tram à l'arrêt (7,8 m), motrice ou remorque (`motrice` de l'entrée). Deux
    fiches posées bout à bout sur la voie font la rame: la motrice à l'ouest de sa remorque (son
    phare au bout ouest, sa perche penchée vers l'est). Statique."""
    s = Atelier(e["graine"])
    _caisse_tram(s, t, -3.9, 3.9, bool(e.get("motrice", False)))
    return s, {}


def banc_ville(e, t: Teintes):
    """Banc de ville (1,9 m): deux pieds de fonte en S (accoudoir, pied avant, pied arrière qui
    monte en jambe de dossier), cinq lattes d'assise et trois de dossier, penchées en arrière."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    lattes = t.tons("bois_lattes")
    for x in (-0.82, 0.82):
        barre(s, (x, 0.0, 0.22), (x, 0.43, 0.18), 0.03, 5, "metal", fonte[0], bouts=(False, True))
        s.tube([(x, 0.0, -0.24, 0.03), (x, 0.42, -0.18, 0.03), (x, 0.85, -0.3, 0.026)], 5, "metal", fonte[0], bouts=(False, True))
        boite(s, x - 0.03, x + 0.03, 0.4, 0.44, -0.22, 0.24, "metal", fonte[1], tremble=0.0)
        s.tube([(x, 0.44, 0.24, 0.022), (x, 0.66, 0.2, 0.024), (x, 0.66, -0.12, 0.024), (x, 0.6, -0.2, 0.022)], 5, "metal", fonte[1], bouts=(True, True))
    for k in range(5):
        z = 0.19 - k * 0.09
        boite(s, -0.95, 0.95, 0.44, 0.47, z - 0.038, z + 0.038, "bois", lattes[k % 2], tremble=0.0)
    for k in range(3):
        # Lattes du dossier posées devant les jambes de fonte (qui reculent de 28 cm par mètre),
        # penchées comme elles.
        y = 0.56 + k * 0.11
        z = -0.18 - (y - 0.42) * 0.28 + 0.03
        boite(s, -0.95, 0.95, y - 0.045, y + 0.045, z - 0.015, z + 0.015, "bois", lattes[(k + 1) % 2], tremble=0.0, sans="", rx=-0.27)
    return s, {"seat": {"height": float(e["assise"]["hauteur"]), "front": float(e["assise"]["avant"])}}


def fontaine(e, t: Teintes):
    """Fontaine à boire (2,6 m), forme du studio: degré et vasque octogonale de pierre, eau au
    fond, colonne de fonte à bagues, quatre becs en diagonale et leurs gobelets pendus à une
    chaînette, lanterne à quatre côtes coiffée d'un petit dôme et d'une pomme de pin."""
    s = Atelier(e["graine"])
    pierre = t.tons("pierre")
    fonte = t.tons("fonte")
    revolution(s, [(0.0, 0.9), (0.12, 0.9), (0.12, 0.82)], 8, "pierre", [pierre[0], pierre[1]], haut=pierre[1])
    revolution(s, [(0.12, 0.78), (0.52, 0.78), (0.56, 0.84), (0.6, 0.84), (0.6, 0.74)], 8, "pierre", [pierre[1], pierre[0]], haut=None)
    revolution(s, [(0.48, 0.74), (0.5, 0.74)], 8, "vitre", [t.un("eau")], haut=t.un("eau"))
    revolution(s, [(0.5, 0.2), (0.7, 0.14), (1.7, 0.1), (1.86, 0.17)], 8, "metal", [fonte[0], fonte[1]], haut=fonte[0])
    for y in (0.95, 1.35):
        revolution(s, [(y, 0.125), (y + 0.06, 0.125)], 8, "metal", [fonte[1]])
    for k in range(4):
        a = math.pi / 4 + k * math.pi / 2
        cx, cz = math.cos(a), math.sin(a)
        barre(s, (cx * 0.1, 1.12, cz * 0.1), (cx * 0.3, 1.06, cz * 0.3), 0.022, 5, "metal", fonte[1], bouts=(False, True))
        barre(s, (cx * 0.14, 1.2, cz * 0.14), (cx * 0.2, 0.9, cz * 0.2), 0.006, 3, "metal", t.un("fer"), bouts=(False, False))
        s.tube([(cx * 0.2, 0.82, cz * 0.2, 0.03), (cx * 0.2, 0.9, cz * 0.2, 0.038)], 6, "metal", t.un("fer"), bouts=(True, False))
    for k in range(4):
        a = k * math.pi / 2
        cx, cz = math.cos(a), math.sin(a)
        s.tube([(cx * 0.13, 1.86, cz * 0.13, 0.025), (cx * 0.2, 2.1, cz * 0.2, 0.022), (cx * 0.1, 2.3, cz * 0.1, 0.02)], 4, "metal", fonte[1], bouts=(False, True))
    revolution(s, [(1.86, 0.06), (2.3, 0.05)], 6, "flamme", [t.un("verre_lampe")])
    revolution(s, [(2.28, 0.24), (2.34, 0.24), (2.44, 0.17), (2.5, 0.06)], 8, "metal", [fonte[0]], haut=fonte[0])
    s.galet(0.05, 0.08, 0.05, at(0, 2.55, 0), "metal", t.un("fonte_claire"), graine=e["graine"], points=10, pose=0.1)
    return s, {}


def grille_arbre(e, t: Teintes):
    """Grille d'arbre en fonte (1,6 m de côté, 3 cm au-dessus du pavé): un fond de terre sombre,
    le cadre, la couronne octogonale autour du tronc et huit rayons. Les barres n'ont que leur
    dessus et leurs flancs (la caméra ne voit pas sous 3 cm)."""
    s = Atelier(e["graine"])
    fonte = t.un("fonte", 0)
    boite(s, -0.78, 0.78, 0.0, 0.012, -0.78, 0.78, "terre", t.un("crin"), tremble=0.0, sans="y- x- x+ z- z+")
    for x0, x1, z0, z1 in ((-0.8, 0.8, -0.8, -0.72), (-0.8, 0.8, 0.72, 0.8), (-0.8, -0.72, -0.72, 0.72), (0.72, 0.8, -0.72, 0.72)):
        boite(s, x0, x1, 0.0, 0.03, z0, z1, "metal", fonte, tremble=0.0, sans="y-")
    for k in range(8):
        a = k * math.pi / 4
        ca, sa = math.cos(a), math.sin(a)
        r0, r1 = 0.36, 0.74 / max(abs(ca), abs(sa))
        mid = (r0 + r1) / 2
        s.box(r1 - r0, 0.016, 0.05, at(ca * mid, 0.02, sa * mid, ry=-a), "metal", fonte, tremble=0.0, sans="y- x- x+")
    v, faces = [], []
    for k in range(8):
        a = k * math.pi / 4 + math.pi / 8
        for r in (0.3, 0.38):
            v.append((math.cos(a) * r, 0.03, math.sin(a) * r))
    for k in range(8):
        j = (k + 1) % 8
        faces.append((2 * k, 2 * j, 2 * j + 1, 2 * k + 1))
    s.morceau(v, faces, "metal", fonte, garde=False, coeur=(0, -1.0, 0))
    return s, {}


def bouche_egout(e, t: Teintes):
    """Bouche d'égout: avaloir de pierre au nu de la bordure (nord), sa fente sombre tournée vers
    la chaussée (sud), et la grille de fonte au fil d'eau devant."""
    s = Atelier(e["graine"])
    boite(s, -0.45, 0.45, 0.0, 0.16, -0.5, -0.3, "pierre", t.un("pierre", 1), tremble=0.0, sans="y-")
    boite(s, -0.32, 0.32, 0.03, 0.08, -0.3, -0.29, "metal", t.un("crin"), tremble=0.0, sans="y- y+ x- x+ z-")
    boite(s, -0.3, 0.3, 0.0, 0.015, -0.29, 0.08, "metal", t.un("fer", 0), tremble=0.0, sans="y- x- x+ z-")
    for k in range(5):
        x = -0.24 + k * 0.12
        boite(s, x - 0.015, x + 0.015, 0.015, 0.02, -0.27, 0.06, "metal", t.un("crin"), tremble=0.0, sans="y- x- x+ z- z+")
    return s, {}


def boite_jaune(e, t: Teintes):
    """Boîte aux lettres jaune sur pied (1,45 m): pied de fonte évasé, caisse jaune à toit en
    demi-rond, fente sombre et plaque des levées sur la face (sud)."""
    s = Atelier(e["graine"])
    jaune = t.tons("jaune_poste")
    revolution(s, [(0.0, 0.11), (0.06, 0.11), (0.14, 0.06), (0.92, 0.045), (0.95, 0.07)], 8, "metal", [t.un("fonte", 0)], haut=t.un("fonte", 0))
    boite(s, -0.21, 0.21, 0.95, 1.32, -0.13, 0.13, "metal", jaune[0], tremble=0.0)
    s.tube([(-0.21, 1.32, 0, 0.13), (0.21, 1.32, 0, 0.13)], 10, "metal", jaune[1], bouts=(True, True))
    boite(s, -0.13, 0.13, 1.26, 1.29, 0.13, 0.135, "metal", t.un("crin"), tremble=0.0, sans="y- y+ x- x+ z-")
    boite(s, -0.1, 0.1, 1.04, 1.16, 0.13, 0.136, "etoffe", t.un("creme"), tremble=0.0, sans="y- z-")
    return s, {}


def _pigeon(s: Atelier, t: Teintes, x, z, cap, picore: bool):
    """Pigeon posé, immobile, aux teintes du troupeau que le moteur fait accourir, un peu plus
    dodu: son trait noir mange les formes fines. `cap` 0: bec au sud; `picore`: tête basse."""
    with s.groupe(at(x, 0.0, z, ry=cap, echelle=1.15)):
        boite(s, -0.045, 0.045, 0.0, 0.08, -0.015, 0.015, "etoffe", t.un("patte_pigeon"), tremble=0.0, sans="y- y+")
        s.tube([(0, 0.13, -0.19, 0.012), (0, 0.15, -0.04, 0.11), (0, 0.18, 0.08, 0.075)], 6, "etoffe", t.un("pigeon"), bouts=(False, True))
        for cote in (-1, 1):
            s.octa(0.025, 0.05, 0.11, at(cote * 0.095, 0.17, -0.05), "etoffe", t.un("pigeon_aile"))
        # Cou et tête d'un seul tenant: aucun trait ne les sépare.
        y, z_tete = (0.11, 0.21) if picore else (0.32, 0.13)
        milieu = ((0.18 + y) / 2, (0.07 + z_tete) / 2)
        s.tube([(0, 0.18, 0.06, 0.065), (0, milieu[0], milieu[1], 0.042), (0, y, z_tete, 0.062), (0, y - 0.005, z_tete + 0.06, 0.03)], 6, "etoffe", t.un("pigeon_tete"), bouts=(False, True))
        bec = (y - 0.06, z_tete + 0.11) if picore else (y - 0.015, z_tete + 0.13)
        s.tube([(0, y - 0.01, z_tete + 0.055, 0.025), (0, bec[0], bec[1], 0.0)], 4, "etoffe", t.un("patte_pigeon"), bouts=(False, False))


def coin_pigeons(e, t: Teintes):
    """Le coin des pigeons: miettes et fientes à fleur du pavé, trois pigeons posés. Rien qui
    arrête le pas: on marche au travers."""
    s = Atelier(e["graine"])
    hasard = np.random.default_rng(int(e["graine"]))

    def semis(nombre, rayon):
        for _ in range(nombre):
            a, r = hasard.uniform(0, 2 * math.pi), rayon * math.sqrt(hasard.uniform(0, 1))
            yield r * math.cos(a), r * math.sin(a), hasard.uniform(0, math.pi)

    # Fientes: pastilles claires, plates. Miettes: petits grains de pain plus serrés au milieu.
    for k, (x, z, a) in enumerate(semis(6, 0.85)):
        s.octa(0.065 + 0.02 * (k % 3), 0.004, 0.045 + 0.015 * (k % 2), at(x, 0.006, z, ry=a), "etoffe", t.un("fiente", k))
    for k, (x, z, a) in enumerate(semis(8, 0.55)):
        s.octa(0.045, 0.028, 0.035, at(x, 0.016, z, ry=a), "etoffe", t.un("miette", k))
    _pigeon(s, t, -0.45, -0.15, 1.3, False)
    _pigeon(s, t, 0.4, -0.4, 0.6, False)
    _pigeon(s, t, 0.25, 0.4, -2.0, True)
    return s, {}


def banc_gare(e, t: Teintes):
    """Banc de quai de gare (2 m), plus long et plus haut de dossier que le banc de ville: trois
    flasques de fonte, larges planches, et la plaque émaillée de la Compagnie en haut du dossier."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    lattes = t.tons("bois_lattes")
    for x in (-0.98, 0.0, 0.98):
        barre(s, (x, 0.0, 0.2), (x, 0.43, 0.18), 0.035, 5, "metal", fonte[0], bouts=(False, True))
        s.tube([(x, 0.0, -0.26, 0.035), (x, 0.42, -0.18, 0.035), (x, 1.04, -0.34, 0.03)], 5, "metal", fonte[0], bouts=(False, True))
        boite(s, x - 0.035, x + 0.035, 0.39, 0.44, -0.22, 0.23, "metal", fonte[1], tremble=0.0)
        if x:
            s.tube([(x, 0.44, 0.22, 0.026), (x, 0.66, 0.18, 0.03), (x, 0.66, -0.2, 0.03)], 5, "metal", fonte[1], bouts=(True, True))
    for k in range(3):
        z = 0.15 - k * 0.14
        boite(s, -1.01, 1.01, 0.44, 0.475, z - 0.062, z + 0.062, "bois", lattes[k % 2], tremble=0.0)
    for k in range(2):
        y = 0.62 + k * 0.2
        z = -0.18 - (y - 0.42) * 0.26 + 0.035
        boite(s, -1.01, 1.01, y - 0.075, y + 0.075, z - 0.018, z + 0.018, "bois", lattes[(k + 1) % 2], tremble=0.0, sans="", rx=-0.25)
    boite(s, -0.4, 0.4, 0.93, 1.1, -0.34, -0.3, "metal", t.un("compagnie", 1), tremble=0.0, sans="")
    boite(s, -0.32, 0.32, 0.98, 1.05, -0.3, -0.292, "etoffe", t.un("creme"), tremble=0.0, sans="y- z-")
    return s, {"seat": {"height": float(e["assise"]["hauteur"]), "front": float(e["assise"]["avant"])}}


def charrette_quatre_saisons(e, t: Teintes):
    """Charrette à bras de la marchande des quatre-saisons: plateau sur deux grandes roues,
    brancards à l'est, quatre cagettes pleines et un petit auvent rayé au fond (nord), qui ne cache
    pas la marchandise."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_lattes")
    sombre = t.un("bois_sombre")
    boite(s, -0.82, 0.58, 0.55, 0.66, -0.38, 0.38, "bois", bois[0], tremble=0.002, sans="")
    for z in (-0.44, 0.44):
        with s.groupe(at(-0.18, 0.0, 0.0, ry=-math.pi / 2)):
            _roue(s, z, 0.34, 0.0, 0.33, 0.06, t)
    for z in (-0.3, 0.3):
        barre(s, (0.56, 0.6, z), (0.98, 0.74, z), 0.028, 5, "bois", sombre)
    for z in (-0.3, 0.3):
        barre(s, (0.46, 0.0, z), (0.46, 0.56, z), 0.03, 5, "bois", sombre, bouts=(False, False))
    # Cagettes: pommes, choux, carottes et courges, chacune sa teinte franche.
    hasard = np.random.default_rng(int(e["graine"]))
    for k, (nom, gros) in enumerate((("pomme", 0.07), ("chou", 0.11), ("carotte", 0.065), ("courge", 0.1))):
        x = -0.65 + k * 0.345
        boite(s, x - 0.16, x + 0.16, 0.66, 0.75, -0.3, 0.33, "bois", bois[(k + 1) % 2], tremble=0.0, dessus=sombre)
        rangs = 3 if gros < 0.09 else 2
        for i in range(2):
            for j in range(rangs):
                px = x - 0.07 + 0.14 * i + hasard.uniform(-0.012, 0.012)
                pz = -0.2 + 0.43 * j / (rangs - 1) + hasard.uniform(-0.015, 0.015)
                s.octa(gros, gros * 0.85, gros, at(px, 0.77 + gros * 0.3, pz, ry=hasard.uniform(0, 1.5)), "fruit", t.un(nom, i + j))
    for x in (-0.8, 0.52):
        barre(s, (x, 0.64, -0.36), (x, 1.62, -0.42), 0.022, 5, "bois", sombre, bouts=(False, True))
    for k in range(6):
        x = -0.86 + k * 0.24
        ton = t.un("rouge_store") if k % 2 == 0 else t.un("creme")
        boite(s, x, x + 0.24, 1.6, 1.63, -0.52, -0.2, "etoffe", ton, tremble=0.0, sans="", rx=0.35)
    return s, {}


def manchette_kiosque(e, t: Teintes):
    """Présentoir de la manchette: chevalet de fonte, affiche crème au titre du jour (bandeau
    rouge du journal, trois lignes noires, une photo) et la pile des journaux au pied."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    encre = t.un("ardoise")
    creme = t.un("creme")
    for x in (-0.34, 0.34):
        barre(s, (x, 0.0, -0.3), (x, 1.12, -0.06), 0.028, 5, "metal", fonte[0], bouts=(False, True))
    # Tout ce qui est sur l'affiche penche avec elle: repère au bas du panneau.
    with s.groupe(at(0.0, 0.3, 0.1, rx=-0.24)):
        boite(s, -0.38, 0.38, 0.0, 0.9, -0.05, 0.0, "metal", fonte[1], tremble=0.0, sans="")
        boite(s, -0.33, 0.33, 0.05, 0.85, 0.0, 0.012, "etoffe", creme, tremble=0.0, sans="z-")
        boite(s, -0.29, 0.29, 0.68, 0.81, 0.012, 0.022, "etoffe", t.un("rouge_store"), tremble=0.0, sans="z-")
        for k, demi in enumerate((0.28, 0.28, 0.2)):
            y = 0.58 - k * 0.12
            boite(s, -0.28, -0.28 + 2 * demi, y - 0.032, y + 0.032, 0.012, 0.022, "etoffe", encre, tremble=0.0, sans="z-")
        boite(s, -0.28, 0.02, 0.09, 0.23, 0.012, 0.022, "etoffe", t.un("glace"), tremble=0.0, sans="z-")
    for k in range(4):
        y = k * 0.04
        boite(s, -0.2, 0.2, y, y + 0.035, 0.12, 0.4, "etoffe", creme, tremble=0.0, ry=0.06 * (k % 3 - 1))
    boite(s, -0.16, 0.16, 0.156, 0.162, 0.3, 0.36, "etoffe", encre, tremble=0.0, ry=0.06)
    boite(s, -0.14, 0.14, 0.156, 0.162, 0.17, 0.25, "etoffe", t.un("rouge_store"), tremble=0.0, ry=0.06)
    return s, {}


def chariot_bagages(e, t: Teintes):
    """Chariot à bagages de la consigne: plateau de lattes sur deux roues, ridelle au fond (ouest),
    timon posé à l'est, deux malles sanglées."""
    s = Atelier(e["graine"])
    lattes = t.tons("bois_lattes")
    fer = t.tons("fer")
    boite(s, -0.82, 0.42, 0.42, 0.52, -0.36, 0.36, "bois", lattes[0], tremble=0.002, sans="")
    for z in (-0.42, 0.42):
        with s.groupe(at(-0.2, 0.0, 0.0, ry=-math.pi / 2)):
            _roue(s, z, 0.27, 0.0, 0.26, 0.06, t)
    for z in (-0.3, 0.3):
        barre(s, (-0.8, 0.5, z), (-0.8, 1.05, z), 0.028, 5, "metal", fer[0], bouts=(False, True))
    barre(s, (-0.8, 1.0, -0.3), (-0.8, 1.0, 0.3), 0.028, 5, "metal", fer[0])
    barre(s, (0.4, 0.46, 0.0), (0.92, 0.1, 0.0), 0.03, 5, "metal", fer[0], bouts=(False, True))
    barre(s, (0.92, 0.1, -0.22), (0.92, 0.1, 0.22), 0.028, 5, "metal", fer[1])
    boite(s, 0.3, 0.4, 0.0, 0.42, -0.04, 0.04, "metal", fer[0], tremble=0.0)
    for x0, x1, y0, y1, dz, ton, ry in ((-0.72, 0.22, 0.52, 0.86, 0.29, t.un("cuir"), 0.04), (-0.55, 0.08, 0.86, 1.12, 0.22, t.un("compagnie", 1), -0.09)):
        boite(s, x0, x1, y0, y1, -dz, dz, "etoffe", ton, tremble=0.003, ry=ry)
        for x in (x0 + 0.16, x1 - 0.16):
            boite(s, x - 0.035, x + 0.035, y0, y1 + 0.008, -dz - 0.008, dz + 0.008, "etoffe", t.un("moutarde"), tremble=0.0, ry=ry)
    return s, {}


# Lettres en bâtons (rectangles x0, y0, x1, y1 dans un carré unité): juste celles des enseignes.
LETTRES = {
    "C": [(0, 0, 0.3, 1), (0.3, 0.78, 1, 1), (0.3, 0, 1, 0.22)],
    "O": [(0, 0, 0.3, 1), (0.7, 0, 1, 1), (0.3, 0.78, 0.7, 1), (0.3, 0, 0.7, 0.22)],
    "N": [(0, 0, 0.28, 1), (0.72, 0, 1, 1), (0.28, 0.56, 0.5, 0.88), (0.5, 0.24, 0.72, 0.56)],
    "S": [(0, 0.78, 1, 1), (0, 0.39, 1, 0.61), (0, 0, 1, 0.22), (0, 0.61, 0.3, 0.78), (0.7, 0.22, 1, 0.39)],
    "I": [(0.34, 0, 0.66, 1)],
    "G": [(0, 0, 0.3, 1), (0.3, 0.78, 1, 1), (0.3, 0, 1, 0.22), (0.7, 0.22, 1, 0.55), (0.5, 0.4, 0.7, 0.55)],
    "E": [(0, 0, 0.3, 1), (0.3, 0.78, 1, 1), (0.3, 0.4, 0.85, 0.61), (0.3, 0, 1, 0.22)],
}


def _mot(s: Atelier, mot, largeur, haut, pas, z, mat, couleur):
    """Mot centré sur x, au nu de `z`; chaque lettre d'un seul morceau (aucun trait dedans)."""
    x = -(len(mot) * largeur + (len(mot) - 1) * pas) / 2
    for lettre in mot:
        sommets, faces = [], []
        for x0, y0, x1, y1 in LETTRES[lettre]:
            n = len(sommets)
            a, b = x + x0 * largeur, x + x1 * largeur
            c, d = (y0 - 0.5) * haut, (y1 - 0.5) * haut
            sommets += [(a, c, z), (b, c, z), (b, d, z), (a, d, z)]
            faces.append((n, n + 1, n + 2, n + 3))
        s.morceau(sommets, faces, mat, couleur, garde=False, coeur=(x + largeur / 2, 0.0, z - 1.0))
        x += largeur + pas


def enseigne_consigne(e, t: Teintes):
    """Enseigne « CONSIGNE » sur deux pieds de fonte: panneau vert à lettres crème, penché vers
    le ciel pour se lire sous la caméra."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    for x in (-0.88, 0.88):
        barre(s, (x, 0.0, -0.06), (x, 2.12, -0.06), 0.04, 6, "metal", fonte[0], bouts=(False, True))
        s.octa(0.07, 0.08, 0.07, at(x, 2.18, -0.06), "metal", t.un("moutarde"))
    with s.groupe(at(0.0, 1.82, 0.02, rx=-0.38)):
        boite(s, -0.95, 0.95, -0.27, 0.27, -0.05, 0.0, "metal", fonte[1], tremble=0.0, sans="")
        _mot(s, "CONSIGNE", 0.17, 0.34, 0.052, 0.006, "etoffe", t.un("creme"))
    return s, {}


def butoir(e, t: Teintes):
    """Butoir de fin de voie: deux montants de rail et leurs jambes de force en arrière (nord),
    traverse rouge à deux tampons face à la voie (sud)."""
    s = Atelier(e["graine"])
    fer = t.tons("fer")
    for x in (-0.7, 0.7):
        boite(s, x - 0.06, x + 0.06, 0.0, 0.9, -0.02, 0.1, "metal", fer[1], tremble=0.0)
        barre(s, (x, 0.75, 0.0), (x, 0.02, -0.42), 0.05, 5, "metal", fer[0], bouts=(False, True))
        boite(s, x - 0.05, x + 0.05, 0.0, 0.07, -0.48, 0.44, "metal", fer[0], tremble=0.0)
    boite(s, -0.98, 0.98, 0.66, 0.94, 0.1, 0.28, "bois", t.un("rouge_store"), tremble=0.002, sans="")
    for x in (-0.55, 0.55):
        barre(s, (x, 0.8, 0.28), (x, 0.8, 0.38), 0.05, 6, "metal", fer[1], bouts=(False, False))
        s.tube([(x, 0.8, 0.38, 0.14), (x, 0.8, 0.43, 0.13)], 8, "metal", fer[0], bouts=(True, True))
    boite(s, -0.12, 0.12, 0.7, 0.9, 0.28, 0.292, "etoffe", t.un("creme"), tremble=0.0, sans="y- z-")
    return s, {}


def bidon_huile(e, t: Teintes):
    """Bidon d'huile des essieux: fût à bande moutarde, bec et anse, la burette à son pied et la
    tache qu'ils laissent."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    fer = t.tons("fer")
    s.tube([(0.22, 0.004, 0.14, 0.2), (0.22, 0.008, 0.14, 0.0)], 9, "etoffe", t.un("tache"), bouts=(False, False))
    revolution(s, [(0.0, 0.2), (0.22, 0.21)], 10, "metal", [fonte[1]])
    revolution(s, [(0.22, 0.215), (0.34, 0.215)], 10, "metal", [t.un("moutarde")])
    revolution(s, [(0.34, 0.21), (0.52, 0.2), (0.6, 0.09), (0.66, 0.07)], 10, "metal", [fonte[1]], haut=fer[0])
    barre(s, (-0.13, 0.52, 0.0), (-0.3, 0.7, 0.0), 0.028, 5, "metal", fer[1], bouts=(False, True))
    s.tube([(0.1, 0.55, 0, 0.018), (0.17, 0.68, 0, 0.018), (0.06, 0.72, 0, 0.018)], 4, "metal", fer[0], bouts=(True, True))
    s.tube([(0.26, 0.0, 0.2, 0.09), (0.26, 0.13, 0.2, 0.07), (0.26, 0.17, 0.2, 0.02)], 8, "metal", t.un("rouge_store"), bouts=(False, True))
    barre(s, (0.28, 0.14, 0.2), (0.4, 0.3, 0.26), 0.012, 4, "metal", fer[1], bouts=(False, False))
    return s, {}


def cales_roue(e, t: Teintes):
    """Paire de cales de roue: deux coins moutarde à poignée, reliés par leur chaîne."""
    s = Atelier(e["graine"])
    fer = t.tons("fer")
    for x, ry in ((-0.24, 0.25), (0.24, math.pi - 0.2)):
        with s.groupe(at(x, 0.0, 0.0, ry=ry)):
            v = [(-0.17, 0, -0.11), (0.17, 0, -0.11), (-0.17, 0.2, -0.11), (-0.17, 0, 0.11), (0.17, 0, 0.11), (-0.17, 0.2, 0.11)]
            f = [(0, 1, 2), (3, 4, 5), (1, 4, 5, 2), (0, 3, 5, 2)]
            s.morceau(v, f, "bois", t.un("moutarde"), coeur=(-0.06, 0.06, 0.0))
            barre(s, (-0.17, 0.12, 0.0), (-0.3, 0.13, 0.0), 0.022, 5, "metal", fer[0], bouts=(False, True))
    s.tube([(-0.3, 0.05, 0.08, 0.014), (-0.05, 0.015, 0.3, 0.014), (0.28, 0.05, 0.14, 0.014)], 4, "metal", fer[1], bouts=(False, False))
    return s, {}


def pile_traverses(e, t: Teintes):
    """Pile de traverses neuves en trois lits, bouts inégaux, à attendre le prochain chantier."""
    s = Atelier(e["graine"])
    tons = t.tons("traverse")
    hasard = np.random.default_rng(int(e["graine"]))
    y = 0.0
    for lit, nombre in enumerate((4, 3, 2)):
        for k in range(nombre):
            z = (k - (nombre - 1) / 2) * 0.31
            x = hasard.uniform(-0.09, 0.09)
            boite(s, x - 1.3, x + 1.3, y, y + 0.17, z - 0.135, z + 0.135, "bois", tons[(k + lit) % 2], tremble=0.004, dessus=tons[2])
        if lit < 2:
            for x in (-0.85, 0.85):
                boite(s, x - 0.05, x + 0.05, y + 0.17, y + 0.22, -0.3, 0.3, "bois", tons[0], tremble=0.0)
        y += 0.22
    return s, {}


def etabli_depot(e, t: Teintes):
    """Établi sorti de l'atelier du dépôt: plateau épais, étau, sabot de frein à redresser, clé,
    masse et caisse à outils. Un décor: personne d'autre que le dépôt n'y travaille."""
    s = Atelier(e["graine"])
    lattes = t.tons("bois_lattes")
    sombre = t.un("bois_sombre")
    fer = t.tons("fer")
    boite(s, -0.92, 0.92, 0.76, 0.88, -0.36, 0.36, "bois", lattes[0], tremble=0.002, sans="")
    for x in (-0.82, 0.82):
        for z in (-0.27, 0.27):
            boite(s, x - 0.05, x + 0.05, 0.0, 0.76, z - 0.05, z + 0.05, "bois", sombre, tremble=0.0)
    boite(s, -0.82, 0.82, 0.22, 0.28, -0.28, 0.28, "bois", lattes[1], tremble=0.0, sans="")
    # Étau au bout ouest, mâchoires et vis.
    for z in (0.2, 0.34):
        boite(s, -0.84, -0.66, 0.88, 1.08, z - 0.04, z + 0.04, "metal", fer[1], tremble=0.0)
    barre(s, (-0.75, 0.96, 0.34), (-0.75, 0.96, 0.46), 0.022, 5, "metal", fer[0])
    barre(s, (-0.75, 0.88, 0.45), (-0.75, 1.04, 0.45), 0.016, 4, "metal", fer[0])
    # Sabot de frein, clé à molette, masse.
    s.tube([(-0.36, 0.92, -0.04, 0.05), (-0.22, 0.92, 0.09, 0.06), (-0.04, 0.92, 0.1, 0.05)], 5, "metal", t.un("rouille"), bouts=(True, True))
    barre(s, (0.06, 0.9, 0.22), (0.36, 0.9, -0.02), 0.022, 4, "metal", fer[1])
    s.octa(0.07, 0.025, 0.07, at(0.38, 0.9, -0.035), "metal", fer[1])
    barre(s, (0.06, 0.92, -0.2), (0.34, 0.92, -0.24), 0.022, 4, "bois", sombre)
    boite(s, 0.32, 0.43, 0.88, 0.98, -0.31, -0.17, "metal", fer[0], tremble=0.0)
    boite(s, 0.52, 0.86, 0.88, 1.06, -0.2, 0.14, "metal", t.un("rouge_store"), tremble=0.0)
    barre(s, (0.56, 1.11, -0.03), (0.82, 1.11, -0.03), 0.02, 4, "metal", fer[0])
    return s, {}


def guichet(e, t: Teintes):
    """Guichet d'administration ou de gare (2 m): comptoir de bois à panneaux, tablette à 0,98 m,
    grilles de laiton sur les côtés et bandeau émaillé. Le milieu reste ouvert: on se parle, on
    pose une lampe ou des formulaires sur la tablette."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_lattes")
    sombre = t.un("bois_sombre")
    laiton = t.un("moutarde")
    boite(s, -0.95, 0.95, 0.0, 0.92, -0.4, 0.16, "bois", bois[1], tremble=0.002)
    boite(s, -0.96, 0.96, 0.0, 0.1, -0.41, 0.19, "bois", sombre, tremble=0.0)
    for x in (-0.62, 0.0, 0.62):
        boite(s, x - 0.24, x + 0.24, 0.22, 0.74, 0.16, 0.175, "bois", bois[0], tremble=0.0, sans="y- z-")
    boite(s, -0.98, 0.98, 0.92, 0.98, -0.43, 0.25, "bois", sombre, tremble=0.0, sans="")
    for x in (-0.93, -0.42, 0.42, 0.93):
        barre(s, (x, 0.98, 0.17), (x, 1.68, 0.17), 0.028, 5, "metal", t.un("fonte", 0), bouts=(False, False))
    for cote in (-1, 1):
        for k in range(3):
            x = cote * (0.55 + k * 0.125)
            barre(s, (x, 0.98, 0.17), (x, 1.6, 0.17), 0.015, 4, "metal", laiton, bouts=(False, False))
    boite(s, -0.97, 0.97, 1.6, 1.8, 0.13, 0.21, "metal", t.un("compagnie", 0), tremble=0.0, sans="")
    boite(s, -0.34, 0.34, 1.64, 1.76, 0.21, 0.218, "etoffe", t.un("creme"), tremble=0.0, sans="y- z-")
    boite(s, -0.24, 0.24, 1.685, 1.715, 0.218, 0.224, "etoffe", t.un("ardoise"), tremble=0.0, sans="y- z-")
    return s, {}


def _cadre(s: Atelier, t: Teintes, largeur, bas, haut, bois, fond):
    """Cadre accroché au mur nord de sa case (dos à z = -0,5). Rend de quoi dessiner sur sa
    feuille: `trait(x0, x1, y0, y1, teinte)`, x depuis le milieu, y depuis le sol."""
    boite(s, -largeur / 2, largeur / 2, bas, haut, -0.5, -0.455, "bois", bois, tremble=0.0, sans="")
    b = 0.055
    boite(s, -largeur / 2 + b, largeur / 2 - b, bas + b, haut - b, -0.455, -0.447, "etoffe", fond, tremble=0.0, sans="z-")
    rang = [0]

    def trait(x0, x1, y0, y1, teinte):
        # Chaque trait un peu devant le précédent: deux aplats au même nu clignoteraient.
        rang[0] += 1
        z = -0.447 + rang[0] * 0.0002
        s.morceau([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], "etoffe", teinte, garde=False, coeur=((x0 + x1) / 2, (y0 + y1) / 2, z - 1.0))

    return trait


def avis_mural(e, t: Teintes):
    """Avis encadré: bandeau rouge, lignes, et la flèche qui envoie vers l'escalier."""
    s = Atelier(e["graine"])
    encre, rouge = t.un("ardoise"), t.un("rouge_store")
    trait = _cadre(s, t, 0.66, 1.05, 1.93, t.un("bois_sombre"), t.un("creme"))
    trait(-0.24, 0.24, 1.7, 1.83, rouge)
    for k, fin in enumerate((0.22, 0.18, 0.22, 0.04)):
        y = 1.6 - k * 0.09
        trait(-0.23, fin, y - 0.02, y + 0.02, encre)
    trait(-0.2, 0.08, 1.17, 1.23, rouge)
    s.morceau([(0.08, 1.13, -0.444), (0.22, 1.2, -0.444), (0.08, 1.27, -0.444)], [(0, 1, 2)], "etoffe", rouge, garde=False, coeur=(0.1, 1.2, -1.0))
    return s, {}


def plan_etage(e, t: Teintes):
    """Plan d'étage encadré: le couloir, ses onze bureaux, et le mur trop épais après le 511."""
    s = Atelier(e["graine"])
    encre = t.un("ardoise")
    trait = _cadre(s, t, 1.04, 1.05, 1.85, t.un("bois_sombre"), t.un("creme"))
    trait(-0.3, 0.3, 1.7, 1.75, encre)
    trait(-0.44, 0.36, 1.4, 1.46, t.un("glace"))
    for k in range(6):
        x = -0.44 + k * 0.135
        trait(x, x + 0.11, 1.49, 1.63, t.un("moutarde"))
    for k in range(5):
        x = -0.44 + k * 0.135
        trait(x, x + 0.11, 1.23, 1.37, t.un("moutarde"))
    trait(0.37, 0.43, 1.2, 1.66, encre)
    trait(-0.44, -0.39, 1.14, 1.19, t.un("rouge_store"))
    return s, {}


def tableau_personnel(e, t: Teintes):
    """Tableau du personnel: planche à glissières, une fiche par service et son jeton de présence;
    la cinquième ligne est effacée."""
    s = Atelier(e["graine"])
    creme, encre = t.un("creme"), t.un("ardoise")
    trait = _cadre(s, t, 1.04, 0.9, 1.96, t.un("bois_lattes"), t.un("compagnie", 0))
    trait(-0.34, 0.34, 1.76, 1.86, creme)
    trait(-0.24, 0.24, 1.795, 1.825, encre)
    for k in range(5):
        y = 1.66 - k * 0.15
        efface = k == 2
        trait(-0.42, 0.24, y - 0.055, y + 0.055, t.un("glace") if efface else creme)
        if not efface:
            trait(-0.37, -0.37 + (0.5, 0.38, 0, 0.44, 0.32)[k], y - 0.015, y + 0.015, encre)
            trait(0.31, 0.41, y - 0.045, y + 0.045, t.un("moutarde") if k % 3 else t.un("rouge_store"))
    return s, {}


def reglement(e, t: Teintes):
    """Règlement sous verre: cadre doré, titre, articles serrés, cachet rouge et reflet."""
    s = Atelier(e["graine"])
    encre = t.un("ardoise")
    trait = _cadre(s, t, 0.62, 1.08, 1.94, t.un("moutarde"), t.un("creme"))
    trait(-0.2, 0.2, 1.76, 1.83, encre)
    for k, fin in enumerate((0.21, 0.16, 0.21, 0.19, 0.21, 0.08)):
        y = 1.68 - k * 0.075
        trait(-0.21, fin, y - 0.013, y + 0.013, encre)
    trait(0.08, 0.2, 1.17, 1.27, t.un("rouge_store"))
    s.morceau([(-0.24, 1.55, -0.443), (-0.15, 1.55, -0.443), (0.02, 1.88, -0.443), (-0.07, 1.88, -0.443)], [(0, 1, 2, 3)], "vitre", t.un("verre"), garde=False, coeur=(-0.1, 1.7, -1.0))
    return s, {}


def comptoir_brasserie(e, t: Teintes):
    """Zinc de brasserie, une case: caisson d'acajou à panneaux, dessus de zinc à bourrelet (1 m),
    barre de laiton où le client pose le pied (sud), pompe à deux becs tournés vers le serveur
    (nord) au-dessus de son égouttoir, deux bocks servis et la pile de soucoupes."""
    s = Atelier(e["graine"])
    acajou = t.tons("acajou")
    zinc = t.tons("zinc")
    laiton = t.tons("laiton")
    boite(s, -0.42, 0.42, 0.0, 0.1, -0.36, 0.1, "bois", t.un("bois_sombre"), tremble=0.0)
    boite(s, -0.45, 0.45, 0.1, 0.93, -0.4, 0.15, "bois", acajou[0], tremble=0.002)
    for x in (-0.215, 0.215):
        boite(s, x - 0.17, x + 0.17, 0.3, 0.82, 0.15, 0.168, "bois", acajou[1], tremble=0.0, sans="y- z-")
    for cote in (-1, 1):
        a, b = sorted((cote * 0.45, cote * 0.464))
        boite(s, a, b, 0.3, 0.82, -0.31, 0.06, "bois", acajou[1], tremble=0.0, sans="y-")
    # Dessus de zinc et son bourrelet, du côté où l'on s'accoude.
    boite(s, -0.48, 0.48, 0.93, 1.0, -0.45, 0.24, "metal", zinc[1], tremble=0.0, sans="", dessus=zinc[0])
    s.tube([(-0.485, 0.965, 0.245, 0.036), (0.485, 0.965, 0.245, 0.036)], 6, "metal", zinc[1], bouts=(True, True))
    # Repose-pieds: barre de laiton à 18 cm du sol, tenue au caisson par trois pattes.
    s.tube([(-0.46, 0.18, 0.34, 0.026), (0.46, 0.18, 0.34, 0.026)], 6, "metal", laiton[0], bouts=(True, True))
    for x in (-0.36, 0.0, 0.36):
        barre(s, (x, 0.24, 0.14), (x, 0.18, 0.34), 0.018, 4, "metal", laiton[1], bouts=(False, False))
    # Pompe: égouttoir, colonne, traverse, deux becs vers le nord, deux poignées de faïence.
    boite(s, -0.38, -0.02, 1.0, 1.016, -0.42, -0.24, "metal", t.un("fer"), tremble=0.0)
    s.tube([(-0.2, 1.0, -0.17, 0.05), (-0.2, 1.02, -0.17, 0.028), (-0.2, 1.18, -0.17, 0.026)], 8, "metal", laiton[0])
    s.tube([(-0.37, 1.185, -0.17, 0.032), (-0.03, 1.185, -0.17, 0.032)], 8, "metal", laiton[0], bouts=(True, True))
    for x, ton in ((-0.31, t.un("rouge_store")), (-0.09, t.un("creme"))):
        s.tube([(x, 1.195, -0.2, 0.02), (x, 1.195, -0.31, 0.02), (x, 1.15, -0.33, 0.016)], 5, "metal", laiton[1], bouts=(False, True))
        s.tube([(x, 1.205, -0.17, 0.018), (x, 1.245, -0.165, 0.038), (x, 1.292, -0.155, 0.03)], 6, "vitre", ton, bouts=(False, True))
    # Deux bocks servis, mousse au ras du bord, côté client.
    for x, z in ((0.12, 0.08), (0.27, 0.0)):
        colonne(s, x, z, 1.0, 1.1, 0.042, 7, "vitre", t.un("biere"), r1=0.048, haut=False)
        colonne(s, x, z, 1.1, 1.135, 0.052, 7, "vitre", t.un("creme"))
    # Soucoupes empilées: une par verre bu, l'addition se compte dessus.
    for k in range(2):
        s.tube([(0.33, 1.0 + k * 0.03, -0.28, 0.05), (0.33, 1.03 + k * 0.03, -0.28, 0.08)], 8, "vitre", t.un("creme") if k else t.un("rouge_store"), bouts=(False, True))
    return s, {"top": 1.0}


def passe_plat(e, t: Teintes):
    """Passe-plat, une case: meuble carré à panneaux sur ses quatre faces (on le voit de la salle
    comme de la cuisine), tablette de zinc nue à 0,94 m bordée de laiton: quatre assiettes y
    tiennent en carré. Au coin de la cuisine la sonnette (« c'est prêt »), au flanc est le torchon
    qui essuie le bord des assiettes."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    zinc = t.tons("zinc")
    laiton = t.tons("laiton")
    boite(s, -0.37, 0.37, 0.0, 0.1, -0.37, 0.37, "bois", t.un("bois_sombre"), tremble=0.0)
    boite(s, -0.41, 0.41, 0.1, 0.87, -0.41, 0.41, "bois", fonte[1], tremble=0.002)
    clair = t.un("fonte_claire")
    for k in range(4):
        with s.groupe(at(0.0, 0.0, 0.0, ry=k * math.pi / 2)):
            for x in (-0.19, 0.19):
                boite(s, x - 0.15, x + 0.15, 0.22, 0.78, 0.41, 0.424, "bois", clair, tremble=0.0, sans="y- z-")
    boite(s, -0.475, 0.475, 0.87, 0.92, -0.475, 0.475, "metal", laiton[0], tremble=0.0, sans="")
    boite(s, -0.46, 0.46, 0.92, 0.94, -0.46, 0.46, "metal", zinc[1], tremble=0.0, dessus=zinc[0])
    # Sonnette de comptoir: socle, timbre, bouton. À 0,31 m du centre de l'assiette voisine (rayon 0,17).
    x, z = 0.4, -0.4
    s.tube([(x, 0.94, z, 0.055), (x, 0.957, z, 0.055)], 8, "bois", t.un("bois_sombre"), bouts=(False, True))
    s.tube([(x, 0.957, z, 0.048), (x, 0.985, z, 0.043), (x, 1.003, z, 0.02)], 8, "metal", laiton[0], bouts=(False, True))
    s.tube([(x, 1.0, z, 0.01), (x, 1.022, z, 0.013)], 5, "metal", t.un("fer"), bouts=(False, True))
    # Torchon à liteau rouge sur sa tringle, au flanc est.
    barre(s, (0.452, 0.76, -0.26), (0.452, 0.76, 0.26), 0.012, 5, "metal", laiton[1])
    for z in (-0.24, 0.24):
        barre(s, (0.41, 0.76, z), (0.452, 0.76, z), 0.01, 4, "metal", laiton[1], bouts=(False, False))
    boite(s, 0.436, 0.47, 0.4, 0.78, -0.12, 0.12, "etoffe", t.un("creme"), tremble=0.0)
    for y in (0.45, 0.52):
        boite(s, 0.434, 0.473, y, y + 0.03, -0.121, 0.121, "etoffe", t.un("rouge_store"), tremble=0.0, sans="y- y+")
    return s, {"top": 0.94}


def plonge(e, t: Teintes):
    """Plonge de restaurant, une case: timbre de grès émaillé à deux bacs (on lave dans la mousse,
    on rince à l'eau claire), égouttoir rainuré au bout, dosseret, col de cygne pivotant, pieds de
    fonte et tuyaux de vidange."""
    s = Atelier(e["graine"])
    gres = t.tons("gres_emaille")
    fonte = t.tons("fonte")
    laiton = t.tons("laiton")
    y0, y1 = 0.56, 0.86
    z0, z1 = -0.45, 0.27
    boite(s, -0.48, 0.48, y0, y1, z0, z1, "vitre", gres[1], tremble=0.0, sans="y- y+")
    # Dessus d'un seul tenant, percé des deux bacs (bandes entre les bords).
    bacs = ((-0.43, -0.155), (-0.105, 0.17))
    b0, b1 = -0.33, 0.21
    v, f = [], []

    def plan(xa, xb, za, zb, y):
        n = len(v)
        v.extend([(xa, y, za), (xa, y, zb), (xb, y, zb), (xb, y, za)])
        f.append((n, n + 1, n + 2, n + 3))

    plan(-0.48, 0.48, z0, b0, y1)
    plan(-0.48, 0.48, b1, z1, y1)
    for xa, xb in ((-0.48, bacs[0][0]), (bacs[0][1], bacs[1][0]), (bacs[1][1], 0.48)):
        plan(xa, xb, b0, b1, y1)
    s.morceau(v, f, "vitre", gres[0], garde=False, coeur=(0.0, -5.0, 0.0))
    for (xa, xb), eau, niveau in zip(bacs, (t.un("eau_savon"), t.un("eau")), (0.8, 0.77)):
        coins = [(xa, b0), (xb, b0), (xb, b1), (xa, b1)]
        v = [(x, y, z) for y in (niveau, y1) for x, z in coins]
        mx, mz = (xa + xb) / 2, (b0 + b1) / 2
        faces = []
        for k in range(4):
            j = (k + 1) % 4
            q = (k, j, 4 + j, 4 + k)
            p = np.array([v[i] for i in q])
            n = np.cross(p[1] - p[0], p[2] - p[0])
            # Parois vues du dedans: tournées vers le milieu du bac.
            faces.append(q if np.dot(n, np.array((mx, p[:, 1].mean(), mz)) - p.mean(0)) > 0 else q[::-1])
        s.morceau(v, faces, "vitre", gres[1], garde=True)
        s.morceau(v[:4], [(0, 1, 2, 3)], "vitre", eau, coeur=(mx, -5.0, mz))
    # Mousse du bac à laver, en paquets qui dépassent à peine de l'eau.
    for x, z, r in ((-0.355, -0.24, 0.07), (-0.25, -0.2, 0.05), (-0.34, -0.12, 0.05), (-0.225, 0.13, 0.06)):
        s.tube([(x, 0.8, z, r), (x, 0.8 + r * 0.45, z, r * 0.6)], 7, "vitre", t.un("mousse_savon"), bouts=(False, True))
    # Égouttoir: rainures creusées vers le bac, brosse posée dessus.
    for k in range(6):
        z = -0.28 + k * 0.09
        s.morceau([(0.21, y1 + 0.0015, z - 0.01), (0.21, y1 + 0.0015, z + 0.01), (0.44, y1 + 0.0015, z + 0.01), (0.44, y1 + 0.0015, z - 0.01)], [(0, 1, 2, 3)], "vitre", t.un("gres_rainure"), coeur=(0.3, -5.0, z))
    with s.groupe(at(0.33, y1, 0.02, ry=0.5)):
        boite(s, -0.035, 0.035, 0.0, 0.03, -0.06, 0.06, "etoffe", t.un("miette"), tremble=0.0)
        boite(s, -0.04, 0.04, 0.03, 0.055, -0.07, 0.07, "bois", t.un("bois_lattes"), tremble=0.0)
        boite(s, -0.014, 0.014, 0.032, 0.052, -0.21, -0.07, "bois", t.un("bois_lattes"), tremble=0.0, sans="")
    # Dosseret, robinetterie: deux croisillons, col de cygne tourné vers le bac à rincer.
    boite(s, -0.48, 0.48, y1, 1.03, z0 - 0.01, z0 + 0.03, "vitre", gres[0], tremble=0.0)
    zr = z0 + 0.06
    barre(s, (-0.27, 0.95, zr), (0.01, 0.95, zr), 0.022, 6, "metal", laiton[0])
    for x, ton in ((-0.27, t.un("rouge_store")), (0.01, t.un("eau"))):
        barre(s, (x, 0.95, z0 + 0.03), (x, 0.95, zr + 0.05), 0.018, 5, "metal", laiton[1])
        s.tube([(x, 0.95, zr + 0.045, 0.036), (x, 0.95, zr + 0.065, 0.03)], 7, "metal", ton, bouts=(False, True))
    s.tube([(-0.13, 0.95, zr, 0.02), (-0.13, 1.03, zr, 0.02), (-0.1, 1.075, zr + 0.07, 0.02), (-0.03, 1.07, zr + 0.18, 0.02), (0.0, 0.98, zr + 0.22, 0.018)], 6, "metal", laiton[0], bouts=(False, True))
    # Pieds de fonte, traverses, et le tuyau de chaque bac jusqu'au sol.
    for x in (-0.43, 0.43):
        for z in (-0.39, 0.21):
            colonne(s, x, z, 0.0, y0 + 0.01, 0.026, 6, "metal", fonte[1], r1=0.036, haut=False)
        barre(s, (x, 0.16, -0.39), (x, 0.16, 0.21), 0.016, 4, "metal", fonte[0], bouts=(False, False))
    barre(s, (-0.43, 0.16, -0.09), (0.43, 0.16, -0.09), 0.016, 4, "metal", fonte[0], bouts=(False, False))
    for x in (-0.29, 0.03):
        s.tube([(x, 0.0, -0.2, 0.026), (x, y0 + 0.01, -0.2, 0.026)], 6, "metal", t.un("zinc", 1))
    return s, {"top": 0.86}


def _pan_d_etoffe(s: Atelier, x, dos, rangs, couleur, plis=0.02, colonnes=5):
    """Étoffe pendue: `rangs` = [(y, demi-largeur, saillie)] de haut en bas; la face ondule en plis
    réguliers, les côtés rejoignent le dos (plan `dos`, sans face: il est contre le mur)."""
    v, faces = [], []
    for rang, (y, demi, saillie) in enumerate(rangs):
        for k in range(colonnes):
            creux = plis * min(1, rang) * (1 if k % 2 else -1)
            v.append((x - demi + 2 * demi * k / (colonnes - 1), y, dos + saillie + creux))
        v += [(x - demi, y, dos), (x + demi, y, dos)]
    n = colonnes + 2
    for i in range(len(rangs) - 1):
        a, b = i * n, (i + 1) * n
        faces += [(a + k, a + k + 1, b + k + 1, b + k) for k in range(colonnes - 1)]
        faces += [(a + colonnes, a, b, b + colonnes), (a + colonnes - 1, a + colonnes + 1, b + colonnes + 1, b + colonnes - 1)]
    faces.append((*range(colonnes), colonnes + 1, colonnes))
    ys = [r[0] for r in rangs]
    s.morceau(v, faces, "etoffe", couleur, coeur=(x, (max(ys) + min(ys)) / 2, dos - 0.02))


def _casquette(s: Atelier, x, y, z, fond, bandeau):
    """Casquette plate posée sur sa visière et son bandeau: bandeau, calotte débordante, visière au sud."""
    s.tube([(x, y, z, 0.082), (x, y + 0.035, z, 0.082)], 8, "etoffe", bandeau)
    s.tube([(x, y + 0.035, z, 0.082), (x, y + 0.06, z, 0.105), (x, y + 0.088, z, 0.085)], 8, "etoffe", fond, bouts=(False, True))
    pts = [(x + math.sin(a) * r, y + h, z + math.cos(a) * r * 1.02) for r, h in ((0.078, 0.022), (0.135, 0.004)) for a in (-0.95, -0.4, 0.4, 0.95)]
    s.morceau(pts, [(k, k + 1, k + 5, k + 4) for k in range(3)], "etoffe", bandeau, coeur=(x, y - 5.0, z))


def crochet_tabliers(e, t: Teintes):
    """Porte-tabliers d'un poste de service (`poste`: salle ou cuisine), au mur nord de sa case:
    tablette à casquettes (1,7 m), deux crochets de laiton, deux tabliers pendus qui s'arrêtent à
    0,75 m du sol. Le poste se lit deux fois, par la teinte et par la coupe: tablier blanc de
    garçon, long et ample, torchon à la ceinture; tablier bleu à bavette et poche en cuisine."""
    s = Atelier(e["graine"])
    salle = e["poste"] == "salle"
    mur = -0.5
    laiton = t.tons("laiton")
    peint = t.un("rouge_store") if salle else t.un("bleu_cuisine", 1)
    # Planche (saillie de 5 cm: devant les poteaux et le lambris du mur), tablette et ses consoles.
    boite(s, -0.47, 0.47, 1.5, 1.68, mur, mur + 0.05, "bois", peint, tremble=0.0, sans="")
    boite(s, -0.48, 0.48, 1.68, 1.705, mur, mur + 0.235, "bois", t.un("bois_lattes"), tremble=0.0, sans="")
    for x in (-0.44, 0.0, 0.44):
        s.morceau([(x + d, y, z) for d in (-0.012, 0.012) for y, z in ((1.68, mur + 0.05), (1.68, mur + 0.2), (1.54, mur + 0.05))],
                  [(0, 1, 2), (3, 4, 5), (1, 4, 5, 2)], "bois", t.un("bois_sombre"), coeur=(x, 1.64, mur + 0.08))
    etoffe = t.un("tablier_blanc") if salle else t.un("bleu_cuisine")
    dos = mur + 0.052
    for x in (-0.23, 0.23):
        s.tube([(x, 1.57, mur + 0.05, 0.013), (x, 1.555, mur + 0.13, 0.013), (x, 1.6, mur + 0.145, 0.013)], 5, "metal", laiton[0], bouts=(False, True))
        # La bride passe sur le crochet et descend aux deux coins du tablier.
        haut, demi = (1.47, 0.07) if salle else (1.4, 0.1)
        for cote in (-1, 1):
            barre(s, (x, 1.565, mur + 0.115), (x + cote * demi * 0.8, haut - 0.01, mur + 0.09), 0.009, 4, "etoffe", etoffe, bouts=(False, False))
        if salle:
            _pan_d_etoffe(s, x, dos, [(1.47, 0.07, 0.06), (1.32, 0.13, 0.08), (0.75, 0.2, 0.11)], etoffe)
            # Torchon à liteau passé à la ceinture.
            boite(s, x + 0.02, x + 0.12, 1.0, 1.34, mur + 0.15, mur + 0.175, "etoffe", t.un("creme"), tremble=0.0)
            boite(s, x + 0.018, x + 0.122, 1.04, 1.08, mur + 0.149, mur + 0.178, "etoffe", t.un("rouge_store"), tremble=0.0, sans="y- y+ z-")
        else:
            _pan_d_etoffe(s, x, dos, [(1.4, 0.1, 0.06), (1.16, 0.11, 0.07), (1.12, 0.18, 0.08), (0.75, 0.2, 0.1)], etoffe, plis=0.012)
            # Grande poche de la cuisine, d'un ton plus sombre.
            boite(s, x - 0.1, x + 0.1, 0.9, 1.06, mur + 0.14, mur + 0.168, "etoffe", t.un("bleu_cuisine", 1), tremble=0.0)
        if salle:
            _casquette(s, x, 1.705, mur + 0.115, t.un("laque", 1), t.un("moutarde"))
        else:
            _casquette(s, x, 1.705, mur + 0.115, t.un("bleu_cuisine"), t.un("tablier_blanc"))
    return s, {}


SORTES = {
    "comptoir-brasserie": comptoir_brasserie,
    "passe-plat": passe_plat,
    "plonge": plonge,
    "crochet-tabliers": crochet_tabliers,
    "guichet": guichet,
    "avis-mural": avis_mural,
    "plan-etage": plan_etage,
    "tableau-personnel": tableau_personnel,
    "reglement": reglement,
    "chariot-bagages": chariot_bagages,
    "enseigne-consigne": enseigne_consigne,
    "butoir": butoir,
    "bidon-huile": bidon_huile,
    "cales-roue": cales_roue,
    "pile-traverses": pile_traverses,
    "etabli-depot": etabli_depot,
    "banc-gare": banc_gare,
    "charrette-quatre-saisons": charrette_quatre_saisons,
    "manchette-kiosque": manchette_kiosque,
    "coin-pigeons": coin_pigeons,
    "colonne-affiches": colonne_affiches,
    "candelabre": candelabre,
    "fiacre": fiacre,
    "abri-tram": abri_tram,
    "tram": tram,
    "banc-ville": banc_ville,
    "fontaine": fontaine,
    "grille-arbre": grille_arbre,
    "bouche-egout": bouche_egout,
    "boite-jaune": boite_jaune,
}

# Les grands intérieurs (brasserie, hall d'administration): leurs formes reprennent les outils
# ci-dessus, d'où l'import en fin de fichier.
from grands_interieurs import SORTES as SORTES_INTERIEURS  # noqa: E402

SORTES.update(SORTES_INTERIEURS)
