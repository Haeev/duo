# Appuis perdus de l'invité: traces du 2026-12-29

Pour le lot qui tient l'appui de l'invité (KF04, KF07). Relevé pendant Midi pile, tranche 3, sans
toucher à `file-commandes.ts` ni à la brique d'appui.

## Ce qu'il faut retenir

- **En navigateur, ici: 39 appuis perdus sur 402** quand l'invité appuie dès que son écran le montre
  arrêté. Ce sont les conditions du rendu logiciel de la machine d'essai: huit images par seconde et
  près d'une seconde entre une touche de l'invité et l'hôte. Ce ne sont pas celles d'un réseau local.
- **Au banc, à 50 ms de liaison: 0 perdu sur 600** (vrai hôte, vrai invité, prédiction comprise, sans
  navigateur), de 7 à 60 images par seconde, gigue de 30 ms et à-coups de 200 à 300 ms compris. Écart
  entre l'écran de l'invité et l'hôte: 13 cm au plus.
- **La cause en une phrase**: quand les commandes de l'invité mettent une demi-seconde ou plus à
  arriver, et irrégulièrement, sa place prédite et sa place chez l'hôte s'écartent, et l'hôte juge
  l'appui depuis la sienne, trop loin ou à côté du meuble.
- Le détail du mécanisme n'est pas établi. Sur cette liaison, ne plus deviner de pas (`guessTicks` à 0) aggrave les pertes, et garder plus de commandes en attente (`maxBuffered` à 60) n'y change rien
  de net.

## Au banc: ce qui fait perdre un appui

Script de mesure non versionné. Une marche entre les tables ouvertes, un appui 150 ms après l'arrêt à l'écran, jugé sans être joué.

| Liaison (ms) | Gigue (ms) | Images par seconde        | Appuis | Perdus | Écart au pire (m) |
| ------------ | ---------- | ------------------------- | ------ | ------ | ----------------- |
| 50           | 0 et 30    | 7 à 60, cinq cadences     | 600    | 0      | 0,13              |
| 1            | 0          | hôte 4 à 5, invité 60     | 60     | 1      | 0,11              |
| 100          | 0          | 7 à 10                    | 40     | 0      | 0,00              |
| 400          | 0          | 7 à 10                    | 40     | 0      | 0,27              |
| 100          | 0 à 600    | 7 à 10                    | 40     | 4      | 0,32              |
| 400          | 0 à 600    | 7 à 10                    | 40     | 14     | 0,79              |
| 400          | 0 à 600    | 7 à 10, à-coups de 300 ms | 40     | 14     | 0,80              |

Les deux dernières lignes ressemblent au navigateur d'ici: même retard, mêmes écarts. Une première
série de chiffres, faite sans la prédiction de l'invité, était fausse et n'est pas reprise.

## Les 39 appuis perdus en navigateur

Onze services (G-1, H-1 à H-5, K-1 à K-5), sans l'aide partagée. « Commande »: le numéro avec lequel
l'appui est parti. « Au-delà de la portée »: positif, l'hôte voyait l'invité trop loin; négatif, à
portée mais tourné ailleurs, ou la proposition avait changé (`late`). « Muet »: aucun refus envoyé, la
bulle ne clignote pas. « Aucune »: entre l'arrêt et l'appui, l'écran de l'invité s'était recalé et ne
montrait plus la cible. Les deux cas du matin (relevés D-3 et D-6) n'ont ni la place de l'invité ni
le refus: ils ne sont pas repris.

| N°  | Essai, seconde | Geste                     | Commande | Écran de l'invité (x ; y ; cap) | Hôte au jugement       | Écart (m) | Au-delà de la portée (m) | Cible envoyée | Refus              |
| --- | -------------- | ------------------------- | -------- | ------------------------------- | ---------------------- | --------- | ------------------------ | ------------- | ------------------ |
| 1   | G-1, 145.3 s   | serve (table-5)           | 4512     | 10.86 ; 521.66 ; 2.36           | 11.07 ; 521.45 ; 2.36  | 0.30      | +0.01                    | table-5       | too-far            |
| 2   | G-1, 200.8 s   | take-order (table-3)      | 6179     | 14.32 ; 518.31 ; -1.57          | non relevée            | -         | -                        | table-3       | muet               |
| 3   | G-1, 219.3 s   | take-order (table-3)      | 6730     | 14.57 ; 518.61 ; -1.57          | non relevée            | -         | -                        | aucune        | muet               |
| 4   | G-1, 230.8 s   | pick-plate (passe-plat)   | 7077     | 18.07 ; 520.55 ; 0.79           | 18.07 ; 520.55 ; 0.79  | 0.00      | -0.27                    | passe-plat    | late               |
| 5   | H-1, 170.3 s   | clear (table-5)           | 5263     | 10.52 ; 521.25 ; 2.36           | 10.87 ; 520.94 ; 2.36  | 0.47      | +0.17                    | table-5       | too-far            |
| 6   | H-1, 189.1 s   | serve (table-6)           | 5828     | 14.69 ; 521.24 ; 3.14           | 14.65 ; 521.17 ; 3.14  | 0.07      | -0.15                    | table-6       | muet               |
| 7   | H-2, 128.9 s   | pick-plate (passe-plat)   | 3984     | 20.46 ; 519.55 ; 2.36           | 20.74 ; 518.99 ; 2.36  | 0.63      | +0.05                    | aucune        | muet               |
| 8   | H-2, 196.7 s   | serve (table-6)           | 6019     | 14.41 ; 521.51 ; 3.14           | 14.36 ; 521.51 ; 3.14  | 0.06      | -0.60                    | table-6       | muet               |
| 9   | H-3, 30.0 s    | start-dish (cuisiniere-2) | 1075     | 24.48 ; 517.68 ; 0.00           | 22.80 ; 517.68 ; 0.00  | 1.69      | +1.00                    | cuisiniere-2  | too-far            |
| 10  | H-3, 96.3 s    | wash (plonge)             | 3060     | 21.01 ; 518.43 ; 3.14           | 21.68 ; 518.43 ; 3.14  | 0.67      | +0.48                    | aucune        | muet               |
| 11  | H-3, 139.6 s   | serve (table-5)           | 4347     | 10.90 ; 521.61 ; 2.36           | 11.09 ; 521.16 ; 2.36  | 0.48      | +0.17                    | aucune        | muet               |
| 12  | H-3, 228.7 s   | set (table-3)             | 7023     | 14.64 ; 518.76 ; -2.36          | 15.11 ; 518.76 ; -2.36 | 0.47      | +0.15                    | aucune        | muet               |
| 13  | H-3, 240.5 s   | serve (table-6)           | 7373     | 14.98 ; 521.66 ; 3.14           | 15.60 ; 521.52 ; 3.14  | 0.63      | +0.47                    | aucune        | muet               |
| 14  | H-4, 81.4 s    | start-dish (cuisiniere-3) | 2571     | 24.08 ; 519.46 ; 0.00           | 23.69 ; 519.46 ; 0.00  | 0.39      | +0.19                    | aucune        | muet               |
| 15  | H-4, 151.3 s   | take-order (table-6)      | 4668     | 11.64 ; 521.68 ; 1.57           | 11.44 ; 522.02 ; 1.57  | 0.40      | -0.64                    | table-6       | muet               |
| 16  | H-4, 242.9 s   | drop-dirty (passe-plat)   | 7402     | 17.89 ; 520.31 ; 0.00           | 17.79 ; 520.25 ; 0.00  | 0.12      | +0.01                    | passe-plat    | too-far            |
| 17  | H-5, 73.1 s    | put-plate (passe-plat)    | 2380     | 20.69 ; 519.35 ; 3.14           | 21.15 ; 518.96 ; 3.14  | 0.61      | +0.35                    | plonge        | service-hands-full |
| 18  | H-5, 136.1 s   | pick-plate (passe-plat)   | 4194     | 18.22 ; 520.53 ; 0.00           | 17.78 ; 520.53 ; 0.00  | 0.44      | +0.02                    | aucune        | muet               |
| 19  | H-5, 148.0 s   | take-order (table-6)      | 4553     | 14.50 ; 521.04 ; 2.36           | 14.46 ; 520.95 ; 2.36  | 0.10      | -0.05                    | aucune        | muet               |
| 20  | H-5, 236.7 s   | clear (table-3)           | 7212     | 14.33 ; 519.01 ; -1.57          | 14.33 ; 519.28 ; -1.57 | 0.27      | +0.12                    | table-3       | too-far            |
| 21  | K-1, 38.0 s    | wash (plonge)             | 1300     | 20.42 ; 517.68 ; 3.14           | 21.23 ; 517.68 ; 3.14  | 0.81      | +0.07                    | plonge        | too-far            |
| 22  | K-1, 49.0 s    | put-plate (passe-plat)    | 1597     | 20.31 ; 519.47 ; 2.36           | 21.16 ; 519.32 ; 2.36  | 0.86      | +0.14                    | aucune        | muet               |
| 23  | K-1, 85.3 s    | put-plate (passe-plat)    | 2686     | 21.03 ; 519.81 ; 3.14           | 21.23 ; 519.64 ; 3.14  | 0.26      | +0.08                    | aucune        | muet               |
| 24  | K-1, 96.1 s    | start-dish (cuisiniere-3) | 3012     | 24.37 ; 519.64 ; 0.00           | 24.50 ; 519.64 ; 0.00  | 0.13      | -0.39                    | aucune        | muet               |
| 25  | K-1, 116.7 s   | fold (passe-plat)         | 3627     | 20.25 ; 519.77 ; 1.57           | 20.29 ; 519.84 ; 1.57  | 0.08      | -0.87                    | aucune        | muet               |
| 26  | K-1, 123.8 s   | fold (passe-plat)         | 3829     | 20.65 ; 519.47 ; 2.36           | 20.52 ; 519.79 ; 2.36  | 0.34      | -0.64                    | passe-plat    | late               |
| 27  | K-1, 166.6 s   | drop-dirty (passe-plat)   | 5104     | 18.12 ; 520.66 ; 0.00           | 17.76 ; 520.66 ; 0.00  | 0.35      | +0.04                    | passe-plat    | too-far            |
| 28  | K-1, 211.7 s   | take-order (table-6)      | 6462     | 14.32 ; 521.64 ; 1.57           | 14.32 ; 521.75 ; 1.57  | 0.11      | -0.79                    | table-6       | muet               |
| 29  | K-1, 230.2 s   | set (table-5)             | 7016     | 10.36 ; 521.22 ; 2.36           | 11.13 ; 521.18 ; 2.36  | 0.76      | +0.19                    | table-5       | too-far            |
| 30  | K-2, 41.8 s    | start-dish (cuisiniere-1) | 1354     | 24.17 ; 517.38 ; 0.00           | 23.76 ; 517.38 ; 0.00  | 0.41      | +0.10                    | cuisiniere-1  | too-far            |
| 31  | K-2, 165.5 s   | clear (table-3)           | 5056     | 11.69 ; 518.31 ; -1.57          | 11.69 ; 518.25 ; -1.57 | 0.05      | -0.80                    | table-3       | muet               |
| 32  | K-2, 198.7 s   | pick-plate (passe-plat)   | 6051     | 18.05 ; 521.66 ; 0.00           | 18.07 ; 521.69 ; 0.00  | 0.04      | -0.04                    | aucune        | muet               |
| 33  | K-3, 32.0 s    | start-dish (cuisiniere-2) | 1087     | 24.05 ; 517.68 ; 0.00           | 23.83 ; 517.68 ; 0.00  | 0.22      | -0.03                    | aucune        | muet               |
| 34  | K-4, 50.1 s    | start-dish (cuisiniere-3) | 1620     | 24.11 ; 519.29 ; 0.00           | 23.72 ; 519.29 ; 0.00  | 0.39      | +0.11                    | cuisiniere-3  | too-far            |
| 35  | K-4, 186.3 s   | set (table-3)             | 5692     | 14.31 ; 518.98 ; -1.57          | 14.31 ; 519.29 ; -1.57 | 0.31      | +0.13                    | aucune        | muet               |
| 36  | K-5, 53.4 s    | put-plate (passe-plat)    | 1715     | 20.67 ; 519.83 ; 3.14           | 21.60 ; 518.97 ; 3.14  | 1.27      | +0.70                    | aucune        | muet               |
| 37  | K-5, 59.6 s    | put-plate (passe-plat)    | 1897     | 20.54 ; 519.36 ; 3.14           | 20.40 ; 519.36 ; 3.14  | 0.14      | -0.45                    | passe-plat    | late               |
| 38  | K-5, 136.0 s   | serve (table-5)           | 4185     | 10.72 ; 521.73 ; 2.36           | 11.21 ; 521.32 ; 2.36  | 0.63      | +0.18                    | table-5       | too-far            |
| 39  | K-5, 200.7 s   | clear (table-3)           | 6118     | 14.58 ; 518.66 ; -1.57          | 14.58 ; 519.22 ; -1.57 | 0.56      | +0.15                    | aucune        | muet               |

## Bulle en retard

Temps pendant lequel la bulle de l'invité montre encore le geste d'avant. En navigateur, 401 ms au
pire sur les déroulés relevés. Sous la demi-seconde, mais la mesure ne commence qu'une fois l'invité
arrêté: elle peut être un peu basse.

## Proposition, non codée

L'appui porte déjà le pas affiché (`tick`), la cible (`target`) et le geste proposé (`verb`). Il ne
lui manque que **la place où l'invité se voyait**: `from: [x, y, cap]`.

Quand l'hôte ne trouve pas la cible demandée depuis sa propre place, il la rejuge depuis `from`, et
l'accepte si tout ceci est vrai:

1. la place annoncée est à 0,6 m au plus de celle que l'hôte lui connaît (elle couvre 27 des 37 écarts
   relevés, sans aller jusqu'à une autre table), et libre d'obstacle entre les deux;
2. depuis cette place, la cible et le geste sont valables **maintenant**, chez l'hôte (`offerKey`
   identique): un client parti ou une assiette prise restent refusés;
3. le pas affiché date de moins d'une seconde.

L'invité n'est pas déplacé: seul l'appui est jugé de là.

- **Coût**: 27 octets de JSON par appui (exemple: un message d'appui passe de 159 à 186), rien aux autres pas.
- **Triche**: un programme modifié gagnerait 0,6 m de portée. Sans objet entre deux joueurs dans la
  même pièce; la borne et la condition 2 l'empêchent d'agir à travers la salle.
- **Incohérence entre les écrans**: chez l'hôte, l'invité peut servir une table à 0,6 m de plus que la
  portée. Pour un meuble que les deux se disputent, le premier arrivé chez l'hôte garde la main.
- **Limite**: 18 des 39 appuis sont partis sans cible, l'écran s'étant recalé juste avant. La
  proposition ne les sauve pas; il faudrait en plus que l'écran garde sa cible un court instant.

**Avis**: ne pas la coder sur la seule foi de ces chiffres. En réseau local le banc ne perd rien. À
reprendre si le client voit des appuis sans effet.

## À tester chez le client

- F9 en plein service, d'abord contre un mur puis au milieu de la salle, sur le PC: images par
  seconde, et si l'image saute par à-coups.
- Côté invité: marcher vers une table, s'arrêter, appuyer aussitôt, vingt fois. Compter les appuis
  sans effet, et dire si la bulle a clignoté.
