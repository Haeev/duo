# Journal de composition du plan d'Aubrune

Ce journal garde l'histoire des raisons qui était écrite en commentaires dans `construire_plan.py`, le script qui a
composé le plan en code de la version 1 à la version 9 (dernier état: commit `007894a7`). Depuis l'ADR 0024, le plan
est en données (`games/la-petite-ligne-2/donnees-src/lieux/aubrune/plan/`): chaque élément y porte son « pourquoi »,
et ce journal ne se complète plus. Les règles citées ici sont tenues par `controler_plan.py` et `controler_trouvailles.py`.

Lecture: un titre par bloc du script, dans son ordre; sous chaque titre, les notes du bloc; une ligne « `code`: note »
reprend une note écrite au bout d'une ligne de données (le code est abrégé).

## Version 1: le premier plan

Vitesses du jeu (m/s): marche 1,5 et course 3,2 (décision du client, 2026-11-10; avant: 3 et 5).

## Version 2: l'ouest allongé de 64 m (décision du client)

Tout ce qui est à l'est de x = 44,5 (bourg, moulin, île, Côte, ferme, tunnel) glisse de 64 m vers l'est;
le poste, le sémaphore, la vanne et la prise du bief restent au bord ouest. La tranchée passe de 80 à 144 m.

Le ponton (acte 1) avance sur l'eau: la zone du bourg l'englobe, la rivière (acte 2) le contourne.

La Côte s'arrête à x 100: à l'ouest, le bois du pourtour (décor), qui n'a ni chemin ni raison d'être jouable.

La voie: une clairière au poste, puis une tranchée de 6 m entre deux talus (hors jeu de part et d'autre):
les frênes de V2b la barrent d'un talus à l'autre, on ne les contourne pas.
La descente du poste est un sentier de 4 m entre deux haies: le portillon V11 la barre d'un bord à l'autre.

Le tunnel: la courbe (séparée de la Côte par un talus), le tunnel sous l'éperon, l'escalier de service et la
clairière du belvédère. Le rocher de l'éperon est hors jeu: on ne passe du belvédère au tunnel que par l'escalier (V10).

## Version 2: verrous visibles, lisières habillées

Chaque verrou a un objet posé dans le monde et sa phrase « pas encore » (tutoiement; [[f|m]] pour les accords).

Habillage des lisières: ce qui se voit là où une zone s'arrête (jamais un mur nu). Règle par paire de voisins,
exceptions par position. Voisin « hors » = hors des zones (décor), « bord » = bord de la carte.

## Version 2: sols (type de terrain partout)

- `SOLS_SUPPL = [`: rectangles de sol particuliers (x, y, l, h), posés après les parcelles

## Version 2: gabarits des bâtiments (assets-src/decors/gabarits.toml)

Façades écrites dans le repère du monde (nord en haut), le modèle est posé en rotation 0. position: de 0 à 1
depuis la gauche vue de dehors (maison.py). Couleurs: noms du nuancier [couleurs] de gabarits.toml.

Version 9: les anciens gabarits arrondis sont retirés du jeu; le modèle encré du bâtiment sort de sa fiche
(`donnees/lieux/aubrune/batiments/<id>.json`, chaîne `assets-src/decors/batiments-aubrune`).

## Version 2: mobilier de lieu

type: meuble du jeu (donnees/commun/meubles) quand il existe; modele: entrée de gabarits.toml (ou à créer).
regarde: ce que le banc regarde (le contrôle vérifie qu'il y fait face).

Lampes du dehors: chacune a son meuble du jeu (`reverbere`, `lanterne-de-quai`, `lanterne-de-porte`), dont le modèle
porte la lumière (manifeste des décors). Une lanterne de quai tourne sa potence vers la voie (rotation 2: le nord);
une lanterne de porte est vissée sur la façade, à côté de la porte, et regarde la rue.

Ronces de la maison (type `ronces-maison`, ressource du même nom): des ronces à arracher, pas à cueillir. On les
arrache à la bêche que Basile vient de prêter, racines comprises, sinon elles repoussent; la hache sert aux chênes de
la lisière. Toute saison (la partie commence au printemps), rien à récolter, et elles ne reviennent jamais: le jardin
et le pignon sont dégagés pour de bon. L'étape `debroussailler` passe quand les deux sont arrachées (condition
`harvested`). Les mûres de l'été et de l'automne sont dans la tranchée (`ronces-tranchee-*`, type `ronces`).

## Version 2: ressources (pêche, culture, récolte, fouille)

heures: plages de l'horloge du jeu; saisons: printemps, été, automne, hiver (toutes si absent).

Objets du jeu posés pour les ressources qui ont déjà leur type de meuble (briques de récolte).

## Version 2: intérieurs (un fichier par niveau)

rect des pièces en coordonnées locales (0, 0 au coin nord-ouest de la pièce, 1 case = 1 m).
meubles: (id, type du jeu ou None, modèle, x, y, rotation); points: (id, x, y, rôle, qui).
porte: (x, y, regard en arrivant) côté intérieur; escaliers: liens vers un autre niveau.

Tailles des types de meubles du jeu (`donnees/commun/meubles`): le plan dessine et contrôle l'emprise réelle.

La salle et la cuisine ne font qu'une pièce (la salle commune d'une maison de garde): la cloison qui les
séparait, avec la table et les chaises posées à cheval sur deux rangées, isolait la porte d'entrée de tout
le reste. La table contre le mur nord, près de la porte (une chaise au bout, une devant); le lit double
contre le mur est, tête au mur, entre la table et les feux; au milieu, 2 m libres de la porte au refend
(ouvert en y 2-3 vers la chambre et l'escalier de la cave), à l'escalier de l'étage et aux feux.

Les pensionnaires traversent la cuisine pour monter: baie de 2 m (x 3-4), la table à l'ouest, près du
fourneau, hors du passage de la baie à l'escalier (coin sud-est).

L'escalier arrive sur un palier de 2 m (x 5-6) qui mène tout droit à la pension: les pensionnaires ne
traversent plus la chambre d'Odette, qui ouvre sur le palier (porte en x 4, y 6).

Version 9: la psyché au fond de la cabine, face au nord: on entre par la boutique et on se voit en face.

## Version 3: raccord à l'histoire écrite (actes 2 et 3)

1. La voie: l'histoire ouvre la zone « v » dès l'article 7 (V2), avant les frênes (V2b). La plus grande part de la
zone est donc avant les frênes: la tranchée, puis la plaine du garage où dort le wagon (« Un wagon dort sur la voie
de garage », fiche de quête), puis un étranglement de 7 m où les frênes sont couchés, juste avant le poste.

2. Le portillon de la berge du moulin (V4): l'ancien tracé passait par un coin du bourg et posait un second carré
de V4 sur le sentier de l'Île, qui fermait la rivière même après la leçon de pêche (V1). Il descend maintenant
droit du pré du meunier à la berge, entre le moulin et la haie du bourg.

Le carrefour des Crêtes (k1) était dans le carré de la porte haute du cimetière (V7): tant que Marthe n'a pas
prêté la clé, le sentier des Crêtes était coupé sur la grille (vu par le contrôle de l'ordre de l'histoire).

Ordre réel des verrous dans l'histoire (fiches de quêtes et de scènes; le contrôle le relit dans les fiches).
antichambre: nœuds d'une zone qu'on peut atteindre avant l'étape qui l'ouvre, avec la raison.

3. Ce que l'histoire utilise et que la carte n'avait pas (section 7 de ecriture-actes-2-3.md).
Chênes qui repoussent (ressource « chene », 3 jours): la lisière pour l'acte 2, la coupe pour l'acte 3.

Pierres plates (ressource « caillou », 1 jour): la grève du gué (bg) et la grève de l'Île (i4).

Mûres de la tranchée (ressource « ronces »): sur les bords, la voie reste libre (3 m entre elles).

Poules et ponte: le poulailler du jardin (brique « shelter », pondoirs), son parc au sud, hors des chemins.

Le wagon oublié: une caisse de wagon sur la voie de garage, la cabane de Jeanne.

Réchaud de la cuisine (fait aubrune.maison.rechaud), puis cuisinière: les deux sont posés dans la cuisine.

Un meuble contre le mur sud a sa façade au nord (rotation 2): la cuisinière et le plan ne tournent plus le dos à la pièce.

L'allée du jardin longe le mur sud de la maison, entre la maison et le potager, et finit au poulailler.

Natures des parcelles (exportées dans le terrain par l'outil du paquet) et nouvelles parcelles.

Nature des repères (le rendu en tire la silhouette).

Coins de pêche du lieu (champ `fishing` de lieu.json): l'assembleur cherche les cases d'eau et écrit la proposition.
Poissons et poids: proposition du level design, à équilibrer par le game designer.

Ce que l'histoire attend et qu'aucun type de `donnees/commun/` ne fait encore (rien n'est inventé ici).

4. Les six intérieurs qui manquaient. Porte intérieure au droit de la porte du plan (x local = x porte - x emprise - 0,5).

Le coin cuisine n'a plus de cloison (elle enfermait le fourneau derrière le plan de travail): il s'ouvre
derrière le comptoir. Les deux tables, contre les murs est et ouest, laissent l'allée de 2 m (x 2-3) de la
porte au comptoir; les chaises regardent leur table.

L'arc entre la nef et la base du clocher fait 2 m (y 5-6): on y monte à deux, vers la chambre des cloches.

L'escalier est dans le coin sud-ouest: on en sort vers le nord, dans la salle (vers le sud, c'était le mur).

La table et ses chaises à l'est de l'allée de la porte (x 3-4): elles fermaient la salle en diagonale,
l'armoire et la moitié est n'étaient plus atteignables, et une chaise barrait l'entrée.

## Version 4: manques relevés la nuit du 2026-11-11

1. La grue à eau: la locomotive fait de l'eau en face du château d'eau, qui la remplit par une conduite enterrée
(8 m, droit vers le sud). Elle est au bord nord de la voie, colonne à 2,2 m de l'axe des rails: son bras
pivote au-dessus du tender. Repère en données (`landmarks.kind`), modèle livré `water-crane`.

2. Les lits des habitants qui dormaient debout (section 8 de ecriture-suites-secondaires.md).
Marthe: une pièce de 5 x 5, porte à l'est sur la rue de l'Église (au droit de la porte du plan); le lit contre
le mur ouest, au fond, loin de la rue; la table contre le mur sud, sous la fenêtre au soleil. Ni cuisinière ni
armoire: on ne cuisine ni ne range chez une voisine.

Berthe: le meunier dort au moulin, au grenier au-dessus des meules: il entend la meule et la vanne la nuit.
Le lit dans le coin nord-ouest, loin de l'escalier (sud-ouest) et des sacs de grain (est).

3. Un pommier et deux touffes de coquelicots (types `pommier-d-automne` et `coquelicots`). Revenu possible ajouté,
tirages à leur moyenne (méthode de economie-aubrune.md, section 3): pommier 2 tirages de 1 à 2 pommes par jour,
en automne seulement (2026-11-11, game-designer), 3 x 0,70 = 2,10 EUR; coquelicots 1 à 2 fleurs par jour et par
touffe, au printemps et en été, 1,5 x 0,60 = 0,90 EUR chacune. Total: 1,80 EUR par jour au printemps et en été,
2,10 EUR en automne, rien en hiver.

4. L'enclume dehors, contre le mur ouest de la forge, sous l'auvent qui donne sur la rue de l'Église: Mado y tape
côté rue, face à l'est (poste `mado-enclume`), le foyer est derrière le mur.

Le râtelier de Basile, dos au mur est de l'atelier (il était à 1,2 m du mur, sans appui), à côté de la porte;
le poulailler du jardin posé sur ses cases (3 x 2), sa rampe au sud vers le parc.

5. Sols: « prairie » était un second nom du pré (`pre`), que le rendu connaît; les autres natures sans aspect sont
listées dans plan.md (section 15), leur aspect et leur semis d'arbres relèvent du rendu.

6. La traversée de service ne coupe plus le bout du quai: le quai s'arrête 3 m avant la halte (27 m), la
traversée passe entre les deux, au niveau des rails, et l'on monte sur le quai d'une marche (bordure de 12 cm).

## Version 5: revue visuelle du 2026-11-11 (corrections 2 et 5)

1. Intérieurs habités. Objets d'intérieur livrés le 2026-11-11 (`donnees/commun/meubles`), posés selon qui vit là.
Règles (contrôlées par `verifier_habite` plus bas et par controler_plan.py):
- Le rendu pose un objet de la carte au sol (`base: 0`) et n'a pas de champ « posé sur »: les objets de plateau
(couche `top`: lampes, pendule, journal, livres, bocaux, boîtes, pots, bouquet, corbeille de pain) attendent
ce moyen; leur place prévue est dans plan.md (section 16). Ici: objets de sol, tapis et objets muraux.
- La caméra regarde du sud-ouest (lacet 45): les murs nord et est restent debout, les murs sud et ouest sont
coupés. Un objet mural va donc au mur nord (rotation 0, dos au nord) ou au mur est (rotation 3), jamais sur
une fenêtre ni une porte (relevé des fenêtres du rendu), jamais sur une cloison (le rendu ne la dessine pas).
- 1,5 m libres devant chaque porte et chaque escalier (les deux cases devant); aucun objet sur un point;
rien dans l'emprise prévue d'un meuble encore sans modèle (guichet, tableau, meules, autel, leviers, cloche).
- Un objet haut (vaisselier, poêle) se pose contre un mur debout ou à plus de 0,75 m d'une fenêtre.

La maison du garde: les joueurs la meublent eux-mêmes (stock, décoration); on n'y met que ce qu'une salle
commune a toujours, et dans la moitié en ruine les outils du déblayage.

Le baquet de la toilette (hygiène à 100, cahier 4.4) n'est plus un objet de la carte: c'est un meuble des
joueurs, déjà posé à l'arrivée en (21,5; 214) du lieu, soit (7,5; 4) ici, rotation 3 (`furnished` de
`logements/maison-du-garde.json`). Même place: entre le pied du lit et le refend, en long, au chaud à trois pas
des feux et du seau de la pompe, hors de la vue de la porte; 1 m libre le long du refend. Fixe, il prenait la
dernière place libre de la salle: les joueurs le rangent pour faire de la place, ou le déplacent plus tard.

Colette: « le tabouret du bout devient le tien » (à trois cœurs).

Le tabouret du bout du comptoir attend: devant ce comptoir d'une case, il prendrait la place du client.
Pas de bûches: toute case pleine de la rangée y 1 enfermerait la cuisinière, et (3; 0) est le seul passage
vers la place de Colette derrière le comptoir.

Odette: épicerie devant, cuisine et souper des pensionnaires derrière; « le bocal de derrière: les cerises de sa mère ».

Achille: « à moitié endormi »; le fournil derrière, la boutique devant.

Solange: ancienne comédienne (« a quitté la scène par trac »).

Mado: rit fort, tape; elle écrit à Barnabé sur des fers à cheval.

Basile: trois mots par phrase; il parle à ses planches et prête son rabot.

Armand: instituteur et secrétaire de mairie; il fait la leçon au squelette (modèle à créer).

Margot et Paulin: la salle commune de la ferme.

Marthe: sèche, exacte; « un coup de cloche en moins pour sa sœur ».

Berthe: sa meule s'appelle Marguerite, comme sa mère.

2. Vues de jour trop vides dehors. Seuls des types de meubles sans brique de récolte (le décor ajouté n'est pas
récoltable, l'économie ne bouge pas). Les rochers, buissons, herbes sauvages, tonneaux, caisses, bancs de ferme,
tas de bûches, puits, auges et clôtures ont un modèle livré mais aucun type de meuble: listés dans plan.md (section 16).

ferme (220, 162): les champs des Delmas et leur potager.

talus (196, 141.5): l'arrière du logis de la ferme, entre son mur nord et la rivière.

clôture (151, 101.5): le pré des cheminots, entre leur chemin et la clôture de la voie.

berge (195.5, 127.2): l'arrière de la pension d'Odette, la berge et la grève.

rue du bourg (204, 124): la place, la tonnelle et la descente au ponton.

orée (104, 90): la plaine du garage, au bord du ballast.

3. Fouilles qui ont leur fiche de ressource (`donnees/commun/ressources/<id>.json`): l'objet la porte (`resource`).

## Version 6: objets posés sur les meubles, décor du dehors (2026-11-11)

1. Le moyen qui manquait existe: un objet d'une pièce déclare `on` (l'identifiant de son porteur, dans la même
pièce) et le rendu le pose sur le plateau (`top` de la fiche du porteur; `src/donnees/poses.ts`). La place de
chaque objet se donne dans le repère du modèle du porteur (gx le long du meuble, gz vers sa façade), sur la
partie du plateau que le modèle laisse libre (relevé des sommets au-dessus du plateau: la balance et les bocaux
du comptoir d'Odette, la cafetière de Colette, les miches d'Achille, les coupons de Solange restent seuls).
Règles (controler_plan.py, `controler_habillage`): porteur dans la pièce, avec `top`; centre dans la boîte du
modèle du porteur; pas deux objets l'un dans l'autre; rien qui monte à 1,3 m ou plus à moins de 0,75 m d'un mur
(le rendu y décalerait une fenêtre). Rien ne se pose sur un tabouret ni sur une chaise: on s'y assoit.
Les objets posés ne bloquent pas et ne se visent pas: on s'assoit toujours à la table, le comptoir sert toujours.

pièce: (suffixe, type, porteur, gx, gz, rotation par rapport au porteur, pourquoi)

Objets de sol ajoutés pour tenir 12 petits objets par pièce de vie (même règles que la version 5).

2. Décor du dehors sans récolte (fiches du 2026-11-11 sur des modèles déjà livrés: rocher, gros rocher, buisson,
herbes hautes, tonneau, caisse, banc de ferme, tas de bûches, puits, abreuvoir de pierre, baquet, clôture).
Les objets du plan qui attendaient ces types les reçoivent, recentrés sur leur case.

Le tonneau de la terrasse du café (251,6; 106,6) reste sans type: posé, il barrerait la Grand-Route (posé
ailleurs en version 9).
Vues du dehors (captures `ensemble-*`, critère du directeur artistique: aucune zone vide de plus de 4 x 4 m à
l'écran). Rien sur un chemin, une route, un seuil, un nœud ni contre un point; rien de récoltable.

ferme (220, 162): le potager de la ferme se clôt côté pré (les poules et les bêtes n'y entrent pas) et reste
ouvert sur le chemin des Champs, où l'on charge les cageots. Les pierres sorties du labour s'entassent au bord.

talus (196, 141.5): l'arrière du logis, la pente vers la rivière.

clôture (151, 101.5): le pré des cheminots le long de la voie.

berge (195.5, 127.2): la grève et le bout de la tonnelle.

orée (104, 90): le sous-bois au nord de la voie passe à la forêt par des buissons et des pierres moussues; la
friche du garage, à l'ouest, garde ses herbes et ses ronciers bas.

## Version 7: le décor des fêtes et des veillées (2026-11-11)

Chaque objet porte `when` (conditions du jeu, `src/simulation/lieux/presents.ts`): il n'existe que pendant sa fête.
`event_is` en `begun` tient du début de la fête jusqu'à l'aube suivante: le décor paraît quand la fête commence et
disparaît quand le bourg range. `fete` (nom court) sert aux contrôles et au tableau de plan.md. Règles tenues par
controler_plan.py (`controler_fetes`): rien sur la voie ni sur les deux rangées du bord du quai (le train du samedi
y ouvre ses portes); rien sur un point, un nœud, une porte et les deux cases devant elle; un objet solide jamais
sur une route, une rue, un chemin ou un sentier (seules les lisses barrent la route, c'est leur rôle: on les
contourne par l'accotement), et à 1 m au moins de chaque poste d'habitant de sa fête; tout poste de la fête reste
atteignable depuis le quai, son décor posé.

Manifeste des décors livrés: qui porte une lumière (`light`), pour le tableau de plan.md.

- `NUIT = 1230`: 20 h 30: la nuit tombe, chacun pose son lumignon (écriture des fêtes, section 3)
- `AUBE = 360`: borne de fin de plage: `begun` s'éteint de toute façon à l'aube
1. Fête des barrières fleuries (printemps, passage à niveau). Les lisses fleuries sont baissées par la scène
d'ouverture (`les-lisses-en-fleurs`, fait `aubrune.barrieres.lisses` = `baissees`) et relevées par la clôture
(`levees`): entre les deux, elles barrent la route du Gué (« la route du Gué est fermée, pour la plus belle
raison de l'année »), une au nord et une au sud de la voie, bras est-ouest en travers de la route de 5 m. On passe
à pied par l'accotement (une case d'herbe de chaque côté). Relevées, elles ne se dessinent pas: aucun jour ordinaire
ne montre de lisse (le modèle levé n'existe pas), la fête ne fait pas exception.

2. Nuit des lumignons (été). Le jour (10 h à 20 h 30), les vingt et un lumignons coulés refroidissent sur le
parvis, en rangs au pied de la façade, à l'est du portail (Marthe y coule la cire, poste marthe-parvis). La nuit
(20 h 30 à l'aube), chacun a posé le sien là où il compte (écriture des fêtes, section 3), à un ou deux mètres de
son poste de nuit: une lumière par âme, du parvis à tout le bourg. Le lumignon n'est pas solide.

qui, x, y, où et pour qui (écriture des fêtes, section 3)

Rosalie repart à 22 h: son lumignon ne brûle que jusque-là, sur le quai, au pied de son poste (la locomotive est à
l'arrêt devant, et rien ne se pose sur les deux rangées du bord).

3. Concours de la soupe (automne, place). Deux marmites sur leur feu, de part et d'autre de la rue du Bourg, au nord
de la place (rangées 112 et 113): à l'ouest la soupe des mères, côté épicerie où se tiennent Odette et Colette
(pl-o); à l'est la panade du moulin, à l'est de la pompe, que l'on atteint toujours par l'ouest et le sud. Le
banquet au sud-est de la place, à côté du banc d'Honorine qui préside (sa place et le devant du banc restent
libres). L'ardoise du palmarès au coin nord-est, face au sud: on la lit depuis le carrefour (pl).

4. Veillée du premier train (hiver, quai) et veillées du quai. Le quai fait 5 m de profondeur, et le train du samedi
reste à quai jusqu'à 22 h: les deux rangées du bord restent libres (3 m avec la troisième), la rue qui longe le
quai au sud aussi; le brasero et la table vont sur la dernière rangée du quai, le reste sur l'herbe au sud de la
rue ou hors du quai. Une file de trois guirlandes court sur la bande d'herbe au sud du quai (poteau de
chaque guirlande à l'ouest, poteau de bout à l'est), du banc ouest au passage vers la Grand-Route: commune aux
veillées, à la veillée d'hiver et à la fête des barrières (le quai-o y accueille Ambroise, Martial et Rosalie).

Veillée du premier train seulement: la table de la tourte, la banderole et le tonneau (l'estrade est permanente).

L'estrade de la veillée est devenue permanente en version 9 (`estrade-fanfare`, même place): plus de doublon.

## Version 8: coquillages et rivière (cahier 4.7, 2026-11-11)

Trouvailles de berge: une ressource par sorte de rive (`donnees/commun/ressources/<id>.json`), un meuble du même
identifiant qui la porte, un point par case au bord de l'eau, jamais sur un chemin ni un seuil. Le meuble porte le nom
de sa ressource: une ligne de plus ici suffit pour un point de plus. Contrôle: `controler_trouvailles.py`.
Pas de coquillage de mer: Aubrune est dans les terres (mulettes, escargots d'eau, galets, bois, faïence, plumes).

acte 1, la grève du gué: graviers au pied de la berge, à l'ouest des pierres plates (rangée 129, cailloux)

acte 1, le lavoir et sa rigole: ce qu'on casse en lavant file avec l'eau claire

acte 1, la rive aval: les saules têtards où le héron guette au lever du jour

acte 2, l'Île: la grève de la vanne et l'anse du bief

acte 3, l'étang de la Côte: la vase du bord, côté digue (eau dormante: escargots d'eau)

acte 3, les girolles: sous-bois humide au carrefour du haut (c6), de part et d'autre du chemin, jamais dessus

Modèle de repli de chaque meuble (manifeste des décors) en attendant les siens: liste pour l'artiste dans plan.md.

## Version 9: ce que les lots du 2026-11-11 laissaient à poser

Raisons détaillées dans plan.md, section 20.
1. L'estrade de la fanfare de la halte, permanente, là où la Veillée du premier train posait la sienne: sur l'herbe
à l'ouest de la route du Gué, face à l'est (le quai, le train à quai, le carrefour de la Grand-Route).

2. Le panneau de la commande du samedi, sur le quai, à côté du poteau où l'on monte et à 3 m de Rosalie.

3. Le tonneau du café: sur la terrasse d'herbe rase au sud de la Grand-Route, où sont aussi les quilles.

4. Les lisses ordinaires du passage gardé (`lisse-de-passage-a-niveau`): en travers de la route du Gué, socle à
droite de qui arrive, jamais là où la lisse fleurie est baissée (plan.md, section 20).

6. Les ardoises du chantier de la maison (lot du chantier, 2026-11-11), ajoutées à la main dans l'intérieur: l'assembleur
efface tout objet absent du plan, elles entrent donc dans le plan avec leur condition. L'ardoise de la salle quitte
le milieu de la pièce (elle y coupait le passage de 2 m de la porte au lit et aux escaliers) pour la cloison ouest.

5. Ménage des modèles retirés le 2026-11-11 (`assets-src/decors/README.md`): un objet typé prend le modèle de sa fiche
(celui que le rendu dessine); un objet à créer garde le nom du modèle encré à faire (`fingerpost`, `letter-box`,
`crossing-gate`...).
