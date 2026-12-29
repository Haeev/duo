"""Verrous d'histoire d'Aubrune (2026-12-05): les douze obstacles qui barrent un passage tant que
l'histoire ne l'a pas ouvert (`donnees-src/lieux/aubrune/plan/dehors/chemins.json`, clé `verrous`).

Famille `verrou` (fichier `aubrune-verrous.glb`), branchée dans `familles.py` comme les autres;
une entrée par verrou dans `recoltables.toml` (`sorte` = le `modele` de chemins.json).

Contrat avec le rendu (le code qui les affiche selon l'état du verrou):
- état fermé: le nœud nommé exactement comme le `modele` (`willow-fallen`...);
- état ouvert: le nœud `<modele>-open` quand quelque chose reste visible une fois le passage
  ouvert (inscrit au manifeste: `states.open` du fermé, `stateOf` de l'ouvert); aucun sinon.
  Le nœud ouvert remplace le fermé: il porte tout ce qui reste (piliers d'un portail compris).

Repère commun: origine au sol, au centre du passage barré; axe long du modèle (en travers du
passage) le long de x; le passage court le long de z; +z est le côté d'où l'on arrive quand le
passage est fermé (celui où l'on bute: écriteaux et cadenas tournés vers lui). Dimensions réelles,
relevées sur le plan avec l'Atelier (largeurs dans l'entrée `pourquoi` de chaque verrou).

Sobriété: les douze verrous et leurs états ouverts tiennent en quelques milliers de triangles (le
paquet des décors est plein): boîtes sans les faces que personne ne voit, tiges lissées (sommets
partagés), pas de détail que la caméra du jeu ne lit pas.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import _modele, bosse, boite, prisme
from formes import Atelier, at, entre, penche, ton

DEMI_PI = math.pi / 2


# ====================================================================== petites pièces communes
def _tige(s: Atelier, pts, r, mat, couleur, pans=4, bouts=(False, False)):
    """Tige lissée (fer rond, câble, rameau): sommets partagés, quatre pans."""
    s.tube([(*p, r) for p in pts], pans, mat, couleur, rond=True, bouts=bouts)


def _bille(s: Atelier, a, b, r, ecorce, coupe, pans=6):
    """Bille de bois d'un point à un autre, bouts sciés en bois frais."""
    s.tube([(*a, r), (*b, r)], pans, "bois", ecorce, bouts=(True, True), coupe=coupe)


def _chaine(s: Atelier, pts, couleur):
    """Chaîne vue de loin: un câble sombre de 1,4 cm qui pend entre ses points."""
    _tige(s, pts, 0.014, "metal", couleur, pans=3)


def _piton(s: Atelier, x, y, z, fer):
    """Piton de fer planté vers +z: ce qui tient un bout de chaîne."""
    boite(s, x - 0.014, x + 0.014, y - 0.014, y + 0.014, z, z + 0.04, "metal", fer, tremble=0.0)


def _cadenas(s: Atelier, x, y, z, corps, fer, ouvert=False, cote=1):
    """Cadenas de laiton (13 x 15 cm, plus gros que nature pour se lire à la caméra du jeu): le
    corps sous (x, y, z), l'anse en fer au-dessus. `cote`: de quel côté (z) l'anse ouverte
    s'écarte. Rend le haut de l'anse (où la chaîne s'accroche)."""
    boite(s, x - 0.065, x + 0.065, y - 0.15, y, z - 0.025, z + 0.025, "metal", corps, tremble=0.0, sans="")
    d = 0.06 if ouvert else 0.0
    pts = [(x - 0.04, y - 0.01, z), (x - 0.04, y + 0.05, z), (x, y + 0.08, z), (x + 0.04 + d, y + 0.05, z + d * cote), (x + 0.04 + d, y - 0.01 + (0.07 if ouvert else 0.0), z + d * cote)]
    _tige(s, pts, 0.011, "metal", fer, pans=3)
    return (x, y + 0.08, z)


def _poteau(s: Atelier, x, z, l, h, mat, couleur, dessus=None):
    boite(s, x - l / 2, x + l / 2, 0.0, h, z - l / 2, z + l / 2, mat, couleur, tremble=0.0, dessus=dessus)


# ====================================================================== V1: le saule couché
# Emprise du verrou: 5 m en travers du chemin de la Berge (x), 1 m le long (z).
def _saule_motte(s: Atelier, ctx, g):
    """Motte de racines du vieux saule têtard: une galette de terre dressée, au bord de la rivière
    (-x), et trois racines arrachées qui en sortent."""
    terre = ctx.tons("terre_berge")
    s.galet(0.2, 0.74, 0.47, at(-2.22, 0.0, 0.0, 0.1), "terre", terre[0], g, points=11, pose=0.08)
    racine = ctx.un("ecorce_chene")
    for k, (y, dy, dz) in enumerate(((0.75, 0.3, 0.3), (0.45, -0.12, -0.32), (0.95, 0.3, -0.12))):
        _tige(s, [(-2.22, y * 0.75, 0.0), (-2.48, y + dy, dz)], 0.03, "bois", racine, pans=3, bouts=(False, True))


def _saule_ferme(s: Atelier, ctx, g):
    """Le vieux saule têtard tombé de la berge en travers du chemin: la motte côté rivière (-x),
    le fût gris de 0,8 m couché, la tête noueuse côté haie (+x) et sa couronne de saule vert tendre
    (trois masses et des rideaux tombants) jusqu'à 1,5 m. Tout tient dans l'emprise (5 x 1 m): on ne passe ni à côté ni par-dessus."""
    ecorce = ctx.tons("ecorce_frene")
    _saule_motte(s, ctx, g)
    s.tube([(-2.05, 0.4, 0.0, 0.4), (-1.3, 0.39, 0.02, 0.39), (-0.55, 0.38, 0.04, 0.38)], 7, "bois", ecorce[0], bouts=(True, True), coupe=ecorce[1])
    # La tête du têtard (bourrelet des coupes), puis la couronne de saule: vert tendre (le gris-vert
    # d'avant se lisait comme un rocher, revue 7 N25). Trois masses de rejets étagées sur la tête,
    # et, tombant de leur pourtour jusqu'au sol, des rideaux de longues feuilles étroites: c'est ce
    # qui fait un saule, et ce qui sépare une couronne d'un bloc de pierre.
    s.galet(0.42, 0.46, 0.42, at(1.75, 0.0, 0.0, 0.4), "bois", ecorce[2], g + 2.2, points=10, pose=0.12)
    saule = ctx.tons("feuille_saule")
    # Couronne affaissée de 3,5 m (x de -1 à 2,5): un saule tombé ne se dresse plus, il s'étale.
    # Trois lobes longs et bas posés le long du fût (demi-largeur 0,43 m: elle reste dans les 0,5 m
    # de l'emprise là où le chemin passe, x < 1,5), puis un lobe plus large côté tête (1,4 m, sur
    # l'herbe vide au nord de la haie, x > 1,6; le calage des verrous tolère 0,25 m de dépassement).
    # Des rejets pendants (tiges coniques fermées aux deux bouts, enfoncées dans les lobes) descendent
    # de leur pourtour jusqu'au sol: ce sont eux qui font un saule.
    for k, (x, r, h) in enumerate(((-0.2, 0.74, 0.95), (0.8, 0.86, 1.1), (1.4, 0.5, 0.9))):
        bosse(s, x, 0.0, 0.0, r, h, g * 1.9 + k, saule[(2, 0, 1)[k]], pans=7, rz=0.43)
    bosse(s, 2.1, 0.0, 0.0, 0.37, 1.15, g * 2.3, saule[0], pans=8, rz=0.62)
    k = 0
    for x in (-0.5, -0.15, 0.2, 0.55, 0.9, 1.25):
        for sz in (1, -1):
            k += 1
            s.tube([(x, 0.7, sz * 0.12, 0.12), (x + 0.04, 0.5, sz * 0.45, 0.09), (x + 0.07, 0.0, sz * 0.49, 0.03)], 3, "feuillage", saule[k % 3], rond=True, bouts=(True, True))
    for x, z in ((1.85, 0.5), (2.35, 0.5), (1.85, -0.5), (2.35, -0.5), (2.1, 0.7), (2.1, -0.7), (2.1, 0.3), (2.1, -0.3)):
        k += 1
        s.tube([(x, 0.7, z * 0.25, 0.12), (x + 0.03, 0.5, z * 0.85, 0.09), (x + 0.05, 0.0, z * 1.0, 0.03)], 3, "feuillage", saule[k % 3], rond=True, bouts=(True, True))
    # Deux moignons de branches cassées dressés sur le fût: bois clair au bout.
    for x, z, h in ((-1.3, 0.08, 0.55),):
        s.tube([(x, 0.62, z, 0.075), (x + 0.07, 0.62 + h, z + 0.04, 0.05)], 4, "bois", ecorce[1], bouts=(True, True), coupe=ctx.un("bois_coupe"))
        # Le rejet feuillé qui repart du moignon (le bout du moignon est dans la touffe).
        bosse(s, x + 0.07, 0.95, z + 0.04, 0.28, 0.5, g + x, saule[1], pans=5)


def _saule_ouvert(s: Atelier, ctx, g):
    """Débité par Achille: la motte et la souche sciée restent au bord de l'eau, trois billes
    rangées au bord du chemin côté rivière, les osiers fagotés en tas côté haie."""
    ecorce = ctx.tons("ecorce_frene")
    coupe = ctx.tons("bois_coupe")
    _saule_motte(s, ctx, g)
    s.tube([(-2.05, 0.4, 0.0, 0.4), (-1.72, 0.4, 0.02, 0.4)], 7, "bois", ecorce[0], bouts=(True, True), coupe=coupe[0])
    # Les billes (7 pans, 0,2 m de rayon) rangées en tas de trois contre la souche, sur le bord sud
    # de l'emprise (x de -1,74 à -0,98, soit y 129,2 à 128,5): la bande du chemin, au nord, est libre.
    # Le rang du bas est posé au sol, celle du haut dans le creux des deux autres.
    for k, (x, y) in enumerate(((-1.53, 0.2), (-1.15, 0.2), (-1.34, 0.53))):
        _bille(s, (x, y, -0.42 + penche(g + k, 0.03)), (x, y, 0.42 + penche(g + k + 3, 0.03)), 0.2, ecorce[k % len(ecorce)], coupe[k % len(coupe)], pans=7)
    # Le fagot d'osiers, côté haie.
    bosse(s, 1.7, 0.0, 0.0, 0.55, 0.45, g * 1.7, ctx.un("feuille_soif"), pans=6, rz=0.4)
    for k in range(3):
        a = g + k * 2.1
        _tige(s, [(1.7 + 0.1 * math.cos(a), 0.22, 0.1 * math.sin(a)), (1.7 + 0.75 * math.cos(a), 0.05, 0.4 * math.sin(a))], 0.03, "bois", ecorce[k % len(ecorce)], pans=3, bouts=(False, True))


# ====================================================================== V2: les ronces de la tranchée
def _arc_de_ronce(s: Atelier, x, z0, z1, h, couleur, dx=0.0):
    pts = []
    for t in (0.0, 0.3, 0.55, 0.8, 1.0):
        y = 4 * h * t * (1 - t)
        pts.append((x + dx * t, max(0.0, y), z0 + (z1 - z0) * t))
    _tige(s, pts, 0.032, "tige", couleur, pans=3)


def _ronces_ferme(s: Atelier, ctx, g):
    """Mur de ronces sur toute l'emprise du verrou (5 x 2 m, en travers de la voie): masses de
    feuilles serrées jusqu'à 1,3 m, longues tiges arquées violacées par-dessus."""
    feuilles = ctx.tons("feuille_ronce")
    tiges = ctx.tons("tige_ronce")
    places = (-1.9, -1.15, -0.38, 0.38, 1.15, 1.9)
    for k, x in enumerate(places):
        r = entre(0.5, 0.55, g + k)
        h = entre(1.0, 1.3, g + k * 2.3)
        bosse(s, x + penche(g + k * 3, 0.06), 0.0, penche(g + k * 5, 0.12), r, h, g * 2.1 + k, ton(feuilles[k % 3], 0.82 + 0.08 * (k % 2)), pans=6, rz=0.62 / r * 0.55)
    # Tiges arquées: elles partent d'une masse, passent au-dessus et retombent devant ou derrière.
    for k, x in enumerate(places):
        x += penche(g + k * 3, 0.06)
        z = penche(g + k * 5, 0.12)
        avant = k % 2 == 0
        _arc_de_ronce(s, x, z, 0.95 if avant else -0.95, entre(1.35, 1.6, g + k * 1.3), tiges[k % len(tiges)])


def _ronces_ouvert(s: Atelier, ctx, g):
    """Coupées et mises en tas sur la banquette, de part et d'autre de la voie (hors des rails)."""
    tiges = ctx.tons("tige_ronce")
    for k, (x, z) in enumerate(((1.95, -0.35), (-1.95, 0.35))):
        bosse(s, x, 0.0, z, 0.4, 0.5, g + k * 4.4, ton(ctx.un("feuille_soif", k), 0.85), pans=5, rz=0.5)
        for j in range(3):
            a = g + j * 2.1
            _tige(s, [(x, 0.22, z), (x + 0.45 * math.cos(a), 0.04, z + 0.55 * math.sin(a))], 0.02, "tige", tiges[j % 3], pans=3, bouts=(False, True))


# ====================================================================== V2b: trois frênes couchés
FRENES = ((-0.62, 0.3, 0.03), (0.05, 0.33, -0.025), (0.68, 0.28, 0.035))
FRENES_X = 2.95
RAILS_HAUT = 0.27


def _frenes_ferme(s: Atelier, ctx, g):
    """Trois frênes tombés en travers des rails, sur toute l'emprise (6 x 2 m): posés sur les rails
    (dessus à 0,27 m). Deux branches cassées par fût touchent le ballast; quelques rameaux
    feuillés (le coup de vent est récent)."""
    ecorce = ctx.tons("ecorce_frene")
    coupe = ctx.un("bois_coupe")
    feuille = ctx.tons("feuille_frene")
    for k, (z, r, a) in enumerate(FRENES):
        y = RAILS_HAUT + r
        dz = math.tan(a) * FRENES_X
        s.tube([(-FRENES_X, y + 0.03, z - dz, r * 0.85), (0.0, y, z, r), (FRENES_X, y + 0.05, z + dz, r * 0.9)], 6, "bois", ecorce[k % len(ecorce)], bouts=(True, True), coupe=ecorce[(k + 1) % len(ecorce)])
        for j, x in enumerate((-1.75, 1.6)):
            xx = x + penche(g + k + j, 0.2)
            zz = z + math.tan(a) * xx
            sens = 1 if (j + k) % 2 else -1
            _tige(s, [(xx, y - r * 0.3, zz), (xx + 0.15, 0.0, zz + sens * 0.3)], 0.06, "bois", ecorce[(k + j) % len(ecorce)], pans=4)
    # Rameaux feuillés sur le fût du milieu et celui de devant.
    for k, (x, z) in enumerate(((-2.2, 0.62), (2.1, 0.05))):
        zr, rr, _ = FRENES[2 if k == 0 else 1]
        y = RAILS_HAUT + rr * 1.6
        _tige(s, [(x, RAILS_HAUT + rr, zr), (x + 0.2, y + 0.35, z + 0.1)], 0.04, "bois", ecorce[0], pans=3)
        s.masse(x + 0.2, y + 0.25, z + 0.1, 0.4, g + k * 2.7, feuille[k], segments=5, rangs=1, dome=0.9, ventre=0.4)
    # L'entaille de la hache de base, sur le fût du milieu: un éclat de bois frais, peu profond.
    z, r, _ = FRENES[1]
    boite(s, 0.3, 0.46, RAILS_HAUT + 2 * r - 0.04, RAILS_HAUT + 2 * r + 0.012, z - 0.05, z + 0.08, "bois", coupe, tremble=0.0, rx=0.3, sans="")


def _frenes_ouvert(s: Atelier, ctx, g):
    """Débités à la hache améliorée: les billes de 1,8 m rangées en pyramide (3, 2, 1) sur la
    banquette, hors du gabarit des trains, et quelques copeaux."""
    ecorce = ctx.tons("ecorce_frene")
    coupe = ctx.tons("bois_coupe")
    r = 0.15
    pas = 2 * r * math.cos(math.pi / 6) + 0.01
    k = 0
    for rang, n in enumerate((3, 2, 1)):
        y = r * math.cos(math.pi / 6) + rang * pas * math.sqrt(3) / 2
        for i in range(n):
            x = 1.9 + (i - (n - 1) / 2) * pas
            _bille(s, (x, y, -0.88 + penche(g + k, 0.03)), (x, y, 0.88 + penche(g + k + 9, 0.03)), r, ecorce[k % len(ecorce)], coupe[k % len(coupe)])
            k += 1
    for j in range(3):
        boite(s, 1.3 + j * 0.15, 1.38 + j * 0.15, 0.0, 0.015, 0.7 + penche(g + j, 0.15), 0.75 + penche(g + j, 0.15), "bois", coupe[j % 3], tremble=0.0, ry=j * 1.1)



# ====================================================================== portails (V4, V7, V8, V10, V11)
def _ouvre(s: Atelier, sgn, charniere, ouvert, vers, epaisseur_dos):
    """Repère d'un vantail: charnière en x = sgn * charniere, vantail le long de -sgn * x.
    Ouvert: tourné de 90 degrés vers `vers` (-1: côté -z, +1: côté +z), le dos contre le pilier."""
    if not ouvert:
        return s.groupe(at(sgn * charniere, 0.0, 0.0))
    return s.groupe(at(sgn * (charniere - epaisseur_dos - 0.002), 0.0, 0.0, ry=vers * sgn * DEMI_PI))


def _x(sgn, u0, u1):
    a, b = -sgn * u0, -sgn * u1
    return min(a, b), max(a, b)


# ---------------------------------------------------------------------- V4: le portail du moulin
def _vantail_plein(s: Atelier, ctx, sgn, L, y0, y1):
    """Vantail de planches (repère du vantail: charnière en 0): deux larges pans de planches grises
    (hauts décalés), deux traverses et une écharpe devant, une penture de fer qui touche le pilier."""
    bois = ctx.tons("bois_grise")
    fer = ctx.un("fer")
    w = L / 2
    for k in range(2):
        x0, x1 = _x(sgn, k * w, (k + 1) * w - (0.004 if k < 1 else 0.0))
        boite(s, x0, x1, y0, y1 + (0.02, -0.02)[k], -0.025, 0.025, "bois", bois[k % len(bois)], tremble=0.0)
    for y in (y0 + 0.2, y1 - 0.32):
        x0, x1 = _x(sgn, 0.05, L - 0.05)
        boite(s, x0, x1, y, y + 0.12, 0.025, 0.055, "bois", ton(bois[1], 0.92), tremble=0.0)
    # Écharpe: du bas côté charnière au haut côté battant.
    ua, ub, ya, yb = 0.16, L - 0.16, y0 + 0.32, y1 - 0.32
    xa, xb = -sgn * ua, -sgn * ub
    long = math.hypot(xb - xa, yb - ya)
    ang = math.atan2(yb - ya, xb - xa)
    boite(s, (xa + xb) / 2 - long / 2, (xa + xb) / 2 + long / 2, (ya + yb) / 2 - 0.05, (ya + yb) / 2 + 0.05, 0.026, 0.05, "bois", ton(bois[2], 0.95), tremble=0.0, rz=ang, sans="")
    for y in (y1 - 0.28,):
        x0, x1 = _x(sgn, -0.004, 0.55)
        boite(s, x0, x1, y, y + 0.045, 0.055, 0.063, "metal", fer, tremble=0.0)


def _portail_moulin(s: Atelier, ctx, g, ouvert):
    """Portail de la cour du moulin (le portillon de la berge, même clé, a le sien), sur l'emprise du
    verrou (4 x 1 m): deux piliers de moellons de 0,4 m et 2 m, deux vantaux de planches de 1,6 m
    entre eux (3,2 m de passage)."""
    pierre = ctx.tons("pierre_claire")
    xp, cote = 1.8, 0.4
    charniere = xp - cote / 2 - 0.005
    for sgn in (-1, 1):
        _poteau(s, sgn * xp, 0.0, cote, 2.0, "moellon", pierre[0], dessus=ctx.un("pierre_dessus"))
        prisme(s, "z", -0.23, 0.23, [(sgn * xp - 0.23, 2.0), (sgn * xp + 0.23, 2.0), (sgn * xp, 2.16)], "moellon", ctx.un("moellon_portail"))
        with _ouvre(s, sgn, charniere, ouvert, -1, 0.025):
            _vantail_plein(s, ctx, sgn, charniere - 0.01, 0.1, 1.8)
    fer = ctx.un("fer")
    laiton = ctx.un("laiton")
    if not ouvert:
        # Chaîne passée dans deux pitons, fermée d'un gros cadenas de laiton, au milieu.
        haut = _cadenas(s, 0.0, 0.83, 0.058, laiton, fer)
        for sgn in (-1, 1):
            _chaine(s, [(sgn * 0.14, 1.0, 0.03), (sgn * 0.07, 0.93, 0.05), haut], fer)
    else:
        # La chaîne pend encore au piton du vantail de droite (ouvert, plaqué contre son pilier).
        x = charniere - 0.025 - 0.002 - 0.025 - 0.01
        z = -(charniere - 0.15)
        _chaine(s, [(x, 1.0, z), (x - 0.01, 0.8, z - 0.01), (x - 0.01, 0.62, z)], fer)


# ---------------------------------------------------------------------- V7: la grille du cimetière
def _vantail_grille(s: Atelier, ctx, sgn, L, y0, y1, barreaux, pointes=True, fer=None):
    """Vantail de fer forgé (repère du vantail): deux montants, deux traverses, des barreaux et
    leurs pointes de lance au-dessus de la traverse haute."""
    fer = fer or ctx.un("fer")
    for u in (0.02, L - 0.02):
        _tige(s, [(-sgn * u, y0, 0.0), (-sgn * u, y1, 0.0)], 0.022, "metal", fer, bouts=(False, True))
    rails = (y0 + 0.08, y1 - 0.14)
    for y in rails:
        _tige(s, [(-sgn * 0.02, y, 0.0), (-sgn * (L - 0.02), y, 0.0)], 0.018, "metal", fer, pans=3)
    for k in range(1, barreaux + 1):
        u = 0.02 + k * (L - 0.04) / (barreaux + 1)
        _tige(s, [(-sgn * u, rails[0], 0.0), (-sgn * u, rails[1], 0.0)], 0.011, "metal", fer, pans=3)
        if pointes:
            # Pointe de lance: un cône qui sort de la traverse haute.
            s.tube([(-sgn * u, rails[1] + 0.005, 0.0, 0.024), (-sgn * u, rails[1] + 0.14, 0.0, 0.003)], 3, "metal", fer, rond=True, bouts=(False, True))


def _grille_cimetiere(s: Atelier, ctx, g, ouvert):
    """Porte haute du cimetière, sur l'emprise du verrou (3 x 1 m): grille de fer à deux vantaux
    (2,3 m de passage, pointes de lance) entre deux piliers chaperonnés de 0,36 m et 2,05 m.
    Serrure de fer à entrée de laiton au milieu: fermée à clé."""
    pierre = ctx.tons("pierre_claire")
    fer = ctx.un("fer")
    xp, cote = 1.32, 0.36
    charniere = xp - cote / 2 - 0.003
    for sgn in (-1, 1):
        x = sgn * xp
        _poteau(s, x, 0.0, cote, 2.05, "moellon", pierre[0])
        boite(s, x - 0.19, x + 0.19, 2.05, 2.14, -0.19, 0.19, "moellon", ctx.un("moellon_portail"), tremble=0.0)
        # Elle s'ouvre vers l'intérieur du cimetière, d'où l'on arrive (+z).
        with _ouvre(s, sgn, charniere, ouvert, 1, 0.022):
            _vantail_grille(s, ctx, sgn, charniere - 0.01, 0.06, 1.78, 4, fer=fer)
    if not ouvert:
        # Serrure sur le montant du vantail de droite, devant lui, et son entrée de laiton.
        x = 0.002 + 0.02
        boite(s, x - 0.05, x + 0.06, 0.92, 1.14, 0.015, 0.075, "metal", ctx.un("fer", 1), tremble=0.0, sans="")
        boite(s, x - 0.02, x + 0.03, 0.98, 1.08, 0.075, 0.085, "metal", ctx.un("laiton"), tremble=0.0, sans="")


# ---------------------------------------------------------------------- V8: la grille de la Compagnie
def _vantail_compagnie(s: Atelier, ctx, sgn, L, trou):
    """Vantail de la Compagnie (repère du vantail): cadre de tubes, tôle pleine en bas, barreaux
    en haut. `trou`: le coin bas de la tôle, côté poteau, est tordu vers le dehors (le trou de
    Jeanne: 40 cm, trop petit pour vous)."""
    fer = ctx.un("fer")
    tole = ctx.tons("tole")
    y0, ym, y1 = 0.34, 1.1, 1.98
    for u in (0.03, L - 0.03):
        _tige(s, [(-sgn * u, y0 - 0.02, 0.0), (-sgn * u, y1 + 0.02, 0.0)], 0.03, "metal", fer, bouts=(True, True))
    for y in (y0, ym, y1):
        _tige(s, [(-sgn * 0.03, y, 0.0), (-sgn * (L - 0.03), y, 0.0)], 0.025, "metal", fer, pans=3)
    n = 5
    for k in range(1, n + 1):
        u = 0.03 + k * (L - 0.06) / (n + 1)
        _tige(s, [(-sgn * u, ym, 0.0), (-sgn * u, y1, 0.0)], 0.012, "metal", fer, pans=3)
    ua, ub = 0.03, L - 0.03
    if trou:
        coin = [(ua, ym), (ub, ym), (ub, y0), (ua + 0.42, y0), (ua, y0 + 0.4)]
    else:
        coin = [(ua, ym), (ub, ym), (ub, y0), (ua, y0)]
    prisme(s, "z", -0.006, 0.006, [(-sgn * u, y) for u, y in coin], "metal", tole[0])
    if trou:
        # Le coin arraché, plié vers le dehors autour de sa cassure.
        a = np.array((-sgn * ua, y0 + 0.4, 0.0))
        b = np.array((-sgn * (ua + 0.42), y0, 0.0))
        c = np.array((-sgn * ua, y0 + 0.06, 0.24))
        s.morceau([a, b, c, a + (0, 0, 0.012), b + (0, 0, 0.012), c + (0, 0, 0.012)], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], "metal", tole[1])


def _grille_compagnie(s: Atelier, ctx, g, ouvert):
    """Grille de la Compagnie en travers de la voie, sur l'emprise du verrou (5 x 1 m): deux poteaux
    de fer, deux vantaux de 2,3 m. Sur le vantail de gauche, le disque rouge à barre blanche
    (« Ligne fermée », sans texte), sur celui de droite l'avis émaillé de la Compagnie; chaîne et
    cadenas au milieu; le trou de Jeanne au pied du poteau de droite."""
    fer = ctx.un("fer")
    for sgn in (-1, 1):
        _poteau(s, sgn * 2.42, 0.0, 0.16, 2.15, "metal", ctx.un("fer", 1))
        with _ouvre(s, sgn, 2.335, ouvert, -1, 0.03):
            _vantail_compagnie(s, ctx, sgn, 2.325, trou=sgn > 0)
            # Les écriteaux restent sur la tôle, côté où l'on arrive.
            if sgn < 0:
                n = 10
                xc, yc, r = 1.25, 0.72, 0.3
                profil = [(xc + r * math.cos(k / n * math.tau), yc + r * math.sin(k / n * math.tau)) for k in range(n)]
                prisme(s, "z", 0.006, 0.026, profil, "metal", ctx.un("feu_rouge"))
                boite(s, xc - 0.21, xc + 0.21, yc - 0.05, yc + 0.05, 0.02, 0.032, "metal", ctx.un("email"), tremble=0.0, sans="")
            else:
                boite(s, -1.55, -0.95, 0.55, 0.95, 0.006, 0.02, "metal", ctx.un("peint_bleu"), tremble=0.0, sans="")
                boite(s, -1.5, -1.0, 0.6, 0.9, 0.02, 0.026, "metal", ctx.un("email"), tremble=0.0, sans="z-")
    if not ouvert:
        haut = _cadenas(s, 0.0, 0.95, 0.045, ctx.un("laiton"), fer)
        for sgn in (-1, 1):
            _chaine(s, [(sgn * 0.035, 1.1, 0.025), (sgn * 0.03, 1.06, 0.045), haut], fer)


# ---------------------------------------------------------------------- V10: la porte de l'escalier
# Le test de calage (`tests/verrous-obstacles.test.ts`) veut le modèle centré sur son emprise (3 x 1 m)
# et sorti de 25 cm au plus dans le sens du passage. Les murs de l'édicule tiennent dans la case (de -0,5 à
# +0,5, EDI_DZ compris), seul le toit déborde devant (+0,6); la façade fait 0,4 m, le fond 0,2 m.
EDI_Z = -0.8
EDI_DZ = 0.3
EDI_HAUT_AVANT, EDI_HAUT_ARRIERE = 2.47, 2.79
EDI_PORTE_Z = 0.12


def _edicule(s: Atelier, ctx):
    """Édicule de pierre devant la courette de l'escalier, sur toute la largeur de l'emprise (3 m): la
    façade (deux jambages de 0,95 m, linteau, plaque émaillée de l'escalier), deux murs latéraux et
    un mur du fond, le tout dans l'épaisseur de la case qui arrête (1 m), un toit à une pente (haut côté fond, bas côté
    façade: l'eau tombe devant, loin du talus du tunnel). Pas de sol modélisé: celui du lieu. Pourquoi: la
    porte seule sur le gravier se contournait à l'oeil (revue 7, N21); entre deux murs et couverte, elle
    est le seul passage. Le fond s'ouvre sur la courette: entre les barreaux, on voit l'escalier."""
    pierre = ctx.tons("pierre_claire")
    # Façade: jambages et linteau (la porte, de 1,1 m, est entre les jambages).
    for sgn in (-1, 1):
        x0, x1 = sorted((sgn * 0.55, sgn * 1.5))
        boite(s, x0, x1, 0.0, EDI_HAUT_AVANT - 0.01, -0.2, 0.2, "moellon", pierre[1 + (sgn > 0)], tremble=0.0)
    boite(s, -0.55, 0.55, 2.0, EDI_HAUT_AVANT - 0.01, -0.2, 0.2, "moellon", pierre[0], tremble=0.0, sans="x- x+")
    # Murs latéraux: la pente du toit (0,16 par mètre) est reprise par leur haut. Ils s'arrêtent à la
    # façade (z = -0,2), sans la traverser.
    pente = (EDI_HAUT_ARRIERE - EDI_HAUT_AVANT) / (0.2 - EDI_Z)
    for sgn in (-1, 1):
        x0, x1 = sorted((sgn * 1.25, sgn * 1.5))
        prisme(s, "x", x0, x1, [(EDI_Z, 0.0), (-0.2, 0.0), (-0.2, EDI_HAUT_AVANT + pente * 0.4 - 0.01), (EDI_Z, EDI_HAUT_ARRIERE - 0.01)], "moellon", pierre[2 - (sgn > 0)])
    # Le fond, percé d'une baie nue de 1,3 m dans l'axe de la porte: on passe vers la courette.
    for sgn in (-1, 1):
        x0, x1 = sorted((sgn * 0.65, sgn * 1.25))
        boite(s, x0, x1, 0.0, EDI_HAUT_ARRIERE - 0.01, EDI_Z, EDI_Z + 0.2, "moellon", pierre[0], tremble=0.0)
    boite(s, -0.65, 0.65, 2.1, EDI_HAUT_ARRIERE - 0.01, EDI_Z, EDI_Z + 0.2, "moellon", pierre[0], tremble=0.0, sans="x- x+")
    # Toit: tuiles, une pente, 10 cm de débord devant, dans la largeur de 3 m.
    tuile = ctx.tons("tuile")

    def dessous(z):
        return EDI_HAUT_AVANT + pente * (0.2 - z)

    prisme(s, "x", -1.5, 1.5, [(EDI_Z, dessous(EDI_Z)), (EDI_Z, dessous(EDI_Z) + 0.11), (0.3, dessous(0.3) + 0.11), (0.3, dessous(0.3))], "tuile", tuile[0])
    # Plaque de l'escalier au-dessus de la porte: émail crème, trois marches noires.
    boite(s, -0.24, 0.24, 2.04, 2.27, 0.2, 0.215, "metal", ctx.un("email"), tremble=0.0, sans="")
    for k in range(3):
        boite(s, -0.16 + k * 0.1, -0.06 + k * 0.1, 2.08, 2.12 + k * 0.04, 0.214, 0.222, "metal", ctx.un("noir"), tremble=0.0, sans="y- z-")


def _porte_escalier(s: Atelier, ctx, g, ouvert):
    """Tête de l'escalier de service du tunnel: l'édicule (voir `_edicule`, décalé de EDI_DZ vers +z pour tenir centré) et sa porte à barreaux
    de 1,1 x 2 m, à deux vantaux, poussée à 12 cm de la façade. La chaîne et le cadenas sont derrière les barreaux,
    côté -z (la courette): du belvédère, où l'on bute, on les voit sans les atteindre."""
    with s.groupe(at(0.0, 0.0, EDI_DZ)):
        fer = ctx.un("fer")
        laiton = ctx.un("laiton")
        _edicule(s, ctx)
        z0 = EDI_PORTE_Z
        zc = z0 - 0.05
        # Deux vantaux de 0,54 m: rabattus, ils tiennent dans l'épaisseur de l'édicule.
        for sgn in (-1, 1):
            with s.groupe(at(0.0, 0.0, z0)):
                with _ouvre(s, sgn, 0.547, ouvert, -1, 0.022):
                    _vantail_grille(s, ctx, sgn, 0.54, 0.02, 1.98, 2, pointes=False, fer=fer)
        if not ouvert:
            # La chaîne passe derrière les deux montants du milieu, le cadenas pend entre deux barreaux.
            haut = _cadenas(s, 0.112, 1.12, zc, laiton, fer)
            for c in (-1, 1):
                _chaine(s, [(c * 0.03, 1.32, z0 - 0.012), (c * 0.07, 1.24, zc), haut], fer)
        else:
            # Pendus dans l'embrasure du fond (elle a 10 cm de plus que la porte), côté courette, là
            # où on les a défaits: visibles en montant, hors du passage.
            with s.groupe(at(0.62, 0.0, EDI_Z + 0.12, ry=DEMI_PI)):
                _tige(s, [(0.0, 1.86, 0.035), (0.0, 1.86, -0.01)], 0.012, "metal", fer, pans=3, bouts=(False, True))
                _chaine(s, [(0.0, 1.86, 0.0), (0.03, 1.7, 0.0), (0.0, 1.56, 0.0)], fer)
                _cadenas(s, 0.0, 1.48, 0.0, laiton, fer, ouvert=True, cote=-1)


# ---------------------------------------------------------------------- V11: le portillon du poste
def _pale(s: Atelier, x, y0, y1, z0, z1, couleur):
    prisme(s, "z", z0, z1, [(x - 0.045, y0), (x + 0.045, y0), (x + 0.045, y1 - 0.05), (x, y1), (x - 0.045, y1 - 0.05)], "bois", couleur)


def _portillon_poste(s: Atelier, ctx, g, ouvert):
    """Clôture de pieux du poste (3 m, l'emprise du verrou, à travers le sentier) et son portillon
    de 0,88 m, fermé d'un loquet de fer côté voie (-z): on voit le loquet par-dessus, on ne
    l'atteint pas depuis la descente."""
    bois = ctx.tons("bois_grise")
    clair = ctx.tons("bois_clair")
    for x in (-1.45, -0.5, 0.5, 1.45):
        _poteau(s, x, 0.0, 0.1, 1.15 if abs(x) < 1 else 1.05, "bois", bois[0])
    for sgn in (-1, 1):
        x0, x1 = sorted((sgn * 0.55, sgn * 1.4))
        for y in (0.25, 0.8):
            boite(s, x0, x1, y, y + 0.06, -0.0175, 0.0175, "bois", bois[1], tremble=0.0, sans="y- x- x+")
        for k in range(2):
            x = sgn * (0.8 + k * 0.36)
            _pale(s, x, 0.05, 1.0, 0.0175, 0.04, bois[k % len(bois)])
    with _ouvre(s, -1, 0.445, ouvert, -1, 0.0175):
        L = 0.88
        for y in (0.22, 0.78):
            boite(s, 0.0, L, y, y + 0.06, -0.0175, 0.0175, "bois", clair[1], tremble=0.0, sans="y-")
        for k in range(3):
            _pale(s, 0.15 + k * 0.29, 0.08, 1.02, 0.0175, 0.04, clair[k % len(clair)])
        # Le loquet: une barre de fer derrière (côté voie), qui passe dans le crampon du poteau.
        boite(s, L - 0.22, L + 0.06, 0.79, 0.82, -0.0375, -0.0175, "metal", ctx.un("fer"), tremble=0.0, sans="")
        boite(s, L - 0.2, L - 0.17, 0.82, 0.9, -0.034, -0.02, "metal", ctx.un("fer"), tremble=0.0, sans="")


# ====================================================================== V5: la barrière forestière
def _ecriteau_coupe(s: Atelier, ctx, x, y):
    """Écriteau « Coupe en cours », sans texte: cadre rouge, fond blanc, un arbre qui tombe
    sur sa souche, côté +z (où l'on bute); le dos est blanc. (x, y): milieu du bas."""
    boite(s, x - 0.36, x + 0.36, y, y + 0.5, -0.015, 0.015, "metal", ctx.un("peint_rouge"), tremble=0.0, sans="")
    vert = ctx.un("sauge_sombre")
    brun = ctx.un("bois_sombre")
    a = math.radians(40)
    cx, cy = x - 0.13 + math.sin(a) * 0.09, y + 0.16 + math.cos(a) * 0.09
    tx, ty = x - 0.13 + math.sin(a) * 0.17, y + 0.16 + math.cos(a) * 0.17
    pts = [(-0.08, 0.0), (0.08, 0.0), (0.0, 0.2)]
    c, sn = math.cos(-a), math.sin(-a)
    profil = [(tx + u * c - w * sn, ty + u * sn + w * c) for u, w in pts]
    # Le fond blanc posé sur chaque face du cadre; devant, la souche, le fût penché à 40 degrés
    # et son houppier en triangle posés sur le fond (rien ne traverse la plaque).
    for f in (-1, 1):
        z0, z1 = sorted((f * 0.015, f * 0.02))
        boite(s, x - 0.3, x + 0.3, y + 0.06, y + 0.44, z0, z1, "metal", ctx.un("creme"), tremble=0.0, sans="")
    boite(s, x - 0.17, x - 0.09, y + 0.1, y + 0.16, 0.02, 0.025, "metal", brun, tremble=0.0, sans="z-")
    boite(s, cx - 0.02, cx + 0.02, cy - 0.09, cy + 0.09, 0.02, 0.025, "metal", brun, tremble=0.0, sans="z-", rz=-a)
    prisme(s, "z", 0.02, 0.025, profil, "metal", vert)


def _barriere(s: Atelier, ctx, g, ouvert):
    """Barrière forestière de Basile sur l'emprise du verrou (4 x 1 m): poteau pivot à gauche avec
    son contrepoids, perche de 3,6 m peinte en rouge et blanc posée sur la fourche du poteau de
    droite, l'écriteau « Coupe en cours » pendu au milieu. Ouverte: perche levée (4,4 m), écriteau
    décroché, appuyé au poteau de repos."""
    piquet = ctx.tons("piquet")
    xp, yp = -1.66, 0.95
    _poteau(s, xp, 0.0, 0.22, yp - 0.065, "bois", piquet[0], dessus=ctx.un("bois_coupe"))
    # Poteau de repos et sa fourche (la perche y repose).
    # La perche tourne sur une broche, contre la face +z du poteau pivot (elle et son contrepoids
    # passent à côté du poteau quand on la lève); le poteau de repos est dans son axe.
    zp = 0.11 + 0.002 + 0.06
    xr = 1.85
    _poteau(s, xr, zp, 0.18, yp - 0.065, "bois", piquet[1], dessus=ctx.un("bois_coupe"))
    for sz in (-1, 1):
        z0, z1 = sorted((zp + sz * 0.065, zp + sz * 0.1))
        boite(s, xr - 0.04, xr + 0.04, yp - 0.1, yp + 0.08, z0, z1, "bois", piquet[1], tremble=0.0)
    fer = ctx.un("fer")
    angle = math.radians(76) if ouvert else 0.0
    rouge, blanc = ctx.un("peint_rouge"), ctx.un("creme")
    with s.groupe(at(xp, yp, zp, rz=angle)):
        # Contrepoids (une pierre cerclée) au bout court, puis les bandes de la perche.
        boite(s, -0.32, -0.12, -0.16, 0.1, -0.1, 0.1, "pierre", ctx.un("pierre", 1), tremble=0.0, sans="")
        bandes = 5
        long = xr + 0.09 - xp
        for k in range(bandes):
            u0, u1 = -0.12 + (long + 0.12) * k / bandes, -0.12 + (long + 0.12) * (k + 1) / bandes
            sans = "" if k in (0, bandes - 1) else "x- x+"
            boite(s, u0, u1, -0.06, 0.06, -0.06, 0.06, "bois", rouge if k % 2 else blanc, tremble=0.0, sans=sans)
        if not ouvert:
            # Deux crochets sous la perche, l'écriteau dessous.
            xe = 0.1 - xp
            for dx in (-0.25, 0.25):
                boite(s, xe + dx - 0.01, xe + dx + 0.01, -0.13, -0.055, -0.006, 0.006, "metal", fer, tremble=0.0, sans="")
            _ecriteau_coupe(s, ctx, xe, -0.63)
    if ouvert:
        # L'écriteau décroché, appuyé contre le poteau de repos.
        with s.groupe(at(xr - 0.3, 0.0, zp + 0.09 + 0.1, rx=-0.16)):
            _ecriteau_coupe(s, ctx, 0.0, 0.0)


# ====================================================================== V6: le raidillon raviné
# Pourquoi une tranchée en travers (x) et non une butte: l'orage a creusé le sentier, et la butte de
# terre claire, de la même valeur que le sentier, disparaissait en niveaux de gris (revue 7, N22).
# Une ravine se lit par son fond sombre (terre humide, luminance 0,35 contre 0,72 pour le sentier)
# bordé de deux lèvres de terre rejetée. Le sol du lieu ne se creuse pas sous le modèle: la ravine est
# donc un fond posé à 1,5 cm et deux lèvres de 16 cm, dont les flancs descendent au fond.
RAVIN_X = 1.5
# (z, hauteur, partie): partie = "sol" (lèvre ou bord), "flanc" ou "fond", qui décide de la teinte.
RAVIN_PROFIL = (
    (-0.95, 0.0, "sol"),
    (-0.80, 0.16, "sol"),
    (-0.62, 0.16, "flanc"),
    (-0.50, 0.015, "fond"),
    (0.50, 0.015, "flanc"),
    (0.62, 0.17, "sol"),
    (0.80, 0.17, "sol"),
    (0.95, 0.0, "sol"),
)


def _ravin_creux(s: Atelier, ctx, g, xs):
    """Tronçon de ravine de xs[0] à xs[-1]: un champ de hauteurs (profil ci-dessus par tranche en x).
    Les lèvres s'aplatissent aux bouts (le sentier de 2,2 m est large, la ravine sort de 40 cm de
    chaque côté et finit en pente douce); le fond reste sombre jusqu'au bout. Normales vers le
    haut partout (aucune face verticale): le coeur est loin sous le sol."""
    lèvre = ctx.tons("terre_friche")
    humide = ctx.tons("terre_mouillee")
    v, faces, couleurs = [], [], []
    nz = len(RAVIN_PROFIL)
    for i, x in enumerate(xs):
        p = min(1.0, (RAVIN_X - abs(x)) / 0.4 + 0.15) if abs(x) < RAVIN_X else 0.0
        p = max(0.0, min(1.0, p))
        for j, (z, h, _) in enumerate(RAVIN_PROFIL):
            dz = penche(g + i * 1.3 + j, 0.04) if 0 < j < nz - 1 else 0.0
            haut = h if h <= 0.02 else h * p * entre(0.85, 1.15, g + i * 0.7 + j)
            v.append((x, max(haut, 0.009), z + dz))
    for i in range(len(xs) - 1):
        for j in range(nz - 1):
            a, b, c, d = i * nz + j, (i + 1) * nz + j, (i + 1) * nz + j + 1, i * nz + j + 1
            faces.append((a, b, c, d))
            parties = (RAVIN_PROFIL[j][2], RAVIN_PROFIL[j + 1][2])
            if "fond" in parties and "flanc" in parties or parties == ("fond", "fond"):
                couleurs.append(ton(humide[(i + j) % 3], 0.82))
            elif "flanc" in parties:
                couleurs.append(humide[(i + j) % 3])
            else:
                couleurs.append(lèvre[(i + j) % 3])
    # Bouts coupés net (là où la ravine rencontre les marches): une jupe verticale jusqu'au sol,
    # sinon on voit le dessous de la nappe par le côté.
    for i in (0, len(xs) - 1):
        if abs(xs[i]) < RAVIN_X - 0.01:
            k = len(v)
            v += [(xs[i], 0.0, RAVIN_PROFIL[j][0]) for j in range(nz)]
            for j in range(nz - 1):
                faces.append((i * nz + j, i * nz + j + 1, k + j + 1, k + j))
                couleurs.append(ton(humide[j % 3], 0.9))
    s.morceau(v, faces, "terre", couleurs, coeur=(float(np.mean(xs)), -6.0, 0.0))


def _ravin_ferme(s: Atelier, ctx, g):
    """Le raidillon raviné: une tranchée de 1 m de fond sombre en travers du sentier, sur 3 m, deux
    lèvres de terre claire de chaque côté; des racines à nu pendent du flanc +z (le bas du raidillon,
    où l'on bute) et des cailloux, que l'eau a roulés, gisent au fond."""
    _ravin_creux(s, ctx, g, np.linspace(-RAVIN_X, RAVIN_X, 5))
    racine = ctx.tons("ecorce_chene")
    for k, x in enumerate((-0.9, -0.3, 0.4, 0.95)):
        _tige(s, [(x, 0.1, 0.72), (x + 0.02, 0.1, 0.5), (x + 0.07, 0.03, 0.26)], 0.022, "bois", racine[k % 3], pans=3, bouts=(False, True))
    for k, x in enumerate((-1.0, -0.35, 0.25, 0.8)):
        rr = entre(0.09, 0.15, g + k)
        s.galet(rr, rr * 0.6, rr * 0.9, at(x, 0.012, penche(g + k * 2.0, 0.25), k), "pierre", ctx.un("pierre", k), g + k * 1.7, points=8, pose=0.3)


def _ravin_ouvert(s: Atelier, ctx, g):
    """Trois rondins posés en marches par Basile: la ravine reste de part et d'autre; au milieu,
    trois marches de 7 cm, calées par des piquets, montent d'un bord à l'autre."""
    _ravin_creux(s, ctx, g, np.linspace(-RAVIN_X, -0.9, 2))
    _ravin_creux(s, ctx, g, np.linspace(0.9, RAVIN_X, 2))
    terre = ctx.un("terre_friche", 1)
    ecorce = ctx.tons("ecorce_chene")
    coupe = ctx.tons("bois_coupe")
    piquet = ctx.un("piquet")
    r = 0.075
    for k, (z0, h) in enumerate(((0.62, 0.07), (0.16, 0.14), (-0.3, 0.21))):
        boite(s, -0.85, 0.85, h - 0.07, h, -0.95, z0, "terre", terre, tremble=0.0, dessus=ctx.un("terre_billon_dessus"))
        # Le rondin couché devant la contremarche, sur la marche du dessous; deux piquets devant.
        yb, zb = h - 0.07 + r * 0.85, z0 + r + 0.004
        _bille(s, (-0.8, yb, zb), (0.8, yb, zb), r, ecorce[k % 3], coupe[k % 3])
        for x in (-0.5, 0.5):
            boite(s, x - 0.025, x + 0.025, h - 0.07, h + 0.06, zb + r * 0.8, zb + r * 0.8 + 0.05, "bois", piquet, tremble=0.0)


# ====================================================================== V9: la passerelle des Jardins
PASS_Z = 5.0
PASS_X = 2.0
PASS_H = 0.07
LONGERONS = (-1.9, -0.64, 0.64, 1.9)


def _longerons(s: Atelier, ctx):
    bois = ctx.tons("bois_grise")
    for k, x in enumerate(LONGERONS):
        boite(s, x - 0.1, x + 0.1, 0.0, PASS_H, -PASS_Z, PASS_Z, "bois", bois[k % len(bois)], tremble=0.0)


def _planche(s: Atelier, ctx, z0, z1, k, x0=-PASS_X, x1=PASS_X, ry=0.0):
    tons = ctx.tons("bois_clair")
    boite(s, x0, x1, PASS_H, PASS_H + 0.035, z0, z1, "bois", tons[k % len(tons)], tremble=0.0, ry=ry)


def _passerelle_nue(s: Atelier, ctx, g):
    """La passerelle des Jardins sans tablier: quatre longerons de 10 m d'une rive à l'autre
    (4 m de large, l'emprise du verrou), une planche oubliée à chaque bout et un bout
    de planche de travers: on voit l'eau entre les poutres."""
    _longerons(s, ctx)
    _planche(s, ctx, -PASS_Z, -PASS_Z + 0.38, 0)
    _planche(s, ctx, PASS_Z - 0.38, PASS_Z, 1)
    _planche(s, ctx, -3.3, -2.92, 2, x0=-1.95, x1=-0.5, ry=0.22)


def _passerelle_planchee(s: Atelier, ctx, g):
    """Le tablier refait avec les planches de la ferme: un plancher de 4 x 10 m sur les
    longerons, 22 planches de 0,45 m de trois tons, séparées par un joint sombre de 3 cm (dessin
    du dessus: un seul volume, le paquet des décors est plein)."""
    _longerons(s, ctx)
    tons = ctx.tons("bois_clair")
    joint = ton(ctx.un("bois_sombre"), 0.8)
    n = 22
    pas = 2 * PASS_Z / n
    zs = []
    for k in range(n):
        z0 = -PASS_Z + k * pas
        zs += [(z0, tons[(k + k // 3) % len(tons)])]
        if k < n - 1:
            zs += [(z0 + pas - 0.03, joint)]
    bords = [z for z, _ in zs] + [PASS_Z]
    x0, x1, y0, y1 = -PASS_X, PASS_X, PASS_H, PASS_H + 0.035
    v, faces, couleurs = [], [], []
    for (za, c), zb in zip(zs, bords[1:]):
        k = len(v)
        v += [(x0, y1, za), (x1, y1, za), (x1, y1, zb), (x0, y1, zb)]
        faces.append((k, k + 1, k + 2, k + 3))
        couleurs.append(c)
    k = len(v)
    v += [(x0, y0, -PASS_Z), (x1, y0, -PASS_Z), (x1, y0, PASS_Z), (x0, y0, PASS_Z), (x0, y1, -PASS_Z), (x1, y1, -PASS_Z), (x1, y1, PASS_Z), (x0, y1, PASS_Z)]
    for f in ((0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        faces.append(tuple(k + i for i in f))
        couleurs.append(ton(tons[0], 0.85))
    s.morceau(v, faces, "bois", couleurs, coeur=(0.0, (y0 + y1) / 2, 0.0))


# ====================================================================== N19: le portillon de la berge du moulin
def _portillon_moulin(s: Atelier, ctx, g, ouvert):
    """Portillon de la berge du moulin, entre le mur du moulin et le bout de la haie: deux vantaux de
    planches grises de 0,58 m (ceux du portail de la cour, `_vantail_plein`, d'1,07 m de haut)
    entre deux piliers de moellons de 0,3 m et 1,45 m: 1,8 m de piliers à piliers, flanqués de murets bas jusqu'aux 3 m de l'emprise, contre 4 m pour le portail
    de la cour (le même modèle posé dans 2,4 m de passage faisait traverser la haie, revue 7 N19).
    Même famille de matériaux que `gate-padlocked`: moellon clair, bois gris, fer et laiton. Fermé
    d'une chaîne et d'un cadenas côté +z, d'un vantail à l'autre. Ouvert: chacun rabattu vers -z (la
    cour) contre son pilier, dans l'épaisseur de la case que les murets arrêtent: rien de
    plein ne dépasse là où l'on marche; la chaîne pend à la face +z du pilier de droite."""
    pierre = ctx.tons("pierre_claire")
    fer = ctx.un("fer")
    laiton = ctx.un("laiton")
    xp, cote, h = 0.755, 0.3, 1.45
    charniere = xp - cote / 2 - 0.005
    for sgn in (-1, 1):
        _poteau(s, sgn * xp, 0.0, cote, h, "moellon", pierre[sgn > 0], dessus=ctx.un("pierre_dessus"))
        # Muret de moellons bas (0,9 m) du pilier au bord de l'emprise (3 m): le passage libre
        # d'un mètre à côté du portillon, que la collision bloquait, est fermé.
        x0, x1 = sorted((sgn * (xp + cote / 2), sgn * 1.5))
        boite(s, x0, x1, 0.0, 0.9, -cote / 2, cote / 2, "moellon", pierre[sgn > 0], tremble=0.0, dessus=ctx.un("pierre_dessus"))
    # Les gonds sont au ras de la face +z du pilier: le vantail ouvert (0,58 m) finit à z -0,46.
    zg = 0.12
    for sgn in (-1, 1):
        with s.groupe(at(0.0, 0.0, zg)):
            with _ouvre(s, sgn, charniere, ouvert, -1, 0.025):
                _vantail_plein(s, ctx, sgn, charniere - 0.02, 0.08, 1.15)
        # Le gond: la penture (y 0,87) rejoint le pilier. Fermée, par devant, scellée dans sa face;
        # ouverte, par le bout du vantail, scellée dans le côté du passage.
        x0, x1 = (0.515, 0.625) if ouvert else (charniere - 0.02, 0.66)
        z0, z1 = (zg, zg + 0.01) if ouvert else (0.14, zg + 0.063)
        boite(s, *sorted((sgn * x0, sgn * x1)), 0.87, 0.915, z0, z1, "metal", fer, tremble=0.0)
    face = cote / 2
    if not ouvert:
        # Au joint des deux vantaux: la chaîne va d'un piton à l'autre, le cadenas pend au milieu.
        haut = _cadenas(s, 0.0, 0.8, zg + 0.085, laiton, fer)
        for c in (-1, 1):
            _piton(s, c * 0.12, 1.0, zg + 0.02, fer)
            _chaine(s, [(c * 0.12, 1.0, zg + 0.05), (c * 0.06, 0.93, zg + 0.07), haut], fer)
    else:
        # Pendue à un piton de la face +z du pilier de droite: les vantaux se rabattent derrière.
        _piton(s, xp, 1.0, face - 0.005, fer)
        haut = _cadenas(s, xp, 0.6, face + 0.03, laiton, fer, ouvert=True)
        _chaine(s, [(xp, 1.0, face + 0.025), (xp - 0.01, 0.84, face + 0.02), haut], fer)


# ====================================================================== famille
SORTES = {
    "willow-fallen": (_saule_ferme, _saule_ouvert),
    "brambles-wall": (_ronces_ferme, _ronces_ouvert),
    "ash-trunks-fallen": (_frenes_ferme, _frenes_ouvert),
    "wicket-mill": (lambda s, c, g: _portillon_moulin(s, c, g, False), lambda s, c, g: _portillon_moulin(s, c, g, True)),
    "gate-padlocked": (lambda s, c, g: _portail_moulin(s, c, g, False), lambda s, c, g: _portail_moulin(s, c, g, True)),
    "forest-barrier": (lambda s, c, g: _barriere(s, c, g, False), lambda s, c, g: _barriere(s, c, g, True)),
    "gully-washout": (_ravin_ferme, _ravin_ouvert),
    "cemetery-gate-locked": (lambda s, c, g: _grille_cimetiere(s, c, g, False), lambda s, c, g: _grille_cimetiere(s, c, g, True)),
    "company-gate": (lambda s, c, g: _grille_compagnie(s, c, g, False), lambda s, c, g: _grille_compagnie(s, c, g, True)),
    "footbridge-bare": (_passerelle_nue, _passerelle_planchee),
    "stair-door-chained": (lambda s, c, g: _porte_escalier(s, c, g, False), lambda s, c, g: _porte_escalier(s, c, g, True)),
    "wicket-latched": (lambda s, c, g: _portillon_poste(s, c, g, False), lambda s, c, g: _portillon_poste(s, c, g, True)),
}


def verrou(entree: dict, ctx) -> list[dict]:
    """Un verrou: le modèle fermé (nommé comme le `modele` de chemins.json) et, s'il en a un, son
    état ouvert `<id>-open`. `sorte` choisit la forme (par défaut l'identifiant)."""
    ident = entree["id"]
    sorte = entree.get("sorte", ident)
    if sorte not in SORTES:
        raise SystemExit(f"{ident}: verrou inconnu « {sorte} »")
    ferme, ouvert = SORTES[sorte]
    g = entree["graine"]
    out = []
    etats = {}
    if ouvert is not None and entree.get("ouvert", True):
        s = Atelier(g)
        ouvert(s, ctx, g)
        etats["open"] = f"{ident}-open"
        out.append(_modele(etats["open"], s, etat="open", de=ident, pourquoi=entree.get("pourquoi_ouvert")))
    s = Atelier(g)
    ferme(s, ctx, g)
    out.append(_modele(ident, s, states=etats, variants=[], pourquoi=entree.get("pourquoi")))
    return out


FAMILLES_VERROUS = {"verrou": verrou}
