"""Ports des cultures du potager, à côté de « rosette » et « tuteur » (`familles.py`).

Un port dessine UN plant posé en (x, z) sur le dessus d'un billon, au stade voulu:
- `fanes` (carotte): touffe de fanes fines et dressées, l'épaule orange sort de terre à maturité;
- `eventail` (poireau): feuilles plates en éventail dans un seul plan, fût blanc à maturité;
- `touffe` (pomme de terre): butte de feuillage, fleurs avant la maturité, fanes jaunies et
  tubercules à fleur de terre quand on peut arracher;
- `fleur` (les douze fleurs des collections): levée, feuillage, bouton coloré, puis la fleur
  ouverte, dont la `forme` fixe la silhouette vue de haut (étoile, marguerite, capitule...).

Lisibilité à 18 m de vue (76 points par mètre): une tête de fleur fait au moins 4 cm de rayon,
posée au sommet et un peu tournée vers le sud (+z), d'où regarde la caméra. Les teintes d'une
fleur sont celles de sa fiche des collections (`collections-aubrune-assets.md`).
"""

from __future__ import annotations

import math

import numpy as np

from familles import SOL_PLANT
from formes import Atelier, at, entre, penche, tirage, ton


def _cotyledons(s: Atelier, ctx, x, z, graine, tons, y=SOL_PLANT, longueur=0.055):
    """La levée: deux cotylédons ronds à plat, comme au potager."""
    for k in range(2):
        a = graine + k * math.pi
        s.feuille((x, y + 0.012, z), (math.cos(a), 0.25, math.sin(a)), longueur, longueur * 0.9, "tige", tons[2 % len(tons)], envers=ton(tons[0], 0.75), cambre=0.2)


def _disque(s: Atelier, x, y, z, rayons, couleurs, envers, graine, incline=0.3, creux=0.0, cap=None, mat="fleur", matrice=None):
    """Corolle plate vue de haut: un éventail de faces autour du coeur. `rayons`: un rayon par
    pointe (alterner long et court fait une étoile); `couleurs`: une par face (pensée bicolore).
    Inclinée de `incline` vers le sud (+z) pour se montrer à la caméra. Rend sa matrice, que le
    coeur, les fils ou un second disque reprennent pour rester collés à la corolle."""
    n = len(rayons)
    a0 = tirage(graine) * math.tau if cap is None else cap
    pts = [(0, -0.004, 0)] + [(math.cos(a0 + k / n * math.tau) * r, creux * (r / max(rayons)), math.sin(a0 + k / n * math.tau) * r) for k, r in enumerate(rayons)]
    faces = [(0, k + 1, (k + 1) % n + 1) for k in range(n)]
    m = matrice if matrice is not None else at(x, y, z, 0, incline + penche(graine, 0.12), penche(graine + 1, 0.15))
    s.morceau(pts, faces, mat, couleurs, m, coeur=(0, -1, 0), double=True, envers=envers)
    return m


def _coeur(s: Atelier, rx, ry, rz, matrice, mat, couleur):
    """Coeur de fleur: une pyramide à quatre pans (le dessous est dans la corolle)."""
    s.morceau([(rx, 0, 0), (0, 0, rz), (-rx, 0, 0), (0, 0, -rz), (0, ry, 0)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)], mat, couleur, matrice, coeur=(0, -ry, 0))


def _sur_ligne(pts, t):
    """Point à la fraction `t` (0 à 1) de la longueur d'une ligne brisée de points (x, y, z)."""
    longueurs = [math.dist(pts[i][:3], pts[i + 1][:3]) for i in range(len(pts) - 1)]
    reste = t * sum(longueurs)
    for i, l in enumerate(longueurs):
        if reste <= l or i == len(longueurs) - 1:
            f = min(1.0, reste / l)
            return tuple(pts[i][c] + (pts[i + 1][c] - pts[i][c]) * f for c in range(3))
        reste -= l
    return tuple(pts[-1][:3])


def _nervure(pied, direction, longueur, cambre, t):
    """Point de la nervure d'une feuille de `Atelier.feuille` (du pied au milieu, `t` de 0 à 1)."""
    p0 = np.array(pied, dtype=float)
    d = np.array(direction, dtype=float)
    d /= np.linalg.norm(d) + 1e-12
    cote = np.cross(d, (0, 1, 0))
    if np.linalg.norm(cote) < 1e-6:
        cote = np.array((1.0, 0, 0))
    cote /= np.linalg.norm(cote)
    haut = np.cross(cote, d)
    mi = p0 + d * longueur * 0.5 + haut * longueur * cambre * 0.5
    return tuple(p0 + (mi - p0) * t)


def _etoile(r, pointes, creux_rel):
    return [r if k % 2 == 0 else r * creux_rel for k in range(2 * pointes)]


# ====================================================================== légumes
def fanes(s: Atelier, ctx, entree, x, z, graine, stade, stades, soif):
    """Carotte: une touffe de fanes fines et dressées (plus haute et plus légère que la rosette du
    radis); à maturité, l'épaule orange affleure au pied."""
    tons = ctx.tons("feuille_soif" if soif else entree.get("feuille", "fanes"))
    y = SOL_PLANT
    if stade == 0:
        _cotyledons(s, ctx, x, z, graine, tons, longueur=0.045)
        return
    part = stade / stades
    H = entree["hauteur"] * (0.5 + 0.5 * part)
    n = 4 if part < 0.6 else 6
    # Fanes: un plumet de folioles qui s'ouvre en gerbe (des lames dressées, vues par la
    # tranche, sortaient noires); chaque fane porte deux folioles, la dentelle de la carotte.
    for k in range(n):
        a = graine + k / n * math.tau + penche(graine + k, 0.25)
        leve = (0.25 if soif else 1.1) * entre(0.85, 1.15, graine + k * 1.7)
        h = H * entre(0.8, 1.05, graine + k * 2.3)
        s.feuille((x, y, z), (math.cos(a), leve, math.sin(a)), h, h * 0.42, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.8), cambre=0.45 if soif else 0.32)
        b = a + 0.5
        # La foliole part de la nervure de sa fane (pas d'un point en l'air à côté d'elle).
        s.feuille(_nervure((x, y, z), (math.cos(a), leve, math.sin(a)), h, 0.45 if soif else 0.32, 0.6), (math.cos(b), leve * 0.8, math.sin(b)), h * 0.55, h * 0.3, "tige", tons[(k + 2) % len(tons)], envers=ton(tons[0], 0.8), cambre=0.3)
    if stade == stades:
        orange = ctx.tons(entree["fruit"])
        # L'épaule déborde au sud du pied des fanes: la caméra la voit sous le feuillage.
        s.tube([(x, y - 0.01, z + 0.03, 0.055), (x, y + 0.04, z + 0.03, 0.052), (x, y + 0.06, z + 0.03, 0.03)], 6, "fruit", orange[int(graine * 7) % len(orange)], bouts=(False, True), coupe=ton(orange[0], 0.85))


def eventail(s: Atelier, ctx, entree, x, z, graine, stade, stades, soif):
    """Poireau: des feuilles plates en éventail dans un seul plan (le poireau se reconnaît à ça
    de haut), bleu-vert; à maturité, un fût blanc buté de terre."""
    tons = ctx.tons("feuille_soif" if soif else entree.get("feuille", "poireau_feuille"))
    y = SOL_PLANT
    plan = graine * 2.3
    dx, dz = math.cos(plan), math.sin(plan)
    if stade == 0:
        for k in range(2):
            s.brin((x, y, z), (x + dx * 0.03 * (k * 2 - 1), y + 0.1, z + dz * 0.03 * (k * 2 - 1)), 0.016, "tige", tons[k], envers=ton(tons[0], 0.8))
        return
    part = stade / stades
    H = entree["hauteur"] * (0.45 + 0.55 * part)
    fut = H * 0.32 if stade == stades else H * 0.14
    rf = 0.022 + 0.014 * part
    blanc = ctx.tons(entree["fruit"])
    s.tube([(x, y - 0.01, z, rf * 1.1), (x, y + fut, z, rf)], 5, "fruit", blanc[0] if stade == stades else ton(tons[0], 1.05), bouts=(False, True), coupe=ctx.un(entree["fruit"], 1), rond=False)
    n = 3 if part < 0.6 else 5
    for k in range(n):
        # Les feuilles s'ouvrent de part et d'autre du fût et retombent en arc: leur dessus
        # bleu-vert se voit de haut (dressées, on ne voyait que leur tranche sombre).
        cote = (k - (n - 1) / 2) / max(1, (n - 1) / 2)
        a = cote * (1.35 if soif else 1.05) + penche(graine + k, 0.1)
        if abs(cote) < 0.01:
            a = 0.35 * (1 if k % 2 else -1)
        d = (math.sin(a) * dx, math.cos(a) * 0.9, math.sin(a) * dz)
        long = H * (1.0 - 0.12 * abs(cote)) * entre(0.88, 1.05, graine + k)
        s.feuille((x, y + fut * 0.85, z), d, long * (0.62 if soif else 0.6), 0.075, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.85), cambre=0.75 if soif else 0.55)


def touffe(s: Atelier, ctx, entree, x, z, graine, stade, stades, soif):
    """Pomme de terre: une butte de feuillage sombre; avant la maturité, des fleurs blanches au
    coeur jaune; à maturité, le feuillage jaunit et des tubercules affleurent au pied."""
    tons = ctx.tons("feuille_soif" if soif else entree.get("feuille", "feuille_patate"))
    y = SOL_PLANT
    if stade == 0:
        _cotyledons(s, ctx, x, z, graine, tons)
        s.galet(0.03, 0.02, 0.03, at(x + 0.04, y - 0.01, z, graine), "terre", ctx.un("terre_billon_dessus"), graine, points=6)
        return
    part = stade / stades
    mur = stade == stades
    if mur:
        tons = [ton(c, 1.0, ctx.un("paille"), 0.45) for c in tons]
    # Trois pieds par case (un par billon, 33 cm d'écart): la butte tient dans sa case.
    r = entree["hauteur"] * (0.26 + 0.2 * part)
    masses = 1 if part < 0.6 else 2
    hauts = []
    for i in range(masses):
        a = graine + i * 2.6
        ox, oz = (math.cos(a) * r * 0.32, math.sin(a) * r * 0.32) if masses > 1 else (0.0, 0.0)
        rr = r * (0.82 if i else 1.0) * (1.05 if soif else 1.0)
        s.calotte(x + ox, y - rr * (0.18 if not soif else 0.3), z + oz, rr, graine + i * 3.7, tons[i % len(tons)], segments=7, dome=0.8 if not soif else 0.45, dents=0.22 if not soif else 0.36, laches=0, rangs=2, fond=0.25 if not soif else 0.5)
        hauts.append((x + ox, y + rr * (0.4 if not soif else 0.3), z + oz, rr))
    if stade == stades - 1 and stades > 1 and not soif:
        fleur, coeur = ctx.tons(entree.get("fleur", "fleur_patate")), ctx.un("bouton_or")
        for i in range(3):
            cx, cy, cz, rr = hauts[i % len(hauts)]
            b = graine + i * 2.1
            _disque(s, cx + math.cos(b) * rr * 0.4, cy, cz + math.sin(b) * rr * 0.4, _etoile(0.035, 5, 0.55), fleur[i % len(fleur)], ton(fleur[0], 0.8), graine + i, incline=0.2)
            s.octa(0.012, 0.014, 0.012, at(cx + math.cos(b) * rr * 0.4, cy + 0.008, cz + math.sin(b) * rr * 0.4), "fleur", coeur)
    if mur:
        patate = ctx.tons(entree["fruit"])
        # Tubercules sortis de la butte côté sud (+z): c'est là que la caméra les voit.
        for i in range(3):
            b = 0.6 + i * 0.95 + penche(graine + i, 0.2)
            d = r * entre(1.0, 1.15, graine + i)
            s.galet(0.055, 0.045, 0.047, at(x + math.cos(b) * d, y - 0.012, z + abs(math.sin(b)) * d * 0.55, b), "fruit", patate[i % len(patate)], graine + i * 5, points=8, pose=0.35)


# ====================================================================== fleurs
def _masses_buisson(entree, x, z, graine, part, soif):
    """Les masses de feuillage d'un rosier: (x, y, z, rayon) de chacune, la même pour le
    feuillage et pour les roses qui se posent dessus."""
    H = entree["hauteur"]
    r = H * 0.3 * (0.55 + 0.45 * part)
    modele = ((0.0, 0.0, 0.0, 1.0), (-0.55, 0.15, 0.4, 0.85), (0.5, 0.35, -0.3, 0.8)) if part >= 0.6 else ((0.0, 0.0, 0.0, 1.0), (0.5, 0.1, 0.3, 0.75))
    return [(x + ox * r, SOL_PLANT + H * 0.3 * part + oy * r, z + oz * r, r * t * (1.05 if soif else 1.0)) for ox, oy, oz, t in modele]


def _feuillage_fleur(s: Atelier, ctx, entree, x, z, graine, part, soif, tons):
    """Le pied d'une fleur: sa couronne de feuilles (la forme de feuille de sa fiche)."""
    y = SOL_PLANT
    sorte = entree.get("feuillage", "lance")
    H = entree["hauteur"]
    if sorte == "ronde":
        # Capucine: feuilles rondes à plat, sur de courts pétioles, qui couvrent le billon.
        n = 3 if part < 0.6 else 5
        for k in range(n):
            a = graine + k / n * math.tau + penche(graine + k, 0.3)
            d = entre(0.07, 0.16, graine + k * 1.3) * (0.6 + 0.4 * part)
            rr = entre(0.05, 0.07, graine + k * 2.9) * (0.7 + 0.3 * part)
            h = entre(0.05, 0.12, graine + k * 4.1) * (0.5 if soif else 1.0)
            cx, cy, cz = x + math.cos(a) * d, y + h, z + math.sin(a) * d
            # Le pétiole relie la feuille ronde au pied: elle ne flotte pas au-dessus du billon.
            s.brin((x, y, z), (cx, cy - 0.004, cz), 0.014, "tige", ton(tons[0], 0.9), envers=ton(tons[0], 0.7))
            _disque(s, cx, cy, cz, [rr] * 5, tons[k % len(tons)], ton(tons[0], 0.75), graine + k * 3, incline=0.15 if not soif else 0.6, mat="tige")
        return
    if sorte == "larges":
        # Muguet: deux grandes feuilles ovales qui s'ouvrent autour de la hampe (dressées, on ne
        # voyait que leur tranche).
        for k in range(2):
            a = graine + k * math.pi + 0.4
            s.feuille((x, y, z), (math.cos(a), 1.1 if not soif else 0.35, math.sin(a)), H * (1.0 if part >= 0.6 else 0.65), 0.1, "tige", tons[k], envers=ton(tons[0], 0.8), cambre=0.35 if not soif else 0.6)
        return
    if sorte == "fines":
        # Bleuet, nigelle: un feuillage fin et gris-vert, en brins.
        n = 4 if part < 0.6 else 6
        for k in range(n):
            a = graine + k / n * math.tau
            e = (0.5 if soif else 0.28) * entre(0.7, 1.2, graine + k)
            h = H * 0.42 * entre(0.75, 1.05, graine + k * 2.3) * (0.6 + 0.4 * part) * (0.7 if soif else 1.0)
            s.brin((x, y, z), (x + math.cos(a) * e * h, y + h, z + math.sin(a) * e * h), 0.035, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.75))
        return
    if sorte == "buisson":
        # Rosier: un buisson de trois masses de feuillage sombre (une seule calotte se lisait
        # comme une grande feuille), la plus haute au nord. Chaque masse tient au pied par une
        # cane de bois qui monte du billon et finit dans son feuillage (rien ne flotte).
        cane = ctx.tons("tige")
        for k, (cx, cy, cz, rr) in enumerate(_masses_buisson(entree, x, z, graine, part, soif)):
            s.tube([(x + (cx - x) * 0.25, y - 0.01, z + (cz - z) * 0.25, 0.017), (x + (cx - x) * 0.5, y + (cy - y) * 0.5, z + (cz - z) * 0.5, 0.015), (cx, cy + 0.02, cz, 0.012)], 4, "tige", cane[k % len(cane)], rond=True)
            s.calotte(cx, cy, cz, rr, graine + k * 7, tons[k % len(tons)], segments=7, dome=0.9 if not soif else 0.55, dents=0.3 if not soif else 0.5, laches=0, rangs=2)
        return
    # Couronne de feuilles lancéolées au pied (souci, pensée, giroflée, marguerite, œillet...).
    n = 3 if part < 0.6 else 5
    long = min(0.16, H * 0.45) * (0.6 + 0.4 * part)
    for k in range(n):
        a = graine + k / n * math.tau + penche(graine + k, 0.2)
        leve = (0.2 if soif else 0.65) * entre(0.8, 1.2, graine + k * 2.1)
        s.feuille((x, y, z), (math.cos(a), leve, math.sin(a)), long * entre(0.85, 1.1, graine + k), long * 0.42, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.72), cambre=0.5 if soif else 0.3)


def _tete(s: Atelier, ctx, entree, x, y, z, graine, soif):
    """Une fleur ouverte, selon la `forme` de l'entrée."""
    forme = entree["forme"]
    r = entree["rayon"]
    corolle = ctx.tons(entree["corolle"])
    c0 = corolle[int(tirage(graine) * len(corolle)) % len(corolle)]
    if soif:
        c0 = ton(c0, 0.86, ctx.un("feuille_soif"), 0.25)
    envers = ton(c0, 0.78)
    coeur = ctx.un(entree["coeur"]) if "coeur" in entree else None
    if forme == "etoile":
        # Bleuet: une étoile dentelée, bleu vif, coeur sombre.
        _disque(s, x, y, z, _etoile(r, 7, 0.64), c0, envers, graine)
        _coeur(s, r * 0.26, r * 0.22, r * 0.26, at(x, y + 0.008, z), "fleur", coeur)
    elif forme == "marguerite":
        # Marguerite: des rayons blancs fins, le coeur jaune bombé.
        m = _disque(s, x, y, z, _etoile(r, 8, 0.62), c0, envers, graine, incline=0.25)
        _coeur(s, r * 0.34, r * 0.24, r * 0.34, m @ at(0, 0.0, 0.004), "fleur", coeur)
    elif forme == "capitule":
        # Tournesol: le grand capitule brun en couronne de pétales jaunes, tourné vers le sud.
        m = _disque(s, x, y, z, _etoile(r, 11, 0.62), c0, envers, graine, incline=0.75)
        # Le coeur brun est dans le plan de la couronne (même matrice): il ne flotte pas devant.
        _disque(s, x, y, z, [r * 0.56] * 8, ctx.un(entree["coeur"]), ton(ctx.un(entree["coeur"]), 0.8), graine + 1, creux=0.02, matrice=m @ at(0, 0.004, 0.0))
    elif forme == "pompon":
        # Souci: deux rangs de pétales serrés, l'intérieur plus clair et plus haut.
        _disque(s, x, y, z, _etoile(r, 7, 0.72), c0, envers, graine, incline=0.25)
        _disque(s, x, y + 0.012, z, _etoile(r * 0.66, 5, 0.7), ctx.un(entree["corolle"], 1), envers, graine + 2, incline=0.25)
        _coeur(s, r * 0.22, r * 0.2, r * 0.22, at(x, y + 0.022, z), "fleur", coeur)
    elif forme == "pensee":
        # Pensée: deux pétales du haut violets, trois du bas jaunes, la petite figure sombre.
        bas = ctx.un(entree["corolle"], 1)
        _disque(s, x, y, z, [r, r * 1.05, r * 0.7, r * 0.95, r * 0.9], [c0, c0, bas, bas, bas], envers, graine, incline=0.5, cap=-math.pi / 2 - 0.6)
        _coeur(s, r * 0.3, r * 0.15, r * 0.3, at(x, y + 0.006, z + 0.004), "fleur", coeur)
    elif forme == "coupe":
        # Violette, coquelicot: une coupe à cinq pétales, le coeur clair.
        _disque(s, x, y, z, [r] * 5, c0, envers, graine, incline=0.35, creux=0.012)
        _coeur(s, r * 0.3, r * 0.22, r * 0.3, at(x, y + 0.01, z), "fleur", coeur)
    elif forme == "cornet":
        # Capucine: un cornet orange, profond, ouvert vers le ciel et le sud.
        _disque(s, x, y, z, [r] * 5, c0, envers, graine, incline=0.6, creux=0.045)
        _coeur(s, r * 0.22, r * 0.2, r * 0.22, at(x, y + 0.006, z), "fleur", coeur)
    elif forme == "collerette":
        # Nigelle: une étoile bleu ciel dans une collerette de fils verts.
        fil = ctx.tons("tige")
        m = _disque(s, x, y, z, _etoile(r, 5, 0.6), c0, envers, graine, incline=0.3)
        # Les fils partent du plan de l'étoile (même matrice) et dépassent derrière son bord.
        for k in range(6):
            a = graine + k / 6 * math.tau
            pied = (m @ np.array((math.cos(a) * r * 0.45, -0.003, math.sin(a) * r * 0.45, 1.0)))[:3]
            bout = (m @ np.array((math.cos(a) * r * 1.35, 0.016, math.sin(a) * r * 1.35, 1.0)))[:3]
            s.brin(tuple(pied), tuple(bout), 0.012, "tige", fil[k % len(fil)])
        _coeur(s, r * 0.24, r * 0.3, r * 0.24, m @ at(0, 0.0, 0), "fleur", coeur)
    elif forme == "frange":
        # Œillet de poète: un bouquet plat de petites fleurs rouges posé sur une collerette
        # blanche qui dépasse entre elles (le liseré blanc qui le signe de loin).
        blanc = ctx.un(entree["coeur"])
        _disque(s, x, y - 0.006, z, [r * 1.08] * 6, blanc, ton(blanc, 0.8), graine + 9, incline=0.2)
        for k in range(5):
            a = graine + k / 5 * math.tau
            d = 0.0 if k == 0 else r * 0.56
            px, pz = x + math.cos(a) * d, z + math.sin(a) * d
            _disque(s, px, y + (0.008 if k == 0 else 0.0), pz, [r * 0.4] * 5, c0, blanc, graine + k, incline=0.2, creux=0.006)
    elif forme == "rose":
        # Rose ancienne très pleine, en coupe: trois rangs de pétales serrés.
        m = _disque(s, x, y, z, [r * entre(0.9, 1.05, graine + k) for k in range(6)], c0, envers, graine, incline=0.3, creux=0.03)
        # Les rangs intérieurs suivent la matrice de la coupe: ils restent dedans, inclinés avec elle.
        _disque(s, x, y, z, [r * 0.64] * 5, ton(c0, 0.9, ctx.un(entree["coeur"]), 0.35), envers, graine + 3, creux=0.02, matrice=m @ at(0, 0.008, 0))
        _coeur(s, r * 0.26, r * 0.22, r * 0.26, m @ at(0, 0.018, 0), "fleur", ctx.un(entree["coeur"]))
    else:
        raise SystemExit(f"{entree['id']}: forme de fleur inconnue « {forme} »")


def _hampe_ligne(s: Atelier, ctx, entree, x, z, graine, k, h, soif):
    """Une hampe du pied au sommet: rend sa ligne brisée (le dernier point est le sommet, où
    poser la fleur)."""
    tige = ctx.tons("tige")
    a = graine * 1.9 + k * 2.4
    d = 0.0 if k == 0 else entre(0.03, entree.get("ecart", 0.1), graine + k * 3.7)
    bx, bz = x + math.cos(a) * d * 0.4, z + math.sin(a) * d * 0.4
    tx, tz = x + math.cos(a) * d, z + math.sin(a) * d
    if soif:
        # La tête penche: la hampe se courbe vers le dehors.
        tx, tz = x + math.cos(a) * (d + h * 0.3), z + math.sin(a) * (d + h * 0.3)
        h *= 0.78
    y = SOL_PLANT
    epais = entree.get("tige", 0.0065)
    ligne = [(bx, y, bz), ((bx + tx) / 2, y + h * 0.55, (bz + tz) / 2), (tx, y + h, tz)]
    s.tube([(*ligne[0], epais), (*ligne[1], epais * 0.9), (*ligne[2], epais * 0.8)], 3, "tige", tige[k % len(tige)], rond=True)
    return ligne


def _hampe(s: Atelier, ctx, entree, x, z, graine, k, h, soif):
    """Une hampe du pied au sommet: rend le sommet (où poser la fleur)."""
    return _hampe_ligne(s, ctx, entree, x, z, graine, k, h, soif)[-1]


def fleur(s: Atelier, ctx, entree, x, z, graine, stade, stades, soif):
    """Une fleur au potager: levée, feuillage, bouton coloré, fleur ouverte."""
    tons = ctx.tons("feuille_soif" if soif else entree.get("feuille", "feuille_potager"))
    if stade == 0:
        _cotyledons(s, ctx, x, z, graine, tons)
        return
    part = stade / stades
    _feuillage_fleur(s, ctx, entree, x, z, graine, part, soif, tons)
    ouverte = stade == stades
    bouton = stade == stades - 1
    if not (ouverte or bouton):
        return
    H = entree["hauteur"] * (1.0 if ouverte else 0.75)
    forme = entree["forme"]
    corolle = ctx.tons(entree["corolle"])
    tetes = entree.get("fleurs", 2)
    if forme == "capitule":
        # Tournesol: une tige épaisse, de grandes feuilles le long, une seule tête.
        tige = ctx.tons("tige")
        y = SOL_PLANT
        hx, hz = x, z + 0.04
        hh = H if not soif else H * 0.85
        s.tube([(x, y, z, 0.025), (x, y + hh * 0.5, z + 0.015, 0.02), (hx, y + hh, hz, 0.016)], 4, "tige", tige[0], rond=True)
        axe = [(x, y, z), (x, y + hh * 0.5, z + 0.015), (hx, y + hh, hz)]
        for k in range(4):
            a = graine + k * 2.4
            yy = y + hh * (0.25 + 0.17 * k)
            # Le pied de la feuille est sur l'axe de la tige (qui avance vers le sud en montant).
            haut = 0 if yy <= axe[1][1] else 1
            f = (yy - axe[haut][1]) / (axe[haut + 1][1] - axe[haut][1])
            pied = tuple(axe[haut][c] + (axe[haut + 1][c] - axe[haut][c]) * f for c in range(3))
            s.feuille(pied, (math.cos(a), 0.35 if not soif else -0.3, math.sin(a)), 0.2 - 0.025 * k, 0.15 - 0.02 * k, "tige", tons[k % len(tons)], envers=ton(tons[0], 0.72), cambre=0.35)
        if ouverte:
            _tete(s, ctx, entree, hx, y + hh, hz + 0.02, graine, soif)
        else:
            s.octa(0.07, 0.05, 0.07, at(hx, y + hh, hz), "fleur", ton(tons[0], 0.95, corolle[0], 0.3))
        return
    if forme == "clochettes":
        # Muguet: une hampe arquée; les clochettes blanches pendent sous l'arc, la pointe de
        # chacune touche la tige (la hampe ne traverse aucune clochette, et finit fermée).
        tige = ctx.tons("tige")
        y = SOL_PLANT
        a = graine * 2.1
        dx, dz = math.cos(a), math.sin(a)
        pts = [(x, y, z), (x + dx * 0.02, y + H * 0.75, z + dz * 0.02), (x + dx * 0.07, y + H, z + dz * 0.07), (x + dx * 0.13, y + H * 0.8, z + dz * 0.13), (x + dx * 0.16, y + H * 0.6, z + dz * 0.16)]
        s.tube([(*p, 0.006) for p in pts], 3, "tige", tige[0], rond=True, bouts=(False, True))
        blanc = corolle[0] if ouverte else ton(tons[0], 1.15)
        rr = entree["rayon"] * 0.72 * (1.0 if ouverte else 0.75)
        for k in range(4):
            # Tout le long de la partie qui redescend (de pts[2] à pts[4]).
            px, py, pz = _sur_ligne(pts[2:], 0.12 + k * 0.26)
            s.octa(rr, rr * 1.15, rr, at(px, py - rr * 1.15 - 0.004, pz, k), "fleur", blanc)
        return
    if forme == "grappe":
        # Giroflée: une hampe droite, l'épi de petites fleurs serrées dans le haut. La première
        # fleur coiffe la hampe (elle y finit), les autres se tiennent de part et d'autre de la
        # tige, la pointe contre elle: la hampe ne traverse aucune fleur, même penchée.
        lignes = [_hampe_ligne(s, ctx, entree, x, z, graine, k, H * entre(0.85, 1.05, graine + k), soif) for k in range(tetes)]
        for k, ligne in enumerate(lignes):
            tx, ty, tz = ligne[-1]
            # Les fleurs se tiennent du côté opposé à l'autre hampe du plant.
            autre = lignes[(k + 1) % tetes][-1][0] if tetes > 1 else tx - 1.0
            sens = -1 if autre > tx else 1
            long = sum(math.dist(ligne[i], ligne[i + 1]) for i in range(len(ligne) - 1))
            descente = 0.0
            for j in range(5):
                rr = entree["rayon"] * (1.0 - 0.08 * j) * (1.0 if ouverte else 0.6)
                c = corolle[(j + k) % len(corolle)] if ouverte else ton(tons[0], 0.95, corolle[0], 0.35)
                if j == 0:
                    px, py, pz = tx, ty - rr * 0.5, tz
                else:
                    descente += rr * 0.8 * 1.15
                    sx, sy, sz = _sur_ligne(ligne, max(0.0, 1.0 - (descente + rr * 0.5) / long))
                    px, py, pz = sx + sens * (rr + 0.0085), sy, sz
                s.octa(rr, rr * 0.8, rr, at(px, py, pz), "fleur", c)
        return
    buisson = entree.get("feuillage") == "buisson"
    for k in range(tetes):
        h = H * entre(0.82, 1.05, graine + k * 1.3)
        if buisson:
            # Rosier: chaque rose est posée sur le dessus d'une masse du buisson (son bas est
            # un peu enfoncé dans le feuillage: elle tient, elle ne flotte pas).
            masses = _masses_buisson(entree, x, z, graine, part, soif)
            cx, cy, cz, rr = masses[(0, 1, 2, 0)[k % 4] % len(masses)]
            a = graine * 1.7 + k * 2.1
            d = rr * 0.3
            ecrase = 0.8 + tirage((graine + (masses.index((cx, cy, cz, rr))) * 7) * 9.7) * 0.3
            dome = 0.9 if not soif else 0.55
            tx, tz = cx + math.cos(a) * d, cz + math.sin(a) * d + 0.02
            ty = cy + dome * rr * ecrase * (1.0 - 0.26 * 0.3 / 0.62) - 0.012
        else:
            tx, ty, tz = _hampe(s, ctx, entree, x, z, graine, k, h, soif)
        if ouverte:
            _tete(s, ctx, entree, tx, ty, tz, graine + k * 5.1, soif)
        else:
            # Le bouton montre déjà sa couleur entre les sépales verts.
            rr = entree["rayon"] * 0.42
            s.octa(rr, rr * 1.3, rr, at(tx, ty + rr * 0.6, tz, k), "fleur", ton(tons[0], 0.95, corolle[0], 0.55))


PORTS = {"fanes": fanes, "eventail": eventail, "touffe": touffe, "fleur": fleur}
