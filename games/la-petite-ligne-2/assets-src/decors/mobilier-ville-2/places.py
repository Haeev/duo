"""Formes du mobilier des places d'Hautefonte (numpy seul), suite de `../mobilier-ville/ville.py`.

Mêmes règles: x vers l'est, y vers le haut, z vers le sud (la façade d'une fiche de meuble), en
mètres, origine au pied et au milieu de l'emprise; un ton en aplat par morceau; pas de dessous.
Chaque sorte est une fonction `(entree, teintes) -> (atelier, notice)`, rangée dans `SORTES`.
"""

from __future__ import annotations

import math
import os
import sys

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
for voisin in ("mobilier-ville", "recoltables-aubrune"):
    sys.path.insert(0, os.path.join(ICI, "..", voisin))

import ville  # noqa: E402
from amenagements import anneau, barre, boite, orientees  # noqa: E402
from formes import OCTA_F, OCTA_V, Atelier, at  # noqa: E402
from mobilier import revolution  # noqa: E402
from ville import Teintes  # noqa: E402

# Lettres et chiffres en bâtons (rectangles x0, y0, x1, y1 dans un carré unité): celles de
# `ville.py`, plus ce que disent la gare, la réclame et les portes du siège.
SIGNES = {
    **ville.LETTRES,
    "A": [(0, 0, 0.28, 1), (0.72, 0, 1, 1), (0.28, 0.8, 0.72, 1), (0.28, 0.34, 0.72, 0.54)],
    "B": [(0, 0, 0.3, 1), (0.3, 0.8, 0.88, 1), (0.3, 0.41, 0.88, 0.59), (0.3, 0, 0.88, 0.2), (0.7, 0.59, 1, 0.8), (0.7, 0.2, 1, 0.41)],
    "L": [(0, 0, 0.3, 1), (0.3, 0, 1, 0.22)],
    "R": [(0, 0, 0.3, 1), (0.3, 0.8, 1, 1), (0.3, 0.4, 0.86, 0.6), (0.7, 0.6, 1, 0.8), (0.62, 0, 0.95, 0.4)],
    "T": [(0, 0.78, 1, 1), (0.35, 0, 0.65, 0.78)],
    "0": ville.LETTRES["O"],
    "1": [(0.42, 0, 0.74, 1), (0.14, 0.7, 0.42, 0.88)],
    "2": [(0, 0.8, 1, 1), (0, 0.4, 1, 0.6), (0, 0, 1, 0.2), (0.7, 0.6, 1, 0.8), (0, 0.2, 0.3, 0.4)],
    "3": [(0.7, 0, 1, 1), (0, 0.8, 0.7, 1), (0.15, 0.4, 0.7, 0.6), (0, 0, 0.7, 0.2)],
    "4": [(0.6, 0, 0.9, 1), (0, 0.3, 0.6, 0.5), (0, 0.5, 0.28, 1)],
    "5": ville.LETTRES["S"],
    "6": [(0, 0, 0.3, 1), (0.3, 0.8, 1, 1), (0.3, 0.4, 1, 0.6), (0.3, 0, 1, 0.2), (0.7, 0.2, 1, 0.4)],
    "7": [(0, 0.78, 1, 1), (0.62, 0, 0.94, 0.78)],
    "8": [(0, 0, 0.3, 1), (0.7, 0, 1, 1), (0.3, 0.8, 0.7, 1), (0.3, 0.4, 0.7, 0.6), (0.3, 0, 0.7, 0.2)],
    "9": [(0.7, 0, 1, 1), (0, 0.8, 0.7, 1), (0, 0.4, 0.7, 0.6), (0, 0, 0.7, 0.2), (0, 0.6, 0.3, 0.8)],
}

# Largeur d'un blanc entre deux mots, en parts d'une lettre.
ESPACE = 0.45


def aplat(s: Atelier, x0, x1, y0, y1, z, mat, couleur):
    """Rectangle peint, tourné vers +z."""
    s.morceau([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [(0, 1, 2, 3)], mat, couleur, garde=True)


def mot(s: Atelier, texte, x, y, z, largeur, haut, pas, mat, couleur):
    """Texte centré sur (x, y), au nu de `z`, tourné vers +z; un seul morceau par signe."""
    blancs = texte.count(" ")
    gauche = x - ((len(texte) - blancs * (1 - ESPACE)) * largeur + (len(texte) - 1) * pas) / 2
    for signe in texte:
        if signe != " ":
            v, f = [], []
            for x0, y0, x1, y1 in SIGNES[signe]:
                n = len(v)
                a, b = gauche + x0 * largeur, gauche + x1 * largeur
                c, d = y + (y0 - 0.5) * haut, y + (y1 - 0.5) * haut
                v += [(a, c, z), (b, c, z), (b, d, z), (a, d, z)]
                f.append((n, n + 1, n + 2, n + 3))
            s.morceau(v, f, mat, couleur, garde=True)
        gauche += (largeur if signe != " " else largeur * ESPACE) + pas


# ------------------------------------------------------------------------------ palissades
def _panneau(s: Atelier, t: Teintes, graine):
    """Deux mètres de planches entre deux demi-poteaux, au ras de la case (x = -1 et 1): deux
    panneaux bout à bout font un poteau entier, même si l'un est retourné. Lisses et contrefiches
    au nord (le chantier), plinthe au sud (la rue)."""
    planches, sombre = t.tons("planche"), t.un("poteau")
    hasard = np.random.default_rng(graine)
    n = 9
    coupes = np.linspace(-0.95, 0.95, n + 1)
    coupes[1:-1] += hasard.uniform(-0.03, 0.03, n - 1)
    hauts = [1.72 + 0.16 * float(hasard.uniform()) for _ in range(n)]
    for k in range(n):
        # Une planche ne montre un chant que là où elle dépasse sa voisine.
        sans = "y-"
        if k == 0 or hauts[k - 1] > hauts[k]:
            sans += " x-"
        if k == n - 1 or hauts[k + 1] >= hauts[k]:
            sans += " x+"
        boite(s, coupes[k], coupes[k + 1], 0.0, hauts[k], -0.016, 0.016, "bois", planches[(k * 2 + k // 4) % len(planches)], tremble=0.0, sans=sans)
    for x0, x1 in ((-1.0, -0.95), (0.95, 1.0)):
        boite(s, x0, x1, 0.0, 1.9, -0.06, 0.06, "bois", sombre, tremble=0.0)
    for y in (0.42, 1.48):
        boite(s, -0.95, 0.95, y - 0.05, y + 0.05, -0.05, -0.016, "bois", sombre, tremble=0.0, sans="x- x+ z+")
    boite(s, -0.95, 0.95, 0.06, 0.24, 0.016, 0.034, "bois", sombre, tremble=0.0, sans="y- x- x+ z-")
    for x in (-0.55, 0.55):
        # Contrefiche: de la lisse haute au sol, le pied à 17 cm.
        v = [(x + dx, y, z) for dx in (-0.035, 0.035) for y, z in ((1.42, -0.05), (0.0, -0.17), (0.0, -0.11), (1.24, -0.05))]
        s.morceau(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (3, 2, 6, 7)], "bois", planches[0], coeur=(x, 0.66, -0.095))


def palissade(e, t: Teintes):
    """Palissade de chantier (2 m sur 1,9 m)."""
    s = Atelier(e["graine"])
    _panneau(s, t, e["graine"])
    return s, {}


def palissade_affiches(e, t: Teintes):
    """La même, affiches collées: au sud la réclame de Belair Promotion et un avis; au nord un
    spectacle et un avis, entre les contrefiches."""
    s = Atelier(e["graine"])
    _panneau(s, t, e["graine"])
    creme, rouge, moutarde, encre = t.un("creme"), t.un("rouge_store"), t.un("moutarde"), t.un("ardoise")
    z, m = 0.024, "etoffe"
    # Belair Promotion: deux tours sur un ciel bleu, le nom en crème sur rouge.
    aplat(s, -0.83, 0.23, 0.42, 1.6, z, m, creme)
    aplat(s, -0.78, 0.18, 0.84, 1.55, z + 0.004, m, t.un("ciel_affiche"))
    aplat(s, -0.6, -0.32, 0.84, 1.46, z + 0.008, m, creme)
    aplat(s, -0.24, 0.02, 0.84, 1.24, z + 0.008, m, moutarde)
    aplat(s, -0.78, 0.18, 0.47, 0.8, z + 0.004, m, rouge)
    mot(s, "BELAIR", -0.3, 0.635, z + 0.008, 0.115, 0.23, 0.035, m, creme)
    aplat(s, 0.38, 0.84, 0.72, 1.4, z, m, t.un("eau"))
    aplat(s, 0.43, 0.79, 1.14, 1.32, z + 0.004, m, creme)
    with s.groupe(at(ry=math.pi)):
        aplat(s, -0.45, 0.45, 0.54, 1.41, z, m, rouge)
        s.morceau([(math.cos(a) * 0.25, 1.08 + math.sin(a) * 0.25, z + 0.004) for a in np.arange(6) * math.tau / 6], [tuple(range(6))], m, moutarde, garde=True)
        aplat(s, -0.37, 0.37, 0.61, 0.74, z + 0.004, m, creme)
        aplat(s, 0.62, 0.92, 0.7, 1.24, z, m, creme)
        aplat(s, 0.66, 0.88, 1.03, 1.16, z + 0.004, m, encre)
    return s, {}


# -------------------------------------------------------------------------------- fontaine
def fontaine_arcades(e, t: Teintes):
    """Grande fontaine des Arcades, forme du studio: bassin rond de pierre blonde à margelle large
    (0,45 m), pile à quatre arcs de fonte qui porte la vasque (les arcades du quartier en petit),
    petite vasque et bouton de fonte. Quatre nappes d'eau tombent de la vasque dans
    le bassin, entre les arcs (tournés vers les diagonales, donc vers la caméra)."""
    s = Atelier(e["graine"])
    blonde, claire = t.tons("pierre_blonde")[0], t.un("pierre_claire")
    joint = t.un("pierre_ombre")
    fonte, eau, ecume = t.tons("fonte"), t.un("eau_claire"), t.un("ecume")
    pans = 16
    revolution(s, [(0.0, 2.72), (0.1, 2.72), (0.1, 2.5)], pans, "pierre", [joint, t.un("pierre")])
    revolution(s, [(0.1, 2.5), (0.33, 2.5)], pans, "pierre", [blonde, joint])
    revolution(s, [(0.33, 2.58), (0.45, 2.58), (0.45, 2.1), (0.3, 2.1)], pans, "pierre", [claire, blonde])
    # Eau du bassin, un cerne d'écume là où tombent les nappes.
    rayons = [2.1, 1.46, 1.1, 0.5]
    v = [(math.cos(a) * r, 0.34, math.sin(a) * r) for r in rayons for a in (np.arange(pans) + 0.5) * math.tau / pans]
    for i, ton_eau in enumerate((eau, ecume, t.un("eau_profonde"))):
        faces = [(i * pans + k, i * pans + (k + 1) % pans, (i + 1) * pans + (k + 1) % pans, (i + 1) * pans + k) for k in range(pans)]
        s.morceau(v, faces, "vitre", ton_eau, coeur=(0, -5, 0))
    # Pile: socle octogonal, noyau, quatre arcs de fonte.
    revolution(s, [(0.2, 0.86), (0.62, 0.86), (0.7, 0.78)], 8, "pierre", [blonde, claire], haut=claire)
    revolution(s, [(0.7, 0.2), (1.5, 0.17)], 8, "metal", [fonte[0]])
    for k in range(4):
        with s.groupe(at(ry=(k + 0.5) * math.pi / 2)):
            boite(s, 0.42, 0.58, 0.7, 1.52, 0.42, 0.58, "metal", fonte[1], tremble=0.0, sans="y- y+")
            # Arc plein entre deux piles: bandeau dont le dessous est en plein cintre.
            arc = [(math.cos(a) * 0.42, 1.08 + math.sin(a) * 0.34) for a in np.linspace(0, math.pi, 6)]
            pts = [(x, y, z) for z in (0.47, 0.55) for x, y in arc] + [(x, 1.52, z) for z in (0.47, 0.55) for x, _ in arc]
            f = []
            for i in range(5):
                # Devant, dessous de l'arc, dos.
                f += [(6 + i, 7 + i, 19 + i, 18 + i), (i, i + 1, 7 + i, 6 + i), (i, i + 1, 13 + i, 12 + i)]
            devant = [np.array(d, dtype=float) for _ in range(5) for d in ((0, 0, 1), (0, -1, 0), (0, 0, -1))]
            s.morceau(pts, orientees(pts, f, devant), "metal", fonte[0], garde=True)
    # Grande vasque: dessous évasé, lèvre, eau; petite vasque sur son balustre; bouton.
    revolution(s, [(1.52, 0.72), (1.6, 0.8), (1.78, 1.05), (1.88, 1.1), (1.88, 0.97), (1.8, 0.95)], pans, "pierre", [claire, blonde])
    revolution(s, [(1.82, 0.97), (1.821, 0.1)], pans, "vitre", [eau])
    revolution(s, [(1.8, 0.24), (1.95, 0.15), (2.2, 0.12), (2.3, 0.3), (2.42, 0.56), (2.48, 0.56), (2.48, 0.47), (2.44, 0.45)], 8, "metal", [fonte[1], fonte[0]])
    revolution(s, [(2.45, 0.47), (2.451, 0.05)], 8, "vitre", [ecume])
    revolution(s, [(2.44, 0.1), (2.56, 0.08), (2.66, 0.17), (2.8, 0.13), (2.94, 0.0)], 8, "metal", [t.un("moutarde"), t.un("laiton", 1)])
    for k in range(4):
        # Nappes larges: cernés par le trait du rendu, des filets minces se lisaient comme des poteaux.
        with s.groupe(at(ry=k * math.pi / 2)):
            profil = [(1.0, 1.895, 0.17), (1.14, 1.875, 0.19), (1.24, 1.3, 0.2), (1.28, 0.34, 0.25)]
            v = [(c * demi, y, z) for z, y, demi in profil for c in (-1, 1)]
            s.morceau(v, [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(3)], "vitre", [eau, t.un("eau_vive"), ecume], double=True, envers=ecume, coeur=(0, 0.6, 0.0))
    return s, {}


# --------------------------------------------------------------------------------- marché
def _cagette(s: Atelier, t: Teintes, x, z, y, fruit, gros, hasard, rang):
    """Cagette inclinée vers le chaland et ses fruits (repère du plateau)."""
    bois = t.tons("cagette")
    boite(s, x - 0.29, x + 0.29, y, y + 0.13, z - 0.2, z + 0.2, "bois", bois[rang % 2], tremble=0.0, dessus=t.un("bois_sombre"))
    colonnes, lignes = (3, 2)
    for i in range(colonnes):
        for j in range(lignes):
            px = x + (i - 1) * 0.18 + hasard.uniform(-0.012, 0.012)
            pz = z + (j - 0.5) * 0.19 + hasard.uniform(-0.01, 0.01)
            # Normales rayonnantes: un fruit rond, et quatre fois moins de sommets.
            s.morceau(OCTA_V * (gros, gros * 0.85, gros), OCTA_F, "fruit", t.un(fruit, i + j), at(px, y + 0.12 + gros * 0.35, pz, ry=hasard.uniform(0, 1.5)), rond=(0, 0, 0))


def etal_marche(e, t: Teintes):
    """Étal de marché (3 x 2 cases): quatre montants, toile rayée courte et haute devant, basse
    derrière (le marchand, debout au nord, garde la tête visible), huit cagettes en gradin au sud."""
    s = Atelier(e["graine"])
    sombre, montant = t.un("bois_sombre"), t.un("bois_lattes")
    hasard = np.random.default_rng(int(e["graine"]))
    haut_avant, haut_arriere, z_avant, z_arriere = 2.42, 2.1, 0.12, -0.9
    for x in (-1.36, 1.36):
        for z, h in ((-0.82, 2.12), (0.04, 2.38)):
            boite(s, x - 0.035, x + 0.035, 0.0, h, z - 0.035, z + 0.035, "bois", montant, tremble=0.0, sans="y- y+")
    # Toile rayée: chaque lé fait le dessus, le dessous et son lambrequin en pointe, d'un seul tenant.
    n = 10
    for k in range(n):
        x0, x1 = -1.46 + k * 2.92 / n, -1.46 + (k + 1) * 2.92 / n
        ton = t.un("vert_store") if k % 2 == 0 else t.un("creme")
        v = [(x0, haut_arriere, z_arriere), (x1, haut_arriere, z_arriere), (x1, haut_avant, z_avant), (x0, haut_avant, z_avant), (x0, haut_avant - 0.16, z_avant + 0.03), (x1, haut_avant - 0.16, z_avant + 0.03), ((x0 + x1) / 2, haut_avant - 0.25, z_avant + 0.03)]
        s.morceau(v, [(0, 1, 2, 3), (3, 2, 5, 6, 4)], "etoffe", ton, double=True, coeur=((x0 + x1) / 2, 1.6, -0.6))
    # Plateau en pente vers le chaland, nappe tombante au sud et sur les flancs, tréteaux au nord.
    pente = 0.2
    with s.groupe(at(0.0, 0.8, 0.44, rx=pente)):
        boite(s, -1.31, 1.31, -0.05, 0.0, -0.46, 0.47, "bois", montant, tremble=0.0, sans="")
        for k, (fruit, gros) in enumerate((("pomme", 0.095), ("salade", 0.115), ("carotte", 0.09), ("prune", 0.09), ("poire", 0.095), ("tomate", 0.1), ("chou", 0.115), ("courge", 0.11))):
            rang, colonne = divmod(k, 4)
            _cagette(s, t, -1.0 + colonne * 0.667, -0.23 + rang * 0.45, 0.0, fruit, gros, hasard, k + rang)
    boite(s, -1.3, 1.3, 0.12, 0.7, 0.8, 0.84, "etoffe", t.un("nappe"), tremble=0.0, sans="y-")
    for x in (-1.2, 1.2):
        for z, h in ((0.1, 0.8), (0.7, 0.68)):
            boite(s, x - 0.04, x + 0.04, 0.0, h, z - 0.04, z + 0.04, "bois", sombre, tremble=0.0, sans="y- y+")
    return s, {}


def charrette_bachee(e, t: Teintes):
    """La charrette de `charrette_quatre_saisons` (`ville.py`) pour la nuit: mêmes plateau, roues,
    béquilles et brancards; auvent démonté et roulé sur la bâche, trois sangles."""
    s = Atelier(e["graine"])
    sombre = t.un("bois_sombre")
    boite(s, -0.82, 0.58, 0.55, 0.66, -0.38, 0.38, "bois", t.un("bois_lattes"), tremble=0.002, sans="")
    for z in (-0.44, 0.44):
        with s.groupe(at(-0.18, 0.0, 0.0, ry=-math.pi / 2)):
            ville._roue(s, z, 0.34, 0.0, 0.33, 0.06, t)
    for z in (-0.3, 0.3):
        barre(s, (0.56, 0.6, z), (0.98, 0.74, z), 0.028, 5, "bois", sombre)
        barre(s, (0.46, 0.0, z), (0.46, 0.56, z), 0.03, 5, "bois", sombre, bouts=(False, False))

    def coupe(x, enfle=0.0):
        """Section nord-sud de la bâche en x: le dos se creuse un peu entre les sangles."""
        creux = 0.045 * abs(math.sin((x + 0.82) * math.pi / 0.7)) if -0.8 < x < 0.56 else 0.12
        h = 1.0 - creux + enfle
        w = 0.397 + enfle
        return [(-w, 0.58), (-w, 0.8), (-0.3, h - 0.05), (0.0, h), (0.3, h - 0.06), (w, 0.78), (w, 0.58)]

    stations = [-0.835, -0.64, -0.38, -0.12, 0.12, 0.38, 0.595]
    v, f, tons = [], [], []
    for x in stations:
        v += [(x, y, z) for z, y in coupe(x)]
    toile = t.tons("bache")
    for i in range(len(stations) - 1):
        for k in range(6):
            f.append((i * 7 + k, i * 7 + k + 1, (i + 1) * 7 + k + 1, (i + 1) * 7 + k))
            tons.append(toile[1] if k in (0, 5) else toile[0])
    # Pans des bouts, au-dessus du plateau (les brancards passent dessous).
    for debut in (0, (len(stations) - 1) * 7):
        f.append(tuple(range(debut, debut + 7)))
        tons.append(toile[1])
    s.morceau(v, f, "etoffe", tons, coeur=(-0.12, 0.7, 0.0))
    for x in (-0.64, -0.12, 0.38):
        a = [(x + dx, y, z) for dx in (-0.03, 0.03) for z, y in coupe(x, 0.012)]
        s.morceau(a, [(k, k + 1, 8 + k, 7 + k) for k in range(6)], "etoffe", t.un("cuir"), coeur=(x, 0.7, 0.0))
    # L'auvent rouge, roulé et noué: il repose sur le dos de la bâche. (Rayé, il se lisait comme
    # une barrière de passage à niveau.)
    s.tube([(-0.66, 1.045, -0.05, 0.062), (0.42, 1.045, -0.05, 0.062)], 6, "etoffe", t.un("rouge_store"), bouts=(True, True))
    for x in (-0.42, 0.18):
        s.tube([(x - 0.03, 1.045, -0.05, 0.072), (x + 0.03, 1.045, -0.05, 0.072)], 6, "etoffe", t.un("creme"), bouts=(True, True))
    return s, {}


# --------------------------------------------------------------------------------- arche
def arche_pile(e, t: Teintes):
    """Pile ouest de l'arche du porche: la moitié ouest de sa case est dans l'aile, l'autre (0,5 m) se
    voit et se contourne; tournée d'un demi-tour, c'est la pile est."""
    s = Atelier(e["graine"])
    pierre = t.tons("pierre")
    for demi, y0, y1, p, ton in ((0.25, 0.0, 0.7, 0.45, pierre[1]), (0.21, 0.7, 4.75, 0.38, pierre[0]), (0.25, 4.75, 4.95, 0.45, pierre[1]), (0.21, 4.95, 6.5, 0.32, pierre[0]), (0.25, 6.5, 6.66, 0.4, pierre[1])):
        # Tous ses étages partent du nu de l'aile, au milieu de la case.
        boite(s, 0.0, 2 * demi, y0, y1, -p, p, "pierre", ton, tremble=0.0)
    return s, {}


def arche_porche(e, t: Teintes):
    """Arche du porche, sans ses piles (`arche_pile`): arc de fonte ajouré de 7 m au-dessus de 5 m,
    bandeau « GARE CENTRALE » au sud, horloge à deux cadrans pendue à la clé: le rendu tourne ses
    aiguilles (`src/rendu/lieu/aiguilles.ts` lit leur place)."""

    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    pierre = t.tons("pierre")
    creme, moutarde, encre = t.un("creme"), t.un("moutarde"), t.un("ardoise")
    def arc(x):
        return 5.02 + 0.62 * (1 - (x / 3.58) ** 2)

    # Membrure basse en arc, d'un seul tenant.
    n = 14
    xs = np.linspace(-3.58, 3.58, n + 1)
    v = [(x, arc(x) + dy, z) for x in xs for dy, z in ((0.0, -0.09), (0.0, 0.09), (0.13, 0.09), (0.13, -0.09))]
    f = [(i * 4 + k, i * 4 + (k + 1) % 4, i * 4 + 4 + (k + 1) % 4, i * 4 + 4 + k) for i in range(n) for k in range(4)]
    vers = [np.array(d, dtype=float) for _ in range(n) for d in ((0, -1, 0), (0, 0, 1), (0, 1, 0), (0, 0, -1))]

    s.morceau(v, orientees(v, f, vers), "metal", fonte[1], garde=True)
    # Membrure haute, montants et cercles entre les deux: on voit au travers.
    boite(s, -3.58, 3.58, 5.86, 5.96, -0.09, 0.09, "metal", fonte[0], tremble=0.0, sans="x- x+")
    for x in (-2.95, -1.75, -0.6, 0.6, 1.75, 2.95):
        boite(s, x - 0.03, x + 0.03, arc(x) + 0.1, 5.86, -0.04, 0.04, "metal", fonte[0], tremble=0.0, sans="y- y+")
    for x in (-2.35, 2.35):
        r = (5.86 - arc(x) - 0.13) / 2 + 0.01
        anneau(s, (x, 5.86 - r, 0.0), r - 0.055, r, 0.07, 10, "metal", t.un("fonte_claire"), axe="z")
    # Bandeau du nom, un peu renversé vers le ciel pour la caméra; filets moutarde.
    with s.groupe(at(0.0, 5.96, 0.0, rx=-0.2)):
        boite(s, -3.4, 3.4, 0.0, 0.66, -0.05, 0.05, "metal", t.un("compagnie"), tremble=0.0, sans="")
        for y in (0.045, 0.615):
            aplat(s, -3.34, 3.34, y - 0.018, y + 0.018, 0.054, "metal", moutarde)
        mot(s, "GARE CENTRALE", 0.0, 0.33, 0.056, 0.38, 0.44, 0.125, "metal", creme)
    # Horloge: tige à la clé, tambour, deux cadrans crème.
    boite(s, -0.03, 0.03, 5.3, 5.66, -0.03, 0.03, "metal", fonte[0], tremble=0.0, sans="y- y+")
    y, r = 4.88, 0.46
    s.tube([(0, y, -0.12, r), (0, y, 0.12, r)], 16, "metal", fonte[0])
    for face in (0.0, math.pi):
        with s.groupe(at(0.0, y, 0.0, ry=face)):
            angles = np.arange(16) * math.tau / 16
            for rayon, z, mat, ton in ((r, 0.12, "metal", moutarde), (r - 0.07, 0.124, "vitrage", creme)):
                s.morceau([(math.cos(a) * rayon, math.sin(a) * rayon, z) for a in angles], [tuple(range(16))], mat, ton, garde=True)
            for k in range(4):
                a = k * math.pi / 2
                with s.groupe(at(rz=a)):
                    aplat(s, -0.02, 0.02, 0.27, 0.36, 0.128, "metal", encre)
            for rz, longueur, demi in ((0.9, 0.2, 0.026), (-1.05, 0.31, 0.02)):
                with s.groupe(at(rz=rz)):
                    aplat(s, -demi, demi, -0.05, longueur, 0.13 + longueur * 0.01, "metal", encre)
    return s, {}


# ------------------------------------------------------------------- livraison et petits métiers
def charrette_livraison(e, t: Teintes):
    """Charrette à bras du livreur (3 x 1): plateau à ridelles vertes sur deux roues, chargé d'un
    tonneau, de deux caisses et de deux sacs; brancards posés à l'est, béquille dessous."""
    s = Atelier(e["graine"])
    sombre, lattes, vert = t.un("bois_sombre"), t.tons("bois_lattes"), t.un("compagnie")
    boite(s, -1.2, 0.7, 0.5, 0.6, -0.38, 0.38, "bois", lattes[0], tremble=0.0, sans="")
    for z in (-0.36, 0.36):
        boite(s, -1.2, 0.7, 0.68, 0.84, z - 0.02, z + 0.02, "bois", vert, tremble=0.0)
        for x in (-1.12, -0.25, 0.62):
            boite(s, x - 0.03, x + 0.03, 0.6, 0.88, z - 0.028, z + 0.028, "bois", sombre, tremble=0.0, sans="y-")
        barre(s, (0.66, 0.55, z * 0.8), (1.42, 0.3, z * 0.8), 0.03, 5, "bois", sombre)
        barre(s, (0.5, 0.0, z * 0.8), (0.5, 0.52, z * 0.8), 0.03, 4, "bois", sombre, bouts=(False, False))
    for z in (-0.46, 0.46):
        with s.groupe(at(-0.35, 0.0, 0.0, ry=-math.pi / 2)):
            ville._roue(s, z, 0.42, 0.0, 0.41, 0.05, t)
    # Le chargement: tonneau debout à l'arrière, caisses au milieu, sacs couchés devant.
    n = 9
    anneaux = [(0.6, 0.21), (0.86, 0.27), (1.14, 0.21)]
    v = [(-0.88 + math.cos(k * math.tau / n) * r, y, math.sin(k * math.tau / n) * r) for y, r in anneaux for k in range(n)]
    faces = [(i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k) for i in range(2) for k in range(n)]
    faces.append(tuple(range(2 * n, 3 * n)))
    s.morceau(v, faces, "bois", [t.un("bois_clair")] * (2 * n) + [sombre], coeur=(-0.88, 0.86, 0.0))
    boite(s, -0.56, -0.06, 0.6, 0.94, -0.3, 0.3, "bois", lattes[1], tremble=0.0, sans="y-")
    boite(s, -0.5, -0.14, 0.94, 1.2, -0.22, 0.16, "bois", t.un("bois_clair"), tremble=0.0, sans="y-")
    for x, y, r in ((0.28, 0.72, 0.17), (0.34, 0.92, 0.15)):
        s.tube([(x, y, -0.3, r * 0.6), (x, y, -0.16, r), (x, y, 0.16, r), (x, y, 0.3, r * 0.6)], 7, "etoffe", t.un("toile_sac"), bouts=(True, True))
    return s, {}


def poste_cireur(e, t: Teintes):
    """Poste du cireur (2 x 1): le fauteuil du client au milieu, façade au sud, le repose-pied à ses
    pieds; à l'est le tabouret bas du cireur et sa boîte ouverte, brosses et cirages."""
    s = Atelier(e["graine"])
    sombre, lattes, rouge = t.un("bois_sombre"), t.tons("bois_lattes"), t.un("rouge_store")
    for x in (-0.24, 0.24):
        boite(s, x - 0.03, x + 0.03, 0.0, 1.12, -0.44, -0.38, "bois", sombre, tremble=0.0, sans="y-")
        boite(s, x - 0.03, x + 0.03, 0.0, 0.7, 0.0, 0.06, "bois", sombre, tremble=0.0, sans="y-")
        boite(s, x - 0.045, x + 0.045, 0.7, 0.74, -0.4, 0.09, "bois", lattes[0], tremble=0.0, sans="")
    boite(s, -0.27, 0.27, 0.38, 0.47, -0.42, 0.08, "etoffe", rouge, tremble=0.0, sans="")
    boite(s, -0.21, 0.21, 0.6, 1.08, -0.43, -0.37, "etoffe", rouge, tremble=0.0, sans="")
    boite(s, -0.3, 0.3, 1.1, 1.18, -0.45, -0.36, "bois", lattes[0], tremble=0.0, sans="")
    # Repose-pied de laiton sur sa caisse basse.
    boite(s, -0.2, 0.2, 0.0, 0.12, 0.3, 0.48, "bois", lattes[1], tremble=0.0, sans="y-")
    boite(s, -0.16, 0.16, 0.12, 0.145, 0.33, 0.45, "metal", t.un("laiton"), tremble=0.0, sans="y-")
    # Tabouret du cireur, à l'est.
    boite(s, 0.52, 0.82, 0.24, 0.3, 0.1, 0.4, "bois", lattes[0], tremble=0.0, sans="")
    for x in (0.56, 0.78):
        for z in (0.14, 0.36):
            boite(s, x - 0.02, x + 0.02, 0.0, 0.24, z - 0.02, z + 0.02, "bois", sombre, tremble=0.0, sans="y- y+")
    # Boîte ouverte: anse, deux brosses, trois cirages.
    boite(s, 0.5, 0.88, 0.0, 0.24, -0.36, -0.08, "bois", lattes[1], tremble=0.0, dessus=sombre)
    barre(s, (0.5, 0.42, -0.22), (0.88, 0.42, -0.22), 0.018, 5, "bois", sombre)
    for x in (0.51, 0.87):
        boite(s, x - 0.012, x + 0.012, 0.24, 0.43, -0.25, -0.19, "bois", sombre, tremble=0.0, sans="y-")
    for x, ton in ((0.58, t.un("creme")), (0.7, rouge), (0.8, t.un("moutarde"))):
        boite(s, x - 0.045, x + 0.045, 0.24, 0.29, -0.16, -0.1, "metal", ton, tremble=0.0, sans="y-")
    for x in (0.6, 0.78):
        boite(s, x - 0.07, x + 0.07, 0.24, 0.31, -0.34, -0.28, "bois", t.un("bois_clair"), tremble=0.0, sans="y-")
    return s, {"seat": {"height": 0.47, "front": 0.08}}


# --------------------------------------------------------------------------------- portail
def portail_tram(e, t: Teintes):
    """Portail de la voie du tram, ouvert: deux piliers de pierre au bout de la case, deux vantaux de fer
    de 1,7 m rabattus d'équerre vers le nord, le long des rails. Rien au-dessus (le fil passe) ni entre
    les vantaux: 3,3 m libres pour une rame de 2,3 m."""
    s = Atelier(e["graine"])
    fonte, pierre = t.tons("fonte"), t.tons("pierre")
    for c in (-1, 1):
        for demi, y0, y1, ton in ((0.2, 0.0, 0.3, pierre[1]), (0.17, 0.3, 2.0, pierre[0]), (0.2, 2.0, 2.16, pierre[1])):
            x = c * (2.0 - demi)
            boite(s, x - demi, x + demi, y0, y1, 0.98 - demi, 0.98 + demi, "pierre", ton, tremble=0.0)
        # Vantail ouvert: gonds au pilier, bout libre au nord, tenu par un arrêt au sol.
        x, z0, z1 = c * 1.7, -0.95, 0.78
        for z in (z0, z1 - 0.06):
            boite(s, x - 0.03, x + 0.03, 0.08, 1.8, z, z + 0.06, "metal", fonte[0], tremble=0.0, sans="y-")
        for y in (0.16, 0.95, 1.6):
            boite(s, x - 0.025, x + 0.025, y, y + 0.06, z0 + 0.06, z1 - 0.06, "metal", fonte[1], tremble=0.0, sans="z- z+")
        for z in np.linspace(z0 + 0.3, z1 - 0.3, 5):
            boite(s, x - 0.014, x + 0.014, 0.22, 1.86, z - 0.014, z + 0.014, "metal", fonte[0], tremble=0.0, sans="y- y+")
        boite(s, x - 0.05, x + 0.05, 0.0, 0.14, z0 - 0.04, z0 + 0.04, "metal", fonte[1], tremble=0.0)
        # Disque rouge et crème au bout du vantail: le conducteur voit qu'il est rabattu.
        for y0, y1, ton in ((1.02, 1.3, t.un("rouge_store")), (1.3, 1.52, t.un("creme"))):
            boite(s, x - 0.035, x + 0.035, y0, y1, z0 + 0.08, z0 + 0.4, "metal", ton, tremble=0.0)
    return s, {}


# -------------------------------------------------------------------------------- plaques
def plaque(e, t: Teintes):
    """Plaque émaillée de porte: numéro bleu sur crème, cerclée de bleu, centrée à 1,7 m, dos au
    mur nord de sa case."""
    s = Atelier(e["graine"])
    boite(s, -0.31, 0.31, 1.5, 1.9, -0.5, -0.475, "metal", t.un("email"), tremble=0.0, sans="z-")
    aplat(s, -0.28, 0.28, 1.53, 1.87, -0.472, "metal", t.un("creme"))
    mot(s, e["numero"], 0.0, 1.7, -0.469, 0.135, 0.26, 0.04, "metal", t.un("email"))
    return s, {}


# --------------------------------------------------------------------------------- grille de voie
def grille_de_voie(e, t: Teintes):
    """Grille à claire-voie entre les piliers du portail (4 x 1): une fosse sombre au ras du pavé, des
    lames en travers des rails, un cadre clair. Rien ne dépasse de 6 cm: la rame passe dessus."""
    s = Atelier(e["graine"])
    fonte = t.tons("fonte")
    boite(s, -1.62, 1.62, 0.0, 0.012, -0.46, 0.46, "metal", t.un("ardoise"), tremble=0.0, sans="y- x- x+ z- z+")
    for z in np.linspace(-0.34, 0.34, 4):
        boite(s, -1.58, 1.58, 0.012, 0.05, z - 0.045, z + 0.045, "metal", fonte[1], tremble=0.0, sans="y- x- x+ z-")
    for z in (-0.47, 0.47):
        boite(s, -1.66, 1.66, 0.0, 0.055, z - 0.03, z + 0.03, "metal", t.un("moutarde"), tremble=0.0, sans="y- x- x+")
    return s, {}


SORTES = {
    "grille-de-voie": grille_de_voie,
    "palissade": palissade,
    "palissade-affiches": palissade_affiches,
    "fontaine-arcades": fontaine_arcades,
    "etal-marche": etal_marche,
    "charrette-bachee": charrette_bachee,
    "arche-porche": arche_porche,
    "arche-pile": arche_pile,
    "plaque": plaque,
    "portail-tram": portail_tram,
    "charrette-livraison": charrette_livraison,
    "poste-cireur": poste_cireur,
}
