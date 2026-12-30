# L'audience: prototype gris de la manche 1 (2026-12-30)

**Verdict: en l'état, à ne pas produire.** Un poste joue, l'autre attend. Le prototype s'arrête là.

Hors du jeu: sa porte n'est dans aucun registre, aucun lieu ne le déclare, aucune quête ne s'en sert.
Tous ses textes sont des textes de travail.

- L'essayer: `pnpm dev`, puis `/src/interface/audience/demo/a-deux.html` (Q, D, E à gauche; flèches
  et Entrée à droite; `#robot`: deux robots; `?graine=3`; `?calme`: une question à la fois).
- La fiche: `donnees/_gabarits/audience.jsonc`. Contrôles: `fiche.ts`. Réglages: `reglages.ts`.
- Le tableau: `AUDIENCE_TABLE=1 pnpm vitest run tests/audience.test.ts --disable-console-intercept`.

## Ce qui est mesuré

40 manches de quatre questions, deux robots qui mettent à lire et à parler le temps d'un humain
(vitesses supposées, par caractère). Aucun humain n'y a joué.

| Duo                                               | Servies sur 4 | Durée | Refus | La barre attend | Le dossier attend |
| ------------------------------------------------- | ------------- | ----- | ----- | --------------- | ----------------- |
| vif                                               | 3,98          | 103 s | 0,2   | 75 %            | 31 %              |
| ordinaire                                         | 3,98          | 119 s | 0,4   | 72 %            | 26 %              |
| lent                                              | 3,83          | 160 s | 1,3   | 63 %            | 18 %              |
| ordinaire, muet                                   | 3,25          | 121 s | 5,8   | 61 %            | 0 %               |
| ordinaire, une question à la fois, sans lassitude | 4             | 127 s | 0,3   | 78 %            | 30 %              |
| le même, muet                                     | 4             | 123 s | 3,2   | 77 %            | 0 %               |

Ce n'est pas un réglage: avec six questions, une toutes les 8 s et 25 s de patience, un duo ordinaire
fait encore attendre la barre 51 % du temps.

## Ce qui tient

- Deux indices croisés (la question d'un côté, la feuille du siège de l'autre). Sous forte pression
  (six questions, 25 s de patience), parler sert vraiment: 5,3 servies, contre 2,1 pour un duo muet.
- Une ligne montrée à la fois: assez court pour se lire debout.

## Ce qui ne tient pas

- La barre écoute, répète, porte. Elle ne cherche rien et ne décide presque rien.
- Sans pression, se taire suffit: on essaie les papiers l'un après l'autre et tout finit par passer.
- La lassitude, seul ressort comique de la barre, n'apparaît pas une fois dans la manche regardée.

## Piste, non essayée

Trois papiers de chaque côté de la cloison, et une réponse faite de **deux** lignes, une de chacun:
« Séance levée à 22 h 15 » et « Reçu à 23 h 40 ». Le siège ne juge que la paire, sans dire laquelle
cloche. Les deux cherchent en même temps, se taire ne suffit plus, et les mauvaises paires peuvent
faire rire. À essayer en gris avant toute production.
