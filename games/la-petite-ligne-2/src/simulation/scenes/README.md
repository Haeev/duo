# Scènes

Une scène (`donnees/lieux/<lieu>/scenes/<id>.json`, schéma `src/donnees/schemas/scene.ts`, gabarit `donnees/_gabarits/scene.jsonc`) est une suite de temps (`beats`): `say` (réplique, émotion, onomatopée, pour les deux ou un rôle), `walk`, `emote`, `camera` (suggestion), `fade`, `wait`, `await` (action attendue, une partie par rôle), `effects`.

- Lancement: effet `play_scene` d'une étape, ou déclencheur de monde (`trigger`: heure `at` avec un retard permis, conditions `when`, `once` ou `daily`). Une scène `together` attend que les deux soient réunis; une scène lancée pendant une autre attend en file (4 au plus).
- `lecteur.ts` (hôte): l'état tient dans `common.story.scene` (temps en cours, rôle `a`, lectures, parties faites, caméra, fondu); il part chez l'invité et se sauvegarde, d'où la reprise exacte après une reconnexion. Seuls les besoins sont figés, tant qu'elle se joue (`tenue.ts`: jamais pendant qu'elle attend quelqu'un ailleurs, ni si son geste est délaissé); l'horloge avance: une réplique passe quand chaque joueur concerné l'a lue, ou `soloReadSeconds` après la lecture du premier (`readAt`: l'autre a toujours ce délai pour finir), et jamais après `maxLineSeconds`. Changer de lieu abandonne la scène sans la compter vue si son déclencheur peut la rejouer; lancée par une étape, elle attend le retour.
- `attente.ts`: une seule scène se joue à la fois, mais celle qui attend une venue (« allez à la remise »), ou un geste délaissé (personne sur place depuis `SCENE_WAITING.idleSeconds`), cède la place à une scène prête. Elle se range dans `common.story.paused` (temps, rôles et parties faites gardés, sauvegardés) et revient quand la place est libre ou qu'un joueur arrive à son rendez-vous. Une attente dont l'heure est passée s'efface: son déclencheur la rejouera à l'heure. Test: `tests/scenes-en-attente.test.ts`.
- `walk`: l'habitant s'arrête en face des joueurs s'il les rejoint (`stageSpot`), les contourne sans les traverser (`detourAround`), et presse le pas quand sa marche dépasserait `walkBudgetSeconds` (`SCENE_STAGING`, `reglages.ts`): personne n'attend longtemps une réplique. Test: `tests/arrivee.test.ts`.
- Scène à deux asymétrique: `roles` nomme les deux rôles; `a` revient au joueur qui la lance, `b` à l'autre; `say.to` et `await.parts[].role` les visent.
- `lecture.ts` (interface et rendu, sur les deux machines): `sceneView` donne la réplique accordée, si elle s'adresse au joueur, ses consignes, la caméra suggérée et le fondu.

- Gestes (scène à deux rôles): une partie d'`await` peut porter `gesture` (`hold`: tenir la touche d'action `seconds`; `press`: l'appuyer; `stand`: rester `seconds` au point), lu chez l'hôte sur `act` des commandes et la position. `together` (s) sur l'attente: les gestes doivent réussir en même temps, à ce délai près; sinon chacun est acquis une fois réussi. L'avancement est dans `common.story.scene.gestures` (part chez l'invité); `sceneView` donne `hints[].gesture` (`progress` de 0 à 1, `down`) et `together`.
- Recette: dans la scène (copiée de `donnees/_gabarits/scene.jsonc`), une partie par rôle avec `gesture` et `done: []`, plus `together` si c'est à faire ensemble. Test: `tests/manques-histoire.test.ts`.

Événements: `scene_started`, `scene_beat` (chaque temps, même instantané), `scene_gesture` (`start`, `stop`, `expired`, `done`, `lost`, par partie et par joueur), `scene_ended` (`completed`). Intention: `scene_next`.

- `distribution.ts`: tant qu'une scène se joue, ceux qui y parlent ou y marchent ne suivent plus leur planning (`habitants/index.ts` lit `sceneHold`); ils le reprennent à la fin. Une scène qui attend encore les joueurs, ou délaissée, ne retient personne. Règle de données: à chaque réplique, celui qui parle est à moins de 12 m d'un joueur; sinon un temps `walk` l'amène (`tests/scenes-voix-presentes.test.ts` joue toutes les scènes à déclencheur).
- Temps `train` (`trains.ts`): la scène fait entrer en gare la rame d'un événement (`arrive`), l'attend (`wait`), la renvoie (`leave`). Sans `leave`, elle part à la fin de la scène, ou quand le fait `while` n'est plus vrai. Un événement `called` ne sert qu'à décrire une telle rame. Test: `tests/scenes-trains.test.ts`.
- Geste `choose` (« choisir »): options, bonne réponse et effets des erreurs dans les données; touches 1 à 4 (`choiceTakesKeys`, intention `scene_choose`). L'autre joueur ne reçoit que l'effet qu'il voit. Test: `tests/scenes-choisir.test.ts`.
- L'invité ne reçoit pas les scènes rangées, la file ni qui retient la rame (`reseau/tranches.ts`): la tranche « commun » tient son budget au pire (`tests/tailles.test.ts`).
- Pendant un geste demandé, la touche d'action ne vise rien d'autre (`gestureTakesKey`, lu par `entrees/commandes.ts`).

## Attendre, abandonner, revenir

- Sur place: à son rendez-vous, à moins de `stageRadius` d'un point de la scène, ou en plein geste. Personne sur place depuis `idleSeconds`: la scène cède la place à une autre et rend ses acteurs à leur planning.
- Une scène à heure ou de fête s'abandonne quand son heure (ou sa fête) est passée et que personne n'est sur place depuis `idleSeconds`, comptées au plus tôt de la fermeture, partie acquise ou non, attente à rendez-vous ou simple geste. Un joueur encore dans le secteur du déclencheur (son rayon, `nearbyRadius` au moins) la garde `nearbyMinutes` de plus; un joueur sur place, `onStageMinutes`; un geste tenu, tant qu'il l'est. Elle le dit aux deux (`scene_ended` avec `missed`; texte: `interface/histoire/manquee.ts`), et son déclencheur la rejoue. Jamais après des effets.
- Ces présences ne se sauvegardent pas: une partie rouverte les compte depuis son premier pas.
- Un geste « appuie » veut un appui commencé au rendez-vous, jugé chez l'hôte pas à pas (`readActKeys`): une touche tenue depuis plus loin, ou depuis la réplique d'avant, ne vaut rien. Une commande devinée (`guessed`) garde l'état de la touche.
- Une clôture de fête exige son ouverture du jour (`scene_seen` avec `today`), et l'étape finale une clôture au moins aussi récente que l'ouverture (`since`).
- Un geste sans lieu (`done` vide) se fait au dernier rendez-vous de son rôle; ailleurs il ne compte pas et la consigne montre où revenir.
- `scene_next` et `scene_choose` disent quel temps montrait l'écran (`at`): l'hôte écarte celles d'un temps passé.
- Partie rouverte: les acteurs que la scène avait menés à leur place y restent.

## Reprise d'une partie 0.24.0 (`reprise.ts`)

Les rames appelées par les scènes n'existaient pas: au premier pas, celle qu'une scène en cours a annoncée, ou que son fait retient, est remise à quai. Cas laissé tel quel (AR04, accepté le 2026-12-28): une partie fermée en plein concert du quai garde Rosalie à quai, au plus jusqu'au samedi suivant, 14 h 40. Rien n'est bloqué; faire repartir la rame demanderait de la recréer, et elle fermerait la voie à la draisine.
