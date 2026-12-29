# Musique

La musique ne joue pas en continu et ne se choisit pas dans le code: une **table de données** (`donnees/musique.json`) dit quel morceau, quelles couches, quel silence. Le moteur (`regie.ts`) ne nomme aucun morceau.

## Ce qu'il y a ici

| Fichier                                          | Rôle                                                                                                                                                                                                                                                                                                                        |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `donnees/musique.json`                           | `zones` (zones de la carte qui comptent, par lieu), `bands` (tranches horaires), `tracks` (morceaux et leurs tiges), `jingles`, `pacings` (rythme des silences), `rules` (contexte vers morceau), `modifiers` (couches), `jingleRules` (événement vers jingle), `arrivals` (thème d'arrivée par lieu), `timing`, `defaults` |
| `schemas.ts`, `table.ts`, `contenu.ts`           | schémas Valibot, références croisées (un morceau, un rythme, une tranche ou un jingle inconnu: l'erreur nomme le champ), puis noms du contenu (lieu, zone, intérieur, scène, fête)                                                                                                                                          |
| `choix.ts`                                       | logique pure: `choose(table, contexte)` rend le morceau et les couches, `jingleForEvent` le jingle d'un événement                                                                                                                                                                                                           |
| `lancement.ts`                                   | la table chez le joueur: l'entrée fautive est écartée et dite au journal, le jeu démarre toujours                                                                                                                                                                                                                           |
| `rythme.ts`                                      | `Silences`: calendrier des silences voulus, déduit de l'heure de session et de la graine; passage d'un rythme à l'autre sans sortir des bornes                                                                                                                                                                              |
| `calme.ts`                                       | `SharedQuiet`: se taire ensemble. Les silences suivent la règle qui vaut hors de toute zone, la même sur les deux machines                                                                                                                                                                                                  |
| `contexte.ts`                                    | `ContextReader`: ce que l'état du jeu dit à la musique (fêtes, scène et ses temps); lu aussi par l'hôte (`simulation/ambiance/`, calcul des silences pour les deux machines)                                                                                                                                                |
| `zones.ts`                                       | intérieur ou zone de la carte sous le joueur, et sa tenue (`timing.zoneHoldSeconds`, `doorHoldSeconds`)                                                                                                                                                                                                                     |
| `regie.ts`, `index.ts`                           | Web Audio: tiges synchrones, fondu enchaîné, passe-bas, recul sous les jingles; `createGameMusic`                                                                                                                                                                                                                           |
| `reglages.ts`                                    | le volume de la musique, séparé de ceux de `../reglages.ts` (clé de stockage propre); le volume général du carnet s'applique par-dessus (`../general.ts`)                                                                                                                                                                   |
| `scene.ts`, `timbres.ts`, `donnees/timbres.json` | la musique jouée à l'instrument (`simulation/musique/`): accompagnement (tige `fond`, tige `air` en guide), décompte, notes des joueurs synthétisées par le timbre de leur instrument; `createGameStage`                                                                                                                    |

Fichiers sonores: `assets/commun/son/musique/` (OGG Opus). Partitions, rendu et contrôles: `assets-src/son/musique/` (`aubrune.py`, `generer.py`, `controler.py`, `verifier_ecriture.py`, `midi/`).

## Comment ça choisit

1. À chaque tick (0,5 s), la régie lit le contexte: lieu (`common.place`), zone du joueur de cette machine (polygones de la carte: à deux dans deux zones, chacun a la musique de la sienne), heure de jeu, météo, saison (calendrier), phase (voyage), scène en cours, événements du calendrier en cours (calculés depuis l'état et l'heure: une reprise ou un invité qui rejoint entend la fête sans l'avoir vue commencer).
2. `rules`: la première règle dont tous les champs `when` conviennent donne le morceau (`play`) et son rythme (`pacing`). Une liste convient si elle contient la valeur; un champ absent convient toujours. Cas précis d'abord, général ensuite. `play: null`: silence voulu, l'ambiance seule. Aucune règle: la musique du lieu (`music` de son `lieu.json`), s'il en a une.
3. `modifiers`: toutes les couches dont les conditions conviennent s'appliquent ensemble: écart de niveau par rôle de tige (`air: -6`), écart général, passe-bas (le plus bas gagne). Pluie: plus feutré; nuit: l'air recule. Un morceau n'a pas besoin d'une variante par météo.
4. `SharedQuiet`: après une plage de jeu (`playSeconds`), la musique se fond vers le silence (`quietSeconds`), puis revient au début de l'air si sa plage le permet. Rien ne se tire sur une seule machine: l'hôte calcule les silences (`simulation/ambiance/`) et les annonce dans l'état du lieu; les deux régies les lisent et se taisent ensemble, où que soit chacun. Quand le rythme change, un silence commencé va à son terme et la plage de jeu en cours compte dans le nouveau rythme. `steady` (rythme `null`): jamais de silence (scènes, voyage).
5. Arrivée dans un lieu (y compris au début de la partie): le thème court de `arrivals` part, la musique attend `arrivalHoldSeconds`. Au départ du train, `common.place` est déjà le lieu d'arrivée: le thème attend que l'on descende (`isAboard`), puis `trainStopSeconds`.
6. Événements: `jingleRules` (prise nouvelle, étape de quête, réveil, repas partagé...). La musique recule de `duckDb` pendant le jingle. De ceux nés à moins de `jingleGroupSeconds`, seul le premier dans l'ordre de `jingles` sonne; un jingle `yields` attend ce délai avant de partir, pour ne pas être coupé. Pendant des coups de cloche à nu, le plus important attend leur fin. L'autre joueur l'entend si la règle est `both`, `otherPlayerDb` plus bas.

Chaque morceau = deux tiges mono qui bouclent ensemble (`fond`: basse, accompagnement, rythme; `air`: mélodie, contrechant, éclats). Fichier: amorce de `preroll` s, boucle, amorce; lecture avec `loopStart` et `loopEnd` (jamais `<audio loop>`, qui marque le raccord). Décodage à la demande à `decodeRate` (24 kHz: environ 96 Ko par seconde et par tige); au plus `residentTracks` morceaux gardés en plus de celui qui joue.

## Silences annoncés par l'hôte

`simulation/ambiance/` calcule les cinq prochains silences (`CALM_AHEAD`), portés par la tranche « lieu »: `calm: [[début, fin], ...]`, en secondes de session. C'est une donnée de séance: `snapshotOf` la retire, la reprise l'efface, et l'hôte annonce les siens. Essais: `tests/ambiance-partagee.test.ts`, `tests/musique-decalage.test.ts`.

- **Renouvellement**: recalculés toutes les 0,5 s de pas de l'hôte. Dès qu'un silence finit, un cinquième s'ajoute au bout: en jeu, l'annonce ne descend jamais sous quatre silences à venir. Elle part dès l'arrivée, thème compris. Rien n'a changé: même référence, la tranche ne part pas.
- **Pause de Duo**: les pas s'arrêtent, l'annonce reste. Au pire (150 graines par rythme, minutes réelles après la pause), le cinquième silence finit à 16,3 et la musique ne s'écarte du calendrier qu'à 18,4 (`rare`, la nuit); 17,1 et 20,8 en rythme normal; 23,2 et 28,1 pour les fêtes. Au-delà, elle joue sans silence jusqu'à la reprise. À la reprise, l'hôte rejoue le temps passé: les silences entendus comptent. En heure du jeu, une pause ne coûte rien: l'horloge est arrêtée.
- **Annonce absente** (avant l'hôte, dans le train): la musique joue sans silence. La régie ne calcule jamais rien elle-même.
- **Poids** (octets de JSON): 130 dans l'état, 230 par message, à chaque silence fini. L'état « lieu » au pire, annonce comprise, se calcule depuis le contenu (`tests/tailles-reelles.test.ts`): 102 999 pour Aubrune, dont 53 784 de meubles. Il part en 11 morceaux de 16 384 au plus, jamais en un seul message. La foule ne garde rien dans l'état.

## Écouter un air depuis le carnet

`listen(trackId)` joue un morceau de la table une fois en entier, pour ce joueur seulement: l'ambiance s'efface (`timing.listenFadeSeconds`), l'air passe sans couches ni passe-bas, puis l'ambiance revient. `stopListening()` l'arrête (bouton « Arrêter », fermeture du carnet); `listening()` dit l'air en cours, `listenable(id)` s'il existe. Pendant des coups de cloche à nu, ou un instrument joué à portée (`waits()`), l'écoute s'arrête et `listen` ne lance rien: le bouton du carnet s'éteint et le dit (`ListenPort.waits`). Un air de la collection porte l'identifiant de sa fiche: rien d'autre à brancher.

## Musique jouée à l'instrument

Pendant un air joué par les joueurs, la régie se tait (`hush`; pour celui qui écoute sans jouer, dès que le niveau de l'air, qui baisse avec la distance (`level`), dépasse `MUSIC.listen.hushAbove`) et le son de l'air (`scene.ts`) sort par son entrée (`input`): le volume de la musique du joueur vaut pour les deux. L'accompagnement est la tige `fond` du morceau qui porte l'identifiant de l'air, lue une fois depuis le début de l'extrait; la tige `air` reste très bas pour guider (`MUSIC.sound.guideDb`). Les notes des joueurs sont synthétisées (table d'ondes par harmoniques, enveloppe, vibrato, passe-bas): un timbre est une entrée de `donnees/timbres.json`, nommée par le champ `instrument.timbre` d'un objet. Horloge et duo: `src/simulation/musique/README.md`. Écoute de contrôle rendue par ce moteur: `assets-src/son/musique/ecoute-musique-jouee.cjs` (`assets-src/son/ecoute/musique-jouee.m4a`).

## Recette: ajouter un morceau

1. Écris-le dans `assets-src/son/musique/aubrune.py` (une fonction qui rend un `Morceau` et ses tiges), ajoute-le à `MORCEAUX`. Un air de la collection du carnet va dans `airs.py` (liste `AIRS`) et porte l'identifiant de sa fiche (`air-marche-de-la-halte`): le carnet le retrouve par ce nom. Reste dans les notes de sol majeur (le test d'écriture le vérifie), durée entière en secondes.
2. `duo-python -I assets-src/son/musique/verifier_ecriture.py` (aucune faute), `duo-python -I assets-src/son/musique/generer.py --seulement <id>`, puis `controler.py` (-16 LUFS, crêtes sous -1 dBFS, raccord).
3. Dans `musique.json`: une entrée `tracks` (`seconds`, une entrée par tige avec `file`, `pan`, `volumeDb`) et une règle `rules` qui le choisit.
4. `pnpm test`: la table dit ce qui cloche. Aucune ligne de moteur.

## Recette: ajouter une règle, une couche, un jingle, un lieu

- **Règle** (une ligne de `rules`): `{ "id": "bourg-hiver", "when": { "seasons": ["winter"], "bands": ["matin"] }, "play": "bourg-aube", "pacing": "normal" }`, placée avant les règles plus générales.
- **Soirée, fête** (champs facultatifs d'une règle): `"entrance": true` lui donne son propre calendrier de silences, compté depuis son début, qui s'ouvre sur une plage de jeu entière. Une fête qui change d'air à 18 h a une règle par moment, chacune avec ses `bands`: sans elles, la seconde se compterait depuis le matin et s'ouvrirait dans un silence; `"without": ["nuit-depouillee"]` refuse une couche; `outside` dans `when` nomme les zones où elle ne vaut pas.
- **Coups de cloche d'une scène**: `"when": { "scenes": ["la-pose-longue"], "fromBeat": 2, "afterSeconds": 7 }` vaut 7 s après que la scène a atteint le temps 2 (le premier est 0), celui des coups: la durée du fichier, que l'on lise vite ou non. Ajoute dessous la même scène dans `coups-a-nu` (`"play": null`, `clearSeconds`: l'air en cours se tait avant les coups). Lue d'une traite, la scène peut finir avant ses coups: la règle vaut jusqu'à leur fin. `"seen": ["la-pose-longue"]` vaut le reste du jour, une fois la scène vécue. `"ending": true` vaut quand l'histoire emmène le duo ailleurs, jusqu'à la fermeture de l'écran de fin de chapitre.
- **Couche** (une ligne de `modifiers`): `{ "id": "brume", "when": { "weathers": ["mist"] }, "stemsDb": { "air": -4 }, "lowpassHz": 4000 }`.
- **Jingle**: fichier rendu (fonction de `JINGLES` dans `aubrune.py`), entrée de `jingles` (`volumeDb`, `duckDb`, `seconds` mesurés), ligne de `jingleRules` (`on`, `where`, `audience`).
- **Lieu**: `music` de son `lieu.json` (un morceau de jour, un de nuit) suffit; des règles dans `rules` (`places`) pour l'affiner, un thème d'arrivée dans `arrivals`. Sans l'un ni l'autre, son ambiance seule.
- **Zone ou intérieur**: recette suivante.
- **Rythme** (une ligne de `pacings`): `"calme": { "playSeconds": [120, 180], "quietSeconds": [60, 90] }` (s, borne basse puis haute), nommé ensuite par le `pacing` d'une règle. Le silence doit varier moins que le jeu (ici 30 s contre 60): à égalité, les silences battraient comme une horloge; au-delà, les bornes sauteraient. La table est alors refusée, avec la raison. Une règle de zone garde le rythme du lieu; seul `steady` y change quelque chose.
- **Tranche** (une ligne de `bands`): `"sieste": [13, 15]` (heures de jeu, peut passer minuit), nommée par les `bands` d'une règle. La première de la liste qui contient l'heure l'emporte: une tranche précise se place avant la large qui la contient, et les règles qui nommaient la large ne valent plus pendant ce temps (ajoute-leur le nom si elles doivent continuer).

## Recette: donner un morceau à une zone ou à un intérieur

Une zone de musique tracée exprès par le plan (`musicZones` de la carte: `[{ "name": "riviere", "polygon": [...] }]`) passe avant les zones du jeu, et son `name` est déjà celui des règles: fais seulement les étapes 3 à 5. Sinon:

1. Trouve l'identifiant: une zone de `zones` de la carte du lieu, ou le nom de fichier d'un de ses `interieurs/`.
2. Nomme-le dans `zones` de `musique.json`: `"aubrune": { "r": "riviere", "eglise": "eglise" }`.
3. Ajoute une règle avant les règles générales du lieu, toujours avec `places`: `{ "id": "eglise", "when": { "places": ["aubrune"], "zones": ["eglise"] }, "play": "bourg-nuit", "pacing": "rare" }`.
4. Rien d'autre: une zone compte après `timing.zoneHoldSeconds` (une simple traversée ne change rien), une porte passée après `timing.doorHoldSeconds`, à l'arrêt après `timing.stillHoldSeconds`. La position de l'air suit l'heure de session, la même sur les deux machines.
5. `pnpm test`: un lieu, une zone, une scène ou une fête mal écrits sont refusés avec le nom de la règle (`contenu.ts`) dans les essais; en jeu, la règle fautive est seulement écartée. Une scène ou une fête d'un lieu à lots: nomme ce lieu dans `places`.

Exemple complet, lieu factice compris: `tests/musique-lieux.test.ts`.

## Test « exemplaire factice »

`tests/musique.test.ts` ajoute aux seules données un morceau, un jingle, une règle et une règle de jingle, sur un contexte audio factice, et vérifie que la régie les joue sans changement de code.

## Branchement dans `main.ts`

```ts
import { createGameMusic } from './audio/musique';

const music = createGameMusic({
  storage, // machineStorage(duo.storage, ...)
  sessionNow: () => duo.net.sessionTimeMs(),
  audio: duo.audio,
  view: session.view,
  random: duo.random('musique'),
  warn: duo.log.warn,
});
// dans render: music.frame(frame.dt);
// dans duo.on('stop'): music.dispose();
// volume: le curseur du carnet (volume général) vaut aussi pour la musique; à part: music.setSettings({ music: 0.5 })
```
