# La Petite Ligne (refonte): document sonore, jalon 1

| Champ | Valeur |
|---|---|
| Statut | lot L9 (moteur, babil, sons de base, ambiances jour et nuit), lot musique d'Aubrune (10 morceaux, 7 jingles, régie par table) et deuxième lot d'effets (2026-11-11: pêche, cuisine, déco, cloches, passage à niveau, 5 h 12, porte, boutique, pièces, décision à deux, photo, pas sur bois, eau, gravier, tapis), six points d'accroche branchés (2026-11-11 au matin) et les 8 airs de la collection avec la musique des fêtes (2026-11-11), troisième lot (draisine, applaudissements, épuisette) et timbres de la musique jouée (2026-11-11 après-midi); reste: quatre briques du moteur pour la draisine (section Troisième lot), le bouton « Écouter » du carnet (section Airs), un air propre à chaque fête si le client le souhaite, les bruitages des scènes de fête |
| Rédaction | sound-designer, 2026-11-10 |
| Fichiers | sons: `games/la-petite-ligne-2/assets/commun/son/`; sources: `games/la-petite-ligne-2/assets-src/son/`; tables et moteur: `games/la-petite-ligne-2/src/audio/` (README) |

## Principes

- Un son à chaque geste, en moins d'un dixième de seconde (références de ressenti, section 3): les sons de geste durent de 0,07 à 0,4 s et partent à l'événement.
- Couleur: bois, tissu, papier, eau, clochettes en sol majeur (tout ce qui tinte reste dans l'accord de sol). Aucun son inquiétant à Aubrune.
- Les actions de l'autre joueur s'entendent, placées et 3 dB plus bas; les retours privés (refus, argent, besoins, sac plein) ne s'entendent que chez leur joueur.
- Niveaux de fichier: effets et notes de babil à -16 LUFS momentanés (les sons percussifs courts sont limités par la crête, à -1,2 dBFS au plus), boucles à -16 LUFS intégrés. Le niveau de jeu se règle en dB dans `donnees/sons.json`. Mesures: `assets-src/son/mesures.csv`.

## Sons tardifs (FJ05, 29 décembre 2026)

Un son qui ne sert que dans une ville le dit (`system` dans `sons.json`) et ne se charge que là où il sert: `tramway` (10 sons), `service` (la brasserie, 12 sons) et `rue` (écouter, nourrir, attendre, chiner). Ces quatre derniers viennent de briques qu'aucun lieu du lancement ne porte; `rue-lire` sert à Aubrune (panneaux, bornes) et reste. Effets chargés et décodés au lancement: 1 667 103 octets avant, 1 360 260 après. Si Aubrune gagnait un kiosque, ses sons reviendraient d'eux-mêmes au lancement. Ils suivent le lieu où l'on est: demandés dès qu'un joueur monte en train pour y aller, rendus quand on en repart (environ 14,6 Mo décodés). Une soirée à Aubrune n'en charge aucun, même la ville déjà visitée. Une partie reprise en ville les attend avant la première image, en même temps que les thèmes, 2 s au plus (`townWaitSeconds`, `donnees/ecoute.json`). Mesuré ici: 34 fichiers décodés en 0,1 s, 0,16 s processeur bridé six fois.

Un fichier illisible, effet ou musique, se redemande après 2, 6 puis 15 s (`donnees/ecoute.json`): sans cela, une seule des deux machines resterait muette. Un air raté reprend au bon endroit dès que son fichier est là. Sans réponse en 10 s, une lecture compte comme ratée.

## Événements

| Événement | Son | Niveau (dB) | Priorité | Variations | Qui l'entend |
|---|---|---|---|---|---|
| pas sur l'herbe, la terre, le pavé (un par foulée de 0,85 m) | `pas-herbe`, `pas-terre`, `pas-pave` | -14, -7, -7 | 3 | 3 variantes, hauteur 5 à 6 %, niveau 1,5 dB | les deux, l'autre placé |
| cible visée qui change | `cible` | -10 | 3 | hauteur 2 % | soi |
| geste réussi (général) | `reussite` | -8 | 2 | niveau 0,5 dB | les deux |
| geste réussi, ramasser | `ramasser` | -8 | 2 | hauteur 5 % | les deux |
| refus | `refus` | -8 | 2 | hauteur 3 % | soi |
| s'asseoir | `asseoir` | -9 | 3 | hauteur 5 % | les deux |
| poser (signal de l'interface `poser`) | `poser` | -9 | 2 | hauteur 5 % | soi |
| ouvrir un rangement | `rangement-ouvre` | -8 | 2 | hauteur 4 % | les deux |
| fermer un rangement (signal `rangement-ferme`) | `rangement-ferme` | -8 | 2 | hauteur 4 % | soi |
| sac plein, outil émoussé | `sac-plein`, `refus` | -8 | 2 | | soi |
| gain d'argent (vente, récompense) | `pieces-vente` (pièces qui tintent et tombent dans la bourse) | -11 | 2 | hauteur 4 %, niveau 0,5 dB | soi |
| dépense (achat, loyer) | `pieces-achat` (trois pièces posées sur le comptoir de bois) | -11 | 2 | hauteur 4 %, niveau 0,5 dB | soi |
| ouvrir, fermer le carnet (signaux) | `carnet-ouvre`, `carnet-ferme` | -9 | 2 | hauteur 3 % | soi |
| page de dialogue | `page` | -10 | 3 | hauteur 6 % | soi |
| choix (signal `choix`) | `choix` | -6 | 3 | aucune | soi |
| palier de besoin bas ou bloqué, bonus, repas à deux | `palier-bas`, `palier-bonus` | -11 | 2 | aucune (tintements accordés) | soi |
| eau de la pompe (geste de lavage) | `eau-pompe` | -10 | 3 | hauteur 3 % | les deux |
| réveil du matin (les deux ont dormi) | `reveil` | -10 | 1 | aucune | les deux |
| montée à bord | `embarquement` | -9 | 1 | aucune | les deux |
| train qui arrive | `train-arrive` | -8 | 1 | aucune | les deux |
| trajet (phase de voyage) | `ambiances/trajet` (boucle 8 s) | -16 | | | les deux |

### Deuxième lot (2026-11-11)

Sources: `assets-src/son/sons_aubrune.py` (une fabrique par son, table `SONS` avec le nombre de variantes), rendu et mesure par `duo-python assets-src/son/mesurer_lot.py`, contrôle par `controler.py`. Les cloches et sonneries ne sont pas placées: elles s'entendent dans tout le lieu, de loin (réverbération de plein air, aigus adoucis).

| Événement | Son | Niveau (dB) | Priorité | Variations | Qui l'entend |
|---|---|---|---|---|---|
| `fish_cast` | `peche-lancer`: fouet de la canne, fil qui file, bouchon posé à 0,62 s | -9 | 2 | hauteur 4 % | les deux, placé |
| `fish_hooked` | `peche-touche`: le bouchon plonge, deux tintements (sol 6, ré 7) | -6 | 1 | hauteur 2 % | les deux, placé |
| `fish_lost` raté au ferrage (`missed`) | `peche-bouchon`: « bloup » du bouchon qui remonte | -10 | 3 | hauteur 6 % | les deux, placé |
| `fish_lost` décroché (`escaped`) | `peche-casse`: claquement, corde qui vibre en descendant, sans drame | -10 | 2 | hauteur 4 % | les deux, placé |
| `fish_lost` ligne rangée (`cancelled`), signal `peche-moulinet` | `peche-moulinet`: cliquet qui accélère | -8 | 3 | hauteur 5 % | les deux, placé |
| `fish_caught` | `peche-prise`: gerbe et gouttes | -8 | 2 | hauteur 4 % | les deux, placé |
| signaux `cuisine-chop`, `cuisine-stir`, `cuisine-heat` | `cuisine-decoupe` (3 variantes), `cuisine-mijote`, `cuisine-friture` | -10, -12, -13 | 3 | hauteur 4 à 6 % | soi |
| `dish_cooked` qualité 2 ou 3 | `plat-reussi`: assiette qui tinte, ré, sol, si qui montent | -8 | 2 | niveau 0,5 dB | les deux, placé |
| `dish_cooked` qualité 1 | `plat-rate`: deux notes de bois qui descendent (ré, si), « plof » | -9 | 2 | hauteur 2 % | les deux, placé |
| `deco_changed` `drop` ou `cancel` | `meuble-poser` (2 variantes): deux appuis de bois | -8 | 2 | hauteur 5 % | les deux, placé |
| `deco_changed` `grab` ou `take` | `meuble-soulever` | -9 | 2 | hauteur 5 % | les deux, placé |
| `deco_changed` `store` | `meuble-ranger`: froissement, couvercle, note de verre | -9 | 2 | hauteur 4 % | les deux, placé |
| signal `meuble-tourner` | `meuble-tourner`: pied qui frotte puis se cale | -10 | 3 | hauteur 5 % | soi |
| `door_passed` | `porte`: loquet, grincement léger, porte refermée à 0,78 s (couvre le fondu d'entrée) | -10 | 2 | hauteur 4 % | les deux, placé |
| `shop_opened` | `clochette-boutique`: clochette de laiton sur ressort (si 6, ré 7) | -12 | 2 | hauteur 1 % | les deux, placé |
| `decision_changed` `agreed` | `decision-accord`: ré et sol ensemble, puis si (accord de sol) | -7 | 1 | aucune | les deux (l'autre 3 dB plus bas) |
| `decision_changed` `split` | `decision-desaccord`: do puis la, en suspens, sans reproche | -9 | 2 | aucune | les deux |
| `photo_taken` | `photo-declic`: déclencheur, rideau, ressort | -8 | 2 | hauteur 3 % | les deux, placé |
| scène `en-voiture` temps 1, `l-autorail-creme` temps 1 | `cloche-marthe`: trois coups de la grande cloche, juste (sol, tierce majeure), 8,5 s | -10 | 1 | aucune | les deux, dans tout le lieu |
| `clock_struck` (heures pleines de 7 h à 19 h, coup par coup, 3 s d'écart; quatre minutes de retard jusqu'au fait `aubrune.cloche.juste`) | `cloche-marthe-coup`: un coup, 5,5 s | -10 | 1 | aucune | les deux |
| scène `la-felee-sonne` temps 0 | `cloche-felee`: la petite cloche fendue, partiels désaccordés qui battent, un peu de râpe; drôle, pas inquiétante | -11 | 1 | aucune | les deux |
| `calendar_started` de `train-du-samedi`, `depart-du-train-du-samedi`, `autorail-de-5h12`, `depart-de-l-autorail` (le train passe la barrière) | `passage-a-niveau`: timbre électrique (si 5) frappé 9 fois par seconde, 3,5 s | -13 | 2 | aucune | les deux |
| scène `la-sonnerie-de-5h12` temps 1, `la-pose-longue` temps 2 | `cinq-douze`: deux coups isolés du même timbre, de loin, puis un roulement grave qu'on peut prendre pour le vent | -8 | 1 | aucune | les deux |
| pas sur `bois` (plancher), `eau` (gué), `gravier` (galets, ballast), `tapis`; `sable` joue `pas-terre` | `pas-bois`, `pas-eau`, `pas-gravier`, `pas-tapis` (3 variantes chacun) | -6, -15, -10, -12 | 3 | hauteur 5 à 6 %, niveau 1,5 dB | les deux, l'autre placé |

`monnaie`, remplacé par `pieces-vente` et `pieces-achat`, est retiré le 30 décembre 2026: un son que rien ne joue ne se livre pas. Le joueur qui cuisine entend aussi `poser` (signal `dish` de l'interface) avec `plat-reussi`: l'assiette posée sous le tintement, voulu.

**Mesures** (ffmpeg `ebur128`, fichiers décodés; `assets-src/son/mesures.csv`): sonie momentanée maximale de -16,0 à -19,4 LUFS pour les sons de plus de 0,4 s (sauf `peche-moulinet`, -22,9, limité par la crête de ses cliquets: niveau de jeu -8 dB au lieu de -10), crêtes de -1,2 à -6,9 dBFS; les sons de moins de 0,4 s (pas, découpe, meuble posé, déclic) sont limités par leur crête (-1,3 à -2,4 dBFS), mesurés de -20 à -29 LUFS par une fenêtre plus longue qu'eux, comme les pas du lot L9. Part de l'énergie sous 300 Hz: 0 à 14 % partout, sauf `meuble-poser` (49 à 52 %, sous le plafond de 60 %). Poids: 44 fichiers, 382 Ko. Mémoire décodée: environ 50 s de son mono, soit 9,6 Mo à 48 kHz, dont 30 s pour les cinq cloches et sonneries (candidates à un décodage à la demande si le plafond l'exige).

**Pas, un même niveau** (29 décembre 2026, constat C74): les trois variantes d'un sol sortent à la sonie de la plus faible (0,3 LU d'écart au plus), puis `volumeDb` met les sols à moins de 3 LU les uns des autres: en jeu, herbe -33,3, terre -33,8, pavé -34,3, gravier -33,8, bois -34,6, eau -33,8, tapis -36,1 LUFS momentanés. `controler.py` et `tests/pas-niveaux.test.ts` refusent un écart plus grand.

### Points d'accroche (branchés le 2026-11-11 au matin, `src/audio/donnees/evenements.json`, test `tests/audio-accroches.test.ts`)

| Accroche | Branchement | Son |
|---|---|---|
| Surface sous les pas | `main.ts` passe `surfaceAt` (`createSurfaceLookup`, `src/audio/sol.ts`) | `pas-herbe`, `pas-terre`, `pas-pave`, `pas-bois`, `pas-eau`, `pas-gravier`, `pas-tapis` (`vase` et `potager` rendent `terre`) |
| Gestes de cuisine | l'interface envoie `cuisine-${kind}`; `cook_step_done` porte `kind`, une règle par nature pour l'autre joueur | `cuisine-decoupe`, `cuisine-mijote`, `cuisine-friture` |
| Moulinet pendant la tirée | signal `peche-moulinet` de l'interface de pêche à chaque tour (délai minimal 200 ms) | `peche-moulinet` |
| Tourner un meuble | `deco_changed` avec `action: "rotate"` | `meuble-tourner` |
| Cloche des heures | `clock_struck` de l'hôte (`simulation/monde/cloche.ts`, réglages `reglages-cloche.ts`) | `cloche-marthe-coup` |
| Passage à niveau | `calendar_started` des quatre passages de train | `passage-a-niveau` |

### Troisième lot (2026-11-11 après-midi): draisine, applaudissements, épuisette

Sources: `assets-src/son/sons_lot3.py` (table `SONS`, et `BOUCLES` pour les sons tenus), rendu et mesure par `duo-python assets-src/son/mesurer_lot.py --lot 3`, planche par `planche_lot.py --lot 3` (`assets-src/son/ecoute/lot-3-aubrune.m4a`). Draisine: bois et fonte, rien de métallique aigu; joints de rail tous les 6 m, essieux à 1,4 m.

| Événement | Son | Niveau (dB) | Priorité | Variations | Qui l'entend |
|---|---|---|---|---|---|
| `vehicle_stroke` (`push`, `same`, `alone`) | `draisine-balancier`: le bras de bois grince sur son palier, la bielle cogne doucement en bout de course | -13 | 3 | 3 variantes, hauteur 5 %, niveau 1,5 dB | les deux, l'autre placé |
| `vehicle_stroke` `jam` | `draisine-bloque`: choc sourd et rond, court gémissement du bois, sans claquement | -11 | 2 | hauteur 4 % | les deux, placé |
| `vehicle_started` (jusqu'à `vehicle_stopped`, ou `vehicle_in` d'office pour un train) | `draisine-roulement-moyenne`: roulement tenu, joints qui claquent par paires toutes les secondes (6 m/s) | -18 | 2 | aucune (boucle de 3 s) | les deux |
| aucun pour l'instant (vitesse lente, rapide) | `draisine-roulement-lente`: roulement tenu au pas, joints toutes les 2,5 s (2,4 m/s, boucle de 5 s), `draisine-roulement-rapide`: roulement tenu plus clair, joints toutes les 0,75 s (8 m/s, boucle de 3 s) | -20, -16 | 2 | aucune | les deux |
| aucun pour l'instant (frein serré) | `draisine-frein`: le levier tombe, le patin de bois frotte la roue, frottement qui ralentit | -12 | 2 | hauteur 4 % | les deux |
| aucun pour l'instant (arrivée en bout de voie) | `draisine-butee`: tampon de bois contre la butée, petit rebond | -10 | 2 | hauteur 3 % | les deux |
| aucun pour l'instant (un essieu passe un joint) | `draisine-joint`: tic du fer, cognement du plancher | -14 | 3 | 2 variantes, hauteur 5 % | les deux |
| `vehicle_warning` | `draisine-avertissement`: sifflet de la rame, de loin (sol et ré), un long, un court | -9 | 1 | aucune | les deux |
| `music_finished`, au moins un auditeur, mot 3 | `applaudissements-enthousiastes`: onze personnes, vite, deux « bravo » et un « ah ! » sans paroles | -6 | 2 | hauteur 3 % | les deux |
| `music_finished`, au moins un auditeur, mot 2 | `applaudissements-chaleureux`: huit personnes, un « ah ! » ravi | -8 | 2 | hauteur 3 % | les deux |
| `music_finished`, au moins un auditeur, mot 0 ou 1 | `applaudissements-polis`: cinq personnes, quelques mains | -10 | 2 | hauteur 3 % | les deux |
| `fish_caught` avec `together` (l'épuisette de l'autre) | `epuisette-plonge`: l'épuisette plonge, remonte en ruisselant, le poisson frétille dans le filet | -8 | 2 | hauteur 4 % | les deux, placé |
| `fish_net_missed` | `epuisette-rate`: « flouch » mat de l'épuisette vide, deux gouttes | -12 | 3 | hauteur 6 % | les deux, placé |

Sans auditeur, pas d'applaudissements (on répète seul). L'annonce d'un train jouait auparavant `passage-a-niveau`, son tenu que rien ne faisait taire: elle a maintenant son sifflet, qui s'arrête de lui-même.

**Briques manquantes** (moteur `src/audio/moteur.ts` et `regles.ts`, hors des données):

1. Plusieurs sons pour un événement: `soundForEvent` s'arrête à la première règle. `vehicle_stopped` avec `end` doit à la fois faire taire le roulement et jouer `draisine-butee`. Proposition: un champ `"also": true` sur une règle, qui laisse la recherche continuer après elle.
2. Boucle réglée par une valeur de l'état: le roulement suit la vitesse (`speed` du véhicule dans la tranche du lieu, de 0 à `speed.max`). Proposition: une table `held` dans `reglages.json` (`{ "sound": "draisine-roulement", "source": "vehicle.speed", "steps": [[0.3, "lente"], [3.5, "moyenne"], [6.5, "rapide"]] }`) lue par `frame()`, avec fondu croisé de 0,3 s entre deux allures et `playbackRate` de 0,9 à 1,1 dans chaque allure; les trois fichiers se raccordent (même grain, même niveau de fichier).
3. Frein: aucun événement quand `state.brake` change (`vehicules/index.ts`); il faudrait `vehicle_brake` (`on`: vrai ou faux), ou la brique 2 sur `vehicle.brake`.
4. Joints de rail: un compteur de distance comme `StepTracker` (`pas.ts`) sur la position du véhicule, `joint` tous les 6 m pour chaque essieu (1,4 m d'écart). En attendant, les claquements sont dans les boucles de roulement.

**Mesures** (`mesures.csv`, `mesurer_lot.py --lot 3`): crêtes de -1,4 à -8,9 dBFS; sons longs de -15,9 à -22,4 LUFS momentanés (les roulements limités par la crête de leurs joints); part de l'énergie sous 300 Hz: 0 à 46 % (`draisine-bloque` 46 %, roulements 41 à 45 %, sous le plafond de 60 %). Raccord des roulements: lus dans Chromium à 44,1 et 48 kHz par `AudioBufferSourceNode` en boucle, la suite après le raccord est identique au fichier (écart nul), et le saut au raccord reste dans la plage des sauts ordinaires (centile 69 à 98); l'écart entre les deux bords de la boucle est le seul bruit de codage (0,8 à 1,8 % de la crête). Poids: 17 fichiers, 295 Ko; les sons du jeu passent à 1,45 Mo et 97 fichiers (plafond 1,8 Mo et 120).

### Musique jouée: timbres (2026-11-11 après-midi)

`src/audio/musique/donnees/timbres.json`: cornet à douze harmoniques décroissantes (cuivre rond, passe-bas 4,2 kHz, attaque 32 ms qui retombe à 80 %, vibrato de 11 cents à 5,4 Hz après 280 ms), clarinette à harmoniques impaires dominantes (attaque 48 ms, tenue 88 %, vibrato discret de 4 cents). Rendu hors ligne par le vrai moteur (`ecoute-musique-jouee.cjs`, `assets-src/son/ecoute/musique-jouee.m4a`) sur « Marche de la halte »: chaque instrument seul à 4,4 et 4,6 dB au-dessus de l'accompagnement (soliste qui passe devant sans écraser), mélange à -16,0 LUFS, crête -5,0 dBFS (duo du canon: -2,2 dBFS). Note fausse (`MUSIC.sound`, simulation): elle part 41 cents bas et s'affaisse à 98 cents en 60 ms environ (mesuré). Le format n'a ni souffle d'attaque, ni éclat qui suit l'intensité, ni glissé d'entrée: ce sont trois champs à ajouter au schéma et à `scene.ts` si le client veut des cuivres plus vivants.

### Quilles de la Halte (2026-12-04)

Sources: `assets-src/son/sons_quilles.py` (fabriques, calage sur la piste), `quilles_donnees.py` (écrit les entrées de `sons.json` et les règles de `evenements.json` depuis les mêmes durées de course), rendu et mesure par `duo-python assets-src/son/mesurer_lot.py --lot quilles`. Test: `tests/audio-quilles.test.ts`. Tous joués sans position (la piste est devant les deux joueurs), `audience: both`.

Calage: la boule part à 1,6 + 2,8 x force m/s et freine de 0,55 m/s2 (fiche du jeu): elle atteint la première quille (4,385 m) en 1,2 s (force 0,85) à 3,2 s (force 0,23). Le roulement existe donc en 8 versions par tranche de force (`quilles-roulement-1` à `-8`, de la durée exacte de la course), et les chocs partent avec un départ différé (`delay` d'une règle) égal à ce temps.

| Événement | Son | Niveau (dB) | Priorité | Variations | Départ |
|---|---|---|---|---|---|
| signal `quilles-lancer` (le lanceur lâche la boule) | `quilles-lache`: appui du buis sur le chêne, rebond, début de roulement | -9 | 2 | 2 variantes, hauteur 4 % | tout de suite, lanceur seul |
| `skittles_rolled`, force de 0,20 à 0,90 | `quilles-roulement-1` à `-8`: grondement sur le bois qui suit la vitesse, tic des lattes (0,14 m), « tac » au joint de la planche à 2,8 m | -12 | 3 | hauteur 1,5 % | tout de suite |
| `skittles_rolled`, 7 quilles ou plus (`big`) | `quilles-chute-beaucoup`: choc puis déferlante de bois | -6 | 2 | 3 variantes, hauteur 3 % | au choc |
| `skittles_rolled`, 2 quilles ou plus | `quilles-chute-quelques` | -7 | 2 | 3 variantes, hauteur 4 % | au choc |
| `skittles_rolled`, 1 quille | `quilles-chute-une` | -8 | 2 | 3 variantes, hauteur 4 % | au choc |
| `skittles_rolled`, quille touchée qui ne tombe pas | `quilles-touche`: « tac » et quille qui branle | -10 | 3 | 2 variantes, hauteur 4 % | au choc |
| `skittles_rolled` avec `chief` | `quilles-chef`: coup de sifflet bref (sol 6), en plus de la chute | -8 | 1 | hauteur 1 % | au choc |
| `skittles_rolled` avec `butt` | `quilles-butee`: coup sourd contre la butée, rebond | -9 | 2 | hauteur 3 % | arrivée en butée (course x 1,08) |
| `skittles_rolled` avec `gutter` (rigole) | `quilles-rigole`: roulement, chute au bord, grondement creux | -11 | 2 | hauteur 2 % | tout de suite (3,2 s) |
| `skittles_rolled` avec `jump` | `quilles-saut`: roulement, « clonc » au joint, rebonds, murmure des spectateurs | -9 | 2 | hauteur 2 % | tout de suite (2,6 s) |
| `skittles_rolled` avec `soft` (trop faible) | `quilles-roulement-court`: le grondement s'éteint avant les quilles | -12 | 3 | hauteur 2 % | tout de suite (2,9 s) |
| `skittles_started`, sans `honor` | `quilles-tronc`: pièce à la fente (ré 7, sol 6), boîte de bois creuse | -10 | 2 | 2 variantes, hauteur 3 % | 0,3 s après la mise |
| `skittles_ended` avec lot (`prize` > 0, hors remboursement) | `quilles-lot`: poignée de pièces et deux notes (ré 6, sol 6) | -8 | 1 | aucune | 0,2 s |
| `skittles_ended` avec `record` | `quilles-record`: craie sur l'ardoise, puis ré, sol, si | -7 | 1 | aucune | 2 s (après le lot) |

Briques ajoutées au moteur (`src/audio`, hors simulation): `delay` (secondes) sur une règle d'événement, et condition `{ "has": "valeur" }` pour un champ liste (les marques `special` d'une boule).

**Limites connues**: l'événement ne dit pas la durée de la course, elle est déduite de la force (la ligne droite; une boule déviée touche une quille un peu plus tôt ou plus tard, de l'ordre de 0,1 à 0,3 s). L'issue `out` (boule qui sort de la planche après avoir touché) n'a pas de marque dans `special`: elle joue la chute des quilles, sans son de sortie. Le nombre de quilles est déduit des points (bonus de 3 et de 10 compris): une quille annoncée touchée mais debout peut sonner « quelques ». Un `skittles_ended` arrive peut-être avant la fin du dernier roulement: le lot et le record sont différés de 0,2 s et 2 s.

### Gestes qui étaient muets (30 décembre 2026)

Relevé des événements du jeu contre la table: le filet à insectes, l'atelier, la basse-cour, le courrier, un meuble rangé depuis le sac et un objet donné ne faisaient aucun bruit; semer et arroser n'avaient que le tintement général. Un seul fichier neuf (`geste-filet`): le plafond des sons d'Aubrune (1,8 Mo, `tests/poids-paquet.test.ts`) n'avait plus que 5 769 octets de libre, il en reste 795. Les autres réemploient un fichier qui a le bon grain, à leur propre niveau. Test: `tests/sons-gestes-muets.test.ts`.

| Événement | Son | Pourquoi ce fichier | Qui l'entend |
|---|---|---|---|
| `gesture_done` `sow` | `geste-cueillette-sol` | la main dans la terre, froissement bas | les deux, placé |
| `gesture_done` `water` | `geste-arroser` (fichiers `pas-eau`) | de l'eau qui tombe en gouttes, trois variantes | les deux, placé |
| `net_swung` | `geste-filet`: souffle doux qui monte puis retombe, sans claquement; plus `ramasser` si un insecte est pris | son neuf (`sons_gestes.py`) | les deux, placé |
| `craft_hit`; `crafted` | `atelier-coup` (fichier `geste-hache`, 2 dB plus bas, un coup par seconde); `reussite` | un choc sec sur du bois | les deux, placé |
| `tool_sharpened` | `draisine-frein` | un frottement qui tourne et ralentit; il dure 1,2 s pour un tour de meule de 1 s | les deux, placé |
| `shelter_filled`; `shelter_collected` | `abri-grain` (fichiers `pas-gravier`); `ramasser` | des grains qui roulent | les deux, placé |
| `animal_petted` | `abri-caresse` (fichiers `pas-herbe`) | un froissement doux: des plumes | les deux, placé |
| `furniture_stowed`; `item_given` | `meuble-ranger`; `poser` | les mêmes gestes, déjà sonorisés ailleurs | les deux, placé |
| `mail_taken` | `page` | on ouvre une lettre | soi |
| `ate` | `geste-cueillette-main` | un petit claquement sec et bref: on croque | les deux, placé |
| `villager_gift` | `poser` | le même geste que donner à l'autre joueur | les deux, placé |
| `tool_upgraded` | `reussite` | l'outil revient meilleur: une réussite, après les pièces | les deux, placé |
| `room_supplied` | `meuble-poser` | du bois qu'on dépose, deux appuis; plusieurs matériaux d'un coup ne font qu'un bruit | les deux, placé |
| `alarm_set` `set`, `off`, `rings` | `peche-moulinet`; `poser`; `reveil` | un cliquet qui accélère: on remonte la mécanique; une tape sur le bouton; la sonnerie du matin, pour un seul dormeur (à deux, `day_started` la joue déjà). Fini 20 s avant les coups de 5 h 12 | les deux, placé |
| `bag_changed` | `meuble-ranger` | un froissement de toile puis un rabat qui se ferme | les deux, placé |

Restent sans son à eux, relevé du 30 décembre 2026 (la première liste en oubliait):

- **Il faudrait un fichier neuf, donc de la place**: une poule qui arrive (`animal_arrived`, un gloussement).
- **Déjà couverts par autre chose**: réparer, acheter, vendre, livrer (les pièces); les coups de récolte et de potager (`work_hit`: le son du geste); une prise ou une étape de quête (leur petit air).
- **Exprès**: un insecte qui s'enfuit (il se voit); la pluie qui arrose le potager (elle se voit, et son air `bourg-pluie` joue de jour; aucune ambiance de pluie n'existe); les ouvertures d'écran et les allées et venues des habitants.

## Babil

Une note par lettre annoncée par l'interface (toutes les trois lettres, réglage de l'interface), sur un timbre d'instrument: voyelle plus longue, consonne plus brève, `?` monte, `.` retombe, `!` appuie. Même caractère, même degré de la gamme: la voix se reconnaît d'une phrase à l'autre.

| Voix (champ `voice` de la fiche) | Timbre | Tonique | Caractère |
|---|---|---|---|
| `medium` | clarinette | mi 4 | neutre, pentatonique majeure |
| `low` | basson | ré 3 | posé, gamme mineure |
| `grumpy` | basson | si 2 | lent, demi-ton grinçant |
| `high` | flûte | do 5 | vif |
| `shy` | flûte | mi 5 | court et retenu |
| `bright` | boîte à musique | sol 5 | clair |
| `soft` | ocarina | la 4 | rond, lent |
| `bouncy` | marimba | sol 4 | sautillant, large étendue |

## Ambiances

`jour` (vent, feuillage, oiseaux, 32 s) et `nuit` (vent grave, grillons, 32 s) en boucle, fondues à puissance constante selon l'heure (aube 5 h 30 à 7 h 30, soir 19 h à 21 h, fondu de 3 s); `trajet` (rails, 8 s) remplace les deux pendant le voyage. Niveaux de couche: -22 dB (jour, nuit), -16 dB (trajet).

**Chaque lieu dit les siennes** (30 décembre 2026): `places` dans `ambiances.json`. Aubrune déclare `jour` et `nuit`, comme avant. Hautefonte a son fond à elle, `rue-rumeur` (deux trams au loin, une charrette, un marteau; -22 dB le jour, -28 dB la nuit), à la place des oiseaux et des grillons: fiche dans `games/la-petite-ligne-2/assets-src/son/rue-rumeur.md`. Un lieu qui ne déclare rien est muet: Combe-Veilleuse l'est. Un lieu peut aussi écrire un silence pour une scène: l'hôte l'annonce aux deux machines, comme ceux de la musique. Recette: `games/la-petite-ligne-2/src/audio/README.md`.

**Le train de nuit du prologue** (29 décembre 2026, IN02): jusque-là, on y entendait le vent et les grillons, sans musique: le lieu n'est pas un voyage pour le jeu, et aucune règle ne le nommait. Maintenant, `trajet` y joue (`aboard` dans `ambiances.json`). Pendant « Le compartiment », le wagon seul: ce sont les premières répliques du jeu, on les laisse s'entendre. Puis `train`, 6 dB plus bas qu'en voyage, tunnel compris. À « L'arrêt », le train est immobile et ne repart plus: ni musique ni roulement, de la scène jusqu'à la descente. Il est 6 h et la porte « bâille sur le jour »: on entend le petit matin du dehors (la couche `jour`, nommée par `outside` dans `ambiances.json`), pas les grillons. Le trajet qui suit la porte est déclaré « déjà à quai » (`berthed` dans l'effet `travel_to` de `terminus.json`): le train ne roule pas, donc ni roulement, ni musique de voyage, ni freinage; l'oreille reste dans le wagon arrêté jusqu'à la descente, où le thème sonne tout de suite. Un trajet sans ce champ roule et freine.

## Musique (lot musique, 2026-11-10)

Réponse 72 du client: « un air différent selon l'heure et la météo, et selon les lieux ». Direction: maquette de train miniature, douceur (bible artistique 1), petite formation acoustique (accordéon, guitare nylon, clarinette, piano, contrebasse, glockenspiel, brosses), jamais d'accord tendu: Aubrune ne fait pas peur, même au 5 h 12. On garde l'esprit de l'ancien jeu (acoustique, sol majeur, boucles propres, repos de la musique), pas ses morceaux: le fil est un **motif du quai** nouveau, ré, sol, si, la, sol (une quarte, une tierce, un pas qui redescend, un repos). Tout le détail technique est dans `src/audio/musique/README.md`.

### Le système

- **Une table de données** (`src/audio/musique/donnees/musique.json`): des règles « contexte vers morceau » (lieu, zone, tranche horaire, météo, saison, phase de voyage, scène en cours, événement du calendrier; première règle qui convient), des **couches** qui s'appliquent ensemble (pluie ou brume: passe-bas à 4,2 kHz, air 3 dB plus bas, ensemble 1,5 dB plus bas; orage: passe-bas à 3 kHz; nuit: air 6 dB plus bas, passe-bas à 5,5 kHz; hiver: un peu plus doux), des rythmes de silence, des jingles. Ajouter un morceau ou une règle = des lignes de données.
- **Fondus**: enchaîné de 6 s entre deux morceaux (les deux tiges changent ensemble), 4 s vers un silence ou depuis un silence; niveaux de tige et passe-bas se déplacent en 2 à 4 s (pas de saut quand la pluie tombe).
- **Zones et intérieurs** (29 décembre 2026): une zone change la musique après 18 s passées dedans en marchant, pour qu'une simple traversée ne change rien (passerelle des Jardins: 9 m; berge vers le moulin: 25,4 m, 17 s à la marche), après 5 s pour qui s'y arrête (pêcher, s'asseoir), après 2 s par une porte. Un lieu sans règle joue la `music` de son `lieu.json`.
- **Ensemble** (29 décembre 2026): les deux joueurs sont dans la même pièce, souvent sans casque. La position d'un air suit l'heure de session (modulo sa durée): deux machines dans la même zone jouent le même air au même endroit, et un air quitté puis retrouvé a continué sans soi. Un écart de plus de 80 ms pendant 2 s (une pause) se rattrape par un fondu de 0,3 s; le seuil se juge à l'oreille, chez le client. Après une mise en veille, l'ordinateur réveillé garde son ancienne heure 11 s environ: 7,6 s au plus pour la mesurer (`packages/liaison/tests/veille.test.ts`), 1 s pour la donner au jeu, 2 s pour se recaler. L'heure lue par le jeu lui-même n'est pas essayée: voir « À tester chez le client ».
- **Entrées** (`entrance` d'une règle): la veillée et les fêtes ont leur propre calendrier, compté en temps réel depuis leur début: il s'ouvre sur une plage de jeu entière, donc coupe le silence en cours, et l'air entre en 2 s. Le bal ou la nuit d'une fête s'ouvre ainsi à 18 h. Une scène qui arrête l'horloge du jeu n'arrête pas un silence. Partir et revenir n'en relance pas une: on retrouve celle de l'autre joueur. La veillée du quai et les bals refusent la couche de nuit (`without`); la Nuit des lumignons et la veillée du premier train la gardent. La valse du quai ne joue ni à la rivière ni hors du bourg (`outside`).
- **5 h 12** (29 décembre 2026): la sonnerie ouvre le mystère. De 5 h à 5 h 15 (31 s), l'ambiance seule: rien ne couvre les coups. Pas plus tôt: elle peut suivre un silence de nuit, et 4 h 45 laissait jusqu'à 3 min 40 sans musique, contre 3 min au plus. Limite: avec « La pose longue », la scène s'ajoute, une seconde de fondu, la lecture de la première réplique, puis 7 s de coups: 3 min 20 au pire pour vingt secondes de lecture, sans borne si l'on ne lit pas. Le mystère entre ensuite en 4 s, jusqu'à 5 h 45 (62 s). Dans `la-sonnerie-de-5h12`, `la-pose-longue` et `l-autorail-creme`, il entre quand le son des coups est fini (7 s, ou 8,5 s pour la cloche de Marthe), que l'on lise vite ou non, et il continue après la scène. Une scène lancée plus tard, le mystère déjà là, le fait taire en 0,3 s avant ses coups. Le départ (`en-voiture`) a les mêmes coups à nu puis `air-sonnerie-de-5h12`, l'air de la veillée du premier train: c'est un adieu, pas une énigme. L'air continue après la scène, sous l'écran de fin de chapitre, jusqu'à 5 h 45, ou jusqu'à ce que les deux joueurs ferment l'écran s'ils partent plus tard. « Écouter » au carnet s'arrête et ne se lance pas pendant des coups, ni pendant que l'autre joue d'un instrument à portée. Lue d'une traite, une scène finit avant ses coups: l'air attend quand même leur fin. Les trois coups fêlés de `la-felee-sonne`, la nuit, sonnent à nu de même, puis `bourg-nuit` revient. À écouter chez le client.
- **Au lancement**: une faute de la table n'arrête jamais le jeu chez le joueur; l'entrée fautive est écartée et dite au journal, une référence morte laisse jouer ce qui la porte. Les effets, le babil, les ambiances et les timbres suivent la même règle. Exception: une seule durée abîmée dans `timing` coupe toute la musique, dit au journal; sans repères de temps, mieux vaut le silence qu'une musique au hasard (les effets, eux, continuent). Le journal nomme le fichier d'un son muet. Les essais, eux, refusent la table.
- **Recette: donner un air à un endroit du plan**. 1. Trace la zone dans la source du plan, par l'Atelier: elle arrive dans `carte.json` en `musicZones: [{ "name": "riviere", "polygon": [[x, y], ...] }]`. 2. Si le nom est neuf, ajoute dans `musique.json` une règle avec `places` et `zones` (ce nom), avant les règles générales du lieu. 3. La première zone de la liste qui contient le joueur l'emporte, avant les zones du jeu; un intérieur passe avant elle. 4. Laisse-lui plus de 27 m de long (18 s à la marche), sinon personne ne l'entend; compte la berge dans la largeur d'une traversée. 5. `pnpm test`: un nom que personne ne lit, ou qu'aucun lieu ne porte, est refusé.
- **Silences voulus**: après 150 à 240 s de musique (90 à 150 s la nuit, 240 à 360 s pour les fêtes et veillées), 50 à 100 s de calme (115 à 145 s la nuit, 40 à 70 s pour les fêtes) où seule l'ambiance reste. Pas de silence pendant le voyage ni les scènes qui ont leur musique; une autre scène peut commencer dans un silence, qui finit à son heure. Le calendrier se déduit de l'heure de session et de la graine de la partie: l'hôte calcule les cinq prochains silences et les annonce aux deux machines, qui se taisent ensemble, même quand l'un est à la rivière ou voit une scène finir plus tard que l'autre. Pendant une pause de Duo, cette avance couvre 16 minutes réelles au moins; au-delà, la musique joue sans silence jusqu'à la reprise. Quand le rythme change (21 h, fin d'une fête), un silence commencé va à son terme et la plage de jeu en cours compte dans la suite: les bornes tiennent. Seule exception: l'ambiance seule de 5 h à 5 h 15 (31 s) n'est pas un silence du rythme et peut suivre un silence de nuit. Passé son minimum, un silence finit au premier début de l'air, au plus tard à sa borne haute, et l'air entre alors en fondu. Un silence varie moins que les plages de jeu, sinon elles sortiraient de leurs bornes ou reviendraient au même intervalle: la table le refuse. Après une nuit dormie, le matin commence en musique, sur une plage entière. En arrivant dans un lieu, on entend au moins 60 s de sa musique, comptées à la descente du wagon.
- **Thème d'arrivée**: un lieu qu'on atteint (ou la partie qui commence) joue son thème court de 5,8 s, la musique attend 5 s. En train, il sonne quand on descend, pas au départ: le train s'arrête d'abord (7 s, `trainStopSeconds`), puis le thème, puis la musique. Il part à la même heure sur les deux machines (`simulation/ambiance/theme.ts`): l'hôte attend le freinage fini et les deux images revenues, puis annonce l'heure un peu d'avance, 2 s au plus après la seconde image, ou au bout de 10 s si l'une reste noire. Limite gardée exprès: ces 10 s sont en temps réel, donc sur une machine qui met plus longtemps à montrer le lieu, le thème sonne avant l'image; sans cette borne, une machine bloquée priverait l'autre de son thème. Une image qui se fige (disque, ombres) n'est pas une pause: l'heure dite reste la même, et la machine qui se réveille prend le thème en marche, là où l'autre en est, ou s'en passe s'il est fini (JQ01, 30 décembre 2026). Seule la pause de Duo fait redire une heure. L'avance de l'annonce se règle dans `musique.json` (`themeNoticeSeconds`). La minute de musique garantie se compte de là. Il attend aussi la fin d'un petit air commencé, des coups de cloche et d'une pause de Duo: une coupure à l'arrivée ne le fait pas sonner chez l'un sans l'autre, l'hôte annonce une nouvelle heure à la reprise, freinage de l'invité compris. Pendant cette pause, l'air du trajet continue (l'autre machine peut encore rouler) et s'éteint avant le thème; la minute de musique garantie se compte après lui. Qui relance son jeu pendant un trajet descend avec l'autre: freinage, thème, musique. Un air écouté au carnet pendant le trajet se tait à la descente. Déjà commencé quand des coups partent, il est coupé et ne se rejoue pas. Le joueur qui relance son jeu en pleine partie ne l'entend pas: il retrouve tout de suite l'air de l'autre. « Écouter » au carnet attend sa fin. Une machine qui met plus de 2 s à décoder ses thèmes est seule à ne pas l'avoir, à ce lancement-là; son journal le dit (« thèmes pas prêts après 2 s »). Au lancement, la partie attend que ce thème soit décodé, 2 s au plus (`openingWaitSeconds`); au-delà, elle s'ouvre sans lui et la musique n'attend pas.
- **Jingles**: la musique recule de 5 à 10 dB pendant le jingle et revient doucement. Un seul quand plusieurs naissent à moins de 0,3 s (`jingleGroupSeconds`; la fin d'une quête suit sa dernière étape de 0,2 s au plus), le plus important: arrivée, quête finie, collection complète, réveil, prise nouvelle, repas partagé, étape de quête, dans cet ordre. À plus de 0,3 s, chacun sonne, même si le premier n'est pas fini: limite acceptée, pas de file d'attente. Pendant des coups de cloche à nu, le plus important attend leur fin (5 s pour « La Fêlée sonne », 7 ou 8,5 s ailleurs: la durée du son des coups, pas celle de la scène, même si une autre scène prend la place entre-temps): se taire ferait perdre la récompense, sonner couvrirait les coups. L'autre joueur entend les jingles « les deux » 3 dB plus bas; le repas partagé ne s'entend que chez son joueur.
- **Réglage du joueur**: volume de la musique séparé (`setSettings({ music })`, défaut 0,8, clé `la-petite-ligne-2.musique`) et coupure; le curseur « Volume » du carnet s'applique par-dessus, aux effets comme à la musique (29 décembre 2026). Elle sort sur le bus `music` du SDK, sous les effets (niveau de jeu -6 dB au volume d'origine: `levelDb` -4,06 et curseur à 80 %).

### Morceaux (60 à 90 s, boucle sans couture, deux tiges `fond` et `air`)

| Morceau | Quand | Mesure, tempo | Durée | Tonalité (centre) | Instruments |
|---|---|---|---|---|---|
| `bourg-aube` | 5 h à 8 h | 4/4, 60 | 64 s | sol | piano en arpèges, glockenspiel, contrebasse à l'archet, clarinette dans la seconde moitié |
| `bourg-matin` | 8 h à 12 h 30 | 4/4, 96 | 80 s | sol | guitare, contrebasse, accordéon puis clarinette au motif, piano et glockenspiel à la reprise |
| `bourg-apres-midi` | 12 h 30 à 18 h | 6/8, 90 | 64 s | sol | clarinette puis accordéon, guitare, contrebasse, piano, glockenspiel |
| `bourg-soir` | 18 h à 21 h | 4/4, 80 | 72 s | mi (mode relatif: le motif décalé d'un degré) | accordéon lent, guitare, contrebasse, clarinette en tierce, éclats de glockenspiel |
| `bourg-nuit` | 21 h à 5 h, et `la-felee-sonne` après ses coups | 4/4, 60 | 64 s | sol | piano seul (le début de chaque phrase du motif), contrebasse à l'archet, un éclat de verre de loin en loin |
| `bourg-pluie` | pluie, orage, neige, de jour | 4/4, 80 | 72 s | sol | piano doux, gouttes de glockenspiel, contrebasse à l'archet, clarinette lointaine |
| `riviere` | zone `riviere` d'Aubrune (zone `r` de la carte) | 6/8, 72 | 70 s | ré mixolydien (mélodie une quarte plus bas) | guitare qui coule, piano en ruisseau aigu, clarinette, glockenspiel |
| `train` | embarquement, voyage, prologue (6 dB plus bas), visiteur du samedi | 4/4, 120 | 64 s | sol | brosses en balancement, contrebasse qui marche, guitare, accordéon puis clarinette |
| `mystere` | 5 h 15 à 5 h 45; scènes `la-sonnerie-de-5h12`, `la-pose-longue` et `l-autorail-creme`, après leurs coups (et `sonnerie`, lieu d'essai) | 4/4, 60 | 60 s | mi mineur | quelques notes de piano séparées de silences, contrebasse à l'archet, éclats de verre |
| `fete` | événement de fête | 3/4, 108 | 80 s | sol | valse: contrebasse, guitare, accordéon, clarinette, piano, glockenspiel |

**Tonalités compatibles.** Les dix morceaux et les sept jingles n'emploient que les sept notes de sol majeur (sol, la, si, do, ré, mi, fa dièse), vérifié sur les fichiers MIDI par `verifier_ecriture.py`. Les centres sont des degrés de la même gamme (sol, mi, ré): n'importe quel fondu enchaîné se fait sur des notes communes, sans frottement, et les jingles, écrits sur sol, s'accordent à tous. Les tempos diffèrent (60 à 120): sur 6 s de fondu, ce sont deux mouvements qui se croisent, jamais une dissonance. Les ambiances et les motifs d'habitants (sol majeur) restent justes aussi.

### Jingles (2 à 4 s, plus le thème d'arrivée de 5,8 s)

| Jingle | Événement | Son | Durée |
|---|---|---|---|
| `prise-nouvelle` | `collection_found` avec `first` (les deux, l'autre plus bas) | arpège de glockenspiel qui monte (ré, sol, si, ré) sur un accord de guitare et d'accordéon | 2,7 s |
| `etape-quete` | `quest_step_done` (les deux) | la quarte du motif, clarinette et verre | 2,0 s |
| `quete-terminee` | `quest_done` (les deux) | le motif complet posé sur sol | 4,2 s |
| `reveil` | `day_started` quand les deux ont dormi | arpège de guitare qui monte, clarinette, éclat de verre | 4,0 s |
| `repas-partage` | `meal_shared` (soi seulement) | trois notes d'accordéon en valse, basse qui rebondit | 3,8 s |
| `collection-complete` | `collection_completed` (les deux) | cascade pentatonique de glockenspiel, accord de sol qui s'ouvre | 3,6 s |
| `arrivee-aubrune` | arrivée dans le lieu (`arrivals`) | le début du motif du quai, accordéon et guitare | 5,8 s |

### Niveaux et poids (mesurés, `assets-src/son/musique/mesures.csv`)

- Chaque morceau, tiges additionnées, mesuré par `ebur128` de ffmpeg sur les fichiers décodés: -16,0 à -16,5 LUFS intégrés (cible -16, tolérance 0,7), crêtes vraies de -1,6 à -5,1 dBTP (plafond -1); le rendu corrige son écart avec la mesure de ffmpeg (trois passes). Chaque tige est 1 à 7 dB sous le morceau (mesure ci-dessus) pour que leur somme retombe à -16.
- Poids: 6,4 Mo pour les 17 fichiers de jeu (11,09 Mo avec les 8 airs de la collection, plafond 12 Mo), Opus mono 36 kbit/s. Mémoire: décodés à 24 kHz, un morceau de 70 s pèse 13 Mo (deux tiges); un morceau résident en plus de celui qui joue: 27 Mo en régime, 40 Mo au pire pendant un fondu (à confirmer contre le plafond de 64 Mo de l'architecture avec le reste du son).
- Niveau de jeu: musique -6 dB (donc environ -22 LUFS au niveau 1), ambiance -22 dB, jingles -3 à -4 dB (musique reculée de 5 à 10 dB).

### Airs de la collection et musique des fêtes (2026-11-11)

Les huit fiches « Musiques » du carnet ont chacune leur air, au même identifiant dans `musique.json` (le morceau `air-marche-de-la-halte` est l'air de l'entrée `air-marche-de-la-halte`). Partitions: `assets-src/son/musique/airs.py` (liste `AIRS`, rendue par `generer.py` comme les autres morceaux), MIDI dans `assets-src/son/musique/midi/`. Compositions originales, sept notes de sol majeur seulement (vérifié par `verifier_ecriture.py`, aucun frottement), deux tiges `fond` et `air`, boucle sans couture.

| Air (fiche) | Intention | Écriture | Durée | Sonie, crête vraie | Poids |
|---|---|---|---|---|---|
| `air-marche-de-la-halte` | fanfare du quai | marche 2/4 à 120: bugle (trompette douce), tuba, cors, caisse claire; le trombone relance un temps avant le motif; trio à la clarinette, reprise en tutti avec glockenspiel | 64 s | -16,2 LUFS, -1,5 dBTP | 590 Ko |
| `air-valse-de-la-minute` | valse du dernier bal | 3/4 à 135, accordéon; le pont sifflé par Ambroise pendant que la pendule bat (bois très doux); reprise accordéon et clarinette en tierce | 64 s | -16,1, -1,9 | 597 Ko |
| `air-carillon-des-deux-soeurs` | complainte de la Fêlée | clarinette en mi mineur doux sur harpe et contrebasse à l'archet; puis la grande cloche (sol) et la Fêlée refondue (ré) sonnent juste, en sol, boîte à musique | 64 s | -16,0, -2,0 | 597 Ko |
| `air-chanson-des-marmites` | berceuse d'Honorine | 3/4 à 100: boîte à musique seule; le bourg la reprend à l'accordéon et à la clarinette en tapant sur les couvercles (cloche de cymbale, tom grave); elle redevient berceuse | 72 s | -16,0, -1,6 | 668 Ko |
| `air-canon-de-la-repetition` | ritournelle des grenouilles | 4/4 à 120: canon à trois voix à deux mesures d'écart (basson, clarinette, pizzicati) sur un ostinato; chacun s'arrête à son tour; le guiro fait les grenouilles | 64 s | -16,1, -1,7 | 584 Ko |
| `air-chant-de-la-coupe` | trombone du bief | blues gentil en ré mixolydien (le do naturel seule couleur bleue), 4/4 à 90 en balancement; trombone, puis appel et réponse avec la clarinette; un coup de bois par mesure pour la hache | 64 s | -16,1, -1,5 | 595 Ko |
| `air-sifflet-du-samedi` | chanson de la draisine | 6/8 à 135: guitare en arpèges qui roulent, brosses sur les éclisses; la chanson commence par deux brèves et une longue, que le sifflet double | 64 s | -16,0, -1,8 | 597 Ko |
| `air-sonnerie-de-5h12` | hymne de la ligne | le motif du quai en choral à quatre voix: harmonium, puis cor, chœur, tous; la cloche (sol et sa tierce) et un sifflet lointain | 64 s | -16,0, -2,1 | 597 Ko |

Mesures: `controler.py` sur les fichiers décodés (`mesures.csv`), raccord au plus 0,45 fois le centile 99,5 des deuxièmes différences (seuil 4). Poids des airs: 4,8 Mo; total de la musique: 11,09 Mo (plafond 12 Mo). Spectrogrammes et formes d'onde examinés: sections visibles là où elles sont écrites, aucun écrêtage.

**Musique des fêtes** (règles de `musique.json`, placées avant celle du train du samedi, qui tombe le même jour que les fêtes):

| Événement | De jour (aube, matin, après-midi) | Le soir et la nuit |
|---|---|---|
| `fete-des-barrieres-fleuries` | `air-marche-de-la-halte` (la fanfare à la barrière) | `fete` (le bal) |
| `nuit-des-lumignons` | `air-carillon-des-deux-soeurs` (les cierges de Marthe, le parvis) | `air-sonnerie-de-5h12` (l'air de nuit demandé: une lumière pour ceux qui partent) |
| `concours-de-la-soupe` | `air-chanson-des-marmites` | `fete` (« tous premiers ») |
| `veillee-du-premier-train` | `air-sifflet-du-samedi` (le jour du train) | `air-sonnerie-de-5h12` (l'anniversaire de 5 h 12) |
| scène `en-voiture` (le départ), après ses trois coups | `air-sonnerie-de-5h12` | |
| `premiere-veillee-du-quai`, `veillee-du-quai-<saison>` | `air-valse-de-la-minute` | `air-valse-de-la-minute` |
| `train-du-samedi` (hors fête) | `air-sifflet-du-samedi` (rythme normal, avec silences) | |

Rythme `long` pour les fêtes et veillées. Test: `tests/airs-aubrune.test.ts` (chaque fiche a son air, ses fichiers durent la boucle annoncée et se décodent; chaque fête et veillée désigne un air livré, de jour et le soir).

**Écouter depuis le carnet**: le bouton « Écouter » de la page d'un air passe par `listen(trackId)` de la régie (`src/audio/musique/regie.ts`), avec l'identifiant de l'entrée; `stopListening()` rend la musique du lieu. Il attend la fin d'un thème d'arrivée, d'un petit air ou de coups de cloche. Les fiches gardent leur schéma strict (`CollectionEntrySchema`): le lien passe par l'identifiant, pas par un champ de fichier.

**Planche d'écoute**: `assets-src/son/ecoute/airs-aubrune.m4a` (86 s, un extrait de 10 s par air, instants dans `airs-aubrune.txt`), produite par `assets-src/son/musique/planche_airs.py` depuis les fichiers livrés. Copies M4A complètes (hors dépôt): `assets-src/son/musique/ecoute/`.

## À tester chez le client (son, 29 décembre 2026)

Rien de ce lot n'a été écouté: tout est déduit du code et des essais. Les deux ordinateurs côte à côte, sans casque.

**À écouter en premier**, si la séance est courte:

- Partie neuve, de « L'arrêt » au quai d'Aubrune: rien ne roule après la porte, le thème sonne à la descente sans couvrir Firmin (points 10 et 11).
- Sur la place, dix minutes à deux: les airs se superposent, se taisent et reviennent ensemble (points 4 et 5).
- La nuit de la sonnerie, 5 h 12: les coups s'entendent à nu, le mystère entre après (point 1).
- Première arrivée à Hautefonte: les sons de la rue et de la brasserie sont là dès le premier geste (point 15).
- Duo relancé chez l'invité en pleine partie: pas de thème chez lui seul, l'air de l'hôte tout de suite (point 16).

La liste entière, dans cet ordre:

1. **Le matin du mystère**, de 5 h à 5 h 45, la nuit de la sonnerie: l'ambiance seule, les deux coups et leur roulement à nu, l'entrée du mystère, puis aucun trou quand la scène finit. Une fois en lisant vite, une fois lentement.
2. **Le départ d'Aubrune** (« En voiture »): trois coups à nu, puis l'air de la sonnerie jusqu'au fondu au noir et sous l'écran de fin de chapitre, sans trou. Est-ce le bon air pour un adieu ?
3. **Une fête de 10 h à 22 h**: un calme de 40 à 70 s toutes les 4 à 6 minutes, ensemble sur les deux ordinateurs; le bal s'ouvre en musique à 18 h.
4. **De la rivière au bourg**, pendant que l'autre reste au bourg: les deux se taisent et reprennent ensemble, avec chacun son air.
5. **Les silences après une scène**, sur les deux ordinateurs côte à côte: finir ensemble une scène qui a son air (la sonnerie, par exemple), rester tous deux sur la place, puis écouter les deux ou trois silences suivants. Attendu: les airs s'éteignent et reviennent ensemble. Corrigé le 29 décembre (l'hôte annonce les silences; avant, un essai montrait jusqu'à 37 s d'écart), à confirmer à l'oreille. Noter la scène et l'écart.
6. **Fenêtre réduite** (IJ02): une partie en cours sur la place, réduire Duo sur un ordinateur pendant 5 minutes, puis l'autre. Attendu: sa musique se tait et reprend avec celle de l'autre. Ici, sous Linux, avec le réglage de Duo (`backgroundThrottling: false`), une fenêtre cachée continue ses 60 images par seconde, contre 0 sans lui; la réduction sur macOS et Windows n'a pas pu être essayée.
7. **« La Fêlée sonne »**, vers minuit moins le quart au parvis: les trois coups fêlés partent avec la scène, l'air de nuit s'éteint donc en 0,3 s pendant le premier. Ce premier coup s'entend-il bien, sans que la coupure de l'air se remarque ?
8. **Une nuit au bourg, puis dormir**: silences de nuit irréguliers, matin en musique dès le réveil.
9. **Heure commune après une veille** (`packages/sdk/src/net.ts:78`, IE02). Ce que l'on cherche: le jeu ajoute à l'heure de sa page un écart mesuré avec l'horloge d'un autre processus de Duo. Si l'une des deux horloges s'arrête pendant la veille et pas l'autre, l'heure commune est fausse de la durée de la veille, sans que rien ne le dise.
   - Témoin: Duo relancé sur les deux ordinateurs, une partie lancée, les deux joueurs sur la place. Les deux airs se superposent, au même endroit.
   - Mesure A: Duo ouvert sur les deux, sans partie. Mettre le PC en veille 10 minutes, le réveiller, attendre que le salon retrouve l'autre, lancer une partie, même place.
   - Mesure B: la même chose en endormant le Mac au lieu du PC.
   - Mesure C: une partie en cours, le PC en veille 2 minutes, puis le Mac 2 minutes. Compter 15 s après la reprise.
   - Noter pour chacune: airs superposés ou non, et sinon de combien de secondes l'un est en avance. Jusqu'à 11 s de décalage après la mesure C, c'est attendu; un décalage qui dure est le défaut.
10. **Le prologue**: le roulement du wagon dès la première image, l'entrée tout bas de `train` après « Le compartiment », puis le petit matin seul, de l'arrêt à la descente, écran du trajet compris: le train ne repart pas.
11. **La première arrivée à Aubrune**: aucun freinage, le thème sonne à la descente, une fois, sur les deux ordinateurs. Couvre-t-il les premières répliques de Firmin ? Le petit air de la quête finie s'achève à la descente (la scène du train à quai dure 3 s): y a-t-il assez de souffle entre lui et le thème ? Puis un vrai trajet: le train freine, le thème vient après. Les 7 s d'attente paraissent-elles longues ?
12. **Une pause de Duo**, 3 minutes puis 20, en soirée: les deux musiques se taisent et reprennent ensemble pendant et après.
13. **Un petit air coupé par des coups de cloche**: si une étape de quête finit juste avant les coups d'une scène de 5 h 12, son air s'éteint en 0,3 s. Rare; la coupure s'entend-elle comme un accroc ?
14. **« Écouter » et les lecteurs d'écran**: VoiceOver sur le Mac, le Narrateur sur le PC, carnet ouvert à la page d'un air pendant que l'autre joue d'un instrument tout près. Attendu: le bouton est dit éteint, et la phrase « Ça sonne déjà par ici. Tu pourras écouter juste après. » est lue une fois.
15. **Hautefonte, les sons chargés avec la ville**: à la première arrivée, puis en rouvrant une partie enregistrée là-bas, nourrir les pigeons, écouter un musicien, attendre sur un banc du quai, regarder un étal, ouvrir un service à la brasserie. Aucun premier son ne doit manquer: à la reprise, la première image les attend, 2 s au plus.
16. **L'invité relance Duo** pendant une partie, puis les deux reprennent: l'air de l'hôte revient chez lui sans thème d'arrivée. Essayé ici sur un banc simulé seulement.
17. **La liaison coupée juste à l'arrivée d'un train** (couper le Wi-Fi du PC pendant l'écran du trajet): à la reprise, le thème sonne une seule fois, au même instant sur les deux. Essayé ici sur un banc simulé seulement.
18. **Les gestes qui étaient muets**: un coup de filet dans le vide puis un insecte pris, semer, arroser, trois coups de marteau à l'établi, un tour de meule, la basse-cour (grain, œufs, caresse). Chaque bruit ressemble-t-il au geste ? L'eau de l'arrosoir ne fait-elle pas penser à des pas, et la meule à un frein ? Puis manger, un cadeau à un habitant, un outil amélioré, des matériaux portés à un chantier, le réveil remonté, coupé et qui sonne pour un seul dormeur, un nouveau sac. Manger ne fait-il pas penser à une tige qu'on casse, et le réveil à un moulinet de pêche ?
19. **Le thème d'arrivée sur une machine qui se fige**: si l'image se bloque une seconde ou plus au moment de descendre, le thème reprend-il au même endroit que sur l'autre ordinateur, sans départ en double ? Essayé ici sur un banc simulé seulement.
20. **La rumeur d'Hautefonte**: dix minutes en ville, de jour puis la nuit, sans casque. Entend-on une ville au loin, ou seulement du vent ? Les coups de marteau et la charrette reviennent toutes les 32 s: cela se remarque-t-il ? Vous gêne-t-elle pour vous parler ? En arrivant d'Aubrune, manque-t-il quelque chose à la place des oiseaux ?
