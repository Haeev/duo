# Hautefonte: quartiers et lieux

Auteur: game-designer, 2026-12-04. Liste raisonnée pour le level-designer, qui la mettra en plan (le plan avant le volume: `CLAUDE.md`, « Cohérence du monde »). Pas de carte dessinée ici. Les distances sont des **ordres de grandeur à marche normale** (1,5 m/s, soit 90 m par minute), à confirmer au plan. Hautefonte est **un seul lieu** du jeu, sur une grille de 512 m dont chaque machine charge les tuiles autour de son joueur (ADR 0022, qui remplace le budget de 128 m par quartier): les quatre quartiers en sont des **zones**, pas des lieux chargés à part, et les deux joueurs peuvent être dans deux zones à la fois (correspondances, filatures). On passe d'une zone à l'autre **par le tramway** ou par l'un des deux **passages à pied** décrits en 3.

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
| `gare-voie-9bis` | Voie 9 bis et son petit quai | l'autorail de 5 h 12 et ses pigeons; la douzième horloge arrêtée sur 5 h 12 | la Petite Ligne est la plus modeste des lignes, on lui a donné le dernier quai, tout au bout, derrière la consigne: c'est là qu'on a rangé ce dont on ne voulait plus. La fenêtre du bureau 512 donne sur cette voie (côté cour du siège, qui est voisin de la gare, pas dans la gare); un escalier de secours en fonte descend de la fenêtre au quai, et le sac postal s'y échange, dans les deux sens: le sac descend et remonte au bout d'une corde à poulie fixée sous la fenêtre du 512: Corbière la manœuvre d'en haut, Anatole décroche et raccroche le sac depuis le marchepied | toujours ouverte; l'autorail de 5 h 12 chaque nuit |
| `gare-hall` | Hall de la Gare Centrale | douze horloges, la verrière, le haut-parleur; le guichet de **consigne** (accès au coffre commun, cahier 4.6) | la Gare Centrale est une cathédrale de fer et de verre bâtie pour impressionner: on y entre toujours par le hall | 5 h à minuit |
| `gare-kiosque` | Kiosque à journaux de la place de la Gare | **Nanou Quinton**, la kiosquière | un kiosque à la sortie d'une gare vend ce dont les arrivants ont besoin dans la minute: un plan, un ticket, un journal | 5 h 30 à 21 h |
| `gare-boite-jaune` | Boîte aux lettres jaune de la place de la Gare | personne; Corbière y poste vers 6 h 55, puis entre au siège pour 7 h | la place est la sortie de tout le monde et le siège est à 40 m: c'est la boîte du matin (celle du soir est rue des Glycines, aux Hauteurs) | toujours; levée de 8 h |
| `gare-siege` | Hôtel de la Compagnie (le siège, dix étages; au rez-de-chaussée, la **salle des pas perdus**, où se joue la répétition; au 10e, la **salle du conseil**, ronde, table en fer à cheval) | **Valcourt** (9e étage), **Prudence Lagrange** (hall: guichet des badges, au 2e: service du personnel), **Casimir Lebon** (3e étage: le Service des haltes), **Corbière** (5e: bureau 511; sous-sol: archives; bureau 512, hors annuaire, voir 7) | la Compagnie a bâti son siège contre la gare pour voir ses trains partir de ses fenêtres | lundi au vendredi 8 h 30 à 18 h; samedi 9 h à 12 h; fermé le dimanche |
| `gare-siege-5e` | 5e étage du siège: couloir 501 à 511 | vide, sauf le bureau 511 | l'ascenseur ne s'y arrête plus: on l'a bloqué en 1987 « pour travaux » et personne ne l'a réparé | comme le siège |
| `gare-archives` | Sous-sol: archives, deux salles de lecture (Est et Ouest) et tube pneumatique | **Corbière** | les archives sont au sous-sol pour être à l'abri du feu et des visiteurs | lundi au vendredi 9 h à 17 h; samedi 9 h à 12 h; Corbière y est dès 7 h, hors public |
| `gare-brasserie` | Brasserie du Terminus (salle de 8 tables, passe-plat, cuisine, terrasse) | **Léonce Bardet** et son maître d'hôtel **Hippolyte Lacaze**; **Valcourt** y déjeune de 12 h à 13 h 30 (avec **Tarride** quand il vient); **Jo** y mange à 14 h, avant son service de 15 h | une grande gare a besoin d'une grande brasserie en face: on y mange avant de partir, on y pleure en arrivant | 7 h à 23 h; service du midi 12 h à 14 h (jeu **Midi pile**); service du soir 19 h à 21 h en semaine |
| `gare-cite` | Cité des cheminots, 14 rue de la Lampisterie (cour, escalier, loge de la concierge) | les gardes (cinquième), **Lazare Pinsard** (quatrième), la concierge (petit rôle) | la Compagnie loge ses employés à 90 mètres de la gare, pour qu'ils entendent leur train sans le rater | toujours |
| `gare-dortoir` | Dortoir des cheminots, au rez-de-chaussée de la Cité, 14 rue de la Lampisterie (lits de camp) | les gardes, les premières nuits; agents de passage (petits rôles) | la Compagnie loge ses agents de passage: c'est l'abri des gardes jusqu'au logement de fonction (étape `appartement`, fichier 05) | toujours ouvert; gratuit jusqu'à `appartement` |
| `gare-depot` | Dépôt des locomotives: rotonde, fosses, atelier | **Rosalie Vasseur** (le samedi: elle y dort quand elle est de repos) et Georgette sa locomotive; les parapluies de service du Contrôleur | Rosalie vient de ce dépôt (Aubrune, `rosalie-lettre`): c'est ici que dort le train du samedi | 6 h à 20 h |
| `gare-tram` | Arrêt « Gare » du tramway (lignes A et B), dépôt des trams | **Jo Adjovi** (conductrice de la Ceinture, service de 15 h à la dernière rame; le matin, une autre conductrice), **Isma Keïta** (en visite non autorisée; au dépôt des trams à 16 h) | le tramway se termine là où l'on descend du train; son dépôt est contre le dépôt des locomotives | première rame à 6 h 00; dernière rame de la Ceinture au départ de 23 h 00 (voir 3) |
| `gare-objets-trouves` | Bureau des objets trouvés | un guichetier (petit rôle) | une gare perd quatre cents parapluies par an | lundi au samedi 9 h à 17 h |

**Au sol**: la place de la Gare mesure 50 m sur 40 m, pavée de gris, avec en son centre une borne-fontaine de fonte verte. La tour de l'Horloge domine la place et se voit de tous les quartiers: elle sert de repère au joueur perdu.

**Trajets à pied dans le quartier:** voie 9 bis au hall: 110 m (70 secondes); hall au kiosque: 30 m; hall au siège: 40 m; place à la brasserie: 30 m; place à la Cité: 90 m (1 min); place au dépôt: 120 m par le passage sous les voies (1 min 20); hall à l'arrêt « Gare »: 60 m.

### 2.2 Les Quais

Le canal, la brique, le zinc. Un quartier qui sent la friture et l'encre. On s'y retrouve entre voisins, on y sait tout de tout le monde.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `quais-tram` | Arrêt « Port » | la conductrice, un banc | le tramway longe le canal avant de monter vers les Arcades | Ceinture de 6 h 10 à 23 h 10 (dernière rame) |
| `quais-commissariat` | Commissariat des Quais | **Clémence Aubier** et un brigadier (petit rôle); le perroquet **Colonel** (échappé, il nichait sur les toits des Halles; Aubier l'a récupéré comme témoin) | un commissariat de quartier est près de l'eau: c'est là qu'il se passe le plus de petites histoires (disputes de péniches, objets repêchés) | 8 h à 20 h, la nuit une lampe allumée |
| `quais-bains` | Bains du Port (bassin, douches, vestiaires, salle des bains tièdes) | **Mamadou Keïta** et sa fille de la caisse (petit rôle); **Isma** y est inscrit à contrecœur (rendez-vous aux Bains à midi) | les bains publics sont au bord de l'eau, car on a creusé le canal pour amener l'eau de la rivière, et l'on a bâti dessus | 7 h à 20 h; bain de minuit le samedi 22 h à 23 h 30 |
| `quais-friterie` | Friterie du Pont-Tournant | **Thuy Trần** | la friture du canal se fait là où l'on pêche, sur le pont que l'on tourne pour laisser passer les péniches | 11 h 30 à 21 h; fermée le lundi |
| `quais-ecluse` | Écluse Sainte-Barbe, péniche de l'éclusier, cabane de la Société des pêcheurs | **Éloi Baratier**, son chat Pirate | la plus ancienne écluse du canal, au bout du quartier, avec des coins de pêche | 7 h à 19 h (éclusier), pêche toujours |
| `quais-poisson` | Halle du marché au poisson | un poissonnier (petit rôle) | le poisson arrive par le canal: on le vend où on le sort | 6 h à 13 h; achète les prises des joueurs (08) |
| `quais-imprimerie` | Imprimerie de la Gazette des Quais, garage des triporteurs | **Hector Brunet**, **Clovis Delbecque** et son équipe de porteurs | un journal d'abord imprimé près de l'eau (les presses sont lourdes, la brique les porte); les triporteurs partent de là | 5 h à 18 h; tournée: créneau unique de 6 h à 8 h (voir ci-dessous) |
| `quais-passementerie` | Atelier de passementerie (rubans, galons, glands) | la **passementière** (petit rôle), fournisseuse de rubans d'Odile | un atelier de rubans veut de la place pour ses métiers et un loyer bas: les Quais en ont, et les rubans montent au Bazar en dix minutes de tram | lundi au samedi 9 h à 17 h |
| `quais-foire` | Esplanade de la foire (tir à la ficelle, un petit manège, tables du **Bal des quais**) | un forain (petit rôle) | le canal élargi à cet endroit a laissé une grande esplanade, « l'esplanade des péniches »; elle sert aux fêtes | tir à la ficelle: 14 h à 22 h; fête: dimanche 14 de l'été |
| `quais-circuit` | Circuit des Tanneurs (ruelle en boucle, ancienne tannerie) | Clovis et les triporteurs | une ruelle en boucle de 300 m est une piste de course naturelle: on l'a laissée aux livreurs | samedi 16 h pour la course, quand la Tournée repensée est livrée (fichier 08); entraînement libre |
| `quais-rue-du-port` | Rue du Port: immeubles de logements, école communale | **Prudence** et **Nanou** y logent; **Isma** y va à l'école (8 h) | la rue qui monte de l'arrêt « Port » vers l'imprimerie loge ceux qui travaillent à la Gare sans pouvoir payer les Arcades; l'école est près des Bains, où les enfants déjeunent | toujours; école 8 h à 16 h, lundi au vendredi |
| `quais-peniches` | Quai aux Ormes et péniches amarrées | habitants de péniches (petits rôles) | un quai planté d'ormes: l'ombre du canal | toujours |

**Raison de la disposition**: le canal traverse le quartier d'est en ouest; l'écluse est à l'est (là où l'eau entre), le pont tournant au milieu, les Bains au bord de la Mirande à l'ouest (l'eau y est plus claire); l'imprimerie est au nord (loin de l'humidité du canal, mais près de l'eau pour la livraison du papier).

**Trajets**: arrêt « Port » au commissariat: 35 m; aux Bains: 50 m; à la friterie: 40 m; à l'imprimerie: 60 m; à la passementerie: 55 m; à la rue du Port: 80 m; à l'écluse: 100 m (70 secondes); à l'esplanade: 70 m; au circuit: 120 m.

**La Tournée, parcours** (étape `tournee`, fichier 05). Créneau unique de 6 h à 8 h. Le triporteur part du garage de l'imprimerie, longe le quai aux Ormes (premiers abonnés des péniches), passe le pont tournant, prend le **chemin de halage** (400 m) et arrive place de la Gare, où la boîte jaune est atteinte à 6 h 55 (Corbière y poste puis entre au siège pour 7 h); retour par le halage avant la levée de 8 h. Hors créneau, Clovis: « Demain, six heures, au garage des triporteurs. » La mécanique de la Tournée est marquée « à repenser » (fichier 02): l'histoire la joue en variante scène, et ce parcours en fixe les lieux et les heures.

### 2.3 Les Arcades

La vieille ville, la plus belle, la plus fière, un peu fatiguée. Les arcades abritent les magasins; une place avec une fontaine; deux commerces qui se font face et deux sœurs brouillées depuis trente ans.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `arcades-tram` | Arrêt « Arcades »: deux quais (ligne A au quai 1, ligne B au quai 2) | une conductrice par tram | deux lignes se croisent: la correspondance est ici | Ceinture de 6 h 20 à 23 h 20 (dernière rame); Rapide jusqu'au départ de 21 h 40 |
| `arcades-place` | Place des Arcades, fontaine, orchestre de rue (un accordéoniste) | passants composés | la place est le salon de la ville | toujours |
| `arcades-halles` | Halles couvertes: primeur et crémerie | **Raymonde Fauvel**, deux autres étals (petits rôles: boucher, poissonnier de la halle) | un marché couvert est bâti à côté d'une place pour garder le marché quand il pleut | lundi au samedi 7 h à 13 h; dimanche 7 h à 12 h |
| `arcades-bazar` | Bazar Pivoine, rue des Merciers (une vitrine, un grand comptoir, une réserve, un logement au-dessus) | **Odile Pivoine**, l'apprentie **Philomène** (dès la 3e étoile) | un bazar est un magasin de tout, bâti par un père qui voulait vendre « de la ficelle aux cartes postales »; il est dans la rue des merciers parce que c'est la seule rue qu'il connaissait | lundi au samedi 9 h à 18 h; fermé le dimanche, sauf braderie |
| `arcades-galtier` | Grands Magasins Galtier (4 étages, escalier central, ascenseur à cage de verre, salon de thé) | **Hortense Galtier**, vendeurs (petits rôles) | un grand magasin occupe la face sud de la place, là où le soleil tombe sur ses vitrines | lundi au samedi 9 h à 19 h; dimanche fermé |
| `arcades-belair` | Bureau de Belair Promotion (premier étage d'un immeuble de la place; une salle, la maquette entière du quartier à vendre sous cloche) | **Bastien Tarride** | un promoteur loue un étage sur la place la plus chère, pour être vu de ceux qui vendent. Tarride vient au déjeuner de Valcourt avec un coin de maquette; la maquette entière reste ici: après le vote, il y invite les gardes et leur offre la jumelle de sa petite locomotive (scène `tarride-locomotive`, fichiers 05 `apres-vote` et 07) | 9 h à 17 h, lundi au vendredi |
| `arcades-puces` | Cour des Anciens Abattoirs: les **Puces du dimanche**, brocante de Marcel | **Marcel Abitbol** (toute la semaine à sa brocante, le dimanche aux Puces) | un abattoir vide a une cour, des auvents et des crochets: parfait pour une brocante | brocante: mardi au samedi 14 h à 18 h; Puces: dimanche 8 h à 18 h |
| `arcades-cabaret` | Cabaret Le Moineau Gris, passage des Lampions (salle de 60 places, scène, cave) | **Zita Marchetti**; au piano, « Monsieur Éd. », c'est-à-dire **Édouard Lamy** (habitant secondaire, fichier 04) | un cabaret est dans un passage couvert: on y rentre sans être vu, on en sort tard | mardi au samedi 14 h à 1 h (Zita et la cave dès 14 h, entrée par la cave; salle et spectacle à 20 h) |
| `arcades-square` | Square du Chardon et sa statue articulée (**la Gantière**) | un banc, un petit manège de pigeons | une statue-enseigne d'un ancien gantier, laissée au square quand le magasin a fermé | toujours |
| `arcades-escaliers` | Pied de la montée des Escaliers vers les Hauteurs (140 marches) | un marchand de glaces l'été (petit rôle) | la vieille ville est à flanc de colline: on monte par un escalier à rampe de fonte | toujours |

**Raison de la disposition**: Galtier et le Bazar se font face sur la place, de part et d'autre de la fontaine (le Bazar au nord, Galtier au sud), parce qu'Hortense a bâti Galtier en face du Bazar paternel, sur un ancien entrepôt: les deux sœurs se voient chaque matin de leur vitrine. La rue des Merciers part de l'angle nord-ouest.

**Trajets**: arrêt « Arcades » à la place: 20 m; aux Halles: 30 m; au Bazar: 40 m; à Galtier: 35 m; à Belair Promotion: 45 m; aux Puces: 90 m; au cabaret: 80 m; au square: 70 m; aux Escaliers: 60 m.

### 2.4 Les Hauteurs

La colline au nord, avec sa tour de radio, son parc et ses villas aux glycines. La ville s'y repose et s'y raconte des histoires.

| Identifiant | Lieu | Qui y vit ou y travaille | Pourquoi il est là | Horaires |
|---|---|---|---|---|
| `hauteurs-tram` | Arrêt « Hauteurs » (pied du parc) | la conductrice, un banc | l'arrêt est au pied de la colline: il faut grimper | Ceinture de 6 h 30 à 23 h 30 (dernière rame) |
| `hauteurs-radio` | Tour hertzienne et studios de Radio Hautefonte (studio A, régie, salle des bruitages, discothèque) | **Colombe Ferrasse**, un technicien (petit rôle) | une antenne doit être haute: on a bâti les studios sous elle | 6 h à 1 h; bulletin météo de Colombe à 7 h; feuilleton à minuit (nuit jouable) |
| `hauteurs-parc` | Parc de la Colline (grandes pelouses, jardin des simples, gloriette) | **Cyprien Aubépin**, jardinier; **Valcourt** habite à l'orée du parc, côté arrêt (pas rue des Glycines) | la ville a fait un parc de ce que la carrière ne voulait plus; Valcourt rentre par la Ceinture et n'a que quelques pas depuis l'arrêt | toujours |
| `hauteurs-pigeonnier` | Pigeonnier et sa volière de pigeons bagués | Cyprien | les pigeons voyageurs de la Compagnie (rendus à la Ville en 1987) logent dans l'ancien pigeonnier du parc | 7 h à 19 h |
| `hauteurs-belvedere` | Belvédère (table d'orientation, jumelles) | un banc | le point de vue de la ville | toujours |
| `hauteurs-glycines` | Rue des Glycines: la **villa de Saint-Vallier**, le pavillon de **Corbière** (n° 3), la **maison d'Édouard Lamy** (à deux maisons de celle d'Édith), la boîte aux lettres jaune du coin (celle du soir: Cyprien y voit le manteau gris poster après 22 h 18) | **Éléonore de Saint-Vallier** (villa; dans son jardin de 10 h à 12 h), **Corbière** (pavillon), **Édouard** (il rentre du cabaret après 1 h) | une rue de riches villas et de petits pavillons d'employés, que la colline mélange | toujours |
| `hauteurs-herboristerie` | Parfumerie et herboristerie du parc, au bord du jardin des simples | une herboriste (petit rôle); **Cyprien** y porte les simples de son jardin | les simples poussent au parc: on les vend à côté, en savons et en sachets; c'est la seconde source de savon parfumé (fichier 05) et la boutique des graines de balcon (fichier 08, 5.8) | lundi au samedi 9 h à 17 h |
| `hauteurs-valcourt` | Maison de Valcourt, à l'orée du parc, côté arrêt | **Valcourt** (le soir et le dimanche; un lumignon à sa fenêtre, voir son secret au fichier 04) | un directeur qui rentre par la Ceinture loge à quelques pas de l'arrêt; le lumignon à la fenêtre se voit depuis le parc | toujours (Valcourt y est de 19 h 30 à 7 h et le dimanche) |
| `hauteurs-maison-edith` | Maison d'Édith Sauvage, sous les glycines, à deux maisons de celle d'Édouard Lamy | **Édith Sauvage** (ancienne voix de Mme Valentine, connue d'Édouard); **Édouard** voisin, qui lui écrit la nuit « pour la réentendre lire » | Édith lit le journal à voix haute chaque matin; Édouard s'est installé près d'elle: la rue des Glycines réunit ceux qui se parlent par lettres | 8 h à 20 h |

**Raison de la disposition**: la tour est sur le sommet (60 m au-dessus de l'arrêt), le parc au milieu de la pente, la rue des Glycines à l'ouest. De la rue des Glycines on voit la Gare, ce qui fait de Corbière un voisin de loin du siège où il travaille.

**Trajets**: arrêt « Hauteurs » à la tour: 150 m (1 min 40, en montée); au parc: 40 m; au pigeonnier: 90 m; à l'herboristerie: 60 m; au belvédère: 130 m; à la rue des Glycines: 100 m (la maison d'Édith, 120 m); à la maison de Valcourt: 70 m.

## 3. Le tramway, trajets et passages

**Les deux lignes** (jeu **Les correspondances**, fichier 02):

| Ligne | Parcours | Sens | Durée par segment | Fréquence |
|---|---|---|---|---|
| A, la **Ceinture** | Gare, Port, Arcades, Hauteurs, Gare | un seul sens (sens des aiguilles d'une montre) | 10 minutes de jeu par segment, tour de 40 minutes | départs de la Gare à h 00, h 12, h 24, h 36 et h 48 de 6 h à 22 h (dernier départ du rythme de 12 minutes: 22 h 00), puis 23 h (dernière rame); passage au Port à +10 min, aux Arcades à +20, aux Hauteurs à +30, retour à la Gare à +40 |
| B, la **Rapide** | Gare et Arcades (direct, par le pont de la Mirande) | deux sens | 8 minutes | départs de la Gare et des Arcades à h 00, h 20 et h 40 de 6 h à 22 h (derniers départs à 21 h 40) |

**Correspondance minimale** aux Arcades, de la Rapide (quai 2) à la Ceinture (quai 1): 3 minutes. Après 22 h, plus de Rapide: la Ceinture seule.

**Rame supprimée** (ligne imprimée au bas de l'Indicateur, sans jour de semaine): « La Ceinture de 21 h 12 est supprimée jusqu'à nouvel ordre (le pont tournant s'ouvre à 21 h 20 pour la péniche de nuit). » Il n'y a donc aucun passage au Port à 21 h 22, aux Arcades à 21 h 32 ni aux Hauteurs à 21 h 42. Le pont est le **pont tournant des Quais** (pas le pont de la Mirande, que prend la Rapide): il s'ouvre chaque soir de 21 h 20 à 21 h 30 pour la péniche de nuit, et la seule rame qui l'atteindrait pendant ce temps est supprimée; celles de 21 h 00 (au Port à 21 h 10) et de 21 h 24 (au Port à 21 h 34) passent pont fermé.

**Vérifié sur la grille** (énigme des alibis, fichier 05): Rapide de 21 h 20 à la Gare, Arcades à 21 h 28, rien à 21 h 32, Ceinture de 21 h 44 (partie de la Gare à 21 h 24), Hauteurs à 21 h 54: 16 minutes d'attente. Ceinture de 21 h 48 de la Gare, Hauteurs à 22 h 18 (talon de Jo). La Ceinture de 21 h 12 (alibis de Corbière et de Casimir) n'a jamais existé ce soir-là.

**Le sens unique est volontaire.** De la Gare aux Hauteurs, la Ceinture prend 30 minutes; en changeant aux Arcades (Rapide puis Ceinture), 8 plus 3 de correspondance plus 10: 21 minutes plus l'attente. Des Hauteurs à la Gare, un seul segment: 10 minutes. Des Quais à la Gare: 30 minutes (le long tour), ou 10 plus 3 plus 8 en passant par les Arcades (21), ou **5 minutes à pied** par le chemin de halage. Cette asymétrie crée les correspondances intéressantes et les petites tragédies de quartier.

**Tableau des trajets** (minutes de jeu, hors attente):

| De \ vers | Gare | Quais | Arcades | Hauteurs |
|---|---|---|---|---|
| Gare | | 10 (A) | 8 (B) | 21 (B puis A) |
| Quais | 21 (A+B) ou 5 à pied | | 10 (A) | 20 (A) |
| Arcades | 8 (B) | 18 (B puis A) | | 10 (A) |
| Hauteurs | 10 (A) | 20 (A) | 2 min 30 à pied par les Escaliers | |

**Deux passages à pied**, hors tramway:

- **Le chemin de halage** (Gare et Quais): 400 m, 4 à 5 minutes, bordé de péniches. On le prend quand on est pressé, ou pour rêver. Il est interdit au tramway par le canal.
- **La montée des Escaliers** (Arcades et Hauteurs): 140 marches, 150 m: 2 minutes 30 en descente, 3 minutes 30 en montée (endurance, Maj).

**Pas de passage Gare vers Arcades ni Quais vers Hauteurs**: ils sont séparés par la voie ferrée et par le canal; il faut le tram.

**Retour de nuit.** Après la dernière rame de la Ceinture (départ de la Gare à 23 h, Arcades à 23 h 20, Hauteurs à 23 h 30), il n'y a plus de tram, et aucun passage à pied des Arcades ou des Hauteurs vers la Gare. Les joueurs encore dehors (feuilleton de minuit, `le-direct` jusqu'à 0 h 20, `trois-poses` jusqu'à 0 h 30, cabaret jusqu'à 1 h) **dorment sur place**: canapé du studio de la radio (Hauteurs) et banquette de la loge du Moineau Gris (Arcades). Comme au lit de l'appartement, le sommeil passe à 6 h, sans pénalité et sans rien de rare perdu, et la première rame du matin les ramène. Depuis les Quais, la Gare reste à 5 minutes à pied par le halage. De la voie 9 bis, la Cité des cheminots se rejoint à pied par la rue de la Lampisterie (environ 200 m).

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
| Brasserie du Terminus | Gare | 7 h à 23 h | 7 h à 23 h | service du midi 12 h à 14 h; du soir 19 h à 21 h (semaine); Valcourt 12 h à 13 h 30, Jo à 14 h |
| Kiosque de Nanou | Gare | 5 h 30 à 21 h | 6 h à 13 h | dépannage: ticket de la Ceinture (0,50 €), plan |
| Friterie du Pont-Tournant | Quais | 11 h 30 à 21 h (fermée lundi) | 11 h 30 à 21 h | la friture « du jour » |
| Halle au poisson | Quais | 6 h à 13 h | fermée | achète les prises |
| Bains du Port | Quais | 7 h à 20 h | 7 h à 20 h | bain de minuit le samedi |
| Bazar Pivoine | Arcades | 9 h à 18 h | fermé (sauf braderie) | coups de feu à 10 h 30 et 16 h (jeu **La Vitrine**) |
| Grands Magasins Galtier | Arcades | 9 h à 19 h | fermé | salon de thé jusqu'à 18 h |
| Halles | Arcades | 7 h à 13 h | 7 h à 12 h | un besoin du jour écrit à la craie |
| Belair Promotion | Arcades | 9 h à 17 h (lundi au vendredi) | fermé | la maquette entière |
| Atelier de passementerie | Quais | 9 h à 17 h | fermé | fournisseuse de rubans d'Odile |
| Brocante de Marcel | Arcades | mardi à samedi 14 h à 18 h | Puces 8 h à 18 h | |
| Cabaret Le Moineau Gris | Arcades | mardi à samedi 14 h à 1 h (Zita et la cave dès 14 h, salle et spectacle à 20 h) | fermé | cabaret, duo musical |
| Parfumerie et herboristerie du parc (Cyprien) | Hauteurs | 9 h à 17 h | fermée | savon parfumé, graines de balcon |
| Radio Hautefonte | Hauteurs | 6 h à 1 h | 6 h à 1 h | bulletin météo à 7 h; feuilleton à minuit |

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

1. **Deux intérieurs déportés** (`technique.md`, intérieurs): l'appartement et le bureau 512 se posent à l'écart sur la grille et se rejoignent par une porte (le 512 a aussi sa **fenêtre** sur la voie 9 bis: l'escalier de secours en fonte la relie au petit quai, Corbière y entre la nuit, et le sac postal s'y échange avec Anatole resté sur le marchepied: le sac descend et remonte au bout d'une corde à poulie fixée sous la fenêtre du 512: Corbière la manœuvre d'en haut, Anatole décroche et raccroche le sac depuis le marchepied; le plan doit montrer fenêtre, poulie, escalier et quai à l'échelle); le siège, les archives, le dépôt, la brasserie, le Bazar, Galtier, le cabaret et la tour de radio sont des intérieurs de leur quartier.
2. **La tour de l'Horloge** est le repère visible depuis les quatre zones: c'est un seul objet du lieu unique.
3. **Le chemin de halage et la montée des Escaliers** sont des passages entre zones d'un même lieu: aucun chargement, les tuiles se chargent en marchant (ADR 0022).
4. **Les zones qui s'ouvrent** (cahier 4.10): Hautefonte ne se ferme par aucun verrou après l'acte 1: l'histoire guide, elle n'enferme pas. Le seul lieu fermé au départ est l'étage 5 du siège (par l'ascenseur, pas par l'escalier).
5. **Rien d'inutile**: chaque lieu de cette liste a une raison d'être dans une suite, une activité ou une fête (fichiers 05, 06, 08); sinon on le retire du plan.
