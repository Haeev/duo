# Combe-Veilleuse: le plan vu du dessus (avant toute 3D)

| Champ | Valeur |
|---|---|
| Statut | version 1, papier, à relire par le manager puis à montrer au client (jalon C0, `decisions-cahier-0.5.md` section 8). Aucune donnée de lieu n'est créée dans `donnees-src`: elles viendront du plan validé |
| Date | 2026-12-05 |
| Auteur | level-designer |
| Sources lues | `cahier-des-charges.md` 0.5 (6.6, 7, CA-C, 13.2, lignes 514 à 516 et 852); `combe-veilleuse/01`, `02` (mécaniques 0 à 2), `03-lieux`, `05-suite-principale`, `08-vie-quotidienne`, `10-ressenti-lugubre`; `decisions-cahier-0.5.md` (A01 tranché: les esprits restent; A31); `bible-artistique.md` (palette de Combe reprise de CV/10 P3); plan d'Hautefonte (`hautefonte/plan/`, méthode et script); réglages du jeu (`donnees/commun/reglages.json`, `src/rendu/reglages.ts`, `src/rendu/encre/reglages.ts`) |
| Source du plan | `dessiner_plan.py` (ce dossier): étages, talus, eau, voies, bâtiments, réseau à pied avec altitudes, escaliers, lieux, trajets, points de vue; il dessine les deux SVG, contrôle la pose et réécrit les tableaux marqués « généré » de ce document |
| Contrôle | `python3 -I dessiner_plan.py`: 0 erreur, 0 chevauchement. Contrôles: bâtiments sans chevauchement, ni sur l'eau, ni sur une voie, ni sur un chemin, ni sur un talus; chaque porte touche le réseau à pied; objets posés (lanternes, veilleuses, braseros, bacs, lanternes de jalon) hors des bâtiments, de l'eau et des voies; aucun nœud dans un bâtiment ou dans l'eau; le ruisseau ne se franchit que par un ponceau, les voies que par la traversée planchéiée; marches à taille humaine (contremarche 15 à 18 cm, giron 27 à 33 cm, palier toutes les 16 marches au plus); pentes (route 12 % au plus, rue 10 %, sentier 20 %); chaque lieu de quête atteignable à l'acte où il sert; étiquettes sans chevauchement ni débordement |
| Règle suivie | « le plan avant le volume » (CLAUDE.md): la carte 3D sera générée à partir de ce plan, jamais l'inverse |

Images: `plan-ensemble.png` (le village entier, 4 px par mètre, avec la coupe nord-sud) et `plan-prototype.png` (la zone du prototype, 8 px par mètre, avec l'intérieur de l'auberge). SVG de même nom à côté. Fabrication:

```sh
cd docs/jeux/jeu-1/refonte/combe-veilleuse/plan
python3 -I dessiner_plan.py
rsvg-convert plan-ensemble.svg -o plan-ensemble.png
rsvg-convert plan-prototype.svg -o plan-prototype.png
```

## En bref

- **160 x 224 m** (5 x 7 tuiles de 32 m), six étages du quai (0 m) au col (+55 m). Le cahier dit « de l'ordre de 128 m sur 128 m » (CV/03 l.9, cahier l.516): le lac de 80 m, le quai de 44 m et six étages séparés par des talus ne tiennent pas dedans, et le cahier lui-même ne fait plus de 128 m une limite de carte (l.514 et l.852). Incohérence 1.
- **La pente monte vers le nord et l'est, loin de la caméra** (sud-ouest, 50 degrés): chaque étage se voit de face, aucun mur de terrasse ne cache l'étage du dessus. Portes qui comptent au sud et à l'ouest; côté aval des rues, des maisons basses.
- **Trois circulations** (CV/03 section 1): la route haute en lacets (777 m du quai au lac, 8 min 38 s de marche), les trois escaliers des ardoisiers (A, B, C: 47, 36 et 52 marches de 17 cm), la crémaillère en ruine (72 m, T6, E1, L1). Avec les escaliers, le quai est à 451 m du lac (5 min 01 s, 2 h 24 de jeu).
- **Le lugubre se lit dans le plan**: un seul point chaud à l'arrivée (le samovar: 20 % des chemins ouverts à moins de 25 m d'une ancre chaude, le point le plus loin à 89 m), un tiers des maisons de la Grand-Rue et des Écailles en ruine de décor pour toujours, des vides (trouée de la Grand-Rue, friche du heurtoir, rang de maisons mortes des Écailles), la brume dans les creux, et un cadre de jeu de 18 x 13 m qui ne montre jamais la pente d'un coup.
- **Le prototype** (160 x 96 m, 15 tuiles): le Terminus, la Grand-Rue, l'auberge du Relais avec son rez-de-chaussée (première maison qui se rallume), les points de vue de l'arrivée.
- **Quatorze incohérences** relevées dans les dossiers (section 11), dont trois de fond: les « 3 à 4 minutes » de la route du lac, la règle d'or des ancres chaudes contre le point chaud unique de l'arrivée, et la découverte de la pente à l'arrivée, impossible dans un seul cadre.

## 1. Intention

| | |
|---|---|
| Ce que le lieu enseigne | Lire une pente: on ne voit jamais le village entier, on le devine par ses étages, ses lumières et ses fumées; on apprend les raccourcis (les escaliers coupent la route), puis on rallume de bas en haut |
| Ce qu'il met à l'épreuve | Se séparer sans se perdre: la règle des 30 m (02 section 0) tient les deux porteurs dans la même rue la nuit; le jour, chacun son étage, et l'on se retrouve à un repère sûr (le quai, la placette, le kiosque) |
| Émotion visée | Le jour, « on est seuls ici, à deux »: on baisse la voix, chaque maison fermée raconte quelqu'un. La nuit, la rue s'allume et l'on comprend que le vide n'était pas vide. À la fin, une pente rallumée dont on connaît chaque marche |
| Difficulté d'orientation | 1 sur 5 au Terminus (un quai, une cour), 2 sur 5 à la Grand-Rue (une rue droite en pente), 3 sur 5 aux Écailles et aux Tilleuls (deux rues, trois escaliers, des lacets), 2 sur 5 aux Bains et au col (un lac, un sentier) |

## 2. Échelle, repère, métriques

- 1 case = 1 m; x vers l'est, y vers le sud, origine au coin nord-ouest (repère du jeu). Altitude en mètres au-dessus du quai.
- **Marche 1,5 m/s, course 3,2 m/s** (`reglages.json`, `movement`). **Horloge: 125 s réelles par heure de jeu**: une minute de jeu = 2,1 s = 3,1 m de marche; une heure de jeu = 188 m.
- **Caméra**: orthographique, lacet de 45 degrés (elle regarde vers le nord-est depuis le sud-ouest), plongée de 50 degrés et 18 m de large au zoom de jeu (`INK_SETTINGS.camera`), de 6 à 28 m. À 18 m, le cadre couvre 18 m de large et 13,2 m de fond au sol; à 28 m, 20,6 m de fond. Un volume de hauteur H cache ce qui est à moins de 0,84 H derrière lui, en diagonale vers le nord-est (0,59 H en x et en y).
- **Règles de composition qui en découlent**, appliquées partout:
  1. La pente monte vers le nord et l'est: chaque talus tourne sa face vers la caméra, l'étage du dessus n'est jamais caché par celui du dessous.
  2. Côté amont d'une rue (nord), maisons de deux niveaux, portes au sud (vues). Côté aval (sud), maisons qui descendent d'un niveau sous la rue et n'en montent qu'un au-dessus: leur toit est à 5,8 m au-dessus de la rue, le bord aval de la Grand-Rue reste vu (section 9).
  3. Les veilleuses sont toutes du côté amont (niche de façade ou poteau au bord amont): côté aval, le toit des maisons basses les cacherait.
  4. Rien de haut au sud-ouest d'un lieu de scène: le château d'eau (18 m) est au bout du quai, côté est, sa zone cachée ne couvre que le ruisseau.
- **Marches**: contremarche de 17 cm, giron de 28 à 31 cm, un palier de 1,2 m toutes les 16 marches au plus.

## 3. Le village, comme un habitant le raconterait

**Pourquoi ici.** Avant le rail, c'était un col. Les muletiers montaient la vallée par le sud-ouest et passaient la crête au nord-est; pour qu'ils ne se perdent pas dans la brume, quelqu'un a posé une lampe dans une niche de pierre en haut: la Veilleuse (C1), qui a donné son nom à la combe. Au pied du col, une source chaude sortait de la roche et tombait dans un petit lac glaciaire retenu par une moraine (B1, B3): la brume du lac vient de là. Sur le flanc nord-ouest affleurait une veine d'ardoise. On a donc bâti sur le versant qui regarde le sud-ouest, le versant au soleil (l'adret), entre la vallée et le col.

**De quoi il vivait.** De trois choses superposées, comme le dit CV/03: **l'ardoise** (la carrière E1 au flanc nord-ouest, à mi-pente; la crémaillère descendait les dalles par gravité jusqu'à la remise T6, où on les chargeait sur les wagons), **la cure** (les curistes descendaient du train, montaient par la crémaillère jusqu'au kiosque L1 et aux Tilleuls, puis à la source chaude), et **le passage** (le bassin aux mulets E5 au bord de la vieille route du col; le lait des alpages descendait à la fruitière G6, au haut de la Grand-Rue, et le fromage repartait avec les ardoises). La Grand-Rue est la route elle-même, là où elle traverse le village: les commerces vivaient de tout ce qui passait.

**Pourquoi il s'est vidé.** La ligne a été suspendue en 1987 (ordre de service 87/512): plus de train pour l'ardoise ni pour les curistes. Et la nuit, on ne s'entendait plus dormir (05 A2.7): 31 familles sont parties une à une de 1987 à 2004, par la route de la vallée et la Porte basse (T13), jamais par un train, vers Pied-de-Combe.

**Comment cela se lit dans le plan.**
- L'ordre des départs se voit dans l'état des maisons: les Tilleuls, quittés en dernier (CV/03 l.109), sont fermés plutôt qu'effondrés (la villa L9 a ses volets clos); la Grand-Rue et les Écailles, quittées tôt, ont leurs ruines de décor, leurs maisons vides à démonter, la trouée de la Grand-Rue où une maison est tombée il y a longtemps; les Bains ne sont pas une ruine (la source n'a jamais cessé de couler).
- Une seule chose est entretenue: le quai, ses douze lanternes et son samovar (CV/03 l.35). Tout le reste attend.
- Le versant au soleil n'empêche pas l'ombre: la crête d'en face (hors carte, au sud de la vallée) tient le fond de la combe, le Terminus et la Grand-Rue, à l'ombre une bonne partie du jour; les étages hauts prennent le soleil plus tôt. C'est la raison géographique des « ombres longues même à midi » de CV/10 P3, à condition de la placer au sud (incohérence 12).
- La route du col monte en lacets; les escaliers des ardoisiers coupent droit dans la pente, parce que les ouvriers montaient à pied à la carrière et ne faisaient pas le tour des charrettes.

## 4. Les éléments posés et leur raison d'être

Coordonnées en mètres (x, y), coin nord-ouest. Les codes sont ceux de CV/03 et figurent sur le plan d'ensemble; les codes en D (ruines de décor), G7b, E8, L8 et L9 sont ajoutés par ce plan.

### 4.1 Le Terminus (étage 0, y 183 à 224)

| Élément | Où | Pourquoi |
|---|---|---|
| Voie principale et heurtoir à bascule (T1) | voie y 204, de la vallée (ouest) au heurtoir en x 96 | La vallée s'ouvre au sud-ouest: la ligne entre par l'ouest et s'arrête là où la combe la bloque. La voie est au nord du quai: un train à quai ne le cache jamais de la caméra |
| Quai (T1) | x 50 à 94, y 206 à 212 (44 x 6 m) | « Assez long pour deux voitures » (CV/03 l.31). Douze lanternes sur potences au bord sud (une tous les 3,8 m), les esprits du 5 h 12 en deux rangées dos aux lanternes, face à la voie (CV/03 l.176): 6 m de large suffisent pour deux rangs et un passage. Le samovar sur sa table de service au bout est, contre le heurtoir: c'est « la vapeur au bout du quai » de CV/10 section 3 |
| Voie de brume (T1, C4) | au sol de x 96 à 110 au-delà du heurtoir, puis au sol jusqu'au col, sur le sentier de la crête | L'autorail reste au sol et disparaît au col (relecture d'originalité CV/12, R3); la voie n'est tracée que par ses lanternes, qui s'allument à 5 h 12 (CV/01 l.33, 05 A5.1). Le sol au-delà du heurtoir reste dégagé (la friche du heurtoir) pour que la file de lanternes se lise d'un trait |
| Halle des voyageurs (T2) et consigne (T4) | x 30 à 50, y 206 à 218 | En ligne au bout ouest du quai: elle ne cache que la tête du quai (règle de la Halte, carnet du level designer). Porte au sud sur la cour (vue), porte sur le quai à l'est. La consigne est dans la halle, côté quai: coffre commun et armoire de dépannage à deux pas du train |
| Bureau du chef de gare (T3) et maison (T10) | bureau x 22 à 30; maison x 8 à 22; jardin en friche à l'ouest | Le bureau est accolé à la halle, la maison au bureau (CV/03 l.44: « accolée au bureau »): le chef de gare logeait à côté de sa gare. Portes au sud sur la cour |
| Cour et route de la vallée (T13) | y 218 à 224, de la Porte basse (x 0) à x 136 | La route de Pied-de-Combe longe la ligne, comme dans toute vallée; elle dessert la cour de la gare, puis tourne au nord au-delà du heurtoir pour monter |
| Voie de garage, wagon (T7, à poser quand la règle des voies saura un wagon garé) et bout de quai (T8) | voie y 199 (x 34 à 92); wagon x 66 à 86; bout de quai x 62 à 94, y 188 à 196 | Le wagon est garé au nord de la voie principale, donc derrière le quai pour la caméra: il ne le cache jamais. Sa plateforme est au bout est, vue sur le quai (CV/03 l.59). On passe du quai au wagon en contournant le heurtoir (33 s depuis le milieu du quai), ou par la traversée planchéiée de la tête de quai |
| Potager de la gare (T11) | 8 bacs le long du bout de quai, y 189,6 | Au pied du talus, contre le ruisseau qui longe le bout de quai (y 184): on arrose à deux pas. CV/03 dit « le long du quai » (l.45) et « au bout de quai » (l.42): le plan prend le bout de quai, le devant de porte du wagon |
| Château d'eau et guérite (T9) | x 104 à 112, y 195 à 203 | Au bout de la voie, là où la locomotive s'arrête contre le heurtoir et fait son plein; il puise au ruisseau voisin. 18 m: sa zone cachée (nord-est) ne couvre que le ruisseau, rien de praticable. Son pied sud-ouest (la grève d'A3.1) est vu |
| Plaque tournante (T5), remise aux machines (T6) | plaque centre (14, 192), 12 m; remise x 2 à 26, y 168 à 182 | À l'entrée de la gare, côté vallée, où l'on retourne la machine avant de repartir. La remise est adossée au talus, et la crémaillère en part vers le haut: l'ardoise arrivait directement au quai de chargement |
| Cabine d'aiguillage (T12) | x 24 à 30, y 188 à 196 | Au droit des aiguilles de l'entrée (voie de la plaque, voie de garage) |
| Escalier A | x 42, de y 183 (0 m) à 166 (+8 m): 47 marches, 2 paliers | Le raccourci des ardoisiers, de la gare à la placette (CV/03 l.22). Son pied est au bout de la traversée planchéiée: on descend du train, on traverse, on monte |
| Rampe de la gare | de (136, 182) à la placette (52, 166): 86 m à 9,4 % | La route en lacets commence là: elle monte vers l'ouest le long du talus et arrive à la placette par son coin sud-est |
| Friche du heurtoir | x 112 à 160, y 182 à 218 | Vide voulu: l'ancienne cour où l'on stockait l'ardoise avant chargement, retournée à l'herbe. Le premier grand vide qu'on voit en montant la rampe |
| Ruisseau | du lac au sud du plan, ponceaux sous chaque route | Le trop-plein du lac descend toute la pente: il traverse le jardin des tilleuls, remplit le bassin aux mulets, passe sous la Grand-Rue (« l'eau sous la rue », CV/01 l.21), longe le bout de quai et sort vers la vallée |

### 4.2 La Grand-Rue (étage 1, +8 à +14,4 m)

| Élément | Où | Pourquoi |
|---|---|---|
| Placette de la Fontaine (G1) | x 28 à 52, y 144 à 166; puits (en attendant une fontaine de village, section 4.6), tilleul mourant dans son carré de terre défoncé (3 m, planches de bordure en partie arrachées, pas de grille), bancs, brasero bas | Le bas de la rue, au débouché de l'escalier A et de la rampe: le premier lieu du village qu'on atteint |
| Grand-Rue | axe y 153, 7 m, de x 52 (+8) à x 146 (+14,4): pente de 6,8 % | La route qui traverse le village, en pente douce le long de la courbe de niveau |
| Côté amont (nord), portes au sud | G8a, G8b, auberge G2 (x 75 à 92), tabac G5, ruine D1, poste G3, dispensaire G4, fruitière G6 | Les commerces sont du côté amont, face à la caméra et au soleil. L'auberge ferme le tronçon bas, la poste le tronçon du milieu, l'escalier B le haut (08 section 6). La fruitière, au haut, garde sa cave d'affinage creusée dans la pente (fraîche toute l'année) et touche l'étage des Écailles (CV/03 l.177) |
| Côté aval (sud) | fournil G7, D2, G8c, G8d, trouée, G8e, D3, G8f, G7b | Maisons basses qui descendent vers la gare. La trouée (x 94 à 104) est une maison tombée il y a longtemps: un banc et une chaise y regardent la combe, le brasero du milieu, froid (03, G9), entre les deux |
| Ruelle du ruisseau | x 70 à 74 | Le ruisseau passe sous la rue entre deux maisons; on l'entend avant de le voir |
| 24 veilleuses (G10), 3 braseros (G9) | côté amont, x 54 à 144, une tous les 3,9 m | Huit par tronçon (08 section 6). La veilleuse la plus loin de son brasero est à 34 m (tronçon bas, brasero de la placette): 22 s de marche, dans les 40 s de flamme de l'allumoir (tableau ci-dessous) |

<!-- genere:veilleuses:debut -->
| Tronçon | Veilleuses | Brasero | Veilleuse la plus loin | Aller à la marche | Flamme de l'allumoir |
|---|---|---|---|---|---|
| bas (placette à auberge) | x 54 à 78 | (49, 160) | 31 m | 21 s | 40 s (50 et 60 s avec l'aide) |
| milieu (auberge à poste) | x 85 à 114 | (98, 163) | 20 m | 13 s | 40 s (50 et 60 s avec l'aide) |
| haut (poste à escalier B) | x 116 à 146 | (139, 158) | 25 m | 16 s | 40 s (50 et 60 s avec l'aide) |
<!-- genere:veilleuses:fin -->

### 4.3 Les Écailles (étage 2, +19 à +26 m)

| Élément | Où | Pourquoi |
|---|---|---|
| Carreau (E1), front de taille, gare haute | x 5 à 30, y 106 à 132; front au nord-ouest | La carrière est au flanc nord-ouest, à mi-pente (CV/03 l.95); le carreau est la place plate devant le front. La crémaillère y a sa gare (x 12) |
| Cabane du contremaître (E2) | x 20 à 27, y 111 à 117 | À l'entrée du carreau, là où arrive la rue: on y pointait (CV/03 l.177) |
| Forge (E4), atelier de la grande fente (E7), hangar (E8) | forge x 36 à 45; atelier x 33 à 47 au sud de la rue; hangar dans le carreau | La forge à côté du carreau pour affûter les ciseaux (CV/03 l.177); l'atelier de la reine en hangar ouvert sur l'ouest (vu) |
| Rang de maisons mortes (D4, D8) | x 48 à 64, côté amont | Deux maisons d'ardoisiers effondrées entre la forge et le bassin: le premier vide de l'étage |
| Bassin aux mulets (E5) | x 66 à 82, y 110 à 117 | Sur le ruisseau, au bord de la vieille route: on y abreuvait les bêtes de halage. L'escalier C part à côté |
| Rue des Écailles (E3) | six cottages mitoyens x 92 à 134, jardins au sud | Les ouvriers logeaient près du travail; un cottage sur deux est effondré (matériaux, CV/03 section 9). Les jardins au sud gardent les cabanes d'enfants (cache-cache) |
| Escalier B | x 135,5, de la Grand-Rue (+13,7) à la rue des Écailles (+19,8): 36 marches | Il passe dans la venelle entre le dispensaire et la fruitière |

### 4.4 Les Tilleuls (étage 3, +28 à +36 m)

| Élément | Où | Pourquoi |
|---|---|---|
| Kiosque de la Lyre (L1), gare haute | terrasse x 8 à 28; kiosque centre (19, 84) | Au bout haut de la crémaillère des curistes (CV/03 l.23): on descendait de la benne dans la musique |
| Boutique de souvenirs (L6) | x 34 à 42 | À la sortie de la gare haute: les curistes y achetaient leurs cartes postales |
| Salle des Tilleuls (L2), maison Barral (L4), école (L5) | côté amont, portes au sud | Les bâtiments de la vie du dimanche; Barral face au jardin, l'école au bout calme de l'allée |
| Jardin des tilleuls (L3) | x 62 à 118, y 91 à 100, côté aval | Allées, deux bancs face à face, tonnelle; le ruisseau le traverse; l'escalier C y arrive |
| Belvédère (L7) | garde-corps x 128 à 144, au bord du talus | Il regarde vers le sud-ouest, vers le quai en bas (CV/03 l.119): c'est la direction de la caméra, donc une vue de scène ou de photo |
| Ruine D6, villa fermée L9, remise du jardin L8 | | Étage quitté en dernier: fermé plutôt que ruiné |

### 4.5 Les Bains (étage 4) et le Col (étage 5)

| Élément | Où | Pourquoi |
|---|---|---|
| Lac de brume (B1) | x 56 à 137, y 30 à 56 (80 m de long), niveau +42 | Lac glaciaire retenu au sud par une moraine (y 56 à 62); son déversoir (x 76) donne le ruisseau |
| Source chaude (B3), vestiaires (B4) | source x 46 à 50, y 30 à 33 (4 x 3 m); vestiaires x 30 à 42 | La source naît au pied du col (CV/03 l.7), à l'angle nord-ouest du lac; son trop-plein coule dans le lac (6 m); les vestiaires à côté |
| Ponton (B2), cabane de pêche (B5) | ponton x 98 à 100, 12 m dans le lac; cabane sur la moraine | On passe la moraine par 14 marches |
| Route des Bains, départ du sentier (B6) | route au pied de la moraine, y 66; B6 en (146, 62) | La route arrive par l'est (lacet) et longe le lac jusqu'à la source; le sentier du col part de l'angle est |
| Veilleuse (C1), clocheton (C2), replat (C3), voie de brume (C4) | C1 en (122, 10) sur un ressaut (15 marches); C2 x 104 à 109; C3 x 66 à 96; C4 en (150, 8) | La Veilleuse au point de passage du col; le clocheton à côté (la cloche guidait aussi les muletiers); le replat regarde l'ouest, la vallée et la ligne |

### 4.6 Ce que le relief a changé au prototype (2026-12-29, ADR 0028)

Règle: un talus fait 35 degrés au plus (sinon la caméra au plus près ne voit plus son pied); plus raide, c'est un mur, et il se déclare. Les bandes d'origine ne tenaient pas partout: voici chaque écart et sa raison. Données: `donnees-src/lieux/combe-veilleuse/plan/dehors/etages.json`.

| Écart | Avant | Maintenant | Pourquoi |
|---|---|---|---|
| Pied du talus du Terminus | y 180 | y 183 (182 devant la remise T6) | 3 m de plus au talus: il descend jusqu'au ruisseau et au pied de l'escalier A, sans bande perdue entre les deux |
| Bord sud de la Grand-Rue | y 168 | y 166 à la placette, 165 jusqu'à x 129, 163 au-delà | au nu des maisons d'aval et au haut de l'escalier; à l'est, le mur recule là où il est le plus haut pour ne pas cacher qui monte la rampe |
| Bord ouest de la Grand-Rue | x 24 | x 28 | le bord de la placette: rien n'était posé dans ces 4 m, le flanc de la combe commence là |
| Mur de la Grand-Rue | aucun | y 165 à 166, 4,2 m au plus haut | la rampe passe trop près sous la rue pour un talus; le mur porte les maisons d'aval, et la trouée devient un belvédère |
| Sol des bâtiments | suit la pente | à plat, au niveau de la porte | sans cela le sol traversait la remise T6 (9 m de montée dans son emprise) et l'auberge (0,6 m); chaque maison a son replat |
| Mur de la placette | aucun | au coin sud-ouest, x 27 à 38, y 156 à 167, 7,1 m au plus haut | la remise est creusée au pied du versant: ce mur tient la placette au-dessus d'elle |
| Marches dans deux venelles | aucune | x 92 (auberge, tabac) et x 64 (fournil, D2), 1 m | deux planchers à plat dans une rue en pente laissent une marche entre eux |
| Muret aval de la rampe | aucun | de x 72 à 138, 1,9 m au plus haut | la rampe serre le ruisseau |
| Fontaine de la placette | fontaine | puits | le seul modèle de fontaine est une fontaine de ville, réservée à Hautefonte; la placette garde son nom, la fontaine de village reste à faire |
| Tilleul de la placette | sur le pavé | dans un carré de terre de 3 m, 7 planches de bordure sur 12 | un arbre ne pousse pas dans un pavé nu, et personne n'a posé de grille dans un village vide. Limite: en jeu, il a encore le feuillage d'un tilleul sain et une bordure de bois; le tilleul mourant et la bordure de pierre descellée restent à modéliser |
| Wagon (T7) | posé | dessiné, pas encore posé en jeu | la règle des voies refuse un bâtiment sur une voie: à poser quand elle saura un wagon garé |

**À revoir par le level designer, hors prototype**: les Écailles (+19 à +26 m) dominent la Grand-Rue (+8 à +14,4 m) de 5 à 16 m sur une bande de talus de 6 m seulement (y 132 à 138). À 35 degrés, 6 m de large n'en montent que 4: ce serait une falaise presque partout. Rien n'est tranché ici.

## 5. Circulation et pentes

**La route haute** (lacets): de la Porte basse à la source, sans marche, praticable par une charrette. Pentes de 10,7 % au plus.

<!-- genere:route:debut -->
| Tronçon | Longueur | Dénivelé | Pente la plus forte |
|---|---|---|---|
| route de la vallée et cour | 134 m | +0,0 m | 0,0 % |
| rampe de la gare | 86 m | +8,0 m | 9,4 % |
| Grand-Rue | 94 m | +6,4 m | 6,8 % |
| lacet est (Grand-Rue, Écailles) | 44 m | +4,6 m | 10,7 % |
| rue des Écailles | 118 m | +7,0 m | 5,9 % |
| lacet ouest (Écailles, Tilleuls) | 36 m | +2,0 m | 5,8 % |
| allée des Tilleuls | 120 m | +8,0 m | 6,7 % |
| lacet est (Tilleuls, Bains) | 28 m | +2,5 m | 10,1 % |
| route des Bains | 106 m | +4,5 m | 4,2 % |
| sentier du col (B6 à C1) | 66 m | +15,0 m | 18,2 % |
<!-- genere:route:fin -->

**Les escaliers** (CV/03 l.22 les veut « raides », raccourcis « à 40 % de la durée de la route »):

<!-- genere:escaliers:debut -->
| Escalier | Montée | Marches | Contremarche | Giron | Paliers | Longueur | Par la route | Rapport |
|---|---|---|---|---|---|---|---|---|
| escalier A (Terminus, placette) | 8,0 m | 47 | 17 cm | 31 cm | 2 | 19 m (13 s) | 312 m (3 min 28 s) | 6 % |
| escalier B (haut de la Grand-Rue, rue des Écailles) | 6,1 m | 36 | 17 cm | 28 cm | 2 | 31 m (20 s) | 67 m (45 s) | 46 % |
| escalier C (bassin aux mulets, jardin des tilleuls) | 8,8 m | 52 | 17 cm | 30 cm | 3 | 25 m (16 s) | 155 m (1 min 43 s) | 16 % |
| marches du sentier du col | 5,0 m | 29 | 17 cm | 29 cm | 1 | 16 m (11 s) | aucune | |
| marches de la Veilleuse du col | 2,5 m | 15 | 17 cm | 30 cm | 0 | 7 m (5 s) | aucune | |
| marches de la moraine (ponton) | 2,3 m | 14 | 17 cm | 30 cm | 0 | 8 m (6 s) | aucune | |
<!-- genere:escaliers:fin -->

L'escalier B tient les 40 % (46 %); A et C font bien mieux (6 et 16 %), parce qu'ils coupent un lacet entier: c'est ce qu'est un raccourci d'ardoisier. La vitesse du moteur sur des marches n'est pas connue: les temps comptent la marche normale.

**La crémaillère** (E6): 72 m en ligne droite de la remise T6 au carreau E1 puis à la gare haute des Tilleuls (L1), le long du flanc ouest; elle franchit le front de taille sur une estacade. Ruine au départ, elle n'est pas dans le réseau à pied. Le « trajet de 20 secondes » de CV/03 l.23 demande 3,6 m/s, une vitesse plausible de benne.

## 6. Distances et temps de marche, confrontés à l'horloge

<!-- genere:distances:debut -->
| Trajet | Plan | Marche (réel) | Horloge du jeu | Course (réel) |
|---|---|---|---|---|
| du quai (milieu) au wagon | 49 m | 33 s | 16 min | 15 s |
| du samovar au bureau T3 | 81 m | 54 s | 26 min | 25 s |
| du quai à la placette (escalier A) | 84 m | 56 s | 27 min | 26 s |
| du quai à la placette (rampe) | 289 m | 3 min 12 s | 1 h 32 | 1 min 30 s |
| de la placette au haut de la Grand-Rue | 107 m | 1 min 11 s | 34 min | 33 s |
| du quai au carreau E1 | 332 m | 3 min 41 s | 1 h 46 | 1 min 44 s |
| du quai au kiosque L1 | 357 m | 3 min 58 s | 1 h 54 | 1 min 51 s |
| du quai au lac (route seule) | 777 m | 8 min 38 s | 4 h 09 | 4 min 03 s |
| du quai au lac (escaliers A, B, C) | 451 m | 5 min 01 s | 2 h 24 | 2 min 21 s |
| du quai à la Veilleuse du col (escaliers) | 465 m | 5 min 10 s | 2 h 29 | 2 min 25 s |
| de la Veilleuse du col à la halle (A5.1 puis A5.2) | 457 m | 5 min 04 s | 2 h 26 | 2 min 23 s |
| de la Porte basse au wagon (un vivant qui monte) | 126 m | 1 min 24 s | 40 min | 39 s |
<!-- genere:distances:fin -->

Ce qu'il en découle:

1. **La nuit est courte et la pente est longue.** Une nuit de scène dure de 20 h 30 à 6 h: 9 h 30 de jeu, 1 786 m de marche. Monter du quai à la Veilleuse du col par les escaliers en prend 2 h 29, redescendre autant. A5.1 (dès 20 h 30 au col) puis A5.2 (thé à la halle) puis A5.3 (5 h au heurtoir) tiennent: arrivée au col vers 23 h, retour à la halle vers 1 h 30 (les scènes figent l'horloge), plus de trois heures de marge.
2. **La Grand-Rue tient avant minuit.** A1.4 au quai à 20 h 30, puis la halle (A1.6), puis la placette à 27 minutes de jeu: on y est vers 21 h; il reste 3 heures de jeu (6 min 15 s réelles) pour les huit premières veilleuses, dans les 6 à 10 minutes de 02 section 2.
3. **La Nuit des veilleuses** (08 section 5.3): la chaîne du col au quai fait 465 m par les escaliers, 2 h 29 de jeu sur les 8 h 30 de la fête; 60 veilleuses font une veilleuse tous les 7,8 m, six braseros un tous les 78 m. Au plus 3 à 4 veilleuses tiennent dans un cadre de 18 m: le plafond de 20 visibles ensemble (03 l.175) ne peut pas être atteint.
4. **Un vivant qui monte de Pied-de-Combe** franchit la Porte basse et arrive au wagon en 40 minutes de jeu: la scène d'arrivée « au crépuscule » (08 section 2.5) se cale sur ce temps.

## 7. Les trajets de la suite principale

Trajets à pied tracés sur le plan d'ensemble (une couleur par acte), entre les lieux de chaque étape dans l'ordre de 05, au plus court sur le réseau ouvert à cet acte, escaliers compris. Les voyages vers Aubrune et Hautefonte (A4.1) et les suites (A4.6) ne sont pas comptés.

<!-- genere:actes:debut -->
| Acte | À pied (ordre des étapes) | Marche (réel) | Horloge du jeu |
|---|---|---|---|
| Acte 1, « Le quai chaud » | 699 m | 7 min 46 s | 3 h 44 |
| Acte 2, « Le dernier soir » | 907 m | 10 min 05 s | 4 h 50 |
| Acte 3, « Le chef de ligne » | 1049 m | 11 min 40 s | 5 h 36 |
| Acte 4, « Le règlement » (hors suites et voyages) | 1380 m | 15 min 20 s | 7 h 22 |
| Acte 5, « 5 h 12 » | 1209 m | 13 min 26 s | 6 h 27 |
<!-- genere:actes:fin -->

- Ordre des lieux par acte (script, `STEPS`): acte 1, quai, samovar, wagon, bureau, halle, plaque, potager, quai (nuit), halle, placette, auberge, quai, wagon; acte 2, wagon, dispensaire, poste, auberge, tabac, puis les témoins de nuit, la rue entière d'un bout à l'autre, la halle; acte 3, château d'eau, quai, wagon, cabane du contremaître, kiosque, école, une ruine à démonter des Écailles, maison du chef; acte 4, plaque, cabine, remise, halle, remise (battant), clocheton, halle, bureau; acte 5, Veilleuse du col, halle, heurtoir, halle, quai, Porte basse, maison du chef, bureau.
- Les actes 1 et 2 se jouent à moins de 200 m du quai (le haut de la Grand-Rue est à 191 m): le Terminus et la Grand-Rue sont le cœur des premières soirées, comme le veut le jalon C1. La marche y pèse 8 à 10 minutes réelles sur 80 à 95 minutes d'histoire.
- Les actes 4 et 5 montent au col: c'est là que la pente se fait sentir (1 200 à 1 400 m, 13 à 15 minutes réelles).

## 8. Le prototype jouable à deux (`plan-prototype.png`)

Zone: x 0 à 160, y 128 à 224 (5 x 3 tuiles). Contenu demandé: la halte à l'arrivée, la première rue, la première maison à rallumer, les points de vue de l'arrivée. C'est aussi le contenu du jalon C1 (cahier 13.2: Terminus et Grand-Rue, de jour et de nuit).

| Élément | Mesures | Pourquoi dans le prototype |
|---|---|---|
| Quai, autorail, samovar, heurtoir, voie de brume au sol | quai 44 x 6 m; 12 lanternes | L'arrivée (CV/10 section 3), A1.1, A1.4, A1.8 (le 5 h 12) |
| Wagon et bout de quai | wagon 20 x 3 m; bout de quai 32 x 8 m; 8 bacs | A1.2 (le logement), le potager |
| Halle, consigne, bureau, plaque | halle 20 x 12 m | A1.3 (les quatre lieux), A1.6 (le comité) |
| Escalier A, rampe, placette | 47 marches; rampe 86 m | A1.7 (la première veilleuse), le premier raccourci |
| Grand-Rue, 24 veilleuses, 3 braseros | 94 m de rue, 7 m de large | A1.7, A2.6, l'activité de nuit de départ |
| Auberge du Relais (G2) et son rez-de-chaussée | 17 x 10 m: salle de 40 couverts (10 tables de 4, 0,8 m entre dossiers, 1,2 m devant le comptoir et 1 m derrière), comptoir, cuisine, salle des cartes et escalier de cave côté pente; porte au sud | La première maison qui se rallume: elle ferme le tronçon des huit premières veilleuses (A1.7), sa fenêtre s'allume vert d'eau la première nuit (Zénaïde), ambre à l'Éveil de la rue (A2.6), et Perrine y rallume le premier feu d'un vivant de la Grand-Rue (fumée). A2.4 s'y joue (cave) |

**Points de vue de l'arrivée** (cadres bleus: empreinte au sol de la vue, à l'altitude de sa cible; contenu calculé par projection orthographique, hauteurs comprises):

<!-- genere:vues:debut -->
| Vue | Moment | Largeur | Fond au sol | Dans le cadre |
|---|---|---|---|---|
| V1 | 0 à 4 s: fondu sur la brume, autorail à quai | 28 m | 20,6 m | autorail à quai, lanternes du quai (milieu), marchepied, wagon |
| V2 | 4 à 9 s: descente au marchepied, le Contrôleur | 14 m | 10,3 m | marchepied |
| V3 | 9 à 15 s: l'autorail repart au-delà du heurtoir | 28 m | 20,6 m | samovar, heurtoir, voie de brume au sol |
| V4a | 15 à 17 s: la brume se lève, départ du travelling | 28 m | 20,6 m | autorail à quai, wagon, bout de quai, potager |
| V4b | 17 à 20 s: arrivée du travelling, haut de l'escalier A | 28 m | 20,6 m | haut de l'escalier A, façade ouest du fournil G7, placette (puits) |
| V5 | 20 à 30 s: main rendue, vers le samovar | 18 m | 13,2 m | samovar |
<!-- genere:vues:fin -->

V4 est découpé en deux: à 28 m de large, le cadre ne couvre que 20,6 m de fond au sol, alors que la placette est à 50 m au nord du quai et 8 m plus haut. CV/10 section 3 veut qu'on « découvre la pente » entre 15 et 20 s: il faut un travelling de V4a (bout de quai, wagon) à V4b (haut de l'escalier A, placette, façade du fournil), puis un retour vers V5. Les deux cibles sont à 37 m l'une de l'autre: trois secondes à 12 m/s de caméra; à régler en scène.

## 8 bis. Densité mesurée de la zone du prototype

Mesure de `13-densite.md` (sections 1.1 à 1.4), de jour, village abandonné, sur ce qui est vraiment posé dans `donnees-src` (`mobilier.json`, `nature.json`): un cadre de 18 x 13 m par mètre de réseau à pied. Mesure sévère: une cueillette de saison ne compte pas comme « à faire », deux exemplaires au plus d'un même meuble comptent par cadre, un élément caché par une maison ne compte que si le jeu efface cette maison. Chaque case: minimum / médiane (plancher).

<!-- genere:densite:debut -->
| Type d'endroit | Cadres | Signes posés (plancher) | À voir (plancher) | Interactions (plancher) | À faire (plancher) | Plus grand vide (plafond) | Où | Plus long trajet au-delà de 6 m | Sous le plancher |
|---|---|---|---|---|---|---|---|---|---|
| Quai et bout de quai | 90 | 2 / 3 (2) | 4 / 6 (4) | 2 / 4 (1) | 1 / 2 (1) | 5,1 m (7 m) | (69, 192) | 0 m | 0 |
| Grand-Rue et placette | 146 | 3 / 4 (3) | 4 / 6 (4) | 2 / 4 (1) | 1 / 2 (1) | 6,5 m (8 m) | (57, 153) | 1 m | 0 |
| Ruelle et seuils | 39 | 2 / 4 (2) | 2 / 5 (2) | 1 / 5 (1) | 1 / 2 (1) | 6,5 m (8 m) | (74, 155) | 2 m | 0 |
| Escalier A | 18 | 3 / 5 (1) | 2 / 3 (2) | 1 / 2 (1) | 1 / 2 (1) | 4,9 m (7 m) | (42, 167) | 0 m | 0 |
| Ruine (abords) | 35 | 3 / 5 (3) | 3 / 5 (3) | 3 / 4 (2) | 2 / 3 (2) | 5,5 m (6 m) | (121, 153) | 0 m | 0 |
| Cour, route, rampe et chemins du Terminus | 370 | 1 / 3 (1) | 1 / 2 (1) | 1 / 2 (1) | 0 / 2 (0) | 8,2 m (10 m) | (55, 167) | 5 m | 0 |
| Vide voulu: route le long de la friche | 40 | 0 / 2 (0) | 1 / 3 (1) | 1 / 2 (0) | 1 / 2 (0) | 5,7 m (10 m) | (136, 199) | 0 m | 0 |
<!-- genere:densite:fin -->

Lecture: aucun cadre n'est sous le plancher de son type; avant les poses, les 738 l'étaient. Le « plus grand vide » est la distance à l'interaction la plus proche, au même étage. `python3 -I dessiner_plan.py` refuse maintenant (erreur) tout cadre sous le plancher et plus de deux points de fouille dans un cadre. `tests/combe-rayon-de-vide.test.ts` prouve le rayon sur la carte fabriquée, avec ce qui s'atteint à pied, et que chacun des deux joueurs a son geste à deux rayons de marche.

Planches: `captures/2026-12-30-combe-contenu/`, sur le sol en étages: quai, escalier A, placette, Grand-Rue ouest et est, trouée, rampe; auberge, tabac et fruitière (et `enseignes-jour-et-23h`); les lieux à 20 h 30; la rue porte par porte, de jour et à 23 h; le haut de la rue; la placette à 14 h, 18 h 30 et 23 h (`placette-14h-18h30-23h`, `placette-ensemble`), la rue aux mêmes heures (`rue-portes-jour`, `-soir`, `-nuit`), les autres portes (`autres-portes`), toutes avec l'ambiance de Combe sauf les vues à ras du sol; dix vues à ras du sol pour juger les hauteurs.

**Limites, dites.** Les façades comptent dans la grille comme signes d'abandon; ici elles ne comptent pas, parce qu'en jeu les maisons ont encore l'air intactes (modèles à faire). La règle des trois verbes différents dans deux cadres voisins (13-densite 5.4) n'est pas tenue partout: sept choses se lisent maintenant (horaire, tableau des habitants, affiche, avis, deux boîtes, borne), il en faudrait encore. Certains cadres montrent trois herbes, buissons, pierres ou branches du même modèle, toujours des plantes et des débris, jamais trois meubles, sauf la clôture du chef de gare, qui est une seule clôture.

**À savoir en regardant les planches.** Une tache pâle près de la table du déménagement: c'est l'armoire, que le jeu efface quand elle cache le joueur. Le bloc gris entre l'auberge et le tabac: le petit mur qui rattrape la différence de niveau; il ferme un interstice de 1 m, sans marche ni passage, et l'objet couché à côté est un tonnelet. `nuit-noire-avant-fait-apercu`: la troisième colonne est un aperçu sans les lampes de porte des maisons provisoires, qui dépendent du rendu; ce n'est pas l'état du jeu.

**La nuit est noire.** Les douze veilleuses sont éteintes au début: un poteau nu en attendant le modèle du réverbère éteint (`ambiance.md`, section 9). On les allume une à une, jusqu'à l'aube (`rallumer-d-un-geste`).

**Vide voulu: la friche du heurtoir** (x 112 à 160, y 182 à 218). La route la longe avec, à ses bords, l'abri du cantonnier, un lorry et des blocs d'ardoise; l'intérieur reste nu pour que la file des lanternes de la voie de brume se lise d'un trait (section 4.1). Un geste reste toujours à moins de 6 m sur la route.

**Ce qu'il y a autour** (défaut vu par le client le 2026-12-30: des veilleuses plantées sur les seuils). Le script refuse maintenant: rien devant une porte (2 m de profondeur, 0,4 m de chaque côté du vantail), rien de plus haut que l'appui devant une fenêtre, rien de haut devant une enseigne à venir, aucun meuble plein à moins de 0,75 m de l'axe d'un chemin. Il contrôle aussi les façades à venir (maisons abandonnées à l'étude), dont les portes, les fenêtres et les vitrines ne sont pas au même endroit: chaque pose convient aux deux. Pour la place des portes, ce plan fait foi (fruitière x 142, tabac x 97), pas l'étude des maisons; le contrôle sur l'étude reste une marge. Les 12 veilleuses gardent le bord amont, à un angle de maison ou entre deux façades quand il y en a un, sinon entre deux ouvertures (auberge, poste); 5 à 12 m entre deux poteaux au lieu de 8 partout. Le brasero de la trouée brûlait seul dans l'herbe, en plein jour: il est maintenant froid, entre la chaise et le banc, ses bûches à côté; celui du haut de la rue est froid aussi (03, G9); un geste « Rallumer » les allume jusqu'à l'aube, en données (`combe-brasero-froid`, conditions `brasero-*-froid` et `brasero-*-rallume`), et l'activité des veilleuses n'aura qu'à changer ces conditions. Seul brûle celui de la placette: c'est la braise que Barthélemy montre pour prendre la première flamme (D-12). Chaque porte a été regardée (`rue-portes-jour` et `rue-portes-nuit`).

**Carte postale de la boîte de la gare (LA08).** Aujourd'hui elle se voit et ne se prend pas: le texte et le jeu disent la même chose. Le jour où elle se prend, sans code du moteur: une ressource qui ne revient jamais (`respawnDays: null`), puis deux boîtes à la même place, l'une avant, l'autre après (condition `harvested`), la seconde avec un texte sans carte. À prévoir alors: la fiche de l'objet, la seconde fiche de lecture, et un modèle de boîte sans lettre, qui servirait dès maintenant à la poste.

**Places réservées.** Elles attendent des modèles en préparation. Elles ne comptent dans aucune mesure ci-dessus, et le script refuse qu'on y pose autre chose.

<!-- genere:reserves:debut -->
| Réservé | Place (x, y, largeur, profondeur) | Pourquoi là |
|---|---|---|
| charrette à bras sans roue | (68, 217) 2 x 1 m | le dernier déménagement fait à la main, au bord de la cour où l'on chargeait; à réparer à deux |
| panneaux de gare au nom de Combe-Veilleuse | (59, 210) 1 x 1 m; (87, 210) 1 x 1 m | un par moitié de quai, dos aux lanternes, lisible du train |
| samovar et ses deux tasses | (89, 208) 2 x 1 m | la seule chaleur de l'arrivée, au bout du quai |
| tablier du pont-bascule | (126, 220) 3 x 2 m | dans la chaussée: on pesait l'ardoise à l'entrée de l'ancienne cour |
| guérite de pesée | (130, 215) 2 x 2 m | à côté du tablier: l'un monte dessus, l'autre lit le cadran |
| lavoir et sa vanne | (118, 212) 3 x 3 m | au plus bas du village, là où le ruisseau sort vers la vallée; geste à deux |
| chèvre Cabriole | (126, 199) 2 x 2 m | elle broute la friche, à l'écart de la route et de la file des lanternes |
| bas de l'escalier B | (134, 145) 3 x 5 m | l'escalier s'ouvre à l'acte 3: son pied reste libre |
| entrée du jardin de la poste | (119, 148) 3 x 2 m | entre les deux clôtures: on y passe |
| étal renversé | (43, 150) 2 x 1 m | le dernier marché: ses caisses et son ardoise attendent autour |
| chatte du fournil | (52, 163) 1 x 1 m | devant le four froid, l'endroit le plus abrité de la rue |
| enseigne « AUBERGE DU REL » | au mur, au-dessus de la porte (83, 149) | le métier de la maison, à demi effacé |
| enseigne « TAB » | au mur, au-dessus de la vitrine à venir (98,2, 149); rien devant l'une ni l'autre | le métier de la maison, à demi effacé |
| enseigne « FRUITI » | au mur, au-dessus de la vitrine à venir (143,3, 149); rien devant l'une ni l'autre | le métier de la maison, à demi effacé |
<!-- genere:reserves:fin -->

Ce qui a été posé (441 éléments, dont 14 flammes qui n'apparaissent qu'une fois allumées et deux objets fouillés qui remplacent les pleins, chacun avec son « pourquoi » dans `mobilier.json` et `nature.json`), par groupe:

| Groupe (début des identifiants) | Ce qu'on y trouve | Qui l'a laissé, pourquoi ici |
|---|---|---|
| Quai (`quai-`, `entrevoie-`) | deux bancs, malle, caisses, bois, seau, tabouret, plate-bande | Émile entretient le quai: tout y est rangé dos aux lanternes, le passage et le rang des esprits restent libres. L'abandon commence au pied du quai et entre les voies |
| Bout de quai (`potager-`) | deux planches envahies, bordures de bacs, bêche, arrosoir, banc | l'ancien potager de la gare (T11): on lit la rangée de bacs au sol; le devant de la porte du wagon (T7) reste libre |
| Heurtoir et château d'eau (`heurtoir-`, `chateau-`) | heurtoir, pompe, seau, pierre plate | la ligne finit là; on se débarbouille à la pompe en descendant du train |
| Traversée, escalier A, cabine, remise (`traversee-`, `esca-`, `cabine-`, `signal-`, `plaque-`, `remise-`) | traverses, essieu, carré fermé, jardinet de l'aiguilleur, une chose à ramasser par palier | ce que les métiers du rail ont posé en partant; l'aire de la plaque tournante reste libre. Rien de solide sur l'escalier |
| Porte basse et cour (`porte-`, `chef-`, `cour-`, `lavoir-`) | borne, tableau des habitants, jardin du chef, banc, bois, poteaux du télégraphe, abreuvoir, baquet | on entrait par là et l'on y chargeait à la main; les poteaux suivent la route, un tous les trente mètres |
| Coude et friche (`coude-`, `friche-`) | abri du cantonnier, sa pelle, ses pierres, lorry, blocs d'ardoise | il entretenait la route du col là où elle commence à monter |
| Rampe (`rampe-`) | pierres, branches, laisse de crue, seaux, pelle | tombé du talus ou d'une charrette; rien de solide sur la chaussée ni sur les murs |
| Placette (`placette-`, `demenagement-`) | cinq scènes (`placette-proposition.md`): le feu tenu, la fontaine et sa lessive, le dernier marché, les cartes et les quilles, l'affiche et la chaise du bal; plus un déménagement laissé en plan | la place des bals et des veillées, puis des départs: ce qui ne tenait pas dans la camionnette est resté en haut de la rampe |
| Grand-Rue (`zen-`, `ruine-`, `ruelle-`, `auberge-`, `tabac-`, `poste-`, `jardin-poste-`, `dispensaire-`, `fruitiere-`, `rue-abandon-`) | devant chaque porte, le métier de la maison; entre elles, ce qui pousse et ce qui tombe | côté amont surtout: côté aval, le toit des maisons basses cacherait tout |
| Passages des ruines (`ruine-d-`, `ruine-f-`, `annexe-`, `oscar-`, `aurele-`) | jardinet, panier, lattes, pierres | les familles parties (Vernet, Rouvière); on ne les voit que lorsque le jeu efface la maison devant le joueur |
| Trouée (`trouee-`) | chaise, banc, brasero froid et ses bûches, caisse, pierres | la maison tombée; quelqu'un y regardait la combe chaque soir, près du feu |
| Haut de la rue (`haut-`, `lacet-`) | bancs du feu, poteau indicateur, rochers | la rue finit, la route des Écailles commence |
| Pente, de la Grand-Rue à la gare (`talus-`, `sentier-`, `potager-epouvantail`, `esca-malle`, `cabine-chaise`...) | épouvantail, poulailler vide, malle qui s'ouvre, chaise, ronces, buissons, bouleaux | ce qu'on a laissé en partant et ce qui a poussé depuis; plus aucun vide de plus de 6 m à la caméra du jeu (`captures/2026-12-30-combe-pente/releve.md`) |
| Arbres (`talus-`, `bouleau-`, `saule-`, `pommier-`) | bouleaux et frênes sur le talus, saule au ruisseau, pommier de la gare | la forêt redescend; aucun tronc sur un pavé, aucun ne cache l'escalier A ni la file des lanternes |

## 9. Ce que voit la caméra par défaut

Contrôle du script: un rayon part de chaque point, à 1,2 m au-dessus de son sol, vers la caméra (sud-ouest, 50 degrés); s'il touche un bâtiment plus haut que lui à cet endroit (base plus hauteur, toit compris), le point est caché. Une porte sur une façade nord ou est est « dos à la caméra ».

<!-- genere:camera:debut -->
| Point (buste à 1,2 m) | Caméra par défaut (sud-ouest, 50 degrés) |
|---|---|
| marchepied de l'autorail (quai, x 60) | vu |
| tête du quai (porte de la halle) | caché par: T2 (halle des voyageurs (et consigne T4)) |
| milieu du quai (rangées du 5 h 12) | vu |
| samovar | vu |
| heurtoir à bascule | vu |
| porte du wagon (plateforme) | caché par: sa propre façade, tournée vers l'est (dos à la caméra) |
| bout de quai (bancs) | vu |
| pied du château d'eau (grève, A3.1) | vu |
| porte de la halle (cour) | vu |
| porte de la halle sur le quai | caché par: T2 (halle des voyageurs (et consigne T4)) |
| porte du bureau T3 | vu |
| pied de l'escalier A | vu |
| placette, puits | vu |
| porte de l'auberge G2 | vu |
| porte de la poste G3 | vu |
| porte du dispensaire G4 | vu |
| veilleuse la plus basse sur poteau (bord amont) | vu |
| milieu de la Grand-Rue | vu |
| bord aval de la Grand-Rue | vu |
| porte de la maison de souvenirs G8e | vu |
| cabane du contremaître E2 | vu |
| rue des Écailles (cottages) | vu |
| kiosque L1 | vu |
| porte de la maison Barral L4 | vu |
| jardin, deux bancs L3 | vu |
| source chaude B3 | vu |
| ponton B2 | vu |
| Veilleuse du col C1 | vu |
<!-- genere:camera:fin -->

Trois points cachés, acceptés: la tête du quai et la porte de la halle sur le quai (la halle est en ligne au bout du quai, comme à la Halte d'Aubrune: on voit tout le reste du quai; depuis les orientations du nord et de l'est, la porte est vue), et la porte du wagon (plateforme à l'est, sur 1 m: le wagon fait 4 m). Ces trois-là demandent la découpe ou le fondu des volumes devant un joueur (CLAUDE.md, lisibilité en isométrique). Choix faits avec cette règle: le château d'eau posé au bout de la voie (plus au nord, au pied du talus, sa zone cachée aurait couvert une dizaine de mètres de la rampe), toutes les veilleuses côté amont, les maisons aval à un seul niveau au-dessus de la rue.

## 10. Ce qui fait le lugubre dans le plan

**Des maisons fermées, et un tiers qui le restera.** CV/10 P1 veut qu'un tiers des maisons de chaque étage reste à l'abandon jusqu'à la fin; le plan pose ces ruines de décor (hachures noires) et les distingue des neuf ruines à démonter (hachures claires, CV/03 section 9: trois maisons de la Grand-Rue, trois cottages, la boulangerie annexe G7b, la remise du jardin L8, le hangar de la carrière E8).

<!-- genere:etats:debut -->
| Étage | Bâtiments | Volets fermés ou lieux d'attache | Souvenirs | À démonter | Ruines de décor | À relever ou non | Maisons en ruine de décor (sur souvenirs, vides et décor) |
|---|---|---|---|---|---|---|---|
| Les Bains | 2 | 0 | 0 | 0 | 0 | 2 | sans maison |
| Les Tilleuls | 7 | 4 | 0 | 1 | 1 | 1 | 1 sur 2 (50 %) |
| Les Écailles | 13 | 2 | 3 | 4 | 3 | 1 | 3 sur 10 (30 %) |
| La Grand-Rue | 16 | 4 | 3 | 4 | 3 | 2 | 3 sur 10 (30 %) |
| Le Terminus | 5 | 4 | 0 | 0 | 0 | 1 | sans maison |
<!-- genere:etats:fin -->

**Des vides.** Part bâtie par étage (Aubrune: 1,8 %; Hautefonte: 48 % dans la Gare). Le village n'est dense qu'à la Grand-Rue; ailleurs, le vide est le décor: la trouée de la Grand-Rue, le rang de maisons mortes des Écailles, la friche du heurtoir, le replat du col.

<!-- genere:vides:debut -->
| Étage | Surface de l'étage | Bâti au sol | Part bâtie |
|---|---|---|---|
| Le Col | 2400 m² | 25 m² | 1 % |
| Les Bains | 5984 m² | 150 m² | 3 % |
| Les Tilleuls | 4368 m² | 638 m² | 15 % |
| Les Écailles | 4160 m² | 717 m² | 17 % |
| La Grand-Rue | 3696 m² | 1099 m² | 30 % |
| Le Terminus | 6720 m² | 982 m² | 15 % |
<!-- genere:vides:fin -->

**Des vues bouchées.** Trois creux de brume (hachures pâles du plan): le fond du Terminus la nuit (« la brume s'y accumule », CV/03 l.31), le lac, le col. Le cadre de jeu (18 x 13 m) ne montre jamais plus d'un étage: de la placette on ne voit pas le quai, du quai on ne voit pas la placette; la brume linéaire ferme le reste. La vue ne s'ouvre qu'aux belvédères (trouée de la Grand-Rue, guérite du château d'eau, belvédère des Tilleuls, replat du col), en scène ou en photo.

**Un seul point chaud à l'arrivée.** Le matin du premier jour, la seule chaleur est le samovar au bout du quai; puis la fumée du wagon (A1.2); la première nuit, les douze lanternes et les huit premières veilleuses. Couverture des chemins ouverts par les ancres chaudes (CV/10 P7, rayon de 25 m):

<!-- genere:ancres:debut -->
| Moment | Chemins ouverts (acte) | Part des chemins à moins de 25 m d'une ancre chaude | Point le plus loin |
|---|---|---|---|
| arrivée, jour (samovar seul) | 1 | 20 % | 89 m |
| acte 1, jour (samovar, fumée du wagon) | 1 | 29 % | 77 m |
| acte 1, nuit (lanternes, wagon, 8 veilleuses) | 1 | 69 % | 51 m |
| acte 2, nuit (Grand-Rue allumée) | 2 | 80 % | 51 m |
| acte 3, jour (samovar, wagon, bureau) | 3 | 22 % | 152 m |
| acte 3, nuit, avec les 24 lanternes de jalon (proposition) | 3 | 77 % | 67 m |
| acte 4, nuit, avec les lanternes de jalon (proposition) | 4 | 74 % | 72 m |
<!-- genere:ancres:fin -->

La règle d'or de P7 (« de n'importe quel point, une ancre chaude dans le champ ou à moins de 25 m ») n'est pas tenue le jour, et c'est voulu par le point chaud unique: incohérence 6, avec une proposition. Les 24 lanternes de jalon (cercles ambre, proposition) sont les lanternes d'Émile qui ne sont pas au quai (CV/03 l.51: 36 en tout, 12 au quai, les 24 autres ne sont posées nulle part): une tous les 19 m sur le chemin des escaliers, du samovar à la Veilleuse du col. La nuit, elles font le fil qui monte; c'est aussi le trajet de la chaîne de la Nuit des veilleuses.

**Des barrières douces, pas des murs** (CV/03 l.27). Passages d'un acte à l'autre (losanges du plan):

<!-- genere:barrieres:debut -->
| Passage | Classe | Ouvre à l'acte | Barrière douce proposée |
|---|---|---|---|
| gr-poste à gr-121 | rue | 2 | nappe de brume en travers de la rue (une carte de brume, sous 5 % de l'écran) |
| lacet-e1a à lacet-e1b | route | 3 | barrière de bois levée à la main, écriteau |
| gr-escB à escB-haut | escalier | 3 | portillon de fer et écriteau d'Émile |
| lacet-e2b à ba-est | route | 4 | barrière de bois levée à la main, écriteau |
<!-- genere:barrieres:fin -->

La chaîne du sentier du col (B6) double la barrière du lacet des Bains, puisque Bains et col ouvrent au même acte: elle reste comme décor (le panneau « Veilleuse »).

**L'ordre de rallumage** (pastilles ambre R1 à R12): le lugubre recule de bas en haut. R1 à R7 suivent l'histoire et sont fixes: le quai (samovar, puis lanternes), le wagon, le bas de la Grand-Rue, la Grand-Rue entière, le château d'eau (Émile descend), la maison du chef hors d'eau, le bureau remis (fumée qui fait monter Jacqueline). R8 à R10 suivent les suites choisies (Écailles, Tilleuls, Bains), dans l'ordre conseillé de la pente. R11, la Veilleuse du col, est la dernière lumière et la seule visible de partout la nuit; R12, les fumées des vivants, s'ajoutent un matin après l'autre. Les ruines de décor, elles, ne se rallument jamais: le village rallumé garde ses cicatrices.

## 11. Incohérences trouvées dans les dossiers, et choix faits

| N° | Où | Constat | Choix du plan, ou proposition |
|---|---|---|---|
| 1 | `03-lieux.md` l.9; `cahier-des-charges.md` l.516 | « De l'ordre de 128 m sur 128 m »; mais le même cahier dit que ce budget « ne vaut plus par lieu » (l.514, l.852) | 160 x 224 m: lac de 80 m, quai de 44 m, six étages et leurs talus. Corriger l.516 et 03 l.9 en « 160 x 224 m (plan du 2026-12-05) » |
| 2 | `03-lieux.md` l.21 | Route en lacets: « 3 à 4 minutes à pied du quai au lac » | Route seule: 777 m, 8 min 38 s réelles, 4 h 09 de jeu. Par les escaliers: 451 m, 5 min 01 s, 2 h 24. Moins de 4 minutes demanderait un lieu de 128 m sans lacets. Réécrire: « 8 minutes par la route, 5 par les escaliers » |
| 3 | `03-lieux.md` l.22 | Escaliers « à 40 % de la durée de la route » | Mesuré: A 6 %, B 46 %, C 16 % (section 5). Réécrire « bien plus courts que la route » |
| 4 | `03-lieux.md` l.9 et l.174 (11.2) | « La Veilleuse du col se voit du quai »; « de n'importe où, on doit voir un repère » | À 18 m de large et 50 degrés, le cadre fait 18 x 13 m: le col, à 190 m et 54 m plus haut, n'y entre jamais. Repère par la lumière en scène (5 h 12, A5.1), par la carte et par la cloche; « se voit du quai » vaut pour la caméra de scène |
| 5 | `10-ressenti-lugubre.md` l.149 (section 3) | Entre 15 et 20 s, caméra centrée sur le quai, « on découvre la pente, les toits crevés » | Impossible dans un cadre (section 8): travelling V4a, V4b |
| 6 | `10-ressenti-lugubre.md` l.137 (P7) contre l.96 et la consigne du chapitre (« un seul point chaud à l'arrivée ») | Règle d'or: une ancre chaude dans le champ ou à moins de 25 m de partout | Le jour, 20 à 29 % des chemins seulement (section 10). Proposition: la règle vaut la nuit; le jour, elle se lit « le quai est à moins de 2 minutes de marche de tout chemin ouvert à l'acte 1 », et les 24 lanternes de jalon d'Émile (vitres astiquées, cuivre) servent de repère de jour sans être chaudes |
| 7 | `03-lieux.md` l.35 et l.51 | 36 lanternes, dont 12 au quai: les 24 autres ne sont posées nulle part | Proposition: lanternes de jalon, du samovar à la Veilleuse du col (cercles ambre) |
| 8 | `05-suite-principale.md` l.130 | « Descends à la placette de la Grand-Rue » | La placette est 8 m au-dessus du quai, en haut de 47 marches: « Monte à la placette » |
| 9 | `03-lieux.md` l.165 (section 10) contre `08-vie-quotidienne.md` l.162 à 164 | Acte 1: « bas de la Grand-Rue (placette, auberge, poste) »; or la poste ferme le tronçon du milieu | L'acte 1 ouvre la placette et les tronçons bas et milieu (jusqu'à la poste, x 120); le haut (dispensaire, fruitière) ouvre à l'acte 2. Écrire « bas et milieu de la Grand-Rue » |
| 10 | `03-lieux.md` l.42 et l.45 | Potager « le long du quai » (T11) et « au bout de quai » (T8) | Au bout de quai, devant le wagon, au bord du ruisseau |
| 11 | `03-lieux.md` l.109 contre `10-ressenti-lugubre.md` l.57 | Les Tilleuls sont « quittés le plus tard », mais un tiers de ruines de décor « par étage » | Aux Tilleuls, fermé plutôt qu'effondré (une ruine, une villa aux volets clos); le tiers de ruines tient à la Grand-Rue (3 sur 10) et aux Écailles (3 sur 10) |
| 12 | `10-ressenti-lugubre.md` l.89 | « Le soleil passe derrière la crête de la combe » | Le village est sur l'adret (versant sud-ouest), seul choix qui garde la pente face à la caméra; l'ombre vient de la crête d'en face, au sud, et ne tient que le fond (Terminus, Grand-Rue). Préciser « la crête d'en face » |
| 13 | `02-gameplay-exclusif.md` l.266; `03-lieux.md` l.175 | « Jamais plus de 20 veilleuses visibles ensemble » | Au plus 3 à 4 par cadre de 18 m: le plafond ne contraint rien en jeu libre; il ne vaut que pour une caméra de scène large. Le budget à tenir est celui des pixels (CV/10 5.2) |
| 14 | `03-lieux.md` l.132 (B6) contre l.168 (section 10) | Sentier du col fermé par une chaîne jusqu'à l'acte 4, alors que les Bains ouvrent aussi à l'acte 4 | La chaîne double la barrière du lacet des Bains: décor seulement, ouverte en même temps |

**Autres choix faits** (sans contradiction dans les dossiers): la vallée et la ligne arrivent par l'ouest; la halle en ligne au bout ouest du quai; le wagon au nord de la voie; la crémaillère le long du flanc ouest (une ligne droite, donc T6, E1 et L1 alignés); le kiosque au bout haut de la crémaillère; le lac retenu par une moraine, la source à son angle nord-ouest; la route des Bains au pied de la moraine; la Veilleuse sur un ressaut de 2,5 m; onze bâtiments ajoutés pour le décor et les ruines (D1 à D6, D8, G7b, E8, L8, L9).

## 12. Questions pour le client et le manager

1. **Taille du lieu: 160 x 224 m au lieu de 128 x 128.** Recommandation: oui; c'est ce qu'il faut pour six étages, un lac de 80 m et un quai de deux voitures, et cela allonge les vides qui font le lugubre.
2. **Relief en étages**: je n'ai trouvé aucune altitude du sol dans le rendu des lieux (`src/rendu/lieu/`, recherche de « altitude », « terrace », « elevation »): Aubrune et Hautefonte sont plats. Un lieu sur 55 m de pente demande un sol en terrasses, des talus et des escaliers dans le moteur. Recommandation: question à l'architecte avant le prototype C1; le prototype peut commencer sur deux étages seulement (Terminus à 0 m, Grand-Rue à +8 m), reliés par l'escalier A et la rampe.
3. **Lanternes de jalon d'Émile** (incohérences 6 et 7). Recommandation: oui, au game designer, avec la lecture « la nuit » de la règle d'or.
4. **Temps de marche** (incohérences 2, 3): à réécrire dans 03 en mètres et en secondes réelles, comme à Hautefonte.
5. **Travelling de l'arrivée** (incohérence 5): au directeur artistique et au dev de la scène.

## 13. Suite

1. Relecture du plan par le manager, puis présentation au client (C0), avec la relecture d'originalité (A31).
2. Réponse de l'architecte sur le relief en étages.
3. Après validation: données du lieu dans `donnees-src/lieux/combe-veilleuse/plan/`, d'abord la zone du prototype, depuis ce script; contrôles de pose et de caméra repris dans `pnpm lieu --verifier`; planche de l'Atelier du Terminus et de la Grand-Rue, de jour et de nuit (CA-C12).
