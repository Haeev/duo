"""Plan vu du dessus de Combe-Veilleuse (papier, avant toute 3D).

Une seule source: les données de ce fichier (repère du jeu: 1 unité = 1 m, x vers l'est,
y vers le sud, origine au coin nord-ouest; tuiles de 32 m, ADR 0022; altitude en mètres
au-dessus du quai). Le script dessine `plan-ensemble.svg` et `plan-prototype.svg`, contrôle
la pose (chevauchements, eau, voies, marches, pentes, accès par acte, étiquettes, caméra) et
réécrit les tableaux marqués « généré » de `plan.md`.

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

L, H = 160, 224
TUILE = 32

# Réglages du jeu (donnees/commun/reglages.json): vitesse de marche et horloge.
with open(os.path.join(JEU, 'donnees', 'commun', 'reglages.json'), encoding='utf-8') as f:
    _REG = json.load(f)
MARCHE = _REG['movement']['walkSpeed']          # m/s
COURSE = _REG['movement']['runSpeed']           # m/s
S_PAR_HEURE = _REG['clock']['secondsPerHour']   # secondes réelles par heure de jeu
MIN_JEU_PAR_S = 60.0 / S_PAR_HEURE              # minutes de jeu par seconde réelle

# Caméra encrée au zoom de jeu (src/rendu/encre/reglages.ts, INK_SETTINGS.camera) et lacet de
# départ (src/rendu/reglages.ts: 45 degrés, la caméra regarde vers le nord-est).
PLONGEE = 50.0
LARGEUR_VUE = 18.0
ASPECT = 9.0 / 16.0           # fenêtre de 1536 x 864 points chez le client

# Marches à taille humaine (contrôle): contremarche 15 à 18 cm, giron 27 à 33 cm,
# un palier de 1,2 m au plus toutes les 16 marches.
CONTREMARCHE = (0.15, 0.18)
GIRON = (0.27, 0.33)
MARCHES_PAR_VOLEE = 16
PALIER = 1.2

# ---------------------------------------------------------------------------
# 1. Le terrain: étages, talus, eau, voies
# ---------------------------------------------------------------------------

# Étages (03 section 1): polygone praticable, altitude du sol (min, max), acte d'ouverture.
ETAGES = [
    {'id': 'col', 'n': 5, 'nom': 'Le Col', 'alt': (50, 55), 'acte': 4, 'coul': '#D9DCD3',
     'poly': [(60, 0), (160, 0), (160, 24), (60, 24)]},
    {'id': 'bains', 'n': 4, 'nom': 'Les Bains', 'alt': (38, 47), 'acte': 4, 'coul': '#D3D9CF',
     'poly': [(24, 26), (160, 26), (160, 70), (24, 70)]},
    {'id': 'tilleuls', 'n': 3, 'nom': 'Les Tilleuls', 'alt': (28, 36), 'acte': 3, 'coul': '#D6D8C6',
     'poly': [(4, 72), (160, 72), (160, 100), (4, 100)]},
    {'id': 'ecailles', 'n': 2, 'nom': 'Les Écailles', 'alt': (19, 26), 'acte': 3, 'coul': '#D0D3CE',
     'poly': [(0, 106), (160, 106), (160, 132), (0, 132)]},
    {'id': 'grand-rue', 'n': 1, 'nom': 'La Grand-Rue', 'alt': (8, 15), 'acte': 1, 'coul': '#DCD6C8',
     'poly': [(28, 138), (160, 138), (160, 163), (129, 163), (129, 165), (54, 165), (54, 166), (28, 166)]},
    {'id': 'terminus', 'n': 0, 'nom': 'Le Terminus', 'alt': (0, 0), 'acte': 1, 'coul': '#E2DCCD',
     'poly': [(0, 182), (30, 182), (30, 183), (160, 183), (160, 224), (0, 224)]},
]
# Talus entre étages: pente raide tenue par des murs de pierre sèche, non praticable hors des
# chemins (rampe, escaliers, lacets). Bandes (y0, y1, x0); un étage qui y entre passe devant.
# Talus du Terminus élargi le 2026-12-29 (ADR 0028: 35 degrés au plus, sinon un mur; plan.md 4.6).
TALUS = [(24, 26, 60), (70, 72, 24), (100, 106, 0), (132, 138, 0), (163, 183, 0)]
# Murs de soutènement du prototype: ce que le talus ne peut pas tenir (donnees-src, etages.json).
MURS = [('mur de la Grand-Rue', [(54, 165.5), (128.5, 165.5), (129.5, 163.5), (160, 163.5)]),
        ('mur de la placette', [(27.5, 156), (27.5, 166.5), (37.5, 166.5)]),
        ('marche entre auberge et tabac', [(92.5, 138.5), (92.5, 149.5)]),
        ('marche entre fournil et D2', [(64.5, 156.5), (64.5, 163.5)]),
        ('muret aval de la rampe', [(72, 173.9), (96, 178.9), (138, 185)])]
# Hors jeu: rochers et pentes de la combe (flancs ouest et nord-ouest).
HORS_JEU = [
    [(0, 0), (60, 0), (60, 26), (24, 26), (24, 70), (4, 72), (4, 100), (0, 100)],
    [(0, 138), (28, 138), (28, 166), (0, 166)],
]
FRONT_CARRIERE = [(0, 100), (22, 100), (22, 106), (5, 106), (5, 132), (0, 132)]  # front de taille

# Lac de brume (B1): 80 m de long, niveau +42, retenu au sud par une moraine.
LAC = [(56, 33), (90, 30), (122, 30), (136, 34), (137, 50), (128, 56), (96, 56), (62, 56), (56, 48)]
MORAINE = (56, 56, 82, 6)   # crête de la moraine (x, y, l, h), sud du lac
NIVEAU_LAC = 42.0
# Ruisseau: du déversoir du lac jusqu'à la vallée (largeur 2 m).
RUISSEAU = [(76, 56), (76, 74), (77, 100), (78, 108), (74, 110), (72, 118), (72, 138), (72, 168),
            (72, 184), (116, 184), (116, 224)]
LARG_RUISSEAU = 2.0
BASSIN_MULETS = (66, 110, 16, 7)   # E5, alimenté par le ruisseau

# Voies ferrées (repère: nord en haut). Voie 1 de la vallée (ouest) au heurtoir.
HEURTOIR = (96.0, 204.0)
VOIES = [
    {'id': 'voie principale', 'pts': [(0, 204), (96, 204)]},
    {'id': 'voie de garage', 'pts': [(34, 204), (44, 199), (92, 199)]},
    {'id': 'voie de la plaque', 'pts': [(2, 204), (10, 200), (14, 198)]},
    {'id': 'voie de la remise', 'pts': [(14, 186), (14, 182)]},
]
PLAQUE = (14.0, 192.0, 6.0)   # centre et rayon de la fosse (12 m: locomotive-tender de ligne secondaire)
CREMAILLERE = [(12, 168), (12, 118), (12, 96)]   # gare basse (remise T6), E1, gare haute des Tilleuls
VOIE_BRUME_SOL = [(96, 204), (110, 204)]
VOIE_BRUME_COL = [(110, 204), (138, 150), (150, 90), (152, 40), (150, 8)]   # au sol, jusqu'au col; tracée par ses lanternes, allumées à 5 h 12

# ---------------------------------------------------------------------------
# 2. Altitudes des rues (03 section 1, mesures de ce plan)
# ---------------------------------------------------------------------------


def alt_gr(x):      # Grand-Rue: de la placette (+8) au haut (+14,4), pente de 6,8 %
    return 8.0 + (x - 52) / 94.0 * 6.4


def alt_ec(x):      # rue des Écailles: de l'est (+19) au carreau (+26)
    return 19.0 + (148 - x) / 118.0 * 7.0


def alt_ti(x):      # allée des Tilleuls: du kiosque (+28) à l'est (+36)
    return 28.0 + (x - 30) / 120.0 * 8.0


def alt_ba(x):      # route des Bains, au pied de la moraine: de l'est (+38,5) à l'ouest (+43)
    return 38.5 + (150 - x) / 106.0 * 4.5


# ---------------------------------------------------------------------------
# 3. Le bâti
# ---------------------------------------------------------------------------
# niv: niveaux au-dessus de la base (rez compris); base: altitude du sol au pied de la porte,
# ou du bas de la maison côté aval. Hauteur totale: 3 m de rez, 2,8 m par étage, 3 m de toit.
# etat: entretenu, logement, attache (lieu d'attache, écusson vert d'eau, 03 section 9),
# souvenirs (maison de souvenirs), demonter (ruine vide de souvenirs), decor (ruine de décor,
# reste à l'abandon jusqu'à la fin, CV/10 P1), neutre (relevable au choix), ouvrage.
# face: façade de la porte (S, N, E, O).


def h_bat(niv):
    return 3.0 + 2.8 * (niv - 1) + 3.0


B = []


def bat(code, nom, rect, niv, base, porte, face, etat, etage, h=None):
    B.append({'code': code, 'nom': nom, 'rect': rect, 'niv': niv, 'base': base, 'porte': porte,
              'face': face, 'etat': etat, 'etage': etage, 'h': h if h is not None else h_bat(niv)})


# Le Terminus (0)
bat('T2', 'halle des voyageurs (et consigne T4)', (30, 206, 20, 12), 1, 0, (40, 218), 'S', 'ferme', 'terminus', h=8.0)
bat('T3', 'bureau du chef de gare', (22, 208, 8, 10), 1, 0, (26, 218), 'S', 'attache', 'terminus')
bat('T10', 'maison du chef de gare', (8, 207, 14, 11), 2, 0, (15, 218), 'S', 'attache', 'terminus')
bat('T6', 'remise aux machines', (2, 168, 24, 14), 1, 0, (16, 182), 'S', 'neutre', 'terminus', h=9.0)
bat('T12', "cabine d'aiguillage", (24, 188, 6, 8), 2, 0, (27, 196), 'S', 'attache', 'terminus')
bat('T9', "château d'eau et guérite", (104, 195, 8, 8), 1, 0, (104, 199), 'O', 'ouvrage', 'terminus', h=18.0)
# T7: à poser quand la règle des voies saura un wagon garé (un bâtiment sur une voie est refusé).
bat('T7', 'wagon de service (logement)', (66, 197.5, 20, 3), 1, 0, (87, 199), 'E', 'logement', 'terminus', h=4.0)
# La Grand-Rue (1): côté amont (nord), façades au sud, 2 niveaux; côté aval (sud), un niveau
# sous la rue et un au-dessus (base 3 m sous la rue).
bat('G8a', 'maison de souvenirs (Zénaïde)', (53, 139, 8, 10), 2, alt_gr(57), (57, 149), 'S', 'souvenirs', 'grand-rue')
bat('G8b', 'maison vide (à démonter)', (62, 139, 7, 10), 2, alt_gr(65), (65.5, 149), 'S', 'demonter', 'grand-rue')
bat('G2', 'auberge du Relais', (75, 139, 17, 10), 2, alt_gr(83), (83, 149), 'S', 'attache', 'grand-rue')
bat('G5', 'tabac-café de la Combe', (93, 139, 8, 10), 2, alt_gr(97), (97, 149), 'S', 'attache', 'grand-rue')
bat('D1', 'maison effondrée (décor)', (102, 141, 5, 8), 1, alt_gr(104), None, 'S', 'decor', 'grand-rue')
bat('G3', 'la poste', (108, 139, 9, 10), 2, alt_gr(112), (112, 149), 'S', 'attache', 'grand-rue')
bat('G4', 'le dispensaire', (124, 139, 9, 10), 2, alt_gr(129), (129, 149), 'S', 'attache', 'grand-rue')
bat('G6', 'fruitière (cave dans la pente)', (138, 139, 8, 10), 2, alt_gr(142), (142, 149), 'S', 'neutre', 'grand-rue')
bat('G7', 'fournil (ruine à relever)', (54, 157, 10, 6), 2, alt_gr(59) - 3, (54, 160), 'O', 'neutre', 'grand-rue')
bat('D2', 'maison effondrée (décor)', (65, 157, 5, 7), 2, alt_gr(67) - 3, None, 'S', 'decor', 'grand-rue')
bat('G8c', 'maison de souvenirs (Oscar)', (75, 157, 8, 8), 2, alt_gr(79) - 3, (75, 161), 'O', 'souvenirs', 'grand-rue')
bat('G8d', 'maison vide (à démonter)', (86, 157, 7, 8), 2, alt_gr(89) - 3, (86, 161), 'O', 'demonter', 'grand-rue')
bat('G8e', 'maison de souvenirs (Aurèle)', (105, 157, 7, 8), 2, alt_gr(108) - 3, (105, 161), 'O', 'souvenirs', 'grand-rue')
bat('D3', 'maison effondrée (décor)', (114, 157, 6, 7), 2, alt_gr(117) - 3, None, 'S', 'decor', 'grand-rue')
bat('G8f', 'maison vide (à démonter)', (122, 157, 7, 8), 2, alt_gr(125) - 3, (122, 161), 'O', 'demonter', 'grand-rue')
bat('G7b', 'ancienne boulangerie du haut, annexe du fournil (à démonter)', (131, 157, 6, 5), 1, alt_gr(134) - 3, (131, 160), 'O', 'demonter', 'grand-rue')
# Les Écailles (2)
bat('E2', 'cabane du contremaître', (20, 111, 7, 6), 1, alt_ec(24), (23.5, 117), 'S', 'attache', 'ecailles')
bat('E4', 'forge de la carrière', (36, 110, 9, 8), 1, alt_ec(40), (40.5, 118), 'S', 'neutre', 'ecailles')
bat('E7', 'atelier de la grande fente (hangar ouvert)', (33, 127, 14, 5), 1, alt_ec(40), (33, 129.5), 'O', 'attache', 'ecailles', h=5.0)
bat('E8', 'hangar de la carrière (à démonter)', (18, 127, 10, 5), 1, 26, (18, 129.5), 'O', 'demonter', 'ecailles')
bat('D4', "maison d'ardoisier effondrée (décor)", (48, 110, 8, 7), 1, alt_ec(52), None, 'S', 'decor', 'ecailles')
for i, (etat, nom) in enumerate((('souvenirs', 'cottage de souvenirs'), ('demonter', 'cottage effondré (à démonter)'),
                                 ('souvenirs', 'cottage de souvenirs'), ('demonter', 'cottage effondré (à démonter)'),
                                 ('souvenirs', 'cottage de souvenirs'), ('demonter', 'cottage effondré (à démonter)'))):
    x0 = 92 + 7 * i
    bat('E3%s' % 'abcdef'[i], nom, (x0, 110, 7, 8), 2, alt_ec(x0 + 3.5), (x0 + 3.5, 118), 'S', etat, 'ecailles')
bat('D5', 'cottage effondré (décor)', (136, 110, 6, 7), 1, alt_ec(139), None, 'S', 'decor', 'ecailles')
bat('D8', "maison d'ardoisier effondrée (décor)", (57, 110, 7, 7), 1, alt_ec(60), None, 'S', 'decor', 'ecailles')
# Les Tilleuls (3)
bat('L6', 'boutique de souvenirs (future brocante)', (34, 75, 8, 8), 1, alt_ti(38), (38, 83), 'S', 'neutre', 'tilleuls')
bat('L2', 'salle des Tilleuls (salle des fêtes)', (44, 74, 20, 9), 1, alt_ti(54), (54, 83), 'S', 'attache', 'tilleuls', h=8.5)
bat('D6', 'maison de curiste effondrée (décor)', (66, 76, 7, 7), 2, alt_ti(69), None, 'S', 'decor', 'tilleuls')
bat('L4', 'maison Barral', (91, 74, 13, 9), 2, alt_ti(98), (98, 83), 'S', 'attache', 'tilleuls')
bat('L5', "l'école (classe unique)", (112, 74, 14, 9), 1, alt_ti(119), (119, 83), 'S', 'attache', 'tilleuls')
bat('L9', 'villa de curiste fermée (volets clos, décor)', (130, 75, 9, 8), 2, alt_ti(134), None, 'S', 'ferme', 'tilleuls')
bat('L8', 'remise du jardin (à démonter)', (120, 92, 6, 5), 1, alt_ti(123), (120, 94.5), 'O', 'demonter', 'tilleuls')
# Les Bains (4)
bat('B4', 'vestiaires et bains (4 cabines, repos)', (30, 30, 12, 10), 1, 45, (36, 40), 'S', 'neutre', 'bains')
bat('B5', 'cabane de pêche', (103, 56, 6, 5), 1, 42.5, (103, 58.5), 'O', 'neutre', 'bains', h=4.0)
# Le Col (5)
bat('C2', 'clocheton de la cloche des brumes', (104, 6, 5, 5), 1, 52, (106.5, 11), 'S', 'ouvrage', 'col', h=9.0)

BAT = {b['code']: b for b in B}

# Objets posés (dessin et contrôles): veilleuses, lanternes, braseros, bancs, repères.
LANTERNES_QUAI = [(52.0 + 3.8 * i, 211.4) for i in range(12)]
SAMOVAR = (90.0, 208.6)
POTEAUX = (53.5, 61.5, 69.5, 78.25, 88.5, 100.5, 107.5, 113.5, 122.5, 132.5, 137.5, 146.5)
VEILLEUSES = []
for i in range(24):
    # Niche dans la façade tous les 7,8 m, ou poteau au bord amont: posé dans mobilier.json, décalé
    # de 1 à 3 m du pas régulier pour ne se tenir ni devant une porte, ni une fenêtre, ni une enseigne.
    VEILLEUSES.append((54.0 + 3.9 * i, 148.8) if i % 2 == 0 else (POTEAUX[i // 2], 150.4))
BRASEROS = [(49.0, 160.0), (98.5, 163.5), (139.0, 158.5)]   # bas (placette), milieu (trouée), haut
POTAGER = [(64.5 + 3.3 * i, 189.6) for i in range(8)]       # 8 bacs de 2 x 1,2 m (T11)
# Un puits au prototype: le seul modèle de fontaine est une fontaine de ville, réservée à Hautefonte.
PUITS = (38.0, 152.0)
TILLEUL_PLACETTE = (32.5, 147.5)
ILOT_TILLEUL = (31, 146, 3, 3)   # carré de terre défoncé, sans grille ni pavé: l'arbre se meurt
KIOSQUE = (19.0, 84.0, 4.5)
TERRASSE_KIOSQUE = (8, 75, 20, 20)
PLACETTE = (28, 144, 24, 22)
CARREAU = (5, 106, 25, 26)
JARDIN = (62, 91, 56, 9)
JARDINS_COTTAGES = (92, 127, 42, 5)
TROUEE = (94, 157, 10, 9)        # maison tombée il y a longtemps: banc face à la combe
T8 = (62, 188, 32, 8)            # bout de quai
QUAI = (50, 206, 44, 6)
SOURCE = (46, 30, 4, 3)          # B3, 4 x 3 m
PONTON = (98, 44, 2, 12)         # B2, 12 m dans le lac
REPLAT_COL = (66, 4, 30, 16)     # C3
VEILLEUSE_COL = (122.0, 10.0)    # C1
DEPART_BRUME = (150.0, 8.0)      # C4
BELVEDERE_TILLEULS = (128, 98, 16, 2)   # L7, garde-corps au bord du talus

# ---------------------------------------------------------------------------
# 4. Le réseau à pied (graphe): nœuds (x, y, altitude) et arêtes typées
# ---------------------------------------------------------------------------

N = {
    # Terminus
    'porte-basse': (2, 221, 0), 'cour-maison': (15, 221, 0), 'cour-bureau': (26, 221, 0),
    'cour-halle': (40, 221, 0), 'cour-quai': (70, 221, 0), 'cour-ruisseau': (116, 221, 0),
    'route-coude': (136, 221, 0), 'pied-rampe': (136, 182, 0), 'rampe-mi': (96, 176, 3.8),
    'rampe-ruisseau': (72, 171, 6.1), 'placette-se': (52, 166, 8),
    'halle': (40, 212, 0), 'bureau': (26, 213, 0), 'maison-chef': (15, 212, 0),
    'quai-tete': (52, 209, 0), 'quai-mi': (73, 209, 0), 'samovar': (90, 209, 0), 'quai-bout': (94, 209, 0),
    'heurtoir-tour': (98, 206, 0), 'heurtoir-nord': (98, 197, 0), 'chateau': (102, 199, 0),
    't8-est': (93, 192, 0), 'wagon': (88, 196.5, 0), 't8-ouest': (62, 192, 0),
    'traversee-sud': (54, 206, 0), 'traversee-nord': (54, 197, 0), 'sol-nord': (54, 189, 0),
    'escA-pied': (42, 183, 0), 'sol-ouest': (33, 190, 0), 'sol-cabine': (33, 197.5, 0), 'cabine': (27, 197.5, 0), 'plaque': (21, 197.5, 0), 'remise': (16, 184, 0),
    # Grand-Rue
    'escA-haut': (42, 166, 8), 'placette': (40, 156, 8), 'gr-52': (52, 153, 8),
    'gr-fournil': (52.5, 160, 8.1), 'gr-ruelle': (72, 153, alt_gr(72)), 'gr-auberge': (83, 153, alt_gr(83)),
    'gr-74': (74, 153, alt_gr(74)), 'gr-oscar': (74, 161, alt_gr(74)), 'gr-tabac': (97, 153, alt_gr(97)), 'gr-trouee': (99, 159, alt_gr(99)),
    'gr-poste': (112, 153, alt_gr(112)), 'gr-121': (121, 153, alt_gr(121)), 'gr-aurele': (104, 161, alt_gr(104)),
    'gr-dispensaire': (129, 153, alt_gr(129)), 'gr-escB': (135.5, 153, alt_gr(135.5)),
    'gr-fruitiere': (142, 153, alt_gr(142)), 'gr-haut': (146, 153, alt_gr(146)),
    'gr-souvenirs-zen': (57, 150, alt_gr(57)), 'gr-ruine-b': (65.5, 150, alt_gr(65.5)),
    'gr-ruine-d': (85, 161, alt_gr(85)), 'gr-ruine-f': (121, 160, alt_gr(121)), 'gr-annexe': (130, 160, alt_gr(130)), 'gr-130': (130, 153, alt_gr(130)),
    'lacet-e1a': (157, 150, 15.6), 'lacet-e1b': (157, 128, 17.9),
    # Écailles
    'ec-est': (148, 123, 19), 'escB-haut': (135.5, 123, alt_ec(135.5)), 'ec-cottages': (113, 123, alt_ec(113)),
    'ec-escC': (84, 123, alt_ec(84)), 'ec-bassin': (74, 118.5, alt_ec(74)), 'ec-route-bassin': (74, 123, alt_ec(74)),
    'ec-d4': (52, 123, alt_ec(52)), 'ec-forge': (40.5, 123, alt_ec(40.5)), 'atelier': (31, 129.5, 26), 'e8': (15, 129.5, 26), 'ec-ouest': (30, 123, 26),
    'carreau': (16, 121, 26), 'cabane': (23.5, 119, 26), 'gare-haute-e1': (14, 116, 26),
    # Tilleuls
    'lacet-o': (32, 104, 27), 'ti-ouest': (30, 87, 28), 'kiosque': (25, 86, 28),
    'gare-haute-l1': (12, 97, 28), 'ti-brocante': (38, 87, alt_ti(38)), 'ti-salle': (54, 87, alt_ti(54)),
    'ti-ruisseau': (76, 87, alt_ti(76)), 'ti-jardin': (84, 90, alt_ti(84)), 'escC-haut': (84, 100, alt_ti(84)),
    'ti-barral': (98, 87, alt_ti(98)), 'ti-ecole': (119, 87, alt_ti(119)), 'ti-remise': (118, 94, alt_ti(118)),
    'ti-belvedere': (136, 87, alt_ti(136)), 'belvedere': (136, 97, alt_ti(136)), 'ti-est': (150, 87, 36),
    'lacet-e2a': (157, 80, 37), 'lacet-e2b': (157, 70, 38),
    # Bains
    'ba-est': (150, 66, alt_ba(150)), 'ba-sentier': (146, 66, alt_ba(146)), 'ba-ponton': (99, 66, alt_ba(99)),
    'ba-ruisseau': (76, 66, alt_ba(76)), 'ba-ouest': (44, 66, 43), 'ba-nord': (44, 42, 44), 'source': (45, 35, 44), 'vestiaires': (36, 42, 44.5),
    'ponton-pied': (99, 58, 43), 'ponton-bout': (99, 46, 42.5), 'cabane-peche': (101, 59, 43),
    # Col
    'b6': (146, 62, 39), 'sentier-1': (148, 40, 43), 'sentier-2': (146, 28, 45), 'col-marches': (134, 19, 50),
    'col': (126, 17, 51.5), 'veilleuse-col': (122, 12, 54), 'clocheton': (106.5, 13, 52),
    'belvedere-col': (78, 14, 51), 'voie-de-brume': (148, 10, 53),
}

# Arêtes: (a, b, classe). Classes: route (5 m), rue (7 m), allee (6 m), cour (pavés), quai,
# chemin (2 m), traversee (planches sur les voies), escalier (2 m), sentier (1,5 m), interieur.
A = []


def arete(*args):
    seq, c = args[:-1], args[-1]
    for u, v in zip(seq, seq[1:]):
        A.append((u, v, c))


arete('porte-basse', 'cour-maison', 'cour-bureau', 'cour-halle', 'cour-quai', 'cour-ruisseau', 'route-coude', 'route')
arete('route-coude', 'pied-rampe', 'route')
arete('pied-rampe', 'rampe-mi', 'rampe-ruisseau', 'placette-se', 'route')
arete('cour-maison', 'maison-chef', 'interieur')
arete('cour-bureau', 'bureau', 'interieur')
arete('cour-halle', 'halle', 'quai-tete', 'interieur')
arete('quai-tete', 'quai-mi', 'samovar', 'quai-bout', 'quai')
arete('quai-tete', 'traversee-sud', 'quai')
arete('traversee-sud', 'traversee-nord', 'traversee')
arete('traversee-nord', 'sol-nord', 'chemin')
arete('sol-nord', 'escA-pied', 'chemin')
arete('sol-nord', 't8-ouest', 'chemin')
arete('t8-ouest', 't8-est', 'quai')
arete('t8-est', 'wagon', 'quai')
arete('quai-bout', 'heurtoir-tour', 'heurtoir-nord', 't8-est', 'chemin')
arete('heurtoir-nord', 'chateau', 'chemin')
arete('escA-pied', 'sol-ouest', 'sol-cabine', 'cabine', 'chemin')
arete('cabine', 'plaque', 'chemin')
arete('plaque', 'remise', 'chemin')
arete('escA-pied', 'escA-haut', 'escalier')
arete('escA-haut', 'placette', 'cour')
arete('placette', 'gr-52', 'cour')
arete('placette-se', 'gr-52', 'cour')
arete('placette-se', 'gr-fournil', 'chemin')
arete('gr-52', 'gr-ruelle', 'gr-74', 'gr-auberge', 'gr-tabac', 'gr-poste', 'gr-121', 'gr-dispensaire', 'gr-130', 'gr-escB', 'gr-fruitiere', 'gr-haut', 'rue')
arete('gr-74', 'gr-oscar', 'chemin')
arete('gr-tabac', 'gr-trouee', 'chemin')
arete('gr-trouee', 'gr-aurele', 'chemin')
arete('gr-auberge', 'gr-ruine-d', 'chemin')
arete('gr-121', 'gr-ruine-f', 'chemin')
arete('gr-130', 'gr-annexe', 'chemin')
arete('gr-52', 'gr-souvenirs-zen', 'chemin')
arete('gr-ruelle', 'gr-ruine-b', 'chemin')
arete('gr-haut', 'lacet-e1a', 'lacet-e1b', 'ec-est', 'route')
arete('gr-escB', 'escB-haut', 'escalier')
arete('ec-est', 'escB-haut', 'ec-cottages', 'ec-escC', 'ec-route-bassin', 'ec-d4', 'ec-forge', 'ec-ouest', 'rue')
arete('ec-route-bassin', 'ec-bassin', 'chemin')
arete('ec-ouest', 'cabane', 'carreau', 'cour')
arete('carreau', 'gare-haute-e1', 'cour')
arete('carreau', 'e8', 'cour')
arete('ec-ouest', 'atelier', 'chemin')
arete('ec-ouest', 'lacet-o', 'ti-ouest', 'route')
arete('ec-escC', 'escC-haut', 'escalier')
arete('escC-haut', 'ti-jardin', 'chemin')
arete('ti-ouest', 'kiosque', 'cour')
arete('kiosque', 'gare-haute-l1', 'cour')
arete('ti-ouest', 'ti-brocante', 'ti-salle', 'ti-ruisseau', 'ti-barral', 'ti-ecole', 'ti-belvedere', 'ti-est', 'allee')
arete('ti-ruisseau', 'ti-jardin', 'chemin')
arete('ti-jardin', 'ti-barral', 'chemin')
arete('ti-ecole', 'ti-remise', 'chemin')
arete('ti-belvedere', 'belvedere', 'chemin')
arete('ti-est', 'lacet-e2a', 'lacet-e2b', 'ba-est', 'route')
arete('ba-est', 'ba-sentier', 'ba-ponton', 'ba-ruisseau', 'ba-ouest', 'route')
arete('ba-ouest', 'ba-nord', 'vestiaires', 'chemin')
arete('ba-nord', 'source', 'chemin')
arete('ba-ponton', 'ponton-pied', 'escalier')
arete('ponton-pied', 'ponton-bout', 'ponton')
arete('ponton-pied', 'cabane-peche', 'chemin')
arete('ba-sentier', 'b6', 'sentier')
arete('b6', 'sentier-1', 'sentier-2', 'sentier')
arete('sentier-2', 'col-marches', 'escalier')
arete('col-marches', 'col', 'sentier')
arete('col', 'veilleuse-col', 'escalier')
arete('col', 'clocheton', 'belvedere-col', 'sentier')
arete('col', 'voie-de-brume', 'sentier')

LARG = {'route': 5.0, 'rue': 7.0, 'allee': 6.0, 'cour': 4.0, 'quai': 3.0, 'chemin': 2.0, 'traversee': 2.0,
        'escalier': 2.0, 'sentier': 1.5, 'interieur': 0.0, 'ponton': 2.0}

# Escaliers des ardoisiers (03 section 1) et marches du col: longueur au sol de la volée (m),
# le reste de l'arête est une venelle en pente douce.
ESCALIERS = {
    ('escA-pied', 'escA-haut'): {'nom': 'escalier A (Terminus, placette)', 'volee': 17.0},
    ('gr-escB', 'escB-haut'): {'nom': 'escalier B (haut de la Grand-Rue, rue des Écailles)', 'volee': 12.6},
    ('ec-escC', 'escC-haut'): {'nom': 'escalier C (bassin aux mulets, jardin des tilleuls)', 'volee': 19.0},
    ('sentier-2', 'col-marches'): {'nom': 'marches du sentier du col', 'volee': 9.6},
    ('col', 'veilleuse-col'): {'nom': 'marches de la Veilleuse du col', 'volee': 4.5},
    ('ba-ponton', 'ponton-pied'): {'nom': 'marches de la moraine (ponton)', 'volee': 4.2},
}
# Ouvrages sur l'eau (seuls passages permis au-dessus du ruisseau) et sur les voies.
PONCEAUX = [(116, 221), (72, 171), (72, 153), (72, 123), (76, 87), (76, 66)]
TRAVERSEES = [(54, 204), (54, 199)]

# Lieux numérotés (codes de 03): code, nom court, point d'ancrage de la pastille, nœud d'accès.
LIEUX = [
    ('T1', 'quai en impasse, heurtoir à bascule, 12 lanternes, samovar', (73, 214.5), 'quai-mi'),
    ('T2', 'halle des voyageurs, pendule arrêtée à 5 h 11', (37, 211), 'halle'),
    ('T3', 'bureau du chef de gare', (26, 211), 'bureau'),
    ('T4', 'consigne, coffre commun, armoire de dépannage', (46.5, 214.5), 'halle'),
    ('T5', 'plaque tournante', (14, 192), 'plaque'),
    ('T6', 'remise aux machines, établi, gare basse de la crémaillère', (21, 174), 'remise'),
    ('T7', 'wagon de service (logement n° 1)', (76, 202.5), 'wagon'),
    ('T8', 'bout de quai, devant de porte du wagon', (78, 193.5), 't8-est'),
    ('T9', "château d'eau, guérite d'Émile", (108, 199), 'chateau'),
    ('T10', 'maison du chef de gare (logement n° 2)', (15, 212), 'maison-chef'),
    ('T11', 'potager de la gare (8 bacs)', (66, 186.5), 't8-ouest'),
    ('T12', "cabine d'aiguillage (Célestin)", (27, 192), 'cabine'),
    ('T13', 'Porte basse, route de la vallée', (5, 215), 'porte-basse'),
    ('G1', 'placette de la Fontaine', (34, 160), 'placette'),
    ('G2', 'auberge du Relais (Zénaïde)', (83.5, 144), 'gr-auberge'),
    ('G3', 'la poste (Aurèle)', (112.5, 144), 'gr-poste'),
    ('G4', 'le dispensaire (Gilberte)', (128.5, 144), 'gr-dispensaire'),
    ('G5', 'tabac-café (Oscar)', (97, 144), 'gr-tabac'),
    ('G6', 'fruitière, cave des tommes', (142, 144), 'gr-fruitiere'),
    ('G7', 'fournil (ruine à relever)', (59, 161), 'gr-fournil'),
    ('G9', 'braseros (bas, milieu, haut)', (99, 163.5), 'gr-trouee'),
    ('E1', 'carreau de la carrière, gare haute', (12, 125), 'carreau'),
    ('E2', 'cabane du contremaître (Gaétan)', (23.5, 114), 'cabane'),
    ('E3', 'rue des Écailles, six cottages', (113, 114), 'ec-cottages'),
    ('E4', 'forge de la carrière', (37.5, 114), 'ec-forge'),
    ('E5', 'bassin aux mulets', (63, 114), 'ec-bassin'),
    ('E6', 'crémaillère (ruine)', (7, 146), 'remise'),
    ('E7', 'atelier de la grande fente (la reine)', (40, 129), 'ec-forge'),
    ('L1', 'kiosque de la Lyre, gare haute', (19, 84), 'kiosque'),
    ('L2', 'salle des Tilleuls', (54, 78.5), 'ti-salle'),
    ('L3', 'jardin des tilleuls, deux bancs', (98, 95.5), 'ti-jardin'),
    ('L4', 'maison Barral', (97.5, 78.5), 'ti-barral'),
    ('L5', "l'école (Clothilde)", (119, 78.5), 'ti-ecole'),
    ('L6', 'boutique de souvenirs (brocante)', (38, 79), 'ti-brocante'),
    ('L7', 'belvédère des Tilleuls', (144, 95), 'belvedere'),
    ('B1', 'lac de brume', (110, 40), 'ponton-pied'),
    ('B2', 'ponton', (93.5, 50), 'ponton-bout'),
    ('B3', 'source chaude', (51.5, 37.5), 'source'),
    ('B4', 'vestiaires et bains', (36, 35), 'vestiaires'),
    ('B5', 'cabane de pêche', (114, 61), 'cabane-peche'),
    ('B6', 'départ du sentier du col (chaîne)', (140, 61), 'b6'),
    ('C1', 'Veilleuse du col', (122, 4), 'veilleuse-col'),
    ('C2', 'clocheton, cloche des brumes', (106.5, 17.5), 'clocheton'),
    ('C3', 'replat du belvédère', (81, 8), 'belvedere-col'),
    ('C4', 'départ de la voie de brume', (152, 16), 'voie-de-brume'),
]

# Ordre de rallumage (05; un quartier passe en Éveil à la fin de sa suite, 05 A4.6). Les
# étapes 1 à 6 sont fixes; 7 à 11 suivent les suites choisies (ordre conseillé ici).
RALLUMAGE = [
    ('R1', 'quai: samovar, puis 12 lanternes chaque nuit', 'A1.1, A1.4', (66, 216)),
    ('R2', 'wagon: poêle et fenêtre ambre', 'A1.2', (60, 201)),
    ('R3', 'Grand-Rue bas: 8 veilleuses, brasero', 'A1.7', (46, 148)),
    ('R4', 'Grand-Rue entière: Éveil (16 à 24)', 'A2.6', (118, 168.5)),
    ('R5', "château d'eau: Émile descend", 'A3.3', (114, 196)),
    ('R6', 'maison du chef: hors d\'eau', 'A3.6', (6, 204)),
    ('R7', 'Terminus: bureau remis, fumée', 'Coup de sifflet', (21, 203.5)),
    ('R8', 'Écailles: Éveil', 'Dernière fente ou cache-cache', (88, 129.5)),
    ('R9', 'Tilleuls: Éveil', 'Dernier bal', (62, 97)),
    ('R10', 'Bains: Éveil', 'Ordonnance du lac', (52, 62)),
    ('R11', 'Col: Veilleuse rallumée', 'A5.1', (132, 6)),
    ('R12', 'fumées des vivants', 'A5.6', (150, 104)),
]

# ---------------------------------------------------------------------------
# 5. Géométrie, graphe, temps
# ---------------------------------------------------------------------------


def dist(p, q):
    return math.hypot(p[0] - q[0], p[1] - q[1])


def d_seg(p, a, b):
    ax, ay = a[0], a[1]
    bx, by = b[0], b[1]
    dx, dy = bx - ax, by - ay
    l2 = dx * dx + dy * dy
    t = 0 if l2 == 0 else max(0, min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / l2))
    return math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy)


def d_poly(p, pts):
    return min(d_seg(p, a, b) for a, b in zip(pts, pts[1:]))


def dans_poly(p, poly):
    x, y = p
    dedans = False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            dedans = not dedans
    return dedans


def dans_rect(p, r, marge=0.0):
    return r[0] - marge <= p[0] <= r[0] + r[2] + marge and r[1] - marge <= p[1] <= r[1] + r[3] + marge


def chevauche(r1, r2):
    return r1[0] < r2[0] + r2[2] and r2[0] < r1[0] + r1[2] and r1[1] < r2[1] + r2[3] and r2[1] < r1[1] + r1[3]


def points_rect(r, pas=0.5):
    out = []
    x = r[0] + 0.25
    while x < r[0] + r[2]:
        y = r[1] + 0.25
        while y < r[1] + r[3]:
            out.append((x, y))
            y += pas
        x += pas
    return out


def escalier_info(cle):
    a, b = cle
    e = ESCALIERS[cle]
    montee = abs(N[b][2] - N[a][2])
    n = max(1, round(montee / 0.17))
    cm = montee / n
    paliers = (n - 1) // MARCHES_PAR_VOLEE
    giron = (e['volee'] - paliers * PALIER) / n
    longueur = math.hypot(dist(N[a], N[b]), montee)
    return {'nom': e['nom'], 'montee': montee, 'marches': n, 'cm': cm, 'giron': giron, 'paliers': paliers,
            'volee': e['volee'], 'longueur': longueur}


def longueur_arete(a, b, c):
    if (a, b) in ESCALIERS or (b, a) in ESCALIERS:
        return escalier_info((a, b) if (a, b) in ESCALIERS else (b, a))['longueur']
    return math.hypot(dist(N[a], N[b]), N[a][2] - N[b][2])


def etage_de(p):
    for e in ETAGES:
        if dans_poly((p[0], p[1]), e['poly']):
            return e['id']
    return None


def acte_noeud(k):
    """Acte d'ouverture d'un nœud (03 section 10): Grand-Rue bas et milieu à l'acte 1."""
    x, y = N[k][0], N[k][1]
    if y >= 168:
        return 1
    if y >= 136:
        return 1 if x <= 120 else 2
    if y >= 70:
        return 3
    return 4


def graphe(sans=(), acte_max=9, avec_escaliers=True):
    g = {k: [] for k in N}
    for a, b, c in A:
        if (a, b) in sans or (b, a) in sans:
            continue
        if not avec_escaliers and ({a, b} in ({'escA-pied', 'escA-haut'}, {'gr-escB', 'escB-haut'}, {'ec-escC', 'escC-haut'})):
            continue
        if acte_noeud(a) > acte_max or acte_noeud(b) > acte_max:
            continue
        w = longueur_arete(a, b, c)
        g[a].append((b, w))
        g[b].append((a, w))
    return g


def dijkstra(g, src):
    d = {src: 0.0}
    prev = {}
    tas = [(0.0, src)]
    while tas:
        du, u = heapq.heappop(tas)
        if du > d.get(u, 1e18):
            continue
        for v, w in g[u]:
            if du + w < d.get(v, 1e18):
                d[v] = du + w
                prev[v] = u
                heapq.heappush(tas, (d[v], v))
    return d, prev


def chemin(a, b, **kw):
    g = graphe(**kw)
    d, prev = dijkstra(g, a)
    if b not in d:
        return None, []
    seq = [b]
    while seq[-1] != a:
        seq.append(prev[seq[-1]])
    return d[b], seq[::-1]


def fmt_s(s):
    s = int(round(s))
    return '%d s' % s if s < 60 else '%d min %02d s' % (s // 60, s % 60)


def fmt_jeu(mn):
    mn = int(round(mn))
    return '%d min' % mn if mn < 60 else '%d h %02d' % (mn // 60, mn % 60)


def temps(m):
    s = m / MARCHE
    return s, s * MIN_JEU_PAR_S


def fr(v, n=1):
    return ('%.*f' % (n, v)).replace('.', ',')

# ---------------------------------------------------------------------------
# 6. Contrôles
# ---------------------------------------------------------------------------


def segments_route():
    out = []
    for a, b, c in A:
        if LARG[c] > 0:
            out.append(((N[a][0], N[a][1]), (N[b][0], N[b][1]), c, a, b))
    return out


def sur_ruisseau(p, marge=0.0):
    return d_poly(p, RUISSEAU) <= LARG_RUISSEAU / 2 + marge


def sur_voie(p, marge=0.0):
    return any(d_poly(p, v['pts']) <= 1.5 + marge for v in VOIES)


def controler():
    erreurs = []
    rues = segments_route()
    for b in B:
        r = b['rect']
        # Deux bâtiments ne se chevauchent pas.
        for b2 in B:
            if b2 is not b and b['code'] < b2['code'] and chevauche(r, b2['rect']):
                erreurs.append('bâtiments qui se chevauchent: %s et %s' % (b['code'], b2['code']))
        for p in points_rect(r, 0.5):
            if sur_ruisseau(p) or dans_poly(p, LAC):
                erreurs.append('%s sur l\'eau en (%.1f, %.1f)' % (b['code'], p[0], p[1]))
                break
            if sur_voie(p) and b['code'] not in ('T7', 'T6'):
                erreurs.append('%s sur une voie en (%.1f, %.1f)' % (b['code'], p[0], p[1]))
                break
            hit = None
            for pa, pb, c, a, bb in rues:
                if c in ('interieur',):
                    continue
                if d_seg(p, pa, pb) < LARG[c] / 2 - 0.01:
                    hit = '%s-%s (%s)' % (a, bb, c)
                    break
            if hit:
                erreurs.append('%s sur le chemin %s en (%.1f, %.1f)' % (b['code'], hit, p[0], p[1]))
                break
            if any(t[0] <= p[1] < t[1] and p[0] >= t[2] for t in TALUS) and etage_de(p) is None and b['code'] not in ('T6',):
                erreurs.append('%s sur un talus en (%.1f, %.1f)' % (b['code'], p[0], p[1]))
                break
        # La porte touche le réseau à pied.
        if b['porte']:
            d = min(max(0.0, d_seg(b['porte'], pa, pb) - LARG[c] / 2) for pa, pb, c, _, _ in rues)
            if d > 1.5:
                erreurs.append('porte de %s à %.1f m du réseau à pied' % (b['code'], d))
            if etage_de(b['porte']) is None and b['code'] not in ('T6',):
                erreurs.append('porte de %s hors de tout étage' % b['code'])
    # Objets posés: ni dans un bâtiment, ni sur l'eau, ni sur une voie.
    objets = ([('lanterne', p) for p in LANTERNES_QUAI] + [('lanterne de jalon', p) for p in lanternes_de_jalon()] + [('veilleuse', p) for p in VEILLEUSES] +
              [('brasero', p) for p in BRASEROS] + [('bac', p) for p in POTAGER] +
              [('samovar', SAMOVAR), ('puits', PUITS)])
    for nom, p in objets:
        for b in B:
            if dans_rect(p, b['rect'], -0.01) and nom != 'veilleuse':
                erreurs.append('%s en (%.1f, %.1f) dans %s' % (nom, p[0], p[1], b['code']))
        if sur_ruisseau(p) or sur_voie(p, -0.5):
            erreurs.append('%s en (%.1f, %.1f) sur l\'eau ou une voie' % (nom, p[0], p[1]))
    # Veilleuses: dans la niche d'une façade amont ou au bord amont de la rue.
    for p in VEILLEUSES:
        if not (148.5 <= p[1] <= 150.5):
            erreurs.append('veilleuse hors du bord amont en (%.1f, %.1f)' % p)
    # Nœuds: jamais dans un bâtiment (sauf nœuds intérieurs), jamais dans l'eau hors ponceau.
    interieurs = {'halle', 'bureau', 'maison-chef'}
    for k, p in N.items():
        if k not in interieurs:
            for b in B:
                if dans_rect(p, b['rect'], -0.3):
                    erreurs.append('nœud %s dans %s' % (k, b['code']))
        if (sur_ruisseau(p) or dans_poly((p[0], p[1]), LAC)) and not any(dist(p, q) < 1.6 for q in PONCEAUX) \
                and k not in ('ponton-bout',):
            erreurs.append('nœud %s dans l\'eau' % k)
    # Arêtes: l'eau ne se franchit que par un ponceau, les voies que par une traversée.
    for a, b, c in A:
        pa, pb = N[a], N[b]
        n = max(2, int(dist(pa, pb) * 2))
        eau = voie = False
        for t in range(1, n):
            p = (pa[0] + (pb[0] - pa[0]) * t / n, pa[1] + (pb[1] - pa[1]) * t / n)
            if c != 'ponton' and (sur_ruisseau(p) or dans_poly(p, LAC)) and not any(dist(p, q) < 3.0 for q in PONCEAUX):
                eau = True
            if sur_voie(p) and not any(dist(p, q) < 2.5 for q in TRAVERSEES) and c != 'interieur':
                voie = True
        if eau:
            erreurs.append('arête %s-%s dans l\'eau sans ponceau' % (a, b))
        if voie:
            erreurs.append('arête %s-%s sur une voie sans traversée' % (a, b))
    # Marches à taille humaine.
    for cle in ESCALIERS:
        e = escalier_info(cle)
        if not (CONTREMARCHE[0] <= e['cm'] <= CONTREMARCHE[1]):
            erreurs.append('%s: contremarche de %.3f m' % (e['nom'], e['cm']))
        if not (GIRON[0] <= e['giron'] <= GIRON[1]):
            erreurs.append('%s: giron de %.3f m' % (e['nom'], e['giron']))
        if e['volee'] > dist(N[cle[0]], N[cle[1]]) + 0.01:
            erreurs.append('%s: volée plus longue que le passage' % e['nom'])
    # Pentes: route au plus 12 %, rue et allée au plus 10 %, sentier au plus 20 %.
    plafond = {'route': 0.12, 'rue': 0.10, 'allee': 0.10, 'cour': 0.10, 'quai': 0.02, 'chemin': 0.15,
               'sentier': 0.20, 'traversee': 0.02, 'ponton': 0.05}
    for a, b, c in A:
        if c in plafond:
            dh = abs(N[a][2] - N[b][2])
            l2 = dist(N[a], N[b])
            if l2 > 0 and dh / l2 > plafond[c] + 1e-9:
                erreurs.append('pente de %s-%s (%s): %.1f %%' % (a, b, c, 100 * dh / l2))
    # Chaque lieu de quête est atteignable à son acte.
    for code, _, _, k in LIEUX:
        ac = acte_noeud(k)
        d, _ = chemin('quai-mi', k, acte_max=ac)
        if d is None:
            erreurs.append('%s (%s) hors de portée à l\'acte %d' % (code, k, ac))
    return erreurs

# ---------------------------------------------------------------------------
# 7. Caméra: ce qui est caché, ce que montrent les points de vue
# ---------------------------------------------------------------------------


def masque_camera(p, h_point=1.2, ignorer=None):
    """Premier volume qui cache p (x, y, altitude) depuis la caméra par défaut (sud-ouest)."""
    pente = math.sqrt(2) * math.tan(math.radians(PLONGEE))   # hauteur gagnée par pas de 1 m en x et en y
    if ignorer:
        b = BAT[ignorer]
        x, y, w, h = b['rect']
        cotes = {'N': abs(p[1] - y), 'S': abs(p[1] - (y + h)), 'O': abs(p[0] - x), 'E': abs(p[0] - (x + w))}
        cote = min(cotes, key=cotes.get)
        if cote in ('N', 'E'):
            return 'sa propre façade, tournée vers %s (dos à la caméra)' % ('le nord' if cote == 'N' else "l'est")
    t = 0.25
    while t < 40:
        q = (p[0] - t, p[1] + t)
        for b in B:
            if b['code'] == ignorer:
                continue
            if dans_rect(q, b['rect']) and b['base'] + b['h'] > p[2] + h_point + t * pente:
                return '%s (%s)' % (b['code'], b['nom'])
        t += 0.25
    return None


POINTS_VUS = [
    ('marchepied de l\'autorail (quai, x 60)', (60, 206.5, 0), None),
    ('tête du quai (porte de la halle)', (52, 209, 0), None),
    ('milieu du quai (rangées du 5 h 12)', (73, 209, 0), None),
    ('samovar', (SAMOVAR[0], SAMOVAR[1], 0), None),
    ('heurtoir à bascule', (HEURTOIR[0], HEURTOIR[1], 0), None),
    ('porte du wagon (plateforme)', (87, 199, 0), 'T7'),
    ('bout de quai (bancs)', (78, 192, 0), None),
    ("pied du château d'eau (grève, A3.1)", (103, 201, 0), None),
    ('porte de la halle (cour)', (40, 218.2, 0), 'T2'),
    ('porte de la halle sur le quai', (50, 210, 0), None),
    ('porte du bureau T3', (26, 218.2, 0), 'T3'),
    ('pied de l\'escalier A', (42, 183, 0), None),
    ('placette, puits', (38, 153, 8), None),
    ('porte de l\'auberge G2', (83, 149.2, alt_gr(83)), 'G2'),
    ('porte de la poste G3', (112, 149.2, alt_gr(112)), 'G3'),
    ('porte du dispensaire G4', (129, 149.2, alt_gr(129)), 'G4'),
    ('veilleuse la plus basse sur poteau (bord amont)', (57.9, 150.4, alt_gr(58)), None),
    ('milieu de la Grand-Rue', (100, 153, alt_gr(100)), None),
    ('bord aval de la Grand-Rue', (100, 156.4, alt_gr(100)), None),
    ('porte de la maison de souvenirs G8e', (105, 161, alt_gr(105)), 'G8e'),
    ('cabane du contremaître E2', (23.5, 117.2, 26), 'E2'),
    ('rue des Écailles (cottages)', (113, 121, alt_ec(113)), None),
    ('kiosque L1', (19, 84, 28.5), None),
    ('porte de la maison Barral L4', (98, 83.2, alt_ti(98)), 'L4'),
    ('jardin, deux bancs L3', (98, 95, alt_ti(98)), None),
    ('source chaude B3', (48, 32, 44), None),
    ('ponton B2', (99, 50, 42.5), None),
    ('Veilleuse du col C1', (122, 10, 54), None),
]


def projeter(p, cible):
    """Coordonnées écran (u à droite, v en haut, m) d'un point (x, y, alt) en vue orthographique."""
    r = (1 / math.sqrt(2), 1 / math.sqrt(2))     # droite de l'écran: sud-est
    f = (1 / math.sqrt(2), -1 / math.sqrt(2))    # avant: nord-est
    dx, dy, dh = p[0] - cible[0], p[1] - cible[1], p[2] - cible[2]
    u = dx * r[0] + dy * r[1]
    d = dx * f[0] + dy * f[1]
    pl = math.radians(PLONGEE)
    return u, d * math.sin(pl) + dh * math.cos(pl)


def empreinte(cible, largeur):
    """Empreinte au sol (à l'altitude de la cible) du cadre de la caméra."""
    hv = largeur * ASPECT
    pl = math.radians(PLONGEE)
    out = []
    for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        u = su * largeur / 2
        d = sv * hv / 2 / math.sin(pl)
        x = cible[0] + u / math.sqrt(2) + d / math.sqrt(2)
        y = cible[1] + u / math.sqrt(2) - d / math.sqrt(2)
        out.append((x, y))
    return out


# Points de vue de l'arrivée (CV/10 section 3): cible (x, y, alt), largeur de vue, temps.
VUES = [
    ('V1', '0 à 4 s: fondu sur la brume, autorail à quai', (73, 207, 0), 28.0),
    ('V2', '4 à 9 s: descente au marchepied, le Contrôleur', (61, 206, 0), 14.0),
    ('V3', '9 à 15 s: l\'autorail repart au-delà du heurtoir', (92, 204, 0), 28.0),
    ('V4a', '15 à 17 s: la brume se lève, départ du travelling', (64, 194, 0), 28.0),
    ('V4b', '17 à 20 s: arrivée du travelling, haut de l\'escalier A', (46, 162, 8), 28.0),
    ('V5', '20 à 30 s: main rendue, vers le samovar', (84, 207, 0), 18.0),
]

ELEMENTS_VUS = [
    ('autorail à quai', (73, 202.5, 2.0)), ('samovar', (SAMOVAR[0], SAMOVAR[1], 1.0)),
    ('heurtoir', (HEURTOIR[0], HEURTOIR[1], 0.5)), ('lanternes du quai (milieu)', (73, 211.4, 2.5)),
    ('marchepied', (60, 206.5, 0.5)), ('wagon', (76, 199, 2.0)), ('halle (porte du quai)', (50, 210, 2.0)),
    ("château d'eau (citerne)", (108, 199, 14.0)), ('voie de brume au sol', (104, 204, 0.2)),
    ('pied de l\'escalier A', (42, 183, 0.5)), ('haut de l\'escalier A', (42, 166, 8.5)), ('rampe de la gare', (96, 176, 4.3)),
    ('toit crevé du fournil G7', (59, 160, alt_gr(59) + 5.8)), ('façade ouest du fournil G7', (54, 160, alt_gr(59) - 2.0)), ('remise T6', (14, 175, 9.0)),
    ('placette (puits)', (38, 152, 9.0)), ('toits crevés de la Grand-Rue aval', (70, 161, alt_gr(70) + 5.8)),
    ('façades de la Grand-Rue amont', (83, 145, alt_gr(83) + 6.0)), ('bout de quai, potager', (70, 190, 0.5)),
]


def dans_cadre(p, cible, largeur):
    u, v = projeter(p, cible)
    return abs(u) <= largeur / 2 and abs(v) <= largeur * ASPECT / 2


# ---------------------------------------------------------------------------
# 8. Mesures pour plan.md
# ---------------------------------------------------------------------------


def echantillons(acte_max, pas=2.0):
    out = []
    for a, b, c in A:
        if acte_noeud(a) > acte_max or acte_noeud(b) > acte_max or c == 'interieur':
            continue
        pa, pb = N[a], N[b]
        n = max(1, int(dist(pa, pb) / pas))
        for t in range(n + 1):
            out.append((pa[0] + (pb[0] - pa[0]) * t / n, pa[1] + (pb[1] - pa[1]) * t / n))
    return out


def lanternes_de_jalon():
    """Proposition: les 24 lanternes d'Émile hors du quai (03 l.35), une tous les n m sur le
    chemin le plus court du samovar à la Veilleuse du col (le fil de la Nuit des veilleuses)."""
    d, seq = chemin('samovar', 'veilleuse-col')
    pas = d / 25.0
    out = []
    cumul = 0.0
    prochain = pas
    for u, v in zip(seq, seq[1:]):
        l2 = longueur_arete(u, v, '')
        while cumul + l2 >= prochain and len(out) < 24:
            t = (prochain - cumul) / l2
            out.append((N[u][0] + (N[v][0] - N[u][0]) * t + 1.2, N[u][1] + (N[v][1] - N[u][1]) * t - 1.2))
            prochain += pas
        cumul += l2
    return out


def couverture(ancres, acte_max, rayon=25.0):
    ech = echantillons(acte_max)
    ok = [p for p in ech if any(dist(p, a) <= rayon for a in ancres)]
    pire = max(min(dist(p, a) for a in ancres) for p in ech)
    return 100.0 * len(ok) / len(ech), pire


STEPS = {
    1: ['quai-mi', 'samovar', 'wagon', 'bureau', 'halle', 'plaque', 't8-ouest', 'quai-mi', 'halle', 'placette',
        'gr-auberge', 'placette', 'quai-mi', 'wagon'],
    2: ['wagon', 'gr-dispensaire', 'gr-poste', 'gr-auberge', 'gr-tabac', 'gr-dispensaire', 'gr-poste', 'gr-auberge',
        'placette', 'gr-dispensaire', 'placette', 'gr-haut', 'placette', 'halle', 'wagon'],
    3: ['wagon', 'chateau', 'quai-mi', 'wagon', 'cabane', 'kiosque', 'ti-ecole', 'ec-cottages', 'cour-maison', 'wagon'],
    4: ['wagon', 'plaque', 'cabine', 'remise', 'halle', 'remise', 'clocheton', 'halle', 'bureau', 'wagon'],
    5: ['wagon', 'veilleuse-col', 'halle', 'heurtoir-tour', 'halle', 'quai-mi', 'porte-basse', 'maison-chef', 'bureau'],
}
TITRES = {1: 'Acte 1, « Le quai chaud »', 2: 'Acte 2, « Le dernier soir »', 3: 'Acte 3, « Le chef de ligne »',
          4: 'Acte 4, « Le règlement » (hors suites et voyages)', 5: 'Acte 5, « 5 h 12 »'}


# ---------------------------------------------------------------------------
# 8 bis. Densité de la zone du prototype (13-densite.md, sections 1.1 à 1.4)
# ---------------------------------------------------------------------------
# On mesure ce qui est vraiment posé (donnees-src, mobilier.json et nature.json), de jour, village
# abandonné. Mesure sévère: une cueillette qui dépend de la saison ne compte pas comme « à faire »,
# deux exemplaires au plus d'un même meuble comptent dans un cadre, un élément caché par un volume
# ou posé à un autre étage que la rue ne compte pas.

DEHORS = os.path.join(JEU, 'donnees-src', 'lieux', 'combe-veilleuse', 'plan', 'dehors')
FICHES = os.path.join(JEU, 'donnees', 'commun')
# Planchers de la grille (13-densite 1.2): signes, à voir, interactions, à faire, rayon de vide.
GRILLE = {
    'quai': ('Quai et bout de quai', 2, 4, 1, 1, 7),
    'rue': ('Grand-Rue et placette', 3, 4, 1, 1, 8),
    'ruelle': ('Ruelle et seuils', 2, 2, 1, 1, 8),
    'escalier': ('Escalier A', 1, 2, 1, 1, 7),
    'ruine': ('Ruine (abords)', 3, 3, 2, 2, 6),
    'cour': ('Cour, route, rampe et chemins du Terminus', 1, 1, 1, 0, 10),
    'vide': ('Vide voulu: route le long de la friche', 0, 1, 0, 0, 10),
}
RUINES = {'gr-ruine-b', 'gr-ruine-d', 'gr-ruine-f', 'gr-annexe'}
SEUILS = {'gr-fournil', 'gr-oscar', 'gr-trouee', 'gr-aurele', 'gr-souvenirs-zen'}
# Ce qui se lit comme une marque d'abandon: ce qui pousse et ce qui est tombé.
SIGNES = {'herbes-hautes', 'buisson', 'ronces', 'rocher', 'rocher-moussu', 'gros-rocher-moussu', 'muret'}
VERBES = {'sit': "s'asseoir", 'read': 'lire', 'store': 'ouvrir', 'relieve': 'se servir', 'gather': 'prendre'}
ETATS_ABANDON = {'decor', 'demonter', 'souvenirs', 'ferme'}


# Places gardées libres pour des modèles à venir: elles ne comptent dans aucune mesure, et rien ne s'y
# pose avant eux. (nom, emprises au sol, raison)
RESERVES = [
    ('charrette à bras sans roue', [(68, 217, 2, 1)], 'le dernier déménagement fait à la main, au bord de la cour où l\'on chargeait; à réparer à deux'),
    ('panneaux de gare au nom de Combe-Veilleuse', [(59, 210, 1, 1), (87, 210, 1, 1)], 'un par moitié de quai, dos aux lanternes, lisible du train'),
    ('samovar et ses deux tasses', [(89, 208, 2, 1)], 'la seule chaleur de l\'arrivée, au bout du quai'),
    ('tablier du pont-bascule', [(126, 220, 3, 2)], 'dans la chaussée: on pesait l\'ardoise à l\'entrée de l\'ancienne cour'),
    ('guérite de pesée', [(130, 215, 2, 2)], 'à côté du tablier: l\'un monte dessus, l\'autre lit le cadran'),
    ('lavoir et sa vanne', [(118, 212, 3, 3)], 'au plus bas du village, là où le ruisseau sort vers la vallée; geste à deux'),
    ('chèvre Cabriole', [(126, 199, 2, 2)], 'elle broute la friche, à l\'écart de la route et de la file des lanternes'),
    ('bas de l\'escalier B', [(134, 145, 3, 5)], 'l\'escalier s\'ouvre à l\'acte 3: son pied reste libre'),
    ('entrée du jardin de la poste', [(119, 148, 3, 2)], 'entre les deux clôtures: on y passe'),
    ('étal renversé', [(43, 150, 2, 1)], 'le dernier marché: ses caisses et son ardoise attendent autour'),
    ('chatte du fournil', [(52, 163, 1, 1)], 'devant le four froid, l\'endroit le plus abrité de la rue'),
]
# Enseignes murales à venir: au-dessus des portes, elles ne prennent aucune place au sol.
ENSEIGNES = (('« AUBERGE DU REL »', 'G2'), ('« TAB »', 'G5'), ('« FRUITI »', 'G6'))


def reserves_occupees():
    """Une place réservée reste vide: ni meuble posé, ni bâtiment."""
    out = []
    for nom, rects, _ in RESERVES:
        for r in rects:
            for i, p, w, h in emprises_posees():
                if chevauche((p[0] - w / 2 + 0.01, p[1] - h / 2 + 0.01, w - 0.02, h - 0.02), r):
                    out.append('place réservée (%s): « %s » est posé dessus' % (nom, i))
            out += ['place réservée (%s): dans %s' % (nom, b['code']) for b in B if chevauche(b['rect'], r)]
    return out


# Ce que le jeu dessine sur une façade (src/rendu/lieu/reglages-tuiles.ts, building): largeur de la
# porte, largeur, appui et pas des fenêtres (m).
PORTE_LARGE, FENETRE_LARGE, FENETRE_APPUI, FENETRE_PAS = 1.2, 0.8, 1.1, 2.6
# Une clôture qui s'arrête sous l'appui, à 1 cm près, ne cache pas la vitre.
FENETRE_JEU = 0.05
# Façades à venir (étude des maisons abandonnées, assets-src/decors/combe-veilleuse/maisons/*.json, percements
# relevés à l'assembleur): écarts en mètres au milieu de la façade. (porte, fenêtres, vitrine)
FACADES_A_VENIR = {
    'G8a': (0.0, (-2.28, 2.28), None), 'G8b': (0.0, (-2.03, 2.02), None),
    'G2': (-0.51, (-6.17, -3.39, 2.78, 5.96), None), 'G5': (-2.24, (), 1.15), 'D1': (0.0, (), None),
    'G3': (-0.5, (-2.78, 2.27), None), 'G4': (0.5, (-2.27, 2.78), None), 'G6': (-2.0, (), 1.27),
}
# Vitrine: 2,6 m de verre, sous une enseigne de 2,3 m; à l'auberge, enseigne de 1,7 m au-dessus de la porte.
VITRINE_LARGE = 2.6
# Devant une porte: 0,4 m de chaque côté du vantail, 2 m de profondeur. Une enseigne: 1,7 m de large.
PORTE_MARGE, PORTE_DEVANT, ENSEIGNE_LARGE = 0.4, 2.0, 1.7


def facades_en_jeu():
    """Par bâtiment du prototype: (code, emprise, porte, côté de la porte, fenêtres [(côté, position)])."""
    with open(os.path.join(DEHORS, 'batiments.json'), encoding='utf-8') as f:
        batis = [b for b in json.load(f)['batiments'] if b['porte'] is not None]
    out = []
    for b in batis:
        x, y, w, h = b['rect']
        px, py = b['porte']
        ecarts = {'S': abs(py - y - h), 'N': abs(py - y), 'O': abs(px - x), 'E': abs(px - x - w)}
        cote_porte = min(ecarts, key=ecarts.get)
        fenetres = []
        for cote, debut, long in (('S', x, w), ('N', x, w), ('O', y, h), ('E', y, h)):
            n = math.floor((long - 1.2) / FENETRE_PAS)
            for k in range(n):
                a = debut + (long - (n - 1) * FENETRE_PAS) / 2 + k * FENETRE_PAS
                p = px if cote in 'SN' else py
                if cote != cote_porte or abs(a - p) >= (FENETRE_LARGE + PORTE_LARGE) / 2 + 0.4:
                    fenetres.append((cote, a))
        out.append((b['id'], (x, y, w, h), (px, py), cote_porte, fenetres))
    return out


def bande(rect, cote, a, demi, profond):
    """Rectangle devant une façade: centré sur a, de 2 x demi m de large, profond de profond m."""
    x, y, w, h = rect
    return {'S': (a - demi, y + h, 2 * demi, profond), 'N': (a - demi, y - profond, 2 * demi, profond),
            'O': (x - profond, a - demi, profond, 2 * demi), 'E': (x + w, a - demi, profond, 2 * demi)}[cote]


def poses_genantes():
    """Ce qui est posé devant une porte, une fenêtre ou une enseigne, ou en travers d'un passage."""
    with open(os.path.join(JEU, 'assets', 'commun', 'decors', 'decors.json'), encoding='utf-8') as f:
        modeles = json.load(f)['models']
    poses = []
    with open(os.path.join(DEHORS, 'mobilier.json'), encoding='utf-8') as f:
        types = {m['id']: m['type'] for m in json.load(f)['meubles']}
    for i, p, w, h in emprises_posees():
        with open(os.path.join(FICHES, 'meubles', types[i] + '.json'), encoding='utf-8') as f:
            fiche = json.load(f)
        r = (p[0] - w / 2 + 0.05, p[1] - h / 2 + 0.05, w - 0.1, h - 0.1)
        poses.append((i, p, r, modeles[fiche['model']]['size']['h'], fiche['solid']))
    out = []
    enseignes = {code for _, code in ENSEIGNES}
    for code, rect, porte, cote, fenetres in facades_en_jeu():
        a = porte[0] if cote in 'SN' else porte[1]
        devant = bande(rect, cote, a, PORTE_LARGE / 2 + PORTE_MARGE, PORTE_DEVANT)
        for i, p, r, haut, _ in poses:
            if chevauche(r, devant):
                out.append(('porte', i, code))
            elif code in enseignes and haut > 2 and abs(p[0] - a) < ENSEIGNE_LARGE / 2 + 0.85 and 0 < p[1] - porte[1] < 1.5:
                out.append(('enseigne', i, code))
            if haut > FENETRE_APPUI + FENETRE_JEU:
                for c, f in fenetres:
                    t = p[0] if c in 'SN' else p[1]
                    if abs(t - f) < FENETRE_LARGE / 2 + 0.3 and chevauche(r, bande(rect, c, f, 0.9, 1.2)):
                        out.append(('fenêtre', i, code))
        if code not in FACADES_A_VENIR:
            continue
        # Les façades à venir n'ont pas leurs percements au même endroit: la pose doit convenir aux deux.
        milieu = rect[0] + rect[2] / 2
        p, fen, vit = FACADES_A_VENIR[code]
        for i, q, r, haut, _ in poses:
            if chevauche(r, bande(rect, 'S', milieu + p, PORTE_LARGE / 2 + PORTE_MARGE, PORTE_DEVANT)):
                out.append(('porte à venir', i, code))
            if haut > FENETRE_APPUI + FENETRE_JEU and any(
                    abs(q[0] - milieu - f) < FENETRE_LARGE / 2 + 0.3 and chevauche(r, bande(rect, 'S', milieu + f, 0.9, 1.2)) for f in fen):
                out.append(('fenêtre à venir', i, code))
            if vit is not None and chevauche(r, bande(rect, 'S', milieu + vit, VITRINE_LARGE / 2, PORTE_DEVANT)):
                out.append(('vitrine à venir', i, code))
    for u, v, c in A:
        if type_densite(u, v, c) is None:
            continue
        # Un passage d'un mètre et demi reste libre de tout meuble plein, à l'axe du chemin.
        for i, _, r, _, plein in poses:
            coins = [(r[0] + r[2] * dx, r[1] + r[3] * dy) for dx in (0, 0.5, 1) for dy in (0, 0.5, 1)]
            if plein and min(d_seg(q, N[u], N[v]) for q in coins) < 0.75:
                out.append(('passage', i, '%s-%s' % (u, v)))
    return sorted(set(out))


def tableau_reserves():
    out = ['| Réservé | Place (x, y, largeur, profondeur) | Pourquoi là |', '|---|---|---|']
    for nom, rects, raison in RESERVES:
        out.append('| %s | %s | %s |' % (nom, '; '.join('(%d, %d) %d x %d m' % r for r in rects), raison))
    for texte, code in ENSEIGNES:
        x, y = BAT[code]['porte']
        vitrine = FACADES_A_VENIR[code][2]
        if vitrine is not None:
            r = BAT[code]['rect']
            out.append('| enseigne %s | au mur, au-dessus de la vitrine à venir (%s, %d); rien devant l\'une ni l\'autre | le métier de la maison, à demi effacé |'
                       % (texte, fr(r[0] + r[2] / 2 + vitrine), y))
            continue
        out.append('| enseigne %s | au mur, au-dessus de la porte (%d, %d) | le métier de la maison, à demi effacé |' % (texte, x, y))
    return '\n'.join(out)


def type_densite(a, b, c):
    """Ligne de la grille d'une arête; None hors de la zone du prototype."""
    if c == 'interieur' or min(N[a][1], N[b][1]) < 140 or {a, b} == {'gr-escB', 'escB-haut'}:
        return None
    if {a, b} == {'route-coude', 'pied-rampe'}:
        return 'vide'
    if c == 'escalier':
        return 'escalier'
    if a in RUINES or b in RUINES:
        return 'ruine'
    if a in SEUILS or b in SEUILS:
        return 'ruelle'
    if c == 'quai' or {a, b} == {'traversee-sud', 'quai-tete'}:
        return 'quai'
    return 'rue' if c in ('rue', 'cour') else 'cour'


def altitude_posee(x, y):
    """Altitude du sol sous un élément: la rampe et l'escalier par leur axe, la rue par sa pente."""
    pres = []
    for a, b in (('pied-rampe', 'rampe-mi'), ('rampe-mi', 'rampe-ruisseau'), ('rampe-ruisseau', 'placette-se'),
                 ('escA-pied', 'escA-haut')):
        pa, pb = N[a], N[b]
        dx, dy = pb[0] - pa[0], pb[1] - pa[1]
        t = max(0.0, min(1.0, ((x - pa[0]) * dx + (y - pa[1]) * dy) / (dx * dx + dy * dy)))
        pres.append((math.hypot(x - pa[0] - t * dx, y - pa[1] - t * dy), pa[2] + t * (pb[2] - pa[2])))
    d, alt = min(pres)
    if 165 < y < 183 or (y < 186 and x > 100 and d < 3):
        return alt
    return max(8.0, alt_gr(x)) if y <= 165 else 0.0


def au_debut(poses):
    """Sans ce qui n'existe qu'après un geste des joueurs (un brasero rallumé)."""
    return [m for m in poses if not m.get('quand', '').endswith(('-rallume', '-allumee', '-fouillee'))]


def emprises_posees():
    """(identifiant, centre, largeur, profondeur) de chaque meuble posé dehors."""
    out = []
    with open(os.path.join(DEHORS, 'mobilier.json'), encoding='utf-8') as f:
        poses = au_debut(json.load(f)['meubles'])
    for m in poses:
        with open(os.path.join(FICHES, 'meubles', m['type'] + '.json'), encoding='utf-8') as f:
            taille = json.load(f)['size']
        w, h = (taille['w'], taille['h']) if m['rotation'] % 2 == 0 else (taille['h'], taille['w'])
        out.append((m['id'], (m['x'], m['y']), w, h))
    return out


def elements_poses():
    """Ce qui est posé dans la zone: [type, (x, y, altitude), classe, verbe]."""
    def lire(*bouts):
        with open(os.path.join(*bouts), encoding='utf-8') as f:
            return json.load(f)
    out = []
    poses = au_debut(lire(DEHORS, 'mobilier.json')['meubles']) + lire(DEHORS, 'nature.json')['arbres']
    for m in poses:
        classe, verbe = ('signe' if m['type'] in SIGNES else 'voir'), None
        for brique in lire(FICHES, 'meubles', m['type'] + '.json')['bricks']:
            nom = brique['brick']
            if nom == 'harvest':
                r = lire(FICHES, 'ressources', brique['resource'] + '.json')
                saisons = set()
                for g in r['loot']:
                    saisons |= set(g['seasons'] or ('spring', 'summer', 'autumn', 'winter'))
                # Un arbre à abattre ne se compte pas: abattre n'est pas un geste de promenade.
                if len(saisons) == 4 and r['kind'] in ('pick', 'dig'):
                    classe, verbe = 'faire', 'fouiller' if r['kind'] == 'dig' else r['verb'].lower()
            elif nom in VERBES and classe != 'faire':
                classe, verbe = ('faire' if nom == 'gather' else 'interaction'), VERBES[nom]
        x, y = m['x'], m['y']
        out.append((m['type'], (x, y, altitude_posee(x, y)), classe, verbe))
    return out


def volumes_devant(p, h_point):
    """Codes des bâtiments entre p et la caméra par défaut."""
    pente = math.sqrt(2) * math.tan(math.radians(PLONGEE))
    codes, t = set(), 0.25
    while t < 12:
        q = (p[0] - t, p[1] + t)
        codes |= {b['code'] for b in B if dans_rect(q, b['rect']) and b['base'] + b['h'] > p[2] + h_point + t * pente}
        t += 0.25
    return codes


def mesurer_densite():
    elements = [(*e, volumes_devant(e[1], 0.4)) for e in elements_poses()]
    facades = [(b['rect'][0] + b['rect'][2] / 2, b['rect'][1] + b['rect'][3], b['base']) for b in B
               if b['etat'] in ETATS_ABANDON and b['rect'][1] > 136]
    lignes = {}
    for a, b, c in A:
        sorte = type_densite(a, b, c)
        if sorte is None:
            continue
        pa, pb = N[a], N[b]
        n = max(1, math.ceil(dist(pa, pb)))
        suite = 0
        for t in range(n + 1):
            p = tuple(pa[i] + (pb[i] - pa[i]) * t / n for i in range(3))
            # Le jeu efface la maison qui cache le joueur: ce qu'elle seule cachait se voit alors.
            effaces = volumes_devant(p, 1.2)
            vus = [e for e in elements if e[4] <= effaces and dans_cadre(e[1], p, LARGEUR_VUE)]
            compte = {'signe': 0, 'voir': 0, 'interaction': 0, 'faire': 0}
            par_type = {}
            for genre, _, classe, _, _ in vus:
                par_type[genre] = par_type.get(genre, 0) + 1
                if par_type[genre] <= 2:
                    compte[classe] += 1
            pres = [dist(p, e[1]) for e in elements
                    if e[2] in ('interaction', 'faire') and abs(e[1][2] - p[2]) <= 2]
            vide = min(pres, default=99.0)
            suite = suite + 1 if vide > 6 else 0
            lignes.setdefault(sorte, []).append({
                'p': p, 'signes': compte['signe'],
                'facades': sum(1 for f in facades if dans_cadre(f, p, LARGEUR_VUE)),
                'voir': compte['voir'], 'inter': compte['interaction'] + compte['faire'], 'faire': compte['faire'],
                'vide': vide, 'suite': suite, 'verbes': {e[3] for e in vus if e[3]},
                'fouilles': sum(1 for e in vus if e[3] == 'fouiller')})
    return lignes


def defauts_densite(lignes):
    out = []
    for sorte, cadres in lignes.items():
        nom, signes, voir, inter, faire, rayon = GRILLE[sorte]
        for k in cadres:
            manque = [t for t, ok in (
                ('%d signe(s) posé(s) sur %d' % (k['signes'], signes), k['signes'] >= signes),
                ('%d à voir sur %d' % (k['voir'], voir), k['voir'] >= voir),
                ('%d interaction(s) sur %d' % (k['inter'], inter), k['inter'] >= inter),
                ('%d à faire sur %d' % (k['faire'], faire), k['faire'] >= faire),
                ('interaction à %.1f m, plafond %d' % (k['vide'], rayon), k['vide'] <= rayon),
                ('%d points de fouille' % k['fouilles'], k['fouilles'] <= 2)) if not ok]
            if manque:
                out.append('densité, %s en (%.0f, %.0f): %s' % (nom, k['p'][0], k['p'][1], ', '.join(manque)))
    return out


def tableau_densite(lignes):
    def cote(cadres, cle):
        v = sorted(k[cle] for k in cadres)
        return '%d / %d' % (v[0], v[len(v) // 2])
    out = ['| Type d\'endroit | Cadres | Signes posés (plancher) | À voir (plancher) | Interactions (plancher) '
           '| À faire (plancher) | Plus grand vide (plafond) | Où | Plus long trajet au-delà de 6 m | Sous le plancher |',
           '|---|---|---|---|---|---|---|---|---|---|']
    for sorte, (nom, *seuils) in GRILLE.items():
        cadres = lignes[sorte]
        pire = max(cadres, key=lambda k: k['vide'])
        out.append('| %s | %d | %s (%d) | %s (%d) | %s (%d) | %s (%d) | %s m (%d m) | (%d, %d) | %d m | %d |' % (
            nom, len(cadres), cote(cadres, 'signes'), seuils[0], cote(cadres, 'voir'), seuils[1],
            cote(cadres, 'inter'), seuils[2], cote(cadres, 'faire'), seuils[3], fr(pire['vide']), seuils[4],
            round(pire['p'][0]), round(pire['p'][1]), max(k['suite'] for k in cadres),
            len(defauts_densite({sorte: cadres}))))
    return '\n'.join(out)


def mesures():
    m = {}
    # Distances clés.
    paires = [
        ('du quai (milieu) au wagon', 'quai-mi', 'wagon', True),
        ('du samovar au bureau T3', 'samovar', 'bureau', True),
        ('du quai à la placette (escalier A)', 'quai-mi', 'placette', True),
        ('du quai à la placette (rampe)', 'quai-mi', 'placette', False),
        ('de la placette au haut de la Grand-Rue', 'placette', 'gr-haut', True),
        ('du quai au carreau E1', 'quai-mi', 'carreau', True),
        ('du quai au kiosque L1', 'quai-mi', 'kiosque', True),
        ('du quai au lac (route seule)', 'quai-mi', 'ponton-pied', False),
        ('du quai au lac (escaliers A, B, C)', 'quai-mi', 'ponton-pied', True),
        ('du quai à la Veilleuse du col (escaliers)', 'quai-mi', 'veilleuse-col', True),
        ('de la Veilleuse du col à la halle (A5.1 puis A5.2)', 'veilleuse-col', 'halle', True),
        ('de la Porte basse au wagon (un vivant qui monte)', 'porte-basse', 'wagon', True),
    ]
    m['distances'] = []
    for lib, a, b, esc_ok in paires:
        d, _ = chemin(a, b, avec_escaliers=esc_ok)
        s, mn = temps(d)
        m['distances'].append((lib, d, s, mn, d / COURSE))
    # Escaliers contre la route.
    m['escaliers'] = []
    for cle in ESCALIERS:
        e = escalier_info(cle)
        dr, _ = chemin(cle[0], cle[1], sans=[cle])
        m['escaliers'].append((e, dr))
    # Pentes de la route haute.
    route = [('route de la vallée et cour', 'porte-basse', 'route-coude'), ('rampe de la gare', 'pied-rampe', 'placette-se'),
             ('Grand-Rue', 'gr-52', 'gr-haut'), ('lacet est (Grand-Rue, Écailles)', 'gr-haut', 'ec-est'),
             ('rue des Écailles', 'ec-est', 'ec-ouest'), ('lacet ouest (Écailles, Tilleuls)', 'ec-ouest', 'ti-ouest'),
             ('allée des Tilleuls', 'ti-ouest', 'ti-est'), ('lacet est (Tilleuls, Bains)', 'ti-est', 'ba-est'),
             ('route des Bains', 'ba-est', 'ba-ouest'), ('sentier du col (B6 à C1)', 'b6', 'veilleuse-col')]
    m['route'] = []
    for lib, a, b in route:
        d, seq = chemin(a, b, avec_escaliers=(lib.startswith('sentier')))
        dh = N[b][2] - N[a][2]
        pmax = 0.0
        for u, v in zip(seq, seq[1:]):
            l2 = dist(N[u], N[v])
            if l2 > 0 and (u, v) not in ESCALIERS:
                pmax = max(pmax, abs(N[u][2] - N[v][2]) / l2)
        m['route'].append((lib, d, dh, pmax))
    # Trajets de la suite principale.
    m['actes'] = {}
    for n, seq in STEPS.items():
        tot = 0.0
        for a, b in zip(seq, seq[1:]):
            d, _ = chemin(a, b, acte_max=max(n, 1) if n < 5 else 9)
            tot += d
        m['actes'][n] = tot
    # Caméra.
    m['camera'] = [(lib, masque_camera(p, ignorer=ign)) for lib, p, ign in POINTS_VUS]
    m['vues'] = []
    for vid, lib, cible, larg in VUES:
        vus = [n2 for n2, p in ELEMENTS_VUS if dans_cadre(p, cible, larg)]
        m['vues'].append((vid, lib, larg, larg * ASPECT / math.sin(math.radians(PLONGEE)), vus))
    # Lugubre: états des maisons par étage.
    etats = {}
    for b in B:
        if b['etat'] in ('ouvrage', 'logement', 'entretenu'):
            continue
        etats.setdefault(b['etage'], []).append(b['etat'])
    m['etats'] = etats
    # Ancres chaudes (CV/10 P7): couverture à 25 m des chemins ouverts.
    jalons = lanternes_de_jalon()
    m['jalons'] = jalons
    a_jour = [SAMOVAR]
    a_nuit1 = LANTERNES_QUAI + [(76, 199)] + VEILLEUSES[:8] + BRASEROS[:1]
    a_nuit2 = a_nuit1 + VEILLEUSES[8:] + BRASEROS[1:]
    a_jour2 = [SAMOVAR, (76, 199), (26, 213)]
    m['ancres'] = [
        ("arrivée, jour (samovar seul)", 1, couverture(a_jour, 1)),
        ("acte 1, jour (samovar, fumée du wagon)", 1, couverture([SAMOVAR, (76, 199)], 1)),
        ("acte 1, nuit (lanternes, wagon, 8 veilleuses)", 1, couverture(a_nuit1, 1)),
        ("acte 2, nuit (Grand-Rue allumée)", 2, couverture(a_nuit2, 2)),
        ("acte 3, jour (samovar, wagon, bureau)", 3, couverture(a_jour2, 3)),
        ("acte 3, nuit, avec les 24 lanternes de jalon (proposition)", 3, couverture(a_nuit2 + jalons, 3)),
        ("acte 4, nuit, avec les lanternes de jalon (proposition)", 4, couverture(a_nuit2 + jalons + [VEILLEUSE_COL], 4)),
    ]
    # Barrières douces: arêtes qui passent d'un acte à un autre.
    bar = []
    for a, b, c in A:
        aa, ab = acte_noeud(a), acte_noeud(b)
        if aa != ab:
            bar.append((a, b, c, min(aa, ab), max(aa, ab)))
    m['barrieres'] = bar
    # Vides: part bâtie par étage.
    vides = []
    for e in ETAGES:
        x0 = min(p[0] for p in e['poly']); x1 = max(p[0] for p in e['poly'])
        y0 = min(p[1] for p in e['poly']); y1 = max(p[1] for p in e['poly'])
        surf = (x1 - x0) * (y1 - y0)
        bati = sum(b['rect'][2] * b['rect'][3] for b in B if b['etage'] == e['id'])
        vides.append((e['nom'], surf, bati))
    m['vides'] = vides
    return m

# ---------------------------------------------------------------------------
# 9. Dessin
# ---------------------------------------------------------------------------


ENCRE = '#10181A'
FOND = '#FFFDF5'
PAPIER = '#ECE8DD'
COUL_ETAT = {
    'ferme': ('#726C63', 'volets fermés'), 'attache': ('#727B6E', "lieu d'attache (écusson vert d'eau)"),
    'souvenirs': ('#8A9384', 'maison de souvenirs'), 'demonter': ('#B9B1A4', 'ruine vide, à démonter'),
    'decor': ('#5A5550', 'ruine de décor (reste à l\'abandon)'), 'neutre': ('#9A9286', 'à relever ou non'),
    'ouvrage': ('#4E5560', 'ouvrage (citerne, clocher)'), 'logement': ('#C08A3E', 'logement (wagon)'),
}
VERT_EAU = '#7FBF95'
AMBRE = '#E8A040'
COUL_ACTE = {1: '#B3402E', 2: '#C87A1E', 3: '#3F6FA0', 4: '#5E8C4A', 5: '#7A3E8E'}
COUL_RUE = {'route': '#C9C1B0', 'rue': '#CFC7B6', 'allee': '#D3CCBB', 'cour': '#D8D1C2', 'quai': '#BDB5A6',
            'chemin': '#B8AE9A', 'traversee': '#8A6E4E', 'escalier': '#6E6458', 'sentier': '#A89F8C', 'ponton': '#8A6E4E'}


def esc(t):
    return t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')


def pts(seq, k, ox=0.0, oy=0.0):
    return ' '.join('%.1f,%.1f' % ((p[0] - ox) * k, (p[1] - oy) * k) for p in seq)


class Etiquettes:
    """Mémorise les boîtes posées pour refuser les chevauchements et les débordements."""

    def __init__(self, cadre):
        self.boites = []
        self.conflits = []
        self.cadre = cadre

    def boite(self, b, nom):
        c = self.cadre
        if b[0] < c[0] or b[1] < c[1] or b[2] > c[2] or b[3] > c[3]:
            self.conflits.append('%s hors du cadre' % nom)
        for o, n2 in self.boites:
            if b[0] < o[2] and o[0] < b[2] and b[1] < o[3] and o[1] < b[3]:
                self.conflits.append('%s / %s' % (nom, n2))
        self.boites.append((b, nom))

    def texte(self, x, y, txt, taille, ancre='start', nom=''):
        w = 0.6 * taille * len(txt)
        x0 = x if ancre == 'start' else (x - w / 2 if ancre == 'middle' else x - w)
        self.boite((x0, y - taille * 0.8, x0 + w, y + taille * 0.25), nom or txt)


def svg_texte(x, y, txt, taille, coul=ENCRE, ancre='start', gras=False, fond=None, rot=0):
    s = '<g transform="rotate(%g %.1f %.1f)">' % (rot, x, y) if rot else ''
    if fond:
        w = 0.6 * taille * len(txt)
        x0 = x if ancre == 'start' else (x - w / 2 if ancre == 'middle' else x - w)
        s += '<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" opacity="0.88" rx="2"/>' % (
            x0 - 2, y - taille * 0.85, w + 4, taille * 1.15, fond)
    s += '<text x="%.1f" y="%.1f" font-family="DejaVu Sans" font-size="%g"%s fill="%s" text-anchor="%s">%s</text>' % (
        x, y, taille, ' font-weight="bold"' if gras else '', coul, ancre, esc(txt))
    return s + ('</g>' if rot else '')


def hachures(o, ident, coul, pas=6, ep=1.0, angle=45):
    o.append('<pattern id="%s" patternUnits="userSpaceOnUse" width="%g" height="%g" patternTransform="rotate(%g)">'
             '<line x1="0" y1="0" x2="0" y2="%g" stroke="%s" stroke-width="%g"/></pattern>' % (ident, pas, pas, angle, pas, coul, ep))


def dessiner_fond(o, K, ox, oy, w, h, et, prototype=False):
    """Terrain, eau, voies, chemins, bâtiments: commun aux deux planches."""
    o.append('<defs>')
    hachures(o, 'h-ruine', '#6E665C', 5, 1.0)
    hachures(o, 'h-decor', '#2A2624', 4, 1.3, -45)
    hachures(o, 'h-talus', '#9C9482', 7, 0.8, 0)
    hachures(o, 'h-rocher', '#8C8678', 9, 0.8, 30)
    hachures(o, 'h-brume', '#AFC0BC', 10, 3.0, 20)
    o.append('</defs>')
    o.append('<rect x="0" y="0" width="%g" height="%g" fill="%s"/>' % (w, h, PAPIER))
    for poly in HORS_JEU:
        o.append('<polygon points="%s" fill="#C9C3B4"/><polygon points="%s" fill="url(#h-rocher)"/>' % (
            pts(poly, K, ox, oy), pts(poly, K, ox, oy)))
    for y0, y1, x0 in TALUS:
        r = [(x0, y0), (L, y0), (L, y1), (x0, y1)]
        o.append('<polygon points="%s" fill="#BDB6A5"/><polygon points="%s" fill="url(#h-talus)"/>' % (
            pts(r, K, ox, oy), pts(r, K, ox, oy)))
    for e in ETAGES:
        o.append('<polygon points="%s" fill="%s"/>' % (pts(e['poly'], K, ox, oy), e['coul']))
    for _nom, trace in MURS:
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%.1f"/>' % (pts(trace, K, ox, oy), ENCRE, 0.5 * K))
    o.append('<polygon points="%s" fill="#A9A294" stroke="%s" stroke-width="1"/>' % (pts(FRONT_CARRIERE, K, ox, oy), ENCRE))
    # Placette, carreau, jardins, terrasse, quai, bout de quai, trouée.
    for r, c in ((PLACETTE, '#CBC3B2'), (CARREAU, '#B4B2AB'), (JARDIN, '#A7B08E'), (JARDINS_COTTAGES, '#9DA585'),
                 (TERRASSE_KIOSQUE, '#C6C0B1'), (T8, '#BFB7A6'), (QUAI, '#B9AF9C'), (TROUEE, '#A9AE90'),
                 (REPLAT_COL, '#B8BFA6'), ((0, 207, 8, 11), '#A3A88A')):
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>' % (
            (r[0] - ox) * K, (r[1] - oy) * K, r[2] * K, r[3] * K, c))
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="1.5"/>' % (
        (QUAI[0] - ox) * K, (QUAI[1] - oy) * K, QUAI[2] * K, QUAI[3] * K, ENCRE))
    # Eau.
    o.append('<polygon points="%s" fill="#8FA6A8" stroke="#5E7476" stroke-width="1"/>' % pts(LAC, K, ox, oy))
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#B5AE98"/>' % (
        (MORAINE[0] - ox) * K, (MORAINE[1] - oy) * K, MORAINE[2] * K, MORAINE[3] * K))
    o.append('<polyline points="%s" fill="none" stroke="#6F8C90" stroke-width="%.1f" stroke-linejoin="round"/>' % (
        pts(RUISSEAU, K, ox, oy), LARG_RUISSEAU * K))
    bm = BASSIN_MULETS
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#8FA6A8" stroke="%s" stroke-width="1"/>' % (
        (bm[0] - ox) * K, (bm[1] - oy) * K, bm[2] * K, bm[3] * K, ENCRE))
    s = SOURCE
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#B8D4D0" stroke="%s" stroke-width="1"/>' % (
        (s[0] - ox) * K, (s[1] - oy) * K, s[2] * K, s[3] * K, ENCRE))
    # Chemins (sous les bâtiments, au-dessus du sol).
    for a, b, c in A:
        if LARG[c] <= 0:
            continue
        lw = max(LARG[c] * K, 1.5)
        o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%.1f" stroke-linecap="round"/>' % (
            (N[a][0] - ox) * K, (N[a][1] - oy) * K, (N[b][0] - ox) * K, (N[b][1] - oy) * K, COUL_RUE[c], lw))
    # Marches: traits perpendiculaires (un trait pour 4 marches sur le plan d'ensemble).
    for cle in ESCALIERS:
        e = escalier_info(cle)
        a, b = N[cle[0]], N[cle[1]]
        lg = dist(a, b)
        ux, uy = (b[0] - a[0]) / lg, (b[1] - a[1]) / lg
        pas_m = e['volee'] / e['marches'] * (1 if prototype else 4)
        debut = (lg - e['volee']) / 2
        t = debut
        while t <= debut + e['volee'] + 1e-6:
            cx, cy = a[0] + ux * t, a[1] + uy * t
            o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="%g"/>' % (
                (cx - uy * 1.1 - ox) * K, (cy + ux * 1.1 - oy) * K, (cx + uy * 1.1 - ox) * K, (cy - ux * 1.1 - oy) * K,
                ENCRE, 0.6 if prototype else 0.8))
            t += pas_m
    for p in PONCEAUX:
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="1.2"/>' % (
            (p[0] - 1.7 - ox) * K, (p[1] - 1.7 - oy) * K, 3.4 * K, 3.4 * K, ENCRE))
    # Voies.
    for v in VOIES:
        o.append('<polyline points="%s" fill="none" stroke="#3A3430" stroke-width="%.1f"/>' % (pts(v['pts'], K, ox, oy), 1.6 * K))
        o.append('<polyline points="%s" fill="none" stroke="#CFC6B4" stroke-width="%.1f" stroke-dasharray="%.1f %.1f"/>' % (
            pts(v['pts'], K, ox, oy), 0.9 * K, 0.4 * K, 0.6 * K))
    px, py, pr = PLAQUE
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#8C857A" stroke="%s" stroke-width="1.5"/>' % (
        (px - ox) * K, (py - oy) * K, pr * K, ENCRE))
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="#3A3430" stroke-width="%.1f"/>' % (
        (px - ox) * K, (py - pr - oy) * K, (px - ox) * K, (py + pr - oy) * K, 1.6 * K))
    hx, hy = HEURTOIR
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s"/>' % (
        (hx - ox) * K, (hy - 2 - oy) * K, 1.2 * K, 4 * K, '#7A2E22'))
    o.append('<polyline points="%s" fill="none" stroke="#5B5348" stroke-width="%.1f" stroke-dasharray="%.1f %.1f"/>' % (
        pts(CREMAILLERE, K, ox, oy), 2.0 * K, 1.5 * K, 1.0 * K))
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="%.1f" stroke-dasharray="%.1f %.1f" opacity="0.9"/>' % (
        pts(VOIE_BRUME_SOL, K, ox, oy), VERT_EAU, 1.4 * K, 0.8 * K, 0.6 * K))
    # Bâtiments.
    for b in B:
        x, y, bw, bh = b['rect']
        c = COUL_ETAT[b['etat']][0]
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (
            (x - ox) * K, (y - oy) * K, bw * K, bh * K, c, ENCRE))
        if b['etat'] == 'demonter':
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="url(#h-ruine)"/>' % (
                (x - ox) * K, (y - oy) * K, bw * K, bh * K))
        if b['etat'] == 'decor':
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="url(#h-decor)" stroke="%s" stroke-dasharray="3 2"/>' % (
                (x - ox) * K, (y - oy) * K, bw * K, bh * K, ENCRE))
        if b['etat'] in ('attache', 'souvenirs'):
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="%.1f"/>' % (
                (x - ox) * K + 2, (y - oy) * K + 2, bw * K - 4, bh * K - 4, VERT_EAU, 1.6 if not prototype else 2.4))
        if b['porte']:
            dx, dy = b['porte']
            o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#E8B84A" stroke="%s" stroke-width="0.6"/>' % (
                (dx - 0.7 - ox) * K, (dy - 0.7 - oy) * K, 1.4 * K, 1.4 * K, ENCRE))
    # Kiosque, puits, ponton, Veilleuse du col.
    kx, ky, kr = KIOSQUE
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#8A9384" stroke="%s" stroke-width="1.2"/>' % (
        (kx - ox) * K, (ky - oy) * K, kr * K, ENCRE))
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#8FA6A8" stroke="%s" stroke-width="1"/>' % (
        (PUITS[0] - ox) * K, (PUITS[1] - oy) * K, 1.5 * K, ENCRE))
    ix, iy, iw, ih = ILOT_TILLEUL
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#8A6E4E" stroke="%s" stroke-width="0.8" stroke-dasharray="4 2"/>' % (
        (ix - ox) * K, (iy - oy) * K, iw * K, ih * K, ENCRE))
    # Houppier translucide: on voit la terre dessous.
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#7E8C6A" fill-opacity="0.45" stroke="%s" stroke-width="0.8"/>' % (
        (TILLEUL_PLACETTE[0] - ox) * K, (TILLEUL_PLACETTE[1] - oy) * K, 3.0 * K, ENCRE))
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#8A6E4E" stroke="%s" stroke-width="0.8"/>' % (
        (PONTON[0] - ox) * K, (PONTON[1] - oy) * K, PONTON[2] * K, PONTON[3] * K, ENCRE))
    vx, vy = VEILLEUSE_COL
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#6E7682" stroke="%s" stroke-width="1.2"/>' % (
        (vx - 1.2 - ox) * K, (vy - 1.2 - oy) * K, 2.4 * K, 2.4 * K, ENCRE))
    bt = BELVEDERE_TILLEULS
    o.append('<line x1="%.1f" y1="%.1f" x2="%.1f" y2="%.1f" stroke="%s" stroke-width="2"/>' % (
        (bt[0] - ox) * K, (bt[1] + 1 - oy) * K, (bt[0] + bt[2] - ox) * K, (bt[1] + 1 - oy) * K, ENCRE))
    # Objets: lanternes, veilleuses, braseros, bacs, samovar.
    rr = 0.55 if prototype else 0.7
    for p in LANTERNES_QUAI:
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.6"/>' % (
            (p[0] - ox) * K, (p[1] - oy) * K, rr * K, AMBRE, ENCRE))
    for p in VEILLEUSES:
        o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="#F4E6C4" stroke="%s" stroke-width="0.6"/>' % (
            (p[0] - ox) * K, (p[1] - oy) * K, 0.5 * K, ENCRE))
    for p in BRASEROS:
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#7A2E22" stroke="%s" stroke-width="0.6"/>' % (
            (p[0] - 0.8 - ox) * K, (p[1] - 0.8 - oy) * K, 1.6 * K, 1.6 * K, ENCRE))
    for p in POTAGER:
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#6B7556" stroke="%s" stroke-width="0.5"/>' % (
            (p[0] - 1 - ox) * K, (p[1] - 0.6 - oy) * K, 2 * K, 1.2 * K, ENCRE))
    if prototype:
        for _, rects, _ in RESERVES:
            for r in rects:
                o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="none" stroke="%s" stroke-width="1.2" stroke-dasharray="3 2"/>' % (
                    (r[0] - ox) * K, (r[1] - oy) * K, r[2] * K, r[3] * K, '#5E3A7E'))
        # Ce qui est posé (donnees-src): vert, un signe d'abandon; blanc, à voir; rouge, une interaction.
        dessines = {'lanterne-de-quai', 'reverbere', 'brasero', 'puits', 'tilleul'}
        for genre, p, classe, _ in elements_poses():
            if genre not in dessines:
                coul = {'signe': '#5E8C4A', 'voir': '#FFFDF5'}.get(classe, '#B3402E')
                o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="0.5"/>' % (
                    (p[0] - ox) * K, (p[1] - oy) * K, 0.32 * K, coul, ENCRE))
    o.append('<circle cx="%.1f" cy="%.1f" r="%.1f" fill="%s" stroke="%s" stroke-width="1"/>' % (
        (SAMOVAR[0] - ox) * K, (SAMOVAR[1] - oy) * K, 0.9 * K, '#C8642A', ENCRE))


def legende_bloc(o, x, y, titre, lignes, et, taille=11, larg_max=None):
    o.append(svg_texte(x, y, titre, taille + 2, gras=True))
    et.texte(x, y, titre, taille + 2)
    y += taille + 6
    for ln in lignes:
        o.append(svg_texte(x, y, ln, taille))
        et.texte(x, y, ln, taille)
        y += taille + 3
    return y + 6


def pastille(o, et, x, y, txt, coul, taille=9, fond=FOND):
    w = 0.62 * taille * len(txt) + 5
    hgt = taille + 4
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" rx="3" fill="%s" stroke="%s" stroke-width="1"/>' % (
        x - w / 2, y - hgt / 2, w, hgt, fond, coul))
    o.append(svg_texte(x, y + taille * 0.36, txt, taille, coul=coul, ancre='middle', gras=True))
    et.boite((x - w / 2, y - hgt / 2, x + w / 2, y + hgt / 2), txt)


def dessiner_ensemble(m):
    K = 4.0
    TOP = 50
    PAN = 760
    LW, LH = L * K, H * K
    W, HT = LW + PAN + 20, LH + TOP + 10
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W, HT, W, HT),
         '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    et = Etiquettes((0, 0, W, HT))
    titre = 'Combe-Veilleuse: plan d\'ensemble, 160 x 224 m (35 tuiles de 32 m), nord en haut'
    o.append(svg_texte(12, 22, titre, 16, gras=True))
    et.texte(12, 22, titre, 16)
    sous = 'Six étages sur la pente, du quai (0 m) au col (+55 m). Caméra du jeu: sud-ouest, 50 degrés, 18 m de large.'
    o.append(svg_texte(12, 40, sous, 11))
    et.texte(12, 40, sous, 11)
    # Échelle et nord dans le bandeau.
    bx = LW + 250
    o.append('<rect x="%d" y="22" width="%g" height="6" fill="%s"/><rect x="%g" y="22" width="%g" height="6" fill="%s" stroke="%s"/>' % (
        bx, 25 * K, ENCRE, bx + 25 * K, 25 * K, FOND, ENCRE))
    for t, xx in (('0', bx), ('25', bx + 25 * K), ('50 m', bx + 50 * K)):
        o.append(svg_texte(xx, 17, t, 10, ancre='middle'))
        et.texte(xx, 17, t, 10, ancre='middle')
    lib = '50 m = %s de marche = %s de jeu' % (fmt_s(50 / MARCHE), fmt_jeu(temps(50)[1]))
    o.append(svg_texte(bx + 50 * K + 22, 30, lib, 10))
    et.texte(bx + 50 * K + 22, 30, lib, 10)
    nx = bx - 34
    o.append('<path d="M%d,40 L%d,12 M%d,8 L%d,18 L%d,18 Z" stroke="%s" stroke-width="2" fill="%s"/>' % (nx, nx, nx, nx - 6, nx + 6, ENCRE, ENCRE))
    o.append(svg_texte(nx + 8, 30, 'N', 13, gras=True))
    et.texte(nx + 8, 30, 'N', 13)
    o.append('<g transform="translate(0,%d)">' % TOP)
    dessiner_fond(o, K, 0, 0, LW, LH, et)
    # Brume: creux du Terminus (la nuit), lac de brume, col.
    for r in ((0, 183, 160, 41), (56, 28, 82, 30), (60, 0, 100, 22)):
        o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="url(#h-brume)" opacity="0.55"/>' % (
            r[0] * K, r[1] * K, r[2] * K, r[3] * K))
    # Voie de brume: au sol, tracée par ses lanternes (l'autorail ne quitte jamais le sol).
    o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="2.5" stroke-dasharray="8 5" opacity="0.9"/>' % (
        pts(VOIE_BRUME_COL, K), VERT_EAU))
    # Tuiles.
    for i in range(1, L // TUILE):
        o.append('<line x1="%g" y1="0" x2="%g" y2="%g" stroke="#9C9482" stroke-width="0.6" stroke-dasharray="2 4"/>' % (i * TUILE * K, i * TUILE * K, LH))
    for j in range(1, H // TUILE):
        o.append('<line x1="0" y1="%g" x2="%g" y2="%g" stroke="#9C9482" stroke-width="0.6" stroke-dasharray="2 4"/>' % (j * TUILE * K, LW, j * TUILE * K))
    # Lanternes de jalon (proposition).
    for p in m['jalons']:
        o.append('<circle cx="%.1f" cy="%.1f" r="2.6" fill="none" stroke="%s" stroke-width="1.4"/>' % (p[0] * K, p[1] * K, AMBRE))
    # Trajets de la suite principale (un décalage par acte).
    for n, seq in STEPS.items():
        dec = (n - 3) * 1.1
        lignes = []
        for a, b in zip(seq, seq[1:]):
            _, s2 = chemin(a, b, acte_max=n if n < 5 else 9)
            lignes.append([(N[k][0] + dec, N[k][1] + dec) for k in s2])
        for lg in lignes:
            o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="1.8" opacity="0.75" stroke-linejoin="round"/>' % (
                pts(lg, K), COUL_ACTE[n]))
    # Barrières douces.
    for a, b, c, a1, a2 in m['barrieres']:
        x = (N[a][0] + N[b][0]) / 2 * K
        y = (N[a][1] + N[b][1]) / 2 * K
        o.append('<rect x="%.1f" y="%.1f" width="9" height="9" fill="%s" stroke="%s" transform="rotate(45 %.1f %.1f)"/>' % (
            x - 4.5, y - 4.5, FOND, COUL_ACTE[a2], x, y))
        o.append(svg_texte(x, y + 3, str(a2), 8, coul=COUL_ACTE[a2], ancre='middle', gras=True))
    o.append('</g>')
    # Noms des étages (dans les marges hors jeu ou sur les talus) et altitudes.
    for e, (x, y) in zip(ETAGES, ((64, 1.0), (26, 27.5), (2, 71), (2, 101), (60, 133), (128, 223))):
        txt = '%d. %s, +%d à +%d m' % (e['n'], e['nom'].upper(), e['alt'][0], e['alt'][1]) if e['n'] else '0. LE TERMINUS, 0 m'
        o.append(svg_texte(x * K, y * K + 10 + TOP, txt, 10, gras=True, fond=FOND))
        et.texte(x * K, y * K + 10 + TOP, txt, 10)
    # Lieux numérotés.
    for code, _, (x, y), _ in LIEUX:
        pastille(o, et, x * K, y * K + TOP, code, ENCRE)
    # Ordre de rallumage.
    for rid, _, _, (x, y) in RALLUMAGE:
        pastille(o, et, x * K, y * K + TOP, rid, '#8A4A0E', fond='#FFE6B0')
    # Panneau.
    x0 = LW + 20
    y = TOP + 14
    lignes = ['%s  %s' % (c, n) for c, n, _, _ in LIEUX]
    moit = (len(lignes) + 1) // 2
    o.append(svg_texte(x0, y, 'Lieux (codes du dossier 03)', 13, gras=True))
    et.texte(x0, y, 'Lieux (codes du dossier 03)', 13)
    yy = y + 16
    for i, ln in enumerate(lignes):
        cx = x0 if i < moit else x0 + 375
        cy = yy + (i if i < moit else i - moit) * 13
        o.append(svg_texte(cx, cy, ln, 9.5))
        et.texte(cx, cy, ln, 9.5)
    y = yy + moit * 13 + 12
    lr = ['%s  %s (%s)' % (r, t, q) for r, t, q, _ in RALLUMAGE]
    y = legende_bloc(o, x0, y, 'Ordre de rallumage (R1 à R7 fixes; R8 à R10 selon les suites)', lr, et, 10)
    leg = ['Couleur des bâtiments: état au début (bordure vert d\'eau: lieu d\'attache ou souvenirs)']
    y = legende_bloc(o, x0, y, 'Légende', leg, et, 10)
    yl = y
    for i, (k, (c, t)) in enumerate(COUL_ETAT.items()):
        cx = x0 + (i % 2) * 375
        cy = yl + (i // 2) * 16
        motif = {'demonter': 'url(#h-ruine)', 'decor': 'url(#h-decor)'}.get(k)
        o.append('<rect x="%d" y="%d" width="18" height="11" fill="%s" stroke="%s"/>' % (cx, cy - 9, c, ENCRE))
        if motif:
            o.append('<rect x="%d" y="%d" width="18" height="11" fill="%s"/>' % (cx, cy - 9, motif))
        o.append(svg_texte(cx + 24, cy, t, 10))
        et.texte(cx + 24, cy, t, 10)
    y = yl + 4 * 16 + 4
    autres = [
        ('trait', COUL_ACTE[1], 'trajets de la suite principale, acte 1 (rouge) à 5 (violet)'),
        ('losange', COUL_ACTE[3], "barrière douce à l'ouverture d'un acte (chiffre: acte)"),
        ('cercle', AMBRE, "proposition: 24 lanternes de jalon d'Émile (quai au col)"),
        ('pointille', VERT_EAU, 'voie de brume (au sol, tracée par ses lanternes, allumées à 5 h 12)'),
        ('hachure', '#AFC0BC', 'brume: creux du Terminus la nuit, lac, col'),
        ('pointille', '#5B5348', 'crémaillère des ardoisiers (ruine): T6, E1, L1'),
        ('carre', ENCRE, 'ponceau sur le ruisseau; marches: un trait pour 4 marches'),
    ]
    for kind, c, t in autres:
        if kind == 'trait':
            o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="2.5"/>' % (x0, y - 4, x0 + 18, y - 4, c))
        elif kind == 'losange':
            o.append('<rect x="%d" y="%d" width="8" height="8" fill="%s" stroke="%s" transform="rotate(45 %d %d)"/>' % (
                x0 + 5, y - 8, FOND, c, x0 + 9, y - 4))
        elif kind == 'cercle':
            o.append('<circle cx="%d" cy="%d" r="4" fill="none" stroke="%s" stroke-width="1.5"/>' % (x0 + 9, y - 4, c))
        elif kind == 'pointille':
            o.append('<line x1="%d" y1="%d" x2="%d" y2="%d" stroke="%s" stroke-width="3" stroke-dasharray="5 3"/>' % (x0, y - 4, x0 + 18, y - 4, c))
        elif kind == 'hachure':
            o.append('<rect x="%d" y="%d" width="18" height="11" fill="url(#h-brume)" stroke="%s"/>' % (x0, y - 9, c))
        else:
            o.append('<rect x="%d" y="%d" width="10" height="10" fill="none" stroke="%s" stroke-width="1.2"/>' % (x0 + 4, y - 9, c))
        o.append(svg_texte(x0 + 24, y, t, 10))
        et.texte(x0 + 24, y, t, 10)
        y += 15
    # Coupe nord-sud (le long de l'escalier C, x 84).
    y += 10
    o.append(svg_texte(x0, y, 'Coupe nord-sud le long des escaliers (x 84), hauteurs x 2', 12, gras=True))
    et.texte(x0, y, 'Coupe nord-sud le long des escaliers (x 84), hauteurs x 2', 12)
    cy0 = y + 130
    kx = 3.2
    ky = 2.0
    prof = [(0, 52), (24, 51), (26, 44), (56, 43), (62, 44), (66, alt_ba(84)), (70, 38.6), (72, alt_ti(84)),
            (100, alt_ti(84)), (106, alt_ec(84)), (132, alt_ec(84)), (138, alt_gr(84)), (165, alt_gr(84)), (166, alt_gr(84) - 2),
            (183, 0), (224, 0)]
    pts_c = ' '.join('%.1f,%.1f' % (x0 + p[0] * kx, cy0 - p[1] * ky) for p in prof)
    o.append('<polygon points="%s %.1f,%.1f %.1f,%.1f" fill="#CFC7B6" stroke="%s" stroke-width="1.2"/>' % (
        pts_c, x0 + 224 * kx, cy0 + 4, x0, cy0 + 4, ENCRE))
    o.append('<rect x="%.1f" y="%.1f" width="%.1f" height="%.1f" fill="#8FA6A8"/>' % (
        x0 + 30 * kx, cy0 - NIVEAU_LAC * ky, 26 * kx, 2))
    reperes = [(10, 52, 'col'), (40, 44, 'lac'), (86, alt_ti(84), 'Tilleuls'), (119, alt_ec(84), 'Écailles'),
               (153, alt_gr(84), 'Grand-Rue'), (202, 0, 'quai')]
    for xr, hr, t in reperes:
        tx = x0 + xr * kx
        ty = cy0 - hr * ky - 6
        o.append(svg_texte(tx, ty, '%s +%d' % (t, round(hr)), 9, ancre='middle'))
        et.texte(tx, ty, '%s +%d' % (t, round(hr)), 9, ancre='middle')
    o.append(svg_texte(x0, cy0 + 18, 'nord (col)', 9))
    o.append(svg_texte(x0 + 224 * kx, cy0 + 18, 'sud (quai)', 9, ancre='end'))
    o.append('</svg>')
    return '\n'.join(o), et.conflits


def dessiner_prototype(m):
    K = 8.0
    OX, OY, PW, PH = 0, 128, 160, 96
    TOP = 50
    PAN = 600
    LW, LH = PW * K, PH * K
    W, HT = LW + PAN + 20, LH + TOP + 10
    o = ['<svg xmlns="http://www.w3.org/2000/svg" width="%d" height="%d" viewBox="0 0 %d %d">' % (W, HT, W, HT),
         '<rect width="100%%" height="100%%" fill="%s"/>' % FOND]
    et = Etiquettes((0, 0, W, HT))
    titre = 'Combe-Veilleuse, zone du prototype: 160 x 96 m (x 0 à 160, y 128 à 224), 15 tuiles de 32 m'
    o.append(svg_texte(12, 22, titre, 16, gras=True))
    et.texte(12, 22, titre, 16)
    sous = 'La halte à l\'arrivée, la Grand-Rue, l\'auberge du Relais (première maison rallumée); points de vue de l\'arrivée.'
    o.append(svg_texte(12, 40, sous, 11))
    et.texte(12, 40, sous, 11)
    bx = LW + 170
    o.append('<rect x="%d" y="22" width="%g" height="6" fill="%s"/><rect x="%g" y="22" width="%g" height="6" fill="%s" stroke="%s"/>' % (
        bx, 10 * K, ENCRE, bx + 10 * K, 10 * K, FOND, ENCRE))
    for t, xx in (('0', bx), ('10', bx + 10 * K), ('20 m', bx + 20 * K)):
        o.append(svg_texte(xx, 17, t, 10, ancre='middle'))
        et.texte(xx, 17, t, 10, ancre='middle')
    lib = '20 m = %s à pied = %s de jeu' % (fmt_s(20 / MARCHE), fmt_jeu(temps(20)[1]))
    o.append(svg_texte(bx + 20 * K + 20, 30, lib, 10))
    et.texte(bx + 20 * K + 20, 30, lib, 10)
    nx = bx - 30
    o.append('<path d="M%d,40 L%d,12 M%d,8 L%d,18 L%d,18 Z" stroke="%s" stroke-width="2" fill="%s"/>' % (nx, nx, nx, nx - 6, nx + 6, ENCRE, ENCRE))
    o.append(svg_texte(nx + 8, 30, 'N', 13, gras=True))
    et.texte(nx + 8, 30, 'N', 13)
    o.append('<g transform="translate(0,%d)">' % TOP)
    o.append('<clipPath id="cadre"><rect x="0" y="0" width="%g" height="%g"/></clipPath><g clip-path="url(#cadre)">' % (LW, LH))
    dessiner_fond(o, K, OX, OY, LW, LH, et, prototype=True)
    # Trajet d'arrivée (acte 1, A1.1 à A1.3).
    for a, b in (('quai-mi', 'samovar'), ('samovar', 'wagon'), ('wagon', 'bureau'), ('bureau', 'halle'),
                 ('halle', 'placette'), ('placette', 'gr-auberge')):
        _, s2 = chemin(a, b, acte_max=1)
        o.append('<polyline points="%s" fill="none" stroke="%s" stroke-width="3" stroke-dasharray="7 4" opacity="0.85"/>' % (
            pts([N[k] for k in s2], K, OX, OY), COUL_ACTE[1]))
    # Points de vue de l'arrivée: empreinte au sol du cadre.
    for vid, lib2, cible, larg in VUES:
        emp = empreinte(cible, larg)
        o.append('<polygon points="%s" fill="none" stroke="#2F5D8A" stroke-width="2" stroke-dasharray="6 4"/>' % pts(emp, K, OX, OY))
    o.append('</g></g>')
    # Étiquettes du prototype (hors découpe).
    etiq = [
        (73, 216.5, 'quai: 44 x 6 m, 12 lanternes'), (99, 216.5, 'samovar, heurtoir'),
        (76, 203.2, 'wagon (30 m²)'), (83, 193.6, 'bout de quai, 8 bacs'), (113, 195.5, "château d'eau"),
        (40, 214, 'halle'), (26, 216.5, 'bureau'), (15, 214, 'maison du chef'), (16, 176, 'remise'),
        (34, 186, 'cabine'), (14, 201.8, 'plaque'), (47, 178, 'escalier A: 47 marches'), (100, 178.5, 'rampe de la gare (9 %)'),
        (32.5, 143, 'tilleul mourant'),
        (45, 149, 'placette'), (84, 145, 'auberge du Relais'), (97, 152.2, 'Grand-Rue 7 m, 24 veilleuses'),
        (112, 145, 'poste'), (97, 145, 'tabac'), (129, 145, 'dispensaire'), (142, 145, 'fruitière'), (69, 162, 'D2'),
        (60, 162, 'fournil'), (99, 163, 'trouée'), (117, 161.5, 'D3'), (104, 145, 'D1'),
        (126, 214.5, 'route de la vallée'), (139, 140, 'escalier B'), (122, 222.3, 'ruisseau'),
        (89.5, 162, 'G8d'), (79, 162, 'G8c'), (108.5, 162, 'G8e'), (125.5, 162, 'G8f'), (57, 145, 'G8a'), (65.5, 145, 'G8b'),
        (100, 129.5, 'rue des Écailles (acte 3)'),
    ]
    for x, y, t in etiq:
        X, Y = (x - OX) * K, (y - OY) * K + TOP
        o.append(svg_texte(X, Y, t, 10, ancre='middle', fond=FOND))
        et.texte(X, Y, t, 10, ancre='middle')
    for vid, lib2, cible, larg in VUES:
        X, Y = (cible[0] - OX) * K, (cible[1] - OY) * K + TOP
        o.append('<circle cx="%.1f" cy="%.1f" r="11" fill="#2F5D8A"/>' % (X, Y))
        o.append(svg_texte(X, Y + 4, vid, 10, coul='#FFFFFF', ancre='middle', gras=True))
        et.boite((X - 11, Y - 11, X + 11, Y + 11), vid)
    # Panneau: vues, intérieur de l'auberge.
    x0 = LW + 20
    y = TOP + 14
    lv = ['%s %s (%d m de large, %s m de fond au sol)' % (v[0], v[1], v[2], fr(v[3])) for v in m['vues']]
    y = legende_bloc(o, x0, y, "Points de vue de l'arrivée (cadres bleus)", lv, et, 10)
    rap = ['Cadre: empreinte au sol de la vue, depuis le sud-ouest à 50 degrés.',
           'V4a puis V4b: la pente ne tient pas dans un cadre (20,6 m de fond au sol',
           'à 28 m de large); elle se découvre par un travelling (plan.md, section 8).',
           'Pointillé rouge: trajet du premier matin (A1.1 à A1.3) puis A1.7.',
           'Veilleuses (points crème) côté amont seulement: côté aval, le toit',
           'des maisons basses les cacherait (contrôle de caméra, plan.md, section 9).', 'Petits points: posé en jeu (vert, signe d\'abandon; blanc, à voir; rouge, un geste).',
           'Tirets violets: place réservée à un modèle à venir, rien n\'y est posé.']
    y = legende_bloc(o, x0, y, 'Lecture', rap, et, 10)
    # Intérieur de l'auberge (rez-de-chaussée), 17 x 10 m, 1 m = 18 px.
    k = 18.0
    o.append(svg_texte(x0, y, 'Auberge du Relais (G2), rez-de-chaussée, 17 x 10 m', 12, gras=True))
    et.texte(x0, y, 'Auberge du Relais (G2), rez-de-chaussée, 17 x 10 m', 12)
    iy = y + 10
    o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#E9E1CF" stroke="%s" stroke-width="2.5"/>' % (x0, iy, 17 * k, 10 * k, ENCRE))
    for gx in range(1, 17):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#D8CFBC" stroke-width="0.5"/>' % (x0 + gx * k, iy, x0 + gx * k, iy + 10 * k))
    for gy in range(1, 10):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#D8CFBC" stroke-width="0.5"/>' % (x0, iy + gy * k, x0 + 17 * k, iy + gy * k))
    # Cloisons: salle (x 0 à 11), cuisine (11 à 17, y 4 à 10), salle des cartes (11 à 17, y 0 à 4).
    o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="2.5"/>' % (x0 + 11 * k, iy, x0 + 11 * k, iy + 10 * k, ENCRE))
    o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="2.5"/>' % (x0 + 11 * k, iy + 4 * k, x0 + 17 * k, iy + 4 * k, ENCRE))
    # Passages dans les cloisons (blanc): salle vers cuisine (y 7 à 8,5), salle vers salle des cartes (y 1 à 2,2).
    for (ax, ay, bx2, by2) in ((11, 7, 11, 8.4), (11, 1.2, 11, 2.4)):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="#E9E1CF" stroke-width="4"/>' % (x0 + ax * k, iy + ay * k, x0 + bx2 * k, iy + by2 * k))
    # Tables de 0,8 m pour 4, chaises à 0,3 m du plateau; 10 tables, 40 couverts; on laisse libres
    # les deux places devant la porte pour le passage.
    tables = [(tx, ty) for ty in (1.0, 3.4, 5.8, 8.2) for tx in (1.9, 4.3, 6.7) if (tx, ty) not in ((4.3, 8.2), (6.7, 8.2))]
    for tx, ty in tables:
        o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#8A6E4E" stroke="%s"/>' % (x0 + tx * k, iy + ty * k, 0.8 * k, 0.8 * k, ENCRE))
        for cx, cy in ((tx + 0.4, ty - 0.3), (tx + 0.4, ty + 1.1), (tx - 0.3, ty + 0.4), (tx + 1.1, ty + 0.4)):
            o.append('<circle cx="%g" cy="%g" r="%g" fill="#C9B590" stroke="%s" stroke-width="0.6"/>' % (x0 + cx * k, iy + cy * k, 0.22 * k, ENCRE))
    # Comptoir, fourneau, évier, escalier de cave, table de cartes, porte.
    for (rx, ry, rw, rh, c, t, lx, ly) in (
            (9.2, 0.6, 0.8, 4.4, '#6E5A44', 'comptoir', 9.6, 5.6), (14.6, 4.6, 2.0, 1.2, '#4E5560', 'fourneau', 15.6, 6.5),
            (11.4, 8.6, 2.2, 1.0, '#9AA394', 'évier', 13.5, 8.35), (0.2, 0.4, 0.8, 2.4, '#5A5550', 'cave', 0.9, 3.6),
            (13.2, 1.4, 1.6, 1.4, '#8A6E4E', 'cartes', 14.0, 3.7)):
        o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="%s" stroke="%s"/>' % (x0 + rx * k, iy + ry * k, rw * k, rh * k, c, ENCRE))
        o.append(svg_texte(x0 + lx * k, iy + ly * k, t, 9, ancre='middle', fond='#E9E1CF'))
        et.texte(x0 + lx * k, iy + ly * k, t, 9, ancre='middle')
    for i2 in range(6):
        o.append('<line x1="%g" y1="%g" x2="%g" y2="%g" stroke="%s" stroke-width="0.8"/>' % (
            x0 + 0.2 * k, iy + (0.4 + 0.4 * i2) * k, x0 + 1.0 * k, iy + (0.4 + 0.4 * i2) * k, ENCRE))
    o.append('<rect x="%g" y="%g" width="%g" height="%g" fill="#E8B84A" stroke="%s"/>' % (x0 + 7.4 * k, iy + 9.7 * k, 1.4 * k, 0.6 * k, ENCRE))
    o.append(svg_texte(x0 + 8.1 * k, iy + 10 * k + 16, 'porte sur la Grand-Rue (sud)', 9, ancre='middle'))
    et.texte(x0 + 8.1 * k, iy + 10 * k + 16, 'porte sur la Grand-Rue (sud)', 9, ancre='middle')
    for t, lx, ly in (('salle, 40 couverts', 6.0, 9.0), ('cuisine', 13.2, 5.6), ('salle des cartes', 14.0, 0.9)):
        o.append(svg_texte(x0 + lx * k, iy + ly * k, t, 9, ancre='middle', fond='#E9E1CF'))
        et.texte(x0 + lx * k, iy + ly * k, t, 9, ancre='middle')
    y = iy + 10 * k + 40
    rem = ['Nord en haut: la salle des cartes et la cave sont côté pente (cave creusée',
           'dans le talus, fraîche); la salle a sa porte et ses fenêtres au sud, face',
           'à la caméra. 0,8 m entre dossiers, 1,2 m devant le comptoir. Volets fermés;',
           'fenêtre vert d\'eau la nuit (Zénaïde), ambre à l\'Éveil de la Grand-Rue (A2.6),',
           'fumée quand Perrine rouvre (murmure de la rue à 2 ou moins).']
    legende_bloc(o, x0, y, 'Pourquoi ainsi', rem, et, 10)
    o.append('</svg>')
    return '\n'.join(o), et.conflits

# ---------------------------------------------------------------------------
# 10. Tableaux de plan.md
# ---------------------------------------------------------------------------


def tableaux(m):
    t = {}
    lignes = ['| Trajet | Plan | Marche (réel) | Horloge du jeu | Course (réel) |', '|---|---|---|---|---|']
    for lib, d, s, mn, sc in m['distances']:
        lignes.append('| %s | %d m | %s | %s | %s |' % (lib, round(d), fmt_s(s), fmt_jeu(mn), fmt_s(sc)))
    t['distances'] = '\n'.join(lignes)
    lignes = ['| Escalier | Montée | Marches | Contremarche | Giron | Paliers | Longueur | Par la route | Rapport |',
              '|---|---|---|---|---|---|---|---|---|']
    for e, dr in m['escaliers']:
        if dr is None:
            lignes.append('| %s | %s m | %d | %d cm | %d cm | %d | %d m (%s) | aucune | |' % (
                e['nom'], fr(e['montee']), e['marches'], round(e['cm'] * 100), round(e['giron'] * 100), e['paliers'],
                round(e['longueur']), fmt_s(temps(e['longueur'])[0])))
            continue
        lignes.append('| %s | %s m | %d | %d cm | %d cm | %d | %d m (%s) | %d m (%s) | %d %% |' % (
            e['nom'], fr(e['montee']), e['marches'], round(e['cm'] * 100), round(e['giron'] * 100), e['paliers'],
            round(e['longueur']), fmt_s(temps(e['longueur'])[0]), round(dr), fmt_s(temps(dr)[0]), round(100 * e['longueur'] / dr)))
    t['escaliers'] = '\n'.join(lignes)
    lignes = ['| Tronçon | Longueur | Dénivelé | Pente la plus forte |', '|---|---|---|---|']
    for lib, d, dh, pmax in m['route']:
        lignes.append('| %s | %d m | %s%s m | %s %% |' % (lib, round(d), '+' if dh >= 0 else '', fr(dh), fr(100 * pmax)))
    t['route'] = '\n'.join(lignes)
    lignes = ['| Acte | À pied (ordre des étapes) | Marche (réel) | Horloge du jeu |', '|---|---|---|---|']
    for n, d in m['actes'].items():
        s, mn = temps(d)
        lignes.append('| %s | %d m | %s | %s |' % (TITRES[n], round(d), fmt_s(s), fmt_jeu(mn)))
    t['actes'] = '\n'.join(lignes)
    lignes = ['| Point (buste à 1,2 m) | Caméra par défaut (sud-ouest, 50 degrés) |', '|---|---|']
    for lib, r in m['camera']:
        lignes.append('| %s | %s |' % (lib, 'vu' if r is None else 'caché par: ' + r))
    t['camera'] = '\n'.join(lignes)
    lignes = ['| Vue | Moment | Largeur | Fond au sol | Dans le cadre |', '|---|---|---|---|---|']
    for vid, lib, larg, fond, vus in m['vues']:
        lignes.append('| %s | %s | %d m | %s m | %s |' % (vid, lib, larg, fr(fond), ', '.join(vus) or 'rien de la liste'))
    t['vues'] = '\n'.join(lignes)
    noms = {'attache': "lieux d'attache", 'souvenirs': 'souvenirs', 'demonter': 'à démonter', 'decor': 'ruines de décor',
            'neutre': 'à relever ou non', 'ferme': 'volets fermés'}
    lignes = ['| Étage | Bâtiments | Volets fermés ou lieux d\'attache | Souvenirs | À démonter | Ruines de décor | À relever ou non | Maisons en ruine de décor (sur souvenirs, vides et décor) |',
              '|---|---|---|---|---|---|---|---|']
    for e in ETAGES:
        ls = m['etats'].get(e['id'], [])
        if not ls:
            continue
        c = {k: ls.count(k) for k in noms}
        maisons = c['souvenirs'] + c['demonter'] + c['decor']
        lignes.append('| %s | %d | %d | %d | %d | %d | %d | %s |' % (
            e['nom'], len(ls), c['attache'] + c['ferme'], c['souvenirs'], c['demonter'], c['decor'], c['neutre'],
            '%d sur %d (%d %%)' % (c['decor'], maisons, round(100 * c['decor'] / maisons)) if maisons else 'sans maison'))
    t['etats'] = '\n'.join(lignes)
    lignes = ['| Moment | Chemins ouverts (acte) | Part des chemins à moins de 25 m d\'une ancre chaude | Point le plus loin |', '|---|---|---|---|']
    for lib, ac, (pc, pire) in m['ancres']:
        lignes.append('| %s | %d | %d %% | %d m |' % (lib, ac, round(pc), round(pire)))
    t['ancres'] = '\n'.join(lignes)
    lignes = ['| Passage | Classe | Ouvre à l\'acte | Barrière douce proposée |', '|---|---|---|---|']
    types = {'escalier': 'portillon de fer et écriteau d\'Émile', 'route': 'barrière de bois levée à la main, écriteau',
             'rue': 'nappe de brume en travers de la rue (une carte de brume, sous 5 % de l\'écran)', 'sentier': 'chaîne et panneau « Veilleuse » (B6)',
             'chemin': 'écriteau'}
    for a, b, c, a1, a2 in m['barrieres']:
        lignes.append('| %s à %s | %s | %d | %s |' % (a, b, c, a2, types.get(c, 'écriteau')))
    t['barrieres'] = '\n'.join(lignes)
    lignes = ['| Étage | Surface de l\'étage | Bâti au sol | Part bâtie |', '|---|---|---|---|']
    for nom, surf, bati in m['vides']:
        lignes.append('| %s | %d m² | %d m² | %d %% |' % (nom, surf, bati, round(100 * bati / surf)))
    t['vides'] = '\n'.join(lignes)
    lignes = ['| Tronçon | Veilleuses | Brasero | Veilleuse la plus loin | Aller à la marche | Flamme de l\'allumoir |', '|---|---|---|---|---|---|']
    for i, nom in enumerate(('bas (placette à auberge)', 'milieu (auberge à poste)', 'haut (poste à escalier B)')):
        vs = VEILLEUSES[8 * i:8 * i + 8]
        br = BRASEROS[i]
        loin = max(dist(br, v) for v in vs)
        lignes.append('| %s | x %d à %d | (%d, %d) | %d m | %s | 40 s (50 et 60 s avec l\'aide) |' % (
            nom, round(vs[0][0]), round(vs[-1][0]), br[0], br[1], round(loin), fmt_s(loin / MARCHE)))
    t['veilleuses'] = '\n'.join(lignes)
    t['densite'] = m['densite']
    t['reserves'] = tableau_reserves()
    return t


def injecter(t):
    chemin_md = os.path.join(ICI, 'plan.md')
    if not os.path.exists(chemin_md):
        return []
    with open(chemin_md, encoding='utf-8') as f:
        txt = f.read()
    manque = []
    for nom, contenu in t.items():
        motif = re.compile(r'(<!-- genere:%s:debut -->\n).*?(<!-- genere:%s:fin -->)' % (nom, nom), re.S)
        if not motif.search(txt):
            manque.append(nom)
            continue
        txt = motif.sub(lambda mm: mm.group(1) + contenu + '\n' + mm.group(2), txt)
    with open(chemin_md, 'w', encoding='utf-8') as f:
        f.write(txt)
    return manque


def main():
    erreurs = controler()
    densite = mesurer_densite()
    # Un cadre sous le plancher de son type est une erreur du plan (CA-C15).
    maigres = defauts_densite(densite)
    erreurs += maigres + reserves_occupees()
    erreurs += ['%s gêné(e): « %s » devant %s' % g for g in poses_genantes()]
    m = mesures()
    m['densite'] = tableau_densite(densite)
    svg1, c1 = dessiner_ensemble(m)
    svg2, c2 = dessiner_prototype(m)
    with open(os.path.join(ICI, 'plan-ensemble.svg'), 'w', encoding='utf-8') as f:
        f.write(svg1)
    with open(os.path.join(ICI, 'plan-prototype.svg'), 'w', encoding='utf-8') as f:
        f.write(svg2)
    manque = injecter(tableaux(m))
    for e in erreurs:
        print('ERREUR', e)
    for c in c1:
        print('ÉTIQUETTE (ensemble)', c)
    for c in c2:
        print('ÉTIQUETTE (prototype)', c)
    for n2 in manque:
        print('MARQUE ABSENTE dans plan.md:', n2)
    print('densité: %d cadre(s) sous le plancher (détail: plan.md, 8 bis)' % len(maigres))
    print('%d erreur(s), %d chevauchement(s) d\'étiquettes' % (len(erreurs), len(c1) + len(c2)))
    return 1 if erreurs or c1 or c2 else 0


if __name__ == '__main__':
    sys.exit(main())
