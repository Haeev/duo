"""Vues de contrôle des modèles du lot « revue 2b » (2026-12-04): douche en cabine (quatre côtés),
roseaux, nénuphars (sur une nappe d'eau), bois échoué, bêche et arrosoir, coursier bas du moulin
avec sa roue. Pour chacun: dessus, face, profil et caméra du jeu, à côté du mannequin de 1,80 m.

    python3 revue2b.py vues <vues.json>

Même moteur que `revue2.py` (`planche.mjs`, `capturer.cjs`): le modèle est posé en (15, 12);
`lacet` 0: caméra au sud, 90: à l'ouest, -90: à l'est, 180: au nord.
"""

import json
import sys

from remarques import _v
from revue2 import _homme

EAU = {"nature": "herbe", "areas": [{"x": 11.0, "y": 8.0, "w": 8.0, "h": 8.0, "nature": "eau"}]}


def vues():
    seul = lambda m: [(m, 0.0, 0.0, 0)]  # noqa: E731
    bords = [("spade", -0.5, 0.0, 0), ("watering-can", 0.5, 0.0, 0)]
    roue = [("mill-wheel", 0.0, 0.0, 0), ("mill-flume", 0.0, 0.0, 0)]
    return [
        _v("douche-sud", "Douche en cabine: de face (sud), l'ouverture de 36 cm à gauche, la tringle en L", seul("douche"), 4.4, 0, 14, (0, 1.0, 0), silhouettes=[_homme(1.0, 0.6)]),
        _v("douche-ouest", "Douche en cabine: côté ouest (le côté de la cloison, rien n'y est tendu)", seul("douche"), 4.4, 90, 14, (0, 1.0, 0), silhouettes=[_homme(0.0, 1.0, 1.57)]),
        _v("douche-nord", "Douche en cabine: de dos (nord), le tuyau, la pomme, l'envers du rideau", seul("douche"), 4.4, 180, 14, (0, 1.0, 0), silhouettes=[_homme(-1.0, -0.6, 3.14)]),
        _v("douche-est", "Douche en cabine: côté est, le rideau couvre tout le flanc", seul("douche"), 4.4, -90, 14, (0, 1.0, 0), silhouettes=[_homme(0.0, 1.0, -1.57)]),
        _v("douche-dessus", "Douche en cabine: de dessus, la tringle en L et le froncé", seul("douche"), 2.2, 0, 82, (0, 0.0, 0), silhouettes=[_homme(1.1, 0.5)]),
        _v("douche-jeu", "Douche en cabine à la caméra du jeu (50 degrés)", seul("douche"), 6.0, 0, 50, (0, 0.8, 0), silhouettes=[_homme(1.0, 0.6)]),
        _v("roseaux-face", "Roseaux: de face, touffe de 1,6 à 2 m et mannequin de 1,80 m", seul("reeds"), 4.6, 0, 12, (0, 0.95, 0), silhouettes=[_homme(1.0, 0.3)]),
        _v("roseaux-profil", "Roseaux: de profil", seul("reeds"), 4.6, 90, 12, (0, 0.95, 0), silhouettes=[_homme(0.0, 1.0, 1.57)]),
        _v("roseaux-dessus", "Roseaux: de dessus", seul("reeds"), 2.6, 0, 82, (0, 0.0, 0), silhouettes=[_homme(1.1, 0.3)]),
        _v("roseaux-jeu", "Roseaux à la caméra du jeu (50 degrés)", [("reeds", -1.6, 0.0, 0), ("reeds", 0.0, 0.0, 0), ("reeds", 1.6, 0.0, 0)], 7.0, 0, 50, (0, 0.9, 0), silhouettes=[_homme(0.8, 1.2)]),
        _v("nenuphars-dessus", "Nénuphars: de dessus, sur la nappe d'eau", seul("water-lilies"), 2.4, 0, 84, (0, 0.0, 0), sol=EAU),
        _v("nenuphars-face", "Nénuphars: de face, de près (feuilles à plat, fleur au ras de l'eau)", seul("water-lilies"), 2.4, 0, 18, (0, 0.0, 0), sol=EAU),
        _v("nenuphars-profil", "Nénuphars: de profil", seul("water-lilies"), 2.4, 90, 10, (0, 0.0, 0), sol=EAU),
        _v("nenuphars-jeu", "Nénuphars à la caméra du jeu (50 degrés), deux plaques", [("water-lilies", -0.8, 0.0, 0), ("water-lilies", 1.0, 0.7, 1)], 6.0, 0, 50, (0, 0.0, 0), sol=EAU, silhouettes=[_homme(0.1, 3.4)]),
        _v("bois-dessus", "Bois échoué: de dessus, la diagonale de la case", seul("driftwood"), 2.2, 0, 82, (0, 0.0, 0), silhouettes=[_homme(1.2, 0.3)]),
        _v("bois-face", "Bois échoué: de face, de près", seul("driftwood"), 2.2, 0, 14, (0, 0.05, 0), silhouettes=[_homme(1.2, 0.3)]),
        _v("bois-profil", "Bois échoué: de profil", seul("driftwood"), 2.2, 90, 12, (0, 0.05, 0), silhouettes=[_homme(0.0, 1.2, 1.57)]),
        _v("bois-jeu", "Bois échoué à la caméra du jeu (50 degrés), deux cases côte à côte comme à la grève", [("driftwood", -0.5, 0.0, 0), ("driftwood", 0.5, 0.0, 1)], 5.0, 0, 50, (0, 0.0, 0), silhouettes=[_homme(0.0, 1.3)]),
        _v("beche-face", "Bêche plantée: de face, avec le mannequin", seul("spade"), 3.4, 0, 12, (0, 0.55, 0), silhouettes=[_homme(0.8, 0.2)]),
        _v("beche-profil", "Bêche plantée: de profil, penchée de 5 degrés", seul("spade"), 3.4, 90, 10, (0, 0.55, 0), silhouettes=[_homme(0.0, 0.8, 1.57)]),
        _v("beche-dessus", "Bêche plantée: de dessus", seul("spade"), 1.4, 0, 82, (0, 0.0, 0), silhouettes=[_homme(0.7, 0.2)]),
        _v("arrosoir-face", "Arrosoir de zinc: de face, le bec vers la caméra", seul("watering-can"), 1.6, 0, 16, (0, 0.2, 0.1), silhouettes=[_homme(0.8, 0.2)]),
        _v("arrosoir-profil", "Arrosoir de zinc: de profil, le bec à droite", seul("watering-can"), 1.6, 90, 10, (0, 0.2, 0.1), silhouettes=[_homme(0.0, 0.9, 1.57)]),
        _v("arrosoir-dessus", "Arrosoir de zinc: de dessus", seul("watering-can"), 1.4, 0, 82, (0, 0.0, 0.1), silhouettes=[_homme(0.7, 0.2)]),
        _v("potager-jeu", "Bêche et arrosoir à la caméra du jeu (50 degrés)", bords, 4.0, 0, 50, (0, 0.2, 0), silhouettes=[_homme(0.0, 0.9)]),
        _v("coursier-face", "Coursier bas et roue: de face, l'eau sous les aubes, la vanne à gauche", roue, 13.0, 0, 12, (-0.3, 2.4, 0), silhouettes=[_homme(-1.0, 1.7)]),
        _v("coursier-vanne", "Coursier: la vanne, la crémaillère et la manivelle, de près", seul("mill-flume"), 4.2, 35, 18, (-1.6, 0.8, 0.2), silhouettes=[_homme(-0.9, 1.5, 3.14)]),
        _v("coursier-dessus", "Coursier: de dessus, la roue sur l'auge", roue, 11.0, 0, 82, (-0.3, 0.0, 0), silhouettes=[_homme(-1.0, 1.7)]),
        _v("coursier-bout", "Coursier: de l'ouest, vue dans l'axe de l'auge, la roue de face", roue, 11.0, 90, 12, (0, 2.2, 0), silhouettes=[_homme(0.0, 1.7, 1.57)]),
        _v("coursier-jeu", "Coursier et roue à la caméra du jeu (50 degrés)", roue, 14.0, 0, 50, (-0.3, 1.8, 0), silhouettes=[_homme(-1.0, 1.7)]),
        _v("arbre-profil", "Arbre de roue en 1 x 1: de profil (ouest), le tronçon, le palier et la console", seul("mill-shaft"), 4.5, 90, 10, (0, 1.6, 0), silhouettes=[_homme(0.0, 0.9, 1.57)]),
        _v("arbre-biais", "Arbre de roue en 1 x 1: de biais", seul("mill-shaft"), 4.5, 40, 18, (0, 1.6, 0), silhouettes=[_homme(-0.9, 0.6)]),
        _v("arbre-jeu", "Arbre de roue en 1 x 1 à la caméra du jeu (50 degrés)", seul("mill-shaft"), 7.0, 0, 50, (0, 1.2, 0), silhouettes=[_homme(-0.9, 0.6)]),
        _v("corde-face", "Corde de cloche pendue (modèle de 2,4 m, bout pendant à l'origine), la poignée à 0,15 m du bout", seul("bell-rope"), 4.4, 0, 10, (0, 1.2, 0), silhouettes=[_homme(0.9, 0.3)]),
        _v("corde-profil", "Corde de cloche: de profil, la poulie et sa chape en haut", seul("bell-rope"), 4.4, 90, 10, (0, 1.2, 0), silhouettes=[_homme(0.0, 0.9, 1.57)]),
    ]


def main() -> None:
    if sys.argv[1] == "vues":
        with open(sys.argv[2], "w", encoding="utf8") as f:
            json.dump(vues(), f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
