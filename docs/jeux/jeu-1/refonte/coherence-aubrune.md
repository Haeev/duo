# Cohérence des intérieurs d'Aubrune: relevé

Relevé du 2026-12-04, outil C1 de l'Atelier (`docs/production/atelier.md`). Il dit, pour chacun des 20 intérieurs d'Aubrune, ce qui est mal posé et la correction proposée. **Rien n'est corrigé ici**: les intérieurs du plan sont tels qu'avant, seule la fonction de chaque pièce y a été ajoutée (champ `fonctions`, que le jeu ne lit pas).

## Comment le lire

- **Erreur**: une incohérence que l'on voit ou que l'on subit en jeu (un meuble qu'on ne peut pas ouvrir, un dos qui ne touche aucun mur, un passage barré). **Alerte**: à regarder, souvent un choix à confirmer (un seau devant une cuisinière, une pièce sans ce que sa fonction attend).
- **Proposé**: la pose correcte la plus proche, dans la même pièce, calculée par l'outil. Coordonnées du centre du meuble dans le repère de l'intérieur (mètres, x vers l'est, y vers le sud), puis la rotation. C'est un point de départ pour le level designer, pas une décision: la proposition respecte les règles, elle ne sait pas ce qui est joli.
- Une incohérence voulue s'accepte par écrit dans l'intérieur (`exceptions`, avec sa raison): elle sort alors de la liste et passe sous « Acceptés ». Recette: `games/la-petite-ligne-2/donnees-src/README.md`.
- Refaire ce relevé: `pnpm coherence aubrune --releve` (dans `games/la-petite-ligne-2`). Un seul intérieur à l'écran: `pnpm coherence aubrune maison-rdc`.

## Ce qu'il faut retenir

- **La maison du garde** (`maison-rdc`): le baquet posé d'office chez le joueur (`furnished` de `logements/maison-du-garde.json`) est au milieu de la salle commune, aucun côté au mur, et dans le mètre à garder libre devant l'escalier de l'étage. La salle commune, seule pièce habitable au début, n'a plus que 6 cases libres sur 20; la cuisine 3 sur 8, et l'on ne peut plus y poser un coffre correctement. C'est le cas signalé par le client: il sort bien du contrôle, par trois règles (`appui`, `portes`, `place-libre`).
- **Le bois devant le feu** (`ecole`, `poste-cabine`, `epicerie-rdc`): les bûches sont posées devant la porte du poêle ou de la cuisinière. Même cause, même correction dans les trois pièces: le bois à côté, pas devant (ensemble `poele-et-buches`).
- **Des meubles qu'on ne peut pas ouvrir**: l'armoire de la mercerie regarde le mur, l'armoire aux archives de l'école est enfermée derrière une caisse et un banc, le vaisselier de l'épicerie a la table contre sa façade, la consigne de la halte (le coffre commun des deux joueurs) a un cageot devant sa façade, les sacs du moulin une caisse.
- **Six meubles sans fiche** (guichet, tableau noir, autel, cloche, leviers, meules) ne sont pas contrôlés: leur emprise est inconnue tant que leur modèle n'existe pas.

## Limites de ce relevé

- **Fenêtres**: la règle « pas de meuble haut devant une fenêtre » est écrite et testée, mais le contrôle en ligne de commande ne connaît que les fenêtres déclarées dans le plan (un intérieur sur vingt, `epicerie-etage`). Celles que le rendu déduit des façades ne sont pas calculables hors de la page: l'Atelier doit les passer au contrôle (`Complements.fenetres`). Aucun diagnostic `fenetre` ci-dessous ne veut donc pas dire « aucun meuble devant une fenêtre ».
- **Plateaux**: l'emprise d'un plateau et l'encombrement d'un objet posé viennent de la boîte englobante des modèles. Un comptoir dont le dessus est plus petit que sa boîte (une étagère au dos) laisse passer un objet posé trop près du bord.
- **Meubles sous condition** (`when`): ils sont contrôlés comme présents. Deux meubles dont les conditions diffèrent sont supposés ne jamais se voir ensemble et ne sont pas comparés entre eux.
- **Place libre chez le joueur**: une pièce où le joueur pose ses meubles doit garder 6 cases libres et un tiers de sa surface (réglage « place_libre » des règles). Le tiers a été calé sur le cas signalé par le client (la salle commune, 6 cases sur 20): c'est un seuil à confirmer par le game designer, pas une mesure.
- **Fonctions des pièces**: attribuées à la lecture du plan et des notes de chaque intérieur. Elles sont à relire par le level designer: une alerte `fonction` peut venir d'une fonction mal choisie plutôt que d'un meuble qui manque.

<!-- relevé produit par pnpm coherence: début (ne pas retoucher à la main) -->

Relevé produit par `pnpm coherence aubrune --releve`: 20 intérieurs, **16 erreurs**, **28 alertes**, 0 exception(s) acceptée(s).

### Par règle

| Règle | Ce qu’elle vérifie | Erreurs | Alertes |
|---|---|---|---|
| `degagement` | la bande à garder libre devant un meuble ne donne ni sur un mur ni sur un meuble plein | 9 | 0 |
| `sans-regle` | un meuble sans fiche, ou une fiche sans règle de pose, n'est pas contrôlé | 0 | 6 |
| `fonction` | une pièce déclare sa fonction et contient ce que cette fonction attend | 0 | 9 |
| `appui` | l'appui de la fiche est tenu: dos au mur, un côté au mur, accroché à un mur, contre quelque chose, au centre | 3 | 3 |
| `portes` | le seuil d'une porte ou d'un escalier, le mètre devant lui et l'ouverture d'une cloison entre deux pièces sont libres de tout meuble plein; rien n'est accroché sur une porte | 2 | 0 |
| `degagement-encombre` | la bande à garder libre devant un meuble n'est pas encombrée d'un objet au sol | 0 | 2 |
| `place-libre` | dans une pièce où le joueur pose ses meubles, il reste des cases libres et de quoi poser ce qu'elle débloque | 0 | 4 |
| `recoin` | aucune case libre n'est coupée des portes | 0 | 4 |
| `acces` | un meuble dont on se sert s'atteint à pied par son côté d'usage (un lit par un flanc, un comptoir des deux côtés) | 1 | 0 |
| `tourne` | un siège qui touche une table, un comptoir ou un établi lui fait face | 1 | 0 |

### Par intérieur

| Intérieur | Erreurs | Alertes |
|---|---|---|
| `halte` (la halte) | 1 | 2 |
| `maison-rdc` (la maison du garde, rez-de-chaussée) | 3 | 8 |
| `maison-etage` (la maison du garde, étage) | 0 | 0 |
| `maison-cave` (la cave de la maison) | 0 | 0 |
| `epicerie-rdc` (l'épicerie Ferrand) | 2 | 2 |
| `epicerie-etage` (la pension Ferrand, étage) | 0 | 1 |
| `fournil` (le fournil d'Achille) | 0 | 0 |
| `mercerie` (la mercerie-coiffure) | 3 | 1 |
| `forge` (la forge) | 0 | 2 |
| `atelier-basile` (l'atelier de Basile) | 0 | 1 |
| `cafe` (le café de la Halte) | 0 | 1 |
| `ecole` (l'école-mairie) | 5 | 2 |
| `eglise` (l'église Saint-Aubin) | 0 | 1 |
| `eglise-clocher` (la chambre des cloches) | 0 | 1 |
| `poste` (le poste d'aiguillage, rez-de-chaussée) | 0 | 0 |
| `poste-cabine` (la cabine des leviers) | 1 | 1 |
| `moulin` (le moulin de la Vanne, salle des meules) | 1 | 3 |
| `moulin-etage` (le grenier du moulin) | 0 | 0 |
| `ferme-logis` (le logis de la ferme Delmas) | 0 | 1 |
| `marthe` (la maison de Marthe) | 0 | 1 |

### `halte`: la halte

Pièces: « salle des pas perdus » (salle-d-attente; 18 cases libres sur 25); « guichet » (guichet; 5 cases libres sur 5); « bureau de Firmin » (bureau; 6 cases libres sur 9); « consigne » (reserve; 0 cases libres sur 4).

**Erreurs (1)**

- `degagement`: « halte-consigne » (coffre): il lui faut 1 m libres devant; il y a « halte-colis ». **Proposé**: (8,5; 4,5), rotation 2 (façade au nord).

**Alertes (2)**

- `sans-regle`: « halte-guichet »: pas de fiche de meuble (modèle « comptoir » à créer): emprise inconnue, il n'est pas contrôlé.
- `fonction`: « guichet » (guichet): il manque un comptoir (non comptés, sans fiche: « halte-guichet »).

### `maison-rdc`: la maison du garde, rez-de-chaussée

Pièces: « salle commune et cuisine » (salle-commune, cuisine, chambre; 9 cases libres sur 31); « chambre » (chambre; 13 cases libres sur 20); « troisième pièce » (libre; 13 cases libres sur 15).

Pièces où le joueur pose ses meubles: « Salle commune » (débloque sleep, store, wash; 6 cases libres sur 20); « Cuisine » (débloque cook, store; 3 cases libres sur 8); « Chambre » (débloque sleep, store; 13 cases libres sur 20); « Troisième pièce » (débloque wash, store; 13 cases libres sur 15).

**Erreurs (3)**

- `appui`: « maison-du-garde.pose-1 » (baquet, posé d’office chez le joueur): ni son dos ni un flanc ne touche un mur.
- `portes`: « maison-du-garde.pose-1 » (baquet, posé d’office chez le joueur): il est devant l'escalier vers « maison-etage », à moins de 1 m du seuil.
- `portes`: « maison-chantier-salle » (ardoise-de-chantier, présent sous condition): il est dans le passage entre deux pièces, à l'ouverture de la cloison vers (5; 5). **Proposé**: (6,5; 3,5), rotation 0 (façade au sud).

**Alertes (8)**

- `appui`: « maison-rdc-balai » (balai): il n'est posé contre rien (ni mur ni meuble): il traîne dans le passage. **Proposé**: (3,5; 1), rotation 0 (façade au sud).
- `degagement-encombre`: « maison-cuisiniere » (cuisiniere, présent sous condition): il lui faut 1 m libres devant; il y a « maison-rdc-seau ». **Proposé**: déplacer « maison-rdc-seau » en (8,5; 5,5), rotation 0 (façade au sud).
- `fonction`: « salle commune et cuisine » (chambre): il manque un rangement (armoire, coffre ou étagère).
- `fonction`: « chambre » (chambre): il manque un lit.
- `place-libre`: « Salle commune », où le joueur pose ses meubles: 6 case(s) libre(s) sur 20 (il en faut 7), 6 meuble(s) déjà au sol.
- `place-libre`: « Cuisine », où le joueur pose ses meubles: 3 case(s) libre(s) sur 8 (il en faut 6), 5 meuble(s) déjà au sol.
- `place-libre`: « Cuisine » débloque des meubles qu'on ne peut plus y poser correctement (store: aucune pose correcte pour un « coffre »).
- `place-libre`: « Chambre » débloque des meubles qu'on ne peut plus y poser correctement (sleep: aucune pose correcte pour un « lit-double »).

### `maison-etage`: la maison du garde, étage

Pièces: « grenier aménageable » (libre; 68 cases libres sur 70).

Pièces où le joueur pose ses meubles: « Étage » (débloque sleep, store, wash; 68 cases libres sur 70).

Rien à signaler.

### `maison-cave`: la cave de la maison

Pièces: « cave voûtée » (reserve; 15 cases libres sur 20).

Pièces où le joueur pose ses meubles: « Cave » (débloque store; 15 cases libres sur 20).

Rien à signaler.

### `epicerie-rdc`: l'épicerie Ferrand

Pièces: « boutique » (boutique; 26 cases libres sur 35); « cuisine » (cuisine, salle-commune; 9 cases libres sur 23).

**Erreurs (2)**

- `degagement`: « epicerie-cuisiniere » (cuisiniere): il lui faut 1 m libres devant; il y a « epicerie-rdc-buches ». **Proposé**: (0,5; 8,5), rotation 1 (façade au est).
- `degagement`: « epicerie-rdc-vaisselier » (vaisselier): il lui faut 1 m libres devant; il y a « epicerie-table ». **Proposé**: déplacer « epicerie-table » en (5; 7,5), rotation 0 (façade au sud).

**Alertes (2)**

- `recoin`: 1 case(s) libre(s) où l'on ne va pas, vers (0; 6): un recoin coupé des portes.
- `fonction`: « cuisine » (salle commune): il manque de quoi s'asseoir.

### `epicerie-etage`: la pension Ferrand, étage

Pièces: « chambre de la pension » (chambre; 28 cases libres sur 35); « chambre d’Odette » (chambre; 8 cases libres sur 12); « palier » (palier; 4 cases libres sur 8).

**Alertes (1)**

- `fonction`: « chambre d’Odette » (chambre): il manque un rangement (armoire, coffre ou étagère).

### `fournil`: le fournil d'Achille

Pièces: « boutique » (boutique; 10 cases libres sur 16); « fournil » (fournil; 6 cases libres sur 12).

Rien à signaler.

### `mercerie`: la mercerie-coiffure

Pièces: « boutique » (boutique; 14 cases libres sur 18); « salon de coiffure » (salon-de-coiffure; 7 cases libres sur 12); « cabine » (cabine-d-essayage; 1 cases libres sur 4).

**Erreurs (3)**

- `appui`: « mercerie-armoire » (armoire): son dos ne touche aucun mur (il se pose dos au mur). **Proposé**: (5,5; 5,5), rotation 3 (façade au ouest).
- `appui`: « mercerie-miroir » (miroir): son dos ne touche aucun mur (il se pose dos au mur).
- `degagement`: « mercerie-armoire » (armoire): il lui faut 1 m libres devant; il y a un mur. **Proposé**: (5,5; 5,5), rotation 3 (façade au ouest).

**Alertes (1)**

- `fonction`: « salon de coiffure » (salon de coiffure): il manque un miroir.

### `forge`: la forge

Pièces: « forge » (forge; 13 cases libres sur 25).

**Alertes (2)**

- `recoin`: 3 case(s) libre(s) où l'on ne va pas, vers (0; 0): un recoin coupé des portes.
- `fonction`: « forge » (forge): il manque une enclume ou un établi.

### `atelier-basile`: l'atelier de Basile

Pièces: « atelier » (atelier; 51 cases libres sur 63).

**Alertes (1)**

- `recoin`: 1 case(s) libre(s) où l'on ne va pas, vers (5; 0): un recoin coupé des portes.

### `cafe`: le café de la Halte

Pièces: « cuisine et comptoir » (cuisine, cafe; 7 cases libres sur 12); « salle » (salle-commune; 6 cases libres sur 18).

**Alertes (1)**

- `degagement-encombre`: « cafe-cuisiniere » (cuisiniere): il lui faut 1 m libres devant; il y a « cafe-seau ». **Proposé**: déplacer « cafe-seau » en (1,5; 1,5), rotation 0 (façade au sud).

### `ecole`: l'école-mairie

Pièces: « classe et secrétariat de mairie » (salle-de-classe, bureau; 15 cases libres sur 30).

**Erreurs (5)**

- `degagement`: « ecole-banc-1 » (banc): il lui faut 0,5 m libres devant; il y a « ecole-buches ». **Proposé**: (1,5; 2,5), rotation 0 (façade au sud).
- `degagement`: « ecole-banc-2 » (banc): il lui faut 0,5 m libres devant; il y a « ecole-caisse ». **Proposé**: (5; 2,5), rotation 0 (façade au sud).
- `degagement`: « ecole-poele » (poele): il lui faut 0,5 m libres devant; il y a « ecole-buches ». **Proposé**: (0,5; 0,5), rotation 1 (façade au est).
- `acces`: « ecole-archives » (armoire): on ne peut pas s'en servir: on ne l'atteint pas devant. **Proposé**: (5,5; 0,5), rotation 3 (façade au ouest).
- `tourne`: « ecole-banc-1 » (banc): « ecole-table-mairie » (table-a-manger) est derrière lui: il ne lui fait pas face. **Proposé**: (1,5; 2,5), rotation 0 (façade au sud).

**Alertes (2)**

- `sans-regle`: « ecole-tableau »: pas de fiche de meuble (modèle « blackboard » à créer): emprise inconnue, il n'est pas contrôlé.
- `recoin`: 1 case(s) libre(s) où l'on ne va pas, vers (5; 1): un recoin coupé des portes.

### `eglise`: l'église Saint-Aubin

Pièces: « base du clocher » (local-technique; 21 cases libres sur 25); « nef » (lieu-de-culte; 118 cases libres sur 132); « chœur » (choeur; 22 cases libres sur 22).

**Alertes (1)**

- `sans-regle`: « eglise-autel »: pas de fiche de meuble (modèle « altar » à créer): emprise inconnue, il n'est pas contrôlé.

### `eglise-clocher`: la chambre des cloches

Pièces: « chambre des cloches » (local-technique; 23 cases libres sur 25).

**Alertes (1)**

- `sans-regle`: « clocher-cloche »: pas de fiche de meuble (modèle « bell » à créer): emprise inconnue, il n'est pas contrôlé.

### `poste`: le poste d'aiguillage, rez-de-chaussée

Pièces: « salle des transmissions » (local-technique; 9 cases libres sur 15).

Rien à signaler.

### `poste-cabine`: la cabine des leviers

Pièces: « cabine vitrée » (local-technique; 10 cases libres sur 15).

**Erreurs (1)**

- `degagement`: « poste-cabine-poele » (poele): il lui faut 0,5 m libres devant; il y a « poste-cabine-buches ». **Proposé**: (0,5; 0,5), rotation 1 (façade au est).

**Alertes (1)**

- `sans-regle`: « poste-leviers »: pas de fiche de meuble (modèle « lever-frame » à créer): emprise inconnue, il n'est pas contrôlé.

### `moulin`: le moulin de la Vanne, salle des meules

Pièces: « salle des meules » (atelier; 39 cases libres sur 49).

**Erreurs (1)**

- `degagement`: « moulin-sacs » (coffre): il lui faut 1 m libres devant; il y a « moulin-caisse ». **Proposé**: (6,5; 6,5), rotation 2 (façade au nord).

**Alertes (3)**

- `sans-regle`: « moulin-meules »: pas de fiche de meuble (modèle « millstones » à créer): emprise inconnue, il n'est pas contrôlé.
- `appui`: « moulin-balai » (balai): il n'est posé contre rien (ni mur ni meuble): il traîne dans le passage. **Proposé**: (6; 3,5), rotation 0 (façade au sud).
- `fonction`: « salle des meules » (atelier): il manque un établi ou un poste de travail (non comptés, sans fiche: « moulin-meules »).

### `moulin-etage`: le grenier du moulin

Pièces: « grenier à grain » (reserve, chambre; 40 cases libres sur 49).

Rien à signaler.

### `ferme-logis`: le logis de la ferme Delmas

Pièces: « salle commune » (salle-commune, cuisine; 24 cases libres sur 40).

**Alertes (1)**

- `appui`: « ferme-logis-seau » (seau): il n'est posé contre rien (ni mur ni meuble): il traîne dans le passage. **Proposé**: (3,5; 1), rotation 0 (façade au sud).

### `marthe`: la maison de Marthe

Pièces: « salle » (salle-commune, chambre, cuisine; 15 cases libres sur 25).

**Alertes (1)**

- `fonction`: « salle » (cuisine): il manque de quoi cuire.

<!-- relevé produit par pnpm coherence: fin -->
