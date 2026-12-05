# Faisabilité technique des chapitres 2 et 3 (Hautefonte, Combe-Veilleuse)

Auteur: architecte-technique, 2026-12-05. Pour le manager, qui valide l'ouverture des deux lieux (demande du client du 2026-12-05: « le chapitre deux est une métropole et doit se ressentir comme telle, et le chapitre trois un village fantôme lugubre »). Lecture du code de `games/la-petite-ligne-2` à la date du jour, plus un essai réel du gabarit de lieu. Les chiffres de rendu non mesurés sont marqués « estimé »; seule la touche F9 sur le PC du client les confirme.

Lus: ADR 0018, 0021 (écarts), 0022, 0024; `docs/production/atelier.md`; `donnees-src/README.md`; `src/simulation/voyage/`; `technique.md` 3.10; `bible-artistique.md` 4.6; `budget-tuiles-2026-12-05.md`; revues CGS du 2026-12-05 (performance, synthèse, conception); `hautefonte/02` et `03`; `combe-veilleuse/02`; cahier 0.4.2 (6.5, 6.6, 14.1).

## 0. En une page

1. **Le socle porte un deuxième lieu sans changer le moteur**: un lieu est un dossier de données (ADR 0018, point 2), découvert par Vite (`src/donnees/fichiers.ts` l.6), fabriqué depuis son plan en 60 ms (essai ci-dessous). Le départ d'Aubrune vers Hautefonte est déjà écrit (`donnees/lieux/aubrune/scenes/en-voiture.json` l.151, effet `travel_to`; écran de fin de chapitre tant que le lieu manque, `src/simulation/voyage/index.ts` l.125 et l.147).
2. **Ce qui manque n'est pas le voyage, c'est la ville**: une foule (le moteur ne sait dessiner que des personnages complets, environ 5 appels de dessin chacun), des façades hautes (gabarit de bâtiment limité à 3 niveaux) qui masquent la rue sous une caméra basse, et un tramway à horaire.
3. **Le village est le plus simple à rendre**: brume au sol et ambiances sont déjà dans le nuanceur et en données. Son risque est ailleurs: tout son gameplay repose sur des esprits visibles (section 7).
4. **Ordre conseillé**: lever d'abord les deux risques de rendu par une « rue témoin » mesurée chez le client, pendant que le plan du prototype se dessine; puis le prototype d'Hautefonte (gare, une rue, un commerce, une étape).

## 1. Essai réel du gabarit de lieu

Fait dans le worktree, puis supprimé (aucun fichier de l'essai ne reste).

| Pas | Commande | Résultat |
|---|---|---|
| Fiche du lieu dans le jeu | `pnpm nouveau lieu essai-metro` | 0,3 s; `donnees/lieux/essai-metro/lieu.json` et `carte.json` (petit lieu écrit à la main) |
| Plan source | `pnpm lieu essai-metro --creer` | 0,4 s; `donnees-src/lieux/essai-metro/plan/` (une zone `bourg` de 64 x 48 m, un nœud `quai`) |
| Fabrication | `pnpm lieu essai-metro` | 59 ms (valider 1, composer 1, carte 6, assembler 5, mise en forme 41); `plan.json` créé, `carte.json` réécrite; cohérence: 0 erreur |
| Tests des lieux | `vitest run` sur `gabarits`, `lieu-plan`, `lieux-essai`, `voyage`, `grands-lieux`, `donnees` | **15 échecs sur 29** avant correction, puis 1 sur 61 |
| Regard | `pnpm atelier planche essai-metro` | 10 s (démarrage compris); image examinée: une prairie arborée à la manière d'Aubrune, témoin au quai, aucun quai dessiné |

**Ce qui casse.**

- **Les deux gabarits ne concordent pas.** Le gabarit du jeu nomme le point d'arrivée `descente` (`donnees/_gabarits/lieu/lieu.jsonc` l.12); le gabarit du plan ne fabrique que le point `quai` (`donnees-src/_gabarits/plan/dehors/chemins.json` l.4). La validation refuse (`src/donnees/valider.ts` l.490: « point de gare « descente » absent de la carte ») et lève une erreur pour **tout** le contenu (`src/donnees/charger.ts` l.364): un seul lieu en chantier invalide le jeu entier et fait tomber des tests sans rapport (grands lieux, voyage). Correction: le gabarit du plan pose aussi `descente`, ou `--creer` aligne `lieu.json`; plus un test qui enchaîne les deux commandes. Taille S, junior.
- **Une liste de lieux figée dans un test** (`tests/donnees.test.ts` l.47): tout lieu ajouté la casse. Voulu comme garde-fou, mais à documenter dans la recette du lieu. S, stagiaire.
- **Un plan vide se dessine en campagne d'Aubrune** (sol `herbe-rase` par défaut, `donnees-src/_gabarits/plan/dehors/sols.json` l.4, zone nommée `bourg`): sans gravité, mais la ville devra déclarer ses sols (`pave`, `rue`, `route` existent déjà dans `src/rendu/lieu/reglages-tuiles.ts`) et son ambiance.

**Ce qui marche.** Après avoir remplacé `descente` par `quai`, le lieu se charge, se valide, se fabrique, se contrôle et se regarde sans toucher au moteur; `grands-lieux`, `voyage` et `lieu-plan` passent. La promesse de l'ADR 0018 (« un dossier, aucun changement du moteur ») tient, à la concordance des deux gabarits près.

## 2. Ce que le socle permet déjà, et ses limites pour deux lieux de plus

| Besoin | État | Preuve |
|---|---|---|
| Un lieu actif, les autres dormants | fait | `world.common.place`, `createPlaceState` à la première visite (`src/simulation/voyage/index.ts` l.94 à 98) |
| Grand lieu de 512 m de côté, tuiles de 32 m | fait | `MAP_MAX_SIDE`, `TILE_SIZE` (`src/donnees/schemas/lieu.ts` l.24 et 26) |
| Plan en données, opérations de l'Atelier | fait | ADR 0024; `pnpm lieu`, `pnpm atelier` |
| Départ par l'histoire vers le lieu suivant | fait | `travel_to` (`en-voiture.json` l.151), `takeDeparture` (`voyage/index.ts` l.127) |
| Choisir sa destination au quai | **manque** | la brique `travel` prend le premier lien (`src/simulation/voyage/brique.ts` l.15 à 17), alors que `boardingChoices` rend déjà la liste (`voyage/index.ts` l.61 à 64). Hautefonte aura deux liens (Aubrune, Combe-Veilleuse). S |
| Rattrapage d'un lieu dormant | par système | `leftOn` est écrit (`voyage/index.ts` l.94) mais lu nulle part; chaque système rattrape avec sa propre date (cultures: `src/simulation/cultures/pousse.ts` l.22 à 24). Tient tant que chaque système nouveau suit la même règle; à inscrire dans la grille de revue |
| Habitants transmis | 32 au plus | `villagers` du canal rapide (`src/reseau/canaux.ts` l.100). Hautefonte en propose 25: tient. Une foule ne passe **pas** par là |
| Habitants lointains allégés | fait | un pas sur 15 au-delà de 28 m (`src/simulation/habitants/reglages.ts` l.80 et 81) |
| Véhicule sur voie, rames à horaire pur | fait | draisine (`src/simulation/vehicules/README.md`); rames posées en fonction pure de l'heure, rien de transmis (`src/simulation/monde/trains.ts` l.1 à 5, `poseOnTrack` l.184) |
| Brume, ambiances par lieu | fait, en données | brume au sol dans le nuanceur (`src/rendu/encre/matiere.ts` l.819 à 829); une fiche d'ambiance par climat de lieu (`src/rendu/encre/ambiances.ts` l.1 à 10) |
| Fondu de ce qui cache le joueur | fait | `Occlusion` (`src/rendu/occultation.ts` l.222), employé par le grand lieu (`src/rendu/lieu/grand-lieu.ts` l.263) |
| Bâtiments générés depuis une fiche | fait, pour un bourg | 1 à 3 niveaux (`src/donnees/schemas/batiment.ts` l.161), toits `deux-pans`, `croupe`, `appentis` (l.65), finitions de village (l.168); 34 modèles à Aubrune |
| Paquet unique | tient | assets 56 Mo dont lieux 15 Mo; seuil d'un ADR « paquets par lieu »: 150 Mo (ADR 0018) |

## 3. Hautefonte sur le PC de référence: budget par vue

### 3.1 Ce que voit la caméra

- Largeur au sol de 8 à 28 m (`src/rendu/reglages.ts` l.94 et 95), plongée de 28 à 35 degrés (l.98 et 99), et non 50 comme l'écrit la bible. À 28 m de large en 16:9, la profondeur au sol vaut 15,75 / sin 35° = 27,5 m: environ **770 m² de rue** à l'écran, 1 m = 69 pixels physiques.
- **Conséquence pour une ville**: une façade de 5 niveaux (15 m) se projette sur 15 x cos 35° = 12,3 m de hauteur d'écran, soit **78 % de la hauteur de la vue**. Une rue bordée d'immeubles de face est cachée aux trois quarts par le rang de devant. L'`Occlusion` fera fondre ces façades presque en permanence: lisibilité douteuse et pixels dessinés deux fois (façade transparente plus rue derrière). C'est le premier risque de la métropole, avant la foule.
- Pixels: 2,07 millions à l'échelle 1; plancher de l'échelle interne à 0,7 du côté (49 % des pixels), seul repli du style encré (`src/rendu/encre/reglages.ts` l.511; revue de performance, constat 2).

### 3.2 Coût d'un personnage (écart de l'ADR 0021)

De près: corps et tête sont deux maillages (`src/rendu/personnages/couche.ts` l.428 à 431), plus une pastille d'ombre par personnage (l.445 à 447); de loin, un seul maillage (`whole`, l.862 à 869). Compte **estimé** par personnage proche: 3 appels dans la passe de scène (corps, tête, pastille) et 2 dans l'ombre du soleil, soit **5**. Quatorze personnages: 70 appels, contre 28 prévus par la bible (4.6). À mesurer avec F9 avant tout budget définitif (le liseré `rim`, l.440, ne s'affiche qu'en surbrillance).

### 3.3 Budget proposé pour la vue la plus chargée d'Hautefonte (rue de nuit, 28 m)

| Poste | Budget | Raisonnement |
|---|---|---|
| Pixels de la passe de scène | 33 ms tenues à l'échelle 0,85 (1,5 Mpx) | garder 0,75 et 0,7 en réserve pour la pluie et la nuit; aucune passe plein écran de plus (bible 4.6) |
| Surface en fondu (façades transparentes) | 15 % de l'écran au plus | au-delà, couper les étages au lieu de fondre (section 5, système H3) |
| Lumières qui posent une flaque | 6 lampes et 8 fenêtres, les plus proches | bornes du nuanceur (`matiere.ts` l.59 et 60); les autres gardent leur verre allumé, coût nul |
| Appels, décor et sol | 96 | 4 tuiles x 12 appels x 2 passes (scène, ombre) |
| Appels, personnages complets | 60 | 2 joueurs et 10 habitants x 5 (estimé) |
| Appels, foule | 4 | 2 maillages instanciés (passants, accessoires) x 2 passes |
| Appels, véhicules | 8 | tram (2 caisses) et 4 véhicules, instanciés par modèle |
| Appels, effets et interface 3D | 32 | inchangé |
| **Total appels** | **200** | plafond de la vue (technique 3.10) |
| Triangles | 350 000 | décor 200 000; complets 12 x 6 000 + 2 x 9 000 = 90 000; foule 40 x 1 000 = 40 000; effets et véhicules 20 000 |
| Personnages visibles | 12 complets et 40 passants | 40 passants sur 770 m², dont la moitié de chaussée: une rue animée, pas une foule de stade |

### 3.4 Ce que coûteraient une foule et un trafic

- **Foule avec le moteur actuel** (un personnage complet par passant): 40 passants x 5 appels = 200 appels, toute la vue; plus 40 squelettes de 24 os et 40 mélangeurs d'animation mis à jour à chaque image sur le processeur. **Infaisable.** Les pixels, eux, coûtent peu: un passant couvre environ 35 x 80 pixels, 40 passants font 5 % de l'écran.
- **Foule conseillée: passants instanciés à animation cuite.** Six à huit silhouettes basses (1 000 triangles), un cycle de marche et une pose d'attente cuits dans une texture d'animation (une ligne par image, lue dans le nuanceur de sommets), tous dans un seul `InstancedMesh`; par exemplaire: silhouette, phase, couleurs de palette, cap. Un appel par passe pour toute la foule. Un programme encré de plus (14 prévus, technique 3.10). Le contour encré continue de marcher, car ce sont de vrais volumes (des imposteurs plats casseraient le trait et la caméra qui tourne). « Jamais deux pareils à l'écran »: 8 silhouettes x 6 palettes x accessoires donnent plus de 40 combinaisons.
- **Simulation de la foule**: hors de l'hôte et du réseau. Chaque machine calcule les passants en fonction pure de (graine du lieu, jour, minute, quartier), le long des arêtes du graphe du plan, comme les rames (`trains.ts` l.1 à 5). Les deux joueurs voient la même foule sans un octet transmis. Les passants ne bloquent jamais un joueur (pas de collision de jeu; un écart visuel local). C'est le prolongement naturel de la simulation allégée de l'ADR 0022 (point 6), un cran plus bas: sans état du tout.
- **Passants qui jouent** (clients de Midi pile et de la Vitrine): ce ne sont pas des passants, ce sont des entités d'un mini-jeu tenues par l'hôte, 24 au plus, dans l'état du mini-jeu, dessinées avec la même foule instanciée.
- **Trafic**: le tramway suit un horaire, donc une fonction pure de l'heure comme les rames (`trains.ts` l.184, passages à niveau l.458): rien de transmis. Le reste du trafic (livreurs, fiacres, vélos, péniches) reste rare et sur des boucles à horaire, instancié par modèle. Pas de voitures libres: aucune physique, aucun croisement à arbitrer.

## 4. Combe-Veilleuse: brume et lumière basse à coût par pixel maîtrisé

- **Brume**: déjà dans le nuanceur de matière, sans passe de plus: deux lectures de bruit par pixel sous la hauteur `mistTop` (`matiere.ts` l.819 à 829), réglée par la fiche d'ambiance (`ambiances.ts` l.59 à 62). Un village lugubre est **une fiche d'ambiance** (`combe`): brume forte et haute, palette désaturée, vignette 65 % (bible, Combe-Veilleuse), cinq heures repères dont un crépuscule long. Taille S, tech-artist junior. Interdit: brouillard volumétrique, flou de profondeur, passe plein écran.
- **Lumière basse**: soleil bas et ombres longues ne coûtent rien de plus (même carte de 2 048). De nuit, la carte d'ombre du soleil peut dormir (gain d'une passe entière, revue de performance, constat 5): c'est la nuit, pas le jour, qui doit être le régime le plus léger du village.
- **Flaque de la Veilleuse** (6 m, puis 9 m): elle doit être **une lampe du nuanceur** (un des 6 emplacements, teinte ambre), jamais un disque transparent posé sur l'écran: à la largeur par défaut de 14 m, un disque de 6 m de rayon couvre plus de la moitié de la vue.
- **Veilleuses et halos**: décalques de halo additifs, au plus 20 visibles ensemble (le dossier le prévoit déjà), de 3 000 pixels chacun au plus: 60 000 pixels, 3 % de l'écran. Aucune ne devient une lumière réelle.
- **Silhouettes d'esprits**, si elles restent (section 7): aplats opaques, pas de transparence.

## 5. Systèmes nouveaux exigés par les deux dossiers

Taille: S (moins de 2 jours), M (une semaine), L (plusieurs semaines). Rang: senior (Opus) ou junior (Sonnet).

### Socle commun aux deux lieux

| # | Système | Taille | Risque | Rang | Dépend de |
|---|---|---|---|---|---|
| S1 | Concordance des gabarits de lieu, test qui enchaîne `nouveau lieu` et `lieu --creer` | S | faible | junior | rien |
| S2 | Choix de la destination au quai (liste de `boardingChoices`) | S | faible | junior | rien |
| S3 | Contrôles du plan lisant le lieu en paramètre (ADR 0024, « À vérifier ») | M | moyen | junior | rien |
| S4 | Rang des chapitres: liens écrits des deux côtés, entrée par l'histoire, sauvegarde qui reprend dans le bon lieu (test de bout en bout à deux) | S | faible | junior | S1, S2 |

### Hautefonte

| # | Système | Taille | Risque | Rang | Dépend de |
|---|---|---|---|---|---|
| H1 | Rue témoin mesurée (pixels, appels, fondu des façades, nuit) | S | **élevé** (c'est la mesure) | senior, tech-artist avec l'architecte | rien |
| H2 | Kit de façades de ville: 4 à 6 niveaux, toits mansardés de zinc, devantures, arcades, verrière; schéma `batiment` élargi | L | moyen | senior (tech-artist) puis junior (artiste 3D) | H1 |
| H3 | Lecture de la rue sous la caméra: coupe des étages au-dessus du rez-de-chaussée près des joueurs, plutôt que le fondu | M | **élevé** | senior | H1 |
| H4 | Foule instanciée à animation cuite, simulée en fonction pure de l'heure | L | **élevé** | senior | H1, ADR à écrire |
| H5 | Tramway à horaire: lignes, arrêts, panneaux, monter et descendre (passager d'un véhicule comme la draisine, l'horloge continue) | M à L | moyen | senior | `trains.ts`, véhicules |
| H6 | Rendez-vous et filatures (fiches, contrôle de présence à l'heure) | M | faible | junior | H5 |
| H7 | Rapprochements: documents, champs, pupitres, tube, Tableau du carnet | L | moyen (interface) | senior pour le moteur, junior pour les fiches | carnet |
| H8 | Midi pile: service à deux postes | M | faible | junior | cuisine, H4 pour les clients |
| H9 | La Vitrine: commerce en déclin, rumeur, composition de vitrine | L | moyen | junior, relu par un senior | mode déco, H4 |
| H10 | Le Poste (radio) | M à L | moyen | junior | musique à deux; après prototype |
| H11 | La Tournée | L | élevé, à repenser | hors périmètre tant que le design n'est pas repris | véhicules |
| H12 | Ambiance de ville (fiches jour et nuit, sols pavés) | S | faible | junior (tech-artist) | rien |

### Combe-Veilleuse (tel qu'écrit, avec esprits visibles)

| # | Système | Taille | Risque | Rang | Dépend de |
|---|---|---|---|---|---|
| C1 | Objets de rôle (Veilleuse, Cornet), perception propre à chaque machine, règle des 30 m, échange à deux appuis | M | moyen | senior | dialogues, rendu |
| C2 | Canaux de ligne (`parole`, `chuchote`, `mime`) dans le bandeau | S | faible | junior | C1 |
| C3 | Veilleuses de la Grand-Rue: allumoir, soupirs, leurre, abri | M | moyen | junior | C1 |
| C4 | Cache-cache à deux oreilles | M | moyen | junior | C1 |
| C5 | Interprètes (fiches `relais`, validateur des trois options) | M | faible | junior | C1, C2 |
| C6 | Jour retrouvé (frise à deux rangs) | L | moyen (interface) | senior | C1, C2 |
| C7 | Pièce comme avant (calque visible d'un seul joueur, mode déco) | M | moyen | junior | C1, mode déco |
| C8 | Village qui se rallume: états de quartier, palette par zone, ruines, retours | L | **élevé** (palette par zone = mélange d'ambiances par zone, inédit dans le rendu) | senior | C1, ambiances |
| C9 | Ambiance lugubre (fiche, brume, nuit sans ombre du soleil) | S | faible | junior | rien |

## 6. Ordre de construction jusqu'au prototype jouable à deux d'Hautefonte

Périmètre du prototype: la gare (quai de la voie 9 bis et hall), une rue (vers la place de la Gare), un commerce (le kiosque de Nanou), une étape d'histoire (l'arrivée et le premier ticket). Formes simples, sans art final, comme tout prototype.

| Étape | Contenu | Qui | En parallèle de |
|---|---|---|---|
| 1 | S1, S2, S4: le lieu vide `hautefonte` s'ouvre depuis Aubrune et se quitte, à deux | dev-plateforme ou dev-gameplay-3d, junior | 2, 3, 4 |
| 2 | Plan vu du dessus du morceau du prototype (environ 96 x 64 m), à l'échelle, montré au client avant tout volume | level-designer | 1, 3, 4 |
| 3 | H1, rue témoin: blocs de 5 niveaux des deux côtés d'une rue de 12 m, 12 personnages, 40 figurants, nuit et pluie; mesure F9 **chez le client** | tech-artist senior, architecte | 1, 2, 4 |
| 4 | Textes de l'étape et du kiosque (dialogues, quête, commerce en fiches: `ShopSchema`, `src/donnees/schemas/commerce.ts` l.109) | game-designer junior | 1, 2, 3 |
| 5 | Selon la mesure de 3: H3 (coupe des étages) et décision sur la foule (ADR de la foule) | senior | 6 |
| 6 | Blockout de la gare et de la rue depuis le plan; H12 (ambiance de ville) | level-designer, tech-artist junior | 5 |
| 7 | Intégration: étape d'histoire jouée de bout en bout à deux, robot de l'histoire sur l'étape | dev-gameplay-3d junior, qa-testeur | |
| 8 | Après le prototype: H4 (foule), H2 (kit de façades), H5 (tram), puis H7 et H8 | seniors puis juniors | |

La foule et le tram ne sont pas dans le prototype: la rue témoin dit seulement s'ils tiennent. Le ressenti « métropole » du prototype vient du plan, des façades et du son, puis la foule arrive à l'alpha.

## 7. Risques majeurs et comment les lever tôt

1. **Contradiction sur les fantômes de Combe-Veilleuse.** La décision du client consignée au cahier (D20, l.810; CA-36, l.752) ne vise **qu'Aubrune**: « aucun fantôme n'apparaît avant la fin de l'acte 3 ». Le cahier écrit l'inverse pour le troisième lieu: « qui porte la lanterne d'Émile voit les fantômes » (6.6, l.609), « enfants fantômes » (l.364), « village abandonné et hanté » (l.605); les dossiers comptent **quinze esprits** visibles (`combe-veilleuse/04` l.3 et l.54, `01` l.48, `03` l.176), et les sept mécaniques de `02` reposent toutes sur leur perception. La revue d'histoire propose même d'inverser à Combe (« la rumeur est vraie », `docs/revues-cgs/2026-12-05/histoire.md` l.61). Si le client a bien décidé « rumeurs démenties, aucun fantôme » pour Combe, C1 à C8 sont à reconcevoir et rien de Combe ne doit être produit avant. Note: « village fantôme » se dit aussi d'un village abandonné, sans revenant. Parade: une question au client avant tout travail sur Combe.
2. **Coût par pixel de la ville de nuit, jamais mesuré.** Même Aubrune n'a pas encore son relevé F9 (revue de performance, « À tester chez le client »). Parade: la rue témoin (H1) dans la prochaine version du soir, avec une vue imposée et la consigne F9 au client.
3. **Façades hautes sous une caméra à 35 degrés** (section 3.1). Parade: la rue témoin compare fondu et coupe des étages, captures à l'appui, avant de dessiner le kit de façades (la hauteur des rues et la largeur des chaussées en découlent, donc le plan aussi).
4. **Foule hors budget avec le moteur actuel** (section 3.4). Parade: un essai d'un jour de la foule instanciée dans la rue témoin, puis un ADR (foule sans état, instanciée), avant d'écrire les 48 types de passants.
5. **Un lieu en chantier casse tout le jeu** (`charger.ts` l.364) et le contrat n'est pas prêt (synthèse CGS, points 9 et 10: cahier 6.5 et 6.6 trop courts, ADR 0017 à 0024 en partie « proposées »). Parade: S1 d'abord; aucun fichier d'Hautefonte dans `donnees/` tant que `pnpm lieu hautefonte --verifier` ne passe pas; cahier 0.5 validé avant la production.
6. **Bâtiments à l'échelle d'une ville**: Aubrune a 34 modèles faits un par un; une ville en demande plus de cent. Parade: H2 en générateur (une fiche par immeuble, le kit fait le reste), éprouvé sur cinq immeubles de la rue témoin.

## Hypothèses

- Le compte de 5 appels par personnage est lu dans le code, pas mesuré (l'ombre de la pastille, le tri et le regroupement de Three.js peuvent le changer).
- Une foule sans état convient au design (personne ne suit un passant anonyme d'une machine à l'autre). Si un passant doit être le même objet sur les deux écrans pour une filature, il devient un habitant transmis (32 au plus).
- La texture d'animation cuite fonctionne dans le nuanceur encré de Three.js 0.187: non essayé ici.
