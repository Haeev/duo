# Hautefonte: le plan vu du dessus (avant toute 3D)

| Champ | Valeur |
|---|---|
| Statut | version 2, papier: corrigée d'après la relecture indépendante du 2026-12-05 (`docs/revues-cgs/2026-12-05/plan-hautefonte.md`), à relire par le manager puis à montrer au client (jalon H0). La zone du prototype est reportée dans `donnees-src/lieux/hautefonte/plan/` (source du lieu), le lieu fabriqué n'est pas livré |
| Date | 2026-12-05 |
| Auteur | level-designer |
| Sources lues | relecture `docs/revues-cgs/2026-12-05/plan-hautefonte.md` et `cahier-0.5.md`; cahier des charges v0.5 (6.5, CA-H); `hautefonte/03`, `05`, `10-ressenti-metropole`; ADR 0022, 0026, 0027; captures `captures/2026-12-05-hautefonte-h0/`; source du lieu `donnees-src/lieux/hautefonte/plan/` |
| Source du plan | `dessiner_plan.py` (ce dossier): formes, rues, bâti par corps et par face, voies ferrées, tram en trois dimensions, graphe à pied, trajets de l'histoire. Il dessine les deux SVG, contrôle la pose et réécrit les tableaux marqués « généré » de ce document; `--prototype` écrit en plus la source du lieu du prototype |
| Contrôle | `python3 -I dessiner_plan.py`: 0 erreur, 0 chevauchement. Contrôles: pose (eau, voies, rues, places, nœuds, passages interdits), chaussée visible rue par rue (B1), voies raccordées et dépôts sur un rail (B2), tram contre bâti, eau, voies et pente (B3, I5), corps de 14 m au plus (I1). Chacun a été éprouvé sur un plan cassé exprès (îlot sur le tram, heurtoir retiré, rue du Terminus à 12 m, gabarit haut sur les faces nord, corps de 28 m): les cinq défauts sont signalés |
| Règle suivie | « le plan avant le volume » (CLAUDE.md): la carte 3D est générée à partir de ce plan, jamais l'inverse |

Plans détaillés des Arcades, des Quais et des Hauteurs (2026-12-28): `quartiers/README.md`.

Images: `plan-ensemble.png` (la ville, 2 px par mètre) et `plan-prototype.png` (zone H1 à 5 px par mètre, intérieur de la brasserie, zone H1b des Arcades à 3 px par mètre). SVG de même nom à côté. Fabrication:

```sh
cd docs/jeux/jeu-1/refonte/hautefonte/plan
python3 -I dessiner_plan.py              # plan, contrôles, tableaux
python3 -I dessiner_plan.py --prototype  # en plus: source du lieu du prototype (donnees-src)
rsvg-convert plan-ensemble.svg -o plan-ensemble.png
rsvg-convert plan-prototype.svg -o plan-prototype.png
```

## 0. Relecture du 2026-12-05: constat, traité comment

| N° | Constat de la relecture | Traité comment (plan v2) |
|---|---|---|
| B1 | Rues de 10 à 12 m entre façades de 17 m: le sol de presque toutes les rues est caché à la caméra; le plan ne mesure qu'aux portes | **Gabarit par face** (section 2): la face nord et la face est d'un îlot, qui cachent une rue, restent à 4 niveaux sur une rue de 12 m et plus, 3 en dessous; les faces sud et ouest, vues de face, ont 5 niveaux, 6 sur une place, le boulevard ou l'eau. **Rues principales à 14 m** (Compagnie, Terminus, Lampisterie, Port, Neuve, Tramways, avenue du Parc), secondaires de la Gare et des Arcades à 12 m. **Contrôle ajouté**: chaussée visible au sol, en travers, tous les 2 m, rue par rue (tableau section 9); seuils 40 % pour une rue principale, 30 % pour une secondaire ou un quai. Toutes les rues passent: 43 % à 60 % sur les principales bordées des deux côtés |
| B2 | Faisceau sans quais ni gorge, voies qui s'arrêtent net, rame de banlieue sans quai, dépôts sans rail, passage sous voies qui débouche dans la fosse | **Faisceau refait** (section 4.1): onze voies et la 9 bis (« douze horloges » gardées), par paires à 4,5 m avec quatre quais en îlot de 7,5 m et le **quai 9 latéral** contre le hall, où s'arrête la rame de banlieue (80 m) sans traverser de voie. **Gorges** à l'ouest (ligne de la plaine sur les voies 4 et 5, banlieue de l'ouest sur la 9) et à l'est (tout se resserre sur les voies 4 et 5 vers Aubrune, après le pont sur la Mirande). Heurtoirs à l'ouest des voies 10 et 11 (x 218), entrée par l'est; la 9 bis prise de la 9 par un aiguillage en pointe pour l'autorail venu de l'est (pas de rebroussement). **Dépôt des locomotives** sur une plaque tournante raccordée à la voie 1, voies de la remise en éventail; **dépôt des trams** sur sa voie. Le **passage sous les voies** dessert chaque quai par un escalier et débouche à la porte de service du dépôt. **Contrôle ajouté**: chaque bout de voie raccordé, buté ou au bord, chaque dépôt sur un rail |
| B3 | Le tram traverse un îlot des Quais et une maison des Glycines; le contrôle ne le voit pas | **Tracés repris**: à la tête du pont des Tramways, le tram passe par une petite place (la Tête-de-Pont) en courbe de 20 m avant le quai des Tanneurs; aux Glycines, la Ceinture redescend par une seconde galerie sous la colline. **Contrôle ajouté**: tram (caisse de 2,8 m) contre tout bâtiment hors tunnel, contre l'eau et les voies hors ouvrage (5,5 m de hauteur libre au-dessus des rails), pente au plus 9,5 % |
| I1 | Îlots pleins sans cours ni entrées (monolithes de 37 x 82 x 17 m) | Chaque îlot est un anneau de **corps de 12 m** (14 m au plus) autour d'une **cour** de 12 m et plus, avec une **porte cochère** sur la rue la plus calme; les îlots minces ont deux corps adossés. Tableau « cours et entrées » (section 8 bis): niveaux par face, cour, porte cochère, portes d'immeuble, devantures. **Contrôle ajouté**: profondeur des corps, exceptions écrites (hall, halles, dépôts, Galtier sous verrière, Bains) |
| I2 | Les Arcades, « salon de la ville », sont le plus petit quartier et creuses à l'est | Quartier porté à 222 x 116 m (jusqu'au bord est); **Halles** derrière un front de 4 niveaux, avec leur pignon vitré face à l'arrêt; **Puces** dans la cour des Anciens Abattoirs, fermée par des immeubles de 4 et 5 niveaux; **square** ramené à 25 x 25 m et bâti sur trois côtés; nouvelle rue des Puces; rue des Tramways et rue Neuve à 14 m. Bâti 46 %, continuité des façades 64 % à 78 % |
| I3 | Nord-ouest et bandes est vides: 40 % de la grille n'est pas du jeu | **Choix: décor de falaise et bord recadré, pas de grille rognée** (raison: le belvédère et la rampe regardent la carrière; un bord vide se verrait). La carrière devient un **front de taille de 30 m** vu depuis le belvédère; ses tuiles intérieures ne sont pas générées. Les Hauteurs nord-ouest reçoivent le **cimetière de la Colline**, dans la carrière haute (les cimetières de ville sont souvent d'anciennes carrières), et le **chemin du belvédère** en lacets, relié au parc. Les bandes est sont bâties: Quais jusqu'à x 512 (rue de l'Écluse, entrepôts, **cour des marchandises** sur sa voie), Arcades jusqu'à x 512, parc jusqu'au bord |
| I4 | Suite principale: 14 lieux sur 43, allers-retours sur le halage, retour Quais-Gare coûteux | **Variante proposée** (section 7, à trancher par le game designer, rien n'est réécrit ici): rotonde pour la malle d'Isma, pigeonnier pour Cyprien, écluse pour la première adresse de la tournée, retour de la tournée en tram. L'acte 3 passe de 1 690 m à pied à 810 m (plus 567 m en triporteur). Le halage devient une promenade: **huit repères** sur 284 m (section 6). Liste de ce que le game designer devra reporter: section 7 |
| I5 | Tram dans des rues de 10 m; pont de la Mirande sans rampe (18 %); boucle du tunnel à 11 % | Rues du tram à 14 m (rue des Tramways: deux voies, quai central de 4 m, deux trottoirs; rue Neuve); **rampe de 41 m dans la moitié est du boulevard**, l'arrêt « Gare » à son pied, 9,3 % au plus; la Rapide et la fin de la Ceinture partagent le viaduc; **tunnel de la Colline** repris en boucle de 30 m de rayon (9,1 %); seconde galerie pour la descente (8,8 %). Les Arcades sont 6 m plus haut que la ville basse: le viaduc arrive de plain-pied sur la rue Neuve. Pentes et hauteurs libres contrôlées |
| I6 | Le prototype juge l'arrivée et la place, pas une rue des Arcades | **Zone H1b** ajoutée: 96 x 96 m (x 288 à 384, y 160 à 256, 9 tuiles), la place des Arcades, 70 m de la rue des Tramways (la rue témoin), les Halles, le Bazar, Galtier, l'arrêt et le tram en mouvement (dessinée dans `plan-prototype.png`). **Fermeture des bords** de H1 dessinée: palissades Belair au bout des rues, murs pignons, grille de la Compagnie. Rue témoin: 14 m (la largeur des rues principales) |
| I7 | Flux de foule dessinés pour une seule place | **Couche « flux de pointe »** sur toute la ville (`plan-ensemble.png`), quinze flux avec leur intensité: sorties de trains, arrêts, écoles, Halles, Puces, halage, parc |
| M1 | Quai aux Ormes à 7 m de l'eau, bande sans usage | La bande de 7 m est le bord à quai: une rangée d'ormes tous les 12 m (dessinée) et les bittes d'amarrage des péniches |
| M2 | Rue Neuve à 1 m de la voie 1 | Les Arcades sont 6 m au-dessus des voies: la rue Neuve longe un **mur de soutènement** (dessiné), les voies passent à 8 m et plus en contrebas |
| M3 | Dix rues finissent au bord du plan | H1: fermetures dessinées (section 5). Ville: les rues du bord sud et ouest finissent sur des palissades de chantier Belair (la ville continue hors jeu), celles de l'est sur la cour des marchandises, l'écluse ou le parc |
| M4 | Parcelle vide à l'est de la tour | **Hôtel des Voyageurs** (5 niveaux, 4 côté boulevard) et le guichet des objets trouvés au pied de la tour |
| M5 | Boulevard sans usage au sud du tram | Le boulevard porte la Ceinture jusqu'au pont des Tramways (y 478) et la rangée de tilleuls jusqu'au bord; au sud, palissade Belair |
| M6 | Bandes est sans statut | Bâties (I3): entrepôts, maison de l'éclusier, immeubles des Arcades, parc |
| M7 | Rue Basse de 6 m sous l'escarpement | Classée ruelle, **en galerie** (arcades au rez-de-chaussée, le sol se lit sous les voûtes), hors du contrôle de chaussée |
| M8 | Bande sans statut à l'ouest de la place | La rue de la Compagnie descend le long de la place jusqu'à la rue du Terminus (12 m) |
| M9 | Écarts de cote rotonde et Escaliers | La remise est sur la bande plate entre les voies et la Mirande (10 m de berge au nord, quai de pierre); Escaliers: volées de 2 m de large, palier tous les 3,2 m (20 marches), 140 marches en sept volées |

## En bref

- **Une grille de 512 x 512 m** (ADR 0022: 16 x 16 tuiles de 32 m), quatre quartiers jouables jusqu'au bord est, une ancienne carrière au nord-ouest traitée en décor de falaise.
- **Trois coupures font la ville**: la Mirande et les voies (Gare d'un côté, Arcades de l'autre, 6 m plus haut), l'escarpement de 24 m (Arcades en bas, Hauteurs en haut), le Grand Canal (les Quais). Le tram les franchit sur ses ouvrages; à pied, seuls le **halage** (Gare et Quais) et les **Escaliers** (Arcades et Hauteurs).
- **Échelle par le temps**: place de la Gare à l'arrêt « Port » par le halage, 284 m, 3 min 10 s de marche; place des Arcades à l'arrêt « Hauteurs » par les Escaliers, 284 m, 3 min 10 s. Les deux dépassent les 3 minutes réelles demandées.
- **Une ville dense et lisible à la caméra**: îlots en corps de 12 m autour de cours, 37 % du quartier de la Gare bâti (46 % aux Arcades; Aubrune: moins de 2 %), façades continues sur 92 % des bords de rue de la Gare, 4,5 niveaux en moyenne pondérée, faces hautes (5 à 6 niveaux) tournées vers la caméra, faces basses (3 à 4) du côté qu'elles cacheraient.
- **Une gare qui tient**: onze voies et la 9 bis, quatre quais en îlot, le quai 9 contre le hall, deux gorges, deux dépôts sur leurs rails, un passage sous les voies.
- **Le prototype** H1 (224 x 160 m) et la zone **H1b** des Arcades (96 x 96 m). H1 est reporté dans la source du lieu.
- Les horaires recalés de la section 11 tiennent (section 6.3): du siège à l'arrêt « Gare », 189 m et 61 minutes de jeu; Valcourt a 4 minutes de marge, le voleur 2.

## 1. Intention

| | |
|---|---|
| Ce que le lieu enseigne | Lire une ville: des horaires, des lignes, des arrêts; savoir où l'on va avant d'y aller. Acte 1, tout ce qui sert le premier jour est à moins de 110 m de la porte du hall (kiosque, siège, brasserie, Cité, arrêt) |
| Ce qu'il met à l'épreuve | Se séparer pour de bon (un quartier chacun, séparés par une coupure qu'on ne franchit qu'en tram) et se retrouver à l'heure à un arrêt |
| Émotion visée | « La ville nous dépasse »: on ne voit jamais le haut des façades, la foule va plus vite que nous, la ville tourne sans nous; puis, à force, on la connaît par cœur |
| Difficulté d'orientation | 1 sur 5 dans la Gare (une place, un hall, des rues droites), 2 sur 5 aux Quais et aux Arcades (deux rives, une place à quatre faces), 2 sur 5 aux Hauteurs (rues en pente, parc) |

## 2. Échelle, repère, métriques, gabarit

- 1 case = 1 m; x vers l'est, y vers le sud, origine au coin nord-ouest (repère d'Aubrune et du jeu). Niveaux du sol: Gare et Quais 0 m, Arcades + 6 m (la vieille ville hors des crues, au bord d'un mur sur les voies), Hauteurs + 30 m.
- **Marche 1,5 m/s, course 3,2 m/s** (`donnees/commun/reglages.json`). **Horloge: 125 s réelles par heure de jeu**, soit **une minute de jeu = 2,1 s réelles = 3,1 m de marche**.
- **Caméra**: orthographique, au sud-ouest par défaut (lacet 45), plongée de 50 degrés à 18 m de large (ADR 0027). Un volume de hauteur H cache 0,84 H de sol en diagonale, soit **0,59 H mesuré en travers d'une rue est-ouest ou nord-sud**: 17 m (5 niveaux) cachent 10,1 m, 13,8 m (4 niveaux) 8,2 m, 10,6 m (3 niveaux) 6,3 m.
- **Gabarit par face** (relecture B1), appliqué par le script à chaque îlot de la Gare, des Quais et des Arcades:
  1. La face **nord** et la face **est** d'un îlot sont le côté sud ou ouest d'une rue: elles cachent sa chaussée. **4 niveaux** sur une rue de 12 m et plus, **3** sur une rue plus étroite (Quais: 3 partout).
  2. La face **sud** et la face **ouest** sont vues de face: elles portent la hauteur de la ville, **5 niveaux**, **6** sur une place, le boulevard ou l'eau (Quais: 4 et 5, la brique est plus basse).
  3. Un coin prend la face la plus basse des deux, sauf choix écrit (la tour d'angle de la Cité, qui porte le balcon du cinquième).
  4. Une rue principale a **14 m**, une secondaire de la Gare et des Arcades **12 m**: une rue de 14 m bordée au sud de 4 niveaux garde 5,8 m de chaussée visible, le trottoir nord et les portes du côté nord, qui regardent la caméra.
- **Toits et façades** (ADR 0027, écrits par le script dans `gabarit.toit` et `gabarit.facades` de chaque corps):
  1. **Toit**: « zinc » (faible pente, la ville de rapport) pour les immeubles de rapport, les bureaux de la Compagnie et le siège; « terrasse » (acrotère) pour l'atelier du dépôt des trams (ses halles ont un toit à deux pans, pignon sur le boulevard), la halle, la Cité de brique, la rampe du viaduc et tout bâtiment à rez-de-chaussée industriel (ateliers, entrepôts): des volumes de service, plats, que l'on couvre sans pente.
  2. **Variantes, une règle urbaine par rue**: la **pierre blonde** (celle de la falaise) sur la place et le boulevard, les façades que la ville montre; la **pierre grise** pour la Compagnie (rue de la Compagnie, siège, bureaux, objets trouvés, rampe) et les édifices publics; la **brique** pour les cités ouvrières, les dépôts et les ateliers (la Cité, le dépôt des trams, les Quais); l'**enduit ocre** dans les rues secondaires (le moins cher, le plus répandu). Chaque corps reçoit 1 à 3 variantes, la principale d'abord, les autres tirées de la palette de sa rue (la brique voisine de la pierre grise de la Compagnie, la pierre grise sur le boulevard: banques et assurances).
  3. **Jamais deux corps voisins identiques**: sur une même rue et du même côté, les corps se suivent dans l'ordre et prennent tour à tour l'ensemble {1re, 2e}, {1re, 2e, 3e}, {1re, 3e}; le script contrôle que deux voisins n'ont jamais le même ensemble (erreur sinon).
  4. **Habillage des bordures** (`bordures.rendus`): `grille` (grille de fer de la Compagnie sur le quai 9 bis, le quai 9, la cour du siège et l'emprise des voies), `cloture` (palissade de chantier de Belair au bout des rues). Le `mur` (mur de soutènement de la rue Neuve) et la clôture du dépôt des locomotives sont hors du cadre du prototype: ils seront déclarés avec les Arcades et le dépôt.
  5. **Rues**: les arêtes de rue de `chemins.json` portent `largeur` (chaussée) et `trottoir` (de chaque côté): boulevard 14 + 2 x 3 = 20 m, rues de 14 m 8 + 2 x 3, rues de 12 m 6 + 2 x 3.

<!-- genere:facades:debut -->
| Rue (côté) | Corps, du sud-ouest au nord-est | Toit | Variantes de façade |
|---|---|---|---|
| rue des Aiguilleurs, face est | g-aiguilleurs-o (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue des Aiguilleurs, face est | g-terminus-1 (4 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue des Aiguilleurs, face est | g-lampistes-1 (4 niv.) | zinc | enduit-ocre, brique |
| rue des Aiguilleurs, face ouest | g-aiguilleurs-e (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue des Aiguilleurs, face ouest | g-terminus-2 (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue des Aiguilleurs, face ouest | g-lampistes-2 (5 niv.) | zinc | enduit-ocre, brique |
| autre, face est | a-chardon-e (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face est | a-chardon-s (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| autre, face est | puces (5 niv.) | zinc | enduit-ocre, brique |
| autre, face est | q-entrepots-1 (4 niv.) | terrasse | brique, enduit-ocre, pierre-grise |
| autre, face est | q-entrepots-2 (4 niv.) | terrasse | brique, pierre-grise |
| autre, face est | q-ecluse-n (4 niv.) | terrasse | brique, enduit-ocre |
| autre, face est | q-ecluse (4 niv.) | terrasse | brique, enduit-ocre, pierre-grise |
| autre, face est | cite (4 niv.) | terrasse | brique, pierre-grise |
| autre, face est | q-entrepots-3 (4 niv.) | terrasse | brique, enduit-ocre |
| autre, face est | q-tete-de-pont (4 niv.) | zinc | brique, enduit-ocre, pierre-grise |
| autre, face nord | a-belair (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face nord | a-neuve-o (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| autre, face nord | q-entrepots-1 (4 niv.) | terrasse | brique, pierre-grise |
| autre, face nord | q-entrepots-2 (4 niv.) | terrasse | brique, enduit-ocre |
| autre, face nord | maison-tramways (5 niv.) | zinc | pierre-grise, brique, pierre-blonde |
| autre, face nord | q-tannerie (4 niv.) | terrasse | brique, pierre-grise |
| autre, face nord | q-halle (4 niv.) | zinc | brique, enduit-ocre |
| autre, face ouest | a-cabaret (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face ouest | halles (2 niv.) | terrasse | brique, enduit-ocre, pierre-grise |
| autre, face ouest | a-fontaine (5 niv.) | zinc | enduit-ocre, brique |
| autre, face ouest | a-neuve-o (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face ouest | q-entrepots-1 (4 niv.) | terrasse | brique, enduit-ocre, pierre-grise |
| autre, face ouest | q-entrepots-2 (4 niv.) | terrasse | brique, pierre-grise |
| autre, face ouest | hotel-voyageurs (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face ouest | q-imprimerie (5 niv.) | terrasse | brique, enduit-ocre, pierre-grise |
| autre, face ouest | maison-tramways (5 niv.) | zinc | pierre-grise, pierre-blonde |
| autre, face ouest | g-aiguilleurs-o (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face ouest | q-bains (5 niv.) | zinc | brique, enduit-ocre, pierre-grise |
| autre, face ouest | g-terminus-1 (5 niv.) | zinc | enduit-ocre, brique |
| autre, face ouest | g-terminus-3 (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face ouest | q-entrepots-3 (4 niv.) | terrasse | brique, enduit-ocre, pierre-grise |
| autre, face ouest | q-halle (4 niv.) | zinc | brique, pierre-grise |
| autre, face ouest | g-lampistes-1 (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face ouest | q-tete-de-pont (5 niv.) | zinc | brique, enduit-ocre, pierre-grise |
| autre, face sud | a-cabaret (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face sud | a-escaliers (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| autre, face sud | q-entrepots-3 (4 niv.) | terrasse | brique, pierre-grise |
| autre, face sud | q-halle (4 niv.) | zinc | brique, enduit-ocre |
| autre, face sud | g-lampistes-1 (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| autre, face sud | g-lampistes-2 (5 niv.) | zinc | enduit-ocre, brique |
| autre, face sud | g-lampistes-3 (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| autre, face sud | g-lampistes-4 (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| autre, face sud | q-tete-de-pont (4 niv.) | zinc | brique, pierre-grise |
| boulevard de la Mirande, face est | hotel-voyageurs (4 niv.) | zinc | pierre-blonde, pierre-grise |
| boulevard de la Mirande, face est | g-terminus-3 (4 niv.) | zinc | pierre-blonde, pierre-grise, enduit-ocre |
| boulevard de la Mirande, face est | g-lampistes-3 (4 niv.) | zinc | pierre-blonde, enduit-ocre |
| boulevard de la Mirande, face ouest | g-terminus-4 (6 niv.) | zinc | pierre-blonde, pierre-grise |
| boulevard de la Mirande, face ouest | g-lampistes-4 (6 niv.) | zinc | pierre-blonde, pierre-grise, enduit-ocre |
| rue du Buffet (contre-allée du boulevard), face est | g-voyageurs (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue de la Compagnie, face nord | g-aiguilleurs-o (4 niv.) | zinc | pierre-grise, brique |
| rue de la Compagnie, face nord | g-aiguilleurs-e (4 niv.) | zinc | pierre-grise, brique, pierre-blonde |
| rue de la Compagnie (le long de la place), face est | g-aiguilleurs-e (4 niv.) | zinc | pierre-grise, brique |
| rue de la Compagnie (le long de la place), face ouest | g-lampisterie-o (5 niv.) | zinc | pierre-grise, brique |
| rue de l'Horloge, face nord | brasserie (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue de la Lampisterie, face est | g-lampisterie-o (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue de la Lampisterie, face est | g-terminus-2 (4 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue de la Lampisterie, face est | g-lampistes-2 (4 niv.) | zinc | enduit-ocre, brique |
| rue de la Lampisterie, face ouest | cite (6 niv.) | terrasse | brique, enduit-ocre |
| rue de la Lampisterie, face ouest | g-lampistes-3 (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue des Lampistes, face nord | g-lampistes-1 (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue des Lampistes, face nord | g-lampistes-2 (4 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue des Lampistes, face nord | g-lampistes-3 (4 niv.) | zinc | enduit-ocre, brique |
| rue des Lampistes, face nord | g-lampistes-4 (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue des Lampistes, face sud | g-terminus-1 (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue des Lampistes, face sud | g-terminus-2 (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue des Lampistes, face sud | cite (6 niv.) | terrasse | brique, pierre-grise |
| rue des Lampistes, face sud | g-terminus-4 (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| place de la Gare, face nord | g-lampisterie-o (5 niv.) | zinc | pierre-blonde, pierre-grise |
| place de la Gare, face nord | hotel-voyageurs (5 niv.) | zinc | pierre-blonde, pierre-grise, enduit-ocre |
| place de la Gare, face nord | q-tete-de-pont (4 niv.) | zinc | brique, pierre-grise |
| place de la Gare, face nord | galtier (6 niv.) | zinc | pierre-blonde, pierre-grise |
| place de la Gare, face nord | a-chardon-s (5 niv.) | zinc | pierre-blonde, pierre-grise, enduit-ocre |
| quai de la Mirande, face est | maison-tramways (4 niv.) | zinc | pierre-grise, brique |
| quai de la Mirande, face est | g-terminus-4 (4 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| quai de la Mirande, face est | g-lampistes-4 (4 niv.) | zinc | enduit-ocre, brique |
| rue du Terminus, face nord | g-terminus-1 (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue du Terminus, face nord | g-terminus-2 (4 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue du Terminus, face nord | cite (4 niv.) | terrasse | brique, pierre-grise |
| rue du Terminus, face nord | g-terminus-4 (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue du Terminus, face sud | g-aiguilleurs-o (5 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue du Terminus, face sud | g-aiguilleurs-e (5 niv.) | zinc | enduit-ocre, pierre-blonde, brique |
| rue du Terminus, face sud | g-voyageurs (5 niv.) | zinc | enduit-ocre, brique |
| rue des Voyageurs, face nord | g-voyageurs (4 niv.) | zinc | enduit-ocre, pierre-blonde |
| rue des Voyageurs, face sud | brasserie (6 niv.) | zinc | enduit-ocre, pierre-blonde |
<!-- genere:facades:fin -->
- Lecture du signal 3 et de CA-H12 (« aucune rue sans façades de quatre niveaux »): chaque rue a, du côté qui fait face à la caméra, des façades de 5 ou 6 niveaux; le côté qui tourne le dos a 3 ou 4 niveaux (3 seulement sur les rues de 10 m: rues des Marchandises et de l'Écluse aux Quais). Voir la question 2, section 12.
- Rien de haut au sud-ouest d'un lieu de scène: le siège (36 m) est au nord-ouest du quai 9 bis.

## 3. La ville, comme un habitant la raconterait

La Mirande descend de la colline par l'ouest, longe le pied de la ville et tourne vers le sud. On a d'abord bâti sur la pente, hors des crues: la vieille ville aux arcades, adossée à un escarpement de pierre blonde, la pierre de la carrière du nord-ouest, dont le haut est devenu le cimetière et le fond le parc de la Colline. Puis on a creusé le Grand Canal: il prend l'eau de la Mirande en aval du coude et file vers l'est où l'écluse Sainte-Barbe le fait descendre vers la plaine; les péniches arrivent par là, et les Quais se sont faits de brique sur ses deux rives, avec leurs entrepôts et la cour des marchandises au pied des voies.

Enfin la Compagnie a posé sa ligne entre la vieille ville et la ville basse: une grande gare de passage, onze voies et une voie 9 bis, quatre quais en îlot et un quai contre le hall, un dépôt de locomotives sur la bande plate entre les voies et la rivière (sa remise, qu'on appelle encore « la rotonde », a pris la place de l'ancienne quand on a élargi le faisceau), et, contre la gare, son siège, au bout ouest, pour regarder ses trains partir vers l'est. La ligne vient d'Aubrune par l'est, passe la Mirande sur un pont et repart vers la plaine par l'ouest; la banlieue de l'ouest a sa voie, la 9, celle de l'est ses deux impasses, la 10 et la 11. Pour enjamber la gare, la Compagnie a lancé le viaduc de son tramway depuis le boulevard; la Ceinture fait le tour de la ville sur ses ouvrages (le viaduc, le pont du Port, le pont des Tramways, le tunnel de la Colline et sa seconde galerie), et la Rapide va tout droit de la Gare aux Arcades par le viaduc.

Chaque coupure a sa raison et chaque passage aussi: le halage existe parce que les chevaux tiraient les péniches jusqu'à la gare d'eau, la passerelle enjambe la Mirande là où le canal la quitte; les Escaliers existent parce que la vieille ville montait au moulin de la colline avant qu'on y plante la tour hertzienne.

## 4. Les éléments posés et leur raison d'être

Coordonnées en mètres (x, y), coin nord-ouest ou centre. Les numéros renvoient aux pastilles du plan d'ensemble. Les îlots et leurs gabarits sont au tableau de la section 8 bis.

### 4.1 La Gare (sud-ouest, x 0 à 249, y 316 à 512, et le dépôt au nord des voies)

| Élément | Où | Pourquoi |
|---|---|---|
| Faisceau de la Gare Centrale | y 235 à 316, x 0 à 290 | Une gare de passage: voies **par paires à 4,5 m**, un **quai en îlot de 7,5 m** entre deux paires (quais 1-2, 3-4, 5-6, 7-8), un **quai latéral** contre le hall (quai 9). Onze voies et la 9 bis, douze horloges dans le hall. Les voies 4 et 5 sont la ligne de la plaine (ouest) et d'Aubrune (est); la 9 est la banlieue de l'ouest, qui passe au nord du siège; la 10 et la 11 sont les impasses de la banlieue de l'est |
| Gorge ouest | x 30 à 112 | Les voies 1 à 3 rejoignent la voie 4 où elle tourne vers le nord-ouest, les voies 6 à 8 la voie 5 par des branchements en diagonale; la 9 garde sa courbe propre. Le siège est dans la fourche entre la 9 et la 9 bis |
| Gorge est et pont sur la Mirande | pont x 247 à 277; gorge x 278 à 362 | Les onze voies passent la rivière sur un pont large, puis se resserrent de proche en proche (11 dans 10, 10 dans 9... 6 dans 5) jusqu'aux deux voies d'Aubrune; la voie 3 rejoint la 4 juste après le pont pour passer sous le mur de la rue Neuve. Aucune aiguille sur le pont |
| Voie 9 bis et son quai (1) | quai 47 x 5 m, x 49 à 96, y 309 à 314; heurtoir en x 48,5 | « Le dernier quai, tout au bout, derrière la consigne » (03). L'autorail d'Aubrune, venu de l'est sur la voie 9, prend l'aiguillage de x 100,7 en pointe et entre dans l'impasse sans rebrousser (déviation de x 84 à 100,7: plus à l'est, elle passait sur l'angle de la grille de la tête du quai 9, relevé du 2026-12-05). Une grille sépare le quai de la rue de la Compagnie |
| Quai 9 (latéral) et sa tête | x 96 à 218, y 302 à 316 | Le quai contre le hall: la **rame de banlieue de 6 h 31** (80 m, x 96 à 176) s'y arrête et ses voyageurs entrent dans le hall sans traverser de voie (relecture B2). Sa tête, à l'ouest, relie le quai 9 bis; à l'est, il passe sous le viaduc du tram (3 m de hauteur libre) et rejoint la tête du quai 10-11, aux heurtoirs (x 218) |
| Passage sous les voies | x 150, de y 316 à 231 | Le souterrain d'accès aux quais: un escalier sur chaque quai (1-2, 3-4, 5-6, 7-8), puis la sortie de service du dépôt des locomotives, au pied de sa porte |
| Dépôt des locomotives (9) | remise x 122 à 182, y 207 à 229; plaque tournante de 18 m en (108, 218) | Sur la bande plate entre les voies et la Mirande. La plaque est raccordée à la voie 1 par la voie du dépôt (aiguillage en x 85); quatre voies en éventail entrent dans la remise; porte de service au sud, sur la cour du dépôt où débouche le passage |
| Hôtel de la Compagnie, le siège (5, 6) | x 8 à 45, y 281 à 320; 10 niveaux, 36 m | « Contre la gare, pour voir ses trains partir »: dans la fourche des voies; façade est sur toute la longueur de la gare; porte au sud, sur la rue de la Compagnie (vue). Cour intérieure de 13 x 15 m |
| Cour du siège, escalier de secours, potence du 512 | cour x 45 à 48,5; fenêtre du 512 en (44,5; 304) | Inchangés: on y compte ses pas le long des 37 m de façade; l'escalier de fonte descend de la fenêtre au quai; la corde tombe à côté du marchepied de l'autorail |
| Gare Centrale: bâtiment des voyageurs, porche, parvis (2, 11) | ailes x 96 à 117 et 125 à 156, y 316 à 330 (4 niveaux, pierre grise, rdc « edifice »); porche x 117 à 125; parvis y 330 à 344 | Adossé au quai 9, on le traverse par le porche (vestibule et salle des pas perdus); le parvis garde la diagonale des employés de la rue de la Compagnie à la rue de l'Horloge (section 5.4). Consigne dans l'aile ouest, guichet sur la tête du quai 9; objets trouvés au pied de la tour, guichet sur le quai 9 |
| Tour de l'Horloge | x 156 à 166, y 326 à 344; 50 m | Accolée au hall, à l'angle nord-est de la place, vue de dos par la caméra; repère par le carillon, l'ombre et la carte |
| Hôtel des Voyageurs | x 166 à 188, y 316 à 344; 5 niveaux, 4 côté boulevard | Le vide à l'est de la tour (M4): l'hôtel en face de la sortie des trains, comme dans toute grande gare |
| Place de la Gare | x 96 à 146, y 344 à 384; 50 x 40 m | Devant le parvis: terre-plein planté au milieu (borne-fontaine, station de fiacres), kiosque (3), boîte jaune (4) à l'angle nord-ouest, sur le chemin du siège; composition et raisons en 5.4 |
| Brasserie du Terminus (7) | x 146 à 176, y 356 à 384; corps nord 4 niveaux, corps sud 6 | Sur la face est de la place: porte et terrasse regardent l'ouest (la caméra, le hall). Le corps nord, sur la rue de l'Horloge, reste bas pour ne pas cacher la rue; la salle de 24 x 14 m y tient |
| Rue de la Compagnie | y 320 à 334 (14 m), puis le long de la place, x 84 à 96 (12 m), jusqu'à la rue du Terminus | La rue des employés du siège; elle longe la grille du quai 9 bis et ferme la bande à l'ouest de la place (M8) |
| Rue de la Lampisterie (la rue commerçante) | x 114 à 128; 14 m | Du milieu de la face sud de la place, droit vers la Cité: lampisterie, café, tabac, mercerie. La rue témoin de H1 |
| Rue de l'Horloge, rue des Voyageurs | y 344 à 356 et 384 à 396; 12 m | Elles relient la place au boulevard et à l'arrêt « Gare »: la rue des Voyageurs part de l'angle sud-est de la place, la rue de l'Horloge passe devant la tour et l'hôtel |
| Boulevard de la Mirande et contre-allée du Buffet | x 188 à 208 (20 m), contre-allée x 176 à 188 | La grande voie de la ville basse; tilleuls entre le boulevard et la contre-allée; dans sa moitié est, au nord, la **rampe du tram** (x 200 à 208, y 316 à 357) qui monte au viaduc |
| Arrêt « Gare » (10) | quai x 208 à 211, y 358 à 374 | Au pied de la rampe, côté est, au bout de la rue de l'Horloge et de la rue des Voyageurs; vu par la caméra |
| Dépôt des trams, maison des Tramways | dépôt x 212 à 237, y 362 à 413; maison x 212 à 237, y 318 à 358 | Le dépôt contre l'arrêt, sur sa voie (aiguillage en y 378, porte ouest); la maison des Tramways (bureaux de la Compagnie) entre la rampe et le quai de la Mirande |
| Cité des cheminots, dortoir, logement (8) | x 128 à 168, y 427 à 472; 6 niveaux côté Lampisterie, 4 côté Terminus; cour de 16 x 21 m | « À 90 m de la gare »: 86 m de la place, porte ouest au 14; le balcon du cinquième est dans la tour d'angle nord-ouest, dans l'axe de la rue de la Lampisterie |
| Rues du Terminus (14 m), des Lampistes, des Aiguilleurs (12 m), quai de la Mirande (12 m) | voir le plan | La trame des îlots de la ville basse; la rue du Terminus mène au halage |

### 4.2 Les Quais (sud-est, x 275 à 512, y 286 à 512)

| Élément | Où | Pourquoi |
|---|---|---|
| Grand Canal, écluse Sainte-Barbe (16) | axe y 440, 18 m; sas de 28 m (x 452 à 480), bajoyers de 4 m, deux jeux de portes; bief aval 2 m plus bas (correction P9, section 11.5; `plan-ensemble.png` non refait) | L'eau entre par la prise sur la Mirande à l'ouest, les péniches par l'écluse à l'est |
| Quai aux Ormes (23), quai des Tanneurs | 412 à 424 (12 m) et bord à quai de 7 m planté d'ormes; 453 à 463 (10 m) | Les deux rives; péniches amarrées au nord, à l'ombre des ormes |
| Pont tournant | pivot sur la rive sud (350; 451); volée de 22 m rangée le long du quai des Tanneurs (x 351 à 373), 15 m d'eau libres (correction P8, section 11.5; `plan-ensemble.png` non refait) | Au milieu du canal; la Ceinture le franchit; il s'ouvre de 21 h 20 à 21 h 30 |
| Arrêt « Port » (12) | (368; 418), quai aux Ormes, au pied de la rue du Port | La Ceinture longe la rive sud, passe le pont tournant et monte la rue du Port vers le pont du Port (rampe de 70 m, 8 %) |
| Place de la Tête-de-Pont | x 276 à 312, y 463 à 486 | Au débouché du pont des Tramways: le tram y tourne en courbe de 20 m sans toucher un bâtiment (B3) |
| Bains du Port (14), école communale | dans l'îlot x 276 à 361, y 366 à 412 | À la prise d'eau du canal; portes au sud sur le quai (vues) |
| Arche basse de la rue du Port | 2,4 m, moitié nord de la rue | La rampe du pont du Port coupe la rue des Marchandises: les piétons passent dessous, les charrettes font le tour (correction P3) |
| Commissariat (13), imprimerie et garage des triporteurs (18), passementerie (19) | voir le plan | Inchangés dans leur raison; l'imprimerie est sur la rue de l'Imprimerie (12 m) |
| Esplanade des péniches (20) | x 392 à 457, y 366 à 412 | La place des fêtes du quartier |
| Halle au poisson (17), circuit des Tanneurs (21) | halle x 316 à 346 sur le quai des Tanneurs; boucle de 274 m autour de l'ancienne tannerie | « On vend le poisson où on le sort » |
| Rue de l'Écluse, maison de l'éclusier | x 457 à 467; maison en (468, 400) | La rue mène de la rue des Marchandises à l'écluse; la maison est au nord du sas |
| Cour des marchandises (45), entrepôts | x 376 à 512, y 288 à 314; voie de la cour des marchandises (heurtoir en x 500) | L'ancienne gare des marchandises, au pied du talus des voies: les entrepôts ont leur quai de chargement sur la voie, leur porte sur la rue des Marchandises |

### 4.3 Les Arcades (centre, x 290 à 512, y 140 à 256, à + 6 m)

| Élément | Où | Pourquoi |
|---|---|---|
| Place des Arcades, fontaine (25) | x 332 à 382, y 172 à 212 | Le salon de la ville |
| Arrêt « Arcades », quais 1 et 2 (24) | rue des Tramways, quai central x 323 à 327, y 192 à 208 | Les deux lignes s'y croisent: la Rapide sur la voie ouest (x 321,5), la Ceinture sur la voie est (x 328,5); vu par la caméra, devant le pignon vitré des Halles |
| Halles (26) | x 292 à 318, y 172 à 212 | Une halle de 14 x 40 m derrière un front de 4 niveaux sur la rue des Tramways; face à l'arrêt, le pignon vitré de la halle (2 niveaux) laisse voir l'arrêt (relecture I2) |
| Bazar Pivoine (27), Galtier (28), Belair (29), cabaret (31) | inchangés dans leur raison | Bazar à l'angle nord-ouest de la place (vitrine au sud); Galtier sur la face sud, sous verrière; Belair au premier étage de l'immeuble d'angle nord-est (5 niveaux, correction P6); le cabaret au fond du passage des Lampions |
| Rue des Tramways, rue Neuve | 14 m | Les deux rues du tram; la rue Neuve longe le mur de soutènement sur les voies (6 m) |
| Rues des Merciers, de la Fontaine, des Abattoirs, des Puces, montée des Escaliers | 12 m | La trame de la vieille ville. Rue des Merciers: la Ceinture passe à 1,1 m du Bazar, qui n'a de ce côté (est) que des glaces sans porte; le trottoir est à l'ouest (correction P4) |
| Square du Chardon, la Gantière (32) | 25 x 25 m, x 452 à 477, y 146 à 171 | Au bout de la rue Basse, au calme, bâti sur trois côtés (relecture I2) |
| Talus boisé de la colline | x 276 à 290, y 150 à 250 | Entre la Mirande et les Arcades, là où le tram sort de terre: décor hors jeu (correction P7) |
| Cour des Anciens Abattoirs, Puces (30) | îlot x 436 à 512, y 202 à 242; cour de 52 x 16 m | Les Puces dans la cour, derrière des immeubles de 4 et 5 niveaux; entrée du public sur la rue des Abattoirs, porche des voitures sur la rue des Puces (correction P5) |
| Rue Basse | y 140 à 146, ruelle en galerie | Au pied de l'escarpement; arcades au rez-de-chaussée (M7) |
| Montée et Escaliers (33) | de l'angle nord-est de la place, puis 140 marches en sept volées de 2 m de large, palier tous les 20 marches | La vieille ville montait au moulin de la colline (M9) |

### 4.4 Les Hauteurs (nord, x 140 à 512, y 0 à 150, à + 30 m)

| Élément | Où | Pourquoi |
|---|---|---|
| Escarpement | y 122 à 140 | La falaise de pierre blonde, 24 m |
| Avenue du Parc, arrêt « Hauteurs » (34) | y 104 à 118 (14 m); arrêt en (322; 111) | La terrasse au haut de l'escarpement; le tram sort du tunnel de la Colline |
| Parc de la Colline (36), tour hertzienne (35), pigeonnier (37), herboristerie (40), maison de Valcourt (41) | voir le plan | Inchangés dans leur raison; le parc va jusqu'au bord est |
| Belvédère (38) et son chemin | (292; 34); lacets de 102 m depuis le jardin des simples | Le point de vue sur la ville; il regarde la Gare par-dessus la Mirande et, au nord-ouest, le front de taille de la carrière (relecture I3) |
| Cimetière de la Colline (44) | x 152 à 248, y 16 à 78; allée du Cimetière depuis la rue des Glycines | Dans la carrière haute; un lieu calme, cyprès, allées; décor qui donne au nord-ouest une raison d'être |
| Rue des Glycines (39, 42, 43) | y 107 à 115 | Pavillons de Corbière, Lamy, Édith au nord, villa de Saint-Vallier au sud (2 niveaux, son jardin vu par la caméra) |

### 4.5 Le tram et ses ouvrages

| Élément | Pourquoi |
|---|---|
| Ceinture (A), sens unique Gare, Port, Arcades, Hauteurs, Gare | Le tour de la ville, sur l'ordre et l'horaire du dossier 03; sur le plan, le tour se fait dans le sens inverse des aiguilles d'une montre (incohérence 1) |
| Rapide (B), Gare et Arcades | Le direct par le viaduc, 246 m; voitures à deux postes de conduite, elle rebrousse à l'arrêt « Gare » |
| Rampe du boulevard et viaduc de la Mirande | 41 m de rampe dans la moitié est du boulevard (0 à 3,8 m), puis le viaduc enjambe le faisceau et le coude de la Mirande et arrive **de plain-pied** sur la rue Neuve (les Arcades sont à + 6 m). Hauteur libre de 5,5 m au-dessus de chaque voie; pente 9,3 % au plus. Les voies 10 et 11 commencent à l'est du viaduc (heurtoirs en x 218) pour qu'il n'ait à franchir d'abord que la voie 9 |
| Pont des Tramways, place de la Tête-de-Pont | La Ceinture franchit la Mirande au sud (rue des Lampistes), tourne dans la place en courbe de 20 m et longe le quai des Tanneurs |
| Pont du Port | La Ceinture monte la rue du Port en rampe de 70 m (8 %) et passe sur les deux voies d'Aubrune |
| Tunnel de la Colline et seconde galerie | Montée de 24 m des Arcades aux Hauteurs en boucle de 30 m de rayon (323 m, 9,1 %); la descente par une seconde galerie sous les Glycines (8,8 %), qui débouche au-dessus de la rue Neuve, à l'ouest des Halles. Deux ouvrages touchent des maisons (B3 revu): la « Maison du Tunnel » et la tranchée devant l'herboristerie (corrections P1 et P2, section 11.5; `plan-ensemble.png` non refait): h-glycines-ne2 devient la « Maison du Tunnel » (le tram traverse son rez-de-chaussée) et la pension est posée sur un soubassement de 2 m; à la montée, tranchée de 22 m (x 324 à 346), bouche sous une butte de 2,5 m qui ferme le trottoir nord de x 346 à 357, herboristerie sur un perron de 1,6 m |
| Pas de piéton sur ces ouvrages | Ils appartiennent à la Compagnie: grille à chaque tête, « règlement 14 bis ». C'est ce qui rend vraie la règle « pas de passage à pied » (03) |
| Chemin de halage et passerelle | Seul passage à pied entre la Gare et les Quais: rue du Terminus, quai de la Mirande, passerelle de 28 m, quai aux Ormes |

### 4.6 La rampe à ciel ouvert: acceptée le 2026-12-29, tracé dans la source, aucun volume construit

![La rampe du tram, vue du dessus, profil et coupe](rampe-du-tram.png)

Source: `dessiner_rampe.py`, qui contrôle ses valeurs et s'arrête si l'une ne tient pas. Demande du tramway: `captures/2026-12-28-tramway/README.md`.

| Élément | Proposition | Pourquoi |
|---|---|---|
| Emprise | x 200 à 208, y 316 à 357, inchangée; ni toit, ni façade | la moitié est du boulevard: rien autour n'a à bouger |
| Murs | deux, **0,25 m** (au plus 0,35 demandé), 1 m au-dessus du tablier | la caisse du modèle mesure 2,44 m et non 2,3: avec 0,35 m il resterait 0,43 m de jeu, avec 0,25 il en reste 0,53 |
| Pente | **9,5 %**, du pied (y **357,7**) à 4,0 m (y 316); demandé: 9,3 %, y 357, 3,8 m | à 3,8 m, le rail passe à 5,3 m au bord de la voie 9 pour 5,5 exigés; 9,5 % est le plus raide admis; les 0,7 m de plus (7 cm de pavé) s'arrêtent au quai de l'arrêt |
| Voies | x 202 (Rapide), x 206 (Ceinture), puis une courbe d'un seul centre (226; 316), rayons 24 et 20 m, sortie à 48,6 degrés | les tracés actuels tournent sur un angle vif en y 316; un seul centre garde 4 m entre les voies, donc deux rames s'y croisent |
| Viaduc | tablier de 0,5 m entre deux poutres qui servent de garde-corps, à plat à 6 m | la hauteur de la rue Neuve, où il arrive |
| Piles | (206,4; 306) quai 9, (223,7; 290) quai 7-8, (239,35; 276,2) quai 5-6 | sur les quais seulement: entre deux voies, un train ne laisserait que 0,3 m; celle du quai 9 est au nord du chemin (y 309), à côté du banc |
| Sous le tablier | 2,9 m au bord sud du quai 9, 5,0 m au bord de la voie 9 | on passe à pied dessous, les bancs et les pigeons restent; le plus haut train fait 3,95 m |
| Pied de la rampe | une grille au ras du pavé, toute la largeur, y 357 à 357,6 | la rame passe, pas les piétons: c'est ce que dit l'avis de la rampe |
| Fin des voies | (248; 264,6) et (250,6; 267,6) | 50 m après le bord nord du quai 9, dernier endroit où l'on marche (40 demandés). Les quais 1 à 8 sont hors jeu dans le prototype |

**À pied, du boulevard à la maison des Tramways.** Pas de traversée au pied de la rampe: au sud de la grille, la Rapide s'arrête contre son butoir et la Ceinture descend. On fait le tour par le passage de l'arrêt (y 379,4), 74 m. **L'arche proposée d'abord sous la rampe est retirée**: elle ne gagnait que 2 m, débouchait dans l'angle que le mur cache, et couvrait 8 m où la caméra perd les joueurs. Un passage doit mener quelque part.

**Le long du mur.** Côté boulevard (la face que la caméra voit), jamais plus de 5,5 m sans rien, du nord au sud: pigeons, affiches (324,5), banc en niche (328,5), tarif des voitures (332), abreuvoir, feu des cochers, escalier de service (344: porte fermée, « service de la voie »), avis de la rampe, banc adossé (352,5). Côté ruelle, la rampe cache le bas du mur à la caméra: deux choses seulement, de vieilles affiches (326) et un banc adossé (353). La caisse de pièces à fouiller est en face, contre la façade, au bout bas de la rampe (211,4; 350), où le mur ne monte plus qu'à 1,4 m sur la ligne de vue; avec elle, ce qui est déjà posé (avis, plan, tarifs, banc). Il reste 2 m de passage entre les deux.

**Les piles et les voyageurs.** Quai 9: 3,8 m libres au nord, 9,5 m au sud, où passe le chemin. Quai 7-8: 3,3 m de chaque côté. Quai 5-6: la pile prévue ne laissait que 0,8 m au sud, elle est déplacée: 1,6 m au sud, 5,0 m au nord.

**Dans la source** (`plan/dehors/eau-et-rail.json`, champ `voies_hautes`): `tablier`, `demi_largeur`, `voies` (`tram-rapide-haute`, `tram-ceinture-haute`, chaque point `[x, y, altitude]`), `piles` (`x`, `y`, `cote`, `quai`), `arches` (vide). Pied à y 357,7 à 0 m, 3,96 m à y 316, puis 6 m à plat.

**Contrôlé** par `pnpm coherence hautefonte` (section « voies en hauteur »; règles dans `pose/voies.json`, `hauteurs`): pente, hauteur du rail au-dessus des voies, hauteur libre sous le tablier là où l'on marche, 1,6 m de quai de chaque côté des piles; une arche ajoutée serait contrôlée aussi (hauteur à pied, matière au-dessus).

À reprendre avec le volume, par la session du tramway: `RAILS_TRAM`, et le bâtiment `rampe-tram`, que citent `tests/tramway.test.ts` et `pose/voies.json`.

### 4.7 Le chantier de l'ouest: accepté le 2026-12-29, rien de posé

![Le chantier de l'ouest, vu du dessus, et sa coupe](chantier-ouest.png)

Source: `dessiner_chantier.py`, qui calcule ce que la caméra montre et mesure le vide.

- **L'ouvrage**: une rue neuve, et d'abord son égout. La ville basse s'étend vers l'ouest; la façade ouest de l'îlot des Aiguilleurs a déjà ses vitrines sur cette rue qui n'existe pas encore. On ouvre donc une fouille de 4 m, étayée, où l'on maçonne une voûte de brique, du nord au sud sous les deux rues barrées. L'immeuble que Belair annonce sur ses affiches (« Derrière cette palissade, on creuse déjà ») viendra de l'autre côté, plus tard.
- **Pourquoi là, contre la palissade**: au plus près, le cadre de 18 m va jusqu'à x -4 et n'atteint jamais ce qui est entre y 342 et 402. Un immeuble en fondation plus à l'ouest ne se verrait pas.
- **Les deux rues continuent**: chaussée et trottoirs se prolongent à l'ouest de x 0, et passent la fouille sur deux ponts de madriers. C'est ce qui manque le plus aujourd'hui: le pavé s'arrête net sur la terre.
- **Les vitrines** gardent un passage de planches de 2 m et un garde-corps.
- **Les tombereaux** tournent dans un seul sens: rue de la Compagnie, pont nord, piste, pont sud, rue du Terminus. Les ornières suivent ce trajet et nul autre.
- **Tout est dans le champ** (relecture du 2026-12-29; le script s'arrête sinon): la cabane du gardien, son feu et les outils passent au sud et à l'est de la fouille, le premier treuil contre le pont. La terre remontée attend en petit tas du côté de la piste, d'où le tombereau l'emporte: plus de remblai à l'ouest, où personne ne le voyait ni ne le chargeait.
- **Vide**: le plus grand passe de 6,5 à 4,5 m, dans ce qui se voit.
- **Hypothèses à confirmer**: l'égout descend vers le canal; le nom de la rue reste à trouver.
- **À faire par le rendu**: la fouille elle-même (un trou étayé, que le sol sache s'ouvrir), les rues prolongées. Des heures pour `beyond`, qui n'en a pas: sans elles, le feu du gardien brûle à midi et le tombereau attend le dimanche.
- **Modèles faits** (script Blender, `assets-src/decors/chantier-ville/`): `site-winch` (le seau de terre), `site-winch-stone` (la pierre qui descend), `red-lantern`. À centrer sur la fouille; ils attendent qu'elle existe.
- **À retirer ou déplacer chez nous**: les douze meubles `ville-chantier-*` de ce bord (hors réverbères), que ce plan remplace; le réverbère (1,5; 415,5) recule à x 4,6.

## 5. Le prototype (`plan-prototype.png`)

### 5.1 Zone H1: la Gare

Zone: x 0 à 224, y 288 à 448 (7 x 5 tuiles). Le lieu du jeu couvre y 280 à 448 (8 m de plus au nord pour le siège).

| Élément | Mesures | Pourquoi dans le prototype |
|---|---|---|
| Quai 9 bis, autorail, voie 9 et sa rame de 6 h 31 | quai 47 x 5 m; autorail 24 m; rame 80 m le long du quai 9 | L'arrivée, les trente premières secondes (10, section 2); étape `arrivee` |
| Quai 9 et bâtiment des voyageurs | quai 9: 122 x 14 m; bâtiment 60 x 14 m, porche de 8 m, parvis de 14 m | La foule de la rame passe le porche sans traverser de voie; la consigne (coffre commun) |
| Place de la Gare, kiosque, boîte jaune | 50 x 40 m | Étape `kiosque`; la foule de la pointe |
| Siège, cour, escalier de secours | 10 niveaux; cour de 3,5 x 39 m | Étape `guichet`, puis `escalier` en intérieur |
| Rue de la Lampisterie (rue témoin) | 14 m, faces de 4 niveaux à l'ouest, 5 et 6 à l'est | La rue commerçante; elle tranche le gabarit et l'angle (H1) |
| Brasserie du Terminus et son intérieur | 30 x 28 m; intérieur 24 x 14 m | Midi pile |
| Arrêt « Gare », rampe, dépôt des trams | quai de 16 m; rampe de 41 m | Le premier tram de la journée part au pied de la rampe |

**Fermeture des bords** (traits épais sur le plan): palissades de chantier Belair (orange) au bout des rues de la Compagnie, du Terminus, des Aiguilleurs, de la Lampisterie, du boulevard; murs pignons (brun) là où le bord coupe un îlot, la maison des Tramways ou le dépôt; grille de la Compagnie (bleu) le long des voies.

**Flux de foule à la pointe** (flèches brunes): de la voie 9 et des voies 10-11 au hall puis à la place (le plus fort), de la place à l'arrêt par la rue des Voyageurs, la Lampisterie dans les deux sens, le boulevard, les employés du hall au siège, l'hôtel et la rue de l'Horloge. Le quai 9 bis n'a pas de flux: « personne n'y passe ».

**Points de vue de l'arrivée** (cadres bleus: l'empreinte au sol de la vue depuis le sud-ouest): V1 descente de l'autorail (scène serrée, 14 m), V2 le quai 9 et la rame, V3 le hall et la consigne, V4 la sortie sur la place (scène à 28 m), V5 le kiosque, la brasserie et la rue des Voyageurs.

**Ce qui est caché de la caméra par défaut**: section 9. Deux endroits du prototype le sont par construction, le marchepied de l'autorail (derrière le siège) et la cour du siège (derrière sa propre façade); leurs scènes ont leur caméra.

### 5.2 Zone H1b: la place des Arcades (relecture I6)

Zone: x 288 à 384, y 160 à 256 (3 x 3 tuiles, 96 x 96 m): la place (50 x 40 m), 70 m de la rue des Tramways (la rue témoin des Arcades: 14 m, front des Halles de 4 niveaux à l'ouest, immeubles de 5 et 6 à l'est), les Halles, le Bazar, Galtier, l'arrêt « Arcades » et le tram en mouvement sur la rue Neuve et la rue des Tramways. Bords: palissades au bout des rues, murs pignons, le mur de la rue Neuve au sud. Elle juge le ressenti d'une rue des Arcades que H1 ne peut pas juger (cahier, H1; HF/10, P0). Sa source de lieu n'est pas écrite: elle demande un second lieu (repère propre) ou un lieu élargi, à décider (question 4).

### 5.3 Report dans la source du lieu

`python3 -I dessiner_plan.py --prototype` écrit, dans `games/la-petite-ligne-2/donnees-src/lieux/hautefonte/plan/dehors/`, les bâtiments (corps d'îlots avec leur porte, repères, quais, rampe, dépôt), les voies, les sols, les zones, le graphe à pied, les arbres et les points d'intérêt de H1, avec leur « pourquoi ». Le mobilier unique se pose avec l'Atelier; ce qui suit une règle répétée (réverbères des rues, lanternes du quai 9) est écrit par le script dans `mobilier.json`, à la suite des lignes de l'Atelier qu'il garde telles quelles (identifiants `reverbere-rue-*` et `lanterne-quai-9-*`, réécrits à chaque passe; section 5.4). Le lieu fabriqué (`donnees/lieux/hautefonte/`) n'est pas livré: sa présence rendrait réel le départ vers Hautefonte.

### 5.4 Meubler et faire vivre la zone du prototype (H0g, 2026-12-05)

Constat de départ (captures H0d et H0e): la place est belle mais vide, peu de mobilier, la gare n'est pas un bâtiment (le hall était un aplat de dalles). Coordonnées de cette section: celles du plan de la ville, qui sont aussi celles du lieu. Toute ligne de `mobilier.json` porte son « pourquoi »; les tableaux ci-dessous en donnent le résumé.

**La Gare Centrale devient un bâtiment.** Le bâtiment des voyageurs est adossé au quai 9 (y 316 à 330): aile ouest de 21 m (salle des bagages, consigne), porche de 8 m dans l'axe de la rue de la Lampisterie, aile est de 31 m (guichets, salle d'attente) que termine la tour de l'Horloge. Ailes de 4 niveaux (13,8 m), pierre grise, rez-de-chaussée « edifice », toit de zinc, portes au sud sur le parvis (vues par la caméra). Devant, un parvis de 14 m (y 330 à 344) prolonge la place.

| Choix | Pourquoi |
|---|---|
| Adossé au quai, pas au bord de la place | Essayé d'abord au bord de la place (y 330 à 344): la diagonale des employés, de la rue de la Compagnie à la rue de l'Horloge, contournait l'aile ouest; le trajet du siège à l'arrêt passait de 189 à 207 m et Valcourt, le voleur, Corbière et Casimir manquaient leur tram (section 11). Adossé au quai, le parvis garde cette diagonale: 189 m, horaires inchangés |
| Un porche ouvert plutôt qu'une porte | Un intérieur n'a qu'une porte: il ne fait pas un passage. Le porche (sol de dalles) est le vestibule et la salle des pas perdus; la verrière qui le couvrirait attend son modèle (manques) |
| 4 niveaux | Face sud vue de plein fouet; vers le nord, il cache 8 m du quai 9 (0,59 x 13,8 m), comme la verrière de 22 m qu'il remplace (section 9: porte de la consigne déjà comptée cachée); le jeu estompe le bâtiment devant le joueur |
| Consigne | Guichet dans le mur nord de l'aile ouest, sur la tête du quai 9 (point `consigne` en 104; 313,5): « derrière la consigne », le quai 9 bis (03) |
| Objets trouvés | Au pied de la tour, guichet au nord sur le quai 9: on perd ses parapluies sur le quai. Porte tournée vers le quai, donc dos à la caméra: on la voit depuis le quai, la planche le confirme |
| Marquise du quai 9 | Une file de poteaux tous les 20 m, chacun avec sa lanterne (`lanterne-quai-9-*`, script), le passage sous les voies (x 150) dégagé; l'auvent attend son modèle |

Distances changées par ce choix (tableaux de la section 6, recalculés): hall (désormais le porche) au siège 89 m (81 avant), place au dépôt des locomotives 169 m (160), quai 9 bis à la Cité 204 m (198), actes 1 à 5 de 0 à 33 m de plus. Les horaires de la section 11 ne bougent pas.

**La place de la Gare (50 x 40 m, plus le parvis de 14 m).**

| Élément | Où (lieu) | Pourquoi |
|---|---|---|
| Terre-plein sablé de 20 x 18 m | x 111 à 131, y 354 à 372 | Le square central d'une place de gare. Au milieu parce que la bande sud de la place (10 m) est cachée par les façades de 5 niveaux de l'îlot de la Lampisterie et que la bande nord est le parvis où sort la foule: le milieu est la seule partie vue et libre. Il se traverse: les allées du porche, du kiosque, de la brasserie et de la rue de la Lampisterie y restent pavées |
| Six tilleuls en grille | angles et milieux des grands côtés (x 112,5 et 129,5) | À 8,5 m de l'axe du porche (x 121), qu'ils laissent libre; au sud-ouest du kiosque et de la terrasse, leur houppier ne les cache pas à la caméra |
| Borne-fontaine | 118,5; 364,5 | Inchangée: « en son centre une borne-fontaine de fonte verte » (03); elle est au milieu du terre-plein |
| Quatre bancs | 115 et 127; 357,5 et 370,5 | Tournés vers la borne-fontaine, à 4 m des allées |
| Station de fiacres | poteau 110,5; 353,5, abreuvoir 111,5; 359,5 | Sur le bord ouest du terre-plein, tête au nord vers le porche d'où viennent les voyageurs; l'abreuvoir pour les chevaux qui attendent. Les voitures attendent leur modèle |
| Candélabres alignés | parvis y 331,5 (x 97,5, 115,5, 126,5, 154,5); place y 345,5 (97,5, 144,5); y 382,5 (97,5, 113,5, 128,5, 144,5) | Trois rangées: le parvis (angles et piliers du porche), le bord nord et le bord sud de la place (angles et débouché de la rue de la Lampisterie). Hors des deux cases devant chaque porte |
| Colonnes d'affiches | 131,5; 349,5, 108,5; 372,5, 134,5; 373,5 | À la sortie du porche (le premier regard), à l'angle sud-ouest du terre-plein, au sud du kiosque vers la rue des Voyageurs; chacune tournée vers son flux, à 3 m au moins de lui |
| Bancs du parvis | 111, 134, 148; 330,5 | Dos aux ailes, tournés vers la place, hors des cases devant les portes des ailes (x 106 et 141) |
| Kiosque de Nanou, boîte jaune | inchangés | Le kiosque au sud-est du porche, guichet à l'ouest; la boîte du matin à l'angle nord-ouest, sur le chemin du siège |
| Terrasse de la brasserie | six jardinières en x 138,5; ardoise du menu 144,5; 366,5; deux lanternes de porte 145,5; 368,5 et 372,5 | Les jardinières ferment la terrasse côté place et bordent l'allée de la porte (y 367 à 371) sans la fermer; les lanternes éclairent la terrasse jusqu'à 23 h (vu de nuit) |
| Diagonales retirées du graphe | porche à l'angle sud-est, angle nord-ouest à l'angle sud-est, centre à l'angle sud-est | Elles coupaient le terre-plein, le kiosque et la terrasse; on passe par la brasserie ou la rue des Voyageurs |

**Les rues (règles répétées, par le script).**

| Règle | Où | Pourquoi |
|---|---|---|
| Réverbères en quinconce tous les 27 m | les deux trottoirs, au bord de la bordure (les 2 m côté façades restent aux passants); hors des carrefours, des portes (3 m), des nœuds, des rails et des arbres | 49 réverbères dans neuf rues. Boulevard: trottoir ouest seulement, tous les 24 m, au milieu d'un intervalle sur deux entre les tilleuls (le pas des arbres est de 12 m); le côté est porte le tram et la rampe. Contre-allée du Buffet et rue de la Compagnie le long de la place: côté ouest seulement (l'autre trottoir a ses tilleuls ou la place ses candélabres) |
| Arbres du boulevard | inchangés (tilleuls tous les 12 m, trottoir ouest) | La rangée est cède la place au tram |
| Rails du tram | Ceinture x 206 de la rampe au bord sud, Rapide x 202 jusqu'à l'arrêt (elle rebrousse), aiguillage du dépôt | Dans une bande pavée de 3 m (arête « voie du tram dans la chaussée du boulevard ») entre la chaussée et le quai de l'arrêt: le rail ne se pose plus sur du ballast. Rien sur la rampe, volume plein |
| Arrêt « Gare » | abri 210; 363,5, banc 210,5; 367,5, poteau 208,5; 359,5, horaires 210,5; 371,5 | Sur le quai du tram, tournés vers la voie (ouest); abri, banc et horaires au fond du quai, 2,5 m libres au bord |
| Boîtes aux lettres | la boîte jaune du matin seulement | La seule que l'histoire demande dans la zone (celle du soir est aux Hauteurs) |
| Vitrines des commerces nommés | brasserie (rez-de-chaussée « commerces », ardoise, lanternes), kiosque | Les autres boutiques de la rue de la Lampisterie (lampisterie, café, tabac, mercerie) ont leurs vitrines anonymes: enseignes et noms attendent (manques) |

**Ce que le moteur ne sait pas encore dessiner** (déclaré dans `histoire.json`, `manques`, avec ce qui le remplace en attendant): verrière, marquise de quai, façade de gare (fronton, horloge de façade, baies sans balcons d'immeuble), colonne d'affiches ronde, candélabre à plusieurs lanternes, abri de tram, fiacres et taxis, horloge publique, bouches d'égout et bornes, grilles d'arbres, enseignes en potence et vitrines nommées, rails de tram noyés sans traverses et rails sur la rampe, passages cloutés, foule.

**Vue témoin F9** (relevé de performances chez le client): le point de la place où la densité d'objets est la plus forte est **devant la porte de la brasserie, x 140, y 368**: 34 objets à moins de 14 m (la terrasse et ses 16 chaises, 4 tables, 6 jardinières, l'ardoise, les deux lanternes, deux colonnes, le kiosque, les tilleuls est du terre-plein, deux candélabres). Relever F9 à la caméra du jeu, cadrée sur ce point, à midi puis à 21 h 30 (lanternes et fenêtres allumées). Compte du dehors du prototype: 138 objets (121 meubles et 17 tilleuls), 54 sur la place.

**Ce qui se lit comme une grande ville, ce qui manque encore** (captures `captures/2026-12-05-hautefonte-h0g/`). Se lit: la place a une composition (parvis, square planté au milieu, kiosque, terrasse fermée de jardinières, rangées de candélabres), les rues ont un rythme de réverbères, le boulevard ses tilleuls, ses rails et son arrêt meublé; la nuit, les lanternes de la brasserie et du porche dessinent des îlots de lumière. Manque: la foule (le parvis de 14 m et la moitié nord de la place restent un grand vide pavé à 28 m), les véhicules (fiacres, tram à l'arrêt), une façade qui dise « gare » (les ailes ressemblent à des immeubles de rapport), les colonnes qui sont des chevalets de 1,5 m, la nuit où seules les six lampes les plus proches s'allument (`MAX_LAMPS`).

### 5.5 Grande, jamais vide: la mesure de densité (cahier `12-densite.md`)

H0j, 2026-12-05. La règle du client (« grande, jamais vide ») devient un **contrôle** du plan: `dessiner_plan.py`, section 13, mesure la zone du prototype avec les définitions du cahier (1.4) et signale chaque dépassement de ses seuils (1.3) avec ses coordonnées (lignes `DÉPASSEMENT` à la sortie du script, tableau ci-dessous). Image: `plan-densite.png` (carte de chaleur des vides à 12 h 15, `rsvg-convert plan-densite.svg -o plan-densite.png`).

**Ce que le script mesure.** Les cases marchables du lieu (zones Q et G, hors bâtiments pleins et voies, atteignables à pied depuis la place) reçoivent un type d'endroit (`ENDROITS`: place, hall et quai, rue commerçante, boulevard, cour, rue secondaire par défaut); les vides voulus (`VIDES_VOULUS`) en sortent, chacun avec sa raison. Les éléments comptés: les meubles de `mobilier.json` (VOIR, FAIRE, INTERAGIR déduits des briques de leur fiche, puis des tableaux `DENSITE_TYPE` et `DENSITE_ID` du script, sans aucun champ nouveau dans les données), les ressources, les points d'intérêt, les portes d'intérieur et les devantures de 8 bis (faces sud et ouest des rues commerçantes seulement, règle 5 du cahier). La foule vient de `foule.json`, lue sans y toucher: un couloir actif (densité 0,3 et plus à l'heure) vaut R = 0 sur ses trottoirs et jusqu'à 2 VOIR par cadre. Aux cinq heures du cahier: part des centres (grille de 2 m) qui tiennent VOIR, FAIRE et INTERAGIR dans le cadre de 18 x 13,2 m (colonne « plan »: tous les éléments posés; colonne « moteur »: ceux que le jeu sait faire aujourd'hui), plus grand vide, surface creuse (plus grande composante à plus de 6,6 m de tout), plus long trajet sans rencontre sur le graphe à pied (coupé à une rencontre, à un vide voulu et au changement de type). Un dépassement accepté s'écrit dans `EXCEPTIONS_DENSITE` avec sa raison; une exception qui ne couvre plus rien est une erreur. Limite: l'occultation par les façades n'est pas modélisée (cahier 1.2, règle 5: « occultation non vérifiée »).

**Avant et après, à 12 h 15** (avant: la source du 2026-12-05 au matin, devantures comprises; après: les poses et corrections de cette section).

| Type d'endroit | Plus grand vide (avant, après; seuil) | Surface creuse (avant, après) | Trajet sans rencontre (avant, après; seuil) | Centres qui tiennent |
|---|---|---|---|---|
| place | 14,5 m, 13,3 m; 8 m | 197 m², 123 m² | 59 m, 59 m; 12 m | 0 %, 0 % |
| hall et quai de gare | 39,1 m, 13,3 m; 9 m | 286 m², 134 m² | 104 m, 42 m; 20 m | 0 %, 0 % |
| rue commerçante | 36,1 m, 15,0 m; 6 m | 54 m², 42 m² | 51 m, 10 m; 8 m | 0 %, 0 % |
| boulevard | 50,3 m, 26,5 m; 9 m | 374 m², 297 m² | 181 m, 130 m; 15 m | 0 %, 0 % |
| rue secondaire | 54,5 m, 46,2 m; 9 m | 1 915 m², 1 523 m² | 222 m, 115 m; 20 m | 0 %, 0 % |
| cour d'îlot | (fermée) 11,4 m; 8 m | 93 m² | 44 m; 15 m | 0 % |

Lecture: les vides et les trajets baissent partout, aucun type ne tient encore ses seuils, et aucun centre ne tient les trois minimums: le VOIR manque presque partout (6 par cadre sur la place, 3 dans une rue secondaire; aujourd'hui 0 à 2 hors de la foule). Le cadre de 18 x 13,2 m est petit: un élément à plus de 9 m en travers ou 6,6 m en profondeur n'y compte pas.

**Ce qui est posé** (Atelier, 59 meubles et une ressource; le « pourquoi » de chacun est dans `mobilier.json` et `nature.json`). Quai 9: troisième banc vers les heurtoirs, deux indicateurs de quai (devant le porche, vers l'est), le ballast qui scintille au pied des heurtoirs (fouille, fiche `fouille-ballast`); quai 9 bis: l'avis « Règlement 14 bis ». Place et parvis: coin de musique (pupitre, `perform`), plan du quartier, marchand de marrons (brasero), banc ouest, banc et plaque du carillon au pied de la tour. Rue de la Compagnie: banc du releveur contre la clôture, avis de la Compagnie, affiche de la palissade; café des Employés (deux tables, quatre chaises, ardoise) à l'angle des Aiguilleurs. Rue des Aiguilleurs: banc, chaises du rempailleur, affiche de palissade. Rue du Terminus: étal de la boulangerie, cagettes des quatre-saisons, deux bancs, affiche de palissade. Rue de la Lampisterie: café (deux tables, quatre chaises), ardoise du tabac, caisse « tout à 1 € », étal de la lampisterie, présentoir de la librairie, banc et boîte aux lettres de la Cité. Rue des Voyageurs: cagettes et caisse à la porte de service de la brasserie. Boulevard: trois bancs sous les tilleuls, le fleuriste, la table du Buffet sous les arbres, le banc de la contre-allée. Cour de la loge: pompe, corde à linge, banc, tableau des locataires, tonneau des palets, bois des locataires. Regardé à la caméra: ce qui est posé contre une façade est ou nord (dos à la caméra) est caché par l'immeuble; le banc et la table du Buffet, le banc des Aiguilleurs ont été passés sur le trottoir d'en face pour cette raison. Restent cachés à la caméra par défaut, faute d'enseigne en drapeau: la caisse, l'étal et le présentoir du trottoir ouest de la Lampisterie (cahier 1.2, règle 5).

**En attente** (tableau ci-dessous, généré): l'objet est posé, la brique ou la donnée manque. Les cinq briques nouvelles (`read` pour les affiches, plans, ardoises, avis, poteaux; `browse` pour l'étal de la lampisterie), les commerces de Hautefonte (café des Employés, café de la Lampisterie, Buffet, marrons, fleuriste, boulangerie, kiosque), la fiche de jeu des palets, la fiche de la caisse « tout à 1 € », l'étape de quête des points de l'histoire, l'atlas des vitrines garnies (devantures). Sans objet posé, faute de modèle: les pigeons du quai et de la place (`feed`), le chat de cour (`feed`), le musicien et le haut-parleur (`listen`), le poinçonneur, le crieur, le rémouleur, le cireur, le portier et ses malles, le commis, les enfants au ballon, le triporteur, la pièce au caniveau (fiche de ressource sans outil à écrire), le guichet des objets trouvés (`demande`).

**Corrections du plan (relevé du tech-artist).** Sol d'un seul tenant: la place, le parvis, le porche et la cour prennent la nature de sol des arêtes qui les traversent (`NATURE_SOL_D_UN_TENANT`), l'arête du porche le couvre d'un mur à l'autre (8 m), plus aucune arête en biais à travers le terre-plein ni le trottoir de la rue de la Compagnie (allées droites du terre-plein: porche-Lampisterie et kiosque, nœud `terre-plein-s`; le parvis rejoint la rue de la Compagnie à angle droit, nœud `comp-331`; trajet du siège à l'arrêt allongé de 3 m). Voies: l'aiguillage de la 9 bis passe de x 106,7 à x 100,7, la déviation ne touche plus l'angle de la grille de la tête du quai 9. Cour de la loge ouverte: le corps est de l'îlot des Aiguilleurs est est coupé par le passage de 4 m de la porte cochère (le moteur ne sait pas encore un passage voûté sous l'immeuble), le graphe entre dans la cour. Rails encastrés et plaques d'égout: le schéma strict de `eau-et-rail.json` n'a pas de champ « encastré » et le catalogue n'a pas de plaque d'égout; les deux sont déclarés dans `histoire.json` (`manques`), avec les tracés `tram-*` à reconnaître et la règle de pose des plaques. Cour de la Cité: non étendue (question ci-dessous).

**Ce qui fermerait les dépassements qui restent.** Place et quai: le VOIR des pigeons, des figures (poinçonneur, musicien, portier) et des véhicules (fiacres, rames), puis les briques `read` et `feed`; le vide du parvis ouest (96; 337) tient à la seule sortie du porche vers la rue de la Compagnie: une figure de crieur de journaux. Rue commerçante: le FAIRE des commerces (café, tabac, mercerie), les vitrines garnies, les enseignes en drapeau du trottoir ouest. Boulevard: le bout sud (207; 447) est le trottoir est entre le rail de la Ceinture et le dépôt des trams, à fermer par le plan (bordure du quai de tram) ou à déclarer vide voulu; la contre-allée attend le cireur et la terrasse du Buffet. Rues secondaires: la bande de 6 m entre le bord ouest du lieu et l'îlot des Aiguilleurs ouest (x 0 à 6, y 334 à 413) est un reste du cadre sans rue, à fermer (zone hors jeu) plutôt qu'à remplir; ailleurs, les portes d'immeuble du kit de façade (une tous les 18 m) et les figures de métier. Cour: le chat (`feed`), la remise à vélos, les palets (fiche de jeu).

**Seconde passe (H0q, 2026-12-27)**: parvis est, boulevard, Lampisterie, rues hors façades, quai 9, cour de la loge, façade du dépôt des trams (atelier et trois halles, une voie par porte cochère), terre-plein à bordure du boulevard (file ouest de 6 m, terre-plein de 4 m, file est de 4 m, à la place des 14 m de chaussée du tableau 5), passage de l'autorail dans la grille du quai 9 bis, guichet du kiosque au sud et point `consigne`. Détail, vides voulus et mesure avant et après: `12-densite.md`, 4.1 et 8.

<!-- genere:densite-cadres:debut -->
| Type d'endroit | Seuils (VOIR, FAIRE, INTERAGIR; trajet; vide) | Heure | Centres qui tiennent (plan / moteur) | Plus grand vide | Surface creuse | Plus long trajet sans rencontre |
|---|---|---|---|---|---|---|
| place | 6, 2, 4; 12 m; 8 m | 7 h | 5 % / 1 % | 7,2 m (104; 352) | 5 m² | 3 m |
| place | 6, 2, 4; 12 m; 8 m | 8 h 15 | 7 % / 2 % | 6,7 m (110; 346) | 2 m² | 3 m |
| place | 6, 2, 4; 12 m; 8 m | 12 h 15 | 9 % / 2 % | 6,7 m (110; 346) | 2 m² | 3 m |
| place | 6, 2, 4; 12 m; 8 m | 15 h | 9 % / 2 % | 7,1 m (102; 330) | 4 m² | 5 m |
| place | 6, 2, 4; 12 m; 8 m | 18 h | 9 % / 2 % | 6,7 m (110; 346) | 2 m² | 3 m |
| place | 6, 2, 4; 12 m; 8 m | 19 h 15 | 9 % / 2 % | 7,2 m (98; 372) | 10 m² | 5 m |
| place | 6, 2, 4; 12 m; 8 m | 20 h 45 | 5 % / 0 % | 8,0 m (126; 342) | 10 m² | 5 m |
| place | 6, 2, 4; 12 m; 8 m | 22 h (nuit) | 7 % / 4 % | 8,2 m (126; 344) | 12 m² | 5 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 7 h | 1 % / 0 % | 10,7 m (202; 420) | 74 m² | 16 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 8 h 15 | 7 % / 3 % | 10,7 m (202; 420) | 64 m² | 9 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 12 h 15 | 8 % / 5 % | 10,7 m (202; 420) | 64 m² | 9 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 15 h | 8 % / 5 % | 10,7 m (202; 420) | 64 m² | 9 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 18 h | 8 % / 5 % | 10,7 m (202; 420) | 64 m² | 9 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 19 h 15 | 4 % / 0 % | 10,7 m (202; 420) | 74 m² | 24 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 20 h 45 | 1 % / 0 % | 13,4 m (200; 388) | 132 m² | 44 m |
| boulevard | 5, 1, 3; 15 m; 9 m | 22 h (nuit) | 29 % / 5 % | 11,6 m (208; 392) | 157 m² | 20 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 7 h | 24 % / 1 % | 7,1 m (116; 396) | 4 m² | 5 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 8 h 15 | 46 % / 13 % | 5,1 m (116; 396) | 0 m² | 5 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 12 h 15 | 51 % / 17 % | 5,5 m (120; 434) | 0 m² | 5 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 15 h | 50 % / 15 % | 5,5 m (120; 434) | 0 m² | 5 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 18 h | 51 % / 17 % | 5,5 m (120; 434) | 0 m² | 5 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 19 h 15 | 51 % / 15 % | 5,5 m (120; 434) | 0 m² | 5 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 20 h 45 | 20 % / 0 % | 8,1 m (122; 416) | 21 m² | 6 m |
| rue commerçante | 6, 2, 5; 8 m; 6 m | 22 h (nuit) | 45 % / 12 % | 9,0 m (122; 416) | 35 m² | 19 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 7 h | 26 % / 7 % | 13,9 m (40; 332) | 358 m² | 22 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 8 h 15 | 31 % / 11 % | 13,9 m (40; 332) | 349 m² | 22 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 12 h 15 | 31 % / 11 % | 13,9 m (40; 332) | 349 m² | 22 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 15 h | 29 % / 9 % | 13,9 m (40; 332) | 451 m² | 37 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 18 h | 32 % / 11 % | 13,9 m (40; 332) | 349 m² | 22 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 19 h 15 | 25 % / 7 % | 13,6 m (40; 334) | 423 m² | 34 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 20 h 45 | 24 % / 5 % | 13,6 m (40; 334) | 423 m² | 34 m |
| rue secondaire | 3, 1, 2; 20 m; 9 m | 22 h (nuit) | 51 % / 19 % | 14,4 m (224; 358) | 448 m² | 37 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 7 h | 19 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 8 h 15 | 19 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 12 h 15 | 19 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 15 h | 19 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 18 h | 19 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 19 h 15 | 19 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 20 h 45 | 29 % / 16 % | 6,6 m (74; 404) | 0 m² | 0 m |
| cour d'îlot | 3, 1, 2; 15 m; 8 m | 22 h (nuit) | 87 % / 75 % | 6,6 m (74; 404) | 0 m² | 0 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 7 h | 7 % / 1 % | 7,8 m (172; 316) | 6 m² | 11 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 8 h 15 | 7 % / 1 % | 7,8 m (172; 316) | 6 m² | 11 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 12 h 15 | 1 % / 1 % | 10,0 m (148; 304) | 12 m² | 15 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 15 h | 1 % / 1 % | 10,0 m (148; 304) | 12 m² | 15 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 18 h | 7 % / 1 % | 7,8 m (172; 316) | 6 m² | 11 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 19 h 15 | 7 % / 1 % | 7,8 m (172; 316) | 6 m² | 11 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 20 h 45 | 1 % / 0 % | 10,0 m (148; 304) | 43 m² | 47 m |
| hall et quai de gare | 4, 1, 2; 20 m; 9 m | 22 h (nuit) | 20 % / 14 % | 10,0 m (148; 304) | 43 m² | 45 m |
<!-- genere:densite-cadres:fin -->

Trois lectures côte à côte (part des centres, plus grand vide, plus long trajet sans rencontre). Les fiacres et les charrettes immobiles s'en iront quand la circulation roulera: aucun ne se lève sans que son remplaçant soit posé. Les points de l'histoire ne comptent que pendant leur étape.

<!-- genere:densite-variantes:debut -->
| Heure | Mesure | place | boulevard | rue commerçante | rue secondaire | cour d'îlot | hall et quai de gare |
|---|---|---|---|---|---|---|---|
| 12 h 15 | aujourd'hui | 9 %, 6,7 m, 3 m | 8 %, 10,7 m, 9 m | 51 %, 5,5 m, 5 m | 31 %, 13,9 m, 22 m | 19 %, 6,6 m, 0 m | 1 %, 10,0 m, 15 m |
| 12 h 15 | après branchement, sans les 15 véhicules à lever ni leurs remplaçants | 8 %, 7,4 m, 3 m | 7 %, 10,7 m, 9 m | 44 %, 5,7 m, 5 m | 26 %, 13,9 m, 49 m | 19 %, 6,6 m, 0 m | 1 %, 10,0 m, 15 m |
| 12 h 15 | pendant l'étape de l'histoire | 9 %, 6,7 m, 3 m | 8 %, 10,7 m, 9 m | 51 %, 5,5 m, 5 m | 31 %, 13,9 m, 22 m | 19 %, 6,6 m, 0 m | 1 %, 10,0 m, 15 m |
| 19 h 15 | aujourd'hui | 9 %, 7,2 m, 5 m | 4 %, 10,7 m, 24 m | 51 %, 5,5 m, 5 m | 25 %, 13,6 m, 34 m | 19 %, 6,6 m, 0 m | 7 %, 7,8 m, 11 m |
| 19 h 15 | après branchement, sans les 15 véhicules à lever ni leurs remplaçants | 8 %, 7,4 m, 5 m | 4 %, 10,7 m, 24 m | 44 %, 5,7 m, 5 m | 20 %, 13,6 m, 49 m | 19 %, 6,6 m, 0 m | 7 %, 7,8 m, 11 m |
| 19 h 15 | pendant l'étape de l'histoire | 9 %, 7,2 m, 5 m | 4 %, 10,7 m, 24 m | 51 %, 5,5 m, 5 m | 25 %, 13,6 m, 34 m | 19 %, 6,6 m, 0 m | 7 %, 7,8 m, 11 m |
| 22 h | aujourd'hui | 7 %, 8,2 m, 5 m | 29 %, 11,6 m, 20 m | 45 %, 9,0 m, 19 m | 51 %, 14,4 m, 37 m | 87 %, 6,6 m, 0 m | 20 %, 10,0 m, 45 m |
| 22 h | après branchement, sans les 15 véhicules à lever ni leurs remplaçants | 7 %, 8,2 m, 5 m | 27 %, 11,6 m, 27 m | 37 %, 9,0 m, 19 m | 45 %, 15,2 m, 49 m | 87 %, 6,6 m, 0 m | 20 %, 10,0 m, 45 m |
| 22 h | pendant l'étape de l'histoire | 8 %, 8,2 m, 5 m | 29 %, 11,6 m, 20 m | 45 %, 9,0 m, 19 m | 51 %, 14,4 m, 37 m | 87 %, 6,6 m, 0 m | 20 %, 10,0 m, 45 m |
<!-- genere:densite-variantes:fin -->

D'autres moments, mêmes seuils (part des centres, plus grand vide). « Sans la foule » retire ses couloirs: à 22 h elle est réglée à 0,324 pour un seuil de 0,3. « Après une journée de jeu »: ce qui ne se prend qu'une fois par jour est pris.

<!-- genere:densite-lectures:debut -->
| Moment | place | boulevard | rue commerçante | rue secondaire | cour d'îlot | hall et quai de gare |
|---|---|---|---|---|---|---|
| mardi, 12 h 15 | 9 %, 6,7 m | 8 %, 10,7 m | 51 %, 5,5 m | 31 %, 13,9 m | 19 %, 6,6 m | 1 %, 10,0 m |
| mardi, 18 h | 9 %, 6,7 m | 8 %, 10,7 m | 51 %, 5,5 m | 32 %, 13,9 m | 19 %, 6,6 m | 7 %, 7,8 m |
| mardi, 22 h | 7 %, 8,2 m | 29 %, 11,6 m | 45 %, 9,0 m | 51 %, 14,4 m | 87 %, 6,6 m | 20 %, 10,0 m |
| mardi, après une journée de jeu, 12 h 15 | 6 %, 6,7 m | 6 %, 10,7 m | 24 %, 5,8 m | 27 %, 13,9 m | 9 %, 6,6 m | 1 %, 10,0 m |
| mardi, après une journée de jeu, 18 h | 6 %, 6,7 m | 6 %, 10,7 m | 23 %, 5,8 m | 28 %, 13,9 m | 9 %, 6,6 m | 7 %, 7,8 m |
| mardi, après une journée de jeu, 22 h | 2 %, 8,2 m | 29 %, 11,6 m | 24 %, 10,1 m | 51 %, 14,4 m | 84 %, 6,6 m | 20 %, 10,0 m |
| mardi, sans la foule, 22 h | 5 %, 9,2 m | 20 %, 11,6 m | 31 %, 9,5 m | 37 %, 14,4 m | 87 %, 6,6 m | 20 %, 10,4 m |
| mardi, 22 h 30 | 5 %, 9,2 m | 14 %, 11,6 m | 33 %, 9,5 m | 36 %, 14,4 m | 87 %, 6,6 m | 20 %, 10,4 m |
| dimanche, 10 h | 7 %, 7,1 m | 7 %, 10,7 m | 50 %, 5,5 m | 29 %, 13,9 m | 19 %, 6,6 m | 1 %, 10,0 m |
| dimanche, 15 h | 5 %, 7,1 m | 8 %, 10,7 m | 48 %, 5,5 m | 28 %, 13,9 m | 19 %, 6,6 m | 1 %, 10,0 m |
| dimanche, 19 h 15 | 5 %, 7,2 m | 2 %, 10,7 m | 52 %, 5,5 m | 25 %, 13,6 m | 19 %, 6,6 m | 7 %, 7,8 m |
<!-- genere:densite-lectures:fin -->

Ce que ces moments disent:

- **La nuit tient par sa foule.** Sans elle, à 22 h, la rue commerçante passe de 42 à 31 %, la rue secondaire de 50 à 37, le boulevard de 27 à 19. À 22 h 30, la foule est descendue sous le seuil: c'est déjà ce qu'on lit. Restent la cour (51 %) et le hall (20 %), qui n'en dépendent pas.
- **Après une journée de jeu, la rue de la Lampisterie perd la moitié de ses cadres** (54 à 25 %): son FAIRE est fait de choses à prendre une fois par jour. Il lui faut des gestes qui durent.
- **Le dimanche ressemble au mardi**: presque aucune boutique n'a d'heures du dimanche, seul le marché ferme plus tôt.

<!-- genere:densite-nuit:debut -->
| À 22 h | place | boulevard | rue commerçante | rue secondaire | cour d'îlot | hall et quai de gare |
|---|---|---|---|---|---|---|
| règle du cahier | 7 % | 29 % | 45 % | 51 % | 87 % | 20 % |
| sans ce qui n'est dans aucune flaque de lumière | 4 % | 16 % | 31 % | 32 % | 18 % | 13 % |
<!-- genere:densite-nuit:fin -->

<!-- genere:densite-releve:debut -->
Relevé du jeu: 414 vitrines, dont 102 sur un sol où l'on marche; clients assis: 0 à 7 h, 4 à 8 h 15, 13 à 12 h 15, 2 à 15 h, 12 à 18 h, 9 à 19 h 15, 6 à 20 h 45, 7 à 22 h. Empreinte `87da71ec9ed7`.
<!-- genere:densite-releve:fin -->

**La mesure a changé le 2026-12-29 (accord du client, question 68), puis s'est durcie le 30** (relecture VH01 à VH08). **Aucun seuil n'a bougé, aucun rayon, aucun cadre.**

Ce qui est entré le 29:

- **Vitrines** (`devanture`, VOIR): celles que le jeu peint, sur un sol où l'on marche, faces sud et ouest seulement. Elles remplacent l'estimation « une tous les 6,5 m ». Elles comptent de 6 h à 21 h, comme leur éclairage; celles de la Brasserie jusqu'à 23 h. Un seul type pour tous les genres: au plus la moitié du VOIR d'un cadre.
- **Clients** (`client-de-terrasse`, VOIR): ceux qui sont assis à la minute mesurée, un mardi; des trois foules essayées, celle qui en assied le moins.
- **Mobilier neuf**: les briques `read`, `listen`, `feed` et `browse` donnent VOIR et INTERAGIR; `wait` donne INTERAGIR seul (un quai où l'on attend n'est pas à voir). Quatre types sans brique remplacent un type déjà compté: `horloge-sur-pied`, `etal-de-tourtes`, `etal-de-la-boulangerie`, `etal-de-marche`.
- **Pots de fleurs**: les onze pots comptent, car on peut vraiment les sentir (« Ça sent la terre mouillée, et un peu le géranium. »). Leur poids: 12 points sur la rue commerçante à midi, 4 sur le boulevard, 2 sur la place.
- **Heures**: un meuble ne compte que s'il est là (`quand`) et si le commerce qu'il ouvre est ouvert.

Ce qui s'est durci le 30:

- **Un banc ne donne plus FAIRE** (VH01): « Jouer ici » s'efface sans instrument en main. Il reste s'asseoir, donc INTERAGIR.
- **Un vide n'est plus voulu parce qu'il est caché à la caméra** (VH03): le jeu efface l'immeuble dès qu'un joueur marche derrière. La cour du siège sort donc des vides voulus: ses 38 m de couloir donnaient alors le plus grand vide de la ville: 30,7 m en (46; 282) au tableau, en réalité 39,1 m sans le guichet des badges, qui comptait à toute heure (DU05). Elle est remplie depuis, sur son bord est seulement: la façade et le milieu restent droits et libres pour qui compte ses pas. Le quai 9 bis reste voulu, pour sa raison d'histoire; son vide s'affiche quand même au tableau.
- **Plus de boutique dans la cour de la loge**: 22 vitrines y étaient peintes. Ses façades ont de grandes baies d'atelier, éclairées le soir (champ `cour` du gabarit d'immeuble; image: `../../captures/2026-12-29-la-lampisterie/cour-sans-boutique.webp`, un essai pris avant la livraison: le champ n'est entré que le 30). La cour ne tient plus que 2 % de jour, au lieu de 16: elle a de quoi s'asseoir et lire, presque rien à faire. Les deux tableaux qui suivent datent d'avant cette correction.
- **Les ardoises et le présentoir rentrent avec leur commerce**: kiosque à 21 h, tabac et librairie à 19 h, cafés et brasserie à 23 h avec leurs chaises (celle de la porte de la Brasserie restait dehors toute la nuit jusqu'au 30 au soir).
- **Le tableau des dépassements dit la pire heure**, et la nuit partout (VH07).
- Le relevé vient du jeu: `vivant-densite.json`, refait par `pnpm densite:vivante`. `tests/densite-vivante.test.ts` refuse un relevé périmé, un relevé effondré, et un plan.md qui n'en vient pas.

Durci encore le 30, après la relecture DU02 à DU05 (aucun seuil n'a bougé):

- **Trois heures de plus**: 7 h, 19 h 15 et 20 h 45, les bords du jour, avec les seuils de jour. La rue commerçante y tombe à 18, 18 et 21 %, contre 53 à 18 h: les boutiques ferment toutes à 19 h, et les vitrines éclairées n'y suffisent pas.
- **Après branchement**: quatorze fiacres et charrettes immobiles comptent aujourd'hui et s'en iront quand la circulation roulera. Le tableau des lectures montre la ville sans eux.
- **Les pots du fleuriste ne comptent plus comme un achat**: au boulevard, on ne fait que les sentir. Les seaux de la rue de la Lampisterie, eux, se cueillent vraiment.
- **Les points de l'histoire sortent du compte**: la descente de l'autorail, la boîte jaune et le guichet des badges n'apportent rien avant ni après leur étape. Ils ont leur ligne, et le guichet ses heures (8 h 30 à 18 h, pause de midi à 13 h).

**Les fermetures s'étalent** (30 au soir): tout fermait à 19 h. Les métiers ferment maintenant l'un après l'autre: le marché, les quatre-saisons, le crémier et le chapelier à 19 h; la librairie, le bazar et le fleuriste à 19 h 30; Isidore Quinquet à 19 h 45, une lampe se vend quand le jour baisse; la boulangerie et son dépôt à 20 h; le tabac à 20 h 30, après avoir ouvert le premier, à 6 h 30. Paulette passe du parvis à la rue de la Lampisterie dès 19 h, le veilleur arrive quand le marché plie. Ce qui se donne, boîte à livres comprise, reste de 6 h 30 à minuit.

| Rue commerçante, avant → après | Centres qui tiennent | Plus grand vide |
|---|---|---|
| 7 h | 18 → 23 % | 12,4 → 7,1 m |
| 19 h 15 | 18 → 52 % | 7,1 → 5,7 m |
| 20 h 45 | 21 → 22 % | 9,2 → 8,0 m |
| 22 h | 50 → 50 %, puis 42 % sans feu solitaire | 9,2 → 8,1 m |

20 h 45 reste le creux (22 %): les seuils de jour courent jusqu'à 21 h, et le dernier rideau vient de tomber. À remplir par des gens, pas par des meubles: c'est noté pour le lot Foule (`figures-de-nuit.md`).

Centres qui tiennent, avant la question 68, le 29, puis le 30 (le plan n'a presque pas bougé, c'est la mesure):

| Endroit | 8 h 15 | 12 h 15 | 15 h | 18 h | 22 h |
|---|---|---|---|---|---|
| place | 0, 16, **8 %** | 0, 19, **9 %** | 0, 18, **9 %** | 0, 19, **9 %** | 6, 18, **5 %** |
| boulevard | 5, 11, **6 %** | 5, 14, **8 %** | 4, 12, **8 %** | 5, 13, **8 %** | 12, 18, **18 %** |
| rue commerçante | 16, 47, **47 %** | 16, 54, **54 %** | 16, 53, **53 %** | 16, 53, **53 %** | 28, 27, **24 %** |
| rue secondaire | 17, 39, **27 %** | 17, 39, **27 %** | 15, 37, **25 %** | 17, 41, **28 %** | 31, 34, **34 %** |
| cour d'îlot | 0, 37, **16 %** | 0, 37, **16 %** | 0, 37, **16 %** | 0, 37, **16 %** | 17, 51, **51 %** |
| hall et quai de gare | 1, 18, **7 %** | 1, 11, **1 %** | 1, 11, **1 %** | 1, 18, **7 %** | 1, 44, **20 %** |

Ce que pèse chaque part (12 h 15 puis 22 h, le 30, avant le remplissage ci-dessous):

| | Place | Boulevard | Rue commerçante | Rue secondaire | Cour | Hall et quai |
|---|---|---|---|---|---|---|
| tout | 9, 5 % | 8, 18 % | 54, 24 % | 27, 34 % | 16, 51 % | 1, 20 % |
| sans les vitrines | 9, 5 % | 8, 18 % | 37, 24 % | 19, 32 % | 2, 51 % | 1, 20 % |
| sans les clients | 9, 5 % | 6, 13 % | 51, 21 % | 26, 32 % | 16, 51 % | 1, 20 % |
| sans les pots de fleurs | 7, 5 % | 4, 15 % | 42, 24 % | 26, 34 % | 16, 51 % | 1, 20 % |
| sans le mobilier neuf | 3, 0 % | 7, 7 % | 28, 6 % | 16, 22 % | 8, 17 % | 0, 0 % |
| sans lire les heures | 14, 14 % | 16, 35 % | 57, 57 % | 32, 48 % | 28, 51 % | 13, 36 % |

- **Aucun endroit ne tient ses 95 %, à aucune heure.** De jour il manque surtout du VOIR; sur la place, dans la cour et la nuit, du FAIRE.
- **La nuit se passe dans le noir**: le petit tableau « À 22 h » retire ce qui n'est dans aucune flaque de lumière (rayon de chaque lampe au manifeste des modèles). La règle de nuit du cahier ne demande pas la lumière, elle ne change pas; mais la nuit se remplit avec des choses éclairées.
- **Le creux de 15 h est plus profond qu'il n'y paraît** (VH08): la foule compte par tout ou rien dès 0,3 de densité, et 15 h rapporte autant que midi. Au seuil de 0,5, 15 h donnerait place 7 %, boulevard 5 %, rue commerçante 35 % et 9,2 m de vide, rue secondaire 20 %, hall et quai 0 %. La règle est au cahier, elle ne change pas.
- **Ce qu'elle ne voit toujours pas**, et que le cahier compte: les fenêtres allumées la nuit, les enseignes, les trams, les passants à qui l'on parle. Les dépôts de pain et de presse n'ont que FAIRE et INTERAGIR.
- La colonne « moteur » reste trop basse: elle tient encore les commerces d'Hautefonte pour absents, alors qu'ils existent. Hors de l'accord, donc laissée.
- Image de la cour et de trois cadres de nuit: `../../captures/2026-12-29-la-lampisterie/densite-cour-et-nuit.webp`.

**Le remplissage du 30 décembre: la nuit d'abord.** À l'Atelier, aucun modèle neuf. Images: `../../captures/2026-12-30-remplissage/`.

| Centres qui tiennent, avant → après | 12 h 15 | 22 h | 22 h, l'éclairé seul | Plus grand vide |
|---|---|---|---|---|
| place | 9 → 9 % | 5 → 11 % (7 % depuis DU05 et GM05) | 0 → 4 % | 7,8 → 8,0 m |
| boulevard | 8 → 10 % (8 % depuis DU04) | 18 → 27 % | 8 → 16 % | 11,3 → 11,0 m, au carrefour |
| rue commerçante | 54 → 54 % | 24 → 50 % | 17 → 41 % | 12,4 → 9,2 m |
| rue secondaire | 27 → 31 % | 34 → 50 % | 13 → 27 % | 30,7 → 15,3 m (39,1 → 15,3 m sans les points de l'histoire) |
| cour d'îlot | 16 → 2 % (vitrines ôtées) | 51 → 51 % | 0 → 0 % | 6,6 m |
| hall et quai de gare | 1 → 1 % | 20 → 21 % | 12 → 13 % | 10,0 m |

- **Rue de la Lampisterie.** Une règle: ce qui se vend rentre à 19 h, ce qui se donne reste jusqu'à minuit (les fleurs d'hier, la ficelle des invendus, les bouts de bobine). Honoré, le veilleur du marché, garde d'abord la rue: de 19 h à 21 h 10 il se tient au feu de l'avancée, on lui parle et l'on se chauffe, puis il l'étouffe et part au marché, où son autre feu ne prend qu'à 21 h 55, quand il arrive (GM05: un feu ne brûle pas sans sa figure; l'essai le suit à pied). La rue y perd 8 points à 22 h: 42 % au lieu de 50. Un candélabre éclaire l'angle nord-ouest du carrefour. La foule du soir dure jusqu'à 22 h 20.
- **Le mur de la Brasserie, rue de l'Horloge.** Trente mètres sans porte: ses globes, son menu, un banc où l'on attend sa table, les journaux de la salle, la ficelle des journaux d'hier, le feu du chasseur qui appelle les fiacres, une colonne. Tout du côté de la bordure: 2 m restent libres contre le mur, la foule y passe.
- **La descente du tram.** L'avis de la dernière rame, un banc tourné vers l'arrêt, une horloge à globes, un feu de 20 h à 23 h 30, à l'écart de la portière.
- **Rue du Terminus, vers (178; 426), et contre-allée.** Un réverbère, un banc et un caniveau à fouiller au coin du boulevard; la pompe des cochers, une colonne, un réverbère.
- **La cour du siège.** Fontaine, banc, horloge, avis et réverbère, tous contre la grille.
- **Ce qui avait été retiré pour tenir les 400 meubles à briques** (dix-sept bancs, deux ardoises) revient en partie: la limite ne compte plus que les meubles à état. Onze sont là de nouveau: trois bancs au pied de la gare, un au pied de la tour, deux au bord sud de la place, un à l'arrêt du tram, un à la station du boulevard, l'ardoise de la terrasse, et le banc et l'ardoise de la rue de l'Horloge que la règle d'espacement du générateur a ramenés. Deux attendent la nouvelle place de la Gare (`banc-terre-plein-n`, `banc-terre-plein-s`: `place-de-la-gare.png`). Six ne reviennent pas: deux qu'un autre banc remplace (`banc-place-ouest`, `ville-banc-fiacres`), un double (`banc-lampisterie-pharmacie`), et trois où personne n'attend rien à deux pas d'un autre banc (`ville-banc-place-o-2`, `banc-releveur`, `ville-parvis-o-banc`), les deux derniers essayés et regardés avant d'être laissés.
- **Ce qui reste**: la place manque de choses à faire (9 %, avec ou sans les bancs retirés), la cour de la loge, le hall et le quai aussi; la rue de la Compagnie et la rue des Aiguilleurs gardent un creux de 480 m² la nuit.

**Relevé d'avant ce changement** (même jour), pour mémoire: « sans les feux » retire les dix feux de nuit, « à l'heure vraie » ne garde que ce qui est présent un mardi, « ce qui répond vraiment » se calcule à part (`src/simulation/rue/densite.ts`).

| Part des centres qui tiennent | 8 h 15: tableau | sans les feux | à l'heure vraie | ce qui répond vraiment à la touche (avant) | 22 h: tableau | sans les feux | à l'heure vraie | ce qui répond vraiment à la touche (avant) |
|---|---|---|---|---|---|---|---|---|
| place | 0 % | 0 % | 0 % | 2 % (0 %) | 6 % | 1 % | 0 % | 8 % (0 %) |
| boulevard | 5 % | 4 % | 4 % | 7 % (0 %) | 12 % | 6 % | 5 % | 3 % (0 %) |
| rue commerçante | 3 % | 3 % | 2 % | 0 % (0 %) | 11 % | 9 % | 11 % | 8 % (0 %) |
| rue secondaire | 14 % | 13 % | 12 % | 17 % (1 %) | 29 % | 27 % | 26 % | 22 % (0 %) |
| cour d'îlot | 0 % | 0 % | 0 % | 0 % (0 %) | 17 % | 6 % | 17 % | 6 % (0 %) |
| hall et quai de gare | 1 % | 0 % | 0 % | 10 % (2 %) | 1 % | 0 % | 0 % | 34 % (5 %) |

**Réel ou voulu: les 15 dépassements d'avant les types neufs, un par un.** Les sept autres du tableau n'existent que parce que la mesure ne voit pas ce qui se lit.

| Dépassement | Réel ou voulu | Raison, ou ce qui le fermerait |
|---|---|---|
| place, cadres | réel | il manque du VOIR qui bouge; des avis vrais et la marchande de tourtes y répondent maintenant |
| boulevard, cadres | réel | le marché est tenu toute la journée; le nord et le sud restent maigres |
| rue commerçante, cadres | réel | une lampisterie, un café et l'étal du soir y vendent; le trottoir ouest n'a que trois objets |
| rue secondaire, cadres | réel | la boulangerie est ouverte; la rue des Aiguilleurs n'a personne |
| cour d'îlot, cadres | réel | personne n'habite encore la cour: une concierge la tiendrait |
| hall et quai, cadres | réel | trois vraies rames et la buvette aux pointes; entre 10 h et 17 h le quai attend |
| rue secondaire, trajet de 29 m à 15 h | réel | de (86; 327) à (69; 333,5): on traverse la rue de la Compagnie en biais; l'étal des invendus, en face, n'est pas tenu |
| boulevard, vide de 11 m en (203,5; 420,5) | voulu | le carrefour du boulevard reste dégagé: les voitures y tournent (cahier 4.1) |
| boulevard, creux de 80 m², x 176 à 183 | réel | rive ouest de la contre-allée: le Buffet s'efface quand on y marche, et l'on voit un trottoir nu |
| rue commerçante, vide de 9,9 m et creux, x 114 à 116 | réel | rive ouest: la façade s'efface quand on y marche; deux lignes du tableau |
| rue secondaire, vide de 14,4 m en (223,5; 358,5) | réel | ruelle du dépôt, fermée par une palissade: on peut y entrer, il n'y a rien |
| rue secondaire, creux de 413 m² | réel | rives de la Compagnie et des Aiguilleurs: elles se découvrent dès qu'on y marche |
| place, creux de 2 m² | négligeable | deux cases |
| hall et quai, creux de 12 m² | voulu | débouché du porche: la foule y passe |

La rue commerçante de jour est commentée dans `12-densite.md`, section 8.

<!-- genere:densite-depassements:debut -->
| Heure | Type | Mesure | Dépassement |
|---|---|---|---|
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | boulevard | vide | à 20 h 45: 13,4 m en (199,5; 387,5), seuil 9 m |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | boulevard | creux | à 22 h: 157 m² de x 176 à 190, y 387 à 416 |
| 7 h, 19 h 15, 20 h 45, 22 h | boulevard | trajet | à 20 h 45: 44 m de (200,4; 386,0) à (182,0; 398,0), seuil 15 m |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | boulevard | cadres | à 7 h: 1 % des centres tiennent (seuil 95 %); il manque surtout voir (621 centres, par ex. (190,5; 394,5)) |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | cour d'îlot | cadres | à 7 h: 19 % des centres tiennent (seuil 95 %); il manque surtout voir (93 centres, par ex. (72,5; 402,5)) |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | place | creux | à 22 h: 12 m² de x 125 à 127, y 340 à 347 |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | place | cadres | à 20 h 45: 5 % des centres tiennent (seuil 95 %); il manque surtout faire (623 centres, par ex. (118,5; 346,5)) |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | hall et quai de gare | creux | à 20 h 45: 43 m² de x 143 à 153, y 303 à 310 |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | hall et quai de gare | cadres | à 20 h 45: 1 % des centres tiennent (seuil 95 %); il manque surtout voir (383 centres, par ex. (168,5; 314,5)) |
| 7 h, 20 h 45, 22 h | rue commerçante | vide | à 22 h: 9,0 m en (121,5; 416,5), seuil 6 m |
| 7 h, 20 h 45, 22 h | rue commerçante | creux | à 22 h: 35 m² de x 114 à 125, y 388 à 396 |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | rue commerçante | cadres | à 20 h 45: 20 % des centres tiennent (seuil 95 %); il manque surtout voir (168 centres, par ex. (124,5; 416,5)) |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | rue secondaire | vide | à 22 h: 14,4 m en (223,5; 358,5), seuil 9 m |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | rue secondaire | creux | à 15 h: 451 m² de x 13 à 54, y 320 à 396 |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | rue secondaire | trajet | à 15 h: 37 m de (24,0; 333,5) à (56,0; 327,0), seuil 20 m |
| 7 h, 8 h 15, 12 h 15, 15 h, 18 h, 19 h 15, 20 h 45, 22 h | rue secondaire | cadres | à 20 h 45: 24 % des centres tiennent (seuil 95 %); il manque surtout voir (1186 centres, par ex. (32,5; 330,5)) |
| 12 h 15, 15 h, 20 h 45, 22 h | hall et quai de gare | vide | à 12 h 15: 10,0 m en (147,5; 303,5), seuil 9 m |
| 20 h 45, 22 h | hall et quai de gare | trajet | à 20 h 45: 47 m de (167,0; 309,0) à (214,0; 309,0), seuil 20 m |
| 22 h | place | vide | 8,2 m en (125,5; 343,5), seuil 8 m |
| 22 h | rue commerçante | trajet | 19 m de (121,0; 411,4) à (126,0; 414,5), seuil 8 m |
<!-- genere:densite-depassements:fin -->

<!-- genere:densite-vides-voulus:debut -->
| Vide voulu | Où (lieu: x, y, l, p) | Plus grand vide, 12 h 15 puis 22 h | Raison |
|---|---|---|---|
| quai 9 bis | 48.5, 309, 47.5, 5 | 11,2 m en (58; 309) puis 11,2 m en (58; 309) | « personne n'y passe » (HF/03): la coulisse de la Petite Ligne; son calme fait éclater la rame de la voie 9 à 4 m (cahier 4.1). Ses repères (banc, lanternes, avis, horloge) restent posés |
| chaussée du tram, Ceinture | 204.5, 357, 3, 91 | 9,4 m en (204; 420) puis 11,4 m en (206; 392) | le tram passe: rien n'y est posé, rien n'y compte (cahier 4.1) |
| chaussée du tram, Rapide | 200.5, 357, 3, 9 | 4,2 m en (202; 360) puis 4,2 m en (202; 360) | la voie de la Rapide au pied de la rampe, jusqu'au bout du quai de l'arrêt: le tram y rebrousse (cahier 4.1) |
<!-- genere:densite-vides-voulus:fin -->

<!-- genere:densite-attente:debut -->
| Élément | Type | Où (lieu) | VOIR, FAIRE, INTERAGIR | Ce qu'il attend |
|---|---|---|---|---|
| ville-abri-arret | abri-de-tram | 210,0; 363,5 | 1, 0, 1 | brique wait (fiche proposée: plan/fiches-rue/) |
| arret-tp-feu | brasero | 197,5; 361,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| brasero-marrons | brasero | 104,5; 354,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| brasserie-flanc-feu | brasero | 169,5; 353,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| feu-livreurs-lampisterie | brasero | 125,5; 434,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| feu-veilleur-lampisterie | brasero | 117,5; 395,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-boulevard-s | brasero | 199,5; 434,0 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-cite | brasero | 125,5; 439,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-cochers | brasero | 199,5; 339,9 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-compagnie | brasero | 35,6; 320,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-cour-loge | brasero | 71,5; 393,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-marche | brasero | 199,5; 383,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-parvis | brasero | 129,5; 332,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-quai-9 | brasero | 162,0; 304,0 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-rempailleur | brasero | 51,5; 403,8 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-feu-terminus | brasero | 101,5; 424,5 | 1, 1, 1 | un commerce de Hautefonte (marchand de marrons, E13) |
| ville-buvette-quai-9 | buvette-de-quai | 143,0; 304,5 | 0, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| caisse-tout-a-un-euro | caisse-a-un-euro | 114,5; 391,5 | 1, 1, 1 | une fiche de ressource « caisse tout à 1 € » (brique harvest existante, E45) |
| brasserie-flanc-colonne | colonne-d-affiches | 171,0; 353,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| colonne-avancee-lampisterie | colonne-d-affiches | 118,0; 402,9 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| colonne-lampisterie-voyageurs | colonne-d-affiches | 131,5; 383,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| contre-allee-colonne | colonne-d-affiches | 178,5; 361,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-aiguilleurs-colonne-53-129 | colonne-d-affiches | 51,5; 409,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-aiguilleurs-colonne-53-160 | colonne-d-affiches | 51,5; 440,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-bd-colonne-terminus | colonne-d-affiches | 190,5; 424,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-bd | colonne-d-affiches | 187,5; 370,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-bd-n | colonne-d-affiches | 188,5; 346,0 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-bd-s | colonne-d-affiches | 190,5; 440,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-depot | colonne-d-affiches | 209,5; 412,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-parvis-e | colonne-d-affiches | 150,5; 337,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-parvis-o | colonne-d-affiches | 102,5; 337,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-colonne-porche-o | colonne-d-affiches | 114,5; 340,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-compagnie-colonne-23-40 | colonne-d-affiches | 23,5; 322,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-compagnie-colonne-72-40 | colonne-d-affiches | 72,5; 320,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-compagnie-s-colonne-95-73 | colonne-d-affiches | 95,5; 353,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-compagnie-s-colonne-95-99 | colonne-d-affiches | 95,5; 379,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-horloge-colonne-tour | colonne-d-affiches | 148,5; 342,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-terminus-colonne-152-133 | colonne-d-affiches | 152,5; 415,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-terminus-colonne-216-133 | colonne-d-affiches | 216,5; 415,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-terminus-colonne-54-133 | colonne-d-affiches | 54,5; 415,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-terminus-colonne-81-133 | colonne-d-affiches | 81,5; 415,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-terminus-colonne-angle | colonne-d-affiches | 110,5; 415,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-terminus-refuge-colonne | colonne-d-affiches | 97,5; 420,0 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-voyageurs-colonne-172-104 | colonne-d-affiches | 172,5; 386,5 | 1, 0, 1 | brique read (fiche proposée: plan/fiches-rue/) |
| ville-cafe-lampisterie-comptoir | comptoir-du-cafe-de-ville | 127,5; 396,5 | 0, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| depot-pain-lampisterie | depot-de-pain | 127,5; 431,0 | 0, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| depot-presse-lampisterie | depot-de-presse | 104,0; 415,5 | 0, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| ville-boulangerie-terminus | etal-de-la-boulangerie | 70,5; 413,5 | 1, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| etal-lampisterie | etal-de-lampes | 114,5; 401,0 | 1, 1, 1 | un commerce de Hautefonte (gabarit commerce), brique browse |
| ville-gateaux-parvis | etal-de-tourtes | 129,5; 332,5 | 1, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| ville-lamp-tourtes-soir | etal-de-tourtes | 127,5; 409,5 | 1, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| ville-fiacre-1 | fiacre | 108,0; 359,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-fiacre-2 | fiacre | 108,0; 366,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-fiacre-bd-n1 | fiacre | 196,0; 327,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-fiacre-bd-n2 | fiacre | 196,0; 342,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-station-voiture | fiacre | 196,0; 405,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-sud-voiture | fiacre | 196,0; 437,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-aiguilleurs-1 | fiacre | 50,0; 348,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-aiguilleurs-2 | fiacre | 50,0; 364,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-aiguilleurs-3 | fiacre | 50,0; 392,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-aiguilleurs-4 | fiacre | 50,0; 435,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-aiguilleurs-5 | fiacre | 46,0; 402,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-buffet-1 | fiacre | 184,0; 362,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-buffet-2 | fiacre | 184,0; 378,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-buffet-3 | fiacre | 184,0; 402,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-compagnie-1 | fiacre | 11,0; 324,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-compagnie-2 | fiacre | 29,0; 324,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-compagnie-3 | fiacre | 60,0; 324,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-compagnie-4 | fiacre | 77,0; 324,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-compagnie-s-1 | fiacre | 92,0; 338,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-compagnie-s-2 | fiacre | 92,0; 402,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-hotel | fiacre | 147,0; 336,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-lamp-2 | fiacre | 124,0; 401,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-lamp-3 | fiacre | 124,0; 438,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-parvis-1 | fiacre | 133,0; 336,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-parvis-o | fiacre | 106,0; 341,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-terminus-1 | fiacre | 65,0; 417,2 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-terminus-2 | fiacre | 214,0; 417,2 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-terminus-3 | fiacre | 106,0; 422,8 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-terminus-4 | fiacre | 172,0; 417,2 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-voyageurs-1 | fiacre | 142,0; 388,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| ville-voiture-voyageurs-2 | fiacre | 159,0; 388,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| voiture-carrefour-terminus | fiacre | 131,5; 423,0 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| voiture-lampisterie-voyageurs | fiacre | 133,0; 387,5 | 1, 0, 1 | brique feed (fiche proposée: plan/fiches-rue/) |
| cafe-lampisterie-table-1 | gueridon-du-cafe | 127,5; 399,5 | 0, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| cafe-lampisterie-table-2 | gueridon-du-cafe | 127,5; 403,5 | 0, 1, 1 | un commerce de Hautefonte (gabarit commerce) |
| arret-horaires | panneau-d-affichage | 210,5; 371,5 | 1, 0, 1 | brique read |
| ville-avis-rampe | panneau-d-affichage | 199,5; 346,8 | 1, 0, 1 | brique read |
| brasserie | point-commerce | 143,0; 370,0 | 1, 1, 1 | un commerce de Hautefonte |
| kiosque | point-commerce | 136,0; 372,7 | 1, 1, 1 | un commerce de Hautefonte |
| arret-gare | point-service | 208,5; 366,0 | 0, 1, 1 | la donnée du service |
| consigne | point-service | 102,0; 309,8 | 0, 1, 1 | la donnée du service |
| dortoir | point-service | 127,0; 437,5 | 0, 1, 1 | la donnée du service |
| arret-poteau | poteau-indicateur | 208,5; 359,5 | 1, 0, 1 | brique read |
| ville-tramways-plan | poteau-indicateur | 209,5; 331,0 | 1, 0, 1 | brique read |
| bois-cour-loge | tas-de-bois | 64,5; 344,5 | 0, 1, 1 | une fiche d'étal de Hautefonte |
| quilles-cour-loge | tonneau-des-quilles | 69,5; 398,5 | 0, 1, 1 | une fiche de jeu de la cour (gabarit jeu-de-cafe) |
<!-- genere:densite-attente:fin -->

### 5.6 La rue commerçante tient ses seuils de jour: plan du 2026-12-29, deuxième passe

![La rue de la Lampisterie, vue du dessus](rue-de-la-lampisterie.png)

Source: `dessiner_lampisterie.py`, avec la mesure de `dessiner_plan.py` telle qu'elle est. Relevé des huit cadres aux trois heures, raison de chaque objet et liste de ce qui est gratuit: `rue-de-la-lampisterie-releve.md`.

Le tableau suppose les objets lisibles (texte par objet posé).

| Heure | Centres qui tiennent, aujourd'hui | Plan entier, s'il se lit | Plan entier, hors carrefour |
|---|---|---|---|
| 8 h 15 | 106 sur 224 (47 %) | 183 sur 224 (82 %) | 154 sur 168 (92 %) |
| 12 h 15 | 120 sur 224 (54 %) | 194 sur 224 (87 %) | 165 sur 168 (98 %) |
| 18 h | 119 sur 224 (53 %) | 194 sur 224 (87 %) | 165 sur 168 (98 %) |

- **Posé le 2026-12-29** (cerclé de vert au plan): les deux seaux et les pots du fleuriste, la table des invendus, le tonneau du bazar, les fruits tachés, la boîte à livres, le panier de bobines, les deux tables du café, le feu des livreurs, la pompe, une colonne, une voiture; puis la borne-fontaine, les dépôts de presse et de pain, le caniveau, les gravats, la voiture du carrefour, les caisses du chapelier et de Suzon, les seaux du bazar, les cartons de la librairie, les bidons du crémier. Le reste est à lire et attend le texte par objet posé: `textes-par-objet-lampisterie.json`, 20 objets, 44 textes, prêts.
- **Les 95 % ne sont pas tenus, même si tout se lisait: 87 % à midi et à 18 h, 82 % à 8 h 15.** Hors du carrefour ils le sont à midi et à 18 h (98 %), pas à 8 h 15 (92 %). Ce qui doit y faire « voir » et « faire » au carrefour, ce sont des voitures et des gens, pas des meubles (5.7). Ces chiffres suivent la mesure du 2026-12-29 (vitrines, clients et mobilier neuf comptés, heures lues); avant elle, on lisait 59 %.
- **Un cadre serait trop chargé**: autour de (121; 404), 14 choses à voir pour 12 au plus (cahier 1.3). Avant de poser le reste, en retirer deux là.
- **Chaque objet a sa vitrine derrière lui** (relecture PA01 et PA02): 19 sur 21 étaient devant une autre boutique, parce que la liste d'un immeuble repart à chaque face et saute les portes tirées au sort. Listes refaites pour sept immeubles, objets du sud échangés; `donnees-src/pose/vitrines.json` dit ce que chaque objet annonce, `tests/vitrines-hautefonte.test.ts` le vérifie.
- **Ce que l'on prend laisse son contenant**: seau, tonneau, cagette, caisse ou table restent, vides, jusqu'au lendemain.
- **La chaussée reste un vide de 8 m à midi**: y faire passer charrettes, fiacres et livreurs est au lot Foule.
- **Le refuge revient à 2 m** (x 120 à 122, y 419 à 421), son candélabre seul: à 4 m, il ne laissait que 2 m de chaussée de chaque côté, et une voiture ne tournait pas. La borne-fontaine passe contre la façade nord-est, au-dessus du caniveau; la colonne est retirée, il y en a déjà deux au carrefour.
- **On va quelque part**: les trois couloirs de foule qui finissaient devant une palissade mènent à une porte d'immeuble. Un nœud `lamp-cite` (121; 443,5) les y amène sans couper la chaussée en biais. La vitrine de l'horlogerie, qui arrêtait les gens au milieu du carrefour, est devant l'horlogerie.
- **Les deux dépôts vendent sans vendeur**: un tronc, un prix affiché, personne au comptoir. Le journal de Nanou (0,50 €, de 6 h, avec le jour nouveau, à 21 h): on lit la une, sept pages à tour de rôle. Le pain d'Eustache (1,40 €, quatre par jour, deux par personne, de 6 h 30 à 19 h) a quitté la rue de sa boulangerie pour le pied de la Cité (127,5; 431): tous ceux qui en partent passent devant. Sa première place, devant la crémerie, était au fond d'un cul-de-sac où plus personne ne marche; le banc de la Cité l'y remplace, près de la pompe. Deux corbeilles et un tronc sur une table, que la caméra montre de face. Une table est dehors exactement quand son tronc vend (`tests/troncs-hautefonte.test.ts`). Gabarit `commerce-sans-vendeur.jsonc`.
- **Ce que « Terminus » veut dire** (proposition, à relire par le game-designer): l'omnibus à chevaux finissait là, avant que la Ceinture ne fasse le tour de la ville. Le refuge du carrefour est ce qui en reste: le dernier horaire, la borne-fontaine où buvaient les chevaux, le poteau. Le banc du terminus est celui de l'angle nord-ouest, déjà posé, et une plaque dit l'histoire à l'angle sud-ouest. La Brasserie, la boulangerie et la rue ont gardé le nom. **Pas d'abri**: il fait 2 m de profondeur et le trottoir 2,5 m. Pas d'horloge de carrefour, faute de fiche que l'on puisse accrocher à une façade du dehors; pas d'avertisseur d'incendie, faute de modèle.
- **Pas de figure nouvelle.** Un commerçant demande un portrait (26 ko), il reste 18 ko sous le plafond. Aux angles, deux dépôts vendent pour des commerces qui existent: le journal de Nanou, le pain d'Eustache.
- **Une fois par jour, mais pour deux**: la fouille du moteur est commune aux joueurs, ce que l'un prend, l'autre ne l'a pas. Les seaux du fleuriste vont par deux pour cela. « Par jour et par joueur » demande une brique du moteur.
- **La mesure ne lit pas les heures**: ses trois lignes sont les mêmes parce que tout est sorti à ces trois heures. Le relevé par cadre, lui, en tient compte.
- **Dépend du texte par objet posé** (travail du senior): toutes les ardoises, affiches et poteaux, dont quatre objets déjà posés que la mesure ne voit plus. Le chiffre les suppose lisibles.
- **Déplacés**: le banc de la Cité (y 431) et l'horloge (y 433), pour laisser 1,7 m au feu.
- **Au lot Foule**: livreurs, chalands qui entrent et sortent, crieur en personne, banc occupé.

### 5.7 Ce qui roule: plan de circulation du 2026-12-29 (proposition, rien de posé ni de branché)

![Plan de circulation, vu du dessus](circulation.png)

Source: `dessiner_circulation.py`. Il s'arrête si une roue quitte la chaussée, si une voiture s'arrête sur un passage, ou si deux voitures ont moins de 0,5 m entre elles: en route, garées, à quai à leurs heures, au repos, et pendant qu'elles se rangent. Aujourd'hui, 0,6 m au plus près. Relevé: `circulation-releve.md`.

- **Des tours fermés.** Toutes les rues finissent sur une palissade: une voiture ne peut entrer ni sortir par un bout sans apparaître sous les yeux. Chaque voiture a sa place au bord de la rue (rectangles de couleur): hors service, on l'y voit à l'arrêt; elle en part et elle y revient, en avançant et en braquant.
- **Quatre tours**: A, du boulevard à la gare; B, le tour de la gare; C, les bureaux, tous trois en fiacres (4,9 m avec le cheval); D, deux charrettes à bras poussées par un livreur, dans le cul-de-sac au sud du carrefour. Notre charrette n'a pas de cheval, elle ne trotte pas.
- **Le tour B passe à la gare et prend la file de la station**, par le côté ouest de la place. Devant le hall, c'est impossible: de 7 h à 20 h, la foule n'y laisse presque jamais 4,5 s de trouée. À l'ouest, le passage est toujours libre. Il faut un bateau de trottoir en (93 à 96; 346 à 351).
- **Sens unique dans les rues de 6 m et dans la Lampisterie**: on roule d'un côté, les voitures à quai tiennent l'autre.
- **Selon l'heure**: deux pointes, à 8 h et 17 h; de minuit à 3 h, un seul fiacre, pour qui n'a plus de tram.
- **Les voitures immobiles**: quatorze des trente-six voitures immobiles laisseront leur place aux treize qui roulent, le jour où elles rouleront (liste au relevé). Toutes sont dans le sens de leur rue, celles à lever aussi: tant que rien ne roule, on les voit.
- **Ce que l'on gagne**: une voiture qui avance dans le cadre de la Lampisterie 29 % du temps à midi, 33 % à 18 h, 10 % à 7 h, contre jamais aujourd'hui. Les versions précédentes annonçaient 47 à 81 %: elles comptaient aussi les voitures arrêtées en service. **Ce que l'on ne gagne pas**: le plus grand vide de la chaussée ne descend que de 14,4 à 13,0 m à midi (voir 5.8).
- **Pas d'omnibus**: la rue raconte qu'il s'est arrêté là.

**Dix endroits** où la foule coupe une file (liste au relevé); un onzième, sur la place, reste sans bandes: c'est une place. Ceux de la Lampisterie et du carrefour sont peints (5.8); les autres restent à vérifier un par un, avec les bandes déjà là. Cinq journées simulées avec la vraie foule (`pnpm circulation`): deux voitures en file au plus, 18 s d'arrêt au plus, aucune ne se touche; détail à l'amendement de l'ADR 0026.

**Un joueur sur la chaussée, la voiture s'arrête** à 2 m devant lui, et celles de derrière aussi. L'hôte décide seul et envoie la place de chaque voiture; l'invité l'applique. Règles, jonctions, cas de l'heure et limites: amendement de l'ADR 0026.

**Coût** (à mesurer par F9 sur le PC, rien n'y est vérifié):

| | Mesuré ou calculé |
|---|---|
| Triangles | fiacre et cheval 1 098, cocher et sa planche 264, charrette 523, livreur 244 (la silhouette de la foule) |
| Au plus dans l'image | 4 véhicules en vue de 14 m, 5 fiacres en vue de 28 m: 6 750 triangles, le double avec l'ombre du soleil |
| En moyenne dans l'image | 0,6 en vue de 14 m, 1,1 en vue de 28 m |
| Appels de dessin | 6 au plus (fiacres, charrettes, livreurs; scène et ombre), sur les 8 que l'ADR 0026 donne au trafic |
| Pixels | un fiacre couvre 5,3 % de l'image en vue de 14 m (109 000 pixels sur 1920x1080), 1,3 % en vue de 28 m; au pire 16 %, en moyenne 3 %. Opaque, sans transparence: il remplace des pavés, il ne s'y ajoute pas |
| Poids | aucun modèle neuf; `circulation.json` environ 3 ko |

**Le fiacre qui roule**, à l'essai (`src/rendu/circulation/`, page `demo-circulation`, rien de branché): les roues tournent et le cheval trotte, posés par le processeur sans toucher au modèle. Le cocher est une silhouette de la foule, assise, rênes en main, les pieds sur une planche ajoutée au coffre: le marchepied du modèle est à un mètre sous le coussin, hors de portée de ses jambes; à la place de repos, le siège est vide. Il est fondu dans la géométrie du fiacre: 264 triangles, aucun appel de dessin de plus. Pour treize fiacres, la pose prend 0,2 à 0,4 ms par image dans le Chromium d'ici, et elle ne crée aucun objet. Au jeu, seuls les cinq visibles au plus seraient posés. **Pas mesuré**: l'envoi des sommets à la carte (environ 100 Ko par fiacre visible et par image, calculé) et le temps sur le PC. Images: `../../captures/2026-12-29-la-lampisterie/cocher-assis.webp` (trois angles) et `fiacre-et-cocher.webp` (l'ancienne pose, debout devant son siège). Les roues restent des disques pleins.

**Schéma proposé, `circulation.json`** (un lieu sans ce fichier n'a pas de voitures et ne paie rien):

```jsonc
{
  "schema": 1,
  "pourquoi": "...",
  "cycle": 156, // secondes réelles, le même pour tous les tours
  "cars": {
    // Une fiche de meuble donne le modèle; gabarit avec le cheval ou le pousseur (m), allure (m/s).
    "fiacre": { "prop": "fiacre", "length": 4.9, "width": 1.7, "speed": 2.4, "pourquoi": "..." },
    "charrette": { "prop": "charrette-de-livraison", "length": 3.4, "width": 1.1, "speed": 1.2, "pushed": true, "pourquoi": "..." }
  },
  "tours": {
    "gare": {
      "car": "fiacre",
      "turn": 4, // rayon des virages
      "start": 36, // décalage dans le cycle (s)
      // Carrefours, et le côté tenu jusqu'au suivant (m, à droite de l'axe).
      "corners": [{ "x": 182, "y": 420, "side": 2.2 }, { "x": 121, "y": 420, "side": -0.4 }],
      "stops": [{ "corner": 1, "shift": 11, "aside": 3, "share": 0.36, "pourquoi": "à quai devant le primeur" }],
      // Une place par voiture, dans l'ordre du service.
      "rests": [{ "corner": 3, "shift": 4, "aside": -2.7, "pourquoi": "devant le Buffet" }],
      "hours": [{ "minute": 360, "cars": 2 }, { "minute": 420, "cars": 4 }],
      "pourquoi": "le tour court, celui qui fait vivre la rue"
    }
  }
}
```

Les nombres sont des exemples; le vrai fichier sort de `dessiner_circulation.py`, personne n'y tape de coordonnées. Les passages ne s'écrivent pas: `pnpm lieu` les tire de `foule.json`. Les jonctions et leur ordre s'y ajoutent (`junctions`). Il refuserait une roue hors de la chaussée, deux voitures à moins de 0,5 m, un arrêt ou une place de repos sur le chemin des passants, un cycle plus court que le tour. Gabarit commenté, recette et essai d'un tour factice viennent avec le code.

**Le creux de 15 h.** Dans le cadre de la Lampisterie (18 x 13 m, trois places, quatre jours), 3,15 passants à 15 h contre 4,66 à midi. En montant la densité de la rue à 0,75 à 15 h (0,45 aujourd'hui), et celle de la gare à 0,45 à 14 h et 0,6 à 16 h (0,3 et 0,4): 4,27 à 15 h et 4,96 à 16 h; les autres heures ne bougent pas. Cela reste un creux, plus un vide. À poser au temps 2.

**L'entrée de la rue à 6 h 30**: la charrette du fleuriste au débouché de la place, deux fiacres du tour B, un du tour A, deux charrettes au sud. Le cadre reste sans aucun passant 22 % du temps à cette heure, et 25 % à 22 h.

### 5.8 La chaussée nue: posée le 2026-12-29

![La chaussée de la Lampisterie, vue du dessus](chaussee.png)

Avant et après, à la caméra du jeu: `../../captures/2026-12-29-la-lampisterie/chaussee-avant-apres.webp`. Source: `dessiner_chaussee.py`, `dessiner_plan.py` (passages, avancées), Atelier (meubles).

Le plus grand cercle de chaussée vide, à midi: 14,4 m avant, **14,4 m après** avec la mesure d'origine, qui ne compte que les meubles et les voitures; 10,3 m si l'on compte aussi ce qui est au sol. À 7 h et 22 h, la mesure d'origine passe de 15,6 à 16,1 m: le réverbère s'est écarté de l'entrée de la rue. Au bout de la rue, elle descend: 12,8 à 11,3 m à midi, 16,1 à 11,3 m à 7 h. Médianes une fois les voitures en route:

| Heure | Posé aujourd'hui | Voitures qui roulent | Et ce qui est au sol | Bout de la rue: posé, tout compris |
|---|---|---|---|---|
| 7 h | 16,1 | 13,0 | **10,3** | 11,3, 10,0 m |
| 12 h | 14,4 | 13,0 | **10,3** | 11,3, 10,0 m |
| 18 h | 14,4 | 13,0 | **10,3** | 11,3, 10,0 m |
| 22 h | 16,1 | 13,0 | **10,3** | 11,3, 10,0 m |

- **Quatre passages peints**: débouché de la rue des Voyageurs, bras nord, ouest et sud du carrefour (le bras est l'était déjà). **La foule des quais les prend**: son couloir (`quais-lampisterie`) passe désormais par le passage ouest, où 82 % de ses passants marchent sur les bandes, les autres à moins d'un mètre; il longe ensuite les vitrines du trottoir sud, au lieu de descendre au milieu de la chaussée. Les vitrines où l'on s'arrête sont recalées; plus personne ne s'arrête sur le passage nord. Celui de la Cité (`cite-gare`) passe par le passage est, puis par le trottoir, devant l'horlogerie et le feu des livreurs: **plus personne ne marche dans le cul-de-sac ni ne coupe le carrefour en biais**. Image: `../../captures/2026-12-29-la-lampisterie/colonne-et-passage-est.webp`.
- **Deux avancées de trottoir**, rive ouest: l'une porte un réverbère, l'autre un banc de ville, face à la rue, et la colonne d'affiches. Elles sont en cases d'un mètre (1 x 4 m et 2 x 4 m). Contrôlé: 0,75 m au moins avec une voiture qui passe, 0,55 m avec une voiture à quai; aucun passant ne les traverse (0,4 m au plus près du banc).
- **Six bouches d'égout**, à côté des passages. Contre deux d'entre elles, en (112,5; 416,5) et (124,5; 429,5), on cherche ce que l'eau a poussé, une fois par jour.
- **La colonne d'affiches** quitte l'angle de la Cité, où elle serrait le trottoir à un mètre, pour l'avancée de la lampisterie (118; 402,9), la seule assez large: sur celle du fleuriste, elle couvrait la bordure; élargir celle-ci gênerait le tour A dans son virage, et reculer la colonne sur le trottoir fermerait le passage des gens.
- **Un poteau des rues** au coin sud-ouest, prévu par le plan de la rue: ce coin était vide.
- **Les gravats du chantier** sont au pied de la palissade, au milieu de la rue qu'il a ouverte, et non plus sur le trottoir.
- **Ce qui n'a pas bougé**: les huit autres couloirs de foule (mêmes places, au centimètre, sur une journée), les dépassements de densité (19), le poids des décors (aucun modèle neuf).
- **Vide voulu, sous condition**: le milieu de la chaussée, entre la rue des Voyageurs et le carrefour (14,4 m à midi, mesure d'origine). Raison: c'est la file où rouleront les voitures, et rien ne se pose au milieu d'une chaussée. **La raison ne vaut que le jour où elles roulent**: d'ici là, ce vide reste un défaut ouvert, et la mesure continue de le compter. **Ce qu'un joueur y voit en attendant**: un fiacre à quai devant le café, la charrette du livreur devant le primeur aux heures de livraison, un fiacre au pied de la Cité; sur les bords, le réverbère et le banc des avancées; en bas, les passants sur les bandes. Au milieu, des pavés.
- **Écarté**: les rails et les aiguilles (le tram ne passe pas ici, et la foule lit les rails comme une voie à ne pas longer); un sol différent pour la station (aucune nature de sol ne convient).
- **Impossible sans modèle ni dessin neuf**: flaques, crottin, paille des Halles, marquage des stations. À rouvrir avec la question du plafond des décors.

**L'îlot du parvis est** (2026-12-30, x 133 à 142, y 340 à 345): le tilleul du parvis poussait dans le pavé des voitures. Le triangle que laissent libre les allées du porche, des guichets et de la rue de l'Horloge reçoit une bordure; elle tient ensemble le tilleul, la borne-fontaine, les pigeons et les deux bancs. Aucune file de voitures n'en passe à moins de 26 m. Vue: `../../captures/2026-12-29-la-lampisterie/ilot-du-parvis.webp`.

### 5.9 La circulation comme jeu (proposition du 2026-12-29, sans code)

1. **Prendre un fiacre**: à une place de repos ou à un arrêt, 1 €. On choisit entre les arrêts du tour, on monte à deux, le fiacre fait son vrai trajet; on descend où l'on veut quand il s'arrête.
2. **Le cocher parle**: arrêté par un joueur, il lâche une phrase, jamais deux fois la même dans la journée. Au troisième arrêt, il descend du siège et salue: « Après vous, je n'ai que ça à faire. »
3. **Flatter le cheval**: les douze chevaux retirés se retrouvent aux places de repos, avec leur picotin. Chacun a un nom et se souvient de qui l'a nourri.
4. **Le fiacre de nuit**: de minuit à 3 h, un seul roule. C'est le dernier moyen de rentrer après le dernier tram; il coûte 2 €.
5. **Les charrettes livrent vraiment**: trois caisses par tournée, une boutique chacune. Une caisse tombe parfois: la rapporter vaut un petit quelque chose de la boutique.
6. **À deux**: l'un arrête le fiacre, l'autre charge le paquet; seul, on fait deux voyages.
7. Ordre proposé: 2 et 3 avec les premières voitures (textes et brique `feed`, déjà là), puis 1, puis 5 et 6, puis 4.
8. Le schéma leur garde la place: un arrêt a un nom, un véhicule a un rang fixe, une place de repos est un endroit que l'on vise.
9. À éviter: aucune quête sur l'heure d'un fiacre, il n'en a pas.
10. À trancher: les prix (à équilibrer), et monter à bord d'un véhicule sans horaire (question à l'architecte).

**Le tronc à deux** (proposition, sans code): quand il ne reste plus de pain, celui qui a pris ses deux parts peut en reposer une sur la table, pour l'autre. La table la garde jusqu'au soir avec un mot à son nom. Si l'autre la prend, Eustache le sait le lendemain et le dit aux deux.

## 6. Distances et temps de marche, confrontés à l'horloge

Une minute de jeu dure 2,1 s réelles: on y fait 3,1 m. Les distances « du dossier 03 » sont celles d'avant la section 11.

<!-- genere:distances:debut -->
| Quartier | Trajet | Dossier 03 (avant) | Plan v2 | Marche (réel) | Horloge du jeu |
|---|---|---|---|---|---|
| Gare | porte de l'autorail à la consigne (bout du quai 9 bis) | 110 m | 42 m | 28 s | 13 min |
| Gare | porte du hall au kiosque | 30 m | 35 m | 24 s | 11 min |
| Gare | hall au siège | 40 m | 89 m | 1 min 00 s | 29 min |
| Gare | place à la brasserie | 30 m | 25 m | 17 s | 8 min |
| Gare | place à la Cité | 90 m | 86 m | 57 s | 28 min |
| Gare | place au dépôt des locomotives | 120 m | 169 m | 1 min 53 s | 54 min |
| Gare | porte du hall à l'arrêt « Gare » | 60 m | 104 m | 1 min 09 s | 33 min |
| Gare | quai 9 bis à la Cité | 200 m | 204 m | 2 min 17 s | 1 h 06 |
| Gare | porte du siège à l'arrêt « Gare » | 182 m | 189 m | 2 min 07 s | 1 h 01 |
| Gare | porte du siège à la boîte jaune | 79 m | 81 m | 54 s | 26 min |
| Quais | arrêt au commissariat | 35 m | 28 m | 19 s | 9 min |
| Quais | arrêt aux Bains | 50 m | 77 m | 51 s | 25 min |
| Quais | arrêt à la friterie | 40 m | 16 m | 11 s | 5 min |
| Quais | arrêt à l'imprimerie | 60 m | 84 m | 56 s | 27 min |
| Quais | arrêt à la passementerie | 55 m | 91 m | 1 min 01 s | 29 min |
| Quais | arrêt à l'écluse | 100 m | 94 m | 1 min 03 s | 30 min |
| Quais | arrêt à l'esplanade | 70 m | 85 m | 57 s | 27 min |
| Quais | arrêt au circuit des Tanneurs | 120 m | 67 m | 45 s | 22 min |
| Arcades | arrêt à la place | 20 m | 32 m | 22 s | 11 min |
| Arcades | arrêt aux Halles | 30 m | 8 m | 6 s | 3 min |
| Arcades | arrêt au Bazar | 40 m | 37 m | 25 s | 12 min |
| Arcades | arrêt à Galtier | 35 m | 38 m | 26 s | 12 min |
| Arcades | arrêt à Belair | 45 m | 60 m | 40 s | 19 min |
| Arcades | arrêt aux Puces | 90 m | 135 m | 1 min 31 s | 44 min |
| Arcades | arrêt au cabaret | 80 m | 59 m | 39 s | 19 min |
| Arcades | arrêt au square | 70 m | 193 m | 2 min 09 s | 1 h 02 |
| Arcades | arrêt au pied des Escaliers | 60 m | 86 m | 58 s | 28 min |
| Hauteurs | arrêt à la tour | 150 m | 186 m | 2 min 04 s | 1 h 00 |
| Hauteurs | arrêt au parc | 40 m | 14 m | 10 s | 5 min |
| Hauteurs | arrêt au pigeonnier | 90 m | 89 m | 1 min 00 s | 29 min |
| Hauteurs | arrêt à l'herboristerie | 60 m | 43 m | 29 s | 14 min |
| Hauteurs | arrêt au belvédère | 130 m | 143 m | 1 min 35 s | 46 min |
| Hauteurs | arrêt à la rue des Glycines (Saint-Vallier) | 100 m | 82 m | 55 s | 26 min |
| Hauteurs | arrêt à la maison d'Édith | 120 m | 103 m | 1 min 09 s | 33 min |
| Hauteurs | arrêt à la maison de Valcourt | 70 m | 13 m | 9 s | 4 min |
<!-- genere:distances:fin -->

Les deux passages entre quartiers (A03 signal 7: plus de 3 minutes réelles à pied):

<!-- genere:passages:debut -->
| Passage | Dossier 03 | Plan | Marche (réel) | Horloge du jeu | Course (réel) |
|---|---|---|---|---|---|
| halage: place de la Gare à l'arrêt « Port » | 400 m, « 4 à 5 min » | 284 m | 3 min 10 s | 1 h 31 | 1 min 29 s |
| Escaliers: place des Arcades à l'arrêt « Hauteurs » | 150 m de marches, « 2 min 30 à 3 min 30 » | 284 m | 3 min 10 s | 1 h 31 | 1 min 29 s |
<!-- genere:passages:fin -->

Le tram, à l'horaire du dossier 03 (10 minutes de jeu par tronçon de la Ceinture, 8 pour la Rapide; le trajet se joue en scène de voyage, A29):

<!-- genere:trams:debut -->
| Ligne | Tronçon | Longueur | Horaire (min de jeu) | Durée réelle | Vitesse pour tenir l'horaire | Durée à 7 m/s | Pente la plus forte |
|---|---|---|---|---|---|---|---|
| A | Gare vers Port | 315 m | 10 | 21 s | 15,1 m/s (54 km/h) | 45 s | 1,8 % |
| A | Port vers Arcades | 257 m | 10 | 21 s | 12,4 m/s (44 km/h) | 37 s | 8,0 % |
| A | Arcades vers Hauteurs | 323 m | 10 | 21 s | 15,5 m/s (56 km/h) | 46 s | 9,1 % |
| A | Hauteurs vers Gare | 530 m | 10 | 21 s | 25,5 m/s (92 km/h) | 1 min 16 s | 9,5 % |
| B | Gare vers Arcades | 246 m | 8 | 17 s | 14,8 m/s (53 km/h) | 35 s | 9,5 % |
<!-- genere:trams:fin -->

### 6.1 Le halage, une promenade vivante (relecture I4)

<!-- genere:halage:debut -->
| Repère du halage | Où |
|---|---|
| horlogerie du Terminus: l'heure à la minute | (128, 424) |
| école de la rue du Terminus: sortie de 11 h 30 | (160, 424) |
| kiosque à fleurs du boulevard | (198, 424) |
| pêcheurs sous les tilleuls du quai | (236, 414) |
| passerelle: une péniche accoste à la prise d'eau | (262, 424) |
| vapeur des Bains, linge aux fenêtres | (292, 424) |
| cour de l'école: récréation | (322, 424) |
| pont tournant: il pivote à heure fixe | (352, 424) |
<!-- genere:halage:fin -->

### 6.2 Ce qu'il en découle

1. Le tram est toujours plus rapide que la marche entre deux quartiers; le halage est la promenade et le chemin de la tournée.
2. La Ceinture Hauteurs vers Gare s'allonge (531 m au lieu de 301): elle descend par la seconde galerie. Le trajet reste une scène de voyage à l'horaire du dossier.
3. L'arrêt « Gare » a reculé de 17 m (pied de la rampe): de la porte du hall à l'arrêt, 104 m au lieu de 83.

### 6.3 Les horaires recalés de la section 11 tiennent

<!-- genere:alibis:debut -->
| Rendez-vous (section 11) | Départ | Marche jusqu'à l'arrêt « Gare » | Arrivée | Tram | Marge |
|---|---|---|---|---|---|
| Valcourt quitte le siège | 20 h 15 | 189 m, 1 h 01 de jeu | 21 h 16 | Rapide de 21 h 20 | 4 min |
| le voleur sort du siège | 20 h 45 | 189 m, 1 h 01 de jeu | 21 h 46 | Ceinture de 21 h 48 (talon) | 2 min |
| Corbière et Casimir quittent le siège | 20 h 10 | 189 m, 1 h 01 de jeu | 21 h 11 | Ceinture de 21 h 12, supprimée: l'alibi tombe | 1 min |
<!-- genere:alibis:fin -->

Écarts du plan v2 sur les distances citées par la section 11, à reporter par le game designer dans 03 et 05 (rien n'est faux à l'heure près, seules les durées bougent):

| Trajet (section 11) | Plan v1 | Plan v2 | Horloge du jeu v2 | Effet |
|---|---|---|---|---|
| porte du siège à l'arrêt « Gare » | 182 m, 58 min | 189 m | 1 h 01 | départs de 20 h 15 et 20 h 45 gardés: arrivée 21 h 16 (Rapide de 21 h 20) et 21 h 46 (Ceinture de 21 h 48); écrire « vers 21 h 46 » au lieu de « 21 h 43 » |
| porte du hall à l'arrêt « Gare » | 83 m | 104 m | 33 min | tableau de 03 (Gare) |
| place de la Gare à l'arrêt « Port » (halage) | 303 m, 1 h 37 | 284 m | 1 h 31 | lignes 19, 21, 22, 24 de 11.2 |
| imprimerie à la boîte jaune (tournée) | 413 m | 395 m | triporteur 42 min | départ vers 6 h 13 au lieu de 6 h 10 |
| kiosque à l'imprimerie (`trois-guichets`) | 403 m | 355 m | 1 h 54 | pour 11 h, partir avant 9 h 05 à pied (au lieu de 8 h 50) |
| commissariat au siège par le halage | 408 m | 413 m | 2 h 12 | `interrogatoire` |
| quai 9 bis à la Cité | 195 m | 198 m | 1 h 03 | départ de 3 h 50 gardé: quai vers 5 h 03, avant 5 h 12 |
| porte de l'autorail à la place | 109 m | 112 m | 36 min | `arrivee`: place vers 7 h 06 |
| hall au siège; siège à la boîte jaune | 84 m; 79 m | 82 m; 81 m | 26 min | inchangé à la minute près |

## 7. Les trajets de la suite principale

Trajets à pied tracés sur le plan d'ensemble (une couleur par acte), au plus court sur le graphe des rues; quand on change de quartier, on marche jusqu'à l'arrêt, puis le tram (le moins de tronçons, Ceinture et Rapide combinées).

Tracés actuels (lieux du dossier 05):

<!-- genere:actes:debut -->
| Acte | À pied | Marche (réel) | Horloge du jeu | En triporteur | Tronçons de tram |
|---|---|---|---|---|---|
| Acte 1, « Badge provisoire » | 1717 m | 19 min 05 s | 9 h 10 |  | 7 (A ga-qu, A qu-ar, B ar-ga, A ga-qu, A qu-ar, A ar-ha, A ha-ga) |
| Acte 2, « Le registre volé » | 1292 m | 14 min 22 s | 6 h 54 |  | 4 (A ga-qu, A ga-qu, A qu-ar, B ar-ga) |
| Acte 3, « Les bonnes raisons » | 1690 m | 18 min 47 s | 9 h 01 |  | 1 (A ga-qu) |
| Acte 4, « Le comptable » | 1298 m | 14 min 26 s | 6 h 56 |  | 4 (A ga-qu, A qu-ar, A ar-ha, A ha-ga) |
| Acte 5, « Le conseil » | 550 m | 6 min 07 s | 2 h 56 |  | 0 (aucun) |
<!-- genere:actes:fin -->

Variante proposée (relecture I4):

<!-- genere:actes-proposes:debut -->
| Acte | À pied | Marche (réel) | Horloge du jeu | En triporteur | Tronçons de tram |
|---|---|---|---|---|---|
| Acte 1, « Badge provisoire » | 1717 m | 19 min 05 s | 9 h 10 |  | 7 (A ga-qu, A qu-ar, B ar-ga, A ga-qu, A qu-ar, A ar-ha, A ha-ga) |
| Acte 2, « Le registre volé » | 1480 m | 16 min 27 s | 7 h 54 |  | 6 (A ga-qu, A ga-qu, A qu-ar, B ar-ga, B ga-ar, A ar-ha) |
| Acte 3, « Les bonnes raisons » | 810 m | 9 min 00 s | 4 h 19 | 567 m | 4 (A ga-qu, A ga-qu, A qu-ar, B ar-ga) |
| Acte 4, « Le comptable » | 1427 m | 15 min 51 s | 7 h 37 |  | 3 (B ga-ar, A ar-ha, A ha-ga) |
| Acte 5, « Le conseil » | 550 m | 6 min 07 s | 2 h 56 |  | 0 (aucun) |
<!-- genere:actes-proposes:fin -->

**Ce que le game designer devra trancher et reporter** (aucune étape n'est réécrite ici; ce sont des déplacements de lieux et de moyens, l'histoire reste la même):

| Étape (05) | Aujourd'hui | Proposé | Gain |
|---|---|---|---|
| `poincon-7` (acte 2) | Cyprien a vu le manteau gris « à l'arrêt des Hauteurs » | Cyprien l'a vu **depuis son pigeonnier** (37): on monte au parc pour l'interroger | les Hauteurs du parc entrent dans la suite principale |
| `tournee` (acte 3) | imprimerie, boîte jaune, retour à pied à l'imprimerie | première adresse à **l'écluse** (maison de l'éclusier, 16), puis la boîte jaune; on revient au commissariat **en tram** (Ceinture Gare vers Port), le triporteur reste à la Gare | l'acte 3 passe de 1 690 m à pied à 810 m (plus 567 m en triporteur); les Quais est entrent dans la suite |
| `piece-indicateur` (acte 4) | la malle d'Isma aux Bains ou au dépôt des trams | la malle du grand-père cheminot est restée au **vestiaire de la rotonde**, chez Rosalie (9) | la rotonde et Rosalie, le pont vers Aubrune, entrent dans la suite |
| Arcades est | aucune étape | à proposer par le game designer: une étape aux Puces ou au square (aucune ne s'y transpose sans réécriture) | le salon de la ville et son bout est |
| Ceinture Quais vers Gare | trois tronçons ou le halage à pied | garder le sens unique (l'énigme des alibis en dépend); le halage est rendu vivant (6.1) et l'on peut se séparer: l'un en tram, l'autre à pied, rendez-vous au pont | moins de marche subie |

## 8. Ce qui fait la métropole dans le plan

**Densité bâtie** (corps de bâtiment, cours non comptées):

<!-- genere:densite:debut -->
| Quartier | Surface | Bâti (corps) | Part bâtie | Cours | Rues et places | Niveaux | Niveau moyen pondéré |
|---|---|---|---|---|---|---|---|
| La Gare | 48804 m² | 17875 m² | 37 % | 4548 m² | 20240 m² | 4 à 6 | 4,5 |
| Les Quais | 50652 m² | 16058 m² | 32 % | 6661 m² | 15416 m² | 3 à 5 | 3,7 |
| Les Arcades | 25752 m² | 11895 m² | 46 % | 2428 m² | 11136 m² | 2 à 6 | 4,5 |
| Les Hauteurs | 48978 m² | 3080 m² | 6 % | 0 m² | 3444 m² | 2 à 3 | 2,1 |
| Aubrune (tout le lieu) | 79872 m² (384 x 208) | 1470 m² (27 bâtiments) | 1,8 % | | | 1 à 3 | |
<!-- genere:densite:fin -->

**Continuité des façades** (part des bords de rue, places exclues, bordés de bâti):

<!-- genere:continuite:debut -->
| Quartier | Bords de rue bordés de façades |
|---|---|
| La Gare | 90 % |
| Les Quais | 85 % |
| Les Arcades | 78 % |
<!-- genere:continuite:fin -->

**Hiérarchie des voies**:

<!-- genere:hierarchie:debut -->
| Classe | Largeur | Longueur | Rues |
|---|---|---|---|
| boulevard | 20 m | 196 m | boulevard de la Mirande |
| rue | 14 m | 1028 m | rue de la Compagnie, rue de la Lampisterie, rue du Terminus, rue du Port, rue Neuve, rue des Tramways, avenue du Parc |
| quai | 12 m | 432 m | quai de la Mirande, quai aux Ormes |
| quai | 10 m | 236 m | quai des Tanneurs |
| secondaire | 12 m | 1168 m | rue de la Compagnie (le long de la place), rue de l'Horloge, rue des Voyageurs, rue du Buffet (contre-allée du boulevard), rue des Lampistes, rue des Aiguilleurs, rue de l'Imprimerie, rue des Merciers, montée des Escaliers, rue des Abattoirs, rue de la Fontaine, rue des Puces |
| secondaire | 10 m | 321 m | rue des Marchandises, rue de l'Écluse |
| secondaire | 8 m | 140 m | rue des Glycines |
| ruelle | 6 m | 404 m | circuit des Tanneurs, rue Basse |
| passage | 5 m | 85 m | passage sous les voies |
| passage | 4 m | 13 m | passage des Lampions |
| escalier | 4 m | 149 m | les Escaliers (140 marches) |
| sentier | 4 m | 29 m | allée du Cimetière |
| sentier | 3 m | 102 m | chemin du belvédère (lacets) |
| pont | 10 m | 29 m | pont tournant |
| pont | 4 m | 28 m | passerelle du halage |
<!-- genere:hierarchie:fin -->

**Flux de foule** (relecture I7): la couche du plan d'ensemble donne pour chaque quartier ses sources et ses destinations à la pointe, avec une intensité de 1 à 3: la Gare vide ses trains vers la place, le tram et la Lampisterie; les Quais vivent de l'arrêt, de l'école, des Bains et de l'imprimerie; les Arcades de l'arrêt, des Halles, du Bazar, de Galtier et des Puces; les Hauteurs du parc. Le nombre de passants se règle ensuite par l'ADR 0026.

**Les huit signaux de A03, tels que le plan les sert:**

| Signal | Ce que le plan prévoit |
|---|---|
| 1. Foule | Deux places de 50 x 40 m, des flux tracés dans toute la ville |
| 2. Mouvement permanent | Quatre arrêts sur des rues bordées, la rame de la voie 9, les impasses de banlieue, le pont tournant, les péniches, la plaque tournante du dépôt |
| 3. Verticalité | Faces vues de 5 à 6 niveaux dans toutes les rues de la Gare et des Arcades, siège de 10 niveaux, tour de 50 m, escarpement de 24 m, mur de 6 m de la rue Neuve |
| 4. Bruit de ville | Sources posées: haut-parleur du hall, carillon, tram sur la rampe et le viaduc, accordéon de la place des Arcades, sifflet de l'écluse, plaque tournante |
| 5. Nuit éclairée | Façades continues, devantures comptées par îlot (section 8 bis) |
| 6. Anonymat | Hors plan (écriture) |
| 7. Échelle par le temps | Halage 3 min 10 s, Escaliers 3 min 10 s à pied |
| 8. Vue d'arrivée | Belvédère tourné vers la ville et le front de taille, balcon de la Cité dans l'axe de la Lampisterie, V4 qui s'ouvre à 28 m sur la place |

## 8 bis. Cours et entrées (relecture I1)

Chaque îlot: niveaux de ses faces nord, est, sud, ouest (règle de la section 2), cour, porte cochère (sur la rue la plus étroite qui le borde), portes d'immeuble (une tous les 18 m de rue) et devantures (une tous les 6,5 m sur une rue commerçante quand le rez-de-chaussée est commerçant, une tous les 14 m sinon). Les identifiants sont ceux du script.

<!-- genere:ilots:debut -->
| Îlot | Emprise (x, y, l, p) | Niveaux N / E / S / O | Cour | Porte cochère | Portes d'immeuble | Devantures |
|---|---|---|---|---|---|---|
| g-aiguilleurs-o | 6, 334, 36, 79 | 4 / 4 / 5 / 5 | 12 x 55 m | rue des Aiguilleurs | 8 | 12 |
| g-aiguilleurs-e | 54, 334, 30, 79 | 4 / 4 / 5 / 5 | 12 x 61 m | rue de la Compagnie (le long de la place) | 12 | 22 |
| g-lampisterie-o | 96, 384, 18, 29 | 5 / 4 / 5 / 5 | îlot mince: deux corps adossés |  | 5 | 11 |
| Brasserie du Terminus | 146, 356, 30, 28 | 4 / - / 6 / - | deux corps adossés de 14 m: la salle (24 x 14 m) tient dans le corps nord |  | 6 | 14 |
| g-voyageurs | 128, 396, 48, 17 | 4 / 4 / 5 / 5 | îlot mince: deux corps adossés |  | 8 | 20 |
| hôtel des Voyageurs | 166, 316, 22, 28 | 5 / 4 / 5 / 5 | îlot mince: deux corps adossés |  | 3 | 7 |
| maison des Tramways (bureaux de la Compagnie) | 212, 318, 25, 40 | 5 / 4 / 5 / 5 | îlot mince: deux corps adossés |  | 2 | 0 |
| g-terminus-1 | 6, 427, 36, 45 | 4 / 4 / 5 / 5 | 12 x 21 m | rue des Aiguilleurs | 6 | 3 |
| g-terminus-2 | 54, 427, 60, 45 | 4 / 4 / 5 / 5 | 36 x 21 m | rue des Aiguilleurs | 10 | 16 |
| Cité des cheminots | 128, 427, 40, 45 | 4 / 4 / 6 / 6 | 16 x 21 m | rue des Lampistes | 6 | 6 |
| g-terminus-3 | 168, 427, 20, 45 | - / 4 / - / 4 | îlot mince entre la Cité et le boulevard: deux corps adossés de 4 niveaux, chacun sur sa rue |  | 4 | 10 |
| g-terminus-4 | 210, 427, 27, 45 | 4 / 4 / 5 / 6 | 12 x 30 m | quai de la Mirande | 8 | 5 |
| g-lampistes-1 | 6, 484, 36, 28 | 4 / 4 / 5 / 5 | 20 x 12 m | rue des Aiguilleurs | 4 | 0 |
| g-lampistes-2 | 54, 484, 60, 28 | 4 / 4 / 5 / 5 | 44 x 12 m | rue des Lampistes | 7 | 2 |
| g-lampistes-3 | 128, 484, 60, 28 | 4 / 4 / 5 / 5 | 44 x 12 m | rue des Lampistes | 7 | 8 |
| g-lampistes-4 | 208, 484, 29, 28 | 4 / 4 / 5 / 6 | 13 x 12 m | quai de la Mirande | 6 | 2 |
| q-imprimerie | 276, 327, 85, 27 | 3 / 3 / 4 / 5 | 70 x 12 m | rue des Marchandises | 12 | 2 |
| q-passementerie | 375, 327, 82, 27 | 3 / 3 / 4 / 4 | 67 x 12 m | rue de l'Écluse | 14 | 2 |
| q-ecluse-n | 467, 327, 45, 27 | 3 / 4 / 4 / 4 | 30 x 12 m | rue des Marchandises | 6 | 0 |
| q-bains | 276, 366, 85, 46 | 3 / 3 / 4 / 5 | 61 x 22 m | rue de l'Imprimerie | 13 | 20 |
| q-commissariat | 375, 366, 17, 46 | 3 / 4 / 4 / 4 | îlot mince: deux corps adossés |  | 5 | 4 |
| q-ecluse | 467, 366, 45, 46 | 3 / 4 / 4 / 4 | 21 x 22 m | rue de l'Écluse | 7 | 3 |
| entrepôts de la cour des marchandises | 376, 288, 81, 26 | 4 / 4 / 4 / 4 | 67 x 12 m | rue des Marchandises | 4 | 0 |
| q-entrepots-2 | 467, 288, 45, 26 | 4 / 4 / 4 / 4 | 31 x 12 m | rue des Marchandises | 2 | 0 |
| q-tete-de-pont | 276, 486, 30, 26 | 4 / 4 / 4 / 5 | 16 x 12 m | sur la place | 0 | 0 |
| q-halle | 316, 483, 38, 29 | 4 / 3 / 4 / 4 | 21 x 12 m | circuit des Tanneurs | 2 | 0 |
| ancienne tannerie | 365, 468, 82, 35 | 4 / 3 / 4 / 4 | 59 x 12 m | circuit des Tanneurs | 9 | 0 |
| q-entrepots-3 | 467, 463, 45, 49 | 3 / 4 / 4 / 4 | 21 x 25 m | quai des Tanneurs | 2 | 0 |
| a-cabaret | 292, 146, 27, 26 | 3 / 4 / 5 / 5 | 13 x 12 m | rue Basse | 3 | 8 |
| a-bazar | 331, 146, 35, 26 | 3 / 4 / 6 / 5 | 21 x 12 m | rue Basse | 4 | 13 |
| a-escaliers | 378, 146, 46, 26 | 3 / 4 / 5 / 5 | 32 x 12 m | rue Basse | 5 | 15 |
| Halles couvertes | 292, 172, 26, 40 | - / 4 / - / 2 | halle couverte de 14 x 40 m derrière un front de 4 niveaux sur la rue des Tramways; face à l'arrêt, le pignon vitré de la halle (2 niveaux) laisse l'arrêt à la vue |  | 2 | 6 |
| a-neuve-o | 292, 212, 26, 30 | 5 / 4 / 5 / 5 | 12 x 16 m | rue des Tramways | 3 | 9 |
| Grands Magasins Galtier | 332, 212, 50, 30 | 5 / 5 / 6 / 5 | grand magasin: la cour est couverte d'une verrière (le hall des rayons), jour zénithal |  | 5 | 13 |
| a-belair | 382, 172, 42, 14 | 5 / 4 / 5 / 5 | îlot mince: deux corps adossés |  | 3 | 8 |
| a-fontaine | 382, 198, 42, 44 | 4 / 4 / 5 / 5 | 18 x 20 m | rue des Abattoirs | 6 | 19 |
| a-chardon-o | 436, 146, 16, 44 | 3 / 5 / 5 / 5 | îlot mince: deux corps adossés |  | 4 | 11 |
| a-chardon-e | 477, 146, 35, 44 | 3 / 5 / 5 / 6 | 12 x 21 m | rue Basse | 4 | 4 |
| a-chardon-s | 452, 171, 25, 19 | 5 / 5 / 5 / 5 | îlot mince: deux corps adossés |  | 1 | 4 |
| cour des Anciens Abattoirs (Puces) | 436, 202, 76, 40 | 4 / 5 / 5 / 5 | 52 x 16 m | rue des Puces | 10 | 30 |
<!-- genere:ilots:fin -->

## 9. Ce que voit la caméra par défaut

**Chaussée visible, rue par rue** (relecture B1; contrôle du script): au sol, à 50 degrés, lacet 45, mesurée en travers tous les 2 m là où le côté qui cache (sud d'une rue est-ouest, ouest d'une rue nord-sud) est bâti. Seuils: 40 % de la largeur pour une rue principale ou le boulevard, 30 % pour une secondaire ou un quai. Les ruelles et passages (rue Basse en galerie, passage des Lampions, circuit des Tanneurs) sont hors contrôle: la coupe pochée ou le fondu de l'ADR 0027 les porte.

<!-- genere:visible:debut -->
| Rue | Classe | Largeur | Chaussée visible (médiane) | Part | Plus faible | Seuil | Mesures |
|---|---|---|---|---|---|---|---|
| rue de la Compagnie | rue | 14 m | 6,0 m | 43 % | 6,0 m | 40 % | 31 |
| rue de la Compagnie (le long de la place) | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 38 |
| rue de la Lampisterie | rue | 14 m | 6,0 m | 43 % | 6,0 m | 40 % | 48 |
| rue de l'Horloge | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 14 |
| rue des Voyageurs | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 23 |
| rue du Buffet (contre-allée du boulevard) | secondaire | 12 m | 4,0 m | 33 % | 0,2 m | 30 % | 19 |
| boulevard de la Mirande | boulevard | 20 m | 12,0 m | 60 % | 12,0 m | 40 % | 47 |
| rue du Terminus | rue | 14 m | 6,0 m | 43 % | 2,2 m | 40 % | 84 |
| rue des Lampistes | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 89 |
| rue des Aiguilleurs | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 72 |
| quai de la Mirande | quai | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 78 |
| quai aux Ormes | quai | 12 m | 12,0 m | 100 % | 12,0 m | 30 % | 0 |
| quai des Tanneurs | quai | 10 m | 3,8 m | 38 % | 3,8 m | 30 % | 36 |
| rue du Port | rue | 14 m | 7,8 m | 55 % | 7,8 m | 40 % | 34 |
| rue de l'Imprimerie | secondaire | 12 m | 5,8 m | 48 % | 5,8 m | 30 % | 72 |
| rue des Marchandises | secondaire | 10 m | 3,8 m | 38 % | 3,8 m | 30 % | 105 |
| rue de l'Écluse | secondaire | 10 m | 3,8 m | 38 % | 3,8 m | 30 % | 13 |
| rue Neuve | rue | 14 m | 14,0 m | 100 % | 14,0 m | 40 % | 0 |
| rue des Tramways | rue | 14 m | 6,0 m | 43 % | 4,0 m | 40 % | 32 |
| rue des Merciers | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 12 |
| montée des Escaliers | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 12 |
| rue des Abattoirs | secondaire | 12 m | 4,0 m | 33 % | 2,0 m | 30 % | 38 |
| rue de la Fontaine | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 20 |
| rue des Puces | secondaire | 12 m | 4,0 m | 33 % | 4,0 m | 30 % | 37 |
| avenue du Parc | rue | 14 m | 14,0 m | 100 % | 14,0 m | 40 % | 0 |
| rue des Glycines | secondaire | 8 m | 8,0 m | 100 % | 8,0 m | 30 % | 0 |
<!-- genere:visible:fin -->

**Points de scène**: un rayon part de chaque point à 1,2 m de haut vers la caméra; s'il touche un volume plus haut que lui (corniche plus 2 m de toit), le point est caché. Une porte sur une façade nord ou est est « dos à la caméra ».

<!-- genere:camera:debut -->
| Point (hauteur de buste 1,2 m) | Caméra par défaut (sud-ouest, 50 degrés) |
|---|---|
| marchepied de l'autorail (quai 9 bis, x 52) | caché par: Hôtel de la Compagnie (siège) |
| milieu du quai 9 bis | vu |
| porte de la consigne | vu |
| rame de banlieue, quai 9 (x 140) | vu |
| cour du siège (comptage des pas) | caché par: sa propre façade, tournée vers l'est (dos à la caméra) |
| porte du siège | vu |
| porte du hall sur la place | vu |
| kiosque | vu |
| boîte jaune du matin | vu |
| porte et terrasse de la brasserie | vu |
| arrêt « Gare » | vu |
| porte de la Cité | vu |
| porte du dépôt des locomotives | vu |
| arrêt « Port » | vu |
| porte des Bains | vu |
| porte du commissariat | vu |
| porte de l'imprimerie | vu |
| arrêt « Arcades » | vu |
| vitrine du Bazar | vu |
| vitrine de Galtier | caché par: sa propre façade, tournée vers le nord (dos à la caméra) |
| porte des Halles (rue des Tramways) | caché par: sa propre façade, tournée vers l'est (dos à la caméra) |
| porte des Puces (rue des Abattoirs) | vu |
| arrêt « Hauteurs » | vu |
| porte de Valcourt | vu |
| porte d'Édith | vu |
| jardin de Saint-Vallier | vu |
<!-- genere:camera:fin -->

Les façades dos à la caméra sont acceptées: la cour du siège et le marchepied sont des lieux de scène; la vitrine de Galtier et les portes des Halles et des Puces se voient depuis les orientations du nord. L'arrêt « Arcades » est vu grâce au pignon vitré des Halles, bas.

## 10. Incohérences trouvées dans le dossier 03 (et ailleurs) et choix faits

| N° | Où | Constat | Choix du plan, ou proposition |
|---|---|---|---|
| 1 | `03-quartiers-et-lieux.md` l.9 et l.118 | La Ceinture tourne « dans le sens des aiguilles d'une montre »; sur le plan, le tour se fait dans le sens inverse | Ordre et horaire gardés; « sens unique » |
| 2 | 03 l.54 et l.65 | « l'écluse est à l'est, là où l'eau entre » | L'eau entre par la prise sur la Mirande; à l'écluse entrent les péniches |
| 3 | 03 l.81 | Galtier « là où le soleil tombe sur ses vitrines » (face sud de la place: vitrine au nord) | Position gardée, raison réécrite |
| 4 | 03 l.80 et l.88 | Bazar « rue des Merciers » et « au nord de la place » | Immeuble d'angle |
| 5 | 03 l.39 et l.44 | Dépôt des trams « contre le dépôt des locomotives » | Dépôt des trams contre l'arrêt, sur sa voie; dépôt des locomotives en face, de l'autre côté des voies, relié par le passage |
| 6 | 03 l.28 et l.44; 10 l.156 | Voie 9 bis à 110 m du hall | Quai de 47 m, 28 s jusqu'à la consigne |
| 7 | 03 l.31; 09 l.72 | Siège à 40 m, Corbière poste à 6 h 55 et entre pour 7 h | Siège à 82 m du hall; horaire recalé (section 11) |
| 8 | 03 l.3, l.127, l.134, l.140 | Halage « 5 minutes », « quand on est pressé » | 284 m, 3 min 10 s, 1 h 31 de jeu; le tram est toujours plus rapide |
| 9 | 03 l.136 et l.141 | Escaliers « 2 min 30 » en minutes de jeu | 284 m, 3 min 10 s réelles |
| 10 | 03 l.119 et l.143 | Pas de passage à pied, mais un pont de ville a des trottoirs | Ouvrages du tram fermés aux piétons (règlement 14 bis) |
| 11 | 03 l.100 et l.110 | Valcourt à « quelques pas », mais à 70 m | 13 m |
| 12 | 03 l.69 | La tournée « passe le pont tournant » | Elle passe devant sans le franchir |
| 13 | 05 l.319 | « À 4 h 50 les deux descendent » pour 5 h 12 | 198 m de la Cité au marchepied: départ vers 4 h |
| 14 | 03 l.42 et l.216 | La tour « se voit de tous les quartiers » | Repère par le son, l'ombre et la carte |
| 15 | 03 l.61 | Circuit des Tanneurs de 300 m | 274 m |
| 16 | 03 l.38 | « Dépôt des locomotives: rotonde » | Une remise rectangulaire et sa plaque tournante, qu'on appelle encore « la rotonde » (l'ancienne a disparu quand on a élargi le faisceau): à écrire dans 03 si le game designer garde le mot |
| 17 | 05 `arrivee`, 10 section 2 | « Rame de banlieue de 5 h 20 » | Rame de 6 h 31 sur la voie 9, le long du quai 9 (section 11, appliqué aux sections 4 et 5) |

**Autres choix faits**: la ligne d'Aubrune arrive par l'est; le siège au nord-ouest du quai 9 bis; la brasserie sur la face est de la place; l'arrêt « Gare » au pied de la rampe, côté est; la villa de Saint-Vallier au sud de la rue des Glycines; le hall est un dehors couvert; les rues du bord sud et ouest finissent sur des palissades de chantier Belair, la ville continue hors jeu.

## 11. Annexe: corrections des dossiers 03, 05 et 08 (2026-12-05, game-designer)

Annexe gardée telle qu'écrite sur le plan v1. Ce que le plan v2 change à ses distances et horaires est en section 6.3; la rame de 6 h 31 est appliquée aux sections 4 et 5.

Les dossiers `03-quartiers-et-lieux.md` (« 03 »), `05-suite-principale.md` (« 05 ») et `08-vie-quotidienne.md` (« 08 ») ont été recalés sur ce plan et sur l'horloge du jeu (une minute de jeu = 2,1 s réelles = 3,1 m de marche; 125 s réelles par heure de jeu). Les lignes citées sont celles des fichiers **avant** correction (à la fusion de `claude/stoic-lamport-lueey2`). Distances: celles de la section 6 ou calculées par `chemin()` de `dessiner_plan.py` (même graphe, même vitesse de marche); les trois valeurs sont données (mètres, temps réel, temps de jeu). Le cahier des charges n'est pas modifié.

### 11.1 Décisions appliquées (réponses recommandées de la section 12)

| Décision | Application |
|---|---|
| Ponts et tunnel du tram fermés aux piétons (règlement 14 bis) | 03 section 3, paragraphe « Les ouvrages du tram sont fermés aux piétons »; 05 section 1 |
| Le tram garde son horaire, le trajet se joue en scène ou en saut de voyage (cahier 4.1 bis, A29) | 03 section 3, paragraphe « Le tram garde son horaire » et tableau des cinq tronçons (17 à 21 s de scène, sautable); 05 section 1; 08 (Tram des Lumières) |
| Tour de l'Horloge jamais visible en entier: repère par carillon, ombre, carte | 03 « Au sol » et section 7 point 2; 03 « Ce qui se voit du tram »; 08 (cartes postales, brume, toast) |
| Arrivée signalée par le son (`hautefonte/11-son.md`, question 3, que l'énoncé appelle question 2) | L'heure affichée fait foi. Le cahier 4.1 bis et CA-C06 fixent l'arrivée de l'autorail à **6 h 30**: le carillon sonne **la demie** (le texte du dossier 10 était juste) et aucun son ne dit 5 h 15. 05 `arrivee` |

### 11.2 Tableau des corrections

| N° | Fichier | Ligne (avant) | Avant | Après | Raison |
|---|---|---|---|---|---|
| 1 | 03 | 3 | distances « à 90 m par minute », « ordres de grandeur » | règle de lecture: 90 m par minute réelle, 3,1 m par minute de jeu; toute distance à pied en mètres, temps réel, temps de jeu | incohérence 8 (minutes de jeu prises pour des minutes réelles, facteur 30) |
| 2 | 03 | 28 | dernier quai « derrière la consigne », rien d'autre | quai de 47 m, 42 m de la porte à la consigne (28 s, 13 min); autorail d'Aubrune à 6 h 30, arrêt de nuit à 5 h 12 | incohérence 6; cahier 4.1 bis |
| 3 | 03 | 31 | Corbière poste vers 6 h 55 « puis entre au siège pour 7 h », siège « à 40 m » | poste vers 6 h 55, entre au siège vers **7 h 20**; porte du siège à 79 m (53 s, 25 min) | incohérence 7. Variante retenue, voir 11.3 point 1 |
| 4 | 03 | 34 | archives: Corbière « dès 7 h » | « dès 7 h 30 » (entre au siège vers 7 h 20) | suite de la ligne 3 |
| 5 | 03 | 36 | Cité « à 90 mètres de la gare » | 86 m de la place (57 s, 28 min) | plan, section 6 |
| 6 | 03 | 39 | dépôt des trams « contre le dépôt des locomotives » | contre l'arrêt, côté ville; dépôt des locomotives en face, de l'autre côté des voies | incohérence 5 |
| 7 | 03 | 42 | tour de l'Horloge « se voit de tous les quartiers » | accolée au hall, jamais visible en entier à la caméra de jeu; repère par carillon, ombre, carte; en scène seulement | incohérence 14; ADR 0027 (50 degrés, 18 m) |
| 8 | 03 | 44 | sept trajets « 110 m, 30 m, 40 m, 30 m, 90 m, 120 m, 60 m » (1 min 20 pour 120 m) | tableau de 10 trajets: 42, 35, 84, 25, 86, 160, 83, 195, 105, 182 m avec temps réel et temps de jeu | incohérence 8; plan 6. Les deux derniers trajets sont ajoutés (utiles aux alibis) |
| 9 | 03 | 61 | circuit des Tanneurs « 300 m » | 274 m | incohérence 15 |
| 10 | 03 | 65 | « l'écluse est à l'est, là où l'eau entre » | l'eau entre par la prise sur la Mirande, à l'ouest, près des Bains; à l'écluse « entrent les péniches » | incohérence 2 |
| 11 | 03 | 67 | trajets du Port « 35, 50, 40, 60, 55, 80, 100, 70, 120 m » | 28, 77, 16, 84, 91, 94, 72, 67 m (rue du Port 80 m, non relevé au plan), avec temps réel et temps de jeu | incohérence 8 |
| 12 | 03 | 69 | tournée: « passe le pont tournant », « halage (400 m) », boîte à 6 h 55 « puis siège pour 7 h » | passe devant le pont tournant sans le franchir; halage 303 m (413 m du garage à la boîte); triporteur à 4,5 m/s, 44 min de jeu, départ vers 6 h 10; siège vers 7 h 20 | incohérences 7, 8, 12 |
| 13 | 03 | 80 | Bazar « rue des Merciers » (et « au nord de la place » en 03 l.88) | immeuble d'angle: vitrine sud sur la place, adresse et flanc rue des Merciers | incohérence 4 |
| 14 | 03 | 81 | Galtier « là où le soleil tombe sur ses vitrines » | vitrines au nord, à l'ombre; le Bazar a le soleil; Galtier allume ses lampes dès midi | incohérence 3 |
| 15 | 03 | 90 | trajets des Arcades « 20, 30, 40, 35, 45, 90, 80, 70, 60 m » | 31, 7, 37, 38, 58, 125, 59, 141, 85 m avec temps réel et temps de jeu | incohérence 8 |
| 16 | 03 | 110 | trajets des Hauteurs « 150 m (1 min 40), 40, 90, 60, 130, 100, 120, 70 m » | 187, 13, 90, 42, 120, 82, 103, 13 m, plus le pavillon de Corbière 151 m (48 min), avec temps réel et temps de jeu | incohérences 8 et 11 (Valcourt: 13 m, « quelques pas ») |
| 17 | 03 | 118 | Ceinture « sens des aiguilles d'une montre » | « sens unique » (sur le plan, le tour est inverse) | incohérence 1 |
| 18 | 03 | 125 | alibis vérifiés sur la grille, sans marche en amont | paragraphe « La marche en amont compte »: siège à l'arrêt 182 m = 58 min de jeu; départs avant 20 h 20; voleur à l'arrêt vers 21 h 43 | rendez-vous impossibles non listés au plan, voir 11.3 point 2 |
| 19 | 03 | 127 | « 5 minutes à pied » par le halage | 303 m, 3 min 22 s réelles, 1 h 37 de jeu; le halage est la promenade, pas le raccourci | incohérence 8 |
| 20 | 03 | 119 à 127 | pas de trajet du tram en mètres | paragraphe et tableau des cinq tronçons: 215 à 344 m, 37 à 60 km/h pour tenir l'horaire; scène de 17 à 21 s, sautable | plan 6 point 3 (piège 6 du dossier 10) |
| 21 | 03 | 134, 136 | « 5 à pied » (Quais vers Gare), « 2 min 30 à pied par les Escaliers » | « 1 h 37 à pied (halage) », « 1 h 31 à pied par les Escaliers, 18 min en tram » | incohérences 8 et 9 |
| 22 | 03 | 140, 141 | halage « 400 m, 4 à 5 minutes », « quand on est pressé »; Escaliers « 150 m, 2 min 30 en descente, 3 min 30 en montée » | tableau: 303 m, 3 min 22 s, 1 h 37, course 1 min 35 s; 283 m (dont 151 m de marches), 3 min 09 s, 1 h 31, course 1 min 29 s; « aucun des deux n'est un raccourci »; montée et descente à la même vitesse | incohérences 8 et 9. La différence montée et descente n'est pas au plan: retirée plutôt qu'inventée |
| 23 | 03 | 143 | « pas de passage Gare vers Arcades »: un pont de ville aurait des trottoirs | nouveau paragraphe: ponts de la Mirande, du Port, des Tramways et tunnel de la Colline réservés au tram, grilles, plaque « Règlement 14 bis » | incohérence 10; décision 1 du plan |
| 24 | 03 | 145 | « la Gare reste à 5 minutes à pied » (Quais); Cité « environ 200 m » | 303 m, 3 min 22 s, 1 h 37; 195 m, 2 min 10 s, 1 h 02 | incohérence 8 |
| 25 | 03 | 147 | la tour de l'Horloge « depuis les Quais » dans le tram | gardé, mais comme vue de la caméra de scène, « ce que la caméra de jeu ne fait jamais » | incohérence 14 |
| 26 | 03 | 170 | balcon: vue plongeante sur les douze voies, de loin la voie 9 bis | précisé: plan de scène, balcon à 195 m, par-dessus le hall; la rue de la Lampisterie ouvre la vue sur la place | plan 4.1, ligne de la Cité; dossier 10, point 14 |
| 27 | 03 | 216 | la tour est « le repère visible depuis les quatre zones » | repère des quatre zones sans être visible des quatre zones | incohérence 14 |
| 28 | 05 | 49 | D03: entrée 20 h 20 (avant: 21 h 20), sortie 20 h 45 (avant: 21 h 45) | idem, deux endroits (tableau des documents, étape `scene-du-vol` l.221) | un porteur qui sort du siège à 21 h 45 ne prend pas la Ceinture de 21 h 48: l'arrêt est à 58 min de jeu. Voir 11.3 point 2 |
| 29 | 05 | 13 (ajout) | aucune règle sur la marche | paragraphe « Marche et horloge »: 3,1 m par minute de jeu, quatre repères de durée, tram en scène, ouvrages fermés | règle commune pour tout rendez-vous de la suite |
| 30 | 05 | 75 | `arrivee`: pas d'heure; quai « désert »; sortie sur la place sans durée | 6 h 30 à l'horloge, carillon de la demie, quai de 47 m; de la porte de l'autorail à la place 109 m, 1 min 13 s, 35 min de jeu: place vers 7 h 05, tram de 7 h 00 qui vient de partir | question 2 du dossier 11-son; cahier 4.1 bis; incohérence 6 |
| 31 | 05 | 136 à 138 | `visa-radio`: « avant le bulletin de 7 h », « montée de la colline (arrêt puis 150 m) » | tour à 187 m, 1 h de jeu; première Ceinture aux Hauteurs à 6 h 30, tour à 7 h 30: on monte la veille (dernière rame utile: Gare 22 h 00) et on dort au canapé du studio | rendez-vous impossible non listé au plan, voir 11.3 point 3 |
| 32 | 05 | 161 | `premiere-nuit`: « du balcon, une lueur crème sur la voie 9 bis » | précisé « plan de scène, voie 9 bis à 195 m, par-dessus le hall » | cohérence caméra, comme la ligne 26 |
| 33 | 05 | 206 | `interrogatoire`: « premier tram vers le Port, ou à pied par le chemin de halage » | tram: 182 m (58 min) puis 10 min; halage: 408 m, 4 min 32 s, 2 h 11 « la promenade, pas le raccourci » | incohérence 8 |
| 34 | 05 | 228 | alibis: Corbière « Ceinture de 21 h 12, chez moi à 21 h 42 »; Valcourt « parti vers 21 h 15, Rapide de 21 h 20 »; Casimir « Ceinture de 21 h 12 »; lampe « jusqu'à neuf heures passées » | départs du siège vers 20 h 10 (Corbière, Casimir) et 20 h 15 (Valcourt); Corbière à l'arrêt « Hauteurs » à 21 h 42, chez lui avant 22 h 30 (151 m, 48 min); Valcourt chez lui à 21 h 58 (13 m); lampe « jusqu'à huit heures et demie passées » | rendez-vous impossibles non listés au plan (21 h 15 pour 21 h 20 avec 58 min de marche), voir 11.3 point 2 |
| 35 | 05 | 249 | `alibis`: « la Rapide de 21 h 20 à la Gare » sans départ | ajout: départ du siège vers 20 h 15, 182 m à pied, arrivée vers 21 h 13 | idem. La grille du tram est inchangée (CA-H01, CA-H02) |
| 36 | 05 | 275 | `trois-guichets`: « Gare et Quais, 5 minutes par le chemin de halage », rendez-vous à 11 h | kiosque à l'imprimerie 403 m, 4 min 28 s, 2 h 09: partir avant 8 h 50 à pied, avant 9 h 35 en tram; kiosque à la porte du siège 121 m, 39 min | incohérence 8 |
| 37 | 05 | 283 | `tournee`: départ des Quais, boîte à 6 h 55, sans durée | 413 m: à pied 2 h 12 (impossible dans le créneau), en triporteur 44 min de jeu, départ vers 6 h 10 | incohérence 7; plan 6 point 2 (la Tournée est hors V1, A24) |
| 38 | 05 | 319 | `rendez-vous-de-nuit`: sommeil arrêté à 4 h 45, « à 4 h 50 les deux descendent à pied » pour 5 h 12 | sommeil arrêté à **3 h 45**, départ vers 3 h 50, 112 marches (une dizaine de minutes), 195 m = 1 h 02, quai vers 5 h 02 | incohérence 13 |
| 39 | 05 | 391 | `matin-du-conseil`: déclencheur 9 h, conseil à 10 h, sans marche | de la Cité à la porte du siège 191 m, 2 min 07 s, 1 h 01: partir avant 8 h | rendez-vous impossible non listé au plan |
| 40 | 05 | 435 | `billets`: même règle de sommeil, 4 h 45 et 4 h 50 | 3 h 45, départ vers 3 h 50, quai vers 5 h 02 | incohérence 13, même règle que la ligne 38 |
| 41 | 08 | 12 | Tournée « 5 à 9 € », sans distance | ajout: 413 m, tenable en triporteur seulement (44 min de jeu; 2 h 12 à pied) | incohérence 7 |
| 42 | 08 | 13 | course de triporteurs « tour de 300 m » | 274 m | incohérence 15 |
| 43 | 08 | 107 | « à minuit un toast sur la tour de l'Horloge » | « au belvédère des Hauteurs, au son du carillon de la tour de l'Horloge » | la tour ne se voit pas en entier; la ligne 115 mêlait deux lieux à 263 m l'un de l'autre |
| 44 | 08 | 113 | Tram des Lumières à 17 h, sans durée | tour de la Ceinture en scène de voyage sautable: 40 min de jeu, 84 s réelles | décision 2 du plan |
| 45 | 08 | 115 | `le-toast-de-minuit`: « sur la tour, on trinque... depuis le belvédère » | au belvédère (120 m de l'arrêt, 38 min de jeu), premier coup du carillon, dernière rame passée, on dort au studio de la radio | idem ligne 43; retour de nuit (cahier 4.3) |
| 46 | 08 | 196 | carte postale « Tour de l'Horloge (de la place) » | « vue de scène depuis la place; en jeu libre on n'en cadre que le pied » | incohérence 14 |
| 47 | 08 | 326 | brume: « la tour de l'Horloge disparaît (on se repère à sa lueur) » | « le carillon s'étouffe dans la brume (le repère est moins net, la carte reste) » | incohérence 14: la tour n'est jamais vue, donc ne disparaît pas |

Les 15 incohérences du plan (section 10) sont toutes traitées: 1 (ligne 17), 2 (10), 3 (14), 4 (13), 5 (6), 6 (2, 30), 7 (3, 12, 37, 41), 8 (1, 8, 11, 15 à 16, 19, 21 à 22, 24, 33, 36), 9 (21, 22), 10 (23), 11 (16), 12 (12), 13 (38, 40), 14 (7, 25, 27, 43, 46, 47), 15 (9, 42).

### 11.3 Ce que les corrections ont fait apparaître (variantes les plus proches, à valider)

1. **Corbière et la boîte jaune (incohérence 7).** Le plan proposait de recaler le courrier vers 6 h 30. Je garde **6 h 55** pour la boîte (l'étape `tournee`, la scène de 07 et les dossiers 04, 06 et 09 la citent) et je décale l'entrée au siège à **7 h 20** (79 m, 25 min de jeu). Avantage: la Tournée tient dans son créneau de 6 h à 8 h (6 h 30 aurait demandé un départ du garage à 5 h 46). Coût: Corbière aux archives dès 7 h 30 au lieu de 7 h (03 ligne 34).
2. **L'énigme des alibis ne tenait pas à pied** (rendez-vous impossibles, non listés au plan): 58 minutes de jeu séparent la porte du siège de l'arrêt « Gare », et non 3 à 5. Variante la plus proche, qui **ne touche ni la grille du tram, ni les heures du talon (21 h 48) et de Jo (22 h 18), ni CA-H01 et CA-H02**: le vol se joue de 20 h 20 à 20 h 45; les trois suspects partent du siège avant 20 h 20; le voleur sort à 20 h 45, marche jusqu'à l'arrêt (21 h 43) et prend la Ceinture de 21 h 48. Le sens de la scène est gardé: la Ceinture de 21 h 12 n'existe pas, deux alibis la citent, le trajet de Valcourt tient. Ce qui change: un alibi ne se vérifie plus « pendant » le vol mais par la marche et les rames, et le talon de 21 h 48 devient la preuve que le porteur est resté en ville après 21 h.
3. **`visa-radio`**: le bulletin de 7 h est inatteignable le matin même (tour à 7 h 30 par la première rame). Variante: on monte la veille et on dort au studio.

### 11.4 À reporter hors de mes fichiers (non modifiés ici)

| Fichier | Lignes | À corriger |
|---|---|---|
| `cahier-des-charges.md` | 6.5, prémisse; 6.5 signal 8 | « siège à 40 m du hall »: 84 m du hall, 105 m de la place; « rame de 5 h 20 chaque jour »: la rame de banlieue de la voie 9 devient celle de **6 h 31** (arrivée à 6 h 30). Le cahier n'est pas touché |
| `hautefonte/04-habitants.md` | l.64, l.175 | Corbière « vers 6 h 55 poste, puis siège »: entrée à 7 h 20; Clovis: tournée en triporteur, 413 m |
| `hautefonte/07-dialogues.md` | l.174, l.178, l.183 | alibis: départs vers 20 h 10 et 20 h 15, « chez moi » recalé, lampe « huit heures et demie passées » |
| `hautefonte/09-ponts-et-questions.md` | l.72, l.94 (P15) | Corbière aux archives dès 7 h 30; « siège à 40 m du hall » devient 84 m |
| `hautefonte/10-ressenti-metropole.md` | l.142 à l.151, l.155, l.222 | arrivée à 6 h 30 et non 5 h 15; rame de banlieue de 6 h 31; premier tram: celui de 7 h 00 (sonnette qui s'éloigne) et non celui de 6 h |
| `hautefonte/11-son.md` | section 2 (réserve), question 3 | carillon de la demie; `carillon-quart-2` et la sonnette du premier tram à recaler; l'heure affichée fait foi |
| `plan.md` | sections 4.1, 5 et 6 | la rame de 5 h 20 sur la voie 9 (sections 4.1, 5); non modifiées: le plan n'est complété que par cette annexe |

### 11.5 Corrections du 2026-12-28

Report des incohérences de `quartiers/README.md` (section 7), variante la plus proche retenue par le manager. `plan-ensemble.png` n'est pas refait: le dessin n'est plus à jour pour le pont tournant (P8), l'écluse (P9) et les tunnels (P1, P2); les tableaux des sections 6 et 8 bis sont engendrés par `dessiner_plan.py`, dont les données portent H2 et P6 (tâche 15, même jour).

| N° | Avant | Après |
|---|---|---|
| H2 | arrêt au belvédère 116 m, 1 min 18 s, 37 min (section 6) | 143 m, 1 min 35 s, 46 min |
| H2 | chemin du belvédère compté 77 m | 102 m |
| P1 | seconde galerie qui crève h-glycines-ne2 et h-glycines-ne (P1) | Maison du Tunnel et soubassement de 2 m |
| P2 | rail sous le sol au droit de l'herboristerie (+ 25,3 à + 27,0 pour + 30) | tranchée de 22 m (x 324 à 346), butte de 2,5 m, perron de 1,6 m |
| P3 | rampe qui coupe la rue des Marchandises, sans passage | arche basse de 2,4 m pour les piétons |
| P4 | porte et trottoir non dits, voie à 1,1 m de la façade | côté est: glaces sans porte; trottoir à l'ouest |
| P5 | porte cochère rue des Puces, entrée de service rue des Abattoirs | entrée du public rue des Abattoirs, porche des voitures rue des Puces |
| P6 | Belair, 6 niveaux | 5 niveaux |
| P6 | a-belair, faces 5 / 4 / 5 / 6 (section 8 bis) | 5 / 4 / 5 / 5 |
| P7 | terrain non défini | talus boisé, décor hors jeu |
| P8 | tablier de 10 m sur pivot central (x 345 à 355) | pivot rive sud (350; 451), volée de 22 m (x 351 à 373) |
| P9 | sas de 20 m (x 452 à 472) | sas de 28 m (x 452 à 480), bajoyers de 4 m, deux jeux de portes, bief aval 2 m plus bas |

## 12. Questions pour le client et le manager

1. **Gabarit par face** (B1): faces nord et est à 3 ou 4 niveaux, faces sud et ouest à 5 ou 6. Recommandation: l'adopter; c'est ce qui laisse voir 40 à 60 % de chaque rue sans que la coupe pochée de l'ADR 0027 travaille à chaque pas. La rue témoin (H1) le mesure en vrai.
2. **Lecture de CA-H12** (« aucune rue sous quatre niveaux »): le plan la lit « chaque rue a des façades de 4 niveaux et plus du côté vu ». Recommandation: écrire cette lecture dans le cahier (6.5, signal 3), sinon les faces basses à 3 niveaux des rues de 10 m (Quais seulement) et la règle elle-même sont à revoir.
3. **Faisceau** (B2): onze voies et la 9 bis gardées, avec quais en îlot; le faisceau a gagné 15 m vers le nord et la remise des locomotives a remplacé la rotonde (le mot reste dans la bouche des habitants). Recommandation: garder.
4. **Zone H1b** (I6): la source de son lieu reste à écrire. Recommandation: un second lieu de prototype (repère propre, 96 x 96 m), pour ne pas élargir celui de la Gare à 384 m de large.
5. **Variante de la suite principale** (I4, section 7): pigeonnier, écluse, rotonde, retour de la tournée en tram. Recommandation: la confier au game designer, avec l'étape à trouver aux Arcades est.
6. **Hauteurs au rendu**: les captures de H0 plafonnent les volumes à 7 m; le plan suppose 10,6 à 20,2 m. Recommandation: c'est au tech-artist et au dev 3D (ADR 0027) de rendre les niveaux du gabarit avant de juger la rue témoin.
7. Questions de la version 1 toujours ouvertes: ouvrages du tram fermés aux piétons (recommandation: oui), tram visible (horaire gardé, trajet en scène), Galtier à l'ombre (garder).

## 13. Suite

1. Relecture du plan v2 par le manager, puis présentation au client (H0).
2. Game designer: reporter les distances de la section 6.3 et trancher la variante de la section 7.
3. Après validation: lieu de la zone H1b; rendu des niveaux par corps (ADR 0027); rue témoin mesurée sur le PC (CA-H09).
