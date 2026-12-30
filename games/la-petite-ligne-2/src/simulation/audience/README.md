# L'audience: prototype gris du conseil, manche 1 (2026-12-30)

**Verdict: la forme tient à deux; ce n'est pas encore un jeu de mains.** Avec les questions refaites,
chacun a besoin de l'autre et les deux postes travaillent. Mais on y lit la moitié du temps, et un
joueur très lent fait attendre l'autre 50 à 77 s selon la variante, au lieu de 30. Le prototype
s'arrête là: le reste se juge à deux, avec de vraies personnes.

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

Par des robots, jamais par des humains. Supposés: les vitesses de lecture et de parole, et 12 % de
choix ratés malgré l'indice. Refaire les tableaux (quelques minutes): `AUDIENCE_TABLE=1 pnpm vitest
run tests/audience.test.ts --testTimeout 390000 --disable-console-intercept`.

**Plus longue attente d'affilée** sans rien d'utile à faire, en secondes, pire de 24 manches,
joueur 1 / joueur 2. Écouter un autre siège compte comme une attente. Seuil de la fiche: 30.

| Variante | Deux ordinaires | Joueur 2 très lent | Joueur 1 dicte tout |
| -------- | --------------- | ------------------ | ------------------- |
| une      | 15 / 18         | **47** / 9         | 10 / 23             |
| deux     | 15 / 18         | **74** / 9         | 10 / 23             |
| apartes  | 14 / 18         | **51** / 14        | 9 / 22              |
| paire    | 8 / 7           | **47** / 6         | 6 / 5               |

**Où passe le temps**, question ouverte, deux joueurs ordinaires, variante `une`:

| Poste   | Lit  | Parle | Réfléchit | Marche ou tourne la molette | Attend |
| ------- | ---- | ----- | --------- | --------------------------- | ------ |
| pupitre | 47 % | 16 %  | 7 %       | 4 %                         | 25 %   |
| salle   | 50 % | 10 %  | 7 %       | 20 %                        | 13 %   |

**Chacun a-t-il besoin de l'autre ?** « Seuls »: chaque moitié devine au taux des essais à
l'aveugle de la session principale (des modèles, pas des humains). 200 manches, `une`. L'attente va de
la fin de ses propres lectures à l'arrivée de l'indice.

| Question | Paire juste du premier coup, seuls | À deux | Le pupitre attend l'indice | La salle attend l'indice |
| -------- | ---------------------------------- | ------ | -------------------------- | ------------------------ |
| 1        | 0 %                                | 81 %   | 0,7 s                      | 9,4 s                    |
| 2        | 15 %                               | 75 %   | 10,9 s                     | 3,8 s                    |
| 4        | 0 %                                | 81 %   | 11 s                       | 2,3 s                    |
| 6        | 0 %                                | 80 %   | 1,9 s                      | 6,9 s                    |

**Allers et retours jusqu'à la bonne paire**, si on laisse rejouer sans limite (la fiche n'accorde
qu'une reprise), 200 manches:

|                                           | Duo qui se parle           | Duo muet                    |
| ----------------------------------------- | -------------------------- | --------------------------- |
| le siège dit quelle moitié manque (`une`) | 1,2 à 1,3 essai, 4 au pire | 2,2 à 2,3 essais, 4 au pire |
| le siège juge la paire (`paire`)          | 1,2 à 1,3 essai, 5 au pire | 9 à 10 essais, 56 au pire   |

Le duo muet de `paire` retire au sort: un duo méthodique épuiserait les neuf paires en neuf essais.

## Ce qu'on en retient

- À chaque question, chacun dit une chose utile à l'autre: 3 à 6 s de parole par indice.
- **La réplique d'erreur redonne l'indice à voix haute** (« je vous avais demandé un imprimé »): après
  elle, plus besoin de l'autre. Un duo muet manque tout au premier passage, puis réussit presque
  toujours à la reprise: environ 2,3 questions gagnées sur 4 sans un mot. Pour l'éviter, dire la
  réplique d'une moitié au joueur de l'autre moitié seulement. Non essayé.
- Pour un duo qui se parle, `paire` ne coûte presque rien de plus et raccourcit l'attente: à la
  minute libre, les deux moitiés sont à refaire. Dans les autres, un seul des deux a du travail.
- Joueur très lent: le seuil est dépassé partout, surtout avec `deux`. Écouter les autres sièges ne
  suffit pas: une phrase chacun, tout est entendu dès la première question.
- `deux` et `apartes` ne raccourcissent presque pas la manche et retardent des indices.
- L'aide à 80 s vise la moitié qui n'a pas bougé, même si elle n'attend que l'indice de l'autre: elle
  peut donc aider le mauvais joueur. À préciser dans la fiche.
- Un joueur peut dicter: l'autre lui lit ses choix et obéit. Rien ne l'empêche, et la manche se gagne
  aussi bien (194 s au lieu de 178).
- Au pupitre, les mains font peu: la molette et trois phrases.
- L'Indicateur sert aux questions 1 et 2: ouvertes ensemble, il n'est qu'une fois sur la table et vaut
  pour les deux sièges.

## Le témoin

Un premier essai (`ef5d2391f`: une barre et un dossier séparés par une cloison) a été abandonné: la
barre attendait 72 % du temps, 51 % au mieux de tous les réglages essayés, et un duo muet servait
3,25 questions sur 4 contre 3,98 en se parlant.
