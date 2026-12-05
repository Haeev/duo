# ADR 0024: Le plan d'un lieu en données (La Petite Ligne): dossier source, chaîne en TypeScript, opérations de l'éditeur

| Champ | Valeur |
|---|---|
| Statut | acceptée (manager, 2026-12-05), après relecture du code par architecte-technique |
| Constatée dans le code | dans `games/la-petite-ligne-2/`: `donnees-src/lieux/aubrune/plan/`, `donnees-src/_gabarits/plan/`, `outils/lieu/` (`schema.ts`, `valider.ts`, `format.ts`, `chaine.ts`, `operations.ts`), `outils/lieu.ts`, `tests/lieu-plan.test.ts`; `construire_plan.py` et `assembler_lieu.py` retirés. Depuis: opération `poser-ensemble` ajoutée au même module. |
| Date | 2026-12-04 |
| Rédacteur | architecte-technique |
| À relire par | level-designer (il écrit le plan), dev de l'Atelier (opérations, enregistrement), dev-gameplay-3d, qa-testeur |
| Jeu | `games/la-petite-ligne-2`: `donnees-src/`, `outils/lieu/`, `outils/lieu.ts`; documents: `docs/jeux/jeu-1/refonte/carte-aubrune/` |
| Liens | précise l'ADR 0022 (point 4: « le plan est la source »); outil B1 de `docs/production/atelier.md` |

## Contexte

Le plan d'Aubrune était composé en code: `construire_plan.py` (2 600 lignes de coordonnées) écrivait `plan.json`, puis `plan-vers-lieu.ts` et `assembler_lieu.py` en tiraient la carte et les intérieurs. Déplacer une chaise demandait d'éditer un script; les champs ajoutés à la main dans les fichiers du jeu survivaient par une liste d'exceptions (`conserver`), et la chaîne n'était déjà plus rejouable sans casse (un intérieur différait du plan). L'Atelier a besoin d'une source qu'un éditeur lit, modifie et réécrit.

## Options

| | A. Données lues par le script Python | B. Chaîne en TypeScript, Python pour les dessins et les contrôles | C. Tout en TypeScript |
|---|---|---|---|
| Source | fichiers JSON, composés par `construire_plan.py` | fichiers JSON, composés par `outils/lieu/` | idem B |
| L'Atelier (Node) | lance Python à chaque enregistrement, relit des fichiers | appelle une fonction, en mémoire | idem B |
| Validation | à écrire en Python, types à redire en TypeScript | un schéma Valibot, types déduits | idem B |
| Travail | faible | port de 600 lignes de calculs et d'assemblage | plus 1 700 lignes de contrôles et 500 de dessin |
| Risque | deux langages dans la boucle d'édition | parité des arrondis avec Python, prouvée sur Aubrune | réécriture sans gain pour le joueur |

## Décision

**Option B.**

1. **La source est un dossier**: `games/la-petite-ligne-2/donnees-src/lieux/<lieu>/plan/`. Hors de `donnees/` (dont tout JSON est embarqué dans le jeu), comme `assets-src` l'est d'`assets`: il ne pèse ni sur le paquet ni sur l'empreinte du build.
2. **Découpage par nature, un fichier par intérieur**: `lieu.json` (identité, taille, ordre des intérieurs, scripts du lieu), `dehors/` (`zones`, `eau-et-rail`, `chemins`, `batiments`, `sols`, `reperes`, `nature`, `conditions`, `mobilier`), `histoire.json`, `interieurs/<id>.json`. Le mobilier du dehors tient en un fichier, une ligne par meuble: sa zone se calcule, et l'ordre de la liste est celui des objets fabriqués.
3. **Mise en forme propre et stable**: un élément par ligne, écrite par `outils/lieu/format.ts` (le dossier est hors de Prettier). Déplacer un meuble change une ligne; deux personnes qui touchent deux meubles fusionnent sans conflit.
4. **Schéma validé à l'exécution** (`outils/lieu/schema.ts`, Valibot, objets stricts), puis fautes de fond (`valider.ts`: références, types de meubles, emprise dans les murs, identifiants uniques dans le lieu, annexes qui se chevauchent). Les identifiants ne changent jamais (les sauvegardes les citent). **Le « pourquoi » est obligatoire** sur tout ce qui se pose: meubles, arbres, ressources, points nommés, sols particuliers, végétation, conditions (`pourquoi`); bâtiments, repères, ouvrages, eaux (`raison`); intérieurs (`note`).
5. **Rien de calculé n'est stocké**: surfaces, distances, densité, lisières, longueurs des quêtes, gabarit d'un bâtiment (largeur, profondeur, façade de la porte), modèle d'un meuble typé. Exception voulue: la place d'un intérieur dans l'annexe (`annexe`) est écrite, pour qu'agrandir ou ajouter une pièce ne déplace pas les autres.
6. **Source unique**: les champs du jeu qu'on ajoutait à la main vivent dans le plan, sous `jeu` (recopié tel quel: `style`, `rugs`, `windows`, `when`, `group`, `opens`, `says`); une fête se nomme une fois (`dehors/conditions.json`) et ses meubles la citent (`quand`). `conserver` disparaît. `lieu.json` et `climat.json` du jeu ne sont pas fabriqués: ce sont des données du jeu, écrites à la main.
7. **La chaîne est en TypeScript, en mémoire** (`outils/lieu/chaine.ts`): valider, composer (calculs), carte brute (`plan-vers-lieu.ts`, ADR 0022), assembler, mettre en forme. Elle fabrique `plan.json` (plan composé, un seul exemplaire: celui du jeu), `carte.json` et `interieurs/*.json`, qui ne se retouchent plus à la main. Même plan, mêmes octets. Chaque objet fabriqué garde sa note de placement, dedans comme dehors.
8. **Une commande**: `pnpm lieu <id>` (fabrique, puis lance les contrôles du lieu), `--verifier` (n'écrit rien, code 1 si un fichier changerait), `--dessins`, `--creer`. L'Atelier appelle `fabriquerLieu` et `enregistrer` (opérations, plan réécrit, lieu refabriqué: tout ou rien).
9. **Python reste là où il n'est pas dans la boucle d'édition**: `dessiner_plan.py` (SVG, PNG, tableaux de `plan.md`) et les contrôles `controler_plan.py`, `controler_trouvailles.py`. Ils lisent le plan composé du jeu, ne composent rien, et sont nommés par `outils` dans le `lieu.json` du plan.
10. **Opérations de l'éditeur** (`outils/lieu/operations.ts`), liste JSON appliquée d'un bloc puis validée: `poser` (`dans`, `meuble` entier avec son « pourquoi », `apres` facultatif), `deplacer` (`dans`, `id`, `x`, `y`), `tourner` (`dans`, `id`, `rotation` de 0 à 3), `retirer` (`dans`, `id`). `dans` vaut `dehors` ou l'identifiant d'un intérieur. Un porteur emmène ce qui est posé dessus; on ne retire pas un porteur chargé.
11. **Un lieu neuf part d'un plan vide et valide**: `donnees-src/_gabarits/plan/` (une zone, un quai), copié par `pnpm lieu <id> --creer`. Recette: `donnees-src/README.md`.

## Conséquences

- Équivalence sur Aubrune (preuve dans le compte rendu de la mission): `carte.json` et deux intérieurs sans meuble identiques à l'octet. Écarts voulus: les 258 objets d'intérieur qui n'avaient pas de note gagnent la leur (`pnpm pourquoi aubrune` passe de 259 manques à 1: le lieu lui-même), dont celle de 72 meubles de base, écrite à la migration; hors notes, les 18 autres intérieurs ont les mêmes valeurs dans le même ordre. Écarts de forme: `plan.json` et trois intérieurs perdent le `.0` des entiers que Python écrivait (`3.0` devient `3`); un meuble de l'épicerie change de rang dans `plan.json` (le plan suit le fichier du jeu, qui avait divergé).
- Durées mesurées ici: le lieu entier se refabrique en 0,6 à 1 s (dont la moitié en mise en forme); une opération enregistrée par l'Atelier, 0,6 s à chaud; avec les deux contrôles, 9 s; avec les dessins, 12 s de plus.
- `construire_plan.py`, `assembler_lieu.py` et la copie de `plan.json` dans les documents sont retirés. L'histoire des versions 1 à 9 du script est gardée dans `journal-de-composition.md`.
- Tout meuble portant désormais son « pourquoi », la règle d'habillage de `controler_plan.py` ne s'en sert plus pour reconnaître le décor: elle vaut pour tous les meubles à fiche, sauf un siège qui tient le point de qui s'y assoit.
- Un fichier fabriqué retouché à la main est écrasé au prochain `pnpm lieu`. Le test court `tests/lieu-plan.test.ts` échoue tant que le plan et les fichiers du jeu ne concordent pas.
- Les calculs (graphe, lisières, arrondis) n'existent plus qu'en TypeScript. Leur parité avec l'ancien script tient à trois détails notés dans le code (`geometrie.ts`: arrondi au pair, somme compensée; `composer.ts`: ordre des égalités du plus court chemin).

## À vérifier, suites

- Opérations suivantes pour l'Atelier (bâtiments, intérieurs, chemins, points): même module, même validation.
- Le semis d'arbres des dessins garde quatre clairières à leurs coordonnées d'avant l'allongement de 64 m (`dessins.json`, champ `bois`): à corriger avec le level designer, les images changeront.
- Hautefonte et Combe-Veilleuse: leurs contrôles pourront reprendre ceux d'Aubrune quand ils liront le lieu en paramètre.
