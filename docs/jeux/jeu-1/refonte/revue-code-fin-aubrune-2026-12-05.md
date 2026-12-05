# Revue de code avant la clôture d'Aubrune (2026-12-05)

Relecteur: architecte technique. Base relue: `claude/stoic-lamport-lueey2` (da7b9553), jeu `games/la-petite-ligne-2`. Le rendu des 4 et 5 décembre est déjà couvert par `revue-code-rendu-2026-12-05.md` et n'est pas repris ici.

Périmètre, par ordre de risque: heure de session et jugement de la musique (b71817ae), végétation fusionnée (ed2d410b), touches réglables (316aa049, 71b13202), conditions `wears_piece` et `wears_tag` (86d10722), ardoises (50477848), classement « Retour au salon » (ADR 0009, section 8).

Gravités: **bloquant** (à corriger avant la clôture), **important** (à corriger dans le lot suivant, ou avant si le correctif tient en quelques lignes), **mineur** (à faire à l'occasion).

## Verdict

Aucun bloquant. Un important (une pièce de tenue nommée `constructor` fait planter la simulation de l'hôte, chemin ouvert à un invité modifié et déjà présent avant ce lot), un important de conformité (classement d'une séance arrêtée pendant une coupure), quelques mineurs. L'autorité de l'hôte sur la musique est intacte.

## Preuves

- `npx vitest run tests/musique-machine-lente.test.ts tests/rendu/vegetation-fusion.test.ts tests/touches-manifeste.test.ts tests/souvenir-de-tenue.test.ts tests/rendu/ardoises.test.ts`: 5 fichiers, 36 tests passés (56 s).
- Test jetable (non livré, supprimé): un `look` qui porte une pièce `constructor`, puis `evaluate(wears_tag)` et `lockedPieceOf`: les deux lèvent `TypeError: Cannot read properties of undefined (reading 'includes')`; `'constructor' in content.pieces` vaut `true`.
- Lecture du code appelant: `session.ts`, `reseau/hote.ts` (pause), `packages/sdk/src/net.ts` (`sessionTimeMs`), `apps/duo/src/main/liaison/network-liaison.ts` (`sessionOffsetMs`), `simulation/noyau/pas.ts` (`set_look`), `entrees/commandes.ts` (capture des touches), `apps/duo/src/main/platform.ts` (`historyItem`, `match:stop`).

## 1. Heure de session et jugement de la musique (b71817ae)

### Ce qui est sain

- **Autorité de l'hôte intacte.** L'invité n'envoie que des intentions (`music_go`, `music_note`); l'hôte refait chaque verdict avec ses propres fenêtres (`member.scale`, figé au lancement à partir de l'aide et des besoins), ignore un rang de note inconnu ou déjà jugé, et diffuse le verdict. `music_started.scales` est calculé par l'hôte: l'invité ne peut pas élargir ses fenêtres. `Performance.confirm` ne fait que reprendre à l'écran le verdict de l'hôte; il ne remonte rien.
- **Premier temps proposé par le meneur.** Accepté seulement à 1,5 s au plus de celui qu'attend l'hôte, sinon remplacé (`index.ts:266`); un meneur trafiqué ne gagne rien, puisque toutes les machines prennent `startAtMs` dans l'événement de l'hôte.
- **Horloge de l'hôte.** Sur l'hôte, `sessionOffsetMs()` vaut 0: l'heure de session est `performance.timeOrigin + performance.now()` de sa page, monotone, sans recalage qui la ferait sauter.
- **Pause, coupure, reconnexion.** Une pause (Échap ou liaison perdue) passe par `interruptForPause`, qui appelle `interrupt` du système musique: l'air est abandonné chez l'hôte, et le poste de chaque machine le ferme sur `session_paused`. À la reprise, rien d'un air ne survit, donc rien ne peut se désynchroniser.
- **Reprise d'une sauvegarde.** Les airs ne sont ni sauvegardés ni transmis; `bindSessionClock` est branché sur le monde restauré avant le premier pas, et `sim.world` n'est jamais remplacé ensuite (vérifié: aucune réaffectation dans `src/`).
- **Sans horloge branchée** (outils, tests, robots), l'air se compte en pas comme avant.
- Test `musique-machine-lente.test.ts`: machine lente avec rattrapage borné, l'écran et le décompte de l'hôte concordent, meneur hôte et meneur invité.

### Défauts

**M1, mineur: la fin de l'air coupe des notes que la tolérance tardive accepterait.** `simulation/musique/reglages.ts:142` et `:144`; `index.ts:456`.
Scénario: l'invité (le PC) a une image de 1,4 s juste sur la dernière note; sa frappe arrive à l'hôte 1,5 s après son instant. La tolérance `late` (1,8 s) l'accepterait, mais l'air est déjà fini à `lengthMs + tailMs` (1,2 s): la note est comptée manquée alors que l'écran de l'invité l'a montrée juste, puis reprise par le résultat.
Correction: finir l'air à `lengthMs + max(tailMs, hostSlack.late)` sur l'heure de session, ou ramener `late` à `tailMs`; un cas dans `musique-machine-lente.test.ts`.

**Risque résiduel (pas un défaut de ce lot):** le jugement suppose que l'écart d'horloge de session entre les deux machines reste sous 0,7 s. C'était déjà vrai avant pour la mise en place commune (l'invité lit `startAtMs` sur son heure de session); l'écart vient de la liaison (meilleur aller-retour), donc de quelques millisecondes en LAN. À surveiller chez le client: une note juste de l'invité comptée manquée de façon systématique indiquerait un écart d'horloge, pas un bogue du jugement.

**Triche par un invité modifié:** il peut toujours se déclarer juste (`offsetMs` est annoncé par sa machine). C'est le modèle choisi dès le départ (chaque machine juge sur son horloge, l'hôte contrôle la plausibilité); ce lot ne l'aggrave pas et le resserre plutôt (fenêtres figées par l'hôte, premier temps borné).

## 2. Végétation fusionnée (ed2d410b)

### Ce qui est sain

- **Libération.** Les deux géométries fusionnées sont suivies par le `ResourceTracker` de la tuile (`tuile.ts:1047`) et libérées par `TileView.dispose`; `rollback` les libère aussi si la végétation échoue à mi-chemin (`tracker.release`). Les modèles du lieu ne sont jamais libérés par la tuile. Tests: « libère ses deux géométries fusionnées au déchargement », « libère les géométries fusionnées des tuiles à la sortie du lieu » (compteur de géométries à 0).
- **Tuile refaite** (bascule F9): `attach` détache l'ancienne vue (fondus compris) au moment où la nouvelle arrive; `unload` annule une construction en attente. Pas de double vue.
- **Fondus des houppiers:** `FusedSlot` ne renvoie que sa plage de sommets (`addUpdateRange`); un arbre abattu en plein fondu fait partir sa copie (`dropCrownFade`).
- **Nuanceur:** `withPoseDefaults` donne `aPose` (w = 1) et `aPoseScale` à tout maillage qui ne les porte pas; vérifié dans Three.js 0.187 (`WebGLBindingStates`: `vertexAttrib1fv` à `vertexAttrib4fv` selon la taille), donc aucune lecture d'un emplacement laissé par un autre programme. Chemins instanciés et regroupés exclus par `#if`.
- **Index:** 16 bits jusqu'à 65 535 sommets, 32 bits au-delà (`tuile.ts:991`).
- Une tuile qui ne se construit pas reste vide sans casser les suivantes (`grand-lieu.ts`, `console.error` justifié en commentaire).

### Défauts

**M2, mineur (mémoire): 72 octets par sommet, gardés deux fois.** `tuile.ts:985` à `:991`.
Scénario: une tuile dense de 9,5 Mo occupe ces 9,5 Mo dans le tas JavaScript (Three.js garde les tableaux après l'envoi) et autant en mémoire graphique, partagée avec la mémoire vive sur l'Intel UHD. `aPose` (16 octets) et `color` (12 octets en flottants) répètent par sommet des valeurs qui tiennent en moins.
Correction: ne pas libérer les tableaux (Three.js en a besoin pour rétablir un contexte WebGL perdu); passer `color` en `Uint8` normalisé et `aInk` en `Uint8` entier gagnerait environ 20 octets par sommet (28 %). À faire seulement si le relevé F9 du PC montre une pression mémoire.

**Remarque, sans gravité:** les formes dérivées (`plantForm`, `visibleFaces`, `compactForm`) sont gardées dans des `WeakMap` et jamais libérées; la copie d'un houppier en fondu envoie au processeur graphique la forme compactée. La quantité est bornée par le nombre de modèles semés, pas par les tuiles ni les sorties: pas de fuite qui grandit.

## 3. Touches réglables (316aa049, 71b13202)

### Ce qui est sain

- `KeyReader.is` relit `keysOf` à chaque appui: une touche réaffectée dans les réglages de Duo (message `settings`, `setBindings` du SDK) agit tout de suite.
- Codes physiques (`KeyboardEvent.code`), libellés selon la disposition réelle (`keyLabel`): les notes A S D F du manifeste tombent sur Q S D F en AZERTY, la rangée de repos.
- Les notes partagent leurs touches avec les déplacements et `music-tune` avec `camera-left`, mais tout écran ouvert capture les commandes (`commandes.ts`: `captured` met déplacement et caméra à zéro); dans l'écran de musique, les notes sont testées avant `back` et `act`, et Échap reste toujours une sortie.
- Repli sur le manifeste livré pour les démos et les tests (`manifestKeys`, `remapKeys`); test `touches-manifeste.test.ts`.

### Défauts

**M3, mineur: libellés de la jauge de draisine figés à la création.** `interface/vehicule.ts:160` à `:187`.
Scénario: la joueuse remplace Espace par une autre touche pour « Agir » dans les réglages, en pause, pendant la partie; la jauge de la draisine affiche encore « Espace » jusqu'au prochain chargement, alors que la touche réelle a changé.
Correction: recalculer les libellés (`setText(..., pad.label(...))`) à l'ouverture de la jauge, ou sur l'événement `settings` du SDK relayé par `main.ts`.

## 4. Conditions `wears_piece` et `wears_tag` (86d10722)

### Ce qui est sain

- Schémas stricts (`regles.ts`: 1 à 8 pièces, identifiants au format `IdSchema`), contrôle des données au chargement (pièce connue, étiquette portée par au moins une pièce), évaluation tolérante à une pièce disparue du catalogue (`?.`): une sauvegarde ancienne qui porte une pièce retirée ne plante pas. Les huit répliques de souvenir sont de pures données; le gabarit factice du test apparaît en jeu sans code.

### Défauts

**I1, important: une pièce nommée `constructor` fait planter la simulation de l'hôte.** `simulation/regles/conditions.ts:131`; même cause, déjà présente avant ce lot, dans `simulation/regles/recompenses.ts:70` (`lockedPieceOf`, appelé par `set_look`, `noyau/pas.ts:59`).
Scénario: `content.pieces` est un objet littéral (`donnees/charger.ts:323`); `IdSchema` (`^[a-z][a-z0-9-]{0,39}$`) accepte `constructor`. Un invité modifié envoie `set_look` avec cette pièce: `pieces['constructor']` rend `Object`, `.tags` vaut `undefined`, `.includes` lève une exception dans le pas de l'hôte, et le jeu tombe chez les deux (la plateforme survit, le jeu est isolé). Vérifié par le test jetable. La validation des données a le même trou (`valider.ts:98`: `in` voit le prototype).
Correction: construire les tables du contenu avec `Object.create(null)` dans `charger.ts` (ou lire par `Object.hasOwn`), ce qui ferme les trois endroits d'un coup; un test qui envoie `set_look` avec `constructor` et attend un refus.

## 5. Ardoises (50477848)

### Ce qui est sain

- Logique pure (`ardoises.ts`), lue dans l'état déjà transmis par les mêmes règles que l'écran de boutique: l'invité écrit la même chose que l'hôte. Relecture toutes les 10 minutes du jeu et au changement de jour, dessin seulement quand l'écriture change (clé `writingKey`): rien d'alloué à chaque image hors changement.
- Ressources libérées (`dispose`: textures, matériaux, faces rendues visibles), appelé aux trois sorties du moteur (changement de lieu, lieu sans tuiles, fin). La face d'origine n'est pas libérée par le calque (elle appartient au modèle). Chargements tardifs (police, vignettes) ignorés après `dispose`.
- Contrôle des données: une ardoise qui nomme un commerce absent du lieu est refusée au chargement.

### Défauts

**M4, mineur: une police ajoutée à `document.fonts` à chaque entrée dans un lieu à ardoises.** `rendu/lieu/ardoises-dessin.ts:278`.
Scénario: dix allers-retours entre Aubrune et un intérieur ajoutent dix `FontFace` identiques au document, jamais retirées (petite fuite, sans effet visible).
Correction: une promesse de chargement unique au niveau du module, partagée par tous les calques.

**M5, mineur: ardoise sans craie, sans le dire.** `ardoises-dessin.ts:244`.
Scénario: une mise à jour du nuanceur encré déplace le point d'injection; `chalkShaders` rend `null` et les ardoises restent noires sans erreur, ce que seul un œil remarque.
Correction: écrire l'échec une fois dans le carnet du SDK (`duo.log.warn`), et ajouter au test des ardoises une assertion que l'injection réussit sur le nuanceur réel.

## 6. Classement de séance « Retour au salon » (ADR 0009, section 8)

**Pas conforme à la lettre, mais c'est l'ADR qu'il faut préciser, et un cas reste à corriger dans le code.**

1. L'ADR range « Retour au salon en pause » parmi les parties interrompues (issue `interrupted`, raison `stopped`), qui ne comptent pour rien dans le score (section 10).
2. Le code (`apps/duo/src/main/platform.ts`, `historyItem`) classe `stopped` en `session` (« séance quittée ») pour un jeu `play: session`, et en `interrupted` pour un jeu `match`.
3. Pour un jeu de séance comme La Petite Ligne, « Retour au salon » est la seule fin normale: appliquer l'ADR à la lettre marquerait chaque soirée « interrompue » et effacerait sa progression du score. C'est le code qui a raison.
4. Défaut réel (I2, important): « Arrêter la partie » pendant une coupure envoie le même `match:stop`, donc la même raison `stopped` (`platform.ts:409`); une séance arrêtée en pleine coupure est classée `session` au lieu de `interrupted` (`disconnect-stop`) prévu par l'ADR.
5. À faire, ADR: une précision datée dans l'ADR 0009: pour `play: session`, « Retour au salon » donne l'issue `session`; pour `match`, `interrupted` (`stopped`).
6. À faire, code: ajouter la raison `disconnect-stop` (connue au moment de l'arrêt: liaison coupée), la porter jusqu'à l'historique local (`local-history.ts`, picklist `reason`) et la classer `interrupted` dans `historyItem`.
7. Hors de cette correction: le marqueur `live/` (Duo fermé pendant une séance) reste prévu pour le lot L9, comme le dit déjà la précision du 2026-11-11.

## Récapitulatif

| Id | Gravité | Fichier et ligne | Objet |
|---|---|---|---|
| I1 | important | `src/simulation/regles/conditions.ts:131`, `src/simulation/regles/recompenses.ts:70`, `src/donnees/charger.ts:323` | pièce `constructor`: plantage de l'hôte |
| I2 | important | `apps/duo/src/main/platform.ts:409`, `historyItem` | séance arrêtée pendant une coupure classée `session` |
| M1 | mineur | `src/simulation/musique/reglages.ts:142-144`, `index.ts:456` | fin de l'air avant la tolérance tardive |
| M2 | mineur | `src/rendu/lieu/tuile.ts:985-991` | 72 octets par sommet, gardés deux fois |
| M3 | mineur | `src/interface/vehicule.ts:160-187` | libellés de la draisine figés |
| M4 | mineur | `src/rendu/lieu/ardoises-dessin.ts:278` | police ajoutée à chaque lieu |
| M5 | mineur | `src/rendu/lieu/ardoises-dessin.ts:244` | échec silencieux de la craie |

À tester chez le client: une séance de musique en duo, l'invité meneur sur le PC, en notant toute note juste comptée manquée (écart d'horloge de session); la mémoire du jeu dans le Gestionnaire des tâches de Windows après dix minutes dans le bois le plus dense (M2).
