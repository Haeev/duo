# Recette à deux joueurs: Hautefonte, chapitre 2 (commit 149cb03)

> Gravités révisées après contre-expertise: voir la section en fin de rapport et `synthese.md`.

Testeur: qa-testeur. Date: 2026-12-28. Jeu: `games/la-petite-ligne-2`, Hautefonte montée et ouverte dans une copie détachée (`pnpm build`, `pnpm --filter @duo/sdk-dev build`, `pnpm lieu hautefonte`, copie de l'histoire, `open` retiré), servie par Vite comme dans `tests/e2e/midi-pile.spec.ts`. Deux Chromium en rendu logiciel sur une seule machine. Le jeu livré n'a pas été touché.

## Verdict

- **Aucun bug bloquant** observé: le parcours de l'arrivée voie 9 bis au visa de la brasserie va au bout, au clavier, hôte et invité.
- **2 bugs importants, 11 mineurs.**
- `tests/e2e/midi-pile.spec.ts` relancé tel quel: **7 parcours sur 7 réussis en 5,5 min**. Le premier lancement échouait 7 fois sur 7 faute de `pnpm --filter @duo/sdk-dev build` (pages du faux hôte absentes), qu'aucun README du parcours ne dit: ce n'est pas un défaut du jeu.
- Suite rapide ciblée (8 fichiers d'Hautefonte et du service): 57 réussis, 1 rouge connu (`portraits-hautefonte`, Léonce sans portrait).

## Ce qui a été réellement joué

| Étape ou cas | Deux navigateurs | Simulation | Pas joué, et pourquoi |
|---|---|---|---|
| Arrivée: scène, rôles, consigne | oui; marche de 46 m jusqu'à la consigne à la touche D (invité) | | La vraie scène de départ d'Aubrune: la partie commence au début de la scène d'arrivée |
| Gaspard, les deux en même temps | oui | | |
| Kiosque: Nanou à deux en même temps, choix, plans, boutique, carnet | oui | | Aucun achat validé. Le choix « Un plan » a été lu dans les données, pas joué |
| Porte du siège, hall, Prudence (invité seul, « Plus tard, les visas »), badges, visas | oui | | Choix « On commence où ? » |
| Escalier, cinquième, scène des onze portes, Corbière, thé (invité seul) | oui; une partie du couloir franchie par la sonde | | |
| Léonce: consigne à 12 h, rappel, refus « trop tard » aux tabliers | oui | | |
| Léonce à 10 h, « Tu nous montres ? », visa par la variante | oui | | « On reviendra pour midi », puis retour à midi |
| Service du midi **entier en temps réel** (247 s), deux robots au clavier, échange de postes, fin, visa, pourboires | oui: 4 servis sur 8, 1 perdu, 1,50 € | rythme: 6 graines, 8 servis sur 8, 4,90 à 5,65 € | Les 4 clients manquants viennent de la lenteur de mon robot, pas du jeu |
| Coupure et reprise: récit d'arrivée, conversation du guichet, service | oui (fermeture du navigateur invité, puis « Héberger et continuer ») | | Réseau dégradé (latence, pertes), coupure côté hôte |
| Abri du tram, carte, habitants, sac, collections, réglages | oui | | Lecture à l'écran des affiches et objets à lire: relus dans les données seulement |
| Abandon du service, un seul tablier, service sans personne, reprise en plein geste, fenêtre horaire | | oui | |
| Étapes dans un autre ordre (brasserie avant l'escalier) | | oui (`visa-brasserie.test.ts`) | |
| Étapes 7 à 10 (bains, bazar, radio, badge de service) | | | Pas construites, et annoncées à venir au carnet |

Limites de la méthode:

- Les longs trajets (vers le kiosque, le siège, les comptoirs) sont faits par la sonde (téléportation), les derniers mètres, les portes et les actions au clavier. Les codes envoyés sont `KeyW`, `KeyA`, `KeyS`, `KeyD` (Z Q S D d'un AZERTY).
- La plupart des captures sont à lacet 0, comme `midi-pile.spec.ts`. **Le jeu démarre à lacet 45**: les images 08 et 10 sont à la vue par défaut.
- Sauvegardes de départ fabriquées par étape.

## Bugs

### Bloquant

Aucun.

### Important

**R01. Une scène à rôles s'affiche chez le joueur qui n'est pas sur place**
- Étapes: étape `escalier` ouverte; l'un reste ailleurs (rue, brasserie), l'autre monte au cinquième.
- Attendu: la moitié « portes » ou « plan » n'est donnée qu'à qui est à l'étage, ou le texte dit ce que l'autre a vu.
- Obtenu: l'absent, sous la pluie devant le siège, lit « Tu comptes les portes, du doigt: 501, 502... ». Fréquence: 1 essai en navigateur sur 1 où l'autre était dehors, 2 sur 2 en simulation (chaque rôle).
- Preuve: `images/recette-07-onze-portes-dans-la-rue-hote.webp`.
- Correction proposée: ne jouer la scène qu'aux joueurs présents, avec une ligne de rattrapage pour l'autre (05, section 1, rattrapage 1); à défaut, réécrire les répliques sans « tu comptes ».
- Fichiers: `donnees-src/lieux/hautefonte/scenes/onze-portes.json`, `src/simulation/scenes/`.
- Taille: petite tâche (texte) ou vrai morceau (public de scène).

**R02. La fenêtre pour commencer le service dure 63 secondes par journée de 50 minutes**
- Étapes: arriver à la brasserie à 12 h, parler à Léonce (4 pages), prendre les tabliers.
- Attendu: le temps de comprendre et de se placer à deux.
- Obtenu: les tabliers ferment à 12 h 30 (63 s réelles après midi, mesuré en simulation). L'horloge tourne pendant la conversation. Passé 12 h 30: « Le service est parti ». Aucun lit à Hautefonte pour sauter au lendemain (voir R12): attendre le prochain midi prend environ 50 minutes, hors attente à deux à l'abri (vitesse x12, par bonds de 10 minutes).
- Preuve: `images/recette-11-service-trop-tard-hote.webp`; simulation « fenêtre 63 s »; en jeu, 12 h 01 à 12 h 22 pendant la lecture de la consigne (captures comprises, donc plus lent qu'un joueur).
- Ce qui limite la gravité: la variante « Tu nous montres ? » donne le visa (sans la recette ni les pourboires).
- Correction proposée: porter `lastStart` à 13 h (le service finit à 14 h, `arrivalPlan` réduit déjà les couverts) ou geler l'horloge pendant cette consigne; reprendre « avant la demie » dans les répliques et l'objectif.
- Fichiers: `services/midi-pile.json`, `dialogues/leonce-visa*.json`, `quetes/le-bureau-512.json`.
- Taille: petite tâche, puis relancer `service-rythme.test.ts`.

### Mineur

**R03. Le carnet de l'arrivée ne parle jamais de la consigne**
- Étapes: finir le récit d'arrivée, ouvrir le carnet. Obtenu: « Descends sur le quai de la voie 9 bis » alors qu'on y est. La consigne n'est dite que par la carte en bas d'écran, et « au bout du quai » ne dit pas lequel (le bout ouest est à côté du point de départ). 2 essais sur 2.
- Preuve: `images/recette-02-consigne-objectif-hote.webp`.
- Correction: objectif « Porte ta valise à la consigne, au bout du quai, côté hall. ». Fichiers: `quetes/le-bureau-512.json`, `scenes/terminus-pour-vous.json`. Petite tâche.

**R04. « Voilà la Ceinture ! » et aucune rame**
- Étapes: à l'arrêt « Gare », « Attendre » à l'abri. Obtenu: compte à rebours « On attend la Ceinture: 10 min », puis « Voilà la Ceinture ! », rien ne passe, alors que le carnet dit ses rames en révision. Nanou vend aussi un ticket de tram inutilisable et conseille d'en prendre un. 1 essai sur 1.
- Preuve: `images/recette-12-abri-ceinture-hote.webp`; journal: « notice=Voilà la Ceinture ! ».
- Correction: retirer la brique `wait` de l'abri (ou texte « en révision ») et le ticket tant que la ligne est fermée; reprendre la réplique `n4` de Nanou. Petite tâche.

**R05. Nanou répond à une question qu'on n'a pas posée**
- Étapes: parler à Nanou, choisir « Un plan, s'il vous plaît. ». Obtenu d'après les données: les deux choix mènent à « Le siège ? La grande bâtisse... ». Le plan est donné à la fin.
- Correction: une réplique propre au choix du plan. Fichier: `dialogues/nanou-accueil.json`. Petite tâche.

**R06. « 1 partis sans manger »**
- Étapes: finir un service avec un seul client perdu. Attendu: « 1 parti sans manger ». Même défaut pour « 1 clients servis sur 8 ».
- Preuve: `images/recette-15-fin-service-hote.webp`. Fichier: `src/interface/service/textes.ts` (formes au singulier, comme `door`). Petite tâche.

**R07. Le bonus annonce « personne n'a attendu » alors que certains ont attendu**
- Étapes: servir au moins 5 clients sans attente, sur 8. Obtenu: le bonus est compté par tranche de 5 clients calmes (`close()`), le texte parle de tous.
- Correction: « dont {sous} de bonus: du service sans attente ». Fichier: `src/interface/service/textes.ts`. Petite tâche.

**R08. Parler en même temps: le second est accueilli comme une connaissance**
- Étapes: les deux joueurs appuient ensemble sur Espace au kiosque, ou à la consigne. Obtenu: l'un a l'accueil, l'autre « Hein ? Ah, c'est toi. » (Nanou) ou une anecdote (Gaspard), à la toute première rencontre. Vu aux deux endroits, 1 essai chacun.
- Correction: réplique « première fois » pour le second (« Attends ton tour, j'ai une bonne oreille pour un seul à la fois. »). Petite tâche.

**R09. La brasserie n'affiche pas son nom**
- Étapes: se tenir devant la porte à la vue par défaut. Obtenu: des devantures « CAFÉ », aucune enseigne « Brasserie du Terminus ». À lacet 0, la porte, tournée à l'ouest, ne se voit pas.
- Preuve: `images/recette-10-brasserie-devanture-hote.webp`. Fichier: `plan/dehors/batiments.json` (`enseigne`). Petite tâche.

**R10. Cinquième étage: ni portes ni numéros, et un plan qui barre le couloir**
- Obtenu: le récit annonce « Onze portes » et fait compter « 501, 502 », l'image ne montre que des cloisons basses ouvertes. Le plan mural est posé au bout d'une cloison, dans le couloir, et arrête net un joueur qui longe ce côté.
- Preuve: `images/recette-08-cinquieme-plan-hote.webp`.
- Correction: portes ou plaques numérotées; plan contre un mur. Fichier: `plan/interieurs/siege-cinquieme.json`. Vrai morceau (portes), petite tâche (plan).

**R11. Corbière donne rendez-vous dans un sous-sol qui n'existe pas**
- Obtenu d'après les données: « Venez me voir aux archives, au sous-sol. » Aucun accès, aucun objectif, aucune mention « plus tard ».
- Correction: « Quand les archives rouvriront, venez me voir... ». Fichier: `dialogues/corbiere-premiere-visite.json`. Petite tâche.

**R12. Pas de dortoir: on ne peut dormir nulle part**
- Attendu (05, fin du chapitre 1): dortoir des cheminots à la gare, 0 €. Obtenu: aucun meuble à brique `sleep` à Hautefonte, et le README du lieu ne l'annonce pas à venir. S'asseoir rend du sommeil; à sommeil nul, parler est refusé jusqu'à ce qu'on s'assoie (lu dans le code, non joué).
- Correction: poser le dortoir, ou l'annoncer à venir. Fichier: `plan/interieurs/`. Vrai morceau.

**R13. Pas de « Plus tard » chez Nanou ni chez Corbière**
- Attendu (05, section 1, rattrapage 3): chaque dialogue d'étape propose « Plus tard ». Obtenu: seul Prudence le fait (Léonce a « On reviendra pour midi »).
- Correction: ajouter le choix, ou amender le 05. Petite tâche.

## Autres écarts et observations (sans numéro)

- Arrivée (05, étape 1): aucune valise visible, un seul joueur à la consigne suffit, et ni l'horloge arrêtée ni l'horaire ne se voient. La réplique « Départs: néant » se dit toute seule: les joueurs n'ont rien à se raconter.
- Service: le visa tombe même après un service où personne n'a été servi (simulation). Léonce dit alors « Pas mal. ».
- Service: l'étiquette « à débarrasser » d'une table passe sous le panneau des commandes (vue pendant le service entier).
- Coupure: l'écran « La partie s'est arrêtée » est clair (`images/recette-17-coupure-hote.webp`). La reprise revient à la dernière sauvegarde (récit: temps 3 vers temps 1; guichet: 9 h 05 vers 9 h 01; service repris, `images/recette-18-reprise-service-hote.webp`). La coupure ne déclenche pas d'écriture, et dans la ville ni coucher ni train n'en déclenchent: on peut perdre jusqu'aux 5 minutes de l'écriture périodique (non vérifiée). Comportement de plateforme, hors périmètre.

## Textes relus

Relus dans les données, et à l'écran pour ceux du parcours joué. Aucun tiret cadratin ni demi-cadratin. L'interface et le récit tutoient partout; les « vous » des personnages s'adressent au duo. Aucune faute d'orthographe relevée. Aucun texte coupé ni hors écran sur les captures à 1536 x 864 examinées.

| Fichiers (sous `donnees-src/lieux/hautefonte/` sauf mention) | Textes (environ) |
|---|---|
| `quetes/le-bureau-512` | 14 |
| `scenes/`: terminus-pour-vous 18, onze-portes 9, leonce-sans-vous 7, le-visa-de-leonce 5, quatre-visas 3, le-the-de-corbiere 2 | 44 |
| `dialogues/`: prudence-badge 13, nanou-quotidien 12, nanou-accueil 8, corbiere-premiere-visite 7, leonce-quotidien 6, leonce-visa-hors-creneau 5, leonce-visa-trop-tard 5, leonce-visa 4, leonce-visa-rappel 4, corbiere-quotidien 4, gaspard-accueil 3, gaspard-quotidien 5, marchande-quotidien 4, prudence-quotidien 5, huit fichiers d'une ligne | 93 |
| `services/midi-pile` 10, `clients/` 4 fois 4, `commerces/` 19, `habitants/` 7, `evenements/` 2 | 54 |
| `src/interface/service/textes.ts` | 60 |
| refus du service (`src/interface/textes.ts`) | 11 |
| affiches et objets à lire (meubles posés à Hautefonte), ardoise, règlement, manchettes | 53 |
| objets reçus, indication de la carte, porte du siège | 6 |

| Où | Avant | Après proposé |
|---|---|---|
| quête, `arrivee` | Descends sur le quai de la voie 9 bis, avec ta moitié. | Porte ta valise à la consigne, au bout du quai, côté hall. |
| `nanou-accueil`, après « Un plan » | Le siège ? La grande bâtisse... | Un plan, tout de suite. Et vous cherchez le siège, je parie: la grande bâtisse... |
| `prudence-badge`, après « Il nous a écrit. » | Ah. Un bureau sans employé. C'est rare. | Il vous a écrit ? D'un bureau sans employé. C'est rare. |
| `corbiere-premiere-visite` | Venez me voir aux archives, au sous-sol. | Quand les archives rouvriront, venez me voir, au sous-sol. |
| service, fin | {n} partis sans manger | 1 parti sans manger / {n} partis sans manger |
| service, fin | dont {sous} de bonus: personne n'a attendu | dont {sous} de bonus pour le service sans attente |

## Images (regardées une par une)

`images/recette-01` à `recette-18`: récit et horloge (01), consigne et objectif (02), comptoir de la consigne (03), Nanou (04), boutique du kiosque (05), Prudence (06), onze portes dans la rue (07), cinquième et plan (08), bureau de Corbière (09), devanture de la brasserie (10), tablier trop tard (11), abri du tram (12), salle et cuisine en service (13, 14), fin de service (15), carnet des visas (16), coupure (17), service repris (18). Les images 13, 14 et 16 viennent du parcours `midi-pile`.

## Non vérifié

- macOS et Windows réels, vrais réseau, pare-feu et latence; son (aucune sortie audio ici); images par seconde.
- La ligne « ce que tu as manqué » pour le joueur arrivé en retard (05, rattrapage 1): pas cherchée de façon ciblée.
- Le repère « Quête suivie » sur la carte quand la cible est dans un bâtiment: non identifié sur la capture, à revoir.
- Dimanche et samedi après-midi au siège (lu dans les données et les tests seulement).
- Écriture périodique de la sauvegarde; pause, réduction et redimensionnement de la fenêtre; pseudos longs ou avec emoji (plateforme, hors de cette recette).

## À tester chez le client

1. Arriver à la brasserie à midi à deux et prendre les tabliers: a-t-on le temps (R02) ?
2. Entendre les sons du service et des scènes sur le Mac et le PC.
3. Fluidité sur le PC: place de la Gare sous la pluie, et salle de la brasserie en plein service.
4. Trouver la consigne puis la brasserie sans aide.

## Questions au client (avec recommandation)

- Visa de Léonce après un service où personne n'est servi: le garder ? Recommandation: oui (rien ne punit), mais avec une réplique de Léonce différente.
- Fenêtre des tabliers: recommandation, jusqu'à 13 h.

## Apprentissages (à reporter au carnet par le manager)

- Avant `playwright test`: `pnpm build` et `pnpm --filter @duo/sdk-dev build`, sinon « le faux hôte s'est arrêté (code 1) ».
- `walk()` sur plus de 40 m avec course tourne en rond en rendu logiciel: pour une ligne droite, `holdUntil` sur une touche.
- `settle()` met le lacet à 0, le jeu démarre à 45: toute revue d'orientation ou d'enseigne demande `setCamera(45, 14)`.
- Un service entier se joue en temps réel à deux navigateurs en 320 x 180, avec `pendingOffers` lu sur le monde de la sonde.

## Contre-expertise (second membre, 2026-12-28)

Six tests jetables en simulation, code et données relus; rien rejoué en navigateur. Les gravités retenues sont celles-ci; la synthèse les suit.

| Constat | Verdict | Gravité retenue | Ce qui change |
|---|---|---|---|
| R01 | tient | important | `src/simulation/scenes/lecteur.ts:45` et `:459`: la scène vise toujours les joueurs 0 et 1, l'hôte est toujours « Aux portes ». Partager le récit est voulu (05, section 1); c'est le « tu » dit à l'absent qui est faux. Corriger le texte peut suffire |
| R02 | tient | important, discuté | 62,6 s mesurées; l'horloge tourne en dialogue. **Corrigé**: attendre le lendemain à deux à l'abri prend 278 s réelles (86 relances chacun), pas 50 min; 50 min vaut pour qui ignore l'abri. Le contre-expert dit « mineur haut » (la variante donne le visa); gravité gardée par la sous-session, car on perd la mécanique principale du chapitre en suivant l'objectif à l'heure dite |
| R04 | tient | mineur | Garder l'attente (elle sert à passer le temps), changer le texte |
| R08 | tient, plus large | mineur | `nanou-accueil` est `once: duo`: le second joueur a « Hein ? Ah, c'est toi » même s'il vient plus tard |
| R12 | tient | **important** (était mineur) | 0 meuble `sleep`, 148 sièges. Pas une impasse: 10 s assis suffisent pour reparler à sommeil nul. Sommeil à 0 après 43 min réelles environ |
| Sauvegarde (observation) | **réfuté** | | « La coupure ne déclenche pas d'écriture » est faux dans Duo (`apps/duo/src/main/platform.ts:925`, lu, non exécuté): le testeur a vu le faux hôte de `sdk-dev`. Au pire, plantage de l'hôte: 5 min réelles, conforme au cahier |

Constats ajoutés par la contre-expertise:

- **R14 (important). À faim 0, tous les comptoirs refusent, même ceux où l'on achète à manger.** `src/simulation/regles/reglages.ts` (`exhausted.relief.hunger.actions`) permet `talk` et `shop`, pas `desk` ni `browse`. Reproduit une seconde fois par la sous-session: `faim 0 brasserie-comptoir: desk refus=exhausted-hunger`, `faim 0 ville-tablette-kiosque: desk refus=exhausted-hunger`; à faim 50, `talk=leonce` et `talk=nanou`. Le joueur lit « Trop faim, mange d'abord » devant Léonce, qui vend la soupe. Faim à 0 après 34 min réelles sans manger. Issues: manger ce qu'on a dans son sac, trois étals de tourte gratuits, passer derrière le comptoir; rien ne l'indique. Correction: ajouter `desk` et `browse` à la liste, avec un test. Petite tâche.
- **R15 (condition d'ouverture). Aucun retour à Aubrune.** `links: []` dans `lieu-du-jeu.json` et `aubrune/lieu.json`, aucun meuble `travel`: maison, potager et suites d'Aubrune deviennent inaccessibles, contre le cahier (« Retour toujours possible »). Provisoire déclaré, lieu fermé: rien à corriger pour aujourd'hui, mais la recette d'ouverture du README du lieu (point 5) n'en dit rien.
- **R16 (mineur).** Corbière vu pendant que `quatre-visas` se joue encore: l'étape passe et `onze-portes` ne se joue jamais. Obtenu par téléportation, rare à pied.
- **R17 (mineur).** Pendant un dialogue, la faim continue de baisser (0,67 point en 20 s), et une scène d'histoire à deux n'arrête pas l'horloge (`src/simulation/noyau/horloge.ts:43`): le cahier (l. 206 et 207) dit le contraire.

Blocage de l'histoire cherché, non trouvé: coupure à chaque page des dialogues d'étape, reprise par l'autre joueur, visa avant l'escalier, poches pleines au thé.

R03, R05 à R07, R09 à R11 et R13, mineurs, n'ont pas été contre-expertisés (R07 l'a été par C07, dans la revue de code).
