# ADR 0025: Échap ouvre le menu du jeu; manifeste à 64 actions rangées en groupes (pont 1.2)

| Champ | Valeur |
|---|---|
| Statut | proposée (en attente de relecture par le manager) |
| Date | 2026-12-05, révisée le même jour après la décision du client (question 59 du suivi) |
| Rédacteur | architecte-technique |
| À relire par | dev-plateforme (principal, `game-host`, interface), dev-gameplay-3d (La Petite Ligne), ux-ui-designer (menu du jeu, réglages en partie, écran des touches), qa-testeur |
| Jeu concerné d'abord | `games/la-petite-ligne-2` (manifeste à 32 actions, `src/interface/touches.ts`) |
| Liens | précise l'ADR 0005 (points 2, 3 et 6: Échap réservée à la pause, plafond de 32 actions, versions du pont) et l'ADR 0006 (compatibilité); ne touche ni au réseau (ADR 0007) ni aux données du duo (ADR 0009) |

## Révision du 2026-12-05 (question 59)

La première version recommandait l'option A2: Échap reste à Duo, le jeu peut seulement « consommer » l'appui pour fermer un menu, sinon la pause de Duo s'ouvre. Le client a tranché autrement, je cite: « echap ouvre le menu en jeu et le menu en jeu propose un bouton pause/quitter/etc.. pour duo ». Lecture retenue par le manager: **Échap appartient au jeu**. Si un écran du jeu est ouvert, Échap le ferme; sinon elle ouvre le **menu du jeu**, un écran du jeu, à son style, local à chaque machine, qui propose au moins Reprendre, Pause (la pause commune de Duo), Réglages et touches, Quitter la partie. La partie A est réécrite en conséquence; la partie B est inchangée, sauf l'ajout de ce que le menu change pour l'écran des touches (B, point 5). L'ancienne A2 passe aux options écartées.

## Contexte

### Faits vérifiés dans le code (2026-12-05, branche `claude/stoic-lamport-lueey2`)

1. **Échap dans Duo.** `apps/duo/src/main/game-host/game-host.ts`, écouteur `before-input-event` (lignes 150 à 175): pour `input.code === 'Escape'` (lignes 167 à 170), le principal appelle `event.preventDefault()` sur l'appui comme sur le relâchement (la page du jeu ne reçoit pas la touche) puis, sur un appui sans répétition, `events.escape()`. Dans `apps/duo/src/main/platform.ts` (lignes 197 à 199), `escape` demande la pause commune par la liaison (`liaison.requestPause()`) si la partie est démarrée et pas déjà en pause. Seule exception: quand le carnet de séance est en saisie (`notebookTyping`, message du pont 1.1), le principal laisse passer Échap jusqu'au jeu (ligne 168).
2. **Échap dans le SDK.** `packages/sdk/src/input.ts` (lignes 96 à 102): écouteur `keydown` sur `window` en capture; si `hooks.escapeTaken()` (carnet en saisie, `connect.ts` ligne 186) ne prend pas la touche, `preventDefault()` et `pauseRequest` (`connect.ts` lignes 183 à 185). Ce chemin ne sert que hors de Duo (faux hôte `sdk-dev`), puisque dans Duo la touche n'arrive pas.
3. **Le jeu.** `games/la-petite-ligne-2/src/interface/touches.ts` (lignes 17 à 22): `isBack(code)` vaut vrai pour l'action `back` (Retour arrière) ou pour `Escape`. La distribution des touches aux écrans est dans `src/interface/index.ts` (fonction `onKey`, lignes 801 à 835, branchée ligne 836): fin de chapitre d'abord, puis une chaîne d'écrans ouverts (éditeur, décoration, dialogue, boutique, atelier, commande, chantier, carnet), qui marque la touche « utilisée » par `preventDefault()`. Cuisine, coopérative, scène et quilles ont leurs propres écouteurs (retours anticipés lignes 808 et 810).
4. **Le manifeste.** `packages/protocol/src/manifest.ts` (lignes 80 à 88): `actions` de 1 à 32, identifiants uniques; chaque action est un `strictObject` (`id`, `label`, `keys` jusqu'à 4, `mouse?`, `rebindable?`); `Escape` interdite dans `keys`. Le manifeste de La Petite Ligne 2 a exactement 32 actions; plusieurs touches y servent déjà à deux actions de contextes différents (`KeyX`: ranger et tourner un meuble; `KeyA`, `KeyS`, `KeyD`: marcher et notes de musique; `KeyQ`: caméra et air de musique). Le schéma ne l'interdit pas.
5. **Versions.** `packages/protocol/src/version.ts` (ligne 4): pont `1.1`. Le principal accepte tout jeu de même majeure (`apps/duo/src/main/game-host/bridge.ts`, lignes 45 à 49) et n'envoie les champs du pont 1.1 qu'à un jeu qui l'annonce dans `hello` (`withNotebook`, `game-host.ts` lignes 466 à 475). Un message du jeu hors schéma est journalisé (`bridge-invalid-message`) et ignoré, pas fatal (`game-host.ts` lignes 283 à 298). Le SDK accepte une plateforme de même majeure (`connect.ts` lignes 108 à 113), mais refuse un message de la plateforme qu'il ne connaît pas (unions strictes): la plateforme ne doit rien envoyer de nouveau à un jeu qui n'annonce pas la mineure. `init` porte la version de la plateforme (`bridge.ts` du protocole, ligne 87), ce qui permet au SDK de savoir ce que la plateforme offre.
6. **Catalogue.** `packages/paquet/src/catalogue.ts`: chaque entrée porte `manifeste.sdk`; `apps/duo/src/main/games/updater.ts` (ligne 250) n'offre pas une version que `bridgeCovers` refuse, et le catalogue local la marque incompatible (`apps/duo/src/main/games/catalog.ts`, ligne 143).
7. **Manifestes des jeux du dépôt**: `deux-tabliers` (13 actions, `sdk` 1.1), `la-petite-ligne` (29 actions, `sdk` 1.0), `la-petite-ligne-2` (32 actions, `sdk` 1.0), `_template` (4).
8. **L'écran de pause de Duo aujourd'hui** (`apps/duo/src/renderer/screens/match.tsx`, `PauseOverlay`, lignes 97 à 240). Il propose exactement:
   - un titre et la raison de la pause (par toi, par l'autre, par les deux, « est de retour »; lignes 129 à 138);
   - **Reprendre** (lignes 162 à 173): vote de reprise, la partie repart quand les deux l'ont choisi, avec un compte à rebours (lignes 156 à 159);
   - **Commandes** (lignes 174 à 183, panneau lignes 210 à 226): liste en lecture seule des actions du manifeste (`ActionList`);
   - **Retour au salon** (lignes 184 à 193): confirmation (`StopDialog`, lignes 64 à 95) qui affiche le texte d'aide des sauvegardes du jeu (`saves.help`, ligne 73), puis `match:stop`;
   - l'état de chaque joueur (« En pause », « Veut reprendre »; lignes 196 à 206) et une aide (ligne 207);
   - Échap dans cet écran: retour du panneau Commandes au menu, sinon reprendre (ou annuler la reprise pendant le compte à rebours) (lignes 113 à 127).
   Il ne propose **ni carnet de séance ni sauvegarde**: le carnet s'ouvre par Ctrl+N dans le jeu (`packages/sdk/src/api.ts`, lignes 363 à 368) et la sauvegarde est automatique (moments `auto` et `exit`). Rien n'est donc à reprendre de ces deux côtés dans le menu du jeu; le menu peut en revanche offrir une entrée « Noter dans le carnet » (voir A, point 3).
9. **Quitter la partie.** `match:stop` (`platform.ts`, lignes 409 à 412) arrête la partie **pour les deux** (`liaison.stopMatch`), avec sauvegarde de sortie chez l'hôte; les deux machines reviennent au salon.
10. **Pause demandée par le jeu.** Le message `pauseRequest` existe depuis le pont 1.0 (`packages/protocol/src/bridge.ts`, lignes 197 et 198, commentaire « n'arrive jamais dans Duo ») et le principal le traite déjà comme Échap (`game-host.ts` lignes 331 à 333): pause commune si la partie tourne. Le SDK l'envoie aussi quand le pointeur verrouillé est perdu sans que le jeu l'ait demandé (`input.ts` ligne 173, `connect.ts` lignes 188 à 190); `deux-tabliers` verrouille le pointeur (`src/entrees/regard.ts`, ligne 65).
11. **Réglages de Duo.** L'onglet Réglages de l'accueil ne contient que le plein écran (`apps/duo/src/renderer/screens/home.tsx`, lignes 272 à 301). Il n'existe aucun réglage en partie; le jeu reçoit `bindings: {}` (`platform.ts`, ligne 1048).
12. **Plein écran.** Duo met la fenêtre en plein écran (`BrowserWindow.setFullScreen`, `apps/duo/src/main/window.ts` lignes 106 et 139 à 141), pas un élément de page par l'API Fullscreen du DOM: Échap ne quitte pas ce plein écran. F11 le bascule hors macOS (`game-host.ts` lignes 171 à 173).
13. **Indice de début de partie.** « Échap : pause » (`apps/duo/src/renderer/textes.ts` ligne 316), affiché par `Hint` (`match.tsx` lignes 53 à 62).

### Corrections au brief (première version)

- « Le jeu ne reçoit jamais Échap »: vrai hors carnet; quand le carnet de séance est en saisie, le principal laisse passer Échap (fait 1).
- `isBack` reconnaît déjà `Escape`, mais dans Duo cette branche ne sert jamais. Dans le faux hôte, c'est l'inverse: l'écouteur du SDK fait `preventDefault()` sans arrêter la propagation et l'écouteur du jeu ne lit pas `defaultPrevented`, donc un appui ferme le menu **et** ouvre la pause. Ce défaut est maintenant décrit par `games/la-petite-ligne-2/tests/echap-faux-hote.test.ts` (test en échec attendu, `it.fails`, lignes 18 à 55).
- « L'écran de réaffectation des touches »: il n'existe pas encore (fait 11); seul existe le texte de `docs/plateforme/ux/parcours.md` (section des réglages: « Une touche déjà prise propose l'échange »). Cette règle, appliquée telle quelle, signalerait comme conflits les touches partagées volontairement (fait 4).

### Ce qu'on cherche

- (A) Échap appartient au jeu: elle ferme l'écran ouvert, sinon elle ouvre le menu du jeu. Ce menu donne accès à la pause commune, aux réglages et à la sortie de partie, fournis par Duo. La plateforme reprend toujours la main si le jeu se fige ou se trompe. Les jeux qui ne prennent pas Échap gardent la pause immédiate.
- (B) Au moins 36 actions pour La Petite Ligne 2 (jeter, donner, déposer, retirer en plus des 32), et un écran des touches qui reste utilisable avec autant d'actions et des touches partagées entre contextes.

## Options pour A

### A.1 Comment Échap arrive au jeu

| | C1. Le principal laisse passer la touche (comme le carnet) | C2. Le principal garde la touche et l'envoie par le pont, le jeu accuse réception |
|---|---|---|
| Principe | le jeu qui a pris Échap la reçoit par le DOM; le principal n'appelle plus `preventDefault()` pour lui | le principal fait toujours `preventDefault()` et envoie `escape { seq }`; le SDK appelle le gestionnaire du jeu puis répond `escapeAck { seq, handled }` |
| Jeu figé | le principal n'en sait rien: seul le chien de garde (8 s, `watchdog.ts` ligne 8) ou l'appui long aident | pas d'accusé en 1 s: pause commune, la main revient au joueur |
| Gestionnaire qui lève une exception | invisible pour le principal | `handled: false`: pause commune tout de suite |
| Chemins dans le jeu | deux: DOM dans Duo, écouteur du SDK dans le faux hôte, avec le défaut connu (fait 3) | un seul: le gestionnaire, appelé par le message dans Duo et par l'écouteur du SDK dans le faux hôte |
| Coût | le plus faible | deux messages, un minuteur |

### A.2 Comment le jeu annonce qu'il prend Échap

| | D1. Champ du manifeste (`escape: "game"`) | D2. Message au démarrage, envoyé par le SDK quand le jeu pose son gestionnaire |
|---|---|---|
| Connu | dès le salon | après `hello`, avant `ready` |
| Risque | manifeste qui l'annonce et code qui n'a pas de gestionnaire: Échap ne fait plus rien (hors garde-fous) | aucun: pas de gestionnaire, pas d'annonce, donc pause immédiate |
| Compatibilité | champ inconnu d'un manifeste strict: exige la règle croisée `sdk` 1.2 (B, point 2) | message inconnu d'une plateforme 1.1: le SDK ne l'envoie pas si `init.bridge` est inférieur à 1.2 (fait 5) |

### A.3 Garde-fous (la plateforme reprend la main)

| | G1. Délai d'accusé | G2. Échap tenue | G3. Combinaison dédiée (Maj+Échap) | G4. Chien de garde seul |
|---|---|---|---|---|
| Couvre | jeu figé, exception | jeu figé, gestionnaire qui accuse sans rien ouvrir, menu du jeu cassé | tout | jeu figé seulement, au bout de 8 s, et ramène au salon |
| Découvrable | sans objet (automatique) | oui, si l'aide le dit (indice et menu) | mal: une combinaison de plus à apprendre | sans objet |
| Faux positif | à-coup de plus d'1 s sur le PC (compilation de shaders): pause commune inutile chez les deux | aucun si la durée dépasse nettement un appui | aucun | aucun |
| Coût | un minuteur par appui | un minuteur, `keyUp` à lire, annulation sur perte de focus | une branche | rien |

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

### A: Échap au jeu (C2, D2), garde-fous G1 et G2

#### A, point 1. Le contrat (pont 1.2)

Messages ajoutés au protocole (ajout de mineure, ADR 0005 point 6), tous `strictObject`:

| Sens | Message | Rôle |
|---|---|---|
| jeu vers plateforme | `{ type: 'escapeOwner', owned: boolean }` | le jeu prend Échap (envoyé une fois au démarrage, `false` si le gestionnaire est retiré) |
| plateforme vers jeu | `{ type: 'escape', seq }` | Échap pressée (`seq` entier croissant, par partie) |
| jeu vers plateforme | `{ type: 'escapeAck', seq, handled: boolean }` | le gestionnaire a tourné (`handled: false` s'il a levé une exception) |
| jeu vers plateforme | `{ type: 'menuRequest', panel: 'settings' \| 'leave' }` | ouvrir les réglages en partie de Duo, ou la confirmation « Quitter la partie » |
| jeu vers plateforme | `pauseRequest` (existe depuis 1.0, fait 10) | pause commune; seul son commentaire change |

API du SDK (`packages/sdk/src/api.ts`), dans le contexte remis au jeu:

```ts
interface Input<TAction> {
  /** Pont 1.2: le jeu prend Échap. Rendu: retrait (Échap revient à la pause immédiate). */
  onEscape(handler: () => void): Unsubscribe;
}
interface PlatformMenu {
  /** Vrai si la plateforme offre le pont 1.2 (lu dans `init.bridge`). */
  readonly available: boolean;
  /** Pause commune des deux machines (bouton Pause du menu du jeu). */
  requestPause(): void;
  /** Réglages en partie de Duo (local, ne fige pas la partie). */
  openSettings(): void;
  /** Confirmation de Duo, puis fin de la partie pour les deux et retour au salon. */
  leave(): void;
}
// DuoContextBase: readonly platform: PlatformMenu;
```

Règles:
- **Annonce (D2)**: `onEscape` envoie `escapeOwner { owned: true }` seulement si `init.bridge` vaut 1.2 ou plus; sinon il ne fait rien et `platform.available` vaut faux. Un seul gestionnaire, le dernier posé gagne.
- **Jeu qui n'annonce pas** (tous les jeux publiés, ou un jeu récent dans un Duo 1.1): comportement actuel, pause immédiate. La plateforme n'envoie `escape` qu'à un jeu qui a annoncé 1.2 dans `hello` **et** envoyé `escapeOwner { owned: true }`.
- **Gestionnaire**: appelé hors de la boucle de simulation, synchrone. Il ferme l'écran du dessus s'il y en a un; sinon il ouvre le menu du jeu; si le menu du jeu est l'écran du dessus, il le ferme (retour au jeu). Un écran qui ne se ferme pas (fin de chapitre) laisse le menu du jeu s'ouvrir par-dessus. Le SDK accuse réception juste après le retour du gestionnaire.
- **Boutons du menu du jeu**, au minimum: Reprendre (ferme le menu), Pause (`platform.requestPause()`), Réglages et touches (`platform.openSettings()`), Quitter la partie (`platform.leave()`). Facultatif: « Noter dans le carnet » quand `notebook.available` et `notebook.enabled` (le carnet existe déjà, fait 8). Le jeu n'affiche pas sa propre confirmation de sortie: Duo la donne, avec le texte des sauvegardes (`saves.help`), pour que tous les jeux disent la même chose.
- **Côté principal**, sur Échap `keyDown` sans répétition, hors saisie du carnet (inchangé, fait 1), partie démarrée et pas en pause, jeu qui a pris Échap: `preventDefault()` (comme aujourd'hui), envoi de `escape`, armement des garde-fous (point 2). Partie en pause, en chargement, ou jeu qui n'a pas pris Échap: chemin actuel (`events.escape()`).
- **`menuRequest`** n'est honoré que partie démarrée; `leave` pendant une coupure suit le chemin actuel (`disconnect-stop`, `platform.ts` ligne 411).
- **Interdits inchangés**: `Escape` reste interdite dans les `keys` du manifeste; elle n'est jamais une action réaffectable.

#### A, point 2. Sécurité contre un jeu figé ou bogué

Recommandation: **G1 et G2 ensemble**, G4 restant en dernier recours.

- **G1, délai d'accusé: 1 000 ms.** Pas d'`escapeAck` avec le bon `seq` dans ce délai: pause commune. `handled: false`: pause commune tout de suite. Un accusé tardif est ignoré. Pourquoi 1 s et non 250 ms comme dans la première version: une fausse alerte fige maintenant la partie **des deux joueurs**, alors qu'avant le repli était de toute façon la pause; une compilation de shaders sur le PC de référence peut tenir le fil plusieurs centaines de millisecondes. Un jeu vraiment figé fait attendre 1 s de plus, ce qui reste court.
- **G2, Échap tenue 1 000 ms** (du `keyDown` au `keyUp`, répétitions ignorées): pause commune, quoi qu'ait répondu le jeu. Couvre le gestionnaire qui accuse réception sans rien ouvrir et le menu du jeu cassé. Le minuteur est annulé par `keyUp` et par la perte de focus de la vue du jeu (Alt+Tab pendant l'appui: le `keyUp` n'arrive jamais). Le menu du jeu s'est ouvert au premier instant de l'appui; la pause s'affiche par-dessus.
- **G3 écartée**: une combinaison de plus à apprendre, que personne ne trouve le jour où le jeu se fige. **G4** existe déjà et ramène au salon après 8 s de silence: il ne remplace pas G1.
- Les deux garde-fous aboutissent au même `requestPause()`, qui ne fait rien si la partie est déjà en pause (`platform.ts` ligne 198): pas de double pause.
- La pause de Duo est un écran de la **vue plateforme**, distincte de la vue du jeu et posée au-dessus (`match.tsx` ligne 3): elle s'affiche et répond même quand la page du jeu est figée.
- L'indice de début de partie devient, pour un jeu qui a pris Échap: « Échap : menu · Échap tenue : pause » (texte final par l'ux-ui-designer); le menu du jeu rappelle aussi l'appui long en petit.
- **Plein écran**: aucun effet. Le plein écran de Duo est celui de la fenêtre (fait 12), qu'Échap ne quitte pas; le principal continue d'intercepter la touche. F11 reste à la plateforme. Un jeu n'utilise pas l'API Fullscreen du DOM (aucun appel dans le dépôt); la règle s'écrit dans le contrat.
- **Pointeur verrouillé**: Chromium rend le pointeur sur Échap sans que la page puisse l'empêcher, et le SDK traduit aujourd'hui cette perte en `pauseRequest` (fait 10). Pour un jeu qui a pris Échap, cette perte devient un appel du **même gestionnaire** (ouvrir le menu), pas une pause; et le SDK fusionne la perte du pointeur et le message `escape` reçus à moins de 300 ms d'écart en un seul appel. Ainsi un appui ouvre le menu une fois, que `before-input-event` voie la touche ou non. Pour un jeu qui ne l'a pas prise: inchangé.

#### A, point 3. Ce que voit l'autre joueur

| Ce que fait le joueur A | Chez A | Chez B | La partie |
|---|---|---|---|
| ouvre le menu du jeu | le menu du jeu | rien de la plateforme; le jeu peut montrer un repère sur le personnage de A (« dans le menu »), par son propre canal réseau, si le cahier du jeu le demande | continue; le personnage de A ne reçoit plus d'entrées (le jeu neutralise ses actions pendant le menu) |
| Réglages et touches | panneau local de Duo par-dessus le jeu | rien | continue |
| Pause | pause de Duo, « Tu as mis la partie en pause » | pause de Duo, « Pause demandée par A » (comme aujourd'hui, `match.tsx` lignes 129 à 138) | figée pour les deux, reprise par vote |
| Quitter la partie, puis confirme | confirmation locale de Duo, puis salon | la partie s'arrête et B revient au salon, comme aujourd'hui avec « Retour au salon » (fait 9) | arrêtée, sauvegarde de sortie chez l'hôte |
| Quitter la partie, puis annule | retour au menu du jeu | rien | continue |

Le menu du jeu ne fige jamais la partie: un jeu dont le cahier exige qu'elle s'arrête quand on ouvre le menu (jeu d'action en temps limité) le dit dans sa section technique, et son menu appelle alors `requestPause()` à l'ouverture. La Petite Ligne 2, coopératif et calme, laisse la partie tourner.

#### A, point 4. L'écran de pause de Duo

Gardé tel quel, avec deux rôles:
- **la pause commune**, pour tous les jeux: bouton Pause du menu du jeu, garde-fous G1 et G2, fermeture de la fenêtre (`interceptClose`, `platform.ts` lignes 276 à 282), coupure de liaison (écran à part, inchangé);
- **Échap des jeux qui ne l'ont pas prise** (tous les jeux publiés à ce jour): pause immédiate, comme aujourd'hui.

Son contenu ne change pas (fait 8): Reprendre, Commandes, Retour au salon. Échap dans cet écran garde son sens (lignes 113 à 127). Le panneau Commandes présente les actions par groupe (B, point 5).

**Nouveau dans la vue plateforme: un panneau local « en partie »**, ouvert par `menuRequest`, qui ne fige pas la partie et ne s'affiche que sur la machine qui l'a demandé:
- `settings`: « Réglages et touches »: les commandes par groupe (le composant `ActionList` déjà utilisé, `match.tsx` ligne 214), le plein écran (la case de l'onglet Réglages, `home.tsx` lignes 286 à 301). Les volumes et la réaffectation s'y ajouteront avec l'écran des touches (lot 9).
- `leave`: la confirmation `StopDialog` existante (`match.tsx` lignes 64 à 95), avec le texte des sauvegardes du jeu.
Échap ou Retour ferment ce panneau et rendent le focus à la vue du jeu; le menu du jeu est toujours ouvert dessous.

#### A, point 5. Le défaut du faux hôte (`echap-faux-hote.test.ts`)

Aujourd'hui, dans le faux hôte, un appui ferme le menu par `isBack` **et** envoie `pauseRequest`, parce que l'écouteur du SDK ne fait que `preventDefault()` (fait 3, test lignes 5 à 12). La révision le règle par un seul chemin:
- l'écouteur d'Échap du SDK (`input.ts` lignes 96 à 102) appelle `stopPropagation()` en plus de `preventDefault()`, toujours: dans le faux hôte comme dans Duo, la page ne voit jamais Échap par le DOM (hors carnet en saisie, inchangé);
- jeu qui a pris Échap: l'écouteur appelle le gestionnaire (pas de `pauseRequest`); le faux hôte affiche `requestPause`, `openSettings` et `leave` dans son journal ou un panneau simple;
- jeu qui ne l'a pas prise: `pauseRequest` seul, comme Duo;
- La Petite Ligne 2 retire la branche `Escape` de `isBack` (`touches.ts` ligne 21): Retour arrière reste la touche de retour réaffectable, Échap passe par le gestionnaire, qui réutilise la chaîne de `onKey` extraite en une fonction « fermer l'écran du dessus ».

Le test est réécrit en conséquence: le jeu factice pose un gestionnaire par `onEscape` au lieu de lire Échap par `isBack`; `it.fails` devient `it`; un second cas vérifie qu'un appui sans menu ouvert ouvre le menu du jeu sans `pauseRequest`, et un troisième qu'un jeu sans gestionnaire reçoit `pauseRequest` et que l'écouteur du jeu ne voit pas la touche.

### B: option B2

1. `actions`: de 1 à **64**. Champ facultatif `group` par action: identifiant court (même motif que les identifiants d'action), au plus **8** groupes distincts, libellé du groupe dans un tableau `actionGroups: [{ id, label }]` facultatif du manifeste.
2. **Règle croisée dans `parseManifest`**: un manifeste qui a plus de 32 actions, un `group` ou `actionGroups` doit exiger le pont `1.2` au moins (`sdk`). Ainsi une application 1.1 ne le voit jamais: l'updater le filtre par `manifeste.sdk` avant téléchargement (fait 6), au lieu de l'installer puis de le rejeter pour « manifeste invalide ».
3. **Écran des touches** (à construire, il n'existe pas): sections dans l'ordre de `actionGroups`, puis « Général » pour les actions sans groupe. Une touche est en conflit si elle est déjà prise dans le même groupe ou par une action sans groupe (les actions générales, comme marcher, valent partout). Deux actions de groupes différents peuvent partager une touche: c'est le cas voulu de la musique et de la marche. La règle de `parcours.md` (« propose l'échange ») s'applique dans ce périmètre.
4. B3 n'est pas exclue: si le game-designer et l'ux-ui-designer préfèrent un menu de verbes pour jeter, donner, déposer et retirer, il se fait sans la plateforme. B2 se justifie de toute façon par les touches déjà partagées, que l'écran des touches doit savoir présenter.
5. **Ajout de la révision**: l'entrée « Réglages et touches » du menu du jeu ouvre le panneau local de Duo (A, point 4), qui est l'endroit où l'écran des touches vivra. Dès le pont 1.2, ce panneau et le panneau Commandes de la pause présentent les actions par section de `actionGroups`. Le jeu n'affiche pas sa propre liste de touches: une seule liste, celle de Duo, qui sera aussi celle où l'on réaffecte.

## Options écartées

- **A2 de la première version (question et réponse `escape` / `escapeResult { consumed }`)**: Échap restait à Duo; le jeu ne pouvait que « consommer » l'appui pour fermer un écran, et sinon la pause commune s'ouvrait. Techniquement saine (pas de course, garde-fous), elle cède devant la demande du client: il veut qu'Échap ouvre le menu **du jeu** et que la pause soit un choix de ce menu, pas l'effet par défaut. Son transport (message numéroté, réponse, délai, appui long) est repris dans C2; seul change le sens de la réponse (un accusé de réception au lieu de « consommé ou pas »).
- **A1 (le jeu déclare « menu ouvert » à chaque ouverture et fermeture)**: course entre deux appuis rapides et état qui peut rester vrai par oubli. Sans objet maintenant: l'annonce D2 est faite une fois au démarrage, pas à chaque écran.
- **A3 (autre touche pour la pause)**: écartée en première version parce qu'elle changeait l'habitude des deux joueurs. La décision du client en reprend l'esprit (Échap au jeu, pause ailleurs), mais la pause passe par un bouton du menu du jeu et non par une combinaison de touches, qu'on retrouve en G3, écartée.
- **C1 (laisser passer la touche par le DOM)**: plus simple, mais la plateforme ne sait plus si le jeu a répondu (jeu figé détecté seulement par le chien de garde, au bout de 8 s), et deux chemins coexistent, dont celui qui cause le défaut du faux hôte.
- **D1 (champ du manifeste)**: un manifeste qui annonce Échap sans gestionnaire branché rend la touche muette; D2 lie l'annonce à l'existence réelle du gestionnaire.
- **Menu du jeu dessiné par Duo** (un écran de la plateforme commun à tous les jeux): uniforme, mais contraire à la demande (« le menu en jeu ») et au style propre de chaque jeu; et Duo ne connaît pas les écrans du jeu à fermer d'abord.

## Conséquences

- Pont 1.2: `BRIDGE_VERSION` passe à `1.2` dans `packages/protocol`; un jeu 1.0 ou 1.1 continue de tourner sans changement (pause immédiate, 32 actions au plus).
- Un jeu construit avec le SDK 1.2 tourne dans un Duo 1.1 (même majeure, fait 5): il n'annonce pas Échap (`init.bridge` vaut 1.1), garde la pause immédiate, et `platform.available` vaut faux. Il n'est pas offert à ce Duo s'il dépasse 32 actions ou utilise des groupes (règle croisée de B). Le code du menu du jeu peut donc partir avant que les deux machines aient la nouvelle Duo, tant que le manifeste garde `sdk` 1.0.
- Chaque jeu qui prend Échap doit fermer ses écrans par le gestionnaire, écran par écran, y compris ceux qui ont leur propre écouteur (cuisine, coopérative, scène, quilles dans La Petite Ligne 2). C'est un point du contrat, couvert par un test de chaque jeu.
- Le gabarit `games/_template` reçoit un menu du jeu minimal (quatre boutons) et son gestionnaire: un nouveau jeu l'a sans y penser.
- `parcours.md` (E10, E11 et la règle Échap), le cahier de la plateforme et les critères d'acceptation changent de texte; l'indice de partie aussi (fait 13).
- Le faux hôte cesse d'ouvrir la pause par-dessus un menu qui se ferme; `echap-faux-hote.test.ts` passe sans `it.fails`.
- La pause arrive d'un geste de plus (menu, puis Pause) pour les jeux qui prennent Échap; c'est le choix du client.

### À vérifier

- Durée réelle des à-coups du fil du jeu sur le PC de référence pendant une compilation de shaders (le délai G1 d'1 s doit les couvrir).
- Que `before-input-event` livre bien `keyUp` d'Échap au principal en plein écran sous Windows et macOS (nécessaire à G2).
- Avec le pointeur verrouillé (`deux-tabliers` le jour où il prendra Échap): que `before-input-event` voie Échap, et que la fusion de 300 ms donne un seul appel du gestionnaire.

## Plan de mise en oeuvre

| Lot | Contenu | Fichiers | Taille | Rang conseillé |
|---|---|---|---|---|
| 1. Protocole | messages `escapeOwner`, `escape`, `escapeAck`, `menuRequest`; commentaire de `pauseRequest`; `BRIDGE_VERSION` 1.2; manifeste à 64, `group`, `actionGroups`, règle croisée avec `sdk` | `packages/protocol/src/bridge.ts`, `manifest.ts`, `version.ts` et leurs tests | petit | junior (Sonnet), relu par l'architecte |
| 2. Principal | annonce retenue seulement après `hello` 1.2; envoi de `escape`, `seq`, G1 (1 000 ms), G2 (1 000 ms, annulé par `keyUp` et perte de focus); accusés tardifs ignorés; `menuRequest` vers un état « panneau local » de la partie; indice selon l'annonce; nettoyage des minuteurs à `destroy` | `apps/duo/src/main/game-host/game-host.ts`, `platform.ts`, `apps/duo/src/shared/state.ts` | moyen | senior (Opus): concurrence, minuteurs, sûreté de la pause |
| 3. Interface Duo | panneau local « Réglages et touches » et « Quitter la partie » (composants existants), commandes par groupe, focus rendu à la vue du jeu, textes | `apps/duo/src/renderer/screens/match.tsx`, `textes.ts`, `styles/app.css` | petit à moyen | junior (Sonnet), après le lot 2 et la maquette du lot 5 |
| 4. SDK et faux hôte | `input.onEscape`, `platform` (`available`, `requestPause`, `openSettings`, `leave`), accusé après le gestionnaire, exception rattrapée, `stopPropagation` toujours, pointeur verrouillé routé et fusionné (300 ms), faux hôte qui affiche les trois demandes; documentation de l'API | `packages/sdk/src/input.ts`, `connect.ts`, `api.ts`, `packages/sdk-dev/src/coeur/plateforme.ts` | moyen | junior (Sonnet), relu par un senior |
| 5. Conception | menu du jeu de La Petite Ligne 2 (entrées, ordre, focus clavier, style, rappel de l'appui long, repère éventuel chez l'autre) et panneau local de Duo; textes de l'indice et de `parcours.md` | maquettes et textes dans `docs/jeux/jeu-1/refonte/` et `docs/plateforme/ux/parcours.md` | petit | ux-ui-designer (Sonnet) |
| 6. Jeu | écran « menu du jeu » d'après le lot 5; gestionnaire qui ferme l'écran du dessus (chaîne de `onKey` extraite, écrans à écouteur propre, fin de chapitre) sinon ouvre ou ferme le menu; actions neutralisées pendant le menu; `isBack` sans `Escape`; test du faux hôte réécrit; 4 actions et groupes; `sdk` du manifeste à 1.2 seulement après l'installation de la nouvelle Duo sur les deux machines | `games/la-petite-ligne-2/src/interface/`, `tests/echap-faux-hote.test.ts`, `duo-game.json` | moyen | dev-gameplay-3d junior (Sonnet), après les lots 1, 4 et 5 |
| 7. Gabarit | menu du jeu minimal et gestionnaire dans `_template`, recette d'ajout | `games/_template/` | petit | junior (Sonnet) |
| 8. Version de Duo | une seule version à réinstaller (voir ci-dessous), essais Electron sous `xvfb-run`, publication marquée « Latest » | `apps/duo/package.json`, CI | petit | ingenieur-build (Sonnet) |
| 9. Écran des touches (réaffectation, volumes) | hors de cette ADR: dans le panneau local du lot 3, avec les groupes de B | `apps/duo/src/renderer/` | moyen | junior, plus tard |

Ordre: 1; puis 2, 4 et 5 en parallèle (fichiers disjoints); puis 3, 6 et 7; puis 8. Aucun lot ne part avant que le manager ait accepté l'ADR.

**Version de Duo à réinstaller.** `pont 1.2` exige une nouvelle application sur les deux machines. Recommandation: **ne pas publier la 0.4.1 seule**; la fondre dans une **Duo 0.5.0** (mineure, puisque le pont gagne une mineure) qui groupe: le contenu de la 0.4.1 (score cumulé dans Duo, vignette rechargée après mise à jour; `apps/duo/package.json` est à 0.4.1), les lots 1 à 4 (Échap au jeu, panneau local, 64 actions et groupes), et l'indice de partie. Une seule réinstallation, puis le jeu passe à `sdk` 1.2 par une mise à jour ordinaire du soir. Tant que l'une des deux machines a encore une Duo 1.1, le jeu garde `sdk` 1.0 et le comportement actuel (Conséquences, point 2). Le prix: le score cumulé attend la fin des lots 1 à 4 au lieu de sortir ce soir.

## Tests à écrire

- **Protocole (Vitest)**: un manifeste à 64 actions passe, à 65 échoue; 33 actions avec `sdk` 1.1 échoue (règle croisée), avec 1.2 passe; `group` inconnu de `actionGroups`, plus de 8 groupes, groupe en double: refusés; `escapeOwner`, `escape`, `escapeAck`, `menuRequest` valides et invalides (`seq` négatif, `panel` inconnu, champ en trop).
- **Principal (Vitest, faux `webContents` et faux minuteurs)**: jeu sans annonce: Échap ouvre la pause sans message; annonce reçue d'un jeu dont `hello` dit 1.1: ignorée; jeu qui a pris Échap: `escape` envoyé, pas de pause; accusé `handled: true`: rien; `handled: false`: pause aussitôt; pas d'accusé en 1 s: pause; accusé tardif: une seule pause; Échap tenue 1 s avec accusé: pause; `keyUp` avant 1 s: pas de pause; perte de focus pendant l'appui: pas de pause; répétitions ignorées; carnet en saisie: Échap passe au jeu comme en 1.1; partie en pause ou en chargement: chemin actuel; `menuRequest` hors partie démarrée: ignoré; `destroy` annule les minuteurs.
- **SDK (Vitest, sans DOM ou DOM simulé)**: `onEscape` avec plateforme 1.1: aucun message, `platform.available` faux; avec 1.2: `escapeOwner` envoyé une fois; `escape` appelle le gestionnaire puis accuse; exception: `handled: false` et journal; retrait: `owned: false`; le dernier gestionnaire posé gagne; perte du pointeur puis `escape` à moins de 300 ms: un seul appel.
- **Faux hôte**: `echap-faux-hote.test.ts` réécrit (A, point 5), sans `it.fails`.
- **Interface Duo (Vitest ou Playwright court)**: `menuRequest settings` ouvre le panneau local, Échap le ferme; `leave` puis confirmer envoie `match:stop`; annuler ne l'envoie pas.
- **Jeu (Vitest)**: pour chaque écran de la chaîne de `onKey`, chaque écran à écouteur propre et la fin de chapitre: ouvert, le gestionnaire le ferme (ou ouvre le menu par-dessus pour la fin de chapitre); aucun écran: le menu du jeu s'ouvre; menu ouvert: il se ferme; les boutons appellent `requestPause`, `openSettings`, `leave`. Le manifeste livré passe `parseManifest`.
- **Gabarit**: un jeu copié du gabarit prend Échap et ouvre son menu sans autre changement.
- **Parcours à deux (Playwright à deux contextes, une fois en fin de cycle)**: A ouvre la boutique, Échap: la boutique se ferme, personne en pause; Échap: le menu du jeu de A s'ouvre, B continue de jouer; Pause: pause commune chez les deux; Reprendre des deux côtés; Quitter la partie, confirmer: les deux au salon.
