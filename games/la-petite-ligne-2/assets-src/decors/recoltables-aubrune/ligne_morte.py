"""La ligne morte et le tunnel d'Aubrune (lot K, constats C32, C33 et C36): la guérite du
cantonnier, le signal carré, les poteaux du télégraphe, la borne kilométrique; dans le tunnel, la
voie, les niches, l'éboulis; dehors, la tête de l'escalier de service.

Même chaîne que le mobilier (numpy seul). Repère d'un meuble: origine au sol, au centre de
l'emprise, façade vers +z.
"""

from __future__ import annotations

import math

from amenagements import barre, boite, colonne, prisme
from formes import at, tirage, ton
from lettres import GLYPHES


def _trace(s, lettre, x, y, z, l, mat, couleur):
    """Une lettre ou un chiffre peint sur une face tournée vers +z; `l`: sa largeur."""
    for a, b, c, d in GLYPHES[lettre]:
        s.morceau([(x + a * l, y + b * l, z), (x + c * l, y + b * l, z), (x + c * l, y + d * l, z), (x + a * l, y + d * l, z)], [(0, 1, 2, 3)], mat, couleur, coeur=(x + l / 2, y, z - 1.0))


# ====================================================================== dehors


def _guerite(s, ctx):
    """Abri de moellons de deux pas de côté, sans porte: la baie prend la moitié de la façade. Une
    étagère sur le mur de droite, près du jour, avec la gamelle et le sifflet; le calendrier dessus.
    La consigne est émaillée, dehors, à gauche de la baie: on la lit sans entrer."""
    p = ctx.tons("pierre")
    x, z, e, h = 1.25, 0.95, 0.22, 2.15
    g, d = -0.25, 0.95  # la baie
    boite(s, -x, x, 0, h + 0.3, -z, -z + e, "moellon", p[0], tremble=0.0)
    # Le pilier de droite est en retrait de 9 cm: le tonneau se loge sous le bec de la gouttière.
    zd = z - 0.09
    for c, f in ((-1, z), (1, zd)):
        a, b = sorted((c * x, c * (x - e)))
        prisme(s, "x", a, b, [(-z + e, 0.0), (f, 0.0), (f, h + (z - f) * 0.16), (-z + e, h + 0.27)], "moellon", p[1])
    boite(s, -x + e, g, 0, h, z - e, z, "moellon", p[0], tremble=0.0)
    boite(s, d, x - e, 0, h, z - e, zd, "moellon", p[0], tremble=0.0)
    boite(s, g - 0.12, d + 0.075, h - 0.2, h, z - e, z + 0.02, "pierre", p[2], tremble=0.0, sans="")
    # Le sol de terre battue, sombre: dedans, le jour n'entre que par la baie.
    boite(s, -x + e, x - e, 0, 0.03, -z + e, z - 0.03, "terre", ctx.un("terre_mouillee"), tremble=0.0)
    # Toit d'une pente, de lauzes: haut au fond, il égoutte devant la voie.
    lauze = ctx.tons("pierre_dalle")
    prisme(s, "x", -x - 0.16, x + 0.16, [(-z + 0.02, h + 0.31), (z + 0.04, h + 0.012), (z + 0.04, h + 0.122), (-z + 0.02, h + 0.42)], "tuile", lauze[1], dessus=lauze[0])
    # La gouttière sous l'égout, et son bec: il tombe dans le tonneau, au coin droit de la façade.
    zinc = ctx.un("zinc")
    boite(s, -x - 0.12, x + 0.12, h - 0.055, h + 0.012, z + 0.0, z + 0.048, "metal", zinc, tremble=0.0, sans="")
    barre(s, (1.1, h - 0.05, z + 0.024), (1.1, 1.02, z + 0.024), 0.022, 6, "metal", zinc)
    boite(s, 1.075, 1.125, 1.5, 1.54, zd - 0.01, z + 0.03, "metal", ton(zinc, 0.8), tremble=0.0, sans="")
    barre(s, (1.1, 1.03, z + 0.012), (1.1, 0.95, z + 0.028), 0.02, 6, "metal", zinc)
    # L'étagère: une planche sur deux tasseaux, contre le mur de droite, dans le jour de la baie.
    bois = ctx.un("bois_grise")
    xe = x - e
    boite(s, xe - 0.26, xe, 0.92, 0.96, -0.35, 0.72, "bois", bois, tremble=0.0, sans="")
    for k in (-0.2, 0.55):
        boite(s, xe - 0.2, xe, 0.84, 0.92, k - 0.025, k + 0.025, "bois", ton(bois, 0.8), tremble=0.0, sans="")
    colonne(s, xe - 0.13, 0.5, 0.96, 1.07, 0.085, 8, "metal", ctx.un("zinc"), r1=0.095, dessus=ctx.un("fond"))
    barre(s, (xe - 0.16, 0.985, 0.2), (xe - 0.08, 0.985, 0.24), 0.02, 6, "metal", ctx.un("laiton"))
    boite(s, xe - 0.015, xe - 0.002, 1.12, 1.46, 0.0, 0.26, "etoffe", ctx.un("papier"), tremble=0.0, sans="")
    boite(s, xe - 0.018, xe - 0.015, 1.36, 1.46, 0.0, 0.26, "etoffe", ctx.un("peint_rouge"), tremble=0.0, sans="")
    # La consigne: une plaque d'émail et ses trois lignes.
    xc = (-x + e + g) / 2 - 0.02
    boite(s, xc - 0.24, xc + 0.24, 1.2, 1.62, z, z + 0.02, "metal", ctx.un("email"), tremble=0.0, sans="")
    for k, l in enumerate((0.19, 0.13, 0.17)):
        y = 1.51 - k * 0.1
        s.morceau([(xc - 0.19, y - 0.018, z + 0.023), (xc - 0.19 + 2 * l, y - 0.018, z + 0.023), (xc - 0.19 + 2 * l, y + 0.018, z + 0.023), (xc - 0.19, y + 0.018, z + 0.023)], [(0, 1, 2, 3)], "metal", ctx.un("nuit"), coeur=(xc, y, z - 1.0))
    # L'herbe au pied, du côté où personne ne passe.
    verts = ctx.tons("mousse")
    for k, (a, b, r) in enumerate(((-1.32, 0.55, 0.12), (-1.32, -0.35, 0.13), (1.32, -0.5, 0.12))):
        s.masse(a, 0.06, b, r, 41 + k * 7, verts[k % len(verts)], mat="mousse", segments=6, rangs=1)
    return {}


def _signal_carre(s, ctx):
    """Signal carré mécanique: mât à treillis, cocarde à damier rouge et blanc mangée de rouille,
    fermée (face au train), sa lanterne éteinte, l'échelle du lampiste derrière."""
    fer, rouille = ctx.tons("fer"), ctx.un("rouille_wagon")
    boite(s, -0.34, 0.34, 0, 0.22, -0.34, 0.34, "pierre", ctx.un("pierre"), tremble=0.004)
    for c in (-1, 1):
        boite(s, c * 0.11 - 0.03, c * 0.11 + 0.03, 0.22, 4.5, -0.03, 0.03, "metal", fer[0], tremble=0.0)
    for k in range(7):
        y = 0.5 + k * 0.55
        c = 1 if k % 2 else -1
        barre(s, (-0.085 * c, y, 0), (0.085 * c, y + 0.5, 0), 0.014, 3, "metal", fer[1], bouts=(False, False))
    # La cocarde: quatre carreaux, un cadre de fer, deux coulures de rouille.
    r, y0, z = 0.46, 3.7, 0.08
    boite(s, -r - 0.03, r + 0.03, y0 - r - 0.03, y0 + r + 0.03, 0.04, z, "metal", rouille, tremble=0.0, sans="")
    rouge, blanc = ton(ctx.un("tampon_rouge"), 0.95), ctx.un("email")
    for i in range(2):
        for j in range(2):
            a, b = -r + i * r, y0 - r + j * r
            s.morceau([(a, b, z + 0.004), (a + r, b, z + 0.004), (a + r, b + r, z + 0.004), (a, b + r, z + 0.004)], [(0, 1, 2, 3)], "metal", rouge if (i + j) % 2 else blanc, coeur=(0, y0, z - 1.0))
    for a, b, l, h in ((-0.42, 3.3, 0.16, 0.34), (0.12, 3.62, 0.1, 0.42), (0.3, 3.22, 0.18, 0.2), (-0.2, 3.98, 0.12, 0.2)):
        s.morceau([(a, b, z + 0.008), (a + l * 0.6, b - 0.04, z + 0.008), (a + l, b + h, z + 0.008), (a + l * 0.1, b + h * 0.9, z + 0.008)], [(0, 1, 2, 3)], "metal", rouille, coeur=(0, y0, z - 1.0))
    # La plaque d'émail, à hauteur d'yeux: ARRÊT ABSOLU, puis deux lignes au crayon, d'une
    # écriture chacune (le 5 des capitales fait le S).
    boite(s, -0.44, 0.44, 1.06, 1.74, 0.03, 0.06, "metal", ctx.un("email"), tremble=0.0, sans="")
    encre, mine = ctx.un("nuit"), ton(ctx.un("fer"), 1.3)
    for k, c in enumerate("ARRET"):
        _trace(s, c, -0.37 + k * 0.156, 1.46, 0.064, 0.118, "metal", encre)
    for k, c in enumerate("AB5OLU"):
        _trace(s, c, -0.36 + k * 0.127, 1.29, 0.064, 0.085, "metal", encre)
    # L'accent, au-dessus du E.
    for a, b in ((0.106, 0.157), (0.208, 0.157)):
        s.morceau([(a, 1.662, 0.064), (b, 1.7, 0.064), (b, 1.722, 0.064), (a, 1.684, 0.064)], [(0, 1, 2, 3)], "metal", encre, coeur=(b, 1.69, -1.0))
    for y, traits in ((1.2, ((-0.32, 0.1), (-0.18, 0.06), (-0.08, 0.24))), (1.11, ((0.06, 0.22),))):
        for a, l in traits:
            s.morceau([(a, y, 0.064), (a + l, y + 0.008, 0.064), (a + l, y + 0.034, 0.064), (a, y + 0.026, 0.064)], [(0, 1, 2, 3)], "metal", mine, coeur=(a, y, -1.0))
    # La lanterne éteinte, à côté du mât, sur sa console.
    boite(s, 0.14, 0.42, 2.86, 2.9, -0.06, 0.06, "metal", fer[1], tremble=0.0, sans="")
    boite(s, 0.2, 0.38, 2.9, 3.1, -0.09, 0.09, "metal", fer[0], tremble=0.0)
    # L'échelle, derrière.
    for c in (-1, 1):
        barre(s, (c * 0.16, 0.0, -0.4), (c * 0.16, 3.2, -0.06), 0.018, 4, "metal", fer[1])
    for k in range(9):
        t = (k + 1) / 10
        barre(s, (-0.15, 3.2 * t, -0.4 + 0.34 * t), (0.15, 3.2 * t, -0.4 + 0.34 * t), 0.013, 3, "metal", fer[1], bouts=(False, False))
    return {}


def _poteau(s, ctx, graine):
    """Poteau du télégraphe, 6 m, un peu penché: une traverse, quatre isolateurs, deux bouts de fil
    cassés qui pendent. La traverse est en travers de la ligne (x)."""
    bois = ctx.tons("bois_grise")
    biais = (tirage(graine) - 0.5) * 0.2
    haut = 6.0
    s.tube([(0, -0.05, 0, 0.13), (biais * 0.5, haut / 2, 0, 0.11), (biais, haut, 0, 0.09)], 7, "bois", bois[0], bouts=(False, True))
    y, x = haut - 0.45, biais * 0.93
    boite(s, x - 0.47, x + 0.47, y - 0.05, y + 0.05, 0.08, 0.16, "bois", bois[1], tremble=0.0, sans="")
    for k in (-0.44, -0.2, 0.2, 0.44):
        colonne(s, x + k, 0.12, y + 0.05, y + 0.17, 0.032, 6, "pierre", ctx.un("email"), r1=0.024)
    fil = ctx.un("fer")
    for k, (l, b) in enumerate(((0.44, 2.3), (-0.2, 1.5))):
        s.tube([(x + l, y + 0.1, 0.165, 0.012), (x + l + 0.05, y - b * 0.5, 0.3, 0.012), (x + l + 0.03, y - b, 0.26, 0.012)], 3, "metal", fil, bouts=(True, True))
    return {}


def _borne_km(s, ctx):
    """Borne kilométrique de pierre blanchie, à tête ronde: un 5 noir."""
    p = ctx.tons("pierre_claire")
    haut = [(0.24 * math.cos(a), 0.62 + 0.18 * math.sin(a)) for a in (math.pi * k / 6 for k in range(7))]
    prisme(s, "z", -0.13, 0.13, [(-0.24, 0.0), (0.24, 0.0)] + haut, "pierre", p[2], dessus=p[1])
    _trace(s, "5", -0.085, 0.34, 0.134, 0.17, "pierre", ctx.un("noir"))
    return {}


def _tete_d_escalier(s, ctx):
    """La sortie de l'escalier de service: une bouche de pierre prise dans le talus, gazonnée
    dessus. On monte par elle: les dernières marches (30 cm de giron) sortent du noir jusqu'au
    seuil, de plus en plus sombres, un nez clair à chacune (rien ne passe sous le sol du lieu, le
    relief le cacherait: elles ne descendent que de 8 cm, le reste se lit à la valeur). De chaque côté, dans l'ouverture, une main
    courante à 90 cm, de niveau comme ce qu'on voit des marches, scellée au piédroit."""
    p = ctx.tons("pierre_claire")
    noir = ctx.un("noir")
    x, z0, z1, e, h = 1.35, -1.25, 1.45, 0.35, 2.05
    for c in (-1, 1):
        a, b = sorted((c * x, c * 0.7))
        boite(s, a, b, 0, h, z1 - e, z1, "moellon", p[0], tremble=0.0)
        a, b = sorted((c * x, c * (x - e)))
        prisme(s, "x", a, b, [(z0, 0.0), (z1 - e, 0.0), (z1 - e, h), (z0, h - 0.75)], "moellon", p[1])
    boite(s, -0.86, 0.86, h - 0.24, h, z1 - e, z1 + 0.03, "pierre", p[2], tremble=0.0, sans="")
    # Le seuil, usé, puis le noir et cinq nez de marche de plus en plus sombres.
    boite(s, -0.698, 0.698, 0, 0.12, z1 - e, z1 - 0.01, "pierre", p[2], tremble=0.0)
    prisme(s, "x", -x + e, x - e, [(0.07, 0.0), (z1 - e, 0.0), (z1 - e, 0.074), (0.07, 0.012)], "terre", noir)
    boite(s, -x + e, x - e, 0, 0.012, z0 + 0.02, 0.07, "terre", noir, tremble=0.0)
    for k in range(5):
        a = z1 - e - 0.03 - k * 0.3
        y = 0.108 - 0.018 * k
        boite(s, -0.98, 0.98, y - 0.03, y, a - 0.24, a, "pierre", ton(p[1], 0.7 - 0.13 * k), tremble=0.0, sans="y- x- x+ z-")
        boite(s, -0.98, 0.98, y, y + 0.006, a - 0.24, a - 0.18, "pierre", ton(p[2], 1.0 - 0.15 * k), tremble=0.0, sans="y- x- x+")
    fer = ctx.un("fer")
    for c in (-1, 1):
        barre(s, (c * 0.62, 0.9, z1 - 0.02), (c * 0.62, 0.9, z0 + 0.2), 0.024, 5, "metal", fer)
        barre(s, (c * 0.62, 0.89, z1 - 0.12), (c * 0.72, 0.8, z1 - 0.12), 0.02, 4, "metal", fer, bouts=(False, False))
        barre(s, (c * 0.62, 0.9, z1 - e - 0.75), (c * 0.62, 0.079, z1 - e - 0.75), 0.02, 4, "metal", fer, bouts=(False, False))
    # Le toit de terre et d'herbe, dans la pente du talus.
    verts = ctx.tons("gazon_berge")
    prisme(s, "x", -x - 0.06, x + 0.06, [(z0 - 0.05, h - 0.74), (z1 + 0.02, h + 0.01), (z1 - 0.06, h + 0.2), (z0 - 0.05, h - 0.5)], "mousse", verts[1], dessus=verts[0])
    for k, (a, b, r) in enumerate(((-0.9, -0.2, 0.3), (0.55, 0.35, 0.24), (0.95, -0.6, 0.28))):
        s.masse(a, h - 0.2 + b * 0.3, b, r, 83 + k * 5, ctx.tons("mousse")[k % 3], mat="mousse", segments=6, rangs=1)
    return {}


def _dallage_de_courette(s, ctx):
    """De la porte de l'édicule (+z) à la bouche de l'escalier (-z): neuf marches de 1,1 m, la largeur
    de la baie, plus sombres vers la bouche, un nez clair au bord bas de chacune. Une seule suite,
    hors du modèle du verrou: quand l'édicule s'efface devant un joueur, elle reste entière."""
    p = ctx.tons("pierre_claire")
    for k in range(9):
        a = 1.2 - k * 0.3
        boite(s, -0.55, 0.55, 0.0, 0.05, a - 0.28, a, "moellon", ton(p[0], 0.78 - 0.052 * k), tremble=0.0, sans="y-")
        boite(s, -0.55, 0.55, 0.05, 0.056, a - 0.28, a - 0.22, "moellon", ton(p[2], 1.08 - 0.06 * k), tremble=0.0, sans="y- x- x+")
    return {}


def _coeur_de_jambage(s, ctx):
    """Le coeur de maçonnerie d'un côté de l'édicule de V10: toute la case qui arrête, le jambage, le
    mur de côté et le fond d'un seul tenant, sans dépasser de l'édicule. Bas (1,2 m): quand l'édicule
    s'efface devant un joueur, il reste ces deux murs et le passage entre eux."""
    boite(s, -0.43, 0.43, 0, 1.2, -0.48, 0.48, "moellon", ctx.tons("pierre_claire")[0], tremble=0.0)
    return {}


def _bouche_de_tunnel(s, ctx):
    """La sortie vue de la galerie: les pieds de l'arc du portail (4,6 m d'ouverture, comme dehors,
    dans une galerie de 5 m), chaulés jusqu'à 1 m pour qu'on les trouve dans le noir, et le seuil de
    pierre claire entre eux. Ils sont pris dans la paroi, qui arrête: 3 cm de saillie, pas plus,
    pour qu'un corps qui la longe ne les traverse pas."""
    p = ctx.tons("pierre_claire")
    boite(s, -2.45, 2.45, 0, 0.025, -0.4, -0.06, "pierre", p[2], tremble=0.0)
    for c in (-1, 1):
        a, b = sorted((c * 2.47, c * 2.5))
        boite(s, a, b, 0, 1.0, -0.5, 0.3, "pierre", ctx.un("email"), tremble=0.0)
        boite(s, a, b, 1.0, 1.25, -0.5, 0.3, "moellon", p[0], tremble=0.0)
    return {}


def _plaque_de_tunnel(s, ctx):
    """Repère à mi-chemin du premier tronçon: une bande de chaux du sol à 1,3 m et la plaque d'émail
    des cheminots, dont la flèche montre la première niche (vers -x, au nord)."""
    boite(s, -0.1, 0.1, 0, 1.4, -0.5, -0.47, "pierre", ctx.un("email"), tremble=0.0)
    boite(s, -0.34, 0.34, 1.0, 1.36, -0.485, -0.45, "metal", ctx.un("email"), tremble=0.0, sans="")
    noir = ctx.un("noir")
    boite(s, -0.08, 0.24, 1.15, 1.21, -0.455, -0.44, "metal", noir, tremble=0.0, sans="z-")
    prisme(s, "z", -0.455, -0.44, [(-0.26, 1.18), (-0.08, 1.07), (-0.08, 1.29)], "metal", noir)
    return {}


def _coeur_de_muret(s, ctx):
    """Le coeur d'un muret du portillon de la berge (0,9 m de haut, 0,3 m d'épaisseur): il tient dedans.
    Il arrête, portillon ouvert ou non: on passe par la baie, pas à travers la pierre."""
    boite(s, -0.35, 0.35, 0, 0.8, -0.1, 0.1, "moellon", ctx.tons("pierre_claire")[0], tremble=0.0)
    return {}


# ====================================================================== sur la Côte


def _pierre_levee(s, ctx):
    """La Pierre Levée: un bloc dressé de 2,6 m, un peu penché, sa pierre de calage au pied."""
    p = ctx.tons("pierre_dalle")
    bas = [(-0.62, -0.3), (0.05, -0.42), (0.6, -0.22), (0.58, 0.24), (0.0, 0.4), (-0.58, 0.26)]
    rangs = ((0.0, 1.0, 0.0), (0.9, 1.04, 0.05), (1.8, 0.82, 0.12), (2.35, 0.56, 0.17), (2.6, 0.22, 0.2))
    n = len(bas)
    v = [(x * k + d, y + 0.07 * tirage(i * 3.1 + j * 7.7), z * k) for j, (y, k, d) in enumerate(rangs) for i, (x, z) in enumerate(bas)]
    v = [(x, 0.0 if y < 0.1 else y, z) for x, y, z in v]
    faces = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(rangs) - 1) for i in range(n)]
    faces.append(tuple(range((len(rangs) - 1) * n, len(rangs) * n)))
    s.morceau(v, faces, "pierre", p[0], coeur=(0.05, 1.2, 0.0), dessus=p[2])
    s.galet(0.3, 0.2, 0.24, at(-0.72, 0.0, 0.52), "pierre", p[1], 5.0, points=11)
    for k, (x, y, z, r) in enumerate(((0.45, 0.04, 0.42, 0.16), (-0.3, 0.04, -0.5, 0.18))):
        s.masse(x, y, z, r, 23 + k * 7, ctx.tons("mousse")[k], mat="mousse", segments=6, rangs=1)
    return {}


def _oratoire(s, ctx):
    """L'oratoire de la source: un petit édicule de pierre à niche, son bassin au pied où l'eau
    sourd, un bouquet laissé là."""
    p = ctx.tons("pierre_claire")
    boite(s, -0.62, 0.62, 0, 0.3, -0.48, 0.1, "pierre", p[1], tremble=0.0)
    boite(s, -0.48, 0.48, 0.3, 0.9, -0.46, 0.0, "moellon", p[0], tremble=0.0, sans="")
    # La niche: deux jambages, le fond sombre, un linteau, le toit à deux pentes.
    for c in (-1, 1):
        a, b = sorted((c * 0.48, c * 0.26))
        boite(s, a, b, 0.9, 1.5, -0.46, 0.0, "pierre", p[0], tremble=0.0, sans="")
    boite(s, -0.26, 0.26, 0.9, 1.5, -0.46, -0.36, "pierre", ctx.un("fond"), tremble=0.0, sans="")
    prisme(s, "z", -0.5, 0.06, [(-0.58, 1.5), (0.58, 1.5), (0.0, 1.98)], "tuile", ctx.un("pierre_dalle"))
    # Le bassin, et l'eau.
    for a, b, c, d in ((-0.6, 0.6, 0.42, 0.48), (-0.6, -0.5, 0.1, 0.42), (0.5, 0.6, 0.1, 0.42)):
        boite(s, a, b, 0, 0.26, c, d, "pierre", p[2], tremble=0.0)
    boite(s, -0.5, 0.5, 0, 0.17, 0.1, 0.42, "vitre", ctx.un("eau_vive"), tremble=0.0)
    # Le bouquet, dans la niche.
    colonne(s, 0.0, -0.18, 0.9, 1.04, 0.05, 6, "terre", ctx.un("terre_cuite_pot"), r1=0.065)
    s.masse(0.0, 1.07, -0.18, 0.11, 31, ctx.un("feuille_dahlia"), mat="mousse", segments=6, rangs=1)
    for k in range(3):
        a = k / 3 * math.tau
        s.octa(0.04, 0.035, 0.04, at(math.cos(a) * 0.05, 1.12, -0.18 + math.sin(a) * 0.05), "mousse", ctx.tons("ombelle")[k % 2])
    return {}


# ====================================================================== dans le tunnel
LONG = 4.0  # un coupon de voie
RAIL = 0.72  # du rail à l'axe, comme dehors


def _voie_de_tunnel(s, ctx):
    """Un coupon de voie de 4 m le long de z, posé sur la dalle: huit traverses à fleur, deux rails
    ternes. On marche dessus: rien ne dépasse 9 cm."""
    bois = ctx.tons("bois_sombre")
    for k in range(8):
        z = -LONG / 2 + 0.25 + k * 0.5
        boite(s, -1.2, 1.2, 0, 0.035, z - 0.11, z + 0.11, "bois", ton(bois[0], 0.62 + 0.08 * (k % 3)), tremble=0.004)
    for c in (-1, 1):
        boite(s, c * RAIL - 0.035, c * RAIL + 0.035, 0.035, 0.09, -LONG / 2, LONG / 2, "metal", ctx.un("rouille_wagon"), tremble=0.0)
    return {}


def _niche(s, ctx, boite_d_emile=False):
    """Une niche de cheminot dans la paroi: l'arc de pierre, le noir du creux, et la lampe de
    mineur au clou. La dernière garde la boîte de la Compagnie."""
    p = ctx.tons("pierre_claire")
    r, pied, z0, z1 = 0.62, 1.1, -0.48, -0.16
    n = 6
    dedans = [(-r, 0.0), (-r, pied)] + [(-r * math.cos(math.pi * k / n), pied + r * math.sin(math.pi * k / n)) for k in range(1, n)] + [(r, pied), (r, 0.0)]
    g = r + 0.2
    dehors = [(-g, 0.0), (-g, pied)] + [(-g * math.cos(math.pi * k / n), pied + g * math.sin(math.pi * k / n)) for k in range(1, n)] + [(g, pied), (g, 0.0)]
    for k in range(len(dedans) - 1):
        q = [dedans[k], dedans[k + 1], dehors[k + 1], dehors[k]]
        prisme(s, "z", z0, z1, q, "pierre", p[k % 3], dessus=p[2])
    prisme(s, "z", z0, z0 + 0.03, dedans, "pierre", ctx.un("fond"))
    fer, laiton = ctx.un("fer"), ctx.un("laiton")
    # La lampe, au clou dans le creux.
    x, y, z = (0.3 if boite_d_emile else 0.0), 1.02, -0.3
    colonne(s, x, z, y, y + 0.07, 0.07, 8, "metal", laiton)
    colonne(s, x, z, y + 0.07, y + 0.2, 0.05, 8, "braise", ctx.un("verre_lampe"))
    colonne(s, x, z, y + 0.2, y + 0.26, 0.065, 8, "metal", laiton, r1=0.03)
    barre(s, (x, y + 0.26, z), (x, y + 0.42, z0 + 0.03), 0.008, 3, "metal", fer)
    # La pierre d'assise, où l'on se range quand le train passe.
    boite(s, -r + 0.002, r - 0.002, 0, 0.4, z0 + 0.03, z1 - 0.02, "pierre", p[1], tremble=0.0, dessus=p[2])
    if boite_d_emile:
        boite(s, -0.42, -0.04, 0.4, 0.6, z0 + 0.06, z1 - 0.05, "metal", ctx.un("tole"), tremble=0.0)
        boite(s, -0.43, -0.03, 0.6, 0.64, z0 + 0.05, z1 - 0.04, "metal", ton(ctx.un("tole"), 1.18), tremble=0.0, sans="")
        boite(s, -0.26, -0.2, 0.54, 0.62, z1 - 0.05, z1 - 0.03, "metal", laiton, tremble=0.0, sans="")
    return {}


def _niche_de_l_escalier(s, ctx, tiree=False):
    """La deuxième niche: le même arc de pierre, percé d'une porte de service (le jeu la pose dans
    le mur). Au-dessus, la plaque d'émail aux trois marches; la lampe pend au jambage. Le verrou est
    de ce côté: une barre de fer dans deux crochets, en travers de l'arc; `tiree`, elle est debout
    contre la paroi et les crochets sont vides."""
    p = ctx.tons("pierre_claire")
    r, pied, z0, z1 = 0.72, 1.12, -0.48, -0.16
    n = 6

    def arc(q):
        return [(-q, 0.0), (-q, pied)] + [(-q * math.cos(math.pi * k / n), pied + q * math.sin(math.pi * k / n)) for k in range(1, n)] + [(q, pied), (q, 0.0)]

    dedans, dehors = arc(r), arc(r + 0.2)
    for k in range(len(dedans) - 1):
        prisme(s, "z", z0, z1, [dedans[k], dedans[k + 1], dehors[k + 1], dehors[k]], "pierre", p[k % 3], dessus=p[2])
    # La plaque, sur la clé de l'arc.
    y = pied + r + 0.02
    boite(s, -0.2, 0.2, y - 0.02, y + 0.17, z1, z1 + 0.02, "metal", ctx.un("email"), tremble=0.0, sans="")
    for k in range(3):
        x0 = -0.14 + k * 0.095
        s.morceau([(x0, y + 0.015, z1 + 0.023), (x0 + 0.085, y + 0.015, z1 + 0.023), (x0 + 0.085, y + 0.05 + k * 0.04, z1 + 0.023), (x0, y + 0.05 + k * 0.04, z1 + 0.023)], [(0, 1, 2, 3)], "metal", ctx.un("nuit"), coeur=(0, y, z1 - 1.0))
    laiton = ctx.un("laiton")
    x, yl, z = -(r + 0.1), 1.0, z1 + 0.09
    barre(s, (x, yl + 0.34, z1), (x, yl + 0.34, z), 0.012, 4, "metal", ctx.un("fer"))
    barre(s, (x, yl + 0.26, z), (x, yl + 0.34, z), 0.008, 3, "metal", ctx.un("fer"))
    colonne(s, x, z, yl, yl + 0.07, 0.07, 8, "metal", laiton)
    colonne(s, x, z, yl + 0.07, yl + 0.2, 0.05, 8, "braise", ctx.un("verre_lampe"))
    colonne(s, x, z, yl + 0.2, yl + 0.26, 0.065, 8, "metal", laiton, r1=0.03)
    fer, rouille = ctx.un("fer"), ctx.un("rouille_wagon")
    # Au fond de l'arc, contre le vantail, dans des crochets scellés aux tableaux: on bute dessus.
    zb, yb = -0.41, 0.8
    for c in (-1, 1):
        a, b = sorted((c * 0.6, c * 0.73))
        boite(s, a, b, yb - 0.085, yb - 0.04, zb - 0.045, zb + 0.07, "metal", fer, tremble=0.0, sans="")
        boite(s, a, b, yb - 0.05, yb + 0.05, zb + 0.045, zb + 0.07, "metal", fer, tremble=0.0, sans="")
    if tiree:
        barre(s, (1.1, 0.0, -0.36), (1.02, 1.42, -0.455), 0.04, 6, "metal", rouille)
    else:
        barre(s, (-0.71, yb, zb), (0.71, yb, zb), 0.042, 6, "metal", rouille)
    return {}


def _eboulis(s, ctx, graine):
    """L'éboulis qui ferme le tunnel (5 x 4 m): des blocs du fond jusqu'à mi-voie. Les rails
    passent dessous; celui de droite brille, comme un rail qui sert."""
    p = ctx.tons("pierre_dalle") + ctx.tons("pierre")
    bois = ctx.un("bois_sombre")
    for k in range(3):
        z = 1.75 - k * 0.5
        boite(s, -1.2, 1.2, 0, 0.035, z - 0.11, z + 0.11, "bois", ton(bois, 0.62), tremble=0.004)
    boite(s, -RAIL - 0.035, -RAIL + 0.035, 0.035, 0.09, 0.2, 2.0, "metal", ctx.un("rouille_wagon"), tremble=0.0)
    boite(s, RAIL - 0.035, RAIL + 0.035, 0.035, 0.09, 0.2, 2.0, "metal", ctx.un("rouille_wagon"), tremble=0.0, dessus=ctx.un("coquille"))
    # Le talus de terre et de gravats, de la voûte au milieu de la voie: les blocs s'y enfoncent.
    pied = [(-1.95, 0.0), (0.75, 0.0), (0.3, 0.32), (-0.6, 1.0), (-1.25, 1.62), (-1.95, 1.62)]
    prisme(s, "x", -2.4, 2.4, pied, "terre", ctx.un("terre_mouillee"), dessus=ctx.un("terre_mouillee_dessus"))
    pente = ((-1.32, 1.4, 5, 0.6), (-0.85, 0.98, 5, 0.66), (-0.2, 0.42, 5, 0.6), (0.36, 0.06, 5, 0.42), (1.02, 0.0, 6, 0.18))
    for i, (z, y, n, r) in enumerate(pente):
        for k in range(n):
            t = graine + i * 13.7 + k * 5.5
            rr = r * (0.8 + 0.36 * tirage(t + 1))
            x = -2.4 + 4.8 * (k + 0.5) / n + (tirage(t) - 0.5) * 0.24
            x = max(-2.45 + rr, min(2.45 - rr, x))
            s.galet(rr, rr * 0.8, rr * 0.9, at(x, y, z + (tirage(t + 3) - 0.5) * 0.16, ry=tirage(t + 4) * 3), "pierre", p[(i + k * 2) % len(p)], t, points=11)
    return {}


LIGNE_MORTE = {
    "pierre-levee": _pierre_levee,
    "oratoire": _oratoire,
    "guerite": _guerite,
    "signal-carre": _signal_carre,
    "poteau-telegraphique": lambda s, ctx: _poteau(s, ctx, 3.0),
    "borne-kilometrique": _borne_km,
    "tete-d-escalier": _tete_d_escalier,
    "voie-de-tunnel": _voie_de_tunnel,
    "niche": _niche,
    "niche-de-la-boite": lambda s, ctx: _niche(s, ctx, True),
    "niche-de-l-escalier": _niche_de_l_escalier,
    "dallage-de-courette": _dallage_de_courette,
    "coeur-de-jambage": _coeur_de_jambage,
    "coeur-de-muret": _coeur_de_muret,
    "bouche-de-tunnel": _bouche_de_tunnel,
    "plaque-de-tunnel": _plaque_de_tunnel,
    "niche-de-l-escalier-ouverte": lambda s, ctx: _niche_de_l_escalier(s, ctx, True),
    "eboulis": lambda s, ctx: _eboulis(s, ctx, 7.0),
}
