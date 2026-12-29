# Quilles (jeux de café de la sorte `skittles`)

Conception: `docs/jeux/jeu-1/refonte/quilles-du-cafe.md` (le contrat). Fiche d'Aubrune: `donnees/lieux/aubrune/jeux/quilles-de-la-halte.json`; répliques: `donnees/lieux/aubrune/jeux/repliques/quilles-de-la-halte.json`. Référence chiffrée du modèle: `outils/quilles-sim/quilles.py`.

| Fichier                          | Rôle                                                                                                                |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `modele.ts`                      | pur: une boule (paragraphe 6), déterministe, + - x / et racine carrée seulement, angle visé lu dans une table       |
| `lecture.ts`                     | pur: ouverture (histoire, heures, temps, tenancier), tronc du jour, records, coup de pouce, points d'une boule, lot |
| `index.ts`                       | le système de l'hôte: partie, invitation, mises, tour, boules, lot, records, réplique, départ d'un joueur           |
| `table.ts`                       | pur: la partie vue d'une machine (événements, boule à l'écran, jauge, visée), lue par l'interface et le rendu       |
| `briques.ts`                     | brique `skittles` (« Jouer aux quilles (2 €) »), inscrite dans `briques/registre.ts`                                |
| `intentions.ts`, `evenements.ts` | messages (entiers seulement), réunis dans les unions du noyau                                                       |
| `reglages.ts`                    | valeurs communes à tous les jeux de café: jauge, visée, invitation, places, caméra de la partie, mémoire            |

Écran: `src/interface/quilles/` (démonstration: `pnpm dev`, puis `/src/interface/quilles/demo/index.html?ecran=lanceur|guetteur|fin|piste`). Rendu: `src/rendu/quilles/` (quilles, boule, fanion; formes simples construites en code derrière les noms de modèles, remplacées sans code par les GLB livrés). Test: `tests/quilles.test.ts`.

## Ajouter un jeu de café (sans toucher à ce dossier)

1. `pnpm nouveau jeu-de-cafe <id> <lieu>` crée la fiche et ses répliques (gabarits commentés `donnees/_gabarits/jeu-de-cafe.jsonc` et `repliques-de-cafe.jsonc`).
2. Remplis la fiche: tenancier et activité, heures, temps fermés, conditions d'histoire, ligne de lancer (`place.origin`, `facing`), quilles, score, mises, records, répliques.
3. Pose dans le plan du lieu, par l'Atelier: un meuble à brique `{ "brick": "skittles", "game": "<id>" }` (son identifiant dans `place.start`), la planche et le fond de piste (`planche-de-quilles`, `butee-de-quilles`) devant la ligne; puis `pnpm lieu <lieu>`.
4. `pnpm test`: le chargeur nomme toute faute. Un geste différent (palets) demande une nouvelle valeur de `kind`, donc un nouveau module de calcul.

## Déroulement et messages

1. Touche d'action au tonneau: `startSkittles`. L'autre à 6 m reçoit `skittles_invited` (6 s pour `skittles_join`), sinon on joue seul. L'inviteur s'éloigne ou se met à parler: l'invitation tombe sans `skittles_ended` (rien n'a commencé), l'invité reçoit le refus `gone`. Les mises partent (`skittles_started`: ordre des lanceurs, cran du pli, tronc, planche du dimanche, pour l'honneur).
2. Le lanceur vise (`skittles_aim`, 10 par seconde au plus, avec la jauge tenue: la trace du guetteur la suit), le guetteur annonce (`skittles_announce`), le lanceur lâche (`skittles_throw`): l'hôte borne, calcule la boule et annonce `skittles_rolled` (quilles tombées, première touchée, points). La boule suivante attend la fin de l'affichage (tolérance `earlyThrowSeconds` pour la latence), comptée sur l'heure de session (`noyau/heure-session.ts`) comme l'écran du lanceur la compte sur son horloge: les pas de l'hôte perdent du temps quand sa machine rame, et une boule permise à l'écran était ignorée (test: `tests/quilles-machine-lente.test.ts`).
3. Fin (`skittles_ended`): lot payé par le tronc (partagé, centime impair au premier lanceur), record, quille d'honneur une fois, proposition de la planche du dimanche après trois parties ratées. Quitter avant la première boule rend les mises; après, l'autre finit seul. Un joueur dont l'écran n'est pas encore chargé le dit (`skittles_wait`): la première boule l'attend (`skittles_waiting`, « Ça arrive chez … » chez l'autre; une boule lâchée au même instant part avec l'écran), et s'il n'arrive jamais sa machine quitte, ce qui rend les mises. L'écran venu, chacun est remis à sa place.

Les mises se retiennent (`mise.j0`, `mise.j1`) jusqu'à la première boule: Duo quitté d'ici là, la reprise les rend (`interrupt`). Après, la partie est perdue, mises comprises. Une partie n'est ni sauvegardée ni transmise (moins d'une minute, `WeakMap` chez l'hôte) et avance sur l'horloge des pas: la pause l'arrête, aucune règle de coupure à déclarer. Ce qui reste est en faits de mémoire `quilles.<jeu>.<clé>`: `tronc` (centimes, jour), `record-maison`, `noms-maison`, `record-seul`, `noms-seul`, `ratees`, `coup-de-pouce`, `parties`, `depart`, `grand-train`, `quille-d-honneur`.
