"""Construit les maisons abandonnées de Combe-Veilleuse À PART, pour les regarder et les peser: rien n'est livré.

    duo-python etude_maisons.py --sortie <dossier> [--seulement d1,g8b]

Lit `maisons/*.json` (fiches de bâtiment, plus un champ `abandon`) et `teintes-batiments.json`. Écrit un GLB
par maison et `batiments.json`, au format que le jeu lit. Échoue sur une fiche impossible, un budget
dépassé, un trou qui montre le dehors ou une teinte hors du nuancier du lieu.
"""

from __future__ import annotations

import json
import os
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, ICI)

import abandon  # noqa: E402  (branche aussi le dossier de la chaîne des bâtiments)
import assembleur  # noqa: E402
import construire  # noqa: E402
from atelier import MATERIAUX  # noqa: E402
from teintes import fautes as fautes_de_teinte  # noqa: E402

def main():
    args = sys.argv[1:]
    sortie = args[args.index("--sortie") + 1]
    seules = set(args[args.index("--seulement") + 1].split(",")) if "--seulement" in args else None
    with open(os.path.join(ICI, "teintes-batiments.json"), encoding="utf8") as f:
        nuancier = json.load(f)
    fautes = fautes_de_teinte({k: v for k, v in nuancier.items() if k != "note"})
    os.makedirs(sortie, exist_ok=True)
    manifeste = {"format": "duo-batiments/1", "lieu": nuancier["lieu"], "materiaux": list(MATERIAUX), "batiments": {}}
    for nom in sorted(os.listdir(os.path.join(ICI, "maisons"))):
        fiche = construire.lire_fiche(os.path.join(ICI, "maisons", nom))
        ident = fiche["id"]
        if seules and ident not in seules:
            continue
        try:
            for economie in range(4):
                s, notice = abandon.assembler(fiche, nuancier, economie)
                if s.triangles <= fiche["budget"]:
                    break
        except assembleur.FicheInvalide as erreur:
            fautes.append(f"{ident}: {erreur}")
            continue
        if s.triangles > fiche["budget"]:
            fautes.append(f"{ident}: {s.triangles} triangles pour un budget de {fiche['budget']}")
        construire.vider()
        chemin = os.path.join(sortie, f"{ident}.glb")
        construire.exporter([construire.objet(s, ident)], chemin)
        octets = os.path.getsize(chemin)
        # Personne n'habite là: aucune baie n'éclaire, ni dedans ni dehors.
        manifeste["batiments"][ident] = {"fichier": f"{ident}.glb", "noeud": ident, "nom": fiche["nom"], "emprise": fiche["emprise"], "triangles": s.triangles, "octets": octets, **notice, "budget": fiche["budget"], "fenetres": [], "lueurs": []}
        print(f"MAISON {ident:<4} {s.triangles:>5} tri (budget {fiche['budget']}, économie {economie})  {octets // 1024:>4} Ko  faîte {notice['hauteur']} m  {' | '.join(s.signalements)}")
    with open(os.path.join(sortie, "batiments.json"), "w", encoding="utf8") as f:
        json.dump(manifeste, f, ensure_ascii=False, indent=1)
    ensemble = manifeste["batiments"].values()
    print(f"ETUDE maisons: {len(ensemble)} maisons, {sum(b['triangles'] for b in ensemble)} triangles, {sum(b['octets'] for b in ensemble)} octets, {len(fautes)} erreur(s)")
    for f in fautes:
        print("ERREUR", f)
    if fautes:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
