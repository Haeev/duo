# Synthèse des revues CGS du 2026-12-05 (producteur, seconde version)

Sources: les huit rapports du dossier (`adoption`, `conception`, `equilibrage`, `code`, `securite`, `performance`, `ux`, `histoire`), leurs sections « Contrôle des constats », et ce qui était déjà connu: `docs/jeux/jeu-1/refonte/revue-code-2026-12-05-publication.md`, `matrice-criteres-2026-12-05.md`, `inventaire-fin-aubrune-2026-12-05.md`. Sept revues sur huit sont contrôlées; `securite.md` n'a pas de section de contrôle (voir section 3). Pour le code, l'UX, la performance et l'histoire, seuls les constats importants ont été contrôlés.

Fait depuis la première synthèse: pierre à aiguiser retirée de la vente (a5c7b64e), signe « pff » dessiné au-dessus des habitants (f00d2b14), cahier en 0.4.2 avec les décisions du 5 décembre (956fc8cd, historique l.872 à 875). Relevé dans le dépôt en plus: CA-21 et CA-36 remis au vert selon Q53 et Q54 (9129ab8e), `economie_aubrune.py` réparé et durées de la maison recalculées (0c860114), ce qui règle l'écart de la salle d'eau (equilibrage I3) et le tableau 4.6 (D2).

## 1. État du projet en dix lignes

1. La Petite Ligne 0.23.0 est publiée et publiable; aucune des huit revues ne trouve de bloquant pour le joueur.
2. Aubrune est à 98 %: CA-21, CA-36 et CA-13 sont désormais tenus par des tests; reste le recours de la truite à prouver par le robot long (`tests/longues/blocages-connus.ts` l.25).
3. Le code de simulation est sain (aucun aléa, horloge, `any` ni import de rendu), mais la reprise d'une partie sauvegardée pendant un trajet fausse l'heure, le jour et l'ouverture de la destination (`code.md` I1, confirmé).
4. L'interface est cohérente mais ferme ses menus de deux façons (Échap ici, Retour seul là) et code en dur des touches que le manifeste sait réaffecter (`ux.md`, deux importants confirmés).
5. La performance n'est pas mesurée: trois coûts par pixel confirmés dans le style encré (cible de scène RG32F, plancher d'échelle à 70 %, ombre du soleil redessinée à chaque image) attendent le relevé F9 sur le PC.
6. La sécurité est saine pour un jeu à deux en LAN (paquets signés, chemins, Electron durci); rapport non contrôlé, sans important.
7. L'histoire d'Aubrune tient et respecte la décision sur le mot « fantôme »; un indice de Hautefonte (le « e » qui saute) n'est pas planté à Aubrune.
8. L'économie d'Aubrune est bouclée et sans boucle d'argent; le manque de puits après la maison (jour 34) est une question de design pour Hautefonte, pas un défaut d'Aubrune.
9. Le contrat est prêt pour Aubrune, pas pour Hautefonte ni Combe-Veilleuse (6.5, 6.6, J4, J5, voyage, économie générale); ADR 0017 à 0024 encore « proposée », jalons J1 à J3 non datés.
10. Risque principal inchangé: ouvrir Hautefonte avant d'avoir réécrit le contrat, dessiné le plan vu du dessus et obtenu les réponses du client.

## 2. Constats confirmés, par gravité puis par gain pour le joueur

Gravité après contrôle (les « bloquant » d'adoption et de conception sont ramenés à « important »: ils bloquent la suite de la production, pas le jeu livré; trois importants d'histoire et un d'équilibrage sont baissés d'un cran selon leur contrôle). Rangs: senior (Opus), junior (Sonnet), stagiaire (Haiku), manager (Fable) quand le client tranche. Taille: P petite, M moyenne, G grosse.

| # | Grav. | Constat | Où | Gain joueur | Rang | Taille |
|---|---|---|---|---|---|---|
| 1 | Imp. | Reprise pendant un trajet: horloge ajoutée sans `travel.arrival` ni `addMinutes` (jour non avancé à l'aube), remise à 0 au lieu d'un modulo, destination non ouverte; aucun test des arrivées `at` et `sleep` | `src/sauvegarde/reprise.ts` l.88, l.90, l.116; `tests/sauvegarde.test.ts` l.180 | fort: partie reprise juste | senior (passer par `advanceTripClock`), avec le commentaire mal placé (M2 du matin) | M |
| 2 | Imp. | Fermer un menu: `back` = Backspace seul; dialogue, boutique et carnet sans Échap alors que six autres écrans l'ont | `duo-game.json` l.62; `dialogue.ts` l.300; `boutique/ecran.ts` l.795; `carnet.ts` l.399, l.476 | fort: geste de chaque minute | junior (dev-plateforme ou gameplay) | P |
| 3 | Imp. | Contrat 6.5, 6.6, J4, J5 en retard sur les dossiers (3 suites contre 6 en 4.10, 20 contre 25 habitants, bureau 512) | cahier l.414, l.597 à 623, l.770 | fort: contenu des deux lieux | junior (game-designer), consolidé par le manager | G |
| 4 | Imp. | Règle « à deux obligatoire » contradictoire, C6 ouverte | cahier l.91, l.563, l.749, l.821 | fort: pilier du jeu à deux | manager (client), puis junior | P |
| 5 | Imp. | Voyage entre trois lieux non défini (horaires, durée, prix, Q8) | cahier l.126 à 131, l.826 | fort: chaque voyage | junior (game-designer) | M |
| 6 | Imp. | Plancher d'échelle interne à 0,7 sans repli ensuite en style encré; commentaire de `qualite.ts` écrit pour 1366x768 | `encre/reglages.ts` l.511; `moteur.ts` l.980; `qualite.ts` l.70 à 73 | fort si F9 montre 0,7 et plus de 33 ms | senior (tech-artist), après F9 | M |
| 7 | Imp. | Cible de scène à deux sorties dont une RG32F, pleine résolution (16 à 20 octets par point) | `encre/contour.ts` l.490 à 508; `encre/index.ts` l.532 à 535 | fort ou nul selon F9 | senior (tech-artist, revue architecte) | M |
| 8 | Imp. | Économie écrite pour Aubrune seule; plus de puits d'argent après la maison (plafond de bourse à 100 000 €, aucun frein) | cahier 4.5, l.429; `equilibrage.md` I1; `communs.ts` l.21 | fort: évite argent inutile et boucle entre lieux | junior (game-designer), contrôle `/balance-check` | M |
| 9 | Imp. | Touches de menu en dur (C, G, B, Q/E, P, T, V, table DIRS), réaffectation contournée | `carnet.ts` l.727 à 747; `interface/index.ts` l.807 à 815 | moyen: AZERTY et réglages tenus | junior | M |
| 10 | Imp. | Ombre du soleil 2048 redessinée à chaque image dehors (déjà sautée en intérieur); gain incertain avec les volumes animés | `encre/ombres.ts` l.317; `encre/index.ts` l.778 à 785 | moyen, dehors seulement | senior (tech-artist), après F9 | M |
| 11 | Imp. | Bonus: savon à 1,3 contre plafond 1,25 (voulu par le moteur, contraire à CA-11), pas de formule de cumul | `jauges.ts` l.115 à 118; cahier l.714; `savon-parfume.json` | moyen: contrat lisible | manager (client), puis junior | P |
| 12 | Imp. | Raccords à reporter dans Aubrune non recensés (Lucie, Célestin Roux, stage de Firmin, lauzes) | combe 09 l.18 à 28 | moyen: cohérence du monde | junior (game-designer); code après la Bêta | P puis M |
| 13 | Imp. | Budget de Hautefonte en « 4 quartiers », contraire à l'ADR 0022 | cahier l.451, l.686, l.833 | moyen: évite un plan faux | junior (game-designer) | P |
| 14 | Imp. | Pas de fiche d'ouverture de lieu (environ 1 250 répliques pour Hautefonte) | cahier 6.5, 6.6; hautefonte 09 l.141 | moyen | junior, relu par le manager | M |
| 15 | Imp. | CA centrés sur Aubrune, certains non testables (CA-08, CA-16, CA-26) | cahier l.711, l.722, l.741 | moyen: recette fiable | junior (qa-testeur) | M |
| 16 | Imp. | Q3, Q5, Q9 prises pour acquises en aval | cahier l.822, l.823 | moyen | manager | P |
| 17 | Imp. | ADR 0017 à 0024 « proposée » alors que le code publié en dépend | `docs/plateforme/decisions/README.md` l.32 à 39 | faible | senior (architecte), acceptation manager | M |
| 18 | Imp. | Jalons J1 à J3 sans date; Bêta et 1.0 d'Aubrune non placées | cahier l.767 à 773 | faible | manager | P |
| 19 | Imp. | Aucune configuration CGS (`project.yaml`) et ADR du studio invisibles pour ses agents de code | `.claude/docs/code-root-resolution.md` l.53; `.claude/agents/gameplay-programmer.md` l.92 | nul | manager décide, stagiaire écrit | P |
| 20 | Min. | Indice du « e » qui saute absent d'Aubrune (lettre 3 neutre); aspect visuel de la lettre non vérifié | `aubrune/dialogues/lucie-lettre.json`; hautefonte 09 l.12, 05 l.59 | moyen: révélation méritée à Hautefonte | junior (game-designer) | P |
| 21 | Min. | Vente refusée en bloc au plafond du commerçant, sans vente partielle | `commerces/index.ts` l.281 à 284 | moyen: moins d'essais à l'aveugle | junior | P |
| 22 | Min. | Besoin du jour fixe chez Basile (bûche seule) | `menuiserie-cornu.json` l.183; `prix.ts` l.124 | faible | junior (données) | P |
| 23 | Min. | Document d'économie qui vend encore la pierre à aiguiser; objet, vignette et test orphelins | `economie-aubrune.md` l.15, 86, 126, 276, 298; `commun/objets/pierre-a-aiguiser.json` | nul | stagiaire (document); junior (orphelin) | P |
| 24 | Min. | Dalle des Lacombe sans écho à Combe (déjà réglé par combe 09 point 9) | `scenes/la-dalle-des-lacombe.json` | faible | rien à faire, écart connu | P |
| 25 | Min. | Ponts de Combe (cran, carte, flamme) non écrits côté Aubrune (déjà « propositions non bloquantes ») | combe 09 section 1.2 | faible | junior, après la Bêta | M |
| 26 | Min. | Commandes de test CGS contraires à la règle 8 | `.claude/engines/engines.tsv` | nul | stagiaire | P |

## 3. Constats réfutés, incertains ou non contrôlés

Aucun constat réfuté. Revue sans contrôle: `securite.md` (tous ses constats ci-dessous sont non contrôlés).

- Incertain (histoire 4): remises d'objets en chaîne aux actes 2 et 3; durées exactes, détail de Mado faux, jugement de rythme à faire en séance.
- Incertain (histoire 5): marraine d'Honorine sans suite; `marthe-souvenir-marraine.json` donne l'explication raisonnable, l'écho reste à décider.
- Incertain (ux): aucune introduction aux touches C, G et B; dialogues de quête non lus, CA-30 au chronométrage du client.
- Incertain (performance): nuanceur de matière à environ 20 lectures par point, maximum non mesuré (boucles qui sautent les emplacements vides).
- Incertain (équilibrage M3, M5, M6, D1): lignes de rayon dominées, poulailler à 6 poules, demandes sous la revente, section 8.4 périmée.
- Incertain (adoption): registre unique des défauts (exemple du gué V3 périmé); nuances sur nuit-9bis et « H1 à H16 sans réponse ».
- Non contrôlé, signalé par deux revues: file `pending` des intentions de l'invité sans plafond (`reseau/hote.ts` l.144; `code.md` et `securite.md`).
- Non contrôlés (code): intentions diffusées aux 26 systèmes (`pas.ts` l.134), constantes en dur et doublées (`GROUND_MAX`, `DAY`), gros fichiers (`logement/pose.ts` 802 lignes), garde réseau qui ne coupe rien (`garde.ts` l.60), tests de bornes de `readSave` et de `snapshotOf`.
- Non contrôlés (sécurité): clé privée de test versionnée (voulue), liaison sur 0.0.0.0 sans code de salon, une seule clé de confiance, sauvegardes non signées.
- Non contrôlés (performance): trait de contour, allocations par image du moteur, bicubique sous échelle 1, triangles des 21 tuiles de bois.
- Non contrôlés (ux): refus générique « Pas possible », avis éphémères, textes à 11 px, latence de l'invité, accessibilité au lecteur d'écran.
- Non contrôlés (histoire): 20 ou 21 habitants, défauts de la section 9 (verrous V2, V5, V6), répliques de patience, deux idées (adieu du Contrôleur, rumeur démentie).
- Non contrôlés (adoption, conception): budgets de performance côté CGS, un seul jeu par dépôt, CA-34 à 38 dans le désordre, jours de fête, originalité de Combe.

## 4. Plan des trois prochaines étapes

### Étape 1: finir Aubrune à 100 % (puis Bêta)

| Tâche | Source | Rang | Taille |
|---|---|---|---|
| Corriger la reprise en trajet par le module voyage, test court `at` et `sleep` (jour, heure, `opened`), recaler le commentaire | constat 1 | senior | M |
| Échap ferme tout menu (manifeste `back`), libellé par `keyLabel` | constat 2 | junior | P |
| Touches du carnet et du HUD lues par `pad.is`, test avec `notebook` sur KeyJ | constat 9 | junior | M |
| Relancer le robot long une fois (recours de la truite), retirer l'entrée connue | `blocages-connus.ts` l.25 | junior (qa-testeur) | P |
| Parcours à deux de l'acte 2, du dénouement, des trophées; vérifier verrous V2, V5, V6 | inventaire l.172, l.179; histoire mineur | junior (qa-testeur) | M |
| Plafonner `pending` dans `NET_SETTINGS` (valeur unique pour les deux revues) | section 3 | junior (dev-reseau) | P |
| Vente partielle au plafond, besoin alterné chez Basile, indice du « e » dans la lettre 3 | constats 20 à 22 | junior | P |
| Document d'économie sans pierre à aiguiser; sort de l'objet orphelin écrit | constat 23 | stagiaire | P |
| Revue visuelle à 9: étage (4), moulin (7), berge, maison du garde, avec planches de l'Atelier | inventaire l.184 | junior (directeur-artistique), senior si code | G |
| Mineurs M2 et M3 du matin | revue-code l.32, l.34 | junior | P |
| Relevé F9 chez le client: les six mesures de `performance.md` (l.79 à 86); puis constats 6, 7, 10 selon les chiffres | constats 6, 7, 10 | manager, puis senior | P puis M |
| Dater J1 à J3, placer Bêta et 1.0, feuille de route; accepter les ADR 0017 à 0024 | constats 17, 18 | manager, senior | M |

Sortie: tous les CA couverts sauf CA-30 (client), séance et F9 sur le PC, puis `/gate-check` de J3.

### Étape 2: préparer Hautefonte avant toute production

1. Décisions du client (section 5) dans un seul message.
2. Cahier 0.5 (constats 3 à 5, 8, 11 à 16): 6.5 et 6.6 avec renvoi « fait foi » aux dossiers, tableau des liaisons, règle d'économie générale avec barème de puits récurrents, section Formules, bloc de CA par lieu. Junior game-designer et qa-testeur, manager. G.
3. Fiche d'ouverture de lieu, utilisée comme porte: plan relu, logement, prix et plafonds, collections, fêtes, volume d'écriture, CA du lieu, raccords. M.
4. Plan vu du dessus d'abord: Hautefonte à l'échelle sur une grille (ADR 0022, budget par vue de `budget-tuiles-2026-12-05.md`), zones, chemins, tramway, bâtiments avec leur raison d'être, trajets des quêtes; regardé par `pnpm atelier planche`, relu, montré au client avant tout volume. Junior level-designer, manager. M.
5. Gabarits: un lieu naît en copiant `donnees-src/lieux/<lieu>/plan/` (ADR 0024) et se fabrique par `pnpm lieu`; un test fait apparaître un lieu factice sans toucher au moteur, sinon le moteur est corrigé. Même règle pour les raccords et les ponts (constats 12, 25): dialogues et faits en données. Senior. M.
6. Budget de pixels de Hautefonte fixé d'après le F9 d'Aubrune, pas avant. Senior (tech-artist). P.

### Étape 3: se servir des compétences CGS

Préalable: `docs/production/correspondance-cgs.md` (chemins, jalons, gravités, tests), écrit par un stagiaire et cité à chaque appel; `project.yaml` minimal si le client l'accepte (décision 11).

| Compétence | Moment | Sur quoi |
|---|---|---|
| `/perf-profile` | dès le retour du F9 | constats 6, 7, 10 et nuanceur de matière |
| `/design-review` | avant de présenter le cahier 0.5 | cahier, dossiers de Hautefonte |
| `/balance-check` | avant les prix de Hautefonte | règle 4.6 générale, puits |
| `/consistency-check` | avant d'écrire Hautefonte | raccords, ponts, compte des habitants |
| `/gate-check` | sortie de J3, entrée de J4 | cahier, matrice, inventaire |
| `/milestone-review`, `/qa-plan` | Bêta d'Aubrune; ouverture de Hautefonte | jalons datés; CA du lieu |
| `/soak-test` | séance longue du client | courbe de mémoire sur 5 minutes |
| `/release-checklist` (allégée) | avant la 1.0 d'Aubrune | recette sur les deux machines |

Écartées: sprint-plan, story-readiness, architecture-review, create-epics, create-stories, create-control-manifest. Les agents CGS de code ne touchent pas au code de Duo.

## 5. Décisions qui reviennent au client

1. **Règle à deux (C6)**: recommandation: exception assumée pour les scènes d'esprit de Combe, avec un repli faisable seul, écrite en 2.1 et dans CA-31.
2. **Liaisons entre lieux (Q8)**: recommandation: un tableau unique, gratuit avec la carte de ligne, l'autorail de nuit comme seule exception.
3. **Écarts de Hautefonte**: recommandation: 6 suites par lieu, 20 habitants, bureau 512 décorable en exception à 4.2.
4. **Q3 Émile vivant**: recommandation: oui, Combe-Veilleuse est écrite dessus.
5. **Q5 noms des lieux**: recommandation: garder Hautefonte et Combe-Veilleuse.
6. **Q9 durée**: recommandation: garder 15 h, déplacer des suites de Hautefonte en facultatif.
7. **Savon et bonus (CA-11)**: recommandation: garder le savon à 1,3 comme le joue la 0.23.0 (décision Q55 de ne pas changer le jeu), écrire l'exception dans CA-11, et fixer une formule de cumul avant Hautefonte.
8. **Puits d'argent après la maison**: recommandation: barème de dépenses récurrentes (tenues de saison, étage, fonds de fête) écrit avant les prix de Hautefonte; rien à changer à Aubrune.
9. **Échap pour fermer les menus**: recommandation: oui, Échap et Retour ferment partout.
10. **Écho de la marraine d'Honorine à Combe**: recommandation: garder l'explication raisonnable à Aubrune, au plus une présence discrète parmi ceux qui attendent à Combe.
11. **Configuration CGS (`project.yaml`)**: recommandation: un fichier minimal, la ligne d'historique dans `studio-cgs.md`.
12. **Dates des jalons**: recommandation: confirmer J1 (recetté le 2026-11-10), placer la Bêta d'Aubrune avant toute production de Hautefonte.

## Hypothèses

- Aucune question posée: chaque recommandation est l'option la plus prudente (ne rien produire pour Hautefonte avant les réponses, ne rien changer au jeu publié sans décision).
- Les verdicts « confirmé avec gravité surestimée » sont baissés d'un cran; « confirmé en partie » de la marraine suit le verdict « incertain » transmis.
- Les constats de performance restent conditionnels: aucun correctif avant le relevé F9.
- Les tailles ordonnent le travail, elles ne promettent pas de date. Aucun test relancé ici.
