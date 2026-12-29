# Les quilles de la Halte: le mini-jeu du café d'Aubrune

Rédaction: game-designer, 2026-12-04 (point 3.6 de `plan-fin-aubrune.md`). Conventions reprises de `peche.md`, `cuisine.md`, `economie-aubrune.md` et de la fiche `commerces/cafe-de-la-halte.json`. Chiffres simulés par script (Monte-Carlo, 3 000 à 5 000 parties par profil), à recaler après la première séance du client.

## 1. Pitch

Sur l'herbe d'en face du café, neuf quilles peintes en cheminots attendent une boule de buis: on les couche en six boules, et le chef de gare au chapeau rouge vaut gros si on le touche en premier. À deux, l'un lance pendant que l'autre, accroupi derrière, voit où la planche tordue va emmener la boule et le lui dit.

## 2. Où et quand

- **Lieu**: la bande d'herbe au sud de la Grand-Route, en face de la porte du café (repère `quilles` du plan, x 254, y 110,5; le café et sa « terrasse et jeu de quilles au sud » sont déjà prévus dans `batiments.json`). La salle du café (6 x 5 m, pleine de tables) ne peut pas recevoir une piste de 5 m: c'est dehors.
- **Planche**: de x 255,6 (ligne de lancer, à l'est) à x 250,2 (butée, à l'ouest), axe y 112,0; planche de 1 m de large, une rigole d'herbe de 0,2 m de chaque côté (y 111,3 à 112,7), dans la bande d'herbe qui va de y 111,0 (bord de route) à y 113,0 (jardins). On lance vers l'ouest: le pignon aveugle de Lucie (x 249) sert de fond, la route et la boîte aux lettres restent libres. Images examinées: dessus à l'échelle (cible 254,109, 22 m) et vue tournée vers l'ouest (lacet 270°, plongée 30°, 9 m): toute la piste est visible, rien ne la masque; vue vers l'est (lacet 90°), le toit de Lucie cache le lanceur, d'où le choix du sens.
- **Mobilier**: le tonneau existant (`tonneau-cafe`, x 256,5, y 111,5, « au bout du jeu de quilles ») porte le plateau des boules et le tronc: c'est là qu'on lance une partie. L'ardoise des quilles est clouée sur deux poteaux juste derrière la butée (x 250,0, face à l'est): le lanceur lit le record depuis sa ligne, comme le tableau au bout d'une allée.
- **Qui tient le jeu**: Colette. Sa planche est ouverte de 10 h à 21 h (après le service du matin, jusqu'à la lanterne), seulement quand elle tient son comptoir (activité `tenir-le-cafe`: fermé les jours de fête) et sans pluie, orage ni neige (« la planche est bâchée »). Débloquée avec le café (`aubrune.acte2.train`).
- **Le tronc**: chaque matin à 6 h, Colette y met 10 € de lots. Les mises y entrent, les lots en sortent; vide, on joue « pour l'honneur », sans mise ni lot. Le plafond du jour est donc visible et vrai.

## 3. Déroulé d'une partie (à deux; seul, même chose sans échange de rôles)

| Temps | Joueur A | Joueur B |
|---|---|---|
| 0 à 1 s | Espace au tonneau: « Jouer aux quilles (2 €) »; 1 € quitte chaque bourse (pièce dans le tronc), la caméra glisse (0,6 s) vers la planche, Colette parle depuis sa porte | à moins de 6 m, bulle « Rejoindre (Espace) », 6 s pour accepter (le décompte affiché s'arrête à 0), puis 1,5 s de grâce côté hôte (`inviteGraceSeconds`) pour l'écran en retard de l'invité: une acceptation reçue pendant la grâce compte, A ne lance pas avant; sinon A joue seul |
| 1 s | A lance la boule 1: il vise et choisit l'effet (2 à 4 s) | B guette: il voit la trace de la boule, la commente, annonce une quille (clic) |
| 4 à 8 s | A tient Espace, la jauge monte et redescend (0,5 à 1,6 s), il lâche; la boule roule (1,6 à 3,5 s), les quilles tombent (0,8 s), points en l'air | la trace suit la jauge en direct: B peut crier « lâche ! », puis voit si sa quille annoncée est la première touchée |
| 8 à 50 s | le relevoir redresse les quilles (0,4 s), A et B échangent leur place d'un pas; boules 2 à 6, rôles alternés | B lance les boules 2, 4 et 6 |
| 50 à 54 s | carte de fin: total, lot, record; Colette ou un habitué commente; la caméra revient | pareil |

Une boule dure de 6,5 à 8,5 s, une partie de 46 à 58 s. Pas de chronomètre: on prend son temps (accessibilité). Le guetteur n'attend jamais: il guide, annonce, puis regarde la boule qu'il a aidée à viser.

## 4. Contrôles (actions du manifeste, touches par `KeyboardEvent.code`, libellés selon la disposition)

| Geste | Clavier (code) | Souris |
|---|---|---|
| Viser (angle de -5° à +5°, 4° par s tenu, pas de 0,1°) | `left` KeyA, `right` KeyD (Q et D en AZERTY) | glisser à gauche ou à droite |
| Effet (-2 à +2, un cran par appui) | `camera-left` KeyQ, `camera-right` KeyE (A et E en AZERTY) | molette |
| Doser et lancer (tenir, lâcher) | `act` Space | bouton gauche tenu |
| Annoncer une quille (guetteur, ou lanceur seul), ou aucune | `up` KeyW, `down` KeyS (Z et S en AZERTY) pour passer de l'une à l'autre | clic sur la quille |
| Quitter la partie | `back` Backspace | bouton de fermeture |

Échap reste la pause de Duo. Pendant la partie, l'interface prend le clavier (`capturing()`): ni marche, ni zoom, ni rotation de caméra. Le personnage ne bouge pas; la planche ne bloque pas la marche hors partie (5 cm de haut), seuls la butée et les poteaux de l'ardoise sont solides.

## 5. Règles et score

- **La planche** penche un peu, différemment à chaque partie: c'est le **pli** (sept crans, de « fort à gauche » à « fort à droite », tiré par l'hôte). Le lanceur voit le cran sur un petit niveau à bulle; le guetteur, lui, voit la trace.
- **Points d'une boule**: 1 par quille couchée. **Grand train** (les neuf): +3. **Le Départ** (la boule touche le chef de gare, quille 5, avant toute autre): +10, quilles couchées en plus. **Quille annoncée** (une des six quilles de côté, 2, 3, 4, 6, 7 ou 8, annoncée avant le lâcher): +3 si la boule la touche en premier. Rien n'est jamais retiré.
- **Boules nulles**: dans la rigole (0), trop molle (s'arrête avant les quilles, 0), trop forte (jauge au-dessus de 0,9: elle saute au joint de la planche et file dans l'herbe, 0).
- **Partie**: 6 boules, total additionné. À deux, A lance les boules 1, 3, 5 et B les boules 2, 4, 6; le premier lanceur est celui qui a payé au tonneau. **Lot** selon le total: 24 et plus, 2 €; 36 et plus, 4 €; 46 et plus, 6 €. Moins de 24: partie « ratée », la mise reste au tronc. Le tronc paie ce qu'il a, jamais plus.
- **Égalités et cas limites**: un total égal au record ne le bat pas. Une partie quittée avant la première boule rend la mise; après, elle se compte avec les boules jouées. Si l'autre quitte, celui qui reste lance les boules restantes; le lot se partage quand même à moitié (centime impair au premier lanceur). Une annonce ne vaut que pour la boule suivante, puis s'efface: si le guetteur part, son annonce part avec lui; si le lanceur part, celle du guetteur tient pour la boule qu'il lance alors lui-même. Sans 1 € dans une bourse, le premier lanceur paie les 2 €; sans 2 € non plus, pas de partie (sauf tronc vide).
- **Pause et coupure**: l'état de la partie vit chez l'hôte et s'arrête avec les pas (règle par défaut de `reconnexion-activites.md`). Espace tenu est relâché à la pause: la jauge retombe sans lancer. Une boule déjà lâchée a son résultat fixé: elle finit de rouler à la reprise.

## 6. Modèle de calcul (déterministe, sans moteur physique)

Repère de la planche: `u` le long de la piste (0 à la ligne de lancer, butée à 5,4 m), `v` à droite du lanceur (bord à ±0,5 m). Monde: x = 255,6 - u, y = 112,0 - v. Quilles en losange, côté de 0,32 m (pas de 0,226 m en `u` et en `v`), pointe vers le lanceur: 1 (4,500; 0), 2 (4,726; -0,226), 3 (4,726; +0,226), 4 (4,953; -0,453), 5 chef de gare (4,953; 0), 6 (4,953; +0,453), 7 (5,179; -0,226), 8 (5,179; +0,226), 9 (5,405; 0). Quille: rayon 0,045 m, hauteur 0,35 m. Boule: rayon 0,07 m (la somme 0,115 m dépasse le demi-écart entre deux files, 0,113 m: aucune boule ne traverse le losange sans rien toucher).

1. **Départ**: vitesse s0 = 1,6 + 2,8 x force (force de 0 à 1, au millième), direction = angle visé (positif vers la droite du lanceur, comme l'effet positif et le pli positif). Position (0; 0).
2. **Pas fixe de 0,01 s** (800 pas au plus, vitesse mise à jour puis position). Accélération: freinage 0,55 m/s² opposé à la vitesse, plus une poussée latérale `a = pli + 0,05 x effet x 2 / max(vitesse; 0,6)`. Le pli vaut 0,04 m/s² par cran (-3 à +3, poids 1, 2, 2, 2, 2, 2, 1). L'effet mord donc surtout en fin de course, quand la boule ralentit: une boule douce tourne beaucoup, une boule franche presque pas.
3. **Fin de course**: |v| > 0,5 (rigole, boule nulle), vitesse < 0,25 m/s, ou u > 5,4 (butée).
4. **Contact**: à chaque pas, quilles prises dans l'ordre 1 à 9; une quille pas encore touchée par la boule et à moins de 0,115 m est touchée. Normale `n` (de la boule vers la quille), énergie `E = vitesse x (0,5 + 0,5 x max(0; n·direction))`. Si E ≥ 0,45, la quille tombe dans la direction `0,6 n + 0,4 direction` (normalisée); sinon elle branle et reste debout. La boule perd 35 % de sa vitesse selon `n`, puis 10 % de sa vitesse.
5. **Chaîne**: une quille qui tombe avec l'énergie E renverse chaque quille debout à moins de 0,44 m dont la direction est dans un cône de demi-angle `20° + 30° x min(1; E / 1,5)` autour de sa chute, des plus proches aux plus lointaines (égalité: plus petit numéro). Chaque quille ainsi renversée a l'énergie 0,8 E (s'arrête sous 0,45) et tombe dans la direction `0,5 chute + 0,5 axe vers elle`. Parcours en profondeur.
6. **Calcul**: seulement + - x / et racine carrée en double précision (pas de `Math.hypot`); le cosinus et le sinus de l'angle visé sont pris dans une table de 101 valeurs. L'hôte calcule, le résultat fait foi.

**Ce qui fait une bonne boule**: plein centre et franche (force 0,7 et plus, angle 0°): les neuf. Un peu à côté (±0,8° à ±1,2°): la poche, 6 ou 7 quilles même à force douce. Le Départ: boule douce (0,3 à 0,45) partie large d'un côté (±3,3° à ±4,9°) avec l'effet de l'autre côté, qui se glisse entre la 1 et le second rang: fenêtre étroite, coup rare (4 % des essais d'un joueur appliqué qui le vise, simulé). **Mauvaise boule**: pli oublié (la boule finit dans la rigole ou sur une quille de côté, 1 à 3 quilles), trop molle, trop forte. Cas de référence (pli 0 sauf mention): 0°, effet 0, force 0,7: les neuf; +1,0°, 0,7: 1, 2, 3, 4, 6, 8, 9; pli +2 crans, 0°, 0,7: six quilles; pli +2, -1,0°, 0,7: les neuf; +4,0°, 0,7: 3, 5, 6, 7 (première touchée: 3); -3,4°, effet +2, force 0,42: Départ, 5, 7, 8, 9; force 0,2: rien.

## 7. À deux et seul

- **À deux, en équipe contre le record de la maison**: le lanceur sent (il vise, dose, lâche), le guetteur voit (la trace pointillée de la boule, calculée sur sa machine par le même modèle, à la force de 0,7 puis à la force de la jauge pendant qu'elle monte). Rien sur l'écran du lanceur ne remplace la parole du guetteur: « plus à gauche… encore… lâche ! ». Le guetteur choisit aussi la quille annoncée: viser la sûreté (+3) ou tenter le Grand train. Les rôles changent à chaque boule.
- **Seul**: le joueur voit le niveau à bulle mais pas la trace, et annonce lui-même sa quille (clic, ou Z et S). Même règle et même lot; le record seul a sa propre ligne sur l'ardoise. **Niveaux différents**: l'aide réglable du joueur qui lance (0, 25, 50 %) ralentit sa jauge d'autant (montée de 1,6 s, 2,0 s ou 2,4 s); elle n'est jamais montrée à l'autre. **Coup de pouce de Colette**: après trois parties ratées de suite (seul, ou à deux), elle propose « la planche du dimanche » (on peut refuser): pli divisé par deux et, seul, le premier mètre et demi de la trace visible, jusqu'à la prochaine partie à lot. Aucun geste ne demande de réagir en moins de 250 ms: la bande « franche » de la jauge (0,55 à 0,85) dure 480 ms au moins.

## 8. Économie (vérifiée contre `economie-aubrune.md`)

| Profil simulé | Total moyen | Lot net moyen par partie | Parties ratées | Record de la maison (54) par partie |
|---|---|---|---|---|
| Seul, débutant (pli ignoré, jauge imprécise) | 31,8 | +0,38 € | 7 % | 0 % |
| Seul, débutant, aide 50 % | 36,9 | +1,27 € | 0 % | 0,1 % |
| Seul, moyen | 44,4 | +2,71 € | 0 % | 1,3 % |
| À deux, débutant et moyen | 45,7 | +2,99 € | 0 % | 3,8 % |
| À deux, deux moyens (duo médian) | 47,3 | +3,36 € | 0 % | 6,0 % |

- **Plafond**: le tronc commence chaque jour à 10 €; tout ce que le duo gagne en plus de ses mises en sort, donc **10 € nets par jour au plus**, quel que soit le nombre de parties. Le duo médian vide le tronc en 3 parties (3 minutes environ). **Comparaison**: 10 € font 7,5 % du revenu journalier d'un duo médian à l'acte 3 (133,60 €), moins que les radis (22,80 €) et le cinquième de la pêche (48,40 €). À la minute, le duo médian gagne 3,70 € aux quilles contre 4,20 € à la pêche (48,40 € pour 38 % de 30 minutes): même sans plafond, les quilles ne rapportent pas mieux. Le pain de la journée (4,80 €) reste le repère: une bonne journée de quilles paie le pain et un plat du jour.
- **Record de la maison**: 54 (Firmin et Ambroise, été 1979, du temps où ils jouaient ensemble): 6 % par partie pour un duo médian, une à trois soirées. **Record seul**: 50, Colette (« Je gagne toujours », sa réplique actuelle). **Récompense unique**: le premier record de la maison battu donne la **quille d'honneur** (meuble posable, la quille du chef de gare avec un ruban), une seule fois par sauvegarde.

## 9. Textes

- **Objectif** (première partie, bandeau): « Couche les quilles en six boules. Le chef de gare au chapeau rouge, touché en premier, vaut dix de plus. » **Consignes**: lanceur: « Q D: viser · A E: effet · Espace: tenir pour doser, lâcher pour lancer »; guetteur: « Guide ta moitié, elle ne voit pas la trace. Clique une quille pour l'annoncer. »; seul: « La bulle dit où penche la planche. »; jauge: « Mou », « Doux », « Franc », « Elle saute ! »; bandeaux: « Grand train ! », « Le Départ ! », « Quille annoncée ! », « Dans la rigole », « Trop mou », « Elle a sauté »; tronc vide: « Le tronc sonne creux: pour l'honneur. »
- **Répliques** (une au plus par boule, sur un événement: lancement, 7 quilles et plus, Départ, rigole, saut, fin; l'habitant parle s'il est à moins de 12 m, sinon Colette, bulle à la porte du café):
  1. Colette, lancement à deux: « Un euro chacun, six boules à vous deux. Elle penche, aujourd'hui, ma planche. Écoutez-vous. »
  2. Colette, lancement seul: « Six boules. Et si tu fais mieux que moi, je l'écris à la craie. »
  3. Colette, Départ: « Le chef de gare tout seul ! Ça, ça s'arrose. »
  4. Colette, record battu: « J'efface Firmin et Ambroise. Ils vont faire une tête… La même, pour une fois. »
  5. Colette, rigole: « Dans l'herbe ! Elle voulait voir les jardins. »
  6. Jeanne, lancement: « Je parie une pomme que la prochaine finit dans la rigole. »
  7. Jeanne, 7 quilles et plus: « Bon. Je te dois une pomme. Je te la dois, hein. Je ne te la donne pas. »
  8. Firmin, saut: « Article 4 du règlement de la Halte: la boule roule. Une boule qui vole est un oiseau. »
  9. Lucie, boule franche sur la butée: « Ha ! Mon pignon a encore pris une quille. Visez les quilles, pas ma maison ! »
  10. Ambroise, fin sous le record: « Cinquante-quatre, en soixante-dix-neuf. Avec Firmin. Ne lui dites pas que je m'en souviens. »

## 10. Écran et HUD (caméra de la partie: lacet 270°, vers l'ouest, largeur 9 m, cible x 253,4, y 112,0; lanceur en bas, quilles en haut, ardoise au-dessus)

- **En haut**: au centre « Boule 3 / 6 · 17 points · Record 54 » (et « Seul 50 » en solo); à gauche le tronc (« Tronc: 8,00 € », mise payée, « Pour l'honneur » s'il est vide); à droite le niveau à bulle (0 à 3 crans, flèche et chiffre), chez le lanceur seulement en duo.
- **Dans le monde**: flèche de visée de 1 m au pied du lanceur; chez le guetteur, la trace pointillée jusqu'à l'arrêt de la boule; un fanion sur la quille annoncée (vu des deux, dès que la quille est debout; l'annonce et son retrait se lisent aussi dans la consigne); une quille touchée qui tient branle 0,5 s.
- **À droite du lanceur**: la jauge verticale à quatre bandes (gris « Mou », jaune « Doux », vert « Franc », rouge hachuré « Elle saute ! »: couleur et motif), l'effet dessous (flèche courbe, 0 à 2 chevrons). **En bas**: les touches du rôle, libellés selon la disposition réelle.
- **Retours**: points qui montent au-dessus des quilles (« +7 »), bandeaux du § 9, petite secousse de 0,15 s (réglable) au Grand train et au Départ; carte de fin: total, lot (pièces qui sautent du tronc vers la bourse), record (craie qui s'efface et réécrit). Chaque geste a son son (§ 13).

## 11. Réseau et états (modèle de la pêche et de la cuisine: hôte qui fait foi, rien de flottant sur le fil)

- **Autorité**: l'hôte ouvre la partie (heures, météo, Colette au comptoir, bourses, tronc), tire le pli, vérifie le tour et les bornes, calcule chaque boule, paie et écrit les records. L'invité ne calcule que pour l'affichage.
- **Intentions** (entiers seulement): `skittles_start { pair }`, `skittles_join`, `skittles_aim { aimTenths, spin }` (canal `latest`, à 10 par s au plus, sur changement), `skittles_announce { pin | null }`, `skittles_throw { aimTenths, spin, forceMilli }`, `skittles_quit`. **Événements**: `skittles_started { players, pli, tronc }`, `skittles_aimed`, `skittles_announced`, `skittles_rolled { ball, thrower, aimTenths, spin, forceMilli, announced, fallenMask, firstPin, points, special }`, `skittles_ended { total, prizeCents, record }`.
- **Affichage**: la machine du lanceur fait rouler la boule dès le lâcher avec le modèle; le résultat de l'hôte arrive bien avant les quilles (1,6 s au moins). Les quilles tombent selon `fallenMask` de l'hôte; en cas d'écart, l'hôte gagne.
- **Sauvegarde** (mémoire du monde, par l'hôte): `quilles.tronc` (centimes et jour), `quilles.record.maison` et `quilles.record.seul` (score, noms des joueurs, jour), `quilles.ratees`, `quilles.coup-de-pouce`, compteurs `quilles.parties`, `quilles.depart`, `quilles.grand-train` (pour une demande future). Une partie de quilles n'est pas un résultat de partie pour l'historique de Duo.

## 12. Fiche de données (gabarit `donnees/_gabarits/jeu-de-cafe.jsonc`, fiche `donnees/lieux/aubrune/jeux/quilles-de-la-halte.json`)

```jsonc
{ "schema": 1, "id": "quilles-de-la-halte", "name": "Les quilles de la Halte", "kind": "skittles", "keeper": "colette", "keeperActivity": "tenir-le-cafe",
  "hours": { "from": 600, "to": 1260 }, "closedWeather": ["rain", "storm", "snow"], "when": [{ "type": "remembered", "key": "aubrune.acte2.train" }],
  "place": { "start": "tonneau-cafe", "board": "ardoise-des-quilles", "origin": [255.6, 112.0], "facing": "west" },
  "lane": { "length": 5.4, "halfWidth": 0.5, "gutter": 0.2, "friction": 0.55, "stepSeconds": 0.01 }, "slope": { "stepPerNotch": 0.04, "weights": [1, 2, 2, 2, 2, 2, 1] },
  "ball": { "radius": 0.07, "speedMin": 1.6, "speedSpan": 2.8, "jumpAbove": 0.9, "aimMaxDeg": 5 }, "spin": { "levels": 2, "gain": 0.05, "ref": 2.0, "floor": 0.6 },
  "pins": { "radius": 0.045, "height": 0.35, "fallEnergy": 0.45, "chainKeep": 0.8, "reach": 0.44, "cone": { "minDeg": 20, "gainDeg": 30, "energyRef": 1.5 },
    "layout": [{ "id": "1", "u": 4.5, "v": 0, "model": "quille-cheminot" }, { "id": "5", "u": 4.953, "v": 0, "model": "quille-chef-de-gare", "role": "chief" }] },
  "balls": 6, "pairTurns": "alternate", "scoring": { "perPin": 1, "allDown": 3, "chiefFirst": 10, "announced": 3, "announceable": ["2", "3", "4", "6", "7", "8"] },
  "stakes": { "entryCents": 200, "splitPair": true, "tiers": [[24, 200], [36, 400], [46, 600]], "tillCents": 1000, "tillRefill": 360 },
  "records": { "pair": { "score": 54, "by": "Firmin et Ambroise", "when": "été 1979" }, "solo": { "score": 50, "by": "Colette" } },
  "help": { "failStreak": 3, "slopeFactor": 0.5, "traceMeters": 1.5 }, "reward": { "firstHouseRecord": "quille-d-honneur" }, "lines": "dialogues/quilles-de-la-halte.json" }
```

`layout` liste les neuf quilles (deux montrées ici). La jauge (durées, bandes), la caméra et les aides communes vont dans `src/simulation/quilles/reglages.ts`, partagés par tous les jeux de café. **Pour Hautefonte**: copier la fiche, changer `keeper`, `hours`, `place` (une autre planche posée dans le plan du lieu, avec la brique `skittles`), `layout` (par exemple six quilles en ligne ou un carré de quatre), `scoring`, `stakes`, `records` et les répliques; aucun code. Un jeu au geste différent (palets, bouchon) garde les blocs `keeper`, `hours`, `stakes`, `records`, `help`, `lines` et demande une nouvelle valeur de `kind`, donc un nouveau module de calcul.

## 13. Assets à produire

- **Modèles** (glTF, artiste-3d): `planche-de-quilles` (5,6 x 1,4 m: planche de chêne à un joint vers 2,8 m, liteaux et rigoles, butée basse, relevoir à cordelettes et levier), `quille-cheminot` (0,35 m, casquette bleue) et sa variante `quille-chef-de-gare` (casquette rouge à galon blanc), `boule-de-buis` (14 cm, trois sur le plateau), `tronc-des-quilles` (boîte à fente et plateau, posés sur le tonneau), `ardoise-des-quilles` (le modèle `chalk-board` existant sur deux poteaux; texte dessiné par le jeu, la même technique que l'ardoise du besoin du jour du point 3.11), `quille-d-honneur` (meuble posable, avec sa vignette). Animations: lancer (élan 0,5 s, lâcher, suivi 0,4 s), guetter accroupi en montrant du doigt, petit pas de côté; chute des quilles et relevoir en procédural (rotation autour du pied en 0,35 s, petit rebond).
- **Sons** (sound-designer): roulement sur bois en boucle (hauteur selon la vitesse), choc boule et quille, quille contre quille, quille dans l'herbe, quille qui branle, boule dans la rigole, boule qui saute (« clonc » et murmure), relevoir (cordes et « clac »), pièce dans le tronc, tronc qui sonne creux, coup de sifflet de chef de gare (Départ), petite fanfare de locomotive (Grand train), craie sur l'ardoise (record), tic doux de la jauge.

## 14. Critères d'acceptation proposés (à rendre testables par qa-testeur)

1. Le modèle rend exactement les sept cas de référence du § 6 (essai court sur la fonction pure); 1 000 boules tirées au hasard donnent le même `fallenMask` deux fois de suite, chez l'hôte et chez l'invité du banc.
2. Sur tout le domaine (angle au 0,05°, effet, pli, force de 0,3 à 0,85), une boule qui ne finit pas dans la rigole touche au moins une quille (vérifié par le script: 0 cas sur 28 140).
3. Une partie complète à deux en simulation: 6 boules, rôles alternés, 1 € retiré de chaque bourse, lot partagé, tronc à jour; si l'un quitte, l'autre finit les boules sans blocage.
4. Tronc: sur 50 parties d'un même jour jouées par un robot parfait, le gain net du duo vaut 10,00 € exactement, puis les parties sont gratuites et sans lot.
5. Fermé hors de 10 h à 21 h, sous la pluie, l'orage, la neige et quand Colette est à une fête: la bulle du tonneau dit pourquoi.
6. Le guetteur reçoit `skittles_aimed` et dessine la trace, le lanceur non (capture des deux écrans).
7. Pause pendant la jauge: rien n'est lancé; pause pendant le roulement: même `fallenMask` à la reprise.
8. Trois parties ratées de suite déclenchent la proposition de Colette, qui disparaît après une partie à lot; l'aide réglable allonge la montée de la jauge à 2,0 s et 2,4 s.
9. Record battu: ardoise et HUD montrent le score et les noms, la quille d'honneur arrive une seule fois; égaler ne bat pas.
10. Parcours (Playwright): une partie à deux de bout en bout dure de 40 à 60 s avec des robots qui visent en 3 s; libellés des touches selon la disposition (AZERTY: Q, D, A, E), aucun tiret long affiché.

## 15. Risques, écarts et questions ouvertes

- **Risques**: le Départ peut paraître inaccessible (fenêtre de force d'environ 0,015); si la séance le confirme, élargir avec `spin.gain` ou une bande « doux » plus lente. Le modèle de joueur de la simulation est une hypothèse: les paliers (24, 36, 46) et le record (54) sont trois nombres de la fiche, à recaler après la séance. Le texte écrit dans le monde (ardoise) dépend d'un outil commun encore à faire (3.11).
- **Écarté**: une vraie physique (lourde, non déterministe entre machines); deux pistes côte à côte en duel (la bande d'herbe ne fait que 2 m de profondeur, et le duel compare les joueurs, ce que le cahier refuse); la piste dans la salle (trop petite) ou dans la cour de l'école (loin de Colette); le choix de la position de départ sur la ligne (une commande de plus pour peu de profondeur); un chronomètre de lancer (réflexes); le pari des quilles tombées par le guetteur (bonus trop faciles à cumuler).
- **Question 1**: le record de la maison nomme Firmin et Ambroise jouant ensemble en 1979, un petit clin d'œil à leur brouille. Recommandation: le garder, il ne révèle rien de l'histoire principale. **Question 2**: le pari de Jeanne (« le Départ avant dimanche », une pomme rousse à la clé) comme petite demande sur le compteur `quilles.depart`. Recommandation: version suivante, après avoir vu en séance si le Départ se réussit.

## 16. Historique

- 2026-12-29: paragraphe 5, l'annonce déjà faite par le guetteur tient jusqu'à la fin de la manche si l'autre quitte (correction demandée par la maître).
- 2026-12-29: paragraphe 5, phrase précédente corrigée pour dire ce que fait le jeu: l'annonce ne vaut que pour la boule suivante (correction demandée par la maître).
