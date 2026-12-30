# ADR 0029: Budgets de poids par lieu (La Petite Ligne)

| Champ | Valeur |
|---|---|
| Statut | acceptée (décision du client du 2026-12-27: « Budget par lieu »); étendue aux portraits et aux fiches de données, chargés à l'arrivée (décision du client du 2026-12-28) |
| Date | 2026-12-27 |
| Rédacteur | session « Petites tâches » |
| Jeu | `games/la-petite-ligne-2`; garde-fous `tests/poids-paquet.test.ts` et `vite.config.ts` (`CODE_BUDGET`) |

## Contexte

Le test de poids avait un seul budget pour les sons et un seul pour les décors, posés pour Aubrune (1,8 Mo et 150 fichiers; 8,5 Mo et 22 fichiers). Avec les sons de rue d'Hautefonte, la famille des sons atteignait 1,99 Mo le 2026-12-27 et le test échouait.

## Options

1. Relever le budget commun: simple, mais un lieu peut alors consommer la marge d'un autre sans que cela se voie.
2. Un budget par lieu, les fichiers reconnus par un début de chemin déclaré dans le test: aucun fichier déplacé, aucune référence à changer.
3. Un budget par lieu, les fichiers rangés dans un dossier par lieu: plus lisible, mais déplace des assets et touche les données, les manifestes et les scripts sources.

## Décision

Option 2 (la première écartée par le client, la troisième plus lourde pour le même résultat).

- Aubrune garde ses limites à l'identique. Tout fichier qu'aucun autre lieu ne réclame compte chez elle.
- Hautefonte: préfixes `son/effets/rue-` et `decors/ville-` (sous `assets/commun/`).

| Famille | Relevé du 2026-12-27 | Budget |
|---|---|---|
| sons hautefonte | 0,20 Mo, 10 fichiers | 0,8 Mo, 40 fichiers |
| décors hautefonte | 0,31 Mo, 1 fichier | 2,5 Mo, 6 fichiers |

Marge: seuls la place de la gare et ses cinq briques de rue sont livrés. Les sons ont droit à quatre fois le relevé, soit trois autres lots de même taille. Les décors ont droit à environ huit fois le relevé (un GLB par famille de mobilier, cinq familles de plus), moins du tiers du budget d'Aubrune. Ces chiffres se revoient, en le disant, quand le contenu d'Hautefonte sera chiffré.

## Conséquences

- Combe-Veilleuse ajoutera son entrée dans `PLACES` avec ses premiers fichiers, budget posé sur son relevé.
- Un fichier propre à un lieu porte son préfixe, ou le préfixe est ajouté à l'entrée du lieu; sinon il compte chez Aubrune.
- Le total du paquet (56 Mo) et les autres familles ne changent pas, et restent communs à tous les lieux.

## À vérifier

- Aubrune n'a plus que 5 Ko de marge sur les sons (1 881 875 octets sur 1 887 436): son prochain effet sonore demandera une décision.
- Les bâtiments d'Hautefonte, quand ils arriveront dans `assets/lieux`, compteront dans la famille commune « bâtiments » (33 fichiers sur 34): hors de cette décision.

## Amendement du 2026-12-28: portraits et fiches chargés à l'arrivée

### Contexte

Les portraits et les fiches de tous les lieux étaient dans deux lots lus au démarrage, presque pleins sans Hautefonte (`portraits-dessins` 2 598 285 octets sur 2 650 000, `fichiers` 1 806 716 sur 1 840 000). Hautefonte montée portait `fichiers` à 2 284 758 et faisait refuser la fabrication.

### Options

1. Relever les plafonds: le démarrage s'alourdit à chaque lieu, visité ou non.
2. Déclarer chaque lieu à la main dans le code (une liste de motifs par lieu): simple, mais le moteur change à chaque lieu.
3. Une déclaration par lieu (`lot.json`), que la fabrication lit pour partager les fichiers entre les lots.

### Décision

Option 3. Les trois plafonds du démarrage ne changent pas.

- `donnees-src/lieux/<lieu>/lot.json` nomme les séries de meubles, les portraits et les ressources à récolter qui ne servent qu'à ce lieu. Le greffon `outils/lots-lieux.ts` en fait deux lots, `fiches-<lieu>` et `portraits-<lieu>`. Un lieu sans `lot.json` (Aubrune, les lieux d'essai) reste au démarrage.
- La fiche `lieu.json` reste au démarrage: le jeu sait que le lieu existe et s'il est ouvert (`content.awaited`). Un lieu fermé ne charge rien d'autre.
- Chaque machine lit ses lots d'avance, dès qu'un départ se prépare: montée à bord, départ demandé, scène en cours qui en demande un (`foreseenPlaces`). Si le lieu n'est pas prêt à l'heure du départ, le départ attend. L'invité garde l'ancien lieu à l'écran tant que le nouveau n'est pas entier.
- Reprise: l'hôte charge, avant d'ouvrir la séance, le lieu de la sauvegarde et tous ceux où l'on est allé; l'invité fait de même avant d'afficher quoi que ce soit.
- Les contrôles du démarrage s'appliquent au lieu qui arrive, par tranches de 5 ms entre deux images: celui de la foule demande à lui seul environ 1,6 s dans l'environnement de production.

Budgets ajoutés (lieu monté; règle: relevé plus 15 %, arrondi aux 50 000 octets supérieurs; pour les sources des portraits, quatre fois le relevé, comme les sons):

| Lot ou famille | Relevé du 2026-12-28 | Budget |
|---|---|---|
| lot `fiches-hautefonte` | 514 811 octets | 600 000 |
| lot `portraits-hautefonte` | 350 537 octets | 450 000 |
| sources, fiches hautefonte | 729 473 octets, 134 fichiers | 850 000, 160 fichiers |
| sources, portraits hautefonte | 0,33 Mo, 6 fichiers | 1,4 Mo, 24 fichiers |

Démarrage après le changement, lieu fermé: `fichiers` 1 760 181 octets (79 819 de marge, contre 33 284), `portraits-dessins` 2 308 518 (341 482, contre 51 715), `index` 2 650 434 (49 566, contre 52 504: le chargeur y ajoute 2 938 octets).

### Conséquences

- `content.props`, `resources`, `places`, `awaited`, `time` et `book` sont remplacés quand un lieu arrive: le code les relit sur `content` et n'en garde pas de copie; une table qu'on en tire se garde sous la table d'origine (`WeakMap`, exemple: `allShops`).
- Un lieu à lots ne cite que le démarrage et lui-même: chacun se charge seul. Aubrune et le socle commun ne citent d'un lieu à lots que son nom, ses points et ses objets de photo.
- Un meuble d'une série réservée à un lieu ne se cite pas ailleurs, une ressource réservée non plus. Une seule lecture le dit (`outils/lieu/citations.ts`), pour le contrôle d'un lieu (`pnpm lieu <lieu> --verifier`, Atelier), la fabrication (`readLots`) et les essais: le refus nomme le fichier, la clé, le meuble ou la ressource, le lieu, et dit quoi faire. Un champ qui nomme un objet de sac n'en cite pas: les schémas le disent (`ItemIdSchema`), et `tests/champs-nommes.test.ts` tient la règle à jour. En jeu, la faute arrête le démarrage si elle est dans un lieu sans lot ou dans le socle, mais seulement le voyage si elle est dans un autre lieu à lots: `tests/lots-lieux.test.ts` la refuse avant, partout. Un personnage qui se montre dans deux lieux garde son portrait au démarrage (Anatole).
- L'avancement de l'histoire (`storyProgress`) compte les suites des lieux présents: celle d'un lieu à lots n'y entre qu'à l'arrivée, si elle a une `saga` (Hautefonte n'en a pas aujourd'hui).
- L'Atelier et les pages de démonstration lisent tout d'un coup (`src/donnees/fichiers-outils.ts`).
- Le code propre à Hautefonte reste dans `index`: environ 110 000 octets (foule 54 000, service 28 000, rue 27 000, immeubles 3 000). Les façades, les devantures et l'écran du service sont déjà des lots à part. En sortir le reste demande d'enregistrer après coup les systèmes de simulation, les briques et les contrôles de données, aujourd'hui importés d'office: gain de 4 % au plus, sur le code qui fait autorité chez l'hôte. Non fait.

### Recette: ajouter un lieu

1. `pnpm nouveau lieu <lieu>`, puis `pnpm lieu <lieu> --creer`: son dossier et son plan.
2. Copier `donnees-src/_gabarits/lot.jsonc` en `donnees-src/lieux/<lieu>/lot.json`, sans les commentaires.
3. `series`: les séries de meubles qui ne servent qu'à lui (champ `series` des fiches de `commun/meubles/`).
4. `portraits`: les habitants qu'on ne rencontre que là. `ressources` (facultatif): ce qui ne se récolte que là (`commun/ressources/`).
5. Monter le lieu dans `donnees/lieux/<lieu>/`, puis `pnpm build`: les lots `fiches-<lieu>` et `portraits-<lieu>` apparaissent.
6. Au-delà de 256 Ko, la fabrication refuse un lot sans budget: ajouter sa ligne à `CODE_BUDGET` (`vite.config.ts`), relevé plus 15 %, en le disant.
7. Ajouter l'entrée du lieu dans `PLACES` (`tests/poids-paquet.test.ts`): `fiches`, et ce qu'il a de `sons`, `décors` et `portraits`. Un lieu à lots sans entrée fait échouer le test.
8. Ajouter à `.prettierignore` son `plan.json`, sa `carte.json` et ses `interieurs/`: `pnpm lieu` les écrit sur une ligne. Puis `pnpm vitest run tests/lots-lieux.test.ts tests/lieu-allege.test.ts tests/poids-paquet.test.ts`.
9. Aucun fichier de `src/` à toucher: s'il en faut un, c'est le moteur qui est à corriger.

## Amendement du 2026-12-28 (soir): budget du démarrage

Le plafond du lot `index` (2 700 000) ne change pas, mais il ne dit pas tout: `index` importe d'office d'autres lots. Le découper en morceaux toujours chargés le ferait baisser sans alléger le démarrage.

- **Budget du démarrage** (`STARTUP_BUDGET`, `vite.config.ts`): `index` plus tout ce qu'il importe d'office. Valeur provisoire 2 700 000 octets, à valider par le client.
- **Aucun média recopié en base64**: 14 petits sons (moins de 4 Ko) l'étaient; ils sont servis en fichiers du paquet, comme les autres. La fabrication refuse désormais tout média recopié.
- **Notes de production** (`outils/notes-de-production.ts`): ôtées des manifestes à la fabrication seulement, les fichiers sources restent entiers. Décors: `pourquoi`, `source`, `budget`, et `triangles` depuis le 2026-12-30: le jeu compte les triangles des wagons et des rames dans la géométrie chargée (`trianglesIn`, `src/rendu/lieu/trains.ts`). Bâtiments: `trianglesParMateriau`. Cartes et intérieurs des lieux: chaque `pourquoi` (facultatif au schéma, lu par l'Atelier seul). Plans des lieux: tout ce que la carte du carnet ne lit pas (`PlanSchema` décide), environ les neuf dixièmes. Restent parce que le jeu les lit: `trianglesParMateriau` des décors (les modèles à braise éclairent, `burnsEmbers`) et `budget` des bâtiments (exigé par le schéma). `tests/notes-de-production.test.ts` vérifie que le jeu lit le même manifeste avec et sans.

| Relevé (octets, Hautefonte fermée) | Avant | Après |
|---|---|---|
| démarrage | 2 816 121 | 2 676 346 |
| dont `index` | 2 671 436 | 2 531 661 |

## Amendement du 2026-12-28 (nuit): les écrans d'activité à la demande

Les écrans d'activité (à cette date: boutique, atelier, commande, chantier, rue, éditeur, déco, cuisine, musique, basse-cour, pêche, quilles) quittent le démarrage pour un seul lot, `src/interface/ecrans-lot.ts`. Un par un, ils partageraient de gros morceaux communs et ne gagneraient presque rien.

- **Un seul mécanisme**: `src/interface/a-la-demande.ts` (lot, remplaçant de chaque écran, essais), `ecrans-tardifs.ts` (la liste, qui fait foi). Le lot se charge après la première image, puis un écran se crée par image.
- **Demandé trop tôt**: l'écran se dit ouvert pour le clavier (le personnage ne part pas) et s'ouvre à l'arrivée du lot. Au bout de 300 ms, un signe « Ça arrive… » remplace la bulle d'action; Retour ou Échap rend la main, éditeur compris. Les événements et les appuis gardés sont rejoués à leur heure, sauf les répétitions d'une touche tenue et les touches qui valident ou engagent (elles achèteraient ce que le joueur n'a pas vu): celles-ci restent sans effet jusqu'à 300 ms après l'apparition.
- **Échec**: trois essais rapides (1 s puis 3 s d'attente; un essai sans réponse en 10 s compte comme raté), puis plus rien tant que personne n'a besoin d'un écran. Un événement gardé qui attend son écran retente toutes les 8 s. Il s'éteint avec ce qu'il annonce: invitation tombée, partie quittée, air fini, lieu quitté, avis de rue de plus de 30 s. Au-delà de 300 appels gardés pour un écran, lot perdu, tout est oublié et les essais cessent; cela ne se dit que si le joueur l'attendait. Le joueur est rendu libre et lit ce qui ne s'ouvre pas. Toute demande relance les essais rapides, de même qu'un événement qui a besoin de l'écran (quilles, épuisette, air joué par l'autre, avis de rue).
- **Sans l'écran, personne n'est pris au piège**: aux quilles, la première boule attend l'écran des deux (`skittles_wait`, « Ça arrive » des deux côtés); s'il ne vient pas, la partie s'arrête et les mises sont rendues. Si une boule est déjà partie, l'autre finit et la mise du joueur sorti reste en jeu (il peut donc la perdre); il lit sa part à la fin, sans carte ni caméra prise. Par ailleurs, le joueur à l'épuisette marche encore, la réplique qui ouvre l'éditeur attend, le meneur ne lance pas l'air tant que l'autre attend sa partition (`music_wait`).
- **Styles**: les feuilles des écrans restent au démarrage (l'ordre des règles ne dépend pas du chargement, un écran ne paraît jamais sans son habit).
- **Un écran de plus**: l'ajouter à `ecrans-lot.ts` et lui donner son remplaçant dans `ecrans-tardifs.ts` (`counter` ou `station` suffisent d'ordinaire). Il ne doit pas lire une fiche lourde du rendu: elle passerait dans un morceau partagé (c'était le cas des 127 Ko de `decors.json`, lus par la déco pour une hauteur).

| Relevé (octets, Hautefonte fermée) | Avant | Après | Le 2026-12-29, tous les lots du jour réunis |
|---|---|---|---|
| démarrage | 2 693 398 | 2 545 632 | 2 583 776 |
| lot des écrans | | 162 086 | 162 376 |

Le son de la musique jouée reste au démarrage: le sortir ne gagnerait que 7 474 octets.

## Amendement du 2026-12-29: un lieu à lots ne reçoit que ce que le jeu lit

`pnpm lieu <lieu>` retire du plan et de la carte livrés d'un lieu à lots ce que le jeu ne lit pas, avec la règle qui servait déjà à la fabrication (`outils/notes-de-production.ts`): du plan reste la carte du carnet, de la carte et des pièces tout sauf les « pourquoi ». Les textes entiers vont dans `.atelier/lieux/<lieu>/`, hors du jeu et de git; l'Atelier et `pnpm pourquoi` les lisent là, et refusent une copie dont l'empreinte ne va pas avec ses sources (le plan, les bâtiments du lieu, les ensembles, ce que la chaîne lit des meubles et des décors cités, et la chaîne elle-même, constantes du jeu comprises). Une copie périmée mais intacte s'ouvre dans l'Atelier, avec un avis, pour corriger ce qui empêche de refabriquer. `pnpm lieu <lieu> --verifier` compare les deux dossiers.

Relevé, Hautefonte montée en entier: fiches 1 037 472 octets avant, 470 993 après, 204 fichiers dans les deux cas. Le lot fabriqué `fiches-hautefonte` est identique à l'octet près (335 365): le joueur ne reçoit rien de moins. Aucun budget ne change; le nombre de fichiers dépasse toujours les 160 prévus.

## Amendement du 2026-12-29: décors et nombre de fiches d'Hautefonte

Décision du client, questions 64 et 69 du suivi, 29 décembre 2026. Ces deux valeurs remplacent celles des tableaux plus haut.

| Famille | Relevé du 2026-12-29, lieu monté | Avant | Après |
|---|---|---|---|
| décors hautefonte | 2 585 940 octets, 4 fichiers | 2,5 Mo, 6 fichiers | 5 Mo, 6 fichiers |
| fiches hautefonte | 540 566 octets, 277 fichiers | 850 000 octets, 160 fichiers | 850 000 octets, 320 fichiers |

Décors: 5 Mo pour la ville entière, trois quartiers de plus compris. Fiches: c'est le poids qui coûte au chargement, pas le nombre; le poids ne change pas. Le budget des données garde sa mesure et son plafond de 3,2 Mo (question 67), comme tous les autres, dont le total du paquet (56 Mo).

## Amendement du 2026-12-30: le garde-fou pèse les fichiers écrits

Le refus de la fabrication pesait les lots avant que Vite les complète (adresses des lots tardifs): environ 3 200 octets de moins que ce que lit la machine du joueur, au démarrage. Il pèse maintenant les fichiers écrits (`outils/budget-code.ts`), et chaque fabrication imprime « démarrage: N octets écrits en M lots, marge X ». Aucun plafond ne change: la règle est plus sévère. Le refus tombe après l'écriture: la commande sort en erreur, et la page d'entrée de `dist/` devient `index.refuse.html`. Sans `index.html`, l'emballage de Duo refuse ce dossier; la fabrication suivante la remet. Les relevés d'avant cette date, dont le relevé d'origine du démarrage (2 676 346), sont pris avant complétion.

## Amendement du 2026-12-30: le carnet à la demande

Le carnet, ses onglets et l'écran de rangement rejoignent le lot des écrans d'activité. Mêmes règles d'attente et d'échec.

- **Créé le premier** quand le lot arrive: c'est l'écran qu'on demande le plus tôt. Pendant l'attente, Retour ou Échap y renoncent, insister sur C ne change rien; jeter, donner et le coffre commun ne sont pas rejoués.
- **Réglages hors du carnet** (`src/interface/carnet/reglages-ui.ts`): taille, aide et mouvement réduit se lisent dès la première image. Rien du démarrage n'importe `carnet.ts` ni ses onglets (`tests/carnet-tardif.test.ts`).

| Relevé du 2026-12-30 (octets écrits, Hautefonte fermée) | Avant | Après |
|---|---|---|
| démarrage | 2 670 574 | 2 597 850 |
| lot des écrans | 162 376 (relevé du 2026-12-29) | 241 068 |

## Amendement du 2026-12-30: plafond des données et total du paquet

Deux décisions du client, questions 73 et 74 du suivi, répondues le 30 décembre 2026. Ces deux valeurs remplacent celles citées plus haut; aucun autre plafond ne bouge.

- Question 73, « Aubrune: les vaches et le miel ne tiennent pas dans le plafond des données. Où leur faire de la place ? ». Réponse: « Relever le plafond des données ». Le client n'a pas donné de chiffre; le manager fixe 3,5 Mo et le lui a dit.
- Question 74, « Le poids total du jeu: Hautefonte ne tiendra pas sous les 56 Mo ». Réponse: « plafond plus haut possible, jusqu'à 200mo si réellement justifié ». Le manager applique le plus petit relèvement qui suffit et le lui a dit.

| Garde-fou (`tests/poids-paquet.test.ts`) | Avant | Après |
|---|---|---|
| données (même mesure) | 3,2 Mo (3 355 443 octets) | 3,5 Mo (3 670 016 octets) |
| total, aucun lieu à lots monté | 56 Mo | 56 Mo |
| total, lieux montés | 56 Mo | 56 Mo, plus 10 Mo par lieu monté en entier (66 avec Hautefonte, 76 avec Combe-Veilleuse) |
| part d'Aubrune et du socle | non vérifiée à part | 56 Mo |
| part de chaque lieu | non vérifiée à part | 10 Mo |
| limite absolue | aucune | 200 Mo |

Pourquoi 3,5 Mo: la ferme pleine est chiffrée à 67 767 octets, la marge était de 20 756. Pourquoi des parts vérifiées: un lieu trop lourd ne se cache pas derrière les autres. Un lieu monté à moitié n'ouvre pas ses 10 Mo. Les 200 Mo sont une borne, pas un budget: tout relèvement au-delà de 56 Mo plus 10 par lieu demande une raison écrite ici et l'accord du manager.

Le relevé de `tests/poids-paquet.test.ts` nomme un lieu fermé: son budget de fiches est vert sans être éprouvé, il faut monter le lieu pour le mesurer.

Chaque fabrication imprime aussi deux chiffres sans plafond: « avant la première image » (le démarrage et les lots demandés à part que le jeu attend, `AWAITED_CHUNKS` dans `vite.config.ts`) et le poids des feuilles de style. Relevé du 2026-12-30, vérifié dans le navigateur: 6 438 058 octets de code et 219 260 de styles avant la première image, 247 291 de styles en tout. Un plafond serait une décision du client.

## Amendement du 2026-12-30: les modèles d'un lieu à lots viennent avec lui (FJ01)

Hautefonte fermée, trois de ses fichiers de modèles se lisaient quand même au lancement, parce que deux de leurs modèles (`buffer-stop`, `sleeper-stack`) servent aussi à Aubrune.

- `decors` (facultatif) dans `lot.json`: les fichiers GLB que seul ce lieu montre. Ils se demandent avec ses fiches et ses portraits; le lieu s'ouvre quand tout est là. Un lieu fermé ne lit rien. `ville-tramway.glb` reste demandé par le système du tramway (ADR 0031).
- Un modèle de ces fichiers cité par le socle, un autre lieu ou un autre lot arrête la fabrication, qui nomme le modèle, le fichier et la clé.
- Les modèles partagés passent dans `commun-voie.glb`, lu au lancement: même forme, même numéro de pièce. La charrette (`market-barrow`) les a rejoints le jour même, avec l'étal de l'épicerie d'Aubrune.
- L'Atelier et les démonstrations lisent tout, comme avant.

| Relevé (octets) | Avant | Après |
|---|---|---|
| modèles de décors lus au lancement, ville fermée | 9 795 604 | 7 420 420 |
| dont fichiers `ville-*` | 2 443 196 | 0 |
| décors hautefonte (budget 5 Mo) | 2 585 940 | 2 510 908 |
| décors d'Aubrune et communs (budget 8,5 Mo) | 7 352 408 | 7 420 420 |

Aucun plafond ne bouge. Ce poids n'est pas dans la ligne « démarrage », qui compte le code: `tests/e2e/decors-de-lieu.spec.ts` lit dans le navigateur ce que le lancement demande.

## Amendement du 2026-12-30: mesures de pose, le jeu n'embarque que ce qu'il lit

Le jeu et le contrôle de cohérence lisent les mêmes fichiers de `donnees-src/pose/`. Le jeu livré les emportait en entier: chaque règle ajoutée au studio pesait au démarrage.

- À la fabrication seulement (`outils/notes-de-production.ts`), `regles.json` ne garde que les champs lus par le jeu (`POSE_RULES`) et `familles.json` perd ses phrases (`dit`). Les outils, qui lancent les mêmes modules sous Node, lisent les fichiers entiers. Un champ de plus lu par le jeu s'ajoute à `POSE_RULES`.
- `tests/pose-embarquee.test.ts`: mêmes mesures des deux côtés, même règle résolue pour chaque famille, aucune phrase dans le jeu fabriqué, et des réglages fabriqués égaux à ceux de la source.

Démarrage: 2 624 449 octets avant, 2 616 583 après. Aucun plafond ne bouge.
