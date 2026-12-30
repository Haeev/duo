# Entrées (lot L2)

Du clavier vers `StepInput` (déplacement tourné par la caméra, dans le repère du monde) et vers les intentions. Touches lues par position (`duo-game.json`), libellés par `duo.input.keyLabel`. Le déplacement est au clavier seul.

- `commandes.ts`: `createControls({ input, view, cameraYaw })`, à appeler une fois par pas. `cameraYaw()` est le lacet affiché de la caméra en radians, fourni par le rendu (L4): 0 quand le haut de l'écran regarde le nord de la carte (y décroissant), positif quand la vue tourne vers l'est (à PI/2, le haut de l'écran regarde l'est). `worldMove` fait la conversion, testée dans Node.
- `cible-montree.ts`: la cible que l'écran montre, que l'appui nomme (`act.target`). Un objet au sol qui vient de disparaître de l'écran reste nommé `gestures.pickGraceSeconds`: l'hôte (`briques/appui.ts`) agit sur la cible nommée ou refuse, jamais sur une autre.
- Provisoire, jusqu'à l'interface (L7): Espace referme un dialogue ouvert; Entrée sur le quai monte dans le train ou en redescend.
- `repere-essai.ts`: repères dessinés sur le plan 2D du socle (cap, cible et verbe, quai, objets au sol, voyage). À supprimer avec `plateforme/ecran-socle.ts`.

## Quand la vue s'éteint: ce que deviennent les touches

| Ce que voit le joueur                                                | Marche et caméra | Barre (1 à 5, suivante, ranger) | Action (Espace)                       |
| -------------------------------------------------------------------- | ---------------- | ------------------------------- | ------------------------------------- |
| Noir d'ouverture, de départ ou d'arrivée (`veiled`)                  | arrêtées         | retenue                         | retenue, joue à la lumière si récente |
| Fondu d'une porte ou de la nuit, tant qu'on ne voit rien (`passing`) | arrêtées         | retenue                         | oubliée                               |
| Champ de saisie (note, prénom)                                       | au champ         | au champ                        | au champ                              |

Pourquoi l'action est oubliée à une porte: elle visait la vue d'avant. Rejouée à la lumière, elle ferait ressortir par la porte d'en face, ou se recoucher. Un appui ne consomme et n'agit jamais par surprise. On est sans contrôle 0,30 à 0,33 s par porte (60 et 30 images par seconde), pour un fondu de 0,4 s, et 0,7 s la nuit, pour un fondu de 1,6 s (tant que l'image garde moins du quart de sa lumière, `sleepFade.readable`); l'interface ne se ferme pas. Plafonds: `tests/rendu/coupures-moteur.test.ts`. Le filtre des champs de saisie est celui du SDK (`isTypingTarget`), le seul.

La file du noir (`retenue-au-noir.ts`) garde l'ordre des touches. Une action n'en part que si l'on sait encore avec quel objet (une touche de la barre trop vieille l'emporte avec elle), sur la cible qu'elle visait, et jamais pour manger un plat en main qu'aucune bulle n'a proposé, sauf s'il vient d'être choisi à la barre. « Espace puis 2 » avec un outil: l'objet 2 attend la fin du coup. Essais: `tests/file-des-touches.test.ts`.
