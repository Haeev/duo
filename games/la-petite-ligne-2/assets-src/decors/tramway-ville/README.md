# Tramway d'Hautefonte

La rame qui roule dans la rue (motrice et remorque) et ses deux ouvrages. Même atelier de formes, mêmes matériaux nommés et même nuancier que le mobilier de ville (`../mobilier-ville/`) et les récoltables d'Aubrune (`../recoltables-aubrune/`), importés et jamais copiés.

```text
bash games/la-petite-ligne-2/assets-src/decors/tramway-ville/construire.sh   (quelques secondes)
```

Sortie: `assets/commun/decors/ville-tramway.glb` et ses entrées de `decors.json` (`source: "tramway-ville"`); les autres entrées gardent leurs octets. En cas d'erreur (budget, mesures, noms de nœuds, matériau inconnu, portière ou marche qui traverse quelque chose sur sa course, poids au-delà de 150 Ko), rien n'est écrit.

| Fichier                 | Rôle                                                                        |
| ----------------------- | --------------------------------------------------------------------------- |
| `tramway-ville.toml`    | une entrée par modèle: budget, mesures attendues, lampe, raison d'être      |
| `tramway.py`            | les formes (numpy seul), une fonction par `sorte`; mesures communes en tête |
| `construire_tramway.py` | contrôles, écriture par Blender, manifeste                                  |
| `compacter.py`          | noms exacts des nœuds, places et normales en entiers, maillages partagés    |
| `planche/`              | la rame rendue par le moteur du jeu, à l'arrêt « Gare »                     |

## Repère et parties mobiles

Origine au sol, au centre; +z vers l'avant, +x à gauche en regardant l'avant (comme `draisine` et `railcar`). Rails noyés: les roues se posent à y = 0. 6,60 m de tampon à tampon, caisse de 2,30 m (2,44 m au débord du toit), toit à 3,05 m, plancher à 0,55 m, portières centrées à z = 1,9 et z = -1,9, ouverture de 0,95 x 2,05 m.

| Nœud                                     | Origine      | Mouvement (`course`, `hauteur` au manifeste)                                                 |
| ---------------------------------------- | ------------ | -------------------------------------------------------------------------------------------- |
| `portes-gauche`, `portes-droite`         | (0, 0, 0)    | dessinées fermées, déjà devant la caisse: reculent de 0,80 m (z), il reste 0,79 m de passage |
| `marchepied-gauche`, `marchepied-droite` | (0, 0, 0)    | dessinés rentrés: sortent de 0,70 m (x), le nez à 1,87 m de l'axe, à 13 cm d'un quai à 2 m   |
| `pantographe` (motrice)                  | (0, 3,05, 0) | échelle en y; à 1, l'archet est à 1,00 m de l'origine                                        |
| `girouette-a`, `girouette-b` (motrice)   | (0, 0, 0)    | même place: le jeu n'en montre qu'une                                                        |
| `numero-7` (motrice)                     | (0, 0, 0)    | se cache; le médaillon dessous est entier                                                    |

Une partie immobile garde l'origine de la caisse: le moteur tire le numéro de pièce de la place d'un nœud, et une origine à part lui vaut un contour épais (une lettre s'y bouche).

Les deux caisses portent les mêmes noms de nœuds dans un même fichier. `GLTFLoader` renomme les homonymes (`portes-gauche_1`) et garde le nom du fichier dans `userData.name`: le chargeur doit le rendre au nœud avant `mergeNamed`, sinon les parties mobiles de la remorque sont fondues dans sa caisse.

## Ajouter ou retoucher

1. Une autre caisse, un autre ouvrage: copier une entrée `[[modeles]]` du `.toml`, changer `id`, `mesures`, `budget`, `pourquoi`.
2. Une forme nouvelle: une fonction dans `tramway.py` et son nom dans `SORTES`. Dans un `pan`, u court le long de la paroi et n vers le dehors; tubes et barres par `tube` et `barre` de ce fichier (un pan peut être un miroir).
3. Une partie mobile: `with s.noeud("<nom>", pivot, ...)`, et son nom dans `MOBILES` (`construire_tramway.py`).
4. Un verre `flamme` finit par un bord plat en haut: en pointe, le rendu en fait une langue de feu.
5. `bash construire.sh`: 0 erreur, deux fois de suite le même fichier.
6. Regarder: `node assets-src/decors/tramway-ville/planche/planche.mjs <dossier> [vue...]` depuis `games/la-petite-ligne-2` (5 minutes pour tout, vues dans `VUES`).
