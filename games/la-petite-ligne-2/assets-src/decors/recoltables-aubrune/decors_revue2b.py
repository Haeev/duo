"""Modèles du lot « revue 2b » (2026-12-04): nénuphars, bois échoué, bêche plantée, arrosoir de zinc.
Cahier: `docs/jeux/jeu-1/refonte/revue-visuelle-2-2026-12-04.md`. Les roseaux et le coursier de ce lot
ont été refaits par `decors_revue3.py` (revue n° 3: branches mortes, auge posée sur l'eau).

Repères: origine au centre de l'emprise, au sol, x vers l'est, +z vers l'avant (rotation 0), comme
`decors_revue2.py`.

Raisons d'être (cotes):
- nénuphars: quatre feuilles de 46 à 55 cm de large et une fleur de 20 cm sur 1 m: posées SUR l'eau,
  donc à plat (3,5 cm de bombé), une entaille radiale à chaque feuille, la fleur au ras de l'eau;
- bois échoué: branche grise de 1,25 m, grosse comme une cuisse d'enfant (14 cm au gros bout), tordue
  par le courant, avec deux ramilles cassées de 15 à 20 cm, et une plus petite de 70 cm couchée à côté: elles
  reposent sur le sol par deux ou trois points seulement, le reste est bombé;
- bêche: 1,10 m (le manche d'une bêche d'adulte arrive à la taille), lame de 19 cm enfoncée
  aux deux tiers (seuls 15 cm de fer dépassent), marche de pied, poignée en D, plantée un peu
  penchée (5 degrés), motte de terre fraîche autour;
- arrosoir: corps de zinc de 25 cm de diamètre sur 26 cm (dix litres), long bec de 40 cm qui
  monte à 40 cm du sol avec sa pomme, anse arrière et anse de transport (haut à 40 cm);
"""

from __future__ import annotations

import math

from amenagements import boite, colonne
from formes import Atelier, at, ton


def _feuille_plate(s: Atelier, cx, cz, r, graine, mat, couleur, envers, entaille, bombe=0.035, pans=10):
    """Feuille ronde posée à plat (nénuphar): éventail de `pans` triangles, une entaille radiale à
    l'angle `entaille`, bord au ras de l'eau, centre bombé de `bombe` m. Visible des deux côtés."""
    v = [(cx, bombe, cz)]
    faces = []
    angles = [entaille + 0.14 + (math.tau - 0.28) * k / pans for k in range(pans + 1)]
    for a in angles:
        v.append((cx + math.cos(a) * r, 0.0, cz + math.sin(a) * r))
    for k in range(pans):
        faces.append((0, k + 1, k + 2))
    s.morceau(v, faces, mat, couleur, coeur=(cx, -0.5, cz), double=True, envers=envers, sol=True)


# ---------------------------------------------------------------------- nénuphars
def _nenuphars_brut(s: Atelier, ctx):
    feuille = ctx.tons("feuille_potager")
    ombelle = ctx.tons("ombelle")
    cœur = ctx.un("bouton_or")
    rose = ctx.un("peint_rose")
    # Quatre feuilles de 55 à 70 cm: elles se touchent presque, l'eau se voit entre elles.
    disques = ((-0.22, -0.2, 0.3, 0.9), (0.26, -0.13, 0.28, 2.6), (-0.16, 0.27, 0.27, 4.1), (0.3, 0.3, 0.25, 5.3))
    for k, (x, z, r, a) in enumerate(disques):
        _feuille_plate(s, x, z, r, k, "feuillage", feuille[k % len(feuille)], ton(feuille[0], 0.8), a)
    # Fleur au ras de l'eau, entre les feuilles: 8 pétales ouverts, coeur d'or.
    fx, fz = 0.02, 0.02
    for k in range(8):
        a = k / 8 * math.tau + 0.2
        s.feuille((fx, 0.012, fz), (math.cos(a), 0.55, math.sin(a)), 0.16, 0.075, "fleur", ombelle[k % 2], envers=ton(rose, 1.0), cambre=0.3, pli=0.004)
    s.octa(0.04, 0.03, 0.04, at(fx, 0.03, fz), "fleur", cœur)
    return {"jitter": {"yaw": True, "scale": [0.95, 1.1]}}


# ---------------------------------------------------------------------- bois échoué
def _branche(s: Atelier, a, b, r0, r1, bombe, vrille, mat, couleur, coupe, pans=6):
    """Branche couchée de `a` à `b` (x, z), du gros bout `r0` au petit bout `r1`: elle serpente
    (`vrille`), se soulève par le milieu (`bombe`), et touche le sol à ses bouts."""
    n = 6
    pts = []
    for i in range(n + 1):
        t = i / n
        x = a[0] + (b[0] - a[0]) * t
        z = a[1] + (b[1] - a[1]) * t
        nx, nz = -(b[1] - a[1]), (b[0] - a[0])
        norm = math.hypot(nx, nz)
        ond = math.sin(t * math.pi * 2.0 + vrille) * 0.1 * (1 - abs(t - 0.5))
        r = r0 + (r1 - r0) * t
        y = r + bombe * math.sin(t * math.pi) ** 2 * 0.5
        pts.append((x + nx / norm * ond, y, z + nz / norm * ond, r))
    s.tube(pts, pans, mat, couleur, bouts=(True, True), coupe=coupe, tors=0.5)
    return pts


def _bois_echoue(s: Atelier, ctx):
    gris = ctx.tons("bois_grise")
    # Gris d'argent, plus sombre que le bois sec du nuancier: il a trempé.
    teinte = ton(gris[1], 0.9)
    coupe = ctx.un("bois_mort")
    # Branche maîtresse en diagonale de la case, gros bout au sud-ouest.
    a, b = (-0.43, 0.41), (0.46, -0.38)
    p = _branche(s, a, b, 0.07, 0.035, 0.05, 0.4, "bois", teinte, coupe)
    dx, dz = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dz)
    dx, dz = dx / n, dz / n
    # Deux ramilles cassées, de 15 à 20 cm: pied dans la branche (enfoncé), elles partent vers le
    # petit bout à 40 degrés, un peu relevées.
    for t, cote, long in ((2, 1, 0.2), (4, -1, 0.15)):
        x, y, z, r = p[t]
        ux = dx * 0.77 + (-dz) * 0.64 * cote
        uz = dz * 0.77 + dx * 0.64 * cote
        s.tube([(x, y + r * 0.3, z, 0.026), (x + ux * long * 0.5, y + 0.05, z + uz * long * 0.5, 0.022), (x + ux * long, y + 0.07, z + uz * long, 0.017)], 4, "bois", teinte, bouts=(False, True), coupe=coupe)
    # Petite branche couchée à côté, plus fine et plus claire.
    _branche(s, (-0.22, 0.46), (0.08, 0.04), 0.04, 0.022, 0.03, 1.9, "bois", ton(gris[0], 0.97), coupe)
    return {"jitter": {"yaw": True, "scale": [0.95, 1.05]}}


# ---------------------------------------------------------------------- bêche plantée
def _beche(s: Atelier, ctx):
    fer = ctx.tons("fer")
    clair = ctx.tons("fer_clair")
    bois = ctx.tons("bois_clair")
    terre = ctx.tons("terre_mouillee")
    # Motte de terre fraîche soulevée autour de la lame.
    s.galet(0.17, 0.05, 0.14, at(0.0, 0.0, 0.02), "terre", terre[0], 11, pose=0.3, dessus=ctx.un("terre_mouillee_dessus"))
    # Tout le reste penché de 5 degrés autour du point de plantage.
    with s.groupe(at(0.0, 0.0, 0.0, rz=-math.radians(5))):
        # Lame: trapèze de 19 cm en haut, 15 en bas, 15 cm hors de terre, 1,4 cm d'épaisseur.
        v = [(-0.075, 0.012, -0.007), (0.075, 0.012, -0.007), (0.095, 0.17, -0.007), (-0.095, 0.17, -0.007),
             (-0.075, 0.012, 0.007), (0.075, 0.012, 0.007), (0.095, 0.17, 0.007), (-0.095, 0.17, 0.007)]
        s.morceau(v, [(0, 1, 2, 3), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], "metal", clair[0], dessus=ton(clair[0], 1.1), garde=False)
        # Marche de pied: un rebord plié vers l'avant en haut de la lame.
        for sx in (-1, 1):
            xa, xb = sorted((sx * 0.048, sx * 0.095))
            boite(s, xa, xb, 0.15, 0.19, 0.0, 0.075, "metal", fer[1], tremble=0.0, dessus=clair[0])
        # Douille qui porte le manche, rivée devant la lame (3 mm dans la tôle).
        colonne(s, 0.0, 0.036, 0.12, 0.3, 0.032, 6, "metal", fer[0], r1=0.03, dessus=fer[1])
        # Manche de frêne: de la douille à la poignée.
        colonne(s, 0.0, 0.036, 0.25, 1.0, 0.024, 6, "bois", bois[0], dessus=bois[1])
        # Poignée en D: traverse basse et arceau, l'arceau finit dans la traverse.
        s.tube([(-0.115, 0.99, 0.036, 0.021), (0.115, 0.99, 0.036, 0.021)], 5, "bois", bois[1], bouts=(True, True))
        s.tube([(-0.108, 0.995, 0.036, 0.017), (-0.125, 1.04, 0.036, 0.017), (-0.07, 1.082, 0.036, 0.017), (0.07, 1.082, 0.036, 0.017), (0.125, 1.04, 0.036, 0.017), (0.108, 0.995, 0.036, 0.017)], 5, "bois", bois[2 % len(bois)], bouts=(True, True))
    return {}


# ---------------------------------------------------------------------- arrosoir de zinc
def _arrosoir_brut(s: Atelier, ctx):
    zinc = ctx.tons("zinc")
    fer = ctx.tons("fer")
    # Corps: fût de zinc de 25 cm sur 26 cm, dessus fermé.
    colonne(s, 0.0, 0.0, 0.0, 0.26, 0.125, 12, "metal", zinc[0], r1=0.118, dessus=zinc[1])
    # Bec: part du bas du ventre (1,2 cm de la paroi enfoncé), monte vers l'avant jusqu'à 40 cm.
    s.tube([(0.0, 0.07, 0.11, 0.032), (0.0, 0.2, 0.3, 0.026), (0.0, 0.4, 0.5, 0.022)], 6, "metal", zinc[0], bouts=(False, False))
    # Pomme: cône évasé au bout du bec, face criblée tournée vers l'avant et le haut.
    s.tube([(0.0, 0.395, 0.495, 0.026), (0.0, 0.42, 0.54, 0.052)], 8, "metal", zinc[1], bouts=(False, True), coupe=fer[1])
    # Anse arrière: boucle de fer plat de 3 cm, du bord du dessus au bas du dos, ses deux pattes
    # prises dans le corps.
    s.tube([(0.0, 0.23, -0.115, 0.016), (0.0, 0.3, -0.19, 0.016), (0.0, 0.2, -0.225, 0.016), (0.0, 0.08, -0.17, 0.016), (0.0, 0.06, -0.12, 0.016)], 5, "metal", fer[0], bouts=(True, True))
    # Anse de transport: arc au-dessus du corps, d'un bord à l'autre (haut à 40 cm).
    s.tube([(-0.112, 0.245, 0.0, 0.016), (-0.1, 0.35, 0.0, 0.016), (0.0, 0.395, 0.0, 0.016), (0.1, 0.35, 0.0, 0.016), (0.112, 0.245, 0.0, 0.016)], 5, "metal", fer[0], bouts=(True, True))
    return {}


# La plaque de nénuphars et le bec de l'arrosoir sont dessinés à leur taille, puis recadrés dans la
# case de 1 m de leur fiche (le contrôle refuse un modèle qui en sort).
def _nenuphars(s: Atelier, ctx):
    with s.groupe(at(echelle=0.91)):
        return _nenuphars_brut(s, ctx)


def _arrosoir(s: Atelier, ctx):
    with s.groupe(at(0.0, 0.0, -0.14)):
        return _arrosoir_brut(s, ctx)


DECORS_REVUE2B = {
    "nenuphars": _nenuphars,
    "bois-echoue": _bois_echoue,
    "beche-plantee": _beche,
    "arrosoir-de-zinc": _arrosoir,
}
