# Quêtes (suites, actes, étapes)

Une suite (`donnees/lieux/<lieu>/quetes/<id>.json`, schéma `src/donnees/schemas/quete.ts`, gabarit `donnees/_gabarits/quete.jsonc`) a des actes joués l'un après l'autre; dans un acte, une étape s'ouvre quand ses étapes `after` sont franchies (absent: la précédente; `[]`: en parallèle). La progression est commune: une étape franchie par l'un l'est pour les deux. Une étape `together` attend que les deux joueurs soient réunis; les autres se font seul.

- `moteur.ts`: ouverture (`requires` ou effet `open_quest`), étapes ouvertes, passage d'une étape (effets `onStart` à l'ouverture, `onDone` au passage, objets `deliver` remis), fin de suite, suivi (`quest_track`). État: `progress.quests[<suite>]` (`passed`: étapes franchies; `chapter`, `step`: la ligne affichée).
- `conditions.ts`: conditions des règles communes (`regles/conditions.ts`, réutilisé) plus celles de l'histoire: `deliver` (on parle à l'habitant en tenant les objets), `reach` (point de la carte, un ou les deux), `talked` (dialogue affiché, au nœud donné), `together`, `posture` (assis ou couché sur un meuble du lieu, un ou les deux), `scene_seen`, `quest_step`.
- `deliver`, `item_in_bag` et `take_item` acceptent la belle qualité d'une récolte (`regles/belle-qualite.ts`, lue dans `qualities` de la culture): des radis croquants valent des radis, les simples partent d'abord.
- Une étape ouverte réécrit au besoin les faits de son ouverture (`remember` de `onStart`): changer l'ordre des étapes ne coupe pas une sauvegarde d'avant.
- Un don d'histoire se donne une fois: le bloc qui donne écrit un fait, le `when` du dialogue l'exclut, et l'étape attend ce fait plutôt que la dernière réplique. Exemple: `odette-graines`. Un don d'étape `deliver` va dans son `onDone`. Contrôles et exceptions: `valider-dialogues.ts`; test: `tests/valider-dialogues.test.ts`.
- « Va dormir » s'écrit `days_since` sur le fait d'ouverture de l'étape, `atLeast: 1`: une sieste ne suffit pas.
- Scène à heure fixe avant l'aube, avec un `reach`: le coucher à deux réveille le duo `STORY.wakeBeforeMinutes` avant `trigger.at` (`scenes/reveil.ts`). Garder `at` dans le déclencheur; un `time_is` en plus ne gêne pas. Étape qu'on finit « quand on voudra » (le départ): `"alarm": "asked"`, le réveil ne sonne alors que mis au lit par la brique `alarm`, une nuit à la fois.
- `effets.ts`: effets communs (`regles/effets.ts`, réutilisé) plus `unlock_zone`, `villager_arrives`, `open_quest`, `play_scene`, `travel_to`.
- `travel_to` (lieu, `ending` facultatif): départ des deux en train une fois la scène en cours finie (`voyage/`). Vers un lieu absent du jeu, l'écran de fin de chapitre `ending` (`id` unique dans le lieu, `title`, `lines`) s'affiche: état `common.story.ending`, lecture `chapterEndView`, intention `chapter_end_close` (chacun ferme le sien). Le validateur exige `ending` quand le lieu n'existe pas.
- `saga` (facultatif) d'une suite: `{ id, title, act }`, les suites d'une même histoire au carnet (`journal`: champ `saga`). Le validateur veut un même titre et un acte par suite.
- `faits.ts`: zones ouvertes (`isZoneOpen`), habitants arrivés (`hasArrived`), scènes vues; ce sont des faits de la mémoire (`zones.<lieu>.<zone>`, `habitants.<lieu>.<habitant>`, `scenes.<lieu>.<scène>`). Le déplacement, le rendu et la présence des habitants lisent ces fonctions.
- `lecture.ts` (interface): `journal` (carnet), `stepText` (notification « Étape franchie »), `seenScenes` (scènes à relire), `glanceTarget` (coup d'œil de 3 s: point ou habitant visé par la suite suivie du joueur).
- `valider.ts`: branché dans `donnees/valider.ts`; refuse toute suite qui peut se bloquer (voir l'en-tête du fichier).
- `reglages.ts`: rayons, délais, vitesses (à migrer dans `reglages.json`).

Événements: `quest_opened`, `quest_step_done` (`by`: le joueur dont le geste l'a remplie, `null` sans auteur; `auteurs.ts`). Qui a remis les objets d'une étape `deliver`: `deliveredBy` de `faits.ts`, `quest_done`, `chapter_ended`. Intentions: `quest_track`, `chapter_end_close`. Le système n'évalue que les suites du lieu où l'on joue, tous les `checkEveryTicks` pas.

## Décision à deux (recette)

1. L'étape la déclare: `"decision": { "id": "<décision>", "options": ["<a>", "<b>"] }`, et l'attend: `"done": [{ "type": "decision_is", "decision": "<décision>", "state": "agreed" }]`.
2. Un dialogue du lieu offre chaque option: `"effects": [{ "type": "choose", "decision": "<décision>", "option": "<a>" }]`.
3. Après le choix, un nœud `branch` sur `decision_is`: `agreed` (avec `option`: la suite), `split` (le texte invite à se mettre d'accord), sinon une réplique d'attente.
4. La décision n'est prise que si les deux choix concordent; avant, chacun peut changer d'avis; prise, elle ne bouge plus (`decisions.ts`).
5. État: trois faits de la mémoire (`decisions.<id>.j0`, `.j1`, `decisions.<id>`), donc sauvegardés et transmis sans rien ajouter. Événement `decision_changed` (`waiting`, `split`, `agreed`), annoncé par l'interface. Tant qu'elle est ouverte et que l'un a choisi, un rappel durable (bandeau du HUD, ligne en tête de l'onglet Quêtes) la nomme par le titre de la suite, avec les mots du choix de chacun et l'habitant à qui répondre, tirés du dialogue qui l'offre (`decisionReminders` de `lecture.ts`, `interface/rappel-decision.ts`). Au comptoir tenu, ce dialogue reste « Parler » tant qu'il attend la réponse du joueur.
6. Le chargement refuse une décision sans accord attendu, une option qu'aucun dialogue n'offre, un `choose` vers une décision inconnue.
7. Exemple livré: `la-baronne.json` et `achille-decision.json`. Test court: `tests/decision-a-deux.test.ts`.
8. Tradition rejouée chaque année: `"reopens": ["<événement du lieu>"]` dans `decision`. Au début de chaque occurrence de l'événement (`monde/index.ts`), la décision prise passe dans `decisions.<id>.precedente` et les choix s'effacent (`reopenDecision`); `decision_is` à l'état `last` (avec `option`) lit l'an dernier. Le dialogue qui l'offre se tait une fois l'accord pris: `{ "type": "not", "condition": { "type": "decision_is", "decision": "<id>", "state": "agreed" } }` dans son `when`; l'étape ne doit donc pas attendre ce dialogue par `talked` (fermé juste après le vote, il ne se rejoue plus): l'accord suffit. Exemple: les quatre fêtes d'Aubrune. Test court: `tests/agenda-evenements.test.ts`.

Événement `reward_given`: récompenses qui ne sont pas des objets (`regles/recompenses.ts`).
