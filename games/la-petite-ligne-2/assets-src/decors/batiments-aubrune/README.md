# Bâtiments d'Aubrune: jeu de pièces et assembleur

Style encré validé (référence: la maison de Firmin de la scène d'essai, `src/rendu/demo-encre/bati.ts`), porté en pièces Blender réutilisables. Identité du lieu: pierre, crépi, tuiles, bois, rustique. Ces pièces ne servent qu'à Aubrune; un autre lieu aura son dossier, son nuancier et ses pièces.

```text
bash games/la-petite-ligne-2/assets-src/decors/batiments-aubrune/construire.sh        (tout, 15 s)
bash games/la-petite-ligne-2/assets-src/decors/batiments-aubrune/construire.sh firmin (une fiche)
```

Sorties, dans `assets/lieux/aubrune/batiments/` (convention de `assets/README.md`: le décor d'un lieu est chargé à l'arrivée): `<id>.glb` par fiche, `batiments.json` (manifeste), `pieces/pieces-aubrune.glb` et `.json` (les pièces seules). Le script finit par `VERIFICATION batiments: ... 0 erreur(s)`. `empreintes.json`, à côté du script, note de quelle fiche chaque modèle est sorti: une fiche changée depuis est une erreur jusqu'à ce qu'on la reconstruise, même si l'on construit une autre fiche entre-temps.

## Ajouter un bâtiment (aucun code)

1. `pnpm nouveau batiment <id> aubrune`: copie le gabarit dans `donnees/lieux/aubrune/batiments/<id>.json`. `<id>` est celui du bâtiment dans la carte (`buildings`).
2. Ouvre `donnees/_gabarits/batiment.jsonc` à côté: chaque champ y est expliqué.
3. Remplis: emprise du plan, niveaux, finition, couleurs, toit, porte (façade et place du plan).
4. Liste les ouvertures de chaque façade, de gauche à droite vues de dehors: elles se répartissent seules, chacune au milieu de sa travée, et les étages se posent sur les axes du rez-de-chaussée (règle des travées, plus bas). Une place imposée hors du milieu demande sa `raison`.
5. Ajoute les options: cheminée au-dessus du foyer, enseigne, auvent, lucarne.
6. Écris `detail`: ce qui le fait reconnaître de haut, et pourquoi.
7. `bash assets-src/decors/batiments-aubrune/construire.sh <id>`: le modèle, le manifeste, le contrôle (budget, emprise et porte du plan). Une fiche impossible est refusée avec la raison (« 6,30 m d'ouvertures pour 5,40 m de mur libre »).
8. Regarde-le: `duo-python apercu.py <id>.glb <image.png>` (rapide), ou la planche encrée (`planche/planche.sh`).
9. `pnpm test`: `tests/batiments.test.ts` vérifie fiche, modèle, emprise et porte.

## Ajouter un état ou une fumée à un bâtiment (aucun code)

1. Fiche `donnees/lieux/<lieu>/batiments/<id>.json`, champ `etats`: `"endormi": {"pourquoi": "...", "ouvertures": {"sud": {"rdc": [...], "etage": [...]}}, "sans": ["enseigne"], "eteint": true}`. Les listes reprennent les baies de la fiche, dans le même ordre (un niveau absent garde son habillage); seul l'habillage change: une baie à volets (`fenetre`, `fenetre-etroite`) se ferme en `fenetre-close`, une baie sans volets (`fenetre-nue`, `petite-fenetre`) n'en reçoit pas d'un état à l'autre, elle se condamne en `fenetre-clouee` (trois planches clouées en travers) ou reste telle quelle; `vitrine` en `vitrine-close`. `eteint`: aucune lumière le soir.
2. Fumée: `"fumee": true` sur l'option `cheminee` du foyer (son sommet va au manifeste).
3. `bash assets-src/decors/batiments-aubrune/construire.sh <id>`: la surcouche `<id>--<état>.glb` (seulement ce qui diffère du modèle de base, quelques dizaines de Ko) et l'entrée `etats` du manifeste; puis `pnpm exec prettier --write assets/lieux/<lieu>/batiments/batiments.json`.
4. Condition nommée dans `donnees-src/lieux/<lieu>/plan/dehors/conditions.json` (avec son `pourquoi`), sur un fait qu'une donnée écrit.
5. Plan `dehors/batiments.json`, sur la ligne du bâtiment: `"etats": [{"etat": "endormi", "quand": "<condition>", "pourquoi": "..."}]` (le premier vrai l'emporte) et `"fumee": {"quand": "<condition>", "heures": [360, 1380], "pourquoi": "..."}` (`quand` absent: toujours).
6. `pnpm lieu <lieu>` (la carte reçoit `states` et `smoke`), puis `pnpm lieu <lieu> --verifier`.
7. Regarder: `pnpm atelier voir <lieu> --cible x,y --faits <fait>=true` avant et après, de jour et à 20:30.
8. Contrôles: `python3 controle_etats.py <fiches>` (mêmes baies que la base, refus des états faux) et `tests/rendu/batiments-etats.test.ts` (bâtiment factice).

## Faire s'allumer un bâtiment le soir (aucun code)

Une baie s'allume parce que quelqu'un est là (`src/rendu/lieu/eclairage.ts`): un habitant éveillé allume les baies du niveau de l'intérieur où il se tient, couché sa chambre reste éclairée quelques minutes, un commerce ouvert allume son rez-de-chaussée, un état `eteint` n'allume jamais rien. Tout vient de l'état partagé et de l'heure: même image chez les deux joueurs.

1. Rien à écrire dans le cas courant: le niveau d'un intérieur est celui du plan (`niveau` de `donnees-src/lieux/<lieu>/plan/interieurs/<id>.json`: 0 rez-de-chaussée, 1 étage, -1 cave sans baie), écrit `level` dans l'intérieur par `pnpm lieu <lieu>`.
2. Exception de pièce, dans la fiche: `"lumieres": {"interieurs": {"<intérieur>": "rdc" | "etage" | "aucun"}}`.
3. Activité qui allume, même faite devant le bâtiment: `"lumieres": {"activites": [{"activite": "moudre", "allume": "rdc", "pourquoi": "..."}]}` (`etage` possible).
4. Foyer qui rougeoie (forge): même liste, `"allume": "foyer"`; la porte doit être une `baie`, `grange` ou `cochere`. L'assembleur construit le fond de la baie en matériau `braise` et ajoute sa lueur au sol (`lueurs`, `"foyer": true`).
5. `bash construire.sh <id>`, puis `pnpm exec prettier --write assets/lieux/<lieu>/batiments/batiments.json`.
6. Regarder à 18:00, 20:30 et 23:00: `pnpm atelier voir <lieu> --cible x,y --lacet 0 --heure 20:30 --acte n`.
7. Test court: `tests/rendu/eclairage.test.ts` (bâtiment factice: présent et éveillé allumé, absent ou endormi éteint, état éteint jamais allumé, foyer pendant l'activité).

Coût: aucun appel de dessin ni lumière ni passe de plus. Les baies suivent une part par niveau (`inkInner`), le foyer une part par bâtiment (`inkHearth`, 4e composante d'un uniforme existant); la lueur du foyer est un aplat dans le programme des volumes (aucune lecture de texture de plus), sur les 2,4 x 2,7 m du fond de la baie.

Budget: un état ne coûte aucun appel de dessin (la géométrie du maillage est remplacée), seulement sa mémoire (une géométrie de plus, recomposée au chargement) et sa surcouche sur le disque (40 à 75 Ko, contre 400 à 600 Ko pour une copie du bâtiment). La fumée: un appel pour tout le lieu, 6 colonnes et 8 000 points au plus (`src/rendu/lieu/reglages-fumees.ts`), coupée par l'option basse des effets.

## Ce que le rendu doit lire

- **Manifeste** `batiments.json` (`BuildingManifestSchema` de `src/donnees/schemas/batiment.ts`): par identifiant de bâtiment de la carte, `fichier`, `noeud`, `emprise`, `hauteur`, `triangles`, `porte` (façade, seuil en mètres depuis le centre de l'emprise), `fenetres` (rez-de-chaussée: x, appui, z, largeur, hauteur, normale: de quoi jeter leur lumière dehors la nuit, mêmes champs que `WindowLight` de l'essai).
- **États et fumée**: `etats` (par état: `fichier`, `retouches`, `octets`, `triangles`, `fenetres`, `lueurs`, `eteint`); `fumees` (sommets `x, y, z` des conduits qui fument, repère du bâtiment). Un état n'est pas une copie du bâtiment: `fichier` est une surcouche (même nœud, même pose, une primitive par matériau ajouté; `null` si l'état ne fait que retirer) et `retouches` dit, par matériau, quelles tranches de triangles du modèle de base elle remplace: `[début, fin, ajoutDébut, ajoutFin]`, dans l'ordre. Le rendu: `lieu/batiments.ts` (`composeState`, `spliceGeometry`) recompose l'état au chargement et le fusionne comme la base (un appel de dessin), `grand-lieu.ts` (`setBuildingStates`) remplace la géométrie du maillage, `lieu/fumees.ts` dessine les colonnes.
- **Pourquoi les états sont légers**: l'assembleur passe l'habillage du modèle de base « à blanc » (`Atelier.a_blanc`) quand un état le change, et construit à blanc une option retirée: les pièces suivantes gardent leurs numéros de morceau, donc leur tremblé, et l'état ne diffère de la base que par son habillage. `etats_legers.py` compare l'état complet (fichier de travail effacé aussitôt) à la base matériau par matériau, écrit la surcouche, et refuse la construction si la recomposition ne redonne pas l'état complet au bit près.
- **Pose**: origine au centre de l'emprise, au sol; rotation 0 (les façades sont déjà dans le repère du monde); x est, y haut, z sud. Position: `rect.x + w / 2`, `rect.y + h / 2`.
- **Matériaux**: un maillage, une primitive par matériau, aux noms stables. La couche de traits se tire du nom (table de `planche/planche.mjs`, `MATERIAUX`):

| Matériau  | Emploi                                               | Couche de traits | Nature |
| --------- | ---------------------------------------------------- | ---------------- | ------ |
| `pierre`  | pierres posées une à une (soubassement, angles)      | `face`           |        |
| `moellon` | peau d'un mur en pierre apparente (appareil dessiné) | `slab`           |        |
| `crepi`   | peau d'un mur enduit                                 | `wall`           |        |
| `tuile`   | tuiles, faîtières, mitres, briques                   | `roof`           |        |
| `bois`    | une pièce de bois (linteau, chevron, poteau)         | `grain`          |        |
| `bardage` | peau d'un mur en planches                            | `wood`           |        |
| `volet`   | menuiserie peinte (volets, portes, devantures)       | `grain`          |        |
| `vitre`   | vitres (et l'eau du bassin)                          | `plain`          | vitre  |
| `metal`   | fer, zinc, laiton                                    | `plain`          |        |

- **Couleur**: `COLOR_0` (linéaire, comme le veut glTF) porte la teinte de chaque pièce; les matériaux n'ont pas de couleur propre. La passer en valeurs d'écran pour la matière encrée.
- **UV**: `TEXCOORD_0` en mètres divisés par 4 (un carreau de traits = 4 m), u le long du fil du bois et des rangs de tuiles: aucun quart de tour à faire.
- **Morceaux**: chaque pierre, tuile, planche est un morceau d'un seul tenant; `connectedParts` (sommets communs à 1 mm) les retrouve. La peau d'un mur est un seul morceau; la vitre est 4 mm derrière le tableau pour rester à part.
- **Faces absentes**: les dessous et les faces noyées dans le mur ne sont pas faits (la caméra plonge de 35 à 50 degrés). Le matériau de profondeur des ombres doit rester en double face, comme dans l'essai, sinon les débords de toit ne portent plus d'ombre.
- **Appels de dessin**: 5 à 8 primitives par bâtiment. À fusionner au chargement (même matière encrée, couche posée par sommet d'après le nom) pour un appel par bâtiment.

## Règle des travées (remarque du client du 2026-11-10)

- Une façade se découpe en travées entre ses angles (marge de 0,30 m pour la chaîne), les ouvertures placées (la porte d'entrée, dont la place vient du plan) et les piliers: contreforts (0,80 m) et cheminée adossée (1,56 m), plus 12 cm de trumeau. Les ouvertures libres se répartissent entre les travées (le plus grand trumeau minimal, puis le moins de travées vides) et se centrent à trumeaux égaux dans la leur.
- Un étage se pose sur les axes du rez-de-chaussée: tous s'il en a autant, sinon le sous-ensemble qui tient, symétrique si le bas l'est, au-dessus des fenêtres plutôt que des portes. S'il ne tient sur aucun, il se répartit seul et la construction écrit un `SIGNAL` quand la façade n'est alors ni alignée ni symétrique.
- Refus: une ouverture dont les trumeaux gauche et droit diffèrent de plus de 12 cm, sans `raison` dans la fiche (`controler_centrage`); une ouverture qui chevauche un pilier; une porte d'étage sans son escalier; un escalier ou un bûcher qui barre une ouverture.
- Contrôle: `python3 controle_facades.py <fiches>` (lancé par `pnpm test`) assemble toutes les fiches sans Blender et vérifie la règle sur des fiches factices.
- Corrigés le 2026-11-10: l'église (vitraux au milieu des travées, contreforts tous les 3 m au lieu d'un vitrail caché derrière un contrefort au nord), les étages de l'école, du café, du fournil, de l'horloger, de la mercerie, de l'épicerie, du logis Delmas, de la maison du garde-barrière, du moulin et du presbytère (posés sur les axes du bas), les maisons de cheminot, d'Honorine, de Lucie et de Marthe (fenêtres d'étage étroites au-dessus de la porte et de la fenêtre: les volets se chevauchaient), la halte (fenêtre du mur est gardée à sa place, avec sa raison: la pendule).

## Conventions des pièces

- Pas de la grille: 1 m. Pans de mur de 1, 2, 3 ou 4 m; niveau de 2,70 m au rez-de-chaussée, 2,30 m à l'étage. Un rez-de-chaussée d'atelier plus haut se donne par `hauteurRdc` (plancher de l'étage; la forge: 3,20 m, 16 marches de 20 cm), et les ouvertures de l'étage s'y posent.
- Annexe accolée (la cage d'escalier de la forge): `sansMur` du côté du corps principal, pas de chaîne d'angle contre ce mur; un appentis qui prolonge l'égout du corps se pose 30 cm sous le plan du grand toit (ses tuiles passent sous le débord, sous les chevrons), et cet égout n'a pas de gouttière (`"gouttieres": ["ouest"]`, liste des égouts qui en ont).
- Repère d'une pièce de façade: origine au pied du mur, au milieu; x vers la droite vu de dehors; +z vers le dehors; le nu du mur est le plan z = 0.
- Cotes humaines: porte de 2,06 x 1,00 m sur une marche de 17 cm; appui de fenêtre à 1 m; marches de 17 cm pour 28 à 32 cm de giron.
- Couronnement des cheminées (souche et cheminée de four): un chapeau de tôle à deux pans sur quatre pieds de fer, qui déborde le conduit de 13 cm (`chapeau_de_cheminee`); plus de tuiles en V.
- Souche: 0,66 x 0,66 m, 0,9 m au-dessus du faîte pour un foyer de maison. Un foyer qui tire fort la veut plus large et plus haute (`largeur` le long du faîtage, `profondeur` en travers, `sommet` en m depuis le sol): la forge, 0,90 x 1,20 m à cheval sur le faîtage (`ecart: 0`) au pignon nord, à l'aplomb du conduit de la chambre de Mado, sommet à 9,60 m (1,6 m au-dessus du faîte).
- Horloge (`horloge`): cadran rond de tôle émaillée dans un œil-de-bœuf de douze claveaux, lunette de laiton, douze repères, aiguilles de longueurs différentes sur une heure de jour tirée de la graine. Murale (`pendule`), ou dans un fronton au-dessus de l'égout (`"forme": "fronton"`, mairie), sur l'axe de la porte.
- Escalier extérieur (`escalier`): il dessert une porte d'étage (`porte-service` à `etage`, même position); palier de 1,35 m devant la porte, volée qui descend vers la gauche, contremarches de 19 cm au plus pour un giron de 25 cm, garde-corps (main courante, lisse, poteaux) le long du vide et au bout du palier.
- Crépi: soubassement de trois assises, reprises d'enduit en léger relief, une lézarde qui part de l'angle haut d'une ouverture. Lauze: pierres de tailles inégales, plus épaisses et un peu de biais, cinq tons.
- Raisons d'être: la souche de cheminée est sur le faîtage, près du pignon où est le foyer; la cheminée de four monte du sol le long d'un pignon; la gouttière court sous chaque égout et sa descente finit par un dauphin sur une pierre d'éclaboussure; un poteau de bois repose sur un dé de pierre; une porte charretière n'a pas de marche.
- Relief dans la géométrie: moellons du soubassement en saillie de 5 à 11 cm, chaînes d'angle de 7 cm, encadrements de 15 à 25 cm, vitres 14 cm en retrait, tuiles de 7,5 cm relevées rang par rang, débord de toit de 45 cm sur chevrons.
- Teintes: `teintes.json`, deux à cinq tons par matière (une pièce tire le sien), trois familles de crépi, deux de pierre, deux de bardage, deux de toit, douze peintures.

## Fichiers

| Fichier                          | Rôle                                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------- |
| `atelier.py`                     | formes (boîte, prisme, fût, peau), tremblé, UV, faces cachées omises; numpy seul         |
| `pieces.py`                      | murs percés, pierres, fenêtres, portes, devanture, enseignes, cheminées, détails propres |
| `toits.py`                       | pans de tuiles, faîtage, arêtiers, rives, gouttières, lucarne                            |
| `assembleur.py`                  | de la fiche à la géométrie: corps, façades, répartition des ouvertures, options          |
| `jeu_de_pieces.py`               | la liste des pièces sorties une à une (une ligne par pièce)                              |
| `construire.py`, `construire.sh` | écriture des GLB et du manifeste par Blender, puis contrôle                              |
| `verifier.py`                    | contrôle sans Blender (GLB, budgets, emprise et porte du plan, poids)                    |
| `compter.py`, `apercu.py`        | triangles d'une fiche sans Blender; aperçu Cycles                                        |
| `controle_facades.py`            | règle des travées sur toutes les fiches et sur des fiches factices, sans Blender         |
| `controle_etats.py`              | états des fiches: mêmes baies que la base, éteints sans lumière, refus des états faux    |
| `etats_legers.py`                | un état réduit à sa différence avec la base: surcouche GLB et retouches (numpy seul)     |
| `planche/`                       | page de contrôle (matière de la scène d'essai), captures, montage de la planche          |
