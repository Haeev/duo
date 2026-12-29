"""Formes du chantier de l'ouest et de la boîte à livres d'Hautefonte (numpy seul).

Mêmes règles que `../mobilier-ville-2/places.py`: x vers l'est, y vers le haut, z vers le sud (la
façade), en mètres, origine au pied et au milieu de l'emprise; un ton en aplat par morceau.
"""

from __future__ import annotations

import math
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "mobilier-ville-2"))

from places import Teintes  # noqa: E402,F401  (ouvre aussi le chemin des chaînes voisines)

from amenagements import barre, boite, colonne  # noqa: E402
from formes import Atelier  # noqa: E402


def treuil(e, t: Teintes):
    """Chèvre de puisatier (2,9 m): trois perches liées en tête, une poulie, un tambour à deux
    manivelles entre les deux perches du sud, la corde, et ce qu'elle porte au milieu."""
    s = Atelier(e["graine"])
    perches, corde, fer, sombre = t.tons("perche"), t.un("corde"), t.un("fer"), t.un("poteau")
    tete, rayon = 2.72, 1.32
    pieds = [(rayon * math.sin(a), 0.0, rayon * math.cos(a)) for a in (math.radians(d) for d in (-48, 48, 180))]
    for k, (x, y, z) in enumerate(pieds):
        # Chaque perche dépasse un peu la ligature, de son côté.
        haut = (-x * 0.06, tete + 0.18, -z * 0.06)
        barre(s, (x, y, z), haut, 0.055, 6, "bois", perches[k % 2])
    colonne(s, 0.0, 0.0, tete - 0.12, tete + 0.06, 0.13, 8, "etoffe", corde)

    def sur(k, h):
        x, _, z = pieds[k]
        r = 1 - h / (tete + 0.18) * 1.06
        return x * r, h, z * r

    # Tambour: d'une perche du sud à l'autre, à hauteur de main, avec sa corde enroulée.
    a, b = sur(0, 0.95), sur(1, 0.95)
    barre(s, (a[0] - 0.22, a[1], a[2]), (b[0] + 0.22, b[1], b[2]), 0.035, 6, "metal", fer)
    barre(s, (a[0] + 0.14, a[1], a[2]), (b[0] - 0.14, b[1], b[2]), 0.1, 8, "bois", sombre)
    barre(s, (-0.2, a[1], a[2]), (0.16, a[1], a[2]), 0.135, 8, "etoffe", corde, bouts=(True, True))
    for x, sens in ((a[0] - 0.2, -1), (b[0] + 0.2, 1)):
        barre(s, (x, a[1], a[2]), (x, a[1] + 0.27 * sens, a[2]), 0.02, 4, "metal", fer)
        barre(s, (x, a[1] + 0.27 * sens, a[2]), (x + 0.16 * sens, a[1] + 0.27 * sens, a[2]), 0.022, 5, "bois", perches[0])
    # Corde: du tambour à la poulie, puis droit vers la charge.
    barre(s, (0.0, a[1] + 0.13, a[2]), (0.0, tete - 0.32, 0.1), 0.014, 4, "etoffe", corde, bouts=(False, False))
    barre(s, (-0.045, tete - 0.32, 0.0), (0.045, tete - 0.32, 0.0), 0.1, 8, "metal", fer)
    bas = 1.36 if e["charge"] == "seau" else 1.24
    barre(s, (0.0, bas, -0.1), (0.0, tete - 0.32, -0.1), 0.014, 4, "etoffe", corde, bouts=(False, False))
    if e["charge"] == "seau":
        y0 = 0.72
        colonne(s, 0.0, -0.1, y0, y0 + 0.4, 0.17, 10, "bois", perches[1], r1=0.21, haut=False)
        for y, r in ((y0 + 0.07, 0.185), (y0 + 0.31, 0.21)):
            colonne(s, 0.0, -0.1, y, y + 0.035, r, 10, "metal", fer, haut=False)
        colonne(s, 0.0, -0.1, y0 + 0.36, y0 + 0.5, 0.2, 7, "terre", t.un("terre_fouille"), r1=0.07)
        for sens in (-1, 1):
            barre(s, (0.21 * sens, y0 + 0.38, -0.1), (0.0, bas, -0.1), 0.013, 4, "metal", fer, bouts=(False, False))
    else:
        y0 = 0.7
        boite(s, -0.29, 0.29, y0, y0 + 0.3, -0.29, 0.09, "pierre", t.un("pierre_claire"), tremble=0.008, sans="")
        for x in (-0.17, 0.17):
            for z in (-0.3, 0.1):
                barre(s, (x, y0, z), (x, y0 + 0.31, z), 0.014, 4, "etoffe", corde, bouts=(False, False))
                barre(s, (x, y0 + 0.31, z), (0.0, bas, -0.1), 0.013, 4, "etoffe", corde, bouts=(False, False))
    return s, {}


def lanterne_rouge(e, t: Teintes):
    """Lanterne de chantier (1,25 m) sur un piquet: cage de fer, verre rouge qui luit la nuit."""
    s = Atelier(e["graine"])
    fer, verre = t.un("fer"), t.un("verre_rouge")
    colonne(s, 0.0, 0.0, 0.0, 0.9, 0.035, 6, "bois", t.un("poteau"))
    boite(s, -0.11, 0.11, 0.9, 0.93, -0.11, 0.11, "metal", fer, tremble=0.0, sans="")
    colonne(s, 0.0, 0.0, 0.93, 1.13, 0.078, 8, "vitrage", verre, haut=False)
    for x in (-0.09, 0.09):
        for z in (-0.09, 0.09):
            barre(s, (x, 0.93, z), (x, 1.13, z), 0.011, 4, "metal", fer, bouts=(False, False))
    colonne(s, 0.0, 0.0, 1.13, 1.22, 0.14, 8, "metal", fer, r1=0.05)
    colonne(s, 0.0, 0.0, 1.22, 1.26, 0.045, 6, "metal", fer)
    # Deux bandes claires sur le piquet: on le voit aussi le jour.
    for y in (0.34, 0.62):
        colonne(s, 0.0, 0.0, y, y + 0.12, 0.04, 6, "etoffe", t.un("creme"), haut=False)
    return s, {"light": {"at": [0.0, 1.03, 0.0], "radius": 2.6, "color": "#D8402E", "gain": 0.6}}


def boite_a_livres(e, t: Teintes):
    """Casier de rue (0,86 x 0,5 x 1,24 m): deux rayons sous un petit toit, quatre pieds, ouvert des
    deux côtés d'une cloison: contre une façade dos à la caméra, on voit encore des livres. Garni,
    les dos regardent dehors; vidé, il reste un livre couché et les planches nues."""
    s = Atelier(e["graine"])
    peint, clair, pied = t.tons("bois_peint"), t.un("bois_clair"), t.un("poteau")
    x1, z0, z1 = 0.41, -0.2, 0.2
    for x in (-0.36, 0.36):
        for z in (-0.16, 0.16):
            boite(s, x - 0.03, x + 0.03, 0.0, 0.42, z - 0.03, z + 0.03, "bois", pied, tremble=0.0, sans="y- y+")
    boite(s, -x1 + 0.035, x1 - 0.035, 0.42, 1.12, -0.012, 0.012, "bois", peint[1], tremble=0.0, sans="x- x+")
    for x in (-x1, x1 - 0.035):
        boite(s, x, x + 0.035, 0.42, 1.12, z0, z1, "bois", peint[0], tremble=0.0, sans="")
    for y in (0.42, 0.76):
        boite(s, -x1 + 0.035, x1 - 0.035, y, y + 0.03, z0, z1, "bois", clair, tremble=0.0, sans="x- x+")
    # Toit à une pente, qui dépasse pour garder la pluie.
    v = [(x, y, z) for x in (-0.46, 0.46) for y, z in ((1.22, z0 - 0.03), (1.12, z1 + 0.08), (1.16, z1 + 0.08), (1.26, z0 - 0.03))]
    s.morceau(v, [(0, 1, 2, 3), (4, 5, 6, 7), (3, 2, 6, 7), (1, 2, 6, 5), (0, 3, 7, 4), (0, 1, 5, 4)], "bois", peint[0], coeur=(0.0, 1.19, 0.0))
    dos, tranche = t.tons("dos"), t.un("tranche")
    hasard = np.random.default_rng(e["graine"])
    if e["garnie"]:
        for face, y in ((f, h) for f in (-1, 1) for h in (0.45, 0.79)):
            x, k = -x1 + 0.05, int(hasard.integers(len(dos)))
            while x < x1 - 0.12:
                ep = float(hasard.uniform(0.068, 0.118))
                h = float(hasard.uniform(0.19, 0.27))
                a, b = sorted((0.014 * face, 0.165 * face))
                boite(s, x, x + ep, y, y + h, a, b, "etoffe", dos[k % len(dos)], tremble=0.0, sans="y- z-" if face > 0 else "y- z+", dessus=tranche)
                x += ep + 0.004
                k += 1
    else:
        boite(s, -0.24, 0.0, 0.45, 0.5, -0.17, -0.02, "etoffe", dos[2], tremble=0.0, sans="y-")
    return s, ({"states": {"bare": "book-box-bare"}} if e["garnie"] else {"stateOf": {"model": "book-box", "state": "bare"}})


SORTES = {"treuil": treuil, "lanterne-rouge": lanterne_rouge, "boite-a-livres": boite_a_livres}
