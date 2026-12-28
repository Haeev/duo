"""Les Hauteurs: données du plan détaillé (dessiner_quartiers.py). Coordonnées du plan d'ensemble."""
ID, ZONE, NOM = 'hauteurs', 'hauteurs', 'Les Hauteurs'
TITRE = 'Hautefonte, les Hauteurs: plan détaillé vu du dessus (372 x 150 m, 1 case = 1 m)'
SOUS_TITRE = 'x 140 à 512, y 0 à 150, sol à + 30 m (l’avenue) et jusqu’à + 45 m (le sommet), nord en haut, 4 px par mètre (PNG: 8). La ville s’y repose: une corniche, un parc en terrasses, une rue de glycines.'
K = 4
CADRE = (138, 0, 514, 154)
CADRE_TUILES = (128, 0, 512, 160)
HAUTEUR_MIN = 790
DEPART = (322, 105)

# --- Le parc: ce qui se marche (allées, clairières) et ce qui ne se marche pas (massifs) ---
ALLEE_ENTREE = ('l', 3.2, [(335, 103), (341, 95), (344, 90), (352, 86)])
ALLEE_BASSE = ('l', 3.2, [(374, 103), (379, 97), (398, 100), (420, 97), (452, 100), (470, 102)])
ALLEE_HAUTE = ('l', 3.0, [(352, 86), (372, 78), (395, 70), (408, 74), (420, 80), (438, 76), (446, 83), (474, 83), (478, 68), (494, 58)])
ALLEE_TOUR = ('l', 3.0, [(420, 80), (430, 70), (416, 62), (432, 54), (424, 46), (437, 40)])
ALLEE_EST = ('l', 3.0, [(470, 102), (474, 90), (474, 83)])
ALLEE_VERGER = ('l', 2.8, [(494, 58), (504, 72), (500, 88), (486, 96), (470, 102)])
ALLEE_MOULIN = ('l', 2.8, [(437, 40), (460, 40), (478, 50), (494, 58)])
ALLEE_CARRIERE = ('l', 2.8, [(372, 78), (366, 66), (376, 56), (390, 50), (404, 44), (424, 46)])
LACETS = ('l', 3.0, [(352, 86), (330, 82), (342, 72), (318, 62), (306, 50), (292, 34)])
SENTIER_REMPART = ('l', 2.7, [(292, 34), (276, 40), (262, 46), (248, 47)])
SENTIER_POMPE = ('l', 2.7, [(342, 72), (356, 66), (366, 66)])
BELVEDERE = (284, 26, 16, 14)
SIMPLES = (346, 79, 22, 11)
PELOUSE = [(372, 81), (394, 74), (408, 79), (406, 94), (374, 94)]
BASSIN = (412, 84, 20, 12)
THEATRE = (448, 60, 24, 20)
PARVIS_TOUR = (420, 36, 34, 10)
CLAIRIERE_MOULIN = (462, 34, 16, 14)
VERGER = (480, 60, 24, 24)
ROSERAIE = (474, 88, 22, 13)
CARRIERE_BASSE = (368, 52, 18, 12)
VOLIERE = (386, 64, 20, 12)
AIRE_JEUX = (434, 84, 18, 13)
CIM = (152, 16, 96, 62)
def fin(a):
    """L'allée sablée; ses accotements d'herbe de 1,2 m (bancs, lanternes) se marchent aussi."""
    return ('l', round(a[1] - 1.2, 1), a[2])


CIM_ALLEES = [(152, 44, 96, 6), (174, 16, 4, 62), (198, 16, 4, 62), (222, 16, 4, 62), (152, 72, 96, 4), (152, 18, 96, 4)]
ALLEE_CIM = (147, 76, 6, 32)
JARDINS = ('l', 3.2, [(152, 118), (156, 132), (180, 136), (214, 135), (238, 138), (262, 131), (277, 128.4), (282, 119), (285, 117)])
CARRES = [(159, 136, 16, 10.5), (182, 137, 14, 11), (200, 137, 14, 11), (218, 137, 16, 11)]
CORNICHE = (286, 104, 226, 17.6)
ENTRE_GLYCINES = (150, 107, 140, 10)
TERRASSE_EST = (476, 102, 34, 19.6)
JARDIN_VILLA = (224, 131, 32, 5)
SOLS = [ALLEE_ENTREE, ALLEE_BASSE, ALLEE_HAUTE, ALLEE_TOUR, ALLEE_EST, ALLEE_VERGER, ALLEE_MOULIN, ALLEE_CARRIERE, LACETS, SENTIER_REMPART, SENTIER_POMPE, BELVEDERE, SIMPLES, PELOUSE,
        BASSIN, THEATRE, PARVIS_TOUR, CLAIRIERE_MOULIN, VERGER, ROSERAIE, CARRIERE_BASSE, VOLIERE, AIRE_JEUX, ALLEE_CIM, JARDINS, CORNICHE, ENTRE_GLYCINES, TERRASSE_EST,
        (229, 107, 5, 12), (256, 107, 2.5, 29), JARDIN_VILLA, (150, 117, 10, 14)] + CIM_ALLEES + CARRES
OUVERTURES = []
PONTS = []
TRANCHEE_E = ('l', 2.4, [(324, 111), (346, 108)])
BUTTE = [(346, 105.6), (357, 103), (362, 103), (357, 106.4), (347, 111)]
TRANCHEE_O = ('l', 2.0, [(286, 111.4), (268, 104)])
EXCLUS = [BUTTE, (286, 122, 226, 32), (140, 0, 6, 150), (510, 0, 4, 154), (138, 121.6, 0.1, 0.1), TRANCHEE_E, TRANCHEE_O, (414, 86, 14, 8), (396, 118, 9, 4)]
COURS_OUVERTES = set()
REPERES_OUVERTS = set()
TRAFIC = [('fiacres de promenade et vélos', [(350, 114.6), (505, 114.6)], '#3B2E22')]
# Hauteur du sol (m au-dessus de la ville basse) à chaque croisée d'allées; marches là où la pente passe 13 %.
COTES = {'arret-hauteurs': 30, 'parc-porte': 30, 'parc-entree': 30, 'ab-1': 30.6, 'ab-1b': 31, 'jardin': 31.4, 'ah-1': 32.8, 'pigeonnier': 34.6, 'ah-2': 35.2, 'gloriette': 36, 'to-1': 37.6,
         'to-2': 39.5, 'to-3': 41.6, 'to-4': 43, 'radio': 45, 'porte-herbo': 30, 'ab-2': 30.8, 'ab-3': 31, 'ab-4': 31.8, 'ab-5': 31, 'parc-e': 30, 'av-n-e': 30, 'pelouse': 32.8, 'bassin': 32, 'bassin-e': 32,
         'bassin-ne': 32, 'ah-3': 35, 'ah-3b': 33.8, 'ah-4': 33.4, 'ah-4b': 32.4, 'es-1': 31.6, 'ah-5': 34.3, 'ah-6': 36.6, 've-1': 35.2, 've-2': 33.4, 've-3': 32, 'mo-1': 43.5, 'mo-2': 41, 'ca-1': 34.4, 'ca-2': 36.8,
         'ca-3': 39.8, 'ca-4': 42.6, 'pompe': 34.8, 'la-1': 33.6, 'la-2': 35.4, 'belvedere-pied': 38, 'la-3': 39.6, 'belvedere': 41, 'rempart': 40, 'cim-haut': 37.6, 'cim-rail-c': 36, 'cim-chap': 35,
         'cim-axe-c': 34.4, 'cim-axe': 33, 'cim-rail': 33.6, 'cim-bas': 32, 'cimetiere': 32, 'glycines-o': 30, 'jard-e': 30, 'jard-f': 29, 'jard-1': 28, 'jard-2': 27, 'jard-3': 26.6, 'jard-4': 27, 'jard-5': 28.4, 'jard-o': 30}
MARCHES = {('to-4', 'radio'), ('bassin-ne', 'gloriette'), ('mo-2', 'ah-6')}
MURS_PLEINS = [(476, 104, 14, 9), (164, 20, 7, 5)]
MURS = {'guinguette': (476, 104, 14, 9), 'logis': (164, 20, 7, 5), 'grille': (300, 102, 176, 2),
        'valcourt': (302, 91, 14, 12), 'herbo': (356, 91, 14, 12), 'radio': (424, 18, 26, 18), 'pigeonnier': (390, 58, 10, 10)}
TEINTES = [('#C2AD86', 'falaise', (362, 122, 40, 18)), ('#9C8E7A', 'les Escaliers', ('l', 1.0, [(372, 140.5), (395, 139), (371, 136.6), (395, 134.2), (371, 131.8), (395, 129.4), (371, 127), (400, 122.5)])), ('#A9C084', 'bois de la colline (fourré, non marchable)', [(300, 14), (512, 14), (512, 102), (300, 102)]),
           ('#A9C084', 'bois du Rempart', [(248, 14), (300, 14), (300, 90), (286, 90), (286, 86), (260, 86), (248, 78)])] + [
           ('#E3D8B4', 'allée', fin(a)) for a in (ALLEE_ENTREE, ALLEE_BASSE, ALLEE_HAUTE, ALLEE_TOUR, ALLEE_EST, ALLEE_VERGER, ALLEE_MOULIN, ALLEE_CARRIERE, LACETS, SENTIER_REMPART, SENTIER_POMPE, JARDINS)] + [
           ('#C6DAA0', 'pelouse', a) for a in (PELOUSE, VERGER, THEATRE)] + [
           ('#E3D8B4', 'sable', a) for a in (BELVEDERE, PARVIS_TOUR, BASSIN, AIRE_JEUX, CLAIRIERE_MOULIN, CARRIERE_BASSE, VOLIERE)] + [
           ('#D6DDB0', 'jardin des simples', SIMPLES), ('#DDC9BE', 'roseraie', ROSERAIE), ('#7FA3BC', 'eau du bassin', (414, 86, 14, 8))] + [
           ('#DAD5C2', 'allée du cimetière', a) for a in CIM_ALLEES + [ALLEE_CIM]] + [('#C9B48A', 'carré de potager', a) for a in CARRES] + [
           ('#CEC5B5', 'avenue', (290, 104, 222, 14)), ('#DCCFA9', 'promenade de la Corniche', (286, 116, 224, 5.6)), ('#E2D6B4', 'terrasse de l’Est', TERRASSE_EST),
           ('#D8D0C2', 'rue des Glycines', (150, 107, 140, 8)), ('#B9CC98', 'jardin de la villa', JARDIN_VILLA)]
VOLUMES = [('#8DA566', 'butte de la bouche, + 2,5 m', BUTTE), ('#8A7E6A', 'tranchée du tram', TRANCHEE_E), ('#8A7E6A', 'tranchée du tram', TRANCHEE_O), ('#7E5F4A', 'guinguette', (476, 104, 14, 9)), ('#8E8C86', 'logis du gardien', (164, 20, 7, 5)),
           ('#7E5F4A', 'maison de Valcourt', (302, 91, 14, 12)), ('#7E5F4A', 'herboristerie', (356, 91, 14, 12)), ('#7E5F4A', 'studios', (424, 18, 26, 18)), ('#7E5F4A', 'pigeonnier', (390, 58, 10, 10))]
FERMETURES = [('garde-corps de la carrière', (146, 76), (146, 131), '#7A4B2A'), ('garde-corps de la Corniche', (286, 121.8), (396, 121.8), '#2F6E9E'),
              ('garde-corps de la Corniche', (404, 121.8), (510, 121.8), '#2F6E9E'), ('mur du réservoir', (510, 102), (510, 121.6), '#7A4B2A'),
              ('grille du parc', (300, 103), (332, 103), '#2F6E9E'), ('grille du parc', (338, 103), (371, 103), '#2F6E9E'), ('grille du parc', (377, 103), (468, 103), '#2F6E9E')]
ENDROITS = [
    ('parc', 'belvédère', (240, 0, 272, 102)), ('parc', 'cimetière', (140, 0, 110, 104)), ('parc', 'jardins ouvriers', (140, 117, 146, 33)),
    ('boulevard', 'avenue du Parc et Corniche', (286, 102, 226, 20)),
]
VIDES = [
]
NOMS_FACES = {
    ('h-glycines-n', 's'): 'rue des Glycines', ('h-glycines-ne', 's'): 'rue des Glycines', ('h-glycines-ne2', 's'): 'rue des Glycines, tranchée du tram',
    ('h-glycines-s', 'n'): 'rue des Glycines', ('saint-vallier', 'n'): 'rue des Glycines', ('h-glycines-s2', 'n'): 'rue des Glycines',
    ('saint-vallier', 's'): 'jardin, au sud', ('guinguette', 's'): 'terrasse de l’Est', ('valcourt', 's'): 'avenue du Parc', ('herbo', 's'): 'avenue du Parc',
    ('radio', 's'): 'parvis de la tour', ('pigeonnier', 's'): 'allée haute', ('logis', 's'): 'cimetière',
}
LOTS = """
h-glycines-n.s 156-168.5: P=n° 1, -10.5
h-glycines-n.s 168.5-173.5: corbiere!=n° 3 Corbière
h-glycines-n.s 173.5-192.5: -8, P=n° 5, -9
h-glycines-n.s 192.5-197.5: lamy!=n° 7 Édouard Lamy
h-glycines-n.s 197.5-216.5: -8, P=n° 9, -9
h-glycines-n.s 216.5-221.5: edith!=n° 11 Édith Sauvage@8h-20h
h-glycines-n.s 221.5-228: -6.5
h-glycines-ne.s: -9, pension!=pension des Glycines, -9
h-glycines-ne2.s 271.5-278.5: tunnel=la Maison du Tunnel (bouche)
h-glycines-s.n: -9, P=n° 4, -11, epicerie*=l’épicerie des Glycines@7h-20h, -11, P=n° 8, -12
saint-vallier.n: -13, villa!=villa de Saint-Vallier, -13
h-glycines-s2.n: -5, P=n° 12, -9
valcourt.s: -4.5, valcourt!=maison de Valcourt, -4.5
herbo.s: herbo, herbo*=herboristerie du parc@9h-17h
radio.s: antenne, radio!=Radio Hautefonte@6h-25h, regie
pigeonnier.s: -2.6, pigeonnier!=pigeonnier@7h-19h, -2.4
guinguette.s: guinguette*=Au Bout du Monde@10h-23h, guinguette
logis.s: gardien!=logis du gardien
"""
POSES = """
# --- Arrêt, avenue du Parc, Corniche ---
abri-de-tram 319,104.9 | l'abri de l'arrêt « Hauteurs », sur le quai nord, au pied du parc
poteau-indicateur 316.6,105.2 | l'horaire: de 6 h 30 à 23 h 30, un seul sens
file-d-attente 324,105.6 h=6h-23h | la file de la rame: un segment, et on est à la Gare
tram-garde 322,109 h=6h-23h | la Ceinture à l'arrêt
histoire 327,105.8 | alibis et filature: 21 h 54, 22 h 18; ici Jo a vu descendre l'homme au carton
panneau-d-affichage 331.6,104.8 | plan du parc à l'entrée
grille-du-tram 347.6,108 | la bouche du tunnel, sous sa butte: avis 14 bis
figure 333.6,106 h=8h-20h | la loueuse de chaises et de cerfs-volants
kiosque-de-rue 340.6,105.2 h=9h-20h | gaufres et ballons, à l'entrée du parc
figure-vendeur 336.6,113.8 h=10h-20h | le marchand de moulinets
colonne-d-affiches 330,114.6 | radio, concerts de la gloriette, Salon de l'automne
candelabre de=294,116.4 a=504,116.4 pas=21 sauf=396:405 | la ligne de lumière de la Corniche: d'en bas, on voit la ville s'arrêter là
tilleul de=300,118.6 a=474,118.6 pas=12 sauf=392:408 | un arbre tous les 12 m au bord de la Corniche: ils bordent la vue sans la fermer
banc-de-ville de=306,119.8 a=468,119.8 pas=12 sauf=393:410 | un banc entre deux arbres, face au sud, dos à l'avenue: les toits des Arcades, 24 m plus bas
longue-vue 294,120.4 327,120.6 387.6,120.6 429,120.6 474,120.6 | les longues-vues de la Corniche: les toits, le Rempart, la gare, la tour de l'Horloge à peine
table-d-orientation 412,119.4 | « Vous êtes au-dessus de tout le monde »
figure-vendeur 404,115 h=10h-19h | le glacier du haut des marches: il vend l'exploit
panneau-d-affichage 396.6,115.4 | « 140 marches. Descendre compte aussi »
animal 407.6,117 | le chat du haut des Escaliers
enfants-au-jeu 390,114.6 h=11h-19h | des patins à roulettes
musicien 384.6,117.2 h=14h-20h | la violoniste de la Corniche
figure 299,115.2 h=7h-20h | un joggeur qui s'étire
fiacre 306,115.4 >e 357,114.6 >e 430,114.4 >e | fiacres de promenade, au trot de la Corniche
figure 361.6,114.6 h=9h-20h | le cocher de promenade
animal 352,113.8 h=10h-18h | l'âne des enfants, à l'heure ou au caprice
figure 349,117 h=10h-18h | la meneuse de l'âne
lanterne-de-porte 306.4,103.8 312,103.8 | lanternes de Valcourt
fenetre-qui-parle 304.4,103.6 h=19h-31h | le lumignon à la fenêtre de Valcourt: on le voit du parc et de l'avenue
glycine 316.6,104 | la glycine de sa grille, taillée au cordeau
pot-de-fleurs 303.4,104.6 314.4,104.6 | deux buis, à égale distance de la porte
figure 311.6,107.2 h=8h-18h | le jardinier de Valcourt, en congé depuis deux ans
ardoise-de-boutique 358,104.2 h=9h-17h | simples du jour, graines de balcon
caisse-a-chiner 369,104.6 h=9h-17h | sachets et savons au panier
plante-a-cueillir 371,104 | un pot de menthe devant l'herboristerie: une feuille par jour
banc 372.4,105 | banc de l'herboristerie
figure 375.4,106.2 h=9h-17h | une cliente qui sent tout
glycine 380,103.6 402,103.6 424,103.6 446,103.6 462,103.6 | glycines de la grille du parc, tous les 20 m: « glycines et ardoise » (HF/03)
banc-de-ville 389.4,105.2 409.6,105.2 435,105.2 455,105.2 | bancs contre la grille
colonne-d-affiches 397.6,105.4 | à la sortie des Escaliers
poste-a-pigeons 416,107.4 | les pigeons libres, jaloux des bagués
table-de-jeu 429,106.2 h=10h-20h | échecs contre la grille
figure 441,106.4 h=8h-20h | un étudiant qui lit en marchant
jeu-de-rue 424,117 | boules de la Corniche
figure 448.6,116.6 h=9h-20h | le photographe ambulant et sa toile peinte: la mer
sujet-de-photo 452,115 | la carte postale qu'il refuse de faire: les toits
figure-vendeur 462,115 h=10h-20h | la marchande de limonade
sol-qui-scintille 318.6,116 345.6,115 393,106.2 440,118.6 466,107 | points de chute de l'avenue
reclame-peinte 335.4,103.6 | les heures du parc, sur le pilier de l'entrée
figure 465.4,104.8 h=8h-20h | le gardien du parc et son sifflet
travail-en-cours 414,114.8 h=8h-18h | deux jardiniers replantent un massif
parterre 326,117.6 | massif de l'arrêt: l'heure en fleurs, juste deux fois par jour
# --- Terrasse de l'Est ---
terrasse-de-cafe 478,115.8 485.6,115.6 488.6,115.6 480.4,119 486.4,119 h=10h-23h | la guinguette « Au Bout du Monde »: l'avenue finit sur une table, pas sur un mur
ardoise-de-boutique 475,114 h=10h-23h | son plat
figure 490.6,115 h=10h-23h | le patron, qui a vu passer toutes les rames
estrade-de-fanfare 496.6,107.4 | l'estrade du dimanche
coin-de-musique 500.4,109.4 | on y joue à deux
jeu-de-rue 496,115.4 | quilles de la guinguette
banc-de-ville 493.4,119.8 503.4,119.8 | les derniers bancs de la ville
fil-de-lampions 480,114 488,117 496,112 503,116 | lampions de la guinguette
reclame-peinte 508.8,111 | le mur du réservoir: « Eau de la Ville », et sa source en bas, rue Basse
enfants-au-jeu 504.4,113 h=11h-20h | on fait l'écho contre le réservoir
tilleul 493.6,104.4 506,118 | deux arbres de la terrasse
sol-qui-scintille 499,118 507,106.4 | points de chute
table-de-jeu 502.6,103.8 h=10h-22h | la table des habitués
# --- Entrée du parc, allée basse ---
statue-de-pierre 331.6,99.6 | la Colline en jeune fille, cruche sous le bras
banc-de-ville 338.6,94.6 343.8,94.6 382.4,100.2 386,96.8 392.4,101.4 409,100.6 427.6,99.8 441.4,100.8 457,102 | bancs de l'allée basse, tous les 12 à 15 m
tilleul 335.6,96.6 346.6,92.6 384.4,94.4 403,101.6 434.6,100.8 464.4,98.8 | tilleuls de l'allée basse
candelabre 339.4,100.6 376.4,98.6 414.6,99.6 446.8,101.6 | l'allée basse est éclairée jusqu'à 23 h; le reste du parc s'endort
figure 342.4,91.6 h=10h-18h | une dame qui nourrit en cachette
animal 341.4,98.4 | un paon qui n'est à personne
enfants-au-jeu 387,99.2 h=11h-19h | cerceaux
papillons 379.4,93.8 | citrons et paons-du-jour, au soleil du matin
figure 391,98.6 h=9h-19h | la gouvernante et le landau à deux places
sol-qui-scintille 337.6,99.8 397,98.6 425.4,96.6 459,100 | points de chute de l'allée
parterre 380.4,101.6 418.4,100.6 451,103.4 | massifs de l'allée basse, plantés par saison
travail-en-cours 404.6,98.4 h=8h-17h | on ratisse l'allée
# --- Jardin des simples ---
plante-a-cueillir 349,82 353,82 357,82 361,82 349,86.6 357,87 361,87 365,87 | huit carrés: sauge, thym, mélisse, camomille, lavande, hysope, rue, verveine; une cueillette par jour et par carré
figure 355,84.4 h=7h-19h | Cyprien Aubépin, jardinier, à son premier carré
puits 365.4,82.4 | le puits du jardin
papillons 351.4,89 364,89.2 | les simples attirent machaon et azuré
ruches 366,79.8 | quatre ruches au bout du jardin, tournées vers la pente
banc 346.8,84.4 >e | le banc de Cyprien
panneau-d-affichage 347.4,89.4 | noms et vertus des simples
cabane-de-jardin 368.8,85.6 | sa cabane, contre le bois
arrosoir-de-zinc 359.4,84.6 | son arrosoir, plein
# --- Grande pelouse ---
enfants-au-jeu 383,86 398,80.4 h=11h-19h | cerf-volant et ballon
pique-nique 378.4,84.6 390.6,89.6 402.4,86.4 | nappes: on s'invite, on partage (repas froid)
papillons 386,79 404,91 377,91.6 395.6,85 | touffes à papillons
figure 394.6,92 h=10h-19h | un homme-sandwich qui dort sous sa réclame
chene 388,82.6 | un chêne seul au milieu de la pelouse, et le seul endroit où l'on se donne rendez-vous
banc-circulaire 384.6,82.2 | le banc du chêne
musicien 400.6,89.6 h=14h-19h | l'accordéon de la pelouse
sol-qui-scintille 392.4,79.6 381.6,90 | points de chute
animal 374.6,87.4 | un chien et un bâton, sans fin
jeu-de-rue 396.6,93.4 | croquet
# --- Pigeonnier, volière ---
voliere 402.4,68 | la volière des pigeons bagués de la Compagnie
poste-a-pigeons 388,70.4 | les pigeons voyageurs rentrent se poser
histoire 395,70.6 | poincon-7 (variante du plan): Cyprien raconte ici, avant 19 h, ce qu'il a vu la veille à 22 h 18 en fermant la grille du parc
figure 392.4,72 h=16h-19h | Cyprien, l'après-midi, au pigeonnier
banc 398.4,72.6 | banc du pigeonnier
panneau-d-affichage 386.8,73 | registre des retours: bague, jour, retard
sol-qui-scintille 404.4,73 | une bague de pigeon, parfois
# --- Carrière basse ---
cascade 376,53.4 | la source: elle sort du front de l'ancienne carrière et file sous le parc jusqu'à la rue Basse
banc-de-pierre 371,57.4 382.4,60.6 | blocs de carrière polis par les dos
bas-relief 383.8,53.6 369.4,53.6 | marques de carriers dans la roche
figure 379.6,57.6 h=9h-19h | un tailleur de pierre à la retraite
animal 373.4,61.6 | la grenouille de la source
enfants-au-jeu 380.6,62.6 h=11h-19h | des bateaux de papier
plante-a-cueillir 385,57.4 | le cresson de la source
sol-qui-scintille 370,61 | éclats brillants
sujet-de-photo 377.6,59.6 | la source au soleil de midi
banc 366.8,70 360.8,65.8 | bancs du sentier de la carrière
papillons 367.6,73.6 356,67.4 | tircis à l'ombre
statue-de-pierre 398.6,46.8 | un bloc jamais livré: « Commande 1894, client parti »
banc 410.4,45.8 394,50.6 | bancs vers la tour
figure 404,45.8 h=8h-20h | un auditeur qui monte porter sa lettre
sol-qui-scintille 387,51.4 415,44.6 | points de chute
animal 385.4,54.2 | un lézard sur la roche chaude
panneau-d-affichage 389.4,49.6 | histoire de la carrière en trois vues
# --- Gloriette, bassin, jeux ---
gloriette 421,81 | la gloriette de fer, au croisement des allées: concerts, abri de pluie, musique à deux
coin-de-musique 416.4,79.4 | un pupitre reste là
bassin-aux-voiliers 421,90 | le bassin aux voiliers: on loue une coque, le vent fait le reste
figure 429.6,86.4 h=10h-19h | la loueuse de voiliers
enfants-au-jeu 413,95 h=10h-19h | amiraux de six ans
banc-de-ville 418,95.2 424.6,95.2 430.8,91.6 | bancs du bassin
balancoire 438.4,87 444.4,87 | balançoires de l'aire de jeux
toboggan 449,91.4 | toboggan de bois, usé au bon endroit
enfants-au-jeu 441,91.6 h=10h-19h | file du toboggan
banc-de-ville 437,95.4 446,95.6 | bancs des parents
figure 434.8,91.4 h=10h-19h | un père qui a perdu à la marelle
sol-qui-scintille 440,95.6 | un jouet oublié
kiosque-de-rue 450,86 h=10h-19h | goûters de l'aire de jeux
papillons 427.4,76.6 443,77.6 | vulcains sur le lierre
banc 435,78.8 442,81.4 | bancs de l'allée haute
figure 440.6,74.8 h=10h-19h | un couple qui ne se parle plus, puis si
animal 409.4,76.4 | un écureuil comptable
tilleul 411.6,81.6 433.6,81.4 452.6,82.4 | ombre du croisement
# --- Montée de la tour ---
banc 428.6,72.4 418.6,63.6 432.6,57 426,49.4 | un banc à chaque lacet: 15 m à monter, on souffle quatre fois
panneau-d-affichage 424.6,65.4 | « Silence à 60 m: on enregistre »
fenetre-qui-parle 422,56.6 | un haut-parleur dans les arbres: la radio en sourdine
papillons 421.4,67.4 426.4,59.4 | tircis des lacets
sol-qui-scintille 416.4,60.6 431.6,52.6 | points de chute
statue-de-pierre 414.4,61 | une borne de triangulation: « 45 m »
lanterne-de-quai 429.4,68.4 417.6,60.4 431,55.4 425.4,46.6 | quatre lanternes: c'est le chemin de nuit du studio (feuilleton de minuit)
animal 431.6,71 | un hérisson, le soir
figure 420,58.6 h=8h-20h | la factrice qui déteste l'antenne
# --- Parvis de la tour ---
histoire 437,38.6 | visa-radio, la-panique, repetition, le-direct, le-courrier
lampe-rouge 441.4,37.2 | « ON AIR »: rouge, on se tait
mat-d-antenne 437,27 | le mât, planté au milieu des studios, qui l'entourent: 45 m
hauban 421.4,37 452.6,37 421.4,16.4 452.6,16.4 | les quatre haubans, aux quatre angles des studios; on ne passe pas dessous
banc 432,38 446.4,38 | bancs du parvis
boite-aux-lettres-de-ville 434,37.2 | la boîte du courrier des auditeurs
colonne-d-affiches 428.6,42.4 | programmes du jour
figure 442.6,41.6 h=6h-25h | le technicien et son casque
animal 449.6,42.6 | le chat du studio: il ronfle en direct
sujet-de-photo 432.6,43.6 | carte postale « Tour hertzienne, grand vent »
velo 428,37.4 | le vélo de Colombe
file-d-attente 445,44 h=14h-19h | le public d'un jeu radiophonique
sol-qui-scintille 436.6,44.6 | vis et fusibles
candelabre 426,45 448.4,45.2 | le parvis reste éclairé toute la nuit
fenetre-qui-parle 446,36.6 h=6h-25h | la voix de Colombe par la fenêtre du studio A
# --- Moulin ---
moulin-ruine 470,40 | la base du moulin: c'est pour lui qu'on a taillé les Escaliers, avant la tour
banc 463.4,46.4 477,42.6 | bancs de la meule
papillons 464.6,36 474.4,46.6 | coin de soleil
caisse-a-chiner 465,44.4 | clous et ferrures du moulin, dans une auge
figure 476.4,36.4 h=9h-19h | l'aquarelliste: elle peint le moulin entier
animal 471.4,46.4 | une chouette dans la meule
sol-qui-scintille 475.6,45 455,40.8 | grains de blé dorés, disent les enfants
banc 455.6,38.6 484,54.4 | bancs vers le verger
panneau-d-affichage 463.4,38 | gravure: le moulin en 1800
papillons 487.6,53.2 | lisière du verger
figure 481,50.4 h=9h-19h | le botaniste à quatre pattes
# --- Théâtre de verdure ---
gradins-de-verdure 460,64.4 | gradins d'herbe face au sud: l'émission publique du Salon de la radio, les classes, les amoureux
scene-de-verdure 460,75.6 | la scène de pierre au pied des gradins; on y joue de la musique
figure 452.6,72.6 h=10h-19h | un comédien qui répète la mort de tout le monde
enfants-au-jeu 467.6,72.4 h=14h-19h | ils jouent la pièce d'à côté
banc 449.8,66.6 470.6,66.6 | bancs de côté
affiche-de-theatre 450,78.6 | l'affiche de la saison
animal 468.4,78 | un merle qui sait les répliques
papillons 451.6,62.4 470,61.6 | talus fleuri
sol-qui-scintille 456.6,70.4 | sous les gradins
caisse-a-chiner 471,75.6 | malle de costumes ouverte
# --- Verger ---
pommier 484,64 492,64 500,64 484,72 492,72 484,80 492,80 | sept pommiers en quinconce, ceux de l'ancien moulin
arbre-a-cueillir 500,72 500,80 | deux pommiers dont on cueille: une pomme par jour et par joueur
ruches 482.4,83 | ruches du verger
papillons 488,68 496.4,76.4 488.4,82.6 | herbe haute
figure 496,68.4 h=8h-18h | la cueilleuse sur son échelle
banc 480.6,68 497,60.6 | bancs du verger
animal 488.6,76.4 | la chèvre qui tond
cagettes 494,83 | cagettes de pommes
sol-qui-scintille 481.6,76 502.6,67.6 | points de chute
enfants-au-jeu 501.6,84 h=11h-19h | chapardeurs
banc 458,85.4 | banc du tournant, face au théâtre
panneau-d-affichage 460.6,85.2 | l'affiche des classes qui jouent jeudi
# --- Roseraie, allée est ---
parterre 477.4,92 483.4,92 489.4,92 477.4,97.4 483.4,97.4 489.4,98.6 | six carrés de roses: chaque rose a son écriteau
fontaine-de-ville 486.4,95 | la borne de la roseraie
banc-de-ville 480.4,89.6 492.4,95 | bancs de la roseraie
panneau-d-affichage 474.8,95 | noms des roses, le dernier est effacé
papillons 480.4,95 | machaon, l'été, au plus beau
figure 486.6,89.6 h=9h-19h | un veuf et son arrosoir
sol-qui-scintille 491.6,89.6 | un pétale, une bague
banc 470.2,86 464,80.4 | bancs de l'allée est
papillons 472.4,92.4 | lisière
animal 465.4,76.8 | un hérisson
statue-de-pierre 499.6,92 | le Vent d'est, joues gonflées
banc 501.6,79.8 | banc du bout du verger
# --- Lacets et belvédère ---
banc 334.4,80.4 341.6,75 322,65.4 308.4,54.6 | un banc à chaque lacet
papillons 338,83 330.4,69.4 311.4,53.4 | clairières des lacets
sol-qui-scintille 345,84.2 326,67.4 301,44.6 | points de chute
panneau-d-affichage 331.4,84 316,63.6 | fléchage: « Belvédère, 100 m, et c'est tout »
animal 335.4,74.6 | un geai
figure 314,58 h=9h-20h | un étudiant qui lit sur un banc
lanterne-de-quai 348.4,83 331.6,80.4 340.4,70.2 319.6,60.4 304,49.4 297.4,38.4 | le chemin du toast de minuit
statue-de-pierre 325.6,79.6 | un faune à qui il manque un pied gauche
plante-a-cueillir 336.6,70.2 | fraises des bois
table-d-orientation 291.6,32.6 | la table du belvédère: chaque quartier y est nommé, Aubrune aussi, dans le vide
longue-vue 286,30 286,36 | les jumelles, tournées vers la Gare et vers le front de taille
banc-de-ville 296.4,28 290,38.4 | bancs du belvédère
sujet-de-photo 288.6,28 | carte postale « Belvédère, brume »
figure 297.4,33 h=8h-21h | le vieux monsieur qui montre toujours sa maison
caisse-aux-lumignons 298.6,37 | les lumignons du toast de minuit (fête des Vitrines)
sol-qui-scintille 294,37 | sous la longue-vue, des sous
animal 285.4,33.4 | un faucon sur le garde-corps
candelabre 299,27 285,39.6 | le belvédère, la nuit
musicien 299,30.4 h=17h-21h | le chanteur du couchant
banc 276.6,42 258.6,45 | bancs du sentier du Rempart
papillons 268,42 | clairière du sentier
sol-qui-scintille 271.4,43 253.6,48 | points de chute
panneau-d-affichage 280.4,37 | front de taille de l'ancienne carrière: coupe et années
statue-de-pierre 263.6,47.8 | borne de l'ancien octroi des carriers
animal 249.8,45.2 | la chatte du cimetière garde la porte
# --- Cimetière ---
grille-de-cimetiere 150,80 | la grille, ouverte du lever au coucher
panneau-d-affichage 152,78.8 | plan du cimetière et ses heures
figure 156,74 h=7h-19h | le gardien, qui dit les noms sans plan
fontaine-de-ville 176,47 | la borne aux arrosoirs: on arrose une tombe oubliée
arrosoir-de-zinc 178.6,44.6 | arrosoirs communs
chapelle 200,47 | la chapelle au croisement des allées, 6 x 5 m, porte au sud
tombe-a-lire 160,45 168,49 184,45 192,49 208,45 216,49 230,45 238,49 | l'allée centrale: huit épitaphes, une par métier de la ville (allumeur, crieuse, passeur, gantier...)
tombe-a-lire 204,73 210,73 216,73 228,73 234,73 | le carré du Rail: ceux de la Compagnie, une locomotive gravée
monument-du-rail 224,69 | le monument du Rail: une roue et des noms; Rosalie y laisse un chiffon propre
figure 219.6,74.6 h=9h-17h | une veuve de mécanicien: elle a l'horaire dans la tête
banc 163.6,48.8 187.6,44.8 212.4,48.8 234.6,44.8 | bancs de l'allée centrale
banc 180,75.4 222,75.6 242,73 | bancs du bas
cypres de=156,43.4 a=244,43.4 pas=11 sauf=172:180;196:204;220:228 | les cyprès de l'allée (plan)
animal 172.4,46.6 222.6,52.4 | deux chats, deux territoires
bouquet 207.4,46.8 231.6,48.6 186,73.6 | bouquets frais: quelqu'un vient
plante-a-cueillir 190,75 | violettes du mur sud
tombe-a-lire 166,73 173,73 183,73 193,73 | tombes du bas: les vieux du moulin
travail-en-cours 196,45.4 h=8h-17h | le marbrier regrave une date
sol-qui-scintille 214.6,74.6 170,74.6 240.6,46.4 | points de chute
statue-de-pierre 200,68 | l'ange qui a perdu une aile: on dit qu'elle est aux Puces
tombe-a-lire 176,58 200,59 224,60 | tombes des allées de traverse
papillons 176,64 224,54.6 | vulcains au soleil
banc 200,63.6 176,68 | bancs de traverse
animal 200,54.4 | un rouge-gorge
corde-de-cloche 244.6,47 | la cloche de la porte haute, qu'on tire en sortant
lanterne-de-quai 152.6,75 199,43 244.6,44.6 | trois lanternes
rang-de-tombes 158,24.4 158,30 158,35 | rangs du haut: les familles des carriers
rang-de-tombes 182,24.4 188,24.4 194,24.4 206,24.4 212,24.4 218,24.4 230,24.4 236,24.4 242,24.4 158,40.6 164,40.6 170,40.6 182,40.6 188,40.6 194,40.6 206,40.6 212,40.6 218,40.6 230,40.6 236,40.6 | rangs serrés de part et d'autre des allées: un cimetière de ville n'a pas de pelouse
rang-de-tombes 171.4,30 171.4,35 180.6,30 180.6,35 195.4,30 195.4,35 204.6,30 204.6,35 219.4,30 219.4,35 228.6,30 228.6,35 171.4,56 180.6,61 195.4,56 204.6,61 219.4,56 228.6,61 171.4,66 195.4,66 | rangs des allées de traverse
tombe-a-lire 167,17.2 190,17.2 211,17.2 235,17.2 173.4,38 197.4,38 221.4,27 | épitaphes du haut: l'allumeur, la sage-femme, l'homme qui vendait du vent
banc 160,21 185,17.4 217,21 240,21 | bancs du haut, sous les cyprès
cypres 157,17 179.4,22 196.4,22 203.6,17.4 220.4,22 245,22 | cyprès du haut
animal 187.6,21.2 | le chat du haut
figure 206,20.6 h=8h-17h | le fossoyeur, qui sifflote
bouquet 163.4,21.2 213.6,17.4 231,21.2 199.4,33 175.4,26 | bouquets
fontaine-de-ville 224,20 | la borne du haut
papillons 153.6,20.6 242.4,17.4 | lisière
statue-de-pierre 200,20 | la Pleureuse, que les enfants chatouillent
caisse-a-chiner 173,21 | l'auge du gardien: vieux arrosoirs, plaques orphelines
sol-qui-scintille 192.4,20.6 222.4,33.4 176.4,40 | points de chute
panneau-d-affichage 173.6,24.6 | tableau du gardien: concessions, horaires, une recette
# --- Allée du cimetière, bout de la rue ---
fleurs-de-toussaint 152,96 h=8h-18h | la marchande de fleurs, à mi-chemin de la grille
banc 148,89.6 148,101.6 >e | bancs au bord de la carrière haute
longue-vue 147.4,106 | le front de taille et ses échelles
panneau-d-affichage 151.6,103.6 | « Danger, taille de 30 m »
animal 149.6,92.6 | une chèvre sauvage sur la crête
papillons 152,85 | talus
sol-qui-scintille 150,87 | point de chute
# --- Rue des Glycines ---
glycine 159,107.6 164,107.6 178,107.6 188,107.6 202,107.6 211,107.6 225.4,107.6 240,107.6 252,107.6 | la glycine court d'une maison à l'autre: c'est elle qui a nommé la rue
reverbere de=156,114.2 a=252,114.2 pas=24 | réverbères de la rue, côté sud
boite-aux-lettres-de-ville 288,117 | la boîte jaune du soir, au coin de la rue et de l'avenue
histoire 286.4,118.4 | le manteau gris poste ici après 22 h 18, sous le réverbère
fenetre-qui-parle 215.6,107.6 h=8h-12h | Édith lit le journal à voix haute, fenêtre ouverte
banc 221.6,108.4 | le banc d'Édith, contre sa façade
animal 218.6,113.4 | le chat d'Édith: il écoute, lui
fenetre-qui-parle 190.8,107.6 h=0h-3h | la machine à écrire d'Édouard, la nuit
pot-de-fleurs 193.4,108.2 196.8,108.2 | les pots d'Édouard, jamais arrosés le matin
bouton-de-porte 173.6,108 | la plaque de Corbière: nom, matricule, heures
lanterne-de-porte 168.4,107.8 221.8,107.8 192.4,107.8 | lanternes des trois maisons
panneau-d-affichage 201.4,108.6 | avis du syndicat des Glycines contre les klaxons de fiacre
figure 182,111.4 h=8h-19h | la porteuse de pain
enfants-au-jeu 205.4,112 h=11h-19h | des vélos trop grands
caisse-de-legumes 180.6,116 184.4,116 h=7h-20h | l'épicerie sort ses cageots
ardoise-de-boutique 191.6,116.2 h=7h-20h | son besoin du jour
banc 177.6,115.8 | banc de l'épicerie
velo 194.4,116 | le vélo du livreur
sol-qui-scintille 176.4,112.4 210.6,109.6 233,112 262,114 | points de chute
travail-en-cours 163.4,112 h=8h-17h | on taille la glycine, à l'échelle
figure 157.6,109 h=8h-20h | un retraité qui surveille la rue, bénévolement
banc 154,115.6 | banc du bout de la rue, au-dessus de la carrière
figure 248.4,108.6 h=8h-20h | la logeuse de la pension
terrasse-de-cafe 250.4,109.4 236.6,109.4 h=8h-20h | la pension sert le thé dehors
table-de-jeu 242.6,111.8 h=14h-20h | les pensionnaires et leurs dames
reclame-peinte 258.4,107.6 | « Pension des Glycines: calme, sauf le tram »
grille-de-villa 235,116 245,116 | les piliers de la villa de Saint-Vallier
sonnette-de-villa 242.6,116 | on sonne; Éléonore reçoit dans son jardin de 10 h à 12 h
statue-de-pierre 231.6,115.4 | un lion de pierre, l'autre est chez l'antiquaire
fiacre 237.6,113.4 >e | la voiture d'Éléonore, toujours attelée, jamais sortie
figure 223.6,112 h=8h-19h | son cocher
grille-du-tram 280.8,106.4 | la bouche de la seconde galerie: le tram entre sous une maison
fenetre-qui-parle 268.4,106.6 | la garde du tunnel: « Il vibre, donc il est l'heure »
figure 274.4,115.4 h=6h-23h | la garde du tunnel, sur sa chaise, drapeau roulé
pot-de-fleurs 266.4,116.4 270,115.6 | ses pots
banc 279.6,117.6 | banc du virage, d'où l'on voit la rame disparaître
animal 265,114.4 | le chien du tunnel: il aboie trente secondes avant
reclame-peinte 207.6,116.4 | plaque de rue émaillée: « rue des Glycines, ancien chemin du Cimetière »
banc 212,115.6 | banc du sud de la rue
travail-en-cours 199.6,113.4 h=9h-18h | le facteur trie sur une murette
puits 164.4,116 | l'ancien puits de la rue
papillons 170.4,115.8 256.8,113 | glycine en fleur, avril
# --- Jardin de la villa ---
table-de-jardin 239,133 h=9h-19h | la table d'Éléonore; elle y dort de 10 h à 12 h (piece de l'acte 4)
histoire 241.6,133.6 h=10h-12h | dormeuse: Éléonore de Saint-Vallier
parterre 228,133.2 251,133.2 | roses et buis de la villa
statue-de-pierre 246,133.8 | la première locomotive, en bronze, dans un buisson
animal 233.4,133.4 | un paon blanc
glycine 224.6,132 255.4,132 | glycine du mur sud
# --- Jardins ouvriers ---
potager-ouvrier 162,142 168.4,142 185.4,143 192,143 203.4,143 210,143 221,143.6 228.4,143.6 | huit carrés: la Compagnie les loue un euro l'an à ses retraités; on aide, on reçoit un légume
cabane-de-jardin 173.4,139 194.6,139.6 212.4,139.6 232.4,140.6 | quatre cabanes, quatre couleurs
figure 165,138.4 200,137.4 226,138.4 h=7h-19h | trois jardiniers et leur concours de courges
puits 178.4,137.4 | l'eau des jardins
banc 157,128.4 170.6,132.8 188,133.4 207,133.4 224,134.4 247.6,137.6 266.4,131.4 | bancs du chemin, tous les 18 m
epouvantail 188.6,139.4 224.6,140 | épouvantails à casquette de la Compagnie
arrosoir-de-zinc 181.6,134.6 | arrosoirs communs
papillons 197.4,133.6 216.4,136.8 256.6,133 | choux et piérides
animal 218.6,134 | un crapaud, employé modèle
cagettes 176.6,133.6 h=8h-19h | légumes en trop, à prendre
caisse-a-chiner 160.4,133 | outils à échanger
travail-en-cours 233.6,136.6 h=8h-18h | on brûle les feuilles
figure 244,136 h=8h-19h | la doyenne: elle a connu le moulin
sol-qui-scintille 193.4,135.6 211,136.4 241.4,139.4 259,131.4 | points de chute
panneau-d-affichage 154.4,124 | règlement des jardins, article 1: « On partage »
longue-vue 261,133.4 | la Gare vue des jardins: « De la rue des Glycines on voit la Gare » (HF/03)
ruches 270.6,130 | deux ruches au bout
banc 276,124.4 | dernier banc avant la Corniche
animal 257,128 | un âne de jardinier
jeu-de-rue 250,134.6 | quilles des jardins
statue-de-pierre 157.6,121.6 | un nain de jardin en uniforme
lanterne-de-quai 157,125.4 201.6,133.6 284,118.6 | lanternes du chemin
# --- Seconde passe: là où la mesure trouvait un creux (voir hauteurs.md, section 7) ---
parterre 293.6,106 297.4,107.2 | massif du bout de l'avenue, devant la grille de Valcourt: rien n'y passe, le trottoir finit là
statue-de-pierre 290.6,107.2 | le Guetteur, tourné vers la Gare
banc-de-ville 300.4,105 | un banc au soleil du matin
passant-pose 297.6,109.4 h=7h-22h | la vendeuse de billets d'avenue, sans avenue
sol-qui-scintille 294.6,108.6 | point de chute sous le banc
sujet-de-photo 288.4,120.4 | le couchant sur la gare, du bout de la Corniche
passant-pose 303.4,117.4 h=9h-20h | un homme qui compte les cheminées
parterre 309,117.4 344,117.6 368.4,117.4 380,117.4 442.6,117.4 460.6,118 | massifs de la Corniche, un par intervalle d'arbres
passant-pose 316.4,117.6 h=9h-20h | la dame au télescope pliant
figure-vendeur 371.4,115.2 h=10h-20h | la marchande de cartes et de boussoles
velo 364.4,117.2 374.8,117 | vélos contre les arbres
passant-pose 379.4,114.2 h=9h-20h | deux sœurs en promenade, chapeaux jumeaux
caisse-a-chiner 383.6,120.4 | longue-vue cassée, cartes d'occasion
animal 367.4,120.6 | un moineau de banc
table-de-jeu 340.4,115.4 h=10h-20h | cartes au soleil
passant-pose 445,117 h=9h-20h | le poète des toits, un vers par jour
presentoir-a-journaux 434.4,114.6 h=8h-20h | la Gazette de l'avenue
passant-pose 457,117.4 h=9h-20h | une élève de violon sans violon
passant-pose 470.6,113 h=9h-20h | la cavalière de l'âne, descendue
velo 459.4,106 | le vélo du gardien
file-d-attente 452,106.4 h=11h-19h | la file du photographe
parterre 447.4,106 | massif contre la grille
animal 478,120.2 | la chienne de la guinguette
presentoir-a-journaux 475,117 h=10h-23h | cartes postales du Bout du Monde
pot-de-fleurs 491.4,112 475.4,120.4 | bacs de la guinguette
reclame-peinte 508.8,106.6 508.8,116.4 | « Niveau de l'eau », et la grande crue
parterre 503.4,108.6 | massif du réservoir
passant-pose 271.4,111.6 h=8h-20h | un curieux du tunnel
sol-qui-scintille 268.4,115 | point de chute du virage
glycine 262.4,107.4 270.4,108.4 | la glycine de la Maison du Tunnel, secouée à chaque rame
panneau-d-affichage 276.4,113.6 | l'heure de la prochaine rame, à la craie
# parc: côté ouest
pot-de-fleurs 157,47.6 164.6,44.8 | vases de l'allée centrale
bouquet 153.4,45.4 154.6,49.4 | bouquets de la porte ouest
tombe-a-lire 155,43.8 | la tombe du Passeur, toujours fleurie
bouquet 224,44.8 238.6,45 241.6,49.4 245,74.4 | bouquets frais du haut
pot-de-fleurs 226.6,48.6 247,49.6 | vases
papillons 243.6,75.4 158.4,48.8 | vulcains
tombe-a-lire 243,48.6 | la tombe d'un chien de locomotive
parterre 252.6,44.6 | pervenches de la porte haute
passant-pose 257.4,47 h=9h-19h | une promeneuse qui se tait
bas-relief 262,43.4 270.6,39.4 | bornes sculptées du sentier: les quatre métiers de la colline
pot-de-fleurs 278,38.4 | un vase de pierre, abandonné par un pavillon
sujet-de-photo 266.4,46 | la ville entre deux hêtres
parterre 273.6,42.8 | fougères
panneau-d-affichage 256.6,43.4 | flèche: « Belvédère, 46 m »
parterre 297,40.6 287.4,27.4 | bordures du belvédère
bas-relief 299.4,35 | les noms des quartiers, gravés au garde-corps
panneau-d-affichage 303,46.6 | flèche: « Encore un lacet »
parterre 306.4,48 313.6,60.4 321.6,62 | fougères des lacets
velo 317,65.4 | un vélo que personne n'a su redescendre
parterre 328,71.6 344.4,73.6 | bruyères des lacets
passant-pose 333,74.4 h=9h-19h | deux scouts et une carte à l'envers
panneau-d-affichage 349,67.4 | flèche: « Source, 25 m »
parterre 352.4,70 360,68.6 | mousses et fougères de la source
bas-relief 356.4,64 | la première pierre extraite
cagettes 363.4,63.8 | outils de carrier, en tas
animal 350.4,71.4 | une martre
parterre 374.4,73.8 370.4,69 | buis de l'allée haute
bas-relief 381.4,78.4 | l'escalier à poissons de la source, en miniature
statue-de-pierre 400.6,76.4 | la Pigeonne, bronze
parterre 408.6,71.6 413.6,77 | dahlias de l'allée haute
velo 415,83.4 | un tricycle
parterre 414.4,97.6 | iris du bassin
panneau-d-affichage 408.6,82 | règlement du bassin: « Les amiraux saluent »
passant-pose 407,43 h=8h-20h | le ramasseur de feuilles
parterre 409.4,43 402,47.4 | genêts
bas-relief 418.6,44.8 | le tracé des ondes, gravé pour rire
cagettes 422.4,40.4 | bobines de câble
caisse 425.6,40 | caisses de disques usés, à prendre
reclame-peinte 421,37 | « Radio Hautefonte: vous nous entendez ? »
parterre 428.4,51.4 433.6,51.6 420.4,49.4 | bruyères de la montée
panneau-d-affichage 435.4,55.6 | « Encore deux lacets »
statue-de-pierre 428.4,58 | une antenne d'essai, montée en girouette
parterre 436.4,72.6 | dahlias
velo 431.4,97.6 | vélos des enfants
parterre 440.6,98.4 461.4,103.4 | massifs de l'allée basse
passant-pose 444,102.4 h=9h-19h | une nourrice et trois prénoms
parterre 462.4,71.4 474.4,66.4 484.4,60.6 | haie basse du théâtre et du verger
passant-pose 474.4,71.4 h=9h-19h | la jardinière et son sécateur
statue-de-pierre 487,57.4 | Pomone, un peu mangée
cagettes 490.4,61.6 503.4,74.6 | paniers de récolte
cabane-de-jardin 502,63.6 | la cabane du verger
velo 498.4,58.4 | le vélo de la cueilleuse
pot-de-fleurs 497.4,57 | un pot renversé, pour le crapaud
parterre 482,47.6 490,53.6 | genêts du sentier du moulin
panneau-d-affichage 500.6,69.4 | noms des pommes
animal 503.6,78 | un merle voleur
cagettes 497.4,89.6 | rosiers en attente
velo 474.6,99.4 | la brouette-vélo du jardinier
parterre 280,119.6 | giroflées du dernier virage
passant-pose 270.4,127 h=8h-19h | un pêcheur d'escargots
cabane-de-jardin 264.6,128.6 | cabane du bout
cagettes 279,122.6 | bouquets en libre service
epouvantail 246,140 | un épouvantail en garde-barrière
corde-a-linge 153.6,127.6 | linge des pavillons
parterre 150.6,119.6 | soucis du bout de la rue
velo 183,133.8 | le vélo d'un jardinier
bac-a-fleurs 176.4,137 | un citronnier dehors, par défi
"""
HORS_SOL = {'mat-d-antenne', 'hauban', 'rang-de-tombes', 'grille-de-villa', 'sonnette-de-villa', 'cabane-de-jardin', 'cypres', 'monument-du-rail', 'chapelle', 'tilleul', 'bas-relief', 'gradins-de-verdure', 'tombe-a-lire', 'ruches',
            'puits', 'epouvantail', 'gloriette', 'bassin-aux-voiliers', 'moulin-ruine', 'bouquet', 'statue-de-pierre'}

COURBES = {
    'corniche': [('0h', .03), ('6h30', .3), ('8h15', .55), ('10h', .5), ('12h', .6), ('15h', .6), ('18h', .85), ('20h', .5), ('22h', .25), ('23h30', .1), ('25h', .03)],
    'parc': [('0h', .01), ('8h', .2), ('10h', .4), ('12h', .5), ('15h', .6), ('18h', .5), ('20h', .2), ('21h', .05), ('25h', .01)],
}
FOULE = [
    ('corniche', 'corniche', 3, [(292, 116.8), (396, 114.4), (506, 114.4)]),
    ('avenue-n', 'corniche', 2.2, [(374, 106.6), (470, 106.6)]),
    ('allee-basse', 'parc', 3, [(374, 103), (379, 97), (398, 100), (420, 97), (452, 100), (470, 102)]),
    ('allee-haute', 'parc', 2.6, [(335, 103), (341, 95), (344, 90), (352, 86), (372, 78), (395, 70), (408, 74), (420, 80)]),
]
NOEUDS = {'corn-o': (290, 117), 'corn-arret': (322, 115), 'corn-tunnel': (346, 115.4), 'corn-herbo': (363, 115.4),  'av-n-herbo': (364, 105.2), 'av-n-butte': (356, 111.6),
          'corn-esc': (400, 115), 'corn-e': (470, 115), 'terrasse-e': (492, 117), 'av-n-e': (470, 105.4), 'av-n-m': (410, 105.4),
          'glyc-virage': (272, 114.4), 'glyc-villa': (257, 111), 'jard-e': (282, 119), 'jard-f': (277, 128), 'jard-1': (262, 131), 'jard-2': (238, 138), 'jard-3': (214, 135), 'jard-4': (180, 136), 'jard-5': (156, 132), 'jard-o': (152, 118),
          'cim-bas': (155, 74), 'cim-axe': (176, 74), 'cim-axe-c': (176, 47), 'cim-chap': (199, 50), 'cim-rail': (224, 74), 'cim-rail-c': (224, 47), 'cim-haut': (247, 47), 'rempart': (276, 40),
          'ab-1': (341, 95), 'ab-1b': (344, 90), 'porte-herbo': (374, 105.4), 'ab-2': (379, 97), 'ab-3': (398, 100), 'ab-4': (420, 97), 'ab-5': (452, 100), 'ah-1': (372, 78), 'ah-2': (408, 74), 'ah-3': (438, 76), 'ah-3b': (446, 83), 'ah-4': (458, 83), 'ah-4b': (474, 83), 'ah-5': (478, 68), 'ah-6': (494, 58),
          'to-1': (430, 70), 'to-2': (416, 62), 'to-3': (432, 54), 'to-4': (424, 46), 'es-1': (474, 90), 've-1': (504, 72), 've-2': (500, 88), 've-3': (486, 96), 'mo-1': (460, 40), 'mo-2': (478, 50),
          'ca-1': (366, 66), 'ca-2': (376, 57), 'ca-3': (390, 50), 'ca-4': (404, 44), 'la-1': (330, 82), 'la-2': (342, 72), 'la-3': (306, 50), 'pompe': (356, 66), 'pelouse': (390, 86), 'bassin': (419, 95.6), 'bassin-e': (430, 94), 'bassin-ne': (430, 85), 'parc-porte': (335, 105)}
NOEUDS_REPRIS = {'esc-bas'}
ARETES_RETIREES = {('herbo', 'parc-entree'), ('esc-haut', 'herbo'), ('valcourt', 'glycines-e'), ('glycines-e', 'saint-vallier'), ('herbo', 'parc-e'), ('parc-entree', 'arret-hauteurs'),
                   ('parc-entree', 'jardin'), ('jardin', 'pigeonnier'), ('pigeonnier', 'gloriette'), ('gloriette', 'radio'), ('jardin', 'belvedere-pied'), ('belvedere-pied', 'belvedere'),
                   ('parc-e', 'gloriette'), ('glycines-o', 'cimetiere'), ('arret-hauteurs', 'valcourt')}
ARETES = [('arret-hauteurs', 'corn-arret'), ('corn-arret', 'corn-o'), ('corn-o', 'glycines-e'), ('corn-arret', 'corn-tunnel'), ('corn-tunnel', 'corn-herbo'), ('corn-herbo', 'herbo'),
          ('herbo', 'av-n-herbo'), ('av-n-herbo', 'av-n-butte'), ('av-n-butte', 'corn-tunnel'), ('parc-porte', 'parc-entree'), ('parc-porte', 'arret-hauteurs'), ('arret-hauteurs', 'valcourt'),
          ('corn-herbo', 'corn-esc'), ('corn-esc', 'esc-haut'), ('corn-esc', 'corn-e'), ('corn-e', 'terrasse-e'), ('corn-e', 'av-n-e'), ('av-n-e', 'parc-e'), ('av-n-herbo', 'porte-herbo'), ('porte-herbo', 'av-n-m'), ('av-n-m', 'av-n-e'), ('av-n-m', 'corn-esc'),
          ('parc-e', 'av-n-e'), ('corn-o', 'glyc-virage'), ('corn-o', 'jard-e'), ('glyc-virage', 'glyc-villa'), ('glyc-villa', 'saint-vallier'),
          ('jard-e', 'jard-f'), ('jard-f', 'jard-1'), ('jard-1', 'jard-2'), ('jard-2', 'jard-3'), ('jard-3', 'jard-4'), ('jard-4', 'jard-5'), ('jard-5', 'jard-o'), ('jard-o', 'glycines-o'),
          ('glycines-o', 'cimetiere'), ('cimetiere', 'cim-bas'), ('cim-bas', 'cim-axe'), ('cim-axe', 'cim-axe-c'), ('cim-axe', 'cim-rail'), ('cim-axe-c', 'cim-chap'), ('cim-chap', 'cim-rail-c'),
          ('cim-rail', 'cim-rail-c'), ('cim-rail-c', 'cim-haut'), ('cim-haut', 'rempart'), ('rempart', 'belvedere'),
          ('parc-entree', 'ab-1'), ('porte-herbo', 'ab-2'), ('ab-2', 'ab-3'), ('ab-3', 'ab-4'), ('ab-4', 'ab-5'), ('ab-5', 'parc-e'), ('ab-1', 'ab-1b'), ('ab-1b', 'jardin'), ('jardin', 'ah-1'), ('ah-1', 'pigeonnier'),
          ('pigeonnier', 'ah-2'), ('ah-2', 'gloriette'), ('gloriette', 'ah-3'), ('ah-3', 'ah-3b'), ('ah-3b', 'ah-4'), ('ah-4', 'ah-4b'), ('ah-4b', 'ah-5'), ('ah-5', 'ah-6'), ('gloriette', 'to-1'), ('to-1', 'to-2'), ('to-2', 'to-3'), ('to-3', 'to-4'), ('to-4', 'radio'),
          ('parc-e', 'es-1'), ('es-1', 'ah-4b'), ('ah-6', 've-1'), ('ve-1', 've-2'), ('ve-2', 've-3'), ('ve-3', 'parc-e'), ('radio', 'mo-1'), ('mo-1', 'mo-2'), ('mo-2', 'ah-6'),
          ('ah-1', 'ca-1'), ('ca-1', 'ca-2'), ('ca-2', 'ca-3'), ('ca-3', 'ca-4'), ('ca-4', 'to-4'), ('jardin', 'la-1'), ('la-1', 'la-2'), ('la-2', 'belvedere-pied'), ('belvedere-pied', 'la-3'), ('la-3', 'belvedere'),
          ('la-2', 'pompe'), ('pompe', 'ca-1'), ('ab-2', 'pelouse'), ('pelouse', 'ah-2'), ('ab-4', 'bassin'), ('bassin', 'bassin-e'), ('bassin-e', 'bassin-ne'), ('bassin-ne', 'gloriette')]
# La carrière basse se monte par des marches et des détours entre les blocs: longueurs comptées, comme les lacets du plan.
LONGUEURS = {('ca-1', 'ca-2'): 24.0, ('ca-2', 'ca-3'): 28.0, ('ca-3', 'ca-4'): 26.0}
TRACES = {('esc-bas', 'esc-haut'): [(372, 143), (397, 137), (367, 133), (397, 129), (367, 125), (400, 122), (400, 111)]}
TRAJETS = [
    ('visa de la radio: la tour', ['arret-hauteurs', 'radio'], '#B5452F', 'Ceinture de 22 h 00 à la Gare, arrêt à 22 h 30, tour vers 23 h 35; on dort au studio, bulletin à 7 h'),
    ('le pigeonnier (variante du plan)', ['arret-hauteurs', 'pigeonnier'], '#D9822B', 'de 7 h à 19 h: dernière rame utile: 18 h 00 à la Gare, 18 h 30 à l’arrêt, porte à 18 h 58'),
    ('la boîte jaune du soir', ['arret-hauteurs', 'corn-o'], '#6E5C9A', 'l’homme descend à 22 h 18, poste vers 22 h 30; Cyprien, qui ferme la grille du parc (335; 104), le suit des yeux sur 45 m d’avenue éclairée'),
    ('Éléonore: jardin de la villa', ['arret-hauteurs', 'saint-vallier'], '#4F8A5B', 'de 10 h à 12 h: arrêt à 9 h 42 ou 9 h 54, on arrive vers 10 h 15'),
    ('Édith', ['arret-hauteurs', 'edith'], '#C2477F', 'Clovis: Ceinture de 8 h 10 au Port, arrêt à 8 h 30, porte à 9 h 04 (incohérence H4)'),
    ('Valcourt', ['arret-hauteurs', 'valcourt'], '#8C3FA0', 'quelques pas: 13 m'),
    ('le toast de minuit: belvédère', ['arret-hauteurs', 'belvedere'], '#7A6A2A', 'dernière rame à 23 h 30: belvédère vers 0 h 15, trop tard (incohérence H5); prendre la Ceinture de 22 h 00'),
    ('la boucle calme: Glycines, cimetière, belvédère, parc', ['arret-hauteurs', 'corn-o', 'glycines-o', 'cimetiere', 'cim-rail-c', 'belvedere', 'jardin', 'parc-entree'], '#1F8A8A', 'grille du cimetière fermée au coucher; aucune contrainte d’histoire'),
    ('haut des Escaliers à l’arrêt', ['esc-haut', 'arret-hauteurs'], '#9C6B3B', 'fin de la montée depuis les Arcades'),
]
VUES = [
    ('L’arrêt et l’entrée du parc', (328, 108), 'l’abri, la file, le plan du parc, la butte du tunnel; la grille et ses glycines au fond'),
    ('La Corniche', (366, 117), 'l’avenue, les bancs, les arbres, le fiacre; la caméra regarde le parc: la vue sur la ville se prend à la longue-vue ou caméra tournée'),
    ('Le haut des Escaliers', (402, 114), 'le glacier, la table d’orientation, les patins, la colonne'),
    ('Le jardin des simples', (356, 85), 'les huit carrés, Cyprien, le puits, les ruches'),
    ('La grande pelouse et son chêne', (390, 86), 'les nappes, le chêne et son banc, le cerf-volant'),
    ('La gloriette et le bassin', (421, 87), 'la gloriette de fer, les voiliers, la loueuse'),
    ('Le parvis de la tour', (437, 41), 'la lampe rouge, les haubans, la voix de Colombe; l’antenne sort de l’image'),
    ('Le belvédère', (292, 33), 'la table d’orientation, les jumelles, le vieux monsieur; caméra tournée au nord-ouest, le front de taille'),
    ('Chez Édith et Édouard', (207, 111), 'la glycine d’une maison à l’autre, la fenêtre où l’on lit, le banc'),
    ('La Maison du Tunnel', (280, 112), 'le tram disparaît sous une maison, la garde, le chien, la boîte jaune à droite'),
    ('L’allée centrale du cimetière', (200, 48), 'la chapelle, les cyprès, les épitaphes, un chat'),
    ('Les jardins ouvriers', (197, 138), 'les carrés, les cabanes, l’épouvantail en uniforme'),
]
PASTILLES = {34: (322, 111), 35: (437, 27), 36: (400, 84), 37: (395, 62), 38: (290, 33), 39: (240, 124), 40: (363, 95), 41: (309, 95), 42: (205, 100), 43: (290, 119), 44: (212, 34)}
ADRESSES = {
    34: ('avenue du Parc, quai nord', '322; 111', 'arrêt de la Ceinture (un seul sens)', 'le tram sort de la colline au pied du parc: il faut grimper pour le reste'),
    35: ('au sommet, bout des lacets', '437; 36', 'studio A, régie, bruitages, discothèque; le canapé où l’on dort', 'une antenne doit être haute: on a bâti les studios dessous, à la place du moulin'),
    36: ('de l’avenue au sommet', '335; 104', 'papillons, simples, musique, jeux, pique-nique', 'la ville a fait un parc de ce que la carrière ne voulait plus'),
    37: ('allée haute', '395; 68', 'pigeons bagués, photo, poste de guet de Cyprien', 'à mi-pente, à l’abri du vent, d’où l’on voit l’avenue et le coin des Glycines'),
    38: ('au bout des lacets et du sentier du Rempart', '292; 34', 'point de vue, photo, toast de minuit', 'le bord ouest de la colline: la Gare d’un côté, le front de taille de l’autre'),
    39: ('10 rue des Glycines', '240; 117', 'Éléonore dans son jardin, de 10 h à 12 h', 'la plus grande maison, jardin au sud, en contrebas'),
    40: ('2 avenue du Parc', '363; 103', 'savons, sachets, graines de balcon', 'on vend les simples à côté du jardin qui les donne'),
    41: ('1 avenue du Parc', '309; 103', 'Valcourt, le soir et le dimanche', 'à quelques pas de l’arrêt: il rentre par la Ceinture'),
    42: ('3, 7 et 11 rue des Glycines', '171, 195 et 219; 107', 'Corbière, Édouard Lamy, Édith Sauvage', 'pavillons d’employés: ceux qui se parlent par lettres'),
    43: ('coin de la rue des Glycines et de la Corniche', '288; 117', 'le courrier du soir du manteau gris', 'au virage, sous un réverbère: on y passe en rentrant du tram'),
    44: ('allée du Cimetière', '150; 80', 'promenade, épitaphes, carré du Rail', 'dans la carrière haute, à l’écart et au calme'),
}
ETIQUETTES = [
    (420, 111.6, 'avenue du Parc 14 m', 7), (440, 128, 'l’escarpement: 24 m au-dessus des Arcades', 7), (205, 105, 'pavillons sur jardin', 5), (205, 110.4, 'rue des Glycines 8 m', 6),
    (199, 12, 'cimetière de la Colline', 8), (357, 92.4, 'jardin des simples + 31 m', 5.5), (391, 97.4, 'grande pelouse', 6), (421, 88, 'bassin', 5), (460, 58.4, 'théâtre de verdure', 5.5),
    (437, 48.6, 'parvis de la tour + 45 m', 5.5), (470, 32.8, 'moulin', 5.5), (492, 58.4, 'verger', 6), (483.4, 87.4, 'roseraie', 5.5), (377, 50.8, 'carrière basse, source', 5.5),
    (292, 24.4, 'belvédère + 41 m', 6), (330, 30, 'bois de la colline (fourré)', 7), (490, 24, 'bois de la colline', 7), (270, 66, 'bois du Rempart', 6), (200, 151.4, 'jardins ouvriers', 7),
    (493, 111.4, 'terrasse de l’Est', 5.5), (272, 99, 'Maison du Tunnel', 5), (335, 109.6, 'tranchée', 5), (443, 98, 'aire de jeux', 5), (224, 64.8, 'carré du Rail', 5), (396, 63.6, 'pigeonnier', 5.5),
    (437, 21, 'studios et antenne', 6), (240, 128.6, 'villa', 6), (188, 124, 'maisons', 5), (336, 60, 'lacets', 5.5), (145, 60, 'ancienne carrière', 6, -90),
]
NOTES_PLAN = [
    'Falaise au sud (24 m), front de taille à l’ouest (30 m), fourrés au nord, réservoir à l’est.',
    'Relief: avenue + 30 m, simples + 31, bassin + 32, pelouse + 33, gloriette + 36, belvédère + 41,',
    'sommet + 45; l’antenne de 45 m culmine à 60 m au-dessus de l’arrêt.',
    'Le tram sort et entre par deux tranchées couvertes: butte du parc, Maison du Tunnel.',
    'Ajouts au plan d’ensemble, dans ses emprises: tracé du parc, sentier du Rempart, chemin des',
    'jardins, terrasse de l’Est, carré du Rail. Vert foncé: fourré, on n’y marche pas.',
]
