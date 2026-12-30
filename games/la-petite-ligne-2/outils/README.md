# Outils

`nouveau.ts`: crée un contenu depuis son gabarit (`pnpm nouveau <type> <id> [lieu]`). Lancé par Node tel quel (types effacés): pas d'import d'un autre fichier TypeScript, pas de syntaxe non effaçable.

`verifier-carnet.ts`: banc du carnet en petite fenêtre (`pnpm verifier-carnet`): lance Vite et Chromium (celui du système ou `DUO_CHROMIUM`), ouvre la démonstration de l'interface à 1366x768 et 1280x720 et vérifie que le livre et les signets tiennent à l'écran, que les contenus longs défilent (molette, touches, focus) et que « Équiper » répond. Affiche les échecs et sort en code 1.

`lieu.ts` et `lieu/`: la chaîne d'un lieu, de son plan en données aux fichiers que le jeu lit (ADR 0024). `pnpm lieu <id>` valide le plan (`donnees-src/lieux/<id>/plan/`), calcule, fabrique `plan.json`, `carte.json` et `interieurs/*.json` de `donnees/lieux/<id>/`, puis lance les contrôles du lieu; `--verifier` n'écrit rien et sort en code 1 si un fichier changerait; `--dessins` redessine les plans des documents; `--sans-controles` saute les contrôles; `--creer` crée le plan d'un lieu neuf depuis le gabarit. Modules: `schema.ts` (forme des fichiers, « pourquoi » obligatoire), `valider.ts` (fautes de fond), `composer.ts` (calculs: graphe, distances, lisières, gabarits), `assembler.ts` (objets, portes, intérieurs), `format.ts` (un élément par ligne), `source.ts` (lire, écrire, créer), `operations.ts` (poser, déplacer, tourner, retirer un meuble: la liste JSON que l'Atelier envoie), `chaine.ts` (`fabriquer` en mémoire, `fabriquerLieu`, `enregistrer`, `livrer`: d'un lieu à lots, `plan.json`, `carte.json` et les pièces ne gardent que ce que le jeu lit), `entiers.ts` (les textes entiers d'un lieu à lots, dans `.atelier/lieux/<id>/`, et l'empreinte de leurs sources (plan, fiches de meubles, ensembles, décors, la chaîne elle-même) sans laquelle on ne les croit pas; `--verifier` les compare aussi), `ecriture.ts` (plan, fichiers livrés et textes entiers s'écrivent d'un bloc: un renommage refusé remet tout comme avant). Recette et format des opérations: `donnees-src/README.md`. Testé par `tests/lieu-plan.test.ts`.

`coherence.ts` et `lieu/coherence.ts`: le contrôle de cohérence des intérieurs (outil C1 de l'Atelier). `pnpm coherence <lieu> [intérieur | dehors:<zone>]` dit ce qui est mal posé (appui au mur, dégagement, portes et passages, tout se rejoint à pied, sièges vers leur table, objets sur leur plateau, fonction de la pièce, place libre chez le joueur) et propose la pose correcte la plus proche; `--json` pour l'Atelier, `--releve` réécrit la partie produite de `docs/jeux/jeu-1/refonte/coherence-<lieu>.md`, `--strict` sort en code 1 s'il reste une erreur. `pnpm lieu <id>` en affiche le bilan en alerte, sans s'arrêter dessus, et `pnpm lieu <id> --coherence [intérieur]` le détail. Modules, tous dans `lieu/`: `coherence.ts` (pur, Node et page: `controlerInterieur(interieur, donnees, complements)`, `controlerDehors`), `pose.ts` (familles, fonctions, règles, résolution d'une fiche), `ensembles.ts` (ensembles de meubles et opération `poser-ensemble`), `source-pose.ts` (lecture sous Node, logements du joueur), `releve-coherence.ts` (texte, JSON, Markdown). Données: `donnees-src/pose/`, `donnees-src/ensembles/` et le champ `placement` des fiches. Testé par `tests/coherence.test.ts`.

**Les arbres du dehors** (`coherence.ts`, réglages `ARBRES`, essai `tests/coherence-arbres.test.ts`). `pnpm coherence <lieu>` et `pnpm coherence <lieu> dehors:<zone>` les contrôlent sur la carte fabriquée en mémoire, `--json` compris (clé `arbres`); `--strict` n'échoue que sur une erreur. Le bilan de `pnpm lieu` ne les compte pas encore. Une essence est un modèle de famille `arbre` dans `assets/commun/decors/decors.json`. `arbre` se dit seule; `arbre-pied` et `arbre-pave` se disent ensemble, chacune avec son exception:

| Règle        | Gravité | Cas                                                                                                                                                                                                                                                                                 |
| ------------ | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `arbre`      | erreur  | tronc hors de la carte, dans l'annexe des intérieurs, sur une chaussée (`route`, `rue`, `voie`) ou des rails (hors tunnel), dans l'eau, sur un ouvrage ou des marches, dans une clôture, un muret, une palissade ou un portillon, dans un bâtiment à porte ou un mur de soutènement |
| `arbre-pied` | alerte  | le pied mord l'un de ces sols ou un meuble, plein ou non (un mât gêne)                                                                                                                                                                                                              |
| `arbre-pave` | alerte  | tronc ou bord du pied sur un sol pavé sans grille d'arbre qui tienne tout le pied (deviendra une erreur quand les plans auront posé les grilles)                                                                                                                                    |

Le pied est un carré de 0,8 m de côté centré sur le tronc (ce n'est pas une distance); un arbre dont la fiche dépasse une case a l'emprise de sa fiche. Un quai (bâtiment sans porte, `door: null`) se marche: il ne fait pas mur, et il passe avant les chemins et les rues peints dessus (`ARBRES.sousQuai`); une grille, un mur ou l'eau qu'il porte restent. La grille vaut si le pied entier tient dans sa fonte (taille au manifeste des décors: pour un arbre d'une case, à 0,4 m du tronc au plus sur chaque axe; un gros arbre n'y tient pas). Les clôtures, murets, palissades et portillons (liste `ARBRES.clotures`) et les meubles traversables sont jugés sur la taille de leur modèle, les autres sur les cases de leur fiche. Ne gênent pas un pied: la grille d'arbre, les fleurs (`ARBRES.fleurs`) et tout modèle de moins de 0,4 m de haut. La sortie texte nomme la règle sur chaque ligne.

Une incohérence voulue s'écrit dans `donnees-src/lieux/<lieu>/plan/dehors/exceptions.json` (fichier facultatif). Elle ne vaut que pour la règle qu'elle nomme, pour cet arbre, à cette place et pour cette faute (le texte du diagnostic, recopié de la sortie): l'arbre déplacé ou une autre faute la font tomber. Sa raison est obligatoire, et une exception qui ne sert plus sort en alerte:

```json
{
  "schema": 1,
  "exceptions": [
    {
      "regle": "arbre-pave",
      "sujet": "<id de l'arbre>",
      "place": [12.5, 40.5],
      "faute": "sur pavé (place), sans grille ni îlot de terre",
      "raison": "pourquoi c'est voulu"
    }
  ]
}
```

Mon arbre sort en alerte `arbre-pave`, que faire (jamais dans `carte.json`, qui est fabriqué):

1. Relever son identifiant, sa place `(x; y)` et son lieu dans la sortie de `pnpm coherence <lieu>`.
2. À Hautefonte, poser une grille centrée sur le tronc: `pnpm atelier poser <id-grille> grille-d-arbre --dans hautefonte --x <x> --y <y> --libre --pourquoi "..."`. La grille est réservée à ce lot: `pnpm lieu` la refuse à Aubrune et à Combe-Veilleuse.
3. Ailleurs, dessiner un îlot: à la fin de `parcelles` dans `plan/dehors/sols.json`, `{ "nom": "...", "rect": [...], "couleur": "#77aa55", "nature": "..." }` (`nom` et `couleur` sont obligatoires). Le `rect`, en mètres entiers, se centre sur le tronc: `[x0, y0, ceil(x + 0,4) - x0, ceil(y + 0,4) - y0]` avec `x0 = floor(x - 0,4)` et `y0 = floor(y - 0,4)` (1 x 1 pour un arbre au milieu de sa case). Il est d'une nature de terre **déjà portée par une autre parcelle du lieu** (Aubrune `cour`, Combe-Veilleuse `chemin`, Hautefonte `cour`). Une nature neuve aux parcelles cesse d'être repeignable dans tout le lieu (`lieu/assembler.ts`): `herbe-rase` à Aubrune rendrait à l'herbe des jardins, de la grève et de la friche. Une parcelle `herbe` prend le sol de sa zone (bon là où ce sol est de la terre). `rects` et `taches` ne couvrent ni une place ni un trottoir.
4. Grille ou îlot ne doivent mordre ni la chaussée ni les rails. Un îlot ne recouvre ni un meuble ni un repère posé: regarder `pnpm atelier objets <lieu> --pres <x>,<y>,3` et `plan/dehors/reperes.json`; s'il en recouvrirait un, ne pas poser l'îlot et le signaler au plan (déplacer l'arbre ou l'objet). Une parcelle ne couvre pas non plus la plateforme d'un quai (le quai passe avant elle): l'alerte y resterait.
5. Comparer les sols de la carte avant et après (seules les cases de la parcelle changent), regarder (`pnpm atelier comparer` puis `enregistrer` pour la grille; `pnpm lieu <lieu>` puis `pnpm atelier voir <lieu>` pour l'îlot), relancer `pnpm coherence <lieu>`.

**Les portes des bâtiments** (`lieu/coherence-portes.ts`, réglage `portes_dehors` de `donnees-src/pose/regles.json`, essai `tests/coherence-portes.test.ts`). Les mêmes commandes, clé `portes` en JSON. Règle `porte-batiment`: rien de posé au sol sur la case d'arrivée d'une porte ni dans la bande devant elle (`portes.degagement`), dans le sens où elle regarde. Alerte pour l'instant, erreur quand le relevé `docs/jeux/jeu-1/refonte/portes-degagees.md` sera à zéro. Un objet accroché au mur le dit dans la fiche de son meuble (`placement`: une famille au mur, `mural`, ou `support: "wall"`); un cas voulu s'accepte dans le même `exceptions.json` que les arbres. Limite: une seule porte par bâtiment, celle du plan (pas les `porte-service` des fiches de bâtiment).

**Les autres abords** (`lieu/coherence-abords.ts`, réglage `abords_dehors`, essai `tests/coherence-abords.test.ts`), même sortie, mêmes exceptions, en alerte: `vitrine` (un objet plus haut que l'appui d'une ouverture vitrée, devant elle; les ouvertures viennent de `assets/lieux/<lieu>/batiments/batiments.json`, et, pour les immeubles de ville, du calcul du rendu, par `lieu/travees.ts`; devant une devanture de ville, les familles de pose de `devanture.commerce` sont admises sous l'enseigne; un lieu sans manifeste ni immeuble de ville n'est pas jugé), `debouche` (au bout d'un passage piéton, dans un lieu à trottoirs), `axe-de-chemin` (là où un chemin entre sur une `place`).

`changer-type.ts`: remplace la fiche d'un meuble déjà posé dans la source d'un plan, sans toucher à sa place, son sens ni son « pourquoi » (l'Atelier ne sait pas encore le faire). Recette:

1. Choisir une fiche de même emprise (`pnpm atelier catalogue --fiche <type>`).
2. Essai à blanc: `node outils/changer-type.ts <lieu> <id>=<type> [<id>=<type>...]` dit ce qui changerait; une fiche inconnue, un meuble introuvable ou une emprise différente arrête tout; il prévient si la ligne sort de `dessiner_plan.py` ou si le type annonce une vitrine.
3. `--ecrire` écrit, puis `pnpm lieu <lieu>` refabrique et contrôle, et on regarde la planche de l'endroit.

`plan-vers-lieu.ts`: du plan composé (`plan.json`) à la carte brute d'un grand lieu (ADR 0022); c'est une étape de `pnpm lieu`, qui l'appelle en mémoire. Seul: `node outils/plan-vers-lieu.ts <plan.json> <carte.json> [--lieu <id>] [--annexe <m>]`. Il écrit les collisions, le terrain, les zones, les verrous, le graphe des chemins, les repères, les points d'intérêt et les bâtiments, puis affiche son relevé: fuites vers une zone fermée, nœuds coupés, nœuds sur une case pleine. La carte produite ne se retouche pas à la main: on corrige le plan et on relance `pnpm lieu`. Testé par `tests/grands-lieux.test.ts` sur le plan d'Aubrune.

`atelier/`: l'Atelier (`pnpm atelier <commande>`), pour voir le jeu en vrai avant de placer quoi que ce soit: une image du vrai moteur et un diagnostic par commande (caméra du jeu, plan à l'échelle, orbite, hauteur d'œil, calques, personnages témoins, opérations en mémoire). Une session (Vite et Chromium) reste ouverte dans `.atelier/`, ignoré par git. Commandes, exemples et ajout d'un calque: `atelier/README.md`. Essai de bout en bout: `pnpm atelier:essai`.

`mesure-rendu/`: le banc des retouches de coût du rendu (`node outils/mesure-rendu/banc.ts images <dossier>`, `arrivee`, `sortie`, `fuites`; `duo-python outils/mesure-rendu/comparer.py <avant> <apres>`). Images de l'Atelier reproductibles au point près (vent figé), points calculés, triangles et appels du vrai moteur, plus longue image. Vues fixes: `vues.ts`. Prendre les images d'avant dans une copie du dépôt (`git worktree`) avant de retoucher.

`analyser.ts` et `analyse/`: l'analyse statique des quêtes (outil E1 de l'Atelier), sans partie lancée. Recette:

1. `pnpm analyser quetes <lieu> [quête]`: constats par gravité (erreur, alerte, info), chacun avec quoi, pourquoi et comment corriger, puis le bilan par règle.
2. `--json` pour l'Atelier; `--releve` réécrit la partie produite de `docs/jeux/jeu-1/refonte/analyse-quetes-<lieu>.md` (l'en-tête écrit à la main reste); `--strict` sort en code 1 s'il reste une erreur.
3. Règles, gravités (suite principale, puis le reste), horizon et seuils des repères: `donnees-src/analyse/regles.json`.
4. Les jours sont au plus tôt, calculés deux fois: au vrai calendrier, puis saisons et météo toujours favorables; l'écart entre les deux donne la règle `saison`.
5. Ajouter une règle: son identifiant dans `analyse/regles.ts` et `regles.json`, sa fonction dans `analyse/controles.ts`, son cas fautif et son cas sain dans `tests/analyse-quetes.test.ts`.
6. Un type de condition ou d'effet nouveau: le compilateur l'exige dans les `switch` de `analyse/chronologie.ts` (dater) et `analyse/controles.ts` (dire).
7. Modules: `chronologie.ts` (jours au plus tôt, sources des objets), `acces.ts` (à pied, verrous), `controles.ts` (règles), `releve.ts` (texte, JSON, Markdown), `crochets.ts` (Node charge le code du jeu tel quel).
8. Limites (jours optimistes, conditions supposées favorables, poches): en tête du relevé d'Aubrune.
