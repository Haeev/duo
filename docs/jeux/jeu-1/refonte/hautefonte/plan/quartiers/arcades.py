"""Les Arcades: données du plan détaillé (dessiner_quartiers.py). Coordonnées du plan d'ensemble."""
ID, ZONE, NOM = 'arcades', 'arcades', 'Les Arcades'
TITRE = 'Hautefonte, les Arcades: plan détaillé vu du dessus (222 x 116 m, 1 case = 1 m)'
SOUS_TITRE = 'x 290 à 512, y 140 à 256, sol à + 6 m, nord en haut, 5 px par mètre (PNG: 10). Le salon de la ville: une place, un marché, deux sœurs, une vieille ville de boutiques.'
K = 5
CADRE = (286, 118, 514, 262)
CADRE_TUILES = (288, 128, 512, 256)
HAUTEUR_MIN = 790
DEPART = (325, 210)

# --- Sol -------------------------------------------------------------------
PASSAGE_LAMPIONS = (306, 158, 13, 4)
FIL_O, FIL_N, FIL_E = (382, 202, 20, 4), (398, 202, 4, 8), (412, 220, 12, 4)
PASSAGE_GANTIERE = (462, 171, 4, 19)
PUCES_O, PUCES_N = (436, 220, 12, 4), (470, 202, 3.5, 12)
VENELLE = (290, 146, 2, 96)
OUVERTURES = [PASSAGE_LAMPIONS, FIL_O, FIL_N, FIL_E, PASSAGE_GANTIERE, PUCES_O, PUCES_N]
ESCALIERS = ('l', 1.3, [(372, 140.5), (395, 139), (371, 136.6), (395, 134.2), (371, 131.8), (395, 129.4), (371, 127), (400, 122.5)])
SOLS = [VENELLE, ESCALIERS, (394, 210, 18, 20), (448, 214, 52, 16)] + OUVERTURES
PONTS = []
EXCLUS = [(286, 118, 4, 144), (286, 256, 228, 6), (510, 118, 4, 144), (366, 251, 4, 5)]
COURS_OUVERTES = {'a-fontaine', 'puces'}
REPERES_OUVERTS = {'puces'}
MURS_PLEINS = []
MURS = {'rocher-o': (292, 136, 30, 4), 'rocher-m': (331, 136, 33, 4), 'rocher-e': (404, 136, 106, 4)}
TEINTES = [('#C2AD86', 'falaise', (362, 122, 40, 18)), ('#9C8E7A', 'les Escaliers', ('l', 1.0, ESCALIERS[2])), ('#D8D0C2', 'venelle', VENELLE), ('#E9DDBF', 'cour', (394, 210, 18, 20)), ('#CFE0C9', 'passage', PASSAGE_LAMPIONS),
           ('#CFE0C9', 'passage', FIL_O), ('#CFE0C9', 'passage', FIL_N), ('#CFE0C9', 'passage', FIL_E),
           ('#CFE0C9', 'passage', PASSAGE_GANTIERE), ('#E6D3A6', 'passage', PUCES_O), ('#E6D3A6', 'passage', PUCES_N),
           ('#E3D9BE', 'terre-plein de la rue des Tramways', (323, 210, 4, 30)),
           ('#DCCFA9', 'promenade du Rempart', (290, 251, 220, 5)), ('#E2D6B4', 'sable du square', (456, 150, 17, 17))]
VOLUMES = [('#9FC3D8', 'pignon vitré', (316, 192, 2, 20)), ('#9FC3D8', 'verrière', (396, 212, 14, 16))]
FERMETURES = [
    ('grille du viaduc', (290, 242), (290, 256), '#2F6E9E'), ('mur du talus', (290, 140), (290, 146), '#7A4B2A'),
    ('palissade Belair', (510, 242), (510, 256), '#D9822B'), ('portail de la tannerie', (510, 190), (510, 202), '#7A4B2A'),
    ('grille du réservoir', (510, 140), (510, 146), '#2F6E9E'), ('grille du tunnel', (326.5, 140), (330.5, 140), '#2F6E9E'),
    ('grille du pont du Port', (365.5, 256), (370.5, 256), '#2F6E9E')]

ENDROITS = [
    ('place', 'place des Arcades', (332, 172, 50, 40)),
    ('rue-commercante', 'rue des Tramways et des Merciers', (318, 146, 14, 96)),
    ('rue-commercante', 'rue de la Fontaine', (382, 186, 42, 12)),
    ('boulevard', 'rue Neuve et promenade du Rempart', (290, 242, 222, 14)),
    ('cour', 'cour des Puces', (448, 214, 52, 16)), ('cour', 'cour du Fil-d’Or', (394, 210, 18, 20)),
    ('cour', 'square du Chardon', (452, 146, 25, 25)),
]
VIDES = [
    ('venelle des Cageots', VENELLE, '2 m de large: on y passe à pied ou au diable, de nuit surtout; la porte de la cave et le chat suffisent (100 m, bordés par le talus)'),
    ('traversées du tram, arrêt et place', (327, 188, 5, 24), 'la foule de l’arrêt passe entre deux rames: rien n’y est posé, on la remplit de jour'),
    ('allée des vitrines de Galtier', (336, 208.5, 42, 3.5), 'on longe les vitrines animées: 3,5 m libres devant sept glaces de 7 m, bornés par les bacs et le portier'),
]

NOMS_FACES = {
    ('a-cabaret', 'n'): 'rue Basse', ('a-cabaret', 'e'): 'rue des Merciers', ('a-cabaret', 'o'): 'venelle des Cageots',
    ('a-bazar', 'n'): 'rue Basse', ('a-bazar', 'o'): 'rue des Merciers, rail à 1,1 m', ('a-bazar', 'e'): 'montée des Escaliers',
    ('a-bazar', 's'): 'place', ('a-escaliers', 'o'): 'montée', ('a-escaliers', 'n'): 'rue Basse', ('a-escaliers', 'e'): 'rue des Abattoirs',
    ('halles', 'e'): 'rue des Tramways', ('halles', 'o'): 'venelle', ('a-neuve-o', 'e'): 'rue des Tramways', ('a-neuve-o', 's'): 'rue Neuve',
    ('galtier', 'n'): 'place', ('galtier', 's'): 'rue Neuve', ('galtier', 'o'): 'rue des Tramways', ('a-belair', 'o'): 'place',
    ('a-belair', 's'): 'rue de la Fontaine', ('a-belair', 'e'): 'rue des Abattoirs', ('a-fontaine', 'o'): 'place', ('a-fontaine', 'n'): 'rue de la Fontaine',
    ('a-fontaine', 'e'): 'rue des Abattoirs', ('a-fontaine', 's'): 'rue Neuve', ('a-chardon-o', 'o'): 'rue des Abattoirs',
    ('a-chardon-o', 'n'): 'rue Basse', ('a-chardon-o', 's'): 'rue des Puces', ('a-chardon-o', 'e'): 'square', ('a-chardon-s', 'n'): 'square',
    ('a-chardon-s', 's'): 'rue des Puces', ('a-chardon-e', 'o'): 'square', ('a-chardon-e', 'n'): 'rue Basse', ('a-chardon-e', 's'): 'rue des Puces',
    ('puces', 'n'): 'rue des Puces', ('puces', 'o'): 'rue des Abattoirs', ('puces', 's'): 'rue Neuve',
    ('rocher-o', 's'): 'rue Basse, boutiques taillées dans la falaise', ('rocher-m', 's'): 'rue Basse, falaise', ('rocher-e', 's'): 'rue Basse, falaise',
}
LOTS = """
rocher-o.s: caviste*=La Roche qui Dort, -3, champignons*=Champignons du Rocher, -4, sculpteur, tonnelier
rocher-m.s: affineur*=La Cave Fauvel, -4, brocheur, -5, cordonnier, ferblantier
rocher-e.s: -8, potier*, -6, vannier, -10, source=fontaine de la Roche, -12, chaisier, -10, luthier, -12, glaciere=glacière de la ville, -6
a-cabaret.n: P, fripier, remailleuse, herboriste, retameur
a-cabaret.e 146-158: chapelier, mercerie
a-cabaret.e 158-162: G=passage des Lampions
a-cabaret.e 162-172: P, mercerie*=Aux Mille Boutons
a-cabaret.o 146-156: -10
a-cabaret.o 156-160: cabaret!=entrée de la cave du Moineau Gris@14h-25h
a-cabaret.o 160-172: -12
halles.o: -15, livraison=quai des Halles, -15
halles.e 172-191: P, boulangerie*, vins, volailler
halles.e 191-197: halles*=Halles couvertes (pignon vitré)@7h-13h
halles.e 197-212: halles, halles
a-neuve-o.e: P, tailleur, cafe*=Café des Deux Lignes, C, horlogerie, tabac*
a-neuve-o.s: P, malletier, journaux, cartes, pharmacie*
a-bazar.n: P, boulangerie*, graineterie, luthier, encadreur, ficelier
a-bazar.o: bazar, parapluies, jouets, lampisterie
a-bazar.e: P, glacier, imagier, chapelier
a-bazar.s 331-337.5: bazar
a-bazar.s 337.5-344.5: bazar*=Bazar Pivoine@9h-18h
a-bazar.s 344.5-350: bazar=la grande vitrine
a-bazar.s 350-366: P, librairie*, papetier
a-escaliers.o: P, confiserie*, estampes, chausseur, fleuriste
a-escaliers.n: C, P, menuisier, imprimeur, repasseuse, cafe*=Café du Bas, rempailleur, serrurier
a-escaliers.e: P, boucherie*, coutelier, cremerie
galtier.n 332-353: galtier, galtier, galtier
galtier.n 353-361: galtier*=Grands Magasins Galtier@9h-19h
galtier.n 361-382: galtier, galtier, galtier
galtier.o: galtier, galtier, galtier, galtier
galtier.s: P, galtier, galtier, galtier, galtier, galtier, galtier, C=livraisons
a-belair.o 172-177: cafe*=Café de la Fontaine@7h-23h
a-belair.o 177-183: belair!=Belair Promotion (premier étage)@9h-17h
a-belair.o 183-186: P, -1
a-belair.s: P, banque, photographe*, modiste, timbres, pharmacie, encadreur
a-belair.e: P, bouillon*, fripier
a-fontaine.o 198-202: fleuriste*
a-fontaine.o 202-206: G=passage du Fil-d’Or
a-fontaine.o 206-212: patisserie*=Pâtisserie de la Place
a-fontaine.n: P, chausseur, lingerie, librairie*, horlogerie, cremerie, tabac
a-fontaine.e 198-220: P, quincaillier, boucherie, primeurs
a-fontaine.e 220-224: G=passage du Fil-d’Or (sortie est)
a-fontaine.e 224-242: P, tapissier, peaussier
a-fontaine.s: P, tailleur, hotel!=Hôtel du Rempart, bains, cafe*=Café du Rempart, dentiste, notaire
a-chardon-o.o: P, boulangerie*, sellier, cafe*=Café des Abattoirs, P, epicerie*, cordier, barbier
a-chardon-o.n: P, relieur, plumassier
a-chardon-o.s: brocante, serrurier
a-chardon-o.e 146-171: P, dentelliere, oiselier, cafe=le café du square
a-chardon-s.n 452-462: ganterie!=Ganterie Chardon (fermée)
a-chardon-s.n 462-466: G=passage de la Gantière
a-chardon-s.n 466-477: P, matelassier
a-chardon-s.s 452-462: P, disquaire
a-chardon-s.s 462-466: G=passage de la Gantière
a-chardon-s.s 466-477: P, doreur
a-chardon-e.o 146-171: musique!=école de musique, jouets, P, gouter*=Le Goûter du Square
a-chardon-e.n: C, P, blanchisseuse, lampisterie, tonnelier, cirier
a-chardon-e.s: P, antiquaire, pianos, empailleur, miroitier, horlogerie
puces.n 436-470: P, brocante*, tapissier, ferrailleur, livres
puces.n 470-473.5: C=porte cochère des Puces
puces.n 473.5-512: P, cadres, faience, armurier, meubles, jouets
puces.o 202-220: P, cafe*=Au Crochet, ferrailleur
puces.o 220-224: puces!=entrée de la cour des Puces
puces.o 224-242: P, cordier, maroquinier
puces.s: P, voyages, valises, P, assurances, cinema!=Cinéma des Abattoirs@14h-23h, cinema, gymnase, P, garnis, bouillon*, coiffeur, armes
"""

POSES = """
# --- Place des Arcades (50 x 40 m) ---
fontaine-des-arcades 357,192 | au centre exact de la place, entre la porte du Bazar et celle de Galtier: les deux sœurs se voient par-dessus l'eau depuis trente ans; on boit, on s'assoit sur la margelle
tilleul 346,185 368,185 346,199 368,199 | quatre tilleuls en grille autour du bassin, à 11 m de l'axe: ils ombragent les bancs sans couper l'axe Bazar, fontaine, Galtier (x 341 à 357)
grille-d-arbre 346,185 368,185 346,199 368,199 | au pied de chaque tilleul, on marche jusqu'au tronc
banc-de-ville 351.5,185.5 362.5,185.5 >n | dos au bassin, tournés vers le Bazar: on regarde la file de la vitrine (la Vitrine, 5 étoiles)
banc-de-ville 351.5,198.5 362.5,198.5 | tournés vers Galtier et ses lampes allumées dès midi
musicien 364,191 h=10h-20h | l'accordéoniste de la place (dossier 03), côté est du bassin, à l'ombre du tilleul, dos au vent des voies
coin-de-musique 366,194 | le chapeau posé à côté de l'accordéoniste: on joue avec lui
poste-a-pigeons 351,192.5 | ils boivent au bassin et guettent le marché; ils s'écartent au passage
histoire 347,174.4 | étape visa-bazar: la composition de la vitrine se lit de la rue, devant la grande glace
file-d-attente 350.5,175.2 h=9h-18h | la file du Bazar, le long de la façade: elle s'allonge avec les étoiles de la Vitrine (5 à 60 passants par jour)
mannequin 336,174.6 | le mannequin Aurore sorti sur le trottoir du Bazar (trophée de la suite « Au Bazar Pivoine »)
ardoise-de-boutique 339,174.8 | le besoin du jour d'Odile, à la craie
caisse-a-chiner 353.5,173.4 h=9h-19h | caisse « tout à 1 € » de la librairie
presentoir-a-journaux 360.5,173.4 | journaux et cartes du papetier
etal-de-marche 336,183 336,187 336,191 336,195 h=7h-13h | marché du matin, première rangée: les Halles débordent sur la place quand il fait beau; dos aux rails, face à la place
etal-de-marche 341,181 341,187.5 341,194 h=7h-13h | marché du matin, seconde rangée (légumes, œufs, fleurs): une allée de 3 m entre les deux
cagettes 334.5,185 334.5,193 339.5,184.2 h=5h-13h | cagettes vides empilées derrière les étals
table-de-jeu 337,184.5 341.5,190.5 h=14h-20h | l'après-midi, les joueurs de dames prennent la place des étals: la place ne reste jamais nue
enfants-au-jeu 338.5,193.3 h=16h-19h | marelle à la sortie de l'école, là où se tenait le marché
sol-qui-scintille 338.5,197.5 | point de chute: sous les étals, une pièce roule
figure-vendeur 341,203 h=8h-20h | marchande de marrons l'hiver, de glaces l'été, à l'angle le plus passant (arrêt, Galtier)
colonne-d-affiches 336,202 | programme du cabaret et des fêtes, vue de l'arrêt en descendant du tram
figure 347,206 h=9h-19h | la crieuse de Galtier (« Troisième étage, les chapeaux ! »), devant la première glace
bouche-d-egout 349,204.5 | caniveau central
kiosque-de-rue 352.5,203 h=7h-20h | kiosque à fleurs entre le bassin et Galtier: on achète un bouquet avant le salon de thé
figure 359.5,210 h=9h-19h | le portier de Galtier, à droite de la porte
pot-de-fleurs 353,210.9 361,210.9 | les deux bacs de la porte de Galtier, dans la série Arcades
vitrine-a-regarder 335.5,210.8 342.5,210.8 349.5,210.8 364.5,210.8 371.5,210.8 378.5,210.8 | glaces animées de Galtier (train, chapeaux, table mise, voyage, linge, jouets): une nouveauté par semaine
banc-de-ville 370,205.5 >n | dos à Galtier, face à la fontaine
fiacre 375.5,203.5 >e | station de fiacres du grand magasin: les clientes y chargent leurs cartons
figure 371,202.5 h=9h-20h | le cocher; il attend une cliente chargée de cartons
abreuvoir-de-pierre 379.5,206.5 | l'eau des chevaux de la station
terrasse-de-cafe 377.5,174.5 377.5,178 374,175.5 374,179.2 370.6,174.5 h=7h-23h | terrasse du Café de la Fontaine, sous les fenêtres de Belair: Tarride s'y fait voir; au soleil du sud-ouest
ardoise-de-boutique 379.6,176.4 h=7h-23h | plat et besoin du jour du café
figure 371.5,178 h=8h-22h | le garçon du café, plateau levé
pot-de-fleurs 368.5,173.2 368.5,176.8 368.5,180.4 | bacs qui ferment la terrasse côté montée
reclame-peinte 381,182.5 | plaque de Belair Promotion et sa maquette dessinée: « Ici, votre quartier de demain »
panneau-d-affichage 369.5,183.2 | plan du quartier sous verre: au débouché de la montée et de la rue de la Fontaine
sujet-de-photo 357,186.5 | carte postale « Place des Arcades, pluie »: du bord nord du bassin
candelabre 334,173.8 365,173.8 334,206.5 380,199.5 344.5,206.6 | aux angles et au droit de la rue de la Fontaine: cinq flaques de lumière
lampadaire-a-globes 357,185.3 357,198.7 | les deux candélabres à globes du bassin, dans l'axe Bazar et Galtier
fil-de-lampions 373,182 | lampions du café
figure-vendeur 367,188 h=17h-24h | vendeuse de violettes du soir, côté café
sol-qui-scintille 372.5,196 | point de chute: sous le banc de l'est
statue-de-pierre 374,189.5 | le fondateur du marché, bras tendu vers les Halles: « Ici, tout se pèse »
# --- Rue des Tramways, arrêt, front des Halles ---
abri-de-tram 325,196 325,204 | les deux abris du quai central (4 x 16 m): quai 1 à l'est (Ceinture), quai 2 à l'ouest (Rapide)
poteau-indicateur 325,192.8 | les deux horaires, à la tête du quai
horloge-murale 325,200 | l'horloge du quai: elle fait foi pour la correspondance de 3 minutes
file-d-attente 325,207.3 h=6h-22h | la file de la Ceinture
histoire 325,199 | rendez-vous et filature (la-filature: 22 h 08; alibi de Valcourt: 21 h 28)
tram-garde 325,201.5 h=6h-23h | une rame toutes les 6 minutes de jeu en moyenne: le pouls de la rue
kiosque-de-rue 325,213.5 h=6h-21h | kiosque des tramways: tickets, plan, Indicateur; sur le terre-plein, au bout du quai
colonne-d-affiches 325,219 | annonces de la Compagnie, entre les deux voies
banc 325,223.5 325,235 | bancs du terre-plein pour qui a manqué sa rame
candelabre 325,216.2 325,227 325,238.5 | la file de lumière du terre-plein
pot-de-fleurs 325,221.2 325,230.2 325,232.4 | bacs du terre-plein, fleuris par la Ville
figure 325,228.8 h=6h-22h | l'aiguilleur de la correspondance et son levier
leviers-d-aiguillage 325,225.4 | le levier du raccord, à côté de l'aiguilleur
etal-de-marche 320.2,174.5 320.2,180 320.2,185.5 h=7h-13h >e | éventaires du front des Halles, contre les façades: ce qui déborde rend visibles les boutiques du côté caché
charrette-a-bras 323.5,177 323.5,184 h=5h-13h | charrettes des maraîchers, dans les 9 m libres au nord du terminus de la Rapide
cagettes 321.3,189.3 319.2,189.3 h=5h-14h | cagettes au pied du pignon vitré
balance-publique 321.5,188 | on pèse ses courses et ses valises
figure 322.4,181 h=6h-13h | la forte des Halles, une caisse sur l'épaule
travail-en-cours 323,174 h=14h-20h | l'après-midi, le rempailleur prend la place des charrettes
banc 323.8,187.6 | face au pignon: on regarde Raymonde trier ses pommes derrière la verrière
vitrine-a-regarder 319,200.8 319,208.3 | les étals vus à travers le pignon vitré, de l'arrêt
fenetre-qui-parle 319,186.8 h=19h-24h | la fenêtre de Raymonde au-dessus de son étal: on l'entend répéter ses comptes (sous-la-fenetre, 21 h)
ardoise-de-boutique 319.3,198 h=7h-13h | besoin du jour des Halles, à la craie (HF/03)
tonneau 318.7,221.6 | une table haute du Café des Deux Lignes, contre le mur: 2,1 m seulement entre la façade et le rail de la Rapide
ardoise-de-boutique 319,230.5 | le tailleur et l'horloger se partagent l'ardoise: côté caché, ce qui sort se voit
vitrine-a-regarder 319,236 | la vitrine de l'horloger: une seule pendule est juste
vitrine-a-regarder 331.2,216 331.2,223.5 331.2,231 331.2,238.5 | les quatre glaces de Galtier sur la rue du tram
sol-qui-scintille 323.7,240.8 | point de chute à la traversée de la rue Neuve
# --- Rue des Merciers, passage des Lampions ---
fenetre-qui-parle 330.4,159 h=19h-23h | le balcon de Marcel, face à la fenêtre de Raymonde de l'autre côté des rails: il répète sa demande (HF/04)
caisse-a-chiner 320,148.6 h=9h-18h | rubans au mètre, boutons au poids: la mercerie sort sa caisse
presentoir-a-journaux 320,152 | patrons de couture en éventail
mannequin 320.2,155.8 | un buste de couture devant le chapelier
ardoise-de-boutique 320,164 | l'ardoise de « Aux Mille Boutons »
etal-des-quatre-saisons 320.4,170.9 h=7h-13h >e | quatre-saisons à l'angle de la place
banc 325.5,149.5 325.5,166 >o | bancs de la rue, à 2 m du rail, dos au tram
figure 323.5,152.5 h=9h-19h | le marchand de lacets, qui connaît tous les pas
figure 324,163.5 h=20h-25h | le bonimenteur du Moineau Gris à l'entrée du passage
table-de-jeu 324.5,157 h=10h-20h | deux merciers jouent aux dames devant leurs portes
colonne-d-affiches 322.5,160 | l'affiche de Zita, face au passage: on ne trouve le cabaret que si on la lit
candelabre 325.6,146.9 325.6,170.3 | aux deux bouts de la rue
fil-de-lampions 321,160 324,154 324,168 | lampions du passage qui débordent dans la rue: le chemin du cabaret la nuit
sol-qui-scintille 321.8,166.5 | point de chute: boutons et épingles entre les pavés
grille-du-tram 324.8,141.2 | la grille du tunnel et l'avis 14 bis, à côté du portail
reclame-peinte 316,158.6 311.2,158.5 | vieilles affiches sous la verrière du passage
porte-nommee 307,160 h=20h-25h | porte du Moineau Gris, au fond du passage: on y entre sans être vu
lanterne-de-porte 307,161.3 | la lanterne grise du cabaret
figure 311.5,161.2 h=14h-25h | la dame du vestiaire prend l'air
fenetre-qui-parle 313,161.6 h=14h-25h | un piano derrière le rideau: « Monsieur Éd. » répète
histoire 309.5,160 h=20h-25h | la-valse, les-trois-pupitres, la-generale: la salle, dès 20 h
histoire 291,155.6 h=14h-20h | l-auteur, lettre-de-solange, le-carnet: avant 20 h, on entre par la cave
# --- Venelle des Cageots ---
animal 291,196 | le chat des Halles, au soleil de l'ouest
lanterne-de-porte 291.6,155.4 | la lampe de la cave, allumée dès 14 h
# --- Rue Basse et boutiques du rocher ---
tonneau 293,140.8 300,140.8 | tonneaux du caviste, posés contre la roche
cagettes 307,140.9 | cagettes de champignons montées de la carrière
travail-en-cours 313.5,142 h=8h-18h | le sculpteur taille la pierre blonde devant sa cave
bloc-de-pierre 316.5,141 | bloc entamé et ses éclats
ardoise-de-boutique 337,141 | fromages affinés du jour
banc 345.5,140.9 | banc de pierre au pied de la falaise, frais l'été
travail-en-cours 352.5,141.6 h=8h-18h | le cordonnier sur son tabouret
reclame-peinte 302.2,140.6 343,140.6 361.5,140.8 423,140.6 460,140.6 | enseignes peintes à 4,5 m sur la roche, au-dessus des toits bas: seule partie de la rue Basse vue de la caméra par défaut
lanterne-de-quai 298,144.8 312,144.8 340,144.8 355,144.8 384,144.8 398,144.8 412,144.8 442,144.8 486,144.8 500,144.8 | lanternes sous les arcades
caisse 297,145 338.5,145.2 | ballots devant le fripier, bobines du ficelier
panier-a-linge 387,145.2 | la repasseuse sort ses paniers
terrasse-de-cafe 402,144.8 h=7h-22h | une table du Café du Bas sous l'arcade
travail-en-cours 416,144.6 h=8h-18h | le serrurier ajuste une clé au jour
pots-de-gres 411,140.8 414,140.8 | la production du potier, à vendre
travail-en-cours 425.5,141.5 h=8h-18h | la vannière et ses brins d'osier
fontaine-de-ville 443,141.2 | la source de la Roche: l'eau de la colline sort ici, c'est elle qui a fait la vieille ville
baquet-de-lessive 447.5,141.2 | on y rince encore le linge
figure 445.5,143 h=8h-18h | deux porteuses d'eau, la rumeur du quartier
fenetre-qui-parle 470,140.9 | on accorde un violon derrière la roche
charrette-a-bras 492,142 h=6h-18h | pains de glace de la glacière
figure 500,142.4 h=8h-18h | le glacier de la ville compte ses pains
sol-qui-scintille 455,141 | point de chute au pied de la falaise
reclame-peinte 507.5,143 | plaque du réservoir: « Eau de la Ville, 1894 »
animal 481,142 | le chat de la glacière, il ne craint pas le froid
# --- Montée et Escaliers ---
figure-vendeur 370,149 h=10h-20h | marchand de glaces l'été, de marrons l'hiver, au pied des marches (HF/03)
panneau-d-affichage 375.5,147.5 | « 140 marches. La rampe est polie par ceux qui montent »
banc 375.6,152 375.6,164.5 >o | on souffle avant ou après
caisse-a-chiner 377,158.5 h=9h-19h | estampes en vrac devant la boutique vue
pot-de-fleurs 376.9,167.8 376.9,170 | le fleuriste, au soleil
presentoir-a-journaux 366.9,159 h=9h-19h | images de l'imagier, côté caché
ardoise-de-boutique 367,152.5 | parfums du glacier
enfants-au-jeu 372,157 h=12h-19h | on saute les marches deux par deux
candelabre 368.6,146.8 368.6,170 | aux deux bouts de la montée
figure 372.5,166.5 h=8h-12h | le facteur qui compte ses marches
banc 396.4,138.2 369.6,135.8 396.4,133.4 369.6,131 396.4,128.6 369.6,126.2 | un banc par palier: six paliers entre sept volées de 20 marches
reclame-peinte 383,137.8 383,133 383,128.2 | mots gravés sur les contremarches: une phrase qui se lit en montant
animal 388,134.9 | le chat des Escaliers dort sur la troisième volée
musicien 392,124.2 h=11h-19h | le flûtiste du dernier palier: on l'entend d'en bas
longue-vue 398.4,121.6 | la vue sur les toits, au dernier palier
# --- Rue de la Fontaine ---
vitrine-a-regarder 390.4,187 403.5,187 410,187 | photographe, timbres, pharmacie: côté vu
banc-de-ville 396,188.4 417,188.4 | bancs au bord de la bordure, face aux boutiques de la fontaine
figure 400.3,188.4 h=9h-19h | la modiste épingle un chapeau sur le pas de sa porte
colonne-d-affiches 385.2,189 | à l'angle de la place
terrasse-de-cafe 422,188.6 h=11h-22h | le bouillon de l'angle sort une table
caisse-a-chiner 395.2,196.7 h=9h-19h | caisse de livres du libraire, côté caché
presentoir-a-journaux 390,196.9 | bas et rubans de la lingerie
cagettes 414,196.9 h=7h-19h | pots de crème et œufs
ardoise-de-boutique 408.5,196.9 | l'horloger: « Réparé pendant que vous attendez »
figure-vendeur 404,192 h=16h-22h | la marchande de gaufres, au milieu de la chaussée piétonne de l'après-midi
charrette-a-bras 411.5,192.5 h=6h-11h | livraison du matin
travail-en-cours 397.5,192.2 h=8h-15h | le laveur de vitres et son échelle double
sol-qui-scintille 385.5,195.8 | point de chute à l'angle du fleuriste
sol-qui-scintille 419.5,194.5 | point de chute au caniveau
candelabre 393.2,188.2 411.5,196 | flaques de lumière de la rue
# --- Passage et cour du Fil-d'Or ---
vitrine-a-regarder 387,202.9 392.5,202.9 | dés, fils et aiguilles sous la verrière
figure 396.3,205 h=9h-19h | la brodeuse en vitrine: elle signe au fil d'or
pompe 409,213 | pompe de la cour
corde-a-linge 401,228 | le linge des locataires
travail-en-cours 398,222 h=8h-18h | le doreur sur bois travaille dehors, à l'abri du vent
banc 396,215.5 >e | banc des apprenties
animal 408.5,226.8 | le chien du doreur
jeu-de-rue 403.5,223.8 | palets de la cour, entre deux commandes
reclame-peinte 413.5,220.7 419,223.3 | plaques d'artisans: on lit qui travaille où
bac-a-fleurs 402,216.5 | un figuier en caisse: la cour est chaude
# --- Rue des Abattoirs ---
figure 426.4,150 h=6h-14h | le garçon boucher et son tablier
billot-de-boucher 425.2,153.5 | le billot sorti devant la boucherie
ardoise-de-boutique 425,161 | le rémouleur passe le mardi
cagettes 425,168 h=6h-19h | bidons et œufs de la crémerie
terrasse-de-cafe 434.4,168.7 434.4,170.9 h=6h-22h | terrasse du Café des Abattoirs, côté vu
file-d-attente 434.4,153 h=7h-10h | la file du pain
banc 433.7,158.8 >o | banc entre la boulangerie et le sellier
cheval-de-halage 432.9,163 h=7h-17h | un cheval de trait à l'anneau du sellier
cagettes 434.8,177.8 h=8h-19h | l'épicerie sort ses légumes
figure 434.4,187.5 h=8h-19h | le barbier, serviette sur l'épaule
sol-qui-scintille 428.6,156.5 | point de chute
fontaine-de-ville 430,196 | borne au croisement des Puces et de la Fontaine: on abreuve, on attend
colonne-d-affiches 427,186.8 | à la sortie de la rue de la Fontaine
ardoise-de-boutique 425,204.5 | clous au poids chez le quincaillier
caisse-de-legumes 425.1,216.5 425.1,218 h=7h-19h | primeurs du côté caché
travail-en-cours 426,230 h=8h-18h | le tapissier rembourre un fauteuil sur le trottoir
chaise 426.4,227.2 | la chaise qu'il vient de finir, à essayer
caisse 425.2,238 | peaux roulées du peaussier
terrasse-de-cafe 434.4,206.5 434.4,210.3 h=6h-22h | terrasse d'« Au Crochet », le café des brocanteurs
figure 433.6,218.6 h=8h-18h | le gardien de la cour des Puces
panneau-d-affichage 434.6,225.6 | jours et heures: brocante du mardi au samedi, Puces le dimanche
histoire 433.5,222 | étapes philibert, les-airs-de-marius, la-demande: on entre ici
banc 433.8,231.5 >o | banc du maroquinier
animal 433,236.5 | un âne attelé devant le cordier
sol-qui-scintille 429,213 | point de chute au milieu de la rue
charrette-a-bras 429.5,234 h=6h-12h | charrette du chiffonnier
candelabre 433.2,147.2 426.8,176 433.2,201 426.8,224.5 433.2,240.5 | en quinconce tous les 24 m
# --- Rue des Puces ---
ardoise-de-boutique 441,191.2 | rachat du jour du brocanteur
vitrine-a-regarder 458,190.9 | le disquaire et son pavillon (airs de Marius)
fenetre-qui-parle 455,190.9 | un phonographe joue au premier
banc 448.4,192.3 470.5,192.3 | bancs de la rue, côté vu
travail-en-cours 474,192 h=8h-18h | le doreur gratte un cadre
caisse-a-chiner 483,191.7 503,191.7 h=9h-19h | caisses de l'antiquaire et du miroitier
fenetre-qui-parle 489.7,190.9 h=9h-20h | on accorde un piano
figure 497,192.4 h=9h-19h | l'empailleur et son hibou
colonne-d-affiches 464,199.8 | dans l'axe du passage de la Gantière
caisse-a-chiner 445,200.8 466.7,200.8 h=9h-19h | caisses des brocanteurs, côté caché: ce qui sort se voit
chaise 451,200.8 | chaises dépareillées du tapissier, à vendre
fut-et-cordages 458,200.8 | ferraille au poids
figure 468.6,199.5 h=8h-18h | le portier de la cour des Puces
faiences 487.5,200.8 | piles de faïence sur la paille
coffre 502.5,200.8 | malles et buffets sur le trottoir
enfants-au-jeu 477.5,196 h=12h-19h | cerceaux au milieu de la rue, peu passante en semaine
etal-de-marche 445,196.2 453,196.2 h=8h-13h | deux étals du dimanche qui débordent (le reste de la semaine: fripes)
sol-qui-scintille 484.5,197.5 | point de chute
charrette-a-bras 493,197 h=7h-18h | un déménagement en cours
figure 507,196 h=8h-18h | le veilleur de la vieille tannerie: « On ne visite pas. On ne sent pas. »
candelabre 455,192.2 478.5,200 500,192.2 | flaques de la rue
# --- Cour des Puces (52 x 16 m) ---
caisse-a-chiner 451.5,216 455,216 458.5,216 h=8h-18h | la brocante de Marcel, caisses sous l'auvent ouest (mardi au samedi, 14 h à 18 h; dimanche dès 8 h)
figure 455,218.2 h=8h-18h | Marcel Abitbol, plume à la main
fenetre-qui-parle 460.5,218 h=14h-18h | la platine de Marcel (les airs de Marius)
table-de-jeu 463.5,217 h=8h-18h | la table du défi de Philibert: dix objets, trois passants
crochets-d-abattoir 452.5,228.5 466,228.5 482,228.5 | les crochets de l'abattoir, on y pend des lustres
etal-de-marche 470,226.5 475,226.5 480,226.5 486,226.5 h=8h-18h | stands sud: fripes, vaisselle, outils, livres (la semaine, deux artisans les occupent)
etal-de-marche 479,216 485,216 491,216 h=8h-18h | stands nord, sous l'auvent
caisse-a-chiner 496,220 496,224.5 h=8h-18h | les caisses du fond, les moins fouillées, les meilleures
banc 461,223.5 489.5,221.5 | bancs de la cour
brasero 474.5,221.5 h=7h-18h | on se chauffe les mains au milieu
animal 468.5,220.8 | le chien de Marcel
travail-en-cours 457,225.5 h=9h-18h | un vannier répare des paniers
pompe 498.3,216 | la pompe de l'abattoir
reclame-peinte 442,220.7 | sous le porche: le règlement de l'abattoir, 1903
sol-qui-scintille 494,228 | point de chute
statue-de-pierre 487,218.6 | un bœuf de pierre, descendu du fronton
# --- Square du Chardon ---
gantiere 463.5,144.8 | la Gantière au bord nord, dans l'axe de la rue Basse: de la bouche du tunnel (328,5; 141), Jo la voit d'un bout à l'autre de la rue en passant (135 m)
histoire 463.5,147.4 | enquête 2 de l'inspectrice: la-gantiere, trois-poses, philibert-avoue
sujet-de-photo 460,150.5 | carte postale « La Gantière, 23 h »
banc-de-ville 458.5,152.5 469,152.5 >n | le banc d'où l'on photographie les trois poses
banc-de-ville 456,164.5 472,164.5 | bancs des nourrices
manege 464.5,160.5 h=10h-19h | « petit manège de pigeons » (HF/03): huit pigeons de bois qui tournent
tilleul 454.5,149 474.5,149 454.5,168.5 | trois platanes d'angle
remise-a-toit-plat 474,167.6 | la remise des jardiniers, 3 m de haut, toit plat et échelle: le poste haut des trois poses, à 25 m de la statue
poste-a-pigeons 456.3,157 | les vrais, jaloux du manège
figure 470.3,157.5 h=8h-20h | la gardienne du square et ses chaises à deux sous
kiosque-de-rue 474.5,160.5 h=10h-20h | les goûters du square
candelabre 453.8,159.8 475.6,154.5 466.8,169.3 | lampes du square: la statue se photographie à 23 h
pompe 461,166.8 | la pompe, au sud du sable
enfants-au-jeu 470,168 h=10h-19h | le bac à sable
mannequin 459.8,169.9 | le dernier buste de la ganterie fermée, resté en vitrine sur le trottoir
reclame-peinte 464.8,180.5 464.8,186 | réclames de gants sous le passage
# --- Rue Neuve et promenade du Rempart ---
marquise 357,243.4 | la grande entrée de Galtier est ici, au sud, face au tram et au soleil; celle de la place est l'entrée d'Hortense
longue-vue 303,254.6 345,254.6 402,254.6 464,254.6 | le faisceau en contrebas: on lit les numéros des locomotives
banc-de-ville 296,253.2 310,253.2 336,253.2 357,253.2 379,253.2 393,253.2 421,253.2 435,253.2 449,253.2 477,253.2 491,253.2 | bancs du Rempart, dos aux façades, face aux trains
tilleul de=300,252.6 a=504,252.6 pas=14 sauf=341:372 | tilleuls de la promenade, tous les 14 m; interrompus au passage du tram
candelabre de=307,251.8 a=503,251.8 pas=28 sauf=362:374 | un candélabre tous les deux tilleuls
caisse-a-chiner 316.5,255 319.5,255 384,255 387.5,255 412,255 415.5,255 454,255 457.5,255 h=9h-19h | wagonnets des libraires: ils roulent sur l'ancien rail de service, au pied du parapet, et rentrent le soir sous le pont du Port
figure 318,253.4 386,253.4 h=9h-19h | les libraires des wagonnets
kiosque-de-rue 325,254 h=7h-21h | la buvette du Rempart, face à la rue des Tramways
terrasse-de-cafe 331.5,253.5 333.8,254.6 h=7h-21h | deux tables devant la voie
pecheur 409,255 h=9h-18h | le releveur de locomotives et son carnet (il « pêche » des numéros)
figure 440,254.2 h=8h-18h | le peintre du dimanche, chevalet tourné vers la Mirande
travail-en-cours 485,254 h=8h-18h | un cantonnier répare le parapet
jeu-de-rue 498.5,254.5 | quilles du Rempart
enfants-au-jeu 470.5,254 h=11h-19h | on compte les wagons
sol-qui-scintille 351,254.6 | point de chute sous la longue-vue
sol-qui-scintille 426,254.6 507,252.5 | points de chute sous les bancs
grille-du-tram 292.5,254.7 363,254.8 | grilles du viaduc et du pont du Port: avis 14 bis
terrasse-de-cafe 408.5,244 411.8,244 h=7h-23h | terrasse du Café du Rempart, côté vu
figure 395.8,244 h=6h-22h | le chasseur de l'hôtel du Rempart
fiacre 400.8,246.8 >e | la voiture de l'hôtel
chariot-a-bagages 392.6,243.8 | malles des voyageurs
ardoise-de-boutique 300,243.8 317,243.8 | départs du jour, réclame de la pharmacie
banc 306,244.2 384.5,244.2 450,244.2 | bancs du trottoir nord
vitrine-a-regarder 341,243 356,243 371,243 | glaces de Galtier au soleil du sud: celles que les clientes préfèrent
colonne-d-affiches 334.5,244 380,244.2 430,244.4 471,244 | à chaque débouché de rue
figure 477.5,243.8 h=14h-23h | l'ouvreuse du cinéma
file-d-attente 481,244.2 h=17h-22h | la file du cinéma
reclame-peinte 485.2,243 | les affiches peintes du film
terrasse-de-cafe 499,244 h=11h-22h | le bouillon de la rue Neuve
figure 444,244.2 h=8h-19h | le commis aux valises
presentoir-a-journaux 441,243.6 | horaires et brochures de voyage
fiacre 460,246.8 >e | voiture de louage à l'arrêt
travail-en-cours 424.5,246 h=8h-18h | le balayeur du croisement
animal 420,244.2 | le chien du notaire
banc 505.5,244.2 | banc du coiffeur
panneau-d-affichage 508.6,249 | palissade Belair: « Ici, bientôt: la rue Neuve encore plus neuve »
figure-vendeur 376,254 h=8h-19h | marchande de tourtes, là où l'on attend que la rame passe
etal-de-tourte 378.5,255 | son étal
# --- Seconde passe: là où la mesure trouvait un creux (voir arcades.md, section 7) ---
passant-pose 361.3,188 h=8h-20h | une nourrice et son landau, au bord du bassin
figure-vendeur 352,189.4 h=9h-19h | la loueuse de petits bateaux du bassin
pot-de-fleurs 353.2,195.6 360.8,195.6 354,188 360.8,190.2 | quatre vases aux angles du bassin
table-de-jeu 361.5,201.6 h=10h-20h | les dames de la place, sous le tilleul du sud-est
passant-pose 366.4,206.6 h=9h-19h | une cliente de Galtier et ses cartons
animal 372.6,199.4 | le caniche de la cliente, attaché au banc
travail-en-cours 346.8,190.8 h=8h-18h | le portraitiste et son modèle
presentoir-a-journaux 345,195.6 h=8h-19h | le crieur pose sa pile près du marché
cagettes 379.6,190.6 h=8h-20h | la glacière du café, à l'ombre
vitrine-a-regarder 383.2,198.9 | l'angle du fleuriste, vu en biais
passant-pose 345.6,181.2 h=9h-18h | Philomène, l'apprentie, qui rabat les passants
enfants-au-jeu 356.6,181.2 h=11h-19h | trois nez collés, puis une course jusqu'au bassin
banc 319.3,214.8 | le banc du quai 2, contre le mur
caisse-a-chiner 319.2,226.4 h=9h-19h | boutons et doublures du tailleur
grille-du-tram 292.6,245.4 | la rame de la Rapide débouche du viaduc: avis 14 bis
passant-pose 298.6,250.6 h=8h-19h | le garde du viaduc, sifflet et drapeau
passant-pose 303.8,250.9 h=8h-19h | la marchande de drapeaux de papier
travail-en-cours 312.8,254.2 h=8h-18h | la photographe des trains et son trépied
cagettes 336.8,255 h=8h-18h | caisses de la buvette
passant-pose 341.2,253.6 h=8h-19h | un retraité des voies: il chronomètre
animal 354.6,254.6 | un chat qui regarde passer les trains
pot-de-fleurs 348,251.8 360,251.8 373.4,251.8 | bacs du Rempart, là où le tram interdit les arbres
statue-de-pierre 361.2,254.6 | l'Ingénieur de la gare, le doigt vers la voie 9 bis
colonne-d-affiches 373.6,254.6 | au passage du tram
passant-pose 392,254.6 h=8h-19h | la gouvernante qui lit à voix haute
animal 399,253.4 | le terrier du peintre
passant-pose 418.2,253.8 h=9h-19h | un collectionneur de timbres
table-de-jeu 431,254.4 h=9h-20h | dames du Rempart
presentoir-a-journaux 446,254.8 h=8h-19h | les journaux de la veille, à moitié prix
passant-pose 460.6,254.4 h=9h-19h | la libraire aux gants troués
animal 467.4,254.8 | l'âne des boîtes à livres
cagettes 480,254.6 h=8h-18h | pierres du cantonnier
passant-pose 488.4,254.6 h=9h-19h | une dame qui salue chaque mécanicien
ardoise-de-boutique 337,243.8 361.4,243.8 | l'ardoise des soldes et celle du salon de thé
passant-pose 351.4,244.2 h=9h-19h | la vendeuse qui fume en cachette
pot-de-fleurs 344.6,243.4 366.8,243.4 | bacs de Galtier
vitrine-a-regarder 389.6,243 426.4,199 | tailleur, quincaillier
passant-pose 432.4,247.6 h=8h-19h | l'agent du croisement
banc 440.4,247.4 | banc de l'îlot du croisement, entre la chaussée et la promenade
presentoir-a-journaux 455.4,243.7 | brochures des assurances: « Et si le tram ? »
banc 463.4,244.2 489.4,244.2 | bancs du trottoir nord
mannequin 466.6,243.8 | un mannequin de gymnase qui fait le poirier
caisse-a-chiner 491.4,243.4 h=9h-19h | armes de panoplie, toutes fausses
figure-vendeur 487.6,247 h=14h-23h | cacahuètes du cinéma
passant-pose 407,214.4 h=8h-18h | l'apprentie doreuse compte ses feuilles
caisse-a-chiner 410,216.4 h=9h-18h | dorures ratées, à prix doux
tonneau 396,226.6 | la cuve de colle de peau
sol-qui-scintille 406,211 398.6,227.4 | paillettes d'or entre les pavés
passant-pose 453.6,163.4 h=9h-19h | l'oiseleur ouvre ses cages
jeu-de-rue 458.6,167.6 | billes du square, contre le mur sud
caisse-a-chiner 454.4,226.4 h=8h-18h | la caisse des objets sans nom
passant-pose 463,226.4 h=9h-18h | une chineuse qui discute trois fois le même prix
passant-pose 376,185.6 h=9h-20h | la bouquetière de l'angle
panier-a-linge 295,144.6 | la blanchisseuse du passage
sol-qui-scintille 295,143.4 361,143.4 | points de chute de la rue Basse
animal 348.6,144.4 | un chien couché en travers: tout le monde l'enjambe
pot-de-fleurs 363,145 | bac du ficelier
banc 379,140.8 387.6,140.8 | bancs de pierre au départ des marches
sol-qui-scintille 392.4,143 | point de chute au pied des marches
bas-relief 404.2,140.6 | l'ancien niveau de la carrière, gravé
passant-pose 383,144.4 h=8h-18h | le menuisier et sa varlope
travail-en-cours 395.6,142 h=8h-18h | l'imprimeur suspend ses feuilles
passant-pose 374.6,134.2 h=9h-19h | une dame aux paquets, à mi-pente
sol-qui-scintille 386,131.2 | entre deux marches
pot-de-fleurs 381.4,139 374.4,132.6 390.4,129.8 375.6,125.4 | giroflées dans les creux du mur
caisse-a-chiner 389.8,205 | fins de bobines, sous la verrière du passage
sol-qui-scintille 419,221 | point de chute sous la verrière
passant-pose 416,222.8 h=9h-19h | la concierge du passage, son plumeau
fenetre-qui-parle 443.4,223 | sous le porche, l'écho des marteaux
passant-pose 440,221.4 h=8h-18h | un déménageur assis sur un piano
panneau-d-affichage 463,176.4 | « Gants Chardon: la main d'abord », lettres d'or
passant-pose 465,183 h=10h-20h | un flâneur qui s'abrite
banc 463.2,187.8 >e | banc du passage
banc 484.4,144.8 | banc de la blanchisseuse
caisse 482,145.3 | boîtes de cire
sol-qui-scintille 489.6,142.8 503.4,142.4 | éclats de glace et sous perdus
animal 496.4,145 | le chien du cirier
passant-pose 437.4,144.4 h=8h-18h | la plumassière secoue un éventail
banc 427,246.4 | banc du croisement ouest
sol-qui-scintille 433.4,244 | point de chute
reclame-peinte 470.4,205 | sous le porche nord des Puces: les jours et les heures
caisse-a-chiner 472.4,209.6 h=8h-18h | cadres sans tableau, sous le porche
passant-pose 471,212 h=8h-18h | un acheteur qui vérifie la solidité d'une chaise
"""
HORS_SOL = {'gantiere', 'echelle-de-service'}

COURBES = {
    'arcades': [('0h', .08), ('5h30', .15), ('7h', .55), ('8h15', .8), ('10h', .75), ('12h', .9), ('14h', .6), ('16h', .75), ('18h', 1), ('19h30', .7), ('21h', .45), ('22h', .35), ('23h30', .2), ('25h', .06)],
    'puces': [('0h', .02), ('7h', .2), ('9h', .4), ('12h', .5), ('15h', .45), ('18h', .4), ('20h', .15), ('25h', .02)],
}
FOULE = [   # (id, courbe, largeur, points)
    ('arret-place', 'arcades', 5, [(327, 197), (340, 197), (352, 196)]),
    ('tramways', 'arcades', 3, [(319.3, 174), (319.3, 240)]),
    ('place-bazar', 'arcades', 3, [(333, 176), (366, 176)]),
    ('place-galtier', 'arcades', 3.5, [(332, 208.5), (380, 208.5)]),
    ('place-fontaine', 'arcades', 4, [(352, 196), (364, 197.5), (382, 193)]),
    ('fontaine', 'arcades', 5, [(382, 192.2), (430, 192.2)]),
    ('montee', 'arcades', 4, [(371, 183), (372, 146)]),
    ('merciers', 'arcades', 3, [(322, 172), (322, 146)]),
    ('neuve-n', 'arcades', 2.6, [(294, 243.6), (508, 243.6)]),
    ('abattoirs', 'arcades', 3, [(429, 148), (429, 242)]),
    ('puces', 'puces', 3, [(436, 194.5), (506, 194.5)]),
    ('rempart', 'puces', 2.4, [(294, 251.8), (508, 251.8)]),
    ('cour-puces', 'puces', 3, [(436, 222), (474, 222), (496, 222)]),
]

NOEUDS = {'place-arc': (351, 196.6), 'square-o': (458.4, 163), 'fil-o': (382, 204), 'fil-c': (400, 205), 'fil-cour': (403, 219.5), 'fil-e': (424, 222), 'square-s': (464, 171), 'square-m': (460, 155),
          'rue-puces-464': (464, 196), 'rue-puces-e': (506, 196), 'porche-puces-n': (471.7, 200), 'porche-puces-s': (471.7, 216), 'puces-c': (450, 222), 'puces-m': (472, 222), 'puces-f': (494, 222),
          'neuve-o': (293, 249), 'neuve-e': (507, 249), 'galtier-s': (357, 249), 'basse-e': (506, 143), 'basse-o': (292, 143),
          'cave': (291, 158), 'venelle-s': (291, 242), 'merciers-place': (330, 172), 'neuve-fontaine': (403, 249), 'neuve-puces': (470, 249)}
NOEUDS_REPRIS = {'esc-haut'}
ARETES = [('place-arc', 'fil-o'), ('fil-o', 'fil-c'), ('fil-c', 'fil-cour'), ('fil-cour', 'fil-e'), ('fil-e', 'puces'), ('puces', 'puces-c'),
          ('puces-c', 'puces-m'), ('puces-m', 'puces-f'), ('square-m', 'square-o'), ('square-o', 'square-s'), ('square', 'square-m'), ('square-s', 'rue-puces-464'), ('puces-o', 'rue-puces-464'),
          ('rue-puces-464', 'rue-puces-e'), ('rue-puces-464', 'porche-puces-n'), ('porche-puces-n', 'porche-puces-s'), ('porche-puces-s', 'puces-m'), ('tram-neuve', 'neuve-o'), ('neuve-o', 'venelle-s'), ('venelle-s', 'cave'),
          ('cave', 'basse-o'), ('basse-o', 'merciers-n'), ('basse-square', 'basse-e'), ('basse-square', 'square-m'), ('neuve-abattoirs', 'neuve-puces'),
          ('neuve-puces', 'neuve-e'), ('tram-neuve', 'galtier-s'), ('galtier-s', 'neuve-fontaine'), ('neuve-fontaine', 'neuve-abattoirs')]
ARETES_RETIREES = {('tram-neuve', 'neuve-abattoirs')}
LONGUEURS = {}
COTES, MARCHES = {}, set()
TRAFIC = [('fiacres et omnibus de la rue Neuve, aller et retour', [(296, 252), (508, 246.5)], '#3B2E22'), ('livraisons, 5 h à 11 h', [(430, 246), (430, 148)], '#3B2E22'), ('fiacres de Galtier', [(382, 192), (430, 192), (430, 246)], '#3B2E22')]
TRACES = {('esc-bas', 'esc-haut'): [(372, 143)] + ESCALIERS[2] + [(400, 111)]}

TRAJETS = [   # (nom, étapes, couleur, confrontation à l'horaire)
    ('visa du Bazar', ['arret-arcades', 'bazar'], '#B5452F', 'Bazar ouvert de 9 h à 18 h; Ceinture partie de la Gare à 8 h 36, arrêt à 8 h 56, porte à 9 h 08: la vitrine se compose avant le premier coup de feu de 10 h 30'),
    ('étape Tarride: Belair', ['arret-arcades', 'belair'], '#8C3FA0', 'après le vote; bureau de 9 h à 17 h, lundi au vendredi: aucune contrainte'),
    ('les deux sœurs: du Bazar à Galtier', ['bazar', 'place-arc', 'galtier'], '#D9822B', 'le salon de thé ferme à 18 h: quitter le Bazar vers 17 h; un quart d’heure au bras d’Odile'),
    ('le cabaret par le passage', ['arret-arcades', 'cabaret'], '#C2477F', 'dès 14 h par la cave; spectacle à 20 h; dernière Rapide pour la Gare à 21 h 40, donc on rentre par la Ceinture de 23 h 20 (partir à 23 h)'),
    ('le cabaret par la cave', ['arret-arcades', 'tram-neuve', 'cave'], '#1F8A8A', 'dès 14 h; par la venelle, sans être vu'),
    ('Marcel et les Puces, par le Fil-d’Or', ['arret-arcades', 'puces-c'], '#4F8A5B', 'brocante de 14 h à 18 h; le passage couvert raccourcit et abrite de la pluie'),
    ('la Gantière', ['arret-arcades', 'square-m'], '#6E5C9A', 'filature: l’homme descend aux Arcades à 22 h 08, il est au square vers 23 h 05: juste après 23 h, l’heure de Philibert'),
    ('du square au cabaret, la nuit', ['square-m', 'cabaret'], '#7A6A2A', 'après la pose de 0 h 30 on arrive vers 1 h 30: le cabaret ferme à 1 h (incohérence A3)'),
    ('les Escaliers: de la place au haut des marches', ['place-arc', 'esc-bas', 'esc-haut'], '#9C6B3B', 'puis 86 m jusqu’à l’arrêt « Hauteurs »: 290 m, 1 h 33 (284 au plan d’ensemble)'),
]
VUES = [
    ('En descendant du tram, le quai central', (325, 200), 'les deux abris, l’horloge, la file; derrière la verrière, les étals des Halles; à droite les premiers stands du marché'),
    ('L’angle du Bazar et la rame', (336, 176), 'la façade de six niveaux au soleil, la grande vitrine, Aurore sur le trottoir, la file, les tilleuls du bassin'),
    ('La fontaine', (357, 192), 'le bassin, l’accordéoniste, les bancs tournés vers chaque sœur, les globes, les pigeons'),
    ('Galtier, rue Neuve', (357, 246), 'la grande façade de six niveaux au soleil, sa marquise, ses glaces; la Ceinture passe au ras du trottoir; les trains en bas de l’image'),
    ('Le passage des Lampions', (321, 160), 'l’affiche de Zita, les lampions, les bancs, les caisses de rubans; en face, les glaces du Bazar derrière le rail'),
    ('Le pied des Escaliers', (372, 151), 'le marchand de glaces, le panneau des 140 marches, les enfants; la falaise ferme l’image'),
    ('La rue de la Fontaine', (403, 192), 'six vitrines au soleil au nord, enseignes et caisses au sud, lampions, gaufres, laveur de vitres'),
    ('Le square et la Gantière', (464, 157), 'le manège de pigeons, la statue dans l’axe de la rue Basse, la gardienne, l’école de musique en façade'),
    ('La cour des Puces', (467, 222), 'les caisses de Marcel, les crochets et leurs lustres, le brasero, les stands sous auvent'),
    ('Le Rempart, au-dessus des voies', (398, 251), 'les bancs, les longues-vues, les wagonnets des libraires, l’hôtel et sa voiture'),
]
PASTILLES = {24: (325, 210), 25: (357, 189), 26: (305, 194), 27: (341, 168), 28: (357, 224), 29: (386, 176), 30: (492, 222), 31: (302, 160), 32: (457, 160), 33: (382, 143)}
ADRESSES = {
    24: ('rue des Tramways, quai central', '325; 200', 'arrêt des deux lignes, correspondance de 3 minutes', 'les deux tracés du tram ne se touchent qu’ici; le quai au milieu dessert les deux voies'),
    25: ('au cœur du quartier', '357; 192', 'rendez-vous, marché du matin, jeux de l’après-midi, musique', 'le salon de la ville; tout s’y croise parce que quatre rues y débouchent'),
    26: ('2 rue des Tramways, le pignon vitré', '318; 194', 'primeur et crémerie de Raymonde, deux étals', 'à côté de la place pour garder le marché quand il pleut; livrées par la venelle à l’ouest'),
    27: ('1 rue des Merciers, porte sur la place', '341; 172', 'la Vitrine: accueil, réserve, vitrine; logement au-dessus', 'immeuble d’angle: le soleil sur la place, l’adresse chez les merciers'),
    28: ('face sud de la place', '357; 212', 'grand magasin, meubles, salon de thé au quatrième', 'bâti par Hortense en face du Bazar de son père, pour avoir quelque chose à regarder'),
    29: ('5 place des Arcades, premier étage', '382; 180', 'bureau de Tarride, la maquette du quartier', 'l’étage le plus cher, au-dessus du café où tout le monde le voit'),
    30: ('14 rue des Abattoirs, au fond de la cour', '436; 222', 'brocante de Marcel, Puces du dimanche', 'une cour, des auvents, des crochets: un abattoir vide est un marché couvert'),
    31: ('passage des Lampions; cave par la venelle', '306; 160 et 292; 158', 'cabaret, scène, cave, loge où l’on dort', 'on y entre sans être vu, on en sort tard: un passage devant, une venelle derrière'),
    32: ('au bout de la rue Basse', '464; 158', 'la Gantière, manège de pigeons, nuits de photo', 'la statue-enseigne y est restée quand la ganterie Chardon, sur le square, a fermé'),
    33: ('en haut de la montée des Escaliers', '372; 143', '140 marches vers les Hauteurs', 'la vieille ville montait au moulin de la colline'),
}
ETIQUETTES = [
    (357, 201.6, 'place des Arcades 50 x 40 m', 8), (400, 249.8, 'rue Neuve 14 m', 8), (488, 249.8, 'rue Neuve', 7),
    (325.2, 188.2, 'rue des Tramways 14 m', 6.5), (430, 181.6, 'rue des Abattoirs 12 m', 6), (442, 197.6, 'rue des Puces 12 m', 6),
    (402, 194.6, 'rue de la Fontaine 12 m', 6), (425, 143.6, 'rue Basse, ruelle sous arcades 6 m', 6), (325, 159, 'rue des Merciers', 6), (372, 161.5, 'montée 12 m', 6),
    (305, 180, 'Halles', 8), (357, 219, 'Galtier 6 niv.', 8), (302, 257.8, 'le Rempart: parapet, voies 6 m plus bas', 6.5), (382.5, 120.6, 'les Escaliers, 140 marches', 6.5),
    (326, 130, 'tunnel de la Colline', 6.5), (452, 130, 'falaise de pierre blonde, 24 m', 8), (300, 238.6, 'venelle des Cageots', 5.5),
    (403, 214.4, 'cour du Fil-d’Or', 5.5), (474, 224, 'cour des Anciens Abattoirs', 6), (465, 167.4, 'square du Chardon', 6), (440, 259, 'faisceau de la gare', 7),
]
NOTES_PLAN = [
    'Falaise au nord (24 m), rempart au sud (6 m), talus de la seconde galerie à l’ouest.',
    'Bouts de rue à l’est: grille du réservoir (rue Basse), portail de la vieille tannerie',
    '(rue des Puces), palissade Belair (rue Neuve). Grilles 14 bis au tunnel, au viaduc, au pont.',
    'Ajouts au plan d’ensemble, dans ses emprises: passage du Fil-d’Or, passage de la Gantière,',
    'boutiques du rocher, venelle des Cageots, promenade du Rempart.',
]
