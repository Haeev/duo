"""Construit le tramway d'Hautefonte depuis `tramway-ville.toml` (Blender 5.2, par duo-python).

    duo-python construire_tramway.py --sortie <assets/commun/decors>

Un GLB (`ville-tramway.glb`): un nœud racine par modèle, ses parties mobiles en nœuds enfants, une
primitive par matériau (noms de la table `materials` du manifeste). Le manifeste commun
`decors.json` reçoit les entrées de cette chaîne (`source: "tramway-ville"`); tout le reste du
fichier garde ses octets.

Contrôles (la construction échoue sinon, avant d'écrire quoi que ce soit au manifeste): budgets,
boîtes annoncées, matériaux connus, noms des parties mobiles, course des portières et des marches
sans rien traverser, archet à 1,00 m de son origine, noms et poids relus dans le GLB écrit.
"""

from __future__ import annotations

import json
import os
import sys
import tomllib

sys.dont_write_bytecode = True  # les dossiers voisins sont en lecture seule pour cette chaîne
ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)
sys.path.insert(0, os.path.join(ICI, "..", ".."))

import bpy  # noqa: E402, F401
import numpy as np  # noqa: E402

import manifestes  # noqa: E402  (`assets-src/`)
import tramway as tr  # noqa: E402  (pose les chemins des chaînes voisines)
from compacter import SEPARATEUR, _lire, compacter  # noqa: E402
from construire import exporter, objet, vider  # noqa: E402  (chaîne des récoltables)
from ville import Teintes  # noqa: E402  (mobilier de ville)

SOURCE = "tramway-ville"
FICHIER = "ville-tramway"
POIDS_MAX = 150 * 1024
ECART = 0.01
MOBILES = {
    "motrice": ["portes-gauche", "portes-droite", "marchepied-gauche", "marchepied-droite", "pantographe", "girouette-a", "girouette-b", "numero-7"],
    "remorque": ["portes-gauche", "portes-droite", "marchepied-gauche", "marchepied-droite"],
}


def boite_de(tris):
    p = np.concatenate([t[1] for t in tris])
    return p.min(0), p.max(0)


def traversees(s, debut: int, fin: int, depart, arrivee):
    """Triangles fixes que la boîte balayée de `depart` à `arrivee` rencontre (mêmes boîtes que les
    pièces, faites de pavés droits; un jour de 1 mm est toléré)."""
    bas = np.minimum(depart[0], arrivee[0]) + 0.001
    haut = np.maximum(depart[1], arrivee[1]) - 0.001
    n = 0
    for i, (_, p, _, _) in enumerate(s.tris):
        if debut <= i < fin:
            continue
        n += bool(np.all(p.min(0) < haut) and np.all(p.max(0) > bas))
    return n


def fautes_mobiles(s, sorte: str) -> list[str]:
    fautes = []
    noms = [n[0] for n in s.noeuds]
    attendus = MOBILES.get(sorte, [])
    if sorted(noms) != sorted(attendus):
        fautes.append(f"parties mobiles {noms} au lieu de {attendus}")
    for nom, debut, fin, pivot, _ in s.noeuds:
        tris = s.tris[debut:fin]
        if nom == "pantographe":
            bas, haut = boite_de(tris)
            if abs(haut[1] - pivot[1] - 1.0) > 1e-6 or abs(bas[1] - pivot[1]) > 1e-6:
                fautes.append(f"pantographe de {bas[1] - pivot[1]:.3f} à {haut[1] - pivot[1]:.3f} m au-dessus de son origine")
            continue
        if not nom.startswith(("portes", "marchepied")):
            continue
        pas = np.array((0, 0, -tr.COURSE)) if nom.startswith("portes") else np.array((tr.SORTIE * (1 if nom.endswith("gauche") else -1), 0, 0))
        for z in tr.PORTES:
            piece = [t for t in tris if abs(t[1][:, 2].mean() - z) < 0.7]
            bas, haut = boite_de(piece)
            touches = traversees(s, debut, fin, (bas, haut), (bas + pas, haut + pas))
            if touches:
                fautes.append(f"{nom}, portière z = {z}: {touches} triangles sur sa course")
    return fautes


def main():
    args = sys.argv[1:]
    opt = {args[i][2:]: args[i + 1] for i in range(0, len(args) - 1, 2) if args[i].startswith("--")}
    with open(os.path.join(ICI, "tramway-ville.toml"), "rb") as f:
        gabarits = tomllib.load(f)
    with open(os.path.join(ICI, "..", "mobilier-ville", "mobilier-ville.toml"), "rb") as f:
        nuancier = tomllib.load(f)["teintes"]
    teintes = Teintes({**nuancier, **gabarits["teintes"]})
    chemin = os.path.join(opt["sortie"], "decors.json")
    with open(chemin, encoding="utf8") as f:
        connus = set(json.load(f)["materials"])
    vider()
    objets, fiches, erreurs = [], {}, 0
    for e in gabarits["modeles"]:
        if e["sorte"] not in tr.SORTES:
            raise SystemExit(f"{e['id']}: sorte inconnue « {e['sorte']} »")
        s, notice = tr.SORTES[e["sorte"]](e, teintes)
        bas, haut = s.boite()
        fautes = fautes_mobiles(s, e["sorte"])
        if s.triangles > e["budget"]:
            fautes.append(f"{s.triangles} triangles pour un budget de {e['budget']}")
        mesures = [float(c) for paire in zip(bas, haut) for c in paire]
        if any(abs(a - b) > ECART for a, b in zip(mesures, e["mesures"])):
            fautes.append(f"boîte {[round(c, 3) for c in mesures]} au lieu de {e['mesures']}")
        inconnus = set(s.triangles_par_materiau()) - connus
        if inconnus:
            fautes.append(f"matériaux absents du manifeste: {sorted(inconnus)}")
        fiche = {
            "file": f"{FICHIER}.glb",
            "family": e["famille"],
            "source": SOURCE,
            "triangles": s.triangles,
            "trianglesParMateriau": s.triangles_par_materiau(),
            "budget": e["budget"],
            "size": {"w": round(float(haut[0] - bas[0]), 3), "d": round(float(haut[2] - bas[2]), 3), "h": round(float(haut[1]), 3)},
            "bottom": round(float(bas[1]), 4),
            "pourquoi": e["pourquoi"],
            **notice,
        }
        if s.noeuds:
            fiche["nodes"] = {nom: {"pivot": [round(c, 4) for c in pivot], **reglages} for nom, _, _, pivot, reglages in s.noeuds}
        fiches[e["id"]] = fiche
        print(f"TRAMWAY {e['id']:<18} {s.triangles:>5} tri (budget {e['budget']})  {fiche['size']}  {'ok' if not fautes else '; '.join(fautes)}")
        erreurs += bool(fautes)
        s.noeuds = [(f"{e['id']}{SEPARATEUR}{n[0]}", *n[1:]) for n in s.noeuds]
        objets.append(objet(s, e["id"]))
    if erreurs:
        print(f"CONSTRUCTION tramway-ville: {erreurs} erreur(s), rien n'est écrit")
        sys.exit(1)
    glb = os.path.join(opt["sortie"], f"{FICHIER}.glb")
    essai = glb + ".essai.glb"
    exporter(objets, essai)
    compacter(essai)
    gltf, _ = _lire(essai)
    for ident, fiche in fiches.items():
        racine = next((n for n in gltf["nodes"] if n.get("name") == ident), {})
        enfants = {gltf["nodes"][k]["name"] for k in racine.get("children", []) if "name" in gltf["nodes"][k]}
        if not racine or enfants != set(fiche.get("nodes", {})):
            print(f"TRAMWAY {ident}: nœuds du GLB {sorted(enfants)}")
            erreurs += 1
    poids = os.path.getsize(essai)
    if poids > POIDS_MAX:
        print(f"FICHIER trop lourd: {poids} octets")
        erreurs += 1
    if erreurs:
        os.remove(essai)
        sys.exit(1)
    os.replace(essai, glb)
    print(f"FICHIER {FICHIER}.glb: {len(objets)} modèles, {poids} octets")
    # Relu au dernier moment: les autres chaînes écrivent aussi ce fichier.
    with open(chemin, encoding="utf8") as f:
        manifeste = json.load(f)
    modeles = {i: m for i, m in manifeste["models"].items() if m.get("source") != SOURCE}
    pris = sorted(set(modeles) & set(fiches))
    if pris:
        raise SystemExit(f"identifiants déjà pris par une autre chaîne: {pris}")
    manifeste["models"] = {**modeles, **fiches}
    manifestes.ecrire(chemin, manifeste, trier=True)
    print(f"CONSTRUCTION tramway-ville: {len(fiches)} modèles, {sum(f['triangles'] for f in fiches.values())} triangles, 0 erreur(s)")


if __name__ == "__main__":
    main()
