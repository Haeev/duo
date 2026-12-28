# Revue visuelle de la Gare de Hautefonte, 28 décembre 2026

> Gravités révisées après contre-expertise: voir la section en fin de rapport et `synthese.md`.

Directeur artistique, regard indépendant sur le commit 149cb03. Rien n'a été posé ni corrigé. Images de l'Atelier (vrai rendu), jour 1, printemps, temps clair, 1536 x 864, caméra du jeu à 18 m sauf mention. Entre crochets: le numéro de l'image dans `images/visuel-NN-...webp` (tableau en fin de rapport). Coordonnées du lieu en mètres (x vers l'est, y vers le sud).

## Verdict

**1 bloquant, 12 importants, 10 mineurs.** À la pointe, la place de la Gare fait grande ville. Le reste de la zone, pas encore: on n'y voit ni tram, ni hall de gare, les chaussées sont nues et la foule n'a qu'une silhouette. Un défaut du moteur fait en plus disparaître des immeubles entiers, dont la brasserie quand on arrive de la place: à corriger avant de montrer la zone au client.

## Bloquant

### V01. Des immeubles entiers manquent à l'écran, puis surgissent quand on approche

- **Images**: [01] en haut à droite, la Brasserie du Terminus est absente: sol nu, ses deux lanternes flottent, son paillasson est posé devant rien. [02] même cible, même heure, après être passé devant la porte: la façade est là. Même paire rue des Aiguilleurs: [03] sans l'immeuble, [04] avec.
- **Objets**: `brasserie` (rect 146,76,30,28), cible 138,88; `g-aiguilleurs-e-o` (rect 54,63,9,61), cible 48,118.
- **Cause, lue dans le code**: un immeuble est rangé dans la seule tuile de 32 m qui contient son **centre** (`buildingsByTile`, `terrain-rendu.ts`). Cette tuile se charge à 18,4 m du joueur environ (rayon de vue 10,4 m + `loadMargin` 8 m) et se décharge à 42 m. Un immeuble long peut donc être dans le cadre alors que sa tuile ne l'est pas. Le centre de la brasserie (161; 90) est dans la tuile qui commence en x 160: elle ne se charge qu'à partir de x 141,6, à 4,4 m de la façade.
- **Pourquoi c'est faux**: ce n'est pas un défaut de l'Atelier, qui attend la fin des chargements et utilise le même anneau de tuiles que le jeu. En venant de la place pour la première fois, le joueur voit la brasserie apparaître d'un coup.
- **Autres immeubles exposés** (calcul sur les façades sud et ouest, jusqu'à 8 m devant): `g-aiguilleurs-o-e`, `g-aiguilleurs-o-o`, `siege`, `rampe-tram`, `g-aiguilleurs-e-s`, `g-terminus-2-n`. Non regardés un par un.
- **Correction**: charger un immeuble dès que son **emprise** touche le disque de chargement (liste des tuiles touchées, construit une seule fois), et non selon son centre. Test: pour chaque immeuble, un joueur posé à moins de 10 m de l'emprise doit l'avoir chargé.
- **Fichiers**: `src/rendu/lieu/terrain-rendu.ts`, `src/rendu/lieu/grand-lieu.ts`, `src/rendu/lieu/tuiles.ts`. **Taille**: vrai morceau.

## Important

### V02. La foule est un seul homme en manteau, chauve deux fois sur trois
- **Images**: [17] et [18] de près, [13], [14], [60] à la caméra du jeu.
- **Objet**: `crowdSilhouette` (une seule géométrie), `hatShare: 0.35`.
- **Pourquoi c'est faux**: sans chapeau, la tête est une boule de peau nue, sans cheveux ni visage. Ni femme, ni enfant, ni robe, ni bagage distinct. Seuls le teint, la teinte et la corpulence changent: on lit des figurines. `10-ressenti` prévoit 6 à 8 silhouettes.
- **Correction**: d'abord des cheveux pour toutes les têtes nues (petite tâche); puis 4 silhouettes au moins (robe ou jupe longue, manteau court, enfant, porteur de valise ou de cabas).
- **Fichiers**: `src/rendu/foule/silhouette.ts`, `src/rendu/foule/reglages.ts`. **Taille**: vrai morceau.

### V03. Pas de tram, et ses rails entrent dans une maison
- **Images**: [07] et [08]: la voie ouest bute sur une fenêtre, la voie est sur une porte de bois à deux battants. [10], [12]: un arrêt, des voyageurs, aucun véhicule ni fil.
- **Objet**: `rampe-tram` (200,36,8,41), voies `tram-ceinture` (x 206) et `tram-rapide` (x 202).
- **Pourquoi c'est faux**: aucun tram ne peut sortir d'une boîte de 3,8 m habillée en rez-de-chaussée d'immeuble. Le plan la déclare « volume plein en attendant le modèle de rampe »: le provisoire est connu, mais il se voit en plein à l'arrêt.
- **Correction**: une vraie rampe (deux murs de soutènement, chaussée inclinée, rails continus), puis une motrice qui passe à l'heure.
- **Fichiers**: `plan/dehors/batiments.json`, un modèle de rampe, un modèle de motrice, l'horaire. **Taille**: vrai morceau. En attendant: un mur de pierre avec deux portails sombres au droit des voies (petite tâche).

### V04. La tour de l'Horloge est un pilier aveugle
- **Images**: [06], quart haut gauche: 10 m de mur nu au bord du trottoir. [05]: fût lisse de 50 m sur un socle vide.
- **Objet**: `tour-horloge` (156,46,10,18), façade sud y 64.
- **Pourquoi c'est faux**: à la caméra du jeu, on ne verra jamais le cadran; le pied est la seule partie visible, et il n'a ni porte (le plan en déclare une en 161,64), ni soubassement, ni plaque. Le repère du quartier se lit comme un mur de hangar.
- **Correction**: porte de service avec marche, soubassement en bossage, meurtrières, plaque « Tour de l'Horloge », horloge basse à 5 m.
- **Fichiers**: gabarit `tour` dans `src/rendu/lieu/terrain-rendu.ts`. **Taille**: vrai morceau.

### V05. La Gare Centrale n'a pas de hall
- **Images**: [31], [32]: entre les deux ailes, une rue pavée de 8 m à ciel ouvert.
- **Objet**: « porche de la Gare » (117,36,8,14).
- **Pourquoi c'est faux**: `01-vision` promet une verrière immense et douze horloges; la foule sort d'un passage entre deux immeubles. Le plan déclare la verrière « attend son modèle ». Rien ne la remplace, pas même son ombre.
- **Correction**: une arche ou un linteau « Gare Centrale » entre les ailes, une horloge suspendue, un sol différent, et l'ombre des nervures de la verrière au sol (`10-ressenti`, section 2: on devine le toit sans le voir).
- **Fichiers**: `plan/dehors/batiments.json`, `plan/dehors/sols.json`, un modèle d'arche. **Taille**: vrai morceau.

### V06. Les bordures de trottoir se déchirent à presque tous les coins de rue
- **Images**: [20] bas: une bordure coupe le trottoir en travers. [03] à gauche: un petit L de pierre isolé. [23] à droite: une bordure s'arrête en plein trottoir. [40], [41] (vue de dessus): zigzags, coudes et presqu'îles.
- **Lieux**: 115,117; 43,118; 125,151; 176,109; 34 à 40, 45 à 52; aussi 121,145.
- **Pourquoi c'est faux**: une bordure sépare la chaussée du trottoir en ligne continue. Ici elle suit la rencontre de plusieurs bandes de chemin de largeurs différentes. La vue de dessus écarte l'effet de projection.
- **Correction**: calculer les trottoirs par soustraction (rue moins chaussée moins bâtiments), supprimer tout tronçon de moins de 2 m et tout tronçon qui ne borde pas une chaussée.
- **Fichiers**: `plan/dehors/chemins.json`, `plan/dehors/sols.json`, fabrication de la carte, `src/rendu/lieu/relief-sol.ts`. **Taille**: vrai morceau.

### V07. L'abri du tram tourne le dos au tram
- **Images**: [09]: la vitre du fond est côté voie, l'ouverture côté mur. [10] confirme.
- **Objet**: `ville-abri-arret` (209; 83,5), rotation 1 (est). La voie est à l'ouest (x 206). Le banc voisin `arret-banc` a la bonne rotation, 3.
- **Correction**: rotation 3, puis vérifier le recul par rapport au bord du quai.
- **Fichier**: `plan/dehors/mobilier.json`. **Taille**: petite tâche.

### V08. La Brasserie du Terminus ne porte pas son nom et sa porte est décalée
- **Images**: [26]: enseigne « CAFÉ » répétée quatre fois dans le cadre, « Terminus » nulle part. [27]: le paillasson est au pied gauche de l'arche, à 1,2 m environ de l'axe de la porte peinte.
- **Objet**: `brasserie`, `commerces: ["cafe"]`, porte (146; 90).
- **Pourquoi c'est faux**: c'est le commerce principal du chapitre, et on ne peut pas le distinguer d'un café ordinaire. Le joueur vise la porte peinte, l'entrée réelle est à côté.
- **Correction**: une devanture « brasserie » à une seule longue enseigne « BRASSERIE DU TERMINUS »; travée de porte calée sur la porte du plan.
- **Fichiers**: `src/rendu/lieu/devantures-peintes.ts`, `src/rendu/lieu/reglages-immeubles.ts`, `plan/dehors/batiments.json`. **Taille**: vrai morceau.

### V09. Rive ouest des rues: jusqu'à 38 % de l'écran en noir
- **Images**: [20]: immeuble effacé, façade fantôme et bande noire; 38 % des points sous 25 % de clarté, à midi. [34] consigne: 30 %. [37] en bas à droite.
- **Objet**: `g-lampisterie-o-e` vu depuis 115,5; 116; `gare-aile-ouest` depuis la consigne.
- **Pourquoi c'est faux**: le joueur reste lisible, mais la ville devient un trou noir dès qu'on marche du mauvais côté. `10-ressenti` prévoyait une coupe d'architecte au-dessus du rez-de-chaussée. Le fondu est un choix écrit dans le code; c'est son fond noir qui pose problème.
- **Correction**: garder un pied de mur de 0,5 m et remplir l'emprise d'un ton de pierre sombre hachuré, à la place du noir.
- **Fichiers**: `src/rendu/lieu/grand-lieu.ts`, `src/rendu/encre/matiere.ts`. **Taille**: vrai morceau.

### V10. Le centre de la place et l'arrêt du tram sont éteints le soir
- **Images**: [16] à 22 h 30: aucune lampe dans le cadre. [11] à 22 h 30: une fenêtre allumée au loin, rien sur le quai ni dans l'abri. [15] à 23 h 30.
- **Objets**: les réverbères de la place sont aux quatre coins (97,5 et 144,5; 65,5 et 102,5); aucun autour de l'arrêt entre y 77 et 98.
- **Pourquoi c'est faux**: la ville ne doit pas s'éteindre (`10-ressenti`, 1.6), et le tram roule jusqu'à 23 h. Le vide de 23 h est déclaré voulu, le noir de 22 h 30 à l'arrêt ne l'est pas.
- **Correction**: une lampe dans l'abri, un candélabre au bout sud du quai du tram, deux candélabres au terre-plein, de part et d'autre de l'allée et hors du couloir de foule.
- **Fichier**: `plan/dehors/mobilier.json`. **Taille**: petite tâche.

### V11. La brasserie est vide à midi
- **Images**: [43], [44] à 12 h 15, [45] à 19 h 30: huit tables, personne, pas même Léonce au calque des habitants, alors que la terrasse a ses clients [02].
- **Pourquoi c'est faux**: c'est l'heure de pointe. Les clients n'arrivent que pendant le service jouable, que l'Atelier ne montre pas; hors service, la salle est un décor. Le lot H0w l'annonce (« pas d'habitués assis »).
- **Correction**: faire asseoir des clients de décor en salle comme en terrasse, 8 à 14 à midi, sur des places que le service n'utilise pas ou qu'il remplace.
- **Fichiers**: `src/simulation/foule/terrasses.ts`, `src/rendu/foule/couche.ts`, `donnees-src/lieux/hautefonte/foule.json`. **Taille**: vrai morceau.

### V12. Le cinquième étage du siège est une ferme d'Aubrune
- **Images**: [53], [54], [55]: colombages, planches, lambris vert, rideaux rouges, coffre, poêle. À comparer au hall, [50].
- **Objet**: `siege-cinquieme`, `style: "aubrune"`.
- **Pourquoi c'est faux**: cinq étages au-dessus d'un hall de marbre, on change de région. Les bureaux presque vides sont voulus par l'histoire (une seule chose dans chacun); le style ne l'est pas.
- **Correction**: style `administration` décliné en étage pauvre (linoléum ou parquet à chevrons, peinture à deux tons, portes vitrées numérotées 501 à 511). Les numéros servent aussi à compter les portes.
- **Fichier**: `plan/interieurs/siege-cinquieme.json`, un style de pièce. **Taille**: petite tâche pour le style existant, vrai morceau avec les numéros.

### V13. Toutes les vitrines sont allumées à 22 h 30
- **Images**: [25]: horlogerie, mercerie et chapelier éclairés comme en plein service.
- **Objet**: `night: { closes: 1380 }`, une seule heure (23 h) pour toutes les vitrines.
- **Pourquoi c'est faux**: critère C6b, « une enseigne allumée, c'est un commerce ouvert ». Un chapelier n'est pas ouvert à cette heure. La brasserie ferme à 22 h dans sa fiche, mais ses lanternes disent 23 h.
- **Correction**: une heure de fermeture par genre (boutiques 19 h, tabac 21 h, café et brasserie 23 h), enseigne éteinte ensuite, quelques veilleuses. Accorder la fiche de la brasserie et le plan.
- **Fichiers**: `src/rendu/lieu/reglages-immeubles.ts`, `src/rendu/encre/matiere.ts`, `commerces/brasserie-du-terminus.json`. **Taille**: petite tâche.

## Mineur

- **V14. L'autorail mord le pilier de la grille.** [35], [36]: la caisse recouvre d'environ 15 cm le premier pilier (x 62,5, y 28,7) en entrant voie 9 bis. Reculer la grille de 0,3 m vers le quai. `plan/dehors/zones.json`. Petite tâche.
- **V15. L'étal de la lampisterie est une table nue.** [20] en bas: `etal-lampisterie` (114,5; 121) annonce des lampes en vente, il n'y en a aucune, ni à midi ni à 21 h. Poser 3 ou 4 lampes. `mobilier.json`. Petite tâche.
- **V16. Terrasses en meubles de ferme.** [28]: table à manger et chaises paillées sans rien dessus, alors que la salle a guéridons et chaises de bistrot [46]. Reprendre les modèles de la salle. `mobilier.json`. Petite tâche.
- **V17. Lanternes de la brasserie accrochées à une vitre et à un battant de porte.** [27]: `lanterne-brasserie-n` et `-s` (145,5; 88,5 et 92,5). Les caler sur les piédroits de l'arche, une fois V08 réglé. Petite tâche.
- **V18. Deux réverbères à 2 m l'un de l'autre.** [40]: `reverbere-rue-voyageurs-176-113` et `reverbere-rue-buffet-178-114`. En retirer un. Petite tâche.
- **V19. Aiguillage du dépôt en morceaux.** [39]: rails disjoints, bouts qui dépassent, angle cassé vers 207; 105; visible aussi en [38]. Tracer la branche en courbe continue. Vrai morceau.
- **V20. Vingt-sept fois le même fiacre.** [21], [23], [30], [42]: même caisse noire, même cheval brun, toujours à l'arrêt. Deux robes de cheval, deux couleurs de caisse, une charrette de livraison. Vrai morceau.
- **V21. Passants l'un dans l'autre.** [18] à gauche: deux corps confondus vers 119; 71 à 19 h 30; même paire en [60]. Écart minimal entre passants. `src/rendu/foule/evitement.ts`. Petite tâche.
- **V22. Le plan de l'étage flotte.** [56], [53]: `c5-plan` (2,5; 5,5) est accroché à un mur que la caméra coupe à 0,5 m: il tient en l'air. Le mettre sur chevalet. Petite tâche.
- **V23. Étal plein sans marchande.** [38] à midi passé, et à 22 h 30 sur la même vue: les quatre-saisons ferment à 12 h, l'étal reste garni toute la nuit. Bâche après la fermeture. Petite tâche.

## « Le chapitre deux est une métropole et doit se ressentir comme telle »: est-ce le cas ?

**Pas encore: oui sur la place de la Gare aux heures de pointe et dans le hall du siège, non dans les rues, sur les quais et à l'arrêt du tram.**

### Face à Aubrune

| Vue équivalente | Aubrune | Hautefonte | Lecture |
|---|---|---|---|
| Rue, 12 h 15 | [57] toit entier, herbe, eau, 0 passant | [21] façades coupées par le cadre, vitrines, terrasse, fiacre, 7 passants environ | Le contraste marche: on a changé d'échelle |
| Quai, 12 h 15 et pointe | [58] quai garni: banc, lanternes, panneaux, guirlande, aiguillage | [33] à 8 h 15: 3 passants, une ardoise, un immense dallage | Le bourg paraît plus vivant que la grande gare |
| Rue, 22 h 30 | [59] 3 fenêtres et 2 lampes, chaleureux | [25] trois vitrines et une façade allumées; [11] une seule fenêtre | Oui rue de la Lampisterie, non à l'arrêt |

### Ce qui y contribue

- **La foule de pointe** [13]: environ 18 personnes à 8 h 15, en flux, avec de longues ombres. La courbe existe: environ 11 à 10 h 30, 18 à 12 h 15 [14], 0 à 23 h 30 [15].
- **Les façades coupées par le cadre** [26], [22]: on ne voit plus les toits en face de soi, la ville dépasse.
- **Les devantures peintes** [25], [21]: lisibles, variées, bien orthographiées et dans le bon sens partout où je les ai lues.
- **Le crépuscule devant la brasserie** [26]: la meilleure image du lot.
- **Le hall du siège** [50], [52]: marbre, colonnes, guichets, horloge; c'est une administration de capitale.

### Ce qui le casse

- **Rien ne roule** [10], [12], [42]: ni tram, ni voiture en marche. Tous les fiacres sont garés.
- **Des chaussées de 8 à 14 m nues** [22], [37], [38]: le pavé gris prend l'essentiel du cadre.
- **La gare n'a pas de hall** [31], [32] et son quai est désert à la pointe [33].
- **Une foule clonée** [17].
- **Des intérieurs publics sans public** [43], [50]: une brasserie vide à midi, Prudence seule dans la salle des pas perdus à 10 h 30.

### Critères de `10-ressenti` mesurables ici

Comptages à l'œil, à une ou deux personnes près.

| Critère | Relevé | Résultat |
|---|---|---|
| C1 toits jamais visibles en face | vrai en [21], [22], [26] | tenu |
| C2 sol non minéral sous 5 % | aucune herbe dans les rues regardées; sable au terre-plein de la place | tenu dans les rues, pas au centre de la place |
| C2b 6 objets de rue au moins | [22] 1 à 2; [37] 0 à 1; [21] 6 ou plus | tenu devant le café seulement |
| C3 passants, 18 à 28 à la pointe | place 18; arrêt 8 à 10; quai 9: 3 | tenu sur la place seulement |
| C4 véhicules en mouvement | aucun sur les images de la place; aucun modèle de tram trouvé dans le jeu | manqué |
| C5 rapport pointe sur nuit de 5 | 18 contre 0 | tenu |
| C6 sources à 22 h (seuil des Arcades: 25) | [25] une douzaine; [11] 1 | loin du seuil |
| C6b enseigne allumée, commerce fermé | [25] | manqué (V13) |
| L1, L2 joueurs dans la foule | [19] témoins repérables en couleur; en gris, le joueur à l'ombre se confond avec les passants | à refaire avec anneaux et écussons, absents de l'Atelier |

### Les cinq changements qui rapporteraient le plus

1. **Un tram qui passe** et une vraie rampe (V03). C'est le signe le plus fort à cette caméra, et l'arrêt l'attend déjà.
2. **Une foule variée** (V02), étendue au quai 9, à l'arrêt et aux intérieurs (V11).
3. **Des chaussées vivantes**: 2 ou 3 véhicules qui roulent rue du Terminus, boulevard et Lampisterie, avec des variantes (V20).
4. **Une gare qui dit « gare »**: arche, horloges, ombre de la verrière sur le porche et le quai 9 (V05).
5. **Une nuit constellée**: lampes à l'arrêt et au centre de la place, vitrines qui s'éteignent à leur heure (V10, V13).

V01 passe avant ces cinq: sans lui, la ville disparaît par morceaux.

## Cadres vides

Surface: estimation à l'œil du plus grand morceau de sol sans objet ni passant, sur les 240 m² environ du cadre.

| Cible | Heure | Image | Vide | Cause | Proposition | Déclaré voulu ? |
|---|---|---|---|---|---|---|
| 125; 29, quai 9 | 8:15 | [33] | 150 m² | quai de 14 m de large, foule absente | flot descendant de la rame, chariots, malles, kiosque à sandwichs, panneau des départs | non |
| 121; 131, Lampisterie et Terminus | 12:15 | [22] | 130 m² | chaussée de 8 m, meubles d'un seul côté | charrette qui livre, vélo, passage piéton | non |
| 90; 140, rue du Terminus | 12:15 | [37] | 170 m² | carrefour sans rien, rive sud cachée | véhicule en marche, refuge avec colonne, triporteur | non (le carrefour voulu est celui du boulevard, x 191 à 205) |
| 104; 58, parvis ouest | 12:15 | [29] | 140 m² | une seule colonne au milieu | porteurs et bagages, cireur, file de la consigne | non |
| 208; 108, devant le dépôt | 12:15 | [38] | 130 m² | voie de tram sans tram, trottoir du dépôt peu garni | tram à demi sorti de la halle, deux ouvriers | en partie (chaussée du tram) |
| 48; 118, rue des Aiguilleurs | 12:15 | [04] | 120 m² | chaussée nue, aucun passant | le rempailleur au travail près de ses deux chaises, livreur | non pour la chaussée; oui pour la rive ouest cachée |
| 121; 72, place | 23:30 | [15] | tout le cadre | heure | rien, sauf un réverbère visible (V10) | oui (ville après 23 h, couloir du porche) |
| 121; 82, centre de la place | 22:30 | [16] | 200 m² | foule partie, aucune lampe | deux candélabres, un veilleur | oui pour l'allée, pas pour le noir |

Cadres calmes que j'accepte: quai 9 bis (vide voulu), couloir de travail de la cuisine [47] et allée des plats de la salle [43] (vides écrits du lot H0w), bureaux du cinquième (histoire).

## Regardé, rien à signaler de neuf

Consigne [34] (hors V09), parvis est [30], cuisine de jour, de nuit et de près [47], [48], [49], hall du siège de nuit et de près [51], [52], table de la salle [46], comptoir [44]. Les clients assis en terrasse sont bien sur leurs chaises.

## Images

| N° | Lieu | Heure | Vue | Note courte |
|---|---|---|---|---|
| 01 | place, brasserie | 12:15 | jeu | brasserie absente (V01) |
| 02 | même cadre | 12:15 | jeu | brasserie présente |
| 03 | rue des Aiguilleurs | 12:15 | jeu | immeuble absent, bordure isolée |
| 04 | même cadre | 12:15 | jeu | immeuble présent, chaussée nue |
| 05 | gare et tour | 12:15 | libre | fût aveugle |
| 06 | pied de la tour | 12:15 | jeu | mur nu |
| 07 | rampe du tram | 12:15 | jeu | rails dans une façade |
| 08 | rampe du tram | 12:15 | libre, près | confirme |
| 09 | abri du tram | 12:15 | libre, près | dos à la voie |
| 10 | arrêt « Gare » | 12:15 | jeu | pas de tram |
| 11 | arrêt « Gare » | 22:30 | jeu | sans lampe |
| 12 | arrêt « Gare » | 8:15 | jeu | 8 à 10 personnes |
| 13 | place | 8:15 | jeu | la meilleure foule |
| 14 | place | 12:15 | jeu | bonne densité |
| 15 | place | 23:30 | jeu | vide voulu, trop noir |
| 16 | centre de la place | 22:30 | jeu | aucune lampe |
| 17 | foule | 8:15 | libre, près | têtes nues, une silhouette |
| 18 | foule | 19:30 | libre, près | deux corps confondus |
| 19 | témoins dans la foule | 8:15 | jeu | repérables en couleur |
| 20 | Lampisterie, rive ouest | 12:15 | jeu | noir, bordure, table nue |
| 21 | Lampisterie, café | 12:15 | jeu | vraie rue de ville |
| 22 | Lampisterie et Terminus | 12:15 | jeu | chaussée nue |
| 23 | Lampisterie sud | 12:15 | jeu | bordure interrompue |
| 24 | Lampisterie, café | 19:30 | jeu | belle lumière |
| 25 | Lampisterie, commerces | 22:30 | jeu | vitrines allumées trop tard |
| 26 | façade de la brasserie | 19:30 | jeu | la plus belle, « CAFÉ » répété |
| 27 | porte de la brasserie | 12:15 | libre, près | paillasson et lanternes décalés |
| 28 | terrasse | 12:15 | libre, près | meubles de ferme |
| 29 | parvis ouest | 12:15 | jeu | vide |
| 30 | parvis est | 12:15 | jeu | bien garni |
| 31 | porche de la gare | 12:15 | jeu | pas de hall |
| 32 | porche de la gare | 12:15 | libre | confirme |
| 33 | quai 9 | 8:15 | jeu | désert à la pointe |
| 34 | consigne | 12:15 | jeu | lisible, coin noir |
| 35 | voie 9 bis | 6:27 | libre, près | autorail contre le pilier |
| 36 | voie 9 bis | 6:35 | dessus | confirme |
| 37 | rue du Terminus | 12:15 | jeu | vide |
| 38 | dépôt des trams | 12:15 | jeu | pas de tram, étal garni |
| 39 | aiguillage | 12:15 | dessus, près | rails disjoints |
| 40 | rue des Voyageurs | 12:15 | jeu | bordures, deux réverbères |
| 41 | rue de la Compagnie | 12:15 | dessus | bordures en zigzag |
| 42 | boulevard | 21:00 | jeu | belle nuit, rien ne roule |
| 43 | brasserie, salle | 12:15 | jeu | personne |
| 44 | brasserie, comptoir | 12:15 | jeu | riche |
| 45 | brasserie, salle | 19:30 | jeu | chaude, vide |
| 46 | brasserie, table | 12:15 | libre, près | juste |
| 47 | cuisine | 12:15 | jeu | lisible |
| 48 | cuisine | 22:30 | jeu | bonne lumière |
| 49 | cuisine | 12:15 | libre, près | rien qui flotte |
| 50 | hall du siège | 10:30 | jeu | administration, sans public |
| 51 | hall du siège | 22:30 | jeu | bonne lumière |
| 52 | guichets du siège | 12:15 | libre, près | juste |
| 53 | cinquième, ouest | 12:15 | jeu | décor d'Aubrune |
| 54 | cinquième, est | 12:15 | jeu | décor d'Aubrune |
| 55 | cinquième | 22:30 | jeu | sombre, lisible |
| 56 | plan de l'étage | 12:15 | libre, près | flotte |
| 57 | Aubrune, bourg | 12:15 | jeu | témoin |
| 58 | Aubrune, halte | 12:15 | jeu | témoin |
| 59 | Aubrune, bourg | 22:30 | jeu | témoin |
| 60 | place | 19:30 | jeu | soir, deux corps confondus |

Une partie des images a été regardée en pleine taille, les autres (dont tous les intérieurs) relues en planches de 2 colonnes, à 960 x 540 par vue.

## Non vérifié

- V01 dans une vraie partie: la preuve est faite dans l'Atelier et dans le code.
- Anneaux et écussons des joueurs dans la foule (L1, L2): les témoins de l'Atelier n'en portent pas.
- Salle pendant le service du midi: l'Atelier ne le joue pas.
- Vitesse des passants (C3c), coûts (P1, P2), son, pluie, autres saisons, rendu sur le PC.
- Paillasson du siège, qui semble lui aussi décalé vers l'est de la porte: vu sous un seul angle.
- La rame de 6 h 31 n'a été vue qu'à l'arrêt, à 6 h 45, derrière la grille du quai 9.

## Apprentissages

- Hautefonte ne s'ouvre dans l'Atelier qu'après copie de `lieu-du-jeu.json` (en `lieu.json`) et des sous-dossiers, et relance de la session (README du lieu).
- L'image dépend du chemin parcouru: la session garde les tuiles déjà chargées. Pour voir ce que voit un joueur qui arrive, viser d'abord un point à plus de 60 m.
- `--faits hautefonte.autorail.jour=1` fait venir l'autorail du premier matin.
- Une vue de dessus départage vite un défaut de bordure d'un effet de projection.

## Contre-expertise (second membre, 2026-12-28)

Vues refaites sous un autre angle ou à une autre heure, plan et code relus. Les gravités retenues sont celles-ci; la synthèse les suit.

| Constat | Verdict | Gravité retenue | Ce qui change |
|---|---|---|---|
| V01 | tient | bloquant, de justesse | Rejoué avec les classes du jeu (caméra, anneau de tuiles) sur le vrai chemin quai 9 bis, kiosque, brasserie: la façade manque pendant 5,9 m de marche (jusqu'à 18 % de l'écran) et se charge à 5,1 m du joueur [controle-01]. Rayon réel 19,2 m et non 18,4. Neuf immeubles dessinés sur 45 touchés, dont le siège (5,5 m) et `g-aiguilleurs-o-e` (28 m). Aubrune: aucun. Charger selon l'emprise, simulé: plus aucun pied d'immeuble ne manque |
| V02 | tient | important, déjà déclaré | « Silhouette de prototype » (`src/rendu/foule/silhouette.ts:2`), variété prévue par l'ADR 0026 |
| V03 | tient | important, déjà déclaré | `plan/dehors/batiments.json:17`, `histoire.json` (`manques`) |
| V04 | tient | important | Ne pas voir le cadran est un choix écrit; c'est le pied nu et la porte absente qui sont en faute [controle-03] |
| V05 | tient | important, déjà déclaré | La gare a déjà un fronton « HAUTEFONTE » à horloge et une marquise à l'est: le manque porte sur le porche |
| V06 | partiel | important | Confirmé à 115,117; 125,151; 176,109; 40,48. **Faux à 43,118**: bordures droites sur 32 m [controle-02] |
| V07 | tient | important | `mobilier.json:245` |
| V08 | partiel | important pour la porte | Nom absent: déclaré (`histoire.json`). Porte peinte et porte réelle à 1,25 m l'une de l'autre: nouveau |
| V09 | partiel | important aux abords de la gare | Part sombre à midi: consigne 28 %, porche 23 %, brasserie 20 %, Lampisterie 13 %, place 8 %. Les 38 % sont le pire cas, collé à la façade |
| V10 | tient | important | Le moteur n'allume que 6 lampes à la fois (`matiere.ts:72`): ajouter avec mesure |
| V11 | partiel | important | Aucun client: vrai. « Pas même Léonce »: **faux**, il est à son poste [controle-04] |
| V12 | tient | important | `siege-cinquieme.json:561`; aucun « pourquoi » ne justifie ce style |
| V13 | tient | **mineur** (était important) | Boutiques anonymes qui n'ouvrent jamais: personne n'est trompé. Éteindre à 19 h éloignerait du critère C6: trancher ensemble |
| V14, V17, V22 | tiennent | mineurs | V14: recouvrement de 0,16 m, au passage seulement [controle-06] |

**V24 (nouveau, mineur)**: paillasson du siège décalé de 0,55 m vers l'est de la porte peinte [controle-05]. Même cause probable que V08.

V15, V16, V18 à V21 et V23, mineurs, n'ont pas été contre-expertisés.
