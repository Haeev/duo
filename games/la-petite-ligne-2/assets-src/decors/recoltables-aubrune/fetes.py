"""Décor des fêtes d'Aubrune (`docs/jeux/jeu-1/refonte/ecriture-fetes.md`, « Ce qu'il manque »).

Famille `fete`: des meubles du dehors posés pour un jour de fête (lu sur `aubrune.fete.jour`).
Mêmes règles que les meubles (`amenagements.py`): origine au centre de l'emprise de la fiche,
avant vers +z (le côté d'où l'on s'en sert, ou d'où on le regarde), rien hors de ses cases.
Ce qui brûle est en `flamme` (il luit quand la lampe est allumée, la nuit) et l'entrée donne
`lumiere` (rayon de la flaque au sol), comme les lanternes.

Raisons d'être tenues ici:
- le lumignon est coulé dans une coquille d'œuf posée sur une soucoupe de terre: on le pose
  par terre, sur un seuil, une lisse ou un tonneau, et il tient debout;
- une guirlande pend entre deux poteaux de 3 m: on passe dessous sans baisser la tête (2,4 m au
  plus bas); chaque module porte son poteau ouest, le poteau de bout ferme la file à l'est;
- la grande marmite pend au-dessus du feu, pas dedans: 25 cm d'air entre les flammes et le cul;
- la lisse fleurie est baissée en travers de la route (5 m), le contrepoids côté poteau, et
  repose sur sa fourche au bout: c'est la barrière du passage à niveau un jour de fête;
- le tonneau en perce est debout sur son chantier, le robinet à hauteur de cruche;
- l'ardoise du chevalet est penchée vers l'arrière: on la lit debout, la caméra aussi.
"""

from __future__ import annotations

import math

import numpy as np

from amenagements import _lumiere, _pot, _table, barre, boite, colonne, orientees
from feu import flamme_de_bougie
from feu import foyer as foyer_bois
from formes import Atelier, at, entre, penche, ton
from mobilier import revolution


def _poteau(s, ctx, x, z, haut, couleur=None):
    """Poteau de fête: une perche équarrie fichée en terre, un crochet au sommet."""
    c = couleur or ctx.un("bois_grise")
    boite(s, x - 0.045, x + 0.045, 0, haut, z - 0.045, z + 0.045, "bois", c, dessus=ctx.un("bois_coupe"))
    s.octa(0.03, 0.03, 0.03, at(x, haut - 0.08, z + 0.05), "metal", ctx.un("fer"))


def _chainette(a, b, fleche, n):
    """Points d'un fil pendu entre a et b, de flèche `fleche` au milieu."""
    out = []
    for k in range(n + 1):
        t = k / n
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - fleche * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t))
    return out


def _fanions(s, ctx, pts, graine, taille=0.16):
    """Fanions triangulaires le long d'un fil, couleurs du bourg en alternance."""
    tons = ctx.tons("etoffes")
    for k in range(len(pts) - 1):
        a, b = pts[k], pts[k + 1]
        mx, my, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2
        s.morceau([a, b, (mx, my - taille, mz + 0.01)], [(0, 1, 2)], "etoffe", tons[(k + int(graine)) % len(tons)], coeur=(mx, my - taille / 2, mz - 1.0), double=True, envers=ton(tons[(k + int(graine)) % len(tons)], 0.8))


def _fil(s, ctx, pts, r=0.008):
    for a, b in zip(pts, pts[1:]):
        barre(s, a, b, r, 3, "metal", ctx.un("fer"), bouts=(False, False))


def _lampion(s, ctx, x, y, z, couleur, r=0.1, h=0.22):
    """Lampion de papier plissé (il luit la nuit): soufflet à pans, coiffe et culot sombres."""
    s.tube([(x, y - h, z, r * 0.55), (x, y - h * 0.75, z, r * 0.92), (x, y - h * 0.4, z, r), (x, y - h * 0.12, z, r * 0.8), (x, y - 0.02, z, r * 0.5)], 6, "flamme", couleur, bouts=(True, True))
    boite(s, x - 0.02, x + 0.02, y - 0.03, y, z - 0.02, z + 0.02, "metal", ctx.un("fer"), tremble=0.0)


def _paroi_dedans(s, y0, r0, y1, r1, pans, mat, couleur):
    """Paroi intérieure d'une cuve ouverte (faces tournées vers l'axe): vue d'en haut, on voit le
    dedans de la cuve et non à travers."""
    v, faces, vers = [], [], []
    for i in range(pans):
        a = i / pans * math.tau
        v += [(math.cos(a) * r0, y0, math.sin(a) * r0), (math.cos(a) * r1, y1, math.sin(a) * r1)]
    for i in range(pans):
        j = (i + 1) % pans
        a = (i + 0.5) / pans * math.tau
        faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
        vers.append(np.array((-math.cos(a), 0.0, -math.sin(a))))
    s.morceau(v, orientees(v, faces, vers), mat, couleur, garde=True)


def _couronne(s, y, r_in, r_out, pans, mat, couleur):
    """Lèvre plate d'une cuve, tournée vers le ciel."""
    v, faces = [], []
    for i in range(pans):
        a = i / pans * math.tau
        v += [(math.cos(a) * r_in, y, math.sin(a) * r_in), (math.cos(a) * r_out, y, math.sin(a) * r_out)]
    for i in range(pans):
        j = (i + 1) % pans
        faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    s.morceau(v, orientees(v, faces, [np.array((0.0, 1.0, 0.0))] * pans), mat, couleur, garde=True)


def _chaise(s, ctx, x, z, cap):
    """Chaise de musicien, paillée. L'assise s'arrête devant les pieds de derrière (qui montent
    jusqu'au dossier: ils la perçaient); les pieds se posent à 4 mm du plancher (qui tremble de
    2 mm), sans tremblé."""
    bois = ctx.tons("bois_meuble")
    with s.groupe(at(x, 0, z, cap)):
        boite(s, -0.2, 0.2, 0.42, 0.46, -0.148, 0.2, "bois", ctx.un("paille"), dessus=ctx.un("paille", 1))
        for sx in (-1, 1):
            for sz in (-1, 1):
                boite(s, sx * 0.17 - 0.02, sx * 0.17 + 0.02, 0.004, 0.42 if sz > 0 else 0.92, sz * 0.17 - 0.02, sz * 0.17 + 0.02, "bois", bois[0], sans="y-", tremble=0.0)
        boite(s, -0.17, 0.17, 0.75, 0.88, -0.19, -0.16, "bois", bois[1], sans="y-")


def _une_fete(sorte: str, entree: dict, ctx, graine: float, vide: bool):
    s = Atelier(graine)
    notice: dict = {}
    fer = ctx.tons("fer")
    bois = ctx.tons("bois_meuble")
    foyer = None
    if sorte == "lumignon":
        # Soucoupe de terre cuite, coquille d'œuf coulée de cire, mèche et flamme.
        colonne(s, 0, 0, 0, 0.022, 0.085, 8, "terre", ctx.un("terre_cuite"), r1=0.095, dessus=ctx.un("terre_cuite", 1))
        s.tube([(0, 0.022, 0, 0.03), (0, 0.04, 0, 0.046), (0, 0.068, 0, 0.05), (0, 0.088, 0, 0.044)], 7, "vitre", ctx.un("coquille"), bouts=(False, True), coupe=ctx.un("cire"))
        barre(s, (0, 0.08, 0), (0, 0.1, 0), 0.004, 3, "bois", ctx.un("noir"), bouts=(False, True))
        flamme_de_bougie(s, ctx, 0.0, 0.1, 0.0, 0.055, graine)
        foyer = [0.0, 0.13, 0.0]
    elif sorte == "guirlande":
        # Un poteau à l'ouest, la guirlande pendue jusqu'au poteau suivant (4 m plus à l'est).
        x0, x1, h = -1.92, 1.99, 2.95
        _poteau(s, ctx, x0, 0.0, 3.05)
        pts = _chainette((x0, h, 0.04), (x1, h, 0.04), 0.5, 8)
        _fil(s, ctx, pts)
        tons = ctx.tons("lampions")
        for k in range(1, 8):
            x, y, z = pts[k]
            _lampion(s, ctx, x, y - 0.01, z, tons[k % len(tons)])
        foyer = [0.0, 2.3, 0.04]
    elif sorte == "poteau-guirlande":
        # Le poteau qui ferme une file de guirlandes, à l'est: un crochet, rien d'autre.
        _poteau(s, ctx, 0.08, 0.0, 3.05)
    elif sorte == "estrade":
        # Estrade de fanfare (4 x 3 cases): plancher à 60 cm sur une jupe de planches, deux marches
        # au milieu de l'avant, quatre perches et un cordon de fanions, chaises, pupitres, grosse caisse.
        w, d, h = 3.8, 2.34, 0.6
        z0 = -0.29
        clair = ctx.tons("bois_clair")
        # Jupe fermée dessus (par les joints du plancher, on voyait son dedans), 5 mm sous les
        # planches: leur tremblé ne la coupe pas.
        boite(s, -w / 2, w / 2, 0, h - 0.065, z0 - d / 2, z0 + d / 2, "bardage", ctx.un("bois_grise"), sans="y-", tremble=0.002)
        n = 9
        for k in range(n):
            x0 = -w / 2 + k * w / n
            boite(s, x0 + 0.005, x0 + w / n - 0.005, h - 0.06, h, z0 - d / 2 - 0.03, z0 + d / 2 + 0.03, "bois", clair[k % len(clair)], tremble=0.002, sans="y-")
        # Marches devant (+z).
        for k, (yy, dz) in enumerate(((0.2, 0.62), (0.4, 0.32))):
            boite(s, -0.55, 0.55, 0, yy, z0 + d / 2, z0 + d / 2 + dz, "bois", clair[(k + 1) % len(clair)], dessus=clair[k % len(clair)])
        # Perches et cordon de fanions (on joue sous les fanions, pas sous un toit).
        coins = [(-w / 2 + 0.06, z0 - d / 2 + 0.06), (w / 2 - 0.06, z0 - d / 2 + 0.06), (w / 2 - 0.06, z0 + d / 2 - 0.06), (-w / 2 + 0.06, z0 + d / 2 - 0.06)]
        for x, z in coins:
            boite(s, x - 0.035, x + 0.035, h, h + 1.95, z - 0.035, z + 0.035, "bois", ctx.un("peint_vert"), dessus=ctx.un("laiton"))
        for i in range(4):
            a, b = coins[i], coins[(i + 1) % 4]
            pts = _chainette((a[0], h + 1.88, a[1]), (b[0], h + 1.88, b[1]), 0.22, 5 if i % 2 == 0 else 4)
            _fanions(s, ctx, pts, graine + i)
        # Garde-corps derrière et sur les côtés (on ne recule pas dans le vide).
        boite(s, -w / 2 + 0.04, w / 2 - 0.04, h + 0.8, h + 0.86, z0 - d / 2 + 0.03, z0 - d / 2 + 0.09, "bois", bois[0])
        for sx in (-1, 1):
            boite(s, sx * (w / 2 - 0.06) - 0.03, sx * (w / 2 - 0.06) + 0.03, h + 0.8, h + 0.86, z0 - d / 2 + 0.06, z0 + d / 2 - 0.06, "bois", bois[0])
        # Musiciens absents: leurs chaises, deux pupitres, la grosse caisse.
        for k, x in enumerate((-1.2, -0.4, 0.4, 1.2)):
            with s.groupe(at(0, h, 0)):
                _chaise(s, ctx, x, z0 - 0.35 - 0.12 * (k % 2), penche(graine + k, 0.2))
        # Pupitres: la tige monte jusque dans la tablette (elle s'arrêtait 7 cm dessous), la
        # partition est posée à plat sur la tablette, toutes deux fermées.
        for x in (-0.8, 0.8):
            with s.groupe(at(0, h, 0)):
                barre(s, (x, 0, z0 + 0.25), (x, 1.11, z0 + 0.25), 0.012, 3, "metal", fer[0], bouts=(False, True))
                tablette = at(x, 1.12, z0 + 0.25, 0, -0.6)
                s.box(0.34, 0.24, 0.015, tablette, "metal", fer[0], tremble=0.0, sans="")
                s.box(0.28, 0.2, 0.01, tablette @ at(0, 0.01, 0.0125), "etoffe", ctx.un("papier"), tremble=0.0, sans="")
        # Grosse caisse: fût et cercles de laiton d'un même volume (les cercles posés à part
        # montraient leur dedans).
        with s.groupe(at(1.35, h, z0 + 0.7)):
            with s.groupe(at(0, 0.33, 0, rz=math.pi / 2)):
                revolution(s, [(-0.2, 0.32), (0.2, 0.32)], 10, "etoffe", [ctx.un("peint_rouge")], haut=ctx.un("creme"), bas=ctx.un("creme"), phase=0.0,
                           cercles=[(-0.2, -0.17), (0.17, 0.2)], cercle_mat="bois", cercle_couleur=ctx.un("laiton"), saillie=0.015)
            for sz in (-1, 1):
                barre(s, (0, 0, sz * 0.18), (0, 0.06, sz * 0.12), 0.02, 3, "bois", bois[1])
        notice["top"] = h
    elif sorte == "grande-marmite":
        # Grand chaudron du concours (2 x 2 cases) pendu à un trépied au-dessus d'un feu de bois
        # cerclé de pierres (`feu.py`: bûches croisées, braises, flammes, 25 cm d'air sous le cul).
        # La soupe mangée (`bare`), le feu est éteint: bûches noircies sur la cendre.
        pierre = ctx.tons("pierre")
        for k in range(9):
            a = k / 9 * math.tau + graine
            s.galet(0.1, 0.09, 0.09, at(math.cos(a) * 0.62, 0, math.sin(a) * 0.62, a), "pierre", pierre[k % len(pierre)], graine + k, points=8, dessus=ctx.un("fond") if k % 3 == 0 else None)
        foyer_bois(s, ctx, 0.0, 0.0, 0.0, 0.4, graine, vif=not vide, plafond=0.66 - 0.23, cap=0.3)
        # Trépied: trois jambes de fer jointes au sommet (2,45 m: assez haut pour qu'elles passent
        # à 3 cm au moins du ventre du chaudron), la chaîne, l'anse, le chaudron.
        sommet = (0, 2.45, 0)
        for k in range(3):
            a = k / 3 * math.tau + math.pi / 2
            barre(s, (math.cos(a) * 0.95, 0, math.sin(a) * 0.95), sommet, 0.025, 4, "metal", fer[0], bouts=(False, True))
        barre(s, (0, 2.42, 0), (0, 1.27, 0), 0.012, 3, "metal", fer[1], bouts=(True, True))
        barre(s, (-0.44, 1.18, 0), (0, 1.27, 0), 0.01, 3, "metal", fer[1], bouts=(True, True))
        barre(s, (0.44, 1.18, 0), (0, 1.27, 0), 0.01, 3, "metal", fer[1], bouts=(True, True))

        s.tube([(0, 0.66, 0, 0.18), (0, 0.72, 0, 0.36), (0, 0.9, 0, 0.45), (0, 1.12, 0, 0.44), (0, 1.17, 0, 0.46)], 12, "metal", fer[0], bouts=(True, True), coupe=ctx.un("soupe") if not vide else ctx.un("fond"))
        barre(s, (0.1, 1.1, 0.05), (0.42, 1.48, 0.2), 0.016, 4, "bois", ctx.un("bois_clair"))
        foyer = [0.0, 0.25, 0.0]
    elif sorte in ("brasero", "brasero-eteint"):
        # Brasero de la veillée: corbeille de fer sur trois pieds, pleine de braise jusqu'à 9 cm
        # sous la lèvre; deux bûches croisées dessus, et les langues de flamme qui en montent.
        # La corbeille a un dedans (paroi et lèvre): vue d'en haut, on ne voit pas à travers.
        for k in range(3):
            a = k / 3 * math.tau + 0.2
            barre(s, (math.cos(a) * 0.36, 0, math.sin(a) * 0.36), (math.cos(a) * 0.24, 0.6, math.sin(a) * 0.24), 0.02, 4, "metal", fer[0], bouts=(False, True))
        s.tube([(0, 0.55, 0, 0.2), (0, 0.66, 0, 0.3), (0, 0.84, 0, 0.36), (0, 0.87, 0, 0.375)], 9, "metal", fer[0], bouts=(True, False))
        _couronne(s, 0.87, 0.345, 0.405, 9, "metal", fer[1])
        _paroi_dedans(s, 0.775, 0.322, 0.87, 0.345, 9, "metal", ton(fer[0], 0.7))
        # Éteint (la halte des poseurs): de la cendre au lieu des braises, les bûches noircies de
        # `feu.py`, ni flamme ni lumière.
        vif = sorte == "brasero"
        braise = ctx.tons("braise") if vif else [ctx.un("fond"), ton(ctx.un("fond"), 1.25), ton(ctx.un("fond"), 1.1)]
        lit = "braise" if vif else "pierre"
        # Le lit de braise ferme la corbeille: son bord est le bas de la paroi intérieure.
        v = [(math.cos(i / 9 * math.tau) * 0.322, 0.775, math.sin(i / 9 * math.tau) * 0.322) for i in range(9)] + [(0.0, 0.8, 0.0)]

        s.morceau(v, [(i, (i + 1) % 9, 9) for i in range(9)], lit, [braise[i % 3] for i in range(9)], coeur=(0, 0.0, 0))
        for k in range(5):
            a = graine + k * 1.3
            d = entre(0.08, 0.24, graine + k)
            s.octa(0.04, 0.025, 0.04, at(math.cos(a) * d, 0.79, math.sin(a) * d, a), lit, braise[(k + 1) % 3])
        foyer_bois(s, ctx, 0.0, 0.775, 0.0, 0.22, graine, vif=vif, cap=0.6, cendre=False)
        if vif:
            foyer = [0.0, 0.95, 0.0]

    elif sorte == "lisse-fleurie":
        # Lisse du passage à niveau, baissée en travers de la route: poteau et contrepoids à
        # l'ouest, bras rouge et blanc de 4,5 m, fourche au bout; une guirlande de fleurs l'enroule.
        px, py = -2.05, 1.0
        boite(s, px - 0.13, px + 0.13, 0, 1.12, -0.13, 0.13, "metal", ctx.un("peint_creme"), dessus=ctx.un("fer"))
        barre(s, (px, py, -0.16), (px, py, 0.16), 0.03, 6, "metal", fer[0])
        boite(s, -2.48, px - 0.05, py - 0.14, py + 0.14, 0.13, 0.25, "metal", fer[0], dessus=ctx.un("fer_clair"))
        # Bras d'une seule pièce qui s'amincit, peint en bandes: en tronçons, chaque marche de
        # 2 mm laissait voir le dedans du tronçon plus gros.
        bandes = 9
        long = 4.45

        def r_bras(x):
            return 0.055 - 0.002 * (x - px) / (long / bandes)

        anneaux = [(px + k * long / bandes, py, 0.19, r_bras(px + k * long / bandes)) for k in range(bandes + 1)]
        teintes = [ctx.un("feu_rouge") if k % 2 == 0 else ctx.un("creme") for k in range(bandes) for _ in range(6)]
        s.tube(anneaux, 6, "bois", teintes + [ctx.un("creme")], bouts=(False, True))
        # Fourche d'appui au bout: un montant sous le bras et deux dents de part et d'autre (la
        # dent seule, à 3 cm du montant, flottait).
        fx = px + long - 0.12
        boite(s, fx - 0.04, fx + 0.04, 0, py - 0.06, 0.15, 0.23, "metal", fer[1], sans="y-")
        for za, zb in ((0.12, 0.15), (0.23, 0.26)):
            boite(s, fx - 0.04, fx + 0.04, py - 0.06, py + 0.05, za, zb, "metal", fer[1], tremble=0.0)
        # Guirlande: feuillage et fleurs des prés enroulés autour du bras.
        fleurs = [ctx.un("coquelicot"), ctx.un("ombelle"), ctx.un("bouton_or"), ctx.un("coquelicot", 1)]
        vert = ctx.tons("feuille_potager")
        n = 22
        for k in range(n):
            t = (k + 0.5) / n
            x = px + 0.2 + t * (long - 0.4)
            a = k * 1.9
            y, z = py + math.sin(a) * 0.075, 0.19 + math.cos(a) * 0.075
            if k % 3 == 1:
                # La feuille part du bras (son pied y entre) et s'en écarte.
                rb = r_bras(x) - 0.006
                pied = (x, py + math.sin(a) * rb, 0.19 + math.cos(a) * rb)
                s.feuille(pied, (0.3 * math.cos(k), math.sin(a) + 0.2, math.cos(a)), 0.11, 0.06, "tige", vert[k % len(vert)], envers=ton(vert[0], 0.75), cambre=0.2)
            else:
                s.octa(0.065, 0.05, 0.065, at(x, y + 0.01, z, k), "fleur", fleurs[k % len(fleurs)])
        # Le nœud de ruban près du poteau.
        rouge = ctx.un("peint_rouge")
        for sgn in (-1, 1):
            s.morceau([(px + 0.32, py + 0.02, 0.26), (px + 0.32 + sgn * 0.15, py + 0.1, 0.27), (px + 0.32 + sgn * 0.15, py - 0.06, 0.27)], [(0, 1, 2)], "etoffe", rouge, coeur=(px + 0.32, py, 0.0), double=True)
            s.morceau([(px + 0.32, py, 0.26), (px + 0.32 + sgn * 0.08, py - 0.32, 0.28), (px + 0.32 + sgn * 0.14, py - 0.28, 0.28)], [(0, 1, 2)], "etoffe", rouge, coeur=(px + 0.32, py - 0.2, 0.0), double=True)
    elif sorte == "banderole":
        # Banderole tendue entre deux perches, face au sud (+z): toile crème bordée de rouge, le
        # nom de la fête peint en lettres sombres.
        for x in (-1.92, 1.92):
            _poteau(s, ctx, x, 0.0, 3.2)
        # La toile est cousue aux perches: ses bouts entrent de 2 cm dans leur bois (elle ne flotte pas).
        n = 8
        haut, bas = 2.95, 2.45
        creme, rouge, encre = ctx.un("creme"), ctx.un("peint_rouge"), ctx.un("fond")
        v, f, c = [], [], []
        for k in range(n + 1):
            t = k / n
            x = -1.895 + 3.79 * t
            sag = 0.12 * 4 * t * (1 - t)
            for yy in (haut - sag, haut - sag - 0.08, bas - sag + 0.08, bas - sag):
                v.append((x, yy, 0.0))
        for k in range(n):
            for j in range(3):
                a = k * 4 + j
                f.append((a, a + 1, a + 5, a + 4))
                c.append(creme if j == 1 else rouge)
        s.morceau(v, f, "etoffe", c, coeur=(0, 2.7, -1.0), double=True, envers=ton(creme, 0.85))
        # Lettres: des traits peints (de loin, une ligne d'écriture).
        for k in range(11):
            t = (k + 0.5) / 11
            x = -1.6 + 3.2 * t
            sag = 0.12 * 4 * ((x + 1.895) / 3.79) * (1 - (x + 1.895) / 3.79)
            hh = 0.2 if k % 4 else 0.24
            boite(s, x - 0.07, x + 0.07, 2.6 - sag, 2.6 - sag + hh, 0.004, 0.012, "etoffe", encre, tremble=0.0, sans="y- z-")
    elif sorte == "table-banquet":
        # Grande table du banquet (3 x 1 cases): nappe blanche qui tombe, bols de soupe, pain,
        # pichets de cidre, la tourte au milieu.
        _table(s, ctx, 2.8, 0.8, 0.76, epaisseur=0.05)
        creme = ctx.un("creme")
        boite(s, -1.44, 1.44, 0.76, 0.768, -0.44, 0.44, "etoffe", creme, tremble=0.0, sans="y-")
        for sz in (-1, 1):
            boite(s, -1.44, 1.44, 0.6, 0.768, sz * 0.44 - 0.004, sz * 0.44 + 0.004, "etoffe", ton(creme, 0.95), tremble=0.0, sans="")
        y = 0.768
        for k in range(6):
            x = -1.15 + k * 0.46
            for sz in (-1, 1):
                if (k + (sz > 0)) % 2:
                    continue
                _pot(s, x, y, sz * 0.25, 0.075, 0.07, ctx.un("vaisselle", k), contenu=ctx.un("soupe"))
        for k, x in enumerate((-0.75, 0.75)):
            s.galet(0.15, 0.09, 0.11, at(x, y, 0.02, 0.3 + k), "fruit", ctx.un("pain", k), graine + k, points=9, pose=0.15)
            _pot(s, x * 1.45, y, -0.05, 0.07, 0.2, ctx.un("gres", k), contenu=ctx.un("cidre"))
        s.tube([(0, y, 0, 0.19), (0, y + 0.05, 0, 0.2), (0, y + 0.075, 0, 0.16)], 10, "fruit", ctx.un("tourte"), bouts=(False, True), coupe=ctx.un("tourte", 1))
        notice["top"] = 0.76
    elif sorte == "tonneau-en-perce":
        # Tonneau debout sur son chantier, mis en perce: robinet de laiton devant (+z), la cruche
        # dessous, deux gobelets sur le fond.
        boite(s, -0.34, 0.34, 0, 0.16, -0.28, -0.18, "bois", bois[1])
        boite(s, -0.34, 0.34, 0, 0.16, 0.18, 0.28, "bois", bois[1])
        y0, y1 = 0.16, 1.02
        # Douelles et cercles de fer dans un seul volume fermé (un cercle posé à part, ouvert, laisserait
        # voir son dedans), fonds de bois clair en haut et en bas.
        revolution(s, [(y0, 0.26), (y0 + 0.22, 0.31), ((y0 + y1) / 2, 0.325), (y1 - 0.22, 0.31), (y1, 0.26)], 8, "bois", [bois[0], bois[2 % len(bois)]],
                   haut=ctx.un("bois_clair"), bas=bois[1], cercles=((y0 + 0.055, y0 + 0.105), (y0 + 0.255, y0 + 0.305), (y1 - 0.305, y1 - 0.255), (y1 - 0.105, y1 - 0.055)),
                   cercle_couleur=fer[0])
        barre(s, (0, y0 + 0.22, 0.28), (0, y0 + 0.22, 0.4), 0.025, 5, "metal", ctx.un("laiton"))
        barre(s, (0, y0 + 0.22, 0.38), (0, y0 + 0.31, 0.38), 0.012, 4, "metal", ctx.un("laiton"))
        _pot(s, 0.0, 0, 0.42, 0.075, 0.2, ctx.un("gres", 1), contenu=ctx.un("cidre"))
        for x in (-0.1, 0.12):
            _pot(s, x, y1, -0.05 + x * 0.3, 0.04, 0.09, ctx.un("gres", 2), contenu=ctx.un("cidre"))
    elif sorte == "ardoise":
        # Chevalet de bois et son ardoise à craie (le panneau de la commande de la semaine, le menu
        # du banquet), penchée vers l'arrière, lisible debout (+z). Les deux pieds avant passent
        # derrière le cadre (2 mm d'appui, rien ne le traverse), la béquille arrière s'appuie au
        # milieu du dos; tout est en volumes fermés, on tourne autour sans voir à travers.
        clair = ctx.un("bois_clair")
        sombre = ctx.un("bois_sombre")
        a = 0.22
        sa, ca = math.sin(a), math.cos(a)
        d = 0.047  # axe des pieds derrière le plan de l'ardoise (le dos du cadre est à 0,025)
        t_bas = (d * sa - 1.02) / ca
        for sx in (-1, 1):
            barre(s, (sx * 0.27, 1.02 + t_bas * ca - d * sa, t_bas * -sa - d * ca), (sx * 0.27, 1.02 + 0.4 * ca - d * sa, -0.4 * sa - d * ca), 0.022, 5, "bois", bois[0], bouts=(False, True))
        t_h = 0.3
        haut = (0.0, 1.02 + t_h * ca - 0.02 * sa, -t_h * sa - 0.02 * ca)
        barre(s, (0, 0, -0.47), haut, 0.02, 5, "bois", bois[1], bouts=(False, True))
        with s.groupe(at(0, 1.02, 0.0, 0, -a)):
            # Ardoise pleine, cadre de quatre pièces qui s'emboîtent, goutte de craie dessous.
            boite(s, -0.342, 0.342, -0.422, 0.422, -0.012, 0.01, "pierre", ctx.un("ardoise"), tremble=0.0, sans="")
            for x0, x1 in ((-0.38, -0.34), (0.34, 0.38)):
                boite(s, x0, x1, -0.46, 0.46, -0.025, 0.025, "bois", clair, tremble=0.0, sans="")
            for y0, y1 in ((-0.46, -0.42), (0.42, 0.46)):
                boite(s, -0.338, 0.338, y0, y1, -0.025, 0.025, "bois", clair, tremble=0.0, sans="")
            craie = ctx.un("craie")
            # Titre souligné, puis quatre lignes de commande: coches de craie devant chaque ligne.
            boite(s, -0.26, 0.04, 0.3, 0.33, 0.01, 0.0145, "etoffe", craie, tremble=0.0, sans="z-")
            boite(s, -0.28, 0.12, 0.26, 0.272, 0.01, 0.0142, "etoffe", craie, tremble=0.0, sans="z-")
            for k, (x0, larg) in enumerate(((-0.17, 0.4), (-0.17, 0.28), (-0.17, 0.44), (-0.17, 0.22))):
                y = 0.15 - k * 0.14
                boite(s, x0, x0 + larg, y, y + 0.026, 0.01, 0.0145, "etoffe", craie, tremble=0.0, sans="z-")
                boite(s, -0.27, -0.21, y, y + 0.014, 0.01, 0.0143, "etoffe", craie, tremble=0.0, sans="z-")
            # Rigole à craie sous le cadre, en avant: une craie et un chiffon.
            boite(s, -0.36, 0.36, -0.5, -0.455, -0.025, 0.075, "bois", sombre, tremble=0.0, sans="")
            boite(s, 0.1, 0.17, -0.455, -0.441, 0.02, 0.04, "etoffe", craie, tremble=0.0, sans="")
            boite(s, -0.2, -0.1, -0.455, -0.435, 0.015, 0.06, "etoffe", ctx.un("feutre"), tremble=0.0, sans="")
    elif sorte == "ardoise-de-devanture":
        # Chevalet de trottoir (stop-trottoir) à deux pans, 0,9 m de haut, 0,55 m de large, devant
        # une boutique: le pan avant porte l'ardoise du besoin du jour (le commerçant y écrit à la
        # craie ce qu'il rachète), le pan arrière est une planche pleine. Les pans sont articulés
        # en haut (charnière de bois) et penchés de 16 degrés chacun, écartés de 0,65 m au sol:
        # il tient seul au vent. 16 degrés, c'est assez couché pour que la caméra de jeu (trois
        # quarts, en plongée) voie l'ardoise de face sans la raccourcir, et assez droit pour qu'un
        # passant la lise debout. Avant vers +z, comme les autres devantures.
        # Face d'ardoise (`slate-face`, nœud du modèle): quadrilatère PLAN de 0,46 x 0,736 m (rapport
        # 0,625), UV de 0 à 1 sans miroir (haut de l'ardoise en haut de l'image, glTF: v = 0 en haut,
        # donc `flipY = false` pour une CanvasTexture). Elle n'a que la teinte de l'ardoise: le jeu
        # y plaque la texture du texte.
        clair = ctx.un("bois_clair")
        sombre = ctx.un("bois_sombre")
        a = math.radians(16.0)
        sa, ca = math.sin(a), math.cos(a)
        demi_l, demi_h = 0.275, 0.468  # pan: 0,55 x 0,936 m
        cy = demi_h * ca + 0.012 * sa  # l'arête arrière du bas touche le sol
        cz = 0.151
        haut = cy + demi_h * ca + 0.012 * sa + 0.003
        # Pan arrière: planche pleine et deux traverses au dos (rien ne traverse, tout se touche).
        with s.groupe(at(0, cy, -cz, math.pi, -a)):
            boite(s, -demi_l, demi_l, -demi_h, demi_h, -0.012, 0.012, "bois", bois[1], tremble=0.002, sans="")
            for y0 in (-0.33, 0.24):
                boite(s, -0.23, 0.23, y0, y0 + 0.09, 0.012, 0.03, "bois", sombre, tremble=0.0, sans="")
        # Charnière: un rondin de bois posé à cheval sur les deux arêtes hautes.
        barre(s, (-0.2, haut, 0.0), (0.2, haut, 0.0), 0.02, 6, "bois", sombre, bouts=(True, True))
        m = at(0, cy, cz, 0, -a)
        with s.groupe(m):
            boite(s, -0.232, 0.232, -0.328, 0.408, -0.012, -0.004, "bois", bois[0], tremble=0.0, sans="")
            for x0, x1 in ((-demi_l, -0.23), (0.23, demi_l)):
                boite(s, x0, x1, -demi_h, demi_h, -0.012, 0.02, "bois", clair, tremble=0.002, sans="")
            boite(s, -0.23, 0.23, 0.408, demi_h, -0.012, 0.02, "bois", clair, tremble=0.002, sans="")
            # Rigole à craie: le cadre s'avance en tablette sous l'ardoise, une craie posée dessus.
            boite(s, -0.23, 0.23, -demi_h, -0.328, -0.012, 0.045, "bois", sombre, tremble=0.0, sans="")
            boite(s, 0.06, 0.15, -0.328, -0.318, 0.01, 0.026, "etoffe", ctx.un("craie"), tremble=0.0, sans="")
            o = m[:3, :3] @ np.array((-0.23, -0.328, 0.0)) + m[:3, 3]
            u = m[:3, :3] @ np.array((0.46, 0.0, 0.0))
            v = m[:3, :3] @ np.array((0.0, 0.736, 0.0))
            pivot = o + u / 2 + v / 2
            with s.noeud("slate-face", pivot, uv=True):
                s.morceau([(-0.23, -0.328, 0.0), (0.23, -0.328, 0.0), (0.23, 0.408, 0.0), (-0.23, 0.408, 0.0)], [(0, 1, 2, 3)], "pierre", ctx.un("ardoise"), coeur=(0.0, 0.0, -1.0), tremble=0.0)
            s.cartes["slate-face"] = (o, u, v)
    else:
        raise SystemExit(f"{entree['id']}: sorte de décor de fête inconnue « {sorte} »")
    if foyer is not None:
        notice["light"] = _lumiere(entree, foyer)
    return s, notice


def fete(entree: dict, ctx) -> list[dict]:
    sorte = entree["sorte"]
    out = []
    etats = {}
    if "bare" in entree.get("etats", []):
        ident = f"{entree['id']}-bare"
        s, notice = _une_fete(sorte, entree, ctx, entree["graine"], True)
        out.append({"id": ident, "atelier": s, "etat": "bare", "de": entree["id"], **notice})
        etats["bare"] = ident
    s, notice = _une_fete(sorte, entree, ctx, entree["graine"], False)
    out.append({"id": entree["id"], "atelier": s, "states": etats, "variants": [], "pourquoi": entree.get("pourquoi"), **notice})
    return out


FAMILLES_FETES = {"fete": fete, "devanture": fete}
