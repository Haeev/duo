# Tranche 1, « le lait »: à construire dans cet ordre

62 fiches, 57 éléments à poser, 12 modèles, 14 900 octets de code à l'estime. Dix étapes; chacune se regarde avant la suivante. Les fiches sont prêtes dans `fiches.json`, les places dans `ferme.json`; rien n'est à inventer.

## Avant de commencer

- **Le plafond des données à 3,5 Mo** (commit `28f2fda24`) doit être entré avant la troisième étape. La tranche en prend 69 573, il en reste 265 756.
- **Chaque modèle se pèse à son arrivée.** Place: 150 116 octets; prévu: 146 730. Si l'on dépasse, le veau attend.
- **`contenu` et `essai`.** Dans `fiches.json`, `contenu` est la fiche voulue. Quand elle a besoin d'un code pas encore écrit, `essai` est celle que le jeu charge aujourd'hui. On pose `essai`, puis `contenu` dès que le code est là. Les trois ressources des soins (`auge-a-remplir`, `linge-de-margot`, `orniere`) ne servent qu'à `essai`: elles partent avec lui.
- **Tranche 1 sans betterave:** retirer `betterave` des `accepts`, l'objet arrive à la tranche 2.
- **On pose avec l'atelier** (`pnpm atelier poser`), à la place et à la rotation des tableaux, puis `pnpm lieu aubrune` et `pnpm coherence aubrune`. Une bête regarde le sud à la rotation 0, l'est à 1, le nord à 2, l'ouest à 3.
- **Les conditions** à écrire dans le plan du lieu, au fur et à mesure: `barriere-fermee`, `barriere-ouverte`, `betes-dehors`, `grelot-grand`, `laitieres-au-pre`, `laitieres-rentrees`, `veau-ne`. Leur contenu est dans `ferme.json`, `conditions`. Tout ne s'ouvre qu'une fois le gué refait.
- **Vérifié:** les dix étapes, posées l'une après l'autre sur une copie avec les briques d'aujourd'hui, se fabriquent sans erreur, et 111 essais du jeu passent à chacune (données, accès, commerces, cuisine, friche, dialogues).

### Le poids des données, étape par étape

Mesuré, cumulé, sans la fiche du trajet. Il reste 335 329 octets sous 3,5 Mo; sous 3,2 Mo, il en resterait 20 756, et la troisième étape ne passerait plus.

| Étape | Données, cumul | Reste sous 3,5 Mo |
|---|---|---|
| 1. Une vache d'essai | 2 719 | 332 610 |
| 2. Le pré et ses bêtes | 19 239 | 316 090 |
| 3. L'étable et la traite | 29 397 | 305 932 |
| 4. La barrière et la marche | 36 210 | 299 119 |
| 5. Le bol crémeux et la gourmandise | 39 001 | 296 328 |
| 6. Les trois soins | 41 798 | 293 531 |
| 7. Le tour de la ferme | 53 705 | 281 624 |
| 8. Les deux recettes | 57 050 | 278 279 |
| 9. Le petit panier | 60 883 | 274 446 |
| 10. Le veau et les cadeaux tardifs | 68 873 | 266 456 |

## 1. Une vache d'essai

**Modèles à livrer:** vache debout (`cow`, 33 299 octets, pesé).

**Code à écrire:** robe et taille par bête (environ 800 octets), la vache vit et répond (environ 2 500 octets).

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
| `lanterne-de-l-etable-1` | `lanterne-de-quai` | 186,5 ; 178,5 | 0 (sud) | toujours |
| `lanterne-de-l-etable-2` | `lanterne-de-quai` | 190,5 ; 178,5 | 0 (sud) | toujours |

**Rachats:** `lait` à 0,60 € (cafe-de-la-halte).

**C'est bon quand:** le soir, quatre vaches à l'étable; on trait à deux; on voit les joueurs sous le toit; le café achète le lait.

## 4. La barrière et la marche

**Modèles à livrer:** vantail (`field-gate`, 9 600 octets, estimé), auge (`field-trough`, 7 200 octets, estimé), eau de l'auge (`trough-water`, 800 octets, estimé).

**Code à écrire:** la marche du pré à l'étable (environ 4 300 octets).

**Le trajet:** la fiche de lieu neuve (`marche` et `trajets` dans `ferme.json`): (188,5 ; 177) puis (188,5 ; 183) puis (168,2 ; 182) puis (165,8 ; 170) puis (160,5 ; 169), à 1,2 m par seconde.

**Fiches:** ressources: `auge-a-remplir`.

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

**C'est bon quand:** à 18 h, les quatre bêtes marchent, boivent, sont à leur stalle entre 18 h 29 et 18 h 33, sur les deux machines pareil; aucun sabot ne glisse; un joueur en travers est écarté.

## 5. Le bol crémeux et la gourmandise

**Code à écrire:** le lait crémeux et la gourmandise (environ 900 octets).

**Fiches:** ressources: `traite-cremeuse`; objets: `lait-cremeux`; dialogues: `margot-souvenir-lait`, `margot-bol-maigre`, `margot-preferees`.

**Rachats:** `lait-cremeux` à 2,60 € (cafe-de-la-halte).

**C'est bon quand:** nourrie le jour même, elle rend du crémeux; à jeun, du maigre; sa gourmandise en donne un de plus.

## 6. Les trois soins

**Modèles à livrer:** corde à linge nue (`clothesline-bare`, 5 600 octets, estimé), ornière (`wheel-rut`, 1 600 octets, estimé), ornière comblée (`wheel-rut-filled`, 1 600 octets, estimé).

**Code à écrire:** la brique « soigner » (environ 3 600 octets).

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

## 7. Le tour de la ferme

**Modèles à livrer:** quai aux bidons (`milk-stand`, 10 400 octets, estimé).

**Fiches:** ressources: `quai-aux-bidons`, `ronces-de-la-ferme`, `bois-de-la-grange`, `tas-de-pierres`, `noisetier`; objets: `noisette`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Quai aux bidons (`quai-aux-bidons`) | `milk-stand` | récolter (`harvest`), lire (`read`) |
| Ronces (`ronces-de-la-ferme`) | `bramble` | récolter (`harvest`) |
| Bois de la grange (`bois-de-la-grange`) | `woodpile` | récolter (`harvest`) |
| Tas de pierres (`tas-de-pierres`) | `rock` | récolter (`harvest`) |
| Noisetier (`noisetier`) | `berry-bush-bare` | récolter (`harvest`), lire (`read`) |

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

**Rachats:** `noisette` à 0,20 € (cour-des-delmas).

**Horaires et postes:** Margot (`horaires` et `points` dans `fiches.json`).

**C'est bon quand:** la tournée se fait d'une traite; `economie_ferme.py` tient ses cibles.

## 8. Les deux recettes

**Fiches:** objets: `caille-aux-mures`, `creme-aux-noisettes`; recettes: `caille-aux-mures`, `creme-aux-noisettes`; dialogues: `margot-recette-reglisse`, `leon-recette-lune`.

**Rachats:** `caille-aux-mures` à 4,90 € (cafe-de-la-halte), `creme-aux-noisettes` à 4,70 € (cafe-de-la-halte).

**C'est bon quand:** Margot donne le caillé quand Réglisse a mangé trois jours, Léon la crème quand c'est Lune; le café achète les deux.

## 9. Le petit panier

**Code à écrire:** le compte des soins (environ 700 octets).

**Fiches:** dialogues: `margot-panier-linge-de-margot`, `paulin-panier-auge-a-remplir`, `leon-panier-orniere`.

**C'est bon quand:** quatre jours de soins, un panier, jamais deux en sept jours.

## 10. Le veau et les cadeaux tardifs

**Modèles à livrer:** veau (`calf`, 26 231 octets, pesé).

**Fiches:** objets: `baratte-de-paulin`; dialogues: `margot-biscotte-attend`, `margot-veau`, `leon-grelot`, `margot-pots`, `paulin-tabouret`, `paulin-baratte`.

| Fiche de meuble | Modèle | Geste et brique |
|---|---|---|
| Le veau (`veau`) | `calf` | nourrir (`feed`) + champs à coder |
| Grelot (`grelot`) | `cow` | nourrir (`feed`) + champs à coder |
| Baratte de Paulin (`baratte-de-paulin`) | `butter-churn` | aucun geste |

| À poser | Fiche | Place | Rotation | Quand |
|---|---|---|---|---|
| `veau` | `veau` | 151 ; 182,5 | 3 (tête à l'ouest) | dès un printemps, une fois né |
| `grelot-grand` | `grelot` | 153,5 ; 184,5 | 1 (tête à l'est) | vers le 80e jour |

**C'est bon quand:** jours sautés sur une partie d'essai: 10, 20 au printemps, 40, 60, 80.

## Laissé de côté, exprès

- La vache agitée (à deux, chaque soir): elle attend ta réponse. Si c'est oui, elle vient après la cinquième étape: 3 200 octets de code, et les oreilles en deux pièces, à prévoir dès la première vache.
- Le meuglement: pas de place dans les sons. Le lait dans le seau, oui.
- Le tas de fumier et les pigeons: tranche 2.
