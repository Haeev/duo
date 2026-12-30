"""Construit le mobilier de ville depuis `mobilier-ville.toml` (Blender 5.2, par duo-python).

    duo-python construire_ville.py --sortie <assets/commun/decors> --meubles <donnees/commun/meubles>

Un GLB (`ville-mobilier.glb`, lu à l'arrivée en ville), et un par `fichier` donné à un modèle
(`commun-voie.glb`: ce qu'Aubrune pose aussi, donc lu au lancement): un nœud racine par modèle, nommé par son identifiant, une primitive
par matériau (noms de la table `materials` du manifeste, jamais de nouveau nom ici), teinte dans
`COLOR_0`, normales imposées. Le manifeste commun `decors.json` reçoit les entrées de cette chaîne
(`source: "mobilier-ville"`); celles des autres chaînes, la table `materials` et les cultures
restent telles quelles (les modèles d'Aubrune ne changent pas d'un octet).

Contrôles (la construction échoue sinon): budget de triangles, emprise dans les cases déclarées,
rien sous le sol, matériaux connus du manifeste, fiche de meuble qui cite le modèle.
"""

from __future__ import annotations

import json
import os
import sys
import tomllib

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, "..", "recoltables-aubrune"))
sys.path.insert(0, os.path.join(ICI, "..", ".."))

import bpy  # noqa: E402
import manifestes  # noqa: E402  (`assets-src/`)

from construire import exporter, objet, vider  # noqa: E402  (chaîne des récoltables)
from ville import SORTES, Teintes  # noqa: E402

SOURCE = "mobilier-ville"
FICHIER = "ville-mobilier"
# Ce qui dépasse un peu de ses cases sans gêner (lanterne, brancard): 5 cm.
MARGE = 0.05


def main():
    args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
    opt = {args[i][2:]: args[i + 1] for i in range(0, len(args) - 1, 2) if args[i].startswith("--")}
    with open(os.path.join(ICI, "mobilier-ville.toml"), "rb") as f:
        gabarits = tomllib.load(f)
    sortie = opt["sortie"]
    chemin = os.path.join(sortie, "decors.json")
    with open(chemin, encoding="utf8") as f:
        manifeste = json.load(f)
    connus = set(manifeste["materials"])
    modeles_cites = set()
    for nom in os.listdir(opt["meubles"]):
        if nom.endswith(".json"):
            with open(os.path.join(opt["meubles"], nom), encoding="utf8") as f:
                modeles_cites.add(json.load(f).get("model"))
    teintes = Teintes(gabarits["teintes"])
    bpy.context.preferences.filepaths.save_version = 0
    vider()
    par_fichier, fiches, erreurs = {}, {}, 0
    for e in gabarits["modeles"]:
        if e["sorte"] not in SORTES:
            raise SystemExit(f"{e['id']}: sorte inconnue « {e['sorte']} »")
        s, notice = SORTES[e["sorte"]](e, teintes)
        bas, haut = s.boite()
        w, d = e["cases"]
        fautes = []
        if s.triangles > e["budget"]:
            fautes.append(f"{s.triangles} triangles pour un budget de {e['budget']}")
        if bas[1] < -1e-6:
            fautes.append(f"descend sous le sol ({bas[1]:.3f} m)")
        if bas[0] < -w / 2 - MARGE or haut[0] > w / 2 + MARGE or bas[2] < -d / 2 - MARGE or haut[2] > d / 2 + MARGE:
            fautes.append(f"sort de ses {w} x {d} cases: x {bas[0]:.2f} à {haut[0]:.2f}, z {bas[2]:.2f} à {haut[2]:.2f}")
        inconnus = set(s.triangles_par_materiau()) - connus
        if inconnus:
            fautes.append(f"matériaux absents du manifeste: {sorted(inconnus)}")
        if e["id"] not in modeles_cites:
            fautes.append("aucune fiche de meuble ne cite ce modèle (donnees/commun/meubles)")
        etat = "ok" if not fautes else "; ".join(fautes)
        erreurs += bool(fautes)
        taille = {"w": round(float(haut[0] - bas[0]), 3), "d": round(float(haut[2] - bas[2]), 3), "h": round(float(haut[1]), 3)}
        print(f"VILLE {e['id']:<22} {s.triangles:>5} tri (budget {e['budget']})  {taille}  {etat}")
        fichier = e.get("fichier", FICHIER)
        par_fichier.setdefault(fichier, []).append(objet(s, e["id"]))
        fiche = {
            "file": f"{fichier}.glb",
            "family": "mobilier",
            "source": SOURCE,
            "triangles": s.triangles,
            "trianglesParMateriau": s.triangles_par_materiau(),
            "budget": e["budget"],
            "size": taille,
            "bottom": round(float(bas[1]), 4),
            "pourquoi": e["pourquoi"],
            **notice,
        }
        fiches[e["id"]] = fiche
    for fichier, objets in par_fichier.items():
        glb = os.path.join(sortie, f"{fichier}.glb")
        exporter(objets, glb)
        print(f"FICHIER {fichier}.glb: {len(objets)} modèles, {os.path.getsize(glb) // 1024} Ko")
    for ident in [i for i, m in manifeste["models"].items() if m.get("source") == SOURCE]:
        del manifeste["models"][ident]
    for ident, fiche in fiches.items():
        if ident in manifeste["models"]:
            print(f"VILLE {ident}: identifiant déjà pris par une autre chaîne du manifeste")
            erreurs += 1
            continue
        manifeste["models"][ident] = fiche
    manifestes.ecrire(chemin, manifeste, trier=True)
    total = sum(f["triangles"] for f in fiches.values())
    print(f"CONSTRUCTION mobilier-ville: {len(fiches)} modèles, {total} triangles, {erreurs} erreur(s)")
    if erreurs:
        sys.exit(1)


if __name__ == "__main__":
    main()
