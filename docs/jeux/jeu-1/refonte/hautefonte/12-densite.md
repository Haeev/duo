# Hautefonte: le cahier de densité (grande, jamais vide)

| Champ | Valeur |
|---|---|
| Statut | posé en deux passes dans la source du plan (H0m le 2026-12-05, H0q le 2026-12-27: section 8) |
| Date | 2026-12-05 |
| Auteur | game-designer |
| Demande | client, 2026-12-05 (CLAUDE.md, « Grandes mais jamais vides »): « les maps se doivent d'être grandes mais pas vides, toujours avoir des choses à voir, à faire, interaction » |
| Sources lues | cahier des charges 6.5 et bloc CA-H (CA-H01 à CA-H16); `hautefonte/03`, `04`, `05`, `06`, `08`, `10-ressenti-metropole`; `plan/plan.md` (v2), `plan-ensemble.png`, `plan-prototype.png`; source du lieu `donnees-src/lieux/hautefonte/plan/dehors/` (mobilier, repères, bâtiments, chemins, zones); gabarits `donnees/_gabarits/`; briques `src/donnees/schemas/briques.ts` |
| Mesure jointe | estimation du plus grand vide et du plus long trajet sans rencontre dans H1, avant et après les ajouts de la section 3 (script de simulation, section 6) |

## En bref

- **La règle en une ligne**: à la caméra du jeu, chaque cadre de 18 x 13 m montre au moins une chose qui vit, une chose à faire tout près et une chose à toucher; on ne marche jamais plus de 8 à 30 m (5 à 20 s) sans rien rencontrer, selon l'endroit.
- **Trois comptes par cadre**: VOIR (vie, mouvement, détail lisible), FAIRE (un résultat de jeu: achat, quête, trouvaille, collection, mini-jeu), INTERAGIR (une cible de la touche d'action: objet, porte, passant, habitant). Un réverbère ou un arbre seuls ne comptent pour rien: ils structurent, ils ne remplissent pas.
- **Deux mesures que le script du plan automatise**: le **plus grand vide** (rayon du plus grand disque de sol marchable sans élément actif) et le **plus long trajet sans rencontre** sur le graphe à pied.
- **Un catalogue de 52 éléments de ville**, tous sur des gabarits existants; cinq briques nouvelles seulement (`read` lire, `listen` écouter, `feed` nourrir, `wait` attendre, `browse` regarder une vitrine), petites et réutilisables à Aubrune et à Combe-Veilleuse. **15 éléments marqués pour le prototype.**
- **Zone H1 passée au peigne fin**: aujourd'hui le plus grand vide va de 18 à 32 m de rayon dans chaque rue et le plus long trajet sans rencontre atteint 60 m (boulevard, cour); avec les 86 ajouts de la section 3, il tombe à 0 à 12 m de marche, et les vides qui restent sont des couloirs de foule, des bords de zone ou des portes d'immeuble que le kit de façade posera.

## 1. La grille de densité

### 1.1 Le cadre

À la caméra du jeu (ADR 0027: orthographique, plongée de 50 degrés, lacet 45 par défaut, 18 m de large), le sol vu forme un rectangle de **18 m en travers sur 13,2 m en profondeur** (238 m²), centré sur le point visé (le milieu des deux joueurs, ou le joueur seul). Tourné à 45 degrés sur la grille: la profondeur suit le nord-est.

Pour un centre `p` (x, y du plan, y vers le sud), un point `q` du sol est dans le cadre si:

- `|(q - p) · w| <= 9` avec `w = (0,707; 0,707)` (le travers),
- `|(q - p) · u| <= 6,6` avec `u = (0,707; -0,707)` (la profondeur, vers le nord-est).

À 1,5 m/s, traverser un cadre dans sa largeur prend 12 s: c'est l'unité de temps de cette grille.

### 1.2 Ce qui compte, et pour quoi

Chaque élément posé dans le plan déclare ce qu'il apporte (champ `densite`, section 1.5). Un élément peut compter dans plusieurs colonnes (le kiosque de Nanou: VOIR, FAIRE et INTERAGIR), mais une seule fois par colonne.

| Compte | Ce qui compte | Ce qui ne compte pas |
|---|---|---|
| **VOIR** | ce qui bouge ou vit (passants d'un couloir de foule actif, file d'attente, pigeons, tram ou rame en vue, commis au travail, linge qui bat), et le **détail lisible** à la caméra: vitrine garnie, enseigne en drapeau, affiche, horloge, terrasse occupée, fenêtre allumée la nuit | mobilier de structure sans rien dessus (réverbère, arbre, borne, grille, bordure), façade nue, texture de sol |
| **FAIRE** | une action qui a un **résultat de jeu**: achat, vente, étape de quête, trouvaille ou entrée de collection, sujet de photo à son heure, mini-jeu, gain de lien avec un habitant, réparation, besoin soulagé | une action sans suite (« ouvrir » une porte qui ne mène nulle part) |
| **INTERAGIR** | une **cible de la touche d'action** qui répond par un retour visible et sonore: objet (banc, borne, colonne), porte qui s'ouvre ou sonnette qui répond, passant (réplique de foule), habitant | un objet que la bulle d'action ne propose pas |

Règles de comptage:

1. **Horaire**: un élément ne compte qu'aux heures où il est actif (kiosque de 5 h 30 à 21 h; marchand de marrons de 8 h à 20 h; rame de banlieue pendant les 90 s où elle est à quai).
2. **Foule**: un couloir de foule (`foule.json`) compte **un VOIR par tranche de 6 m de couloir dans le cadre**, si sa densité à l'heure mesurée est de 0,3 au moins, **plafonné à 2 VOIR par cadre**; un passant qui peut répondre compte 1 INTERAGIR par cadre, au plus. La foule ne fait jamais le FAIRE: une ville où il n'y a que des passants est la « ville décor » (HF/10, piège 2).
3. **Véhicules**: un tram ou une rame compte un VOIR dans tout cadre que son tracé traverse, pondéré par la part du temps où il y est (une Ceinture toutes les 25 s réelles sur 12 m de cadre compte 0,5); arrondi à l'inférieur, au plus 1.
4. **Diversité**: au plus la moitié du VOIR d'un cadre vient d'un même type d'élément (cinq vitrines identiques ne font pas cinq VOIR, elles en font deux et demi).
5. **Occultation**: un élément compte s'il est vu au sens de la section 9 du plan (rayon du point de buste vers la caméra). Tant que l'occultation retenue (fondu ou coupe pochée) n'est pas modélisée par le script, tout élément au sol dans le cadre compte, et la mesure est notée « occultation non vérifiée ». Les éléments posés contre une façade **dos à la caméra** (faces nord et est) doivent avoir une partie qui sort sur le trottoir (enseigne en drapeau, étal, caisse, chevalet) pour compter: c'est ce qui fait exister à l'écran les commerces du côté caché d'une rue.

### 1.3 Les minimums par type d'endroit (de 7 h à 21 h)

Chaque cellule marchable du plan reçoit un **type d'endroit** (une nouvelle couche de zones du plan, section 1.5). Pour un cadre centré sur cette cellule:

| Type d'endroit | VOIR | FAIRE | INTERAGIR | Trajet max sans rencontre | Plus grand vide (rayon max) | Pourquoi ce niveau |
|---|---|---|---|---|---|---|
| **Place** (de la Gare, des Arcades, Tête-de-Pont) | 6 | 2 | 4 | 12 m (8 s) | 8 m | le salon de la ville: on s'y attarde, on s'y retrouve, on s'y donne rendez-vous |
| **Boulevard** (trottoirs et contre-allée; la chaussée du tram est exclue) | 5 | 1 | 3 | 15 m (10 s) | 9 m | une promenade large: plus d'air, mais le tram et les terrasses la font vivre |
| **Rue commerçante** (Lampisterie, Tramways, Merciers) | 6 | 2 | 5 | 8 m (5 s) | 6 m | une devanture tous les 6,5 m (plan 8 bis): c'est la rue la plus serrée |
| **Rue secondaire** | 3 | 1 dans les 20 m de marche | 2 | 20 m (13 s) | 9 m | une rue d'habitation: portes, fenêtres, un commerce de coin; elle relie, on y passe |
| **Cour d'îlot** (accessible) | 3 | 1 | 2 | 15 m (10 s) | 8 m | une cour a toujours un usage (loge, linge, remise, atelier); sinon elle est fermée (section 4) |
| **Hall et quai de gare** (hors 9 bis) | 4 | 1 | 2 | 20 m (13 s) | 9 m | des voyageurs qui attendent: horloges, tableau, bancs, buvette |
| **Berge et halage** | 3 | 1 dans les 30 m | 2 | 25 m (17 s) | 12 m | la promenade d'eau: on y respire; les huit repères du halage (plan 6.1) tiennent ce rythme |
| **Parc** | 3 | 1 dans les 30 m | 2 | 30 m (20 s) | 15 m | le seul vert de la ville: le calme y est voulu, la vie y est animale (papillons, pigeons, enfants) |

**La nuit** (21 h à 23 h): VOIR divisé par deux (arrondi au-dessus), où les fenêtres allumées, enseignes et flaques de lumière comptent; FAIRE seulement sur les places et rues commerçantes (brasserie, cabaret, pêche de nuit aux Quais); INTERAGIR 1. **Après 23 h**: aucun minimum hors des places (VOIR 2: réverbère allumé et fenêtre éclairée); c'est un vide temporel voulu (section 4).

**Plafond de bruit** (au-dessus du minimum, contre l'illisibilité, CA-H13): au plus **12 VOIR statiques hors foule** et **3 éléments animés hors foule et véhicules** par cadre; deux cibles d'INTERAGIR jamais à moins de 1,5 m l'une de l'autre (la bulle d'action doit rester lisible); aucun objet posé à moins de 1 m du bord d'un couloir de foule ni d'une allée de porte.

### 1.4 Les deux mesures du vide (définitions pour le script)

**Le plus grand vide.** Sur une grille de 1 m, on garde les **cellules marchables** de la zone (sols de place, trottoirs, chaussées hors voie de tram, cours accessibles, quais), privées des cellules sous un bâtiment, de l'eau, de l'emprise des voies et des vides voulus déclarés. À l'heure H, pour chaque cellule `c`:

```text
R(c) = distance (m) de c à l'élément actif le plus proche (VOIR, FAIRE ou INTERAGIR),
       les cellules d'un couloir de foule actif (densité >= 0,3) valant R = 0
plus grand vide d'un type = max de R(c) sur ses cellules, avec la cellule qui le donne
surface creuse = aire de la plus grande composante connexe des cellules où R(c) > 6,6 m
```

`R(c) > 6,6 m` veut dire qu'aucun élément n'est dans le disque inscrit au cadre centré sur `c`: c'est la traduction directe de la demande du client. **La surface creuse doit être nulle hors des vides voulus**, et le plus grand vide sous le seuil du tableau 1.3.

**Le plus long trajet sans rencontre.** Sur le graphe à pied du plan (`chemins.json`), chaque arête est échantillonnée tous les 1 m. Un échantillon est une **rencontre** s'il a, à l'heure H, un élément FAIRE ou INTERAGIR à 4 m ou moins (la portée de la bulle d'action plus un pas), ou deux éléments VOIR à 8 m ou moins. Le trajet sans rencontre est la plus longue suite d'échantillons consécutifs (arêtes enchaînées par leurs nœuds) sans rencontre. Il doit rester sous le seuil du type d'endroit traversé.

**Heures mesurées**: 7 h (les commerces ouvrent), 8 h 15 (pointe), 12 h 15 (midi), 15 h (creux), 18 h (pointe), 19 h 15 et 20 h 45 (ils ferment; seuils de jour), 22 h (nuit). Les trois heures de bord ont été ajoutées le 2026-12-30: sans elles, le trou de 19 h ne se voyait pas. Lacet 45 par défaut; les lacets 135, 225 et 315 en contrôle à la recette.

**Réussite d'un type d'endroit**: au moins 95 % des centres (grille de 2 m sur ses cellules marchables) tiennent les trois minimums à chaque heure de jour, et 100 % des cadres du chemin de l'étape `arrivee` (V1 à V5 du plan) les tiennent.

### 1.5 Ce que le plan et les données devront porter

Sans toucher au moteur (règle des gabarits):

1. Dans le plan (`dessiner_plan.py` et `donnees-src/lieux/<lieu>/plan/dehors/zones.json`), une couche **`endroits`**: des polygones typés (`place`, `boulevard`, `rue-commercante`, `rue-secondaire`, `cour`, `quai-gare`, `berge`, `parc`, `vide-voulu` avec son champ `raison`).
2. Dans chaque fiche de meuble ou d'élément (gabarit `meuble`, `commerce`, `foule`, `vehicule`, `sujet-photo`, `demande`), un bloc facultatif **`densite`**: `{ "voir": 0|1, "faire": 0|1, "interagir": 0|1 }`, et, pour ceux qui ont un horaire, la référence à cet horaire (celui du commerce, de l'événement ou du véhicule). Valeur par défaut déduite des briques: `shop`, `harvest`, `gather`, `perform`, `skittles`, `repair`, `relieve` donnent FAIRE et INTERAGIR; `sit`, `open`, `store` donnent INTERAGIR; les cinq briques nouvelles donnent INTERAGIR et VOIR; un meuble sans brique donne 0.
3. Le script calcule, par type et par heure, la part des centres qui tiennent, le plus grand vide et sa cellule, la surface creuse, le plus long trajet sans rencontre et son arête; il écrit un tableau `genere:densite-cadres` dans `plan.md` et dessine une **carte de chaleur des vides** (R(c) en dégradé, cellules au-dessus du seuil en rouge) par-dessus `plan-prototype.png`. Les mêmes contrôles tournent ensuite sur les données du lieu (`pnpm coherence hautefonte`), comme CA-H15.

## 2. Le catalogue des éléments de ville

52 éléments, classés par brique. Colonnes: ce que c'est et ce que le joueur fait; ce que cela rapporte; à deux (« oui »: plus riche à deux; « seul »: même chose seul ou à deux); brique (**en gras: à créer**); gabarit sur lequel il s'appuie; coût de production (faible: données et un modèle simple ou déjà fait; moyen: un modèle et une animation; élevé: brique ou mécanique nouvelle); **P1 à P15**: les quinze premiers, pour le prototype H1.

### 2.1 Les cinq briques nouvelles (petites, réutilisables partout)

| Brique | Ce qu'elle fait | Paramètres (données) | Retour visuel et sonore | Règle à deux |
|---|---|---|---|---|
| `read` (lire) | ouvre une carte de lecture (texte court, une illustration facultative); peut écrire au carnet (lieu découvert, horaire, rumeur) | `texts` (liste de variantes), `rotation` (`jour`, `semaine`, `saison`), `notebook` (facultatif: ce que la lecture inscrit) | carte qui se déplie avec un froissement de papier; pastille « nouveau » au carnet si quelque chose s'y inscrit | les deux lisent la même variante le même jour (graine de la partie); ce que l'un lit s'inscrit au carnet commun |
| `listen` (écouter) | le joueur s'arrête et écoute: l'air joue en entier, mixé devant la rumeur; un air jamais entendu entre aux « airs entendus » | `air` (fiche `air-jouable` ou boucle), `hours` | notes qui montent au-dessus de la source; la rumeur baisse de 6 dB pendant l'écoute | à deux près de la source, le second peut **jouer avec** (brique `perform` s'il tient un instrument) |
| `feed` (nourrir) | consomme un objet du sac (pain, graines, restes), lance l'animation du groupe d'animaux, une fois par jour et par joueur | `accepts` (catégories d'objets), `crowd` (groupe animé), `bond` (facultatif: lien d'un animal nommé) | les animaux accourent, picorent; son de battements d'ailes; un cœur si un lien monte | à deux en même temps, le groupe est plus grand et une photo « envol » devient possible (sujet de photo) |
| `wait` (attendre) | on se pose devant un horaire (tram, rame, carillon, pont tournant): compte à rebours affiché, le joueur prend la pose d'attente | `event` (référence d'horaire), `seat` (facultatif: une brique `sit` voisine) | petit cadran au-dessus de la tête qui se vide; à l'arrivée, son de l'événement et le cadran s'efface | **l'heure n'avance plus vite que si les deux attendent** (même règle que dormir à deux); seul, on attend en temps réel, sans pénalité |
| `browse` (regarder une vitrine) | gros plan sur la vitrine: articles, prix, « besoin du jour » à la craie, nouveauté de la semaine; « noter » met un article sur la liste d'envies du carnet | `shop` (commerce dont la vitrine montre l'assortiment), `season` | la vitrine s'éclaire, son de clochette de porte | ce que l'un note, l'autre le voit au carnet (« Elle aime le paravent ») |

Ce qui **n'est pas** une brique (règle de `briques.ts`): parler à un passant (champ `repliques` par type du gabarit `foule`, avec la part d'indifférence de CA-H14) et ramasser un objet au sol (`pickup`).

### 2.2 Le catalogue

| N° | Élément: ce que c'est, ce que le joueur fait | Rapporte | À deux | Brique | Gabarit | Coût | Proto |
|---|---|---|---|---|---|---|---|
| **Parler (foule et figures)** | | | | | | | |
| E01 | Passant de foule: une réplique par-dessus l'épaule, sans s'arrêter; un sur trois ignore | plaisir; au fil de l'histoire, la ville apprend votre nom (signal 6) | seul | (parler, pas une brique) | `foule` (répliques par type) | faible | P1 |
| E02 | File d'attente à l'arrêt, deux minutes avant chaque rame; elle dit l'heure du tram avant le poteau | rien: une information lue dans la foule | seul | (aucune) | `foule` (groupe de fond figé) | faible | P2 |
| E03 | Passant perdu qui demande son chemin (« La rue des Lampistes ? »): on lui montre la rue sur la carte | lien de quartier (la ville apprend votre nom plus vite); 1 fois par jour | oui: l'un tient la carte, l'autre guide | (parler) | `demande` (figure de foule promue) | moyen | |
| E04 | Figure de métier (concierge, poinçonneur, portier, commis, releveur): trois répliques selon l'heure, une rumeur du quartier | rumeur au carnet; parfois une piste de trouvaille | seul | (parler) | `habitant` (figure, sans suite) | faible | |
| **Véhicules et mouvement** | | | | | | | |
| E05 | Tram de la Ceinture et de la Rapide qui passe, sonne, coupe la rue | rien à faire: le rythme de la ville | seul | `travel` (pour monter) | `vehicule` | déjà prévu | P3 |
| E06 | Rame de banlieue sur la voie 9 et aux impasses 10 et 11: entrée, portes, flot de voyageurs | rien: le pouls de la gare | seul | (aucune) | `evenement` et `vehicule` | moyen | |
| E07 | Triporteur de livreur garé le matin, vélo qui part à la débauche | rien | seul | (aucune) | `vehicule` (trajet fixe) | faible | |
| E08 | Chariots à bagages et porteurs qui traversent le hall | rien | seul | (aucune) | `foule` (accessoire) | faible | |
| **S'asseoir** | | | | | | | |
| E09 | Banc de place, de boulevard, de quai | sommeil qui remonte doucement (sieste, brique existante) | oui: assis côte à côte, une réplique de couple tirée au hasard | `sit` | `meuble` (banc existe) | déjà fait | P5 |
| E10 | Rebord de la borne-fontaine, marches du hall | idem | seul | `sit` | `meuble` | faible | |
| E11 | Terrasse de café: s'attabler et commander (café 0,40 €, chocolat 0,60 €) | faim +5, plaisir; le serveur glisse la rumeur du jour | oui: face à face, scène de 10 s | `sit`, `shop` | `meuble`, `commerce` | faible | P6 |
| **Acheter** | | | | | | | |
| E12 | Kiosque de Nanou: plan, tickets, journal, cartes postales | objets utiles; vente des cartes postales (1,20 €) | seul | `shop` | `commerce` | déjà prévu | P7 |
| E13 | Marchand de marrons chauds (hiver) et de gaufres (été), charrette sur la place | faim +10 pour 0,50 €; un cornet se partage | oui: partager donne +10 aux deux | `shop` | `commerce`, `meuble` | faible | P15 |
| E14 | Boulangerie de quartier, file le matin | pain (pour soi, pour les pigeons) | seul | `shop` | `commerce` | faible | |
| E15 | Marchande des quatre-saisons (charrette, 7 h à 19 h) | légumes pour la cuisine de l'appartement | seul | `shop` | `commerce` | faible | |
| E16 | Buvette roulante du quai (café, brioche) aux pointes | faim +5 | seul | `shop` | `commerce` | faible | |
| E17 | Guichet des abonnements des tramways: carnet de dix tickets | 10 trajets pour 4 € au lieu de 5 € | seul | `shop` | `commerce` | faible | |
| E18 | Fleuriste (kiosque à fleurs du boulevard) | bouquets à offrir (lien avec un habitant) | seul | `shop` | `commerce` | faible | |
| E19 | Tabac de la Lampisterie: timbres, enveloppes | de quoi répondre aux lettres | seul | `shop` | `commerce` | faible | |
| E20 | Cireur de chaussures près de la gare (0,30 €) | plaisir: souliers qui brillent un jour, une réplique | seul | `shop` | `commerce` (service) | faible | |
| **Lire** | | | | | | | |
| E21 | Colonne d'affichage: programme du cabaret, fêtes, avis de la Compagnie, petites annonces; change chaque semaine | horaires des fêtes et du cabaret au carnet; une annonce par mois mène à une demande | seul | **`read`** | `meuble` | faible | P8 |
| E22 | Plan du quartier sous verre | les lieux du quartier marqués sur la carte du carnet | seul | **`read`** | `meuble` | faible | P9 |
| E23 | Poteau horaire de l'arrêt | prochaine rame de chaque ligne | seul | **`read`**, **`wait`** | `meuble` | faible | P4 |
| E24 | Journal du jour (manchette au kiosque, gratuite) | rumeur du jour et le « besoin du jour » d'un commerçant | seul | **`read`** | `meuble` (journal existe) | faible | (P7) |
| E25 | Tableau des départs et douze horloges du hall | trains du jour; la douzième arrêtée sur 5 h 12 (histoire) | seul | **`read`** | `meuble` | moyen | |
| E26 | Ardoise du jour (brasserie, café) | plat et besoin du jour | seul | **`read`** | `meuble` (ardoise existe) | faible | |
| E27 | Tableau des sonnettes d'un immeuble (noms des locataires) | où habite qui (adresse au carnet d'un habitant) | seul | **`read`** | `meuble` | faible | |
| E28 | Plaque émaillée, plaque de rue, avis « Règlement 14 bis » | le nom de la rue au carnet; une plaisanterie de la Compagnie | seul | **`read`** | `meuble` | faible | |
| E29 | Palissade Belair au bout des rues: affiches de chantier (« Ici, bientôt... »), un trou pour regarder | le chantier (grue, ouvriers) en VOIR; les affiches changent avec l'acte 3 (le promoteur) | oui: l'un regarde par le trou, l'autre lit l'affiche | **`read`** | `meuble` | faible | |
| E30 | Réclame peinte sur un mur pignon (marques inventées) | rien: le détail de ville | seul | **`read`** | `meuble` | faible | |
| **Écouter** | | | | | | | |
| E31 | Musicien de rue (accordéon, violon) à heures fixes | un air entendu au carnet; donner une pièce: une réplique | oui: on peut jouer avec lui (E45) | **`listen`** | `air-jouable`, `habitant` (figure) | moyen | |
| E32 | Haut-parleur du hall: annonces inintelligibles, l'appel de midi | rien: le son de la gare | seul | **`listen`** | `meuble` | faible | |
| E33 | Radio par une fenêtre ouverte (le feuilleton, la Gazette) | un indice de la suite du feuilleton, une fois | seul | **`listen`** | `meuble` | faible | |
| **Nourrir** | | | | | | | |
| E34 | Pigeons de la place: on émiette du pain, ils accourent; au carillon de l'heure, ils s'envolent | rien en argent; sujet de photo « envol » | oui: à deux, la photo devient possible | **`feed`** | `meuble` (groupe animé), `sujet-photo` | moyen | P11 |
| E35 | Chat de cour: un reste de la brasserie chaque jour; au bout de cinq jours, il rapporte un objet perdu chaque lundi | lien (le chat suit dans la cour); un objet perdu par semaine | seul | **`feed`** | `meuble`, `objet` | moyen | |
| E36 | Moineaux de terrasse: les miettes après un café | rien: plaisir | seul | **`feed`** | `meuble` | faible | |
| **Attendre** | | | | | | | |
| E37 | Banc d'abri de l'arrêt: attendre la rame | voir E23; à deux, l'heure file | oui (règle de `wait`) | **`wait`**, `sit` | `meuble` | faible | (P4) |
| E38 | Banc de quai: attendre une rame de banlieue | le flot de voyageurs en VOIR, un passant de plus | oui | **`wait`**, `sit` | `meuble` | faible | |
| E39 | Le carillon de l'heure, place de la Gare | les pigeons s'envolent, le carnet note la tour (repère) | oui | **`wait`** | `evenement` | faible | |
| **Regarder une vitrine** | | | | | | | |
| E40 | Vitrines par métier (mercerie, horlogerie, chapelier, librairie, lampisterie) | liste d'envies, besoin du jour, nouveauté de la semaine; de nuit, sujet de photo | oui: l'un note, l'autre voit | **`browse`** | `commerce` (assortiment) | moyen (atlas de vitrines, déjà au P1 de HF/10) | P10 |
| E41 | Vitrine de l'horloger: toutes les pendules à une heure différente, une seule juste | trouver la juste: une réplique d'Isma (« En fait... ») la première fois | oui | **`browse`** | `commerce` | faible | |
| E42 | Encadreur: cadres en vitrine | cadres (meubles `cadre-*` existants) à acheter | seul | **`browse`**, `shop` | `commerce` | faible | |
| **Fouiller, ramasser, trouver** | | | | | | | |
| E43 | Pièce qui brille au caniveau (point tiré chaque jour parmi des points de chute: sous un banc, devant un kiosque, à l'arrêt) | 0,10 à 0,50 €, une par joueur et par jour | seul | `harvest` | `meuble` « Sol qui scintille » existant, `ressource` | faible | P12 |
| E44 | Objet perdu (gant, parapluie, clé, carnet) aux points de chute; on le rapporte au guichet des objets trouvés | 0,50 à 2 €, au plus 3 par jour pour le duo; parfois une trouvaille de collection (3.3) | oui: l'un trouve, l'autre sait où est le guichet | `pickup`, puis `demande` au guichet | `objet`, `demande` | faible | P13 |
| E45 | Caisse « tout à 1 € » devant la mercerie ou la brocante | une trouvaille (collection 3.3) en semaine, la caisse se renouvelle le lundi | oui: l'un feuillette, l'autre lit la liste de Marcel (HF/08) | `harvest` | `ressource`, `entree-de-collection` | faible | |
| E46 | Ballon des enfants qui roule vers les joueurs | le renvoyer: une réplique d'enfant | seul | `gather` (rendre) | `meuble` | moyen | |
| **Jouer à deux** | | | | | | | |
| E47 | Musique de rue à deux: un coin de place, un chapeau posé, un air du cahier de fanfare | 1 à 4 € par air selon les passants, plafond 3 € par jour | oui (seul: la moitié) | `perform` | `air-jouable`, `meuble` (chapeau) | faible | P14 |
| E48 | Palets dans l'allée d'une cour (dimanche, avec les locataires) | 1 € la partie, un fanion à la cinquième victoire | oui | `skittles` | `jeu-de-cafe` (une fiche `jeux/<id>.json` de plus) | moyen | |
| E49 | Course au tram: atteindre l'arrêt avant la rame qu'on voit venir | un record au carnet d'Isma (HF/08, tickets d'époque) | oui: l'un garde la porte, l'autre court | (aucune: arrivée à l'arrêt avant la rame) | `vehicule`, records existants | faible | |
| E50 | Photo de rue à deux: l'un cadre, l'autre guette le bon moment | carte postale (12, HF/08 3.6) | oui | (photo existante) | `sujet-photo` | déjà prévu | |
| **Services** | | | | | | | |
| E51 | Borne-fontaine, pompe de cour, lavabos du hall (0,20 €) | soif et hygiène soulagées | seul | `relieve` | `meuble` (pompe existe) | déjà fait | |
| E52 | Porte cochère et porte d'immeuble qui s'ouvrent sur une cour | l'accès à la cour (E35, E48) | seul | `open` | `meuble` (porte existe) | faible | |

**Pourquoi ces quinze pour le prototype.** Ils couvrent les trois comptes avec le moins de production: neuf reposent sur des briques et modèles qui existent (`sit`, `shop`, `harvest`, `perform`, `pickup`, foule, tram), quatre demandent les briques `read`, `wait`, `browse` et `feed` (petites, utiles aux trois lieux), et trois sont des jeux à deux de dix secondes (terrasse, pigeons, musique de rue) qui font la différence avec une ville décor. Ce qui coûte (rames, palets, chat, passant perdu) attend l'Alpha.

**Ce qui se répète sans lasser.** Les textes tournent (`read`: au moins 7 variantes par élément, renouvelées au jour, à la semaine ou à la saison); les trouvailles se tirent chaque jour parmi des points de chute (pas toujours au même endroit); ce qui paie a un plafond par jour (E43, E44, E47: au plus 10 € par jour pour le duo, soit un service moyen de Midi pile; à ajouter à `simulation-economie-hautefonte.py` avant de figer, CA-H11); ce qui ne paie pas paie en plaisir, en liens ou en carnet.

## 3. La zone du prototype passée au peigne fin

Zone H1 du plan (x 0 à 224, y 288 à 448; le lieu a le repère du plan). Les positions ci-dessous sont des **intentions** en coordonnées du plan, pour lire le plan; chaque pose se fera avec l'Atelier, par relation (`--contre-mur`, `--a-cote-de`, `--face-a`), puis `pnpm coherence hautefonte` (CLAUDE.md, l'Atelier). Règle commune: rien sur les couloirs de foule ni sur les allées de porte (hall vers la Lampisterie, x 117 à 125; diagonale du hall à la rue des Voyageurs; le long de la face nord de la place vers l'Horloge et vers le siège; allée de la terrasse, y 367 à 371).

### 3.1 Ce qui est creux aujourd'hui

Ce qui existe dans la source du lieu: 13 réverbères et 2 lanternes (structure, ils ne comptent pas), une borne-fontaine, la boîte jaune, 3 bancs, la terrasse de 4 tables, 11 tilleuls, 7 points d'intérêt de l'histoire (descente, consigne, kiosque, boîte jaune, guichet des badges, brasserie, arrêt) et une porte par bâtiment. Les devantures et portes d'immeuble de la section 8 bis du plan sont comptées, pas encore posées.

### 3.2 Ce qu'on y met, où, pourquoi

| Endroit (type) | Creux aujourd'hui | Ce qu'on y met | Où (plan) | Pourquoi (l'usage dans une vraie ville) |
|---|---|---|---|---|
| **Quai 9 bis** (vide voulu en partie) | un banc, deux lanternes, l'histoire | pigeons du quai (E34); avis « Règlement 14 bis » sur la grille (E28); la douzième horloge arrêtée (E25, déjà dans l'histoire) | pigeons vers (70, 311); avis contre la grille, (90, 314) | un quai où personne ne passe a ses pigeons, que personne ne chasse; la Compagnie affiche ses règlements sur ses grilles. Le reste du quai reste calme (section 4) |
| **Quai 9** (quai de gare), 122 m | la rame de 6 h 31 seulement | rames de banlieue régulières (E06: toutes les 20 min de jeu aux pointes, 40 au creux); poinçonneur à la tête du quai (E04); deux bancs de quai (E38); horloge de quai (E25); chariots à bagages (E08); buvette roulante aux pointes (E16); pigeons sous le viaduc; tête des impasses 10 et 11 | poinçonneur (100, 309); bancs (120, 306) et (185, 306); horloge (150, 306), à l'escalier du passage; chariots (110, 312), près de la porte du hall; buvette (165, 306); pigeons (204, 306) | une gare de passage vit de ses rames: on attend sur un banc, on regarde l'horloge, on boit un café debout; le poinçonneur est là où l'on entre sur le quai; sous un viaduc, il y a toujours des pigeons |
| **Hall** (hall de gare) | la consigne seule | tableau des départs sous les douze horloges (E25); bancs dos à dos au milieu (E09, E38); balance à bagages (E27: « trois valises et demie »); guichets des billets; lavabos (E51); haut-parleur (E32); porte latérale ouest (E52) | tableau (126, 318), mur nord; bancs (126, 330); balance (108, 330), près de la consigne; guichets (140, 320); lavabos (140, 340); porte (96, 327) | on lit le tableau avant de choisir son quai; on pèse sa valise avant de la laisser à la consigne; la porte ouest est le chemin des employés vers le siège (plan 4.1) |
| **Place de la Gare** (place), 50 x 40 m | centre et quart sud-ouest sans rien; le devant du hall sans rien d'autre que le flot | porte du hall et ses horloges de façade (E52); plan du quartier sous verre (E22); marchand de marrons (E13); colonne d'affichage (E21); pigeons autour de la borne (E34); musicien de rue et coin de musique à deux (E31, E47); présentoir de cartes postales au kiosque (E12) | porte (121, 344); plan (97, 357), bord ouest, face à la place; marrons (104, 354), hors du flot du siège; colonne (100, 364); pigeons (120, 364), autour de la borne, ils s'écartent au passage; musicien (100, 379), à côté du banc ouest, qui devient le banc de ceux qui écoutent; présentoir (131,5; 371) | le voyageur qui sort cherche d'abord le plan; la charrette se met là où l'on attend (devant le hall, au soleil); la colonne est au bord, pas au milieu; les pigeons vivent autour de l'eau; le musicien se met au coin le plus calme mais vu de tous, près d'un banc. Allées gardées libres |
| **Rue de la Compagnie** (rue secondaire), 96 m le long de la grille | rien que la porte du siège | crieur de journaux à la porte du siège, 8 h à 9 h (E04); porte-vélos des employés (E07); banc du releveur de numéros contre la grille (E09, E04: une figure qui note les locomotives); avis « Règlement 14 bis » (E28); palissade Belair au bout ouest (E29) | crieur (30, 322); vélos (50, 332), trottoir sud, sous le réverbère; banc (70, 321), face aux voies; avis (90, 321); palissade (2, 327) | la rue des employés du siège: ils arrivent à vélo et achètent le journal à la porte; les grilles des voies attirent les amateurs de trains; la palissade dit que la ville continue (plan, M3) |
| **Rue de la Compagnie le long de la place** (rue secondaire) | une façade dos à la caméra | porte cochère de la cour de la loge (E52), ouverte de 7 h à 21 h | (84, 370) | la porte cochère de l'îlot g-aiguilleurs-e est sur cette rue (plan 8 bis): elle mène à une cour habitée, à 12 m de la place |
| **Cour de la loge** (cour, îlot g-aiguilleurs-e, 12 x 61 m) | une cour vide de 61 m | loge de la concierge à l'entrée (E04, E27: tableau des sonnettes); remise à vélos au nord (E07); pompe de cour (E51); cordes à linge et chat de cour (E35); allée de palets au fond sud (E48) | loge (73, 370); remise (69, 346); pompe (66, 360); linge et chat (69, 380); palets (69, 398) | une cour d'immeuble de rapport: la loge garde l'entrée, on lave à la pompe, on étend, la remise abrite les vélos; l'allée longue du fond servait aux voitures de livraison, les locataires y jouent aux palets le dimanche |
| **Rue des Aiguilleurs** (rue secondaire), 114 m | 48 m sans rencontre | café des Employés à l'angle nord, deux tables (E11); encadreur (E42); rempailleur de chaises qui travaille sur le trottoir (E04, chaises de série en vente); enfants au ballon au croisement (E46); palissade au sud (E29) | café (52, 342); encadreur (54, 372); rempailleur (54, 396); enfants (48, 420); palissade (48, 446) | le café d'angle sert les employés du siège voisin; l'encadreur et le rempailleur sont des métiers de rue secondaire (loyers bas, travail dehors); les enfants jouent au croisement le moins passant |
| **Cour g-aiguilleurs-o** | une cour de 55 m | **fermée**: porte cochère grillagée où l'on voit un jardinet (E30 en VOIR seulement) | grille (42, 372) | vide voulu (section 4) |
| **Rue du Terminus** (rue principale), 224 m | 45 m sans rencontre à l'ouest de la Lampisterie | palissade Belair à l'ouest (E29); rémouleur le mardi et le vendredi (E04, brique `repair` existante); boulangerie du Terminus et sa file du matin (E14); (la marchande des quatre-saisons, E15, est sur la place, en (104; 373,5), de 7 h à 19 h: un seul emplacement); pièce au caniveau parmi ses points de chute (E43); devantures de la face nord (plan 8 bis); à l'est, les repères du halage (horlogerie, école, fleurs, plan 6.1) | palissade (2, 420); rémouleur (30, 420); boulangerie (70, 414); charrette (100, 422), à l'angle de la rue de la Compagnie | la rue qui mène au halage: le pain s'achète en allant au travail, la charrette se met à l'angle d'une rue passante, le rémouleur passe à jours fixes et s'installe là où il a de la place |
| **Rue de la Lampisterie** (rue commerçante, la rue témoin) | 21 m sans rencontre; les commerces de la face ouest sont dos à la caméra | café et ses deux tables (E11); tabac (E19); côté ouest, ce qui sort sur le trottoir: caisse « tout à 1 € » de la mercerie (E45), étal de la lampisterie (E40, lampes de table existantes), enseignes en drapeau; vitrines (E40); pièce au caniveau (E43); porte du 14 (Cité) | café (128, 402); tabac (128, 408); caisse (114, 394); étal (114, 404); caniveau (114, 420); porte du 14 (128, 441) | une rue commerçante déborde sur son trottoir: c'est ce qui fait voir les boutiques du côté caché à la caméra (1.2, règle 5) |
| **Rue des Voyageurs** (rue secondaire), le grand flot vers l'arrêt | 28 m sans rencontre | porte de service de la brasserie: caisses livrées le matin, commis qui épluche sur une caisse (E04; il donne des restes pour le chat, E35); triporteur du livreur, 6 h à 9 h (E07) | porte de service (160, 384); triporteur (180, 386) | la brasserie se livre par l'arrière, pas par la terrasse; c'est aussi l'entrée de la cuisine pour Midi pile |
| **Rue de l'Horloge** (rue secondaire) | une rue de 42 m entre la tour et la brasserie | guichet des objets trouvés au pied de la tour (E44); plaque du carillon (E28: les heures sonnées); portier de l'Hôtel des Voyageurs et malles sur le trottoir (E04, E08) | objets trouvés (160, 345); plaque (158, 345); portier (177, 345) | « une gare perd quatre cents parapluies par an » (HF/03): le guichet est au pied de la tour, sur le chemin de l'arrêt; l'hôtel en face de la sortie des trains a son portier |
| **Boulevard et contre-allée du Buffet** (boulevard), 111 m | 60 m sans rencontre sur la contre-allée | bancs sous les tilleuls, entre deux réverbères (E09); cireur sous les tilleuls du Buffet, 8 h à 19 h (E20: on s'y assoit, le service payant reste à faire); deux tables du Buffet sur le trottoir (E11); kiosque à fleurs (E18, déjà au plan 6.1) | bancs (189,5; 344) et (189,5; 392); cireur (187,5; 398,8); tables (180, 408); fleurs (198, 424) | un boulevard de gare: on attend son tram sur un banc à l'ombre, on se fait cirer avant un rendez-vous, on boit un verre au Buffet |
| **Arrêt « Gare »** | le quai d'arrêt seul | poteau horaire et banc d'abri (E23, E37); file d'attente (E02); porte du dépôt des trams ouverte sur l'atelier (VOIR: une motrice sur fosse, une étincelle de soudure; Isma à 16 h); guichet des abonnements dans la maison des Tramways (E17) | poteau (209,5; 362); dépôt (212, 378); guichet (212, 340) | un arrêt de tête de ligne a son horaire, son abri, sa file; le dépôt contre l'arrêt montre la ville qui se répare (HF/03) |
| **Bords de la zone** | palissades et murs pignons muets | chaque palissade Belair porte une affiche différente et l'une a un trou (E29); un mur pignon sur deux porte une réclame peinte (E30) | palissades: Compagnie et Terminus ouest, Aiguilleurs, Lampisterie et boulevard sud; réclames sur les murs pignons vus | un bord de carte est un bout de rue: la ville continue derrière, on la devine et on la lit |
| **Cour de la Cité** (cour) | à moitié hors du lieu (y 439 à 460, le lieu s'arrête à 448) | boîte aux lettres des locataires (les 12 lettres de HF/08), linge, bacs de la Cité | à décider (question 2) | la cour des gardes: on y relève son courrier avant de monter les 112 marches |

### 3.3 Mesure avant et après (estimation)

Script de simulation (section 6) sur la source du lieu: éléments d'aujourd'hui (mobilier hors réverbères, lanternes et chaises; points d'intérêt; une porte par bâtiment), puis les mêmes plus les 86 ajouts de 3.2 (dont 24 devantures de la rue du Terminus et de la Lampisterie, une tous les 6,5 m). Le rectangle de chaque endroit est mesuré en entier (cellules sous un bâtiment exclues); les couloirs de foule, les portes d'immeuble de 8 bis et l'occultation **ne sont pas** modélisés, ce qui rend l'estimation pessimiste.

| Endroit | Type | Plus grand vide, avant (rayon) | Après | Trajet sans rencontre, avant | Après |
|---|---|---|---|---|---|
| place de la Gare | place | 21,2 m, devant la porte du hall (124, 344) | 14,9 m, dans l'allée vers la Lampisterie (119, 380) | 0 m | 0 m |
| rue de la Compagnie | rue secondaire | 27,8 m, au bout ouest | 14,0 m, à l'angle de la place | 19 m | 1 m |
| rue de la Compagnie, le long de la place | rue secondaire | 19,0 m | 16,3 m, sous la porte latérale du hall | 12 m | 8 m |
| rue du Terminus | rue principale | 22,7 m | 16,1 m, au bord est de la zone | 45 m | 6 m |
| rue de la Lampisterie | rue commerçante | 21,6 m | 13,2 m, à la sortie de la place | 21 m | 2 m |
| rue des Aiguilleurs | rue secondaire | 26,1 m | 16,4 m, face nord dos à la caméra | 48 m | 12 m |
| rue des Voyageurs | rue secondaire | 26,3 m | 14,5 m | 28 m | 2 m |
| rue de l'Horloge | rue secondaire | 18,1 m | 12,8 m | 9 m | 4 m |
| boulevard (contre-allée, trottoir ouest) | boulevard | 32,1 m | 16,6 m, entre deux tilleuls | 60 m | 4 m |
| quai 9 | quai de gare | 26,0 m | 13,5 m, contre le hall | 53 m | 7 m |
| hall | hall | 28,4 m | 13,4 m | 24 m | 0 m |
| cour de la loge | cour | 23,3 m | 10,8 m | 60 m | 0 m |

Lecture: les trajets sans rencontre tombent tous sous leur seuil (1.3). Les plus grands vides restent au-dessus, à des endroits qui s'expliquent: allées de foule laissées libres exprès (R = 0 de jour dans la mesure réelle), faces dos à la caméra dont les portes d'immeuble (une tous les 18 m, plan 8 bis) ne sont pas encore posées, bords de zone. C'est ce que la mesure du script, avec ces trois couches, doit trancher (CA-H18); si un vide reste, on le comble par un élément du catalogue ou on l'écrit en vide voulu.

## 4. Les vides voulus, et les pièges

### 4.1 Vides voulus (chacun déclaré `vide-voulu` avec sa raison)

| Vide | Raison |
|---|---|
| Le quai 9 bis, hors pigeons, avis et horloge | « Personne n'y passe » (HF/03): c'est la coulisse de la Petite Ligne; son calme fait éclater la rame de la voie 9 à 4 m (HF/10, section 2) |
| Le flot de sortie du porche: x 117 à 126, y 330 à 354 (9 m sur 24), prolongé par l'allée du terre-plein x 119 à 123, y 354 à 384 | toute la foule de la gare sort par là: 9 m libres du porche à la place, sans rien au milieu. Il est borné: colonne (114,5; 340,5) et plan de la place (117,5; 350,5) à l'ouest, étal de tourtes (127,5; 332,5) et poteau de direction (127,5; 338,5) à l'est. De jour, les passants le remplissent; la nuit il se vide |
| L'allée des guichets, x 139 à 144, y 333 à 340 | on entre et on sort par la porte de l'aile est avec ses bagages; bornée par les deux voitures de la dépose, les candélabres et la marquise; la foule des guichets l'emprunte |
| Le carrefour du boulevard et de la rue du Terminus, x 191 à 205, y 416 à 428 | un croisement reste dégagé: les voitures y tournent, on traverse; borné par les pointes du terre-plein et leurs candélabres (y 413,5 et 428,5) |
| Les bandes de sol que les façades nord et est cachent à la caméra: rive sud des rues de la Compagnie, de l'Horloge, des Voyageurs et du Terminus, rive ouest des rues des Aiguilleurs et de la Lampisterie, rive ouest de la contre-allée du Buffet et du boulevard nord, rive sud du quai 9 (y 314 à 316), ruelle entre la maison des Tramways et l'atelier du dépôt | ce que l'on y poserait ne se verrait pas (1.2, règle 5): on remplit la rive vue **Retiré le 2026-12-30** (relecture VH03): le jeu efface l'immeuble dès qu'un joueur y marche, il voit donc le trottoir nu. Ces rives se remplissent. |
| Les couloirs de foule et les allées de porte | la foule les remplit de jour; les encombrer cacherait les joueurs (CA-H13) et bloquerait le flot; de nuit, ils se vident: c'est l'heure |
| La chaussée du tram (boulevard, rue des Tramways, rue Neuve) | le tram passe; rien n'y est posé, rien n'y compte |
| L'emprise des voies | on ne marche pas sur les voies (grille de la Compagnie); on les regarde depuis les grilles |
| La cour g-aiguilleurs-o | cour privée d'un immeuble bourgeois, porte grillagée: on la voit, on n'y entre pas; elle est au bord ouest, loin des flux, et une cour ouverte de plus diluerait la cour de la loge |
| La cour du siège | **Retirée le 2026-12-30**: « cachée par sa façade » n'est pas une raison (relecture VH03). Le lieu de scène reste (compter ses pas, étape `fenetre-en-trop`); son vide se mesure |
| La ville après 23 h | la ville dort peu à peu: la brasserie et l'étal de tourtes jusqu'à 23 h, le café jusqu'à 1 h, puis les feux et leurs veilleurs, la buvette à 5 h; réverbères, fenêtres éclairées, l'autorail de 5 h 12, l'arroseuse de 4 h; le vide nocturne fait le contraste avec la pointe (C5: rapport pointe sur nuit de 5 au moins) |
| Le passage sous les voies (85 m sur 5 m) | un souterrain se traverse: deux affiches de la Compagnie (E28) et un escalier par quai suffisent; son écho est son intérêt |

### 4.2 Pièges à éviter

1. **Le remplissage sans usage.** Une caisse, un tonneau, un banc qui ne servent à rien remplissent le plan et vident le jeu. Parade: un élément sans `pourquoi` ni `densite` ne compte pas et le contrôle le signale; on compte des usages, pas des objets. Le réverbère ne compte pas, la colonne d'affichage compte parce qu'on la lit.
2. **Le bruit visuel qui cache les deux joueurs.** Parade: plafond de bruit par cadre (1.3); les éléments animés hors foule sont petits et lents (pigeons, linge), jamais de la couleur d'un profil Duo ni rouge de store (HF/10, piège 3); les chaussées et allées restent calmes; CA-H13 se rejoue avec tout le catalogue posé (CA-H26).
3. **Le coût par pixel sur le graphique intégré.** Ce qu'on ajoute est petit à l'écran et opaque. Règles: aucun matériau transparent ni décalque additif pour le catalogue (affiches, vitrines et ardoises peintes dans la texture); pigeons, moineaux et linge en instances animées par texture de sommets (HF/10, ruse 5), un appel par famille; mobilier par atlas de famille; les lumières de nuit des éléments par la carte de lumière par tuile si elle est retenue, sinon par l'émission de leur texture; aucun effet plein écran (HF/10, piège 4). La densité se paie en appels et en sommets, jamais en pixels redessinés.
4. **La ville qui radote.** Mêmes textes, même pièce au même endroit chaque jour: on cesse de regarder. Parade: variantes tournantes (`read`), points de chute tirés, vitrines qui changent à la saison, figures qui disent l'heure.
5. **La ferme à pièces.** Ramasser, rapporter, jouer de la musique toute la journée pour l'argent tuerait l'économie de la ville. Parade: plafonds par jour (2.2); la rue rapporte moins qu'un petit métier.
6. **L'éparpillement des invites.** Dix bulles d'action à l'écran: plus personne ne sait quoi faire. Parade: deux cibles d'INTERAGIR jamais à moins de 1,5 m; la bulle ne montre que la plus proche.
7. **L'attente subie.** Attendre un tram seul en temps accéléré imposerait l'heure à l'autre joueur. Parade: `wait` n'accélère que si les deux attendent.

## 5. Critères d'acceptation à ajouter au bloc CA-H

- **CA-H17** (grille de densité): sur la zone H1, le script du plan calcule pour chaque type d'endroit, à 8 h 15, 12 h 15, 15 h, 18 h et 22 h, la part des centres (grille de 2 m) qui tiennent les minimums de VOIR, FAIRE et INTERAGIR du tableau 1.3 (nuit: règle de 1.3); réussite: 95 % au moins à chaque heure de jour pour chaque type, et 100 % des cadres des points de vue V1 à V5 de l'arrivée (`python3 -I plan/dessiner_plan.py`, tableau `genere:densite-cadres`; même contrôle sur les données du lieu).
- **CA-H18** (plus grand vide): avec la définition de 1.4 (couloirs de foule actifs comptés, occultation comprise), aux mêmes heures, le plus grand vide de chaque type tient sous le seuil de 1.3, et la surface creuse (cellules à plus de 6,6 m de tout élément actif) est de 0 m² hors des vides voulus; chaque vide voulu a un champ `raison` non vide (test de données et carte de chaleur des vides jointe au rapport).
- **CA-H19** (marche sans rencontre): sur toutes les arêtes du graphe à pied de H1, le plus long trajet sans rencontre (1.4) tient sous le seuil du type traversé, aux cinq heures mesurées (de jour pour les seuils, de nuit sur les places seulement).
- **CA-H20** (usage et retour): tout élément compté dans la densité a un `pourquoi` non vide, un bloc `densite` (ou la valeur déduite de ses briques) et, s'il a un horaire, une référence d'horaire existante; un meuble sans brique compte 0; chaque brique nouvelle (`read`, `listen`, `feed`, `wait`, `browse`) a son retour visuel et sonore déclaré (`retour-de-geste`) (test de données).
- **CA-H21** (plafond de bruit): aucun cadre de H1 ne dépasse 12 VOIR statiques hors foule ni 3 éléments animés hors foule et véhicules; aucune paire de cibles d'INTERAGIR à moins de 1,5 m; aucun objet à moins de 1 m du bord d'un couloir de foule ou d'une allée de porte (contrôle du plan et `pnpm coherence hautefonte`).
- **CA-H22** (gabarit): un élément factice ajouté par le test (une colonne d'essai avec la brique `read` et trois variantes) apparaît en jeu, se lit, et est compté par la mesure de densité sans aucun changement de code (test de gabarit court, règle des gabarits).
- **CA-H23** (économie de la rue): tout élément du catalogue qui rapporte de l'argent a un plafond par jour en données; la somme des plafonds de la rue ne dépasse pas le gain moyen d'un service de Midi pile pour un duo (au plus 10 € par jour, 2.2), et la simulation d'économie relancée (CA-H11) l'inclut sans sortir des fourchettes de 4.6 (test de données et script).
- **CA-H24** (attendre à deux): avec la brique `wait`, l'heure ne s'accélère que lorsque les deux joueurs attendent le même événement; un joueur seul attend en temps réel et l'autre ne voit aucun saut d'heure (test réseau court, deux robots).
- **CA-H25** (renouvellement): chaque élément `read` a au moins 7 variantes et une règle de rotation; les deux joueurs lisent la même variante le même jour; sur 14 jours simulés, aucune pièce au caniveau ni aucun objet perdu ne réapparaît deux jours de suite au même point de chute (test de données, graine fixe).
- **CA-H26** (lisibilité et coût avec la densité): le protocole de CA-H13 est rejoué place de la Gare à 12 h 15 et dans la rue de la Lampisterie avec tous les éléments du prototype posés: 5 sur 5; aucun élément du catalogue n'emploie un matériau transparent ni un décalque additif (contrôle du manifeste des décors), et la part de l'écran redessinée en transparence sur la capture de la place ne dépasse pas celle d'avant la pose (calque de l'Atelier); à 30 images par seconde place de la Gare au F9 (à tester chez le client, comme CA-H09).

## 6. Annexe: le script d'estimation

L'estimation de 3.3 vient d'un script de simulation court, hors du dépôt (il n'est pas la mesure de CA-H17 à CA-H19, qui sera écrite dans `dessiner_plan.py`): il lit `mobilier.json`, `reperes.json` et `batiments.json` de la source du lieu, ajoute les intentions de 3.2, puis calcule, sur une grille de 1 m dans le rectangle de chaque endroit (cellules sous un bâtiment exclues), la distance à l'élément le plus proche (plus grand vide) et, le long de l'axe de chaque rue, la plus longue suite de mètres sans élément à 4 m du trottoir (trajet sans rencontre). Ses limites sont dites en 3.3.

## 7. Questions pour le client et le manager

1. **Les cinq briques nouvelles** (`read`, `listen`, `feed`, `wait`, `browse`). Recommandation: les produire avec le prototype; elles sont petites, servent aussi Aubrune (affiches, vitrine de l'épicerie, pigeons de la halte) et Combe-Veilleuse, et elles évitent de bricoler chaque objet de ville.
2. **La cour de la Cité** est à moitié hors du lieu H1 (y 439 à 460 pour un lieu qui s'arrête à 448). Recommandation: étendre le lieu de 24 m vers le sud au droit de la Cité, plutôt que de faire de sa cour un intérieur: c'est la cour des gardes, on y passe tous les jours.
3. **Attendre à deux accélère l'heure** (comme dormir à deux). Recommandation: oui, seulement si les deux attendent; sinon l'attente d'un tram de 12 minutes de jeu (25 s réelles) se fait en temps réel, ce qui reste court.
4. **Les seuils de la grille** sont des valeurs de départ. Recommandation: les recaler sur les captures de la rue témoin et sur une soirée de jeu du client, comme les huit signaux de 6.5 (M2).
5. **Les vides voulus** de 4.1 (quai 9 bis calme, cour fermée, ville après 23 h). Recommandation: les garder; ils donnent du relief au reste et chacun a sa raison écrite.

## 8. Seconde passe posée (H0q, 2026-12-27)

Source: `plan/dessiner_plan.py` (`POSES_DENSITE`, `DEPOT_CORPS`, `BD_AXE`, `PASSAGE_9BIS`), un « pourquoi » par pose. Captures: `../captures/2026-12-27-hautefonte-h0q/`, puis `../captures/2026-12-27-hautefonte-h0u/`.

- **Parvis est**: la dépose. Deux voitures en file, tête vers le porche, bagages des porteurs entre elles et la marquise, deux candélabres de part et d'autre du passage des guichets; un îlot d'ombre (tilleul sur sa grille, borne-fontaine, deux bancs); la marchande de tourtes à droite du porche, le tableau des départs à gauche. Un couloir de foule « guichets » le traverse (`foule.json`).
- **Boulevard**: un terre-plein de 4 m à bordure (x 197 à 201) entre la file ouest (6 m) et la file est (4 m, puis la Ceinture), coupé par les traversées et la rue du Terminus: marché, repos et borne-fontaine, matériaux du chantier Belair, quatre candélabres, trois tilleuls. Au nord, la station de voitures le long du trottoir de la rampe, dont le mur montre des voûtes et non plus des vitrines. Les nœuds du boulevard sont à l'axe de la file ouest (x 194) et la traversée de l'arrêt se fait en deux temps (`foule.json` suit).
- **Dépôt des trams**: un atelier et trois halles de brique à pignon, une porte cochère et une voie par halle; bâti de leviers qui commande les trois aiguilles, établi de l'atelier, bidon d'huile, cales de roue, pile de traverses, tableau de service, lanternes; butoir au bout de la voie de la Rapide, avant la traversée des piétons.
- **Histoire**: passage de 14,5 m dans la grille du quai 9 bis devant l'autorail (on voit la voiture à quai, on ne va pas sur la voie); guichet du kiosque au sud, face à la caméra, avec sa tablette et la place de Nanou derrière (point `kiosque`); consigne à la tête du quai 9, contre la grille nord que la caméra voit: chariot, enseigne, casiers, comptoir (`guichet-d-accueil`, personne ne le tient encore), bagages enregistrés, balance, malle commune (point `consigne` devant elle); en face, banc, tarifs et candélabre. Le guichet de Nanou est aussi un `guichet-d-accueil`: on lui parle depuis le côté du public.
- **Rues**: voitures à l'arrêt sur la rive vue (Lampisterie, Compagnie, Aiguilleurs, Voyageurs, Terminus, contre-allée). **Quai 9**: bancs de quai, buvette. **Cour de la loge**: table des voisins, banc des joueurs, ardoise de lessive.
- **Meubles à actions**: lire (manchette à côté du guichet du kiosque, colonnes), attendre (six bancs de quai côté voie, abri de l'arrêt).

- **Nourrir**: quatre coins de pigeons (parvis, place, marché, quai 9 sous le viaduc).

- **Chiner**: trois `etal-des-quatre-saisons` (la marchande de la place, deux places au marché du terre-plein), un mètre libre derrière chacun pour qui le tient.
- **Vitrines** (`COMMERCES_IMMEUBLES`): café à la brasserie et au Buffet, boulangerie et ses voisines rue du Terminus, horlogerie à l'angle de la Cité, librairie rue du Terminus sud; rue de la Lampisterie, librairie, lampisterie derrière son étal, chapellerie et mercerie à l'ouest, tabac à l'est. Le café de la Lampisterie et celui des Employés se déclarent eux aussi sur leurs immeubles (ils se déduisaient de leurs terrasses, et le changement de guéridons les avait effacés). Contrôle: `tests/vitrines-hautefonte.test.ts`. Les terrasses gardent leurs heures par défaut (7 h à 23 h, celles de la brasserie).

### Mesure avant et après (section 13 du script, inchangée)

**Ce que la mesure voit, et ne voit pas.** Une devanture compte 1 VOIR, une tous les 6,5 m, sur les seules faces sud et ouest des rues commerçantes, brasserie exclue; le script la tient encore pour « en attente », que la vitrine soit garnie ou non. Une terrasse compte 1 INTERAGIR par chaise; ses tables et ses clients assis ne comptent pas. Les étals, guichets, pigeons, manchette et décors du dépôt et de la consigne ne comptent pas non plus (briques `browse`, `desk`, `feed`, `read`, ou aucune): les poser n'a pas fait bouger les chiffres.

Dépassements: **23 avant, 17 après** (six sont la part des cadres, un par type). Dans le tableau, 12 h 15; « creux vu » compte les cases à plus de 6,6 m de tout élément que la caméra voit au sol (fonction `masque` du plan; calcul à part, hors du contrôle).

| Zone | Dépassements | Plus grand vide | Creux, total | Creux vu | Trajet sans rencontre |
|---|---|---|---|---|---|
| place et parvis | 4, 3 | 11,2 m, 7,1 m | 171 m², 12 m² | 34 m², 10 m² | 20 m, 5 m |
| boulevard | 4, 3 | 20,2 m, 12,5 m | 1 098 m², 447 m² | 610 m², 191 m² | 121 m, 15 m |
| rue commerçante | 4, 3 | 12,0 m, 11,0 m | 23 m², 18 m² | 1 m², 1 m² | 10 m, 8 m |
| rues secondaires | 4, 4 | 22,7 m, 15,8 m | 2 479 m², 1 779 m² | 508 m², 183 m² | 80 m, 47 m |
| cour de la loge | 3, 1 | 9,6 m, 6,6 m | 119 m², 0 m² | 22 m², 0 m² | 15 m, 3 m |
| hall et quai 9 | 4, 3 | 13,0 m, 12,8 m | 190 m², 98 m² | 54 m², 6 m² | 29 m, 17 m |

Ce qui reste: sur la place, quatre cases de creux, un vide de 8,1 m à 22 h (seuil 8) et la part des cadres; ailleurs les plus grands vides tombent sur les rives cachées et le carrefour (4.1), que la mesure compte encore puisqu'elle ne modélise pas l'occultation. La part des cadres qui tiennent les trois minimums reste basse (0 à 18 %): il manque surtout VOIR, donc figures et véhicules en marche.

### Réserve et relevé du 2026-12-29

**Réserve sur les tableaux de `plan.md`, 5.5 (2026-12-29).** La mesure ne se modifie pas sans l'accord du client.

- **Le tableau brut vient de baisser à tort** (place 7 % puis 0 %, rue secondaire 26 % puis 14 %, 15 dépassements puis 22), alors que la ville répond mieux. La mesure compte par nom de type et ne connaît pas la brique « lire »: les panneaux, ardoises et poteaux qui se lisent maintenant ont des types neufs (le texte d'un avis est dans sa fiche, pas sur l'objet posé), donc elle ne les voit plus.
- **La colonne à lire est « ce qui répond »**: seulement les objets présents à cette heure dont une brique répond, commerces à leurs heures, avec les valeurs du jeu (`src/simulation/rue/densite.ts`) et les seuils du cahier. Le calcul par briques compte comme muets les quatre panneaux du tram: ils ouvrent l'horaire par le tramway (`tramway/gare.json`, `boards`).
- **Refaire ces tableaux**: colonne « tableau », `python3 -I plan/dessiner_plan.py --prototype` (repris de `plan.md`, 5.5); toutes les autres, et les deux relevés qui suivent, `python3 -I plan/mesurer_reponse.py`, qui les écrit ici. « Sans les feux » retire les braseros de nuit, « à l'heure vraie » ne garde que ce qui est présent un mardi à cette heure: la mesure, elle, ne lit pas les heures.

<!-- genere:reponse-parts -->

| Part des centres qui tiennent | 8 h 15: tableau | 8 h 15: sans les feux | 8 h 15: à l'heure vraie | 8 h 15: ce qui répond | 22 h: tableau | 22 h: sans les feux | 22 h: à l'heure vraie | 22 h: ce qui répond |
|---|---|---|---|---|---|---|---|---|
| place | 0 % | 0 % | 0 % | 2 % | 6 % | 1 % | 0 % | 10 % |
| boulevard | 5 % | 4 % | 4 % | 7 % | 12 % | 6 % | 5 % | 3 % |
| rue commerçante | 8 % | 7 % | 7 % | 2 % | 30 % | 25 % | 11 % | 10 % |
| rue secondaire | 17 % | 16 % | 16 % | 19 % | 32 % | 30 % | 28 % | 24 % |
| cour d'îlot | 0 % | 0 % | 0 % | 0 % | 17 % | 6 % | 17 % | 6 % |
| hall et quai de gare | 1 % | 0 % | 0 % | 10 % | 1 % | 0 % | 0 % | 34 % |

<!-- fin:reponse-parts -->

<!-- genere:reponse-muets -->

Cibles que la mesure note « interagir » et dont la fiche n'a aucune brique: **7 sur 217** (panneau-d-affichage, point-histoire, pot-de-fleurs, poteau-indicateur).

<!-- fin:reponse-muets -->

Les dépassements, réels ou voulus, un par un: `plan.md`, 5.5.

**La rue commerçante, à l'heure vraie.** Moyenne par cadre, en ne comptant que ce qui répond à la touche, foule non comptée (seuils: VOIR 6, FAIRE 2, INTERAGIR 5):

<!-- genere:reponse-cadres -->

| Heure | VOIR | FAIRE | INTERAGIR |
|---|---|---|---|
| 8 h 15 | 1,4 | 2,2 | 4,4 |
| 12 h 15 | 1,4 | 2,3 | 4,5 |
| 22 h | 1,4 | 1,3 | 3,5 |

<!-- fin:reponse-cadres -->

Au 28 décembre, avant l'ouverture des commerces, un cadre de cette rue offrait en moyenne 0,4 chose à faire et 1,4 à toucher. Elle ne tient toujours pas ses seuils de jour. Le tabac et la librairie n'ont rien à vendre qui existe: leur ardoise et leur présentoir se lisent, et l'ardoise renvoie chez Nanou.

**Rue du Terminus, de la Cité au boulevard.** La rive nord, vue, a une voiture à l'arrêt (172; 417,2), les cagettes de l'épicier (168,5; 413,5) et la table aux vieux journaux, qui se lit de 8 h à 19 h (173; 413,5). Le trottoir sud et la moitié sud de la chaussée restent vides exprès: les façades du sud les cachent à la caméra (4.1).

## 9. La métropole répond (2026-12-29)

Commerces ouverts sur des emplacements déjà posés, chacun avec une fiche et une personne. Le nœud `poste-*` du plan dit où elle se tient.

| Commerce | Où, et pourquoi là | Heures | Vend |
|---|---|---|---|
| Lampisterie Quinquet, Isidore | étal (114,5; 401) devant sa vitrine; assis à côté, faute de place derrière | 9 h à 19 h 45 | lampe à pétrole 18 €, lampe de table 16 €, ficelle |
| Café de la Lampisterie, Suzon | zinc (127,5; 396,5) au coin de la rue des Voyageurs, au bout de ses tables | 7 h à 1 h | thé 0,60 €, tartine, tarte |
| Boulangerie du Terminus, Eustache | étal (70,5; 413,5) contre sa vitrine | 6 h 30 à 20 h | pain 1,40 €, tarte, corbeille |
| Marché du terre-plein, Marin | charrette (199,5; 375) le matin, (199,5; 386) dès 13 h | 7 h à 19 h, dimanche 13 h | pomme, poireau, œuf, tomate en saison |
| Tourtes de Paulette | parvis (129,5; 332,5), puis Lampisterie (127,5; 409,5) | 11 h à 18 h 15, 19 h à 23 h | tourte 13 € (deux par semaine, comme à Aubrune une), pain perdu, pomme cuite |
| Buvette du quai 9, Raoul | comptoir (143; 304,5) entre deux bancs | 5 h à 10 h, 17 h à 20 h | thé, sandwich, pomme |

- **Pain et pigeons**: le pain d'Eustache nourrit les cinq postes à pigeons.
- **Caisse à fouiller** de la mercerie (114,5; 391,5): une fois par jour, de la ficelle, du fil, rarement une vieille pièce.
- **Feux**: on s'y réchauffe (un peu de repos, chacun son tour ou à deux). Trois sur dix ont quelqu'un: Bastien au parvis (19 h à 23 h 30), Honoré rue de la Lampisterie (19 h à 21 h 10) puis au marché (21 h 55 à 5 h), Yvonne à la Cité (21 h à 5 h).
- **Rames vraies** au quai 9: 6 h 39, 12 h 15, 17 h 51. Les bancs, les tableaux et les affiches disent ces trois heures et rien d'autre.
- **Fiacres**: une réplique du cocher, resté au chaud dans la caisse.
- **À faire plus tard**: le texte par objet posé (la brique `read` le prend dans la fiche du type); la terrasse du café se vide à 23 h avec toutes les autres, la foule n'a qu'une heure de fermeture pour le lieu.

**La nuit, ce qui reste vide et pourquoi.** De 1 h à 5 h, aucun commerce: le café a fermé, la buvette ouvre à 5 h. On trouve encore sept feux où se réchauffer (six après 3 h), deux veilleurs à qui parler, le dortoir gratuit et tout ce qui se lit. La ville dort, et ce creux fait la pointe du matin.
