# Cohérence des intérieurs d'Aubrune: relevé

Relevé du 2026-12-04, outil C1 de l'Atelier (`docs/production/atelier.md`). Il dit, pour chacun des 20 intérieurs d'Aubrune, ce qui est mal posé et la correction proposée. **Rien n'est corrigé ici**: les intérieurs du plan sont tels qu'avant, seule la fonction de chaque pièce y a été ajoutée (champ `fonctions`, que le jeu ne lit pas).

## Comment le lire

- **Erreur**: une incohérence que l'on voit ou que l'on subit en jeu (un meuble qu'on ne peut pas ouvrir, un dos qui ne touche aucun mur, un passage barré). **Alerte**: à regarder, souvent un choix à confirmer (un seau devant une cuisinière, une pièce sans ce que sa fonction attend).
- **Proposé**: la pose correcte la plus proche, dans la même pièce, calculée par l'outil. Coordonnées du centre du meuble dans le repère de l'intérieur (mètres, x vers l'est, y vers le sud), puis la rotation. C'est un point de départ pour le level designer, pas une décision: la proposition respecte les règles, elle ne sait pas ce qui est joli.
- Une incohérence voulue s'accepte par écrit dans l'intérieur (`exceptions`, avec sa raison): elle sort alors de la liste et passe sous « Acceptés ». Recette: `games/la-petite-ligne-2/donnees-src/README.md`.
- Refaire ce relevé: `pnpm coherence aubrune --releve` (dans `games/la-petite-ligne-2`). Un seul intérieur à l'écran: `pnpm coherence aubrune maison-rdc`.

## Ce qu'il faut retenir

- **La maison du garde** (`maison-rdc`): le cas signalé par le client (baquet posé d'office au milieu de la salle commune) est corrigé depuis le 2026-12-04: baquet au mur est entre la porte et le lit, table à deux places dans l'angle nord-ouest, salle à 7 cases libres sur 20 avec une pose correcte pour un coffre et pour le baquet (voir plus bas). La cuisine reste à 3 cases libres sur 8.
- **Le bois devant le feu** (`ecole`, `poste-cabine`, `epicerie-rdc`): les bûches sont posées devant la porte du poêle ou de la cuisinière. Même cause, même correction dans les trois pièces: le bois à côté, pas devant (ensemble `poele-et-buches`).
- **Des meubles qu'on ne peut pas ouvrir**: l'armoire de la mercerie regarde le mur, l'armoire aux archives de l'école est enfermée derrière une caisse et un banc, le vaisselier de l'épicerie a la table contre sa façade, la consigne de la halte (le coffre commun des deux joueurs) a un cageot devant sa façade, les sacs du moulin une caisse.
- **Six meubles sans fiche** (guichet, tableau noir, autel, cloche, leviers, meules) ne sont pas contrôlés: leur emprise est inconnue tant que leur modèle n'existe pas.

## Objets conditionnés du dehors (règle du contrôle du lieu)

- Un objet du dehors à condition (`quand` ou `when`) est soit un **décor de fête**, dont la condition cite un événement qui existe (`evenements/`), soit un **décor d'histoire** (le bourg qui change, `bourg-qui-change.md`), dont la condition ne cite que des faits.
- Pour les deux, chaque fait cité (même sous un `not`) doit être écrit par une donnée du jeu: étape, scène, dialogue, événement, chantier, commerce. La source est le validateur du jeu (`collectFacts`, lu par `outils/faits-connus.ts`), jamais une liste recopiée; une valeur exigée que le fait ne prend jamais est refusée aussi.
- Une condition qui ne cite ni événement ni fait est une erreur, comme un fait inconnu (`controler_plan.py`, `controler_fetes`; au chargement du jeu, `checkMapFacts`).
- Les règles de place valent pour les deux sortes: ni sur un point, ni sur un nœud, ni sur une porte ou les deux cases devant, ni sur la voie, l'eau ou le bord du quai, rien de solide sur une route, une rue, un chemin ou un sentier.
- On pose et on conditionne par l'Atelier (`poser ... --quand <condition>`); une condition neuve s'écrit d'abord dans `dehors/conditions.json` avec son `pourquoi`.

## Limites de ce relevé

- **Fenêtres**: la règle « pas de meuble haut devant une fenêtre » est écrite et testée, mais le contrôle en ligne de commande ne connaît que les fenêtres déclarées dans le plan (un intérieur sur vingt, `epicerie-etage`). Celles que le rendu déduit des façades ne sont pas calculables hors de la page: l'Atelier doit les passer au contrôle (`Complements.fenetres`). Aucun diagnostic `fenetre` ci-dessous ne veut donc pas dire « aucun meuble devant une fenêtre ».
- **Plateaux**: l'emprise d'un plateau et l'encombrement d'un objet posé viennent de la boîte englobante des modèles. Un comptoir dont le dessus est plus petit que sa boîte (une étagère au dos) laisse passer un objet posé trop près du bord.
- **Meubles sous condition** (`when`): ils sont contrôlés comme présents. Deux meubles dont les conditions diffèrent sont supposés ne jamais se voir ensemble et ne sont pas comparés entre eux.
- **Place libre chez le joueur**: une pièce où le joueur pose ses meubles doit garder 6 cases libres et un tiers de sa surface (réglage « place_libre » des règles). Le tiers a été calé sur le cas signalé par le client (la salle commune, 6 cases sur 20): c'est un seuil à confirmer par le game designer, pas une mesure.
- **Baquet de la maison du garde** (corrigé le 2026-12-04): posé d'office au mur est entre la porte et le lit (logement 23,5; 212,5), sous l'étagère de toilette, près de la porte pour y verser l'eau de la pompe sans traverser la maison (le poêle et la cuisinière sont dans la cuisine, qui ne permet pas de se laver). Cette place est à côté du seuil, pas devant. La règle de pose du jeu gardait un carré de 1 m autour de chaque point de porte du logement, côtés et arrière compris: le seuil d'entrée prenait la place du baquet, et les quatre points du mur ouest (les deux cases de l'ouverture de 2 m vers la chambre, l'escalier de l'étage, l'ouverture de 1 m vers la troisième pièce, justifiés: ce sont de vrais passages) couvraient toute la colonne ouest de la salle. Elle a maintenant la forme du contrôle (`doorKeepClear`, `src/simulation/logement/pose.ts`): la case d'arrivée et le mètre devant elle pour une porte ou un escalier, la case seule pour une ouverture de cloison. Rangé, le baquet se repose à sa place de départ ou dans le coin nord-est (test `tests/baquet-maison.test.ts`, captures `captures/baquet-2026-12-04/`). Le plan n'a pas bougé.
- **Fonctions des pièces**: attribuées à la lecture du plan et des notes de chaque intérieur. Elles sont à relire par le level designer: une alerte `fonction` peut venir d'une fonction mal choisie plutôt que d'un meuble qui manque.

<!-- relevé produit par pnpm coherence: début (ne pas retoucher à la main) -->

Relevé produit par `pnpm coherence aubrune --releve`: 21 intérieurs, **0 erreurs**, **6 alertes**, 4 exception(s) acceptée(s).

### Par règle

| Règle | Ce qu’elle vérifie | Erreurs | Alertes |
|---|---|---|---|
| `degagement-encombre` | la bande à garder libre devant un meuble n'est pas encombrée d'un objet au sol | 0 | 1 |
| `place-libre` | dans une pièce où le joueur pose ses meubles, il reste des cases libres et de quoi poser ce qu'elle débloque | 0 | 3 |
| `recoin` | aucune case libre n'est coupée des portes | 0 | 2 |

### Par intérieur

| Intérieur | Erreurs | Alertes |
|---|---|---|
| `halte` (la halte) | 0 | 0 |
| `maison-rdc` (la maison du garde, rez-de-chaussée) | 0 | 4 |
| `maison-etage` (la maison du garde, étage) | 0 | 0 |
| `maison-cave` (la cave de la maison) | 0 | 0 |
| `epicerie-rdc` (l'épicerie Ferrand) | 0 | 1 |
| `epicerie-etage` (la pension Ferrand, étage) | 0 | 0 |
| `fournil` (le fournil d'Achille) | 0 | 0 |
| `mercerie` (la mercerie-coiffure) | 0 | 1 |
| `forge` (la forge) | 0 | 0 |
| `forge-etage` (la chambre de Mado (étage de la forge)) | 0 | 0 |
| `atelier-basile` (l'atelier de Basile) | 0 | 0 |
| `cafe` (le café de la Halte) | 0 | 0 |
| `ecole` (l'école-mairie) | 0 | 0 |
| `eglise` (l'église Saint-Aubin) | 0 | 0 |
| `eglise-clocher` (la chambre des cloches) | 0 | 0 |
| `poste` (le poste d'aiguillage, rez-de-chaussée) | 0 | 0 |
| `poste-cabine` (la cabine des leviers) | 0 | 0 |
| `moulin` (le moulin de la Vanne, salle des meules) | 0 | 0 |
| `moulin-etage` (le grenier du moulin) | 0 | 0 |
| `ferme-logis` (le logis de la ferme Delmas) | 0 | 0 |
| `marthe` (la maison de Marthe) | 0 | 0 |

### `halte`: la halte

Pièces: « salle des pas perdus » (salle-d-attente; 18 cases libres sur 25); « guichet » (guichet; 3 cases libres sur 5); « bureau de Firmin » (bureau; 6 cases libres sur 9); « consigne » (reserve; 0 cases libres sur 4).

Rien à signaler.

### `maison-rdc`: la maison du garde, rez-de-chaussée

Pièces: « salle commune et cuisine » (salle-commune, cuisine, chambre; 10 cases libres sur 31); « chambre » (chambre; 13 cases libres sur 20); « troisième pièce » (libre; 13 cases libres sur 15).

Pièces où le joueur pose ses meubles: « Salle commune » (débloque sleep, store, wash; 7 cases libres sur 20); « Cuisine » (débloque cook, store; 3 cases libres sur 8); « Chambre » (débloque sleep, store; 13 cases libres sur 20); « Troisième pièce » (débloque wash, store; 13 cases libres sur 15).

**Alertes (4)**

- `degagement-encombre`: « maison-cuisiniere » (cuisiniere, présent sous condition): il lui faut 1 m libres devant; il y a « maison-rdc-seau ». **Proposé**: déplacer « maison-rdc-seau » en (8,5; 5,5), rotation 0 (façade au sud).
- `place-libre`: « Cuisine », où le joueur pose ses meubles: 3 case(s) libre(s) sur 8 (il en faut 6), 5 meuble(s) déjà au sol.
- `place-libre`: « Cuisine » débloque des meubles qu'on ne peut plus y poser correctement (store: aucune pose correcte pour un « coffre »).
- `place-libre`: « Chambre » débloque des meubles qu'on ne peut plus y poser correctement (sleep: aucune pose correcte pour un « lit-double »).

**Acceptés (2)**

- `portes`: « maison-chantier-salle » (ardoise-de-chantier, présent sous condition): il est dans le passage entre deux pièces, à l'ouverture de la cloison vers (5; 5). Raison: l'ouverture de 1 m au sud de l'escalier n'est que le second passage entre la salle et la chambre: la route de la porte à la chambre, à la cave et à l'étage est l'ouverture de 2 m au nord, restée libre; l'ardoise part quand la salle est faite.
- `fonction`: « chambre » (chambre): il manque un lit. Raison: la chambre est en ruine au début: son lit est celui que les joueurs posent après l'avoir restaurée; en attendant, on dort dans la salle commune.

### `maison-etage`: la maison du garde, étage

Pièces: « grenier aménageable » (libre; 68 cases libres sur 70).

Pièces où le joueur pose ses meubles: « Étage » (débloque sleep, store, wash; 68 cases libres sur 70).

Rien à signaler.

### `maison-cave`: la cave de la maison

Pièces: « cave voûtée » (reserve; 15 cases libres sur 20).

Pièces où le joueur pose ses meubles: « Cave » (débloque store; 15 cases libres sur 20).

Rien à signaler.

### `epicerie-rdc`: l'épicerie Ferrand

Pièces: « boutique » (boutique; 24 cases libres sur 35); « cuisine » (cuisine, salle-commune; 9 cases libres sur 23).

**Alertes (1)**

- `recoin`: 1 case(s) libre(s) où l'on ne va pas, vers (0; 6): un recoin coupé des portes.

### `epicerie-etage`: la pension Ferrand, étage

Pièces: « chambre de la pension » (chambre; 28 cases libres sur 35); « chambre d’Odette » (chambre; 7 cases libres sur 12); « palier » (palier; 4 cases libres sur 8).

Rien à signaler.

### `fournil`: le fournil d'Achille

Pièces: « boutique » (boutique; 10 cases libres sur 16); « fournil » (fournil; 6 cases libres sur 12).

Rien à signaler.

### `mercerie`: la mercerie-coiffure

Pièces: « boutique » (boutique; 14 cases libres sur 18); « salon de coiffure » (salon-de-coiffure; 5 cases libres sur 12); « cabine » (cabine-d-essayage; 2 cases libres sur 4).

**Alertes (1)**

- `recoin`: 1 case(s) libre(s) où l'on ne va pas, vers (4; 5): un recoin coupé des portes.

**Acceptés (1)**

- `degagement`: « mercerie-miroir-salon » (miroir): il lui faut 1 m libres devant; il y a « mercerie-fauteuil ». Raison: le fauteuil de coiffure est tourné vers le miroir, à portée de main: au salon, on se regarde de près pendant la coupe, et Jeanne se tient derrière lui.

### `forge`: la forge

Pièces: « forge » (forge; 9 cases libres sur 25).

Rien à signaler.

### `forge-etage`: la chambre de Mado (étage de la forge)

Pièces: « chambre » (chambre, salle-d-eau; 17 cases libres sur 24).

Rien à signaler.

### `atelier-basile`: l'atelier de Basile

Pièces: « atelier » (atelier, chambre; 49 cases libres sur 63).

Rien à signaler.

### `cafe`: le café de la Halte

Pièces: « cuisine et comptoir » (cuisine, cafe; 7 cases libres sur 12); « salle » (salle-commune; 6 cases libres sur 18).

Rien à signaler.

### `ecole`: l'école-mairie

Pièces: « classe et secrétariat de mairie » (salle-de-classe, bureau; 15 cases libres sur 30).

Rien à signaler.

**Acceptés (1)**

- `tourne`: « ecole-banc-1 » (banc): « ecole-table-mairie » (table-a-manger) est derrière lui: il ne lui fait pas face. Raison: les bancs regardent le tableau, au nord, pas la table du registre de la mairie qui est derrière eux.

### `eglise`: l'église Saint-Aubin

Pièces: « base du clocher » (local-technique; 21 cases libres sur 25); « nef » (lieu-de-culte; 118 cases libres sur 132); « chœur » (choeur; 20 cases libres sur 22).

Rien à signaler.

### `eglise-clocher`: la chambre des cloches

Pièces: « chambre des cloches » (local-technique; 22 cases libres sur 25).

Rien à signaler.

### `poste`: le poste d'aiguillage, rez-de-chaussée

Pièces: « salle des transmissions » (local-technique; 9 cases libres sur 15).

Rien à signaler.

### `poste-cabine`: la cabine des leviers

Pièces: « cabine vitrée » (local-technique; 8 cases libres sur 15).

Rien à signaler.

### `moulin`: le moulin de la Vanne, salle des meules

Pièces: « salle des meules » (atelier; 35 cases libres sur 49).

Rien à signaler.

### `moulin-etage`: le grenier du moulin

Pièces: « grenier à grain » (reserve, chambre; 40 cases libres sur 49).

Rien à signaler.

### `ferme-logis`: le logis de la ferme Delmas

Pièces: « salle commune » (salle-commune, cuisine; 24 cases libres sur 40).

Rien à signaler.

### `marthe`: la maison de Marthe

Pièces: « salle » (salle-commune, chambre, cuisine; 13 cases libres sur 25).

Rien à signaler.

<!-- relevé produit par pnpm coherence: fin -->
