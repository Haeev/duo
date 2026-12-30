# Son (lot L9)

Un son du monde naît d'un événement de l'hôte ou de l'état, jamais d'une entrée locale: les deux joueurs l'entendent (retours R03, R18, R19 du 4 novembre). Le moteur ne nomme aucun son: il lit des tables de données et joue ce qu'elles décident.

## Ce qu'il y a ici

| Fichier                                                                                             | Rôle                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `donnees/sons.json`                                                                                 | un son par entrée: fichiers (variantes), catégorie, volume (dB), variation de hauteur et de niveau, priorité, voix simultanées, délai minimal          |
| `donnees/evenements.json`                                                                           | `rules`: événement de la simulation vers son (premier gabarit qui convient), `cues`: signaux de l'interface vers son, `aim`: son de la cible visée     |
| `donnees/voix.json`                                                                                 | `timbres` (fichier et note enregistrée), `voices` (une voix: timbre, hauteur de base, gamme, étendue, débit, longueur des voyelles), ponctuation       |
| `donnees/ambiances.json`                                                                            | couches de jour, de nuit et de voyage, celles de chaque lieu et ses silences, heures                                                                   |
| `donnees/reglages.json`                                                                             | écoute placée (distances, panoramique, autre joueur), pas (foulée, surfaces), plafond de voix, volumes par défaut                                      |
| `schemas.ts`, `table.ts`                                                                            | schémas Valibot et contrôle croisé (un son nommé qui n'existe pas, un timbre trop loin de sa note, un fichier absent: l'erreur nomme fichier et champ) |
| `regles.ts`, `babil.ts`, `pas.ts`, `tenus.ts`, `ambiance.ts`, `espace.ts`, `reglages.ts`, `pool.ts` | logique pure, testée dans Node                                                                                                                         |
| `lecture.ts`, `donnees/ecoute.json` | lire un fichier, commun aux effets et à la musique: un échec ou un silence se redemande (`retrySeconds`, `answerSeconds`), puis le journal dit le fichier perdu |
| `reparation.ts`, `lancement.ts`                                                                     | en jeu, une table fautive ne coûte que l'entrée en faute, dite au journal; le refus strict (`table.ts`) reste aux essais                               |
| `general.ts`                                                                                        | volume général du carnet, commun aux effets et à la musique                                                                                            |
| `moteur.ts`, `index.ts`, `fichiers.ts`                                                              | Web Audio: graphe, lecture, boucles; `createGameAudio`                                                                                                 |

Fichiers sonores: `assets/commun/son/{effets,babil,ambiances}/`. Sources et script de génération: `assets-src/son/` (`generer.py`, deuxième lot dans `sons_aubrune.py` rendu et mesuré par `mesurer_lot.py`, troisième lot (draisine, applaudissements, épuisette) dans `sons_lot3.py` (`mesurer_lot.py --lot 3`, `planche_lot.py --lot 3`), `controler.py`, mesures dans `mesures.csv`).

La **musique** (airs par heure, météo et lieu, silences, jingles) a son propre dossier et sa propre table: `musique/README.md`.

## Ce que le joueur entend, et d'où ça vient

- **Gestes, objets, argent, besoins, train, réveil**: les événements de `GameView.onEvent`, par `evenements.json`. `audience: "own"` garde un retour privé pour son joueur; `"both"` joue chez les deux, et le geste de l'autre joueur est placé à sa position et 3 dB plus bas (`otherPlayerDb`).
- **Pas**: image par image, un pas toutes les `strideMeters` parcourues par chaque personnage, par `StepTracker`; la surface vient de `surfaceAt(x, y)` (option de `createGameAudio`), sinon `steps.default`.
- **Cible visée**: `view.aim(local)` change de cible, le son `aim` part tout de suite.
- **Babil**: `engine.onBabble` à brancher sur `onBabble` de l'interface; la voix vient du champ `voice` de la fiche de l'habitant, qui nomme une entrée de `voix.json`.
- **Ambiances**: les couches de jour et de nuit du lieu (`places`), fondues selon `world.minutes`, couche de trajet pendant la phase `travel`.
- **Interface sans événement** (ouvrir le carnet, choisir, fermer un rangement, poser): `engine.cue('carnet-ouvre')`, sons de `cues`.
- **Réglages du joueur**: `engine.setSettings({ master, effects, interface, babble, ambience, muted })`, enregistrés dans le stockage donné (`storage`: `machineStorage(duo.storage, ...)`, gardé par Duo d'une partie à l'autre; `null` dans les pages d'essai: rien n'est gardé). `master` (curseur « Volume » du carnet) et `muted` valent aussi pour la musique, qui les suit seule (`general.ts`, un volume par sortie audio). Le volume de la plateforme s'applique par-dessus (bus du SDK: effets, interface).

## Recette: ajouter un son

1. Génère ou dépose `assets/commun/son/effets/<nom>.ogg` (OGG, mono, 48 kHz; effets calés à -16 LUFS momentanés, boucles à -16 LUFS intégrés, crête sous -1 dBFS). Pour en fabriquer un: ajoute une fonction dans `assets-src/son/generer.py`, puis `duo-python assets-src/son/generer.py --seulement <nom>` et `duo-python assets-src/son/controler.py`. Pas d'un sol nouveau (`pas-<sol>-1` à `3`): inscris sa fonction dans `PAS`, ses variantes sortent au même niveau, et `volumeDb` amène le sol à moins de 3 LU des autres.
2. Ajoute une entrée à `donnees/sons.json` (copie d'une voisine). N'écris pas un champ qui a sa valeur par défaut (`schemas.ts`): un essai le refuse. S'il ne sert que loin d'Aubrune, dis son `system` (`tramway`, `service`, `rue`; `arrivees.ts`): il se charge avec ce lieu, pas au lancement. `tests/sons-tardifs.test.ts` refuse un oubli, et un son tardif qui servirait ailleurs.
3. S'il répond à un événement de la simulation, ajoute une ligne à `rules` de `donnees/evenements.json` (cas précis avant cas général); s'il répond à l'interface, une ligne à `cues`.
4. Son tenu (une sonnerie qui dure tant qu'un état dure): `loop` (`from`, `to` en secondes, sur deux attaques du fichier) dans `sons.json`, une règle qui le joue et une règle `"stop": true` qui le fait taire (fondu `heldFadeSeconds` de `reglages.json`); exemple: `crossing_bell` et `passage-a-niveau`.
5. Plusieurs sons pour un même événement: `"also": true` sur une règle laisse la recherche continuer après elle (la règle suivante qui convient joue aussi, ou fait taire son son).
6. Son tenu réglé par une valeur du monde (le roulement de la draisine selon sa vitesse): une entrée de `held` dans `reglages.json` (`source`: `vehicle.speed`; `steps`: seuil `from` et son en boucle de chaque allure; `rate`: vitesse de lecture du seuil d'une allure au suivant, `top` pour la dernière; `crossfadeSeconds`). Le moteur fond une allure dans l'autre et se tait sous le premier seuil (`tenus.ts`, aucune règle d'événement).
7. Joints de rail: `joints` dans `reglages.json` (`everyMeters`, décalage des essieux `axles`, `minSpeed`, `event`): le moteur compte le chemin de chaque véhicule de voie sorti et se donne l'événement nommé (`vehicle`, `axle`), joué par une règle ordinaire de `rules`.
8. Un son qui part après l'événement (l'impact d'une boule de quilles, une course qui dure): `delay` en secondes sur la règle. Un événement dont une marque est dans une liste (`special`): condition `{ "has": "jump" }` dans `where`. Exemple: les règles `skittles_rolled`, écrites par `assets-src/son/quilles_donnees.py`.
9. `pnpm test`: le test des tables dit ce qui cloche. Aucune ligne de moteur.

## Recette: donner son ambiance à un lieu

1. Copie l'entrée de `donnees/ambiance.gabarit.jsonc` dans `places` de `donnees/ambiances.json`, sans les commentaires ni les virgules finales, sous l'identifiant du lieu. Un lieu absent est muet, il n'emprunte rien à Aubrune: `tests/ambiance-par-lieu.test.ts` refuse un lieu du jeu oublié.
2. `layers`: ses couches, par leur nom. Une couche neuve s'ajoute à `layers` de la table (`file`, `when`: `day` ou `night`, `volumeDb`), son fichier dans `assets/commun/son/ambiances/`. Loin d'Aubrune, elle ne doit pas se charger au lancement: écris aussi son fichier dans `sons.json` avec son `system` (exemple: `rue-rumeur`, le fond d'Hautefonte). Il arrive alors avec la ville et repart avec elle (`arrivees.ts`).
3. `silences` (facultatif): l'ambiance se retire pendant une scène, pour les deux joueurs à la fois. L'hôte l'annonce un peu d'avance (`simulation/ambiance/silence.ts`, champ `hush` du lieu); fondu `hushFadeSeconds`. Elle seule se tait: la musique a ses propres silences (`musique/README.md`).
4. `npx vitest run tests/ambiance-par-lieu.test.ts`. Aucune ligne de moteur.

## Recette: ajouter une voix de personnage

1. Un timbre nouveau: rends-le dans `generer.py` (`TIMBRES`: programme General MIDI et note) et inscris-le dans `timbres` de `voix.json` avec sa note.
2. Une entrée dans `voices` (timbre, tonique, gamme, étendue, débit); garde la voix à moins d'une octave de la note du timbre.
3. Mets son identifiant dans le champ `voice` de la fiche de l'habitant. Le test de données vérifie que toute voix nommée existe.

## Test « exemplaire factice »

`tests/audio.test.ts` ajoute un son et une règle d'événement aux seules tables, sur un contexte audio factice, et vérifie que le moteur le joue sans changement de code.
