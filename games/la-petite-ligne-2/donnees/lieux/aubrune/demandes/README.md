# Petites demandes d'Aubrune

Une demande est une fiche JSON de ce dossier: un habitant, un objet courant, une récompense modeste. Chaque jour, le moteur en tire au plus une (règles dans `../demandes.json`), l'habitant la porte en bulle, et la dire, la remettre et la payer passent par un dialogue fabriqué depuis la fiche. Schéma: `src/donnees/schemas/demande.ts`; moteur: `src/simulation/demandes/`; test court: `tests/demandes.test.ts`.

## Ajouter une demande (aucun code)

1. `pnpm nouveau demande <habitant>-<objet> aubrune` copie le gabarit commenté (`_gabarits/demande.jsonc`) ici.
2. Remplis `villager`, `title`, `item` et `count`; `when` limite la saison (`season_is`) ou l'histoire.
3. Écris une à deux répliques `ask` (150 caractères au plus), avec un détail concret du bourg, puis `thanks`.
4. Fixe `reward` (`money` en centimes, `items`, `bond`) sous les plafonds de `../demandes.json` (3,00 €, 12 points), jamais sous ce que le meilleur commerce paie un jour ordinaire (le besoin du jour unique d'un commerce se paie tous les jours: il compte). Les jours de besoin tournant (goujon au café, coquelicots à la mercerie), vendre rapporte plus: c'est une bonne affaire assumée.
5. Écris `pourquoi`: pourquoi cet habitant, pourquoi cet objet, d'où il vient.
6. `pnpm exec vitest run tests/demandes.test.ts tests/donnees.test.ts`: le validateur nomme toute faute, dont un objet qui ne s'obtient pas à une saison permise.
7. Rien d'autre: ni dialogue, ni quête, ni code.

## Les règles du jeu

- Une demande par jour au plus, six jours sur dix; jamais le même habitant deux jours de suite; jamais un habitant mobilisé par une scène d'histoire (en cours, en file, ou qui va partir aujourd'hui); si une scène le prend en cours de journée, sa demande attend.
- Elle vaut jusqu'à l'aube suivante, sans pénalité si on la laisse passer; elle ne ressort pas avant 28 jours.
- Jamais un jour où un événement ferme tous les commerces (`closes`, `"shops": "all"`): c'est ce qui fait la fête, quelle que soit la forme de sa date, et il n'y a rien à écrire dans la fiche. Les veillées du quai, la première comprise, ne ferment rien et laissent tirer. Une demande ouverte se dit et se remet toujours, face à la réplique de fête ou de veillée de l'habitant, jamais avant l'histoire: qui a l'objet en poche passe avant, puis une fois sur deux s'il remet à plus tard, même s'il l'avait entendue le matin; qui ne l'a pas entend la réplique, puis la demande une fois.
- Les bouquets de Marthe et de Lucie (`when` de leurs fiches): seulement si la planche porte ses fleurs ce matin-là ou si un joueur en a déjà trois.
- Marthe attend la deuxième année: ses violettes sont de printemps, et la grille du tunnel s'ouvre après le premier. C'est accepté.
- La bulle est celle de l'habitant qui « a quelque chose pour toi » (`hasSomethingFor`). On remet l'objet depuis le dialogue (« Tiens, c'est pour toi. », visible si l'objet est en main).

## Les douze demandes et leur pourquoi

| Habitant | Objet         | Saison         | Récompense        | Pourquoi                                                                      |
| -------- | ------------- | -------------- | ----------------- | ----------------------------------------------------------------------------- |
| Colette  | 3 pommes      | toutes         | 3,00 € + 6        | Compote du jour au café; pommes à l'épicerie                                  |
| Ambroise | 1 ficelle     | toutes         | 1,50 € + 5        | Contrepoids de la pendule; ficelle chez Mérigot                               |
| Jeanne   | 3 coquelicots | printemps, été | 3 pommes + 6      | Teindre un ruban; coquelicots sur la carte                                    |
| Mado     | 1 bûche       | toutes         | 2,50 € + 6        | Feu de forge à court; bûche ramassée                                          |
| Léon     | 1 goujon      | toutes         | 3 œufs + 8        | Un enfant veut voir un poisson; pêche                                         |
| Margot   | 1 pierre      | toutes         | 2,00 € + 6        | Paulin dit non aux faux émoussées; pierre plate pour la meule de la forge     |
| Armand   | 1 galet veiné | toutes         | 1,50 € + 10       | Bocal de classe; galets au bord de l'eau                                      |
| Martial  | 3 mûres       | été, automne   | 2,50 € + 6        | Confiture du presbytère; ronces                                               |
| Honorine | 2 girolles    | été, automne   | 3,00 €, 1 œuf + 6 | Omelette de la doyenne; cueillette du matin                                   |
| Marthe   | 3 violettes   | printemps      | 2 œufs + 6        | Pots de la marche du clocher; planche du cantonnier, grille du tunnel ouverte |
| Lucie    | 3 capucines   | été            | 1 ficelle + 6     | Une photo; planche du cantonnier, grille du tunnel ouverte                    |
| Barnabé  | 1 pain        | toutes         | 2 bûches + 5      | Casse-croûte volé par un geai; fournil Pradel                                 |

Le détail de chaque raison est dans le champ `pourquoi` de la fiche.
