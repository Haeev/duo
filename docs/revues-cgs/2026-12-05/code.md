# Revue d'architecture du code (lead-programmer, 2026-12-05)

Périmètre: `games/la-petite-ligne-2/src/{simulation,etat,sauvegarde}` et la frontière `src/reseau`. Méthode: `cgs-code-review` adaptée (lecture, recherches ciblées, aucun test lancé, aucun fichier de code modifié). Les constats déjà connus de `revue-code-2026-12-05-publication.md` (I1, M1 à M4) ne sont pas répétés.

## Verdict d'ensemble

**Sain, publiable.** Pas de bloquant. 30 500 lignes de simulation pure, découpées en 28 dossiers branchés par une liste unique de systèmes (`simulation/noyau/systemes.ts`), sans `Math.random`, `Date.now`, `any` ni couplage vers `rendu`, `interface` ou `reseau` (recherches faites, rien trouvé). Un important (la reprise d'un trajet ne rejoue pas l'horloge du voyage) et quelques mineurs de robustesse et de duplication.

Hypothèse retenue: la sauvegarde pendant la phase `travel` est possible (sauvegarde automatique à l'arrivée du train, etc.); si elle ne l'est jamais, I1 tombe en mineur.

## Important

**I1. `settleForResume` réécrit l'horloge du voyage à sa façon.** `src/sauvegarde/reprise.ts:88` et `:114`.
- Constat: `world.minutes += content.settings.travel.clockHours * 60` ignore `common.travel.arrival` (règles `at` et `sleep` de `advanceTripClock`, `simulation/voyage/index.ts:158`), n'appelle pas `addMinutes` (donc aucun `day_started`, `common.day` n'augmente pas quand l'aube est franchie), et la ligne 114 (`>= MINUTES_PER_DAY` donne `0`) jette le reste au lieu d'un modulo.
- Échec: partie rechargée en plein trajet « arrive à 7 h » ou « nuit à bord »: heure fausse, jour non incrémenté, besoins et cultures qui comptent sur les jours en retard; un train qui arrive à 23 h 30 + 1 h donne minuit pile au lieu de 0 h 30. La destination n'est pas non plus marquée ouverte (`progress.opened`, `voyage/index.ts:189`) et `travel` est mis à `null`: le trajet est abandonné sans arriver.
- Correction: reprise via une fonction du module voyage (`advanceTripClock` sur un `SimContext` de reprise, comme `interruptPlayers` en construit déjà un), ou refus de sauvegarder en phase `travel`. Ajouter un test de reprise « sauvegarde en phase travel, arrivée `at` et `sleep` ».

## Mineur

**m1. Intentions de l'invité sans plafond côté hôte.** `src/reseau/hote.ts:144` (`pending.push`) et `:266` (`pending.splice` complet). Chaque message porte au plus 16 intentions (`canaux.ts:78`) mais aucun plafond par pas ni par seconde: un client buggé ou trafiqué qui boucle sur `intents`, ou une liaison qui rend une rafale après un trou, fait traiter des centaines d'intentions par `SYSTEMS` dans un seul pas (pic d'image chez l'hôte; `pending` grossit tant que l'hôte est en pause). La file de commandes de mouvement, elle, est bornée (`file-commandes.ts:46`, `maxBuffered`). Correction: borne (par exemple 64 en attente, au-delà on écarte les plus anciennes avec un `refused`), valeur dans `NET_SETTINGS`.

**m2. Intention diffusée à vingt-six systèmes.** `src/simulation/noyau/pas.ts:134` (`for (const system of SYSTEMS) system.intent?.(...)`) et `systemes.ts:36` (« le système traite les siennes et ignore les autres »). Le tri par type est laissé à chaque système: un nouveau type d'intention dont deux systèmes reconnaissent par erreur le nom est traité deux fois, sans garde-fou. Et un ordre implicite (la liste) décide qui voit l'état modifié par l'autre. Correction légère: déclarer `intents: readonly Intent['type'][]` par système et router; un test qui vérifie qu'un type n'est réclamé que par un système.

**m3. Valeurs de gameplay en dur, dupliquées.**
- `GROUND_MAX = 80` défini deux fois: `src/simulation/sac/actions.ts:13` (exporté, importé par `sac/sol.ts:10`) et `src/simulation/outils/ressources.ts:26` (copie locale). Changer l'une sans l'autre donne un sol de capacité différente selon la façon dont l'objet tombe. Corriger: importer la constante, puis la passer en réglage.
- `DAY = 1440` (`simulation/habitants/valider.ts:14`) double `MINUTES_PER_DAY` (`noyau/constantes.ts:4`).
- Constantes de réglage de scène et de logement dans le code: `WALL_GAP = 1.5` (`logement/pose.ts:178`), `SPREAD_RADIUS`/`SPREAD_COUNT` (`habitants/index.ts:135`), `RESULT_MS`/`TUNED_MS` (`musique/poste.ts:227`), `SAME_SPOT` (`sac/sol.ts:13`). Pas des défauts un par un, mais la règle du manuel (« valeurs de gameplay dans des fichiers de configuration typés ») n'est pas tenue pour eux; à rassembler au prochain passage sur chaque dossier.

**m4. Fichiers longs à surveiller.** `simulation/logement/pose.ts` (802 lignes, 33 fonctions) et `logement/index.ts` (800), `habitants/index.ts` (736), `quilles/index.ts` (727), `musique/poste.ts` (673). Aucun n'est cassé; `quilles` et `musique` ont des règles propres qui gagneraient à sortir de l'`index.ts` (comme `elevage/abri.ts` ou `peche/`). À découper seulement quand un lot y retouche; pas de chantier dédié.

**m5. Commentaire de contrat orphelin.** `src/sauvegarde/reprise.ts:79-85`: le bloc « Ce qui n'a pas de sens après un rechargement » est accolé au-dessus de `completeMapObjects` (déjà noté en M2 de la revue du matin, mais le fichier n'a pas changé). Le contrat de `settleForResume` n'est donc plus lisible; à remettre au bon endroit avec la correction de I1.

**m6. Garde réseau: refus silencieux jusqu'au premier.** `src/reseau/garde.ts:60` journalise le premier refus par canal mais ne coupe rien: un invité d'une autre version sur un canal `latest` garde son dernier état valide pour toujours sans que l'hôte le sache (le compteur `rejected()` n'est lu que de son côté). `compatibilite.ts` est censé l'attraper à la connexion; à confirmer par un test « schéma d'un canal modifié, version de jeu identique ». Non vérifié ici.

## Idées

- `readSave` (`sauvegarde/format.ts:50`) est exemplaire; ajouter un test de bornes sur `data` énorme ou profondément imbriqué (valibot le parcourt entièrement avant tout refus) si les sauvegardes peuvent être importées d'ailleurs que du disque de Duo.
- `snapshotOf` renvoie `world` sans copie (`sauvegarde.ts:73`): acceptable tant que le SDK sérialise avant le pas suivant (commentaire à l'appui); un test qui appelle `step` entre `snapshotOf` et la sérialisation verrouillerait cette hypothèse.

## Ce qui est bien et ne doit pas bouger

- **Autorité de l'hôte**: l'invité n'envoie que `StepInput` et `Intent`; le joueur auteur est posé par l'hôte (`hote.ts:144`, `player: remote`), jamais lu dans le message. Aucune confiance dans un identifiant de joueur reçu.
- **Validation à l'entrée**: `GuestInputSchema` strict (`canaux.ts:76`, 16 commandes et 16 intentions au plus), `StepInputSchema` avec `moveX`/`moveY` bornés à [-1, 1] et `seq` entier, et la garde `garde.ts` qui revalide avec le vrai schéma et compte les refus.
- **Marche non triche**: `walkStep` (`deplacement.ts:112`) plafonne par `Math.min(1, length)` et dérive la direction du cap: une diagonale à 1,41 ne va pas plus vite.
- **Déterminisme**: aléa à graine d'état persisté chaque pas (`pas.ts:133`, `world.rng`), hachages maison (`prix.ts:111`, `promenade.ts:22`), pas d'horloge système dans `simulation`/`etat`/`sauvegarde`; README de `simulation` qui l'écrit; empreinte `fingerprint` pour les tests.
- **Sauvegarde**: `readSave` ne lève jamais, migrations en table avec garde de version (`format.ts:42`), refus nommés (`older-stage`, `newer`, `damaged`), texte joueur séparé (`textes.ts`), règle de l'invité différent posée et testée (`matchMembers`).
- **Règle des coupures**: `GameSystem.interrupt` avec les causes `pause` et `reload` (`systemes.ts:70`) évite que chaque système soit connu de la reprise.
- **File de commandes** (`file-commandes.ts`): doc de la « règle d'or » de prédiction, commandes écartées sans effet; bornes réglables dans `reglages.ts`.
- **Messages hors budget**: refusés et journalisés, jamais d'exception (`hote.ts:150`).

## Contrôle des constats

| Constat | Verdict | Raison |
|---|---|---|
| I1. La reprise d'un trajet ne rejoue pas l'horloge du voyage (`src/sauvegarde/reprise.ts:88`) | confirmé | La ligne 88 ajoute `clockHours * 60` sans lire `travel.arrival` ni passer par `addMinutes`/`advanceTripClock` (`voyage/index.ts:159-178`), `common.travel` est mis à `null` ligne 90 sans ajouter la destination à `progress.opened` (fait par `arrive`, ligne 190), et la remise à zéro n'est pas ligne 114 comme annoncé mais ligne 116 (`>= MINUTES_PER_DAY` donne `0`, pas un modulo). |
| Hypothèse « la sauvegarde en phase travel est possible » | confirmé (hypothèse levée) | `src/sauvegarde/declencheur.ts` ne contient aucune garde sur `phase`, et `tests/sauvegarde.test.ts:180-199` restaure explicitement un monde en `travel`; la gravité « important » tient. Reste non vérifié: quand le déclencheur écrit réellement pendant un trajet en jeu. |
| Test manquant (arrivées `at` et `sleep`) | confirmé | Le seul test de reprise en `travel` (`tests/sauvegarde.test.ts:180`) n'a pas de champ `arrival` et vérifie seulement `minutes > 14 h 05`, donc ni le jour, ni l'heure d'arrivée, ni `opened`. |
