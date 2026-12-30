# L'Atelier: voir le jeu en vrai pour placer juste

Outils A1, A2 et A3 de `docs/production/atelier.md`. Une commande, une image du **vrai moteur** (style encre, mêmes modèles, mêmes lumières) et un diagnostic, en une à deux secondes; puis l'édition: essayer en mémoire, regarder, comparer, enregistrer dans la source du plan. Rien n'est livré dans le jeu: la page `atelier.html` n'est servie que par `vite` en développement, `pnpm build` ne la fabrique pas.

| Morceau      | Où                                                                                         | Rôle                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| Page (A1)    | `atelier.html`, `src/atelier/`                                                             | moteur, caméras, calques, témoins, opérations en mémoire, API `window.atelier`            |
| Pilote (A2)  | `outils/atelier/pilote.ts`                                                                 | la commande `pnpm atelier`: traduit une ligne en appels de l'API                          |
| Session      | `outils/atelier/serveur.ts`                                                                | Vite et Chromium sans fenêtre gardés ouverts derrière un serveur local (127.0.0.1)        |
| Édition (A3) | `src/atelier/relations.ts`, `places.ts`; `outils/atelier/enregistrement.ts`, `controle.ts` | placement par relations, places possibles, écriture dans la source, contrôle de cohérence |
| Essai        | `outils/atelier/essai.ts`                                                                  | `pnpm atelier:essai`: bout en bout, une minute environ                                    |

**Lieu à lots** (un `lot.json` dans `donnees-src/lieux/<lieu>/`, comme Hautefonte): `donnees/` n'a de son plan, de sa carte et de ses pièces que ce que le jeu lit. L'Atelier lit les textes entiers (pièces nommées, « pourquoi ») dans `.atelier/lieux/<lieu>/`, écrits par `pnpm lieu <lieu>`. Si cette copie manque, l'Atelier refuse d'ouvrir ce lieu et dit quoi lancer. Si elle ne va plus avec le plan, il ouvre la dernière fabrication pour qu'on puisse corriger, sans sa foule si elle seule est devenue fausse, et le dit à chaque commande (sortie d'erreur et `alertes`), dans `comparer` et dans la page. Si même sa carte ne se lit plus, lui seul reste fermé, avec la faute. Les autres lieux s'ouvrent toujours. Une ressource mal réservée dans un `lot.json` se lit au même endroit: l'Atelier marche, `pnpm build` la refuse. Relancer aussi `pnpm lieu <lieu>` après l'ajout d'un `lot.json`.

## Commandes

`pnpm atelier aide` donne la liste complète. L'essentiel:

```text
pnpm atelier voir <lieu|intérieur> [options]     une image et son diagnostic
pnpm atelier planche <intérieur>                 plan à l'échelle, caméra du jeu, quatre trois quarts
pnpm atelier planche <lieu> --cible x,y --rayon r
pnpm atelier objets <lieu|intérieur> [--pres x,y,r] [--json]
pnpm atelier fiche <lieu|intérieur> <id>
pnpm atelier appliquer <fichier.json | '[{...}]' | op id cle=valeur...> [--lieu <espace>]
pnpm atelier operations | reinitialiser
pnpm atelier temoin <espace> debout x,y [cap] [--geste <clip> --instant s] | assis <objet> [place] | couche <objet> [place] | a-bord <véhicule> [place] | range
pnpm atelier poser <id> <type> --dans <intérieur> --pourquoi "..." [place] [--quand <condition>]
pnpm atelier deplacer <id> [place] [--pourquoi "..."] [--quand <condition>] | tourner <id> ... | retirer <id>
pnpm atelier places <type> --dans <intérieur> [--piece nom] [--pour id]
pnpm atelier comparer | annuler | abandonner | enregistrer [--malgre "raison"]
pnpm atelier etat | page [espace] | arreter | aide
```

- **Session**: la première commande la lance (environ 7 s), les suivantes la réutilisent. Elle s'éteint seule après 30 minutes sans appel (`ATELIER_VEILLE_MIN`), ou par `pnpm atelier arreter`. Les opérations en attente survivent à la session (`en-attente.json`): la suivante les reprend et dit leur meuble, leur endroit et leur branche, `pnpm atelier abandonner` les oublie. Chaque opération garde la branche où elle a été faite: tant que tu es sur une autre, chaque réponse le dit, et `enregistrer` n'écrit rien avant que ce soit dit une fois (relance-le pour écrire quand même). Celle d'une autre branche qui ne tient pas ici reste en attente, sans se montrer, et revient sur sa branche; celle d'ici qui ne tient plus tombe seule (une pose emporte la suite sur le même nom) et se garde entière, avec sa raison, dans `en-attente.tombees.json`: `enregistrer` le dit d'abord, puis écrit le reste au second appel. **Limite acceptée**: un seul lieu par enregistrement; des opérations en attente dans deux lieux se refusent ensemble, en les nommant (annule ou enregistre l'un avant de toucher à l'autre). Un fichier illisible est mis de côté (`en-attente.illisible.json`, les précédents numérotés); un fichier tenu par un autre programme n'est jamais écrasé, il se relit à la commande suivante. Son état (port, pid, journal, images) vit dans `.atelier/` du paquet, ignoré par git: chaque arbre de travail a donc sa session, sans collision. `ATELIER_DOSSIER` déplace ce dossier.
- **Sorties**: du JSON compact sur une ligne (`image` est un chemin absolu), sauf `objets` (texte à tabulations, `--json` pour du JSON) et `aide`. Codes de sortie: 0 réussi, 1 refusé par l'Atelier (lieu inconnu, opération impossible), 2 commande mal écrite, 3 session en panne.
- **Sans mémoire cachée**: `voir` et `planche` repartent toujours du moment par défaut (jour 1, printemps, midi, temps clair, acte 1) et des options de la ligne. Seuls restent d'une commande à l'autre les témoins posés et les opérations en mémoire.
- **Repère**: un intérieur ouvert se lit dans ses propres coordonnées (celles de son fichier), un lieu dans celles de sa carte. x vers l'est, y vers le sud, en mètres. Rotation: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest.
- **Sources modifiées**: quand un fichier de `src/` ou de `donnees/` change, la vue suivante recharge la page et rejoue les opérations, l'espace ouvert et les témoins. Rejouée, une opération montre ce qui sera enregistré: ce qu'elle n'a pas changé suit les données relues. Celle qui ne tient plus tombe seule, et la réponse la nomme avec sa raison; les autres restent.

### Caméras (`--vue`)

| Vue      | Ce qu'elle montre                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `jeu`    | la caméra du jeu, à l'identique (plongée, cap, largeur de 18 m)                                                           |
| `dessus` | plan orthographique à l'échelle, nord en haut; `--largeur` fixe les mètres en travers de l'image                          |
| `libre`  | orbite: `--lacet` (cap, degrés), `--hauteur` (plongée, degrés), `--largeur`                                               |
| `oeil`   | élévation à hauteur d'œil (1,55 m debout, hauteur de l'assise plus 0,72 m assis), `--temoin 0` pour le regard d'un témoin |

Le rendu encre est orthographique: la vue `oeil` est une élévation, pas une perspective.

### Comparer avant et après au pixel près (`--fige`)

L'eau, le vent et les nuages bougent: deux images du même endroit diffèrent, sans que rien ait changé (jusqu'à 41 % des points sur une berge). Avec `--fige`, l'horloge du rendu part de zéro et avance toujours d'autant: la même commande rend deux fois la même image, point pour point.

```bash
pnpm atelier voir aubrune --fige --cible 172,121 --largeur 22 --heure 10:00 --calques aucun --sortie /tmp/avant.png
# le changement
pnpm atelier voir aubrune --fige --cible 172,121 --largeur 22 --heure 10:00 --calques aucun --sortie /tmp/apres.png
compare -metric AE /tmp/avant.png /tmp/apres.png /tmp/ecart.png   # le nombre de points qui diffèrent
```

Mêmes options des deux côtés, témoins compris. La page se rouvre à chaque fois: une dizaine de secondes de plus. Ne vaut que sur une même machine.

### L'interface du jeu par-dessus (`--interface`)

`voir --interface` pose la vraie interface du jeu (HUD, bulle d'action du témoin 0, bulle de la petite demande du jour) sur l'image, et pose les habitants à leur poste de l'heure. L'interface est du HTML: l'image est alors une capture de la page, toujours en PNG. Pour forcer une demande du jour, ses trois faits:

```bash
pnpm atelier temoin aubrune debout 291.5,109.1 270          # le témoin 0 vise Honorine
pnpm atelier voir aubrune --interface --cible 291.5,108.5 --acte 3 --jour 5 --heure 15:00 \
  --faits demandes.aubrune.jour=5,demandes.aubrune.du-jour=honorine-girolles,demandes.aubrune.etat=open \
  --taille 1536x864 --calques aucun --sortie /tmp/bulle.png
```

### Calques (`--calques a,b,c`)

`grille` (1 m, coordonnées), `emprises` (identifiant et flèche vers la façade), `collisions`, `marche` (cases où l'on arrive à pied), `pose` (cases où `placementRefusal` accepte le meuble de `--pose`, raison du refus sinon), `portes` (et leur dégagement), `assises` (sièges et lits, hauteur d'assise), `portees` (portée des actions), `points` (points nommés), `reperes` (marqueurs de quête), `zones`, `chemins`, `verrous`, `batiments`, `habitants` (à l'heure choisie), `echelle` (silhouette de 1,75 m), `selection`, `cartouche` (lieu, moment, vue, barre d'échelle). Chaque calque rend aussi ses compteurs et ses alertes dans `diagnostic.calques`. Défaut: `cartouche`; `--calques aucun` pour l'image nue.

## Vues du monde (E2)

Calculées sans session ni navigateur, depuis le vrai code du jeu (moins de 2 s sur Aubrune).

**`pnpm atelier journee <lieu> [--jour n] [--saison s] [--acte n] [--meteo m] [--pas 60] [--heures 6,9,12,15,18,21] [--sortie img] [--json]`**

- Chaque habitant prend son poste de l'heure par le vrai système des plannings (`atelier/monde.ts`), à chaque multiple de `--pas` minutes et aux `--heures`. Précision des plages: le pas.
- Sortie: un tableau par habitant (où, pour faire quoi), le diagnostic, et une planche SVG du dessus (png, webp ou svg selon l'extension de `--sortie`; png par défaut dans `.atelier/images/`). La planche est un plan schématique cadré sur les habitants, pas le rendu encré (pour celui-là: `voir --calques habitants`).
- Sans `--acte`: village au complet (acte suivant la dernière suite principale, et faits d'arrivée des habitants posés, car en jeu ce sont des scènes qui les écrivent). Avec `--saison`, `--jour` se lit dans la saison.
- Diagnostic: `meme-case` (alerte à moins de 1 m de case égale, erreur si les corps se confondent), `case-pleine`, `hors-lieu` (erreurs), `porte-fermee` (intérieur dont toutes les portes d'entrée sont fermées), `sans-occupation` (plus de 3 h de jour à attendre, geste nul), `dort-debout` (alertes).

**`pnpm atelier graphe quetes <lieu> [suite] [--sortie img] [--json] [--markdown]`**

- Les suites et ce qui les ouvre (étape d'une autre suite, événement, effet `open_quest`), puis, avec un nom de suite, ses étapes avec ce qu'elles demandent, ce qu'elles débloquent et leur jour au plus tôt. Jours: ceux de l'analyse E1 (`outils/analyse/`, réutilisée).
- `--markdown` réécrit `docs/jeux/jeu-1/refonte/graphe-quetes-<lieu>.md` (ne pas le retoucher à la main).
- Tests: `tests/atelier-journee.test.ts`, `tests/atelier-graphe.test.ts`.

## Trois exemples complets

**1. Regarder une pièce avant d'y toucher.**

```bash
pnpm atelier planche maison-rdc --sortie /tmp/maison.png
# {"image":"/tmp/maison.png","diagnostic":{"lieu":"aubrune","interieur":"maison-rdc","calage":0,...}}
pnpm atelier objets maison-rdc
# maison-chaise-2	chaise	6.5,1.5	rot 2	1x1	sol
```

Lire l'image (plan à l'échelle, caméra du jeu, quatre trois quarts), puis la liste: identifiant, type, position, rotation, emprise, couche, remarques (« absent », « déduit ») et pourquoi. `pnpm atelier fiche maison-rdc maison-chaise-2` ajoute le modèle, les briques et le fichier source.

**2. Déplacer une chaise et vérifier qu'on peut s'y asseoir.**

```bash
pnpm atelier appliquer --lieu maison-rdc deplacer maison-chaise-2 dx=0.5 rotation=1
pnpm atelier temoin maison-rdc assis maison-chaise-2
pnpm atelier voir maison-rdc --vue libre --objet maison-chaise-2 --largeur 5 --lacet 30 --hauteur 25 \
  --calques assises,emprises,cartouche
pnpm atelier operations        # la liste que « enregistrer » écrira
pnpm atelier temoin maison-rdc range && pnpm atelier reinitialiser
```

L'opération est refusée (code 1, rien n'est appliqué) si les données ne tiennent plus: type inconnu, position hors de la pièce, identifiant en double. Le témoin s'assoit par la vraie brique du jeu: s'il ne peut pas, la commande le dit.

**3. Contrôler un coin du bourg, de jour et de nuit.**

```bash
pnpm atelier voir aubrune --vue dessus --cible 222,112 --largeur 96 --taille 1440x810 \
  --calques emprises,chemins,cartouche --sortie /tmp/bourg.webp
pnpm atelier voir aubrune --cible 204,102 --heure 22:00 --sortie /tmp/quai-nuit.png
pnpm atelier voir aubrune --cible 204,102 --heure 10:00 --calques habitants,cartouche
```

Les images de ces exemples sont dans `docs/production/atelier/exemples/`.

## Opérations en mémoire

`atelier.appliquer(operations)` (ou `pnpm atelier appliquer`) modifie une copie des données: rien n'est écrit dans `donnees/`. Le lot est atomique et validé par le chargeur du jeu après chaque opération.

```ts
type Operation =
  | { op: 'poser'; id; type; x; y; rotation?; pourquoi?; sur?; groupe?; quand?; interieur?; lieu? }
  | { op: 'deplacer'; id; x?; y?; dx?; dy?; rotation?; lieu? }
  | { op: 'tourner'; id; rotation?; quarts?; lieu? }
  | { op: 'retirer'; id; lieu? };
```

`atelier.operations()` (`pnpm atelier operations`) rend la liste **résolue**, sérialisable en JSON, qui est la frontière avec l'enregistrement dans les sources (`pnpm atelier enregistrer`, voir plus bas): chaque entrée nomme son `fichier` (relatif à `donnees/`, par exemple `lieux/aubrune/interieurs/maison-rdc.json`), sa `liste` (`objects` ou `furnished`), l'`id` et l'`index` de l'objet, et les coordonnées dans le repère de ce fichier. Types complets: `src/atelier/types.ts` (`Operation`, `SourceOperation`, `ApplyReport`).

## Édition (A3): essayer, regarder, comparer, enregistrer

Le cycle: chaque `poser`, `deplacer`, `tourner` ou `retirer` s'applique **en mémoire** et rend aussitôt une vue de dessus de l'intérieur (emprises, portes, objet touché) avec la place résolue et son explication. `comparer` montre l'avant (le dépôt) et l'après côte à côte. `enregistrer` écrit dans la **source du plan** (`donnees-src/lieux/aubrune/plan/`), refabrique le lieu, recharge la page sans relancer la session: la vue suivante montre l'état écrit. `annuler` défait la dernière opération en attente, `abandonner` les oublie toutes.

### Placer par relations

Une place se décrit en coordonnées (`--x --y --rotation`) ou en relations, combinables; la commande rend la position trouvée et le chemin suivi (`resolutions[].explication`).

**Regarder autour avant de poser** (demande du client, 2026-12-30): rien devant une porte, une fenêtre, une vitrine ou un passage, rien qui coupe une enseigne; `voir --cible x,y` avant, `comparer` après. Dehors, `comparer` signale ce qui gêne la porte d'un bâtiment (règle `porte-batiment`).

| Option                                                     | Effet                                                                                                    |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `--contre-mur nord\|est\|sud\|ouest [--le-long m\|milieu]` | dos au mur; le long du mur, à `m` du bout ouest (ou nord), au milieu sinon                               |
| `--a-cote-de <id> [--cote ...] [--ecart m]`                | collé au bord d'un voisin: `nord`...`ouest`, ou `devant`, `derriere`, `gauche`, `droite` selon sa façade |
| `--face-a <id>`                                            | tourné vers ce meuble (vers le point le plus proche de son emprise)                                      |
| `--sur <id>`                                               | sur son plateau (pose seulement; il suit son porteur quand on déplace celui-ci)                          |
| `--piece <nom> [--coin centre\|nord-ouest\|...]`           | au centre ou dans un coin d'une pièce du plan (`pieces` de l'intérieur)                                  |
| `--decaler est 0.5`                                        | un pas, appliqué à la fin                                                                                |
| `--libre`                                                  | sans aimantation                                                                                         |

Aimantation par défaut: bords à la demi-case, dos contre un mur à moins de 26 cm, bord d'un voisin de la même couche à moins de 26 cm. Des alertes signalent un chevauchement, une sortie de la pièce ou un objet posé hors de son porteur; elles n'empêchent rien. `--pourquoi` est exigé pour poser (règle du plan) et peut être mis à jour en déplaçant. Le mobilier de départ d'un logement (`furnished`) s'écrit dans son propre fichier, `donnees/lieux/aubrune/logements/<id>.json` (ses meubles n'ont pas de `pourquoi`).

`--quand <condition>` (dehors seulement, à `poser` comme à `deplacer`) écrit dans le plan la condition de présence nommée d'un meuble: un nom de `donnees-src/lieux/<lieu>/plan/dehors/conditions.json`, celui d'une fête (`fete-des-barrieres`) ou d'un fait de l'histoire (`cafe-ouvert`, `moulin-arrete`). On n'écrit jamais `quand` à la main dans `mobilier.json`: l'outil l'écrit à la même place (après `acte`). En mémoire l'objet reste montré pour qu'on le regarde; une fois enregistré, il suit sa condition (pour le voir à son moment: `voir ... --faits aubrune.decor.cafe-ouvert=true`). Une condition absente de `conditions.json` fait refuser `enregistrer`, et le contrôle du lieu exige que chaque fait qu'elle cite soit écrit par une donnée du jeu (règle dans `docs/jeux/jeu-1/refonte/coherence-aubrune.md`). Une condition neuve s'ajoute d'abord à `conditions.json`, avec son `pourquoi`.

### Les arbres du dehors

Un arbre du plan (`arbres` de `dehors/nature.json`) se pose, se déplace (`deplacer`, `--pourquoi` compris) et se retire (`retirer`) comme un meuble; `enregistrer` ne réécrit que sa ligne. Il ne se tourne pas et n'a pas de `--quand`: le plan n'a pas ces champs. Ce que l'Atelier ne sait pas enregistrer (tourner un arbre, bouger une ressource) est refusé dès la commande: l'opération est défaite, code 1.

`comparer` et `enregistrer` lui appliquent la règle des arbres de `pnpm coherence` (`controlerArbres`, `outils/coherence.ts`), sur la carte fabriquée en mémoire: un tronc sur une chaussée, des rails, dans l'eau ou dans un mur est une erreur et bloque; un pied gêné, par un meuble qu'on vient de poser aussi, ou un pavé nu est une alerte. `places` ne juge que les intérieurs.

**Un arbre neuf** se pose comme un meuble (`poser <id> <type> --dans <lieu> --x --y --pourquoi "..."`): un type dont le modèle est un arbre (famille `arbre` de `decors.json`) s'écrit dans `arbres` de `nature.json`, jamais dans `mobilier.json` (point AA01). Un arbre resté au mobilier y passe en le retirant puis en le posant sous le même identifiant, à la même place, dans le même enregistrement.

### Places possibles

`pnpm atelier places armoire --dans maison-rdc --pieces toutes` essaie chaque demi-case et chaque rotation avec la **règle de pose du jeu** (`placementRefusal`, mur, porte, passage, chevauchement), au moment donné (une pièce pas encore restaurée refuse tout). L'image teinte les cases possibles et numérote les meilleures; la liste les classe: dos au mur (+3), dans un coin (+1), loin des portes (jusqu'à +1), avec le décompte des refus par raison. `--pour <id>` cherche une nouvelle place à un objet existant (il ne se gêne pas lui-même).

Limite: la règle de pose ne connaît pas les points nommés (la place de Colette derrière le comptoir); `pnpm lieu aubrune --verifier` les contrôle à l'enregistrement.

### Contrôle de cohérence

`comparer` et `enregistrer` lancent le contrôle de cohérence du plan (les règles de `pnpm coherence`, `donnees-src/pose/regles.json`) sur chaque intérieur touché, et sur les zones du dehors où un meuble a bougé (et les arbres, voir plus haut), tels qu'ils seraient après les opérations. L'adaptateur est `outils/atelier/controle-coherence.ts` (`controleAtelier(cible, fiches, contexte) => [{ niveau: 'erreur' | 'alerte', message, meuble?, ancien? }]`, types dans `controle.ts`); `ATELIER_CONTROLE` nomme un autre fichier pour les essais. Ses diagnostics vont dans le JSON et sous l'image de `comparer`, avec la pose proposée quand il y en a une. Le même contrôle tourne avant et après: une erreur **nouvelle** fait refuser `enregistrer` (code 1, rien d'écrit), sauf `--malgre "raison"`, gardée dans le compte rendu; une erreur qui était déjà là s'affiche (« déjà là avant ») mais ne bloque pas, pour qu'on puisse ranger une pièce sans devoir tout corriger d'un coup. Le mobilier de départ d'un logement est contrôlé dans l'état que les opérations lui donnent. Limite: les fenêtres que le rendu déduit des façades ne sont pas encore passées au contrôle. Les refus du plan lui-même (identifiant en double, `pourquoi` manquant, type inconnu, meuble réservé au lot d'un autre lieu: `outils/lieu/reserves.ts`) refusent toujours.

### Une session commentée

```bash
# Où mettre une armoire au rez-de-chaussée de la maison, une fois toutes les pièces restaurées ?
pnpm atelier places armoire --dans maison-rdc --pieces toutes --max 8
# {"image":".../places-armoire-maison-rdc.png","diagnostic":{"possibles":212,"places":[{"x":0.5,"y":0.5,
#   "rotation":0,"score":5,"notes":["dos au mur nord","dans un coin","porte à 3 m","pièce « chambre »"]},...

# Au café: une deuxième place à la table 2, au nord de la chaise 3, tournée vers la table.
pnpm atelier poser cafe-chaise-5 chaise --dans cafe --a-cote-de cafe-chaise-3 --cote nord \
  --face-a cafe-table-2 --pourquoi "une deuxième place côté salle à la table 2"
# "resolutions":[{"x":4.5,"y":3.5,"rotation":1,"explication":["à côté de cafe-chaise-3, côté nord,
#   à 0 m de son bord: (4.5, 3.5)","tourné vers cafe-table-2: rotation 1"],"alertes":[]}]

# Le balai rangé dans le coin derrière le comptoir.
pnpm atelier deplacer cafe-balai --dans cafe --piece "cuisine et comptoir" --coin nord-est \
  --pourquoi "rangé dans le coin derrière le comptoir, loin de la salle"

pnpm atelier comparer --dans cafe     # avant et après, la liste des changements, le contrôle
pnpm atelier annuler                  # défait le balai, la chaise reste en attente
pnpm atelier enregistrer              # écrit une ligne dans plan/interieurs/cafe.json, refabrique
pnpm lieu aubrune --verifier          # zéro fichier à réécrire
git diff --stat                       # la source et les fichiers fabriqués, rien d'autre
```

Les images `places-armoire-maison-rdc.webp` et `comparer-cafe.webp` de `docs/production/atelier/exemples/` sortent de cette session (avant `annuler`).

### Contrat d'écriture

- La source seule est modifiée (`plan/interieurs/<id>.json`, `plan/dehors/*.json`, `logements/<id>.json`), puis `pnpm lieu` refabrique: jamais d'écriture directe dans les fichiers fabriqués.
- Un meuble posé s'insère après le dernier meuble de même type, pour que le changement tienne en une ligne de la source.
- Ce qu'une opération n'a pas changé (la place d'un meuble qu'on tourne) garde ce que dit la source. Si elle remplace une place ou un sens plus récent que ce que montrait la page, c'est fait, et `avis` le dit (`comparer`, `enregistrer`, la page).
- Un fichier du plan ou d'un logement retouché par un autre programme pendant l'enregistrement: rien n'est écrit, le fichier est nommé.
- Tout ou rien: le lot entier est validé (schéma du plan, chargeur du jeu, contrôle) avant toute écriture.
- Les écritures de la session ne marquent pas la page comme périmée: elle recharge seulement ce qui a changé.

## La page, à la main

`pnpm atelier page maison-rdc` donne l'adresse à ouvrir dans un navigateur (ou `pnpm dev` puis `/atelier.html?lieu=maison-rdc`). Panneau à droite: lieu, moment, caméra, calques. Souris: glisser pour déplacer, majuscule et glisser pour tourner, molette pour zoomer, clic pour la fiche d'un objet. Édition: cliquer un objet le sélectionne; le glisser le déplace (fantôme orange, aimanté à la demi-case); `R` le tourne d'un quart (`Maj + R` dans l'autre sens), `Suppr` le retire, `Ctrl + Z` (`Cmd + Z`) annule, `Échap` désélectionne. Le bloc « Édition » du panneau compte les opérations en attente et porte `Annuler`, `Abandonner` et `Enregistrer`; l'enregistrement passe par la session (page ouverte par `pnpm atelier page`), demande une raison si le contrôle trouve une erreur, puis recharge la page sur l'état écrit. Tant que la page est ouverte, la session ne s'éteint pas, et garde ses opérations à mesure (`en-attente.page.json`): fermée ou rechargée sans enregistrer, ou session arrêtée, la page suivante propose de les reprendre (refusées, elles vont dans `en-attente.tombees.json`). La console expose `window.atelier` (`ouvrir`, `camera`, `calques`, `temoin`, `selection`, `objets`, `appliquer`, `operations`, `voir`, `planche`, `pret`).

## Ajouter un calque

Un calque est une entrée de la liste `LAYERS` de `src/atelier/calques.ts`, rien d'autre: le pilote, la page et `etat` le découvrent par son `id`.

```ts
const monCalque: Layer = {
  id: 'mon-calque',
  titre: 'Ce que je montre',
  draw(ctx): LayerReport {
    let vus = 0;
    for (const object of ctx.objects) {
      if (!inBox(ctx.seen, object.x, object.y)) continue;
      disc(ctx, object.x, object.y, 0.2);
      vus += 1;
    }
    return { vus, alertes: [] };
  },
};
```

1. Écrire l'objet avec les aides du fichier (`rect`, `line`, `arrow`, `disc`, `label`: elles prennent des mètres de la carte et projettent comme le moteur).
2. Le ranger dans `LAYERS` à sa place dans l'ordre de dessin (les aplats d'abord, les étiquettes à la fin).
3. Rendre des compteurs courts et des `alertes` en français: elles remontent dans le diagnostic.
4. Essayer: `pnpm atelier voir maison-rdc --vue dessus --calques mon-calque,cartouche`.

Un réglage de calque passe par `LayerParams` (`src/atelier/types.ts`) et une option du pilote.

## Latences mesurées (rendu logiciel, 960x540, session chaude, commande entière)

| Commande                                                                | Durée                     |
| ----------------------------------------------------------------------- | ------------------------- |
| `voir` d'un intérieur (jeu, dessus avec 5 calques, libre, œil)          | 0,4 à 0,6 s               |
| `voir aubrune` (jeu, midi)                                              | 1,0 s                     |
| `voir aubrune --heure 22:00`                                            | 1,4 s                     |
| `voir aubrune --vue dessus --largeur 60` avec emprises et chemins       | 1,2 s                     |
| `planche` d'un intérieur                                                | 1,3 s                     |
| `planche` du dehors (`--rayon 12`)                                      | 3,9 s                     |
| `objets`                                                                | 0,1 s                     |
| `appliquer` (une opération), puis la vue suivante                       | 0,2 s, puis 0,8 s         |
| `poser` par relations, sans image / avec sa vue de dessus               | 0,1 à 0,2 s / 1,1 à 1,4 s |
| `places` d'un meuble dans un intérieur                                  | 1,3 à 3,4 s               |
| `comparer`                                                              | 2,0 à 2,4 s               |
| `enregistrer` (contrôle, écriture, refabrication du lieu, rechargement) | 3,8 à 5,6 s               |
| première vue après un enregistrement                                    | 2,4 à 2,7 s               |

Lancer par `pnpm` ajoute environ 0,4 s (`node outils/atelier/pilote.ts ...` l'évite). La première vue d'une session compile les programmes de l'encre: 2 à 3 s. En 1920x1080: 1,2 s dedans, 3 s dehors.

## Limites connues

- L'enregistrement ne couvre que le mobilier (intérieurs, dehors, logements): ni bâtiments, ni chemins, ni zones.
- `places` ne connaît pas les points nommés: `pnpm lieu aubrune --verifier` (ou le contrôle de cohérence) les garde.
- Les actes sont approchés: les lignes principales des actes passés sont tenues pour finies, sans les choix des joueurs.
- Les habitants ne sont dans la scène qu'avec le calque `habitants`.
- Dehors, les vues `oeil` et les vues libres très basses ne chargent le sol qu'à 28 m.
- Le calque `pose` coûte plusieurs secondes la première fois dans un logement (il essaie chaque case avec la vraie règle du jeu), puis il est gardé tant que la pièce et le moment ne changent pas.

## Catalogue (C2): tous les meubles à la même échelle

Outil C2 de `docs/production/atelier.md`. Personne ne choisit un meuble à l'œil quand il tape un identifiant: le catalogue montre chaque fiche de `donnees/commun/meubles/` dans le **vrai rendu encré**, à la même échelle que ses voisines, à côté des témoins (debout à droite; assis dessus pour un siège, couché dessus pour un lit, par la vraie brique du jeu), avec ses repères. Un contrôle attrape les fiches fausses à l'œil sans les regarder une par une.

```text
pnpm atelier catalogue [--famille f] [--cherche mot] [--types a,b,c] [--par 12] [--sortie dossier] [--webp]
pnpm atelier catalogue --fiche <type> [--sortie chemin.png|.webp]      (ou: pnpm atelier fiche <type>)
pnpm atelier catalogue --index                     réécrit docs/production/atelier/catalogue.md
pnpm atelier catalogue --controle [--json] [--releve] [--famille f] [--cherche mot] [--types a,b]
```

- **Planches** (défaut: tout le catalogue, une famille de pose par planche, coupée par paquets de `--par`; avec `--types` ou `--cherche`, les meubles retenus à la suite): images et diagnostics JSON dans `.atelier/catalogue/` (non versionné), `01-siege.png` et `01-siege.json`. Chaque case: le meuble, façade au sud, vu de biais (lacet 18°, plongée 24°, midi), à l'échelle commune de la planche (« 1 m = N points », règle graduée dans l'en-tête), et sous l'image son nom, son identifiant, sa famille, ses poses dans Aubrune, les mesures du modèle, son emprise, ses ancres et ses constats.
- **Repères**, tracés par la même projection que la caméra: emprise déclarée (orange), boîte du modèle (tirets blancs), façade (flèche jaune), côtés d'usage (chevrons bleus), dégagement de la règle de pose (bande rouge), plateau (contour doré à sa hauteur), assise (point vert à sa hauteur, trait au bord avant), règle verticale à mi-profondeur du meuble (graduée tous les 10 cm, avec les hauteurs d'assise, de plateau et du modèle) et règle au sol le long de la façade.
- **Fiche** d'un meuble: dessus à l'échelle, face et profil (tous trois à la même échelle), trois quarts dans la caméra du jeu au zoom le plus serré, et le cartouche (mesures, ancres, constats). `pnpm atelier fiche <type>` (un seul mot) y mène aussi; `fiche <lieu> <id>` reste la fiche d'un objet posé.
- **Diagnostic** d'une planche (`CatalogueReport`, `src/atelier/types.ts`): l'échelle, la vue, et pour chaque case son cadre dans l'image, la boîte du modèle à l'écran, les témoins (posture, hauteur d'assise), les ancres tracées et le nombre de constats; les alertes (témoin qui n'a pas pu s'asseoir, image pas stabilisée).
- **Index** cherchable versionné: `docs/production/atelier/catalogue.md` (identifiant, nom, famille, mesures du modèle, emprise, briques, poses dans Aubrune, constats). `tests/atelier-catalogue.test.ts` échoue s'il n'est pas à jour: après un changement de fiche ou de modèle, `pnpm atelier catalogue --index`.
- **Contrôle des fiches**: des constats à identifiant de règle et gravité (`sans-modele`, `deborde-emprise`, `emprise-vide`, `assise-hauteur`, `assise-hors-modele`, `assise-famille`, `siege-sans-assise`, `couchage-famille`, `plateau-trop-haut`, `plateau-trop-grand`, `taille-famille`, `taille-nom`, `haut-porte`, `sous-plafond`, `haut-non-declare`). Plages, gravités et exemptions dans `donnees-src/pose/mesures.json` (humain de 1,7 m, porte de 2,1 m, plafond de 2,6 m, assise de 0,35 à 0,6 m, mesures par famille et par mot du nom): une plage se règle là, jamais dans le code. `--releve` réécrit la partie produite de `docs/jeux/jeu-1/refonte/controle-meubles.md` (le reste du document s'écrit à la main). Le contrôle ne corrige rien.

| Morceau           | Où                                                   | Rôle                                                                  |
| ----------------- | ---------------------------------------------------- | --------------------------------------------------------------------- |
| Lecture, contrôle | `outils/atelier/catalogue.ts` (Node, pur)            | fiches, mesures des modèles, assise du rendu, constats, index, relevé |
| Page              | `src/atelier/catalogue.ts`, `catalogue` de `main.ts` | salle d'exposition éphémère, échelle commune, repères, mise en page   |

La salle d'exposition est un lieu fabriqué en mémoire (`atelier-catalogue`), jamais écrit: les meubles y sont posés sur une seule rangée, assez écartés pour qu'aucun voisin n'entre dans le cadre d'un autre. Chacun y est une copie de sa fiche (`vitrine-<type>`) qui ne garde que les briques des témoins (`sit`, `sleep`): les autres renvoient à un lieu précis (le commerce d'un comptoir) et ne changent pas le modèle dessiné.

**Ajouter un meuble au catalogue**: rien à faire. Une fiche de plus dans `donnees/commun/meubles/` y entre d'elle-même, rangée par sa famille de pose; relancer `pnpm atelier catalogue --index` et regarder sa fiche (`pnpm atelier catalogue --fiche <type>`). **Ajouter une plage**: une ligne dans `familles` ou `noms` de `mesures.json` (un mot du nom: `baquet` vaut pour `baquet-de-lessive`).

Exemples (`docs/production/atelier/exemples/`): `catalogue-sieges.webp` (la famille des sièges) et `catalogue-fiche-baquet.webp` (le baquet, sur le modèle de la baignoire, à côté du témoin).

Latences mesurées (session chaude, rendu logiciel, commande entière): planche de 12 meubles 1,6 à 2,3 s; fiche d'un meuble 1,7 s; catalogue entier (146 fiches, 27 planches) 27 s; `--controle` et `--index` 0,15 s (sans session). La première planche après un changement des sources ajoute le rechargement de la page (5 à 6 s).

Limites: la place du bassin d'un personnage assis n'est pas recalculée par le contrôle (la planche le montre); les modèles d'arbres, de murs et d'objets posés débordent de leur case par nature et ne passent pas par `deborde-emprise`; les mesures sont celles de la boîte englobante du modèle (un tuyau de poêle, un robinet comptent).
