# Tranche 1, « le lait »: à construire dans cet ordre

72 fiches, 59 éléments à poser, 13 modèles, 18 320 octets de code, dont 3 200 au démarrage. Onze étapes; chacune se regarde avant la suivante. Les fiches sont prêtes dans `fiches.json`, les places dans `ferme.json`; rien n'est à inventer.

**Cette tranche ne se montre pas seule comme « la ferme finie ».** À la mesure sévère, 86,3 % de ses écrans n'ont aucun geste varié, et 50,2 % n'ont rien à voir ni à faire: tout l'est reste comme aujourd'hui. **Les trois tranches sont dues.**

## Avant de commencer

- **Ce qui doit être entré:** le poids par lieu (`claude/hautefonte-poids-par-lieu-1`: données à 3,5 Mo, décors en 16 bits) et les bêtes (`claude/aubrune-lot-k-1`: `coat`, `neverFades`, `robes.ts`, `betes.ts`, le pas). La tranche prend 78 727 octets de données, il en reste 254 560; 154 730 octets de décors sur 1 560 488.
- **`contenu` et `essai`.** Dans `fiches.json`, `contenu` est la fiche voulue. Quand elle a besoin d'un champ que le jeu refuse encore, `essai` est celle qu'il charge aujourd'hui. **Si les schémas entrent d'abord (lot C, premier temps), `essai` ne sert pas.** Les trois ressources des soins (`auge-a-remplir`, `linge-de-margot`, `orniere`) n'existent que pour lui: ne pas les copier.
- **Deux fiches remplacent des fiches du jeu:** `leon-quotidien` et `paulin-quotidien`. Elles entrent avec les horaires, à la quatrième étape, ni avant ni après.
- **Tranche 1 sans betterave:** retirer `betterave` des `accepts`, l'objet arrive à la tranche 2.
- **On pose avec l'atelier** (`pnpm atelier poser`), à la place et à la rotation des tableaux, puis `pnpm lieu aubrune` et `pnpm coherence aubrune`. Une bête regarde le sud à la rotation 0, l'est à 1, le nord à 2, l'ouest à 3.
- **Les conditions** à écrire dans le plan du lieu, au fur et à mesure: `barriere-fermee`, `barriere-ouverte`, `betes-dehors`, `grelot-grand`, `laitieres-au-pre`, `laitieres-rentrees`, `veau-ne`. Leur contenu est dans `ferme.json`, `conditions`. Tout ne s'ouvre qu'une fois le gué refait.
- **Vérifié sur le clone:** les onze étapes, posées l'une après l'autre avec les fiches `essai`, se fabriquent sans erreur, et 111 essais du jeu passent à chacune (données, accès, commerces, cuisine, friche, dialogues). Les fiches `contenu` ne se chargent pas encore: leurs champs attendent le lot C.

## Les modèles, dans deux hypothèses

| | Normales en 16 bits entrées | Pas entrées |
|---|---|---|
| Place dans les décors d'Aubrune | 1 560 488 | 150 116 |
| Ce que la tranche demande | 154 730, reste 1 405 758 | 161 906, **il manque 11 790** |
| Ce qui attend | rien | **le tas de fumier (8 000) et le quai aux bidons (10 400),** livrés à la tranche 2 |
| Après cela | | 143 506, reste 6 610 |
| **Le veau** | gardé | **gardé** |
| Vrai vide, au printemps | 86,3 % | 88,0 % |

- **Pourquoi ces deux-là.** Aucune recette ni aucun dialogue n'en dépend: on perd un bol de lait par jour (0,60 €) et trois grains. Les pigeons restent, ils n'ont pas de modèle neuf; leur grain s'achète déjà chez Margot. L'étable, la meule, la barrière, l'auge et la clôture portent la boucle.
- **Jusqu'où cela tient.** Les modèles pas encore pesés sont comptés à 80 octets par triangle; la seconde hypothèse tient jusqu'à 86,9. Au-delà, l'ornière attend aussi (3 200 octets, un soin et un panier sur trois).
- **Un seul modèle pour toutes les vaches,** la robe étant un champ de la fiche (`coat`): c'est déjà compté ainsi. Une bête ne s'efface jamais devant un joueur (`neverFades`).
- **Le poids de la vache** est celui de la planche d'étude. Avec la tête à 1,40, les triangles ne changent pas (414); à confirmer par l'artiste à la livraison.

## Quatre lots qui n'écrivent pas dans les mêmes fichiers

Tous les chemins partent de `games/la-petite-ligne-2/`. **Un fichier n'a qu'un seul lot.** Un lot qui a besoin d'une ligne chez un autre la demande.

| Lot | Qui | Ce qu'il fait | Ce qu'il attend |
|---|---|---|---|
| **M. Modèles** | artiste 3D, artiste 2D | 13 modèles, 10 vignettes | le poids par lieu |
| **C. Code** | gameplay 3D | la porte `ferme`, les briques, la marche | les bêtes du lot K, déjà écrites |
| **F. Fiches et dialogues** | game designer | 69 fiches, les rachats, les textes | les schémas de C et les modèles de M: une fiche au champ ou au modèle inconnu est refusée |
| **P. Plan et pose** | level designer | 59 éléments, conditions, postes, horaires, trajet | les fiches de F; **la fin du lot B**, qui touche `reperes.json` et les trois habitants |

### L'ordre: cinq temps

| Temps | M | C | F | P |
|---|---|---|---|---|
| **1** | la vache (`cow`), les oreilles en deux pièces | tous les schémas, la porte vide | | |
| **2** | l'étable, la clôture, la meule, le vantail, l'auge | la vache vit; nourrir; la marche | Duchesse, l'herbe, le foin | Duchesse seule: **étape 1, on la montre** |
| **3** | la corde nue, les ornières, le quai, le fumier; les vignettes | le toit; soigner; la gourmandise | les bêtes, les meubles, les récoltes, les objets, au fil des modèles | étapes 2 à 4 |
| **4** | le veau | chacun son rôle; le compte des soins | les recettes, les paniers, tous les dialogues, les rachats | étapes 5 à 9 |
| **5** | | | | étapes 10 et 11, puis la planche de chaque lieu |

M et C commencent ensemble et ne s'attendent pas. F suit M de près. P ferme la marche, et c'est lui qui regarde chaque étape à la caméra du jeu.

### Les fichiers de chaque lot

**M. Modèles**

- `assets-src/decors/ferme-aubrune/`: `ferme.toml`, `ferme.py`, `README.md`, et un `construire.sh` neuf.
- `assets/commun/decors/aubrune-ferme.glb` (neuf) et `assets/commun/decors/decors.json`: `calf`, `clothesline-bare`, `cow`, `cow-shed`, `dung-heap`, `field-fence-5`, `field-gate`, `field-trough`, `haystack`, `milk-stand`, `trough-water`, `wheel-rut`, `wheel-rut-filled`.
- `assets-src/interface-encre/vignettes/` et `assets/commun/interface/vignettes/<objet>.svg`, `-48.png`, `-96.png`: `baratte-de-paulin`, `caille-aux-mures`, `creme-aux-noisettes`, `foin`, `herbe`, `lait`, `lait-cremeux`, `noisette`, `pots-de-duchesse`, `tabouret-de-paulin`.

**C. Code**

- Neufs: `src/simulation/ferme/` (`porte.ts`, `moteur.ts`, `marche.ts`, `soigner.ts`, `a-deux.ts`, `reglages.ts`, `README.md`), `src/donnees/schemas/ferme.ts` (le trajet, les gestes à deux), `donnees/_gabarits/geste-a-deux.jsonc` et `marche.jsonc`, `tests/ferme-marche.test.ts`, `tests/ferme-soigner.test.ts`, `tests/ferme-a-deux.test.ts`.
- Schémas: `src/donnees/schemas/rue-briques.ts` (`care`; `favourite` et `texts` sur `feed`), `src/donnees/schemas/briques.ts` (`fedToday` et `duo` sur `harvest`), `src/donnees/charger.ts`, `src/donnees/valider.ts`, `donnees/_gabarits/meuble.jsonc`.
- État et événements: `src/etat/briques.ts`, `src/etat/lieu.ts`, `src/simulation/noyau/evenements.ts`, `src/interface/index.ts`.
- Branchement: `src/simulation/noyau/systemes-de-lieu.ts` et `systemes-de-lieu-tous.ts`, `src/simulation/briques/{types,visee,index,geste,cueillir}.ts`, `src/simulation/rue/briques.ts`, `src/simulation/quetes/valider.ts` (les faits `rue.soin.*`).
- Rendu: `src/rendu/lieu/betes.ts`, `src/rendu/lieu/lieu.ts`, `src/rendu/lieu/description.ts`, `src/rendu/moteur.ts` (il charge `betes.ts` avec le lieu).
- `tests/demarrage-sans-moteurs.test.ts`: la porte `ferme` dans sa liste.

**F. Fiches et dialogues**

- `donnees/commun/objets/`: `baratte-de-paulin`, `caille-aux-mures`, `creme-aux-noisettes`, `foin`, `herbe`, `lait`, `lait-cremeux`, `noisette`, `pots-de-duchesse`, `tabouret-de-paulin`.
- `donnees/commun/ressources/`: `bois-de-la-grange`, `noisetier`, `quai-aux-bidons`, `ronces-de-la-ferme`, `tas-de-fumier`, `tas-de-pierres`, `traite`, `traite-cremeuse`, `trefle`.
- `donnees/commun/meubles/`: `auge-a-remplir`, `baratte-de-paulin`, `barriere-de-pre`, `barriere-ouverte`, `biscotte`, `biscotte-a-traire`, `bois-de-la-grange`, `cloture-de-pre`, `comtesse`, `duchesse`, `duchesse-a-traire`, `etable-ouverte`, `grelot`, `linge-de-margot`, `lune`, `lune-a-traire`, `meule-a-foin`, `meule-de-foin`, `noisetier`, `orniere`, `pigeons-du-toit`, `pots-de-duchesse`, `quai-aux-bidons`, `reglisse`, `reglisse-a-traire`, `ronces-de-la-ferme`, `tabouret-de-paulin`, `tas-de-fumier`, `tas-de-pierres`, `trefle`, `veau`.
- `donnees/commun/recettes/`: `caille-aux-mures`, `creme-aux-noisettes`. `donnees/commun/gestes-a-deux/` (dossier neuf): `vache-agitee`.
- `donnees/lieux/aubrune/dialogues/`: `leon-grelot`, `leon-panier-orniere`, `leon-quotidien`, `leon-recette-lune`, `margot-biscotte-attend`, `margot-bol-maigre`, `margot-panier-linge-de-margot`, `margot-pots`, `margot-preferees`, `margot-recette-reglisse`, `margot-souvenir-lait`, `margot-veau`, `paulin-baratte`, `paulin-panier-auge-a-remplir`, `paulin-quotidien`, `paulin-tabouret`; `leon-quotidien` et `paulin-quotidien` remplacent ceux du jeu.
- `donnees/lieux/aubrune/commerces/cafe-de-la-halte.json` et `cour-des-delmas.json` (les rachats).
- `tests/habitants-aubrune.test.ts`: les faits `rue.lien.*` et `rue.soin.*` dans la liste de ceux que le jeu pose lui-même.

**P. Plan et pose**

- `donnees-src/lieux/aubrune/plan/dehors/mobilier.json` et `conditions.json`, par l'atelier.
- `donnees-src/lieux/aubrune/plan/dehors/reperes.json`: 4 points nommés. **Le lot B y ajoute deux points, les coins de la maison:** P part de sa version, et place les siens en tête de `points_nommes`, sans toucher aux autres.
- `donnees/lieux/aubrune/habitants/leon.json`, `margot.json`, `paulin.json`: les horaires seulement. Le lot B y a ajouté une ligne chacun: même règle.
- `donnees/lieux/aubrune/lieu.json` (`"systems": ["ferme"]`) et `donnees/lieux/aubrune/marches/laitieres.json` (neuf, le trajet).
- `donnees/lieux/aubrune/carte.json` et `plan.json`: fabriqués par `pnpm lieu aubrune`, jamais à la main, et par P seul.

**À la jointure,** le manager fusionne dans l'ordre M, C, F, P à chaque temps. Deux lots n'ont alors aucun fichier en commun.

## Les onze étapes, dans l'ordre où le jeu grandit

### Le poids des données, étape par étape

Mesuré, cumulé, sans la fiche du trajet. Il reste 333 287 octets sous 3,5 Mo.

| Étape | Données, cumul | Reste sous 3,5 Mo |
|---|---|---|
| 1. Une vache d'essai | 2 740 | 330 547 |
| 2. Le pré et ses bêtes | 19 880 | 313 407 |
| 3. L'étable et la traite | 30 864 | 302 423 |
| 4. La barrière et la marche | 39 466 | 293 821 |
| 5. Le bol crémeux et la gourmandise | 42 257 | 291 030 |
| 6. La vache agitée, à deux | 42 977 | 290 310 |
| 7. Les trois soins | 45 774 | 287 513 |
| 8. Le tour de la ferme | 60 233 | 273 054 |
| 9. Les deux recettes | 63 578 | 269 709 |
| 10. Le petit panier | 67 852 | 265 435 |
| 11. Le veau et les cadeaux tardifs | 78 027 | 255 260 |

## 1. Une vache d'essai

**Modèles à livrer:** vache debout (`cow`, 33 299 octets, pesé).

**Code à écrire:** la porte du système « ferme » (environ 300 octets), robe par bête (environ 0 octets), la vache vit et répond (environ 1 900 octets).

**Fiches:** objets: `herbe`, `foin`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Duchesse (`duchesse`) | `cow` | nourrir (`feed`) + champs à coder |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `duchesse-au-pre` | `duchesse` | 143,5 ; 166,5 | 3 (tête à l'ouest) | 8 h 35 à 18 h |

**C'est bon quand:** on la reconnaît à la caméra du jeu, de jour et à 18 h; elle broute, la queue bouge. **On s'arrête ici et on la montre.**

## 2. Le pré et ses bêtes

**Modèles à livrer:** clôture de pré (`field-fence-5`, 7 200 octets, estimé), meule de foin (`haystack`, 16 000 octets, estimé).

**Code à écrire:** nourrir une bête (environ 1 200 octets).

**Fiches:** ressources: `trefle`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Réglisse (`reglisse`) | `cow` | nourrir (`feed`) + champs à coder |
| Biscotte (`biscotte`) | `cow` | nourrir (`feed`) + champs à coder |
| Lune (`lune`) | `cow` | nourrir (`feed`) + champs à coder |
| Comtesse (`comtesse`) | `cow` | nourrir (`feed`) + champs à coder |
| Meule de foin (`meule-a-foin`) | `haystack` | prendre (`gather`) |
| Trèfle (`trefle`) | `wild-herbs` | récolter (`harvest`) |
| Clôture de pré (`cloture-de-pre`) | `field-fence-5` | aucun geste |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `reglisse-au-pre` | `reglisse` | 152,5 ; 150,5 | 1 (tête à l'est) | 8 h 35 à 18 h |
| `lune-au-pre` | `lune` | 138,5 ; 172,5 | 3 (tête à l'ouest) | 8 h 35 à 18 h |
| `biscotte-au-pre` | `biscotte` | 147,5 ; 180,5 | 0 (tête au sud) | 8 h 35 à 18 h |
| `comtesse` | `comtesse` | 150,5 ; 187,5 | 1 (tête à l'est) | jour et nuit |
| `pompe-du-pre` | `pompe` | 154,5 ; 150,5 | 0 (sud) | toujours |
| `foin-du-pre` | `meule-a-foin` | 138 ; 186 | 0 (sud) | toujours |
| `trefle-pre-1` | `trefle` | 153,5 ; 171,5 | 0 (sud) | toujours |
| `bois-mort-du-pre` | `branches` | 147,5 ; 153,5 | 0 (sud) | toujours |
| `portillon-de-la-rive` | `portillon-de-jardin` | 161,5 ; 146,5 | 1 (nord-sud) | toujours |
| `portillon-nord` | `portillon-de-jardin` | 161,5 ; 162,5 | 1 (nord-sud) | toujours |
| `portillon-sud` | `portillon-de-jardin` | 161,5 ; 188,5 | 1 (nord-sud) | toujours |
| `cloture-courte-1` | `cloture` | 161,5 ; 164 | 1 (nord-sud) | toujours |
| `cloture-courte-2` | `cloture` | 161,5 ; 166 | 1 (nord-sud) | toujours |
| `banc-du-noyer` | `banc-de-ferme` | 158,5 ; 187,5 | 3 (ouest) | toujours |
| `foin-de-la-grange` | `meule-a-foin` | 175 ; 172 | 0 (sud) | toujours |
| `cloture-1` | `cloture-de-pre` | 161,5 ; 143,5 | 1 (nord-sud) | toujours |
| `cloture-2` | `cloture-de-pre` | 161,5 ; 149,5 | 1 (nord-sud) | toujours |
| `cloture-3` | `cloture-de-pre` | 161,5 ; 154,5 | 1 (nord-sud) | toujours |
| `cloture-4` | `cloture-de-pre` | 161,5 ; 159,5 | 1 (nord-sud) | toujours |
| `cloture-5` | `cloture-de-pre` | 161,5 ; 173,5 | 1 (nord-sud) | toujours |
| `cloture-6` | `cloture-de-pre` | 161,5 ; 178,5 | 1 (nord-sud) | toujours |
| `cloture-7` | `cloture-de-pre` | 161,5 ; 183,5 | 1 (nord-sud) | toujours |
| `cloture-8` | `cloture-de-pre` | 161,5 ; 191,5 | 1 (nord-sud) | toujours |
| `cloture-9` | `cloture-de-pre` | 161,5 ; 196,5 | 1 (nord-sud) | toujours |
| `cloture-10` | `cloture-de-pre` | 161,5 ; 201,5 | 1 (nord-sud) | toujours |

**C'est bon quand:** on nourrit chaque bête une fois par joueur et par jour, avec ses phrases; les quatre robes se distinguent d'un coup d'œil.

## 3. L'étable et la traite

**Modèles à livrer:** étable (`cow-shed`, 27 200 octets, estimé).

**Code à écrire:** le toit qui s'efface, le vantail décalé (environ 900 octets).

**Fiches:** ressources: `traite`; objets: `lait`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Étable ouverte (`etable-ouverte`) | `cow-shed` | aucun geste |
| Duchesse (`duchesse-a-traire`) | `cow` | récolter (`harvest`) + champs à coder |
| Réglisse (`reglisse-a-traire`) | `cow` | récolter (`harvest`) + champs à coder |
| Biscotte (`biscotte-a-traire`) | `cow` | récolter (`harvest`) + champs à coder |
| Lune (`lune-a-traire`) | `cow` | récolter (`harvest`) + champs à coder |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `etable` | `etable-ouverte` | 188,5 ; 175 | 0 (sud) | toujours |
| `duchesse-a-l-etable` | `duchesse-a-traire` | 185,5 ; 174,5 | 2 (tête au nord) | 18 h 29 à 8 h |
| `reglisse-a-l-etable` | `reglisse-a-traire` | 187,5 ; 174,5 | 2 (tête au nord) | 18 h 29 à 8 h |
| `biscotte-a-l-etable` | `biscotte-a-traire` | 189,5 ; 174,5 | 2 (tête au nord) | 18 h 29 à 8 h |
| `lune-a-l-etable` | `lune-a-traire` | 191,5 ; 174,5 | 2 (tête au nord) | 18 h 29 à 8 h |
| `auge-de-l-etable-1` | `abreuvoir-de-pierre` | 186,5 ; 172,5 | 0 (sud) | toujours |
| `auge-de-l-etable-2` | `abreuvoir-de-pierre` | 190,5 ; 172,5 | 0 (sud) | toujours |
| `tabouret-de-traite` | `tabouret-de-ferme` | 186,5 ; 174,5 | 3 (ouest) | toujours |
| `lanterne-de-l-etable-1` | `lanterne-de-quai` | 186,5 ; 177,5 | 0 (sud) | toujours |
| `lanterne-de-l-etable-2` | `lanterne-de-quai` | 190,5 ; 177,5 | 0 (sud) | toujours |

**Rachats:** `lait` à 0,60 € (cafe-de-la-halte).

**C'est bon quand:** le soir, quatre vaches à l'étable; on trait à deux; on voit les joueurs sous le toit; le café achète le lait.

## 4. La barrière et la marche

**Modèles à livrer:** vantail (`field-gate`, 9 600 octets, estimé), auge (`field-trough`, 7 200 octets, estimé), eau de l'auge (`trough-water`, 800 octets, estimé).

**Code à écrire:** la marche du pré à l'étable (environ 5 620 octets), la brique « soigner » (environ 3 600 octets).

**Le trajet:** la fiche de lieu neuve (`marche` et `trajets` dans `ferme.json`): (188,5 ; 177) puis (188,5 ; 183) puis (168,2 ; 182) puis (165,8 ; 170) puis (160,5 ; 169), à 1,2 m par seconde.

**Fiches:** ressources: `auge-a-remplir`; dialogues: `leon-quotidien`, `paulin-quotidien`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Barrière de pré (`barriere-de-pre`) | `field-gate` | aucun geste |
| Barrière ouverte (`barriere-ouverte`) | `field-gate` | aucun geste |
| Auge (`auge-a-remplir`) | `field-trough` | soigner (`care`), à coder |
| Meule de foin (`meule-de-foin`) | `haystack` | s'asseoir (`sit`) |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `barriere-fermee` | `barriere-de-pre` | 161,5 ; 169 | 1 (nord-sud) | le reste du temps |
| `barriere-ouverte` | `barriere-ouverte` | 164 ; 166,5 | 0 (est-ouest) | 8 h à 9 h et 17 h 45 à 18 h 30 |
| `pan-du-passage-1` | `cloture` | 168 ; 166,5 | 0 (est-ouest) | toujours |
| `pan-du-passage-2` | `cloture` | 170 ; 166,5 | 0 (est-ouest) | toujours |
| `auge-du-passage` | `auge-a-remplir` | 164 ; 174,5 | 0 (sud) | toujours |
| `meule-de-leon` | `meule-de-foin` | 168 ; 163 | 0 (sud) | toujours |

**Horaires et postes:** Léon, Paulin (`horaires` et `points` dans `fiches.json`).

**C'est bon quand:** à 18 h, les quatre bêtes marchent, boivent, sont à leur stalle entre 18 h 29 et 18 h 33, sur les deux machines pareil; aucun sabot ne glisse; un joueur en travers est poussé vers une case où l'on marche, et sans case libre la vache attend; le matin, Paulin est à la barrière avant qu'elle s'ouvre, à 8 h; Léon et Paulin disent ce qu'ils font à chaque heure.

## 5. Le bol crémeux et la gourmandise

**Code à écrire:** le lait crémeux et la gourmandise (environ 900 octets).

**Fiches:** ressources: `traite-cremeuse`; objets: `lait-cremeux`; dialogues: `margot-souvenir-lait`, `margot-bol-maigre`, `margot-preferees`.

**Rachats:** `lait-cremeux` à 3,00 € (cafe-de-la-halte).

**C'est bon quand:** nourrie le jour même, elle rend du crémeux; à jeun, du maigre; sa gourmandise en donne un de plus.

## 6. La vache agitée, à deux

**Code à écrire:** la brique « chacun son rôle » (environ 3 200 octets).

**Fiches:** gestes-a-deux: `vache-agitee`.

**C'est bon quand:** un soir, l'un voit les oreilles, l'autre trait; trois temps calmes; deux ratés, un seul bol; seul, on trait comme avant.

## 7. Les trois soins

**Modèles à livrer:** corde à linge nue (`clothesline-bare`, 5 600 octets, estimé), ornière (`wheel-rut`, 1 600 octets, estimé), ornière comblée (`wheel-rut-filled`, 1 600 octets, estimé).

**Fiches:** ressources: `linge-de-margot`, `orniere`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Linge de Margot (`linge-de-margot`) | `clothesline` | soigner (`care`), à coder |
| Ornière (`orniere`) | `wheel-rut-filled` | soigner (`care`), à coder |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `corde-de-margot` | `linge-de-margot` | 206 ; 174,5 | 0 (sud) | toujours |
| `orniere-du-gue` | `orniere` | 184,5 ; 151,5 | 0 (sud) | toujours |

**C'est bon quand:** le linge, l'auge et l'ornière changent d'allure une fois faits, jusqu'au lendemain 6 h.

## 8. Le tour de la ferme

**Modèles à livrer:** quai aux bidons (`milk-stand`, 10 400 octets, estimé), tas de fumier (`dung-heap`, 8 000 octets, estimé).

**Fiches:** ressources: `quai-aux-bidons`, `ronces-de-la-ferme`, `bois-de-la-grange`, `tas-de-pierres`, `noisetier`, `tas-de-fumier`; objets: `noisette`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Quai aux bidons (`quai-aux-bidons`) | `milk-stand` | récolter (`harvest`), lire (`read`) |
| Ronces (`ronces-de-la-ferme`) | `bramble` | récolter (`harvest`) |
| Bois de la grange (`bois-de-la-grange`) | `woodpile` | récolter (`harvest`) |
| Tas de pierres (`tas-de-pierres`) | `rock` | récolter (`harvest`) |
| Noisetier (`noisetier`) | `berry-bush-bare` | récolter (`harvest`), lire (`read`) |
| Tas de fumier (`tas-de-fumier`) | `dung-heap` | récolter (`harvest`) |
| Pigeons (`pigeons-du-toit`) | `pigeon-spot` | nourrir (`feed`) |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `quai-aux-bidons` | `quai-aux-bidons` | 178 ; 149,5 | 0 (sud) | toujours |
| `ronces-du-gue` | `ronces-de-la-ferme` | 174,5 ; 158,5 | 0 (sud) | toujours |
| `bois-de-la-grange` | `bois-de-la-grange` | 187,5 ; 160,5 | 2 (nord) | toujours |
| `pierres-de-la-route` | `tas-de-pierres` | 179,5 ; 178,5 | 0 (sud) | toujours |
| `pommier-du-chemin` | `pommier-d-automne` | 173,5 ; 185,5 | 0 (sud) | toujours |
| `noisetier-du-gue` | `noisetier` | 188,5 ; 150,5 | 0 (sud) | toujours |
| `laisse-du-gue` | `laisse-de-crue` | 194,5 ; 140,5 | 0 (sud) | toujours |
| `etal-de-margot` | `table-a-manger` | 203 ; 162 | 2 (nord) | toujours |
| `cageot-de-margot` | `caisse-de-legumes` | 204,5 ; 162,5 | 0 (sud) | toujours |
| `banc-de-la-cour` | `banc-de-ferme` | 207,5 ; 162 | 3 (ouest) | toujours |
| `lanterne-de-la-cour` | `lanterne-de-quai` | 200,5 ; 161,5 | 0 (sud) | toujours |
| `tas-de-fumier` | `tas-de-fumier` | 188 ; 197,5 | 0 (sud) | toujours |
| `pigeons-du-toit` | `pigeons-du-toit` | 215,5 ; 150,5 | 0 (sud) | toujours |

**Rachats:** `noisette` à 0,20 € (cour-des-delmas).

**Horaires et postes:** Margot (`horaires` et `points` dans `fiches.json`).

**C'est bon quand:** le quai rend un bol, puis plus rien jusqu'au lendemain; les ronces, le bois, les pierres et le fumier se vident à l'œil et reviennent au jour de leur fiche; le noisetier ne donne qu'en sa saison; les pigeons accourent au grain; Margot est derrière son étal et achète les noisettes; la lanterne de la cour s'allume le soir; rien devant la porte du logis, ni devant celle de la grange.

## 9. Les deux recettes

**Fiches:** objets: `caille-aux-mures`, `creme-aux-noisettes`; recettes: `caille-aux-mures`, `creme-aux-noisettes`; dialogues: `margot-recette-reglisse`, `leon-recette-lune`.

**Rachats:** `caille-aux-mures` à 5,70 € (cafe-de-la-halte), `creme-aux-noisettes` à 5,50 € (cafe-de-la-halte).

**C'est bon quand:** Margot donne le caillé quand Réglisse a mangé trois jours, Léon la crème quand c'est Lune; le café achète les deux.

## 10. Le petit panier

**Code à écrire:** le compte des soins (environ 700 octets).

**Fiches:** dialogues: `margot-panier-linge-de-margot`, `paulin-panier-auge-a-remplir`, `leon-panier-orniere`.

**C'est bon quand:** quatre jours de soins sur sept, un panier, jamais deux en sept jours; les trois soins faits chaque jour, trois semaines de suite donnent trois paniers différents.

## 11. Le veau et les cadeaux tardifs

**Modèles à livrer:** veau (`calf`, 26 231 octets, pesé).

**Fiches:** objets: `baratte-de-paulin`, `tabouret-de-paulin`, `pots-de-duchesse`; dialogues: `margot-biscotte-attend`, `margot-veau`, `leon-grelot`, `margot-pots`, `paulin-tabouret`, `paulin-baratte`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Le veau (`veau`) | `calf` | nourrir (`feed`) + champs à coder |
| Grelot (`grelot`) | `cow` | nourrir (`feed`) + champs à coder |
| Baratte de Paulin (`baratte-de-paulin`) | `butter-churn` | aucun geste |
| Tabouret de Paulin (`tabouret-de-paulin`) | `stool-farm` | s'asseoir (`sit`), lire (`read`) |
| Pots de Duchesse (`pots-de-duchesse`) | `stoneware-pots` | lire (`read`) |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `veau` | `veau` | 149,5 ; 184 | 3 (tête à l'ouest) | dès un printemps, une fois né |
| `grelot-grand` | `grelot` | 153,5 ; 184,5 | 1 (tête à l'est) | vers le 80e jour |

**C'est bon quand:** jours sautés sur une partie d'essai: 10, 20 au printemps, 40, 60, 80.

## Laissé de côté, exprès

- Le meuglement: pas de place dans les sons. Le lait dans le seau, oui.
- Deux allures selon la saison pour le trèfle et le noisetier: la place existe, ce n'est pas compté.
