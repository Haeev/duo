# Revue de code avant la publication 0.23.0 (2026-12-05)

**Verdict: publiable ce soir.** Aucun défaut bloquant. Un important (gué V3: on bute sur des pierres intactes avant la brèche), à corriger dans un prochain lot sans retenir la publication.

Périmètre: `git log --since="2026-12-05 03:30" -- games/la-petite-ligne-2/src`, de b50e57e1 (03:48) à 10aac510 (10:01). Preuves: `tests/revue-2026-12-05-publication.test.ts` (3 verts, 1 `it.fails`), `pnpm exec tsc --noEmit` sans erreur, 8 fichiers de test liés au périmètre verts (64 tests).

## Ce qui tient (vérifié)

- Validation: `tick` est `TickSchema` (entier, au moins 0) sur `fish_net`, `fish_hold`, `act`; le canal de l'invité est ouvert avec `GuestInputSchema` (`src/reseau/hote.ts:107`). Pas négatif, décimal, NaN, infini, chaîne ou `null`: refusés (test).
- Bornes: pas futur ou plus vieux que 2,5 s jugé au pas courant (`a-deux.ts` `gestureTick`, `pompe.ts` `strokeTick`, test). Pas très ancien: aucun effet de plus qu'un geste non daté.
- Déterminisme et dérive: seul l'hôte simule et juge; le pas de l'invité est le `tick` du dernier état reçu (`src/reseau/invite.ts:271`), pas une horloge locale: aucune dérive possible. Double jugement: un plongeon daté d'avant un raté est ignoré (`peche/index.ts:380`), un coup de balancier daté d'avant le coup de l'autre ne compte pas (`pompe.ts:76`); une ligne prise se ferme, un second plongeon ne trouve plus de combat.
- Quilles: la grâce (`quilles/index.ts:706`) ne change que le départ seul; `join` reste accepté pendant `inviting`.
- Verrous: copies de transition sans ressource propre (géométrie et matière partagées), retirées en fin de transition ou avec l'ancienne scène; état lu dans la progression transmise (même image chez les deux); `setOpenLocks` ne travaille qu'au changement d'état; signature remise à `NaN` au chargement d'un lieu (`moteur.ts:1034`), donc un gué déjà levé à la reprise est dessiné entier.
- Reprise: lieu courant absent du contenu refusé avant (`sauvegarde.ts:108`); autres lieux absents ignorés; partie neuve non touchée (`settleForResume` n'est appelé qu'à la reprise).
- `set_look`: `content.pieces` est créé par `Object.create(null)` et `IdSchema` filtre: une pièce `constructor` ou `__proto__` ne passe pas. Musique (fin de l'air à `max(tailMs, hostSlack.late)`): correct.

## Bloquant

Aucun.

## Important

**I1. Gué V3: la collision déborde de la brèche dessinée.** `donnees-src/lieux/aubrune/plan/dehors/chemins.json:279` (emprise V3 de 7 m de profondeur, cases 133 à 139) contre `src/rendu/lieu/reglages-relief.ts:370` (`breach: 3`, rangs 134 à 136, calculés par `relief.ts:206`).
- Échec: en arrivant par la rampe sud (case 140), le joueur bute sur le rang 139, devant trois rangs de pierres intactes et 3 m avant l'eau vive; par le nord, il bute sur le rang 133, pierres intactes. Mur invisible, contraire à la règle « ce qu'on voit est ce qui arrête » écrite dans la fiche `obstacle-de-verrou`.
- Preuve: `it.fails` « l'emprise du verrou V3 (7 rangs) bloque des rangs du gué qui gardent leurs pierres » (reçu: rangs 133, 137, 138, 139).
- Correction (level-designer, par la source du plan puis `pnpm lieu`): emprise de V3 ramenée aux rangs de la brèche (centre y 135,5, profondeur 3), ou brèche égale à l'emprise. Recommandation: la première, qui garde « trois mètres d'eau vive ». Relancer `revue-2-rendu.test.ts` et les planches du gué.

## Mineur

**M1. Pas choisi par un client modifié.** `peche/index.ts:381`, `pompe.ts:73`. Un client trafiqué peut dater un plongeon sur la dernière remontée vue, ou un coup de balancier au battement exact, dans la fenêtre de 2,5 s (test « limite connue »). Demande de modifier l'application: pas « sans effort », et un robot de minutage le pouvait déjà. Correction possible plus tard: borne basse par le dernier état que l'hôte sait reçu (pas affiché porté par chaque `StepInput`, pas daté croissant par joueur).

**M2. Siège dont le nombre de places a changé.** `src/sauvegarde/reprise.ts:78`. La fusion de surface garde le tableau `sit` (ou `sleep`, `store`) de la sauvegarde: un banc passé de 2 à 3 places en garde 2 dans une partie reprise; de 3 à 2, trois places réparties sur la largeur. Aucune perte de partie. Correction: recaler la longueur de ces tableaux sur la donnée, en gardant les occupants dans la plage. Au passage, le commentaire de `settleForResume` (lignes 63 à 67) est resté au-dessus de `completeMapObjects`. Objet retiré de la carte: son état reste dans la sauvegarde, sans effet.

**M3. Double bascule d'un verrou en moins de 0,6 s.** `src/rendu/lieu/verrous-transition.ts:72`: `after` relit la pose de repos d'un objet encore en mouvement, qui resterait tassé. Théorique: les 12 verrous d'Aubrune s'ouvrent sur `remembered`, sans retour. Correction: terminer (t = 1) le mouvement en cours d'un objet avant d'en démarrer un autre.

**M4. Allocations à chaque image (coût processeur, pas de pixels).** `src/rendu/gestes/couche.ts:489` (`rgb` refait `hex.slice` par particule et par image: couleurs à convertir une fois à l'arrivée du geste); `src/interface/vehicule.ts:273` (libellés de touches recalculés à chaque image: à relire au changement de touches); `lockSignature` (`verrous.ts:166`) évalue les conditions de chaque verrou à chaque image (un objet de contexte par verrou). Négligeable sur l'Intel UHD, à reprendre au prochain passage.
