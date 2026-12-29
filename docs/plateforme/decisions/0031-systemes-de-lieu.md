# ADR 0031: Systèmes de lieu, chargés avec le lieu (La Petite Ligne)

| Champ | Valeur |
|---|---|
| Statut | acceptée le 2026-12-29 |
| Date | 2026-12-28 |
| Rédacteur | session du tramway d'Hautefonte |
| Jeu | `games/la-petite-ligne-2`; `src/simulation/noyau/systeme-de-lieu.ts`, `systemes-de-lieu.ts` |
| Suite de | ADR 0029 (lots par lieu, budget du démarrage) |

## Contexte

L'ADR 0029 fait arriver les fiches et les portraits d'un lieu avec lui, mais son code de simulation restait au démarrage: `SYSTEMS` importe tout d'office. Le tramway, qui ne sert qu'à Hautefonte, y pesait environ 25 Ko et faisait dépasser le budget du démarrage (2 700 000 octets). Le service de Midi pile avait trouvé la même issue, avec une ligne à lui dans `src/main.ts`: au troisième système, il fallait un mécanisme commun.

## Options

1. Relever le budget: chaque lieu alourdit le lancement de tous. Écartée (décision du manager).
2. Un `import()` par système dans `src/main.ts`: simple, mais tout lieu charge tout, et chaque ajout touche au lancement.
3. Une porte par système, et chaque lieu déclare ceux dont il a besoin.

## Décision

Option 3.

- **La porte** (`placeSystem(id, lire)`) est tout ce que le démarrage connaît d'un système: son nom, de quoi le charger, son moteur ou `null` (`now()`), et, s'il agit à chaque pas, son tour dans le pas (`placeSystems`, une seule ligne de `SYSTEMS` pour tous), qui ne dépend pas de l'ordre d'arrivée.
- **Le lieu déclare** ses systèmes dans `lieu.json` (`"systems": ["foule", "tramway"]`), fiche lue au démarrage même quand le lieu attend.
- **Le chargeur de lieux** (`lieux-a-la-demande.ts`) charge moteurs et fiches ensemble, et ne contrôle les fiches qu'ensuite. Le lieu n'entre dans `content` qu'après: ni l'hôte ni l'invité ne peuvent y jouer un pas sans son moteur. La reprise d'une partie passe par le même chemin.
- **Un échec** laisse le lieu hors du contenu; la séance s'arrête en nommant le lieu et le système, comme pour une fiche fausse (ADR 0029).
- **Un lieu du démarrage** peut en déclarer aussi: `src/main.ts` les charge avant de lire le contenu.
- **L'Atelier, les démonstrations et les tests**, qui lisent tout d'un coup, importent `systemes-de-lieu-tous.ts`. Le jeu ne l'importe jamais.

Restent au démarrage, exprès: le schéma d'état et les événements d'un système (la sauvegarde et le réseau les lisent avant tout lieu), et les textes d'annonce qui sont dans des tables communes. Les sons et les modèles d'un seul système se chargent avec lui.

## Mesures (2026-12-28)

| | Démarrage (octets) |
|---|---|
| base sans le tramway | 2 688 331 |
| avec le tramway, tout au démarrage | 2 730 197 |
| tramway en système de lieu | 2 712 687 |
| foule en système de lieu aussi | 2 677 459 |

Le moteur du tramway pèse 11 394 octets et celui de la foule 36 180; ils se chargent avec Hautefonte. Le rendu de la foule reste au démarrage: il partage Three.js et le nuanceur encré avec tout le reste.

## Conséquences

- Hors de son moteur, le code appelle un système par `porte.now()` et prévoit `null`; il n'en importe que des types. Un import direct le ramènerait au démarrage. Le budget de `vite.config.ts` ne le verrait pas toujours (le moteur du tramway, 11 394 octets, tient dans la marge): `tests/demarrage-sans-moteurs.test.ts` suit les imports depuis `src/main.ts` et refuse tout fichier d'un moteur qui n'est pas dans sa liste.
- Oublier `systems` dans un lieu qui a les fiches d'un système est refusé au contrôle, en disant quoi écrire.
- Un moteur une fois chargé le reste jusqu'à la fin de la séance.

## Recette: ajouter un système de lieu

1. Copier `src/simulation/noyau/_gabarit-systeme-de-lieu.ts` dans `src/simulation/<systeme>/`, en `moteur.ts` et `porte.ts`.
2. `moteur.ts`: exporte `system` (`undefined` s'il ne fait rien à chaque pas, comme la foule), et ce que les autres lui demandent. `intent` rend vrai quand l'appui a servi; `leave` range ce qui ne doit pas attendre le duo au retour.
3. `porte.ts`: `placeSystem<typeof Engine>('<systeme>', () => import('./moteur'), /^<fiches>/)`; sans le motif s'il n'a pas de fiches à lui.
4. `noyau/systemes-de-lieu.ts`: la porte dans `DOORS`. `noyau/systemes.ts` ne change pas: il s'exécute au rang des systèmes de lieu, après les véhicules et avant les briques.
5. `noyau/systemes-de-lieu-tous.ts`: `porte.provide(moteur)`.
6. Chaque lieu qui s'en sert: `"systems": ["<systeme>"]` dans son `lieu.json`.
7. Ailleurs, l'appeler par `porte.now()?.`, jamais par un import de son moteur.
8. `pnpm vitest run tests/systemes-de-lieu.test.ts`, puis `pnpm build`.

Il tourne déjà. Selon ce qu'il apporte, et seulement alors, ces fichiers communs changent aussi:

| Il a | Fichiers |
|---|---|
| des fiches à lui | `donnees/charger-temps.ts` ou `donnees/charger.ts` (les lire), `donnees/valider.ts` (les contrôler) |
| un état sauvegardé | `etat/lieu.ts` |
| des événements | `simulation/noyau/evenements.ts`, `src/interface/index.ts` (les dire), `src/audio/donnees/evenements.json` |
| une cible de la touche d'action | `simulation/briques/{types,visee,index,geste}.ts` |
| des faits que les quêtes lisent | `simulation/quetes/valider.ts` |
| un écran | `src/interface/<systeme>/` (chargé à la demande) et `src/interface/index.ts` |
| un rendu | `src/rendu/<systeme>/` (lot à part) et `src/rendu/moteur.ts` |
| des sons ou des modèles à lui seul | `"system"` dans `src/audio/donnees/sons.json`; `LATE_DECORS` dans `src/rendu/lieu/decors-manifeste.ts` |

Faire porter ces branchements par la porte elle-même est possible; on le fera au troisième système qui en a besoin.
