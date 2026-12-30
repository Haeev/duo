# ADR 0028: Relief en étages (La Petite Ligne, Combe-Veilleuse et Hautefonte): une altitude de base par étage sous le relief fin, simulation en plan, talus qui ne cachent rien

| Champ | Valeur |
|---|---|
| Statut | acceptée le 2026-12-29 (option A): le client a répondu « Oui, le vrai relief » à la question 63 du suivi; la rotation libre avec fondu (question 2) et les recommandations des questions 3 à 5 sont retenues par le manager |
| Date | 2026-12-05 |
| Rédacteur | architecte-technique |
| À relire par | dev-gameplay-3d (relief, caméra, simulation), tech-artist (talus, murs, ombres, coût par point), level-designer (données d'étages, règles de pente), dev de l'Atelier (vues, cohérence), game-designer (vitesse sur les marches), qa-testeur (critères du prototype) |
| Jeu | `games/la-petite-ligne-2`; plan `docs/jeux/jeu-1/refonte/combe-veilleuse/plan/plan.md` (sections 2, 4, 5, 9, question 2 l.373) et `dessiner_plan.py` (`ETAGES` l.51, `TALUS` l.67, `alt_gr` l.103); plan d'Hautefonte `docs/jeux/jeu-1/refonte/hautefonte/plan/plan.md` (l.77, l.113, l.137, l.290 à 294) |
| Liens | s'appuie sur 0016 (intérieurs sur la carte), 0018 (un seul lieu actif), 0022 (tuiles), 0023 (rendu encré, coût par point), 0024 (plan en données), 0027 (angle mesuré, fondu, coupe); voisin de 0026 (foule) |

## Contexte

Le plan de Combe-Veilleuse pose six étages du quai (0 m) au col (+55 m), une route en lacets (pentes de 5,8 à 10,7 %), une rampe de 86 m à 9,4 % et trois escaliers de 36, 47 et 52 marches de 17 cm (`plan.md` l.24 à 26, l.144 à 172). Les étages ne sont pas plats: la Grand-Rue monte de +8 à +14,4 m sur 94 m (`alt_gr`, `dessiner_plan.py` l.103), le col va de +50 à +55 m (l.52). Hautefonte demande un passage sous les voies (66 m), une passerelle de halage, un pont tournant, un talus des voies et une rampe du tram (`hautefonte/plan/plan.md` l.77, l.113, l.137, l.290 à 294). Le level-designer n'a trouvé aucune altitude dans le moteur (`plan.md` l.373). Il a raison, à une nuance près.

### Faits vérifiés dans le code (2026-12-05, branche `claude/stoic-lamport-lueey2`)

**Ce qui suppose le plat**

1. **La simulation est en plan.** Corps: `x`, `y`, cap, vitesse, rien d'autre (`src/etat/joueur.ts` l.29 à 36), le même pour les habitants (`src/etat/lieu.ts` l.31). Collisions sur une grille d'une couche, cases de 1 m bloquées ou libres (`src/simulation/noyau/grille.ts` l.8 à 21, `moveBody` l.129 à 150), remplie par les rectangles `blocked` de la carte (`src/simulation/noyau/obstacles.ts` l.180 à 186). Aucune vitesse par sol: seuls les besoins modulent la marche (`speedFactorOf`, `src/simulation/noyau/deplacement.ts` l.28).
2. **Le relief existant est un relief fin, d'affichage seulement.** `src/rendu/lieu/relief.ts` l.1 à 6: « la simulation ne lit rien d'ici (elle reste en 2D) »; `reglages-relief.ts` l.1 à 7: toutes les hauteurs sont mesurées depuis le plan de la simulation (y = 0), où restent rues, seuils et voie. Le niveau d'un profil est borné à 2 m (`relief.ts` l.109). C'est la nuance: le moteur sait déjà poser un sol qui n'est pas plat, mais à quelques décimètres près, sans étage.
3. **La caméra vise une hauteur fixe**: `focusHeight` 1,0 m (`src/rendu/reglages.ts` l.117), posé tel quel par `poseCamera` (`src/rendu/moteur.ts` l.1265 à 1291). Le suivi (`CameraRig.goal`, `src/rendu/camera.ts` l.211 à 226) ne travaille qu'en plan.
4. **L'ombre du soleil est cadrée à y = 0**: `this.focus.set(frame.focusX, 0, frame.focusZ)` (`src/rendu/encre/index.ts` l.761), passé à `sun.update` (l.780). L'abri de pluie, lui, suit déjà `focusY` (l.773; `moteur.ts` l.1602).
5. **Le sol ne porte pas d'ombre** (`object.userData.ground !== true`, `src/rendu/lieu/tuile.ts` l.354 à 360): juste pour quelques centimètres, faux pour un mur de 8 m.
6. **Les tuiles se chargent dans un disque en plan** autour du joueur (`TileRing.update`, `src/rendu/lieu/tuiles.ts` l.55 à 57; marges de 8 et 32 m, `reglages-tuiles.ts` l.209 et 211).
7. **Le graphe des chemins n'a ni altitude ni escalier**: nœuds `PointSchema` (x, y), classes `route`, `rue`, `chemin`, `sentier`, `voie`, `interieur`, `porte` (`src/donnees/schemas/lieu.ts` l.235 à 261). Le plan source n'a pas d'altitude non plus (`outils/plan-vers-lieu.ts` l.36 et 37).
8. **Un train bloque les cases de sa voie** (`markTrainCells`, `src/simulation/monde/trains.ts` l.363, appelé par `obstacles.ts` l.239): sous un pont, il bloquerait le passage d'en dessous.
9. **Le tri des objets opaques passe par le matériau avant la distance** (Three.js 0.187.0, `WebGLRenderLists.js`, `painterSortStable` l.1 à 13): deux matières différentes ne sont pas dessinées de l'avant vers l'arrière entre elles.

**Ce qui suit déjà la hauteur du sol** (le plus gros du travail est fait)

10. `groundAt` du moteur (`moteur.ts` l.579) sert aux pieds des personnages et des habitants (l.1450), au sujet de l'occultation (l.1489), aux meubles et objets (l.1134), aux lampes (l.885), à la foule (l.1157), aux trains et véhicules (`lieu/trains.ts` l.177, `lieu/vehicules.ts` l.379), aux lits de voie (`lits-de-voie.ts` l.471), au décor drapé (`grand-lieu.ts` l.854 à 858), à la projection à l'écran (l.1776) et à l'Atelier (`src/atelier/vue.ts` l.152 à 172, `main.ts` l.523 à 532).
11. **L'occultation part du personnage à sa vraie hauteur** et sait déjà traiter un grand volume plein par un relevé de hauteurs: « le coteau d'un tunnel » (`src/rendu/occultation.ts` l.1 à 35; `grand-lieu.ts` l.200 à 209 et l.871).
12. **Les intérieurs** se dessinent à leur propre sol (sujet à 0 en pièce, `moteur.ts` l.1489) et savent déjà leur niveau dans le bâtiment (`level` de -3 à 6, `lieu.ts` l.426): une cave « côté pente » existe déjà en données.
13. **Réseau et sauvegardes**: positions en plan seulement; tout ce qui est hauteur se calcule de la carte, la même chez l'hôte et l'invité (`relief.ts` l.3 et 4). Une altitude tirée de la carte ne coûte aucun octet.

### Ce que la caméra à 50 degrés fait à un étage

Projection orthographique, plongée θ = 50 degrés au zoom de jeu (ADR 0027), 39,6 à 8 m de large, 35 à 6 m. Un déplacement au sol de d mètres vers le fond vaut d sin θ d'image; une hauteur h vaut h cos θ.

- **Un talus moins raide que la plongée ne cache rien.** Le rayon de la caméra descend plus vite que le sol: tout le talus et tout le pied se voient. Un talus de pente β cache derrière lui, vers le bas, H / tan θ - H / tan β de sol, nul si β est inférieur ou égal à θ. Pour ne rien cacher à aucun zoom (6 m, 35 degrés): **β de 35 degrés au plus, soit 7 de haut pour 10 de long**. Le talus Terminus-placette (`TALUS` y 168 à 180, 8 m sur 12 à 17 m) fait 25 à 34 degrés: rien de caché. À l'est, si l'étage monte à +14,4 m sur la même bande, il atteint 50 degrés et cache jusqu'à 6 m de sol au zoom serré (à vérifier sur le plan). Les bandes de 2 et 6 m (y 24 à 26, y 100 à 106) sont des murs.
- **Un mur vertical de H cache 0,84 H** derrière lui à 50 degrés (6,7 m pour 8 m), mais seulement quand la caméra le regarde par-dessus, donc tournée vers l'aval. Le plan tourne la pente vers le nord-est, à l'opposé de la caméra par défaut (`plan.md` l.25 et l.46): par défaut, chaque talus et chaque mur montrent leur face, rien n'est caché. Le lacet est libre sur 360 degrés (`camera.ts` l.181 à 184): tournée vers l'aval, la caméra voit le pied des murs caché par l'étage du dessus.
- **Un étage plus haut prend plus d'image.** Au zoom de jeu, l'image fait 10,1 m de haut. 17 m de sol plat en font 13,0 m; le même pied de talus avec 8 m de montée en fait 18,2 m. Au pied de l'escalier A, le joueur voit 6,5 m de sol devant le talus avant que le haut de l'image ne tombe sur la placette: on lit la montée, on ne voit pas l'étage d'au-dessus en entier. C'est le « on ne voit jamais le village entier, on le devine » du plan (l.35).
- **Le cadrage doit suivre la hauteur.** La caméra vise 1 m au-dessus de y = 0 (fait 3). Un joueur à +8 m apparaît 5,1 m d'image plus haut que le centre, au bord d'une image de 10,1 m; à +14 m, hors de l'image.

## Options

### A. Vrai relief par étages

Une **altitude de base** par point, sous le relief fin existant: chaque étage est un polygone avec une altitude plane (un niveau, ou un plan incliné le long d'un axe pour suivre la Grand-Rue); entre deux étages, une **lisière** déclarée talus (pente bornée) ou mur de soutènement (pierre, couronnement); rampes et escaliers sont des **liaisons** qui portent leur propre profil. `heightAt` devient base plus relief fin (fait 2). La simulation reste en plan: talus et murs sont des cases bloquées, rampes et escaliers des cases libres. Règle: **un seul sol praticable par case** (pas de passerelle à pied au-dessus d'un chemin à pied).

- **Ce que le joueur voit**: le village sur sa pente. On monte les 47 marches, la caméra monte avec soi, la placette apparaît par le haut de l'image; d'en haut, le toit des maisons d'aval et le quai en bas; un train à quai se voit de la placette. Les ombres portées des murs et des maisons d'amont tombent sur l'étage d'en dessous.
- **Ressenti du village accroché à la pente**: entier. La montée se fait au pas, les escaliers coupent la route, la vue s'ouvre aux belvédères sans scène (`plan.md` l.316).
- **Coût**: 17 jours environ pour le système complet, dont 9 pour le prototype (tableau des lots).
- **Risques**: pieds sur les marches (une rampe lisse sous des marches de 17 cm décale le pied de 8,5 cm au plus, 7 points à 85 points par mètre); surcoût de dessin là où un étage en cache un autre (fait 9); murs à hauteur pleine vus de l'aval; temps de construction des tuiles; parité des arrondis entre plan Python et chaîne TypeScript (ADR 0024).
- **Aubrune**: sans étage déclaré, l'altitude de base vaut 0 partout, `heightAt` rend la même valeur au bit près, et la caméra ne suit que l'altitude de base, pas le relief fin (sinon elle tanguerait de quelques centimètres à Aubrune). Coût inchangé: aucun maillage, aucun appel, aucun programme de plus.
- **Gabarits (ADR 0024)**: un fichier de plus dans le dossier source, `dehors/etages.json` (étages, lisières, liaisons), gabarit commenté dans `donnees-src/_gabarits/plan/`, opérations de l'Atelier. Aucun code de moteur pour ajouter un étage, un escalier ou un mur.

### B. Faux relief

Tout reste à y = 0. Les étages sont séparés par des bandes de talus peintes (teinte, hachures de pente au trait, ombre peinte), les escaliers dessinés à plat, les murs de soutènement en volumes bas posés au bord de la bande.

- **Ce que le joueur voit**: une carte en plan colorée. À 50 degrés, une bande de talus de 12 m peinte se lit comme un pré en pente douce vu de dessus; dès que la caméra tourne, rien ne bouge en parallaxe, l'illusion tombe. Les maisons de la placette ont leurs pieds au niveau du quai; les ombres portées sont celles d'un sol plat. Le train à quai et la placette ne se superposent jamais.
- **Ressenti**: faible. Le cœur du lieu (`plan.md` l.35: « lire une pente ») et le lugubre des creux de brume se perdent; c'est aussi contraire à la règle « éviter le plat absolu » que le studio s'est donnée pour le sol (`reglages-relief.ts` l.1 et 2).
- **Coût**: 4 jours (peinture de talus en nature de sol, modules d'escalier à plat, contrôle). **Risques**: refus du client après la première planche; lignes de lacets qui serpentent sans raison visible.
- **Aubrune et gabarits**: rien à changer; une nature de sol « talus » de plus.

### C. Un lieu par étage, avec transition

- **C1, des lieux séparés (ADR 0018)**: écartée. Un seul lieu est simulé à la fois et les deux joueurs voyagent ensemble, quai, montée à bord, chargement des deux machines (ADR 0018, décision 3): « chacun son étage » (`plan.md` l.36), la règle des 30 m et la chaîne de la Nuit des veilleuses (465 m sur six étages) deviennent impossibles, chaque escalier coûterait un voyage d'au moins 10 s.
- **C2, des aires d'un même lieu (comme les intérieurs, ADR 0016)**: chaque étage est une aire plate posée à côté des autres sur la grille du lieu; le haut et le bas d'un escalier sont deux portes, franchies en fondu comme un seuil. Simulation, réseau et sauvegardes inchangés.
  - **Ce que le joueur voit**: des étages plats bordés d'un talus qui ne descend nulle part (le vide au-delà est une toile de fond peinte); l'escalier A est une porte. On ne voit jamais le quai de la placette.
  - **Ressenti**: un village en salles. La montée, les raccourcis et les belvédères perdent leur sens; l'escalier « raide » de 47 marches devient un fondu au noir.
  - **Coût**: 6 jours (aires, portes d'escalier, toiles de fond, trajets d'habitants par `doorChain`). **Risques**: plan à recouper en aires; l'heure et les lumières d'un étage voisin invisibles; un plan qui ne ressemble plus à la carte.
  - **Aubrune et gabarits**: rien à changer; le gabarit d'intérieur sert de modèle.

### Comparaison

| | A. Vrai relief | B. Faux relief | C2. Aires par étage |
|---|---|---|---|
| Pente vue et vécue | oui, en continu | suggérée, cassée par la rotation | non: des salles |
| Simulation, réseau, sauvegardes | inchangés (plan; altitude tirée de la carte) | inchangés | inchangés |
| Lignes de code touchées | relief, caméra, ombre, graphe, plan-vers-lieu, Atelier | aucune hors données | portes d'escalier, toiles |
| Points de plus par image (PC) | nuls en moyenne (fait suivant) | nuls | nuls |
| Coût | 17 jours (9 pour le prototype) | 4 jours | 6 jours |
| Aubrune | identique au bit près si aucun étage | identique | identique |
| Hautefonte (pont, passage sous voies, rampe) | oui, avec la règle « un seul sol praticable » | à plat, ponts sans dessous | passage sous voies en porte |

### Coût par point sur le PC de référence (estimé, ADR 0023 point 18)

- **Pas de point de plus en vue par défaut**: un talus ou un mur occupe des points qui auraient été du sol; chaque point reste une surface opaque. Murs et talus dans le programme des volumes (6,1 lectures par point) plutôt que dans celui du sol (10,9) font même gagner un peu là où ils remplacent du sol. Le contour est une passe plein écran: coût constant.
- **Surdessin vers l'aval**: quand la caméra regarde un mur par-dessus, le sol caché de l'étage du dessous est dessiné puis recouvert si sa matière passe avant (fait 9). Borne: la bande cachée, 0,84 H par mètre de mur dans l'image; parade, murs et talus dans la matière du sol de leur tuile, ou un `renderOrder` par étage décroissant vers l'aval.
- **Ombres**: murs et talus portent une ombre (maillage séparé du sol, `castShadow` vrai); quelques dizaines de triangles par tuile, carte d'ombre de taille inchangée (2 048). La crête d'en face (`plan.md` l.63, « ombres longues même à midi ») peut être un maillage `SHADOW_ONLY` hors carte: un appel dans la passe d'ombre, aucun point dans la scène.
- **Appels**: un maillage de talus et murs par tuile, un d'escaliers par tuile qui en a: +1 à +2 appels par tuile concernée et par passe.

## Décision recommandée

**Option A**, avec ces règles:

1. **Altitude de base, données d'abord.** `dehors/etages.json` déclare les étages (polygone, altitude ou plan incliné), les lisières (talus ou mur, pente), les liaisons (rampe, escalier: marches, contremarche, giron, paliers, garde-corps). `plan-vers-lieu.ts` en tire une **grille d'altitude** de la carte (un nombre par case, interpolé dans la case) et les cases bloquées des talus et des murs; le graphe gagne la classe `escalier`. Absent: altitude 0, carte identique.
2. **Relief**: `heightAt` = altitude de base + relief fin existant, calculé comme aujourd'hui autour de la base (les bosses ne changent pas). Les lisières sont des marches hautes du maillage de sol actuel (rigide contre souple), habillées par un kit: talus de terre qui prend la nature du sol (comme la tranchée, `lieu/README.md` l.69), mur de pierre avec couronnement. Escaliers en modules (marche, palier, garde-corps) posés par la liaison.
3. **Pente de talus de 35 degrés au plus** (7 sur 10), contrôlée par `pnpm coherence`; plus raide, c'est un mur, et un mur se déclare. Ainsi le terrain ne cache rien vu de l'amont à aucun zoom, et seuls les murs posent le cas de l'aval.
4. **Murs vus de l'aval**: le mur et la bande de couronnement de l'étage du dessus sont des volumes d'occultation avec relevé de hauteurs (fait 11), traités par le fondu comme le coteau du tunnel. Pas de découpe en ellipse (refusée le 11 novembre, ADR 0027). Le lacet reste libre.
5. **Caméra**: la hauteur visée devient altitude de base sous le point suivi, lissée (demi-vie de 0,3 s), plus `focusHeight`. Ombre du soleil cadrée sur cette hauteur (`index.ts` l.761). Disque de tuiles inchangé tant qu'un cadre ne montre qu'un étage et son voisin (marge de 8 m contre un décalage de 0,84 x 8 = 6,7 m pour 8 m de montée); à revoir au-delà de 10 m d'écart dans un cadre.
6. **Simulation**: aucune altitude. Les marches ralentissent par un facteur de vitesse lu de la classe de la case (valeur dans les réglages, à fixer par le game-designer); la course y est permise ou non selon le même réglage. Les cases d'un passage sous un pont ne sont pas bloquées par le train d'au-dessus (`markTrainCells` ignore les tronçons marqués `pont`).
7. **Pieds sur les marches**: rampe lisse pour la hauteur des pieds au prototype (écart de 8,5 cm au plus); marche par marche seulement si la planche le demande.

## Conséquences

- Combe-Veilleuse et Hautefonte partagent le même système (pont du canal et passerelle du halage: tablier praticable au-dessus de l'eau, qui ne l'est pas; passage sous voies: sol abaissé, voies au-dessus, sans piéton sur l'ouvrage, `hautefonte/plan/plan.md` l.138). Une passerelle à pied au-dessus d'un chemin à pied reste hors du système; si un jour il en faut une, elle passe en aire (option C2) pour ce seul ouvrage.
- Le schéma de carte gagne un champ facultatif (`altitude`, grille par cases) et une classe d'arête; version de fichier relevée, chargement des anciennes cartes sans changement.
- L'Atelier: vue de dessus teintée par altitude avec courbes de niveau, `--cible` à la bonne hauteur (`vue.ts` l.97 vise y = 0 aujourd'hui), règles de cohérence (pente des talus, marches à taille humaine reprises de `dessiner_plan.py` l.41 à 44, palier toutes les 16 marches).
- La brume des creux de Combe (`plan.md` l.316) devient possible en brume de hauteur, relative à la caméra; hors de cet ADR (tech-artist).
- Les sons positionnés et la règle des 30 m restent en plan: 8 m de montée sur 30 m de distance changent la distance vraie de 3,5 %.

### À vérifier

- Pente réelle de chaque talus du plan de Combe (bande y 168 à 180 à l'est, bandes de 2 et 6 m): à recalculer par le script du plan avec la règle des 35 degrés.
- Tri des matières opaques sur la vue de l'aval: surdessin réel relevé par F9.
- Temps de construction d'une tuile à talus et escaliers (`relief-sol.ts` étale déjà par pas de 48 cases).

## Prototype minimal: Terminus et Grand-Rue

**Contenu**: zone x 0 à 160, y 128 à 224 du plan (`plan.md` l.224), deux étages: Terminus à 0 m, Grand-Rue de +8 (placette) à +14,4 m; la bande de talus y 166 à 183; l'escalier A (x 42, de y 183 à 166, 47 marches de 17 cm, giron de 31 cm, 2 paliers); la rampe de la gare (86 m à 9,4 %). Maisons en volumes simples, sans art final.

**Critères de réussite, mesurables**

1. **Aubrune inchangée**: carte fabriquée identique octet pour octet, géométrie de chaque tuile identique (empreinte des positions), quatre planches de l'Atelier identiques au point près en rendu logiciel, relevé F9 (appels, triangles, programmes) identique.
2. **Hauteurs**: `heightAt` rend 0 ± 0,7 m sur le Terminus (relief fin seul), 8,0 ± 0,05 m au haut de l'escalier A, l'altitude de `alt_gr` ± 0,05 m sur l'axe de la Grand-Rue; maillage de l'escalier: 47 contremarches de 17 cm ± 0,5 cm, 2 paliers.
3. **Montée**: un joueur simulé monte l'escalier A du pied au haut sans accroc ni glissement sur les murs, en 19 m divisés par la vitesse du réglage des marches (± 0,2 s); il ne peut franchir le talus nulle part (Vitest, quelques secondes de simulation). Précision du 2026-12-29: la simulation avance en plan (17 m); le réglage de 0,8 vaut le long de la pente, soit 0,72 fois la marche en plan (`reglages-marches.ts`).
4. **Habitants**: un habitant va du quai à la placette par l'escalier A, et par la rampe si l'escalier est fermé (Vitest sur le graphe).
5. **Caméra**: pendant la montée, le joueur reste dans le tiers central de l'image en hauteur; le point visé ne saute jamais de plus de 0,1 m d'une image à l'autre; à Aubrune, hauteur visée constante.
6. **Rien de caché**: aux lacets 0, 45, 90, 135, 180, 225, 270 et 315 degrés, aux largeurs 8, 18 et 28 m, chaque case praticable du prototype a son personnage visible ou en fondu (contrôle par rayons, comme `plan.md` section 9): 0 case cachée sans fondu.
7. **Ombre**: la carte d'ombre couvre le joueur à +14 m comme à 0 m (planche à 8 h, 12 h 15, 18 h).
8. **Réseau**: aucun octet de plus par canal; hôte et invité calculent la même grille d'altitude (empreinte égale).
9. **PC de référence (F9, par le client à la version du soir)**: vue du pied de l'escalier vers la placette et vue de la placette vers le quai, 18 et 28 m, jour et nuit, 30 s chacune: temps de scène et de contour au plus 5 % au-dessus de la vue du quai d'Aubrune à la même largeur, appels au plus +4 par tuile à talus, 30 images par seconde au moins.
10. **Regard**: planches de l'Atelier (dessus, quatre angles, jeu, de jour et de nuit) jugées par le directeur artistique, puis montrées au client: « on sent qu'on monte ».

**État au 2026-12-30** (preuves: essais cités et planches de `outils/planche-relief.ts`)

| Critère | État | Preuve, ou ce qui manque |
|---|---|---|
| 1 Aubrune inchangée | prouvé ici, F9 à faire | carte octet pour octet et sol au ras du plan (`tests/rendu/aubrune-sans-etages.test.ts`); marche et maillages (`outils/comparer-sans-etages.sh`); quatre vues du vrai moteur (jour, nuit, large, dessus): 0 point d'écart, mêmes appels, mêmes triangles. Vues prises par la page d'essai, au temps compté: l'Atelier fait bouger vent et brume d'une prise à l'autre |
| 2 Hauteurs | prouvé | `tests/etages.test.ts`, `tests/rendu/etages-geometrie.test.ts`, `tests/rendu/etages-branches.test.ts` |
| 3 Montée | prouvé | `tests/combe-relief.test.ts` |
| 4 Habitants | prouvé | `tests/combe-relief.test.ts` |
| 5 Caméra | prouvé | `tests/rendu/etages-branches.test.ts`, à 6, 18 et 28 m de large |
| 6 Rien de caché | prouvé pour la tête, pas tout à fait pour le buste | `tests/etages.test.ts`: aucune case où la tête est cachée, trois au plus où le buste l'est (rampe, 8 m de large, lacet 180). Le terrain dessiné ne dépasse pas celui qui est compté, une maison d'aval s'efface (`tests/rendu/etages-branches.test.ts`) |
| 7 Ombre | vu | planches à x 135 de la Grand-Rue, 8 h, 12 h 15 et 18 h |
| 8 Réseau | grille égale prouvée | aucun code réseau touché; octets par canal non mesurés |
| 9 PC de référence | à faire | liste ci-dessous; Combe est fermée dans le jeu livré, le client ne peut pas encore y aller |
| 10 Regard | planches prêtes | directeur artistique, puis client |

**Mesures F9 à demander au client** (30 s par vue; relever image, scène, contour, appels, triangles, programmes)

1. Dès que ce code est livré, à Aubrune: quai et place, 18 m de large, jour et nuit, sur la version d'avant et celle d'après. Attendu: les mêmes appels, triangles et programmes.
2. Quand Combe s'ouvrira, ou dans une version d'essai: du pied de l'escalier A (42; 185) vers la placette; de la placette (40; 160) vers le quai, vue tournée de 180 degrés. 18 et 28 m, jour et nuit. Attendu: scène et contour au plus 5 % au-dessus du quai d'Aubrune à la même largeur, 30 images par seconde au moins, appels au plus +4 par tuile à talus.

### Route en biais (ajout du 2026-12-30)

Une route en biais suivait les marches des cases. Décision: son bord et le mur qui la borde se dessinent sur un fil tendu, à 45 cm au plus des cases; les pavés restent droits, taillés au bord. La marche reste sur les cases, sauf contre ce mur: la carte y porte des traits (`stops`), que l'hôte et la prédiction de l'invité lisent de la même façon. Les autres murs ne bougent pas, et un lieu sans étage n'en lit rien. Reste visible: des redans au pied du mur, une chaîne de cases qui ne se touchent que par les coins.

## Lots de mise en oeuvre

Taille en jours de travail. Rang: senior (Opus), junior (Sonnet). P: dans le prototype.

| Lot | Contenu | Jours | Rang | P |
|---|---|---|---|---|
| E1 | Données: `dehors/etages.json`, schéma, gabarit commenté, recette de dix lignes; `plan-vers-lieu.ts`: grille d'altitude, cases bloquées des lisières, classe `escalier`; test « Aubrune identique » | 2 | senior (dev-gameplay-3d) | oui |
| E2 | Relief: altitude de base dans `Relief`, lisières en marches hautes, kit talus et mur, ombre portée des lisières | 4 | senior (tech-artist) | oui, talus seul |
| E3 | Escaliers et rampes: modules, pose par liaison, hauteur des pieds | 2 | junior (dev-gameplay-3d) | oui |
| E4 | Caméra et ombre: hauteur visée lissée, cadre d'ombre, Atelier `--cible` en hauteur | 1 | junior | oui |
| E5 | Simulation: vitesse sur les marches, trains au-dessus d'un passage | 1 | junior | marches seulement |
| E6 | Murs vus de l'aval: volumes d'occultation à relevé de hauteurs | 2 | senior | non (aucun mur dans le prototype si le talus tient 35 degrés) |
| E7 | Atelier et cohérence: vue d'altitude, règles de pente et de marches | 2 | junior | oui, règles seules |
| E8 | Contrôle par rayons (critère 6), relevés F9, planches | 2 | junior (qa-testeur) | oui |
| E9 | Combe entière (six étages) et Hautefonte (pont, passage, rampe) en données | 1 de moteur, le reste au level design | junior | non |

Total: 17 jours; prototype (E1, E2 partiel, E3, E4, E5 partiel, E7 partiel, E8): 9 jours environ.

## Tests et mesures

- **Vitest** (courts): altitude de base d'un étage plat et incliné; lisière bloquée; escalier praticable; Aubrune sans étage rend 0 partout; empreinte de la grille d'altitude stable; règle des 35 degrés; habitant par l'escalier.
- **Captures comparées** en rendu logiciel: Aubrune avant et après, au point près.
- **F9** comme au critère 9, avec la hauteur visée dans le relevé.

## Questions ouvertes

**Pour le client (via le manager)**: tranchées le 2026-12-29, voir le statut.

1. Monter une pente se voit vraiment (option A) au prix d'environ 17 jours de moteur, dont 9 avant de voir le prototype. Recommandation: oui, c'est le cœur de Combe-Veilleuse, et Hautefonte en profite (pont, passage sous les voies).
2. La caméra reste libre sur 360 degrés en Combe; tournée vers le bas de la pente, un mur de soutènement s'efface en fondu, comme une maison. Recommandation: garder la rotation libre et le fondu, sans limiter l'angle.

**Pour l'équipe**: 3 à 5 tranchées le 2026-12-29 avec leur recommandation (pour la 4: au-delà de 35 degrés, c'est un mur et il se déclare); 6 et 7 restent ouvertes.

3. Vitesse sur les marches et course permise ou non (game-designer). Recommandation: 0,8 fois la marche, pas de course, pour que l'escalier « raide » se sente sans être lent.
4. Pentes des talus de Combe au-delà de 35 degrés: mur ou talus élargi ? (level-designer, script du plan).
5. Pieds marche par marche ou rampe lisse (directeur artistique, sur la planche du prototype).
6. La passerelle à pied au-dessus d'un chemin à pied est-elle demandée quelque part dans Hautefonte ? Sinon la règle « un seul sol praticable par case » tient.
7. Brume de hauteur dans les creux (tech-artist): lot à part, après le prototype.
