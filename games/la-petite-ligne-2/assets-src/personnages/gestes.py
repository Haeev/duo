"""Gestes du personnage (bêcher, couper, se laver, cueillir...): clips de body.glb écrits en données.

Appelé par construire_catalogue.py après les clips du studio (`idle`, `sit`, `carry`), avant les pièces:
les cinq clips d'avant, le maillage, le squelette et les poids ne changent pas.

Un geste est une liste de poses clés. Chaque pose ne donne que des intentions lisibles (où vont les
poignets, où s'abaisse le bassin, de combien penche le buste); le squelette est résolu à chaque image par
cinématique inverse à deux os (bras et jambes). Les chevilles restent donc à leur place exacte tant que la
pose ne les déplace pas (aucun pied qui glisse), et les mains vont où on les envoie, quelle que soit la
posture du buste. Toutes les images sont clés (30 i/s, interpolation linéaire): l'export échantillonne de
toute façon à 30 i/s.

Repère: celui du personnage dans Blender, en mètres. X vers sa gauche, -Y devant lui, Z en haut, sol à 0.
Rotations du buste en degrés autour des axes du personnage, appliquées des parents vers les enfants:
X positif penche en avant, Z positif tourne vers sa gauche, Y positif penche vers sa droite.

Ajouter un geste: copier une entrée de GESTES, garder la première et la dernière pose au repos (`REPOS`)
pour qu'il s'enchaîne avec `idle`, puis relancer construire.sh et regarder la planche (planche_gestes.py).
"""
import math
import os

import bpy
from mathutils import Matrix, Quaternion, Vector

FPS = 30
SIDES = (("L", "Left", 1.0), ("R", "Right", -1.0))
TORSO = ("Hips", "Spine02", "Spine01", "Spine", "neck", "Head", "LeftShoulder", "RightShoulder")


def V(x, y, z):
    return Vector((x, y, z))


def mirror(v):
    return V(-v.x, v.y, v.z)


# --------------------------------------------------------------------------------------------- poses
# Une pose clé: dict partiel, le reste vaut la pose de repos.
#   t       image (30 i/s)
#   hips    translation du bassin (m)
#   rot     {os du buste: (x, y, z)} degrés
#   W       {"L"|"R": poignet visé}         P  {"L"|"R": direction du coude}
#   H       {"L"|"R": direction de la main} (sinon la main prolonge l'avant-bras)
#   A       {"L"|"R": cheville visée}       FP {"L"|"R": tangage du pied (deg, + = pointe en bas)}
#   toe     {"L"|"R": talon levé (deg): pointe des pieds, la plante reste au sol}
#   K       {"L"|"R": direction du genou}
#   ease    vrai: on s'arrête sur cette pose (départ et arrivée en douceur); sinon on la traverse


def both(v):
    """Même cible des deux côtés, en miroir (v est donnée pour le côté gauche)."""
    return {"L": v, "R": mirror(v)}


def pole(x, y, z):
    return both(V(x, y, z))


REPOS = {"ease": True}

# Bêche: tout est rapporté au fer (pointe du fer P, inclinaison du manche a, en degrés vers le corps).
# Main droite en haut du manche (poignée), main gauche plus bas sur le manche: les deux sur la même droite.
SPADE_TOP, SPADE_LOW, SPADE_X = 1.0, 0.84, -0.03
DIG_P = {"R": V(-1, 0.5, -0.5), "L": V(1, 0.3, -0.7)}


def spade(py, pz, a):
    d = V(0, math.sin(math.radians(a)), math.cos(math.radians(a)))
    p = V(SPADE_X, py, pz)
    return {"R": p + d * SPADE_TOP + V(-0.02, 0, 0), "L": p + d * SPADE_LOW + V(0.03, 0, 0)}


def spade_foot(py, pz, a):
    """Cheville droite posée sur l'épaule du fer (le haut de la lame, à 0,26 m de la pointe)."""
    d = V(0, math.sin(math.radians(a)), math.cos(math.radians(a)))
    return V(-0.09, py + 0.13, pz + d.z * 0.26 + 0.09)


GESTES = {
    # Ramasser un objet au sol devant soi, à deux mains: on plie les genoux (écartés), le dos reste droit
    # et bascule d'un bloc depuis le bassin; on se relève l'objet contre le ventre.
    "pickup": [
        {"t": 0, **REPOS},
        {"t": 5, "hips": V(0, -0.01, -0.03), "rot": {"Spine01": (-4, 0, 0)}, "W": both(V(0.22, -0.08, 0.88)), "ease": True},
        {"t": 12, "hips": V(0, 0.13, -0.41), "rot": {"Hips": (22, 0, 0), "Spine02": (18, 0, 0), "Spine01": (14, 0, 0), "Spine": (6, 0, 0), "neck": (-16, 0, 0), "Head": (-8, 0, 0)},
         "W": both(V(0.11, -0.34, 0.24)), "P": pole(1, 0.5, 0.1), "K": pole(0.2, -1, 0)},
        {"t": 15, "hips": V(0, 0.13, -0.42), "rot": {"Hips": (22, 0, 0), "Spine02": (18, 0, 0), "Spine01": (14, 0, 0), "Spine": (6, 0, 0), "neck": (-16, 0, 0), "Head": (-8, 0, 0)},
         "W": both(V(0.07, -0.34, 0.22)), "P": pole(1, 0.5, 0.1), "K": pole(0.2, -1, 0), "ease": True},
        {"t": 20, "hips": V(0, 0.02, -0.05), "rot": {"Hips": (8, 0, 0), "Head": (6, 0, 0)}, "W": both(V(0.08, -0.22, 0.98)), "P": pole(1, 0.6, -0.5)},
        {"t": 25, **REPOS},
    ],
    # Cueillir au sol (fleur, champignon): accroupi, la main droite cueille d'un coup de poignet vers le
    # haut, la gauche se pose sur le genou; on se relève en regardant ce qu'on a cueilli.
    "pick-low": [
        {"t": 0, **REPOS},
        {"t": 5, "hips": V(0, 0, -0.03), "rot": {"Spine01": (-3, 0, 0)}, "W": {"R": V(-0.22, -0.10, 0.90)}, "ease": True},
        {"t": 12, "hips": V(0.02, 0.11, -0.38), "rot": {"Hips": (20, 0, 0), "Spine02": (14, 0, 6), "Spine01": (10, 0, 0), "neck": (-10, 0, 0), "Head": (-6, 0, 0)},
         "W": {"R": V(-0.10, -0.42, 0.24), "L": V(0.20, -0.28, 0.50)}, "P": {"R": V(-1, 0.5, 0.1), "L": V(1, 0.4, 0.3)}, "K": pole(0.2, -1, 0),
         "H": {"R": V(0, -0.5, -1)}},
        {"t": 15, "hips": V(0.02, 0.11, -0.38), "rot": {"Hips": (20, 0, 0), "Spine02": (14, 0, 6), "Spine01": (10, 0, 0), "neck": (-10, 0, 0), "Head": (-6, 0, 0)},
         "W": {"R": V(-0.09, -0.38, 0.34), "L": V(0.20, -0.28, 0.50)}, "P": {"R": V(-1, 0.5, 0.1), "L": V(1, 0.4, 0.3)}, "K": pole(0.2, -1, 0),
         "H": {"R": V(0, -0.3, 1)}, "ease": True},
        {"t": 20, "hips": V(0, 0.02, -0.04), "rot": {"Hips": (6, 0, 0), "Head": (12, 0, 0)}, "W": {"R": V(-0.10, -0.26, 1.06)}, "P": {"R": V(-1, 0.3, -0.6)},
         "H": {"R": V(0.2, -0.3, 1)}},
        {"t": 25, **REPOS},
    ],
    # Bêcher: les deux mains sur le manche, le pied droit pousse le fer dans la terre, le manche fait levier
    # vers soi, on soulève la motte.
    "dig": [
        {"t": 0, **REPOS},
        {"t": 6, "hips": V(0, 0.02, -0.04), "rot": {"Hips": (14, 0, 0), "Head": (10, 0, 0)}, "W": spade(-0.36, 0.12, 4), "P": DIG_P, "ease": True},
        {"t": 11, "hips": V(0.05, 0.03, -0.06), "rot": {"Hips": (20, -5, 0), "Head": (12, 0, 0)}, "W": spade(-0.36, 0.02, 2), "P": DIG_P,
         "A": {"R": spade_foot(-0.36, 0.02, 2)}, "K": {"R": V(-0.3, -1, 0.2)}, "ease": True},
        {"t": 16, "hips": V(0.04, 0.03, -0.16), "rot": {"Hips": (26, -3, 0), "Head": (12, 0, 0)}, "W": spade(-0.36, -0.16, 2), "P": DIG_P,
         "A": {"R": spade_foot(-0.36, -0.16, 2)}, "K": {"R": V(-0.3, -1, 0.2)}},
        {"t": 22, "hips": V(0, 0.06, -0.17), "rot": {"Hips": (32, 0, 0), "Head": (6, 0, 0)}, "W": spade(-0.36, -0.16, 16), "P": DIG_P, "ease": True},
        {"t": 26, "hips": V(0, 0.03, -0.08), "rot": {"Hips": (18, 0, 0), "Head": (8, 0, 0)}, "W": spade(-0.40, 0.12, 8), "P": DIG_P},
        {"t": 31, **REPOS},
    ],
    # Couper (hache): on arme au-dessus de l'épaule droite, buste tourné, poids en arrière; le coup part de
    # l'épaule et descend devant soi à hauteur de hanche, le buste suit; petit rebond, retour.
    "chop": [
        {"t": 0, **REPOS},
        {"t": 9, "hips": V(-0.02, 0.02, 0), "rot": {"Hips": (-3, 0, -12), "Spine02": (0, 0, -14), "Spine01": (-4, 0, -12), "RightShoulder": (0, 18, 0), "Head": (6, 0, 26)},
         "W": {"R": V(-0.34, 0.06, 1.58), "L": V(-0.28, 0.0, 1.49)}, "P": {"R": V(-1, 0.3, -0.6), "L": V(0.3, -1, -0.8)}, "ease": True},
        {"t": 14, "hips": V(0.01, -0.01, -0.06), "rot": {"Hips": (12, 0, 4), "Spine02": (4, 0, 6), "Spine01": (4, 0, 4), "Head": (14, 0, -4)},
         "W": {"R": V(-0.05, -0.44, 1.02), "L": V(0.02, -0.40, 0.95)}, "P": {"R": V(-1, 0.5, -0.4), "L": V(1, 0.5, -0.4)}},
        {"t": 17, "hips": V(0.01, -0.01, -0.05), "rot": {"Hips": (10, 0, 4), "Spine02": (4, 0, 6), "Spine01": (2, 0, 4), "Head": (14, 0, -4)},
         "W": {"R": V(-0.06, -0.40, 1.10), "L": V(0.01, -0.37, 1.03)}, "P": {"R": V(-1, 0.5, -0.4), "L": V(1, 0.5, -0.4)}, "ease": True},
        {"t": 24, "hips": V(0, 0, -0.02), "rot": {"Hips": (4, 0, 0)}, "W": {"R": V(-0.12, -0.24, 1.00), "L": V(0.06, -0.24, 0.95)}, "P": pole(1, 0.6, -0.5)},
        {"t": 30, **REPOS},
    ],
    # Se laver au baquet ou à la pompe: on se penche, on puise l'eau dans les mains jointes, on la porte au
    # visage, on se frotte, on se redresse. Joué en boucle pendant toute la toilette.
    "wash": [
        {"t": 0, **REPOS},
        {"t": 7, "hips": V(0, 0.04, -0.05), "rot": {"Hips": (20, 0, 0), "Spine01": (4, 0, 0), "Head": (10, 0, 0)}, "W": both(V(0.09, -0.36, 0.80)), "P": pole(1, 0.4, -0.3)},
        {"t": 11, "hips": V(0, 0.04, -0.05), "rot": {"Hips": (20, 0, 0), "Spine01": (4, 0, 0), "Head": (10, 0, 0)}, "W": both(V(0.045, -0.33, 0.84)), "P": pole(1, 0.4, -0.3),
         "H": both(V(0.3, -1, 0.2)), "ease": True},
        {"t": 19, "hips": V(0, 0.02, -0.02), "rot": {"Hips": (8, 0, 0), "neck": (10, 0, 0), "Head": (14, 0, 0)}, "W": both(V(0.08, -0.25, 1.36)), "P": pole(0.8, -0.2, -1),
         "H": both(V(-0.25, -0.15, 1)), "ease": True},
        {"t": 24, "hips": V(0, 0.02, -0.02), "rot": {"Hips": (8, 0, 0), "neck": (10, 0, 0), "Head": (14, 0, 0)}, "W": both(V(0.085, -0.23, 1.42)), "P": pole(0.8, -0.2, -1),
         "H": both(V(-0.25, -0.15, 1))},
        {"t": 29, "hips": V(0, 0.02, -0.02), "rot": {"Hips": (8, 0, 0), "neck": (10, 0, 0), "Head": (14, 0, 0)}, "W": both(V(0.08, -0.25, 1.36)), "P": pole(0.8, -0.2, -1),
         "H": both(V(-0.25, -0.15, 1))},
        {"t": 36, **REPOS},
    ],
    # Secouer un arbre: bras levés sur une branche basse, deux secousses d'avant en arrière, tout le corps
    # suit depuis les genoux.
    "shake": [
        {"t": 0, **REPOS},
        {"t": 4, "hips": V(0, 0, -0.04), "W": both(V(0.22, -0.14, 0.98)), "P": pole(1, 0.3, -0.5)},
        {"t": 9, "hips": V(0, 0.01, -0.01), "rot": {"Hips": (-2, 0, 0), "LeftShoulder": (0, -14, 0), "RightShoulder": (0, 14, 0), "Head": (-22, 0, 0)},
         "W": both(V(0.28, -0.16, 1.63)), "P": pole(1, 0.1, -0.4), "ease": True},
        {"t": 13, "hips": V(0, 0.04, -0.03), "rot": {"Hips": (-9, 0, 0), "LeftShoulder": (0, -14, 0), "RightShoulder": (0, 14, 0), "Head": (-22, 0, 0)},
         "W": both(V(0.28, -0.08, 1.60)), "P": pole(1, 0.1, -0.4)},
        {"t": 16, "hips": V(0, -0.02, -0.01), "rot": {"Hips": (6, 0, 0), "LeftShoulder": (0, -14, 0), "RightShoulder": (0, 14, 0), "Head": (-18, 0, 0)},
         "W": both(V(0.28, -0.24, 1.62)), "P": pole(1, 0.1, -0.4)},
        {"t": 19, "hips": V(0, 0.04, -0.03), "rot": {"Hips": (-9, 0, 0), "LeftShoulder": (0, -14, 0), "RightShoulder": (0, 14, 0), "Head": (-22, 0, 0)},
         "W": both(V(0.28, -0.08, 1.60)), "P": pole(1, 0.1, -0.4)},
        {"t": 22, "hips": V(0, -0.02, -0.01), "rot": {"Hips": (6, 0, 0), "LeftShoulder": (0, -14, 0), "RightShoulder": (0, 14, 0), "Head": (-18, 0, 0)},
         "W": both(V(0.28, -0.24, 1.62)), "P": pole(1, 0.1, -0.4), "ease": True},
        {"t": 28, **REPOS},
    ],
    # Tendre le bras (ronces, objet devant soi): main droite à hauteur de poitrine, l'épaule s'avance,
    # la main saisit et ramène.
    "reach": [
        {"t": 0, **REPOS},
        {"t": 5, "hips": V(0, 0.01, -0.01), "rot": {"Hips": (-2, 0, -4)}, "W": {"R": V(-0.22, 0.04, 0.94)}, "P": {"R": V(-1, 0.8, -0.3)}, "ease": True},
        {"t": 12, "hips": V(0, -0.03, -0.02), "rot": {"Hips": (8, 0, 6), "Spine01": (2, 0, 8), "RightShoulder": (0, 0, 12), "Head": (4, 0, -8)},
         "W": {"R": V(-0.12, -0.56, 1.18), "L": V(0.25, 0.07, 0.86)}, "P": {"R": V(-1, 0.2, -1)}},
        {"t": 16, "hips": V(0, -0.03, -0.02), "rot": {"Hips": (8, 0, 6), "Spine01": (2, 0, 8), "RightShoulder": (0, 0, 12), "Head": (4, 0, -8)},
         "W": {"R": V(-0.13, -0.48, 1.16), "L": V(0.25, 0.07, 0.86)}, "P": {"R": V(-1, 0.2, -1)}, "ease": True},
        {"t": 24, **REPOS},
    ],
    # Cueillir en haut (pomme): sur la pointe des pieds, la main droite au-dessus de la tête, un petit coup
    # sec vers le bas pour détacher le fruit.
    "reach-up": [
        {"t": 0, **REPOS},
        {"t": 5, "hips": V(0, 0, -0.04), "W": {"R": V(-0.20, -0.16, 1.02)}, "P": {"R": V(-1, 0.4, -0.6)}, "ease": True},
        {"t": 12, "hips": V(0, -0.04, 0.035), "toe": {"L": 28, "R": 28}, "rot": {"Hips": (-2, 2, 0), "Spine01": (-4, 4, 0), "RightShoulder": (0, 24, 0), "Head": (-24, 0, 0)},
         "W": {"R": V(-0.28, -0.12, 1.74), "L": V(0.26, -0.06, 0.92)}, "P": {"R": V(-1, 0.1, -0.1)}},
        {"t": 16, "hips": V(0, -0.04, 0.035), "toe": {"L": 28, "R": 28}, "rot": {"Hips": (-2, 2, 0), "Spine01": (-4, 4, 0), "RightShoulder": (0, 20, 0), "Head": (-20, 0, 0)},
         "W": {"R": V(-0.29, -0.14, 1.66), "L": V(0.26, -0.06, 0.92)}, "P": {"R": V(-1, 0.1, -0.1)}, "ease": True},
        {"t": 20, "hips": V(0, -0.01, -0.01), "W": {"R": V(-0.12, -0.24, 1.10)}, "P": {"R": V(-1, 0.4, -0.6)}},
        {"t": 25, **REPOS},
    ],
    # Semer: la main gauche tient le sachet contre le ventre, la droite y puise et lance la graine devant
    # soi d'un arc vers la droite.
    "sow": [
        {"t": 0, **REPOS},
        {"t": 5, "rot": {"Hips": (6, 0, 4)}, "W": {"L": V(0.07, -0.20, 1.00), "R": V(0.00, -0.23, 1.02)}, "P": {"L": V(1, 0.5, -0.6), "R": V(-1, 0.5, -0.4)}, "ease": True},
        {"t": 9, "rot": {"Hips": (6, 0, 8)}, "W": {"L": V(0.07, -0.20, 1.00), "R": V(0.06, -0.24, 0.96)}, "P": {"L": V(1, 0.5, -0.6), "R": V(-1, 0.5, -0.4)}},
        {"t": 14, "hips": V(0, -0.01, -0.02), "rot": {"Hips": (10, 0, -8), "Head": (8, 0, -6)}, "W": {"L": V(0.07, -0.20, 1.00), "R": V(-0.38, -0.40, 0.98)},
         "P": {"L": V(1, 0.5, -0.6), "R": V(-0.6, 0.6, -1)}, "H": {"R": V(-0.4, -1, -0.2)}},
        {"t": 18, "hips": V(0, -0.01, -0.02), "rot": {"Hips": (10, 0, -10), "Head": (8, 0, -6)}, "W": {"L": V(0.07, -0.20, 1.00), "R": V(-0.44, -0.30, 0.94)},
         "P": {"L": V(1, 0.5, -0.6), "R": V(-0.6, 0.6, -1)}, "ease": True},
        {"t": 24, **REPOS},
    ],
    # Arroser: la main droite porte l'arrosoir de côté, le lève devant soi et l'incline (poignet), tient le
    # filet d'eau, le redresse.
    "water": [
        {"t": 0, **REPOS},
        {"t": 8, "rot": {"Hips": (4, 0, 0)}, "W": {"R": V(-0.24, -0.24, 0.92)}, "P": {"R": V(-1, 0.4, -0.6)}, "H": {"R": V(-0.1, -0.5, -1)}},
        {"t": 13, "rot": {"Hips": (8, 0, 0), "Head": (12, 0, 0)}, "W": {"R": V(-0.24, -0.32, 0.98), "L": V(0.22, -0.06, 0.88)}, "P": {"R": V(-1, 0.4, -0.6)},
         "H": {"R": V(0, -1, -0.5)}, "ease": True},
        {"t": 22, "rot": {"Hips": (8, 0, -3), "Head": (12, 0, -3)}, "W": {"R": V(-0.28, -0.32, 0.97), "L": V(0.22, -0.06, 0.88)}, "P": {"R": V(-1, 0.4, -0.6)},
         "H": {"R": V(-0.1, -1, -0.5)}},
        {"t": 28, "rot": {"Hips": (8, 0, 0), "Head": (12, 0, 0)}, "W": {"R": V(-0.24, -0.32, 0.98), "L": V(0.22, -0.06, 0.88)}, "P": {"R": V(-1, 0.4, -0.6)},
         "H": {"R": V(0, -1, -0.5)}, "ease": True},
        {"t": 32, "rot": {"Hips": (4, 0, 0)}, "W": {"R": V(-0.24, -0.24, 0.92)}, "P": {"R": V(-1, 0.4, -0.6)}, "H": {"R": V(-0.1, -0.5, -1)}},
        {"t": 37, **REPOS},
    ],
    # Marteler (travaux de la maison): la main gauche tient le clou, la droite lève le marteau et frappe.
    "hammer": [
        {"t": 0, **REPOS},
        {"t": 5, "hips": V(0, 0.03, -0.06), "rot": {"Hips": (16, 0, 0), "Head": (14, 0, 0)}, "W": {"L": V(0.06, -0.40, 0.88), "R": V(-0.16, -0.18, 1.30)},
         "P": {"L": V(1, 0.4, -0.5), "R": V(-1, 0.4, -0.4)}, "ease": True},
        {"t": 9, "hips": V(0, 0.03, -0.07), "rot": {"Hips": (18, 0, 2), "Head": (14, 0, 0)}, "W": {"L": V(0.06, -0.40, 0.88), "R": V(-0.03, -0.40, 0.96)},
         "P": {"L": V(1, 0.4, -0.5), "R": V(-1, 0.4, -0.4)}},
        {"t": 11, "hips": V(0, 0.03, -0.07), "rot": {"Hips": (18, 0, 2), "Head": (14, 0, 0)}, "W": {"L": V(0.06, -0.40, 0.88), "R": V(-0.06, -0.36, 1.03)},
         "P": {"L": V(1, 0.4, -0.5), "R": V(-1, 0.4, -0.4)}, "ease": True},
        {"t": 18, **REPOS},
    ],
}


# ------------------------------------------------------------------------------------------ solveur
class Gestes:
    def __init__(self, rig, rest_pose, set_pose):
        self.rig = rig
        self.pb = rig.pose.bones
        self.rest_rot = {b.name: b.matrix_local.to_quaternion() for b in rig.data.bones}
        # Repos: la pose de `idle` à l'image 0 (bras le long du corps), lue sur le squelette.
        set_pose(rest_pose)
        self.rest = {"hips": V(0, 0, 0), "rot": {}, "W": {}, "P": {}, "H": {}, "A": {}, "FP": {}, "toe": {}, "K": {}}
        for k, side, s in SIDES:
            sh, el, wr = (self.pb[side + n].matrix.translation.copy() for n in ("Arm", "ForeArm", "Hand"))
            self.rest["W"][k] = wr
            mid = (sh + wr) / 2
            self.rest["P"][k] = (el - mid).normalized()
            self.rest["H"][k] = V(0, 0, 0)
            self.rest["A"][k] = self.pb[side + "Foot"].matrix.translation.copy()
            self.rest["FP"][k] = 0.0
            self.rest["toe"][k] = 0.0
            self.rest["K"][k] = V(s * 0.15, -1, 0).normalized()
        self.ball = {k: self.pb[side + "ToeBase"].matrix.translation.copy() for k, side, s in SIDES}
        self.reset()

    def reset(self):
        for pb in self.pb:
            pb.matrix_basis.identity()
        bpy.context.view_layer.update()

    # Pose clé complète: les champs absents prennent la valeur de repos.
    def full(self, key):
        out = {"t": key["t"], "ease": key.get("ease", False), "hips": key.get("hips", self.rest["hips"]),
               "rot": {b: V(*key.get("rot", {}).get(b, (0, 0, 0))) for b in TORSO}}
        for field in ("W", "P", "H", "A", "K"):
            out[field] = {k: Vector(key.get(field, {}).get(k, self.rest[field][k])) for k, _, _ in SIDES}
        for field in ("FP", "toe"):
            out[field] = {k: float(key.get(field, {}).get(k, 0.0)) for k, _, _ in SIDES}
        return out

    @staticmethod
    def flatten(p):
        vals = list(p["hips"])
        for b in TORSO:
            vals += list(p["rot"][b])
        for k, _, _ in SIDES:
            for field in ("W", "P", "H", "A", "K"):
                vals += list(p[field][k])
            vals += [p["FP"][k], p["toe"][k]]
        return vals

    def unflatten(self, vals):
        it = iter(vals)
        nxt = lambda n: [next(it) for _ in range(n)]  # noqa: E731
        p = {"hips": V(*nxt(3)), "rot": {b: V(*nxt(3)) for b in TORSO}}
        for field in ("W", "P", "H", "A", "K", "FP", "toe"):
            p[field] = {}
        for k, _, _ in SIDES:
            for field in ("W", "P", "H", "A", "K"):
                p[field][k] = V(*nxt(3))
            p["FP"][k], p["toe"][k] = nxt(2)
        return p

    @staticmethod
    def sample(keys, frame):
        """Courbe d'Hermite par les poses clés: tangentes par différences centrées, nulles aux poses `ease`."""
        ts = [k["t"] for k in keys]
        vs = [k["vals"] for k in keys]
        n = len(keys)

        def tangent(i):
            if keys[i]["ease"] or i == 0 or i == n - 1:
                return [0.0] * len(vs[i])
            dt = ts[i + 1] - ts[i - 1]
            return [(b - a) / dt for a, b in zip(vs[i - 1], vs[i + 1])]
        i = max(j for j in range(n - 1) if ts[j] <= frame) if frame < ts[-1] else n - 2
        t0, t1 = ts[i], ts[i + 1]
        h = t1 - t0
        s = min(1.0, max(0.0, (frame - t0) / h))
        m0, m1 = tangent(i), tangent(i + 1)
        h00, h10, h01, h11 = 2 * s ** 3 - 3 * s ** 2 + 1, s ** 3 - 2 * s ** 2 + s, -2 * s ** 3 + 3 * s ** 2, s ** 3 - s ** 2
        return [h00 * a + h10 * h * ma + h01 * b + h11 * h * mb for a, b, ma, mb in zip(vs[i], vs[i + 1], m0, m1)]

    # ----- manipulation des os (repère du squelette)
    def set_world(self, pb, rot, head=None):
        head = pb.matrix.translation.copy() if head is None else head
        pb.matrix = Matrix.Translation(head) @ rot.to_matrix().to_4x4()
        bpy.context.view_layer.update()

    def rotate(self, pb, q):
        head = pb.matrix.translation.copy()
        pb.matrix = Matrix.Translation(head) @ q.to_matrix().to_4x4() @ Matrix.Translation(-head) @ pb.matrix
        bpy.context.view_layer.update()

    def aim(self, pb, direction):
        cur = pb.matrix.col[1].xyz.normalized()
        if direction.length < 1e-9:
            return
        self.rotate(pb, cur.rotation_difference(direction.normalized()))

    @staticmethod
    def two_bone(root, target, a, b, pole):
        """Articulation du milieu d'une chaîne à deux os (coude, genou), dans le plan tourné vers `pole`."""
        d = target - root
        dist = min(max(d.length, abs(a - b) + 1e-4), a + b - 1e-4)
        u = d.normalized()
        x = (a * a - b * b + dist * dist) / (2 * dist)
        hgt = math.sqrt(max(0.0, a * a - x * x))
        side = pole - u * pole.dot(u)
        if side.length < 1e-6:
            side = V(0, -1, 0) - u * (-u.y)
        return root + u * x + side.normalized() * hgt, d.length - (a + b)

    def solve(self, p, report):
        self.reset()
        hips = self.pb["Hips"]
        hips.matrix = Matrix.Translation(p["hips"]) @ hips.matrix
        bpy.context.view_layer.update()
        for name in TORSO:
            rx, ry, rz = p["rot"][name]
            for axis, deg in (("X", rx), ("Y", ry), ("Z", rz)):
                if abs(deg) > 1e-6:
                    self.rotate(self.pb[name], Quaternion(V(1, 0, 0) if axis == "X" else V(0, 1, 0) if axis == "Y" else V(0, 0, 1), math.radians(deg)))
        for k, side, s in SIDES:
            up, low, foot, toe = (self.pb[side + n] for n in ("UpLeg", "Leg", "Foot", "ToeBase"))
            pitch = Quaternion(V(1, 0, 0), math.radians(p["toe"][k]))
            ankle = p["A"][k]
            if p["toe"][k] > 1e-6:  # pointe des pieds: la plante (tête de ToeBase) ne bouge pas
                v = self.ball[k] - self.rest["A"][k]
                ankle = ankle + v - pitch @ v
            hip = up.matrix.translation.copy()
            knee, miss = self.two_bone(hip, ankle, up.bone.length, low.bone.length, p["K"][k])
            report["leg"] = max(report.get("leg", -1), miss)
            report.setdefault("frames", {}).setdefault(report["frame"], {})["leg" + k] = round(miss, 3)
            self.aim(up, knee - hip)
            self.aim(low, ankle - low.matrix.translation)
            fp = Quaternion(V(1, 0, 0), math.radians(p["FP"][k])) @ pitch
            self.set_world(foot, fp @ self.rest_rot[side + "Foot"])
            self.set_world(toe, self.rest_rot[side + "ToeBase"])
        for k, side, s in SIDES:
            arm, fore, hand = (self.pb[side + n] for n in ("Arm", "ForeArm", "Hand"))
            sh = arm.matrix.translation.copy()
            wrist = p["W"][k]
            elbow, miss = self.two_bone(sh, wrist, arm.bone.length, fore.bone.length, p["P"][k])
            report["arm"] = max(report.get("arm", -1), miss)
            report.setdefault("frames", {}).setdefault(report["frame"], {})["arm" + k] = (round(miss, 3), [round(c, 3) for c in sh])
            self.aim(arm, elbow - sh)
            self.aim(fore, wrist - fore.matrix.translation)
            h = p["H"][k]
            if h.length > 1e-3:
                f = fore.matrix.col[1].xyz.normalized()
                w = min(1.0, h.length)
                self.aim(hand, f.lerp(h.normalized(), w))

    def clip(self, name, keys):
        full = [self.full(k) for k in keys]
        for k in full:
            k["vals"] = self.flatten(k)
        act = bpy.data.actions.new(name)
        act.use_fake_user = True
        ad = self.rig.animation_data_create()
        ad.action = act
        prev = {}
        report = {}
        last = keys[-1]["t"]
        for frame in range(0, last + 1):
            report["frame"] = frame
            self.solve(self.unflatten(self.sample(full, frame)), report)
            for pb in self.pb:
                q = pb.rotation_quaternion.copy()
                if pb.name in prev and prev[pb.name].dot(q) < 0:  # continuité: pas de demi-tour entre deux images
                    q.negate()
                pb.rotation_quaternion = q
                prev[pb.name] = q
                pb.keyframe_insert("rotation_quaternion", frame=frame)
            self.pb["Hips"].keyframe_insert("location", frame=frame)
        ad.action = None
        self.reset()
        return act, report


def make_all(rig, clips, rest_pose, set_pose):
    """Ajoute à `clips` un clip par geste de GESTES. Renvoie {nom: (durée, reste bras, reste jambes)}."""
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    g = Gestes(rig, rest_pose, set_pose)
    out = {}
    for name, keys in GESTES.items():
        act, report = g.clip(name, keys)
        if os.environ.get("LPL_GESTES_DEBUG"):
            for k in keys:
                print("GESTES", name, k["t"], report["frames"][k["t"]])
        clips[name] = act
        # Reste positif = cible hors d'atteinte (m): bras ou jambe tendu au maximum vers elle.
        out[name] = (round(keys[-1]["t"] / FPS, 3), round(report.get("arm", 0), 3), round(report.get("leg", 0), 3))
    return out
