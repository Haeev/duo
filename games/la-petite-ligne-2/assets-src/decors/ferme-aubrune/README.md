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

| Modèle       | Triangles | Budget | Prévu au plan        | Octets | Octets, normales en 16 bits | Pourquoi ce budget                                                                             |
| ------------ | --------- | ------ | -------------------- | ------ | --------------------------- | ---------------------------------------------------------------------------------------------- |
| `cow`        | 414       | 460    | 520                  | 34 932 | 30 876                      | cinq au plus dans une vue: 2 070 triangles. Le corps en prend 108, les jambes 160, la tête 110 |
| `calf`       | 328       | 360    | 0 (la vache réduite) | 26 928 | 23 808                      | un seul au monde; mêmes pièces, sans cornes ni pis                                             |
| `beehives`   | 188       | 240    | 300                  | 13 736 | 12 160                      | deux bancs côte à côte                                                                         |
| `bee-smoker` | 108       | 120    | absent               | 8 840  | 7 816                       | tenu en main ou posé à la cabane                                                               |

Octets des données de sommets et d'index; le fichier des quatre pèse 94 156 octets, en-têtes compris (9 692 de JSON). Une vache coûte 84 octets par triangle: ses facettes ont chacune leurs sommets.

Le veau à part coûte 26 928 octets. Sans lui, la vache réduite à 57 % est gratuite, mais elle se lit comme une vache lointaine: tête petite, pattes courtes, cornes et pis.

## Les robes

Un seul modèle. Quatre teintes le font changer de nom: `fond`, `tache`, `raie`, `dos` (et le mufle). Le jeu remplacera ces teintes à la création de chaque bête. Une robe de plus est une ligne de `[robes]`.

## La marche

Pas de clip ni de squelette: chaque jambe est un fût à part du ventre, hanche et genou à la même hauteur (`ALLURE`). C'est ce que `src/rendu/circulation/allure.ts` attend déjà pour le cheval de fiacre: il plie les jambes selon le chemin parcouru, le pied posé ne glisse pas, sans appel de dessin de plus. Il manque un réglage: au trot, un pied touche le sol la moitié du temps; au pas, les trois quarts. La loi du pas est écrite dans `poser` (`etude_ferme.py`).

- Foulée de 1,45 m (veau: 0,8 m). À 1,2 m/s, les 44 m de la barrière à l'étable durent 37 s.
- La tête (`<modèle>-tete`, axe x) se baisse de 74 degrés pour brouter; la queue (`<modèle>-queue`, axe z) se balance. Trois appels de dessin par vache, comme prévu au plan.

## À décider ou à faire avant de livrer

- **Sens.** Le modèle regarde le sud (+z), comme toutes les façades. Le plan compte la tête à l'ouest à la rotation 0 et une emprise de 3 x 1: la fiche serait de 1 x 3, et les rotations du plan sont à décaler d'un quart de tour.
- **Robe en jeu, allure au pas, tête et queue:** trois petits codes dans `src/rendu`, non écrits.
- La vache mesure 2,64 m du mufle à la queue, pour 2,5 m au plan: l'encolure a été allongée pour que le mufle touche l'herbe.
- `construire.sh`, l'entrée au manifeste et les fiches de meubles viendront à la livraison.
