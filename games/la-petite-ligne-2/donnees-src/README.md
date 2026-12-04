# Sources des données fabriquées

Ce dossier porte ce dont des fichiers de `donnees/` sont fabriqués. Il n'est pas embarqué dans le jeu.

## Le plan d'un lieu (`lieux/<lieu>/plan/`, ADR 0024)

Le plan est la source de `donnees/lieux/<lieu>/plan.json` (plan composé), `carte.json` et `interieurs/*.json`: ces trois-là ne se retouchent jamais à la main. Unité: 1 m, x vers l'est, y vers le sud; un intérieur a son repère, (0, 0) au coin nord-ouest. `x` et `y` d'un meuble sont son centre; `rotation` compte les quarts de tour (0: façade au sud, 1: à l'est, 2: au nord, 3: à l'ouest).

### Recette: poser un meuble, ajouter un intérieur, ajouter un bâtiment

1. Un meuble dans une pièce: une ligne dans `meubles` de `interieurs/<piece>.json`: `{"id": "cafe-tonneau", "type": "tonneau", "x": 2.5, "y": 0.5, "rotation": 0, "pourquoi": "contre le mur nord, hors du passage, à portée du comptoir"}`. `type`: une fiche de `donnees/commun/meubles/`. Posé sur un autre meuble: ajouter `"on": "<id du porteur>"`.
2. Un meuble dehors: une ligne dans `meubles` de `dehors/mobilier.json`, avec en plus `"acte"` (l'acte où sa zone s'ouvre). Décor d'une fête: `"quand": "<nom>"`, une condition de `dehors/conditions.json`.
3. Un intérieur: copier un fichier de `interieurs/`, changer `id`, `batiment`, `nom`, taille, `note`, pièces, meubles, `porte` (ou `escaliers`, chacun avec son retour dans l'autre pièce); choisir `annexe`, une place libre sous le dehors; ajouter son `id` à `interieurs` de `lieu.json`.
4. Un bâtiment: une ligne dans `dehors/batiments.json` (`rect`, `porte` sur un côté de l'emprise, `noeud` du chemin qui la dessert, `raison`, `gabarit`). Avec sa fiche (`pnpm nouveau batiment <id> <lieu>`): `"gabarit": {"base": "fiche"}`. Si la porte n'a pas de nœud à moins de 10 m: un nœud et une arête dans `dehors/chemins.json`.
5. Un champ du jeu sur l'objet fabriqué (`when`, `group`, `opens`, `says`, `style`): sous `"jeu": {...}` du meuble, de la porte, de l'escalier ou de la pièce; il est recopié tel quel.
6. `pnpm lieu <lieu>`: valide, fabrique, contrôle. Une faute dit le fichier, l'élément et ce qui cloche; rien n'est écrit tant qu'elle reste.
7. Regarder le résultat en jeu, puis `pnpm exec vitest run tests/lieu-plan.test.ts` (le plan et les fichiers du jeu concordent).

Le « pourquoi » est obligatoire (`pourquoi`, `raison` ou `note` selon l'élément): pourquoi ici, dans ce sens, à cette taille. Un identifiant ne change jamais: les sauvegardes le citent.

### Les fichiers

| Fichier                   | Contenu                                                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `lieu.json`               | identité, taille, vitesses, hauteur de l'annexe, ordre des intérieurs, scripts du lieu (`outils`: documents, contrôles, dessins) |
| `dehors/zones.json`       | zones jouables (acte, contour) et habillage des lisières (règle par paire de voisins, exceptions)                                |
| `dehors/eau-et-rail.json` | eaux, plans d'eau, rails, ouvrages (pont, gué, passage à niveau)                                                                 |
| `dehors/chemins.json`     | nœuds, arêtes (classe, nom, verrou), verrous d'histoire                                                                          |
| `dehors/batiments.json`   | emprise, porte, nœud, habitant, raison, gabarit                                                                                  |
| `dehors/sols.json`        | parcelles, sol par zone, par classe de chemin, par parcelle, rectangles particuliers                                             |
| `dehors/reperes.json`     | repères visibles de loin, points d'intérêt, points nommés (postes et sièges des habitants)                                       |
| `dehors/nature.json`      | végétation par zone, arbres singuliers, ressources, coins de pêche                                                               |
| `dehors/conditions.json`  | conditions de présence nommées (une fête, une plage d'heures)                                                                    |
| `dehors/mobilier.json`    | les meubles du dehors, un par ligne, dans l'ordre des objets de `carte.json`                                                     |
| `histoire.json`           | sentiers de quête, points clés et paires de distances, ordre réel de l'histoire, antichambres, manques                           |
| `interieurs/<id>.json`    | une pièce ou un niveau: taille, place dans l'annexe, pièces, cloisons, meubles, points, porte, escaliers                         |

Rien de calculé ne s'écrit ici (surfaces, distances, lisières, gabarit d'une emprise, modèle d'un meuble typé). Les champs de chaque fichier sont décrits dans `outils/lieu/schema.ts`. Mise en forme: un élément par ligne, tenue par l'outil (`pnpm lieu` ne réécrit pas le plan; l'Atelier, si).

### Un lieu neuf

`pnpm nouveau lieu <id>` (fiche du lieu dans le jeu), puis `pnpm lieu <id> --creer`: le gabarit `_gabarits/plan/` (une zone, un quai, rien d'autre) est copié dans `lieux/<id>/plan/`. Il se fabrique tel quel; on le remplit ensuite.

### Les opérations de l'éditeur (l'Atelier)

Une liste JSON, appliquée d'un bloc par `enregistrer(lieu, operations)` (`outils/lieu/chaine.ts`): tout passe, le plan est réécrit et le lieu refabriqué; ou rien n'est touché et l'erreur (`ErreurPlan`, champ `fautes`) dit pourquoi. `dans` vaut `dehors` ou l'identifiant d'un intérieur.

```json
[
  {
    "op": "poser",
    "dans": "halte",
    "meuble": {
      "id": "halte-tonneau",
      "type": "tonneau",
      "x": 2.5,
      "y": 0.5,
      "rotation": 0,
      "pourquoi": "..."
    },
    "apres": "halte-banc"
  },
  { "op": "deplacer", "dans": "halte", "id": "halte-tonneau", "x": 3.5, "y": 0.5 },
  { "op": "tourner", "dans": "dehors", "id": "siege-banc-place", "rotation": 2 },
  { "op": "retirer", "dans": "halte", "id": "halte-tonneau" }
]
```

`meuble` a les champs de sa ligne dans le fichier (dehors: `acte` en plus); `apres` est facultatif (à la fin sinon). `deplacer` accepte un `pourquoi` neuf, quand la raison de la place change avec elle. Un porteur déplacé ou tourné emmène ce qui est posé dessus; un porteur chargé ne se retire pas. Sans écrire: `appliquerOperations(plan, operations, contexte)` rend le plan modifié, `fabriquer(plan, contexte)` les fichiers en mémoire.
