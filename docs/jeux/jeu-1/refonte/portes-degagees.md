# Portes dégagées: relevé du 30 décembre 2026

Demande du client (2026-12-30): « des éléments sont devant des portes, ou placés de manière incohérente ». Règle `porte-batiment` de `pnpm coherence <lieu>` (`games/la-petite-ligne-2/outils/lieu/coherence-portes.ts`): rien de posé au sol sur la case d'arrivée d'une porte ni dans le mètre devant elle. Elle sort en **alerte** tant que ce relevé a des cas; à zéro dans les trois lieux, `portes_dehors.gravite` de `donnees-src/pose/regles.json` passe à `erreur`.

Aucune pose n'a été corrigée ici: chaque lieu a son équipe. Un cas « voulu » se déclare dans `plan/dehors/exceptions.json` du lieu, avec sa raison. Distances: du centre de l'objet au milieu de la porte.

| Lieu            | Portes | Cas | Planche                                                                               |
| --------------- | ------ | --- | ------------------------------------------------------------------------------------- |
| Aubrune         | 27     | 2   | [portes-aubrune.webp](captures/2026-12-30-portes/portes-aubrune.webp)                 |
| Hautefonte      | 65     | 1   | [portes-hautefonte.webp](captures/2026-12-30-portes/portes-hautefonte.webp)           |
| Combe-Veilleuse | 21     | 6   | [portes-combe-veilleuse.webp](captures/2026-12-30-portes/portes-combe-veilleuse.webp) |

Lire une planche: une vignette par porte à la caméra du jeu, l'identifiant du bâtiment en titre, un cercle sur la porte, titre rouge s'il y a un cas. Une porte au nord ou à l'est est cachée par son propre bâtiment: le jeu l'efface, on voit alors le sol devant la porte, pas la porte. Moment des planches: jour 1, printemps, midi, acte 1.

## Les cas de la règle

### Combe-Veilleuse

| Bâtiment                       | Porte        | Objet          | Distance | Avis                                             |
| ------------------------------ | ------------ | -------------- | -------- | ------------------------------------------------ |
| `g8a` (maison de souvenirs)    | (57; 149)    | `veilleuse-2`  | 0,71 m   | défaut à corriger: le mât est sur la marche      |
| `g8b` (maison vide)            | (65,5; 149)  | `veilleuse-4`  | 0,5 m    | défaut à corriger: le mât coupe la porte         |
| `g5` (tabac-café)              | (97; 149)    | `veilleuse-12` | 0,71 m   | défaut à corriger: le mât coupe la porte en deux |
| `d1` (maison effondrée, décor) | (104,5; 149) | `veilleuse-14` | 0,5 m    | défaut à corriger: la porte est dessinée         |
| `g3` (la poste)                | (112; 149)   | `veilleuse-16` | 0,71 m   | défaut à corriger: le mât est sur la marche      |
| `g4` (le dispensaire)          | (129; 149)   | `veilleuse-20` | 0,71 m   | défaut à corriger: le mât coupe la porte en deux |

Au bord, hors de la règle: `veilleuse-24` (`g6`) et `veilleuse-8` (`g2`), à 1,58 m, touchent la case d'arrivée sans mordre dessus. À regarder en déplaçant les autres.

### Hautefonte

| Bâtiment                        | Porte      | Objet                    | Distance | Avis                                                                                                                                |
| ------------------------------- | ---------- | ------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `kiosque` (le kiosque de Nanou) | (136; 370) | `ville-tablette-kiosque` | 1,5 m    | à regarder: la « porte » est le guichet d'après le plan, donc sans doute voulu à déclarer; mais la tablette est détachée du kiosque |

### Aubrune

| Bâtiment | Porte      | Objet                   | Distance | Avis                                                                                                                               |
| -------- | ---------- | ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `forge`  | (266; 106) | `fete-lumignon-barnabe` | 1,58 m   | à regarder: la baie fait 2,6 m et le lumignon (nuit des lumignons seulement) mord son bord ouest de 0,3 m; un pas à l'ouest suffit |
| `moulin` | (138; 118) | `moulin-friche-1`       | 0,71 m   | voulu à déclarer: « l'herbe monte au pied de la porte tant que la vanne est fermée »; elle part quand le moulin tourne             |

### Écartés par rapport à la première mesure

- Au mur d'après leur fiche (famille `mural`): `lanterne-halte`, `lanterne-epicerie`, `lanterne-cafe`. Aucune exception à écrire.
- À côté de la porte, hors de sa bande: `ardoise-fournil`, `ardoise-ferme`, les lumignons `solange`, `honorine-1`, `honorine-2`, `achille`, `colette`, `ville-depot-caisse-1`, `lampe-etal-1` (posée sur son étal).

## Autres incohérences de voisinage

Sans règle: ce que montrent les planches, complété à Aubrune par la place calculée des fenêtres et des portes de service.

### Aubrune

- `tonnelet-logis` (204,5; 146,5): **devant la porte de service** nord du logis de la ferme, contre sa marche. Défaut. Image: [voisinage.webp](captures/2026-12-30-portes/voisinage.webp), à gauche.
- `ardoise-fournil` (234,5; 106,5): devant la vitrine est du fournil. Planche, vignette `fournil`.
- `caisses-epicerie` (194,5; 113,5): devant la vitrine nord de l'épicerie, 0,6 m de haut. Voulu d'après son « pourquoi » (cageots de légumes). Vignette `epicerie`.
- `ardoise-ferme` (206,5; 153,5): devant une fenêtre du logis, quand la ferme est habitée. `voisinage.webp`, au milieu.
- `tonnelet-pension` (188,5; 121,5): sous une fenêtre sud de l'épicerie; bas (0,46 m), à regarder. Calculé, sans image.
- `bois-logis-1`, `bois-logis-2`: bûches sous la fenêtre étroite nord du logis; basses (0,31 m), acceptables. `voisinage.webp`, à gauche.
- `reverbere-parvis` (256,5; 81): à la caméra du jeu, sa lanterne touche le bas du portail de l'église. Place déjà discutée (revue 3, N17). Vignette `eglise`.

### Hautefonte

Tout est sur la planche, vignette entre parenthèses.

- `ville-suite-aig-reverbere` (53,5; 456,5): réverbère collé à la façade, devant la vitrine de l'horlogerie, dont il coupe l'enseigne (`suite-g-terminus-2-o-s`). Défaut, au bord de la zone jouable.
- Bancs adossés à des vitrines, qu'ils masquent en partie: `banc-aiguilleurs` devant la mercerie (`g-aiguilleurs-e-o`), `ville-horloge-banc-176-64` devant la mercerie (`hotel-voyageurs-o`), `ville-tramways-banc` devant la boulangerie (`maison-tramways-o`), `ville-lampisterie-banc-127-162` devant la pharmacie (`cite-o`), `ville-aiguilleurs-banc-53-160` devant le bazar (`g-terminus-2-o`). À regarder ensemble: une même habitude de pose.
- `ville-banc-depot` (211,5; 400): contre le vantail ouvert de la deuxième halle du dépôt (`depot-trams-2`). À regarder.
- `ville-depot-etabli` (211,5; 376,5) et `ville-depot-caisse-1` (211,5; 379,8): de part et d'autre de la porte de l'atelier, l'établi à moins d'un mètre du vantail (`depot-trams-atelier`). Le passage reste libre.
- `ville-colonne-depot` (210,5; 411,5): colonne d'affiches plantée devant le vantail ouvert de la troisième halle (`depot-trams-3`). À regarder.
- `ville-tablette-kiosque`: détachée du kiosque, au milieu du dallage (`kiosque`).

### Combe-Veilleuse

- `veilleuse-10` (89,5; 149,5): devant une fenêtre de l'auberge `g2`. `voisinage.webp`, à droite. Défaut de la même famille: les veilleuses suivent un pas régulier le long du mur, sans tenir compte des façades.
- `g8c`: la porte ouest donne sur la berge du torrent, sans chemin ni palier. C'est le plan, pas un objet: à regarder.

## Limites

- Une seule porte par bâtiment, celle du plan. Les portes de service d'Aubrune ont été contrôlées à part pour ce relevé (un cas, ci-dessus); les portes peintes des boutiques d'Hautefonte ne l'ont été qu'à l'œil.
- Largeur d'une porte: celle de la fiche du bâtiment, sinon une case. Les porches et les halles d'Hautefonte sont dessinés plus larges, et aucune donnée du plan ne le dit.
- Les objets qui n'existent que sous condition sont jugés par la règle, mais la planche ne montre que ceux de son moment. `fete-lumignon-barnabe` n'a pas été vu en image.
- La végétation semée par le rendu (touffes, cailloux) et les passants ne sont pas jugés.
