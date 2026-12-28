"""Formes des grands intérieurs de ville (brasserie de gare, hall d'administration): numpy seul.

Suite de `ville.py`, mêmes règles et mêmes outils: un ton en aplat par morceau, origine au pied,
façade vers +z, dos au mur à z = -0,5. Un meuble qui se voit de dos (contre un mur du devant, que
la caméra coupe) a son dos fini. Ajouter une sorte: une fonction ici et son nom dans `SORTES`.
"""

from __future__ import annotations

import math

from amenagements import barre, boite, colonne
from formes import Atelier, at
from mobilier import revolution
from ville import Teintes, _cadre, _casquette

MUR = -0.5


def _assise(e):
    return {"seat": {"height": float(e["assise"]["hauteur"]), "front": float(e["assise"]["avant"])}}


def _bouteille(s: Atelier, x, y, z, ton, etiquette, haut=0.27):
    s.tube([(x, y, z, 0.037), (x, y + haut * 0.6, z, 0.037), (x, y + haut * 0.76, z, 0.014), (x, y + haut, z, 0.014)], 5, "vitre", ton, bouts=(False, True))
    boite(s, x - 0.025, x + 0.025, y + 0.05, y + 0.12, z + 0.033, z + 0.041, "etoffe", etiquette, tremble=0.0, sans="y- z-")


def _globe(s: Atelier, x, y, z, r, verre):
    """Globe d'opale (matériau `flamme`: il luit le soir)."""
    s.tube([(x, y - r, z, r * 0.35), (x, y - r * 0.55, z, r * 0.85), (x, y, z, r), (x, y + r * 0.55, z, r * 0.85), (x, y + r * 0.9, z, r * 0.4)], 8, "flamme", verre, bouts=(True, True))


def _panneaux(s: Atelier, xs, demi, y0, y1, z, mat, ton, saillie=0.018):
    for x in xs:
        boite(s, x - demi, x + demi, y0, y1, z, z + saillie, mat, ton, tremble=0.0, sans="y- z-")


# ------------------------------------------------------------------------- brasserie: la salle
def chaise_bistrot(e, t: Teintes):
    """Chaise de bois courbé: assise ronde, dossier en arceau double, pieds écartés, cerce."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_courbe")
    revolution(s, [(0.42, 0.19), (0.45, 0.2)], 10, "bois", [bois[1]], haut=t.un("cannage"))
    for x in (-1, 1):
        barre(s, (x * 0.19, 0.0, 0.18), (x * 0.14, 0.43, 0.13), 0.017, 5, "bois", bois[0], bouts=(False, False))
    s.tube([(x, y, z, 0.017) for x, y, z in ((-0.19, 0.0, -0.21), (-0.16, 0.45, -0.17), (-0.17, 0.74, -0.2), (-0.1, 0.9, -0.215), (0.1, 0.9, -0.215), (0.17, 0.74, -0.2), (0.16, 0.45, -0.17), (0.19, 0.0, -0.21))], 5, "bois", bois[0], bouts=(False, False))
    s.tube([(x, y, z, 0.012) for x, y, z in ((-0.09, 0.45, -0.18), (-0.1, 0.68, -0.195), (0.0, 0.79, -0.205), (0.1, 0.68, -0.195), (0.09, 0.45, -0.18))], 4, "bois", bois[1], bouts=(False, False))
    return s, _assise(e)


def table_brasserie(e, t: Teintes):
    """Table de brasserie: marbre cerclé de laiton sur deux pieds de fonte à socle rond;
    lampe et huilier au milieu, les quatre places restent nues."""
    s = Atelier(e["graine"])
    fonte, laiton = t.tons("laque"), t.tons("laiton")
    boite(s, -0.7, 0.7, 0.715, 0.75, -0.39, 0.39, "vitre", t.un("marbre", 0), tremble=0.0, sans="")
    boite(s, -0.71, 0.71, 0.7, 0.735, -0.4, 0.4, "metal", laiton[0], tremble=0.0, sans="y+")
    for x in (-0.42, 0.42):
        colonne(s, x, 0.0, 0.06, 0.7, 0.045, 6, "metal", fonte[1], r1=0.035, haut=False)
        s.tube([(x, 0.0, 0.0, 0.16), (x, 0.03, 0.0, 0.16), (x, 0.08, 0.0, 0.05)], 8, "metal", fonte[0], bouts=(False, True))
        boite(s, x - 0.03, x + 0.03, 0.65, 0.7, -0.28, 0.28, "metal", fonte[0], tremble=0.0, sans="y+")
    barre(s, (-0.42, 0.3, 0.0), (0.42, 0.3, 0.0), 0.016, 5, "metal", laiton[1], bouts=(False, False))
    # Petite lampe à abat-jour et huilier au milieu: ils habillent la table hors service et laissent
    # la place des quatre couverts, celle où le service pose ses assiettes.
    s.tube([(0, 0.75, 0, 0.05), (0, 0.765, 0, 0.02), (0, 0.9, 0, 0.012)], 6, "metal", laiton[0])
    s.tube([(0, 0.88, 0, 0.095), (0, 0.98, 0, 0.045)], 8, "etoffe", t.un("moleskine"), bouts=(False, True))
    for z, ton in ((-0.1, "liqueurs"), (0.1, "creme")):
        s.tube([(0.05, 0.75, z, 0.022), (0.05, 0.83, z, 0.018)], 5, "vitre", t.un(ton), bouts=(False, True))
    return s, {"top": 0.75}


def gueridon(e, t: Teintes):
    """Guéridon de marbre rond à pied de fonte tripode."""
    s = Atelier(e["graine"])
    fonte = t.tons("laque")
    revolution(s, [(0.7, 0.36), (0.72, 0.38), (0.75, 0.38)], 14, "vitre", [t.un("marbre", 1)], haut=t.un("marbre", 0))
    colonne(s, 0, 0, 0.12, 0.7, 0.05, 7, "metal", fonte[1], r1=0.03, haut=False)
    for k in range(3):
        a = k * math.tau / 3 + 0.5
        s.tube([(0, 0.2, 0, 0.035), (math.cos(a) * 0.17, 0.12, math.sin(a) * 0.17, 0.03), (math.cos(a) * 0.29, 0.02, math.sin(a) * 0.29, 0.024)], 5, "metal", fonte[0], bouts=(False, True))
    return s, {"top": 0.75}


def zinc(e, t: Teintes):
    """Le long bar de zinc, module de 2 m qui s'aligne bout à bout: caisson d'acajou à panneaux et
    pilastres, dessus de zinc à bourrelet (1 m), barre de laiton où poser le pied, colonne à bière
    côté serveur, verres et soucoupes côté client."""
    s = Atelier(e["graine"])
    acajou, z, laiton = t.tons("acajou"), t.tons("zinc"), t.tons("laiton")
    boite(s, -1.0, 1.0, 0.0, 0.1, -0.36, 0.1, "bois", t.un("bois_sombre"), tremble=0.0)
    boite(s, -1.0, 1.0, 0.1, 0.93, -0.4, 0.15, "bois", acajou[0], tremble=0.0)
    _panneaux(s, (-0.69, -0.23, 0.23, 0.69), 0.17, 0.3, 0.82, 0.15, "bois", acajou[1])
    _panneaux(s, (-0.96, -0.46, 0.0, 0.46, 0.96), 0.03, 0.12, 0.92, 0.15, "metal", laiton[1], 0.026)
    boite(s, -1.0, 1.0, 0.93, 1.0, -0.45, 0.24, "metal", z[1], tremble=0.0, sans="", dessus=z[0])
    s.tube([(-1.0, 0.965, 0.245, 0.036), (1.0, 0.965, 0.245, 0.036)], 6, "metal", z[1], bouts=(True, True))
    s.tube([(-1.0, 0.18, 0.34, 0.026), (1.0, 0.18, 0.34, 0.026)], 6, "metal", laiton[0], bouts=(True, True))
    for x in (-0.75, 0.0, 0.75):
        barre(s, (x, 0.24, 0.14), (x, 0.18, 0.34), 0.018, 4, "metal", laiton[1], bouts=(False, False))
    if e.get("pompe"):
        s.tube([(-0.3, 1.0, -0.2, 0.06), (-0.3, 1.04, -0.2, 0.034), (-0.3, 1.17, -0.2, 0.034)], 8, "metal", laiton[0])
        s.tube([(-0.62, 1.17, -0.2, 0.042), (0.02, 1.17, -0.2, 0.042)], 8, "metal", laiton[0], bouts=(True, True))
        for x, ton in ((-0.52, "rouge_store"), (-0.3, "creme"), (-0.08, "bleu_cuisine")):
            s.tube([(x, 1.17, -0.24, 0.02), (x, 1.17, -0.32, 0.018), (x, 1.12, -0.34, 0.016)], 5, "metal", laiton[1], bouts=(False, True))
            s.tube([(x, 1.2, -0.2, 0.018), (x, 1.25, -0.19, 0.034), (x, 1.295, -0.18, 0.024)], 6, "vitre", t.un(ton), bouts=(False, True))
        verres = ((0.3, 0.05), (0.44, 0.1), (0.62, 0.02))
        # Globe du bar, au bout du zinc: le soir, il éclaire les verres et ceux qui les tiennent.
        s.tube([(0.86, 1.0, -0.2, 0.06), (0.86, 1.02, -0.2, 0.02), (0.86, 1.1, -0.2, 0.02)], 7, "metal", laiton[0])
        _globe(s, 0.86, 1.195, -0.2, 0.1, t.un("verre_lampe"))
    else:
        # Percolateur de cuivre: le café de la salle se fait sous les yeux du client.
        boite(s, 0.18, 0.76, 1.0, 1.06, -0.36, -0.06, "metal", t.un("fer"), tremble=0.0)
        with s.groupe(at(0.47, 0.0, -0.2)):
            revolution(s, [(1.05, 0.13), (1.08, 0.15), (1.21, 0.15), (1.26, 0.1), (1.29, 0.03)], 10, "metal", t.tons("cuivre"), haut=laiton[0])
        for x in (0.3, 0.64):
            barre(s, (x, 1.13, -0.2), (x, 1.13, -0.04), 0.018, 5, "metal", laiton[0])
        verres = ((-0.7, 0.06), (-0.56, 0.0), (-0.1, 0.08))
    for x, zz in verres:
        colonne(s, x, zz, 1.0, 1.1, 0.04, 6, "vitre", t.un("biere"), r1=0.046, haut=False)
        colonne(s, x, zz, 1.1, 1.13, 0.05, 6, "vitre", t.un("creme"))
    notice = {"top": 1.0}
    if e.get("pompe"):
        notice["light"] = {"at": [0.86, 1.2, -0.2], "radius": float(e["lumiere"]["rayon"])}
    return s, notice


def zinc_caisse(e, t: Teintes):
    """Le bout du zinc où l'on paie: même caisson, une caisse enregistreuse de laiton à touches
    rondes et tiroir, sa fenêtre à étiquettes tournée vers le client."""
    s = Atelier(e["graine"])
    acajou, z, laiton = t.tons("acajou"), t.tons("zinc"), t.tons("laiton")
    boite(s, -0.5, 0.45, 0.0, 0.1, -0.36, 0.1, "bois", t.un("bois_sombre"), tremble=0.0)
    boite(s, -0.5, 0.47, 0.1, 0.93, -0.4, 0.15, "bois", acajou[0], tremble=0.0)
    _panneaux(s, (-0.25, 0.21), 0.17, 0.3, 0.82, 0.15, "bois", acajou[1])
    boite(s, -0.5, 0.49, 0.93, 1.0, -0.45, 0.24, "metal", z[1], tremble=0.0, sans="", dessus=z[0])
    s.tube([(-0.5, 0.965, 0.245, 0.036), (0.49, 0.965, 0.245, 0.036)], 6, "metal", z[1], bouts=(True, True))
    s.tube([(-0.5, 0.18, 0.34, 0.026), (0.46, 0.18, 0.34, 0.026)], 6, "metal", laiton[0], bouts=(True, True))
    boite(s, -0.23, 0.23, 1.0, 1.06, -0.35, 0.05, "bois", acajou[1], tremble=0.0)
    v = [(x, y, zz) for x in (-0.21, 0.21) for y, zz in ((1.06, -0.33), (1.06, 0.03), (1.21, 0.0), (1.21, -0.13), (1.1, -0.33))]
    s.morceau(v, [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9)], "metal", laiton[0])
    boite(s, -0.17, 0.17, 1.21, 1.3, -0.12, -0.02, "metal", laiton[1], tremble=0.0)
    boite(s, -0.13, 0.13, 1.23, 1.28, -0.02, -0.012, "etoffe", t.un("creme"), tremble=0.0, sans="y- z-")
    boite(s, -0.12, 0.12, 1.09, 1.17, 0.018, 0.026, "metal", t.un("fer"), tremble=0.0, sans="y- z-")
    for i in range(4):
        for j in range(2):
            x, u = -0.13 + i * 0.087, 0.3 + j * 0.4
            s.octa(0.022, 0.018, 0.022, at(x, 1.1 + 0.11 * u + 0.012, -0.33 + 0.2 * u), "vitre", t.un("creme" if (i + j) % 3 else "rouge_store"))
    s.tube([(0.21, 1.12, -0.12, 0.014), (0.27, 1.12, -0.12, 0.014), (0.27, 1.2, -0.14, 0.02)], 5, "metal", t.un("fer"), bouts=(False, True))
    return s, {"top": 1.0}


def tabouret_bar(e, t: Teintes):
    """Tabouret de bar: assise de moleskine rouge cerclée de laiton, fût de fonte, repose-pieds."""
    s = Atelier(e["graine"])
    laiton, fonte = t.tons("laiton"), t.tons("laque")
    revolution(s, [(0.0, 0.2), (0.03, 0.2), (0.07, 0.06)], 10, "metal", [fonte[0]], haut=fonte[0])
    colonne(s, 0, 0, 0.06, 0.52, 0.032, 7, "metal", fonte[1], haut=False)
    anneau = [(math.cos(a) * 0.16, 0.2, math.sin(a) * 0.16, 0.012) for a in (k * math.tau / 8 for k in range(9))]
    s.tube(anneau, 4, "metal", laiton[0])
    revolution(s, [(0.5, 0.17), (0.535, 0.175)], 10, "metal", [laiton[1]])
    revolution(s, [(0.535, 0.175), (0.575, 0.185), (0.6, 0.15)], 10, "etoffe", [t.un("moleskine")], haut=t.un("moleskine", 1))
    return s, _assise(e)


def arriere_bar(e, t: Teintes):
    """Arrière-bar (2 m x 2,1 m): meuble bas à tiroirs, trois rangs de bouteilles devant un miroir,
    corniche à filet de laiton. Dos fini: on le voit par-dessus la cloison basse."""
    s = Atelier(e["graine"])
    acajou, laiton = t.tons("acajou"), t.tons("laiton")
    sombre = t.un("bois_sombre")
    boite(s, -0.98, 0.98, 0.0, 0.88, -0.48, 0.0, "bois", acajou[0], tremble=0.0)
    _panneaux(s, (-0.73, -0.245, 0.245, 0.73), 0.21, 0.12, 0.56, 0.0, "bois", acajou[1])
    _panneaux(s, (-0.73, -0.245, 0.245, 0.73), 0.21, 0.62, 0.8, 0.0, "bois", acajou[1])
    for x in (-0.73, -0.245, 0.245, 0.73):
        s.octa(0.02, 0.02, 0.02, at(x, 0.71, 0.03), "metal", laiton[0])
    boite(s, -1.0, 1.0, 0.88, 0.92, -0.49, 0.04, "vitre", t.un("marbre", 0), tremble=0.0, sans="")
    boite(s, -0.98, 0.98, 0.92, 2.0, -0.49, -0.45, "bois", acajou[0], tremble=0.0)
    boite(s, -0.9, 0.9, 0.98, 1.92, -0.45, -0.443, "vitre", t.un("miroir"), tremble=0.0, sans="y- z-")
    for x in (-0.95, 0.0, 0.95):
        boite(s, x - 0.035, x + 0.035, 0.92, 2.0, -0.45, -0.22, "bois", acajou[1], tremble=0.0)
    for y in (1.28, 1.62):
        boite(s, -0.92, 0.92, y - 0.02, y, -0.44, -0.23, "bois", sombre, tremble=0.0, sans="")
        barre(s, (-0.92, y + 0.05, -0.225), (0.92, y + 0.05, -0.225), 0.008, 4, "metal", laiton[0], bouts=(False, False))
    boite(s, -1.0, 1.0, 2.0, 2.1, -0.49, -0.16, "bois", acajou[1], tremble=0.0, sans="")
    boite(s, -1.0, 1.0, 2.03, 2.055, -0.16, -0.15, "metal", laiton[0], tremble=0.0, sans="z-")
    tons = t.tons("liqueurs")
    for r, y in enumerate((0.92, 1.28, 1.62)):
        for k in range(8):
            x = -0.8 + k * 0.228 + (0.02 if k > 3 else -0.02)
            if (k * 5 + r * 3) % 7 == 0:
                continue
            _bouteille(s, x, y, -0.33, tons[(k * 3 + r * 2) % len(tons)], t.un("creme" if (k + r) % 2 else "moutarde"), 0.24 + 0.03 * ((k + r) % 3))
    return s, {}


def banquette(e, t: Teintes):
    """Banquette de moleskine rouge capitonnée (2 m), dossier à barre de laiton; dos de bois fini."""
    s = Atelier(e["graine"])
    acajou, rouge, laiton = t.tons("acajou"), t.tons("moleskine"), t.tons("laiton")
    boite(s, -0.98, 0.98, 0.0, 0.3, -0.44, 0.2, "bois", acajou[0], tremble=0.0)
    boite(s, -0.98, 0.98, 0.0, 0.94, -0.48, -0.36, "bois", acajou[1], tremble=0.0)
    for k in range(4):
        x = -0.735 + k * 0.49
        boite(s, x - 0.24, x + 0.24, 0.3, 0.45, -0.36, 0.24, "etoffe", rouge[k % 2], tremble=0.0)
        boite(s, x - 0.24, x + 0.24, 0.47, 0.88, -0.36, -0.26, "etoffe", rouge[(k + 1) % 2], tremble=0.0)
        s.octa(0.018, 0.018, 0.012, at(x, 0.68, -0.255), "metal", laiton[0])
    barre(s, (-0.98, 0.96, -0.42), (0.98, 0.96, -0.42), 0.02, 5, "metal", laiton[0])
    return s, _assise(e)


def grand_miroir(e, t: Teintes):
    """Grand miroir de salle (1,8 x 1,15 m) au-dessus du lambris: cadre doré à fronton, glace en
    deux tons (le reflet de la verrière en biais)."""
    s = Atelier(e["graine"])
    or_, or_b = t.tons("laiton")
    boite(s, -0.92, 0.92, 1.05, 2.2, MUR, MUR + 0.05, "bois", or_b, tremble=0.0, sans="")
    boite(s, -0.84, 0.84, 1.13, 2.12, MUR + 0.05, MUR + 0.056, "vitre", t.un("miroir"), tremble=0.0, sans="z-")
    z = MUR + 0.0575
    for x0, l in ((-0.55, 0.26), (-0.18, 0.1), (0.3, 0.2)):
        s.morceau([(x0, 1.15, z), (x0 + l, 1.15, z), (x0 + l + 0.3, 2.1, z), (x0 + 0.3, 2.1, z)], [(0, 1, 2, 3)], "vitre", t.un("miroir", 1), coeur=(x0, 1.6, z - 1))
    s.morceau([(x, y, zz) for zz in (MUR, MUR + 0.055) for x, y in ((-0.4, 2.2), (0.4, 2.2), (0.0, 2.38))], [(3, 4, 5), (0, 1, 2), (1, 4, 5, 2), (0, 3, 5, 2)], "bois", or_)
    return s, {}


def _manteau(s: Atelier, x, y, z, ton, demi=0.13, long=0.72, epais=0.09):
    """Manteau pendu: épaules rondes, pan qui s'évase."""
    v = []
    for yy, d, p in ((y, 0.035, 0.03), (y - 0.08, demi, epais * 0.7), (y - 0.4, demi * 0.95, epais), (y - long, demi * 1.15, epais * 1.1)):
        v += [(x - d, yy, z - p / 2), (x + d, yy, z - p / 2), (x + d, yy, z + p / 2), (x - d, yy, z + p / 2)]
    f = []
    for i in range(3):
        a, b = i * 4, i * 4 + 4
        f += [(a + k, a + (k + 1) % 4, b + (k + 1) % 4, b + k) for k in range(4)]
    s.morceau(v, f + [(0, 1, 2, 3)], "etoffe", ton)


def pateres(e, t: Teintes):
    """Patères de laiton sur une planche d'acajou: un pardessus, une écharpe, deux chapeaux."""
    s = Atelier(e["graine"])
    laiton = t.tons("laiton")
    boite(s, -0.46, 0.46, 1.6, 1.74, MUR, MUR + 0.04, "bois", t.un("acajou", 1), tremble=0.0, sans="")
    for x in (-0.32, 0.0, 0.32):
        s.tube([(x, 1.68, MUR + 0.04, 0.012), (x, 1.66, MUR + 0.13, 0.012), (x, 1.73, MUR + 0.16, 0.018)], 5, "metal", laiton[0], bouts=(False, True))
    _manteau(s, -0.32, 1.64, MUR + 0.11, t.un("manteaux", 0))
    _manteau(s, 0.32, 1.64, MUR + 0.11, t.un("manteaux", 2), long=0.6)
    boite(s, -0.05, 0.05, 1.15, 1.67, MUR + 0.07, MUR + 0.1, "etoffe", t.un("moutarde"), tremble=0.0)
    _casquette(s, 0.0, 1.74, MUR + 0.12, t.un("manteaux", 1), t.un("laque"))
    return s, {}


def porte_manteau(e, t: Teintes):
    """Porte-manteau perroquet de bois courbé (1,85 m): six bras, deux manteaux, un chapeau, un
    parapluie dans l'anneau du pied. Il se lit de partout."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_courbe")
    colonne(s, 0, 0, 0.1, 1.82, 0.03, 7, "bois", bois[0], r1=0.022)
    s.octa(0.04, 0.05, 0.04, at(0, 1.86, 0), "bois", bois[1])
    for k in range(4):
        a = k * math.tau / 4 + 0.6
        c, d = math.cos(a), math.sin(a)
        s.tube([(0, 0.32, 0, 0.018), (c * 0.14, 0.2, d * 0.14, 0.018), (c * 0.27, 0.0, d * 0.27, 0.018)], 5, "bois", bois[1], bouts=(False, False))
        s.tube([(0, 1.5, 0, 0.014), (c * 0.13, 1.5, d * 0.13, 0.014), (c * 0.21, 1.62, d * 0.21, 0.014), (c * 0.17, 1.7, d * 0.17, 0.016)], 5, "bois", bois[0], bouts=(False, True))
    _manteau(s, 0.17, 1.58, 0.15, t.un("manteaux", 1), long=0.8)
    _manteau(s, -0.2, 1.58, -0.1, t.un("manteaux", 3), long=0.66)
    _casquette(s, -0.12, 1.7, 0.16, t.un("manteaux", 0), t.un("laque"))
    s.tube([(0.1, 0.05, -0.2, 0.01), (0.09, 0.3, -0.17, 0.035), (0.05, 0.8, -0.07, 0.012), (0.05, 0.92, -0.06, 0.012)], 5, "etoffe", t.un("compagnie_bas"), bouts=(True, True))
    return s, {}


def vestiaire(e, t: Teintes):
    """Vestiaire de la brasserie (2 m): portant de laiton chargé de manteaux, tablette à chapeaux et
    valises, casier à parapluies. Ouvert: il se lit de face comme de dos."""
    s = Atelier(e["graine"])
    laiton, bois = t.tons("laiton"), t.tons("acajou")
    for x in (-0.92, 0.92):
        barre(s, (x, 0.0, -0.2), (x, 1.72, -0.2), 0.022, 6, "metal", laiton[0])
        boite(s, x - 0.03, x + 0.03, 0.0, 0.05, -0.42, 0.02, "metal", laiton[1], tremble=0.0)
    barre(s, (-0.92, 1.45, -0.2), (0.92, 1.45, -0.2), 0.018, 6, "metal", laiton[0], bouts=(False, False))
    boite(s, -0.96, 0.96, 1.7, 1.73, -0.4, 0.0, "bois", bois[1], tremble=0.0, sans="")
    tons = t.tons("manteaux")
    for k in range(6):
        with s.groupe(at(-0.72 + k * 0.27, 0.0, -0.2, ry=1.35 if k % 2 else 1.75)):
            _manteau(s, 0, 1.43, 0, tons[(k * 2 + k // 3) % len(tons)], demi=0.17, long=0.78 + 0.07 * (k % 3), epais=0.11)
    boite(s, -0.86, -0.4, 0.08, 0.36, -0.36, -0.06, "etoffe", t.un("cuir"), tremble=0.0)
    boite(s, -0.75, -0.7, 0.08, 0.37, -0.365, -0.055, "metal", laiton[1], tremble=0.0)
    boite(s, -0.94, 0.94, 0.05, 0.08, -0.38, -0.02, "bois", bois[1], tremble=0.0, sans="")
    _casquette(s, -0.6, 1.73, -0.2, tons[1], tons[4 % len(tons)])
    for x, k in ((-0.15, 2), (0.6, 0)):
        with s.groupe(at(x, 1.73, -0.2)):
            revolution(s, [(0.0, 0.17), (0.02, 0.17), (0.02, 0.1), (0.13, 0.095)], 9, "etoffe", [tons[k]], haut=tons[k])
    return s, {}


def ardoise_murale(e, t: Teintes):
    """La grande ardoise du jour: cadre d'acajou, titre moutarde, plats et prix à la craie."""
    s = Atelier(e["graine"])
    trait = _cadre(s, t, 0.92, 0.98, 2.12, t.un("acajou", 1), t.un("ardoise"))
    craie = t.un("creme")
    trait(-0.24, 0.24, 1.9, 1.98, t.un("moutarde"))
    for k, l in enumerate((0.36, 0.28, 0.42, 0.3, 0.38)):
        y = 1.76 - k * 0.13
        trait(-0.34, -0.34 + l, y - 0.018, y + 0.018, craie)
        trait(0.22, 0.34, y - 0.018, y + 0.018, t.un("moutarde") if k == 2 else craie)
    trait(-0.18, 0.18, 1.09, 1.12, t.un("rouge_store"))
    return s, {}


def palmier(e, t: Teintes):
    """Palmier d'intérieur (1,5 m) dans son cache-pot de laiton: palmes arquées en deux rangs."""
    s = Atelier(e["graine"])
    pot = t.tons(e.get("pot", "laiton"))
    revolution(s, [(0.0, 0.17), (0.04, 0.19), (0.3, 0.24), (0.34, 0.26), (0.38, 0.25)], 9, "metal", [pot[0]], haut=t.un("bois_sombre"))
    s.tube([(0, 0.36, 0, 0.04), (0.01, 0.62, 0.01, 0.03), (0, 0.8, 0, 0.02)], 6, "bois", t.un("bois_lattes", 1))
    verts = t.tons("palme")
    for rang, (n, r, y0, haut, bas) in enumerate(((7, 0.44, 0.74, 1.16, 0.84), (5, 0.3, 0.8, 1.42, 1.3))):
        for k in range(n):
            a = k * math.tau / n + rang * 0.4 + 0.2
            c, d = math.cos(a), math.sin(a)
            lx, lz = -d, c
            axe = ((0.02, y0, 0.012), (r * 0.45, haut, 0.075), (r * 0.8, (haut + bas) / 2 + 0.05, 0.07), (r, bas, 0.004))
            v = []
            for q, y, l in axe:
                v += [(c * q + lx * l, y - l * 0.35, d * q + lz * l), (c * q, y, d * q), (c * q - lx * l, y - l * 0.35, d * q - lz * l)]
            f = [q for i in range(3) for q in ((i * 3, i * 3 + 1, i * 3 + 4, i * 3 + 3), (i * 3 + 1, i * 3 + 2, i * 3 + 5, i * 3 + 4))]
            s.morceau(v, f, "etoffe", verts[(k + rang) % len(verts)], coeur=(c * r * 0.5, -5.0, d * r * 0.5), double=True)
    return s, {}


def desserte(e, t: Teintes):
    """Desserte de salle (2 m): buffet d'acajou à dessus de marbre; piles d'assiettes, carafes,
    corbeille de pain et couverts à portée de main."""
    s = Atelier(e["graine"])
    acajou, laiton = t.tons("acajou"), t.tons("laiton")
    boite(s, -0.95, 0.95, 0.0, 0.8, -0.46, 0.02, "bois", acajou[0], tremble=0.0)
    _panneaux(s, (-0.63, 0.0, 0.63), 0.27, 0.12, 0.7, 0.02, "bois", acajou[1])
    for x in (-0.4, 0.23, 0.86):
        s.octa(0.02, 0.02, 0.02, at(x, 0.45, 0.05), "metal", laiton[0])
    boite(s, -0.98, 0.98, 0.8, 0.84, -0.48, 0.06, "vitre", t.un("marbre", 0), tremble=0.0, sans="")
    for x, n in ((-0.78, 4), (-0.5, 3)):
        for k in range(n):
            s.tube([(x, 0.84 + k * 0.03, -0.22, 0.07), (x, 0.865 + k * 0.03, -0.22, 0.12)], 9, "vitre", t.un("creme") if k % 2 else t.un("gres_emaille"), bouts=(False, True))
    for x, ton in ((-0.15, "eau"), (0.02, "moleskine")):
        s.tube([(x, 0.84, -0.26, 0.06), (x, 0.94, -0.26, 0.06), (x, 1.02, -0.26, 0.022), (x, 1.08, -0.26, 0.03)], 7, "vitre", t.un(ton), bouts=(False, True))
    s.tube([(0.36, 0.84, -0.2, 0.12), (0.36, 0.93, -0.2, 0.16)], 8, "bois", t.un("miette", 1), bouts=(False, True))
    for k in range(4):
        barre(s, (0.27 + k * 0.05, 0.93, -0.3 + k * 0.02), (0.33 + k * 0.05, 1.06, -0.14), 0.028, 5, "etoffe", t.un("miette"))
    boite(s, 0.62, 0.9, 0.84, 0.9, -0.34, -0.08, "bois", acajou[1], tremble=0.0)
    for k in range(3):
        boite(s, 0.65 + k * 0.08, 0.7 + k * 0.08, 0.9, 0.915, -0.31, -0.11, "metal", t.un("zinc"), tremble=0.0)
    # Lampe à globe au milieu: elle éclaire les tables du centre, loin des murs.
    s.tube([(0.17, 0.84, -0.32, 0.06), (0.17, 0.86, -0.32, 0.022), (0.17, 1.2, -0.32, 0.018)], 7, "metal", laiton[0])
    _globe(s, 0.17, 1.31, -0.32, 0.12, t.un("verre_lampe"))
    return s, {"light": {"at": [0.17, 1.31, -0.32], "radius": float(e["lumiere"]["rayon"])}}


def lampadaire_globes(e, t: Teintes):
    """Lampadaire de salle (2,1 m): pied et fût de fonte à bagues de laiton, quatre globes d'opale
    en couronne et un au sommet. Il porte sa lumière du sol: rien ne pend sans plafond visible."""
    s = Atelier(e["graine"])
    fonte, laiton = t.tons("laque"), t.tons("laiton")
    revolution(s, [(0.0, 0.24), (0.06, 0.24), (0.12, 0.15), (0.34, 0.09)], 8, "metal", [fonte[0], fonte[1]], haut=fonte[0])
    colonne(s, 0, 0, 0.3, 1.63, 0.045, 7, "metal", fonte[1], r1=0.032)
    for y in (0.36, 0.95, 1.49):
        revolution(s, [(y, 0.065), (y + 0.06, 0.065)], 8, "metal", [laiton[0]], haut=laiton[0], bas=laiton[1])
    for k in range(4):
        a = k * math.tau / 4 + math.pi / 4
        c, d = math.cos(a), math.sin(a)
        s.tube([(0, 1.52, 0, 0.018), (c * 0.17, 1.47, d * 0.17, 0.016), (c * 0.3, 1.57, d * 0.3, 0.016)], 5, "metal", laiton[0], bouts=(False, True))
        _globe(s, c * 0.3, 1.67, d * 0.3, 0.105, t.un("verre_lampe"))
    barre(s, (0, 1.61, 0), (0, 1.87, 0), 0.018, 5, "metal", laiton[0])
    _globe(s, 0.0, 1.97, 0.0, 0.13, t.un("verre_lampe"))
    return s, {"light": {"at": [0.0, 1.78, 0.0], "radius": float(e["lumiere"]["rayon"])}}


# ------------------------------------------------------------------------- brasserie: la cuisine
def _marmite(s: Atelier, x, y, z, r, h, tons, couvercle=True):
    with s.groupe(at(x, y, z)):
        revolution(s, [(0.0, r * 0.94), (h, r)], 9, "metal", [tons[0]], haut=tons[1])
        if couvercle:
            s.octa(0.022, 0.022, 0.022, at(0, h + 0.02, 0), "metal", tons[1])
    for c in (-1, 1):
        barre(s, (x + c * r * 0.95, y + h * 0.75, z), (x + c * (r + 0.05), y + h * 0.75, z), 0.014, 4, "metal", tons[1])


def fourneau(e, t: Teintes):
    """Le piano de la brasserie (1,9 m): fonte noire et laiton, deux fours, plaque où mijotent les
    fonds, barre à torchons. Ce qui cuit longtemps vit ici; le service cuit sur les trois feux."""
    s = Atelier(e["graine"])
    laque, laiton, cuivre = t.tons("laque"), t.tons("laiton"), t.tons("cuivre")
    boite(s, -0.95, 0.95, 0.0, 0.84, -0.48, 0.3, "metal", laque[0], tremble=0.0)
    for x in (-0.48, 0.48):
        boite(s, x - 0.36, x + 0.36, 0.2, 0.62, 0.3, 0.325, "metal", laque[1], tremble=0.0, sans="y- z-")
        barre(s, (x - 0.28, 0.56, 0.355), (x + 0.28, 0.56, 0.355), 0.014, 5, "metal", laiton[0])
    boite(s, -0.97, 0.97, 0.84, 0.89, -0.49, 0.33, "metal", t.un("fer", 1), tremble=0.0, sans="")
    barre(s, (-0.92, 0.78, 0.4), (0.92, 0.78, 0.4), 0.016, 5, "metal", laiton[0])
    for x in (-0.9, 0.0, 0.9):
        barre(s, (x, 0.78, 0.3), (x, 0.78, 0.4), 0.012, 4, "metal", laiton[1], bouts=(False, False))
    boite(s, 0.3, 0.52, 0.5, 0.8, 0.39, 0.42, "etoffe", t.un("creme"), tremble=0.0)
    boite(s, -0.97, 0.97, 0.89, 1.3, -0.5, -0.45, "metal", laque[1], tremble=0.0)
    boite(s, -0.97, 0.97, 1.3, 1.33, -0.5, -0.28, "metal", laiton[1], tremble=0.0, sans="")
    _marmite(s, -0.62, 0.89, -0.1, 0.23, 0.32, cuivre)
    _marmite(s, 0.0, 0.89, -0.18, 0.18, 0.24, cuivre)
    _marmite(s, 0.52, 0.89, 0.02, 0.16, 0.1, (t.un("fer"), t.un("biere")), False)
    barre(s, (0.68, 0.95, 0.02), (0.92, 0.98, 0.12), 0.014, 4, "metal", t.un("fer"))
    return s, {}


def table_preparation(e, t: Teintes):
    """Grande table de cuisine (2,9 m): chêne épais, billots et légumes en cours, piles de plats sur
    la tablette basse. On travaille autour."""
    s = Atelier(e["graine"])
    bois, cuivre = t.tons("bois_clair"), t.tons("cuivre")
    boite(s, -1.42, 1.42, 0.8, 0.88, -0.42, 0.42, "bois", bois[1], tremble=0.0, sans="", dessus=bois[0])
    for x in (-1.32, 0.0, 1.32):
        for z in (-0.34, 0.34):
            boite(s, x - 0.045, x + 0.045, 0.0, 0.8, z - 0.045, z + 0.045, "bois", bois[1], tremble=0.0, sans="y- y+")
    boite(s, -1.3, 1.3, 0.22, 0.26, -0.34, 0.34, "bois", bois[1], tremble=0.0, sans="", dessus=bois[0])
    for x, r in ((-0.95, 0.17), (-0.45, 0.14), (0.7, 0.19)):
        _marmite(s, x, 0.26, 0.05, r, 0.2, cuivre)
    boite(s, -1.2, -0.72, 0.88, 0.91, -0.2, 0.16, "bois", t.un("bois_lattes"), tremble=0.0)
    for k, (x, z) in enumerate(((-1.1, -0.06), (-1.0, 0.04), (-0.88, -0.05))):
        barre(s, (x, 0.935, z), (x + 0.02, 0.93, z + 0.16), 0.024, 5, "etoffe", t.un("carotte", k % 2))
    barre(s, (-0.8, 0.92, -0.12), (-0.78, 0.92, 0.08), 0.012, 4, "metal", t.un("zinc"))
    for k, (x, z) in enumerate(((-0.42, -0.2), (-0.26, -0.12), (-0.38, 0.0))):
        with s.groupe(at(x, 0.88, z)):
            revolution(s, [(0.0, 0.04), (0.06, 0.09), (0.12, 0.08), (0.16, 0.03)], 7, "etoffe", t.tons("chou"), haut=t.un("chou", 1))
    s.tube([(0.2, 0.88, 0.05, 0.12), (0.2, 0.97, 0.05, 0.19)], 9, "vitre", t.un("gres_emaille"), bouts=(False, True), coupe=t.un("miette"))
    for k in range(5):
        s.tube([(0.62, 0.88 + k * 0.022, -0.12, 0.1), (0.62, 0.9 + k * 0.022, -0.12, 0.15)], 8, "vitre", t.un("creme") if k % 2 else t.un("gres_emaille"), bouts=(False, True))
    boite(s, 0.95, 1.3, 0.88, 0.94, -0.25, 0.1, "metal", t.un("zinc", 1), tremble=0.0)
    for k in range(3):
        s.tube([(1.02 + k * 0.1, 0.94, -0.18, 0.03), (1.02 + k * 0.1, 0.97, 0.04, 0.03)], 5, "etoffe", t.un("sandre"), bouts=(True, True))
    return s, {"top": 0.88}


def caillebotis(e, t: Teintes):
    """Caillebotis de cuisine (2,9 m): lattes sur tasseaux, à fleur de pas. On y marche."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_clair")
    for z in (-0.3, 0.3):
        boite(s, -1.44, 1.44, 0.0, 0.02, z - 0.03, z + 0.03, "bois", bois[1], tremble=0.0)
    for k in range(16):
        x = -1.38 + k * 0.184
        boite(s, x - 0.06, x + 0.06, 0.02, 0.04, -0.4, 0.4, "bois", bois[k % 2], tremble=0.0)
    return s, {}


def billot(e, t: Teintes):
    """Billot de boucher: bois debout cerclé, feuille plantée, un gigot ficelé."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_clair")
    boite(s, -0.32, 0.32, 0.42, 0.82, -0.3, 0.3, "bois", bois[1], tremble=0.004, dessus=bois[0])
    boite(s, -0.326, 0.326, 0.52, 0.56, -0.306, 0.306, "metal", t.un("fer"), tremble=0.0, sans="y- y+")
    for x in (-0.25, 0.25):
        for z in (-0.23, 0.23):
            boite(s, x - 0.055, x + 0.055, 0.0, 0.42, z - 0.055, z + 0.055, "bois", bois[1], tremble=0.0)
    s.tube([(-0.16, 0.89, 0.1, 0.03), (-0.02, 0.9, 0.08, 0.085), (0.12, 0.89, 0.03, 0.06), (0.24, 0.88, 0.0, 0.02)], 7, "etoffe", t.un("viande"), bouts=(True, True))
    boite(s, -0.12, 0.08, 0.8, 0.96, -0.17, -0.162, "metal", t.un("zinc"), tremble=0.0)
    barre(s, (0.08, 0.92, -0.166), (0.24, 0.97, -0.166), 0.018, 5, "bois", t.un("bois_sombre"))
    return s, {"top": 0.82}


def casserolier(e, t: Teintes):
    """Étagère à casseroles (1,9 m x 1,9 m): montants de fer, trois tablettes de cuivres rangés par
    taille, louches pendues dessous."""
    s = Atelier(e["graine"])
    fer, cuivre = t.tons("fer"), t.tons("cuivre")
    for x in (-0.92, 0.92):
        for z in (-0.44, -0.04):
            boite(s, x - 0.02, x + 0.02, 0.0, 1.88, z - 0.02, z + 0.02, "metal", fer[0], tremble=0.0, sans="y-")
    for y in (0.3, 0.9, 1.5):
        boite(s, -0.94, 0.94, y - 0.03, y, -0.46, -0.02, "bois", t.un("bois_clair"), tremble=0.0, sans="")
    for y, rs in ((0.3, (0.2, 0.2, 0.18)), (0.9, (0.17, 0.15, 0.13, 0.11)), (1.5, (0.13, 0.13, 0.11, 0.1, 0.09))):
        for k, r in enumerate(rs):
            x = -0.72 + k * 1.44 / (len(rs) - 1)
            _marmite(s, x, y, -0.24, r, r * 1.25, cuivre if (k + round(y * 10)) % 4 else (t.un("zinc", 1), t.un("zinc")))
    for k in range(6):
        x = -0.65 + k * 0.26
        barre(s, (x, 1.47, -0.05), (x, 1.24, -0.05), 0.01, 4, "metal", t.un("zinc"), bouts=(False, False))
        s.octa(0.04, 0.03, 0.03, at(x, 1.22, -0.05), "metal", t.un("zinc", 1))
    return s, {}


def glaciere(e, t: Teintes):
    """Chambre froide de brasserie (1,9 m x 1,95 m): chêne clair, quatre portes à ferrures de laiton
    et larges loquets, thermomètre, plaque émaillée; on la recharge en pains de glace par le haut."""
    s = Atelier(e["graine"])
    bois, laiton = t.tons("bois_clair"), t.tons("laiton")
    boite(s, -0.95, 0.95, 0.08, 1.88, -0.49, 0.2, "bois", bois[1], tremble=0.0)
    boite(s, -0.92, 0.92, 0.0, 0.08, -0.46, 0.15, "bois", t.un("bois_sombre"), tremble=0.0)
    boite(s, -0.98, 0.98, 1.88, 1.95, -0.49, 0.24, "bois", bois[0], tremble=0.0, sans="")
    for x in (-0.47, 0.47):
        for y0, y1 in ((0.16, 0.92), (1.0, 1.66)):
            boite(s, x - 0.42, x + 0.42, y0, y1, 0.2, 0.235, "bois", bois[0], tremble=0.0, sans="y- z-")
            c = 1 if x < 0 else -1
            for y in (y0 + 0.14, y1 - 0.14):
                boite(s, *sorted((x - c * 0.44, x - c * 0.2)), y - 0.022, y + 0.022, 0.235, 0.247, "metal", laiton[0], tremble=0.0, sans="z-")
            boite(s, x + c * 0.3 - 0.03, x + c * 0.3 + 0.03, (y0 + y1) / 2 - 0.09, (y0 + y1) / 2 + 0.09, 0.235, 0.275, "metal", laiton[1], tremble=0.0, sans="z-")
    boite(s, -0.3, 0.3, 1.71, 1.83, 0.2, 0.212, "vitre", t.un("gres_emaille"), tremble=0.0, sans="z-")
    boite(s, -0.2, 0.2, 1.755, 1.785, 0.212, 0.217, "etoffe", t.un("bleu_cuisine", 1), tremble=0.0, sans="z-")
    boite(s, 0.5, 0.86, 1.95, 2.02, -0.3, 0.0, "vitre", t.un("glace"), tremble=0.0)
    return s, {}


def garde_manger(e, t: Teintes):
    """Garde-manger grillagé (1,85 m): fromages, jambon et bocaux derrière la toile métallique."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_clair")
    boite(s, -0.44, 0.44, 0.0, 0.7, -0.48, 0.0, "bois", bois[1], tremble=0.0)
    _panneaux(s, (-0.21, 0.21), 0.18, 0.12, 0.6, 0.0, "bois", bois[0])
    boite(s, -0.44, 0.44, 0.7, 1.8, -0.48, -0.45, "bois", bois[1], tremble=0.0)
    for x in (-0.42, 0.0, 0.42):
        boite(s, x - 0.022, x + 0.022, 0.7, 1.8, -0.04, 0.0, "bois", bois[0], tremble=0.0)
    for x in (-0.43, 0.43):
        boite(s, x - 0.012, x + 0.012, 0.7, 1.8, -0.45, -0.04, "vitre", t.un("zinc", 1), tremble=0.0)
    boite(s, -0.47, 0.47, 1.8, 1.85, -0.49, 0.03, "bois", bois[0], tremble=0.0, sans="")
    for y in (1.05, 1.42):
        boite(s, -0.42, 0.42, y - 0.02, y, -0.44, -0.06, "bois", bois[0], tremble=0.0, sans="")
    for x, y, r, h, ton in ((-0.2, 0.7, 0.14, 0.12, "courge"), (0.2, 0.7, 0.12, 0.16, "creme"), (-0.24, 1.05, 0.1, 0.09, "creme"), (0.22, 1.05, 0.13, 0.1, "courge")):
        with s.groupe(at(x, y, -0.22)):
            revolution(s, [(0.0, r), (h, r)], 8, "etoffe", [t.un(ton)], haut=t.un(ton))
    for k in range(4):
        colonne(s, -0.3 + k * 0.2, -0.22, 1.42, 1.62, 0.06, 6, "vitre", t.un("liqueurs", k), dessus=t.un("laiton"))
    return s, {}


def poubelle(e, t: Teintes):
    """Deux poubelles de zinc à couvercle, anses et cerclages; l'une bâille sur ses épluchures."""
    s = Atelier(e["graine"])
    z = t.tons("zinc")
    for x, zz, r, h in ((-0.2, -0.16, 0.22, 0.62), (0.24, 0.12, 0.19, 0.52)):
        with s.groupe(at(x, 0.0, zz)):
            revolution(s, [(0.0, r * 0.88), (h, r)], 10, "metal", [z[1], z[0]], cercles=((h * 0.2, h * 0.25), (h * 0.75, h * 0.8)), cercle_couleur=z[1], haut=t.un("chou"))
    with s.groupe(at(-0.2, 0.62, -0.16)):
        revolution(s, [(0.0, 0.235), (0.03, 0.235), (0.09, 0.08)], 10, "metal", [z[0]], haut=z[1])
        boite(s, -0.05, 0.05, 0.09, 0.12, -0.012, 0.012, "metal", z[1], tremble=0.0, sans="")
    for x, zz, ton in ((0.2, 0.08, "carotte"), (0.3, 0.16, "chou"), (0.24, 0.2, "miette")):
        s.octa(0.07, 0.05, 0.05, at(x, 0.53, zz), "etoffe", t.un(ton))
    return s, {}


def cagettes(e, t: Teintes):
    """Cagettes de légumes du matin (2 m): choux, carottes, courges et pommes, un sac de farine."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_clair")
    for x, y, nom, n in ((-0.68, 0.0, "chou", 5), (-0.05, 0.0, "carotte", 7), (-0.36, 0.3, "pomme", 8)):
        boite(s, x - 0.3, x + 0.3, y, y + 0.05, -0.34, 0.14, "bois", bois[1], tremble=0.0)
        for zz in (-0.34, 0.12):
            boite(s, x - 0.3, x + 0.3, y + 0.07, y + 0.26, zz, zz + 0.02, "bois", bois[0], tremble=0.0)
        for xx in (-0.3, 0.28):
            boite(s, x + xx, x + xx + 0.02, y + 0.07, y + 0.26, -0.34, 0.14, "bois", bois[0], tremble=0.0)
        tons = t.tons(nom)
        boite(s, x - 0.27, x + 0.27, y + 0.05, y + 0.2, -0.31, 0.11, "etoffe", tons[1], tremble=0.0)
        for k in range(n):
            s.octa(0.075, 0.07, 0.075, at(x - 0.2 + (k % 4) * 0.135, y + 0.23, -0.21 + (k // 4) * 0.2), "etoffe", tons[k % 2])
    s.tube([(0.62, 0.0, -0.12, 0.24), (0.62, 0.3, -0.12, 0.27), (0.62, 0.5, -0.12, 0.2), (0.63, 0.6, -0.11, 0.08), (0.64, 0.68, -0.1, 0.12)], 8, "etoffe", t.un("toile_sac"), bouts=(False, True))
    return s, {}


def casier_bouteilles(e, t: Teintes):
    """Casier à vin (1,9 m x 0,95 m): croisillons de bois, culs de bouteilles des deux côtés."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_lattes")
    boite(s, -0.95, 0.95, 0.9, 0.95, -0.42, 0.1, "bois", bois[0], tremble=0.0, sans="")
    boite(s, -0.95, 0.95, 0.0, 0.05, -0.42, 0.1, "bois", bois[1], tremble=0.0)
    for k in range(6):
        x = -0.93 + k * 0.372
        boite(s, x - 0.02, x + 0.02, 0.05, 0.9, -0.42, 0.1, "bois", bois[1], tremble=0.0, sans="y- y+")
    for y in (0.33, 0.61):
        boite(s, -0.93, 0.93, y - 0.012, y + 0.012, -0.42, 0.1, "bois", bois[1], tremble=0.0, sans="")
    tons = t.tons("liqueurs")
    for i in range(5):
        for j, y in enumerate((0.12, 0.42, 0.7)):
            for k in (0, 1):
                if (i * 2 + j + k) % 5 == 4:
                    continue
                x = -0.83 + i * 0.372 + k * 0.16
                s.tube([(x, y, -0.4, 0.055), (x, y, 0.08, 0.055)], 6, "vitre", tons[(i + j * 2 + k) % len(tons)], bouts=(True, True))
    return s, {"top": 0.95}


# ------------------------------------------------------------------------- hall d'administration
def colonne_marbre(e, t: Teintes):
    """Colonne de marbre: socle, base à tore, fût à facettes, bague et volutes de laiton sous un
    abaque étroit, pour que le chapiteau se lise de la caméra plongeante."""
    s = Atelier(e["graine"])
    m, laiton = t.tons("marbre"), t.tons("laiton")
    h = float(e["hauteur"])
    boite(s, -0.4, 0.4, 0.0, 0.22, -0.4, 0.4, "vitre", m[2], tremble=0.0)
    revolution(s, [(0.22, 0.38), (0.3, 0.38), (0.34, 0.31)], 12, "vitre", [m[1]], haut=m[1])
    revolution(s, [(0.34, 0.29), (h * 0.55, 0.285), (h - 0.62, 0.25)], 12, "vitre", [m[0], m[1]])
    revolution(s, [(h - 0.62, 0.285), (h - 0.54, 0.285)], 12, "metal", [laiton[0]], haut=laiton[0], bas=laiton[1])
    revolution(s, [(h - 0.54, 0.25), (h - 0.12, 0.33)], 12, "vitre", [m[0]], haut=m[1])
    for k in range(4):
        a = k * math.tau / 4 + math.pi / 4
        s.octa(0.09, 0.11, 0.09, at(math.cos(a) * 0.36, h - 0.24, math.sin(a) * 0.36), "metal", laiton[0])
    boite(s, -0.29, 0.29, h - 0.12, h - 0.05, -0.29, 0.29, "metal", laiton[0], tremble=0.0, sans="")
    boite(s, -0.27, 0.27, h - 0.05, h, -0.27, 0.27, "vitre", m[0], tremble=0.0, sans="")
    return s, {}


def pilastre(e, t: Teintes):
    """Pilastre engagé dans le mur, accordé aux colonnes."""
    s = Atelier(e["graine"])
    m, laiton = t.tons("marbre"), t.tons("laiton")
    h = float(e["hauteur"])
    boite(s, -0.3, 0.3, 0.0, 0.3, MUR, MUR + 0.16, "vitre", m[2], tremble=0.0)
    boite(s, -0.22, 0.22, 0.3, h - 0.34, MUR, MUR + 0.1, "vitre", m[0], tremble=0.0)
    boite(s, -0.12, 0.12, 0.45, h - 0.5, MUR + 0.1, MUR + 0.112, "vitre", m[1], tremble=0.0, sans="z-")
    boite(s, -0.24, 0.24, h - 0.34, h - 0.28, MUR, MUR + 0.13, "metal", laiton[0], tremble=0.0, sans="")
    boite(s, -0.31, 0.31, h - 0.28, h, MUR, MUR + 0.18, "vitre", m[2], tremble=0.0, sans="")
    return s, {}


def _aiguilles(s: Atelier, cx, cy, z, r, heure, minute, ton):
    for val, long, demi in ((heure / 12 + minute / 720, 0.52, 0.035), (minute / 60, 0.8, 0.024)):
        a = val * math.tau
        dx, dy = math.sin(a), math.cos(a)
        px, py = dy * demi * r * 2, -dx * demi * r * 2
        s.morceau([(cx - px, cy - py, z), (cx + px, cy + py, z), (cx + dx * long * r, cy + dy * long * r, z)], [(0, 1, 2)], "etoffe", ton, coeur=(cx, cy, z - 1))


def grande_horloge(e, t: Teintes):
    """La grande horloge du hall (cadran de 1,3 m, à 2,4 m du sol): cercle de laiton, douze traits,
    aiguilles à dix heures dix, deux ailes de marbre et la roue de la Compagnie dessous."""
    s = Atelier(e["graine"])
    m, laiton, encre = t.tons("marbre"), t.tons("laiton"), t.un("ardoise")
    cy, r = 2.42, 0.62
    boite(s, -0.95, 0.95, 1.66, 1.8, MUR, MUR + 0.16, "vitre", m[2], tremble=0.0, sans="")
    for c in (-1, 1):
        s.morceau([(x * c, y, z) for z in (MUR, MUR + 0.1) for x, y in ((0.5, 1.8), (0.92, 1.8), (0.86, 2.0), (0.62, 2.12))],
                  [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "vitre", m[1])

    def disque(rayon, z0, z1, mat, ton):
        s.tube([(0, cy, z0, rayon), (0, cy, z1, rayon)], 24, mat, ton, bouts=(False, True))

    disque(r, MUR, MUR + 0.12, "metal", laiton[0])
    disque(r * 0.88, MUR + 0.1, MUR + 0.126, "etoffe", t.un("creme"))
    for k in range(12):
        a = k * math.tau / 12
        dx, dy = math.sin(a), math.cos(a)
        g = 0.022 if k % 3 else 0.036
        z = MUR + 0.128
        s.morceau([(dx * q * r + dy * c * g, cy + dy * q * r - dx * c * g, z) for q, c in ((0.68, -1), (0.68, 1), (0.83, 1), (0.83, -1))], [(0, 1, 2, 3)], "etoffe", encre, coeur=(dx, cy + dy, z - 1))
    _aiguilles(s, 0, cy, MUR + 0.131, r * 0.88, 10, 10, encre)
    s.octa(0.035, 0.035, 0.02, at(0, cy, MUR + 0.135), "metal", laiton[1])
    boite(s, -0.3, 0.3, 1.69, 1.77, MUR + 0.16, MUR + 0.166, "etoffe", t.un("compagnie"), tremble=0.0, sans="z-")
    return s, {}


def horloge_pied(e, t: Teintes):
    """Horloge publique sur pied (2,95 m): socle de marbre, fût de fonte à bagues de laiton, tête à
    quatre cadrans (on la lit de partout) et un globe à chaque angle. Elle porte la lumière du hall:
    rien ne pend d'un plafond que la caméra ne montre pas."""
    s = Atelier(e["graine"])
    m, laiton, fonte = t.tons("marbre"), t.tons("laiton"), t.tons("fonte")
    boite(s, -0.3, 0.3, 0.0, 0.3, -0.3, 0.3, "vitre", m[2], tremble=0.0)
    revolution(s, [(0.3, 0.24), (0.4, 0.2), (0.75, 0.1)], 8, "metal", [fonte[0], fonte[1]], haut=fonte[0])
    colonne(s, 0, 0, 0.75, 2.0, 0.075, 8, "metal", fonte[1], r1=0.06)
    for y in (0.78, 1.4, 1.92):
        revolution(s, [(y, 0.1), (y + 0.07, 0.1)], 8, "metal", [laiton[0]], haut=laiton[0], bas=laiton[1])
    boite(s, -0.3, 0.3, 2.02, 2.68, -0.3, 0.3, "metal", fonte[0], tremble=0.0, sans="")
    boite(s, -0.34, 0.34, 2.68, 2.74, -0.34, 0.34, "metal", laiton[0], tremble=0.0, sans="")
    revolution(s, [(2.74, 0.24), (2.86, 0.12), (2.95, 0.02)], 8, "metal", [fonte[1]], haut=laiton[0])
    encre = t.un("ardoise")
    for k in range(4):
        with s.groupe(at(0, 0, 0, ry=k * math.pi / 2)):
            s.tube([(0, 2.35, 0.3, 0.27), (0, 2.35, 0.325, 0.27)], 16, "metal", laiton[0], bouts=(False, True), coupe=t.un("creme"))
            for q in range(4):
                a = q * math.pi / 2
                x, y = math.sin(a) * 0.2, 2.35 + math.cos(a) * 0.2
                boite(s, x - 0.018, x + 0.018, y - 0.018, y + 0.018, 0.325, 0.33, "etoffe", encre, tremble=0.0, sans="z-")
            _aiguilles(s, 0, 2.35, 0.333, 0.23, 10, 10, encre)
    for k in range(4):
        a = k * math.pi / 2 + math.pi / 4
        c, d = math.cos(a), math.sin(a)
        s.tube([(c * 0.06, 1.75, d * 0.06, 0.018), (c * 0.26, 1.68, d * 0.26, 0.018), (c * 0.38, 1.76, d * 0.38, 0.018)], 5, "metal", laiton[0], bouts=(False, True))
        _globe(s, c * 0.38, 1.87, d * 0.38, 0.11, t.un("verre_lampe"))
    return s, {"light": {"at": [0.0, 1.95, 0.0], "radius": float(e["lumiere"]["rayon"])}}


def table_journaux(e, t: Teintes):
    """Présentoir bas à journaux (1,2 m x 0,56 m): plateau penché de part et d'autre, quotidiens en
    éventail; il se lit des deux bancs."""
    s = Atelier(e["graine"])
    a = t.tons("acajou")
    for x in (-0.52, 0.52):
        boite(s, x - 0.03, x + 0.03, 0.0, 0.5, -0.24, 0.24, "bois", a[0], tremble=0.0)
    boite(s, -0.6, 0.6, 0.5, 0.55, -0.28, 0.28, "bois", a[1], tremble=0.0, sans="")
    boite(s, -0.5, 0.5, 0.18, 0.21, -0.2, 0.2, "bois", a[0], tremble=0.0, sans="")
    for x, z, ry, ton in ((-0.38, 0.02, 0.2, "creme"), (-0.02, -0.04, -0.15, "pierre_blonde"), (0.34, 0.03, 0.1, "creme")):
        with s.groupe(at(x, 0.55, z, ry=ry)):
            boite(s, -0.14, 0.14, 0.0, 0.02, -0.19, 0.19, "etoffe", t.un(ton), tremble=0.0)
            boite(s, -0.11, 0.11, 0.02, 0.023, -0.15, -0.09, "etoffe", t.un("ardoise"), tremble=0.0)
            boite(s, -0.11, 0.0, 0.02, 0.023, -0.05, 0.08, "etoffe", t.un("glace"), tremble=0.0)
    boite(s, -0.3, 0.2, 0.21, 0.29, -0.14, 0.14, "etoffe", t.un("creme"), tremble=0.0)
    return s, {}


def cartons_archives(e, t: Teintes):
    """Cartons d'archives ficelés, empilés de travers, étiquette « 5e » illisible sous la poussière."""
    s = Atelier(e["graine"])
    for x, y, z, w, h, d, ry in ((-0.16, 0.0, -0.1, 0.56, 0.34, 0.42, 0.05), (0.26, 0.0, 0.16, 0.36, 0.28, 0.4, -0.12), (-0.12, 0.34, -0.1, 0.48, 0.3, 0.38, -0.1), (-0.14, 0.64, -0.12, 0.4, 0.22, 0.34, 0.12)):
        with s.groupe(at(x, y, z, ry=ry)):
            boite(s, -w / 2, w / 2, 0.0, h, -d / 2, d / 2, "etoffe", t.un("toile_sac"), tremble=0.0)
            boite(s, -w / 2 - 0.01, w / 2 + 0.01, h - 0.07, h + 0.005, -d / 2 - 0.01, d / 2 + 0.01, "etoffe", t.un("cannage"), tremble=0.0)
            boite(s, -0.012, 0.012, 0.0, h + 0.012, -d / 2 - 0.016, d / 2 + 0.016, "etoffe", t.un("cuir"), tremble=0.0)
            boite(s, -w * 0.38, -w * 0.12, h * 0.3, h * 0.6, d / 2, d / 2 + 0.006, "etoffe", t.un("creme"), tremble=0.0, sans="z-")
    return s, {}


def tableau_services(e, t: Teintes):
    """Tableau des services (1,9 m x 1,5 m): dix étages en lettres blanches sur feutre vert, un
    numéro de laiton par ligne; la ligne du cinquième est vide."""
    s = Atelier(e["graine"])
    creme, laiton = t.un("creme"), t.un("laiton")
    trait = _cadre(s, t, 1.86, 0.85, 2.35, t.un("acajou"), t.un("compagnie_bas"))
    trait(-0.8, 0.8, 2.12, 2.25, t.un("moutarde"))
    trait(-0.45, 0.45, 2.165, 2.205, t.un("compagnie_bas"))
    longueurs = (0.42, 0.5, 0.36, 0.55, 0.0, 0.46, 0.38, 0.52, 0.44, 0.57, 0.4, 0.34)
    for k, l in enumerate(longueurs):
        x, y = (-0.8, 0.06)[k // 6], 2.0 - (k % 6) * 0.185
        trait(x, x + 0.1, y - 0.05, y + 0.05, laiton)
        if l:
            trait(x + 0.15, x + 0.15 + l, y - 0.02, y + 0.02, creme)
    return s, {}


def poste_pneumatique(e, t: Teintes):
    """Poste de tubes pneumatiques: coffre de fonte à trois bouches de laiton, tubes qui montent
    jusqu'au plafond et se coudent, corbeille de cartouches en cuir."""
    s = Atelier(e["graine"])
    laiton, vert = t.tons("laiton"), t.tons("compagnie")
    h = float(e["hauteur"])
    boite(s, -0.42, 0.42, 0.0, 0.95, -0.49, -0.1, "metal", vert[0], tremble=0.0)
    _panneaux(s, (-0.2, 0.2), 0.16, 0.12, 0.5, -0.1, "metal", vert[1])
    boite(s, -0.45, 0.45, 0.95, 1.0, -0.5, -0.04, "metal", laiton[1], tremble=0.0, sans="")
    for k, x in enumerate((-0.27, 0.0, 0.27)):
        haut = h - 0.12 - k * 0.16
        s.tube([(x, 1.0, -0.36, 0.085), (x, 1.06, -0.36, 0.085)], 8, "metal", laiton[1])
        s.tube([(x, 1.0, -0.36, 0.06), (x, 1.5, -0.36, 0.06)], 8, "vitre", t.un("verre"), bouts=(False, False))
        s.tube([(x, 1.5, -0.36, 0.066), (x, h, -0.36, 0.066)], 8, "metal", laiton[0], bouts=(False, True))
        for y in (1.5, 1.95 + k * 0.1, haut):
            s.tube([(x, y - 0.03, -0.36, 0.082), (x, y + 0.03, -0.36, 0.082)], 8, "metal", laiton[1], bouts=(True, True))
        colonne(s, x, -0.36, 1.16 + k * 0.08, 1.3 + k * 0.08, 0.063, 8, "etoffe", t.un("cuir"))
        s.tube([(x, 0.72, -0.1, 0.075), (x, 0.72, -0.05, 0.075)], 8, "metal", laiton[0], bouts=(False, True), coupe=t.un("ardoise"))
    boite(s, -0.3, 0.3, 0.52, 0.6, -0.1, 0.06, "metal", laiton[1], tremble=0.0)
    for k in range(3):
        barre(s, (-0.2 + k * 0.17, 0.635, 0.0), (-0.09 + k * 0.17, 0.635, 0.0), 0.035, 6, "etoffe", t.un("cuir"))
    return s, {}


def ascenseur(e, t: Teintes):
    """Ascenseur à grille (1,9 m x 2,9 m): cage de fonte, grille accordéon à losanges tirée devant la
    cabine d'acajou éclairée, demi-cadran d'étages et sa flèche au-dessus."""
    s = Atelier(e["graine"])
    fonte, laiton, acajou = t.tons("fonte"), t.tons("laiton"), t.tons("acajou")
    h = 2.45
    boite(s, -0.95, 0.95, 0.0, 0.04, -0.49, 0.3, "vitre", t.un("marbre", 2), tremble=0.0)
    boite(s, -0.72, 0.72, 0.04, h, -0.49, -0.45, "bois", acajou[1], tremble=0.0)
    boite(s, -0.6, 0.6, 1.0, 1.9, -0.45, -0.443, "vitre", t.un("miroir"), tremble=0.0, sans="z-")
    boite(s, -0.7, 0.7, 0.82, 0.88, -0.45, -0.4, "metal", laiton[0], tremble=0.0)
    s.tube([(0, 2.3, -0.2, 0.1), (0, 2.42, -0.2, 0.14)], 8, "flamme", t.un("verre_lampe"), bouts=(True, False))
    for c in (-1, 1):
        boite(s, *sorted((c * 0.72, c * 0.76)), 0.04, h, -0.49, 0.16, "bois", acajou[0], tremble=0.0)
        boite(s, *sorted((c * 0.76, c * 0.95)), 0.0, h + 0.1, -0.05, 0.24, "metal", fonte[0], tremble=0.0)
        boite(s, *sorted((c * 0.8, c * 0.91)), 0.3, h - 0.15, 0.24, 0.256, "metal", fonte[1], tremble=0.0, sans="z-")
    boite(s, -0.95, 0.95, h, h + 0.3, -0.49, 0.26, "metal", fonte[0], tremble=0.0, sans="")
    boite(s, -0.97, 0.97, h + 0.3, h + 0.36, -0.5, 0.3, "metal", laiton[1], tremble=0.0, sans="")
    # Grille accordéon: croisillons de laiton entre deux rails, tirée aux trois quarts.
    z = 0.19
    n = 6
    for k in range(n):
        x0, x1 = -0.72 + k * 0.19, -0.72 + (k + 1) * 0.19
        for j in range(4):
            y0 = 0.1 + j * 0.56
            barre(s, (x0, y0, z), (x1, y0 + 0.56, z), 0.011, 4, "metal", laiton[0], bouts=(False, False))
            barre(s, (x0, y0 + 0.56, z), (x1, y0, z), 0.011, 4, "metal", laiton[0], bouts=(False, False))
        barre(s, (x1, 0.06, z), (x1, h - 0.06, z), 0.014, 4, "metal", laiton[1], bouts=(False, False))
    # Cadran d'étages: demi-lune crème, dix crans, la flèche entre le quatre et le six.
    cy, zc = h + 0.03, 0.262
    arc = [(math.cos(a) * 0.26, cy + math.sin(a) * 0.24, zc) for a in (k * math.pi / 10 for k in range(11))]
    s.morceau([(0, cy, zc), *arc], [(0, k + 1, k + 2) for k in range(10)], "etoffe", t.un("creme"), coeur=(0, cy, zc - 1))
    for k in range(11):
        a = k * math.pi / 10
        c, d = math.cos(a), math.sin(a)
        if k in (0, 10) or k == 5:
            continue
        s.morceau([(c * q - d * g, cy + d * q * 0.92 + c * g, zc + 0.002) for q, g in ((0.19, -0.008), (0.19, 0.008), (0.24, 0.008), (0.24, -0.008))], [(0, 1, 2, 3)], "etoffe", t.un("ardoise"), coeur=(c, cy + d, zc - 1))
    s.morceau([(-0.02, cy + 0.01, zc + 0.004), (0.02, cy + 0.01, zc + 0.004), (-0.09, cy + 0.2, zc + 0.004)], [(0, 1, 2)], "etoffe", t.un("rouge_store"), coeur=(0, cy, zc - 1))
    return s, {}


def banc_hall(e, t: Teintes):
    """Banc d'administration (1,95 m): chêne verni, haut dossier à panneaux, joues galbées, écusson
    de laiton. Dos fini: on l'adosse à un autre."""
    s = Atelier(e["graine"])
    a = t.tons("acajou")
    for c in (-1, 1):
        s.morceau([(c * x, y, z) for x in (0.9, 0.97) for y, z in ((0, -0.4), (0, 0.2), (0.62, 0.2), (0.68, -0.05), (0.98, -0.3), (0.98, -0.4))],
                  [(0, 1, 2, 3, 4, 5), (6, 7, 8, 9, 10, 11), (1, 2, 8, 7), (2, 3, 9, 8), (3, 4, 10, 9), (4, 5, 11, 10), (5, 0, 6, 11)], "bois", a[0])
    boite(s, -0.9, 0.9, 0.4, 0.45, -0.32, 0.2, "bois", a[1], tremble=0.0, sans="")
    boite(s, -0.9, 0.9, 0.0, 0.4, 0.06, 0.1, "bois", a[0], tremble=0.0)
    boite(s, -0.9, 0.9, 0.0, 0.92, -0.39, -0.33, "bois", a[0], tremble=0.0)
    _panneaux(s, (-0.6, 0.0, 0.6), 0.25, 0.53, 0.84, -0.33, "bois", a[1])
    boite(s, -0.9, 0.9, 0.92, 0.97, -0.41, -0.3, "bois", a[1], tremble=0.0, sans="")
    s.octa(0.06, 0.05, 0.015, at(0, 0.69, -0.31), "metal", t.un("laiton"))
    return s, _assise(e)


def tapis_passage(e, t: Teintes):
    """Tapis de passage: laine rouge à double filet, sans franges."""
    s = Atelier(e["graine"])
    w, d = e["cases"]
    r = t.tons("tapis_rouge")
    w, d = w / 2 - float(e.get("jeu", 0.02)), d / 2 - float(e.get("retrait", 0.15))
    for k, (retrait, ton) in enumerate(((0.0, r[1]), (0.07, t.un("moutarde")), (0.11, r[0]))):
        y = 0.008 + k * 0.004
        boite(s, -w, w, 0.0 if k == 0 else y - 0.003, y, -d + retrait, d - retrait, "etoffe", ton, tremble=0.0)
    return s, {}


def mosaique(e, t: Teintes):
    """Médaillon de mosaïque incrusté dans le dallage (3 m): la roue à dix rayons de la Compagnie,
    un anneau par ton, à fleur de sol."""
    s = Atelier(e["graine"])
    tons = [t.un("compagnie"), t.un("moutarde"), t.un("marbre", 0), t.un("compagnie_bas"), t.un("marbre", 1)]
    n = 40

    def anneau(r0, r1, y, choisir):
        # Un anneau, un seul morceau: l'encre cerne les anneaux, pas chaque tesselle.
        v = [(math.cos(k * math.tau / n) * r, y, math.sin(k * math.tau / n) * r) for r in (r0, r1) for k in range(n)]
        f = [(k, n + k, n + (k + 1) % n, (k + 1) % n) if r0 > 0 else (0, n + k, n + (k + 1) % n) for k in range(n)]
        s.morceau(v, f, "etoffe", [choisir(k) for k in range(n)], coeur=(0, -5.0, 0))

    anneau(1.28, 1.46, 0.006, lambda k: tons[0])
    anneau(1.18, 1.28, 0.006, lambda k: tons[1])
    anneau(0.92, 1.18, 0.006, lambda k: tons[2] if k % 4 < 2 else tons[4])
    anneau(0.78, 0.92, 0.006, lambda k: tons[0])
    anneau(0.24, 0.78, 0.006, lambda k: tons[1] if k % 4 == 0 else tons[2])
    anneau(0.0, 0.24, 0.006, lambda k: tons[3])
    return s, {}


def potelets(e, t: Teintes):
    """File d'attente: deux potelets de laiton et un cordon rouge qui pend entre eux (1,9 m)."""
    s = Atelier(e["graine"])
    laiton = t.tons("laiton")
    for x in (-0.85, 0.85):
        with s.groupe(at(x, 0, 0)):
            revolution(s, [(0.0, 0.13), (0.03, 0.13), (0.06, 0.04)], 9, "metal", [laiton[1]], haut=laiton[1])
            colonne(s, 0, 0, 0.05, 0.9, 0.02, 6, "metal", laiton[0], haut=False)
            revolution(s, [(0.88, 0.03), (0.93, 0.045), (0.98, 0.02)], 8, "metal", [laiton[0]], haut=laiton[0])
    pts = [(-0.85 + 1.7 * q, 0.85 - 0.26 * (1 - (2 * q - 1) ** 2), 0.0, 0.024) for q in (k / 8 for k in range(9))]
    s.tube(pts, 6, "etoffe", t.un("moleskine"))
    return s, {}


def bureau_ministre(e, t: Teintes):
    """Bureau d'administration (1,9 m): deux caissons à tiroirs, plateau de cuir vert à filet."""
    s = Atelier(e["graine"])
    a, laiton = t.tons("acajou"), t.tons("laiton")
    for c in (-1, 1):
        boite(s, *sorted((c * 0.4, c * 0.9)), 0.0, 0.7, -0.4, 0.34, "bois", a[0], tremble=0.0)
        for y in (0.12, 0.33, 0.53):
            boite(s, c * 0.65 - 0.2, c * 0.65 + 0.2, y, y + 0.15, 0.34, 0.355, "bois", a[1], tremble=0.0, sans="z-")
            boite(s, c * 0.65 - 0.2, c * 0.65 + 0.2, y, y + 0.15, -0.415, -0.4, "bois", a[1], tremble=0.0, sans="z+")
            s.octa(0.018, 0.018, 0.018, at(c * 0.65, y + 0.075, 0.37), "metal", laiton[0])
    boite(s, -0.95, 0.95, 0.7, 0.75, -0.44, 0.4, "bois", a[1], tremble=0.0, sans="")
    boite(s, -0.8, 0.8, 0.75, 0.752, -0.34, 0.3, "etoffe", t.un("compagnie"), tremble=0.0)
    return s, {"top": 0.752}


def machine_ecrire(e, t: Teintes):
    """Machine à écrire: carrosserie laquée, clavier en gradins, chariot et feuille en cours."""
    s = Atelier(e["graine"])
    laque = t.tons("laque")
    v = [(x, y, z) for x in (-0.17, 0.17) for y, z in ((0.0, -0.16), (0.0, 0.17), (0.04, 0.17), (0.13, 0.0), (0.15, -0.16))]
    s.morceau(v, [(0, 1, 2, 3, 4), (5, 6, 7, 8, 9), (1, 2, 7, 6), (2, 3, 8, 7), (3, 4, 9, 8), (4, 0, 5, 9)], "metal", laque[1])
    for j in range(3):
        for i in range(6):
            s.octa(0.014, 0.01, 0.014, at(-0.12 + i * 0.048, 0.062 + j * 0.026, 0.13 - j * 0.045), "vitre", t.un("creme"))
    barre(s, (-0.21, 0.18, -0.1), (0.21, 0.18, -0.1), 0.026, 7, "metal", t.un("fer"))
    s.octa(0.025, 0.025, 0.025, at(0.225, 0.18, -0.1), "metal", t.un("laiton"))
    s.morceau([(-0.1, 0.19, -0.1), (0.1, 0.19, -0.1), (0.1, 0.36, -0.16), (-0.1, 0.36, -0.16)], [(0, 1, 2, 3)], "etoffe", t.un("creme"), double=True)
    return s, {}


def fichier_tiroirs(e, t: Teintes):
    """Fichier du personnel (1,9 m x 1,75 m): cinq rangs de six tiroirs, étiquettes et boutons."""
    s = Atelier(e["graine"])
    a, laiton = t.tons("acajou"), t.tons("laiton")
    boite(s, -0.95, 0.95, 0.0, 1.7, -0.49, 0.0, "bois", a[0], tremble=0.0)
    boite(s, -0.98, 0.98, 1.7, 1.76, -0.5, 0.04, "bois", a[1], tremble=0.0, sans="")
    for j in range(5):
        for i in range(6):
            x, y = -0.775 + i * 0.31, 0.22 + j * 0.31
            tire = 0.09 if (i, j) == (4, 2) else 0.014
            boite(s, x - 0.14, x + 0.14, y - 0.135, y + 0.135, 0.0, tire, "bois", a[1], tremble=0.0, sans="z-")
            boite(s, x - 0.07, x + 0.07, y + 0.02, y + 0.08, tire, tire + 0.006, "etoffe", t.un("creme"), tremble=0.0, sans="y- z-")
            boite(s, x - 0.03, x + 0.03, y - 0.06, y - 0.035, tire, tire + 0.02, "metal", laiton[0], tremble=0.0, sans="z-")
    return s, {}


def coffre_fort(e, t: Teintes):
    """Coffre-fort d'administration (1,55 m): fonte verte à filets de laiton, porte à gros gonds,
    volant à cinq branches et cadran de combinaison."""
    s = Atelier(e["graine"])
    vert, laiton = t.tons("compagnie"), t.tons("laiton")
    boite(s, -0.44, 0.44, 0.0, 0.12, -0.48, 0.14, "metal", t.un("laque"), tremble=0.0)
    boite(s, -0.42, 0.42, 0.12, 1.5, -0.48, 0.12, "metal", vert[0], tremble=0.0)
    boite(s, -0.45, 0.45, 1.5, 1.56, -0.49, 0.16, "metal", laiton[1], tremble=0.0, sans="")
    boite(s, -0.34, 0.34, 0.22, 1.4, 0.12, 0.16, "metal", vert[1], tremble=0.0, sans="z-")
    for y in (0.42, 1.2):
        barre(s, (0.37, y - 0.09, 0.16), (0.37, y + 0.09, 0.16), 0.03, 6, "metal", laiton[0])
    cy = 0.78
    s.tube([(-0.08, cy, 0.16, 0.03), (-0.08, cy, 0.24, 0.03)], 7, "metal", laiton[1], bouts=(False, True))
    for k in range(5):
        a = k * math.tau / 5 + 0.3
        barre(s, (-0.08, cy, 0.225), (-0.08 + math.cos(a) * 0.15, cy + math.sin(a) * 0.15, 0.225), 0.014, 5, "metal", laiton[0])
    s.tube([(-0.08, 1.16, 0.16, 0.07), (-0.08, 1.16, 0.185, 0.07)], 10, "metal", laiton[0], bouts=(False, True), coupe=t.un("creme"))
    return s, {}


def cabine_telephone(e, t: Teintes):
    """Cabine de téléphone à jetons (2,1 m): acajou vitré, porte entrouverte, appareil mural."""
    s = Atelier(e["graine"])
    a, laiton = t.tons("acajou"), t.tons("laiton")
    for x in (-0.44, 0.44):
        for z in (-0.46, 0.3):
            boite(s, x - 0.035, x + 0.035, 0.0, 1.95, z - 0.035, z + 0.035, "bois", a[0], tremble=0.0)
    boite(s, -0.44, 0.44, 0.0, 1.95, -0.49, -0.46, "bois", a[1], tremble=0.0)
    for c in (-1, 1):
        boite(s, c * 0.44 - 0.015, c * 0.44 + 0.015, 0.0, 0.8, -0.46, 0.3, "bois", a[1], tremble=0.0)
        boite(s, c * 0.44 - 0.008, c * 0.44 + 0.008, 0.8, 1.9, -0.42, 0.26, "vitre", t.un("verre"), tremble=0.0)
    boite(s, -0.48, 0.48, 1.9, 2.09, -0.5, 0.35, "bois", a[0], tremble=0.0, sans="")
    boite(s, -0.38, 0.38, 1.94, 2.05, 0.35, 0.36, "metal", t.un("compagnie"), tremble=0.0, sans="z-")
    boite(s, -0.27, 0.27, 1.98, 2.015, 0.36, 0.366, "etoffe", t.un("creme"), tremble=0.0, sans="z-")
    boite(s, -0.15, 0.15, 1.15, 1.6, -0.46, -0.32, "metal", t.un("laque"), tremble=0.0)
    s.tube([(0, 1.45, -0.32, 0.07), (0, 1.45, -0.305, 0.07)], 9, "metal", laiton[0], bouts=(False, True), coupe=t.un("creme"))
    s.tube([(-0.2, 1.3, -0.36, 0.035), (-0.2, 1.36, -0.36, 0.018), (-0.2, 1.5, -0.36, 0.018), (-0.2, 1.56, -0.36, 0.035)], 6, "metal", t.un("fer"), bouts=(True, True))
    boite(s, -0.2, 0.3, 0.98, 1.02, -0.46, -0.2, "bois", a[0], tremble=0.0, sans="")
    # Porte vitrée, poussée à demi vers le dehors sans quitter la case.
    with s.groupe(at(-0.4, 0.0, 0.31, ry=-0.2)):
        boite(s, 0.0, 0.78, 0.04, 0.8, -0.015, 0.015, "bois", a[1], tremble=0.0, sans="")
        boite(s, 0.05, 0.73, 0.84, 1.8, -0.008, 0.008, "vitre", t.un("glace"), tremble=0.0, sans="")
        for x0, x1 in ((0.0, 0.05), (0.73, 0.78)):
            boite(s, x0, x1, 0.8, 1.85, -0.018, 0.018, "bois", a[0], tremble=0.0)
        s.octa(0.025, 0.025, 0.03, at(0.7, 0.95, 0.03), "metal", laiton[0])
    return s, {}


def buste(e, t: Teintes):
    """Le fondateur de la Compagnie: buste de bronze à favoris et casquette de chef de train, sur
    un piédestal de marbre à plaque de laiton. Visage du studio, personne de réel."""
    s = Atelier(e["graine"])
    m, b, laiton = t.tons("marbre"), t.tons("bronze"), t.tons("laiton")
    boite(s, -0.34, 0.34, 0.0, 0.14, -0.34, 0.34, "vitre", m[2], tremble=0.0)
    boite(s, -0.26, 0.26, 0.14, 1.02, -0.26, 0.26, "vitre", m[1], tremble=0.0)
    boite(s, -0.32, 0.32, 1.02, 1.1, -0.32, 0.32, "vitre", m[2], tremble=0.0, sans="")
    boite(s, -0.19, 0.19, 0.55, 0.82, 0.26, 0.272, "metal", laiton[0], tremble=0.0, sans="z-")
    for y in (0.62, 0.68, 0.74):
        boite(s, -0.13, 0.13, y - 0.012, y + 0.012, 0.272, 0.276, "etoffe", t.un("ardoise"), tremble=0.0, sans="z-")
    s.tube([(0, 1.1, 0, 0.13), (0, 1.16, 0, 0.1), (0, 1.22, 0, 0.17), (0, 1.36, 0, 0.23), (0, 1.44, 0, 0.12), (0, 1.5, 0, 0.075)], 9, "metal", b[0], bouts=(False, False))
    s.tube([(0, 1.46, 0.0, 0.07), (0, 1.52, 0.01, 0.105), (0, 1.62, 0.01, 0.12), (0, 1.7, 0.0, 0.11)], 9, "metal", b[1], bouts=(False, True))
    s.octa(0.025, 0.035, 0.035, at(0, 1.6, 0.135), "metal", b[1])
    for c in (-1, 1):
        s.octa(0.035, 0.07, 0.05, at(c * 0.1, 1.55, 0.05), "metal", b[0])
        boite(s, c * 0.16 - 0.05, c * 0.16 + 0.05, 1.38, 1.41, -0.06, 0.08, "metal", laiton[0], tremble=0.0)
    s.tube([(0, 1.69, 0, 0.115), (0, 1.74, 0, 0.115), (0, 1.79, 0, 0.15), (0, 1.82, 0, 0.13)], 9, "metal", b[0], bouts=(False, True))
    s.morceau([(-0.1, 1.7, 0.09), (0.1, 1.7, 0.09), (0.07, 1.68, 0.19), (-0.07, 1.68, 0.19)], [(0, 1, 2, 3)], "metal", b[0], double=True)
    return s, {}


def vitrine_maquette(e, t: Teintes):
    """Vitrine de la maquette (1,9 m): socle d'acajou, une petite locomotive verte de la Compagnie
    et son tender sur leur voie, sous une cage de verre aux arêtes de laiton."""
    s = Atelier(e["graine"])
    a, laiton, vert = t.tons("acajou"), t.tons("laiton"), t.tons("compagnie")
    boite(s, -0.95, 0.95, 0.0, 0.78, -0.4, 0.4, "bois", a[0], tremble=0.0)
    for z, sens in ((0.4, 1), (-0.418, -1)):
        _panneaux(s, (-0.62, 0.0, 0.62), 0.26, 0.14, 0.66, z, "bois", a[1])
    boite(s, -0.97, 0.97, 0.78, 0.82, -0.42, 0.42, "bois", a[1], tremble=0.0, sans="")
    boite(s, -0.85, 0.85, 0.82, 0.84, -0.18, 0.18, "etoffe", t.un("pierre"), tremble=0.0)
    for z in (-0.09, 0.09):
        boite(s, -0.85, 0.85, 0.84, 0.855, z - 0.008, z + 0.008, "metal", t.un("fer"), tremble=0.0)
    fer = t.un("laque")
    s.tube([(-0.62, 1.06, 0, 0.1), (0.05, 1.06, 0, 0.1)], 9, "metal", vert[0], bouts=(True, True), coupe=fer)
    boite(s, -0.64, 0.36, 0.93, 0.97, -0.12, 0.12, "metal", fer, tremble=0.0, sans="")
    boite(s, 0.05, 0.32, 0.97, 1.22, -0.12, 0.12, "metal", vert[1], tremble=0.0)
    boite(s, 0.02, 0.36, 1.22, 1.24, -0.14, 0.14, "metal", fer, tremble=0.0, sans="")
    colonne(s, -0.52, 0, 1.15, 1.29, 0.03, 7, "metal", fer, r1=0.045)
    s.octa(0.045, 0.05, 0.045, at(-0.25, 1.17, 0), "metal", laiton[0])
    boite(s, 0.42, 0.74, 0.95, 1.1, -0.11, 0.11, "metal", vert[0], tremble=0.0, dessus=fer)
    for z in (-0.115, 0.115):
        for x, r in ((-0.5, 0.05), (-0.28, 0.085), (-0.08, 0.085), (0.12, 0.085), (0.5, 0.05), (0.66, 0.05)):
            s.tube([(x, 0.855 + r, z - 0.012, r), (x, 0.855 + r, z + 0.012, r)], 9, "metal", t.un("rouge_store"), bouts=(True, True))
    # Cage: arêtes seules, plus deux reflets; un verre plein cacherait la locomotive sous l'encre.
    y1 = 1.42
    for x in (-0.9, 0.9):
        for z in (-0.36, 0.36):
            barre(s, (x, 0.82, z), (x, y1, z), 0.013, 4, "metal", laiton[0])
        barre(s, (x, y1, -0.36), (x, y1, 0.36), 0.013, 4, "metal", laiton[0])
    for z in (-0.36, 0.36):
        barre(s, (-0.9, y1, z), (0.9, y1, z), 0.013, 4, "metal", laiton[0])
    boite(s, -0.2, 0.2, 0.7, 0.76, 0.42, 0.428, "metal", laiton[0], tremble=0.0, sans="z-")
    return s, {}


def radiateur(e, t: Teintes):
    """Radiateur de fonte à neuf éléments, tablette de marbre: le chauffage central d'un immeuble de
    ville, à la place du poêle."""
    s = Atelier(e["graine"])
    f = t.tons("fonte_claire") + t.tons("fonte")
    for k in range(9):
        x = -0.36 + k * 0.09
        boite(s, x - 0.034, x + 0.034, 0.1, 0.74, -0.44, -0.24, "metal", f[k % 2], tremble=0.0)
    for x in (-0.36, 0.36):
        boite(s, x - 0.03, x + 0.03, 0.0, 0.1, -0.42, -0.26, "metal", f[1], tremble=0.0)
    boite(s, -0.44, 0.44, 0.78, 0.82, -0.49, -0.18, "vitre", t.un("marbre", 0), tremble=0.0, sans="")
    barre(s, (0.4, 0.2, -0.34), (0.47, 0.2, -0.34), 0.02, 5, "metal", t.un("laiton"))
    s.tube([(0.45, 0.2, -0.34, 0.035), (0.45, 0.24, -0.34, 0.035)], 7, "metal", t.un("rouge_store"), bouts=(False, True))
    return s, {}


def porte_parapluies(e, t: Teintes):
    """Porte-parapluies du hall: baquet de laiton ajouré, cinq parapluies oubliés, une étiquette."""
    s = Atelier(e["graine"])
    laiton = t.tons("laiton")
    revolution(s, [(0.0, 0.17), (0.03, 0.17), (0.03, 0.15), (0.5, 0.18), (0.54, 0.2)], 9, "metal", [laiton[1], laiton[0]], haut=t.un("laque"))
    tons = t.tons("manteaux")
    for k in range(5):
        a = k * math.tau / 5
        c, d = math.cos(a), math.sin(a)
        s.tube([(c * 0.05, 0.5, d * 0.05, 0.03), (c * 0.13, 0.82, d * 0.13, 0.03), (c * 0.145, 0.9, d * 0.145, 0.01)], 5, "etoffe", tons[k % len(tons)])
        s.tube([(c * 0.145, 0.88, d * 0.145, 0.011), (c * 0.16, 1.0, d * 0.16, 0.013), (c * 0.2, 1.03, d * 0.2, 0.013), (c * 0.22, 0.98, d * 0.22, 0.013)], 5, "bois", t.un("bois_courbe"), bouts=(False, True))
    boite(s, -0.08, 0.08, 0.26, 0.36, 0.175, 0.185, "etoffe", t.un("creme"), tremble=0.0)
    return s, {}


SORTES = {
    "chaise-bistrot": chaise_bistrot,
    "table-brasserie": table_brasserie,
    "gueridon": gueridon,
    "zinc": zinc,
    "zinc-caisse": zinc_caisse,
    "tabouret-bar": tabouret_bar,
    "arriere-bar": arriere_bar,
    "banquette": banquette,
    "grand-miroir": grand_miroir,
    "pateres": pateres,
    "porte-manteau": porte_manteau,
    "vestiaire": vestiaire,
    "ardoise-murale": ardoise_murale,
    "palmier": palmier,
    "desserte": desserte,
    "lampadaire-globes": lampadaire_globes,
    "caillebotis": caillebotis,
    "fourneau": fourneau,
    "table-preparation": table_preparation,
    "billot": billot,
    "casserolier": casserolier,
    "glaciere": glaciere,
    "garde-manger": garde_manger,
    "poubelle": poubelle,
    "cagettes": cagettes,
    "casier-bouteilles": casier_bouteilles,
    "colonne-marbre": colonne_marbre,
    "pilastre": pilastre,
    "grande-horloge": grande_horloge,
    "horloge-pied": horloge_pied,
    "table-journaux": table_journaux,
    "cartons-archives": cartons_archives,
    "tableau-services": tableau_services,
    "poste-pneumatique": poste_pneumatique,
    "ascenseur": ascenseur,
    "banc-hall": banc_hall,
    "tapis-passage": tapis_passage,
    "mosaique": mosaique,
    "potelets": potelets,
    "bureau-ministre": bureau_ministre,
    "machine-ecrire": machine_ecrire,
    "fichier-tiroirs": fichier_tiroirs,
    "cabine-telephone": cabine_telephone,
    "coffre-fort": coffre_fort,
    "buste": buste,
    "vitrine-maquette": vitrine_maquette,
    "radiateur": radiateur,
    "porte-parapluies": porte_parapluies,
}
