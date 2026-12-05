# Revue de code: rendu des 4 et 5 décembre (La Petite Ligne 2)

Revue avant publication, par l'architecte technique, le 2026-12-05. Branche relue: `claude/stoic-lamport-lueey2` (avance rapide). Périmètre: commits de `src/` depuis le 2026-12-04, en priorité `594ca966` (végétation regroupée par tuile, faces retirées), `e7e9e2cc` et `acea862c` (éclairage: saut de temps, pièces éteintes, foyer couvert, mode `INNER_SCALED`), `971a3b67` (flaques des intérieurs, lune), `ec339d03` (lisières). Three.js 0.187.0 (`node_modules/three/src`) lu pour vérifier `BatchedMesh` et le repli sans `WEBGL_multi_draw`.

## Ce qui a été lancé

- `pnpm exec tsc --noEmit -p .` dans `games/la-petite-ligne-2`: aucune erreur.
- `pnpm exec vitest run tests/rendu/budget-tuiles.test.ts tests/rendu/revue-5-rendu.test.ts tests/rendu/revue-4-rendu.test.ts tests/rendu/revue-3-soir.test.ts`: 4 fichiers, 23 tests passants.
- Sonde 1 (retirée): horloge réelle de la simulation (`addMinutes`) sur 24 h, passée à `fadeStep` avec la minute du moteur. Résultat: `sauts vus par fadeStep en marche normale: 0 (jour 1), 360 (jour 2)`, soit deux faux sauts par jour (voir I1).
- Sonde 2 (retirée): `BatchedMesh` de Three 0.187 dans Node. Un exemplaire caché par une matrice d'échelle nulle reste dans la liste de dessin (`dessinés avant 3`, `dessinés houppier caché 3`); `dispose()` libère bien géométrie, texture des matrices et texture d'indirection.
- Recherche de restes de débogage, `any`, `!` et TODO dans les lignes ajoutées des fichiers du périmètre: rien.

## Bloquants

Aucun. Rien de ce qui a été relu ne casse une partie ni ne corrompt une sauvegarde. Deux points importants (I1 et I2) méritent pourtant d'être tranchés avant ou juste après la publication de ce soir.

## Importants

### I1. Le fondu de l'éclairage saute à minuit et à 6 h chaque jour

- Où: `src/rendu/moteur.ts:868` (`minute = Math.floor(world.minutes) + world.common.day * 1440`), `:870` (`fadeStep`), même clé `:894` (`lightRoom`); `src/rendu/lieu/eclairage.ts:363` (`fadeStep`).
- Cause: dans la simulation, `world.minutes` repart à 0 à minuit, mais `common.day` n'augmente qu'à l'aube (`dayStart` 360, `src/simulation/noyau/horloge.ts:29-38`). La minute du moteur recule donc de 1439 à minuit et avance de 1441 à 6 h. Les deux dépassent `snapMinutes` (20).
- Panne concrète: à 6 h, au moment même où les plannings rallument ou éteignent les maisons, tous les bâtiments prennent leur état d'un coup au lieu de fondre en 2,5 s. Même chose à minuit pour un bâtiment qui fond à ce moment (fermeture du café, coucher). Prouvé par la sonde 1.
- Test complaisant: `tests/rendu/revue-4-rendu.test.ts:71` suppose que le jour change à minuit (`fadeStep(1260, 720 + 1440)`), ce qui n'arrive jamais dans le jeu; le test ne pouvait pas voir le défaut.
- Correction proposée: une minute monotone qui suit la vraie horloge, par exemple `day * 1440 + ((minutes - dayStart + 1440) % 1440)` (fonction pure dans `simulation/noyau/horloge.ts`, réutilisée par `moteur.ts:868` et `:894`), ou un saut mesuré par rapport à l'avance attendue (`dt * 60 / secondsPerHour`). Test: faire tourner `addMinutes` sur 24 h et exiger zéro saut, puis un `skipToMorning` et exiger un saut.

### I2. Végétation regroupée: le gain d'appels de dessin n'est pas prouvé sur le PC, il peut s'inverser

- Où: `src/rendu/lieu/tuile.ts:601-636` (`batchOf`, `new BatchedMesh` à `:619`), activé par `src/rendu/lieu/reglages-recoltes.ts:158` (`batch: true`).
- Faits vérifiés dans Three 0.187: sans `WEBGL_multi_draw`, `WebGLRenderer.js:1319-1333` fait une boucle JavaScript, un `drawElements` et une écriture d'uniforme `_gl_DrawID` par exemplaire visible. Avec l'extension, Chromium l'expose sur ANGLE Direct3D 11, mais Direct3D 11 n'a pas de dessin multiple natif: ANGLE émule en interne par une boucle d'appels, avec la même mise à jour d'uniforme. Dans les deux cas, la carte graphique du PC reçoit un appel par arbre, buisson ou souche visible, là où l'ancien chemin faisait un seul appel instancié par modèle et par morceau.
- Panne concrète: une tuile de bois dense (160 à 170 arbres d'après `budget-tuiles-2026-12-05.md`) passe d'environ 56 appels instanciés à environ 200 appels Direct3D. Avec neuf tuiles proches, quelques milliers d'appels par image sur l'Intel UHD, avec un processeur inconnu. Les « 12 appels par tuile » du test sont des appels WebGL comptés par construction (`TileView.count`, `tuile.ts:206`), pas ce que voit le pilote.
- Coût processeur en plus, à chaque passe et pour chaque lot: tri et test de champ par exemplaire, puis envoi de la texture d'indirection (`BatchedMesh.js:1580-1795`). Et le matériau `kit.materials.instanced` est partagé entre le lot et les `InstancedMesh` de la même tuile (`tuile.ts:579`, `:597`, `:737`, `:1102`). Chaque alternance entre les deux relance donc `getProgram` (paramètres et clé de programme recalculés, `WebGLRenderer.js:2460-2466`).
- Correction proposée: relever F9 sur le PC avec `batch: true` puis `false`, au même endroit du bois. Il faut une bascule à l'exécution pour cela (option graphique ou réglage lu au lancement): c'est un petit chantier pour dev-gameplay-3d. S'il n'y a pas de mesure ce soir, le repli prudent est `batch: false` avec `semis.chunk` à 32: un `InstancedMesh` par modèle et par tuile, en vrais appels instanciés sur Direct3D 11, avec les faces retirées conservées. Dans tous les cas, donner au lot son propre clone de matériau, pour que le programme reste en place.

### I3. Un modèle de végétation ajouté avec d'autres attributs fait échouer la construction de la tuile

- Où: `src/rendu/lieu/tuile.ts:611-624`. `BatchedMesh.addGeometry` lève une erreur si une géométrie a un index et pas l'autre, ou un jeu d'attributs différent (`BatchedMesh.js:438-454`). Rien n'attrape l'erreur dans `src/rendu/lieu/grand-lieu.ts:1156` (`work.next()`).
- Panne concrète: un nouvel arbre exporté avec des UV, des couleurs de sommet ou sans index, semé dans un bois, fait lever l'erreur dans `frame()`. À l'image suivante, le générateur fermé rend `undefined` et `attach(undefined)` lève une seconde erreur (`grand-lieu.ts:1165`). La tuile reste sans sol ni décor. Aujourd'hui les 96 tuiles d'Aubrune passent, mais la règle des gabarits (« ajouter du contenu sans toucher au moteur ») n'est plus tenue.
- Correction proposée: un test d'assets qui vérifie, pour tous les modèles semés du manifeste, le même jeu d'attributs (nom, `itemSize`, `normalized`) et un index. Dans `batchOf`, regrouper par signature d'attributs (un lot par signature) ou se replier sur le chemin instancié quand la signature diffère, avec un message d'erreur qui nomme le modèle.

### I4. `isRoomUnlit` lit la condition de la porte dans le mauvais sens pour une entrée depuis le dehors

- Où: `src/rendu/lieu/eclairage.ts:406-411`.
- Cause: pour une porte de la pièce qui mène au dehors, le code évalue `opens` de la porte de la pièce. Or le schéma (`src/donnees/schemas/lieu.ts:290-306`) dit que ces champs ne règlent que le passage « dans ce sens-ci » et qu'on « ressort toujours ». La condition qui ferme l'entrée se trouve sur la porte du dehors (`carte.json`, `doors`), que la fonction ne lit pas. Les portes de commerce (`shop`, fermées hors des heures) sont ignorées aussi. Enfin, l'évaluation se fait avec `actor: null` alors que le jeu évalue avec le joueur (`src/simulation/lieux/portes.ts:51`).
- Panne concrète (latente, aucune donnée actuelle ne la déclenche): une maison fermée à clé par l'histoire, avec `opens` sur sa porte du dehors, garde ses appliques allumées quand l'Atelier ou une cinématique y regarde. Inversement, une pièce dont la porte de sortie porterait un `opens` serait éteinte alors qu'on peut y entrer.
- Correction proposée: pour chaque porte de la pièce, trouver la porte qui y mène, dans les autres pièces comme dans les portes du dehors (`place.map.doors`, avec `to` égal à l'identifiant de la porte de la pièce), et évaluer ses `opens`. Ajouter un test avec une porte du dehors conditionnée.

### I5. Le chemin regroupé n'a aucun test de comportement

- Où: `tests/rendu/budget-tuiles.test.ts` compte des maillages et des triangles, sans plus. Rien n'exerce `startCrownFade` ni `dropCrownFade` sur un `BatchedMesh` (`grand-lieu.ts:1279-1313`), ni la libération au déchargement (`tuile.ts:249`).
- Correction proposée: un test court sur une tuile d'Aubrune. Effacer puis rendre un houppier du lot et vérifier la matrice rendue. Décharger la tuile et vérifier que l'événement `dispose` arrive sur la géométrie et les deux textures du lot (comme dans la sonde 2).

## Mineurs

- M1. Houppier caché par une matrice d'échelle nulle (`grand-lieu.ts:124`, `:1294`): dans un lot, l'exemplaire reste dessiné (sonde 2), en triangles dégénérés. Utiliser `setVisibleAt(slot, false)` pour un `BatchedMesh`.
- M2. Calcul de la boîte du houppier copié entre le chemin regroupé (`tuile.ts:584-593`) et le chemin instancié (environ `tuile.ts:770-780`), avec les mêmes valeurs par défaut en dur (`?? 2`, `?? 4`). En faire une seule fonction.
- M3. Faces retirées (`minPitchDeg` 24): vérifié, aucune caméra du jeu ne descend sous l'angle. Caméra orthographique (`moteur.ts:431`), plongée bornée à 28 à 35 degrés (`camera.ts:251`) et 35 en encre, mode déco à 64, voyage à 30. Seul l'Atelier impose des vues libres, et il passe `allFaces: true` (`src/atelier/main.ts:475`). Conséquence: la « vue jeu » de l'Atelier et ses planches ne montrent plus exactement la végétation du jeu. Proposition: `allFaces` seulement pour les vues `oeil` et `libre`. Le test de faces (`budget-tuiles.test.ts:63-108`) est juste pour une caméra orthographique; il deviendrait faux si une caméra en perspective arrivait un jour.
- M4. Indicateur de fuite aveugle: `TileStats.geometries` ne compte que `tracker.size` (`grand-lieu.ts:1342`), alors que les lots ne sont pas suivis par le tracker. Les ajouter au compte.
- M5. Allocations à chaque image: la chaîne de clé de `lightRoom` (`moteur.ts:894`), `keys.map` plus la décomposition dans `roomMoonShare` (`lumiere.ts:100`, la valeur est constante, à calculer une fois), la fermeture `toward` et un objet par flaque et par image dans `lightBuildings` (`grand-lieu.ts:957-980`, `hearthPoolLook` peut écrire dans la lampe).
- M6. Le foyer vu de l'intérieur n'a pas de fondu (`moteur.ts:903-915`, `roomHearth`): il passe de 0,2 à 1 d'un coup quand le forgeron se met au travail, alors que la baie vue du dehors fond. Lire la valeur fondue de `TiledPlace` (`entry.hearth.value`) plutôt que le but.
- M7. Braises d'un modèle dans une pièce éteinte: `InkKit` force y à 1 pour une lampe à braise (`encre/index.ts:609-611`). Le globe d'une pièce éteinte (part 0) garde donc sa braise. C'est sans effet aujourd'hui, à documenter ou à multiplier par la part de la pièce.
- M8. Commentaire déplacé: la doc de `buildingShare` (« Part éclairée du rez-de-chaussée... ») est maintenant au-dessus de `lightRoomWalls` (`grand-lieu.ts:1057-1059`), et `buildingShare` n'a plus de doc.
- M9. Les tests des nuanceurs vérifient du texte (`revue-5-rendu.test.ts`: `toContain('uInner.x > 2.5 ? uFlameGlow.a * uInner.y')`): ils prouvent que la ligne existe, pas ce qu'elle fait, et ils casseront au moindre reformatage. Accepté faute de WebGL dans Vitest; la preuve du comportement reste dans les captures.
- M10. Budget de triangles: la borne du test (64 312, `budget-tuiles.test.ts:20`) est la valeur mesurée, 29 % au-dessus du budget déclaré (50 000), avec 21 tuiles au-dessus. C'est un cliquet honnête, mais le budget n'est pas tenu: la décision attend le manager (densité du bois hors jeu ou troisième forme d'arbre).

## Vérifié sans remarque

- Libération au déchargement d'une tuile: `TileView.dispose` appelle `BatchedMesh.dispose()`, qui libère la géométrie copiée et les textures des matrices et d'indirection. Les matériaux partagés du lieu ne sont pas libérés, ce qui est voulu. Les géométries à faces réduites (`visibleFaces`) sont mises en cache par modèle source, un nombre borné: pas de fuite par tuile. Les fondus de houppier sont retirés avant la libération (`grand-lieu.ts:1189`).
- Récolte et abattage: la végétation semée est un décor tiré de la nature du sol (`tuile.ts:1157`), et elle n'est jamais récoltable. Les ressources récoltables sont des volumes de `PlaceScene` relus par `harvestSignature` (`moteur.ts:1291`), hors du lot. Question sans objet.
- Changement de saison: teintes par uniformes (`uSeason`, `uLeafTint*`), communes au lot et aux instances. Aucune reconstruction n'est nécessaire.
- Ombres: le lot visible ne porte pas d'ombre (`shadowTwin`). Le lot d'ombre a `SHADOW_ONLY`, il est exclu de la passe principale et inclus dans le soleil et l'abri. `DEPTH_VERTEX`, `FLAT_VERTEX` et le nuanceur principal ont tous reçu `batching_vertex` (`matiere.ts:1109`, `:1730`, `:1758`). Les lampes ne voient pas la végétation, comme avant.
- Limites des tampons: `BatchedMesh` est dimensionné exactement (exemplaires, sommets et index des géométries distinctes), sans croissance. Index en 32 bits au-delà de 65 535 sommets. Textures de matrices loin des tailles maximales.
- Mode `INNER_SCALED`: toutes les lectures de `uInner` dans le nuanceur (`matiere.ts:1116`, `:1121`, `:1572`, `:1582`, `:1608`, `:1622`) traitent le mode 3 comme prévu (vitres à l'ambiance, flamme multipliée par y, feu par w).
- `fadeStep` avec un pas infini: `lightBuildings` borne avec `Math.min` et `Math.max`, aucun `NaN` possible. Sauvegarde rechargée ou changement de lieu: nouveau `TiledPlace` (`litOnce` faux), état pris d'un coup. Dodo à deux: `skipToMorning` produit bien un saut, et l'intérieur n'a pas de fondu. Au retour dehors, le saut depuis la dernière minute vue dehors est rattrapé d'un coup, comme voulu.
- `lisieres.ts` et `relief.ts` (`ec339d03`): calcul à la construction du lieu, déterministe, sans allocation par image.
