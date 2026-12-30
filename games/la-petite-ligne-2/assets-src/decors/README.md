# Décors: sources des modèles du lieu

Tout ce que le jeu dessine dehors et dans les pièces sort de trois chaînes encrées:

| Chaîne                 | Ce qu'elle fait                                                                                                                                         | Sorties                                                                   |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `recoltables-aubrune/` | arbres, buissons, récoltes, potager, haies, meubles, mobilier, objets d'intérieur, luminaires, fêtes, ouvrages, trains vus du dehors                    | `assets/commun/decors/aubrune-*.glb` et le manifeste `decors.json`        |
| `batiments-aubrune/`   | les bâtiments du bourg et le jeu de pièces de façade                                                                                                    | `assets/lieux/aubrune/batiments/`                                         |
| `mobilier-ville/`      | le mobilier de ville d'Hautefonte: colonne d'affiches, candélabre, fiacre, abri et caisses de tram, banc, fontaine, grille, bouche d'égout, boîte jaune | `assets/commun/decors/ville-mobilier.glb` et ses entrées de `decors.json` |

Chacune a son README (recette d'ajout sans code, contrôle, planche sur le rendu du jeu).

Toutes les constructions passent par `assets-src/construire-ou-arreter.sh`: si l'une échoue ou s'interrompt, elle montre tout ce qu'elle a dit, remet les fichiers d'avant et sort en erreur. Une seule construction à la fois: la seconde refuse. Un contrôle qui échoue après une construction réussie laisse les fichiers neufs, exprès, pour qu'on les regarde (`git checkout` les rend). Interrompue pendant la mise en forme ou le contrôle, elle remet aussi ceux d'avant. Tuée net (SIGKILL, coupure de courant), c'est la construction suivante, de n'importe quelle chaîne, qui les remet; si la sauvegarde s'est perdue (redémarrage), toutes refusent tant que le verrou `.construction-en-cours` n'est pas effacé à la main, après `git status`. Non prouvé: deux constructions qui reprennent ensemble un verrou mort. La reprise n'est donnée qu'à une seule, mais la course d'origine n'a jamais été reproduite (0 sur 40, avec l'ancien script comme avec le nouveau): l'essai GN07 montre que le nouveau tient, pas que l'ancien cédait. Une chaîne neuve fait pareil (`SORTIES` nomme ce qu'elle écrit, un chemin par ligne): `tests/verificateur-des-decors.test.ts` lit les `construire*.sh` sur le disque et éprouve chacun.

`reperes-communs/` est une petite chaîne à part, pour ce que **plusieurs lieux** montrent: le point à fouiller et le creux déjà fouillé (`dig-spot`, `dig-spot-bare`), et le tronc à fente des commerces sans vendeur (`coin-box`, meuble `tronc-a-fente`), dans `assets/commun/decors/commun-reperes.glb`. Aucune chaîne de lieu ne réécrit ce fichier, et elle ne réécrit celui de personne.

### Ajouter un repère commun

1. La forme existe déjà: copie une entrée `[[modeles]]` de `reperes-communs/reperes.toml`, change `id` et `graine`.
2. Une forme neuve: une `sorte` de plus dans `repere` (`recoltables-aubrune/familles.py`), puis l'entrée.
3. `etats = ["bare"]` si le repère change une fois vidé: il lui faut les deux dessins.
4. Une teinte ou un matériau de plus: une ligne dans `[teintes]` ou `[materiaux]`, sous le même nom que dans `recoltables.toml`.
5. `bash games/la-petite-ligne-2/assets-src/decors/reperes-communs/construire.sh`: doit finir par `0 erreur(s)`. Une `sorte` mal écrite arrête tout et montre le message; un nom de chaîne, une option ou un identifiant de `--seuls` inconnus sont des erreurs.
6. Branche la fiche du meuble: `"model": "<id>"`. Un meuble dont le modèle n'existe pas est refusé (exceptions nommées: `[meubles.sans_modele]` de `recoltables-aubrune/recoltables.toml`). Regarde-le: `pnpm atelier voir <lieu>`.

Un modèle ne passe ici que si deux lieux au moins le montrent. Un modèle d'un seul lieu reste dans la chaîne de ce lieu.

### Un modèle qu'un seul lieu montre, ou plusieurs

Les fichiers `ville-*` ne se lisent qu'à l'arrivée à Hautefonte (`decors` de `donnees-src/lieux/hautefonte/lot.json`, ADR 0029). Un seul de leurs modèles montré ailleurs arrête la fabrication, qui nomme le modèle et la fiche. À faire alors: donner au modèle un fichier commun, sans changer sa forme (`fichier = "commun-voie"` dans `mobilier-ville/mobilier-ville.toml`, comme le heurtoir et les traverses). Un fichier commun se lit au lancement: n'y mettre que ce qui sert à plusieurs lieux. Il passe aussi aux normales en 16 bits, que `tests/rendu/normales-quantifiees.test.ts` exige de tout fichier commun ou d'Aubrune: le heurtoir et les traverses en ont gardé 4 pixels d'écart au plus, d'un niveau sur 255, contre 0 pour la seule séparation (accepté le 2026-12-30).

### Numéro de pièce: rien à faire

Le trait entre deux décors voisins et la teinte d'un buisson viennent d'un numéro propre à chaque **modèle** (`pieceOf`, `src/rendu/lieu/numeros-de-piece.ts`):

- un modèle de l'image livrée au 2026-12-28 garde le sien, écrit dans `src/rendu/lieu/pieces-livrees.json`. Cette liste est figée: on n'y ajoute rien, on n'en retire rien, même si le modèle change de fichier;
- un modèle neuf tire le sien de son `id`. Le renommer change donc un peu son trait.

Ajouter, retirer ou déplacer un décor ne change ainsi aucun de ses voisins. `tests/rendu/numeros-de-piece.test.ts` le garde, et refuse deux modèles neufs au même numéro (il faudrait en renommer un). Le trait n'a que 62 valeurs: deux modèles peuvent se partager la même à l'écran.

Pourquoi une liste et pas une règle (relevé du 2026-12-29): la 0.24.0 numérotait les modèles dans l'ordre où leurs fichiers arrivaient, donc sans ordre stable d'un lancement à l'autre.
Un ordre alphabétique aurait changé le numéro de 263 modèles sur 388, dont 67 des 89 du mobilier.
La liste fige l'image que le client connaît.

## Teintes et normales en 16 bits (`quantifier_couleurs.py`)

Blender écrit teintes (`COLOR_0`) et normales (`NORMAL`) des sommets en flottants 32 bits. `exporter` (`recoltables-aubrune/construire.py`, repris par `mobilier-ville/`) passe aussitôt l'outil, qui fait trois gestes sans changer l'image:

- **teintes** en entiers de 16 bits normalisés: 4 octets de moins par sommet, écart inférieur à 0,02 pas sRGB. Pas en 8 bits: les teintes sont linéaires, des sombres bougeraient jusqu'à 3 pas sRGB;
- **normales** en entiers de 16 bits normalisés (`KHR_mesh_quantization`, lue sans décodeur): 4 octets de moins par sommet, écart inférieur à 0,003 degré;
- **doublons**: des tableaux identiques (un plant et son plant assoiffé ont les mêmes positions) ne sont écrits qu'une fois.

Les positions et les index gardent leurs valeurs. Le jeu ramène tout en flottants à l'arrivée (`floatAttributes`, `src/rendu/lieu/decors.ts`): l'outil allège le paquet, pas la mémoire graphique. Sur des GLB déjà écrits: `duo-python games/la-petite-ligne-2/assets-src/decors/quantifier_couleurs.py games/la-petite-ligne-2/assets/commun/decors` (relançable, un fichier déjà passé reste tel quel). `tests/rendu/normales-quantifiees.test.ts` compare les modèles que le jeu tire des deux versions.

Le tramway et le chantier de la ville passent ensuite par `tramway-ville/compacter.py`, qui va plus loin (normales en 8 bits, positions en 16 bits).

## L'ancienne chaîne arrondie (retirée le 2026-11-11)

Elle produisait `furniture.glb`, `houses.glb`, `street.glb` et `train.glb` (modèles arrondis d'avant le style encré, couleurs par zone). Le tri du 2026-11-11 (remarques du client: « très moche », « à refaire »):

- **Refaits dans la chaîne encrée** (`recoltables-aubrune/mobilier.py`, mêmes identifiants, fiches inchangées), parce qu'une fiche de meuble ou le rendu les dessine encore: `bed-double`, `bed-single`, `chair-farm`, `table-farm`, `wardrobe`, `chest`, `bench-platform`, `tub`, `fence` (barrière de la voie, `decor.fenceModel`), `platform-sign`, `water-pump`, et la voiture du train de nuit (`train-wall`, `train-wall-window`, `train-wall-map`, `train-wall-corner`, `train-door`, `train-wall-lamp`, `train-luggage-rack`, `train-luggage-rack-empty`, `train-table`, `train-seat`, `train-berth`).
- **Retirés** (aucune fiche, aucune carte, aucun code ne les dessinait; le plan du level designer les cite seulement comme repère d'ancien gabarit): `house-town`, `shed`, `shop-front`, `stool`, `bench-farm`, `bench-park`, `chair-bedroom`, `chair-farm-sage`, `lamp-floor`, `rug-oval`, `shelf`, `sink-stone`, `stove`, `table-round`, `barrel`, `crate`, `log-pile`, `mailbox`, `signpost`, `street-lamp`, `well`.

Restent ici pour mémoire: `meshy/` (fiche de l'essai Meshy du 2026-11-10) et `planches/` (planches de l'ancienne chaîne).
