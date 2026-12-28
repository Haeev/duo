# Revue de code d'Hautefonte: Midi pile et branchements (2026-12-28)

> Gravités révisées après contre-expertise: voir la section en fin de rapport et `synthese.md`.

**Verdict: aucun bloquant.** 2 importants, 10 mineurs. Le moteur du service tient (autorité, reprise, validation des intentions, déterminisme). Ce qui gêne: l'habillage sonore des gestes, et un gabarit de service qui ne vaut aujourd'hui que pour la salle de la Brasserie du Terminus.

- **Base et tête**: 1038051c, 149cb03. `packages` et `apps`: aucun changement entre les deux.
- **Copie de travail**: worktree détaché, remis propre à la fin (`git status` vide). Aucun code corrigé.

| Commande (depuis `games/la-petite-ligne-2`) | Résultat |
|---|---|
| `pnpm typecheck` | 0 erreur |
| `pnpm lint` | 0 erreur, 0 alerte |
| `pnpm exec vitest run` sur `service`, `service-rythme`, `sons-service`, `visa-brasserie`, `guichet-tenu`, `terrasses`, `reseau-etat-partage`, `gabarits`, `poids-paquet` | 9 fichiers, 70 tests verts, 88 s |
| `pnpm build` (lieu non monté) | réussi; lot `service`: 12,9 Ko de code et 5,9 Ko de style |
| Tests jetables P, G, A, L, D (retirés ensuite) et écran du service seul dans Chromium | sorties citées dans chaque constat |

## Bloquant

Aucun.

## Important

### C01. Le service sonne comme une cueillette, et chaque assiette lavée joue « réussite »

- **Où**: `src/simulation/service/index.ts:399` et `:459` (événement `gesture_done`); `src/audio/donnees/evenements.json:135` à `:205` (règles communes de `gesture_done`); `src/interface/service/index.ts` (`frame`: aucun `onCue` pendant le geste).
- **Preuve** (P1, service entier à deux robots, graine 7, sons entendus par CHAQUE joueur): `gesture_done:reach->geste-cueillette-main: 34`, `gesture_done:wash->reussite: 28`, `gesture_done:cuisiner->reussite: 9`. À la fin, deux sons de pièces pour le même gain: `money_changed->pieces-vente: 1` et `service_ended->rue-service-pieces: 1`. Dans l'autre sens, le geste de cuisine est muet: écran réel dans Chromium, geste joué jusqu'à l'envoi de la note, `gesteReperes: []`, alors que la cuisine d'Aubrune donne un son à chaque coup (`interface/cuisine/index.ts:517`).
- **Conséquence**: prendre une commande, poser du pain ou dresser une table fait le bruit d'un fruit cueilli. Le son de réussite tombe 37 fois en quatre minutes, même pour un plat noté 1. « Couper en rythme » se joue sans rythme audible.
- **Correction**: règles `gesture_done` propres au service (par cible ou par un clip à lui), rien ou un son bref à la fin de la vaisselle, un seul son de pièces, et `onCue('cuisine-<geste>')` à chaque coup comme dans la cuisine.
- **Fichiers**: `evenements.json`, `interface/service/index.ts`, au besoin `simulation/service/reglages.ts` (clips), `tests/sons-service.test.ts`.
- **Taille**: petite tâche.

### C02. Le gabarit « service » ne vaut que pour cette brasserie: un second service demande de toucher au moteur

- **Où et preuve**:
  1. `src/simulation/service/index.ts:83` (`takeApron`): le tablier d'un service se pose dans l'état d'un AUTRE service déjà en attente. Test G3b, deux services ouverts à la même heure, tablier de `midi-pile` puis tablier de `soir`: `{"id":"midi-pile","phase":"open","stars":2,"clients":4}`, `service_opened:soir`. L'état porte l'un, l'ouverture est faite avec la fiche de l'autre. Ne se produit que si deux créneaux se chevauchent: latent aujourd'hui.
  2. `src/interface/service/index.ts:314`: le voile suppose la cuisine à l'est du passe-plat et une cloison à 0,75 m. `src/rendu/service/clients.ts:15` et `:74`: la file d'attente suppose la porte au milieu du mur ouest. Lu dans le code, non joué dans une autre salle.
  3. `src/interface/textes.ts:163`: « Reviens à midi » pour tout service, donc aussi pour celui du soir prévu par le cahier (02, section 3).
  4. `src/audio/donnees/evenements.json:23`: le bruit de vaisselle est attaché à l'objet `brasserie-plonge`; une autre plonge sonne comme la pompe.
- **Conséquence**: rien pour les joueurs aujourd'hui. Au premier service du soir ou au premier restaurant d'un autre lieu, voile et file faux, consigne fausse. La règle du manuel (« aucun ajout de contenu ne demande de toucher au code du moteur ») n'est pas tenue, alors que le README du moteur l'annonce.
- **Correction**: dans `takeApron`, refuser si `current.id` diffère du service demandé; dans `room`, déclarer le côté de la cuisine et le point d'attente (ou les déduire du crochet et de la porte); message d'horaire tiré du créneau de la fiche; règle de son par geste du service.
- **Fichiers**: ceux cités, plus `donnees/schemas/service.ts`, `_gabarits/service.jsonc`, `midi-pile.json`.
- **Taille**: vrai morceau (petit). Peut attendre le premier second service, mais pas après lui.

## Mineur

### C03. Une mauvaise assiette coûte 6 s de patience à chaque appui, sans son

`src/simulation/service/index.ts:535`, `reglages.ts:39`. Test P8: cinq appuis de suite devant la même table avec la même assiette, `perdu s 30`, cinq `service_wrong`. Aucune règle de son n'écoute `service_wrong`; seule la note « Ce n'est pas à moi, ça. » paraît, et elle ne change pas aux appuis suivants. Un joueur qui insiste fait partir un client de 45 à 60 s de patience. Correction: ne compter qu'une fois par ticket et par client, et donner un son de refus à la salle. Fichiers: `simulation/service/index.ts`, `evenements.json`. Petite tâche.

### C04. Un échec de chargement de l'écran arrête la partie

`src/interface/service/a-la-demande.ts:15` et `:31`. `void load()` sans gestion d'erreur, et `loading` reste vrai. Test A1 (lot rendu illisible): un seul essai en cinq images, un rejet non géré. Or le SDK déclare fatale toute promesse rejetée non gérée (`packages/sdk/src/connect.ts:457`). Très improbable (fichier local embarqué), d'où la gravité; mais la partie s'arrêterait à chaque entrée dans le lieu. Correction: attraper, noter au journal, réessayer après un délai, et montrer un message si un service s'ouvre sans écran. Petite tâche.

### C05. Le contrôle des données laisse passer des salles injouables

`src/simulation/service/valider.ts` (`checkRoom`). Test G4, tous acceptés: crochets salle et cuisine inversés dans `hooks`; même table deux fois; plonge identique au plan de travail; crochet dont la brique `apron` nomme un service qui n'existe pas (G4b). Effet vérifié pour l'inversion (G4c): la salle devant son crochet n'a plus aucune action (`null`), donc plus d'échange de postes. Correction: vérifier `service` et `post` de la brique de chaque crochet, l'unicité des meubles d'un poste, et l'existence du service nommé par toute brique `apron`. Petite tâche.

### C06. La réplique de départ des clients n'est jamais dite

`src/donnees/schemas/service.ts:45`. Champ obligatoire, écrit pour les quatre clients (« J'ai tout mangé, même le bord ! »), demandé par le cahier (02, section 3) et par le gabarit. `grep -rn "\.departure\b" src`: aucune lecture pour un client. L'événement `leaves` part, personne ne l'écoute. Correction: la bulle du client pendant deux secondes à son départ. Fichiers: `lecture.ts`, `interface/service/index.ts`. Petite tâche.

### C07. Deux textes faux à l'écran

- `src/interface/service/textes.ts:67`: qui reprend lui-même sa casquette lit « Trop tard: chacun garde son poste. » (P13 et écran: même événement `cancelled` que le délai passé).
- `src/interface/service/textes.ts:76`: la prime tombe par tranche de 5 clients servis vite, même si d'autres sont partis. Écran obtenu: « 3 partis sans manger [...] dont 0,50 € de bonus: personne n'a attendu ».

Correction: distinguer `cancelled` et `expired`; écrire « dont 0,50 € de prime de rapidité ». Petite tâche.

### C08. `donnees/README.md` envoie les clients d'Hautefonte au mauvais endroit

`donnees/README.md:49` et `:50` donnent `pnpm nouveau client-type notaire hautefonte`. Essayé: la fiche naît dans `donnees/lieux/hautefonte/clients/`, dossier de montage hors du dépôt, et non dans `donnees-src/lieux/hautefonte/clients/`. Elle paraît dans les tests tant que le dossier existe, puis se perd au premier `rm -rf donnees/lieux/hautefonte`. Le README du moteur, lui, dit de copier à la main. Correction: `outils/nouveau.ts` écrit dans `donnees-src/lieux/<lieu>/` quand ce dossier existe et que le lieu n'est pas livré. Petite tâche.

### C09. La règle « besoin à 0 » ne s'applique pas pendant le service

`src/simulation/briques/visee.ts:136`: `serviceAim` rend sa cible avant le contrôle d'épuisement. Test P2b: faim à 0, le tablier est refusé (`exhausted-hunger`), mais une fois le service ouvert la cuisine travaille normalement. C'est sans doute le bon choix (personne ne reste bloqué en plein service), mais il n'est écrit nulle part. Correction: une phrase dans le README du moteur et un test; ou la règle, si le game-designer la veut. Petite tâche.

### C10. La carte des pourboires passe un instant avant la scène du visa

`src/simulation/service/index.ts` (`close`) et `src/interface/service/index.ts` (`frame`). Test P28: `service_ended` au pas N, `scene_started` au pas N+1. La carte s'affiche donc pendant une à deux images, se cache pour la scène, puis revient. L'ordre des pas est prouvé; l'éclair à l'écran est **non prouvé**. Correction: attendre quelques images avant de montrer la carte. Petite tâche.

### C11. Événements et texte sans usage

P1: `service_client` `seated`, `calls` et `leaves` (24 par service) et `service_apron` partent aux deux machines sans qu'aucun son ni écran les lise. `T.garnished` (`textes.ts:44`) n'est pas utilisé. Les retirer, ou leur donner l'usage prévu (C06 pour `leaves`). Petite tâche.

### C12. Le parcours à deux navigateurs ne tourne pas dans la suite

`tests/e2e/midi-pile.spec.ts` se saute tant que le lieu n'est pas monté à la main dans `donnees/`. Aucun test unitaire ne touche `interface/service/index.ts` ni `a-la-demande.ts`. Correction: une commande qui monte le lieu, joue le parcours et démonte, à lancer avant chaque publication. Petite tâche.

## Réponses aux questions obligatoires

**Événements sonores.** Ouverture, cloche, vaisselle, échange et pièces: les deux. Ticket: la cuisine seule. Assiette, client content, impatient, parti: la salle seule. Le poste est celui du moment (`to`), juste aussi après l'échange. Les 17 sons `rue-*` ont leurs fichiers. Doublon: les pièces à la fin (C01). Sans son: `service_wrong` (C03), `seated`, `calls`, `leaves`, `service_apron`, `service_shout`. Après `service_ended`, aucun autre événement du service (P1).

**Chargement à la demande.** Course: non, les événements reçus pendant le chargement sont gardés puis rejoués, et le chargement part à l'entrée dans le lieu, bien avant un tablier. Échec: C04. Style: le code n'est rendu qu'une fois le style du lot chargé (mécanisme de Vite), et aucun nœud n'est créé avant; clignotement non observé, non mesuré dans Duo. Coût: 18,8 Ko. Hors ligne: oui, lot embarqué au chemin relatif.

**Validation.** Références inconnues, bornes et identifiant différent du nom de fichier: refusés avec le nom du fichier; trous en C05. Intentions (P9): `NaN`, 4, 1,5, champ en trop refusés par le schéma; note envoyée sans geste en cours, ou lâcher les mains vides, sans effet. Distance et poste: l'intention ne porte pas de cible, l'hôte recalcule la visée à sa position, et la cuisine devant une table n'obtient rien (`null`). Une note rendue trop vite est refusée. Limite connue, comme à Aubrune: un client modifié peut toujours envoyer 3. État relu d'une sauvegarde: schéma strict; plat ou type de client disparu du contenu, le service finit quand même (P12).

**Autorité et ce que reçoit chaque poste.** L'hôte décide tout. L'invité ne calcule que la bulle d'action, le geste prédit et son mini-jeu, dont seule la note part: rien ne peut diverger durablement. « Chacun ne voit que son poste » tient **à l'affichage seulement**: P5b, l'invité reçoit `tables`, `clients` et `tickets` entiers. Le README du moteur le dit; acceptable entre deux joueurs de bonne foi, et utile à la reconnexion. Trafic: état du service de 1,6 à 2,0 Ko, 261 changements en 250 s, soit au plus 2,1 Ko/s (borne haute calculée), pour un canal rapide mesuré à 9,7 Ko/s; 70 événements en tout.

**Reprise et coupures.** Reprise en plein service: même état, geste en cours rendu, service mené au bout (test existant). Sauvegardes sans le champ: `service` est facultatif, elles se lisent. Coupure ou sommeil d'une machine: pause de la plateforme, l'horloge des pas s'arrête, et le mini-jeu reçoit une durée nulle (lu dans `main.ts:244`; non joué sur deux machines). Joueur figé sans coupure: le geste se finit seul en 20 s, note 1 (P15). Sortie d'un joueur: arrêt après 12 s, pourboires gardés, et le service peut se reprendre avant 12 h 30 (L1). 14 h, minuit et 5 h: fermeture immédiate, une seule fois (P16). Voyage: si le lieu changeait pendant un service, l'état resterait et se fermerait au retour en comptant un service « fini » (P6). Non atteignable: le service s'arrête 12 s après la sortie de la salle, bien avant le quai (109 m du hall à la place).

**Déterminisme, fuites, coût.** Aléa tiré de `sim.random` seulement, aucune horloge murale dans la simulation; deux parties de même graine ont la même empreinte (P14). Écran: écouteurs et nœuds retirés (`0` nœud après `dispose`). Assiettes: trois géométries libérées aux trois sorties du moteur, matériau partagé. Clients partis: retirés par la couche des personnages. Allocations par image: réelles mais petites, 0,0005 ms pour la vue, 0,005 ms pour les clients, 0,08 ms par visée; écran 0,02 à 0,13 ms par image, étiquettes de la salle réécrites à chaque image quand la caméra bouge (1,09 réécriture). Mesuré ici, pas sur le PC. Pixels: un voile uni sans flou et 16 assiettes au plus; aucun coût mesuré sur l'Intel UHD.

**Règles TypeScript.** Lignes ajoutées: ni `any`, ni `!`, ni `console`, ni TODO. Types de retour présents, unions discriminées pour les vues, les mains et les événements.

**Gabarits, essayés pour de vrai.** Type de client: `pnpm nouveau client-type notaire hautefonte` puis un service joué, le notaire vient deux fois sans une ligne de code (G5); seul le dossier est mauvais (C08). Service: le gabarit tel quel est refusé avec des messages clairs (« habitant inconnu », « intérieur inconnu »), ce qui est voulu. Rempli pour la même salle, il se charge; il faut aussi deux fiches de crochet neuves, car la brique `apron` nomme son service dans la fiche du meuble. Ce qui casse ensuite: C02.

**Valeurs et textes en dur, écarts avec la règle écrite.** Durées et parts dans `reglages.ts`: bien. En dur: C02. Les verbes français dans `offres.ts` suivent l'usage des briques. Écarts avec 02, section 3: un seul niveau d'étoiles (pas de service à 14, 20 ou 24 clients, ni du soir, ni critique, ni dame au chapeau), pas d'assiette oubliée qui revient, pas de tenue de brasserie, réplique de départ muette (C06). Avec 05, étape 6: conforme (8 clients, 3 couverts, 3 plats, recette à partir de 6 servis, variante en scène), pourboires mesurés de 4,10 à 6,15 € pour 3 à 6 € écrits.

**Trous de tests.** Mauvaise assiette et appuis répétés; assiette lâchée, froide ou trop cuite; besoin à 0; écran du service et chargement à la demande (C12); sons des gestes (le test ne garde que les sons `rue-service-`, ce qui a caché C01); salles mal déclarées (C05); deux services dans un lieu (C02).

## Priorité 2, vue plus vite

- `briques/guichet.ts`: l'habitant en marche ou hors scène ne tient pas le guichet, même réponse chez l'invité. Rien à signaler.
- `foule/terrasses.ts`: fonction pure de l'heure et de la graine, clients délogés oubliés après 240 minutes. Rien à signaler.
- `rendu/lieu/devantures*`: tirage par hachage de la place, sans aléa non semé; limite de 15 genres contrôlée au chargement. Rien à signaler.
- `quetes/valider.ts` et `lecture.ts`: l'étape « à venir » est refusée ailleurs qu'en fin de suite et dès que son but devient possible. Rien à signaler.
- À surveiller: le lot principal pèse 2 647 496 octets pour un plafond de 2 700 000. Il reste 2 %: le prochain ajout demandera un découpage.

## Ce qui est bien fait

- Une seule fonction dit ce qu'un poste peut faire (`offres.ts`), partagée par l'hôte, la bulle de l'invité et les robots de test.
- L'état du service est petit, sur l'horloge des pas, et chaque coupure essayée finit proprement.
- Les robots ne jouent qu'avec ce que leur poste voit: le rythme mesuré veut dire quelque chose.

## Non vérifié

- Deux vraies machines: son entendu, coupure du Wi-Fi, mise en veille, images par seconde sur l'Intel UHD.
- Le parcours `midi-pile.spec.ts` n'a pas été lancé; l'écran a été essayé seul dans Chromium, avec un état tiré d'une partie de robots.
- La suite complète de tests, et `portraits-hautefonte` (rouge connu, hors sujet).
- Peinture des vitrines et nuanceur de la foule: lus en partie, sans contrôle visuel.

## Apprentissages durables

- Tout système qui émet `gesture_done` hérite des sons communs (`reach`: cueillette, le reste: « réussite »). Un test de sons doit lister TOUS les sons entendus, pas seulement ceux de la fonction.
- Une promesse lancée par `void` et rejetée est fatale à la partie (SDK): tout chargement à la demande doit gérer son échec.
- `donnees/lieux/hautefonte/` est un montage jetable; la source est `donnees-src/lieux/hautefonte/`.

## Contre-expertise (second membre, 2026-12-28)

Relecture du code sans partir des preuves ci-dessus, deux tests jetables à part. Les gravités retenues sont celles-ci; la synthèse les suit.

| Constat | Verdict | Gravité retenue | Ce qui change |
|---|---|---|---|
| C01 | tient, plus large | important | Le geste `reach` porte aussi le retour visuel des ronces (`donnees/commun/gestes/retours/reach.json`): 5 feuilles et 5° d'inclinaison de la table à chaque commande, pain ou couvert (sortie de `feedbackFor`, non regardé à l'écran). Il faut un clip propre au service, pas seulement d'autres sons. « Réussite » en fin de geste est une convention écrite (`refonte/son.md`): le défaut est la répétition |
| C02 | partiel | important pour le point 2 seul | Point 1 latent (deux créneaux superposés, non atteint par le soir prévu 19 h à 21 h) et point 3: mineurs. Point 4 réfuté en partie: la correction est une ligne de données, pas du moteur |
| C03 | tient | mineur | 6 graines, robot de salle qui n'écoute pas: 0 à 4 erreurs, aucun client perdu. Ne pas filtrer la bulle: elle donnerait la réponse |
| C04 | tient | mineur | Pas de chemin réel trouvé hors fichier abîmé sur le disque |
| C05 | tient | mineur | La fiche livrée est saine; le crochet nommant un service inexistant n'a pas été rejoué |
| C06 | tient | mineur | Aucune décision de report trouvée |
| C07 | tient | **important** (était mineur) | Graines 1 à 8, clients servis dans le calme sur 8: 5 6 6 6 7 5 6 4. La prime tombe 7 fois sur 8 et la phrase « personne n'a attendu » est fausse les 7 fois. « Trop tard » s'affiche dès qu'on reprend soi-même sa casquette |

C08 à C12, mineurs, n'ont pas été contre-expertisés.
