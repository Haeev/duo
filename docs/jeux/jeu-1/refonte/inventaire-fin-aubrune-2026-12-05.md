# Inventaire prouvé de ce qui sépare encore Aubrune de 100 % (2026-12-05)

Mis à jour le 2026-12-05 à 4 h (état du dépôt à `da7b9553`): les lignes devenues fausses sont corrigées sur preuve (souvenir de tenue, touches réglables, ardoises, parcours à deux, musique sur machine lente, liste `a_reprendre`, cahier à jour); le reste du texte est celui du relevé de 3 h.

Auteur: qa-testeur (junior). Base: tête de `claude/stoic-lamport-lueey2` (fusion `9dcefa50`, « intègre les modèles de la revue 5 »), jeu `games/la-petite-ligne-2`, version du paquet 0.22.0. Rien n'a été modifié dans le code ni dans les tests.

## Méthode et preuves lancées

Chaque ligne du plan (`plan-fin-aubrune.md`, lots 1 à 5) et chaque exigence d'histoire et de contenu du chapitre Aubrune du cahier (6.2 à 6.4, 4.7 à 4.9, 12) est confrontée aux données, au code, aux tests et aux captures du dépôt. Aucun « fait » sans preuve citée.

Commandes lancées ici (depuis `games/la-petite-ligne-2`), toutes vertes:

| Lot de tests | Résultat |
|---|---|
| blocages-aubrune, salle-d-eau, trophees, demandes, quilles, course-draisine, rayon-tournant, mode-deco, baquet-maison, outils-restants, manques-gabarits, manques-histoire, objectifs-lieux, suspendu, tenues-boutique, manifeste, gestes-a-deux, adoption, reconnexion-activites | 19 fichiers, 157 tests passés |
| rendu/personnages, rendu/saisons, rendu/revue-5-rendu, rendu/budget-tuiles, trouvailles-berge, meubles-obtenables, habitants-aubrune, commande-du-samedi, musique-jouee, seance, sauvegarde, collections-aubrune, suites-secondaires-aubrune, acte-1-aubrune, actes-2-3-aubrune, fetes-aubrune, analyse-quetes, coherence, aide, secousse, gabarits, poids-paquet, tenues-boutique, chantier, endurance, blocage-besoins | 26 fichiers, 263 tests passés |
| rendu/gestes-personnages, rendu/outils-en-main | 2 fichiers, 12 tests passés |
| rendu/batiments-etats, rendu/gestes-activites | 2 fichiers, 19 tests passés |
| musique-accord, peche, cuisine, elevage, carnet-collections-moteur, objectifs-mots, points-de-quete, lieux-verrous, interface-annonce | 9 fichiers, 57 tests passés |
| decision-a-deux, garde-choix, decision-rappel, musique-accord | 4 fichiers, 16 tests passés |
| `pnpm exec tsc --noEmit` | aucune erreur |
| contrôle des tirets (U+2014, U+2013) sur tout le dépôt | aucune occurrence |
| recherche de `TODO`, `FIXME`, `XXX`, `HACK` dans `src`, `donnees`, `tests`, `outils`, `assets-src` | aucune occurrence (donc aucun TODO sans référence) |
| recherche de `console.log`, `debugger` dans `src` | aucune occurrence |

Non lancé ici, et pourquoi:
- Les 39 parcours à deux joueurs (`pnpm test:e2e`; `playwright test --list` donne 39 tests dans 29 fichiers de `tests/e2e/`, dont les six nouveaux de `2cdc2b66`: quilles, salle d'eau, pêche, musique, draisine, commande du samedi): longs et lourds en rendu logiciel. Leur couverture est lue dans les fichiers, pas rejouée. Le relevé de 3 h comptait 34 parcours dans 23 fichiers.
- Le robot de l'histoire entier (`pnpm test:longues`, environ 30 minutes): son dernier résultat (2026-12-04) est repris de `robot-histoire.md` section 10.
- Toute mesure de fluidité: impossible ici (WebGL en rendu logiciel), à relever sur le PC (touche F9).
- Les suites complètes (`pnpm exec vitest run` entier) : la routine du manuel veut une seule passe en fin de cycle, avant publication.

Remarque de lecture: `docs/feuille-de-route.md` est datée du 2026-11-08 et ne dit rien de la refonte d'Aubrune (elle décrit la démo de la 0.13). Elle n'est donc pas une source d'avancement pour ce chapitre; l'avancement réel est dans le plan, les revues et le dépôt.

## Bilan en chiffres

- **Lots 1 à 5 du plan: 41 lignes** (les lignes 1.8 et 3.11, qui regroupent plusieurs sujets, sont comptées pour 1 et 3). **24 faites, 11 en partie, 6 manquantes au relevé de 3 h; à 4 h, après les lignes 1.8, 1.11, 3.11a, 3.11b, 3.11c, 4.6 et 5.1 reprises ci-dessous: 31 faites, 7 en partie, 3 manquantes** (recompte arithmétique des seules lignes corrigées, les autres n'ayant pas été relues).
- Exigences d'histoire et de contenu du cahier (tableau B, 24 lignes): **21 faites, 3 en partie, 0 manquante** (les manques du chapitre sont dans les lignes du plan et dans la traçabilité des critères).
- Modèles à reprendre (`a_reprendre`, `assets-src/decors/recoltables-aubrune/recoltables.toml`): **0 entrée ne reste** (`a_reprendre = []` depuis `da7b9553`, « 18 derniers modèles repris »; 43 restaient au relevé de 3 h, 119 au relevé du 4 décembre).
- Revue visuelle n° 5: **8,8 sur 10** (Aubrune n'est pas à 9). Les six défauts N6 à N11 ont reçu un correctif fusionné après la revue, mais aucune revue n° 6 ne l'a regardé.

## A. Les lots du plan, ligne par ligne

Effort: petit (moins d'une demi-journée), moyen (une à deux journées), gros (plus). Statuts: fait, en partie, manque.

### Lot 1: les broutilles

| Ligne | Exigence | Statut | Preuve | Ce qui manque précisément | Effort | Qui |
|---|---|---|---|---|---|---|
| 1.1 | Ronces à arracher (bloquant) | fait | `donnees/commun/ressources/ronces-maison.json` (verbe « Arracher », `after: gone`, bêche); étape `debroussailler` finie par `harvested` sur `ronces-maison-1` et `-2` dans `quetes/le-train-de-5h12.json` (l.241-251); `tests/blocages-aubrune.test.ts` (« la bêche les arrache, l'étape passe », sauvegarde de la 0.22.0 rejouée, invité qui voit partir les ronces); e2e `tests/e2e/recolte.spec.ts` (R1, trois coups de bêche) | rien | - | - |
| 1.2 | « Dors à la pension »: texte, repère, coucher dès 15 h | fait | étape `nuit-pension`: objectif « deux lits à l'étage de l'épicerie, par l'escalier du fond de la cuisine. On se couche dès {coucher} », `target.point: pension-lit-a`; `tests/objectifs-lieux.test.ts` (repère au pied d'un lit, par les portes) | rien | - | - |
| 1.3 | Relevé de tous les objectifs qui désignent un lieu | fait | `tests/objectifs-lieux.test.ts` (relevé mécanique sur toutes les quêtes de tous les lieux: sommeil, point atteint, objets récoltés, intérieurs par leurs portes) vert | le « tableau des écarts » écrit n'existe pas, mais le test le remplace et ne remonte aucun écart | - | - |
| 1.4 | Outils de Basile jamais au sol, sac plein, rattrapage | fait | `tests/blocages-aubrune.test.ts` (« sac plein: Basile garde les outils et le dit; vidé, il les donne; rien au sol », partie existante, rattrapage 0.22.0, dons de scènes et de lettres) | rien | - | - |
| 1.5 | Assise au centre du tabouret, de la chaise, du banc | fait | `tests/rendu/personnages.test.ts` l.376-425 (« s'assoit sur le dessus du tabouret, au milieu », assise mesurée de la chaise gardée); `src/rendu/personnages/assise.ts` | aucune capture « assis sur le tabouret, la chaise, le banc » trouvée dans `captures/` (seulement `jeu-encre-assis.png`, `jalon1-deux-vues-assis.png`, anciennes) | petit | qa-testeur ou dev-gameplay-3d |
| 1.6 | Hygiène à 100 sans la salle d'eau: baquet `relieve`, posé à la maison | fait | `donnees/commun/meubles/baquet.json` (brique `relieve`, `amount: 100`, `cap: 100`); `tests/baquet-maison.test.ts` (déjà posé dans une partie neuve, rangeable, remis une fois dans une partie 0.22.0) | rien | - | - |
| 1.7 | Nichoir: une source et un usage | fait | `commun/plans/nichoir.json`, `commun/objets/nichoir.json`, `commun/meubles/nichoir.json`, `dialogues/basile-secret-nichoirs.json`; `tests/meubles-obtenables.test.ts` l.250 (plan donné par Basile, meuble du jardin seulement), `tests/fabrication.test.ts` l.212-234 | rien | - | - |
| 1.8 | Petits textes: signe d'odeur, ardoise du besoin, libellés des touches | fait (4 h) | odeur: les dialogues utilisent « Pff ! » (`dialogues/leon-hygiene.json`, `jeanne-hygiene.json`), aucun « Pouah » dans `src/`, et l'écart est fermé dans le cahier 0.4 (historique, ligne « signe de l'odeur »); touches: voir 3.11b; ardoise: voir 3.11a | rien | - | - |
| 1.9 | Sauvegarde au coucher | fait | `src/sauvegarde/declencheur.ts` l.2 et l.38 (`brick_used` de la brique `sleep`); `tests/sauvegarde.test.ts` l.258-259 (`wantsSave` vrai au coucher) | rien | - | - |
| 1.10 | Souvenir de tenue; changer d'apparence chez Solange | en partie | miroir de la mercerie: `tests/blocages-aubrune.test.ts` l.303 (« chacun y rouvre l'éditeur, change d'apparence et de genre gratuitement »); souvenir de tenue (fait à 4 h, `cf4ce70f`, fusion `86d10722`): condition « porte telle pièce » dans `src/donnees/schemas/regles.ts` et répliques `dialogues/*-souvenir-tenue.json`, voir 3.11c | le miroir n'est prouvé qu'en simulation: aucun parcours à deux (e2e) sur le miroir | petit (miroir e2e) | qa-testeur |
| 1.11 | Cahier à jour: les 16 contradictions de l'audit (section D) | fait (4 h: cahier en version 0.4, une ligne d'historique par point corrigé; relevé de 3 h conservé ci-dessous pour mémoire) | au relevé de 3 h, `cahier-des-charges.md` était toujours à la version 0.3 du 11 novembre (dernier changement de l'historique l.829). Contradictions alors lisibles: « maquette de train miniature » (l.637-638, 793), « douze foyers » (l.560), confidences « à 2 et à 4 cœurs » (l.408), signe de l'odeur (l.669); retraits décidés par le client le 11 novembre (q30 à q33: Nour et Inès en réserve, ricochets et balles de foin, Armand acheteur, fossile en morceaux, pellicule, meule gratuite, repas avec un habitant) et jamais reportés au cahier | réécriture des 16 points et des retraits, nouvelle version et historique | petit | game-designer |
| 1.12 | Décision à deux qui se validait en martelant Espace | fait (code); publication non constatée | commit `40b1cced` dans l'historique; `tests/decision-a-deux.test.ts`, `tests/garde-choix.test.ts` (Espace martelé ne tranche jamais, Entrée tranche), `tests/decision-rappel.test.ts`: 16 tests verts | aucune version après 0.22.0: `package.json` et `duo-game.json` sont à 0.22.0, aucun commit de montée de version après `fc9fdc86`; la 0.22.1 annoncée par le plan n'existe pas dans le dépôt (la publication en ligne n'a pas pu être vérifiée d'ici) | petit | manager, ingenieur-build |

### Lot 2: le filet de sécurité

| Ligne | Exigence | Statut | Preuve | Ce qui manque précisément | Effort | Qui |
|---|---|---|---|---|---|---|
| 2.1 | Robot qui joue toute l'histoire par de vrais gestes | fait | `tests/longues/histoire-vrais-gestes.longue.ts` (+ `aides-robot.ts`, `aides-histoire.ts`, `aides-metiers.ts`, `partie.ts`), rangé dans `pnpm test:longues`; rapport `robot-histoire.md` section 10: passe du 2026-12-04, 163 étapes, 162 sans triche | non relancé ici (30 minutes); le test est resté hors de `pnpm test` comme prévu | - | - |
| 2.2 | Relevé mécanique des `giveItem` et `carry` des tests d'actes | fait | `robot-histoire.md` section 1 (acte 1, actes 2 et 3, suites, blocages: chaque aide et ce qu'un joueur ferait) | une quarantaine d'appels `giveItem` ou `carry` subsistent dans les tests d'actes (37 occurrences de ces deux mots dans `acte-1`, `actes-2-3`, `suites-secondaires`), justifiés par le robot qui rejoue les mêmes étapes sans triche | - | - |
| 2.3 | Correction de chaque blocage trouvé | en partie | `tests/longues/blocages-connus.ts`: reste `la-guerre-de-la-soupe.truite` (truite qui ne mord que par temps de pluie, couvert ou brume); recours ajouté le 2026-12-04 (`colette-truite-patience`, `achille-truite-secours`) mais la fiche dit « entrée à retirer au prochain passage du robot, une fois le long test relancé »; l'autre entrée (`quotidien.argent`) est de l'outillage | relancer le robot long pour prouver que le recours débloque et retirer l'entrée | petit | qa-testeur (relance), dev-gameplay-3d |
| 2.4 | Invité qui revient en pleine activité | fait | `tests/reconnexion-activites.test.ts` vert (dans le lot de 157 tests); e2e `tests/e2e/reseau.spec.ts` (reconnexion de l'invité en pleine partie, hors activité) | pas de parcours e2e de reconnexion pendant une pêche, une cuisson ou un chantier | petit | qa-testeur |

### Lot 3: les moyens

| Ligne | Exigence | Statut | Preuve | Ce qui manque précisément | Effort | Qui |
|---|---|---|---|---|---|---|
| 3.1 | Gestes manquants dans `body.glb` | fait | `body.glb` contient 25 clips (carry, chop, cook-stir, dig, fish-*, hammer, idle, pick-low, pickup, play-wind, pump, pump-lever, reach, reach-up, run, saw, shake, sit, sow, walk, wash, water); `tests/rendu/gestes-personnages.test.ts` (« chaque geste nommé par les données a son clip », durée 0,6 à 1,3 s, retour au repos) vert; captures `captures/gestes-2026-12-04/` | le chiffre « 31 actions des données » du plan n'a pas pu être recompté: le test prouve que tout clip nommé par les données existe, pas le nombre 31 | - | - |
| 3.2 | Outil en main | fait | `assets/commun/objets/en-main.json`: 15 modèles tenus (bêche, bêche forgée, hache, hache forgée, marteau, marteau forgé, arrosoir, arrosoir de cuivre, sac de graines, canne, épuisette, cuillère, scie, clarinette, cornet); `tests/rendu/outils-en-main.test.ts` (8 essais dont outil factice ajouté par les données seules); captures `captures/outils-en-main-2026-12-04/` (16 fichiers) | captures de chaque outil « chez les deux joueurs »: non trouvées (vues de l'Atelier, un seul joueur) | petit | qa-testeur |
| 3.3 | Salle d'eau et savon parfumé | fait | `tests/salle-d-eau.test.ts` (devis de Basile, 120 € à l'ardoise, douche à 100 en 3 s, savon à 1,3, partie antérieure rattrapée); `donnees/lieux/aubrune/quetes/la-salle-d-eau.json`; capture `captures/salle-d-eau-2026-12-04/` | pas de parcours e2e (voir 5.1) | - | - |
| 3.4 | Trophées de collection (8) | fait | 8 fichiers `commun/meubles/*troph*`; `tests/trophees.test.ts` (trophée donné une fois, rangé à la maison, collection factice, survie à la sauvegarde); captures `captures/trophees-2026-12-04/` (8 fiches, 1 planche) | pas de parcours e2e | - | - |
| 3.5 | Petites demandes (8 à 10, une par jour) | fait | 10 fichiers dans `donnees/lieux/aubrune/demandes/` (+ `demandes.json`); `tests/demandes.test.ts` (« jamais deux demandes le même jour, jamais le même habitant deux jours de suite », saisons, gabarit) | pas de parcours e2e; la bulle n'a pas de capture dédiée trouvée | petit | qa-testeur |
| 3.6 | Quilles au café | fait | `donnees/lieux/aubrune/jeux/quilles-de-la-halte.json`; `tests/quilles.test.ts` (à deux: mises, rôles alternés, quille annoncée, partage; départ d'un joueur; pause; plafond de gain; quille d'honneur), `tests/audio-quilles.test.ts`; captures `captures/quilles-2026-12-04/` | pas de parcours e2e à deux (le plan l'exige: « en simulation et en parcours ») | moyen | qa-testeur |
| 3.7 | Course de draisine et rayon tournant | fait | `tests/course-draisine.test.ts`, `tests/rayon-tournant.test.ts`, `tests/audio-course.test.ts` verts; captures `captures/draisine-2026-12-04/` | pas de parcours e2e (voir 5.1) | - | - |
| 3.8 | Meubles en deux teintes différentes | fait | commit `d809269f` (« sépare les teintes miel et sauge »); fiches `*-miel.json` et `*-sauge.json`; captures `captures/modeles-2026-12-04/fiche-etagere-miel.webp` et `fiche-etagere-sauge.webp` | la « planche des deux teintes côte à côte » n'existe pas: deux fiches séparées, comparaison non faite à l'écran | petit | directeur-artistique |
| 3.9 | Modèles provisoires remplacés (poteaux, boîtes aux lettres, panneau de commande, diapason, trouvailles de berge) | fait | `recoltables.toml` l.1648-1700 (`fingerpost`, `letter-box`, plumes de héron, coquilles, mulettes, limnées...); commit `d809269f`; `tests/trouvailles-berge.test.ts`; aucun mot « provisoire » dans les données sauf `quille-d-honneur.json` | le « panneau de commande » n'a pas d'entrée repérable sous ce nom dans les données ni dans `recoltables.toml` (le commit le cite): non retrouvé; le texte `pourquoi` de `commun/meubles/quille-d-honneur.json` dit encore « Modèle provisoire (la vitrine de fossiles) » alors que le vrai modèle est branché (commit `40d2ad6f`) | petit | stagiaire (texte) |
| 3.10 | Score cumulé dans Duo, vignette rechargée, Duo 0.4.1 | en partie | code fait: commits `e0009f00` (résumé de séance reçu, historique local) et `e8e75c06` (vignette rechargée); côté jeu `tests/seance.test.ts` (avancement, résumé de trois nombres) | `apps/duo/package.json` est à 0.4.0: pas de 0.4.1, pas de release marquée « Latest », pas d'essais Electron de cette version | petit | dev-plateforme, ingenieur-build |
| 3.11a | Ardoise du besoin du jour devant chaque boutique | fait (4 h) | ardoises posées devant six commerces (épicerie, fournil, mercerie, forge, atelier de Basile, ferme) par `2e57f7ef` (fusion `50477848`), puis celle du café par `d5be9b38` (fusion `54fc431d`); logique dans `src/rendu/lieu/ardoises.ts`, réglages dans `reglages-ardoises.ts`, test `tests/rendu/ardoises.test.ts`; le texte reste aussi dans l'écran de boutique | rien | - | - |
| 3.11b | Touches des mini-jeux lues par les actions du manifeste | fait (4 h) | pêche, musique et draisine lisent `keysOf` depuis `88b8f28f` (fusion `316aa049`), boutique, atelier, commande et dialogue depuis `53162506` (fusion `71b13202`); `tests/touches-manifeste.test.ts`. Relevé de 3 h, pour mémoire: fait pour les quilles (`src/interface/quilles/index.ts` l.224-226, `keysOf(action)`); reste en dur: pêche (`src/interface/peche/index.ts` l.217-253: KeyA, KeyD, KeyS, Space, Backspace), musique (`src/interface/musique/index.ts` l.446-475; touches de jeu `reglages.ts` l.134), draisine (`src/interface/vehicule.ts` l.167-173), boutique, atelier, commande, dialogue | la reconfiguration par la plateforme (actions `rebindable`) ne touche ni la pêche, ni la musique, ni la draisine; actions du manifeste à déclarer (`duo-game.json`) et lues dans ces trois écrans, avec libellés selon la disposition | moyen | dev-gameplay-3d |
| 3.11c | Souvenir de tenue (condition « porte telle pièce », répliques) | fait (4 h) | condition « porte telle pièce » dans `src/donnees/schemas/regles.ts` (l.75-76), répliques `donnees/lieux/aubrune/dialogues/*-souvenir-tenue.json` (huit fichiers: Achille, Basile, Colette, Léon, Mado, Margot, Odette, Solange), `cf4ce70f` (fusion `86d10722`); `tests/souvenir-de-tenue.test.ts` (condition, une seule fois, exemplaire factice, une réplique par habitant écrit) | rien | - | - |
| 3.12 | Baquet de bois et nichoir: modèles et vignettes définitifs | fait | `recoltables.toml` `wash-tub` (baquet rond cerclé de fer) et `nichoir` (modèles propres, pas dans `a_reprendre`); `tests/baquet-maison.test.ts`; `captures/baquet-2026-12-04/` | rien (le baquet montre un baquet rond et non « la baignoire » du plan: écart de choix, cohérent avec la fiche) | - | - |

### Lot 4: les gros

| Ligne | Exigence | Statut | Preuve | Ce qui manque précisément | Effort | Qui |
|---|---|---|---|---|---|---|
| 4.1 | Mode déco refait (vraie maison, souris, fantôme, grille, ancien plan supprimé) | en partie | maquette `maquettes/mode-deco/`; `src/interface/deco/`, `src/rendu/deco/`; `tests/mode-deco.test.ts` (12 essais, dont verrou entre joueurs et chaise tournée vers la table); e2e `tests/e2e/deco.spec.ts` (poser, tourner, verrou, ranger à deux); captures `captures/mode-deco-2026-12-04/`; plus de plan 2D dans `src/interface/deco/` | « captures notées 9 sur 10 »: aucune note trouvée pour le mode déco dans les revues visuelles 1 à 5 (elles notent les lieux, pas les écrans) | petit | directeur-artistique |
| 4.2 | Gestes des activités | fait | `donnees/commun/gestes/` (10 gestes: pêche en 4 temps, cuisiner, pomper l'eau et la draisine, scier, jouer clarinette et cornet); `tests/rendu/gestes-activites.test.ts` (10 essais) vert; captures `captures/gestes-2026-12-04/` | rien | - | - |
| 4.3 | Saisons et météo à l'écran | en partie | `tests/rendu/saisons.test.ts` (feuillage roux, neige au sol, pluie et neige, gabarit, option basse, un seul maillage borné) vert; captures `captures/saisons-2026-12-04/` (printemps, été, automne clair et pluie et pluie de nuit, hiver clair et neige et neige de nuit: 9 images) | « coût mesuré avec l'outil F9 »: aucun relevé; pas de capture de pluie ni de temps couvert au printemps et en été | petit (captures), puis chez le client (F9) | tech-artist; client |
| 4.4 | Le bourg qui change au fil des actes | fait | 157 occurrences de `"when"` dans `donnees/lieux/aubrune/carte.json`; `tests/rendu/batiments-etats.test.ts` vert; captures `captures/bourg-qui-change-2026-12-04/` (grand-route, moulin, place: début, après acte 2, après acte 3) | rien | - | - |
| 4.5 | Fluidité sur le PC gardée | en partie | `tests/rendu/budget-tuiles.test.ts` (12 appels, triangles bornés à 64 312) et `budget-tuiles-2026-12-05.md`; la végétation regroupée par tuile (commit `594ca966`) | aucun relevé F9 depuis la 0.22.0; ne se mesure que sur le PC | petit (client) | client |
| 4.6 | Les 120 anciens modèles de `a_reprendre` | fait (4 h) | `[volumes] a_reprendre = []` dans `recoltables.toml` (l.1968), depuis `65564b02` (fusion `da7b9553`); 43 entrées restaient à 3 h, 119 au relevé du 4 décembre | rien (revoir les captures des 18 derniers modèles à la prochaine revue visuelle) | - | - |
| 4.7 | Revue visuelle complète, chaque écran et lieu à 9 ou plus | en partie | `revue-visuelle-5-2026-12-05.md`: ensemble 8,8; zones sous 9: Grand-Route 8,5, Berge-rivière-gué 8, Maison du garde 8, Carrefour ouest 8,5 (non revu), intérieurs 7,8 (moulin 7, maison-étage 4) | défauts N6 à N11 corrigés par commits `4121255d` (trémie encastrée, chapeau de vanne), `acea862c` (une seule horloge pour la forge, globes éteints), `e85a196f` (banc isolé retiré) mais jamais revus; arbre de roue en attente du client (fiche `donnees/commun/meubles/arbre-de-roue.json` existe, non posé); N8 (fond de baie à la caméra du jeu) à regarder; écrans d'interface non notés; pension et atelier de Basile non revus | gros | directeur-artistique |

### Lot 5: la clôture

| Ligne | Exigence | Statut | Preuve | Ce qui manque précisément | Effort | Qui |
|---|---|---|---|---|---|---|
| 5.1 | Parcours à deux joueurs des nouveautés (musique, draisine, commande du samedi, pêche à deux, salle d'eau, quilles, déco) | fait (4 h: 40 parcours à deux annoncés, 39 comptés par `playwright test --list`, dans 29 fichiers; six nouveaux: quilles, salle d'eau, pêche, musique, draisine, commande du samedi, `2cdc2b66`, fusion `f5ef7758`; restent sans parcours: trophées, petites demandes, miroir de la mercerie) | au relevé de 3 h: seul le mode déco a son parcours (`tests/e2e/deco.spec.ts`). `tests/e2e/maison.spec.ts` couvre le devis et la cuisine à l'ardoise de chantier, pas la salle d'eau. Les six autres n'existent qu'en simulation (`musique-jouee`, `course-draisine`, `commande-du-samedi`, `quilles`, `salle-d-eau`) ou en aide non branchée: `tests/aides-peche-a-deux.ts` n'est appelé par aucun `*.spec.ts` | six parcours e2e à écrire: musique (duo), draisine (course à deux), commande du samedi (livraison à Rosalie), pêche à deux (épuisette), salle d'eau (devis, douche), quilles; plus, hors liste: trophées, petites demandes, miroir de la mercerie, ronces arrachées par la bêche en parcours d'histoire. Total actuel: 34 parcours dans 23 fichiers (le plan dit 32) | moyen | qa-testeur |
| 5.2 | Revue de code de l'architecte sur les lots 1 à 4, recette entière, poids du paquet | manque | seule `revue-code-2026-11-11.md` existe (0.21.0, 22 fusions du 10-11 novembre); le poids est tenu par `tests/poids-paquet.test.ts` (vert, décors 8,04 Mo, bâtiments 14,09 Mo) | revue de code des lots récents; recette entière (suite complète, e2e, copie sans documentation) à lancer en fin de cycle | moyen | architecte-technique; qa-testeur |
| 5.3 | Publication, check-list de séance, liste « à tester chez le client » | manque | seule `recette-client-0.22.0.md` existe (pour la 0.22.0, avec cinq relevés F9); aucune version suivante dans le dépôt | check-list de séance pour la prochaine version (nouveautés: salle d'eau, quilles, draisine, musique, déco, saisons, tenues, demandes, trophées) et publication | petit | qa-testeur (check-list), manager (publication) |
| 5.4 | Séance de validation du client, relecture du chapitre | manque | décision du client, rien à constater dans le dépôt | séance et retours | - | client |

## B. Exigences d'histoire et de contenu d'Aubrune (cahier 4.7 à 4.9, 6.2 à 6.4, 12)

| Exigence | Statut | Preuve | Ce qui manque précisément | Effort | Qui |
|---|---|---|---|---|---|
| Prologue « Terminus » jouable (6.3, CA-30) | fait | `tests/train-de-nuit.test.ts`, `tests/photo-prologue.test.ts`, `tests/prologue-heure.test.ts`; e2e `prologue.spec.ts`, `prologue-reprise.spec.ts`, `photo.spec.ts`; scènes `donnees/lieux/aubrune/scenes/` | CA-30 (moins de 15 minutes sans autre aide que les bulles) jamais chronométré par un humain | petit (client) | client |
| Acte 1 « Logement fourni », y compris le rebondissement de 5 h 12 | fait | `tests/acte-1-aubrune.test.ts` (vert), e2e `acte-1.spec.ts`, scène `la-sonnerie-de-5h12.json`, quête `le-train-de-5h12.json` | rien | - | - |
| Acte 2 « La minute d'écart » (pendule, signal à deux, commande, dénouement, lettre de Rosalie) | fait | `tests/actes-2-3-aubrune.test.ts` (vert), `tests/commande-du-samedi.test.ts` (16 essais), `quetes/la-minute-d-ecart.json` | scène asymétrique du signal à deux jamais jouée en parcours e2e | moyen | qa-testeur |
| Acte 3 « Ceux qui partent » (cave, photo, coutume, pot-au-feu, halte de nuit, dénouement obligatoire à deux, fin, Veillée) | fait | `tests/actes-2-3-aubrune.test.ts`, `quetes/ceux-qui-partent.json`, `la-cuisine-d-emile.json`, scènes `l-autorail-creme.json`, `la-barriere-se-leve.json`; robot long (162 étapes sur 163 sans triche) | dénouement à deux et photo de nuit absents des parcours e2e | moyen | qa-testeur |
| Six suites secondaires (La Baronne, guerre de la soupe, fantôme du moulin, fanfare, lettres en retard, robe et cloche) | fait | `tests/suites-secondaires-aubrune.test.ts` (vert), 6 fichiers dans `quetes/` | écarts connus entre le tableau 6.4 et ce qui est débloqué (audit D.7: perche meunière et non friture, pain perdu et non brioche, etc.): à acter dans le cahier (1.11) | petit | game-designer |
| Habitants: 20 écrits à la fin (6.2) | fait par décision | 21 fichiers dans `habitants/` (dont Rosalie, Anatole, Martial); `tests/habitants-aubrune.test.ts` « vingt et un habitants écrits, Martial Roques compris »; client q30: Nour Belkacem et Inès Garrigue « en réserve pour un autre lieu » | le cahier 6.2 liste toujours Nour et Inès (1.11) | petit | game-designer |
| Souvenirs: 12 répliques par habitant dont 4 sur l'autre joueur (R41) | fait | `tests/habitants-aubrune.test.ts` l.246 (« au moins 12 souvenirs atteignables, dont 4 sur ce que fait ta moitié »), l.413 | rien: la part « tenue portée » est faite (3.11c, 4 h) | - | - |
| Confidences à 2 et à 4 cœurs (4.9) | fait | `tests/habitants-aubrune.test.ts` l.351 « aux seuils du cahier: la première à 2 cœurs, la seconde à 4 » | rien | - | - |
| Petites demandes (R40, CA-28) | fait | voir 3.5 | e2e absent | - | - |
| Repeuplement et bourg qui change (R42) | fait | voir 4.4; `tests/habitants-aubrune.test.ts` l.536 (trains qui ramènent Rosalie et le Contrôleur) | rien | - | - |
| Potager, basse-cour, cuisine, fabrication | fait | `tests/recolte.test.ts`, `tests/elevage.test.ts`, `tests/cuisine.test.ts`, `tests/fabrication.test.ts`, `tests/chantier.test.ts`; poules d'Odette par `adopt_animal` dans `dialogues/odette-poules.json` | rien | - | - |
| Pêche (3 temps, aide, épuisette à deux, CA-23) | fait | `tests/peche.test.ts`, `tests/peche-appats-uniques.test.ts`, `tests/aide.test.ts`; gestes `pecher-*.json`; capture `captures/peche-a-deux.png` | pas de parcours e2e à deux | moyen | qa-testeur |
| Insectes, fouilles, coquillages et rivière, photo | fait | 17 insectes dans `commun/insectes/`; ressources `fouille-*.json`, `point-de-fouille.json`, `coquilles-de-greve.json`, `mulettes-du-bief.json`; `tests/trouvailles-berge.test.ts`, `tests/collections-aubrune.test.ts` | rien (fossile en morceaux retiré par le client, q33) | - | - |
| Musique jouée (4 touches, duo, accordage et diapason, q32) | fait | `tests/musique-jouee.test.ts` (plus de vingt essais, dont réseau à 50 ms), `tests/musique-accord.test.ts`; `donnees/commun/objets/diapason.json`, `dialogues/armand-accordage.json`; capture `captures/musique-duo.png` | rien à 4 h: parcours e2e `tests/e2e/musique-a-deux.spec.ts` (`2cdc2b66`), touches lues par le manifeste (3.11b), et le jugement des notes suit l'heure de session et non les pas de l'hôte (`979c98e2`, fusion `b71817ae`): sur machine lente (image de plus de 267 ms) des notes jouées justes étaient comptées envolées (0 juste sur 48 mesuré), corrigé, difficulté inchangée, test de machine lente ajouté | - | - |
| Petites activités: quilles, draisine | fait | voir 3.6 et 3.7 | e2e absents | - | - |
| Événements: quatre fêtes (barrières fleuries, lumignons, soupe, Veillée) | fait | `tests/fetes-aubrune.test.ts` (les quatre fêtes tombent un samedi 13), 14 fichiers dans `evenements/` | rien | - | - |
| Collections: 16 poissons, 16 insectes, 12 trésors, 12 fleurs, 12 cartes, 8 musiques, 18 recettes; trophées | fait | `tests/collections-aubrune.test.ts` l.92, `tests/trophees.test.ts` | « Tenues: 15 pièces par catégorie »: couvert par `tests/tenues-boutique.test.ts` (vert), non recompté ici | - | - |
| Hygiène: remarque d'odeur, malus, baquet puis douche (CA-10) | fait | `tests/blocage-besoins.test.ts`, `tests/besoins.test.ts`, `tests/salle-d-eau.test.ts`, e2e `besoins.spec.ts` | rien | - | - |
| Mémoire des parties: sauvegarde, résultat de séance, score cumulé (CA-34) | en partie | `tests/sauvegarde.test.ts`, `tests/seance.test.ts`; sauvegarde au coucher (1.9) | côté Duo, version à publier (3.10) | petit | ingenieur-build |
| Contrôles: tout au clavier, touches reconfigurables (CA-14) | fait | `duo-game.json` (actions); `tests/interface.test.ts`; `tests/touches-manifeste.test.ts` | rien à 4 h: pêche, musique, draisine, boutique, atelier, commande et dialogue lisent les touches du manifeste (3.11b) | - | - |
| Critères d'acceptation CA-01 à CA-38 traçables | en partie | 16 CA cités par un test (CA-01, 02, 05, 07, 08, 09, 14, 15, 17, 18, 20, 23, 26, 33, 34, 35) | 22 CA ne sont nommés par aucun test ni rapport (CA-03, 04, 06, 10, 11, 12, 13, 16, 19, 21, 22, 24, 25, 27, 28, 29, 30, 31, 32, 36, 37, 38): beaucoup sont couverts sans être nommés (par exemple CA-28 par `demandes.test.ts`); il manque la matrice « critère, test, résultat » | moyen | qa-testeur |
| Textes d'histoire incomplets ou marqués provisoires | fait | recherche de `provisoire`, `à écrire`, `à compléter`, `lorem`, texte vide dans `donnees/lieux/aubrune/`: aucun texte d'histoire marqué provisoire ni vide; seul `commun/meubles/quille-d-honneur.json` porte « Modèle provisoire » dans un champ `pourquoi` (périmé, voir 3.9). Les documents `ecriture-acte-1.md` section 6 et `ecriture-fetes.md` section 8 listent encore des « manques » datés d'avant les poses | mettre ces deux documents à jour | petit | stagiaire |
| Textes en dur dans le code | fait | recherche de textes français dans `src/` hors fichiers de textes: seulement `src/interface/endurance.ts` (`STAMINA_TEXTS`, constante de textes lue par lecteurs d'écran) et `src/atelier/catalogue.ts` (outil de studio, pas le jeu) | rien d'exigible | - | - |
| TODO sans référence | fait | aucune occurrence | rien | - | - |

## C. Modèles provisoires restants: la liste `a_reprendre` (vide à 4 h)

Mise à jour de 4 h: la liste `a_reprendre` est vide (`a_reprendre = []`, `recoltables.toml` l.1968), depuis `65564b02` (fusion `da7b9553`, « 18 derniers modèles repris »: trains, château d'eau, sémaphore, pigeonnier, roue du moulin, réverbère, tranchée, estrade, lisse, meule, vaisselier, coin de pêche, potager). Les 25 cultures avaient été reprises avant (`b3fd48aa`). Plus aucun modèle ne s'affiche en `A REPRENDRE`. La liste ci-dessous est le relevé de 3 h, gardé pour mémoire; la revue visuelle suivante regardera les 18 derniers modèles de près.

Source du relevé de 3 h: `games/la-petite-ligne-2/assets-src/decors/recoltables-aubrune/recoltables.toml` l.1951-1963.

- **Cultures (25)**: `crop-capucine-1`, `crop-capucine-1-thirsty`, `crop-capucine-2`, `crop-carotte-1-thirsty`, `crop-giroflee-1-thirsty`, `crop-giroflee-2`, `crop-marguerite-2`, `crop-muguet-1`, `crop-muguet-1-thirsty`, `crop-muguet-2`, `crop-nigelle-2`, `crop-pomme-de-terre-1`, `crop-pomme-de-terre-1-thirsty`, `crop-pomme-de-terre-2`, `crop-rose-des-lacombe-1`, `crop-rose-des-lacombe-1-thirsty`, `crop-rose-des-lacombe-2`, `crop-tomate-1`, `crop-tomate-1-thirsty`, `crop-tomate-2`, `crop-tomate-2-thirsty`, `crop-tomate-3`, `crop-tournesol-1`, `crop-tournesol-1-thirsty`, `crop-tournesol-2`.
- **Véhicules (4)**: `luggage-van`, `passenger-coach`, `railcar`, `tank-engine`.
- **Ouvrages (7)**: `water-tower`, `semaphore`, `mill-wheel`, `dovecote`, `rail-cutting`, `rail-cutting-b`, `street-lantern`.
- **Meubles et aménagements (7)**: `bandstand`, `dresser`, `meule`, `garden-bed`, `garden-bed-watered`, `crossing-gate-flowered`, `fishing-spot`.

Ces entrées sont des modèles dont les défauts de volume (trou, flottement, traversée) sont connus; ils s'affichent en `A REPRENDRE` sans faire échouer la construction. Aucun mot « provisoire » ne subsiste dans les fiches de données hors `quille-d-honneur.json`. Dix fiches de meubles `*-essai` (et `porte`) n'ont pas de modèle, mais ne servent qu'au lieu d'essai `essai-gare` (`tests/logement.test.ts`, `tests/rendu/decors.test.ts`): hors périmètre.

## D. Manques classés par effort croissant

### Petit

1. Texte `pourquoi` périmé de `commun/meubles/quille-d-honneur.json` (« Modèle provisoire ») alors que le vrai modèle est branché. Qui: stagiaire.
2. Mettre à jour `ecriture-acte-1.md` section 6 et `ecriture-fetes.md` section 8 (listes de « manques » d'avant les poses). Qui: stagiaire.
3. Relancer le robot long pour prouver le recours de la truite et retirer l'entrée de `blocages-connus.ts` (2.3). Qui: qa-testeur puis dev-gameplay-3d.
4. Capture « assis sur le tabouret, la chaise, le banc » (1.5) et capture des outils tenus chez les deux joueurs (3.2). Qui: qa-testeur.
5. Captures de pluie et de temps couvert au printemps et en été (4.3). Qui: tech-artist.
6. Planche des deux teintes miel et sauge côte à côte (3.8). Qui: directeur-artistique.
7. Note du directeur artistique pour le mode déco et les écrans (4.1, 4.7). Qui: directeur-artistique.
8. Revue visuelle n° 6 pour valider N6 à N11 et regarder N8 à la caméra du jeu (4.7). Qui: directeur-artistique.
9. Parcours e2e du miroir de la mercerie (1.10), de la reconnexion en pleine pêche ou cuisson (2.4). Qui: qa-testeur.
10. FAIT (4 h, cahier 0.4): cahier à jour: 16 contradictions, retraits du 11 novembre, signe de l'odeur, Nour et Inès (1.11).
11. Check-list de séance pour la prochaine version et liste « à tester chez le client » (5.3). Qui: qa-testeur.
12. Montée de version du jeu (0.22.1 ou suivante) et publication; Duo 0.4.1 avec essais Electron et release « Latest » (1.12, 3.10, 5.3). Qui: manager, ingenieur-build, dev-plateforme.

### Moyen

13. FAIT pour les six nouveautés (4 h, `2cdc2b66`): parcours e2e à deux de la musique, de la draisine, de la commande du samedi, de la pêche à deux, de la salle d'eau et des quilles (5.1). Reste: trophées et petites demandes. Qui: qa-testeur.
14. FAIT (4 h): ardoise du besoin du jour devant sept commerces (3.11a).
15. FAIT (4 h): touches de la pêche, de la musique et de la draisine lues par le manifeste (3.11b).
16. FAIT (4 h): souvenir de tenue, condition de données et répliques (3.11c).
17. Matrice de traçabilité CA-01 à CA-38 (critère, test, résultat) pour les 22 critères non nommés. Qui: qa-testeur.
18. Revue de code de l'architecte sur les lots 1 à 4 et recette entière en fin de cycle (5.2). Qui: architecte-technique, qa-testeur.
19. Arbre de roue du moulin: décision du client attendue, fiche existante, pose à faire (+0,1 sur la note d'ensemble selon la revue 5). Qui: client puis artiste-3d.
20. Parcours e2e de l'acte 2 (signal à deux) et du dénouement de l'acte 3 à deux. Qui: qa-testeur.

### Gros

21. FAIT (4 h, `da7b9553`): les modèles de `a_reprendre` sont tous repris, la liste est vide (4.6).
22. Amener la revue visuelle à 9 partout: Grand-Route 8,5, berge 8, maison du garde 8 (étage vide), carrefour ouest 8,5 (non revu), intérieurs 7,8 (moulin 7, maison-étage 4) (4.7). Qui: directeur-artistique, puis reprises.

### Hors d'ici (client)

- Relevé F9 du PC pour confirmer la fluidité depuis la 0.22.0 et mesurer saisons, météo et déco (4.3, 4.5).
- Séance de validation et relecture du chapitre (5.4); CA-30 (prologue en moins de 15 minutes) chronométré par des mains humaines.
- Son, pare-feu, installation: rien de nouveau à vérifier d'ici (voir `recette-client-0.22.0.md`).

## E. Hypothèses

- Le décompte « 41 lignes » éclate 1.8 (non éclatée, 1 ligne) et 3.11 (3 lignes) du plan; les lignes sans critère « réussi quand » testable (5.4) sont comptées comme manquantes parce que rien n'est constatable.
- Le chiffre « 31 actions des données » (3.1) n'a pas pu être recompté: je me suis appuyé sur le test qui compare les clips nommés par les données à ceux de `body.glb`.
- L'absence de montée de version est déduite des fichiers du dépôt (`package.json`, `duo-game.json`, `apps/duo/package.json`); une publication faite en ligne sans commit de version n'est pas exclue.
- Un parcours e2e est dit « absent » quand aucun `tests/e2e/*.spec.ts` ne nomme la fonction (recherche par mots-clés et lecture des titres), pas parce qu'il a échoué.
