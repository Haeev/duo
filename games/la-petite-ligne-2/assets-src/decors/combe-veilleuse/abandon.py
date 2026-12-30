"""L'abandon des maisons: un complément au jeu de pièces des bâtiments (numpy seul).

Il ne copie ni l'assembleur ni ses pièces (`../batiments-aubrune/`), et ne les modifie pas: `poser`
branche, le temps d'une étude, des habillages de baies, deux portes et un pan de toit crevé. À la
livraison, ces fonctions rejoignent `pieces.py` et `toits.py` (voir `decors-abandon.md`).

Le champ `abandon` d'une fiche:
  trous      [{pan, u, bas, large, haut, faite}] un toit crevé: façade du pan, milieu du trou le long
             de l'égout (m depuis le milieu), bas du trou au-dessus de l'égout, largeur, hauteur le long
             de la pente; `faite`: le trou emporte le faîtage au-dessus de lui
  manque     part des tuiles tombées (la volige se voit); glisse: part des tuiles qui ont glissé
  creux      le faîtage s'est creusé d'autant au milieu (m)
  gouttiere  façade dont la gouttière pend d'un bout
"""

from __future__ import annotations

import math
import os
import sys
from contextlib import contextmanager

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
BATIMENTS = os.path.join(ICI, "..", "batiments-aubrune")
sys.path.insert(0, BATIMENTS)

import assembleur  # noqa: E402
import pieces as P  # noqa: E402
import toits as R  # noqa: E402
from atelier import at, choix, penche, tirage  # noqa: E402

ENCRE = (0x10 / 255, 0x18 / 255, 0x1A / 255)
GRENIER = (0x25 / 255, 0x2B / 255, 0x2C / 255)

# Baies de plus: même encombrement que `fenetre-close`, donc un état peut passer de l'une à l'autre.
BAIES = {
    "fenetre-pendue": dict(l=0.95, h=1.25, bas=1.0, enc=1.9, volets="pendu"),
    "fenetre-guingois": dict(l=0.95, h=1.25, bas=1.0, enc=1.5, volets="guingois"),
    "fenetre-etoile": dict(l=0.95, h=1.25, bas=1.0, enc=1.5, volets="etoile"),
}

_courant: dict = {}


# ------------------------------------------------------------------------------- baies et portes
def _vantail(s, T, l, h, matrice, graine):
    """Un volet de deux planches et ses deux traverses, dans le repère de `matrice` (centre)."""
    with s.groupe(matrice):
        for i in (-1, 1):
            s.box(l / 2 - 0.01, h, 0.05, at(i * l / 4, penche(graine + i, 0.015), 0), "volet", T.volet if i > 0 else P.fonce(T.volet, 0.9), grain="y", tremble=0.006, sans="y-")
        for y in (-0.3, 0.3):
            s.box(l - 0.06, 0.08, 0.02, at(0, h * y, 0.036), "metal", T.fer, tremble=0.003, sans="z-y-")


def _etoile(s, largeur, hauteur, graine):
    """Une vitre cassée en étoile: un trou d'encre à pointes et deux fêlures claires."""
    cx, cy = largeur * 0.24, hauteur * 0.5
    pts = []
    for k in range(10):
        a = k * math.tau / 10 + penche(graine + k, 0.12)
        r = (0.19 if k % 2 == 0 else 0.075) * (0.85 + tirage(graine + k * 3) * 0.3)
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r * 1.2))
    z = -P.CREUX_FENETRE + 0.004
    # L'étoile n'est pas convexe: un éventail de triangles autour de son milieu.
    s.peau([([(cx, cy, z), (*pts[k], z), (*pts[(k + 1) % 10], z)], (0, 0, 1)) for k in range(10)], at(0, 0, 0), "metal", ENCRE)
    for a, long in ((2.4, 0.36), (-0.7, 0.3)):
        s.box(long, 0.016, 0.004, at(cx + math.cos(a) * (long / 2 + 0.1), cy + math.sin(a) * (long / 2 + 0.1), z, 0, 0, a), "metal", (0.5, 0.55, 0.54), tremble=0.0, sans="z-y-x-x+")


def fenetre(origine):
    def dessiner(s, T, largeur=0.95, hauteur=1.25, volets="ouverts", linteau="bois", graine=0):
        if volets not in ("pendu", "guingois", "etoile"):
            origine(s, T, largeur, hauteur, volets, linteau, graine)
        else:
            origine(s, T, largeur, hauteur, "aucun", linteau, graine)
        lv = largeur / 2
        if volets == "pendu":
            # Un seul gond tient, celui du haut: le volet a pivoté sous son poids, il bat contre le mur.
            cote = 1 if tirage(graine) > 0.5 else -1
            a = -cote * math.radians(24)
            gond = at(cote * (lv + 0.1), hauteur * 0.86, 0.19, 0, 0, a)
            _vantail(s, T, lv, hauteur - 0.06, gond @ at(cote * (lv / 2 - 0.02), -hauteur * 0.36, 0), graine)
            _vantail(s, T, lv, hauteur - 0.06, at(-cote * lv / 2, hauteur / 2, -0.03), graine + 1)
        elif volets == "guingois":
            # Un vantail clos, l'autre entrouvert de vingt degrés autour de son gond.
            _vantail(s, T, lv, hauteur - 0.06, at(-lv / 2, hauteur / 2, -0.03), graine)
            _vantail(s, T, lv, hauteur - 0.06, at(lv, hauteur / 2, -0.01, math.radians(20), 0, -0.03) @ at(-lv / 2, 0, 0), graine + 1)
        elif volets == "etoile":
            _etoile(s, largeur, hauteur, graine)
        # Coulure sous l'appui: l'eau de vingt hivers a noirci l'enduit.
        if T.finition == "crepi" and tirage(graine + 5) < 0.6:
            w, h = largeur * (0.3 + tirage(graine + 6) * 0.3), 0.35 + tirage(graine + 7) * 0.3
            x = penche(graine + 8, largeur * 0.25)
            s.prisme([(x - w / 2, -0.14), (x + w / 2, -0.14), (x + w * 0.2, -0.14 - h), (x - w * 0.25, -0.14 - h * 0.8)], 0.012, at(0, 0, 0.006), T.mur_mat, P.fonce(T.mur[0], 0.72), tremble=0.004, sans="z-", flancs=())

    return dessiner


def porte(origine):
    def dessiner(s, T, modele="pleine", linteau="bois", graine=0, marches=1):
        if modele == "beante":
            # Ouverte vers l'intérieur, sur du noir: les pierres, le linteau, la marche, et le chant du vantail.
            demi = P.PORTE_LARGE / 2
            P.piedroits(s, T, demi + 0.01, 0, P.SEUIL + P.PORTE_HAUT, graine, n=4)
            s.box(P.PORTE_LARGE + 0.9, 0.26, 0.3, at(0, P.SEUIL + P.PORTE_HAUT + 0.13, 0.05, 0, 0, 0.03), "bois", choix(T.bois, graine), grain="x", tremble=0.02, sans="z-y-")
            P.marche(s, T, P.PORTE_LARGE + 0.6, 0.6, graine, marches)
            s.box(0.07, P.PORTE_HAUT - 0.05, 0.08, at(-demi + 0.05, P.SEUIL + P.PORTE_HAUT / 2, -0.055), "volet", T.porte, grain="y", tremble=0.006, sans="z-y-")
            return
        origine(s, T, "pleine" if modele == "condamnee" else modele, linteau, graine, marches)
        if modele == "condamnee":
            # Deux planches en croix, clouées dans les piédroits; la seconde passe devant la première.
            for i, a in enumerate((0.62, -0.5)):
                s.box(1.72, 0.17, 0.03, at(0, P.SEUIL + 1.08, 0.2 + i * 0.034, 0, 0, a), "bois", T.bois_clair[i], grain="x", tremble=0.008, sans="z-" if i else "")

    return dessiner


# ------------------------------------------------------------------------------- toit
def _facade_du_pan(s) -> str:
    """La façade du monde vers laquelle descend le pan en cours."""
    v = s.base[:3, :3] @ np.array([0.0, 0.0, 1.0])
    return ("est" if v[0] > 0 else "ouest") if abs(v[0]) > abs(v[2]) else ("sud" if v[2] > 0 else "nord")


def _coupe(trous, sc, graine, recul):
    """Les intervalles de u ouverts à la hauteur sc, bords déchirés."""
    out = []
    for t in trous:
        if t["bas"] - recul < sc < t["bas"] + t["haut"] + recul:
            # Un trou n'est pas un rectangle: plus large en bas, où le poids des tuiles a tiré.
            f = (sc - t["bas"]) / t["haut"]
            demi = t["large"] / 2 * (1.0 - 0.28 * max(0.0, min(1.0, f)))
            k = round(sc * 10)
            out.append((t["u"] - demi - recul - tirage(graine + k) * 0.22, t["u"] + demi + recul + tirage(graine + k + 50) * 0.22))
    return out


def _reste(u0, u1, ouverts):
    """[u0, u1] privé des intervalles ouverts."""
    morceaux = [(u0, u1)]
    for a, b in ouverts:
        morceaux = [m for x0, x1 in morceaux for m in ((x0, min(x1, a)), (max(x0, b), x1)) if m[1] - m[0] > 0.12]
    return morceaux


def pan(origine):
    def dessiner(s, T, polygone, u_de, s_max, graine, flancs, large=1.0, chevrons=None):
        etat = _courant.get("abandon")
        if not etat:
            return origine(s, T, polygone, u_de, s_max, graine, flancs, large, chevrons)
        trous = [t for t in etat.get("trous", []) if t["pan"] == _facade_du_pan(s)]
        # Volige: entière sans trou; sinon un rectangle dessous, un dessus, et des planches déchirées entre.
        if not trous:
            s.prisme(polygone, R.VOLIGE, at(0, -R.VOLIGE / 2, 0, 0, -math.pi / 2, 0), "bois", T.bois[1], tremble=0.0, sans="z-", flancs=flancs)
        else:
            bas = min(t["bas"] for t in trous)
            haut = min(s_max, max(t["bas"] + t["haut"] for t in trous))
            u0, u1 = u_de(bas)
            bandes = [(0.0, bas, [(u0, u1)])]
            n = max(1, round((haut - bas) / 0.3))
            for i in range(n):
                a, b = bas + (haut - bas) * i / n, bas + (haut - bas) * (i + 1) / n
                bandes.append((a, b, _reste(u0, u1, _coupe(trous, (a + b) / 2, graine, 0.0))))
            if s_max - haut > 0.02:
                bandes.append((haut, s_max, [(u0, u1)]))
            for a, b, restes in bandes:
                for x0, x1 in restes:
                    s.box(x1 - x0, R.VOLIGE, b - a, at((x0 + x1) / 2, -R.VOLIGE / 2, -(a + b) / 2), "bois", T.bois[1], grain="x", tremble=0.0, sans="y-z-" + ("" if a == 0.0 else "z+"))
        rangs = max(1, math.ceil((s_max - 0.12) / R.PAS_RANG))
        for r in range(rangs):
            sc = min(s_max - 0.2, 0.2 + r * R.PAS_RANG + penche(graine + r, 0.015))
            a, b = u_de(sc)
            if b - a < 0.25:
                continue
            for u0, u1 in _reste(a, b, _coupe(trous, sc, graine, 0.1)):
                u, k = u0, int(u0 * 7) if u0 != a else 0
                while u < u1 - 0.02:
                    g = graine + r * 31 + k * 7
                    w = min((0.5 + tirage(g) * 0.75) * large, u1 - u)
                    if u1 - (u + w) < 0.3 * large:
                        w = u1 - u
                    sort = tirage(g + 11)
                    if sort >= etat.get("manque", 0.0):
                        # Une tuile glissée a perdu son clou: elle descend et se met de biais.
                        parti = sort < etat.get("manque", 0.0) + etat.get("glisse", 0.0) and r > 0 and w < 1.1
                        ici = at(u + w / 2, 0.06 + tirage(g + 2) * 0.02 + (0.05 if parti else 0), -sc + (0.13 if parti else 0), penche(g + 5, 0.16) if parti else 0, -0.13, 0)
                        s.box(w - 0.012, 0.075, 0.44, ici, "tuile", choix(T.tuile, g + 3), grain="x", tremble=0.016, sans="y-z-" + ("" if parti or k == 0 or u == u0 else "x-") + ("" if parti or u + w >= u1 - 1e-6 else "x+"))
                    u += w
                    k += 1
        if chevrons is not None:
            a, b = chevrons
            n = max(2, round((b - a) / 0.8))
            for i in range(n):
                u = a + (i + 0.5) * (b - a) / n
                s.box(0.1, 0.13, 0.62, at(u + penche(u + graine, 0.04), -R.VOLIGE - 0.065, -0.31), "bois", choix(T.bois, i + graine), grain="z", tremble=0.008, sans="y-y+z-")
        # Les chevrons du trou: tous ne tiennent plus. L'un est cassé, l'autre manque.
        for t in trous:
            n = max(2, round(t["large"] / 0.55))
            for i in range(n):
                u = t["u"] - t["large"] / 2 + (i + 0.5) * t["large"] / n
                sort = (i + int(graine)) % 4
                if sort == 3 and n > 2:
                    continue
                long = t["haut"] + 0.5
                if sort == 1:
                    long *= 0.55
                centre = t["bas"] - 0.25 + long / 2
                s.box(0.11, 0.13, long, at(u, -R.VOLIGE - 0.07, -centre, 0, -0.05 if sort == 1 else 0, 0), "bois", T.bois_clair[i % 3], grain="z", tremble=0.01, sans="y-")

    return dessiner


def faitieres(origine):
    def dessiner(s, T, p0, p1, graine, rayon=0.2, bout_bas=False):
        coupes = [t for t in (_courant.get("abandon") or {}).get("trous", []) if t.get("faite")]
        if not coupes or abs(p1[1] - p0[1]) > 0.01:
            return origine(s, T, p0, p1, graine, rayon, bout_bas)
        # u d'un pan tourné vers -z court à l'envers de x: le repère du toit garde le signe du pan.
        for x0, x1 in _reste(p0[0], p1[0], [(t["_x"] - t["large"] * 0.42, t["_x"] + t["large"] * 0.42) for t in coupes]):
            origine(s, T, (x0, p0[1], p0[2]), (x1, p1[1], p1[2]), graine, rayon, True)
        return None

    return dessiner


def gouttiere(origine):
    def dessiner(s, T, longueur, graine=0):
        if (_courant.get("abandon") or {}).get("gouttiere") != _facade_du_pan(s):
            return origine(s, T, longueur, graine)
        with s.groupe(at(-longueur / 2, 0, 0) @ at(0, 0, 0.02, 0, 0, -math.radians(3)) @ at(longueur / 2, 0, 0)):
            return origine(s, T, longueur, graine)

    return dessiner


def _grenier(s, T, long, portee, haut, faite, trous, graine):
    """Ce qu'on voit par le trou: le plancher du grenier, l'envers du pan d'en face, les deux pignons,
    et ce qui est tombé. Sans lui, on verrait le sol dehors: les murs n'ont pas d'envers."""
    x, z, y = long / 2 - 0.02, portee / 2 - 0.02, haut + 0.02
    cime = faite - 0.2
    s.peau([([(-x, y, -z), (x, y, -z), (x, y, z), (-x, y, z)], (0, 1, 0))], at(0, 0, 0), "bois", GRENIER)
    for cote in (-1, 1):
        s.peau([([(-x, y, cote * z), (x, y, cote * z), (x, cime, 0), (-x, cime, 0)], (0, -0.5, -cote))], at(0, 0, 0), "metal", ENCRE)
        s.peau([([(cote * x, y, -z), (cote * x, y, z), (cote * x, cime, 0)], (-cote, 0, 0))], at(0, 0, 0), "metal", ENCRE)
    for i, t in enumerate(trous):
        cote = 1 if t["_z"] > 0 else -1
        zt = t["_z"]
        for k in range(5):
            g = graine + i * 40 + k * 3
            s.box(0.35 + tirage(g) * 0.3, 0.07, 0.4, at(t["_x"] + penche(g + 1, t["large"] * 0.32), y + 0.06 + k * 0.045, zt + penche(g + 2, 0.4), penche(g + 3, 1.2), penche(g, 0.2), penche(g + 4, 0.25)), "tuile", choix(T.tuile, g), grain="x", tremble=0.015, sans="y-")
        # Une panne cassée: un bout au plancher, l'autre appuyé au bord du trou.
        s.box(0.15, 0.15, min(2.4, t["haut"] + 0.5), at(t["_x"] + t["large"] * 0.18, y + 0.5, zt - cote * 0.15, 0.5 * cote, 0.32 * cote, 0), "bois", T.bois_clair[1], grain="z", tremble=0.014, sans="")


def toit(origine):
    def dessiner(s, T, forme, long, portee, haut, pente_deg, debord, graine, large=1.0, gouttieres=True):
        etat = _courant.get("abandon")
        if not etat:
            return origine(s, T, forme, long, portee, haut, pente_deg, debord, graine, large, gouttieres)
        trous = etat.get("trous", [])
        if trous and forme != "deux-pans":
            raise assembleur.FicheInvalide("un toit crevé (`abandon.trous`) demande un toit à deux pans")
        p = math.radians(pente_deg)
        s_max = (portee / 2 + debord) / math.cos(p)
        mur = debord / math.cos(p)
        for t in trous:
            with s.groupe(at(0, 0, 0)):
                sens = next((c for c in (1, -1) if _cote_monde(s, c) == t["pan"]), None)
            if sens is None:
                raise assembleur.FicheInvalide(f"trou au pan « {t['pan']} »: ce toit descend vers {_cote_monde(s, 1)} et {_cote_monde(s, -1)}")
            fin = t["bas"] + t["haut"]
            if t["bas"] < mur + 0.15 or fin > s_max or abs(t["u"]) + t["large"] / 2 > long / 2 - 0.35:
                raise assembleur.FicheInvalide(f"trou au pan « {t['pan']} » hors du grenier: bas d'au moins {mur + 0.15:.2f} m, haut sous {s_max:.2f} m, à 35 cm des pignons")
            t["_x"] = sens * t["u"]
            milieu = t["bas"] + t["haut"] / 2
            t["_z"] = sens * min(portee / 2 - 0.9, max(0.3, portee / 2 + debord - milieu * math.cos(p)))
        avant = len(s.faces)
        faite, descentes = origine(s, T, forme, long, portee, haut, pente_deg, debord, graine, large, gouttieres)
        if trous:
            _grenier(s, T, long, portee, haut, faite, trous, graine)
        creux = etat.get("creux", 0.0)
        if creux and forme == "deux-pans":
            # Le faîtage se creuse entre les pignons, qui tiennent; l'égout ne bouge pas.
            inverse = np.linalg.inv(s.base)
            for i in range(avant, len(s.faces)):
                mat, couleur, pts, uv, morceau = s.faces[i]
                loc = pts @ inverse[:3, :3].T + inverse[:3, 3]
                part = np.clip((loc[:, 1] - haut) / (faite - haut), 0, 1.1)
                loc[:, 1] -= creux * part * np.cos(np.clip(loc[:, 0] / (long / 2), -1, 1) * math.pi / 2)
                s.faces[i] = (mat, couleur, loc @ s.base[:3, :3].T + s.base[:3, 3], uv, morceau)
        return faite, descentes

    return dessiner


def _cote_monde(s, sens) -> str:
    with s.groupe(at(0, 0, 0, 0 if sens > 0 else math.pi)):
        return _facade_du_pan(s)


# ------------------------------------------------------------------------------- branchement
@contextmanager
def poser():
    """Branche l'abandon sur l'assembleur, puis le remet exactement comme il était."""
    garde = [(m, n, getattr(m, n)) for m, n in ((P, "fenetre"), (P, "porte"), (R, "pan"), (R, "faitieres"), (R, "gouttiere"), (R, "toit"))]
    ouvertures, vues = dict(assembleur.OUVERTURES), dict(assembleur.VUES)
    try:
        for (m, n, f), habit in zip(garde, (fenetre, porte, pan, faitieres, gouttiere, toit)):
            setattr(m, n, habit(f))
        assembleur.OUVERTURES.update(BAIES)
        assembleur.VUES["fenetre"] = (*vues["fenetre"], *BAIES)
        yield
    finally:
        for m, n, f in garde:
            setattr(m, n, f)
        assembleur.OUVERTURES.clear()
        assembleur.OUVERTURES.update(ouvertures)
        assembleur.VUES.clear()
        assembleur.VUES.update(vues)


def assembler(fiche: dict, nuancier: dict, economie: int = 0):
    """`assembleur.assembler`, plus le champ `abandon` de la fiche."""
    etat = fiche.get("abandon")
    _courant["abandon"] = {**etat, "trous": [dict(t) for t in etat.get("trous", [])]} if etat else None
    try:
        with poser():
            return assembleur.assembler({k: v for k, v in fiche.items() if k != "abandon"}, nuancier, economie)
    finally:
        _courant.clear()
