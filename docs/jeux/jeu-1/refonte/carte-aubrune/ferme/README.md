# La ferme d'Aubrune: le dossier du plan

Des documents et leurs contrôles. Rien ici n'est chargé par le jeu.

| À lire | Pour quoi |
|---|---|
| `plan.md` | le plan, les lieux, les heures, les portes, les vides; `plan.png` et `plan-t1.png` |
| `gameplay.md` | ce qu'on y fait, à deux, et ce que cela rapporte |
| `couts.md` | tous les plafonds, vue par vue, code et modèles |
| `tranche-1.md` | ce qu'on construit d'abord: quatre lots, onze étapes |
| `ferme.json`, `fiches.json` | **les sources:** les places d'un côté, les fiches du jeu de l'autre |

`mesures.json`, `poids.json`, `economie.json`, `marche.json` et `portes.json` sont écrits par les scripts, jamais à la main.

## Les scripts

Tous se lancent d'ici, avec `python3 -I <script>`. Durées relevées dans l'environnement cloud (quatre cœurs), sans rien d'autre en marche; compte le double si la machine est chargée.

| Script | Durée | Ce qu'il dit |
|---|---|---|
| `controler_ferme.py` | 15 s | les fautes du plan; doit finir par « 0 faute(s) » |
| `portes_ferme.py` | instantané | ce qu'il y a devant chaque porte et dans chaque passage; doit dire « rien » partout |
| `panier_ferme.py` | instantané | qui tend le panier à égalité |
| `marche_ferme.py` | instantané | la rentrée des vaches, seconde par seconde |
| `ardoise.py` | 20 s | une solution, une seule, pour chacun des 2 304 soirs |
| `mesurer_ferme.py` | 30 s | les vides, tranche par tranche, à chaque saison |
| `dessiner_ferme.py` | 40 s | refait les deux plans |
| `economie_ferme.py` | un peu plus d'une minute | ce que la tournée rapporte; doit finir par « Cibles tenues » (avec le calcul corrigé par le lot B, question 78) |
| `peser_ferme.py` | quatre minutes | chaque tranche posée sur une copie du jeu, face à tous les plafonds |
| **`eprouver_ferme.py`** | **près de six minutes** | casse le plan de 78 façons et vérifie que le contrôle le voit |

**`eprouver_ferme.py` et `peser_ferme.py` durent plusieurs minutes et n'affichent rien, ou presque, avant la fin.** Lance-les avec dix minutes de délai au moins, ou en arrière-plan. Un délai court les coupe sans rien dire de faux ni de vrai.

`--json` écrit le fichier de relevés (`mesurer`, `peser`, `economie`, `marche`, `portes`).

## Changer quelque chose

1. Déplacer ou ajouter un élément: `ferme.json`; sa fiche: `fiches.json`.
2. `controler_ferme.py` et `portes_ferme.py`: tout de suite.
3. `mesurer`, `economie` et `peser` avec `--json`, puis `dessiner`, et **regarder les deux images.**
4. Reporter les chiffres changés dans les documents.
