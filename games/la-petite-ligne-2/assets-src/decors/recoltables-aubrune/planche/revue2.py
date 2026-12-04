"""Vues de contrôle des modèles de la deuxième revue visuelle (2026-12-04): banc d'église, hotte et
soufflet de forge, arbre de roue, goulotte, levier d'aiguille, portillon à deux vantaux. Pour chacun:
dessus, face, profil et caméra du jeu, à côté du mannequin de 1,80 m.

    python3 revue2.py vues <vues.json>

Même moteur que `remarques.py` (`planche.mjs`, `capturer.cjs`): le modèle est posé en (15, 12);
`lacet` 0: caméra au sud, 90: à l'ouest, -90: à l'est, 180: au nord.
"""

import json
import sys

from remarques import _v

MANNEQUIN = 1.8 / 1.7  # la silhouette du moteur mesure 1,70 m


def _homme(dx, dz, cap=0.0):
    from remarques import X0, Z0

    return {"x": X0 + dx, "z": Z0 + dz, "cap": cap, "echelle": MANNEQUIN}


def vues():
    seul = lambda m: [(m, 0.0, 0.0, 0)]  # noqa: E731
    rangs = [("church-pew", 0.0, 0.0, 0), ("church-pew", 0.0, -0.95, 0), ("church-pew", 0.0, -1.9, 0)]
    forge = [("four", 0.0, 0.0, 0), ("forge-hood", 0.0, 0.0, 0), ("forge-bellows", 1.6, 0.0, 0), ("enclume", -1.5, 0.9, 0)]
    roue = [("mill-wheel", 1.7, 0.0, 0), ("mill-flume", 0.0, 0.0, 0)]
    portail = [("fence", -2.0, 0.0, 0), ("garden-gate-double", 0.0, 0.0, 0), ("fence", 2.0, 0.0, 0)]
    return [
        _v("banc-dessus", "Banc d'église: de dessus, trois rangs au pas de 0,95 m", rangs, 5.0, 0, 80, (0, 0.0, -0.9), silhouettes=[_homme(1.5, 0.3)]),
        _v("banc-face", "Banc d'église: de face (côté chœur), agenouilloir et accoudoirs", seul("church-pew"), 3.6, 0, 14, (0, 0.5, 0), silhouettes=[_homme(1.5, 0.5)]),
        _v("banc-profil", "Banc d'église: de profil, dossier, assise, porte-livres", seul("church-pew"), 3.0, 90, 8, (0, 0.5, 0), silhouettes=[_homme(0.0, 0.0, 1.57)]),
        _v("banc-jeu", "Banc d'église à la caméra du jeu (50 degrés), trois rangs", rangs, 9.0, 0, 50, (0, 0.3, -0.9), silhouettes=[_homme(1.5, 0.3)]),
        _v("hotte-dessus", "Forge: foyer, hotte, soufflet et enclume vus de dessus", forge, 6.0, 0, 80, (0, 0.0, 0.3), silhouettes=[_homme(0.3, 1.4)]),
        _v("hotte-face", "Forge: de face, la hotte au-dessus du foyer, le soufflet à droite", forge, 6.0, 0, 12, (0.2, 1.1, 0), silhouettes=[_homme(0.3, 1.4)]),
        _v("hotte-profil", "Forge: de profil (ouest), la saillie de la hotte et le levier du soufflet", forge, 5.0, 90, 8, (0.5, 1.1, 0), silhouettes=[_homme(0.0, 1.4, 1.57)]),
        _v("hotte-jeu", "Forge à la caméra du jeu (50 degrés)", forge, 9.0, 0, 50, (0.2, 0.8, 0.2), silhouettes=[_homme(0.3, 1.4)]),
        _v("soufflet-face", "Soufflet de forge: de face, de près", seul("forge-bellows"), 2.6, 0, 14, (0, 0.65, 0), silhouettes=[_homme(0.95, 0.2)]),
        _v("soufflet-profil", "Soufflet de forge: de profil, la buse à gauche", seul("forge-bellows"), 2.6, 90, 10, (0, 0.65, 0), silhouettes=[_homme(0.0, 0.0, 1.57)]),
        _v("arbre-profil", "Arbre de roue: de profil (ouest), du mur (à gauche) au pilier", seul("mill-shaft"), 4.5, 90, 10, (0, 1.4, 0), silhouettes=[_homme(0.0, -0.5, 1.57)]),
        _v("arbre-biais", "Arbre de roue: de biais, le pilier et les frettes", seul("mill-shaft"), 4.5, 50, 20, (0, 1.4, 0), silhouettes=[_homme(-0.6, 0.6)]),
        _v("arbre-dessus", "Arbre de roue: de dessus", seul("mill-shaft"), 4.5, 0, 80, (0, 0.0, 0), silhouettes=[_homme(-0.7, 0.5)]),
        _v("arbre-jeu", "Arbre de roue à la caméra du jeu (50 degrés)", seul("mill-shaft"), 7.0, 0, 50, (0, 1.0, 0), silhouettes=[_homme(-0.7, 0.5)]),
        _v("goulotte-face", "Goulotte du moulin et la roue: de face", roue, 15.0, 0, 12, (0.8, 3.7, 0), silhouettes=[_homme(-1.0, 1.6)]),
        _v("goulotte-profil", "Goulotte du moulin: de profil (ouest), les portiques enjambent la roue", roue, 9.0, 90, 10, (0, 3.7, 0), silhouettes=[_homme(0.0, 1.6, 1.57)]),
        _v("goulotte-dessus", "Goulotte du moulin: de dessus", roue, 14.0, 0, 82, (0.8, 0.0, 0), silhouettes=[_homme(-1.0, 1.6)]),
        _v("goulotte-jeu", "Goulotte du moulin à la caméra du jeu (50 degrés)", roue, 16.0, 0, 50, (0.8, 3.0, 0), silhouettes=[_homme(-1.0, 1.6)]),
        _v("levier-face", "Levier d'aiguille: de face, avec le mannequin", seul("switch-lever"), 3.2, 0, 14, (0, 0.8, 0), silhouettes=[_homme(0.95, 0.4)]),
        _v("levier-profil", "Levier d'aiguille: de profil", seul("switch-lever"), 3.2, 90, 10, (0, 0.8, 0), silhouettes=[_homme(0.0, 0.3, 1.57)]),
        _v("levier-dessus", "Levier d'aiguille: de dessus", seul("switch-lever"), 3.0, 0, 80, (0, 0.0, 0), silhouettes=[_homme(0.95, 0.4)]),
        _v("levier-jeu", "Levier d'aiguille à la caméra du jeu (50 degrés)", seul("switch-lever"), 7.0, 0, 50, (0, 0.6, 0), silhouettes=[_homme(0.95, 0.4)]),
        _v("portillon-face", "Portillon à deux vantaux dans la clôture: de face (côté chemin), vantail ouest ouvert", portail, 7.0, 0, 14, (0, 0.55, 0), silhouettes=[_homme(-1.45, 0.9, 3.14)]),
        _v("portillon-profil", "Portillon: de profil, le vantail ouvert de 24 degrés", portail, 5.0, 90, 12, (0, 0.55, 0), silhouettes=[_homme(0.0, 0.9, 3.14)]),
        _v("portillon-dessus", "Portillon: de dessus", portail, 7.0, 0, 80, (0, 0.0, 0.2), silhouettes=[_homme(-1.45, 0.9, 3.14)]),
        _v("portillon-jeu", "Portillon à la caméra du jeu (50 degrés)", portail, 10.0, 0, 50, (0, 0.4, 0), silhouettes=[_homme(-1.45, 0.9, 3.14)]),
    ]


def main() -> None:
    if sys.argv[1] == "vues":
        with open(sys.argv[2], "w", encoding="utf8") as f:
            json.dump(vues(), f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
