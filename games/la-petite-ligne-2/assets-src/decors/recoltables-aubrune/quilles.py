"""Jeu de quilles de la Halte (2026-12-04): planche, butée, tronc des lots, quilles, boule, trophée.

Repères:
- meubles (`planche-de-quilles`, `butee-de-quilles`, `tronc-des-quilles`, `quille-d-honneur`):
  origine au centre de l'emprise, au sol, x vers l'est, +z vers la façade (rotation 0);
- pièces de jeu (`quille-cheminot`, `quille-chef-de-gare`, `boule-de-buis`): origine au pied
  (point bas de la boule), axe vertical. Le visage et la visière de la quille sont tournés vers
  +x: le lanceur est à l'est de la planche d'Aubrune (elle se joue vers l'ouest).

Raisons d'être:
- la planche est la même que la forme provisoire du rendu: 4 madriers de chêne dans la longueur,
  un joint en travers à 2,8 m de la ligne de lancer, craie à la ligne, deux liteaux qui bordent les
  rigoles d'herbe (de 0,5 à 0,655 m de l'axe); elle s'arrête au bord de son emprise (5 cases), la
  butée reprend les mêmes madriers jusqu'au fond de piste;
- la butée: deux planches clouées sur deux piquets derrière, face à 0,36 m du centre de sa case
  (la quille 9 est au bout de la piste, sa base touche la butée); rien ne monte au-delà de ses
  25 cm, l'ardoise des quilles est sur la case voisine à l'ouest;
- le tronc: boîte à fente cerclée de fer, cadenas devant, à côté du plateau de trois boules;
- la quille: de haut en bas, pantalon, ceinture, veste bleu de chauffe à boutons de laiton, col,
  tête (yeux, moustache) et casquette de cheminot bleu nuit à visière; le chef de gare a le képi
  rouge évasé à galon blanc et ganse de laiton, une double rangée de boutons, 2 cm de plus;
- la quille d'honneur est le chef de gare de Colette sur un socle de chêne, un ruban de laiton au
  col et une plaque de laiton devant.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import boite, prisme
from formes import Atelier, at, ton

# ---------------------------------------------------------------------- mesures
HAUTEUR_CHEMINOT = 0.35
HAUTEUR_CHEF = 0.37
RAYON_BOULE = 0.07
PLANCHE_DESSUS = 0.05
MOITIE_PLANCHE = 0.5
LITEAU_AXE = 0.68
LITEAU_LARGEUR = 0.05
LITEAU_HAUT = 0.07
BUTEE_FACE = -0.36
BUTEE_EPAISSEUR = 0.08
BUTEE_HAUT = 0.25
BUTEE_MOITIE = 0.75
# Madriers: quatre dans la largeur, un joint en travers (x local de la planche).
JOINT_X = -0.7
LIGNE_X = 2.1
BOUT_PLANCHE = 2.3


def _plaque_x(s, x, y0, y1, z0, z1, mat, couleur):
    """Petite plaque posée sur une face tournée vers +x."""
    s.morceau([(x, y0, z0), (x, y0, z1), (x, y1, z1), (x, y1, z0)], [(0, 1, 2, 3)], mat, couleur, coeur=(x - 1.0, (y0 + y1) / 2, (z0 + z1) / 2))


def _plaque_y(s, x0, x1, z0, z1, y, mat, couleur):
    """Plaque à plat tournée vers le haut."""
    s.morceau([(x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1)], [(0, 1, 2, 3)], mat, couleur, coeur=((x0 + x1) / 2, y - 1.0, (z0 + z1) / 2))


def _madriers(s, ctx, x0, x1):
    """Les quatre madriers de chêne de x0 à x1 (le joint en JOINT_X coupe chaque madrier)."""
    teintes = ctx.tons("quille_planche")
    largeur = 2 * MOITIE_PLANCHE / 4
    coupes = [x0] + ([JOINT_X] if x0 < JOINT_X < x1 else []) + [x1]
    for i in range(4):
        z0 = -MOITIE_PLANCHE + i * largeur
        for j in range(len(coupes) - 1):
            a, b = coupes[j], coupes[j + 1]
            # Faces cachées en moins: côtés des madriers voisins, bouts qui se touchent au joint.
            sans = "y-"
            if i > 0:
                sans += "z-"
            if i < 3:
                sans += "z+"
            if j > 0 and coupes[j] == JOINT_X:
                sans += "x-"
            if j < len(coupes) - 2 and coupes[j + 1] == JOINT_X:
                sans += "x+"
            boite(s, a, b, 0.0, PLANCHE_DESSUS, z0, z0 + largeur, "bois", teintes[(i + j) % len(teintes)], tremble=0.0, sans=sans, dessus=ton(teintes[(i + j) % len(teintes)], 1.05))


def _liteaux(s, ctx, x0, x1):
    sombre = ctx.un("bois_sombre")
    for cote in (-1, 1):
        z = cote * LITEAU_AXE
        boite(s, x0, x1, 0.0, LITEAU_HAUT, z - LITEAU_LARGEUR / 2, z + LITEAU_LARGEUR / 2, "bois", sombre, tremble=0.0, dessus=ton(sombre, 1.18))


def _planche(s, ctx):
    """Planche de 4,8 m dans son emprise de 5 cases (x de -2,5 à 2,3), ligne de lancer à la craie."""
    _madriers(s, ctx, -2.5, BOUT_PLANCHE)
    _liteaux(s, ctx, -2.5, BOUT_PLANCHE)
    h = PLANCHE_DESSUS + 0.0015
    craie = ctx.un("craie")
    _plaque_y(s, LIGNE_X - 0.025, LIGNE_X + 0.025, -MOITIE_PLANCHE, MOITIE_PLANCHE, h, "bois", craie)
    # Joint en travers: un trait sombre, la planche est en deux longueurs.
    _plaque_y(s, JOINT_X - 0.008, JOINT_X + 0.008, -MOITIE_PLANCHE, MOITIE_PLANCHE, h, "bois", ctx.un("fond"))
    # Usure des pas du lanceur: une plaque plus claire juste derrière la ligne.
    _plaque_y(s, LIGNE_X + 0.07, LIGNE_X + 0.2, -0.18, 0.18, h, "bois", ton(ctx.tons("quille_planche")[1], 1.12))


def _butee(s, ctx):
    """Fond de piste (case de 1 x 2 m): madriers jusqu'à la butée, deux planches sur deux piquets."""
    _madriers(s, ctx, BUTEE_FACE, 0.5)
    _liteaux(s, ctx, BUTEE_FACE, 0.5)
    sombre = ctx.un("bois_sombre")
    clair = ctx.un("bois_meuble", 1)
    x0, x1 = BUTEE_FACE - BUTEE_EPAISSEUR, BUTEE_FACE
    # Deux planches l'une sur l'autre, un jour de 1 cm entre elles (on le voit de la ligne).
    haut_planche = (BUTEE_HAUT - 0.01) / 2
    for y in (0.0, haut_planche + 0.01):
        boite(s, x0, x1, y, y + haut_planche, -BUTEE_MOITIE, BUTEE_MOITIE, "bois", sombre, tremble=0.0, dessus=ton(sombre, 1.2))
    # Piquets derrière, plus hauts que la butée, enfoncés dans la terre.
    for cote in (-1, 1):
        z = cote * (BUTEE_MOITIE - 0.07)
        boite(s, x0 - 0.06, x0, 0.0, BUTEE_HAUT + 0.08, z - 0.03, z + 0.03, "bois", clair, tremble=0.0, dessus=ton(clair, 1.25))


def _boule(s, ctx, pans=12, segments=8):
    """Boule de buis (rayon 7 cm, origine au point bas): deux hémisphères de tons voisins, qui font
    lire le roulement, et un joint plus sombre entre les deux."""
    clair, miel = ctx.un("buis", 0), ctx.un("buis", 1)
    R = RAYON_BOULE

    def anneau(k):
        t = math.pi * k / segments
        return (0.0, R * (1 - math.cos(t)), 0.0, R * math.sin(t))

    moitie = segments // 2
    s.tube([anneau(k) for k in range(0, moitie + 1)], pans, "bois", miel, tremble=0.0)
    s.tube([anneau(k) for k in range(moitie, segments + 1)], pans, "bois", clair, tremble=0.0)


def boite_a_fente(s, ctx, x=0.0):
    """Une boîte de 0,15 x 0,2 m, 0,17 m de haut, centrée en `x`: fente dans le couvercle, deux
    cerclages, cadenas devant. Celle du jeu de quilles, et le tronc seul des repères communs."""
    fer = ctx.un("fer")
    boite(s, x - 0.075, x + 0.075, 0.0, 0.17, -0.1, 0.1, "bois", ctx.un("bois_meuble"), tremble=0.0, dessus=ctx.un("bois_clair", 1))
    for x0, x1 in ((x - 0.055, x - 0.04), (x + 0.04, x + 0.055)):
        boite(s, x0, x1, 0.0, 0.1715, -0.1015, 0.1015, "metal", fer, tremble=0.0, dessus=fer)
    _plaque_y(s, x - 0.03, x + 0.03, -0.007, 0.007, 0.1722, "metal", ctx.un("noir"))
    s.morceau([(x - 0.012, 0.075, 0.1006), (x + 0.012, 0.075, 0.1006), (x + 0.012, 0.045, 0.1006), (x - 0.012, 0.045, 0.1006)], [(0, 1, 2, 3)], "metal", ctx.un("laiton"), coeur=(x, 0.06, 0.0))


def _tronc(s, ctx):
    """Tronc à fente et plateau à trois boules (0,45 x 0,3 m): la boîte à l'ouest, le plateau à
    l'est, les trois boules en triangle dans le plateau."""
    sombre = ctx.un("bois_sombre")
    boite_a_fente(s, ctx, -0.15)
    # Plateau 0,29 x 0,3 m à rebord bas, les boules par-dessus.
    boite(s, -0.065, 0.225, 0.0, 0.02, -0.15, 0.15, "bois", sombre, tremble=0.0, dessus=ton(sombre, 1.12))
    for x0, x1, z0, z1 in ((-0.065, 0.225, -0.15, -0.14), (-0.065, 0.225, 0.14, 0.15), (-0.065, -0.055, -0.14, 0.14), (0.215, 0.225, -0.14, 0.14)):
        boite(s, x0, x1, 0.02, 0.035, z0, z1, "bois", sombre, tremble=0.0, dessus=ton(sombre, 1.2), sans="y-")
    for x, z in ((0.006, -0.078), (0.146, -0.078), (0.076, 0.043)):
        with s.groupe(at(x, 0.02, z)):
            _boule(s, ctx, pans=8, segments=6)


# ---------------------------------------------------------------------- la quille
# Profils (y, rayon). Le modèle est dessiné à 0,318 m puis étiré à sa hauteur: `K` vaut 1,1 pour
# le cheminot et le chef (le chef a un képi plus haut, d'où ses 2 cm de plus).
NOMINAL = 0.318
VESTE = [(0.100, 0.0445), (0.140, 0.0455), (0.190, 0.0400), (0.215, 0.0290)]
APOTHEME = math.cos(math.pi / 10)


def _rayon_veste(y):
    for (y0, r0), (y1, r1) in zip(VESTE, VESTE[1:]):
        if y0 <= y <= y1:
            return r0 + (r1 - r0) * (y - y0) / (y1 - y0)
    return VESTE[-1][1]


def _quille(s, ctx, chef: bool, ruban: bool = False):
    pans = 10
    haut = HAUTEUR_CHEF if chef else HAUTEUR_CHEMINOT
    k = HAUTEUR_CHEMINOT / NOMINAL
    veste, pantalon, chemise = ctx.un("quille_veste"), ctx.un("quille_pantalon"), ctx.un("quille_chemise")
    peau, poil, cuir = ctx.un("quille_peau"), ctx.un("quille_poil"), ctx.un("quille_cuir")
    laiton = ctx.un("laiton")
    coiffe = ctx.un("quille_kepi") if chef else ctx.un("quille_casquette")
    with s.groupe(at(echelle=(1.0, k, 1.0))):
        s.tube([(0, 0.0, 0, 0.029), (0, 0.015, 0, 0.033), (0, 0.085, 0, 0.041)], pans, "bois", pantalon, tremble=0.0)
        # Ceinture: cuir pour le cheminot, écharpe de chef de gare rouge pour le chef.
        s.tube([(0, 0.085, 0, 0.0425), (0, 0.100, 0, 0.0445)], pans, "etoffe" if chef else "bois", ctx.un("quille_kepi") if chef else cuir, tremble=0.0)
        s.tube([(0, y, 0, r) for y, r in VESTE], pans, "etoffe", veste, tremble=0.0)
        # Col blanc du cheminot, cravate rouge du chef de gare (elle se lit de loin).
        s.tube([(0, 0.215, 0, 0.030), (0, 0.232, 0, 0.024)], pans, "etoffe", ctx.un("quille_kepi") if chef else chemise, tremble=0.0)
        tete = [(0.228, 0.020), (0.238, 0.029), (0.262, 0.033), (0.284, 0.030), (0.292, 0.024)]
        s.tube([(0, y, 0, r) for y, r in tete], pans, "bois", peau, tremble=0.0)
        # Visage: yeux et moustache, sur la face plate tournée vers +x.
        face = 0.033 * APOTHEME
        for z in (-0.0055, 0.0055):
            _plaque_x(s, face + 0.0006, 0.2625, 0.2685, z - 0.0022, z + 0.0022, "bois", ctx.un("noir"))
        boite(s, face - 0.002, face + 0.0055, 0.2455, 0.2535, -0.0095, 0.0095, "bois", poil, tremble=0.0, sans="y-x-")
        # Boutons de laiton: une rangée (deux boutons) au cheminot, deux rangées au chef.
        colonnes = (-0.008, 0.008) if chef else (0.0,)
        for z in colonnes:
            for y in ((0.125, 0.15, 0.175) if chef else (0.13, 0.165)):
                x = _rayon_veste(y) * APOTHEME + 0.0006
                _plaque_x(s, x, y - 0.004, y + 0.004, z - 0.004, z + 0.004, "metal", laiton)
        # Boucle de ceinture.
        _plaque_x(s, 0.0445 * APOTHEME + 0.0006, 0.088, 0.098, -0.006, 0.006, "metal", laiton)
        if chef:
            # Képi: galon blanc, calotte évasée rouge, ganse de laiton, petite visière.
            s.tube([(0, 0.283, 0, 0.0345), (0, 0.299, 0, 0.0355)], pans, "etoffe", ctx.un("quille_galon"), tremble=0.0)
            s.tube([(0, 0.299, 0, 0.0355), (0, 0.322, 0, 0.0465), (0, 0.337, 0, 0.0485)], pans, "etoffe", coiffe, bouts=(False, True), dessus=ton(coiffe, 1.12), tremble=0.0)
            s.tube([(0, 0.3205, 0, 0.0466), (0, 0.3255, 0, 0.0471)], pans, "metal", laiton, tremble=0.0)
            prisme(s, "z", -0.02, 0.02, [(0.030, 0.296), (0.058, 0.291), (0.058, 0.288), (0.030, 0.291)], "bois", cuir, dessus=ton(cuir, 1.3))
            _plaque_x(s, 0.0372 * APOTHEME + 0.003, 0.303, 0.314, -0.006, 0.006, "metal", laiton)
        else:
            # Casquette de cheminot: bandeau bleu nuit, dessus plat, visière, écusson de laiton.
            s.tube([(0, 0.283, 0, 0.0345), (0, 0.299, 0, 0.0355), (0, 0.318, 0, 0.0335)], pans, "etoffe", coiffe, bouts=(False, True), dessus=ton(coiffe, 1.25), tremble=0.0)
            prisme(s, "z", -0.022, 0.022, [(0.030, 0.294), (0.062, 0.287), (0.062, 0.284), (0.030, 0.289)], "bois", cuir, dessus=ton(cuir, 1.3))
            _plaque_x(s, 0.0355 * APOTHEME + 0.0006, 0.296, 0.308, -0.0055, 0.0055, "metal", laiton)
        if ruban:
            # Ruban de laiton noué au col, rosette devant, deux pans qui retombent sur la veste.
            ruban_c = ctx.un("peint_jaune", 1)
            s.tube([(0, 0.198, 0, 0.0368), (0, 0.212, 0, 0.0318)], pans, "etoffe", ruban_c, tremble=0.0)
            rosette = 0.0368 * APOTHEME + 0.0004
            _plaque_x(s, rosette + 0.001, 0.2, 0.213, -0.008, 0.008, "etoffe", ton(ruban_c, 1.1))
            for z0, z1, dz in ((-0.011, -0.002, -0.004), (0.002, 0.011, 0.004)):
                haut_y, bas_y = 0.2, 0.135
                pts = []
                for y, zz0, zz1 in ((haut_y, z0, z1), (bas_y, z0 + dz, z1 + dz)):
                    pts.append((_rayon_veste(y) * APOTHEME + 0.0016, y, zz0))
                    pts.append((_rayon_veste(y) * APOTHEME + 0.0016, y, zz1))
                s.morceau([pts[0], pts[1], pts[3], pts[2]], [(0, 1, 2, 3)], "etoffe", ruban_c, coeur=(-1.0, 0.17, 0.0))
    return haut


def _quille_cheminot(s, ctx):
    _quille(s, ctx, False)


def _quille_chef(s, ctx):
    _quille(s, ctx, True)


def _honneur(s, ctx):
    """Quille d'honneur (0,3 x 0,2 m): le chef de gare, ruban au col, sur un socle de chêne à deux
    degrés, plaque de laiton devant (+z)."""
    clair = ctx.un("bois_clair", 1)
    bois = ctx.un("bois_meuble")
    sombre = ctx.un("bois_sombre")
    boite(s, -0.15, 0.15, 0.0, 0.03, -0.1, 0.1, "bois", sombre, tremble=0.0, dessus=ton(sombre, 1.2))
    boite(s, -0.12, 0.12, 0.03, 0.055, -0.075, 0.075, "bois", bois, tremble=0.0, dessus=clair)
    s.morceau([(-0.05, 0.007, 0.1002), (0.05, 0.007, 0.1002), (0.05, 0.023, 0.1002), (-0.05, 0.023, 0.1002)], [(0, 1, 2, 3)], "metal", ctx.un("laiton"), coeur=(0, 0.015, 0.0))
    with s.groupe(at(0.0, 0.055, 0.0, ry=0.0)):
        _quille(s, ctx, True, ruban=True)


QUILLES = {
    "planche-de-quilles": _planche,
    "butee-de-quilles": _butee,
    "tronc-des-quilles": _tronc,
    "quille-cheminot": _quille_cheminot,
    "quille-chef-de-gare": _quille_chef,
    "boule-de-buis": lambda s, ctx: _boule(s, ctx),
    "quille-d-honneur": _honneur,
}
