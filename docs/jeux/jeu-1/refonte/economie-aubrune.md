# Économie d'Aubrune: commerces, prix, revenu, maison

Version 4 du 2026-12-04 (décisions du client): la cuisine revient à 150 €, vrai palier d'épargne annoncé dès l'acte 2 (section 4.2); un pot de confiture de mûres chez Rosalie, en toute saison (section 4.3). Le même jour: la salle d'eau à 120 € et le savon parfumé (section 4.4). La version 3 du même matin l'avait passée à 8 €, en attendant l'avis du client. Version 2 du 2026-11-11, après la réponse du client sur le rythme de la maison (section 9). Complète le cahier des charges (4.2 et 4.6). Les valeurs vivent dans les données du jeu; ce document les explique. Les tableaux de prix et de revenu sortent du script `docs/jeux/jeu-1/simulations/economie_aubrune.py`, qui lit ces données: en cas d'écart, les données font foi et on relance le script.

## 1. Les sept commerces

Fiches: `games/la-petite-ligne-2/donnees/lieux/aubrune/commerces/`. Chaque commerce ouvre à 7 h et ferme quand son commerçant quitte son poste (la ligne de planning porte le champ `shop`). Tous: bonus d'amitié de 10 % sur les rachats à 3 cœurs, un besoin du jour payé 50 % de plus, un plafond de rachat par jour.

| Commerce | Tenu par | Où | Heures | En rayon | Rachète | Plafond par jour |
|---|---|---|---|---|---|---|
| Épicerie Ferrand | Odette | comptoir de la boutique, face à la porte de la place | 7 h à 21 h | pomme, farine, grain, graines de radis, de tomate, de carotte et de poireau, plants de pomme de terre, livre de cuisine (avec le réchaud), bœuf (avec le repas de l'acte 3), tourte du quai (une par semaine, dès le retour du train) | ce qui se mange, au prix le plus bas | 20 € |
| Fournil Pradel | Achille | comptoir devant le four, à droite en entrant | 7 h à 18 h | pain, tarte aux pommes | œufs (le mieux payé), pommes, mûres, bûches, tartes | 15 € |
| Café de la Halte | Colette (acte 2) | comptoir au fond de la salle, à droite | 7 h à 22 h | soupe de légumes (plat du jour), omelette | poissons, légumes, œufs, plats cuisinés (le mieux payé) | 85 € |
| Mercerie Mérigot | Solange | comptoir de la boutique, à l'ouest de la porte | 7 h à 19 h 30 | sac de toile (après les besaces), filet à insectes, savon parfumé (section 4.4) | coquelicots, vieilles pièces | 10 € |
| Forge Cazals | Mado | râtelier de la forge | 7 h à 20 h | hache, bêche (pierre à aiguiser retirée de la vente le 5 décembre: on répare les outils à la meule, 2 €) | pierres, bûches | 8 € |
| Menuiserie Cornu | Basile | en lui parlant, sous son auvent | 7 h à 20 h | planche (bourse ou coffre commun), marteau | bûches (le mieux payé), bois flotté, pierres | 35 € |
| Cour des Delmas | Margot (acte 3) | en lui parlant, dans la cour de la ferme | 7 h à 20 h | carotte, poireau, pomme de terre, grain, graines et plants (dont carotte, poireau, pomme de terre) moins chers qu'au bourg | mûres, coquelicots | 6 € |

Raisons des emplacements. Les cinq comptoirs sont ceux que le plan dessinait « à créer »; ils deviennent cinq types de meubles (`comptoir-epicerie`, `comptoir-fournil`, `comptoir-cafe`, `comptoir-mercerie`, `ratelier-de-la-forge`). Faute de modèle de comptoir livré, ils montrent la table de ferme (`table-farm`), le tonneau (`barrel`, au café) et l'étagère (`shelf`, à la forge), trois modèles livrés: une ligne à changer dans chaque fiche quand les modèles `comptoir` et `ratelier` existeront. Deux ont bougé d'une case pour tenir sur la grille et laisser libre l'axe de la porte: le comptoir d'Odette (2,5; 3) et celui d'Achille, à l'est devant le four (5; 2,5). Celui de Colette garde sa case (4,5; 1,5) et n'en fait qu'une: large de deux, il fermait soit le passage derrière le comptoir, soit l'accès à la table de l'est. Le râtelier de la forge donnait une hache forgée gratuite par jour: il est devenu le comptoir de Mado. Basile et Margot vendent dehors, là où ils travaillent: pas de comptoir à inventer.

Deux façons d'ouvrir une boutique: la touche d'action sur le comptoir, ou « regarder » à la fin de toute conversation avec le commerçant (champ `talk`).

## 2. Les prix

Prix de base en euros. « Meilleur rachat » dit où porter l'objet: c'est la leçon de l'œuf, généralisée.

| Objet | Meilleur rachat | Autres rachats | En rayon |
|---|---|---|---|
| Œuf | 1,00 (Fournil) | 0,70 (Café), 0,60 (Épicerie) | |
| Œuf roux | 1,50 (Fournil) | 1,10 (Café), 1,00 (Épicerie) | |
| Radis | 0,70 (Café) | 0,50 (Épicerie) | |
| Radis croquant | 2,00 (Café) | 1,40 (Épicerie) | |
| Tomate | 0,80 (Café) | 0,60 (Épicerie) | |
| Mûres | 0,50 (Fournil) | 0,40 (Café, Delmas), 0,30 (Épicerie) | |
| Coquelicot | 0,60 (Mercerie) | 0,50 (Café, Delmas), 0,40 (Épicerie) | |
| Bûche | 1,40 (Menuiserie) | 0,50 (Fournil), 0,40 (Forge) | |
| Pierre | 0,60 (Forge) | 0,50 (Menuiserie) | |
| Vieille pièce | 2,00 (Mercerie) | | |
| Coquille de rivière | 1,20 (Mercerie) | 0,60 (Café) | |
| Coquille d'escargot d'eau | 0,40 (Mercerie) | | |
| Galet veiné | 0,90 (Mercerie) | | |
| Bois flotté | 0,70 (Mercerie) | 0,60 (Menuiserie), 0,50 (Café) | |
| Tesson de faïence | 1,00 (Café) | | |
| Plume de héron | 0,80 (Mercerie) | | |
| Plume de martin-pêcheur | 2,40 (Mercerie) | | |
| Perle de rivière | 6,00 (Mercerie) | | |
| Girolle | 1,60 (Café) | 1,00 (Épicerie) | |
| Goujon | 2,90 (Café) | | |
| Ablette | 2,40 (Café) | | |
| Perche | 4,80 (Café) | | |
| Tanche | 6,00 (Café) | | |
| Truite fario | 7,20 (Café) | 2,00 (Épicerie) | |
| Brochet | 12,00 (Café) | | |
| Vairon | 2,00 (Café) | | |
| Loche franche | 2,20 (Café) | | |
| Gardon | 2,60 (Café) | | |
| Rotengle | 2,80 (Café) | | |
| Brème | 4,20 (Café) | | |
| Chevesne | 4,40 (Café) | | |
| Barbeau | 5,20 (Café) | | |
| Anguille | 8,40 (Café) | | |
| Ombre commun | 8,80 (Café) | | |
| Carpe de l'étang | 9,60 (Café) | | |
| Œuf au plat | 1,20 (Café) | | |
| Omelette aux herbes | 2,80 (Café) | | 3,50 (Café) |
| Soupe de légumes | 2,00 (Café) | 1,50 (Épicerie) | 3,00 (Café) |
| Pommes sautées | 2,00 (Café) | | |
| Tarte aux pommes | 1,70 (Fournil) | | 4,50 (Fournil) |
| Tarte bien dorée | 2,00 (Fournil) | | |
| Pomme | 0,70 (Fournil) | 0,60 (Café) | 0,90 (Épicerie) |
| Carotte | 1,10 (Café) | 0,80 (Épicerie) | 1,60 (Delmas) |
| Poireau | 1,20 (Café) | 0,90 (Épicerie) | 1,80 (Delmas) |
| Pomme de terre | 0,90 (Café) | 0,60 (Épicerie) | 1,40 (Delmas) |
| Pain | non | | 1,20 (Fournil) |
| Farine | non | | 0,80 (Épicerie) |
| Morceau de bœuf | non | | 3,50 (Épicerie) |
| Tourte du quai | non | | 12,00 (Épicerie, une par semaine) |
| Grain (la ration) | non | | 0,10 (Delmas), 0,20 (Épicerie) |
| Graines de radis (la graine) | non | | 0,20 (Delmas, Épicerie) |
| Graines de tomate (la graine) | non | | 0,60 (Delmas), 0,80 (Épicerie) |
| Graines de carotte (la graine) | non | | 0,30 (Delmas), 0,40 (Épicerie) |
| Graines de poireau (la graine) | non | | 0,40 (Delmas), 0,50 (Épicerie) |
| Plants de pomme de terre (le plant) | non | | 0,40 (Delmas), 0,50 (Épicerie) |
| Graines de fleurs (la graine) | non | | capucine, souci 0,30, pensée, giroflée 0,40 (Épicerie); bleuet, marguerite 0,30, nigelle 0,40, tournesol 0,50 (Delmas) |
| Planche | non | | 1,60 (Menuiserie) |
| Pierre à aiguiser | non | | retirée de la vente le 5 décembre (on répare à la meule de la forge, 2 €) |
| Hache, bêche | non | | 8,00 (Forge) |
| Marteau | non | | 5,00 (Menuiserie) |
| Filet à insectes | non | | 6,00 (Mercerie) |
| Sac de toile (6 cases) | non | | 35,00 (Mercerie) |
| Livre de cuisine | non | | 12,00 (Épicerie) |

Ne se revendent nulle part, et c'est voulu: tartine, pomme cuite (un pain ou une pomme achetés), pot-au-feu et tourte (repas spéciaux), meubles fabriqués, nichoir, lanterne, outils, fossile (il va au carnet; l'école d'Armand, qui devait l'acheter, n'a rien à vendre et n'est pas livrée).

Règles qui empêchent d'imprimer de l'argent, vérifiées par `tests/commerces-aubrune.test.ts` sur tous les objets, toutes les recettes et tous les plans, au pire des bonus cumulés (besoin du jour x 1,5, amitié x 1,1, repas « meilleurs prix » x 1,1):

- un objet en rayon quelque part n'est jamais besoin du jour, et sa meilleure revente reste sous son prix d'achat (pomme: 0,80 au mieux contre 0,90);
- une recette dont tous les ingrédients s'achètent ne rapporte rien, même réussie « parfaite » (soupe de légumes: 4,80 € de légumes, 4,80 € au mieux pour deux soupes);
- un plan ne produit rien qu'un commerçant rachète;
- les commerçants ne rachètent que des objets nommés (aucune famille entière): un objet ajouté plus tard ne se vend pas par accident;
- un dialogue qui vend un objet le vend au prix du rayon.

Ce qui rapporte reste ce qui se récolte, se pêche ou se pond, borné par le lieu et par le plafond de chaque commerçant. Cuisiner sa récolte paie: deux œufs valent 2 € chez Achille, une omelette 2,80 € chez Colette, et deux omelettes si elle est parfaite.

Écarts au tableau du cahier (4.6), tous dus à ce qui existe aujourd'hui à Aubrune:

| Objet | Cahier | Ici | Raison |
|---|---|---|---|
| Pomme | Odette 0,60, Achille 0,90 | Odette la vend 0,90, Achille 0,70 | la pomme s'achète toute l'année chez Odette, sa revente doit rester sous 0,90; le pommier du verger communal n'en donne qu'en automne (2026-11-11: 3 par jour, 2,10 € au rachat, hors du revenu du script) |
| Soupe de légumes | Colette 3,50, Odette 2,00 | 2,00 et 1,50 | les trois légumes se cultivent depuis le 2026-11-11, mais s'achètent toujours chez les Delmas (4,80 € les trois): à 3,50, deux soupes parfaites rapporteraient 7,00 € de légumes achetés 4,80 €, une boucle d'argent. Le prix reste donc à 2,00 tant que l'étal vend les légumes |
| Planche | Basile l'achète 1,40 | il la vend 1,60 et ne la rachète pas | aucun plan ne fait de planche |
| Ferraille, insectes, fossile en double | prix prévus | absents | objets à créer, ou sans acheteur |
| Coquille de rivière, plume | Armand 0,60 et 0,40 | Café 0,60 pour la coquille; plume chez Solange seulement | l'école n'est pas un commerce (audit C.2): la colonne d'Armand passe au café pour la coquille (Colette en garnit les pots de la terrasse) |

### La tourte du quai (2026-11-11)

Le repas spécial « Mains sûres » (les outils améliorés ne s'usent pas, tant que la faim reste au-dessus de 50: 25 minutes réelles au repos, 2 points par minute) se prenait gratuitement toutes les 12 heures à un étal de l'épicerie: le bonus était permanent et ne coûtait rien (audit du 11 novembre, B.11). L'étal est retiré; la tourte se cuisine à deux, ou s'achète au prix plein.

| | Valeur | Raison |
|---|---|---|
| Recette (`commun/recettes/tourte-du-quai.json`) | plan de travail: 2 farines, 1 œuf (pétrir, saler, foncer le moule); cuisinière: 2 pommes de terre, 1 poireau (émincer, faire fondre, cuire) | « pâte d'Achille, farce d'Odette »: une part par joueur, sur les deux postes de la cuisine de la maison (pas de four chez le garde); la cuisson attend le moule foncé, il faut se le dire |
| Mini-jeu | 32 s en tout: 14,9 s au plan de travail, 17,2 s à la cuisinière | même gabarit que le pot-au-feu (36 s); bornes du validateur: 15 à 40 s |
| Ingrédients au prix du rayon | 7,20 € (farine 1,60; œuf 1,00 au prix d'Achille; pommes de terre 2,80 et poireau 1,80 chez les Delmas) | 2,60 € et quelques graines pour un duo qui cultive ses légumes; le pot-au-feu en coûte 11,30 |
| En rayon chez Odette | 12,00 €, une par semaine (`restockDays` 7), dès le retour du train (`aubrune.acte2.train`) | les autres plats en rayon se vendent au prix de leurs ingrédients (tarte: 4,50 pour 4,50); un repas à bonus se paie 1,7 fois les siens, pour que cuisiner reste le bon choix; « le plat des jours de train » revient avec le train |
| Rachat | aucun | repas spécial: il ne se revend nulle part, donc aucune boucle d'argent (contrôle « cuisiner puis revendre ») |
| Ce que le bonus épargne | peu d'argent: une hache forgée tient 120 coups, soit 30 chênes (4 coups par chêne), et la carte en porte 13 qui repoussent en 3 jours: environ une réparation à la meule de la forge (2 €) par semaine (la pierre à aiguiser n'est plus vendue depuis le 5 décembre) | à 12 €, la tourte achetée ne se rembourse jamais: c'est un confort (faim à 100 pour les deux, aucun affûtage) ou un cadeau (Odette et Honorine l'adorent), pas un placement |

Comment on apprend la recette: Odette la donne avec sa seconde confidence, à 4 cœurs (`odette-secret-fil`, `ecriture-habitants.md` section 10). La première Veillée du premier train devait la donner aussi (`ecriture-fetes.md`, section 8): une ligne `give_recipe` à ajouter à la suite de la fête. Odette annonce le rayon une fois par joueur (`odette-souvenir-tourte-en-rayon`): une par semaine, douze euros, à manger à table, à deux.

## 3. Le revenu d'une journée à deux

Modèle: le duo passe une part de sa journée (30 minutes réelles) à récolter et vendre, prend d'abord ce qui rapporte le plus à la seconde, dans la limite de ce que la carte produit et des plafonds. Tirages à leur moyenne, potager en radis arrosés, sans mûres ni tomates (saison), sans besoin du jour ni amitié.

| Période | Duo tranquille (25 % du temps) | Duo médian (40 %) | Duo appliqué (55 %) |
|---|---|---|---|
| Acte 1 (jours 1 à 4) | 46,67 € | 46,67 € | 46,67 € |
| Acte 2 (jours 5 à 10) | 98,61 € | 128,17 € | 128,17 € |
| Acte 3 et après | 100,26 € | 130,37 € | 130,37 € |

Ces chiffres supposent la cuisine pas encore payée (les œufs partent crus au fournil). Cuisine payée (omelettes), le brut du duo médian est de 124,17 € à l'acte 2 et de 124,37 € à l'acte 3 (tranquille 98,80 € et 100,54 €), voir la raison en section 8.2. Le pain de la journée (deux par joueur) retire 4,80 €: net du pain, acte 1 41,87 €; acte 2 93,81 € (tranquille) et 123,37 € (médian, appliqué); acte 3 95,46 € et 125,57 €.

Journée type du duo médian à l'acte 3, cuisine achetée (détail du script, total 124,37 €): radis croquants 22,80 €, omelettes 12,00 € (4,5 plats), bûches 29,17 € (8 des tas de bois à 11,20 €, 12,8 des chênes à 17,97 €), pêche 48,40 € (11,2 poissons), vieilles pièces 6,00 €, pierres 6,00 €. La part de temps de chaque activité n'est pas imprimée par le script: elle n'est plus citée.

Lecture:

- À l'acte 1, le revenu est borné par la carte (6 cases de potager, 2 poules, 13 chênes, 10 cailloux, 6 fouilles), pas par le temps: les trois duos gagnent pareil, et personne n'a de raison de se presser. C'est doux pour un début.
- Dès l'acte 2, la pêche est le débouché du temps en plus: elle seule ne s'épuise pas. Le plafond de Colette (85 €) la borne pour les duos médian et appliqué, qui gagnent donc pareil: s'appliquer davantage ne fait pas creuser l'écart.
- Le revenu dépasse désormais la fourchette du cahier (22 à 41 € par joueur): c'est voulu depuis la version 2, pour le rythme de la maison. Le sac ne change pas ces nombres, il épargne des allers-retours.
- Le tas de bois rendait 8 bûches toutes les 12 heures (18 € par jour sans outil): réglé à 4 bûches par jour.

### Carotte, poireau et pomme de terre au potager (2026-11-11)

Le script prend désormais au potager la culture qui rapporte le plus par case et par jour (arrosée chaque jour, graine payée, une culture qui repousse ne repart que de son stade de repousse). Les trois légumes rapportent moins que le radis et la tomate: ils servent la cuisine (soupe, pot-au-feu, matelote, gratin, pommes sautées) et le potager d'hiver, pas la bourse.

| Culture | Saisons | Jours entre deux récoltes (modèle) | Récolte | Graine par récolte | Net par case et par jour |
|---|---|---|---|---|---|
| Carotte | printemps, été, automne | 6 | carotte x3 à 1,10 | 0,30 | 0,50 |
| Poireau | automne, hiver | 8 | poireau x3 à 1,20 | 0,40 | 0,40 |
| Pomme de terre | printemps, été | 7 | pomme de terre x4 à 0,90 | 0,40 | 0,46 |
| Radis | printemps, automne | 4 | radis croquant x2 à 2,00 | 0,20 | 0,95 |
| Tomate | printemps, été | 3 | tomate x3 à 0,80 | 0,00 | 0,80 |

Le tableau du revenu ci-dessus (saisons ignorées, borne haute) ne bouge pas: le radis reste la meilleure case. Saison par saison, acte 3, duo médian:

| Saison | Culture du potager, avant | Revenu avant | Culture du potager, après | Revenu après | Écart |
|---|---|---|---|---|---|
| printemps | radis croquant | 130,37 | radis croquant | 130,37 | +0,0 % |
| été | tomate | 131,57 | tomate | 131,57 | +0,0 % |
| automne | radis croquant | 130,37 | radis croquant | 130,37 | +0,0 % |
| hiver | aucune | 124,48 | poireau | 127,36 | +2,3 % |

Seul l'hiver gagne (+2,88 € par jour), et reste sous les autres saisons: le potager n'est plus vide en hiver, sans que la bourse s'emballe (limite fixée: +5 %). Raisons des réglages: deux stades seulement (les modèles `crop-carotte`, `crop-poireau`, `crop-pomme-de-terre` ont les états de `crop-radis`); le poireau, lent, est le légume d'hiver; la pomme de terre donne le plus d'unités (4) au plus bas prix, comme les recettes en demandent deux ou trois; les graines coûtent 0,10 € de moins chez les Delmas qu'à l'Épicerie, comme la graine de tomate.

## 4. La maison du garde-barrière

Fiche: `donnees/lieux/aubrune/logements/maison-du-garde.json`, sur les trois intérieurs existants. L'histoire ouvre, l'argent équipe: Basile fait le gros œuvre contre des bûches dans les scènes de l'histoire, puis chaque pièce se termine au coffre commun (complété par la bourse de qui paie), avec quelques matériaux et un travail plus rapide à deux. Basile annonce chaque devis et commente chaque pièce finie, en trois mots.

| Pièce | Attend | Prix | Matériaux | Travail seul | Ce qu'elle permet d'installer | Intérieur |
|---|---|---|---|---|---|---|
| Salle commune | le toit de l'acte 1 | 0 | aucun | 8 s | dormir, ranger | `maison-rdc`, moitié est |
| Cuisine | la scène du règlement (acte 2), la salle | 150 € (section 4.2) | 4 planches, 4 pierres | 20 s | cuisiner, ranger | `maison-rdc`, mur sud de la salle |
| Salle d'eau | le devis de Basile, une fois la cuisine faite | 120 € (section 4.4) | 2 planches, 6 pierres | 24 s | rien: la douche est posée avec la pièce | `maison-rdc`, bout est de la troisième pièce (2 x 3 m) |
| Chambre | la scène de la trappe (acte 3), la salle | 300 € | 6 planches, 2 bûches | 30 s | dormir, ranger | `maison-rdc`, nord-ouest |
| Troisième pièce | la chambre | 450 € | 8 planches, 4 pierres | 40 s | se laver, ranger | `maison-rdc`, sud-ouest (3 x 3 m depuis la salle d'eau) |
| Étage | la troisième pièce | 800 € | 10 planches, 6 bûches | 60 s | dormir, ranger, se laver | `maison-etage` |
| Cave | la scène de la trappe, la salle | 0 | aucun | 20 s | ranger | `maison-cave` |

Chaque pièce restaurée compte pour le confort (bonus de sommeil) et retient le fait `aubrune.maison-du-garde.<pièce>`. Le logement s'appelle `maison-du-garde` et non `maison`, pour ne pas écraser les faits de l'histoire (`aubrune.maison.cuisine`). Meubles trouvés dans la maison à l'arrivée (inventaire): 2 coffres, 2 lits simples, 2 chaises, 1 miroir, 1 établi. Chaque pièce payée livre un indice de la vie d'Émile (carnet de menus, clou de la casquette, indicateurs cornés, lucarne): propositions à faire relire avec l'écriture.

Jours pour payer chaque étape, la moitié du revenu net allant au coffre commun (hypothèse du cahier), planches comprises:

**Depuis le 29 décembre 2026** (question 71 du client, `cahier-des-charges.md` 4.6, D56): les jours qui font foi comptent la cueillette, troisième pièce au jour 19 et étage au jour 32 pour le duo médian (`economie-aubrune-cueillette.md`). **Correction du 30 décembre 2026** (question 78): le calcul qui ne compte chaque chose qu'à partir du moment où l'on peut l'atteindre donne la troisième pièce au jour 20 pour le duo médian; c'est lui que le cahier prend (étage inchangé, jour 32). Les jours ci-dessous sont ceux du calcul sans cueillette, tels qu'il les donnait le 5 décembre; corrigé, il donne la troisième pièce aux jours 26, 22 et 22 et l'étage aux jours 43, 35 et 35 (cahier 0.5.4).

| Étape | Prix | Planches achetées | Duo tranquille | Duo médian | Duo appliqué | Cahier (médian) |
|---|---|---|---|---|---|---|
| Cuisine | 150 € | 6,40 € | jour 6 | jour 6 | jour 6 | jour 7 |
| Salle d'eau | 120 € | 3,20 € | jour 9 | jour 8 | jour 8 | sans objet |
| Chambre | 300 € | 9,60 € | jour 15 | jour 13 | jour 13 | jour 16 |
| Troisième pièce | 450 € | 12,80 € | jour 25 | jour 21 | jour 21 | jour 28 |
| Étage | 800 € | 16,00 € | jour 42 | jour 34 | jour 34 | jour 51 |

Ordre conseillé par le jeu: cuisine, salle d'eau (le devis de Basile paraît dès la cuisine faite), chambre, troisième pièce, étage. Si le duo laisse la salle d'eau pour la fin (aucune étape ne l'exige): cuisine 6, 6, 6; chambre 13 (tranquille), 11 (médian, appliqué); troisième pièce 22, 19, 19; étage 39, 32, 32; salle d'eau 42, 34, 34.

Durées calculées par `docs/jeux/jeu-1/simulations/economie_aubrune.py` (relancé le 5 décembre, décision du client Q55: on garde le jeu tel qu'il est), qui tient compte de la salle d'eau de 120 € et du rayon tournant des commerces. Le script lit les prix et les matériaux dans la fiche de la maison; sur le rayon tournant, il n'achète que dans les rayons fixes et vérifie qu'aucune ligne tournante ne vend moins cher ce qu'il achète (28 lignes dans 7 commerces, aucune). L'écart d'avant est levé: la salle d'eau tombe au jour 8 (médian et appliqué) ou 9 (tranquille), pas au jour 11, comme l'estimation de la section 4.4; le jour 11 est la date d'ouverture de la chambre, pas celle de la salle d'eau.

La cuisine ne peut se payer qu'à partir du jour 5 (scène du règlement) et la chambre du jour 11 (scène de la trappe): la cuisine au jour 6 (un jour d'épargne après le devis) est au plus tôt; la chambre, qui passe après la salle d'eau, arrive au jour 13 (médian, appliqué) ou 15 (tranquille), au jour 11 ou 13 si la salle d'eau attend. Le pot-au-feu de l'acte 3 (étape `repas`) demande la cuisine payée (section 4.2). Sans elle, Colette renvoie vers Basile (section 4.1). L'étage reste un but au long cours, atteint dans la première année de jeu (56 jours).

### 4.1 Le pot-au-feu attend la cuisine

L'étape `repas` de l'acte 3 (suite `ceux-qui-partent`) ne se franchit que si le dialogue `colette-repas` atteint son nœud `a1`, ce qu'il ne fait que si le fait `aubrune.maison-du-garde.cuisine` existe (cuisine payée et finie). Raison: Honorine annonce « un vrai pot-au-feu, fait à deux, dans une vraie cuisine », et la cuisinière et le plan de travail de la maison n'apparaissent qu'à ce moment. Sans la cuisine:

- les mains vides, Colette dit: « Mais un pot-au-feu pareil se mitonne chez soi, et la maison du garde n'a pas encore de cuisine. Cent cinquante euros chez Basile. », puis la recette;
- avec une marmite cuisinée ailleurs, elle la laisse au joueur: « Elle sent bon, ta marmite. Mais Honorine a dit une vraie cuisine: la vôtre, à la maison du garde. Ces deux-là sentiraient la différence. » puis « Pas encore de cuisine ? Basile en veut cent cinquante euros, quatre planches, quatre pierres. Garde la marmite, je garde le plan de table. »

Rien d'autre n'attend: les autres étapes de l'acte 3 et les suites secondaires qui ne dépendent pas du repas restent ouvertes. Seules attendent la suite de l'acte 3 après le repas et la guerre de la soupe, ouverte par lui. Depuis le 2026-11-11, l'étape lit directement le fait du logement (`aubrune.maison-du-garde.cuisine` vaut `restored`), que le validateur des quêtes connaît; le dialogue `colette-repas` ne fait plus que dire la réplique. Une marmite cuisinée ailleurs avant le paiement est acceptée une fois la cuisine payée.

### 4.2 La cuisine à 150 €, un palier d'épargne annoncé dès l'acte 2 (2026-12-04)

Décision du client, mot pour mot: « Garder 150 € comme vrai palier d'épargne, annoncé dès l'acte 2 ». Elle remplace la version 3 du même matin (cuisine à 8 €, prise en attendant sa réponse). Ce qui reste de la version 3: le jarret offert par Honorine et les légumes donnés par Colette (le pot-au-feu ne coûte rien de plus que la cuisine).

| | Valeur | Pourquoi |
|---|---|---|
| Devis (`logements/maison-du-garde.json`, `cost` 15000) | 150 €, plus 4 planches (6,40 €) et 4 pierres | la cuisinière d'Émile est sous les gravats, fonte fendue: Mado la ressoude, Basile refait le conduit et le plan de travail. C'est la seule pièce qui garde son fourneau, mais il faut le réparer |
| Où se dit le prix | scène `le-reglement-retrouve` (acte 2, étape `cuisine`, jour 4): « Réchaud: pour dépanner. Vraie cuisine: celle d'Émile. Sa cuisinière est là-dessous. Fonte fendue. », « Mado la ressoude, je la remonte. Cent cinquante euros. Pas de crédit. Mettez de côté. », puis le narrateur: « Cent cinquante euros pour la vraie cuisine, à réunir à deux. Le carnet tient le compte. » | le joueur l'apprend dans la cuisine même, au moment où il la découvre, quatre à cinq jours avant d'en avoir besoin |
| Le compte au carnet | suite secondaire `la-cuisine-d-emile` (ouverte par l'étape `cuisine` de l'acte 2, finie quand la cuisine est montée): « Basile remonte la cuisinière d'Émile pour 150,00 €, 4 planches et 4 pierres, à régler à l'ardoise. Vous avez 43,00 €. » | le prix et l'argent du duo sont lus dans la partie (mots `{devis:maison-du-garde.cuisine}` et `{caisse}`, `simulation/quetes/lecture.ts`): aucun chiffre recopié, il suit les données |
| Rappels | devis de Basile en conversation (`basile-devis-cuisine`), ardoise de chantier (somme due et coffre commun), objectif de l'étape `repas` (« La cuisine d'abord: 150,00 € chez Basile, 4 planches, 4 pierres (vous avez ...) »), Colette sans cuisine (« Cent cinquante euros chez Basile. ») | une fois au carnet, le palier reste visible jusqu'au paiement |
| Quand payer | dès l'annonce: l'ardoise accepte le paiement dès la scène du règlement | un duo qui épargne vite a sa cuisine avant la fin de l'acte 2 |

**Combien de jours pour réunir 150 €.** À l'annonce (jour 4, 9 h 52 dans la passe du robot), le duo a 37,60 €; il lui faut 156,40 € (devis et planches), soit 118,80 € à gagner, plus de quoi manger (4,80 € de pain par jour à deux).

- Par le calcul: avant le retour du train (jours 4 à 7), le café est fermé (Colette arrive avec le train): pas de poisson à vendre. Restent les bûches (tas et chênes, 32 € par jour, plafond de Basile 35 €), les pierres (6 €), les vieilles pièces (6 €), les œufs et les radis: environ 42 € nets par jour (41,87 € à l'acte 1 pour tous les duos). Dès le train (jour 7), la pêche ajoute jusqu'à 85 € par jour (plafond de Colette) et les quilles 10 €. Un duo qui passe un quart de ses journées à récolter et vendre réunit la somme en **deux à trois jours** après l'annonce (jour 6 ou 7); c'est aussi ce que dit le script (cuisine payée au jour 6, tableau ci-dessus).
- Par le robot (`pnpm instantanes --tout`, passe du 2026-12-04): il joue l'histoire au plus vite et ne travaille que lorsqu'elle attend (les radis de l'acte 2, puis l'étape `repas`): il coupe et vend du bois, pêche ce qui passe quand le café est ouvert, vend des pierres. Il gagne 167,20 € par ses gestes (bûches 136,20 €, poissons 23,80 €, pierres 7,20 €), sans un centime donné, en quatre séances (soirée du jour 5, jour 6, après-midi du jour 9, matinée du jour 10). Il arrive à l'étape `repas` au jour 9 avec 124 € et paie le devis au **jour 10 à 15 h 19, avec 169,00 € en caisse**: six jours après l'annonce, dont un peu plus d'une demi-journée où l'histoire attend vraiment l'argent. Le robot est une borne basse: il ne pêche pas avant le train et ne cultive pas pour vendre.

Six jours, c'est plus que la cible de quatre à cinq jours pour un duo qui suit l'histoire sans jamais s'arrêter. Le client a tranché le prix; leviers possibles, non appliqués (à décider):

1. Une commande d'acte 2 mieux payée: les trois remises à Firmin (`commande-jardin`, `commande-riviere`, `commande-bois`) ne rapportent rien aujourd'hui; la Compagnie pourrait les payer au retour du train (par exemple 30 € au coffre commun, effet `give_money` à l'étape `le-train`), comme le mandat de 20 € de sa lettre.
2. Le café qui rachète le poisson avant l'arrivée de Colette (Firmin tient le comptoir, au prix du café), comme le supposait la version 1: la leçon de pêche de l'acte 2 rapporterait dès le jour 5.
3. Une petite demande de Basile à l'acte 2 (dix bûches fendues payées 1,80 € pièce, au-dessus de son rachat de 1,40 €): 18 € de plus en une fois, hors de son plafond du jour.

### 4.4 La salle d'eau à 120 € et le savon parfumé (2026-12-04)

Point 3.3 du plan de fin d'Aubrune. Le cahier dit « Salle d'eau (baquet remplacé par une douche), 120 €, coffre commun » et « douche: hygiène à 100, 3 secondes; avec un savon parfumé, bonus Soigné porté à 1,3 jusqu'à ce que la jauge repasse sous 50 ».

| | Valeur | Pourquoi |
|---|---|---|
| Pièce (`logements/maison-du-garde.json`, `salle-d-eau`) | 120 € (`cost` 12000), 2 planches, 6 pierres, 24 s de travail seul; `requires: cuisine`; état de départ `absent` (un aménagement neuf) | Basile mène l'eau de la pompe du jardin et carrelle; les pierres font le bac et le sol, les planches le caillebotis et le porte-serviette. Moins chère que la cuisine: pas de fonte à ressouder |
| Où | le bout est de la troisième pièce, 2 x 3 m (`maison-rdc`, de x 3 à 5, y 4 à 7), contre la cloison de la cuisine; on y entre par l'ouverture d'un mètre de la cloison | l'eau vient de la pompe du jardin, au sud-est, par le mur sud; la bonde rend l'eau par la même traversée à la rigole du jardin. La troisième pièce passe de 5 x 3 à 3 x 3 m (prix inchangé) |
| Annonce | dialogue `basile-devis-salle-d-eau` (dès la cuisine faite, une fois par joueur, il retient `aubrune.maison.salle-d-eau`): « Cuisine finie. Reste l'eau. », « Une douche. Au fond de la troisième pièce, contre la cuisine. Le tuyau de la pompe passe là. », « Cent vingt euros. Deux planches, six pierres. Coffre commun. Le baquet, tu le gardes pour le linge. » | même ton que ses autres devis; l'ardoise de chantier paraît en même temps dans la salle d'eau |
| Au carnet | suite secondaire `la-salle-d-eau`: « Basile monte une douche au fond de la troisième pièce, contre la cuisine, pour {devis:maison-du-garde.salle-d-eau}, 2 planches et 6 pierres, à régler à l'ardoise. Vous avez {caisse}. » | prix et argent lus dans la partie, comme pour la cuisine |
| Finie | douche (`commun/meubles/douche.json`, brique `relieve`: 3 s, hygiène +100 jusqu'à 100, `soap: true`) et porte-serviette, posés par l'Atelier (meubles de carte qui paraissent avec la pièce); Basile: « Douche posée. L'eau est froide. Ça réveille. », « Solange vend du savon. Ça sent la lavande. Moi, non. » | le baquet reste un meuble des joueurs: on le garde, on le range ou on le déplace |
| Savon parfumé (`commun/objets/savon-parfume.json`) | 1,50 € à la mercerie de Solange, 4 par jour, pile de 5; il s'use à la fin d'une douche (ou d'un bain) menée à son terme, s'il est dans les poches; le bonus « Soigné » d'amitié passe de 1,2 à 1,3 jusqu'à ce que l'hygiène quitte son palier de bonus (sous 51) | la mercerie-coiffure de Solange est la boutique du soin de soi (costume, linge, coiffure); l'épicerie vend ce qui se mange. Aucun commerçant ne le rachète. Le parfum est retenu par joueur (`besoins.parfum.j0`, `besoins.parfum.j1`), comme le bonus de repas |

**Le plafond des bonus.** `besoins.json` plafonne les bonus à 1,25 (`maxBonus`, CA-11: « aucun bonus cumulé ne dépasse 25 %, hors repas spécial »), et le cahier fixe le savon à 1,3. Le moteur suit le cahier: le facteur du savon (`soap.bond`) remplace celui du palier et devient le plafond de l'amitié tant qu'il dure (`simulation/besoins/jauges.ts`); le plafond commun n'a pas changé. Si le client préfère s'en tenir aux 25 %, une seule valeur à changer: `"bond": 1.25` dans la fiche du savon.

**Combien de jours pour la salle d'eau.** Il faut 120 € et 2 planches (3,20 €); les 6 pierres se ramassent (3,60 € de rachat à la forge, qu'on ne touche pas). Au rythme du tableau ci-dessus (coffre commun nourri à moitié), le duo médian met de côté environ 62 € par jour entre la cuisine (jour 6) et la chambre (jour 11), le duo tranquille 47 €: **deux jours d'épargne** après la cuisine, salle d'eau au jour 8 (médian et appliqué) ou 9 (tranquille). Payée avant la chambre, elle la retarde d'autant: chambre au jour 13 au lieu de 11 (médian). Dans la passe du robot, qui ne travaille que quand l'histoire attend, la cuisine est payée au jour 10: la salle d'eau n'est pas sur son chemin (aucune étape ne l'exige). Confirmé le 5 décembre par `economie_aubrune.py` (salle d'eau au jour 8 pour le duo médian et appliqué, 9 pour le tranquille).

**Le savon.** Une douche savonnée par jour et par joueur coûte 3 € au duo, environ 5 % du revenu d'une journée à deux: un petit puits d'argent, choisi (la douche sans savon donne déjà le bonus à 1,2).

### 4.3 Le pot de confiture de mûres de Rosalie (2026-12-04)

Décision du client, mot pour mot: « Ajouter une source de toute saison (un pot de confiture de mûres chez Rosalie) ». Deux étapes demandent des mûres, qui ne poussent qu'en été et en automne: `les-lettres-en-retard.interets` (Honorine) et `le-fantome-du-moulin.mures` (Léon). Elles acceptent désormais quatre poignées de mûres, ou le pot de Rosalie; les bocaux décoratifs d'Odette (un meuble) ne sont plus acceptés: une seule solution, lisible.

| | Valeur | Pourquoi |
|---|---|---|
| Objet | `confiture-de-mures` (« Pot de confiture de mûres »), famille `food`, faim +10, pile de 3, vignette dessinée | se mange en dépannage, moins nourrissant que le pain pour plus cher: on ne l'achète pas pour manger |
| Vendu, pas donné | 2,00 € (dialogue `rosalie-confiture`, nœud payé `take_money` 200 puis `give_item`) | le prix des quatre poignées de mûres au meilleur rachat (0,50 € chez Achille): l'acheter coûte ce que la cueillette aurait rapporté. Donné, il serait de la nourriture gratuite et répétable tant que l'étape est ouverte. Aucun commerçant ne le rachète: aucune boucle d'argent (contrôle « rien de gratuit ne se revend ») |
| Quand | toute l'année, quand une des deux étapes est ouverte et qu'on n'a ni pot ni quatre mûres en poche; priorité 46 (au-dessus de ses répliques de fête, sous l'histoire) | Rosalie ne le propose qu'à qui en a besoin |
| Où | au quai, les jours où Rosalie est à Aubrune: le samedi du train (10 h 04 à 14 h 40) et les fêtes | elle vit à Hautefonte et conduit Georgette: le pot vient de la cantine du dépôt. Les objectifs le disent (« un pot de confiture de Rosalie, au quai les jours de train ») |
| Répliques | « On te réclame des mûres ? Les ronces n'en donnent que l'été et l'automne. Moi, j'en ai toute l'année: en pot. », « La cantinière du dépôt de Hautefonte en remplit le fourgon. Deux euros le pot: le prix des mûres qu'il y a dedans. » | Léon et Honorine renvoient vers elle (« Rosalie en vend en pot, au quai, les jours de train »; « Rosalie en vend au quai, le samedi du train ») |

Limite à connaître: hors été et automne, un duo qui ouvre l'une des deux étapes en semaine attend jusqu'au samedi suivant (au plus six jours). Dans la passe du robot, l'étape s'ouvre au jour 12 et le pot s'achète le samedi 13 à 11 h 57. Si l'attente gêne en séance, Rosalie pourrait laisser un carton de pots à Firmin, à la halte (même dialogue, autre habitant): à décider.

## 5. Les répliques de comptoir

| Réplique | Où elle vit | Quand elle se dit |
|---|---|---|
| Accueil, ce qu'il achète, ce qu'il vend | dialogue `<habitant>-boutique` | la première fois qu'un joueur vient avec de quoi vendre, pendant les heures d'ouverture |
| Achat, pas assez d'argent | même dialogue: une offre payée sur place (pomme, quignon, soupe, coup de peigne, planche, carotte) | au choix du joueur |
| Fermé | dialogue `<habitant>-boutique-fermee` | la nuit |
| Ce qu'il ne rachète pas | champ `refusal` du commerce | dans l'écran de boutique |
| « Je regarde » et « au revoir » du joueur | champ `talk` du commerce | à la fin de chaque conversation |

Les jours suivants, le bonjour est celui du quotidien de l'habitant, suivi du choix d'ouvrir la boutique.

## 6. Ce que les briques ne font pas encore

| Manque | Conséquence aujourd'hui |
|---|---|
| Répliques du commerçant sur un achat, une vente, un refus d'argent, dans l'écran de boutique | l'écran dit des textes communs; les répliques écrites passent par les dialogues ci-dessus |
| Condition « a au moins tant d'argent » dans un dialogue | le refus se dit seulement quand un paiement échoue |
| Commerce ou rachat conditionné par l'histoire | le comptoir du café rachète avant l'arrivée de Colette (ses articles, eux, sont verrouillés) |
| Planning d'un habitant vers un point d'intérieur (deux tests chargent la carte sans les intérieurs) | les commerçants se tiennent devant leur porte; le comptoir se sert seul |
| Meuble de la carte qui apparaît avec un fait ou une pièce restaurée | cuisinière et plan de travail sont posés dès le début: payer la cuisine ouvre la pose de meubles et le confort, pas l'usage |
| Meubles vendus par un commerce, ou livrés à la fin d'une étape | fait le 2026-11-11 (section 8): 45 meubles obtenables; la fin d'une étape de pièce ne livre toujours rien |
| Escaliers fermés tant que la pièce n'existe pas (les portes sont écrites par l'assembleur du plan) | on peut monter à l'étage avant de l'avoir construit |
| Pièce en sous-sol (`floor` au moins 0) | la cave est déclarée au niveau 0 |
| Commande du train du samedi | branchée le 2026-11-11 (section 6.1), hors du revenu par jour du script |
| Enclume à poser près de la forge (le meuble existe) | l'amélioration d'outil à 30 € ne se joue que par le dialogue de l'histoire |

À créer pour compléter l'offre (rien n'a été créé sans modèle): sac à dos de 10 cases (le modèle existe, ni fiche ni vignette), ferraille, plume, coquille de rivière, girolle, savon parfumé, vêtements et coiffures de Solange, un pommier et des coquelicots à poser sur la carte d'Aubrune (la ressource existe, le plan n'en place pas). Objets vendus ici qui ont une vignette mais pas de modèle 3D: grain, sac de toile, marteau.

### 6.1 La commande du samedi (2026-11-11)

Données: `donnees/lieux/aubrune/commande.json` (guichet), `commandes/` (six tables, 40 lignes), `lettres/` (huit lettres). Moteur: `src/simulation/commandes/`. Une fois l'acte 2 fini, chaque samedi de 10 h 04 à 14 h 40, Rosalie reçoit au quai une commande de 3 à 5 lignes tirées dans ce que le duo a déjà eu en main (récolté, pêché, cuisiné, reçu, vendu), une table après l'autre. Elle est au carnet dès le départ du train précédent. On livre ligne par ligne, du sac puis de la consigne de la halte; chaque unité est payée à la livraison, **au coffre commun** (la Compagnie paie la halte, et le coffre paie la maison). Ce qui manque reste demandé la semaine suivante, sans pénalité.

**Rapport choisi: 1,25 fois le meilleur rachat au comptoir**, arrondi aux 10 centimes (test: au-dessus du rachat, au plus 1,3 fois, sous le besoin du jour qui paie 1,5). Trois garde-fous, vérifiés par `tests/commande-du-samedi.test.ts` sur toutes les lignes: sous le prix de tout commerce qui vend l'objet (pomme 0,80 contre 0,90 à l'épicerie; carotte 1,40, poireau 1,50, pomme de terre 1,10, sous l'étal des Delmas); un plat dont tous les ingrédients s'achètent est payé moins que ses ingrédients, même réussi parfait (soupe de légumes 2,30, pommes sautées 2,50; l'omelette reste à 3,40, sous les 3,50 du café; la tarte aux pommes à 2,20); ni meuble de l'établi (fait de planches achetées) ni repas spécial. Sans rachat au comptoir (fleurs, plats du café non rachetés), un prix proche des ingrédients ou de deux à trois graines.

| Table | Lignes | Exemples (unité) |
|---|---|---|
| Potager | 9 (chacune en sa saison) | radis 0,90 x 10 à 16; carotte 1,40 x 8 à 12; tomate 1,00 x 10 à 15; pensée 0,90 x 6 à 10 |
| Pêche | 10 | goujon 3,60 x 5 à 8; perche 6,00 x 3 à 5; truite 9,00 x 2 à 3; brochet 15,00 x 1 à 2 |
| Cuisine | 13 | omelette 3,40 x 4 à 6; friture 9,60 x 2 à 3; truite grillée 9,90 x 2 à 3 |
| Basse-cour | 2 | œuf 1,30 x 8 à 14; œuf roux 1,90 x 4 à 8 |
| Bois et pierre | 2 | bûche 1,80 x 15 à 25; pierre 0,80 x 10 à 16 |
| Cueillette | 4 | mûres 0,60 x 10 à 16 (été, automne); vieille pièce 2,50 x 3 à 5 |

Gain attendu d'une commande livrée en entier (moyenne de 20 000 tirages, saisons comprises): **début** (après l'acte 2: radis, carottes, œufs, bûches, pierres, goujons, ablettes, vairons, œufs au plat, omelettes, cueillette) 60 à 63 € par semaine; **milieu** (acte 3: légumes d'été, perches, tanches, soupe, gratin, friture) 59 à 60 €; **fin** (tout) 57 à 59 €. Le montant reste stable: plus de lignes possibles, pas de lignes plus chères, la commande ne prend pas le pas sur le reste. Le gain se répartit sur des métiers variés, sans plafond de commerçant: un duo qui pêche beaucoup, bloqué par le plafond du café (85 € par jour), y gagne vraiment en plus.

Comparé aux coûts de la maison: environ 60 € par semaine, c'est une demi-journée de revenu d'un duo médian (130,37 € par jour, brut), versée tout entière au coffre commun, soit environ 14 % de plus au coffre (qui reçoit la moitié du revenu net). L'étage (800 €) gagne environ trois jours pour un duo médian ou appliqué qui livre chaque semaine (du jour 34 au jour 31), cinq pour un duo tranquille (du jour 42 au jour 37) (calcul du 5 décembre avec les fonctions de `economie_aubrune.py`, 60 € par semaine versés au coffre à partir du jour 11, lissés par jour; la commande n'est pas dans le script); la cuisine (jour 6) et la chambre ne bougent pas, la commande ne commençant qu'après l'acte 2. Pour aider davantage, une seule valeur à monter par ligne: `count` (les prix gardent leurs garde-fous).

Le courrier: au plus deux lettres par passage, quand leurs conditions sont vraies. Huit lettres d'Aubrune: la Compagnie (la halte rouvre; douze lignes livrées, avec un mandat de 20 € une seule fois; l'horaire d'hiver), Margot Delmas (six graines de carotte, avant l'arrivée des Delmas), Berthe Lavergne (sa meule), Le Petit Rail (la première ligne livrée), les pêcheurs de Hautefonte (le premier brochet), Simone Arnal (après l'acte 3). Aucune ne touche au sac postal des « Lettres en retard », qui reste une suite à part.

## 7. Trois signalements

- L'assembleur du plan (`carte-aubrune/assembler_lieu.py`) n'est plus rejouable tel quel: il réécrit les intérieurs sans les champs ajoutés depuis à la main (`style`, tapis, étage de la pension). Seuls les comptoirs ont été reportés dans les fichiers versionnés.
- ~~L'étal de l'épicerie donne encore une tourte du quai gratuite toutes les 12 heures.~~ Fait le 2026-11-11 (section 2, « La tourte du quai »): l'étal est retiré de `interieurs/epicerie-rdc.json` (une cagette de légumes à sa place, sous le rayonnage du mur nord); le plan du bourg cite encore `epicerie-etal` (`plan.json`, `carte-aubrune/plan.json`, `plan.md`, `construire_plan.py`): à aligner avant de relancer l'assembleur.
- Le râtelier de Basile prête des haches de base sans fin: sans danger tant qu'aucun commerçant ne rachète d'outil (le test le garde).

## 8. Les meubles (2026-11-11)

Audit du 11 novembre, lignes B.2, B.9, B.12 et B.20. Données: un objet du sac par meuble (`commun/objets/<id>.json`, famille `furniture`, champ `prop` vers la fiche du meuble posé, même identifiant que la fiche pour reprendre sa vignette), des lignes `sells` dans sept commerces, un plan de l'établi, deux récompenses de suites. Chiffres: `docs/jeux/jeu-1/simulations/meubles_aubrune.py`, qui lit ces données et reprend le modèle de revenu de la section 3.

### 8.1 Le catalogue: 45 meubles en six séries

37 meubles nouveaux, tous sur une fiche posable qui avait déjà son modèle et sa vignette (aucun modèle créé; ni fiches `*-essai`, ni lumignon de fête, ni comptoir, banquette de train, lanterne de quai ou plante), plus les 8 meubles de la série campagne de l'établi. Tout se paie de la bourse ou du coffre commun (`purse-or-chest`). Aucun commerçant ne rachète un meuble: pas de boucle d'argent (contrôles de `tests/commerces-aubrune.test.ts`). « 1 par semaine »: `dailyStock` 1, `restockDays` 7; sinon le rayon se refait chaque matin.

| Série | Meuble | Prix | Source |
|---|---|---|---|
| Campagne | Chaise de ferme | 9,00 | Basile, 2 par jour |
| Campagne | Tabouret de ferme | 6,00 | Basile, 2 par jour |
| Campagne | Table de ferme | 34,00 | Basile, 1 par semaine |
| Campagne | Coffre de chêne | 18,00 | Basile |
| Campagne | Banc de table | 16,00 | Basile |
| Campagne | Tonnelet | 14,00 | Basile |
| Campagne | Tabouret, table de chevet, étagère, coffre à linge (miel ou sauge) | 3,20; 4,80; 7,00; 9,40 de matériaux | établi (plans existants) |
| Campagne | Bûches rangées | 6 bûches (8,40 au rachat) | établi, plan `buches-rangees` donné par Basile avec sa première confidence (1 cœur) |
| Chambre | Lit double | 58,00 | Basile, 1 par semaine, dès le repas de l'acte 3 (`aubrune.acte3.repas`) |
| Chambre | Armoire | 52,00 | Basile, 1 par semaine, dès le repas de l'acte 3 |
| Chambre | Lit simple | 38,00 | Basile, 1 par semaine |
| Chambre | Miroir sur pied | 26,00 | Basile, 1 par semaine |
| Chambre | Paysage encadré | 10,00 | Basile |
| Chambre | Panier à linge | 7,00 | Solange |
| Cuisine | Vaisselier | 48,00 | Basile, 1 par semaine, dès le repas de l'acte 3 |
| Cuisine | Boîtes à provisions | 8,00 | Mado (fer-blanc) |
| Cuisine | Pots de grès | 6,00 | Odette, 2 par jour |
| Cuisine | Bocaux de confiture | 5,00 | Odette, 2 par jour |
| Cuisine | Balai de genêt | 4,00 | Odette |
| Cuisine | Seau en fer | 4,00 | Mado, 2 par jour |
| Cuisine | Corbeille à pain | 4,00 | Achille |
| Cuisine | Cagette | 4,00 | Margot, 2 par jour |
| Murs et lumières | Poêle à bois | 56,00 | Mado, 1 par semaine, dès le retour du train (`aubrune.acte2.train`) |
| Murs et lumières | Lampe à pétrole | 16,00 | Mado |
| Murs et lumières | Lampe de table | 14,00 | Mado |
| Murs et lumières | Étagère murale garnie | 12,00 | Basile |
| Murs et lumières | Patère | 9,00 | Mado, 2 par jour |
| Murs et lumières | Médaillon ovale | 8,00 | Basile |
| Gare | Banc de quai | 26,00 | Basile, 1 par semaine, dès le retour du train |
| Gare | Horloge de salle d'attente | 22,00 | Basile, 1 par semaine, dès le retour du train |
| Gare | Pile de livres | 6,00 | Colette (dès son arrivée, avec le train) |
| Gare | Le Petit Rail | 4,00 | Colette |
| Gare | Pendule de la poste | rare | fin des « Lettres en retard » (Lucie), une seule |
| Tapis et petits objets | Tapis rond tressé | 18,00 | Solange |
| Tapis et petits objets | Chemin de couloir | 14,00 | Solange |
| Tapis et petits objets | Rideau de passage | 10,00 | Solange, 2 par jour |
| Tapis et petits objets | Bouquet des champs | 4,00 | Solange, 2 par jour |
| Tapis et petits objets | Portrait encadré | rare | fin de « La robe et la cloche » (Marthe), un seul |

Pourquoi ces sources: chacun vend ce que son métier fait ou fait venir. Basile le bois, et ce que la Compagnie a laissé dans la halte une fois le train revenu (banc de quai, horloge); Mado la fonte et le fer (poêle, lampes, patère, seau, boîtes en fer-blanc); Solange les étoffes, l'osier et les fleurs (elle rachète les coquelicots, elle en fait des bouquets); Odette, Achille et Margot l'objet de leur comptoir; Colette le journal de son dépôt et les livres oubliés par les voyageurs. L'établi est la voie économe: des matériaux et du temps au lieu de l'argent. Les deux pièces rares viennent de suites secondaires, aucune d'une fête. Le banc de quai est la seule assise du jardin (« dedans ou dehors »).

Fiches retouchées (données seulement): section `deco` ajoutée à l'armoire (confort 3), à la table à manger (surface, confort 3: la lampe se pose dessus), au lit double (confort 4) et au banc (dedans ou dehors, confort 1). Les fiches de l'inventaire de départ (coffre, lit simple, chaise, miroir, établi) gardent leurs valeurs par défaut.

### 8.2 La grille des prix

| Catégorie | Prix | Raison |
|---|---|---|
| Petits objets (posés sur un meuble, ou au sol sans usage) | 4 à 8 € | le prix d'un repas: on en prend en passant, pour le plaisir |
| Murs et rideaux | 8 à 12 € (horloge 22) | décor pur, confort 1 à 2 |
| Lampes et tapis | 14 à 18 € | confort 2, se voient de loin, éclairent la nuit |
| Sièges | 6 à 26 € | du tabouret au banc de quai à deux places |
| Rangements et tables | 14 à 34 € | une fonction: ranger, manger, poser |
| Grandes pièces | 38 à 58 € | dormir, ranger 20 cases, chauffer; confort 3 à 4 |
| Établi | 3,20 à 9,40 € de matériaux | le temps et les bûches remplacent l'argent |

Calage. Le revenu net du duo médian (section 3, pain et cuisine compris) est de 41,87 € par jour à l'acte 1, de 119,37 € à l'acte 2 et de 119,57 € à l'acte 3 (`meubles_aubrune.py`, qui reprend `revenu_net` d'`economie_aubrune.py`, cuisine payée). Le tableau « net du pain » de la section 3 (cuisine pas encore payée, œufs vendus crus) est plus haut de 4 € à l'acte 2 (123,37 €) et de 6 € à l'acte 3 (125,57 €): l'écart des deux sorties est expliqué, ce n'est pas une erreur. Une fois la cuisine payée, les œufs deviennent des omelettes (2,80 € chez Colette, contre 1,00 € l'œuf au fournil), et ce café a un plafond de rachat de 85 € par jour: les omelettes en prennent une part, la pêche perd 2 poissons à l'acte 2 et 3 à l'acte 3 (52,60 € au lieu de 61,00 € à l'acte 2), et le total baisse. Les omelettes appauvrissent donc le duo de 4 à 6 € par jour tant que la pêche remplit le plafond de Colette: effet du plafond à confirmer comme voulu (question au manager). La moitié va au coffre commun, qui paie les pièces; l'autre moitié, 59,78 € par jour à l'acte 3, reste dans les bourses: c'est elle qui meuble, et c'est sur elle que se comptent les « deux à trois jours » d'une pièce. Listes d'emménagement (ce qu'une pièce « correctement meublée » contient, en gardant au moins 40 % du sol libre):

| Pièce | Ce qu'on y met | Coût | Jours de bourse | Jours de revenu du duo |
|---|---|---|---|---|
| Salle commune | table, poêle, vaisselier, chemin de couloir, horloge, lampe à pétrole, patère, bouquet (plus les deux chaises de départ) | 203,00 € | 3,4 | 1,7 |
| Cuisine | étagère murale, boîtes, bocaux, pots, corbeille, cagette | 39,00 € | 0,7 | 0,3 |
| Chambre | lit double, armoire, deux chevets (établi), tapis rond, lampe de table, rideau, paysage, panier | 178,60 € | 3,0 | 1,5 |
| Troisième pièce | coffre à linge (établi), miroir, rideau, seau, balai, chemin de couloir | 67,40 € | 1,1 | 0,6 |
| Étage | les deux lits simples de départ montés, banc de table, étagère et deux tabourets (établi), coffre, lampe de table, tapis rond, médaillon, livres, journal, tonnelet | 111,40 € | 1,9 | 0,9 |
| Cave | bûches rangées et coffre à linge (établi) | 17,80 € | 0,3 | 0,1 |
| Jardin | banc de quai, deux tabourets (établi) | 32,40 € | 0,5 | 0,3 |
| **Maison entière** | 45 pièces | **649,60 €** | 10,9 | 5,4 |

Lecture: les deux pièces à vivre (salle, chambre) coûtent trois jours de bourse, les autres moins de deux. Toute la maison meublée coûte 650 €, moins que l'étage seul (800 €). Son confort atteint 84,5 points, bien au-delà du dernier palier (50): le plus fort bonus de sommeil ne demande pas tout le catalogue, le reste est pour le plaisir.

### 8.3 Le jour de la maison meublée

Modèle du script: la moitié des bourses va aux meubles (le reste: outils, sacs, vêtements, graines); une pièce se meuble dès qu'elle est restaurée, meuble par meuble, et un article encore verrouillé attend sans bloquer les autres; une fois l'étage payé, le coffre commun aide. Hypothèses (`DEBLOCAGES` du script): retour du train au jour 8, repas de l'acte 3 au jour 11, second train au jour 16; ordre des pièces: cuisine, salle d'eau, chambre, troisième pièce, étage. Chaque case: jour où la pièce est restaurée, puis jour où elle est meublée.

**Depuis le 29 décembre 2026** (question 71 du client, `cahier-des-charges.md` 4.6, D56): les jours qui font foi comptent la cueillette, troisième pièce au jour 19 et étage au jour 32 pour le duo médian (`economie-aubrune-cueillette.md`). **Correction du 30 décembre 2026** (question 78): le calcul qui ne compte chaque chose qu'à partir du moment où l'on peut l'atteindre donne la troisième pièce au jour 20 pour le duo médian; c'est lui que le cahier prend (étage inchangé, jour 32). Les jours ci-dessous sont ceux du calcul sans cueillette, tels qu'il les donnait le 5 décembre; corrigé, il donne la troisième pièce aux jours 26, 22 et 22 et l'étage aux jours 43, 35 et 35 (cahier 0.5.4).

| Pièce | Duo tranquille | Duo médian | Duo appliqué |
|---|---|---|---|
| Salle commune | 1, puis 13 | 1, puis 11 | 1, puis 11 |
| Cuisine | 6, puis 14 | 6, puis 7 | 6, puis 7 |
| Cave | 11, puis 15 | 11, puis 13 | 11, puis 13 |
| Chambre | 15, puis 23 | 13, puis 19 | 13, puis 19 |
| Troisième pièce | 25, puis 25 | 21, puis 21 | 21, puis 21 |
| Étage | 42, puis 42 | 34, puis 34 | 34, puis 34 |
| Jardin | 1, puis 14 | 1, puis 12 | 1, puis 12 |
| **Maison meublée** | **jour 42** | **jour 34** | **jour 34** |

Lecture (chiffres de `meubles_aubrune.py`, relancé le 5 décembre après réparation, avec l'ordre conseillé: salle d'eau juste après la cuisine): les meubles suivent les murs. Un duo médian ou appliqué a toute sa maison meublée au jour 34, le jour même où il paie l'étage; un duo tranquille au jour 42. Les meubles ne rallongent donc pas la maison que le client trouvait lente. Seule la chambre attend six jours (médian, appliqué) ou huit (tranquille), parce qu'elle arrive en même temps que les grandes pièces de la salle (débloquées par le repas de l'acte 3). Avec 30 % des bourses seulement: maison meublée au jour 44 (tranquille) et 36 (médian, appliqué); le dernier meuble de l'étage arrive alors deux jours après la pièce. La commande du samedi (environ 60 € par semaine au coffre) n'est pas comptée: elle avance encore l'étage (section 6.1). La salle d'eau n'a pas de liste de meubles: elle n'entre pas dans ce tableau.

### 8.4 Le rayon qui tourne (prêt, à brancher)

Aujourd'hui tout le rayon de Basile reste en vente; les grandes pièces reviennent une fois par semaine. Un rayon qui change demande deux choses hors des données:

1. Une condition de semaine. `season_is` et `weekday_is` ne disent pas « cette semaine-ci ». À demander: `{ "type": "week_is", "weeks": [1] }`, la semaine dans la saison (1 ou 2 avec des saisons de 14 jours). Faute de mieux, la saison seule fait un rayon qui change toutes les deux semaines.
2. Le test « chaque commerce vend chaque article » (`tests/commerces-aubrune.test.ts`) achète chaque ligne dans une partie au printemps, sans amitié: une ligne de saison ou d'amitié y serait refusée (`locked`). Le test doit d'abord rendre vraie la condition de la ligne.

Proposition, à poser une fois ces deux points réglés (champ `unlock` des lignes de Basile):

**Depuis le 29 décembre 2026** (question 71 du client, `cahier-des-charges.md` 4.6, D56): les jours qui font foi comptent la cueillette, troisième pièce au jour 19 et étage au jour 32 pour le duo médian (`economie-aubrune-cueillette.md`). **Correction du 30 décembre 2026** (question 78): le calcul qui ne compte chaque chose qu'à partir du moment où l'on peut l'atteindre donne la troisième pièce au jour 20 pour le duo médian; c'est lui que le cahier prend (étage inchangé, jour 32). Les jours ci-dessous sont ceux du calcul sans cueillette, tels qu'il les donnait le 5 décembre; corrigé, il donne la troisième pièce aux jours 26, 22 et 22 et l'étage aux jours 43, 35 et 35 (cahier 0.5.4).

| Quand | Pièces | Raison |
|---|---|---|
| Printemps | étagère murale garnie, paysage encadré | la cuisine (jour 6) et la chambre (jour 13, duo appliqué) se meublent au printemps |
| Été | miroir sur pied | la troisième pièce (jour 21, duo appliqué) |
| Automne | banc de table, médaillon ovale, tonnelet | l'étage (jour 34, duo appliqué) |
| Hiver | lit simple | la chambre d'amis de l'étage, les visites d'hiver |
| Amitié de Basile, 2 cœurs (`bond_at_least` 200) | vaisselier | au lieu du repas de l'acte 3: il le garde pour qui revient le voir |
| Chambre payée (`aubrune.maison-du-garde.chambre`) | lit double, armoire | au lieu du repas de l'acte 3: on les achète quand on a où les mettre |

Effet estimé, non simulé: la salle commune passe du jour 12 au jour 16 environ pour le duo médian (deux cœurs vers le jour 16 avec une bûche offerte un jour sur deux); la maison meublée ne bouge pas (l'étage reste le dernier).

### 8.5 La baignoire et la salle d'eau (B.9)

Mise à jour du 2026-12-04: la salle d'eau et le savon sont faits (section 4.4). La salle d'eau n'est ni une septième pièce de 3 x 2 m ni un appentis: c'est le bout est de la troisième pièce, avec une douche d'une case. La baignoire prend aussi le savon (`soap: true`). Ce qui suit est la note d'origine.

Le contrat: une salle d'eau à 120 € payée au coffre, hygiène à 100 en 3 secondes, savon parfumé. Ce que permet le logement aujourd'hui: les pièces d'un même niveau ne se chevauchent pas (validateur), le rez-de-chaussée (10 x 7 m) est entièrement pris par la salle, la cuisine, la chambre et la troisième pièce, et l'étage est une seule pièce de 10 x 7 m. Une septième pièce ne tient pas sans changer la carte de l'intérieur. La troisième pièce et l'étage permettent déjà « se laver » (`unlocks: wash`).

Fait: la fiche `commun/meubles/baignoire.json` (modèle `tub` refait ce matin, 2 x 1 m, brique `relieve` « Prendre un bain »: 3 s, hygiène +100 jusqu'à 100, comme la douche du cahier; confort 3, dedans seulement). Elle reste `placeable: false`, sans objet ni ligne de vente: un objet ou un meuble posable sans vignette fait échouer `tests/interface-plume.test.ts`, et le studio ne dessine pas ici. Pour l'ouvrir, une fois la vignette `baignoire` dessinée (artiste 2D): `placeable: true`, l'objet `baignoire` (famille `furniture`, `prop` `baignoire`) et, chez Mado (la fonte, les pieds de fonte), `{ "item": "baignoire", "price": 6000, "dailyStock": 1, "restockDays": 28, "unlock": { "type": "remembered", "key": "aubrune.acte3.train2" }, "payment": "purse-or-chest" }`. Elle se posera là où l'on peut se laver: troisième pièce, étage, puis salle d'eau.

À demander au level designer pour la vraie salle d'eau: une pièce rectangulaire d'au moins 3 x 2 m (baignoire de 2 x 1, un mètre de passage, le coin du miroir), fermée par des murs dans `blocked`, avec une porte et une ardoise de chantier (`maison-chantier-salle-d-eau`). Deux places possibles: un appentis contre le mur sud de la troisième pièce, porte depuis elle (recommandé: la salle d'eau vient avant l'étage, comme son prix le dit; mais l'emprise de la maison grandit sur le plan du bourg); ou une cloison à l'étage côté est (x 34 à 37), loin de l'arrivée de l'escalier (32,5; 214,5), sans toucher au plan du bourg. La pièce, une fois la carte faite:

```json
{
  "id": "salle-d-eau",
  "name": "Salle d'eau",
  "area": { "x": 0, "y": 0, "w": 3, "h": 2 },
  "floor": 0,
  "start": "absent",
  "requires": ["troisieme-piece"],
  "stages": [
    {
      "name": "Carreler et mener l'eau",
      "materials": [{ "item": "planche", "count": 2 }, { "item": "pierre", "count": 6 }],
      "cost": 12000,
      "work": 24,
      "when": []
    }
  ],
  "unlocks": ["wash", "store"],
  "clue": "Derrière un carreau descellé, une boîte à savon en fer-blanc. Dedans, un billet de quai plié en quatre, daté du dernier jour de la ligne.",
  "site": "maison-chantier-salle-d-eau"
}
```

(`area` et `floor` à reprendre de la carte.) Le savon parfumé (1,50 €, Solange) attend sa brique: l'effet n'existe pas (les objets n'ont que `food`, `tool`, `meal`). À demander: un champ d'objet `wash: { "bond": 1.25 }`, consommé à la fin d'un bain (brique `relieve` d'hygiène qui monte à 100) quand le joueur en a un sur lui; tant que son hygiène reste au-dessus de 50, son bonus « Soigné » vaut ce facteur au lieu de 1,2; il s'affiche dans le médaillon d'hygiène (« Soigné, parfumé »). Le cahier dit 1,3, mais `besoins.json` plafonne les bonus à 1,25 (`maxBonus`) et le cahier lui-même dit « aucun bonus ne dépasse 25 % »: recommandation, 1,25.

### 8.6 Le nichoir (B.20)

Existant: le plan `nichoir` (établi, 2 planches, `source: quest`, donné par personne) et l'objet `nichoir` (famille `material`, vignette dessinée). Manque: un modèle 3D (aucun nœud dans `decors.json`), donc une fiche de meuble. Le nichoir n'est pas branché: un objet qui ne sert à rien serait une fausse récompense.

Proposition: **source**, Basile, à sa seconde confidence (`basile-secret-nichoirs`, 4 cœurs), où il raconte ses nichoirs de 1987 et dit « Le vôtre est resté »: un effet `{ "type": "give_plan", "plan": "nichoir" }` dans le nœud `retenir`. **Usage**: meuble du jardin (fiche `nichoir`: 1 x 1, non solide, couche `floor`, `where: outdoor`, confort 1), et l'objet passe en famille `furniture` avec `prop: "nichoir"`. À demander à l'artiste 3D: une boîte de planches de 25 cm, toit à deux pans, trou rond de 3 cm, sur un piquet de 1,6 m (hors de portée des chats, comme les posait Basile). Dix minutes de données une fois le modèle livré.

### 8.7 Les trophées de collection (B.12)

La brique n'existe pas: l'événement `collection_completed` part (`collections/registre.ts`), mais rien ne donne d'objet et aucun fait n'est écrit. À demander (dev gameplay): dans `commun/collections.json`, un champ facultatif `trophy` par catégorie, `{ "<lieu>": "<objet meuble>" }`. Quand une catégorie est complète dans un lieu, une seule fois par partie, le moteur range l'objet directement dans l'inventaire de la maison de ce lieu (pas dans un sac qui pourrait être plein), écrit le fait `collections.<lieu>.<catégorie>` (lu par les quêtes et les dialogues) et annonce `reward_given` aux deux joueurs. Le validateur refuse un trophée qui n'est pas un objet meuble posable. Test court: une catégorie factice de deux entrées, complétée par le test, livre son trophée. Les huit trophées d'Aubrune (modèles à faire, confort 3, uniques):

| Collection | Trophée | Idée du modèle | Pose |
|---|---|---|---|
| Poissons | Brochet sur planchette | brochet sculpté et peint sur une planche de chêne, plaque de laiton gravée « Aubrune » | mur |
| Insectes | Boîte d'entomologiste | coffret vitré de 16 cases, insectes épinglés, étiquettes à la plume | mur |
| Fossiles et trésors | Cabinet de curiosités | petite vitrine à trois étagères: ammonite, dent, vieille pièce, bille d'agate | sol, 1 x 1 |
| Fleurs | Arche fleurie | arceau de fer et de bois couvert des fleurs du carnet | jardin, 2 x 1 |
| Tenues | Mannequin de couturière | buste sur pied de Solange, mètre ruban autour du cou | sol, 1 x 1 |
| Recettes | Batterie de cuivre | barre murale de casseroles et de louches de cuivre | mur |
| Cartes postales et photos | Tourniquet à cartes | présentoir tournant de dépôt de presse, garni de cartes d'Aubrune | sol, 1 x 1 |
| Musiques | Phonographe à pavillon | phonographe à manivelle, pavillon en fleur de liseron | sur un meuble |

### 8.8 Deux signalements pour le level designer

- L'intérieur `maison-rdc` pose sans condition une vingtaine de meubles du catalogue (table, deux chaises, lit double, armoire, patère, horloge, médaillon, panier, deux seaux, chemin de couloir, balai, lampe, corbeille, journal, pots): la maison est meublée avant tout achat, et ces meubles de carte ne se déplacent pas en mode déco. Recommandation: ne garder sur la carte que les restes de la ruine (seau de gravats, balai) et l'ardoise de chantier; le nécessaire passe par l'inventaire de départ (`stock` du logement), le reste s'achète.
- Le baquet de lessive de Margot (`baquet` dans `carte.json`, au bord de la rivière) montre le modèle `tub`, devenu ce matin une baignoire de fonte à robinet: il lui faut un baquet de bois.

## 9. Historique des réglages

| Date | Changement | Raison |
|---|---|---|
| 2026-11-11 | Version 1 | première économie d'Aubrune |
| 2026-11-11 | Rachats: bûche chez Basile 0,60 à 1,40; pierre 0,30 à 0,60; vieille pièce 1,20 à 2,00; radis croquant 1,00 à 2,00 (Café) et 0,80 à 1,40 (Épicerie); omelette 2,20 à 2,80; poissons multipliés par 2,4 (goujon 2,90, ablette 2,40, perche 4,80, tanche 6,00, truite 7,20, brochet 12,00). Plafonds: Basile 12 à 35 €, Colette 45 à 85 €. Pot-au-feu de l'acte 3 conditionné à la cuisine payée. | le client trouve la maison trop lente (cuisine au jour 10, étage au jour 82 pour un duo tranquille) et veut le pot-au-feu dans la cuisine de la maison. Cible: environ deux fois plus vite, 40 à 50 € par jour à l'acte 1. Prix des pièces inchangés (cahier). L'omelette ne peut dépasser 2,89 € sans être rachetée plus cher qu'elle ne se vend (3,50 €, amitié et repas compris), d'où 2,80 €; les œufs crus restent à 1,00 € pour que cuisiner paie toujours. |
| 2026-11-11 | Commande du samedi branchée (section 6.1): 40 lignes à 1,25 fois le meilleur rachat, payées au coffre commun, environ 60 € par semaine; huit lettres. | audit d'Aubrune, B.6; le client trouve la maison trop lente: une rentrée régulière au coffre, sans plafond de commerçant. |
| 2026-11-11 | Collections d'Aubrune: 10 poissons nouveaux rachetés au café (2,00 à 9,60 €), graines de fleurs en rayon (0,30 à 0,50 €), 9 trésors « rares » ajoutés aux fouilles; fleurs, insectes, trésors et nouveaux plats sans rachat. | `collections-aubrune.md`. Le prix moyen d'une prise passe de 4,72 à 4,31 € (plus de poissons communs): duo tranquille 103,30 à 99,40 € (acte 2) et 104,90 à 101,10 € (acte 3); médian et appliqué inchangés (plafond du café). Les fouilles rendent environ 1,50 € de moins par jour en vieilles pièces (non compté par le script). |
| 2026-11-11 | Tourte du quai: étal gratuit retiré de l'épicerie; recette à deux postes (farine, œuf; pommes de terre, poireau); en rayon chez Odette à 12,00 €, une par semaine, dès le retour du train. | audit B.11: le bonus « Mains sûres » était permanent et gratuit. Aucun effet sur le revenu (la tourte ne se revend pas). |
| 2026-11-11 | Coquillages et rivière (cahier 4.7): 8 trouvailles de berge et la girolle, rachetées par Solange (coquille 1,20, escargot d'eau 0,40, galet veiné 0,90, bois flotté 0,70, plume de héron 0,80, plume de martin-pêcheur 2,40, perle 6,00) et le café (coquille 0,60, bois flotté 0,50, tesson 1,00, girolle 1,60); girolle 1,00 à l'épicerie. Coquille et plume de héron ajoutées aux besoins du jour de Solange. | audit B.7. Une tournée complète (19 points, 715 m, environ 9 minutes à deux) rapporte 10,80 € par temps sec en journée, 16 € à l'aube, 20 à 27 € sous la pluie, borné à 10 € par jour chez Solange (plafond): 1 à 2 € par minute, contre 5,90 € pour la pêche (11 poissons, 48,40 € en 8 minutes). Hors du script du revenu. Détail: `carte-aubrune/plan.md`, section 19. |
| 2026-11-11 | Meubles (section 8): 37 meubles nouveaux rendus obtenables (45 en tout), de 4 à 58 € chez Basile, Mado, Solange, Odette, Achille, Margot et Colette, payables de la bourse ou du coffre; plan des bûches rangées donné par Basile (1 cœur); pendule et portrait offerts par deux suites secondaires; fiche de la baignoire (non posable tant que sa vignette manque). | audit B.2, B.9, B.12, B.20. Une pièce à vivre meublée coûte environ 3 jours de bourse (1,5 jour de revenu du duo); la maison entière 650 €, meublée au jour 31 pour un duo médian, le jour de l'étage: les meubles ne rallongent pas la maison. Aucun meuble racheté, donc aucun effet sur le revenu. |
| 2026-12-04 | Cuisine 150 € à 8 € (cuisinière d'Émile remontée par Basile); bœuf du pot-au-feu offert par Honorine, légumes par Colette. | robot de l'histoire, blocage B1: le duo arrive au pot-au-feu au jour 8 avec environ 32 €. Section 4.2. Revenu par jour inchangé; maison payée deux à trois jours plus tôt. |
| 2026-12-04 | Cuisine revenue à 150 € (décision du client: « vrai palier d'épargne, annoncé dès l'acte 2 »): annonce dans la scène du règlement, suite « La cuisine d'Émile » au carnet avec le compte du duo; jarret et légumes du pot-au-feu toujours offerts. Pot de confiture de mûres chez Rosalie, 2,00 €, accepté par Honorine et Léon à la place des bocaux d'Odette. | sections 4.2 et 4.3. Robot: devis payé au jour 10 (annonce au jour 4), 167,20 € gagnés par ses gestes; calcul: deux à trois jours pour un duo qui travaille un quart de ses journées. Maison: chiffres d'avant le 2026-12-04 retrouvés (cuisine jour 6, étage jour 31 pour le duo médian). |
| 2026-12-04 | Salle d'eau: 120 €, 2 planches, 6 pierres, 24 s, après la cuisine (devis de Basile, suite « La salle d'eau » au carnet), douche à 100 en 3 s; savon parfumé à 1,50 € chez Solange, bonus Soigné à 1,3. | plan de fin d'Aubrune, 3.3; section 4.4. Deux jours d'épargne après la cuisine (jour 8 pour le duo médian, calcul); la chambre glisse d'autant si la salle d'eau passe avant. Aucun rachat, aucun effet sur le revenu. |
| 2026-12-05 | Durées de la maison mises à jour (décision du client, Q55: garder le jeu tel qu'il est): duo appliqué cuisine jour 6, salle d'eau jour 11, chambre jour 13, troisième pièce jour 21, étage jour 34; duo tranquille, étage jour 42. | sections 4.6 et 8 (tableaux des jours); calcul du manager, non rejoué par `economie_aubrune.py`; autres colonnes à recalculer. |
| 2026-12-05 | Durées de la maison recalculées par `economie_aubrune.py`, réparé (salle d'eau de 120 € et rayon tournant lus dans les données): salle d'eau 9, 8, 8; chambre 15, 13, 13; troisième pièce 25, 21, 21; étage 42, 34, 34 (tranquille, médian, appliqué). Le jour 11 de la salle d'eau est corrigé en jour 8 (médian, appliqué) ou 9 (tranquille). | sections 4.4 et 4.6; les durées viennent du script; aucun prix ni gain du jeu changé. |
| 2026-12-05 | Pierre à aiguiser retirée de la vente (décision du client): on répare les outils uniquement à la meule de la forge, 2 €. Retirée du rayon de la forge (section 1), de la ligne de prix (section 2), du bonus de la tourte (section 2), des offres du comptoir (section 5) et de la liste des objets vendus sans modèle (section 6). Aucun total recalculé. | décision du client du 2026-12-05. |
| 2026-12-05 | Sections 3, 6.1, 8.2 et 8.3 recalculées sur la sortie des scripts réparés (`economie_aubrune.py`, `meubles_aubrune.py`): revenu brut du duo médian à l'acte 3 130,37 € (au lieu de 133,60), maison meublée au jour 42, 34, 34, ou 44, 36, 36 avec 30 % des bourses; confort final 84,5. | `meubles_aubrune.py` plantait (signature de `jours_de_la_maison` changée avec la salle d'eau): corrigé. Aucun prix ni gain du jeu changé. |
| 2026-12-30 | Besoin du jour de la Menuiserie: bûche, bois flotté ou pierre, à tour de rôle (il n'avait que la bûche, payée 2,10 € tous les jours au lieu de 1,40); rachats de bois flotté 0,60 et de pierre 0,50. Aucun meilleur rachat ne change. Tous commerces: jamais le même besoin deux jours de suite s'il y en a plusieurs. À trois besoins ou plus, chaque cycle les fait tous paraître une fois, dans un ordre tiré de la graine et du cycle: jamais plus de quatre jours ouverts sans la bûche chez Basile, cinq au calendrier si une fête tombe dedans: un jour où une fête ferme les commerces ne compte pas dans le tour (au tirage libre, 23 % des parties passaient sept jours sans elle en 60 jours, treize au pire). Limite connue: une partie 0.24.0 reprise en pleine journée peut changer d'ardoise ce jour-là, une fois, de la même façon chez les deux joueurs. | relecture du lot B, GA01, GA02, GA07, EK01, EK03, EK04. `economie_aubrune.py` compte les prix ordinaires, sans besoin du jour: ses chiffres ne changent pas. |
| 2026-12-30 | Besoin du jour selon la saison: mûres été et automne, coquelicot et tomate printemps et été, radis printemps et automne, truite hors de l'hiver. Margot rachète aussi la pierre 0,40 (besoin du printemps et de l'hiver, le muret de la cour) et la bûche 0,40 (automne et hiver, le poêle); Odette le goujon 0,80 (besoin de l'hiver, soupe de poisson). L'œuf n'entre au tour d'Odette et d'Achille que le lendemain de sa vente dans l'histoire, faite au prix convenu. Chaque commerçant dit son besoin en fin de conversation. Aucun meilleur rachat ne change, ni aucun jour de la maison, avec ou sans cueillette. | relecture GQ: l'ardoise réclamait des objets introuvables, chez Margot tout l'hiver. |
