# L'audience: prototype gris du conseil, manche 1 (2026-12-30)

**Verdict: la forme tient à deux; ce n'est pas encore un jeu de mains.** Les deux postes travaillent
et ont besoin l'un de l'autre, sauf sur la question 6. Mais on y lit la moitié du temps, et un joueur
lent fait attendre l'autre plus de 30 s dans les quatre variantes. Le prototype s'arrête là.

Hors du jeu: sa porte n'est dans aucun registre, aucun lieu ne le déclare, aucune quête ne s'en sert.
Cahier: `docs/jeux/jeu-1/refonte/hautefonte/13-fiche-prototype-conseil.md` (elle fait foi, et
contient des secrets du chapitre).

## L'essayer

`pnpm dev`, puis deux fenêtres du même navigateur, côte à côte:

- l'hôte: `/src/interface/audience/demo/conseil.html?role=hote&variante=une` (`#robot`: deux robots);
- l'invité: la même adresse avec `?role=invite`. Il ne reçoit que sa vue.

ZQSD: marcher. E: prendre, poser, souffler. Gauche et droite: changer de cornet. Haut et bas: choisir
la phrase, lever ou baisser le pouce. Entrée: confirmer. F: faire signe. `&graine=3` change l'ordre
des choix. À la fin: ce qui a été réussi, les voix devinées, la plus longue attente de chacun.

**Changer les textes**: tout est dans `donnees/_gabarits/audience.jsonc`, le juste en premier. Rien à
toucher au code. Le contrôle refuse deux choix identiques et une phrase qui se voit à sa longueur.

## Les quatre variantes

- `une`: une question à la fois.
- `deux`: les questions 1 et 2 ensemble.
- `apartes` (lecture de Midi pile, à confirmer par l'histoire): 4 et 6 en même temps, chacun tient le
  pupitre de l'une et la salle de l'autre.
- `paire`: une à la fois, mais le siège dit seulement que les deux moitiés ne vont pas ensemble.

## Ce qui est mesuré

Par des robots, jamais par des humains: 24 manches par ligne, vitesses de lecture et de parole
supposées. Refaire les tableaux: `AUDIENCE_TABLE=1 pnpm vitest run tests/audience.test.ts
--testTimeout 90000 --disable-console-intercept`.

Plus longue attente d'affilée sans rien d'utile à faire (écouter un autre siège compte comme une
attente), en secondes, pire des 24 manches: joueur 1 / joueur 2.

| Variante | Deux ordinaires | Joueur 2 très lent | Joueur 1 dicte tout |
| -------- | --------------- | ------------------ | ------------------- |
| une      | 13 / 14         | **35** / 7         | 8 / 16              |
| deux     | 13 / 13         | **38** / 7         | 8 / 15              |
| apartes  | 12 / 12         | **48** / 10        | 7 / 14              |
| paire    | 4 / 5           | **35** / 4         | 4 / 7               |

Où passe le temps, deux joueurs ordinaires, une question à la fois:

| Poste   | Lit  | Parle | Réfléchit | Marche | Attend |
| ------- | ---- | ----- | --------- | ------ | ------ |
| pupitre | 54 % | 15 %  | 9 %       | 2 %    | 20 %   |
| salle   | 46 % | 12 %  | 9 %       | 24 %   | 10 %   |

Chacun a-t-il besoin de l'autre ? « Seul » devine avec les taux des douze lecteurs neufs de la session
principale (des modèles, pas des humains); « à deux » reçoit l'indice et se trompe 12 % du temps
(supposé). 200 manches, `une`. L'attente est le temps entre la fin de ses propres lectures et l'indice.

| Question | Juste du premier coup, seuls | À deux | Le pupitre attend l'indice | La salle attend l'indice |
| -------- | ---------------------------- | ------ | -------------------------- | ------------------------ |
| 1        | 10 %                         | 81 %   | 0,2 s                      | 8 s                      |
| 2        | 0 %                          | 86 %   | 7,7 s                      | 3,4 s                    |
| 4        | 21 %                         | 91 %   | 6,4 s                      | 2,4 s                    |
| 6        | **100 %**                    | 100 %  | 7,9 s                      | 1,8 s                    |

## Ce qu'on en retient

- À chaque question, chacun dit une chose utile à l'autre: 3 à 6 s de parole par indice.
- La question 6 se joue seul: ses textes sont à récrire (ceux d'une moitié au moins).
- Joueur lent: l'autre dépasse le seuil de 30 s partout, surtout en apartés. Écouter les autres sièges
  ne suffit pas: une phrase chacun, et tout est entendu dès la première question.
- `deux` et `apartes` ne raccourcissent presque pas la manche et allongent l'attente du premier indice.
- `paire` a les attentes les plus courtes entre joueurs égaux: à la minute libre, les deux moitiés sont
  à refaire. Dans les autres, seul celui qui s'est trompé de moitié a du travail.
- L'aide à 40 et 80 s compte aussi pour celui qui attend l'indice: elle peut lui écarter un faux alors
  que c'est l'autre qui cherche. À préciser dans la fiche.
- Un joueur peut dicter: l'autre lui lit ses choix à voix haute et obéit. Rien dans la forme ne
  l'empêche, et la manche se gagne aussi bien (166 s au lieu de 147).
- Au pupitre, les mains font peu: la molette et trois phrases.

## Le témoin

Un premier essai (`ef5d2391f`: une barre et un dossier séparés par une cloison) a été abandonné: la
barre attendait 72 % du temps, 51 % au mieux de tous les réglages essayés, et un duo muet servait
3,25 questions sur 4 contre 3,98 en se parlant.
