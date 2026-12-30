"""Les formes de la ferme: la vache, le veau, le banc de ruches, l'enfumoir (numpy seul).

Une fonction par `sorte` (`SORTES`). Repère: +z vers l'avant (au sud, comme toute façade), y vers le
haut, en mètres. Même atelier de formes que les récoltables d'Aubrune.

La vache marche sans pièce de plus: chaque jambe est un fût droit, à part du ventre, sa hanche et son
genou à la même hauteur que ses voisines (`ALLURE`), pour que `src/rendu/circulation/allure.ts` la
fasse balancer comme celles du cheval de fiacre. La tête et la queue sont des parties mobiles
(`noeud`): la tête se baisse pour brouter, la queue chasse les mouches.
"""

from __future__ import annotations

import math
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(ICI, "..", "recoltables-aubrune"))
sys.path.insert(0, os.path.join(ICI, "..", "mobilier-ville"))

import numpy as np  # noqa: E402

from amenagements import boite  # noqa: E402
from formes import Atelier, at, hexa  # noqa: E402
from ville import Teintes  # noqa: E402

# Ce que lira l'allure (m): hanche et genou, jambes (x, z) et leur tour dans la foulée. Au pas, une
# vache pose un pied à la fois: arrière gauche, avant gauche, arrière droit, avant droit.
ALLURE = {
    "vache": {"hanche": 0.74, "genou": 0.4, "x": 0.21, "avant": 0.52, "arriere": -0.62, "foulee": 1.45},
    "veau": {"hanche": 0.5, "genou": 0.27, "x": 0.12, "avant": 0.26, "arriere": -0.3, "foulee": 0.8},
}


class Robe:
    def __init__(self, r: dict, t: Teintes):
        self.fond, self.tache, self.raie, self.dos = (hexa(r[k]) for k in ("fond", "tache", "raie", "dos"))
        self.mufle = t.un("mufle", r["mufle"])


def _anneau(z, w, haut, bas, plat=0.5, biais=0.0, rang=0):
    """Une coupe à huit pans: dos plat, flancs droits, ventre étroit. Dans l'ordre, du dos droit au dos
    gauche: la bande 7 est le dessus, 1 et 5 les flancs, 3 le ventre. `plat`: largeur du dos (parts de
    `w`), large aux hanches, étroit au garrot. `biais`: les sommets avancent ou reculent d'autant, pour
    que le bord d'une tache ne soit jamais une coupe droite."""
    h = haut - bas
    droite = [(plat * w, haut), (w, haut - 0.2 * h), (0.94 * w, bas + 0.3 * h), (0.5 * w, bas)]
    pts = [(x, y) for x, y in droite] + [(-x, y) for x, y in reversed(droite)]
    return [(x, y, z + biais * math.sin(rang * 2.3 + k * 1.9)) for k, (x, y) in enumerate(pts)]


def _corps(s: Atelier, coupes, robe: Robe, plaques, dos):
    """Le tronc: des coupes reliées, fermé aux deux bouts. `plaques`: (tronçon, bande) des taches des
    flancs; `dos`: tronçons dont le dessus porte une plaque."""
    pts = []
    for i, c in enumerate(coupes):
        dedans = 0 < i < len(coupes) - 1
        pts += _anneau(*c, biais=0.09 if plaques and dedans else 0.0, rang=i)
    faces, teintes = [], []
    for i in range(len(coupes) - 1):
        for k in range(8):
            a, b = i * 8 + k, i * 8 + (k + 1) % 8
            faces.append((a, b, b + 8, a + 8))
            if k == 7:
                teintes.append(robe.dos if i in dos else robe.raie)
            else:
                teintes.append(robe.tache if (i, k) in plaques else robe.fond)
    n = len(pts)
    faces += [tuple(range(8)), tuple(range(n - 8, n))]
    teintes += [robe.fond, robe.fond]
    milieu = coupes[len(coupes) // 2]
    s.morceau(pts, faces, "etoffe", teintes, coeur=(0, (milieu[2] + milieu[3]) / 2, milieu[0]))


def _jambes(s: Atelier, a: dict, robe: Robe, sabot, rayons):
    """Quatre fûts: hanche, genou, sabot. Droits au repos: la pose les plie."""
    cuisse, genou, bas = rayons
    for z, fort in ((a["avant"], 1.0), (a["arriere"], 1.25)):
        for cote in (-1, 1):
            x = cote * a["x"]
            s.tube([(x, a["hanche"], z, cuisse * fort), (x, a["genou"], z, genou), (x, 0.09, z, bas)], 5, "etoffe", robe.fond, bouts=(True, False))
            s.tube([(x, 0.1, z, bas * 1.1), (x, 0.0, z + 0.015, bas * 1.4)], 5, "etoffe", sabot, bouts=(True, False))


def _oreille(s: Atelier, t: Teintes, robe: Robe, pivot, e, cote, oreille):
    """Une oreille, `oreille`: longueur et demi-largeur."""
    long, large = oreille
    x, y, z = (cote * 0.1 * e, pivot[1] + 0.16 * e, pivot[2] + 0.32 * e)
    s.morceau([(x, y, z), (x + cote * long * 0.55, y + 0.01, z + large), (x + cote * long, y - 0.06, z), (x + cote * long * 0.5, y + 0.03, z - large)], [(0, 1, 2, 3)], "etoffe", robe.tache, double=True, envers=t.un("oreille"))


def _tete(s: Atelier, t: Teintes, robe: Robe, ident, pivot, e, cornes: bool, oreille, mobiles: bool):
    """Encolure, crâne en coin et mufle carré; `e`: échelle du crâne. `mobiles`: chaque oreille est une
    pièce portée par la tête, qui tourne à sa racine (axe y): en avant, la bête est tranquille; en arrière,
    elle va bouger. Sinon elles font corps avec la tête."""
    px, py, pz = pivot
    with s.noeud(f"{ident}-tete", pivot, axe="x", baissee=74, levee=0):
        s.tube([(0, py - 0.03 * e, pz - 0.12 * e, 0.2 * e), (0, py + 0.05 * e, pz + 0.2 * e, 0.15 * e), (0, py + 0.09 * e, pz + 0.38 * e, 0.12 * e)], 6, "etoffe", robe.fond, bouts=(True, False))
        zc, yc = pz + 0.34 * e, py + 0.12 * e
        coupes = [(zc - 0.06 * e, 0.11 * e, yc + 0.12 * e, yc - 0.1 * e), (zc + 0.1 * e, 0.12 * e, yc + 0.1 * e, yc - 0.13 * e), (zc + 0.32 * e, 0.075 * e, yc - 0.03 * e, yc - 0.17 * e), (zc + 0.42 * e, 0.09 * e, yc - 0.06 * e, yc - 0.19 * e)]
        pts, faces, teintes = [], [], []
        for z, w, haut, bas in coupes:
            pts += [(w * 0.8, haut, z), (w, (haut + bas) / 2, z), (w * 0.7, bas, z), (-w * 0.7, bas, z), (-w, (haut + bas) / 2, z), (-w * 0.8, haut, z)]
        for i in range(3):
            for k in range(6):
                a, b = i * 6 + k, i * 6 + (k + 1) % 6
                faces.append((a, b, b + 6, a + 6))
                # Le chanfrein suit la raie: une vache à dos clair a la face claire.
                teintes.append(robe.mufle if i == 2 else robe.raie if k == 5 else robe.tache if i == 0 else robe.fond)
        faces += [tuple(range(6)), tuple(range(18, 24))]
        teintes += [robe.tache, robe.mufle]
        s.morceau(pts, faces, "etoffe", teintes, coeur=(0, yc - 0.04 * e, zc + 0.15 * e))
        for cote in (-1, 1):
            if not mobiles:
                _oreille(s, t, robe, pivot, e, cote, oreille)
            oeil = [(cote * 0.121 * e, yc + 0.03 * e, zc + 0.07 * e), (cote * 0.121 * e, yc - 0.015 * e, zc + 0.1 * e), (cote * 0.112 * e, yc + 0.03 * e, zc + 0.14 * e)]
            s.morceau(oeil, [(0, 1, 2)], "etoffe", t.un("oeil"), coeur=(0, yc, zc + 0.1 * e))
            if cornes:
                clair, fonce = t.tons("corne")
                b = (cote * 0.08 * e, yc + 0.1 * e, zc - 0.04 * e)
                m = (b[0] + cote * 0.13, b[1] + 0.05, b[2] + 0.03)
                s.tube([(*b, 0.03), (*m, 0.024)], 4, "etoffe", clair, bouts=(False, False))
                s.tube([(*m, 0.024), (m[0] + cote * 0.03, m[1] + 0.11, m[2] + 0.04, 0.005)], 4, "etoffe", fonce, bouts=(False, False))
    for cote, nom in ((1, "g"), (-1, "d")) if mobiles else ():
        racine = (cote * 0.1 * e, py + 0.16 * e, pz + 0.32 * e)
        with s.noeud(f"{ident}-oreille-{nom}", racine, axe="y", porteur=f"{ident}-tete"):
            _oreille(s, t, robe, pivot, e, cote, oreille)


def _queue(s: Atelier, robe: Robe, ident, y, z, long):
    """La queue pend droit sous son pivot; le toupet la rend visible d'en haut."""
    with s.noeud(f"{ident}-queue", (0.0, y, z), axe="z", debattement=35):
        s.tube([(0, y, z, 0.032), (0, y - long * 0.12, z - 0.07, 0.026), (0, y - long * 0.8, z - 0.09, 0.016)], 4, "etoffe", robe.fond, bouts=(True, False))
        s.octa(0.05, long * 0.16, 0.05, at(0, y - long * 0.88, z - 0.09), "etoffe", robe.tache)


def vache(e: dict, t: Teintes, robe: Robe):
    s = Atelier(e["graine"])
    a = ALLURE["vache"]
    # (z, demi-largeur, dos, ventre): croupe carrée, hanches larges, creux du dos, ventre bas, garrot.
    coupes = [(-0.95, 0.24, 1.29, 0.86, 0.6), (-0.84, 0.33, 1.35, 0.72, 0.7), (-0.5, 0.4, 1.36, 0.64, 0.74), (-0.08, 0.39, 1.27, 0.53, 0.45), (0.3, 0.36, 1.28, 0.56, 0.42), (0.6, 0.27, 1.37, 0.64, 0.4), (0.78, 0.17, 1.29, 0.78, 0.5)]
    plaques = {(0, 0), (1, 0), (1, 1), (1, 6), (2, 5), (2, 6), (3, 6), (3, 0), (4, 0), (4, 1), (4, 2), (5, 5), (5, 6)}
    _corps(s, coupes, robe, plaques, {1, 4})
    _jambes(s, a, robe, t.un("sabot"), (0.115, 0.062, 0.045))
    # Le pis, entre les cuisses, à la hauteur d'un seau: c'est lui qu'on vient chercher.
    clair, fonce = t.tons("pis")
    s.morceau([(-0.13, 0.68, -0.2), (0.13, 0.68, -0.2), (0.15, 0.68, -0.5), (-0.15, 0.68, -0.5), (-0.08, 0.48, -0.26), (0.08, 0.48, -0.26), (0.09, 0.48, -0.45), (-0.09, 0.48, -0.45)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)], "etoffe", clair, coeur=(0, 0.62, -0.35))
    for x in (-0.055, 0.055):
        for z in (-0.29, -0.42):
            s.morceau([(x - 0.018, 0.49, z - 0.015), (x + 0.018, 0.49, z - 0.015), (x, 0.49, z + 0.02), (x, 0.41, z)], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], "etoffe", fonce)
    _tete(s, t, robe, e["ident"], (0.0, 1.1, 0.7), 1.4, True, (0.27, 0.085), True)
    _queue(s, robe, e["ident"], 1.26, -0.9, 0.75)
    return s


def veau(e: dict, t: Teintes, robe: Robe):
    """Pas une vache réduite: jambes hautes, corps court, tête grosse, ni cornes ni pis."""
    s = Atelier(e["graine"])
    a = ALLURE["veau"]
    coupes = [(-0.45, 0.1, 0.78, 0.58), (-0.36, 0.17, 0.83, 0.48), (-0.05, 0.19, 0.82, 0.45), (0.24, 0.17, 0.84, 0.47), (0.38, 0.1, 0.81, 0.55)]
    _corps(s, coupes, robe, set(), set())
    _jambes(s, a, robe, t.un("sabot"), (0.07, 0.045, 0.034))
    _tete(s, t, robe, e["ident"], (0.0, 0.72, 0.32), 0.8, False, (0.2, 0.07), False)
    _queue(s, robe, e["ident"], 0.77, -0.43, 0.38)
    return s


def _plat(s: Atelier, w, d, y, z, mat, teinte):
    """Un rectangle à plat, vu de dessus: demi-largeur `w`, demi-profondeur `d`."""
    s.morceau([(-w, y, z - d), (w, y, z - d), (w, y, z + d), (-w, y, z + d)], [(0, 1, 2, 3)], mat, teinte, coeur=(0, y - 1, z))


def ruches(e: dict, t: Teintes, _robe):
    """Banc de 2,6 m, trois ruches de 50 cm tournées de 45 degrés: corps, hausse, toit de zinc
    débordant, planche d'envol et entrée sombre du côté du vol."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_ruche")
    for z in (-0.2, 0.2):
        boite(s, -1.3, 1.3, 0.34, 0.42, z - 0.05, z + 0.05, "bois", bois[0], tremble=0.004)
    for x in (-1.12, 0.0, 1.12):
        boite(s, x - 0.05, x + 0.05, 0.0, 0.34, -0.24, 0.24, "bois", bois[1], tremble=0.0)
    for rang, (x, nom, haut) in enumerate(((-0.88, "ruche_blanche", 0.44), (0.0, "ruche_bleue", 0.5), (0.88, "ruche_ocre", 0.38)), 1):
        with s.groupe(at(x, 0.42, 0.0, ry=math.pi / 4)):
            teinte = t.un(nom)
            boite(s, -0.2, 0.2, 0.0, 0.05, -0.2, 0.27, "bois", bois[1], tremble=0.0)
            boite(s, -0.2, 0.2, 0.05, haut, -0.2, 0.2, "bois", teinte, tremble=0.0)
            # La ligne entre le corps et la hausse, celle qu'on lève au printemps.
            boite(s, -0.21, 0.21, 0.28, 0.305, -0.21, 0.21, "bois", bois[1], tremble=0.0, sans="")
            # Toit enlevé: le creux sombre et trois têtes de cadre. Posé, il les cache.
            _plat(s, 0.17, 0.17, haut + 0.004, 0.0, "bois", t.un("entree"))
            for k in (-1, 0, 1):
                _plat(s, 0.15, 0.022, haut + 0.012, k * 0.1, "bois", bois[0])
            with s.noeud(f"{e['ident']}-toit-{rang}", (x, 0.42 + haut, 0.0)):
                s.box(0.47, 0.07, 0.47, at(0, haut + 0.035, 0), "metal", t.un("toit_ruche", 1), tremble=0.0, sans="", dessus=t.un("toit_ruche"))
            s.morceau([(-0.1, 0.055, 0.203), (0.1, 0.055, 0.203), (0.1, 0.095, 0.203), (-0.1, 0.095, 0.203)], [(0, 1, 2, 3)], "bois", t.un("entree"), coeur=(0, 0.07, 0.0))
    return s


def _en_main(s: Atelier, prise):
    """Met l'origine dans la main. À la fin seulement: l'atelier ramène au sol ce qui passe dessous."""
    s.tris = [(mat, p - np.array(prise), n, c) for mat, p, n, c in s.tris]
    return s


def cadre(e: dict, t: Teintes, _robe):
    """Un cadre de 42 cm sur 25, tenu par les deux bouts de sa barre du haut: l'origine est au milieu de
    cette barre. Cire des deux côtés, bois sur la tranche."""
    s = Atelier(e["graine"])
    bois = t.tons("bois_ruche")
    s.box(0.42, 0.02, 0.026, at(0, 0.24, 0), "bois", bois[0], tremble=0.0, sans="")
    w, haut, bas, d = 0.18, 0.23, 0.0, 0.011
    pts = [(x, y, z) for z in (d, -d) for x, y in ((-w, bas), (w, bas), (w, haut), (-w, haut))]
    cire = t.un("cire")
    s.morceau(pts, [(0, 1, 2, 3), (5, 4, 7, 6), (0, 4, 5, 1), (1, 5, 6, 2), (3, 2, 6, 7), (4, 0, 3, 7)], "bois", [cire, cire] + [bois[1]] * 4, coeur=(0, 0.115, 0))
    return _en_main(s, (0.0, 0.24, 0.0))


# Milieu du soufflet, là où la main le serre (m, depuis le dessous du fût).
PRISE_ENFUMOIR = (0.0, 0.1, -0.075)


def enfumoir(e: dict, t: Teintes, _robe):
    """Fût de fer-blanc, couvercle en bec, soufflet de cuir entre deux planchettes. On le tient par le
    soufflet: l'origine y est (`PRISE`), pouce en haut, bec vers l'avant, comme les outils en main."""
    s = Atelier(e["graine"])
    clair, fonce = t.tons("fer_blanc")
    s.tube([(0, 0.0, 0.03, 0.052), (0, 0.17, 0.03, 0.052)], 8, "metal", clair, bouts=(False, False))
    s.tube([(0, 0.165, 0.03, 0.056), (0, 0.185, 0.03, 0.056), (0, 0.235, 0.05, 0.034), (0, 0.27, 0.1, 0.016)], 8, "metal", fonce, bouts=(True, True))
    bois = t.tons("bois_ruche")
    cuir = t.tons("cuir")
    boite(s, -0.045, 0.045, 0.02, 0.18, -0.045, -0.033, "bois", bois[0], tremble=0.0, sans="")
    s.morceau([(-0.04, 0.03, -0.045), (0.04, 0.03, -0.045), (0.04, 0.17, -0.045), (-0.04, 0.17, -0.045), (-0.04, 0.035, -0.07), (0.04, 0.035, -0.07), (0.04, 0.17, -0.105), (-0.04, 0.17, -0.105)], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "etoffe", cuir[0])
    s.morceau([(-0.045, 0.02, -0.07), (0.045, 0.02, -0.07), (0.045, 0.18, -0.108), (-0.045, 0.18, -0.108), (-0.045, 0.02, -0.082), (0.045, 0.02, -0.082), (0.045, 0.18, -0.12), (-0.045, 0.18, -0.12)], [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "bois", bois[1])
    return _en_main(s, PRISE_ENFUMOIR)


SORTES = {"vache": vache, "veau": veau, "ruches": ruches, "cadre": cadre, "enfumoir": enfumoir}
