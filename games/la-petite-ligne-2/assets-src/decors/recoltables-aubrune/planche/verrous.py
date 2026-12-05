"""Planche des douze verrous d'histoire d'Aubrune (2026-12-05): fermé et ouvert côte à côte.

    python3 verrous.py vues <vues.json>
    python3 verrous.py planche <dossier des captures> <sortie.webp>

Mêmes règles que les autres planches (`monter.py`): chaque vue est une image du rendu encré du
jeu, une silhouette de 1,70 m entre les deux états. Une vue par verrou, de trois quarts (lacet
-35, plongée 45: on voit les grilles et les portails de biais, pas par la tranche); +z du modèle,
le côté où l'on bute, est tourné vers la caméra.
"""

import json
import os
import sys

from PIL import Image, ImageDraw

from monter import ENCRE, PAPIER, _objet, _vue, police

VUE = (1100, 620)
VERROUS = [
    ("v1", "willow-fallen", "V1 saule couché (5 x 1 m)"),
    ("v2", "brambles-wall", "V2 ronces de la tranchée (5 x 2 m)"),
    ("v2b", "ash-trunks-fallen", "V2b trois frênes couchés (6 x 2 m, posés sur les rails à 0,27 m)"),
    ("v3", "ford-stones-missing", "V3 gué emporté: file de pierres (5 x 7 m, origine au fond du lit)"),
    ("v4", "gate-padlocked", "V4 portail cadenassé du moulin (4 x 1 m)"),
    ("v5", "forest-barrier", "V5 barrière forestière (4 x 1 m)"),
    ("v6", "gully-washout", "V6 raidillon raviné (3 x 2 m)"),
    ("v7", "cemetery-gate-locked", "V7 grille du cimetière (3 x 1 m)"),
    ("v8", "company-gate", "V8 grille de la Compagnie (5 x 1 m)"),
    ("v9", "footbridge-bare", "V9 passerelle sans tablier (4 x 10 m)"),
    ("v10", "stair-door-chained", "V10 porte de l'escalier, chaîne de l'autre côté (3 x 1 m)"),
    ("v11", "wicket-latched", "V11 portillon au loquet (3 x 1 m)"),
    ("n19", "wicket-mill", "N19 portillon de la berge du moulin (2 x 1 m)"),
]


def vues():
    liste = []
    for nom, modele, titre in VERROUS:
        objets = [
            _objet(modele, 11.0, 12.0, "fermé", cle="f", dy=1.2),
            _objet(f"{modele}-open", 18.5, 12.0, "ouvert", cle="o", dy=1.2),
        ]
        gens = [{"x": 14.75, "z": 12.8, "cap": 0.3}]
        large = 19 if modele in ("ford-stones-missing", "footbridge-bare") else 15
        v = _vue(nom, titre, objets, gens, centre=[14.75, 12.0], large=large, lacet=-35, plongee=45, cibleY=0.6)
        v["largeur"], v["hauteur"] = VUE
        liste.append(v)
    return liste


def planche(dossier, sortie):
    liste = vues()
    marge, bandeau, titre = 16, 34, 96
    colonnes = 2
    rangs = (len(liste) + colonnes - 1) // colonnes
    largeur = marge + colonnes * (VUE[0] + marge)
    hauteur = titre + rangs * (VUE[1] + bandeau + marge)
    image = Image.new("RGB", (largeur, hauteur), PAPIER)
    d = ImageDraw.Draw(image)
    d.text((marge, 14), "Verrous d'histoire d'Aubrune (2026-12-05): fermé à gauche, ouvert à droite", font=police(36, True), fill=ENCRE)
    d.text((marge, 60), "Rendu encré du jeu (InkKit), silhouette de 1,70 m; +z (le côté où l'on bute) vers la caméra.", font=police(20), fill=ENCRE)
    for k, vue in enumerate(liste):
        x = marge + (k % colonnes) * (VUE[0] + marge)
        y = titre + (k // colonnes) * (VUE[1] + bandeau + marge)
        try:
            image.paste(Image.open(os.path.join(dossier, f"{vue['nom']}.png")).convert("RGB"), (x, y))
        except OSError:
            d.rectangle((x, y, x + VUE[0], y + VUE[1]), outline=ENCRE)
        d.text((x + 4, y + VUE[1] + 6), vue["titre"], font=police(18, True), fill=ENCRE)
    image.save(sortie, quality=88)
    print(f"PLANCHE {sortie}: {image.size[0]} x {image.size[1]}")


def main():
    if sys.argv[1] == "vues":
        with open(sys.argv[2], "w", encoding="utf8") as f:
            json.dump(vues(), f, ensure_ascii=False, indent=1)
            f.write("\n")
    else:
        planche(sys.argv[2], sys.argv[3])


if __name__ == "__main__":
    main()
