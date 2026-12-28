"""Les Quais: données du plan détaillé (dessiner_quartiers.py). Coordonnées du plan d'ensemble."""
ID, ZONE, NOM = 'quais', 'quais', 'Les Quais'
TITRE = 'Hautefonte, les Quais: plan détaillé vu du dessus (237 x 226 m, 1 case = 1 m)'
SOUS_TITRE = 'x 275 à 512, y 286 à 512, sol à 0 m, nord en haut, 4 px par mètre (PNG: 8). Le canal au milieu, la brique sur les deux rives, la fête sur l’esplanade.'
K = 4
CADRE = (260, 280, 514, 514)
CADRE_TUILES = (256, 256, 512, 512)
HAUTEUR_MIN = 1010
DEPART = (380, 418)

CHARG_RUE, CIRC_S, CIRC_E = (376, 314, 134, 3), (363, 503, 86, 2), (447, 468, 2, 35)
COUR_ECOLE = (328, 378, 21, 22)
COUR_BAINS_N = (288, 378, 61, 6)
PORCHE_BAINS = (316, 366, 4, 12)
CALE = (455, 463, 12, 46)
VENELLE_TAN = (306, 486, 10, 24)
QUAI_TAN = (363, 463, 86, 5)
HALLE = (316, 463, 30, 18)
BORD_N, BORD_S = (276, 424, 234, 7), (276, 449, 234, 4)
PORTES_ECLUSE = (450.5, 430, 2.5, 20)
GRANDE_COUR = (457, 287, 10, 30)
QUAI_MARCH = (376, 282.5, 134, 5.5)
BD_MARCH = (276, 317, 96, 10)
SOLS = [(345, 423, 10, 31), (364, 317, 8, 6), CHARG_RUE, CIRC_S, CIRC_E, (363, 468, 2, 35), COUR_BAINS_N, COUR_ECOLE, PORCHE_BAINS, CALE, VENELLE_TAN, QUAI_TAN, HALLE, BORD_N, BORD_S, PORTES_ECLUSE, GRANDE_COUR,
        QUAI_MARCH, (354, 483, 3, 28)]
OUVERTURES = [PORCHE_BAINS, HALLE, PORTES_ECLUSE]
PONTS = [(343, 424, 14, 30), (260, 417.5, 16, 5), PORTES_ECLUSE, BORD_N, BORD_S]
EXCLUS = [(260, 280, 10, 234), (510, 280, 4, 234), (260, 510.5, 254, 4), (260, 424, 15, 90), (366, 323, 4, 29),
          (260, 280, 116, 36), (270, 280, 6, 137), (376, 280, 136, 2.4), (376, 282, 134, 0.5)]
COURS_OUVERTES = {'q-bains'}
REPERES_OUVERTS = {'halle-poisson'}
MURS_PLEINS = []
MURS = {'talus': (276, 313, 90, 4), 'rampe-o': (366, 317, 4, 35), 'rampe-e': (366, 317, 4, 35)}
TEINTES = [('#D9C3A0', 'bord à quai', BORD_N), ('#D9C3A0', 'bord sud', BORD_S), ('#CDBB98', 'quai de chargement', CHARG_RUE), ('#E9DDBF', 'cour', COUR_BAINS_N),
           ('#E9DDBF', 'cour de l’école', COUR_ECOLE), ('#CFE0C9', 'porche', PORCHE_BAINS), ('#D8C9A8', 'chantier des portes', CALE),
           ('#D8D0C2', 'venelle du Tan', VENELLE_TAN), ('#D8D0C2', 'quai', QUAI_TAN), ('#D9CCAF', 'quai des marchandises', QUAI_MARCH),
           ('#D9CCAF', 'cour des marchandises', GRANDE_COUR), ('#A08A6A', 'passerelle des portes', PORTES_ECLUSE),
           ('#E2D6B4', 'terrain de boules, piste du bal', (411, 380, 26, 15))]
VOLUMES = [('#5F87A3', 'sas allongé à 28 m', (452, 435, 28, 10)), ('#B7A58C', 'bajoyer nord', (452, 431, 28, 4)), ('#B7A58C', 'bajoyer sud', (452, 445, 28, 4)), ('#4A3626', 'portes amont', (451.4, 435, 1.2, 10)), ('#4A3626', 'portes aval', (479.4, 435, 1.2, 10)), ('#C9A98A', 'pont ouvert, rangé', (351, 446, 22, 10)), ('#B7A58C', 'rampe du pont du Port', (366, 323, 4, 29)), ('#D8C9A8', 'arche basse', (366, 317, 4, 6)), ('#8DB0C4', 'toit de la halle ouverte', (316, 463, 30, 18))]
FERMETURES = [
    ('palissade Belair', (510, 354), (510, 366), '#D9822B'), ('portail du charbonnage', (510, 317), (510, 327), '#7A4B2A'),
    ('barrière de l’octroi', (510, 412), (510, 424), '#7A4B2A'), ('grille de l’octroi', (510, 449), (510, 463), '#7A4B2A'),
    ('mur des Mariniers', (306, 510.5), (316, 510.5), '#7A4B2A'), ('mur des Tanneurs', (354, 511), (467, 511), '#7A4B2A'),
    ('grille du pont des Tramways', (275.5, 475), (275.5, 481), '#2F6E9E'), ('grille au pied de la rampe', (365.5, 352.5), (370.5, 352.5), '#2F6E9E'),
    ('grille du talus', (276, 316.5), (366, 316.5), '#2F6E9E')]
ENDROITS = [
    ('place', 'esplanade des péniches', (392, 366, 65, 46)), ('place', 'place de la Tête-de-Pont', (276, 463, 36, 23)),
    ('cour', 'cours de l’îlot des Bains', (288, 366, 61, 34)), ('cour', 'chantier des portes', CALE),
    ('rue-commercante', 'rue du Port', (361, 327, 14, 85)),
    ('berge', 'quai aux Ormes', (260, 412, 252, 19)), ('berge', 'quai des Tanneurs', (276, 449, 236, 19)), ('berge', 'pont tournant', (343, 424, 14, 30)),
    ('berge', 'passerelle des portes', PORTES_ECLUSE),
]
VIDES = [
    ('passerelle des portes', (450, 431, 3.5, 18), 'on traverse sur les vantaux de l’écluse, un mètre de planches et l’eau des deux côtés: rien à y poser, tout à y regarder'),
    ('chemin de halage du triporteur', (276, 416.8, 68, 2.4), 'la Tournée et les chevaux y passent: 2,4 m libres d’un bout à l’autre, bordés à 2 m par les bancs, les pêcheurs et les péniches'),
    ('volée du pont, rive nord', (344, 427, 16, 4), 'le pont pivote de 21 h 20 à 21 h 30: le bout du tablier balaie ce coin; la cabine et le garde-pont sont hors de l’arc'),
    ('volée du pont, rive sud', (355, 446, 19, 10), 'le tablier ouvert se range ici, le long du quai: ni banc, ni filet'),
    ('arche basse de la rue des Marchandises', (364, 317, 8, 6), 'on passe sous la rampe du tram, 2,4 m de haut: un passage, lu par sa plaque'),
]
NOMS_FACES = {
    ('q-imprimerie', 'n'): 'rue des Marchandises', ('q-imprimerie', 'e'): 'rue du Port, le long de la rampe', ('q-imprimerie', 's'): 'rue de l’Imprimerie',
    ('q-passementerie', 'n'): 'rue des Marchandises', ('q-passementerie', 'e'): 'rue de l’Écluse', ('q-passementerie', 's'): 'rue de l’Imprimerie',
    ('q-passementerie', 'o'): 'rue du Port', ('q-ecluse-n', 'n'): 'rue des Marchandises', ('q-ecluse-n', 'o'): 'rue de l’Écluse', ('q-ecluse-n', 's'): 'rue de l’Imprimerie',
    ('q-bains', 'n'): 'rue de l’Imprimerie', ('q-bains', 'e'): 'rue du Port', ('q-bains', 's'): 'quai aux Ormes', ('q-commissariat', 'o'): 'rue du Port',
    ('q-commissariat', 'e'): 'esplanade', ('q-commissariat', 's'): 'quai aux Ormes', ('q-commissariat', 'n'): 'rue de l’Imprimerie',
    ('q-ecluse', 'n'): 'rue de l’Imprimerie', ('q-ecluse', 'o'): 'rue de l’Écluse', ('q-ecluse', 's'): 'quai aux Ormes', ('q-entrepots-1', 's'): 'rue des Marchandises',
    ('q-entrepots-1', 'e'): 'cour des marchandises', ('q-entrepots-1', 'n'): 'quai de la voie des marchandises', ('q-entrepots-2', 's'): 'rue des Marchandises', ('q-entrepots-2', 'o'): 'cour des marchandises',
    ('q-tete-de-pont', 'n'): 'place de la Tête-de-Pont', ('q-tete-de-pont', 'e'): 'venelle du Tan', ('q-halle', 'o'): 'venelle du Tan', ('q-halle', 'e'): 'circuit des Tanneurs',
    ('q-tannerie', 'n'): 'quai des Tanneurs', ('q-tannerie', 'o'): 'circuit', ('q-tannerie', 's'): 'circuit', ('q-tannerie', 'e'): 'circuit',
    ('q-entrepots-3', 'n'): 'quai des Tanneurs', ('q-entrepots-3', 'o'): 'chantier des portes', ('talus', 's'): 'rue des Marchandises, voûtes sous le talus des voies',
}
LOTS = """
talus.s: -4, tonnelier, charbon*=Charbons du Port, -8, chiffonnier, -6, marechal, voilier, -8, remorques, cycles*, -6
q-imprimerie.n: P, papier=bobines de la Gazette, C, encre, reliure, P, cartonnier, caracteres, P, etiquettes, lithographe, P, serrurier, ferblantier
q-imprimerie.e: P, journaux*=le guichet de la Gazette, P, tabac*
q-imprimerie.s 276-322: P, cafe*=Café du Halage, typographe, P, epicerie*, tampons, cordonnier*=le cordonnier Lasnier
q-imprimerie.s 322-338.5: gazette, triporteurs
q-imprimerie.s 338.5-345.5: gazette!=Gazette des Quais et garage des triporteurs@5h-18h
q-imprimerie.s 345.5-361: C, P, gazette
q-passementerie.o: P, bouillon*, P, coiffeur
q-passementerie.n: P, cordier, savonnier, C, teinturier, P, boutons, caisses, P, plumes, tonnelier, P, balances, menuisier
q-passementerie.s 375-397.5: P, lingerie, fil, P, teinturier
q-passementerie.s 397.5-404.5: passementerie!=Atelier de passementerie@9h-17h
q-passementerie.s 404.5-457: galons, P, boulangerie*, laitier, C, lavoir, P, cafe*=Café des Métiers, bourrelier
q-passementerie.e: P, voilier, cordes, C
q-ecluse-n.o: P, charbon, forge, cordes
q-ecluse-n.n: C, grains, sucre, P, vins, huiles
q-ecluse-n.s: P, grains, cafe*=Buvette des Mariniers, C, garnis!=chambres des mariniers, P, epicerie*
q-bains.n 276-316: P, blanchisseuse, P, savons, lingerie, menuisier
q-bains.n 316-320: G=porche de la cour des Bains
q-bains.n 320-361: P, plombier, charbon, P, primeurs*, vins
q-bains.e: P, primeurs*, P, lingerie, mercerie, P, tabac*, friture
q-bains.s 276-287.5: P, bains
q-bains.s 287.5-294.5: bains!=Bains du Port@7h-20h
q-bains.s 294.5-306: bains, P
q-bains.s 306-313.5: ecole
q-bains.s 313.5-320.5: ecole!=école communale@8h-16h
q-bains.s 320.5-348.5: P, peche*=Au Bon Ferrage, philibert!=chez Philibert Moineau, cafe*=Café des Ormes, P, marine
q-bains.s 348.5-355.5: friterie*=Friterie du Pont-Tournant@11h30-21h
q-bains.s 355.5-361: friterie
q-commissariat.o 366-386: P, pharmacie*, P, ecrivain
q-commissariat.o 386-394: commissariat!=commissariat des Quais
q-commissariat.o 394-412: P, horlogerie, P, tailleur
q-commissariat.e: P, limonade*, P, jouets*, P, loterie, P, cafe*=Café de l’Esplanade, P, gaufres*
q-commissariat.s: P, marine, tabac*
q-commissariat.n: P, vins, barbier
q-ecluse.n: P, cordier, P, huiles, C, sel, P, toiles, rames
q-ecluse.o: P, cafe*=Au Sas, P, accastillage*, C, forge, P, voilier
q-ecluse.s 467-469.5: -2.5
q-ecluse.s 469.5-476.5: ecluse!=maison de l’éclusier
q-ecluse.s 476.5-512: C, grains, P, vins, P, octroi=bureau de l’octroi, -2
q-entrepots-1.s: C, entrepot, C, entrepot, P, transports, C, entrepot, C, laines, P, entrepot, C, epices
q-entrepots-1.n: C, quai, C, quai, C, quai, C, quai, C, quai, C, quai, C, quai
q-entrepots-1.e: C, douane, -13
q-entrepots-2.o: C, pesage, -13
q-entrepots-2.s: C, entrepot, P, vins, C, entrepot, P, charbon
q-tete-de-pont.n: P, cafe*=Café du Dernier Pont, P, bourrelier, boulangerie*
q-tete-de-pont.e: P, vannier, P, sabotier, tonnelier
q-halle.o: P, saleur, P, glace, mareyeur
q-halle.e: P, cycles*=Au Pignon Fixe, P, sellier, vins
q-tannerie.n: P, corroyeur, P, gantier, sellier, C, tannerie, tannerie, P, malles, courroies, P, tannerie, pinceaux
q-tannerie.o: P, malles, soufflets, C, colle
q-tannerie.s: P, sechoir, C, sechoir, ecorce, P, colle, sechoir, C, tannerie, P, ecorce, crin
q-tannerie.e: P, gradins, C, chronos, crin
q-entrepots-3.n: C, filets, P, sel, P, barques, C, toiles
q-entrepots-3.o: P, charpente, C, goudron, P, avirons, C, cordier, ferrures
"""
POSES = """
# --- Quai aux Ormes: façades, halage, bord à quai ---
tilleul de=282,428.2 a=450,428.2 pas=12 sauf=341:359;365:375 | les ormes du quai, tous les 12 m (plan, M1), au bord de l'eau: ils ombragent les péniches sans cacher les façades
bitte-d-amarrage de=287,429.9 a=443,429.9 pas=12 sauf=340:360 | une bitte entre deux ormes
candelabre de=284,424.4 a=500,424.4 pas=24 sauf=340:375 | un candélabre tous les deux ormes, à la bordure
peniche 298,434 >s | « La Prise d'eau »: péniche de charbon des Bains, amarrée devant leur chaufferie
peniche 325,434 >s | « La Belle Escale »: péniche habitée, premiers abonnés de la Tournée
peniche 390,434 >s | « La Sans-Suite », la péniche de Clémence Aubier, voisine de celle d'Éloi (HF/04): on la voit du commissariat
peniche 432,434 >s | la « Marguerite » d'Éloi, au plus près de son écluse
peniche 496,434 >s | péniche qui attend la bassinée, en aval du sas
passerelle-de-peniche 326,430.5 391,430.5 433,430.5 | planche et sonnette: on hèle les gens du bord
file-d-attente 279,414.4 h=17h-20h | la file des Bains à la sortie du travail
ardoise-de-boutique 286.2,414.2 | tarifs des Bains: douche 0,80, bain 1,50
fenetre-qui-parle 283,412.7 | la vapeur sort des fenêtres hautes, on y chante faux
banc-de-ville 294,424.3 318,424.3 | bancs du halage, face à l'eau
pecheur 283,430 | premier pêcheur, à la prise d'eau: l'eau y est la plus claire
coin-de-peche 285,428.8 363.6,430.3 | coins de pêche: prise d'eau et pont tournant (HF/08)
cheval-de-halage 312,425.4 h=7h-18h | le cheval de halage à son anneau
enfants-au-jeu 318.5,414.4 h=11h-17h | la récréation déborde sur le quai (repère du halage)
panneau-d-affichage 309.8,414.2 | tableau d'honneur de l'école, où Isma n'est pas
filets-a-secher 334.5,427 | filets et lignes de « Au Bon Ferrage »
ardoise-de-boutique 328.2,413 | la prise du jour et son poids
terrasse-de-cafe 334.3,414.6 338.6,414.6 h=7h-22h | terrasse du Café des Ormes, au soleil
figure 331,425.2 h=6h-20h | la batelière de « La Belle Escale » et son linge
corde-a-linge 321,427.2 | son linge, entre deux ormes
sol-qui-scintille 289.5,427.2 | point de chute au pied d'un orme
kiosque-de-rue 341.7,426.8 h=5h-22h | la cabine du garde-pont: horaires d'ouverture, 21 h 20
figure 341.6,429.4 h=5h-22h | le garde-pont, qui connaît les tirants d'eau
sujet-de-photo 344.6,421.5 | carte postale « Canal du pont tournant, soir »
file-d-attente 355,414.6 h=11h30-14h | la file de la friterie: elle dit l'heure de midi
terrasse-de-cafe 346.6,414.8 358.8,414.6 h=11h30-21h | tables hautes de Thuy
figure 361.5,414.4 h=10h-21h | le commis épluche sur une caisse
animal 343.4,414.8 | la mouette qui attend une frite
abri-de-tram 371.2,414 | l'abri de l'arrêt « Port », dos au commissariat
poteau-indicateur 371,411.3 | l'horaire de la Ceinture (sens unique)
file-d-attente 371,419 h=6h-23h | la file de la rame
tram-garde 368,413 h=6h-23h | la Ceinture à l'arrêt, une rame toutes les 12 minutes de jeu
histoire 371.3,422 | filature: l'homme au grand sac monte ici à 21 h 58
banc-de-ville 377,424.3 385,424.3 402,424.3 414,424.3 | bancs face aux péniches
colonne-d-affiches 380.5,414 | affiche du Bal des quais et programme de l'esplanade
ardoise-de-boutique 391,413 | tabac: timbres, carnets de tickets
figure 390,426 h=8h-19h | le vendeur de vivier, qui fournit Thuy
fut-et-cordages 384,428.4 407.5,428.4 419,428.4 441.5,428.4 | fûts, ancres, cordages lovés au bord
pecheur 405.4,430 413,430 | pêcheurs de la Société
coin-de-peche 409.4,430.3 416.6,430.3 | deux coins au milieu du quai
kiosque-de-rue 408,414.6 h=9h-22h | le marchand de gaufres, à l'entrée de l'esplanade
sol-qui-scintille 395,421 443,421.5 | points de chute
animal 429,429.6 | Pirate, le chat gaucher d'Éloi
histoire 437,429.8 | fouille « ce qui brille sous la Marguerite » (la-cache), l-aube (poste du quai)
sujet-de-photo 426.4,430.2 | carte postale « Péniche Marguerite, aube »
cabane-de-jardin 446,426.6 | la cabane de la Société des pêcheurs
panneau-d-affichage 448.4,428 | records et tailles minimales
banc-de-ville 438,424.3 | le banc de la Société
musicien 398,414.4 h=14h-21h | l'orgue de Barbarie, entre l'arrêt et l'esplanade
travail-en-cours 416,414.4 h=8h-17h | le calfat répare une barque sur le quai
figure 447,415 h=8h-18h | la marchande de coquillages
cagettes 449,415 h=8h-18h | ses bourriches
# --- Écluse, quai aval, octroi ---
cabestan 455,429 479,429 | les deux cabestans des portes
figure 465,428.3 h=7h-19h | Éloi Baratier, à son écluse
banc-de-ville 461.5,425.2 | on regarde l'eau monter: 4 minutes
coin-de-peche 449.2,429.8 | l'amont de l'écluse: tanche, brochet
fil-de-lampions 452,428.7 464,428.7 | on les accroche de la péniche à la tour de l'écluse (Bal des quais)
tour-de-l-ecluse 466.4,414.6 | tourelle de guet de la maison de l'éclusier: feu rouge, feu vert
reclame-peinte 479.5,412.8 | cote des crues gravée au mur, 1888 en haut
grue-de-quai 484,427.5 | grue à bras: on décharge les grains
fut-et-cordages 481.6,428.5 488.8,428.5 | charges en attente
travail-en-cours 481.5,415 h=7h-17h | deux dockers et leurs sacs
charrette-a-bras 491,415.5 h=7h-17h | la charrette des grains
animal 500,427 | le chien de l'octroi
figure 506,419.5 | le préposé de l'octroi, qui fait ouvrir les paniers
banc-de-ville 497.5,425 | banc de l'octroi
panneau-d-affichage 501.8,414 | le tarif de l'octroi: « beurre, œufs, accordéons »
barriere 508.4,418 | la barrière, levée le matin
sol-qui-scintille 487,421 | point de chute
# --- Pont tournant et rive sud ---
panneau-d-affichage 374.8,457.6 | « Dégagez le quai de 21 h 20 à 21 h 30 »: la volée se range ici
fut-et-cordages 356.4,462.4 | chaînes et cales de la volée
banc 343.6,398.6 | banc du fond de la cour de l'école
passant-pose 473,420.6 | un mousse qui lit les feux de la tourelle
panneau-d-affichage 346.2,433 | plaque du mécanisme: « Tourné à la main de 1896 à 1931 »
figure 353.8,436.4 h=7h-22h | une accoudée qui attend une péniche précise
candelabre 346.2,438.6 353.8,441.4 | les deux lampes du pivot, fixées au tablier
roue-de-manoeuvre 353.8,444.6 | la roue de manœuvre de secours: on la tourne à deux, et rien ne bouge
pecheur 346.2,442.4 | le pêcheur du pont, contre le règlement
sol-qui-scintille 346.4,447.4 | point de chute entre deux planches
grille-du-tram 346.4,426.3 | avis: « pont tournant, on ne court pas »
figure 353.5,451.6 h=7h-20h | la vendeuse de billets de loterie, au bout du pont
enfants-au-jeu 346.3,451.3 h=16h-20h | on crache dans l'eau et on compte
etal-de-marche 320,467 326,467 336,467 342,467 h=6h-13h | la criée: quatre étals sous la halle ouverte
etal-de-marche 320,475 329,475 338,475 h=6h-13h | second rang, coquillages et friture
balance-publique 331,471.2 | la balance de la halle: on y pèse les prises
figure 331,467.8 h=6h-13h | le poissonnier, qui achète les prises des joueurs
commerce 331,464.4 h=6h-13h | on lui vend son poisson (HF/08)
cagettes 317.5,471 344.5,471 | bourriches et glace pilée
animal 340.5,479 | le chat de la halle
travail-en-cours 325,479 h=13h-20h | l'après-midi, on ravaude les filets sous la halle vide
table-de-jeu 334,479 h=13h-22h | la table des vieux mariniers
filets-a-secher 303,451 321,451 | filets au bord de l'eau
pecheur 314.5,450.6 376,450.6 398,450.6 432,450.6 | pêcheurs de la rive sud, au soleil
coin-de-peche 317.5,450.4 379,450.4 435,450.4 | coins de la rive sud
banc-de-ville 309,452 331,452 377.6,452 391,452 407,452 423,452 441,452 | bancs du quai des Tanneurs, face aux ormes d'en face
candelabre de=292,453.4 a=508,453.4 pas=24 sauf=338:360 | lumière du quai des Tanneurs
fut-et-cordages 294.5,450.8 327,450.8 382,450.8 447,450.8 | fûts et cordages
histoire 340,451.6 | l-aube: le poste du pont
colonne-d-affiches 359.8,456.4 | au bout du pont
sol-qui-scintille 355.8,460.8 386,459.5 420,459 | points de chute
triporteur 366,465.5 367.8,465.5 369.6,465.5 | l'équipe de Clovis à l'entraînement
panneau-d-affichage 371.7,465.6 | records du circuit des Tanneurs
file-d-attente 375,464.6 h=15h-18h | les parieurs du samedi
cagettes 384,466.8 398.5,466.8 | peaux et écorces livrées
travail-en-cours 391,465 h=8h-17h | le corroyeur bat le cuir dehors
mannequin 396.6,466.9 | un harnais neuf sur son tréteau
figure 404,465.2 h=8h-18h | la coupeuse de gants, qui a connu la Gantière
banc 411.5,466.9 429,466.9 | bancs contre la tannerie
terrasse-de-cafe 418.2,465.5 h=11h-22h | la gargote de la tannerie
reclame-peinte 424,467.4 438.5,467.4 | « Cuirs et courroies », peinte sur trois étages
charrette-a-bras 434.5,465 h=6h-18h | écorce de chêne
animal 443.5,465.5 | l'âne du meunier d'écorce
figure 472,461 h=8h-18h | l'avironnier
fut-et-cordages 478,461.6 493,461.6 | sel et toiles
travail-en-cours 485.5,460.5 h=8h-18h | on gréé une barque
fenetre-qui-parle 500.5,462.3 | un accordéon dans l'entrepôt
banc 505,460.5 | banc du bout du quai
enfants-au-jeu 498,456.5 h=16h-20h | ils pêchent des boutons
pecheur 466.5,450.6 500,450.6 | en aval, contre l'écluse
coin-de-peche 469.4,450.4 | sandre de nuit, sous la lanterne de l'écluse
cabestan 456.5,451 | le cabestan sud
panneau-d-affichage 459,452 | règlement de la passerelle des portes: ouverte de 7 h à 19 h
# --- Place de la Tête-de-Pont ---
fontaine-de-ville 301,478.5 | la borne de la place, à l'écart de la courbe du tram
tilleul 304.5,474 308.5,481.5 | deux arbres du côté mort de la courbe
banc-de-ville 306,471.4 304.3,483.2 | on regarde les rames prendre la courbe
grille-du-tram 281.6,470.8 | grille du pont des Tramways, avis 14 bis
terrasse-de-cafe 280.5,484.2 288,483.8 h=6h-22h | terrasse du Café du Dernier Pont
ardoise-de-boutique 284.4,485.2 | son plat du jour
colonne-d-affiches 309.5,466 | entre la halle et la place
figure 296.5,484 h=6h-22h | l'aiguilleur retraité: il note les retards
poste-a-pigeons 306.5,477.7 | ils connaissent l'horaire
etal-de-marche 280,466 284.5,465.5 h=7h-13h | cordages et légumes, au bord de la Mirande
cagettes 280,470 | cageots de la rive
pecheur 278,463.5 | au confluent: le silure
coin-de-peche 281,462.8 | confluent de la Mirande et du canal
statue-de-pierre 295,476.6 | la Batelière de pierre, une main sur sa gaffe
enfants-au-jeu 300.6,474.4 h=16h-20h | marelle dans l'angle du tram, derrière sa bordure
candelabre 291,484.8 311,472 | lumière de la place
travail-en-cours 291.6,480.9 h=8h-18h | le sabotier au travail
sol-qui-scintille 285,480.6 | point de chute
tram-garde 293,467 h=6h-23h | la courbe de 20 m: la rame crisse
presentoir-a-journaux 299.9,484.8 | la Gazette et les cartes
# --- Venelle du Tan ---
travail-en-cours 312,492 h=8h-18h | le vannier, dehors
tonneau 307.2,503 314.8,507.4 | tonneaux de saumure
animal 310,498 | un chat, forcément
corde-a-linge 311,500.8 | linge des mariniers, d'un mur à l'autre
figure 308.5,489.4 h=6h-13h | le mareyeur et sa brouette
pompe 311.6,506.3 | la pompe de la venelle
reclame-peinte 311,509.6 | le mur des Mariniers: noms et années de crue
banc 307.4,494.6 >e | banc du sabotier
sol-qui-scintille 313.3,504 | point de chute
lanterne-de-quai 306.8,498.5 315.2,488.5 | lanternes de la venelle
# --- Circuit des Tanneurs ---
bottes-de-paille 358.3,506 361.3,509.5 453.5,509.5 450.4,500.5 | bottes de paille aux deux virages de la course
panneau-d-affichage 356.2,484 | la ligne de départ, et l'heure: samedi 16 h
fil-de-lampions 360,476 360,496 452,476 452,492 | fanions tendus sur la ruelle
cagettes 361.8,482 | cuirs roulés
velo 355.6,487.2 355.6,491.6 | vélos à vendre
figure 356.8,494.5 h=9h-18h | le mécanicien d'« Au Pignon Fixe »
travail-en-cours 361.6,498.6 h=8h-17h | on fait bouillir la colle: on s'écarte
animal 356.4,503.5 | le chien qui poursuit les triporteurs
corde-a-linge 372,505 390,505 | peaux qui sèchent devant les séchoirs
figure 381,506.3 h=8h-17h | l'ouvrière des séchoirs, une réplique sur l'odeur
banc 398.5,509.9 421,509.9 | bancs du mur sud
reclame-peinte 407.5,510.3 435,510.3 | fresque des porteurs: « Ne lancez pas au chien »
cagettes 404.5,504.3 428.5,504.3 | écorces en sacs
gradins-de-course 442,509.3 | trois gradins de planches, au dernier virage
sol-qui-scintille 414,507 | point de chute
charrette-a-bras 411.5,504.9 h=7h-17h | tan épuisé, à brûler
fenetre-qui-parle 418.8,503.7 | on chante au crin
figure 450.5,486 h=14h-18h | la chronométreuse, sifflet au cou
caisse 448.6,480 | caisses qui servent de sièges
enfants-au-jeu 452,471 h=16h-19h | course de cerceaux
jeu-de-rue 385,508 | palets du mur sud
candelabre 357.4,499.5 372.5,509.6 414.5,509.6 449,506.6 | lumière du circuit
# --- Chantier des portes ---
cheminee-d-usine 400,485 | la cheminée de la tannerie, 28 m, dans sa cour: le repère vertical des Quais, avec son ombre sur le canal; éteinte, une cigogne y niche
portes-de-rechange 461.5,469 461.5,474.5 | les portes de rechange de l'écluse: on ne ferme pas un canal pour une planche
travail-en-cours 458.5,479 h=8h-18h | le charpentier de marine et son herminette
barque 463,484.5 | une barque retournée sur tréteaux, à goudronner
brasero 459,487.5 | le brasero du goudron
animal 465.4,480.3 | le chien du charpentier
banc 457,491.8 >e | banc de sciage, on s'y assoit
etabli 463.6,493.5 | l'établi dehors, sous l'auvent
fut-et-cordages 458.2,497.5 465.5,489.8 | goudron, étoupe
pompe 465.4,499 | la pompe du chantier
reclame-peinte 461,508.6 | plan de l'écluse peint au mur
figure 460.5,502.5 h=8h-18h | l'apprentie, qui parle aux planches
caisse-a-chiner 457.4,504.5 | clous forgés et poulies à fouiller
tas-de-bois 464.7,505.7 | chêne qui sèche deux ans
sol-qui-scintille 463,499.7 | copeaux et pointes
lanterne-de-quai 456,482 466.4,502 | lanternes du chantier
# --- Rue du Port et rampe ---
banc 365.2,390 365.2,404 >o | bancs contre la voie, dos au tram
file-d-attente 364,394.5 h=8h-9h | les plaignants du matin devant le commissariat d'en face
cagettes 361.9,374.2 361.9,369.8 h=7h-20h | primeurs et oignons
caisse-a-chiner 362,386 | fripes de la lingerie
presentoir-a-journaux 362.1,402.6 | le tabac: Gazette du matin
figure 363.5,381.6 h=8h-20h | la concierge de Prudence et de Nanou
reclame-peinte 361.7,390.6 | sonnettes de l'immeuble: « Lagrange, 3e; Quinton, 4e »
ardoise-de-boutique 362,367.6 h=7h-20h | le besoin du jour des primeurs
lanterne-de-porte 374.2,387.2 374.2,392.8 | lanternes bleues du commissariat, allumées la nuit
histoire 372.4,390.6 h=8h-20h | interrogatoire, plaintes, colonel, le-carnet
figure 372.6,395.6 | le brigadier de garde
fenetre-qui-parle 374.3,384.7 | Colonel, le perroquet, à la fenêtre du poste
colonne-d-affiches 372.3,400.5 | avis de recherche et objets repêchés
banc 372.8,404.6 >o | banc des convoqués
vitrine-a-regarder 374.3,370.2 | les bocaux de la pharmacie
figure 372.8,376.5 h=9h-18h | l'écrivain public
sol-qui-scintille 372,381.5 363,407.8 | points de chute
candelabre 372.6,408.6 363.8,370 372.6,366.8 363.8,333.5 374.2,344.4 | rue et pied de la rampe
file-d-attente 362.2,341.5 h=5h-8h | les porteurs au guichet de la Gazette
presentoir-a-journaux 362.1,338 | la Gazette du jour, encre fraîche
animal 363,350.6 | le chat de l'imprimerie, noir de plomb
figure 363.3,330.4 h=5h-12h | la plieuse de journaux
banc 365,344.3 >o | banc contre le mur de la rampe
reclame-peinte 365.7,336 370.3,336 370.3,347 | affiches de la Compagnie sur les murs de la rampe, avis 14 bis
terrasse-de-cafe 373.2,336.6 h=11h-21h | une table du bouillon, au soleil
file-d-attente 373,341.8 h=12h-14h | la file du bouillon
figure 373.2,350.4 h=9h-19h | la coiffeuse sur le pas de sa porte
enfants-au-jeu 372.6,331 h=16h-20h | on fait rouler des billes le long de la rampe
sol-qui-scintille 364.4,326 | point de chute à l'arche basse
fontaine-de-ville 374,363.6 | la borne du croisement
# --- Rue de l'Imprimerie ---
triporteur 326.5,355.6 328.4,355.6 330.3,355.6 332.2,355.6 | les triporteurs rangés devant leur garage
histoire 342,357.4 h=5h-18h | tournee, trois-guichets, l-imprimerie, la-une, la-presse
figure 337,356 h=5h-12h | Clovis Delbecque, casquette de travers
travail-en-cours 349.6,356 h=5h-12h | on charge les ballots de journaux
cagettes 354.2,355.3 | invendus de la veille
terrasse-de-cafe 279,356.4 285.6,356.8 h=6h-21h | terrasse du Café du Halage
ardoise-de-boutique 284,355 | son plat
banc-de-ville 292.8,357 308.3,357 | bancs au soleil
caisse-de-legumes 299.2,355 302.8,355 h=7h-20h | l'épicerie déborde
figure 318.8,356.4 h=8h-19h | Lasnier, le cordonnier: on lui rend une chaussure gauche
presentoir-a-journaux 288.6,355.1 | caractères de plomb en casse, à regarder
sol-qui-scintille 296.5,361.2 334.5,362 | points de chute
caisse 287,365 305.5,365 | caisses de savons
corde-a-linge 280.6,364.6 | draps de la blanchisseuse
colonne-d-affiches 312.4,364.4 | à l'entrée de la cour des Bains
ardoise-de-boutique 324,365.1 | charbon livré, prix du jour
cagettes 349.4,365.1 h=7h-20h | légumes, côté caché
tonneau 356.6,365.1 | le marchand de vin sort un tonneau
charrette-a-bras 330.5,364.3 h=6h-12h | boulets pour la chaudière
candelabre 290.6,363.6 316.2,356.3 341,363.8 | rue de l'Imprimerie, ouest
passementiere 398,356 h=9h-17h | la passementière: elle ne livre que contre les deux moitiés du bon
histoire 401,357.2 h=9h-17h | étape fournisseurs, avant 17 h
echeveaux 393.5,355.4 406.6,355.4 | écheveaux qui sèchent sur perches: rouges, ors, verts
banc 387,356.2 | on attend son ruban
travail-en-cours 381,356.3 h=8h-18h | le teinturier et ses cuves fumantes
caisse-a-chiner 410.4,355.4 h=9h-17h | chutes de galons au poids
file-d-attente 415,356 h=7h-10h | la file du pain
cagettes 423,355.3 h=6h-12h | bidons du laitier
terrasse-de-cafe 444.2,356.4 447,356.4 h=6h-21h | terrasse du Café des Métiers
corde-a-linge 435,356 | le lavoir étend dehors
figure 432,357 h=7h-18h | trois laveuses, trois versions de la même histoire
animal 453,356.6 h=7h-19h | le cheval du bourrelier
colonne-d-affiches 384,363.8 | au coin de l'esplanade
sol-qui-scintille 427.6,361.5 | point de chute
candelabre 390,356.1 412.8,356.4 439.4,356.1 | rue de l'Imprimerie, milieu
ardoise-de-boutique 376.4,365 | le barbier
charrette-a-bras 471,357 h=6h-17h | grains
terrasse-de-cafe 480.2,356.4 486.2,356.6 h=6h-22h | Buvette des Mariniers
banc 494.4,356.4 | banc des chambres garnies
figure 498.4,356.4 h=16h-24h | un marinier à terre qui cherche ses jambes
caisse-de-legumes 505.4,355 h=7h-20h | l'épicerie du bout de la rue
reclame-peinte 508.8,360 | palissade Belair: « Ici, bientôt: des quais sans eau »
sol-qui-scintille 489,361.5 | point de chute
fut-et-cordages 473.5,365 480,365 499.3,365 | cordages, huiles, toiles, côté caché
travail-en-cours 504,364.3 h=8h-18h | le tailleur de rames
enfants-au-jeu 488.5,364 h=16h-19h | glissade sur les sacs de sel
candelabre 470,364 494,363.8 | rue de l'Imprimerie, est
fontaine-de-ville 464,363 | borne du croisement de l'Écluse
# --- Rue de l'Écluse ---
travail-en-cours 465.2,350.4 h=7h-18h | le forgeron du coin ferre un cheval de halage
animal 463.4,344.6 | le cheval attend son fer
fut-et-cordages 458.2,338 458.2,344 | le voilier et les cordes, côté caché
banc 465.8,335.5 >o | banc du charbonnier
sol-qui-scintille 461,332 | point de chute
figure 459.6,349.6 h=8h-18h | la voilière, aiguille entre les dents
terrasse-de-cafe 465,370 465,375.2 h=7h-22h | terrasse d'« Au Sas »
ardoise-de-boutique 466.3,367.4 | son plat
presentoir-a-journaux 466.1,386.6 | poulies, manilles, cartes du canal
figure 464.6,391.6 h=8h-18h | la maréchale-ferrante de l'accastillage
travail-en-cours 465,399.4 h=8h-18h | on tend une voile dans la rue
banc 465.8,406.8 >o | banc à l'angle de l'écluse
colonne-d-affiches 459,407.5 | horaires des bassinées
sol-qui-scintille 460,395 | point de chute
candelabre 459.4,372 459.4,388 465.6,330 459.4,354.2 | rue de l'Écluse
# --- Rue des Marchandises ---
tonneau 281.5,318 288.5,318 | tonneaux à cercler
travail-en-cours 285,319.4 h=8h-18h | le tonnelier cercle au feu
charrette-a-bras 292.4,319 h=6h-15h | charbon à livrer
animal 313.6,319 | le cheval du maréchal
figure 310.6,319.4 h=8h-18h | le chiffonnier, roi des Marchandises
caisse-a-chiner 306.4,318.2 | son tas trié: boutons, clés, ressorts
banc 325,317.9 | banc de pierre sous les voûtes
velo 350.5,318 353,318 | vélos à louer
reclame-peinte 299.5,317.5 332.5,317.5 359.8,317.5 | réclames peintes sur le mur du talus
sol-qui-scintille 321,322.5 344,322.5 | points de chute
cagettes 280.4,325.9 297.6,325.8 315,325.8 | rames de papier, encres, cartons, côté caché
travail-en-cours 303.6,324.4 h=5h-14h | on roule les bobines jusqu'à la Gazette
figure 336.4,324.6 h=8h-18h | la compositrice prend l'air, mains noires
lanterne-de-quai 284,325.6 308,325.8 331,325.8 354.6,325.6 | lanternes sous corniche
tonneau 340.4,325.8 | encre lithographique
animal 346.6,325 | un chat gris papier
reclame-peinte 372.4,319.6 | plaque de l'arche basse: « 2,40 m. Baissez la voix »
charrette-a-bras 383.6,320 424,320 h=6h-17h | on charge aux portes des entrepôts
travail-en-cours 391.4,316 h=6h-17h | deux portefaix et un treuil de façade
banc 404.6,315.4 | banc des charretiers
figure 409,316.4 h=8h-18h | la commise aux écritures, crayon sur l'oreille
caisse-a-chiner 418.4,315.4 | rebuts de caisses: étiquettes de pays lointains
animal 432,316.4 | un cheval de trait et son picotin
fenetre-qui-parle 440.6,314.8 | des machines à calculer, par la fenêtre
cagettes 397.6,315.2 445.4,315.2 452.6,315.2 | ballots, épices qui sentent jusqu'au pont
sol-qui-scintille 400,322 436.4,322 | points de chute
cagettes 381.6,325.9 402.4,325.8 429,325.8 448.6,325.8 | cordes, savons, boutons, balances, côté caché
travail-en-cours 388,324.6 h=8h-18h | le savonnier découpe ses pains
figure 419,324.6 h=8h-18h | l'emballeuse
banc 412.6,325.9 | banc du teinturier
lanterne-de-quai 377.4,325.8 398.5,325.8 423.6,325.8 442.4,325.8 | lanternes sous corniche
reclame-peinte 435.6,326.4 | « Balances Aplomb: justes à peu près »
charrette-a-bras 474,320 h=6h-17h | vins
figure 481.4,316.4 h=8h-18h | le caviste goûte
animal 488,316.6 | la mule du charbon
cagettes 498,315.4 482,325.8 | sucres, vins
banc 493,315.6 491.4,325.9 | bancs de rive
travail-en-cours 503.6,318 h=6h-17h | on ensache le charbon
sol-qui-scintille 487,322 | point de chute
reclame-peinte 508.8,322 | portail du charbonnage: « Entrée des noirs de suie »
lanterne-de-quai 473.8,325.8 498,325.8 | lanternes
# --- Cour des marchandises ---
grue-de-quai 462,298 | la grue de la cour, face à la voie
wagon-de-marchandises 398,280 420,280 448,280 484,280 | wagons à quai sur la voie des marchandises: on les lit, on n'y monte pas
balance-publique 458.4,308.5 | la bascule du pesage
figure 465.6,307 h=6h-17h | le peseur juré
panneau-d-affichage 458.2,304.2 | arrivages du jour: provenance, poids, retards
fut-et-cordages 465.4,293.5 458.4,293 | charges en transit
travail-en-cours 462,303.6 h=6h-17h | on élingue un piano
banc 465.6,312.6 | banc de la cour
animal 459,297.6 | le chien de la cour
cagettes 381,287 403,287 426,287 445,287 474,287 496,287 | caisses sur le quai de chargement
travail-en-cours 391,285.4 h=6h-17h | on roule des fûts vers un wagon
figure 412,285.6 h=6h-17h | le chef de cour, sifflet
travail-en-cours 435,285.4 h=6h-17h | on dételle un wagon
banc 418.5,287 454,287 489,287 | bancs du quai de chargement
animal 440.5,286.6 | un pigeonnier de wagon: les voyageurs clandestins
figure 480,285.6 h=6h-17h | la garde-barrière de la cour
caisse-a-chiner 407.5,287 502.4,287 | caisses éventrées, vendues au rabais
sol-qui-scintille 386.5,284 430,284 466,287 | entre deux wagons, ce qui tombe
lanterne-de-quai 384,287.4 416,287.4 439,287.4 457,289.5 492.4,287.4 | lanternes du quai
travail-en-cours 498,284.6 h=6h-17h | un cantonnier graisse le heurtoir
# --- Cours des Bains et de l'école ---
reclame-peinte 316.6,372 319.4,374.6 | règlement des Bains; dessins d'écoliers
corde-a-linge 299.4,379 | les serviettes des Bains
tas-de-bois 305.4,383 | bois de la chaudière
travail-en-cours 306.6,380.4 h=5h-20h | le chauffeur et sa pelle, à la porte de la chaufferie
pompe 326.6,383 | pompe de la cour
animal 291.4,379.2 | le chat le plus propre de la ville
banc 310.4,379.2 331.6,379.2 | bancs au nord de la cour, au soleil
figure 297,379.2 h=7h-20h | la fille de la caisse, en pause
jeu-de-rue 322.6,381.6 | quilles de la cour
corde-a-linge 313,382.4 | linge des locataires
sol-qui-scintille 303.4,379.2 345,398.4 | savonnettes et billes perdues
tilleul 338.5,389 | l'arbre de la récréation
enfants-au-jeu 333,393 344,392.4 h=8h-17h | la récréation
banc 330,397.4 >e | banc du piquet
figure 342,385.6 h=8h-17h | l'institutrice, qui cherche Isma
panneau-d-affichage 347.6,388 | la carte de la Petite Ligne, dessinée par Isma
cloche-de-cour 334.6,384.6 | la cloche: on n'a pas le droit, on peut
lanterne-de-quai 306.6,378.8 327.4,378.8 | lanternes
# --- Esplanade des péniches (65 x 46 m) ---
estrade-de-bal 424,371.4 | l'estrade au nord, face au sud: la caméra voit l'orchestre, les danseurs ont l'eau devant eux
coin-de-musique 429.3,373 | on y joue à deux, bal ou pas
jeu-de-rue 415,384 415,388 415,392 | trois jeux de boules sur le sable qui sert de piste au Bal des quais: la piste n'est jamais nue
file-d-attente 419,386 h=10h-20h | joueurs de boules qui mesurent au mètre pliant
figure 420.6,391.5 h=10h-21h | l'arbitre, jamais d'accord
banc-de-ville 414,378.4 420.4,378.4 431,378.4 435,396.8 427,396.8 | bancs autour du sable
baraque-de-tir 399,378 >o | tir à la ficelle (14 h à 22 h), adossé au commissariat: on tire vers l'ouest, dos au public
figure 402.4,374.8 h=14h-22h | le forain et son arbalète à bouchon
file-d-attente 403,381.4 h=14h-22h | la file du tir
manege 445.5,377.6 | le petit manège, au nord-est, à l'opposé du tir
figure 439.4,376 h=10h-22h | la dame du manège, le pompon à la main
file-d-attente 440,381.4 h=10h-20h | parents qui attendent un tour de plus
balancoire 450.5,388.5 dimanche | balançoires-bateaux
roulotte 453.5,371 | la roulotte du forain, volets peints
animal 451,380.4 | la chèvre du forain
terrasse-de-cafe 396.5,399 396.5,403 400,401 400,405.2 h=8h-23h | terrasse du Café de l'Esplanade, à l'ombre l'après-midi
ardoise-de-boutique 394.4,396.6 | son plat
kiosque-de-rue 446,397 h=10h-22h | la limonadière
table-de-banquet 409,403 416,403 | longues tables où l'on mange sa friture: les tables du Bal
banc-de-table 409,404.6 416,404.6 409,401.4 416,401.4 | leurs bancs
figure 422.6,403.4 h=12h-22h | un buveur de limonade qui raconte la grande crue
fil-de-lampions 416,381.4 430,381.4 440,389 416,396.6 430,398.8 | lampions en étoile depuis le mât
mat-aux-lampions 432.6,390 | le mât du bal, au bord du sable
tilleul 394.5,372 455,383 455,395 455,407 440,409 428,409 404,410 | tilleuls sur le pourtour: le milieu reste au jeu
colonne-d-affiches 436,404.5 | le programme de la foire
enfants-au-jeu 440.6,394 h=11h-20h | ils rejouent le tir à la ficelle
sol-qui-scintille 406.5,392 436,384.6 449.4,404 | points de chute de la fête: jetons, rubans, sous
poste-a-pigeons 426.4,406.6 | sous les tables, les miettes
figure-vendeur 407.6,387.6 h=11h-22h | la marchande de nougat
figure-vendeur 443.6,402 h=11h-22h | le marchand de ballons
musicien 431,374.4 h=14h-22h | le violon de l'esplanade
banc-de-ville 449,399.6 447.4,407.6 >o | bancs de l'est, face au couchant
candelabre 405,370.8 435,370.4 408.6,398 438.6,399.2 452,391.8 | lumière de l'esplanade
panneau-d-affichage 411.4,408 | « Bal des quais, dimanche 14 de l'été »
stand-de-force 409.6,380.6 dimanche | le maillet et la cloche: « Prouvez-le »
caisse-a-chiner 393.8,389.4 | lots dépareillés du tir
table-de-jeu 452,401.4 h=10h-20h | la table de dames de l'est
# --- Passerelle et prise d'eau ---
banc-de-ville 278,425.4 | on arrive de la Gare: premier banc des Quais
panneau-d-affichage 279.8,422.6 | plan des Quais sous verre, au bout de la passerelle
figure 277.6,414.6 h=7h-19h | la dame aux canards
poste-a-pigeons 279,429.4 | canards de la prise d'eau (même brique que les pigeons)
reclame-peinte 271.5,418.4 | plaque de la passerelle: « Les chevaux à droite »
# --- Seconde passe: là où la mesure trouvait un creux (voir quais.md, section 7) ---
baraque-foraine 415.6,368.4 432.6,368.4 | confiserie et photographe, ouverts toute la semaine, de part et d'autre de l'estrade
baraque-foraine 408,368.4 439.6,368.4 446.6,368.6 dimanche | loterie, diseuse d'avenir, pêche aux canards: volets peints fermés en semaine, ouverts le dimanche et au Bal
passant-pose 411.6,370.8 h=10h-22h | la foraine de la loterie: « Un lot sur deux ! »
passant-pose 436,371 h=14h-22h | la diseuse: elle voit surtout des trams
file-d-attente 443.4,371.4 h=14h-22h | devant les canards
reclame-peinte 402.8,366.8 420,366.8 449.6,366.8 | toiles peintes au dos des baraques, tournées vers la rue de l'Imprimerie
passant-pose 424.6,376.4 h=14h-22h | un couple qui répète son pas
passant-pose 412.6,374.4 h=11h-21h | un enfant et sa pomme d'amour
kiosque-de-rue 431,384.6 h=11h-21h | le marchand de sirops, au bord du sable
passant-pose 436.4,388 h=11h-21h | un soldat en permission
table-de-jeu 423,399.4 h=10h-20h | les perdants des boules jouent aux cartes
passant-pose 430.4,401.6 h=11h-21h | la loueuse de boules
stand-des-anneaux 434.4,408.4 dimanche | jeu d'anneaux, face au quai
passant-pose 429.4,394.4 h=10h-20h | un pointeur qui vise depuis l'ouverture
poneys 452,384 dimanche | deux poneys autour d'un piquet
passant-pose 447,382.4 h=10h-19h | le garçon des poneys
figure-vendeur 415,410.4 h=10h-21h | coquillages à la douzaine
etal-de-marche 421.6,410.6 h=8h-20h | étal de friture à emporter, côté quai
tonneau 402.4,408.4 437.4,410.6 | tonneaux de cidre en perce
passant-pose 404.4,411 h=11h-21h | le limonadier du quai
sol-qui-scintille 420.4,407 440.4,411 397.4,383 | sous perdus de la fête
presentoir-a-journaux 441.4,406.4 | cartes postales de la fête
caisse-a-chiner 455,399.6 | jouets cassés de la foire, à réparer
passant-pose 455.4,391.6 h=9h-20h | la lavandière qui coupe par l'esplanade
cagettes 397,369 | sciure et toiles du tir
velo 455,403 | le vélo du brigadier
banc-de-ville 404,386.4 >o | face aux boules
fut-et-cordages 279,451.4 285,451.2 | amarres de la prise d'eau, rive sud
pecheur 289,450.6 | il pêche le confluent
coin-de-peche 291.6,450.4 | la rive du remous
banc-de-ville 298,452 | premier banc de la rive sud
passant-pose 306,455.6 h=7h-19h | le passeur sans barque
cagettes 291.4,461.6 313.6,461.8 | bourriches de la halle
animal 296,460.6 | trois oies de garde
sol-qui-scintille 303.4,456.6 | point de chute
panneau-d-affichage 313.6,455.4 | règlement de la criée
fut-et-cordages 300,428.4 | amarres de la péniche de charbon
travail-en-cours 288.4,425.6 h=6h-17h | on décharge le charbon à la brouette
passant-pose 300.6,414.4 h=8h-18h | une baigneuse aux cheveux mouillés
velo 304.4,413.4 | le vélo de l'institutrice
filets-a-secher 346,455.8 | filets de Thuy
animal 341.4,455.2 | un héron: il était là avant le pont
fut-et-cordages 361.6,427.4 366,428.4 | contrepoids et chaînes du pont
passant-pose 365.6,426.2 h=8h-20h | le ravaudeur de parapluies
filets-a-secher 374.6,428.4 | filets de la Société
animal 379.6,430 | un cormoran sur sa bitte
filets-a-secher 385.6,451 411.6,451 | filets au soleil
passant-pose 402.4,451.4 h=8h-19h | la ramendeuse
barque 415.4,455.6 | barque tirée au sec, à repeindre
animal 419.6,450.8 | la loutre du quai, qu'on ne voit qu'un instant
travail-en-cours 426.4,455.4 h=8h-18h | on brosse une coque
passant-pose 438.6,455.8 h=8h-18h | la marchande d'appâts
fut-et-cordages 453.4,460.6 | bois flotté
passant-pose 453,455.4 h=7h-19h | l'aide-éclusier de la rive sud
banc 454.6,465.6 | banc de l'entrée du chantier
filets-a-secher 473,451 489,451 | filets des mariniers
passant-pose 482,451.6 h=8h-19h | une guetteuse de péniches
banc-de-ville 486.4,453 494,453 | bancs de l'aval
animal 507,451.6 | l'oie de l'octroi
passant-pose 390.6,420.4 h=8h-19h | le facteur du quai
charrette-a-bras 404,425.8 h=6h-18h | bourriches du vivier
filets-a-secher 410.4,428.4 | nasses en tas
velo 424,414 | un vélo contre le tilleul
passant-pose 420,425 h=8h-19h | la lectrice de la Gazette
panneau-d-affichage 431,413.6 | l'esplanade: calendrier des fêtes
banc-de-ville 435.6,414.2 | banc du sud de l'esplanade
charrette-a-bras 440,413.8 h=8h-20h | la charrette du forain
passant-pose 426.6,419.4 h=16h-22h | deux amoureux qui comptent les lampions
animal 457,421.4 h=6h-20h | le cheval de relève du halage
passant-pose 459.4,415 h=8h-19h | la fille d'Au Sas
cagettes 498,414.4 | marchandises saisies par l'octroi
passant-pose 494,418.6 h=7h-19h | une paysanne et ses poules
banc 501.6,425.4 | banc des paniers ouverts
passant-pose 357.6,474.4 h=15h-18h | un supporter de Clovis
banc 364.2,471.6 >o | banc du premier virage
caisse-a-chiner 364.2,480.6 | chutes de cuir
reclame-peinte 363.9,489.8 | « Colle forte Tannerie: elle tient, elle sent »
banc 357.6,509.4 | banc du virage sud
sol-qui-scintille 368.4,507 374,466.4 | points de chute
passant-pose 389,464 h=8h-18h | le mégissier trempé
banc 380.4,466.8 | banc des apprentis
sol-qui-scintille 402.6,466.6 | point de chute
passant-pose 454,475 h=8h-18h | un livreur qui souffle
banc 449.4,471.4 >e | banc du virage nord
cagettes 449,489.6 449,496 | crin en balles
reclame-peinte 277.4,318.2 | « Tonneaux Barbe: ils fuient moins »
banc 277.6,325 | banc du bout ouest, face à la Mirande
sol-qui-scintille 287,322.6 | point de chute
passant-pose 291.6,324.2 h=6h-15h | le charretier et son carnet
banc 311,325.7 | banc des ouvrières de la reliure
passant-pose 279,361.6 h=8h-20h | un pêcheur qui rentre
banc 284.6,364.9 | banc des Bains, côté rue
pompe 277.6,358.8 | la pompe du bout de la rue
banc 353,364.9 | banc du croisement
passant-pose 357.4,358.6 h=6h-20h | l'agent du croisement du tram
colonne-d-affiches 358.4,356.2 | la une d'hier, collée de travers
banc 364.2,366.8 >o | banc du croisement
presentoir-a-journaux 371,357 | la Gazette au croisement
caisse-a-chiner 363.8,378.9 h=9h-19h | mercerie au poids
passant-pose 366,353 h=6h-22h | l'homme de la rampe: il abaisse la chaîne quand le tram monte
cagettes 374.3,332.8 h=8h-19h | bois du bouilleur
passant-pose 364.2,336 h=5h-12h | une abonnée qui se plaint d'une virgule
passant-pose 386.6,318.6 h=6h-17h | l'employé de l'octroi intérieur
banc 382.4,315.6 396,317.8 | bancs des chargeurs
reclame-peinte 387.6,314.7 | « Entrepôt no 3: défense d'éternuer »
sol-qui-scintille 390.6,322 | point de chute
caisse 393,325.9 | chutes de savon
banc 384.6,325.8 | banc du cordier
fontaine-de-ville 401.6,364.6 | la borne de l'esplanade, côté rue
passant-pose 409.6,364 h=8h-20h | l'afficheur et son pot de colle
banc 425.6,364.8 | banc de la rue, dos à l'estrade
passant-pose 431.6,363.6 h=8h-20h | deux ménagères et un secret
enfants-au-jeu 415.6,362.8 h=11h-20h | ils regardent par le trou des toiles
passant-pose 382.4,283.6 h=6h-17h | le pointeur des wagons
banc 386.6,287 | banc du quai de chargement
passant-pose 399.4,285 h=6h-17h | un passager clandestin qui fait le mort
banc 449.4,286.9 471,286.6 | bancs du quai
passant-pose 467.6,284 h=6h-17h | la lampiste de la cour
caisse 462.4,290.4 | caisses « fragile », empilées
passant-pose 505.4,285 h=6h-17h | le garde du heurtoir
sol-qui-scintille 508.6,286.4 | dernière traverse
banc 448,317.6 | banc des charretiers de l'est
panneau-d-affichage 455.6,317.4 | plan de la cour des marchandises
sol-qui-scintille 450.6,322.4 | point de chute
passant-pose 458.6,325 h=6h-18h | le bascule-homme: il devine les poids
banc 470,318 | banc du pesage
fontaine-de-ville 471.6,325.4 | la pompe des chevaux
sol-qui-scintille 476,322.4 503.4,322 | points de chute
banc 477.4,325.9 506,325.7 | bancs de la rive sud
passant-pose 508,319.6 h=6h-18h | le noir de suie, qui sourit
banc 484.4,365 | banc du marchand d'huile
passant-pose 477,362.4 h=8h-18h | un rouleur de fûts
sol-qui-scintille 477.4,358 | point de chute
fenetre-qui-parle 333.6,378.6 | on récite la table de sept
cagettes 341,379.4 | goûters des écoliers
travail-en-cours 334,389.6 h=8h-17h | un cours de dessin dehors
velo 347.8,393 | les vélos des maîtres
pot-de-fleurs 340.6,397.6 331,383.4 | le jardin de l'école, en pots
jeu-de-rue 346.4,380.4 | quilles de la récréation
sol-qui-scintille 341.4,388.6 311.4,380.4 | billes perdues, savonnettes
caisse-a-chiner 317,369 | objets oubliés aux Bains
sol-qui-scintille 459.8,467.4 465.6,486.4 | copeaux et pointes
banc 466,470.6 >o | banc du charpentier
passant-pose 298.6,469.6 h=6h-22h | une vieille qui salue chaque rame
caisse-a-chiner 309,469.6 | rebuts de la halle, coquilles rares
passant-pose 302,467.4 h=8h-19h | la joueuse d'épinette
passant-pose 310.8,478 h=8h-19h | un marinier qui apprend à lire
charrette-a-bras 276.9,470 h=6h-13h | la charrette de l'eau
sol-qui-scintille 296.6,470.4 307.6,484.7 | points de chute
travail-en-cours 280,479.8 h=8h-18h | le graisseur du pont
banc 279.4,482 | banc du bout du pont
"""
HORS_SOL = {'cheminee-d-usine', 'wagon-de-marchandises', 'barriere', 'tour-de-l-ecluse', 'tram-garde', 'grille-du-tram'}

COURBES = {
    'quais': [('0h', .04), ('5h', .1), ('6h', .4), ('8h15', .75), ('10h', .5), ('12h', .8), ('14h', .5), ('16h', .65), ('18h', .9), ('20h', .6), ('22h', .3), ('23h30', .1), ('25h', .04)],
    'travail': [('0h', .02), ('5h', .2), ('6h', .45), ('8h15', .6), ('12h', .55), ('14h', .4), ('18h', .6), ('19h', .2), ('25h', .02)],
}
FOULE = [
    ('ormes', 'quais', 3, [(276, 420.6), (345, 421), (366, 421), (455, 421)]),
    ('ormes-facades', 'quais', 2.4, [(282, 413.6), (360, 413.6)]),
    ('port', 'quais', 3, [(373, 412), (373, 366), (364.4, 358), (364.4, 330)]),
    ('esplanade', 'quais', 4, [(386, 419), (404, 407), (410, 398), (438, 387)]),
    ('pont', 'quais', 3, [(353.4, 420), (353.4, 455), (331, 455)]),
    ('imprimerie', 'travail', 3, [(280, 361), (458, 361)]),
    ('ecluse', 'travail', 2.4, [(462, 356), (462, 412)]),
    ('marchandises', 'travail', 3, [(380, 319.6), (500, 319.6)]),
    ('tanneurs', 'travail', 2.4, [(358, 456), (454, 456)]),
]
NOEUDS = {'portes-n': (451.7, 426), 'portes-s': (451.7, 452), 'tanneurs-cale': (451.7, 458), 'tanneurs-e': (506, 458), 'cale': (461, 482), 'cale-s': (461, 506),
          'circ-so': (360, 508), 'circ-se': (452, 508), 'circ-ne': (452, 463), 'tete-de-pont': (300, 480), 'venelle-n': (310, 484), 'venelle-tan': (311, 506), 'porche-bains': (318, 360),
          'cour-bains': (318, 381), 'cour-chaudiere': (292, 379), 'cour-ecole': (338, 386), 'grande-cour': (462, 300), 'quai-march-o': (380, 285.2), 'quai-march-e': (500, 285.2),
          'gd-cour-n': (462, 285.2), 'ormes-e': (506, 418), 'imprimerie-o': (280, 360), 'imprimerie-e': (506, 360), 'marchandises-o': (280, 322), 'marchandises-e': (506, 322),
          'espl-so': (404, 407), 'boules': (418, 388), 'tir': (404, 379), 'manege': (440, 384), 'marguerite': (434, 428), 'balance': (331, 470),
          'arche': (368, 319.5), 'port-n-o': (364, 322), 'port-n-e': (372, 322)}
NOEUDS_REPRIS = {'quai-mir-terminus', 'place', 'boite-jaune'}
ARETES = [('ecluse', 'portes-n'), ('portes-n', 'portes-s'), ('portes-s', 'tanneurs-cale'), ('tanneurs-cale', 'tanneurs-e'), ('tanneurs-cale', 'circ-ne'),
          ('circuit-no', 'circ-so'), ('circ-so', 'circ-se'), ('circ-se', 'circ-ne'), ('circ-ne', 'circuit-no'), ('circ-ne', 'cale'), ('cale', 'cale-s'),
          ('tanneurs-o', 'tete-de-pont'), ('tete-de-pont', 'venelle-n'), ('venelle-n', 'venelle-tan'), ('porche-bains', 'cour-bains'), ('cour-bains', 'cour-chaudiere'), ('cour-bains', 'cour-ecole'),
          ('imprimerie-o', 'porche-bains'), ('porche-bains', 'imprimerie'), ('ecluse-marchandises', 'grande-cour'), ('grande-cour', 'gd-cour-n'),
          ('gd-cour-n', 'quai-march-o'), ('gd-cour-n', 'quai-march-e'), ('ecluse', 'ormes-e'), ('ecluse-imprimerie', 'imprimerie-e'),
          ('ecluse-marchandises', 'marchandises-e'), ('port-n-o', 'marchandises-o'), ('port-n-o', 'arche'), ('arche', 'port-n-e'),
          ('port-n-e', 'marchandises-cour'), ('port-imprimerie', 'port-n-o'), ('port-imprimerie', 'port-n-e'),
          ('ormes-esplanade', 'espl-so'), ('espl-so', 'tir'), ('espl-so', 'boules'), ('boules', 'manege'), ('marguerite', 'ormes-esplanade'), ('marguerite', 'portes-n'),
          ('halle-poisson', 'balance'), ('quai-mir-terminus', 'passerelle-e')]
ARETES_RETIREES = {('port-imprimerie', 'port-marchandises'), ('marchandises-cour', 'port-marchandises')}
LONGUEURS = {}
COTES, MARCHES = {}, set()
TRAFIC = [('triporteurs et vélos, 5 h à 18 h', [(280, 362), (508, 362)], '#3B2E22'), ('haquets des entrepôts', [(376, 323), (508, 323)], '#3B2E22'), ('péniche qui avance, une par heure de jour', [(276, 441.5), (508, 441.5)], '#143B57'), ('chevaux de halage et Tournée', [(276, 418), (344, 418)], '#3B2E22')]
TRACES = {}
TRAJETS = [
    ('visa des Bains', ['arret-port', 'bains'], '#B5452F', 'avant midi: Isma descend de la Ceinture (partie de la Gare à 11 h 00, au Port à 11 h 10), aux Bains à 11 h 35: 25 minutes de marge'),
    ('interrogatoire: commissariat', ['arret-port', 'commissariat'], '#8C3FA0', 'commissariat de 8 h à 20 h: aucune contrainte'),
    ('la Tournée jusqu’à la passerelle', ['imprimerie', 'port-imprimerie', 'arret-port', 'passerelle-e'], '#D9822B', 'départ vers 6 h 13, en triporteur; le reste du chemin est à la Gare (395 m en tout, boîte jaune à 6 h 55)'),
    ('Casimir et Hector: arrêt, imprimerie', ['arret-port', 'imprimerie'], '#C2477F', 'Hector tire à 11 h: Ceinture de 10 h 12 à la Gare, Port à 10 h 22, porte à 10 h 49'),
    ('fournisseurs: arrêt, passementerie', ['arret-port', 'passementerie'], '#4F8A5B', 'avant 17 h: des Arcades, 18 minutes de tram plus l’attente, puis 29 de marche: quitter le Bazar avant 15 h 30'),
    ('chaussures: arrêt, Marguerite', ['arret-port', 'marguerite'], '#6E5C9A', 'fouille à toute heure; l-aube de 4 h 30 à 6 h: aucun tram avant 6 h 10, on vient donc par le halage'),
    ('le poisson: arrêt, halle', ['arret-port', 'halle-poisson'], '#1F8A8A', 'halle de 6 h à 13 h'),
    ('le tour du canal par l’écluse', ['friterie', 'arret-port', 'marguerite', 'portes-n', 'portes-s', 'tanneurs-cale', 'circ-ne', 'circuit-no', 'pont-t-s', 'friterie'], '#7A6A2A', 'passerelle des portes ouverte de 7 h à 19 h, aux heures d’Éloi'),
]
VUES = [
    ('L’arrivée par la passerelle', (282, 419), 'la vapeur des Bains, le plan sous verre, les canards, la péniche de charbon; la brique monte à quatre niveaux au soleil'),
    ('La friterie et le pont tournant', (347, 416), 'la file de Thuy, le tram qui prend le pont, la cabine du garde-pont'),
    ('L’arrêt « Port » et le commissariat', (371, 407), 'l’abri, la file, les lanternes bleues, le perroquet à sa fenêtre'),
    ('Le guichet de la Gazette au pied de la rampe', (364, 341), 'la plieuse, les présentoirs, le mur de la rampe et ses affiches'),
    ('Devant l’imprimerie', (340, 359), 'les triporteurs rangés, Clovis, les ballots; la façade de quatre niveaux'),
    ('L’esplanade, les boules et l’estrade', (420, 385), 'trois jeux de boules sur la piste du bal, l’estrade au fond, les lampions'),
    ('Le tir et la terrasse', (402, 396), 'la baraque, sa file, les tables longues, le café'),
    ('L’écluse', (462, 424), 'Éloi, les cabestans, la tourelle et ses feux, la Marguerite à gauche'),
    ('La halle au poisson et le pont', (333, 458), 'les étals sous la halle ouverte, les filets, le tram sur le quai'),
    ('Le circuit, dernier virage', (447, 504), 'les gradins, les bottes de paille, la chronométreuse; au fond le chantier des portes'),
    ('La cour des marchandises', (462, 300), 'la grue, la bascule, un piano en l’air, les wagons à quai'),
    ('La Tête-de-Pont', (298, 474), 'la courbe du tram, la Batelière, le café, les pigeons'),
]
PASTILLES = {12: (376, 431), 13: (383, 386), 14: (291, 404), 15: (346, 406), 16: (462, 440), 17: (331, 472), 18: (342, 347), 19: (401, 347), 20: (424, 377),
             21: (406, 486), 22: (355, 390), 23: (411, 434), 45: (420, 300)}
ADRESSES = {
    12: ('quai aux Ormes, au pied de la rue du Port', '368; 418', 'arrêt de la Ceinture (un seul sens)', 'le tram longe le canal avant de monter: il s’arrête où la rue, le pont et le quai se rejoignent'),
    13: ('13 rue du Port', '375; 390', 'enquêtes, plaintes, Colonel le perroquet', 'près de l’eau, des péniches et de la fête: là où il se passe le plus de petites histoires'),
    14: ('2 quai aux Ormes', '291; 412', 'hygiène, visa, rendez-vous d’Isma à midi', 'à la prise d’eau du canal, l’eau la plus claire; le charbon arrive par la péniche d’en face'),
    15: ('20 quai aux Ormes, au coin du pont', '352; 412', 'friture, repas spécial', 'on frit là où l’on pêche, et l’on mange pendant que le pont tourne'),
    16: ('au bout du quai aux Ormes', '473; 412', 'maison d’Éloi, pêche, Société des pêcheurs', 'les péniches entrent par l’est, par la plus ancienne écluse'),
    17: ('5 quai des Tanneurs', '331; 463', 'criée du matin, vente des prises', 'on vend le poisson où on le sort; halle ouverte pour l’air'),
    18: ('24 rue de l’Imprimerie', '342; 354', 'Gazette, garage des triporteurs, départ de la Tournée', 'la brique porte les presses; le papier arrive par la rue des Marchandises, derrière'),
    19: ('31 rue de l’Imprimerie', '401; 354', 'rubans d’Odile, second commerce en déclin', 'de la place pour les métiers et un loyer bas'),
    20: ('entre le commissariat et l’écluse', '424; 389', 'tir, manège, boules, Bal des quais', 'le canal élargi a laissé une grande place; elle sert à la fête et, la semaine, aux boules'),
    21: ('autour de l’ancienne tannerie', '360; 463', 'course des triporteurs, entraînement', 'une ruelle en boucle de 274 m: on l’a laissée aux livreurs'),
    22: ('18 rue du Port; école, 10 quai aux Ormes', '361; 391 et 317; 412', 'logements de Prudence et de Nanou, école d’Isma', 'on loge ici quand on travaille à la Gare sans pouvoir payer les Arcades'),
    23: ('quai aux Ormes', '276 à 450; 424', 'péniches, bancs, pêche, promenade', 'un quai planté d’ormes: l’ombre du canal'),
    45: ('au nord de la rue des Marchandises', '462; 300', 'décor habité: wagons, grue, bascule', 'l’ancienne gare des marchandises: les entrepôts ont un pied sur le rail et l’autre sur la rue'),
}
ETIQUETTES = [
    (306, 440.6, 'Grand Canal 18 m', 8), (400, 443, 'Grand Canal', 8), (462, 446, 'écluse Sainte-Barbe', 6), (318, 419, 'quai aux Ormes 12 m', 6), (424, 419, 'quai aux Ormes', 6),
    (400, 457.8, 'quai des Tanneurs 10 m', 6), (330, 361.6, 'rue de l’Imprimerie 12 m', 6), (440, 361.6, 'rue de l’Imprimerie', 6),
    (325, 322.9, 'rue des Marchandises 10 m', 6), (445, 322.9, 'rue des Marchandises', 6), (462, 380, 'rue de l’Écluse', 5.5), (368, 385.4, 'rue du Port 14 m', 6),
    (424, 392.6, 'esplanade 65 x 46 m', 7), (368, 331, 'rampe', 5.5), (350, 438, 'pont tournant', 5.5), (452, 456.5, 'passerelle des portes', 5.5),
    (292, 487, 'Tête-de-Pont', 5.5), (406, 509.2, 'circuit des Tanneurs 6 m', 5.5), (461, 465.4, 'chantier des portes', 5.5), (311, 487.2, 'venelle du Tan', 5),
    (430, 284, 'cour des marchandises', 6), (308, 306, 'voies de la gare, 0 m, derrière le talus', 6.5), (267, 455, 'Mirande', 6), (400, 497.5, 'ancienne tannerie', 6.5),
]
NOTES_PLAN = [
    'Mirande à l’ouest, voies au nord, le canal au milieu. On entre à pied par la passerelle du halage.',
    'Bouts de rue à l’est: charbonnage (Marchandises), palissade Belair (Imprimerie),',
    'barrière de l’octroi (quais). Au sud: murs des Mariniers et des Tanneurs.',
    'La rampe du tram coupe la rue du Port au nord de la rue de l’Imprimerie: arche basse à pied.',
    'Ajouts au plan d’ensemble, dans ses emprises: passerelle des portes de l’écluse, cours des',
    'Bains et de l’école, chantier des portes, voûtes du talus, venelle du Tan, octroi.',
]
