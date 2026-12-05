# Hautefonte: le ressenti de la métropole

Auteur: directeur artistique, 2026-12-05. Demande du client (2026-12-05): « le chapitre deux est une métropole et doit se ressentir comme telle ». Ce fichier dit ce qui fait qu'Hautefonte **se ressent** comme une grande ville après le bourg d'Aubrune, pour deux joueurs, **à la caméra réelle du jeu**; il donne pour chaque pilier un critère vérifiable, les pièges, les ruses bon marché, ce qui manque ou contredit ce ressenti dans les dossiers, et la liste des assets et des sons par priorité. Il complète `01-vision.md`, `03-quartiers-et-lieux.md`, `08-vie-quotidienne.md`, la bible artistique (3.1) et `son.md`, sans les modifier. Statut: **proposition**, à valider par le manager.

Sources lues: `01-vision.md`, `03-quartiers-et-lieux.md`, `04-habitants.md` (section 4), `05-suite-principale.md` (étape `arrivee`), `08-vie-quotidienne.md`, `bible-artistique.md`, `son.md`, `technique.md` (3.5), `budget-tuiles-2026-12-05.md`, ADR 0022 et 0023, `cahier-des-charges.md` (4.9, 6.5, 7), revues du 2026-12-05, réglages de caméra du code (`src/rendu/encre/reglages.ts`, `src/rendu/reglages.ts`), captures `captures/ensemble-rue-du-bourg.png`, `ensemble-maison-dehors.png`, `ensemble-quai-nuit.png`.

## 0. Ce que la caméra permet, et ce qu'elle interdit

Tout ce qui suit part de la vraie caméra, pas d'une caméra de film.

| Réglage (code, `INK_SETTINGS.camera` sur `RENDER_SETTINGS.camera`) | Valeur |
|---|---|
| Projection | orthographique: pas d'horizon, pas de point de fuite, un objet lointain est aussi grand qu'un proche |
| Plongée | 50 degrés au zoom de jeu et au-delà, 35 degrés au plus proche |
| Largeur de vue au sol | 18 m par défaut, de 6 à 28 m |
| Fenêtre du PC de référence | 1536 x 864 points (16/9) |

Conséquences chiffrées au zoom de jeu (18 m): la vue couvre 10,1 m de haut dans son plan, soit **13,2 m de sol en profondeur** et environ 240 m² de sol. Un mètre vertical vaut 0,64 m à l'écran (6,4 % de la hauteur, 55 points). Donc:

| Objet | Hauteur réelle | Part de la hauteur de l'écran (18 m) | (28 m) |
|---|---|---|---|
| Personnage adulte | 1,70 m | 11 % (environ 93 points) | 7 % |
| Maison d'Aubrune à un étage, faîtage | 8 à 9 m | 50 à 57 % | 33 à 37 % |
| Rez-de-chaussée commercial de ville | 4,2 m | 27 % | 17 % |
| Immeuble de rue à cinq niveaux (rez-de-chaussée et quatre étages), corniche | 17 m | **108 %**: il sort du cadre | 69 % |
| Siège de la Compagnie, dix étages | 36 m | 2,3 écrans | 1,5 écran |
| Tour de l'Horloge | 50 m environ | 3,2 écrans | 2 écrans |

Trois lois en découlent, et elles commandent tout le reste:

1. **La verticalité ne se voit pas en entier, elle se devine.** Une façade de ville sort du cadre par le haut: on n'en voit jamais le toit quand elle nous fait face. C'est exactement l'effet recherché (à Aubrune on voit les toits, à Hautefonte on ne les voit plus), à condition de le montrer par ce qui reste dans le cadre: le pied des façades, les ombres portées, les enseignes, les fils.
2. **Un repère lointain est invisible.** En orthographique, une tour située devant la caméra n'entre jamais dans la vue, et une tour située derrière n'y montre son sommet que si elle est à moins d'environ sa propre hauteur (49 m pour une tour de 50 m), où elle est d'ailleurs effacée parce qu'elle cache le joueur. « La tour de l'Horloge se voit de tous les quartiers » (03, l.42) est faux à cette caméra: il faut d'autres moyens (son, ombre, carte, scènes).
3. **Une façade côté caméra cache tout.** Un immeuble de 17 m entre la caméra et le joueur couvre toute la hauteur de l'écran. Aujourd'hui il s'efface en fondu d'opacité (`src/rendu/fondu.ts`, capture `ensemble-maison-dehors.png`: le pignon effacé couvre un tiers de l'image). Dans une rue de ville, ce sera le cas presque partout: c'est le premier risque de lisibilité et de coût par point (section 4).

## 1. Les piliers du ressenti

Sept piliers. Pour chacun: les moyens en image, en son, en règles de jeu et en mise en scène à deux, puis le critère vérifiable (repris en section 3).

### 1.1 Échelle et verticalité face à la caméra

**Intention.** On passe d'un bourg qu'on domine du regard à une ville qui nous dépasse: on lève les yeux sans pouvoir voir le haut.

- **Image.**
  - Gabarit de rue: rez-de-chaussée commercial de 4,2 m, étages de 3,2 m, corniche marquée au-dessus du deuxième et du dernier étage. Quatre étages au moins sur les rues de la Gare et des Arcades, trois aux Quais, deux ou trois aux Hauteurs (villas). Rues principales de 14 à 18 m de façade à façade, ruelles de 6 à 8 m, places de 40 à 50 m (la place de la Gare fait 50 x 40 m, 03 l.42).
  - **Le pied des façades porte tout le détail**: vitrines, portes, rideaux métalliques, stores, plaques, numéros. Le haut des façades est calme et répété (fenêtres peintes dans la texture), il sort du cadre.
  - **Les ombres de ce qu'on ne voit pas**: les étages hors du cadre et les étages coupés devant le joueur continuent de porter leur ombre (maillages « ombre seule », déjà employés pour la végétation: `budget-tuiles-2026-12-05.md`). De 9 h à 17 h, les rues principales sont des couloirs à moitié dans l'ombre; la limite d'ombre, nette et encrée, court en diagonale sur les pavés et monte sur la façade d'en face. C'est le signe le plus fort de la hauteur, et il ne coûte que l'ombre déjà calculée.
  - **Ce qui dépasse des façades et se voit d'en haut**: stores rouges en saillie (1,2 à 2 m), enseignes en drapeau perpendiculaires, balcons filants du deuxième et du cinquième, fils du tramway tendus d'une façade à l'autre (rosaces scellées dans le mur, jamais un fil qui flotte), lampes suspendues au-dessus des carrefours. Vu du dessus, ce sont ces objets qui disent « rue de ville ».
  - **Coupe pochée** plutôt que fondu pour les immeubles côté caméra (section 4.2): l'immeuble est tranché au-dessus du rez-de-chaussée, la tranche est remplie d'encre plate avec ses hachures, comme une coupe de dessin d'architecte. On voit alors son rez-de-chaussée et l'épaisseur de ses murs, et l'on sent qu'il continue au-dessus.
- **Son.** Réverbération de rue: les pas, les voix et la sonnette du tram ont une réflexion courte (40 à 80 ms) entre façades, absente à Aubrune. Les cloches de la tour arrivent de haut et de loin.
- **Règles.** Les adresses ont un étage (« 14 rue de la Lampisterie, cinquième »). L'appartement est au cinquième sans ascenseur (112 marches, 03 l.151), le siège a dix étages et un ascenseur qui saute le cinquième. Monter coûte du temps, descendre en coûte moins: l'étage devient une distance.
- **À deux.** Dans le siège, l'un prend l'ascenseur, l'autre l'escalier: petite course, l'escalier gagne aux étages bas. Sur le balcon, l'un hèle l'autre resté dans la cour: l'onomatopée du joueur du dessus apparaît au bord haut de l'écran de celui d'en bas (repère de l'autre joueur, `interface.md` l.73).

### 1.2 Densité

**Intention.** Il n'y a plus de vide: chaque mètre carré est bâti, pavé, meublé, utilisé.

- **Image.**
  - Sol entièrement minéral dans la Gare et les Arcades: pavés, dalles de trottoir, bordures cernées, rails encastrés, caniveaux, plaques d'égout, passages piétons à clous. L'herbe n'existe qu'en carrés au pied des arbres d'alignement, au square et aux Hauteurs.
  - Mobilier de rue tous les 6 à 10 m: réverbères (tous les 20 à 25 m), bancs, colonnes d'affichage, bornes-fontaines, kiosques, grilles d'arbres, poteaux d'arrêt, porte-vélos, terrasses de café (tables rondes, chaises de bistrot, vues du dessus).
  - Bâti continu: les façades se touchent, angles en pan coupé. Pas de jardin entre deux immeubles; les cours sont fermées par des portes cochères.
- **Son.** Plusieurs sources à la fois, jamais une seule: un tram, une terrasse, une vitrine qu'on ouvre, un livreur. La rumeur de fond ne s'arrête jamais entre 6 h et 23 h.
- **Règles.** Un commerce ou un service toutes les deux ou trois portes. Les commerces ouverts se reconnaissent de la rue (vitrine éclairée, store baissé, porte ouverte): la ville se lit d'un coup d'œil.
- **À deux.** Séparés de 20 m, on ne se voit plus (un pâté de maisons): on se donne des repères de rue (« devant le store rouge, à côté de la colonne »). Le mobilier et les enseignes servent de vocabulaire commun.

### 1.3 Foule et anonymat

**Intention.** Des gens partout, qui ne nous connaissent pas, ne nous attendent pas et ne s'arrêtent pas pour nous. Au fil de l'histoire, la ville apprend notre nom.

- **Image.**
  - Une **foule de passants composés** (cahier 4.9), en deux classes: les **passants proches** (dans la vue), assemblés depuis le catalogue, et les **groupes de fond** (quai d'en face, file à l'arrêt, terrasse) qui bougent sur place.
  - Les passants marchent plus vite que les habitants d'Aubrune (1,6 à 1,9 m/s contre 1,4, `src/simulation/habitants/reglages.ts`) et même que les joueurs au pas (1,5 m/s): ils les doublent. Ils vont en flux: deux sens sur chaque trottoir, des files qui se forment deux minutes avant le tram, des grappes aux passages piétons.
  - Palette « foule » plus terne que les habitants écrits: le joueur, puis l'habitant écrit, puis le passant, dans cet ordre de lisibilité (4.3).
  - Les jours de pluie, **une mer de parapluies vue du dessus** (le chapeau du passant devient un disque de parapluie): image de ville immédiate, presque gratuite.
- **Son.** Le **brouhaha est fait de babil**: le babil des passants (notes sur timbres d'instruments, `son.md`, Babil) mêlé, filtré et réverbéré, devient la rumeur des voix. C'est la signature sonore de la ville, et elle reste dans la langue du jeu (aucune voix humaine enregistrée). Pas de foule: pas multiples et désordonnés, talons, valises à roulettes non (l'époque n'en a pas), cannes, chariots.
- **Règles.**
  - **Anonymat**: un passant ne salue pas, ne s'arrête pas, répond une phrase sans s'arrêter (« par-dessus l'épaule ») et continue. Un habitant écrit se reconnaît à ce qu'il s'arrête.
  - **Courir dans la foule**: à l'heure de pointe, couper un flux en courant fait dire « Pardon ! » (onomatopée) et ralentit 0,5 s; jamais de blocage, jamais de chute.
  - **La ville apprend votre nom** (pilier « une ville qui se relève », 01 l.84): une part croissante des répliques de passants parle des gardes à mesure que l'histoire avance (« Ce sont eux, les gardes de la Petite Ligne ? »). On mesure le chemin parcouru à la façon dont la foule nous regarde: c'est le repeuplement propre à la ville.
- **À deux.** Se perdre et se retrouver: dans la foule de midi, retrouver l'autre est un petit jeu, jamais une corvée (anneau au sol, écusson, repère de bord d'écran et coup d'œil G). Filature (02): l'un suit un passant, l'autre coupe par une rue parallèle.

### 1.4 Circulation et transports

**Intention.** La ville est un mécanisme qui tourne sans nous: trams, trains, péniches, livreurs passent à l'heure, qu'on soit là ou non.

- **Image.**
  - **Le tram qui passe** est le signe le plus fort de la métropole à cette caméra: une motrice de 12 m occupe les deux tiers de la largeur de l'écran au zoom de jeu, plus que tout ce qu'Aubrune montre en mouvement hors du train. Rails encastrés, perche, fils, abri à chaque arrêt, plaque de ligne (A Ceinture, B Rapide) lisible en grosses lettres du lettrage du studio.
  - **Les trains de la gare**: rames de banlieue qui entrent et sortent des douze voies, visibles depuis la voie 9 bis, la place, le balcon. Une rame de quatre voitures (80 m) qui défile à quelques mètres du joueur dure plusieurs secondes à l'écran: c'est l'échelle de la gare.
  - Véhicules de service sur trajets fixes: triporteurs, vélos, charrette des Halles, fourgon postal, péniches sur le canal, pont tournant qui pivote à heure fixe.
  - La nuit, la perche du tram crache une petite étincelle bleue-blanche aux aiguillages: l'un des rares effets saturés de la ville.
- **Son.** Grincement dans la courbe, roulement sur joints, sonnette à deux notes (sol, mi: le « ding » de Jo, 01 l.17), claquement de perche, sifflets de manœuvre, annonce du haut-parleur.
- **Règles.**
  - Le tram suit son horaire (03, section 3) et sa pose est **une fonction de l'heure**, comme le train d'événement d'Aubrune (`src/simulation/vehicules/README.md`, « Trains »): rien à transmettre par le réseau, même image chez les deux joueurs.
  - Il cède aux joueurs comme la draisine (freinage doux, coup de sonnette, `passants.ts`): jamais de choc. Mais il coupe la rue: traverser derrière lui coûte quelques secondes. La ville impose son rythme.
  - Les passants font la queue à l'arrêt avant chaque passage: le joueur voit l'heure du tram dans la foule avant de la lire sur l'Indicateur.
- **À deux.** Un tram qui passe entre les deux joueurs les sépare six secondes. On peut monter dans deux trams différents et se raconter ce qu'on voit (02, correspondances; 08, Tram des Lumières).

### 1.5 Bruit et rythme

**Intention.** Le temps de la ville est découpé: pointes, midi, fermeture, dernière rame. Le bourg vit au soleil, la ville vit à l'horloge.

- **Image.** La densité de foule et de véhicules suit une **courbe horaire par quartier** (section 3, critère C5): livraisons à l'aube, pointe du matin, creux, midi, pointe du soir, sortie des spectacles, nuit vide. Les rideaux métalliques se lèvent à l'ouverture et se baissent à la fermeture des commerces (horaires de 03, section 5).
- **Son.**
  - **Une seule valeur de densité** par quartier et par heure pilote à la fois le nombre de passants et le niveau de la rumeur: ce qu'on voit et ce qu'on entend ne se contredisent jamais.
  - **Le carillon de la tour de l'Horloge** sonne les quarts et les heures, entendu dans tout le lieu, placé dans l'espace (on sait de quel côté est la tour en l'écoutant): c'est le repère que la caméra ne peut pas donner (0, loi 2). À midi, toutes les cloches et le haut-parleur de la gare en même temps.
  - **Musique de ville**: une couleur d'instruments propre (piano droit de brasserie, contrebasse pizzicato, clarinette, accordéon de rue diégétique aux Arcades, balais, machine à écrire et sonnette de tram comme percussions), tempo plus vif qu'à Aubrune (100 à 140 à la noire). À fixer par le sound-designer dans un document sonore de Hautefonte (5, point 11).
  - **La ville est bruyante à l'écran, pas dans la pièce**: les deux joueurs se parlent à voix haute dans la même pièce. La rumeur reste sous le niveau des effets, et la bande de la parole (1 à 4 kHz) est creusée dans le brouhaha.
- **Règles.** Les horaires sont des règles (commerces, trams, archives, siège): « être au bon endroit à la bonne minute » est le jeu de la ville (01 l.29).
- **À deux.** Midi pile (02): le coup de feu de la brasserie tombe sur la pointe de midi, quand la place est pleine. On le sent avant d'y être.

### 1.6 Lumière de jour et de nuit

**Intention.** De jour, des contrastes francs (pierre claire en plein soleil, rues à moitié dans l'ombre). De nuit, une ville qui ne s'éteint pas: des centaines de petites lumières au lieu des quelques flaques d'Aubrune.

- **Image, jour.** Palette de la bible (pierre blonde, brique, zinc, fonte verte, pavés, stores rouges, enseignes moutarde: `nuancier-v02.json`, `lieux.hautefonte`). Les échelles de tons seules ne suffisent pas au « contraste plus fort » de la bible (3.1): pierre blonde de L* 76 à 54 (22 points), à peine plus que le crépi d'Aubrune (81 à 60). Le contraste vient donc de la lumière et de la répartition: grands aplats d'ombre portée nets, fonte verte et brique sombres (L* 22 à 46) au pied des murs, stores et enseignes en accents. Ombres portées des immeubles longues et nettes, hachures au pied des murs (bible 3.3).
- **Image, crépuscule et nuit.**
  - **Fenêtres allumées par la texture**: le canal alpha de la texture des étages porte, fenêtre par fenêtre, un seuil d'allumage; une seule valeur par lieu et par heure décide lesquelles sont éclairées. Les fenêtres s'allument une à une au crépuscule et s'éteignent une à une après 23 h, sans aucun appel de dessin ni lumière en plus.
  - **Enseignes et vitrines en émission** (bible 3.1). Règle lisible: **une enseigne allumée, c'est un commerce ouvert**. La lumière dit l'horaire.
  - **Flaques au sol**: réverbères et vitrines. Au lieu de multiplier les décalques additifs (une couche transparente chacun), une **carte de lumière par tuile** (un texel par 50 cm) lue une fois par le nuanceur du sol: autant de flaques qu'on veut pour le même coût. À faire mesurer par le tech-artist contre les décalques.
  - Vignette de 30 % (bible) de jour comme de nuit: la nuit de ville n'est pas plus sombre au bord, elle est plus constellée.
- **Son.** La nuit, la rumeur baisse de 8 à 10 dB, il reste un tram, une radio par une fenêtre, le cabaret, l'eau du canal, une arroseuse de rue à 4 h.
- **Règles.** Les quartiers ont leur couleur de nuit: Gare blanche et froide (quais), Arcades ambre et rouge (vitrines), Quais jaunes et rares (lampes de péniche), Hauteurs sombres et vertes (parc).
- **À deux.** La flaque de lumière de chaque joueur (bible 2.10) reste, plus petite: dans une ville éclairée, on se retrouve à l'anneau et à la flaque.

### 1.7 Contraste voulu avec Aubrune, dès la sortie de la gare

Le contraste se fabrique en changeant **tout en même temps** au même instant, et il se mesure d'un lieu à l'autre (critère C7).

| Levier | Aubrune | Hautefonte |
|---|---|---|
| Sol à l'écran | herbe, terre, quelques pavés | pavés, dalles, rails; herbe sous 5 % |
| Façade visible | entière, toit compris | coupée par le cadre, toit jamais vu en face |
| Personnes à l'écran (zoom de jeu, jour) | 1 à 3 | 8 à 28 selon l'heure et le quartier |
| Vitesse des gens | 1,4 m/s, les joueurs doublent les habitants | 1,6 à 1,9 m/s, les passants doublent les joueurs au pas |
| Mouvement mécanique | le train, la draisine | tram, rames de banlieue, péniches, livreurs, pont tournant |
| Teinte d'ambiance | crème chaude, vignette 10 % | pierre et zinc, contraste fort, vignette 30 % |
| Son de fond | vent, feuillage, oiseaux (`son.md`, Ambiances) | rumeur continue, babil mêlé, cloches, haut-parleur |
| Rythme | le soleil | l'horloge, les horaires, les pointes |
| Sources de lumière la nuit (vue de jeu) | 2 à 6 | 25 et plus |

## 2. L'arrivée: les trente premières secondes

L'étape `arrivee` (05 l.72-75) fait descendre les gardes à la voie 9 bis, « la plus petite des douze voies, au bout d'un quai où personne ne passe », à **6 h 30** à l'horloge (cahier 4.1 bis, CA-C06; recalé le 2026-12-05 d'après `plan/plan.md` section 11, l'ancien « vers 5 h 15 » ne vaut plus), puis traverser le hall (« premier plan large de la ville »). C'est juste pour l'histoire et risqué pour le ressenti: les trente premières secondes se passent sur un quai calme, à l'aube. Proposition: **le quai 9 bis est calme, mais c'est une coulisse; la ville est déjà là, de l'autre côté des voies.**

| Temps | Image | Son | Joueurs |
|---|---|---|---|
| 0 à 4 s | L'autorail s'arrête. Porte ouverte, Anatole, la douzième horloge arrêtée sur 5 h 12. Quai étroit, pigeons. Caméra de scène serrée (14 m) | Le silence de l'autorail, puis, dessous, la **rumeur de la ville** qui monte en 3 s (elle n'a jamais existé à Aubrune) | descendent, valise en main |
| 4 à 12 s | Sur la voie 9, à 4 m, une **rame de banlieue** entre au pas et s'arrête: quatre voitures qui défilent dans le cadre. Ses portes s'ouvrent, une marée de passants en descend | Freins, portes, sifflet, babil mêlé qui monte d'un coup | regardent passer; le premier « !!! » |
| 12 à 22 s | Les joueurs remontent le quai à côté du flot, séparés de lui par la bordure. Les nervures de la verrière (invisibles, coupées par la caméra) jettent leurs bandes d'ombre et de lumière sur les dalles: on sait qu'il y a un toit immense sans le voir. Les douze horloges au bout du quai, aucune à la même minute | Haut-parleur qui annonce des villes inconnues, écho long du hall, pas de foule réverbérés | suivent le flot vers le hall |
| 22 à 30 s | Entrée dans le hall: la caméra de scène s'élargit à 28 m (proposition, section 5 point 9). Le flux des passants se sépare en trois, porteurs et chariots, un train postal à bras, la consigne au fond | Le carillon de la tour sonne la demie (6 h 30, l'heure affichée fait foi) au moment où la vue s'ouvre; thème d'arrivée de Hautefonte (5,8 s, `son.md`, Jingles) | premier geste de jeu: porter la valise à la consigne |

Ensuite, la sortie sur la place: le tram de **7 h 00** vient de partir quand les joueurs débouchent, et sa sonnette sol-mi s'éloigne. À l'horloge du jeu, de la porte de l'autorail à la place, 109 m (quai de 47 m et traversée du hall), soit 1 min 13 s réelles et 35 minutes de jeu: on arrive sur la place vers 7 h 05 (`plan/plan.md` section 11, 05 `arrivee`). Le premier tram de 6 h n'est plus celui qu'on entend.

**Deux conditions pour que ces trente secondes tiennent:**

1. **La rame de banlieue de 6 h 31 sur la voie 9** (elle entre une minute après l'autorail de 6 h 30; recalée le 2026-12-05, elle remplace la rame de 5 h 20) devient un fait du monde (horaire de la gare, chaque jour), pas un effet de la seule première arrivée: on la revoit chaque matin depuis le balcon.
2. **Le quai 9 bis plus court ou mis en scène**: 110 m à 1,5 m/s font 73 s de marche (03 l.44). Tranché par le plan (2026-12-05): le quai fait 47 m, 42 m de la porte de l'autorail à la consigne (28 s réelles, 13 minutes de jeu, `plan/plan.md` section 6).

## 3. Critères vérifiables

Chaque critère se mesure sur une capture de l'Atelier à la caméra du jeu (`pnpm atelier voir hautefonte --vue jeu --cible x,y --heure HH:MM`, 1536 x 864, zoom de 18 m sauf mention), ou en jeu. Les valeurs d'Aubrune servent de témoin, mesurées de la même façon. Calques utiles: `echelle` (silhouette de 1,75 m), `habitants`; calques à ajouter: `foule` (compteur de passants visibles), `facades` (part de l'écran occupée par des faces verticales), `sources` (lumières visibles), tous par la liste `LAYERS` de `src/atelier/calques.ts`, sans toucher au moteur.

| N° | Pilier | Critère | Seuil Hautefonte | Témoin Aubrune |
|---|---|---|---|---|
| C1 | Échelle | Hauteur de corniche des rues principales (Gare, Arcades), en hauteurs de personnage (calque `echelle`) | 10 au moins (17 m); toit jamais visible sur une façade qui fait face à la caméra au zoom de jeu | 4 à 5; toits visibles |
| C1b | Échelle | Part de la hauteur de l'écran occupée par le rez-de-chaussée commercial d'une façade face à la caméra | 25 à 30 % | sans objet |
| C1c | Échelle | Part du sol dans l'ombre portée des immeubles, rue principale des Arcades, 11 h et 15 h | 35 à 60 % | sous 20 % au bourg |
| C2 | Densité | Part du sol non minéral (herbe, terre) à l'écran, zones Gare et Arcades (se calcule aussi sur la carte: plages de `terrain`) | sous 5 % | plus de 50 % |
| C2b | Densité | Objets de mobilier de rue visibles au zoom de jeu, rue principale | 6 au moins | 1 à 3 |
| C2c | Densité | Cibles d'action visibles en rue principale (commerce, kiosque, banc, passant, affiche) | 3 au moins, partout | 1 à 2 |
| C3 | Foule | Passants visibles au zoom de jeu, en semaine (calque `foule`) | Gare: 18 à 28 aux pointes (7 h 30 à 9 h, 17 h 30 à 19 h), 8 à 14 au creux; Arcades: 12 à 20 à midi; Quais: 6 à 12; Hauteurs: 2 à 6; après 23 h: 0 à 4 partout (sortie du cabaret à 1 h exceptée) | 1 à 3 personnages |
| C3b | Foule | Deux passants identiques (même silhouette, mêmes trois teintes) sur une même capture | 0 sur 20 captures de pointe | sans objet |
| C3c | Foule | Vitesse moyenne de marche des passants | 1,75 m/s au moins (1,25 fois les 1,4 m/s des habitants d'Aubrune) | 1,4 m/s |
| C4 | Circulation | Véhicules en mouvement visibles sur une minute réelle, place de la Gare de 7 h à 19 h (tram, rame, triporteur, vélo, péniche selon le quartier) | 3 au moins | 0 à 1 |
| C4b | Circulation | Écart de position d'un tram entre les deux machines au même instant de jeu | 0 (pose calculée de l'heure) | sans objet |
| C5 | Rythme | Nombre de passants à 8 h 15, 10 h 30, 12 h 15, 15 h, 18 h, 23 h 30 au même point de la place de la Gare | courbe à deux sommets (matin, soir), un plateau à midi, rapport pointe sur nuit de 5 au moins | plate |
| C5b | Son | Rumeur à la pointe, mesurée en sortie de jeu | 4 à 6 dB au-dessus de l'ambiance de jour d'Aubrune (-22 dB), et toujours 6 dB sous les effets de geste; nuit 8 à 10 dB sous la pointe | référence |
| C6 | Lumière | Sources de lumière visibles à 22 h (fenêtres allumées, enseignes, vitrines, réverbères), Arcades (calque `sources`) | 25 au moins, dont 4 enseignes | 2 à 6 (`ensemble-quai-nuit.png`) |
| C6b | Lumière | Enseignes allumées dont le commerce est fermé | 0 (la lumière dit l'horaire) | sans objet |
| C7 | Contraste | Les neuf lignes du tableau 1.7, sur deux captures prises à 10 s de part et d'autre de la descente de l'autorail (quai d'Aubrune, quai 9 bis) | 7 lignes sur 9 changent visiblement | sans objet |
| L1 | Lisibilité | En niveaux de gris (`convert capture.png -colorspace Gray gris.png`), à la pointe de midi: les deux joueurs trouvés en moins de 2 s par un testeur qui ne connaît pas la capture | 5 captures sur 5 | idem |
| L2 | Lisibilité | Simulation de deutéranopie et de protanopie: anneaux et écussons des deux joueurs distincts dans la foule, et distincts des stores rouges | 5 captures sur 5 | idem |
| P1 | Coût | Part de l'écran redessinée en transparence (fondus, décalques additifs) en rue principale, à midi et à 22 h | au plus celle de la pire vue d'Aubrune | référence |
| P2 | Coût | Temps de la passe de contour et de la scène (page de mesure, F9 chez le client) sur la place de la Gare à la pointe | au plus 10 % au-dessus de la place d'Aubrune | référence |

Le critère L1 l'emporte sur tous les autres: une ville dense où l'on ne retrouve plus son partenaire est un échec, quel que soit le nombre de passants.

## 4. Pièges et ruses bon marché

### 4.1 Pièges

1. **La ville vide.** Des façades et personne: c'est le défaut par défaut, parce que la foule est le dernier poste produit. Parade: la foule est au **prototype de ressenti** (section 6, P0), avant les façades finales; on juge Hautefonte avec ses passants ou pas du tout.
2. **La ville décor.** Des portes qui ne s'ouvrent pas, des vitrines sans rien dedans, des passants qui tournent en rond. Parades: chaque porte de rez-de-chaussée a une raison (commerce, porte d'immeuble avec numéro et sonnettes, porte cochère sur une cour); chaque vitrine montre ce qu'on y vend (atlas de vitrines par métier); chaque passant va **d'un lieu à un autre lieu** (arrêt, commerce, porte d'immeuble, sortie de carte), jamais d'un point au hasard (règle « cohérence du monde » du manuel).
3. **L'illisibilité.** Trop de traits, trop de couleurs, trop de mouvement: le joueur disparaît. Parades: hiérarchie de valeurs (joueur, puis habitant écrit, puis passant, puis décor); palette « foule » restreinte (L* de 35 à 65, saturation modérée, aucune teinte à moins de 15 d'une couleur de profil Duo, aucun rouge de store en vêtement); le détail encré se concentre au pied des façades et aux seuils, les chaussées restent calmes (bible 3.7). Les tons du store (`#E0675A` à `#80292A`) passent à 22 d'écart (CIE76) du profil corail `#FC663F`: acceptable parce que l'anneau porte son symbole, à surveiller au critère L2.
4. **Le coût par point.** Le PC de référence paie chaque point et chaque lecture (ADR 0023, point 17: contour 12,8 ms et scène 10,8 ms sur 2 millions de points). Trois dangers propres à la ville:
   - **les fondus d'opacité des immeubles côté caméra**: dans une rue, ils couvriraient souvent 40 à 70 % de l'écran, chaque point ombré deux fois et mêlé;
   - **les décalques additifs empilés** la nuit (réverbères, vitrines, enseignes);
   - **la densité d'arêtes**: la passe de contour ne lit que couleur et masque là où rien ne change; une façade dont chaque fenêtre est un morceau de géométrie remplit le masque et paie les 22 lectures partout.
   Aucun effet plein écran en plus (pas de flou, pas de halo, pas de brume volumétrique, pas de reflets sur les pavés mouillés).
5. **Le repère invisible.** La tour de l'Horloge qu'on ne voit jamais (0, loi 2). Parade: section 4.2, ruse 7.
6. **Le tram qui vole.** À l'horloge du jeu (30 minutes réelles pour 14 h 30, 01 l.47, soit environ 29 secondes de jeu par seconde réelle), un segment de 10 minutes de jeu dure environ 21 s réelles; si le tram visible parcourt réellement ses 400 à 600 m dans ce temps, il roule à 70 ou 100 km/h dans la rue. Parade à trancher (5, point 8): le tram visible roule à vitesse crédible (6 à 8 m/s) sur les portions de rue jouées, le trajet entre quartiers est la scène de voyage.

### 4.2 Ruses bon marché

1. **Façades plates, fenêtres peintes.** Étages courants en plans simples, fenêtres, appuis, volets et joints dans la texture encrée (tuiles de 512 à 128 px/m, bible 3.2). Le relief est réservé à ce qui dépasse vraiment: corniches, balcons filants, stores, enseignes. Le masque du contour reste vide sur les étages, et une face verticale coûte moins qu'un sol (9 lectures par point pour les volumes contre 16 à 18 pour le sol, ADR 0023 point 17): **une ville où les façades prennent plus d'écran que le sol est moins chère par point qu'un pré**.
2. **Coupe pochée au lieu du fondu.** Côté caméra, un immeuble est coupé au-dessus de son rez-de-chaussée dans un rayon autour des joueurs: les points au-dessus du plan de coupe sont écartés dans le nuanceur, les faces arrière visibles par la coupe sont peintes à l'encre plate avec ses hachures (`gl_FrontFacing`). Chaque point est dessiné une fois, opaque; l'image est celle d'un dessin d'architecte, dans le style encré. Les étages coupés gardent leur ombre (maillage « ombre seule »). À prototyper contre le fondu actuel, critère P1.
3. **Ombres de ce qui n'est pas dessiné.** Étages hors cadre, verrière de la gare (ses nervures seules), tour de l'Horloge: des maillages qui portent l'ombre sans se dessiner. Point technique: le cadre de la carte d'ombre doit s'étendre vers le soleil de la hauteur maximale divisée par la tangente de sa hauteur; à mesurer (netteté contre étendue).
4. **Fenêtres éclairées par la texture.** Seuil d'allumage par fenêtre dans l'alpha de la texture, comparé à une valeur par lieu et par heure (1.6). Zéro appel, zéro lumière, allumage progressif gratuit.
5. **Foule instanciée, animée par texture.** Passants proches: 6 à 8 silhouettes (corpulence, tenue longue ou courte, âge), 800 à 1 200 triangles, un atlas commun de 512 px teinté par masque de zones (trois teintes par passant tirées de la palette « foule »), deux accessoires au plus (chapeau ou parapluie, sac ou valise). Animation de marche, de marche pressée et d'attente cuite dans une texture de sommets (lue par sommet, pas par point): un appel de dessin par silhouette, pas un par passant. 8 silhouettes x 3 zones x 12 teintes suffisent à tenir « jamais deux pareils à l'écran ». Une foule coûte du processeur et des appels, peu de points: 25 passants couvrent environ 4 % de l'écran au zoom de jeu.
6. **Groupes de fond figés.** Quai d'en face, file à l'arrêt, terrasses: des groupes instanciés qui oscillent sur place dans le nuanceur de sommets, jamais simulés.
7. **Le repère par l'oreille et par l'ombre.** Carillon placé dans l'espace (on entend de quel côté est la tour), ombre de la tour qui balaie la place de la Gare en fin d'après-midi, tour dessinée sur la carte et montrée par le coup d'œil G. La tour ne se voit en image que dans les scènes (arrivée, Tram des Lumières, toast de minuit, 08 l.113-115).
8. **Trafic sur rails et trajets fixes.** Trams et trains: pose calculée de l'heure (aucun message réseau); véhicules de service sur des tracés de `rails` de la carte, avec la brique de cession aux piétons de la draisine. Passants sur des couloirs de marche tracés dans le plan, entre deux lieux qui ont une raison d'être.
9. **Carte de lumière par tuile** pour les flaques de nuit (1.6), à mesurer contre les décalques.
10. **Parapluies.** La pluie en ville se dit par une mer de disques vus du dessus: un accessoire par silhouette, aucun effet de plus.
11. **La rumeur faite de babil.** Une boucle de brouhaha fabriquée avec les timbres du babil, à trois densités fondues entre elles par la valeur de densité du quartier: trois fichiers, aucune voix enregistrée.

## 5. Ce qui manque ou contredit ce ressenti dans les dossiers actuels

| N° | Où | Constat | Proposition |
|---|---|---|---|
| 1 | `hautefonte/03-quartiers-et-lieux.md` l.42 et l.216; `01-vision.md` l.15 | « La tour de l'Horloge domine la place et se voit de tous les quartiers: elle sert de repère au joueur perdu. » À la caméra orthographique de 50 degrés, une tour devant la caméra ne paraît jamais, derrière seulement à moins d'environ sa propre hauteur, où elle cache le joueur | Repère par le carillon placé, l'ombre, la carte et G (ruse 7); vue de la tour dans les scènes seulement |
| 2 | `03` l.13-18 et section 2 | Aucune hauteur de bâti ni largeur de rue par quartier; seuls le siège (10 étages, l.32), Galtier (4 étages, l.81) et la Cité (5e) en ont une | Gabarits de 1.1 à inscrire au plan (level-designer), contrôlés par C1 |
| 3 | `03` l.44; `05` l.75; `01` l.13 | Arrivée vers 5 h 15 sur un quai désert, 110 m (73 s) de marche avant le hall: la première minute montre une ville vide | Tranché le 2026-12-05 (`plan/plan.md` section 11): arrivée à 6 h 30, rame de banlieue de 6 h 31 sur la voie 9, quai de 47 m, tram de 7 h 00 qui s'éloigne, scène de 2 |
| 4 | `03` l.127, l.134, l.145 contre l.3 et `01` l.47 | « 5 minutes à pied par le chemin de halage » (400 m) dans un tableau en minutes de jeu, alors qu'à 1,5 m/s il faut 4 min 27 réelles, soit environ 2 h de jeu à l'horloge de 30 minutes par journée | À trancher par le game-designer: minutes réelles ou distance plus courte. Même question pour la vitesse visible du tram (piège 6) |
| 5 | `03` l.202; `04` l.295-302; cahier l.410 | Foule: « une réplique chacun, jamais deux pareils à l'écran », mais ni nombre visible, ni courbe horaire, ni règle d'anonymat; 03 annonce 12 types par quartier, 04 en liste 3 ou 4 | Densités de C3 et C5, règles de 1.3, liste de types complétée par le game-designer |
| 6 | `bible-artistique.md` l.112-113, l.286 | Budget de 6 000 triangles par personnage et 120 000 pour tous: 20 personnages par vue; niveau réduit « au-delà de 18 m », sans sens en orthographique; aucune spécification de passant | Section « foule » à ajouter à la bible (ruses 5 et 6), budget des passants à part |
| 7 | `bible-artistique.md` l.250-256 et l.282-290 | La bible retient le contour par coque et écarte le contour en passe plein écran, et compte ses budgets pour un UHD 620 à 1366 x 768. Le moteur suit l'ADR 0023 (passe de contour plein écran, masque d'arêtes, résolution interne adaptative) et le PC réel est un Ice Lake à 1920 x 1080 | Mettre la bible à jour sur l'ADR 0023; raisonner la ville en lectures par point et en densité d'arêtes (ruse 1) |
| 8 | `bible-artistique.md` l.202; `planches/source/nuancier-v02.json` (`lieux`) | Hautefonte n'a qu'une échelle de tons de jour; Aubrune en a trois (jour, crépuscule, nuit, l.200-201); pas de palette « foule », pas de couleurs de nuit par quartier | Ajouter `hautefonte_crepuscule`, `hautefonte_nuit`, la palette `foule` et les teintes de nuit de 1.6 |
| 9 | `technique.md` l.289; `src/donnees/schemas/scene.ts` l.90 | L'action de scène `camera` n'a qu'un point visé et une durée, pas de largeur de vue: l'ouverture du hall à 28 m (section 2) est impossible sans une petite brique de moteur | Ajouter `width` (facultatif) à l'action `camera`, bornée aux limites de la caméra |
| 10 | `src/rendu/fondu.ts`; capture `ensemble-maison-dehors.png` | L'occultation dehors efface par opacité: acceptable au bourg, coûteux et brouillon dans une rue de ville | Prototype de coupe pochée (ruse 2), critère P1 |
| 11 | `son.md` l.12, l.165-167, l.171, l.197 | Tout le document sonore est celui d'Aubrune: couleur « bois, tissu, papier, eau », ambiances `jour`, `nuit`, `trajet` seulement, petite formation acoustique, tout en sol majeur. Rien pour une ville | Document sonore de Hautefonte par le sound-designer: rumeur à trois densités, babil mêlé, cloches, tram, couleur d'instruments (1.5), règle de la bande de parole |
| 12 | cahier l.645 (section 7, Lieux) | « Hautefonte vive et dense » est la seule ligne de direction artistique sur la ville; la bible n'a pas de section Hautefonte (modules, stores, enseignes, façades) | Section Hautefonte de la bible, à partir de ce fichier |
| 13 | `04-habitants.md` l.204 (Hortense « arrive en voiture ») contre `03` section 3 (seulement des trams) | Des automobiles existent-elles ? Rien n'en parle; une circulation automobile changerait les rues, les passages piétons et le danger | Question 2 ci-dessous |
| 14 | `03` l.170 (le balcon: « vue plongeante sur les douze voies ») | L'appartement est un intérieur déporté sur la grille (03 l.215): la vue du balcon sur la gare n'existe pas d'elle-même | Vue du balcon en scène cadrée, ou balcon posé dans le monde au-dessus de la cour de la Cité; à trancher au plan |
| 15 | `01` l.15 (« une verrière immense ») | Vue d'en haut, la verrière est un toit que la caméra coupe: elle ne se verra pas | La verrière se lit par l'ombre de ses nervures sur les dalles (ruse 3) et dans la scène d'arrivée |

Hors de ce sujet mais vu en lisant (à transmettre à la mission Combe-Veilleuse): le cahier dit encore « qui porte la lanterne d'Émile voit les fantômes » (l.609) et « les vivants reviennent à mesure que les fantômes partent » (l.410), la bible parle de la « lueur surnaturelle des esprits » et d'« un esprit apaisé » (l.203), et `combe-veilleuse/04-esprits-et-vivants.md` l.54 titre « Les quinze esprits »: tout cela contredit la décision du client (rumeurs démenties, aucun fantôme montré).

## 6. Assets et sons à produire, par priorité

**P0: prototype de ressenti** (un coin témoin: place de la Gare et 60 m d'une rue des Arcades, au plan, avant toute production en série). Il sert à juger C1 à C7, L1, L2, P1 et P2 sur captures, puis chez le client (F9).

| Asset | Spécification | Fabrication |
|---|---|---|
| Kit de façade, rez-de-chaussée commercial | modules de 4 m x 4,2 m: vitrine, porte de commerce, porte d'immeuble numérotée, porte cochère, rideau métallique levé et baissé; pierre blonde et brique | script Blender, gabarits encrés, tuiles de 512 à 128 px/m, `assets-src/decors/batiments-hautefonte/` |
| Kit de façade, étage courant | modules de 4 m x 3,2 m, plans plats, fenêtres peintes, alpha d'allumage par fenêtre; corniche (60 triangles par module), angle en pan coupé, balcon filant | idem; 300 à 600 triangles par module de rue |
| Toit de zinc | joints debout, lucarnes, souches de cheminée (vus seulement côté coupé et en scène) | idem |
| Coupe pochée et étages « ombre seule » | réglage du matériau et maillage d'ombre par immeuble | tech-artist, mesure P1 |
| Saillies de rue | stores (3 largeurs, rayés ou unis), enseignes en drapeau (6 lettrages inventés), enseignes bandeau, plaques de rue émaillées inventées | script et gabarits; lettrage du studio |
| Sol urbain | pavés, dalles de trottoir, bordure cernée, rails encastrés, caniveau, plaque d'égout, passage à clous, grille d'arbre | tuiles de 512 à 64 px/m (bible 3.2) |
| Tram | motrice de 12 m (environ 4 000 triangles), perche, plaque de ligne A et B; abri d'arrêt, poteau, banc; poteaux et fils, rosaces de façade | script Blender, atlas de famille 1 024 |
| Passants | 6 à 8 silhouettes de 800 à 1 200 triangles, atlas commun de 512 teinté par masque, animations en texture de sommets (marche, marche pressée, attente), accessoires: chapeau, parapluie, valise, cabas, cartable | chaîne L5 simplifiée et script; palette `foule` |
| Mobilier de rue | réverbère, colonne d'affichage, kiosque, banc, borne-fontaine, arbre d'alignement, table et chaise de terrasse | script Blender, atlas de famille |
| Calques de l'Atelier | `foule`, `facades`, `sources` | dev, sans toucher au moteur |

| Son P0 | Spécification |
|---|---|
| Rumeur de ville, jour | trois boucles (creux, moyen, pointe) de 32 s, fondues par la densité; énergie sous 300 Hz modérée, bande de 1 à 4 kHz creusée |
| Brouhaha de babil | mêlé aux trois boucles, fait des timbres du babil |
| Tram | roulement, grincement de courbe, sonnette sol-mi, claquement de perche, freinage |
| Carillon de la tour | quarts et heures, entendu dans tout le lieu, placé |
| Pas de foule | deux densités, réverbération courte de rue |
| Haut-parleur de gare | voix inintelligible synthétisée (aucune voix enregistrée), écho de hall |

**P1: l'arrivée et le cœur de la ville**

| Asset ou son | Spécification |
|---|---|
| Gare | quai 9 bis et quais voisins, douze horloges (dont la douzième arrêtée), nervures de verrière en ombre seule, rame de banlieue de quatre voitures, chariots de porteurs, train postal à bras, consigne |
| Façades propres | siège (dix étages, coupe pochée au-dessus du rez-de-chaussée), Grands Magasins Galtier, Bazar Pivoine, brasserie du Terminus et sa terrasse |
| Vitrines par métier | atlas de contenus de vitrine (mercerie, bazar, Halles, brasserie, kiosque), état allumé et éteint |
| Nuit | masques d'allumage des fenêtres, enseignes en émission, carte de lumière par tuile ou décalques (selon mesure), étincelle de perche |
| Pluie | parapluies de la foule, flaques peintes (sans reflet) |
| Véhicules de service | triporteur, vélo, charrette des Halles, fourgon postal (selon la question 2) |
| Sons | rumeur de nuit, train de banlieue (entrée, portes, sifflet), rideaux métalliques, machines à écrire par une fenêtre, terrasse, pigeons à l'envol, thème d'arrivée de Hautefonte, premier lot de musique de ville |

**P2: les autres quartiers et les fêtes**

| Asset ou son | Spécification |
|---|---|
| Quais | canal, péniches, pont tournant animé à heure fixe, écluse, halle au poisson, friterie |
| Hauteurs | villas, glycines, parc, pigeonnier, tour hertzienne, belvédère |
| Arcades | arcades couvertes (coupe pochée des voûtes), fontaine, square et la Gantière |
| Fêtes | lampions, Tram des Lumières, décors de braderie |
| Sons | ambiances des Quais (clapotis, péniche) et des Hauteurs (vent, antenne), accordéon de rue diégétique, musiques des fêtes |

## 7. Questions pour le manager (et pour le client si le manager le juge utile)

1. **Coupe pochée au lieu du fondu** pour les immeubles de ville côté caméra ? Recommandation: oui, à prototyper d'abord sur le coin témoin et à garder seulement si P1 et L1 sont meilleurs que le fondu.
2. **Automobiles**: aucune, ou seulement des véhicules de service sur trajets fixes ? Recommandation: une ville du tram, sans voitures particulières; quelques véhicules de service sur rails ou trajets fixes; la voiture d'Hortense devient un fiacre ou disparaît (04 l.204). Cela évite les questions de danger et de collision.
3. **Le quai 9 bis**: tranché le 2026-12-05 par le plan: quai de 47 m, rame de banlieue de 6 h 31 sur la voie 9 (arrivée de l'autorail à 6 h 30, `plan/plan.md` section 11).
4. **Vitesse du tram visible et minutes de marche** (section 5, point 4, et piège 6): recommandation: le tram roule à vitesse crédible dans la rue, le trajet entre quartiers est la scène de voyage; le game-designer recale les « minutes à pied » sur l'horloge réelle.
5. **Largeur de vue dans les scènes** (`width` sur l'action `camera`): recommandation: oui, petite brique de moteur, utile aussi à Combe-Veilleuse.
