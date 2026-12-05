# ADR 0025: Échap ferme d'abord le menu du jeu; manifeste à 64 actions rangées en groupes (pont 1.2)

| Champ | Valeur |
|---|---|
| Statut | proposée (en attente de relecture par le manager) |
| Date | 2026-12-05 |
| Rédacteur | architecte-technique |
| À relire par | dev-plateforme (principal, `game-host`), dev-gameplay-3d (La Petite Ligne), ux-ui-designer (écran des touches), qa-testeur |
| Jeu concerné d'abord | `games/la-petite-ligne-2` (manifeste à 32 actions, `src/interface/touches.ts`) |
| Liens | précise l'ADR 0005 (points 2, 3 et 6: Échap réservée à la pause, plafond de 32 actions, versions du pont) et l'ADR 0006 (compatibilité); ne touche ni au réseau (ADR 0007) ni aux données du duo (ADR 0009) |

## Contexte

### Faits vérifiés dans le code (2026-12-05, branche `claude/stoic-lamport-lueey2`)

1. **Échap dans Duo.** `apps/duo/src/main/game-host/game-host.ts`, écouteur `before-input-event` (lignes 150 à 175): pour `input.code === 'Escape'`, le principal appelle `event.preventDefault()` (la page du jeu ne reçoit pas la touche) puis, sur un appui sans répétition, `events.escape()`. Dans `apps/duo/src/main/platform.ts` (ligne 197), `escape` demande la pause commune par la liaison (`liaison.requestPause()`) si la partie est démarrée et pas déjà en pause. Seule exception: quand le carnet de séance est en saisie (`notebookTyping`, message du pont 1.1), le principal laisse passer Échap jusqu'au jeu.
2. **Échap dans le SDK.** `packages/sdk/src/input.ts` (lignes 96 à 102): écouteur `keydown` sur `window` en capture; si `hooks.escapeTaken()` (carnet en saisie, `connect.ts` ligne 186) ne prend pas la touche, `preventDefault()` et `pauseRequest`. Ce chemin ne sert que hors de Duo (faux hôte `sdk-dev`), puisque dans Duo la touche n'arrive pas (ADR 0005, précisions: « `pauseRequest` n'arrive jamais dans Duo »).
3. **Le jeu.** `games/la-petite-ligne-2/src/interface/touches.ts`: `isBack(code)` vaut vrai pour l'action `back` (Retour arrière, `Backspace`) ou pour `Escape`. La distribution des touches aux menus est dans `src/interface/index.ts` (fonction `onKey`, lignes 801 à 835): une chaîne d'écrans ouverts (éditeur, décoration, dialogue, boutique, atelier, commande, chantier, carnet), qui marque la touche « utilisée » par `preventDefault()`. Cuisine, coopérative, scène et quilles ont leurs propres écouteurs (retour anticipé ligne 808).
4. **Le manifeste.** `packages/protocol/src/manifest.ts` (lignes 80 à 88): `actions` de 1 à 32, identifiants uniques; chaque action est un `strictObject` (`id`, `label`, `keys` jusqu'à 4, `mouse?`, `rebindable?`); `Escape` interdite dans `keys`. Le manifeste de La Petite Ligne 2 a exactement 32 actions; plusieurs touches y servent déjà à deux actions de contextes différents (`KeyX`: ranger et tourner un meuble; `KeyA`, `KeyS`, `KeyD`: marcher et notes de musique; `KeyQ`: caméra et air de musique). Le schéma ne l'interdit pas.
5. **Versions.** `packages/protocol/src/version.ts`: pont `1.1`. Le principal lit la version du jeu dans `hello` et n'envoie les champs du pont 1.1 qu'à un jeu qui l'annonce (`withNotebook`, ligne 466). Un message du jeu hors schéma est journalisé et ignoré, pas fatal. Un SDK refuse un message de la plateforme qu'il ne connaît pas (unions strictes): la plateforme ne doit donc rien envoyer de nouveau à un jeu qui n'annonce pas la mineure.
6. **Catalogue.** `packages/paquet/src/catalogue.ts`: chaque entrée porte `manifeste.sdk`; `apps/duo/src/main/games/updater.ts` (ligne 250) n'offre pas une version que `bridgeCovers` refuse, et l'installeur et le catalogue local revalident le manifeste complet avec le schéma de l'application installée.
7. **Manifestes des jeux du dépôt**: `deux-tabliers` (13 actions, `sdk` 1.1), `la-petite-ligne` (29 actions, `sdk` 1.0), `la-petite-ligne-2` (32 actions, `sdk` 1.0), `_template` (4).

### Corrections au brief

- « Le jeu ne reçoit jamais Échap »: vrai hors carnet; quand le carnet de séance est en saisie, le principal laisse passer Échap (fait 1). Ce précédent est la base de la décision A.
- Le crochet `escapeTaken` est à la ligne 98 de `input.ts` (et non 97); il ne vaut que dans le faux hôte, Duo ne transmettant pas la touche.
- `isBack` reconnaît déjà `Escape`, mais dans Duo cette branche ne sert jamais. Dans le faux hôte, c'est l'inverse: l'écouteur du SDK fait `preventDefault()` sans arrêter la propagation et l'écouteur du jeu ne lit pas `defaultPrevented`, donc un appui ferme le menu **et** ouvre la pause (lu dans le code, pas essayé). Les deux comportements diffèrent de celui voulu.
- « L'écran de réaffectation des touches »: il n'existe pas encore dans l'application. `platform.ts` (ligne 1048) remet `bindings: {}` au jeu (« pas encore d'écran de réglages »); seul existe le texte de `docs/plateforme/ux/parcours.md` (section des réglages, ligne 598: « Une touche déjà prise propose l'échange »). Cette règle, appliquée telle quelle, signalerait comme conflits les touches partagées volontairement (fait 4).

### Ce qu'on cherche

- (A) Un menu ouvert dans le jeu se ferme avec Échap; Échap ouvre la pause seulement quand aucun menu n'est ouvert. La pause doit rester atteignable même si le jeu se fige ou se trompe. Les jeux déjà publiés gardent leur comportement.
- (B) Au moins 36 actions pour La Petite Ligne 2 (jeter, donner, déposer, retirer en plus des 32), et un écran des touches qui reste utilisable avec autant d'actions et des touches partagées entre contextes.

## Options pour A (Échap et menus)

| | A1. Le jeu déclare « menu ouvert » | A2. Le principal transmet Échap, le jeu répond | A3. Autre touche pour la pause |
|---|---|---|---|
| Principe | message `escapeClaim { active }` (comme `notebookTyping`); tant qu'il est vrai, le principal laisse passer Échap au jeu | sur Échap, le principal envoie `escape { seq }` par le pont; le SDK appelle le gestionnaire du jeu, qui répond `escapeResult { seq, consumed }`; pas consommé, ou pas de réponse à temps: pause | Échap au jeu toujours; pause sur Maj+Échap ou un bouton |
| Qui sait qu'un menu est ouvert | le jeu, qui doit tenir le principal à jour à chaque ouverture et fermeture | le jeu, interrogé au moment de l'appui | sans objet |
| Course | oui: un menu fermé par Échap puis un second appui rapide arrive avant le `active: false`; l'état peut rester vrai par oubli | non: une question, une réponse, numérotées | non |
| Jeu figé | l'état reste vrai: la pause ne s'ouvre plus, il faut un garde-fou | délai de réponse dépassé: pause | pause sur l'autre touche |
| Jeu qui répond toujours « consommé » (bogue) | idem | il faut un garde-fou (appui long) | sans objet |
| Effet sur la règle F05 (« Échap réservée à la pause dans tous les jeux ») | assouplie | assouplie | cassée: nouvelle habitude pour les deux joueurs, textes à changer partout |
| Coût | un message, un booléen dans le principal, un minuteur de garde | deux messages, un délai, un appui long | règle UX, tous les textes, tous les jeux |

## Options pour B (nombre d'actions)

| | B1. Plafond relevé, sans plus | B2. Plafond à 64 et groupes d'actions | B3. Verbes contextuels |
|---|---|---|---|
| Principe | `maxLength(32)` passe à 64 | idem, plus un champ facultatif `group` par action | jeter, donner, déposer, retirer passent par un menu ouvert par `act`, ou une seule action « objet » dont le sens dépend de la cible |
| Plateforme | une ligne, une mineure | une ligne, un champ, une règle de conflit, une mineure | rien |
| Écran des touches | liste de 36 à 64 lignes sans repères; les touches partagées (fait 4) apparaissent comme conflits | sections par groupe; conflit cherché dans le groupe et contre les actions sans groupe | inchangé |
| Jeu | 4 actions ajoutées | 4 actions ajoutées, groupes nommés | conception de l'interaction (game-designer, ux-ui-designer), pas une décision technique |
| Limite | la question revient avec le prochain système | 64 suffit pour un jeu de vie à deux; au-delà, la liste n'est plus réglable par une personne | ne lève pas le plafond pour la suite |

Pourquoi 64 et pas plus: la liste des touches doit rester parcourable au clavier (au plus 8 groupes d'environ 8 actions); 64 actions de 40 caractères et 4 touches tiennent en quelques kilo-octets de réglages; le doublement laisse au jeu le plus riche de Duo deux fois sa taille actuelle. Pourquoi pas moins (48): le jeu en demande déjà 36 et en ajoute un système à chaque tour; un second relèvement coûterait une nouvelle mineure.

## Décision recommandée

### A: option A2, avec deux garde-fous

1. **Pont 1.2**, deux messages facultatifs (ajout de mineure, ADR 0005 point 6):
   - plateforme vers jeu: `{ type: 'escape', seq }` (`seq` entier croissant);
   - jeu vers plateforme: `{ type: 'escapeResult', seq, consumed: boolean }`.
2. **Principal** (`game-host.ts`): sur Échap `keyDown` sans répétition, hors saisie du carnet (comportement 1.1 inchangé):
   - jeu qui annonce une mineure inférieure à 2 dans `hello`, ou partie pas en cours (`running` faux, déjà en pause, chargement): comme aujourd'hui, pause immédiate;
   - sinon, envoi de `escape`, minuteur de **250 ms**; `escapeResult` avec le même `seq` et `consumed: true`: rien; `consumed: false`, ou délai dépassé: `events.escape()` (pause). Une réponse arrivée après le délai est ignorée.
   - **Appui long**: Échap tenue **800 ms** (du `keyDown` au `keyUp`, répétitions ignorées) ouvre la pause quoi que réponde le jeu. Garde-fou contre un gestionnaire qui répondrait toujours « consommé ».
   - Le principal continue de faire `preventDefault()`: la page ne reçoit toujours pas la touche par le DOM, un seul chemin (le message).
3. **SDK**: `duo.input.onEscape(handler: () => boolean): () => void` (un seul gestionnaire, le dernier posé gagne; la fonction rendue le retire). Sur `escape`, le SDK appelle le gestionnaire hors de la boucle de simulation et répond aussitôt. Pas de gestionnaire, ou une exception: `consumed: false` (l'exception part au journal). Le faux hôte (`input.ts`) suit la même règle: gestionnaire d'abord, `pauseRequest` seulement s'il rend faux, et `stopPropagation()` pour qu'Échap n'atteigne plus les écouteurs du jeu par le DOM.
4. **Invité**: aucun effet réseau. Les menus sont locaux à chaque machine; chacun interroge son propre jeu, et la pause, quand elle vient, reste la pause commune de la liaison (ADR 0007), comme aujourd'hui. Un joueur dans un menu n'empêche pas l'autre de mettre en pause.
5. **Délai de 250 ms**: un jeu qui tourne répond en moins d'une image (le port est local); le délai ne coûte que dans le cas du jeu figé, où le chien de garde (8 s) ramène de toute façon au salon. À mesurer sur le PC (voir « À vérifier »).
6. **Règle F05 reformulée** (cahier de la plateforme, `parcours.md`): « Échap ferme le menu ouvert du jeu; sans menu ouvert, ou tenue un instant, elle ouvre la pause. » `Escape` reste interdite dans les `keys` du manifeste: elle n'est jamais une action réaffectable.

### B: option B2

1. `actions`: de 1 à **64**. Champ facultatif `group` par action: identifiant court (même motif que les identifiants d'action), au plus **8** groupes distincts, libellé du groupe dans un tableau `actionGroups: [{ id, label }]` facultatif du manifeste.
2. **Règle croisée dans `parseManifest`**: un manifeste qui a plus de 32 actions, un `group` ou `actionGroups` doit exiger le pont `1.2` au moins (`sdk`). Ainsi une application 1.1 ne le voit jamais: l'updater le filtre par `manifeste.sdk` avant téléchargement (fait 6), au lieu de l'installer puis de le rejeter pour « manifeste invalide ».
3. **Écran des touches** (à construire, il n'existe pas): sections dans l'ordre de `actionGroups`, puis « Général » pour les actions sans groupe. Une touche est en conflit si elle est déjà prise dans le même groupe ou par une action sans groupe (les actions générales, comme marcher, valent partout). Deux actions de groupes différents peuvent partager une touche: c'est le cas voulu de la musique et de la marche. La règle de `parcours.md` (« propose l'échange ») s'applique dans ce périmètre.
4. B3 n'est pas exclue: si le game-designer et l'ux-ui-designer préfèrent un menu de verbes pour jeter, donner, déposer et retirer, il se fait sans la plateforme. B2 se justifie de toute façon par les touches déjà partagées, que l'écran des touches doit savoir présenter.

## Conséquences

- Pont 1.2: `BRIDGE_VERSION` passe à `1.2` dans `packages/protocol`; un jeu 1.0 ou 1.1 continue de tourner sans changement (pause immédiate, 32 actions au plus). Un jeu construit avec le SDK 1.2 dans une application 1.1: il n'est pas offert s'il dépasse 32 actions ou utilise des groupes (règle croisée); sinon il tourne, ne reçoit jamais `escape`, et ses menus se ferment par Retour arrière comme aujourd'hui.
- Les jeux doivent fournir un gestionnaire qui rend `false` quand aucun menu n'est ouvert; sinon l'appui long reste le seul accès à la pause. C'est un point du contrat, couvert par un test de chaque jeu.
- La branche `Escape` de `isBack` devient inutile une fois le gestionnaire branché: le jeu passe par le gestionnaire, qui réutilise la chaîne de `onKey`. Les écrans à écouteur propre (cuisine, coopérative, scène, quilles) doivent répondre aussi.
- La pause arrive un aller-retour de port plus tard qu'aujourd'hui (moins d'une image attendue); dans le pire cas (jeu figé), 250 ms.
- `parcours.md` et le cahier de la plateforme (F05) changent de texte; l'aide en jeu aussi (« Échap: pause »).
- Le faux hôte cesse d'ouvrir la pause par-dessus un menu qui se ferme.

### À vérifier

- Délai de réponse réel du gestionnaire sur le PC de référence pendant une compilation de shaders (le seuil de 250 ms doit couvrir les à-coups ordinaires sans faire attendre la pause).
- Que `before-input-event` livre bien `keyUp` d'Échap au principal en plein écran sous Windows et macOS (nécessaire à l'appui long).
- Que le verrouillage du pointeur, quitté par Échap au niveau de Chromium, ne déclenche pas deux pauses (`onPointerEscape` existe déjà côté SDK).

## Plan de mise en oeuvre

| Lot | Contenu | Fichiers | Rang conseillé |
|---|---|---|---|
| 1. Protocole | messages `escape` et `escapeResult`; `BRIDGE_VERSION` 1.2; manifeste à 64, `group`, `actionGroups`, règle croisée avec `sdk` | `packages/protocol/src/bridge.ts`, `manifest.ts`, `version.ts` et leurs tests | junior (Sonnet), relu par l'architecte |
| 2. Principal | transmission conditionnée à `hello` 1.2, minuteur de 250 ms, appui long de 800 ms, réponses tardives ignorées, nettoyage des minuteurs à `destroy` | `apps/duo/src/main/game-host/game-host.ts` | senior (Opus): concurrence, minuteurs, sécurité de la pause |
| 3. SDK et faux hôte | `duo.input.onEscape`, réponse immédiate, exception rattrapée; même règle dans `input.ts` (faux hôte) avec `stopPropagation`; documentation de l'API | `packages/sdk/src/input.ts`, `connect.ts`, `api.ts`, `packages/sdk-dev/src/coeur/plateforme.ts` | junior (Sonnet) |
| 4. Jeu | gestionnaire branché sur la chaîne de `onKey` et les écrans à écouteur propre; `isBack` sans la branche `Escape`; 4 actions ajoutées et groupes nommés; `sdk` du manifeste à 1.2 | `games/la-petite-ligne-2/src/interface/`, `duo-game.json` | junior (Sonnet), après les lots 1 et 3 |
| 5. Textes | F05 reformulée, règle de conflit par groupe dans l'écran des touches, aide en jeu | `docs/plateforme/ux/parcours.md`, cahier de la plateforme | stagiaire (Haiku) sur un texte fourni par l'ux-ui-designer |
| 6. Écran des touches | hors de cette ADR: à planifier quand les réglages en partie seront construits, avec les groupes ci-dessus | `apps/duo/src/renderer/` | junior, plus tard |

Ordre: 1, puis 2 et 3 en parallèle (fichiers disjoints), puis 4 et 5. Lot 4 ne part pas avant que le manager ait accepté l'ADR.

## Tests à écrire

- **Protocole (Vitest)**: un manifeste à 64 actions passe, à 65 échoue; 33 actions avec `sdk` 1.1 échoue (règle croisée), avec 1.2 passe; `group` inconnu de `actionGroups`, plus de 8 groupes, groupe en double: refusés; `escape` et `escapeResult` valides et invalides (`seq` négatif, champ en trop).
- **Principal (Vitest, faux `webContents` et faux minuteurs)**: jeu 1.1: Échap ouvre la pause sans message; jeu 1.2 qui répond `consumed: true`: pas de pause; `false`: pause; pas de réponse en 250 ms: pause; réponse après le délai: ignorée (une seule pause); appui tenu 800 ms avec réponse `true`: pause; répétitions automatiques ignorées; carnet en saisie: Échap passe au jeu comme en 1.1; partie en pause: Échap suit le chemin actuel.
- **SDK (Vitest, sans DOM)**: `escape` sans gestionnaire répond `false`; gestionnaire qui lève une exception répond `false`; le retrait du gestionnaire fonctionne; le dernier posé gagne.
- **Faux hôte (Vitest ou Playwright court)**: menu ouvert puis Échap: le menu se ferme, pas de `pauseRequest`; sans menu: `pauseRequest`.
- **Jeu (Vitest)**: pour chaque écran de la chaîne de `onKey` et chaque écran à écouteur propre, ouvert: le gestionnaire rend `true` et l'écran se ferme; aucun écran ouvert: `false`. Le manifeste livré passe `parseManifest`.
- **Parcours à deux (Playwright, une fois en fin de cycle)**: l'hôte ouvre un menu, appuie sur Échap: le menu se ferme, aucune des deux machines n'est en pause; second appui: pause commune chez les deux.
