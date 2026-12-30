# Le câble: prototype gris de S1 (2026-12-30)

Une seule question: un câble qui tire dans la main fait-il peur à deux, et les fait-il parler ? **Rien ici
n'y répond encore**: il faut des joueurs. La fiche fait foi:
`docs/jeux/jeu-1/refonte/combe-veilleuse/14-fiche-prototype-s1.md`. Captures: `prototype-s1/`, à côté.

Hors du jeu: aucun registre, aucun lieu et aucune entrée du jeu ne charge ce code.

## L'essayer

```sh
pnpm install
pnpm --filter @duo/la-petite-ligne-2 dev --open /src/interface/cable/demo/a-deux.html
```

« Ouvrir l'autre fenêtre », puis « Commencer » dans les deux. Les laisser côte à côte: une fenêtre cachée
est ralentie par le navigateur. Une seule a le clavier, donc chacune lit les touches des deux joueurs:

| Joueur                   | Marcher         | Maintenir (prendre, poser, garder) | Tirer un coup |
| ------------------------ | --------------- | ---------------------------------- | ------------- |
| 1, première fenêtre      | Q, D            | E                                  | Espace        |
| 2, fenêtre ouverte après | gauche, droite  | flèche du haut                     | Entrée        |

Le clic gauche maintenu vaut aussi pour la fenêtre où il est fait. Relâcher, c'est lâcher.
Son A: la machine de celui qui tient; son B: les deux (`?son=B`). Deux fenêtres d'un même ordinateur
partagent ses haut-parleurs: **A et B ne se distinguent vraiment que sur deux machines.**
Une fois la scène finie, la touche O montre à l'observateur la durée, le délai de la première prise, les lâchers.

## Où changer quoi

`reglages.ts`: toutes les valeurs. `textes.ts`: tous les textes. `horloge.ts`: ce que fait le câble à chaque
seconde. `moteur.ts`: les mains et le choix commun, chez l'hôte seul. `lecture.ts`: ce que chacun perçoit,
seule chose envoyée à l'invité. Écrans, sons et page: `src/interface/cable/`.

## Ce que la fiche ne tranche pas, et ce qui a été fait

- **« Maintenir devient plus dur »**: la main monte, l'image penche, la jauge se remplit, mais la touche reste
  la même et la poignée n'échappe jamais. Or la fiche jette le prototype si celui qui tient dit qu'il « ne
  faisait qu'appuyer »: c'est le risque principal.
- Les phrases du Cornet sont réparties entre les coups au jugé (`textes.ts`), et viennent lettre à lettre.
- Personne ne tient: pas de son, en A comme en B.
- Lâcher au choix final: la scène finit quand les deux ont les mains vides depuis 3 s. Un seul qui lâche
  peut reprendre.
- « Tirer un coup » demande que l'un tienne et que l'autre soit à portée, avec ou sans Cornet. Sans Cornet
  posé, personne ne lit la réponse.
- La montée du son est de 250 ms, 0,2 s après le début du geste, au même niveau pour tous les coups.

## Ce qui est mesuré

Par deux robots, jamais par des humains: `CABLE_MESURES=1 pnpm exec vitest run tests/cable-vues.test.ts
--disable-console-intercept`. « Rien à percevoir »: ni son, ni mouvement, ni texte, ni geste proposé (les
flammes ne comptent pas).

| Scène entière, coup rendu 2 s après l'ouverture du choix | Mesure                          |
| -------------------------------------------------------- | ------------------------------- |
| Durée totale                                             | 128,5 s                         |
| Rien à percevoir, celui qui tient                        | 72,5 s, dont 12,6 s d'affilée   |
| Rien à percevoir, celui qui pose le Cornet               | 69,1 s, dont 8 s d'affilée      |

Joueur seul: il garde la poignée, ses quatre lignes et la jauge; il perd tous les mots du Cornet, et le coup
ne se rend pas. Seul au Cornet, il n'a rien: « Poser le Cornet » ne s'affiche même pas.

Son rendu hors ligne dans Chromium: 3,06 dB sous l'ambiance, silence à zéro, montée en 250 ms.
**Pas mesurable ici**: la peur, l'envie de se parler, les tressaillements, et ce que rendent de vrais
haut-parleurs. Seuls les duos de la fiche le diront.

## Pour y jouer chez le client, par Duo (non fait)

1. L'accord du manager: publier rend le prototype visible dans le catalogue des deux machines.
2. Un paquet de jeu à part, copié de `games/_template`: jamais une entrée cachée de La Petite Ligne.
3. Son `duo-game.json`: identifiant, nom qui ne révèle rien, vignette grise, deux joueurs, hôte qui calcule.
4. Ses actions au manifeste (gauche, droite, maintenir, tirer): un seul jeu de touches, chacun a son clavier.
5. Y déplacer `simulation/cable` et `interface/cable`, avec leurs essais.
6. Remplacer `BroadcastChannel` par les messages du SDK, dans `a-deux.ts` seulement; `messages.ts` reste.
7. Prendre le rôle, l'horloge, le contexte audio et le volume donnés par le SDK.
8. Choisir A ou B chez l'hôte avant de commencer; décider que faire d'une coupure (lâcher, puis reprendre).
9. L'essayer dans le faux hôte de `packages/sdk-dev`, puis le publier avec `outils/publier-jeu.sh`.
10. Sur les deux machines: vérifier que le grave s'entend, que le son ne surprend pas, et le retirer après.

## Pas commencé (arrêt demandé par le client le 2026-12-30)

1. Les séances: trois duos au moins, observés comme le dit la fiche.
2. Une résistance qui demande plus que garder la touche, si les duos disent qu'ils « ne faisaient qu'appuyer ».
3. Le réglage fin: répartition des phrases du Cornet, poids des coups, force du son.
4. L'écoute sur de vrais haut-parleurs, et la comparaison de A et B sur deux machines.
5. Le paquet pour y jouer par Duo (les dix lignes ci-dessus).
