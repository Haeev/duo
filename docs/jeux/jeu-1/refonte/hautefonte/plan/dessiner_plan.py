"""Plan vu du dessus d'Hautefonte (papier, avant toute 3D).

Une seule source: les données de ce fichier (repère du jeu: 1 unité = 1 m, x vers l'est,
y vers le sud, origine au coin nord-ouest, grille de 512 m, tuiles de 32 m: ADR 0022).
Le script dessine `plan-ensemble.svg` et `plan-prototype.svg`, contrôle la pose (rien sur
l'eau, les voies ou une rue; étiquettes sans chevauchement), mesure les distances sur le
graphe des rues et réécrit les tableaux marqués « généré » de `plan.md`.

Lancer: python3 -I dessiner_plan.py   (puis rsvg-convert pour les PNG, voir plan.md).
"""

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

# ---------------------------------------------------------------------------
# 1. Le terrain: zones, eau, voies, relief
# ---------------------------------------------------------------------------

ZONES = {
    'gare': {'nom': 'La Gare', 'coul': '#E8D9B5',
             'poly': [(0, 316), (249, 316), (249, 512), (0, 512)]},
    'depot': {'nom': 'La Gare (dépôt)', 'coul': '#E8D9B5',
              'poly': [(110, 214), (225, 214), (225, 250), (110, 250)]},
    'quais': {'nom': 'Les Quais', 'coul': '#E3CBB5',
              'poly': [(275, 316), (480, 316), (480, 512), (275, 512)]},
    'arcades': {'nom': 'Les Arcades', 'coul': '#EED7A8',
                'poly': [(290, 140), (490, 140), (490, 254), (290, 254)]},
    'hauteurs': {'nom': 'Les Hauteurs', 'coul': '#D3DDB8',
                 'poly': [(140, 0), (490, 0), (490, 122), (290, 122), (286, 128), (240, 150), (140, 150)]},
}

# Rivière et canal: axe et largeur (m).
MIRANDE = {'axe': [(0, 150), (90, 165), (170, 180), (225, 196), (252, 222), (260, 262), (262, 300),
                   (262, 512)], 'larg': 26}
CANAL = {'axe': [(262, 440), (512, 440)], 'larg': 18}
ECLUSE = (452, 431, 20, 18)  # sas de l'écluse Sainte-Barbe

# Voies ferrées: numérotées du nord au sud; la 9 est la plus au sud à l'ouest de la gare.
VOIES = []
for i in range(1, 10):
    y = 256 + 5.5 * (i - 1)
    fin_est = 512 if 3 <= i <= 6 else 330
    VOIES.append({'id': str(i), 'pts': [(0, y - 62), (30, y - 40), (62, y - 16), (92, y), (fin_est, y)]})
VOIES.append({'id': '10', 'pts': [(118, 305.5), (330, 305.5)]})
VOIES.append({'id': '11', 'pts': [(118, 311), (330, 311)]})
VOIES.append({'id': '9 bis', 'pts': [(49, 307), (90, 307), (106, 300)]})
EMPRISE = [(0, 186), (30, 208), (62, 232), (92, 250), (340, 250), (340, 262), (512, 262), (512, 290),
           (340, 290), (340, 316), (0, 316)]
# L'emprise s'arrête au nord de la rue de la Compagnie; le siège est posé dans la fourche.

ESCARPEMENT = [(286, 122), (490, 122), (490, 140), (290, 140)]  # falaise de pierre blonde, 24 m

CARRIERE = [(0, 0), (140, 0), (140, 150), (90, 152), (0, 137)]  # ancienne carrière, hors jeu

# ---------------------------------------------------------------------------
# 2. Les rues: axe, largeur de façade à façade (m), classe
# ---------------------------------------------------------------------------

RUES = [
    # La Gare
    {'id': 'compagnie', 'nom': 'rue de la Compagnie', 'pts': [(6, 326), (90, 326), (90, 344)], 'l': 12, 'c': 'rue'},
    {'id': 'lampisterie', 'nom': 'rue de la Lampisterie', 'pts': [(121, 384), (121, 512)], 'l': 14, 'c': 'rue'},
    {'id': 'horloge', 'nom': "rue de l'Horloge", 'pts': [(146, 349), (188, 349)], 'l': 10, 'c': 'secondaire'},
    {'id': 'buffet', 'nom': 'rue du Buffet', 'pts': [(182, 354), (182, 414)], 'l': 12, 'c': 'secondaire'},
    {'id': 'boulevard', 'nom': 'boulevard de la Mirande', 'pts': [(198, 316), (198, 512)], 'l': 20, 'c': 'boulevard'},
    {'id': 'terminus', 'nom': 'rue du Terminus', 'pts': [(6, 420), (249, 420)], 'l': 12, 'c': 'rue'},
    {'id': 'lampistes', 'nom': 'rue des Lampistes', 'pts': [(6, 478), (249, 478)], 'l': 10, 'c': 'secondaire'},
    {'id': 'aiguilleurs', 'nom': 'rue des Aiguilleurs', 'pts': [(48, 332), (48, 512)], 'l': 10, 'c': 'secondaire'},
    {'id': 'quai-mirande', 'nom': 'quai de la Mirande', 'pts': [(243, 354), (243, 512)], 'l': 10, 'c': 'quai'},
    {'id': 'passage-voies', 'nom': 'passage sous les voies', 'pts': [(150, 316), (150, 250)], 'l': 5, 'c': 'passage'},
    # Les Quais
    {'id': 'ormes', 'nom': 'quai aux Ormes', 'pts': [(276, 418), (476, 418)], 'l': 12, 'c': 'quai'},
    {'id': 'tanneurs', 'nom': 'quai des Tanneurs', 'pts': [(276, 458), (476, 458)], 'l': 10, 'c': 'quai'},
    {'id': 'port', 'nom': 'rue du Port', 'pts': [(368, 412), (368, 316)], 'l': 12, 'c': 'rue'},
    {'id': 'imprimerie', 'nom': "rue de l'Imprimerie", 'pts': [(276, 360), (476, 360)], 'l': 10, 'c': 'secondaire'},
    {'id': 'marchandises', 'nom': 'rue des Marchandises', 'pts': [(276, 322), (476, 322)], 'l': 8, 'c': 'secondaire'},
    {'id': 'circuit', 'nom': 'circuit des Tanneurs', 'pts': [(360, 463), (360, 508), (452, 508), (452, 463)], 'l': 6, 'c': 'ruelle'},
    {'id': 'pont-tournant', 'nom': 'pont tournant', 'pts': [(350, 424), (350, 453)], 'l': 10, 'c': 'pont'},
    {'id': 'passerelle', 'nom': 'passerelle du halage', 'pts': [(248, 420), (276, 420)], 'l': 4, 'c': 'pont'},
    # Les Arcades
    {'id': 'neuve', 'nom': 'rue Neuve', 'pts': [(290, 249), (490, 249)], 'l': 10, 'c': 'rue'},
    {'id': 'tramways', 'nom': 'rue des Tramways', 'pts': [(325, 176), (325, 244)], 'l': 10, 'c': 'rue'},
    {'id': 'basse', 'nom': 'rue Basse', 'pts': [(290, 143), (490, 143)], 'l': 6, 'c': 'ruelle'},
    {'id': 'merciers', 'nom': 'rue des Merciers', 'pts': [(325, 143), (325, 176)], 'l': 10, 'c': 'secondaire'},
    {'id': 'montee', 'nom': 'montée des Escaliers', 'pts': [(370, 146), (370, 172)], 'l': 8, 'c': 'secondaire'},
    {'id': 'abattoirs', 'nom': 'rue des Abattoirs', 'pts': [(425, 146), (425, 244)], 'l': 10, 'c': 'secondaire'},
    {'id': 'fontaine', 'nom': 'rue de la Fontaine', 'pts': [(380, 192), (420, 192)], 'l': 8, 'c': 'secondaire'},
    {'id': 'lampions', 'nom': 'passage des Lampions', 'pts': [(320, 160), (306, 160)], 'l': 4, 'c': 'passage'},
    # Les Hauteurs
    {'id': 'parc', 'nom': 'avenue du Parc', 'pts': [(290, 111), (476, 111)], 'l': 10, 'c': 'rue'},
    {'id': 'glycines', 'nom': 'rue des Glycines', 'pts': [(290, 111), (150, 111)], 'l': 8, 'c': 'secondaire'},
    {'id': 'escaliers', 'nom': 'les Escaliers (140 marches)', 'pts': [(370, 140), (395, 137), (365, 133), (395, 129), (365, 125), (400, 122)], 'l': 4, 'c': 'escalier'},
]

PLACES = [
    {'id': 'place-gare', 'nom': 'place de la Gare', 'rect': (96, 344, 50, 40)},
    {'id': 'place-arcades', 'nom': 'place des Arcades', 'rect': (330, 172, 50, 40)},
    {'id': 'esplanade', 'nom': 'esplanade des péniches', 'rect': (392, 365, 60, 47)},
    {'id': 'cour-siege', 'nom': 'cour du siège', 'rect': (45, 281, 3.5, 39)},
    {'id': 'quai-9bis', 'nom': 'quai 9 bis', 'rect': (49, 309, 47, 5)},
    {'id': 'parvis-trams', 'nom': 'cour du dépôt des trams', 'rect': (208, 316, 4, 38)},
]

ESPACES_VERTS = [
    {'nom': 'parc de la Colline', 'poly': [(300, 14), (480, 14), (480, 106), (300, 106)]},
    {'nom': 'square du Chardon', 'poly': [(432, 150), (490, 150), (490, 185), (432, 185)]},
    {'nom': 'jardins de la pente', 'poly': [(150, 116), (286, 116), (286, 128), (240, 150), (150, 150)]},
]

# ---------------------------------------------------------------------------
# 3. Le bâti: îlots (niveaux = rez-de-chaussée compris) et bâtiments repères
# ---------------------------------------------------------------------------
# Gabarit (10-ressenti-metropole 1.1): rez-de-chaussée commercial 4,2 m, étage 3,2 m.

def hauteur(niv):
    return round(4.2 + 3.2 * (niv - 1), 1)


ILOTS = [
    # La Gare (5 à 7 niveaux)
    ('gare', (6, 332, 37, 82), 5), ('gare', (53, 332, 31, 82), 5), ('gare', (96, 384, 18, 30), 5),
    ('gare', (128, 384, 48, 30), 5), ('gare', (6, 426, 37, 47), 5), ('gare', (53, 426, 61, 47), 5),
    ('gare', (128, 426, 60, 47), 5), ('gare', (6, 483, 37, 29), 5), ('gare', (53, 483, 61, 29), 5),
    ('gare', (128, 483, 60, 29), 5), ('gare', (208, 354, 30, 60), 5), ('gare', (208, 426, 30, 47), 5),
    ('gare', (208, 483, 30, 29), 4),
    # Les Quais (4 niveaux, brique)
    ('quais', (276, 365, 86, 47), 4), ('quais', (374, 365, 18, 47), 4), ('quais', (276, 326, 86, 29), 4),
    ('quais', (374, 326, 102, 29), 4), ('quais', (276, 463, 79, 49), 3), ('quais', (365, 468, 82, 35), 3),
    # Les Arcades (5 à 6 niveaux, arcades au rez-de-chaussée)
    ('arcades', (292, 146, 28, 26), 5), ('arcades', (330, 146, 36, 26), 5), ('arcades', (374, 146, 46, 26), 5),
    ('arcades', (292, 176, 28, 36), 2), ('arcades', (380, 172, 40, 16), 6),
    ('arcades', (380, 196, 40, 48), 5), ('arcades', (292, 212, 28, 32), 5), ('arcades', (330, 212, 50, 32), 5),
    ('arcades', (432, 189, 58, 55), 2),
    # Les Hauteurs (2 à 3 niveaux, villas)
    ('hauteurs', (156, 93, 72, 14), 2), ('hauteurs', (234, 88, 24, 19), 3), ('hauteurs', (262, 90, 22, 16), 2),
    ('hauteurs', (160, 117, 56, 12), 2), ('hauteurs', (224, 117, 32, 14), 3), ('hauteurs', (262, 117, 22, 10), 2),
]

# Bâtiments repères (dessinés par-dessus les îlots): id, nom, rect, niveaux, porte, zone
REPERES = [
    ('siege', 'Hôtel de la Compagnie (siège)', (8, 281, 37, 39), 10, (40, 320), 'gare'),
    ('hall', 'Gare Centrale: hall et consigne', (96, 316, 60, 28), None, (121, 344), 'gare'),
    ('horloge', "tour de l'Horloge", (156, 326, 10, 18), None, None, 'gare'),
    ('brasserie', 'Brasserie du Terminus', (146, 354, 30, 30), 5, (146, 369), 'gare'),
    ('cite', 'Cité des cheminots (14 rue de la Lampisterie)', (128, 432, 40, 36), 6, (128, 450), 'gare'),
    ('depot-trams', 'dépôt des trams', (212, 318, 34, 30), 2, (212, 336), 'gare'),
    ('rotonde', 'dépôt des locomotives (rotonde)', (120, 216, 100, 32), 2, (150, 248), 'depot'),
    ('bains', 'Bains du Port', (278, 380, 26, 32), 3, (291, 412), 'quais'),
    ('ecole', 'école communale', (306, 384, 22, 28), 3, (317, 412), 'quais'),
    ('friterie', 'Friterie du Pont-Tournant', (344, 400, 16, 12), 1, (352, 412), 'quais'),
    ('commissariat', 'commissariat des Quais', (374, 378, 18, 22), 3, (374, 390), 'quais'),
    ('imprimerie', 'imprimerie de la Gazette, triporteurs', (322, 326, 40, 29), 3, (342, 355), 'quais'),
    ('passementerie', 'atelier de passementerie', (392, 335, 18, 20), 3, (401, 355), 'quais'),
    ('halle-poisson', 'halle au poisson', (296, 463, 40, 18), 1, (316, 463), 'quais'),
    ('ecluse', 'maison de l\'éclusier', (456, 404, 12, 8), 2, (462, 412), 'quais'),
    ('halles', 'Halles couvertes', (292, 176, 28, 36), 2, (320, 194), 'arcades'),
    ('bazar', 'Bazar Pivoine', (330, 156, 18, 16), 4, (339, 172), 'arcades'),
    ('galtier', 'Grands Magasins Galtier', (330, 212, 50, 32), 5, (355, 212), 'arcades'),
    ('belair', 'Belair Promotion (1er étage)', (380, 172, 22, 16), 6, (380, 180), 'arcades'),
    ('cabaret', 'cabaret Le Moineau Gris', (292, 150, 14, 20), 4, (306, 160), 'arcades'),
    ('puces', 'cour des Anciens Abattoirs (Puces)', (432, 189, 58, 55), 2, (432, 215), 'arcades'),
    ('radio', 'tour hertzienne, studios de la radio', (424, 18, 26, 18), 3, (437, 36), 'hauteurs'),
    ('pigeonnier', 'pigeonnier', (390, 58, 10, 10), 2, (395, 68), 'hauteurs'),
    ('herbo', 'herboristerie du parc', (356, 94, 14, 12), 2, (363, 106), 'hauteurs'),
    ('valcourt', 'maison de Valcourt', (302, 94, 14, 12), 2, (309, 106), 'hauteurs'),
    ('saint-vallier', 'villa de Saint-Vallier', (224, 117, 32, 14), 3, (240, 117), 'hauteurs'),
    ('corbiere', 'pavillon de Corbière (n° 3)', (166, 95, 10, 12), 2, (171, 107), 'hauteurs'),
    ('lamy', "maison d'Édouard Lamy", (190, 95, 10, 12), 2, (195, 107), 'hauteurs'),
    ('edith', "maison d'Édith Sauvage", (214, 95, 10, 12), 2, (219, 107), 'hauteurs'),
]

# ---------------------------------------------------------------------------
# 4. Le tramway: tracés et arrêts
# ---------------------------------------------------------------------------

TRAM = {
    # Ceinture (A), un seul sens: Gare, Port, Arcades, Hauteurs, Gare.
    'A1': {'ligne': 'A', 'de': 'Gare', 'a': 'Port', 'pts': [(198, 349), (198, 478), (249, 478), (276, 478), (290, 462),
                                                         (346, 462), (346, 420), (364, 418)], 'souterrain': []},
    'A2': {'ligne': 'A', 'de': 'Port', 'a': 'Arcades', 'pts': [(368, 414), (368, 316), (368, 250), (368, 247),
                                                            (329, 247), (329, 200)], 'souterrain': []},
    'A3': {'ligne': 'A', 'de': 'Arcades', 'a': 'Hauteurs', 'pts': [(329, 200), (329, 141), (322, 128), (300, 100),
                                                                (312, 70), (340, 72), (336, 104), (324, 111)],
           'souterrain': [(1, 7)]},
    'A4': {'ligne': 'A', 'de': 'Hauteurs', 'a': 'Gare', 'pts': [(318, 113), (284, 113), (281, 128), (281, 240),
                                                             (262, 258), (232, 288), (206, 316), (206, 349)],
           'souterrain': []},
    # Rapide (B), deux sens: Gare et Arcades, par le pont de la Mirande.
    'B': {'ligne': 'B', 'de': 'Gare', 'a': 'Arcades', 'pts': [(202, 349), (202, 316), (228, 284), (258, 254),
                                                           (284, 244), (321, 244), (321, 200)], 'souterrain': []},
}
ARRETS = {'Gare': (205, 349), 'Port': (368, 418), 'Arcades': (325, 200), 'Hauteurs': (322, 111)}
OUVRAGES_TRAM = [
    ('pont de la Mirande', (232, 288)), ('pont des Tramways', (262, 478)), ('pont du Port', (368, 283)),
    ('tunnel de la Colline', (300, 80)), ("rampe de l'Ouest", (281, 185)),
]

# ---------------------------------------------------------------------------
# 5. Lieux numérotés (commerces, services, lieux de quête)
# ---------------------------------------------------------------------------
# type: histoire, commerce, service, activite, repere

LIEUX = [
    (1, 'gare-voie-9bis', 'voie 9 bis, quai, horloge arrêtée', (60, 311), 'histoire'),
    (2, 'gare-hall', 'hall, consigne (coffre commun)', (110, 330), 'service'),
    (3, 'gare-kiosque', 'kiosque de Nanou', (136, 372), 'commerce'),
    (4, 'gare-boite-jaune', 'boîte aux lettres jaune (matin)', (99, 350), 'histoire'),
    (5, 'gare-siege', 'siège: guichet des badges, 5e, 9e, 10e', (26, 300), 'histoire'),
    (6, 'gare-archives', 'archives (sous-sol du siège)', (26, 312), 'histoire'),
    (7, 'gare-brasserie', 'Brasserie du Terminus (Midi pile)', (161, 369), 'commerce'),
    (8, 'gare-cite', 'Cité des cheminots, dortoir, 5e étage', (148, 450), 'histoire'),
    (9, 'gare-depot', 'dépôt des locomotives (Rosalie)', (170, 232), 'histoire'),
    (10, 'gare-tram', 'arrêt « Gare » (A et B), dépôt des trams', (229, 336), 'service'),
    (11, 'gare-objets-trouves', 'objets trouvés (hall)', (146, 330), 'service'),
    (12, 'quais-tram', 'arrêt « Port »', (378, 426), 'service'),
    (13, 'quais-commissariat', 'commissariat des Quais (Aubier)', (383, 389), 'histoire'),
    (14, 'quais-bains', 'Bains du Port', (291, 396), 'commerce'),
    (15, 'quais-friterie', 'Friterie du Pont-Tournant', (352, 406), 'commerce'),
    (16, 'quais-ecluse', 'écluse Sainte-Barbe, cabane des pêcheurs', (462, 440), 'activite'),
    (17, 'quais-poisson', 'halle au poisson', (316, 472), 'commerce'),
    (18, 'quais-imprimerie', 'imprimerie, garage des triporteurs', (342, 340), 'histoire'),
    (19, 'quais-passementerie', 'atelier de passementerie', (401, 345), 'commerce'),
    (20, 'quais-foire', 'esplanade de la foire', (422, 388), 'activite'),
    (21, 'quais-circuit', 'circuit des Tanneurs', (406, 486), 'activite'),
    (22, 'quais-rue-du-port', 'rue du Port: logements, école', (317, 398), 'service'),
    (23, 'quais-peniches', 'quai aux Ormes, péniches', (430, 428), 'activite'),
    (24, 'arcades-tram', 'arrêt « Arcades » (quais 1 et 2)', (312, 226), 'service'),
    (25, 'arcades-place', 'place des Arcades, fontaine', (355, 192), 'activite'),
    (26, 'arcades-halles', 'Halles (Raymonde)', (305, 194), 'commerce'),
    (27, 'arcades-bazar', 'Bazar Pivoine (Odile)', (339, 164), 'histoire'),
    (28, 'arcades-galtier', 'Grands Magasins Galtier', (355, 228), 'commerce'),
    (29, 'arcades-belair', 'Belair Promotion', (391, 180), 'histoire'),
    (30, 'arcades-puces', 'Puces, brocante de Marcel', (461, 216), 'commerce'),
    (31, 'arcades-cabaret', 'cabaret Le Moineau Gris', (299, 160), 'histoire'),
    (32, 'arcades-square', 'square du Chardon, la Gantière', (461, 167), 'activite'),
    (33, 'arcades-escaliers', 'pied des Escaliers', (370, 152), 'repere'),
    (34, 'hauteurs-tram', 'arrêt « Hauteurs »', (322, 120), 'service'),
    (35, 'hauteurs-radio', 'tour hertzienne, Radio Hautefonte', (437, 27), 'histoire'),
    (36, 'hauteurs-parc', 'parc de la Colline, gloriette', (420, 80), 'activite'),
    (37, 'hauteurs-pigeonnier', 'pigeonnier (Cyprien)', (395, 63), 'activite'),
    (38, 'hauteurs-belvedere', 'belvédère, table d\'orientation', (292, 34), 'repere'),
    (39, 'hauteurs-glycines', 'rue des Glycines, villa de Saint-Vallier', (240, 124), 'histoire'),
    (40, 'hauteurs-herboristerie', 'herboristerie, jardin des simples', (363, 100), 'commerce'),
    (41, 'hauteurs-valcourt', 'maison de Valcourt', (309, 100), 'histoire'),
    (42, 'hauteurs-maison-edith', 'Édith, Édouard, Corbière (pavillons)', (195, 101), 'histoire'),
    (43, 'hauteurs-boite-soir', 'boîte aux lettres jaune (soir)', (288, 117), 'histoire'),
]
COUL_LIEU = {'histoire': '#9B4C3B', 'commerce': '#3F6F8F', 'service': '#5C6670', 'activite': '#C2812B', 'repere': '#6E5C9A'}
NOM_TYPE = {'histoire': "lieu d'histoire", 'commerce': 'commerce', 'service': 'service, arrêt', 'activite': 'activité, fête', 'repere': 'repère, point de vue'}

# ---------------------------------------------------------------------------
# 6. Graphe des déplacements à pied (noeuds nommés, arêtes droites)
# ---------------------------------------------------------------------------

N = {
    # Gare
    'autorail': (52, 311), 'quai-9bis-e': (94, 311), 'hall': (121, 330), 'hall-porte': (121, 344),
    'place': (121, 364), 'kiosque': (136, 368), 'boite-jaune': (99, 350), 'place-no': (96, 349),
    'compagnie-coude': (90, 326), 'siege': (40, 323), 'cour': (47, 323), 'aig-n': (48, 326),
    'hall-ouest': (96, 330),
    'place-ne': (146, 349), 'horloge-e': (182, 349), 'arret-gare': (204, 349), 'brasserie': (146, 369),
    'lamp-n': (121, 384), 'lamp-terminus': (121, 420), 'cite': (121, 450), 'lamp-lampistes': (121, 478),
    'buffet-s': (182, 414), 'terminus-buffet': (182, 420), 'bd-n': (198, 330), 'bd-horloge': (198, 349),
    'bd-terminus': (198, 420), 'bd-lampistes': (198, 478), 'depot-trams': (212, 336), 'passage-s': (150, 318),
    'passage-n': (150, 248), 'rotonde': (170, 232), 'quai-mir-n': (243, 354), 'quai-mir-terminus': (243, 420),
    'quai-mir-lampistes': (243, 478), 'aig-terminus': (48, 420), 'aig-lampistes': (48, 478),
    # Quais
    'passerelle-e': (276, 420), 'bains': (291, 418), 'ecole': (317, 418), 'friterie': (352, 418),
    'arret-port': (368, 418), 'pont-t-s': (350, 458), 'halle-poisson': (316, 458), 'tanneurs-o': (290, 458),
    'commissariat': (368, 390), 'port-imprimerie': (368, 360), 'imprimerie': (342, 360),
    'passementerie': (401, 360), 'esplanade': (422, 400), 'ormes-esplanade': (422, 418), 'ecluse': (462, 418),
    'circuit-no': (360, 463), 'port-marchandises': (368, 322),
    # Arcades
    'arret-arcades': (325, 200), 'tram-neuve': (325, 249), 'merciers-n': (325, 143), 'place-arc': (355, 192),
    'place-arc-so': (330, 212), 'place-arc-no': (330, 172), 'halles': (320, 194), 'bazar': (339, 172),
    'galtier': (355, 212), 'belair': (380, 180), 'fontaine-o': (380, 192), 'montee-s': (370, 172),
    'esc-bas': (370, 143), 'abattoirs-n': (425, 143), 'abattoirs-s': (425, 244), 'puces': (432, 215),
    'fontaine-e': (425, 192), 'abattoirs-square': (425, 167), 'square': (440, 167), 'cabaret': (306, 160),
    'lampions-e': (325, 160), 'neuve-abattoirs': (425, 249),
    # Hauteurs
    'esc-haut': (400, 111), 'arret-hauteurs': (322, 111), 'valcourt': (309, 111), 'herbo': (363, 111),
    'glycines-e': (290, 111), 'saint-vallier': (240, 111), 'edith': (219, 111), 'lamy': (195, 111),
    'corbiere': (171, 111), 'glycines-o': (150, 111), 'parc-entree': (335, 106), 'jardin': (352, 86),
    'pigeonnier': (395, 70), 'radio': (437, 38), 'belvedere-pied': (318, 62), 'belvedere': (292, 34),
    'gloriette': (420, 80), 'parc-e': (470, 111),
}

A = [
    ('autorail', 'quai-9bis-e'), ('quai-9bis-e', 'hall'), ('hall', 'hall-porte'), ('hall-porte', 'place'),
    ('place', 'kiosque'), ('place', 'boite-jaune'), ('boite-jaune', 'place-no'), ('place-no', 'compagnie-coude'),
    ('compagnie-coude', 'aig-n'), ('aig-n', 'cour'), ('cour', 'siege'), ('hall-porte', 'place-ne'),
    ('hall', 'hall-ouest'), ('hall-ouest', 'compagnie-coude'),
    ('place', 'place-ne'), ('place-ne', 'horloge-e'), ('horloge-e', 'arret-gare'), ('arret-gare', 'bd-horloge'),
    ('place', 'brasserie'), ('place-ne', 'brasserie'), ('place', 'lamp-n'), ('lamp-n', 'lamp-terminus'),
    ('lamp-terminus', 'cite'), ('cite', 'lamp-lampistes'), ('horloge-e', 'buffet-s'), ('buffet-s', 'terminus-buffet'),
    ('lamp-terminus', 'terminus-buffet'), ('terminus-buffet', 'bd-terminus'), ('bd-n', 'bd-horloge'),
    ('bd-horloge', 'bd-terminus'), ('bd-terminus', 'bd-lampistes'), ('lamp-lampistes', 'bd-lampistes'),
    ('bd-n', 'depot-trams'), ('hall', 'passage-s'), ('passage-s', 'passage-n'), ('passage-n', 'rotonde'),
    ('bd-horloge', 'quai-mir-n'), ('quai-mir-n', 'quai-mir-terminus'), ('bd-terminus', 'quai-mir-terminus'),
    ('quai-mir-terminus', 'quai-mir-lampistes'), ('bd-lampistes', 'quai-mir-lampistes'),
    ('aig-n', 'aig-terminus'), ('aig-terminus', 'aig-lampistes'), ('aig-terminus', 'lamp-terminus'),
    ('aig-lampistes', 'lamp-lampistes'), ('quai-mir-terminus', 'passerelle-e'),
    # Quais
    ('passerelle-e', 'bains'), ('bains', 'ecole'), ('ecole', 'friterie'), ('friterie', 'arret-port'),
    ('friterie', 'pont-t-s'), ('pont-t-s', 'halle-poisson'), ('halle-poisson', 'tanneurs-o'),
    ('pont-t-s', 'circuit-no'), ('arret-port', 'commissariat'), ('commissariat', 'port-imprimerie'),
    ('port-imprimerie', 'imprimerie'), ('port-imprimerie', 'passementerie'), ('port-imprimerie', 'port-marchandises'),
    ('arret-port', 'ormes-esplanade'), ('ormes-esplanade', 'esplanade'), ('ormes-esplanade', 'ecluse'),
    ('passementerie', 'esplanade'),
    # Arcades
    ('arret-arcades', 'tram-neuve'), ('arret-arcades', 'halles'), ('arret-arcades', 'place-arc'),
    ('arret-arcades', 'place-arc-no'), ('arret-arcades', 'place-arc-so'), ('arret-arcades', 'lampions-e'),
    ('lampions-e', 'cabaret'), ('lampions-e', 'merciers-n'), ('place-arc', 'bazar'), ('place-arc-no', 'bazar'),
    ('place-arc', 'galtier'), ('place-arc-so', 'galtier'), ('place-arc', 'belair'), ('place-arc', 'fontaine-o'),
    ('belair', 'fontaine-o'), ('place-arc', 'montee-s'), ('montee-s', 'esc-bas'), ('merciers-n', 'esc-bas'),
    ('esc-bas', 'abattoirs-n'), ('abattoirs-n', 'abattoirs-square'), ('abattoirs-square', 'square'),
    ('abattoirs-square', 'fontaine-e'), ('fontaine-o', 'fontaine-e'), ('fontaine-e', 'puces'),
    ('fontaine-e', 'abattoirs-s'), ('abattoirs-s', 'neuve-abattoirs'), ('tram-neuve', 'neuve-abattoirs'),
    # Escaliers: 150 m de marches en lacets (longueur fixée plus bas)
    ('esc-bas', 'esc-haut'),
    # Hauteurs
    ('esc-haut', 'herbo'), ('herbo', 'parc-entree'), ('parc-entree', 'arret-hauteurs'),
    ('arret-hauteurs', 'valcourt'), ('valcourt', 'glycines-e'), ('glycines-e', 'saint-vallier'),
    ('saint-vallier', 'edith'), ('edith', 'lamy'), ('lamy', 'corbiere'), ('corbiere', 'glycines-o'),
    ('parc-entree', 'jardin'), ('jardin', 'pigeonnier'), ('pigeonnier', 'gloriette'), ('gloriette', 'radio'),
    ('jardin', 'belvedere-pied'), ('belvedere-pied', 'belvedere'), ('herbo', 'parc-e'), ('parc-e', 'gloriette'),
]
LONGUEURS_FIXEES = {('esc-bas', 'esc-haut'): 150.0, ('gloriette', 'radio'): 70.0,
                    ('jardin', 'pigeonnier'): 50.0}  # lacets: la pente du parc ne se monte pas en ligne droite


def dist(p, q):
    return math.hypot(p[0] - q[0], p[1] - q[1])


def graphe():
    g = {k: [] for k in N}
    for a, b in A:
        d = LONGUEURS_FIXEES.get((a, b)) or LONGUEURS_FIXEES.get((b, a)) or dist(N[a], N[b])
        g[a].append((b, d))
        g[b].append((a, d))
    return g


G = graphe()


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

# ---------------------------------------------------------------------------
# 7. Suite principale: trajets (noeuds visités, une flèche de tram quand on change de quartier)
# ---------------------------------------------------------------------------

ZONE_NOEUD = {}
for k, (x, y) in N.items():
    if y >= 316 and x < 249:
        ZONE_NOEUD[k] = 'gare'
    elif y >= 316:
        ZONE_NOEUD[k] = 'quais'
    elif y >= 250 and x < 249:
        ZONE_NOEUD[k] = 'gare'
    elif y >= 214 and x < 249:
        ZONE_NOEUD[k] = 'gare'
    elif y >= 140:
        ZONE_NOEUD[k] = 'arcades'
    else:
        ZONE_NOEUD[k] = 'hauteurs'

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


def trajets_acte(n):
    _, coul, seq = ACTES[n]
    pied, trams, legs = 0.0, [], []
    for a, b in zip(seq, seq[1:]):
        za, zb = ZONE_NOEUD[a], ZONE_NOEUD[b]
        if za == zb or (n, a, b) in A_PIED_ENTRE_ZONES:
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
    return pied, trams, legs

# ---------------------------------------------------------------------------
# 8. Géométrie de contrôle
# ---------------------------------------------------------------------------


def d_seg(p, a, b):
    ax, ay = a
    bx, by = b
    px, py = p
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


def sur_rue(p, sauf=()):
    for r in RUES:
        if r['id'] in sauf or r['c'] in ('pont', 'escalier', 'passage'):
            continue
        if d_poly(p, r['pts']) < r['l'] / 2:
            return r['id']
    for pl in PLACES:
        if dans_rect(p, pl['rect']):
            return pl['id']
    return None


def controler():
    erreurs = []
    # Îlots et repères: ni sur l'eau, ni sur une rue ou une place, ni dans l'emprise des voies.
    tout_bati = [('îlot %s %s' % (z, r), r) for z, r, _ in ILOTS] + [('repère %s' % b[0], b[2]) for b in REPERES
                                                                   if b[0] not in ('hall', 'horloge', 'cite',
                                                                                   'halles', 'galtier', 'puces',
                                                                                   'saint-vallier')]
    for nom, r in tout_bati:
        for p in points_rect(r, 1.0):
            if sur_eau(p):
                erreurs.append('%s sur l\'eau en %s' % (nom, p))
                break
            q = sur_rue(p)
            if q:
                erreurs.append('%s sur %s en %s' % (nom, q, p))
                break
            if dans_poly(p, EMPRISE) and not nom.startswith('repère siege') and not nom.startswith('repère rotonde'):
                erreurs.append('%s dans l\'emprise des voies en %s' % (nom, p))
                break
    # Deux îlots ne se chevauchent pas.
    for i, (z1, r1, _) in enumerate(ILOTS):
        for z2, r2, _ in ILOTS[i + 1:]:
            if r1[0] < r2[0] + r2[2] and r2[0] < r1[0] + r1[2] and r1[1] < r2[1] + r2[3] and r2[1] < r1[1] + r1[3]:
                erreurs.append('îlots qui se chevauchent: %s et %s' % (r1, r2))
    # Les repères posés hors îlot ne se chevauchent pas entre eux.
    libres = [b for b in REPERES]
    for i, b1 in enumerate(libres):
        for b2 in libres[i + 1:]:
            r1, r2 = b1[2], b2[2]
            if r1[0] < r2[0] + r2[2] and r2[0] < r1[0] + r1[2] and r1[1] < r2[1] + r2[3] and r2[1] < r1[1] + r1[3]:
                if (b1[0], b2[0]) not in (('halles', 'galtier'),) and r1 != r2:
                    erreurs.append('repères qui se chevauchent: %s et %s' % (b1[0], b2[0]))
    # Noeuds du graphe: jamais dans l'eau (sauf sur un pont), jamais dans un bâtiment.
    ponts = [r for r in RUES if r['c'] == 'pont']
    for k, p in N.items():
        if sur_eau(p) and not any(d_poly(p, r['pts']) <= r['l'] / 2 for r in ponts):
            erreurs.append('noeud %s dans l\'eau' % k)
        sous_passage = any(r['c'] == 'passage' and d_poly(p, r['pts']) <= r['l'] / 2 for r in RUES)
        for z, r, _ in ILOTS:
            if dans_rect(p, r, 0.6) and not sous_passage:
                erreurs.append('noeud %s dans l\'îlot %s' % (k, r))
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
        z = ZONE_NOEUD[k]
        d, _ = chemin(ARRET_ZONE[z], k)
        if d is None:
            erreurs.append('noeud %s hors de portée de son arrêt' % k)
    # Aucun passage à pied entre Gare et Arcades, Quais et Arcades, Quais et Hauteurs, Gare et Hauteurs.
    for z1, z2 in (('gare', 'arcades'), ('quais', 'arcades'), ('quais', 'hauteurs'), ('gare', 'hauteurs')):
        d, _ = chemin(ARRET_ZONE[z1], ARRET_ZONE[z2])
        if d is not None:
            erreurs.append('passage à pied interdit entre %s et %s (%d m)' % (z1, z2, d))
    return erreurs

# ---------------------------------------------------------------------------
# 9. Mesures pour plan.md
# ---------------------------------------------------------------------------


def aire_poly(poly):
    return abs(sum(x1 * y2 - x2 * y1 for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]))) / 2


PLONGEE = 50.0       # degrés, caméra encrée au zoom de jeu (INK_SETTINGS.camera.pitchFarDeg)
HAUTEURS_REPERES = {'siege': 36.0, 'hall': 22.0, 'horloge': 50.0, 'rotonde': 12.0, 'radio': 45.0}

POINTS_VUS = [  # (libellé, point, bâtiment de la porte à ignorer)
    ('marchepied de l\'autorail (quai 9 bis, x 52)', (52, 311), None),
    ('milieu du quai 9 bis', (72, 311.5), None), ('porte de la consigne', (95, 311.5), 'hall'),
    ('cour du siège (comptage des pas)', (46.5, 300), 'siege'), ('porte du siège', (40, 321), 'siege'),
    ('porte du hall sur la place', (121, 345), 'hall'), ('kiosque', (136, 368), None),
    ('boîte jaune du matin', (99, 350), None), ('porte et terrasse de la brasserie', (144, 369), 'brasserie'),
    ('arrêt « Gare »', (205, 349), None), ('porte de la Cité', (127, 450), 'cite'),
    ('arrêt « Port »', (368, 418), None), ('porte des Bains', (291, 413), 'bains'),
    ('porte du commissariat', (373, 390), 'commissariat'), ('porte de l\'imprimerie', (342, 356), 'imprimerie'),
    ('arrêt « Arcades »', (325, 200), None), ('vitrine du Bazar', (339, 173), 'bazar'),
    ('vitrine de Galtier', (355, 211), 'galtier'), ('porte des Halles (rue des Tramways)', (321, 194), 'halles'),
    ('arrêt « Hauteurs »', (322, 111), None), ('porte de Valcourt', (309, 107), 'valcourt'),
    ("porte d'Édith", (219, 108), 'edith'), ('jardin de Saint-Vallier', (240, 140), 'saint-vallier'),
]


def masque_camera(p, ignorer=None):
    """Premier volume qui cache p depuis la caméra par défaut (sud-ouest), ou None."""
    pente = math.sqrt(2) * math.tan(math.radians(PLONGEE))   # mètres de hauteur gagnés par pas (1 m en x et en y)
    vols = [(r, hauteur(nv) + 2.0, 'îlot de %d niveaux' % nv) for _, r, nv in ILOTS]
    for bid, nom, r, nv, _, _ in REPERES:
        if bid == ignorer:
            continue
        h = HAUTEURS_REPERES.get(bid, hauteur(nv) + 2.0 if nv else 8.0)
        vols.append((r, h, nom))
    ign = [b[2] for b in REPERES if b[0] == ignorer]
    for x, y, w, h in ign:
        # Côté de la façade où est le point: une façade nord ou est tourne le dos à la caméra.
        cotes = {'nord': abs(p[1] - y), 'sud': abs(p[1] - (y + h)), 'ouest': abs(p[0] - x), 'est': abs(p[0] - (x + w))}
        cote = min(cotes, key=cotes.get)
        if cote in ('nord', 'est'):
            return 'sa propre façade, tournée vers %s (dos à la caméra)' % ('le nord' if cote == 'nord' else "l'est")
    t = 0.5
    while t < 60:
        q = (p[0] - t, p[1] + t)
        for r, h, nom in vols:
            if dans_rect(q, r) and not any(dans_rect(q, g) for g in ign) and h > t * pente + 1.2:
                return nom
        t += 0.5
    return None


def mesures():
    out = {}
    out['camera'] = [(lib, masque_camera(p, ign)) for lib, p, ign in POINTS_VUS]
    # Distances du dossier 03, mesurées sur le graphe.
    paires = [
        ('Gare', 'porte de l\'autorail à la consigne (bout du quai 9 bis)', 'autorail', 'quai-9bis-e', 110),
        ('Gare', 'porte du hall au kiosque', 'hall-porte', 'kiosque', 30), ('Gare', 'hall au siège', 'hall', 'siege', 40),
        ('Gare', 'place à la brasserie', 'place', 'brasserie', 30), ('Gare', 'place à la Cité', 'place', 'cite', 90),
        ('Gare', 'place au dépôt des locomotives', 'place', 'rotonde', 120),
        ('Gare', 'porte du hall à l\'arrêt « Gare »', 'hall-porte', 'arret-gare', 60),
        ('Gare', 'quai 9 bis à la Cité', 'autorail', 'cite', 200),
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
    # Passages entre quartiers à pied.
    passages = []
    for lib, a, b, doc in (('halage: place de la Gare à l\'arrêt « Port »', 'place', 'arret-port', '400 m, « 4 à 5 min »'),
                           ('Escaliers: place des Arcades à l\'arrêt « Hauteurs »', 'place-arc', 'arret-hauteurs', '150 m de marches, « 2 min 30 à 3 min 30 »')):
        d, _ = chemin(a, b)
        s, mj = temps(d)
        passages.append((lib, doc, d, s, mj, d / COURSE))
    out['passages'] = passages
    # Tram: longueur des tronçons, vitesse qu'il faudrait pour tenir l'horaire.
    horaire = {'A1': 10, 'A2': 10, 'A3': 10, 'A4': 10, 'B': 8}
    trams = []
    for k, t in TRAM.items():
        lg = sum(dist(a, b) for a, b in zip(t['pts'], t['pts'][1:]))
        s_reel = horaire[k] * S_PAR_HEURE / 60.0
        trams.append((t['ligne'], t['de'], t['a'], lg, horaire[k], s_reel, lg / s_reel, lg / 7.0))
    out['trams'] = trams
    # Densité bâtie par quartier (îlots seuls, hors eau, voies et espaces verts publics).
    dens = []
    for z in ('gare', 'quais', 'arcades', 'hauteurs'):
        poly = ZONES[z]['poly']
        aire = aire_poly(poly)
        bati = sum(r[2] * r[3] for zz, r, _ in ILOTS if zz == z)
        rues = 0
        pas = 2.0
        y = 1.0
        n_tot = 0
        while y < H:
            x = 1.0
            while x < L:
                p = (x, y)
                if dans_poly(p, poly) and not sur_eau(p):
                    n_tot += 1
                    if sur_rue(p):
                        rues += 1
                x += pas
            y += pas
        niv = [nv for zz, r, nv in ILOTS if zz == z]
        moy = sum(r[2] * r[3] * nv for zz, r, nv in ILOTS if zz == z) / max(1, bati)
        dens.append((ZONES[z]['nom'], aire, bati, bati / aire, rues * pas * pas, min(niv), max(niv), moy))
    out['densite'] = dens
    # Continuité des façades: part des bords de rue bordés de bâti (échantillon tous les mètres).
    cont = []
    tout_bati = [r for _, r, _ in ILOTS] + [b[2] for b in REPERES]
    for z in ('gare', 'quais', 'arcades'):
        tot = bord = 0
        for r in RUES:
            if r['c'] in ('pont', 'escalier', 'passage', 'quai', 'ruelle'):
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
                        if sur_rue(p) or sur_eau(p):
                            continue
                        tot += 1
                        if any(dans_rect(p, rr) for rr in tout_bati):
                            bord += 1
                    t += 1
        cont.append((ZONES[z]['nom'], bord / max(1, tot)))
    out['continuite'] = cont
    # Hiérarchie des voies: longueur par classe.
    hier = {}
    for r in RUES:
        lg = sum(dist(a, b) for a, b in zip(r['pts'], r['pts'][1:]))
        hier.setdefault((r['c'], r['l']), []).append((r['nom'], lg))
    out['hierarchie'] = hier
    # Aubrune, pour comparer (plan source du jeu).
    au = os.path.join(JEU, 'donnees-src', 'lieux', 'aubrune', 'plan')
    with open(os.path.join(au, 'lieu.json'), encoding='utf-8') as f:
        lieu = json.load(f)
    with open(os.path.join(au, 'dehors', 'batiments.json'), encoding='utf-8') as f:
        bats = json.load(f)['batiments']
    bati_au = sum(b['rect'][2] * b['rect'][3] for b in bats if b['id'] != 'quai_b')
    out['aubrune'] = (lieu['taille']['largeur'], lieu['taille']['hauteur'], len(bats) - 1, bati_au)
    # Suite principale.
    out['actes'] = {n: trajets_acte(n) for n in ACTES}
    return out

# ---------------------------------------------------------------------------
# 10. Dessin
# ---------------------------------------------------------------------------


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def pts(seq, k=1.0, ox=0.0, oy=0.0):
    return ' '.join('%.1f,%.1f' % ((x - ox) * k, (y - oy) * k) for x, y in seq)


COUL_RUE = {'boulevard': '#BDB3A3', 'rue': '#CEC5B5', 'secondaire': '#D8D0C2', 'ruelle': '#DDD6C9',
            'quai': '#CFC6B4', 'passage': '#C9BFAE', 'pont': '#A08A6A', 'escalier': '#9C8E7A'}
EAU = '#7FA3BC'
ENCRE = '#2E2A26'
FOND = '#FFFDF5'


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


def dessiner_ensemble(m):
    K = 2.0                      # pixels par mètre
    TOP = 44
    PAN = 600
    LW, LH = int(L * K), int(H * K)
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (
        LW + PAN, LH + TOP + 10, LW + PAN, LH + TOP + 10), '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    o.append(svg_texte(12, 26, "Hautefonte: plan d'ensemble, 512 x 512 m (1 case = 1 m, tuiles de 32 m), nord en haut", 17, gras=True))
    # Échelle et nord dans le bandeau.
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
    # Carrière et hors jeu
    o.append('<polygon points="%s" fill="#CDC3AE" stroke="#A89C84" stroke-width="1" stroke-dasharray="4 3"/>' % pts(CARRIERE, K))
    # Zones
    for z in ZONES.values():
        o.append('<polygon points="%s" fill="%s" stroke="#8C7B60" stroke-width="1.2"/>' % (pts(z['poly'], K), z['coul']))
    for e in ESPACES_VERTS:
        o.append('<polygon points="%s" fill="#B9CC98" stroke="#7E9A62" stroke-width="0.8"/>' % pts(e['poly'], K))
    # Escarpement
    o.append('<polygon points="%s" fill="#C2AD86"/>' % pts(ESCARPEMENT, K))
    for x in range(290, 490, 6):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#8C7350" stroke-width="1"/>' % (x * K, 123 * K, (x - 3) * K, 139 * K))
    # Emprise des voies
    o.append('<polygon points="%s" fill="#D4CDBE" stroke="#8C8172" stroke-width="1"/>' % pts(EMPRISE, K))
    # Eau
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linejoin="round"/>' % (pts(MIRANDE['axe'], K), EAU, MIRANDE['larg'] * K))
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g"/>' % (pts(CANAL['axe'], K), EAU, CANAL['larg'] * K))
    ex, ey, ew, eh = ECLUSE
    o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#5F87A3" stroke="%s" stroke-width="1"/>' % (ex * K, (ey + 4) * K, ew * K, (eh - 8) * K, ENCRE))
    # Rues et places
    for r in sorted(RUES, key=lambda r: -r['l']):
        cap = 'square' if r['c'] not in ('escalier',) else 'round'
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linecap="%s" stroke-linejoin="round"/>' % (
            pts(r['pts'], K), COUL_RUE[r['c']], r['l'] * K, 'butt' if r['c'] == 'pont' else cap))
    for pl in PLACES:
        x, y, w, h = pl['rect']
        o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#D9CCAF" stroke="#9C8B6C" stroke-width="0.8"/>' % (x * K, y * K, w * K, h * K))
    # Voies ferrées
    for v in VOIES:
        o.append('<polyline points="%s" fill="none" stroke="#5B5248" stroke-width="1.4"/>' % pts(v['pts'], K))
    # Îlots
    for z, (x, y, w, h), nv in ILOTS:
        g = max(0, min(1, (nv - 2) / 6))
        c = '#%02X%02X%02X' % (int(196 - 70 * g), int(176 - 70 * g), int(150 - 60 * g))
        o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="%s" stroke="#5A4A3A" stroke-width="0.8"/>' % (x * K, y * K, w * K, h * K, c))
    # Repères
    for bid, nom, (x, y, w, h), nv, porte, z in REPERES:
        if bid in ('hall',):
            o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#C9D3D6" stroke="%s" stroke-width="1.2" stroke-dasharray="5 2"/>' % (x * K, y * K, w * K, h * K, ENCRE))
        elif bid == 'rotonde':
            o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#A79B88" stroke="%s" stroke-width="1"/>' % (x * K, y * K, w * K, h * K, ENCRE))
            o.append('<circle cx="%g" cy="%g" r="%g" fill="#8E806C" stroke="%s"/>' % ((x + 30) * K, (y + 16) * K, 15 * K, ENCRE))
        else:
            o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#7E5F4A" stroke="%s" stroke-width="1.2"/>' % (x * K, y * K, w * K, h * K, ENCRE))
    # Tram
    for k, t in TRAM.items():
        coul = '#B5452F' if t['ligne'] == 'A' else '#2F6E9E'
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="2.4" stroke-linejoin="round"/>' % (pts(t['pts'], K), coul))
        for i, j in t['souterrain']:
            o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="5" stroke-dasharray="2 3" opacity="0.9"/>' % (pts(t['pts'][i:j + 1], K), FOND))
    for nom, (x, y) in ARRETS.items():
        o.append('<circle cx="%g" cy="%g" r="6" fill="%s" stroke="%s" stroke-width="2"/>' % (x * K, y * K, FOND, ENCRE))
        o.append('<text x="%g" y="%g" font-family="DejaVu Sans" font-size="8" font-weight="bold" text-anchor="middle" fill="%s">T</text>' % (x * K, y * K + 3, ENCRE))
    # Trajets de la suite principale (à pied), décalés par acte
    for n, (lib, coul, _) in ACTES.items():
        _, _, legs = m['actes'][n]
        dec = (n - 3) * 1.6
        for p in legs:
            if len(p) < 2:
                continue
            o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="2" opacity="0.75" stroke-linejoin="round"/>' % (
                ' '.join('%.1f,%.1f' % ((N[k][0]) * K + dec, (N[k][1]) * K + dec) for k in p), coul))
    # Grille des tuiles (discrète)
    for i in range(0, L + 1, TUILE):
        o.append('<line x1="%g" y1="0" x2="%g" y2="%g" stroke="%s" stroke-width="0.5" opacity="0.18"/>' % (i * K, i * K, LH, ENCRE))
    for j in range(0, H + 1, TUILE):
        o.append('<line x1="0" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.5" opacity="0.18"/>' % (j * K, LW, j * K, ENCRE))
    et = Etiquettes()
    # Noms des quartiers
    for (zx, zy), txt in (((40, 500), 'LA GARE'), ((385, 502), 'LES QUAIS'), ((412, 136), 'LES ARCADES'),
                          ((150, 12), 'LES HAUTEURS')):
        o.append(svg_texte(zx * K, zy * K, txt, 15, gras=True, coul='#5A4632', fond=FOND))
        et.poser(zx * K, zy * K, txt, 15, nom=txt)
    # Noms d'eau et d'ouvrages
    for (x, y), txt, rot in (((20, 150), 'la Mirande', 10), ((470, 446), 'Grand Canal', 0),
                             ((10, 60), 'ancienne carrière (hors jeu)', 0), ((380, 268), 'voies vers Aubrune', 0),
                             ((150, 266), 'Gare Centrale: voies 1 à 11 et 9 bis', 0),
                             ((330, 10), 'sommet de la colline: 60 m au-dessus de l\'arrêt', 0),
                             ((300, 131), 'escarpement, 24 m', 0)):
        o.append(svg_texte(x * K, y * K, txt, 10, coul='#24435A' if 'Mirande' in txt or 'Canal' in txt else ENCRE, rot=rot, fond=FOND))
        et.poser(x * K, y * K, txt, 10, nom=txt)
    for nom, (x, y) in OUVRAGES_TRAM:
        o.append(svg_texte(x * K + 7, y * K + 3, nom, 8.5, coul='#7A2E20', fond=FOND))
        et.poser(x * K + 7, y * K + 3, nom, 8.5, nom=nom)
    # Pastilles numérotées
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
        y += 12.6
    y += 6
    o.append(svg_texte(px, y, 'Légende', 12, gras=True))
    y += 14
    for coul, txt in ((COUL_LIEU['histoire'], "lieu d'histoire"), (COUL_LIEU['commerce'], 'commerce'),
                      (COUL_LIEU['service'], 'service, arrêt'), (COUL_LIEU['activite'], 'activité, fête'),
                      (COUL_LIEU['repere'], 'repère, point de vue')):
        o.append('<circle cx="%d" cy="%d" r="5" fill="%s"/>' % (px + 6, y - 4, coul) + svg_texte(px + 16, y, txt, 9.5))
        y += 12
    col2 = px + 290
    y2 = y - 60
    for coul, txt, larg in (('#B5452F', 'tram A, la Ceinture (sens unique)', 2.4), ('#2F6E9E', 'tram B, la Rapide', 2.4),
                            ('#5B5248', 'voie ferrée', 1.4), (EAU, 'eau (Mirande, canal)', 6)):
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="%g"/>' % (col2, y2 - 4, col2 + 24, y2 - 4, coul, larg) + svg_texte(col2 + 30, y2, txt, 9.5))
        y2 += 12
    o.append('<circle cx="%d" cy="%d" r="5" fill="%s" stroke="%s" stroke-width="1.5"/>' % (col2 + 12, y2 - 4, FOND, ENCRE) + svg_texte(col2 + 30, y2, 'arrêt de tram', 9.5))
    y2 += 12
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3" stroke-dasharray="2 3"/>' % (col2, y2 - 4, col2 + 24, y2 - 4, ENCRE) + svg_texte(col2 + 30, y2, 'tram en tunnel', 9.5))
    y += 6
    o.append(svg_texte(px, y, 'Bâti (gris plus sombre = plus haut), repères en brun', 9.5))
    y += 12
    for nv in (2, 3, 4, 5, 6):
        g = max(0, min(1, (nv - 2) / 6))
        c = '#%02X%02X%02X' % (int(196 - 70 * g), int(176 - 70 * g), int(150 - 60 * g))
        o.append('<rect x="%d" y="%d" width="22" height="9" fill="%s" stroke="#5A4A3A" stroke-width="0.6"/>' % (px + (nv - 2) * 78, y - 8, c) + svg_texte(px + (nv - 2) * 78 + 26, y, '%d niv.' % nv, 9))
    y += 16
    o.append(svg_texte(px, y, 'Rues: largeur de façade à façade', 9.5, gras=True))
    y += 12
    for c, txt in (('boulevard', 'boulevard 20 m'), ('rue', 'rue 12 à 14 m'), ('secondaire', 'rue secondaire 8 à 12 m'),
                   ('ruelle', 'ruelle, passage 4 à 6 m')):
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="8"/>' % (px, y - 4, px + 24, y - 4, COUL_RUE[c]) + svg_texte(px + 30, y, txt, 9.5))
        y += 12
    y += 6
    o.append(svg_texte(px, y, 'Trajets à pied de la suite principale', 9.5, gras=True))
    y += 12
    for n, (lib, coul, _) in ACTES.items():
        pied, trs, _ = m['actes'][n]
        o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3"/>' % (px, y - 4, px + 24, y - 4, coul))
        o.append(svg_texte(px + 30, y, '%s: %d m à pied, %d tronçons de tram' % (lib, pied, len(trs)), 9))
        y += 12
    o.append('</svg>')
    return '\n'.join(o), et


# ---------------------------------------------------------------------------
# Prototype: zone agrandie (tuiles 0 à 6 en x, 9 à 13 en y)
# ---------------------------------------------------------------------------

PROTO = (0, 288, 224, 160)

# Hauteur des façades autour du prototype, en niveaux, par îlot (rappel des îlots ci-dessus) et repères.
VUES_ARRIVEE = [
    ('V1', 'descente de l\'autorail', (58, 311), 14),
    ('V2', 'le quai, la rame de 5 h 20 sur la voie 9', (78, 309), 18),
    ('V3', 'le hall, la consigne', (112, 330), 18),
    ('V4', 'sortie sur la place (scène à 28 m)', (121, 356), 28),
    ('V5', 'kiosque, brasserie, premier tram', (150, 360), 18),
]

FLUX = [  # (points, intensité 1 à 3, libellé)
    ([(150, 306), (130, 318), (121, 340), (121, 356)], 3, 'voyageurs des voies 10 et 11'),
    ([(126, 360), (160, 352), (200, 349)], 3, 'vers le tram'),
    ([(118, 362), (118, 400), (118, 440)], 2, 'rue de la Lampisterie'),
    ([(124, 440), (124, 400), (124, 370)], 2, None),
    ([(110, 360), (93, 348), (90, 332), (40, 326)], 1, 'employés du siège'),
    ([(198, 440), (198, 360)], 2, None),
    ([(132, 374), (141, 372)], 1, None),
]


def dessiner_prototype(m):
    K = 5.0
    ox, oy, pw, ph = PROTO
    TOP = 48
    PAN = 560
    LW, LH = int(pw * K), int(ph * K)
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (
        LW + PAN, LH + TOP + 10, LW + PAN, LH + TOP + 10), '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    o.append(svg_texte(12, 26, 'Hautefonte, zone du prototype: 224 x 160 m (x 0 à 224, y 288 à 448), 35 tuiles de 32 m', 16, gras=True))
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

    o.append('<polygon points="%s" fill="#D4CDBE" stroke="#8C8172"/>' % P(EMPRISE))
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g"/>' % (P(MIRANDE['axe']), EAU, MIRANDE['larg'] * K))
    # quais de gare entre les voies (bandes claires)
    for y0, y1 in ((258.7, 264.3), (269.7, 275.3), (280.7, 286.3), (291.7, 297.3)):
        o.append(R((92, y0, 238, y1 - y0), fill='#E4DED0', stroke='#A89E8E', stroke_width='0.6'))
    o.append(R((118, 313.5, 38, 2.5), fill='#E4DED0'))
    for r in sorted(RUES, key=lambda r: -r['l']):
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%g" stroke-linecap="square" stroke-linejoin="round"/>' % (
            P(r['pts']), COUL_RUE[r['c']], r['l'] * K))
    for pl in PLACES:
        o.append(R(pl['rect'], fill='#D9CCAF', stroke='#9C8B6C', stroke_width='1'))
    for v in VOIES:
        o.append('<polyline points="%s" fill="none" stroke="#5B5248" stroke-width="3"/>' % P(v['pts']))
    # heurtoir de la 9 bis, autorail (silhouette pointillée)
    o.append(R((48, 305.5, 1.2, 3), fill=ENCRE))
    o.append(R((49.5, 305.3, 24, 3.4), fill='none', stroke='#6B4A2A', stroke_width='2', stroke_dasharray='6 3'))
    o.append(R((84, 297.9, 80, 3.6), fill='none', stroke='#3F6F8F', stroke_width='2', stroke_dasharray='6 3'))
    # grille du quai 9 bis
    o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="2" stroke-dasharray="1 2"/>' % ((49 - ox) * K, (314.2 - oy) * K, (96 - ox) * K, (314.2 - oy) * K, ENCRE))
    for z, r, nv in ILOTS:
        g = max(0, min(1, (nv - 2) / 6))
        c = '#%02X%02X%02X' % (int(196 - 70 * g), int(176 - 70 * g), int(150 - 60 * g))
        o.append(R(r, fill=c, stroke='#5A4A3A', stroke_width='1'))
    for bid, nom, r, nv, porte, z in REPERES:
        if bid == 'hall':
            o.append(R(r, fill='#C9D3D6', stroke=ENCRE, stroke_width='2', stroke_dasharray='8 3'))
        elif bid == 'rotonde':
            continue
        else:
            o.append(R(r, fill='#7E5F4A', stroke=ENCRE, stroke_width='1.6'))
        if porte:
            o.append('<rect x="%.1f" y="%.1f" width="10" height="10" fill="#F2C230" stroke="%s" transform="rotate(45 %.1f %.1f)"/>' % (
                (porte[0] - ox) * K - 5, (porte[1] - oy) * K - 5, ENCRE, (porte[0] - ox) * K, (porte[1] - oy) * K))
    # terrasse de la brasserie, consigne, guichet
    o.append(R((138, 356, 8, 26), fill='#E8C9A0', stroke='#8C6A40', stroke_dasharray='3 2'))
    for j in range(4):
        o.append('<circle cx="%g" cy="%g" r="4" fill="#FFFDF5" stroke="#8C6A40"/>' % ((142 - ox) * K, (360 + 6 * j - oy) * K))
    o.append(R((97, 318, 14, 3), fill='#A47E58', stroke=ENCRE))
    # tram et arrêt
    for k, t in TRAM.items():
        coul = '#B5452F' if t['ligne'] == 'A' else '#2F6E9E'
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="4" stroke-linejoin="round"/>' % (P(t['pts']), coul))
    o.append(R((207.5, 341, 3, 16), fill='#F4EFE3', stroke=ENCRE, stroke_width='1.2'))
    # mobilier: borne-fontaine, réverbères, arbres d'alignement, boîte jaune, kiosque
    o.append('<circle cx="%g" cy="%g" r="9" fill="#5E7F5A" stroke="%s"/>' % ((121 - ox) * K, (364 - oy) * K, ENCRE))
    o.append(R((134, 366, 4, 4), fill='#3F6F8F', stroke=ENCRE, stroke_width='1.5'))
    o.append('<circle cx="%g" cy="%g" r="5" fill="#F2C230" stroke="%s" stroke-width="1.5"/>' % ((99 - ox) * K, (350 - oy) * K, ENCRE))
    for y in range(362, 448, 12):
        for x in (189.5, 206.5):
            o.append('<circle cx="%g" cy="%g" r="7" fill="#9CB57E" stroke="#5E7A44"/>' % ((x - ox) * K, (y - oy) * K))
    for (x, y) in ((100, 346), (146, 346), (100, 382), (146, 382), (113.5, 396), (128.5, 396), (113.5, 420),
                   (128.5, 420), (113.5, 444), (128.5, 444), (170, 345), (60, 333), (20, 333)):
        o.append('<circle cx="%g" cy="%g" r="3" fill="%s"/>' % ((x - ox) * K, (y - oy) * K, ENCRE))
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
        o.append('<polyline points="%s" fill="none" stroke="#7A2E20" stroke-width="%g" opacity="0.55" marker-end="url(#fl)" stroke-linejoin="round"/>' % (P(seq), 2 + 2.5 * k))
    # trajet de la première étape
    _, p1 = chemin('autorail', 'hall')
    _, p2 = chemin('hall', 'kiosque')
    _, p3 = chemin('kiosque', 'siege')
    for p in (p1, p2, p3):
        o.append('<polyline points="%s" fill="none" stroke="#B5452F" stroke-width="3.5" stroke-dasharray="10 5" stroke-linejoin="round"/>' % P([N[k] for k in p]))
    # points de vue (empreinte au sol de la vue, caméra par défaut au sud-ouest, plongée de 50 degrés)
    for vid, lib, (cx, cy), larg in VUES_ARRIVEE:
        prof = larg * 9 / 16 / math.sin(math.radians(50))
        ux, uy = 1 / math.sqrt(2), 1 / math.sqrt(2)      # droite de l'écran: vers le sud-est
        vx, vy = 1 / math.sqrt(2), -1 / math.sqrt(2)     # profondeur: vers le nord-est
        c = [(cx + sx * larg / 2 * ux + sy * prof / 2 * vx, cy + sx * larg / 2 * uy + sy * prof / 2 * vy)
             for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        o.append('<polygon points="%s" fill="none" stroke="#3F6F8F" stroke-width="2" stroke-dasharray="7 4"/>' % P(c))
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#3F6F8F" stroke-width="2" marker-end="url(#fl)"/>' % (
            (cx - 4 * vx - ox) * K, (cy - 4 * vy - oy) * K, (cx + 1 * vx - ox) * K, (cy + 1 * vy - oy) * K))
        o.append('<circle cx="%g" cy="%g" r="11" fill="#3F6F8F"/>' % ((cx - 5 * vx - ox) * K, (cy - 5 * vy - oy) * K))
        o.append(svg_texte((cx - 5 * vx - ox) * K, (cy - 5 * vy - oy) * K + 4, vid, 10, coul='#FFFFFF', ancre='middle', gras=True))
    # grille des tuiles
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

    # Étiquettes: lieux, largeurs, niveaux, distances
    T(118, 306.6, 'voie 10', 9, coul='#5B5248')
    T(150, 312.4, 'voie 11', 9, coul='#5B5248')
    T(166, 302.6, 'voie 9: rame de banlieue de 5 h 20 (80 m)', 9, coul='#3F6F8F')
    T(52, 303.6, 'autorail 5 h 12 (24 m)', 9, coul='#6B4A2A')
    T(63, 317.4, 'quai 9 bis: 47 x 5 m', 9.5, gras=True)
    T(4, 300, 'SIÈGE', 11, gras=True, coul='#FFFFFF', fond='#7E5F4A')
    T(4, 293, '10 niv., 36 m', 9, coul='#FFFFFF', fond='#7E5F4A')
    T(53, 296.6, 'fenêtre du 512, potence', 8.5)
    T(53, 300, 'et escalier de secours', 8.5)
    T(4, 316.4, 'guichet des badges', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T(99, 327, 'HALL (verrière, 22 m)', 10, gras=True, fond='#C9D3D6')
    T(99, 322.4, 'consigne', 8.5, fond='#C9D3D6')
    T(157, 322.6, "tour de l'Horloge", 8.5)
    T(158, 340.6, '50 m', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T(103, 377, 'place de la Gare 50 x 40 m', 10, gras=True, fond='#D9CCAF')
    T(126, 362, 'kiosque', 8.5, fond='#D9CCAF')
    T(102, 355, 'boîte jaune', 8.5, fond='#D9CCAF')
    T(148, 374, 'BRASSERIE', 9.5, gras=True, coul='#FFFFFF', fond='#7E5F4A')
    T(148, 379, '5 niv., 17 m', 8.5, coul='#FFFFFF', fond='#7E5F4A')
    T(130, 356.8, 'terrasse', 8.5, fond='#E8C9A0')
    T(168, 337.4, 'arrêt « Gare » A et B (quai à l\'est)', 9, gras=True, fond='#F4EFE3')
    T(130, 404.6, '5 niv., 17 m', 9)
    T(98, 400, '5 niv.', 9)
    T(8, 372, '5 niv., 17 m', 9)
    T(56, 372, '5 niv., 17 m', 9)
    T(130, 445, 'Cité des cheminots, 6 niv.', 9, coul='#FFFFFF', fond='#7E5F4A')
    T(56, 446, '5 niv.', 9)
    T(8, 446, '5 niv.', 9)
    T(210, 380, '5 niv.', 9)
    T(218, 346, 'dépôt des trams', 8, coul='#FFFFFF', fond='#7E5F4A', rot=-90)
    T(116, 412, 'rue de la Lampisterie 14 m', 9, gras=True, rot=-90)
    T(193, 436, 'boulevard de la Mirande 20 m', 9, gras=True, rot=-90)
    T(16, 324, 'rue de la Compagnie 12 m', 9, gras=True, fond='#CEC5B5')
    T(150, 351, "rue de l'Horloge 10 m", 8.5, fond='#D8D0C2')
    T(184, 404, 'rue du Buffet 12 m', 8.5, rot=-90)
    T(8, 418, 'rue du Terminus 12 m', 9, gras=True, fond='#CEC5B5')
    T(50, 410, 'rue des Aiguilleurs 10 m', 8.5, rot=-90)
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
                'Losange jaune: porte. Points noirs: réverbères. Cercles verts: arbres.',
                'Pointillés bruns: autorail et rame de banlieue à quai.',
                'Tirets gris: tuiles de rendu de 32 m.'):
        o.append(svg_texte(px, y, txt, 9.5))
        y += 12.5
    y += 6
    o.append(svg_texte(px, y, 'Distances à pied (graphe des rues)', 12, gras=True))
    y += 15
    for a, b, lib in (('autorail', 'quai-9bis-e', "porte de l'autorail à la consigne"), ('hall-porte', 'kiosque', 'porte du hall au kiosque'),
                      ('kiosque', 'siege', 'kiosque au siège'), ('place', 'brasserie', 'place à la brasserie'),
                      ('hall', 'arret-gare', "hall à l'arrêt « Gare »"), ('place', 'cite', 'place à la Cité')):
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
    # Intérieur de la brasserie (déporté sur la grille, dessiné ici au 1/1 m = 12 px)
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
    # cloison salle et cuisine (x 16), passe-plat (y 5 à 7)
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3"/>' % (bx0 + 16 * k, by0, bx0 + 16 * k, by0 + 5 * k, ENCRE))
    o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3"/>' % (bx0 + 16 * k, by0 + 7 * k, bx0 + 16 * k, by0 + 14 * k, ENCRE))
    o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#E9C46A" stroke="%s"/>' % (bx0 + 15 * k, by0 + 5 * k, 2 * k, 2 * k, ENCRE))
    # comptoir (salle, le long de la cloison), tables (8), fourneaux, plan de travail, évier, réserve
    o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#A47E58" stroke="%s"/>' % (bx0 + 13 * k, by0 + 8 * k, 2 * k, 5 * k, ENCRE))
    for (tx, ty) in ((2, 2), (6, 2), (10, 2), (2, 6), (6, 6), (10, 6), (2, 10), (6, 10)):
        o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="#FFFDF5" stroke="%s"/>' % (bx0 + tx * k, by0 + ty * k, 2 * k, 2 * k, ENCRE))
    for (tx, ty, w, h, c) in ((22, 1, 2, 6, '#5C6670'), (18, 1, 3, 1, '#A47E58'), (18, 9, 4, 1, '#A47E58'), (22, 9, 2, 2, '#7FA3BC'),
                              (18, 12, 6, 2, '#C9BFAE')):
        o.append('<rect x="%d" y="%d" width="%d" height="%d" fill="%s" stroke="%s"/>' % (bx0 + tx * k, by0 + ty * k, w * k, h * k, c, ENCRE))
    # porte sur la place (mur ouest, y 7), porte de service (est)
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
    o.append('</svg>')
    return '\n'.join(o), et


# ---------------------------------------------------------------------------
# 11. Tableaux de plan.md
# ---------------------------------------------------------------------------

def nombre(x, dec=0):
    s = ('%.' + str(dec) + 'f') % x
    return s.replace('.', ',')


def tableaux(m):
    t = {}
    l = ['| Quartier | Trajet | Dossier 03 | Plan | Marche (réel) | Horloge du jeu |', '|---|---|---|---|---|---|']
    for q, lib, doc, d, s, mj in m['distances']:
        l.append('| %s | %s | %d m | %d m | %s | %s |' % (q, lib, doc, d, fmt_s(s), fmt_jeu(mj)))
    t['distances'] = '\n'.join(l)
    l = ['| Passage | Dossier 03 | Plan | Marche (réel) | Horloge du jeu | Course (réel) |', '|---|---|---|---|---|---|']
    for lib, doc, d, s, mj, c in m['passages']:
        l.append('| %s | %s | %d m | %s | %s | %s |' % (lib, doc, d, fmt_s(s), fmt_jeu(mj), fmt_s(c)))
    t['passages'] = '\n'.join(l)
    l = ['| Ligne | Tronçon | Longueur | Horaire (min de jeu) | Durée réelle | Vitesse pour tenir l\'horaire | Durée à 7 m/s |',
         '|---|---|---|---|---|---|---|']
    for lig, de, a, lg, h_, s_, v, s7 in m['trams']:
        l.append('| %s | %s vers %s | %d m | %d | %s | %s m/s (%d km/h) | %s |' % (lig, de, a, lg, h_, fmt_s(s_), nombre(v, 1), round(v * 3.6), fmt_s(s7)))
    t['trams'] = '\n'.join(l)
    l = ['| Quartier | Surface | Bâti (îlots) | Part bâtie | Rues et places | Niveaux | Niveau moyen pondéré |', '|---|---|---|---|---|---|---|']
    for nom, aire, bati, part, rues, nmin, nmax, moy in m['densite']:
        l.append('| %s | %d m² | %d m² | %d %% | %d m² | %d à %d | %s |' % (nom, aire, bati, round(100 * part), rues, nmin, nmax, nombre(moy, 1)))
    lw, lh, nb, ba = m['aubrune']
    l.append('| Aubrune (tout le lieu) | %d m² (%d x %d) | %d m² (%d bâtiments) | %s %% | | 1 à 3 | |' % (lw * lh, lw, lh, ba, nb, nombre(100 * ba / (lw * lh), 1)))
    t['densite'] = '\n'.join(l)
    l = ['| Quartier | Bords de rue bordés de façades |', '|---|---|']
    for nom, c in m['continuite']:
        l.append('| %s | %d %% |' % (nom, round(100 * c)))
    t['continuite'] = '\n'.join(l)
    l = ['| Classe | Largeur | Longueur | Rues |', '|---|---|---|---|']
    ordre = ['boulevard', 'rue', 'quai', 'secondaire', 'ruelle', 'passage', 'escalier', 'pont']
    for (c, w), rr in sorted(m['hierarchie'].items(), key=lambda kv: (ordre.index(kv[0][0]), -kv[0][1])):
        l.append('| %s | %d m | %d m | %s |' % (c, w, sum(x[1] for x in rr), ', '.join(x[0] for x in rr)))
    t['hierarchie'] = '\n'.join(l)
    l = ['| Acte | À pied | Marche (réel) | Horloge du jeu | Tronçons de tram |', '|---|---|---|---|---|']
    for n, (lib, coul, seq) in ACTES.items():
        pied, trs, _ = m['actes'][n]
        s, mj = temps(pied)
        l.append('| %s | %d m | %s | %s | %d (%s) |' % (lib, pied, fmt_s(s), fmt_jeu(mj), len(trs),
                                                     ', '.join('%s %s-%s' % (a, b[:2], c[:2]) for a, b, c in trs) or 'aucun'))
    t['actes'] = '\n'.join(l)
    l = ['| Point (hauteur de buste 1,2 m) | Caméra par défaut (sud-ouest, 50 degrés) |', '|---|---|']
    for lib, nom in m['camera']:
        l.append('| %s | %s |' % (lib, 'vu' if nom is None else 'caché par: ' + nom))
    t['camera'] = '\n'.join(l)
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


def main():
    err = controler()
    m = mesures()
    s1, e1 = dessiner_ensemble(m)
    s2, e2 = dessiner_prototype(m)
    with open(os.path.join(ICI, 'plan-ensemble.svg'), 'w', encoding='utf-8') as f:
        f.write(s1)
    with open(os.path.join(ICI, 'plan-prototype.svg'), 'w', encoding='utf-8') as f:
        f.write(s2)
    if os.path.exists(os.path.join(ICI, 'plan.md')):
        injecter(tableaux(m))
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
