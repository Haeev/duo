"""Construit le chantier de l'ouest et la boîte à livres depuis `chantier-ville.toml` (Blender, par duo-python).

    duo-python construire_chantier.py --sortie <assets/commun/decors> --meubles <donnees/commun/meubles>

Écrit `ville-chantier.glb` et ses entrées du manifeste `decors.json` (`source: "chantier-ville"`);
les autres entrées ne changent pas. Entrées réduites à ce que le jeu et les tests lisent: le
manifeste pèse dans le code principal. Échoue sur un budget dépassé, un modèle hors de ses cases ou
sous le sol, un matériau inconnu. Un modèle que rien ne cite encore est dit, sans arrêter: le
chantier hors carte (`beyond`) se pose dans un autre lot.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import tomllib

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, "..", ".."))

import manifestes  # noqa: E402  (`assets-src/`)
from chantier import SORTES, Teintes  # noqa: E402  (ouvre aussi le chemin des chaînes voisines)

from construire import exporter, objet, vider  # noqa: E402  (chaîne des récoltables)

sys.path.insert(0, os.path.join(ICI, "..", "tramway-ville"))

from compacter import compacter  # noqa: E402  (places sur 16 bits, normales sur 8: 40 % de poids en moins, même image)

SOURCE = "chantier-ville"
FICHIER = "ville-chantier.glb"
MARGE = 0.05
POIDS_MAX = 125_000  # le plafond qui compte est celui des décors de la ville: 2,5 Mio, 6 fichiers


def lire(*chemin):
    with open(os.path.join(ICI, *chemin), "rb") as f:
        return tomllib.load(f)


def main():
    options = argparse.ArgumentParser()
    options.add_argument("--sortie", required=True)
    options.add_argument("--meubles", required=True)
    opt = options.parse_args()
    gabarits = lire("chantier-ville.toml")
    teintes = Teintes({**lire("..", "mobilier-ville", "mobilier-ville.toml")["teintes"], **lire("..", "mobilier-ville-2", "mobilier-ville-2.toml")["teintes"], **gabarits["teintes"]})
    chemin = os.path.join(opt.sortie, "decors.json")
    with open(chemin, encoding="utf8") as f:
        manifeste = json.load(f)
    cites = set()
    for nom in os.listdir(opt.meubles):
        if nom.endswith(".json"):
            with open(os.path.join(opt.meubles, nom), encoding="utf8") as f:
                cites.add(json.load(f).get("model"))
    autres = {i: m for i, m in manifeste["models"].items() if m.get("source") != SOURCE}
    vider()
    objets, fiches, erreurs = [], {}, 0
    for e in gabarits["modeles"]:
        s, notice = SORTES[e["sorte"]](e, teintes)
        bas, haut = s.boite()
        w, d = e["cases"]
        fautes = []
        if s.triangles > e["budget"]:
            fautes.append("budget dépassé")
        if bas[1] < -1e-6:
            fautes.append(f"descend sous le sol ({bas[1]:.3f} m)")
        if max(-bas[0], haut[0]) > w / 2 + MARGE or max(-bas[2], haut[2]) > d / 2 + MARGE:
            fautes.append(f"sort de ses {w} x {d} cases: {bas.round(2)} à {haut.round(2)}")
        if set(s.triangles_par_materiau()) - set(manifeste["materials"]):
            fautes.append("matériau absent du manifeste")
        if e["id"] not in cites and "stateOf" not in notice:
            print(f"VILLE {e['id']}: aucune fiche de meuble ne cite encore ce modèle")
        if e["id"] in autres:
            fautes.append("identifiant déjà pris par une autre chaîne")
        erreurs += bool(fautes)
        taille = {"w": round(float(haut[0] - bas[0]), 3), "d": round(float(haut[2] - bas[2]), 3), "h": round(float(haut[1]), 3)}
        print(f"VILLE {e['id']:<22} {s.triangles:>5} tri (budget {e['budget']})  {taille}  {'; '.join(fautes) or 'ok'}")
        objets.append(objet(s, e["id"]))
        fiches[e["id"]] = {
            "file": FICHIER, "family": "mobilier", "source": SOURCE, "triangles": s.triangles,
            "budget": e["budget"], "size": taille, "pourquoi": e["pourquoi"], **notice,
        }
    exporter(objets, os.path.join(opt.sortie, FICHIER))
    compacter(os.path.join(opt.sortie, FICHIER))
    poids = os.path.getsize(os.path.join(opt.sortie, FICHIER))
    erreurs += poids > POIDS_MAX
    manifeste["models"] = {**autres, **fiches}
    manifestes.ecrire(chemin, manifeste, trier=True)
    print(f"FICHIER {FICHIER}: {poids} octets (budget {POIDS_MAX})")
    print(f"CONSTRUCTION {SOURCE}: {len(fiches)} modèles, {sum(f['triangles'] for f in fiches.values())} triangles, {erreurs} erreur(s)")
    if erreurs:
        sys.exit(1)


if __name__ == "__main__":
    main()
