# Logement et mode déco

Le moteur ne nomme aucun logement: tout vient de `donnees/lieux/<lieu>/logements/<id>.json` (gabarit `_gabarits/logement.jsonc`, schéma `src/donnees/schemas/logement.ts`) et de la section `deco` des meubles. L'état vit dans `PlaceState.housing` (`src/etat/logement.ts`), créé au premier pas dans le lieu.

| Fichier | Rôle |
|---|---|
| `reglages.ts` | pas de grille, seuil des portes, vitesse à deux, paliers de confort, sieste plus rapide par palier |
| `pose.ts` | règles de pose pures (aperçu chez chacun, décision chez l'hôte): zone, pièce restaurée, fonction débloquée, couche, surface, appui et voisinage de la famille, nombre par pièce, porte, passage libre. `placementVerdict` rend la raison et le meuble qui gêne. `housingPart`: le morceau du logement autour d'un point (rez-de-chaussée, étage, cave, jardin) |
| `familles.ts` | familles de pose (`donnees-src/pose/familles.json`, validées au chargement) et règle résolue d'une fiche (`donnees/pose-regles.ts`, la même que le contrôle de cohérence de l'Atelier) |
| `chantier.ts` | brique `worksite` (l'objet du chantier d'une pièce), lectures pures de l'étape en cours et de son refus, portée de la pièce ou de son chantier |
| `etat.ts` | création, confort, palier, logement d'un point |
| `index.ts` | le système: intentions `housing_supply`, `housing_pay`, `housing_work`, `furniture_stow`, `deco_*`; travail par pas; bonus de sieste; limite de meubles du lieu (`PLACED_MAX`, refus `deco-house-full`) |
| `valider.ts` | contrôles entre fichiers (objets, meubles, pièces, chantiers, objets meubles et leur fiche) |

Restauration: une étape demande ses matériaux (apportés par l'un ou l'autre, en plusieurs fois), son prix (coffre commun, puis la bourse de qui paie), son travail (plus vite à deux, bouger l'arrête) et ses conditions d'histoire. La dernière étape restaure la pièce et retient le fait `<lieu>.<logement>.<pièce>`. Une pièce `absent` est un agrandissement (nouvelle pièce, étage); un appartement n'a que des pièces `restored`.

Confort: pièces restaurées et meubles posés par les joueurs (les copies d'un même meuble au-delà de deux comptent pour moitié). Chaque palier atteint retient `<lieu>.<logement>.confort-<n>` (condition `remembered` des quêtes), jamais retiré. À la sieste dans un lit du logement: `palier x napBonusPerLevel` points de sommeil par minute en plus (6 à 10 en tout, plage du cahier 4.4); le réveil d'une nuit sautée ne change pas, il est déjà plein.

Mode déco à deux: le meuble en main (`held`) est le verrou; sa position part dans la tranche « lieu », l'autre voit le geste. Ce qui est posé sur une surface la suit quand on la déplace; une table chargée, un coffre plein, une chaise occupée ne se rangent pas. Une coupure (pause, liaison perdue, départ d'un joueur) rend le meuble tenu à sa place, ou à l'inventaire s'il en sortait.

Règles des familles (`placement.family` de la fiche du meuble): appui `back` (dos au mur), `side` (dos ou un flanc au mur), `wall` (accroché), `against` (contre un mur ou un meuble plein), jugés sur les murs de la carte (part du côté qui touche: `support.coverage`); `near` (un chevet à portée d'un lit); `max` (exemplaires de la famille par pièce); `rooms` (fonctions de pièce, lues depuis les `unlocks` de la pièce par `roomFunctions` des réglages). Textes en clair: `src/interface/deco/textes.ts`.

Chantier jouable: une pièce nomme son chantier (`site`: un objet de la carte à brique `worksite`, l'ardoise de devis). Devant lui, la touche d'action émet `worksite_opened`; l'écran (`src/interface/chantier/`) envoie les trois intentions et écrit en clair chaque refus (`room-nothing-to-give`, `not-enough-money`, `room-missing-materials`, `room-not-paid`, `room-needs-other`, `room-story-not-yet` avec la phrase `says` de l'étape). Le chantier peut se tenir hors de la pièce: on est à portée près du sol de la pièce ou près de son chantier. Le travail ne compte que si l'étape a ses matériaux et son argent; une étape finie pose les marteaux si la suivante demande autre chose.

Passage libre: jugé dans le morceau du logement où l'on pose, par rapport à ce qui communiquait avant (deux portes reliées le restent, un lit atteignable le reste, un lit posé a un côté atteignable). Les autres morceaux, le reste de la carte du lieu et les meubles de carte conditionnés absents ne comptent pas.

Meubles obtenables: un objet du sac qui déclare sa fiche (`prop`, famille `furniture`) entre dans l'inventaire de la maison à l'ouverture du mode déco chez soi (tous ceux du sac et de la barre) ou par `furniture_stow` (« Ranger à la maison »), événement `furniture_stowed`. Repris en mode déco, il retourne à l'inventaire, pas au sac. Recette d'ajout: `donnees/commun/meubles/README.md`.

Meubles de départ: `stock` (rangés) et `furnished` (déjà posés, comme une pose du mode déco) de la fiche du logement, mis en place à sa création (`ensureHousings`). `granted` relève ce qui a été remis par type: un meuble de départ ajouté par une version ultérieure arrive une fois dans l'inventaire des parties commencées. Une maison d'avant ce relevé (0.22.0) compte comme reçu tout type qu'elle possède encore (rangé, posé, tenu, au sac). Aide de l'hygiène: `stowedWasher` (un meuble `wash` rangé, aucun en place).
