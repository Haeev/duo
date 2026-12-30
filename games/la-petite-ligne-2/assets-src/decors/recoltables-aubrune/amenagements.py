"""Aménagements encrés d'Aubrune: haies, talus de berge, rangs du labour, meubles, ouvrages.

Mêmes règles que `familles.py` (numpy seul, un ton en aplat par morceau, rien sous le sol, ni
dessous ni UV), pour ce qui était encore affiché en blocs provisoires.

Familles:
- `haie`, `talus`, `rang`: des modules de 1 m posés case par case sur de longues files. Leurs
  bouts (x = -0,5 et x = +0,5, ou z pour le rang) ont tous le même profil, sans tremblé, et les
  normales y ne dépendent que de ce profil: deux modules voisins, de la même forme ou non, se
  raccordent sans couture. Seul l'intérieur du module varie d'une forme à l'autre.
- `meuble`: un meuble d'intérieur ou de cour. Origine au centre de son emprise (la fiche du jeu),
  avant vers +z: le côté d'où l'on s'en sert. Il tient dans ses cases.
- `luminaire`: une lampe du dehors (réverbère, lanterne de quai, lanterne de porte). Son verre est
  en matériau `flamme`, son foyer va au manifeste (`light`): le rendu en tire la flaque au sol.
- `ouvrage`: un repère du lieu (château d'eau, sémaphore, roue, portail, pigeonnier). Origine au
  pied, au centre; avant vers +z (vers la voie, l'eau ou le chemin qui le justifie).

Raisons d'être tenues ici:
- une haie champêtre fait 1,45 m (on ne voit pas par-dessus à hauteur d'homme, on voit son
  voisin au-dessus); elle pousse sur toute sa case, ses masses ne dépassent jamais du module;
- un talus de berge porte l'herbe en haut et montre sa terre et ses pierres du côté de l'eau (+z),
  là où le courant l'a mangé;
- un comptoir présente au client (+z) ses panneaux et sa marchandise, le marchand est derrière;
- la cuve du château d'eau est en tôle rivetée sur une pile de maçonnerie; son tuyau de vidange
  descend sur la face qui regarde la voie (+z), la grue à eau est un modèle à part posé au bord
  du quai;
- le bras du sémaphore est à l'horizontale (voie fermée): c'est lui qu'on fera bouger.
"""

from __future__ import annotations

import math

import numpy as np

from feu import foyer as foyer_bois
from formes import Atelier, at, choix, entre, masse_fermee, penche, tirage, ton


def _modele(ident: str, s: Atelier, **notice) -> dict:
    return {"id": ident, "atelier": s, **notice}


# ====================================================================== outils communs
def boite(s: Atelier, x0, x1, y0, y1, z0, z1, mat, couleur, tremble=0.004, sans="y-", dessus=None, ry=0.0, rx=0.0, rz=0.0):
    """Boîte par ses bornes (avant rotation, autour de son centre)."""
    s.box(x1 - x0, y1 - y0, z1 - z0, at((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, ry, rx, rz), mat, couleur, tremble=tremble, sans=sans, dessus=dessus)


def colonne(s: Atelier, x, z, y0, y1, r, pans, mat, couleur, r1=None, haut=True, dessus=None, tremble=0.0):
    """Cylindre (ou tronc de cône) vertical, ouvert en bas."""
    s.tube([(x, y0, z, r), (x, y1, z, r if r1 is None else r1)], pans, mat, couleur, bouts=(False, haut), coupe=dessus, tremble=tremble)


def barre(s: Atelier, a, b, r, pans, mat, couleur, bouts=(True, True), coupe=None):
    """Cylindre d'un point à un autre (axe, poignée, tuyau droit)."""
    s.tube([(*a, r), (*b, r)], pans, mat, couleur, bouts=bouts, coupe=coupe)


def nappe(s: Atelier, sommets, faces, normales, mat, couleurs) -> None:
    """Un morceau aux normales données par sommet (raccords sans couture entre modules).

    `faces`: triangles ou quadrilatères; chaque face est tournée du côté de la normale moyenne de
    ses sommets. `couleurs`: une par face."""
    s.morceaux += 1
    v = np.array(sommets, dtype=float)
    n = np.array(normales, dtype=float)
    n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
    for f, c in zip(faces, couleurs):
        idx = list(f)
        for k in range(1, len(idx) - 1):
            tri = [idx[0], idx[k], idx[k + 1]]
            p = v[tri]
            g = np.cross(p[1] - p[0], p[2] - p[0])
            if np.linalg.norm(g) < 1e-10:
                continue
            if np.dot(g, n[tri].sum(0)) < 0:
                tri = [tri[0], tri[2], tri[1]]
            s.tris.append((mat, v[tri].copy(), n[tri].copy(), np.repeat(np.array(c, dtype=float)[None, :], 3, axis=0)))


def _sur_segment(p, a, b, tol=0.01):
    """Le point p (x, z) est-il sur le segment ab ?"""
    ax, az = a
    bx, bz = b
    lg2 = (bx - ax) ** 2 + (bz - az) ** 2
    t = max(0.0, min(1.0, ((p[0] - ax) * (bx - ax) + (p[1] - az) * (bz - az)) / lg2))
    return math.hypot(p[0] - ax - t * (bx - ax), p[1] - az - t * (bz - az)) < tol


def orientees(sommets, faces, vers):

    """Faces tournées vers la direction voulue (`vers`: un vecteur par face): à passer avec garde."""
    v = np.array(sommets, dtype=float)
    out = []
    for f, d in zip(faces, vers):
        p = v[list(f)]
        g = np.cross(p[1] - p[0], p[2] - p[0])
        out.append(tuple(f) if np.dot(g, d) >= 0 else tuple(reversed(f)))
    return out


def anneau(s: Atelier, centre, r_in, r_out, epaisseur, n, mat, couleur, axe="x", faces_bord=True, phase=0.0):
    """Anneau plat autour d'un axe (jante de roue, cercle de cuve vu de face): n segments."""
    cx, cy, cz = centre
    v, faces, vers = [], [], []

    def point(r, a, cote):
        ca, sa = math.cos(a) * r, math.sin(a) * r
        if axe == "x":
            return (cx + cote * epaisseur / 2, cy + sa, cz + ca)
        return (cx + ca, cy + sa, cz + cote * epaisseur / 2)

    for i in range(n):
        a = phase + i / n * math.tau
        for r in (r_in, r_out):
            for cote in (-1, 1):
                v.append(point(r, a, cote))
    ax = np.array((1.0, 0, 0)) if axe == "x" else np.array((0, 0, 1.0))
    for i in range(n):
        j = (i + 1) % n
        a = phase + (i + 0.5) / n * math.tau
        radial = np.array((0, math.sin(a), math.cos(a))) if axe == "x" else np.array((math.cos(a), math.sin(a), 0))
        k0, k1 = i * 4, j * 4
        # Sommets: (r_in,-), (r_in,+), (r_out,-), (r_out,+)
        faces += [(k0 + 1, k1 + 1, k1 + 3, k0 + 3), (k0 + 0, k0 + 2, k1 + 2, k1 + 0)]
        vers += [ax, -ax]
        if faces_bord:
            faces += [(k0 + 2, k0 + 3, k1 + 3, k1 + 2), (k0 + 0, k1 + 0, k1 + 1, k0 + 1)]
            vers += [radial, -radial]
    s.morceau(v, orientees(v, faces, vers), mat, couleur, garde=True)


def prisme(s: Atelier, axe, a0, a1, profil, mat, couleur, dessus=None):
    """Solide fermé: un polygone convexe `profil` (points (u, v)) extrudé de a0 à a1 le long de
    `axe`. axe "x": profil en (z, y); axe "z": profil en (x, y). Pignon, pondoir, rampe."""
    v = []
    for a in (a0, a1):
        for u, w in profil:
            v.append((a, w, u) if axe == "x" else (u, w, a))
    n = len(profil)
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    s.morceau(v, faces, mat, couleur, dessus=dessus)


def tole_ondulee(s: Atelier, x0, x1, bas, haut, couleur, ondes=24, amplitude=0.022, epaisseur=0.012, mat="metal"):
    """Tôle ondulée fermée (dessus ondulé, dessous plat, tranches): de `bas` (z, y) à `haut`
    (z, y) dans le plan de la pente, de x0 à x1. Fermée: vue par-dessous depuis l'avant, elle ne
    laisse pas voir à travers."""
    pz, py = haut[0] - bas[0], haut[1] - bas[1]
    lg = math.hypot(pz, py)
    tz, ty = pz / lg, py / lg
    nz, ny = -ty, tz
    if ny < 0:
        nz, ny = -nz, -ny
    v = []
    for i in range(ondes + 1):
        x = x0 + (x1 - x0) * i / ondes
        h = epaisseur + (amplitude if i % 2 else 0.0)
        for zz, yy in (bas, haut):
            v.append((x, yy + ny * h, zz + nz * h))
    base = len(v)
    for zz, yy in (bas, haut):
        for x in (x0, x1):
            v.append((x, yy, zz))
    b0, b1 = base, base + 2  # coins du dessous: (x0, bas), (x0, haut)
    faces, vers = [], []
    nrm = np.array((0.0, ny, nz))
    tg = np.array((0.0, ty, tz))
    for i in range(ondes):
        a, b = 2 * i, 2 * (i + 1)
        faces.append((a, b, b + 1, a + 1))
        vers.append(nrm)
    faces.append((b0, b0 + 1, b1 + 1, b1))
    vers.append(-nrm)
    # Tranches du bas et du haut: une bande par onde, du dessous plat au dessus ondulé.
    for bout, signe in ((0, -1.0), (1, 1.0)):
        for i in range(ondes):
            xa = x0 + (x1 - x0) * i / ondes
            xb = x0 + (x1 - x0) * (i + 1) / ondes
            zz, yy = (bas, haut)[bout]
            v.append((xa, yy, zz))
            v.append((xb, yy, zz))
            k = len(v) - 2
            faces.append((k, k + 1, 2 * (i + 1) + bout, 2 * i + bout))
            vers.append(tg * signe)
    for cote, i, signe in ((0, 0, -1.0), (1, ondes, 1.0)):
        x = (x0, x1)[cote]
        v.append((x, bas[1], bas[0]))
        v.append((x, haut[1], haut[0]))
        k = len(v) - 2
        faces.append((k, k + 1, 2 * i + 1, 2 * i))
        vers.append(np.array((signe, 0.0, 0.0)))
    s.morceau(v, orientees(v, faces, vers), mat, couleur, garde=True)


def grillage(s: Atelier, a, b, y0, y1, couleur, pas=0.1, rangs=4, large=0.008):
    """Grillage soudé tendu de a à b (x, z au sol): fils verticaux tous les `pas`, `rangs` fils
    horizontaux décalés de 3 mm vers le dehors (ils passent devant, sans se couper). Des rubans
    plats vus des deux côtés: le trait encré en fait le treillis."""
    ax, az = a
    bx, bz = b
    lg = math.hypot(bx - ax, bz - az)
    ux, uz = (bx - ax) / lg, (bz - az) / lg
    nx, nz = uz, -ux
    v, faces = [], []
    n = max(1, round(lg / pas))
    for k in range(1, n):
        x, z = ax + ux * lg * k / n, az + uz * lg * k / n
        i = len(v)
        v += [(x - ux * large / 2, y0, z - uz * large / 2), (x + ux * large / 2, y0, z + uz * large / 2), (x + ux * large / 2, y1, z + uz * large / 2), (x - ux * large / 2, y1, z - uz * large / 2)]
        faces.append((i, i + 1, i + 2, i + 3))
    for r in range(rangs):
        y = y0 + 0.03 + (y1 - y0 - 0.05) * r / max(1, rangs - 1)
        i = len(v)
        d = 0.003
        v += [(ax + nx * d, y - large / 2, az + nz * d), (bx + nx * d, y - large / 2, bz + nz * d), (bx + nx * d, y + large / 2, bz + nz * d), (ax + nx * d, y + large / 2, az + nz * d)]
        faces.append((i, i + 1, i + 2, i + 3))
    s.morceau(v, faces, "metal", couleur, coeur=((ax + bx) / 2 - nx, (y0 + y1) / 2, (az + bz) / 2 - nz), double=True, envers=couleur)


def decoupe(poly, a, b, c):
    """Partie d'un polygone convexe (points (x, y)) où a x + b y <= c (Sutherland-Hodgman)."""
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        dp, dq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if dp <= 0:
            out.append(p)
        if (dp < 0 < dq) or (dq < 0 < dp):
            t = dp / (dp - dq)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def glace_reflet(s: Atelier, x0, x1, y0, y1, z, base, clair, bandes=((-0.16, -0.04), (0.03, 0.06)), pente=0.5):
    """Glace d'un seul tenant (un morceau, faces dans un même plan: aucune arête tracée) tournée
    vers +z, traversée de bandes de reflet obliques (x - pente y entre deux bornes)."""
    rect = [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    coupes = sorted(c for bande in bandes for c in bande)
    morceaux, teintes = [], []
    bas = None
    for k, c in enumerate(coupes + [None]):
        part = rect
        if bas is not None:
            part = decoupe(part, -1.0, pente, -bas)
        if c is not None:
            part = decoupe(part, 1.0, -pente, c)
        if len(part) >= 3:
            morceaux.append(part)
            teintes.append(clair if k % 2 == 1 else base)
        bas = c
    v, faces, couleurs = [], [], []
    for part, c in zip(morceaux, teintes):
        i = len(v)
        v += [(x, y, z) for x, y in part]
        faces.append(tuple(range(i, i + len(part))))
        couleurs.append(c)
    s.morceau(v, faces, "vitre", couleurs, coeur=((x0 + x1) / 2, (y0 + y1) / 2, z - 1.0))


def bosse(s: Atelier, cx, cy, cz, r, h, graine, couleur, mat="feuillage", pans=5, borne=None, rz=None, dessus=None):
    """Masse de feuillage anguleuse: un cône à pans cabossé, enfoncé dans ce qui le porte.
    Normales rayonnant de son coeur: l'ombre dessine une masse, le trait fin la sépare.
    `r`, `rz`: rayons en x et en z. `borne`: demi-largeur en x et z à ne pas dépasser (un module
    de file reste dans sa case). `dessus`: teinte des faces tournées vers le ciel."""
    v = []
    rz = r if rz is None else rz
    if borne is not None:
        r = min(r, (borne - abs(cx)) / 1.15)
        rz = min(rz, (borne - abs(cz)) / 1.15)
    a0 = tirage(graine) * math.tau
    for i in range(pans):
        a = a0 + i / pans * math.tau
        k = 0.85 + 0.3 * tirage(graine * 3.3 + i)
        v.append((cx + math.cos(a) * r * k, cy, cz + math.sin(a) * rz * k))
    for i in range(pans):
        a = a0 + (i + 0.5) / pans * math.tau
        k = 0.74 + 0.18 * tirage(graine * 5.1 + i)
        v.append((cx + math.cos(a) * r * k, cy + h * entre(0.48, 0.62, graine + i), cz + math.sin(a) * rz * k))
    v.append((cx + penche(graine, r * 0.15), cy + h, cz + penche(graine + 1, rz * 0.15)))
    faces = []
    for i in range(pans):
        j = (i + 1) % pans
        faces.append((i, j, pans + i))
        faces.append((j, pans + j, pans + i))
        faces.append((pans + i, pans + j, 2 * pans))
    coeur = np.array((cx, cy + h * 0.15, cz))
    normales = [np.array(p) - coeur for p in v]
    couleurs = []
    for f in faces:
        p = np.array([v[k] for k in f])
        n = np.cross(p[1] - p[0], p[2] - p[0])
        n = n / (np.linalg.norm(n) + 1e-12)
        couleurs.append(dessus if dessus is not None and abs(n[1]) > 0.62 else couleur)
    nappe(s, v, faces, normales, mat, couleurs)


# ====================================================================== haie champêtre
# Profil commun aux deux bouts de tous les modules: (z, y), du pied avant au pied arrière. Le
# corps assure la continuité de la file; ce qu'on voit, ce sont les masses posées devant et dessus.
HAIE_PROFIL = [(0.3, 0.0), (0.36, 0.45), (0.26, 0.92), (0.02, 1.1), (-0.24, 1.04), (-0.36, 0.68), (-0.3, 0.0)]
HAIE_AXE_Y = 0.5
# Masses d'un module droit: (x, bas, z, rayon x, rayon z, hauteur). Le bas de la masse avant
# descend près du sol: la haie touche terre, on ne voit pas dessous.
HAIE_MASSES = ((-0.16, 0.12, 0.17, 0.34, 0.28, 0.78), (0.2, 0.5, 0.14, 0.28, 0.3, 0.8), (-0.1, 0.82, -0.1, 0.36, 0.36, 0.64))


def _haie_normale(p):
    """Normale d'un point du corps de haie: elle rayonne de l'axe (ligne y = HAIE_AXE_Y, z = 0),
    donc ne dépend que du profil aux bouts: deux modules voisins s'ombrent pareil au raccord."""
    return np.array((0.0, p[1] - HAIE_AXE_Y, p[2] * 1.25))


def _haie_corps(s: Atelier, stations, couleur_flanc, couleur_dessus, axe="x"):
    """Corps de haie: le profil (déformé par station) tiré le long de l'axe. `stations`:
    [(position sur l'axe, échelle en z, échelle en y, décalage z)]."""
    P = len(HAIE_PROFIL)
    v, n = [], []
    for pos, kz, ky, dz in stations:
        for z, y in HAIE_PROFIL:
            p = (pos, y * ky, z * kz + dz) if axe == "x" else (z * kz + dz, y * ky, pos)
            v.append(p)
            q = (pos, y * ky, z * kz + dz)
            nn = _haie_normale(q)
            n.append(nn if axe == "x" else np.array((nn[2], nn[1], nn[0])))
    faces, couleurs = [], []
    for i in range(len(stations) - 1):
        for k in range(P - 1):
            faces.append((i * P + k, i * P + k + 1, (i + 1) * P + k + 1, (i + 1) * P + k))
            haut = min(HAIE_PROFIL[k][1], HAIE_PROFIL[k + 1][1]) > 1.0
            couleurs.append(couleur_dessus if haut else couleur_flanc)
    nappe(s, v, faces, n, "feuillage", couleurs)
    return v


def _haie_corps_angle(s: Atelier, couleur_flanc, couleur_dessus):
    """Corps de l'angle: le profil de la haie tiré de l'ouest (x = -0,5) jusqu'à l'onglet de
    l'angle, puis vers le nord (z = -0,5). Chaque point du profil, à l'écart w de l'axe, tourne
    en (w, y, w): le flanc sud devient le flanc est. Mêmes profils que le module droit aux deux bouts."""
    P = len(HAIE_PROFIL)
    v, n = [], []
    for z, y in HAIE_PROFIL:
        v.append((-0.5, y, z))
        n.append(_haie_normale((0.0, y, z)))
    for z, y in HAIE_PROFIL:
        v.append((z, y, z))
        q = _haie_normale((0.0, y, z))
        n.append(np.array((q[2], q[1], q[2])))
    for z, y in HAIE_PROFIL:
        v.append((z, y, -0.5))
        q = _haie_normale((0.0, y, z))
        n.append(np.array((q[2], q[1], 0.0)))
    faces, couleurs = [], []
    for i in range(2):
        for k in range(P - 1):
            faces.append((i * P + k, i * P + k + 1, (i + 1) * P + k + 1, (i + 1) * P + k))
            couleurs.append(couleur_dessus if min(HAIE_PROFIL[k][1], HAIE_PROFIL[k + 1][1]) > 1.0 else couleur_flanc)
    nappe(s, v, faces, n, "feuillage", couleurs)


def _haie_bout(s: Atelier, x, kz, ky, couleur, vers=1.0):
    """Bout de haie: le profil fermé (éventail), tourné vers l'extérieur de la file."""
    v = [(x, y * ky, z * kz) for z, y in HAIE_PROFIL]
    centre = (x + 0.06 * vers, HAIE_AXE_Y, 0.0)
    v.append(centre)
    c = len(v) - 1
    faces = [(c, k, k + 1) for k in range(len(HAIE_PROFIL) - 1)]
    normales = [np.array((vers * 0.9, p[1] - HAIE_AXE_Y, p[2])) for p in v]
    nappe(s, v, faces, normales, "feuillage", [couleur] * len(faces))


def _masses_fermees(s: Atelier, tons, graine: float, masses, dome=0.95, dents=0.24):
    """Masses de feuillage fermées (`Atelier.masse`, un rang) d'un bout ou d'un angle de haie:
    (x, bord, z, rayon, pans). Le budget d'un module de file est de 60 triangles, corps compris: une
    masse à N pans en coûte 4 x N. Une masse qui en perce une autre change de tirage, puis s'écarte
    un peu (même méthode que le buisson): jamais deux pièces à travers l'une de l'autre."""
    from familles import _traverse  # import tardif: familles charge ce module en dernier

    posees: list = []
    for i, (x, y, z, r, pans) in enumerate(masses):
        for essai in range(24):
            g = graine * 7 + i * 3.1 + essai * 0.173
            dx = x + 0.012 * essai * (1 if i % 2 else -1)
            geo = masse_fermee(dx, y, z, r, g, pans, dome, dents, 1)[:2]
            if not any(_traverse(geo, o) for o in posees):
                break
        posees.append(geo)
        s.masse(dx, y, z, r, g, tons[(i + 1) % len(tons)], segments=pans, dome=dome, dents=dents, rangs=1)


def haie(entree: dict, ctx: Contexte) -> list[dict]:
    tons = ctx.tons(entree["teinte"])
    sourd = ton(tons[0], 0.84)
    clair = ton(tons[2 % len(tons)], 1.08)
    out = []
    formes = [{"suffixe": "", "graine": entree["graine"]}] + [{"suffixe": "-" + v["suffixe"], "graine": v["graine"]} for v in entree.get("variantes", [])]
    ids = [entree["id"] + f["suffixe"] for f in formes]

    def masse(x, y, z, rx, rz, h, g, k, pans=5):
        bosse(s, x, y, z, rx, h, g * 7 + k, tons[(k + 1) % len(tons)], pans=pans, borne=0.49, rz=rz, dessus=clair)

    for n, f in enumerate(formes):
        g = f["graine"]
        s = Atelier(g)
        _haie_corps(s, [(-0.5, 1, 1, 0), (0.5, 1, 1, 0)], sourd, ton(sourd, 1.1))
        # Trois masses anguleuses (devant, dessus, épaule): elles font la silhouette et changent
        # d'une forme à l'autre (une forme sur deux en miroir), jamais à cheval sur le raccord.
        miroir = -1 if n % 2 else 1
        for k, (x, y, z, rx, rz, h) in enumerate(HAIE_MASSES):
            masse(miroir * x + penche(g + k, 0.05), y + penche(g + k * 3, 0.06), z + penche(g + k * 5, 0.03), rx, rz, h + penche(g + k * 7, 0.08), g, k)
        out.append(_modele(entree["id"] + f["suffixe"], s, states={}, variants=[i for i in ids if i != entree["id"] + f["suffixe"]] if f["suffixe"] == "" else [], pourquoi=entree.get("pourquoi")))
    if entree.get("bout"):
        g = entree["graine"] + 11
        s = Atelier(g)
        # La file s'arrête à l'est: le corps se resserre et se ferme avant le bord de la case.
        _haie_corps(s, [(-0.5, 1, 1, 0), (0.3, 0.85, 0.86, 0.0)], sourd, ton(sourd, 1.1))
        _haie_bout(s, 0.3, 0.85, 0.86, ton(sourd, 0.94))
        _masses_fermees(s, tons, g, [(-0.14, 0.14, 0.16, 0.27, 5), (-0.05, 0.76, -0.02, 0.28, 5)])
        out.append(_modele(entree["bout"], s, states={}, variants=[], pourquoi="bout de la file de haie, fermé vers l'est (tourné par le rendu pour les autres côtés)"))
    if entree.get("angle"):
        g = entree["graine"] + 23
        s = Atelier(g)
        # Angle: la file vient de l'ouest et repart vers le nord. Un seul corps coudé (deux bras qui
        # se rejoignent en onglet): aucune pièce n'en traverse une autre. Deux masses fermées.
        _haie_corps_angle(s, sourd, ton(sourd, 1.1))
        _masses_fermees(s, tons, g, [(0.04, 0.76, 0.0, 0.28, 5), (-0.22, 0.14, 0.2, 0.24, 4)])
        out.append(_modele(entree["angle"], s, states={}, variants=[], pourquoi="angle de haie: de l'ouest vers le nord (tourné par le rendu pour les trois autres)"))
    return out


# ====================================================================== talus de berge
# Profil (t, y): t va de l'arrière (-0,5, côté terre) vers l'eau (+0,5). L'herbe s'arrête à la
# lèvre (t = 0,12); dessous, la pente de terre que le courant a mise à nu.
TALUS_T = (-0.5, -0.3, -0.08, 0.12, 0.5)
TALUS_Y = (0.0, 0.48, 0.7, 0.66, 0.0)
TALUS_LEVRE = 0.12


def _talus_h(t: float) -> float:
    return float(np.interp(t, TALUS_T, TALUS_Y))


def _talus_pente(t: float) -> float:
    e = 1e-3
    return (_talus_h(t + e) - _talus_h(t - e)) / (2 * e)


def _talus_surface(s: Atelier, ctx: Contexte, sorte: str, graine: float, herbe, terre):
    """Surface du talus en grille, hauteur tirée de t (selon la sorte). Normales calculées sur le
    profil seul (sans les bosses intérieures): les bords raccordent leurs voisins."""
    if sorte in ("droit", "bout"):
        xs = (-0.5, -0.15, 0.2, 0.5)
        zs = TALUS_T
    else:
        xs = zs = TALUS_T

    def t_de(x, z):
        if sorte == "angle":  # eau au sud et à l'est
            return max(x, z)
        if sorte == "angle-rentrant":  # eau au sud-est seulement (deux talus qui se rejoignent)
            return min(x, z)
        return z

    def fondu(x):
        # Bout: la crête redescend au niveau du pré avant le bord est.
        if sorte != "bout":
            return 1.0
        return float(np.interp(x, (-0.5, -0.1, 0.5), (1.0, 1.0, 0.0)))

    def hauteur(x, z):
        return _talus_h(t_de(x, z)) * fondu(x)

    def normale(x, z):
        e = 1e-3
        hx = (hauteur(x + e, z) - hauteur(x - e, z)) / (2 * e)
        hz = (hauteur(x, z + e) - hauteur(x, z - e)) / (2 * e)
        return np.array((-hx, 1.0, -hz))

    v, n = [], []
    for z in zs:
        for x in xs:
            bord = abs(abs(x) - 0.5) < 1e-6 or abs(abs(z) - 0.5) < 1e-6
            y = hauteur(x, z)
            zz = z
            if not bord and y > 0.05:
                y += penche(graine + x * 13 + z * 7, 0.03)
                # La lèvre d'herbe n'est pas tirée au cordeau: le courant l'a mangée par endroits.
                if sorte in ("droit", "bout") and abs(z - TALUS_LEVRE) < 1e-6:
                    zz = z + penche(graine * 3 + x * 11, 0.07)
                    y = hauteur(x, zz) + penche(graine + x * 5, 0.02)
            v.append((x, max(0.0, y), zz))
            n.append(normale(x, z))
    nx = len(xs)
    herbe_f, herbe_c, terre_f, terre_c = [], [], [], []
    for j in range(len(zs) - 1):
        for i in range(nx - 1):
            a, b, c, d = j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i
            # Diagonale choisie le long du pli de l'angle (x = z), sinon quelconque.
            tris = [(a, b, c), (a, c, d)]
            for tri in tris:
                cx = sum(v[k][0] for k in tri) / 3
                cz = sum(v[k][2] for k in tri) / 3
                if t_de(cx, cz) < TALUS_LEVRE - 1e-6:
                    herbe_f.append(tri)
                    herbe_c.append(choix(herbe, graine + i + j * 3))
                else:
                    terre_f.append(tri)
                    terre_c.append(choix(terre, graine + i * 2 + j))
    nappe(s, v, herbe_f, n, "gazon", herbe_c)
    nappe(s, v, terre_f, n, "terre", terre_c)
    return hauteur, t_de


def talus(entree: dict, ctx: Contexte) -> list[dict]:
    herbe = ctx.tons("gazon_berge")
    terre = ctx.tons("terre_berge")
    pierres = ctx.tons("pierre")
    brins = ctx.tons("herbe")
    out = []
    formes = [(entree["id"], "droit", entree["graine"])] + [(entree["id"] + "-" + v["suffixe"], "droit", v["graine"]) for v in entree.get("variantes", [])]
    for cle, sorte in (("bout", "bout"), ("angle", "angle"), ("angle_rentrant", "angle-rentrant")):
        if entree.get(cle):
            formes.append((entree[cle], sorte, entree["graine"] + len(formes) * 17))
    droits = [f[0] for f in formes if f[1] == "droit"]
    for ident, sorte, g in formes:
        s = Atelier(g)
        hauteur, t_de = _talus_surface(s, ctx, sorte, g, herbe, terre)
        # Pierres déchaussées sur la pente de terre: deux ou trois, à mi-pente et au pied.
        nombre = 2
        for k in range(nombre):
            # La pierre reste dans sa case (bord à 0,5 m): une file de modules ne déborde pas.
            r = entre(0.12, 0.16, g + k * 2.7)
            marge = 0.5 - r * 1.25
            for essai in range(12):
                x = entre(-marge, marge, g * 3 + k * 5 + essai)
                z = entre(0.2, marge, g * 7 + k * 3 + essai)
                if t_de(x, z) > 0.18 and (sorte != "bout" or x < 0.1):
                    break
            y = hauteur(x, z)
            s.galet(r * 1.2, r * 0.8, r, at(x, max(0.0, y - r * 0.5), z, g + k), "pierre", choix(pierres, g + k), g * 11 + k, points=7, pose=0.3)
        # Quelques brins qui retombent de la lèvre d'herbe sur la terre.
        for k in range(2):
            x = entre(-0.35, 0.35, g * 5 + k * 9)
            z0 = TALUS_LEVRE - 0.02
            if sorte == "angle":
                z0 = max(z0, x) if x > TALUS_LEVRE else z0
            y0 = hauteur(x, z0)
            if y0 < 0.2:
                continue
            s.brin((x, y0 - 0.01, z0), (x + penche(g + k, 0.05), y0 - 0.08, z0 + 0.14), 0.07, "tige", choix(brins, g + k), envers=ton(brins[0], 0.8))
        notice = {"states": {}, "variants": [i for i in droits if i != ident] if ident == entree["id"] else []}
        raison = {
            "droit": "talus de berge: l'herbe en haut, la terre et les pierres mises à nu côté eau (+z)",
            "bout": "fin de berge: la crête redescend au niveau du pré à l'est",
            "angle": "berge qui tourne: l'eau au sud et à l'est",
            "angle-rentrant": "deux berges qui se rejoignent: l'eau au sud-est seulement",
        }[sorte]
        out.append(_modele(ident, s, pourquoi=raison, **notice))
    return out


# ====================================================================== rang du labour
def rang(entree: dict, ctx: Contexte) -> list[dict]:
    """Un mètre de rang de culture, le long de z: une butte de terre et trois pieds feuillus."""
    terre = ctx.tons("terre_billon")
    feuilles = ctx.tons(entree.get("teinte", "feuille_potager"))
    out = []
    formes = [{"suffixe": "", "graine": entree["graine"]}] + [{"suffixe": "-" + v["suffixe"], "graine": v["graine"]} for v in entree.get("variantes", [])]
    ids = [entree["id"] + f["suffixe"] for f in formes]
    profil = ((-0.24, 0.0), (-0.1, 0.075), (0.1, 0.075), (0.24, 0.0))
    for f in formes:
        g = f["graine"]
        s = Atelier(g)
        v, n = [], []
        for z in (-0.5, 0.0, 0.5):
            for x, y in profil:
                v.append((x, y + (penche(g + x, 0.01) if abs(z) < 0.4 and 0 < y else 0.0), z))
                n.append((x * 1.6 if abs(x) > 0.12 else 0.0, 1.0, 0.0))
        faces = [(j * 4 + i, j * 4 + i + 1, (j + 1) * 4 + i + 1, (j + 1) * 4 + i) for j in range(2) for i in range(3)]
        nappe(s, v, faces, n, "terre", [choix(terre, g + k) for k in range(len(faces))])
        for k in range(3):
            z = -0.33 + k * 0.33 + penche(g + k, 0.04)
            h = entre(0.2, 0.3, g + k * 1.7)
            bosse(s, penche(g + k * 3, 0.03), 0.05, z, entre(0.13, 0.16, g + k), h, g * 13 + k, choix(feuilles, g + k), mat="tige", borne=0.5)
        out.append(_modele(entree["id"] + f["suffixe"], s, states={}, variants=[i for i in ids if i != entree["id"]] if f["suffixe"] == "" else [], pourquoi="un mètre de rang du labour, le long de z: posé bout à bout, les rangs se suivent"))
    return out


# ====================================================================== meubles
def _table(s, ctx, w, d, h, z0=0.0, epaisseur=0.06, pieds=0.065, tablette=None, bois="bois_meuble", plateau=None, ceinture=True):
    """Plateau sur quatre pieds, ceinture et tablette basse facultatives. Centrée en (0, z0)."""
    tons = ctx.tons(bois)
    dessus = ctx.un(plateau or bois, 2)
    boite(s, -w / 2, w / 2, h - epaisseur, h, z0 - d / 2, z0 + d / 2, "bois", tons[0], dessus=dessus)
    for sx in (-1, 1):
        for sz in (-1, 1):
            x = sx * (w / 2 - pieds * 0.9)
            z = z0 + sz * (d / 2 - pieds * 0.9)
            boite(s, x - pieds / 2, x + pieds / 2, 0, h - epaisseur, z - pieds / 2, z + pieds / 2, "bois", tons[1 % len(tons)], sans="y- y+")
    if ceinture:
        # La ceinture court d'un pied à l'autre (ses bouts touchent les pieds, sans y entrer).
        xi = w / 2 - pieds * 0.9 - pieds / 2
        boite(s, -xi, xi, h - epaisseur - 0.09, h - epaisseur, z0 + d / 2 - pieds * 1.2, z0 + d / 2 - pieds * 0.6, "bois", tons[2 % len(tons)], sans="y- y+", tremble=0.0)

    if tablette is not None:
        boite(s, -w / 2 + pieds * 0.4, w / 2 - pieds * 0.4, tablette, tablette + 0.035, z0 - d / 2 + pieds * 0.4, z0 + d / 2 - pieds * 0.4, "bois", tons[0], dessus=ctx.un(bois, 1))


def _pot(s, x, y, z, r, h, couleur, pans=7, contenu=None, mat="vitre"):
    """Pot, bocal, bol, cafetière: un fût évasé fermé en haut (le contenu en couleur du dessus).
    Grès et faïence vernissés: couche unie (`vitre`), comme le verre."""
    s.tube([(x, y, z, r * 0.86), (x, y + h * 0.75, z, r), (x, y + h, z, r * 0.9)], pans, mat, couleur, bouts=(False, True), coupe=contenu if contenu is not None else couleur)


def _comptoir_corps(s, ctx, w, d, h, z0, peinture, dessus_mat="bois", dessus_teinte="bois_clair"):
    """Corps de comptoir: caisson peint à panneaux (côté client, +z), plateau qui déborde."""
    corps = ctx.un(peinture)
    boite(s, -w / 2 + 0.04, w / 2 - 0.04, 0, h - 0.05, z0 - d / 2 + 0.03, z0 + d / 2 - 0.04, "bois", corps, sans="y- y+")
    # Plinthe sombre et panneaux en relief sur la face avant.
    boite(s, -w / 2 + 0.03, w / 2 - 0.03, 0, 0.1, z0 + d / 2 - 0.05, z0 + d / 2 - 0.02, "bois", ton(corps, 0.7), sans="y-")
    panneaux = max(1, round((w - 0.1) / 0.6))
    larg = (w - 0.1) / panneaux
    for k in range(panneaux):
        x0 = -w / 2 + 0.05 + k * larg
        boite(s, x0 + 0.06, x0 + larg - 0.06, 0.2, h - 0.17, z0 + d / 2 - 0.045, z0 + d / 2 - 0.02, "bois", ton(corps, 1.1), sans="y- z-")
    s.box(w, 0.05, d + 0.06, at(0, h - 0.025, z0 + 0.01), dessus_mat, ctx.un(dessus_teinte), tremble=0.003, dessus=ctx.un(dessus_teinte, 1))


# ====================================================================== ouvrages de jardin
# Petits ouvrages à taille humaine des jardins de la Rive. Chaque pièce touche la suivante par un
# joint de 1 à 2 mm ou s'y enfonce sans la traverser (jamais deux faces confondues): le contrôle des
# volumes les juge alors reliées et non percées. Origine au centre de l'emprise, façade (là où l'on
# se tient) vers +z.
def _planche_inclinee(s: Atelier, a, b, epaisseur, z0, z1, mat, couleur):
    """Planche droite d'un point (x, y) à un autre, de `z0` à `z1`: une boîte tournée autour de z."""
    cx, cy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    long = math.hypot(b[0] - a[0], b[1] - a[1])
    ang = math.atan2(b[1] - a[1], b[0] - a[0])
    boite(s, cx - long / 2, cx + long / 2, cy - epaisseur / 2, cy + epaisseur / 2, z0, z1, mat, couleur, tremble=0.0, sans="", rz=ang)


def _portillon(s: Atelier, ctx: Contexte) -> dict:
    """Portillon: deux poteaux de 8 cm laissant 90 cm de passage, battant de lattes pointues
    sur trois traverses et une écharpe, charnières à gauche, loquet à droite. 1 m au plus haut."""
    bois = ctx.tons("bois_meuble")
    clair = ctx.tons("bois_clair")
    fer = ctx.tons("fer")
    PX, PZ, PASSAGE, HP = 0.025, 0.045, 0.9, 0.96
    xp = PASSAGE / 2 + PX
    for sx in (-1, 1):
        boite(s, sx * xp - PX, sx * xp + PX, 0, HP, -PZ, PZ, "bois", bois[1], tremble=0.002)
        # Chapeau de poteau: pyramide basse, un peu plus étroite que le poteau, enfoncée de 1 cm dedans.
        prisme(s, "z", -PZ + 0.004, PZ - 0.004, [(sx * xp - PX + 0.004, HP - 0.01), (sx * xp + PX - 0.004, HP - 0.01), (sx * xp, HP + 0.04)], "bois", bois[2])
    # Battant: 88 cm de large (1 cm de jeu de chaque côté), de 12 à 92 cm. Trois traverses au
    # milieu, l'écharpe derrière (2 mm de joint), les lattes devant (2 mm de joint).
    xa, xb, yb, yh = -0.44, 0.44, 0.12, 0.92
    for y in (yb, 0.46, yh - 0.07):
        boite(s, xa, xb, y, y + 0.07, -0.014, 0.014, "bois", clair[1], tremble=0.0)
    _planche_inclinee(s, (xa + 0.07, yb + 0.07), (xb - 0.07, yh - 0.07), 0.05, -0.0345, -0.0165, "bois", clair[2])
    n = 8
    pas = (xb - xa - 0.05) / (n - 1)
    for k in range(n):
        x = xa + 0.025 + k * pas
        prisme(s, "z", 0.016, 0.036, [(x - 0.025, yb - 0.02), (x + 0.025, yb - 0.02), (x + 0.025, yh - 0.04), (x, yh), (x - 0.025, yh - 0.04)], "bois", clair[k % len(clair)])
    # Charnières à gauche, loquet à droite: pattes de fer sur le devant des poteaux et du battant.
    for y in (0.22, 0.78):
        boite(s, xa - 0.045, xa + 0.07, y, y + 0.025, 0.0385, 0.0485, "metal", fer[0], tremble=0.0)
    boite(s, xb - 0.07, xb + 0.045, 0.58, 0.6, 0.0385, 0.0455, "metal", fer[1], tremble=0.0)
    return {}


def _cabane_outils(s: Atelier, ctx: Contexte) -> dict:
    """Cabane à outils de 1,5 x 1,2 m (x, z) sous un toit à deux pentes de 2 m au faîte, porte
    de 70 x 1,55 m sur la façade sud (+z), petite fenêtre, binette appuyée contre le mur."""
    bard = ctx.tons("bois_grise")
    clair = ctx.tons("bois_clair")
    bois = ctx.tons("bois_meuble")
    fer = ctx.tons("fer")
    XA, XB, ZA, ZB, SOL, EP = -0.75, 0.75, -0.6, 0.6, 0.08, 0.025
    HM = 1.61  # haut des murs: il rentre de 1 à 2 cm dans le dessous du toit
    # Soubassement: un socle de madriers qui garde le bas des planches au sec.
    boite(s, XA + 0.02, XB - 0.02, 0, SOL + 0.01, ZA + 0.02, ZB - 0.02, "bois", bois[0], tremble=0.002)
    # Murs: façade et dos d'un seul tenant, pignons en pentagone que les pentes du toit coiffent.
    boite(s, XA, XB, SOL, HM, ZB - EP, ZB, "bardage", bard[0], tremble=0.0)
    boite(s, XA, XB, SOL, HM, ZA, ZA + EP, "bardage", bard[1], tremble=0.0)
    zi = ZB - EP - 0.0015
    for xa, xb in ((XA + 0.0015, XA + 0.0015 + EP), (XB - 0.0015 - EP, XB - 0.0015)):
        prisme(s, "x", xa, xb, [(-zi, SOL), (zi, SOL), (zi, HM), (0.0, 1.935), (-zi, HM)], "bardage", bard[2 % len(bard)])
    # Couvre-joints (planches posées sur les murs): devant, autour de la porte et de la fenêtre;
    # derrière, tous les 25 cm.
    for i, x in enumerate((-0.72, -0.55, 0.72)):
        boite(s, x - 0.02, x + 0.02, SOL, HM - 0.02, ZB, ZB + 0.012, "bois", bard[i % 3], tremble=0.0)
    for k in range(-2, 3):
        boite(s, k * 0.25 - 0.02, k * 0.25 + 0.02, SOL, HM - 0.02, ZA - 0.012, ZA, "bois", bard[(k + 2) % 3], tremble=0.0)
    # Porte: vantail clair (c'est le repère de la façade), deux barres et un Z, penture, poignée.
    DX0, DX1, DY0, DY1 = -0.43, 0.27, 0.1, 1.55
    boite(s, DX0, DX1, DY0, DY1, ZB, ZB + 0.022, "bois", clair[0], tremble=0.0)
    for y in (0.3, 1.32):
        boite(s, DX0 + 0.03, DX1 - 0.03, y, y + 0.1, ZB + 0.0215, ZB + 0.0335, "bois", clair[2], tremble=0.0)
    _planche_inclinee(s, (DX0 + 0.22, 0.4), (DX1 - 0.1, 1.32), 0.08, ZB + 0.0355, ZB + 0.0455, "bois", clair[3])
    for y in (0.3, 1.32):
        boite(s, DX0 - 0.04, DX0 + 0.12, y + 0.03, y + 0.07, ZB + 0.0355, ZB + 0.0415, "metal", fer[0], tremble=0.0)
    barre(s, (DX1 - 0.09, 0.82, ZB + 0.0225), (DX1 - 0.09, 0.82, ZB + 0.075), 0.012, 5, "metal", fer[1])
    boite(s, DX1 - 0.15, DX1 - 0.03, 0.8, 0.84, ZB + 0.0735, ZB + 0.0795, "metal", fer[1], tremble=0.0)
    # Fenêtre: carreau sombre dans un cadre clair, avec son appui.
    FX, FY = 0.5, 1.0
    boite(s, FX - 0.17, FX + 0.17, FY - 0.17, FY + 0.17, ZB, ZB + 0.012, "bois", clair[1], tremble=0.0)
    boite(s, FX - 0.12, FX + 0.12, FY - 0.12, FY + 0.12, ZB + 0.0105, ZB + 0.0135, "vitre", fer[1], tremble=0.0)
    boite(s, FX - 0.19, FX + 0.19, FY - 0.2, FY - 0.17, ZB, ZB + 0.04, "bois", clair[2], tremble=0.0)
    # Toit à deux pentes: deux planches épaisses (2 mm de joint au faîte) et la lisse de faîte qui
    # les enjambe; débord de 14 cm devant et derrière, 8 cm sur les côtés.
    dz, ye, yf, ep = 0.74, 1.505, 1.97, 0.045
    for sg in (1, -1):
        profil = [(sg * 0.0015, yf - ep), (sg * dz, ye), (sg * dz, ye + ep), (sg * 0.0015, yf)]
        prisme(s, "x", XA - 0.08, XB + 0.08, profil, "bois", bois[0 if sg > 0 else 2])
    prisme(s, "x", XA - 0.1, XB + 0.1, [(-0.07, 1.925), (0.07, 1.925), (0.07, 1.945), (0.0, 1.995), (-0.07, 1.945)], "bois", bois[1])
    # Binette appuyée à gauche de la porte: le manche touche le mur, le fer est au sol.
    xm, zb = -0.62, ZB + 0.075
    barre(s, (xm, 0.0, zb), (xm, 1.4, ZB + 0.0035), 0.012, 5, "bois", bois[2])
    boite(s, xm - 0.07, xm + 0.07, 0.0, 0.07, zb - 0.015, zb + 0.02, "metal", fer[0], tremble=0.0)
    # Pas de porte: une dalle de pierre.
    boite(s, DX0 + 0.05, DX1 - 0.05, 0.0, 0.05, ZB + 0.03, ZB + 0.34, "pierre", ctx.un("pierre", 1), tremble=0.004)
    return {}


def _epouvantail(s: Atelier, ctx: Contexte) -> dict:
    """Épouvantail de 1,70 m: un poteau, une tunique de toile qui couvre la traverse, des manches
    farcies de paille, une tête de sac et un chapeau de paille."""
    bois = ctx.tons("bois_mort")
    tunique = ctx.tons("etoffes")[1]
    toile = ctx.tons("toile")
    paille = ctx.tons("paille")
    # Poteau: du sol jusque dans la tunique (il s'y arrête, on ne le voit pas ressortir).
    s.tube([(0, 0, 0, 0.034), (0.006, 1.05, 0.0, 0.03)], 6, "bois", bois[0], bouts=(False, True))
    # Tunique (sans dessous: on ne la voit pas d'en bas), manches (bouts clos au dehors).
    boite(s, -0.15, 0.15, 0.74, 1.3, -0.09, 0.09, "etoffe", tunique, tremble=0.004, sans="")
    for sx in (-1, 1):
        s.tube([(sx * 0.1, 1.19, 0.0, 0.048), (sx * 0.44, 1.19, 0.0, 0.042)], 7, "etoffe", ton(tunique, 0.93), bouts=(False, True))
    # Pièce de toile cousue sur la poitrine (4 mm dans la tunique).
    boite(s, 0.02, 0.12, 0.96, 1.07, 0.086, 0.099, "etoffe", ctx.tons("etoffes")[0], tremble=0.0)
    # Tête de sac, deux boutons pour yeux, chapeau de paille: bord plat et calotte, enfoncé sur la tête.
    s.tube([(0.0, 1.29, 0.01, 0.06), (0.0, 1.34, 0.01, 0.105), (0.0, 1.43, 0.01, 0.125), (0.0, 1.51, 0.01, 0.105), (0.0, 1.565, 0.01, 0.055)], 8, "etoffe", toile[0], bouts=(True, True))
    for sx in (-1, 1):
        s.octa(0.014, 0.014, 0.01, at(sx * 0.045, 1.45, 0.092), "etoffe", ctx.un("fer", 1))
    s.tube([(0, 1.525, 0.01, 0.21), (0, 1.54, 0.01, 0.21), (0, 1.555, 0.01, 0.105), (0, 1.68, 0.01, 0.095)], 8, "etoffe", paille[1], bouts=(True, True))
    # Paille qui dépasse: au bout des manches, sous la tunique, au sommet du chapeau (pied dans la pièce).
    for sx in (-1, 1):
        for k in range(4):
            dz = (k - 1.5) * 0.02
            s.brin((sx * 0.43, 1.19 + (k % 2) * 0.01, dz), (sx * (0.485 + 0.01 * (k % 2)), 1.12 - 0.02 * k, dz * 2.2), 0.026, "tige", paille[k % len(paille)], envers=ton(paille[0], 0.82))
    for k in range(10):
        a = k / 10 * math.tau
        s.brin((math.cos(a) * 0.1, 0.75, math.sin(a) * 0.06), (math.cos(a) * 0.135, 0.58 - 0.03 * (k % 3), math.sin(a) * 0.09), 0.03, "tige", paille[k % len(paille)], envers=ton(paille[0], 0.82))
    for k in range(4):
        a = k / 4 * math.tau + 0.4
        s.brin((0.0, 1.66, 0.01), (math.cos(a) * 0.05, 1.70, 0.01 + math.sin(a) * 0.05), 0.022, "tige", paille[k % len(paille)], envers=ton(paille[0], 0.82))
    return {}


def _bordure_carre(s: Atelier, ctx: Contexte) -> dict:
    """Bordure de carré de légumes: une planche de 1 m sur 15 cm de haut (2,4 cm d'épaisseur),
    deux piquets côté terre (au nord, -z) qui dépassent de 3 cm; bout à bout, elle fait le tour."""
    bois = ctx.tons("bois_meuble")
    clair = ctx.tons("bois_clair")
    boite(s, -0.5, 0.5, 0.0, 0.15, -0.012, 0.012, "bois", clair[0], tremble=0.002)
    for sx in (-1, 1):
        boite(s, sx * 0.38 - 0.02, sx * 0.38 + 0.02, 0.0, 0.18, -0.0555, -0.0135, "bois", bois[1], tremble=0.0)
    return {}


def _planche_de_jardin(s: Atelier, ctx: Contexte, entree: dict) -> dict:
    """Planche de jardin d'une pièce, ses cotes dans son entrée: `planche` = largeur (x) et profondeur
    (z), `bordure` et `terre` = hauteurs (m). La terre est pleine jusqu'aux planches et dans les coins;
    les bordures sont des planches d'un mètre bout à bout, leurs piquets côté terre.

    Envahie: `restes` de rangs affaissés et `herbes` qui repoussent au hasard, jamais à moins de 45 cm
    des points `epargne` (x, z), là où la carte plante autre chose."""
    bois, clair, terre = ctx.tons("bois_meuble"), ctx.tons("bois_clair"), ctx.tons("terre_bechee")
    dx, dz = (c / 2 for c in entree["planche"])
    haut, sol, e, g = entree["bordure"], entree["terre"], 0.024, entree["graine"]
    boite(s, -dx + e + 0.001, dx - e - 0.001, 0.0, sol, -dz + e + 0.001, dz - e - 0.001, "terre", terre[1], tremble=0.0, dessus=terre[0])

    def troncons(demi):
        n = max(1, round(2 * demi))
        return [(-demi + 2 * demi * k / n + 0.001, -demi + 2 * demi * (k + 1) / n - 0.001) for k in range(n)]

    for signe in (-1, 1):
        # Longs côtés: d'un coin à l'autre. Petits côtés: pris entre les deux.
        z0, z1 = sorted((signe * dz, signe * (dz - e)))
        for k, (a, b) in enumerate(troncons(dx)):
            boite(s, a, b, 0.0, haut, z0, z1, "bois", clair[(k + (signe > 0)) % len(clair)], tremble=0.0)
        x0, x1 = sorted((signe * dx, signe * (dx - e)))
        for k, (a, b) in enumerate(troncons(dz - e)):
            boite(s, x0, x1, 0.0, haut, a, b, "bois", clair[(k + 2 + (signe > 0)) % len(clair)], tremble=0.0)
        # Un piquet à chaque bout et à chaque joint, côté terre.
        p = e + 0.0015
        for cx in [-dx + 0.08, *(b for _, b in troncons(dx)[:-1]), dx - 0.08]:
            a, b = sorted((signe * (dz - p), signe * (dz - p - 0.04)))
            boite(s, cx - 0.02, cx + 0.02, sol + 0.001, haut + 0.03, a, b, "bois", bois[1], tremble=0.0)
        for cz in [b for _, b in troncons(dz - e)[:-1]]:
            a, b = sorted((signe * (dx - p), signe * (dx - p - 0.04)))
            boite(s, a, b, sol + 0.001, haut + 0.03, cz - 0.02, cz + 0.02, "bois", bois[1], tremble=0.0)

    def libre(x, z, marge):
        return all(math.hypot(x - ex, z - ez) >= marge for ex, ez in entree.get("epargne", []))

    # Restes de rangs: des bosses basses et longues, alignées, qui s'interrompent.
    rangs = entree.get("restes", 0)
    for r in range(rangs):
        z = (r + 0.5) / rangs * 2 * (dz - 0.12) - (dz - 0.12)
        for k in range(round(2 * dx)):
            x = -dx + k + 0.5 + penche(g + r * 5 + k, 0.12)
            if tirage(g + r * 7.3 + k * 2.9) < 0.3 or not libre(x, z, 0.45):
                continue
            # Un toit bas à deux pans, bouts en pente: une bosse de terre retournée puis lavée par la pluie.
            l, c, hh = min(entre(0.36, 0.48, g + r + k), dx - 0.08 - abs(x)), 0.13, entre(0.055, 0.085, g + r * 3 + k)
            pts = [(-l, 0, -c), (l, 0, -c), (l, 0, c), (-l, 0, c), (-l + 0.13, hh, 0), (l - 0.13, hh, 0)]
            s.morceau(pts, [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4)], "terre", [terre[1], terre[2], terre[2], terre[1]], at(x, sol - 0.003, z, penche(g + r + k, 0.08)), coeur=(0, -0.1, 0))
    # Mauvaises herbes, plus serrées le long des planches.
    herbe = ctx.tons("herbe_folle")
    poses, essai = [], 0
    while len(poses) < entree.get("herbes", 0) and essai < 400:
        essai += 1
        # À 24 cm du bord au moins: les brins restent dans la planche.
        x = penche(g + essai * 1.31, dx - 0.24)
        z = penche(g + essai * 2.17, dz - 0.24)
        bord = min(dx - abs(x), dz - abs(z))
        if (bord > 0.35 and essai % 3) or not libre(x, z, 0.45) or any(math.hypot(x - u, z - w) < 0.26 for u, w in poses):
            continue
        poses.append((x, z))
        h = entre(0.24, 0.42, g + essai)
        brins = entree.get("brins", 5)
        for k in range(brins):
            a = g + essai + k / brins * math.tau
            s.brin((x + math.cos(a) * 0.012, sol - 0.002, z + math.sin(a) * 0.012), (x + math.cos(a) * h * 0.42, sol + h * entre(0.6, 1.0, a), z + math.sin(a) * h * 0.42), 0.1 if brins > 3 else 0.13, "tige", herbe[k % len(herbe)], envers=ton(herbe[0], 0.75))
    return {}


OUVRAGES_JARDIN = {"portillon": _portillon, "cabane-outils": _cabane_outils, "epouvantail": _epouvantail, "bordure-carre": _bordure_carre}


def _meuble(sorte: str, entree: dict, ctx: Contexte, graine: float, vide: bool) -> tuple[Atelier, dict]:
    s = Atelier(graine)
    notice: dict = {}
    fer = ctx.tons("fer")
    laiton = ctx.un("laiton")
    bois = ctx.tons("bois_meuble")
    if sorte == "plan-de-travail":
        # Plan de travail contre le mur (arrière à -0,45): plateau épais, tablette basse garnie.
        _table(s, ctx, 1.86, 0.62, 0.88, z0=-0.13, epaisseur=0.07, tablette=0.16, plateau="bois_clair")
        for k, x in enumerate((-0.62, -0.3)):
            _pot(s, x, 0.195, -0.16, 0.11, 0.24, ctx.un("gres", k), contenu=ton(ctx.un("gres", k), 0.8))
        s.box(0.42, 0.03, 0.28, at(0.35, 0.895, -0.12, 0.08), "bois", ctx.un("bois_clair", 3), tremble=0.002)
        _pot(s, -0.4, 0.88, -0.2, 0.15, 0.1, ctx.un("gres", 1), contenu=ctx.un("farine"))
        s.galet(0.1, 0.06, 0.08, at(0.32, 0.905, -0.1, 0.4), "fruit", ctx.un("pain"), graine, points=9, pose=0.2)
        barre(s, (0.62, 0.895, -0.05), (0.84, 0.895, -0.02), 0.012, 4, "metal", fer[0])
        notice["top"] = 0.88
    elif sorte == "rechaud":
        # Petit fourneau de fonte sur pieds, contre le mur: deux feux, une casserole, porte du foyer devant.
        boite(s, -0.3, 0.3, 0.2, 0.74, -0.38, 0.12, "metal", fer[0])
        s.box(0.66, 0.04, 0.56, at(0, 0.76, -0.13), "metal", fer[1], tremble=0.002)
        for sx in (-1, 1):
            for sz in (-1, 1):
                boite(s, sx * 0.26 - 0.03, sx * 0.26 + 0.03, 0, 0.2, -0.13 + sz * 0.21 - 0.03, -0.13 + sz * 0.21 + 0.03, "metal", fer[1], sans="y- y+")
        for x in (-0.14, 0.15):
            colonne(s, x, -0.13, 0.78, 0.795, 0.11, 8, "metal", ctx.un("fer_clair"))
        s.tube([(-0.14, 0.795, -0.13, 0.1), (-0.14, 0.9, -0.13, 0.1)], 8, "metal", ctx.un("cuivre"), bouts=(False, True), coupe=ton(ctx.un("cuivre"), 0.7))
        barre(s, (-0.04, 0.88, -0.13), (0.12, 0.88, -0.05), 0.014, 4, "metal", fer[1])
        boite(s, -0.2, 0.1, 0.32, 0.6, 0.12, 0.14, "metal", fer[1], sans="y- z-")
        s.octa(0.025, 0.025, 0.02, at(0.06, 0.46, 0.15), "metal", laiton)
        boite(s, -0.2, 0.2, 0.22, 0.28, 0.12, 0.135, "metal", ton(fer[0], 1.2), sans="y- z-")
        notice["top"] = 0.78
    elif sorte == "four":
        # Four de maçonnerie (fournil, foyer de la forge): socle de pierre en trois assises, percé
        # devant (+z) de la gueule où brûle le feu, voûte enduite, conduit qui monte à l'arrière
        # contre le mur. Chaque pierre est un bloc fermé: aucun jour entre deux assises.
        # La gueule: 40 cm de large, sole à 30 cm, linteau à 56 cm, 32 cm de profondeur. Le feu y
        # est posé sur la sole (`feu.py`): bûches, braises, flammes sous le linteau. Éteint (`bare`),
        # bûches noircies sur la cendre.
        pierre = ctx.tons("pierre")
        W, Z0, Z1 = 0.46, -0.44, 0.44
        G, ZF, SOLE, HG, H = 0.2, 0.12, 0.3, 0.56, 0.75
        clair = ctx.tons("pierre_claire")
        j = 0.0015  # demi-joint entre deux pierres: elles se touchent sans se chevaucher
        # Assise basse pleine, sous la sole.
        for i, (xa, xb) in enumerate(((-W, -j), (j, W))):
            boite(s, xa, xb, 0, SOLE - j, Z0, Z1, "pierre", pierre[i % len(pierre)], tremble=0.002)
        # Deux assises au-dessus: le bloc du fond, les deux joues de la gueule, le linteau.
        for k, (ya, yb) in enumerate(((SOLE + j, HG - j), (HG + j, H))):
            for i, (xa, xb) in enumerate(((-W, -j), (j, W))):
                boite(s, xa, xb, ya, yb, Z0, ZF - j, "pierre", pierre[(k + i + 1) % len(pierre)], tremble=0.002, dessus=clair[0] if k == 1 else None)
            for i, (xa, xb) in enumerate(((-W, -G - j), (G + j, W))):
                boite(s, xa, xb, ya, yb, ZF + j, Z1, "pierre", pierre[(k + i + 2) % len(pierre)], tremble=0.002, dessus=clair[0] if k == 1 else None)
        boite(s, -G + j, G - j, HG + j, H, ZF + j, Z1, "pierre", pierre[0], tremble=0.002, dessus=clair[0])
        # Linteau de pierre claire posé devant, la tablette de la sole qui dépasse.
        boite(s, -G - 0.09, G + 0.09, HG, HG + 0.1, Z1, Z1 + 0.04, "pierre", clair[1], tremble=0.003)
        boite(s, -G - 0.03, G + 0.03, SOLE - 0.04, SOLE + 0.02, ZF, Z1 + 0.06, "pierre", clair[2 % len(clair)], tremble=0.003)
        # Le dedans de la gueule, noirci de suie: le fond et les deux joues.
        fond = ctx.un("fond")
        s.morceau([(-G, SOLE + 0.02, ZF + 0.003), (G, SOLE + 0.02, ZF + 0.003), (G, HG, ZF + 0.003), (-G, HG, ZF + 0.003)], [(0, 1, 2, 3)], "pierre", fond, coeur=(0, 0.45, ZF - 1.0))
        for sx in (-1, 1):
            x = sx * (G - 0.003)
            s.morceau([(x, SOLE + 0.02, ZF), (x, SOLE + 0.02, Z1 - 0.01), (x, HG, Z1 - 0.01), (x, HG, ZF)], [(0, 1, 2, 3)], "pierre", fond, coeur=(x + sx, 0.45, 0.3))
        foyer_bois(s, ctx, 0.0, SOLE + 0.02, (ZF + Z1) / 2 + 0.01, 0.13, graine, vif=not vide, plafond=HG, cap=0.0)
        # Voûte enduite, fermée en haut, posée sur l'assise haute.
        crepi = ctx.tons("crepi")
        rings = [(0.0, 0.42), (0.18, 0.4), (0.32, 0.31), (0.42, 0.16), (0.46, 0.02)]
        rings = [(0.0, 0.4), (0.18, 0.38), (0.32, 0.3), (0.42, 0.15), (0.46, 0.02)]
        s.tube([(0, H + y, 0.0, r) for y, r in rings], 9, "crepi", crepi[0], bouts=(False, True))
        # Conduit de fumée à l'arrière, contre le mur: il part de l'assise haute et sort du dos de
        # la voûte.
        boite(s, -0.12, 0.12, H, 1.95, Z0, -0.24, "crepi", crepi[1], dessus=ctx.un("fond"))
        notice["top"] = H
    elif sorte.startswith("comptoir"):
        garniture = entree.get("garniture", "buvette")
        if garniture == "cafe":
            # Petit comptoir de café, une case: caisson de bois (le vert d'eau sortait de la gamme
            # chaude du bourg et se lisait comme un meuble moderne), dessus de zinc, cafetière, tasses.
            _comptoir_corps(s, ctx, 0.92, 0.56, 1.0, -0.12, "bois_meuble", "metal", "zinc")
            _pot(s, -0.2, 1.0, -0.16, 0.08, 0.2, ctx.un("zinc"), contenu=ctx.un("fer"), mat="metal")
            barre(s, (-0.12, 1.12, -0.16), (-0.06, 1.17, -0.16), 0.014, 4, "metal", ctx.un("zinc"))
            for k, x in enumerate((0.08, 0.26)):
                colonne(s, x, -0.05, 1.0, 1.008, 0.065, 7, "vitre", ctx.un("creme"))
                colonne(s, x, -0.05, 1.008, 1.06, 0.038, 6, "vitre", ctx.un("creme"), dessus=ctx.un("cafe"))
            colonne(s, 0.3, -0.28, 1.0, 1.25, 0.04, 6, "vitre", ctx.un("verre_bouteille"))
            notice["top"] = 1.0
        elif garniture == "fournil":
            # Vitrine du fournil (2 cases): un bas d'armoire en bois, et dessus une caisse vitrée à
            # cadre de bois, le pan avant incliné vers le client. Le verre se dit par son cadre et
            # par deux reflets obliques: les pains restent visibles dedans, de la caméra comme du
            # client.
            w, d, h, z0 = 1.9, 0.62, 0.82, -0.1
            _comptoir_corps(s, ctx, w, d, h, z0, "bois_meuble", "bois", "bois_clair")
            clair, sombre = ctx.un("bois_clair"), ctx.un("bois_sombre")
            y0, y1 = h, h + 0.36
            zf, zb = z0 + d / 2 - 0.02, z0 - d / 2 + 0.06
            zh = zf - 0.16
            # Fond plein (côté marchand: les portes coulissantes), montants et traverses.
            boite(s, -w / 2 + 0.04, w / 2 - 0.04, y0, y1, zb - 0.02, zb, "bois", sombre, sans="y-")
            for x in (-w / 2 + 0.04, 0.0, w / 2 - 0.04):
                boite(s, x - 0.025, x + 0.025, y0, y1, zb - 0.02, zb + 0.03, "bois", clair, sans="y-")
                a = math.atan2(zf - zh, y1 - y0 - 0.06)
                s.box(0.05, math.hypot(zf - zh, y1 - y0 - 0.06), 0.05, at(x, (y0 + 0.06 + y1) / 2, (zf + zh) / 2, 0, -a), "bois", clair, tremble=0.002, sans="")
            boite(s, -w / 2 + 0.02, w / 2 - 0.02, y0, y0 + 0.06, zf - 0.04, zf + 0.01, "bois", clair, sans="y-")
            # Traverses du dessus (arrière et avant): entre elles, le verre.
            boite(s, -w / 2 + 0.02, w / 2 - 0.02, y1 - 0.04, y1, zb - 0.02, zb + 0.05, "bois", clair, sans="y-")
            boite(s, -w / 2 + 0.02, w / 2 - 0.02, y1 - 0.04, y1, zh - 0.04, zh + 0.02, "bois", clair, sans="y-")
            for x in (-w / 2 + 0.03, w / 2 - 0.03):
                boite(s, x - 0.02, x + 0.02, y1 - 0.04, y1, zh, zf, "bois", clair, sans="y-")
            # Pains sur l'étagère (le bas de la vitrine): miches, couronne, baguettes.
            for k in range(3):
                a = k * 2.1 + graine
                s.galet(0.12, 0.085, 0.1, at(-0.55 + k * 0.22, y0 + 0.01, z0 - 0.02 + 0.06 * (k % 2), a), "fruit", ctx.un("pain", k), graine + k, points=9, pose=0.15)
            s.tube([(0.18 + 0.14 * math.cos(t / 8 * math.tau), y0 + 0.04, z0 + 0.14 * math.sin(t / 8 * math.tau), 0.04) for t in range(9)], 5, "fruit", ctx.un("pain", 1), bouts=(True, True))
            for k in range(3):
                # Baguettes côte à côte sur le plateau (pas empilées en l'air).
                barre(s, (0.42, y0 + 0.029, z0 - 0.18 + 0.12 * k), (0.86, y0 + 0.029, z0 - 0.12 + 0.12 * k), 0.03, 5, "fruit", ctx.un("pain", k + 1), coupe=ctx.un("pain", 2))
            # Reflets du verre: deux bandes claires obliques sur le dessus et sur le pan avant.
            glace = ctx.tons("glace")
            for k, x in enumerate((-0.62, -0.5, 0.3)):
                larg = 0.07 if k != 1 else 0.035
                s.morceau([(x, y1 + 0.004, zb + 0.04), (x + larg, y1 + 0.004, zb + 0.04), (x + larg + 0.12, y1 + 0.004, zh - 0.01), (x + 0.12, y1 + 0.004, zh - 0.01)], [(0, 1, 2, 3)], "vitre", glace[k % len(glace)], coeur=(x, y1 - 1, 0), double=True, envers=glace[k % len(glace)])
                pa, pb = (zh, y1 - 0.03), (zf - 0.02, y0 + 0.07)
                s.morceau([(x + 0.12, pa[1], pa[0] + 0.006), (x + 0.12 + larg, pa[1], pa[0] + 0.006), (x + 0.2 + larg, pb[1], pb[0] + 0.006), (x + 0.2, pb[1], pb[0] + 0.006)], [(0, 1, 2, 3)], "vitre", glace[(k + 1) % len(glace)], coeur=(x, y0, z0 - 1), double=True, envers=glace[(k + 1) % len(glace)])
            notice["top"] = round(y1, 3)
        else:
            # Comptoirs peints aux tons du bourg (nuancier-v02, aubrune_jour): le vert des volets
            # pour l'épicerie, la tuile pour la mercerie (le bleu et le rose pastel en sortaient).
            peinture = {"epicerie": "peint_volet", "mercerie": "peint_tuile", "buvette": "bois_meuble"}[garniture]
            dessus = "zinc" if garniture == "buvette" else "bois_clair"
            _comptoir_corps(s, ctx, 1.9, 0.62, 0.98, -0.1, peinture, "metal" if dessus == "zinc" else "bois", dessus)
            y = 0.98
            if garniture == "epicerie":
                # Balance de laiton, bocaux de bonbons, un cornet de papier.
                boite(s, -0.62, -0.32, y, y + 0.06, -0.2, 0.02, "metal", laiton)
                barre(s, (-0.47, y + 0.06, -0.09), (-0.47, y + 0.24, -0.09), 0.012, 4, "metal", laiton)
                barre(s, (-0.66, y + 0.24, -0.09), (-0.28, y + 0.24, -0.09), 0.01, 4, "metal", laiton)
                for x in (-0.64, -0.3):
                    colonne(s, x, -0.09, y + 0.13, y + 0.15, 0.08, 7, "metal", laiton)
                    # Chaînette du plateau au fléau (le plateau pend, il ne flotte pas).
                    barre(s, (x, y + 0.14, -0.09), (x, y + 0.24, -0.09), 0.006, 3, "metal", laiton)
                for k, x in enumerate((0.1, 0.3, 0.5)):
                    colonne(s, x, -0.22, y, y + 0.22, 0.075, 7, "vitre", ctx.un("bonbons", k), dessus=ctx.un("fer_clair"))
                s.tube([(0.72, y - 0.005, -0.02, 0.01), (0.72, y + 0.2, -0.02, 0.07)], 5, "etoffe", ctx.un("papier"), bouts=(True, True))
            elif garniture == "mercerie":
                # Coupons de tissu roulés, mètre de bois, bobines.
                for k in range(3):
                    z = -0.3 + k * 0.13
                    barre(s, (-0.78, y + 0.05, z), (-0.2, y + 0.05, z), 0.05, 6, "etoffe", ctx.un("etoffes", k), coupe=ton(ctx.un("etoffes", k), 0.8))
                boite(s, -0.05, 0.85, y, y + 0.012, 0.12, 0.16, "bois", ctx.un("bois_clair"))
                for k in range(4):
                    colonne(s, 0.2 + k * 0.1, -0.2, y, y + 0.07, 0.03, 6, "etoffe", ctx.un("etoffes", k + 1), dessus=ctx.un("bois_clair"))
            else:
                # Buvette: bouteilles, deux verres, ardoise des prix.
                for k in range(3):
                    x = -0.7 + k * 0.12
                    colonne(s, x, -0.22, y, y + 0.22, 0.04, 6, "vitre", ctx.un("verre_bouteille", k))
                    colonne(s, x, -0.22, y + 0.22, y + 0.3, 0.015, 4, "vitre", ctx.un("verre_bouteille", k), dessus=ctx.un("liege"))
                for x in (-0.2, -0.05):
                    colonne(s, x, -0.05, y, y + 0.1, 0.035, 6, "vitre", ctx.un("vitre"), dessus=ctx.un("cidre"))
                s.box(0.34, 0.28, 0.03, at(0.55, y + 0.14, -0.28, 0, -0.25), "bois", ctx.un("ardoise"), tremble=0.002, sans="")
                _pot(s, 0.2, y, -0.2, 0.1, 0.16, ctx.un("gres"), contenu=ctx.un("cidre"))
            notice["top"] = 0.98
    elif sorte == "ratelier":
        # Râtelier contre le mur: deux montants sur patins, deux traverses; les outils pendent
        # devant (+z), tête en bas, manche dans l'encoche de la traverse haute.
        for x in (-0.4, 0.4):
            boite(s, x - 0.04, x + 0.04, 0, 1.45, -0.32, -0.24, "bois", bois[0], dessus=ctx.un("bois_clair"))
            boite(s, x - 0.05, x + 0.05, 0, 0.08, -0.42, 0.0, "bois", bois[1])
        for y in (0.42, 1.25):
            boite(s, -0.46, 0.46, y, y + 0.08, -0.24, -0.18, "bois", bois[2 % len(bois)])
        if not vide:
            forge = entree.get("garniture") == "forge"
            for k in range(3):
                x = -0.26 + k * 0.26
                if forge and k == 1:
                    # Tenailles: deux branches croisées.
                    for sgn in (-1, 1):
                        # Accrochées à la traverse haute et appuyées sur la basse (z de la face avant).
                        barre(s, (x - 0.05 * sgn, 0.55, -0.172), (x + 0.04 * sgn, 1.3, -0.172), 0.014, 4, "metal", fer[0])
                    continue
                barre(s, (x, 0.5, -0.14), (x + penche(graine + k, 0.03), 1.33, -0.15), 0.022, 5, "bois", ctx.un("bois_clair", k))
                if forge:
                    boite(s, x - 0.08, x + 0.08, 0.42, 0.52, -0.18, -0.1, "metal", fer[k % 2])
                else:
                    # Fer de hache: une tête carrée sur le manche et une lame évasée qui la prolonge, en
                    # deux solides fermés qui se touchent (la lame est sur le plan de la tête).
                    boite(s, x - 0.03, x + 0.03, 0.44, 0.58, -0.18, -0.11, "metal", fer[1], dessus=ctx.un("fer_clair"))
                    prisme(s, "z", -0.18, -0.11, [(x + 0.03, 0.44), (x + 0.12, 0.36), (x + 0.12, 0.6), (x + 0.03, 0.58)], "metal", fer[1], dessus=ctx.un("fer_clair"))
    elif sorte == "enclume":
        # Enclume sur son billot; la bigorne pointe vers l'est, le forgeron se tient devant (+z).
        colonne(s, 0, 0, 0, 0.5, 0.24, 8, "bois", bois[1], dessus=ctx.un("bois_coupe"), tremble=0.008)
        boite(s, -0.15, 0.15, 0.5, 0.58, -0.12, 0.12, "metal", fer[0])
        boite(s, -0.09, 0.09, 0.58, 0.68, -0.07, 0.07, "metal", fer[0], sans="y- y+")
        boite(s, -0.22, 0.2, 0.68, 0.8, -0.09, 0.09, "metal", fer[1], dessus=ctx.un("fer_clair"))
        s.tube([(0.2, 0.75, 0, 0.07), (0.31, 0.75, 0, 0.045), (0.4, 0.77, 0, 0.004)], 6, "metal", fer[1], bouts=(True, False))
        barre(s, (-0.16, 0.82, 0.02), (0.06, 0.82, 0.07), 0.016, 4, "bois", ctx.un("bois_clair"))
        boite(s, -0.2, -0.13, 0.8, 0.86, -0.0, 0.07, "metal", fer[0], ry=0.2)
        # Seau d'eau de trempe au pied.
        colonne(s, 0.3, 0.3, 0, 0.3, 0.13, 8, "bois", bois[0], dessus=ctx.un("eau_sombre"))
    elif sorte == "etabli":
        # Établi de menuisier: plateau épais, presse à l'avant gauche, outils, planches dessous.
        _table(s, ctx, 1.9, 0.64, 0.86, z0=-0.1, epaisseur=0.09, tablette=0.14, plateau="bois_clair", ceinture=False)
        boite(s, -0.95, -0.7, 0.62, 0.86, 0.22, 0.27, "bois", bois[0])
        barre(s, (-0.83, 0.74, 0.27), (-0.83, 0.74, 0.38), 0.02, 5, "metal", fer[0])
        barre(s, (-0.9, 0.74, 0.38), (-0.76, 0.74, 0.38), 0.012, 4, "bois", ctx.un("bois_clair"))
        boite(s, 0.1, 0.36, 0.86, 0.94, -0.2, -0.13, "bois", ctx.un("bois_clair", 1), ry=0.1)
        boite(s, 0.13, 0.33, 0.94, 0.97, -0.18, -0.15, "metal", fer[1], ry=0.1)
        barre(s, (0.5, 0.88, 0.0), (0.72, 0.88, 0.06), 0.03, 6, "bois", bois[1])
        barre(s, (0.42, 0.88, 0.01), (0.5, 0.88, 0.0), 0.012, 4, "bois", ctx.un("bois_clair"))
        for k in range(3):
            boite(s, -0.8, 0.8, 0.175 + k * 0.03, 0.2 + k * 0.03, -0.3 + k * 0.1, -0.16 + k * 0.1, "bois", ctx.un("bois_clair", k), tremble=0.003)
        notice["top"] = 0.86
    elif sorte == "meule":
        # Meule à aiguiser: roue de grès sur un bâti de bois, auge d'eau dessous. Construite axe
        # est-ouest puis tournée: la manivelle vient devant (+z), où se tient celui qui la tourne,
        # et la caméra voit la face de la pierre.
        # Les chevalets montent jusqu'à l'arbre (il repose dans leur fourche); la tablette de
        # l'auge est assemblée entre les pieds (plus large, les pieds la perçaient); l'arbre sort
        # de chaque côté de la pierre (d'un seul tenant, il la traversait).
        with s.groupe(at(ry=-math.pi / 2)):
            for x in (-0.22, 0.22):
                for sz in (-1, 1):
                    barre(s, (x, 0.0, sz * 0.26), (x, 0.7, sz * 0.04), 0.035, 4, "bois", bois[0], bouts=(False, True))
            boite(s, -0.188, 0.188, 0.3, 0.36, -0.2, 0.2, "bois", bois[1], sans="y-")
            boite(s, -0.16, 0.16, 0.36, 0.48, -0.14, 0.14, "bois", bois[2 % len(bois)], dessus=ctx.un("eau_sombre"))
            s.tube([(-0.065, 0.74, 0, 0.3), (0.065, 0.74, 0, 0.3)], 12, "pierre", ctx.un("gres_meule"), bouts=(True, True), coupe=ctx.un("gres_meule", 1))
            for xa, xb, bouts in ((-0.3, -0.03, (True, False)), (0.03, 0.36, (False, True))):
                barre(s, (xa, 0.74, 0), (xb, 0.74, 0), 0.025, 5, "metal", fer[0], bouts=bouts)
            barre(s, (0.36, 0.74, 0), (0.36, 0.56, 0.06), 0.02, 4, "metal", fer[0])
            barre(s, (0.36, 0.56, 0.06), (0.45, 0.56, 0.06), 0.025, 5, "bois", ctx.un("bois_clair"))
    elif sorte == "poulailler":
        # Poulailler de ferme (3 x 2 cases). La cabane de planches est au nord-ouest, sur pilotis
        # (45 cm: le sol reste sec, les rats n'y nichent pas), toit de tôle ondulée à une pente qui
        # monte vers l'avant (+z) et rejette la pluie derrière. Devant: la porte de l'éleveur, à
        # panneau grillagé (on voit les perchoirs sans ouvrir), la trappe des poules à coulisse et
        # sa rampe à tasseaux qui descend dans le parc. À l'ouest, le pondoir en saillie: on lève
        # son couvercle (la trappe) pour prendre les œufs sans entrer. Le parc, au sud et à l'est,
        # est clos de piquets et de grillage, avec un portillon au sud; abreuvoir de zinc dedans.
        bard = ctx.tons("bois_grise")
        clair = ctx.tons("bois_clair")
        XA, XB, ZA, ZB, SOL = -1.05, 0.45, -0.86, 0.0, 0.45
        HF, HB = SOL + 1.0, SOL + 0.72
        ep = 0.03
        # Pilotis et plancher.
        for x in (XA + 0.05, -0.3, XB - 0.05):
            for z in (ZA + 0.05, ZB - 0.05):
                boite(s, x - 0.04, x + 0.04, 0, SOL - 0.05, z - 0.04, z + 0.04, "bois", bois[0])
        boite(s, XA - 0.02, XB + 0.02, SOL - 0.05, SOL, ZA - 0.02, ZB + 0.04, "bois", bois[1], tremble=0.003)

        def haut_a(z):
            return HB + (HF - HB) * (z - ZA) / (ZB - ZA)

        # Mur de derrière et pignons (planches jointives), le haut des pignons suit la pente.
        boite(s, XA + ep, XB - ep, SOL, HB, ZA, ZA + ep, "bardage", bard[0], tremble=0.003)
        for xa, xb in ((XA, XA + ep), (XB - ep, XB)):
            prisme(s, "x", xa, xb, [(ZA, SOL), (ZB, SOL), (ZB, HF), (ZA, HB)], "bardage", bard[1])
        # Façade: les planches autour de la porte (x -0,85 à -0,3) et de la trappe (x 0,05 à 0,3).
        PX0, PX1, PY0, PY1 = -0.85, -0.3, SOL + 0.06, SOL + 0.86
        TX0, TX1, TY1 = 0.05, 0.3, SOL + 0.25
        for xa, xb, ya, yb in ((XA + ep, PX0, SOL, HF), (PX1, TX0, SOL, HF), (TX1, XB - ep, SOL, HF), (PX0, PX1, PY1, haut_a(ZB)), (PX0, PX1, SOL, PY0), (TX0, TX1, TY1, HF)):
            boite(s, xa, xb, ya, yb, ZB - ep, ZB, "bardage", bard[0], tremble=0.0)

        # Planches couvre-joints aux angles.
        for x, h in ((XA, HF), (XB, HF)):
            boite(s, x - 0.035, x + 0.035, SOL, h - 0.01, ZB, ZB + 0.02, "bois", clair[0])
            boite(s, x - 0.035, x + 0.035, SOL, HB - 0.01, ZA - 0.02, ZA, "bois", clair[0])
        # Toit de tôle ondulée, posé sur les murs, débord de 12 cm devant et derrière.
        dz = 0.12
        pente = (HF - HB) / (ZB - ZA)
        tole_ondulee(s, XA - 0.12, XB + 0.12, (ZA - dz, HB - pente * dz), (ZB + dz, HF + pente * dz), ctx.un("tole"))
        # Porte de l'éleveur: cadre peint, panneau bas de planches, panneau haut grillagé. Le
        # battant a 3 mm de jeu dans son ouverture.
        rouge = ctx.un("peint_rouge")
        q = 0.003
        boite(s, PX0 + q, PX1 - q, PY0 + q, PY0 + 0.06, ZB - 0.012, ZB + 0.018, "bois", rouge, tremble=0.0)
        boite(s, PX0 + q, PX1 - q, PY1 - 0.06, PY1 - q, ZB - 0.012, ZB + 0.018, "bois", rouge, tremble=0.0)
        boite(s, PX0 + 0.048, PX1 - 0.048, SOL + 0.42, SOL + 0.48, ZB - 0.011, ZB + 0.017, "bois", rouge, tremble=0.0)


        for xa, xb in ((PX0 + q, PX0 + 0.05), (PX1 - 0.05, PX1 - q)):
            boite(s, xa, xb, PY0 + 0.06, PY1 - 0.06, ZB - 0.012, ZB + 0.018, "bois", rouge, tremble=0.0)
        boite(s, PX0 + 0.051, PX1 - 0.051, PY0 + 0.061, SOL + 0.419, ZB - 0.008, ZB + 0.008, "bardage", bard[2 % len(bard)], tremble=0.0)
        # Derrière le grillage, le noir du dedans (juste derrière le battant, sans le toucher).
        s.morceau([(PX0 + 0.04, SOL + 0.47, ZB - 0.0135), (PX1 - 0.04, SOL + 0.47, ZB - 0.0135), (PX1 - 0.04, PY1 - 0.05, ZB - 0.0135), (PX0 + 0.04, PY1 - 0.05, ZB - 0.0135)], [(0, 1, 2, 3)], "bois", ctx.un("fond"), coeur=(0, 1.0, ZB - 1.0))
        grillage(s, (PX0 + 0.054, ZB + 0.004), (PX1 - 0.054, ZB + 0.004), SOL + 0.484, PY1 - 0.064, ctx.un("fer_clair"), pas=0.075, rangs=4, large=0.006)
        for y in (PY0 + 0.12, PY1 - 0.14):
            boite(s, PX0 - 0.01, PX0 + 0.2, y, y + 0.035, ZB + 0.018, ZB + 0.028, "metal", fer[0], tremble=0.0)
        s.octa(0.02, 0.02, 0.015, at(PX1 - 0.09, SOL + 0.45, ZB + 0.028), "metal", fer[0])

        # Trappe des poules: le trou (on voit le noir du dedans), la planchette levée dans ses
        # glissières, la rampe à tasseaux posée sur le bord du plancher.
        s.morceau([(TX0 - 0.03, SOL, ZB - 0.1), (TX1 + 0.03, SOL, ZB - 0.1), (TX1 + 0.03, TY1 + 0.03, ZB - 0.1), (TX0 - 0.03, TY1 + 0.03, ZB - 0.1)], [(0, 1, 2, 3)], "bois", ctx.un("fond"), coeur=(0, 0.6, ZB - 1.0))
        for xa, xb in ((TX0 - 0.03, TX0), (TX1, TX1 + 0.03)):
            boite(s, xa, xb, SOL, TY1 + 0.3, ZB, ZB + 0.03, "bois", clair[1], tremble=0.002)
        boite(s, TX0, TX1, TY1 + 0.03, TY1 + 0.27, ZB + 0.005, ZB + 0.025, "bois", clair[2], tremble=0.002)
        a = math.atan2(SOL, 0.78)
        long_r = math.hypot(SOL, 0.78)
        xm = (TX0 + TX1) / 2
        nrm = (math.cos(a), math.sin(a))
        s.box(0.24, 0.03, long_r, at(xm, SOL / 2 + 0.002, ZB + 0.04 + 0.39, 0, a), "bois", bois[1], tremble=0.002, sans="")
        for k in range(5):
            t = 0.12 + k * 0.18
            yy, zz = SOL * (1 - t), ZB + 0.04 + 0.78 * t
            s.box(0.24, 0.022, 0.025, at(xm, yy + nrm[0] * 0.025, zz + nrm[1] * 0.025, 0, a), "bois", bois[2 % len(bois)], tremble=0.0)
        # Pondoir en saillie à l'ouest, sous son couvercle-trappe (charnières au mur, poignée).
        pz0, pz1 = -0.78, -0.18
        prisme(s, "z", pz0, pz1, [(XA - 0.36, SOL + 0.12), (XA, SOL + 0.12), (XA, SOL + 0.56), (XA - 0.36, SOL + 0.48)], "bardage", bard[1])
        rz = math.atan2(0.08, 0.36)
        s.box(0.42, 0.03, pz1 - pz0 + 0.06, at(XA - 0.19, SOL + 0.535, (pz0 + pz1) / 2, 0, 0, rz), "bois", ctx.un("peint_rouge"), tremble=0.002, sans="")
        for z in (pz0 + 0.1, pz1 - 0.1):
            boite(s, XA - 0.06, XA, SOL + 0.545, SOL + 0.575, z - 0.03, z + 0.03, "metal", fer[0], tremble=0.0)
        s.octa(0.02, 0.015, 0.03, at(XA - 0.405, SOL + 0.475, (pz0 + pz1) / 2), "metal", fer[0])
        for z in (pz0 + 0.06, pz1 - 0.06):
            barre(s, (XA - 0.3, SOL + 0.13, z), (XA - 0.01, SOL - 0.04, z), 0.02, 4, "bois", bois[0], bouts=(True, True))
        # Parc: piquets, lisse haute, grillage; portillon au sud (x -0,35 à 0,25).
        trace = [(XA - 0.03, ZB + 0.05), (-1.45, ZB + 0.05), (-1.45, 0.93), (1.45, 0.93), (1.45, -0.93), (XB + 0.05, -0.93)]
        HP = 0.95
        piquets = []
        for (ax, az), (bx, bz) in zip(trace, trace[1:]):
            n = max(1, math.ceil(math.hypot(bx - ax, bz - az) / 0.9))
            for k in range(n + 1):
                if piquets and k == 0:
                    continue
                piquets.append((ax + (bx - ax) * k / n, az + (bz - az) * k / n))
        GX0, GX1 = -0.35, 0.25
        piquets = [p for p in piquets if not (abs(p[1] - 0.93) < 0.01 and GX0 + 0.05 < p[0] < GX1 - 0.05)]
        piquets += [(GX0, 0.93), (GX1, 0.93)]
        for k, (x, z) in enumerate(piquets):
            boite(s, x - 0.03, x + 0.03, 0, HP + 0.05, z - 0.03, z + 0.03, "bois", bard[k % len(bard)], dessus=ctx.un("bois_coupe"), tremble=0.003)
        segments = []
        for (ax, az), (bx, bz) in zip(trace, trace[1:]):
            sur = sorted([p for p in piquets if _sur_segment(p, (ax, az), (bx, bz))], key=lambda p: math.hypot(p[0] - ax, p[1] - az))
            segments += list(zip(sur, sur[1:]))
        fil = ctx.un("fer_clair")
        for (ax, az), (bx, bz) in segments:
            if abs(az - 0.93) < 0.01 and abs(bz - 0.93) < 0.01 and min(ax, bx) >= GX0 - 0.01 and max(ax, bx) <= GX1 + 0.01:
                continue
            grillage(s, (ax, az), (bx, bz), 0.02, HP - 0.06, fil, pas=0.1, rangs=4)
            lg = math.hypot(bx - ax, bz - az)
            s.box(lg, 0.04, 0.045, at((ax + bx) / 2, HP - 0.03, (az + bz) / 2, -math.atan2(bz - az, bx - ax)), "bois", clair[0], tremble=0.002)
        # Portillon: cadre de planches, écharpe, grillage, gonds sur le piquet ouest.
        gx0, gx1 = GX0 + 0.035, GX1 - 0.035
        for ya, yb in ((0.06, 0.12), (HP - 0.1, HP - 0.04)):
            boite(s, gx0, gx1, ya, yb, 0.915, 0.945, "bois", clair[1], tremble=0.002)
        for xa, xb in ((gx0, gx0 + 0.05), (gx1 - 0.05, gx1)):
            boite(s, xa, xb, 0.06, HP - 0.04, 0.915, 0.945, "bois", clair[1], tremble=0.002)
        ag = math.atan2(HP - 0.22, gx1 - gx0 - 0.1)
        s.box(math.hypot(HP - 0.22, gx1 - gx0 - 0.1), 0.04, 0.02, at((gx0 + gx1) / 2, (HP - 0.04 + 0.06) / 2 + 0.01, 0.93, 0, 0, ag), "bois", clair[2], tremble=0.0, sans="")
        grillage(s, (gx0 + 0.05, 0.925), (gx1 - 0.05, 0.925), 0.12, HP - 0.1, fil, pas=0.1, rangs=3)
        # Abreuvoir de zinc dans le parc, contre la cabane.
        colonne(s, 0.85, -0.55, 0, 0.09, 0.14, 8, "metal", ctx.un("zinc"), dessus=ctx.un("eau_sombre"))
    elif sorte == "etal":
        # Étal de la tourte: petite table nappée, la tourte sur sa planche, l'ardoise du prix.
        _table(s, ctx, 0.8, 0.6, 0.8, z0=-0.05, epaisseur=0.05)
        nappe_c = [ctx.tons("etoffes")[0], ctx.un("creme")]
        for i in range(4):
            for j in range(3):
                boite(s, -0.42 + i * 0.21, -0.42 + (i + 1) * 0.21, 0.8, 0.808, -0.37 + j * 0.213, -0.37 + (j + 1) * 0.213, "etoffe", nappe_c[(i + j) % 2], tremble=0.0, sans="y-")
        boite(s, -0.42, 0.42, 0.62, 0.808, 0.27, 0.275, "etoffe", nappe_c[0], tremble=0.0, sans="")
        s.box(0.42, 0.03, 0.42, at(-0.05, 0.823, -0.05, 0.3), "bois", ctx.un("bois_clair"), tremble=0.002)
        if not vide:
            s.tube([(-0.05, 0.838, -0.05, 0.17), (-0.05, 0.89, -0.05, 0.18), (-0.05, 0.915, -0.05, 0.14)], 10, "fruit", ctx.un("tourte"), bouts=(False, True), coupe=ctx.un("tourte", 1))
        s.box(0.22, 0.17, 0.02, at(0.26, 0.9, -0.22, -0.3, -0.25), "bois", ctx.un("ardoise"), tremble=0.002, sans="")
        notice["top"] = 0.8
    elif sorte == "miroir":
        # Psyché: deux montants sur patins tenus par une traverse basse, la glace dans son cadre,
        # pendue entre eux par deux pivots de laiton (rien ne passe devant la glace), un peu
        # penchée vers l'arrière, face à +z. La glace est d'un seul tenant (aucune arête dessus),
        # traversée de deux reflets obliques; le dos est un panneau de bois fermé.
        sombre = ctx.un("bois_sombre")
        for x in (-0.36, 0.36):
            boite(s, x - 0.035, x + 0.035, 0, 1.55, -0.035, 0.035, "bois", bois[0], dessus=ctx.un("bois_clair"))
            boite(s, x - 0.04, x + 0.04, 0, 0.06, -0.24, 0.22, "bois", bois[1])
        boite(s, -0.325, 0.325, 0.14, 0.19, -0.022, 0.022, "bois", bois[2 % len(bois)])
        inc = -0.08
        with s.groupe(at(0, 0.98, 0, 0, inc)):
            for x0, x1, y0, y1 in ((-0.32, -0.27, -0.55, 0.55), (0.27, 0.32, -0.55, 0.55), (-0.32, 0.32, -0.6, -0.55), (-0.32, 0.32, 0.55, 0.6)):
                boite(s, x0, x1, y0, y1, -0.03, 0.03, "bois", sombre, sans="")
            boite(s, -0.27, 0.27, -0.55, 0.55, -0.026, -0.006, "bois", ton(sombre, 0.85), sans="", tremble=0.0)
            glace = ctx.tons("glace")
            glace_reflet(s, -0.27, 0.27, -0.55, 0.55, 0.012, glace[0], ton(glace[0], 1.18, ctx.un("creme"), 0.35))
            boite(s, -0.12, 0.12, 0.6, 0.66, -0.025, 0.025, "bois", sombre, sans="")
        for sx in (-1, 1):
            barre(s, (sx * 0.318, 0.98, 0.0), (sx * 0.328, 0.98, 0.0), 0.018, 6, "metal", laiton)
            s.octa(0.024, 0.024, 0.016, at(sx * 0.41, 0.98, 0.0, 0, 0, math.pi / 4), "metal", laiton)
    elif sorte == "marmite":
        # Marmite de soupe sur son trépied, au-dessus d'un vrai feu de bois (`feu.py`): bûches
        # croisées, braises, langues de flamme qui lèchent le cul sans le toucher (3 cm d'air);
        # la louche trempe dans la soupe. Vide (`bare`): on a tout servi, le feu brûle encore.
        for k in range(3):
            a = k / 3 * math.tau + 0.4
            barre(s, (math.cos(a) * 0.38, 0, math.sin(a) * 0.38), (math.cos(a) * 0.2, 0.42, math.sin(a) * 0.2), 0.018, 4, "metal", fer[0], bouts=(False, True))
        foyer_bois(s, ctx, 0.0, 0.0, 0.0, 0.21, graine, vif=True, plafond=0.3, cap=0.5)
        s.tube([(0, 0.3, 0, 0.18), (0, 0.4, 0, 0.27), (0, 0.62, 0, 0.26), (0, 0.66, 0, 0.27)], 10, "metal", fer[0], bouts=(True, True), coupe=ctx.un("soupe") if not vide else ctx.un("fond"))
        barre(s, (0.06, 0.65, 0.02), (0.27, 0.86, 0.1), 0.015, 4, "bois", ctx.un("bois_clair"))
        for sx in (-1, 1):
            s.tube([(sx * 0.255, 0.6, 0.0, 0.012), (sx * 0.31, 0.63, 0.0, 0.012), (sx * 0.31, 0.68, 0.0, 0.012), (sx * 0.25, 0.7, 0.0, 0.012)], 4, "metal", fer[1], bouts=(True, True))


    elif sorte == "cuisiniere":
        # Cuisinière de fonte émaillée: four à droite, foyer à gauche, barre de laiton, tuyau.
        email = ctx.un("email")
        boite(s, -0.4, 0.4, 0.12, 0.82, -0.4, 0.12, "metal", email, sans="y-")
        s.box(0.86, 0.04, 0.58, at(0, 0.84, -0.14), "metal", fer[0], tremble=0.002)
        for sx in (-1, 1):
            boite(s, sx * 0.36 - 0.04, sx * 0.36 + 0.04, 0, 0.12, -0.08 - 0.04, -0.08 + 0.04, "metal", fer[1], sans="y- y+")
            boite(s, sx * 0.36 - 0.04, sx * 0.36 + 0.04, 0, 0.12, -0.32, -0.24, "metal", fer[1], sans="y- y+")
        boite(s, -0.34, -0.04, 0.42, 0.74, 0.12, 0.14, "metal", fer[0], sans="y- z-")
        boite(s, 0.02, 0.34, 0.2, 0.74, 0.12, 0.14, "metal", fer[0], sans="y- z-")
        # Barre de laiton devant le four, tenue à la façade par deux pattes.
        barre(s, (-0.38, 0.78, 0.18), (0.38, 0.78, 0.18), 0.012, 4, "metal", laiton)
        for sx in (-1, 1):
            barre(s, (sx * 0.38, 0.78, 0.115), (sx * 0.38, 0.78, 0.18), 0.012, 4, "metal", laiton)
        for x in (-0.18, 0.18):
            colonne(s, x, -0.14, 0.86, 0.875, 0.12, 8, "metal", ctx.un("fer_clair"))
        s.tube([(-0.18, 0.875, -0.14, 0.11), (-0.18, 1.0, -0.14, 0.12)], 8, "metal", ctx.un("email", 1), bouts=(False, True), coupe=ctx.un("fer"))
        # Tuyau: il monte de la plaque, tourne et entre dans le mur du fond (le conduit est dans la maçonnerie).
        s.tube([(0.26, 0.86, -0.33, 0.07), (0.26, 1.9, -0.33, 0.07), (0.26, 2.0, -0.4, 0.07), (0.26, 2.0, -0.49, 0.07)], 7, "metal", fer[0], bouts=(True, True))
        notice["top"] = 0.84
    elif sorte in OUVRAGES_JARDIN:
        notice.update(OUVRAGES_JARDIN[sorte](s, ctx))
    elif sorte == "planche-de-jardin":
        notice.update(_planche_de_jardin(s, ctx, entree))
    else:
        raise SystemExit(f"{entree['id']}: sorte de meuble inconnue « {sorte} »")
    return s, notice


def meuble(entree: dict, ctx: Contexte) -> list[dict]:
    sorte = entree["sorte"]
    out = []
    etats = {}
    if "bare" in entree.get("etats", []):
        ident_vide = f"{entree['id']}-bare"
        s, notice = _meuble(sorte, entree, ctx, entree["graine"], True)
        out.append(_modele(ident_vide, s, etat="bare", de=entree["id"], **notice))
        etats["bare"] = ident_vide
    s, notice = _meuble(sorte, entree, ctx, entree["graine"], False)
    out.append(_modele(entree["id"], s, states=etats, variants=[], pourquoi=entree.get("pourquoi"), **notice))
    return out


# ====================================================================== luminaires (lampes du dehors)
def _lanterne(s, ctx, x, y, z, cote, haut, fer, chapeau=True):
    """Lanterne à quatre vitres: cage de fer, verre (`flamme`: il luit la nuit), chapeau à quatre pans.

    (x, y, z): centre du fond de la cage. Rend le foyer (le milieu du verre)."""
    c = cote / 2
    boite(s, x - c - 0.02, x + c + 0.02, y - 0.04, y, z - c - 0.02, z + c + 0.02, "metal", fer[0], tremble=0.0)
    boite(s, x - c, x + c, y, y + haut, z - c, z + c, "flamme", ctx.un("verre_lampe"), tremble=0.0, sans="y- y+")
    for sx in (-1, 1):
        for sz in (-1, 1):
            boite(s, x + sx * c - 0.014, x + sx * c + 0.014, y, y + haut, z + sz * c - 0.014, z + sz * c + 0.014, "metal", fer[1], tremble=0.0, sans="y- y+")
    if chapeau:
        d = c + 0.07
        pts = [(x - d, y + haut, z - d), (x + d, y + haut, z - d), (x + d, y + haut, z + d), (x - d, y + haut, z + d), (x, y + haut + cote * 0.6, z)]
        s.morceau(pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "metal", fer[0], coeur=(pts[4][0], pts[0][1] - 0.3, pts[4][2]))
        s.octa(0.035, 0.05, 0.035, at(x, y + haut + cote * 0.6 + 0.03, z), "metal", fer[1])
    return [round(x, 3), round(y + haut / 2, 3), round(z, 3)]


def _lumiere(entree: dict, foyer) -> dict:
    """Entrée `light` du manifeste: le foyer du modèle et les réglages `lumiere` de l'entrée."""
    reglage = entree.get("lumiere")
    if reglage is None:
        raise SystemExit(f"{entree['id']}: un modèle qui éclaire donne `lumiere = {{ rayon = ... }}`")
    out = {"at": [float(v) for v in foyer], "radius": float(reglage["rayon"])}
    if "couleur" in reglage:
        out["color"] = reglage["couleur"]
    if "force" in reglage:
        out["gain"] = float(reglage["force"])
    return out


def luminaire(entree: dict, ctx: Contexte) -> list[dict]:
    """Lampe du dehors. Origine au pied, au centre; avant vers +z (ce qu'elle éclaire).

    Le verre est en matériau `flamme`: le rendu l'allume avec la lampe. Le foyer (`light.at` du
    manifeste) est calculé ici, là où est le verre; `lumiere` de l'entrée donne le rayon de la
    flaque au sol et, au besoin, sa couleur."""
    sorte = entree["sorte"]
    s = Atelier(entree["graine"])
    fer = ctx.tons("fer")
    if sorte == "reverbere":
        # Réverbère de rue en fonte (3,2 m): socle évasé, fût mince, traverse d'appui de l'échelle
        # de l'allumeur sous la lanterne, lanterne à quatre vitres.
        # Socle fermé dessus (le fût plus mince y laissait un jour) et traverse en deux bras qui
        # partent du fût (d'un seul tenant, elle le traversait).
        s.tube([(0, 0, 0, 0.17), (0, 0.12, 0, 0.17), (0, 0.5, 0, 0.1), (0, 0.62, 0, 0.075)], 6, "metal", fer[0], bouts=(False, True))
        s.tube([(0, 0.62, 0, 0.06), (0, 2.5, 0, 0.042), (0, 2.62, 0, 0.07)], 6, "metal", fer[1], bouts=(False, True))
        for c in (-1, 1):
            barre(s, (c * 0.02, 2.36, 0), (c * 0.3, 2.36, 0), 0.02, 4, "metal", fer[0], bouts=(False, True))
        foyer = _lanterne(s, ctx, 0.0, 2.66, 0.0, 0.3, 0.36, fer)
    elif sorte == "lanterne-quai":
        # Lanterne de quai (3 m): poteau de bois peint sur dé de pierre, potence de fer vers le
        # bord du quai (+z), abat-jour d'émail blanc qui rabat la lumière sur les dalles.
        boite(s, -0.14, 0.14, 0, 0.28, -0.14, 0.14, "pierre", ctx.un("pierre_claire"), dessus=ctx.un("pierre_claire", 1))
        boite(s, -0.065, 0.065, 0.28, 3.0, -0.065, 0.065, "bois", ctx.un("peint_vert"), tremble=0.002)
        barre(s, (0, 2.86, 0.0), (0, 2.86, 0.62), 0.022, 4, "metal", fer[0], bouts=(False, True))
        barre(s, (0, 2.42, 0.06), (0, 2.84, 0.42), 0.014, 3, "metal", fer[1], bouts=(False, False))
        barre(s, (0, 2.86, 0.55), (0, 2.74, 0.55), 0.012, 3, "metal", fer[1], bouts=(False, False))
        s.tube([(0, 2.74, 0.55, 0.05), (0, 2.68, 0.55, 0.09), (0, 2.6, 0.55, 0.26)], 8, "metal", ctx.un("email"), bouts=(True, False))
        # Globe de verre pendu sous l'abat-jour, assez bas et large pour qu'on le voie luire
        # sous le bord à 50 degrés de plongée (le haut reste caché par l'émail).
        s.tube([(0, 2.62, 0.55, 0.07), (0, 2.5, 0.55, 0.15), (0, 2.32, 0.55, 0.17), (0, 2.18, 0.55, 0.12), (0, 2.12, 0.55, 0.04)], 8, "flamme", ctx.un("verre_lampe"), bouts=(False, True))
        # Lèvre de l'abat-jour éclairée par en dessous: un liseré qui luit tout autour du bord, vu
        # de n'importe quel côté (le globe, lui, peut être caché par le poteau).
        # Une bande à deux faces (jamais vue de dos), pas un tube ouvert dont on verrait le dedans.
        lip = ctx.un("verre_lampe")
        v = [(math.cos(i / 8 * math.tau) * r, y, 0.55 + math.sin(i / 8 * math.tau) * r) for y, r in ((2.6, 0.265), (2.555, 0.255)) for i in range(8)]
        s.morceau(v, [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)], "flamme", lip, coeur=(0, 2.58, 0.55), double=True, envers=lip)
        foyer = [0.0, 2.36, 0.55]
    elif sorte == "lanterne-murale":
        # Lanterne de porte: platine vissée au mur (le mur est derrière, en -z), potence en col de
        # cygne, lanterne à quatre vitres à 2,3 m: au-dessus d'une tête, sous le linteau de l'étage.
        boite(s, -0.07, 0.07, 2.08, 2.52, 0.0, 0.03, "metal", fer[0], tremble=0.0, sans="")
        barre(s, (0, 2.46, 0.03), (0, 2.6, 0.34), 0.016, 4, "metal", fer[1], bouts=(False, False))
        barre(s, (0, 2.14, 0.03), (0, 2.56, 0.26), 0.012, 3, "metal", fer[1], bouts=(False, False))
        barre(s, (0, 2.6, 0.34), (0, 2.52, 0.34), 0.012, 3, "metal", fer[1], bouts=(False, False))
        foyer = _lanterne(s, ctx, 0.0, 2.14, 0.34, 0.22, 0.28, fer, chapeau=False)
        d = 0.19
        pts = [(-d, 2.42, 0.34 - d), (d, 2.42, 0.34 - d), (d, 2.42, 0.34 + d), (-d, 2.42, 0.34 + d), (0, 2.53, 0.34)]
        s.morceau(pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "metal", fer[0], coeur=(pts[4][0], pts[0][1] - 0.3, pts[4][2]))
    else:
        raise SystemExit(f"{entree['id']}: sorte de luminaire inconnue « {sorte} »")
    return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"), light=_lumiere(entree, foyer))]


# ====================================================================== ouvrages (repères du lieu)
def _echelle(s, x, z, y0, y1, largeur, ctx, mat="metal", couleur=None, axe="x", ecart=0.3):
    """Échelle droite: deux montants et des barreaux tous les 30 cm."""
    c = couleur or ctx.un("fer")
    for sgn in (-1, 1):
        a = (x + sgn * largeur / 2, y0, z) if axe == "x" else (x, y0, z + sgn * largeur / 2)
        b = (a[0], y1, a[2])
        boite(s, a[0] - 0.025, a[0] + 0.025, y0, y1, a[2] - 0.025, a[2] + 0.025, mat, c, sans="y-", tremble=0.0)
    n = int((y1 - y0 - 0.2) / ecart)
    for k in range(n):
        y = y0 + 0.25 + k * ecart
        if axe == "x":
            boite(s, x - largeur / 2, x + largeur / 2, y, y + 0.03, z - 0.015, z + 0.015, mat, c, sans="y- x+ x-", tremble=0.0)
        else:
            boite(s, x - 0.015, x + 0.015, y, y + 0.03, z - largeur / 2, z + largeur / 2, mat, c, sans="y- z+ z-", tremble=0.0)


def _assises(s, ctx, r, y0, y1, pans, hauteur_assise, teintes, mat="moellon", z_porte=None):
    """Pile de maçonnerie ronde par assises (un morceau par assise: le trait marque les lits).
    Chaque assise est fermée dessus: par le joint de 5 mm, on voyait le dedans de la pile."""
    n = max(1, round((y1 - y0) / hauteur_assise))
    h = (y1 - y0) / n
    for k in range(n):
        s.tube([(0, y0 + k * h, 0, r * (1 + 0.004 * (k % 2))), (0, y0 + (k + 1) * h - 0.005, 0, r * (1 + 0.004 * (k % 2)))], pans, mat, choix(teintes, k * 1.7), bouts=(False, True), tors=0.0)
    return n


def _coteau(s: Atelier, ctx, W, H, prof, graine):
    """Coteau du tunnel (revue visuelle du 2026-11-11, correction 11): une colline modelée, pas un
    plan. Derrière le parapet, la crête monte à 9 m puis redescend au nord; de chaque côté, la
    terre est retenue par les murs en aile (sa surface affleure leur couronnement) et descend vers
    la voie en flancs; elle s'efface au pré à 15 m de l'axe. Normales lissées (relief lu par
    l'ombre), terre nue là où la pente est raide, rochers et arbustes posés sur la surface."""
    angle_mur, long_mur = 0.5, 3.0
    z_mur0 = prof / 2
    z_mur1 = z_mur0 + long_mur * math.cos(angle_mur)
    # Le bord de la terre derrière le parapet entre dans la maçonnerie (10 cm): aucune fente entre
    # la tête et le coteau par où l'on verrait le dessous de la terre (remarque du client).
    bord = W / 2 - 0.1
    loin = 15.0

    def couronne(z):
        """Bord intérieur de la terre au-dessus d'un mur en aile, et sa hauteur."""
        zz = min(max(z, z_mur0), z_mur1)
        x = W / 2 + 0.25 + (zz - z_mur0) * math.tan(angle_mur) - 0.27
        part = (zz - z_mur0) / (z_mur1 - z_mur0)
        h = H * 0.85 + (0.9 - H * 0.85) * part + 0.03
        return x, h

    # Rangs (z) et profil de la crête au fil de z: derrière le portail, puis devant (flancs).
    arriere = [(-14.0, 0.0), (-11.0, 4.6), (-8.0, 7.6), (-5.5, 8.8), (-3.5, 9.0), (-2.0, 8.7), (-prof / 2, H + 0.72)]
    devant = [(prof / 2, None), (1.3, None), (2.2, None), (z_mur1, None), (3.9, 0.45), (4.7, 0.0)]
    parts = (0.0, 0.07, 0.18, 0.34, 0.54, 0.76, 1.0)
    centre = (-3.0, -1.0, 1.0, 3.0)

    def chute(t):
        return 0.5 * (1 + math.cos(math.pi * min(1.0, max(0.0, t)) ** 1.25))

    lignes = []
    for z, crete in arriere:
        ligne = []
        for sgn in (-1, 1):
            for t in parts:
                ligne.append((sgn * (bord + t * (loin - bord)), crete * chute(t), z))
        ligne += [(x, crete, z) for x in centre]
        lignes.append(sorted(ligne))
    for z, fin in devant:
        x_in, h_in = couronne(z)
        if fin is not None:
            h_in = fin
            x_in += (z - z_mur1) * 0.6
        ligne = []
        for sgn in (-1, 1):
            for t in parts:
                ligne.append((sgn * (x_in + t * (loin - x_in)), h_in * chute(t), z))
        lignes.append(sorted(ligne))
    # Tissu: les rangs de derrière ont 18 colonnes, ceux de devant 14 (pas de terre sur la voie).
    v, faces, couleurs = [], [], []
    herbe = ctx.tons("gazon_berge")
    terre = ctx.tons("terre_berge")
    debut = []
    for ligne in lignes:
        debut.append(len(v))
        v += ligne
    n_ar = len(arriere)
    for r in range(len(lignes) - 1):
        a, b = lignes[r], lignes[r + 1]
        ia, ib = debut[r], debut[r + 1]
        if len(a) == len(b):
            paires = [(i, i) for i in range(len(a) - 1)] if r < n_ar - 1 else [(i, i) for i in range(len(a) - 1) if i != len(a) // 2 - 1]
        else:
            # Raccord du rang du portail (18 colonnes) au premier rang de devant (14): les
            # colonnes du centre s'arrêtent au parapet.
            k = len(parts)
            paires = [(i, i) for i in range(k - 1)] + [(len(a) - k + i, len(b) - k + i) for i in range(k - 1)]
        for i, j in paires:
            quad = (ia + i, ia + i + 1, ib + j + 1, ib + j)
            faces.append(quad)
            p = np.array([v[q] for q in quad])
            n = np.cross(p[2] - p[0], p[3] - p[1])
            raide = abs(n[1]) / (np.linalg.norm(n) + 1e-9) < 0.62
            g = graine + r * 7.3 + i * 3.1
            couleurs.append(terre[int(tirage(g) * len(terre)) % len(terre)] if raide else herbe[int(tirage(g) * len(herbe)) % len(herbe)])
    s.morceau(v, faces, "gazon", couleurs, coeur=(0, -30, -4), lisse=True)
    # Au-delà du bout des murs en aile, le bord du flanc qui regarde la voie descend au sol par
    # un pan de terre: on ne voit pas sous le coteau depuis la voie.
    for sgn in (-1, 1):
        bord_av = []
        for z, fin in devant:
            x_in, h_in = couronne(z)
            if fin is not None:
                h_in = fin
                x_in += (z - z_mur1) * 0.6
            bord_av.append((sgn * x_in, h_in, z))
        pan, fs = [], []
        for k in range(len(bord_av) - 1):
            (xa, ha, za), (xb, hb, zb) = bord_av[k], bord_av[k + 1]
            if za < z_mur1 - 0.01:
                continue
            i = len(pan)
            pan += [(xa, 0.0, za), (xb, 0.0, zb), (xb, hb, zb), (xa, ha, za)]
            fs.append((i, i + 1, i + 2, i + 3))
        if pan:
            s.morceau(pan, fs, "terre", terre[0], coeur=(sgn * 30.0, 0.5, 3.0))

    def hauteur(x, z):
        """Hauteur du coteau en (x, z): le triangle du tissu qui est au-dessus."""
        for f in faces:
            for tri in ((f[0], f[1], f[2]), (f[0], f[2], f[3])):
                a, b, c = (np.array(v[q]) for q in tri)
                d = (b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])
                if abs(d) < 1e-12:
                    continue
                u = ((x - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (z - a[2])) / d
                w = ((b[0] - a[0]) * (z - a[2]) - (x - a[0]) * (b[2] - a[2])) / d
                if u >= -1e-6 and w >= -1e-6 and u + w <= 1 + 1e-6:
                    return float(a[1] + u * (b[1] - a[1]) + w * (c[1] - a[1]))
        return None
    # Rochers qui percent la terre (le coteau est de pierre sous l'herbe), arbustes et deux
    # jeunes arbres: posés sur des sommets du tissu, enfoncés pour ne jamais flotter.
    pierres = ctx.tons("pierre_claire")
    haie = ctx.tons("haie")
    places = []
    for r, ligne in enumerate(lignes):
        for i, p in enumerate(ligne):
            # Pas contre la tête ni contre les murs en aile: un arbuste y passerait à travers.
            pres_des_murs = abs(p[0]) < W / 2 + 1.6 and p[2] > -1.6
            if 0.6 < p[1] < 9.5 and abs(p[0]) < 13.5 and p[2] > -12 and not pres_des_murs:
                places.append((r, i, p))
    for k, (r, i, p) in enumerate(places):
        g = graine + k * 5.7
        tir = tirage(g)
        x, y, z = p
        # Posés à la hauteur réelle du tissu sous leur pied (pas à celle du sommet voisin):
        # enfoncés dans la pente, jamais en l'air.
        if tir < 0.2:
            rr = entre(0.35, 0.7, g + 1)
            px, pz = x + penche(g, 0.3), z + penche(g + 2, 0.3)
            h = hauteur(px, pz)
            if h is not None:
                s.galet(rr * 1.3, rr * 0.8, rr, at(px, max(0.0, h - rr * 0.45), pz, g), "pierre", pierres[k % len(pierres)], g, points=11, dessus=ctx.un("pierre_dessus"), pose=0.2)
        elif tir < 0.52:
            rr = entre(0.45, 0.8, g + 3)
            px, pz = x + penche(g, 0.4), z + penche(g + 4, 0.4)
            hs = [hauteur(px + dx * rr, pz + dz * rr) for dx, dz in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))]
            if None not in hs:
                bas = max(0.0, min(hs) - 0.12)
                bosse(s, px, bas, pz, rr, rr * 1.15 + (hs[0] - min(hs)), g, haie[k % len(haie)], pans=5, dessus=haie[(k + 2) % len(haie)])
    for sgn, (x, z) in ((-1, (-8.0, -3.6)), (1, (9.2, -5.4))):
        y = min(h for h in (hauteur(x + dx, z + dz) for dx, dz in ((0, 0), (0.15, 0), (-0.15, 0), (0, 0.15), (0, -0.15))) if h is not None)
        s.tube([(x, y - 0.2, z, 0.16), (x + 0.1 * sgn, y + 1.6, z, 0.1)], 5, "ecorce", ctx.un("ecorce_chene"), bouts=(False, True))
        for k in range(3):
            a = graine + k * 2.1
            bosse(s, x + math.cos(a) * 0.5, y + 1.3 + 0.45 * (k == 2), z + math.sin(a) * 0.5, 0.95, 1.4, graine * 3 + k, haie[k % len(haie)], pans=6, dessus=haie[(k + 1) % len(haie)])


# ====================================================================== voie en tranchée (modules)
def _voie_profil(talus: bool):
    """Profil en travers d'une voie (x, y), de l'ouest à l'est: épaulement de ballast sous les
    traverses du jeu (lit de 2,9 m, dessus au ras du sol, sous les 12 cm des traverses), banquette,
    fossé d'eau, puis le talus de tranchée (1,6 m de haut) ou le pré."""
    demi = [(1.3, 0.035), (1.6, 0.05), (2.05, 0.0), (2.35, 0.0), (2.55, 0.0), (2.9, 0.0), (3.1, 0.12)]
    if talus:
        # Le talus monte à 1,6 m puis redescend au pré par son revers: aucun bord ouvert.
        demi += [(3.9, 0.7), (4.8, 1.35), (5.5, 1.6), (6.3, 1.05), (7.2, 0.0)]
    else:
        demi += [(3.5, 0.06)]
    return [(-x, y) for x, y in reversed(demi)] + demi


def voie(entree: dict, ctx: Contexte) -> list[dict]:
    """Module de voie, un mètre le long de z, posé bout à bout sous les rails du jeu (le jeu dessine
    traverses et rails; le module dessine ce qui les porte et les draine). `sorte`: "tranchee"
    (talus des deux côtés, la voie entre dans le coteau du tunnel) ou "remblai" (voie au ras du
    pré, fossés seulement). Les deux bouts ont le même profil sans tremblé: les modules se suivent."""
    out = []
    formes = [{"suffixe": "", "graine": entree["graine"]}] + [{"suffixe": "-" + v["suffixe"], "graine": v["graine"]} for v in entree.get("variantes", [])]
    ids = [entree["id"] + f["suffixe"] for f in formes]
    talus = entree["sorte"] == "tranchee"
    profil = _voie_profil(talus)
    ballast = ctx.tons("ballast")
    herbe = ctx.tons("gazon_berge")
    terre = ctx.tons("terre_berge")
    eau = ctx.un("eau_sombre")
    for f in formes:
        g = f["graine"]
        s = Atelier(g)
        v, faces, couleurs = [], [], []
        for z in (-0.5, 0.5):
            v += [(x, y, z) for x, y in profil]
        n = len(profil)
        for i in range(n - 1):
            faces.append((i, i + 1, n + i + 1, n + i))
            xm = abs((profil[i][0] + profil[i + 1][0]) / 2)
            if xm < 2.05:
                couleurs.append(ballast[(i + int(g)) % len(ballast)])
            elif 2.35 < xm < 2.9:
                couleurs.append(eau)
            elif xm < 3.1:
                couleurs.append(terre[i % len(terre)])
            else:
                couleurs.append(herbe[(i + int(g)) % len(herbe)])
        # Normales tirées du seul profil (lisse par sommet en travers): deux modules se raccordent.
        s.morceau(v, faces, "terre", couleurs, coeur=(0, -20, 0), lisse=True)
        if talus:
            # Chaque talus est fermé à ses deux bouts (1 mm en retrait): entre deux modules, le
            # voisin le cache; au bout d'une file, on voit la coupe de terre et non le dessous du
            # talus par le bout ouvert.
            bosse_x = [p for p in profil if p[0] >= 3.1 - 1e-6]
            for sgn in (-1, 1):
                section = [(sgn * x, y) for x, y in bosse_x] + [(sgn * bosse_x[-1][0], 0.0), (sgn * bosse_x[0][0], 0.0)]
                section = [p for k, p in enumerate(section) if k == 0 or p != section[k - 1]]
                for zb in (-0.499, 0.499):
                    vb = [(x, y, zb) for x, y in section]
                    s.morceau(vb, [tuple(range(len(vb)))], "terre", terre[0], coeur=(sgn * 5.0, 0.6, zb - 10 * np.sign(zb)))
        # Cailloux du ballast sur l'épaulement, et quelques pierres au pied du talus.
        for k in range(6):
            sgn = -1 if k % 2 else 1
            x = sgn * entre(1.35, 1.95, g + k * 2.3)
            z = entre(-0.4, 0.4, g + k * 4.1)
            rr = entre(0.05, 0.08, g + k)
            s.galet(rr, rr * 0.6, rr, at(x, 0.02, z, k), "pierre", ballast[k % len(ballast)], g + k, points=7, pose=0.3)
        if talus:
            for k in range(3):
                sgn = -1 if k % 2 else 1
                x = sgn * entre(3.3, 4.6, g + k * 3.7)
                z = entre(-0.35, 0.35, g + k * 1.9)
                y = float(np.interp(abs(x), [p[0] for p in profil[n // 2:]], [p[1] for p in profil[n // 2:]]))
                if tirage(g + k * 9.1) < 0.5:
                    rr = entre(0.14, 0.24, g + k)
                    s.galet(rr * 1.2, rr * 0.7, rr, at(x, y - rr * 0.3, z, k), "pierre", ctx.un("pierre_claire", k), g + k, points=9, pose=0.25)
                else:
                    bosse(s, x, y - 0.06, z, 0.24, 0.3, g * 3 + k, ctx.un("haie", k), mat="feuillage", pans=5, borne=None)
        notice = "un mètre de voie en tranchée: ballast sous les traverses du jeu, fossés d'eau, talus de 1,6 m" if talus else "un mètre de voie au ras du pré: ballast et fossés"
        out.append(_modele(entree["id"] + f["suffixe"], s, states={}, variants=[i for i in ids if i != entree["id"]] if f["suffixe"] == "" else [], pourquoi=notice))
    return out


def ouvrage(entree: dict, ctx: Contexte) -> list[dict]:
    sorte = entree["sorte"]
    g = entree["graine"]
    s = Atelier(g)
    fer = ctx.tons("fer")
    pierre = ctx.tons("pierre")
    if sorte == "chateau-eau":
        # Pile ronde de moellons (8 m), corniche, cuve de tôle rivetée de 4,4 m, toit conique de
        # zinc. Porte du local de pompe et tuyau de vidange sur la face de la voie (+z); échelle à l'est.
        r = 1.55
        _assises(s, ctx, r, 0, 7.6, 12, 0.95, pierre)
        colonne(s, 0, 0, 0, 0.35, r + 0.12, 12, "pierre", ctx.un("pierre_claire"))
        s.tube([(0, 7.55, 0, r + 0.05), (0, 7.75, 0, r + 0.3), (0, 7.9, 0, r + 0.3)], 12, "pierre", ctx.un("pierre_claire"), bouts=(False, True), coupe=ctx.un("pierre_claire", 1))
        # Porte et petite fenêtre sur la face +z. La pile a un sommet à +z (12 pans): l'encadrement
        # se pose contre lui (enfoncé dans la pile, les lits de l'assise le perçaient); la porte a
        # son seuil sur le socle, avec une marche de pierre devant (17 et 18 cm).
        ra = r * 1.004 + 0.002
        boite(s, -0.5, 0.5, 0.35, 2.45, ra, ra + 0.12, "pierre", ctx.un("pierre_claire"), sans="")
        boite(s, -0.38, 0.38, 0.35, 2.3, ra + 0.12, ra + 0.15, "bois", ctx.un("peint_vert"), sans="y- z-")
        boite(s, -0.45, 0.45, 0.0, 0.17, r + 0.04, r + 0.4, "pierre", ctx.un("pierre_claire", 1))
        boite(s, -0.25, 0.25, 4.6, 5.3, ra, ra + 0.03, "pierre", ctx.un("fond"), sans="y-")
        boite(s, -0.33, 0.33, 4.5, 4.6, ra, ra + 0.14, "pierre", ctx.un("pierre_claire"))
        cuve_r, y0, y1 = 2.2, 7.9, 10.3
        s.tube([(0, y0, 0, cuve_r), (0, y1, 0, cuve_r)], 16, "metal", ctx.un("tole"), bouts=(False, False))
        # Cercles de tôle fermés dessus: ouverts, on voyait leur dedans par le jour de 3,5 cm entre
        # eux et la cuve. Leur fond (dans la cuve) ne se voit pas.
        for y in (y0 + 0.08, (y0 + y1) / 2, y1 - 0.1):
            s.tube([(0, y - 0.06, 0, cuve_r + 0.035), (0, y + 0.06, 0, cuve_r + 0.035)], 16, "metal", ctx.un("tole", 1), bouts=(False, True))
        # Montants verticaux de la tôle (couvre-joints).
        for k in range(8):
            a = k / 8 * math.tau + 0.2
            x, z = math.cos(a) * (cuve_r + 0.02), math.sin(a) * (cuve_r + 0.02)
            s.box(0.08, y1 - y0, 0.04, at(x, (y0 + y1) / 2, z, -a + math.pi / 2), "metal", ctx.un("tole", 1), tremble=0.0, sans="y- y+")
        # Toit fermé en tête (par le jour autour du poinçon, on voyait le dedans de la cuve).
        s.tube([(0, y1, 0, cuve_r + 0.2), (0, y1 + 0.12, 0, cuve_r + 0.2), (0, 11.75, 0, 0.18)], 16, "metal", ctx.un("zinc"), bouts=(False, True))
        colonne(s, 0, 0, 11.7, 12.0, 0.1, 6, "metal", fer[0])
        s.octa(0.12, 0.12, 0.12, at(0, 12.0, 0), "metal", fer[0])
        # Indicateur de niveau: une règle et son flotteur sur la face de la voie.
        # Règle posée sur les cercles de la cuve (16 pans: à 63 cm de l'axe, la tôle est à 2,08 m, les
        # cercles à 2,11 m).
        boite(s, 0.6, 0.66, y0 + 0.2, y1 - 0.2, 2.115, cuve_r + 0.07, "metal", ctx.un("creme"), sans="y-")
        boite(s, 0.57, 0.69, 9.3, 9.42, cuve_r + 0.05, cuve_r + 0.1, "metal", ctx.un("peint_rouge"))
        # Échelle: du sol au toit de la cuve, à l'est, avec sa crinoline sous la corniche.
        _echelle(s, r + 0.18, 0.0, 0.0, 7.75, 0.45, ctx, axe="z")
        _echelle(s, cuve_r + 0.2, 0.0, 7.9, 10.6, 0.45, ctx, axe="z")
        boite(s, r + 0.12, cuve_r + 0.3, 7.82, 7.9, -0.35, 0.35, "metal", fer[1], tremble=0.0)
        # Tuyau de vidange: sort sous la cuve, descend le long de la pile côté voie, file au sol vers +z.
        t = ctx.un("fer", 1)
        s.tube([(-0.9, 7.9, 1.5, 0.11), (-0.9, 7.6, 1.85, 0.11), (-0.9, 0.5, 1.85, 0.11), (-0.9, 0.18, 2.1, 0.11), (-0.9, 0.18, 2.45, 0.11)], 8, "metal", t, bouts=(False, True), coupe=ctx.un("fond"))
        for y in (1.5, 3.5, 5.5):
            boite(s, -1.02, -0.78, y, y + 0.08, 1.5, 1.98, "metal", fer[0], tremble=0.0)
        boite(s, -1.05, -0.75, 0.0, 0.3, 2.3, 2.5, "pierre", ctx.un("pierre_claire"))
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    if sorte == "grue-eau":
        # Grue à eau au bord du quai: fût de fonte sur son socle, bras pivotant au-dessus de la voie
        # (+z), volant de la vanne. Le bras finit en col de cygne: son bout descend à l'aplomb,
        # une bague de fonte le serre, et la manche de cuir sort de la bague (elle y est emmanchée,
        # même axe, rien ne bâille au raccord). Le contrepoids est posé sur la queue du bras.
        colonne(s, 0, 0, 0, 0.4, 0.42, 8, "pierre", ctx.un("pierre_claire"), dessus=ctx.un("pierre_claire", 1))
        s.tube([(0, 0.4, 0, 0.2), (0, 0.6, 0, 0.16), (0, 3.0, 0, 0.13), (0, 3.2, 0, 0.17)], 8, "metal", fer[0], bouts=(False, True))
        s.tube([(0, 3.05, -0.3, 0.1), (0, 3.05, 0.0, 0.11), (0, 3.08, 1.86, 0.1), (0, 3.04, 2.04, 0.1), (0, 2.94, 2.13, 0.1), (0, 2.8, 2.14, 0.1)], 8, "metal", fer[0], bouts=(True, True), coupe=ctx.un("fond"))
        s.tube([(0, 2.77, 2.14, 0.125), (0, 2.87, 2.14, 0.125)], 8, "metal", fer[1], bouts=(True, True))
        barre(s, (0, 3.2, 0), (0, 3.4, 1.3), 0.025, 4, "metal", fer[1], bouts=(False, False))
        barre(s, (0, 3.4, 1.3), (0, 3.13, 1.86), 0.025, 4, "metal", fer[1], bouts=(False, True))
        s.tube([(0, 2.82, 2.14, 0.088), (0, 2.6, 2.14, 0.086), (0.02, 2.2, 2.16, 0.08), (0.06, 1.75, 2.08, 0.075)], 7, "etoffe", ctx.un("cuir"), bouts=(False, True))
        # Volant de la vanne: jante, quatre rayons, moyeu sur l'axe qui sort du fût.
        anneau(s, (0.0, 1.1, 0.24), 0.2, 0.26, 0.04, 10, "metal", ctx.un("peint_rouge"), axe="z")
        barre(s, (0, 1.1, 0.1), (0, 1.1, 0.27), 0.03, 5, "metal", fer[1])
        for k in range(4):
            a = k * math.pi / 2 + math.pi / 4
            barre(s, (math.cos(a) * 0.025, 1.1 + math.sin(a) * 0.025, 0.24), (math.cos(a) * 0.215, 1.1 + math.sin(a) * 0.215, 0.24), 0.014, 4, "metal", ctx.un("peint_rouge"), bouts=(False, False))
        s.box(0.22, 0.3, 0.22, at(0, 3.29, -0.24), "metal", fer[1], tremble=0.0)

        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    if sorte == "semaphore":
        # Sémaphore: mât de treillis de bois sur socle de pierre, échelle derrière, plate-forme,
        # bras rouge à bande blanche à l'horizontale (voie fermée), lanterne à verres de couleur.
        boite(s, -0.5, 0.5, 0, 0.45, -0.5, 0.5, "pierre", ctx.un("pierre_claire"), dessus=ctx.un("pierre_claire", 1))
        bois = ctx.tons("bois_grise")
        H = 9.0
        # Mât carré épais (34 cm au pied, 20 cm en tête): il doit se lire à la caméra de jeu.
        s.tube([(0, 0.45, 0, 0.34), (0, H, 0, 0.2)], 4, "bois", bois[0], bouts=(False, True), coupe=bois[1])
        # Colliers du mât: un fourreau à quatre pans autour du mât, fermé dessus, ouvert dessous (le
        # mât y entre par en dessous et ne ressort que par le dessus). Une boîte fermée autour du
        # mât en était percée de part en part.
        for k in range(1, 6):
            y = 0.45 + k * 1.4
            rm = 0.34 + (y + 0.04 - 0.45) / (H - 0.45) * (0.2 - 0.34)
            s.tube([(0, y, 0, rm + 0.035), (0, y + 0.08, 0, rm + 0.035)], 4, "bois", bois[1], bouts=(False, True))
        _echelle(s, 0.0, -0.32, 0.45, H - 0.6, 0.4, ctx, mat="bois", couleur=bois[1])
        # Plate-forme et garde-corps sous le bras.
        boite(s, -0.5, 0.5, 7.6, 7.68, -0.62, 0.3, "bois", bois[1])
        for x in (-0.48, 0.48):
            boite(s, x - 0.025, x + 0.025, 7.68, 8.6, -0.6, -0.55, "metal", fer[0], tremble=0.0)
        boite(s, -0.5, 0.5, 8.55, 8.6, -0.6, -0.55, "metal", fer[0], tremble=0.0)
        # Bras: pivot en haut du mât, côté voie (+z), il pointe vers l'ouest.
        # La plaque du pivot est posée devant l'arête du mât (21 cm de l'axe à cette hauteur): plus
        # en arrière, l'arête la perçait. Le bras est vissé sur la plaque, le bouton du pivot en sort.
        y, zp = 8.4, 0.218
        boite(s, -0.12, 0.42, y - 0.2, y + 0.2, zp, zp + 0.04, "metal", fer[0], tremble=0.0)
        boite(s, -2.2, -0.12, y - 0.15, y + 0.15, zp, zp + 0.06, "bois", ctx.un("peint_rouge"), tremble=0.0)
        boite(s, -1.95, -1.75, y - 0.151, y + 0.151, zp + 0.061, zp + 0.066, "bois", ctx.un("creme"), tremble=0.0, sans="z-")
        barre(s, (0.0, y, zp + 0.02), (0.0, y, zp + 0.1), 0.06, 6, "metal", fer[1])
        # Verres de couleur: un disque à 2 mm devant la plaque (la plaque cache son envers).
        for k, c in enumerate(("feu_rouge", "feu_vert")):
            xc = 0.18 + k * 0.17
            disque = [(xc + 0.07 * math.cos(i / 7 * math.tau), y + 0.07 * math.sin(i / 7 * math.tau), zp + 0.042) for i in range(7)]
            s.morceau(disque, [tuple(range(7))], "vitre", ctx.un(c), coeur=(xc, y, zp))
        # Lanterne au sommet et chapeau.
        # Lanterne lisible: boîtier de 44 cm, grand verre rouge vers la voie et verres de côté,
        # visière au-dessus du verre, chapeau à quatre pans.
        boite(s, -0.22, 0.22, H, H + 0.5, -0.22, 0.22, "metal", fer[0], tremble=0.0)
        boite(s, -0.17, 0.17, H + 0.08, H + 0.42, 0.22, 0.235, "flamme", ctx.un("feu_rouge"), tremble=0.0, sans="y- z-")
        for c in (-1, 1):
            boite(s, *sorted((c * 0.22, c * 0.235)), H + 0.12, H + 0.38, -0.12, 0.12, "flamme", ctx.un("verre_lampe"), tremble=0.0, sans="y-")
        boite(s, -0.2, 0.2, H + 0.43, H + 0.46, 0.22, 0.36, "metal", fer[1], tremble=0.0)
        # Chapeau tourné d'un huitième de tour: ses pans couvrent le boîtier carré (en losange, les
        # coins du boîtier le perçaient).
        s.tube([(0, H + 0.5, 0, 0.36), (0, H + 0.74, 0, 0.06)], 4, "metal", fer[1], matrice=at(ry=math.pi / 4), bouts=(False, False))
        # Levier de manœuvre au pied et son fil vers le haut.
        barre(s, (0.42, 0.45, 0.42), (0.6, 1.25, 0.6), 0.03, 4, "metal", ctx.un("peint_rouge"), bouts=(False, True))
        # Fil de manœuvre (il courait dans le mât): du levier, il rejoint le mât et monte le long
        # de sa face sud-est, guidé par les colliers (3 mm de jeu), jusqu'au renvoi sous la
        # plate-forme. Tendu en l'air jusqu'au bras, il se lisait comme un trait flottant.
        def face(y):
            rm = 0.34 + (y - 0.45) / (H - 0.45) * (0.2 - 0.34)
            return rm / 2 + 0.0252

        s.tube([(0.6, 1.25, 0.6, 0.008), (face(1.45), 1.45, face(1.45), 0.008), (face(7.62), 7.62, face(7.62), 0.008)], 3, "metal", fer[1])
        # Le feu rouge de la lanterne (voie fermée) regarde la voie: son foyer est devant le verre.
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"), light=_lumiere(entree, (0.0, H + 0.25, 0.4)))]
    if sorte == "roue":
        # Roue à aubes de 6,6 m: deux jantes, rayons, aubes, moyeu sur deux piles de pierre. Le bas
        # plonge dans le bief (le sol du lieu y est creusé). Construite axe est-ouest puis tournée:
        # l'axe court nord-sud, la roue montre sa face au sud (la caméra), le bief coule le long de x.
        with s.groupe(at(ry=math.pi / 2)):
            bois = ctx.tons("bois_grise")
            R, cy = 3.25, 3.75
            for x in (-0.55, 0.55):
                anneau(s, (x, cy, 0), R - 0.25, R, 0.12, 16, "bois", bois[0], axe="x", phase=0.1)
            for k in range(16):
                a = 0.1 + (k + 0.5) / 16 * math.tau
                ca, sa = math.cos(a), math.sin(a)
                # Aube: une planche entre les deux jantes, dans le plan de l'axe.
                p_in, p_out = R - 0.55, R + 0.05
                m = at(0, cy + sa * (p_in + p_out) / 2, ca * (p_in + p_out) / 2, 0, -a + math.pi / 2)
                s.box(1.06, 0.05, p_out - p_in, m, "bois", bois[(k % 2) + 1 if len(bois) > 2 else 0], tremble=0.004, sans="")
            for x in (-0.55, 0.55):
                for k in range(8):
                    a = k / 8 * math.tau + 0.3
                    b = (x, cy + math.sin(a) * (R - 0.2), math.cos(a) * (R - 0.2))
                    barre(s, (x, cy, 0), b, 0.06, 4, "bois", bois[1], bouts=(False, False))
            # Arbre en trois tronçons qui finissent dans les moyeux de fonte (d'un seul tenant, il
            # traversait les moyeux de part en part).
            for xa, xb, bouts in ((-1.5, -0.6, (True, False)), (-0.5, 0.5, (False, False)), (0.6, 1.5, (False, True))):
                barre(s, (xa, cy, 0), (xb, cy, 0), 0.16, 8, "bois", bois[0], bouts=bouts, coupe=ctx.un("bois_coupe"))
            for x in (-0.55, 0.55):
                barre(s, (x - 0.12, cy, 0), (x + 0.12, cy, 0), 0.32, 8, "metal", fer[0])
            for x in (-1.35, 1.35):
                boite(s, x - 0.3, x + 0.3, 0, cy - 0.12, -0.55, 0.55, "moellon", choix(pierre, x), dessus=ctx.un("pierre_claire"))
                boite(s, x - 0.2, x + 0.2, cy - 0.12, cy + 0.05, -0.3, 0.3, "bois", bois[1])
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    if sorte == "portail":
        # Portail du tunnel: tête de maçonnerie de 10 m, arc de 4,6 m bordé de claveaux, bandeau
        # et parapet; murs en aile qui retiennent le talus. La voie passe dans l'axe z.
        W, H, prof = 10.0, 7.3, 0.9
        ouv, haut_pied = 2.3, 3.0
        clair = ctx.tons("pierre_claire")
        mo = ctx.un("moellon_portail")
        # Piédroits: blocs fermés (leur face sous la voûte borde le passage, rien ne s'y ouvre).
        for sgn in (-1, 1):
            boite(s, sgn * ouv if sgn > 0 else -W / 2, W / 2 if sgn > 0 else -ouv, 0, H, -prof / 2, prof / 2, "moellon", mo, sans="y-", tremble=0.0)
        # Tympan au-dessus de l'arc: bandes verticales de l'arc au bandeau.
        n = 12
        v, faces, vers = [], [], []
        for i in range(n + 1):
            a = math.pi - i / n * math.pi
            x, y = math.cos(a) * ouv, haut_pied + math.sin(a) * ouv
            for z in (prof / 2, -prof / 2):
                v.append((x, y, z))
                v.append((x, H, z))
        for i in range(n):
            k0, k1 = i * 4, (i + 1) * 4
            faces += [(k0, k1, k1 + 1, k0 + 1), (k0 + 2, k0 + 3, k1 + 3, k1 + 2)]
            vers += [(0, 0, 1), (0, 0, -1)]
            # Intrados: la voûte vue de dessous.
            a = math.pi - (i + 0.5) / n * math.pi
            faces.append((k0, k0 + 2, k1 + 2, k1))
            vers.append((-math.cos(a), -math.sin(a), 0))
        faces.append((1, 3, (n) * 4 + 3, n * 4 + 1))
        vers.append((0, 1, 0))
        s.morceau(v, orientees(v, faces, vers), "moellon", mo, garde=True)
        # Fond noir du tunnel, en retrait.
        fond = ctx.un("noir")
        ouv_f = ouv - 0.003
        poly = [(-ouv_f, 0.0)] + [(ouv_f, 0.0)] + [(math.cos(i / n * math.pi) * ouv_f, haut_pied + math.sin(i / n * math.pi) * ouv_f) for i in range(n + 1)]

        # Au ras du dos des piédroits: entre eux et le fond, aucun jour de biais.
        v2 = [(x, y, -prof / 2 + 0.02) for x, y in poly]

        f2 = [(0, 1, 2)] + [(0, 2 + i, 3 + i) for i in range(n)]
        s.morceau(v2, orientees(v2, f2, [(0, 0, 1)] * len(f2)), "pierre", fond, garde=True)
        # Claveaux: un anneau de pierres claires qui dépasse de 6 cm.
        for i in range(13):
            a0 = math.pi - i / 13 * math.pi
            a1 = math.pi - (i + 1) / 13 * math.pi
            # Les claveaux sont posés devant la tête (1 mm de joint) et débordent de 2 cm dans
            # l'ouverture: ils ne coupent ni la voûte ni les piédroits.
            r0, r1 = ouv - 0.02, ouv + (0.62 if i == 6 else 0.5)
            pts = []
            for a in (a0, a1):
                for r in (r0, r1):
                    for z in (prof / 2 + 0.07, prof / 2 + 0.001):
                        pts.append((math.cos(a) * r, haut_pied + math.sin(a) * r, z))
            fs = [(0, 2, 6, 4), (1, 5, 7, 3), (2, 3, 7, 6), (0, 4, 5, 1), (0, 1, 3, 2), (4, 6, 7, 5)]
            s.morceau(pts, fs, "pierre", clair[i % len(clair)], tremble=0.0)
        # Bandeau, parapet, chaînes d'angle.
        boite(s, -W / 2 - 0.1, W / 2 + 0.1, H, H + 0.22, -prof / 2 - 0.05, prof / 2 + 0.12, "pierre", clair[0])
        boite(s, -W / 2, W / 2, H + 0.22, H + 0.75, -prof / 2 + 0.1, prof / 2 - 0.1, "moellon", mo)
        boite(s, -W / 2 - 0.04, W / 2 + 0.04, H + 0.75, H + 0.85, -prof / 2 + 0.05, prof / 2 - 0.05, "pierre", clair[1 % len(clair)])
        for sgn in (-1, 1):
            for k in range(5):
                y0 = k * H / 5
                large = 0.55 if k % 2 else 0.8
                x0 = sgn * W / 2
                xa, xb = min(x0, x0 - sgn * large), max(x0, x0 - sgn * large)
                boite(s, xa - (0.012 if sgn < 0 else 0), xb + (0.012 if sgn > 0 else 0), y0, y0 + H / 5 - 0.02, prof / 2 - 0.02, prof / 2 + 0.04, "pierre", clair[k % len(clair)], sans="y-", tremble=0.0)
        # Murs en aile qui s'abaissent vers l'avant et retiennent la terre.
        for sgn in (-1, 1):
            x = sgn * (W / 2 + 0.25)
            pts = [(x - 0.3, 0, prof / 2), (x + 0.3, 0, prof / 2), (x + 0.3, 0, prof / 2 + 3.0), (x - 0.3, 0, prof / 2 + 3.0),
                   (x - 0.3, H * 0.85, prof / 2), (x + 0.3, H * 0.85, prof / 2), (x + 0.3, 0.9, prof / 2 + 3.0), (x - 0.3, 0.9, prof / 2 + 3.0)]
            fs = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
            with s.groupe(at(x, 0, prof / 2, sgn * 0.5) @ at(-x, 0, -prof / 2)):
                s.morceau(pts, fs, "moellon", mo)
        # Le coteau que le tunnel traverse, en volume: il monte derrière le parapet, redescend en
        # flancs sur les murs en aile, porte rochers et arbustes.
        _coteau(s, ctx, W, H, prof, entree["graine"])
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    if sorte == "pigeonnier":
        # Pigeonnier carré de 3,4 m: rez de moellons, étage enduit, bandeau de pierre qui arrête les
        # rats, lucarne d'envol au sud, toit à quatre pans de tuiles et épi de faîtage.
        c = 1.7
        mo = ctx.tons("pierre")
        boite(s, -c, c, 0, 3.6, -c, c, "moellon", ctx.un("moellon_portail"), sans="y- y+")
        boite(s, -c - 0.08, c + 0.08, 3.6, 3.8, -c - 0.08, c + 0.08, "pierre", ctx.un("pierre_claire"))
        boite(s, -c, c, 3.8, 7.2, -c, c, "crepi", ctx.un("crepi"), sans="y- y+")
        for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            for k in range(7):
                y0 = k * 1.0 + (0.0 if k < 4 else 0.2)
                if y0 > 6.6:
                    break
                large = 0.42 if k % 2 else 0.6
                boite(s, sx * c - (large if sx > 0 else -0.02) if sx > 0 else -c - 0.02, sx * c + 0.02 if sx > 0 else -c + large, y0, y0 + 0.5, sz * c - 0.12 if sz > 0 else -c - 0.02, sz * c + 0.02 if sz > 0 else -c + 0.12, "pierre", mo[k % len(mo)], sans="y-")
        # Porte basse au sud, lucarne et trous d'envol.
        boite(s, -0.45, 0.45, 0, 1.9, c, c + 0.04, "bois", ctx.un("peint_vert"), sans="y- z-")
        boite(s, -0.55, 0.55, 1.9, 2.05, c - 0.02, c + 0.08, "pierre", ctx.un("pierre_claire"))
        for k in range(4):
            boite(s, -0.9 + k * 0.6, -0.72 + k * 0.6, 5.2, 5.42, c - 0.02, c + 0.012, "pierre", ctx.un("fond"), sans="y- z-")
        boite(s, -1.0, 1.0, 5.0, 5.08, c, c + 0.18, "pierre", ctx.un("pierre_claire"))
        for x in (-c, c):
            for k in range(3):
                boite(s, x - 0.012 if x > 0 else x - 0.012, x + 0.012, 5.2, 5.42, -0.9 + k * 0.6, -0.72 + k * 0.6, "pierre", ctx.un("fond"), sans="y-")
        # Toit à quatre pans (pyramide), débord de 35 cm.
        d = c + 0.35
        base, sommet = 7.15, 9.55
        pts = [(-d, base, -d), (d, base, -d), (d, base, d), (-d, base, d), (0, sommet, 0)]
        s.morceau(pts, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], "tuile", ctx.un("tuile"), coeur=(0, base - 1, 0))
        # Arêtiers: un chaperon à deux pentes assis sur les deux pans de part et d'autre de l'arête
        # (ses bords à 2 mm des pans), du coin jusque sous l'épi. Une barre couchée dans l'arête
        # entrait dans le toit et en ressortait.
        larg, haut_a = 0.07, 0.07
        faces_toit = [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)]
        P = np.array(pts, float)
        for a in range(4):
            coin, pointe = P[a], P[4]
            r_dir = (pointe - coin) / np.linalg.norm(pointe - coin)
            bords, normales = [], []
            for f in faces_toit:
                if a not in f:
                    continue
                tri = P[list(f)]
                nrm = np.cross(tri[1] - tri[0], tri[2] - tri[0])
                nrm /= np.linalg.norm(nrm)
                if nrm[1] < 0:
                    nrm = -nrm
                u = np.cross(nrm, r_dir)
                if u @ (tri.mean(0) - coin) < 0:
                    u = -u
                bords.append(u * larg + nrm * 0.002)
                normales.append(nrm)
            bis = (normales[0] + normales[1]) / np.linalg.norm(normales[0] + normales[1])
            v = []
            # Le bout bas déborde un peu du coin (1,1 % de l'arête), comme une tuile d'about: le
            # pigeonnier garde son emprise (4,21 m).
            for t in (-0.011, 0.96):
                q = coin + (pointe - coin) * t
                v += [q + bords[0], q + bis * haut_a, q + bords[1], q + bis * 0.002]
            # Chaque bout est un dard (bord, faîte, bord, arête): il s'arrête sur les pans à 2 mm de
            # l'arête. Fermé en triangle plein, il était percé par l'arête du toit à ses deux bouts.
            s.morceau(v, [(0, 1, 5, 4), (1, 2, 6, 5), (0, 1, 3), (3, 1, 2), (4, 5, 7), (7, 5, 6)], "tuile", ctx.un("tuile", 3), coeur=(0, base - 1, 0))
        s.tube([(0, sommet - 0.05, 0, 0.09), (0, sommet + 0.25, 0, 0.06), (0, sommet + 0.45, 0, 0.0)], 6, "metal", ctx.un("zinc"), bouts=(False, False))
        # Lucarne d'envol: petit toit à deux pans sur le pan sud.
        lx, ly, lz = 0.0, 7.5, d - 0.6
        boite(s, -0.45, 0.45, ly - 0.25, ly + 0.55, lz - 0.3, lz + 0.25, "crepi", ctx.un("crepi", 1), sans="y-")
        boite(s, -0.3, 0.3, ly - 0.1, ly + 0.35, lz + 0.25, lz + 0.27, "pierre", ctx.un("fond"), sans="y- z-")
        boite(s, -0.45, 0.45, ly - 0.25, ly - 0.17, lz + 0.25, lz + 0.42, "bois", ctx.un("bois_clair"))
        lp = [(-0.55, ly + 0.55, lz - 0.35), (0.55, ly + 0.55, lz - 0.35), (0.55, ly + 0.55, lz + 0.35), (-0.55, ly + 0.55, lz + 0.35), (0, ly + 0.95, lz - 0.35), (0, ly + 0.95, lz + 0.35)]
        s.morceau(lp, [(0, 3, 5, 4), (1, 4, 5, 2), (3, 2, 5), (0, 4, 1)], "tuile", ctx.un("tuile", 1), coeur=(0, ly, lz))
        return [_modele(entree["id"], s, states={}, variants=[], pourquoi=entree.get("pourquoi"))]
    raise SystemExit(f"{entree['id']}: sorte d'ouvrage inconnue « {sorte} »")


FAMILLES_AMENAGEMENTS = {"haie": haie, "talus": talus, "rang": rang, "voie": voie, "meuble": meuble, "luminaire": luminaire, "ouvrage": ouvrage}
