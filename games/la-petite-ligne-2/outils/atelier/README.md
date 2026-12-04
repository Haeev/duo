# L'Atelier: voir le jeu en vrai pour placer juste

Outils A1 et A2 de `docs/production/atelier.md`. Une commande, une image du **vrai moteur** (style encre, mêmes modèles, mêmes lumières) et un diagnostic, en une à deux secondes. Rien n'est livré dans le jeu: la page `atelier.html` n'est servie que par `vite` en développement, `pnpm build` ne la fabrique pas.

| Morceau     | Où                             | Rôle                                                                               |
| ----------- | ------------------------------ | ---------------------------------------------------------------------------------- |
| Page (A1)   | `atelier.html`, `src/atelier/` | moteur, caméras, calques, témoins, opérations en mémoire, API `window.atelier`     |
| Pilote (A2) | `outils/atelier/pilote.ts`     | la commande `pnpm atelier`: traduit une ligne en appels de l'API                   |
| Session     | `outils/atelier/serveur.ts`    | Vite et Chromium sans fenêtre gardés ouverts derrière un serveur local (127.0.0.1) |
| Essai       | `outils/atelier/essai.ts`      | `pnpm atelier:essai`: bout en bout, une quinzaine de secondes                      |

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
pnpm atelier temoin <espace> debout x,y [cap] | assis <objet> [place] | couche <objet> [place] | range
pnpm atelier etat | page [espace] | arreter | aide
```

- **Session**: la première commande la lance (environ 7 s), les suivantes la réutilisent. Elle s'éteint seule après 30 minutes sans appel (`ATELIER_VEILLE_MIN`), ou par `pnpm atelier arreter`. Son état (port, pid, journal, images) vit dans `.atelier/` du paquet, ignoré par git: chaque arbre de travail a donc sa session, sans collision. `ATELIER_DOSSIER` déplace ce dossier.
- **Sorties**: du JSON compact sur une ligne (`image` est un chemin absolu), sauf `objets` (texte à tabulations, `--json` pour du JSON) et `aide`. Codes de sortie: 0 réussi, 1 refusé par l'Atelier (lieu inconnu, opération impossible), 2 commande mal écrite, 3 session en panne.
- **Sans mémoire cachée**: `voir` et `planche` repartent toujours du moment par défaut (jour 1, printemps, midi, temps clair, acte 1) et des options de la ligne. Seuls restent d'une commande à l'autre les témoins posés et les opérations en mémoire.
- **Repère**: un intérieur ouvert se lit dans ses propres coordonnées (celles de son fichier), un lieu dans celles de sa carte. x vers l'est, y vers le sud, en mètres. Rotation: 0 façade au sud, 1 à l'est, 2 au nord, 3 à l'ouest.
- **Sources modifiées**: quand un fichier de `src/` ou de `donnees/` change, la vue suivante recharge la page et rejoue les opérations, l'espace ouvert et les témoins.

### Caméras (`--vue`)

| Vue      | Ce qu'elle montre                                                                                                         |
| -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `jeu`    | la caméra du jeu, à l'identique (plongée, cap, largeur de 18 m)                                                           |
| `dessus` | plan orthographique à l'échelle, nord en haut; `--largeur` fixe les mètres en travers de l'image                          |
| `libre`  | orbite: `--lacet` (cap, degrés), `--hauteur` (plongée, degrés), `--largeur`                                               |
| `oeil`   | élévation à hauteur d'œil (1,55 m debout, hauteur de l'assise plus 0,72 m assis), `--temoin 0` pour le regard d'un témoin |

Le rendu encre est orthographique: la vue `oeil` est une élévation, pas une perspective.

### Calques (`--calques a,b,c`)

`grille` (1 m, coordonnées), `emprises` (identifiant et flèche vers la façade), `collisions`, `marche` (cases où l'on arrive à pied), `pose` (cases où `placementRefusal` accepte le meuble de `--pose`, raison du refus sinon), `portes` (et leur dégagement), `assises` (sièges et lits, hauteur d'assise), `portees` (portée des actions), `points` (points nommés), `reperes` (marqueurs de quête), `zones`, `chemins`, `verrous`, `batiments`, `habitants` (à l'heure choisie), `echelle` (silhouette de 1,75 m), `selection`, `cartouche` (lieu, moment, vue, barre d'échelle). Chaque calque rend aussi ses compteurs et ses alertes dans `diagnostic.calques`. Défaut: `cartouche`; `--calques aucun` pour l'image nue.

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
pnpm atelier operations        # la liste à confier à l'outil d'enregistrement (A3)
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
  | { op: 'poser'; id; type; x; y; rotation?; pourquoi?; sur?; groupe?; interieur?; lieu? }
  | { op: 'deplacer'; id; x?; y?; dx?; dy?; rotation?; lieu? }
  | { op: 'tourner'; id; rotation?; quarts?; lieu? }
  | { op: 'retirer'; id; lieu? };
```

`atelier.operations()` (`pnpm atelier operations`) rend la liste **résolue**, sérialisable en JSON, qui est la frontière avec l'enregistrement dans les sources (outil A3, autre mission): chaque entrée nomme son `fichier` (relatif à `donnees/`, par exemple `lieux/aubrune/interieurs/maison-rdc.json`), sa `liste` (`objects` ou `furnished`), l'`id` et l'`index` de l'objet, et les coordonnées dans le repère de ce fichier. Types complets: `src/atelier/types.ts` (`Operation`, `SourceOperation`, `ApplyReport`).

## La page, à la main

`pnpm atelier page maison-rdc` donne l'adresse à ouvrir dans un navigateur (ou `pnpm dev` puis `/atelier.html?lieu=maison-rdc`). Panneau à droite: lieu, moment, caméra, calques. Souris: glisser pour déplacer, majuscule et glisser pour tourner, molette pour zoomer, clic pour la fiche d'un objet. La console expose `window.atelier` (`ouvrir`, `camera`, `calques`, `temoin`, `selection`, `objets`, `appliquer`, `operations`, `voir`, `planche`, `pret`).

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

| Commande                                                          | Durée             |
| ----------------------------------------------------------------- | ----------------- |
| `voir` d'un intérieur (jeu, dessus avec 5 calques, libre, œil)    | 0,4 à 0,6 s       |
| `voir aubrune` (jeu, midi)                                        | 1,0 s             |
| `voir aubrune --heure 22:00`                                      | 1,4 s             |
| `voir aubrune --vue dessus --largeur 60` avec emprises et chemins | 1,2 s             |
| `planche` d'un intérieur                                          | 1,3 s             |
| `planche` du dehors (`--rayon 12`)                                | 3,9 s             |
| `objets`                                                          | 0,1 s             |
| `appliquer` (une opération), puis la vue suivante                 | 0,2 s, puis 0,8 s |

Lancer par `pnpm` ajoute environ 0,4 s (`node outils/atelier/pilote.ts ...` l'évite). La première vue d'une session compile les programmes de l'encre: 2 à 3 s. En 1920x1080: 1,2 s dedans, 3 s dehors.

## Limites connues

- Pas d'enregistrement dans les sources (outil A3).
- Les actes sont approchés: les lignes principales des actes passés sont tenues pour finies, sans les choix des joueurs.
- Les habitants ne sont dans la scène qu'avec le calque `habitants`.
- Dehors, les vues `oeil` et les vues libres très basses ne chargent le sol qu'à 28 m.
- Le calque `pose` coûte plusieurs secondes la première fois dans un logement (il essaie chaque case avec la vraie règle du jeu), puis il est gardé tant que la pièce et le moment ne changent pas.
