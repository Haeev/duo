# Dialogues d'Aubrune

Un fichier JSON par dialogue, nommé `<habitant>-<sujet>.json`. Gabarit commenté: `donnees/_gabarits/dialogue.jsonc`.

## Recette: une réplique de tenue (souvenir de tenue, cahier 4.9, R41)

1. Copie `solange-souvenir-tenue.json` en `<habitant>-souvenir-tenue.json` (un seul par pièce ou catégorie: `<habitant>-souvenir-tenue-<pièce>.json` pour en avoir plusieurs).
2. Change `id` (le nom du fichier sans `.json`) et `villager` et `speaker` (id de l'habitant).
3. Dans `when`, garde UNE condition: `{ "type": "wears_piece", "pieces": ["hat-straw"] }` (l'une de ces pièces, ids de `donnees/commun/personnages/catalogue.json`) ou `{ "type": "wears_tag", "tag": "mercerie" }` (toute pièce portée avec cette étiquette).
4. Écris `text` dans la voix de l'habitant (tu comme dans ses autres répliques), une ou deux phrases, trois lignes de bandeau au plus. `emote`: `null`, `joy`, `surprise`...
5. Laisse `"priority": 30` (même rang que les autres souvenirs) et `"once": "player"`: chaque joueur l'entend une fois (le registre retient « déjà dit » par joueur).
6. Aucun code: `pnpm exec vitest run tests/souvenir-de-tenue.test.ts tests/habitants-aubrune.test.ts` valide les ids de pièces et d'étiquettes (validateur `checkCondition`).
7. La condition lit la tenue au moment de parler: un joueur qui la quitte ne l'entend pas, celui qui la porte l'entend à la prochaine conversation, une seule fois.
8. Pour la tenue de l'autre joueur, ou un fait de tenue plus durable, ce n'est pas ce gabarit: demande un fait au registre de souvenirs.

## Recette: dire combien il manque

1. Écris `{manque}` dans la réplique de refus (« Il te manque {manque}. »): le jeu y met ce qui manque dans la bourse de qui parle. Le dialogue ne demande qu'un prix (un seul `take_money`), sinon le chargement refuse.
2. Sépare les causes: sur l'`otherwise` du bloc payant, un `branch` avec `money_at_least` au même prix mène à « Tes poches sont pleines », le reste au manque. Modèle: `rosalie-confiture.json`; test: `tests/manque.test.ts`.
