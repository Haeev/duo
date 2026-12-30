# Portes dégagées: relevé du 30 décembre 2026

Demande du client (2026-12-30): « des éléments sont devant des portes, ou placés de manière incohérente ». Règle `porte-batiment` de `pnpm coherence <lieu>` (`games/la-petite-ligne-2/outils/lieu/coherence-portes.ts`): rien de posé au sol sur la case d'arrivée d'une porte ni dans le mètre devant elle. Elle sort en **alerte** tant que ce relevé a des cas; à zéro dans les trois lieux, `portes_dehors.gravite` de `donnees-src/pose/regles.json` passe à `erreur`.

Trois règles voisines, elles aussi en alerte (`outils/lieu/coherence-abords.ts`, réglage `abords_dehors`): `vitrine` (rien de plus haut que l'appui d'une ouverture vitrée devant elle), `debouche` (le bout d'un passage piéton, sur deux mètres et une épaule de chaque côté des bandes), `axe-de-chemin` (l'axe d'un chemin là où il entre sur une place).

Aucune pose n'a été corrigée ici: chaque lieu a son équipe. Un cas « voulu » se déclare dans `plan/dehors/exceptions.json` du lieu, avec sa raison. Distances: du centre de l'objet au milieu de la porte.

| Lieu            | Portes contrôlées       | `porte-batiment` | `vitrine`                | `debouche`           | `axe-de-chemin`        | Planche                                                                               |
| --------------- | ----------------------- | ---------------- | ------------------------ | -------------------- | ---------------------- | ------------------------------------------------------------------------------------- |
| Aubrune         | 27                      | 2                | 1                        | aucun passage piéton | 0 (2 entrées)          | [portes-aubrune.webp](captures/2026-12-30-portes/portes-aubrune.webp)                 |
| Hautefonte      | 65 + les portes peintes | 14               | 92                       | 8, pour 7 objets     | 0 (3 entrées)          | [portes-hautefonte.webp](captures/2026-12-30-portes/portes-hautefonte.webp)           |
| Combe-Veilleuse | 21                      | 6                | à l'œil (donnée absente) | aucun passage piéton | aucune entrée de place | [portes-combe-veilleuse.webp](captures/2026-12-30-portes/portes-combe-veilleuse.webp) |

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

Au bord, hors de la règle des portes: `veilleuse-24` (`g6`) et `veilleuse-8` (`g2`), à 1,58 m, touchent la case d'arrivée sans mordre dessus. À regarder en déplaçant les autres.

### Hautefonte

| Bâtiment                        | Porte      | Objet                    | Distance | Avis                                                                                                                                |
| ------------------------------- | ---------- | ------------------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `kiosque` (le kiosque de Nanou) | (136; 370) | `ville-tablette-kiosque` | 1,5 m    | à regarder: la « porte » est le guichet d'après le plan, donc sans doute voulu à déclarer; mais la tablette est détachée du kiosque |

Les **portes peintes** des immeubles de ville, que le plan ne connaît pas, se jugent aussi (relecture LB04): treize cas de plus. Ils viennent des mêmes habitudes de pose que les vitrines, à corriger ensemble.

- Mobilier de rue sur un seuil, défauts: `banc-terminus-est` (la porte du plan de `cite-e`, peinte plus large qu'une case), `ville-terminus-banc-73-133`, `fontaine-carrefour-terminus`, `ville-carrefour-lampisterie-no` et `candelabre-lampisterie-o` (`g-lampisterie-o-e`), `ville-feu-terminus`.
- Commerces dont l'étalage déborde sur la porte de l'immeuble, défauts: `depot-presse-lampisterie`, `chaise-rempailleur-2`, `ville-rempailleur-paille`, `ardoise-cafe-employes`, `cagette-brasserie`, `ville-compagnie-s-caisse-95-109`, `ville-terminus-caisse-38-133`.

### Aubrune

| Bâtiment | Porte      | Objet                   | Distance | Avis                                                                                                                               |
| -------- | ---------- | ----------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `forge`  | (266; 106) | `fete-lumignon-barnabe` | 1,58 m   | à regarder: la baie fait 2,6 m et le lumignon (nuit des lumignons seulement) mord son bord ouest de 0,3 m; un pas à l'ouest suffit |
| `moulin` | (138; 118) | `moulin-friche-1`       | 0,71 m   | voulu à déclarer: « l'herbe monte au pied de la porte tant que la vanne est fermée »; elle part quand le moulin tourne             |

### Écartés par rapport à la première mesure

- Au mur d'après leur fiche (famille `mural`): `lanterne-halte`, `lanterne-epicerie`, `lanterne-cafe`. Aucune exception à écrire.
- À côté de la porte, hors de sa bande: `ardoise-fournil`, `ardoise-ferme`, les lumignons `solange`, `honorine-1`, `honorine-2`, `achille`, `colette`, `ville-depot-caisse-1`, `lampe-etal-1` (posée sur son étal).

## Débouchés de passages piétons (Hautefonte)

Image: [debouches-hautefonte.webp](captures/2026-12-30-portes/debouches-hautefonte.webp).

| Objet                              | Place          | Avis                                                                                           |
| ---------------------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| `ville-marche-candelabre-n`        | (200,5; 381,5) | défaut à corriger: au ras des bandes, sur le terre-plein du marché (cas signalé par la maître) |
| `ville-lamp-candelabre-cite`       | (125,5; 428,5) | défaut à corriger: au milieu du débouché                                                       |
| `tilleul-bd-o-106`                 | (189,5; 385,5) | défaut à corriger: le tronc est au milieu du débouché                                          |
| `ville-terminus-refuge-candelabre` | (93,5; 420)    | à regarder: au bord des deux passages qui se rejoignent sur le refuge                          |
| `ville-colonne-depot`              | (210,5; 411,5) | à regarder: au bout du passage devant la troisième halle, et devant son vantail                |
| `ville-depot-traverses`            | (211,5; 402,7) | à regarder: les traverses bouchent la moitié de l'autre bout du même passage                   |
| `ville-carrefour-lampisterie-no`   | (114,6; 412,4) | à regarder: au coin de l'immeuble, tout au bout de la bande; on passe devant                   |

## Vitrines et enseignes

### Aubrune

`ardoise-fournil` (234,5; 106,5), 0,93 m de haut devant une vitrine dont l'appui est à 0,85 m: à regarder, un pas de côté suffit. Seul cas de la règle.

### Hautefonte: 92 alertes

L'outil lit la place des 857 devantures par le calcul même du rendu (`outils/lieu/travees.ts` appelle `buildingsByTile`; `tests/travees-outil.test.ts` compare chaque pan et chaque travée). Décision de la maître (30 décembre): ce qui atteint l'enseigne (3,17 m) sort toujours; ce qui dépasse le pied de la vitre (0,42 m) sort aussi, sauf le mobilier du commerce, reconnu à sa famille de pose (`devanture.commerce`: comptoir, étal, panneau, siège, table). Image: [vitrines-hautefonte.webp](captures/2026-12-30-portes/vitrines-hautefonte.webp). La liste entière: `pnpm coherence hautefonte`.

- **Enseigne coupée, défauts (10)**: neuf colonnes d'affiches, `ville-terminus-colonne-32-133`, `-80-133`, `-128-133`, `-160-133`, `ville-voyageurs-colonne-166-104`, `ville-aiguilleurs-colonne-53-86`, `-53-150`, `ville-compagnie-s-colonne-95-117`, `ville-colonne-bd-s` (sans image); et le réverbère `ville-suite-aig-reverbere`.
- **Bancs adossés à une vitrine, défauts (15)**: `banc-aiguilleurs`, `banc-terminus-ouest`, `banc-terminus-est`, `banc-lampisterie-cite`, `terminus-est-banc`, `ville-tramways-banc`, et neuf bancs semés (`ville-horloge-`, `ville-voyageurs-`, `ville-terminus-`, `ville-aiguilleurs-`, `ville-lampisterie-banc-*`).
- **À regarder**: `ville-lamp-horloge-cite` (2,95 m) et `ville-tramways-plan` (2,62 m) passent sous l'enseigne mais masquent la vitrine; deux pompes, une boîte aux lettres, trois braseros, deux objets de livraison.
- **Voulus à déclarer**: neuf palissades (elles ferment la rue de travers), par une exception.
- **Devant les grandes baies de la gare, du siège, de la rampe, du dépôt et des faces sur cour (27)**: les cotes peintes sont dans `devanture.baies`. Des bancs et une colonne d'affiches, défauts comme ailleurs (`banc-parvis-0`, `-1`, `-2`, `arret-tp-banc`, `ville-compagnie-banc-18-40`, `ville-compagnie-colonne-24-40`); des tableaux des trains, avis, braseros et outils du dépôt, à regarder; l'arche du porche et ses deux piles, qui sont de l'architecture, à déclarer.
- **Marchandise à marquer au plan (15)**: le champ `commerce` de la pose dit de quel commerce elle est; devant ce commerce elle ne sort plus, devant un autre elle reste une alerte. Essayé en mémoire: quatorze alertes de moins à Hautefonte une fois les champs écrits, quinze avec la table aux journaux.
  - `fleuriste`: `pots-du-fleuriste-384`, `-386`, `-388`, `fleuriste-lamp-1`, `fleuriste-lamp-2`
  - `mercerie`: `caisse-tout-a-un-euro`, `mercerie-sud-bobines`
  - `librairie`: `librairie-malle`, `cartons-librairie`
  - `cafe`: `caisse-brasserie`, `caisses-suzon`
  - `chapelier`: `caisse-chapelier`; `bazar`: `bazar-lampisterie`; `cremerie`: `bidons-cremier`
  - `cafe` aussi pour `ville-terminus-journaux`: vu de près, ce n'est pas un kiosque mais une table basse (0,57 m) contre la devanture d'un café. Elle n'en cache que le pied, la porte voisine est libre: pas une vraie gêne. Son « pourquoi » parle d'un bouquiniste, qui n'a pas de boutique là: à récrire (les journaux du café), sinon la déplacer devant un marchand de journaux.
- **Avis publics devant une vitrine, défauts (6)**: `affiche-palissade-aiguilleurs`, `affiche-palissade-terminus`, `ville-avis-palissade-compagnie`, `ville-tramways-tarifs`, `ville-tramways-avis`, `ville-dortoir-avis`. Ils ont leur famille de pose, `avis`, à part des ardoises de commerce (`panneau`).

### Combe-Veilleuse, relevé à l'œil

Le plan n'a pas encore de devantures; celles de l'étude `captures/2026-12-30-combe-abandon/enseignes.webp` montrent ce qui gênera quand elles entreront:

- `veilleuse-24` (`g6`, la fruitière): coupe l'enseigne en deux (« FRUIT », la lanterne, « ERE »). Défaut.
- `veilleuse-8` (`g2`, l'auberge): contre le montant de la porte, elle touche presque l'enseigne à la caméra du jeu. Défaut.
- `veilleuse-12` (`g5`, le tabac): devant la porte, et au bord du bandeau. Déjà un cas de porte.

**Portes de l'étude et portes du plan**: les fiches de l'étude (`assets-src/decors/combe-veilleuse/maisons/`) mettent la porte de `g6` à x = 140 et celle de `g5` à x = 94,8; le plan, à 142 et 97. Le plan fait foi (ADR 0024): les fiches s'alignent sur lui.

### Suite à faire: devantures closes et enseignes au manifeste

Accordé sur le principe, à faire avec la livraison des maisons de Combe, pas avant. L'assembleur écrit au manifeste, à côté de `lueurs`, les devantures closes et les enseignes qu'il pose (place, largeur, bas, hauteur, normale); la règle `vitrine` les lit ensuite.

- `assets-src/decors/batiments-aubrune/assembleur.py`: `lueurs` ne reçoit que les vitrines ouvertes; les enseignes (`_option`) n'y sont pas.
- `src/donnees/schemas/batiment.ts`: le champ neuf du manifeste.
- `assets/lieux/<lieu>/batiments/batiments.json`: à refabriquer. À vérifier: si les GLB sont à reconstruire.
- `outils/coherence.ts` (`vitragesDuLieu`): lire le champ neuf.

## Autres incohérences de voisinage

Sans règle: ce que montrent les planches, complété à Aubrune par la place calculée des fenêtres et des portes de service.

### Aubrune

- `tonnelet-logis` (204,5; 146,5): **devant la porte de service** nord du logis de la ferme, contre sa marche. Défaut. Image: [voisinage.webp](captures/2026-12-30-portes/voisinage.webp), à gauche.
- `caisses-epicerie` (194,5; 113,5): devant la vitrine nord de l'épicerie, 0,6 m de haut. Voulu d'après son « pourquoi » (cageots de légumes). Vignette `epicerie`.
- `ardoise-ferme` (206,5; 153,5): devant une fenêtre du logis, quand la ferme est habitée. `voisinage.webp`, au milieu.
- `tonnelet-pension` (188,5; 121,5): sous une fenêtre sud de l'épicerie; bas (0,46 m), à regarder. Calculé, sans image.
- `bois-logis-1`, `bois-logis-2`: bûches sous la fenêtre étroite nord du logis; basses (0,31 m), acceptables. `voisinage.webp`, à gauche.
- `reverbere-parvis` (256,5; 81): à la caméra du jeu, sa lanterne touche le bas du portail de l'église. Place déjà discutée (revue 3, N17). Vignette `eglise`.

### Hautefonte

Tout est sur la planche, vignette entre parenthèses.

- `ville-banc-depot` (211,5; 400): contre le vantail ouvert de la deuxième halle du dépôt (`depot-trams-2`). À regarder.
- `ville-depot-etabli` (211,5; 376,5) et `ville-depot-caisse-1` (211,5; 379,8): de part et d'autre de la porte de l'atelier, l'établi à moins d'un mètre du vantail (`depot-trams-atelier`). Le passage reste libre.
- `ville-tablette-kiosque`: détachée du kiosque, au milieu du dallage (`kiosque`).

### Combe-Veilleuse

- `veilleuse-10` (89,5; 149,5): devant une fenêtre de l'auberge `g2`. `voisinage.webp`, à droite. Défaut de la même famille: les veilleuses suivent un pas régulier le long du mur, sans tenir compte des façades.
- `g8c`: la porte ouest donne sur la berge du torrent, sans chemin ni palier. C'est le plan, pas un objet: à regarder.

## Le relief de Combe

Planche refaite avec le relief en étages. Rien n'est posé en haut ni au pied de l'escalier, et aucune porte ne donne contre un mur de soutènement; les maisons du sud ouvrent à l'ouest, sur la cour ou le passage entre deux maisons. Vu à l'œil: l'accès à pied à chaque porte n'a pas été calculé.

## Règle de nuit, en attente

Toute trouvaille ramassable la nuit doit avoir une flamme allumée à cette heure à moins de 5 m à pied, un mur compte. Rien n'est codé: la règle attend le lot du contenu de Combe et le réveil par quartier. Il lui faudrait deux champs au plan:

- sur une trouvaille, les heures ou la condition où elle se ramasse la nuit;
- sur une flamme (veilleuse, brasero), la condition et les heures où elle est allumée, histoire comprise.

## Limites

- **Combe-Veilleuse: vitrines non jugées**, faute de manifeste des bâtiments. `pnpm coherence` le dit (« NON JUGÉ ») et `--strict` échoue tant que c'est le cas.
- **La tour de l'Horloge et le kiosque** n'ont pas de travées au rendu: la règle `vitrine` ne les juge pas, et la commande les nomme.
- Les portes jugées sont celle du plan et, en ville, celles que le rendu peint. Les portes de service d'Aubrune ont été contrôlées à part pour ce relevé (un cas, ci-dessus); les portes peintes des boutiques d'Hautefonte comptent avec leur vitrine, pas comme des portes.
- Largeur d'une porte: celle de la fiche du bâtiment, sinon une case. Les porches et les halles d'Hautefonte sont dessinés plus larges, et aucune donnée du plan ne le dit.
- Les objets qui n'existent que sous condition sont jugés par la règle, mais la planche ne montre que ceux de son moment. `fete-lumignon-barnabe` n'a pas été vu en image.
- La végétation semée par le rendu (touffes, cailloux) et les passants ne sont pas jugés.
