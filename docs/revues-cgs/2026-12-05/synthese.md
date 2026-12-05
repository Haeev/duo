# Synthèse des revues CGS du 2026-12-05 (producteur)

Sources: `adoption.md` et `conception.md` (constats contrôlés), `equilibrage.md` (lu, non contrôlé), et ce qui était déjà connu: `docs/jeux/jeu-1/refonte/revue-code-2026-12-05-publication.md`, `matrice-criteres-2026-12-05.md`, `inventaire-fin-aubrune-2026-12-05.md`. La consigne parle de huit revues: seules deux me sont parvenues avec leur contrôle; les six autres ne sont pas jugées ici.

## 1. État du projet en dix lignes

1. La Petite Ligne 0.23.0 est publiée; la revue de code du jour la dit publiable, sans bloquant.
2. Aubrune est à 98 %: plus aucun modèle à reprendre, 43 parcours à deux verts, 1 558 tests rapides verts (relevé du matin, matrice l.5).
3. Les critères CA-01 à CA-38: 18 couverts, 19 en partie, 1 réservé au client; CA-21 et CA-36 tranchés par le client mais encore en `it.fails` côté test.
4. Le seul Important de la revue de code (gué V3) est réglé (commit 31998bb2); restent quatre mineurs (M1 à M4).
5. Le reste d'Aubrune est surtout visuel (revue visuelle à 9: intérieurs à 7,8, étage de la maison à 4) et de preuve (robot de la truite, captures, F9 chez le client).
6. Le contrat est solide pour Aubrune, mais pas prêt pour Hautefonte ni Combe-Veilleuse: sections 6.5, 6.6, J4 et J5 en retard sur les dossiers.
7. La gouvernance a pris du retard sur la production: ADR 0017 à 0024 encore « proposée », jalons J1 à J3 jamais datés ni validés (cahier l.767 à 769), feuille de route au 2026-11-08.
8. L'économie d'Aubrune tient, mais il n'y a presque plus de puits d'argent après la maison (jour 34, `equilibrage.md` I1, non contrôlé).
9. CGS est installé à côté du studio sans configuration: ses compétences répondent « absent » ou NOT ASSESSED, jamais faux; rien dans la production n'en dépend.
10. Risque principal: ouvrir Hautefonte avant d'avoir réécrit le contrat et obtenu les réponses du client, ce qui ferait refaire du plan, de l'écriture et des tests.

## 2. Constats confirmés, par gravité puis par gain pour le joueur

Gravité retenue après contrôle (les « bloquant » des revues sont ramenés à « important »: ils bloquent la suite de la production, pas le jeu livré). Rangs: senior (Opus), junior (Sonnet), stagiaire (Haiku), manager (Fable) pour ce qui engage le client. Taille: P petite, M moyenne, G grosse.

| # | Grav. | Constat | Où | Gain joueur | Rang | Taille |
|---|---|---|---|---|---|---|
| 1 | Imp. | Contrat 6.5, 6.6, J4, J5 en retard sur les dossiers (3 suites listées contre 6 exigées en 4.10, 20 contre 25 habitants, bureau 512) | cahier l.414, l.597 à 623, l.770 | fort: c'est le contenu des deux lieux | junior (game-designer), consolidé par le manager | G |
| 2 | Imp. | Règle « à deux obligatoire » contradictoire, C6 ouverte (2.1 dit quatre dénouements, 6.3 un seul, CA-31 oublie l'étape depart) | cahier l.91, l.563, l.749, l.821; combe 09 l.79 | fort: c'est le pilier du jeu à deux | manager (décision client), puis junior | P |
| 3 | Imp. | Voyage entre trois lieux non défini (horaires, durée, prix, Q8 à deux réponses) | cahier l.126 à 131, l.826; hautefonte 09 l.28 | fort: chaque voyage le touche | junior (game-designer) | M |
| 4 | Imp. | Économie écrite pour Aubrune seule: réparation, équivalent d'Odette, rachat entre lieux | cahier 4.5, l.429; hautefonte 08 l.275 (plafond partiel existant) | fort: évite une boucle d'argent entre lieux | junior (game-designer), contrôle balance-check | M |
| 5 | Imp. | Bonus: plafond 25 % contre savon à 1,3, aucune formule de cumul aide, repos, malus | cahier l.180, l.183, l.199; CA-11 | moyen: lisibilité et équité des fenêtres | junior (données et cahier) | P |
| 6 | Imp. | Raccords à reporter dans Aubrune non recensés (Lucie, Célestin Roux, stage de Firmin, lauzes) | combe 09 l.18 à 28 | moyen: cohérence du monde | junior (game-designer) pour la liste; code après la Bêta | P puis M |
| 7 | Imp. | Budget de Hautefonte en « 4 quartiers chargés », contraire à l'ADR 0022 (un lieu, une grille) | cahier l.451, l.686, l.833; ADR 0022 l.30 | moyen: évite un plan faux | junior (game-designer) | P |
| 8 | Imp. | Pas de fiche d'ouverture de lieu (porte avant production, volume d'écriture: environ 1 250 répliques pour Hautefonte) | cahier 6.5, 6.6; hautefonte 09 l.141 | moyen: qualité constante d'un lieu à l'autre | junior, relu par le manager | M |
| 9 | Imp. | CA centrés sur Aubrune, certains non testables (CA-16 « liste des gestes », CA-26 sans seuil, CA-08 « sous 20 ») | cahier l.711, l.722, l.741 | moyen: recette fiable | junior (qa-testeur) | M |
| 10 | Imp. | Questions Q3 (Émile vivant), Q5 (homonymie), Q9 (15 h) déjà prises pour acquises en aval | cahier l.822, l.823; combe 01 l.93; hautefonte 01 l.38 | moyen | manager | P |
| 11 | Imp. | ADR 0017 à 0024 restées « proposée » alors que le code publié en dépend | ADR l.5; `docs/plateforme/decisions/README.md` l.32 à 39 | faible (indirect) | senior (architecte-technique), acceptation par le manager | M |
| 12 | Imp. | Jalons J1 à J3 sans date ni validation; Bêta et 1.0 d'Aubrune non placées | cahier l.767 à 773 | faible (indirect) | manager | P |
| 13 | Imp. | Aucune configuration CGS (pas de `project.yaml`); renverse un choix écrit dans `docs/production/studio-cgs.md` | `.claude/docs/code-root-resolution.md` l.53 | nul | manager décide, stagiaire écrit | P |
| 14 | Imp. | ADR du studio invisibles pour les agents CGS de code | `.claude/agents/gameplay-programmer.md` l.92 | nul | stagiaire (note dans `studio-cgs.md`) | P |
| 15 | Min. | Commandes de test CGS (`npm test`, `npm run smoke` inexistant) contraires à la règle 8 | `.claude/engines/engines.tsv`, ligne Web | nul | stagiaire | P |

## 3. Constats réfutés, incertains ou non contrôlés

- Incertain: registre unique des défauts. Le manque est réel (`gate-polish.md` l.23), mais l'exemple du gué V3 est périmé (réglé par 31998bb2). Recensement des Bloquant et Important vraiment ouverts à faire avant d'en décider.
- Nuancé: l'exemple « nuit-9bis en solo » (hautefonte H15) est conforme à la règle, pas contradictoire; le reste du constat 2 tient.
- Nuancé: « H1 à H16 sans réponse » est exagéré, certains sont « tranchés, réversibles » (H15).
- Non vérifié dans le constat 4: l'usure de l'outil fin à 120 € et la ligne « Sac de 10 » (l.329, jalon en jours, pas un achat).
- Non contrôlés (adoption): budgets de performance absents côté CGS, feuille de route figée (déjà dans l'inventaire), titre « proposition » de la section 12, un seul jeu par dépôt, compétences à ne pas adopter, fichier de correspondance.
- Non contrôlés (conception): incohérences mineures (J3 « 20 à la fin » pour 21 habitants, CA-34 à 38 dans le désordre, jours de fête), relecture d'originalité de Combe.
- Non contrôlés (équilibrage): I1 puits d'argent après la maison, I2 document d'économie qui vend encore la pierre à aiguiser, I3 jour de la salle d'eau (8 ou 11).

## 4. Plan des trois prochaines étapes

### Étape 1: finir Aubrune à 100 % (puis Bêta)

| Tâche | Source | Rang | Taille |
|---|---|---|---|
| Retirer les `it.fails` de CA-21 et CA-36 selon Q53 et Q54, ajouter le volet « aucun train sans explication » | matrice l.44, l.59 | junior (qa-testeur) | P |
| Réparer `economie_aubrune.py` et le caler sur les jours de Q55 (CA-13) | matrice l.68 | junior | M |
| Relancer le robot long une fois pour prouver le recours de la truite, retirer l'entrée de `blocages-connus.ts` | inventaire l.159 | junior (qa-testeur) | P |
| Parcours à deux de l'acte 2 (signal), du dénouement de l'acte 3, des trophées et des petites demandes | inventaire l.172, l.179 | junior (qa-testeur) | M |
| Revue visuelle à 9 partout: étage de la maison (4), moulin (7), berge, maison du garde | inventaire l.184 | junior (directeur-artistique) puis artistes; senior si l'étage demande du code | G |
| Mineurs M2 (places d'un siège à la reprise) et M3 (double bascule de verrou) | revue-code l.32, l.34 | junior | P |
| Corriger le document d'économie (pierre à aiguiser, jour de la salle d'eau) et le `pourquoi` de la quille d'honneur | equilibrage I2, I3; inventaire l.157 | stagiaire | P |
| Dater J1 à J3, placer Bêta et 1.0 d'Aubrune, mettre à jour la feuille de route | constats 12; feuille de route l.3 | manager | P |
| Relire et accepter les ADR 0017 à 0024 | constat 11 | senior, puis manager | M |

Sortie: tous les CA couverts sauf CA-30 (client), séance du client et relevé F9 sur le PC, puis gate-check de J3.

### Étape 2: préparer Hautefonte avant toute production

1. Décisions du client (section 5) dans un seul message.
2. Cahier en version 0.5 (constats 1 à 9): 6.5 et 6.6 résumés avec renvoi « fait foi » aux dossiers, tableau 4.1 bis des liaisons, règle d'économie générale en 4.6 avec barème de puits récurrents, section Formules, bloc de CA par lieu. Junior game-designer et qa-testeur, consolidation par le manager. G.
3. Fiche d'ouverture de lieu en section 6, utilisée comme porte: plan relu, logement, prix et plafonds, collections, fêtes, activités, volume d'écriture, CA du lieu, raccords. M.
4. Plan vu du dessus d'abord: plan à l'échelle de Hautefonte (une grille jusqu'à 512 m, ADR 0022; budget par vue, `budget-tuiles-2026-12-05.md`), zones, chemins, tramway, bâtiments avec leur raison d'être, trajets des quêtes; relu puis montré au client avant tout volume. Junior level-designer, relu par le manager. M.
5. Gabarits: le lieu se crée en copiant le dossier `donnees-src/lieux/<lieu>/plan/` (ADR 0024) et se fabrique par `pnpm lieu`. Vérifier qu'un test de gabarit fait apparaître un lieu factice sans toucher au moteur; s'il manque, l'écrire, et corriger le moteur s'il exige du code propre à Aubrune. Senior. M.
6. Raccords à reporter dans Aubrune listés en annexe, codés après la Bêta d'Aubrune, un test court chacun. Junior. P.

### Étape 3: se servir des compétences CGS

Préalable: `docs/production/correspondance-cgs.md` (chemins GDD, ADR, QA, bugs, vocabulaire des jalons et des gravités, rangement des tests), écrit par un stagiaire et cité à chaque appel; décision du manager sur `project.yaml` (recommandé: un fichier minimal, avec une ligne d'historique dans `studio-cgs.md`).

| Compétence | Moment | Sur quoi |
|---|---|---|
| `/design-review` | avant de présenter la version 0.5 au client | cahier 0.5, dossiers de Hautefonte |
| `/balance-check` | avant de fixer les prix de Hautefonte | règle 4.6 générale, puits |
| `/gate-check` | une fois par jalon: sortie de J3, entrée de J4 | cahier, matrice, inventaire |
| `/milestone-review` | à la Bêta d'Aubrune | jalons datés (constat 12) |
| `/qa-plan` | à l'ouverture de Hautefonte | bloc de CA du lieu |
| `/scope-check` | à l'entrée de J4, puis à mi-lieu | fiche d'ouverture comme base |
| `/release-checklist` (allégée) | avant la 1.0 d'Aubrune | recette sur les deux machines |

Écartées: sprint-plan, story-readiness, architecture-review (registre TR), create-epics, create-stories, create-control-manifest. Les agents CGS de programmation ne travaillent pas sur le code de Duo.

## 5. Décisions qui reviennent au client

1. **Règle à deux (C6)**: recommandation: exception assumée pour les scènes d'esprit de Combe, avec un repli de perception faisable seul, écrite en 2.1 et dans CA-31.
2. **Liaisons entre lieux (Q8)**: recommandation: un tableau unique pour les trois lieux, gratuit avec la carte de ligne, l'autorail de nuit comme seule exception nommée.
3. **Écarts de Hautefonte**: recommandation: 6 suites par lieu (règle 4.10), garder 20 habitants (charge d'écriture déjà d'environ 1 250 répliques), bureau 512 décorable accepté comme exception à 4.2.
4. **Q3 Émile vivant**: recommandation: oui, Combe-Veilleuse est déjà écrite dessus.
5. **Q5 noms des lieux**: recommandation: garder Hautefonte et Combe-Veilleuse, aucune commune homonyme trouvée (recherche limitée).
6. **Q9 durée**: recommandation: garder la cible de 15 h et ramener Hautefonte (environ 17 h prévues) en déplaçant des suites en contenu facultatif.
7. **Formule des bonus**: recommandation: cumul multiplicatif avec un plafond global de 1,75, savon ramené à 1,25.
8. **Puits d'argent après la maison**: recommandation: barème de dépenses récurrentes (tenues de saison, étage, fonds de fête) défini avant les prix de Hautefonte.
9. **Arbre de roue du moulin**: recommandation: oui, la fiche existe et la revue visuelle y gagne.
10. **Dates des jalons**: recommandation: le client confirme ce qu'il a validé (J1 recetté le 2026-11-10), et la Bêta d'Aubrune est placée avant tout travail de production sur Hautefonte.

## Hypothèses

- Aucune question n'a pu être posée: chaque recommandation est l'option la plus prudente (ne rien produire pour Hautefonte avant les réponses, ne pas renverser seul le choix écrit sur `project.yaml`).
- Les tailles ne sont pas calibrées sur un historique de lots; elles servent à ordonner, pas à promettre une date.
- Je n'ai relancé aucun test; les chiffres de tests viennent du relevé du manager cité par la matrice.
