"""Construit les objets d'abandon de Combe-Veilleuse À PART, pour les regarder et les peser: rien n'est livré.

    duo-python etude_objets.py --sortie <dossier> [--compact]

Lit `combe.toml`. Écrit `combe-mobilier.glb` (un nœud par modèle) et `combe.json`, ses entrées de manifeste
et l'allure des bêtes. `--compact`: places en 16 bits et normales en 8, comme le tramway, pour peser ce que
le jeu chargerait. Échoue sur un budget dépassé, une teinte hors du nuancier, un trou, une pièce qui flotte
ou qui en traverse une autre (`../recoltables-aubrune/controle_volumes.py`).
"""

from __future__ import annotations

import json
import os
import sys
import tomllib
from concurrent.futures import ProcessPoolExecutor

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, ".."))
sys.path.insert(0, os.path.join(ICI, "..", "tramway-ville"))
sys.path.insert(0, os.path.join(ICI, "..", "recoltables-aubrune"))

import teintes  # noqa: E402

FICHIER = "combe-mobilier.glb"


def _defauts(travail):
    """Un modèle regardé de tous les côtés, dans son propre processus."""
    from controle_volumes import controler, lire_glb, maillage

    chemin, ident, mural = travail
    gltf, binaire = lire_glb(chemin)
    noeud = next(n for n in gltf["nodes"] if n.get("name") == ident)
    return [f"{ident}: {d}" for d in controler(*maillage(gltf, binaire, noeud), appui_mur=mural)]


def main():
    from combe import ALLURE, SORTES
    from construire import exporter, objet, vider
    from ville import Teintes

    args = sys.argv[1:]
    sortie = args[args.index("--sortie") + 1]
    with open(os.path.join(ICI, "combe.toml"), "rb") as f:
        gabarits = tomllib.load(f)
    fautes = teintes.fautes(gabarits["teintes"])
    t = Teintes({**gabarits["teintes"], **{nom: e["tons"] for nom, e in gabarits["teintes_franches"].items()}})
    vider()
    objets, fiches = [], {}
    for e in gabarits["modeles"]:
        s, notice = SORTES[e["sorte"]]({**e, "ident": e["id"]}, t)
        bas, haut = s.boite()
        if s.triangles > e["budget"]:
            fautes.append(f"{e['id']}: {s.triangles} triangles pour un budget de {e['budget']}")
        taille = {"w": round(float(haut[0] - bas[0]), 3), "d": round(float(haut[2] - bas[2]), 3), "h": round(float(haut[1]), 3)}
        print(f"OBJET {e['id']:<22}{s.triangles:>5} tri (budget {e['budget']})  {taille}")
        objets.append(objet(s, e["id"]))
        fiches[e["id"]] = {"file": FICHIER, "family": "mobilier", "size": taille, "bottom": round(float(bas[1]), 3), "triangles": s.triangles, "budget": e["budget"], "trianglesParMateriau": s.triangles_par_materiau(), "source": "combe-veilleuse", "pourquoi": e["pourquoi"], **notice}
        if s.noeuds:
            fiches[e["id"]]["nodes"] = {nom: {"pivot": [round(c, 4) for c in pivot], **reglages} for nom, _, _, pivot, reglages in s.noeuds}
    os.makedirs(sortie, exist_ok=True)
    chemin = os.path.join(sortie, FICHIER)
    exporter(objets, chemin)
    with ProcessPoolExecutor() as lots:
        for defauts in lots.map(_defauts, [(chemin, e["id"], e.get("mural", False)) for e in gabarits["modeles"]]):
            fautes += defauts
    entier = os.path.getsize(chemin)
    if "--compact" in args:
        from compacter import compacter

        compacter(chemin)
    with open(os.path.join(sortie, "combe.json"), "w", encoding="utf8") as f:
        json.dump({"models": fiches, "allure": ALLURE}, f, ensure_ascii=False, indent=1)
    print(f"ETUDE objets: {len(fiches)} modèles, {sum(f['triangles'] for f in fiches.values())} triangles, {entier} octets, {os.path.getsize(chemin)} écrits, {len(fautes)} erreur(s)")
    for f in fautes:
        print("ERREUR", f)
    if fautes:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
