# Hautefonte: direction sonore

| Champ | Valeur |
|---|---|
| Statut | proposition pour validation du manager; aucun son généré, aucun outil payant appelé |
| Rédaction | sound-designer, 2026-12-05 |
| Fait foi avant ce fichier | `../son.md` (Aubrune: niveaux, bus, babil, régie de musique), `../son-pilote-suno.md` (leçons), `10-ressenti-metropole.md` (piliers 1.4, 1.5, 1.7, critères C5b et C7, arrivée), `03-quartiers-et-lieux.md` (quartiers, tram, horaires), `../decisions-cahier-0.5.md` section 11 |
| Fichiers à venir | sons: `games/la-petite-ligne-2/assets/lieux/hautefonte/son/`; sources: `games/la-petite-ligne-2/assets-src/son/hautefonte/` (scripts, partitions MIDI, fiches de génération) |

## 1. Intention

Aubrune s'écoute avec les oreilles au repos: du vent, un oiseau, une cloche, et le babil d'une personne à la fois. Hautefonte s'écoute comme on traverse une ville: **toujours plusieurs choses à la fois, dont aucune n'attend le joueur**. La ville fonctionne à l'horloge, elle a un bruit de fond qui ne s'arrête jamais, et une grande voix qui vient d'en haut (le carillon de la tour). Trois règles tiennent tout le reste.

1. **Une seule valeur de densité décide de ce qu'on voit et de ce qu'on entend** (cf. 10, 1.5). Le nombre de passants et le niveau de la rumeur sortent de la même table. Une place vide ne bruit pas, une place pleine ne se tait pas.
2. **La ville est bruyante à l'écran, pas dans la pièce.** Les deux joueurs se parlent à voix haute: la rumeur reste au moins 6 dB sous les effets de geste et la bande de la parole est creusée (section 3).
3. **Rien de ce qui vient du monde n'est une voix humaine enregistrée.** Le brouhaha est fait de babil d'instruments, le haut-parleur de gare aussi. Leçon du pilote Suno: les applaudissements par formants étaient le son le moins crédible d'Aubrune; on ne refait pas une foule « humaine » par formants. On teste d'abord le babil mêlé (section 3.2), et un repli est prévu.

### Contraste avec Aubrune, côté son (dix lignes à changer ensemble, critère C7)

| Levier | Aubrune | Hautefonte |
|---|---|---|
| Fond | vent, feuillage, oiseaux: -22 dB, 1 couche | rumeur: de -25 dB (nuit) à -17 dB (pointe), 2 couches plus 1 couche de quartier |
| Sources simultanées à l'arrivée | 1 ou 2 | 6 au moins (rumeur, rame, portes, sifflet, haut-parleur, pigeons) |
| Espace | plein air, réverbération de plein air | rue entre façades: réflexion courte de 40 à 80 ms sur les pas, la sonnette, les voix; hall de gare: queue de 1,8 s |
| Repère lointain | cloche de Marthe, partout, sans position | carillon de la tour, **placé** (gauche, droite, haut) et filtré par la distance |
| Mouvement mécanique | train, draisine | tram (position suivie), rames, péniches, pont tournant |
| Pas | herbe, terre, pavé | pavé, dalle, marbre du hall, escalier: tous plus secs, plus nombreux |
| Silence | 50 à 100 s de calme après la musique | 20 à 60 s; la nuit la rumeur reste |
| Musique | sol, 60 à 96 à la noire, guitare nylon, accordéon, clarinette | centres la dorien et ré mixolydien, 92 à 140, piano droit de brasserie, contrebasse pizzicato, balais |
| Percussions | brosses, glockenspiel | balais, machine à écrire, sonnette de tram, rideaux métalliques |
| Parole | un babil à la fois | babil des passants mêlé en rumeur, babil net seulement pour qui nous parle |

## 2. L'arrivée: les trente premières secondes (voie 9 bis, 6 h 30)

Calée sur la table de `10-ressenti-metropole.md`, section 2. La scène est jouée par horodatage (comme le départ de Combe), les sons sont des événements de scène.

| Temps | Son | Fichier | Niveau de jeu (dB) | Note |
|---|---|---|---|---|
| 0 à 4 s | le silence de l'autorail (fond d'Aubrune coupé, roulement qui finit); **la rumeur monte de rien à d = 0,20 en 3 s** (elle n'a jamais existé à Aubrune) | `fond-ville`, `foule-babil` | -27, -27,5 | montée linéaire en dB sur 3 s, pas de saut |
| 4 à 12 s | la rame de banlieue de 6 h 31 entre au pas sur la voie 9, à 4 m: freins, soupirs d'air, portes, sifflet de chef de train; babil mêlé qui monte d'un coup (d = 0,45) | `rame-entree`, `rame-portes`, `sifflet-chef` | -10, -11, -9 | placée sur la voie 9, passe de gauche à droite en 8 s |
| 12 à 22 s | haut-parleur qui annonce des villes inconnues, écho long du hall, pas de foule réverbérés, douze horloges au bout du quai (onze tic-tac, la douzième se tait) | `haut-parleur-annonce`, `pas-foule-1`, `horloges-quai` | -14, -12, -26 | l'annonce vient de la verrière (haut, centre) |
| 22 à 30 s | entrée dans le hall: la réverbération passe de la rue au hall; **le carillon sonne la demie** (6 h 30, voir la réserve levée ci-dessous); puis thème d'arrivée de 5,8 s; la musique attend 5 s | `carillon-quart-2`, `ville-arrivee` | -10, jingle -3 | la tour est entendue avant d'être vue |

Au moins six sources distinctes sonnent ensemble dans cette fenêtre (rumeur, rame, portes, sifflet, haut-parleur, pigeons à l'envol sur `pigeons-envol`), contre une seule à la fois à l'arrivée de Combe: c'est la mesure du contraste.

**Réserve levée le 2026-12-05** (`plan/plan.md` section 11, cahier 0.5.1, 4.1 bis et CA-C06). L'heure affichée fait foi: l'autorail arrive à **6 h 30**, la scène d'arrivée est une scène d'histoire (horloge figée, cahier 4.3), le carillon sonne **la demie** (`carillon-quart-2`) et aucun son ne dit 5 h 15. La rame de banlieue est celle de **6 h 31** (elle remplace la rame de 5 h 20). Le premier tram qu'on entend n'est plus celui de 6 h: c'est celui de **7 h 00**.

Ensuite, à la sortie sur la place (vers 7 h 05: 109 m de la porte de l'autorail à la place, 35 minutes de jeu), le tram de 7 h 00 vient de partir: on n'entend que sa `tram-sonnette` (sol puis mi) au loin, puis `tram-roulement` qui s'éloigne. Les deux notes de la sonnette sont la cellule du motif de la ville (section 5).

## 3. La rumeur: une ville qui ne se tait jamais

### 3.1 Densité par quartier et par heure

Une valeur `d` de 0 à 1 par quartier et par plage horaire, **la même table** que le nombre de passants visibles (critère C3: 28 passants = 1). La table est une donnée (`donnees/densite.json` du lieu, valeurs de départ à recaler au prototype, après le relevé F9).

| Plage | Gare | Quais | Arcades | Hauteurs |
|---|---|---|---|---|
| 5 h à 6 h (livraisons, train postal) | 0,20 | 0,15 | 0,05 | 0,03 |
| 6 h à 7 h 30 | 0,45 | 0,30 | 0,20 | 0,10 |
| 7 h 30 à 9 h (pointe du matin) | 0,95 | 0,45 | 0,50 | 0,15 |
| 9 h à 12 h | 0,50 | 0,40 | 0,65 | 0,20 |
| 12 h à 14 h (midi) | 0,60 | 0,45 | 0,90 | 0,25 |
| 14 h à 17 h 30 | 0,45 | 0,40 | 0,65 | 0,20 |
| 17 h 30 à 19 h (pointe du soir) | 0,95 | 0,50 | 0,60 | 0,15 |
| 19 h à 23 h (sorties des spectacles aux Arcades) | 0,40 | 0,35 | 0,55 | 0,10 |
| 23 h à 5 h | 0,10 | 0,08 | 0,05 | 0,02 |

Les plages se fondent entre elles en 10 minutes de jeu. La sortie du cabaret à 1 h remonte les Quais à 0,30 pendant 20 minutes. Rapport pointe sur nuit de la Gare: 9,5 (critère C5: au moins 5).

### 3.2 Les couches et leur niveau

| Couche | Rôle | Durée, boucle | Source | Niveau de jeu (dB) | Prod |
|---|---|---|---|---|---|
| `fond-ville` | grondement lointain: trams, rames, charrettes, un marteau, tout ce qu'on ne distingue pas; énergie sous 300 Hz modérée | 32 s, boucle | synthèse numpy | -27 constant | P0 |
| `foule-babil` | brouhaha de babil: 14 à 20 voix du jeu (les timbres de `son.md`, Babil) en notes courtes désordonnées, passe-bas à 3,5 kHz, réverbération de rue; **jouée deux fois**, à -0,5 et +0,5 de panoramique, la seconde décalée de 17 s | 41 s, boucle | synthèse numpy, moteur de babil | `-30 + 12,5 x d` | P0 |
| `couche-gare` | hall: pas lointains, écho de 1,8 s, grincement de grille, roulement de chariot | 37 s | numpy | -24, tout en haut dans le quartier | P1 |
| `couche-quais` | clapotis du canal, bois de péniche qui craque, friture qui crépite | 43 s | numpy | -25 | P1 |
| `couche-arcades` | terrasses: vaisselle, verres, couverts, murmure de babil près de l'oreille | 39 s | numpy | -24 | P1 |
| `couche-hauteurs` | vent sur le zinc, moineaux, pigeons, l'antenne qui chantonne (une note tenue de do et sol, très basse, que le vent fait bouger) | 47 s | numpy | -26 | P1 |

**Livré le 30 décembre 2026**: `fond-ville` seul, sous le nom `rue-rumeur` (32 s, 183 461 octets), à -22 dB le jour et -28 dB la nuit. Pas -27 constant: tant que la foule n'est pas là, elle porte seule le fond de la ville. À redescendre à -27 le jour quand `foule-babil` arrivera.

- Durées **premières entre elles ou presque** (32, 37, 39, 41, 43, 47 s): l'ensemble ne revient identique qu'après des dizaines de minutes, ce qui répond au défaut relevé à Aubrune (boucle de 32 s repérable en une soirée).
- Niveau de sortie estimé = -16 LUFS de fichier + niveau de jeu. Somme à `d = 1`: -17,0; à `d = 0,45`: -22,5 (comme le jour d'Aubrune); à `d = 0,10`: -24,8. Pointe à 5 dB au-dessus de l'ambiance de jour d'Aubrune, nuit à 7,8 dB sous la pointe: **cible C5b tenue (4 à 6 dB, et 8 à 10 dB visés pour la nuit; l'écart de 0,2 dB se rattrape en descendant `fond-ville` à -28 la nuit)**.
- Le raccord de quartier (tram, passage) fond la couche de quartier en 4 s.
- **Creux de la parole**: creux de 4 dB à 2 kHz (largeur d'une octave) dans `fond-ville` et `foule-babil`, cuit dans les fichiers. En dialogue, un duck de 3 dB sur les deux couches, attaque 0,3 s.
- **Intérieurs**: à l'entrée d'un bâtiment, la rumeur passe à -10 dB et un passe-bas à 1,2 kHz, en 0,5 s, le temps de la porte (le son `porte` d'Aubrune couvre 0,78 s). Le siège de la Compagnie et la brasserie ont chacun une couche d'intérieur (`interieur-bureaux`: machines à écrire, sonnettes de bureau, ascenseur lointain; `interieur-brasserie`: coup de feu, vaisselle) en P1.
- **Hypothèse de réalisation** (à tester dès le prototype): le babil mêlé peut sonner « orchestre jouet » au lieu de « foule ». Si la planche d'écoute le montre, on garde `fond-ville` seul comme fond et on ajoute des **passants individuels** (une voix de babil nette de loin, passante à passante, un par passant visible à moins de 12 m, jamais plus de 6 à la fois). Dernier repli: l'outil « sons » de Suno (clips de 17 s à assembler), consigne en section 8.

### 3.3 Les pas de la foule

| Son | Rôle | Durée | Niveau (dB) | Prod |
|---|---|---|---|---|
| `pas-foule-1` | peu de monde: pas épars, un talon, une canne | 12 s, boucle | -18 | P0 |
| `pas-foule-2` | pointe: un flot de pas, deux sens | 12 s, boucle | -16 | P0 |
| `pas-dalle`, `pas-marbre`, `pas-escalier` | les joueurs sur trottoir, hall de gare et siège, escalier de 112 marches (un coup par marche, plus lourd) | 0,1 à 0,25 s, 3 variantes | -10, -10, -11 | P1 |

Les pas de foule suivent `d`: crossfade entre les deux boucles, niveau -34 + 18 x `d`. Le pas des joueurs reste `pas-pave` (-9) à Hautefonte, **avec réflexion de rue** (envoi de 12 % vers une réverbération de 60 ms, absente à Aubrune): premier signe sonore immédiat qu'on n'est plus au bourg.

## 4. Les sons de la ville

Priorité de jeu: 1 = entendu quoi qu'il arrive, 3 = sacrifié le premier en cas de saturation. « Placé » veut dire `PannerNode` (position, plus un envoi de réverbération qui croît avec la distance); « les deux » = les deux joueurs l'entendent, l'autre joueur 3 dB plus bas pour ses gestes.

### 4.1 Le tram (le son le plus fort de la ville à cette caméra)

La pose du tram est une fonction de l'heure: les deux machines placent le même son au même endroit sans message réseau (critère C4b).

| Événement | Son | Durée | Boucle | Niveau (dB) | Prio | Variations | Source | Prod |
|---|---|---|---|---|---|---|---|---|
| tram en mouvement | `tram-roulement-lent`, `tram-roulement-moyen`: roulement sur joints d'un rail encastré, plus mat qu'un rail de campagne, joints tous les 12 m | 4 s | oui | -16, -14 | 2 | aucune (vitesse change la hauteur de lecture de 5 %) | synthèse | P0 |
| tram dans la courbe de la gare | `tram-courbe`: grincement de bandage, deux harmoniques qui glissent | 3,5 s | non | -12 | 2 | hauteur 4 % | synthèse | P0 |
| départ de l'arrêt, ou tram qui cède aux joueurs | `tram-sonnette`: deux notes accordées, sol 5 puis mi 5 (le « ding » de Jo), timbre de clochette de laiton sur ressort | 0,9 s | non | -9 | 1 | hauteur 1 % (c'est accordé) | synthèse | P0 |
| perche sur le fil | `tram-perche`: claquement sec, puis bourdonnement qui s'éteint | 0,6 s | non | -16 | 3 | 3 variantes, hauteur 5 % | synthèse | P0 |
| nuit, aiguillage | `tram-etincelle`: craquement bleu, très bref, plus une note aiguë qui s'évanouit | 0,4 s | non | -14 | 3 | 2 variantes | synthèse | P1 |
| freinage à l'arrêt | `tram-freinage`: patins, soupir d'air | 2,5 s | non | -12 | 2 | hauteur 3 % | synthèse | P0 |
| portes | `tram-portes`: soufflet, rail, clic | 1,2 s | non | -12 | 3 | 2 variantes | synthèse | P1 |
| annonce d'arrêt | `tram-annonce`: carillon de trois notes puis babil de hautbois (voir 4.3) | 5 s | non | -13 | 3 | 3 (une par arrêt, texte de la ligne) | synthèse | P2 |
| scène de trajet en tram | `tram-trajet`: roulement de voyage, joints, balancement, rails encastrés | 16 s | oui | -16 | 2 | aucune | synthèse | P1 |

La sonnette est dans la bande de la parole mais très courte et accordée: elle passe à travers la rumeur sans la couvrir.

### 4.2 Le carillon de la tour de l'Horloge: placé dans l'espace

La tour fait 50 m et est invisible à la caméra (10, loi 2): **c'est le son qui la montre**. Elle est entendue dans tout le lieu, du côté où elle se trouve.

- **Position**: un point du plan (x, y) et une hauteur de 45 m, lu dans le plan du lieu. Pour chaque joueur, l'écouteur est la cible de la caméra de ce joueur. Panoramique par la direction (borné à plus ou moins 0,85: jamais complètement dans une oreille), filtre passe-bas qui descend de 12 kHz à moins de 30 m à 2,5 kHz à 240 m et au-delà, envoi de réverbération de 10 % à 35 %, niveau qui perd 3 dB par doublement de distance à partir de -10 dB à 30 m, **plancher à -22 dB**: on l'entend toujours, même aux Hauteurs, jamais plus fort que la rumeur de pointe + 3 dB au loin.
- **Coups, quarts, heures**: l'hôte envoie l'événement (même famille que `clock_struck` de la cloche de Marthe, avec le quart; champ à confirmer avec le dev de simulation). Les quarts de 6 h à 23 h, les heures toute la nuit (nuit: -4 dB, jamais de quart entre 23 h et 6 h).
- **Écriture originale**: quatre figures de quart construites sur la cellule `sol, mi` de la sonnette (jamais la mélodie d'un carillon connu), cloches accordées sur les sept notes de sol majeur, la grande cloche sur ré.

| Son | Contenu | Durée | Niveau (dB) | Prio | Prod |
|---|---|---|---|---|---|
| `carillon-quart-1` | sol, mi | 5 s | -10 | 1 | P0 |
| `carillon-quart-2` (la demie) | sol, mi, la, sol | 8 s | -10 | 1 | P0 |
| `carillon-quart-3` | sol, mi, la, sol, do, la | 11 s | -10 | 1 | P0 |
| `carillon-quart-4` (avant l'heure) | les trois figures, puis ré grave en attente | 14 s | -10 | 1 | P0 |
| `carillon-coup` | un coup de la grande cloche (ré 3), partiels de bronze qui s'ouvrent, 6 s de queue; l'heure est jouée coup par coup, 2,2 s d'écart (jusqu'à douze coups: 26 s au plus) | 6 s | -9 | 1 | P0 |
| `carillon-midi` | à midi pile: la tour (douze coups) **plus** deux autres cloches de la ville, placées ailleurs, et le haut-parleur de la gare qui annonce; 24 s | 24 s | -8 | 1 | P1 |

Source: FluidSynth pour les cloches (programme 14, cloches tubulaires, et 9, glockenspiel) **n'est pas suffisant seul**: la grande cloche est synthétisée en numpy (partiels inharmoniques à 0,5, 1, 1,2, 1,5, 2, 2,5, 3, 4), puis réverbérée (pedalboard). Les cloches d'Aubrune (`cloche-marthe-coup`) servent de témoin de niveau.

Pendant un coup de la tour: `foule-babil` et `fond-ville` baissent de 3 dB, la musique de 4 dB (priorité 1, 0,3 s d'attaque, retour en 2 s).

### 4.3 La gare

| Événement | Son | Durée | Boucle | Niveau (dB) | Prio | Variations | Source | Prod |
|---|---|---|---|---|---|---|---|---|
| annonce du haut-parleur (départs, arrivées, retards) | `haut-parleur-annonce-1` à `-3`: deux notes de gong (sol, ré), puis un babil de hautbois lent, bande étroite (400 Hz à 3 kHz), un peu de distorsion, écho de hall 1,8 s. **Aucune voix**: l'annonce est inintelligible par construction et se lit à l'écran. Le contour dit la nature: montant (arrivée), plat (départ), descendant et lent (retard) | 6 à 9 s | non | -14 | 2 | 3 contours, hauteur 2 % | numpy (babil), pedalboard | P0 |
| rame de banlieue entre (6 h 31 chaque jour, et aux horaires de la gare) | `rame-entree`: roulement qui s'étire, freins, soupir | 12 s | non | -10 | 2 | 2 variantes | numpy | P1 |
| portes de la rame, sifflet | `rame-portes`, `sifflet-chef`: portes à main (loquets, claquement), un coup de sifflet de chef de gare (sol 6 long, puis court) | 4 s, 1,2 s | non | -11, -9 | 2, 1 | hauteur 2 % | numpy | P1 |
| rame qui part | `rame-depart`: sifflet, premier souffle, roulement qui s'éloigne | 14 s | non | -11 | 2 | aucune | numpy | P1 |
| douzième horloge | `horloges-quai`: onze tic-tac à 60 par minute, légèrement désaccordés entre eux, **placés** le long du quai 9 bis; la douzième, arrêtée à 5 h 12, ne fait aucun bruit et on l'entend à son absence | 12 s | oui | -26 | 3 | aucune | numpy | P2 |
| chariot de porteur, train postal à bras | `chariot-porteur`: roues ferrées sur dalle, caisses | 6 s | oui (passe en boucle près du chariot) | -16 | 3 | 2 variantes | numpy | P1 |
| pigeons à l'envol (quand un joueur approche à moins de 2 m) | `pigeons-envol`: battements d'ailes, claquements, gravier | 1,4 s | non | -12 | 3 | 3 variantes, hauteur 6 % | numpy | P1 |

### 4.4 Les quartiers et la nuit

| Événement | Son | Durée | Boucle | Niveau (dB) | Prio | Qui, où | Source | Prod |
|---|---|---|---|---|---|---|---|---|
| rideau métallique qui se lève (ouverture) ou se baisse (fermeture) | `rideau-leve`, `rideau-baisse`: lames, ressort, butée | 2,5 s | non | -12 | 3 | les deux, placé, aux horaires de 03, section 5 | numpy | P1 |
| porte de commerce de ville | `clochette-vitrine`: sonnette de laiton à ressort, plus grave que `clochette-boutique`, plus porte lourde | 1,1 s | non | -12 | 2 | les deux, placé | numpy | P1 |
| machines à écrire par une fenêtre | `machines-a-ecrire`: trois machines à rythmes différents, timbre de la sonnette de fin de ligne | 14 s | oui | -24 | 3 | placé sur une fenêtre, jour | numpy | P1 |
| terrasse de café | `terrasse`: tintements, soucoupes, murmure de babil près de l'oreille | 24 s | oui | -22 | 3 | placé, Arcades, 7 h à 23 h | numpy | P1 |
| radio par une fenêtre | `radio-fenetre`: un air de dix pas en bande étroite (voix de Colombe, en babil), parasites | 30 s | oui | -26 | 3 | placé, nuit, Arcades | FluidSynth plus filtre | P1 |
| cabaret | `cabaret`: petit orchestre de bar derrière une porte (voir 5), passe-haut 200 Hz et passe-bas 3 kHz tant que la porte est fermée, qui s'ouvre quand elle s'ouvre | 60 s | oui | -20 | 3 | placé, de 19 h à 2 h | FluidSynth | P1 |
| canal, péniche | `canal-clapotis` (boucle), `peniche-corne` (une note grave de sol 2, 2,5 s, -12), `pont-tournant` (alarme à deux sons, chaînes, moteur: 9 s, -12, à l'heure fixe) | 8 s, 2,5 s, 9 s | oui, non, non | -24 | 3 | placé, Quais | numpy | P2 |
| accordéon de rue | `accordeon-de-rue`: un air de 50 s joué par un habitant, placé, avec des silences de pause; Arcades de 12 h à 19 h | 50 s | oui | -18 | 3 | placé | FluidSynth | P2 |
| arroseuse de rue, 4 h | `arroseuse`: brosses rotatives et jet sur pavé, moteur sourd qui passe | 20 s | non | -18 | 3 | placé, nuit, une fois | numpy | P2 |
| aube et livraisons | `aube-livraisons`: cageots, rideaux, sonnette de triporteur, un chien lointain | 20 s | non | -20 | 3 | placé, 5 h à 6 h 30 | numpy | P1 |
| enseignes allumées | `enseignes-bourdon`: bourdonnement électrique très bas (100 et 200 Hz), proportionnel au nombre d'enseignes visibles | 8 s | oui | -36 + 0,5 dB par enseigne (max -28) | 3 | les deux | numpy | P2 |
| ascenseur du siège (saute le cinquième) | `ascenseur`: grille, cage, deux notes de sonnette (si, ré) à l'étage | 4 s | non | -12 | 2 | les deux, placé | numpy | P2 |
| pluie en ville | `pluie-ville`: gouttes sur pavé, gouttière, parapluies qui claquent; remplace une partie de la rumeur | 30 s | oui | -22 | 3 | les deux, jour | numpy | P1 |

**La nuit éclairée qui ne se tait jamais**: de 23 h à 5 h, `fond-ville` descend à -28 et `foule-babil` à d = 0,10, mais il reste toujours, par roulement dans le temps (un son tiré toutes les 8 à 20 s, placé, jamais deux semblables de suite): un tram qui passe (jusqu'à la dernière rame à 23 h 30), une radio, le cabaret, le canal, une machine à écrire de nuit, une péniche, un pas de passant attardé. C'est l'inverse de Combe: ici, un son isolé toutes les 8 à 20 s; là-bas, toutes les 20 à 45 s.

## 5. Musique de Hautefonte

### 5.1 Règles de couleur

- **Hauteur**: tout reste dans les **sept notes de sol majeur**, comme Aubrune, **mais avec d'autres centres** (la dorien, ré mixolydien, do lydien, mi éolien). Raison: les sept jingles d'Aubrune (prise nouvelle, étape, quête, repas, collection, réveil, arrivée) sont écrits sur sol et sonnent dans tous les lieux; avec un autre jeu de notes (do majeur: fa naturel), ils frotteraient contre la musique. Les fondus se font toujours sur notes communes. Un script de contrôle sur les MIDI (`verifier_ecriture.py`, existant) vérifie les sept notes.
- **Couleur**: piano droit de brasserie (GM 0 ou 1, très présent, un peu sec), contrebasse pizzicato (GM 32), balais sur la caisse claire, clarinette (71), un peu d'accordéon (21), vibraphone (11), et pour les percussions la machine à écrire et la sonnette de tram comme sons d'effets calés sur la grille. Tempo plus vif qu'à Aubrune (92 à 140 à la noire). Jamais de cuivres d'orchestre ni de cordes en nappe: c'est le studio de Duo, pas un film.
- **Motif de la ville**: la cellule `sol, mi` (tierce mineure descendante, celle de la sonnette de Jo), reprise une quarte plus haut (`do, la`), puis un saut vers `ré` qui retombe sur `sol`: sol mi, do la, ré sol. Il ne ressemble pas au motif du quai d'Aubrune (ré sol si la sol) mais tombe sur la même note: c'est la même ligne qui continue.
- **Instruments des gens** (diégétiques, sorties d'un lieu): ce que les habitants jouent dans le monde est filtré par la distance et les murs, donc les défauts de la banque General MIDI sont masqués: on y met FluidSynth sans scrupule.
- **Régie**: les règles de contexte (lieu, zone, heure, météo, saison, scène) sont les mêmes que `musique.json` d'Aubrune: une table de données; ajouter un morceau = des lignes. Silences voulus **plus courts** qu'à Aubrune: 20 à 60 s après 120 à 200 s de musique (jour), 40 à 90 s après 90 à 150 s (nuit). Fondu enchaîné de 6 s, 4 s vers un silence. La musique ne s'arrête jamais pendant une scène ni pendant le tram.
- **Niveaux**: -16 LUFS intégrés, crête sous -1 dBTP, **mesurés par `ebur128`** comme à Aubrune; Opus mono 36 kbit/s. Niveau de jeu -6 dB (jour), -8 dB (nuit et pluie). Jamais plus fort que les effets de geste.

### 5.2 Les morceaux, par quartier et par moment

Deux tiges (`fond` et `air`) comme à Aubrune, durée à la mesure entière, boucle sans couture (coupe à la longueur exacte, queue de réverbération replacée au début).

| Morceau | Quand et où | Mesure, tempo | Durée | Centre | Instruments | Source | Prod |
|---|---|---|---|---|---|---|---|
| `ville-arrivee` | arrivée dans le lieu (thème de 5,8 s) | 4/4, 120 | 5,8 s (3 mesures) | ré mixolydien | piano droit, clarinette: le motif de la ville, un coup de sonnette de tram à la fin | FluidSynth | P0 |
| `gare-jour` | Gare, 6 h à 7 h 30 et 9 h à 17 h 30 | 4/4, 120, léger swing | 64 s (32 mesures) | ré mixolydien | piano droit qui mène, contrebasse pizzicato qui marche, balais, clarinette en réponse, accordéon en accords | FluidSynth, puis Suno voie B (essai H1) | P0 |
| `ville-nuit` | partout, 23 h à 5 h | 4/4, 72 | 66,7 s (20 mesures) | la dorien | piano droit seul au début de chaque phrase, contrebasse pizzicato, balais très doux, un vibraphone qui reste; le motif de la ville, une fois | FluidSynth, puis Suno voie B (essai H2) | P0 |
| `gare-pointe` | Gare, 7 h 30 à 9 h et 17 h 30 à 19 h | 4/4, 140 | 65,1 s (38 mesures) | ré mixolydien | même famille que `gare-jour`, piano plus dense, balais plus appuyés, une machine à écrire sur la contretemps | FluidSynth | P1 |
| `arcades-jour` | Arcades, 9 h à 19 h | 4/4, 104, swing | 64,6 s (28 mesures) | la dorien | piano de brasserie, accordéon, contrebasse, clarinette, une ritournelle de terrasse | FluidSynth, puis Suno voie B (essai H3) | P1 |
| `ville-aube` | partout, 5 h à 6 h 30 | 4/4, 66 | 65,5 s (18 mesures) | ré mixolydien | piano, clarinette basse, pizzicato, rideaux en contretemps (un seul) | FluidSynth | P1 |
| `ville-soir` | partout, 19 h à 23 h | 4/4, 92 | 67,8 s (26 mesures) | la dorien | vibraphone, piano, contrebasse, balais; les fenêtres s'allument | FluidSynth | P1 |
| `ville-pluie` | pluie ou orage, jour et soir | 4/4, 84 | 68,6 s (24 mesures) | la dorien | piano, pizzicato, balais, clarinette lointaine; gouttes de vibraphone | FluidSynth | P1 |
| `tram-trajet` | scène de trajet en tram | 4/4, 112 | 16 s, boucle | ré mixolydien | balais en balancement, contrebasse, accordéon; joints de rail en percussion | FluidSynth | P1 |
| `quais` | Quais, 6 h à 19 h | 6/8, 96 à la noire pointée | 65 s (52 mesures de 1,25 s) | mi éolien | gigue: accordéon, guitare nylon, contrebasse, clarinette, claquements de bois | FluidSynth | P2 |
| `hauteurs` | Hauteurs, 6 h à 19 h | 3/4, 76 | 66,3 s (28 mesures) | do lydien | piano, harpe, flûte, pizzicato, glockenspiel rare; glycines | FluidSynth | P2 |
| `cabaret` | diégétique: derrière la porte du cabaret | 4/4, 128, swing | 60 s | la dorien | piano, contrebasse, balais, clarinette; plus vif | FluidSynth | P1 |
| `accordeon-de-rue` | diégétique: accordéon de rue des Arcades | 3/4, 100 | 50 s | ré mixolydien | accordéon seul, deux pauses | FluidSynth | P2 |
| `fete-*` | fêtes de Hautefonte (4, au cahier 4.7, un air chacune) | à fixer avec la fête | 64 s | au choix des sept notes | à fixer avec la fête | FluidSynth | P2 |
| airs de collection | fiches « Musiques » de Hautefonte (cahier, section 7, tableau des collections: 6 à 8 airs selon la colonne, à confirmer), appris ou trouvés | variable | 64 s | sept notes | leur thème est l'histoire: **jamais Suno** (leçon du pilote) | FluidSynth | P2 |

Tonalités des fondus: toute transition entre ces morceaux se fait sur les sept notes communes. Un fondu `ville-nuit` vers `gare-jour` à 5 h croise deux mouvements, pas deux tonalités.

**Poids**: 4,5 Ko par seconde et par tige (Opus mono 36 kbit/s). P0: 3 morceaux de 65 s à 2 tiges, soit environ 1,8 Mo, plus le thème (50 Ko). Complet (P0 à P2): environ 9 Mo de musique. **Le plafond musique de 12 Mo est déjà atteint par Aubrune**: Hautefonte ne peut s'ajouter qu'avec un plafond propre au lieu (question 4).

## 6. Mixage et priorités

- **Bus** (réglables par le joueur, comme à Aubrune): musique, effets, interface, ambiance. La rumeur et les couches de quartier sont sur le bus ambiance; le carillon, le tram, le haut-parleur sur le bus effets (placés); `cabaret` et `accordeon-de-rue` sur effets aussi (diégétiques), pas sur musique.
- **Priorités entre sons** (1 = jamais coupé): 1 carillon, sifflet de chef, sonnette de tram, jingles, musique d'arrivée; 2 gestes de jeu, tram qui roule, haut-parleur, portes; 3 rumeur de quartier, terrasses, machines à écrire, pas de foule, radio, enseignes.
- **Ducking**: coup de la tour: rumeur -3 dB, musique -4 dB; jingle: musique -5 à -10 dB (comme Aubrune); dialogue: rumeur -3 dB; scène: musique inchangée.
- **Voix simultanées**: plafond de 24 voix en tout, 8 `PannerNode` au plus en même temps (le reste est groupé sur un bus à panoramique fixe), 3 pour les passants. **Hypothèse à vérifier sur le PC** (processeur inconnu, graphique intégré): un `PannerNode` en HRTF coûte plus qu'un panoramique stéréo; on prend le panoramique stéréo (`equalpower`) pour tout sauf la tour (HRTF, un seul son).
- **Limiteur** sur le bus principal, crête de sortie sous -1 dBTP; compression douce (3:1) sur le bus ambiance pour que la pointe de midi ne monte pas.
- **Autre joueur**: ses gestes s'entendent, placés, 3 dB plus bas (règle d'Aubrune). Le tram, le carillon et la rumeur sont le monde: les deux les entendent de leur propre point de vue.
- **Mémoire**: mono, décodage à 24 kHz: 4,5 Mo de sons courts et environ 7 Mo d'ambiances au pire; musique résidente 13 Mo par morceau de 70 s en deux tiges (comme à Aubrune). À confirmer contre le plafond de 64 Mo de l'architecture avec le reste.

## 7. Production et contrôles

- **Synthèse du studio (numpy, pedalboard)**: toute la rumeur, les trams, le carillon, la gare, les gestes, les pas. Scripts versionnés dans `assets-src/son/hautefonte/` (même chaîne que `sons_aubrune.py`: table `SONS`, `mesurer_lot.py`, `controler.py`, planche M4A pour l'écoute du client).
- **FluidSynth (FluidR3_GM, licence MIT, déjà inscrite dans `CREDITS.md`)**: toutes les musiques, jingles et airs diégétiques; partitions en données, MIDI par mido.
- **Suno**: seulement trois morceaux longs et un repli (section 8). Chaque prise retenue a sa fiche de génération.
- **Contrôles par la mesure** (rien n'est écouté ici): spectrogramme et forme d'onde (`showspectrumpic`, `showwavespic`) de chaque fichier lus avec Read; sonie et crêtes par `ebur128` (musique -16 LUFS intégrés, crête sous -1 dBTP; sons courts limités par la crête, comme à Aubrune); raccord des boucles (`controler.py`: deuxièmes différences sous 0,45 fois le centile 99,5); rumeur de pointe mesurée en sortie de jeu (C5b: 4 à 6 dB au-dessus du jour d'Aubrune, nuit 8 à 10 dB sous la pointe); une capture sonore de 60 s à la pointe de midi et une à 23 h 30, comparées. Les seuils ne bougent pas pour faire passer un fichier.

## 8. Suno: consignes prêtes et budget

### 8.1 Leçons du pilote d'Aubrune, appliquées ici

1. **Voie B seulement**: un morceau d'après notre rendu FluidSynth (reprise, « cover ») tient la tonalité, le tempo et le motif; la consigne seule non (voie A écartée: 93 BPM au lieu de 96, mélodie nouvelle). On ne lance donc **jamais** de consigne texte seule pour un morceau.
2. **Une prise sur deux a une voix parasite** malgré l'exclusion: on demande toujours deux clips par consigne et on contrôle le spectrogramme entre 300 Hz et 3 kHz (voix, sifflement, « ooh »).
3. **La reprise rallonge** (134 s pour un rendu de 82 s, intro de 12 s, fin à partir de 2 min): on coupe une section de 64 s entre 12 s et 2 min, sur deux premiers temps de même harmonie, avec un fondu de 20 à 100 ms et une amorce d'une seconde, et on contrôle le raccord.
4. **L'outil « sons » ne fait pas de boucle longue** (17 s): il ne sert pas aux ambiances, seulement à des événements courts.
5. **Compteur de téléchargements rare**: on écoute en ligne, on ne télécharge que les candidats.
6. **Jamais de nom d'artiste ni d'œuvre dans une consigne.** Rien que du style, du tempo, de la tonalité, des instruments.
7. **Sol majeur d'Aubrune reste le jeu de notes**: le style donne le mode (« D mixolydian », « A dorian ») et dit « only the seven notes of G major, no chromatic notes ».

Mise en œuvre commune: téléverser le WAV de notre rendu (nos propres rendus seulement), cocher « Instrumental », coller le style, coller l'exclusion, deux clips. Les sources WAV (hors dépôt) et les fiches de génération (outil, consigne, identifiants, date, crédits avant et après) sont versionnées à côté, comme pour les musiques d'Aubrune.

### 8.2 Essai H1: `gare-jour` (P0)

- **Source à téléverser**: `gare-jour.wav` (rendu FluidSynth de 64 s, tiges réunies).
- **Style**: `Instrumental. Lively city tune for a busy railway station square on a weekday morning, purposeful, a little theatrical, small jazz-cafe ensemble. 120 BPM, 4/4, light swing, D mixolydian, only the seven notes of G major, diatonic, no chromatic notes. Upright piano comping and carrying the tune, walking pizzicato upright bass, brushes on snare, clarinet answering the piano, a few accordion chords, tiny bell accents. Close dry room with a little street reverb, natural dynamics, steady energy from start to end, no build-up, no intro, no ending, no fade out.`
- **À exclure**: `vocals, choir, humming, whistling, scat, lyrics, electronic drums, synth, orchestra, big band brass, string swell, epic, cinematic, fade out`.
- **Durée attendue**: 64 à 135 s, deux clips; on garde 64 s.
- **Oui si**: plus vivant que le rendu de référence en écoute A/B à -16 LUFS, tempo à 1 BPM près, aucune voix, mode tenu (mesure de chroma: aucune note hors des sept), une section de 64 s qui boucle. **Non** au moindre doute sur la tonalité, ou si l'ensemble sonne « publicité » ou « générique de télévision ».

### 8.3 Essai H2: `ville-nuit` (P0)

- **Source**: `ville-nuit.wav` (66,7 s).
- **Style**: `Instrumental. Late night in a lit city, the street almost empty but never silent, tender and a little lonely, jazz-cafe after closing time. 72 BPM, 4/4, A dorian, only the seven notes of G major, diatonic. Upright piano playing sparse phrases with room between them, pizzicato upright bass, very soft brushes, a few vibraphone notes that linger. Close warm room, very quiet dynamics, no build-up, no drums beyond brushes, no intro, no ending, no fade out.`
- **À exclure**: `vocals, choir, humming, whistling, lyrics, electronic drums, synth, pad, orchestra, string swell, brass, epic, cinematic, horror, fade out`.
- **Durée**: 67 à 120 s, on garde 66,7 s.
- **Oui si**: les silences entre phrases sont conservés (c'est ce qui fait la nuit), aucune voix, le piano plus naturel que le rendu GM; **non** si Suno remplit les silences ou ajoute un pad.

### 8.4 Essai H3: `arcades-jour` (P1)

- **Source**: `arcades-jour.wav` (64,6 s).
- **Style**: `Instrumental. Elegant shopping arcade in a stone city at midday, a little old-fashioned, warm, bright. 104 BPM, 4/4, light swing, A dorian, only the seven notes of G major, diatonic. Upright piano and accordion trading the melody, soft upright bass, brushes, a clarinet adding countermelody in the second half. Dry close room, natural dynamics, steady energy, no intro, no ending, no fade out.`
- **À exclure**: comme H1 plus `waltz, musette vocals`.
- **Même critères que H1**; et **même famille de timbres que H1 et H2** (sinon le fondu de 6 s entre quartiers trahit le changement de source). Si H1 ou H2 est un non, H3 n'est pas lancé.

### 8.5 Repli éventuel: foule (outil « sons », 17 s)

À ne lancer que si la planche d'écoute dit non au babil mêlé (section 3.2).
- `Sound effect, no music. Ambience of a busy European city square at midday seen from a balcony: distant murmur of a large crowd with no intelligible words, trams passing far away, pigeons, steady level, nothing sudden. No voices close to the microphone, no shouting, no laughter, no music.` Deux clips de 17 s à assembler en boucle de 34 s par fondu, un téléchargement.
- Critère: aucun mot intelligible, aucun éclat de voix, niveau stable.

### 8.6 Budget estimé (Hautefonte)

Hypothèse: 24 crédits ont servi à quatre consignes au premier tour du pilote, soit environ 6 crédits par consigne de deux clips; je compte **le double (12)** par prudence, à relever au premier lancer.

| Étape | Consignes | Crédits (au pire) | Téléchargements | Quand |
|---|---|---|---|---|
| H1 `gare-jour` | 2 | 24 | 1 | P0, si un oui de l'écoute en ligne |
| H2 `ville-nuit` | 2 | 24 | 1 | P0 |
| H3 `arcades-jour` | 2 | 24 | 1 | P1, après un oui sur H1 et H2 |
| Repli foule | 1 | 12 | 1 | seulement si le babil mêlé échoue |
| **Total Hautefonte** | **7 au plus** | **84 au plus** | **3 prévus, 4 au plus** | |

Les crédits ne posent pas de problème (2 501 au 2026-12-05, 84 au plus pour Hautefonte). **Le compteur de téléchargements (27) est la contrainte**: le pilote d'Aubrune en réserve 11 au plus, il en reste 16; Hautefonte en demande 3 à 4, Combe 3 à 4 (voir `combe-veilleuse/11-son.md`), et une famille complète du bourg d'Aubrune 6 à 12 si le client dit oui à l'essai 1. **Recommandation**: ne lancer que H1 et H2 pour le prototype (2 téléchargements), décider H3 et la suite après l'écoute du client, et arbitrer l'ensemble avec le manager avant tout lancement.

## 9. Liste P0 pour le prototype (place de la Gare et 60 m d'une rue des Arcades)

Fichiers à produire (hors Suno, tous synthèse numpy ou FluidSynth): `fond-ville`, `foule-babil`, `pas-foule-1`, `pas-foule-2`, `tram-roulement-lent`, `tram-roulement-moyen`, `tram-courbe`, `tram-sonnette`, `tram-perche`, `tram-freinage`, `carillon-quart-1` à `-4`, `carillon-coup`, `haut-parleur-annonce-1` à `-3`, `ville-arrivee`, `gare-jour`, `ville-nuit`. Environ 28 fichiers, 2,5 à 3 Mo. Le rendu de la scène d'arrivée (section 2) en P0 prend en plus `rame-entree`, `rame-portes`, `sifflet-chef`, `pigeons-envol` (P1 en alpha, mais indispensables pour que les trente premières secondes tiennent).

## 10. À tester chez le client (par ordre de priorité)

1. **Arrivée**: les trente secondes de la section 2 (la montée de la rumeur, la rame, le carillon placé), pour voir si on sent « une métropole » sans rien voir d'autre.
2. **Le babil mêlé** comme rumeur de foule: ressemble-t-il à une foule ou à un orchestre jouet ?
3. **Le carillon**: sait-on de quel côté est la tour en l'écoutant, dans les quatre quartiers ?
4. **La pointe de midi** aux Arcades: la rumeur couvre-t-elle la voix de la personne à côté ? (elle ne doit pas)
5. **Le haut-parleur de la gare**: sympathique ou énervant à la quinzième annonce ?
6. **La nuit**: la ville est-elle bien « toujours là » sans fatiguer ?
7. **Le PC**: nombre de voix et de `PannerNode` tenable avec le rendu, sans craquement.

## 11. Questions pour le manager

1. **Plafond de poids des sons par lieu.** Aubrune consomme 11,09 Mo sur 12 de musique. Recommandation: un plafond propre à chaque lieu, de 10 Mo de musique et 6 Mo d'ambiances et d'effets, sinon Hautefonte ne peut pas entrer.
2. **Foule: babil mêlé ou passants individuels.** Recommandation: tester d'abord le babil mêlé sur la planche P0, passer aux passants individuels si le résultat sonne jouet.
3. **L'heure de l'arrivée** (section 2, réserve): tranchée le 2026-12-05, l'heure affichée fait foi: 6 h 30, carillon de la demie, rame de 6 h 31, tram de 7 h 00 qui s'éloigne (`plan/plan.md` section 11).
4. **Téléchargements Suno**: faut-il réserver tout ce qui reste à Aubrune (famille du bourg) ? Recommandation: non avant un oui du client sur l'essai 1 d'Aubrune; sinon H1 et H2 d'abord.
5. **Événement du carillon**: la simulation peut-elle envoyer `tower_struck` (quart ou heure, lieu) comme elle envoie `clock_struck` à Aubrune ? Recommandation: oui, même brique, un champ de plus.
