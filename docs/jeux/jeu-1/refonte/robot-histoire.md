# Le robot de l'histoire: rapport

Outil D1 et D2 de l'Atelier. Paquet `games/la-petite-ligne-2`, branche `claude/stoic-lamport-lueey2`.
Rapport tenu au fil de la mission (une interruption ne doit rien perdre): chaque partie dit son état.

- Robot: `tests/longues/histoire-vrais-gestes.longue.ts` (lancé par `pnpm test:longues`), aides à côté:
  `aides-robot.ts` (les gestes), `aides-histoire.ts` (lire une étape et la franchir),
  `aides-metiers.ts` (cuisine, pêche, œufs, potager, chantier), `partie.ts` (la partie entière),
  `blocages-connus.ts` (la liste qui fait échouer le test dès qu'un blocage inconnu apparaît).
- Sorties du robot (ignorées par git): `games/la-petite-ligne-2/.atelier/robot/journal.txt`,
  `bilan.json` (étapes, triches, blocages), `releves.json` (argent, besoins, sacs, objectifs lus).
- Instantanés: `pnpm instantanes`, sorties dans `games/la-petite-ligne-2/.atelier/instantanes/`.

Écart avec le brief: le fichier s'appelle `histoire-vrais-gestes.longue.ts` et non `.test.ts`, parce
que `vitest.longues.config.ts` ne ramasse que `tests/longues/**/*.longue.ts` (et que `pnpm test`
ramasserait un `.test.ts`, hors du garde de 20 s).

## 1. Relevé mécanique: ce que les tests d'histoire se donnent

Fichiers lus: `tests/acte-1-aubrune.test.ts`, `tests/actes-2-3-aubrune.test.ts`,
`tests/suites-secondaires-aubrune.test.ts`, `tests/blocages-aubrune.test.ts`,
`tests/manques-histoire.test.ts`. Les numéros de ligne sont ceux de la branche à 007894a7.

Trois aides reviennent partout et valent pour toutes les lignes qui les appellent:

| Aide | Où | Ce qu'elle fait | Ce qu'un joueur ferait |
|---|---|---|---|
| `both`, `moveTo` | acte-1: 74-75; actes-2-3: 40-41; suites: 68-69 | pose le corps sur un point de la carte | marcher jusque-là, par les portes, les zones ouvertes et les passages |
| `visit`, `nextTo` | acte-1: 80, 85; actes-2-3: 46, 51; suites: 96, 101 | pose le joueur dans la pièce de l'habitant ou contre lui (seule la porte fermée est contrôlée) | marcher jusqu'au commerce, à ses heures, et viser l'habitant ou son comptoir |
| `carry` | actes-2-3: 95-100; suites: 215-220 | vide les poches puis donne les objets par `giveItem` | gagner chaque objet (couper, ramasser, pêcher, cuisiner, cultiver, acheter) et avoir la place de le porter |

### Acte 1 (`tests/acte-1-aubrune.test.ts`)

| Ligne | Triche | Étape franchie grâce à elle | Ce qu'un joueur doit faire |
|---|---|---|---|
| 203, 207 | faim mise à 60, puis forcée à 90 après le sandwich | prologue `manger` (faim 85) | manger le sandwich du chariot: un seul sandwich doit suffire depuis la faim de départ |
| 247 | `both('hd')` | `maison` | marcher du quai à la maison |
| 252 | hygiène mise à 60 | `pompe` (hygiène 59) | aller à la pompe et s'y laver (plafond de la pompe: 60) |
| 255 | sommeil mis à 100 | `nuit-pension` (sommeil 95) | attendre 15 h, monter à l'étage de l'épicerie, se coucher à deux |
| 284 | `giveItem` de 6 bûches | `abattre` | abattre les chênes à la hache (ou vider les tas de bois), porter 6 bûches |
| 292, 296 | `nextTo(1, 'basile')`, `both('hd')` | `toit` et la scène du toit | marcher à deux à la maison avec les 8 planches |
| 301 | `both('jd')` | `potager` | marcher au jardin, bêcher, semer |
| (dialogues) | les ventes à Odette et à Achille passent par l'option du dialogue | `vente-odette`, `vente-achille` | avoir les œufs en poche au moment de parler |
| 341, 342, 347 | `both('hd')`, horloge mise à 5 h 12 puis à 8 h | `premiere-nuit`, `reponse` | passer la nuit (se coucher dès 15 h), puis aller voir Firmin |

### Actes 2 et 3 (`tests/actes-2-3-aubrune.test.ts`)

| Ligne | Triche | Étape franchie grâce à elle | Ce qu'un joueur doit faire |
|---|---|---|---|
| 131-149 | `afterActOne`: acte 1 tenu pour fait, fait `acte1.fini`, besace équipée, hygiène 100, sommeil 60, `both('quai')` | tout l'acte 2 part de là | finir l'acte 1 (outils, besace, potager semé, poules) |
| 192 | 6 bûches | `cuisine` | couper ou ramasser 6 bûches |
| 200, 202 | `moveTo` tw2, tw3 | `tranchee`, `wagon` | marcher 120 m dans la tranchée, zone `v` ouverte |
| 207, 212 | hache, 3 pierres, 2 bûches (deux fois, une par joueur) | `hache-forgee` | ramasser 3 pierres aux grèves, 2 bûches, garder sa hache |
| 215, 218 | `moveTo` tw3, po | `degager`, `semaphore` | marcher jusqu'aux frênes puis au poste, hache forgée en poche |
| 221 | 4 bûches | `bras` | les 4 bûches de frêne (données par `degager`) ne doivent pas avoir été perdues ou vendues |
| 223 | `both('po')` | `leviers` | être à deux au poste |
| 235 | 1 œuf au plat | `oeuf`, `marthe-oeuf` | avoir un œuf, la recette, le réchaud de la maison, réussir la cuisson |
| 249, 253 | horloge mise à 10 h | `lecon`, `fosse` | attendre l'heure où Achille est à la fosse |
| 251 | `moveTo` bw2 | `saule` | marcher sur la berge, zone `r` ouverte |
| 259 | 2 goujons | `fosse` | pêcher 2 goujons à la canne |
| 261 | 6 radis, 4 œufs, 3 goujons, 5 bûches | `commande-jardin`, `commande-riviere`, `commande-bois` | faire pousser 6 radis (4 jours), ramasser 4 œufs, pêcher 3 goujons, couper 5 bûches, et tout porter |
| 267 | `nightThenMorning`: sommeil 100, horloge à 9 h | `veille-du-train` | dormir une nuit, se laver au réveil |
| 269 | `both('quai-e')` | `le-train` | être à deux sur le quai entre 8 h et 13 h |
| 296-314 | acte 2 tenu pour fait, verrous v1, v2, v2b, v11, faits `acte2.train`, `acte2.fini`, horloge à 10 h | tout l'acte 3 part de là | finir l'acte 2 |
| 322, 323 | 4 et 8 bûches | `coupe` | couper 8 bûches à la coupe de la Côte |
| 325 | `both('hd')` | `trappe` | être à deux dans la chambre |
| 336, 337, 340 | `both('pn-s')`, horloge à 5 h 12 puis 9 h | `pose-longue`, `developpement` | passer la nuit jusqu'à 5 h 12 |
| 349, 350 | `nightThenMorning`, `both('quai')` | `nuit-du-train`, `train-des-cinq` | dormir, être sur le quai en matinée |
| 356 | 6 pierres | `gue` | ramasser 6 pierres (les grèves en donnent 6 par jour) |
| 359 | `moveTo` v1 | `moulin` | marcher jusqu'à la vanne, au bout de l'Île |
| 361, 362 | poches vidées | (place pour les dons) | avoir de la place en poche |
| 374 | `moveTo` ci | `dalle` | monter au cimetière, zone ouverte |
| 383 | 1 pot-au-feu | `repas` | acheter ou faire pousser les légumes, acheter le bœuf, cuisiner à deux |
| 388 | fait `aubrune.maison-du-garde.cuisine = restored` écrit à la main | `repas` | payer le devis de la cuisine (15 000 centimes), apporter 4 planches et 4 pierres, travailler à deux |
| 400 | horloge à 10 h | `le-train-d-honorine` et la suite | attendre |
| 403, 407, 409, 413 | `moveTo` te1, te2, tu1, bv; `both('tu3')` | `grille`, `guerite`, `tunnel`, `cachette`, `belvedere` | marcher la ligne morte, le tunnel, l'escalier de service |
| 420, 426, 427 | `both('pn-s')`, horloge à 5 h 12 | `repetition`, `veillee` | être à deux à la barrière, veiller jusqu'à 5 h 12 |
| 433, 439 | horloge à 8 h, à 10 h | `matin`, `troisieme-lettre` | attendre le matin |
| 448, 449 | `both('quai')`, horloge à 5 h 12 | `depart` | veiller sur le quai jusqu'à 5 h 12 |

### Suites secondaires (`tests/suites-secondaires-aubrune.test.ts`)

Toutes partent de `aubrune(only)` (lignes 73-90): les trois actes et les autres suites tenus pour
faits, les verrous v1 à v11 et v2b ouverts à la main, besace équipée, hygiène 100, horloge à 10 h.

| Ligne | Triche | Suite et étape | Ce qu'un joueur doit faire |
|---|---|---|---|
| 307 | 1 vieille pièce | les lettres en retard | la trouver (fouille) |
| 310 | `both('halte-p-guichet')` | le sac postal | entrer à deux dans la halte |
| 319 | 4 mûres | les lettres en retard | cueillir des mûres: les ronces n'en donnent qu'en été et en automne |
| 323 | 2 œufs | les lettres en retard | ramasser 2 œufs |
| 342, 349 | `both('n2')`, `rideDraisine` (corps posés) | la draisine | rejoindre la remise et pomper à deux |
| 364, 366 | 4 radis, 1 truite | la guerre de la soupe | cultiver, pêcher une truite |
| 371, 385 | `nightThenMorning` | la guerre de la soupe | dormir |
| 374, 378 | horloge à 21 h 35, 22 h 32 | le guet, la main dans le sel | veiller jusqu'à 22 h 30 |
| 392, 394 | 1 soupe de légumes chacun | le concours | cuisiner deux soupes (légumes achetés ou cultivés) |
| 397, 398 | horloge à 11 h 40, `both('pl')` | la soupe à quatre mains | être sur la place entre 11 h et 15 h |
| 414 | 2 goujons | la Baronne | pêcher |
| 419, 422, 423 | horloge à 18 h 05, 19 h 10, `both('peche-fosse')` | l'affût | veiller à la fosse entre 19 h et 21 h |
| 432 | `rodInHand` (canne donnée, corps posé) | la Baronne mord | avoir sa canne et se placer |
| 471-493 | horloge, faits `baronne.affut`, `baronne.sortie`, `baronne.legende`, `baronne.decision` écrits | décision de la Baronne | jouer les étapes d'avant |
| 507 | 4 mûres | le fantôme du moulin | mûres: été ou automne seulement |
| 512, 523 | horloge à 23 h 05 | les deux guets du moulin | veiller jusqu'à 23 h |
| 513, 517, 524 | `both('guet-moulin')`, `moveTo` gr6 | les guets | y marcher de nuit |
| 516, 530 | `nightThenMorning` | entre les guets | dormir |
| 539 | horloge à 5 h 05 | fin du fantôme | veiller |
| 549 | 3 pierres | la fanfare | ramasser |
| 551, 559 | horloge à 10 h | la fanfare | attendre |
| 552, 560, 572 | `both` peche-fosse, gr5, quai | trombone, répétition, concert | y être à deux aux heures dites |
| 555 | 2 vieilles pièces | la fanfare | fouiller |
| 563 | `nightThenMorning` | la fanfare | dormir |
| 586, 587 | horloge à 22 h 10, `both('pv')` | la robe et la cloche: le guet | veiller sur le parvis entre 22 h et 1 h |
| 593, 594 | `nightThenMorning`, `both('clocher-vue')` | la robe dans le clocher | monter au clocher |
| 602 | 4 bûches | la coulée | couper |
| 604, 605 | horloge à 10 h, `both('mado-enclume')` | la coulée | être à la forge entre 8 h et 19 h |

### Tests de blocages et de manques

| Fichier, ligne | Triche | À quoi elle sert | Remarque |
|---|---|---|---|
| `blocages-aubrune.test.ts` 50 | `aubrune(passed, step)`: étapes tenues pour franchies | placer la partie juste avant l'étape étudiée | légitime pour un test ciblé, mais ne prouve pas que l'on y arrive |
| 206, 232-234, 260-262, 276, 287-290, 401 | faits `acte1.outils`, `acte1.besaces`, `acte1.abattre`, dialogues tenus pour entendus | rejouer un don manqué | idem |
| 187, 207, 246, 341, 355, 402 | `fillPockets` | poches pleines au moment d'un don | cas réel, bien couvert |
| `manques-histoire.test.ts` 93, 104 | horloge à 11 h 59, 12 h | heures d'ouverture | attendre |
| 183, 194, 209 | bourse mise à 200, 300, 1000 | prix et refus d'achat | légitime (test de règle) |
| 222, 389 | `giveItem` pomme, lettre factice | règles de don | légitime (test de règle) |

Lecture d'ensemble: aucun de ces tests ne fait gagner un objet par le geste qui le produit, ne
marche d'un lieu à l'autre, ni ne laisse passer une nuit par le lit. Les quantités, les saisons, les
heures d'ouverture, la place en poche et l'argent n'y sont donc jamais éprouvés.

## 2. Le robot: ce qu'il joue, et comment

Une partie neuve, deux joueurs, jour 1 au printemps, une seule simulation (celle de l'hôte), sans
rendu ni Playwright. Le robot lit chaque étape comme au carnet (objectif, repère suivi), puis agit par
les entrées d'un joueur: se déplacer (chemin calculé sur la grille), viser, touche d'action, tenir un
outil, choisir une réplique, ouvrir une boutique, acheter, vendre, donner de la main à la main, poser
au sol, verser et retirer au coffre commun, dormir au lit, manger, se laver.

Règle des blocages, telle que demandée: quand une étape résiste, le robot note la cause (journal et
`bilan.json`), puis se donne le strict nécessaire (l'argent manquant au centime, l'objet manquant, en
dernier recours l'étape), marqué `TRICHE` et compté. Le test échoue si un blocage n'est pas dans
`tests/longues/blocages-connus.ts`, où chaque entrée porte sa cause vérifiée et sa correction.

Fidélité, à lire avant les chiffres:

- Les mini-jeux (cuisine, combat de pêche) sont joués par les robots du jeu lui-même (`botAct`,
  `createAngler`): leur difficulté n'est pas éprouvée.
- Les panneaux (ardoise de chantier, boutique, coffre, carnet) sont ouverts par un vrai appui, puis
  leurs boutons sont envoyés comme intentions: l'ergonomie des panneaux n'est pas éprouvée.
- Le robot connaît la carte (il ne cherche pas son chemin) et choisit la bonne réplique en lisant
  les données. Il ne se perd jamais: la clarté des objectifs est jugée à part, section 5.
- Il n'arrose pas le potager, n'achète pas de plus grand sac et ne pose pas de coffre (mode déco).

## 3. Résultat de la dernière passe (2026-12-04)

Commandes: `pnpm instantanes` (histoire seule: code 0, 437 s) puis `pnpm test:longues` (passe
entière: 9 tests verts, 1 046 s, 872 534 pas de simulation). À robot inchangé, l'histoire se
rejoue à l'identique d'une passe à l'autre (mêmes jours, mêmes heures, mêmes sommes).

**161 étapes franchies, dont 159 sans aucune triche. 6 triches, pour 2 blocages, tous deux connus.**

| Suite | Étapes | Sans triche | Finie le | Triches | Temps réel |
|---|---|---|---|---|---|
| Prologue `terminus` | 5 | 5 | jour 2, 6 h 02 | 0 | 1 s |
| Acte 1 `le-train-de-5h12` | 19 | 19 | jour 4, 6 h 11 | 0 | 79 s |
| Acte 2 `la-minute-d-ecart` | 31 | 31 | jour 7, 9 h 24 | 0 | 181 s |
| Acte 3 `ceux-qui-partent` (Veillée et départ compris) | 38 | 37 | jour 9, 5 h 17 | 5 (argent, B1) | 205 s |
| `les-lettres-en-retard` | 17 | 16 | jour 10, 10 h 26 | 1 (4 mûres, B2) | 26 s |
| `la-guerre-de-la-soupe` | 13 | 13 | jour 14, 11 h 15 | 0 | 222 s |
| `la-baronne` | 7 | 7 | jour 14, 20 h 03 | 0 | 35 s |
| `le-fantome-du-moulin` | 11 | 11 | jour 17, 6 h 35 | 0 | 161 s |
| `la-fanfare-de-la-halte` | 10 | 10 | jour 18, 8 h 20 | 0 | 55 s |
| `la-robe-et-la-cloche` | 10 | 10 | jour 19, 8 h 15 | 0 | 78 s |

Les étapes d'une suite secondaire se franchissent parfois pendant une autre (elles s'ouvrent en
parallèle): la date est celle de la dernière étape.

Blocages rencontrés: `ceux-qui-partent.repas` (jour 8, 15 h 11) et `les-lettres-en-retard.interets`
(jour 10, 9 h 17). Blocages connus non rencontrés dans cette passe, parce qu'ils dépendent du jour
où l'on aborde l'étape (voir 4.2): `la-guerre-de-la-soupe.radis` (rencontré dans la passe précédente
du même jour), `le-fantome-du-moulin.mures` (même cause que B2, déduit des données: la suite est
tombée en été dans les deux dernières passes) et `quotidien.argent` (rencontré dans la passe
précédente, jour 27).

## 4. Blocages, dans l'ordre du jeu

Gravités: **bloquant** (l'histoire ou la suite s'arrête pour un joueur), **gênant** (on passe, mais
mal ou par hasard), **texte trompeur** (section 5).

### 4.1 Histoire principale

Prologue, acte 1 et acte 2: aucun blocage, aucune triche (55 étapes).

**B1. `ceux-qui-partent.repas` (acte 3, jour 8): le mur d'argent de la cuisine. Bloquant.**

- Constat: l'étape demande un pot-au-feu cuisiné à la maison. Il faut d'abord restaurer la cuisine.
  Le duo arrive là au jour 8 avec 2 450 c (bourses et coffre). Le robot s'est donné 13 680 c en cinq
  fois (12 550 c pour le devis, puis 320, 180, 350 et 280 c pour les ingrédients). Tout le reste
  (porter planches et pierres, payer, travailler à deux, acheter, cuisiner à deux, porter le plat)
  est joué par les gestes.
- Pourquoi: `donnees/lieux/aubrune/logements/maison-du-garde.json`, pièce `cuisine`,
  `stages[0].cost = 15000`. S'y ajoutent 4 planches à 160 c (`commerces/menuiserie-cornu.json`),
  4 pierres, puis 1 130 c d'ingrédients (carotte 160 x 2, poireau 180, pomme de terre 140 x 2 à la
  cour des Delmas; bœuf 350 à l'épicerie). L'histoire ne donne nulle part cette somme: le duo part
  avec 4 000 c et n'a jamais plus de 4 120 c avant ce jour.
- Ce que vit un joueur: l'histoire s'arrête net. Il lui faut gagner environ 14 000 c. Les tas de
  bois en libre accès donnent 4 bûches chacun par jour, rachetées 140 c pièce par Basile (plafond de
  3 500 c par jour, `dailyBuyCap`); le café rachète le poisson (plafond 8 500 c). Soit plusieurs
  jours de collecte sans histoire, sans qu'aucun texte ne l'annonce.
- Comment corriger (au choix): baisser `stages[0].cost` de la cuisine vers 2 000 à 3 000 c (ce que
  le duo a ce jour-là); ou faire payer une part par l'histoire (effet `give_money` en fin d'acte 2,
  `quetes/la-minute-d-ecart.json`); ou annoncer le prix dès l'acte 2
  (`dialogues/basile-devis-cuisine.json` plus tôt) pour que le duo épargne. Dans tous les cas,
  l'objectif de l'étape (`quetes/ceux-qui-partent.json`, étape `repas`) doit dire le prix.

**G1. Les étals sans comptoir (Basile, Margot) ne s'ouvrent qu'après toutes les répliques en
attente. Gênant.**

- Constat: au jour 8, pour acheter 4 planches, le robot parle 7 fois de suite à Basile avant que
  l'étal soit proposé (4 souvenirs, le devis de la chambre, le devis de la cuisine, puis la
  boutique). Chez Margot: 6 conversations, puis 2, puis 5 le même après-midi. Le devis de la
  cuisine lui-même, que l'étape attend, n'arrive qu'à la 6e conversation.
- Pourquoi: ces commerces n'ont pas de comptoir; l'offre « voir le commerce » est une page de
  dialogue de priorité 10 (`src/simulation/dialogues/commerce.ts`, `shopOffered`, `pendingPriority`),
  donc servie après tout dialogue en attente (souvenirs, cadeaux, devis). Un cadeau en attente qui
  ne tient pas en poche (`don-sans-place`) bloque l'étal tant que la poche est pleine.
- Comment corriger: proposer « voir le commerce » comme choix dès la première page de toute
  conversation avec un commerçant sans comptoir (code: `commerce.ts`), ou donner un comptoir à ces
  deux étals (carte), ou faire passer le dialogue attendu par l'étape en cours avant les souvenirs.

**G2. Après le devis, le duo est à 0 c. Gênant.**

- Constat: relevé `veillee` (jour 8, 19 h 53): 0 c et 0 c, faim 35 et 44. Le duo ne mange plus qu'en
  vendant du bois (jour 9, 9 h 12: 9 bûches, 1 260 c chez Basile).
- Pourquoi: `housing_pay` prend le coffre puis toute la bourse du payeur
  (`src/simulation/logement/index.ts`, lignes 164 à 169); rien ne met en garde avant de payer. À
  faim 0, le jeu refuse tout geste sauf manger (`src/simulation/besoins/blocage.ts`, refus
  `exhausted-hunger`): observé dans une passe précédente des suites, un joueur à faim 0 ne pouvait
  plus se laver à la pompe.
- Comment corriger: avec B1 corrigé le cas disparaît. Sinon, un mot de Basile avant de payer
  (« il vous restera tant »), et laisser se laver un personnage affamé.

**G3. Hygiène basse: les habitants ne parlent plus que de l'odeur. Gênant.**

- Constat: observé dans la passe précédente du même jour (jour 4, 18 h 19, étape
  `la-minute-d-ecart.oeuf`): Honorine répond trois fois `honorine-hygiene#odeur` au lieu de
  `honorine-oeuf`; il faut se laver et revenir. Dans la dernière passe l'hygiène relevée en fin
  d'acte va de 20 à 59, alors que le robot se lave dès qu'elle passe sous 25.
- Pourquoi: sous 21 d'hygiène, le dialogue `<habitant>-hygiene` (priorité 90) passe devant ceux des
  quêtes (55 à 60). L'objectif de l'étape ne dit rien de la toilette.
- Comment corriger: laisser le dialogue de quête passer devant (priorité), ou garder la remarque sur
  l'odeur en première ligne puis enchaîner sur la quête.

**G4. Le don d'une étape attend une case libre, et les poches sont petites. Gênant.**

- Constat: une étape dont toutes les conditions sont remplies ne passe pas tant que son cadeau ne
  tient pas en poche; le joueur lit « Poches pleines : fais de la place ». Avec la besace (5 cases
  de barre, 4 de sac), 5 cases sont prises en permanence dès l'acte 3 (canne, hache, bêche, appareil
  photo, billet poinçonné). Dans l'histoire le robot a dû passer un objet à sa moitié une fois
  (jour 8, 12 h 50); dans les suites, sans cesse (section 4.2).
- Pourquoi: `src/simulation/quetes/moteur.ts` (`stepGiftRefusal`). Les souvenirs donnés par
  l'histoire et les suites (pendule, bouture de rosier, livre de cuisine, bille d'agate, ammonite)
  ne se vendent nulle part; le coffre de la maison (2 en réserve du logement) demande le mode déco,
  que l'histoire n'enseigne pas; le sac de toile (6 cases) coûte 3 500 c à la mercerie.
- Comment corriger: poser un coffre dans la salle restaurée dès l'acte 1 (donnée du logement) et le
  dire dans une étape; ou ranger d'office les souvenirs dans une page du carnet (objets sans case).

### 4.2 Suites secondaires

**B2. `les-lettres-en-retard.interets` (jour 10): des mûres au printemps. Bloquant jusqu'à l'été.**

- Constat: Honorine veut « quatre poignées de mûres, cueillies aux ronces de la tranchée ». Les
  trois ronces de la tranchée ne donnent rien. Le robot s'est donné 4 mûres (1 triche).
- Pourquoi: `donnees/commun/ressources/ronces.json`, `loot[0].seasons = ["summer", "autumn"]`.
  Aucun commerce ne vend de mûres (café, épicerie, fournil et cour des Delmas en achètent). La suite
  s'ouvre au jour 8 ou 9, au printemps, qui dure jusqu'au jour 14 (`seasonDays 14`).
- Ce que vit un joueur: la suite reste ouverte au carnet 5 jours sans pouvoir avancer, sans un mot.
- Comment corriger: ajouter `"spring"` aux saisons du butin de `ronces.json` (ou une ronce précoce
  dans la tranchée), ou mettre des mûres en vente, ou demander un fruit de saison. À défaut,
  l'objectif (`quetes/les-lettres-en-retard.json`, étape `interets`) doit dire « en été ».

**B3. `le-fantome-du-moulin.mures`: même cause. Bloquant si la suite est jouée avant le jour 15.**

- Constat: 4 mûres pour Léon. Dans la dernière passe l'étape tombe au jour 15 (premier jour d'été) et
  passe par la cueillette, sans triche. Jouée au printemps, elle bloquerait comme B2 (même objet,
  mêmes ronces: déduit des données, non observé dans les deux dernières passes).
- Correction: celle de B2.

**G5. `la-guerre-de-la-soupe.radis`: le radis hors saison. Gênant, bloquant en été.**

- Constat: 4 radis « du potager » pour Odette. Dans la dernière passe: semis au jour 10, 2 radis en
  main au jour 11 (jour de pluie), le compte au jour 13: sans triche, de justesse. Dans la passe
  précédente, étape abordée au jour 12: les semis n'ont pas mûri avant l'été, 7 jours d'attente sans
  résultat, puis 2 radis donnés par triche.
- Pourquoi: `donnees/commun/cultures/radis.json`, `seasons = ["spring", "autumn"]`, `stages [2, 2]`
  (4 jours sans arrosage, 2 jours arrosé: `src/simulation/outils/reglages.ts`, `growth dry 1,
  watered 2`). En été la pousse s'arrête (`src/simulation/cultures/pousse.ts`) et le semis est refusé
  (`wrong-season`, `potager.ts`). Aucun commerce ne vend de radis. La suite s'ouvre au jour 8: il
  reste 6 jours de printemps.
- Comment corriger: mettre le radis en vente (épicerie ou cour des Delmas), ou l'autoriser en été,
  ou faire demander à Odette un légume de la saison en cours. À défaut, le dire dans l'objectif.

**G6. `la-guerre-de-la-soupe.truite`: rare et liée au temps. Gênant.**

- Constat: jour 10, de 12 h à 22 h 42, dix vagues d'ombres à l'aval sans une truite (temps couvert:
  goujons et vairons). Truite prise le lendemain à 11 h 51. Par beau temps, aucune chance.
- Pourquoi: la truite demande pluie, temps couvert ou brume, et sa rareté `rare` pèse 0,15
  (`rarityWeight`): environ 17 % par vague de 30 minutes au coin `aval`, 0 par temps clair.
  L'objectif dit seulement « pêchée à l'aval, là où la berge tourne ».
- Comment corriger: dire le temps qu'il faut dans l'objectif ou par Colette, ou garantir une truite
  à l'aval tant que l'étape est ouverte.

**G7. Poches pleines dans les suites (suite de G4). Gênant.**

- Constat: la passe précédente, avant que le robot sache poser au sol, a buté quatre fois sur des
  poches pleines: `le-fantome-du-moulin.parrain` (Achille répète `achille-canne-fine#don-sans-place`
  et ne passe jamais à `achille-apprenti`), `la-fanfare-de-la-halte.concert` et
  `la-robe-et-la-cloche.coulee` (conditions remplies, étape en attente de place), et l'achat de
  nourriture refusé (`pockets-full`) jusqu'à faim 0. Dans la dernière passe le robot pose au sol
  ce qui ne se vend pas: 5 fois (2 billets poinçonnés, la bouture de rosier, 3 farines).
- Pourquoi: voir G4. Le cornet et la clarinette, objets d'histoire, ne se posent pas (refus
  `story-item`, `src/simulation/sac/index.ts`) et ne se vendent pas: ils occupent une case de plus.
- Comment corriger: celle de G4 (un coffre posé d'office, ou les souvenirs hors des cases).

**N1. Sortie de la forge bloquée deux fois. Cause non établie, à regarder en jeu.**

- Constat: après avoir parlé à Mado dans la forge, le robot n'arrive pas à ressortir par la porte
  d'intérieur `forge-porte` (arrêté à 0,2 m du seuil, en (88,5; 214,2)), au jour 4 à 9 h 53
  (`la-minute-d-ecart.hache-forgee`) et au jour 17 à 9 h 32 (`la-fanfare-de-la-halte.caisse`). Il
  ressort environ 2 heures de jeu plus tard et l'étape passe sans triche.
- Pourquoi: non établi. La forge est ouverte à ces heures (7 h à 20 h). Piste: un personnage
  (l'autre joueur ou un habitant) dans l'embrasure d'une porte large d'une case. Peut tenir au
  robot seul: à vérifier à deux joueurs dans la forge avant de corriger quoi que ce soit.

**N2. `la-baronne.affut`: premier lancer refusé (`too-far`). Outillage.**

- Le robot était mal placé sur la berge de la fosse; le second lancer passe 7 minutes plus tard.
  Rien à corriger dans le jeu.

## 5. Objectifs qui ne disent pas clairement quoi faire, ni où

Textes trompeurs (le texte dit une chose, le jeu en fait une autre):

| Étape | Le texte dit | Ce qui se passe | Correction proposée |
|---|---|---|---|
| `la-minute-d-ecart.veille-du-train` | « Le train est annoncé pour demain: une bonne nuit, puis une toilette au réveil » | conditions: sommeil 80 et hygiène 55. Remplies le matin même (jour 7, 9 h 00): l'étape passe sans nuit, et le train arrive à 9 h 15 | ajouter une condition de jour (le lendemain), ou écrire « repose-toi et lave-toi avant le train » |
| `ceux-qui-partent.pose-longue` | « Veille jusqu'à 5 h 12, à la barrière, avec Lucie » | la scène `la-pose-longue` n'a aucune condition de lieu (`trigger.at 312`, tolérance d'une heure): le robot dormait dans son lit, la scène s'est jouée à son réveil (jour 8, 6 h 00) | ajouter `reach` à la barrière pour les deux, comme pour `en-voiture` |
| `ceux-qui-partent.veillee` | « une personne à la barrière, l'autre à la lanterne. Ne dormez pas trop loin. » | même cause: scène `l-autorail-creme` jouée au réveil, au lit (jour 9, 6 h 00) | ajouter les deux `reach` (barrière, lanterne) au déclencheur |
| `la-guerre-de-la-soupe.guet` | « une personne sous la tonnelle d'Odette, l'autre à la terrasse du café. Et parlez-vous. » | la scène `la-main-dans-le-sel` (22 h 30) ne vérifie aucune position | ajouter les deux `reach` |
| `ceux-qui-partent.depart` | « cartes de ligne en poche » | le déclencheur de `en-voiture` ne regarde que l'heure et le quai (rayon 8 m), pas les cartes | ajouter la condition d'objet, ou retirer la mention |
| `le-train-de-5h12.abattre` | « abats les deux chênes de la lisière et porte six bûches à Basile » | seule condition: 6 bûches livrées. Le robot les a prises aux tas de bois (4 bûches par tas); les deux chênes sont intacts dans l'instantané `acte-1-maison`: la leçon de hache se saute | condition sur les chênes (fait retenu à l'abattage), ou tas de bois vides avant cette étape |
| `honorine-don-pot-au-feu` (dialogue) | Honorine dit donner la recette | le dialogue n'a pas d'effet `give_recipe`; la recette vient de `colette-repas#recette` | ajouter l'effet, ou corriger la réplique |

Objectifs incomplets (le quoi ou le où manque):

| Étape | Ce qui manque | Correction proposée |
|---|---|---|
| `ceux-qui-partent.repas` | le prix (15 000 c de devis), les matériaux (4 planches, 4 pierres), et que la recette se demande à Colette | découper en trois étapes: devis, chantier, repas |
| `la-guerre-de-la-soupe.truite` | la truite ne vient que par temps de pluie, couvert ou brumeux, et elle est rare | le dire (« par temps gris »), ou la rendre possible par beau temps |
| `la-guerre-de-la-soupe.radis`, `la-minute-d-ecart.commande-jardin` | le radis met 4 jours sans arrosage (2 arrosé) et ne pousse qu'au printemps et en automne | le dire à l'étape `potager` de l'acte 1 (« arrose chaque jour ») |
| `les-lettres-en-retard.interets`, `le-fantome-du-moulin.mures` | les mûres ne viennent qu'en été et en automne | voir B2 |
| `le-train-de-5h12.abattre`, `ceux-qui-partent.coupe` | le repère mène à la lisière ou à la coupe, la condition est une livraison à Basile: une fois le bois en main, le repère ne ramène pas chez Basile | repère en deux temps, ou repère sur Basile quand le sac contient le compte |
| `terminus.manger` | aucun repère (le texte suffit: touche C) | sans objet, signalé pour mémoire |

Attente sans rien à faire (rythme): `la-minute-d-ecart.commande-jardin` demande 6 radis; semés au
jour 3 sans arrosage, ils mûrissent au jour 7. Du jour 5 (10 h 20) au jour 7 (9 h), l'histoire
n'avance plus et aucune autre étape principale n'est ouverte.

## 6. Jours, argent, nourriture

Jour de jeu à chaque fin d'acte, argent (centimes) et besoins (sur 100) des deux joueurs, tels que
relevés par le robot (`releves.json`, sacs compris):

| Moment | Jour, heure | Argent j0 + j1 | Faim | Sommeil | Hygiène |
|---|---|---|---|---|---|
| Départ (dans le train) | jour 1, 21 h 30 | 2 000 + 2 000 | 70 / 70 | 70 / 70 | 70 / 70 |
| Arrivée à Aubrune | jour 2, 8 h 04 | 2 000 + 2 000 | 83 / 83 | 85 / 85 | 59 / 59 |
| Salle restaurée | jour 3, 7 h 38 | 2 000 + 1 640 | 91 / 80 | 95 / 95 | 33 / 33 |
| **Fin de l'acte 1** | **jour 4, 6 h 13** | 2 480 + 1 640 | 39 / 57 | 99 / 100 | 34 / 37 |
| **Fin de l'acte 2** | **jour 7, 9 h 26** | 3 250 + 560 | 40 / 48 | 97 / 99 | 59 / 59 |
| Veille de la Veillée | jour 8, 19 h 53 | 0 + 0 | 35 / 44 | 54 / 60 | 48 / 48 |
| **Fin de l'acte 3, départ** | **jour 9, 5 h 20** | 70 + 80 | 45 / 34 | 22 / 22 | 34 / 20 |
| Fête des barrières fleuries, samedi | jour 13, 8 h 31 | 1 240 + 920 | 40 / 35 | 100 / 100 | 32 / 33 |
| Fin des six suites | jour 19, 8 h 21 | 1 740 + 800 | 30 / 36 | 92 / 94 | 30 / 31 |

Lecture:

- **Rythme**: l'histoire entière tient en 8 jours de jeu pour un duo qui ne flâne pas (acte 1 en
  2 jours, acte 2 en 3, acte 3 en 2). L'acte 3 a 38 étapes jouées en moins de 2 jours.
- **L'argent tient jusqu'au devis de la cuisine, pas après.** Le duo part avec 4 000 c, en a 4 120
  à la fin de l'acte 1, 3 810 à la fin de l'acte 2 et 2 450 devant le devis (jour 8), sans avoir
  jamais travaillé pour de l'argent hors des ventes demandées par l'histoire. Le devis demande
  15 000 c: voir B1. Avec la triche, le duo sort du chantier à 0 c.
- **La nourriture tient tant qu'il y a de l'argent.** Sur l'histoire le duo dépense 4 620 c à
  manger (environ 290 c par personne et par jour) et 2 050 c en achats d'étapes, et ne vend que
  1 260 c de bois (jour 9). La faim n'est jamais tombée à 0 dans la dernière passe (au plus bas:
  3 pour un joueur au jour 10, 22 h 43, commerces fermés). Sur la passe entière: 10 080 c de
  nourriture, 2 530 c d'achats, 4 590 c de ventes.
- **L'hygiène est le besoin qui tient le moins**: entre 20 et 37 à chaque fin d'acte hors acte 2,
  tout près du seuil de 21 où les habitants ne parlent plus que de l'odeur (G3).
- **Le sommeil** tombe à 22 après la nuit blanche du départ (veillée du quai puis train de 5 h 12).

## 7. Ce que le robot n'a pas su jouer, ou pas comme un joueur

- Mini-jeux de cuisine et combat de pêche: joués par les robots internes du jeu, pas par des touches.
- Boutons des panneaux (chantier, boutique, coffre, carnet): intentions envoyées après un vrai appui
  d'ouverture; aucune navigation au clavier ni à la souris dans les panneaux.
- Arrosage du potager, mode déco (poser un coffre, ranger), achat d'un plus grand sac, tableau des
  commandes du samedi, activités des fêtes: non joués. Le robot vit ces jours-là et en garde un
  instantané, sans y participer.
- Départ: l'histoire finit par la scène `en-voiture` et la fin « À suivre »; le duo reste à Aubrune
  (instantané `apres-histoire`: lieu `aubrune`, fait `aubrune.depart.fait` vrai). Hautefonte n'est
  pas jouée.
- Une seule simulation: pas d'hôte et d'invité, pas de réseau, pas de rendu, pas de son.
- Durée: l'histoire seule tourne en 7 à 8 minutes; la passe entière (six suites comprises) en
  17 à 18 minutes. C'est plus que « quelques minutes »: `pnpm instantanes` (histoire seule) est la
  commande courte, `pnpm test:longues` la passe complète, à la demande.

## 8. Instantanés

`pnpm instantanes` (histoire seule) ou `pnpm instantanes --tout` (suites comprises) écrit des
sauvegardes au format du jeu dans `games/la-petite-ligne-2/.atelier/instantanes/` (ignoré par git),
avec `index.json` (nom, jour, heure, saison, étapes franchies, argent, triches, blocages contournés).
Le dossier est vidé au début de chaque passe. `tests/instantanes.test.ts` (suite rapide) prouve
qu'un instantané se recharge par le chargement normal d'une sauvegarde; sans dossier, il se saute.

Dernière passe entière (16 instantanés):

| Nom | Jour, heure | Saison | Étapes | Argent | Triches |
|---|---|---|---|---|---|
| `jour-1-arrivee` | jour 2, 8 h 04 | printemps | 6 | 2 000 + 2 000 | 0 |
| `acte-1-maison` (salle restaurée) | jour 3, 7 h 38 | printemps | 17 | 2 000 + 1 640 | 0 |
| `acte-1-fin` | jour 4, 6 h 13 | printemps | 24 | 2 480 + 1 640 | 0 |
| `acte-2-debut` | jour 4, 6 h 16 | printemps | 25 | 2 480 + 1 640 | 0 |
| `acte-2-fin` | jour 7, 9 h 26 | printemps | 55 | 3 250 + 560 | 0 |
| `acte-3-debut` | jour 7, 9 h 34 | printemps | 56 | 3 250 + 560 | 0 |
| `veillee` | jour 8, 19 h 53 | printemps | 90 | 0 + 0 | 5 |
| `apres-histoire` | jour 9, 5 h 20 | printemps | 95 | 70 + 80 | 5 |
| `suite-les-lettres-en-retard` | jour 10, 10 h 28 | printemps | 115 | 1 470 + 1 280 | 6 |
| `fete-des-barrieres-fleuries` | jour 13, 8 h 31 | printemps | 116 | 1 240 + 920 | 6 |
| `samedi-de-commande` | jour 13, 8 h 31 | printemps | 116 | 1 240 + 920 | 6 |
| `suite-la-guerre-de-la-soupe` | jour 14, 11 h 17 | printemps | 127 | 1 370 + 1 000 | 6 |
| `suite-la-baronne` | jour 14, 20 h 05 | printemps | 132 | 1 370 + 1 000 | 6 |
| `suite-le-fantome-du-moulin` | jour 17, 7 h 00 | été | 143 | 900 + 40 | 6 |
| `suite-la-fanfare-de-la-halte` | jour 18, 8 h 22 | été | 153 | 2 190 + 1 250 | 6 |
| `suite-la-robe-et-la-cloche` | jour 19, 8 h 21 | été | 161 | 1 740 + 800 | 6 |

`pnpm instantanes` seul produit les 8 premiers (mêmes jours, mêmes sommes).

À savoir: `jour-1-arrivee` est pris au matin du jour 2 (la partie commence dans le train le jour 1
à 21 h 30, on descend à Aubrune à 6 h). `veillee` est pris la veille au soir de la Veillée, les
bourses à zéro (devis payé). Tout instantané pris après le jour 8 porte les triches d'argent de B1:
l'index le dit (`cheats`, `cheatedFor`).

## 9. Reproduire

```text
cd games/la-petite-ligne-2
pnpm instantanes                   histoire seule, 8 instantanés, 7 à 8 minutes
pnpm test:longues                  passe entière (histoire, six suites, fête du samedi 13)
pnpm exec vitest run tests/instantanes.test.ts
```

Sorties: `.atelier/robot/journal.txt` (tout ce que le robot a lu, tenté, raté), `bilan.json`
(étapes, triches, blocages avec leur fiche connue, dépenses), `releves.json` (argent, besoins, sacs
à chaque fin d'acte; objectif lu et repère de chaque étape). Un blocage corrigé dans le jeu se
retire de `blocages-connus.ts`: le bilan liste ceux qui ne se produisent plus (`knownButNotMet`).

## 10. L'épargne de la cuisine et le pot de Rosalie (2026-12-04, décisions du client)

La cuisine revient à 150 € (B1 n'est plus contourné par le prix) et un pot de confiture de mûres
s'achète chez Rosalie (B2 et B3). Le robot gagne l'argent par ses gestes, sans triche:

- `aides-metiers.ts`: `savingsGoal` (la pièce qu'une étape attend, devis ouvert par l'histoire) et
  `workForMoney` (bûches et pierres vendues au mieux payant sous son plafond du jour, poisson quand
  le café est ouvert, repas entre deux tournées; ce que les étapes ouvertes demandent reste en poche).
- `partie.ts`: le duo travaille le reste des journées où une étape attend demain (`Story.idle`),
  paie dès qu'il a la somme, et à l'étape `repas` travaille jusqu'à l'avoir (au plus six jours,
  puis le blocage serait consigné). Le bilan porte `ledger.savings` (annonce, séances, paiement).
- `aides-histoire.ts`: achat à un habitant en conversation (`buyFromDialogues`; un marchand de
  passage absent le matin est attendu jusqu'à 11 h); `aides-robot.ts`: parler à portée de voix
  quand le chemin est barré (foule de fête); attente du train avant de sortir la draisine.

Passe entière du 2026-12-04 (`pnpm instantanes --tout`, 30 minutes): 163 étapes, 162 sans triche,
une triche connue (`la-guerre-de-la-soupe.truite`, temps clair ou orage, `blocages-connus.ts`).
Fins d'acte: jour 4 à 9 h 04, jour 7 à 9 h 22, départ au jour 11 à 5 h 20. Devis annoncé au jour 4
à 9 h 52 (37,60 € au duo), payé au jour 10 à 15 h 19 avec 169,00 € en caisse; 167,20 € gagnés
(bûches 136,20 €, poissons 23,80 €, pierres 7,20 €). Pot de Rosalie acheté le samedi 13 à 11 h 57,
étape d'Honorine franchie sans triche. Détail et leviers: `economie-aubrune.md`, sections 4.2 et 4.3.
