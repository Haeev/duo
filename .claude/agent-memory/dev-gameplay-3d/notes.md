# Carnet de dev-gameplay-3d

Apprentissages durables et vérifiés. Ni avancement ni secret.

## SDK et faux hôte (vérifié le 2026-10-31)

- Un message de `net.channel(...).send` fait 64 Kio au plus une fois en JSON: au-delà, `send` lève une `RangeError`. Envoyer l'état complet seulement quand il change, et les positions à part (canal `latest`).
- `startLocalDuo` (`@duo/sdk-dev`) relie deux vrais SDK en mémoire: on fait avancer les deux séances à la main (`step`, puis `await setTimeout`), sans `duo.loop`, pour tester le réseau du jeu dans Vitest.
- Dans l'environnement cloud, deux vues WebGL dans `deux-vues.html` (rendu logiciel SwiftShader) rendent une image toutes les quelques secondes: le faux hôte peut déclarer « Le jeu ne répond plus ». Réduire la fenêtre Playwright (900x420) pour les essais; la partie complète se prouve par robot dans Node.
- Les journaux du jeu (`duo.log`) ne vont pas dans la console du navigateur: les lire dans `window.__duoDeuxVues.views[i].logs`.

## Outillage

- Vitest du dépôt n'affiche pas `console.info` par défaut: `--silent=false --reporter=verbose` pour un essai exploratoire.
- `pgrep -f "pnpm install"` trouve aussi la commande qui contient ce texte: regarder `ps aux | grep "[p]npm"`.
- `pnpm install` ajoute de lui-même à `minimumReleaseAgeExclude` (pnpm-workspace.yaml) les paquets publiés depuis moins d'un jour: le signaler au manager.
- TypeScript: une méthode `fail(): never` appelée par `this.fail()` restreint le type, mais une fonction passée en paramètre ou appelée dans une boucle `for...of` sur une chaîne non: utiliser une aide `need(valeur, lecteur, message)`.
- ESLint du dépôt: `switch-exhaustiveness-check` exige tous les cas d'une union même avec `default`; préférer des `if` pour ne traiter que quelques cas.

## Deux Tabliers, chantier service (vérifié le 2026-11-07)

- Visée (`simulation/visee.ts`): un poste est visé au centre du meuble avec un rayon de la moitié de sa plus petite empreinte, et une cible « actionnable » gagne: un gros meuble-poste vole la visée des tasses posées dessus. Remèdes: de petits meubles pour les pièces (groupes, buse posés sur la machine), et des `transforms` à l'identique (`tasse` vers `tasse`) pour qu'un poste ne soit une cible que si son récipient est posé (sinon refus « Pose d'abord : tasse », et l'objet voisin gagne).
- Postes « au clic » menés par le chantier (maintien lu dans `sim.inputs[p].actHeld`, durées en pas depuis `startTick`): recopier l'avancement dans `players[p].use` donne l'anneau du HUD et « Poste occupé » chez l'autre sans toucher au cœur, à condition que `seconds` du poste soit grand (600) pour que `advanceUse` ne termine jamais.
- Étendre un domaine sans monter `WORLD_FORMAT`: champs `v.optional(schéma, () => défaut)` dans le `strictObject`; une sauvegarde ancienne se relit avec les défauts.
- `etat.ts` d'un chantier ne doit pas importer `etat/monde.ts` (cycle à l'initialisation: `monde.ts` importe le schéma du chantier). Redéclarer `v.picklist([0, 1])`.
- Ajouter des intentions de chantier fait échouer le lint de `simulation/pas.ts` (`switch` sans les nouveaux cas): une ligne `eslint-disable-next-line ... -- raison` suffit, identique pour chaque chantier.
- `prettier --write` sur `donnees/` réaligne les tableaux de `SCHEMA.md`: ne formater que les JSON. Pour toucher un JSON commun sans conflit, remplacer les éléments par identifiant en gardant le texte des autres (`outils/service-donnees.mjs`, `mergeFile`).
- Worktree isolée: les commandes Bash avec heredoc, `$(...)` ou enchaînements longs sont refusées; écrire les scripts avec Write et lancer des commandes simples.

## Deux Tabliers, aménagement (vérifié le 2026-11-07)

- GLB à textures externes (`textures/<nom>.jpg` à côté des modèles): importés par `?url`, Vite renomme le GLB mais ne copie pas ses textures (404, meubles noirs). `rendu/modeles.ts` les importe aussi par `import.meta.glob` et les sert par `loader.manager.setURLModifier`.
- Lint du dépôt: un `switch` avec `default` sur l'union des intentions casse dès qu'un chantier ajoute les siennes (`switch-exhaustiveness-check`): des `if` dans le cœur. `a.carry === null || a.carry.handles[i] === null` déclenche `prefer-optional-chain` alors que l'optionnel changerait le sens (`undefined`): passer par une petite aide.
- Grille de passages (C13) de 1 700 cases sur 70 obstacles: 3,3 ms par vérification avec `Math.cos` à chaque test, 1,1 ms avec les obstacles aplatis (cosinus et sinus calculés une fois). Ne revérifier le fantôme que quand sa pose aimantée change.
- Invité qui porte à deux: sa position vient de la charge; la correction douce à 30 % de la marche le laisse 60 cm en arrière à 1,2 m/s. La rattraper au double de la vitesse de port.
- Banc de captures sans le faux hôte: une page Vite temporaire (`banc.html` et un script dans le dossier du jeu, `vite build --config` copié dans le jeu, sortie dans le scratchpad), le monde construit par les vraies intentions (`stepWorld`), servie par `python3 -m http.server`. Supprimer les fichiers du banc avant de rendre.
- Le scratchpad est partagé entre membres en parallèle: un autre a réécrit `capture.cjs` pendant la mission. Toujours un sous-dossier à soi.
- Faux hôte sous Playwright: un clic sur le canevas de l'iframe verrouille bien le pointeur en headless; les touches (`KeyB`, `Tab`) arrivent ensuite au jeu, et les boutons d'un panneau se cliquent par `frame.evaluate`.

## Programmes et animations (Deux Tabliers, vérifié le 2026-11-08)

- Three.js 0.187: un `InstancedMesh` visible se compile même à `count = 0` (`setProgram` avant le test du nombre d'instances); `instanceColor` créé plus tard change de variante de programme. Créer les couleurs d'instance d'emblée et `visible = count > 0`.
- Matériau transparent à deux faces: deux passes (faces arrière puis avant) et un programme de plus (`FLIP_SIDED`). `forceSinglePass = true` sur le verre peu opaque.
- Lister les programmes vivants avec leur nom: `addInitScript` qui enveloppe `shaderSource`, `attachShader`, `createProgram` et `deleteProgram` de `WebGL2RenderingContext.prototype`, puis lit `#define SHADER_TYPE`, `#define SHADER_NAME` (nom du matériau) et les `#define USE_*` du nuanceur de sommets. `scene.environment` donne aussi `USE_ENVMAP` aux `MeshLambertMaterial`.
- Matériau teint sur un personnage squeletté (badge): `clone()` du matériau du corps avec une texture blanche 1x1 en sRGB garde le programme des personnages.
- `AnimationAction.reset().fadeIn()` à chaque changement de clip: si marche et attente alternent d'une image à l'autre (pose de l'invité qui n'avance qu'à l'arrivée des états), tous les poids restent près de zéro et le personnage montre sa pose de liaison (bras écartés). Tenir les poids soi-même, somme à 1 (`src/rendu/melange.ts` de Deux Tabliers), avec un court délai avant de repasser à l'attente.
- Manifeste de Deux Tabliers: `act` porte E, Espace et le clic gauche; ce qui ne doit pas voler un geste passe par `confirm` (Entrée).
- Outil Bash isolé: un `cat >> fichier <<EOF` vers le carnet est refusé; passer par Edit. Un `python3 /dev/stdin <<'EOF'` lancé après `cd` dans le jeu passe.
- Outil Bash isolé (2026-11-08): `python3 - <<'EOF'` et `cat > fichier <<'EOF'` sont refusés aussi; une boucle `for f in $(git diff ...)` également. Écrire le script avec Write dans le scratchpad et le lancer par `bash script.sh <racine>`.
- Preuve « rien ne change sans le nouveau levier » (Deux Tabliers, remises): `git worktree add --detach <scratchpad>/base HEAD` avant de committer, `pnpm install --prefer-offline` (moins d'une seconde), puis la même recette (`RECETTE_JOURNAL=1 ... vitest run tests/recette-quinze-jours.test.ts | grep '^{'`) des deux côtés et `cmp`. Retirer ensuite par `git worktree remove --force`.
- Deux Tabliers: `outils/importer-clientele.py` régénère tous les fichiers de `donnees/clientele/`; `regles.json` a des clés écrites à la main que le script ne connaît pas: le restaurer par `git checkout` après l'avoir relancé.
- Deux Tabliers, aperçu de l'interface (`src/interface/apercu/`): on peut y brancher les vrais lecteurs sur une vraie maison (`loadContent(DATA_FILES)` marche dans le navigateur), plus fiable qu'un modèle écrit à la main. Le bilan est long: défiler les conteneurs (`scrollTop = scrollHeight`) avant la capture.
- valibot `v.optional(x, défaut)`: le type de sortie rend le champ obligatoire; tout littéral `Report` ou `Group` doit l'écrire (le typecheck le dit).

## Deux Tabliers, mains à doigts (vérifié le 2026-11-08)

- Poses des doigts (`relaxed`, `grip_handle`, `grip_glass`, clips sur les seuls os des doigts) jouées dans le même mélangeur que le corps, toujours toutes les trois, en pause, poids complémentaires (`createClipBlend().grip`): les os ne se recouvrent pas, aucune pose de liaison ne revient.
- Prises de l'artiste (`doigts.prises`): main = récipient · prise⁻¹, poignet = récipient − main · position. Les prises varient beaucoup d'un personnage à l'autre (poignet au-dessus, à côté ou devant l'anse): orienter le récipient par la direction du poignet (`wristDirection`), pas par l'anse. Poignet tourné vers soi: il descend quand la tasse s'incline vers la bouche, la main reste sous l'œil.
- Banc de captures de la gorgée: page Vite temporaire qui monte `createCustomerNodes` sur un faux `GameView` (monde de `createWorld`, groupe `spawnGroup` passé à `seated`, `servedAt` posé), et cherche l'instant où `sipTime` vaut le temps voulu. Viser `headfront` plus 4 cm devant pour la vue de profil: centrée sur la tête, la main sort du cadre.
- Lint: une variable `let` relue après un `await` est jugée « toujours fausse » (`no-unnecessary-condition`, rétrécissement d'avant l'attente): la relire par une petite fonction.

## Pages de démonstration (vérifié le 2026-11-10)

- Construire une page de démonstration hors du serveur partagé: `npx vite build <dossier-de-la-page> --base ./ --emptyOutDir --outDir <scratchpad>/<sous-dossier>/site` depuis le paquet. Une config Vite posée dans le scratchpad ne trouve pas `vite` (ERR_MODULE_NOT_FOUND).
- Le scratchpad est partagé: un autre membre a réécrit mon `donnees.py` entre deux appels. Toujours un sous-dossier à soi, et ne jamais relancer un script du scratchpad sans le relire.
- `prettier --write` sur un fichier commun pas encore formaté (ex. `src/interface/index.ts`) réécrit les lignes des autres: n'y appliquer que des modifications à la main.
- la-petite-ligne-2: les tests des autres lots posent des objets et des joueurs vers (30, 30), (10, 20), (20, 16) de la gare d'essai: tout ajout bloquant sur cette carte (eau, mur) doit éviter ces cases (étang de pêche mis en 3..11 x 32..37). `tests/gabarits.test.ts` crée la prise `gardon`: ne pas prendre cet identifiant dans les données.
- Mini-jeu local validé par l'hôte: rejouer un journal compact des touches (lettre + nombre de pas) à pas fixe, avec la graine donnée par l'hôte; le hasard du robot pêcheur doit avoir sa propre graine pour ne pas décaler celui du combat.

## Grands lieux par tuiles (vérifié le 2026-11-10, Three.js 0.187)

- Effacer une partie d'un maillage fusionné sans le refaire: maillage principal à tableau de matériaux `[m]` et groupes d'index (tout sauf la partie), plus une copie transparente qui partage la géométrie et règle `setDrawRange` dans `onBeforeRender`/`onAfterRender` (et `onBeforeShadow`/`onAfterShadow`). Un maillage à tableau de matériaux sans groupe ne dessine rien: toujours au moins un groupe. Même méthode pour le sol lointain (groupes = tuiles non construites).
- Houppier instancié à effacer: matrice d'échelle nulle sur l'instance, copie `Mesh` transparente. Donner aux géométries unité un attribut `color` blanc et un matériau `vertexColors`: la copie prend alors un clone du matériau du sol (même programme que les autres fondus).
- `InstancedMesh.dispose()` libère les tampons d'instances (pas la géométrie partagée): l'appeler au déchargement d'une tuile.
- `renderer.info.memory.geometries` ne compte que ce qui a été dessiné au moins une fois: pour un contrôle de fuite, comparer deux états obtenus par le même chemin (l'hystérésis rend l'anneau dépendant du trajet), pas un départ frais et un retour.
- Page de démonstration qui importe un outil Node (`outils/plan-vers-lieu.ts`): config Vite à soi dans le dossier de la page (`resolve.alias` de `node:fs` et `node:url` vers un module vide, `define: { 'process.argv': '[]' }`), lancée par `pnpm exec vite --config <page>/vite.config.ts` depuis le paquet. Un `prettier --write` pendant une capture recharge la page (HMR) et casse `page.evaluate`.
- Boucle `for` d'un parcours en largeur sur un tableau qui grandit: `for (const i of queue)` suit la longueur (règle `prefer-for-of`).

## La Petite Ligne 2: budget du dehors et banc d'ensemble (vérifié le 2026-11-11)

- Banc `tests/rendu-encre/ensemble.spec.ts`: `LPL2_VUES=a,b` ne joue que ces vues (15 s par vue), `LPL2_PASSES=1` ouvre l'outil de mesure (F9) et relève appels et triangles par passe (`__lplMesure.passes()`: ombre du soleil, lampe, scène, contour). Toujours mesurer par passe avant de choisir un levier: au quai, sans un arbre, l'image coûte déjà 258 000 triangles (121 000 d'ombre, 136 000 de scène).
- La passe d'ombre du soleil couvre le disque vu plus 6 m: un maillage instancié qui touche ce disque est dessiné en entier. Ombres portées par des jumeaux allégés jamais dessinés (`userData[SHADOW_ONLY]`, même forme « instancié et coloré » donc aucun programme de plus), rangés par gros morceaux (16 m); maillages dessinés par petits morceaux (8 m).
- Une version allégée garde la silhouette si elle garde le NOMBRE de festons (leur angle dépend du compte dans `touffe`): on ne réduit que les pans et les rangs. États `far` et `shade` du manifeste, réglés par `[allege.*]` de `recoltables.toml`.
- L'icosaèdre de Three.js n'a pas de sommet au pôle: seules 2 faces sur 20 sont sous y = -0,5; retirer « le dessous » d'un caillou ne rapporte rien.
- Natures d'Aubrune absentes de `GROUND_LOOKS` (sous-bois, prairie, potager, place...): elles prennent l'herbe par défaut; les arbres semés ne poussent que sur `hors-jeu` et `pre`.
- Heredoc Python refusé dès qu'il est long ou suivi d'une autre commande: scripts de retouche par Write dans le scratchpad (paires ancien/nouveau avec `assert count == 1`), lancés par `python3 script.py .`.

## La Petite Ligne 2: photo du prologue et parcours à deux (vérifié le 2026-11-11)

- Parcours Playwright dans un arbre neuf: `pnpm --filter @duo/sdk-dev build` d'abord, sinon « le faux hôte s'est arrêté (code 1) » (pages de la coque absentes). Le `globalSetup` relance toute la suite Vitest (35 s) à chaque lancement: un test rapide cassé empêche tout parcours. Le faux hôte sert `dist` en direct: ne pas relancer `vite build` pendant qu'un parcours tourne.
- Captures en 1366 x 768 dans un parcours: `page.setViewportSize`, attendre 6 s (rendu logiciel), capturer, puis revenir à la petite taille pour marcher (`windowSize`).
- Apparence: `look === null` veut dire « jamais composé », pas « caché ». Caché ou révélé se lit par `lookRevealed` (fait `joueurs.apparence.j<n>`); `createWorld` révèle d'office si le lieu de départ n'a aucun `reveal_look` (lieux d'essai, démonstrations, bancs).
- Une silhouette d'une seule teinte: repeindre l'attribut `color` des géométries assemblées (corps, tête, ensemble), même matériau donc aucun programme de plus; la clé de géométrie partagée doit porter la teinte.
- Quêtes: la condition `talked` avec `node` n'est vue que si la réplique reste affichée plus d'un pas (dans un test: `wait` entre deux `talk_next`).
- Trace d'essai: `JSON.stringify` d'un tableau où l'on a poussé `player.talk` montre l'état final partout (même objet muté); copier le champ lu.
- Ajouter un effet aux données: schéma (`regles.ts`), `effets.ts`, `donnees/valider.ts` et `quetes/valider.ts` (deux `switch` exhaustifs).


## La Petite Ligne 2: règles de simulation (vérifié le 2026-11-11)

- Le carnet des collections (`progress.album.f`) est commun; prises par joueur aux index 5 et 6 du tuple. Une entrée de recette a la source `recipe` (inscrite par `dish_cooked` et `reward_given`), pas `item`.
- Un système qui réagit aux événements (`sim.events`) ne voit que ceux déjà émis pendant le pas: intentions de tous les systèmes, puis `step` des systèmes placés avant lui dans `SYSTEMS`. Pour tester un système seul: `{ ...contextOf(sim), events: sim.events }` puis `system.step?.(context)`.
- `findRoute` a deux surcharges: sans `shutDoors` il rend toujours un trajet (les tests s'en servent), avec il peut rendre `null` (seule une porte fermée y mène).
## La Petite Ligne 2: agenda et données (vérifié le 2026-11-11)

- Un état « du jour » se lit, ne s'écrit pas: condition `event_is` (`on`, `begun`, `today`, `tomorrow`). `begun` repose sur le fait moteur `agenda.<lieu>.<événement>` = jour du début, car les conditions d'un événement, évaluées sur l'état présent, changent dans la soirée (la première veillée vécue efface son propre événement).
- `remember` n'efface rien: `forget` (`regles/memoire.ts`); le réseau transmet les clés retirées de la mémoire (`drop` de `reseau/progression.ts`).
- L'interface ignore `outlook_ready` et ne lit pas `common.outlook` (état juste, rien d'affiché au 2026-11-11).
- Sonde dans un test long: script Python de remplacement sur le fichier de test, lancement filtré (`-t`), puis `git checkout` du fichier. Une commande qui enchaîne `mkdir` puis `cp` hors du scratchpad échoue en bloc: créer les dossiers à part.

## La Petite Ligne 2: parcours à deux et horloge du jeu (vérifié le 2026-11-11)

- En rendu logiciel à deux vues, une image lourde tombe toutes les 1,2 à 1,5 s et ne rattrape que 8 pas (`ceil(30 / 4)`): la simulation avance à 11 pas par seconde murale, soit 0,3 à 0,4 fois le temps réel, moins encore sous charge. Tout délai mural d'un parcours qui borne une durée de jeu (trajet de 10 s en 40 s, « attendre 2 s » la fin d'une poussée, « attendre 6 s » la première scène) casse dès que la machine est chargée. Écrire l'attente en pas (`w.tick >= t0 + n`, `travel.since`) ou sur l'état, avec une attente murale large, et vérifier la durée en temps de jeu.
- Signature d'un délai mural trop court: une valeur lue en plein mouvement qui correspond à un nombre entier de pas (écart de 0,378 m entre deux joueurs: 2 pas de poussée). Le rejouer dans Node pas à pas donne le compte.
- `data-statut="running"` arrive avant le premier dessin: après `duo.ready()`, le jeu charge encore les décors, bâtit le rendu puis l'interface (4 s chez l'hôte en rendu logiciel). Sans la sonde, attendre l'interface (`.lpl-ui .scene-line` visible), pas une durée; l'heure du HUD (`.hud-clock__time`) donne le temps de jeu sans sonde.
- Relevé jetable dans un parcours: fichier `tests/e2e/zz-*.spec.ts` qui écrit dans le scratchpad (`LPL2_SONDE`), lancé par `pnpm exec playwright test` (sans `vite build`), puis supprimé. `--repeat-each 3` joue trois fois de suite avec une seule préparation.


## La Petite Ligne 2: comptoirs, dialogues et parcours à deux (vérifié le 2026-11-11)

- Comptoir tenu: seule la réplique d'histoire passe avant la boutique (`counterDialogue` de `dialogues/histoire.ts`): dialogue attendu (`talked`) ou ouvert (fait d'un `onStart` lu avec `equals`) par une étape OUVERTE, `deliver` avec les objets en main, décision à deux en attente, secours d'un besoin à 0. Un dialogue factice de test n'est de l'histoire que relié à une suite factice; le chargement refuse un fait que rien n'écrit (ajouter un dialogue jamais joué qui l'écrit).
- Dans un parcours, Espace sur des choix affichés valide le choix au focus, et Espace dans la boutique achète: ne jamais appuyer « jusqu'à ce que » avec des pauses fixes. Aides: `tests/aides-e2e/conversation.ts` (`readTalk`, `pickChoice`, `readToEnd`, `actUntil`), qui n'appuient que sur une réplique entièrement affichée (`.dlg__next` visible).
- La touche d'action est ignorée 300 ms après la fermeture d'un écran (`actReleaseGuardMs`): un Espace enchaîné aussitôt est avalé; `actUntil` le rejoue si l'état prouve qu'il n'a rien fait.
- `talked` avec `node`: en lecture lente (parcours) l'étape passe, en lecture immédiate (test Node sans `wait`) non; un parcours qui « réentend » une réplique doit compter que l'histoire a avancé.
- Dans un arbre de travail isolé, les commandes avec heredoc ou trop composées sont refusées: scripts par Write dans le scratchpad, puis `python3 script.py .`.
- Marche des parcours (`walkBoth` de `tests/aides-e2e/prologue.ts`) sous charge (charge moyenne 5 à 6 sur 4 cœurs): un appui de 160 ms plus court qu'une image n'est jamais vu par le jeu, et les commandes de l'invité arrivent en retard (joueur relevé à près d'un mètre du but après « arrivé », hors de l'axe d'une porte). Règle: décider chaque petit pas sur une position arrêtée chez l'hôte (`settleAfterPulse`), et n'être « arrivé » qu'immobile. `passDoor` journalise où se tenait le joueur quand la porte ne passe pas.
- Le dossier des pièces d'échec de Playwright est vidé au lancement suivant: lire captures et `error-context.md` avant de relancer.

## La Petite Ligne 2: clavier du robot en rendu logiciel, portes et coins (vérifié le 2026-11-11)

- En rendu logiciel, la page ne traite son clavier qu'entre deux images (100 à 160 ms) et rattrape jusqu'à 8 pas d'un coup. Deux `keyboard.up` attendus l'un après l'autre tombent presque toujours dans deux images: le jeu joue une image entière avec la dernière touche seule (cap cardinal, jusqu'à 0,4 m). Relevé: 21 petits pas en diagonale sur 24 finissent tournés vers la dernière touche; envoyés ensemble (`Promise.all`, aide `changeKeys` de `tests/aides-e2e/prologue.ts`), 24 sur 24 gardent la diagonale.
- Sonde d'ordre des événements dans la page du jeu (jetable): écouteurs `keydown`/`keyup` en capture et un `requestAnimationFrame` qui notent `performance.now()`, le pas et le cap. Le rappel du jeu passe avant le nôtre: la marque d'image vient après son pas.
- Après une porte, le jeu pose le joueur à `arriveOffset` (0,6 m) du seuil: exactement au bord de la case de la porte pour un mur sud ou est (fournil: 71,50; 214,00). `Math.floor` le met sur la case de la porte, et un trajet tracé de là longe le seuil: `planPath(..., { leaveAvoided: true })` trace depuis la case libre voisine (le `walk` de `contenu.ts` le fait d'office). Ne jamais ajouter d'étape dans l'axe d'une porte: un joueur qui la dépasse (un petit pas de l'invité fait 0,5 à 0,9 m avec le retard) y revient dos à la pièce et ressort.
- Coins adoucis (0,35 m): pousser contre un pilier d'une case à plus de 0,2 m de son axe le contourne (escalier de la maison: de 214,35 à 214,70 on reste devant, à 214,75 on passe dans la pièce voisine). Se placer à 0,15 m près avant de « pousser contre ».
- Rejoué (`--repeat-each`), un parcours récrit son journal: `Journal` en garde une copie dans le dossier de pièces du passage (`test.info().outputPath`), à copier avant le lancement suivant (dossier vidé).
- Machine saturée du début à la fin d'une recette (88 % des 4 cœurs, `vmstat`), simulation à 30 pas par seconde en petites fenêtres: pas de dégradation au fil d'une invocation.
- Choix d'un dialogue: gardés 0,6 s (`choices--garde` puis `choices--pret`), Entrée seule pour une décision à deux. Dans un parcours: `waitChoicesReady` puis Entrée.

## La Petite Ligne 2: outils de plan et cohérence des intérieurs (vérifié le 2026-12-04)

- Les outils (`outils/*.ts`) tournent sous Node 22 sans compilation: imports relatifs avec `.ts`, rien de non effaçable. Les modules de `src/` importent sans extension: un outil ne peut importer de `src/` qu'un fichier qui n'importe que valibot (d'où `src/donnees/schemas/placement.ts`, autonome). Les tests Vitest, eux, importent les outils sans extension.
- Un champ ajouté à `InterieurSchema` (plan source) n'entre pas dans les fichiers fabriqués: `composer.ts` et `assembler.ts` recopient des clés nommées. `pnpm lieu <id> --verifier` reste à zéro diff (vérifié avec `fonctions` et `exceptions`).
- Renseigner un champ dans tous les intérieurs: `lirePlan`, modifier, `ecrirePlan` (mise en forme stable de `format.ts`), jamais une réécriture JSON à la main. Pour les fiches de `donnees/commun/meubles/`, insérer le texte avant l'accolade finale puis Prettier: `JSON.stringify` change des lignes sans rapport.
- Prettier ignore `**/donnees-src/` et `**/*.md` par le `.prettierignore` de la racine, mais un chemin passé à la main depuis le paquet les reformate quand même: ne jamais passer un README ni `donnees-src/` à `prettier --write`.
- Les modèles de décor sont décalés vers leur dos dans leur case (dessinés contre le mur): le plateau d'un comptoir n'est pas centré sur son emprise. La boîte englobante se lit dans le bloc JSON du GLB (accesseurs `min` et `max`), sans Three.js.
- L'encombrement d'un objet posé n'est pas un carré: une pendule fait 0,40 m de large pour 0,15 de profondeur. Le carré du plus grand côté a donné cinq faux positifs sur 49 objets posés; avec largeur et profondeur, zéro.
- Un point de rôle `siege` se pose sur la chaise même (la chaîne le déplace vers une case libre voisine et le dit dans « points déplacés »): ce n'est pas une faute.
- Avant de livrer un relevé d'incohérences, dessiner la pièce en ASCII (cloisons, emprises tournées, portes) et vérifier chaque diagnostic à la main: c'est ce qui a montré les faux positifs.
- Isolation en worktree: une commande Bash qui mêle git à autre chose, un heredoc contenant des accents graves, ou `--exclude-dir=.git` est refusée. Écrire le script avec Write dans le dossier temporaire puis le lancer; git en commande simple depuis la racine du worktree.

## La Petite Ligne 2: événements, courses, rayons (vérifié le 2026-12-04)

- Un événement ajouté à `GameEvent` passe `tsc` mais casse le lint: deux `switch` exhaustifs (`src/interface/index.ts`, `src/interface/cuisine/index.ts`) attendent chaque type, et la règle `switch-exhaustiveness-check` ne compte pas un `default`: dans un nouvel écran, écrire des `if` plutôt qu'un `switch` sur `event.type`.
- Un champ ajouté à un objet de l'état à moins de trois noms de profondeur (`places.*.vehicles.*.<champ>`) doit être rempli dans `fillEverything` de `tests/reseau-etat-partage.test.ts`.
- La draisine ne va au portail du tunnel qu'avec la grille de la Compagnie ouverte (`aubrune.verrou.v8`, acte 3); sans elle, elle s'arrête vers s = 294.
- Une ligne ajoutée à un tableau de `donnees/README.md` doit tenir dans la largeur des colonnes, sinon Prettier réaligne tout le tableau (70 lignes de diff pour une).

## La Petite Ligne 2: foule d'ambiance (vérifié le 2026-12-05)

- Un outil lancé par `node outils/*.ts` ne peut pas importer statiquement le code du jeu (imports sans extension): `installerCrochets()` de `outils/analyse/crochets.ts` puis `import()` dynamique (pas sous Vitest).
- `pnpm exec prettier --write src` reformate des README d'autres équipes: viser les fichiers touchés.
- Les captures de l'Atelier ne sont pas identiques d'un tirage à l'autre (feuillage au vent, poussières: environ 5 000 points sur 960x540): comparer deux tirages du même code avant de conclure à une différence.
- Les nœuds du graphe d'Hautefonte sont sur l'axe des rues: un couloir de foule doit déclarer sa chaussée (`roadway`) pour que les passants restent sur les trottoirs.
