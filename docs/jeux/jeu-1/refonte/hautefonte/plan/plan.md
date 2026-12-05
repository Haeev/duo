# Hautefonte: le plan vu du dessus (avant toute 3D)

| Champ | Valeur |
|---|---|
| Statut | version 1, papier, à relire par le manager puis à montrer au client (jalon H0, `decisions-cahier-0.5.md` section 8). Aucune donnée de lieu n'est créée dans `donnees-src`: elles viendront du plan validé |
| Date | 2026-12-05 |
| Auteur | level-designer |
| Sources lues | `hautefonte/01`, `03-quartiers-et-lieux`, `05-suite-principale`, `08`, `10-ressenti-metropole`; `faisabilite-chapitres-2-3.md`; `decisions-cahier-0.5.md` (section 11 fait foi: A03, A23, A28, A29 adoptés); ADR 0022; plan d'Aubrune (`carte-aubrune/plan.md`, `donnees-src/lieux/aubrune/plan/`); réglages du jeu (`donnees/commun/reglages.json`, `src/rendu/reglages.ts`, `src/rendu/encre/reglages.ts`) |
| Source du plan | `dessiner_plan.py` (ce dossier): toutes les formes, les rues, le graphe à pied, le tram et les trajets de l'histoire sont des données de ce script; il dessine les deux SVG, contrôle la pose et réécrit les tableaux marqués « généré » de ce document |
| Contrôle | `python3 -I dessiner_plan.py`: 0 erreur, 0 chevauchement (rien sur l'eau, les voies ou une rue; nœuds du graphe hors des bâtiments; l'eau ne se traverse que par un pont; aucun passage à pied entre Gare et Arcades, Quais et Arcades, Quais et Hauteurs, Gare et Hauteurs; étiquettes sans chevauchement ni débordement du cadre) |
| Règle suivie | « le plan avant le volume » (CLAUDE.md): la carte 3D sera générée à partir de ce plan, jamais l'inverse |

Images: `plan-ensemble.png` (la ville entière, 2 px par mètre) et `plan-prototype.png` (la zone du prototype, 5 px par mètre, avec l'intérieur de la brasserie). SVG de même nom à côté. Fabrication:

```sh
cd docs/jeux/jeu-1/refonte/hautefonte/plan
python3 -I dessiner_plan.py
rsvg-convert plan-ensemble.svg -o plan-ensemble.png
rsvg-convert plan-prototype.svg -o plan-prototype.png
```

## En bref

- **Une grille de 512 x 512 m** (ADR 0022: 16 x 16 tuiles de 32 m), quatre quartiers jouables (environ 162 000 m², deux fois la surface d'Aubrune) et une ancienne carrière hors jeu au nord-ouest.
- **Trois coupures font la ville**: la Mirande et les voies ferrées (Gare d'un côté, Arcades de l'autre), l'escarpement de 24 m (Arcades en bas, Hauteurs en haut), et le Grand Canal qui traverse les Quais. Le tram les franchit sur des ouvrages à lui; à pied, on ne passe que par le **chemin de halage** (Gare et Quais) et les **Escaliers** (Arcades et Hauteurs), comme l'exige le dossier 03.
- **Échelle par le temps** (signal 7 de A03): place de la Gare à l'arrêt « Port » par le halage, 303 m, 3 min 22 s de marche; place des Arcades à l'arrêt « Hauteurs » par les Escaliers, 283 m, 3 min 09 s. Les deux passages dépassent les 3 minutes réelles demandées.
- **Une ville dense**: 48 % du quartier de la Gare est bâti (Aubrune: moins de 2 % de sa surface), façades continues sur 94 % des bords de rue de la Gare, 5 niveaux en moyenne pondérée (17 m de corniche), un siège de 10 niveaux et une tour de 50 m.
- **Le prototype** (224 x 160 m, 35 tuiles): quai 9 bis, hall et consigne, place de la Gare, rue de la Lampisterie, brasserie du Terminus avec son intérieur, arrêt « Gare », siège et cour du siège. La première étape (« arrivee », « kiosque », « guichet ») s'y joue entièrement.
- **Le plan contredit le dossier 03 sur un point de fond**: ses « minutes à pied » sont des minutes de jeu, alors qu'à l'horloge du jeu une minute de jeu ne fait que 3 m de marche. Section 6.

## 1. Intention

| | |
|---|---|
| Ce que le lieu enseigne | Lire une ville: des horaires, des lignes, des arrêts; savoir où l'on va avant d'y aller. Acte 1, tout ce qui sert le premier jour est à moins de 90 m de la porte du hall (kiosque, siège, brasserie, Cité, arrêt) |
| Ce qu'il met à l'épreuve | Se séparer pour de bon (un quartier chacun, séparés par une coupure qu'on ne franchit qu'en tram) et se retrouver à l'heure à un arrêt |
| Émotion visée | « La ville nous dépasse »: on ne voit jamais le haut des façades, la foule va plus vite que nous, la ville tourne sans nous; puis, à force, on la connaît par cœur |
| Difficulté d'orientation | 1 sur 5 dans la Gare (une place, un hall, une rue droite), 2 sur 5 aux Quais et aux Arcades (deux rives, une place à quatre faces), 2 sur 5 aux Hauteurs (rues en pente, parc) |

## 2. Échelle, repère, métriques

- 1 case = 1 m; x vers l'est, y vers le sud, origine au coin nord-ouest (repère d'Aubrune et du jeu).
- **Marche 1,5 m/s, course 3,2 m/s** (`donnees/commun/reglages.json`, `movement`). **Horloge: 125 s réelles par heure de jeu** (`clock.secondsPerHour`), soit **une minute de jeu = 2,1 s réelles = 3,1 m de marche**, et une heure de jeu = 188 m de marche.
- **Caméra** (ce que le plan doit servir): orthographique, au sud-ouest par défaut (`defaultYawDeg: 45`), plongée de 50 degrés au zoom de jeu et 18 m de large (`src/rendu/encre/reglages.ts`, `INK_SETTINGS.camera`). Le réglage de base (`src/rendu/reglages.ts`) dit 28 à 35 degrés et 14 m: c'est l'écart que la rue témoin doit trancher (section 11 des décisions). Les contrôles de ce plan prennent 50 degrés; à 35 degrés, tout ce qui est caché le serait davantage (hauteur cachée multipliée par 1,7).
- **Règle de caméra qui en découle**: un volume de hauteur H cache ce qui est à moins de H / 1,7 m derrière lui, en diagonale vers le nord-est. Une façade tournée vers le nord ou l'est tourne le dos à la caméra par défaut. D'où trois règles de composition, appliquées partout:
  1. Portes et vitrines qui comptent sur les faces **sud et ouest** des bâtiments (vues), ou sur une place.
  2. **Rue de 12 m: 5 niveaux au plus côté sud** (19 m toit compris): au-delà, le trottoir et les portes du côté nord sont cachés. Les 6 niveaux et plus vont sur les places, le boulevard et les rives.
  3. Rien de haut au sud-ouest d'un lieu de scène: c'est pourquoi le siège (36 m) est au nord-ouest du quai 9 bis et non au sud.

## 3. La ville, comme un habitant la raconterait

La Mirande descend de la colline par l'ouest, longe le pied de la ville et tourne vers le sud. On a d'abord bâti sur la pente, hors des crues: c'est la vieille ville aux arcades, adossée à un escarpement de pierre blonde, la pierre même de la carrière qu'on voit encore au nord-ouest, et dont le fond est devenu le parc de la Colline. Puis on a creusé le Grand Canal: il prend l'eau de la Mirande au sud, juste en aval du coude, et file vers l'est où l'écluse Sainte-Barbe le fait descendre vers la plaine; les péniches arrivent par là, et le quartier des Quais s'est fait de brique sur ses deux rives. Enfin la Compagnie a posé sa ligne au pied de la vieille ville, entre la rivière et les Quais: une grande gare de passage, onze voies et une voie 9 bis, un dépôt de locomotives coincé entre les voies et la rivière, et, contre la gare, son siège, au bout ouest, pour regarder ses trains partir vers l'est. La ligne vient d'Aubrune par l'est et repart vers l'ouest. La gare a coupé la ville en deux; la Compagnie a donc lancé son tramway, la Ceinture, qui fait le tour sur des ouvrages à elle (le pont de la Mirande, le pont du Port, le tunnel de la Colline), puis la Rapide, qui va tout droit de la Gare aux Arcades par le pont de la Mirande.

Chaque coupure a sa raison et chaque passage aussi: le halage existe parce que les chevaux tiraient les péniches jusqu'à la gare d'eau, et la passerelle du halage enjambe la Mirande là où le canal la quitte; les Escaliers existent parce que la vieille ville montait au moulin à vent de la colline avant qu'on y plante la tour hertzienne.

## 4. Les éléments posés et leur raison d'être

Coordonnées en mètres (x, y), coin nord-ouest ou centre. Les numéros renvoient aux pastilles du plan d'ensemble.

### 4.1 La Gare (sud-ouest, x 0 à 249, y 316 à 512, et l'enclave du dépôt au nord des voies)

| Élément | Où | Pourquoi |
|---|---|---|
| Faisceau de la Gare Centrale: voies 1 à 9 (passantes), 10 et 11 (impasses de banlieue côté est), 9 bis (impasse côté ouest) | y 256 à 316 | Une gare de passage sur la ligne d'Aubrune: les voies 3 à 6 continuent vers l'est (Aubrune) et vers l'ouest (tranchée vers la plaine), les autres sont des voies de gare. Douze voies, douze horloges: la douzième est celle de la 9 bis. Les voies 10 et 11 s'arrêtent au droit du hall: à l'ouest de la consigne, la voie la plus au sud est la 9, et la 9 bis la double; la rame de banlieue de 5 h 20 (10, section 2) s'arrête donc sur la voie 9, à 4 m du quai 9 bis |
| Voie 9 bis et son quai (1) | quai 47 x 5 m, x 49 à 96, y 309 à 314; heurtoir en x 48,5 | « Le dernier quai, tout au bout, derrière la consigne » (03 l.28): l'impasse finit contre la cour du siège. 47 m et non 110 m: recommandation du directeur artistique (10, section 2), 28 s de marche de la porte de l'autorail à la consigne, assez pour voir passer la rame de banlieue. Une grille sépare le quai de la rue de la Compagnie: on n'y entre que par la gare, « personne n'y passe » |
| Hôtel de la Compagnie, le siège (5, 6) | x 8 à 45, y 281 à 320; 10 niveaux, 36 m | « Contre la gare, pour voir ses trains partir » (03 l.32): il est dans la fourche entre les voies passantes qui tournent vers l'ouest et l'impasse 9 bis; sa façade est (37 m, côté cour) regarde toute la longueur de la gare. Porte principale au sud, sur la rue de la Compagnie (vue par la caméra), guichet des badges au rez-de-chaussée, archives au sous-sol (intérieurs) |
| Cour du siège, escalier de secours, potence du 512 | cour x 45 à 48,5 le long de la façade est; fenêtre du 512 en (44,5; 304), au 5e étage, au droit du heurtoir | La cour est la bande entre la façade est et l'heurtoir: on y compte ses pas le long des 37 m de façade (étape `fenetre-en-trop`, cinq fenêtres pour quatre portes). Le bureau 512 est le bout sud du couloir, au-dessus de l'impasse: l'escalier de secours en fonte descend de sa fenêtre dans la cour et s'ouvre sur la tête du quai; la potence de 5,5 m fixée sous la fenêtre porte la poulie, la corde tombe à côté du marchepied de l'autorail, arrêté contre l'heurtoir |
| Hall de la Gare Centrale, consigne (2, 11) | x 96 à 156, y 316 à 344; verrière de 22 m | Le bâtiment des voyageurs est au sud des voies, du côté de la ville; sa porte donne au sud sur la place (vue de face par la caméra). La consigne est à son bout ouest, contre la tête du quai 9 bis; les objets trouvés au bout est. Le hall est un dehors couvert (03 ne le range pas parmi les intérieurs): la verrière n'est pas dessinée par la caméra, elle se lit par l'ombre de ses nervures (10, ruse 3). Une porte latérale ouest donne sur la rue de la Compagnie, le chemin des employés du siège |
| Tour de l'Horloge | x 156 à 166, y 326 à 344; 50 m | Accolée au bout est du hall, à l'angle nord-est de la place: elle « domine la place » (03 l.42) sans rien cacher de la place, puisque la caméra la voit de dos (le nord-est est derrière). Repère par le carillon, l'ombre et la carte (10, ruse 7), pas par l'image |
| Place de la Gare | x 96 à 146, y 344 à 384; 50 x 40 m (03 l.42) | Devant la porte du hall, centrée sur elle: tout le monde sort là. Borne-fontaine au centre, kiosque (3) au sud-est de la porte, boîte jaune du matin (4) à l'angle nord-ouest, sur le chemin du siège |
| Brasserie du Terminus (7) | x 146 à 176, y 354 à 384; 5 niveaux | « En face » de la gare (03 l.35): sur la face est de la place, sa porte et sa terrasse regardent l'ouest, donc la caméra et le hall. Sur la face sud, elle aurait tourné le dos à la caméra et caché sa propre terrasse |
| Rue de la Compagnie | y 320 à 332 puis le long de la place (x 84 à 96); 12 m | Relie le siège à la place et longe la grille du quai 9 bis: c'est la rue des employés du siège |
| Rue de la Lampisterie (la rue commerçante) | x 114 à 128, de la place vers le sud; 14 m | Part du milieu de la face sud de la place, droit vers la Cité des cheminots: les cheminots vont à pied à la gare, les commerces de rez-de-chaussée vivent de leur passage (lampisterie, café, tabac, mercerie). Sa largeur laisse voir les deux trottoirs sous la caméra |
| Cité des cheminots, dortoir, logement de fonction (8) | x 128 à 168, y 432 à 468; 6 niveaux; porte ouest au 14 | « À 90 m de la gare, pour entendre son train » (03 l.36): 86 m de la place, 195 m de la porte de l'autorail (03 l.145 disait environ 200 m). Porte sur la face ouest (vue). Le balcon du cinquième est à l'angle nord-ouest, dans l'axe de la rue de la Lampisterie: la rue ouvre la vue jusqu'à la place, le hall et la tour; les voies elles-mêmes ne se voient que par-dessus le hall, en scène (10, point 14) |
| Boulevard de la Mirande | x 188 à 208; 20 m, arbres d'alignement | La grande voie de la ville basse, parallèle à la rivière, qui porte les deux lignes de tram vers le nord (pont de la Mirande) et vers le sud (pont des Tramways) |
| Arrêt « Gare » (10) et dépôt des trams | quai en (205; 349), côté est du boulevard; dépôt x 212 à 246, y 318 à 348 | Le tram finit là où l'on sort du train, au bout de la rue de l'Horloge qui part de l'angle nord-est de la place. Le quai est côté est: côté ouest, la corniche de la brasserie le cachait de la caméra (contrôle section 9). Le dépôt est contre l'arrêt, entre le boulevard et la rivière |
| Dépôt des locomotives, rotonde (9) | x 120 à 220, y 216 à 248, au nord des voies | La seule place plate entre les voies et la Mirande. On y va par le passage sous les voies, qui part du hall (c'est aussi le souterrain d'accès aux quais): 160 m de la place |
| Rue du Terminus, rue des Lampistes, rue des Aiguilleurs, rue du Buffet, rue de l'Horloge | voir le plan | Trame de rues de 10 à 12 m qui découpe la ville basse en îlots de 30 à 60 m, comme un faubourg de gare; la rue du Terminus mène à la passerelle du halage |
| Quai de la Mirande | x 238 à 248, le long de la rive ouest | Le bord de l'eau, d'où part la passerelle du halage |

### 4.2 Les Quais (sud-est, x 275 à 480, y 316 à 512)

| Élément | Où | Pourquoi |
|---|---|---|
| Grand Canal | axe y 440, 18 m de large, de la Mirande (x 262) vers l'est | Il prend l'eau de la Mirande à l'ouest (03 l.54: on l'a creusé pour amener l'eau de la rivière); l'écluse est à l'est, là où les péniches entrent depuis la plaine |
| Écluse Sainte-Barbe, maison de l'éclusier, cabane des pêcheurs (16) | sas x 452 à 472 | Au bout du quartier, côté plaine; les coins de pêche sont sur les murs du sas |
| Quai aux Ormes (23) et quai des Tanneurs | rive nord y 412 à 424 (12 m), rive sud y 453 à 463 (10 m) | Les deux rives du canal, avec les péniches amarrées côté nord (l'ombre des ormes) |
| Pont tournant | x 345 à 355 | Au milieu du canal (03 l.65): la Ceinture le franchit, il s'ouvre de 21 h 20 à 21 h 30 pour la péniche de nuit (03 l.123). La friterie (15) est à sa tête nord |
| Arrêt « Port » (12) | (368; 418), sur le quai aux Ormes, au pied de la rue du Port | Le tram longe le canal puis monte la rue du Port vers le pont du Port et les Arcades (03 l.52) |
| Bains du Port (14), école communale | x 278 à 304 et 306 à 328, y 380 à 412 | Au bord de la Mirande, à la prise d'eau du canal (eau la plus claire, 03 l.54 et l.65); l'école est à côté, « où les enfants déjeunent » (03 l.62). Portes au sud sur le quai (vues) |
| Commissariat (13) | x 374 à 392, porte ouest sur la rue du Port | Près de l'arrêt et de l'eau (03 l.53); sa porte regarde l'ouest (vue) |
| Imprimerie de la Gazette, garage des triporteurs (18) | x 322 à 362, y 326 à 355 | Au nord, loin de l'humidité, près de la rue du Port pour les livraisons de papier (03 l.65); les triporteurs partent de là vers le halage |
| Passementerie (19) | x 392 à 410, porte sud sur la rue de l'Imprimerie | Loyer bas, métiers à rubans, près du tram qui monte au Bazar (03 l.59) |
| Esplanade des péniches (20) | x 392 à 452, y 365 à 412 | Le terre-plein laissé par l'élargissement du canal, la place des fêtes du quartier (Bal des quais) |
| Halle au poisson (17) | x 296 à 336, rive sud | « On vend le poisson où on le sort » (03 l.57): sur le quai |
| Circuit des Tanneurs (21) | boucle de 274 m autour de l'ancienne tannerie, rive sud | Une ruelle en boucle (03 l.61 dit 300 m); les tanneurs étaient au bord de l'eau, en aval des Bains |
| Rue du Port, rue de l'Imprimerie, rue des Marchandises | voir le plan | La rue du Port monte de l'arrêt vers les voies (logements, 03 l.62); la rue des Marchandises longe l'ancienne cour des marchandises au pied du talus |

### 4.3 Les Arcades (centre, x 290 à 490, y 140 à 254)

| Élément | Où | Pourquoi |
|---|---|---|
| Place des Arcades, fontaine (25) | x 330 à 380, y 172 à 212 (50 x 40 m) | Le salon de la ville (03 l.78), au milieu de la vieille ville |
| Arrêt « Arcades », quais 1 et 2 (24) | (325; 200), rue des Tramways, le long de la face ouest de la place | Les deux lignes s'y croisent; l'arrêt est sur la place même (03 l.90: 20 m) |
| Bazar Pivoine (27) | angle nord-ouest de la place, x 330 à 348; vitrine au sud sur la place, flanc sur la rue des Merciers | 03 le met à la fois « rue des Merciers » (l.80) et « au nord de la place » (l.88): un immeuble d'angle concilie les deux. Sa vitrine regarde le sud: au soleil et face à la caméra |
| Grands Magasins Galtier (28) | face sud de la place, x 330 à 380; 5 niveaux | Face au Bazar par-dessus la fontaine (03 l.88). Sa vitrine regarde le nord: à l'ombre, et dos à la caméra par défaut (voir incohérence 3) |
| Halles (26) | x 292 à 320, à l'ouest de la rue des Tramways | À côté de la place, de l'autre côté des rails du tram (03 l.79) |
| Belair Promotion (29) | premier étage de l'immeuble d'angle nord-est de la place (6 niveaux) | « L'étage le plus cher, sur la place, pour être vu » (03 l.82) |
| Cabaret Le Moineau Gris (31), passage des Lampions | x 292 à 306, au fond d'un passage couvert depuis la rue des Merciers | « Dans un passage couvert, on y rentre sans être vu » (03 l.84) |
| Square du Chardon, la Gantière (32) | x 432 à 490, y 150 à 185 | Au bout de la rue Basse, au calme (03 l.85) |
| Cour des Anciens Abattoirs, Puces (30) | x 432 à 490, y 189 à 244 | Au bord de la ville, contre le talus des voies, comme les abattoirs l'étaient (arrivée du bétail par le rail) |
| Montée des Escaliers, les Escaliers (33) | de l'angle nord-est de la place, x 366 à 374, puis 151 m de marches en lacets sur l'escarpement | La vieille ville est à flanc de colline (03 l.86); 140 marches font 24 m de haut, d'où l'escarpement de 24 m |
| Rue Neuve | y 244 à 254, au pied du talus des voies | La rue percée quand la gare est arrivée: le tram du pont du Port et celui du pont de la Mirande y entrent |
| Rue Basse | y 140 à 146, au pied de l'escarpement | Relie le haut de la rue des Merciers, le pied des Escaliers et le square |

### 4.4 Les Hauteurs (nord, x 140 à 490, y 0 à 150)

| Élément | Où | Pourquoi |
|---|---|---|
| Escarpement | y 122 à 140 | La falaise de pierre blonde de l'ancienne carrière, 24 m: la limite naturelle avec les Arcades |
| Avenue du Parc, arrêt « Hauteurs » (34) | y 106 à 116; arrêt en (322; 111) | La terrasse au haut de l'escarpement, au pied du parc (03 l.98); le tram y sort du tunnel de la Colline |
| Parc de la Colline (36), jardin des simples, gloriette | x 300 à 480, y 14 à 106 | Sur la pente, au fond de l'ancienne carrière (03 l.100) |
| Tour hertzienne, studios de la radio (35) | sommet, x 424 à 450, y 18 à 36 | « Une antenne doit être haute » (03 l.99): 60 m au-dessus de l'arrêt, 187 m de chemin en lacets |
| Pigeonnier (37) | (395; 63) | Dans le parc, à mi-pente (03 l.101) |
| Belvédère (38) | (292; 34), éperon ouest du sommet | Le point de vue sur la ville: tourné vers le sud-ouest, il voit la Gare par-dessus la Mirande |
| Herboristerie (40), maison de Valcourt (41) | sur l'avenue, au bord du parc; portes au sud | L'herboristerie est au bord du jardin des simples (03 l.104); Valcourt à « quelques pas de l'arrêt » (03 l.100), 13 m |
| Rue des Glycines (39, 42, 43) | y 107 à 115, de x 150 à 290 | À l'ouest du parc (03 l.108). Côté nord, les pavillons de Corbière (n° 3), d'Édouard Lamy et d'Édith Sauvage, une maison entre les deux derniers (« à deux maisons »), portes au sud (vues). Côté sud, la villa de Saint-Vallier et son jardin qui descend la pente vers la rivière: c'est de là qu'on voit la Gare (03 l.108), et le jardin où elle dort de 10 h à 12 h est vu par la caméra. Boîte jaune du soir au coin de l'avenue |

### 4.5 Le tram et ses ouvrages

| Élément | Pourquoi |
|---|---|
| Ceinture (A), sens unique Gare, Port, Arcades, Hauteurs, Gare | Le tour de la ville, sur l'ordre et l'horaire du dossier 03 (section 3). Sur le plan, ce tour se fait dans le sens **inverse** des aiguilles d'une montre (incohérence 1) |
| Rapide (B), Gare et Arcades | Le direct par le pont de la Mirande, 233 m |
| Pont de la Mirande | Viaduc en biais qui enjambe les voies et le coude de la rivière: un seul ouvrage pour la Rapide et la Ceinture qui redescend des Hauteurs |
| Pont des Tramways, pont du Port | La Ceinture franchit la Mirande au sud (rue des Lampistes) puis les voies au nord du Port |
| Tunnel de la Colline, rampe de l'Ouest | Le tram ne monte pas 24 m d'un coup: il tourne dans la colline en tunnel (Arcades vers Hauteurs) et redescend par une rampe taillée entre l'escarpement et la rivière (Hauteurs vers Gare) |
| Pas de piéton sur ces ouvrages | Ils appartiennent à la Compagnie, qui exploite aussi le tram (c'est elle qui délivre le badge de libre circulation, 05 étape 10): pas de trottoir, grille à chaque tête, « règlement 14 bis ». C'est ce qui rend vraie la règle « pas de passage à pied » (03 l.143) dans une ville où un pont aurait d'ordinaire ses trottoirs |
| Chemin de halage et passerelle du halage | Seul passage à pied entre la Gare et les Quais: rue du Terminus, quai de la Mirande, passerelle de 28 m sur la Mirande à la prise d'eau, quai aux Ormes |

## 5. Le prototype jouable à deux (`plan-prototype.png`)

Zone: x 0 à 224, y 288 à 448 (7 x 5 tuiles). Contenu demandé: gare et quai d'arrivée, parvis, une rue commerçante, un commerce avec son intérieur, l'endroit de la première étape d'histoire.

| Élément | Mesures | Pourquoi dans le prototype |
|---|---|---|
| Quai 9 bis, autorail, voie 9 et sa rame de 5 h 20 | quai 47 x 5 m; autorail 24 m; rame 80 m | L'arrivée, les trente premières secondes (10, section 2); étape `arrivee` |
| Hall et consigne | 60 x 28 m, verrière 22 m | Premier geste: porter la valise à la consigne (coffre commun) |
| Place de la Gare (le parvis), kiosque, boîte jaune, borne-fontaine | 50 x 40 m | Étape `kiosque`; la foule de la pointe (A03 signal 1) |
| Siège, cour, escalier de secours | 10 niveaux, 36 m; cour de 3,5 x 39 m | Étape `guichet` (guichet des badges), puis `escalier` en intérieur |
| Rue de la Lampisterie | 14 m, façades de 5 niveaux (17 m) | La rue commerçante: rez-de-chaussée de 4,2 m (commerces), étages de 3,2 m |
| Brasserie du Terminus et son intérieur | bâtiment 30 x 30 m, 5 niveaux; intérieur 24 x 14 m | Le commerce: Midi pile (H8, premier visa). Salle de 8 tables (32 couverts) avec 2 m de passage entre les rangs, comptoir, passe-plat de 2 m dans la cloison, cuisine (fourneaux, plan de travail, évier), réserve, porte de service; porte de salle sur la place, au droit de la terrasse |
| Arrêt « Gare » | quai de 16 m côté est du boulevard | La correspondance; le premier tram de 6 h part quand les joueurs débouchent (10, section 2) |

**Hauteurs de façade** (inscrites sur le plan): rues et place 5 niveaux (17 m de corniche, 19 m toit compris), siège 10 niveaux (36 m), Cité 6 niveaux, hall 22 m, tour 50 m. Aucune rue de la Gare sans façade de 4 niveaux au moins (A03 signal 3).

**Flux de foule à la pointe** (flèches brunes, épaisseur selon la densité): des voies 10 et 11 au hall puis à la place (le plus fort), de la place à l'arrêt « Gare » par la rue de l'Horloge, la rue de la Lampisterie dans les deux sens (cheminots, clients des commerces), le boulevard vers l'arrêt, un filet d'employés du hall au siège par la rue de la Compagnie. Chaque flux va d'un lieu à un autre lieu (10, piège 2). Le quai 9 bis n'a pas de flux: « personne n'y passe ».

**Points de vue de l'arrivée** (cadres bleus: l'empreinte au sol de la vue, 18 m de large et 13 m de profondeur, depuis le sud-ouest): V1 descente de l'autorail (caméra de scène serrée, 14 m), V2 le quai et la rame de la voie 9, V3 le hall et la consigne, V4 la sortie sur la place (la scène s'ouvre à 28 m, ce qui demande la brique `width` de l'action `camera`, 10 point 9), V5 le kiosque, la terrasse et le premier tram.

**Ce qui est caché de la caméra par défaut**: voir le tableau de la section 9. Deux endroits du prototype le sont, par construction: le marchepied de l'autorail (le siège est au sud-ouest des 4,5 premiers mètres du quai) et la cour du siège (derrière sa propre façade). Les deux scènes qui s'y jouent (`arrivee`, `nuit-9bis`) ont leur caméra de scène; en jeu libre, la coupe pochée (10, ruse 2) ou le fondu s'en chargent. Le reste du quai, la porte du siège, le hall, la place, la brasserie, l'arrêt et la Cité sont vus.

## 6. Distances et temps de marche, confrontés à l'horloge

**Le constat.** Le dossier 03 annonce des distances « à 90 m par minute » (l.3) et range les trajets à pied dans des tableaux en minutes de jeu (l.127 à l.136). Or une minute de jeu dure 2,1 s réelles: on y fait 3,1 m. Tout trajet à pied coûte donc **trente fois plus de temps de jeu** que ne le disent les tableaux. Ce n'est pas propre à Hautefonte: traverser Aubrune (384 m) prend déjà 2 h de jeu. Le plan ne peut pas réconcilier les deux: une distance tenable en minutes de jeu (16 m pour 5 minutes) n'est pas une ville.

<!-- genere:distances:debut -->
| Quartier | Trajet | Dossier 03 | Plan | Marche (réel) | Horloge du jeu |
|---|---|---|---|---|---|
| Gare | porte de l'autorail à la consigne (bout du quai 9 bis) | 110 m | 42 m | 28 s | 13 min |
| Gare | porte du hall au kiosque | 30 m | 35 m | 24 s | 11 min |
| Gare | hall au siège | 40 m | 84 m | 56 s | 27 min |
| Gare | place à la brasserie | 30 m | 25 m | 17 s | 8 min |
| Gare | place à la Cité | 90 m | 86 m | 57 s | 28 min |
| Gare | place au dépôt des locomotives | 120 m | 160 m | 1 min 47 s | 52 min |
| Gare | porte du hall à l'arrêt « Gare » | 60 m | 83 m | 56 s | 27 min |
| Gare | quai 9 bis à la Cité | 200 m | 195 m | 2 min 10 s | 1 h 02 |
| Quais | arrêt au commissariat | 35 m | 28 m | 19 s | 9 min |
| Quais | arrêt aux Bains | 50 m | 77 m | 51 s | 25 min |
| Quais | arrêt à la friterie | 40 m | 16 m | 11 s | 5 min |
| Quais | arrêt à l'imprimerie | 60 m | 84 m | 56 s | 27 min |
| Quais | arrêt à la passementerie | 55 m | 91 m | 1 min 01 s | 29 min |
| Quais | arrêt à l'écluse | 100 m | 94 m | 1 min 03 s | 30 min |
| Quais | arrêt à l'esplanade | 70 m | 72 m | 48 s | 23 min |
| Quais | arrêt au circuit des Tanneurs | 120 m | 67 m | 45 s | 22 min |
| Arcades | arrêt à la place | 20 m | 31 m | 21 s | 10 min |
| Arcades | arrêt aux Halles | 30 m | 7 m | 5 s | 2 min |
| Arcades | arrêt au Bazar | 40 m | 37 m | 25 s | 12 min |
| Arcades | arrêt à Galtier | 35 m | 38 m | 25 s | 12 min |
| Arcades | arrêt à Belair | 45 m | 58 m | 39 s | 19 min |
| Arcades | arrêt aux Puces | 90 m | 125 m | 1 min 23 s | 40 min |
| Arcades | arrêt au cabaret | 80 m | 59 m | 39 s | 19 min |
| Arcades | arrêt au square | 70 m | 141 m | 1 min 34 s | 45 min |
| Arcades | arrêt au pied des Escaliers | 60 m | 85 m | 57 s | 27 min |
| Hauteurs | arrêt à la tour | 150 m | 187 m | 2 min 05 s | 1 h 00 |
| Hauteurs | arrêt au parc | 40 m | 13 m | 9 s | 4 min |
| Hauteurs | arrêt au pigeonnier | 90 m | 90 m | 1 min 00 s | 29 min |
| Hauteurs | arrêt à l'herboristerie | 60 m | 42 m | 28 s | 14 min |
| Hauteurs | arrêt au belvédère | 130 m | 120 m | 1 min 20 s | 38 min |
| Hauteurs | arrêt à la rue des Glycines (Saint-Vallier) | 100 m | 82 m | 55 s | 26 min |
| Hauteurs | arrêt à la maison d'Édith | 120 m | 103 m | 1 min 09 s | 33 min |
| Hauteurs | arrêt à la maison de Valcourt | 70 m | 13 m | 9 s | 4 min |
<!-- genere:distances:fin -->

Les deux passages entre quartiers (A03 signal 7: plus de 3 minutes réelles à pied):

<!-- genere:passages:debut -->
| Passage | Dossier 03 | Plan | Marche (réel) | Horloge du jeu | Course (réel) |
|---|---|---|---|---|---|
| halage: place de la Gare à l'arrêt « Port » | 400 m, « 4 à 5 min » | 303 m | 3 min 22 s | 1 h 37 | 1 min 35 s |
| Escaliers: place des Arcades à l'arrêt « Hauteurs » | 150 m de marches, « 2 min 30 à 3 min 30 » | 283 m | 3 min 09 s | 1 h 31 | 1 min 29 s |
<!-- genere:passages:fin -->

Le tram, à l'horaire du dossier 03 (10 minutes de jeu par tronçon de la Ceinture, 8 pour la Rapide):

<!-- genere:trams:debut -->
| Ligne | Tronçon | Longueur | Horaire (min de jeu) | Durée réelle | Vitesse pour tenir l'horaire | Durée à 7 m/s |
|---|---|---|---|---|---|---|
| A | Gare vers Port | 344 m | 10 | 21 s | 16,5 m/s (60 km/h) | 49 s |
| A | Port vers Arcades | 253 m | 10 | 21 s | 12,1 m/s (44 km/h) | 36 s |
| A | Arcades vers Hauteurs | 215 m | 10 | 21 s | 10,4 m/s (37 km/h) | 31 s |
| A | Hauteurs vers Gare | 301 m | 10 | 21 s | 14,5 m/s (52 km/h) | 43 s |
| B | Gare vers Arcades | 225 m | 8 | 17 s | 13,5 m/s (49 km/h) | 32 s |
<!-- genere:trams:fin -->

**Ce qu'il en découle** (pour le game designer, via le manager):

1. **Le tram est toujours plus rapide que la marche** entre deux quartiers: 21 s réelles par tronçon contre 3 min 22 s pour le halage. « On prend le halage quand on est pressé » (03 l.140) est faux; le halage devient la promenade, et le chemin de la tournée.
2. **Les horaires à la minute près sont à recaler sur les distances.** Exemples mesurés: Corbière poste à la boîte jaune « vers 6 h 55 » et entre au siège « pour 7 h » (03 l.31, 09 l.72): 79 m, soit 25 minutes de jeu. La nuit de la voie: « à 4 h 50, les deux descendent à pied » pour 5 h 12 (05 l.319): de la Cité au marchepied, 195 m, soit 1 h 02 de jeu; il faut partir vers 4 h 05. La tournée (03 l.69): de l'imprimerie à la boîte jaune, 413 m, 2 h 12 de jeu à pied; le créneau de 6 h à 8 h ne tient qu'avec un triporteur à 3 fois la marche (la Tournée est hors V1, A24).
3. **Le tram visible roule trop vite** pour l'horaire: tenir 10 minutes de jeu sur 215 à 348 m demande 37 à 60 km/h dans la rue (10, piège 6). À 7 m/s, un tronçon dure 31 à 50 s réelles. Recommandation: garder l'horaire (l'énigme des alibis en dépend) et jouer le trajet en scène de voyage, avec la règle A29 (sauter raccourcit la scène, l'heure d'arrivée ne change pas); le tram ne se voit à vitesse de rue qu'à l'approche des arrêts.
4. **Les distances internes des quartiers tiennent** à 50 % près de celles du dossier 03 pour l'essentiel; les écarts notables sont des choix: le hall au siège (84 m au lieu de 40, parce que le quai 9 bis est entre les deux), le dépôt des locomotives (160 m au lieu de 120, de l'autre côté des voies), le square et les Puces (au bout de la vieille ville).

## 7. Les trajets de la suite principale

Trajets à pied tracés sur le plan d'ensemble (une couleur par acte), entre les lieux de chaque étape, au plus court sur le graphe des rues; quand on change de quartier, on marche jusqu'à l'arrêt, puis le tram (au moins de tronçons, Ceinture et Rapide combinées).

<!-- genere:actes:debut -->
| Acte | À pied | Marche (réel) | Horloge du jeu | Tronçons de tram |
|---|---|---|---|---|
| Acte 1, « Badge provisoire » | 1664 m | 18 min 30 s | 8 h 53 | 7 (A ga-qu, A qu-ar, B ar-ga, A ga-qu, A qu-ar, A ar-ha, A ha-ga) |
| Acte 2, « Le registre volé » | 1331 m | 14 min 48 s | 7 h 06 | 4 (A ga-qu, A ga-qu, A qu-ar, B ar-ga) |
| Acte 3, « Les bonnes raisons » | 1746 m | 19 min 24 s | 9 h 19 | 1 (A ga-qu) |
| Acte 4, « Le comptable » | 1262 m | 14 min 02 s | 6 h 44 | 4 (A ga-qu, A qu-ar, A ar-ha, A ha-ga) |
| Acte 5, « Le conseil » | 541 m | 6 min 01 s | 2 h 53 | 0 (aucun) |
<!-- genere:actes:fin -->

- La Gare est le cœur de l'histoire: le siège, la Cité, la brasserie, le kiosque et le quai 9 bis sont à moins de 200 m les uns des autres. Les actes 3 à 5 se jouent presque sans tram.
- L'acte 1 est le tour de la ville (les quatre visas): il prend toutes les lignes, c'est voulu.
- La marche pèse 15 % du temps réel des actes 1 à 3 (18 à 19 minutes pour 121 à 126 minutes d'histoire), ce qui laisse la place aux scènes et aux mécaniques; mais elle consomme 7 à 9 heures de jeu par acte: l'histoire s'étale sur plusieurs journées, ce que le dossier prévoit (28 à 32 journées, 05 l.3).

## 8. Ce qui fait la métropole dans le plan

**Densité bâtie** (îlots; les repères sont posés dans les îlots):

<!-- genere:densite:debut -->
| Quartier | Surface | Bâti (îlots) | Part bâtie | Rues et places | Niveaux | Niveau moyen pondéré |
|---|---|---|---|---|---|---|
| La Gare | 48804 m² | 23644 m² | 48 % | 17308 m² | 4 à 5 | 5,0 |
| Les Quais | 40180 m² | 17081 m² | 43 % | 11864 m² | 3 à 4 | 3,6 |
| Les Arcades | 22800 m² | 12114 m² | 53 % | 7688 m² | 2 à 6 | 4,0 |
| Les Hauteurs | 46294 m² | 3156 m² | 7 % | 2764 m² | 2 à 3 | 2,3 |
| Aubrune (tout le lieu) | 79872 m² (384 x 208) | 1470 m² (27 bâtiments) | 1,8 % | | 1 à 3 | |
<!-- genere:densite:fin -->

**Continuité des façades** (part des bords de rue, places exclues, bordés de bâti; les trous sont les débouchés de rues, la cour du dépôt, le square):

<!-- genere:continuite:debut -->
| Quartier | Bords de rue bordés de façades |
|---|---|
| La Gare | 94 % |
| Les Quais | 75 % |
| Les Arcades | 64 % |
<!-- genere:continuite:fin -->

**Hiérarchie des voies**: un boulevard de 20 m, des rues de 10 à 14 m (celles du tram et des commerces), des rues secondaires de 8 à 12 m, des ruelles et passages de 4 à 6 m, des quais, un escalier public, deux places de 50 x 40 m et une esplanade. Aubrune n'a qu'une route, une rue, des chemins et une place.

<!-- genere:hierarchie:debut -->
| Classe | Largeur | Longueur | Rues |
|---|---|---|---|
| boulevard | 20 m | 196 m | boulevard de la Mirande |
| rue | 14 m | 128 m | rue de la Lampisterie |
| rue | 12 m | 441 m | rue de la Compagnie, rue du Terminus, rue du Port |
| rue | 10 m | 454 m | rue Neuve, rue des Tramways, avenue du Parc |
| quai | 12 m | 200 m | quai aux Ormes |
| quai | 10 m | 358 m | quai de la Mirande, quai des Tanneurs |
| secondaire | 12 m | 60 m | rue du Buffet |
| secondaire | 10 m | 796 m | rue de l'Horloge, rue des Lampistes, rue des Aiguilleurs, rue de l'Imprimerie, rue des Merciers, rue des Abattoirs |
| secondaire | 8 m | 406 m | rue des Marchandises, montée des Escaliers, rue de la Fontaine, rue des Glycines |
| ruelle | 6 m | 382 m | circuit des Tanneurs, rue Basse |
| passage | 5 m | 66 m | passage sous les voies |
| passage | 4 m | 14 m | passage des Lampions |
| escalier | 4 m | 151 m | les Escaliers (140 marches) |
| pont | 10 m | 29 m | pont tournant |
| pont | 4 m | 28 m | passerelle du halage |
<!-- genere:hierarchie:fin -->

**Échelle par rapport à Aubrune.** Aubrune: 384 x 208 m (79 872 m², 12 x 6,5 tuiles), 27 bâtiments de 1 à 3 niveaux, 1 470 m² bâtis. Hautefonte: 512 x 512 m (16 x 16 tuiles), environ 162 000 m² de quartiers, 56 000 m² d'îlots bâtis de 2 à 10 niveaux, 40 000 m² de rues et de places. Un seul îlot de la Gare (82 x 37 m, 3 000 m² au sol, 5 niveaux) a deux fois l'emprise bâtie de tout Aubrune.

**Les huit signaux de A03, tels que le plan les sert:**

| Signal | Ce que le plan prévoit |
|---|---|
| 1. Foule | Deux places de 50 x 40 m où la foule se voit (Gare, Arcades), des flux tracés d'un lieu à l'autre (prototype); le nombre de passants reste au budget de l'architecte |
| 2. Mouvement permanent | Quatre arrêts sur des rues bordées, le pont tournant, les péniches du quai aux Ormes, la rame de banlieue sur la voie 9 |
| 3. Verticalité | 5 niveaux au moins dans les rues de la Gare et des Arcades (sauf Halles et Puces, bas par fonction), siège de 10 niveaux, tour de 50 m, escarpement de 24 m |
| 4. Bruit de ville | Hors plan (son), mais le plan donne ses sources: haut-parleur du hall, carillon de la tour, tram dans les courbes du boulevard et de la rue Neuve, accordéon de la place des Arcades, sifflet de l'écluse |
| 5. Nuit éclairée | Façades continues pour les fenêtres allumées par texture; enseignes en rez-de-chaussée sur toutes les rues commerçantes |
| 6. Anonymat | Hors plan (écriture) |
| 7. Échelle par le temps | Halage 3 min 22 s, Escaliers 3 min 09 s à pied (section 6) |
| 8. Vue d'arrivée | Belvédère tourné vers la ville (scène), balcon de la Cité dans l'axe de la rue de la Lampisterie (scène), V4 qui s'ouvre à 28 m sur la place |

## 9. Ce que voit la caméra par défaut

Contrôle du script: un rayon part de chaque point à 1,2 m de haut vers la caméra (sud-ouest, 50 degrés); s'il touche un volume plus haut que lui (îlot: corniche plus 2 m de toit; siège 36 m, hall 22 m, tour 50 m), le point est caché. Une porte sur une façade nord ou est est déclarée « dos à la caméra ».

<!-- genere:camera:debut -->
| Point (hauteur de buste 1,2 m) | Caméra par défaut (sud-ouest, 50 degrés) |
|---|---|
| marchepied de l'autorail (quai 9 bis, x 52) | caché par: Hôtel de la Compagnie (siège) |
| milieu du quai 9 bis | vu |
| porte de la consigne | vu |
| cour du siège (comptage des pas) | caché par: sa propre façade, tournée vers l'est (dos à la caméra) |
| porte du siège | vu |
| porte du hall sur la place | vu |
| kiosque | vu |
| boîte jaune du matin | vu |
| porte et terrasse de la brasserie | vu |
| arrêt « Gare » | vu |
| porte de la Cité | vu |
| arrêt « Port » | vu |
| porte des Bains | vu |
| porte du commissariat | vu |
| porte de l'imprimerie | vu |
| arrêt « Arcades » | vu |
| vitrine du Bazar | vu |
| vitrine de Galtier | caché par: sa propre façade, tournée vers le nord (dos à la caméra) |
| porte des Halles (rue des Tramways) | caché par: sa propre façade, tournée vers l'est (dos à la caméra) |
| arrêt « Hauteurs » | vu |
| porte de Valcourt | vu |
| porte d'Édith | vu |
| jardin de Saint-Vallier | vu |
<!-- genere:camera:fin -->

Les trois façades dos à la caméra sont acceptées: la cour du siège et le marchepied sont des lieux de scène, la vitrine de Galtier et le côté rue des Halles se voient depuis les orientations du nord. Corrections déjà faites grâce à ce contrôle: l'arrêt « Gare » passé côté est du boulevard, les pavillons de la rue des Glycines passés côté nord, les deux îlots au sud de la rue de la Compagnie ramenés de 6 à 5 niveaux (ils cachaient la porte du siège).

## 10. Incohérences trouvées dans le dossier 03 (et ailleurs) et choix faits

| N° | Où | Constat | Choix du plan, ou proposition |
|---|---|---|---|
| 1 | `03-quartiers-et-lieux.md` l.9 et l.118 | La Ceinture tourne « dans le sens des aiguilles d'une montre », dans l'ordre Gare, Port, Arcades, Hauteurs. Avec la Gare au sud-ouest, le Port à l'est, les Arcades au centre et les Hauteurs au nord (l.9), ce tour se fait dans le sens inverse | Ordre et horaire gardés (l'énigme des alibis en dépend); remplacer « sens des aiguilles d'une montre » par « sens unique » |
| 2 | 03 l.54 et l.65 | Le canal a été creusé « pour amener l'eau de la rivière » (l.54), mais « l'écluse est à l'est, là où l'eau entre » (l.65) | L'eau entre par la prise sur la Mirande, à l'ouest, à côté des Bains; l'écluse est à l'est, là où entrent les péniches. Corriger « là où l'eau entre » en « là où les péniches entrent » |
| 3 | 03 l.81 | Galtier « occupe la face sud de la place, là où le soleil tombe sur ses vitrines »: une façade sur la face sud regarde le nord, elle est à l'ombre (et dos à la caméra par défaut) | Position gardée (l.88: les sœurs se font face). Raison à réécrire: c'est le petit Bazar qui a le soleil; le grand magasin allume ses lampes dès midi |
| 4 | 03 l.80 et l.88 | Le Bazar est « rue des Merciers » (l.80) et « sur la place, au nord, face à Galtier » (l.88) | Immeuble d'angle: vitrine sur la place, adresse rue des Merciers, qui part de l'angle nord-ouest |
| 5 | 03 l.39 et l.44 | Le dépôt des trams est « contre le dépôt des locomotives » (l.39), mais celui-ci se rejoint « par le passage sous les voies » (l.44) et le tram finit sur la place | Dépôt des trams contre l'arrêt, côté ville; dépôt des locomotives en face, de l'autre côté des voies, relié par le passage. Corriger « contre » en « en face, de l'autre côté des voies » |
| 6 | 03 l.28 et l.44; `10-ressenti-metropole.md` l.156 | Voie 9 bis à 110 m du hall (73 s d'un quai vide) | Quai de 47 m (recommandation du directeur artistique), 28 s jusqu'à la consigne |
| 7 | 03 l.31; `09-ponts-et-questions.md` l.72 | « Le siège est à 40 m », Corbière poste à 6 h 55 et entre au siège pour 7 h | Siège à 84 m du hall et la boîte jaune à 79 m de sa porte (le quai 9 bis est entre la gare et le siège): 25 minutes de jeu. Horaire à recaler (Corbière poste vers 6 h 30) |
| 8 | 03 l.3, l.127, l.134, l.140 | Halage « 5 minutes », « quand on est pressé », 400 m | 303 m: 3 min 22 s réelles, 1 h 37 de jeu; le tram est toujours plus rapide (section 6) |
| 9 | 03 l.136 et l.141 | Escaliers « 2 min 30 » dans un tableau en minutes de jeu | 151 m de marches, 283 m de place à arrêt: 3 min 09 s réelles, 1 h 31 de jeu. Lire 03 l.141 en minutes réelles |
| 10 | 03 l.119 et l.143 | La Rapide passe « par le pont de la Mirande », mais aucun passage à pied: un pont de ville a des trottoirs | Ouvrages du tram réservés au tram (Compagnie, grilles, règlement 14 bis): à écrire dans 03 section 3 |
| 11 | 03 l.100 et l.110 | Valcourt à « quelques pas de l'arrêt » (l.100), mais à 70 m (l.110) | Quelques pas: 13 m |
| 12 | 03 l.69 | La tournée « passe le pont tournant » puis prend le halage | Imprimerie et halage sont sur la même rive nord: on passe devant le pont tournant sans le franchir |
| 13 | `05-suite-principale.md` l.319 | « À 4 h 50, les deux descendent à pied à la gare » pour 5 h 12 | 195 m de la Cité au marchepied: 1 h 02 de jeu; réveil vers 4 h, départ vers 4 h 05 |
| 14 | 03 l.42 et l.216 | La tour de l'Horloge « se voit de tous les quartiers » | Déjà relevé par le directeur artistique (10, l.32): repère par le son, l'ombre et la carte; la tour est accolée au hall |
| 15 | 03 l.61 | Circuit des Tanneurs de 300 m | 274 m (boucle autour de l'ancienne tannerie); suffisant pour une course hors V1 |

**Autres choix faits** (sans contradiction dans le dossier): la ligne d'Aubrune arrive par l'est (Combe-Veilleuse est à l'est d'Aubrune, Hautefonte à l'ouest); le siège est au nord-ouest du quai 9 bis et non au sud (sinon ses 36 m cachaient tout le quai); la brasserie est sur la face est de la place; l'arrêt « Gare » est côté est du boulevard; la villa de Saint-Vallier est côté sud de la rue des Glycines, les pavillons côté nord; le hall est un dehors couvert; les rues qui sortent du plan au sud (rue de la Lampisterie, boulevard, rue des Aiguilleurs) se ferment par des palissades de chantier de Belair Promotion, la ville continuant au-delà (hors jeu).

## 11. Annexe: corrections des dossiers 03, 05 et 08 (2026-12-05, game-designer)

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


## 12. Questions pour le client et le manager

1. **Ouvrages du tram fermés aux piétons** (pont de la Mirande, pont du Port, pont des Tramways, tunnel de la Colline): c'est le prix de la règle « pas de passage à pied ». Recommandation: oui, par règlement de la Compagnie, dit par une plaque et une réplique.
2. **Recalage des horaires sur les distances** (incohérences 7 à 9 et 13): à confier au game designer. Recommandation: écrire toute distance à pied en mètres et en secondes réelles, et avancer les rendez-vous de l'histoire du temps de marche mesuré ici.
3. **Le tram visible** (section 6, point 3): recommandation: horaire gardé, trajet en scène, vitesse de rue seulement aux arrêts.
4. **Galtier à l'ombre et dos à la caméra**: recommandation: garder (le face-à-face des sœurs est l'histoire), réécrire la raison.

## 13. Suite

1. Relecture du plan par le manager, puis présentation au client (H0).
2. Après validation: données du lieu dans `donnees-src/lieux/hautefonte/plan/` (zones, rues en arêtes du graphe, bâtiments, eau et rails, repères) depuis ce script, d'abord la zone du prototype; contrôle de pose et de caméra repris dans `pnpm lieu --verifier`.
3. Rue témoin (H1): la mesurer sur ce plan, rue de la Lampisterie (14 m, 5 niveaux des deux côtés), qui tranche aussi l'angle réel de la caméra.
