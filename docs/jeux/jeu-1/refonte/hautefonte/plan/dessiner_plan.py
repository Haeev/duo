"""Plan vu du dessus d'Hautefonte (papier, avant toute 3D), version 2 (après la relecture du 2026-12-05).

Une seule source: les données de ce fichier (repère du jeu: 1 unité = 1 m, x vers l'est,
y vers le sud, origine au coin nord-ouest, grille de 512 m, tuiles de 32 m: ADR 0022).
Le script dessine `plan-ensemble.svg` et `plan-prototype.svg`, contrôle la pose, mesure les
distances sur le graphe des rues et réécrit les tableaux marqués « généré » de `plan.md`.

Contrôles (un échec fait sortir le script avec le code 1):
- pose: rien sur l'eau, les voies, une rue ou une place; nœuds hors des bâtiments; passages interdits;
- chaussée visible à la caméra du jeu (50 degrés, lacet 45), rue par rue (relecture, B1);
- voies ferrées: chaque bout raccordé, buté ou au bord du plan, chaque dépôt sur un rail (B2);
- tram: aucun bâtiment, aucune eau ni voie hors de ses ouvrages, pente au plus 9,5 % (B3, I5);
- îlots: cours, corps de bâtiment de 14 m de profondeur au plus (I1).

Lancer: python3 -I dessiner_plan.py   (puis rsvg-convert pour les PNG, voir plan.md).
         python3 -I dessiner_plan.py --prototype   écrit en plus la source du lieu du prototype
         (games/la-petite-ligne-2/donnees-src/lieux/hautefonte/plan/dehors/), voir plan.md section 5.
"""

import functools
import hashlib
import importlib.util
import heapq
import json
import math
import os
import re
import sys

ICI = os.path.dirname(os.path.abspath(__file__))
JEU = os.path.join(ICI, '..', '..', '..', '..', '..', '..', 'games', 'la-petite-ligne-2')

L, H = 512, 512
TUILE = 32

# Réglages du jeu (donnees/commun/reglages.json): vitesse de marche et horloge.
with open(os.path.join(JEU, 'donnees', 'commun', 'reglages.json'), encoding='utf-8') as f:
    _REG = json.load(f)
MARCHE = _REG['movement']['walkSpeed']          # m/s
COURSE = _REG['movement']['runSpeed']           # m/s
S_PAR_HEURE = _REG['clock']['secondsPerHour']   # secondes réelles par heure de jeu
MIN_JEU_PAR_S = 60.0 / S_PAR_HEURE              # minutes de jeu par seconde réelle
TRIPORTEUR = 3 * MARCHE                         # la Tournée: trois fois la marche (plan, section 6)

# ---------------------------------------------------------------------------
# 1. Le terrain: zones, eau, voies, relief
# ---------------------------------------------------------------------------
# Niveaux du sol (m): la ville basse (Gare, Quais) au bord de l'eau; la vieille ville des Arcades
# 6 m plus haut, hors des crues, au bord d'un mur de soutènement sur les voies; les Hauteurs 24 m
# au-dessus des Arcades (l'escarpement).
NIVEAU = {'gare': 0.0, 'quais': 0.0, 'arcades': 6.0, 'hauteurs': 30.0}

ZONES = {
    'gare': {'nom': 'La Gare', 'coul': '#E8D9B5',
             'poly': [(0, 316), (249, 316), (249, 512), (0, 512)]},
    'depot': {'nom': 'La Gare (dépôt des locomotives)', 'coul': '#E8D9B5',
              'poly': [(96, 200), (150, 200), (196, 208), (214, 226), (214, 235), (96, 235)]},
    'quais': {'nom': 'Les Quais', 'coul': '#E3CBB5',
              'poly': [(275, 316), (372, 316), (372, 286), (512, 286), (512, 512), (275, 512)]},
    'arcades': {'nom': 'Les Arcades', 'coul': '#EED7A8',
                'poly': [(290, 140), (512, 140), (512, 256), (290, 256)]},
    'hauteurs': {'nom': 'Les Hauteurs', 'coul': '#D3DDB8',
                 'poly': [(140, 0), (512, 0), (512, 122), (290, 122), (286, 128), (240, 150), (140, 150)]},
}

# Rivière et canal: axe et largeur (m).
MIRANDE = {'axe': [(0, 150), (90, 165), (170, 180), (225, 196), (252, 222), (260, 262), (262, 300),
                   (262, 512)], 'larg': 26}
CANAL = {'axe': [(262, 440), (512, 440)], 'larg': 18}
ECLUSE = (452, 431, 20, 18)  # sas de l'écluse Sainte-Barbe

# Voies ferrées, numérotées du nord au sud. Faisceau de la Gare Centrale (relecture B2): voies par paires
# à 4,5 m d'axe en axe, un quai en îlot de 7,5 m entre deux paires, un quai latéral (quai 9) contre le
# hall. Chaque bout de voie est raccordé à une autre voie (aiguillage), buté (heurtoir), sur une plaque
# tournante ou au bord du plan (la ligne continue). Gorge ouest: la ligne de la plaine (voies 4 et 5)
# et la voie de banlieue de l'ouest (voie 9); gorge est, après le pont sur la Mirande: tout se resserre
# sur les voies 4 et 5, qui vont à Aubrune.
VOIES = [
    {'id': '1', 'nom': 'voie 1', 'pts': [(64.7, 238), (200, 238), (215, 249)]},
    {'id': '2', 'nom': 'voie 2', 'pts': [(79.7, 249), (222, 249), (232, 253.5)]},
    {'id': '3', 'nom': 'voie 3', 'pts': [(85.9, 253.5), (278, 253.5), (292, 264.5)]},
    {'id': '4', 'nom': 'voie 4 (ligne de la plaine et d\'Aubrune)',
     'pts': [(0, 190), (30, 212), (62, 236), (92, 258), (100, 264.5), (512, 264.5)]},
    {'id': '5', 'nom': 'voie 5 (ligne de la plaine et d\'Aubrune)',
     'pts': [(0, 195), (30, 217), (62, 241), (92, 263), (98, 269), (512, 269)]},
    {'id': '6', 'nom': 'voie 6', 'pts': [(88, 260.1), (110, 280), (350, 280), (362, 269)]},
    {'id': '7', 'nom': 'voie 7', 'pts': [(80, 254.2), (108, 284.5), (336, 284.5), (348, 280)]},
    {'id': '8', 'nom': 'voie 8', 'pts': [(66, 243.9), (112, 295.5), (320, 295.5), (332, 284.5)]},
    {'id': '9', 'nom': 'voie 9 (banlieue de l\'ouest)', 'pts': [(0, 238), (30, 260), (62, 284), (92, 300),
                                                                (304, 300), (316, 295.5)]},
    {'id': '10', 'nom': 'voie 10 (impasse de banlieue de l\'est)', 'pts': [(218, 304.5), (292, 304.5), (300, 300)],
     'heurtoir': 'debut'},
    {'id': '11', 'nom': 'voie 11 (impasse de banlieue de l\'est)', 'pts': [(218, 313.5), (278, 313.5), (288, 304.5)],
     'heurtoir': 'debut'},
    # 9 bis: aiguillage en x 100,7, déviation à partir de x 84 (H0j, 2026-12-05): avec l'aiguillage en x 106,7, la voie
    # déviée passait sur l'angle de la grille de la tête du quai 9 (x 96, y 306), relevé du tech-artist.
    {'id': '9 bis', 'nom': 'voie 9 bis', 'pts': [(48.5, 307), (84, 307), (100.7, 300)], 'heurtoir': 'debut'},
    {'id': 'depot', 'nom': 'voie du dépôt des locomotives', 'pts': [(108, 218), (85, 238)], 'plaque': 'debut'},
    {'id': 'marchandises', 'nom': 'voie de la cour des marchandises', 'pts': [(384, 269), (396, 280), (500, 280)],
     'heurtoir': 'fin'},
]
# Plaque tournante du dépôt (centre, rayon) et voies de la remise, en éventail depuis la plaque.
PLAQUE = ((108, 218), 9)
REMISE_VOIES = [(182, 210.5), (182, 215.5), (182, 220.5), (182, 225.5)]

# Quais de la gare (plates-formes à 0,55 m; on y accède par le hall, le quai 9 et le passage sous les voies).
QUAIS_GARE = [
    {'id': 'quai-9bis', 'nom': 'quai 9 bis', 'rect': (49, 309, 47, 5), 'voies': '9 bis'},
    {'id': 'quai-9', 'nom': 'quai 9 (latéral, contre le hall)', 'rect': (108, 301.75, 110, 14.25), 'voies': '9'},
    {'id': 'quai-9-tete', 'nom': 'tête du quai 9', 'rect': (96, 306, 12, 10), 'voies': '9 bis, 9'},
    {'id': 'quai-10-11', 'nom': 'quai 10-11 (en partie sur le pont de la Mirande)', 'rect': (218, 306.25, 58, 5.5), 'voies': '10, 11'},
    {'id': 'quai-7-8', 'nom': 'quai 7-8', 'rect': (118, 286.25, 122, 7.5), 'voies': '7, 8'},
    {'id': 'quai-5-6', 'nom': 'quai 5-6', 'rect': (118, 270.75, 122, 7.5), 'voies': '5, 6'},
    {'id': 'quai-3-4', 'nom': 'quai 3-4', 'rect': (104, 255.25, 136, 7.5), 'voies': '3, 4'},
    {'id': 'quai-1-2', 'nom': 'quai 1-2', 'rect': (104, 239.75, 92, 7.5), 'voies': '1, 2'},
]
PONT_RAIL = (247, 235, 30, 81)   # pont du chemin de fer sur la Mirande (tablier)

EMPRISE = [(0, 184), (30, 206), (58, 226), (96, 235), (232, 235), (278, 251), (292, 258), (512, 258),
           (512, 286), (372, 286), (372, 316), (0, 316)]
# L'emprise s'arrête au nord de la rue de la Compagnie; le siège est posé dans la fourche entre la voie 9
# (banlieue de l'ouest) et l'impasse 9 bis.

ESCARPEMENT = [(286, 122), (512, 122), (512, 140), (290, 140)]  # falaise de pierre blonde, 24 m
MUR_NEUVE = [(290, 256), (512, 256), (512, 258), (290, 258)]   # mur de soutènement de la rue Neuve, 6 m

CARRIERE = [(0, 0), (140, 0), (140, 150), (90, 152), (0, 137)]  # ancienne carrière: décor de falaise

# ---------------------------------------------------------------------------
# 2. Les rues: axe, largeur de façade à façade (m), classe
# ---------------------------------------------------------------------------
# Classes: boulevard, rue (rue principale: 14 m au moins), secondaire, quai, ruelle, passage, escalier,
# pont, sentier. « commerce »: rez-de-chaussée commerçant (devantures comptées section 8 bis).

RUES = [
    # La Gare
    {'id': 'compagnie', 'nom': 'rue de la Compagnie', 'pts': [(6, 327), (90, 327)], 'l': 14, 'c': 'rue', 'commerce': True},
    {'id': 'compagnie-s', 'nom': 'rue de la Compagnie (le long de la place)', 'pts': [(90, 327), (90, 413)], 'l': 12,
     'c': 'secondaire', 'commerce': True},
    {'id': 'lampisterie', 'nom': 'rue de la Lampisterie', 'pts': [(121, 384), (121, 512)], 'l': 14, 'c': 'rue',
     'commerce': True},
    {'id': 'horloge', 'nom': "rue de l'Horloge", 'pts': [(146, 350), (188, 350)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'voyageurs', 'nom': 'rue des Voyageurs', 'pts': [(128, 390), (188, 390)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'buffet', 'nom': 'rue du Buffet (contre-allée du boulevard)', 'pts': [(182, 356), (182, 413)], 'l': 12,
     'c': 'secondaire', 'commerce': True},
    {'id': 'boulevard', 'nom': 'boulevard de la Mirande', 'pts': [(198, 316), (198, 512)], 'l': 20, 'c': 'boulevard',
     'commerce': True},
    {'id': 'terminus', 'nom': 'rue du Terminus', 'pts': [(6, 420), (249, 420)], 'l': 14, 'c': 'rue', 'commerce': True},
    {'id': 'lampistes', 'nom': 'rue des Lampistes', 'pts': [(6, 478), (249, 478)], 'l': 12, 'c': 'secondaire'},
    {'id': 'aiguilleurs', 'nom': 'rue des Aiguilleurs', 'pts': [(48, 334), (48, 512)], 'l': 12, 'c': 'secondaire'},
    {'id': 'quai-mirande', 'nom': 'quai de la Mirande', 'pts': [(243, 316), (243, 512)], 'l': 12, 'c': 'quai'},
    {'id': 'passage-voies', 'nom': 'passage sous les voies', 'pts': [(150, 316), (150, 231)], 'l': 5, 'c': 'passage'},
    # Les Quais
    {'id': 'ormes', 'nom': 'quai aux Ormes', 'pts': [(276, 418), (512, 418)], 'l': 12, 'c': 'quai', 'commerce': True},
    {'id': 'tanneurs', 'nom': 'quai des Tanneurs', 'pts': [(276, 458), (512, 458)], 'l': 10, 'c': 'quai'},
    {'id': 'port', 'nom': 'rue du Port', 'pts': [(368, 412), (368, 317)], 'l': 14, 'c': 'rue', 'commerce': True},
    {'id': 'imprimerie', 'nom': "rue de l'Imprimerie", 'pts': [(276, 360), (512, 360)], 'l': 12, 'c': 'secondaire'},
    {'id': 'marchandises', 'nom': 'rue des Marchandises', 'pts': [(276, 322), (512, 322)], 'l': 10, 'c': 'secondaire'},
    {'id': 'ecluse', 'nom': "rue de l'Écluse", 'pts': [(462, 327), (462, 412)], 'l': 10, 'c': 'secondaire'},
    {'id': 'circuit', 'nom': 'circuit des Tanneurs', 'pts': [(360, 463), (360, 508), (452, 508), (452, 463)], 'l': 6,
     'c': 'ruelle'},
    {'id': 'pont-tournant', 'nom': 'pont tournant', 'pts': [(350, 424), (350, 453)], 'l': 10, 'c': 'pont'},
    {'id': 'passerelle', 'nom': 'passerelle du halage', 'pts': [(248, 420), (276, 420)], 'l': 4, 'c': 'pont'},
    # Les Arcades
    {'id': 'neuve', 'nom': 'rue Neuve', 'pts': [(290, 249), (512, 249)], 'l': 14, 'c': 'rue', 'commerce': True},
    {'id': 'tramways', 'nom': 'rue des Tramways', 'pts': [(325, 172), (325, 242)], 'l': 14, 'c': 'rue', 'commerce': True},
    {'id': 'basse', 'nom': 'rue Basse', 'pts': [(290, 143), (512, 143)], 'l': 6, 'c': 'ruelle', 'commerce': True},
    {'id': 'merciers', 'nom': 'rue des Merciers', 'pts': [(325, 146), (325, 172)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'montee', 'nom': 'montée des Escaliers', 'pts': [(372, 146), (372, 172)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'abattoirs', 'nom': 'rue des Abattoirs', 'pts': [(430, 146), (430, 242)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'fontaine', 'nom': 'rue de la Fontaine', 'pts': [(382, 192), (424, 192)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'puces', 'nom': 'rue des Puces', 'pts': [(436, 196), (512, 196)], 'l': 12, 'c': 'secondaire',
     'commerce': True},
    {'id': 'lampions', 'nom': 'passage des Lampions', 'pts': [(319, 160), (306, 160)], 'l': 4, 'c': 'passage'},
    # Les Hauteurs
    {'id': 'parc', 'nom': 'avenue du Parc', 'pts': [(290, 111), (476, 111)], 'l': 14, 'c': 'rue'},
    {'id': 'glycines', 'nom': 'rue des Glycines', 'pts': [(290, 111), (150, 111)], 'l': 8, 'c': 'secondaire'},
    {'id': 'allee-cimetiere', 'nom': 'allée du Cimetière', 'pts': [(150, 107), (150, 78)], 'l': 4, 'c': 'sentier'},
    {'id': 'escaliers', 'nom': 'les Escaliers (140 marches)',
     'pts': [(372, 140), (397, 137), (367, 133), (397, 129), (367, 125), (400, 122)], 'l': 4, 'c': 'escalier'},
    {'id': 'chemin-belvedere', 'nom': 'chemin du belvédère (lacets)',
     'pts': [(352, 86), (330, 82), (342, 72), (318, 62), (306, 50), (292, 34)], 'l': 3, 'c': 'sentier'},
]

PLACES = [
    {'id': 'place-gare', 'nom': 'place de la Gare', 'rect': (96, 344, 50, 40)},
    {'id': 'place-arcades', 'nom': 'place des Arcades', 'rect': (332, 172, 50, 40)},
    {'id': 'esplanade', 'nom': 'esplanade des péniches', 'rect': (392, 366, 65, 46)},
    {'id': 'cour-siege', 'nom': 'cour du siège', 'rect': (45, 281, 3.5, 39)},
    {'id': 'tete-de-pont', 'nom': 'place de la Tête-de-Pont', 'rect': (276, 463, 36, 23)},
    {'id': 'square', 'nom': 'square du Chardon', 'rect': (452, 146, 25, 25)},
    {'id': 'cour-depot', 'nom': 'cour du dépôt des locomotives', 'rect': (118, 229, 72, 6)},
] + [{'id': q['id'], 'nom': q['nom'], 'rect': q['rect']} for q in QUAIS_GARE]

ESPACES_VERTS = [
    {'nom': 'parc de la Colline', 'poly': [(300, 14), (512, 14), (512, 103), (300, 103)]},
    {'nom': 'jardins ouvriers de la pente', 'poly': [(150, 117), (286, 117), (286, 128), (240, 150), (150, 150)]},
]
CIMETIERE = (152, 16, 96, 62)   # cimetière de la Colline, dans la carrière haute (décor, lieu calme)

# ---------------------------------------------------------------------------
# 3. Le bâti: îlots (corps de bâtiment autour d'une cour) et bâtiments repères
# ---------------------------------------------------------------------------
# Gabarit (10-ressenti-metropole 1.1): rez-de-chaussée commercial 4,2 m, étage 3,2 m.
# Gabarit par face (relecture B1): à la caméra (sud-ouest, 50 degrés), la face nord et la face est d'un
# îlot sont le côté sud ou ouest d'une rue: elles cachent la chaussée. Elles restent basses (« bas »);
# les faces sud et ouest, vues de plein fouet, portent la hauteur de la ville (« haut »). Une face sur
# une place, le boulevard ou l'eau prend « ouvert ». Un coin prend la face la plus basse des deux.

def hauteur(niv):
    return round(4.2 + 3.2 * (niv - 1), 1)


GABARIT = {   # niveaux par quartier: face basse sur une rue de 12 m et plus, sur une rue plus étroite,
              # face haute, face haute sur une place, le boulevard ou l'eau
    'gare': {'bas_large': 4, 'bas_etroit': 3, 'haut': 5, 'ouvert': 6},
    'quais': {'bas_large': 3, 'bas_etroit': 3, 'haut': 4, 'ouvert': 5},
    'arcades': {'bas_large': 4, 'bas_etroit': 3, 'haut': 5, 'ouvert': 6},
}

# Îlots. Champs: id, zone, rect, rdc (commerces, logements, ateliers, entrepots), et au besoin niv (forçage
# par face), corps (liste explicite de (rect, niveaux, face)), cour (False: îlot sans cour, raison écrite).
ILOTS = [
    # La Gare
    {'id': 'g-aiguilleurs-o', 'z': 'gare', 'r': (6, 334, 36, 79), 'rdc': 'commerces'},
    {'id': 'g-aiguilleurs-e', 'z': 'gare', 'r': (54, 334, 30, 79), 'rdc': 'commerces'},
    {'id': 'g-lampisterie-o', 'z': 'gare', 'r': (96, 384, 18, 29), 'rdc': 'commerces'},
    {'id': 'brasserie', 'z': 'gare', 'r': (146, 356, 30, 28), 'rdc': 'commerces', 'nom': 'Brasserie du Terminus',
     'corps': [((146, 356, 30, 14), 4, 'n'), ((146, 370, 30, 14), 6, 's')],
     'cour': 'deux corps adossés de 14 m: la salle (24 x 14 m) tient dans le corps nord'},
    {'id': 'g-voyageurs', 'z': 'gare', 'r': (128, 396, 48, 17), 'rdc': 'commerces'},
    {'id': 'hotel-voyageurs', 'z': 'gare', 'r': (166, 316, 22, 28), 'rdc': 'commerces', 'nom': 'hôtel des Voyageurs'},
    {'id': 'maison-tramways', 'z': 'gare', 'r': (212, 318, 25, 40), 'rdc': 'ateliers',
     'nom': 'maison des Tramways (bureaux de la Compagnie)'},
    {'id': 'g-terminus-1', 'z': 'gare', 'r': (6, 427, 36, 45), 'rdc': 'logements'},
    {'id': 'g-terminus-2', 'z': 'gare', 'r': (54, 427, 60, 45), 'rdc': 'commerces'},
    {'id': 'cite', 'z': 'gare', 'r': (128, 427, 40, 45), 'rdc': 'logements', 'nom': 'Cité des cheminots',
     'corps': [((128, 427, 12, 45), 6, 'o'), ((140, 427, 16, 12), 4, 'n'), ((156, 427, 12, 45), 4, 'e'),
               ((140, 460, 16, 12), 6, 's')],
     'cour_rect': (140, 439, 16, 21)},
    {'id': 'g-terminus-3', 'z': 'gare', 'r': (168, 427, 20, 45), 'rdc': 'commerces',
     'corps': [((168, 427, 10, 45), 4, 'o'), ((178, 427, 10, 45), 4, 'e')],
     'cour': 'îlot mince entre la Cité et le boulevard: deux corps adossés de 4 niveaux, chacun sur sa rue'},
    {'id': 'g-terminus-4', 'z': 'gare', 'r': (210, 427, 27, 45), 'rdc': 'logements'},
    {'id': 'g-lampistes-1', 'z': 'gare', 'r': (6, 484, 36, 28), 'rdc': 'logements'},
    {'id': 'g-lampistes-2', 'z': 'gare', 'r': (54, 484, 60, 28), 'rdc': 'logements'},
    {'id': 'g-lampistes-3', 'z': 'gare', 'r': (128, 484, 60, 28), 'rdc': 'commerces'},
    {'id': 'g-lampistes-4', 'z': 'gare', 'r': (208, 484, 29, 28), 'rdc': 'logements'},
    # Les Quais (brique)
    {'id': 'q-imprimerie', 'z': 'quais', 'r': (276, 327, 85, 27), 'rdc': 'ateliers'},
    {'id': 'q-passementerie', 'z': 'quais', 'r': (375, 327, 82, 27), 'rdc': 'ateliers'},
    {'id': 'q-ecluse-n', 'z': 'quais', 'r': (467, 327, 45, 27), 'rdc': 'entrepots'},
    {'id': 'q-bains', 'z': 'quais', 'r': (276, 366, 85, 46), 'rdc': 'commerces'},
    {'id': 'q-commissariat', 'z': 'quais', 'r': (375, 366, 17, 46), 'rdc': 'logements'},
    {'id': 'q-ecluse', 'z': 'quais', 'r': (467, 366, 45, 46), 'rdc': 'entrepots'},
    {'id': 'q-entrepots-1', 'z': 'quais', 'r': (376, 288, 81, 26), 'rdc': 'entrepots',
     'nom': 'entrepôts de la cour des marchandises'},
    {'id': 'q-entrepots-2', 'z': 'quais', 'r': (467, 288, 45, 26), 'rdc': 'entrepots'},
    {'id': 'q-tete-de-pont', 'z': 'quais', 'r': (276, 486, 30, 26), 'rdc': 'commerces'},
    {'id': 'q-halle', 'z': 'quais', 'r': (316, 483, 38, 29), 'rdc': 'logements'},
    {'id': 'q-tannerie', 'z': 'quais', 'r': (365, 468, 82, 35), 'rdc': 'ateliers', 'nom': 'ancienne tannerie'},
    {'id': 'q-entrepots-3', 'z': 'quais', 'r': (467, 463, 45, 49), 'rdc': 'entrepots'},
    # Les Arcades (arcades au rez-de-chaussée)
    {'id': 'a-cabaret', 'z': 'arcades', 'r': (292, 146, 27, 26), 'rdc': 'commerces'},
    {'id': 'a-bazar', 'z': 'arcades', 'r': (331, 146, 35, 26), 'rdc': 'commerces'},
    {'id': 'a-escaliers', 'z': 'arcades', 'r': (378, 146, 46, 26), 'rdc': 'commerces'},
    {'id': 'halles', 'z': 'arcades', 'r': (292, 172, 26, 40), 'rdc': 'commerces', 'nom': 'Halles couvertes',
     'corps': [((306, 172, 12, 20), 4, 'e'), ((306, 192, 12, 20), 2, 'pignon'), ((292, 172, 14, 40), 2, 'o')],
     'cour': 'halle couverte de 14 x 40 m derrière un front de 4 niveaux sur la rue des Tramways; face à l\'arrêt, le pignon vitré de la halle (2 niveaux) laisse l\'arrêt à la vue'},
    {'id': 'a-neuve-o', 'z': 'arcades', 'r': (292, 212, 26, 30), 'rdc': 'commerces'},
    {'id': 'galtier', 'z': 'arcades', 'r': (332, 212, 50, 30), 'rdc': 'commerces', 'nom': 'Grands Magasins Galtier',
     'niv': {'n': 5, 's': 6},
     'cour': 'grand magasin: la cour est couverte d\'une verrière (le hall des rayons), jour zénithal'},
    {'id': 'a-belair', 'z': 'arcades', 'r': (382, 172, 42, 14), 'rdc': 'commerces', 'niv': {'o': 5}},
    {'id': 'a-fontaine', 'z': 'arcades', 'r': (382, 198, 42, 44), 'rdc': 'commerces'},
    {'id': 'a-chardon-o', 'z': 'arcades', 'r': (436, 146, 16, 44), 'rdc': 'commerces'},
    {'id': 'a-chardon-e', 'z': 'arcades', 'r': (477, 146, 35, 44), 'rdc': 'logements'},
    {'id': 'a-chardon-s', 'z': 'arcades', 'r': (452, 171, 25, 19), 'rdc': 'commerces'},
    {'id': 'puces', 'z': 'arcades', 'r': (436, 202, 76, 40), 'rdc': 'commerces',
     'nom': 'cour des Anciens Abattoirs (Puces)'},
    # Les Hauteurs (villas, 2 à 3 niveaux, sans gabarit par face)
    {'id': 'h-glycines-n', 'z': 'hauteurs', 'r': (156, 93, 72, 14), 'niv': 2, 'cour': 'pavillons sur jardin'},
    {'id': 'h-glycines-ne', 'z': 'hauteurs', 'r': (234, 88, 24, 19), 'niv': 3, 'cour': 'villa sur jardin'},
    {'id': 'h-glycines-ne2', 'z': 'hauteurs', 'r': (262, 90, 22, 16), 'niv': 2, 'cour': 'villa sur jardin'},
    {'id': 'h-glycines-s', 'z': 'hauteurs', 'r': (160, 117, 56, 12), 'niv': 2, 'cour': 'pavillons sur jardin'},
    {'id': 'saint-vallier', 'z': 'hauteurs', 'r': (224, 117, 32, 14), 'niv': 2, 'cour': 'villa sur jardin',
     'nom': 'villa de Saint-Vallier'},
    {'id': 'h-glycines-s2', 'z': 'hauteurs', 'r': (258, 117, 16, 9), 'niv': 2, 'cour': 'maison sur jardin'},
]

# Bâtiments repères (dessinés par-dessus les îlots): id, nom, rect, niveaux, porte, zone, exception de cour.
REPERES = [
    ('siege', 'Hôtel de la Compagnie (siège)', (8, 281, 37, 39), 10, (40, 320), 'gare',
     'cour intérieure de 13 x 15 m (puits de lumière) au centre du bloc'),
    ('hall', 'Gare Centrale: bâtiment des voyageurs et salle des pas perdus', (96, 316, 60, 28), None, (121, 344), 'gare',
     'bâtiment des voyageurs en deux ailes autour du porche, salle des pas perdus sous la verrière derrière (GARE_AILES)'),
    ('objets-trouves', 'objets trouvés', (156, 316, 10, 10), 1, (161, 316), 'gare', None),
    ('horloge', "tour de l'Horloge", (156, 326, 10, 18), None, None, 'gare', None),
    ('brasserie', 'Brasserie du Terminus', (146, 356, 30, 28), 6, (146, 370), 'gare', None),
    ('cite', 'Cité des cheminots (14 rue de la Lampisterie)', (128, 427, 40, 45), 6, (128, 450), 'gare', None),
    ('hotel-voyageurs', 'hôtel des Voyageurs', (166, 316, 22, 28), 5, (177, 344), 'gare', None),
    ('maison-tramways', 'maison des Tramways', (212, 318, 25, 40), 5, (212, 337), 'gare', None),
    ('depot-trams', 'dépôt des trams', (212, 362, 25, 51), 2, (212, 386), 'gare', 'halle de remisage'),
    ('rotonde', 'dépôt des locomotives (la remise, dite « la rotonde »)', (122, 207, 60, 22), 3, (150, 229), 'depot',
     'remise à locomotives'),
    ('bains', 'Bains du Port', (278, 380, 26, 32), 3, (291, 412), 'quais', 'bassin couvert'),
    ('ecole', 'école communale', (306, 384, 22, 28), 3, (317, 412), 'quais', None),
    ('friterie', 'Friterie du Pont-Tournant', (344, 400, 16, 12), 1, (352, 412), 'quais', None),
    ('commissariat', 'commissariat des Quais', (375, 378, 17, 22), 3, (375, 390), 'quais', None),
    ('imprimerie', 'imprimerie de la Gazette, triporteurs', (322, 327, 39, 27), 3, (342, 354), 'quais',
     'atelier sous sheds'),
    ('passementerie', 'atelier de passementerie', (392, 334, 18, 20), 3, (401, 354), 'quais', None),
    ('halle-poisson', 'halle au poisson', (316, 463, 30, 18), 1, (331, 463), 'quais', 'halle ouverte'),
    ('ecluse', "maison de l'éclusier", (468, 400, 10, 10), 2, (473, 412), 'quais', None),
    ('halles', 'Halles couvertes', (292, 172, 26, 40), 4, (318, 194), 'arcades', None),
    ('bazar', 'Bazar Pivoine', (332, 156, 18, 16), 5, (341, 172), 'arcades', None),
    ('galtier', 'Grands Magasins Galtier', (332, 212, 50, 30), 6, (357, 212), 'arcades', None),
    ('belair', 'Belair Promotion (1er étage)', (382, 172, 22, 14), 5, (382, 180), 'arcades', None),
    ('cabaret', 'cabaret Le Moineau Gris', (292, 150, 14, 20), 4, (306, 160), 'arcades', None),
    ('puces', 'cour des Anciens Abattoirs (Puces)', (448, 214, 52, 16), 1, (436, 222), 'arcades',
     'les Puces sont dans la cour; porte cochère sur la rue des Abattoirs'),
    ('radio', 'tour hertzienne, studios de la radio', (424, 18, 26, 18), 3, (437, 36), 'hauteurs', None),
    ('pigeonnier', 'pigeonnier', (390, 58, 10, 10), 2, (395, 68), 'hauteurs', None),
    ('herbo', 'herboristerie du parc', (356, 91, 14, 12), 2, (363, 103), 'hauteurs', None),
    ('valcourt', 'maison de Valcourt', (302, 91, 14, 12), 2, (309, 103), 'hauteurs', None),
    ('saint-vallier', 'villa de Saint-Vallier', (224, 117, 32, 14), 2, (240, 117), 'hauteurs', None),
    ('corbiere', 'pavillon de Corbière (n° 3)', (166, 95, 10, 12), 2, (171, 107), 'hauteurs', None),
    ('lamy', "maison d'Édouard Lamy", (190, 95, 10, 12), 2, (195, 107), 'hauteurs', None),
    ('edith', "maison d'Édith Sauvage", (214, 95, 10, 12), 2, (219, 107), 'hauteurs', None),
]
REPERES_DANS_ILOT = {'cite', 'brasserie', 'hotel-voyageurs', 'maison-tramways', 'halles', 'galtier', 'puces',
                     'saint-vallier', 'bains', 'ecole', 'friterie', 'commissariat', 'imprimerie', 'passementerie',
                     'ecluse', 'bazar', 'belair', 'cabaret', 'corbiere', 'lamy', 'edith'}

# La Gare Centrale en bâtiment (H0g, 2026-12-05): le repère « hall » ci-dessus garde l'emprise de toute la gare
# côté place. Dedans, le bâtiment des voyageurs est adossé au quai 9 (y 316 à 330): deux ailes de pierre grise de
# 14 m (corps de 14 m au plus, I1) autour d'un porche de 8 m dans l'axe de la rue de la Lampisterie; devant lui, un
# parvis de 14 m (y 330 à 344) prolonge la place. Pourquoi adossé au quai et pas au bord de la place: le parvis
# garde ouverte la diagonale des employés, de la rue de la Compagnie à la rue de l'Horloge, qui fonde les horaires
# de la section 11 (siège à l'arrêt: 189 m); un bâtiment au bord de la place l'allongeait de 8 à 18 m et faisait
# manquer leur tram à Valcourt et au voleur. On traverse le bâtiment par le porche (le vestibule et la salle des pas
# perdus, sous la verrière): une porte d'intérieur ne ferait pas un passage. Le bâtiment cache 8 m du quai 9 à la
# caméra, comme la verrière de 22 m qu'il remplace (porte de la consigne, section 9).
GARE_PARVIS = (96, 330, 60, 14)
GARE_PORCHE = (117, 316, 8, 14)
GARE_AILES = [  # id, nom, emprise, porte (face sud, sur le parvis), nœud du prototype, qui, raison
    ('gare-aile-ouest', 'la Gare Centrale, aile ouest (salle des bagages, consigne)', (96, 316, 21, 14), (106, 330),
     'hall-ouest', 'Compagnie (bagages et consigne)',
     "l'aile ouest du bâtiment des voyageurs garde la salle des bagages: sa porte s'ouvre sur le parvis, au coin "
     "de la rue de la Compagnie où les fiacres déposent les malles; le guichet de la consigne ouvre au nord, sur la "
     "tête du quai 9 (« derrière la consigne », le quai 9 bis)"),
    ('gare-aile-est', "la Gare Centrale, aile est (guichets des billets, salle d'attente)", (125, 316, 31, 14), (141, 330),
     'parvis-e', "Compagnie (guichets, salle d'attente)",
     "l'aile est porte les guichets et la salle d'attente, entre le porche et la tour de l'Horloge qui la termine à "
     "l'angle nord-est de la place; sa porte regarde le parvis (sud), donc la caméra"),
]

# Le nom de la gare peint au fronton (une seule enseigne): sur l'aile est, celle des guichets, au-dessus de sa porte
# (x 141), la plus large des deux faces sud (31 m) et la première que voit qui débouche de la rue de la Lampisterie
# ou de la rue de l'Horloge; l'aile ouest (bagages) garde ses arcades sans fronton.
GARE_ENSEIGNE = {'gare-aile-est': ('HAUTEFONTE', "fronton à horloge et nom peint au-dessus de la porte des guichets")}

# ---------------------------------------------------------------------------
# 4. Le tramway: tracés (x, y, z), arrêts, ouvrages
# ---------------------------------------------------------------------------
# z: hauteur du rail (m). « ouvrage »: segments sur pont, viaduc ou rampe (fermés aux piétons, ils peuvent
# passer sur l'eau ou les voies); « souterrain »: segments en tunnel. Un segment = (indice, indice + 1).
# La Rapide (B) et la fin de la Ceinture (A4) partagent le viaduc de la Mirande et la rampe du boulevard
# (relecture I5): la rampe descend dans la moitié est du boulevard sur 64 m, l'arrêt « Gare » est à son pied.

# La rampe du boulevard et le début du viaduc (plan.md 4.6, `dessiner_rampe.py`): les deux voies tournent autour d'un même
# centre, donc elles restent à 4 m l'une de l'autre, et montent à 9,5 % du pied (y 357,7) à 6 m.
RAMPE_PIED, RAMPE_HAUT, RAMPE_PENTE = 357.7, 316.0, 0.095
RAMPE_CENTRE, RAMPE_ANGLE = (226.0, 316.0), math.asin(15 / 20)


def voie_de_rampe(x0, y_fin, arcs=6):
    """Du pied de la rampe jusqu'à y_fin sur le viaduc: [(x, y, hauteur du rail)], en montant. La hauteur suit la
    longueur de la ligne brisée, pas celle de l'arc: c'est elle que le contrôle de pente mesure."""
    rayon = RAMPE_CENTRE[0] - x0
    pts = [(x0, RAMPE_PIED), (x0, RAMPE_HAUT)]
    for k in range(1, arcs + 1):
        a = RAMPE_ANGLE * k / arcs
        pts.append((round(RAMPE_CENTRE[0] - rayon * math.cos(a), 2), round(RAMPE_CENTRE[1] - rayon * math.sin(a), 2)))
    ux, uy = math.sin(RAMPE_ANGLE), -math.cos(RAMPE_ANGLE)
    longueur = lambda: sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))
    plat = 6.0 / RAMPE_PENTE - longueur()                 # m de voie droite avant d'être à 6 m
    x, y = pts[-1]
    pts.append((round(x + ux * plat, 2), round(y + uy * plat, 2)))
    x, y = pts[-1]
    pts.append((round(x + ux * (y - y_fin) / -uy, 2), y_fin))
    out, d = [(x0, RAMPE_PIED, 0.0)], 0.0
    for a, b in zip(pts, pts[1:]):
        d += math.hypot(b[0] - a[0], b[1] - a[1])
        out.append((b[0], b[1], min(6.0, d * RAMPE_PENTE)))
    return out


VIADUC_A, VIADUC_B = voie_de_rampe(206, 254), voie_de_rampe(202, 252)
TRAM = {
    # Ceinture (A), un seul sens: Gare, Port, Arcades, Hauteurs, Gare.
    'A1': {'ligne': 'A', 'de': 'Gare', 'a': 'Port',
           'pts': [(206, 366, 0), (206, 478, 0), (249, 478, 0.4), (276, 478, 0.4), (294, 466, 0), (310, 458, 0),
                   (350, 458, 0), (350, 424, 0), (360, 418, 0), (368, 418, 0)],
           'ouvrage': [(1, 2), (2, 3), (3, 4), (6, 7)], 'souterrain': []},
    'A2': {'ligne': 'A', 'de': 'Port', 'a': 'Arcades',
           'pts': [(368, 418, 0), (368, 360, 0), (368, 290, 5.6), (368, 256, 6), (368, 249, 6), (328.5, 249, 6),
                   (328.5, 200, 6)],
           'ouvrage': [(1, 2), (2, 3)], 'souterrain': []},
    'A3': {'ligne': 'A', 'de': 'Arcades', 'a': 'Hauteurs',
           'pts': [(328.5, 200, 6), (328.5, 141, 6), (322, 128, None), (300, 104, None), (294, 74, None),
                   (306, 48, None), (334, 38, None), (362, 46, None), (372, 72, None), (366, 98, None),
                   (346, 108, None), (324, 111, 30)],
           'ouvrage': [], 'souterrain': [(1, 10)]},
    'A4': {'ligne': 'A', 'de': 'Hauteurs', 'a': 'Gare',
           'pts': [(324, 111, 30), (290, 113, 30), (268, 104, None), (244, 86, None), (238, 62, None),
                   (252, 42, None), (276, 40, None), (288, 58, None), (286, 90, None), (284, 120, None),
                   (283, 160, None), (283, 215, None), (284, 249, 6)] + VIADUC_A[::-1] + [(206, 366, 0)],
           'ouvrage': [(k, k + 1) for k in range(12, 12 + len(VIADUC_A))], 'souterrain': [(1, 11)]},
    # Rapide (B), deux sens: Gare et Arcades, par le viaduc de la Mirande. Voitures à deux postes de conduite:
    # elle rebrousse à l'arrêt « Gare ».
    'B': {'ligne': 'B', 'de': 'Gare', 'a': 'Arcades',
          'pts': [(202, 366, 0)] + VIADUC_B + [(284, 247, 6), (321.5, 247, 6), (321.5, 200, 6)],
          'ouvrage': [(k, k + 1) for k in range(1, 1 + len(VIADUC_B))], 'souterrain': []},
}


def _interpoler_z():
    """Hauteur des points laissés à None: interpolée à la longueur entre deux points cotés (pente régulière)."""
    for t in TRAM.values():
        p = t['pts']
        cotes = [i for i, q in enumerate(p) if q[2] is not None]
        for i0, i1 in zip(cotes, cotes[1:]):
            lg = [0.0]
            for a, b in zip(p[i0:i1], p[i0 + 1:i1 + 1]):
                lg.append(lg[-1] + dist(a, b))
            for k in range(i0 + 1, i1):
                u = lg[k - i0] / lg[-1]
                p[k] = (p[k][0], p[k][1], p[i0][2] + (p[i1][2] - p[i0][2]) * u)


RAMPE_BD = (200, 316, 8, 41)          # rampe du viaduc dans la moitié est du boulevard (murs de 0 à 3,8 m)
VOIE_DEPOT_TRAMS = [(206, 378), (212, 386), (236, 386)]
ARRETS = {'Gare': (206, 366), 'Port': (368, 418), 'Arcades': (325, 200), 'Hauteurs': (322, 111)}
QUAIS_TRAM = {'Gare': (207.4, 358, 3.6, 16), 'Arcades': (323, 192, 4, 16), 'Port': (369.5, 410, 3, 16),
              'Hauteurs': (316, 104.5, 16, 3)}
OUVRAGES_TRAM = [
    ('viaduc de la Mirande', (236, 276)), ('pont des Tramways', (262, 488)), ('pont du Port', (372, 276)),
    ('tunnel de la Colline', (330, 58)), ('seconde galerie', (238, 54)), ('rampe du boulevard', (209, 330)),
]
PENTE_MAX = 0.095      # 9,5 %: rampe la plus raide admise pour un tram de ville (8 à 10 %)
GABARIT_RAIL = 5.5     # hauteur libre au-dessus d'une voie ferrée (m)

# ---------------------------------------------------------------------------
# 5. Lieux numérotés (commerces, services, lieux de quête)
# ---------------------------------------------------------------------------
# type: histoire, commerce, service, activite, repere

LIEUX = [
    (1, 'gare-voie-9bis', 'voie 9 bis, quai, horloge arrêtée', (60, 311), 'histoire'),
    (2, 'gare-hall', 'hall, consigne (coffre commun)', (110, 330), 'service'),
    (3, 'gare-kiosque', 'kiosque de Nanou', (136, 372), 'commerce'),
    (4, 'gare-boite-jaune', 'boîte aux lettres jaune (matin)', (99, 350), 'histoire'),
    (5, 'gare-siege', 'siège: guichet des badges, 5e, 9e, 10e', (26, 296), 'histoire'),
    (6, 'gare-archives', 'archives (sous-sol du siège)', (26, 310), 'histoire'),
    (7, 'gare-brasserie', 'Brasserie du Terminus (Midi pile)', (161, 370), 'commerce'),
    (8, 'gare-cite', 'Cité des cheminots, dortoir, 5e étage', (148, 449), 'histoire'),
    (9, 'gare-depot', 'dépôt des locomotives (Rosalie)', (160, 218), 'histoire'),
    (10, 'gare-tram', 'arrêt « Gare » (A et B), dépôt des trams', (225, 388), 'service'),
    (11, 'gare-objets-trouves', 'objets trouvés (hall)', (146, 330), 'service'),
    (12, 'quais-tram', 'arrêt « Port »', (384, 428), 'service'),
    (13, 'quais-commissariat', 'commissariat des Quais (Aubier)', (383, 389), 'histoire'),
    (14, 'quais-bains', 'Bains du Port', (291, 396), 'commerce'),
    (15, 'quais-friterie', 'Friterie du Pont-Tournant', (352, 406), 'commerce'),
    (16, 'quais-ecluse', 'écluse Sainte-Barbe, cabane des pêcheurs', (462, 440), 'activite'),
    (17, 'quais-poisson', 'halle au poisson', (331, 472), 'commerce'),
    (18, 'quais-imprimerie', 'imprimerie, garage des triporteurs', (342, 340), 'histoire'),
    (19, 'quais-passementerie', 'atelier de passementerie', (401, 344), 'commerce'),
    (20, 'quais-foire', 'esplanade de la foire', (424, 389), 'activite'),
    (21, 'quais-circuit', 'circuit des Tanneurs', (406, 486), 'activite'),
    (22, 'quais-rue-du-port', 'rue du Port: logements, école', (317, 398), 'service'),
    (23, 'quais-peniches', 'quai aux Ormes, péniches', (430, 428), 'activite'),
    (24, 'arcades-tram', 'arrêt « Arcades » (quais 1 et 2)', (305, 226), 'service'),
    (25, 'arcades-place', 'place des Arcades, fontaine', (357, 192), 'activite'),
    (26, 'arcades-halles', 'Halles (Raymonde)', (305, 192), 'commerce'),
    (27, 'arcades-bazar', 'Bazar Pivoine (Odile)', (341, 164), 'histoire'),
    (28, 'arcades-galtier', 'Grands Magasins Galtier', (357, 228), 'commerce'),
    (29, 'arcades-belair', 'Belair Promotion', (393, 180), 'histoire'),
    (30, 'arcades-puces', 'Puces, brocante de Marcel', (474, 222), 'commerce'),
    (31, 'arcades-cabaret', 'cabaret Le Moineau Gris', (299, 160), 'histoire'),
    (32, 'arcades-square', 'square du Chardon, la Gantière', (464, 160), 'activite'),
    (33, 'arcades-escaliers', 'pied des Escaliers', (372, 152), 'repere'),
    (34, 'hauteurs-tram', 'arrêt « Hauteurs »', (330, 120), 'service'),
    (35, 'hauteurs-radio', 'tour hertzienne, Radio Hautefonte', (437, 27), 'histoire'),
    (36, 'hauteurs-parc', 'parc de la Colline, gloriette', (420, 80), 'activite'),
    (37, 'hauteurs-pigeonnier', 'pigeonnier (Cyprien)', (395, 63), 'activite'),
    (38, 'hauteurs-belvedere', 'belvédère, table d\'orientation', (292, 34), 'repere'),
    (39, 'hauteurs-glycines', 'rue des Glycines, villa de Saint-Vallier', (240, 124), 'histoire'),
    (40, 'hauteurs-herboristerie', 'herboristerie, jardin des simples', (363, 97), 'commerce'),
    (41, 'hauteurs-valcourt', 'maison de Valcourt', (309, 97), 'histoire'),
    (42, 'hauteurs-maison-edith', 'Édith, Édouard, Corbière (pavillons)', (195, 101), 'histoire'),
    (43, 'hauteurs-boite-soir', 'boîte aux lettres jaune (soir)', (288, 119), 'histoire'),
    (44, 'hauteurs-cimetiere', 'cimetière de la Colline (décor, nouveau)', (200, 46), 'repere'),
    (45, 'quais-marchandises', 'cour des marchandises (décor, nouveau)', (420, 300), 'repere'),
]
COUL_LIEU = {'histoire': '#9B4C3B', 'commerce': '#3F6F8F', 'service': '#5C6670', 'activite': '#C2812B', 'repere': '#6E5C9A'}

# Repères du halage (relecture I4: une promenade vivante, un repère tous les 30 m environ).
HALAGE = [
    ((128, 424), 'horlogerie du Terminus: l\'heure à la minute'),
    ((160, 424), 'école de la rue du Terminus: sortie de 11 h 30'),
    ((198, 424), 'kiosque à fleurs du boulevard'),
    ((236, 414), 'pêcheurs sous les tilleuls du quai'),
    ((262, 424), 'passerelle: une péniche accoste à la prise d\'eau'),
    ((292, 424), 'vapeur des Bains, linge aux fenêtres'),
    ((322, 424), 'cour de l\'école: récréation'),
    ((352, 424), 'pont tournant: il pivote à heure fixe'),
]

# ---------------------------------------------------------------------------
# 6. Graphe des déplacements à pied (noeuds nommés, arêtes droites)
# ---------------------------------------------------------------------------

N = {
    # Gare
    'autorail': (52, 311), 'quai-9bis-e': (94, 311), 'tete-quais': (104, 310), 'quai-9': (140, 308),
    'hall': (121, 323), 'hall-porte': (121, 344), 'place': (121, 364), 'kiosque': (136, 368),
    'boite-jaune': (99, 350), 'place-no': (96, 349), 'place-se': (146, 384), 'compagnie-coude': (90, 327),
    'siege': (40, 322), 'cour': (47, 322), 'aig-n': (48, 327), 'hall-ouest': (96, 330), 'porche-n': (121, 315), 'porche-s': (121, 331),
    'place-ne': (146, 350), 'horloge-e': (182, 350), 'bd-horloge': (198, 350), 'brasserie': (146, 370),
    'lamp-n': (121, 384), 'lamp-voyageurs': (121, 390), 'voyageurs-e': (182, 390), 'bd-voyageurs': (198, 390),
    'arret-gare': (208.5, 366), 'bd-arret': (198, 366), 'lamp-terminus': (121, 420), 'cite': (121, 450), 'lamp-lampistes': (121, 478),
    'buffet-s': (182, 413), 'terminus-buffet': (182, 420), 'bd-n': (198, 324), 'hotel': (177, 350),
    'bd-terminus': (198, 420), 'bd-lampistes': (198, 478), 'depot-trams': (210, 386), 'maison-tramways': (210, 337),
    'passage-s': (150, 310), 'passage-n': (150, 232), 'rotonde': (150, 231),
    'quai-mir-n': (243, 322), 'quai-mir-terminus': (243, 420), 'quai-mir-lampistes': (243, 478),
    'aig-terminus': (48, 420), 'aig-lampistes': (48, 478), 'comp-terminus': (90, 420), 'comp-place': (90, 349),
    # Quais
    'passerelle-e': (276, 420), 'bains': (291, 418), 'ecole': (317, 418), 'friterie': (352, 418),
    'arret-port': (368, 418), 'pont-t-s': (350, 458), 'halle-poisson': (331, 458), 'tanneurs-o': (290, 458),
    'commissariat': (368, 390), 'port-imprimerie': (368, 360), 'imprimerie': (342, 360),
    'passementerie': (401, 360), 'esplanade': (424, 389), 'ormes-esplanade': (424, 418), 'ecluse': (462, 418),
    'circuit-no': (360, 463), 'port-marchandises': (368, 322), 'ecluse-imprimerie': (462, 360),
    'ecluse-marchandises': (462, 322), 'marchandises-cour': (420, 322),
    # Arcades
    'arret-arcades': (325, 200), 'tram-neuve': (325, 249), 'merciers-n': (325, 143), 'place-arc': (357, 192),
    'place-arc-so': (332, 212), 'place-arc-no': (332, 172), 'halles': (319, 194), 'bazar': (341, 172),
    'galtier': (357, 212), 'belair': (382, 180), 'fontaine-o': (382, 192), 'montee-s': (372, 172),
    'esc-bas': (372, 143), 'abattoirs-n': (430, 143), 'abattoirs-s': (430, 242), 'puces': (430, 222),
    'fontaine-e': (430, 192), 'puces-o': (430, 196), 'square': (464, 158), 'basse-square': (464, 143),
    'cabaret': (306, 160), 'lampions-e': (325, 160), 'neuve-abattoirs': (430, 249),
    # Hauteurs
    'esc-haut': (400, 111), 'arret-hauteurs': (322, 111), 'valcourt': (309, 111), 'herbo': (363, 111),
    'glycines-e': (290, 111), 'saint-vallier': (240, 111), 'edith': (219, 111), 'lamy': (195, 111),
    'corbiere': (171, 111), 'glycines-o': (150, 111), 'parc-entree': (335, 104), 'jardin': (352, 86),
    'pigeonnier': (395, 70), 'radio': (437, 38), 'belvedere-pied': (318, 62), 'belvedere': (292, 34),
    'gloriette': (420, 80), 'parc-e': (470, 111), 'cimetiere': (150, 80),
}

A = [
    ('autorail', 'quai-9bis-e'), ('quai-9bis-e', 'tete-quais'), ('tete-quais', 'quai-9'), ('tete-quais', 'porche-n'),
    ('quai-9', 'porche-n'), ('porche-n', 'hall'), ('hall', 'porche-s'), ('porche-s', 'hall-porte'),
    ('porche-s', 'hall-ouest'), ('hall-porte', 'place'),
    ('place', 'kiosque'), ('place', 'boite-jaune'), ('boite-jaune', 'place-no'), ('place-no', 'comp-place'),
    ('comp-place', 'compagnie-coude'), ('compagnie-coude', 'aig-n'), ('aig-n', 'cour'), ('cour', 'siege'),
    ('aig-n', 'siege'), ('hall-porte', 'place-ne'), ('hall-ouest', 'hall-porte'), ('hall-ouest', 'compagnie-coude'),
    ('place', 'place-ne'), ('place-ne', 'hotel'), ('hotel', 'horloge-e'), ('horloge-e', 'bd-horloge'),
    ('place', 'brasserie'), ('place-ne', 'brasserie'), ('place', 'lamp-n'), ('place-no', 'place-se'),
    ('hall-porte', 'place-se'), ('place', 'place-se'), ('brasserie', 'place-se'), ('kiosque', 'place-se'),
    ('lamp-n', 'lamp-voyageurs'), ('lamp-voyageurs', 'place-se'), ('place-se', 'voyageurs-e'),
    ('voyageurs-e', 'bd-voyageurs'), ('bd-voyageurs', 'bd-arret'), ('bd-arret', 'arret-gare'), ('bd-horloge', 'bd-arret'),
    ('compagnie-coude', 'siege'), ('bd-voyageurs', 'depot-trams'),
    ('horloge-e', 'voyageurs-e'), ('voyageurs-e', 'buffet-s'), ('buffet-s', 'terminus-buffet'),
    ('lamp-voyageurs', 'lamp-terminus'), ('lamp-terminus', 'cite'), ('cite', 'lamp-lampistes'),
    ('lamp-terminus', 'terminus-buffet'), ('terminus-buffet', 'bd-terminus'), ('bd-n', 'bd-horloge'),
    ('bd-voyageurs', 'bd-terminus'), ('bd-terminus', 'bd-lampistes'), ('lamp-lampistes', 'bd-lampistes'),
    ('bd-n', 'maison-tramways'), ('porche-n', 'passage-s'), ('passage-s', 'passage-n'),
    ('passage-n', 'rotonde'), ('bd-terminus', 'quai-mir-terminus'), ('quai-mir-n', 'quai-mir-terminus'),
    ('quai-mir-terminus', 'quai-mir-lampistes'), ('bd-lampistes', 'quai-mir-lampistes'),
    ('aig-n', 'aig-terminus'), ('aig-terminus', 'aig-lampistes'), ('aig-terminus', 'comp-terminus'),
    ('comp-terminus', 'lamp-terminus'), ('comp-place', 'comp-terminus'),
    ('aig-lampistes', 'lamp-lampistes'), ('quai-mir-terminus', 'passerelle-e'),
    # Quais
    ('passerelle-e', 'bains'), ('bains', 'ecole'), ('ecole', 'friterie'), ('friterie', 'arret-port'),
    ('friterie', 'pont-t-s'), ('pont-t-s', 'halle-poisson'), ('halle-poisson', 'tanneurs-o'),
    ('pont-t-s', 'circuit-no'), ('arret-port', 'commissariat'), ('commissariat', 'port-imprimerie'),
    ('port-imprimerie', 'imprimerie'), ('port-imprimerie', 'passementerie'), ('port-imprimerie', 'port-marchandises'),
    ('arret-port', 'ormes-esplanade'), ('ormes-esplanade', 'esplanade'), ('ormes-esplanade', 'ecluse'),
    ('passementerie', 'esplanade'), ('passementerie', 'ecluse-imprimerie'), ('ecluse-imprimerie', 'ecluse'),
    ('ecluse-imprimerie', 'ecluse-marchandises'), ('ecluse-marchandises', 'marchandises-cour'),
    ('marchandises-cour', 'port-marchandises'),
    # Arcades
    ('arret-arcades', 'tram-neuve'), ('arret-arcades', 'halles'), ('arret-arcades', 'place-arc'),
    ('arret-arcades', 'place-arc-no'), ('arret-arcades', 'place-arc-so'), ('arret-arcades', 'lampions-e'),
    ('lampions-e', 'cabaret'), ('lampions-e', 'merciers-n'), ('place-arc', 'bazar'), ('place-arc-no', 'bazar'),
    ('place-arc', 'galtier'), ('place-arc-so', 'galtier'), ('place-arc', 'belair'), ('place-arc', 'fontaine-o'),
    ('belair', 'fontaine-o'), ('place-arc', 'montee-s'), ('montee-s', 'esc-bas'), ('merciers-n', 'esc-bas'),
    ('esc-bas', 'abattoirs-n'), ('abattoirs-n', 'basse-square'), ('basse-square', 'square'),
    ('abattoirs-n', 'fontaine-e'), ('fontaine-o', 'fontaine-e'), ('fontaine-e', 'puces-o'), ('puces-o', 'puces'),
    ('puces', 'abattoirs-s'), ('abattoirs-s', 'neuve-abattoirs'), ('tram-neuve', 'neuve-abattoirs'),
    # Escaliers: 150 m de marches en lacets (longueur fixée plus bas)
    ('esc-bas', 'esc-haut'),
    # Hauteurs
    ('esc-haut', 'herbo'), ('herbo', 'parc-entree'), ('parc-entree', 'arret-hauteurs'),
    ('arret-hauteurs', 'valcourt'), ('valcourt', 'glycines-e'), ('glycines-e', 'saint-vallier'),
    ('saint-vallier', 'edith'), ('edith', 'lamy'), ('lamy', 'corbiere'), ('corbiere', 'glycines-o'),
    ('glycines-o', 'cimetiere'),
    ('parc-entree', 'jardin'), ('jardin', 'pigeonnier'), ('pigeonnier', 'gloriette'), ('gloriette', 'radio'),
    ('jardin', 'belvedere-pied'), ('belvedere-pied', 'belvedere'), ('herbo', 'parc-e'), ('parc-e', 'gloriette'),
]
LONGUEURS_FIXEES = {('esc-bas', 'esc-haut'): 150.0, ('gloriette', 'radio'): 70.0,
                    ('jardin', 'pigeonnier'): 50.0,    # lacets: la pente du parc ne se monte pas en ligne droite
                    ('jardin', 'belvedere-pied'): 60.0, ('belvedere-pied', 'belvedere'): 43.5}  # chemin du belvédère (102 m dessinés)
# Le passage sous les voies descend et remonte (deux volées de 3 m): 12 m de plus que sa longueur au plan.
ALLONGEMENTS = {('passage-s', 'passage-n'): 12.0}


def dist(p, q):
    return math.hypot(p[0] - q[0], p[1] - q[1])


def graphe():
    g = {k: [] for k in N}
    for a, b in A:
        d = LONGUEURS_FIXEES.get((a, b)) or LONGUEURS_FIXEES.get((b, a)) or dist(N[a], N[b])
        d += ALLONGEMENTS.get((a, b), 0.0) + ALLONGEMENTS.get((b, a), 0.0)
        g[a].append((b, d))
        g[b].append((a, d))
    return g


G = graphe()
_interpoler_z()


def dijkstra(src):
    best = {src: 0.0}
    prev = {}
    tas = [(0.0, src)]
    while tas:
        d, u = heapq.heappop(tas)
        if d > best.get(u, 1e18):
            continue
        for v, w in G[u]:
            nd = d + w
            if nd < best.get(v, 1e18):
                best[v] = nd
                prev[v] = u
                heapq.heappush(tas, (nd, v))
    return best, prev


def chemin(a, b):
    best, prev = dijkstra(a)
    if b not in best:
        return None, None
    p = [b]
    while p[-1] != a:
        p.append(prev[p[-1]])
    return best[b], list(reversed(p))


def temps(m):
    """Mètres à la marche: (secondes réelles, minutes de jeu)."""
    s = m / MARCHE
    return s, s * MIN_JEU_PAR_S


def fmt_s(s):
    s = int(round(s))
    return '%d s' % s if s < 60 else '%d min %02d s' % (s // 60, s % 60)


def fmt_jeu(mn):
    mn = int(round(mn))
    return '%d min' % mn if mn < 60 else '%d h %02d' % (mn // 60, mn % 60)


def fmt_heure(mn):
    mn = int(round(mn)) % (24 * 60)
    return '%d h %02d' % (mn // 60, mn % 60)

# ---------------------------------------------------------------------------
# 7. Suite principale: trajets (noeuds visités, une flèche de tram quand on change de quartier)
# ---------------------------------------------------------------------------


def zone_de(p):
    x, y = p
    if y >= 316 and x < 262:
        return 'gare'
    if (y >= 316 and x >= 262) or (y >= 286 and x >= 372):
        return 'quais'
    if y >= 196 and x < 262:
        return 'gare'
    if y >= 140 and x >= 262:
        return 'arcades'
    return 'hauteurs'


ZONE_NOEUD = {k: zone_de(p) for k, p in N.items()}
ARRET_ZONE = {'gare': 'arret-gare', 'quais': 'arret-port', 'arcades': 'arret-arcades', 'hauteurs': 'arret-hauteurs'}

ACTES = {
    1: ('Acte 1, « Badge provisoire »', '#B5452F', ['autorail', 'hall', 'kiosque', 'siege', 'brasserie', 'bains',
                                                    'depot-trams', 'bains', 'bazar', 'radio', 'siege', 'cite']),
    2: ('Acte 2, « Le registre volé »', '#2F6E9E', ['cite', 'siege', 'commissariat', 'siege', 'bains', 'depot-trams',
                                                   'brasserie']),
    3: ('Acte 3, « Les bonnes raisons »', '#5E8A3A', ['brasserie', 'kiosque', 'siege', 'imprimerie', 'boite-jaune',
                                                      'imprimerie', 'commissariat', 'cour', 'siege']),
    4: ('Acte 4, « Le comptable »', '#7A4FA0', ['cite', 'autorail', 'cite', 'siege', 'bains', 'saint-vallier',
                                                'siege']),
    5: ('Acte 5, « Le conseil »', '#C2812B', ['siege', 'cite', 'siege', 'autorail']),
}
# À pied sur le halage plutôt qu'en tram: la tournée (acte 3) et le retour du commissariat (acte 2).
A_PIED_ENTRE_ZONES = {(2, 'commissariat', 'siege'), (3, 'imprimerie', 'boite-jaune'), (3, 'boite-jaune', 'imprimerie'),
                      (3, 'commissariat', 'cour')}
EN_TRIPORTEUR = set()

# Variante proposée au game designer (relecture I4): les mêmes étapes, des lieux déplacés là où la carte
# a de quoi les porter, et moins d'allers-retours. Rien n'est réécrit ici: le game designer tranche.
ACTES_PROPOSES = {
    1: ACTES[1][2],
    2: ['cite', 'siege', 'commissariat', 'siege', 'bains', 'depot-trams', 'brasserie', 'pigeonnier'],
    3: ['brasserie', 'kiosque', 'siege', 'imprimerie', 'ecluse', 'boite-jaune', 'commissariat', 'cour', 'siege'],
    4: ['cite', 'autorail', 'cite', 'siege', 'rotonde', 'saint-vallier', 'siege'],
    5: ACTES[5][2],
}
A_PIED_PROPOSE = {(2, 'commissariat', 'siege')}
TRIPORTEUR_PROPOSE = {(3, 'imprimerie', 'ecluse'), (3, 'ecluse', 'boite-jaune')}

# Ceinture: un seul sens, Gare, Port, Arcades, Hauteurs. Rapide: Gare et Arcades, deux sens.
ORDRE_A = ['gare', 'quais', 'arcades', 'hauteurs']


def legs_tram(z1, z2):
    """Tronçons de tram de z1 à z2 (liste de (ligne, de, à)), au plus court en segments."""
    def ceinture(a, b):
        i, j = ORDRE_A.index(a), ORDRE_A.index(b)
        return [('A', ORDRE_A[(i + t) % 4], ORDRE_A[(i + t + 1) % 4]) for t in range((j - i) % 4)]

    autre = {'gare': 'arcades', 'arcades': 'gare'}
    options = [ceinture(z1, z2)]
    if z1 in autre:                       # Rapide d'abord, puis la Ceinture
        options.append([('B', z1, autre[z1])] + ceinture(autre[z1], z2))
    if z2 in autre:                       # la Ceinture, puis la Rapide pour finir
        options.append(ceinture(z1, autre[z2]) + [('B', autre[z2], z2)])
    return min(options, key=len)


def trajets(n, seq, a_pied, tripor):
    pied, trams, legs, tri = 0.0, [], [], 0.0
    for a, b in zip(seq, seq[1:]):
        za, zb = ZONE_NOEUD[a], ZONE_NOEUD[b]
        if (n, a, b) in tripor:
            d, p = chemin(a, b)
            tri += d
            legs.append(p)
        elif za == zb or (n, a, b) in a_pied:
            d, p = chemin(a, b)
            if d is None:
                raise SystemExit('acte %d: %s et %s ne se joignent pas à pied' % (n, a, b))
            pied += d
            legs.append(p)
        else:
            d1, p1 = chemin(a, ARRET_ZONE[za])
            d2, p2 = chemin(ARRET_ZONE[zb], b)
            pied += d1 + d2
            legs += [p1, p2]
            trams += legs_tram(za, zb)
    return pied, trams, legs, tri


def trajets_acte(n):
    return trajets(n, ACTES[n][2], A_PIED_ENTRE_ZONES, EN_TRIPORTEUR)

# ---------------------------------------------------------------------------
# 8. Géométrie, bâti et contrôles
# ---------------------------------------------------------------------------


def d_seg(p, a, b):
    ax, ay = a[0], a[1]
    bx, by = b[0], b[1]
    px, py = p[0], p[1]
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def d_poly(p, pts):
    return min(d_seg(p, a, b) for a, b in zip(pts, pts[1:]))


def dans_poly(p, poly):
    x, y = p
    c = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def dans_rect(p, r, marge=0.0):
    x, y, w, h = r
    return x + marge < p[0] < x + w - marge and y + marge < p[1] < y + h - marge


def chevauche(r1, r2, jeu=0.0):
    return (r1[0] < r2[0] + r2[2] - jeu and r2[0] < r1[0] + r1[2] - jeu and
            r1[1] < r2[1] + r2[3] - jeu and r2[1] < r1[1] + r1[3] - jeu)


def points_rect(r, pas=1.0):
    x, y, w, h = r
    out = []
    i = 0.5
    while i < w:
        j = 0.5
        while j < h:
            out.append((x + i, y + j))
            j += pas
        i += pas
    return out


def sur_eau(p):
    return d_poly(p, MIRANDE['axe']) < MIRANDE['larg'] / 2 or d_poly(p, CANAL['axe']) < CANAL['larg'] / 2


RUES_SOL = [r for r in RUES if r['c'] not in ('pont', 'escalier', 'passage', 'sentier')]


def d_rue(p, pts_):
    """Distance à l'axe d'une rue, bouts carrés au ras de l'extrémité (pas d'arrondi au-delà des bouts),
    raccords arrondis aux sommets intérieurs."""
    best = 1e18
    n = len(pts_) - 1
    for i, (a, b) in enumerate(zip(pts_, pts_[1:])):
        dx, dy = b[0] - a[0], b[1] - a[1]
        l2 = dx * dx + dy * dy
        t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2
        if (t < 0 and i == 0) or (t > 1 and i == n - 1):
            continue
        t = max(0.0, min(1.0, t))
        best = min(best, math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy))
    return best


def rue_en(p, sauf=()):
    for r in RUES_SOL:
        if r['id'] in sauf:
            continue
        if d_rue(p, r['pts']) < r['l'] / 2:
            return r
    return None


def sur_rue(p, sauf=()):
    r = rue_en(p, sauf)
    if r:
        return r['id']
    for pl in PLACES:
        if dans_rect(p, pl['rect']):
            return pl['id']
    return None


def sur_voie(p, marge=1.6):
    return any(d_poly(p, v['pts']) < marge for v in VOIES)


FACES = ('n', 'e', 's', 'o')


@functools.lru_cache(maxsize=None)
def voisin_face(r, face):
    v = _voisin_face(r, face, 1.5)
    return _voisin_face(r, face, 3.5) if v[0] == 'vide' else v


def _voisin_face(r, face, ecart):
    """Ce qui borde une face d'un îlot, à 1,5 m dehors: ('rue', rue) | ('place',) | ('eau',) | ('voies',) |
    ('bati',) | ('vide',). On prend le plus fréquent sur la longueur."""
    x, y, w, h = r
    pts = []
    k = 9
    for i in range(k):
        t = (i + 0.5) / k
        if face == 'n':
            pts.append((x + t * w, y - ecart))
        elif face == 's':
            pts.append((x + t * w, y + h + ecart))
        elif face == 'o':
            pts.append((x - ecart, y + t * h))
        else:
            pts.append((x + w + ecart, y + t * h))
    compte = {}
    for p in pts:
        rr = rue_en(p)
        if rr:
            cle = ('rue', rr['id'])
        elif any(dans_rect(p, pl['rect']) for pl in PLACES):
            cle = ('place', None)
        elif sur_eau(p):
            cle = ('eau', None)
        elif dans_poly(p, EMPRISE) or sur_voie(p):
            cle = ('voies', None)
        elif any(dans_rect(p, il['r']) for il in ILOTS) or any(dans_rect(p, b[2]) for b in REPERES):
            cle = ('bati', None)
        else:
            cle = ('vide', None)
        compte[cle] = compte.get(cle, 0) + 1
    return max(compte, key=compte.get)


RUE_PAR_ID = {r['id']: r for r in RUES}


def niv_face(il, face):
    """Niveaux d'une face d'îlot selon la règle du quartier (section 2 de plan.md), forçages compris."""
    niv = il.get('niv')
    if isinstance(niv, int):
        return niv
    if isinstance(niv, dict) and face in niv:
        return niv[face]
    g = GABARIT[il['z']]
    v = voisin_face(il['r'], face)
    if face in ('n', 'e'):
        if v[0] == 'rue':
            return g['bas_large'] if RUE_PAR_ID[v[1]]['l'] >= 12 else g['bas_etroit']
        return g['haut']
    if v[0] == 'place' or v[0] == 'eau' or (v[0] == 'rue' and RUE_PAR_ID[v[1]]['l'] >= 20):
        return g['ouvert']
    return g['haut']


def corps_ilot(il):
    """Corps de bâtiment d'un îlot: liste de (rect, niveaux, face), et la cour (rect ou None)."""
    if 'corps' in il:
        return list(il['corps']), il.get('cour_rect')
    x, y, w, h = il['r']
    if il['z'] == 'hauteurs':
        return [((x, y, w, h), niv_face(il, 'n'), 'n')], None
    n, e, s, o = (niv_face(il, f) for f in FACES)
    m = min(w, h)
    if il.get('cour') is None and m >= 26:
        p = min(12.0, (m - 12) / 2)
        return ([((x, y, w, p), n, 'n'), ((x + w - p, y + p, p, h - p), e, 'e'),
                 ((x, y + h - p, w - p, p), s, 's'), ((x, y + p, p, h - 2 * p), o, 'o')],
                (x + p, y + p, w - 2 * p, h - 2 * p))
    if il.get('cour') and m >= 26:          # cour couverte (grand magasin): un seul volume, gabarit de la face nord
        return [((x, y, w, h), max(n, s), 'n')], None
    if w >= h:                               # îlot mince: deux corps adossés, coin sud-est à la hauteur de la face est
        c = min(12.0, w / 3)
        return [((x, y, w, h / 2), n, 'n'), ((x, y + h / 2, w - c, h / 2), s, 's'),
                ((x + w - c, y + h / 2, c, h / 2), e, 'e')], None
    c = min(12.0, h / 3)
    return [((x + w / 2, y, w / 2, h), e, 'e'), ((x, y + c, w / 2, h - c), o, 'o'), ((x, y, w / 2, c), n, 'n')], None


CORPS = {}
COURS = {}
for _il in ILOTS:
    CORPS[_il['id']], COURS[_il['id']] = corps_ilot(_il)


def porte_cochere(il):
    """Porte cochère d'un îlot à cour: au milieu de la face sur la rue la plus calme (la plus étroite)."""
    if COURS.get(il['id']) is None:
        return None
    x, y, w, h = il['r']
    choix = []
    for f in FACES:
        v = voisin_face(il['r'], f)
        if v[0] == 'rue':
            choix.append((RUE_PAR_ID[v[1]]['l'], f, RUE_PAR_ID[v[1]]['nom']))
        elif v[0] == 'place':
            choix.append((99, f, 'sur la place'))
    if not choix:
        return None
    _, f, nom = min(choix)
    pos = {'n': (x + w / 2, y), 's': (x + w / 2, y + h), 'o': (x, y + h / 2), 'e': (x + w, y + h / 2)}[f]
    return pos, f, nom


# Toits et façades des corps d'immeuble (ADR 0027). Règle écrite dans plan.md, section 2.
INDUSTRIELS = {'entrepots', 'ateliers'}                     # rez-de-chaussée industriel: toit terrasse, brique
TERRASSE_ILOTS = {'cite', 'halles'}                          # la Cité de brique et la halle couverte
EDIFICES_PUBLICS = {'maison-tramways'}                       # bureaux de la Compagnie: pierre grise
# Palette d'une rue ou d'une place: (variante principale, deuxième, troisième), chacune avec sa raison.
PALETTES = {
    'place': ('pierre-blonde', 'pierre-grise', 'enduit-ocre'),        # la pierre de la falaise: la façade de la ville
    'boulevard': ('pierre-blonde', 'pierre-grise', 'enduit-ocre'),
    'compagnie': ('pierre-grise', 'brique', 'pierre-blonde'),         # la Compagnie bâtit en pierre grise, ses cités en brique
    'cite': ('brique', 'enduit-ocre', 'pierre-grise'),                # cités ouvrières, dépôts, ateliers
    'secondaire': ('enduit-ocre', 'pierre-blonde', 'brique'),         # rues secondaires: enduit, le moins cher
}
MOTIFS = ((0, 1), (0, 1, 2), (0, 2))                         # ensembles consécutifs toujours différents


def toit_ilot(il):
    if il['id'] in TERRASSE_ILOTS or (il.get('rdc') in INDUSTRIELS and il['id'] not in EDIFICES_PUBLICS):
        return 'terrasse'
    return 'zinc'


def contexte_corps(il, face):
    """(clé de groupe de voisins, clé de palette) pour un corps d'îlot vu de sa face."""
    if face not in FACES:
        return ('pignon', il['id']), 'secondaire'
    v = voisin_face(il['r'], face)
    if v[0] == 'rue':
        rid = v[1]
        cle = (rid, face)
        if rid in ('compagnie', 'compagnie-s'):
            pal = 'compagnie'
        elif RUE_PAR_ID[rid]['c'] == 'boulevard':
            pal = 'boulevard'
        else:
            pal = 'secondaire'
    elif v[0] == 'place':
        cle, pal = ('place', face), 'place'
    else:
        cle, pal = ('autre', face), 'secondaire'
    if il['id'] in TERRASSE_ILOTS or il.get('rdc') in INDUSTRIELS or il['z'] == 'quais':
        pal = 'cite'
    if il['id'] in EDIFICES_PUBLICS:
        pal = 'compagnie'
    return cle, pal


def _pos_le_long(cle, r):
    rid = cle[0]
    horizontale = rid in RUE_PAR_ID and RUE_PAR_ID[rid]['pts'][0][1] == RUE_PAR_ID[rid]['pts'][-1][1]
    if rid == 'place':
        horizontale = cle[1] in ('n', 's')
    return r[0] + r[2] / 2 if horizontale else r[1] + r[3] / 2


def calculer_styles():
    """STYLES[(id d'îlot, rect du corps)] = (toit, variantes); groupes: les corps voisins d'une même rue."""
    groupes = {}
    for il in ILOTS:
        if il['z'] == 'hauteurs':
            continue
        for r, nv, f in CORPS[il['id']]:
            cle, pal = contexte_corps(il, f)
            groupes.setdefault(cle, []).append((_pos_le_long(cle, r), il, r, nv, f, pal))
    styles = {}
    for cle, lst in groupes.items():
        lst.sort(key=lambda t: (t[0], t[1]['id']))
        prec = None
        for k, (_, il, r, nv, f, pal) in enumerate(lst):
            P = PALETTES[pal]
            var = None
            for d in range(3):
                var = [P[i] for i in MOTIFS[(k + d) % 3]]
                if prec is None or set(var) != set(prec):
                    break
            styles[(il['id'], tuple(r))] = (toit_ilot(il), var)
            prec = var
    return styles, groupes


STYLES, GROUPES_FACADES = calculer_styles()
STYLE_EDIFICES = {'siege': ('zinc', ['pierre-grise']), 'objets-trouves': ('terrasse', ['pierre-grise']),
                  'rampe-tram': ('terrasse', ['pierre-grise']), 'depot-trams': ('terrasse', ['brique', 'pierre-grise']),
                  'brasserie': ('zinc', ['pierre-blonde', 'enduit-ocre'])}


def controle_facades():
    err = []
    for cle, lst in GROUPES_FACADES.items():
        prec = None
        for _, il, r, nv, f, pal in lst:
            toit, var = STYLES[(il['id'], tuple(r))]
            if not 1 <= len(var) <= 3:
                err.append('façades: %s a %d variantes' % (il['id'], len(var)))
            if prec is not None and set(var) == set(prec[1]):
                err.append('façades: %s et %s, voisins sur %s, ont les mêmes variantes' % (prec[0], il['id'], cle))
            prec = (il['id'], var)
    return err


def volumes(toit=0.0):
    """Volumes qui cachent: (rect, hauteur, nom, id). Corniche des corps, plus `toit`."""
    out = []
    for il in ILOTS:
        for r, nv, _ in CORPS[il['id']]:
            out.append((r, hauteur(nv) + toit, il.get('nom', 'îlot') + ' (%d niv.)' % nv, il['id']))
    for bid, nom, r, nv, _, _, _ in REPERES:
        if bid in REPERES_DANS_ILOT:
            continue
        h = HAUTEURS_REPERES.get(bid, hauteur(nv) + toit if nv else 8.0)
        out.append((r, h, nom, bid))
    return out


PLONGEE = 50.0       # degrés, caméra encrée au zoom de jeu (INK_SETTINGS.camera.pitchFarDeg)
PENTE_RAYON = math.sqrt(2) * math.tan(math.radians(PLONGEE))   # m de hauteur gagnés par pas (1 m en x et en y)
HAUTEURS_REPERES = {'siege': 36.0, 'hall': 22.0, 'horloge': 50.0, 'rotonde': 11.0, 'radio': 45.0,
                    'depot-trams': 9.0, 'objets-trouves': 6.0}
VOLUMES_TOIT = volumes(2.0)
VOLUMES_CORNICHE = volumes(0.0)


def masque(p, vols, h_point=1.2, ignorer=None):
    tmax = 55.0 / PENTE_RAYON
    proches = [v for v in vols if v[0][0] < p[0] and v[0][0] + v[0][2] > p[0] - tmax and
               v[0][1] + v[0][3] > p[1] and v[0][1] < p[1] + tmax]
    t = 0.25
    while t < tmax:
        q = (p[0] - t, p[1] + t)
        for r, h, nom, bid in proches:
            if bid == ignorer:
                continue
            if dans_rect(q, r) and h > t * PENTE_RAYON + h_point:
                return nom
        t += 0.25
    return None


def masque_camera(p, ignorer=None):
    """Premier volume qui cache p depuis la caméra par défaut (sud-ouest), ou None."""
    ign = ([il['r'] for il in ILOTS if il['id'] == ignorer] or [b[2] for b in REPERES if b[0] == ignorer])[:1]
    for x, y, w, h in ign:
        # Côté de la façade où est le point: une façade nord ou est tourne le dos à la caméra.
        cotes = {'nord': abs(p[1] - y), 'sud': abs(p[1] - (y + h)), 'ouest': abs(p[0] - x), 'est': abs(p[0] - (x + w))}
        cote = min(cotes, key=cotes.get)
        if cote in ('nord', 'est'):
            return 'sa propre façade, tournée vers %s (dos à la caméra)' % ('le nord' if cote == 'nord' else "l'est")
    return masque(p, VOLUMES_TOIT, 1.2, ignorer)


SEUILS_VISIBLE = {'rue': 0.40, 'boulevard': 0.40, 'secondaire': 0.30, 'quai': 0.30}
LARGEUR_MIN = {'rue': 14, 'boulevard': 20}


@functools.lru_cache(maxsize=None)
def chaussee_visible():
    """Par rue: largeur de chaussée visible au sol à la caméra par défaut (sud-ouest, 50 degrés), mesurée en
    travers tous les 2 m là où le côté qui cache (sud d'une rue est-ouest, ouest d'une rue nord-sud) est bâti.
    Rend {id: (médiane, min, part médiane, nombre de mesures)}."""
    out = {}
    for r in RUES:
        if r['c'] not in SEUILS_VISIBLE:
            continue
        mesures = []
        for a, b in zip(r['pts'], r['pts'][1:]):
            lg = dist(a, b)
            if lg == 0:
                continue
            ux, uy = (b[0] - a[0]) / lg, (b[1] - a[1]) / lg
            horizontale = abs(ux) > abs(uy)
            t = 2.0
            while t < lg - 1.0:
                m = (a[0] + ux * t, a[1] + uy * t)
                # côté qui cache: sud pour une rue est-ouest, ouest pour une rue nord-sud
                cote = (0.0, 1.0) if horizontale else (-1.0, 0.0)
                dehors = (m[0] + cote[0] * (r['l'] / 2 + 1.5), m[1] + cote[1] * (r['l'] / 2 + 1.5))
                borde = any(dans_rect(dehors, v[0]) for v in VOLUMES_CORNICHE)
                if borde and not any(dans_rect(m, pl['rect']) for pl in PLACES) and not rue_en(m, sauf=(r['id'],)):
                    vis = 0.0
                    s = -r['l'] / 2 + 0.125
                    while s < r['l'] / 2:
                        q = (m[0] - cote[0] * s, m[1] - cote[1] * s)
                        if masque(q, VOLUMES_CORNICHE, 0.0) is None:
                            vis += 0.25
                        s += 0.25
                    mesures.append(vis)
                t += 2.0
        if mesures:
            mesures.sort()
            med = mesures[len(mesures) // 2]
            out[r['id']] = (med, mesures[0], med / r['l'], len(mesures))
        else:
            out[r['id']] = (r['l'], r['l'], 1.0, 0)
    return out


def bouts_voies():
    """Contrôle des voies ferrées: chaque bout raccordé à une autre voie, buté, sur la plaque ou au bord."""
    erreurs = []
    for v in VOIES:
        for cle, p in (('debut', v['pts'][0]), ('fin', v['pts'][-1])):
            if v.get('heurtoir') == cle or v.get('plaque') == cle and dist(p, PLAQUE[0]) <= PLAQUE[1]:
                continue
            if p[0] <= 0.5 or p[0] >= L - 0.5 or p[1] <= 0.5 or p[1] >= H - 0.5:
                continue
            if any(o is not v and d_poly(p, o['pts']) < 0.6 for o in VOIES):
                continue
            erreurs.append('voie %s: bout %s en (%.1f, %.1f) ni raccordé, ni buté, ni au bord' % (v['id'], cle, p[0], p[1]))
    # Chaque dépôt sur un rail: la remise des locomotives (voies depuis la plaque), le dépôt des trams.
    rot = [b for b in REPERES if b[0] == 'rotonde'][0][2]
    if not all(dans_rect((x - 1, y), rot) for x, y in REMISE_VOIES):
        erreurs.append('remise des locomotives: une voie de la plaque n\'entre pas dans la remise')
    dep = [b for b in REPERES if b[0] == 'depot-trams'][0][2]
    if not dans_rect(VOIE_DEPOT_TRAMS[-1], dep) or d_poly(VOIE_DEPOT_TRAMS[0], [p[:2] for p in TRAM['A1']['pts']]) > 0.6:
        erreurs.append('dépôt des trams: sa voie ne part pas de la ligne ou n\'entre pas dans le dépôt')
    return erreurs


def batiments_rects():
    out = []
    for il in ILOTS:
        for r, _, _ in CORPS[il['id']]:
            out.append((il['id'], r))
    for b in REPERES:
        out.append((b[0], b[2]))
    return out


@functools.lru_cache(maxsize=None)
def tram_controle():
    """Tram contre bâti, eau, voies ferrées, pente. Rend (erreurs, pentes {tronçon: pente max})."""
    erreurs = []
    pentes = {}
    bats = [(i, r) for i, r in batiments_rects() if i != 'depot-trams']
    for k, t in TRAM.items():
        pts = t['pts']
        pmax = 0.0
        for i, (a, b) in enumerate(zip(pts, pts[1:])):
            lg = dist(a, b)
            if lg == 0:
                continue
            pente = abs(b[2] - a[2]) / lg
            pmax = max(pmax, pente)
            if pente > PENTE_MAX + 1e-9:
                erreurs.append('tram %s: pente de %.1f %% entre (%g, %g) et (%g, %g)' % (k, 100 * pente, a[0], a[1], b[0], b[1]))
            if any(s <= i < e for s, e in t['souterrain']):
                continue
            ouvrage = (i, i + 1) in t['ouvrage']
            ux, uy = (b[0] - a[0]) / lg, (b[1] - a[1]) / lg
            n = int(lg)
            for j in range(n + 1):
                u = j / max(1, n)
                c = (a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u)
                z = a[2] + (b[2] - a[2]) * u
                for sgn in (-1.4, 0, 1.4):
                    q = (c[0] - uy * sgn, c[1] + ux * sgn)
                    for bid, r in bats:
                        if dans_rect(q, r):
                            erreurs.append('tram %s traverse %s en (%.0f, %.0f)' % (k, bid, q[0], q[1]))
                            break
                    else:
                        continue
                    break
                if sur_eau(c) and not ouvrage:
                    erreurs.append('tram %s sur l\'eau hors ouvrage en (%.0f, %.0f)' % (k, c[0], c[1]))
                if sur_voie(c, 1.0) and (not ouvrage or z < GABARIT_RAIL):
                    erreurs.append('tram %s sur une voie ferrée en (%.0f, %.0f), à %.1f m' % (k, c[0], c[1], z))
        pentes[k] = pmax
    # dédoublonner (un même obstacle se signale une fois par tronçon)
    vus, out = set(), []
    for e in erreurs:
        cle = e.split(' en (')[0]
        if cle not in vus:
            vus.add(cle)
            out.append(e)
    return out, pentes


def controle_cours():
    """Profondeur des corps de bâtiment (14 m au plus, lumière des deux côtés), sauf exception écrite."""
    erreurs = []
    for il in ILOTS:
        for r, nv, f in CORPS[il['id']]:
            prof = min(r[2], r[3])
            if prof > 14.01 and not il.get('cour') and il['z'] != 'hauteurs':
                erreurs.append('îlot %s: corps %s de %.1f m de profondeur (14 m au plus)' % (il['id'], f, prof))
    for bid, nom, r, nv, porte, z, exc in REPERES:
        if bid in REPERES_DANS_ILOT or z == 'hauteurs':
            continue
        if min(r[2], r[3]) > 14.01 and not exc:
            erreurs.append('repère %s: %.0f m de profondeur sans cour ni exception écrite' % (bid, min(r[2], r[3])))
    return erreurs


def controler():
    erreurs = []
    # Bâti: ni sur l'eau, ni sur une rue ou une place, ni dans l'emprise des voies (sauf siège et dépôt).
    tout_bati = [('corps %s' % i, r) for i, r in batiments_rects()
                 if i not in ('hall', 'horloge', 'objets-trouves') and i not in REPERES_DANS_ILOT]
    for nom, r in tout_bati:
        for p in points_rect(r, 1.0):
            if sur_eau(p):
                erreurs.append('%s sur l\'eau en %s' % (nom, p))
                break
            q = sur_rue(p)
            if q:
                erreurs.append('%s sur %s en %s' % (nom, q, p))
                break
            if (dans_poly(p, EMPRISE) or sur_voie(p, 1.8)) and nom not in ('corps siege', 'corps rotonde'):
                erreurs.append('%s dans l\'emprise des voies en %s' % (nom, p))
                break
    # Deux îlots ne se chevauchent pas; les corps restent dans leur îlot.
    for i, a in enumerate(ILOTS):
        for b in ILOTS[i + 1:]:
            if chevauche(a['r'], b['r']):
                erreurs.append('îlots qui se chevauchent: %s et %s' % (a['id'], b['id']))
    # Repères hors îlot qui se chevauchent.
    libres = [b for b in REPERES if b[0] not in REPERES_DANS_ILOT]
    for i, b1 in enumerate(libres):
        for b2 in libres[i + 1:]:
            if chevauche(b1[2], b2[2]):
                erreurs.append('repères qui se chevauchent: %s et %s' % (b1[0], b2[0]))
    # Noeuds du graphe: jamais dans l'eau (sauf sur un pont), jamais dans un bâtiment.
    ponts = [r for r in RUES if r['c'] == 'pont']
    for k, p in N.items():
        if sur_eau(p) and not any(d_poly(p, r['pts']) <= r['l'] / 2 for r in ponts):
            erreurs.append('noeud %s dans l\'eau' % k)
        for bid, r in batiments_rects():
            if dans_rect(p, r, 0.6) and bid not in ('hall',):
                erreurs.append('noeud %s dans %s' % (k, bid))
    # Arêtes du graphe: ne traversent l'eau que par un pont.
    for a, b in A:
        pa, pb = N[a], N[b]
        n = max(2, int(dist(pa, pb)))
        for t in range(1, n):
            p = (pa[0] + (pb[0] - pa[0]) * t / n, pa[1] + (pb[1] - pa[1]) * t / n)
            if sur_eau(p) and not any(d_poly(p, r['pts']) <= r['l'] / 2 + 0.5 for r in ponts):
                erreurs.append('arête %s-%s dans l\'eau en (%.0f, %.0f)' % (a, b, p[0], p[1]))
                break
    # Chaque quartier se rejoint à pied depuis son arrêt.
    for k in N:
        d, _ = chemin(ARRET_ZONE[ZONE_NOEUD[k]], k)
        if d is None:
            erreurs.append('noeud %s hors de portée de son arrêt' % k)
    # Aucun passage à pied entre Gare et Arcades, Quais et Arcades, Quais et Hauteurs, Gare et Hauteurs.
    for z1, z2 in (('gare', 'arcades'), ('quais', 'arcades'), ('quais', 'hauteurs'), ('gare', 'hauteurs')):
        d, _ = chemin(ARRET_ZONE[z1], ARRET_ZONE[z2])
        if d is not None:
            erreurs.append('passage à pied interdit entre %s et %s (%d m)' % (z1, z2, d))
    # B1: largeur des rues principales et chaussée visible.
    vis = chaussee_visible()
    for r in RUES:
        if r['c'] in LARGEUR_MIN and r['l'] < LARGEUR_MIN[r['c']]:
            erreurs.append('%s: %d m, moins que les %d m d\'une rue principale' % (r['nom'], r['l'], LARGEUR_MIN[r['c']]))
        if r['id'] in vis and vis[r['id']][2] < SEUILS_VISIBLE[r['c']] - 1e-6:
            erreurs.append('%s: chaussée visible %.1f m sur %d (%d %%), moins que %d %%' % (
                r['nom'], vis[r['id']][0], r['l'], round(100 * vis[r['id']][2]), round(100 * SEUILS_VISIBLE[r['c']])))
    # B2, B3, I1.
    erreurs += bouts_voies()
    erreurs += tram_controle()[0]
    erreurs += controle_cours()
    erreurs += controle_facades()
    return erreurs

# ---------------------------------------------------------------------------
# 9. Mesures pour plan.md
# ---------------------------------------------------------------------------


def aire_poly(poly):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]))) / 2


POINTS_VUS = [  # (libellé, point, bâtiment de la porte à ignorer)
    ('marchepied de l\'autorail (quai 9 bis, x 52)', (52, 311), None),
    ('milieu du quai 9 bis', (72, 311.5), None), ('porte de la consigne', (97, 311.5), 'hall'),
    ('rame de banlieue, quai 9 (x 140)', (140, 303), None),
    ('cour du siège (comptage des pas)', (46.5, 300), 'siege'), ('porte du siège', (40, 321), 'siege'),
    ('porte du hall sur la place', (121, 345), 'hall'), ('kiosque', (136, 368), None),
    ('boîte jaune du matin', (99, 350), None), ('porte et terrasse de la brasserie', (144, 370), 'brasserie'),
    ('arrêt « Gare »', (209, 366), None), ('porte de la Cité', (127, 450), 'cite'),
    ('porte du dépôt des locomotives', (150, 230), 'rotonde'),
    ('arrêt « Port »', (368, 418), None), ('porte des Bains', (291, 413), 'bains'),
    ('porte du commissariat', (374, 390), 'commissariat'), ('porte de l\'imprimerie', (342, 355), 'imprimerie'),
    ('arrêt « Arcades »', (325, 200), None), ('vitrine du Bazar', (341, 173), 'bazar'),
    ('vitrine de Galtier', (357, 211), 'galtier'), ('porte des Halles (rue des Tramways)', (319, 194), 'halles'),
    ('porte des Puces (rue des Abattoirs)', (435, 222), 'puces'),
    ('arrêt « Hauteurs »', (322, 111), None), ('porte de Valcourt', (309, 104), 'valcourt'),
    ("porte d'Édith", (219, 108), 'edith'), ('jardin de Saint-Vallier', (240, 140), 'saint-vallier'),
]


def mesures():
    out = {}
    out['camera'] = [(lib, masque_camera(p, ign)) for lib, p, ign in POINTS_VUS]
    out['visible'] = chaussee_visible()
    paires = [
        ('Gare', 'porte de l\'autorail à la consigne (bout du quai 9 bis)', 'autorail', 'quai-9bis-e', 110),
        ('Gare', 'porte du hall au kiosque', 'hall-porte', 'kiosque', 30), ('Gare', 'hall au siège', 'hall', 'siege', 40),
        ('Gare', 'place à la brasserie', 'place', 'brasserie', 30), ('Gare', 'place à la Cité', 'place', 'cite', 90),
        ('Gare', 'place au dépôt des locomotives', 'place', 'rotonde', 120),
        ('Gare', 'porte du hall à l\'arrêt « Gare »', 'hall-porte', 'arret-gare', 60),
        ('Gare', 'quai 9 bis à la Cité', 'autorail', 'cite', 200),
        ('Gare', 'porte du siège à l\'arrêt « Gare »', 'siege', 'arret-gare', 182),
        ('Gare', 'porte du siège à la boîte jaune', 'siege', 'boite-jaune', 79),
        ('Quais', 'arrêt au commissariat', 'arret-port', 'commissariat', 35),
        ('Quais', 'arrêt aux Bains', 'arret-port', 'bains', 50), ('Quais', 'arrêt à la friterie', 'arret-port', 'friterie', 40),
        ('Quais', 'arrêt à l\'imprimerie', 'arret-port', 'imprimerie', 60),
        ('Quais', 'arrêt à la passementerie', 'arret-port', 'passementerie', 55),
        ('Quais', 'arrêt à l\'écluse', 'arret-port', 'ecluse', 100), ('Quais', 'arrêt à l\'esplanade', 'arret-port', 'esplanade', 70),
        ('Quais', 'arrêt au circuit des Tanneurs', 'arret-port', 'circuit-no', 120),
        ('Arcades', 'arrêt à la place', 'arret-arcades', 'place-arc', 20), ('Arcades', 'arrêt aux Halles', 'arret-arcades', 'halles', 30),
        ('Arcades', 'arrêt au Bazar', 'arret-arcades', 'bazar', 40), ('Arcades', 'arrêt à Galtier', 'arret-arcades', 'galtier', 35),
        ('Arcades', 'arrêt à Belair', 'arret-arcades', 'belair', 45), ('Arcades', 'arrêt aux Puces', 'arret-arcades', 'puces', 90),
        ('Arcades', 'arrêt au cabaret', 'arret-arcades', 'cabaret', 80), ('Arcades', 'arrêt au square', 'arret-arcades', 'square', 70),
        ('Arcades', 'arrêt au pied des Escaliers', 'arret-arcades', 'esc-bas', 60),
        ('Hauteurs', 'arrêt à la tour', 'arret-hauteurs', 'radio', 150), ('Hauteurs', 'arrêt au parc', 'arret-hauteurs', 'parc-entree', 40),
        ('Hauteurs', 'arrêt au pigeonnier', 'arret-hauteurs', 'pigeonnier', 90),
        ('Hauteurs', 'arrêt à l\'herboristerie', 'arret-hauteurs', 'herbo', 60),
        ('Hauteurs', 'arrêt au belvédère', 'arret-hauteurs', 'belvedere', 130),
        ('Hauteurs', 'arrêt à la rue des Glycines (Saint-Vallier)', 'arret-hauteurs', 'saint-vallier', 100),
        ('Hauteurs', 'arrêt à la maison d\'Édith', 'arret-hauteurs', 'edith', 120),
        ('Hauteurs', 'arrêt à la maison de Valcourt', 'arret-hauteurs', 'valcourt', 70),
    ]
    lignes = []
    for q, lib, a, b, doc in paires:
        d, _ = chemin(a, b)
        s, mj = temps(d)
        lignes.append((q, lib, doc, d, s, mj))
    out['distances'] = lignes
    passages = []
    for lib, a, b, doc in (('halage: place de la Gare à l\'arrêt « Port »', 'place', 'arret-port', '400 m, « 4 à 5 min »'),
                           ('Escaliers: place des Arcades à l\'arrêt « Hauteurs »', 'place-arc', 'arret-hauteurs', '150 m de marches, « 2 min 30 à 3 min 30 »')):
        d, _ = chemin(a, b)
        s, mj = temps(d)
        passages.append((lib, doc, d, s, mj, d / COURSE))
    out['passages'] = passages
    horaire = {'A1': 10, 'A2': 10, 'A3': 10, 'A4': 10, 'B': 8}
    trams = []
    _, pentes = tram_controle()
    for k, t in TRAM.items():
        lg = sum(dist(a, b) for a, b in zip(t['pts'], t['pts'][1:]))
        s_reel = horaire[k] * S_PAR_HEURE / 60.0
        trams.append((t['ligne'], t['de'], t['a'], lg, horaire[k], s_reel, lg / s_reel, lg / 7.0, pentes[k]))
    out['trams'] = trams
    dens = []
    for z in ('gare', 'quais', 'arcades', 'hauteurs'):
        poly = ZONES[z]['poly']
        aire = aire_poly(poly)
        corps = [(r, nv) for il in ILOTS if il['z'] == z for r, nv, _ in CORPS[il['id']]]
        bati = sum(r[2] * r[3] for r, _ in corps)
        cours = sum(c[2] * c[3] for il in ILOTS if il['z'] == z for c in [COURS[il['id']]] if c)
        rues = 0
        pas = 2.0
        y = 1.0
        while y < H:
            x = 1.0
            while x < L:
                p = (x, y)
                if dans_poly(p, poly) and not sur_eau(p) and sur_rue(p):
                    rues += 1
                x += pas
            y += pas
        niv = [nv for _, nv in corps]
        moy = sum(r[2] * r[3] * nv for r, nv in corps) / max(1, bati)
        dens.append((ZONES[z]['nom'], aire, bati, bati / aire, cours, rues * pas * pas, min(niv), max(niv), moy))
    out['densite'] = dens
    cont = []
    tout_bati = [r for _, r in batiments_rects()]
    for z in ('gare', 'quais', 'arcades'):
        tot = bord = 0
        for r in RUES:
            if r['c'] in ('pont', 'escalier', 'passage', 'quai', 'ruelle', 'sentier'):
                continue
            for a, b in zip(r['pts'], r['pts'][1:]):
                lg = dist(a, b)
                if lg == 0:
                    continue
                ux, uy = (b[0] - a[0]) / lg, (b[1] - a[1]) / lg
                nx, ny = -uy, ux
                t = 0.5
                while t < lg:
                    m = (a[0] + ux * t, a[1] + uy * t)
                    if not dans_poly(m, ZONES[z]['poly']):
                        t += 1
                        continue
                    for sgn in (1, -1):
                        p = (m[0] + sgn * nx * (r['l'] / 2 + 1.5), m[1] + sgn * ny * (r['l'] / 2 + 1.5))
                        if sur_rue(p) or sur_eau(p) or dans_poly(p, EMPRISE):
                            continue
                        tot += 1
                        if any(dans_rect(p, rr) for rr in tout_bati):
                            bord += 1
                    t += 1
        cont.append((ZONES[z]['nom'], bord / max(1, tot)))
    out['continuite'] = cont
    hier = {}
    for r in RUES:
        lg = sum(dist(a, b) for a, b in zip(r['pts'], r['pts'][1:]))
        hier.setdefault((r['c'], r['l']), []).append((r['nom'], lg))
    out['hierarchie'] = hier
    au = os.path.join(JEU, 'donnees-src', 'lieux', 'aubrune', 'plan')
    with open(os.path.join(au, 'lieu.json'), encoding='utf-8') as f:
        lieu = json.load(f)
    with open(os.path.join(au, 'dehors', 'batiments.json'), encoding='utf-8') as f:
        bats = json.load(f)['batiments']
    bati_au = sum(b['rect'][2] * b['rect'][3] for b in bats if b['id'] != 'quai_b')
    out['aubrune'] = (lieu['taille']['largeur'], lieu['taille']['hauteur'], len(bats) - 1, bati_au)
    out['actes'] = {n: trajets_acte(n) for n in ACTES}
    out['actes_proposes'] = {n: trajets(n, ACTES_PROPOSES[n], A_PIED_PROPOSE, TRIPORTEUR_PROPOSE) for n in ACTES}
    # Horaires recalés (section 11): marche du siège à l'arrêt « Gare » et rendez-vous des alibis.
    d, _ = chemin('siege', 'arret-gare')
    mj = temps(d)[1]
    out['alibis'] = [
        ('Valcourt quitte le siège', 20 * 60 + 15, mj, 21 * 60 + 20, 'Rapide de 21 h 20'),
        ('le voleur sort du siège', 20 * 60 + 45, mj, 21 * 60 + 48, 'Ceinture de 21 h 48 (talon)'),
        ('Corbière et Casimir quittent le siège', 20 * 60 + 10, mj, 21 * 60 + 12, 'Ceinture de 21 h 12, supprimée: l\'alibi tombe'),
    ]
    out['siege_arret'] = d
    # Îlots: cours, portes, gabarit par face, entrées.
    out['ilots'] = []
    for il in ILOTS:
        if il['z'] == 'hauteurs':
            continue
        faces = {}
        explicites = {fc: nv for _, nv, fc in CORPS[il['id']]} if 'corps' in il else {}
        for f in FACES:
            v = voisin_face(il['r'], f)
            faces[f] = (explicites.get(f, '-') if explicites else niv_face(il, f), v)
        cour = COURS[il['id']]
        pc = porte_cochere(il)
        portes = dev = 0
        for f in FACES:
            v = faces[f][1]
            if v[0] != 'rue':
                continue
            rr = RUE_PAR_ID[v[1]]
            lg = il['r'][2] if f in ('n', 's') else il['r'][3]
            portes += max(1, round(lg / 18))
            if rr.get('commerce') and il.get('rdc') in ('commerces',):
                dev += round(lg / 6.5)
            elif rr.get('commerce'):
                dev += round(lg / 14)
        out['ilots'].append((il, faces, cour, pc, portes, dev))
    return out

# ---------------------------------------------------------------------------
# 10. Dessin
# ---------------------------------------------------------------------------


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def pts(seq, k=1.0, ox=0.0, oy=0.0):
    return ' '.join('%.1f,%.1f' % ((p[0] - ox) * k, (p[1] - oy) * k) for p in seq)


COUL_RUE = {'boulevard': '#BDB3A3', 'rue': '#CEC5B5', 'secondaire': '#D8D0C2', 'ruelle': '#DDD6C9',
            'quai': '#CFC6B4', 'passage': '#C9BFAE', 'pont': '#A08A6A', 'escalier': '#9C8E7A', 'sentier': '#C8B48E'}
EAU = '#7FA3BC'
ENCRE = '#2E2A26'
FOND = '#FFFDF5'
COUL_COUR = '#EFE7D4'


def coul_niv(nv):
    g = max(0, min(1, (nv - 2) / 6))
    return '#%02X%02X%02X' % (int(196 - 70 * g), int(176 - 70 * g), int(150 - 60 * g))


class Etiquettes:
    """Mémorise les boîtes des textes posés pour refuser les chevauchements."""

    def __init__(self):
        self.boites = []
        self.conflits = []

    def poser(self, x, y, txt, taille, ancre='start', nom='', rot=0, cadre=None):
        w = 0.6 * taille * len(txt)
        h = taille
        x0 = x if ancre == 'start' else (x - w / 2 if ancre == 'middle' else x - w)
        b = (x0, y - h * 0.8, x0 + w, y + h * 0.25)
        if rot == -90:
            b = (x - h * 0.8, y - w, x + h * 0.25, y)
        if cadre and (b[0] < cadre[0] or b[1] < cadre[1] or b[2] > cadre[2] or b[3] > cadre[3]):
            self.conflits.append('%s hors du cadre' % (nom or txt))
        for o in self.boites:
            if b[0] < o[0][2] and o[0][0] < b[2] and b[1] < o[0][3] and o[0][1] < b[3]:
                self.conflits.append('%s / %s' % (nom or txt, o[1]))
        self.boites.append((b, nom or txt))


def svg_texte(x, y, txt, taille, coul=ENCRE, ancre='start', gras=False, fond=None, rot=0):
    s = '<g transform="rotate(%g %.1f %.1f)">' % (rot, x, y) if rot else ''
    if fond:
        w = 0.6 * taille * len(txt)
        x0 = x if ancre == 'start' else (x - w / 2 if ancre == 'middle' else x - w)
        s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity="0.85" rx="2"/>' % (
            x0 - 2, y - taille * 0.85, w + 4, taille * 1.15, fond)
    s += '<text x="%.1f" y="%.1f" font-family="DejaVu Sans" font-size="%g"%s fill="%s" text-anchor="%s">%s</text>' % (
        x, y, taille, ' font-weight="bold"' if gras else '', coul, ancre, esc(txt))
    return s + ('</g>' if rot else '')


def dessin_ville(o, K, ox=0.0, oy=0.0, detail=False):
    """Couches communes aux deux plans: terrain, eau, voies, rues, bâti, tram."""
    def P(seq):
        return pts(seq, K, ox, oy)

    def R(r, **kw):
        x, y, w, h = r
        a = ' '.join('%s="%s"' % (k.replace('_', '-'), v) for k, v in kw.items())
        return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" %s/>' % ((x - ox) * K, (y - oy) * K, w * K, h * K, a)

    # Carrière: décor de falaise (front de taille hachuré sur ses bords est et sud)
    o.append('<polygon points="%s" fill="#CDC3AE" stroke="#A89C84" stroke-width="1" stroke-dasharray="4 3"/>' % P(CARRIERE))
    for i in range(0, 150, 5):
        o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#8C7350" stroke-width="0.8"/>' % (
            (138 - ox) * K, (i - oy) * K, (132 - ox) * K, (i + 3 - oy) * K))
    for zid, z in ZONES.items():
        o.append('<polygon points="%s" fill="%s" stroke="#8C7B60" stroke-width="1.2"/>' % (P(z['poly']), z['coul']))
    for e in ESPACES_VERTS:
        o.append('<polygon points="%s" fill="#B9CC98" stroke="#7E9A62" stroke-width="0.8"/>' % P(e['poly']))
    # Cimetière: enclos, allées, cyprès
    o.append(R(CIMETIERE, fill='#C9CDB6', stroke='#6E6A5A', stroke_width='1.2'))
    cx, cy, cw, ch = CIMETIERE
    for i in range(1, 4):
        o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#A9A48E" stroke-width="%g"/>' % (
            (cx + cw * i / 4 - ox) * K, (cy - oy) * K, (cx + cw * i / 4 - ox) * K, (cy + ch - oy) * K, 0.8 * K))
    for j in range(0, int(cw), 8):
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#4F6B45"/>' % ((cx + 4 + j - ox) * K, (cy + ch / 2 - oy) * K, 1.4 * K))
    o.append('<polygon points="%s" fill="#C2AD86"/>' % P(ESCARPEMENT))
    for x in range(290, 512, 6):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#8C7350" stroke-width="1"/>' % (
            (x - ox) * K, (123 - oy) * K, (x - 3 - ox) * K, (139 - oy) * K))
    o.append('<polygon points="%s" fill="#D4CDBE" stroke="#8C8172" stroke-width="1"/>' % P(EMPRISE))
    o.append('<polygon points="%s" fill="#8C7350"/>' % P(MUR_NEUVE))
    # Ormes du quai aux Ormes, sur le bord à quai de 7 m entre la chaussée et le canal (relecture M1)
    for x in range(282, 452, 12):
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#9CB57E" stroke="#5E7A44" stroke-width="0.6"/>' % (
            (x - ox) * K, (427.5 - oy) * K, 1.8 * K))
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linejoin="round"/>' % (
        P(MIRANDE['axe']), EAU, MIRANDE['larg'] * K))
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g"/>' % (P(CANAL['axe']), EAU, CANAL['larg'] * K))
    ex, ey, ew, eh = ECLUSE
    o.append(R((ex, ey + 4, ew, eh - 8), fill='#5F87A3', stroke=ENCRE, stroke_width='1'))
    # pont du chemin de fer sur la Mirande
    o.append(R(PONT_RAIL, fill='#BFB6A4', stroke='#6E6354', stroke_width='1'))
    # Rues et places
    for r in sorted(RUES, key=lambda r: -r['l']):
        cap = 'round' if r['c'] in ('escalier', 'sentier') else 'square'
        dash = ' stroke-dasharray="%g %g"' % (1.2 * K, 0.8 * K) if r['c'] == 'passage' and r['id'] == 'passage-voies' else ''
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linecap="%s" stroke-linejoin="round"%s/>' % (
            P(r['pts']), COUL_RUE[r['c']], r['l'] * K, 'butt' if r['c'] == 'pont' or dash else cap, dash))
    for pl in PLACES:
        coul = '#E4DED0' if pl['id'].startswith('quai-') else ('#C9D8A8' if pl['id'] == 'square' else '#D9CCAF')
        o.append(R(pl['rect'], fill=coul, stroke='#9C8B6C', stroke_width='0.8'))
    # Voies ferrées, heurtoirs, plaque, remise
    for v in VOIES:
        o.append('<polyline points="%s" fill="none" stroke="#5B5248" stroke-width="%g"/>' % (P(v['pts']), max(1.2, 0.6 * K)))
        for cle, idx, idx2 in (('debut', 0, 1), ('fin', -1, -2)):
            if v.get('heurtoir') == cle:
                p, q = v['pts'][idx], v['pts'][idx2]
                lg = dist(p, q)
                nx, ny = -(q[1] - p[1]) / lg, (q[0] - p[0]) / lg
                o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%g"/>' % (
                    (p[0] - 1.6 * nx - ox) * K, (p[1] - 1.6 * ny - oy) * K, (p[0] + 1.6 * nx - ox) * K,
                    (p[1] + 1.6 * ny - oy) * K, ENCRE, max(2, 0.8 * K)))
        for cle, idx in (('debut', 0), ('fin', -1)):
            p = v['pts'][idx]
            if any(o2 is not v and d_poly(p, o2['pts']) < 0.6 for o2 in VOIES):
                o.append('<circle cx="%.1f" cy="%.1f" r="%g" fill="#5B5248"/>' % ((p[0] - ox) * K, (p[1] - oy) * K, max(1.5, 0.7 * K)))
    (pcx, pcy), pr = PLAQUE
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#8E806C" stroke="%s"/>' % ((pcx - ox) * K, (pcy - oy) * K, pr * K, ENCRE))
    for x2, y2 in REMISE_VOIES:
        o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#5B5248" stroke-width="%g"/>' % (
            (pcx - ox) * K, (pcy - oy) * K, (x2 - ox) * K, (y2 - oy) * K, max(1.2, 0.6 * K)))
    # Îlots: corps (gris plus sombre = plus haut) et cours
    for il in ILOTS:
        for r, nv, _ in CORPS[il['id']]:
            o.append(R(r, fill=coul_niv(nv), stroke='#5A4A3A', stroke_width='%g' % (0.5 if K < 3 else 0.9)))
        c = COURS[il['id']]
        if c:
            o.append(R(c, fill=COUL_COUR, stroke='#8C7B60', stroke_width='0.6', stroke_dasharray='3 2'))
        pc = porte_cochere(il)
        if pc and (detail or K >= 2):
            (px, py), f, _ = pc
            if f in ('n', 's'):
                o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%g"/>' % (
                    (px - 1.75 - ox) * K, (py - oy) * K, (px + 1.75 - ox) * K, (py - oy) * K, '#F2C230', max(2, 0.9 * K)))
            else:
                o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%g"/>' % (
                    (px - ox) * K, (py - 1.75 - oy) * K, (px - ox) * K, (py + 1.75 - oy) * K, '#F2C230', max(2, 0.9 * K)))
    for bid, nom, (x, y, w, h), nv, porte, z, _ in REPERES:
        if bid == 'hall':
            o.append(R(GARE_PARVIS, fill='#D9CCAF', stroke='none'))
            o.append(R(GARE_PORCHE, fill='#C9D3D6', stroke=ENCRE, stroke_width='0.8', stroke_dasharray='3 2'))
            for _, _, ra, _, _, _, _ in GARE_AILES:
                o.append(R(ra, fill='#8E8C86', stroke=ENCRE, stroke_width='1.2'))
        elif bid == 'rotonde':
            o.append(R((x, y, w, h), fill='#A79B88', stroke=ENCRE, stroke_width='1'))
        elif bid in ('puces',):
            o.append(R((x, y, w, h), fill='#E6D3A6', stroke=ENCRE, stroke_width='0.8', stroke_dasharray='2 2'))
        elif bid in ('halles', 'galtier', 'brasserie', 'cite', 'hotel-voyageurs', 'maison-tramways', 'saint-vallier'):
            o.append(R((x, y, w, h), fill='none', stroke=ENCRE, stroke_width='1.6'))
        else:
            o.append(R((x, y, w, h), fill='#7E5F4A', stroke=ENCRE, stroke_width='1.2'))
    # Tram: rampe, tracés (ouvrages cerclés, tunnels en pointillé), voie du dépôt
    o.append(R(RAMPE_BD, fill='#B7A58C', stroke='#6E5A40', stroke_width='0.8'))
    for k, t in TRAM.items():
        coul = '#B5452F' if t['ligne'] == 'A' else '#2F6E9E'
        for i, (a, b) in enumerate(zip(t['pts'], t['pts'][1:])):
            sout = any(s <= i < e for s, e in t['souterrain'])
            ouv = (i, i + 1) in t['ouvrage']
            if ouv:
                o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%g"/>' % (
                    (a[0] - ox) * K, (a[1] - oy) * K, (b[0] - ox) * K, (b[1] - oy) * K, '#6E5A40', max(5, 2.4 * K)))
            o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%g"%s stroke-linecap="round"/>' % (
                (a[0] - ox) * K, (a[1] - oy) * K, (b[0] - ox) * K, (b[1] - oy) * K, coul, max(2.4, 0.8 * K),
                ' stroke-dasharray="%g %g"' % (2 * K, 1.5 * K) if sout else ''))
    o.append('<polyline points="%s" fill="none" stroke="#B5452F" stroke-width="%g"/>' % (P(VOIE_DEPOT_TRAMS), max(1.6, 0.6 * K)))
    for nom, r in QUAIS_TRAM.items():
        o.append(R(r, fill='#F4EFE3', stroke=ENCRE, stroke_width='1'))


def dessiner_ensemble(m):
    K = 2.0                      # pixels par mètre
    TOP = 44
    PAN = 640
    LW, LH = int(L * K), int(H * K)
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (
        LW + PAN, LH + TOP + 10, LW + PAN, LH + TOP + 10), '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    o.append(svg_texte(12, 26, "Hautefonte: plan d'ensemble v2, 512 x 512 m (1 case = 1 m, tuiles de 32 m), nord en haut", 17, gras=True))
    bx = LW + PAN - 510
    o.append('<rect x="%d" y="22" width="%g" height="6" fill="%s"/><rect x="%g" y="22" width="%g" height="6" fill="%s" stroke="%s"/>' % (
        bx, 50 * K, ENCRE, bx + 50 * K, 50 * K, FOND, ENCRE))
    o.append(svg_texte(bx, 17, '0', 10) + svg_texte(bx + 50 * K, 17, '50', 10, ancre='middle') + svg_texte(bx + 100 * K, 17, '100 m', 10, ancre='middle'))
    o.append(svg_texte(bx + 100 * K + 14, 30, '100 m = %s de marche, %s de course' % (fmt_s(100 / MARCHE), fmt_s(100 / COURSE)), 10))
    nx = bx - 30
    o.append('<path d="M%d,36 L%d,10 M%d,6 L%d,16 L%d,16 Z" stroke="%s" stroke-width="2" fill="%s"/>' % (nx, nx, nx, nx - 6, nx + 6, ENCRE, ENCRE))
    o.append(svg_texte(nx + 8, 28, 'N', 13, gras=True))
    o.append('<g transform="translate(0,%d)">' % TOP)
    o.append('<rect x="0" y="0" width="%d" height="%d" fill="#E9E4D8"/>' % (LW, LH))
    dessin_ville(o, K)
    # Zones du prototype (H1 Gare, H1b Arcades)
    for (x, y, w, h), lib in ((PROTO, 'prototype H1 (Gare)'), (H1B, 'prototype H1b (Arcades)')):
        o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="none" stroke="#3F6F8F" stroke-width="2.5" stroke-dasharray="10 5"/>' % (
            x * K, y * K, w * K, h * K))
    # Flux de foule à la pointe dans toute la ville (relecture I7)
    o.append('<defs><marker id="fv" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 Z" fill="#7A2E20"/></marker></defs>')
    for seq, k, _ in FLUX_VILLE:
        o.append('<polyline points="%s" fill="none" stroke="#7A2E20" stroke-width="%g" opacity="0.5" marker-end="url(#fv)" stroke-linejoin="round"/>' % (
            pts(seq, K), 1 + 1.6 * k))
    # Repères du halage
    for (x, y), _ in HALAGE:
        o.append('<circle cx="%g" cy="%g" r="3.2" fill="#F2C230" stroke="%s" stroke-width="1"/>' % (x * K, y * K, ENCRE))
    for nom, (x, y) in ARRETS.items():
        o.append('<circle cx="%g" cy="%g" r="6" fill="%s" stroke="%s" stroke-width="2"/>' % (x * K, y * K, FOND, ENCRE))
        o.append('<text x="%g" y="%g" font-family="DejaVu Sans" font-size="8" font-weight="bold" text-anchor="middle" fill="%s">T</text>' % (x * K, y * K + 3, ENCRE))
    # Trajets de la suite principale (à pied), décalés par acte
    for n, (lib, coul, _) in ACTES.items():
        legs = m['actes'][n][2]
        dec = (n - 3) * 1.6
        for p in legs:
            if len(p) < 2:
                continue
            o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="2" opacity="0.7" stroke-linejoin="round"/>' % (
                ' '.join('%.1f,%.1f' % ((N[k][0]) * K + dec, (N[k][1]) * K + dec) for k in p), coul))
    for i in range(0, L + 1, TUILE):
        o.append('<line x1="%g" y1="0" x2="%g" y2="%g" stroke="%s" stroke-width="0.5" opacity="0.18"/>' % (i * K, i * K, LH, ENCRE))
    for j in range(0, H + 1, TUILE):
        o.append('<line x1="0" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.5" opacity="0.18"/>' % (j * K, LW, j * K, ENCRE))
    et = Etiquettes()
    for (zx, zy), txt in (((60, 506), 'LA GARE'), ((395, 506), 'LES QUAIS'), ((440, 136), 'LES ARCADES'),
                          ((300, 10), 'LES HAUTEURS')):
        o.append(svg_texte(zx * K, zy * K, txt, 15, gras=True, coul='#5A4632', fond=FOND))
        et.poser(zx * K, zy * K, txt, 15, nom=txt)
    for (x, y), txt, rot in (((20, 150), 'la Mirande', 10), ((476, 452), 'Grand Canal', 0),
                             ((4, 60), 'ancienne carrière: front de taille de 30 m', 0),
                             ((4, 72), '(décor vu du belvédère; fond non généré)', 0),
                             ((440, 276), 'vers Aubrune', 0),
                             ((124, 205), 'dépôt des locomotives', 0),
                             ((160, 268), 'Gare Centrale: voies 1 à 11 et 9 bis', 0),
                             ((402, 10), 'sommet: 60 m au-dessus de l\'arrêt', 0),
                             ((300, 131), 'escarpement, 24 m', 0), ((160, 30), 'cimetière de la Colline', 0),
                             ((390, 254), 'mur de la rue Neuve, 6 m', 0), ((396, 309), 'cour des marchandises', 0)):
        o.append(svg_texte(x * K, y * K, txt, 10, coul='#24435A' if 'Mirande' in txt or 'Canal' in txt else ENCRE, rot=rot, fond=FOND))
        et.poser(x * K, y * K, txt, 10, nom=txt)
    for nom, (x, y) in OUVRAGES_TRAM:
        o.append(svg_texte(x * K + 7, y * K + 3, nom, 8.5, coul='#7A2E20', fond=FOND))
        et.poser(x * K + 7, y * K + 3, nom, 8.5, nom=nom)
    for (x, y), txt in ((PROTO[0] + 2, PROTO[1] - 3), 'H1'), ((H1B[0] + 2, H1B[1] - 5), 'H1b'):
        o.append(svg_texte(x * K, y * K, txt, 10, coul='#FFFFFF', gras=True, fond='#3F6F8F'))
        et.poser(x * K, y * K, txt, 10, nom=txt)
    for num, _, _, (x, y), typ in LIEUX:
        o.append('<circle cx="%g" cy="%g" r="7.5" fill="%s" stroke="%s" stroke-width="1.2"/>' % (x * K, y * K, COUL_LIEU[typ], FOND))
        o.append('<text x="%g" y="%g" font-family="DejaVu Sans" font-size="8.5" font-weight="bold" fill="#FFFFFF" text-anchor="middle">%d</text>' % (x * K, y * K + 3, num))
        et.poser(x * K - 7.5, y * K + 5, 'xx', 12.5, nom='pastille %d' % num)
    o.append('</g>')
    # Panneau de légende
    px = LW + 16
    y = TOP + 16
    o.append(svg_texte(px, y, 'Lieux numérotés (identifiants du dossier 03)', 12, gras=True))
    y += 16
    for num, ident, nom, _, typ in LIEUX:
        o.append('<circle cx="%d" cy="%d" r="6" fill="%s"/>' % (px + 6, y - 4, COUL_LIEU[typ]))
        o.append(svg_texte(px + 6, y - 1, str(num), 7.5, coul='#FFFFFF', ancre='middle', gras=True))
        o.append(svg_texte(px + 16, y, '%s' % nom, 9.5))
        y += 12.2
    y += 6
    o.append(svg_texte(px, y, 'Légende', 12, gras=True))
    y += 14
    y0 = y
    for coul, txt in ((COUL_LIEU['histoire'], "lieu d'histoire"), (COUL_LIEU['commerce'], 'commerce'),
                      (COUL_LIEU['service'], 'service, arrêt'), (COUL_LIEU['activite'], 'activité, fête'),
                      (COUL_LIEU['repere'], 'repère, point de vue')):
        o.append('<circle cx="%d" cy="%d" r="5" fill="%s"/>' % (px + 6, y - 4, coul) + svg_texte(px + 16, y, txt, 9.5))
        y += 12
    o.append('<circle cx="%d" cy="%d" r="3.2" fill="#F2C230" stroke="%s"/>' % (px + 6, y - 4, ENCRE) + svg_texte(px + 16, y, 'repère du halage', 9.5))
    y += 12
    col2 = px + 300
    y2 = y0
    for coul, txt, larg in (('#B5452F', 'tram A, la Ceinture (sens unique)', 2.4), ('#2F6E9E', 'tram B, la Rapide', 2.4),
                            ('#6E5A40', 'ouvrage du tram (pont, viaduc, rampe)', 5), ('#5B5248', 'voie ferrée', 1.4),
                            (EAU, 'eau (Mirande, canal)', 6), ('#7A2E20', 'flux de foule à la pointe', 3)):
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="%g"/>' % (col2, y2 - 4, col2 + 24, y2 - 4, coul, larg) + svg_texte(col2 + 30, y2, txt, 9.5))
        y2 += 12
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3" stroke-dasharray="4 3"/>' % (col2, y2 - 4, col2 + 24, y2 - 4, '#B5452F') + svg_texte(col2 + 30, y2, 'tram en tunnel', 9.5))
    y2 += 12
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="#F2C230" stroke-width="3"/>' % (col2, y2 - 4, col2 + 24, y2 - 4) + svg_texte(col2 + 30, y2, 'porte cochère (cour d\'îlot)', 9.5))
    y2 += 12
    o.append('<rect x="%d" y="%d" width="24" height="8" fill="none" stroke="#3F6F8F" stroke-width="2" stroke-dasharray="5 3"/>' % (col2, y2 - 9) + svg_texte(col2 + 30, y2, 'zones du prototype (H1, H1b)', 9.5))
    y = max(y, y2) + 18
    o.append(svg_texte(px, y, 'Corps de bâtiment (gris plus sombre = plus haut), cours en clair, repères en brun', 9.5))
    y += 12
    for nv in (2, 3, 4, 5, 6):
        o.append('<rect x="%d" y="%d" width="22" height="9" fill="%s" stroke="#5A4A3A" stroke-width="0.6"/>' % (px + (nv - 2) * 78, y - 8, coul_niv(nv)) + svg_texte(px + (nv - 2) * 78 + 26, y, '%d niv.' % nv, 9))
    y += 16
    o.append(svg_texte(px, y, 'Rues: largeur de façade à façade', 9.5, gras=True))
    y += 12
    for c, txt in (('boulevard', 'boulevard 20 m'), ('rue', 'rue principale 14 m'), ('secondaire', 'rue secondaire 10 à 12 m'),
                   ('ruelle', 'ruelle, passage 4 à 6 m (en galerie)')):
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="8"/>' % (px, y - 4, px + 24, y - 4, COUL_RUE[c]) + svg_texte(px + 30, y, txt, 9.5))
        y += 12
    y += 6
    o.append(svg_texte(px, y, 'Trajets à pied de la suite principale (tracés actuels)', 9.5, gras=True))
    y += 12
    for n, (lib, coul, _) in ACTES.items():
        pied, trs, _, _ = m['actes'][n]
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3"/>' % (px, y - 4, px + 24, y - 4, coul))
        o.append(svg_texte(px + 30, y, '%s: %d m à pied, %d tronçons de tram' % (lib, pied, len(trs)), 9))
        y += 12
    o.append('</svg>')
    return '\n'.join(o), et


# ---------------------------------------------------------------------------
# Prototype: zone agrandie (tuiles 0 à 6 en x, 9 à 13 en y) et zone H1b des Arcades
# ---------------------------------------------------------------------------

PROTO = (0, 288, 224, 160)
H1B = (288, 160, 96, 96)    # tuiles 9 à 11 en x, 5 à 7 en y: la place des Arcades, la rue des Tramways, la rue Neuve

VUES_ARRIVEE = [
    ('V1', 'descente de l\'autorail', (58, 311), 14),
    ('V2', 'le quai 9, la rame de banlieue de 6 h 31', (128, 307), 18),
    ('V3', 'le hall, la consigne', (112, 330), 18),
    ('V4', 'sortie sur la place (scène à 28 m)', (121, 356), 28),
    ('V5', 'kiosque, brasserie, rue des Voyageurs', (150, 375), 18),
]

FLUX = [  # (points, intensité 1 à 3, libellé): prototype
    ([(160, 306), (140, 318), (121, 336), (121, 356)], 3, 'voyageurs de la voie 9 et des voies 10-11'),
    ([(128, 368), (146, 384), (182, 389), (204, 389)], 3, 'vers le tram'),
    ([(118, 372), (118, 400), (118, 440)], 2, 'rue de la Lampisterie'),
    ([(124, 440), (124, 400), (124, 376)], 2, None),
    ([(110, 360), (93, 348), (90, 332), (44, 327)], 1, 'employés du siège'),
    ([(194, 440), (194, 396)], 2, None),
    ([(132, 374), (141, 372)], 1, None),
    ([(160, 352), (196, 352)], 1, 'hôtel, rue de l\'Horloge'),
]

FLUX_VILLE = [  # (points, intensité 1 à 3, libellé): toute la ville, flux de la pointe du matin et du soir
    # Gare: la gare vide ses trains, la place se partage entre le tram, la Lampisterie et le halage
    ([(150, 306), (121, 336), (121, 360)], 3, 'Gare: voies vers la place'),
    ([(128, 368), (146, 384), (204, 389)], 3, 'Gare: place vers le tram'),
    ([(121, 380), (121, 450)], 2, 'Gare: Lampisterie, cheminots'),
    ([(160, 424), (236, 424), (260, 420), (290, 422)], 2, 'halage, triporteurs, promeneurs'),
    # Quais: l'arrêt, l'école et les Bains, l'imprimerie, l'esplanade les soirs de fête
    ([(368, 422), (330, 424), (300, 424)], 2, 'Quais: arrêt vers l\'école et les Bains'),
    ([(368, 412), (368, 366), (342, 362)], 2, 'Quais: arrêt vers l\'imprimerie'),
    ([(372, 424), (422, 424), (424, 395)], 1, 'Quais: esplanade, péniches'),
    ([(350, 456), (330, 462)], 1, 'Quais: halle au poisson (matin)'),
    # Arcades: le salon de la ville
    ([(325, 206), (340, 192), (372, 188)], 3, 'Arcades: arrêt vers la place'),
    ([(318, 186), (325, 176), (325, 150)], 2, 'Arcades: Halles, Merciers'),
    ([(372, 192), (430, 192), (430, 220)], 2, 'Arcades: place vers les Puces'),
    ([(372, 170), (372, 146), (420, 143)], 1, 'Arcades: Escaliers, rue Basse'),
    ([(332, 249), (420, 249)], 1, 'Arcades: rue Neuve'),
    # Hauteurs: le parc, la radio
    ([(322, 108), (352, 90), (395, 72)], 1, 'Hauteurs: arrêt vers le parc'),
    ([(300, 111), (220, 111)], 1, 'Hauteurs: Glycines'),
]

FERMETURES = [  # bords du prototype: ce qui ferme une rue ou un bâtiment coupé (relecture I6)
    ((6, 320, 6, 334), 'palissade de chantier Belair'), ((6, 413, 6, 427), 'palissade de chantier Belair'),
    ((42, 448, 54, 448), 'palissade de chantier Belair'), ((114, 448, 128, 448), 'palissade de chantier Belair'),
    ((188, 448, 208, 448), 'palissade de chantier Belair'), ((224, 413, 224, 427), 'palissade de chantier Belair'),
    ((224, 318, 224, 358), 'mur pignon (maison des Tramways coupée)'), ((224, 362, 224, 413), 'mur du dépôt des trams'),
    ((0, 334, 0, 413), 'mur pignon'), ((0, 427, 0, 448), 'mur pignon'), ((6, 448, 42, 448), 'mur pignon'),
    ((54, 448, 114, 448), 'mur pignon'), ((128, 448, 188, 448), 'mur pignon'), ((208, 448, 224, 448), 'mur pignon'),
    ((0, 288, 224, 288), 'grille de la Compagnie (voies hors jeu)'),
]


def dessiner_prototype(m, proto):
    K = 5.0
    ox, oy, pw, ph = PROTO
    TOP = 48
    PAN = 560
    LW, LH = int(pw * K), int(ph * K)
    K2 = 3.0
    hauteur_svg = max(LH + TOP + 10, 1240)
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (
        LW + PAN, hauteur_svg, LW + PAN, hauteur_svg), '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    o.append(svg_texte(12, 26, 'Hautefonte, zone du prototype H1: 224 x 160 m (x 0 à 224, y 288 à 448), 35 tuiles de 32 m', 16, gras=True))
    bx = LW + PAN - 260
    o.append('<rect x="%d" y="24" width="%g" height="6" fill="%s"/><rect x="%g" y="24" width="%g" height="6" fill="%s" stroke="%s"/>' % (
        bx, 10 * K, ENCRE, bx + 10 * K, 10 * K, FOND, ENCRE))
    o.append(svg_texte(bx, 19, '0', 10) + svg_texte(bx + 10 * K, 19, '10', 10, ancre='middle') + svg_texte(bx + 20 * K, 19, '20 m', 10, ancre='middle'))
    o.append(svg_texte(bx + 20 * K + 12, 32, '20 m = %s à pied' % fmt_s(20 / MARCHE), 10))
    nx = bx - 30
    o.append('<path d="M%d,40 L%d,12 M%d,8 L%d,18 L%d,18 Z" stroke="%s" stroke-width="2" fill="%s"/>' % (nx, nx, nx, nx - 6, nx + 6, ENCRE, ENCRE))
    o.append(svg_texte(nx + 8, 30, 'N', 13, gras=True))
    o.append('<g transform="translate(0,%d)">' % TOP)
    o.append('<clipPath id="cadre"><rect x="0" y="0" width="%d" height="%d"/></clipPath><g clip-path="url(#cadre)">' % (LW, LH))
    o.append('<rect x="0" y="0" width="%d" height="%d" fill="#E8D9B5"/>' % (LW, LH))

    def P(seq):
        return pts(seq, K, ox, oy)

    def R(r, **kw):
        x, y, w, h = r
        a = ' '.join('%s="%s"' % (k.replace('_', '-'), v) for k, v in kw.items())
        return '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" %s/>' % ((x - ox) * K, (y - oy) * K, w * K, h * K, a)

    dessin_ville(o, K, ox, oy, detail=True)
    # Niveaux inscrits dans chaque corps
    for il in ILOTS:
        for r, nv, _ in CORPS[il['id']]:
            cx, cy = r[0] + r[2] / 2, r[1] + r[3] / 2
            if PROTO[0] < cx < PROTO[0] + PROTO[2] and PROTO[1] < cy < PROTO[1] + PROTO[3] and min(r[2], r[3]) >= 6:
                o.append(svg_texte((cx - ox) * K, (cy - oy) * K + 4, '%d' % nv, 11, coul='#FFFFFF', ancre='middle', gras=True))
    # escaliers du passage sous les voies (un par quai)
    for q in QUAIS_GARE:
        x, y, w, h = q['rect']
        if x < 150 < x + w and q['id'] not in ('quai-9bis',):
            o.append(R((147.5, y + 1, 5, max(2, h - 2)), fill='#8C7B60', stroke=ENCRE, stroke_width='0.8'))
    # heurtoir de la 9 bis, autorail, rame de banlieue (silhouettes pointillées)
    o.append(R((49.5, 305.3, 24, 3.4), fill='none', stroke='#6B4A2A', stroke_width='2', stroke_dasharray='6 3'))
    o.append(R((96, 298.2, 80, 3.6), fill='none', stroke='#3F6F8F', stroke_width='2', stroke_dasharray='6 3'))
    o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="2" stroke-dasharray="1 2"/>' % ((49 - ox) * K, (314.2 - oy) * K, (96 - ox) * K, (314.2 - oy) * K, ENCRE))
    # portes des repères et des ailes de la gare
    for bid, nom, r, nv, porte, z, _ in REPERES + [(a[0], a[1], a[2], 4, a[3], 'gare', None) for a in GARE_AILES]:
        if porte and PROTO[0] <= porte[0] <= PROTO[0] + PROTO[2] and PROTO[1] <= porte[1] <= PROTO[1] + PROTO[3]:
            o.append('<rect x="%.1f" y="%.1f" width="10" height="10" fill="#F2C230" stroke="%s" transform="rotate(45 %.1f %.1f)"/>' % (
                (porte[0] - ox) * K - 5, (porte[1] - oy) * K - 5, ENCRE, (porte[0] - ox) * K, (porte[1] - oy) * K))
    # terrasse de la brasserie, consigne
    o.append(R((138, 357, 8, 26), fill='#E8C9A0', stroke='#8C6A40', stroke_dasharray='3 2'))
    for j in range(4):
        o.append('<circle cx="%g" cy="%g" r="4" fill="#FFFDF5" stroke="#8C6A40"/>' % ((142 - ox) * K, (361 + 6 * j - oy) * K))
    o.append(R(TERRE_PLEIN, fill='#CDB98F', stroke='#8C6A40', stroke_width='1'))
    o.append(R((134, 366, 4, 4), fill='#3F6F8F', stroke=ENCRE, stroke_width='1.5'))
    dessiner_mobilier(o, proto, K, ox, oy)
    # escalier de secours, potence et fenêtre du 512
    o.append(R((45.2, 304, 3, 15), fill='none', stroke=ENCRE, stroke_width='1.2'))
    for j in range(6):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="1"/>' % ((45.2 - ox) * K, (304 + 2.5 * j - oy) * K, (48.2 - ox) * K, (305.2 + 2.5 * j - oy) * K, ENCRE))
    o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="3"/>' % ((45 - ox) * K, (306 - oy) * K, (50.5 - ox) * K, (306 - oy) * K, '#6B4A2A'))
    o.append('<circle cx="%g" cy="%g" r="3" fill="#6B4A2A"/>' % ((50.5 - ox) * K, (306 - oy) * K))
    o.append(R((44.4, 302.5, 1.2, 4), fill='#F2C230', stroke=ENCRE))
    # flux de foule
    o.append('<defs><marker id="fl" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill="#7A2E20"/></marker></defs>')
    for seq, k, _ in FLUX:
        o.append('<polyline points="%s" fill="none" stroke="#7A2E20" stroke-width="%g" opacity="0.5" marker-end="url(#fl)" stroke-linejoin="round"/>' % (P(seq), 2 + 2.5 * k))
    # trajet de la première étape
    for a, b in (('autorail', 'hall'), ('hall', 'kiosque'), ('kiosque', 'siege')):
        _, p = chemin(a, b)
        o.append('<polyline points="%s" fill="none" stroke="#B5452F" stroke-width="3.5" stroke-dasharray="10 5" stroke-linejoin="round"/>' % P([N[k] for k in p]))
    # points de vue (empreinte au sol de la vue, caméra par défaut au sud-ouest, plongée de 50 degrés)
    for vid, lib, (cx, cy), larg in VUES_ARRIVEE:
        prof = larg * 9 / 16 / math.sin(math.radians(50))
        ux, uy = 1 / math.sqrt(2), 1 / math.sqrt(2)
        vx, vy = 1 / math.sqrt(2), -1 / math.sqrt(2)
        c = [(cx + sx * larg / 2 * ux + sy * prof / 2 * vx, cy + sx * larg / 2 * uy + sy * prof / 2 * vy)
             for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        o.append('<polygon points="%s" fill="none" stroke="#3F6F8F" stroke-width="2" stroke-dasharray="7 4"/>' % P(c))
        o.append('<circle cx="%g" cy="%g" r="11" fill="#3F6F8F"/>' % ((cx - 5 * vx - ox) * K, (cy - 5 * vy - oy) * K))
        o.append(svg_texte((cx - 5 * vx - ox) * K, (cy - 5 * vy - oy) * K + 4, vid, 10, coul='#FFFFFF', ancre='middle', gras=True))
    # fermetures des bords
    for (x1, y1, x2, y2), lib in FERMETURES:
        coul = '#C2812B' if 'palissade' in lib else ('#3F6F8F' if 'grille' in lib else '#7A2E20')
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="7" opacity="0.9"/>' % (
            (x1 - ox) * K, (y1 - oy) * K, (x2 - ox) * K, (y2 - oy) * K, coul))
    for i in range(0, pw + 1, TUILE):
        o.append('<line x1="%g" y1="0" x2="%g" y2="%g" stroke="%s" stroke-width="1" opacity="0.25" stroke-dasharray="3 5"/>' % (i * K, i * K, LH, ENCRE))
    for j in range(0, ph + 1, TUILE):
        o.append('<line x1="0" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="1" opacity="0.25" stroke-dasharray="3 5"/>' % (j * K, LW, j * K, ENCRE))
    o.append('</g>')
    et = Etiquettes()

    def T(x, y, txt, taille=11, **kw):
        X, Y = (x - ox) * K, (y - oy) * K
        o.append(svg_texte(X, Y, txt, taille, fond=kw.pop('fond', FOND), **kw))
        et.poser(X, Y, txt, taille, ancre=kw.get('ancre', 'start'), nom=txt, rot=kw.get('rot', 0), cadre=(0, 0, LW, LH))

    T(150, 292.2, 'quai 7-8 (îlot de 7,5 m)', 8.5, coul='#5B5248')
    
    T(194, 306.4, 'voie 10 et 11: heurtoirs', 8, coul='#5B5248')
    T(110, 299.4, 'voie 9: rame de banlieue de 6 h 31 (80 m)', 8.5, coul='#3F6F8F')
    T(52, 303.6, 'autorail (24 m)', 9, coul='#6B4A2A')
    T(63, 317.4, 'quai 9 bis: 47 x 5 m', 9.5, gras=True)
    T(116, 314.4, 'quai 9 (latéral)', 9.5, gras=True)
    T(4, 300, 'SIÈGE', 11, gras=True, coul='#FFFFFF', fond='#7E5F4A')
    T(4, 293, '10 niv., 36 m', 9, coul='#FFFFFF', fond='#7E5F4A')
    T(53, 296.6, 'fenêtre du 512, potence', 8.5)
    T(53, 300, 'et escalier de secours', 8.5)
    T(4, 316.4, 'guichet des badges', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T(97, 328.4, 'GARE: aile ouest', 8.5, gras=True, coul='#FFFFFF', fond='#8E8C86')
    T(127, 328.4, 'GARE: aile est (guichets)', 8.5, gras=True, coul='#FFFFFF', fond='#8E8C86')
    T(100, 339.6, 'parvis', 8.5, fond='#D9CCAF')
    T(111.5, 352.6, 'terre-plein, fiacres', 8, fond='#CDB98F')
    T(97, 321.4, 'consigne (au nord)', 8, coul='#FFFFFF', fond='#8E8C86')
    T(140, 306.2, 'passage sous les voies', 8, fond='#F4EFE3')
    T(157, 341, '50 m', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T(167, 321.4, 'hôtel des Voyageurs', 8, coul='#FFFFFF', fond='#7E5F4A')
    T(103, 381, 'place de la Gare 50 x 40 m', 10, gras=True, fond='#D9CCAF')
    T(132.5, 364.4, 'kiosque', 8, fond='#D9CCAF')
    T(102, 355, 'boîte jaune', 8.5, fond='#D9CCAF')
    T(148, 382.4, 'BRASSERIE', 9.5, gras=True, coul='#FFFFFF', fond='#7E5F4A')
    T(138.6, 355.6, 'terrasse', 8, fond='#E8C9A0')
    T(213, 373, 'arrêt', 8.5, gras=True, fond='#F4EFE3')
    T(218, 412, 'dépôt des trams', 8, coul='#FFFFFF', fond='#7E5F4A', rot=-90)
    T(214, 356, 'maison des Tramways', 8, coul='#FFFFFF', fond='#7E5F4A', rot=-90)
    T(203, 352, 'rampe', 8, rot=-90, fond='#B7A58C')
    T(130, 445, 'Cité des cheminots', 9, coul='#FFFFFF', fond='#7E5F4A')
    T(116, 440, 'rue de la Lampisterie 14 m', 9, gras=True, rot=-90)
    T(193, 446, 'boulevard de la Mirande 20 m', 9, gras=True, rot=-90)
    T(12, 330, 'rue de la Compagnie 14 m', 9, gras=True, fond='#CEC5B5')
    T(150, 352.6, "rue de l'Horloge 12 m", 8.5, fond='#D8D0C2')
    T(150, 392.6, 'rue des Voyageurs 12 m', 8.5, fond='#D8D0C2')
    T(184, 411, 'rue du Buffet', 8, rot=-90)
    T(8, 423, 'rue du Terminus 14 m', 9, gras=True, fond='#CEC5B5')
    T(50, 412, 'rue des Aiguilleurs 12 m', 8.5, rot=-90)
    T(92, 411, 'rue de la Compagnie 12 m', 8, rot=-90)
    o.append('</g>')
    # Panneau
    px = LW + 14
    y = TOP + 14
    o.append(svg_texte(px, y, "Ce que montre l'agrandissement", 12, gras=True))
    y += 15
    for txt in ("Pointillé rouge: la première étape (« arrivee », « kiosque », « guichet »).",
                'Flèches brunes: flux de foule à la pointe (épaisseur = densité).',
                'Cadres bleus: vue au sol de la caméra par défaut (sud-ouest,',
                '  plongée 50 degrés, 18 m de large; V4 en scène à 28 m).',
                'Chiffres blancs: niveaux de chaque corps de bâtiment (bas au nord',
                '  et à l\'est d\'un îlot, haut au sud et à l\'ouest); cours en clair.',
                'Losange jaune: porte; trait jaune: porte cochère. Cercles: arbres.',
                'Bords: orange, palissade Belair; brun, mur pignon; bleu, grille.',
                'Tirets gris: tuiles de rendu de 32 m.'):
        o.append(svg_texte(px, y, txt, 9.5))
        y += 12.5
    y += 6
    o.append(svg_texte(px, y, 'Distances à pied (graphe des rues)', 12, gras=True))
    y += 15
    for a, b, lib in (('autorail', 'quai-9bis-e', "porte de l'autorail à la consigne"), ('hall-porte', 'kiosque', 'porte du hall au kiosque'),
                      ('kiosque', 'siege', 'kiosque au siège'), ('place', 'brasserie', 'place à la brasserie'),
                      ('hall-porte', 'arret-gare', "porte du hall à l'arrêt « Gare »"), ('siege', 'arret-gare', "siège à l'arrêt « Gare »"),
                      ('place', 'cite', 'place à la Cité')):
        d, _ = chemin(a, b)
        s, mj = temps(d)
        o.append(svg_texte(px, y, '%s: %d m, %s réelles, %s de jeu' % (lib, d, fmt_s(s), fmt_jeu(mj)), 9.5))
        y += 12.5
    y += 6
    o.append(svg_texte(px, y, 'Points de vue de l\'arrivée', 12, gras=True))
    y += 15
    for vid, lib, _, larg in VUES_ARRIVEE:
        o.append(svg_texte(px, y, '%s  %s' % (vid, lib), 9.5))
        y += 12.5
    y += 10
    o.append(svg_texte(px, y, 'Brasserie du Terminus, intérieur (24 x 14 m), 1 case = 1 m', 12, gras=True))
    y += 8
    k = 12
    bx0, by0 = px + 4, y
    o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#F3EAD8" stroke="%s" stroke-width="2"/>' % (bx0, by0, 24 * k, 14 * k, ENCRE))
    for i in range(1, 24):
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.4" opacity="0.25"/>' % (bx0 + i * k, by0, bx0 + i * k, by0 + 14 * k, ENCRE))
    for j in range(1, 14):
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="0.4" opacity="0.25"/>' % (bx0, by0 + j * k, bx0 + 24 * k, by0 + j * k, ENCRE))
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3"/>' % (bx0 + 16 * k, by0, bx0 + 16 * k, by0 + 5 * k, ENCRE))
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3"/>' % (bx0 + 16 * k, by0 + 7 * k, bx0 + 16 * k, by0 + 14 * k, ENCRE))
    o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#E9C46A" stroke="%s"/>' % (bx0 + 15 * k, by0 + 5 * k, 2 * k, 2 * k, ENCRE))
    o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#A47E58" stroke="%s"/>' % (bx0 + 13 * k, by0 + 8 * k, 2 * k, 5 * k, ENCRE))
    for (tx, ty) in ((2, 2), (6, 2), (10, 2), (2, 6), (6, 6), (10, 6), (2, 10), (6, 10)):
        o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#FFFDF5" stroke="%s"/>' % (bx0 + tx * k, by0 + ty * k, 2 * k, 2 * k, ENCRE))
    for (tx, ty, w, h, c) in ((22, 1, 2, 6, '#5C6670'), (18, 1, 3, 1, '#A47E58'), (18, 9, 4, 1, '#A47E58'), (22, 9, 2, 2, '#7FA3BC'),
                              (18, 12, 6, 2, '#C9BFAE')):
        o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s"/>' % (bx0 + tx * k, by0 + ty * k, w * k, h * k, c, ENCRE))
    o.append('<rect x="%d" y="%d" width="6" height="%d" fill="#F2C230" stroke="%s"/>' % (bx0 - 3, by0 + 6 * k, 2 * k, ENCRE))
    o.append('<rect x="%d" y="%d" width="6" height="%d" fill="#F2C230" stroke="%s"/>' % (bx0 + 24 * k - 3, by0 + 11 * k, k, ENCRE))
    for (tx, ty, txt) in ((1, 13.4, 'salle: 8 tables, 32 couverts'), (16.6, 0.8, 'cuisine'), (14.2, 4.6, 'passe-plat'),
                          (10.6, 12.7, 'comptoir'), (21.2, 8.3, 'fourneaux'), (18.2, 13.6, 'réserve')):
        o.append(svg_texte(bx0 + tx * k, by0 + ty * k, txt, 9, fond=FOND))
    o.append(svg_texte(bx0 - 4, by0 + 5.6 * k, 'place', 8.5, ancre='end'))
    y = by0 + 14 * k + 16
    for txt in ("Midi pile: l'un en salle, l'autre en cuisine, le passe-plat de 2 m entre eux;",
                'passage de 2 m entre les rangs de tables (règle des intérieurs).',
                "L'intérieur se pose à part sur la grille (annexe), porte reliée à celle du plan."):
        o.append(svg_texte(px, y, txt, 9.5))
        y += 12.5
    # Zone H1b des Arcades (relecture I6), à 3 px par mètre
    y += 14
    o.append(svg_texte(px, y, 'Zone H1b des Arcades: 96 x 96 m (x 288 à 384, y 160 à 256), 9 tuiles', 12, gras=True))
    y += 8
    hx, hy, hw, hh = H1B
    gx, gy = px + 4, y
    o.append('<g transform="translate(%g,%g)">' % (gx, gy))
    o.append('<clipPath id="cadre2"><rect x="0" y="0" width="%d" height="%d"/></clipPath><g clip-path="url(#cadre2)">' % (hw * K2, hh * K2))
    o.append('<rect x="0" y="0" width="%d" height="%d" fill="#EED7A8"/>' % (hw * K2, hh * K2))
    dessin_ville(o, K2, hx, hy, detail=True)
    for il in ILOTS:
        for r, nv, _ in CORPS[il['id']]:
            cx, cy = r[0] + r[2] / 2, r[1] + r[3] / 2
            if hx < cx < hx + hw and hy < cy < hy + hh and min(r[2], r[3]) >= 8:
                o.append(svg_texte((cx - hx) * K2, (cy - hy) * K2 + 4, '%d' % nv, 10, coul='#FFFFFF', ancre='middle', gras=True))
    o.append('</g>')
    o.append('<rect x="0" y="0" width="%d" height="%d" fill="none" stroke="#3F6F8F" stroke-width="2"/>' % (hw * K2, hh * K2))
    o.append('</g>')
    et2 = Etiquettes()

    def T2(x, y2, txt, taille=9, **kw):
        X, Y = gx + (x - hx) * K2, gy + (y2 - hy) * K2
        o.append(svg_texte(X, Y, txt, taille, fond=kw.pop('fond', FOND), **kw))
        et2.poser(X, Y, txt, taille, ancre=kw.get('ancre', 'start'), nom=txt, rot=kw.get('rot', 0),
                  cadre=(gx, gy, gx + hw * K2, gy + hh * K2))

    T2(336, 194, 'place des Arcades', 9, gras=True, fond='#D9CCAF')
    T2(328, 236, 'rue des Tramways 14 m', 8, rot=-90)
    T2(300, 252, 'rue Neuve 14 m (tram)', 8)
    T2(334, 229, 'Galtier', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T2(294, 186, 'Halles', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T2(334, 168, 'Bazar', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T2(327, 186, 'arrêt', 8, fond='#F4EFE3')
    y = gy + hh * K2 + 16
    for txt in ('Contenu: la place (50 x 40 m), 70 m de la rue des Tramways (la rue témoin des Arcades),',
                'les Halles, le Bazar, Galtier, l\'arrêt « Arcades » et le tram en mouvement sur la rue Neuve.',
                'Bords: palissades Belair au bout des rues, murs pignons, mur de la rue Neuve au sud.'):
        o.append(svg_texte(px, y, txt, 9.5))
        y += 12.5
    o.append('</svg>')
    et.boites += et2.boites
    et.conflits += et2.conflits
    return '\n'.join(o), et


ARBRES_BD = [y + 0.5 for y in range(326, 512, 12)]  # rangée ouest (entre boulevard et Buffet); l'est cède la place au tram

# Signe de chaque type de meuble sur le plan du prototype: (forme, demi-taille en m, remplissage).
SIGNES_MEUBLES = {
    'reverbere': ('rond', 0.45, ENCRE), 'lanterne-de-quai': ('rond', 0.45, '#3F6F8F'),
    'banc': ('rect', 0.5, '#8C6A40'), 'table-a-manger': ('rond', 0.6, '#FFFDF5'), 'chaise': ('rect', 0.25, '#8C6A40'),
    'pompe': ('rond', 0.7, '#5E7F5A'), 'boite-aux-lettres': ('rond', 0.6, '#F2C230'),
    'panneau-d-affichage': ('rond', 0.6, '#C2812B'), 'abreuvoir-de-pierre': ('rect', 0.5, '#7FA6B8'),
    'poteau-indicateur': ('rect', 0.35, '#3F3F3F'), 'pot-de-fleurs': ('rond', 0.35, '#6E9A4E'),
    'guichet-de-halte': ('rect', 0.5, '#A47E58'), 'caisse': ('rect', 0.35, '#A47E58'),
    'ardoise-de-boutique': ('rect', 0.3, '#3F3F3F'),
}


def dessiner_mobilier(o, proto, K, ox, oy):
    """Arbres et meubles de la source du lieu (posés à l'Atelier et générés), au plan du prototype."""
    for il_id, co in COURS_OUVERTES.items():      # la cour ouverte et le passage de sa porte cochère
        cr = COURS[il_id]
        (px, py), pf, _ = porte_cochere(next(il for il in ILOTS if il['id'] == il_id))
        g = co['passage'] / 2
        pas = (cr[0] + cr[2], py - g, px - cr[0] - cr[2], 2 * g) if pf == 'e' else None
        for r in [cr] + ([pas] if pas else []):
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="none"/>' % (
                (r[0] - ox) * K, (r[1] - oy) * K, r[2] * K, r[3] * K, COUL_RUE['secondaire']))
    for a in proto['arbres']:
        o.append('<circle cx="%g" cy="%g" r="%g" fill="#9CB57E" stroke="#5E7A44" opacity="0.85"/>' % (
            (a['x'] - ox) * K, (a['y'] + LIEU_DY - oy) * K, 2.2 * K))
    for m_ in proto['poses'] + proto['generes']:
        forme, t, coul = SIGNES_MEUBLES.get(m_['type'], ('rect', 0.4, '#B5452F'))
        x, y = (m_['x'] - ox) * K, (m_['y'] + LIEU_DY - oy) * K
        if m_['type'] == 'banc':
            w, h = (2, 1) if m_['rotation'] in (0, 2) else (1, 2)
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (
                x - w * K / 2, y - h * K / 4, w * K, h * K / 2, coul, ENCRE))
        elif forme == 'rond':
            o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (x, y, t * K, coul, ENCRE))
        else:
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (
                x - t * K, y - t * K, 2 * t * K, 2 * t * K, coul, ENCRE))

# ---------------------------------------------------------------------------
# 11. Tableaux de plan.md
# ---------------------------------------------------------------------------


def nombre(x, dec=0):
    s = ('%.' + str(dec) + 'f') % x
    return s.replace('.', ',')


def tableaux(m):
    t = {}
    l = ['| Quartier | Trajet | Dossier 03 (avant) | Plan v2 | Marche (réel) | Horloge du jeu |', '|---|---|---|---|---|---|']
    for q, lib, doc, d, s, mj in m['distances']:
        l.append('| %s | %s | %d m | %d m | %s | %s |' % (q, lib, doc, d, fmt_s(s), fmt_jeu(mj)))
    t['distances'] = '\n'.join(l)
    l = ['| Rue (côté) | Corps, du sud-ouest au nord-est | Toit | Variantes de façade |', '|---|---|---|---|']
    for cle, lst in sorted(GROUPES_FACADES.items(), key=lambda kv: str(kv[0])):
        if not any(t_[1]['z'] == 'gare' for t_ in lst):
            continue
        nom = 'place de la Gare' if cle[0] == 'place' else RUE_PAR_ID[cle[0]]['nom'] if cle[0] in RUE_PAR_ID else str(cle[0])
        for _, il, r, nv, f, pal in lst:
            toit, var = STYLES[(il['id'], tuple(r))]
            l.append('| %s, face %s | %s (%d niv.) | %s | %s |' % (nom, NOM_FACE.get(cle[1], cle[1]), il['id'], nv, toit, ', '.join(var)))
    t['facades'] = '\n'.join(l)
    l = ['| Passage | Dossier 03 | Plan | Marche (réel) | Horloge du jeu | Course (réel) |', '|---|---|---|---|---|---|']
    for lib, doc, d, s, mj, c in m['passages']:
        l.append('| %s | %s | %d m | %s | %s | %s |' % (lib, doc, d, fmt_s(s), fmt_jeu(mj), fmt_s(c)))
    t['passages'] = '\n'.join(l)
    l = ['| Ligne | Tronçon | Longueur | Horaire (min de jeu) | Durée réelle | Vitesse pour tenir l\'horaire | Durée à 7 m/s | Pente la plus forte |',
         '|---|---|---|---|---|---|---|---|']
    for lig, de, a, lg, h_, s_, v, s7, pm in m['trams']:
        l.append('| %s | %s vers %s | %d m | %d | %s | %s m/s (%d km/h) | %s | %s %% |' % (
            lig, de, a, lg, h_, fmt_s(s_), nombre(v, 1), round(v * 3.6), fmt_s(s7), nombre(100 * pm, 1)))
    t['trams'] = '\n'.join(l)
    l = ['| Quartier | Surface | Bâti (corps) | Part bâtie | Cours | Rues et places | Niveaux | Niveau moyen pondéré |',
         '|---|---|---|---|---|---|---|---|']
    for nom, aire, bati, part, cours, rues, nmin, nmax, moy in m['densite']:
        l.append('| %s | %d m² | %d m² | %d %% | %d m² | %d m² | %d à %d | %s |' % (nom, aire, bati, round(100 * part), cours, rues, nmin, nmax, nombre(moy, 1)))
    lw, lh, nb, ba = m['aubrune']
    l.append('| Aubrune (tout le lieu) | %d m² (%d x %d) | %d m² (%d bâtiments) | %s %% | | | 1 à 3 | |' % (lw * lh, lw, lh, ba, nb, nombre(100 * ba / (lw * lh), 1)))
    t['densite'] = '\n'.join(l)
    l = ['| Quartier | Bords de rue bordés de façades |', '|---|---|']
    for nom, c in m['continuite']:
        l.append('| %s | %d %% |' % (nom, round(100 * c)))
    t['continuite'] = '\n'.join(l)
    l = ['| Classe | Largeur | Longueur | Rues |', '|---|---|---|---|']
    ordre = ['boulevard', 'rue', 'quai', 'secondaire', 'ruelle', 'passage', 'escalier', 'sentier', 'pont']
    for (c, w), rr in sorted(m['hierarchie'].items(), key=lambda kv: (ordre.index(kv[0][0]), -kv[0][1])):
        l.append('| %s | %d m | %d m | %s |' % (c, w, sum(x[1] for x in rr), ', '.join(x[0] for x in rr)))
    t['hierarchie'] = '\n'.join(l)
    for cle, src, titre in (('actes', 'actes', 'tracés actuels'), ('actes-proposes', 'actes_proposes', 'variante proposée')):
        l = ['| Acte | À pied | Marche (réel) | Horloge du jeu | En triporteur | Tronçons de tram |', '|---|---|---|---|---|---|']
        for n, (lib, coul, seq) in ACTES.items():
            pied, trs, _, tri = m[src][n]
            s, mj = temps(pied)
            l.append('| %s | %d m | %s | %s | %s | %d (%s) |' % (
                lib, pied, fmt_s(s), fmt_jeu(mj), '%d m' % tri if tri else '', len(trs),
                ', '.join('%s %s-%s' % (a, b[:2], c[:2]) for a, b, c in trs) or 'aucun'))
        t[cle] = '\n'.join(l)
    l = ['| Point (hauteur de buste 1,2 m) | Caméra par défaut (sud-ouest, 50 degrés) |', '|---|---|']
    for lib, nom in m['camera']:
        l.append('| %s | %s |' % (lib, 'vu' if nom is None else 'caché par: ' + nom))
    t['camera'] = '\n'.join(l)
    l = ['| Rue | Classe | Largeur | Chaussée visible (médiane) | Part | Plus faible | Seuil | Mesures |', '|---|---|---|---|---|---|---|---|']
    for r in RUES:
        if r['id'] not in m['visible']:
            continue
        med, mn, part, nb = m['visible'][r['id']]
        l.append('| %s | %s | %d m | %s m | %d %% | %s m | %d %% | %d |' % (
            r['nom'], r['c'], r['l'], nombre(med, 1), round(100 * part), nombre(mn, 1),
            round(100 * SEUILS_VISIBLE[r['c']]), nb))
    t['visible'] = '\n'.join(l)
    l = ['| Îlot | Emprise (x, y, l, p) | Niveaux N / E / S / O | Cour | Porte cochère | Portes d\'immeuble | Devantures |',
         '|---|---|---|---|---|---|---|']
    for il, faces, cour, pc, portes, dev in m['ilots']:
        r = il['r']
        nom = il.get('nom', il['id'])
        cour_txt = '%d x %d m' % (cour[2], cour[3]) if cour else (il.get('cour') or 'îlot mince: deux corps adossés')
        l.append('| %s | %g, %g, %g, %g | %s | %s | %s | %d | %d |' % (
            nom, r[0], r[1], r[2], r[3], ' / '.join(str(faces[f][0]) for f in FACES), cour_txt,
            pc[2] if pc else '', portes, dev))
    t['ilots'] = '\n'.join(l)
    l = ['| Rendez-vous (section 11) | Départ | Marche jusqu\'à l\'arrêt « Gare » | Arrivée | Tram | Marge |', '|---|---|---|---|---|---|']
    for lib, dep, mj, tram, nom in m['alibis']:
        l.append('| %s | %s | %d m, %s de jeu | %s | %s | %s |' % (
            lib, fmt_heure(dep), m['siege_arret'], fmt_jeu(mj), fmt_heure(dep + mj), nom,
            ('%d min' % round(tram - dep - mj)) if tram - dep - mj >= 0 else 'manqué'))
    t['alibis'] = '\n'.join(l)
    l = ['| Repère du halage | Où |', '|---|---|']
    for (x, y), lib in HALAGE:
        l.append('| %s | (%d, %d) |' % (lib, x, y))
    t['halage'] = '\n'.join(l)
    return t


def injecter(t):
    chemin_md = os.path.join(ICI, 'plan.md')
    with open(chemin_md, encoding='utf-8') as f:
        txt = f.read()
    for k, v in t.items():
        motif = re.compile(r'(<!-- genere:%s:debut -->\n).*?(<!-- genere:%s:fin -->)' % (k, k), re.S)
        if not motif.search(txt):
            print('marque absente dans plan.md:', k)
            continue
        txt = motif.sub(lambda mm: mm.group(1) + v + '\n' + mm.group(2), txt)
    with open(chemin_md, 'w', encoding='utf-8') as f:
        f.write(txt)

# ---------------------------------------------------------------------------
# 12. Source du lieu du prototype (donnees-src/lieux/hautefonte/plan/dehors/), générée depuis ce plan
# ---------------------------------------------------------------------------
# Repère du lieu: celui du plan de la ville (lieu.json, annotations.repere_ville; décision du 2026-12-28,
# instruction-etendue-2026-12-28.md). Jusqu'à cette date la Gare avait son repère à elle, 280 m plus haut: ses
# identifiants numérotés par leur y gardent cet ancien nombre (`y_du_nom`), les sauvegardes et les fiches les citent.
# Le script écrit batiments, eau-et-rail, sols, zones, chemins, nature et reperes; il ne touche ni au
# mobilier (posé avec l'Atelier), ni à l'histoire, ni aux intérieurs. Les « pourquoi » viennent d'ici.


LIEU_DY = 0
LIEU_CADRE = (0, 280, 224, 168)      # ce que ce script exporte de la ville: la Gare, et rien des autres quartiers
NOM_DY = 280


def y_du_nom(y):
    """Le nombre que porte un identifiant pour un y du lieu: celui de l'ancien repère de la Gare."""
    return int(y - NOM_DY)


NOM_FACE = {'n': 'nord', 'e': 'est', 's': 'sud', 'o': 'ouest', 'pignon': 'pignon'}


def _lieu(p):
    return [round(p[0], 2), round(p[1] - LIEU_DY, 2)]


def _clip_rect(r, cadre=LIEU_CADRE):
    x0, y0, w0, h0 = cadre
    x1, y1 = max(r[0], x0), max(r[1], y0)
    x2, y2 = min(r[0] + r[2], x0 + w0), min(r[1] + r[3], y0 + h0)
    if x2 - x1 < 0.5 or y2 - y1 < 0.5:
        return None
    return [round(x1, 2), round(y1 - LIEU_DY, 2), round(x2 - x1, 2), round(y2 - y1, 2)]


def _clip_ligne(pts_, cadre=LIEU_CADRE):
    """Polyligne coupée à un cadre (Liang-Barsky par segment), en coordonnées du lieu."""
    x0, y0, w0, h0 = cadre
    out = []
    for a, b in zip(pts_, pts_[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t0, t1, ok = 0.0, 1.0, True
        for pp, qq in ((-dx, a[0] - x0), (dx, x0 + w0 - a[0]), (-dy, a[1] - y0), (dy, y0 + h0 - a[1])):
            if pp == 0:
                ok = ok and qq >= 0
                continue
            t = qq / pp
            if pp < 0:
                t0 = max(t0, t)
            else:
                t1 = min(t1, t)
        if not ok or t0 > t1:
            continue
        pa = (a[0] + dx * t0, a[1] + dy * t0)
        pb = (a[0] + dx * t1, a[1] + dy * t1)
        if dist(pa, pb) < 0.01:
            continue
        if out and dist(out[-1], pa) < 0.01:
            out.append(pb)
        elif not out:
            out += [pa, pb]
        else:
            break
    return [_lieu(q) for q in out]


def _gabarit_txt(nv, note, style=None):
    g = {'base': 'immeuble', 'niveaux': nv, 'corniche': hauteur(nv)}
    if style:
        g['toit'], g['facades'] = style[0], list(style[1])
    g['note'] = note
    return g


# La ville à venir: ce qui entoure la Gare tant que les quartiers voisins ne sont pas bâtis (décision du 2026-12-28).
# Ce n'est pas un décor à part mais la suite du plan, coupée assez loin pour qu'aucun bord ne se voie d'un endroit où l'on
# marche (à 28 m de large, le cadre porte à 17 m vers chaque point cardinal): les îlots entiers au lieu de leur moitié, la chaussée, les
# trottoirs et les rails qui continuent, l'emprise des voies au nord du siège et à l'est. Personne n'y va (acte 9). Elle recule
# à chaque quartier bâti: on retire de ces rectangles ce que le quartier prend.
VILLE_SUD, VILLE_EST = (0, 448, 256, 64), (224, 316, 32, 132)
# Les voies vont d'un seul tenant jusqu'au bout de l'emprise élargie (deux morceaux bout à bout laissent une entaille dans le
# remblai); les trains se repèrent à leur arrêt, une voie plus longue ne change ni leur horaire ni leur place. Ces bandes vont
# jusqu'aux bords des tuiles de 32 m que l'on charge depuis la Gare: aucune n'y plante le bois du hors-jeu.
# Quartiers bâtis après la Gare, un module chacun dans `quartiers/` (fonction `quartier(m)`). `arcades_lieu` (lot A1) est prêt
# mais éteint: allumé, le lot de fiches d'Hautefonte passe à 676 234 octets pour un budget de 600 000 (ADR 0029).
QUARTIERS = ()
EMPRISE_EST = 448 if 'arcades_lieu' in QUARTIERS else 256      # jusque sous le Rempart des Arcades, qui regarde passer les trains
VOIES_EMPRISE = (0, 256, EMPRISE_EST, 60)
QUAIS_AUTOUR = [('nord', (0, 256, 224, 24)), ('est', (224, 256, 32, 60))]
VILLE_FOND = 478      # y du premier trottoir au sud de la rue des Lampistes: ses îlots ne se voient pas d'ici
# Le bout d'une rue fermée est au seuil de la ville à venir (zone V): le graphe peint des bandes à bouts ronds, et une arête
# entre deux nœuds de la Gare lui donnait ses 3 à 7 m d'arrondi, où l'on marchait. Ainsi la limite des zones coupe la rue
# d'équerre, au ras du bord, et la palissade tombe droite, en travers.
BOUTS_DE_RUE = ('aig-s', 'lamp-s', 'bd-s', 'bd-est-s', 'terminus-e')
_RAISON_SUITE = ("la ville continue derrière la palissade de Belair: la moitié de l'îlot que le bord de la Gare coupait, telle que "
                 "le plan de la ville la dessine; on ne va pas jusque-là, le quartier bâti la reprendra")
# Ce qui vit derrière la palissade, vu entre ses planches; rien à y faire (aucune brique), puisqu'on n'y va pas: (identifiant, type, x, y, rotation, pourquoi).
POSES_VILLE = [
    ('chantier-traverses', 'pile-de-traverses', 3, 324.5, 0, "chantier de Belair, au bout de la rue de la Compagnie: les bois de coffrage, vus par-dessus la palissade"),
    ('chantier-sacs-1', 'sacs-de-farine', 2.5, 328.5, 0, "chantier de Belair: la chaux en sacs, au sec près de l'entrée"),
    ('chantier-sacs-2', 'sacs-de-farine', 3.5, 328.5, 0, "chantier de Belair: la seconde rangée de sacs"),
    ('chantier-tonneau-1', 'tonneau', 1.5, 331.5, 0, "chantier de Belair: l'eau du mortier"),
    ('chantier-buches', 'tas-de-buches', 3, 338.5, 0, "chantier de Belair: étais débités, entre les deux rues"),
    ('chantier-pierres', 'muret', 3, 346.5, 0, "chantier de Belair: la pierre du premier mur, déjà montée à hauteur de genou"),
    ('chantier-caisse-1', 'caisse', 2.5, 356.5, 0, "chantier de Belair: caisse d'outils"),
    ('chantier-traverses-2', 'pile-de-traverses', 3, 372, 1, "chantier de Belair: seconde pile de bois, le long de l'îlot des Aiguilleurs"),
    ('chantier-tonneau-2', 'tonneau', 2.5, 390.5, 0, "chantier de Belair: tonneau de chaux éteinte"),
    ('chantier-charrette', 'charrette-de-livraison', 3, 418, 0, "chantier de Belair, au bout de la rue du Terminus: la charrette des matériaux, entrée par la ville basse"),
    ('chantier-sacs-3', 'sacs-de-farine', 2.5, 421.5, 0, "chantier de Belair: sacs descendus de la charrette"),
    ('chantier-traverses-3', 'pile-de-traverses', 3, 425.5, 0, "chantier de Belair: bois de palissade en réserve"),
    ('chantier-reverbere', 'reverbere', 1.5, 415.5, 0, "réverbère de la rue du Terminus, au-delà du chantier: la nuit, la rue s'éclaire plus loin qu'on ne va"),
    ('chantier-reverbere-2', 'reverbere', 1.5, 322.5, 0, "réverbère de la rue de la Compagnie, au-delà du chantier, à la suite de la rangée"),
    ('suite-aig-reverbere', 'reverbere', 51.5, 456.5, 0, "premier réverbère de la rue des Aiguilleurs après la palissade: la nuit, la rue s'éclaire plus loin qu'on ne va"),
    ('suite-aig-voiture', 'fiacre-au-loin', 50, 461, 0, "voiture à l'arrêt au bord du trottoir est, derrière la palissade: on habite et on livre de ce côté aussi"),
    ('suite-lamp-reverbere-o', 'reverbere', 115.5, 455.5, 0, "réverbère de la rue de la Lampisterie, trottoir ouest, à la suite de la rangée de la Gare"),
    ('suite-lamp-reverbere-e', 'reverbere', 126.5, 466.5, 0, "réverbère de la rue de la Lampisterie, trottoir est, en quinconce avec l'autre"),
    ('suite-lamp-voiture', 'fiacre-au-loin', 124, 460, 0, "voiture arrêtée devant la Cité des cheminots, dans le sens de la rue: la rue commerçante ne finit pas à la palissade"),
    ('suite-lamp-cagette', 'caisse-de-legumes', 127.5, 457, 0, "cagettes sorties devant une boutique de la Cité: le commerce continue après la palissade"),
    ('suite-bd-reverbere', 'reverbere', 189.5, 457.5, 0, "réverbère du boulevard, trottoir ouest, à la suite de la rangée (24 m)"),
    ('suite-bd-voiture', 'fiacre-au-loin', 193, 462, 0, "voiture sur la file ouest du boulevard, vers le pont des Tramways"),
    ('suite-bd-caisse', 'caisse', 189.5, 468.5, 0, "caisse d'un livreur sur le trottoir ouest du boulevard, contre l'îlot: à l'est, la Ceinture longe les façades"),
    ('suite-terminus-reverbere-n', 'reverbere', 231.5, 415.5, 0, "réverbère de la rue du Terminus, trottoir nord, avant le quai de la Mirande"),
    ('suite-terminus-voiture', 'fiacre-au-loin', 233, 417.2, 1, "voiture qui monte du halage par la rue du Terminus, au bord du trottoir nord"),
    ('suite-quai-reverbere', 'reverbere', 238.5, 432.5, 0, "réverbère du quai de la Mirande, au coin de la rue du Terminus"),
]

# Graphe à pied du prototype, plus fin que celui de la ville: (x, y du plan), zone du lieu, impasse.
PROTO_NOEUDS = {
    'descente': ((52, 311.5), 'Q', None), 'quai': ((60, 311.5), 'Q', None), 'quai-9bis-e': ((94, 311.5), 'Q', None),
    'cour-n': ((46.5, 311.5), 'Q', None),
    'cour': ((46.5, 317), 'Q', 'le bout sud de la cour du siège, contre la grille de la rue: on y vient compter ses pas le long de la façade (étape fenetre-en-trop)'),
    'tete-quais': ((102, 311), 'Q', None), 'quai-9-o': ((114, 309), 'Q', None), 'quai-9': ((150, 309), 'Q', None),
    'quai-9-e': ((214, 309), 'Q', 'le bout est du quai 9, sous le viaduc du tram: les heurtoirs des voies 10 et 11 et la tête du quai 10-11'),
    'hall': ((121, 323), 'G', 'le porche de la Gare Centrale (vestibule et salle des pas perdus)'), 'hall-porte': ((121, 344), 'G', None),
    'hall-ouest': ((100, 331), 'G', None), 'porche-n': ((121, 314.5), 'Q', None), 'porche-s': ((121, 332), 'G', None),
    'parvis-e': ((141, 337), 'G', None), 'guichets': ((141, 330.8), 'G', 'la porte des guichets des billets, dans l\'aile est de la gare'),
    'place': ((121, 364), 'G', None), # Guichet au sud du kiosque: la face ouest est derrière le tilleul du terre-plein à la caméra. Nanou se tient entre le mur
    # (y 370 du plan) et la tablette (y 371 à 372); le client est de l'autre côté, vu de face.
    'kiosque': ((137.6, 370.35), 'G', 'la place de Nanou, au bout de la tablette, collée à son kiosque'),
    'kiosque-cote': ((138.5, 370.5), 'G', None), 'kiosque-tour': ((138.5, 372.7), 'G', None),
    'kiosque-client': ((136, 371.9), 'G', None), 'kiosque-o': ((131.5, 368), 'G', None), 'kiosque-so': ((131.5, 372.7), 'G', None),
    'terre-plein-s': ((121, 368), 'G', None), 'comp-331': ((90, 331), 'G', None),
    'boite-jaune': ((100, 350), 'G', "la boîte jaune du matin, à l'angle nord-ouest de la place"),
    'place-no': ((96, 349), 'G', None), 'place-ne': ((146, 350), 'G', None), 'brasserie': ((143, 370), 'G', None),
    'place-se': ((146, 390), 'G', None), 'place-so': ((114, 382), 'G', None),
    'compagnie-o': ((7.5, 327), 'G', "la rue de la Compagnie continue vers l'ouest hors du prototype: palissade de chantier Belair"),
    'siege': ((40, 322), 'G', None), 'aig-n': ((48, 327), 'G', None), 'compagnie-coude': ((90, 327), 'G', None),
    'comp-349': ((90, 349), 'G', None), 'comp-373': ((90, 373), 'G', None), 'comp-terminus': ((90, 420), 'G', None),
    'aig-373': ((48, 373), 'G', None), 'aig-terminus': ((48, 420), 'G', None),
    # La rue du Terminus en trois morceaux: la foule longe la façade, sauf devant l'étal d'Eustache et la pompe, où elle passe au bord.
    'terminus-65': ((65, 420), 'G', None), 'terminus-75': ((73.5, 420), 'G', None), 'terminus-140': ((140, 420), 'G', None),
    'aig-s': ((48, 447), 'G', 'la rue des Aiguilleurs continue vers le sud, hors du prototype: palissade de chantier Belair'),
    'horloge-tour': ((161, 350), 'G', 'la porte de service de la tour'), 'hotel': ((177, 350), 'G', None),
    'horloge-e': ((182, 350), 'G', None), 'bd-horloge': ((198, 350), 'G', None),
    'bd-n': ((198, 322), 'G', 'le boulevard bute au nord sur le mur des voies; au-dessus passe le viaduc du tram'),
    'maison-tramways': ((210, 337), 'G', 'la porte de la maison des Tramways (bureaux de la Compagnie)'),
    'tramways-s': ((210, 357), 'G', "le coin sud de la maison des Tramways, au bout du quai de l'arrêt"),
    'tramways-n': ((210, 317.3), 'G', 'le coin nord de la maison des Tramways, contre le mur des voies'),
    'bd-arret': ((198, 379.4), 'G', None), 'arret-gare': ((208.5, 366), 'G', 'le quai du tram, au pied de la rampe'),
    'arret-tp-o': ((197, 379.4), 'G', None), 'arret-tp-e': ((200, 379.4), 'G', None),
    'bd-voyageurs': ((198, 390), 'G', None),
    'depot-trams': ((210, 386), 'G', 'la porte du dépôt des trams: on y regarde rentrer les voitures'),
    # Passages piétons du boulevard (H0m): on rejoint l'arrêt et le trottoir est d'équerre au boulevard, depuis le
    # terre-plein des tilleuls, sur deux passages peints; plus de traversée en biais sur les rails du tram.
    'bd-o-arret': ((188.5, 379.4), 'G', None), 'bd-o-396': ((188.5, 396), 'G', None),
    'bd-e-396': ((210, 396), 'G', None), 'arret-s': ((209.5, 379.4), 'G', None),
    'arret-fond': ((209.7, 366), 'G', None),
    'bd-e-s': ((210, 414.5), 'G', "le trottoir est du boulevard au coin de la rue du Terminus, au pied du dépôt"),
    'bd-terminus': ((198, 420), 'G', None),
    'bd-s': ((198, 447), 'G', 'le boulevard continue vers le pont des Tramways, hors du prototype: palissade de chantier Belair'),
    'lamp-n': ((121, 384), 'G', None), 'lamp-voyageurs': ((121, 390), 'G', None), 'lamp-404': ((121, 404), 'G', None),
    'lamp-terminus': ((121, 421), 'G', None),      # dans le refuge, au sud du candélabre: ce côté reste libre, la foule passe par l'axe de la rue
    'lamp-cite': ((121, 443.5), 'G', None),        # en face de la dernière porte de la rue, au sud de la voiture à l'arrêt: la foule y entre droit, sans couper la chaussée en biais
    'lamp-s': ((121, 447), 'G', 'la rue de la Lampisterie continue vers la Cité des cheminots, hors du prototype: palissade de chantier Belair'),
    'voyageurs-e': ((182, 390), 'G', None), 'buffet-s': ((182, 413), 'G', None), 'terminus-buffet': ((182, 420), 'G', None),
    'terminus-o': ((7.5, 420), 'G', "la rue du Terminus continue vers l'ouest hors du prototype: palissade de chantier Belair"),
    'terminus-24': ((24, 420), 'G', None),
    # Deux passages piétons en travers de la rue du Terminus (cadres vides de la revue): l'un par le refuge, l'autre à la Lampisterie.
    'passage-comp-n': ((94.5, 414.5), 'G', None), 'passage-comp-s': ((94.5, 425.5), 'G', 'le trottoir sud de la rue du Terminus, au bout du passage piéton du refuge'),
    'passage-lamp-n': ((126, 414.5), 'G', None), 'passage-lamp-s': ((126, 425.5), 'G', None),
    'trottoir-cite-s': ((126, 436), 'G', None),
    # Quatre passages de plus là où la foule coupe déjà la chaussée (5.8). Chacun ne tient qu'à un nœud de la rue (par un
    # bout, ou en boucle): jamais un raccourci, donc aucun couloir de foule ne change de chemin.
    'passage-voyageurs-n': ((126.5, 386.5), 'G', None), 'passage-voyageurs-s': ((126.5, 393.5), 'G', None),
    'lamp-carrefour': ((121, 414.5), 'G', None),      # le milieu du passage nord: qui change de trottoir y traverse, sur les bandes
    'passage-lampisterie-no': ((116, 414.5), 'G', None), 'passage-lampisterie-ne': ((125.5, 414.5), 'G', None),
    'passage-terminus-no': ((116, 415.5), 'G', None), 'passage-terminus-so': ((116, 424.5), 'G', None),
    'trottoir-lamp-s': ((116, 441.5), 'G', None),      # contre la bordure: la foule marche entre elle et les étals, tournée vers les vitrines
    'passage-cite-o': ((116.5, 426.5), 'G', None), 'passage-cite-e': ((125.5, 426.5), 'G', None),
    'terminus-e': ((223, 420), 'G', 'la rue du Terminus continue vers la passerelle du halage, hors du prototype: palissade de chantier Belair'),
}
# Où se tient chaque commerçant et chaque veilleur (2026-12-29): un nœud pile à son poste. Sans lui, un habitant qui change
# de ligne d'emploi du temps sur place repart jusqu'au nœud le plus proche et revient: neuf minutes de jeu d'absence.
POSTES = {
    'poste-lampiste': ((115.4, 402.5), 'G', "le tabouret du lampiste, à côté de son étal"),
    'poste-cafetiere': ((127.5, 395.6), 'G', "derrière le zinc du café de la Lampisterie"),
    'poste-boulanger': ((69.6, 413.5), 'G', "à côté de l'étal de la boulangerie du Terminus"),
    'poste-marche-n': ((200.4, 375), 'G', "derrière la première charrette du marché"),
    'poste-marche-s': ((200.4, 386), 'G', "derrière la seconde charrette du marché"),
    'poste-tourtes-parvis': ((129.5, 331.6), 'G', "derrière l'étal de tourtes du parvis"),
    'poste-tourtes-lampisterie': ((127.5, 408.6), 'G', "derrière l'étal de tourtes du soir"),
    'poste-marchande': ((104, 372.6), 'G', "derrière la charrette des quatre-saisons"),
    'poste-buvette': ((143, 303.6), 'Q', "derrière le comptoir de la buvette du quai 9"),
    'poste-porteur': ((129.5, 333.4), 'G', "au feu des porteurs, devant le parvis"),
    'poste-veilleur': ((198.5, 382.5), 'G', "au feu du marché"),
    'poste-cheminote': ((126.6, 439.7), 'G', "au feu de la Cité"),
    'poste-ronde': ((116.4, 395.5), 'G', "au feu de la Lampisterie, où passe la ronde du veilleur du marché"),
}
POSTES_RELAIS = {'trottoir-boulangerie': ((69.6, 415.2), 'G', None), 'mur-guichets': ((139.5, 331.7), 'G', None),
                 'buvette-bout': ((141.5, 303.6), 'Q', None), 'buvette-devant': ((141.5, 306.5), 'Q', None)}
PROTO_NOEUDS |= POSTES | POSTES_RELAIS
POSTES_ARETES = [
    ('poste-lampiste', 'lamp-404'), ('poste-cafetiere', 'lamp-voyageurs'), ('poste-boulanger', 'trottoir-boulangerie'),
    ('trottoir-boulangerie', 'comp-terminus'), ('poste-marche-n', 'arret-tp-e'), ('poste-marche-s', 'arret-tp-e'),
    ('poste-tourtes-parvis', 'mur-guichets'), ('mur-guichets', 'guichets'), ('poste-tourtes-lampisterie', 'lamp-404'),
    ('poste-marchande', 'place-so'), ('poste-buvette', 'buvette-bout'), ('buvette-bout', 'buvette-devant'), ('buvette-devant', 'quai-9'),
    ('poste-porteur', 'hall-porte'), ('poste-veilleur', 'bd-arret'), ('poste-cheminote', 'lamp-terminus'), ('poste-ronde', 'lamp-404'),
]
PROTO_ARETES = [
    ('comp-terminus', 'passage-comp-n', 'rue', 'trottoir nord de la rue du Terminus'), ('passage-comp-n', 'passage-comp-s', 'rue', 'passage piéton du refuge de la rue du Terminus'),
    ('lamp-404', 'passage-lamp-n', 'rue', 'trottoir nord de la rue du Terminus'), ('passage-lamp-n', 'passage-lamp-s', 'rue', 'passage piéton de la rue du Terminus, à la Lampisterie'),
    ('lamp-voyageurs', 'passage-voyageurs-n', 'rue', 'coin de la rue des Voyageurs'), ('lamp-voyageurs', 'passage-voyageurs-s', 'rue', 'coin de la rue des Voyageurs'),
    ('passage-voyageurs-n', 'passage-voyageurs-s', 'rue', "passage piéton au débouché de la rue des Voyageurs, vers l'arrêt du tram"),
    ('passage-lamp-s', 'trottoir-cite-s', 'rue', 'trottoir est de la rue de la Lampisterie, devant la Cité'),
    ('lamp-carrefour', 'passage-lampisterie-no', 'rue', 'passage piéton du nord du carrefour'), ('lamp-carrefour', 'passage-lampisterie-ne', 'rue', 'passage piéton du nord du carrefour'),
    ('passage-lampisterie-ne', 'passage-lamp-n', 'rue', 'coin nord-est du carrefour'), ('passage-lampisterie-no', 'passage-terminus-no', 'rue', 'coin nord-ouest du carrefour'),
    ('passage-terminus-so', 'passage-cite-o', 'rue', 'coin sud-ouest du carrefour'),
    ('passage-terminus-so', 'trottoir-lamp-s', 'rue', 'trottoir ouest de la rue de la Lampisterie, au sud du carrefour'),
    ('passage-lampisterie-no', 'passage-lampisterie-ne', 'rue', "passage piéton de la rue de la Lampisterie, au nord du carrefour: d'une vitrine à l'autre"),
    ('passage-terminus-no', 'passage-terminus-so', 'rue', "passage piéton de la rue du Terminus, à l'ouest du carrefour: vers la boulangerie et la Brasserie"),
    ('lamp-terminus', 'passage-cite-o', 'rue', 'coin sud du carrefour'), ('lamp-terminus', 'passage-cite-e', 'rue', 'coin sud du carrefour'),
    ('passage-cite-o', 'passage-cite-e', 'rue', 'passage piéton de la rue de la Lampisterie, au sud du carrefour: vers la Cité'),
    ('descente', 'quai', 'chemin', 'quai 9 bis'), ('quai', 'quai-9bis-e', 'chemin', 'quai 9 bis'),
    ('descente', 'cour-n', 'sentier', "tête du quai 9 bis, pied de l'escalier de secours"),
    ('cour-n', 'cour', 'sentier', 'cour du siège'), ('quai-9bis-e', 'tete-quais', 'chemin', 'tête du quai 9'),
    ('tete-quais', 'quai-9-o', 'chemin', 'quai 9'), ('quai-9-o', 'quai-9', 'chemin', 'quai 9'),
    ('quai-9', 'quai-9-e', 'chemin', 'quai 9'), ('tete-quais', 'porche-n', 'chemin', 'tête du quai 9'),
    ('quai-9', 'porche-n', 'chemin', 'quai 9, au pied du passage sous les voies'),
    ('porche-n', 'hall', 'rue', 'porche de la Gare Centrale'), ('hall', 'porche-s', 'rue', 'porche de la Gare Centrale'),
    ('porche-s', 'hall-porte', 'rue', 'parvis de la Gare Centrale'), ('porche-s', 'hall-ouest', 'rue', 'parvis de la Gare Centrale'),
    # Sol d'un seul tenant (H0j, relevé du tech-artist): plus d'arête en biais à travers le trottoir et le terre-plein;
    # le parvis rejoint la rue de la Compagnie à angle droit, les allées du terre-plein sont droites.
    ('hall-ouest', 'comp-331', 'rue', 'parvis, angle de la rue de la Compagnie'),
    ('hall-ouest', 'hall-porte', 'rue', 'parvis de la Gare Centrale'), ('parvis-e', 'hall-porte', 'rue', 'parvis de la Gare Centrale'),
    ('parvis-e', 'place-ne', 'rue', 'parvis de la Gare Centrale'), ('parvis-e', 'guichets', 'rue', 'passage des guichets, à travers la dépose du parvis'),
    ('hall-porte', 'place', 'rue', 'place de la Gare'), ('place', 'terre-plein-s', 'rue', 'allée du terre-plein'),
    ('terre-plein-s', 'kiosque-o', 'rue', 'allée du kiosque, à travers le terre-plein'),
    ('kiosque-o', 'kiosque-so', 'rue', 'le tour du kiosque'), ('kiosque-so', 'kiosque-client', 'rue', 'devant la tablette du kiosque'),
    ('kiosque-client', 'kiosque-tour', 'rue', 'devant la tablette du kiosque'),
    ('kiosque-tour', 'kiosque-cote', 'rue', 'le bout de la tablette du kiosque: par là Nanou entre et sort'),
    ('kiosque-cote', 'kiosque', 'rue', 'derrière la tablette du kiosque'),
    ('kiosque-tour', 'brasserie', 'rue', 'place de la Gare, du kiosque à la terrasse'),
    ('hall-porte', 'boite-jaune', 'rue', 'place de la Gare'), ('boite-jaune', 'place-no', 'rue', 'place de la Gare'),
    ('place-no', 'comp-349', 'rue', 'place de la Gare'), ('hall-porte', 'place-ne', 'rue', 'place de la Gare'),
    ('place-ne', 'brasserie', 'rue', 'terrasse de la brasserie'),
    ('place-so', 'lamp-n', 'rue', 'place de la Gare'), ('terre-plein-s', 'lamp-n', 'rue', 'allée du terre-plein'),
    # Pas de diagonale à travers la place (H0g): elles coupaient le terre-plein, le kiosque et la terrasse.
    ('brasserie', 'place-se', 'rue', 'terrasse de la brasserie'),
    ('place-ne', 'horloge-tour', 'route', "rue de l'Horloge"), ('horloge-tour', 'hotel', 'route', "rue de l'Horloge"),
    ('hotel', 'horloge-e', 'route', "rue de l'Horloge"), ('horloge-e', 'bd-horloge', 'route', "rue de l'Horloge"),
    ('bd-n', 'bd-horloge', 'route', 'boulevard de la Mirande'), ('arret-fond', 'tramways-s', 'rue', "quai de l'arrêt « Gare », vers la maison des Tramways"),
    ('tramways-s', 'maison-tramways', 'rue', 'trottoir devant la maison des Tramways, entre la rampe du tram et la façade'),
    ('maison-tramways', 'tramways-n', 'rue', 'trottoir devant la maison des Tramways, entre la rampe du tram et la façade'),
    ('bd-horloge', 'bd-arret', 'route', 'boulevard de la Mirande'),
    ('bd-arret', 'arret-tp-o', 'rue', "traversée vers l'arrêt « Gare », file ouest du boulevard"),
    ('arret-tp-o', 'arret-tp-e', 'rue', "traversée vers l'arrêt « Gare », le refuge du terre-plein"),
    ('arret-tp-e', 'arret-s', 'rue', "traversée vers l'arrêt « Gare », file est et voie du tram, au sud du quai: la rame à quai ne barre pas le passage"),
    ('bd-arret', 'bd-voyageurs', 'route', 'boulevard de la Mirande'),
    ('bd-o-arret', 'bd-arret', 'rue', "passage piéton de l'arrêt « Gare », du trottoir des tilleuls au terre-plein, d'équerre au boulevard"),
    ('bd-o-arret', 'bd-o-396', 'rue', 'allée du terre-plein des tilleuls, passage piéton sur le bout de la rue des Voyageurs'),
    ('bd-o-396', 'bd-e-396', 'rue', "passage piéton du dépôt des trams, d'équerre au boulevard, au sud de l'aiguillage du dépôt"),
    ('bd-e-396', 'depot-trams', 'rue', 'trottoir est du boulevard, devant la porte du dépôt'),
    # On gagne sa place d'attente depuis le fond du quai: de face à la voie, la file a toute la longueur du quai.
    ('arret-gare', 'arret-fond', 'rue', "quai de l'arrêt « Gare », du bord au fond"),
    ('arret-fond', 'arret-s', 'rue', "quai de l'arrêt « Gare », vers son bout sud"),
    ('arret-s', 'depot-trams', 'rue', "trottoir est, du bout du quai à la porte du dépôt: il passe la voie du dépôt, noyée dans le pavé, devant la porte (une entrée de remise, pas une ligne)"),
    ('bd-e-396', 'bd-e-s', 'rue', 'trottoir est du boulevard, le long du dépôt, jusqu\'à la rue du Terminus'),
    ('bd-voyageurs', 'bd-terminus', 'route', 'boulevard de la Mirande'), ('bd-terminus', 'bd-s', 'route', 'boulevard de la Mirande'),
    ('place-se', 'voyageurs-e', 'route', 'rue des Voyageurs'), ('lamp-voyageurs', 'place-se', 'route', 'rue des Voyageurs'),
    ('voyageurs-e', 'bd-voyageurs', 'route', 'rue des Voyageurs'), ('horloge-e', 'voyageurs-e', 'route', 'rue du Buffet'),
    ('voyageurs-e', 'buffet-s', 'route', 'rue du Buffet'), ('buffet-s', 'terminus-buffet', 'route', 'rue du Buffet'),
    ('compagnie-o', 'siege', 'route', 'rue de la Compagnie'), ('siege', 'aig-n', 'route', 'rue de la Compagnie'),
    ('aig-n', 'compagnie-coude', 'route', 'rue de la Compagnie'), ('compagnie-coude', 'comp-331', 'route', 'rue de la Compagnie'),
    ('comp-331', 'comp-349', 'route', 'rue de la Compagnie'),
    ('comp-349', 'comp-373', 'route', 'rue de la Compagnie'), ('comp-373', 'comp-terminus', 'route', 'rue de la Compagnie'),
    ('aig-n', 'aig-373', 'route', 'rue des Aiguilleurs'), ('aig-373', 'aig-terminus', 'route', 'rue des Aiguilleurs'),
    ('aig-terminus', 'aig-s', 'route', 'rue des Aiguilleurs'), ('lamp-n', 'lamp-voyageurs', 'route', 'rue de la Lampisterie'),
    ('lamp-voyageurs', 'lamp-404', 'route', 'rue de la Lampisterie'), ('lamp-404', 'lamp-carrefour', 'route', 'rue de la Lampisterie'), ('lamp-404', 'lamp-terminus', 'route', 'rue de la Lampisterie'),
    ('lamp-terminus', 'lamp-cite', 'route', 'rue de la Lampisterie'), ('lamp-cite', 'lamp-s', 'route', 'rue de la Lampisterie'), ('terminus-o', 'terminus-24', 'route', 'rue du Terminus'),
    ('terminus-24', 'aig-terminus', 'route', 'rue du Terminus'), ('aig-terminus', 'terminus-65', 'route', 'rue du Terminus'), ('terminus-65', 'terminus-75', 'route', 'rue du Terminus'), ('terminus-75', 'comp-terminus', 'route', 'rue du Terminus'),
    ('comp-terminus', 'lamp-terminus', 'route', 'rue du Terminus'), ('lamp-terminus', 'terminus-140', 'route', 'rue du Terminus'), ('terminus-140', 'terminus-buffet', 'route', 'rue du Terminus'),
    ('terminus-buffet', 'bd-terminus', 'route', 'rue du Terminus'), ('bd-terminus', 'terminus-e', 'route', 'rue du Terminus'),
]
PROTO_ARETES += [(a, b, 'rue', PROTO_NOEUDS[a][2] or PROTO_NOEUDS[b][2] or 'devant un étal') for a, b in POSTES_ARETES]
RAISON_VOIE = {
    '9': "la voie de banlieue de l'ouest: la rame de 6 h 31 s'arrête le long du quai 9; à l'ouest elle passe au nord du siège",
    '9 bis': "l'impasse qui double la voie 9 et finit contre la cour du siège (heurtoir en x 48,5): l'autorail d'Aubrune, venu de l'est, y entre par l'aiguillage de x 100,7 sans rebrousser; la déviation (x 84 à 100,7) passe au nord de l'angle de la grille de la tête du quai 9",
    '10': "impasse de banlieue de l'est: heurtoir à l'ouest (x 218), au bout du quai 9; on y entre par l'est",
    '11': "impasse de banlieue de l'est: heurtoir à l'ouest (x 218), au bout du quai 9; on y entre par l'est",
}
RAISON_QUAI = {
    'quai-9bis': 'le dernier quai, tout au bout, derrière la consigne: 47 m (recommandation du directeur artistique); une grille le sépare de la rue de la Compagnie',
    'quai-9': "le quai latéral de la voie 9, contre le hall (relecture B2): la rame de banlieue de 6 h 31 (80 m) s'y arrête, ses voyageurs entrent dans le hall sans traverser de voie",
    'quai-9-tete': 'la tête du quai 9, entre la consigne et le quai 9 bis: on passe du petit quai au grand sans traverser de voie',
    'quai-7-8': 'quai en îlot des voies 7 et 8 (7,5 m), desservi par le passage sous les voies; hors jeu dans le prototype',
    'quai-10-11': "quai en îlot des voies 10 et 11 (impasses de banlieue de l'est); sa tête rejoint le bout du quai 9",
}
# Portes dont le nœud de rue le plus proche est derrière un mur: on dit par où l'on y vient.
NOEUD_PORTE = {'porte-cite-o': 'trottoir-cite-s', 'porte-maison-tramways-o': 'maison-tramways', 'porte-maison-tramways-n': 'tramways-n',
               'porte-hotel-voyageurs-n': 'objets-trouves'}
NOEUD_QUAI = {'quai-9bis': 'quai', 'quai-9': 'quai-9', 'quai-9-tete': 'tete-quais', 'quai-7-8': 'quai-9', 'quai-10-11': 'quai-9-e'}


def _js(e):
    """Nombres écrits comme les écrit l'Atelier (JavaScript): 4.0 devient 4, pour que les deux outils s'accordent."""
    if isinstance(e, float) and e.is_integer():
        return int(e)
    if isinstance(e, dict):
        return {k: _js(v) for k, v in e.items()}
    if isinstance(e, (list, tuple)):
        return [_js(v) for v in e]
    return e


def _ecrire_liste(chemin_f, entete, cle, elems, suite):
    """Un élément par ligne (convention de donnees-src)."""
    elems, suite = _js(elems), [(k, _js(v)) for k, v in suite]
    lignes = ['{', ' "schema": 1,'] + ['%s,' % e for e in entete]
    if isinstance(elems, list):
        lignes.append(' "%s": [' % cle)
        lignes += ['  ' + json.dumps(e, ensure_ascii=False) + (',' if i < len(elems) - 1 else '') for i, e in enumerate(elems)]
        lignes.append(' ]' + (',' if suite else ''))
    else:
        items = list(elems.items())
        lignes.append(' "%s": {' % cle)
        lignes += ['  %s: %s%s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False), ',' if i < len(items) - 1 else '')
                   for i, (k, v) in enumerate(items)]
        lignes.append(' }' + (',' if suite else ''))
    for i, (k, v) in enumerate(suite):
        fin = ',' if i < len(suite) - 1 else ''
        if isinstance(v, list) and v and isinstance(v[0], dict):
            lignes.append(' %s: [' % json.dumps(k, ensure_ascii=False))
            lignes += ['  ' + json.dumps(e, ensure_ascii=False) + (',' if j < len(v) - 1 else '') for j, e in enumerate(v)]
            lignes.append(' ]' + fin)
        else:
            lignes.append(' %s: %s%s' % (json.dumps(k, ensure_ascii=False), json.dumps(v, ensure_ascii=False), fin))
    lignes.append('}')
    with open(chemin_f, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lignes) + '\n')


def largeur_arete(pa_, pb_, classe, nom):
    """Largeur de chaussée et trottoir d'une arête de rue: ceux de la rue du plan qui porte son nom (au plus près)."""
    if classe != 'route' or not nom:
        return {}
    cand = [r for r in RUES_SOL if r['nom'].startswith(nom)]
    if not cand:
        return {}
    mid = ((pa_[0] + pb_[0]) / 2, (pa_[1] + pb_[1]) / 2)
    r = min(cand, key=lambda rr: d_poly(mid, rr['pts']))
    tr = 3 if r['l'] >= 12 else 2
    return {'largeur': r['l'] - 2 * tr, 'trottoir': tr}


# ---------------------------------------------------------------------------
# 12 bis. Faire vivre la zone du prototype (H0g): ce qui suit une règle répétée est posé ici; les objets uniques
# (place, gare, arrêt) sont posés avec l'Atelier et vivent dans mobilier.json sans préfixe généré.
# ---------------------------------------------------------------------------
# Terre-plein de la place (plan): 20 x 18 m au milieu de la place, comme le square central d'une place de gare du
# début du siècle. Pourquoi au milieu et pas sur un bord: la bande sud de la place (10 m) est cachée à la caméra par les
# façades de 5 niveaux de l'îlot de la Lampisterie (0,59 x 17 m), la bande nord est le parvis où la foule sort du
# porche; le milieu est la seule partie à la fois vue et libre. Le sol est sablé et se traverse: les allées (porche,
# kiosque, brasserie, rue de la Lampisterie) y restent pavées. Il porte la borne-fontaine, six tilleuls en grille,
# quatre bancs et la station de fiacres sur son bord ouest.
TERRE_PLEIN = (111, 354, 20, 18)
# Le dépôt des trams (212, 362, 25, 51), en corps: un dépôt n'est pas un immeuble à boutiques mais une rangée de halles
# à pignon sur la rue, une porte cochère et une voie par halle. Le rez-de-chaussée « edifice » du gabarit donne les
# baies en plein cintre et la porte monumentale; un seul niveau de 6 m (la hauteur d'une motrice et de sa perche) ôte
# les balcons et les étages; le toit à deux pans met le pignon sur le boulevard. L'atelier, au nord, est derrière le quai
# de l'arrêt: aucune voie ne peut y entrer (la courbe couperait le quai), sa porte est à pied. Chaque halle a 10,5 m
# (trois travées de 3,5 m): la porte est celle du milieu, la voie arrive au milieu de la porte.
# Genres de commerce des immeubles (champ « commerces » du gabarit, src/rendu/lieu/devantures/): donnés dans l'ordre aux
# travées marchandes de CHAQUE face, de gauche à droite vues de la rue, puis repris au début. On ne déclare que les immeubles
# dont le plan ou la foule nomme une boutique; les autres se garnissent seuls (terrasses: café, cagettes: primeurs).
INTERIEURS_IMMEUBLES = {    # corps d'îlot dont le rez-de-chaussée se visite (plan/interieurs/)
    'cite-o': "le dortoir des cheminots, 14 rue de la Lampisterie: salle commune et chambrée de quatre lits, 12 x 8 m au rez-de-chaussée",
}
COMMERCES_IMMEUBLES = {
    # La maison des Tramways, du nord au sud: le guichet tient les deux travées de part et d'autre de la porte, les boutiques le
    # reste. Son plan, ses tarifs et son banc parlaient d'un guichet que la façade ne montrait pas (30 décembre 2026).
    'maison-tramways-o': ['horlogerie', 'cafe', 'tramways', 'tramways', 'boulangerie', 'cremerie'],
    # La liste repart du début à chaque face, de gauche à droite vue du dehors, en sautant les portes d'immeuble que le
    # rendu tire au sort (face est: du sud au nord; ouest: du nord au sud). On ne la devine pas: `tests/vitrines-hautefonte.test.ts`.
    # Rue de la Lampisterie, côté ouest: le bazar et son tonneau (y 407), la lampisterie derrière son étal (401), la chapellerie
    # après la porte cochère (395,5), la mercerie et sa caisse (391,5), le fleuriste sur deux travées, au coin de la place.
    'g-lampisterie-o-e': ['bazar', 'lampisterie', 'chapelier', 'mercerie', 'fleuriste', 'fleuriste'],
    # Côté est: le café de la Lampisterie sur ses deux travées, qui tourne l'angle de la rue des Voyageurs. Dix genres: la face
    # nord en a douze, ses deux dernières travées retombent sur le café.
    'g-voyageurs-n': ['cafe', 'cafe', 'chapelier', 'bazar', 'journaux', 'librairie', 'cremerie', 'boulangerie', 'horlogerie', 'pharmacie'],
    # Le tabac et son ardoise (y 407,5), puis le primeur et ses fruits tachés, à l'angle de la rue du Terminus.
    'g-voyageurs-s': ['tabac', 'primeurs', 'journaux', 'cremerie', 'bazar'],
    'brasserie': ['cafe'],                    # la Brasserie du Terminus, un seul établissement
    'g-voyageurs-e': ['cafe'],                # le Buffet, dont les tables sont sur la contre-allée
    # Le café des Employés, à cheval sur deux corps: ses tables sont en y 340,5 et 344,5.
    'g-aiguilleurs-e-n': ['cafe', 'cafe', 'tabac', 'bazar', 'chapelier', 'fleuriste', 'mercerie', 'librairie'],
    'g-aiguilleurs-e-o': ['cafe', 'bazar', 'fleuriste', 'pharmacie', 'chapelier', 'boulangerie', 'cremerie', 'tabac', 'mercerie',
                          'horlogerie', 'journaux', 'primeurs'],
    'g-aiguilleurs-e-s': ['cremerie', 'mercerie', 'bazar', 'boulangerie', 'fleuriste'],   # la boulangerie du Terminus derrière son étal
    'cite-o': ['horlogerie', 'mercerie', 'chapelier', 'pharmacie', 'cremerie'],           # l'horlogerie du Terminus, à l'angle nord
    # Du sud au nord: la librairie au présentoir (y 435,5), la pharmacie, la mercerie à l'angle du carrefour.
    'g-terminus-2-n': ['librairie', 'pharmacie', 'mercerie', 'bazar', 'cremerie'],
    'g-terminus-2-e': ['tabac', 'cremerie', 'bazar', 'horlogerie', 'fleuriste'],          # la crémerie et ses bidons (y 440)
}
# Les faces qui donnent sur la cour de la loge (question 68): on ne tient pas boutique dans une cour de logements.
COTES_SUR_COUR = {'g-aiguilleurs-e-n': ['sud'], 'g-aiguilleurs-e-o': ['est'], 'g-aiguilleurs-e-e': ['sud', 'ouest'], 'g-aiguilleurs-e-e2': ['ouest']}
_HALLE = {'base': 'immeuble', 'niveaux': 1, 'corniche': 6, 'toit': 'deux-pans', 'rdc': 'edifice', 'facades': ['brique'],
          'note': "halle de remisage de brique, un niveau de 6 m, pignon et porte cochère sur le boulevard, une voie par porte"}
HALLES_DEPOT_Y = [386.75, 397.25, 407.75]      # milieu des portes cochères (plan)
DEPOT_CORPS = [
    ('depot-trams-atelier', "l'atelier du dépôt des trams", (212, 362, 25, 19.5), (212, 378.25), 'depot-atelier',
     "la porte de l'atelier du dépôt: on y entre à pied",
     "corps nord du dépôt, deux niveaux: l'atelier en bas, le bureau du chef de dépôt au-dessus, d'où il voit l'arrêt; porte à pied "
     "au sud du quai du tram, sans voie (sa courbe couperait le quai)",
     {'base': 'immeuble', 'niveaux': 2, 'corniche': 7.5, 'toit': 'terrasse', 'rdc': 'edifice', 'facades': ['brique'],
      'note': "atelier de brique à grandes baies vitrées, bureau du chef de dépôt à l'étage"}),
    ('depot-trams', 'le dépôt des trams', (212, 381.5, 25, 10.5), (212, HALLES_DEPOT_Y[0]), 'depot-trams', None,
     "contre l'arrêt, entre le boulevard et le quai de la Mirande; première halle: sa voie part de la ligne au sud de l'arrêt et "
     "entre par la porte ouest, vue par la caméra; seule la moitié ouest du dépôt est dans le prototype", _HALLE),
    ('depot-trams-2', 'la deuxième halle du dépôt des trams', (212, 392, 25, 10.5), (212, HALLES_DEPOT_Y[1]), 'depot-halle-2',
     "la porte de la deuxième halle du dépôt", "deuxième halle: la rame de secours, prête si une voiture tombe en panne, et le lavage; sa porte reste fermée les jours où tout roule", _HALLE),
    ('depot-trams-3', 'la troisième halle du dépôt des trams', (212, 402.5, 25, 10.5), (212, HALLES_DEPOT_Y[2]), 'depot-halle-3',
     "la porte de la troisième halle du dépôt", "troisième halle, à l'angle de la rue du Terminus: la doyenne de la ligne, en réparation depuis onze ans; elle ne sort pas", _HALLE),
]


# Le boulevard à terre-plein: 14 m de chaussée (x 191 à 205) en deux files. Les nœuds du boulevard passent à l'axe de la file
# ouest (x 191 à 197); son trottoir de 4 m, à l'est, est le terre-plein (x 197 à 201), bordé des deux côtés; la file est
# (x 201 à 205) est ce qui reste de la chaussée, contre la Ceinture. Un piéton traverse en deux fois, comme sur tout boulevard.
BD_AXE = 194
NOM_FILE_EST = 'file est du boulevard, entre le terre-plein et la Ceinture'
BD_FILE_OUEST = ('bd-n', 'bd-horloge', 'bd-arret', 'bd-voyageurs', 'bd-terminus', 'bd-s')
DEBOUCHES_BD = [(346, 354), (386, 394), (415, 425)]     # y des débouchés sur le boulevard: Horloge, Voyageurs, Terminus, un mètre de bordure compris
ARBRES_TERRE_PLEIN = [(y, "tilleul du terre-plein du boulevard, en quinconce avec la rangée du trottoir ouest: l'allée double d'un boulevard de gare")
                      for y in (370.5, 404.5, 435.5)]


def voie_de_halle(y):
    """La voie d'une halle: elle quitte la Ceinture (x 206) au nord de la porte, tourne de 90 degrés et passe la porte droite."""
    ray = 6.0      # la plus grande courbe entre l'axe de la Ceinture et le seuil: à 5 m, les bouts de rail se cassaient d'un angle à l'autre (S36)
    arc = [(206 + ray * (1 - math.cos(a)), y - ray + ray * math.sin(a)) for a in (math.radians(4.5 * k) for k in range(21))]
    return [(round(px, 2), round(py, 2)) for px, py in arc] + [(213, y)]


_RAISON_TILLEUL = ("tilleul en grille du terre-plein (six, aux angles et au milieu des grands côtés), à 8,5 m de l'axe "
                   "du porche qu'il laisse libre; il ombrage les bancs. ")
ARBRES_PLACE = [
    ('tilleul-parvis-e', 139.5, 341, "tilleul de l'îlot du parvis est, entre la borne-fontaine et les bancs: la seule ombre du parvis; son houppier cache au plus le passage des guichets (5 m au nord-est), jamais le flot du porche ni une porte"),
    ('tilleul-terre-plein-no', 112.5, 355.5, _RAISON_TILLEUL + "Angle nord-ouest: au-dessus de la tête de la station de fiacres"),
    ('tilleul-terre-plein-ne', 129.5, 355.5, _RAISON_TILLEUL + "Angle nord-est: son houppier (5,6 m) cache au plus 5 m au nord-est, la colonne de la sortie reste vue"),
    ('tilleul-terre-plein-o', 112.5, 363.5, _RAISON_TILLEUL + "Milieu du côté ouest: au-dessus de l'abreuvoir des fiacres"),
    ('tilleul-terre-plein-e', 129.5, 363.5, _RAISON_TILLEUL + "Milieu du côté est: au nord de l'allée du kiosque, qu'il ne coupe pas; le kiosque est au sud-est, hors de son ombre portée à la caméra"),
    ('tilleul-terre-plein-so', 112.5, 370.5, _RAISON_TILLEUL + "Angle sud-ouest, au débouché de la rue de la Lampisterie: le premier arbre que l'on voit en remontant vers la gare"),
    ('tilleul-terre-plein-se', 129.5, 370.5, _RAISON_TILLEUL + "Angle sud-est, au nord de la rue des Voyageurs"),
]
PASSAGE_9BIS = (48.5, 88)    # x du passage dans la grille du quai 9 bis: tout le bord où la voie longe le quai; la grille reprend où elle s'en écarte (S32)
# La consigne, à la tête du quai 9: adossée à la grille nord (y 306), façade au sud. L'aile des bagages cache à la
# caméra les 8 m de sol qui la bordent au nord; seule la bande y 306 à 308 se voit, jusqu'à x 104 (toit). Le passage (y 309,5 à
# 312,5) reste libre. Le point est devant la malle commune.
CONSIGNE = (102, 309.8)
RAILS_TRAM = [   # (id, nom, points du plan, raison): tracés TRAM coupés à la zone du prototype, hors de la rampe
    ('tram-ceinture', 'voie du tram, Ceinture (A)', [(206, 357), (206, 447.5)],
     "la Ceinture descend la rampe et longe l'arrêt « Gare » (x 206), puis file au sud dans la chaussée du boulevard vers le pont des Tramways; rails noyés dans le pavé"),
    ('tram-rapide', 'voie du tram, Rapide (B)', [(202, 357), (202, 362.6)],
     "la Rapide descend la rampe sur la voie ouest et rebrousse à l'arrêt (voitures à deux postes de conduite): sa voie s'arrête sur un butoir, avant la traversée des piétons"),
] + [('tram-depot' + ('' if k == 0 else '-%d' % (k + 1)), 'voie de la halle %d du dépôt des trams' % (k + 1), voie_de_halle(y),
      "l'aiguillage de la halle %d, au sud de l'arrêt: la voie quitte la Ceinture, tourne et entre droite par le milieu de la "
      "porte cochère; elle file sous la porte (1 m dans la halle), noyée dans le pavé du trottoir" % (k + 1))
     for k, y in enumerate(HALLES_DEPOT_Y)]
NOEUDS_TRAM = {
    'tram-n': ((206, 359), None), 'tram-s': ((206, 446.5), "la voie du tram continue vers le pont des Tramways, hors du prototype"),
}
ARETES_TRAM = [('rampe-pied', 'tram-n', 'route', 'voie du tram dans la chaussée du boulevard'),
               ('tram-n', 'tram-s', 'route', 'voie du tram dans la chaussée du boulevard'),
               ('tram-s', 'bd-s', 'route', 'voie du tram dans la chaussée du boulevard')]
LARGEUR_VOIE_TRAM = 3      # la bande pavée où courent les rails, entre la chaussée et le quai de l'arrêt
# Sol d'un seul tenant (H0j, relevé du tech-artist): une arête peint sa bande de sol par-dessus la parcelle qu'elle
# traverse. Le porche (8 m) est couvert d'un mur à l'autre par l'arête qui le traverse, sans bandes de quai de 2 m
# de part et d'autre (une marche de 12 cm dans la salle des pas perdus); la place, le parvis, le porche et la cour de
# la loge prennent la nature « rue », celle des arêtes qui les traversent: un seul pavage, sans joint en escalier.
# Les rues de la Gare au cordeau: (nom, [rectangles]). Une chaussée va jusqu'à celle qu'elle rejoint, un trottoir d'un mur à l'autre.
TROTTOIRS = [
    ('trottoirs de la rue de la Compagnie', [(0, 320, 96, 14)]),
    ('trottoirs de la rue de la Compagnie (le long de la place)', [(84, 330, 12, 83)]),
    ('trottoirs de la rue de la Lampisterie', [(114, 384, 14, 64)]),
    ("trottoirs de la rue de l'Horloge", [(146, 344, 45, 12)]),
    ('trottoirs de la rue des Voyageurs', [(125, 384, 66, 12)]),
    ('trottoirs de la rue du Buffet', [(176, 353, 12, 63)]),
    ('trottoir ouest du boulevard de la Mirande', [(188, 316, 3, 132)]),
    ('trottoir du dépôt des trams', [(208, 357, 4, 56)]),
    # 2 m entre le bord des rames (x 207,2) et les façades: on ne sort pas d'une boutique sur un rail.
    ('trottoir est du boulevard, au sud de la rue du Terminus', [(208, 427, 2, 21)]),
    ('trottoirs de la rue du Terminus', [(0, 413, 224, 14)]),
    ('trottoirs de la rue des Aiguilleurs', [(42, 334, 12, 114)]),
]
CHAUSSEES = [
    ('chaussée de la rue de la Compagnie', [(0, 323, 93, 8)]),
    ('chaussée de la rue de la Compagnie (le long de la place)', [(87, 331, 6, 85)]),
    ('chaussée de la rue de la Lampisterie', [(117, 384, 8, 64)]),
    ("chaussée de la rue de l'Horloge", [(146, 347, 45, 6)]),
    ('chaussée de la rue des Voyageurs', [(125, 387, 66, 6)]),
    ('chaussée de la rue du Buffet (contre-allée du boulevard)', [(179, 353, 6, 63)]),
    ('chaussée du boulevard de la Mirande', [(191, 316, 17, 132)]),
    ('chaussée de la rue du Terminus', [(0, 416, 224, 8)]),
    ('chaussée de la rue des Aiguilleurs', [(45, 331, 6, 117)]),
    # Le bateau devant chaque porte cochère du dépôt: la bordure s'abaisse, la voie entre de plain-pied; l'îlot s'arrête là où
    # la caisse, qui coupe la courbe sur ses bogies, ne le survole plus (règle des voies).
    ('entrées des halles du dépôt des trams', [(208, 382, 4, 7), (208, 392, 4, 7), (208, 403, 4, 7)]),
    ('porte cochère de la cour de la loge', [(84, 371, 3, 5)]),      # la bordure s'abaisse devant le passage (y 371,5 à 375,5)
]
# Les voies en hauteur (source du plan seulement, pour le tramway): elles prolongent les rails noyés du pied de la rampe
# jusqu'à 50 m après le quai 9, dernier endroit où l'on marche. `pnpm lieu` et `pnpm coherence` en contrôlent les hauteurs.
FIN_VOIES_HAUTES = {'tram-ceinture': 267.6, 'tram-rapide': 264.6}
PILES_VIADUC = [('pile-quai-9', 206.4, 306.0, (108, 301.75, 110, 14.25), "sur le quai 9, au nord du chemin, à côté du banc"),
                ('pile-quai-7-8', 223.7, 290.0, (118, 286.25, 122, 7.5), "au milieu du quai 7-8"),
                ('pile-quai-5-6', 239.35, 276.2, (118, 270.75, 122, 7.5), "au bout du quai 5-6; jamais entre deux voies, un train n'y laisserait que 0,3 m")]


def voies_hautes():
    voies = []
    for ident, nom, x0 in (('tram-ceinture', 'la Ceinture', 206), ('tram-rapide', 'la Rapide', 202)):
        pts = voie_de_rampe(x0, FIN_VOIES_HAUTES[ident], arcs=12)
        voies.append({'id': ident + '-haute', 'suite_de': ident, 'nom': '%s, rampe et viaduc' % nom, 'pts': [_lieu(q) + [round(q[2], 5)] for q in pts],
                      'raison': "monte à 9,5 %% du pied de la rampe à 6 m, tourne à %d m de rayon, puis file à plat jusqu'à être hors de vue" % (RAMPE_CENTRE[0] - x0)})
    return {'tablier': 0.5, 'demi_largeur': 4,
            'voies': voies,
            'piles': [{'id': i, 'x': x, 'y': round(y - LIEU_DY, 2), 'cote': 0.9, 'quai': [q[0], round(q[1] - LIEU_DY, 2), q[2], q[3]], 'raison': t} for i, x, y, q, t in PILES_VIADUC],
            'arches': []}      # aucun passage sous la rampe (plan.md, 4.6); une arche ajoutée ici est contrôlée


REFUGES = [('refuge de la rue du Terminus', [(93, 419, 6, 2)]),
           # Le triangle entre les allées du porche, des guichets et de la rue de l'Horloge: sa bordure tient le tilleul, la fontaine et les bancs hors du pavé des voitures.
           ('îlot du parvis est', [(133, 340, 9, 5)]),
           ('refuge du carrefour de la Lampisterie', [(120, 419, 2, 2)]),     # 3 m de chaussée de chaque côté: une voiture tourne autour
           ("avancée du trottoir ouest, entre le fleuriste et le chapelier", [(117, 392, 1, 4)]),     # 5.8: elle tient le réverbère, entre deux places de quai; à 2 m, le tour A la frôlerait en tournant
           ('avancée du trottoir ouest, devant la lampisterie', [(117, 402, 2, 4)]),     # 5.8: on y attend sur un banc et on traverse à découvert
           ('terre-plein du boulevard de la Mirande', [(197, 316, 3, 48), (197, 364, 4, 52), (197, 424, 4, 24)])]
LARGEUR_ARETES = {('porche-n', 'hall'): 8, ('hall', 'porche-s'): 8, ('loge-passage', 'loge-cour'): 4,
                  ('rampe-pied', 'bd-arret'): 5}      # 5 m: sinon une seule case de terre-plein reste isolée au pied du butoir de la Rapide
NATURE_SOL_D_UN_TENANT = 'rue'
# Cours d'îlot ouvertes par leur porte cochère (cahier 12-densite, section 4): la porte cochère devient un passage
# de 4 m à travers le corps sur la rue (le moteur ne sait pas encore le passage voûté sous un immeuble: le corps est
# coupé, ses deux moitiés gardent leur porte d'immeuble sur la rue), le graphe entre dans la cour.
COURS_OUVERTES = {
    'g-aiguilleurs-e': {
        'nom': 'cour de la loge', 'passage': 4,
        'noeuds': {'loge-passage': ((79.5, 373.5), None), 'loge-cour': ((69, 373.5), None),
                   'loge-cour-n': ((69, 349), "le fond nord de la cour de la loge, sous la remise"),
                   'loge-cour-s': ((69, 400), "le fond sud de la cour de la loge, l'allée des livraisons")},
        'aretes': [('comp-373', 'loge-passage', 'rue', 'porte cochère de la cour de la loge'),
                   ('loge-passage', 'loge-cour', 'rue', 'passage cocher de la cour de la loge'),
                   ('loge-cour', 'loge-cour-n', 'rue', 'cour de la loge'),
                   ('loge-cour', 'loge-cour-s', 'rue', 'cour de la loge')],
        'raison': "la porte cochère de l'îlot des Aiguilleurs est sur la rue de la Compagnie, à 12 m de la place (plan 8 bis): elle mène à une cour habitée, la loge de la concierge à l'entrée (cahier 12-densite, 3.2)",
    },
}

LARGEUR_ARETES |= {k: 1 for k in POSTES_ARETES}      # le pas d'un commerçant, pas une rue: rien ne se repeint
GEN_PREFIXES = ('reverbere-rue-', 'lanterne-quai-9-', 'ville-', 'arc-')
# Ressources du dehors (nature.json): ce qu'on fouille ou ramasse, avec sa fiche (donnees/commun/ressources/).
RESSOURCES = [
    {'id': 'fouille-ballast-heurtoirs', 'nature': 'fouille', 'x': 215.5, 'y': 304.5, 'noeud': 'quai-9-e', 'acte': 1,
     'fiche': 'fouille-ballast',
     'pourquoi': "au bout est du quai 9, au pied des heurtoirs des voies 10 et 11: le ballast déborde sur la dalle et garde ce qui tombe des rames (clou de voie daté, bouton de livrée, jeton de cantine: la fiche du ballast d'Aubrune). Le seul FAIRE du bout du quai, où le plan mesurait le plus grand vide du hall et des quais (39 m)"},
]
REVERBERE_PAS = 27         # m entre deux réverbères d'un même trottoir; l'autre trottoir est décalé d'un demi-pas
RUES_ECLAIREES = {   # rue: côtés éclairés (+1 côté est ou sud de l'axe, -1 côté ouest ou nord), raison
    'compagnie': ((-1, 1), "la rue des employés du siège"),
    'compagnie-s': ((-1,), "le trottoir ouest; à l'est, la place a ses candélabres"),
    'lampisterie': ((-1, 1), "la rue commerçante, la rue témoin"),
    'horloge': ((-1, 1), "le chemin de l'arrêt du tram, la nuit"),
    'voyageurs': ((-1, 1), "de la place à l'arrêt du tram"),
    'buffet': ((-1,), "la contre-allée; le trottoir est porte les tilleuls du boulevard"),
    'boulevard': ((-1,), "trottoir ouest, entre deux tilleuls sur deux (24 m, le pas des arbres); le côté est porte le tram et la rampe"),
    'terminus': ((-1, 1), "la rue du halage"),
    'aiguilleurs': ((-1, 1), "rue de logements"),
}


def _sens_rue(a, b):
    """Normale unitaire d'un segment de rue, tournée vers le sud ou l'est (+1)."""
    dx, dy = b[0] - a[0], b[1] - a[1]
    n = math.hypot(dx, dy)
    nx, ny = -dy / n, dx / n
    if nx < 0 or (nx == 0 and ny < 0):
        nx, ny = -nx, -ny
    return nx, ny


def mobilier_genere(bats, noeuds, arbres, poses):
    """Réverbères des rues en quinconce et lanternes du quai 9 (lieu). `poses`: meubles de l'Atelier (lieu)."""
    out = []
    obstacles = [(b['rect'][0], b['rect'][1] + LIEU_DY, b['rect'][2], b['rect'][3]) for b in bats if b['porte'] is not None]
    portes = [(b['porte'][0], b['porte'][1] + LIEU_DY) for b in bats if b['porte'] is not None]
    pts_noeuds = [(n['x'], n['y'] + LIEU_DY) for n in noeuds.values()]
    occupes = [(a['x'], a['y'] + LIEU_DY) for a in arbres] + [(m_['x'], m_['y'] + LIEU_DY) for m_ in poses]
    lampes = [(m_['x'], m_['y']) for m_ in poses if m_['type'] in ('reverbere', 'candelabre')]     # deux lampadaires côte à côte (S35)
    lampes += [(p[2], p[3]) for p in POSES_DENSITE if p[1] == 'candelabre']      # le réverbère glisse ou s'efface, le candélabre reste
    place = PLACES[0]['rect']
    x0, y0, w0, h0 = LIEU_CADRE

    def libre(p, rue_id):
        if not (x0 + 1 <= p[0] <= x0 + w0 - 1 and y0 + 1 <= p[1] <= y0 + h0 - 1):
            return False
        if any(dans_rect(p, r, -0.5) for r in obstacles) or dans_rect(p, place, -0.5) or dans_rect(p, GARE_PARVIS):
            return False
        if any(d_rue(p, r['pts']) < (r['l'] - 2 * (3 if r['l'] >= 12 else 2)) / 2 + 1.5 for r in RUES_SOL if r['id'] != rue_id):
            return False      # chaussée d'une rue qui croise, et son bord: on n'éclaire pas le milieu d'un carrefour
        if any(dist(p, q) < 3 for q in portes) or any(dist(p, q) < 1.5 for q in pts_noeuds):
            return False
        if any(dist(p, q) < 2 for q in occupes) or any(dist(p, q) < 9 for q in lampes):
            return False
        return not any(d_poly(p, rr[2]) < 2.5 for rr in RAILS_TRAM)

    for r in RUES_SOL:
        if r['id'] not in RUES_ECLAIREES:
            continue
        cotes, raison = RUES_ECLAIREES[r['id']]
        tr = 3 if r['l'] >= 12 else 2
        ch = r['l'] - 2 * tr
        for a, b in zip(r['pts'], r['pts'][1:]):
            lg = dist(a, b)
            ux, uy = (b[0] - a[0]) / lg, (b[1] - a[1]) / lg
            nx, ny = _sens_rue(a, b)
            for cote in cotes:
                pas = 24 if r['id'] == 'boulevard' else REVERBERE_PAS
                s = (16 if r['id'] == 'boulevard' else 8) + (pas / 2 if cote > 0 else 0)
                while s < lg - 2:
                    # au bord du trottoir, contre la bordure: les 2 m du côté des façades restent aux passants
                    p = (a[0] + ux * s + nx * cote * (ch / 2 + 0.5), a[1] + uy * s + ny * cote * (ch / 2 + 0.5))
                    p = (math.floor(p[0]) + 0.5, math.floor(p[1]) + 0.5)
                    trouve = None
                    for decal in (0, 1, -1, 2, -2, 3, -3):     # glisse le long du trottoir jusqu'à une case libre
                        q = (p[0] + ux * decal, p[1] + uy * decal)
                        if libre(q, r['id']):
                            trouve = q
                            break
                    if trouve:
                        occupes.append(trouve)
                        lampes.append(trouve)
                        nom_cote = 'sud' if ny * cote > 0.5 else 'nord' if ny * cote < -0.5 else 'est' if nx * cote > 0 else 'ouest'
                        out.append({'id': 'reverbere-rue-%s-%d-%d' % (r['id'], int(trouve[0]), y_du_nom(trouve[1])),
                                    'type': 'reverbere', 'x': trouve[0], 'y': round(trouve[1] - LIEU_DY, 2), 'rotation': 0,
                                    'pourquoi': "réverbère de la %s, trottoir %s, au bord de la bordure: un tous les %d m, en quinconce avec l'autre trottoir (règle des rues, plan.md 5.4): %s" % (
                                        r['nom'], nom_cote, pas, raison),
                                    'acte': 1})
                    s += pas
    # Quai 9: les poteaux de fonte de la marquise portent une lanterne tous les 20 m, à 3,5 m du bord du hall
    for x in range(110, 220, 20):
        p = (x + 0.5, 312.5)
        if abs(p[0] - 150) < 4 or not libre(p, None):
            continue
        out.append({'id': 'lanterne-quai-9-%d' % x, 'type': 'lanterne-de-quai', 'x': p[0], 'y': round(p[1] - LIEU_DY, 2), 'rotation': 0,
                    'pourquoi': "lanterne du quai 9, sur la file des poteaux de la marquise (tous les 20 m, côté salle des pas perdus): la marquise elle-même attend son modèle (plan.md 5.4); le passage sous les voies (x 150) reste dégagé",
                    'acte': 1})
    return out


# ---------------------------------------------------------------------------
# 12 ter. La densité posée (H0m): « grande, jamais vide » (cahier 12-densite.md, CLAUDE.md du 2026-12-05)
# ---------------------------------------------------------------------------
# Deux sortes de poses, au préfixe « ville- », réécrites à chaque passe comme les réverbères (GEN_PREFIXES):
# 1. Le mobilier des rues, par règle (RUES_DENSITE): sur le trottoir vu par la caméra, c'est-à-dire le trottoir nord
#    d'une rue est-ouest et le trottoir est d'une rue nord-sud, adossé à la face sud ou ouest d'un îlot, vue de face.
#    Jamais contre une face nord ou est: elle cache 0,59 H de la rue derrière elle (relecture B1). Un emplacement tous
#    les PAS_DENSITE m, un cycle de meubles par rue. Une seule file par trottoir, contre la façade, comme les étals et
#    terrasses déjà posés: un meuble d'un mètre laisse 2 m libres le long de la bordure (la foule y passe; une file au
#    bord de la bordure et une autre contre la façade fermaient le trottoir au contrôle de `pnpm lieu`).
# 2. Les compositions uniques (POSES_DENSITE): la place, le parvis, le boulevard, le quai 9 et la cour de la loge, en
#    coordonnées du lieu, chacune avec son pourquoi: une vraie place de gare (fiacres, marchande, colonne, bancs).
# Les cinq briques de la rue (read, listen, feed, wait, browse) attendent leurs fiches de meuble (donnees/commun/
# meubles, hors du plan): la colonne et l'ardoise liront (read), l'abri attendra (wait), le fiacre se nourrira (feed);
# leurs fiches proposées sont dans fiches-rue/ à côté de ce script. La mesure les compte « en attente » (section 13).
PAS_DENSITE = 8
_DENS_POURQUOI = {
    'banc': "banc de la %s, sur le trottoir %s, au bord de la chaussée et tourné vers elle: on regarde passer la rue, on y "
            "joue un air; il laisse 2 m libres derrière lui et ne cache aucune vitrine",
    'colonne-d-affiches': "colonne d'affiches de la %s, sur le trottoir %s au bord de la chaussée, hors des enseignes: programme du cabaret, fêtes, "
                          "avis de la Compagnie, petites annonces (E21); on la lit en passant",
    'caisse-de-legumes': "cagettes de l'épicier du rez-de-chaussée, sorties au bord du trottoir %s de la %s, face à sa porte: on passe entre elles et la vitrine; "
                         "la rue d'habitation a son commerce de coin",
    'fontaine-de-ville': "borne-fontaine de fonte de la %s, sur le trottoir %s contre la façade vue: on s'y rafraîchit, "
                         "une par rue, comme dans une vraie ville",
    'ardoise-de-boutique': "ardoise du café ou de la boutique, posée au bord du trottoir %s de la %s, en travers du regard et non de la vitrine: le plat "
                           "ou l'arrivage du jour",
}
# rue: (côté vu: -1 nord, +1 est; cycle des meubles; décalage du premier emplacement (m); raison de la rue)
RUES_DENSITE = {
    'compagnie': (-1, ['banc', 'colonne-d-affiches', 'ardoise-de-boutique', 'banc', 'fontaine-de-ville', 'caisse-de-legumes'], 10,
                  "la rue des employés du siège, longue de 84 m: elle n'avait que ses réverbères"),
    'compagnie-s': (1, ['banc', 'caisse-de-legumes', 'colonne-d-affiches', 'ardoise-de-boutique'], 6,
                    "le long de la place et au sud: le trottoir est, puis devant l'îlot de la Lampisterie"),
    'horloge': (-1, ['ardoise-de-boutique', 'banc', 'colonne-d-affiches', 'caisse-de-legumes'], 6,
                "devant l'hôtel des Voyageurs, le chemin de l'arrêt"),
    'voyageurs': (-1, ['banc', 'caisse-de-legumes', 'colonne-d-affiches', 'ardoise-de-boutique', 'fontaine-de-ville'], 12,
                  "de la place à l'arrêt, sous la brasserie et ses voisines"),
    'terminus': (-1, ['caisse-de-legumes', 'ardoise-de-boutique', 'banc', 'colonne-d-affiches'], 10,
                 "la traverse de la ville basse, vers le halage"),
    'aiguilleurs': (1, ['banc', 'ardoise-de-boutique', 'colonne-d-affiches', 'caisse-de-legumes', 'banc', 'colonne-d-affiches'], 6,
                    "rue de logements, le long de l'îlot de la loge"),
    'lampisterie': (1, ['banc', 'ardoise-de-boutique', 'colonne-d-affiches', 'caisse-de-legumes'], 26,
                    "la rue commerçante, trottoir est (vu), dans la file des tables du café; le trottoir ouest, caché, garde ses étals"),
}
# Là où aucun corps de bâtiment ne tient derrière le trottoir: ce qu'il y a à la place, et la rotation d'un banc. Les cagettes
# et l'ardoise d'une boutique n'y vont pas (_DENS_BOUTIQUE); l'emplacement reste compté dans le cycle.
_DENS_SANS_MUR = {
    'compagnie': ("posé%s au nord du trottoir, dos au quai 9 bis", 0),
    'compagnie-s': ("au bord de la place, tourné%s vers elle", 1),
}
_DENS_BOUTIQUE = ('caisse-de-legumes', 'ardoise-de-boutique')
# Taille au sol (le long de la rue, en travers) des meubles du cycle, pour la place libre.
_DENS_TAILLE = {'banc': (2, 1), 'fontaine-de-ville': (2, 2)}

_RAISON_PALISSADE = ("affiche de Belair sur la palissade de chantier de la lisière ouest (la ville continue derrière, "
                     "plan 1): une palissade de chantier se couvre d'affiches; tournée vers l'est, donc la caméra, on la lit")
# Compositions uniques (lieu): id sans préfixe, type, x, y, rotation, pourquoi.
# Le commerce à qui est la pose (champ « commerce »): devant sa vitrine elle est à sa place.
COMMERCE_POSES = {'tramways-tarifs': 'tramways', 'tramways-avis': 'tramways'}
POSES_DENSITE = [
    # La place, côté ouest (capture h0j/3-place-ouest-midi: un banc seul sur 30 m de pavés).
    ('fiacre-1', 'fiacre', 108, 359, 2,
     "premier fiacre de la station, en tête de file au pied du poteau de la station, tourné vers le porche (nord): il charge "
     "les voyageurs qui sortent avec leurs malles; son cheval boit à l'abreuvoir voisin"),
    ('fiacre-2', 'fiacre', 108, 366, 2,
     "second fiacre de la file, derrière le premier: une station de gare attend toujours deux ou trois voitures"),
    ('colonne-parvis-o', 'colonne-d-affiches', 102.5, 337.5, 0,
     "colonne d'affiches à l'angle du parvis et de la rue de la Compagnie, sur le chemin de qui sort de l'aile des bagages "
     "(E21): à la sortie d'une gare, la ville s'annonce"),
    ('marchande-1', 'caisse-de-legumes', 100.5, 373.5, 0,
     "cagettes de la marchande des quatre-saisons au débouché de la rue de la Compagnie sur la place: on achète ses "
     "légumes en rentrant du train"),
    ('marchande-2', 'caisse-de-legumes', 101.5, 373.5, 0, "seconde cagette de la marchande des quatre-saisons"),
    ('ardoise-marchande', 'ardoise-de-boutique', 95.5, 373.5, 0,
     "l'ardoise de la marchande des quatre-saisons, au bord du trottoir, à cinq pas de ses cagettes: on lit les prix du jour de la rue"),
    ('fontaine-place-o', 'fontaine-de-ville', 102, 344.5, 0,
     "borne-fontaine de fonte au coin nord-ouest de la place, entre la boîte jaune et la station de fiacres: cochers et "
     "voyageurs s'y débarbouillent; à 2 m du chemin des fiacres: qui s'y arrête n'est pas dans la file"),
    # Le parvis: le kiosque, la colonne de la sortie et les bancs y sont déjà; on ajoute ce qui attend les voyageurs.
    ('colonne-parvis-e', 'colonne-d-affiches', 150.5, 337.5, 0,
     "colonne d'affiches au bout est du parvis, au pied de la tour de l'Horloge, à l'entrée de la rue de l'Horloge: la "
     "première chose que lit qui va prendre le tram"),
    ('departs-guichets', 'panneau-d-affichage', 135.7, 330.5, 0,
     "tableau des départs du jour contre l'aile est, sur le trumeau entre deux baies, à cinq pas de la porte des guichets, tourné vers le parvis (sud): on y "
     "cherche son train avant d'entrer"),
    ('colonne-porche-o', 'colonne-d-affiches', 114.5, 340.5, 0,
     "colonne d'affiches à la sortie du porche, côté ouest: la première chose qu'on lit en arrivant à Hautefonte"),
    # Le boulevard: le terre-plein des tilleuls (trottoir est de la contre-allée, vu de face) et le trottoir est.
    ('fontaine-bd', 'fontaine-de-ville', 187.5, 357.5, 0,
     "borne-fontaine du terre-plein des tilleuls, au débouché de la rue de l'Horloge: on s'y rafraîchit le visage en allant au tram"),
    ('colonne-bd', 'colonne-d-affiches', 187.5, 370.5, 0,
     "colonne d'affiches du terre-plein, face à l'arrêt du tram: on lit le programme en attendant la Ceinture"),
    ('caisse-bd', 'caisse-de-legumes', 189.5, 414.5, 0,
     "cagettes du primeur du coin de la rue du Terminus, sorties sur le terre-plein à côté des seaux du fleuriste"),
    ('abri-arret', 'abri-de-tram', 210, 363.5, 3,
     "l'abri de l'arrêt « Gare », sur le quai du tram, entre le poteau et le banc: on y attend la Ceinture à couvert"),
    ('banc-depot', 'banc', 210.6, 375.6, 3, "banc des conducteurs, un pas devant l'atelier, entre l'établi et la porte, tourné vers les voies: on y attend sa rame, à 3 m du premier rail"),
    ('colonne-bd-s', 'colonne-d-affiches', 190.5, 440.5, 0,
     "colonne d'affiches du terre-plein des tilleuls, au sud de la rue du Terminus, entre deux arbres"),
    ('colonne-depot', 'colonne-d-affiches', 209.5, 412.5, 0,
     "colonne d'affiches au bord de la chaussée, hors du vantail de la troisième halle et du passage piéton, au coin du trottoir est et de la rue du Terminus: le programme du cabaret pour qui descend au halage"),
    # Le quai 9, côté voie (la face nord du bâtiment des voyageurs cache 8 m du quai à la caméra: on pose côté voie).
    ('banc-quai-9-voie-1', 'banc-de-quai', 160, 304.5, 2,
     "banc du quai 9 côté voie, tourné vers elle (nord): on y attend la rame de banlieue en la regardant venir; côté hall, "
     "les bancs sont cachés par le bâtiment"),
    ('banc-quai-9-voie-2', 'banc-de-quai', 196, 304.5, 2, "second banc du quai 9 côté voie, vers le bout est du quai"),
    ('banc-quai-9-voie-0', 'banc-de-quai', 113, 304.5, 2,
     "banc du quai 9 côté voie, à l'ouest du porche: on y attend la rame de 6 h 31 devant la consigne"),
    ('horaires-tete-quai', 'panneau-d-affichage', 109.5, 304.5, 2,
     "tableau des horaires à la tête du quai 9, face à la voie: l'autorail d'Aubrune et la banlieue de l'ouest"),
    ('horaires-quai-9', 'panneau-d-affichage', 172.5, 304.5, 2,
     "tableau des horaires de la banlieue sur le quai 9, côté voie: on y lit l'heure de la rame"),
    # La cour de la loge: un usage (linge, quilles, bois); on y ajoute de quoi s'y poser.
    # La cour de la loge, le jour: chacun y a son coin. L'eau à l'ouest, le jardin à l'est au soleil, le linge au milieu, le bois au nord.
    ('caniveau-cour-loge', 'caniveau', 65.5, 362.5, 0, "la rigole de la pompe: tout ce que la cour laisse tomber y finit, un bouton, une pièce; on y fouille"),
    ('linge-cour-loge-pompe', 'corde-a-linge', 69, 363.5, 0, "la corde de la pompe: le linge s'y égoutte au-dessus de la rigole"),
    ('linge-cour-loge-nord', 'corde-a-linge', 68, 346.5, 0, "la corde du fond nord, celle des draps: il y a de la place et personne n'y passe"),
    ('potager-loge-1', 'caisse-de-legumes', 74.5, 355.5, 3, "le potager en caisses de la cour, contre le mur que le soleil touche l'après-midi: première caisse"),
    ('potager-loge-2', 'caisse-de-legumes', 74.5, 357, 3, "seconde caisse du potager, en rang avec la première"),
    ('potager-loge-arrosoir', 'arrosoir-de-zinc', 74.5, 358.5, 3, "l'arrosoir du potager, au bout de ses caisses, à dix pas de la pompe"),
    ('salades-loge-o', 'caisse-de-legumes', 63.5, 366.5, 1, "les salades du locataire du premier, près de la pompe: il n'a qu'à tendre l'arrosoir"),
    ('salades-loge-passage', 'caisse-de-legumes', 63.5, 372.3, 1, "les herbes de la concierge, en face du passage: elle les coupe en surveillant qui entre"),
    ('cagette-lessive', 'caisse-de-legumes', 63.5, 377.5, 1, "la cagette du marché posée le temps d'étendre, près de l'ardoise de lessive"),
    ('epluchures-loge', 'caisse-de-legumes', 74.5, 395, 3, "la cagette à éplucher, à côté de la table: on y prépare la soupe à plusieurs"),
    ('baquet-cour-loge', 'baquet-de-lessive', 66, 380.5, 0, "le baquet du jour de lessive, à côté de l'ardoise qui dit à qui le tour"),
    ('panier-cour-loge', 'panier-a-linge', 67, 382.5, 0, "le panier de linge, entre le baquet et la corde"),
    ('chevalet-cour-loge', 'chevalet-de-sciage', 66.5, 345, 0, "le chevalet où l'on scie le bois de la remise, à côté du tas"),
    ('banc-cour-loge-s', 'banc', 74.5, 375, 3,
     "banc contre le mur est de la cour (face vue), au sud des sonnettes, à côté du passage et sans fenêtre derrière: les voisins s'y assoient le soir"),
    ('linge-cour-loge-n', 'corde-a-linge', 69, 370.5, 0,
     "seconde corde à linge en travers de la cour, au nord de la première: le jour de lessive, la cour est pavoisée de draps"),
    # La lisière ouest (bande de 6 m entre la palissade de Belair et l'îlot, vue de face): un bout de trottoir où l'on s'arrête.
]

# 3. Seconde passe (H0q, 2026-12-27): le parvis est, le boulevard, la Lampisterie, les rues hors façades, le quai 9.
# Ce qui remplit une chaussée de ville est ce qui s'y arrête: voitures à l'arrêt au bord du trottoir (jamais au milieu de la
# file), et le marché sur le terre-plein central du boulevard. Rien n'est posé contre une façade nord ou est (cachée).
_VOITURE = "voiture à l'arrêt au bord du trottoir %s, dans le sens de la rue: %s; il reste %s de chaussée libre"
POSES_DENSITE += [
    # Le parvis, moitié est: l'îlot entre les trois allées (porche, guichets, rue de l'Horloge), qui restent libres.
    ('fontaine-parvis-e', 'fontaine-de-ville', 137, 343, 0,
     "borne-fontaine du parvis est, dans le triangle que laissent libre les allées du porche, des guichets et de la rue de "
     "l'Horloge: on s'y débarbouille avant le train"),
    ('pigeons-parvis-e', 'poste-a-pigeons', 137, 340.5, 0,
     "pigeons du parvis, au pied de la borne-fontaine: l'eau et les miettes des voyageurs; on leur émiette du pain, on marche au travers"),
    # La dépose: une file de voitures le long du parvis, tête à l'ouest vers la sortie du porche, et l'allée de 3 m entre
    # elle et la marquise des guichets, où les porteurs posent les bagages. Le milieu (x 136 à 144) reste ouvert: c'est par là
    # qu'on va des guichets à la place.
    ('voiture-parvis-1', 'fiacre', 133, 336.5, 3,
     "première voiture de la dépose du parvis, tête à l'ouest: elle charge qui arrive par le train. On y vient par la rue de l'Horloge, entre les deux colonnes du pied de la tour, et l'on en sort par la rue de la Compagnie; aucun tour de la circulation n'y passe, elle attend sur place"),
    ('voiture-hotel', 'fiacre', 147, 336.5, 3,
     "la voiture de l'hôtel des Voyageurs, seconde de la file, à droite de la marquise des guichets: elle attend ses clients et leurs malles; elle est entrée par la rue de l'Horloge et suivra la première vers l'ouest"),
    ('candelabre-parvis-1', 'candelabre', 137, 335.5, 0,
     "candélabre à trois lanternes de la dépose, à gauche du passage des guichets: il éclaire les marchepieds la nuit"),
    ('candelabre-parvis-2', 'candelabre', 143.5, 335.5, 0, "second candélabre, à droite du passage des guichets, symétrique du premier"),
    ('porteur-caisse-1', 'caisse', 134.5, 333.5, 0, "bagages lourds posés par les porteurs le long de la dépose, à hauteur de la première voiture"),
    ('porteur-caisse-2', 'caisse', 135.5, 333.5, 0, "seconde caisse de bagages des porteurs"),
    ('porteur-sacs', 'sacs-de-farine', 135.5, 334.5, 0, "sacs postaux à charger, avec les bagages des porteurs"),
    ('porteur-caisse-3', 'caisse', 146.5, 333.5, 0, "caisses d'un représentant, à hauteur de la voiture de l'hôtel qui va les charger"),
    ('porteur-tonnelet', 'tonnelet', 147.5, 333.5, 0, "tonnelet d'échantillons du même représentant (en vins)"),
    ('gateaux-parvis', 'etal-de-tourtes', 129.5, 332.5, 0,
     "l'étal de Paulette, la marchande de tourtes, de 11 h à 18 h 15, à droite du porche et hors du flot; elle se tient derrière, côté gare"),
    ('gateaux-cagette', 'caisse-de-legumes', 130.5, 332.5, 0, "les pommes de la marchande du parvis, à côté de son étal"),
    ('gateaux-ardoise', 'ardoise-de-boutique', 131.5, 332.5, 0, "l'ardoise de la marchande du parvis: la part de tourte et la pomme"),
    ('grille-tilleul-parvis', 'grille-d-arbre', 139.5, 341, 0, "grille de fonte au pied du tilleul du parvis: on marche dessus"),
    ('banc-parvis-tilleul', 'banc-de-ville', 140.5, 342.5, 2,
     "banc à l'ombre du tilleul du parvis, tourné vers la gare (nord): les portes des guichets, l'horloge, ceux qui sortent avec leurs malles et les deux voitures de la dépose; l'autre banc de l'îlot regarde la fontaine"),
    ('banc-parvis-fontaine', 'banc-de-ville', 134.5, 343, 1,
     "banc du parvis est, tourné vers la borne-fontaine (est): on y attend quelqu'un qui descend du train, à l'écart du flot"),
    ('departs-porche', 'panneau-d-affichage', 113.83, 330.5, 0,
     "tableau des départs du jour contre l'aile ouest, sur le trumeau à gauche du porche, hors du flot: on y vérifie son quai avant d'entrer"),
    ('direction-porche', 'poteau-indicateur', 133.5, 341.5, 0,
     "poteau à trois flèches au coin de l'îlot du parvis, à l'abri de sa bordure: le tram (est), la place (sud), la rue de la Lampisterie (sud); qui sort du porche vers la droite passe devant, et l'îlot l'empêche d'être planté seul au milieu du flot"),
    # La place: les meubles à actions à côté de ce qu'ils servent (le reste de la place ne bouge pas).
    ('etal-marchande', 'etal-des-quatre-saisons', 104, 373.5, 0,
     "l'étal de la marchande des quatre-saisons, au bout de ses cagettes et de son ardoise: on regarde ce qu'elle a du jour (E40)"),
    ('tablette-kiosque', 'guichet-d-accueil', 136, 370.5, 0,
     "la tablette du guichet, collée au mur sud du kiosque: Nanou se tient au bout, le client devant (sud), vus de face par la caméra"),
    # La consigne, d'ouest en est: le chariot, l'enseigne, les casiers et le comptoir de l'agent, la malle commune, avec
    # les bagages enregistrés et la balance derrière; en face, le banc, les tarifs et le candélabre.
    ('consigne-tarifs', 'panneau-d-affichage', 96.5, 313.5, 0, "tarifs et règlement de la consigne, entre le banc et le candélabre, en face du comptoir: on les lit en attendant"),
    ('consigne-enseigne', 'enseigne-de-consigne', 97.5, 309, 0, "l'enseigne de la consigne, au bord du passage: le voyageur chargé la voit en sortant du quai 9 bis comme du quai 9"),
    ('consigne-chariot', 'chariot-a-bagages', 94.5, 309.5, 0, "le chariot de la consigne, rangé contre la grille au bout du quai 9 bis, chargé: il attend le prochain train, hors du passage"),
    ('consigne-casier-1', 'armoire', 97.5, 306.5, 0, "casier de la consigne, dos à la grille nord, derrière le comptoir: les valises qu'on garde sous clé"),
    ('consigne-casier-2', 'armoire', 98.5, 306.5, 0, "second casier de la consigne, contre le premier"),
    ('consigne-comptoir', 'guichet-d-accueil', 100, 308.5, 0, "comptoir de la consigne, tourné vers le passage (sud); l'agent se tient derrière, entre lui et les casiers"),
    ('coffre-consigne', 'coffre', 102, 308.5, 0,
     "la malle commune, à droite du comptoir, à portée depuis le passage: le coffre des deux joueurs, sur le chemin de tous les trains"),
    ('consigne-balance', 'bascule-de-meunier', 103.5, 306.5, 0, "balance à bagages: on pèse sa valise avant de la laisser (E27: trois valises et demie)"),
    ('consigne-bagage-1', 'caisse', 100.5, 306.5, 0, "caisse enregistrée, contre la grille, derrière le comptoir, à côté des casiers"),
    ('consigne-bagage-2', 'caisse', 101.5, 306.5, 0, "seconde caisse enregistrée, contre la première"),
    ('consigne-bagage-3', 'sacs-de-farine', 102.5, 306.5, 0, "sacs de voyage entre les caisses et la balance, à reprendre avant la rame"),
    ('consigne-candelabre', 'candelabre', 97.5, 313.5, 0, "candélabre de la consigne, de l'autre côté du passage, au coin de l'aile des bagages: elle ouvre avant la rame de 6 h 31 et ferme après la dernière"),
    ('consigne-banc', 'banc-de-ville', 95, 313.5, 2, "banc au bout du quai 9 bis, tourné vers la consigne et la voie (nord): on y attend que l'agent retrouve sa valise"),
    ('manchette-kiosque', 'manchette-du-kiosque', 139.5, 370.5, 0,
     "la manchette du jour, tournée vers le passant (sud), au coin sud-est du kiosque de Nanou, à côté du guichet: on la lit en achetant son journal (E24)"),
    ('pigeons-place', 'poste-a-pigeons', 117, 366.5, 0,
     "pigeons de la place, au pied de la borne-fontaine du terre-plein, là où l'eau goutte: on leur émiette du pain (E34)"),
    ('ardoise-terrasse', 'ardoise-de-boutique', 137.5, 361.5, 3,
     "ardoise de la terrasse de la brasserie, devant ses jardinières, tournée vers la place (ouest): le plat du jour; elle rentre avec les chaises, à 23 h"),
    ('avis-objets-trouves', 'panneau-d-affichage', 155.5, 334.5, 3,
     "avis des objets trouvés contre la face ouest de la tour de l'Horloge (vue): le guichet est derrière, sur le quai 9"),
    ('direction-place-so', 'poteau-indicateur', 117.5, 377.5, 0,
     "poteau de direction au bas de la place, avant la façade qui cache la suite: rue de la Compagnie à gauche, Lampisterie tout droit"),
    ('plan-place', 'panneau-d-affichage', 117.5, 350.5, 0,
     "plan de la place et des tramways, au nord-ouest du terre-plein, à 3 m de l'axe du porche (son allée reste libre): on le lit en s'écartant du flot"),
    ('direction-lampisterie', 'poteau-indicateur', 129.5, 378.5, 0,
     "poteau de direction à l'angle sud-est de la place, où l'on choisit entre la rue de la Lampisterie et la rue des Voyageurs"),
    # Le boulevard, au nord: une impasse contre la rampe, donc une station: les voitures y tournent et y attendent.
    ('fiacre-bd-n1', 'fiacre', 196, 327, 0,
     "station de l'hôtel, au fond de l'impasse du boulevard, le long du trottoir de la rampe: première voiture, tournée vers "
     "la sortie (sud)"),
    ('fiacre-bd-n2', 'fiacre', 196, 342, 0,
     "seconde voiture de la station de l'hôtel, en tête de file, tournée vers la sortie (sud)"),
    ('abreuvoir-bd-n', 'abreuvoir-de-pierre', 199.5, 336.5, 3,
     "abreuvoir de la station, contre le mur de la rampe, entre deux baies, entre les deux voitures: les chevaux qui attendent y boivent"),
    ('avis-rampe', 'panneau-d-affichage', 199.5, 346.75, 3,
     "avis de la Compagnie des tramways contre le mur de la rampe, entre deux baies: défense de monter à pied, prochain départ à l'arrêt « Gare »"),
    ('colonne-bd-n', 'colonne-d-affiches', 188.5, 346, 0,
     "colonne d'affiches au bord du trottoir ouest, au coin de la rue de l'Horloge: elle annonce le cabaret à qui débouche sur le boulevard"),
    # Le terre-plein central (x 197 à 201, 4 m, à bordure: BD_AXE): le marché au nord, le repos au milieu, le chantier au sud,
    # une rangée de tilleuls d'un bout à l'autre (ARBRES_TERRE_PLEIN). Les traversées et la rue du Terminus le coupent.
    ('marche-candelabre-n', 'candelabre', 200.5, 382.5, 0, "candélabre du terre-plein, entre la place du maraîcher et celle du poissonnier: il porte le marché du terre-plein et l'éclaire l'hiver"),
    ('marche-cagette-1', 'caisse-de-legumes', 199.5, 373.5, 0, "marché du terre-plein du boulevard, première place: les choux du maraîcher de la plaine"),
    ('marche-etal-1', 'etal-du-marche', 199.5, 375, 3,
     "marché du terre-plein, étal du maraîcher sur le terre-plein, tourné vers le trottoir des tilleuls (ouest): il s'y tient de 7 h à 13 h, on choisit en allant au tram"),
    ('marche-cagette-2', 'caisse-de-legumes', 199.5, 376.5, 0, "marché du terre-plein: les cagettes du maraîcher, de l'autre côté de son étal"),
    ('marche-cagette-5', 'caisse-de-legumes', 200.5, 373.5, 0, "marché du terre-plein: la réserve du maraîcher, derrière son étal"),
    ('marche-sacs-1', 'sacs-de-farine', 200.5, 372.5, 0, "marché du terre-plein: les sacs de pommes de terre du maraîcher, au bout de sa réserve: il a la place de se tenir derrière son étal"),
    ('marche-ardoise-1', 'ardoise-de-boutique', 198.5, 373.5, 3, "ardoise du maraîcher: les prix du matin, tournée vers les tilleuls"),
    ('marche-tonneau', 'tonneau', 199.5, 382.5, 0, "marché du terre-plein, deuxième place: le tonneau de harengs du poissonnier, entre les deux étals"),
    ('marche-caisse', 'caisse', 199.5, 383.5, 0, "marché du terre-plein: les caisses vides du poissonnier, à côté de son tonneau"),
    ('marche-ardoise-2', 'ardoise-de-boutique', 198.5, 383.5, 3, "ardoise du poissonnier: l'arrivage du halage, tournée vers les tilleuls"),
    ('marche-cagette-3', 'caisse-de-legumes', 199.5, 384.5, 0, "marché du terre-plein, troisième place: les pommes d'Aubrune, venues par l'autorail"),
    ('marche-etal-2', 'etal-du-marche', 199.5, 386, 3, "marché du terre-plein, seconde charrette du même maraîcher, tournée vers les tilleuls: il y passe à 13 h, quand l'ombre a tourné"),
    ('marche-cagette-4', 'caisse-de-legumes', 199.5, 387.5, 0, "marché du terre-plein: les cagettes du fruitier"),
    ('marche-cagette-6', 'caisse-de-legumes', 200.5, 387.5, 0, "marché du terre-plein: la réserve de la seconde charrette, à côté de qui la tient"),
    ('marche-pigeons', 'poste-a-pigeons', 199, 390, 0, "pigeons du marché: ils nettoient ce qui tombe des étals; on leur émiette du pain"),
    ('marche-candelabre-s', 'candelabre', 199.5, 392.5, 0, "candélabre du terre-plein, au nord de la traversée du dépôt: il borne le marché au sud"),
    ('station-candelabre-n', 'candelabre', 199.5, 399.5, 0, "candélabre de tête de la station de voitures, au sud de la traversée du dépôt"),
    ('station-voiture', 'fiacre', 196, 405, 0, "voiture de la station du boulevard, le long du terre-plein, tournée vers la rue du Terminus (sud): on la prend en descendant du tram"),
    ('station-fontaine', 'fontaine-de-ville', 199, 410, 0, "borne-fontaine du terre-plein, à hauteur du cheval de tête: cochers et passants s'y débarbouillent"),
    ('station-candelabre-s', 'candelabre', 199.5, 413.5, 0, "candélabre du terre-plein, au bord de la rue du Terminus: il borne la station et éclaire le carrefour"),
    ('musicien-pupitre', 'pupitre', 190.5, 407.5, 1, "pupitre dans la file des tilleuls et des réverbères (le trottoir reste libre), tourné vers la station (est), près des tables du Buffet: on y joue son air pour les consommateurs"),
    ('sud-candelabre', 'candelabre', 199.5, 428.5, 0, "candélabre du terre-plein, au sud de la rue du Terminus"),
    ('sud-voiture', 'fiacre', 196, 437, 2, "voiture du chantier Belair, le long du terre-plein, tournée vers la ville (nord): elle a livré les sacs et attend de repartir"),
    ('station-banc-1', 'banc-de-ville', 199.5, 401.5, 3, "banc du terre-plein, tourné vers les tilleuls (ouest), au bout de la traversée du dépôt: on y attend sa voiture"),
    ('station-banc-2', 'banc-de-ville', 199.5, 407, 3, "second banc du terre-plein, entre la grille du tilleul et la borne-fontaine, tourné vers la station (ouest)"),
    ('sud-banc', 'banc-de-ville', 199.5, 431, 3, "banc du terre-plein sud, tourné vers les tilleuls (ouest)"),
    ('sud-sacs-1', 'sacs-de-farine', 199.5, 439.5, 0, "sacs de plâtre du chantier Belair, déchargés au bout du boulevard barré par la palissade"),
    ('sud-sacs-2', 'sacs-de-farine', 200.5, 439.5, 0, "seconde pile de sacs de plâtre du chantier"),
    ('sud-caisse-1', 'caisse', 199.5, 441, 0, "caisse d'outils du chantier Belair"),
    ('sud-tonneau', 'tonneau', 200.5, 441, 0, "tonneau d'eau du chantier: on y gâche le plâtre"),
    ('sud-avis', 'panneau-d-affichage', 200, 443, 0, "avis de Belair devant la palissade du bout du boulevard, tourné vers la caméra: le boulevard sera prolongé"),
    # La contre-allée du Buffet: seule sa rive est se voit (4 m sur 12), c'est là qu'on s'arrête.
    ('voiture-buffet-1', 'fiacre', 184, 362, 2, _VOITURE % ('est de la contre-allée', "un client du Buffet, sur la rive que la caméra voit", '4 m')),
    ('voiture-buffet-2', 'fiacre', 184, 378, 2, _VOITURE % ('est de la contre-allée', "la voiture d'un voyageur qui dîne au Buffet", '4 m')),
    ('voiture-buffet-3', 'fiacre', 184, 402, 0, _VOITURE % ('est de la contre-allée', "la livraison du café du Buffet, devant ses tables", '4 m')),
    # Devant le dépôt: ce qui sert aux voitures, entre deux portes, jamais devant une voie.
    ('depot-service', 'panneau-d-affichage', 211.5, 381.65, 3, "tableau de service du dépôt, sur le trumeau entre l'atelier et la première halle: les conducteurs y lisent leur voiture"),
    ('depot-etabli', 'etabli-de-depot', 211.5, 373.36, 3,
     "établi de l'atelier sorti contre sa façade, au jour, entre deux baies et tout près de la porte: on y redresse une perche ou un frein sans faire rentrer la voiture"),
    ('depot-bidon', 'bidon-d-huile', 211.5, 382.7, 0, "bidon d'huile des essieux et des aiguilles, entre la porte de l'atelier et le tableau de service: on y remplit la burette avant la tournée"),
    ('depot-cales', 'cales-de-roue', 211.5, 390.5, 3, "cales de roue à côté de la porte de la première halle: on les glisse sous la voiture qui attend devant"),
    ('depot-traverses', 'pile-de-traverses', 200, 446, 1, "traverses neuves au bout du terre-plein, contre la palissade, à côté du portail du tram: la ligne se prolonge derrière, on les y porte par petits bouts; personne ne traverse là"),
    ('butoir-rapide', 'butoir-de-voie', 202, 363, 0,
     "butoir au bout de la voie de la Rapide, qui rebrousse au pied de la rampe: il arrête la voiture avant la traversée des piétons"),
    ('depot-commande', 'leviers-d-aiguillage', 210.6, 392, 3,
     "bâti de leviers du dépôt, entre deux halles, un pas devant le mur pour laisser leur jour aux baies, face à la voie (ouest): l'aiguilleur y envoie chaque soir les rames dans la halle 1; les deux autres leviers ne bougent que pour la rame de secours (halle 2) et la doyenne (halle 3)"),
    ('depot-lanterne-1', 'lanterne-de-porte', 211.5, 383.5, 3, "lanterne de la porte de la halle 1 du dépôt, au nord de la porte, hors du battant et du passage des rames: les dernières voitures rentrent après 22 h"),
    ('depot-lanterne-2', 'lanterne-de-porte', 211.5, 399.5, 3, "lanterne de la porte de la halle 2 du dépôt, à droite en entrant: on y lave la rame de secours la nuit"),
    ('depot-lanterne-3', 'lanterne-de-porte', 211.5, 410, 3, "lanterne de la porte de la halle 3 du dépôt, à droite en entrant: on y répare la doyenne à toute heure"),
    # La maison des Tramways (la ruelle entre elle et l'atelier est cachée par l'atelier: rien n'y est posé).
    ('tramways-tarifs', 'panneau-d-affichage', 211.5, 341.4, 3, "tarifs et carnets de tickets, devant le guichet, à côté de la porte de la maison des Tramways (façade ouest, vue)"),
    ('tramways-banc', 'banc', 209.5, 349, 3, "banc au bord du trottoir de la maison des Tramways, hors des vitrines: on y attend l'ouverture du guichet"),
    ('tramways-plan', 'poteau-indicateur', 209.5, 331, 3, "plan des lignes A et B au bord du trottoir, hors des vitrines, face à la façade ouest de la maison des Tramways"),
    ('tramways-avis', 'panneau-d-affichage', 211.5, 347.6, 3, "avis d'embauche des Tramways, devant leur guichet, de l'autre côté de la porte: on demande des receveurs"),
    # La Lampisterie: la chaussée vue (rive est) et le bout de la rue.
    ('voiture-lamp-2', 'fiacre', 124, 401, 2, _VOITURE % ('est de la rue de la Lampisterie', "un client du café, devant ses tables", '6 m')),
    ('voiture-lamp-3', 'fiacre', 124, 438, 0, _VOITURE % ('est de la rue de la Lampisterie', "on emménage à la Cité, dont la porte est à deux pas", '6 m')),
    ('chantier-lamp-sacs', 'sacs-de-farine', 120.5, 445.5, 0, "sacs de plâtre du chantier Belair, au bout de la rue barrée par la palissade"),
    ('chantier-lamp-avis', 'panneau-d-affichage', 121.5, 444.5, 0, "avis de Belair au bout de la rue de la Lampisterie, tourné vers la caméra: ici s'élèvera un immeuble moderne"),
    ('chantier-lamp-caisse', 'caisse', 122.5, 445.5, 0, "caisse d'outils du chantier Belair, à côté des sacs"),
    # Rues secondaires: les voitures à l'arrêt sur la rive vue, à mi-chemin des meubles du trottoir.
    ('voiture-compagnie-1', 'fiacre', 11, 324.5, 3, _VOITURE % ('nord de la rue de la Compagnie', "la voiture d'un ingénieur du siège", '6 m')),
    ('voiture-compagnie-2', 'fiacre', 29, 324.5, 3, _VOITURE % ('nord de la rue de la Compagnie', "elle attend un visiteur du guichet des badges", '6 m')),
    ('voiture-compagnie-3', 'fiacre', 60, 324.5, 3, _VOITURE % ('nord de la rue de la Compagnie', "elle repart vers la gare", '6 m')),
    ('voiture-compagnie-4', 'fiacre', 77, 324.5, 3, _VOITURE % ('nord de la rue de la Compagnie', "elle livre les bagages de l'aile ouest", '6 m')),
    ('avis-palissade-compagnie', 'panneau-d-affichage', 7, 331.5, 1, "permis de bâtir de Belair au bout ouest de la rue de la Compagnie, devant la palissade et hors de la vitrine du coin, tourné vers la rue (est)"),
    ('voiture-compagnie-s-1', 'fiacre', 92, 338, 0, _VOITURE % ('est de la rue de la Compagnie', "un voyageur de l'aile des bagages y charge sa malle", '4 m')),
    ('voiture-compagnie-s-2', 'fiacre', 92, 402, 0, _VOITURE % ('est de la rue de la Compagnie', "elle livre l'arrière-boutique de la Lampisterie", '4 m')),
    ('voiture-aiguilleurs-1', 'fiacre', 50, 348, 2, _VOITURE % ('est de la rue des Aiguilleurs', "le café des Employés reçoit sa livraison", '4 m')),
    ('voiture-aiguilleurs-2', 'fiacre', 50, 364, 2, _VOITURE % ('est de la rue des Aiguilleurs', "le médecin est chez un locataire", '4 m')),
    ('voiture-aiguilleurs-3', 'fiacre', 50, 392, 2, _VOITURE % ('est de la rue des Aiguilleurs', "elle prend les chaises du rempailleur", '4 m')),
    ('voiture-aiguilleurs-4', 'fiacre', 50, 435, 0, _VOITURE % ('est de la rue des Aiguilleurs', "le charbonnier fait sa tournée", '4 m')),
    ('voiture-voyageurs-1', 'fiacre', 142, 388, 1, _VOITURE % ('nord de la rue des Voyageurs', "elle dépose des clients à la brasserie", '4 m')),
    ('voiture-voyageurs-2', 'fiacre', 159, 388, 1, _VOITURE % ('nord de la rue des Voyageurs', "elle livre la cuisine de la brasserie", '4 m')),
    ('voiture-terminus-1', 'fiacre', 65, 417.2, 3, _VOITURE % ('nord de la rue du Terminus', "elle livre la farine de la boulangerie", '6 m')),
    ('voiture-terminus-4', 'fiacre', 172, 417.2, 3, _VOITURE % ('nord de la rue du Terminus', "elle va prendre la file de la station, au coin", '6 m')),
    ('terminus-journaux', 'presentoir-a-journaux', 173, 415.5, 0, "les journaux du café, sur leur table au bord de la chaussée, face à sa devanture: on les lit debout entre la Cité et le tram", 'boutiques-ouvertes'),
    ('voiture-terminus-2', 'fiacre', 214, 417.2, 3, _VOITURE % ('nord de la rue du Terminus', "elle remonte du halage", '6 m')),
    # Le quai 9, côté voie (la caméra ne voit que ses 6 premiers mètres).
    ('banc-quai-9-voie-3', 'banc-de-quai', 137.5, 304.5, 2, "banc de quai côté voie, tourné vers elle, à l'est du porche: on y attend la rame de banlieue (E38)"),
    ('buvette-quai-9', 'buvette-de-quai', 143, 304.5, 0, "comptoir roulant de Raoul, entre deux bancs, là où l'on attend la rame: thé et sandwich aux pointes (E16); il se tient côté voie, le client côté gare"),
    ('cagette-buvette', 'caisse-de-legumes', 144.5, 304.5, 0, "la réserve de la buvette roulante du quai"),
    ('ardoise-buvette', 'ardoise-de-boutique', 145.5, 304.5, 0, "l'ardoise de la buvette du quai: le café et la part de tourte"),
    ('banc-quai-9-voie-4', 'banc-de-quai', 183, 304.5, 2, "banc de quai côté voie, entre les horaires et le bout est du quai: on y attend la rame de banlieue (E38)"),
    ('banc-quai-9-voie-5', 'banc-de-quai', 208, 304.5, 2, "dernier banc de quai, sous le viaduc du tram: on y attend la rame à l'abri de la pluie"),
    ('pigeons-quai-9', 'poste-a-pigeons', 212, 305.5, 0, "pigeons du quai 9, sous le viaduc du tram: à l'abri de la pluie, ils y nichent (E34)"),
    ('avis-bout-quai', 'panneau-d-affichage', 215.5, 314.5, 0, "avis au bout du quai 9, hors du passage des voyageurs: les voies 10 et 11 partent de l'autre quai, on ne traverse pas"),
    # La cour de la loge: ce que les voisins y laissent, contre le mur vu (ouest du corps est).
    ('cagettes-cour-loge', 'caisse-de-legumes', 74.5, 360, 0, "cagettes de la concierge contre le mur est de la cour (face vue), près de la pompe: elle trie ses légumes à l'eau"),
    ('semis-cour-loge', 'caisse-de-legumes', 67, 356.5, 0, "cagette de semis de la concierge, dans le carré de cour qui prend le soleil, à trois pas de la pompe"),
    ('ardoise-lessive', 'ardoise-de-boutique', 67.5, 378.5, 0, "ardoise du tour de lessive, entre les deux cordes à linge: chaque locataire y a son jour"),
    ('banc-quilles', 'banc', 68, 402.5, 0, "banc des joueurs de quilles, au fond sud de la cour: on y attend son tour en comptant les points"),
    ('avis-remise', 'panneau-d-affichage', 74.5, 346.2, 3, "avis de la remise à vélos, au fond nord de la cour, contre le mur est (face vue), entre deux fenêtres: chacun range le sien"),
    ('table-cour-loge', 'table-a-manger', 69, 392.5, 0, "la table des voisins, au milieu de la cour, entre le linge et le jeu de quilles: on y dîne l'été"),
    ('chaise-cour-loge-n1', 'chaise', 68.5, 391.5, 0, "chaise de la table des voisins, côté nord"),
    ('chaise-cour-loge-n2', 'chaise', 69.5, 391.5, 0, "chaise de la table des voisins, côté nord"),
    ('chaise-cour-loge-s1', 'chaise', 68.5, 393.5, 2, "chaise de la table des voisins, côté sud"),
    ('chaise-cour-loge-s2', 'chaise', 69.5, 393.5, 2, "chaise de la table des voisins, côté sud"),
]
# L'étal des quatre-saisons (brique browse) montre la vitrine d'un commerce du lieu: sans sa fiche dans
# donnees-src/lieux/hautefonte/commerces/, le chargeur du jeu refuse le lieu entier; une table tiendrait alors sa place.
POSES_DENSITE += [
    # L'arrêt et le milieu de la place, la nuit (S17): quatre lampes, jamais plus de deux dans le même cadre que celles déjà là.
    ('arret-lanterne', 'lanterne-de-quai', 210.5, 361.5, 0, "lanterne contre l'abri de l'arrêt, au nord: à 22 h 30 la Ceinture roule encore, on voit qui attend"),
    ('arret-candelabre', 'candelabre', 210.5, 373.5, 0, "candélabre au bout sud du quai de l'arrêt: il éclaire aussi le passage piéton et le nez du quai"),
    ('terre-plein-candelabre-n', 'candelabre', 117.5, 355.5, 0, "candélabre du terre-plein, au bord de l'allée du porche, côté nord: on traverse la place la nuit sans passer par le noir"),
    ('terre-plein-candelabre-s', 'candelabre', 124.5, 370.5, 0, "candélabre du terre-plein, de l'autre côté de l'allée, au sud: en quinconce avec celui du nord"),
    # Le quai 9 (cadre 125; 309): ce qui descend du fourgon et ce qui y monte.
    ('quai-9-horloge', 'horloge-sur-pied', 125.5, 306.5, 0, "horloge à quatre cadrans du quai 9, face au débouché du porche: le premier regard de qui va prendre son train, à 2 m de la grille, hors du flot (y 307,5 à 311)"),
    ('quai-9-chariot-1', 'chariot-a-bagages', 120, 305.5, 0, "chariot des messageries, au bord du quai, à hauteur du fourgon: on le charge entre deux rames"),
    ('quai-9-malle-1', 'caisse', 118.5, 305.5, 0, "caisse à descendre du chariot: la primeur d'Aubrune pour les Halles"),
    ('quai-9-malle-2', 'caisse', 118.5, 306.5, 0, "seconde caisse des messageries, contre la première"),
    ('quai-9-sacs', 'sacs-de-farine', 121.5, 306.5, 0, "sacs du moulin, posés au pied du chariot, prêts à monter"),
    ('quai-9-chariot-2', 'chariot-a-bagages', 132, 305.5, 0, "chariot vide rangé au bord du quai, à l'est de l'horloge: les porteurs le prennent à l'arrivée d'une rame"),
    ('quai-9-malle-3', 'caisse', 130.5, 305.5, 0, "caisse en souffrance, à côté du chariot: elle attend son bordereau"),
    ('quai-9-tonnelet', 'tonnelet', 130.5, 306.5, 0, "tonnelet de la buvette du quai, à côté de la caisse en souffrance"),
    # Le parvis ouest (cadre 104; 338): les bagages arrivent en voiture et vont à la consigne, au nord-ouest.
    ('voiture-parvis-o', 'fiacre', 106, 341.5, 3, "voiture qui décharge pour la consigne, entre l'allée du siège et celle de la boîte jaune, qu'elle laisse libres; tête à l'ouest, vers la rue de la Compagnie"),
    ('parvis-o-chariot', 'chariot-a-bagages', 107, 338.5, 0, "chariot du porteur, contre la voiture qui décharge: il ira à la consigne, à 25 m"),
    ('parvis-o-malle-1', 'caisse', 105.5, 338.5, 0, "malle descendue de la voiture, au pied du chariot"),
    ('parvis-o-malle-2', 'caisse', 105.5, 337.5, 0, "seconde malle descendue de la voiture"),
    ('parvis-o-sacs', 'sacs-de-farine', 108.5, 338.5, 0, "ballots du voyageur, de l'autre côté du chariot"),
    # Rue du Terminus, au débouché de la rue de la Compagnie (cadre 90; 420): le refuge et sa colonne.
    ('terminus-refuge-colonne', 'colonne-d-affiches', 97.5, 420, 0, "colonne du refuge, au milieu de la rue du Terminus: elle se lit des deux trottoirs et annonce le carrefour aux voitures"),
    ('terminus-refuge-candelabre', 'candelabre', 98.5, 420, 0, "candélabre au bout du refuge, hors des bandes du passage: les cochers voient le refuge la nuit"),
    ('voiture-terminus-3', 'fiacre', 106, 422.8, 1, "voiture au bord du trottoir sud de la rue du Terminus, tête à l'est, vers le boulevard: elle passe au sud du refuge; il reste 5,8 m de chaussée libre"),
    # Carrefour de la Lampisterie (cadre 121; 411): la livraison du matin.
    # Rue des Aiguilleurs (cadre 48; 398): le rempailleur a son travail autour de lui, le livreur est en face.
    ('rempailleur-paille', 'tas-de-buches', 51.5, 402.5, 3, "bois de rempailleur: barreaux et pieds de rechange, au bord de la chaussée, à côté de son feu, hors des vitrines et de la porte"),
    ('voiture-aiguilleurs-5', 'fiacre', 46, 402, 2, "voiture du livreur, au bord du trottoir ouest, tête au nord; elle est à 7 m de celle d'en face, on passe entre les deux"),
    ('aiguilleurs-livraison-1', 'tonneau', 44.5, 399.5, 0, "tonneau de vin que les locataires de l'îlot ouest se partagent, à côté de la voiture qui l'a apporté"),
    ('aiguilleurs-livraison-2', 'caisse', 44.5, 400.5, 0, "caisse de la même livraison"),
    # Devant le dépôt (cadre 208; 388): les pièces d'une voiture en réparation.
    ('depot-caisse-2', 'caisse', 211.5, 389.7, 0, "caisse de balais de cuivre, à côté des cales: ce qu'on change sur une voiture qui rentre"),
    ('depot-caisse-1', 'caisse', 211.5, 380.5, 0, "caisse de sabots de frein neufs, entre l'atelier et le bidon d'huile: elle attend d'être rentrée"),
    ('depot-candelabre', 'candelabre', 209.5, 391.5, 0, "candélabre du trottoir du dépôt, entre les deux premières portes, au bord de la voie: les manœuvres se font avant l'aube et après 22 h"),
]
POSES_DENSITE += [('nuit-etal-marchande', 'etal-bache', 104, 373.5, 0, "l'étal de la marchande des quatre-saisons, plié et bâché de 19 h au lendemain matin, brancards relevés: la rue garde sa place marquée", 'quatre-saisons-pliee')]
POSES_DENSITE += [('nuit-' + pid, 'etal-bache', x, y, rot, "%s, bâché du soir au matin, brancards relevés: la rue garde sa place marquée" % quoi, 'marche-ferme')
                  for pid, x, y, rot, quoi in (('marche-etal-1', 199.5, 375, 3, "l'étal du maraîcher"), ('marche-etal-2', 199.5, 386, 3, "l'étal du fruitier"))]
POSES_DENSITE += [
    ('portail-tram', 'portail-du-tram', 206, 449.5, 2, "portail de la palissade sur la Ceinture, vantaux calés ouverts côté chantier: Belair a barré le boulevard, la Compagnie a refusé qu'on barre sa ligne (avis 14 bis); la rame y passe jour et nuit"),
    ('arche-porche', 'arche-du-porche', 121, 329.5, 0, "l'arche entre les deux ailes, au nu de la façade, large comme le porche (8 m): « Gare Centrale » et l'heure se lisent de toute la place"),
    ('arche-pile-o', 'pile-de-l-arche', 117, 329.5, 0, "la pile ouest de l'arche, engagée à moitié dans l'aile ouest: elle porte l'arc, on la contourne"),
    ('arche-pile-e', 'pile-de-l-arche', 125, 329.5, 2, "la pile est de l'arche, engagée à moitié dans l'aile est: elle porte l'arc, on la contourne"),
    ('portail-avis', 'avis-du-tram', 208.5, 445.4, 3, "l'avis du portail, sur le trottoir est, tourné vers la voie et vers la caméra: la rame passe, pas les piétons; il dit pourquoi l'on s'arrête devant un portail ouvert"),
    ('dortoir-avis', 'avis-du-dortoir', 125.5, 435.7, 3, "le panneau du dortoir des cheminots, au bord du trottoir, juste avant la porte du 14, sans cacher de vitrine, tourné vers la rue: sans lui, c'est une porte d'immeuble comme les autres"),
]
POSES_DENSITE += [
    ('terrasse-candelabre', 'candelabre', 138.5, 365.5, 0, "candélabre entre la terrasse et le kiosque, au bord de l'allée de la porte: allumé toute la nuit, il tient la place quand la brasserie a éteint"),
    ('terrasse-candelabre-n', 'candelabre', 138.5, 357.5, 0, "candélabre du nord de la terrasse, entre deux jardinières: la première table et la sortie vers le parvis"),
    ('terrasse-candelabre-s', 'candelabre', 138.5, 379.7, 0, "candélabre du sud de la terrasse, entre deux jardinières: les deux tables du sud, jusqu'au réverbère de l'angle"),
    ('bd-n-avis', 'panneau-d-affichage', 194.5, 318.5, 0, "avis au bout nord du boulevard, sous le mur des voies: la rue s'arrête, le viaduc continue; il évite aux voitures de s'y engager"),
    ('bd-n-pigeons', 'poste-a-pigeons', 196.5, 320.5, 0, "pigeons au pied du mur des voies, sous le viaduc: le seul coin du boulevard où rien ne roule"),
    ('buffet-ardoise', 'ardoise-de-boutique', 187.5, 404.5, 3, "ardoise du Buffet, au bord de sa terrasse sous les tilleuls: le plat du jour, tourné vers la contre-allée"),
    ('aiguilleurs-poteau', 'poteau-indicateur', 51.5, 425.5, 3, "poteau au coin de la rue du Terminus, au bord du trottoir est: la gare au nord, la Cité et la rue de la Lampisterie à l'est; le seul repère de ce bout de rue"),
    ('aiguilleurs-avis', 'panneau-d-affichage', 51.5, 437.5, 3, "avis de Belair au bord du trottoir, à côté du réverbère, dix pas avant la palissade: la rue est barrée, on le sait avant d'y être"),
    ('loge-poteau', 'poteau-indicateur', 86.5, 369.5, 1, "poteau au nord du passage de la loge: il nomme la cour et ses escaliers, que la façade ne laisse pas deviner"),
    # Livraisons, petit métier et étal du soir (demande du client: toujours quelque chose à voir ou à faire).
    ('lamp-charrette', 'charrette-de-livraison', 124.4, 409.5, 1, "charrette du livreur au carrefour, au bord du trottoir est, celui que la caméra montre: il monte la commande du tabac; il reste 6,8 m de chaussée libre", 'livraisons'),
    ('buffet-charrette', 'charrette-de-livraison', 184.4, 410, 1, "charrette arrêtée derrière la voiture du Buffet, le long des tilleuls: les tonneaux du soir; la contre-allée garde 4,8 m", 'livraisons'),
    ('aiguilleurs-charrette', 'charrette-de-livraison', 50.4, 378.5, 1, "charrette du charbonnier et du tonnelier, entre deux voitures à l'arrêt: une rue de logements se fait livrer à la main", 'livraisons'),
    ('buffet-cireur', 'poste-de-cireur', 187.5, 401.5, 3, "poste du cireur entre deux tilleuls, un mètre derrière la grille du premier, entre le passage du dépôt et le Buffet, tourné vers la contre-allée: on s'y assoit avant de prendre son train", 'cireur-installe'),
    ('compagnie-sud-banc', 'banc', 60, 331.5, 2, "banc au bord du trottoir sud de la rue de la Compagnie, tourné vers les trains du quai 9 bis: il coupe les 30 m sans rien à voir entre la rue des Aiguilleurs et la ruelle, hors des vitrines"),
    ('compagnie-horaires', 'panneau-d-affichage', 64.5, 320.5, 0, "horaires de l'autorail d'Aubrune au nord du trottoir, dos au quai 9 bis: l'employé qui rentre au pays les lit sans entrer dans la gare"),
    ('compagnie-s-chariot', 'chariot-a-bagages', 97, 341.5, 0, "chariot du porteur, au bord de la place, à hauteur de la voiture qui charge pour un voyageur de l'aile des bagages"),
    ('boulangerie-terminus', 'etal-de-la-boulangerie', 70.5, 413.5, 1, "l'étal de la boulangerie du Terminus contre sa vitrine: Eustache se tient à l'ouest, le client devant ou côté rue; le seul pain de la ville, et les pigeons n'aiment que lui", 'boulangerie-ouverte'),
    ('cafe-lampisterie-comptoir', 'comptoir-du-cafe-de-ville', 127.5, 396.5, 0, "le zinc de trottoir du café de la Lampisterie, au coin de la rue des Voyageurs, au bout de ses tables: Suzon sert derrière, côté rue des Voyageurs, de 7 h à 1 h"),
    ('tabouret-lampiste', 'tabouret-de-ferme', 114.5, 402.5, 1, "le tabouret d'Isidore, à côté de son étal, tourné vers la rue: contre le mur il n'y a pas la place de se tenir derrière les lampes"),
    ('compagnie-etal-soir', 'etal-de-marche', 85, 321, 0, "étal des invendus des Halles, au nord du trottoir, dos au quai 9 bis, sur le chemin des employés qui sortent du siège: de 14 h à 19 h, pour la sortie des bureaux; les Halles ne donnent leurs invendus qu'après midi", 'etal-du-soir'),
    ('compagnie-ardoise-soir', 'ardoise-de-boutique', 87.5, 322.5, 0, "ardoise de l'étal du soir, au bord du trottoir: les invendus du jour et leur prix", 'etal-du-soir'),
    ('kiosque-ardoise', 'ardoise-de-boutique', 132.5, 364.5, 3, "ardoise du kiosque, au bord du terre-plein: la une du soir, pour qui traverse la place sans passer devant le guichet"),
    ('horloge-colonne-tour', 'colonne-d-affiches', 148.5, 342.5, 0, "colonne à l'angle de la rue de l'Horloge, contre le pied de la tour: elle se lit de la place, la nuit aussi"),
]
# Quai 9, devant les objets trouvés: de quoi s'arrêter entre la tour et l'hôtel des Voyageurs (21 m sans rencontre).
POSES_DENSITE += [
    ('objets-trouves-banc', 'banc-de-ville', 164.5, 312.5, 0, "banc à trois pas du guichet des objets trouvés, au bord du passage: on y attend que l'on retrouve son parapluie"),
    ('quai-9-banc-aile', 'banc-de-ville', 152.5, 312.5, 0, "banc du quai 9 devant l'aile est, à mi-chemin du porche et des objets trouvés: on y pose sa valise"),
    ('objets-trouves-liste', 'liste-du-guichet', 157.5, 311.5, 0, "la liste des objets trouvés de la semaine, à trois pas du guichet, hors de l'ombre du bâtiment: on la lit avant de déranger"),
]
# La ville la nuit: un feu là où quelqu'un veille, à côté d'un banc ou d'une voiture; le jour, la place est à un autre.
# Chacun brûle aux heures où quelqu'un le garde (figures-de-nuit.md), pas plus.
FEUX_DE_NUIT = [
    ('parvis', 129.5, 332.5, 'feu-des-porteurs', "brasero des porteurs, à la place de l'étal de tourtes: ils attendent les derniers trains devant le porche"),
    ('marche', 199.5, 383.5, 'feu-du-marche', "brasero du veilleur du marché, entre les deux étals bâchés: il garde la marchandise jusqu'à l'aube"),
    ('cochers', 199.5, 339.9, 'feu-des-cochers', "brasero des cochers, contre le mur entre deux baies, à côté de l'abreuvoir et de leurs voitures: après le dernier tram, on rentre en fiacre"),
    ('boulevard-s', 199.5, 434, 'feu-de-garde', "brasero du gardien du chantier, à côté du banc et de ses sacs: Belair a peur pour ses planches"),
    ('compagnie', 35.6, 320.5, 'feu-de-garde', "brasero du veilleur du siège, entre deux baies, à quatre pas de la porte: dix étages de dossiers, un seul homme la nuit"),
    ('rempailleur', 51.5, 403.8, 'feu-du-rempailleur', "le rempailleur brûle ses chutes de bois dans un brasero, le soir venu, à côté de ses chaises: la rue s'y chauffe"),
    ('cour-loge', 71.5, 393.5, 'feu-de-la-cour', "brasero de la cour, au bout de la table: on y finit la soirée entre voisins, les fenêtres au-dessus"),
    ('terminus', 101.5, 424.5, 'feu-des-balayeurs', "brasero des balayeurs de nuit, au bord du trottoir sud, à trois pas du passage, sans porte ni vitrine derrière: leur pause au carrefour"),
    ('cite', 125.5, 439.5, 'feu-des-services', "brasero des cheminots devant la Cité, à deux pas de la porte du dortoir: on s'y réchauffe en rentrant de service"),
    ('quai-9', 162, 304, 'feu-des-services', "brasero du chef de manœuvre, à côté du banc du quai 9: les wagons se trient la nuit"),
]
POSES_DENSITE += [('feu-' + i, 'brasero', x, y, 0, pq, quand) for i, x, y, quand, pq in FEUX_DE_NUIT]
# Ce qu'une métropole montre encore après 21 h: ses affiches éclairées et de quoi manger. Les deux
# horloges de rue sont à côté d'un candélabre, jamais à sa place: on lit l'heure à sa lumière.
POSES_DENSITE += [
    ('bd-candelabre-terminus', 'candelabre', 188.5, 424.5, 0, "candélabre au coin de la rue du Terminus: il éclaire l'angle, le trottoir et la colonne d'affiches"),
    ('bd-colonne-terminus', 'colonne-d-affiches', 190.5, 424.5, 0, "colonne d'affiches au bord de la bordure, un mètre devant la rangée des tilleuls, à deux pas du candélabre: le programme du cabaret se lit à l'heure où l'on y va, le trottoir reste libre"),
    ('lamp-candelabre-cite', 'candelabre', 125.5, 433.1, 0, "candélabre au bord de la Lampisterie, à la limite de la mercerie et du chapelier: l'angle de la Cité, le feu des livreurs et la table à pain s'éclairent"),
    ('bd-horloge-terminus', 'horloge-sur-pied', 190.5, 426.5, 0, "horloge à quatre cadrans au coin de la rue du Terminus et du boulevard, au bord de la bordure, sous la lumière du candélabre: on voit si l'on a le temps d'attraper son tram"),
    ('terminus-colonne-angle', 'colonne-d-affiches', 110.5, 415.5, 0, "colonne d'affiches à l'angle de la Lampisterie et de la rue du Terminus, au bord de la chaussée, à quatre mètres du passage piéton: elle se lit des deux rues"),
    ('lamp-banc-pharmacie', 'banc', 125.5, 442, 3, "banc au bord du trottoir de la Cité, entre le feu des cheminots et la pharmacie, tourné vers la rue: on y attend son tour ou quelqu'un du dortoir"),
    ('lamp-horloge-cite', 'horloge-sur-pied', 125.5, 429.5, 0, "horloge à quatre cadrans, l'enseigne de l'horloger de la Cité, au bord de la chaussée devant sa boutique, sous la lumière du candélabre: les cheminots de la Cité y règlent leur montre en partant au service"),
    ('lamp-tourtes-soir', 'etal-de-tourtes', 127.5, 409.5, 0, "l'étal de Paulette, le soir: à 19 h elle suit les gens rue de la Lampisterie, près du réverbère du tabac; elle se tient au nord de sa table, et remballe à 23 h", 'soir-des-tourtes'),
    ('dortoir-parvis', 'avis-du-dortoir', 127.5, 333.5, 0, "l'avis du dortoir à la sortie de la gare, à côté du réverbère du porche, donc lisible la nuit: qui débarque sans lit sait où dormir, et que c'est gratuit"),
]
# Le milieu des grands cadres (relecture PS08): l'eau et la lumière au débouché de la place, un refuge au carrefour.
POSES_DENSITE += [
    ('place-s-fontaine', 'fontaine-de-ville', 127, 381, 0, "fontaine au débouché de la place sur la Lampisterie, à l'est du flot: on s'y rafraîchit en attendant de traverser, elle s'entend quand la place se tait"),
    ('place-s-candelabre', 'candelabre', 128.5, 382.5, 0, "candélabre de la fontaine, au coin est de la Lampisterie: le bas de la place, noir la nuit, a son point de lumière; il répond au réverbère du coin ouest"),
    ('refuge-lamp-candelabre', 'candelabre', 121, 420, 0, "candélabre à trois lanternes au milieu du carrefour, sur son refuge: les voitures tournent autour, il reste 3 m de chaque côté; comme tous les candélabres et réverbères de la ville, il ne bloque pas les pas: plein, il ne laisserait rien des 2 m qu'il faut pour se croiser sur ce refuge"),
    ('palissade-est-316', 'palissade-aux-affiches', 224.5, 317, 1, "palissade au bout du trottoir nord de la maison des Tramways: sans elle, on butait sur rien"),
    ('palissade-est-358', 'palissade-aux-affiches', 224.5, 359, 1, "palissade au fond du passage entre la maison des Tramways et l'atelier du dépôt: Belair l'a fermé"),
    ('palissade-est-360', 'palissade-de-chantier', 224.5, 361, 1, "seconde travée de la palissade du passage, jusqu'au mur de l'atelier"),
    ('portail-grille', 'grille-anti-pietons', 206, 448.5, 0, "grille à claire-voie sous les rails, entre les piliers du portail: la rame roule dessus, un piéton n'y met pas le pied; elle montre où l'on s'arrête"),
]
# Un candélabre à l'angle de chaque carrefour dont le milieu restait noir: au bord de la bordure, le plus près du centre,
# sa lumière (7 m) couvre la chaussée où les voitures se croisent et où l'on traverse.
CARREFOURS_ECLAIRES = [
    ('aiguilleurs-n', 44.5, 331.5, "au coin des rues de la Compagnie et des Aiguilleurs: les cochers voient qui débouche, les employés du siège qui traverse"),
    ('compagnie-coude', 86.5, 331.5, "au coude de la rue de la Compagnie, dans l'angle intérieur: on voit venir les voitures qui tournent vers la gare"),
    ('horloge-buffet', 178.5, 353.5, "au coin de la rue de l'Horloge et de la contre-allée du Buffet: les fiacres y tournent pour prendre la file"),
    ('horloge-bd', 198.5, 351.5, "sur le terre-plein, au débouché de la rue de l'Horloge: le boulevard, la rampe du tram et les cochers se croisent là"),
    ('lampisterie-voyageurs', 125.3, 396.5, "à trois pas du coin de la Lampisterie et de la rue des Voyageurs, au ras de la bordure: le flot qui va au tram tourne à cet angle; la foule passe encore au travers du mât, faute de le lire (lot Foule)"),
    ('lampisterie-no', 114.5, 413.5, "à l'angle nord-ouest du carrefour de la Lampisterie, au coin de l'immeuble, hors du flot et de la porte: il éclaire la table à journaux, le tonneau du bazar et le passage ouest, que la lampe du refuge laissait dans le noir"),
    ('station-fiacres', 103.5, 367.5, "au bout du banc de la station: la nuit, les chevaux et ceux qui attendent une voiture étaient dans le noir"),
    ('voyageurs-buffet', 185.5, 386.5, "au coin de la rue des Voyageurs et de la contre-allée: le dernier carrefour avant l'arrêt, on y court la nuit"),
    ('terminus-aiguilleurs', 51.5, 415.5, "au coin des rues du Terminus et des Aiguilleurs, en face du poteau des directions: il se lit d'un trottoir à l'autre"),
    ('terminus-buffet', 185.5, 415.5, "au coin de la rue du Terminus et de la contre-allée, sous les tilleuls: la sortie de la station de fiacres"),
]
POSES_DENSITE += [('carrefour-' + i, 'candelabre', x, y, 0, 'candélabre ' + pq) for i, x, y, pq in CARREFOURS_ECLAIRES]
# Présences selon l'heure (dehors/conditions.json): un étal ne reste pas garni quand sa marchande est partie (S39).
_MARCHE = {'type': 'any', 'conditions': [{'type': 'all', 'conditions': [{'type': 'weekday_is', 'weekdays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']}, {'type': 'time_is', 'from': 420, 'to': 1140}]},
                                          {'type': 'all', 'conditions': [{'type': 'weekday_is', 'weekdays': ['sunday']}, {'type': 'time_is', 'from': 420, 'to': 780}]}]}


def _avec_nanou(debut):
    """Ce que Nanou sort et rentre: 21 h en semaine, 13 h le dimanche, quand elle ferme (habitants/nanou.json)."""
    semaine = {'type': 'weekday_is', 'weekdays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']}
    return {'type': 'any', 'conditions': [{'type': 'all', 'conditions': [semaine, {'type': 'time_is', 'from': debut, 'to': 1260}]},
                                          {'type': 'all', 'conditions': [{'type': 'weekday_is', 'weekdays': ['sunday']}, {'type': 'time_is', 'from': 360, 'to': 780}]}]}


CONDITIONS = {
    'etals-ouverts': {'pourquoi': "l'étal de tourtes du parvis est là de 11 h à 18 h 15, comme Paulette, dimanche compris: une gare a toujours des voyageurs; puis elle suit ses clients rue de la Lampisterie",
                      'when': [{'type': 'time_is', 'from': 650, 'to': 1095}]},
    'boulangerie-ouverte': {'pourquoi': "la boulangerie du Terminus vend de 6 h 30 à 20 h: Eustache sort son étal avec la première fournée et le garde pour ceux qui rentrent dîner",
                            'when': [{'type': 'time_is', 'from': 380, 'to': 1200}]},
    'buvette-ouverte': {'pourquoi': "la buvette du quai 9 est là quand Raoul la tient, aux deux pointes: de 5 h à 10 h et de 17 h à 20 h",
                        'when': [{'type': 'any', 'conditions': [{'type': 'time_is', 'from': 285, 'to': 600}, {'type': 'time_is', 'from': 1005, 'to': 1200}]}]},
    'quatre-saisons-garnie': {'pourquoi': "les porteurs des Halles laissent la charrette garnie à 6 h 15; la marchande des quatre-saisons y vend de 7 h à 19 h",
                              'when': [{'type': 'time_is', 'from': 375, 'to': 1140}]},
    'quatre-saisons-pliee': {'pourquoi': "à 19 h la marchande a tout rentré: sa charrette reste bâchée jusqu'à la livraison des Halles, à 6 h 15",
                             'when': [{'type': 'time_is', 'from': 1140, 'to': 375}]},
    'feu-de-garde': {'pourquoi': "les feux de garde (chantier, siège) brûlent toute la nuit, de 19 h à 5 h: le gardien arrive quand les derniers employés partent",
        'when': [{'type': 'time_is', 'from': 1140, 'to': 300}]},
    'marrons-chauds': {'pourquoi': "le marchand de marrons tient son feu de 8 h à 20 h (cahier 1.2): avant, personne n'a faim de marrons; après, il pousse sa braise et rentre",
        'when': [{'type': 'time_is', 'from': 480, 'to': 1200}]},
    'feu-de-la-ronde': {'pourquoi': "Honoré garde d'abord la rue: son feu de la Lampisterie brûle de 19 h à 21 h 10, tant qu'il est là, puis il l'étouffe et part au marché",
        'when': [{'type': 'time_is', 'from': 1140, 'to': 1270}]},
    'feu-du-marche': {'pourquoi': "le feu du marché brûle de 21 h 55, quand Honoré y arrive, à 5 h: jamais seul",
        'when': [{'type': 'time_is', 'from': 1315, 'to': 300}]},
    'feu-des-porteurs': {'pourquoi': "les porteurs se chauffent de 19 h à 23 h 30: la pointe est passée, les voyageurs s'espacent jusqu'au dernier train",
        'when': [{'type': 'time_is', 'from': 1140, 'to': 1410}]},
    'feu-des-cochers': {'pourquoi': "les cochers attendent de 21 h à 3 h ceux qui n'ont plus de tram",
        'when': [{'type': 'time_is', 'from': 1260, 'to': 180}]},
    'feu-du-rempailleur': {'pourquoi': "le rempailleur brûle ses chutes de 20 h à 22 h 30, puis va se coucher",
        'when': [{'type': 'time_is', 'from': 1200, 'to': 1350}]},
    'feu-de-la-cour': {'pourquoi': "la cour veille de 20 h à 23 h",
        'when': [{'type': 'time_is', 'from': 1200, 'to': 1380}]},
    'feu-des-balayeurs': {'pourquoi': "les balayeurs passent de 23 h à 5 h, quand la rue est vide",
        'when': [{'type': 'time_is', 'from': 1380, 'to': 300}]},
    'feu-des-livreurs': {'pourquoi': "les livreurs se chauffent de 6 h à 9 h, le temps que les boutiques ouvrent et prennent leurs caisses, pas le dimanche; après, ils roulent",
        'when': [{'type': 'time_is', 'from': 360, 'to': 540}, {'type': 'weekday_is', 'weekdays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']}]},
    'feu-des-services': {'pourquoi': "les services de nuit se relaient au feu de 21 h à 5 h (Cité, quai 9)",
        'when': [{'type': 'time_is', 'from': 1260, 'to': 300}]},
    'soir-des-tourtes': {'pourquoi': "la marchande de tourtes quitte le parvis à 18 h 15, soupe sur un banc, et vend rue de la Lampisterie de 19 h à 23 h: les boutiques ferment, on a faim en rentrant",
                         'when': [{'type': 'time_is', 'from': 1135, 'to': 1380}]},
    'marche-ouvert': {'pourquoi': "le marché du terre-plein vend de 7 h à 19 h; le dimanche il ferme à 13 h, comme les Halles: on fait son marché avant le déjeuner, puis la ville se repose",
                      'when': [_MARCHE]},
    'marche-ferme': {'pourquoi': "hors des heures du marché, les étals du terre-plein sont bâchés sur place",
                     'when': [{'type': 'not', 'condition': _MARCHE}]},
    'cireur-installe': {'pourquoi': "le cireur travaille de 8 h à 19 h, pas le dimanche: ses clients vont au bureau",
                        'when': [{'type': 'time_is', 'from': 480, 'to': 1140}, {'type': 'weekday_is', 'weekdays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']}]},
    'jour-des-pigeons': {'pourquoi': "les pigeons se posent de 6 h 30 à 20 h; la nuit ils dorment sous le viaduc",
                         'when': [{'type': 'time_is', 'from': 390, 'to': 1200}]},
    'livraisons': {'pourquoi': "on livre de 6 h à 19 h, sauf le dimanche; la nuit, les charrettes sont remisées et la rue se vide",
                   'when': [{'type': 'time_is', 'from': 360, 'to': 1140}, {'type': 'weekday_is', 'weekdays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']}]},
    'etal-du-soir': {'pourquoi': "l'étal des invendus s'installe à 14 h et remballe à 19 h, du lundi au vendredi: il couvre la sortie des bureaux, sur le chemin de ceux qui ne passent pas par la place",
                     'when': [{'type': 'time_is', 'from': 840, 'to': 1140}, {'type': 'weekday_is', 'weekdays': ['monday', 'tuesday', 'wednesday', 'thursday', 'friday']}]},
    'depot-de-presse-ouvert': {'pourquoi': "la table de Nanou sort avec le jour nouveau, à 6 h: plus tôt, on y lirait la une de la veille; on la rentre à 21 h, et à 13 h le dimanche, avec le kiosque",
                               'when': [_avec_nanou(360)]},
    'depot-de-pain-ouvert': {'pourquoi': "la table d'Eustache sort garnie à 6 h 30, avec la première fournée, et rentre à 20 h avec la boulangerie: posée, elle vend",
                             'when': [{'type': 'time_is', 'from': 390, 'to': 1200}]},
    'a-qui-veut': {'pourquoi': "ce qui se vend rentre le soir avec sa boutique; ce qui se donne reste dehors de 6 h 30 à minuit, pour ceux du premier train, puis de la brasserie et du dernier tram: les fleurs d'hier, la ficelle que le chiffonnier n'a pas prise",
                   'when': [{'type': 'time_is', 'from': 390, 'to': 0}]},
    'feu-du-chasseur': {'pourquoi': "le chasseur de la brasserie se tient dehors de 19 h à 23 h 30: il appelle les fiacres pour ceux qui sortent de table",
                        'when': [{'type': 'time_is', 'from': 1140, 'to': 1410}]},
    'feu-du-dernier-tram': {'pourquoi': "les tramways laissent un feu à l'arrêt de 20 h à 23 h 30: les rames s'espacent, on attend plus longtemps",
                            'when': [{'type': 'time_is', 'from': 1200, 'to': 1410}]},
    'kiosque-ouvert': {'pourquoi': "Nanou sort son ardoise en ouvrant le kiosque, à 5 h 30, et la rentre à 21 h; le dimanche, de 6 h à 13 h: l'ardoise ne reste pas dehors sans elle",
                       'when': [_avec_nanou(330)]},
    'terrasses-servies': {'pourquoi': "l'ardoise d'un café sort et rentre avec ses chaises: de 7 h à 23 h, comme toutes les terrasses de la ville",
                          'when': [{'type': 'time_is', 'from': 420, 'to': 1380}]},
    'tabac-ouvert': {'pourquoi': "le tabac ouvre à 6 h 30, avec les premiers journaux, et ferme à 20 h 30, quand le dernier employé est rentré: après lui, seuls le café et l'étal de Paulette tiennent la rue",
                     'when': [{'type': 'time_is', 'from': 390, 'to': 1230}]},
    'cremerie-ouverte': {'pourquoi': "le crémier sort ses bidons à 6 h 30, à l'heure du lait, et les rentre à 19 h",
                         'when': [{'type': 'time_is', 'from': 390, 'to': 1140}]},
    'lampisterie-ouverte': {'pourquoi': "Isidore Quinquet sort ses lampes à 8 h 50 et les rentre à 19 h 45: une lampe se vend quand le jour baisse",
                            'when': [{'type': 'time_is', 'from': 530, 'to': 1185}]},
    'boutiques-du-soir': {'pourquoi': "la librairie, le bazar et le fleuriste rentrent leur trottoir à 19 h 30, une demi-heure après les autres: on y passe en sortant du bureau",
                          'when': [{'type': 'time_is', 'from': 480, 'to': 1170}]},
    'boutiques-ouvertes': {'pourquoi': "ce qu'un commerçant sort sur le trottoir, il le rentre: de 8 h à 19 h",
                           'when': [{'type': 'time_is', 'from': 480, 'to': 1140}]},
}
# Ce qui se lit: le texte d'un panneau est dans sa fiche (brique `read`), donc un type par sorte d'avis. Le plan garde le mot
# « panneau »; ce tableau dit lequel. L'arrêt du tram, sa rampe et son plan n'y sont pas: ils ouvrent l'horaire de la ligne (tramway/gare.json, `boards`).
A_LIRE = {
    'departs-guichets': 'tableau-des-trains', 'departs-porche': 'tableau-des-trains', 'horaires-tete-quai': 'tableau-des-trains',
    'horaires-quai-9': 'tableau-des-trains', 'compagnie-horaires': 'tableau-des-trains', 'consigne-tarifs': 'tarifs-de-la-consigne',
    'avis-objets-trouves': 'liste-du-guichet', 'plan-place': 'avis-de-la-ville', 'sud-avis': 'avis-de-belair', 'chantier-lamp-avis': 'avis-de-belair',
    'avis-palissade-compagnie': 'avis-de-belair', 'aiguilleurs-avis': 'avis-de-belair', 'bd-n-avis': 'avis-de-la-compagnie',
    'avis-bout-quai': 'avis-de-la-compagnie', 'depot-service': 'avis-des-tramways', 'tramways-tarifs': 'avis-des-tramways',
    'tramways-avis': 'avis-des-tramways', 'avis-remise': 'avis-de-la-cour', 'ardoise-lessive': 'ardoise-de-lessive',
    'ardoise-terrasse': 'ardoise-de-cafe', 'buffet-ardoise': 'ardoise-de-cafe', 'kiosque-ardoise': 'ardoise-de-magasin',
    'ardoise-marchande': 'ardoise-de-marche', 'gateaux-ardoise': 'ardoise-de-marche', 'marche-ardoise-1': 'ardoise-de-marche',
    'marche-ardoise-2': 'ardoise-de-marche', 'ardoise-buvette': 'ardoise-de-marche', 'compagnie-ardoise-soir': 'ardoise-de-marche',
    'direction-porche': 'poteau-de-rue', 'direction-place-so': 'poteau-de-rue', 'direction-lampisterie': 'poteau-de-rue',
    'aiguilleurs-poteau': 'poteau-de-rue', 'loge-poteau': 'poteau-de-rue',
}
# L'ardoise d'un emplacement de rue: un café rue de l'Horloge, des Voyageurs et de la Compagnie, un magasin ailleurs.
ARDOISE_DE_RUE = {'horloge': 'ardoise-de-cafe', 'voyageurs': 'ardoise-de-cafe', 'compagnie': 'ardoise-de-cafe'}
QUAND = {pid: 'jour-des-pigeons' for pid in ('pigeons-parvis-e', 'pigeons-place', 'marche-pigeons', 'pigeons-quai-9', 'bd-n-pigeons')}
QUAND |= {pid: 'etals-ouverts' for pid in (
    'gateaux-parvis', 'gateaux-cagette', 'gateaux-ardoise')}
QUAND |= {pid: 'buvette-ouverte' for pid in ('buvette-quai-9', 'cagette-buvette', 'ardoise-buvette')}
QUAND['caisse-bd'] = 'boutiques-ouvertes'
QUAND['kiosque-ardoise'] = 'kiosque-ouvert'
QUAND |= {pid: 'terrasses-servies' for pid in ('buffet-ardoise', 'ardoise-terrasse')}
QUAND |= {pid: 'marche-ouvert' for pid in (
    'marche-tonneau', 'marche-caisse', 'marche-etal-1', 'marche-cagette-1', 'marche-cagette-2', 'marche-cagette-5',
    'marche-sacs-1', 'marche-ardoise-1', 'marche-cagette-3', 'marche-etal-2', 'marche-cagette-4', 'marche-cagette-6', 'marche-ardoise-2')}
QUAND |= {pid: 'quatre-saisons-garnie' for pid in ('etal-marchande', 'marchande-1', 'marchande-2', 'ardoise-marchande')}
COMMERCES_PRETS = {f[:-5] for f in os.listdir(os.path.join(JEU, 'donnees-src', 'lieux', 'hautefonte', 'commerces')) if f.endswith('.json')}
SUBSTITUTS = {'etal-des-quatre-saisons': ('quatre-saisons', 'table-a-manger')}


def type_exportable(typ):
    """Le type à écrire dans le lieu: lui-même, son substitut, ou None (la pose attend). Un meuble dont le modèle n'est pas
    livré s'afficherait en volume provisoire (une caisse verte): la pose reste dans le plan et n'est pas écrite. Il suffit de relancer avec --prototype quand le modèle est au manifeste."""
    commerce, substitut = SUBSTITUTS.get(typ, (None, typ))
    if commerce is not None and commerce not in COMMERCES_PRETS:
        typ = substitut
    with open(os.path.join(JEU, 'donnees', 'commun', 'meubles', typ + '.json'), encoding='utf-8') as fh:
        modele = json.load(fh)['model']
    return typ if modele in MODELES_LIVRES else None


with open(os.path.join(JEU, 'assets', 'commun', 'decors', 'decors.json'), encoding='utf-8') as f:
    MODELES_LIVRES = set(json.load(f)['models'])

def _est_plein(typ):
    chemin_f = os.path.join(JEU, 'donnees', 'commun', 'meubles', '%s.json' % typ)
    if typ is None or not os.path.exists(chemin_f):
        return False
    with open(chemin_f, encoding='utf-8') as f:
        return json.load(f).get('solid') is True


def mobilier_densite(bats, noeuds, occupes_lieu, pleins_lieu):
    """Le mobilier de densité (lieu): les rues par règle, puis les compositions uniques. `occupes_lieu`: ce qui est déjà
    posé (meubles, arbres), en coordonnées du lieu."""
    out = []
    obstacles = [(b['rect'][0], b['rect'][1] + LIEU_DY, b['rect'][2], b['rect'][3]) for b in bats if b['porte'] is not None]
    portes = [(b['porte'][0], b['porte'][1] + LIEU_DY) for b in bats if b['porte'] is not None]
    pts_noeuds = [(n['x'], n['y'] + LIEU_DY) for n in noeuds.values()]
    # Les poses uniques comptent aussi: la règle posait un banc dans la table à journaux et un autre dans les horaires.
    occupes = [(x, y + LIEU_DY) for x, y in occupes_lieu] + [(q[2], q[3] + LIEU_DY) for q in POSES_DENSITE if q[1] != 'fiacre']
    x0, y0, w0, h0 = LIEU_CADRE
    interdits = [PLACES[0]['rect'], GARE_PARVIS, TERRE_PLEIN]
    contre_facade = [(x, y + LIEU_DY) for x, y in pleins_lieu] + [(q[2], q[3] + LIEU_DY) for q in POSES_DENSITE if _est_plein(type_exportable(A_LIRE.get(q[0], q[1])))]

    def libre(p, rue_id, demi):
        if not (x0 + 1 <= p[0] <= x0 + w0 - 1 and y0 + 1 <= p[1] <= y0 + h0 - 1):
            return False
        if any(dans_rect(p, r, -demi) for r in obstacles) or any(dans_rect(p, r, -0.5) for r in interdits):
            return False
        if any(d_rue(p, r['pts']) < (r['l'] - 2 * (3 if r['l'] >= 12 else 2)) / 2 + 3.5 for r in RUES_SOL if r['id'] != rue_id):
            return False      # ni sur la chaussée d'une rue qui croise, ni à son coin: le carrefour reste dégagé
        if any(dist(p, q) < 7 for r in RUES_SOL if r['id'] != rue_id for q in (r['pts'][0], r['pts'][-1])):
            return False      # ni au débouché d'une rue qui finit sur celle-ci (on y tourne le coin)
        if any(dist(p, q) < 3 for q in portes) or any(dist(p, q) < 2 for q in pts_noeuds):
            return False
        if any(dist(p, q) < 3 for q in occupes):      # un meuble déjà posé garde son trottoir: on ne l'enferme pas
            return False
        return not any(d_poly(p, rr[2]) < 2.5 for rr in RAILS_TRAM)

    for rid, (cote, cycle, depart, raison) in RUES_DENSITE.items():
        r = RUE_PAR_ID[rid]
        tr = 3 if r['l'] >= 12 else 2
        ch = r['l'] - 2 * tr
        k = 0
        for a, b in zip(r['pts'], r['pts'][1:]):
            lg = dist(a, b)
            ux, uy = (b[0] - a[0]) / lg, (b[1] - a[1]) / lg
            nx, ny = _sens_rue(a, b)
            nom_cote = 'nord' if ny * cote < -0.5 else 'sud' if ny * cote > 0.5 else 'est' if nx * cote > 0 else 'ouest'
            s = depart
            while s < lg - 2:
                typ = cycle[k % len(cycle)]
                long_, prof = _DENS_TAILLE.get(typ, (1, 1))
                off = ch / 2 + tr - prof / 2      # contre la façade: une seule file de meubles par trottoir
                if abs(ux) > 0.5:      # rue est-ouest: x le long, y en travers
                    v = a[0] + ux * s
                    p = (math.floor(v) + 0.5 if long_ % 2 else round(v), a[1] + ny * cote * off)
                else:                  # rue nord-sud
                    v = a[1] + uy * s
                    p = (a[0] + nx * cote * off, math.floor(v) + 0.5 if long_ % 2 else round(v))
                # Une devanture tous les trois mètres et demi: un banc ou une colonne y cache toujours une vitrine et coupe une
                # enseigne. Avec un mur derrière, ils vont au bord de la chaussée; la façade garde 2 m aux passants (demande du
                # client, 2026-12-30). Sans mur derrière, ils restent au fond du trottoir.
                fond = (p[0] + nx * cote * (prof / 2 + 1), p[1] + ny * cote * (prof / 2 + 1))
                bord = prof == 1 and (rid not in _DENS_SANS_MUR or any(dans_rect(fond, rr, -0.1) for rr in obstacles))
                recul = tr - 1 if bord else 0
                p = (p[0] - nx * cote * recul, p[1] - ny * cote * recul)
                trouve = None
                for decal in (0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6):
                    q = (p[0] + ux * decal, p[1] + uy * decal)
                    # Deux files, une au bord et une contre la façade, ferment le trottoir: loin des étals déjà contre leur vitrine.
                    if bord and any(abs((o[0] - q[0]) * nx + (o[1] - q[1]) * ny) in (2, 1.5) and abs((o[0] - q[0]) * ux + (o[1] - q[1]) * uy) < 5 for o in contre_facade):
                        continue
                    # Au droit d'un nœud du milieu de la rue, on descend du trottoir pour gagner une porte ou la rue d'en face.
                    if bord and any(d_rue(n, r['pts']) < 0.6 and abs((n[0] - q[0]) * ux + (n[1] - q[1]) * uy) < 4.5 for n in pts_noeuds):
                        continue
                    if (bord or rid not in _DENS_SANS_MUR) and not any(dans_rect((fond[0] + ux * decal, fond[1] + uy * decal), rr, -0.1) for rr in obstacles):
                        continue
                    bouts = [q] + ([(q[0] + ux * 0.5 * (long_ - 1), q[1] + uy * 0.5 * (long_ - 1)),
                                    (q[0] - ux * 0.5 * (long_ - 1), q[1] - uy * 0.5 * (long_ - 1))] if long_ > 1 else [])
                    if all(libre(c, rid, 0.5 if prof == 1 else 1.0) for c in bouts):
                        trouve = q
                        break
                if trouve:
                    occupes.append(trouve)
                    horizontal = abs(ux) > 0.5
                    if typ == 'banc':
                        rot = (0 if cote < 0 else 2) if horizontal else (3 if cote > 0 else 1)
                    else:
                        rot = 0
                    trouve = (trouve[0] + nx * cote * recul, trouve[1] + ny * cote * recul)      # la façade: le dos, et le nom
                    pose = (trouve[0] - nx * cote * recul, trouve[1] - ny * cote * recul)
                    dos = (trouve[0] + nx * cote * (prof / 2 + 1), trouve[1] + ny * cote * (prof / 2 + 1))
                    if not any(dans_rect(dos, rr, -0.1) for rr in obstacles):
                        k += 1
                        if typ in _DENS_BOUTIQUE and rid == 'compagnie':      # pas de boutique sans mur: la place va au meuble suivant (le long de la place, elle a déjà ses meubles)
                            occupes.pop()
                            continue
                        s += PAS_DENSITE
                        if typ in _DENS_BOUTIQUE:
                            continue
                        lieu, rot_banc = _DENS_SANS_MUR[rid]
                        txt = {'banc': "banc de la %s, " + lieu % '' + ": on s'y assoit, on y joue un air; le trottoir garde 2 m libres",
                               'colonne-d-affiches': "colonne d'affiches de la %s, " + lieu % 'e' + ": programme du cabaret, fêtes, avis de la Compagnie, petites annonces (E21); on la lit en passant",
                               'fontaine-de-ville': "borne-fontaine de fonte de la %s, " + lieu % 'e' + ": on s'y débarbouille en passant, une par rue, comme dans une vraie ville"}[typ] % r['nom']
                        out.append({'id': 'ville-%s-%s-%d-%d' % (rid, typ.split('-')[0], int(trouve[0]), y_du_nom(trouve[1])),
                                    'type': typ, 'x': trouve[0], 'y': round(trouve[1] - LIEU_DY, 2), 'rotation': rot_banc if typ == 'banc' else 0,
                                    'pourquoi': '%s (%s)' % (txt, raison), 'acte': 1})
                        continue
                    txt = _DENS_POURQUOI[typ]
                    txt = txt % ((nom_cote, r['nom']) if typ in ('caisse-de-legumes', 'ardoise-de-boutique') else (r['nom'], nom_cote))
                    out.append({'id': 'ville-%s-%s-%d-%d' % (rid, typ.split('-')[0], int(trouve[0]), y_du_nom(trouve[1])),
                                'type': ARDOISE_DE_RUE.get(rid, 'ardoise-de-magasin') if typ == 'ardoise-de-boutique' else typ,
                                'x': pose[0], 'y': round(pose[1] - LIEU_DY, 2), 'rotation': rot,
                                'pourquoi': '%s (%s)' % (txt, raison), 'acte': 1,
                                **({'quand': 'boutiques-ouvertes'} if typ in _DENS_BOUTIQUE else {})})
                    k += 1
                s += PAS_DENSITE
    for pid, typ, x, y, rot, pourquoi, *quand in POSES_DENSITE:
        typ = type_exportable(A_LIRE.get(pid, typ))
        if typ is None:
            print('pose en attente de son modèle: ville-%s' % pid)
            continue
        quand = quand or [QUAND[pid]] if pid in QUAND else quand
        out.append({'id': 'ville-' + pid, 'type': typ, 'x': x, 'y': y, 'rotation': rot, 'pourquoi': pourquoi, 'acte': 1,
                    **({'commerce': COMMERCE_POSES[pid]} if pid in COMMERCE_POSES else {}),
                    **({'quand': quand[0]} if quand else {})})
    return out


def ecrire_mobilier(chemin_f, poses, generes):
    """mobilier.json: les lignes de l'Atelier telles quelles, puis les lignes générées (réécrites à chaque passe)."""
    tout = _js(poses + generes)
    lignes = ['{', ' "schema": 1,', ' "meubles": [']
    lignes += ['  ' + json.dumps(e, ensure_ascii=False) + (',' if i < len(tout) - 1 else '') for i, e in enumerate(tout)]
    lignes += [' ]', '}']
    with open(chemin_f, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lignes) + '\n')


def palissades(bats):
    """La palissade de Belair (accord de la maître, 2026-12-28): des panneaux de 2 m bout à bout sur la rangée de lisière, au
    bout de chaque rue; des affiches là où il passe du monde. Les cours, qu'on n'atteint pas, n'en ont pas. Le tram passe par son portail (POSES_DENSITE)."""
    murs = [(b['rect'][0], b['rect'][1], b['rect'][2], b['rect'][3]) for b in bats if b['porte'] is not None]
    rues_v = [(42, 54), (114, 128), (188, 204)]            # rues qui butent au sud (x)
    rues_h = [(320, 334), (413, 427)]                      # rues qui butent à l'ouest et à l'est (y)
    out = []

    def rangee(cote, plages, place):
        for debut, fin in plages:
            for k, s in enumerate(range(debut, fin - 1, 2)):
                x, y, rot = place(s + 1)
                if any(rx < x < rx + rw and ry < y < ry + rh for rx, ry, rw, rh in murs):
                    continue
                rue = cote != 'ouest' or any(a <= s + 1 <= b for a, b in rues_h)
                out.append({'id': 'ville-palissade-%s-%d' % (cote, s), 'type': 'palissade-aux-affiches' if rue and k % 2 == 1 else 'palissade-de-chantier',
                            'x': x, 'y': y, 'rotation': rot, 'pourquoi': "palissade de Belair: " + ("la rue continue derrière" if rue else "elle longe le chantier"), 'acte': 1})

    rangee('sud', rues_v + [(208, 210)], lambda m_: (m_, 448.5, 2))
    rangee('est', [(413, 427)], lambda m_: (224.5, m_, 3))
    rangee('ouest', rues_h, lambda m_: (5.5, m_, 1))
    return out


def modules_de_quartier():
    """Les modules des quartiers allumés (`QUARTIERS`)."""
    out = []
    for nom in QUARTIERS:
        spec = importlib.util.spec_from_file_location(nom, os.path.join(ICI, 'quartiers', nom + '.py'))
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        out.append(module)
    return out


def exporter_prototype(ecrire=True):
    dehors = os.path.join(JEU, 'donnees-src', 'lieux', 'hautefonte', 'plan', 'dehors')
    pn = dict(PROTO_NOEUDS)
    pa = list(PROTO_ARETES)
    for k in BD_FILE_OUEST:
        pn[k] = ((BD_AXE, pn[k][0][1]),) + tuple(pn[k][1:])
    pn['bd-est-n'] = ((203, 360), 'G', "le haut de la file est du boulevard, au pied de la rampe du tram")
    pn['bd-est-t'] = ((203, 420), 'G', None)
    pn['bd-est-s'] = ((203, 447), 'G', 'la file est du boulevard continue vers le pont des Tramways, hors du prototype: palissade de chantier Belair')
    pa += [('bd-est-n', 'bd-est-t', 'route', NOM_FILE_EST), ('bd-est-t', 'bd-est-s', 'route', NOM_FILE_EST),
           ('bd-est-t', 'bd-terminus', 'rue', 'traversée du boulevard par la rue du Terminus')]
    rue_noeuds = [k for k, v in pn.items() if v[1] == 'G' and v[2] is None]
    bats, suites = [], []

    def plus_proche(p):
        return min(rue_noeuds, key=lambda k: dist(pn[k][0], p))

    def ajouter_suite(bid, nom, r, gab):
        """Ce que le bord de la Gare coupe d'un bâtiment du plan: la part est, la part sud, ou le corps entier."""
        x1, y1 = LIEU_CADRE[0] + LIEU_CADRE[2], LIEU_CADRE[1] + LIEU_CADRE[3]
        xe, ye = r[0] + r[2], r[1] + r[3]
        if _clip_rect(r) is None:
            parts = [('', r)] if r[1] < VILLE_FOND and (_clip_rect(r, VILLE_SUD) or _clip_rect(r, VILLE_EST)) else []
        else:
            parts = ([('-e', (x1, r[1], xe - x1, r[3]))] if xe - x1 > 0.5 else []) + (
                [('-s', (r[0], y1, min(xe, x1) - r[0], ye - y1))] if ye - y1 > 0.5 else [])
        for suffixe, (x, y, w, h) in parts:
            milieux = {'s': (x + w / 2, y + h), 'o': (x, y + h / 2), 'e': (x + w, y + h / 2), 'n': (x + w / 2, y)}
            dehors_ = {'n': (0, -1.5), 's': (0, 1.5), 'o': (-1.5, 0), 'e': (1.5, 0)}
            face = next((f for f in 'soen' if sur_rue((milieux[f][0] + dehors_[f][0], milieux[f][1] + dehors_[f][1]))), 's')
            porte = milieux[face]
            suites.append({'id': 'suite-%s%s' % (bid, suffixe), 'nom': '%s (suite)' % nom,
                           'rect': [round(v, 2) for v in _lieu((x, y)) + [w, h]], 'porte': _lieu(porte), 'noeud': plus_proche(porte),
                           'qui': 'la ville à venir', 'raison': _RAISON_SUITE, 'acte': 9, 'ancien': None, 'interieur': None,
                           'sur_rail': None, 'gabarit': dict(gab, note='la suite du bâtiment du plan, derrière le bord de la Gare')})

    def ajouter(bid, nom, r, porte, noeud, qui, raison, gab, interieur=None):
        if gab.get('base') == 'immeuble':
            ajouter_suite(bid, nom, r, gab)
        rr = _clip_rect(r)
        if rr is None:
            return
        bats.append({'id': bid, 'nom': nom, 'rect': rr, 'porte': _lieu(porte) if porte else None, 'noeud': noeud,
                     'qui': qui, 'raison': raison, 'acte': 1, 'ancien': None, 'interieur': interieur or INTERIEURS_IMMEUBLES.get(bid), 'sur_rail': None,
                     'gabarit': dict(gab, **({'commerces': COMMERCES_IMMEUBLES[bid]} if bid in COMMERCES_IMMEUBLES else {}),
                                     **({'cour': COTES_SUR_COUR[bid]} if bid in COTES_SUR_COUR else {}))})

    ajouter('siege', "l'Hôtel de la Compagnie (siège)", (8, 281, 37, 39), (40, 320), 'siege',
            'Compagnie: guichet des badges, archives, bureau 512',
            "dans la fourche entre la voie 9 (banlieue de l'ouest) et l'impasse 9 bis, au nord-ouest du quai pour ne pas le cacher à la caméra; porte au sud sur la rue de la Compagnie (14 m), vue par la caméra",
            {'base': 'immeuble', 'niveaux': 10, 'corniche': 36, 'toit': 'zinc', 'rdc': 'edifice', 'facades': ['pierre-grise'], 'note': '10 niveaux, 36 m; cour intérieure de 13 x 15 m; potence et escalier de secours de fonte sur la façade est, au droit du heurtoir'})
    ajouter('tour-horloge', "la tour de l'Horloge", (156, 326, 10, 18), (161, 344), 'horloge-tour', 'personne (carillon)',
            "accolée au bout est du hall, à l'angle nord-est de la place: elle domine la place sans la cacher (la caméra la voit de dos); porte de service au sud, sur la rue de l'Horloge",
            {'base': 'tour', 'corniche': 50, 'note': '50 m, cadrans sur les quatre faces; repère par le carillon et l\'ombre (10, ruse 7)'})
    pn['objets-trouves'] = ((161, 314.5), 'Q', 'le guichet des objets trouvés, sur le quai 9 au pied de la tour')
    pa.append(('objets-trouves', 'quai-9', 'chemin', 'quai 9'))
    ajouter('objets-trouves', 'les objets trouvés', (156, 316, 10, 10), (161, 316), 'objets-trouves', 'Compagnie (objets trouvés)',
            "le bout est du bâtiment des voyageurs, au pied de la tour, entre l'aile est et l'hôtel des Voyageurs: le guichet ouvre au nord sur le quai 9, où l'on perd ses parapluies (porte tournée vers le quai, pas vers la caméra: on la voit depuis le quai)",
            _gabarit_txt(1, 'un niveau au pied de la tour, guichet sur le quai 9', STYLE_EDIFICES['objets-trouves']))
    for bid, nom, r, porte, noeud, qui, raison in GARE_AILES:
        gab = {'base': 'immeuble', 'niveaux': 4, 'corniche': hauteur(4), 'toit': 'zinc', 'rdc': 'gare',
               'facades': ['pierre-grise'],
               'note': "façade de gare de pierre grise (rdc « gare »: arcades vitrées en plein cintre, porche vitré à la "
                       "porte, marquise de fer et de verre); 4 niveaux (13,8 m): face sud sur la place, vue de plein fouet; "
                       "derrière, elle ne cache que 8 m de la salle des pas perdus"}
        if bid in GARE_ENSEIGNE:
            gab['enseigne'] = GARE_ENSEIGNE[bid][0]
            gab['note'] += '; ' + GARE_ENSEIGNE[bid][1]
        ajouter(bid, nom, r, porte, noeud, qui, raison, gab)
    ajouter('brasserie', 'la Brasserie du Terminus', (146, 356, 30, 28), (146, 370), 'brasserie', 'brasserie (Midi pile)',
            "en face de la gare, sur la face est de la place: porte et terrasse regardent l'ouest, donc la caméra et le hall; corps nord de 4 niveaux sur la rue de l'Horloge (il ne cache pas la rue), corps sud de 6 niveaux sur la rue des Voyageurs",
            {'base': 'immeuble', 'niveaux': 6, 'corniche': hauteur(6), 'toit': 'zinc', 'facades': ['pierre-blonde', 'enduit-ocre'], 'note': 'deux corps adossés de 14 m: nord 4 niveaux, sud 6 niveaux; la salle de 24 x 14 m tient dans le corps nord'},
            'salle de 8 tables (32 couverts), passe-plat, cuisine, réserve: 24 x 14 m au rez-de-chaussée')
    ajouter('kiosque', 'le kiosque de Nanou', (134, 366, 4, 4), (136, 370), 'kiosque', 'Nanou (journaux)',
            "au sud-est de la porte du hall, sur le chemin de tous ceux qui sortent; guichet au sud, vu de face par la caméra (la face ouest est derrière le tilleul du terre-plein)",
            {'base': 'kiosque', 'note': 'kiosque à journaux de 4 x 4 m, toit en pavillon'})
    for q in QUAIS_GARE:
        if q['id'] in RAISON_QUAI:
            ajouter(q['id'], 'le ' + q['nom'], q['rect'], None, NOEUD_QUAI[q['id']], 'voyageurs', RAISON_QUAI[q['id']],
                    {'base': 'quai', 'hauteur': 0.55, 'note': 'plate-forme de 0,55 m, bordure de pierre côté voie'})
    ajouter('arret-gare', "l'arrêt « Gare » (lignes A et B)", QUAIS_TRAM['Gare'], None, 'arret-gare', 'tram',
            'au pied de la rampe du viaduc de la Mirande (relecture I5: 41 m de rampe dans la moitié est du boulevard, puis le viaduc; 9,3 % au plus), côté est, contre le dépôt des trams',
            {'base': 'quai', 'note': 'quai de tram de 16 m, abri à venir'})
    pn['rampe-pied'] = ((204, 357.5), 'G', 'le pied de la rampe du tram: les voies montent vers le viaduc, les piétons passent au sud')
    pa.append(('rampe-pied', 'bd-arret', 'rue', 'pied de la rampe du tram'))
    ajouter('rampe-tram', 'la rampe du viaduc de la Mirande', RAMPE_BD, (204, 357), 'rampe-pied', 'tram',
            "le tram monte de l'arrêt au viaduc qui enjambe les voies et la Mirande: 41 m dans la moitié est du boulevard, murs de 0 à 3,8 m; on passe au sud de son pied",
            {'base': 'immeuble', 'niveaux': 1, 'corniche': 3.8, 'toit': 'terrasse', 'rdc': 'edifice', 'facades': ['pierre-grise'], 'note': 'rampe à deux voies entre deux murs, 0 m au sud (y 357) à 3,8 m au nord (y 316), puis le viaduc; volume plein en attendant le modèle de rampe (la « porte » sud est le pied de la rampe)'})
    for bid, nom, r, porte, noeud, impasse, raison, gab in DEPOT_CORPS:
        if noeud not in pn:
            pn[noeud] = ((porte[0] - 1.5, porte[1]), 'G', impasse)
            pa.append((noeud, 'depot-trams' if porte[1] < 390 else 'bd-e-396' if porte[1] < 400 else 'bd-e-s', 'rue',
                       'trottoir est du boulevard, devant une porte du dépôt'))
        ajouter(bid, nom, r, porte, noeud, 'tram', raison, gab)
    for il in ILOTS:
        if il['z'] != 'gare' or il['id'] == 'brasserie':
            continue
        pc = porte_cochere(il)
        liste_corps = []
        for r, nv, f in CORPS[il['id']]:
            if il['id'] in COURS_OUVERTES and pc:
                (px, py), pf, _ = pc
                dedans = (px + {'o': 0.5, 'e': -0.5}.get(pf, 0), py + {'n': 0.5, 's': -0.5}.get(pf, 0))
                if dans_rect(dedans, r):
                    g = COURS_OUVERTES[il['id']]['passage'] / 2
                    if pf in ('e', 'o'):
                        liste_corps += [((r[0], r[1], r[2], py - g - r[1]), nv, f, r, ''),
                                        ((r[0], py + g, r[2], r[1] + r[3] - py - g), nv, f, r, '2')]
                    else:
                        liste_corps += [((r[0], r[1], px - g - r[0], r[3]), nv, f, r, ''),
                                        ((px + g, r[1], r[0] + r[2] - px - g, r[3]), nv, f, r, '2')]
                    continue
            liste_corps.append((r, nv, f, r, ''))
        for r, nv, f, r_style, suffixe in liste_corps:
            if _clip_rect(r) is None:
                ajouter_suite('%s-%s%s' % (il['id'], f, suffixe), 'îlot ' + il['id'].split('-', 1)[-1].replace('-', ' '), r,
                              _gabarit_txt(nv, '', STYLES[(il['id'], tuple(r_style))]))
                continue
            porte = None
            if pc and not (il['id'] in COURS_OUVERTES):
                (px, py), pf, prue = pc
                dedans = (px + {'o': 0.5, 'e': -0.5}.get(pf, 0), py + {'n': 0.5, 's': -0.5}.get(pf, 0))
                if dans_rect(dedans, r) and _clip_rect((px - 0.1, py - 0.1, 0.2, 0.2)):
                    porte = (px, py)
            if porte:
                nid, txt, face = 'porte-' + il['id'], "la porte cochère de l'îlot, au bord du trottoir: la cour est derrière", pf
                nom_arete = 'porte cochère, %s' % prue
            else:
                # porte d'immeuble au milieu de la face extérieure du corps (dans le cadre du prototype)
                c = _clip_rect(r)
                cx0, cy0, cw, ch = c[0], c[1] + LIEU_DY, c[2], c[3]
                milieux = {'n': (cx0 + cw / 2, cy0), 's': (cx0 + cw / 2, cy0 + ch), 'o': (cx0, cy0 + ch / 2),
                           'e': (cx0 + cw, cy0 + ch / 2)}
                dehors_ = {'n': (0, -1.5), 's': (0, 1.5), 'o': (-1.5, 0), 'e': (1.5, 0)}
                ordre = [f if f in milieux else 'e'] + ['s', 'o', 'n', 'e']
                face = next((fc for fc in ordre if sur_rue((milieux[fc][0] + dehors_[fc][0], milieux[fc][1] + dehors_[fc][1]))
                             and not any(dans_rect((milieux[fc][0] + dehors_[fc][0], milieux[fc][1] + dehors_[fc][1]), rr_)
                                         for _, rr_ in batiments_rects())), ordre[0])
                porte = milieux[face]
                nid, txt = 'porte-%s-%s%s' % (il['id'], f, suffixe), "la porte d'immeuble, au bord du trottoir"
                nom_arete = "porte d'immeuble"
            pos = (porte[0] + {'o': -0.5, 'e': 0.5}.get(face, 0), porte[1] + {'n': -0.5, 's': 0.5}.get(face, 0))
            obstacles = [b_[2] for b_ in REPERES] + [rr_ for il_ in ILOTS for rr_, _, _ in CORPS[il_['id']]]
            libres = [k for k in rue_noeuds if not any(
                dans_rect((pos[0] + (pn[k][0][0] - pos[0]) * t / 20, pos[1] + (pn[k][0][1] - pos[1]) * t / 20), o_, 0.2)
                for t in range(1, 20) for o_ in obstacles)]
            noeud = NOEUD_PORTE.get(nid) or min(libres or rue_noeuds, key=lambda k: dist(pn[k][0], pos))
            if pos[0] > 6:      # la face ouest des îlots du bord donne sur le chantier: personne n'y passe
                pn[nid] = (pos, 'G', txt)
                pa.append((nid, noeud, 'rue', nom_arete))
                noeud = nid
            nom = '%s, corps %s' % (il['nom'] if 'nom' in il else 'îlot ' + il['id'].split('-', 1)[-1].replace('-', ' '), NOM_FACE.get(f, f))
            if il['id'] == 'cite':
                raison = ("la Cité des cheminots, corps %s (%d niveaux): 6 niveaux sur la rue de la Lampisterie et la tour d'angle "
                          "nord-ouest qui porte le balcon du cinquième, 4 sur la rue du Terminus pour ne pas la cacher; la cour au milieu" % (NOM_FACE[f], nv))
            else:
                raison = ("corps %s de l'îlot, %d niveaux (relecture B1): les faces nord et est d'un îlot restent basses parce qu'elles "
                          "cachent la rue à la caméra, les faces sud et ouest, vues de face, portent la hauteur de la ville" % (NOM_FACE.get(f, f), nv))
            cour = COURS[il['id']]
            if il['id'] in COURS_OUVERTES and r != r_style:
                raison += ("; coupé par le passage de la porte cochère (%d m), qui ouvre la %s sur la rue"
                           % (COURS_OUVERTES[il['id']]['passage'], COURS_OUVERTES[il['id']]['nom']))
            ajouter('%s-%s%s' % (il['id'], f, suffixe), nom, r, porte, noeud,
                    'logements, commerces au rez-de-chaussée' if il.get('rdc') == 'commerces' else 'logements', raison,
                    _gabarit_txt(nv, 'corps de 14 m de profondeur au plus; rez-de-chaussée de 4,2 m, étages de 3,2 m'
                                 + ('; cour de %d x %d m derrière' % (cour[2], cour[3]) if cour else ''),
                                 STYLES[(il['id'], tuple(r_style))]))
    for il_id, co in COURS_OUVERTES.items():
        for k, (p, imp) in co['noeuds'].items():
            pn[k] = (p, 'G', imp)
        pa.extend(co['aretes'])
    rails = []
    for v in VOIES:
        lp = _clip_ligne(v['pts'], VOIES_EMPRISE)
        if len(lp) >= 2 and v['id'] != 'marchandises':
            rails.append({'id': 'voie-' + v['id'].replace(' ', ''), 'nom': v['nom'], 'pts': lp,
                          'raison': RAISON_VOIE.get(v['id'], 'voie du faisceau de la Gare Centrale (relecture B2: voies par paires à 4,5 m, quai en îlot de 7,5 m entre deux paires)')})
    # Tram (H0g): les rails dans la chaussée du boulevard, au pied de la rampe et jusqu'au bord sud; sur la rampe,
    # volume plein en attendant son modèle, les rails ne se posent pas (manque, plan.md 5.4).
    for rid, nom, pts_, raison in RAILS_TRAM:
        # noyée: rails à fleur du pavé, sans traverses ni ballast (le tram en ville); on les traverse sur un passage
        rails.append({'id': rid, 'nom': nom, 'noyee': True, 'pts': [_lieu(q) for q in pts_], 'raison': raison})
    for cote, cadre in QUAIS_AUTOUR:
        for q in QUAIS_GARE:
            rr = _clip_rect(q['rect'], cadre)
            if rr:
                suites.append({'id': 'suite-%s-%s' % (q['id'], cote), 'nom': 'le %s (suite)' % q['nom'], 'rect': rr, 'porte': None,
                               'noeud': 'quai-9-e', 'qui': 'la ville à venir', 'raison': "le quai continue avec ses voies, hors de la Gare bâtie",
                               'acte': 9, 'ancien': None, 'interieur': None, 'sur_rail': None,
                               'gabarit': {'base': 'quai', 'hauteur': 0.55, 'note': 'plate-forme de 0,55 m, bordure de pierre côté voie'}})
    rails.append({'id': 'tram-ceinture-sud', 'nom': 'voie du tram, Ceinture (A) (suite)', 'noyee': True, 'pts': [_lieu((206, 447.5)), _lieu((206, 512))],
                  'raison': "la Ceinture continue vers le pont des Tramways, au-delà du portail"})
    pn.update({k: (p, 'G', imp) for k, (p, imp) in NOEUDS_TRAM.items()})
    pa.extend(ARETES_TRAM)
    for bout in BOUTS_DE_RUE:
        pn[bout] = (pn[bout][0], 'V', pn[bout][2])
    parcelles = [{'nom': 'place de la Gare', 'rect': _clip_rect((96, 344, 50, 40)), 'couleur': '#D9CCAF', 'nature': NATURE_SOL_D_UN_TENANT},
                 {'nom': 'parvis de la Gare', 'rect': _clip_rect(GARE_PARVIS), 'couleur': '#D9CCAF', 'nature': NATURE_SOL_D_UN_TENANT},
                 {'nom': 'porche de la Gare', 'rect': _clip_rect(GARE_PORCHE), 'couleur': '#C9D3D6', 'nature': 'quai'},
                 {'nom': 'terre-plein de la place', 'rect': _clip_rect(TERRE_PLEIN), 'couleur': '#CDB98F', 'nature': 'cour'}]
    for il_id, co in COURS_OUVERTES.items():
        parcelles.append({'nom': co['nom'], 'rect': _clip_rect(COURS[il_id]), 'couleur': '#D9CCAF', 'nature': NATURE_SOL_D_UN_TENANT})
    # Les rues au cordeau (S13): les trottoirs d'abord, chaque chaussée par-dessus, les refuges en dernier. Les arêtes du graphe
    # ne peignent plus rien: leurs diagonales (une porte, le siège, la place) déchiraient les bordures aux coins.
    for sol, noms in (('trottoir', TROTTOIRS), ('route', CHAUSSEES), ('trottoir', REFUGES)):
        for nom, rects_ in noms:
            for rect in rects_:
                rr = _clip_rect(rect)
                if rr:
                    parcelles.append({'nom': nom, 'rect': rr, 'nature': sol,
                                      'couleur': '#DDD3BF' if sol == 'trottoir' else '#BDB3A3' if 'boulevard' in nom else '#CEC5B5'})
    # De l'autre côté de la palissade, la rue continue droit: chaussée et trottoirs, par-dessus l'arrondi du graphe
    # (1 m plus loin: la première rangée est celle de la palissade).
    rects = []
    for rid in ('aiguilleurs', 'lampisterie', 'boulevard', 'terminus'):
        r = RUE_PAR_ID[rid]
        ch, sud = r['l'] - 6, rid != 'terminus'
        axe, debut, fin = (r['pts'][0][0], VILLE_SUD[1] + 1, VILLE_SUD[1] + VILLE_SUD[3]) if sud else (r['pts'][0][1], VILLE_EST[0] + 1, 237)
        for sol, dec, lg in (('trottoir', -ch / 2 - 3, 3), ('route', -ch / 2, ch), ('trottoir', ch / 2, 3)):
            rect = (axe + dec, debut, lg, fin - debut) if sud else (debut, axe + dec, fin - debut, lg)
            if rid == 'boulevard' and dec > 0:
                sol = 'route'      # la Ceinture continue sur les 3 m de l'est, comme dans la Gare, et son trottoir après elle
                rects.append({'sol': 'trottoir', 'rect': [208, debut, 2, 23], 'pourquoi': '%s: le trottoir est continue après la palissade' % r['nom']})
            rects.append({'sol': sol, 'rect': [round(v, 2) for v in rect],
                          'pourquoi': '%s: la rue continue après la palissade, à la même largeur' % r['nom']})
    # La rangée de la palissade: le sol de la rue passe dessous (sinon l'habillage de lisière y met une clôture de champ et son herbe).
    # La case reste un obstacle, au portail du tram aussi: la rame le franchit, pas les piétons.
    sous = "sous la palissade de Belair: le sol de la rue ou de la cour continue, la case ne se franchit pas"
    for rect in ((6, 448, 219, 1), (224, 316, 1, 132)):
        rects.append({'sol': 'place', 'rect': list(rect), 'pourquoi': sous})
    for sol, y0, lg in (('trottoir', 320, 3), ('route', 323, 8), ('trottoir', 331, 3), ('cour', 334, 79), ('trottoir', 413, 3), ('route', 416, 8), ('trottoir', 424, 3), ('cour', 427, 85)):
        rects.append({'sol': sol, 'rect': [0, y0, 6, lg], 'pourquoi': "chantier de Belair, derrière la palissade ouest: " + ('terre battue entre deux rues' if sol == 'cour' else 'la rue y continue')})
    for sol, rect in (('trottoir', (42, 448, 3, 1)), ('route', (45, 448, 6, 1)), ('trottoir', (51, 448, 3, 1)),
                      ('trottoir', (114, 448, 3, 1)), ('route', (117, 448, 8, 1)), ('trottoir', (125, 448, 3, 1)),
                      ('trottoir', (188, 448, 3, 1)), ('route', (191, 448, 17, 1)), ('trottoir', (208, 448, 2, 1)),
                      ('trottoir', (224, 413, 1, 3)), ('route', (224, 416, 1, 8)), ('trottoir', (224, 424, 1, 3))):
        rects.append({'sol': sol, 'rect': list(rect), 'pourquoi': sous})
    sols_suite = [('par_zone', {'E': 'voie', 'Q': 'cour', 'G': 'place', 'V': 'place'}),
                  ('par_chemin', {'route': 'paves', 'rue': 'paves', 'chemin': 'dalles', 'sentier': 'dalles', 'voie': 'ballast', 'interieur': 'pierre'}),
                  ('par_parcelle', {p_['nom']: ('paves' if p_['nom'] in ('place de la Gare', 'parvis de la Gare')
                                                else 'dalles' if p_['nom'] == 'porche de la Gare'
                                                else 'sable' if p_['nom'] == 'terre-plein de la place' else 'paves-gris')
                                    for p_ in parcelles}),
                  ('rects', rects)]
    zones = {
        'E': {'nom': "L'emprise des voies (hors prototype)", 'acte': 9, 'couleur': '#C9C2B4',
              'poly': [[0, 224], [96, 224], [96, 256], [EMPRISE_EST, 256], [EMPRISE_EST, 316], [218, 316], [218, 302.75], [108, 302.75], [108, 306], [96, 306], [96, 309],
                       # Le passage de l'autorail dans la grille du quai 9 bis: une bande d'un mètre hors zone, au ras du quai,
                       # devant la voiture à l'arrêt et sur son trajet (x 49 à 88: un pilier mordait la caisse). Sans zone, ni grille ni marche: on monte et on descend de
                       # l'autorail, on ne va pas sur la voie.
                       # Le long du quai 9, la grille est à un mètre en retrait du bord (y 302,75 au lieu de 301,75): elle mordait la
                       # rame de 20 cm (règle des voies).
                       [PASSAGE_9BIS[1], 309], [PASSAGE_9BIS[1], 308], [PASSAGE_9BIS[0], 308],
                       [48.5, 281], [45, 281], [45, 320], [0, 320]]},
        'Q': {'nom': 'Le quai 9 bis, le quai 9 et la cour du siège', 'acte': 1, 'couleur': '#D8CBB0',
              'poly': [[45, 281], [48.5, 281], [48.5, 309], [96, 309], [96, 306], [108, 306], [108, 302.75], [218, 302.75], [218, 316],
                       [96, 316], [96, 314], [48.5, 314], [48.5, 319], [45, 319]]},
        'G': {'nom': 'La Gare: le hall, la place, les rues', 'acte': 1, 'couleur': '#E8D9B5',
              'poly': [[6, 320], [45, 320], [45, 319], [48.5, 319], [48.5, 314], [96, 314], [96, 316], [224, 316], [224, 448], [6, 448]]},
        'V': {'nom': 'La ville à venir (la suite du plan, hors jeu)', 'acte': 9, 'couleur': '#D9D3C5',
              'poly': [[224, 316], [256, 316], [256, 512], [0, 512], [0, 320], [6, 320], [6, 448], [224, 448]]}}
    bordures = {'habillages': {
        'grille': "grille de fer de la Compagnie: quai 9 bis, quai 9, cour du siège et emprise des voies; on voit au travers, on ne passe pas",
        'cloture': "palissade de chantier de Belair Promotion au bout des rues (la ville continue derrière): on voit au travers, on ne passe pas"},
                'rendus': ['grille', 'cloture'],
                'defaut': 'cloture', 'regle': {'E|Q': 'grille', 'E|G': 'grille', 'E|bord': 'grille', 'E|hors': 'grille', 'Q|E': 'grille', 'G|E': 'grille',
                                               'Q|hors': 'cloture', 'Q|bord': 'cloture', 'G|hors': 'cloture', 'G|bord': 'cloture',
                                               'G|V': 'cloture', 'V|G': 'cloture', 'Q|V': 'grille', 'V|Q': 'grille',
                                               'V|E': 'grille', 'E|V': 'grille', 'V|hors': 'cloture', 'V|bord': 'cloture'},
                 'exceptions': []}
    # La rangée s'ouvre au débouché des rues (Horloge, Terminus): un arbre y serait sur la chaussée. Celui qui frôle la rue des
    # Voyageurs recule de deux mètres au nord: rien au débouché du passage piéton; celui de la rue du Terminus de quatre: il barrait la sortie d'un immeuble. Le nom garde le y d'origine.
    rangee = [(y, y - LIEU_DY - {386.5: 2, 434.5: 4}.get(y - LIEU_DY, 0)) for y in ARBRES_BD if LIEU_CADRE[1] < y < LIEU_CADRE[1] + LIEU_CADRE[3]]
    arbres = [{'id': 'tilleul-bd-o-%d' % y_du_nom(nom), 'type': 'tilleul', 'x': 189.5, 'y': y,
               'pourquoi': "arbre d'alignement du boulevard de la Mirande, tous les 12 m sur le trottoir ouest, entre le boulevard et la contre-allée du Buffet: 1,5 m de pied jusqu'à la bordure, 4 m de trottoir libre derrière la rangée, où passe la foule; la rangée est cède la place au tram et à sa rampe (plan v2)"}
              for nom, y in rangee if not any(a <= y <= b for a, b in DEBOUCHES_BD)]
    arbres += [{'id': aid, 'type': 'tilleul', 'x': x, 'y': y - LIEU_DY, 'pourquoi': raison} for aid, x, y, raison in ARBRES_PLACE]
    arbres += [{'id': 'tilleul-bd-tp-%d' % y_du_nom(y), 'type': 'tilleul', 'x': 199.5, 'y': y, 'pourquoi': raison} for y, raison in ARBRES_TERRE_PLEIN]
    # Un arbre a son pied: 0,8 m au moins entre le milieu du tronc et une chaussée (le rendu y dessine sa grille).
    ilots = [r_[:4] for _, rs in REFUGES for r_ in rs]
    for a_ in arbres:
        for _, rs in CHAUSSEES:
            for x_, y_, w_, h_ in rs:
                d_ = math.hypot(max(x_ - a_['x'], 0, a_['x'] - x_ - w_), max(y_ - a_['y'], 0, a_['y'] - y_ - h_))
                if d_ < 0.8 and not any(q[0] + 0.8 <= a_['x'] <= q[0] + q[2] - 0.8 and q[1] + 0.8 <= a_['y'] <= q[1] + q[3] - 0.8 for q in ilots):
                    raise SystemExit("arbre « %s » (%g; %g): son tronc est à %.1f m d'une chaussée, il en faut 0,8" % (a_['id'], a_['x'], a_['y'], d_))
    points = [
        {'id': 'arrivee-9bis', 'nom': "quai 9 bis, descente de l'autorail", 'type': 'histoire', 'noeud': 'descente', 'x': 52, 'y': 311.5, 'acte': 1},
        {'id': 'consigne', 'nom': 'la consigne (coffre commun)', 'type': 'service', 'noeud': 'tete-quais', 'x': CONSIGNE[0], 'y': CONSIGNE[1] - LIEU_DY, 'acte': 1},
        {'id': 'kiosque', 'nom': 'le kiosque de Nanou', 'type': 'commerce', 'noeud': 'kiosque', 'x': 136, 'y': 372.7, 'acte': 1},
        {'id': 'boite-jaune', 'nom': 'la boîte aux lettres jaune (matin)', 'type': 'histoire', 'noeud': 'boite-jaune', 'x': 99.5, 'y': 350.5, 'acte': 1},
        {'id': 'guichet-badges', 'nom': 'le guichet des badges (siège)', 'type': 'histoire', 'noeud': 'siege', 'x': 40, 'y': 322, 'acte': 1},
        {'id': 'brasserie', 'nom': 'la Brasserie du Terminus', 'type': 'commerce', 'noeud': 'brasserie', 'x': 143, 'y': 370, 'acte': 1},
        {'id': 'dortoir', 'nom': 'le dortoir des cheminots (14 rue de la Lampisterie)', 'type': 'service', 'noeud': 'porte-cite-o', 'x': 127, 'y': 437.5, 'acte': 1},
        {'id': 'arret-gare', 'nom': "l'arrêt « Gare »", 'type': 'service', 'noeud': 'arret-gare', 'x': 208.5, 'y': 366, 'acte': 1}]
    reperes_liste = [{'id': 'tour-horloge', 'nom': "la tour de l'Horloge", 'x': 161, 'y': 335, 'h': 50, 'nature': 'clocher',
                      'raison': "repère de la Gare: 50 m, accolée au hall; elle se lit par le carillon, l'ombre et la carte plus que par l'image (10, ruse 7)"}]
    noeuds = {}
    for k, ((x, y), z, imp) in pn.items():
        d = {'x': round(x, 2), 'y': round(y - LIEU_DY, 2), 'zone': z}
        if imp:
            d['impasse'] = imp
        noeuds[k] = d
    aretes = []
    for a, b, c, n in pa:
        ar = {'a': a, 'b': b, 'classe': c, 'nom': n, 'verrou': None}
        ar.update(largeur_arete(pn[a][0], pn[b][0], c, n))
        if n == NOM_FILE_EST:
            ar['largeur'] = 4.1      # un peu plus que les traversées (4 m): la file reste une chaussée sous le passage peint
        if a in BD_FILE_OUEST and b in BD_FILE_OUEST:
            ar.update({'largeur': 6, 'trottoir': 4})
        if (a, b, c, n) in ARETES_TRAM:
            ar['largeur'] = LARGEUR_VOIE_TRAM
        if (a, b) in LARGEUR_ARETES:
            ar['largeur'] = LARGEUR_ARETES[(a, b)]
        if (pn[a][1] in 'GV' and pn[b][1] in 'GV') or (a, b) == ('porche-n', 'hall'):
            ar['peint'] = False      # le sol vient des parcelles (rues au cordeau, place, parvis, cour)
            ar.pop('largeur', None)  # la largeur aussi: une seule source par rue
            ar.pop('trottoir', None)
        aretes.append(ar)
    ressources = [dict(r_) for r_ in RESSOURCES]
    J = os.path.join
    with open(J(dehors, 'mobilier.json'), encoding='utf-8') as f:
        poses = [m_ for m_ in json.load(f)['meubles'] if not m_['id'].startswith(GEN_PREFIXES)]
    generes = mobilier_genere(bats, noeuds, arbres, poses)
    generes += palissades(bats + suites)
    generes += [{'id': 'ville-grille-' + a_['id'], 'type': 'grille-d-arbre', 'x': a_['x'], 'y': a_['y'], 'rotation': 0, 'acte': 1,
                 'pourquoi': "grille de fonte au pied d'un tilleul du boulevard: l'arbre boit et respire sous le pavé, on marche dessus"}
                for a_ in arbres if a_['id'].startswith('tilleul-bd-')]
    generes += mobilier_densite(bats, noeuds, [(m_['x'], m_['y']) for m_ in poses + generes + arbres], [(m_['x'], m_['y']) for m_ in poses + generes if _est_plein(m_['type'])])
    quartiers = [module.quartier(sys.modules[__name__]) for module in modules_de_quartier()]
    ville = [{'id': 'ville-' + i, 'type': ty, 'x': x, 'y': y, 'rotation': ro, 'pourquoi': pq, 'acte': 9} for i, ty, x, y, ro, pq in POSES_VILLE]
    donnees = {'batiments': bats, 'arbres': arbres, 'poses': poses, 'generes': generes, 'rails': rails, 'parcelles': parcelles,
               'points': points, 'noeuds': noeuds, 'aretes': aretes, 'zones': zones, 'ressources': ressources}
    if not ecrire:
        return donnees
    # Les quartiers bâtis s'ajoutent à la Gare: chacun est un module de `quartiers/` qui rend ses éléments.
    bats, noeuds = bats + suites, dict(noeuds)
    liaisons, conditions = [], dict(CONDITIONS)
    for q in quartiers:
        bats, rails, aretes, points = bats + q['batiments'], rails + q['rails'], aretes + q['aretes'], points + q['points']
        noeuds.update(q['noeuds'])
        ville, liaisons = ville + q['meubles'], liaisons + q['liaisons']
        zones.update(q['zones'])
        bordures['habillages'].update(q['habillages'])
        bordures['rendus'] += [h for h in q['habillages'] if h not in bordures['rendus']]
        bordures['regle'].update(q['regle'])
        bordures['exceptions'] += q['exceptions']
        dict(sols_suite)['par_zone'].update(q['sols_zones'])
        dict(sols_suite)['rects'].extend(q['rects'])
        conditions.update(q['conditions'])
    ecrire_mobilier(J(dehors, 'mobilier.json'), poses, generes + ville)
    if conditions:
        _ecrire_liste(J(dehors, 'conditions.json'), [], 'conditions', dict(sorted(conditions.items())), [])
    _ecrire_liste(J(dehors, 'batiments.json'), [], 'batiments', bats, [])
    _ecrire_liste(J(dehors, 'eau-et-rail.json'), [' "eaux": []', ' "plans_eau": []'], 'rails', rails, [('ouvrages', []), ('voies_hautes', voies_hautes())])
    _ecrire_liste(J(dehors, 'sols.json'), [], 'parcelles', parcelles, sols_suite)
    _ecrire_liste(J(dehors, 'nature.json'), [' "vegetation": []'], 'arbres', arbres,
                  [('ressources', ressources), ('type_ressource', {'fouille': 'point-de-fouille', 'bois': 'branches'}), ('peche_lieu', [])])
    _ecrire_liste(J(dehors, 'reperes.json'), [' "reperes": [\n%s\n ]' % ',\n'.join('  ' + json.dumps(_js(r_), ensure_ascii=False) for r_ in reperes_liste)],
                  'points_interet', points, [('points_nommes', [
        {'id': 'consigne', 'x': CONSIGNE[0], 'y': CONSIGNE[1] - LIEU_DY, 'role': 'poste', 'qui': None,
         'pourquoi': "devant la malle commune de la consigne, à la tête du quai 9: on y pose les valises en descendant de l'autorail"}])])
    _ecrire_liste(J(dehors, 'zones.json'), [], 'zones', zones, [('bordures', bordures)])
    _ecrire_liste(J(dehors, 'chemins.json'), [], 'noeuds', noeuds, [('aretes', aretes)] + ([('liaisons', liaisons)] if liaisons else []) + [('verrous', {})])
    print('prototype écrit: %d bâtiments, %d voies, %d parcelles, %d nœuds, %d arêtes, %d meubles posés, %d générés' % (
        len(bats), len(rails), len(parcelles), len(noeuds), len(aretes), len(poses), len(generes) + len(ville)))
    return donnees


# ---------------------------------------------------------------------------
# 13. Densité: « grande, jamais vide » (cahier 12-densite.md, CA-H17 à CA-H19)
# ---------------------------------------------------------------------------
# La mesure lit ce que le prototype exporte (mobilier, points d'intérêt, ressources, bâtiments, graphe à pied) et
# la foule (`donnees-src/lieux/hautefonte/foule.json`, lue sans y toucher). Tout est en coordonnées du lieu.
# C'est un contrôle: chaque dépassement d'un seuil du cahier est signalé avec ses coordonnées; un vide voulu se
# déclare dans VIDES_VOULUS, un dépassement accepté dans EXCEPTIONS_DENSITE, chacun avec sa raison. Une exception
# qui ne couvre plus rien est une erreur (comme au contrôle de cohérence).
#
# Ce que chaque élément apporte (cahier 1.2 et 1.5): VOIR, FAIRE, INTERAGIR, et son état:
#   « actif »: le moteur le sait faire aujourd'hui dans ce lieu (brique et données présentes);
#   « attente »: il attend une brique nouvelle (read, listen, feed, wait, browse) ou une donnée du lieu (commerce,
#   étape de quête, fiche de jeu). Il est posé et compté dans la mesure « plan »; la mesure « moteur » ne compte
#   que les actifs. Les deux sont écrites dans plan.md.
# Accord du client du 2026-12-29 (question 68): vitrines, clients des terrasses et mobilier neuf comptent, et tout se lit à
# son heure. Aucun seuil n'a bougé; rien d'autre n'entre dans la mesure sans un nouvel accord.
# Les seuils (cahier 1.3): type: (VOIR, FAIRE, INTERAGIR, trajet max sans rencontre, plus grand vide, rayon du FAIRE).
SEUILS_DENSITE = {
    'place': (6, 2, 4, 12, 8, None),
    'boulevard': (5, 1, 3, 15, 9, None),
    'rue-commercante': (6, 2, 5, 8, 6, None),
    'rue-secondaire': (3, 1, 2, 20, 9, 20),       # FAIRE: un dans les 20 m de marche
    'cour': (3, 1, 2, 15, 8, None),
    'quai-gare': (4, 1, 2, 20, 9, None),
    'berge': (3, 1, 2, 25, 12, 30),
    'parc': (3, 1, 2, 30, 15, 30),
}
NOM_ENDROIT = {'place': 'place', 'boulevard': 'boulevard', 'rue-commercante': 'rue commerçante',
               'rue-secondaire': 'rue secondaire', 'cour': "cour d'îlot", 'quai-gare': 'hall et quai de gare',
               'berge': 'berge et halage', 'parc': 'parc'}
# 7 h, 19 h 15 et 20 h 45 (relecture DU02): les bords du jour, quand les commerces ouvrent et ferment. Avant 21 h, les seuils
# de jour s'appliquent.
HEURES_DENSITE = [('7 h', 420), ('8 h 15', 495), ('12 h 15', 735), ('15 h', 900), ('18 h', 1080), ('19 h 15', 1155), ('20 h 45', 1245), ('22 h', 1320)]
NUIT_DES = 1260                    # 21 h: règle de nuit (cahier 1.3)
CADRE_TRAVERS, CADRE_PROF = 9.0, 6.6
PORTEE_FAIRE, PORTEE_VOIR = 4.0, 8.0
RAYON_CREUX = 6.6                  # au-delà, aucun élément dans le disque inscrit au cadre
FOULE_ACTIVE = 0.3
# Endroits typés du prototype (lieu), dans l'ordre: le premier qui contient une case la classe; ailleurs, rue
# secondaire. Rectangles (x, y, l, p) en coordonnées du lieu.
ENDROITS = [
    ('place', 'parvis de la Gare', (96, 330, 60, 14)),
    ('place', 'place de la Gare', (96, 344, 50, 40)),
    ('quai-gare', 'porche de la Gare (salle des pas perdus)', (117, 316, 8, 14)),
    ('quai-gare', 'quai 9 et sa tête', (96, 301.75, 122, 14.25)),
    ('rue-commercante', 'rue de la Lampisterie', (114, 384, 14, 88)),
    ('boulevard', 'boulevard de la Mirande et contre-allée du Buffet', (176, 316, 32, 156)),
    ('cour', 'cour de la loge (îlot des Aiguilleurs est)', (63, 343, 12, 61)),
    ('cour', 'cour de la Cité des cheminots', (140, 439, 16, 21)),
]
# Vides voulus (cahier 4.1): exclus de la mesure, chacun avec sa raison.
VIDES_VOULUS = [
    ('quai 9 bis', (48.5, 309, 47.5, 5),
     "« personne n'y passe » (HF/03): la coulisse de la Petite Ligne; son calme fait éclater la rame de la voie 9 à 4 m (cahier 4.1). Ses repères (banc, lanternes, avis, horloge) restent posés"),
    ('chaussée du tram, Ceinture', (204.5, 357, 3, 91),
     "le tram passe: rien n'y est posé, rien n'y compte (cahier 4.1)"),
    ('chaussée du tram, Rapide', (200.5, 357, 3, 9),
     "la voie de la Rapide au pied de la rampe, jusqu'au bout du quai de l'arrêt: le tram y rebrousse (cahier 4.1)"),
]
# Dépassements acceptés: (type d'endroit, rectangle où il tombe, mesure « vide » | « trajet » | « cadres », raison).
EXCEPTIONS_DENSITE = []
BRIQUES_FAIRE = {'shop', 'harvest', 'gather', 'perform', 'skittles', 'repair', 'relieve', 'cook', 'craft'}
BRIQUES_INTERAGIR = {'sit', 'open', 'store', 'sleep', 'mirror', 'travel'}
BRIQUES_NOUVELLES = {'read', 'listen', 'feed', 'wait', 'browse'}      # VOIR et INTERAGIR (cahier 1.5): le moteur les a depuis
# Briques existantes qui demandent une donnée du lieu que Hautefonte n'a pas encore (commerce, fiche de jeu).
BRIQUES_DONNEE_DU_LIEU = {'shop': 'un commerce de Hautefonte (gabarit commerce)',
                          'gather': "une fiche d'étal de Hautefonte",
                          'skittles': 'une fiche de jeu de la cour (gabarit jeu-de-cafe)'}
# Ce que le type de meuble apporte quand sa fiche ne le dit pas par ses briques (détail lisible, brique attendue).
# type: (voir, faire, interagir, ce qu'il attend ou None, ce que c'est). « brique x »: une brique nouvelle du cahier.
DENSITE_TYPE = {
    'panneau-d-affichage': (1, 0, 1, 'brique read', "affiche, colonne, avis, horaires: on lit"),
    'poteau-indicateur': (1, 0, 1, 'brique read', "plan du quartier, poteau d'arrêt: on lit"),
    'ardoise-de-boutique': (1, 0, 1, 'brique read', 'ardoise du jour: on lit le plat et le besoin du jour'),
    'ardoise-a-craie': (1, 0, 1, 'brique read', 'ardoise du jour: on lit'),
    'journal': (1, 0, 1, 'brique read', 'manchette du jour: on lit'),
    'horloge-murale': (1, 0, 0, None, "horloge: l'heure se lit"),
    'pendule': (1, 0, 0, None, "horloge: l'heure se lit"),
    'corde-a-linge': (1, 0, 0, None, 'linge qui bat'),
    'caisse-de-legumes': (1, 0, 0, None, 'cagette garnie, détail lisible'),
    'guichet-de-halte': (1, 1, 1, 'la donnée du guichet (coffre commun de la consigne)', 'guichet: on y dépose'),
    'etal-de-tourte': (1, 0, 0, None, 'étal garni'),
    'brasero': (1, 1, 1, 'un commerce de Hautefonte (marchand de marrons, E13)', 'braises et fumée, on achète un cornet'),
    # Mobilier de ville (H0m): fiches sans brique de la rue pour l'instant (cahier 1.5: les briques nouvelles donnent
    # VOIR et INTERAGIR); leurs fiches proposées sont dans plan/fiches-rue/.
    # Question 68 (accord du client, 2026-12-29): les types neufs qui ont pris la place d'un type déjà compté ci-dessus.
    'horloge-sur-pied': (1, 0, 0, None, "horloge de rue: l'heure se lit, comme les horloges de façade"),
    'etal-de-tourtes': (1, 0, 0, None, "étal garni: remplace « etal-de-tourte »"),
    'etal-de-la-boulangerie': (1, 0, 0, None, 'étal garni de pains'),
    'etal-de-marche': (1, 0, 0, None, 'étal garni'),
    'colonne-d-affiches': (1, 0, 1, 'brique read (fiche proposée: plan/fiches-rue/)', "colonne d'affiches: on lit (E21)"),
    'abri-de-tram': (1, 0, 1, 'brique wait (fiche proposée: plan/fiches-rue/)', "abri du tram: on attend la rame (E23)"),
    'fiacre': (1, 0, 1, 'brique feed (fiche proposée: plan/fiches-rue/)', "fiacre attelé: le cheval vit, on lui donne une carotte"),
}
# Par identifiant (préfixe terminé par « - » ou identifiant entier): ce que la fiche du type ne dit pas.
DENSITE_ID = {
    'caisse-tout-a-un-euro': (1, 1, 1, "une fiche de ressource « caisse tout à 1 € » (brique harvest existante, E45)", 'on fouille la caisse'),
    'etal-lampisterie': (1, 0, 1, 'brique browse', 'lampes de table en vente sur le trottoir'),
    # DU04: au boulevard, on ne fait que sentir les pots; les seaux de la Lampisterie se cueillent, leur brique le dit.
    'fleuriste-': (1, 0, 0, None, 'fleurs du fleuriste, détail lisible'),
}
# Points d'intérêt de l'histoire: ce qu'ils apportent et ce qu'ils attendent.
DENSITE_POINT = {'commerce': (1, 1, 1, 'un commerce de Hautefonte'), 'histoire': (0, 1, 1, "l'étape de quête"),
                 'service': (0, 1, 1, 'la donnée du service')}
# Heures d'activité (minutes de jeu) des éléments qui en ont une: identifiant ou préfixe d'identifiant,
# puis une ou plusieurs plages. Le guichet des badges: ce que dit l'objectif de quête (`le-bureau-512`), 8 h 30 à 18 h, pause de 12 h à 13 h.
HORAIRES_DENSITE = {'kiosque': [(330, 1260)], 'brasserie': [(420, 1380)], 'terrasse-': [(420, 1380)],
                    'arret-': [(300, 1440)], 'guichet-badges': [(510, 720), (780, 1080)]}
# Le dimanche, Nanou ferme à 13 h (habitants/nanou.json).
DIMANCHE_DENSITE = {'kiosque': [(360, 780)]}


def _fiches_meubles():
    d = os.path.join(JEU, 'donnees', 'commun', 'meubles')
    out = {}
    for f in os.listdir(d):
        if f.endswith('.json'):
            with open(os.path.join(d, f), encoding='utf-8') as fh:
                j = json.load(fh)
            out[f[:-5]] = [b.get('brick') for b in j.get('bricks', [])]
    return out


def _commerces_des_meubles():
    """Le commerce que chaque type de meuble ouvre: il n'apporte rien quand ce commerce est fermé."""
    d = os.path.join(JEU, 'donnees', 'commun', 'meubles')
    out = {}
    for f in os.listdir(d):
        if f.endswith('.json'):
            with open(os.path.join(d, f), encoding='utf-8') as fh:
                out[f[:-5]] = [b['shop'] for b in json.load(fh).get('bricks', []) if b.get('brick') == 'shop']
    return out


def apport_element(typ, briques, ident=''):
    """(voir, faire, interagir, état, ce qui manque) d'un meuble: sa fiche, puis DENSITE_TYPE, puis DENSITE_ID."""
    v = f = i = 0
    manque = []
    for b in briques:
        if b == 'perform' and len(briques) > 1:
            continue                             # « Jouer ici » s'efface sans instrument en main (`inert`): un banc sert à s'asseoir
        if b in BRIQUES_FAIRE:
            f, i = 1, 1
        elif b in BRIQUES_INTERAGIR:
            i = 1
        elif b in BRIQUES_NOUVELLES:
            v, i = (0 if b == 'wait' else 1), 1      # un quai où l'on attend n'est pas quelque chose à voir
        if b in BRIQUES_DONNEE_DU_LIEU:
            manque.append(BRIQUES_DONNEE_DU_LIEU[b])
    ajouts = [DENSITE_TYPE[typ]] if typ in DENSITE_TYPE else []
    ajouts += [val for cle, val in DENSITE_ID.items() if ident == cle or (cle.endswith('-') and ident.startswith(cle))]
    for dv, df, di, attend, _ in ajouts:
        v, f, i = max(v, dv), max(f, df), max(i, di)
        if attend:
            manque.append(attend)
    return v, f, i, ('attente' if manque else 'actif'), manque


JOUR_DENSITE = 'tuesday'            # la mesure se fait un mardi: un jour de semaine ordinaire
_JOUR = [JOUR_DENSITE]              # le jour en cours de mesure: `lectures_densite` le met au dimanche, puis le rend


def _vrai_a(condition, minute):
    """Une condition de présence (`quand` d'un meuble) à cette minute d'un mardi."""
    k = condition['type']
    if k == 'time_is':
        a, b = condition['from'], condition['to']
        return a <= minute < b if a < b else (minute >= a or minute < b)
    if k == 'weekday_is':
        return _JOUR[0] in condition['weekdays']
    if k == 'not':
        return not _vrai_a(condition['condition'], minute)
    if k in ('any', 'all'):
        return (any if k == 'any' else all)(_vrai_a(c, minute) for c in condition['conditions'])
    raise SystemExit('densité: condition de présence inconnue « %s »' % k)


def _heures_commerces():
    d = os.path.join(JEU, 'donnees-src', 'lieux', 'hautefonte', 'commerces')
    out = {}
    for f in os.listdir(d):
        with open(os.path.join(d, f), encoding='utf-8') as fh:
            j = json.load(fh)
        out[j['id']] = {'type': 'time_is', 'from': j['hours']['from'], 'to': j['hours']['to']}
    return out


def _actif_a(e, minute):
    """Là et ouvert à cette minute (cahier 1.2, règle 1): son `quand`, les heures de son commerce, ou les siennes."""
    if any(not _vrai_a(c, minute) for c in e.get('quand', ())):
        return False
    for cle, plages in {**HORAIRES_DENSITE, **(DIMANCHE_DENSITE if _JOUR[0] == 'sunday' else {})}.items():
        if e['id'] == cle or (cle.endswith('-') and e['id'].startswith(cle)):
            return any(h0 <= minute < h1 for h0, h1 in plages)
    return True


def _vivant():
    """Vitrines et clients relevés dans le jeu (`outils/densite-vivante.ts`, `pnpm densite:vivante`)."""
    with open(os.path.join(ICI, 'vivant-densite.json'), encoding='utf-8') as f:
        return json.load(f)


# Une vitrine s'éclaire de 6 h à 21 h (`CITY_SETTINGS.night`), et tant qu'est ouvert le commerce tenu là; éteinte, elle ne se
# lit plus. Immeuble: commerce.
VITRINES_TENUES = {'brasserie': 'brasserie-du-terminus'}


def elements_densite(proto, etape=False):
    """Les éléments comptés: meubles posés, ressources, points d'intérêt, portes d'intérieur (lieu). `etape`: avec les points
    de l'histoire, qui n'apportent rien avant ni après leur étape (relecture DU05)."""
    fiches, commerces, heures = _fiches_meubles(), _commerces_des_meubles(), _heures_commerces()
    out = []
    for m_ in proto['poses'] + proto['generes'] + proto['arbres']:
        v, f, i, etat, manque = apport_element(m_['type'], fiches.get(m_['type'], []), m_['id'])
        quand = CONDITIONS[m_['quand']]['when'] if m_.get('quand') else []
        quand = quand + [heures[c] for c in commerces.get(m_['type'], []) if c in heures]
        out.append({'id': m_['id'], 'type': m_['type'], 'x': m_['x'], 'y': m_['y'], 'v': v, 'f': f, 'i': i,
                    'etat': etat, 'manque': manque, 'quand': quand})
    for r_ in proto['ressources']:
        out.append({'id': r_['id'], 'type': 'ressource-' + r_['nature'], 'x': r_['x'], 'y': r_['y'], 'v': 0, 'f': 1, 'i': 1,
                    'etat': 'actif', 'manque': []})
    for p_ in proto['points']:
        if p_['type'] == 'histoire' and not etape:
            continue
        v, f, i, manque = DENSITE_POINT[p_['type']]
        out.append({'id': p_['id'], 'type': 'point-' + p_['type'], 'x': p_['x'], 'y': p_['y'], 'v': v, 'f': f, 'i': i,
                    'etat': 'attente', 'manque': [manque]})
    # Vitrines garnies (question 68, accord du client du 2026-12-29): celles que le jeu dessine, faces sud et ouest; les
    # autres tournent le dos à la caméra (cahier 1.2, règle 5). Elles remplacent l'estimation « une tous les 6,5 m ». Un seul
    # type pour tous les genres: la règle de diversité garde sa force. Celles qui donnent sur un sol où l'on ne va pas ne
    # comptent pas.
    vivant, sol = _vivant(), grille_densite(proto)
    ouvertes = {'type': 'time_is', 'from': 360, 'to': 1260}
    for w in vivant['vitrines']:
        if (int(w['x']), int(w['y'])) not in sol:
            continue
        tenue = next((heures[c] for b, c in VITRINES_TENUES.items() if w['id'].startswith(b + '-')), None)
        quand = [{'type': 'any', 'conditions': [ouvertes] + ([tenue] if tenue else [])}]
        out.append({'id': 'vitrine-' + w['id'], 'type': 'devanture', 'x': w['x'], 'y': w['y'], 'v': 1, 'f': 0, 'i': 0,
                    'etat': 'actif', 'manque': [], 'quand': quand})
    # Clients des terrasses, assis à l'heure mesurée (question 68).
    for minute, assis in vivant['dimanche' if _JOUR[0] == 'sunday' else 'clients'].items():
        for k, c in enumerate(assis):
            out.append({'id': 'client-%s-%d' % (minute, k), 'type': 'client-de-terrasse', 'x': c['x'], 'y': c['y'], 'v': 1, 'f': 0,
                        'i': 0, 'etat': 'actif', 'manque': [], 'quand': [{'type': 'time_is', 'from': int(minute), 'to': int(minute) + 1}]})
    for b in proto['batiments']:
        if b.get('interieur') and b['porte']:
            out.append({'id': 'porte-' + b['id'], 'type': 'porte-interieur', 'x': b['porte'][0], 'y': b['porte'][1],
                        'v': 0, 'f': 0, 'i': 1, 'etat': 'actif', 'manque': []})
    return [e for e in out if e['v'] or e['f'] or e['i']]


def _densite_foule(zone, minute):
    keys = zone['keys']
    if minute <= keys[0]['minute']:
        return keys[0]['density']
    for a, b in zip(keys, keys[1:]):
        if a['minute'] <= minute <= b['minute']:
            t = (minute - a['minute']) / max(1, b['minute'] - a['minute'])
            return a['density'] + t * (b['density'] - a['density'])
    return keys[-1]['density']


def couloirs_foule(noeuds):
    """Couloirs de foule (foule.json, lecture seule): polyligne, bande des trottoirs, zone horaire."""
    chemin_f = os.path.join(JEU, 'donnees-src', 'lieux', 'hautefonte', 'foule.json')
    if not os.path.exists(chemin_f):
        return [], {}
    with open(chemin_f, encoding='utf-8') as f:
        j = json.load(f)
    out = []
    for cid, c in j.get('corridors', {}).items():
        pts_ = [(noeuds[n]['x'], noeuds[n]['y']) for n in c['nodes'] if n in noeuds]
        if len(pts_) < 2:
            continue
        rw = c.get('roadway', 0)
        sw = c.get('sidewalk', None)
        segs = []
        for k, (a, b) in enumerate(zip(pts_, pts_[1:])):
            r0 = rw[k] if isinstance(rw, list) and k < len(rw) else (rw if not isinstance(rw, list) else 0)
            s0 = sw[k] if isinstance(sw, list) and k < len(sw) else (sw if sw is not None and not isinstance(sw, list) else None)
            if r0 and s0:
                segs.append((a, b, r0 / 2, r0 / 2 + s0))
            else:
                segs.append((a, b, 0.0, c['width'] / 2))
        out.append({'id': cid, 'zone': c['zone'], 'segs': segs})
    return out, j.get('zones', {})


def _dans_rect_l(p, r):
    return r[0] <= p[0] < r[0] + r[2] and r[1] <= p[1] < r[1] + r[3]


def grille_densite(proto):
    """Cases marchables du prototype (atteignables à pied depuis la place), leur type d'endroit et leur vide voulu."""
    X0, Y0, W, H = LIEU_CADRE
    zones_ = [z['poly'] for k, z in proto['zones'].items() if z['acte'] < 9]
    pleins = [b['rect'] for b in proto['batiments'] if b['porte'] is not None]
    rails_ = [r_['pts'] for r_ in proto['rails'] if not r_['id'].startswith('tram-')]
    marche = set()
    for y in range(Y0, Y0 + H):
        for x in range(X0, X0 + W):
            p = (x + 0.5, y + 0.5)
            if not any(dans_poly(p, z) for z in zones_):
                continue
            if any(_dans_rect_l(p, r) for r in pleins):
                continue
            if any(d_poly(p, rp) < 1.6 for rp in rails_):
                continue
            marche.add((x, y))
    # atteignables depuis la place (une cour fermée n'est pas du sol marchable)
    dep = (int(proto['noeuds']['place']['x']), int(proto['noeuds']['place']['y']))
    vus, pile = {dep}, [dep]
    while pile:
        x, y = pile.pop()
        for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if q in marche and q not in vus:
                vus.add(q)
                pile.append(q)
    cases = {}
    for (x, y) in vus:
        p = (x + 0.5, y + 0.5)
        vv = next((nom for nom, r, _ in VIDES_VOULUS if _dans_rect_l(p, r)), None)
        typ = next((t for t, _, r in ENDROITS if _dans_rect_l(p, r)), 'rue-secondaire')
        cases[(x, y)] = (typ, vv)
    return cases


LAMPES_DE_FAMILLE = {'reverbere': 5.2, 'lampe': 3.6, 'applique': 3.4}      # `INK_SETTINGS.lampFamilies` (m)
RAYON_BRAISE = 2.2                                                         # `INK_SETTINGS.emberLamp` (m)


def lampes_densite(proto):
    """Ce qui éclaire le sol: (x, y, rayon, quand). Le rayon est celui du modèle livré; les fenêtres et les vitrines n'y sont pas."""
    with open(os.path.join(JEU, 'assets', 'commun', 'decors', 'decors.json'), encoding='utf-8') as fh:
        modeles = json.load(fh)['models']
    out = []
    for m_ in proto['poses'] + proto['generes']:
        with open(os.path.join(JEU, 'donnees', 'commun', 'meubles', m_['type'] + '.json'), encoding='utf-8') as fh:
            mod = modeles.get(json.load(fh)['model'], {})
        rayon = mod.get('light', {}).get('radius') or LAMPES_DE_FAMILLE.get(mod.get('family'))
        if rayon is None and 'brasero' in m_['type']:
            rayon = RAYON_BRAISE
        if rayon:
            out.append((m_['x'], m_['y'], rayon, CONDITIONS[m_['quand']]['when'] if m_.get('quand') else []))
    return out


def nuit_eclairee(proto):
    """Part des centres qui tiennent à 22 h si l'on ne garde que ce qu'une lampe éclaire (relecture VH02). À côté du tableau: la
    règle de nuit du cahier ne demande pas la lumière, elle ne change pas."""
    lib, minute = HEURES_DENSITE[-1]
    lampes = [q for q in lampes_densite(proto) if all(_vrai_a(c, minute) for c in q[3])]
    res = mesurer_densite(proto, garder=lambda e: any(math.hypot(e['x'] - x, e['y'] - y) <= r_ for x, y, r_, _ in lampes))
    return {typ: (t_['ok'], t_['centres']) for typ, t_ in res['heures'][lib][2].items()}


def mesurer_densite(proto, seulement_actifs=False, garder=lambda e: True, etape=False, heures=None, avec_foule=True, change=lambda e: e):
    elems = [change(e) for e in elements_densite(proto, etape) if (e['etat'] == 'actif' or not seulement_actifs) and garder(e)]
    # Ce qui n'a plus rien à voir ni à faire (déjà pris) ne comble pas un vide.
    elems = [e for e in elems if e['v'] or e['f'] or e['i']]
    cases = grille_densite(proto)
    couloirs, zones_foule = couloirs_foule(proto['noeuds']) if avec_foule else ([], {})
    # bande de chaque couloir, une fois
    bande = {}
    for c in couloirs:
        s_ = set()
        for a, b, d0, d1 in c['segs']:
            x0, x1 = int(min(a[0], b[0]) - d1 - 1), int(max(a[0], b[0]) + d1 + 1)
            y0, y1 = int(min(a[1], b[1]) - d1 - 1), int(max(a[1], b[1]) + d1 + 1)
            for y in range(y0, y1 + 1):
                for x in range(x0, x1 + 1):
                    if (x, y) in cases:
                        d = d_seg((x + 0.5, y + 0.5), a, b)
                        if d0 - 0.5 <= d <= d1:
                            s_.add((x, y))
        bande[c['id']] = s_
    # distance de chaque case au plus proche élément (sans horaire), par paquets de 8 m
    seau = {}
    for e in elems:
        seau.setdefault((int(e['x'] // 8), int(e['y'] // 8)), []).append(e)

    def proches(p, r):
        out = []
        for gx in range(int((p[0] - r) // 8), int((p[0] + r) // 8) + 1):
            for gy in range(int((p[1] - r) // 8), int((p[1] + r) // 8) + 1):
                out += seau.get((gx, gy), [])
        return out

    res = {'heures': {}, 'cases': cases, 'elements': elems}
    graphe_ = proto['aretes']
    noeuds = proto['noeuds']
    for lib, minute in heures or HEURES_DENSITE:
        nuit = minute >= NUIT_DES
        actifs = [c for c in couloirs if c['zone'] in zones_foule and _densite_foule(zones_foule[c['zone']], minute) >= FOULE_ACTIVE]
        foule = set()
        seau_foule = {}
        for c in actifs:
            foule |= bande[c['id']]
            for a, b, _, _ in c['segs']:
                n = max(1, int(dist(a, b)))
                for k in range(n):
                    q = (a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)
                    seau_foule.setdefault((int(q[0] // 8), int(q[1] // 8)), []).append(q)
        R = {}
        for (x, y), (typ, vv) in cases.items():
            if vv:
                continue
            if (x, y) in foule:
                R[(x, y)] = 0.0
                continue
            p = (x + 0.5, y + 0.5)
            best = 99.0
            for rr in (8, 16, 32, 64):
                for e in proches(p, rr):
                    if _actif_a(e, minute):
                        best = min(best, math.hypot(e['x'] - p[0], e['y'] - p[1]))
                if best <= rr:
                    break
            R[(x, y)] = best
        par_type = {}
        for (x, y), r in R.items():
            typ = cases[(x, y)][0]
            t_ = par_type.setdefault(typ, {'vide': (-1, None), 'creux': [], 'centres': 0, 'ok': 0, 'manque': {}})
            if r > t_['vide'][0]:
                t_['vide'] = (r, (x + 0.5, y + 0.5))
            if r > RAYON_CREUX:
                t_['creux'].append((x, y))
        # surface creuse: plus grande composante par type
        for typ, t_ in par_type.items():
            reste, best = set(t_['creux']), []
            while reste:
                s0 = reste.pop()
                comp, pile = [s0], [s0]
                while pile:
                    x, y = pile.pop()
                    for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                        if q in reste:
                            reste.discard(q)
                            comp.append(q)
                            pile.append(q)
                if len(comp) > len(best):
                    best = comp
            t_['creux_max'] = best
        # cadres, centres tous les 2 m
        for (x, y), (typ, vv) in cases.items():
            if vv or x % 2 or y % 2:
                continue
            p = (x + 0.5, y + 0.5)
            sv, sf, si, sr = SEUILS_DENSITE[typ][:3] + (SEUILS_DENSITE[typ][5],)
            voir_t, faire, inter = {}, 0, 0
            for e in proches(p, max(12, sr or 0)):
                if not _actif_a(e, minute):
                    continue
                dx, dy = e['x'] - p[0], e['y'] - p[1]
                dans = abs((dx + dy) * 0.7071) <= CADRE_TRAVERS and abs((dx - dy) * 0.7071) <= CADRE_PROF
                if dans and e['v']:
                    voir_t[e['type']] = voir_t.get(e['type'], 0) + 1
                if dans and e['i']:
                    inter += 1
                if e['f'] and (dans or (sr and math.hypot(dx, dy) <= sr)):
                    faire += 1
            V = sum(voir_t.values())
            voir = sum(min(c_, max(c_ / 2, V - c_)) for c_ in voir_t.values())
            lg = 0
            for gx in range(int((p[0] - 12) // 8), int((p[0] + 12) // 8) + 1):
                for gy in range(int((p[1] - 12) // 8), int((p[1] + 12) // 8) + 1):
                    for q in seau_foule.get((gx, gy), []):
                        dx, dy = q[0] - p[0], q[1] - p[1]
                        if abs((dx + dy) * 0.7071) <= CADRE_TRAVERS and abs((dx - dy) * 0.7071) <= CADRE_PROF:
                            lg += 1
            voir += min(2, lg // 6)
            if nuit:
                sv, sf, si = -(-sv // 2), (sf if typ in ('place', 'rue-commercante') else 0), 1
            t_ = par_type.setdefault(typ, {'vide': (-1, None), 'creux': [], 'creux_max': [], 'centres': 0, 'ok': 0, 'manque': {}})
            t_['centres'] += 1
            manque = [n_ for n_, ok in (('voir', voir >= sv), ('faire', faire >= sf), ('interagir', inter >= si)) if not ok]
            if not manque:
                t_['ok'] += 1
            for n_ in manque:
                t_['manque'].setdefault(n_, []).append(p)
        # trajet sans rencontre, sur le graphe à pied échantillonné tous les 1 m
        def rencontre(q):
            c_ = (int(q[0]), int(q[1]))
            if c_ not in cases or cases[c_][1]:
                return None                          # hors du sol mesuré ou vide voulu: coupe le trajet
            nv = 1 if c_ in foule else 0
            for e in proches(q, PORTEE_VOIR):
                if not _actif_a(e, minute):
                    continue
                d = math.hypot(e['x'] - q[0], e['y'] - q[1])
                if (e['f'] or e['i']) and d <= PORTEE_FAIRE:
                    return True
                if e['v'] and d <= PORTEE_VOIR:
                    nv += 1
            return nv >= 2
        # Un trajet sans rencontre reste dans un même type d'endroit (il se compare au seuil de ce type): il se
        # coupe à une rencontre, à un vide voulu et au passage d'un type à l'autre.
        runs = []        # (longueur, type, point de départ, point d'arrivée, touche a, touche b, arête)
        libres = []      # arêtes entièrement libres et d'un seul type: (a, b, longueur, type)
        for ar in graphe_:
            a, b = noeuds[ar['a']], noeuds[ar['b']]
            pa_, pb_ = (a['x'], a['y']), (b['x'], b['y'])
            n = max(1, int(round(dist(pa_, pb_))))
            ech = [(pa_[0] + (pb_[0] - pa_[0]) * t / n, pa_[1] + (pb_[1] - pa_[1]) * t / n) for t in range(n + 1)]
            st = [rencontre(q) for q in ech]
            ty = [cases[(int(q[0]), int(q[1]))][0] if (int(q[0]), int(q[1])) in cases else None for q in ech]
            k = 0
            while k <= n:
                if st[k] is False:
                    j_ = k
                    while j_ + 1 <= n and st[j_ + 1] is False and ty[j_ + 1] == ty[k]:
                        j_ += 1
                    if k == 0 and j_ == n:
                        libres.append((ar['a'], ar['b'], n, ty[k]))
                    else:
                        runs.append((j_ - k, ty[k], ech[k], ech[j_], k == 0, j_ == n, ar))
                    k = j_ + 1
                else:
                    k += 1
        # chaînage: un bout libre au départ ou à l'arrivée d'une arête se prolonge par les arêtes libres du même type
        adj = {}
        for a, b, n, typ in libres:
            adj.setdefault((a, typ), []).append((b, n))
            adj.setdefault((b, typ), []).append((a, n))

        @functools.lru_cache(maxsize=None)
        def plus_long(nd, typ, vus, prof=0):
            best_ = (0, None)
            if prof > 10:
                return best_
            for nb, n in adj.get((nd, typ), []):
                if nb in vus:
                    continue
                lg_, fin = plus_long(nb, typ, vus | frozenset([nb]), prof + 1)
                if n + lg_ > best_[0]:
                    best_ = (n + lg_, fin or (noeuds[nb]['x'], noeuds[nb]['y']))
            return best_
        trajets = []
        for lg_, typ, p0, p1, deb, fin, ar in runs:
            vus0 = frozenset([ar['a'], ar['b']])
            ext0 = plus_long(ar['a'], typ, vus0) if deb else (0, None)
            ext1 = plus_long(ar['b'], typ, vus0) if fin else (0, None)
            trajets.append((lg_ + ext0[0] + ext1[0], typ, ext0[1] or p0, ext1[1] or p1))
        for (nd, typ) in list(adj):
            lg_, fin_ = plus_long(nd, typ, frozenset([nd]))
            if lg_:
                trajets.append((lg_, typ, (noeuds[nd]['x'], noeuds[nd]['y']), fin_))
        for lg_, typ, p0, p1 in trajets:
            if typ is None:
                continue
            t_ = par_type.setdefault(typ, {'vide': (-1, None), 'creux': [], 'creux_max': [], 'centres': 0, 'ok': 0, 'manque': {}})
            if lg_ > t_.get('trajet', (-1,))[0]:
                t_['trajet'] = (lg_, p0, p1)
        res['heures'][lib] = (minute, nuit, par_type, R)
    return res


def depassements_densite(res):
    """Les dépassements des seuils (cahier 1.3 et 1.4), avec leurs coordonnées; les exceptions les acceptent."""
    out, servies = [], set()

    def excepte(typ, p, mesure):
        for k, (t, r, m_, _) in enumerate(EXCEPTIONS_DENSITE):
            if t == typ and m_ == mesure and p is not None and _dans_rect_l(p, r):
                servies.add(k)
                return True
        return False
    for lib, (minute, nuit, par_type, _) in res['heures'].items():
        for typ, t_ in sorted(par_type.items()):
            sv, sf, si, trajet_max, vide_max, _ = SEUILS_DENSITE[typ]
            r, p = t_['vide']
            if r > vide_max and not excepte(typ, p, 'vide'):
                out.append((lib, typ, 'vide', r, '%s m en (%s; %s), seuil %d m' % (nombre(r, 1), nombre(p[0], 1), nombre(p[1], 1), vide_max)))
            if t_.get('creux_max'):
                xs = [c[0] for c in t_['creux_max']]
                ys = [c[1] for c in t_['creux_max']]
                cp = (sum(xs) / len(xs) + 0.5, sum(ys) / len(ys) + 0.5)
                if not excepte(typ, cp, 'vide'):
                    out.append((lib, typ, 'creux', len(xs), '%d m² de x %d à %d, y %d à %d' % (len(xs), min(xs), max(xs) + 1, min(ys), max(ys) + 1)))
            tr = t_.get('trajet')
            if tr and tr[0] > trajet_max and not excepte(typ, ((tr[1][0] + tr[2][0]) / 2, (tr[1][1] + tr[2][1]) / 2), 'trajet'):
                out.append((lib, typ, 'trajet', tr[0], '%d m de (%s; %s) à (%s; %s), seuil %d m' % (
                    tr[0], nombre(tr[1][0], 1), nombre(tr[1][1], 1), nombre(tr[2][0], 1), nombre(tr[2][1], 1), trajet_max)))
            if t_['centres']:
                part = t_['ok'] / t_['centres']
                if part < 0.95:
                    pire = max(t_['manque'].items(), key=lambda kv: len(kv[1]))
                    out.append((lib, typ, 'cadres', -part, '%d %% des centres tiennent (seuil 95 %%); il manque surtout %s (%d centres, par ex. (%s; %s))' % (
                        round(100 * part), pire[0], len(pire[1]), nombre(pire[1][0][0], 1), nombre(pire[1][0][1], 1))))
    # un dépassement par type et par mesure: ses heures, et la pire en chiffres
    groupes = {}
    for lib, typ, mes, poids, txt in out:
        groupes.setdefault((typ, mes), []).append((poids, lib, txt))
    out = []
    for (typ, mes), g in groupes.items():
        _, lib, txt = max(g, key=lambda q: q[0])
        out.append((', '.join(q[1] for q in g), typ, mes, txt if len(g) == 1 else 'à %s: %s' % (lib, txt)))
    erreurs = ['exception de densité qui ne sert plus: %s, %s (%s)' % (t, m_, raison)
               for k, (t, r, m_, raison) in enumerate(EXCEPTIONS_DENSITE) if k not in servies]
    erreurs += ['vide voulu sans raison: %s' % nom for nom, _, raison in VIDES_VOULUS if not raison.strip()]
    return out, erreurs


def vide_voulu(res, nom, minute):
    """Le plus grand vide d'un vide voulu (m), à cette minute: aucune foule n'y passe."""
    la = [e for e in res['elements'] if _actif_a(e, minute) and (e['v'] or e['f'] or e['i'])]
    pire = max(((min(math.hypot(e['x'] - x - 0.5, e['y'] - y - 0.5) for e in la), x, y) for (x, y), (_, vv) in res['cases'].items() if vv == nom), default=None)
    return 'aucune case où l\'on marche' if pire is None else '%s m en (%d; %d)' % (nombre(pire[0], 1), pire[1], pire[2])


def variantes_densite(res, proto):
    """Ce que la mesure devient quand quelque chose change: les véhicules levés au branchement de la circulation (DU03), les
    points de l'histoire pendant leur étape (DU05). Le tableau principal reste celui d'aujourd'hui."""
    with open(os.path.join(JEU, 'outils', 'circulation-sim', 'tours.json'), encoding='utf-8') as fh:
        leves = set(json.load(fh)['aLever'])
    poses = {m_['id'] for m_ in proto['poses'] + proto['generes']}
    if leves - poses:
        raise SystemExit('densité: véhicules à lever absents du plan: %s' % ', '.join(sorted(leves - poses)))
    lignes = [("aujourd'hui", res),
              ('après branchement, sans les %d véhicules à lever ni leurs remplaçants' % len(leves), mesurer_densite(proto, garder=lambda e: e['id'] not in leves)),
              ("pendant l'étape de l'histoire", mesurer_densite(proto, etape=True))]
    types = [typ for typ in SEUILS_DENSITE if typ in res['heures'][HEURES_DENSITE[0][0]][2]]
    l = ['| Heure | Mesure | ' + ' | '.join(NOM_ENDROIT[typ] for typ in types) + ' |', '|---|---|' + '---|' * len(types)]
    for lib in ('12 h 15', '19 h 15', '22 h'):
        for nom, r_ in lignes:
            cel = []
            for typ in types:
                t_ = r_['heures'][lib][2][typ]
                cel.append('%d %%, %s m, %d m' % (round(100 * t_['ok'] / max(1, t_['centres'])), nombre(t_['vide'][0], 1), t_.get('trajet', (0,))[0]))
            l.append('| %s | %s | %s |' % (lib, nom, ' | '.join(cel)))
    return '\n'.join(l)


# Ce que l'on ne prend qu'une fois par jour (un pour deux, ou un chacun): après une journée de jeu, il n'y a plus rien à y faire.
BRIQUES_DU_JOUR = {'harvest', 'gather'}


def lectures_densite(proto):
    """D'autres moments que le tableau principal ne montre pas, sans seuil changé: le dimanche, la nuit sans sa foule (réglée à 0,324
    à 22 h pour un seuil de 0,3), 22 h 30, et la ville quand les ressources du jour sont prises."""
    fiches = _fiches_meubles()

    def vide_du_jour(e):
        briques = fiches.get(e['type'], [])
        if not (e['type'].startswith('ressource-') or set(briques) & BRIQUES_DU_JOUR):
            return e
        autres = [b for b in briques if b not in BRIQUES_DU_JOUR]
        _, f, i, _, _ = apport_element(e['type'], autres)
        return {**e, 'f': f, 'i': i}
    jour = [h for h in HEURES_DENSITE if h[0] in ('12 h 15', '18 h', '22 h')]
    lignes = [('mardi', mesurer_densite(proto, heures=jour)), ('mardi, après une journée de jeu', mesurer_densite(proto, heures=jour, change=vide_du_jour)),
              ('mardi, sans la foule', mesurer_densite(proto, heures=[('22 h', 1320)], avec_foule=False)), ('mardi', mesurer_densite(proto, heures=[('22 h 30', 1350)]))]
    _JOUR[0] = 'sunday'
    lignes.append(('dimanche', mesurer_densite(proto, heures=[('10 h', 600), ('15 h', 900), ('19 h 15', 1155)])))
    _JOUR[0] = JOUR_DENSITE
    types = [typ for typ in SEUILS_DENSITE if typ in lignes[0][1]['heures']['22 h'][2]]
    l = ['| Moment | ' + ' | '.join(NOM_ENDROIT[typ] for typ in types) + ' |', '|---|' + '---|' * len(types)]
    for nom, r_ in lignes:
        for lib, h in r_['heures'].items():
            l.append('| %s, %s | ' % (nom, lib) + ' | '.join('%d %%, %s m' % (round(100 * h[2][typ]['ok'] / max(1, h[2][typ]['centres'])), nombre(h[2][typ]['vide'][0], 1)) for typ in types) + ' |')
    return '\n'.join(l)


def tableaux_densite(res, res_moteur, deps, eclairee, variantes, lectures):
    t = {'densite-variantes': variantes, 'densite-lectures': lectures}
    l = ['| À 22 h | ' + ' | '.join(NOM_ENDROIT[typ] for typ in SEUILS_DENSITE if typ in eclairee) + ' |', '|---|' + '---|' * sum(typ in eclairee for typ in SEUILS_DENSITE)]
    par_type = res['heures'][HEURES_DENSITE[-1][0]][2]
    for nom, vals in (('règle du cahier', {k: (v['ok'], v['centres']) for k, v in par_type.items()}), ("sans ce qui n'est dans aucune flaque de lumière", eclairee)):
        l.append('| %s | ' % nom + ' | '.join('%d %%' % round(100 * vals[typ][0] / max(1, vals[typ][1])) for typ in SEUILS_DENSITE if typ in eclairee) + ' |')
    t['densite-nuit'] = '\n'.join(l)
    # L'empreinte dit de quel relevé viennent ces tableaux: `tests/densite-vivante.test.ts` la compare.
    with open(os.path.join(ICI, 'vivant-densite.json'), 'rb') as fh:
        brut = fh.read()
    vivant, vues = json.loads(brut), sum(e['type'] == 'devanture' for e in res['elements'])
    t['densite-releve'] = 'Relevé du jeu: %d vitrines, dont %d sur un sol où l\'on marche; clients assis: %s. Empreinte `%s`.' % (
        len(vivant['vitrines']), vues, ', '.join('%d à %s' % (len(vivant['clients'][str(m)]), lib) for lib, m in HEURES_DENSITE), hashlib.sha1(brut).hexdigest()[:12])
    l = ['| Type d\'endroit | Seuils (VOIR, FAIRE, INTERAGIR; trajet; vide) | Heure | Centres qui tiennent (plan / moteur) | Plus grand vide | Surface creuse | Plus long trajet sans rencontre |',
         '|---|---|---|---|---|---|---|']
    for typ in SEUILS_DENSITE:
        for lib, (minute, nuit, par_type, _) in res['heures'].items():
            if typ not in par_type:
                continue
            t_ = par_type[typ]
            tm = res_moteur['heures'][lib][2].get(typ, {'ok': 0, 'centres': 0})
            sv, sf, si, tmax, vmax, _ = SEUILS_DENSITE[typ]
            r, p = t_['vide']
            tr = t_.get('trajet', (0, None, None))
            l.append('| %s | %d, %d, %d; %d m; %d m | %s%s | %s / %s | %s m (%s; %s) | %d m² | %d m |' % (
                NOM_ENDROIT[typ], sv, sf, si, tmax, vmax, lib, ' (nuit)' if nuit else '',
                '%d %%' % round(100 * t_['ok'] / t_['centres']) if t_['centres'] else '',
                '%d %%' % round(100 * tm['ok'] / tm['centres']) if tm['centres'] else '',
                nombre(r, 1), nombre(p[0], 0), nombre(p[1], 0), len(t_.get('creux_max', [])), tr[0]))
    t['densite-cadres'] = '\n'.join(l)
    l = ['| Heure | Type | Mesure | Dépassement |', '|---|---|---|---|']
    for lib, typ, mes, txt in deps:
        l.append('| %s | %s | %s | %s |' % (lib, NOM_ENDROIT[typ], mes, txt))
    if len(l) == 2:
        l.append('| | | | aucun |')
    t['densite-depassements'] = '\n'.join(l)
    l = ['| Élément | Type | Où (lieu) | VOIR, FAIRE, INTERAGIR | Ce qu\'il attend |', '|---|---|---|---|---|']
    dev = [e for e in res['elements'] if e['type'] == 'devanture' and e['etat'] == 'attente']
    if dev:
        l.append('| %d devantures (plan 8 bis), faces sud et ouest des rues commerçantes | devanture | une tous les 6,5 m | 1, 0, 0 | %s |' % (
            len(dev), dev[0]['manque'][0]))
    for e in sorted(res['elements'], key=lambda e: (e['type'], e['id'])):
        if e['etat'] == 'attente' and e['type'] != 'devanture':
            l.append('| %s | %s | %s; %s | %d, %d, %d | %s |' % (e['id'], e['type'], nombre(e['x'], 1), nombre(e['y'], 1),
                                                              e['v'], e['f'], e['i'], ', '.join(e['manque'])))
    t['densite-attente'] = '\n'.join(l)
    # Un vide voulu sort des parts, pas du relevé: on dit toujours combien il est vide.
    l = ['| Vide voulu | Où (lieu: x, y, l, p) | Plus grand vide, 12 h 15 puis 22 h | Raison |', '|---|---|---|---|']
    for nom, r, raison in VIDES_VOULUS:
        l.append('| %s | %g, %g, %g, %g | %s | %s |' % (nom, r[0], r[1], r[2], r[3], ' puis '.join(vide_voulu(res, nom, m_) for m_ in (735, 1320)), raison))
    for typ, r, m_, raison in EXCEPTIONS_DENSITE:
        l.append('| dépassement accepté (%s, %s) | %g, %g, %g, %g | | %s |' % (NOM_ENDROIT[typ], m_, r[0], r[1], r[2], r[3], raison))
    t['densite-vides-voulus'] = '\n'.join(l)
    return t


def dessiner_chaleur(res, heure='12 h 15'):
    """Carte de chaleur des vides à une heure: R(c) en dégradé, au-dessus du seuil de son type en rouge (SVG)."""
    _, _, _, R = res['heures'][heure]
    K = 4
    X0, Y0, W, H = LIEU_CADRE
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W * K, H * K + 40, W * K, H * K + 40),
         '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    for (x, y), (typ, vv) in res['cases'].items():
        if vv:
            col = '#C9C9C9'
        else:
            r = R.get((x, y), 0)
            seuil = SEUILS_DENSITE[typ][4]
            if r > seuil:
                col = '#C0392B'
            elif r > RAYON_CREUX:
                col = '#E59866'
            else:
                k = r / RAYON_CREUX
                col = '#%02X%02X%02X' % (int(120 + 110 * k), int(190 - 20 * k), int(120 - 30 * k))
        o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s"/>' % ((x - X0) * K, (y - Y0) * K, K, K, col))
    for e in res['elements']:
        o.append('<circle cx="%.1f" cy="%.1f" r="2" fill="%s"/>' % ((e['x'] - X0) * K, (e['y'] - Y0) * K, ENCRE if e['etat'] == 'actif' else '#3F6F8F'))
    o.append(svg_texte(6, H * K + 16, 'Vides à %s (lieu, 4 px par m): vert < 6,6 m de tout élément actif ou couloir de foule, orange au-delà, rouge au-dessus du seuil du type' % heure, 10))
    o.append(svg_texte(6, H * K + 32, 'Gris: vides voulus. Points: éléments (noir: actif, bleu: en attente). Source: dessiner_plan.py, section 13 (cahier 12-densite.md, 1.4)', 10))
    o.append('</svg>')
    return '\n'.join(o)


def main():
    err = controler()
    m = mesures()
    proto = exporter_prototype(ecrire='--prototype' in sys.argv)
    dens = mesurer_densite(proto)
    dens_moteur = mesurer_densite(proto, seulement_actifs=True)
    deps, err_dens = depassements_densite(dens)
    err += err_dens
    s1, e1 = dessiner_ensemble(m)
    s2, e2 = dessiner_prototype(m, proto)
    with open(os.path.join(ICI, 'plan-ensemble.svg'), 'w', encoding='utf-8') as f:
        f.write(s1)
    with open(os.path.join(ICI, 'plan-prototype.svg'), 'w', encoding='utf-8') as f:
        f.write(s2)
    with open(os.path.join(ICI, 'plan-densite.svg'), 'w', encoding='utf-8') as f:
        f.write(dessiner_chaleur(dens))
    if os.path.exists(os.path.join(ICI, 'plan.md')):
        t_ = tableaux(m)
        t_.update(tableaux_densite(dens, dens_moteur, deps, nuit_eclairee(proto), variantes_densite(dens, proto), lectures_densite(proto)))
        injecter(t_)
    for lib, typ, mes, txt in deps:
        print('DÉPASSEMENT (densité, %s, %s, %s): %s' % (lib, NOM_ENDROIT[typ], mes, txt))
    print('densité: %d éléments comptés (%d actifs, %d en attente), %d dépassement(s)' % (
        len(dens['elements']), sum(1 for e in dens['elements'] if e['etat'] == 'actif'),
        sum(1 for e in dens['elements'] if e['etat'] == 'attente'), len(deps)))
    for e in err:
        print('ERREUR', e)
    for c in e1.conflits:
        print('CHEVAUCHEMENT (ensemble)', c)
    for c in e2.conflits:
        print('CHEVAUCHEMENT (prototype)', c)
    print('%d erreur(s), %d chevauchement(s)' % (len(err), len(e1.conflits) + len(e2.conflits)))
    if '--tableaux' in sys.argv:
        for k, v in tableaux(m).items():
            print('\n##', k)
            print(v)
    return 1 if err or e1.conflits or e2.conflits else 0


if __name__ == '__main__':
    sys.exit(main())
