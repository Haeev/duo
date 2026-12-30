# Sauvegarde et reprise (lot L0, étendu)

L'état complet (tous les lieux) en JSON, un seul emplacement, écrit par l'hôte avec l'API du SDK (`duo.saves`).

| Fichier          | Rôle                                                                                                                                                                                |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sauvegarde.ts`  | `snapshotOf` (instantané + fiche du salon), `restoreWorld` (relecture complète, ne lève jamais), `summaryOf`/`labelOf`                                                              |
| `format.ts`      | `STAGE_FLOOR`, table `MIGRATIONS`, `readSave` (version, migrations, schéma)                                                                                                         |
| `scenes-0-24.ts` | figé: le nouveau numéro du temps d'une scène interrompue par la 0.24.0 (`MIGRATIONS[2]`)                                                                                            |
| `reprise.ts`     | `matchMembers`/`seatMembers` (règle de l'invité différent), `settleForResume` (remise d'aplomb)                                                                                     |
| `faits.ts`       | la mémoire des faits, compacte dans le fichier (`packFacts`, `unpackFacts`)                                                                                                         |
| `poids.ts`       | `createWeightWatch`: une ligne au journal de l'hôte à 90 % du budget du studio (524 288), puis une autre et un mot aux deux joueurs à 90 % de `saves.maxBytes`, une fois par séance |
| `declencheur.ts` | écriture au coucher, à l'aube et à chaque arrivée en train, sur demande; hors du pas, une à la fois                                                                                 |
| `textes.ts`      | textes français de la fiche du salon et des messages de reprise                                                                                                                     |
| `seance.ts`      | avancement de l'histoire (`storyProgress`), relevé et résumé d'une séance (`tallyOf`, `sessionSummary`)                                                                             |

## Quand ça s'écrit

- Coucher (un joueur se met au lit: `brick_used` de la brique `sleep`), aube (`day_started`) et arrivée en train (`train_arrived`): moment `auto`, lancé après le pas (jamais dedans). Les deux couchés à l'heure permise: la nuit saute dans le même pas, une seule écriture voit le matin.
- Toutes les 300 s (`autosaveSeconds`), à chaque pause et à la fermeture: le fournisseur `saves.provide` du SDK.
- Sur demande: `session.saveNow()` (moment `manual`, hôte seulement; chez l'invité: `refused`). Le bouton ou la touche est à brancher par l'interface (L7).
- Un échec d'écriture n'est jamais fatal, jamais muet: Duo le dit au joueur (pont 1.3, `duo.saves.guarded`); face à un Duo plus ancien, le jeu le dit lui-même (alerte `save` de la séance), et le porte à l’invité (`avis.ts`, message `failed`) si l’un des deux Duo est ancien. La plateforme garde les copies de secours précédentes (ADR 0009).
- Après un refus, rien ne s'écrit par-dessus la sauvegarde: `duo.saves.refuse` ramène au salon, où l'hôte choisit; face à un Duo plus ancien, une partie neuve commence, annoncée comme non enregistrée aux deux joueurs, au départ et à chaque pause (`avis.ts`). Un échec d'écriture est redit à chaque échec.

## Fiche du salon

`label` (40 caractères): `Lieu, jour N, H h MM (Prénom et Prénom)`. Si c'est trop long, les prénoms sautent, puis le nom du lieu est coupé. `progress` (0 à 1, `seance.ts`): étapes franchies sur toutes les étapes des suites principales en actes (`kind: "main"` avec `saga`: aujourd'hui l'histoire d'Aubrune); la plateforme le garde avec la sauvegarde. `sessionSummary` résume une séance en trois nombres (jours vécus, étapes de quête franchies, entrées de collection ajoutées) depuis le relevé `tallyOf` de son ouverture; `provideSessionSummary` le remet à Duo quand la plateforme arrête la séance (SDK, `results.provideSummary`), qui l'inscrit dans l'historique et en tire le score cumulé du salon: séances, temps de jeu, dernier avancement, et la somme de chacun des trois nombres (ADR 0030).

## Reprise

L'hôte relit, remet d'aplomb (`settleForResume`: gestes, dialogues et cible oubliés; un voyage en cours se termine, heures comprises; un départ sur le marchepied s'annule), puis envoie l'état complet à l'invité (`host.sendAll`). Les positions des habitants sont enregistrées avec le lieu.

**Prénoms**: un personnage créé garde le prénom choisi dans l'éditeur; seul un personnage pas encore créé prend le pseudo de Duo.

**Les deux machines**: Duo tient la même partie sur les deux ordinateurs (ADR 0030); l'un ou l'autre peut héberger, le jeu retrouve chaque joueur par son identifiant.

**Invité différent** (règle proposée, à valider par le client): les deux joueurs actuels figurent dans la sauvegarde (n'importe quel rôle): rien à faire. Un seul y figure: l'autre prend la place du personnage absent (position, sac, argent, besoins, quêtes, amitiés gardés; apparence et genre à refaire), et un message le dit. Aucun n'y figure: refus (autre duo), partie neuve.

## Format et migrations

- `DATA_SCHEMA` (`src/etat/monde.ts`) est la version courante. La monter oblige à: ajouter `MIGRATIONS[n]` (de `n` à `n + 1`, pure), ranger `tests/donnees/sauvegarde-v<n+1>.json`, et le test `sauvegarde.test.ts` vérifie les deux. Une référence n'est jamais régénérée.
- Version 2 (2026-11-11): l'apparence d'un joueur se révèle à la photo du prologue (fait `joueurs.apparence.j<n>`). `MIGRATIONS[1]` retient ce fait pour les deux joueurs d'une partie de la version 1 (elle avait commencé par l'éditeur: les personnages restent visibles). Test: `tests/photo-prologue.test.ts`.
- Version 3 (2026-12-29): une étape ouverte retient qui y a mis la main (`progress.quests.<suite>.work`, `quetes/auteurs.ts`), un fait dit garde son auteur (`who`). `MIGRATIONS[2]` remet aussi à son temps une scène interrompue (treize scènes d'Aubrune ont changé de longueur depuis la 0.24.0: table et règles dans `scenes-0-24.ts`, essais `tests/scenes-interrompues-0-24.test.ts`); à la reprise (`knowsHands` à faux), `creditOldWork` crédite aux DEUX joueurs la part déjà faite de chaque étape ouverte, plat attendu déjà cuisiné compris (porté, rangé ou au sol; un plat acheté avant y passe aussi), sous la clé `avant:<objet>`, qui ne vaut qu'une remise. Les clés de `work` sont une étape, `plat:`, `duo:` ou `avant:` et un objet; toute autre famille à deux-points est refusée à l'ouverture (`WorkKeySchema`); l'ancienne forme à tiret d'une partie de développement (`plat-<objet>`), jamais publiée, se lit comme une étape inconnue et s'efface. Un plat cuisiné depuis la reprise par le porteur lui-même passe avant `avant:`. Une partie d'avant ne perd donc rien de son avancement, seulement qui avait commencé: ses étapes entamées se diront faites à deux, une seule fois, à leur franchissement. C'est voulu: qui a commencé ne se sait plus, et créditer les deux ne prive personne, quand en nommer un seul pourrait effacer l'autre. FIGÉE à la première publication: sa forme a pu bouger tant qu'aucune partie publiée ne la portait; ensuite, tout changement de forme demande une version 4 et sa migration. Test: `tests/auteurs-a-deux.test.ts`.
- Pendant la refonte, `STAGE_FLOOR` est la plus ancienne version reprise. Plus ancienne: refus poli avec message, retour au salon, sauvegarde intacte (ADR 0030, qui remplace sur ce point l'écriture par-dessus de l'ADR 0017). À l'Alpha: `STAGE_FLOOR = 1`, migrations seules.
- Sauvegarde d'un format plus récent ou abîmée: même refus, message différent. Rien ne plante, et le fichier reste identique à l'octet (`tests/sauvegarde-allegee.test.ts`).
- Un service de restaurant en cours (`place.service`) que le schéma ne reconnaît plus, ou que sa fiche ne permet plus de finir (créneau ou horaire, étoile, table, feu, plat ou client disparu), est retiré seul (`service-perdu.ts`): ses pourboires vont aux deux bourses, avec ses primes comme s'il avait été interrompu en jeu (`simulation/service/primes.ts`) s'il se lit et que sa fiche existe encore, les joueurs le lisent, avec le moment où en refaire un d'après la fiche et l'heure (`SAVE_TEXTS.lostService`), et l'hôte le journalise (`tests/service-illisible.test.ts`, `tests/service-perdu-primes.test.ts`).
- Partie arrêtée pour versions incompatibles (`blocked()`): plus rien ne s'écrit, ni par le jeu ni à la demande de Duo (`tests/compatibilite.test.ts`).

## Mémoire des faits compacte

Dans le fichier, `progress.memory` devient `progress.facts` (`faits.ts`): les deux premiers segments d'une clé s'écrivent une seule fois, et un fait tient en une liste `[auteur, jour, écart, valeur]`, sans valeur si elle est `true`. `auteur`: 0, 1 ou 2 (le duo), plus 3 ou 6 si `who` vaut 0 ou 1. `écart`: le rang d'entrée moins celui du fait d'avant sous le même début; l'ordre se garde, car le carnet départage par lui deux conversations du même jour (`quetes/recits.ts`). La partie en mémoire et le réseau ne changent pas. `readSave` relit aussi une sauvegarde qui porte `memory`: toutes celles d'avant, et les premières du format 3, jamais publiées; c'est pourquoi le numéro reste à 3. L'inverse n'est pas vrai: une version de travail au format 3 d'avant cette forme (avant le 30 décembre 2026) dit « abîmée » d'une partie écrite après, sans y toucher; le jeu publié 0.24.0 (format 2), lui, dit « version plus récente ». À la publication, les deux ordinateurs se mettent donc à jour avant de jouer: Duo tient la même partie sur les deux, et celui qui resterait en arrière ne pourrait pas la reprendre. Sans contenu (essais), `snapshotOf` écrit `memory` telle quelle. Tests: `tests/memoire-compacte.test.ts`.

## Meubles omis

`snapshotOf(world, content)` n'écrit pas les meubles de la carte dont l'état est vide (`{}`): un réverbère, une clôture, une ardoise. `completeMapObjects` (`reprise.ts`) les refait depuis la carte, comme il le faisait déjà pour un meuble ajouté au lieu depuis la sauvegarde. Le format ne change donc pas. Restent toujours écrits: un meuble qui a un état (un coffre vidé garde ses cases vides: son ancien contenu ne revient pas), un meuble posé par les joueurs, un meuble que la carte ou les fiches ne connaissent pas, et tous ceux d'un lieu dont les fiches ne sont pas chargées. Tests: `tests/sauvegarde-allegee.test.ts` (les 16 parties de la 0.24.0 rouvertes puis réécrites rendent le même monde).

## Tailles et durées

Budget d'essai: 524 288 octets. Mur: 1 048 576 (`saves.maxBytes`); au-delà, Duo refuse d'écrire et la suite se perd en quittant. L'hôte journalise à 90 % du budget, puis à 90 % du mur, où les deux joueurs le lisent aussi (`SAVE_TEXTS.heavy`). Le SDK donne les octets de chaque écriture (`weighed`), celles des 300 secondes et de la sortie comprises: rien n'est sérialisé deux fois.

Ce qui pèse au pire, avec Hautefonte: la mémoire des faits (environ 153 000 octets, 42 % du total), le contenu des rangements (68 814), les objets au sol (29 283). Les joueurs ne peuvent alléger que les deux derniers, soit un quart. La mémoire reste une dette de conception, portée au suivi: la règle d'oubli existe (`src/simulation/regles/oubli.ts`), son seuil ne bouge pas sans le manager.

| Au jour 999, tout fait en trente jours, chaque lieu au plus lourd (`tests/tailles-reelles.test.ts`) | Avant la forme compacte | Octets  |
| --------------------------------------------------------------------------------------------------- | ----------------------- | ------- |
| lieux livrés                                                                                        | 430 350                 | 304 452 |
| avec Hautefonte montée                                                                              | 500 653                 | 364 579 |
| avec Hautefonte à 400 meubles à état                                                                | 511 593                 | 375 519 |

Une vraie partie de la 0.24.0 pèse 36 à 60 Ko écrite en entier; l'omission lui ôte 17 à 18 Ko. Durée d'une écriture (fabriquer, sérialiser, encoder; médiane de 60, machine de développement): environ 0,6 ms pour une vraie partie (0,4 avant la forme compacte), 5,7 ms au pire avec Hautefonte (environ 3 avant). Reprise complète: 1 ms pour une vraie partie, 22 ms au pire (12 avant), une fois au chargement.
