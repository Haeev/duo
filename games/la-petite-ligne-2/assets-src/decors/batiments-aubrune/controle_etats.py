"""Contrôle des états des bâtiments (`etats` des fiches), sans Blender (lancé par les tests).

    python3 controle_etats.py <dossier des fiches>

1. Chaque état de chaque fiche s'assemble, garde les mêmes baies que le modèle de base (mêmes
   trous dans les murs, aux mêmes places: emprise, porte et collisions inchangées), et un état
   éteint n'a aucune baie éclairée.
2. Une fiche factice montre la règle: l'état ferme les volets sans déplacer une baie; il est
   refusé s'il change une baie (fenêtre en vitrine), s'il n'en donne pas autant que la fiche, s'il
   retire une option que la fiche n'a pas ou s'il a un champ inconnu, s'il pose des volets sur
   une baie qui n'en a pas ou des planches sur une baie à volets; l'état garde les faces de la
   base hors habillage (même tremblé). Écrit `ok` à la fin, ou la liste des fautes.
"""

from __future__ import annotations

import copy
import json
import os
import sys
from collections import Counter

import numpy as np

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)

import assembleur as A  # noqa: E402
import pieces as P  # noqa: E402

FAUTES: list[str] = []


def baies(fiche: dict, nuancier: dict, etat: str | None):
    """Assemble une fiche (ou un de ses états) et rend ses trous de baies et sa notice."""
    trous: list[tuple[float, ...]] = []
    originaux = (P.trou_fenetre, P.trou_vitrine, P.trou_porte)

    def garder(f):
        def appel(*a, **k):
            t = f(*a, **k)
            trous.append(tuple(round(float(t[c]), 3) for c in ("x0", "x1", "y0", "y1")))
            return t

        return appel

    P.trou_fenetre, P.trou_vitrine, P.trou_porte = (garder(f) for f in originaux)
    try:
        s, notice = A.assembler(fiche, nuancier, 0, etat)
    finally:
        P.trou_fenetre, P.trou_vitrine, P.trou_porte = originaux
    return trous, notice, s


def nb_triangles(fiche: dict, nuancier: dict) -> int:
    return A.assembler(fiche, nuancier, 0, None)[0].triangles


def refuse(fiche: dict, nuancier: dict, etat: str, motif: str, quoi: str) -> None:
    try:
        A.assembler(fiche, nuancier, 0, etat)
    except A.FicheInvalide as erreur:
        if motif not in str(erreur):
            FAUTES.append(f"{quoi}: refusé pour une autre raison: {erreur}")
        return
    FAUTES.append(f"{quoi}: accepté, il devait être refusé")


def main() -> None:
    with open(os.path.join(ICI, "teintes.json"), encoding="utf8") as f:
        nuancier = json.load(f)
    dossier = sys.argv[1]
    for nom in sorted(os.listdir(dossier)):
        if not nom.endswith(".json"):
            continue
        with open(os.path.join(dossier, nom), encoding="utf8") as f:
            fiche = json.load(f)
        if not fiche.get("etats"):
            continue
        base, _n, _s = baies(fiche, nuancier, None)
        for etat, d in fiche["etats"].items():
            try:
                trous, notice, _s = baies(fiche, nuancier, etat)
            except A.FicheInvalide as erreur:
                FAUTES.append(f"{fiche['id']} ({etat}): {erreur}")
                continue
            if trous != base:
                FAUTES.append(f"{fiche['id']} ({etat}): les baies ne sont plus celles du modèle de base")
            if d.get("eteint") and (notice["fenetres"] or notice["lueurs"]):
                FAUTES.append(f"{fiche['id']} ({etat}): état éteint, mais des baies éclairées")

    # Fiche factice: une maison à deux fenêtres, une enseigne, et son état « endormi ».
    factice = {
        "id": "maison-factice",
        "emprise": {"largeur": 7, "profondeur": 6},
        "niveaux": 2,
        "finition": "crepi",
        "toit": {"forme": "deux-pans", "pente": 40},
        "porte": {"facade": "sud", "position": 0.5, "modele": "pleine"},
        "facades": {"sud": {"rdc": ["fenetre", "porte", "fenetre"], "etage": ["fenetre", "fenetre"]}},
        "options": [{"piece": "enseigne", "forme": "potence", "facade": "sud", "position": 0.9}],
        "etats": {
            "endormi": {
                "pourquoi": "maison factice fermée",
                "ouvertures": {"sud": {"rdc": ["fenetre-close", "porte", "fenetre-close"], "etage": ["fenetre-close", "fenetre-close"]}},
                "sans": ["enseigne"],
                "eteint": True,
            }
        },
    }
    base, nb, sb = baies(factice, nuancier, None)
    trous, ne, se = baies(factice, nuancier, "endormi")
    if trous != base:
        FAUTES.append("factice: l'état a déplacé une baie")
    if not nb["fenetres"] or ne["fenetres"] or ne["lueurs"]:
        FAUTES.append("factice: la base doit éclairer, l'état endormi jamais")
    if se.triangles >= sb.triangles:
        FAUTES.append("factice: volets clos et enseigne retirée devraient coûter moins de triangles")
    # Un état ne diffère de la base que par son habillage (mêmes tremblés ailleurs): c'est ce qui
    # rend sa surcouche légère (`etats_legers.py`).
    def cles(atelier):
        return Counter((f[0], f[1], np.round(f[2], 6).tobytes()) for f in atelier.faces)

    cb, ce = cles(sb), cles(se)
    communes = sum((cb & ce).values())
    if communes < 0.85 * sum(cb.values()):
        FAUTES.append(f"factice: l'état ne garde que {communes} faces sur {sum(cb.values())} de la base (tremblé décalé?)")
    mauvais = copy.deepcopy(factice)
    mauvais["facades"]["sud"]["rdc"] = ["fenetre-nue", "porte", "fenetre"]
    refuse(mauvais, nuancier, "endormi", "une baie sans volets se cloue", "volets clos sur une baie sans volets")
    mauvais["etats"]["endormi"]["ouvertures"]["sud"]["rdc"] = ["fenetre-clouee", "porte", "fenetre-clouee"]
    refuse(mauvais, nuancier, "endormi", "une baie à volets se ferme", "planches sur une baie à volets")
    cloue = copy.deepcopy(mauvais)
    cloue["etats"]["endormi"] = {"pourquoi": "baie nue condamnée", "ouvertures": {"sud": {"rdc": ["fenetre-clouee", "porte", "fenetre"]}}}
    try:
        _t, nc, sc = baies(cloue, nuancier, "endormi")
        if len(nc["fenetres"]) != 1 or sc.triangles <= nb_triangles(cloue, nuancier):
            FAUTES.append("factice: une baie clouée doit ajouter ses planches et ne plus éclairer")
    except A.FicheInvalide as erreur:
        FAUTES.append(f"factice: baie nue clouée refusée à tort: {erreur}")
    mauvais = copy.deepcopy(factice)
    mauvais["etats"]["endormi"]["ouvertures"]["sud"]["rdc"] = ["vitrine", "porte", "fenetre-close"]
    refuse(mauvais, nuancier, "endormi", "ne peut pas devenir", "baie changée")
    mauvais = copy.deepcopy(factice)
    mauvais["etats"]["endormi"]["ouvertures"]["sud"]["rdc"] = ["fenetre-close", "porte"]
    refuse(mauvais, nuancier, "endormi", "baies pour", "baie oubliée")
    mauvais = copy.deepcopy(factice)
    mauvais["etats"]["endormi"]["sans"] = ["auvent"]
    refuse(mauvais, nuancier, "endormi", "n'a pas cette option", "option absente")
    mauvais = copy.deepcopy(factice)
    mauvais["etats"]["endormi"]["volets"] = "fermes"
    refuse(mauvais, nuancier, "endormi", "champ inconnu", "champ inconnu")
    refuse(factice, nuancier, "fantome", "état inconnu", "état absent de la fiche")

    if FAUTES:
        print("\n".join(FAUTES))
        sys.exit(1)
    print("ok")


if __name__ == "__main__":
    main()
