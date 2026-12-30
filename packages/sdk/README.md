# @duo/sdk

SDK des jeux Duo (ADR 0005). Un jeu ne parle à la plateforme qu'à travers lui: cycle de vie, joueurs, boucle à pas fixe, aléa à graine, entrées, réseau, sauvegardes, résultats, audio, journal. L'API publique est dans `src/api.ts` (types commentés); ce fichier en donne l'usage.

État: API 1.0 stable (pont `1.0`). Les changements à venir n'ajouteront que des champs ou fonctions facultatifs.

## Déclarer le paquet d'un jeu

```json
{
  "dependencies": { "@duo/sdk": "workspace:*" },
  "devDependencies": { "@duo/sdk-dev": "workspace:*" }
}
```

- `duo-game.json` à la racine du paquet (manifeste, ADR 0005 point 2), importé par le jeu: `import manifest from '../duo-game.json';`.
- Vite avec `base: './'` (le jeu est servi depuis un sous-dossier, dans Duo comme dans le faux hôte).
- Valibot est réexporté par le SDK (`import { v } from '@duo/sdk'`), à la même version que lui: pas besoin de le déclarer.
- La simulation (`src/simulation/`, sans DOM) importe `@duo/sdk/sim` seulement: `createRandom`, `deriveSeed`, `hashState`, `createFixedStepper`. Ce sous-module se teste dans Node.

## Démarrer

```ts
import { connect, v } from '@duo/sdk';
import manifest from '../duo-game.json';

type Action = 'up' | 'down' | 'left' | 'right' | 'act';

const duo = await connect<Action>({ manifest });
// duo.role: 'host' | 'guest'; duo.localPlayer, duo.remotePlayer, duo.host, duo.guest
// Joueur: { id (stable, membre du duo), role, name (pseudo), color ('orb'...), colorHex ('#5CE1E6'), local }

// Chargement (progression affichée par la plateforme)
duo.reportLoading(0.5);
const clic = await duo.audio.load('sons/clic.ogg');
duo.reportLoading(1);

await duo.ready(); // attend le départ synchronisé des deux machines

duo.input.attach(canvas);
duo.loop.start({
  hz: 60,
  step: ({ tick, dt }) => {
    /* simulation: duo.input.isDown('up'), duo.input.wasPressed('act') */
  },
  render: ({ alpha }) => {
    /* rendu interpolé entre le pas précédent et le courant */
  },
});

duo.on('stop', () => {
  duo.dispose();
});
```

- La boucle s'arrête d'elle-même pendant les pauses de la plateforme (les pas, pas le rendu), et tourne fenêtre réduite.
- `duo.on('pause' | 'resume' | 'settings' | 'stop' | 'link' | 'start', ...)` renvoie une fonction de désabonnement.
- Échap n'est jamais une action: elle appartient à la pause de la plateforme.

## Typage par rôle

`connect` renvoie `HostContext | GuestContext`. Chez l'invité, `saves` et `results` n'existent pas: le compilateur l'empêche.

```ts
if (duo.role === 'host') {
  duo.saves.provide(() => ({
    label: `Jour ${monde.jour}`,
    dataSchema: 1,
    data: serialiser(monde),
  }));
  const reprise = duo.saves.loaded; // null pour une nouvelle partie; sinon { dataSchema, data: unknown, ... }
}
```

## Réseau: l'hôte fait autorité

Les deux instances ouvrent les mêmes canaux (0 à 15), avec un mode et un schéma Valibot. Chaque message reçu est validé avant d'arriver au jeu; un message invalide est jeté et journalisé. Contenu JSON, 64 Kio au plus par message. Les messages arrivés avant le premier écouteur d'un canal sont gardés et lui sont remis.

```ts
const Intention = v.variant('kind', [
  v.strictObject({ kind: v.literal('bêcher'), x: v.number(), y: v.number() }),
  v.strictObject({ kind: v.literal('arroser'), x: v.number(), y: v.number() }),
]);
const intentions = duo.net.channel(0, { mode: 'reliable', schema: Intention }); // invité vers hôte
const evenements = duo.net.channel(1, { mode: 'reliable', schema: Evenement }); // hôte vers invité
const instantanes = duo.net.channel(2, { mode: 'latest', schema: Instantane }); // hôte vers invité, 10 à 30 par seconde

if (duo.role === 'host') {
  intentions.onMessage((intention) => appliquer(monde, intention)); // premier reçu, premier servi
} else {
  instantanes.onMessage((etat) => tampon.push(etat));
}
```

- `reliable`: dans l'ordre, une seule fois. `latest`: seul le dernier compte (instantanés).
- `duo.net.sessionTimeMs()`: heure commune aux deux machines; `duo.net.quality()`: aller-retour, gigue, `good` ou `unstable`.
- Pour envoyer les entrées brutes de l'invité: `duo.input.frame()` et le schéma `InputFrameSchema`.

## Aléa, empreinte

```ts
import { createRandom, hashState } from '@duo/sdk/sim';
const alea = duo.random('meteo'); // flux indépendant et reproductible, même suite sur les deux machines
alea.int(0, 6);
alea.pick(liste);
alea.getState(); // état à mettre dans une sauvegarde
hashState(monde); // empreinte stable, pour les tests et les contrôles de désynchronisation
```

`Math.random` et la lecture d'horloge sont interdits dans la simulation: le temps vient du pas.

## Entrées

- Actions du manifeste: `isDown`, `wasPressed`, `wasReleased` (appuis vus pendant un seul pas).
- Touches lues par `KeyboardEvent.code`, position physique: `KeyW` est la touche Z d'un clavier AZERTY. Réaffectation par les réglages de la machine.
- `duo.input.actionLabel('up')` donne « Z » sur un AZERTY; `keyLabel(code)` suit la disposition réelle quand le navigateur la donne, AZERTY sinon.
- Souris: `duo.input.pointer` (`x`, `y`, `ndcX`, `ndcY` pour un lancer de rayon Three.js, `left`, `right`, `wheel`), et actions liées à `left`, `middle`, `right`, `wheel-up`, `wheel-down` dans le manifeste.
- Tout est relâché à la perte du focus et pendant la pause.

## Échap et menu du jeu (pont 1.2, ADR 0025)

Sans rien faire, Échap met la partie en pause chez les deux joueurs. Un jeu qui a son propre menu prend Échap:

```ts
duo.input.onEscape(() => {
  if (!closeTopScreen()) toggleGameMenu(); // ferme l'écran du dessus, sinon ouvre ou ferme le menu
});
// Boutons du menu du jeu:
duo.platform.requestPause(); // Pause: pause commune des deux machines
duo.platform.openSettings(); // Réglages et touches: panneau de Duo, sur cette machine seulement
duo.platform.leave(); // Quitter la partie: confirmation de Duo, puis retour au salon des deux
```

- Le gestionnaire est appelé une fois par appui, hors de la boucle de simulation; le dernier posé gagne, et le retrait rend Échap à la pause.
- Garde-fous de Duo: sans réponse du gestionnaire en 1 s (jeu figé, exception), ou Échap tenue 1 s, la pause commune s'ouvre quand même. Le menu du jeu le rappelle en petit.
- `duo.platform.available` est faux face à un Duo plus ancien (pont 1.1): rien n'est annoncé, Échap reste la pause, et `openSettings` comme `leave` sont sans effet (le menu du jeu cache alors ces deux boutons).
- Le jeu n'écoute jamais Échap par le DOM: le SDK l'arrête avant les écouteurs du jeu, dans Duo comme dans le faux hôte.

## Sauvegardes et résultats (hôte)

- `saves.provide(fn)`: l'état à enregistrer quand la plateforme le demande (période `auto` du manifeste, pause, sortie). La sauvegarde de sortie est écrite avant l'événement `stop`.
- `weighed(octets)`, facultatif dans l'instantané: le poids de ce que le SDK vient de sérialiser, à chaque écriture, même refusée. Pour prévenir avant `maxBytes` sans sérialiser deux fois; rien n'en part vers Duo.
- `saves.refuse(message)` (pont 1.3): la sauvegarde reçue ne peut pas être reprise. Duo arrête le chargement, montre le message et ramène au salon sans y toucher. Rend `false` face à un Duo plus ancien (`saves.guarded` faux): au jeu de décider, sans écrire par-dessus. Un contenu qui n'est pas du JSON est refusé de la même façon par le SDK.
- `saves.onFailure(fn)`: chaque écriture en échec. Avec `saves.guarded`, Duo le dit déjà au joueur; sinon, c'est au jeu. L'invité n'en est averti par Duo que si les deux applications le savent: le jeu lui envoie l'échec avec le `saves.guarded` de l'hôte, et l'affiche chez lui si celui-ci ou `duo.savesGuarded` (contexte de l'invité) est faux.
- `saves.write(moment, instantané)`: écriture immédiate à un moment déclaré (`level-end`, `manual`); renvoie `ok`, `too-large`, `moment-not-declared`, `write-error` ou `refused`.
- Score cumulé (ADR 0030): Duo additionne d'une séance à l'autre les statistiques de même libellé dont la valeur est un entier (« 3 »). Un nombre qui ne s'additionne pas s'écrit avec son unité (« 3,2 kg »).
- `results.endMatch({ outcome, scores, stats, replayLabel })` pour un jeu `match`.
- `results.endSession({ progress, stats })` pour un jeu `session` qui finit de lui-même (fin de la démo). Si c'est la plateforme qui arrête la séance, le SDK répond seul.
- `results.provideSummary(() => ({ progress, stats }))` (SDK 1.2), jeu `session`: le résumé de la séance, lu quand la plateforme l'arrête (« Retour au salon ») et par `endSession()` sans argument. Face au pont 1.3, il part aussi avec chaque sauvegarde, pour qu'un plantage ne perde pas la séance: le fournisseur est donc appelé plusieurs fois et ne doit rien modifier. Duo le range dans l'historique et le montre à l'écran de fin et dans le salon (« Dernières séances »). Trois statistiques au plus, libellé de 32 caractères, valeur de 16, progression de 0 à 1: le SDK coupe ce qui dépasse. Pas de changement du pont: un jeu qui s'en sert tourne aussi dans une application plus ancienne, qui ne range simplement pas le résumé.

## Réglages gardés sur la machine (pont 1.3)

`localStorage` est effacé par Duo à la fin de chaque partie (ADR 0004). `duo.storage` a les mêmes méthodes et survit, chez l'hôte comme chez l'invité, chacun les siens:

```ts
const texte = duo.storage.getItem('mon-jeu.reglages'); // null la première fois
duo.storage.setItem('mon-jeu.reglages', JSON.stringify(reglages)); // écrit par Duo, sans attendre
```

- À lire dès le retour de `connect`: tout est déjà là. Valider ce qu'on relit (schéma, valeurs par défaut).
- 32 clés, 64 Kio en tout: au-delà, `setItem` lève une `RangeError` et ne change rien.
- `duo.storage.durable` est faux face à un Duo plus ancien ou au faux hôte: le stockage de la page prend le relais, sans autre changement dans le jeu.
- Pour les réglages de cette machine (volume, qualité graphique, taille), pas pour la partie: rien n'est copié chez l'autre joueur.

## Audio

Un `AudioContext`, bus `music`, `effects`, `interface`; gain effectif = volume général x volume du bus (réglages de la machine, appliqués d'eux-mêmes). `audio.load` et `audio.play` pour les effets, `audio.playMusic` pour les musiques en flux. Le contexte se réveille au premier geste du joueur.

## Journal

`duo.log.info | warn | error(message, données?)` remplace `console.log`, interdit dans le code livré.

## Jouer sans Duo: le faux hôte

Voir `packages/sdk-dev/README.md`: deux vues locales côte à côte (développement, tests Playwright), et serveur de démo sur le réseau local (deux navigateurs).
