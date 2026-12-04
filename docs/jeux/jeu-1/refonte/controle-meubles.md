# Contrôle des fiches de meubles: relevé

Relevé du 2026-12-04, outil C2 de l'Atelier (`docs/production/atelier.md`). Il dit, pour chacune des fiches de `games/la-petite-ligne-2/donnees/commun/meubles/`, ce qui est faux à l'œil: un modèle plus grand que sa place, une assise à la hauteur d'un plateau, un baquet grand comme une baignoire. **Rien n'est corrigé ici**: ce relevé sert d'entrée à la revue (artiste 3D pour les modèles, level designer et game designer pour les fiches).

## Comment le lire

- **Erreur**: une incohérence qui se voit ou se subit en jeu (un personnage assis sur une table, un objet qui flotte au bord d'un plateau). **Alerte**: à regarder, souvent un choix à confirmer (un poêle plus haut qu'une porte parce que son tuyau monte au plafond).
- Les mesures sont celles du modèle livré (`assets/commun/decors/decors.json`: largeur le long de la façade, profondeur, hauteur). L'assise est celle que le rendu donne au personnage: celle de la fiche, sinon celle mesurée sur le modèle, sinon le dessus du modèle.
- Les plages (hauteur d'assise de 0,35 à 0,6 m, porte de 2,1 m, plafond de 2,6 m, mesures par famille et par nom) sont dans `games/la-petite-ligne-2/donnees-src/pose/mesures.json`: une plage se règle là, jamais dans le code.
- Voir un meuble avant d'en juger: `pnpm atelier catalogue --fiche <identifiant>` (dessus, face, profil, caméra du jeu, témoins assis ou debout, règles graduées). Toute une famille: `pnpm atelier catalogue --famille <famille>`.
- Refaire ce relevé: `pnpm atelier catalogue --releve` (dans `games/la-petite-ligne-2`). À l'écran seulement: `pnpm atelier catalogue --controle`.

## Ce qu'il faut retenir

- **La table à manger** (`table-a-manger`, 9 poses) porte une brique `sit` sans hauteur: le personnage s'assoit sur le plateau, à 0,75 m. C'est le cas vu par le client en séance; la planche du catalogue le montre (témoin assis sur la table).
- **Le baquet** (`baquet`, `baquet-de-lessive`) utilise le modèle de la baignoire sur pieds (`tub`, 1,5 m de long, 0,8 m de haut): un baquet tient dans un mètre et reste sous le genou. Il lui faut son propre modèle, pas une autre fiche.
- **L'étagère garnie** (`etagere-murale`, 18 poses) déclare un plateau de 0,9 m de profondeur sur un modèle de 22 cm: ce qu'on y pose au fond flotte devant le mur.
- **Douze fiches sans modèle**, dont dix fiches d'essai (`-essai`, gardées pour les tests) et deux du jeu: `nichoir` et `porte` (posée d'office aux seuils, jamais dessinée seule). Le nichoir est le seul vrai manque.
- Les étagères miel et sauge (famille armoire, 1,72 m) ne sont pas déclarées hautes: le contrôle de cohérence les laisserait devant une fenêtre.

## Limites de ce relevé

- La place du bassin d'un personnage assis (le rendu l'avance pour que les genoux arrivent au bord) n'est pas calculée ici: un personnage assis à côté de son siège se voit sur la planche du catalogue, pas dans ce relevé.
- Les modèles d'arbres, de murs et d'objets posés débordent de leur case par nature: la règle `deborde-emprise` ne les regarde pas (`debordAdmis` des plages).

<!-- relevé produit par pnpm atelier catalogue --releve: début (ne pas retoucher à la main) -->

Relevé produit par `pnpm atelier catalogue --releve`: 146 fiches, **18 erreurs**, **4 alertes**, sur 20 meubles.

| Règle | Gravité | Constats | Ce qu’elle vérifie |
|---|---|---|---|
| `sans-modele` | erreur | 12 | la fiche nomme un modèle absent du manifeste des décors: le jeu dessine une forme provisoire |
| `deborde-emprise` | erreur | 0 | le modèle dépasse son emprise déclarée (on le traverse ou il chevauche ses voisins) |
| `emprise-vide` | alerte | 0 | sur un côté de deux cases ou plus, le modèle occupe moins que la part « remplissage » de l'emprise |
| `assise-hauteur` | erreur | 2 | la hauteur d'assise est hors de la plage humaine |
| `assise-hors-modele` | erreur | 0 | l'assise tombe hors du modèle: plus haut que lui, devant son bord ou à côté de lui |
| `assise-famille` | erreur | 1 | brique « sit » sur un meuble dont la famille de pose n'est pas un siège |
| `siege-sans-assise` | alerte | 0 | meuble de la famille des sièges sans brique « sit » |
| `couchage-famille` | alerte | 0 | brique « sleep » hors de la famille des lits, ou lit sans brique « sleep » |
| `plateau-trop-haut` | erreur | 0 | plateau déclaré plus haut que le modèle: ce qu'on y pose flotte |
| `plateau-trop-grand` | erreur | 1 | plateau déclaré plus large ou plus profond que le modèle: ce qu'on pose au bord flotte |
| `taille-famille` | erreur | 0 | mesures du modèle invraisemblables pour sa famille, à côté d'un humain |
| `taille-nom` | erreur | 2 | mesures du modèle invraisemblables pour ce qu'il est (son nom) |
| `haut-porte` | alerte | 2 | meuble « haut » plus haut qu'une porte: il ne passerait pas et masque le linteau |
| `sous-plafond` | erreur | 0 | meuble d'intérieur plus haut que le plafond |
| `haut-non-declare` | alerte | 2 | meuble d'intérieur plus haut que « seuilHaut » sans le drapeau « tall » de sa règle de pose |

## Par meuble (les plus faux d’abord)

### `table-a-manger` (Table à manger)

Famille table, modèle `table-farm` (1,41 x 0,8 x 0,75), emprise 2 x 1, 9 pose(s) dans Aubrune.

- erreur `assise-hauteur`: assise à 0,75 m (le dessus du modèle, faute d’assise mesurée), hors de 0,35 à 0,6 m
- erreur `assise-famille`: brique « sit » sur un meuble de la famille « table »: on s'assoit dessus à 0,75 m

### `chaise-essai` (Chaise paillée)

Famille siege, modèle `chaise-essai` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « chaise-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)
- erreur `assise-hauteur`: assise à 0,9 m (provisoire), hors de 0,35 à 0,6 m

### `etagere-murale` (Étagère garnie)

Famille mural, modèle `wall-shelf` (0,84 x 0,22 x 1,72), emprise 1 x 1, 18 pose(s) dans Aubrune.

- erreur `plateau-trop-grand`: plateau plus grand que le modèle: profondeur 0,9 m pour 0,22 m

### `baquet` (Baquet)

Famille toilette, modèle `tub` (1,5 x 0,72 x 0,81), emprise 2 x 1, 1 pose(s) dans Aubrune.

- erreur `taille-nom`: « baquet » (un baquet (toilette, lessive): une cuve de bois d'un mètre au plus, sous le genou): haut de 0,81 m (47 % d'un humain de 1,7 m) pour 0,25 à 0,6 m, long de 1,5 m pour 0,5 à 1 m

### `baquet-de-lessive` (Baquet de lessive)

Famille toilette, modèle `tub` (1,5 x 0,72 x 0,81), emprise 2 x 1, 1 pose(s) dans Aubrune.

- erreur `taille-nom`: « baquet » (un baquet (toilette, lessive): une cuve de bois d'un mètre au plus, sous le genou): haut de 0,81 m (47 % d'un humain de 1,7 m) pour 0,25 à 0,6 m, long de 1,5 m pour 0,5 à 1 m

### `table-essai` (Table de ferme)

Famille table, modèle `table-essai` (sans modèle), emprise 2 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « table-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `buffet-essai` (Buffet bas)

Famille coffre, modèle `buffet-essai` (sans modèle), emprise 2 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « buffet-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `coffre-deco-essai` (Coffre de chêne)

Famille coffre, modèle `coffre-deco-essai` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « coffre-deco-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `lit-double-essai` (Lit double)

Famille lit, modèle `lit-double-essai` (sans modèle), emprise 2 x 2, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « lit-double-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `baquet-essai` (Baquet)

Famille toilette, modèle `baquet-essai` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « baquet-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `cadre-essai` (Cadre du quai)

Famille mural, modèle `cadre-essai` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « cadre-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `lampe-essai` (Lampe à pétrole)

Famille objet-pose, modèle `lampe-essai` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « lampe-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `tapis-essai` (Tapis tressé)

Famille tapis, modèle `tapis-essai` (sans modèle), emprise 2 x 2, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « tapis-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `porte` (Porte)

Famille structure, modèle `porte` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « porte » absent du manifeste des décors: forme provisoire en jeu

### `nichoir` (Nichoir)

Famille exterieur, modèle `nichoir` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « nichoir » absent du manifeste des décors: forme provisoire en jeu

### `pot-de-fleurs-essai` (Pot de fleurs)

Famille exterieur, modèle `pot-de-fleurs-essai` (sans modèle), emprise 1 x 1, 0 pose(s) dans Aubrune.

- erreur `sans-modele`: modèle « pot-de-fleurs-essai » absent du manifeste des décors: forme provisoire en jeu (fiche d’essai)

### `poele` (Poêle à bois)

Famille chauffage, modèle `wood-stove` (0,56 x 0,77 x 2,42), emprise 1 x 1, 3 pose(s) dans Aubrune.

- alerte `haut-porte`: meuble haut de 2,42 m, plus qu'une porte (2,1 m)

### `vaisselier` (Vaisselier)

Famille armoire, modèle `dresser` (1,38 x 0,5 x 2,1), emprise 2 x 1, 1 pose(s) dans Aubrune.

- alerte `haut-porte`: meuble haut de 2,1 m, plus qu'une porte (2,1 m)

### `etagere-miel` (Étagère miel)

Famille armoire, modèle `wall-shelf` (0,84 x 0,22 x 1,72), emprise 1 x 1, 0 pose(s) dans Aubrune.

- alerte `haut-non-declare`: haut de 1,72 m (101 % d'un humain de 1,7 m) sans « tall »: le contrôle le laisse devant une fenêtre

### `etagere-sauge` (Étagère sauge)

Famille armoire, modèle `wall-shelf` (0,84 x 0,22 x 1,72), emprise 1 x 1, 0 pose(s) dans Aubrune.

- alerte `haut-non-declare`: haut de 1,72 m (101 % d'un humain de 1,7 m) sans « tall »: le contrôle le laisse devant une fenêtre

<!-- relevé produit par pnpm atelier catalogue --releve: fin -->
