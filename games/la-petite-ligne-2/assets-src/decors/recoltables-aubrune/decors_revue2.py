"""Modèles de la deuxième revue visuelle (2026-12-04, défauts N3, N5, N7, N14):
banc d'église, hotte et soufflet de forge, arbre de roue et goulotte du moulin, levier d'aiguille,
portillon à deux vantaux. Cahier: `docs/jeux/jeu-1/refonte/revue-visuelle-2-2026-12-04.md`.

Repères: origine au centre de l'emprise, au sol, x vers l'est, +z vers l'avant (rotation 0). La
hotte est murale (dos contre le mur, en z = -0,5). Chaque pièce touche la voisine (joint de 2 mm au
plus) ou s'y enfonce sans la traverser: le contrôle des volumes la juge alors reliée et non percée.

Raisons d'être (cotes):
- banc d'église: 2,0 x 0,75 m au sol, assise à 0,45 m (bord avant à 0,20 m), dossier à 0,95 m,
  planche porte-livres au dos (pour le rang de derrière), agenouilloir de 22 cm devant: huit à
  dix rangs au pas d'un mètre tiennent dans la nef, le rang de devant à 25 cm de l'agenouilloir;
- hotte: 1,5 m de large sur 0,8 m de saillie, bord bas à 1,80 m (on passe dessous sans se baisser),
  tuyau jusqu'à 2,55 m (plafond des pièces à 2,5 m environ): elle couvre un foyer d'un mètre;
- soufflet: pavillon de 0,78 m, levier à 1,28 m (une main, bras tendu); sa buse sort à 0,81 m, la
  hauteur d'une tuyère de foyer;
- arbre de roue: chêne de 34 cm (le moyeu de la roue porte un arbre de 32 cm), axe à 2,20 m du sol
  (au-dessus des têtes, sous le plafond), posé sur un pilier de 30 cm et son coussinet de fer;
- goulotte: auge de 60 cm de large et 34 cm de fond (un tiers de mètre d'eau), 7,1 m du sol pour
  verser au-dessus de la roue (sommet à 7,0 m), sur deux portiques qui enjambent la roue (l'axe de
  la roue et ses piles de pierre sont à 0,6 et 1,05 m du plan médian: les pieds sont à 0,8 m);
- levier d'aiguille: socle de bois de 70 x 40 cm, fût de fonte de 16 cm, bras rouge de 62 cm au-dessus du moyeu
  (poignée à 1,33 m), contrepoids de 23 cm de l'autre côté, cible de 42 cm à 1,46 m;
- portillon: 1,10 m de haut comme la clôture (`fence`), lisses aux mêmes hauteurs que les siennes,
  deux vantaux de 90 cm (passage de 1,8 m entre les poteaux, la brouette passe), lattes espacées.
"""

from __future__ import annotations

import math

from amenagements import barre, boite, prisme
from formes import Atelier, at, ton


def _dalle(s: Atelier, plan, echelle, y0, y1, mat, couleur, centre=(0.0, 0.0), dessus=None):
    """Prisme droit sur un polygone convexe `plan` de points (x, z), réduit de `echelle` autour de
    `centre`, de y0 à y1 (planche, cuir du soufflet)."""
    cx, cz = centre
    pts = [(cx + (x - cx) * echelle, cz + (z - cz) * echelle) for x, z in plan]
    n = len(pts)
    v = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    faces = [tuple(range(n)), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    s.morceau(v, faces, mat, couleur, dessus=dessus)


def _poutre_yz(s: Atelier, a, b, larg, ep, x, mat, couleur):
    """Pièce droite dans le plan (z, y) à x donné, du point a=(z, y) au point b: contrefiche."""
    cz, cy = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    long = math.hypot(b[0] - a[0], b[1] - a[1])
    ang = math.atan2(b[0] - a[0], b[1] - a[1])
    boite(s, x - ep / 2, x + ep / 2, cy - long / 2, cy + long / 2, cz - larg / 2, cz + larg / 2, mat, couleur, tremble=0.0, sans="", rx=ang)


# ---------------------------------------------------------------------- banc d'église
def _banc_eglise(s, ctx):
    bois = ctx.tons("bois_meuble")
    sombre = ctx.un("bois_sombre")
    clair = ctx.tons("bois_clair")
    velours = ctx.un("velours")
    # Deux flancs pleins: le dossier monte à 0,97 m derrière, l'accoudoir descend vers l'avant.
    for sx in (-1, 1):
        x0, x1 = sorted((sx * 0.93, sx * 1.0))
        prisme(s, "x", x0, x1, [(-0.30, 0.0), (0.24, 0.0), (0.24, 0.62), (0.02, 0.86), (-0.30, 0.97)], "bois", sombre, dessus=clair[0])
    # Assise de 4 cm (dessus à 0,45 m, bord avant à 0,20 m), tablier devant, deux appuis dessous.
    boite(s, -0.935, 0.935, 0.41, 0.45, -0.26, 0.20, "bois", bois[0], dessus=clair[1], tremble=0.0)
    boite(s, -0.935, 0.935, 0.30, 0.4085, 0.165, 0.195, "bois", bois[1], tremble=0.0)
    for x in (-0.46, 0.46):
        boite(s, x - 0.025, x + 0.025, 0.0, 0.4085, -0.28, 0.19, "bois", bois[1], tremble=0.0)
    # Dossier: traverse basse, trois panneaux séparés par deux montants, couronnement.
    boite(s, -0.935, 0.935, 0.43, 0.51, -0.31, -0.24, "bois", bois[1], tremble=0.0)
    boite(s, -0.935, 0.935, 0.86, 0.95, -0.33, -0.22, "bois", sombre, dessus=clair[0], tremble=0.0)
    for k, (xa, xb) in enumerate(((-0.93, -0.32), (-0.30, 0.30), (0.32, 0.93))):
        boite(s, xa, xb, 0.50, 0.87, -0.29, -0.25, "bois", bois[(k + 2) % len(bois)], tremble=0.0)
    for x in (-0.31, 0.31):
        boite(s, x - 0.02, x + 0.02, 0.50, 0.87, -0.31, -0.24, "bois", bois[1], tremble=0.0)
    # Porte-livres au dos du dossier: pour qui est assis au rang de derrière.
    boite(s, -0.88, 0.88, 0.60, 0.64, -0.40, -0.295, "bois", bois[0], dessus=clair[2 % len(clair)], tremble=0.0)
    boite(s, -0.88, 0.88, 0.635, 0.69, -0.40, -0.385, "bois", bois[1], tremble=0.0)
    # Agenouilloir: planche basse sur deux cales, coussin de velours.
    for sx in (-1, 1):
        boite(s, sx * 0.80 - 0.03, sx * 0.80 + 0.03, 0.0, 0.101, 0.26, 0.44, "bois", bois[1], tremble=0.0)
    boite(s, -0.88, 0.88, 0.10, 0.14, 0.24, 0.46, "bois", bois[0], dessus=clair[1], tremble=0.0)
    boite(s, -0.78, 0.78, 0.138, 0.17, 0.28, 0.42, "etoffe", velours, tremble=0.0, dessus=ton(velours, 1.1))
    return {"seat": {"height": 0.45, "front": 0.20}}


# ---------------------------------------------------------------------- hotte de forge
def _hotte(s, ctx):
    fer = ctx.tons("fer")
    clair = ctx.un("fer_clair")
    suie = ton(fer[1], 0.55)
    from mobilier import revolution  # import tardif: mobilier.py importe ce module

    # Jupe: caisse de tôle de 15 cm, bord bas à 1,80 m, dessous noirci par la suie.
    xa, xb, za, zb, ya, yb = -0.75, 0.75, -0.5, 0.30, 1.80, 1.95
    s.morceau([(xa, ya, za), (xb, ya, za), (xb, ya, zb), (xa, ya, zb), (xa, yb, za), (xb, yb, za), (xb, yb, zb), (xa, yb, zb)],
              [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "metal", clair, dessous=suie, dessus=ton(clair, 0.9))
    # Manteau: tronc de pyramide qui se rétrécit vers le tuyau, adossé au mur (1 cm de jeu).
    zd = -0.495
    s.morceau([(-0.72, 1.94, zd), (0.72, 1.94, zd), (0.72, 1.94, 0.27), (-0.72, 1.94, 0.27),
               (-0.24, 2.35, zd), (0.24, 2.35, zd), (0.24, 2.35, -0.05), (-0.24, 2.35, -0.05)],
              [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "metal", fer[0], dessus=ton(fer[0], 1.25))
    # Tuyau de tôle jusqu'à 2,55 m, une bague de fer vers le haut.
    with s.groupe(at(0.0, 0.0, -0.27)):
        revolution(s, [(2.30, 0.19), (2.55, 0.19)], 8, "metal", [fer[0], fer[1]], haut=fer[1], bas=fer[0], phase=0.0, cercles=((2.44, 2.49),), cercle_couleur=clair)
    # Deux équerres de fer scellées au mur portent le bord avant.
    for sx in (-1, 1):
        barre(s, (sx * 0.6, 1.55, -0.49), (sx * 0.6, 1.79, 0.22), 0.02, 4, "metal", fer[1], bouts=(True, True))
    return {}


# ---------------------------------------------------------------------- soufflet de forge
def _soufflet(s, ctx):
    bois = ctx.tons("bois_meuble")
    clair = ctx.tons("bois_clair")
    cuir = ctx.un("cuir")
    fer = ctx.tons("fer")
    # Pavillon en poire, la buse vers -x: planches de 4 cm, deux flancs de cuir et un cerceau.
    plan = [(-0.38, -0.07), (0.10, -0.27), (0.40, -0.27), (0.40, 0.27), (0.10, 0.27), (-0.38, 0.07)]
    c = (0.06, 0.0)
    # Bâti: quatre pieds, deux longerons, deux traverses; la planche du bas s'y enfonce de 2 mm.
    for sx, x in ((-1, -0.28), (1, 0.36)):
        for z in (-0.2, 0.2):
            boite(s, x - 0.03, x + 0.03, 0.0, 0.645, z - 0.03, z + 0.03, "bois", bois[1], tremble=0.0)
        boite(s, x - 0.03, x + 0.03, 0.64, 0.70, -0.169, 0.169, "bois", bois[1], tremble=0.0)
    for z in (-0.2, 0.2):
        boite(s, -0.31, 0.39, 0.64, 0.70, z - 0.03, z + 0.03, "bois", bois[0], tremble=0.0)
    _dalle(s, plan, 1.0, 0.698, 0.738, "bois", clair[0], c, dessus=clair[1])
    _dalle(s, plan, 0.93, 0.737, 0.80, "etoffe", cuir, c)
    _dalle(s, plan, 0.96, 0.79, 0.82, "bois", clair[2 % len(clair)], c)
    _dalle(s, plan, 0.93, 0.81, 0.88, "etoffe", ton(cuir, 1.08), c)
    _dalle(s, plan, 1.0, 0.878, 0.918, "bois", clair[0], c, dessus=clair[1])
    # Buse de fer: sort du nez à 0,81 m, la hauteur d'une tuyère.
    s.tube([(-0.34, 0.81, 0.0, 0.04), (-0.5, 0.81, 0.0, 0.035)], 6, "metal", fer[0], bouts=(True, True))
    # Levier: montant derrière le pavillon (côté du cul), bras au-dessus qui court vers la buse, tringle
    # de fer vers la planche du haut, poignée qui pend au bout, au-dessus de la buse.
    boite(s, 0.44, 0.50, 0.0, 1.25, -0.03, 0.03, "bois", bois[1], tremble=0.0, sans="")
    boite(s, -0.48, 0.505, 1.22, 1.28, -0.035, 0.035, "bois", bois[0], dessus=clair[1], tremble=0.0, sans="")
    barre(s, (0.12, 0.915, 0.0), (0.12, 1.225, 0.0), 0.012, 4, "metal", fer[1])
    barre(s, (-0.44, 1.0, 0.0), (-0.44, 1.225, 0.0), 0.018, 5, "bois", bois[2 % len(bois)], bouts=(False, True))
    s.octa(0.035, 0.035, 0.035, at(-0.44, 0.97, 0.0), "bois", bois[2 % len(bois)])
    return {}


# ---------------------------------------------------------------------- arbre de roue
def _arbre_de_roue(s, ctx):
    bois = ctx.tons("bois_meuble")
    fer = ctx.tons("fer")
    from mobilier import revolution  # import tardif

    Y, R = 2.2, 0.17
    # Fût de chêne: de la face intérieure du mur (z = -1) vers la salle, deux frettes de fer.
    with s.groupe(at(0.0, Y, 0.0, rx=math.pi / 2)):
        revolution(s, [(-1.0, R), (0.95, R)], 8, "bois", [bois[0], bois[1], bois[2 % len(bois)], bois[1]], haut=ctx.un("bois_coupe"), bas=ctx.un("bois_coupe", 1),
                   phase=0.0, cercles=((-0.92, -0.84), (0.55, 0.62), (0.87, 0.95)), cercle_couleur=fer[0])
    # Pilier de chêne sur une semelle de pierre, coussinet de fer qui porte l'arbre (2 mm de jeu).
    boite(s, -0.25, 0.25, 0.0, 0.1, 0.05, 0.55, "pierre", ctx.un("pierre"), dessus=ctx.un("pierre_dessus"), tremble=0.0)
    boite(s, -0.15, 0.15, 0.09, 1.97, 0.15, 0.45, "bois", bois[1], tremble=0.0, sans="")
    boite(s, -0.2, 0.2, 1.95, 2.028, 0.05, 0.55, "metal", fer[1], dessus=ctx.un("fer_clair"), tremble=0.0, sans="")
    return {}


# ---------------------------------------------------------------------- goulotte du moulin
def _goulotte(s, ctx):
    bois = ctx.tons("bois_grise")
    sombre = ctx.un("bois_sombre")
    fer = ctx.un("fer")
    X0, X1, YB = -3.0, 2.35, 7.12
    # Auge de 60 cm: fond, deux flancs, de l'eau sur 24 cm, traverses de maintien en haut.
    boite(s, X0, X1, YB, YB + 0.06, -0.30, 0.30, "bois", bois[0], tremble=0.0)
    for sz in (-1, 1):
        za, zb = sorted((sz * 0.26, sz * 0.30))
        boite(s, X0, X1, YB + 0.05, YB + 0.42, za, zb, "bois", bois[1], tremble=0.0)
    boite(s, X0 + 0.04, X1 - 0.02, YB + 0.058, YB + 0.30, -0.262, 0.262, "vitre", ctx.un("eau_sombre"), tremble=0.0, sans="x- x+ z- z+", dessus=ton(ctx.un("eau_sombre"), 1.15))
    for x in (-2.6, -1.2, 0.2, 1.6):
        boite(s, x - 0.05, x + 0.05, YB + 0.40, YB + 0.46, -0.35, 0.35, "bois", bois[2 % len(bois)], tremble=0.0)
    # Deux portiques qui enjambent la roue: pieds à 0,8 m du plan médian, chapeau sous le fond, deux
    # contrefiches en dehors de la roue (la roue et son axe occupent le milieu).
    for x in (-2.6, 2.15):
        for sz in (-1, 1):
            za, zb = sorted((sz * 0.70, sz * 0.90))
            boite(s, x - 0.10, x + 0.10, 0.0, 7.06, za, zb, "bois", sombre, tremble=0.0, sans="", dessus=ctx.un("bois_clair"))
            _poutre_yz(s, (sz * 0.92, 5.4), (sz * 1.18, 7.02), 0.10, 0.14, x, "bois", bois[1])
        boite(s, x - 0.12, x + 0.12, 7.0, 7.125, -1.25, 1.25, "bois", bois[0], dessus=ctx.un("bois_clair"), tremble=0.0, sans="")
    # Deux longerons de pied à pied, de part et d'autre de la roue, pour tenir les portiques.
    for sz in (-1, 1):
        boite(s, -2.6, 2.15, 4.0, 4.12, sz * 0.8 - 0.05, sz * 0.8 + 0.05, "bois", bois[1], tremble=0.0, sans="")
    # Bec de fer qui verse l'eau sur la roue (son bout recourbé vers le bas).
    boite(s, X1 - 0.02, X1 + 0.14, YB - 0.02, YB + 0.03, -0.3, 0.3, "metal", fer, tremble=0.0, sans="")
    return {}


# ---------------------------------------------------------------------- levier d'aiguille
def _levier_aiguille(s, ctx):
    fer = ctx.tons("fer")
    rouge = ctx.un("peint_rouge")
    creme = ctx.un("creme")
    # Socle de chêne sur le ballast, fût de fonte, moyeu en caisson.
    boite(s, -0.35, 0.35, 0.0, 0.14, -0.2, 0.2, "bois", ctx.un("bois_sombre"), dessus=ctx.un("bois_meuble"), tremble=0.0)
    boite(s, -0.08, 0.08, 0.13, 0.77, -0.08, 0.08, "metal", fer[0], tremble=0.0, sans="y-")
    boite(s, -0.09, 0.09, 0.75, 0.89, -0.10, 0.10, "metal", fer[1], dessus=ctx.un("fer_clair"), tremble=0.0, sans="")
    # Bras: poignée en haut à droite (62 cm du moyeu), contrepoids de 18 cm de l'autre côté.
    a = math.radians(35)
    hub = (0.0, 0.82)
    haut = (hub[0] + 0.64 * math.sin(a), hub[1] + 0.64 * math.cos(a))
    bas = (hub[0] - 0.34 * math.sin(a), hub[1] - 0.34 * math.cos(a))
    barre(s, (bas[0], bas[1], 0.12), (haut[0], haut[1], 0.12), 0.032, 5, "metal", rouge)
    s.octa(0.115, 0.115, 0.115, at(hub[0] - 0.37 * math.sin(a), hub[1] - 0.37 * math.cos(a), 0.12), "metal", fer[1])
    s.octa(0.05, 0.05, 0.05, at(hub[0] + 0.66 * math.sin(a), hub[1] + 0.66 * math.cos(a), 0.12), "metal", rouge)
    # Cible: broche qui monte du moyeu, disque rouge de 36 cm, barre blanche en travers.
    barre(s, (0.0, 0.885, 0.0), (0.0, 1.46, 0.0), 0.018, 4, "metal", fer[1], bouts=(False, False))
    s.tube([(0.0, 1.46, -0.025, 0.21), (0.0, 1.46, 0.025, 0.21)], 12, "metal", rouge, bouts=(True, True), coupe=ton(rouge, 1.1))
    boite(s, -0.19, 0.19, 1.43, 1.51, 0.024, 0.036, "metal", creme, tremble=0.0, sans="z-")
    return {}


# ---------------------------------------------------------------------- portillon à deux vantaux
def _vantail(s, ctx, sens, angle):
    """Un vantail de 90 cm, hors poteaux, dans son repère (broche à l'origine, le vantail s'étend
    vers +x pour `sens` = 1, vers -x pour `sens` = -1). Lisses aux hauteurs de celles de la clôture
    (0,30, 0,62 et 0,94 m), lattes espacées devant, écharpe entre les deux."""
    bois = ctx.tons("bois_grise")
    fer = ctx.tons("fer")
    L = 0.905

    def x(a, b):
        return tuple(sorted((sens * a, sens * b)))

    for k, y in enumerate((0.30, 0.62, 0.94)):
        boite(s, *x(0.0, L), y, y + 0.10, -0.0175, 0.0175, "bois", bois[(k + 1) % len(bois)], tremble=0.0)
    # Écharpe: du bas côté charnière au haut côté loquet, entre les lisses et les lattes.
    ax, ay, bx, by = 0.06, 0.36, L - 0.06, 0.99
    cx, cy = sens * (ax + bx) / 2, (ay + by) / 2
    long = math.hypot(bx - ax, by - ay)
    ang = math.atan2(by - ay, sens * (bx - ax))
    boite(s, cx - long / 2, cx + long / 2, cy - 0.025, cy + 0.025, 0.0185, 0.0285, "bois", bois[0], tremble=0.0, sans="", rz=ang)
    # Sept lattes de 6 cm, 6,5 cm d'air entre elles, de 0,2 à 1,0 m.
    n, large = 7, 0.06
    pas = (L - 0.06 - large) / (n - 1)
    for k in range(n):
        xc = 0.03 + large / 2 + k * pas
        boite(s, *x(xc - large / 2, xc + large / 2), 0.2, 1.0, 0.027, 0.0485, "bois", bois[(k + 2) % len(bois)], tremble=0.0, sans="")
    # Deux pentures de fer à la charnière, un loquet côté poteau central.
    for y in (0.36, 0.98 - 0.12):
        boite(s, *x(-0.03, 0.34), y, y + 0.04, 0.0488, 0.0545, "metal", fer[0], tremble=0.0, sans="")
    if sens < 0:
        boite(s, *x(0.02, 0.26), 0.60, 0.635, 0.0488, 0.0585, "metal", fer[1], tremble=0.0, sans="")


def _portillon_double(s, ctx):
    bois = ctx.tons("bois_grise")
    # Deux poteaux de 10 cm, 1,10 m comme la clôture (`fence`), chapeau de bois coupé.
    for sx in (-1, 1):
        boite(s, sx * 0.945 - 0.05, sx * 0.945 + 0.05, 0.0, 1.1, -0.05, 0.05, "bois", bois[0], dessus=ctx.un("bois_coupe"), tremble=0.0)
    # Vantail ouest entrouvert de 24 degrés vers +z (le chemin), vantail est fermé.
    with s.groupe(at(-0.925, 0.0, 0.0685, ry=-math.radians(24))):
        _vantail(s, ctx, 1, 0.0)
    with s.groupe(at(0.925, 0.0, 0.0685)):
        _vantail(s, ctx, -1, 0.0)
    return {}


DECORS_REVUE2 = {
    "banc-eglise": _banc_eglise,
    "hotte-de-forge": _hotte,
    "soufflet-de-forge": _soufflet,
    "arbre-de-roue": _arbre_de_roue,
    "goulotte-du-moulin": _goulotte,
    "levier-d-aiguille": _levier_aiguille,
    "portillon-double": _portillon_double,
}
