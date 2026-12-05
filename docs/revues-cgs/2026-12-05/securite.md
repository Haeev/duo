# Audit de sécurité (2026-12-05, version 0.23.0)

Rôle: security-engineer; méthode de `security-audit` adaptée à un jeu à deux en réseau local entre personnes de confiance. Lecture seule, aucun test lancé. Périmètre: sauvegardes, canaux réseau de La Petite Ligne 2, liaison locale de `apps/duo`, paquets `.duogame`, catalogue, protocoles Electron, secrets.

## Verdict d'ensemble

**Sain pour l'usage prévu. Aucun bloquant, aucun important.** Toutes les frontières de données externes lues (sauvegarde, canaux de jeu, ligne de liaison, paquet, catalogue, chemins servis) passent par un schéma ou une vérification explicite. Il reste trois points mineurs de durcissement et deux idées. Rien ne doit retarder la publication du soir.

Hypothèses prises (aucune question possible): les deux joueurs se font confiance (pas d'anticheat attendu); le réseau local est domestique; le dépôt public est lu par des inconnus, donc tout secret y serait exposé; la clé de test publique est voulue (voir S1).

## Bloquant

Aucun.

## Important

Aucun.

## Mineur

**S1. Clé privée de test versionnée dans un dépôt public.** `packages/paquet/cle-test/duo-test.pem` (en-tête `BEGIN PRIVATE KEY`). C'est voulu (clé de test, ADR 0013), et `apps/duo/src/main/games/trusted-keys.ts` ne la fait confiance que si `DUO_TEST` est vrai (défini par `electron.vite.config.ts:11` pour le mode `test`). Risque réel: faible, mais si un installateur construit en mode `test` était un jour distribué, n'importe qui pourrait signer un paquet accepté. Proposition: garder la vérification CI d'absence (ADR 0013) et y ajouter un contrôle explicite que le build de publication n'est jamais en mode `test`; ne jamais réutiliser cette clé ailleurs.

**S2. Liaison locale: écoute sur 0.0.0.0 sans authentification applicative.** `apps/duo/src/main/liaison/local/local-liaison.ts:309` et `network-liaison.ts:145,175`. Quand une adresse de pair est configurée, le port écoute sur toutes les interfaces; tout appareil du LAN peut s'y connecter. Les messages sont limités et validés (`wire.ts:118` plafond 1 Mio par ligne, `decodeWire` ignore le JSON invalide ou hors schéma, `local-liaison.ts:89` ferme au-delà), donc pas de plantage ni d'exécution, mais un intrus du réseau (Wi-Fi partagé, colocation) pourrait occuper le siège d'invité d'un salon ouvert. Gravité réelle: mineure à la maison; à surveiller si les joueurs jouent sur un réseau public. Proposition: code de salon court affiché sur l'écran de l'hôte et demandé à la jonction, après la phase 1 du réseau (à écrire dans un ADR avec dev-reseau).

**S3. Pas de limite de débit côté hôte pour les intentions.** `games/la-petite-ligne-2/src/reseau/hote.ts:144` (`pending.push` pour chaque intention reçue). Le schéma borne chaque message à 16 commandes et 16 intentions (`canaux.ts:76-79`), mais rien ne borne le nombre de messages par seconde: un client trafiqué pourrait gonfler `pending` entre deux pas et ralentir l'hôte. Pas de risque d'injection (jugement par l'hôte, bornes de tick déjà revues dans `revue-code-2026-12-05-publication.md`). Proposition: plafonner la taille de `pending` (par exemple 256, le reste jeté et journalisé).

## Idées

**S4.** Chaîne de confiance des mises à jour: une seule clé publiée (`trusted-keys.ts:9`, `duo-2026`), sans seconde clé de rotation embarquée alors que le commentaire du fichier prévoit d'en préparer une. Embarquer la clé suivante dès qu'elle existe.

**S5.** Les sauvegardes ne sont pas signées: un joueur peut éditer son fichier et en changer le contenu valide (richesse, progression). Sans enjeu entre deux proches; ne pas traiter, sauf si un classement ou un score partagé arrive.

## Ce qui est bien et ne doit pas bouger

- **Sauvegardes**: `readSave` (`src/sauvegarde/format.ts`) vérifie la version (entier, plancher, plafond), applique les migrations dans un `try`, puis valide tout avec `WorldSchema` (valibot) et ne lève jamais; `restoreWorld` (`sauvegarde.ts:98-117`) refuse un lieu inconnu et un autre duo avant de toucher à l'état. Fichiers d'écriture sûrs (`apps/duo/src/main/data/safe-write.ts`).
- **Messages réseau du jeu**: chaque canal est ouvert avec son schéma (`hote.ts:107-122`), schémas stricts (`v.strictObject`), nombres finis (`FiniteSchema`), tailles bornées, budgets par canal (`fits`, `hote.ts:152`) sans exception pour une taille; file de commandes qui ignore doublons et anciennes (`file-commandes.ts`).
- **Liaison locale**: JSON parsé dans un `try`, schéma `WireSchema`, tampon plafonné à 1 Mio, fermeture du socket en cas de dépassement.
- **Paquet `.duogame`** (`packages/paquet/src/verify.ts`, `format.ts`): plafonds de taille totale (200 Mio), d'entrées (20 000) et de métadonnées (4 Mio); noms refusés par yauzl (absolus, `..`, barre inverse) et par `isSafePackagePath`; doublons et collisions de casse refusés; chaque fichier doit figurer dans la liste signée avec sa taille et son SHA-256, aucune entrée non listée; signature Ed25519 vérifiée avant extraction; id et version liés à la signature.
- **Installation** (`installer.ts`): deux lectures (contrôle puis extraction avec contrôle d'empreinte), staging `.tmp` puis renommage, pointeur atomique, refus d'une version non plus récente (anti-retour arrière), paquet attendu confronté au catalogue, installation en file unique; identifiant de jeu restreint par `^[a-z][a-z0-9-]{1,31}$` (il nomme un dossier).
- **Chemins servis** (`protocols.ts:64-78`): `resolveInside` refuse `..`, `\`, octet nul, lettre de lecteur, encodage invalide, et revérifie le préfixe après `path.resolve`. Catalogue: chemins relatifs sans `..` (`catalog.ts:98-100`).
- **Electron**: `sandbox`, `contextIsolation`, pas de `nodeIntegration`, `webSecurity` actif (`window.ts:51-54`, `game-host.ts:121-124`); ouverture de fenêtres et navigation refusées; permissions toutes refusées sauf plein écran et verrou du pointeur pour les jeux; téléchargements bloqués (`security.ts`).
- **Secrets**: recherche de motifs `clé/secret/token/mot de passe = valeur` sur tout le dépôt: aucun résultat. Aucun `.env` versionné. Seule la clé privée de test est présente (S1), les clés publiques sont publiques par nature, la clé de signature de publication vient des variables de la CI (`.github/workflows/jeux.yml:194`).

## Limites de l'audit

Non vérifié: le comportement réel sous un client trafiqué (aucun test lancé), la configuration du pare-feu Windows et macOS, les en-têtes du flux de mise à jour hors ligne, la lecture complète de `updater.ts` (420 lignes) et de `catalog.ts` au-delà des chemins. Les 25 appels d'outil ont servi à lire les points d'entrée, pas toute la base de code.
