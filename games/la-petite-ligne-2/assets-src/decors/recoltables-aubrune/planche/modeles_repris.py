"""Planches avant et après de la reprise des 18 derniers modèles de `a_reprendre` (2026-12-05).

    python3 modeles_repris.py vues <decors.json> <vues.json>
    python3 modeles_repris.py planche <dossier avant> <dossier après> <dossier de sortie>

Mêmes règles que les autres planches (`monter.py`): chaque vue est une image du rendu encré du
jeu. Par famille (véhicules, ouvrages, meubles), une vue à la caméra du jeu (plongée de 50
degrés, lacet nul) et des gros plans tournés (lacet, plongée plus rasante): ce que le client voit
en tournant autour dans sa visionneuse. Une planche par famille: avant à gauche, après à droite.
"""

import json
import os
import sys

from PIL import Image, ImageDraw

from monter import ENCRE, PAPIER, _objet, _vue, police
from trains_interieurs import _quai, _sur, _voie

VUE = (1100, 620)
SOL_VOIE = {"nature": "herbe", "areas": [{"x": 0, "y": 10.5, "w": 60, "h": 3, "nature": "voie"}, {"x": 0, "y": 13.5, "w": 60, "h": 2.4, "nature": "quai"}]}
VOIE = _voie(0, 60, 12.0) + _quai(0, 60, 13.5, 15.9)


def _v(nom, famille, titre, objets, gens, **plus):
    v = _vue(nom, titre, objets, gens, **plus)
    v["largeur"], v["hauteur"] = VUE
    v["famille"] = famille
    return v


def vues(_manifeste):
    liste = []
    # ------------------------------------------------------------ véhicules
    train = [
        _objet("luggage-van", 17.51, 12.0, "luggage-van", cle="a", quart=1, dy=-3.6),
        _objet("passenger-coach", 28.93, 12.0, "passenger-coach", cle="a", quart=1, dy=-3.6),
        _objet("tank-engine", 40.0, 12.0, "tank-engine", cle="a", quart=1, dy=-3.6),
    ]
    gens = [{"x": 33.0, "z": 14.6, "cap": 2.8, "y": 0.12}]
    scene = dict(sol=SOL_VOIE, terrain=[60, 30], boites=VOIE)
    liste.append(_v("vehicules-jeu", "vehicules", "Train du samedi à la caméra du jeu (34 m de large)", train, gens, centre=[28.6, 12.4], large=34, **scene))
    liste.append(_v("vehicules-loco", "vehicules", "Locomotive de près (7 m), de trois quarts avant, plongée 25 degrés: roues, essieux, bielles", train, gens,
                    centre=[42.0, 12.0], large=7, lacet=-40, plongee=25, cibleY=1.2, **scene))
    liste.append(_v("vehicules-voiture", "vehicules", "Voiture et fourgon de près (8 m), plongée 20 degrés: essieux, marches, tampons", train, gens,
                    centre=[23.5, 12.0], large=8, lacet=30, plongee=20, cibleY=1.0, **scene))
    autorail = [_objet("railcar", 15.0, 12.0, "railcar", cle="a", quart=1, dy=-3.4)]
    liste.append(_v("vehicules-autorail", "vehicules", "Autorail de près (8 m), bout et bogie, plongée 30 degrés", autorail, [{"x": 18.0, "z": 14.6, "cap": 2.6, "y": 0.12}],
                    centre=[21.0, 12.0], large=8, lacet=-50, plongee=30, cibleY=1.2, **scene))
    liste.append(_v("vehicules-roues", "vehicules", "Roues de la locomotive au ras du quai (5 m, plongée 8 degrés): roues contre le châssis, bielles, cylindre", train, gens,
                    centre=[41.0, 12.4], large=5, lacet=20, plongee=8, cibleY=0.8, **scene))
    liste.append(_v("vehicules-bogie", "vehicules", "Bogie de l'autorail au ras du quai (4,5 m, plongée 10 degrés): roues, arbre, longerons", autorail, [],
                    centre=[19.6, 12.4], large=4.5, lacet=-25, plongee=10, cibleY=0.7, **scene))
    # ------------------------------------------------------------ ouvrages
    ouvrages = [
        _objet("water-tower", 8.0, 9.0, "water-tower", cle="a", dy=-3.0),
        _objet("semaphore", 14.0, 10.0, "semaphore", cle="a", dy=-1.2),
        _objet("street-lantern", 17.0, 14.6, "street-lantern", cle="a", dy=0.6),
        _objet("dovecote", 22.0, 9.0, "dovecote", cle="a", dy=-2.6),
    ]
    homme = [{"x": 15.4, "z": 14.8, "cap": 0.4}]
    liste.append(_v("ouvrages-jeu", "ouvrages", "Château d'eau, sémaphore, réverbère, pigeonnier à la caméra du jeu (22 m)", ouvrages, homme, centre=[15.0, 9.5], large=22))
    liste.append(_v("ouvrages-pres", "ouvrages", "Les mêmes, tournés (24 m, lacet 40, plongée 25)", ouvrages, homme, centre=[14.0, 9.5], large=24, lacet=40, plongee=25, cibleY=5.5))
    liste.append(_v("ouvrages-semaphore", "ouvrages", "Tête du sémaphore de près (4 m, lacet -30, plongée 20): bras, lanterne, colliers du mât", ouvrages, homme,
                    centre=[13.6, 10.0], large=4, lacet=-30, plongee=20, cibleY=8.7))
    liste.append(_v("ouvrages-toits", "ouvrages", "Toit du pigeonnier et cuve du château d'eau (16 m, lacet -30, plongée 35)", ouvrages, homme,
                    centre=[15.0, 9.0], large=16, lacet=-30, plongee=35, cibleY=8.5))
    moulin = [_objet("mill-wheel", 10.0, 11.0, "mill-wheel", cle="a", dy=-2.0)]
    tranchee = [_objet("rail-cutting" if k % 3 else "rail-cutting-b", 20.0, 8.0 + k, cle=f"t{k}", quart=0) for k in range(8)]
    tranchee[0]["nom"], tranchee[0]["dy"] = "rail-cutting (et -b)", -0.8
    liste.append(_v("ouvrages-moulin", "ouvrages", "Roue du moulin et tranchée de la voie (8 modules), lacet -35, plongée 30 (16 m)", moulin + tranchee,
                    [{"x": 12.5, "z": 13.0, "cap": 0.2}], centre=[15.5, 11.0], large=16, lacet=-35, plongee=30, cibleY=1.0))
    # ------------------------------------------------------------ meubles et aménagements
    meubles = [
        _objet("bandstand", 9.0, 10.0, "bandstand", cle="a", dy=-1.8),
        _objet("crossing-gate-flowered", 16.0, 9.0, "crossing-gate-flowered", cle="a", dy=-0.6),
        _objet("meule", 14.0, 12.0, "meule", cle="a", dy=0.6),
        _objet("fishing-spot", 17.0, 12.0, "fishing-spot", cle="a", dy=0.6),
        _objet("dresser", 20.0, 9.5, "dresser", cle="a", dy=-0.4),
        _objet("garden-bed", 12.0, 15.0, "garden-bed", cle="a", dy=2.2),
        _objet("garden-bed-watered", 17.5, 15.5, "garden-bed-watered", cle="a", dy=0.7),
    ]
    homme = [{"x": 15.4, "z": 13.2, "cap": 0.4}]
    liste.append(_v("meubles-jeu", "meubles", "Kiosque, lisse fleurie, meule, coin de pêche, vaisselier, potager à la caméra du jeu (16 m)", meubles, homme, centre=[14.5, 12.0], large=16))
    liste.append(_v("meubles-pres", "meubles", "Les mêmes de près, tournés (9 m, lacet -40, plongée 25)", meubles, homme, centre=[13.0, 11.0], large=9, lacet=-40, plongee=25, cibleY=0.8))
    liste.append(_v("meubles-details", "meubles", "Fourche de la lisse, meule, coin de pêche de près (4,5 m, plongée 25)", meubles, [],
                    centre=[16.2, 11.4], large=4.5, lacet=30, plongee=25, cibleY=0.7))
    liste.append(_v("meubles-estrade", "meubles", "Estrade de près (4,5 m, plongée 30): chaises, pupitres, grosse caisse", meubles, [],
                    centre=[9.6, 9.6], large=4.5, lacet=-20, plongee=30, cibleY=1.0))
    liste.append(_v("meubles-vaisselier", "meubles", "Vaisselier par derrière, avant d'être poussé au mur (3 m, lacet 160, plongée 20)", meubles, [],
                    centre=[20.0, 9.3], large=3, lacet=160, plongee=20, cibleY=1.1))
    liste.append(_v("meubles-dos", "meubles", "De l'autre côté (9 m, lacet 140, plongée 30)", meubles, homme, centre=[16.0, 11.5], large=9, lacet=140, plongee=30, cibleY=0.6))
    return liste


FAMILLES = {"vehicules": "Véhicules de la voie", "ouvrages": "Ouvrages", "meubles": "Meubles et aménagements"}


def planche(avant, apres, sortie):
    liste = vues(None)
    marge, bandeau, titre = 16, 40, 96
    os.makedirs(sortie, exist_ok=True)
    for famille, nom_famille in FAMILLES.items():
        les_vues = [v for v in liste if v["famille"] == famille]
        largeur = marge + 2 * (VUE[0] + marge)
        hauteur = titre + len(les_vues) * (VUE[1] + bandeau + marge)
        image = Image.new("RGB", (largeur, hauteur), PAPIER)
        d = ImageDraw.Draw(image)
        d.text((marge, 14), f"Reprise du 2026-12-05: {nom_famille}", font=police(36, True), fill=ENCRE)
        d.text((marge, 60), "Avant (à gauche), après (à droite). Rendu encré du jeu (InkKit), silhouette de 1,70 m.", font=police(20), fill=ENCRE)
        for k, vue in enumerate(les_vues):
            y = titre + k * (VUE[1] + bandeau + marge)
            for c, dossier in enumerate((avant, apres)):
                x = marge + c * (VUE[0] + marge)
                try:
                    image.paste(Image.open(os.path.join(dossier, f"{vue['nom']}.png")).convert("RGB"), (x, y))
                except OSError:
                    d.rectangle((x, y, x + VUE[0], y + VUE[1]), outline=ENCRE)
                d.text((x + 4, y + VUE[1] + 6), ("Avant: " if c == 0 else "Après: ") + vue["titre"], font=police(17, True), fill=ENCRE)
        chemin = os.path.join(sortie, f"{famille}-avant-apres.png")
        image.save(chemin, optimize=True)
        print(f"PLANCHE {chemin}: {image.size[0]} x {image.size[1]}")


def main():
    if sys.argv[1] == "vues":
        with open(sys.argv[3], "w", encoding="utf8") as f:
            json.dump(vues(None), f, ensure_ascii=False, indent=1)
            f.write("\n")
    else:
        planche(sys.argv[2], sys.argv[3], sys.argv[4])


if __name__ == "__main__":
    main()
