# Hautefonte: synthèse des trois revues (2026-12-28)

Commit relu: 149cb03 (base 1038051c). Sources: `revue-code.md` (C), `revue-visuelle.md` (V), `recette.md` (R). Chaque bloquant et chaque important a été contrôlé par un second membre chargé de le réfuter. Les mineurs ne l'ont été qu'en partie: ils portent « non contrôlé » le cas échéant. Chemins relatifs à `games/la-petite-ligne-2`; `plan/`, `quetes/`, `scenes/`, `dialogues/`, `services/` sont sous `donnees-src/lieux/hautefonte/`.

**1 bloquant, 18 importants, 27 mineurs, et 1 condition d'ouverture.** Le parcours va au bout à deux navigateurs, de l'arrivée au visa. Aucune impasse d'histoire trouvée. Est-ce une métropole ? Pas encore: oui sur la place aux heures de pointe et dans le hall du siège, non dans les rues, sur les quais et à l'arrêt du tram.

## Bloquant

| N° | Constat | Preuve | Correction | Fichiers | Taille |
|---|---|---|---|---|---|
| S01 (V01) | Des immeubles entiers manquent puis surgissent: 9 sur 45, dont la brasserie (absente pendant 5,9 m de marche, chargée à 5,1 m du joueur) et le siège | visuel-01 à 04, controle-01; chemin rejoué avec les classes du jeu, pas dans une partie lancée | Charger un immeuble dès que son emprise touche le disque de chargement, et non son centre; test par immeuble | `src/rendu/lieu/terrain-rendu.ts`, `grand-lieu.ts`, `tuiles.ts` | vrai morceau |

## Importants

« Déclaré »: provisoire déjà écrit dans le dépôt; le constat dit qu'il se voit, pas qu'il a été oublié.

| N° | Constat | Preuve | Correction | Fichiers | Taille |
|---|---|---|---|---|---|
| S02 (R14) | À faim 0, les comptoirs refusent (« Trop faim, mange d'abord »), même celui de Léonce qui vend la soupe | reproduit deux fois en simulation | Ajouter `desk` et `browse` aux actions permises, avec un test | `src/simulation/regles/reglages.ts`, `tests/blocage-besoins.test.ts` | petite tâche |
| S03 (C07, R06, R07) | Textes faux du service: « personne n'a attendu » faux 7 fois sur 7 quand la prime tombe; « Trop tard » quand on reprend soi-même sa casquette; « 1 partis » | graines 1 à 8; recette-15 | Dire « prime de rapidité »; distinguer `cancelled` et `expired`; singuliers | `src/interface/service/textes.ts`, `src/interface/service/index.ts` | petite tâche |
| S04 (C01) | Le service sonne comme une cueillette (34 fois), joue « réussite » 37 fois et deux sons de pièces; la cuisine est muette; les tables penchent et lâchent des feuilles (feuilles: lu dans la fonction, non vu à l'écran) | sons listés par test, deux fois | Un clip propre au service, son et retour visuel ensemble; `onCue` à chaque coup de cuisine; un seul son de pièces | `src/audio/donnees/evenements.json`, `donnees/commun/gestes/`, `src/simulation/service/reglages.ts`, `src/interface/service/index.ts`, `tests/sons-service.test.ts` | petite tâche |
| S05 (R01) | « Tu comptes les portes » s'affiche chez le joueur resté dans la rue | recette-07; simulation dans les deux sens | Texte sans « tu » pour l'absent, ou scène réservée aux présents avec rattrapage | `scenes/onze-portes.json`; à défaut `src/simulation/scenes/lecteur.ts` | petite tâche (texte) ou vrai morceau (public de scène) |
| S06 (R02) | Tabliers à prendre en 63 s réelles après midi, dialogue compris. Gravité discutée: la variante donne quand même le visa | recette-11; 62,6 s mesurées | `lastStart` à 780 (13 h); reprendre « avant la demie »; relancer `service-rythme` | `services/midi-pile.json`, `dialogues/leonce-visa*.json`, `quetes/le-bureau-512.json` | petite tâche |
| S07 (R12) | Aucun lit à Hautefonte: le dortoir promis par le 05 n'existe pas et n'est pas annoncé | 0 meuble `sleep`; sommeil à 0 après 43 min | Poser le dortoir des cheminots à la gare | `plan/interieurs/`, `plan/dehors/batiments.json` | vrai morceau |
| S08 (C02, point 2) | Voile de cuisine et file d'attente écrits pour la seule Brasserie du Terminus, sans que le schéma le dise | lu dans le code | Déclarer dans la fiche le côté de la cuisine et le point d'attente. À faire avant tout second service | `src/interface/service/index.ts`, `src/rendu/service/clients.ts`, `src/donnees/schemas/service.ts`, `donnees/_gabarits/service.jsonc` | vrai morceau, petit |
| S09 (V02) | Foule à une seule silhouette, têtes nues sans cheveux (65 %). Déclaré | visuel-13, 17, 18 | Des cheveux tout de suite, puis 4 silhouettes | `src/rendu/foule/silhouette.ts`, `reglages.ts` | petite tâche, puis vrai morceau |
| S10 (V03) | Aucun tram; les rails entrent dans une façade. Déclaré | visuel-07, 08, 10 | Deux portails sombres en attendant; puis rampe et motrice à l'heure | `plan/dehors/batiments.json`, modèles, horaire | petite tâche, puis vrai morceau |
| S11 (V04) | Pied de la tour de l'Horloge: 10 m de mur nu, sans la porte prévue au plan | visuel-06, controle-03 | Porte, soubassement, plaque, horloge basse | `src/rendu/lieu/terrain-rendu.ts` | vrai morceau |
| S12 (V05) | Le porche de la gare est une rue à ciel ouvert, rien ne dit « hall ». Déclaré | visuel-31, 32 | Arche, horloge suspendue, sol distinct, ombre de la verrière | `plan/dehors/batiments.json`, `sols.json`, un modèle | vrai morceau |
| S13 (V06) | Bordures de trottoir déchirées aux coins (115,117; 125,151; 176,109; 40,48) et devant le siège | visuel-20, 40, 41, controle-02, recette-07 | Calculer les trottoirs par soustraction; retirer les tronçons sans chaussée | `plan/dehors/chemins.json`, `sols.json`, fabrication de la carte, `src/rendu/lieu/relief-sol.ts` | vrai morceau |
| S14 (V07) | L'abri du tram tourne le dos à la voie | visuel-09, 10 | Rotation 3, vérifier le recul au bord du quai | `plan/dehors/mobilier.json` (par l'Atelier) | petite tâche |
| S15 (V08, V17, V24, R09) | Porte peinte de la brasserie à 1,25 m de la porte réelle (0,55 m au siège), lanternes sur la vitre; nom de la brasserie absent (déclaré) | visuel-26, 27, controle-05, recette-10 | Caler la travée peinte sur la porte du plan; enseigne « Brasserie du Terminus » | `src/rendu/lieu/devantures-peintes.ts`, `reglages-immeubles.ts`, `plan/dehors/batiments.json` | vrai morceau |
| S16 (V09) | Immeubles effacés sur fond noir aux abords de la gare: consigne 28 % de l'écran, porche 23 % (37 % au pire, collé à une façade) | visuel-20, 34 | Emprise en pierre sombre hachurée et pied de mur, au lieu du noir | `src/rendu/lieu/grand-lieu.ts`, `src/rendu/encre/matiere.ts` | vrai morceau |
| S17 (V10) | Arrêt du tram et centre de la place sans lampe à 22 h 30 | visuel-11, 16 | Lampes à l'abri, au quai et au terre-plein. Attention: le moteur n'en allume que 6 à la fois (`matiere.ts:72`) | `plan/dehors/mobilier.json` (par l'Atelier) | petite tâche |
| S18 (V11) | Brasserie sans client à midi hors du service (Léonce, lui, est à son poste). Choix écrit du lot H0w | visuel-43, 45, controle-04 | 8 à 14 clients de décor, hors des places du service | `src/simulation/foule/terrasses.ts`, `src/rendu/foule/couche.ts`, `foule.json` | vrai morceau |
| S19 (V12, V22, R10) | Cinquième étage du siège en décor de ferme d'Aubrune; ni portes ni numéros alors que le récit les fait compter; plan mural dans le passage | visuel-53 à 56, recette-08 | Style `administration`; plan contre un mur; portes ou plaques 501 à 511 | `plan/interieurs/siege-cinquieme.json`, `src/rendu/lieu/reglages-pieces.ts` | petite tâche (style, plan), vrai morceau (portes) |

## Condition d'ouverture du chapitre

- **S20 (R15)**. Aucun retour à Aubrune (`links: []` des deux côtés, aucun meuble `travel`): bloquant le jour où `open` est retiré, sans effet aujourd'hui. Poser la liaison, et l'inscrire avec le dortoir (S07) au point 5 du README du lieu. Fichiers: `lieu-du-jeu.json`, `donnees/lieux/aubrune/lieu.json`, `README.md` du lieu. Vrai morceau.

## Mineurs

Petites tâches sauf mention.

| N° | Constat | Fichiers | Contrôlé |
|---|---|---|---|
| S21 (C03) | Mauvaise assiette: 6 s de patience à chaque appui, sans son | `src/simulation/service/index.ts`, `src/audio/donnees/evenements.json` | oui |
| S22 (C04) | Échec de chargement de l'écran du service fatal à la partie (très improbable) | `src/interface/service/a-la-demande.ts` | oui |
| S23 (C05) | Crochets inversés, meubles en double, service inconnu acceptés au chargement | `src/simulation/service/valider.ts` | oui, sauf service inconnu |
| S24 (C06) | Réplique de départ des clients écrite, jamais dite | `src/simulation/service/lecture.ts`, `src/interface/service/index.ts` | oui |
| S25 (C02, points 1, 3, 4) | Créneaux superposés mélangés; « Reviens à midi » en dur; son de plonge lié à un objet | `src/simulation/service/index.ts`, `src/interface/textes.ts`, `evenements.json` | oui |
| S26 (C08) | `pnpm nouveau client-type` range la fiche dans le dossier jetable | `outils/nouveau.ts`, `donnees/README.md` | non |
| S27 (C09) | Besoin à 0 ignoré pendant le service, écrit nulle part | README du service, un test | non |
| S28 (C10) | Carte des pourboires montrée un instant avant la scène du visa (non prouvé à l'écran) | `src/interface/service/index.ts` | non |
| S29 (C11) | Événements et texte sans usage | `src/simulation/service/evenements.ts`, `src/interface/service/textes.ts` | non |
| S30 (C12) | Le parcours à deux navigateurs se saute en silence; il faut aussi construire `sdk-dev`, dit nulle part | une commande dédiée, README | non |
| S31 (V13) | Vitrines toutes allumées jusqu'à 23 h; brasserie 22 h dans sa fiche, 23 h à ses lanternes. À trancher avec le nombre de lumières voulu à 22 h | `src/rendu/lieu/reglages-immeubles.ts`, `commerces/brasserie-du-terminus.json` | oui |
| S32 (V14) | L'autorail frôle le pilier de la grille (0,16 m) | `plan/dehors/zones.json` | oui |
| S33 (V15) | Étal de la lampisterie sans lampes | `plan/dehors/mobilier.json` | non |
| S34 (V16) | Terrasses en meubles de ferme | `plan/dehors/mobilier.json` | non |
| S35 (V18) | Deux réverbères à 2 m l'un de l'autre | `plan/dehors/mobilier.json` | non |
| S36 (V19) | Aiguillage du dépôt en morceaux (vrai morceau) | tracé de la voie dans `plan/dehors/` | non |
| S37 (V20) | 27 fois le même fiacre à l'arrêt (vrai morceau) | modèles, `plan/dehors/mobilier.json` | non |
| S38 (V21) | Passants l'un dans l'autre | `src/rendu/foule/evitement.ts` | non |
| S39 (V23) | Étal garni toute la nuit sans marchande | `plan/dehors/mobilier.json` | non |
| S40 (R03) | L'objectif de l'arrivée ne parle pas de la consigne | `quetes/le-bureau-512.json`, `scenes/terminus-pour-vous.json` | non |
| S41 (R04) | « Voilà la Ceinture ! » sans rame; ticket vendu et inutilisable. Garder l'attente, changer le texte | meuble `abri-de-tram`, commerce du kiosque, `dialogues/nanou-accueil.json` | oui |
| S42 (R05) | Demander un plan à Nanou obtient une réponse sur le siège | `dialogues/nanou-accueil.json` | non |
| S43 (R08) | Le second joueur est accueilli par « Hein ? Ah, c'est toi » à sa première rencontre | `dialogues/nanou-quotidien.json`, `gaspard-quotidien.json` | oui |
| S44 (R11) | Corbière donne rendez-vous dans des archives qui n'existent pas encore | `dialogues/corbiere-premiere-visite.json` | non |
| S45 (R13) | Pas de « Plus tard » chez Nanou ni Corbière | les deux dialogues d'accueil, ou le 05 | non |
| S46 (R16) | `onze-portes` perdue si Corbière est vu pendant `quatre-visas` (rare) | `quetes/le-bureau-512.json`, `scenes/onze-portes.json` | trouvé par le contre-expert, non recontrôlé |
| S47 (R17) | Faim qui baisse en dialogue et horloge qui tourne en scène, contre le cahier | `src/simulation/noyau/horloge.ts`, besoins | trouvé par le contre-expert, non recontrôlé |

Les propositions de texte mot à mot sont dans `recette.md`, « Textes relus ».

## Cadres vides

Six cadres dont le vide de midi ou de pointe n'est pas déclaré voulu, ou ne l'est qu'en partie (surfaces à l'oeil, sur 240 m² environ): rue du Terminus 90,140 (170 m², visuel-37); quai 9 à 8 h 15, 125,29 (150 m², visuel-33); parvis ouest 104,58 (140 m², visuel-29); carrefour Lampisterie et Terminus 121,131 (130 m², visuel-22); devant le dépôt 208,108 (130 m², voulu en partie, visuel-38); rue des Aiguilleurs 48,118 (120 m², visuel-04). La nuit, place 121,72 et 121,82: vide voulu, noir non voulu (S17). Propositions par cadre dans `revue-visuelle.md`. Non passés par la contre-expertise.

**Ce qui ferait le plus pour la métropole, après S01**: un tram qui passe (S10), une foule variée jusque sur le quai et en salle (S09, S18), des véhicules qui roulent, un porche qui dit « gare » (S12), une nuit éclairée (S17).

## Lots proposés

Les lots 1 à 4 et 6 ne partagent aucun fichier et peuvent partir ensemble. Les lots 5, 7 et 8 touchent la même source de plan que les lots 1 ou 4 (`batiments.json`, `mobilier.json`): à lancer après eux, l'un après l'autre.

1. **Moteur des immeubles**: S01 d'abord, puis S11, S15, S16, S31 (mêmes fichiers de `src/rendu`).
2. **Service**: S03, S04, S21, S22, S24, S27 à S29; puis S08, S23, S25.
3. **Règles et textes de l'histoire**: S02, S05, S06, S40 à S47.
4. **Pose par l'Atelier**: S14, S17, S19, S33 à S35, S39.
5. **Sols et voies**: S13, S32, S36.
6. **Foule**: S09, S18, S38.
7. **Modèles**: S10, S12, S37.
8. **Avant l'ouverture**: S07, S20, S26, S30.

## Réfutés ou corrigés

| Affirmation d'origine | Raison |
|---|---|
| Une coupure n'écrit pas la sauvegarde (recette) | Faux dans Duo: la plateforme demande une écriture (`platform.ts:925`, lu, non exécuté); le testeur a vu le faux hôte |
| Bordures déchirées à 43,118 (V06) | Droites et continues sur 32 m (controle-02) |
| « Pas même Léonce » dans la salle (V11) | Il est à son poste (controle-04) |
| 38 % d'écran noir dès qu'on marche du mauvais côté (V09) | Vrai collé à la façade seulement; 9 % trois mètres plus loin |
| Une autre plonge demande de toucher au moteur (C02, point 4) | C'est une ligne de données |
| 50 minutes pour retrouver midi (R02) | 278 s à deux à l'abri; 50 min si l'on ignore l'abri |
| Rien ne dit « gare » (V05) | Un fronton « HAUTEFONTE » à horloge et une marquise existent; le manque porte sur le porche |

Gravités changées: C07 et R12 montent en important, V13 descend en mineur.

## Joué, et non vérifié

- **Joué à deux navigateurs**: arrivée, consigne, kiosque, guichet, cinquième étage, Léonce à midi et à 10 h, un service entier en temps réel (247 s; 4 servis sur 8, par lenteur du robot), coupures et reprises. Longs trajets faits par téléportation; la plupart des captures à lacet 0 alors que le jeu démarre à 45. `midi-pile.spec.ts`: 7 sur 7.
- **En simulation seulement**: service abandonné ou joué seul, bords d'horaire, étapes dans un autre ordre, faim et sommeil à 0.
- **Non vérifié**: Mac et PC réels, réseau dégradé, son entendu, images par seconde; S01 dans une partie lancée; anneaux des joueurs dans la foule; critères L1 et L2; suite complète de tests.
- À surveiller: le lot principal pèse 2 647 496 octets pour un plafond de 2 700 000.
