"""Prise de la main du personnage: où passe le manche d'un outil tenu, dans le repère de l'os de la main.

Source unique, lue par gestes.py (cible « prise » des poses, axe du pouce) et par
assets-src/objets/en_main.py, qui l'écrit dans le manifeste des outils en main
(`assets/commun/objets/en-main.json`, champ `hands`) que lit le rendu.

Repère de l'os (le même dans Blender et dans le glTF exporté): Y le long de la main vers le bout des
doigts. Mesuré sur `body.glb` le 2026-12-04 (mitaine de 12 cm de long, 10 de large, 6 d'épaisseur):
- `grip`: milieu de la mitaine (point de prise, m);
- `thumb`: axe du pouce, celui que suit un manche serré dans le poing; en pose de liaison il pointe
  droit devant le personnage (+Z glTF) pour les deux mains.
"""

GRIP = (0.0, 0.05, 0.005)
HANDS = {
    "R": {"bone": "RightHand", "thumb": (0.615, 0.129, 0.778)},
    "L": {"bone": "LeftHand", "thumb": (-0.643, 0.116, 0.757)},
}
