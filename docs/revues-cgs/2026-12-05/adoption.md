# Audit d'adoption Claude Code Game Studios (compétence « adopt »), 2026-12-05

Auteur: technical-director (modèle CGS), à la demande du manager. Périmètre: dépôt `duo`, jeu `games/la-petite-ligne-2` (0.23.0, Aubrune à 98 %). Rien n'a été modifié hors de ce fichier. Lu d'abord, pour ne pas les répéter: `revue-code-2026-12-05-publication.md`, `matrice-criteres-2026-12-05.md`, `inventaire-fin-aubrune-2026-12-05.md`, puis `docs/production/studio-cgs.md`.

## Verdict

**Adoptable par un pont léger, pas par une réorganisation.** Le contenu du studio est plus riche que ce que les compétences CGS attendent (contrat validé, critères numérotés et tracés jusqu'aux tests, revues classées par gravité). Mais toutes les compétences CGS lisent des chemins écrits en dur (`design/gdd/`, `production/`, `docs/architecture/`): lancées telles quelles, elles ne trouvent rien et concluent faussement « absent » ou « non évalué », sans erreur visible. Un `project.yaml` de dix lignes et un fichier de correspondance suffisent pour quatre compétences sur sept. Deux ne valent pas la peine ici.

## Méthode et preuves

- `bash .claude/hooks/yaml-helper.sh resolve_config --keys review_mode,automation,workflow,engine_row` depuis la racine: `workflow: minimal (rigor:minimal)`, `engine=unset code_root=unset test_root=unset`, « project.yaml absent - defaults in use ».
- Simulation dans un dossier jetable (copie de `yaml-helper.sh` et `engines/`, faux arbre): un `project.yaml` avec `engine.code_root: games/la-petite-ligne-2/src` et `engine.test_root: games/la-petite-ligne-2/tests` est accepté (`code_root=...(engine.code_root)`); `project.stage` n'est reconnu qu'avec la majuscule (`Production`), `production` est ignoré avec avertissement.
- Chemins lus par les sept compétences visées: relevé par `grep` dans `.claude/skills/<nom>/` (par exemple `gate-check`: `production/stage.txt` 14 fois, `design/game-brief.md` 8 fois; `story-readiness`: `docs/architecture/tr-registry.yaml` 4 fois). Aucun de ces chemins n'existe.
- En-têtes et statut des 23 ADR relevés par `grep '^## '` et la ligne `| Statut |`. Contrôle des tirets du manuel: muet. Phase 1 de la compétence (« détection »): phase déduite Production (plus de 10 fichiers source), 0 GDD, 0 ADR au chemin CGS, 0 story.

## Ce qui est bien et ne doit pas bouger

- Le cahier des charges (`docs/jeux/jeu-1/refonte/cahier-des-charges.md`): en-tête Statut, Version 0.4.1, section 15 Historique, section 14 Décidé et Ouvert. C'est un meilleur contrat qu'un GDD CGS: ne pas le découper en `design/gdd/*.md`.
- Les critères CA-01 à CA-38 (section 12), leur matrice de preuves et les tests `tests/criteres/ca-XX-*.test.ts`: c'est la traçabilité que CGS cherche à fabriquer avec son registre TR, déjà faite et vérifiée.
- Le format des ADR (`docs/plateforme/decisions/`): Contexte, Options, Décision, Conséquences, À vérifier, statut en tableau, index `README.md`. Ne pas les réécrire au gabarit anglais.
- Les revues classées Bloquant, Important, Mineur avec fichier et ligne, les feuilles de recette client (`recette-client-0.23.0.md`), le plan par lots avec une colonne de critère par ligne (`plan-fin-aubrune.md`), le modèle `docs/modeles/gauntlet-qualite.md`.
- L'installation sans hooks ni `settings.json` CGS (`studio-cgs.md`): elle a évité que la boucle s'arrête. À garder.

## Constats, par gravité

### Bloquant (une compétence rendrait un résultat faux aujourd'hui)

**B1. Aucune configuration: les compétences tournent au niveau « minimal » et sans dossier de code.** `resolve_config` donne `workflow: minimal` et `code_root=unset`. Au niveau minimal, `gate-check`, `sprint-plan` et `story-readiness` cherchent `design/game-brief.md`, absent; toute vérification de code répond « NOT ASSESSED - code root unresolved » (`.claude/docs/code-root-resolution.md`, « Unresolved does not default to src/ »).

**B2. Les ADR sont invisibles pour CGS.** Les compétences et agents lisent `docs/architecture/adr-*.md`; les nôtres sont dans `docs/plateforme/decisions/`, statut dans une ligne de tableau `| Statut |` et non une section `## Status`. Pire: `.claude/agents/gameplay-programmer.md:92` dit, au niveau minimal, « if there is none, say nothing about it »: un agent CGS de programmation ignorerait en silence les ADR 0017 à 0024.

### Important

**I1. Les huit ADR de la refonte sont restés « proposée ».** `0017` à `0024`, ligne 5 de chacun: « proposée (en attente de relecture par le manager) », y compris `0023` « première tranche livrée » et `0024` « livrée avec la migration d'Aubrune ». Le code publié en 0.23.0 repose dessus, et le manuel ne fait primer que les décisions « validées ». Ce n'est pas un défaut de format: c'est une relecture jamais faite. Toute vérification de conformité aux ADR (CGS ou non) n'a pas de base acceptée.

**I2. Les jalons du cahier ne sont ni datés ni validés.** Section 13, lignes 763 à 765: colonnes « Date visée » et « Validé le » vides pour J1, J2 et J3, alors que `recette-jalon-1.md` (2026-11-10) existe et qu'Aubrune est à 98 %. La Bêta et la 1.0 d'Aubrune restent « à placer par le manager ». `milestone-review` et `gate-check` n'ont rien à juger; l'ancien jeu `games/la-petite-ligne` est toujours là alors que le cahier le retire « à l'Alpha du premier lieu » (section 10), ce qui dépend justement de J3.

**I3. Aucun registre des défauts ouverts.** `gate-check` (`references/gate-polish.md`: « No open S1 Critical bugs in any bug tracker ») et `release-checklist` (`production/qa/bugs/`) cherchent un registre. Chez nous les défauts vivent dans une dizaine de revues datées; l'Important I1 du gué V3 (`revue-code-2026-12-05-publication.md`) n'est suivi nulle part ailleurs. Un humain le retrouve; une compétence conclura « aucun bug ouvert ».

**I4. Les commandes de test par défaut contredisent la règle 8 du manuel.** Ligne Web de `.claude/engines/engines.tsv`: `npm test`, `npm run smoke` (absent du `package.json`), et `gate-polish.md` demande « Tests are passing (run test suite via Bash) ». Le studio utilise pnpm et ne lance la suite rapide qu'une fois avant publication. `commands.*` dans `project.yaml` prend le pas sur la table (commentaire de `yaml-helper.sh` vers la ligne 2135).

### Mineur

**M1. Budgets de performance non renseignés côté CGS, et mal posés pour notre machine.** `.claude/docs/technical-preferences.md:41-44` « TO BE CONFIGURED », alors que le cahier (section 10: 30 images par seconde au préréglage Moyenne sur le PC, 350 000 triangles, 200 appels par vue) et l'ADR 0023 (budgets par vue) les fixent. Les gabarits CGS comptent triangles et appels; le manuel dit que sur l'Intel UHD le coût par pixel prime.
**M2. La feuille de route est figée au 2026-11-08** (`docs/feuille-de-route.md:3`). Déjà relevé par l'inventaire, non corrigé; le manuel la donne comme source d'avancement, `milestone-review` la lirait.
**M3. Titre trompeur de la section 12 du cahier**: « Critères d'acceptation (proposition, à rendre testables par qa-testeur) », alors que la matrice les traite en contrat et qu'ils ont des tests.
**M4. CGS suppose un jeu par dépôt.** Duo en a quatre dossiers (`games/`); un `project.yaml` ne peut viser qu'un dossier de code. Le `design/` racine du dépôt (identité de Duo, 2026-11-10) n'est pas le `design/` de CGS: une compétence qui y écrirait `design/gdd/` mélangerait les deux.
**M5. Tests rangés à plat** (`tests/*.test.ts`, `tests/criteres/`, `tests/e2e/`, `tests/rendu/`) au lieu de `tests/unit/` et `tests/integration/`: `gate-check` signalerait à tort l'absence de tests.

## Plan de migration (minimal, rien ne bouge de place)

1. **Écrire `docs/production/correspondance-cgs.md`** (30 min, manager ou junior): table chemin CGS vers chemin Duo (GDD -> cahier et documents de `refonte/`; ADR -> `docs/plateforme/decisions/`; stories -> lignes de `plan-fin-aubrune.md`; `production/qa/` -> matrice et recettes; bugs -> registre du point 4), et vocabulaire (acceptée/proposée -> Accepted/Proposed; Bloquant/Important/Mineur -> S1/S2/S3; J1 à J5, Bêta, 1.0 -> étapes CGS). CGS n'a aucun mécanisme de chemins: ce fichier ne sert que si **chaque appel de compétence le cite dans ses arguments**; l'ajouter à `studio-cgs.md`. - [ ]
2. **Créer `project.yaml` à la racine** (10 min, vérifié en simulation): `engine.name: Web`, `engine.code_root: games/la-petite-ligne-2/src`, `engine.test_root: games/la-petite-ligne-2/tests`, `project.stage: Production`, `modes.review_mode: lean`, `commands.test` = typecheck plus test ciblé (pas la suite), `performance.*` repris du cahier section 10 avec un renvoi au coût par pixel. Il ne déclenche aucun hook (aucun n'est branché). Hypothèse retenue: `automation` laissé au défaut prudent (collaborative). Corrige B1, I4, M1. - [ ]
3. **Relire et statuer les ADR 0017 à 0024** (1 séance, architecte-technique senior puis manager): accepter, amender ou remplacer, et mettre à jour `decisions/README.md`. Corrige I1, rend B2 utile. - [ ]
4. **Ouvrir un registre unique des défauts ouverts** dans `docs/jeux/jeu-1/refonte/` (30 min): une ligne par défaut non clos, gravité, revue d'origine, état. Le remplir avec les Bloquant et Important des revues encore ouverts (dont le gué V3). Corrige I3. - [ ]
5. **Dater et valider les jalons** dans la section 13 du cahier, avec une ligne d'historique (15 min, manager): J1 d'après `recette-jalon-1.md`, J2 et J3 d'après les recettes client; placer Bêta et 1.0 d'Aubrune. Corrige I2. - [ ]
6. **Remettre la feuille de route à jour** et corriger le titre de la section 12 (15 min). Corrige M2, M3. - [ ]
7. **Règle d'usage dans `studio-cgs.md`** (5 min): ne pas lancer les agents CGS de programmation sur le code de Duo (B2, M5); les compétences CGS servent de grille de lecture, leurs sorties vont dans `docs/revues-cgs/<date>/`, jamais dans `design/` ni `production/`. - [ ]

Rien d'autre: pas de `tr-registry.yaml`, pas de `control-manifest.md`, pas d'épopées ni de stories, pas de déplacement de dossiers.

## Compétence par compétence

| Compétence | Verdict | Condition |
|---|---|---|
| `design-review` | utile | sur un document nommé (cahier, `hautefonte/`, `combe-veilleuse/`), en ignorant la grille des 8 sections GDD |
| `gate-check` | utile une fois par jalon | après les points 1, 2, 5; ne lance pas la suite; ne pas le laisser écrire `production/stage.txt` |
| `milestone-review` | utile | après le point 5 seulement |
| `qa-plan` | utile | branché sur la matrice CA et le registre du point 4 |
| `release-checklist` | utile, élaguée | pour la publication du soir; les rubriques boutique et certification sont sans objet |
| `sprint-plan` | **ne vaut pas la peine** | pas de sprints: plans par lots et publication quotidienne avant 21 h; `sprint-status.yaml` doublerait l'inventaire |
| `story-readiness` | **ne vaut pas la peine** | exige stories, registre TR et manifeste de contrôle; nos lignes de plan ont déjà leur critère et la matrice leur preuve |

Même jugement pour la chaîne d'amorçage d'`adopt` (`architecture-review` pour le registre TR, `create-control-manifest`, `create-epics`, `create-stories`): beaucoup de quota pour reproduire ce qui existe. Le plan d'adoption est rendu ici et non dans `docs/adoption-plan-<date>.md` comme le voudrait la compétence, sur consigne du manager.

## Hypothèses et non vérifié

- Hypothèses: niveau « standard » non recommandé (il exigerait des GDD au format CGS); `project.stage: Production` tant que J3 n'est pas validé; aucun accord du client n'est requis pour les points 1, 4, 6 et 7 (documents), le point 2 touche la configuration et revient au manager.
- Non vérifié: le comportement réel de chaque compétence une fois `project.yaml` posé (aucune compétence lancée, aucun fichier de configuration écrit dans le dépôt); la simulation n'a porté que sur la résolution de configuration.
