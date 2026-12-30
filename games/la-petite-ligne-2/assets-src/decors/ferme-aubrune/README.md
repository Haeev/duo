# La ferme d'Aubrune: la vache, le veau, les ruches, l'enfumoir (étude)

**Rien n'est livré.** Ces modèles se construisent à part, pour être regardés et pesés. Aucun GLB d'`assets/` ni `decors.json` n'est écrit. Plan: `docs/jeux/jeu-1/refonte/carte-aubrune/ferme/`. Planche, prise dans le vrai rendu du jeu: `docs/jeux/jeu-1/refonte/captures/2026-12-30-ferme-etude/betes-et-rucher.webp`.

```text
duo-python assets-src/decors/ferme-aubrune/etude_ferme.py --sortie <dossier>              une vache par robe
duo-python assets-src/decors/ferme-aubrune/etude_ferme.py --sortie <dossier> --poses      et la tête baissée, quatre temps du pas
duo-python assets-src/decors/ferme-aubrune/etude_ferme.py --sortie <dossier> --livrable   ce que le jeu chargerait
```

| Fichier          | Rôle                                                                                    |
| ---------------- | --------------------------------------------------------------------------------------- |
| `ferme.toml`     | les teintes, les robes, une entrée par modèle avec son budget et sa raison              |
| `ferme.py`       | les formes, une fonction par `sorte`; `ALLURE`: hanche, genou, place des jambes, foulée |
| `etude_ferme.py` | l'écriture à part, les contrôles, les poses cuites pour la planche                      |

## Budgets et poids

| Modèle       | Triangles | Budget | Prévu au plan | Octets | Octets, normales en 16 bits | Pourquoi ce budget                                                                             |
| ------------ | --------- | ------ | ------------- | ------ | --------------------------- | ---------------------------------------------------------------------------------------------- |
| `cow`        | 414       | 460    | 414           | 34 932 | 30 876                      | cinq au plus dans une vue: 2 070 triangles. Le corps en prend 108, les jambes 160, la tête 110 |
| `calf`       | 328       | 360    | 328           | 26 928 | 23 808                      | un seul au monde; mêmes pièces, sans cornes ni pis                                             |
| `beehives`   | 212       | 240    | 224           | 15 416 | 13 648                      | deux bancs côte à côte; dessus ouvert compris                                                  |
| `bee-smoker` | 108       | 120    | 108           | 8 840  | 7 816                       | tenu en main                                                                                   |
| `hive-frame` | 24        | 40     | 24            | 1 680  | 1 488                       | tenu à deux mains                                                                              |

Octets des données de sommets et d'index; le fichier des cinq pèse 99 908 octets, en-têtes compris (12 228 de JSON), ou 89 748 avec les normales en 16 bits. Chaque pièce mobile ajoute environ 750 octets d'en-tête. Une vache coûte 84 octets par triangle: ses facettes ont chacune leurs sommets.

Le veau à part coûte 26 928 octets. Sans lui, la vache réduite à 57 % est gratuite, mais elle se lit comme une vache lointaine: tête petite, pattes courtes, cornes et pis.

## Les robes

Un seul modèle, livré aux teintes de Duchesse. Elles sont toutes différentes, même quand l'œil ne le voit pas (`fond` et `raie`, `tache` et `dos`), pour que chacune se remplace à part. En jeu, une bête est une fiche de meuble avec `coat` (la robe) et `neverFades` (elle ne s'efface pas): recette dans `donnees/commun/meubles/README.md`, « Une bête ». Planche `cinq-robes-un-modele.webp`: cinq vaches d'un seul modèle, rendues par le jeu, Duchesse pleine devant l'habitante.

| Teinte du modèle  | Réglisse  | Biscotte  | Lune      | Comtesse  |
| ----------------- | --------- | --------- | --------- | --------- |
| `#EFE8DA` (fond)  | `#38332F` | `#B9652F` | `#F2ECDF` | `#8E8C86` |
| `#B5602F` (tache) | `#38332F` | `#B9652F` | `#F2ECDF` | `#8E8C86` |
| `#F1EBDF` (raie)  | `#EFE8DA` | `#A25526` | `#F2ECDF` | `#7B7973` |
| `#BA6633` (dos)   | `#EFE8DA` | `#A25526` | `#F2ECDF` | `#7B7973` |
| `#D9A394` (mufle) | `#4A3F3C` |           |           | `#4A3F3C` |

## La marche

Pas de clip ni de squelette: chaque jambe est un fût à part du ventre, hanche et genou à la même hauteur (`ALLURE`). C'est ce que `src/rendu/circulation/allure.ts` attend: il plie les jambes selon le chemin parcouru, le pied posé ne glisse pas, sans appel de dessin de plus. Le réglage `ground` y dit la part de la foulée où le pied reste au sol: 0,5 au trot (le fiacre), 0,75 au pas. **Aucun lieu du jeu ne s'en sert encore:** seule la page d'essai `src/rendu/demo-circulation/` anime le fiacre. Le brancher sur une bête reste à écrire.

- Foulée de 1,45 m (veau: 0,8 m). À 1,2 m/s, les 44 m de la barrière à l'étable durent 37 s.
- La tête (`<modèle>-tete`, axe x) se baisse de 74 degrés pour brouter; la queue (`<modèle>-queue`, axe z) se balance (`src/rendu/lieu/betes.ts`). Chaque pièce compte deux appels de dessin, un pour l'image et un pour l'ombre: six par vache (corps, tête, queue).

## Les pièces des gestes à deux

Demandées par `gameplay.md` du plan. Origine de chaque pièce: là où elle tourne, ou là où la main la prend.

| Pièce                                    | Où                                                               | Pour quoi                                                                                                                                                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| les oreilles de la vache                 | dans la tête, sans pièce à part                                  | la vache agitée: dressées, elle est tranquille; couchées de 45 degrés, elle va bouger. `src/rendu/lieu/oreilles.ts` tourne leurs sommets autour de leur racine; l'étude vérifie qu'elles ne retraversent pas la tête. Le geste reste à écrire |
| `beehives-toit-1` à `-3`, d'ouest en est | au milieu du dessous du toit                                     | il se soulève et s'appuie contre le banc; dessous, un creux sombre et trois têtes de cadre                                                                                                                                                    |
| `hive-frame`                             | au milieu de la barre du haut                                    | tiré à deux mains, une à chaque bout                                                                                                                                                                                                          |
| `bee-smoker`                             | au milieu du soufflet, pouce en haut (+y), bec vers l'avant (+z) | main droite, le repère des outils en main (`assets-src/objets/en_main.py`)                                                                                                                                                                    |

L'enfumoir et le cadre se tiennent en main: à la livraison ils iront avec les objets, pas avec les décors.

## À décider ou à faire avant de livrer

- **Sens.** Le modèle regarde le sud (+z), comme toutes les façades. Le plan compte la tête à l'ouest à la rotation 0 et une emprise de 3 x 1: la fiche serait de 1 x 3, et les rotations du plan sont à décaler d'un quart de tour.
- **La marche:** à brancher dans `src/rendu`, une fois le trajet dans la simulation.
- La vache mesure 2,80 m du mufle à la queue, pour 2,5 m au plan: encolure allongée pour que le mufle touche l'herbe, tête à 1,40 pour se lire de haut (comparée à 1,18 dans `echelle-tete-118-ou-140.webp`, à côté de la planche).
- `construire.sh`, l'entrée au manifeste et les fiches de meubles viendront à la livraison.
