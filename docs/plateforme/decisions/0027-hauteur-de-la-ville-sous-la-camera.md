# ADR 0027: Lire la hauteur d'une ville sous la caméra de La Petite Ligne: angle mesuré, façades peintes, coupe pochée à faire valider contre le fondu

| Champ | Valeur |
|---|---|
| Statut | proposée (en attente de relecture par le manager; une option demande l'avis du client) |
| Date | 2026-12-05 |
| Rédacteur | architecte-technique |
| À relire par | tech-artist (nuanceur, coût par point), directeur-artistique (lisibilité, coupe et fondu), level-designer (gabarit de rue), dev-gameplay-3d (occultation, tuiles), qa-testeur (planches et relevés F9) |
| Jeu | `games/la-petite-ligne-2`; dossiers `docs/jeux/jeu-1/refonte/hautefonte/10-ressenti-metropole.md` (sections 0, 1.1, 4), `faisabilite-chapitres-2-3.md` (3.1, H1 à H3), `decisions-cahier-0.5.md` (A03 signal 3, section 11) |
| Liens | s'appuie sur 0022 (tuiles, parties qui s'effacent), 0023 (rendu encré, lectures par point), 0024 (plan en données); voisin de 0026 (foule) |
| Planches | `docs/jeux/jeu-1/refonte/captures/adr-0027/aubrune-vue-jeu-18-m.webp`, `aubrune-vue-jeu-8-m.webp` |

## Contexte

Le cahier veut des rues de quatre niveaux au moins dans les quartiers de la Gare et des Arcades (A03, signal 3, `decisions-cahier-0.5.md` l.102); le dossier d'Hautefonte fixe le gabarit: rez-de-chaussée de 4,2 m, étages de 3,2 m, cinq niveaux, corniche à 17 m, rues de 14 à 18 m de façade à façade (`hautefonte/10` l.25 et l.44). L'arbitrage du manager demande de lever par une mesure l'écart sur l'angle de la caméra (`decisions-cahier-0.5.md` l.457).

### L'angle réel, mesuré

1. **Le 52 n'est pas la caméra.** `elevationDeg: 52` (`src/rendu/reglages.ts` l.29) est la hauteur de la lumière de nuit (`NIGHT`, l.25 à 35), reprise par les repères de lumière (l.202, 203 et 264) et lue par `lightDirection` (`src/rendu/lumiere.ts` l.43). Elle ne touche pas la caméra.
2. **Le 35 et le 28 ne servent qu'au rendu en aplats.** `pitchFarDeg: 35` et `pitchNearDeg: 28` (`src/rendu/reglages.ts` l.98 et 99) sont les réglages de base de la caméra; le style encré, style par défaut (`src/rendu/encre/reglages.ts` l.27), les remplace par `pitchFarDeg: 50`, `pitchNearDeg: 35`, `pitchFullWidth: 18`, largeur de 6 à 28 m, 18 par défaut (l.36 à 43, « règle du client », l.33). Le remplacement est fait par `gameCameraSettings` (`src/rendu/moteur.ts` l.189 à 192). Le 35 et le 28 ne servent donc qu'avec `?rendu=aplats` (`styleParam`, `src/rendu/encre/reglages.ts` l.30), rendu de secours.
3. **La loi d'inclinaison** (`src/rendu/camera.ts` l.237 à 253): `t = (largeur - 6) / (18 - 6)` borné à [0, 1], `adouci = 1 - (1 - t)²`, plongée `= 35 + 15 x adouci`. Entière (50 degrés) dès 18 m.
4. **Mesure dans l'Atelier** (vrai rendu du jeu, `pnpm atelier voir aubrune --vue jeu`, 1536 x 864, cible (222, 112), lacet 45; diagnostic `camera.hauteur` relevé le 2026-12-05):

| Largeur de vue | Plongée relevée | Points par mètre | Planche |
|---|---|---|---|
| 8 m | 39,58 degrés | 192 | `aubrune-vue-jeu-8-m.webp` |
| 12 m | 46,25 degrés | 128 | (non gardée) |
| 18 m (zoom de jeu) | **50 degrés** | 85,3 | `aubrune-vue-jeu-18-m.webp`, et le quai en (204, 102): 50 degrés aussi |
| 28 m | 50 degrés | 54,9 | (non gardée) |

Les quatre valeurs suivent la loi du point 3 au centième. L'Atelier construit la vue « jeu » avec la caméra du jeu en style encré (`src/atelier/main.ts` l.396; `src/atelier/vue.ts` l.80 à 89, `asInGame`).

5. **Correction de ma faisabilité.** `faisabilite-chapitres-2-3.md` (3.1) comptait avec 28 à 35 degrés: c'était le réglage des aplats. Le dossier d'Hautefonte (`hautefonte/10` l.10 à 26) a les bons chiffres. Les conclusions changent de degré, pas de sens.

### Ce que 50 degrés fait à une rue

Projection orthographique, vue en 16/9: la hauteur de l'image vaut 9/16 de la largeur (10,1 m à 18 m, 15,75 m à 28 m). Un mètre vertical vaut cos 50° = 0,64 m d'image; un volume de hauteur h cache h / tan 50° = 0,84 h de sol derrière lui.

| | 50 degrés (18 et 28 m) | 39,6 degrés (8 m) | 35 degrés (6 m) |
|---|---|---|---|
| Façade de 17 m, part de la hauteur de l'image | 108 % à 18 m, 69 % à 28 m | 291 % (4,5 m d'image) | 309 % (3,4 m) |
| Sol caché derrière une façade de 17 m | **14,3 m** | 20,6 m | 24,3 m |
| Sol caché derrière un rez-de-chaussée coupé à 4,5 m | 3,8 m (le trottoir) | 5,5 m | 6,4 m |

Une rue de 14 à 18 m vue en travers est donc cachée de 80 à 100 % par le rang de façades côté caméra, à tous les zooms. Vue dans son axe, elle est entièrement lisible; la caméra tourne sur 360 degrés, le cas défavorable revient à chaque quart de tour.

### Le traitement actuel

- **Fondu** (`src/rendu/occultation.ts`, classe `Occlusion` l.222): un rayon du personnage vers la caméra; tout volume traversé s'efface à 16 % d'opacité en 0,18 s (`src/rendu/reglages.ts` l.134 et 135). Modèles: copie du matériau, transparente, sans écriture de profondeur (`src/rendu/fondu.ts` l.71 à 83); sous 60 % d'opacité, le volume ne porte plus d'ombre (l.33 à 35, l.60 à 62). Bâtiments des tuiles: chaque partie effacée est redessinée par une copie transparente qui a son propre appel, dans la passe de scène et dans celle d'ombre (`FadingMesh`, `src/rendu/lieu/geometrie.ts` l.329 à 380; appelé par `grand-lieu.ts` l.1182 à 1188).
- **Décision du client du 11 novembre** (`reponses-client-2026-11-10.md` l.580): entre le fondu et une découpe en ellipse autour des joueurs, « fondu fantome : meilleur »; la découpe en ellipse est annulée, « ne pas la reproposer ». Le fondu est aussi le choix pour les trains (`src/rendu/lieu/trains.ts` l.11 et 12).

## Options

- **A. Fondu actuel**, appliqué aux immeubles.
- **B. Coupe pochée opaque**: un immeuble côté caméra (même décision que le fondu: `Occlusion`) est tranché par un **plan horizontal** juste au-dessus de son rez-de-chaussée; les points au-dessus sont écartés dans le nuanceur, l'intérieur vu par la coupe est peint d'encre plate hachurée (faces arrière, `gl_FrontFacing` déjà lu, `src/rendu/encre/matiere.ts` l.1379), le plancher du premier étage fait le dessus de la coupe. L'ombre reste entière: la passe d'ombre dessine avec son propre matériau de profondeur (`src/rendu/encre/ombres.ts` l.242), sans la coupe. Ce n'est pas l'ellipse refusée (pas de trou autour des joueurs, pas de transparence: un dessin d'architecte en coupe, `hautefonte/10` l.48 et l.205), mais c'est une découpe: elle passe par le client.
- **C. Façades plates, fenêtres peintes**: les étages courants sont des plans, fenêtres, appuis, volets et joints dans la texture encrée; le relief est réservé à ce qui dépasse (corniches, balcons filants, stores, enseignes, devantures du rez-de-chaussée) (`hautefonte/10` l.204). C ne règle pas l'occultation: elle baisse le coût de toute façade, cachée ou non, et se combine avec A ou B.
- **D. Ville basse** (trois niveaux au plus, le schéma actuel, `src/donnees/schemas/batiment.ts` l.161): écartée, contraire au signal 3 d'A03; à 50 degrés, 11 m de façade cachent encore 9,2 m de sol.
- **E. Caméra relevée en ville** (65 degrés): écartée. 17 m cachent encore 7,9 m de sol, et la plongée de 50 degrés est une règle du client (`src/rendu/encre/reglages.ts` l.33).

## Coût par point de chaque option

Base: définition interne de départ sur graphique intégré, 1 600 x 900 = 1,44 million de points (`src/rendu/encre/reglages.ts` l.559). Lectures de texture par point mesurées au quai de jour (ADR 0023, point 18): volumes 6,1, sol 10,9, contour 13,5 en moyenne (trait cherché sur 83 % de l'image; ailleurs, couleur et masque seulement). Vue témoin: rue vue en travers, 18 m, rang côté caméra sur 55 % de l'image (40 à 70 % selon `hautefonte/10` l.195). Chiffres **estimés** par lecture du code et de l'ADR 0023, à confirmer par F9.

| | A. Fondu | B. Coupe pochée | C. Façades peintes (avec A ou B) |
|---|---|---|---|
| Points de la bande côté caméra | dessinés deux fois: dessous opaque (8,5 en moyenne) puis façade transparente (6,1) et mélange | une fois: rue ou dessus de coupe (6,1 à 10,9); les points écartés ne lisent rien | n/a |
| Lectures ajoutées par image | **+4,8 millions** (0,55 x 1,44 M x 6,1), soit environ 15 % de la scène et du contour | **0** par rapport à une image sans immeuble devant; environ -4,8 millions par rapport à A | **-7 millions environ**: sur les façades du fond (35 % de l'image estimés), le masque du contour reste vide sans fenêtres en volume (16 lectures vers 2) |
| Appels | +1 par partie effacée et par passe (scène, ombre) | 0 (hauteur de coupe par partie lue dans une petite table, un seul matériau) | baisse des triangles (une travée: 2 triangles au lieu de 60 à 100), appels inchangés |
| Programmes | 0 | 0 si la coupe vit dans le programme des volumes, réglée par uniforme; +1 si on en fait une variante (budget de 14 presque plein, ADR 0026) | 0 (couche de texture de plus) |
| Ombres | celle de l'immeuble s'éteint sous 60 % d'opacité: la rue s'éclaire quand la caméra tourne | entières: la rue reste dans l'ombre des étages coupés, comme le veut `hautefonte/10` l.46 | inchangées |
| Lisibilité | voile à 16 % sur la rue; plusieurs façades superposées se brouillent | rez-de-chaussée, seuils, devantures nets; la hauteur se lit sur le rang d'en face | un trait calme sur les étages, détail concentré au pied |
| Risque propre | coût et clignotement quand on tourne | `discard` prive les immeubles du test de profondeur anticipé (leur propre recouvrement seulement); volumes à fermer (pas de trou dans la coupe) | atlas de travées à dessiner par le directeur artistique |

Lecture: sur le PC de référence, A paie chaque point de la bande deux fois, B n'en paie aucun de plus, C fait gagner le plus sur l'image entière. B et C ensemble: environ un tiers de lectures de moins que A avec des fenêtres en volume, dans cette vue (estimé).

## Décision recommandée

1. **C, sans condition**, pour tout gabarit de ville: étages courants plats, fenêtres peintes; relief seulement pour ce qui dépasse et pour le rez-de-chaussée.
2. **B comme traitement des immeubles de ville côté caméra, sous réserve de l'accord du client** sur la rue témoin, montrée côte à côte avec A (mêmes vues, mêmes heures). Raison: la géométrie (14,3 m de sol caché pour une rue de 14 à 18 m) rend le fondu presque permanent en ville; c'est le cas le plus cher et le moins lisible du fondu. Le fondu reste partout ailleurs (Aubrune, arbres, trains, intérieurs) et reste le repli si le client le préfère en ville.
3. **Mécanique de B**: la décision « qui cacher » ne change pas (`Occlusion`, mêmes rayons, mêmes marges, même hystérésis); l'opacité devient une **hauteur de coupe** qui descend de l'égout au-dessus du rez-de-chaussée (`hauteurRdc` + 0,3 m, `batiment.ts` l.165) en 0,18 s et remonte en 0,3 s. Une partie de tuile porte son numéro par sommet; la hauteur de coupe de chaque partie est lue dans une table: un appel pour toute la tuile.
4. **Ombre des étages hors cadre et coupés gardée** (B et C): elle dit la hauteur de la ville sans un point de plus dans la scène.

## Conséquences

- Le kit de façades de ville (H2 de la faisabilité) se dessine pour C et B: volumes fermés, plancher du premier étage modélisé, travées en atlas; le schéma `batiment` gagne des niveaux au-delà de 3 (`batiment.ts` l.161).
- Deux traitements d'occultation coexistent (fondu, coupe), choisis par le gabarit du bâtiment, pas par le lieu: un immeuble de ville posé à Aubrune serait coupé, une maison d'Aubrune posée en ville fondue.
- Si le client refuse B: A en ville avec un plafond de 15 % de l'image en fondu (`faisabilite` 3.3) et des rues plus larges côté caméra; le plan d'Hautefonte en dépend, donc la décision précède le plan des rues.

### À vérifier

- Les points transparents du fondu écrivent-ils l'image du contour ? Lu nulle part avec certitude; F9 et une capture le diront.
- La part de l'image couverte par le rang côté caméra (55 % supposés) et par les façades du fond (35 % supposés): à relever sur la rue témoin (compteur du lot R4).
- Le sol et les immeubles d'une tuile sont-ils des maillages séparés ? Sinon le `discard` de B toucherait aussi le sol.

## Plan d'essai: la rue témoin

- **Lieu** `rue-temoin`, dossier de lieu ordinaire hors histoire (`pnpm nouveau lieu`, `pnpm lieu --creer`), plan vu du dessus montré avant tout volume: une rue droite de 60 m, 16 m de façade à façade (chaussée de 10 m à rails encastrés, deux trottoirs de 3 m), une rue transversale de 12 m, une place de 20 x 20 m. Deux rangs d'immeubles de 17 m (cinq niveaux), un immeuble de trois niveaux pour comparer. Sans attendre le kit: `hauteurMurs` jusqu'à 20 m est déjà admis (`batiment.ts` l.163).
- **Variantes** par paramètre de banc: `facades=fondu|coupe`, `fenetres=volume|peintes`.
- **Planches** (Atelier, vrai rendu): témoin sur le trottoir côté caméra, lacets 0, 45, 90 et 135, largeurs 8, 18 et 28 m, 12 h 15 et 22 h, pluie une fois: 24 images par variante, plus une suite de 12 images sur un tour complet pour juger le clignotement.
- **Relevés F9 sur le PC** (par le client, à la version du soir): pour chaque variante, rue en travers à 18 m et à 28 m, 12 h 15 et 22 h, 30 s chacun, échelle figée à 100 % puis adaptative: temps de la scène, du contour, des ombres; appels; triangles; programmes; images par seconde.
- **Seuils de décision**: B retenue si (1) le directeur artistique juge les 24 planches lisibles (joueurs, seuils, devantures) et le tour complet sans clignotement, (2) scène plus contour de B au plus égal à A dans la même vue, (3) 30 images par seconde au moins à 18 m, (4) le client choisit B sur le montage côte à côte. C retenue si le contour baisse d'au moins 15 % à image jugée équivalente.

## Lots de mise en oeuvre

Taille: S (moins de 2 jours), M (une semaine), L (plusieurs semaines). Rang: senior (Opus), junior (Sonnet).

| Lot | Contenu | Taille | Rang | Dépend de |
|---|---|---|---|---|
| R1 | Rue témoin: plan, volumes, paramètres de banc, accès pour le client à la version du soir | S | junior (level-designer et dev-gameplay-3d) | rien |
| R2 | Coupe pochée: hauteur de coupe par partie, `Occlusion` rendue en hauteur de coupe, faces arrière pochées, ombre entière | M | senior (tech-artist) | R1 |
| R3 | Façades peintes: atlas de travées, couche de texture, option du gabarit | M | senior (tech-artist) puis junior (artiste 2D) | R1 |
| R4 | F9: plongée et largeur de la caméra dans le relevé, part de l'image en fondu ou coupée | S | junior | rien |
| R5 | Atelier: option `--facades fondu\|coupe` pour les planches | S | junior | R2 |
| R6 | Montage côte à côte pour le client, décision, statut de cet ADR | S | manager | R1 à R5, relevés |

## Tests et mesures

- **Vitest** (courts, logique pure): la hauteur de coupe suit l'occultation (rayon qui touche: descend au rez-de-chaussée; rayon libre: remonte; hystérésis gardée); aucune partie coupée sous `hauteurRdc`; la loi d'inclinaison de `camera.ts` rend 35, 39,58, 46,25 et 50 degrés à 6, 8, 12 et 18 m (garde contre un retour à 28 ou 35 par erreur).
- **Captures comparées** en rendu logiciel: la passe d'ombre est identique avec et sans coupe (la coupe ne touche pas l'ombre).
- **F9** comme au plan d'essai; relevés collés au compte rendu de recette, avec la plongée lue dans le relevé (lot R4).

## Questions pour le client (via le manager)

- En ville seulement, montrer côte à côte le fondu (que tu as choisi le 11 novembre) et une coupe horizontale au-dessus du rez-de-chaussée, dessinée comme un plan d'architecte, sans trou autour des joueurs. Recommandation: montrer les deux sur la rue témoin; la coupe coûte moins sur le PC et garde la rue lisible, mais le choix reste le tien, et le fondu reste partout ailleurs.
