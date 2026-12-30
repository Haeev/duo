# Duo: manuel du studio

Lu par la session principale (le manager) et par chaque membre de l'équipe (sous-agents). Il fixe le projet, l'organisation et les règles communes. Les décisions techniques validées (ADR dans `docs/plateforme/decisions/`) priment sur les orientations ci-dessous.

## Le projet

- **Duo** est une application de bureau pour jouer à deux en réseau local: le Mac du client (propriétaire du dépôt), à puce Apple M1, et le PC Windows 11 de sa compagne. L'un héberge la partie, l'autre la rejoint. Cibles: macOS arm64 et Windows x64.
- **Machine de référence pour les performances**: le PC. Relevé en jeu du 2026-11-11 (touche F9): graphique intégré Intel UHD (identifiant 0x8A56, génération Ice Lake, Direct3D 11 par ANGLE), écran de 1920x1080 mis à l'échelle à 125 % (fenêtre de 1536x864 points), plage dynamique standard, couleurs sRGB conformes. Processeur exact et mémoire inconnus. Sur cette machine, le coût par pixel pèse plus que les triangles et les appels de dessin: tout budget de rendu se compte d'abord en pixels et en lectures de texture par pixel.
- **Joueurs**: toujours deux, dans la même pièce, chacun sur sa machine; pas de mode solo. Clavier AZERTY et souris, pas de manette.
- **Mémoire des parties**: sauvegardes, historique et score cumulé, demandés dès le premier jeu.
- Elle accueille des jeux originaux créés par le studio, en 2D, 3D ou isométrique, ajoutés un par un.
- Chaque jeu naît d'un cahier des charges (modèle: `docs/modeles/cahier-des-charges.md`) validé par le client avant toute production.
- Avancement et décisions en attente: `docs/feuille-de-route.md`.

## Orientation technique (validée par le client le 2026-10-30, à formaliser par ADR en phase 1)

- Application Electron: le même Chromium sur macOS et Windows, donc un rendu et un comportement identiques chez les deux joueurs, et testables ici avec le Chromium préinstallé.
- TypeScript strict et Vite, en monorepo: l'application, un SDK commun aux jeux, un paquet par jeu.
- 3D avec Three.js, 2D avec Phaser ou PixiJS, isométrique en 2D ou en 3D selon le jeu.
- Réseau local: la machine hôte fait tourner le serveur de partie dans le processus Node d'Electron; l'hôte est découvert automatiquement sur le LAN, la saisie d'IP reste un recours.
- Installateurs macOS et Windows fabriqués par GitHub Actions. Ajouter un jeu ne doit pas imposer de réinstaller l'application.

## Organisation

- Le client ne parle qu'au manager. Les membres rendent compte au manager, jamais au client, et ne délèguent pas: les outils de délégation et de contact avec le client sont retirés de leurs fiches, c'est voulu.
- Le manager traduit les demandes en tâches, briefe les membres, vérifie leurs livrables, intègre, committe, pousse et rend compte au client.
- Messages au client: en français, courts, sans jargon inutile. Ce qui est fait, ce qu'il faut tester, les décisions à prendre (chacune avec une recommandation).

### L'équipe (`.claude/agents/`)

| Membre | Rôle | Le solliciter pour |
|---|---|---|
| `game-designer` | Game designer | cahier des charges, règles, équilibrage, écriture |
| `level-designer` | Level designer | niveaux, cartes, arènes, courbe de difficulté |
| `ux-ui-designer` | Designer UX/UI | parcours, écrans, menus, HUD, accessibilité |
| `architecte-technique` | Architecte, lead dev | choix structurants, ADR, découpage technique, revue de code |
| `dev-plateforme` | Dev application Electron | lanceur, bibliothèque, cycle de vie des jeux, intégration macOS et Windows |
| `dev-reseau` | Ingénieur réseau | découverte LAN, salon, synchronisation, netcode, pare-feu |
| `dev-gameplay-3d` | Dev gameplay 3D | jeux 3D et isométriques en 3D (Three.js) |
| `dev-gameplay-2d` | Dev gameplay 2D | jeux 2D et isométriques en sprites |
| `ingenieur-build` | Build et release | outillage, CI, installateurs, versions, mises à jour |
| `directeur-artistique` | Directeur artistique | identité visuelle, bibles artistiques, revue visuelle |
| `artiste-2d` | Artiste 2D | sprites, pixel art, tilesets, icônes, illustrations |
| `artiste-3d` | Artiste 3D | modèles, matériaux, animations (glTF) |
| `tech-artist` | Technical artist | shaders, effets, éclairage, pipeline et budgets d'assets |
| `sound-designer` | Sound designer et compositeur | effets sonores, musiques, mixage |
| `qa-testeur` | Testeur QA | plans de test, tests automatisés, recette, rapports de bugs |

Un même rôle peut tourner en plusieurs exemplaires en parallèle (deux devs gameplay sur deux chantiers, par exemple).

### Règles de délégation (manager)

- Brief complet, car le membre ne connaît que ce brief, ce fichier et son carnet: objectif, fichiers à lire, livrables attendus avec leurs chemins, critères d'acceptation, contraintes, hors périmètre.
- Tâches indépendantes lancées en parallèle. Code modifié en parallèle: `isolation: "worktree"` pour chaque membre, puis intégration par le manager.
- Ce qui tient en quelques commandes, le manager le fait lui-même.
- Aucun livrable transmis au client sans vérification par le manager (fichiers relus, tests relancés).
- Carnets: chaque membre a une mémoire persistante dans `.claude/agent-memory/<membre>/`, versionnée avec le dépôt. On y note les apprentissages durables (pièges, conventions, astuces vérifiées), jamais l'avancement ni de secret.
- Hiérarchie du studio (demande du client, 2026-12-04, remplace la règle des modèles du 10 novembre). Le rang fixe qui remonte à qui, pas le métier: un senior peut faire du design.
  - **Un seul Fable: le manager** (la session principale). Grosses décisions, bugs bloquants et critiques, code très complexe. Il tient la qualité, l'intérêt du jeu et l'histoire, et c'est lui qui rend des comptes au client. Aucun membre n'est lancé sur ce modèle.
  - **Opus: les seniors.** Code complexe, aide aux juniors en difficulté, bugs bloquants pour les autres, remontée des gros soucis au manager.
  - **Sonnet: les juniors.** La majorité du contenu et du code sans grosse complexité, les revues, les corrections demandées, la chasse aux bugs à leur portée. Ils remontent à leur senior.
  - **Haiku: les stagiaires.** Renommages, relevés, textes simples, tâches mécaniques. Rien de critique. Ils remontent au junior.
  - Les membres ne se parlent pas entre eux: « remonter » veut dire l'écrire dans le compte rendu; le manager confie alors le point au rang au-dessus. Une mission dont la qualité rendue fait douter est refaite au rang au-dessus plutôt que livrée.
- Sobriété (demandes du client, 2026-11-10 et 2026-12-04): plusieurs membres de chaque rang peuvent tourner ensemble, mais sans brûler le quota: briefs étroits, comptes rendus de 15 lignes, pas de mission dont le résultat ne sert pas l'étape en cours, jamais deux membres sur les mêmes fichiers.
- Outils de génération payants (Meshy, SpriteCook, Suno): un budget de crédits dans chaque brief; le membre relève le solde au début et à la fin et liste ses tâches avec leur coût dans le compte rendu.
- Les fiches évoluent: quand un manque apparaît (outil, convention, piège), le manager met la fiche à jour.
- Tableau de bord du client (demande du client, 2026-11-11: « oublie pas de toujours garder à jour le suivi, c'est important »): l'Artifact « Suivi de La Petite Ligne » (source `outils/tableau-de-bord/`) est tenu à jour par le manager à chaque lot fusionné ou décision, sans attendre qu'on le demande: avancement et pourcentages, journal, images du jour avec leur note, modèles et sons republiés quand ils changent, questions ouvertes, réponse sous chaque remarque du client. Toute heure écrite y est lue à l'horloge (`TZ=Europe/Paris date`), jamais estimée.

## Processus de production

1. **Cadrage**: le manager échange avec le client jusqu'à pouvoir résumer le jeu en une phrase.
2. **Cahier des charges**: game-designer (règles, contenu, avec level-designer si besoin), directeur-artistique (direction artistique), sound-designer (direction sonore), ux-ui-designer (interface), architecte-technique et dev-reseau (technique), qa-testeur (critères d'acceptation testables). Le manager consolide.
3. **Validation**: le client valide, le cahier devient le contrat. Tout changement passe par le manager et s'inscrit dans l'historique du cahier.
4. **Production par jalons**, chacun présenté au client:
   - Prototype: jouable à deux en réseau, formes simples, sans art final. On valide le plaisir de jeu.
   - Alpha: toutes les fonctions et tout le contenu, assets provisoires.
   - Bêta: assets définitifs, son, finitions, aucun bug bloquant.
   - 1.0: recette réussie sur les deux machines, jeu publié dans Duo.
5. **Contrôles avant livraison**: revue de code (architecte-technique), revue visuelle (directeur-artistique), recette avec preuves (qa-testeur).
6. **Retours**: après chaque session de jeu du client, le manager transforme les retours en tâches.
7. **Mise à jour du soir** (demande du client, 2026-11-03): la nouvelle version du jeu est en ligne et proposée par Duo chaque soir avant 21 h, heure de Paris. Le manager lance la publication au plus tard vers 20 h (19 h UTC en hiver, 18 h UTC en été), sur une version déjà testée ici, et vérifie le catalogue avant 21 h. Ce qui n'est pas prêt attend le lendemain plutôt que de retarder la soirée.
8. **Tester en dernier et en petit** (demande du client, 2026-11-04): pendant la production, chaque membre teste sa nouveauté par une simulation courte et ciblée (quelques secondes), plus les contrôles rapides (types, validateurs). Les longues parties de robots ne servent plus en routine: elles sont hors de `pnpm test` (`pnpm test:longues`, à la demande); les vraies parties longues, le client les joue en séance. La suite rapide tourne une seule fois, en fin de cycle, juste avant la publication.

La plateforme suit le même processus. Son cahier des charges est le premier, écrit en phase 1.

## Règles communes

### Langue et typographie

- Français pour la documentation, l'interface, les textes des jeux, les commits, les comptes rendus et les messages au client. Anglais pour les identifiants du code.
- L'interface et les jeux tutoient les joueurs (décision du client, 2026-10-30).
- **Interdits absolus, partout** (documents, interface, textes des jeux, commentaires, commits, messages): le tiret cadratin (U+2014) et le tiret demi-cadratin (U+2013). Les remplacer par deux-points, parenthèses, virgule ou une nouvelle phrase. Le trait d'union (-) reste permis.
- Contrôle mécanique avant chaque rendu, qui ne doit rien afficher:
  `grep -rnI -e $'\xe2\x80\x94' -e $'\xe2\x80\x93' --exclude-dir=.git --exclude-dir=node_modules .`

### Création originale

Jeux originaux uniquement. S'inspirer d'un genre ou d'une mécanique est normal; reproduire un jeu existant (nom, univers, personnages, niveaux, identité visuelle ou sonore, combinaison de règles reconnaissable) est exclu, même renommé. Si une demande ressemble à un jeu existant, on en garde le genre et l'intention, et on propose une version originale.

### Cohérence du monde et sens du détail (demande du client, 2026-10-31)

- Chaque membre, surtout au design, à l'animation, au level design, à l'art et au rendu, se pose pour chaque élément qu'il pose ou modifie: « est-ce que cet élément précis est au bon endroit, dans le bon sens, à la bonne taille ? Pourquoi ? ». Un chemin relie des lieux où l'on va vraiment; un bâtiment est placé là où il servirait dans un vrai bourg; une barrière de passage à niveau barre la route et non la voie, dans le bon sens; une poutre porte quelque chose; un escalier a des marches à taille humaine.
- La réponse au « pourquoi » s'écrit quand elle n'est pas évidente (carte, bible artistique, compte rendu). Un élément sans raison d'être est déplacé, corrigé ou retiré.
- Chaque livrable visuel est regardé de près, pas seulement à distance de jeu: rien qui dépasse, flotte ou se traverse.
- Le plan avant le volume (demande du client, 2026-11-10): tout lieu se conçoit d'abord en plan vu du dessus, à l'échelle, avec ses zones, ses chemins, ses bâtiments, ses repères et le trajet des quêtes; le plan est relu (cohérence, distances, raisons d'être) et montré au client avant toute construction en 3D. La carte 3D est générée à partir de ce plan, jamais l'inverse.

- Regarder autour avant de poser (demande du client, 2026-12-30): portes, fenêtres, vitrines, passages, enseignes: rien devant, rien qui coupe. On regarde ce qu'il y a autour de l'endroit avant d'y poser quoi que ce soit, puis la planche après; `pnpm coherence <lieu>` signale ce qui gêne la porte d'un bâtiment.

- Grandes mais jamais vides (demande du client, 2026-12-05): une carte se doit d'être grande, mais aucune grande étendue ne reste vide. À la caméra du jeu, chaque cadre montre toujours quelque chose à voir, à faire ou avec quoi interagir: une place a son mobilier, ses passants et ses commerces, une rue ses vitrines et ses portes, un chemin ses trouvailles. Chaque plan mesure ses vides (la plus grande surface sans rien à voir ni à faire) et chaque planche regardée de près les signale; un vide voulu (une friche, un silence) s'écrit avec sa raison.

### L'Atelier: voir avant de poser (demande du client, 2026-12-04)

Le client veut que l'on conçoive « comme des game dev normaux qui placent au visuel des choses sans deviner ni calculer ». Le studio a ses outils pour cela (vision et état: `docs/production/atelier.md`; mode d'emploi: `games/la-petite-ligne-2/outils/atelier/README.md`). Commandes depuis `games/la-petite-ligne-2`:

- **Regarder**: `pnpm atelier planche <lieu ou intérieur> --sortie <png>` (dessus à l'échelle, quatre angles, caméra du jeu) et `pnpm atelier voir <lieu> --vue jeu|dessus|libre|oeil --cible x,y --largeur m --heure HH:MM --calques ...`. C'est le vrai rendu du jeu, une image en une seconde.
- **Poser**: `pnpm atelier poser|deplacer|tourner|retirer` avec une place dite en relation (`--contre-mur`, `--a-cote-de`, `--face-a`, `--sur`, `--coin`), `places` pour savoir où un meuble peut aller, `comparer` pour voir avant et après, `enregistrer` pour écrire dans le plan. Personne ne tape de coordonnées dans un fichier de lieu, et personne ne modifie à la main les fichiers fabriqués (`donnees/lieux/<lieu>/carte.json`, `interieurs/`).
- **La source du plan** est `donnees-src/lieux/<lieu>/plan/` (ADR 0024); `pnpm lieu <lieu>` refabrique le lieu, `--verifier` le contrôle.
- **Contrôler**: `pnpm coherence <lieu> [intérieur]` (règles de pose, fonction des pièces, passages). Une incohérence voulue s'accepte par une exception écrite avec sa raison, jamais en coupant la règle.
- **Règle de rendu**: aucune pose ni réglage visuel n'est rendu au manager sans la planche de l'endroit regardée de près, le contrôle de cohérence sans erreur nouvelle, et le « pourquoi » de chaque élément posé. Le compte rendu cite les images examinées.

### Gabarits: ajouter du contenu sans repartir de zéro (demande du client, 2026-11-10)

- Question à se poser pour chaque système conçu: « si demain je veux ajouter une chaise (un habitant, un vêtement, une recette, un poisson, une quête, un lieu), est-ce que je repars de zéro ? ». La réponse doit être non: on duplique un gabarit et on remplit des champs.
- Un type de contenu = un schéma de données validé, un gabarit commenté à copier, un générateur ou un script pour l'asset quand il y en a un, et une recette d'ajout de dix lignes au plus dans le README du dossier. Aucun ajout de contenu ne demande de toucher au code du moteur; si c'est le cas, le moteur est à corriger, pas le contenu à bricoler.
- Les comportements se composent à partir de briques nommées et réutilisables (s'asseoir, ranger, vendre, cuisiner, ouvrir), déclarées dans les données: une chaise est « un meuble posable avec la brique s'asseoir », pas un cas particulier.
- Chaque gabarit a son test court: un exemplaire factice ajouté par le test doit apparaître en jeu sans autre changement.
- Un lieu entier suit la même règle: un dossier de lieu (carte, habitants, quêtes, commerces, musique) branché sur le socle commun.

### Ressources et licences

- Sources admises: créations du studio (code, SVG, scripts de génération, modèles Blender scriptés, synthèse sonore), génération par IA avec les outils fournis par le client, ressources externes sous CC0 ou CC-BY, polices sous OFL, code tiers sous licence permissive (MIT, BSD, ISC, Apache-2.0). GPL et licences non commerciales exclues.
- Toute ressource externe est inscrite dans `CREDITS.md` (fichier, auteur, source, licence).
- Génération par IA: chaque asset généré a sa fiche versionnée à côté de lui (outil, consigne, images d'entrée, paramètres, identifiants des tâches, crédits, date); les sorties brutes ne se versionnent pas. Les modèles Meshy de l'offre payante du client lui appartiennent (licence privée).
- Les sources des assets générés (scripts, SVG, données) sont versionnées à côté des fichiers produits, pour pouvoir les régénérer et les retoucher.
- Ces règles visent ce qui est livré dans Duo. Les outils de production (Blender, FluidSynth, ffmpeg, pedalboard) peuvent être sous GPL ou LGPL: ce qu'ils produisent appartient au studio. Exception: les échantillons d'une banque de sons se retrouvent dans les musiques rendues, donc la banque utilisée (FluidR3_GM, licence MIT) est inscrite dans `CREDITS.md` dès la première musique livrée.

### Technique

- Hors ligne: Duo et ses jeux fonctionnent sans Internet, avec le seul réseau local. Seule la récupération des nouveaux jeux et des mises à jour peut passer par Internet, sans jamais être indispensable pour jouer. Pas de CDN; polices (paquets `@fontsource` sur npm), bibliothèques et assets embarqués.
- macOS et Windows à égalité: chemins construits avec `path` (espaces et accents dans les noms d'utilisateur), casse des noms de fichiers, fins de ligne, claviers AZERTY (touches lues par `KeyboardEvent.code`, libellés affichés selon la disposition réelle), écrans Retina et mise à l'échelle de Windows.
- TypeScript strict: pas de `any` sans justification en commentaire, pas d'assertion non nulle (`!`) gratuite, données externes (réseau, fichiers, réglages) validées à l'exécution, types de retour explicites sur les fonctions exportées, unions discriminées plutôt que plusieurs booléens.
- Valeurs de gameplay dans des fichiers de configuration typés, jamais en dur dans la logique.
- Aucun reste de débogage (`console.log`, `debugger`), aucun TODO sans référence. Commentaires rares, en français, qui expliquent le pourquoi.
- Aucun secret dans le dépôt.

### Git

- `main` est la branche de référence: les nouvelles sessions partent de là. Chaque session travaille sur sa propre branche, et le travail validé est reporté sur `main`.
- Accord du client (2026-10-30): le manager reporte lui-même le travail vérifié sur `main` à la fin de chaque étape.
- Le dépôt est public: tout ce qui y est versionné est visible par tous. Aucune donnée personnelle, aucun secret.
- Les membres ne committent pas et ne poussent pas: le manager relit, committe et pousse sur la branche de la session.
- Commits conventionnels en français, à l'impératif, en minuscules: `feat(reseau): ajoute la découverte des hôtes sur le LAN`.

### Preuve avant affirmation

- Une tâche n'est terminée qu'avec une preuve: sortie des tests, commande exécutée, capture d'écran examinée. Ce qui n'a pas pu être vérifié est dit, avec la raison.
- Ce qui ne se vérifie que sur les vraies machines (installation, pare-feu, son, performances) va dans la liste « À tester chez le client » du compte rendu.

### Environnement cloud (vérifié le 2026-10-30)

- Préinstallés: Node 22 et npm, Python 3.13, ffmpeg (encodeurs Vorbis, Opus et AAC), ImageMagick (sans lecture des SVG), xvfb-run, Chromium et Playwright (`require('playwright')`, `chromium.launch()` sans option). WebGL2 fonctionne en rendu logiciel (SwiftShader), WebGPU non.
- Boîte à outils du studio: `bash outils/installer-outils.sh` (moins de 2 minutes, relançable sans risque, inutile si le script est déjà dans le « Setup script » de l'environnement). Elle fournit:
  - `duo-python`: Python avec Blender 5.2 (`bpy`), mido, Pillow, scipy et pedalboard;
  - `fluidsynth` et la banque General MIDI `/usr/share/sounds/sf2/FluidR3_GM.sf2`;
  - `rsvg-convert` pour passer les SVG en PNG.
- Chaînes testées de bout en bout:
  - 3D: modélisation par script dans Blender, export GLB, rendu Cycles sur CPU (960x540 en 9 s), puis le même GLB chargé dans Three.js 0.187 sous Chromium, animation comprise.
  - Son: composition MIDI (mido), rendu FluidSynth, mastering (pedalboard), normalisation à -16 LUFS et encodage OGG avec ffmpeg; effets synthétisés avec numpy.
- Réseau: npm, PyPI, les dépôts apt d'Ubuntu, raw.githubusercontent.com et les fichiers de release GitHub (dont le binaire Electron) sont accessibles. Les sites d'assets libres (kenney.nl, polyhaven.com, quaternius.com, opengameart.org) sont refusés par la politique réseau. SpriteCook devrait passer par son connecteur claude.ai une fois que le client l'aura autorisé, car le trafic des connecteurs ne dépend pas de cette politique (non vérifié).
- Environnement cloud « duo » (créé le 2026-11-07, personnel, rattaché au dépôt): à choisir pour les sessions de Duo. Même réseau que « Default », plus `assets.meshy.ai` et `docs.meshy.ai`; script de démarrage qui lance `outils/installer-outils.sh` (à confirmer au démarrage d'une session neuve); secret réseau Meshy pour `api.meshy.ai`.
- Meshy (génération 3D par IA, offre payante du client, vérifié le 2026-11-07): serveur MCP officiel `@meshy-ai/meshy-mcp-server` 0.6.9 déclaré dans `.mcp.json` et approuvé dans `.claude/settings.json`. La clé n'est jamais dans le dépôt: le proxy l'injecte pour `api.meshy.ai`, le serveur reçoit la valeur fictive `proxy-injected` (sur le Mac du client, une `MESHY_API_KEY` exportée prend le relais). Fichiers servis par `assets.meshy.ai` et effacés 3 jours après la tâche; sorties brutes dans `meshy_output/` (ignoré par git). Les membres passent par `docs/production/essais-meshy/scripts/meshy-mcp.mjs` (leurs fiches ferment les outils MCP). Fiche du studio: `docs/production/meshy.md`.
- Suno (musiques, ambiances et bruitages par IA, offre Pro du client, connecteur claude.ai vérifié le 2026-12-05): 2 500 crédits par mois, renouvelés le 10, et un compteur de téléchargements à part (27 au 2026-12-05), donc on n'en télécharge que les prises retenues. Les fiches des membres ferment les outils MCP: le sound-designer écrit les consignes, le manager lance les générations et relève le solde avant et après. Chaque son retenu a sa fiche de génération à côté de lui, comme pour Meshy. Rien n'est rendu public sur suno.com.
- Les machines cibles (macOS, Windows) ne sont pas accessibles d'ici.

### Compte rendu au manager (fin de chaque mission)

```text
Statut: terminé | partiel | bloqué
Fait: ...
Fichiers: créés, modifiés
Preuves: commandes lancées et résultats, captures examinées
Non vérifié: ... (et pourquoi)
Hypothèses: ...
À tester chez le client: ...
Questions pour le client: ... (chacune avec une recommandation)
Suite proposée: ...
```
