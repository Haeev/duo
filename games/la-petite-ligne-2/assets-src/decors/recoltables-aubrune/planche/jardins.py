"""Vues de contrôle des modèles de jardin et du tilleul (2026-12-04): chaque modèle de près, à côté
du mannequin de 1,80 m, sous deux angles.

    python3 jardins.py vues <vues.json>

Même moteur que `remarques.py` (`planche.mjs`, `capturer.cjs`): le modèle est posé en (15, 12);
`lacet` 0: caméra au sud, 90: à l'ouest, -90: à l'est, 180: au nord.
"""

import json
import sys

from remarques import X0, Z0, _v

MANNEQUIN = 1.8 / 1.7  # la silhouette du moteur mesure 1,70 m


def _homme(dx, dz, cap=0.0):
    return {"x": X0 + dx, "z": Z0 + dz, "cap": cap, "echelle": MANNEQUIN}


def vues():
    seul = lambda m: [(m, 0.0, 0.0, 0)]  # noqa: E731
    bordure = [("garden-bed-tilled", 0.0, 0.0, 0), ("bed-border", 0.0, 0.58, 0), ("bed-border", 0.0, -0.58, 2), ("bed-border", -0.58, 0.0, 3), ("bed-border", 0.58, 0.0, 1)]
    return [
        _v("portillon-face", "Portillon de jardin: de face, avec le mannequin de 1,80 m", seul("garden-gate"), 3.2, 0, 22, (0, 0.55, 0), silhouettes=[_homme(1.0, 0.1)]),
        _v("portillon-biais", "Portillon de jardin: de biais, le mannequin le passe", seul("garden-gate"), 3.2, 40, 22, (0, 0.55, 0), silhouettes=[_homme(0.0, 0.8, 3.14)]),
        _v("cabane-face", "Cabane à outils (1,5 x 1,2 m): la façade, la porte et la binette", seul("tool-shed"), 5.0, 0, 22, (0, 0.95, 0.2), silhouettes=[_homme(1.35, 0.9)]),
        _v("cabane-biais", "Cabane à outils: de biais, le toit à deux pentes", seul("tool-shed"), 5.0, -40, 28, (0, 0.95, 0), silhouettes=[_homme(1.35, 0.9)]),
        _v("cabane-dos", "Cabane à outils: le dos et le côté", seul("tool-shed"), 5.0, 150, 25, (0, 0.95, 0), silhouettes=[_homme(-1.4, -0.8)]),
        _v("epouvantail-face", "Épouvantail (1,70 m): de face, avec le mannequin", seul("scarecrow"), 3.0, 0, 18, (0, 0.85, 0), silhouettes=[_homme(0.85, 0.1)]),
        _v("epouvantail-biais", "Épouvantail: de biais", seul("scarecrow"), 3.0, 50, 25, (0, 0.85, 0), silhouettes=[_homme(0.0, 0.8)]),
        _v("bordure-carre", "Bordure de carré: quatre planches autour d'une case bêchée", bordure, 2.8, 15, 38, (0, 0.0, 0), silhouettes=[_homme(1.15, 0.5, -1.2)]),
        _v("bordure-ligne", "Bordure de carré: modules bout à bout (1 m chacun)", [("bed-border", -1.0, 0, 0), ("bed-border", 0.0, 0, 0), ("bed-border", 1.0, 0, 0)], 4.0, 20, 30, (0, 0.05, 0), silhouettes=[_homme(0.0, 0.7, -0.6)]),
        _v("tilleul-chene", "Tilleul (5,6 m) à côté du chêne (4,6 m) et du mannequin", [("oak-tree", -4.2, 0, 0), ("linden-tree", 0.0, 0, 0)], 12.0, 0, 28, (-2.0, 2.4, 0), silhouettes=[_homme(-2.0, 1.4)]),
        _v("tilleul-etats", "Tilleul: houppier, version b, hiver, souche, version lointaine", [("linden-tree", -6.0, 0, 0), ("linden-tree-b", -2.0, 0, 0), ("linden-tree-winter", 2.0, 0, 0), ("linden-tree-stump", 5.0, 0, 0), ("linden-tree-far", 8.0, 0, 0)], 20.0, 0, 30, (1.0, 2.2, 0), silhouettes=[_homme(3.5, 1.2)]),
        _v("tilleul-pied", "Tilleul: le fût droit et le dessous du houppier", seul("linden-tree"), 7.0, 25, 14, (0, 2.6, 0), silhouettes=[_homme(0.9, 0.9)]),
        _v("haies", "Haies: bout de file (à droite) et angle (à gauche), de près", [("hedge", -1.0, 0, 0), ("hedge-end", 0.0, 0, 0), ("hedge-corner", 2.2, 0, 0)], 6.0, 20, 30, (0.8, 0.5, 0), silhouettes=[_homme(0.5, 1.2)]),
        _v("haies-dessus", "Haies: bout de file et angle vus de dessus", [("hedge", -1.0, 0, 0), ("hedge-end", 0.0, 0, 0), ("hedge-corner", 2.2, 0, 0)], 6.0, 0, 70, (0.8, 0.5, 0)),
        _v("insectes", "Repère d'insectes: une touffe de 30 à 40 cm au genou du mannequin", seul("insect-spot"), 1.8, 10, 30, (0, 0.25, 0), silhouettes=[_homme(0.55, 0.15)]),
        _v("insectes-jeu", "Repère d'insectes à la caméra de jeu (50 degrés, 18 m)", [("insect-spot", 0.0, 0.0, 0), ("insect-spot", 2.4, 1.4, 1)], 18.0, 0, 50, silhouettes=[_homme(1.2, 0.8)]),
    ]


def main() -> None:
    if sys.argv[1] == "vues":
        with open(sys.argv[2], "w", encoding="utf8") as f:
            json.dump(vues(), f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
