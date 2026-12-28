# Les Rapprochements: l'enquête dans les archives

Contrat: `docs/jeux/jeu-1/refonte/hautefonte/02-gameplay-exclusif.md`, section 6. Deux pupitres, chacun ses papiers: on se dit ce qu'on lit, chacun choisit un champ, et le second à valider nomme la relation (concorde, contredit, manque).

| Fichier       | Rôle                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------- |
| `index.ts`    | le système de l'hôte: s'installer, déplacer un papier, choisir, valider, nommer, indices, conclusion      |
| `lecture.ts`  | pur: `archiveView`, ce que CE pupitre a sous les yeux; `judge`, le verdict d'un essai; `boardPages`       |
| `visee.ts`    | pur: ce que la touche d'action offre devant un meuble nommé par un dossier ouvert (aucune brique à poser) |
| `faits.ts`    | fait écrit à la conclusion: `archives.<dossier>` = « fait »                                               |
| `valider.ts`  | contrôles au chargement: références, valeurs, papier trompeur démasqué, aucune impasse                    |
| `reglages.ts` | deux papiers par pupitre, délais des indices et de l'aide                                                 |

État: `etat/rapprochements.ts`, dans le lieu (`place.archives`). Il ne porte que des identifiants, jamais un texte. Les pupitres appartiennent au dossier, pas aux joueurs: qui s'en va, recharge ou joue seul retrouve tout en place. La séparation se fait à la lecture: l'interface passe par `archiveView`, jamais par l'état.

Aides: trois indices à la demande (une phrase, puis les papiers à regarder, puis les champs qui clignotent), et au-delà, après une minute, l'habitant fait le rapprochement lui-même, sans rien retirer: si les deux sont aux pupitres, les deux doivent le vouloir. L'aide réglable du joueur (25 %, 50 %) fait venir le clignotement puis la phrase après 20 s d'hésitation, à son pupitre seulement.

L'horloge du jeu tourne pendant la lecture: l'écran montre l'heure et annonce le prochain service du lieu encore à prendre (`nextMeeting`).

Écran: `src/interface/rapprochements/`. Tests: `tests/rapprochements.test.ts`, `tests/e2e/rapprochements.spec.ts`.

## Ajouter un dossier (aucun code)

1. Écris la question et sa réponse en deux phrases, puis 2 à 6 rapprochements qui y mènent.
2. `pnpm nouveau piece-d-archives <id> <lieu>` pour chaque papier (lieu pas encore livré, comme Hautefonte: copie le gabarit dans `donnees-src/lieux/<lieu>/archives/`, sans ses commentaires). Un papier peut resservir dans plusieurs dossiers.
3. Remplis ses lignes et ses champs; deux champs qui concordent ont la même `value`.
4. `pnpm nouveau dossier-d-archives <id> <lieu>`: pupitres (deux meubles toujours présents du même intérieur, ou deux fois la même table), papiers, rapprochements.
5. Partage: les deux papiers d'un rapprochement à deux pupitres différents, quatre papiers à l'ouverture, les autres par vagues (`arrives`).
6. Relis chaque paire « juste mais pas attendue »: ajoute-la comme façon admise (`ways`), ou donne-lui sa marginale (`asides`), qui reconnaît la trouvaille et ne renvoie à aucun papier pas encore arrivé.
7. Ouvre-le par `when`, et attends `archives.<id>` = « fait » dans l'étape de quête.
8. `pnpm test`: le chargement nomme toute faute, impasse comprise.
