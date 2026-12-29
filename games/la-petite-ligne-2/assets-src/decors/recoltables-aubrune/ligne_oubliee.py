"""La ligne oubliée et le cimetière d'Aubrune (lot K, audit du 28 décembre 2026): le wagon où
Jeanne compte les jours, la dalle des Lacombe, les tombes.

Même chaîne que le mobilier (numpy seul). Repère d'un meuble: origine au sol, au centre de
l'emprise, façade vers +z. Le wagon reprend les roues, les essieux et les tampons des trains
(`vehicules.py`): il se pose sur la voie de garage, sa longueur le long de x, sa porte vers +z.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import _cabane_outils, boite, colonne
from lettres import GLYPHES
from formes import at, tirage, ton

PLANCHER = 1.0  # celui des trains (`vehicules.PLANCHER`)

# ====================================================================== wagon
LONG = 2.74  # demi-longueur de la caisse: 6,5 m tampons compris
LARGE = 1.3
MUR = 0.05
HAUT = 2.95
PORTE = (-0.75, 0.75, 2.88)  # ouverture: 1,5 m sur 1,82 m au-dessus du plancher


def _toit(s, couleur):
    """Toit cintré d'un seul morceau fermé, posé sur les murs, 6 cm de débord."""
    z, l = LARGE + 0.06, LONG + 0.06
    profil = [(z, HAUT), (z, HAUT + 0.06), (z * 0.62, HAUT + 0.27), (0.0, HAUT + 0.36), (-z * 0.62, HAUT + 0.27), (-z, HAUT + 0.06), (-z, HAUT)]
    n = len(profil)
    v = [(e * l, y, zz) for e in (-1, 1) for zz, y in profil]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    s.morceau(v, faces, "bardage", couleur, coeur=(0.0, HAUT + 0.12, 0.0))


def _batons(s, ctx, z):
    """Quarante et un bâtons à la craie sur la paroi du fond, par paquets de cinq (quatre debout,
    un en travers), à la hauteur d'une enfant assise sur le plancher."""
    craie = ctx.un("craie")
    for k in range(41):
        paquet, rang = divmod(k, 5)
        x = -0.66 + (paquet % 5) * 0.29
        y = 1.62 - (paquet // 5) * 0.26
        if rang < 4:
            p = [(x + rang * 0.05, y - 0.08), (x + rang * 0.05 + 0.014, y - 0.08), (x + rang * 0.05 + 0.02, y + 0.08), (x + rang * 0.05 + 0.006, y + 0.08)]
        else:
            p = [(x - 0.03, y - 0.05), (x - 0.022, y - 0.064), (x + 0.194, y + 0.05), (x + 0.186, y + 0.064)]
        s.morceau([(a, b, z) for a, b in p], [(0, 1, 2, 3)], "etoffe", craie, coeur=(x, y, z - 1.0))


def _nappe_de_lierre(s, centre, u, v, dehors, ru, rv, graine, couleur, epais=0.05, dos=False):
    """Une nappe de lierre à plat contre une paroi: un contour à lobes, 5 cm d'épaisseur, un peu
    bombée au milieu. `u`, `v`: les deux directions de la paroi; `dehors`: sa normale. `dos`:
    referme l'envers, là où la nappe dépasse de la paroi et se voit de derrière."""
    c, u, v, d = (np.array(a, dtype=float) for a in (centre, u, v, dehors))
    n = 12
    bord = []
    for k in range(n):
        a = k / n * math.tau
        r = (1.0 if k % 2 else 0.74) * (0.88 + 0.24 * tirage(graine * 5.3 + k * 2.9))
        bord.append(c + u * math.cos(a) * ru * r + v * math.sin(a) * rv * r)
    pts = bord + [p + d * epais * 0.6 for p in bord] + [c + d * epais]
    faces = [(k, (k + 1) % n, n + (k + 1) % n, n + k) for k in range(n)] + [(n + k, n + (k + 1) % n, 2 * n) for k in range(n)]
    if dos:
        pts.append(c)
        faces += [(k, (k + 1) % n, 2 * n + 1) for k in range(n)]
    s.morceau([tuple(p) for p in pts], faces, "mousse", couleur, coeur=tuple(c + d * epais * 0.3) if dos else tuple(c - d * 0.4))


def _lierre(s, ctx):
    """Le lierre sort du ballast au coin sud-ouest, monte à plat contre la paroi et déborde sur le
    toit. En mousse: collé au bois, il ne plie pas au vent."""
    verts = ctx.tons("mousse")
    zs, xo = LARGE + 0.006, -LONG - 0.001
    x0 = -LONG
    sud = ((x0 + 0.42, 0.62, 0.4, 0.66), (x0 + 0.62, 1.42, 0.6, 0.62), (x0 + 0.42, 2.2, 0.42, 0.6), (x0 + 1.0, 2.55, 0.52, 0.32))
    for k, (x, y, ru, rv) in enumerate(sud):
        _nappe_de_lierre(s, (x, y, zs + 0.009 * k), (1, 0, 0), (0, 1, 0), (0, 0, 1), ru, rv, 31 + k * 7, verts[k % len(verts)], dos=k == 0)
    ouest = ((1.62, 0.72, 0.5), (2.35, 0.55, 0.52))
    for k, (y, z, r) in enumerate(ouest):
        _nappe_de_lierre(s, (xo - 0.012 * k, y, z), (0, 0, 1), (0, 1, 0), (-1, 0, 0), r, r * 1.1, 67 + k * 7, verts[(k + 1) % len(verts)])
    # Sur le premier pan du toit (il monte de 21 cm sur 52 cm), à plat sur la pente.
    z, m = LARGE + 0.06, 0.62
    pente = np.array((0.0, 0.21, -z * (1 - m)))
    pente /= np.linalg.norm(pente)
    normale = np.array((0.0, -pente[2], pente[1]))
    for k, (x, r) in enumerate(((x0 + 0.5, 0.42), (x0 + 1.15, 0.3))):
        milieu = np.array((x, HAUT + 0.06 + 0.105, z * (1 + m) / 2)) + normale * (0.004 + 0.012 * k)
        _nappe_de_lierre(s, tuple(milieu), (1, 0, 0), tuple(pente), tuple(normale), r, 0.24, 97 + k * 7, verts[(k + 2) % len(verts)])


def _wagon_oublie(s, ctx):
    """Wagon couvert de service, hors d'usage: caisse de planches délavées ouverte au sud par sa
    porte roulante, plancher visible (couverture, trois caramels), quarante et un bâtons au fond."""
    # Importés ici: `vehicules` lit lui-même `mobilier`, qui lit ce module.
    from vehicules import essieux_libres, tampons

    brun = ctx.un("livree_fourgon")
    passe = ton(brun, 1.22)
    dedans = ton(brun, 0.72)
    fer = ctx.tons("fer")
    x0, x1, yh = PORTE
    with s.groupe(at(ry=-math.pi / 2)):
        essieux_libres(s, ctx, 1.6)
        for e in (-1, 1):
            tampons(s, ctx, LONG + 0.025, e, fer[1])
    # Châssis et plancher. Le dessus du plancher est à 1,06 m: d'où la caisse posée dessous.
    boite(s, -LONG, LONG, PLANCHER, PLANCHER + 0.06, -LARGE, LARGE, "bois", ton(brun, 0.9), tremble=0.0, dessus=ctx.un("bois_grise"), sans="")
    y0 = PLANCHER + 0.06
    boite(s, -LONG, LONG, y0, HAUT, -LARGE, -LARGE + MUR, "bardage", passe, tremble=0.0, sans="")
    for e in (-1, 1):
        a, b = sorted((e * LONG, e * (LONG - MUR)))
        boite(s, a, b, y0, HAUT, -LARGE + MUR, LARGE - MUR, "bardage", passe, tremble=0.0, sans="")
    for a, b, c, d in ((-LONG, x0, y0, HAUT), (x1, LONG, y0, HAUT), (x0, x1, yh, HAUT)):
        boite(s, a, b, c, d, LARGE - MUR, LARGE, "bardage", passe, tremble=0.0, sans="")
    _toit(s, ton(ctx.un("toit_train"), 0.92))
    # Montants et écharpes de fer rouillé: ce qui dit « wagon » de loin.
    rouille = ctx.un("rouille_wagon")
    for x in (-LONG + 0.07, -1.5, 2.25, LONG - 0.07):
        boite(s, x - 0.05, x + 0.05, PLANCHER + 0.02, HAUT - 0.02, LARGE, LARGE + 0.03, "metal", rouille, tremble=0.0)
    # La porte roulante, poussée à demi: son rail, sa barre de bas, deux galets.
    d = LARGE + 0.05
    boite(s, -0.85, 2.18, yh + 0.0, yh + 0.05, LARGE, d + 0.05, "metal", rouille, tremble=0.0)
    boite(s, 0.35, 1.95, y0 - 0.02, yh - 0.002, LARGE + 0.035, LARGE + 0.095, "bardage", ton(passe, 0.86), tremble=0.0, sans="")
    for y in (1.35, 2.5):
        boite(s, 0.36, 1.94, y - 0.05, y + 0.05, LARGE + 0.095, LARGE + 0.12, "metal", rouille, tremble=0.0)
    boite(s, 0.44, 0.5, 1.75, 2.05, LARGE + 0.095, LARGE + 0.14, "metal", fer[0], tremble=0.0)
    # Dedans: la paroi et ses bâtons, la couverture pliée, trois caramels au bord.
    s.morceau([(-LONG + 0.06, y0, -LARGE + MUR + 0.004), (LONG - 0.06, y0, -LARGE + MUR + 0.004), (LONG - 0.06, HAUT, -LARGE + MUR + 0.004), (-LONG + 0.06, HAUT, -LARGE + MUR + 0.004)],
              [(0, 1, 2, 3)], "bardage", dedans, coeur=(0, 2, -LARGE - 1.0))
    _batons(s, ctx, -LARGE + MUR + 0.008)
    boite(s, -0.7, -0.1, y0, y0 + 0.09, 0.35, 0.95, "etoffe", ctx.un("etoffes"), tremble=0.004)
    boite(s, -0.66, -0.16, y0 + 0.09, y0 + 0.15, 0.4, 0.9, "etoffe", ctx.un("etoffes", 1), tremble=0.004)
    for k, (x, z) in enumerate(((0.06, 1.02), (0.16, 1.1), (0.02, 1.13))):
        boite(s, x - 0.03, x + 0.03, y0, y0 + 0.03, z - 0.02, z + 0.02, "etoffe", ctx.un("laiton"), tremble=0.0)
    _lierre(s, ctx)
    return {}


# ====================================================================== cimetière


def _plaque(s, y, x0, x1, z0, z1, couleur):
    """Un trait gravé, à plat sur la dalle (3 mm au-dessus: teinte sombre, aucun relief)."""
    s.morceau([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(0, 1, 2, 3)], "pierre", couleur, coeur=((x0 + x1) / 2, y - 1.0, (z0 + z1) / 2))


def _dalle_des_lacombe(s, ctx):
    """Tombe de famille: un socle, une grande dalle grise à plat, un chevet bas. LACOMBE en grandes
    capitales, cinq lignes de prénoms (des blocs: on les devine, la scène les dit), la place nue
    dessous. On lit du pied (+z), depuis l'allée. Un pot de dahlias, à droite du nom."""
    gris = ctx.tons("pierre_dalle")
    grave = ctx.un("grave_dalle")
    boite(s, -0.98, 0.98, 0, 0.14, -1.27, 1.27, "pierre", gris[1], tremble=0.004)
    boite(s, -0.88, 0.88, 0.14, 0.3, -0.98, 1.17, "pierre", gris[0], tremble=0.0, dessus=gris[2])
    # Le chevet: dos au monde, à hauteur de genou, il garde la dalle entière à la vue.
    v = [(-0.88, 0.14), (0.88, 0.14), (0.88, 0.62), (0.5, 0.76), (-0.5, 0.76), (-0.88, 0.62)]
    n = len(v)
    s.morceau([(x, y, z) for z in (-1.2, -1.0) for x, y in v], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], "pierre", gris[0], coeur=(0, 0.45, -1.1), dessus=gris[2])
    y = 0.303
    # LACOMBE: 14 cm de large par lettre, 22 cm de haut.
    pas, l = 0.2, 0.14
    for k, c in enumerate("LACOMBE"):
        x = -0.68 + k * pas
        for a, b, c1, d in GLYPHES[c]:
            _plaque(s, y, x + a * l, x + c1 * l, -0.58 - d * l, -0.58 - b * l, grave)
    # Cinq prénoms: blocs de lettres et de blancs, bien alignés à gauche.
    for ligne, mots in enumerate((7, 6, 8, 5, 7)):
        z = -0.36 + ligne * 0.17
        for k in range(mots):
            x = -0.62 + k * 0.095
            _plaque(s, y, x, x + (0.062 if (k * 3 + ligne) % 4 else 0.04), z - 0.045, z + 0.045, grave)
        # La date, plus petite, à droite: une barre.
        _plaque(s, y, 0.38, 0.6, z - 0.022, z + 0.022, grave)
    # Dahlias frais dans leur pot de terre, posés au coin du chevet.
    x, z = 0.62, 0.92
    colonne(s, x, z, 0.3, 0.44, 0.07, 6, "terre", ctx.un("terre_cuite_pot"), r1=0.1)
    s.masse(x, 0.47, z, 0.15, 11, ctx.un("feuille_dahlia"), mat="mousse", segments=6, rangs=1)
    for k in range(5):
        a = k / 5 * math.tau
        s.octa(0.055, 0.045, 0.055, at(x + math.cos(a) * 0.085, 0.53 + 0.015 * (k % 2), z + math.sin(a) * 0.085), "mousse", ctx.un("dahlia", k))
    return {}


def _tombe(s, ctx, forme):
    """Une tombe simple (1 x 2 m): bordure de pierre, terre et gravier, stèle au chevet (-z), façade
    au pied (+z). Trois formes de stèle, toutes sous la hanche: le regard passe par-dessus."""
    gris = ctx.tons("pierre_dalle")
    clair = ctx.tons("pierre")
    p = gris if forme != "arrondie" else clair
    grave = ctx.un("grave_dalle")
    # Bordure: quatre pierres; le lit de gravier au milieu.
    boite(s, -0.42, 0.42, 0, 0.12, 0.82, 0.92, "pierre", p[1], tremble=0.004)
    for c in (-1, 1):
        a, b = sorted((c * 0.42, c * 0.32))
        boite(s, a, b, 0, 0.12, -0.72, 0.818, "pierre", p[1], tremble=0.004)
    boite(s, -0.318, 0.318, 0, 0.07, -0.72, 0.818, "terre", ctx.un("gravier_tombe"), tremble=0.0)
    boite(s, -0.42, 0.42, 0, 0.18, -0.95, -0.722, "pierre", p[0], tremble=0.004)
    z0, z1 = -0.9, -0.78
    if forme == "croix":
        boite(s, -0.075, 0.075, 0.18, 1.12, z0, z1, "pierre", p[0], tremble=0.0, dessus=p[2])
        for c in (-1, 1):
            a, b = sorted((c * 0.075, c * 0.3))
            boite(s, a, b, 0.72, 0.87, z0, z1, "pierre", p[0], tremble=0.0, dessus=p[2], sans="")
    else:
        if forme == "arrondie":
            haut = [(0.32 * math.cos(a), 0.66 + 0.3 * math.sin(a)) for a in (math.pi * k / 6 for k in range(7))]
            v = [(-0.32, 0.18), (0.32, 0.18)] + haut
        else:
            v = [(-0.3, 0.18), (0.3, 0.18), (0.3, 0.8), (0.0, 0.96), (-0.3, 0.8)]
        n = len(v)
        s.morceau([(x, y, z) for z in (z0, z1) for x, y in v], [tuple(range(n)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], "pierre", p[0], coeur=(0, 0.5, (z0 + z1) / 2), dessus=p[2])
        # Le nom et les dates: trois traits sombres, on ne les lit pas.
        for y, l in ((0.68, 0.19), (0.56, 0.14), (0.46, 0.1)):
            s.morceau([(-l, y - 0.02, z1 + 0.003), (l, y - 0.02, z1 + 0.003), (l, y + 0.02, z1 + 0.003), (-l, y + 0.02, z1 + 0.003)], [(0, 1, 2, 3)], "pierre", grave, coeur=(0, y, z1 - 1.0))
    return {}


def _essieu_perdu(s, ctx):
    """Un essieu de wagon dételé: l'arbre et ses deux roues à boudin, à l'écartement de la voie
    (1,44 m), rouillés. Deux bouts de traverse croisés sous l'arbre le tiennent de biais: la roue de
    gauche est au sol, celle de droite en l'air, à 23 cm (elle tourne si on insiste)."""
    rouille = ctx.un("rouille_wagon")
    clair = ton(rouille, 1.2)
    r, y, biais = 0.36, 0.4, math.radians(10)
    with s.groupe(at(-0.65, 0.0, 0, rz=biais) @ at(0.65, 0.0, 0)):
        s.tube([(-0.6195, y, 0, 0.055), (0.6195, y, 0, 0.055)], 6, "metal", ton(rouille, 0.85), bouts=(False, False))
        for c in (-1, 1):
            # Table de roulement dehors, boudin dedans: un seul fût à deux rayons.
            s.tube([(c * 0.62, y, 0, 0.4), (c * 0.66, y, 0, 0.4), (c * 0.67, y, 0, r), (c * 0.78, y, 0, r)], 12, "metal", rouille, bouts=(True, True), coupe=clair)
            s.tube([(c * 0.7805, y, 0, 0.12), (c * 0.8, y, 0, 0.1)], 8, "metal", ton(rouille, 0.8), bouts=(False, True))
    # Sous l'arbre, en x = 0,3: son dessous y passe à 51 cm.
    bois = [ton(ctx.un("bois_sombre"), t) for t in (0.7, 0.85)]
    boite(s, -0.02, 0.5, 0, 0.26, -0.15, 0.15, "bois", bois[0], tremble=0.004)
    boite(s, 0.17, 0.43, 0.255, 0.515, -0.3, 0.3, "bois", bois[1], tremble=0.004)
    return {}


def _lorry_au_ballast(s, ctx):
    """Un lorry de poseurs abandonné contre son tas de ballast: plateau de planches et quatre petites
    roues, un bout de chargement resté dessus, la plaque de service vissée au coin; le tas de pierres cassées lui monte au flanc."""
    rouille = ctx.un("rouille_wagon")
    pierres, planches = ctx.tons("ballast"), ctx.tons("bois_grise")
    # Le lorry (1,3 m de long, roues à l'écartement de la voie: 1,44 m), à gauche; le plateau à 42 cm.
    for x in (-1.18, -0.42):
        s.tube([(x, 0.16, -0.72, 0.035), (x, 0.16, 0.72, 0.035)], 5, "metal", ton(rouille, 0.8))
        for z in (-0.72, 0.72):
            s.tube([(x, 0.16, z - 0.035, 0.16), (x, 0.16, z + 0.035, 0.16)], 8, "metal", rouille, bouts=(True, True), coupe=ton(rouille, 1.2))
    for z in (-0.5, 0.5):
        boite(s, -1.5, -0.1, 0.2, 0.39, z - 0.05, z + 0.05, "bois", ton(planches[1], 0.8))
    for k in range(4):
        z = -0.8 + k * 0.4
        boite(s, -1.48, -0.12, 0.38, 0.43, z, z + 0.38, "bois", planches[k % len(planches)], tremble=0.004)
    # La plaque de service, à plat sur les planches, au coin libre: on la lit debout devant.
    boite(s, -1.42, -0.98, 0.428, 0.448, 0.46, 0.74, "metal", ctx.un("email"), tremble=0.0, sans="")
    for k, l in enumerate((0.34, 0.24, 0.3)):
        _plaque(s, 0.451, -1.37, -1.37 + l, 0.5 + k * 0.08, 0.535 + k * 0.08, ctx.un("nuit"))
    # Ballast: un cône bas de pierres cassées, sa croûte de cailloux, et quelques-uns restés à bord.
    def tas(x, y, z, r, h, cailloux, graine):
        s.tube([(x, y, z, r), (x, y + h * 0.55, z, r * 0.55), (x, y + h, z, r * 0.12)], 9, "pierre", ton(pierres[1], 0.92), bouts=(False, True), tremble=0.03, coupe=pierres[2])
        for i in range(cailloux):
            a = graine + i * 2.4
            d = r * math.sqrt((i + 0.6) / cailloux) * 0.98
            p = d / r
            haut = h * (0.55 * (1 - p) / 0.45 if p > 0.55 else 0.55 + 0.45 * (0.55 - p) / 0.43)
            g = 0.085 + 0.03 * ((i * 7) % 3) / 2
            s.octa(g, g * 0.8, g, at(x + math.cos(a) * d, y + haut + g * 0.1, z + math.sin(a) * d, a), "pierre", pierres[i % len(pierres)], dessus=pierres[2])

    tas(-0.82, 0.42, 0.0, 0.4, 0.17, 5, 1.3)
    tas(0.55, 0.0, -0.02, 0.95, 0.62, 20, 0.4)
    return {}


def _cabane_des_poseurs(s, ctx):
    """La cabane à outils du jardin, et deux mains à la craie sur sa porte: quatre lignes de mots, en
    haut et en bas, entre les barres."""
    _cabane_outils(s, ctx)
    craie = ctx.un("craie")
    for x, y, mots in ((-0.36, 1.22, (0.12, 0.09, 0.12)), (-0.36, 1.13, (0.1, 0.15)), (0.0, 0.66, (0.11, 0.08)), (0.0, 0.57, (0.18,))):
        for k, l in enumerate(mots):
            b = y + 0.012 * (k % 2)
            s.morceau([(x, b, 0.6235), (x + l, b, 0.6235), (x + l, b + 0.04, 0.6235), (x, b + 0.04, 0.6235)], [(0, 1, 2, 3)], "etoffe", craie, coeur=(x, b, -1.0))
            x += l + 0.035
    return {}


LIGNE_OUBLIEE = {
    "cabane-des-poseurs": _cabane_des_poseurs,
    "lorry-au-ballast": _lorry_au_ballast,
    "essieu-perdu": _essieu_perdu,
    "wagon-oublie": _wagon_oublie,
    "dalle-des-lacombe": _dalle_des_lacombe,
    "tombe-droite": lambda s, ctx: _tombe(s, ctx, "droite"),
    "tombe-arrondie": lambda s, ctx: _tombe(s, ctx, "arrondie"),
    "tombe-croix": lambda s, ctx: _tombe(s, ctx, "croix"),
}
