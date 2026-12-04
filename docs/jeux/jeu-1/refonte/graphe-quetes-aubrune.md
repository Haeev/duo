# Graphe des quêtes d'Aubrune

Document produit par `pnpm atelier graphe quetes aubrune --markdown` (outil E2 de l'Atelier). Les jours sont ceux de l'analyse statique E1 (`pnpm analyser quetes aubrune`): au plus tôt, pour un duo qui sait tout d'avance, au vrai calendrier des saisons (le jour 1 est le premier jour du printemps). Ne pas retoucher à la main: relancer la commande.

## Les suites et ce qui les ouvre

| Suite | Sorte | Acte | Étapes | Ouverte par | Ouvre | Ouverte | Finie | Finie sans saisons |
|---|---|---|---|---|---|---|---|---|
| `le-train-de-5h12` (Le train de 5 h 12) | main | 1 | 19 | dès le début | `la-minute-d-ecart` | j. 2 | j. 2 | j. 2 |
| `la-fete-des-barrieres-fleuries` (La fête des barrières fleuries) | side |  | 4 | événement fete-des-barrieres-fleuries |  | j. 13 | j. 13 | j. 13 |
| `la-nuit-des-lumignons` (La Nuit des lumignons) | side |  | 4 | événement nuit-des-lumignons |  | j. 27 | j. 27 | j. 13 |
| `le-concours-de-la-soupe` (Le Concours de la soupe) | side |  | 4 | événement concours-de-la-soupe |  | j. 41 | j. 41 | j. 13 |
| `la-veillee-d-hiver` (La Veillée du premier train) | side |  | 4 | événement veillee-du-premier-train |  | j. 55 | j. 55 | j. 13 |
| `la-minute-d-ecart` (La minute d'écart) | main | 2 | 31 | fin de le-train-de-5h12 | `ceux-qui-partent`, `la-baronne` | j. 2 | j. 4 | j. 4 |
| `ceux-qui-partent` (Ceux qui partent) | main | 3 | 38 | fin de la-minute-d-ecart | `la-fanfare-de-la-halte`, `la-guerre-de-la-soupe`, `la-robe-et-la-cloche`, `le-fantome-du-moulin`, `les-lettres-en-retard` | j. 4 | j. 4 | j. 4 |
| `la-baronne` (La Baronne) | side |  | 7 | fin de la-minute-d-ecart |  | j. 4 | j. 4 | j. 4 |
| `la-fanfare-de-la-halte` (La fanfare de la halte) | side |  | 10 | ceux-qui-partent / matin |  | j. 4 | j. 4 | j. 4 |
| `la-guerre-de-la-soupe` (La guerre de la soupe) | side |  | 13 | ceux-qui-partent / repas |  | j. 4 | j. 4 | j. 4 |
| `la-robe-et-la-cloche` (La robe et la cloche) | side |  | 10 | ceux-qui-partent / marthe-sonne |  | j. 4 | j. 4 | j. 4 |
| `le-fantome-du-moulin` (Le fantôme du moulin) | side |  | 11 | ceux-qui-partent / registre-plein |  | j. 4 | j. 15 | j. 4 |
| `les-lettres-en-retard` (Les lettres en retard) | side |  | 17 | ceux-qui-partent / registre |  | j. 4 | j. 15 | j. 4 |

## Le train de 5 h 12 (`le-train-de-5h12`)

main, acte 1, donnée par firmin. Ouverte par: dès le début. Ouvre: la-minute-d-ecart.

### Logement fourni (`logement-fourni`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `quai`: Réveille-toi sur le quai: quelqu'un arrive en courant. |  | voir la scène firmin-en-pantoufles | lance la scène firmin-en-pantoufles (au début) | j. 2 | j. 2 |
| `lettre`: Montre ta lettre d'embauche à Firmin. | `quai` | parler: dialogue firmin-lettre, nœud fin | retient aubrune.acte1.lettre (au début) ; retient aubrune.acte1.lettre | j. 2 | j. 2 |
| `maison`: Va voir le « logement fourni », la maison du garde-barrière. | `lettre` | aller à hd | retient aubrune.acte1.maison ; lance la scène la-maison-en-ruine | j. 2 | j. 2 |
| `pension`: Odette vous loge ce soir: passe à l'épicerie-pension. | `maison` | parler: dialogue odette-pension, nœud fin | retient aubrune.acte1.pension (au début) ; retient aubrune.acte1.pension | j. 2 | j. 2 |
| `pompe`: Débarbouille-toi à la pompe de la place. | `pension` | need_at_least (need=hygiene, value=59) | retient aubrune.acte1.pompe | j. 2 | j. 2 |
| `souper`: Va souper chez Odette, sous la tonnelle. | `pompe` | parler: dialogue odette-souper, nœud fin | retient aubrune.acte1.souper (au début) ; retient aubrune.acte1.souper | j. 2 | j. 2 |
| `nuit-pension`: Dors à la pension: deux lits à l'étage de l'épicerie, par l'escalier du fond de la cuisine. On se couche dès {coucher}. | `souper` | need_at_least (need=sleep, value=95) | retient aubrune.acte1.nuit-pension | j. 2 | j. 2 |
| `outils`: Basile prête des outils: passe à son atelier, de l'autre côté de la voie. | `nuit-pension` | fait aubrune.acte1.outils-recus | retient aubrune.acte1.outils (au début) ; retient aubrune.acte1.outils | j. 2 | j. 2 |
| `debroussailler`: Bêche en main, arrache les ronces de la maison: au pignon ouest et au jardin. | `outils` | harvested (objects=["ronces-maison-1","ronces-maison-2"]) | retient aubrune.acte1.debroussailler | j. 2 | j. 2 |
| `abattre`: Besace au dos, abats les deux chênes de la lisière et porte six bûches à Basile. | `besaces` | remettre 6 buche à basile | retient aubrune.acte1.abattre (au début) ; retient aubrune.acte1.abattre ; donne 8 planche | j. 2 | j. 2 |
| `besaces`: Solange a quelque chose pour vous, à la mercerie. | `outils` | bag_slots_at_least (slots=4) | retient aubrune.acte1.besaces (au début) ; retient aubrune.acte1.besaces | j. 2 | j. 2 |
| `toit` (à deux): Rejoins Basile à la maison avec les huit planches: le toit, à deux. | `abattre`, `debroussailler` | remettre 8 planche à basile | retient aubrune.acte1.toit (au début) ; retient aubrune.acte1.toit ; lance la scène le-toit | j. 2 | j. 2 |
| `graines`: Demande des graines à Odette pour le potager. | `debroussailler` | parler: dialogue odette-graines, nœud fin | retient aubrune.acte1.graines (au début) ; retient aubrune.acte1.graines | j. 2 | j. 2 |
| `potager`: Bêche le premier carré du potager, derrière la maison, et sème les radis. | `graines` | sown (objects=["potager"], crop=radis, count=1) | retient aubrune.acte1.potager (au début) ; retient aubrune.acte1.potager | j. 2 | j. 2 |
| `poules`: Odette a deux poules de trop. Va les chercher. | `potager` | parler: dialogue odette-poules, nœud fin | retient aubrune.acte1.poules (au début) ; retient aubrune.acte1.poules | j. 2 | j. 2 |
| `vente-odette`: Vends trois œufs à Odette. | `poules` | fait aubrune.acte1.vendu-odette | retient aubrune.acte1.vente-odette (au début) ; retient aubrune.acte1.vente-odette | j. 2 | j. 2 |
| `vente-achille`: Va voir si Achille paie vraiment « n'importe quoi ». | `vente-odette` | fait aubrune.acte1.vendu-achille | retient aubrune.acte1.vente-achille (au début) ; retient aubrune.acte1.vente-achille | j. 2 | j. 2 |
| `premiere-nuit`: Première nuit dans la maison: couchez-vous dans la pièce au toit neuf. | `toit`, `besaces`, `vente-achille` | voir la scène la-sonnerie-de-5h12 | retient aubrune.acte1.premiere-nuit (au début) ; retient aubrune.acte1.premiere-nuit | j. 2 | j. 2 |
| `reponse`: Raconte la nuit à Firmin. | `premiere-nuit` | parler: dialogue firmin-matin, nœud fin | retient aubrune.acte1.reponse (au début) ; retient aubrune.acte1.reponse ; retient aubrune.acte1.fini | j. 2 | j. 2 |

## La fête des barrières fleuries (`la-fete-des-barrieres-fleuries`)

side, donnée par firmin. Ouverte par: événement fete-des-barrieres-fleuries. Ouvre: rien.

### Les lisses en fleurs (`la-fete`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `ouverture`: C'est la fête des barrières fleuries: retrouve ta moitié au passage à niveau, Firmin vous y attend pour baisser les lisses. |  | voir la scène les-lisses-en-fleurs | retient aubrune.barrieres.ouverture (au début) ; retient aubrune.barrieres.ouverture | j. 13 | j. 13 |
| `bouquet`: Les lisses du garde attendent leurs fleurs: porte trois coquelicots à Firmin. Faute de fleurs, trois radis du potager. | `ouverture` | fait aubrune.barrieres.garniture | retient aubrune.barrieres.bouquet (au début) ; retient aubrune.barrieres.bouquet | j. 13 | j. 13 |
| `passage`: Qui passera en premier sous la barrière fleurie ? Décidez à deux, puis dis votre choix à Honorine. | `ouverture` | decision_is (decision=premier-passage, state=agreed) ; parler: dialogue honorine-premier-passage, nœud fin | retient aubrune.barrieres.passage (au début) ; retient aubrune.barrieres.passage | j. 13 | j. 13 |
| `levee`: À partir de 17 h, à deux au passage à niveau: relevez les lisses fleuries. La belle saison attend dessous. | `bouquet`, `passage` | voir la scène la-barriere-se-leve | retient aubrune.barrieres.levee (au début) ; retient aubrune.barrieres.levee ; give_recipe (recipe=omelette-aux-herbes) ; donne 1 omelette ; change_bond (villager=firmin, points=30, to=duo) ; change_bond (villager=honorine, points=20, to=duo) ; change_bond (villager=jeanne, points=20, to=duo) ; retient aubrune.barrieres.fini | j. 13 | j. 13 |

## La Nuit des lumignons (`la-nuit-des-lumignons`)

side, donnée par marthe. Ouverte par: événement nuit-des-lumignons. Ouvre: rien.

### Une lumière par âme (`la-fete`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `ouverture`: C'est la Nuit des lumignons: retrouve ta moitié sur le parvis, Marthe vous y attend avec la cire et les coquilles. |  | voir la scène la-cire-et-la-meche | retient aubrune.lumignons.ouverture (au début) ; retient aubrune.lumignons.ouverture | j. 27 | j. 27 |
| `coquilles`: Il manque des coquilles pour les lumignons des derniers arrivés: porte deux œufs à Marthe, sur le parvis. | `ouverture` | remettre 2 oeuf à marthe ; événement ["nuit-des-lumignons"] begun | retient aubrune.lumignons.coquilles (au début) ; retient aubrune.lumignons.coquilles | j. 27 | j. 27 |
| `pour-qui`: Pour qui brûlera le lumignon de la barrière ? Décidez à deux, puis dis votre choix à Marthe. | `ouverture` | decision_is (decision=lumignon-des-gardes, state=agreed) ; parler: dialogue marthe-pour-qui, nœud fin | retient aubrune.lumignons.pour-qui (au début) ; retient aubrune.lumignons.pour-qui | j. 27 | j. 27 |
| `allumage`: À la nuit, dès 20 h 30, à deux au passage à niveau: allumez votre lumignon à la lanterne du garde. | `coquilles`, `pour-qui` | voir la scène le-lumignon-de-la-barriere | retient aubrune.lumignons.allumage (au début) ; retient aubrune.lumignons.allumage ; give_plan (plan=lanterne) ; change_bond (villager=marthe, points=30, to=duo) ; change_bond (villager=firmin, points=20, to=duo) ; change_bond (villager=honorine, points=20, to=duo) ; retient aubrune.lumignons.fini | j. 27 | j. 27 |

## Le Concours de la soupe (`le-concours-de-la-soupe`)

side, donnée par honorine. Ouverte par: événement concours-de-la-soupe. Ouvre: rien.

### La louche des gardes (`la-fete`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `ouverture`: C'est le Concours de la soupe: retrouve ta moitié sur la place, deux marmites et une doyenne vous y attendent. |  | voir la scène les-marmites-de-la-place | retient aubrune.concours.ouverture (au début) ; retient aubrune.concours.ouverture | j. 41 | j. 41 |
| `marmite`: Honorine veut la soupe des gardes: Margot a le panier, la cuisinière est à la maison. Porte une soupe de légumes à Honorine. | `ouverture` | remettre 1 soupe-de-legumes à honorine ; événement ["concours-de-la-soupe"] begun | retient aubrune.concours.marmite (au début) ; retient aubrune.concours.marmite | j. 41 | j. 41 |
| `louche`: À qui la louche des gardes ? Vous n'avez pas goûté la même marmite: racontez-vous, décidez à deux, puis dis-le à Honorine. | `ouverture` | decision_is (decision=louche-des-gardes, state=agreed) ; parler: dialogue honorine-louche, nœud fin | retient aubrune.concours.louche (au début) ; retient aubrune.concours.louche | j. 41 | j. 41 |
| `palmares`: À partir de 17 h, à deux sur la place: Honorine proclame le palmarès, et le grand chaudron attend quatre bras. | `marmite`, `louche` | voir la scène tous-premiers | retient aubrune.concours.palmares (au début) ; retient aubrune.concours.palmares ; donne 2 soupe-aux-herbes ; give_money (amount=1000, to=duo) ; change_bond (villager=honorine, points=30, to=duo) ; change_bond (villager=odette, points=20, to=duo) ; change_bond (villager=colette, points=20, to=duo) ; change_bond (villager=berthe, points=20, to=duo) ; retient aubrune.concours.fini | j. 41 | j. 41 |

## La Veillée du premier train (`la-veillee-d-hiver`)

side, donnée par firmin. Ouverte par: événement veillee-du-premier-train. Ouvre: rien.

### Ceux qui veillent (`la-fete`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `ouverture`: C'est la Veillée du premier train: retrouve ta moitié sur le quai, Firmin vous y attend pour l'appel du registre. |  | voir la scène l-appel-du-registre | retient aubrune.premier-train.ouverture (au début) ; retient aubrune.premier-train.ouverture | j. 55 | j. 55 |
| `pommes`: La table du quai manque de dessert: Odette a des pommes d'hiver. Fais-en cuire deux au réchaud et porte-les à Colette. | `ouverture` | remettre 2 pomme-cuite à colette ; événement ["veillee-du-premier-train"] begun | retient aubrune.premier-train.pommes (au début) ; retient aubrune.premier-train.pommes | j. 55 | j. 55 |
| `devise`: Quelle devise sous la ligne de 5 h 12 ? Décidez à deux, puis dis votre choix à Firmin. | `ouverture` | decision_is (decision=devise-de-la-halte, state=agreed) ; parler: dialogue firmin-devise, nœud fin | retient aubrune.premier-train.devise (au début) ; retient aubrune.premier-train.devise | j. 55 | j. 55 |
| `lanterne`: À partir de 19 h, à deux sur le quai: levez la lanterne et sonnez la cloche, comme les gardes d'autrefois. | `pommes`, `devise` | voir la scène la-lanterne-et-la-cloche | retient aubrune.premier-train.lanterne (au début) ; retient aubrune.premier-train.lanterne ; donne 1 tourte-du-quai ; change_bond (villager=firmin, points=30, to=duo) ; change_bond (villager=ambroise, points=20, to=duo) ; change_bond (villager=colette, points=20, to=duo) ; retient aubrune.premier-train.fini | j. 55 | j. 55 |

## La minute d'écart (`la-minute-d-ecart`)

main, acte 2, donnée par firmin. Ouverte par: fin de le-train-de-5h12. Ouvre: ceux-qui-partent, la-baronne.

### Le règlement (`le-reglement`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `occupation`: Firmin a une idée pour t'occuper. Loin de la voie, de préférence. |  | parler: dialogue firmin-occupation, nœud fin | retient aubrune.acte2.occupation (au début) ; retient aubrune.acte2.occupation | j. 2 | j. 2 |
| `cuisine`: Porte six bûches à Basile, à la maison: il refait la cuisine, où dort le règlement. | `occupation` | remettre 6 buche à basile | retient aubrune.acte2.cuisine (au début) ; retient aubrune.acte2.cuisine ; lance la scène le-reglement-retrouve | j. 2 | j. 2 |
| `article-7`: Porte le règlement à Firmin, sur le quai. | `cuisine` | parler: dialogue firmin-reglement, nœud fin | retient aubrune.acte2.article-7 (au début) ; retient aubrune.acte2.article-7 ; retient aubrune.verrou.v2 ; ouvre la zone v | j. 2 | j. 2 |

### Quatre conditions (`la-halte-en-service`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `tranchee`: Dégage la voie vers l'ouest: suis les rails dans la tranchée, après la barrière. |  | aller à tw2 | retient aubrune.acte2.tranchee (au début) ; retient aubrune.acte2.tranchee | j. 2 | j. 2 |
| `wagon`: Un wagon dort sur la voie de garage. Va voir. | `tranchee` | aller à tw3 | retient aubrune.acte2.wagon (au début) ; retient aubrune.acte2.wagon ; lance la scène le-wagon-oublie | j. 2 | j. 2 |
| `frenes`: Trois frênes barrent la voie, trop gros pour ta hache. Mado, à la forge, saura quoi faire. | `wagon` | parler: dialogue mado-hache, nœud fin | retient aubrune.acte2.frenes (au début) ; retient aubrune.acte2.frenes | j. 2 | j. 2 |
| `hache-forgee`: Porte à Mado trois pierres des grèves et deux bûches: elle reforge ta hache. | `frenes` | remettre 3 pierre à mado ; remettre 2 buche à mado | retient aubrune.acte2.hache-forgee (au début) ; retient aubrune.acte2.hache-forgee ; reprend 1 hache ; donne 1 hache-forgee | j. 2 | j. 2 |
| `degager`: Hache forgée en main, retourne aux frênes et ouvre la voie. | `hache-forgee` | avoir 1 hache-forgee en main ; aller à tw3 | retient aubrune.acte2.degager (au début) ; retient aubrune.acte2.degager ; retient aubrune.verrou.v2b ; donne 4 buche | j. 2 | j. 2 |
| `semaphore`: Au bout de la voie: le poste d'aiguillage et son signal. | `degager` | aller à po | retient aubrune.acte2.semaphore (au début) ; retient aubrune.acte2.semaphore ; lance la scène le-semaphore-manchot | j. 2 | j. 2 |
| `bras`: Porte le bras du sémaphore à Mado, avec quatre bûches de frêne pour sa forge. | `semaphore` | remettre 4 buche à mado | retient aubrune.acte2.bras (au début) ; retient aubrune.acte2.bras | j. 2 | j. 2 |
| `leviers`: À deux au poste d'aiguillage: une personne aux leviers, l'autre au pied du signal. | `bras` | voir la scène les-leviers | retient aubrune.acte2.leviers (au début) ; lance la scène les-leviers (au début) ; retient aubrune.acte2.leviers | j. 2 | j. 2 |
| `pendule`: La pendule du quai est arrêtée. Demande à Firmin depuis quand. |  | parler: dialogue firmin-pendule, nœud fin | retient aubrune.acte2.pendule (au début) ; retient aubrune.acte2.pendule | j. 2 | j. 2 |
| `version-ambroise`: Ambroise, l'ancien régleur, vit au bout de la Grand-Route. Écoute sa version de « la minute ». | `pendule` | parler: dialogue ambroise-minute, nœud fin | retient aubrune.acte2.version-ambroise (au début) ; retient aubrune.acte2.version-ambroise | j. 2 | j. 2 |
| `version-firmin`: Retourne voir Firmin: il a sa version, lui aussi. | `version-ambroise` | parler: dialogue firmin-minute, nœud fin | retient aubrune.acte2.version-firmin (au début) ; retient aubrune.acte2.version-firmin | j. 2 | j. 2 |
| `odette-sait`: Deux têtes de mule, deux versions. Odette sait tout: demande-lui. | `version-firmin` | parler: dialogue odette-minute, nœud fin | retient aubrune.acte2.odette-sait (au début) ; retient aubrune.acte2.odette-sait | j. 2 | j. 2 |
| `oeuf`: Cuis un œuf au plat sur le réchaud de la maison, jaune entier, et montre-le à Honorine. | `odette-sait` | parler: dialogue honorine-oeuf, nœud fin | retient aubrune.acte2.oeuf (au début) ; retient aubrune.acte2.oeuf | j. 2 | j. 2 |
| `marthe-oeuf`: Porte l'œuf au plat à Marthe, « de la part d'Honorine ». Et regarde bien sa tête. | `oeuf` | remettre 1 oeuf-au-plat à marthe | retient aubrune.acte2.marthe-oeuf (au début) ; retient aubrune.acte2.marthe-oeuf | j. 2 | j. 2 |
| `confidence`: Raconte à Honorine la tête de Marthe: elle te doit une minute. | `marthe-oeuf` | parler: dialogue honorine-confidence, nœud fin | retient aubrune.acte2.confidence (au début) ; retient aubrune.acte2.confidence | j. 2 | j. 2 |
| `aveu-ambroise`: Dis à Ambroise ce que tu sais de l'ordre de la Compagnie. | `confidence` | parler: dialogue ambroise-aveu, nœud fin | retient aubrune.acte2.aveu-ambroise (au début) ; retient aubrune.acte2.aveu-ambroise | j. 2 | j. 2 |
| `aveu-firmin`: Dis à Firmin que la minute venait d'un ordre. | `confidence` | parler: dialogue firmin-aveu, nœud fin | retient aubrune.acte2.aveu-firmin (au début) ; retient aubrune.acte2.aveu-firmin ; give_entry (entry=air-valse-de-la-minute) | j. 2 | j. 2 |
| `lecon`: La commande veut du poisson. Achille pêche à ses heures: demande-lui une leçon, au fournil. |  | parler: dialogue achille-lecon, nœud fin | retient aubrune.acte2.lecon (au début) ; retient aubrune.acte2.lecon ; retient aubrune.verrou.v1 ; ouvre la zone r | j. 2 | j. 2 |
| `saule`: Suis la berge vers l'ouest: le saule est débité, le chemin de l'Île est ouvert. | `lecon` | aller à bw2 | retient aubrune.acte2.saule (au début) ; retient aubrune.acte2.saule | j. 2 | j. 2 |
| `fosse`: Passe les planches jusqu'à la fosse du bief, sur l'Île, et sors deux goujons pour Achille. | `saule` | remettre 2 goujon à achille | retient aubrune.acte2.fosse (au début) ; retient aubrune.acte2.fosse | j. 2 | j. 2 |
| `commande-jardin`: Pour la commande: six radis du potager et quatre œufs, à porter à Firmin sur le quai. |  | remettre 6 radis à firmin ; remettre 4 oeuf à firmin | retient aubrune.acte2.commande-jardin (au début) ; retient aubrune.acte2.commande-jardin | j. 2 | j. 4 |
| `commande-riviere`: Pour la commande: trois goujons, à porter à Firmin sur le quai. | `fosse` | remettre 3 goujon à firmin | retient aubrune.acte2.commande-riviere (au début) ; retient aubrune.acte2.commande-riviere | j. 2 | j. 2 |
| `commande-bois`: Pour la commande: cinq bûches bien fendues, à porter à Firmin sur le quai. | `degager` | remettre 5 buche à firmin | retient aubrune.acte2.commande-bois (au début) ; retient aubrune.acte2.commande-bois | j. 2 | j. 2 |

### Le premier train (`le-premier-train`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `telegraphe`: Quatre conditions sur quatre, ou presque: va le dire à Firmin. |  | parler: dialogue firmin-telegraphe, nœud fin | retient aubrune.acte2.telegraphe (au début) ; retient aubrune.acte2.telegraphe | j. 4 | j. 4 |
| `veille-du-train`: Le train est annoncé pour demain: une bonne nuit, puis une toilette au réveil (la pompe suffit). | `telegraphe` | need_at_least (need=sleep, value=80) ; need_at_least (need=hygiene, value=55) | retient aubrune.acte2.veille-du-train (au début) ; retient aubrune.acte2.veille-du-train | j. 4 | j. 4 |
| `le-train`: Le grand jour: en matinée, sur le quai, à deux, au pied de la pendule. | `veille-du-train` | voir la scène la-pendule-repart | retient aubrune.acte2.le-train (au début) ; retient aubrune.acte2.le-train | j. 4 | j. 4 |
| `rosalie`: La mécanicienne te fait signe depuis le quai: elle a quelque chose pour toi. | `le-train` | parler: dialogue rosalie-lettre, nœud fin | retient aubrune.acte2.rosalie (au début) ; retient aubrune.acte2.rosalie ; give_money (amount=2400) ; lance la scène la-deuxieme-lettre | j. 4 | j. 4 |
| `farce`: Une lettre d'É. Lacombe, postée avant-hier. Montre-la à Firmin. | `rosalie` | parler: dialogue firmin-farce, nœud fin | retient aubrune.acte2.farce (au début) ; retient aubrune.acte2.farce ; retient aubrune.acte2.fini ; retient aubrune.train.en-gare ; retient aubrune.decor.cafe-ouvert ; retient aubrune.decor.ecole-ouverte | j. 4 | j. 4 |

## Ceux qui partent (`ceux-qui-partent`)

main, acte 3, donnée par firmin. Ouverte par: fin de la-minute-d-ecart. Ouvre: la-fanfare-de-la-halte, la-guerre-de-la-soupe, la-robe-et-la-cloche, le-fantome-du-moulin, les-lettres-en-retard.

### Il reste la cave (`la-cave`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `chambre`: « Il reste la cave. » La maison n'en a pas. Demande à Basile, qui la refait pièce par pièce. |  | parler: dialogue basile-chambre, nœud fin | retient aubrune.acte3.chambre (au début) ; retient aubrune.acte3.chambre ; retient aubrune.verrou.v5 ; retient aubrune.verrou.v6 ; ouvre la zone c | j. 4 | j. 4 |
| `coupe`: Monte à la coupe de Basile, sur la Côte, et rapporte-lui huit bûches pour le plancher de la chambre. | `chambre` | remettre 8 buche à basile | retient aubrune.acte3.coupe (au début) ; retient aubrune.acte3.coupe | j. 4 | j. 4 |
| `trappe`: À deux dans la chambre: Basile lève le vieux plancher. | `coupe` | voir la scène la-trappe | retient aubrune.acte3.trappe (au début) ; lance la scène la-trappe (au début) ; retient aubrune.acte3.trappe | j. 4 | j. 4 |
| `registre`: Montre le registre de nuit à Firmin. Surtout les six dernières semaines. | `trappe` | parler: dialogue firmin-registre, nœud fin | retient aubrune.acte3.registre (au début) ; retient aubrune.acte3.registre | j. 4 | j. 4 |

### La lueur (`la-lueur`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `lucie`: Une lueur, ça se photographie. La factrice a un appareil et pas une minute: tente ta chance. |  | parler: dialogue lucie-veille, nœud fin | retient aubrune.acte3.lucie (au début) ; retient aubrune.acte3.lucie | j. 4 | j. 4 |
| `pose-longue`: Veille jusqu'à 5 h 12, à la barrière, avec Lucie et son appareil sur pied. | `lucie` | voir la scène la-pose-longue | retient aubrune.acte3.pose-longue (au début) ; retient aubrune.acte3.pose-longue | j. 4 | j. 4 |
| `developpement`: Au matin, retrouve Lucie sur la place: la photo est développée. | `pose-longue` | parler: dialogue lucie-photo, nœud fin | retient aubrune.acte3.developpement (au début) ; retient aubrune.acte3.developpement ; lance la scène des-fenetres | j. 4 | j. 4 |
| `tirage`: Montre la photo à Firmin. | `developpement` | parler: dialogue firmin-photo, nœud fin | retient aubrune.acte3.tirage (au début) ; retient aubrune.acte3.tirage ; retient aubrune.verrou.v8 ; ouvre la zone t | j. 4 | j. 4 |

### Vingt âmes (`vingt-ames`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `compte`: Vingt âmes au registre de la halte: demande à Firmin où en est le compte. |  | parler: dialogue firmin-compte, nœud fin | retient aubrune.acte3.compte (au début) ; retient aubrune.acte3.compte | j. 4 | j. 4 |
| `nuit-du-train`: Le train des cinq est annoncé pour demain: va dormir. | `compte` | need_at_least (need=sleep, value=95) | retient aubrune.acte3.nuit-du-train (au début) ; retient aubrune.acte3.nuit-du-train | j. 4 | j. 4 |
| `train-des-cinq`: En matinée, à deux sur le quai: le deuxième train amène cinq âmes. | `nuit-du-train` | voir la scène le-train-des-cinq | retient aubrune.acte3.train-des-cinq (au début) ; retient aubrune.acte3.train-des-cinq | j. 4 | j. 4 |
| `gue`: Paulin ne signera pas tant que sa charrette ne passe pas le gué: porte-lui six pierres plates. | `train-des-cinq` | remettre 6 pierre à paulin | retient aubrune.acte3.gue (au début) ; retient aubrune.acte3.gue ; retient aubrune.verrou.v3 ; retient aubrune.verrou.v9 ; ouvre la zone f ; retient aubrune.decor.gue-refait | j. 4 | j. 4 |
| `moulin`: Berthe signera quand sa meule aura tourné: ouvre la vanne du bief, au bout de l'Île, à l'ouest. | `train-des-cinq` | aller à v1 | retient aubrune.acte3.moulin (au début) ; retient aubrune.acte3.moulin ; retient aubrune.decor.moulin-tourne | j. 4 | j. 4 |
| `farine`: La roue tourne ! Retourne voir Berthe, dans la cour du moulin. | `moulin` | parler: dialogue berthe-farine, nœud fin | retient aubrune.acte3.farine (au début) ; retient aubrune.acte3.farine | j. 4 | j. 4 |
| `leon`: Firmin exige « toute âme sachant l'heure ». Léon a onze ans: va voir s'il la sait. | `train-des-cinq` | parler: dialogue leon-heure, nœud fin | retient aubrune.acte3.leon (au début) ; retient aubrune.acte3.leon | j. 4 | j. 4 |
| `pari`: Il lui faut quelqu'un de sa taille. Jeanne parie sur tout: propose-lui un pari. | `leon` | parler: dialogue jeanne-pari, nœud fin | retient aubrune.acte3.pari (au début) ; retient aubrune.acte3.pari ; lance la scène midi-moins-dix | j. 4 | j. 4 |
| `registre-plein`: Les signatures y sont: porte le registre de la halte à Firmin. | `gue`, `farine`, `pari` | parler: dialogue firmin-vingt, nœud fin | retient aubrune.acte3.registre-plein (au début) ; retient aubrune.acte3.registre-plein | j. 4 | j. 4 |
| `lumignon`: « Pour ceux qui partent »: demande à Marthe, sur le parvis, ce qu'était ce lumignon à la barrière. |  | parler: dialogue marthe-lumignon, nœud fin | retient aubrune.acte3.lumignon (au début) ; retient aubrune.acte3.lumignon ; retient aubrune.verrou.v7 | j. 4 | j. 4 |
| `dalle`: Monte au cimetière par la rue de l'Église et lis la dalle des Lacombe. | `lumignon` | aller à ci | retient aubrune.acte3.dalle (au début) ; retient aubrune.acte3.dalle ; lance la scène la-dalle-des-lacombe | j. 4 | j. 4 |
| `marthe-manque`: Dis à Marthe ce qui manque sur la dalle. | `dalle` | parler: dialogue marthe-manque, nœud fin | retient aubrune.acte3.marthe-manque (au début) ; retient aubrune.acte3.marthe-manque ; donne 1 bouture-de-rosier | j. 4 | j. 4 |
| `honorine-prix`: Demande à Honorine si elle a vraiment vu le train de 5 h 12. | `marthe-manque` | parler: dialogue honorine-anes, nœud fin | retient aubrune.acte3.honorine-prix (au début) ; retient aubrune.acte3.honorine-prix | j. 4 | j. 4 |
| `repas`: Quand la maison du garde aura sa cuisine (devis chez Basile), un pot-au-feu à deux: légumes des Delmas, bœuf d'Odette. Porte-le à Colette, au café. | `honorine-prix`, `gue` | fait aubrune.maison-du-garde.cuisine ; remettre 1 pot-au-feu à colette | retient aubrune.acte3.repas (au début) ; retient aubrune.acte3.repas ; lance la scène dos-a-dos | j. 4 | j. 4 |
| `le-train-d-honorine`: La marmite est vide: Honorine te doit un train. | `repas` | parler: dialogue honorine-train, nœud fin | retient aubrune.acte3.le-train-d-honorine (au début) ; retient aubrune.acte3.le-train-d-honorine | j. 4 | j. 4 |

### La halte de nuit (`la-halte-de-nuit`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `jeanne`: Le verre de la lanterne: Jeanne connaît la cachette d'Émile, au bout de la ligne morte. |  | parler: dialogue jeanne-cachette, nœud fin | retient aubrune.acte3.jeanne (au début) ; retient aubrune.acte3.jeanne ; retient aubrune.acte3.guide | j. 4 | j. 4 |
| `grille`: Suis la ligne morte vers l'est et ouvre la grille de la Compagnie avec la clé de Firmin. | `jeanne` | aller à te1 | retient aubrune.acte3.grille (au début) ; retient aubrune.acte3.grille | j. 4 | j. 4 |
| `guerite`: Continue le long de la courbe, jusqu'à la guérite du cantonnier. | `grille` | aller à te2 | retient aubrune.acte3.guerite (au début) ; retient aubrune.acte3.guerite ; lance la scène la-guerite | j. 4 | j. 4 |
| `tunnel`: Le portail du tunnel est au bout de la courbe. Entre, jusqu'à la première niche. | `guerite` | aller à tu1 | retient aubrune.acte3.tunnel (au début) ; retient aubrune.acte3.tunnel ; give_entry (entry=lampe-de-mineur) | j. 4 | j. 4 |
| `cachette`: Au fond du tunnel, à deux: la cachette d'Émile. | `tunnel` | voir la scène la-cachette-d-emile | retient aubrune.acte3.cachette (au début) ; lance la scène la-cachette-d-emile (au début) ; retient aubrune.acte3.cachette ; give_entry (entry=horaire-de-1987) | j. 4 | j. 4 |
| `belvedere`: Tire le verrou de l'escalier de service et monte au belvédère de l'Éperon. | `cachette` | aller à bv | retient aubrune.acte3.belvedere (au début) ; retient aubrune.acte3.belvedere ; lance la scène vu-d-en-haut | j. 4 | j. 4 |
| `sertir`: Redescends par le cimetière et porte le verre à Mado: elle le sertira dans la lanterne. | `belvedere` | parler: dialogue mado-sertir, nœud fin | retient aubrune.acte3.sertir (au début) ; retient aubrune.acte3.sertir ; retient aubrune.lanterne.prete | j. 4 | j. 4 |
| `heure-juste`: La cloche doit sonner à l'heure juste: demande à Ambroise de combien elle se trompe. |  | parler: dialogue ambroise-cloche, nœud fin | retient aubrune.acte3.heure-juste (au début) ; retient aubrune.acte3.heure-juste | j. 4 | j. 4 |
| `marthe-sonne`: Porte à Marthe l'heure certifiée par Ambroise. | `heure-juste` | parler: dialogue marthe-heure, nœud fin | retient aubrune.acte3.marthe-sonne (au début) ; retient aubrune.acte3.marthe-sonne ; retient aubrune.cloche.juste | j. 4 | j. 4 |
| `saindoux`: La barrière grince depuis trente ans: demande de la graisse à Odette. |  | parler: dialogue odette-saindoux, nœud fin | retient aubrune.acte3.saindoux (au début) ; retient aubrune.acte3.saindoux | j. 4 | j. 4 |
| `repetition`: Répétition générale, à deux: une personne à la barrière, l'autre au bout du quai, lanterne en main. | `sertir`, `marthe-sonne`, `saindoux` | voir la scène la-repetition | retient aubrune.acte3.repetition (au début) ; lance la scène la-repetition (au début) ; retient aubrune.acte3.repetition | j. 4 | j. 4 |

### 5 h 12 (`cinq-heures-douze`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `veillee`: Cette nuit, à 5 h 12: une personne à la barrière, l'autre à la lanterne. Ne dormez pas trop loin. |  | voir la scène l-autorail-creme | retient aubrune.acte3.veillee (au début) ; retient aubrune.acte3.veillee ; give_entry (entry=air-sonnerie-de-5h12) | j. 4 | j. 4 |
| `matin`: Au matin, va voir Firmin sur le quai. Il a la tête de quelqu'un qui n'a pas dormi non plus. | `veillee` | parler: dialogue firmin-apres, nœud fin | retient aubrune.acte3.matin (au début) ; retient aubrune.acte3.matin ; retient aubrune.decor.montre-remontee ; lance la scène la-veillee-du-premier-train | j. 4 | j. 4 |
| `troisieme-lettre`: Lucie te cherche partout: elle a une lettre pour toi, postée à Hautefonte. | `matin` | parler: dialogue lucie-lettre, nœud fin | retient aubrune.acte3.troisieme-lettre (au début) ; retient aubrune.acte3.troisieme-lettre | j. 4 | j. 4 |
| `depart`: Quand vous serez prêts: sur le quai, à deux, à 5 h 12, cartes de ligne en poche. Le train s'arrête. | `troisieme-lettre` | voir la scène en-voiture | retient aubrune.acte3.depart (au début) ; retient aubrune.acte3.depart | j. 4 | j. 4 |

## La Baronne (`la-baronne`)

side, donnée par achille. Ouverte par: fin de la-minute-d-ecart. Ouvre: rien.

### Trois générations (`trois-generations`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `legende`: Achille a parlé d'une perche qu'on appelle la Baronne. Demande-lui toute l'histoire, au fournil. |  | parler: dialogue achille-baronne, nœud fin | retient aubrune.baronne.legende (au début) ; retient aubrune.baronne.legende | j. 4 | j. 4 |
| `heure`: L'heure de la Baronne: Jeanne traîne au bief et note tout. Fais-la parler. | `legende` | parler: dialogue jeanne-baronne, nœud fin | retient aubrune.baronne.heure (au début) ; retient aubrune.baronne.heure | j. 4 | j. 4 |
| `appat`: L'appât de la Baronne: le café a tout vu passer. Demande à Colette. | `legende` | parler: dialogue colette-baronne, nœud fin | retient aubrune.baronne.appat (au début) ; retient aubrune.baronne.appat | j. 4 | j. 4 |
| `goujons`: Deux goujons du ponton, un par ligne: pêche-les au ponton de la berge et montre-les à Achille. Garde-les: ce sont les appâts. | `heure`, `appat` | parler: dialogue achille-goujons-merci, nœud a2 | retient aubrune.baronne.goujons (au début) ; retient aubrune.baronne.goujons | j. 4 | j. 4 |

### La touche (`la-touche`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `affut`: Ce soir, entre 19 h et 21 h, à deux à la fosse du bief: l'un à la canne amorcée d'un goujon, l'autre à l'épuisette. |  | fait aubrune.baronne.sortie | retient aubrune.baronne.affut (au début) ; retient aubrune.baronne.affut ; lance la scène la-baronne-alliance | j. 4 | j. 4 |
| `decision`: La Baronne attend dans l'épuisette. Décidez à deux, puis dis à Achille: à l'eau, ou au café ? | `affut` | decision_is (decision=baronne, state=agreed) ; parler: dialogue achille-decision, nœud fin | retient aubrune.baronne.decision (au début) ; retient aubrune.baronne.decision | j. 4 | j. 4 |
| `epilogue`: Va raconter la fin de l'histoire à Colette: son mur attend depuis 1934. | `decision` | parler: dialogue colette-epilogue | retient aubrune.baronne.epilogue (au début) ; retient aubrune.baronne.epilogue ; change_bond (villager=achille, points=50, to=duo) ; change_bond (villager=colette, points=20, to=duo) ; change_bond (villager=jeanne, points=20, to=duo) ; retient aubrune.baronne.fini ; give_recipe (recipe=perche-meuniere) | j. 4 | j. 4 |

## La fanfare de la halte (`la-fanfare-de-la-halte`)

side, donnée par armand. Ouverte par: ceux-qui-partent / matin. Ouvre: rien.

### Trois instruments (`trois-instruments`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `idee`: Armand a trouvé un vieux cahier dans les archives de l'école. Il a une idée, et il n'ose pas la dire fort. |  | parler: dialogue armand-fanfare, nœud fin | retient aubrune.fanfare.idee (au début) ; retient aubrune.fanfare.idee | j. 4 | j. 4 |
| `bugle`: Le bugle: demande-le à Barnabé, à la coupe le jour, à la forge le soir. | `idee` | parler: dialogue barnabe-bugle, nœud fin | retient aubrune.fanfare.bugle (au début) ; retient aubrune.fanfare.bugle | j. 4 | j. 4 |
| `caisse`: La grosse caisse sert de bac à charbon chez Mado: échange-la contre trois pierres de la grève. | `idee` | remettre 3 pierre à mado | retient aubrune.fanfare.caisse (au début) ; retient aubrune.fanfare.caisse | j. 4 | j. 4 |
| `trombone`: Le trombone dort au fond de la fosse du bief depuis 1986: allez-y à deux, de jour, canne en main. | `idee` | voir la scène le-trombone-du-bief | retient aubrune.fanfare.trombone (au début) ; retient aubrune.fanfare.trombone | j. 4 | j. 4 |
| `boutons`: Solange recoud la peau de la caisse, et veut des boutons dorés: déterre deux vieilles pièces à la bêche. | `caisse` | remettre 2 vieille-piece à solange | retient aubrune.fanfare.boutons (au début) ; retient aubrune.fanfare.boutons | j. 4 | j. 4 |

### La répétition (`la-repetition`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `repetition`: Répétition devant l'école, à deux, pendant la classe: Armand distribue triangle et cymbales. |  | voir la scène la-repetition-de-la-fanfare | retient aubrune.fanfare.repetition (au début) ; retient aubrune.fanfare.repetition ; give_entry (entry=air-canon-de-la-repetition) | j. 4 | j. 4 |
| `nuit`: Le concert est pour demain: va dormir, les cymbales sous l'oreiller. | `repetition` | need_at_least (need=sleep, value=95) | retient aubrune.fanfare.nuit (au début) ; retient aubrune.fanfare.nuit | j. 4 | j. 4 |

### Le trac (`le-trac`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `trac`: Le train est annoncé et personne n'a vu le chef. Solange fait les cent pas devant la mercerie. |  | parler: dialogue solange-chef-disparu, nœud fin | retient aubrune.fanfare.trac (au début) ; retient aubrune.fanfare.trac | j. 4 | j. 4 |
| `lavoir`: Cherche Armand là où il dirige quand il se croit seul: au lavoir, entre la place et la halte. | `trac` | aller à lv | retient aubrune.fanfare.lavoir (au début) ; retient aubrune.fanfare.lavoir ; lance la scène le-chef-des-grenouilles | j. 4 | j. 4 |
| `concert`: En journée, à deux sur le quai: le train entre en gare, et la fanfare l'attend. | `lavoir` | voir la scène le-concert-du-quai | retient aubrune.fanfare.concert (au début) ; retient aubrune.fanfare.concert ; give_money (amount=1000, to=duo) ; change_bond (villager=armand, points=50, to=duo) ; change_bond (villager=solange, points=30, to=duo) ; change_bond (villager=barnabe, points=30, to=duo) ; retient aubrune.fanfare.fini ; give_entry (entry=air-marche-de-la-halte) ; donne 1 cornet ; donne 3 graines-oeillet | j. 4 | j. 4 |

## La guerre de la soupe (`la-guerre-de-la-soupe`)

side, donnée par odette. Ouverte par: ceux-qui-partent / repas. Ouvre: rien.

### Deux marmites (`deux-marmites`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `vexee`: Odette a appris pour le pot-au-feu cuisiné au café. Va la voir à l'épicerie. Prépare-toi. |  | parler: dialogue odette-vexee, nœud fin | retient aubrune.soupe.vexee (au début) ; retient aubrune.soupe.vexee ; give_recipe (recipe=tomates-farcies) | j. 4 | j. 4 |
| `defi`: Porte le défi d'Odette à Colette, au café: deux marmites sur la place, et le bourg vote. | `vexee` | parler: dialogue colette-defi, nœud fin | retient aubrune.soupe.defi (au début) ; retient aubrune.soupe.defi | j. 4 | j. 4 |
| `radis`: Pour la marmite d'Odette: quatre radis du potager, avec leurs fanes. Une paire de bras par marmite. | `defi` | remettre 4 radis à odette | retient aubrune.soupe.radis (au début) ; retient aubrune.soupe.radis | j. 4 | j. 4 |
| `truite`: Pour la marmite de Colette: une truite, pêchée à l'aval, là où la berge tourne. | `defi` | remettre 1 truite à colette | retient aubrune.soupe.truite (au début) ; retient aubrune.soupe.truite ; give_recipe (recipe=truite-grillee) | j. 4 | j. 4 |

### Le sel (`le-sel`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `nuit`: Les deux marmites mijotent dehors toute la nuit: va dormir, le bourg goûtera demain. |  | need_at_least (need=sleep, value=95) | retient aubrune.soupe.nuit (au début) ; retient aubrune.soupe.nuit | j. 4 | j. 4 |
| `sel-odette`: Au matin, Odette hurle sous sa tonnelle. Va voir ce qu'elle a trouvé dans sa marmite. | `nuit` | parler: dialogue odette-sel, nœud fin | retient aubrune.soupe.sel-odette (au début) ; retient aubrune.soupe.sel-odette | j. 4 | j. 4 |
| `sel-colette`: Au matin, Colette fait la grimace sur sa terrasse. Va goûter. Ou plutôt, ne goûte pas. | `nuit` | parler: dialogue colette-sel, nœud fin | retient aubrune.soupe.sel-colette (au début) ; retient aubrune.soupe.sel-colette | j. 4 | j. 4 |
| `guet`: Cette nuit, dès 22 h 30: une personne sous la tonnelle d'Odette, l'autre à la terrasse du café. Et parlez-vous. | `sel-odette`, `sel-colette` | voir la scène la-main-dans-le-sel | retient aubrune.soupe.guet (au début) ; retient aubrune.soupe.guet | j. 4 | j. 4 |

### Quatre mains (`quatre-mains`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `aveu`: Honorine t'attend chez elle, au bout de la Grand-Route. Pas un mot aux cuisinières. |  | parler: dialogue honorine-sel, nœud fin | retient aubrune.soupe.aveu (au début) ; retient aubrune.soupe.aveu | j. 4 | j. 4 |
| `legumes`: Les légumes du cahier poussent à la ferme: demande-les à Margot, de la part d'Honorine. | `aveu` | parler: dialogue margot-legumes, nœud fin | retient aubrune.soupe.legumes (au début) ; retient aubrune.soupe.legumes | j. 4 | j. 4 |
| `soupe-colette`: Cuisine la soupe du cahier à la cuisinière de la maison, et porte une marmite à Colette. | `legumes` | remettre 1 soupe-de-legumes à colette | retient aubrune.soupe.soupe-colette (au début) ; retient aubrune.soupe.soupe-colette | j. 4 | j. 4 |
| `soupe-odette`: Cuisine la soupe du cahier à la cuisinière de la maison, et porte une marmite à Odette. | `legumes` | remettre 1 soupe-de-legumes à odette | retient aubrune.soupe.soupe-odette (au début) ; retient aubrune.soupe.soupe-odette | j. 4 | j. 4 |
| `concours`: Entre 11 h et 15 h, à deux sur la place: les deux marmites sortent, et tout le bourg a faim. | `soupe-colette`, `soupe-odette` | voir la scène la-soupe-a-quatre-mains | retient aubrune.soupe.concours (au début) ; retient aubrune.soupe.concours ; donne 2 soupe-de-legumes ; give_money (amount=800, to=duo) ; change_bond (villager=odette, points=40, to=duo) ; change_bond (villager=colette, points=40, to=duo) ; change_bond (villager=honorine, points=30, to=duo) ; retient aubrune.soupe.fini ; give_entry (entry=air-chanson-des-marmites) | j. 4 | j. 4 |

## La robe et la cloche (`la-robe-et-la-cloche`)

side, donnée par marthe. Ouverte par: ceux-qui-partent / marthe-sonne. Ouvre: rien.

### La Fêlée (`la-felee`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `felee`: Marthe est contrariée: une cloche sonne sans elle. Va la voir sur le parvis. |  | parler: dialogue marthe-felee, nœud fin | retient aubrune.robe.felee (au début) ; retient aubrune.robe.felee | j. 4 | j. 4 |
| `honorine`: Marthe accuse sa sœur. Va demander à Honorine ce qu'elle fait de ses nuits. | `felee` | parler: dialogue honorine-cloche, nœud fin | retient aubrune.robe.honorine (au début) ; retient aubrune.robe.honorine | j. 4 | j. 4 |
| `version`: Quarante ans de brouille pour une robe: demande à Marthe sa version. Elle est courte. | `honorine` | parler: dialogue marthe-robe, nœud fin | retient aubrune.robe.version (au début) ; retient aubrune.robe.version | j. 4 | j. 4 |
| `guet`: Cette nuit, de 22 h à 1 h, à deux sur le parvis: la Fêlée sonne toute seule, et Marthe veut un constat. | `version` | voir la scène la-felee-sonne | retient aubrune.robe.guet (au début) ; retient aubrune.robe.guet | j. 4 | j. 4 |

### Le clocher (`le-clocher`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `clocher`: Au jour, à deux: par la nef et l'échelle du sonneur, jusqu'à la chambre des cloches. |  | voir la scène la-robe-dans-le-clocher | retient aubrune.robe.clocher (au début) ; lance la scène la-robe-dans-le-clocher (au début) ; retient aubrune.robe.clocher | j. 4 | j. 4 |
| `jeanne`: Une ficelle, des miettes de biscuit, deux enfants qui regardent ailleurs: va parler à Jeanne. | `clocher` | parler: dialogue jeanne-ficelle, nœud fin | retient aubrune.robe.jeanne (au début) ; retient aubrune.robe.jeanne | j. 4 | j. 4 |
| `mot-marthe`: Porte à Marthe le mot de sa mère, trouvé sur la robe. | `jeanne` | parler: dialogue marthe-mot, nœud fin | retient aubrune.robe.mot-marthe (au début) ; retient aubrune.robe.mot-marthe | j. 4 | j. 4 |
| `mot-honorine`: Porte à Honorine le mot de sa mère, trouvé sur la robe. | `jeanne` | parler: dialogue honorine-mot, nœud fin | retient aubrune.robe.mot-honorine (au début) ; retient aubrune.robe.mot-honorine | j. 4 | j. 4 |

### La coulée (`la-coulee`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `bois`: Un prétexte pour les réunir: refondre la Fêlée. Mado demande quatre bûches pour un feu de deux jours. |  | remettre 4 buche à mado | retient aubrune.robe.bois (au début) ; retient aubrune.robe.bois | j. 4 | j. 4 |
| `coulee`: En journée, à deux à l'enclume de la forge: une personne au soufflet, l'autre à la louche. Les sœurs donnent la note. | `bois` | voir la scène la-coulee | retient aubrune.robe.coulee (au début) ; retient aubrune.robe.coulee ; change_bond (villager=marthe, points=50, to=duo) ; change_bond (villager=honorine, points=50, to=duo) ; change_bond (villager=mado, points=20, to=duo) ; change_bond (villager=jeanne, points=20, to=duo) ; change_bond (villager=leon, points=20, to=duo) ; retient aubrune.robe.fini ; give_entry (entry=air-carillon-des-deux-soeurs) ; donne 2 griffes-de-muguet ; donne 1 cadre-portrait | j. 4 | j. 4 |

## Le fantôme du moulin (`le-fantome-du-moulin`)

side, donnée par berthe. Ouverte par: ceux-qui-partent / registre-plein. Ouvre: rien.

### Onze kilos de farine (`onze-kilos`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `farine`: Berthe a fini de compter sa farine. Va la voir dans la cour du moulin, et parle fort: la meule est jalouse. |  | parler: dialogue berthe-fantome, nœud fin | retient aubrune.fantome.farine (au début) ; retient aubrune.fantome.farine | j. 4 | j. 4 |
| `leon`: Léon jure qu'il a vu un géant pâle. Fais-le parler: au pré le matin, sur la place l'après-midi. | `farine` | parler: dialogue leon-geant, nœud fin | retient aubrune.fantome.leon (au début) ; retient aubrune.fantome.leon | j. 4 | j. 4 |
| `jeanne`: Jeanne aussi a vu quelque chose au moulin. Elle a sûrement un carnet là-dessus. | `farine` | parler: dialogue jeanne-geant, nœud fin | retient aubrune.fantome.jeanne (au début) ; retient aubrune.fantome.jeanne | j. 4 | j. 4 |
| `mures`: Le tarif des témoins: quatre poignées de mûres pour Léon, cueillies aux ronces de la tranchée. | `leon`, `jeanne` | remettre 4 mures à leon | retient aubrune.fantome.mures (au début) ; retient aubrune.fantome.mures | j. 4 | j. 15 |

### Deux nuits de guet (`deux-nuits`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `premier-guet`: Cette nuit, de 23 h à 2 h, à deux dans la cour du moulin, à la cachette de Léon. Pas un bruit. |  | voir la scène le-geant-pale | retient aubrune.fantome.premier-guet (au début) ; retient aubrune.fantome.premier-guet | j. 15 | j. 15 |
| `piste`: Au jour, suis les pas blancs: le portail, le chemin du Moulin, la Grand-Route. Ils mènent bien quelque part. | `premier-guet` | aller à gr6 | retient aubrune.fantome.piste (au début) ; retient aubrune.fantome.piste ; lance la scène les-pas-blancs | j. 15 | j. 15 |
| `mado`: Mado rit trop fort, et elle cache un torchon. Demande-lui gentiment. | `piste` | parler: dialogue mado-pas-blancs, nœud fin | retient aubrune.fantome.mado (au début) ; retient aubrune.fantome.mado | j. 15 | j. 15 |
| `second-guet`: Cette nuit, de 23 h à 2 h, retour au moulin à deux: une personne à la porte, l'autre au portillon. En douceur. | `mado` | voir la scène la-main-dans-la-pate | retient aubrune.fantome.second-guet (au début) ; retient aubrune.fantome.second-guet | j. 15 | j. 15 |

### La tête haute (`la-tete-haute`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `parrain`: Berthe l'a dit: on l'envoie chez un boulanger. Parle de Barnabé à Achille, au fournil. |  | parler: dialogue achille-apprenti, nœud fin | retient aubrune.fantome.parrain (au début) ; retient aubrune.fantome.parrain ; give_recipe (recipe=pain-perdu) | j. 15 | j. 15 |
| `tablier`: Barnabé fait les cent pas près du fournil sans oser entrer. Porte-lui la réponse d'Achille. | `parrain` | parler: dialogue barnabe-tablier, nœud fin | retient aubrune.fantome.tablier (au début) ; retient aubrune.fantome.tablier ; lance la scène la-tete-haute ; give_entry (entry=air-chant-de-la-coupe) | j. 15 | j. 15 |
| `brioche`: Va dire à Berthe où dort son fantôme, maintenant. Elle a quelque chose pour toi. | `tablier` | parler: dialogue berthe-brioche, nœud fin | retient aubrune.fantome.brioche (au début) ; retient aubrune.fantome.brioche ; change_bond (villager=berthe, points=60, to=duo) ; change_bond (villager=barnabe, points=40, to=duo) ; change_bond (villager=leon, points=10, to=duo) ; change_bond (villager=jeanne, points=10, to=duo) ; retient aubrune.fantome.fini | j. 15 | j. 15 |

## Les lettres en retard (`les-lettres-en-retard`)

side, donnée par lucie. Ouverte par: ceux-qui-partent / registre. Ouvre: rien.

### La consigne (`la-consigne`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `consigne`: Lucie a trouvé une ligne étrange au registre de la Poste. Va la voir: sur la place le matin, à sa grille ensuite. |  | parler: dialogue lucie-consigne, nœud fin | retient aubrune.lettres.consigne (au début) ; retient aubrune.lettres.consigne | j. 4 | j. 4 |
| `franc`: Firmin exige son « franc de garde »: déterre une vieille pièce à la bêche, aux fouilles du talus, et porte-la-lui. | `consigne` | remettre 1 vieille-piece à firmin | retient aubrune.lettres.franc (au début) ; retient aubrune.lettres.franc | j. 4 | j. 4 |
| `sac`: À deux dans la halte, au guichet: une personne au casier, l'autre au registre. Le sac attend depuis trente ans. | `franc` | voir la scène le-sac-postal | retient aubrune.lettres.sac (au début) ; lance la scène le-sac-postal (au début) ; retient aubrune.lettres.sac | j. 4 | j. 4 |

### Six lettres (`six-lettres`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `basile`: Le pli de B. Cornu: rends-le à Basile, à son atelier. C'est lui qui dit si sa lettre part encore. |  | parler: dialogue basile-lettre, nœud fin | retient aubrune.lettres.basile (au début) ; retient aubrune.lettres.basile | j. 4 | j. 4 |
| `odette`: Basile a dit « porte-la »: remets ses quatre pages à Odette. Trente ans de retard, pas un jour de plus. | `basile` | parler: dialogue odette-lettre, nœud fin | retient aubrune.lettres.odette (au début) ; retient aubrune.lettres.odette ; donne 2 plants-de-violette | j. 4 | j. 4 |
| `marthe`: Le pli de M. Bousquet: rends-le à Marthe, sur le parvis. |  | parler: dialogue marthe-dette, nœud fin | retient aubrune.lettres.marthe (au début) ; retient aubrune.lettres.marthe | j. 4 | j. 4 |
| `interets`: Honorine veut ses intérêts: quatre poignées de mûres, cueillies aux ronces de la tranchée. | `marthe` | remettre 4 mures à honorine | retient aubrune.lettres.interets (au début) ; retient aubrune.lettres.interets | j. 4 | j. 15 |
| `recu`: Porte à Marthe le reçu de sa sœur. Et regarde bien sa tête. | `interets` | parler: dialogue marthe-recu, nœud fin | retient aubrune.lettres.recu (au début) ; retient aubrune.lettres.recu | j. 15 | j. 15 |
| `colette`: Le pli de L. Lafon est adressé à une pensionnaire de quatorze ans: Colette, aujourd'hui au café. |  | parler: dialogue colette-recette, nœud fin | retient aubrune.lettres.colette (au début) ; retient aubrune.lettres.colette | j. 4 | j. 4 |
| `oeufs`: Colette refait la tarte de sa mère: il lui manque deux œufs. Ton poulailler en a. | `colette` | remettre 2 oeuf à colette | retient aubrune.lettres.oeufs (au début) ; retient aubrune.lettres.oeufs ; give_recipe (recipe=tarte-aux-pommes) | j. 4 | j. 4 |
| `firmin`: Le pli de F. Lacombe à la Direction: rends-le à Firmin. Doucement. |  | parler: dialogue firmin-mutation, nœud fin | retient aubrune.lettres.firmin (au début) ; retient aubrune.lettres.firmin | j. 4 | j. 4 |
| `achille`: « Achille, 8 ans, au Père Noël »: rends sa lettre au boulanger. |  | parler: dialogue achille-noel, nœud fin | retient aubrune.lettres.achille (au début) ; retient aubrune.lettres.achille | j. 4 | j. 4 |

### La sixième (`la-sixieme`)

| Étape | Après | Demande | Débloque | Ouverte | Franchie |
|---|---|---|---|---|---|
| `sixieme`: Cinq lettres rendues. Lucie garde la sixième: va la lui réclamer. |  | parler: dialogue lucie-sixieme, nœud fin | retient aubrune.lettres.sixieme (au début) ; retient aubrune.lettres.sixieme | j. 15 | j. 15 |
| `mains-propres`: Rejoins ta moitié auprès de Lucie: la sixième lettre se remet en mains propres, les quatre. | `sixieme` | voir la scène la-sixieme-lettre | retient aubrune.lettres.mains-propres (au début) ; lance la scène la-sixieme-lettre (au début) ; retient aubrune.lettres.mains-propres | j. 15 | j. 15 |
| `remise`: La clé ouvre la remise, au bout du quai: allez-y à deux, la draisine se pompe à quatre bras. | `mains-propres` | voir la scène la-draisine | retient aubrune.lettres.remise (au début) ; lance la scène la-draisine (au début) ; retient aubrune.lettres.remise | j. 15 | j. 15 |
| `aller`: Sortez la draisine à la porte de la remise, montez chacun d'un côté et pompez à tour de rôle jusqu'au passage de l'Église. | `remise` | fait aubrune.draisine.aller | retient aubrune.lettres.aller (au début) ; retient aubrune.lettres.aller | j. 15 | j. 15 |
| `retour`: Ramenez la draisine à la halte: frein serré, sens inversé, et l'on repart en cadence. | `aller` | fait aubrune.draisine.retour | retient aubrune.lettres.retour (au début) ; retient aubrune.lettres.retour ; give_money (amount=1200, to=duo) ; change_bond (villager=lucie, points=40, to=duo) ; change_bond (villager=firmin, points=30, to=duo) ; change_bond (villager=basile, points=20, to=duo) ; change_bond (villager=marthe, points=20, to=duo) ; retient aubrune.lettres.fini ; donne 1 pendule | j. 15 | j. 15 |
