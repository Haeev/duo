# Hautefonte: quartiers et lieux

Auteur: game-designer, 2026-12-04. Liste raisonnée pour le level-designer, qui la mettra en plan (le plan avant le volume: `CLAUDE.md`, « Cohérence du monde »). Pas de carte dessinée ici. Les distances sont des **ordres de grandeur à marche normale** (1,5 m/s, soit 90 m par minute), à confirmer au plan. Chaque quartier est un lieu chargé dans le budget de 128 m sur 128 m (`cahier-des-charges.md` 4.12); les lieux d'un quartier tiennent donc dans ce carré, et on passe d'un quartier à l'autre **par le tramway** ou par l'un des deux **passages à pied** décrits en 3.

Les identifiants proposés (`gare-hall`, `quais-ecluse`...) servent de repères; le level-designer les renomme à sa guise. Les horaires sont ceux des commerces; l'heure est celle du jeu.

## 1. La ville et ses raisons d'être

**Pourquoi Hautefonte est là.** Une grande ville au bout de la plaine s'est faite d'abord autour d'un gué sur la **Mirande** (la rivière), puis autour d'un **Grand Canal** creusé pour les péniches, puis autour de la **Gare Centrale** quand la Compagnie y a posé sa tête. Ces trois fils (l'eau lente, l'eau creusée, le fer) tracent les quartiers: la Gare est au sud-ouest, le canal et son port à l'est, la vieille ville aux arcades au centre, la colline avec sa tour de radio au nord. Le tramway fait le tour parce que la voie ferrée coupe la ville en deux: sans lui, les quartiers ne se parleraient pas.

**Pourquoi la pierre blonde.** La ville est bâtie dans la pierre jaune d'une carrière voisine (les murs, les arcades, la tour de l'Horloge); le zinc, la brique et la fonte verte viennent avec le chemin de fer et le canal. C'est le matériau commun des quatre quartiers: chacun l'habille à sa façon.

| Quartier | Humeur | Matière dominante | Son dominant |
|---|---|---|---|
| La Gare | pressée, officielle, théâtrale | pierre blonde, verrière, fonte verte | haut-parleur, locomotives, tram dans la courbe |
| Les Quais | populaire, humide, joyeuse | brique, zinc, bois de péniche | clapotis, sifflet de péniche, friture qui crépite |
| Les Arcades | élégante, marchande, un peu vieillie | pierre blonde, stores rouges, enseignes moutarde | passants, devantures, accordéon de rue |
| Les Hauteurs | calme, verte, un peu rêveuse | pierre grise, glycines, ardoise | oiseaux, vent, antenne qui chantonne |

## 2. Les quatre quartiers

### 2.1 La Gare

Le point d'arrivée: la Petite Ligne y arrive par la **voie 9 bis**, à l'extrémité ouest. Tout le monde y passe; c'est le quartier le plus officiel et le plus bruyant.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `gare-voie-9bis` | Voie 9 bis et son petit quai | l'autorail de 5 h 12 et ses pigeons; la douzième horloge arrêtée sur 5 h 12 | la Petite Ligne est la plus modeste des lignes, on lui a donné le dernier quai, tout au bout, derrière la consigne: c'est là qu'on a rangé ce dont on ne voulait plus | toujours ouverte; l'autorail de 5 h 12 chaque nuit |
| `gare-hall` | Hall de la Gare Centrale | douze horloges, la verrière, le haut-parleur; le guichet de **consigne** (accès au coffre commun, cahier 4.6) | la Gare Centrale est une cathédrale de fer et de verre bâtie pour impressionner: on y entre toujours par le hall | 5 h à minuit |
| `gare-kiosque` | Kiosque à journaux de la place de la Gare | **Nanou Quinton**, la kiosquière | un kiosque à la sortie d'une gare vend ce dont les arrivants ont besoin dans la minute: un plan, un ticket, une pellicule, un journal | 5 h 30 à 21 h |
| `gare-siege` | Hôtel de la Compagnie (le siège, dix étages) | **Valcourt** (9e étage), **Prudence Lagrange** (hall: guichet des badges, au 2e: service du personnel), **Casimir Lebon** (3e étage: le Service des haltes), **Corbière** (5e: bureau 511; sous-sol: archives) | la Compagnie a bâti son siège contre la gare pour voir ses trains partir de ses fenêtres | lundi au vendredi 8 h 30 à 18 h; samedi 9 h à 12 h; fermé le dimanche |
| `gare-siege-5e` | 5e étage du siège: couloir 501 à 511 | vide, sauf le bureau 511 | l'ascenseur ne s'y arrête plus: on l'a bloqué en 1987 « pour travaux » et personne ne l'a réparé | comme le siège |
| `gare-archives` | Sous-sol: archives, deux salles de lecture (Est et Ouest) et tube pneumatique | **Corbière** | les archives sont au sous-sol pour être à l'abri du feu et des visiteurs | lundi au vendredi 9 h à 17 h; samedi 9 h à 12 h |
| `gare-brasserie` | Brasserie du Terminus (salle de 8 tables, passe-plat, cuisine, terrasse) | **Léonce Bardet** et son maître d'hôtel **Fernand Lacaze** | une grande gare a besoin d'une grande brasserie en face: on y mange avant de partir, on y pleure en arrivant | 7 h à 23 h; service du midi 12 h à 14 h (jeu **Midi pile**); service du soir 19 h à 21 h en semaine |
| `gare-cite` | Cité des cheminots, 14 rue de la Lampisterie (cour, escalier, loge de la concierge) | les gardes (cinquième), **Lazare Pinsard** (quatrième), la concierge (petit rôle) | la Compagnie loge ses employés à 90 mètres de la gare, pour qu'ils entendent leur train sans le rater | toujours |
| `gare-depot` | Dépôt des locomotives: rotonde, fosses, atelier | **Rosalie Vasseur** (le samedi: elle y dort quand elle est de repos) et Georgette sa locomotive; les parapluies de service du Contrôleur | Rosalie vient de ce dépôt (Aubrune, `rosalie-lettre`): c'est ici que dort le train du samedi | 6 h à 20 h |
| `gare-tram` | Arrêt « Gare » du tramway (lignes A et B), dépôt des trams | **Jo Adjovi**, **Isma Keïta** (en visite non autorisée) | le tramway se termine là où l'on descend du train; son dépôt est contre le dépôt des locomotives | 6 h à minuit |
| `gare-objets-trouves` | Bureau des objets trouvés | un guichetier (petit rôle) | une gare perd quatre cents parapluies par an | lundi au samedi 9 h à 17 h |

**Au sol**: la place de la Gare mesure 50 m sur 40 m, pavée de gris, avec en son centre une borne-fontaine de fonte verte. La tour de l'Horloge domine la place et se voit de tous les quartiers: elle sert de repère au joueur perdu.

**Trajets à pied dans le quartier:** voie 9 bis au hall: 110 m (70 secondes); hall au kiosque: 30 m; hall au siège: 40 m; place à la brasserie: 30 m; place à la Cité: 90 m (1 min); place au dépôt: 120 m par le passage sous les voies (1 min 20); hall à l'arrêt « Gare »: 60 m.

### 2.2 Les Quais

Le canal, la brique, le zinc. Un quartier qui sent la friture et l'encre. On s'y retrouve entre voisins, on y sait tout de tout le monde.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `quais-tram` | Arrêt « Port » | la conductrice, un banc | le tramway longe le canal avant de monter vers les Arcades | 6 h à minuit |
| `quais-commissariat` | Commissariat des Quais | **Clémence Aubier** et un brigadier (petit rôle); le perroquet **Colonel** | un commissariat de quartier est près de l'eau: c'est là qu'il se passe le plus de petites histoires (disputes de péniches, objets repêchés) | 8 h à 20 h, la nuit une lampe allumée |
| `quais-bains` | Bains du Port (bassin, douches, vestiaires, salle des bains tièdes) | **Mamadou Keïta** et sa fille de la caisse (petit rôle); **Isma** y est inscrit à contrecœur | les bains publics sont au bord de l'eau, car on a creusé le canal pour amener l'eau de la rivière, et l'on a bâti dessus | 7 h à 20 h; bain de minuit le samedi 22 h à 23 h 30 |
| `quais-friterie` | Friterie du Pont-Tournant | **Thuy Trần** | la friture du canal se fait là où l'on pêche, sur le pont que l'on tourne pour laisser passer les péniches | 11 h 30 à 21 h; fermée le lundi |
| `quais-ecluse` | Écluse Sainte-Barbe, péniche de l'éclusier, cabane de la Société des pêcheurs | **Éloi Baratier**, son chat Pirate | la plus ancienne écluse du canal, au bout du quartier, avec des coins de pêche | 7 h à 19 h (éclusier), pêche toujours |
| `quais-poisson` | Halle du marché au poisson | un poissonnier (petit rôle) | le poisson arrive par le canal: on le vend où on le sort | 6 h à 13 h; achète les prises des joueurs (08) |
| `quais-imprimerie` | Imprimerie de la Gazette des Quais, garage des triporteurs | **Hector Brunet**, **Oscar Delbecque** et son équipe de porteurs | un journal d'abord imprimé près de l'eau (les presses sont lourdes, la brique les porte); les triporteurs partent de là | 5 h à 18 h; départs de tournée 6 h |
| `quais-foire` | Esplanade de la foire (tir à la ficelle, un petit manège, tables du **Bal des quais**) | un forain (petit rôle) | le canal élargi à cet endroit a laissé une grande esplanade, « l'esplanade des péniches »; elle sert aux fêtes | tir à la ficelle: 14 h à 22 h; fête: dimanche 14 de l'été |
| `quais-circuit` | Circuit des Tanneurs (ruelle en boucle, ancienne tannerie) | Oscar et les triporteurs | une ruelle en boucle de 300 m est une piste de course naturelle: on l'a laissée aux livreurs | samedi 16 h pour la course; entraînement libre |
| `quais-peniches` | Quai aux Ormes et péniches amarrées | habitants de péniches (petits rôles) | un quai planté d'ormes: l'ombre du canal | toujours |

**Raison de la disposition**: le canal traverse le quartier d'est en ouest; l'écluse est à l'est (là où l'eau entre), le pont tournant au milieu, les Bains au bord de la Mirande à l'ouest (l'eau y est plus claire); l'imprimerie est au nord (loin de l'humidité du canal, mais près de l'eau pour la livraison du papier).

**Trajets**: arrêt « Port » au commissariat: 35 m; aux Bains: 50 m; à la friterie: 40 m; à l'imprimerie: 60 m; à l'écluse: 100 m (70 secondes); à l'esplanade: 70 m; au circuit: 120 m.

### 2.3 Les Arcades

La vieille ville, la plus belle, la plus fière, un peu fatiguée. Les arcades abritent les magasins; une place avec une fontaine; deux commerces qui se font face depuis soixante ans.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `arcades-tram` | Arrêt « Arcades »: deux quais (ligne A au quai 1, ligne B au quai 2) | une conductrice par tram | deux lignes se croisent: la correspondance est ici | 6 h à minuit |
| `arcades-place` | Place des Arcades, fontaine, orchestre de rue (un accordéoniste) | passants composés | la place est le salon de la ville | toujours |
| `arcades-halles` | Halles couvertes: primeur et crémerie | **Raymonde Fauvel**, deux autres étals (petits rôles: boucher, poissonnier de la halle) | un marché couvert est bâti à côté d'une place pour garder le marché quand il pleut | lundi au samedi 7 h à 13 h; dimanche 7 h à 12 h |
| `arcades-bazar` | Bazar Pivoine, rue des Merciers (une vitrine, un grand comptoir, une réserve, un logement au-dessus) | **Odile Pivoine**, l'apprentie **Aglaé** (dès la 3e étoile) | un bazar est un magasin de tout, bâti par un père qui voulait vendre « de la ficelle aux cartes postales »; il est dans la rue des merciers parce que c'est la seule rue qu'il connaissait | lundi au samedi 9 h à 18 h; fermé le dimanche, sauf braderie |
| `arcades-galtier` | Grands Magasins Galtier (4 étages, escalier central, ascenseur à cage de verre, salon de thé) | **Hortense Galtier**, vendeurs (petits rôles) | un grand magasin occupe la face sud de la place, là où le soleil tombe sur ses vitrines | lundi au samedi 9 h à 19 h; dimanche fermé |
| `arcades-puces` | Cour des Anciens Abattoirs: les **Puces du dimanche**, brocante de Marcel | **Marcel Abitbol** (toute la semaine à sa brocante, le dimanche aux Puces) | un abattoir vide a une cour, des auvents et des crochets: parfait pour une brocante | brocante: mardi au samedi 14 h à 18 h; Puces: dimanche 8 h à 18 h |
| `arcades-cabaret` | Cabaret Le Moineau Gris, passage des Lampions (salle de 60 places, scène, cave) | **Zita Marchetti**, un pianiste (petit rôle) | un cabaret est dans un passage couvert: on y rentre sans être vu, on en sort tard | mardi au samedi 20 h à 1 h |
| `arcades-square` | Square du Chardon et sa statue articulée (**la Gantière**) | un banc, un petit manège de pigeons | une statue-enseigne d'un ancien gantier, laissée au square quand le magasin a fermé | toujours |
| `arcades-escaliers` | Pied de la montée des Escaliers vers les Hauteurs (140 marches) | un marchand de glaces l'été (petit rôle) | la vieille ville est à flanc de colline: on monte par un escalier à rampe de fonte | toujours |

**Raison de la disposition**: Galtier et le Bazar se font face sur la place, de part et d'autre de la fontaine (le Bazar au nord, Galtier au sud), parce que la place a été dessinée pour **deux commerces** dès l'origine: les deux sœurs en sont les héritières. La rue des Merciers part de l'angle nord-ouest.

**Trajets**: arrêt « Arcades » à la place: 20 m; aux Halles: 30 m; au Bazar: 40 m; à Galtier: 35 m; aux Puces: 90 m; au cabaret: 80 m; au square: 70 m; aux Escaliers: 60 m.

### 2.4 Les Hauteurs

La colline au nord, avec sa tour de radio, son parc et ses villas aux glycines. La ville s'y repose et s'y raconte des histoires.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `hauteurs-tram` | Arrêt « Hauteurs » (pied du parc) | la conductrice, un banc | l'arrêt est au pied de la colline: il faut grimper | 6 h à minuit |
| `hauteurs-radio` | Tour hertzienne et studios de Radio Hautefonte (studio A, régie, salle des bruitages, discothèque) | **Colombe Ferrasse**, un technicien (petit rôle); l'ancien auteur du feuilleton passe | une antenne doit être haute: on a bâti les studios sous elle | 6 h à 1 h; feuilleton de minuit à 0 h (nuit jouable) |
| `hauteurs-parc` | Parc de la Colline (grandes pelouses, jardin des simples, gloriette) | **Cyprien Aubépin**, jardinier | la ville a fait un parc de ce que la carrière ne voulait plus | toujours |
| `hauteurs-pigeonnier` | Pigeonnier et sa volière de pigeons bagués | Cyprien | les pigeons voyageurs de la Compagnie (rendus à la Ville en 1987) logent dans l'ancien pigeonnier du parc | 7 h à 19 h |
| `hauteurs-belvedere` | Belvédère (table d'orientation, jumelles) | un banc | le point de vue de la ville | toujours |
| `hauteurs-glycines` | Rue des Glycines: la **villa de Saint-Vallier**, le pavillon de **Corbière** (n° 3), la boîte aux lettres jaune du coin | **Éléonore de Saint-Vallier** (villa), **Corbière** (pavillon) | une rue de riches villas et de petits pavillons d'employés, que la colline mélange | toujours |

**Raison de la disposition**: la tour est sur le sommet (60 m au-dessus de l'arrêt), le parc au milieu de la pente, la rue des Glycines à l'ouest. De la rue des Glycines on voit la Gare, ce qui fait de Corbière un voisin de loin du siège où il travaille.

**Trajets**: arrêt « Hauteurs » à la tour: 150 m (1 min 40, en montée); au parc: 40 m; au pigeonnier: 90 m; au belvédère: 130 m; à la rue des Glycines: 100 m.

## 3. Le tramway, trajets et passages

**Les deux lignes** (jeu **Les correspondances**, fichier 02):

| Ligne | Parcours | Sens | Durée par segment | Fréquence |
|---|---|---|---|---|
| A, la **Ceinture** | Gare, Port, Arcades, Hauteurs, Gare | un seul sens (sens des aiguilles d'une montre) | 10 minutes de jeu par segment, tour de 40 minutes | toutes les 12 minutes de 6 h à 22 h; toutes les heures de 22 h à minuit |
| B, la **Rapide** | Gare et Arcades (direct, par le pont de la Mirande) | deux sens | 8 minutes | toutes les 20 minutes de 6 h à 22 h |

**Le sens unique est volontaire.** De la Gare aux Hauteurs, la Ceinture prend 30 minutes; en changeant aux Arcades (Rapide puis Ceinture), 8 plus 3 de correspondance plus 10: 21 minutes plus l'attente. Des Hauteurs à la Gare, un seul segment: 10 minutes. Des Quais à la Gare: 30 minutes (le long tour), ou 10 plus 3 plus 8 en passant par les Arcades (21), ou **5 minutes à pied** par le chemin de halage. Cette asymétrie crée les correspondances intéressantes et les petites tragédies de quartier.

**Tableau des trajets** (minutes de jeu, hors attente):

| De \ vers | Gare | Quais | Arcades | Hauteurs |
|---|---|---|---|---|
| Gare | | 10 (A) | 8 (B) | 21 (B puis A) |
| Quais | 21 (A+B) ou 5 à pied | | 10 (A) | 20 (A) |
| Arcades | 8 (B) | 30 (A) | | 10 (A) |
| Hauteurs | 10 (A) | 20 (A) | 3 à pied par les Escaliers | |

**Deux passages à pied**, hors tramway:

- **Le chemin de halage** (Gare et Quais): 400 m, 4 à 5 minutes, bordé de péniches. On le prend quand on est pressé, ou pour rêver. Il est interdit au tramway par le canal.
- **La montée des Escaliers** (Arcades et Hauteurs): 140 marches, 150 m: 2 minutes 30 en descente, 3 minutes 30 en montée (endurance, Maj).

**Pas de passage Gare vers Arcades ni Quais vers Hauteurs**: ils sont séparés par la voie ferrée et par le canal; il faut le tram.

**Ce qui se voit du tram** (pour la scène de trajet): la tour de l'Horloge depuis les Quais, la Mirande depuis le pont, le canal depuis la Ceinture, les glycines depuis les Hauteurs. Chaque segment a trois phrases de la conductrice, et une affichette d'actualité tirée du courrier.

## 4. L'appartement et son balcon

**Où et pourquoi.** Cité des cheminots, 14 rue de la Lampisterie, **cinquième étage sans ascenseur** (112 marches). La Compagnie loge ses employés au plus près des voies. Le logement est « de fonction »: on le perd si on quitte la Compagnie, ce qui n'arrivera pas. Il se rejoint par une porte qui téléporte à l'intérieur (technique.md, intérieurs): la cage d'escalier est une scène à part (une montée de 20 secondes, commentée par les voisins du palier, passable d'un appui).

**Surface: 70 m²** (cahier 4.2), en six pièces pour un total, 40 % au moins de sol libre:

| Pièce | Surface | Contenu de départ | À décorer |
|---|---|---|---|
| Entrée | 4 m² | patères, tapis usé | oui |
| Séjour et cuisine | 28 m² | cuisine complète de 3 m (plaque, four, évier, plan de travail à deux postes), table de cantine et deux chaises dépareillées | oui |
| Chambre | 16 m² | deux lits de camp (ou un lit double au choix, rangé dans l'inventaire de la maison) | oui |
| Salle d'eau | 6 m² | douche, lavabo, coin toilette | oui |
| Cagibi de l'établi | 10 m² | établi, un coffre de rangement de 20 cases | oui |
| Balcon | 7 m² | quatre jardinières vides, un banc pliant | oui |

Deux coffres de rangement (cuisine et cagibi), un coffre commun branché sur la consigne de la gare: on y accède d'ici comme du guichet.

**Fiche d'inventaire** (clin d'œil de la Compagnie, trouvée dans l'entrée): « Logement de fonction n° 5/14. Mobilier fourni: deux lits, une table, deux chaises, un balai. Le balai a déjà beaucoup servi. »

**Le balcon** (jardinières du balcon, 4 cases, activités 4.7):

- **Ce qu'on y voit**: la vue plongeante sur les douze voies de la gare, la tour de l'Horloge, le tramway n° 1 qui tourne dans la courbe, le dépôt et ses fumées. De loin, la **voie 9 bis**: le petit quai, la douzième horloge arrêtée.
- **Ce qu'on y fait**: planter (capucine, géranium, pensée, basilic, ciboulette, fraisier), arroser (la pluie arrose seule), manger, jouer de la musique (le voisin répond, voir la suite « Le voisin du dessous »), regarder l'autorail de 5 h 12 s'arrêter à la voie 9 bis, une lueur crème, une fois qu'on a fini l'acte 1.
- **Pourquoi une vue sur les voies**: c'est la raison pour laquelle les gardes de ligne logent ici: ils doivent voir leur train.
- **Rencontre**: Lazare tape au plafond de l'étage du dessous (en réalité, il bat la mesure, voir la suite), la concierge monte les lettres (courrier du matin, quand il y en a).
- **Sons**: le tram, le haut-parleur de la gare (assourdi), les cloches de la tour, le vent sur le zinc, la radio d'un voisin (la voix de Colombe).
- **Lumière**: coucher de soleil rasant entre deux cheminées; la nuit, les enseignes des Arcades au loin.

**Mode déco** (touche B): comme à Aubrune, vue du dessus, les deux joueurs en même temps (cahier 4.2). Sols, murs, fenêtres: les murs peuvent changer de papier peint (série « Lampisterie »: papier industriel, « Arcades »: pierre claire, « Pivoine »: motifs fleuris, voir fichier 08).

## 5. Les horaires des commerces

| Commerce | Quartier | Lundi à samedi | Dimanche | Particularités |
|---|---|---|---|---|
| Brasserie du Terminus | Gare | 7 h à 23 h | 7 h à 23 h | service du midi 12 h à 14 h; du soir 19 h à 21 h (semaine) |
| Kiosque de Nanou | Gare | 5 h 30 à 21 h | 6 h à 13 h | dépannage: ticket, pellicule, plan |
| Friterie du Pont-Tournant | Quais | 11 h 30 à 21 h (fermée lundi) | 11 h 30 à 21 h | la friture « du jour » |
| Halle au poisson | Quais | 6 h à 13 h | fermée | achète les prises |
| Bains du Port | Quais | 7 h à 20 h | 7 h à 20 h | bain de minuit le samedi |
| Bazar Pivoine | Arcades | 9 h à 18 h | fermé (sauf braderie) | coups de feu à 12 h et 16 h (jeu **La Vitrine**) |
| Grands Magasins Galtier | Arcades | 9 h à 19 h | fermé | salon de thé jusqu'à 18 h |
| Halles | Arcades | 7 h à 13 h | 7 h à 12 h | un besoin du jour écrit à la craie |
| Brocante de Marcel | Arcades | mardi à samedi 14 h à 18 h | Puces 8 h à 18 h | |
| Cabaret Le Moineau Gris | Arcades | mardi à samedi 20 h à 1 h | fermé | cabaret, duo musical |
| Parfumerie et herboristerie du parc (Cyprien) | Hauteurs | 9 h à 17 h | fermée | savon parfumé, graines de balcon |
| Radio Hautefonte | Hauteurs | 6 h à 1 h | 6 h à 1 h | feuilleton de minuit |

**Raison du dimanche**: une ville ferme son dimanche, hormis ce qui nourrit (Halles le matin, Brasserie, friterie) et ce qui amuse (Puces, cabaret fermé mais bal en fête). Cela donne un jour de repos au commerce, et un jour d'activités ouvertes aux deux joueurs (puces, balades, course de triporteurs en semaine seulement).

## 6. La foule anonyme

Les quatre quartiers ont des **passants composés** depuis le catalogue de pièces: au moins 12 types par quartier, une réplique chacun, jamais deux pareils à l'écran (cahier 4.9). Ils servent aussi de **clients** à la Vitrine et à Midi pile.

| Quartier | Types de passants (exemples) | Où ils se tiennent |
|---|---|---|
| La Gare | voyageur pressé avec une valise, famille à l'arrêt, cheminot de retour, étudiante au cartable, vendeur de billets de loterie | hall, place, arrêt |
| Les Quais | pêcheur au tablier, marinier, grand-mère au cabas, livreur à vélo, gamin à la canne | quai aux Ormes, pont, friterie |
| Les Arcades | couple en promenade, dame à chapeau, flâneur à pipe, lycéenne, cliente de Galtier chargée de cartons | arcades, place, devant les vitrines |
| Les Hauteurs | joggeur, jardinier amateur, vieux monsieur à la canne, étudiant lisant sur un banc, enfants à vélo | parc, rue des Glycines, belvédère |

Les répliques de foule sont écrites au fichier 04 (section 4).

## 7. Ce que le level-designer doit savoir

1. **Deux intérieurs déportés** (`technique.md`, intérieurs): l'appartement et le bureau 512 se posent à l'écart sur la grille et se rejoignent par une porte; le siège, les archives, le dépôt, la brasserie, le Bazar, Galtier, le cabaret et la tour de radio sont des intérieurs de leur quartier.
2. **La tour de l'Horloge** est le repère visible depuis les quatre quartiers: elle doit être posée à la même place dans chaque vue (technique, montage).
3. **Le chemin de halage et la montée des Escaliers** sont des passages entre lieux chargés (deux chargements courts, couverts par une marche de 10 secondes).
4. **Les zones qui s'ouvrent** (cahier 4.10): Hautefonte ne se ferme par aucun verrou après l'acte 1: l'histoire guide, elle n'enferme pas. Le seul lieu fermé au départ est l'étage 5 du siège (par l'ascenseur, pas par l'escalier).
5. **Rien d'inutile**: chaque lieu de cette liste a une raison d'être dans une suite, une activité ou une fête (fichiers 05, 06, 08); sinon on le retire du plan.
