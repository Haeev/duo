# Sources des données fabriquées

Ce dossier porte ce dont des fichiers de `donnees/` sont fabriqués. Il n'est pas embarqué dans le jeu.

## Le plan d'un lieu (`lieux/<lieu>/plan/`, ADR 0024)

Le plan est la source de `donnees/lieux/<lieu>/plan.json` (plan composé), `carte.json` et `interieurs/*.json`: ces trois-là ne se retouchent jamais à la main. Unité: 1 m, x vers l'est, y vers le sud; un intérieur a son repère, (0, 0) au coin nord-ouest. `x` et `y` d'un meuble sont son centre; `rotation` compte les quarts de tour (0: façade au sud, 1: à l'est, 2: au nord, 3: à l'ouest).

### Recette: poser un meuble, ajouter un intérieur, ajouter un bâtiment

1. Un meuble dans une pièce: une ligne dans `meubles` de `interieurs/<piece>.json`: `{"id": "cafe-tonneau", "type": "tonneau", "x": 2.5, "y": 0.5, "rotation": 0, "pourquoi": "contre le mur nord, hors du passage, à portée du comptoir"}`. `type`: une fiche de `donnees/commun/meubles/`. Posé sur un autre meuble: ajouter `"on": "<id du porteur>"`.
2. Un meuble dehors: une ligne dans `meubles` de `dehors/mobilier.json`, avec en plus `"acte"` (l'acte où sa zone s'ouvre). Décor d'une fête: `"quand": "<nom>"`, une condition de `dehors/conditions.json`.
3. Un intérieur: copier un fichier de `interieurs/`, changer `id`, `batiment`, `nom`, taille, `note`, pièces, meubles, `porte` (ou `escaliers`, chacun avec son retour dans l'autre pièce); choisir `annexe`, une place libre sous le dehors; ajouter son `id` à `interieurs` de `lieu.json`. Une cloison s'écrit `[x, y, l, h]` (mur de refend, dessiné aminci et coupé bas); un conduit de cheminée ou une pile maçonnée, `[x, y, l, h, "massif"]`: plein pour la marche comme une cloison, dessiné en pierre sur toute sa case et monté jusqu'au plafond quand il touche un mur du fond (exemple: `interieurs/forge-etage.json`). Une pièce sans bâtiment (un tunnel, une grotte): recette plus bas. Rien d'autre à toucher.
4. Un bâtiment: une ligne dans `dehors/batiments.json` (`rect`, `porte` sur un côté de l'emprise, `noeud` du chemin qui la dessert, `raison`, `gabarit`). Avec sa fiche (`pnpm nouveau batiment <id> <lieu>`): `"gabarit": {"base": "fiche"}`. Si la porte n'a pas de nœud à moins de 10 m: un nœud et une arête dans `dehors/chemins.json`.
5. Un champ du jeu sur l'objet fabriqué (`when`, `group`, `opens`, `says`, `style`): sous `"jeu": {...}` du meuble, de la porte, de l'escalier ou de la pièce; il est recopié tel quel.
6. `pnpm lieu <lieu>`: valide, fabrique, contrôle. Une faute dit le fichier, l'élément et ce qui cloche; rien n'est écrit tant qu'elle reste.
7. Regarder le résultat en jeu, puis `pnpm exec vitest run tests/lieu-plan.test.ts` (le plan et les fichiers du jeu concordent).

### Recette: ajouter une pièce sans bâtiment (tunnel, grotte)

1. Copier `_gabarits/plan/passage.jsonc`, sans les commentaires: `interieur` dans `interieurs/<id>.json`, son `id` dans `interieurs` de `lieu.json`, `noeuds` et `aretes` dans `dehors/chemins.json`.
2. La pièce: `batiment` et `porte` à `null`, une `annexe` libre, au moins un point qui porte le nom d'un nœud `"dans": "<id>"` (sous terre: sa vraie place dans le plan, celle du point dans le jeu).
3. Chaque passage: sa case dedans et le `regard` de qui entre; sa case `dehors`, libre, et le regard de qui sort; un `noeud` du dehors à 10 m au plus. Une case dont le dos est un mur donne une porte dans ce mur; en plein sol, une trappe.
4. Une arête par passage, de son nœud vers un nœud de la pièce. Sans elle, ou sans passage pour elle, le plan est refusé. Plusieurs pièces (une grotte à deux niveaux): un escalier dans chacune vers l'autre, et une arête entre leurs nœuds. La cave d'une maison: une arête du nœud de sa porte vers celui de la pièce.
5. Passage fermé par l'histoire: `verrou` sur le passage et sur son arête, et sur une arête du dehors où se dresse l'obstacle; `refus`, la phrase dite devant la porte. Sur le verrou, `efface` (sa raison, une phrase) si ce qui reste une fois levé cache le joueur qui passe dessous ou derrière; absent, il reste plein. Un pied qui a son propre `modele` ne s'efface jamais: il l'écrit (`plein`, sa raison). Jamais de verrou entre deux nœuds souterrains, ni de fait d'histoire en `opens` sur un escalier ou une porte d'une galerie à deux sorties: les contrôles d'accès ne lisent que le `verrou` (des heures écrites en `time_is` et `weekday_is` sont acceptées, un `shop` non). `objet`: le meuble de la pièce montré au passage, à la place d'une porte de maison. Un corps d'avant la pièce, pris dans la roche au-dessus d'elle, reparaît dedans si `jeu` porte `"above"` (le rectangle du dehors qu'elle remplace).
6. `pnpm lieu <lieu>`, puis regarder: `pnpm atelier voir <lieu>/<id>`, et chaque bouche au dehors. Test court: `tests/lieu-passages.test.ts`.

### Recette: ajouter un immeuble de ville (ADR 0027)

1. Copier la ligne de `_gabarits/immeuble.jsonc` dans `dehors/batiments.json`, sans les commentaires.
2. Remplir `id`, `nom`, `rect`, `porte` (où se peint la porte cochère), `noeud`, `qui`, `raison`.
3. `gabarit`: `"base": "immeuble"`, `niveaux` (1 à 10, rez-de-chaussée compris), `corniche` (m: 4,2 m de rez-de-chaussée, puis les étages).
4. Facultatif: `toit` (`deux-pans` par défaut; `zinc`: croupe à joints debout, faîtage, souches de brique au droit des murs mitoyens, tabatières; `terrasse`: acrotère, gravillon, édicule d'escalier et lanterneau), `facades` (une à quatre variantes parmi `pierre-blonde`, `pierre-grise`, `brique`, `enduit-ocre`; toutes par défaut), réparties par lots d'environ 14 m le long des faces, `rdc` (`commerces` par défaut; `edifice`: grandes baies et porte monumentale, une seule variante; `gare`: arcades vitrées en plein cintre, grand porche vitré à la porte, étages à hautes baies sans balcons, marquise de fer et de verre devant la porte), `enseigne` (avec `gare` seulement: le nom peint en majuscules, 24 lettres au plus, sur un fronton à horloge posé sur la corniche au droit de la porte; une aile sans enseigne n'a pas de fronton: une horloge par gare).
5. `pnpm lieu <lieu>`, puis regarder: `pnpm atelier voir <lieu> --vue jeu --cible x,y` (de jour et à `--heure 22:00`: les fenêtres s'allument dans la texture).
6. Un côté sur cour: `"cour": ["ouest"]`; de grandes baies y remplacent les boutiques. Test court: `tests/rendu/immeuble-sur-cour.test.ts`.
7. Une variante neuve: une entrée dans `FACADE_STYLES` (`src/donnees/schemas/immeubles.ts`) et dans `FACADE_LOOKS` (`src/rendu/lieu/reglages-immeubles.ts`); l'atlas se repeint seul (`src/rendu/lieu/facades-peintes.ts`). Test court: `tests/rendu/immeubles.test.ts`.

### Recette: ajouter un genre de commerce (une vitrine garnie)

1. Copier `_gabarits/devanture.jsonc` en `src/rendu/lieu/devantures/<genre>.json`, sans les commentaires.
2. Remplir `enseigne` (le métier, aucune marque), `couleurs`, `store`, `porte`, puis une à trois `etageres`: un motif de `SHOP_MOTIFS` (`src/rendu/lieu/devantures.ts`), un nombre, des couleurs.
3. `indices`: les meubles du trottoir qui annoncent ce commerce (`caisse-de-legumes`; `table-a-manger+chaise` pour une terrasse). Les travées sans indice sont tirées selon `frequence`.
4. Pour choisir les boutiques d'un immeuble: `"commerces": ["<genre>", ...]` dans son `gabarit` (dans l'ordre des travées de chaque face).
5. Regarder de jour et à 21 h 30: `pnpm atelier voir <lieu> --vue jeu --cible x,y --heure 21:30`.
6. Un motif neuf (le seul cas qui touche au code): une entrée dans `SHOP_MOTIFS` et son dessin dans `MOTIFS` (`devantures-peintes.ts`). Test court: `tests/rendu/devantures.test.ts`.

### Recette: ajouter un repère de ville (tour d'horloge, kiosque, quai)

1. Copier la ligne de `_gabarits/repere.jsonc` dans `dehors/batiments.json`, sans les commentaires.
2. Remplir `id`, `nom`, `rect`, `porte` (`null` pour un quai), `noeud`, `qui`, `raison`.
3. `gabarit`: `"base"` vaut `tour`, `kiosque` ou `quai`; `hauteur` en m (tour 20 à 80, 50 par défaut; kiosque 3 à 6, 4 par défaut; quai 0,2 à 1,2, obligatoire: `0.55` pour un quai de gare de ville, sans elle le quai reste la plate-forme basse d'un quai de village). Une tour accepte aussi `corniche` pour sa hauteur.
4. `pnpm lieu <lieu>`, puis regarder: `pnpm atelier voir <lieu> --vue jeu --cible x,y` (de jour, et à `--heure 22:00`: les cadrans s'allument et donnent l'heure du jeu).
5. Réglages de forme et de teinte: `LANDMARK_SETTINGS` (`src/rendu/lieu/reglages-immeubles.ts`). Test court: `tests/rendu/reperes-ville.test.ts`.

### Recette: ajouter un verrou d'histoire (un obstacle visible qui barre un passage)

1. Dans `dehors/chemins.json`, l'arête barrée prend `"verrou": "V12"`, et `verrous` reçoit l'entrée `V12`: `acte`, `x`, `y` (milieu du passage), `obstacle`, `leve`, `objet`, `modele` (nœud du catalogue des décors), `emprise` (`largeur` en travers du passage, de bord à bord, et `profondeur`, en m: c'est aussi l'emprise de collision), `pas_encore` (la phrase au choc).
2. Facultatif: `modele_ouvert` (restes une fois levé; défaut `<modele>-open` s'il est livré, `null`: rien), `pied: "plan"` (centré sur `x`, `y`: un ouvrage entier; défaut: adossé à chaque limite d'acte), `sous` (nature du sol sous l'emprise à la place du tablier d'un ouvrage: `gue-emporte`, `passerelle-nue`; le modèle levé est alors dû). `"modele": null` avec `sous`: l'obstacle est le sol lui-même (V3: le gué dessine sa brèche, refermée à la levée), aucun modèle ne s'y pose. `pieds`: un pied qui ne ressemble pas aux autres (le portillon de la berge de V4), repéré par son arête (`arete: [a, b]`), surcharge `modele`, `modele_ouvert` et `emprise`, avec sa `raison`.
3. Modèle pas encore livré: son nom dans `modeles_attendus` avec sa raison. Le verrou montre alors une barrière de repli sur toute sa largeur (et garde le tablier d'un ouvrage); à la livraison, retire-le de la liste (`pnpm lieu` refuse un modèle livré qui attend encore, ou un modèle ni livré ni attendu).
4. `pnpm lieu <lieu>`: la fabrication pose les tronçons (fiche `obstacle-de-verrou`, brique `passage`), ferme d'une lisière le reste du passage jusqu'au premier plein, et dit si le verrou se contourne. Regarde-le: `pnpm atelier voir <lieu> --cible x,y --acte n [--verrous V12] --calques verrous`.

Le « pourquoi » est obligatoire (`pourquoi`, `raison` ou `note` selon l'élément): pourquoi ici, dans ce sens, à cette taille. Un identifiant ne change jamais: les sauvegardes le citent.

### Recette: donner des étages à un lieu en pente (ADR 0028)

1. Copier `_gabarits/plan/etages.jsonc` en `dehors/etages.json`, sans les commentaires. Sans ce fichier, le lieu est plat.
2. Un étage: une ligne dans `etages` (contour, altitude en m ou pente le long d'un axe, `pourquoi`).
3. Une rampe ou un escalier: une ligne dans `liaisons`; son arête de `dehors/chemins.json` a la classe `route` ou `escalier` et la même largeur.
4. Le talus se fait seul. Là où il resterait plus raide que 35 degrés, `pnpm lieu <lieu>` refuse et dit les cases: élargir la bande, ou déclarer un mur dans `murs`.
5. `pnpm coherence <lieu>` donne les pentes, la hauteur des murs et les marches. Mesures permises: `outils/lieu/reglages-etages.ts`. Test court: `pnpm vitest run tests/etages.test.ts`.

### Recette: éteindre les lampes de porte d'un lieu, rallumer une maison

Dans `lieu.json`, `"lampes_de_porte": { "allumees": false, "pourquoi": "..." }`; pour une maison qui fait exception, `"lampe_de_porte": { "allumee": true, "pourquoi": "..." }` dans `dehors/batiments.json`, puis `pnpm lieu <lieu>`. Sans rien dire, elles sont allumées. Un bâtiment à fiche n'est pas concerné: ses lumières suivent sa fiche.

### Contrôle: se croiser dans la rue

Un meuble plein laisse 2 m d'affilée en travers de son trottoir (sur 3 m de large: contre la façade, pas au milieu), rien de plein ne se pose sur un passage piéton, et une lisière repeinte par `rects` doit porter quelque chose de plein à voir (palissade, grille): sinon on bute sur rien. Exceptions avec leur raison dans `pose/rues.json`. Test court: `tests/rues-degagees.test.ts`.

### Recette: la largeur d'une rue, l'habillage d'une lisière

1. Largeur: dans `dehors/chemins.json`, l'arête reçoit `"largeur": 20` (chaussée en m, 1 à 40; boulevard 20, rue 12 à 14, ruelle 4 à 6) et, au choix, `"trottoir": 3` (m de chaque côté, nature `trottoir`). Sans `largeur`, la classe décide (route 5, rue 4, chemin 3). Avec `"peint": false`, l'arête se marche sans rien peindre: le sol des parcelles reste entier (une porte de l'autre côté du trottoir, une rue dessinée au cordeau par ses parcelles); `largeur` et `trottoir` sont alors refusés, la rue s'élargit dans ses parcelles.
2. Habillage: dans `dehors/zones.json`, `bordures.rendus` liste les habillages que la carte dessine en volumes parmi `grille`, `mur`, `cloture`; ils doivent aussi être dans `habillages`, déclarés dans `regle` ou `exceptions`.
3. Sans `rendus` (Aubrune), toute lisière reste une haie. Les formes sont des modules livrés relevés (`RUN_SORTS`, `src/rendu/lieu/reglages-files.ts`), en attendant des modèles à eux.
4. `pnpm lieu <lieu>`, puis regarde: `pnpm atelier planche <lieu>`.

Rien ne se pose sur une voie: `pnpm lieu` refuse un meuble ou un arbre du dehors sur l'emprise d'un rail de train ou de tram, et un trottoir qu'une rame survolerait. Les largeurs et ce qui fait partie de la voie (butoir, portail), avec sa raison, sont dans `donnees-src/pose/voies.json`.

### Les fichiers

| Fichier                   | Contenu                                                                                                                                                                                                                                                                                                          |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lieu.json`               | identité, taille, vitesses, hauteur de l'annexe, ordre des intérieurs, lampes de porte des maisons provisoires (`lampes_de_porte`, facultatif: allumées si rien n'est dit; exception d'un bâtiment par `lampe_de_porte` dans `dehors/batiments.json`), scripts du lieu (`outils`: documents, contrôles, dessins) |
| `dehors/zones.json`       | zones jouables (acte, contour) et habillage des lisières (règle par paire de voisins, exceptions)                                                                                                                                                                                                                |
| `dehors/eau-et-rail.json` | eaux, plans d'eau, rails (`"noyee": true`: voie de tram noyée dans la chaussée, rails à fleur du pavé avec leur gorge et des plaques, sans traverses ni ballast), ouvrages (pont, gué, passage à niveau; `tablier`: nature de leur sol, planches par défaut, voir `src/rendu/lieu/README.md`)                    |
| `dehors/chemins.json`     | nœuds, arêtes (classe, nom, verrou), verrous d'histoire                                                                                                                                                                                                                                                          |
| `dehors/batiments.json`   | emprise, porte, nœud, habitant, raison, gabarit                                                                                                                                                                                                                                                                  |
| `dehors/sols.json`        | parcelles, sol par zone, par classe de chemin, par parcelle, rectangles particuliers                                                                                                                                                                                                                             |
| `dehors/reperes.json`     | repères visibles de loin, points d'intérêt, points nommés (postes et sièges des habitants)                                                                                                                                                                                                                       |
| `dehors/nature.json`      | végétation par zone, arbres singuliers, ressources, coins de pêche                                                                                                                                                                                                                                               |
| `dehors/conditions.json`  | conditions de présence nommées (une fête, une plage d'heures)                                                                                                                                                                                                                                                    |
| `dehors/mobilier.json`    | les meubles du dehors, un par ligne, dans l'ordre des objets de `carte.json`                                                                                                                                                                                                                                     |
| `dehors/etages.json`      | facultatif: étages, rampes, escaliers et murs d'un lieu en pente                                                                                                                                                                                                                                                 |
| `histoire.json`           | sentiers de quête, points clés et paires de distances, ordre réel de l'histoire, antichambres, manques                                                                                                                                                                                                           |
| `interieurs/<id>.json`    | une pièce ou un niveau: taille, place dans l'annexe, pièces, fonctions des pièces, cloisons, meubles, points, porte, escaliers, exceptions de cohérence                                                                                                                                                          |

Rien de calculé ne s'écrit ici (surfaces, distances, lisières, gabarit d'une emprise, modèle d'un meuble typé). Les champs de chaque fichier sont décrits dans `outils/lieu/schema.ts`. Mise en forme: un élément par ligne, tenue par l'outil (`pnpm lieu` ne réécrit pas le plan; l'Atelier, si).

### Un lieu neuf

Recette (le lieu se charge sans toucher au moteur; test: `tests/gabarit-lieu.test.ts`):

1. `pnpm nouveau lieu <id>`: la fiche du lieu dans le jeu (`donnees/lieux/<id>/lieu.json` et une carte provisoire).
2. `pnpm lieu <id> --creer`: copie `_gabarits/plan/` (une zone, deux points `quai` et `descente`, rien d'autre) dans `lieux/<id>/plan/`.
3. `pnpm lieu <id>`: fabrique `plan.json` et `carte.json` (la carte provisoire de l'étape 1 est remplacée). Le lieu est valide tel quel. Un lieu qui a un `lot.json` (ADR 0029) ne reçoit dans `donnees/` que ce que le jeu lit de son plan, de sa carte et de ses pièces; les textes entiers (pièces nommées, « pourquoi ») sont dans `.atelier/lieux/<id>/`, où l'Atelier et `pnpm pourquoi` les lisent. Après avoir ajouté ou retiré un `lot.json`, relancer `pnpm lieu <id>`.
4. Garder `station.arrival` (`descente`) et `station.platform` (`quai`) de `lieu.json` d'accord avec les nœuds de `dehors/chemins.json`: un seul lieu invalide fait refuser tout le contenu (`lieu <id>: point de gare « ... » absent de la carte`).
5. Relier au rail: `links` dans la fiche du lieu et dans celle du lieu voisin. Puis remplir le plan.

### Les opérations de l'éditeur (l'Atelier)

Une liste JSON, appliquée d'un bloc par `enregistrer(lieu, operations)` (`outils/lieu/chaine.ts`): tout passe, le plan est réécrit et le lieu refabriqué; ou rien n'est touché et l'erreur (`ErreurPlan`, champ `fautes`) dit pourquoi. `dans` vaut `dehors` ou l'identifiant d'un intérieur.

```json
[
  {
    "op": "poser",
    "dans": "halte",
    "meuble": {
      "id": "halte-tonneau",
      "type": "tonneau",
      "x": 2.5,
      "y": 0.5,
      "rotation": 0,
      "pourquoi": "..."
    },
    "apres": "halte-banc"
  },
  { "op": "deplacer", "dans": "halte", "id": "halte-tonneau", "x": 3.5, "y": 0.5 },
  { "op": "tourner", "dans": "dehors", "id": "siege-banc-place", "rotation": 2 },
  { "op": "retirer", "dans": "halte", "id": "halte-tonneau" }
]
```

Un ensemble se pose d'un coup: `{"op": "poser-ensemble", "dans": "marthe", "ensemble": "coin-cuisine", "prefixe": "marthe-cuisine", "mur": "nord", "le_long": 3.5, "pourquoi": "..."}`.

`meuble` a les champs de sa ligne dans le fichier (dehors: `acte` en plus); `apres` est facultatif (à la fin sinon). `deplacer` accepte un `pourquoi` neuf, quand la raison de la place change avec elle. Un porteur déplacé ou tourné emmène ce qui est posé dessus; un porteur chargé ne se retire pas. Sans écrire: `appliquerOperations(plan, operations, contexte)` rend le plan modifié, `fabriquer(plan, contexte)` les fichiers en mémoire.

## La cohérence des intérieurs (`pose/`, `ensembles/`)

Les meubles se posent avec sens: dos au mur, de la place devant, sièges vers leur table, tout se rejoint à pied, la pièce a ce que sa fonction attend. `pnpm coherence <lieu> [intérieur | dehors:<zone>]` le contrôle (`--json`, `--releve`, `--strict`); `pnpm lieu <lieu>` en affiche le bilan sans jamais s'arrêter dessus. Rien de ce dossier n'entre dans le jeu.

| Fichier               | Contenu                                                                                                                                                      |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pose/familles.json`  | les familles de meubles et leur règle de pose par défaut (la fiche d'un meuble nomme sa famille: champ `placement`, voir `donnees/commun/meubles/README.md`) |
| `pose/fonctions.json` | ce qu'une fonction de pièce attend (une chambre: un lit, un rangement)                                                                                       |
| `pose/regles.json`    | chaque règle du contrôle: active ou non, gravité, phrase; et les réglages (largeur de passage, dégagement des portes, place libre)                           |
| `ensembles/<id>.json` | un groupe de meubles réutilisable                                                                                                                            |

### Recette: la fonction d'une pièce, une exception acceptée

1. Fonction: dans `interieurs/<id>.json`, `"fonctions": {"<nom de la pièce>": ["cuisine", "salle-commune"]}` (noms de `pose/fonctions.json`; `libre`: rien n'est attendu). Une pièce sans fonction est signalée.
2. Fonction neuve: une entrée dans `pose/fonctions.json`: `{"nom": "...", "dit": "...", "attend": [{"dit": "un lit", "familles": ["lit"]}]}` (`familles` ou `types`, `nombre` facultatif).
3. Un diagnostic voulu s'accepte par écrit, dans l'intérieur: `"exceptions": [{"regle": "tourne", "sujet": "ecole-banc-1", "raison": "les bancs regardent le tableau, pas la table du secrétaire"}]`. `regle` et `sujet` sont ceux du diagnostic (`--json`); une exception qui ne répond plus à rien est signalée à son tour.
4. Une règle se règle ou se coupe dans `pose/regles.json` (`active`, `gravite`), jamais dans le code.
5. Test court: `pnpm exec vitest run tests/coherence.test.ts`.

### Recette: les ensembles

1. Copier `_gabarits/ensemble.jsonc` en `ensembles/<id>.json`, retirer les commentaires.
2. Remplir `nom`, `dit` (ce qui doit rester vrai), `tire_de`, `appui` (`dos`: son bord nord se colle au mur choisi; `libre`), `emprise` (largeur le long du mur, profondeur).
3. Lister les `meubles` dans le repère de l'emprise, dos au nord: `suffixe`, `type` (une fiche), centre, `rotation`, `on` (suffixe du porteur), `pourquoi`.
4. Poser: l'opération `poser-ensemble` avec `mur` (`nord`, `est`, `sud`, `ouest`) et `le_long` (le milieu de l'ensemble le long de ce mur, en mètres), ou `x`, `y`, `rotation` (milieu de l'emprise). Les meubles prennent les identifiants `<prefixe>-<suffixe>`, qui ne changent plus, et le pourquoi de l'ensemble suivi du tien.
5. Une fois dépliés, ce sont des meubles ordinaires du plan: ils se déplacent et se retirent un par un.
6. Test court: `tests/coherence.test.ts` déplie chaque ensemble du dossier contre les quatre murs d'une pièce vide et le contrôle: un ensemble neuf est donc testé sans rien ajouter.
