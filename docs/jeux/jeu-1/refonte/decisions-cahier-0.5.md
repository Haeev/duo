# Dossier d'arbitrage pour le cahier 0.5: Hautefonte et Combe-Veilleuse

Auteur: game-designer, 2026-12-05. Pour le manager, qui valide lui-même les chapitres 2 et 3 (demande du client du 2026-12-05: « une fois que tu valides bien le chapitre deux et trois du jeu tu peux direct les commencer; le chapitre deux est une métropole et doit se ressentir comme telle, et le chapitre trois un village fantôme lugubre »). Ce dossier ne tranche rien: il recense chaque écart, recommande, et dit ce qui change dans le cahier. Aucun autre fichier n'est modifié.

## 0. Mode d'emploi

**Sources et abréviations** (chemins depuis `docs/jeux/jeu-1/refonte/` sauf mention):

| Abréviation | Fichier |
|---|---|
| CDC | `cahier-des-charges.md` (v0.4.2) |
| HF/01 à HF/09, HF/rel | `hautefonte/01-vision.md` à `09-ponts-et-questions.md`, `hautefonte/relecture-2026-12-04.md` |
| CV/01 à CV/09, CV/rel | `combe-veilleuse/01-vision.md` à `09-ponts-et-questions.md`, `combe-veilleuse/relecture-2026-12-04.md` |
| R-conc, R-hist, R-equi, R-perf, R-synth | `docs/revues-cgs/2026-12-05/conception.md`, `histoire.md`, `equilibrage.md`, `performance.md`, `synthese.md` |
| ECO, TECH, BIBLE, BUD | `economie-aubrune.md`, `technique.md`, `bible-artistique.md`, `budget-tuiles-2026-12-05.md` |

Les numéros de ligne sont ceux du 2026-12-05 (relus ce jour pour CDC, HF/01, HF/08, HF/09, CV/02, CV/05, CV/08, CV/09 et les revues; ceux de HF/rel et CV/rel datent du 2026-12-04 et sont cités tels que ces notes les donnent).

**Statut de chaque arbitrage**:
- **Manager**: dans la délégation du 2026-12-05, le manager peut trancher.
- **À confirmer**: le manager peut trancher, mais la décision touche une prémisse que le client a validée sur le fond (CDC l.6); une question fermée suffit.
- **À remonter**: engage de l'argent réel (crédits Meshy, Suno) ou change ce qui est déjà publié (La Petite Ligne 0.23.0, Aubrune). Hors délégation.

**Ordre de lecture conseillé**: section 1 (les cinq arbitrages qui conditionnent tout), le tableau de la section 2, puis seulement les fiches dont la recommandation vous surprend.

## 1. Les cinq points qui conditionnent tout

1. **La prémisse « aucun fantôme à Combe-Veilleuse » n'est écrite nulle part, et tout le dossier de Combe la contredit** (A01). La seule décision du client sur les fantômes est D20 (CDC l.810, Q53), bornée à Aubrune et à l'acte 3 (CDC l.18, CA-36 l.752). Le cahier validé dit l'inverse pour le troisième lieu: « les esprits se montrent, la nuit » (CDC l.495), « qui porte la lanterne d'Émile voit les fantômes » (CDC l.609), esprits visibles « réservés au troisième lieu » (CDC l.645). Le dossier écrit compte **quinze esprits** (CV/04 l.3, l.54; CV/01 l.27, l.48; CV/03 l.176; R-conc l.10). La phrase du client relayée ce jour, « village fantôme lugubre », veut dire en français courant « village abandonné »: elle ne tranche pas l'apparition. Si la décision « rumeurs démenties, aucun fantôme » vient du client, environ 60 % du dossier de Combe est à réécrire (04, 05, 07). À confirmer avant toute heure de production sur Combe.
2. **Hautefonte rapporte 2,4 fois moins qu'Aubrune, alors que le cahier promet « plus d'argent »** (A08). Simulation relancée ce jour (`hautefonte/simulation-economie-hautefonte.py`): 26,9 € par jour et par joueur pour le duo médian (HF/08 l.337). Aubrune, modèle réparé le 5 décembre: 124 à 130 € par jour pour le duo, soit 62 à 65 € par joueur (ECO l.140, l.522). HF/08 l.341 compare avec les chiffres de « l'ancien modèle » (CDC l.319 à 322). Conséquence de jeu: la meilleure stratégie serait de produire à Aubrune et de dépenser en ville, et l'épargne d'après la maison (environ 2 800 €, R-equi l.24) paie tous les buts de Hautefonte dès l'arrivée (610 € de sac et d'outils, 600 € de décor: HF/08 l.335 à 339).
3. **« Métropole qui se ressent » n'a encore aucun contrat mesurable** (A03). Le dossier de Hautefonte est riche en mécaniques de ville (horaires, tram, rush) mais le ressenti visuel et sonore d'une grande ville (foule, verticalité, trafic, bruit de fond, nuit éclairée) n'est chiffré nulle part, et c'est précisément ce qui coûte en pixels sur le PC de référence (R-perf l.5, l.11 et suivantes).
4. **La règle « à deux obligatoire » n'est pas tranchée** (A04, C6 ouverte, CDC l.821): Aubrune en a 1 ou 2, Hautefonte 1 (HF/09 l.103, l.126), Combe 19 étapes ⚑ sur 35 plus toutes les scènes de nuit avec un esprit (CV/05 l.20, section 10; CV/09 l.79). Sans règle générale, chaque lieu invente la sienne.
5. **Le voyage entre trois lieux a quatre règles différentes** (A05): 2 h de jour (CDC l.128 à 130), autorail « sans durée » mais qui « arrive à 6 h 30 » (HF/09 l.28, CV/05 l.69), retour de Combe « au 5 h 12 suivant » (HF/09 l.39) contre « 2 h de trajet » (CV/08 l.96), et voyage « instantané » après la fin (CV/05 l.395). Un tableau unique règle tout (section 4).

## 2. Tableau de tous les arbitrages

| Id | Sujet | Recommandation en une ligne | Statut |
|---|---|---|---|
| A01 | Fantômes à Combe | confirmer la source; si confirmé, « aucun fantôme »: les veilleurs de nuit sont des vivants, Veilleuse et Cornet gardés | **À confirmer** |
| A02 | Combe « lugubre » | lugubre par l'abandon (brume, vide, silence), jamais par la peur; il recule à mesure que le village se rallume | Manager |
| A03 | Ressenti de métropole | contrat de huit signaux mesurables en 6.5, chiffres calés après le F9 | Manager |
| A04 | Règle à deux (C6) | règle générale « étapes ⚑ » avec « Plus tard », plafonds par lieu | Manager |
| A05 | Liaisons entre lieux | tableau 4.1 bis unique (section 4) | Manager |
| A06 | Commande hebdomadaire (Q8) | un équivalent par lieu: Aubrune samedi, Hautefonte lundi, Combe aucun jusqu'à la Grande Veillée | Manager, sauf l'Omnibus: **à remonter** |
| A07 | Arbitrage entre lieux | rachat hors du lieu d'origine plafonné à 1,5 fois le meilleur rachat d'origine | Manager |
| A08 | Revenus et puits de Hautefonte | Hautefonte paie 1,2 à 1,5 fois Aubrune par minute, et ses puits absorbent l'épargne | Manager |
| A09 | Réparation, outils fins, secours | une règle de réparation et un secours de faim nommés par lieu | Manager |
| A10 | Formule de cumul des bonus | formule multiplicative, plafond 1,75 sur une fenêtre, savon en exception écrite | Manager (CA-11 publié: texte seulement) |
| A11 | Habitants par lieu | 20 habitants complets par lieu (C3 tenu) plus des « figures » à gabarit court | Manager |
| A12 | Suites secondaires par lieu | 6 par lieu (plage 6 à 8); V1 de chaque lieu: 3 puis 3 | Manager |
| A13 | Bureau 512 | oui, pièce de mémoire décorable, exception écrite à 4.2 | Manager |
| A14 | Fêtes | règle générale en 4.7: un jour fixe par lieu, jamais deux lieux le même jour | Manager |
| A15 | Fiche d'ouverture d'un lieu | porte de passage obligatoire avant toute production (section 6) | Manager |
| A16 | Critères par lieu | blocs CA-H et CA-C (section 7) | Manager |
| A17 | Durées (Q9) | 15 h visées, histoire et suites mesurées au prototype | Manager |
| A18 | Émile vivant (Q3) | oui | Manager |
| A19 | Noms des lieux (Q5) | garder; vérification faite (R-conc l.68), contrôle de marque à faire | Manager |
| A20 | Bandeau qui suit le canal (E17) | oui, ligne ajoutée en 2.2 | Manager |
| A21 | Aides réglables partagées (E18) | oui, « le cran le plus généreux des deux » en 2.4 | Manager |
| A22 | Raccords dans Aubrune | annexe unique, conditionnés, après la Bêta d'Aubrune | **À remonter** (publié) |
| A23 | Budget de rendu de Hautefonte | un lieu, une grille de 512 m (ADR 0022); corriger 4.12, 10, J4 | Manager |
| A24 | Mécaniques de Hautefonte et Tournée | ordre Rapprochements, correspondances, Midi pile, Vitrine; Tournée repensée hors V1 | Manager |
| A25 | Retardataires de Combe | quatre arcs de trois, hors V1 | Manager |
| A26 | Invités de la Grande Veillée | 8 invités en V1, 17 si le F9 le permet | Manager |
| A27 | Décisions d'écriture déjà appliquées | valider en bloc la liste de la fiche | Manager |
| A28 | Retour de nuit à Hautefonte et sommeil hors du logement | lit sur place sans pénalité, écrit en 4.3 | Manager |
| A29 | Saut de voyage et horloge unique | sauter raccourcit la scène, l'heure d'arrivée ne change pas | Manager |
| A30 | Huitième collection (E13) | la fondre dans les photos de Combe | Manager |
| A31 | Originalité de Combe | relecture d'originalité avant prototype, signature Veilleuse et Cornet | Manager |
| A32 | Budget de crédits Meshy et Suno pour deux lieux | chiffrer par lieu avant le jalon Alpha | **À remonter** (argent réel) |

## 3. Fiches d'arbitrage

Chaque fiche: énoncé, options, recommandation (plaisir à deux, puis coût, puis cohérence avec Aubrune), sections du cahier à changer, statut.

### A01. Fantômes à Combe-Veilleuse (prioritaire)

- **Énoncé**: le brief du manager pose « fantômes = rumeurs démenties, aucun fantôme n'apparaît » à Combe, alors que le cahier validé et tout le dossier reposent sur quinze esprits visibles la nuit.
- **Preuves de la contradiction**: D20 ne vise qu'Aubrune (CDC l.810; historique l.876: « aucun fantôme n'apparaît avant la fin de l'acte 3 »). Le cahier pose des esprits à Combe: l.19 (« village abandonné et hanté »), l.495 (« les esprits se montrent, la nuit »), l.609 (la lanterne « voit les fantômes »), l.645 (esprits visibles réservés au troisième lieu), l.801 (D11, « ambiance sombre réservée au village hanté »), l.835 (motif du train des défunts). Le dossier: « Quinze esprits, neuf vivants » (CV/04 l.3), section « Les quinze esprits » (CV/04 l.54), silhouettes vert d'eau la nuit (CV/01 l.27), « quinze esprits et neuf vivants » (CV/01 l.48), quai « pour 15 esprits » (CV/03 l.176), Veilleuse et Cornet pour percevoir les esprits (CV/09 l.65, l.79, l.80), exception E8 « les esprits ne refusent pas » (CV/09 l.71). R-hist l.61 proposait même d'inverser le motif à Combe (« la rumeur est vraie »).
- **Options**:
  1. **Esprits visibles** (dossier actuel): aucune réécriture; contredit la décision rapportée par le brief.
  2. **Aucun fantôme, jusqu'au bout**: « Ceux qui attendent » sont des vivants. Proposition de réécriture: les anciens du village, partis à Pied-de-Combe en 1987 (CV/09 l.69, E6), remontent en cachette chaque nuit entretenir leurs maisons, allumer leurs fenêtres et attendre le 5 h 12 que la Compagnie leur a retiré; de jour, le village est vide, et la vallée dit qu'il est hanté. La règle des deux reste (CV/02 l.7, « un garde de nuit se compose de deux gardes »): la Veilleuse, lumière rasante, révèle les traces (buée, poussière, écritures effacées, lueurs lointaines), le Cornet entend à travers les murs et les conduites ce que les veilleurs se chuchotent. Les canaux `parole`, `chuchoté`, `mime` restent (les veilleurs se taisent de peur d'être renvoyés, ils font signe aux fenêtres). L'autorail reste la seule chose inexpliquée de toute la ligne, comme à Hautefonte (HF/01 l.75, HF/09 l.63). Coût: réécrire CV/04 (fiches d'esprits en fiches de veilleurs), CV/05 actes 2 et 5, CV/07 en grande partie; garder CV/02, CV/03, CV/06 en majorité, CV/08. Ordre de grandeur: 1,5 à 2 semaines d'auteur. L'arc général 6.1 change (« ceux qui partent » ne sont plus les morts).
  3. **Rumeurs démenties pendant tout le lieu, une seule apparition au dénouement**: comme Aubrune (rien avant la fin de l'acte 3), un seul moment inexpliqué au départ du 5 h 12 (des visages aux vitres de l'autorail). Coût proche de l'option 2, plus un plan de scène.
- **Recommandation**: **vérifier d'abord la source**. Si le client a bien décidé « aucun fantôme », appliquer l'option 2: elle garde la meilleure mécanique à deux du jeu (voir et entendre, se le dire), donne à toute la ligne une seule règle (un seul inexplicable, l'autorail), et le retournement « le village fantôme n'est fantôme que de jour » est plus fort que des esprits annoncés par le cahier. Proposer l'option 3 au client comme un oui ou non, défaut non. Si la décision n'existe que dans le brief, demander au client une question fermée: « À Combe-Veilleuse, des esprits qu'on voit la nuit (ce qui est écrit), ou aucun fantôme, que des rumeurs ? » avec la recommandation ci-dessus.
- **Cahier**: En bref (l.18, l.19), 1.4, 6.1 (ligne Combe-Veilleuse, l.495), 6.6 (prémisse, logement l.609, étapes 2 et 5, suites), 4.7 (activités de Combe l.364: « enfants fantômes », « revenant »), 4.9 (repeuplement: « à mesure que les fantômes partent »), 7 (l.645), 14.1 (nouvelle décision), 14.2 (signalement l.835), 12 (CA-C01).
- **Statut**: **à confirmer** (prémisse validée sur le fond par le client, CDC l.6).

### A02. Combe « lugubre »

- **Énoncé**: le client veut un village fantôme lugubre; le dossier écrit « hanté mais jamais effrayant » (CV/01 l.97), « la mélancolie est permise, la peur non » (CV/01 l.99), une nuit « jamais noire » (CV/01 l.27), et la bible garde « la technique, pas la noirceur » (BIBLE l.64).
- **Options**: (1) garder le ton doux actuel; (2) lugubre par la peur (sursauts, menaces); (3) lugubre par l'abandon et le silence, sans peur.
- **Recommandation**: **option 3**. Lugubre veut dire triste et désolé, pas effrayant; un couple joue en soirée, la peur casserait la vie tranquille et le pilier « tendre ». Ce qui le rend lugubre à coût modéré: au premier jour, palette délavée (gris-vert, ardoise), brume au sol, volets qui battent, aucune silhouette de jour, silence de fond avec vent, cloche fêlée lointaine, corbeaux, jardins en friche, une seule couleur chaude (l'ambre des lanternes). La règle de progression: **le lugubre est le point de départ, pas l'état final**; chaque quartier apaisé reprend ses couleurs (CV/09 l.97, le quartier en Brume, Éveil, Habité), ce qui fait de la tristesse le moteur du plaisir de la remise en vie. Interdits écrits: aucun sursaut, aucun son ponctuel plus fort que l'ambiance (CA-C04), aucune entité qui fonce vers un joueur, aucune mort montrée. Brume: rendue dans la passe existante, sans volume, budget à fixer par le tech-artist après le F9 (R-perf constat 3: coût par point des lumières de nuit).
- **Cahier**: 6.6 (prémisse, une phrase « lugubre par l'abandon »), 6.7 (intention), 7 (Combe), 8 (direction sonore de Combe), 12 (CA-C04, CA-C05).
- **Statut**: manager.

### A03. Une métropole qui se ressent

- **Énoncé**: le client exige que Hautefonte « se ressente » comme une métropole; le cahier dit « vive et dense » (CDC l.645) et « plus de monde » (CDC l.632) sans chiffre; HF/03 l.202 donne au moins 12 types de passants par quartier, sans densité à l'écran. Caméra orthographique de 6 à 28 m de large (CDC l.448): on ne voit jamais d'horizon, la ville doit se sentir dans le cadre.
- **Options**: (1) laisser au level-designer et au directeur artistique; (2) un contrat de ressenti mesurable dans 6.5.
- **Recommandation**: **option 2**, huit signaux, chacun vérifiable par capture ou par test, chiffres de départ à recaler après le F9:
  1. **Foule**: au zoom par défaut (18 m), de 7 h à 20 h, au moins 8 passants à l'écran sur la place de la Gare et la place des Arcades, jamais deux identiques (CDC l.410); à midi et à 18 h, au moins 14 (heures de pointe). Hors de ces places, au moins 3. Le nombre exact et la façon de les dessiner (personnage modulaire complet ou version allégée au-delà d'une distance) sont une question pour l'architecte et le tech-artist, posée avec un budget en pixels.
  2. **Mouvement permanent**: un tram dans le champ au moins une fois par minute réelle à tout arrêt de la Ceinture en journée; vélos, triporteurs et péniches comme figurants.
  3. **Verticalité**: aucune rue des quartiers Gare et Arcades sans façades de quatre niveaux au moins; le siège à dix étages, la tour de l'Horloge visible de chaque quartier comme repère (HF/01 l.15).
  4. **Bruit de ville**: trois couches d'ambiance par quartier (fond de foule, trafic, signature: haut-parleur, accordéon, sifflet de péniche, HF/01 l.17), qui ne tombent jamais au silence entre 6 h et 23 h. Le moins cher par sensation produite.
  5. **Nuit éclairée**: enseignes et vitrines lumineuses en émission dans leur texture, pas en lampes (le nuanceur de matière plafonne à 6 lampes et 8 fenêtres par point, R-perf constat 3).
  6. **Anonymat**: les passants ne connaissent pas les joueurs; une réplique de foule sur trois ignore le joueur (« Pardon, je suis pressé »), contraire exact d'Aubrune.
  7. **Échelle par le temps**: aller d'un quartier à l'autre à pied prend plus de 3 minutes réelles, d'où le tram (HF/02, correspondances); le plan à l'échelle le montre.
  8. **Une vue d'arrivée**: au premier matin, depuis la voie 9 bis puis depuis le balcon (HF/01 l.33), un plan large qui montre la ville entière (toile de fond peinte ou vue de l'Atelier), le seul moment où l'on voit la ligne d'horizon.
- **Pourquoi**: ce qui fait « grande ville » à l'écran coûte surtout en personnages et en lumières; le chiffrer avant le plan évite de construire une ville qu'on dépeuple ensuite pour tenir 30 images par seconde.
- **Cahier**: 6.5 (bloc « ressenti de métropole »), 4.12 (Hautefonte), 7, 8, 12 (CA-H08, CA-H09).
- **Statut**: manager (budget validé avec l'architecte, via le manager).

### A04. Règle « à deux obligatoire » et dénouements (C6)

- **Énoncé**: 2.1 promet « le train, le repas spécial et les quatre scènes de dénouement » (CDC l.91); C6 recommande « un dénouement par lieu » sans réponse (CDC l.821); CA-31 n'excepte que l'acte 3 et oublie l'étape `depart` (CDC l.749, l.563; R-conc l.38). Hautefonte: seul `conseil` plus `classeur` à deux (HF/09 l.103, l.126). Combe: 19 étapes ⚑ sur 35 (CV/05 section 10) et toute scène de nuit avec un esprit (CV/05 l.20, CV/09 l.79).
- **Options**: (1) un dénouement par lieu, rien d'autre (Combe se plie, perception faisable seul: le sens du lieu disparaît); (2) exceptions énumérées lieu par lieu; (3) une règle générale avec plafonds.
- **Recommandation**: **option 3**. Les deux joueurs sont toujours dans la même pièce et la partie se fige si l'un part (CDC l.434): « à deux » ne coûte jamais l'absence de l'autre, seulement sa liberté du moment. Règle proposée pour 2.1:
  - une étape d'histoire peut être marquée ⚑ (les deux au même endroit); chacune offre « Plus tard » sans coût et reste ouverte (CV/05 l.25);
  - toute étape non ⚑ se franchit seul (CA-31 étendu);
  - plafond par lieu: Aubrune 2 (dénouement de l'acte 3, `depart`), Hautefonte 2 (`conseil` et `classeur`, `en-voiture-2`), Combe-Veilleuse: les scènes de perception (Veilleuse et Cornet) comme exception assumée, au plus 20 étapes ⚑, et jamais deux ⚑ d'affilée sans une étape faisable seul entre elles;
  - suites secondaires: au plus une scène ⚑ par suite, sa scène finale.
  Le train et le repas spécial restent hors plafond.
- **Cahier**: 2.1 (l.91), 6.3 (renvoi), 6.5, 6.6, 12 (CA-31 réécrit par lieu, `depart` ajouté), 14.2 (C6 close).
- **Statut**: manager. Le texte de CA-31 change, pas le jeu publié.

### A05. Voyage entre trois lieux

- **Énoncé**: quatre règles contradictoires (section 1, point 5); « deux billets pour Combe » (CDC l.595) contre « gratuit avec la carte de ligne » (CDC l.130); « retour toujours possible » (CDC l.131) deviendrait « une nuit sur deux » depuis Combe (R-conc l.44).
- **Options**: (1) garder chaque règle locale; (2) un tableau unique.
- **Recommandation**: **option 2**, tableau de la section 4. Principes: trains de jour pour tout, 2 h par tronçon, gratuits; l'autorail de nuit est l'exception de conte, départ 5 h 12 partout, **arrivée 6 h 30 partout** (on dort sur les banquettes), ce qui rend vrais à la fois « le jour se lève sur la voie 9 bis » (HF/01 l.13) et « on descend au quai de Combe à 6 h 30 » (CV/05 l.69); les billets de Combe sont un objet d'histoire du premier voyage seulement; pas de voyage instantané, même après la fin (CV/05 l.395 à corriger).
- **Cahier**: 4.1 (tableau 4.1 bis, ligne « Autorail »), 6.5 (étape 5), 6.6, CA-01 étendu, CA-C06.
- **Statut**: manager.

### A06. Commande hebdomadaire par lieu (Q8)

- **Énoncé**: Q8 ouverte (CDC l.826); Hautefonte propose la commande du Service des haltes le lundi (HF/09 l.89, HF/08 l.300 à 308); Combe propose l'Omnibus des trois gares (CV/09 l.26, l.75; CV/05 l.410).
- **Options**: Aubrune seulement; un équivalent par lieu; une commande unique pour toute la ligne.
- **Recommandation**: **un équivalent par lieu**, jamais deux le même jour: Aubrune le samedi (livré), Hautefonte le lundi (bon de 3 à 5 lignes, livré à Aubrune, reporté sans pénalité), Combe-Veilleuse aucune avant la Grande Veillée (le lieu est sans commerce, CV/08 l.96: la solitude est le thème), puis l'Omnibus du samedi comme train des retours. Plaisir: une raison douce de circuler, jamais une obligation.
- **Cahier**: 4.1 (ligne « Train du samedi » généralisée), 6.5, 6.6, 14.2 (Q8 close).
- **Statut**: manager pour Hautefonte; **à remonter** pour l'Omnibus et pour les répliques du lundi de Firmin, Odette et Solange (HF/08 l.308), qui changent l'horaire et des dialogues d'Aubrune publiée.

### A07. Arbitrage de prix entre lieux

- **Énoncé**: sacs et objets circulent (CDC l.137); le cahier n'écrit l'économie que pour Aubrune (R-conc l.47 à 49). Hautefonte paie volontairement mieux les produits d'Aubrune (œuf 1,40 € contre 1,00 €, HF/08 l.255, l.277 à 279). La boucle de la halle au poisson (achat 2,00, rachat jusqu'à 4,20) est corrigée (HF/08 l.263, HF/rel l.94).
- **Options**: (1) aucune règle, les plafonds de commerçant suffisent; (2) un plafond de rachat hors lieu d'origine, plus la règle anti-boucle d'Aubrune étendue.
- **Recommandation**: **option 2**: (a) un objet produit dans un lieu se rachète ailleurs au plus 1,5 fois son meilleur rachat dans le lieu d'origine (l'œuf: 1,40 contre 1,00, conforme); (b) aucun objet vendu dans un lieu ne se rachète plus cher dans aucun lieu (règle d'Aubrune, R-equi l.57, étendue à la ligne); (c) les plafonds par commerçant et par jour restent la vraie borne. Le pont « produits du terroir » reste un plaisir (« 18 œufs en poche rapportent 25 € », HF/08 l.279) sans devenir une ferme à argent.
- **Cahier**: 4.6 (règle générale), 12 (CA-H06).
- **Statut**: manager.

### A08. Revenus et puits d'argent de Hautefonte

- **Énoncé**: voir section 1, point 2. Le cahier promet « plus d'argent » (CDC l.632) et HF/01 l.31 « plus d'argent, plus de dépenses »; la simulation donne l'inverse. R-equi I1 (l.24) signale qu'après la maison d'Aubrune (jour 34) il n'y a plus de puits.
- **Options**: (1) garder les prix et assumer une ville où l'argent ne compte pas; (2) relever les revenus de ville et créer de vrais puits; (3) baisser Aubrune (refusé: le client a demandé de garder le jeu tel quel, D17 l.807).
- **Recommandation**: **option 2**, avec des cibles à vérifier par simulation avant d'écrire un seul prix: revenu du duo médian à Hautefonte 1,2 à 1,5 fois celui d'Aubrune par minute réelle (environ 150 à 190 € par jour de jeu); puits de Hautefonte qui absorbent sur 25 à 30 jours le revenu plus l'épargne apportée d'Aubrune, soit 5 000 à 6 000 € de choses désirables (45 meubles de ville en six séries, HF/01 l.33, plus chers qu'à Aubrune; tenues de ville; sac de 15; outils fins; bains toniques; brasserie; tickets avant la gratuité). La ville est chère, on y gagne plus: c'est aussi un signal de métropole (A03). Combe-Veilleuse reste à part, sans commerce au début (CV/08 l.96): on y vit de son épargne, ce qui sert la solitude du lieu. Point de méthode: refaire `simulation-economie-hautefonte.py` sur le modèle réparé d'Aubrune (mêmes profils, même graine), puis `/balance-check`.
- **Cahier**: 4.6 (tableau par lieu, puits récurrents), 6.5, 6.7, 12 (CA-13 étendu au script de Hautefonte).
- **Statut**: manager.

### A09. Réparation, outils fins, secours de faim

- **Énoncé**: la meule d'Aubrune est « le seul endroit où l'on répare » (CDC l.256); l'outil fin de Hautefonte (120 €, HF/08 l.236) n'a pas d'usure écrite (colonne « Fin » sans usure, CDC l.254); le secours de faim « Odette, ou l'équivalent du lieu » (CDC l.429) n'est nommé qu'à Combe (Émile, CV/08 l.241).
- **Recommandation**: une ligne par lieu. Réparation: Aubrune la meule de Mado (2 €); Hautefonte la quincaillerie fine du Bazar Pivoine ou l'atelier du dépôt (prix 3 €, ville plus chère); Combe la forge d'Hugo une fois son comptoir ouvert, et avant cela l'établi de la remise T6 avec une pièce à fabriquer (CV/03 l.40). Outil fin: usure 1,5 fois celle de l'amélioré, émoussé égal à l'outil de base. Secours de faim: Aubrune Odette; Hautefonte Thuy à la friterie du Pont-Tournant (HF/08 l.265: soupe de poissons); Combe Émile (déjà écrit).
- **Cahier**: 4.5 (tableau des outils), 4.11 (cas « Faim à 0 »).
- **Statut**: manager.

### A10. Formule de cumul des bonus

- **Énoncé**: « aucun bonus ne dépasse 25 % » (CDC l.183, CA-11 l.714), mais le savon porte Soigné à 1,3 (CDC l.199) et le moteur le fait exprès (R-equi l.84); l'aide (+25 ou +50 %, CDC l.109) s'empile avec Bien reposé (+15 %) et le malus (-20 %) sans formule (R-conc l.51 à 53); Combe ajoute une fenêtre partagée (CV/09 l.81).
- **Recommandation**: écrire en section 4 une sous-section Formules: largeur de fenêtre = base x (1 + aide) x (1 + bonus) x (1 - malus), plafonnée à 1,75 fois la base; un seul bonus par jauge; savon: exception écrite (« Soigné 1,3 avec savon parfumé »), puisque la 0.23.0 le joue ainsi et que le client a voulu garder le jeu tel quel; fenêtre partagée par deux joueurs: le cran le plus généreux des deux (A21). CA-11 réécrit: « hors repas spécial et savon parfumé ».
- **Cahier**: 4.4, 2.4, section Formules (nouvelle), 12 (CA-11, CA-23).
- **Statut**: manager. Aucune valeur du jeu publié ne change; seul le texte de CA-11 bouge.

### A11. Nombre d'habitants par lieu

- **Énoncé**: le client a validé « 20 habitants écrits par lieu » (C3, CDC l.785; 4.9 l.410). Hautefonte en écrit 25 plus 4 secondaires (HF/09 l.81, H3); Combe 15 esprits, 9 vivants, Émile, le Contrôleur et 12 retardataires (CV/04 l.3). Charge: environ 1 250 répliques ordinaires à Hautefonte (HF/09 l.141), environ 4 000 lignes à Combe (CV/09 l.108 à 116).
- **Options**: (1) 20 stricts; (2) 25 complets; (3) deux niveaux: 20 habitants complets et des « figures ».
- **Recommandation**: **option 3**. Un habitant complet suit le gabarit d'Aubrune (planning, cœurs, 12 souvenirs dont 4 sur l'autre joueur, deux secrets, dons); une figure a un planning, 6 répliques, pas de cœurs (contrôleur de tram, vendeurs, retardataires). La métropole se ressent par la foule (A03), pas par cinq fiches complètes de plus; le coût d'écriture baisse d'environ 250 répliques à Hautefonte. Hautefonte: les 20 habitants complets sont ceux qui portent une étape ou une suite; les autres passent figures, au choix du game-designer d'après HF/04 section 5. Combe: 20 complets parmi les veilleurs (ou esprits, selon A01) et les vivants; les 12 retardataires sont des figures (gabarit déjà prévu, CV/09 l.98).
- **Cahier**: 4.9 (définition des deux niveaux), 6.5, 6.6.
- **Statut**: manager (C3 est tenu).

### A12. Suites secondaires par lieu

- **Énoncé**: 4.10 et En bref exigent 6 suites par lieu (CDC l.414); 6.5 et 6.6 en listent 3 (CDC l.597 à 602, l.619 à 623); Hautefonte en écrit 6 (7 h 45, HF/09 l.121), Combe 8 dont 5 obligatoires, plus 12 retardataires (CV/09 l.129).
- **Recommandation**: norme de 6 suites par lieu, plage 6 à 8. Combe garde ses 5 suites « à billet » parce qu'elles sont l'ossature de la principale (E4, CV/09 l.67), plus 1 à 3 facultatives. Périmètre V1 de chaque lieu: Hautefonte, les 3 suites du cahier (Bazar Pivoine, Aubier, feuilleton), les 3 autres à la Bêta (CDC l.773 le permet); Combe, les 5 suites à billet et le dernier bal, les 2 autres à la Bêta.
- **Cahier**: 4.10, 6.5, 6.6, 11, 13.
- **Statut**: manager.

### A13. Le bureau 512

- **Énoncé**: P3 en fait une pièce décorable de 16 m² avec la collection « Lettres de la ligne » (HF/09 l.82, H4, H14); le cahier dit « pas une pièce à ajouter » (CDC l.587) et « aucun agrandissement » en 4.2.
- **Recommandation**: **oui**, comme pièce de mémoire, pas comme logement: pas de lit, pas de cuisine, décor limité aux lettres (56 écrites, une par jour de l'année du jeu) et aux souvenirs de la ligne; récompense de l'histoire, jamais un achat. Coût: un petit intérieur sur la grille du siège. Plaisir: un lieu où relire à deux ce qu'on a traversé.
- **Cahier**: 4.2 (exception écrite), 4.8 (collection de lecture), 6.5.
- **Statut**: manager.

### A14. Fêtes

- **Énoncé**: Aubrune le samedi 13, Hautefonte le dimanche 14 (HF/09 l.83, H5), Combe le dimanche 7 de 10 h à 2 h (CV/09 l.72, l.130); le cahier dit seulement « de 10 h à 22 h » (CDC l.366).
- **Recommandation**: règle générale en 4.7: chaque lieu a un jour de fête fixe dans la saison, jamais le même jour que les autres (Combe jour 7, Aubrune jour 13, Hautefonte jour 14; jours 7, 13, 14 plus 14, 28 et 42); horaires 10 h à 22 h, ou 10 h à 2 h quand la fête a une partie de nuit; une activité de repli par fête si la mécanique propre manque (HF/rel l.100). Le samedi 13 et le dimanche 14 font un week-end de fêtes à 2 h de train l'un de l'autre.
- **Cahier**: 4.7.
- **Statut**: manager.

### A15. Gabarit d'ouverture d'un lieu

- **Énoncé**: 6.5 et 6.6 ne disent pas ce qu'un lieu doit livrer (R-conc l.59 à 61); J4 et J5 disent « à détailler avant production » (CDC l.770, l.771).
- **Recommandation**: la fiche de la section 6 devient la porte d'entrée en production de chaque lieu, et le gabarit des lieux suivants.
- **Cahier**: section 6 (nouvelle sous-section 6.0), 13.
- **Statut**: manager.

### A16. Critères d'acceptation par lieu

- **Énoncé**: les 38 critères visent Aubrune (R-conc l.55 à 57); aucun ne vise la grille de tram, les alibis, les canaux de ligne ni le ton de Combe.
- **Recommandation**: les blocs de la section 7, à rendre testables par qa-testeur; corriger au passage CA-08 (« de 0 à 20 inclus »), CA-16 (citer le fichier de la liste des gestes), CA-31 (A04).
- **Cahier**: 12.
- **Statut**: manager.

### A17. Durées (Q9)

- **Énoncé**: Q9 recommande 15 h (9 à 10 d'histoire, 6 à 8 de suites, CDC l.827). Hautefonte: 9 h 14 et 7 h 45, environ 17 h (HF/09 l.121); Combe: 14 h 17 d'étapes (CV/09 l.129).
- **Recommandation**: garder 15 h au moins comme cible, sans plafond; le temps réel se mesure au prototype (séance du client), pas sur le papier. Ne rien couper ni allonger avant la mesure.
- **Cahier**: 14.2 (Q9 close avec cette lecture).
- **Statut**: manager.

### A18. Émile vivant (Q3)

- **Énoncé**: Q3 ouverte (CDC l.822), tenue pour acquise par Combe (R-conc l.68). Sous l'option 2 de A01, « vivant » devient la seule lecture possible.
- **Recommandation**: oui, vivant; Hautefonte ne le dit jamais (HF/09 l.65).
- **Cahier**: 14.2 (Q3 close), 6.6.
- **Statut**: manager.

### A19. Noms des lieux (Q5)

- **Énoncé**: Q5 ouverte (CDC l.823). Recherche faite le 2026-12-05: aucune commune « Hautefonte » ni « Combe-Veilleuse » (R-conc l.68), sans contrôle de marque ni de jeu.
- **Recommandation**: garder les deux noms; contrôle de marque et de titres de jeux avant toute image publique.
- **Cahier**: 14.2 (Q5).
- **Statut**: manager.

### A20. Bandeau de dialogue qui suit le canal (E17)

- **Énoncé**: à Combe, le chuchoté ne s'affiche que chez le porteur du Cornet, le mime chez le porteur de la Veilleuse (CV/09 l.80, l.135), contre CDC 2.2 l.99.
- **Recommandation**: **oui**; c'est le cœur de « se dire ce qu'on voit » (CDC l.105). Valable sous les options 1 et 2 de A01.
- **Cahier**: 2.2 (une ligne), 12 (CA-C02).
- **Statut**: manager.

### A21. Aides réglables sur une fenêtre partagée (E18)

- **Énoncé**: barème du cahier (0, +25, +50 %) gardé; règle neuve pour une fenêtre commune (CV/09 l.81, l.136); Hautefonte applique la même idée à l'état partagé (HF/rel l.71).
- **Recommandation**: **oui**, le cran le plus généreux des deux, dit à l'écran chez les deux; personne n'est humilié, le plus à l'aise ne perd rien.
- **Cahier**: 2.4, section Formules (A10).
- **Statut**: manager.

### A22. Raccords à reporter dans Aubrune

- **Énoncé**: Hautefonte et Combe ajoutent des répliques à des habitants livrés: télégramme de Firmin, lettre de Solange, réponse de Lucie (HF/09 l.30); Lucie fille d'Aurèle, Célestin Roux, stage de Firmin, cran d'Ambroise, lauzes de Gaétan, répliques de fête (CV/09 l.19 à 28); l'indice du « e » qui saute n'est pas planté dans la lettre 3 (R-hist l.120 à 123); répliques du lundi (A06). Aucune liste unique (R-conc l.63 à 65).
- **Recommandation**: une annexe unique « raccords dans Aubrune », chaque raccord conditionné par un fait d'un autre lieu, jamais requis pour finir Aubrune, avec son test court; à produire après la Bêta d'Aubrune. Exception: le « e » qui saute touche l'aspect ou le texte de la lettre 3, déjà publiée; le faire si le client l'accepte, sinon Hautefonte remplace l'indice par un autre (le tampon, la signature « A. C. »). Sous l'option 2 de A01, revoir les raccords qui parlent d'esprits (« Jeanne et Léon voient les esprits sans lanterne », CV/09 l.24).
- **Cahier**: nouvelle annexe, 6.3 (renvoi).
- **Statut**: **à remonter** (change le contenu publié d'Aubrune).

### A23. Budget de rendu de Hautefonte

- **Énoncé**: le cahier garde « 4 quartiers, chacun dans le budget d'un lieu chargé » (CDC l.451, l.686, l.833) alors que l'ADR 0022 fixe un lieu, une grille de 512 m, des tuiles de 32 m (TECH l.21; HF/01 l.88).
- **Recommandation**: réécrire les trois passages; Combe: un lieu en six étages sur la pente (CV/03 l.5), même règle. Les tuiles d'Aubrune dépassent déjà le budget de triangles dans les bois (21 tuiles, BUD l.51): la ville, dense en façades, doit être budgétée par vue en pixels avant le plan, après le F9.
- **Cahier**: 4.12, 10, 13, 14.2 (point l.833 fermé).
- **Statut**: manager.

### A24. Mécaniques de Hautefonte et la Tournée

- **Énoncé**: six mécaniques (HF/09 l.90, H2); la Tournée est proche d'un jeu d'arcade connu et techniquement risquée (HF/rel l.77, l.153); le Poste rend la parole inutile en l'état (HF/rel l.76).
- **Recommandation**: valider l'ordre Rapprochements, correspondances, Midi pile, puis la Vitrine. Hors V1: le Poste (à reprendre avant prototype) et la Tournée (repensée, variante scène dans l'histoire, H16). Le feuilleton de minuit garde une version sans rythme pour sa fin (HF/rel l.78).
- **Cahier**: 6.5 (activités), 4.7 (tableau des petites activités de Hautefonte: retirer « lâcher de journaux » et « course de triporteurs » de la V1), 11.
- **Statut**: manager.

### A25. Retardataires de Combe

- **Énoncé**: quatre arcs de trois au lieu d'un voyageur tous les trois soirs (CV/09 l.74, l.138), pour s'éloigner de la boucle de gestion douce (CDC l.835).
- **Recommandation**: oui, en figures (A11), après la 1.0 de Combe: c'est du contenu d'après-fin, pas du cœur.
- **Cahier**: 6.6, 11.
- **Statut**: manager.

### A26. Invités de la Grande Veillée

- **Énoncé**: dix-sept invités au plus, une vingtaine de personnes sur le quai, plan B à huit (CV/09 l.99, l.126).
- **Recommandation**: 8 en V1, 17 si le relevé F9 de la scène tient 30 images par seconde sur le PC.
- **Cahier**: 6.6, 12 (CA-C10).
- **Statut**: manager.

### A27. Décisions d'écriture déjà appliquées, à valider en bloc

Toutes « appliquées, réversibles » dans les dossiers; aucune n'engage d'argent ni le jeu publié; ma recommandation est de les valider ensemble:
- Hautefonte: P1, P5 à P9, P11 à P15 (HF/09 l.80 à 94); H6 Valcourt sans méchant, H7 Combe nommée à la fin, H8 l'année présente floue, H9 le mari d'Éléonore, H13 aucun compte à rebours, H14 56 lettres, H15 `nuit-9bis` jouable seul, H16 Tournée repoussée (HF/09 l.117 à 127).
- Combe-Veilleuse: E1, E3 à E7, E9 à E11, E14, E15 (CV/09 l.64 à 78), sous réserve de A01 pour E3, E5, E8; (d) Zita Marchetti, (e) retardataires en arcs (CV/09 l.137, l.138); Lucie, Célestin, Barthélemy, enfants (CV/09 l.124 à 128), sous réserve de A01 et de A22; titre de fin « Fin de la ligne. Début de la veille. » (CV/09 l.132).
- Raccords entre les deux dossiers (CV/09 section 8, HF/rel l.173): Alphonse Corbière, 416 lettres, « en montant », Hugo Roche, Clovis et Philomène.

Point d'attention: E8 (les esprits ne refusent pas à hygiène basse, CV/09 l.71) n'a plus d'objet sous l'option 2 de A01; les veilleurs vivants appliquent la règle 4.4.

### A28. Retour de nuit et sommeil hors du logement (Hautefonte)

- **Énoncé**: après la dernière rame, qui reste aux Hauteurs ou aux Arcades dort sur place, sans pénalité (HF/01 l.64); le cahier ne connaît que le lit, la paillasse et la sieste (CDC l.191, l.430).
- **Recommandation**: écrire en 4.3 et 4.11: un « lit de dépannage » par zone éloignée vaut une nuit sur paillasse (sommeil à 80); les deux joueurs couchés, même dans deux lits différents du lieu, font sauter la nuit.
- **Cahier**: 4.3, 4.4 (ligne « Nuit au lit »), 4.11.
- **Statut**: manager.

### A29. Saut de voyage avec une seule horloge

- **Énoncé**: HF/02 l.109 tranche: sauter la scène d'un trajet de tram la raccourcit, l'heure d'arrivée ne change pas.
- **Recommandation**: oui, et l'écrire comme règle générale (tram, train).
- **Cahier**: 4.1, 4.3.
- **Statut**: manager.

### A30. Huitième collection de Combe (E13)

- **Énoncé**: le Livre de réclamations (12) dépasse les 7 collections de 4.8 (CV/09 l.76).
- **Recommandation**: la fondre dans les photos de Combe (même carnet, même gabarit), pour ne pas créer un huitième onglet.
- **Cahier**: 4.8.
- **Statut**: manager.

### A31. Originalité de Combe-Veilleuse

- **Énoncé**: la boucle « un billet par voyageur, obtenu en dénouant son affaire » et la cuisine pour des esprits restent proches d'un jeu de gestion douce connu (R-conc l.77; CDC l.835; CV/09 l.143).
- **Recommandation**: relecture d'originalité par le manager avant le prototype, avec la signature Veilleuse et Cornet. L'option 2 de A01 éloigne encore le lieu de ce jeu (plus aucun esprit à accompagner), ce qui est un argument de plus pour elle. Signalé au manager conformément à la règle de création originale.
- **Cahier**: 1.4, 14.2.
- **Statut**: manager.

### A32. Budget de crédits pour deux lieux

- **Énoncé**: deux lieux neufs demandent des meubles, bâtiments et accessoires (Meshy, CDC l.643) et des musiques et ambiances par lieu (Suno); aucun budget n'est fixé.
- **Recommandation**: chiffrer au jalon Alpha de chaque lieu, par le directeur artistique et le sound-designer, d'après la fiche d'ouverture (section 6, point 10).
- **Statut**: **à remonter** (argent réel).

## 4. Tableau des liaisons proposé (4.1 bis)

| Liaison | Quand | Durée à l'horloge | Prix | Conditions | Remplace |
|---|---|---|---|---|---|
| Aubrune et Hautefonte, train de jour | départs de 6 h à 20 h | 2 h | gratuit (carte de ligne) | les deux sur le marchepied | CDC l.128 à 130, inchangé |
| Aubrune et Combe-Veilleuse, train de jour | de 6 h à 20 h, dès la première arrivée à Combe (la ligne est classée, HF/09 l.54) | 2 h | gratuit | idem | CV/08 l.96 (« 2 h de trajet ») confirmé |
| Hautefonte et Combe-Veilleuse, train de jour | de 6 h à 20 h | 4 h (par Aubrune, sans arrêt) | gratuit | idem | nouveau; la carte de la ligne met Aubrune entre les deux (HF/09 l.55) |
| Autorail de nuit | départ 5 h 12 de toute halte en service | arrivée 6 h 30 à destination, quelle qu'elle soit; on dort sur les banquettes | gratuit | les deux sur le marchepied | HF/09 l.28 (« sans durée ») et CV/05 l.69 unifiés |
| Premier départ d'Aubrune | autorail de 5 h 12, après la Veillée | arrivée 6 h 30 | cartes de ligne | étape `depart` | CDC l.563 |
| Premier départ pour Combe | autorail de 5 h 12, voie 9 bis | arrivée 6 h 30 | les deux billets du bureau 512, poinçonnés une fois | étape `en-voiture-2` | CDC l.595; HF/09 l.39 (« retour au 5 h 12 suivant » retiré) |
| Train du samedi (Rosalie) | samedi 10 h 04 à 14 h 40 à Aubrune; après la Grande Veillée, il dessert aussi Combe (l'Omnibus) | selon le tableau | gratuit | horaire seulement | CV/05 l.395 (« instantané » retiré), A06 |

Règles communes: le saut de la scène de wagon ne change pas l'heure d'arrivée (A29); un départ demandé après 20 h attend le premier train du matin ou l'autorail de 5 h 12; « retour toujours possible » (CDC l.131) reste vrai partout.

## 5. Formules proposées (nouvelle sous-section de 4)

| Formule | Expression | Bornes | Source |
|---|---|---|---|
| Fenêtre d'un mini-jeu | base x (1 + aide) x (1 + bonus de jauge) x (1 - malus de jauge) | au plus 1,75 x base; au moins 0,6 x base | A10 |
| Aide | 0; 0,25; 0,50 par joueur | fenêtre partagée: la plus généreuse des deux | CDC l.109, A21 |
| Amitié gagnée | points de base x Soigné (1,2; 1,3 avec savon) x amitié du commerçant non comprise | Soigné et savon ne se cumulent pas | CDC l.180, l.199 |
| Rachat hors lieu d'origine | min(prix affiché, 1,5 x meilleur rachat du lieu d'origine) | plafond du commerçant inchangé | A07 |
| Revenu cible d'un lieu | revenu médian du lieu / revenu médian d'Aubrune, par minute réelle | Hautefonte 1,2 à 1,5; Combe sans cible avant ses comptoirs | A08 |

## 6. Fiche d'ouverture d'un lieu (gabarit, A15)

Un lieu n'entre en production que lorsque chaque ligne est remplie et relue par le manager. Le même gabarit servira aux lieux suivants.

1. **Pitch et fantasme** du lieu, et sa phrase de ressenti (« métropole », « village fantôme lugubre ») traduite en signaux mesurables (A02, A03).
2. **Plan vu du dessus à l'échelle**, regardé par `pnpm atelier planche`, relu (raison d'être de chaque bâtiment, distances, trajets des quêtes), montré au client avant toute 3D.
3. **Budget de rendu par vue**, en pixels et lectures de texture d'abord, fixé d'après le dernier relevé F9 (CLAUDE.md, machine de référence).
4. **Logement** et ce qu'il permet (pièces, déco, exception éventuelle comme le bureau 512).
5. **Économie**: commerces, rachats, plafonds, besoins du jour, puits, revenu cible par rapport à Aubrune, simulation relancée et jointe.
6. **Liaisons**: ligne du tableau 4.1 bis.
7. **Collections** (au plus 7 onglets, 4.8), **fêtes** (jour fixe, A14), **activités** avec ce qui les ouvre.
8. **Habitants**: 20 complets, figures, foule composée (A11).
9. **Suites**: principale, 6 secondaires (plage 6 à 8), étapes ⚑ dans le plafond du lieu (A04), durées par étape.
10. **Volume d'écriture et d'assets**: répliques, documents, lettres; liste d'assets et budget de crédits (A32).
11. **Critères d'acceptation du lieu** (section 7).
12. **Raccords** vers et depuis les autres lieux, chacun conditionné, avec son test court (A22).
13. **Originalité**: relecture faite, ressemblances signalées.
14. **Questions ouvertes**, chacune avec une recommandation.

## 7. Critères d'acceptation par lieu (à rendre testables par qa-testeur)

**Hautefonte**
- CA-H01: toute rame de tram suit la grille de HF/03; la rame de 21 h 12 n'existe pas; aucune étape ne cite un jour de semaine (test de données).
- CA-H02: chacun des trois alibis de l'étape 24 se confronte à la grille sans autre information (test de données).
- CA-H03: aux Rapprochements, aucun document ne s'affiche chez les deux joueurs à la fois; une validation exige une sélection de chacun et le second nomme la relation (test réseau court).
- CA-H04: aucune étape ne se déclenche dans un lieu fermé; le carnet affiche l'heure d'ouverture.
- CA-H05: après minuit, un joueur aux Hauteurs ou aux Arcades atteint un lit sans pénalité (robot).
- CA-H06: aucun objet ne se rachète dans un lieu plus de 1,5 fois son meilleur rachat dans son lieu d'origine; aucun objet vendu ne se rachète plus cher nulle part (test de données).
- CA-H07: seules les étapes ⚑ de Hautefonte demandent les deux joueurs; un robot seul joue toutes les autres de bout en bout.
- CA-H08: au zoom par défaut, de 7 h à 20 h, au moins 8 passants à l'écran sur les places de la Gare et des Arcades (14 à 12 h et à 18 h), jamais deux identiques; un tram dans le champ au moins une fois par minute réelle aux arrêts de la Ceinture (capture automatique).
- CA-H09: 30 images par seconde sur le PC place de la Gare à midi et de nuit (relevé F9; à tester chez le client).
- CA-H10: aucune réplique de Hautefonte ne dit qu'Émile est vivant, et « Combe-Veilleuse » n'apparaît en clair qu'à partir de l'étape `bureau-512` (test de texte).

**Combe-Veilleuse**
- CA-C01 (selon A01, option 2): aucune entité, scène ni habitant de type fantôme ou esprit; chaque rumeur de fantôme a sa scène d'explication (même méthode que CA-36).
- CA-C02: une ligne `chuchoté` ne s'affiche que chez le porteur du Cornet, une ligne `mime` que chez le porteur de la Veilleuse, une ligne `parole` chez les deux (test réseau).
- CA-C03: l'échange de la Veilleuse et du Cornet se fait face à face à moins de 2 m, un appui de chacun à moins de 3 s d'écart (CV/09 l.90).
- CA-C04: la nuit, aucun son ponctuel ne dépasse l'ambiance du lieu de plus de 6 dB; aucune entité ne se dirige vers un joueur à plus de 1,5 m/s (mesure du mixage, test de données).
- CA-C05: sur les captures de nuit, la cible d'action et les deux joueurs restent lisibles (CA-15); la luminance moyenne ne descend pas sous un seuil fixé par le directeur artistique.
- CA-C06: un voyage par l'autorail arrive à 6 h 30; un voyage de jour dure 2 h (4 h depuis Hautefonte).
- CA-C07: un robot à deux joue la suite principale de bout en bout, sans boucle (billet de Théophile, venue de Jacqueline: CV/rel l.53, l.54).
- CA-C08: l'armoire de dépannage T4 réassortit chaque matin tout consommable de l'histoire jusqu'à 3 exemplaires (CV/05 l.27).
- CA-C09: chaque vivant arrive par le fait d'étape écrit à sa fiche, jamais avant.
- CA-C10: 30 images par seconde sur le PC avec les 24 veilleuses allumées et pendant la scène d'arrivée des invités (relevé F9; à tester chez le client).

## 8. Périmètre et jalons de chaque chapitre

Préalable commun (R-synth l.73 à 99): Bêta d'Aubrune, relevé F9 sur le PC, cahier 0.5 écrit avec les arbitrages ci-dessus.

**Hautefonte**

| Jalon | Ce qu'on joue à deux | Contenu | Sortie |
|---|---|---|---|
| H0 Papier | rien | fiche d'ouverture remplie; plan vu du dessus des quatre zones et du tram; simulation d'économie refaite (A08); budget de foule et de lumières validé par l'architecte | plan montré au client |
| H1 Prototype | quartiers Gare et Arcades en formes simples, la Ceinture, foule à la densité cible (formes simples) | actes 1 et 2 (visas, vol, alibis); Rapprochements, correspondances, Midi pile; appartement nu | on valide le plaisir, le ressenti de métropole (CA-H08) et le F9 (CA-H09) |
| H2 Alpha | les quatre zones, la Rapide | actes 3 à 5 (`nuit-9bis`, conseil, classeur, bureau 512); la Vitrine; 3 suites (Bazar, Aubier, feuilleton); économie et prix; 20 habitants complets; une fête | toutes les fonctions de V1, assets provisoires |
| H3 Bêta | tout | art et son définitifs; 4 fêtes; les 3 autres suites; 45 meubles; raccords dans Aubrune (A22, si accordés) | aucun bug bloquant |
| H 1.0 | recette sur les deux machines | | publication |

Hors V1: le Poste, la Tournée et la course de triporteurs (A24).

**Combe-Veilleuse**

| Jalon | Ce qu'on joue à deux | Contenu | Sortie |
|---|---|---|---|
| C0 Papier | rien | décision A01 et réécriture qui en découle; relecture d'originalité (A31); fiche d'ouverture; plan des six étages | plan montré au client |
| C1 Prototype | Terminus et Grand-Rue en formes simples, de jour et de nuit | Veilleuse et Cornet, canaux de ligne, une Veillée d'interprète, les veilleuses de la Grand-Rue; nuit lugubre et brume au budget (CA-C04, CA-C05, F9) | on valide le plaisir à deux et le ton lugubre sans peur |
| C2 Alpha | les six étages | actes 1 à 5, les 5 suites à billet, le village qui se rallume, le wagon puis la maison, la frise ramenée à son volume | toutes les fonctions de V1 |
| C3 Bêta | tout | art et son; 4 fêtes; le dernier bal; Grande Veillée à 8 invités (17 si F9); raccords | aucun bug bloquant |
| C 1.0 | recette | | publication |

Hors V1: la pièce comme avant (CV/rel section 6, mécanique 6), les retardataires (A25), les 2 suites facultatives restantes.

## 9. Ordre de production proposé

1. **Arbitrages** (ce dossier): le manager tranche ce qui est « manager », envoie au client en un seul message A01, A06 (Omnibus), A22 et A32, chacun avec sa recommandation.
2. **Cahier 0.5** (game-designer, puis qa-testeur pour la section 12): sections 2.1, 2.2, 2.4, 4.1 bis, 4.2, 4.3, 4.5, 4.6, Formules, 4.7, 4.8, 4.9, 4.10, 4.11, 4.12, 6.0 (fiche), 6.5, 6.6, 6.7, 10, 11, 12, 13, 14; historique.
3. **Hautefonte H0** en parallèle de la Bêta d'Aubrune: plan (level-designer), simulation d'économie (game-designer), budget de foule (architecte et tech-artist après le F9).
4. **Combe C0** pendant H1 et H2 de Hautefonte: réécriture selon A01 (écriture seulement, aucun code), puisque Hautefonte se joue avant et que Combe plie par défaut (CV/09 l.37).
5. **Hautefonte H1 puis H2**, séance du client à chaque jalon.
6. **Combe C1** dès que Hautefonte est en Alpha (les briques réseau des canaux de ligne peuvent être prototypées plus tôt par le dev réseau, sans contenu).
7. **Hautefonte H3 et 1.0**, puis **Combe C2, C3 et 1.0**.

## 10. Grille de complétude (méthode design-review, niveau standard)

| Section exigée | Hautefonte (CDC 6.5 et dossier) | Combe-Veilleuse (CDC 6.6 et dossier) | Comblé par |
|---|---|---|---|
| Vue d'ensemble | présente (HF/01) | présente (CV/01), prémisse en cause | A01, A03 |
| Fantasme du joueur | présent (HF/01 l.9) | présent (CV/01) | A02 |
| Règles détaillées | présentes, contradictoires sur voyage et règle à deux | idem, plus la perception | A04, A05 |
| Formules | absentes (cumul, rachat hors lieu, revenu cible) | absentes (fenêtre partagée) | A07, A08, A10, section 5 |
| Cas limites | partiels (retour de nuit, lieux fermés) | partiels (boucles d'étapes) | A28, CA-H04, CA-H05, CA-C07 |
| Dépendances | ponts écrits (HF/09), sans annexe unique | ponts écrits (CV/09), idem | A15, A22 |
| Réglages | plages absentes en 4.5 et 4.6 | idem | A08, A09, fiche point 5 |
| Critères d'acceptation | aucun | aucun | A16, section 7 |

Contrôle typographique: aucun tiret cadratin ni demi-cadratin dans ce fichier (commande du manuel du studio).

## 11. Arbitrage du manager (2026-12-05, 14:19)

Le client a délégué la validation des chapitres 2 et 3 au manager le 2026-12-05 (« une fois que tu valides bien le chapitre deux et trois du jeu tu peux direct les commencer; le chapitre deux est une métropole et doit se ressentir comme telle, et le chapitre trois un village fantôme lugubre »).

- **A01, tranché: option 1, les esprits restent**, comme l'écrit le cahier validé (6.6). La décision D20 (« rumeurs démenties ») ne vise qu'Aubrune: le brief du manager l'avait étendue à tort à Combe-Veilleuse. « Village fantôme » se lit dans ses deux sens: village déserté, et esprits qui se montrent la nuit. Ton: triste et tendre, jamais effrayant, aucun sursaut. Le client en est informé et peut revenir dessus avant la production de Combe, qui suit celle d'Hautefonte.
- **A02 à A05, A07 à A21, A23 à A30: recommandations adoptées telles quelles.** Les chiffres de A03 et A08 sont des cibles de départ, à recaler après le relevé F9 et la simulation d'économie.
- **A31 (originalité de Combe)**: relecture d'originalité obligatoire avant tout prototype de Combe; la signature du lieu (la Veilleuse, Cornet, le village qui se rallume) doit porter la boucle.
- **À remonter au client, sans bloquer Hautefonte**: A06 (Omnibus et répliques du lundi dans Aubrune), A22 (raccords dans Aubrune publiée), A32 (budget de crédits Meshy et Suno).
- **Écart à lever par une mesure**: l'angle réel de la caméra (52 degrés d'élévation dans `src/rendu/reglages.ts`, 28 à 35 degrés cités par l'architecte pour un autre réglage). La rue témoin du prototype tranche, planche à l'appui.
- **Ordre**: cahier 0.5, relecture indépendante, puis Hautefonte: plan vu du dessus, prototype jouable à deux (gare, parvis, une rue, un commerce, une étape d'histoire), rue témoin mesurée sur le PC.

## 12. Note du 2026-12-05 (après la relecture d'originalité de Combe-Veilleuse)

Les décisions ci-dessus restent écrites telles qu'elles ont été prises; la relecture d'originalité (`combe-veilleuse/12-originalite.md`, appliquée dans CV/01 à 11 et reportée dans le cahier 0.5.2) les précise sur ces points:

- Lignes 182 et 418 (« 5 suites à billet »), et l'énoncé de la ligne 316 (« un billet par voyageur »): le billet des esprits devient une fenêtre rallumée à deux à l'allumoir. Lire « 5 suites à fenêtre rallumée ». Le mot billet ne reste qu'aux deux billets du bureau 512 et au ticket d'Aglaé.
- Ligne 316 (cuisine pour des esprits) et ligne 418 (« le village qui se rallume »): plus aucun plat cuisiné n'est offert à un esprit (thé, tisane et poses seulement); le village se rallume (lumières, volets, fumée) au lieu de reprendre ses couleurs, saturation de 35 % au plus.
- Lignes 129 et 336 (autorail): l'autorail de 5 h 12 reste au sol, vide tant qu'il ne s'arrête pas, et disparaît au col; la voie de brume est tracée par ses lanternes.
- Taille de Combe-Veilleuse: carte de 160 x 224 m (et non 128 x 128 m); relief en étages à l'étude (ADR 0028).
- Noms: la docteure Ernestine devient Gilberte, la fille d'Amédée Sidonie devient Félicie.
