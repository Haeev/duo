# Mobilier des places (Hautefonte)

Suite de `../mobilier-ville/`: mêmes outils et même nuancier, repris par import, sortie à part (`assets/commun/decors/ville-places.glb`, `source: "mobilier-ville-2"` dans `decors.json`).

```text
bash games/la-petite-ligne-2/assets-src/decors/mobilier-ville-2/construire.sh
```

| Fichier                 | Rôle                                                                    |
| ----------------------- | ----------------------------------------------------------------------- |
| `mobilier-ville-2.toml` | une entrée par modèle, et les teintes ajoutées au nuancier              |
| `places.py`             | les formes, une fonction par `sorte`; lettres et chiffres dans `SIGNES` |
| `construire_places.py`  | écriture du GLB (310 000 octets au plus), contrôles, manifeste          |

Le plafond (`POIDS_MAX`) est passé de 255 000 à 310 000 octets pour la charrette du livreur et le poste du cireur (c6d70f41); avec l'arche du porche et ses piles, le fichier en pèse 307 580. Il ne se relève plus sans l'accord du manager.

À savoir avant de poser (rotation 0, façade au sud):

- **Palissades**: raccord au ras de la case, un panneau retourné se raccorde aussi. Contrefiches au nord, côté chantier.
- **Étal de marché**: chaland au sud, marchand debout une case au nord (sa tête dépasse de la toile).
- **Étal bâché**: même emprise et même sens que `etal-des-quatre-saisons`, qu'il remplace.
- **Arche du porche**: nom au sud, horloge des deux côtés; les 7 m du milieu sont libres.
- **Plaques**: dos au mur nord de leur case.

Ajouter un modèle: copier une entrée du toml, écrire sa forme si elle est neuve (`SORTES`), copier une fiche voisine de `donnees/commun/meubles/`, construire, puis `pnpm atelier arreter` et `pnpm atelier catalogue --index`.
