# Le tramway d'Hautefonte (2026-12-28)

Vrai rendu du jeu. 01 à 03: Atelier (`pnpm atelier voir hautefonte`). 04 à 10: parcours à deux navigateurs `tests/e2e/tramway.spec.ts`, caméra de face, écran de 1536x864 points, prénoms inventés.

- 01, 02: rame de la Ceinture à quai, 10 h 07 et 21 h 40. Girouette A, phares, vitres et lanterneau allumés la nuit; la Rapide (B) derrière son butoir.
- 03-1 à 03-4: la rame de près sous quatre angles. Portes ouvertes du côté du quai, marchepieds sortis, archet au fil, fil tenu par les consoles de façade.
- 04, 05: montée, vue de celui qui monte (la caisse s'efface à 42 %, plancher, banquettes et voyageurs restent pleins) et vue du quai.
- 06, 07: scène de voyage, jour et nuit. La motrice s'ouvre en coupe sur les deux joueurs.
- 08: panneau de l'arrêt « Gare ».
- 09, 10: l'Indicateur du carnet au même instant ou presque: chaque joueur n'a que sa moitié du billet.
- 11: la Ceinture passe le portail de la palissade (10 h 19); les vantaux ouverts la bordent sans la toucher, le fil continue avec la voie.
- 12: l'arrêt de jour (10 h 08) et le passage piéton au sud du quai: la rame à quai ne le barre pas.
- 13: la rentrée au dépôt (22 h 10): la motrice tourne dans la halle 1, les bordures sont hors de la courbe.
- 15 à 17 (2026-12-29): page d'essai `src/rendu/demo-tramway`, 1152x648. Pluie à la pointe (rien ne tombe dans la caisse; quatre voyageurs debout, silhouette au pupitre), pluie et tunnel (sec d'un bout à l'autre), nuit devant la tour (deux voyageurs, une seule flaque de lumière pour la rame).
- 18: 22 h 25, Gisèle dans la halle 2; halle 3 ouverte, voie et fil posés.
- 19: 22 h 06, la rame qui rentre au dépôt: salle et girouette éteintes, plus personne à bord que qui conduit.
- 20 à 24: les décors du voyage un par un, de jour (boulevard, pont, quai, viaduc, jardins); rue, tunnel et tour sont en 15 à 17. Rien ne flotte ni ne se traverse. 25: neige sur le quai, aucun flocon dans la caisse. 26: les raccords de la rue au pont, puis du quai au viaduc.
- 27 à 30 (tranche 3): les quatre tronçons de la Ceinture, avant (en haut) et après (en bas), aux mêmes instants (55 %, 70 % et 94 % du trajet). Chaque décor remplit l'écran; l'arrivée montre le quartier de l'arrêt (canal, arcades, jardins, tour) et son nom; l'abri est passé au nord et ne cache plus les joueurs; fiacres et charrettes sur la chaussée et la seconde voie; couloirs des passants libres.
- 31 à 33: la rame visée, de jour, de nuit et de dessus. Un seul contour, au bas des deux caisses. Quand elle cache un joueur, elle s'efface en une seule couche transparente et garde ses vitres, allumées la nuit. Atelier, visée imposée le temps de la capture.
- 34: les Arcades la nuit, plaque éclairée. 35: la rame d'en face sur le viaduc, et les aiguilleurs aux boules dessous.
- 36 à 39 (tranches 5 et 6): les quatre tronçons de la Ceinture à leur vraie durée (14,58 s, et 20,83 s vers la Gare), tranche 5 en haut, tranche 6 en bas, aux mêmes instants: 55 %, 70 % et à l'arrêt. Page d'essai, `?joue=0&troncon=ceinture:port` (la durée, les décors et les deux arrêts sont lus dans les fiches).
  - 36: l'autre rive a 4 à 6 niveaux et ne s'abaisse qu'autour de la tour. Au sud du pont tournant, la cale du pontier: c'est là qu'il entretient sa barque de service, d'où les cordages, la charrette et les barils; deux pêcheurs au bord.
  - 37: la bicyclette est contre une borne; un fond propre à cet arrêt.
  - 38: des Hauteurs, la ville en contrebas; une promeneuse et son chien.
  - 39: à l'est de la tour, la place est fermée par des immeubles à l'échelle de ceux qui la traversent, leurs boutiques et des tilleuls: la ville miniature du fond ne se voit plus derrière des gens. Des voyageurs dans la rame croisée.
- 40: Port, Gare et Hauteurs à 21 h 30, fenêtres de l'horizon allumées; en bas, la rive du pont tournant à 46 % du trajet et l'arrivée à la Gare à 86 %.
- 41: la tour de l'Horloge entre dans le cadre vers le Port, à 76, 80, 84, 88 et 93 % du trajet et à l'arrêt: elle glisse depuis le bord droit avec son avenue, entière dès 80 %, et finit aux deux tiers de l'image.
- 42: prise dans le jeu, à deux navigateurs, une image toutes les demi-minutes de jeu: l'entrée à la Gare vue de la rame, de 10 h 49 à 10 h 53. Verrières, tour et place passent en entier, le cadran donne la bonne heure; la rue ne revient que rame arrêtée. Le bandeau couvre la rame parce que la fenêtre est petite (960 x 540).
- 43: le Port, rame arrêtée, à 21 h 30, 35, 40, 45, 50, 55, puis 22 h 05 et 22 h 15 (page d'essai, l'heure avancée quart de minute par quart de minute): les passants rentrent un par un, à leur taille, et ne quittent la scène que hors du cadre. Ceux qui restent sont les flâneurs du quai et la part de la nuit.
- 44: un arrêt, image par image, vue de près (page d'essai): la rame s'arrête, les portes s'ouvrent, ceux qui descendent s'en vont un par un, puis les autres montent; les portes sont ouvertes tout du long.
- 45: les mots croisés du café (scène « En attendant la demie »), jeu réel à deux navigateurs, 1536 x 864, après une erreur: en haut celui des cinq cases, en bas celui des sept; grille, définition, choix et retour tiennent ensemble.
- 46: caméra du jeu, 10 h, pour le contrôle des portes et vitrines du 30 décembre. En haut l'arrêt « Gare »: rien ne gêne. Au milieu la maison des Tramways: le poteau du plan des lignes est devant la vitrine de l'horlogerie, le banc devant le primeur et la boulangerie. En bas le dépôt: la pile de traverses et la colonne d'affiches sont aux deux bouts du passage piéton, qui mène à la porte de la halle.
- 47: la carte des consignes placée par le jeu, fenêtre de 1536 x 864 dès le début: en haut le café (cinq cases, sept cases), en bas le cinquième (aux portes, au plan). Aucune tête n'est cachée; au cinquième, chez celui des portes, la carte reste au centre et couvre les corps. La planche 45, prise avant, la montrait toujours au centre.
- 48: la portière visée (JD06), à gauche avant, à droite après, 1536 x 864, agrandi deux fois; en haut la première portière, en bas la deuxième. Avant, une ligne autour de toute la rame coupait le marchepied; après, elle entoure le marchepied de la portière où l'on monterait. Pas d'encadrement vertical: vu d'en haut, il se tassait en trait noir contre la caisse.
- 49: le même liseré dans les cas moins courants, 1536 x 864, agrandi. En haut: marchepied sorti d'un cinquième environ, puis des quatre cinquièmes (le trait suit son bord), puis de nuit à 21 h 31. En bas: caméra tournée d'un quart d'un côté (le quai devant la rame), puis de l'autre, de jour et de nuit: la rame est alors devant le joueur, elle s'efface, et le trait se voit à travers sa caisse, sans le marchepied.
- 50: le liseré après correction, 1536 x 864, agrandi, le jour en haut, la nuit en bas. De gauche à droite, dans l'ordre joué: quart de tour côté quai, quart de tour de l'autre côté (la caisse s'efface, le trait se cache), puis retour à la vue de départ: il est revenu.
- La tour de loin se voit du Port et du quai qui le suit. Vers la Gare on ne la montre pas: elle passerait derrière la rame avant de revenir devant (`distantTowerFrom`).
- Le fond a une période de 96 m et chaque arrêt y a sa place (`mid.at`, `far.at`): quatre arrêts, quatre fonds.
- 14: le carrefour de la rue du Terminus (21 h 29): candélabres sur leurs terre-pleins, rien sur la voie.

Fin de course au sud: la Ceinture roule 120 m après l'arrêt; sa queue est alors à 31 m de la palissade, pour 26,4 m de vue au plus large (`tests/tramway.test.ts`).

Mesures: rame de 2,44 m de large hors tout (le rendu et les essais de collision comptent la même; pour bloquer un joueur, le jeu prend 2,94 m, comme pour tout train) et 3,05 m de haut, deux caisses; 2 800 triangles par rame. À l'écran de l'arrêt, trois rames, le fil et les portails ajoutent 11 000 à 12 600 triangles (sur 92 000) et 35 à 40 appels de dessin (sur 59), ombres comprises. Relevé du 2026-12-29, rames dans la mesure, tous les points du graphe à 7 h 30 et 18 h 17, vue de 28 m: au pire 113 404 triangles (ouest du quai 9), 81 347 triangles et 108 appels à l'arrêt, pour un plafond de 136 000 (`tests/rendu/tramway-rames.test.ts` garde les points de l'arrêt).

Voyage, vrais modèles, voile de la rame compris: 27 appels de dessin au pire pour un plafond de 29, 58 635 triangles pour 60 000 (`tests/rendu/tramway-ville.test.ts`). Avant la tranche 5, la mesure ne portait que sur la rame provisoire; avec les vrais modèles, la rame et la rame croisée en ajoutaient une dizaine. Les pièces fixes d'une caisse sont maintenant soudées.

## Annonces liées à un décor (tranche 4)

Relevé sur toutes les courses des deux lignes, quatre jours, temps clair et pluie, détails vus ou non: chaque phrase commence après l'entrée de son décor et finit avant sa sortie. Silence entre deux phrases, au dixième de seconde, sur les deux lignes, détails vus ou non: 1,15 s au plus (gardé à 1,2 s). Contrôlé par `tests/tramway-paroles.test.ts`.

| Trajet | Annonce | Dite | Décor à l'image |
| --- | --- | --- | --- |
| ceinture vers Arcades (14.6 s) | Arcades. Commerces. Gardez vos sous: ils sont mieux chez vous. | 10.5 à 14.6 s | arcades: 10.2 à 14.6 s |
| ceinture vers Arcades (14.6 s) | Arcades. On regarde, on ne touche pas. | 10.5 à 14.6 s | arcades: 10.2 à 14.6 s |
| ceinture vers Arcades (14.6 s) | Gisèle ralentit toute seule devant les vitrines. Je l'ai prise sur le fait. | 10.5 à 14.6 s | arcades: 10.2 à 14.6 s |
| ceinture vers Arcades (14.6 s) | Les Arcades arrivent: tout y brille, surtout ce qu'on ne peut pas payer. | 10.5 à 14.6 s | arcades: 10.2 à 14.6 s |
| ceinture vers Arcades (14.6 s) | Regardez, un potager sur une péniche ! Le chat surveille les radis, pas les souris. | 3.2 à 7.3 s | quai: 0.0 à 7.9 s |
| ceinture vers Gare (20.8 s) | Arrivée prévue. Arrivée effective. Aucun commentaire. | 16.1 à 20.8 s | tour: 16.1 à 20.8 s |
| ceinture vers Gare (20.8 s) | En bas, des aiguilleurs jouent aux boules. Ils s'arrêtent pile à l'heure du train. | 10.8 à 15.6 s | viaduc: 10.2 à 17.7 s |
| ceinture vers Gare (20.8 s) | Gare. Douze horloges. Choisissez-en une et tenez-vous-y. | 16.1 à 20.8 s | tour: 16.1 à 20.8 s |
| ceinture vers Gare (20.8 s) | La Gare approche. Vos valises aussi, si vous les avez oubliées à la consigne. | 16.1 à 20.8 s | tour: 16.1 à 20.8 s |
| ceinture vers Gare (20.8 s) | La Gare. Levez la tête: l'heure est tout en haut. | 16.1 à 20.8 s | tour: 16.1 à 20.8 s |
| ceinture vers Gare (20.8 s) | La boucle est bouclée. Elle a tenu. Je lui dirai bravo quand elle n'écoutera pas. | 16.1 à 20.8 s | tour: 16.1 à 20.8 s |
| ceinture vers Hauteurs (14.6 s) | Dans le mur, une cave: trois tonneaux, et une chaise tournée vers les trams. | 7.1 à 11.1 s | tunnel: 6.5 à 11.7 s |
| ceinture vers Hauteurs (14.6 s) | Hauteurs. Respirez: c'est compris dans le ticket. | 10.5 à 14.6 s | jardins: 10.2 à 14.6 s |
| ceinture vers Hauteurs (14.6 s) | Hauteurs. Vue dégagée. Je regarde les rails. | 10.5 à 14.6 s | jardins: 10.2 à 14.6 s |
| ceinture vers Hauteurs (14.6 s) | Les glycines des Hauteurs. Quand la fenêtre est ouverte, on les a gratuitement. | 10.5 à 14.6 s | jardins: 10.2 à 14.6 s |
| ceinture vers Hauteurs (14.6 s) | Les glycines empiètent sur le gabarit. J'ai écrit trois fois. | 10.5 à 14.6 s | jardins: 10.2 à 14.6 s |
| ceinture vers Port (14.6 s) | Là, sur le pont: le pontier sèche ses chaussettes. Il l'ouvre avec beaucoup de précaution. | 7.1 à 11.1 s | tournant: 6.5 à 11.7 s |
| ceinture vers Port (14.6 s) | Port en vue. Le canal est mouillé. Je n'ai rien d'autre à signaler. | 10.5 à 14.6 s | quai: 10.2 à 14.6 s |
| ceinture vers Port (14.6 s) | Port. Attention à la marche: elle est mouillée. | 10.5 à 14.6 s | quai: 10.2 à 14.6 s |
| ceinture vers Port (14.6 s) | Voilà le Port. Gisèle sent l'eau avant de la voir. | 10.5 à 14.6 s | quai: 10.2 à 14.6 s |
| ceinture vers Port (14.6 s) | Voilà le pont tournant. Il s'ouvre le soir pour une péniche. Elle ne dit jamais merci. | 6.6 à 10.4 s | tournant: 6.5 à 11.7 s |
| rapide vers Arcades (16.7 s) | Arcades en vue. Direct, j'avais dit. | 12.1 à 16.7 s | arcades: 11.9 à 16.7 s |
| rapide vers Arcades (16.7 s) | Pont. Dévers. Accrochez-vous avant, pas pendant. | 7.4 à 12.0 s | pont: 7.4 à 13.5 s |

## Demandes au plan d'Hautefonte (rien n'y a été touché)

Coordonnées d'avant le décalage de la Gare: ajouter 280 à chaque y.

- `rampe-tram` (coordonnées actuelles), aujourd'hui un bâtiment fermé à toit plat. Attendu:
  - emprise gardée (x 200 à 208, y 316 à 357), à ciel ouvert: ni toit ni façade au sud;
  - deux murs latéraux de 0,25 m, donc 7,5 m libres entre eux: voies à x 202 et x 206, caisse de 2,44 m, 0,5 m de jeu au moins de chaque côté;
  - tablier en pente de 0 m (y 357) à 3,8 m (y 316), soit 9,3 %; murs un mètre au-dessus du tablier; ouverture sud sur toute la largeur; rien à moins de 4,6 m au-dessus des rails (le fil);
  - les deux voies prolongées au nord de y 357, avec leur altitude, sur la rampe puis le viaduc, assez loin pour que la rame sorte de la vue: 40 m après le dernier endroit où l'on marche (27 m de vue, 13 m de rame);
  - ensuite, de mon côté: la rame suit l'altitude de la voie, `approach` s'allonge, les deux portails de façade s'en vont.
- Poteaux ou consoles du fil: absents du plan, dessinés par le rendu sur les façades.

Fait dans le plan depuis: bord du quai à x 207,4; passage piéton au sud du quai (y 379,4); portail à deux vantaux ouverts; caisse du boulevard et lanterne du dépôt hors de la voie. La foule reprend ce passage pour les correspondances et laisse passer la rame qui roule ou ferme ses portes.

## Limite connue

Quand l'heure se met à filer (8 fois l'allure), l'heure affichée met un instant à prendre l'allure: le voyageur vu du quai est posé à l'heure exacte et devance sa rame. Écart le plus grand, calculé: 0,16 minute de jeu, soit 2,4 m à 7 m/s à 60 images par seconde (1,7 m à 30); revenu sous 0,05 minute en une demi-seconde. Ensuite, et à l'allure ordinaire, rien ne se voit.

## Écarts au dossier

- Le rendez-vous d'Isma demande les Quais: remplacé par « Neuf secondes », qui tient dans le quartier de la Gare.
- Aide: la tolérance du rendez-vous s'élargit; les attentes ne sont pas réduites. Pas de filature.
- La raison de ne descendre qu'à la Gare: « Riverains seulement, jusqu'à nouvel ordre ». Aucun papier du joueur n'y change rien (le visa et le badge se gagnent dans ces quartiers). À l'ouverture d'un quartier, retirer `closed` de sa fiche, la réplique de `jo-accueil.json` et l'objectif `visas-restants` de `le-bureau-512.json`.
- La Rapide roule mais reste fermée: rien ne donne encore les visas complets, donc le badge.
- Jo ne parle à quai qu'entre 14 h et 15 h, et remercie le lendemain.
- Foule: elle monte à une rame toutes les 6 minutes (`tests/foule-ville.test.ts`), l'horaire en donne une toutes les 12: une fois sur deux, elle attend.
- Horaire: une rame de plus à 22 h 30 (décision de la conversation maître, 2026-12-29); l'avis des Tramways la dit aussi.
- Tant que Port, Arcades et Hauteurs sont fermés, la Ceinture s'annonce comme une promenade (durée et prix avant de payer); chaque tronçon a un détail à voir par la vitre, noté à l'Indicateur.
