"""Familles des récoltables d'Aubrune: de l'entrée de `recoltables.toml` à la géométrie.

Une fonction par famille (arbre, buisson, rocher, fleur, bois, repere, parcelle, culture). Chacune
rend la liste des modèles engendrés par l'entrée: le modèle, ses variantes de forme et ses états
(souche, sans fruits, hiver, entamé, stades de pousse). Sans Blender: numpy et scipy seuls.

Raisons d'être tenues ici:
- un houppier commence à la hauteur du fût: le personnage au pied du tronc reste visible;
- une branche finit dans une touffe (jamais un bout de fût en l'air), une ronce retombe sur son
  fourré (jamais une tige fine qui sort d'une boule);
- un plant pousse sur le dessus d'un billon, à l'endroit où la bêche l'a formé;
- une bûche a la longueur d'un pas (33 à 50 cm), un piquet de tomate dépasse le pied mûr.
"""

from __future__ import annotations

import copy
import math

import numpy as np

from controle_volumes import DEPASSE, _boucles, _point_triangle, _proches
from formes import OCTA_F, OCTA_V, Atelier, at, choix, entre, hexa, masse_fermee, penche, tirage, ton

# Une case bêchée est une planche de terre relevée (`PLANCHE_H`: plus haute que les bosses de la
# friche, qu'elle recouvre) qui porte trois billons (`BILLON_H` de plus, aux places `BILLONS_Z`).
PLANCHE_H = 0.07
BILLON_H = 0.08
SOL_PLANT = PLANCHE_H + BILLON_H * 0.92
BILLONS_Z = (-0.3, 0.0, 0.3)


class Contexte:
    """Nuancier, essences et fiches de cultures lus une fois."""

    def __init__(self, gabarits: dict, cultures: dict[str, dict]):
        self.teintes = {nom: [hexa(c) for c in liste] for nom, liste in gabarits["teintes"].items()}
        self.essences = gabarits.get("essences", {})
        self.gabarits = gabarits
        self.cultures = cultures

    def tons(self, nom: str):
        if nom not in self.teintes:
            raise SystemExit(f"teinte inconnue: {nom}")
        return self.teintes[nom]

    def un(self, nom: str, graine: float = 0.0):
        return choix(self.tons(nom), graine)

    def repeint(self, correspondances: dict[str, str]) -> "Contexte":
        """Copie où chaque teinte `ancien` prend les tons de la teinte `nouveau` (champ `repeint`
        d'une entrée): la même forme, tirée de la même graine, dans une autre couleur de bois."""
        copie = copy.copy(self)
        copie.teintes = dict(self.teintes)
        for ancien, nouveau in correspondances.items():
            copie.teintes[ancien] = self.tons(nouveau)
        return copie


def _modele(ident: str, s: Atelier, **notice) -> dict:
    return {"id": ident, "atelier": s, **notice}


# ====================================================================== arbres
# Un arbre est une charpente (fût, branches maîtresses, places des masses) tirée de sa graine, et
# des masses de feuillage FERMÉES posées dessus (`Atelier.masse`): plus aucune plaque ouverte. La
# même charpente sert à tous les états (feuillu, sans fruits, hiver, versions allégées): seules
# changent les masses (pans, festons) et ce qui pousse au bout des branches.
#
# Raisons d'être tenues ici:
# - le fût monte jusque dans la masse de tête (la flèche) et y finit; chaque branche maîtresse
#   part du fût (son pied est dans le bois) et finit au coeur de sa masse: rien ne flotte;
# - une masse du pourtour s'écarte du fût jusqu'à ne plus le toucher (le fût ne la traverse
#   jamais), quelle que soit la version (entière, `far`, `shade`);
# - une branche choisit sa hauteur de départ pour ne traverser aucune autre masse;
# - en hiver, la même charpente porte des rameaux nus là où étaient les masses.

# États qui sont des versions allégées d'un arbre (`[allege.<état>]`), pas des états de jeu.
ALLEGES = ("far", "shade")


def _reglages(h: dict, a: dict | None = None) -> dict:
    """Pans et rangs des masses et des festons: l'arbre entier, ou sa version allégée `a`."""
    if a is None:
        return {"segments": h.get("segments", 8), "rangs": h.get("rangs", 3), "festons": h.get("festons", 3), "pans_festons": h.get("segments_festons", 5), "rangs_festons": 2, "gonfle": 1.0, "branches": 4}
    return {
        "segments": a["segments"],
        "rangs": a["rangs"],
        "festons": min(h.get("festons", 3), a.get("festons", 9)) if a.get("festons", True) is not False else 0,
        "pans_festons": a.get("segments_festons", 4),
        "rangs_festons": a.get("rangs_festons", 1),
        "gonfle": a.get("gonfle", 1.0),
        "branches": a.get("pans_branches", 3),
    }


def _fut(e: dict, graine: float, taille: float, tete_y: float):
    """Ligne du tronc: (x, y, z, rayon) du pied à la flèche, qui finit dans la masse de tête."""
    f = e["fut"]
    H0, r = f["hauteur"] * taille, f["rayon"] * taille
    sin = f.get("sinuosite", 0.1) * taille
    cap = tirage(graine * 2.3) * math.tau
    pen = f.get("penche", 0.0) * taille
    px, pz = math.cos(cap) * pen, math.sin(cap) * pen
    pts = [(0.0, 0.0, 0.0, r * 1.28), (penche(graine, 0.03), 0.3 * taille, penche(graine + 1, 0.03), r * 1.02)]
    for i, t in enumerate((0.36, 0.7, 1.0)):
        cote = -1 if i % 2 else 1
        a = cap + 1.3 + i * 2.1
        pts.append((px * t + math.cos(a) * sin * cote, H0 * t, pz * t + math.sin(a) * sin * cote, r * (1.0 - 0.3 * t) * (1.12 if i == 1 else 1.0)))
    pts.append((px * 1.15 + penche(graine + 5, sin), max(tete_y, H0 + 0.3), pz * 1.15 + penche(graine + 6, sin), r * 0.26))
    return pts


def _sur_fut(pts, y: float):
    """Point de l'axe du tronc à la hauteur y, et son rayon."""
    for a, b in zip(pts, pts[1:]):
        if a[1] <= y <= b[1]:
            t = (y - a[1]) / max(1e-6, b[1] - a[1])
            return tuple(a[k] + (b[k] - a[k]) * t for k in range(4))
    return pts[-1]


def _echantillons(ligne, pas: float = 0.05):
    """Points (et rayons) le long d'une ligne brisée (x, y, z, rayon), tous les `pas` mètres."""
    P, R = [], []
    for a, b in zip(ligne, ligne[1:]):
        a, b = np.array(a, float), np.array(b, float)
        k = max(1, int(np.linalg.norm(b[:3] - a[:3]) / pas))
        for t in np.arange(k) / k:
            q = a + (b - a) * t
            P.append(q[:3])
            R.append(q[3])
    P.append(np.array(ligne[-1][:3], float))
    R.append(ligne[-1][3])
    return np.array(P), np.array(R)


def _touche(ligne, geometries, marge: float) -> bool:
    """La ligne (tube) passe-t-elle à moins de `marge` de l'une des masses (sommets, faces) ?"""
    P, R = _echantillons(ligne)
    for V, F in geometries:
        T = V[np.array(F)]
        ii, jj = np.repeat(np.arange(len(P)), len(T)), np.tile(np.arange(len(T)), len(P))
        d = _point_triangle(P[ii], T[jj, 0], T[jj, 1], T[jj, 2]).reshape(len(P), len(T)).min(1)
        if np.any(d < R + marge):
            return True
    return False


def _places_festons(m: dict, n: int, tour: float = 0.0):
    """Places des festons d'une masse (son dessus et son côté du dehors), qui la découpent en
    paquets de feuilles: (x, y, z, rayon, graine, au_sommet). `tour` les fait tourner (essais)."""
    out = []
    cotes = n - 1 if n > 2 else n
    for k in range(n):
        g = m["g"] * 17 + k * 5 + 1
        if k == n - 1 and n > 2:
            ang, portee, y, r, sommet = tirage(g) * math.tau + tour, 0.2, m["y"] + m["r"] * 0.4, m["r"] * 0.56, True
        else:
            if m["tete"]:
                ang = (k + 0.5) / cotes * math.tau + tirage(g) * 0.9 + tour
            else:
                # Du côté du dehors seulement: le fût et les autres masses sont de l'autre côté.
                ang = m["a"] + ((k + 0.5) / cotes - 0.5) * 1.9 + penche(g, 0.25) + tour * 0.5
            portee = 0.58 + tirage(g * 2.7) * 0.14
            y = m["y"] + m["r"] * (0.06 + tirage(g * 3.1) * 0.2)
            r = m["r"] * (0.46 + tirage(g * 1.9) * 0.12)
            sommet = False
        out.append((m["x"] + math.cos(ang) * portee * m["r"], y, m["z"] + math.sin(ang) * portee * m["r"], r, g, sommet))
    return out


def _festons(m: dict, v: dict):
    """Festons retenus d'une masse pour la version `v` (ceux du côté d'abord, celui du sommet si
    la version en compte assez): (x, y, z, rayon, graine)."""
    cotes = [f for f in m["festons"] if not f[5]]
    sommet = [f for f in m["festons"] if f[5]]
    return [f[:5] for f in (cotes + sommet)[: v["festons"]]]


def _geo_masse(m: dict, h: dict, v: dict):
    V, F, _, _ = masse_fermee(m["x"], m["y"], m["z"], m["r"] * v["gonfle"], m["g"], v["segments"], h.get("dome", 0.72), h.get("dents", 0.34), v["rangs"])
    return V, F


def _geo_feston(f, h: dict, v: dict):
    x, y, z, r, g = f[:5]
    V, F, _, _ = masse_fermee(x, y, z, r * v["gonfle"], g, v["pans_festons"], h.get("dome", 0.72), h.get("dents", 0.34) * 0.8, v["rangs_festons"])
    return V, F


def _traverse(a, b) -> bool:
    """Le critère du contrôle des volumes (`controle_volumes`): une pièce perce-t-elle l'autre de
    part en part (deux boucles d'intersection, une arête qui entre et ressort) ?"""
    TA, TB = a[0][np.array(a[1])], b[0][np.array(b[1])]
    lo_a, hi_a = TA.reshape(-1, 3).min(0), TA.reshape(-1, 3).max(0)
    lo_b, hi_b = TB.reshape(-1, 3).min(0), TB.reshape(-1, 3).max(0)
    if np.any(hi_a < lo_b - 0.01) or np.any(hi_b < lo_a - 0.01):
        return False
    boucles, perce = _boucles(TA, TB)
    if len(boucles) < 2 or not perce:
        return False
    centres = sorted((g.mean(0) for g in boucles), key=lambda c: c[1])
    return float(np.linalg.norm(centres[-1] - centres[0])) >= DEPASSE


def _geo_tube(ligne, pans: int):
    t = Atelier()
    t.tube(ligne, pans, "ecorce", (0.0, 0.0, 0.0))
    V = np.concatenate([x[1] for x in t.tris])
    return V, np.arange(len(V)).reshape(-1, 3)


_CHARPENTES: dict = {}


def _charpente(e: dict, ctx: Contexte, graine: float, taille: float):
    """Fût, masses (tête puis pourtour, étage par étage), branches maîtresses et festons d'un
    arbre, réglés pour qu'aucune pièce n'en traverse une autre dans aucune version."""
    cle = (id(e), graine, taille)
    if cle in _CHARPENTES:
        return _CHARPENTES[cle]
    h = e["houppier"]
    R, H = h["rayon"] * taille, h["hauteur"] * taille
    base = e["fut"]["hauteur"] * taille
    tete = h["tete"]
    rt = tete["rayon"] * R
    yt = base + tete["haut"] * H
    pts = _fut(e, graine, taille, yt + rt * 0.2)
    masses = [{"x": pts[-1][0], "y": yt, "z": pts[-1][2], "r": rt, "g": graine, "tete": True, "a": 0.0}]
    allege = ctx.gabarits.get("allege", {})
    versions = [_reglages(h)] + [{**_reglages(h, allege[k]), "nom": k} for k in ALLEGES if k in allege]
    depart = tirage(graine * 1.7) * math.tau
    rf = e["fut"]["rayon"] * taille

    def poser(m, a, d0, y):
        """Écarte la masse du fût jusqu'à ce qu'aucune version ne le touche."""
        ax, _, az, _ = _sur_fut(pts, min(y, pts[-1][1]))
        d = d0
        for _ in range(40):
            m["x"], m["z"] = ax + math.cos(a) * d, az + math.sin(a) * d
            if not any(_touche(pts, [_geo_masse(m, h, v)], 0.03) for v in versions):
                return
            d += 0.03 * R

    i = 1
    for etage in h["etages"]:
        n = etage["masses"]
        for k in range(n):
            g = graine + i * 1.37
            a = depart + (k + etage.get("tour", 0.0)) / n * math.tau + penche(g * 3.1, 0.25)
            y = base + H * entre(etage["haut"][0], etage["haut"][1], g * 2.3)
            r = R * entre(etage["rayon"][0], etage["rayon"][1], g * 4.1)
            d0 = R * etage["ecart"] * entre(0.94, 1.06, g * 5.7)
            m = {"y": y, "r": r, "g": g, "tete": False, "a": a}
            # Une masse qui en perce une autre (dents de l'une à travers l'autre) se retire: autre
            # tirage de sa forme, un peu plus loin du fût.
            for essai in range(10):
                m["g"] = g + essai * 0.173
                poser(m, a, d0 * (1 + 0.04 * essai), y)
                if not any(_traverse(_geo_masse(m, h, v), _geo_masse(o, h, v)) for o in masses for v in versions):
                    break
            masses.append(m)
            i += 1
    # Branches maîtresses: du fût (pied dans le bois) au coeur de chaque masse du pourtour. Elles
    # sortent du fût presque à plat (sans courir dedans), puis montent; la première hauteur de
    # départ qui ne touche aucune autre masse est prise.
    branches = []
    departs: list[float] = []
    for j, m in enumerate(masses):
        if m["tete"]:
            continue
        autres = [_geo_masse(o, h, v) for q, o in enumerate(masses) if q != j for v in versions]
        bout = (m["x"], m["y"] + m["r"] * 0.12, m["z"])
        haut_max = pts[-1][1] - max(0.25, pts[-1][3] * 3.5)
        candidates = []
        for part in (0.62, 0.4, 0.85, 0.25, 1.1, 0.1, 1.35):
            y0 = min(max(base * 0.78, m["y"] - m["r"] * part), haut_max)
            # Deux branches ne naissent pas à la même hauteur (elles se perceraient dans le fût).
            ecart = rf * 1.1
            essais = [y0 + ecart * 0.5 * k * (1 if k % 2 else -1) for k in range(0, 24)]
            y0 = next((y for y in essais if base * 0.6 <= y <= haut_max and all(abs(y - u) >= ecart for u in departs)), y0)
            ax, ay, az, ar = _sur_fut(pts, y0)
            rb = min(ar * 0.45, rf * 0.46)
            ux, uz = bout[0] - ax, bout[2] - az
            n_ = math.hypot(ux, uz) + 1e-9
            ux, uz = ux / n_, uz / n_
            pied = (ax + ux * ar * 0.25, ay, az + uz * ar * 0.25)
            sortie = (ax + ux * ar * 1.5, ay + ar * 0.6, az + uz * ar * 1.5)
            for fx, fy in ((0.4, 0.7), (0.6, 0.45), (0.25, 0.85)):
                mi = (sortie[0] + (bout[0] - sortie[0]) * fx, sortie[1] + (bout[1] - sortie[1]) * fy, sortie[2] + (bout[2] - sortie[2]) * fx)
                ligne = [(*pied, rb), (*sortie, rb * 0.92), (*mi, rb * 0.72), (*bout, rb * 0.5)]
                # Les versions allégées, d'un seul tronçon (voir `_un_arbre`), comptent aussi.
                simple = [(pied[0], sortie[1], pied[2], rb), ligne[-1]]
                candidates.append((ligne, simple))
        def percee(ligne, simple):
            """Une version de la branche traverse-t-elle une masse (la sienne comprise: ressortir
            par une dent pour y rentrer plus loin) ?"""
            for k, v in enumerate(versions):
                tube = _geo_tube(simple if v.get("nom") in ALLEGES else ligne, v["branches"])
                if any(_traverse(tube, _geo_masse(o, h, v)) for o in masses):
                    return True
            return False
        # D'abord une branche qui ne frôle aucune autre masse, sinon une qui n'en perce aucune.
        retenue = next((l for l, sl in candidates if not _touche(l, autres, 0.02) and not _touche(sl, autres, 0.02) and not percee(l, sl)), None)
        if retenue is None:
            retenue = next((l for l, sl in candidates if not percee(l, sl)), candidates[0][0])
        departs.append(retenue[0][1])
        branches.append((j, retenue))
    # Festons: chacun à une place où il ne touche ni le fût ni une branche, et ne perce aucune
    # masse ni aucun autre feston (on le fait tourner, sinon on s'en passe).
    feuillus = [v for v in versions if v["festons"]]
    pieces = {id(v): [_geo_masse(o, h, v) for o in masses] for v in feuillus}
    lignes = [pts] + [ligne for _, ligne in branches] + [[(l[0][0], l[1][1], l[0][2], l[0][3]), l[-1]] for _, l in branches]
    for m in masses:
        m["festons"] = []
        n = versions[0]["festons"]
        for k in range(n):
            for essai in range(8):
                f = _places_festons(m, n, tour=essai * 0.7)[k]
                geos = {id(v): _geo_feston(f, h, v) for v in feuillus}
                if any(_touche(ligne, list(geos.values()), 0.02) for ligne in lignes):
                    continue
                if any(_traverse(geos[id(v)], p) for v in feuillus for p in pieces[id(v)]):
                    continue
                m["festons"].append(f)
                for v in feuillus:
                    pieces[id(v)].append(geos[id(v)])
                break
    _CHARPENTES[cle] = (pts, masses, branches)
    return _CHARPENTES[cle]


_TENUES: dict = {}


def _tenues(e: dict, graine: float, taille: float, masses, h: dict, v: dict) -> set[int]:
    """Masses tenues de proche en proche par la tête (que le fût porte), dans la version `v`:
    elles se touchent à moins d'un centimètre, comme le contrôle des volumes le demande."""
    cle = (id(e), graine, taille, v["segments"], v["rangs"], v["gonfle"])
    if cle not in _TENUES:
        geos = [_geo_masse(m, h, v) for m in masses]
        tris = [V[np.array(F)] for V, F in geos]
        vu, pile = {0}, [0]
        while pile:
            k = pile.pop()
            for j in range(len(masses)):
                if j not in vu and _proches(tris[k], tris[j], 0.01):
                    vu.add(j)
                    pile.append(j)
        _TENUES[cle] = vu
    return _TENUES[cle]


def _racines(s: Atelier, r: float, graine: float, mat: str, teinte, portee: float = 1.0, evite=(), tete: float | None = None):
    """Racines à fleur de sol: des contreforts courts et épais, inégaux, qui tiennent le pied. Leur
    tête est dans le fût (elles en sortent, rien ne dépasse dedans); `evite`: caps à laisser libres."""
    nombre = 3 if evite else (5 if r > 0.4 else 4)
    libre = None
    if evite:
        # Les racines se partagent l'arc laissé libre par ce qui est couché au pied (bûches).
        bas, haut = min(evite), max(evite)
        libre = (haut + 0.8, bas - 0.8 + math.tau)
    for i in range(nombre):
        if libre is None:
            a = i / nombre * math.tau + graine + penche(graine + i, 0.25)
        else:
            a = libre[0] + (libre[1] - libre[0]) * (i + 0.5) / nombre + penche(graine + i, 0.1)
        d = r * entre(1.75, 2.2, graine + i * 1.9) * portee
        y0 = tete or r * 1.1
        # Le bout est fermé: il plonge dans le sol, rien ne se voit par dedans.
        s.tube(
            [(math.cos(a) * r * 0.28, y0, math.sin(a) * r * 0.28, r * 0.4), (math.cos(a) * d * 0.62, min(r * 0.5, y0 * 0.6), math.sin(a) * d * 0.62, r * 0.38), (math.cos(a) * d, 0.0, math.sin(a) * d, r * 0.22)],
            4,
            mat,
            teinte,
            bouts=(False, True),
        )


def _tronc(s: Atelier, e: dict, ctx: Contexte, pts, graine: float, taille: float, pans: int | None = None, racines: bool = True):
    """Le fût, fermé en haut (sa flèche finit dans la masse de tête, ou se voit nue en hiver).
    Marques sombres du bouleau: des taches peintes sur des bagues du fût, sans pièce en plus."""
    tons = ctx.tons(e["ecorce"])
    f = e["fut"]
    pans = pans or f["pans"]
    r = f["rayon"] * taille
    ligne = list(pts)
    marques = []
    for i in range(e.get("marques", 0) if racines else 0):
        y = f["hauteur"] * taille * (0.16 + 0.17 * i) + penche(graine + i, 0.06)
        marques += [y, y + 0.08 * taille]
    for y in marques:
        p = _sur_fut(ligne, y)
        k = next(q for q in range(1, len(ligne)) if ligne[q][1] > y)
        ligne.insert(k, p)
    couleurs = []
    for i in range(len(ligne) - 1):
        bague = any(abs(ligne[i][1] - y) < 1e-6 for y in marques[0::2])
        debut = int(tirage(graine * 3.3 + i) * pans)
        for k in range(pans):
            sombre = bague and (k - debut) % pans < max(2, pans // 2)
            couleurs.append(ctx.un("marque") if sombre else tons[0])
    couleurs.append(tons[0])
    s.tube(ligne, pans, "ecorce", np.array(couleurs), tremble=r * 0.07 if racines else 0.0, tors=0.1, bouts=(False, True))
    if racines:
        _racines(s, r, graine, "ecorce", tons[1 % len(tons)])


def _branche(s: Atelier, ligne, pans: int, teinte):
    s.tube(ligne, pans, "ecorce", teinte, bouts=(False, True))


def _rameaux(s: Atelier, ligne, m: dict, graine: float, teintes):
    """Rameaux nus d'hiver au bout d'une branche (ou de la flèche), là où était la masse: le bout
    se prolonge d'un brin, deux autres partent plus bas du dernier tronçon (la flèche: trois),
    chacun de l'axe, à des places distinctes: deux brins ne naissent jamais au même point."""
    (x1, y1, z1, r1), (x2, y2, z2, r2) = ligne[-2], ligne[-1]
    p1, p2 = np.array((x1, y1, z1)), np.array((x2, y2, z2))
    u = (p2 - p1) / (np.linalg.norm(p2 - p1) + 1e-12)
    nombre = 3
    # La flèche: ses brins naissent tout en haut, au-dessus de la plus haute branche.
    pas = 0.28 if not m["tete"] else 2.5 * r2 * 0.4 * 2 / (np.linalg.norm(p2 - p1) + 1e-9)
    for k in range(nombre):
        t = 1.0 - pas * k
        pied = p1 + (p2 - p1) * t - (u * min(0.05, r2) if k == 0 else 0.0)
        rr = (r1 + (r2 - r1) * t) * (0.4 if m["tete"] else 0.5)
        if m["tete"]:
            a = k / nombre * math.tau + penche(graine + k * 7, 0.3)
        else:
            a = m["a"] + (0.0, 0.95, -0.95)[k] + penche(graine + k * 7, 0.2)
        long = m["r"] * entre(0.75, 1.05, graine + k * 3.1)
        ouvre = 0.55 if m["tete"] or k else 0.35
        fin = pied + np.array((math.cos(a) * long * ouvre, long * entre(0.5, 0.8, graine + k), math.sin(a) * long * ouvre))
        if k == 0 and not m["tete"]:
            fin = pied + u * long * 0.5 + np.array((0.0, long * 0.45, 0.0))
        s.tube([(*pied, rr), (*fin, rr * 0.3)], 3, "ecorce", teintes[k % len(teintes)], bouts=(False, True))


def _souche(s: Atelier, e: dict, ctx: Contexte, graine: float, taille: float):
    """Arbre abattu: la souche (coupe claire, un éclat resté debout), deux bûches et des copeaux."""
    ecorce = ctx.tons(e["ecorce"])
    coupe = ctx.tons("bois_coupe")
    r = e["fut"]["rayon"] * taille
    pans = e["fut"]["pans"]
    h = max(0.32, min(0.5, r * 1.25))
    s.tube([(0, 0, 0, r * 1.28), (0.01, 0.2, 0.0, r * 1.04), (0.0, h, 0.01, r * 0.98)], pans, "bois", ecorce[0], bouts=(False, True), coupe=coupe[0], tors=0.1)
    # Deux bûches débitées, couchées au pied, côté sud (vers la caméra de jeu au cap 0); les
    # racines partent ailleurs (une racine ne passe pas à travers une bûche).
    rb = 0.105
    caps = [1.0 + i * 1.15 + penche(graine + i, 0.2) for i in range(2)]
    _racines(s, r, graine, "bois", ecorce[1 % len(ecorce)], portee=min(1.0, 0.5 / (r * 2.2)), evite=caps, tete=min(r * 1.1, h - r * 0.62))
    # L'éclat de la charnière (le côté où l'arbre a cédé): un coin fermé, planté dans la coupe.
    a = graine * 1.3
    l = min(0.07, r * 0.26)
    s.morceau(
        [(-l, -0.04, -l * 0.43), (l, -0.04, -l * 0.43), (0.0, -0.04, l * 0.5), (0.01, r * 0.5, 0.0)],
        [(0, 1, 3), (1, 2, 3), (2, 0, 3), (0, 2, 1)],
        "bois",
        coupe[1],
        at(math.cos(a) * r * 0.42, h, math.sin(a) * r * 0.42, a),
    )
    for i, a in enumerate(caps):
        d = r * 1.05 + rb + 0.04
        cx, cz = math.cos(a) * d, math.sin(a) * d
        tang = a + math.pi / 2 + penche(graine + i, 0.4)
        dx, dz = math.cos(tang) * 0.2, math.sin(tang) * 0.2
        s.tube([(cx - dx, rb * 0.92, cz - dz, rb), (cx + dx, rb * 0.92, cz + dz, rb * 0.92)], 6, "bois", ecorce[(i + 1) % len(ecorce)], tremble=0.008, bouts=(True, True), coupe=coupe[(i + 1) % len(coupe)])
    for i in range(3):
        a = graine + i * 2.1 + 1.9
        d = r * 1.2 + 0.1
        s.box(0.09, 0.02, 0.05, at(math.cos(a) * min(d, 0.42), 0.012, math.sin(a) * min(d, 0.42), a * 3), "bois", coupe[i % len(coupe)], tremble=0.006, sans="")


def _rideaux(s: Atelier, r: dict, masses, taille: float, tons, graine: float):
    """Les rameaux souples du saule: du bord de chaque masse du pourtour tombe un voile plissé, côté
    dehors, au bas irrégulier. `plis` par masse, `ouverture` (radians), `bas`: hauteur moyenne du bas,
    `chemin`: hauteur la plus basse du côté -z."""
    n = r["plis"]
    for j, m in enumerate(masses):
        if m["tete"]:
            continue
        haut, milieu, bas = [], [], []
        for k in range(n + 1):
            g = graine + j * 3.1 + k * 1.7
            a = m["a"] + (k / n - 0.5) * r["ouverture"]
            pli = 1.0 if k % 2 else 0.8
            y = m["y"]
            # Côté chemin (-z), le voile s'arrête au-dessus des têtes: on passe dessous, pas au travers.
            fond = (r["bas"] + penche(g, 0.24) + (0.0 if k % 2 else 0.75)) * taille
            if m["z"] + math.sin(a) * m["r"] < 0.0:
                fond = max(fond, (r["chemin"] + (0.0 if k % 2 else 0.12)) * taille)
            for rang, rr, yy in ((haut, 0.7, y + m["r"] * 0.12), (milieu, 1.06 * pli, y - m["r"] * 0.28), (bas, 1.12 * pli, fond)):
                rang.append((m["x"] + math.cos(a) * m["r"] * rr, yy, m["z"] + math.sin(a) * m["r"] * rr))
        pts = haut + milieu + bas
        faces, teintes = [], []
        for rang in (0, n + 1):
            for k in range(n):
                faces.append((rang + k, rang + k + 1, rang + n + 2 + k, rang + n + 1 + k))
                teintes.append(tons[(j + k) % len(tons)])
        s.morceau(pts, faces, "feuillage", teintes, coeur=(m["x"], m["y"] - m["r"], m["z"]), double=True, envers=ton(tons[1], 0.68))


def _un_arbre(e: dict, ctx: Contexte, graine: float, taille: float, etat: str) -> Atelier:
    s = Atelier(graine)
    if etat == "stump":
        _souche(s, e, ctx, graine, taille)
        return s
    h = e["houppier"]
    pts, masses, branches = _charpente(e, ctx, graine, taille)
    allege = etat in ALLEGES
    v = _reglages(h, ctx.gabarits["allege"][etat]) if allege else _reglages(h)
    ecorce = ctx.tons(e["ecorce"])
    # Versions allégées (`[allege.<état>]`): le même fût, les mêmes branches et les mêmes masses
    # aux mêmes places, sans racines, à moins de pans. `far`: festons comptés, la même silhouette
    # vue de haut (bois hors du couloir de jeu, ombre des arbres proches). `shade`: sans festons,
    # masses élargies de `gonfle` (ombre du bois lointain).
    _tronc(s, e, ctx, pts, graine, taille, pans=ctx.gabarits["allege"][etat]["pans"] if allege else None, racines=not allege)
    tenues = _tenues(e, graine, taille, masses, h, v) if allege else set()
    for j, ligne in branches:
        if allege:
            # Version allégée: une masse déjà tenue par ses voisines (la tête, qui tient au fût)
            # n'a pas besoin de sa branche, cachée dessous; les autres la gardent, raccourcie.
            if j in tenues:
                continue
            # Un seul tronçon, ouvert au bout (il finit au coeur de la masse): il part du fût à la
            # hauteur où la branche entière en sort, donc il en sort aussitôt.
            (px, _, pz, rb), (_, sy, _, _) = ligne[0], ligne[1]
            s.tube([(px, sy, pz, rb), ligne[-1]], v["branches"], "ecorce", ecorce[j % len(ecorce)])
            continue
        _branche(s, ligne, v["branches"], ecorce[j % len(ecorce)])
    if etat == "winter":
        for j, ligne in branches:
            _rameaux(s, ligne, masses[j], graine + j * 2.9, ecorce)
        tete = masses[0]
        _rameaux(s, [pts[-2], pts[-1]], tete, graine + 0.7, ecorce)
        return s
    tons = ctx.tons(e["feuillage"])
    sur = []
    for i, m in enumerate(masses):
        base = tons[i % len(tons)]
        sourd = (base[0] * 0.74, base[1] * 0.8, base[2] * 0.78)
        dessus = s.masse(m["x"], m["y"], m["z"], m["r"] * v["gonfle"], m["g"], sourd, segments=v["segments"], dome=h.get("dome", 0.72), dents=h.get("dents", 0.34), rangs=v["rangs"])
        sur.append(dessus)
        for k, (x, y, z, r, g) in enumerate(_festons(m, v)):
            s.masse(x, y, z, r * v["gonfle"], g, tons[(i + k + 1) % len(tons)], segments=v["pans_festons"], dome=h.get("dome", 0.72), dents=h.get("dents", 0.34) * 0.8, rangs=v["rangs_festons"])
    if "rideaux" in e and etat == "vif":
        _rideaux(s, e["rideaux"], masses, taille, tons, graine)
    fruits = e.get("fruits")
    if fruits and etat == "vif":
        # Les fruits pendent au bord des masses, du côté du dehors (on les voit de haut), à moitié
        # dans les feuilles: chacun sur un point du dessus d'une masse, jamais deux au même.
        teintes = ctx.tons(fruits["teinte"])
        rf = fruits["rayon"] * taille
        pris = set()
        fruits_poses: list = []
        festons_poses = [_geo_feston(f, h, v) for m in masses for f in _festons(m, v)]
        cx, cz = pts[0][0], pts[0][2]
        for i in range(fruits["nombre"]):
            j = 1 + i % (len(masses) - 1) if i % 3 else 0
            m = masses[j]
            haut_rang = [q for q, p in enumerate(sur[j]) if p[1] > m["y"] + m["r"] * 0.15]
            places = [q for q in haut_rang if (j, q) not in pris and (m["tete"] or (sur[j][q][0] - cx) * (m["x"] - cx) + (sur[j][q][2] - cz) * (m["z"] - cz) > 0)]
            depart = int(tirage(graine + i * 9.7) * max(1, len(places)))
            c = np.array((m["x"], m["y"] + m["r"] * 0.1, m["z"]))
            for q in places[depart:] + places[:depart]:
                p = np.array(sur[j][q])
                dedans = (c - p) / (np.linalg.norm(c - p) + 1e-12)
                f = p + dedans * rf * 0.2
                mf = at(f[0], f[1], f[2], tirage(graine + i) * 6.3)
                geo = ((OCTA_V * (rf, rf * 0.95, rf)) @ mf[:3, :3].T + mf[:3, 3], OCTA_F)
                if any(_traverse(geo, autre) for autre in festons_poses + fruits_poses):
                    continue
                pris.add((j, q))
                fruits_poses.append(geo)
                s.octa(rf, rf * 0.95, rf, mf, "fruit", teintes[i % len(teintes)])
                break
    return s


def arbre(entree: dict, ctx: Contexte) -> list[dict]:
    e = ctx.essences.get(entree["essence"])
    if e is None:
        raise SystemExit(f"{entree['id']}: essence inconnue « {entree['essence']} »")
    formes = [{"suffixe": "", "graine": entree["graine"], "taille": entree.get("taille", 1.0)}] + [
        {"suffixe": "-" + v["suffixe"], "graine": v["graine"], "taille": v.get("taille", 1.0)} for v in entree.get("variantes", [])
    ]
    etats = entree.get("etats", [])
    out = []
    r = e["fut"]["rayon"]
    for f in formes:
        ident = entree["id"] + f["suffixe"]
        etats_ids = {}
        for etat in etats:
            # La souche est la même pour toutes les formes d'une essence: on ne la fait qu'une fois.
            if etat == "stump" and f["suffixe"]:
                etats_ids[etat] = f"{entree['id']}-stump"
                continue
            etats_ids[etat] = f"{ident}-{etat}"
            budget = {"famille_budget": f"arbre_{etat}"} if etat in ALLEGES else {}
            out.append(_modele(etats_ids[etat], _un_arbre(e, ctx, f["graine"], f["taille"], etat), etat=etat, de=ident, collision={"shape": "cylinder", "r": round(r * f["taille"], 3)}, **budget))
        out.append(
            _modele(
                ident,
                _un_arbre(e, ctx, f["graine"], f["taille"], "vif"),
                states=etats_ids,
                variants=[entree["id"] + g["suffixe"] for g in formes if g is not f],
                jitter={"yaw": True, "scale": [0.94, 1.06]},
                collision={"shape": "cylinder", "r": round(r * f["taille"], 3)},
                pourquoi=e.get("pourquoi"),
            )
        )
    return out


# ====================================================================== buissons et ronces
def _foliole(s: Atelier, base, direction, longueur, largeur, couleur, envers):
    """Foliole de ronce: ovale pointu à bord denté (une dent de chaque côté), pliée le long de
    la nervure, l'endroit vers le ciel, vue des deux côtés."""
    p0 = np.array(base, dtype=float)
    d = np.array(direction, dtype=float)
    d /= np.linalg.norm(d)
    cote = np.cross(d, (0.0, 1.0, 0.0))
    cote /= np.linalg.norm(cote) + 1e-12
    haut = np.cross(cote, d)
    if haut[1] < 0:
        haut, cote = -haut, -cote
    contour = [(0.0, 0.0), (0.35, 0.48), (0.6, 0.3), (1.0, 0.0), (0.6, -0.3), (0.35, -0.48)]
    v = [p0 + d * longueur * u + cote * largeur * w - haut * largeur * 0.14 * abs(w) for u, w in contour]
    v.append(p0 + d * longueur * 0.42 + haut * largeur * 0.06)
    n = len(contour)
    faces = [(i, (i + 1) % n, n) for i in range(n)]
    s.morceau(v, faces, "feuillage", couleur, coeur=p0 + d * longueur * 0.45 - haut * 1.0, double=True, envers=envers)


def _ronce(s: Atelier, ctx: Contexte, entree: dict, graine: float, taille: float, fruits: bool):
    """Ronce (refaite le 2026-11-11: « on ne reconnaît pas des ronces »). Ni une boule ni une
    araignée: un fourré bas de feuilles, d'où sortent de longues tiges arquées rouge violacé,
    chargées de feuilles à trois folioles dentées tout le long de l'arc (l'endroit vers le ciel);
    chaque tige part d'un côté du fourré, passe par-dessus et retombe au sol de l'autre côté, loin
    du pied: elles se croisent et s'emmêlent. Épines le long des tiges. Les mûres en grappes
    serrées sur le haut des arcs, là où la caméra les voit: noires (mûres) et rouges (pas encore)."""
    tons = ctx.tons(entree["feuillage"])
    R, H = entree["rayon"] * taille, entree["hauteur"] * taille
    sombre = [ton(c, 0.8) for c in tons]
    # Fourré bas: trois masses de feuilles aplaties, décalées (pas un dôme rond).
    masses = []
    for i in range(3):
        a = graine + i * 2.2
        d = R * (0.12 if i == 0 else 0.42)
        masse = (math.cos(a) * d, 0.0, math.sin(a) * d, R * entre(0.42, 0.55, graine + i), graine + i * 2.1)
        dessus = s.calotte(*masse, sombre[i % len(sombre)], segments=7, dome=0.75, dents=0.3, laches=0, rangs=2)
        masses.append((*masse[:4], dessus))
    tige = ctx.tons("tige_ronce")
    epine = ctx.un("epine")
    grappes = []
    lignes = []
    feuilles = []
    fil: list = []  # points des tiges, pour écarter les mûres
    n = entree.get("tiges", 6)
    for i in range(n):
        a = graine * 1.9 + i / n * math.tau + penche(graine + i, 0.35)
        # Elle part d'un côté du fourré et retombe de l'autre côté (on passe au-dessus du coeur).
        b = a + math.pi * entre(0.55, 0.95, graine + i * 5)
        p0 = np.array((math.cos(a) * R * 0.32, H * 0.32, math.sin(a) * R * 0.32))
        p2 = np.array((math.cos(b) * R * entre(1.05, 1.3, graine + i * 4.3), 0.004, math.sin(b) * R * entre(1.05, 1.3, graine + i * 4.3)))
        milieu = (p0 + p2) / 2
        sommet = np.array((milieu[0] * 0.5, H * entre(0.85, 1.1, graine + i * 3.1), milieu[2] * 0.5))
        c = sommet * 2 - (p0 + p2) / 2

        def arc(t, p0=p0, c=c, p2=p2):
            return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * c + t * t * p2

        ts = (0.0, 0.2, 0.4, 0.6, 0.8, 1.0)
        pts = [arc(t) for t in ts]
        fil.extend(np.array(pts[j]) + (np.array(pts[j + 1]) - np.array(pts[j])) * u / 8 for j in range(5) for u in range(9))

        # Ce qui pousse sur la tige s'accroche à la ligne brisée du tube (pas à l'arc exact, dont
        # elle s'écarte de 2 cm au sommet): rien ne flotte à côté de la tige.
        def courbe(t, ts=ts, pts=pts):
            t = min(max(t, 0.0), 1.0)
            k = min(len(ts) - 2, max(0, sum(1 for u in ts if u <= t) - 1))
            f = (t - ts[k]) / (ts[k + 1] - ts[k])
            return pts[k] * (1 - f) + pts[k + 1] * f

        s.tube([(*p, 0.0085 - 0.003 * t) for p, t in zip(pts, ts)], 3, "tige", tige[i % len(tige)])
        for k, t in enumerate((0.3, 0.55, 0.82)):
            p = courbe(t)
            tg = courbe(t + 0.01) - courbe(t - 0.01)
            tg /= np.linalg.norm(tg)
            cote = np.cross(tg, (0.0, 1.0, 0.0))
            cote /= np.linalg.norm(cote) + 1e-12
            dehors = cote * (1 if k % 2 else -1) * 0.8 + np.array((0.0, 0.6, 0.0))
            dehors /= np.linalg.norm(dehors)
            r = 0.007
            pied = [p + dehors * 0.002 + cote * r * 0.6, p + dehors * 0.002 - cote * r * 0.6, p + dehors * 0.002 - tg * r * 1.4]
            pointe = p + dehors * 0.022 - tg * 0.011
            s.morceau(pied + [pointe], [(0, 1, 3), (1, 2, 3), (2, 0, 3)], "tige", epine, coeur=p)
        # Feuilles tout le long de l'arc, alternées, trois folioles (cinq sur la première tige).
        # La grappe de mûres est au milieu de l'arc (t = 0,53): les feuilles s'écartent d'elle.
        for k, t in enumerate((0.2, 0.37, 0.69, 0.86)):
            p = courbe(t)
            tg = courbe(t + 0.01) - courbe(t - 0.01)
            tg[1] = 0.0
            tg /= np.linalg.norm(tg) + 1e-12
            cote = np.cross(tg, (0.0, 1.0, 0.0)) * (1 if (i + k) % 2 else -1)
            d = cote * 0.8 + tg * 0.4 + np.array((0.0, 0.3, 0.0))
            d /= np.linalg.norm(d)
            base = p + d * 0.01
            lg = 0.11 * taille * (1.0 if 0 < k < 3 else 0.85)

            angles = (0.0, -0.75, 0.75, -1.45, 1.45) if (i == 0 and k == 2) else (0.0, -0.85, 0.85)
            axe = np.cross(d, cote)
            axe /= np.linalg.norm(axe) + 1e-12
            feuilles.append((base, lg, i))
            for j, ang in enumerate(angles):
                dj = d * math.cos(ang) + np.cross(axe, d) * math.sin(ang)
                dj[1] = max(dj[1], 0.08)
                f = 1.0 if j == 0 else (0.8 if j < 3 else 0.6)
                _foliole(s, base, dj, lg * f, lg * 0.62 * f, tons[(i + j + k) % len(tons)], ton(tons[0], 0.72))
        lignes.append(pts)
        grappes.append(([courbe(t) for t in (0.53, 0.49, 0.57, 0.45, 0.61)], i))

    def loin_des_autres(p, i, marge):
        """La grappe est-elle à `marge` au moins des autres tiges (aucune ne la traverse) ?"""
        for j, pts in enumerate(lignes):
            if j == i:
                continue
            for a, b in zip(pts, pts[1:]):
                ab = b - a
                t = max(0.0, min(1.0, float(np.dot(p - a, ab) / (np.dot(ab, ab) + 1e-12))))
                if np.linalg.norm(p - (a + ab * t)) < marge:
                    return False
        return True

    # Une grappe ne se met ni sur une autre tige ni dans une feuille (rien ne la traverse).
    rf = entree["fruits"]["rayon"] * taille if entree.get("fruits") else 0.03

    def libre(p, i):
        c = p + np.array((0.0, 0.008 + rf * 1.75, 0.0))
        return loin_des_autres(c, i, rf * 2.8 + 0.01) and all(np.linalg.norm(c - b) > lg * 1.05 + rf * 1.6 for b, lg, j in feuilles if j != i)


    choisies = []
    for essais, i in grappes:
        place = next((p for p in essais if libre(p, i)), None)
        if place is not None:
            choisies.append((place, i))
    grappes = choisies


    # Mûres: des grappes de quatre ou cinq, posées sur le dessus de l'arc.
    if fruits:
        f = entree["fruits"]
        noire, rouge = ctx.tons(f["teinte"])[0], ctx.tons(f["teinte"])[1]
        rf = f["rayon"] * taille
        for g, (p, i) in enumerate(grappes[: f["nombre"]]):
            places = ((0.0, 0.0, 0.0), (0.9, -0.35, 0.3), (-0.8, -0.3, 0.45), (0.2, -0.4, -0.9), (-0.3, 0.55, -0.35))
            # Le pédoncule: de la tige au coeur de la grappe (la grappe tient à la tige).
            s.tube([(p[0], p[1], p[2], 0.004), (p[0], p[1] + 0.008 + rf * 1.75, p[2], 0.004)], 3, "tige", ctx.tons("tige_ronce")[i % 3], bouts=(True, True))

            for k, (dx, dy, dz) in enumerate(places[: 4 + (g % 3 == 0)]):
                c = noire if (k + g) % 3 else rouge
                # La grappe pend sur la tige (posée dessus, la tige ne la traverse pas).
                s.octa(rf, rf, rf, at(p[0] + dx * rf * 1.5, p[1] + 0.008 + rf * 1.75 + dy * rf * 1.5, p[2] + dz * rf * 1.5, k + g), "fruit", c, dessus=ton(c, 1.25))

        # Et des grappes sur les masses de feuilles, là où la vue plongeante les montre: une mûre a sa
        # vraie taille (4 cm de rayon au plus, écart de pose compris), c'est la grappe et ses couleurs
        # qui se lisent à 18 m de vue (VP03, GN04).
        poses: list = [np.array((p[0], p[1] + 0.008 + rf * 1.75, p[2])) for p, _ in grappes]
        reste = f.get("sur_feuilles", 0)
        for q in range(7):
            for m, (x, y, z, _r, dessus) in enumerate(masses):
                if reste <= 0:
                    break
                coeur, p = np.array((x, y, z)), np.array(dessus[q])
                haut = (p - coeur) / np.linalg.norm(p - coeur)
                if any(np.linalg.norm(p - o) < rf * 5 for o in poses):
                    continue
                if any(np.linalg.norm(p - np.array(o[:3])) < o[3] * 0.98 for n_, o in enumerate(masses) if n_ != m):
                    continue
                if any(np.linalg.norm(p - t_) < rf * 3 + 0.01 for t_ in fil):
                    continue
                poses.append(p)
                reste -= 1
                cote = np.cross(haut, (0.0, 1.0, 0.0))
                cote /= np.linalg.norm(cote) + 1e-12
                autre = np.cross(cote, haut)
                # Quatre mûres qui se touchent: une au milieu, trois autour, un peu enfoncées.
                for k, (u, w) in enumerate(((0.0, 0.0), (1.9, 0.4), (-1.2, 1.5), (-0.7, -1.7))):
                    c = p + (cote * u + autre * w) * rf - haut * rf * (0.05 if k == 0 else 0.35)
                    teinte = rouge if (k + len(poses)) % 3 == 0 else noire
                    s.octa(rf, rf, rf, at(c[0], c[1], c[2], q + k), "fruit", teinte, dessus=ton(teinte, 1.12))


def _un_buisson(entree: dict, ctx: Contexte, graine: float, taille: float, fruits: bool) -> Atelier:

    s = Atelier(graine)
    tons = ctx.tons(entree["feuillage"])
    R, H = entree["rayon"] * taille, entree["hauteur"] * taille
    forme = entree["forme"]
    sommets = []
    if forme == "fourre":
        _ronce(s, ctx, entree, graine, taille, fruits)
        return s
    elif forme == "boule":
        # Buisson à baies: trois rejets qui montent du pied et finissent dans la masse ronde
        # (fermée, comme celles des arbres), trois épaules plus basses autour, écartées des rejets
        # et retirées si elles percent la masse (même règle que les masses d'un arbre).
        bois = ctx.tons("ecorce_pommier")
        depart = graine * 1.3
        rejets = []
        for i in range(3):
            a = depart + (i + 0.5) / 3 * math.tau
            rejets.append([(math.cos(a) * 0.04, 0, math.sin(a) * 0.04, 0.028), (math.cos(a) * R * 0.22, H * 0.5, math.sin(a) * R * 0.22, 0.018)])
        masses = [(0.0, H * 0.42, 0.0, R * 0.86, graine, 8, 3)]
        geos = [masse_fermee(0.0, H * 0.42, 0.0, R * 0.86, graine, 8, 0.95, 0.24, 3)[:2]]
        for i in range(3):
            a = depart + i / 3 * math.tau
            y, r = H * entre(0.2, 0.28, graine + i), R * entre(0.48, 0.54, graine + i * 3.3)
            d = R * 0.56
            for essai in range(16):
                g = graine + (i + 1) * 2.1 + essai * 0.173
                geo = masse_fermee(math.cos(a) * d, y, math.sin(a) * d, r, g, 6, 0.95, 0.24, 2)[:2]
                if not any(_touche(l, [geo], 0.02) for l in rejets) and not any(_traverse(geo, o) for o in geos):
                    break
                d += R * 0.03
            masses.append((math.cos(a) * d, y, math.sin(a) * d, r, g, 6, 2))
            geos.append(geo)
        for i, l in enumerate(rejets):
            s.tube(l, 4, "tige", bois[i % len(bois)], bouts=(False, True))
        for i, (x, y, z, r, g, pans, rangs) in enumerate(masses):
            dessus = s.masse(x, y, z, r, g, ton(tons[i % len(tons)], 0.84 if i == 0 else 1.0), segments=pans, dome=0.95, dents=0.24, rangs=rangs)
            sommets.append((x, y, z, dessus))
    else:
        raise SystemExit(f"{entree['id']}: forme de buisson inconnue « {forme} »")
    f = entree.get("fruits")
    if f and fruits:
        # Posées sur le dessus des masses, à moitié dans les feuilles, jamais deux au même point,
        # jamais à travers une autre masse ni une autre baie.
        teintes = ctx.tons(f["teinte"])
        rf = f["rayon"] * taille
        pris = set()
        poses: list = []
        for i in range(f["nombre"]):
            j = i % len(sommets)
            x, y, z, dessus = sommets[j]
            libres = [q for q in range(len(dessus)) if (j, q) not in pris]
            k0 = int(tirage(graine + i * 7.9) * len(libres))
            for q in libres[k0:] + libres[:k0]:
                p = np.array(dessus[q])
                c = np.array((x, y, z))
                f_ = p + (c - p) / (np.linalg.norm(c - p) + 1e-12) * rf * 0.4
                mf = at(f_[0], f_[1], f_[2], tirage(graine + i * 7.9) * math.tau)
                geo = ((OCTA_V * rf) @ mf[:3, :3].T + mf[:3, 3], OCTA_F)
                if any(_traverse(geo, o) for k, o in enumerate(geos) if k != j) or any(_traverse(geo, o) for o in poses):
                    continue
                pris.add((j, q))
                poses.append(geo)
                s.octa(rf, rf, rf, mf, "fruit", teintes[i % len(teintes)])
                break
    return s


def buisson(entree: dict, ctx: Contexte) -> list[dict]:
    formes = [{"suffixe": "", "graine": entree["graine"], "taille": 1.0}] + [
        {"suffixe": "-" + v["suffixe"], "graine": v["graine"], "taille": v.get("taille", 1.0)} for v in entree.get("variantes", [])
    ]
    out = []
    for f in formes:
        ident = entree["id"] + f["suffixe"]
        etats_ids = {}
        if "bare" in entree.get("etats", []):
            etats_ids["bare"] = f"{ident}-bare"
            out.append(_modele(etats_ids["bare"], _un_buisson(entree, ctx, f["graine"], f["taille"], False), etat="bare", de=ident))
        out.append(
            _modele(
                ident,
                _un_buisson(entree, ctx, f["graine"], f["taille"], True),
                states=etats_ids,
                variants=[entree["id"] + g["suffixe"] for g in formes if g is not f],
                jitter={"yaw": True, "scale": [0.92, 1.08]},
            )
        )
    return out


# ====================================================================== rochers
def _herbes_au_pied(s: Atelier, ctx: Contexte, rayon: float, graine: float, nombre: int):
    tons = ctx.tons("herbe")
    for i in range(nombre):
        a = graine + i * 2.4
        x, z = math.cos(a) * rayon, math.sin(a) * rayon
        for k in range(3):
            b = a + (k - 1) * 0.7
            s.brin((x, 0, z), (x + math.cos(b) * 0.07, entre(0.12, 0.2, graine + i + k), z + math.sin(b) * 0.07), 0.035, "tige", tons[(i + k) % len(tons)])


def _dessus_de(triangles, x: float, z: float):
    """Hauteur du dessus d'un volume (ses triangles) à l'aplomb de (x, z), `None` hors de lui."""
    haut = None
    for p in triangles:
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = p
        det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if abs(det) < 1e-12:
            continue
        u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det
        v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det
        if u < 0 or v < 0 or u + v > 1:
            continue
        y = u * ay + v * by + (1 - u - v) * cy
        haut = y if haut is None else max(haut, y)
    return haut


def _un_rocher(entree: dict, ctx: Contexte, graine: float, entame: bool) -> Atelier:
    s = Atelier(graine)
    tons = ctx.tons("pierre")
    dessus = ctx.un("pierre_dessus")
    frais = ctx.un("pierre_fraiche")
    taille = entree["taille"]
    if taille == "petit":
        # Galets de la grève (revue n° 3, L8: polyèdres crème à contour noir, lus comme des os sur le
        # sable): une pierre de la taille d'un pain, ovale et trapue, et deux plus petites serrées
        # contre elle (un massif, pas des branches en croix qui se lisent comme un os); beaucoup de facettes peu inclinées, aucune pointe, gris-beige un peu plus sombre
        # que le sable.
        tons_g = ctx.tons("galet_greve")
        dessus_g = ctx.un("galet_greve_dessus")
        r = entre(0.2, 0.24, graine)
        s.galet(r, r * 0.62, r * 0.8, at(0.02, 0, -0.01, graine), "pierre", tons_g[0], graine, points=44, dessus=dessus_g, pose=0.3, ecart=0.05)
        for i in range(2):
            a = graine * 1.7 + i * 2.6
            rr = entre(0.11, 0.15, graine + i * 3.3)
            d = r * 0.62 + rr * 0.5
            s.galet(rr, rr * 0.62, rr * 0.8, at(math.cos(a) * d, 0, math.sin(a) * d, a), "pierre", tons_g[(i + 1) % len(tons_g)], graine + i + 1, points=30, dessus=dessus_g, pose=0.3, ecart=0.05)
        return s
    grand = taille == "grand"
    R = 0.62 if grand else 0.4
    corps = [(0.0, 0.0, R, R * (1.05 if grand else 0.86), R * 0.86, 20 if grand else 16)]
    if grand:
        corps.append((R * 0.62, -R * 0.38, R * 0.62, R * 0.62, R * 0.6, 13))
        corps.append((-R * 0.66, R * 0.3, R * 0.5, R * 0.46, R * 0.52, 11))
    else:
        corps.append((R * 0.7, R * 0.3, R * 0.52, R * 0.44, R * 0.5, 11))
    dessus_pierre = []
    pierres: list = []
    coussins: list = []
    for i, (x, z, rx, ry, rz, pts) in enumerate(corps):
        coupe = None
        if entame and i == 0:
            # Le pic a fait sauter un pan: une cassure claire, tournée vers le sud-est.
            coupe = ((0.38, 0.3, 0.3), (0.62, 0.42, 0.66))
        debut = len(s.tris)
        s.galet(rx, ry, rz, at(x, 0, z, graine + i * 1.9), "pierre", tons[i % len(tons)], graine + i * 4.7, points=pts, dessus=dessus, coupe=coupe, frais=frais, pose=0.2)
        corps_tris = np.array([t[1] for t in s.tris[debut:]])
        dessus_pierre += list(corps_tris)
        pierres.append((corps_tris.reshape(-1, 3), np.arange(len(corps_tris) * 3).reshape(-1, 3)))
    if entame:
        for i in range(5):
            a = 0.75 + (i - 2) * 0.42
            d = R * entre(1.02, 1.3, graine + i * 2.2)
            rr = entre(0.05, 0.09, graine + i * 5.1)
            s.galet(rr, rr * 0.6, rr * 0.8, at(math.cos(a) * d, 0.0, math.sin(a) * d, a * 2), "pierre", frais if i % 2 else tons[i % len(tons)], graine + 9 + i, points=7, pose=0.2)
    if entree.get("mousse"):
        vert = ctx.tons("mousse")
        for i in range(4 if grand else 3):
            a = graine * 2.3 + i * 1.9 + 2.2
            d = R * entre(0.15, 0.5, graine + i * 3.9)
            x, z = math.cos(a) * d, math.sin(a) * d
            # La mousse coiffe le dessus, côté nord et ouest (le moins de soleil): un coussin fermé
            # assis dans la pierre (son ventre y entre), au dessus réel de la pierre en ce point.
            rr = R * entre(0.26, 0.36, graine + i * 2.7)
            for essai in range(12):
                haut = _dessus_de(dessus_pierre, x, z)
                g = graine + i * 6.1 + essai * 0.173
                if haut is not None:
                    geo = masse_fermee(x, haut - rr * 0.1, z, rr, g, 6, 0.4, 0.22, 2, 0.3, 0.05)[:2]
                    if not any(_traverse(geo, p) for p in pierres + coussins):
                        break
                # Plus près du sommet de la pierre, un peu plus petit.
                x, z, rr = x * 0.85, z * 0.85, rr * 0.95
            else:
                continue
            coussins.append(geo)
            s.masse(x, haut - rr * 0.1, z, rr, g, vert[i % len(vert)], mat="mousse", segments=6, dome=0.4, dents=0.22, rangs=2, ventre=0.3, penche_max=0.05)
    _herbes_au_pied(s, ctx, R * (1.12 if grand else 1.08), graine, 4 if grand else 3)
    return s


def rocher(entree: dict, ctx: Contexte) -> list[dict]:
    formes = [{"suffixe": "", "graine": entree["graine"]}] + [{"suffixe": "-" + v["suffixe"], "graine": v["graine"]} for v in entree.get("variantes", [])]
    out = []
    for f in formes:
        ident = entree["id"] + f["suffixe"]
        etats_ids = {}
        if "chipped" in entree.get("etats", []):
            etats_ids["chipped"] = f"{ident}-chipped"
            out.append(_modele(etats_ids["chipped"], _un_rocher(entree, ctx, f["graine"], True), etat="chipped", de=ident))
        out.append(
            _modele(
                ident,
                _un_rocher(entree, ctx, f["graine"], False),
                states=etats_ids,
                variants=[entree["id"] + g["suffixe"] for g in formes if g is not f],
                jitter={"yaw": True, "scale": [0.88, 1.12]},
            )
        )
    return out


# ====================================================================== fleurs et herbes
def _touffe_d_herbe(s: Atelier, ctx: Contexte, x: float, z: float, graine: float, hauteur: float, brins: int = 5, teinte: str = "herbe"):
    tons = ctx.tons(teinte)
    for k in range(brins):
        a = graine * 3.1 + k / brins * math.tau
        e = entre(0.25, 0.6, graine + k * 1.7)
        s.brin((x + math.cos(a) * 0.015, 0, z + math.sin(a) * 0.015), (x + math.cos(a) * hauteur * e, hauteur * entre(0.6, 1.0, graine + k), z + math.sin(a) * hauteur * e), hauteur * 0.22, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.78))


def _corolle(s: Atelier, x, y, z, rayon, pans, teinte, envers, graine, creux=0.022):
    """Corolle en coupe à pans, visible de dessus et de côté."""
    pts = [(0, -0.012, 0)] + [(math.cos(k / pans * math.tau) * rayon, creux + 0.014 * (k % 2), math.sin(k / pans * math.tau) * rayon) for k in range(pans)]
    m = at(x, y, z, tirage(graine) * 6.3, penche(graine, 0.3), penche(graine + 1, 0.3))
    s.morceau(pts, [(0, k + 1, (k + 1) % pans + 1) for k in range(pans)], "fleur", teinte, m, coeur=(0, -1, 0), double=True, envers=envers)


JARDIN_DE_SAISON = ("spring", "summer", "autumn", "winter")


def _jardin_de_saison(s: Atelier, ctx: Contexte, graine: float, saison: str):
    """La planche du cantonnier à chaque saison, sur sa butte de terre noire (la terre
    de la `planche-de-jardin` en couvre les 5 premiers cm): on voit ce qui s'y
    cueille (violettes, capucines, pommes de terre sous leurs fanes jaunies, poireaux)."""
    terre = ctx.tons("terre_mouillee")
    s.octa(0.36, 0.11, 0.3, at(0, 0, 0, graine), "terre", terre[0], dessus=ctx.un("terre_mouillee_dessus"))

    def pose(i, n, d):
        # Le pied est pris dans la terre: la butte descend vers ses bords, et sous elle le sol.
        a = graine + i / n * math.tau
        return math.cos(a) * d, max(0.0, 0.105 - 0.48 * d), math.sin(a) * d, a

    def tige_et_corolle(x, y, z, h, rayon, teintes, tige, i):
        px, pz = x + penche(graine + i, 0.05), z + penche(graine + i + 2, 0.05)
        s.tube([(x, y, z, 0.008), (px, h, pz, 0.007)], 3, "tige", tige, rond=True)
        _corolle(s, px, h + 0.012, pz, rayon, 5, teintes[i % len(teintes)], ton(teintes[0], 0.8), graine + i)

    if saison == "spring":
        # Coussin bas de feuilles en coeur, les violettes juste au-dessus.
        feuilles, violet = ctx.tons("feuille_potager"), [ton(t, 1.3) for t in ctx.tons("violette")]
        for i in range(8):
            x, y, z, a = pose(i, 8, 0.06 if i % 2 else 0.13)
            s.feuille((x, y, z), (math.cos(a), 0.6, math.sin(a)), 0.22, 0.17, "tige", feuilles[i % len(feuilles)], envers=ton(feuilles[0], 0.75), cambre=0.35)
        for i in range(6):
            x, y, z, _ = pose(i + 0.5, 6, 0.0 if i == 0 else 0.23 if i % 2 else 0.15)
            tige_et_corolle(x, y, z, 0.2 + 0.03 * (i % 3), 0.092, violet, feuilles[0], i)
    elif saison == "summer":
        # Feuilles rondes étalées, qui courent hors de la butte; corolles orange par-dessus.
        feuilles, orange = ctx.tons("feuille_capucine"), ctx.tons("capucine")
        for i in range(9):
            x, y, z, a = pose(i, 9, 0.08 if i % 3 == 0 else 0.2)
            s.feuille((x, y, z), (math.cos(a), 0.7 if i % 3 == 0 else 0.4, math.sin(a)), 0.24, 0.23, "tige", feuilles[i % len(feuilles)], envers=ton(feuilles[0], 0.75), cambre=0.45)
        for i in range(6):
            x, y, z, _ = pose(i + 0.5, 6, 0.0 if i == 0 else 0.21 if i % 2 else 0.13)
            tige_et_corolle(x, y, z, 0.24 + 0.04 * (i % 3), 0.085, orange, feuilles[0], i)
    elif saison == "autumn":
        # Fanes jaunies couchées sur la terre: les tubercules affleurent entre elles.
        fanes, patate = ctx.tons("feuille_soif") + ctx.tons("paille"), ctx.tons("patate")
        for i in range(12):
            x, y, z, a = pose(i, 12, 0.05 if i % 3 == 0 else 0.13)
            s.feuille((x, y, z), (math.cos(a), 0.9 if i % 3 == 0 else 0.3, math.sin(a)), 0.3 if i % 3 == 0 else 0.27, 0.11, "tige", fanes[i % len(fanes)], envers=ton(fanes[0], 0.75), cambre=0.6)
        for i in range(4):
            x, y, z, a = pose(i + 0.45, 4, 0.33)
            s.octa(0.085, 0.07, 0.065, at(x, y + 0.02, z, a), "fruit", ton(patate[0], 1.0 - 0.06 * (i % 2)))
    else:
        # Trois gros poireaux: fût blanc sorti de terre, feuilles bleutées en éventail.
        fut, feuilles = ctx.tons("poireau_fut"), ctx.tons("poireau_feuille")
        for i in range(3):
            x, y, z, a = pose(i, 3, 0.17)
            s.tube([(x, y, z, 0.05), (x, y + 0.17, z, 0.045)], 5, "tige", fut[i % len(fut)], rond=True, bouts=(False, True), coupe=feuilles[1])
            for k in range(5):
                b = a + 0.6 + k / 5 * math.tau
                s.feuille((x + math.cos(b) * 0.012, y + 0.15, z + math.sin(b) * 0.012), (math.cos(b) * 0.7, 0.9, math.sin(b) * 0.7), 0.36 - 0.03 * (k % 3), 0.13, "tige", feuilles[(i + k) % len(feuilles)], envers=ton(feuilles[0], 0.78), cambre=0.4)


def _une_fleur(entree: dict, ctx: Contexte, graine: float) -> Atelier:
    s = Atelier(graine)
    sorte = entree["sorte"]
    n, H = entree["tiges"], entree["hauteur"]
    tige = ctx.tons("tige")
    corolle = ctx.tons(entree["corolle"])
    if sorte == "herbe":
        # Herbes à cueillir: un coussin de feuilles larges en couronnes, des boutons d'or dessus.
        tons = ctx.tons("feuille_potager")
        for i in range(n):
            a = graine + i / n * math.tau
            d = 0.0 if i == 0 else entre(0.12, 0.2, graine + i * 2.9)
            x, z = math.cos(a) * d, math.sin(a) * d
            for k in range(3):
                b = a + k * 2.1 + i
                s.feuille((x, 0.01, z), (math.cos(b), entre(0.55, 0.9, graine + i + k), math.sin(b)), H * entre(0.7, 0.95, graine + k * 3 + i), H * 0.5, "tige", tons[(i + k) % len(tons)], envers=ton(tons[0], 0.72), cambre=0.35)
        for i in range(4):
            a = graine * 1.9 + i * 1.7
            d = entre(0.04, 0.2, graine + i * 4.1)
            x, z = math.cos(a) * d, math.sin(a) * d
            h = H * entre(0.95, 1.2, graine + i)
            s.tube([(x, 0, z, 0.009), (x + penche(graine + i, 0.03), h, z + penche(graine + i + 2, 0.03), 0.007)], 3, "tige", tige[i % len(tige)], rond=True)
            _corolle(s, x + penche(graine + i, 0.03), h, z + penche(graine + i + 2, 0.03), 0.05, 5, corolle[i % len(corolle)], ton(corolle[0], 0.8), graine + i, creux=0.012)
        return s
    if sorte == "jardin-fou":
        # Ce qui repousse dans la planche du cantonnier: du feuillage de jardin sur une butte de terre
        # noire. État de base; à chaque saison, l'état du même nom montre ce qui se cueille.
        terre = ctx.tons("terre_mouillee")
        s.octa(0.36, 0.07, 0.3, at(0, 0, 0, graine), "terre", terre[0], dessus=ctx.un("terre_mouillee_dessus"))
        lames, rondes = ctx.tons("poireau_feuille"), ctx.tons("feuille_capucine")
        for i in range(n):
            a = graine + i / n * math.tau
            d = 0.0 if i == 0 else 0.17
            x, z = math.cos(a) * d, math.sin(a) * d
            for k in range(3):
                b = a + k * 2.1 + i
                tons = lames if i % 2 == 0 else rondes
                s.feuille((x, 0.045 if i == 0 else 0.022, z), (math.cos(b) * 0.7, 0.9, math.sin(b) * 0.7), H * (0.95 if i % 2 == 0 else 0.62), H * (0.24 if i % 2 == 0 else 0.42), "tige", tons[(i + k) % len(tons)], envers=ton(tons[0], 0.78), cambre=0.45)
        return s
    if sorte in JARDIN_DE_SAISON:
        _jardin_de_saison(s, ctx, graine, sorte)
        return s
    _touffe_d_herbe(s, ctx, 0, 0, graine, 0.2, 6)
    for i in range(n):
        a = graine + i * 2.4
        d = entre(0.08, 0.34, graine + i * 3.7)
        x, z = math.cos(a) * d, math.sin(a) * d
        h = H * entre(0.7, 1.12, graine + i * 1.3)
        tx, tz = x + penche(graine + i, 0.07), z + penche(graine + i + 2, 0.07)
        mi = ((x + tx) / 2 + penche(graine + i * 5, 0.03), h * 0.55, (z + tz) / 2 + penche(graine + i * 7, 0.03))
        s.tube([(x, 0, z, 0.011), (*mi, 0.009), (tx, h, tz, 0.008)], 3, "tige", tige[i % len(tige)], rond=True)
        if i == n - 1:
            # Un bouton encore fermé, penché: le prochain à s'ouvrir.
            s.octa(0.024, 0.04, 0.024, at(tx, h + 0.01, tz, 0, 0.5), "fleur", ton(tige[0], 1.1))
            continue
        # Corolle large (le coquelicot se repère de loin), coeur sombre.
        rc = entre(0.085, 0.105, graine + i * 2.1)
        _corolle(s, tx, h + 0.012, tz, rc, 5, corolle[i % len(corolle)], ton(corolle[0], 0.8), graine + i)
        s.octa(0.022, 0.014, 0.022, at(tx, h + 0.024, tz), "fleur", ctx.un("coeur"))
    return s


def fleur(entree: dict, ctx: Contexte) -> list[dict]:
    formes = [{"suffixe": "", "graine": entree["graine"]}] + [{"suffixe": "-" + v["suffixe"], "graine": v["graine"]} for v in entree.get("variantes", [])]
    out = []
    for f in formes:
        ident = entree["id"] + f["suffixe"]
        etats_ids = {etat: f"{ident}-{etat}" for etat in entree.get("etats", [])}
        for etat, nom in etats_ids.items():
            out.append(_modele(nom, _une_fleur({**entree, "sorte": etat}, ctx, f["graine"]), etat=etat, de=ident))
        out.append(_modele(ident, _une_fleur(entree, ctx, f["graine"]), states=etats_ids, variants=[entree["id"] + g["suffixe"] for g in formes if g is not f], jitter={"yaw": True, "scale": [0.9, 1.1]}))
    return out


# ====================================================================== bois à ramasser
def _buche(s: Atelier, ctx: Contexte, x, y, z, cap, longueur, rayon, graine, incline=0.0):
    ecorce = ctx.tons("ecorce_chene")
    coupe = ctx.tons("bois_coupe")
    dx, dz = math.cos(cap) * longueur / 2, math.sin(cap) * longueur / 2
    dy = math.sin(incline) * longueur / 2
    s.tube([(x - dx, y - dy, z - dz, rayon), (x + dx, y + dy, z + dz, rayon * 0.94)], 6, "bois", choix(ecorce, graine), tremble=0.008, bouts=(True, True), coupe=choix(coupe, graine + 1), tors=graine)


def _un_bois(entree: dict, ctx: Contexte, graine: float, vide: bool) -> Atelier:
    s = Atelier(graine)
    if entree["sorte"] == "branches":
        # Branches mortes tombées: trois bois gris croisés, des moignons de rameaux.
        tons = ctx.tons("bois_mort")
        for i in range(3):
            a = graine + i * 1.1 + 0.2
            long = entre(0.78, 0.96, graine + i * 2.3)
            cx, cz = penche(graine + i, 0.08), penche(graine + i + 4, 0.08)
            r = entre(0.04, 0.052, graine + i)
            y = r + i * 0.055
            p0 = (cx - math.cos(a) * long / 2, y - 0.02 * i, cz - math.sin(a) * long / 2)
            p1 = (cx + math.cos(a) * long * 0.1, y + 0.012, cz + math.sin(a) * long * 0.1)
            p2 = (cx + math.cos(a + 0.2) * long / 2, y, cz + math.sin(a + 0.2) * long / 2)
            s.tube([(*p0, r), (*p1, r * 0.85), (*p2, r * 0.5)], 5, "bois", tons[i % len(tons)], tremble=0.006, bouts=(True, True), coupe=ton(tons[0], 1.25))
            b = a + (1.0 if i % 2 else -1.0)
            s.tube([(*p1, r * 0.6), (p1[0] + math.cos(b) * 0.22, p1[1] + 0.08, p1[2] + math.sin(b) * 0.22, r * 0.3)], 4, "bois", tons[(i + 1) % len(tons)], bouts=(False, True))
        return s
    # Tas de bois: deux piquets de chaque côté, les bûches rangées en pyramide (4, 3, 2) entre eux.
    # Chaque bûche repose sur les deux du rang dessous (rang du bas: un pan à plat sur le sol).
    from mobilier import rondin_z

    piquet = ctx.tons("piquet")
    for cx in (-0.39, 0.39):
        for cz in (-0.17, 0.17):
            s.box(0.06, 0.78, 0.06, at(cx, 0.39, cz, 0.1), "bois", piquet[int(cx > 0)], tremble=0.004)
    ecorce = ctx.tons("ecorce_chene")
    coupe = ctx.tons("bois_coupe")
    rc, pans = 0.09, 5
    ri = rc * math.cos(math.pi / pans)
    pas = 2 * ri + 0.006
    rangs = (4, 3, 2) if not vide else (2,)
    k = 0
    for rang, nombre in enumerate(rangs):
        y = ri + rang * pas * math.sqrt(3) / 2
        for i in range(nombre):
            x = (i - (nombre - 1) / 2) * pas
            if vide:
                x = -0.2 + i * 0.19
            rondin_z(s, x, y, -0.21 + penche(graine + k * 1.7, 0.02), 0.21 + penche(graine + k * 2.9, 0.02), rc, pans, ecorce[k % len(ecorce)], coupe[k % len(coupe)], phase=0.0)
            k += 1
    if vide:
        for i in range(3):
            s.box(0.1, 0.02, 0.05, at(0.1 + i * 0.09, 0.012, penche(graine + i, 0.15), i * 1.3), "bois", ctx.un("bois_coupe", i), tremble=0.006)
    return s


def bois(entree: dict, ctx: Contexte) -> list[dict]:
    formes = [{"suffixe": "", "graine": entree["graine"]}] + [{"suffixe": "-" + v["suffixe"], "graine": v["graine"]} for v in entree.get("variantes", [])]
    out = []
    tas = entree["sorte"] == "tas"
    for f in formes:
        ident = entree["id"] + f["suffixe"]
        etats_ids = {}
        if "bare" in entree.get("etats", []):
            etats_ids["bare"] = f"{ident}-bare"
            out.append(_modele(etats_ids["bare"], _un_bois(entree, ctx, f["graine"], True), etat="bare", de=ident))
        notice = {} if tas else {"jitter": {"yaw": True, "scale": [0.9, 1.1]}}
        out.append(_modele(ident, _un_bois(entree, ctx, f["graine"], False), states=etats_ids, variants=[entree["id"] + g["suffixe"] for g in formes if g is not f], **notice))
    return out


# ====================================================================== repères discrets
def repere(entree: dict, ctx: Contexte) -> list[dict]:
    graine = entree["graine"]
    s = Atelier(graine)
    sorte = entree["sorte"]
    if sorte == "fouille":
        # Terre remuée: une motte basse, des mottes rejetées autour, et des éclats clairs qui
        # affleurent: c'est eux qu'on repère (« le sol scintille »).
        terre = ctx.tons("terre_billon")
        s.galet(0.3, 0.1, 0.26, at(0, 0, 0, graine), "terre", terre[0], graine, points=13, dessus=ctx.un("terre_billon_dessus"), pose=0.3)
        for i in range(4):
            a = graine + i * 1.7
            rr = entre(0.05, 0.08, graine + i)
            s.galet(rr, rr * 0.6, rr, at(math.cos(a) * 0.32, 0, math.sin(a) * 0.32, a), "terre", terre[(i + 1) % len(terre)], graine + i + 3, points=7, pose=0.25)
        quartz = ctx.tons("quartz")
        for i in range(4):
            a = graine * 1.3 + i * 1.7
            d = 0.0 if i == 0 else entre(0.36, 0.42, graine + i * 3.1)
            h = entre(0.13, 0.18, graine + i * 1.9) * (1.15 if i == 0 else 0.8)
            # Éclat dressé: un cristal à quatre pans, penché.
            s.morceau(
                [(-0.045, 0, -0.035), (0.045, 0, -0.035), (0.035, 0, 0.042), (-0.038, 0, 0.038), (0.006, h, 0.0)],
                [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (0, 3, 2, 1)],
                "pierre",
                quartz[i % len(quartz)],
                at(math.cos(a) * d, 0.0, math.sin(a) * d, a, penche(graine + i, 0.3), penche(graine + i + 1, 0.3)),
            )
        ecarts = {"yaw": True, "scale": [0.95, 1.05]}
        if "bare" not in entree.get("etats", []):
            return [_modele(entree["id"], s, states={}, variants=[], jitter=ecarts)]
        # Fouillé: un creux sombre, la terre rejetée d'un seul côté, plus un éclat. On voit de loin
        # que quelqu'un est déjà passé.
        vide = Atelier(graine + 1)
        vide.galet(0.27, 0.035, 0.22, at(0, 0, 0, graine), "terre", terre[-1], graine, points=11, dessus=ctx.un("creux"), pose=0.3)
        for i in range(4):
            a = graine + (i - 1.5) * 0.55
            rr = entre(0.09, 0.13, graine + i * 2.3)
            vide.galet(rr, rr * 0.75, rr, at(math.cos(a) * 0.34, 0, math.sin(a) * 0.34, a), "terre", terre[i % len(terre)], graine + i + 5, points=7, dessus=ctx.un("terre_billon_dessus"), pose=0.25)
        nom = f"{entree['id']}-bare"
        return [
            _modele(entree["id"], s, states={"bare": nom}, variants=[], jitter=ecarts),
            _modele(nom, vide, etat="bare", de=entree["id"]),
        ]
    if sorte == "tronc-a-fente":
        # Le tronc où l'on laisse sa pièce, posé sur une table: la boîte des quilles, un tiers plus grande.
        from quilles import boite_a_fente

        with s.groupe(at(echelle=1.35)):
            boite_a_fente(s, ctx)
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    if sorte == "peche":
        # Coin de pêche: une touffe de roseaux larges et de massettes, un piquet d'amarre usé.
        roseau = ctx.tons("roseau")
        for i in range(7):
            a = graine + i * 2.4
            d = entre(0.03, 0.16, graine + i * 1.7)
            x, z = math.cos(a) * d - 0.14, math.sin(a) * d
            h = entre(0.42, 0.7, graine + i * 2.9)
            # En gerbe: chaque feuille monte puis retombe vers le dehors, on la voit de dessus.
            s.feuille((x, 0, z), (math.cos(a) * 0.4, 1.0, math.sin(a) * 0.4), h, 0.17, "tige", roseau[i % len(roseau)], envers=ton(roseau[0], 0.86), cambre=0.45, pli=0.012)
        for i in range(3):
            x, z = -0.14 + penche(graine + i * 2, 0.12), penche(graine + i * 3, 0.12)
            h = entre(0.85, 1.1, graine + i)
            s.tube([(x, 0, z, 0.013), (x + penche(graine + i, 0.05), h, z, 0.01)], 3, "tige", roseau[i % len(roseau)], rond=True)
            s.tube([(x + penche(graine + i, 0.05), h - 0.02, z, 0.036), (x + penche(graine + i, 0.05), h + 0.16, z, 0.03)], 5, "fleur", ctx.un("massette"), bouts=(True, True))
        s.box(0.1, 0.66, 0.1, at(0.24, 0.33, 0.05, 0.3, 0.05, -0.06), "bois", ctx.un("bois_mort"), tremble=0.01, dessus=ctx.un("bois_coupe"))
        # Le bouchon oublié, coiffé sur la tête du piquet (il y entre d'un centimètre; 3 cm plus
        # haut, il flottait au-dessus): rouge et blanc, c'est lui qui dit « on pêche ici ».
        s.octa(0.09, 0.06, 0.09, at(0.26, 0.71, 0.07), "fleur", ctx.un("ombelle"))
        s.octa(0.08, 0.085, 0.08, at(0.26, 0.79, 0.07), "fleur", ctx.un("coquelicot"))
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    if sorte == "insectes":
        # Coin à insectes: une touffe de fleurs des champs de 30 à 40 cm (genou d'un adulte),
        # ombelles blanches de 12 à 17 cm de large au bout de tiges fines, là où butinent les
        # papillons. Une corolle est posée sur le bout de sa tige (la tige y entre de 1 cm).
        tige = ctx.tons("tige")
        blanc = ctx.tons("ombelle")
        _touffe_d_herbe(s, ctx, 0, 0, graine, 0.17, 7)
        for i in range(5):
            a = graine + i * 1.9
            d = entre(0.04, 0.13, graine + i * 3.3)
            x, z = math.cos(a) * d, math.sin(a) * d
            h = entre(0.3, 0.4, graine + i * 1.3)
            tx, tz = x + penche(graine + i, 0.04), z + penche(graine + i + 1, 0.04)
            s.tube([(x, 0, z, 0.007), (tx, h + 0.012, tz, 0.005)], 3, "tige", tige[i % len(tige)], rond=True)
            ro = entre(0.06, 0.085, graine + i * 2.2)
            pts = [(0, 0.012, 0)] + [(math.cos(k / 6 * math.tau) * ro, -0.008 if k % 2 else 0.0, math.sin(k / 6 * math.tau) * ro) for k in range(6)]
            s.morceau(pts, [(0, k + 1, (k + 1) % 6 + 1) for k in range(6)], "fleur", blanc[i % len(blanc)], at(tx, h, tz, a, penche(graine + i, 0.2), penche(graine + i + 5, 0.2)), coeur=(0, -1, 0), double=True, envers=ton(blanc[1], 0.85))
        return [_modele(entree["id"], s, states={}, variants=[], jitter={"yaw": True, "scale": [0.92, 1.08]})]
    raise SystemExit(f"{entree['id']}: sorte de repère inconnue « {sorte} »")


# ====================================================================== potager: sol travaillé
def _billons(s: Atelier, ctx: Contexte, graine: float, mouille: bool):
    """Une case bêchée: une planche de terre relevée, d'un seul tenant, qui porte trois billons
    (une terre retournée, pas des planches de bois): crêtes bosselées qui serpentent, flancs plus
    sombres, sillons creux, bords en talus."""
    tons = ctx.tons("terre_mouillee" if mouille else "terre_billon")
    crete = ctx.un("terre_mouillee_dessus" if mouille else "terre_billon_dessus")
    demi = 0.455
    xs = (-demi - 0.03, -demi, -0.23, 0.0, 0.23, demi, demi + 0.03)
    # Profil d'un billon (écart à son axe, part de sa hauteur): sillon, flanc, crête, flanc.
    profil = ((-0.15, 0.0), (-0.075, 0.6), (0.0, 1.0), (0.075, 0.6))
    v, rang = [], 0
    for xi, x in enumerate(xs):
        talus = xi in (0, len(xs) - 1)
        bout = xi in (1, len(xs) - 2)
        colonne = [(x + penche(graine + xi * 3.7, 0.012), 0.0, -demi - 0.03)]
        for bi, zc in enumerate(BILLONS_Z):
            h = BILLON_H * entre(0.75, 1.3, graine + bi * 3.1 + xi * 1.7) * (0.0 if bout or talus else 1.0)
            dz = penche(graine + bi * 5.3 + xi * 2.9, 0.03)
            for dzp, part in profil:
                z = zc + dzp + (dz if part else dz * 0.4)
                if bi == 0 and part == 0.0:
                    z = -demi
                colonne.append((x + penche(graine + xi + bi + part, 0.012), 0.0 if talus else PLANCHE_H + h * part, z))
        colonne.append((x, 0.0 if talus else PLANCHE_H, demi))
        colonne.append((x + penche(graine + xi * 2.3, 0.012), 0.0, demi + 0.03))
        rang = len(colonne)
        v += colonne
    faces, teintes = [], []
    for xi in range(len(xs) - 1):
        for k in range(rang - 1):
            a, b = xi * rang + k, (xi + 1) * rang + k
            faces.append((a, a + 1, b + 1, b))
            pos = (k - 1) % 4
            bord = xi in (0, len(xs) - 2) or k in (0, rang - 2)
            # Les deux pans de la crête: clairs; flancs et talus: plus sombres.
            teintes.append(crete if pos in (1, 2) and not bord else tons[(xi + k) % len(tons)])
    s.morceau(v, faces, "terre", teintes, coeur=(0, -5, 0), lisse=True)
    mottes = []
    for i in range(3):
        zc = (-0.15, 0.15)[i % 2] + penche(graine + i, 0.02)
        x = -0.3 + i * 0.3 + penche(graine + i * 3, 0.05)
        rr = entre(0.035, 0.05, graine + i * 2.7)
        s.galet(rr, rr * 0.7, rr, at(x, PLANCHE_H - 0.008, zc, i), "terre", tons[(i + 1) % len(tons)], graine + i, points=7, pose=0.25)
        mottes.append((x, zc, rr))
    if mouille:
        # L'eau brille encore au fond des sillons, à côté des mottes (une motte dans la flaque la
        # perçait de part en part).
        eau = ctx.un("flaque")
        for i, zc in enumerate((-0.15, 0.15)):
            x = (-0.2, 0.18)[i] + penche(graine + i, 0.08)
            for mx, mz, rr in mottes:
                ecart = 0.15 + rr + 0.02
                if abs(mz - zc) < 0.06 and abs(x - mx) < ecart:
                    x = mx + ecart if mx < 0.0 else mx - ecart
            y = PLANCHE_H + 0.012
            s.morceau([(x - 0.13, y, zc - 0.022), (x + 0.12, y, zc - 0.028), (x + 0.15, y, zc + 0.02), (x - 0.1, y, zc + 0.03)], [(0, 1, 2, 3)], "terre", eau, coeur=(x, -1, zc))


def _friche(s: Atelier, ctx: Contexte, entree: dict, graine: float):
    """Le potager en friche: un carré de terre tassée et bosselée au bord sinueux, des pierres
    plates en bordure, des herbes folles dans les angles et le long des bords (le milieu reste
    bas: les billons le recouvrent)."""
    W, D = entree["largeur"], entree["profondeur"]
    tons = ctx.tons("terre_friche")
    nx, nz = W * 2, D * 2
    v, faces, teintes = [], [], []
    for j in range(nz + 1):
        for i in range(nx + 1):
            bx, bz = i in (0, nx), j in (0, nz)
            x = -W / 2 + i * 0.5 + (0 if bx else penche(graine + i * 3.1 + j * 7.7, 0.14))
            z = -D / 2 + j * 0.5 + (0 if bz else penche(graine + i * 5.3 + j * 2.9, 0.14))
            # Le bord rentre plus ou moins: une terre gagnée sur l'herbe, pas un tapis.
            if bx:
                x -= math.copysign(entre(0.0, 0.11, graine + j * 3.3 + i), x)
            if bz:
                z -= math.copysign(entre(0.0, 0.11, graine + i * 4.7 + j), z)
            if bx and bz:
                x -= math.copysign(0.1, x)
                z -= math.copysign(0.1, z)
            v.append((x, 0.004 if bx or bz else entre(0.018, 0.058, graine + i * 1.3 + j * 4.1), z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + nx + 1, a + nx + 2, a + 1))
            teintes.append(tons[int(tirage(graine + i * 2.3 + j * 5.9) * len(tons)) % len(tons)])
    debut_terre = len(s.tris)
    s.morceau(v, faces, "terre", teintes, coeur=(0, -50, 0), lisse=True)
    terre = np.array([t[1] for t in s.tris[debut_terre:]])

    def sol_a(x: float, z: float) -> float:
        """Hauteur de la terre bosselée en (x, z): les rosettes s'y posent (à 4,5 cm fixes,
        elles flottaient au-dessus des creux)."""
        a, b, c = terre[:, 0], terre[:, 1], terre[:, 2]
        d = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2])
        with np.errstate(divide="ignore", invalid="ignore"):
            l1 = ((b[:, 2] - c[:, 2]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (z - c[:, 2])) / d
            l2 = ((c[:, 2] - a[:, 2]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (z - c[:, 2])) / d
        l3 = 1 - l1 - l2
        dedans = np.nonzero((l1 >= -1e-9) & (l2 >= -1e-9) & (l3 >= -1e-9))[0]
        k = int(dedans[0])
        return float(l1[k] * a[k, 1] + l2[k] * b[k, 1] + l3[k] * c[k, 1])

    pierres = ctx.tons("pierre")
    dessus = ctx.un("pierre_dessus")
    k = 0
    for cote in range(4):
        long = W if cote % 2 == 0 else D
        for i in range(long + 1):
            # Une pierre à chaque limite de case (les billons s'arrêtent avant): il en manque,
            # la bordure est vieille.
            k += 1
            if tirage(graine + k * 3.7) < 0.3:
                continue
            t = min(long / 2 - 0.1, max(-long / 2 + 0.1, -long / 2 + i + penche(graine + k, 0.03)))
            e = 0.085
            if cote == 0:
                x, z = t, -D / 2 + e
            elif cote == 1:
                x, z = W / 2 - e, t
            elif cote == 2:
                x, z = t, D / 2 - e
            else:
                x, z = -W / 2 + e, t
            lo = entre(0.07, 0.1, graine + k * 1.9)
            s.galet(lo, entre(0.1, 0.14, graine + k), lo * 0.9, at(x, 0, z, tirage(graine + k) * 3.0), "pierre", pierres[k % len(pierres)], graine + k, points=9, dessus=dessus, pose=0.3)
    # Herbes folles aux quatre angles et contre la bordure.
    for i, (cx, cz) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1), (-0.33, -1), (0.4, 1), (-1, 0.1), (1, -0.2), (0.1, -1), (-0.6, 1))):
        x = cx * (W / 2 - 0.24) + penche(graine + i, 0.05)
        z = cz * (D / 2 - 0.24) + penche(graine + i + 9, 0.05)
        _touffe_d_herbe(s, ctx, x, z, graine + i * 3.3, entre(0.2, 0.32, graine + i), 5)
    # Petites rosettes plates et cailloux au milieu: la terre n'est pas nue.
    vert = ctx.tons("herbe")
    for i in range(W * D // 2):
        x = entre(-W / 2 + 0.5, W / 2 - 0.5, graine + i * 7.1)
        z = entre(-D / 2 + 0.5, D / 2 - 0.5, graine + i * 3.9)
        if i % 3 == 0:
            rr = entre(0.03, 0.045, graine + i)
            s.galet(rr, rr * 0.6, rr, at(x, 0.02, z, i), "pierre", pierres[i % len(pierres)], graine + i, points=7, pose=0.3)
            continue
        y = sol_a(x, z) + 0.003
        for k in range(3):
            a = graine + i + k * 2.1
            s.feuille((x, y, z), (math.cos(a), 0.12, math.sin(a)), 0.07, 0.04, "tige", vert[(i + k) % len(vert)], envers=ton(vert[0], 0.75), cambre=0.1)


def parcelle(entree: dict, ctx: Contexte) -> list[dict]:
    graine = entree["graine"]
    s = Atelier(graine)
    _friche(s, ctx, entree, graine)
    etats_ids = {}
    out = []
    for etat in entree.get("etats", []):
        t = Atelier(graine + len(out) + 1)
        _billons(t, ctx, graine + len(out) * 7, etat == "watered")
        etats_ids[etat] = f"{entree['id']}-{etat}"
        out.append(_modele(etats_ids[etat], t, etat=etat, de=entree["id"], case=True))
    out.append(_modele(entree["id"], s, states=etats_ids, variants=[], famille_budget="potager"))
    return out


# ====================================================================== cultures
def _places(plants: int, graine: float):
    """Places des plants d'une case, sur le dessus des billons."""
    if plants <= 2:
        return [((-0.2, 0.2)[i] if plants == 2 else 0.0, BILLONS_Z[1] if plants == 1 else (BILLONS_Z[0], BILLONS_Z[2])[i]) for i in range(plants)]
    par_billon = max(1, plants // 3)
    out = []
    for bi, zc in enumerate(BILLONS_Z):
        for i in range(par_billon):
            x = (i + 0.5) / par_billon * 0.8 - 0.4 + (0.07 if bi % 2 else -0.07)
            out.append((x + penche(graine + bi * 3 + i, 0.03), zc + penche(graine + bi + i * 5, 0.012)))
    return out


def _rosette(s: Atelier, ctx: Contexte, entree: dict, x, z, graine, part: float, mur: bool, soif: bool):
    """Plant à racine: couronne de feuilles, collet coloré qui sort de terre à maturité."""
    tons = ctx.tons("feuille_soif" if soif else "feuille_potager")
    H = entree["hauteur"]
    y = SOL_PLANT
    if part <= 0.0:
        # Levée: deux cotylédons ronds, à plat.
        for k in range(2):
            a = graine + k * math.pi
            s.feuille((x, y + 0.012, z), (math.cos(a), 0.25, math.sin(a)), 0.055, 0.05, "tige", tons[2], envers=ton(tons[0], 0.75), cambre=0.2)
        return
    feuilles = 4 if part < 1 else 6
    long = H * (0.62 if part < 1 else 1.0)
    for k in range(feuilles):
        a = graine + k / feuilles * math.tau + penche(graine + k, 0.2)
        leve = (0.22 if soif else (1.0 if mur else 0.75)) * entre(0.8, 1.2, graine + k * 2.1)
        s.feuille((x, y, z), (math.cos(a), leve, math.sin(a)), long * entre(0.85, 1.1, graine + k), long * 0.42, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.72), cambre=0.5 if soif else 0.3)
    if mur:
        # Le collet sort de terre, plus haut que le départ des feuilles: on le voit de dessus.
        rouge = ctx.tons(entree["fruit"])
        s.octa(0.062, 0.06, 0.062, at(x, y + 0.045, z, graine), "fruit", rouge[int(graine * 7) % len(rouge)])


def _tuteur(s: Atelier, ctx: Contexte, entree: dict, x, z, graine, stade: int, stades: int, soif: bool):
    """Pied attaché à un piquet: il monte de stade en stade, fleurit, puis porte ses fruits."""
    tons = ctx.tons("feuille_soif" if soif else "feuille_potager")
    H = entree["hauteur"]
    y = SOL_PLANT
    part = stade / stades
    if stade == 0:
        for k in range(2):
            a = graine + k * math.pi
            s.feuille((x, y + 0.03, z), (math.cos(a), 0.3, math.sin(a)), 0.07, 0.055, "tige", tons[2], envers=ton(tons[0], 0.75), cambre=0.2)
        s.tube([(x, y, z, 0.007), (x, y + 0.035, z, 0.006)], 3, "tige", tons[0], rond=True)
        return
    # Le piquet est planté au semis des vrais pieds: il dépasse toujours la plante.
    # Rien ne traverse rien: les masses de feuillage sont fermées (dessous compris), donc le
    # piquet et la tige sont faits de tronçons qui finissent DANS une masse et repartent de la
    # masse suivante (chaque tronçon ne perce qu'une surface par masse, on ne le voit qu'entre
    # deux masses); les fruits et les fleurs s'accrochent au bord des masses, loin du piquet.
    piquet = ctx.tons("piquet")
    px, pz = x + 0.05, z - 0.03
    h = H * (0.36 + 0.64 * part)
    etages = 1 + round(part * 2)
    masses = []
    for i in range(etages):
        t = (i + 1) / etages
        yy = y + h * (0.2 + 0.62 * t)
        r = (0.165 - 0.012 * i) * (0.72 + 0.28 * part) * (0.98 if not soif else 1.06)
        a = graine + i * 2.2
        cx, cz = x + 0.035 + (0.035 if i % 2 else -0.025) + math.cos(a) * 0.01, z - 0.02 + math.sin(a) * 0.015
        yb = yy - r * (0.5 if not soif else 0.62)
        dome = 0.55 if not soif else 0.35
        bords = s.masse(cx, yb, cz, r, graine + i * 3.7, tons[i % len(tons)], segments=6, dome=dome, dents=0.28 if not soif else 0.5, rangs=1, ventre=0.2, penche_max=0.06)[1:]
        masses.append({"x": cx, "z": cz, "dedans": yb + 0.25 * dome * r, "bords": bords, "r": r})

    def axe_piquet(hauteur):
        return (px + 0.02 * hauteur / (H * 1.18), hauteur, pz)

    bas = y - 0.03
    haut = H * 1.18
    etapes = [bas] + [m["dedans"] for m in masses] + [haut]
    for k in range(len(etapes) - 1):
        a0, a1 = axe_piquet(etapes[k]), axe_piquet(etapes[k + 1])
        derniere = k == len(etapes) - 2
        s.tube([(*a0, 0.02), (*a1, 0.02)], 3, "bois", piquet[(int(graine) + k) % len(piquet)], bouts=(False, derniere))
    m0 = masses[0]
    s.tube([(x, y - 0.02, z, 0.014), (x + 0.01, y + (m0["dedans"] - y) * 0.5, z - 0.005, 0.012), (m0["x"], m0["dedans"], m0["z"], 0.01)], 3, "tige", ton(tons[0], 0.85), rond=True)

    def libres(m):
        """Points du bord d'une masse à plus de 10 cm du piquet (un fruit n'est jamais percé)."""
        return [b for b in m["bords"] if math.hypot(b[0] - px, b[2] - pz) > 0.1]

    if stade == stades - 1 and stades > 2 and "fleur" in entree:
        # Avant la maturité: des fleurs jaunes, la promesse des fruits.
        for i in range(4):
            m = masses[i % len(masses)]
            pts = libres(m)
            bx, by, bz = pts[(i * 2 + int(graine)) % len(pts)]
            s.octa(0.022, 0.016, 0.022, at(bx, by + 0.012, bz), "fleur", ctx.un(entree["fleur"]))
    if stade == stades:
        rouge = ctx.tons(entree["fruit"])
        vert = ctx.un(entree.get("fruit_vert", entree["fruit"]))
        pris = set()
        for i in range(5):
            m = masses[i % len(masses)]
            pts = libres(m)
            j = (i // len(masses) * 2 + int(graine * 1.3) + i) % len(pts)
            while (i % len(masses), j) in pris and len(pris) < len(pts) * len(masses):
                j = (j + 1) % len(pts)
            pris.add((i % len(masses), j))
            bx, by, bz = pts[j]
            s.octa(0.058, 0.052, 0.058, at(bx, by - 0.01, bz, graine * 1.3 + i * 1.1), "fruit", vert if i == 4 else rouge[i % len(rouge)])


def culture(entree: dict, ctx: Contexte) -> list[dict]:
    fiche = ctx.cultures.get(entree["culture"])
    if fiche is not None:
        stades = len(fiche["stages"])
    elif "stades" in entree:
        # Fiche de culture pas encore écrite: le nombre de stades de l'entrée en tient lieu; la
        # fiche le remplace dès qu'elle existe (relancer construire.sh).
        stades = entree["stades"]
    else:
        raise SystemExit(f"{entree['id']}: culture inconnue « {entree['culture']} » (donnees/commun/cultures), ou `stades` à donner")
    graine = entree["graine"]
    plants = entree["plants"]
    out = []
    ids, soifs = [], []
    for stade in range(stades + 1):
        for soif in (False, True):
            if soif and stade == stades:
                continue
            s = Atelier(graine + stade)
            for i, (x, z) in enumerate(_places(plants, graine)):
                g = graine + i * 3.3
                if entree["port"] == "rosette":
                    _rosette(s, ctx, entree, x, z, g, stade / stades if stade < stades else 1.0, stade == stades, soif)
                elif entree["port"] == "tuteur":
                    _tuteur(s, ctx, entree, x, z, g, stade, stades, soif)
                elif entree["port"] in PORTS:
                    PORTS[entree["port"]](s, ctx, entree, x, z, g, stade, stades, soif)
                else:
                    raise SystemExit(f"{entree['id']}: port inconnu « {entree['port']} »")
            ident = f"{entree['id']}-{stade}" + ("-thirsty" if soif else "")
            (soifs if soif else ids).append(ident)
            out.append(_modele(ident, s, stade=stade, plants=plants, case=True, etat="thirsty" if soif else ("ripe" if stade == stades else "growing"), de=entree["id"]))
    out.append({"culture": entree["id"], "fiche": entree["culture"], "stages": ids, "thirsty": soifs})
    return out


FAMILLES = {"arbre": arbre, "buisson": buisson, "rocher": rocher, "fleur": fleur, "bois": bois, "repere": repere, "parcelle": parcelle, "culture": culture}

# Haies, talus de berge, rangs du labour, meubles et ouvrages: `amenagements.py`.
from amenagements import FAMILLES_AMENAGEMENTS  # noqa: E402
# Objets d'intérieur: `interieurs.py`; trains vus du dehors: `vehicules.py`.
from interieurs import FAMILLES_INTERIEURS  # noqa: E402
from vehicules import FAMILLES_VEHICULES  # noqa: E402
# Ports des cultures (carotte, poireau, pomme de terre, fleurs): `plantes.py`; décor des fêtes:
# `fetes.py`.
from plantes import PORTS  # noqa: E402
from fetes import FAMILLES_FETES  # noqa: E402
# Mobilier repris de l'ancienne chaîne (lits, armoire, voiture du train): `mobilier.py`.
from mobilier import FAMILLES_MOBILIER  # noqa: E402
# Salle d'eau de la maison du garde (douche, porte-serviette): `salle_d_eau.py`.
from salle_d_eau import FAMILLES_SALLE_D_EAU  # noqa: E402
# Verrous d'histoire (obstacles des passages fermés et leurs états ouverts): `verrous.py`.
from verrous import FAMILLES_VERROUS  # noqa: E402

FAMILLES.update(FAMILLES_MOBILIER)
FAMILLES.update(FAMILLES_SALLE_D_EAU)
FAMILLES.update(FAMILLES_AMENAGEMENTS)

FAMILLES.update(FAMILLES_INTERIEURS)
FAMILLES.update(FAMILLES_VEHICULES)
FAMILLES.update(FAMILLES_FETES)
FAMILLES.update(FAMILLES_VERROUS)
