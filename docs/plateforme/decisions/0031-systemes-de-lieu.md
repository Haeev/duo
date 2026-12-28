# ADR 0031: Systèmes de lieu, chargés avec le lieu (La Petite Ligne)

| Champ | Valeur |
|---|---|
| Statut | proposée |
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

- **La porte** (`placeSystem(id, lire)`) est tout ce que le démarrage connaît d'un système: son nom, de quoi le charger, son moteur ou `null` (`now()`), et sa place dans `SYSTEMS`, donc son rang dans le pas, qui ne dépend pas de l'ordre d'arrivée.
- **Le lieu déclare** ses systèmes dans `lieu.json` (`"systems": ["tramway"]`), fiche lue au démarrage même quand le lieu attend.
- **Le chargeur de lieux** (`lieux-a-la-demande.ts`) charge moteurs et fiches ensemble, et ne contrôle les fiches qu'ensuite. Le lieu n'entre dans `content` qu'après: ni l'hôte ni l'invité ne peuvent y jouer un pas sans son moteur. La reprise d'une partie passe par le même chemin.
- **Un échec** laisse le lieu hors du contenu; la séance s'arrête en nommant le lieu et le système, comme pour une fiche fausse (ADR 0029).
- **Un lieu du démarrage** peut en déclarer aussi: `src/main.ts` les charge avant de lire le contenu.
- **L'Atelier, les démonstrations et les tests**, qui lisent tout d'un coup, importent `systemes-de-lieu-tous.ts`. Le jeu ne l'importe jamais.

Restent au démarrage, exprès: le schéma d'état et les événements d'un système (la sauvegarde et le réseau les lisent avant tout lieu), et les images, sons et textes d'annonce qui sont dans des tables communes.

## Conséquences

- Hors de son moteur, le code appelle un système par `porte.now()` et prévoit `null`; il n'en importe que des types. Un import direct le ramènerait au démarrage: le budget de `vite.config.ts` le voit, pas un test.
- Oublier `systems` dans un lieu qui a les fiches d'un système est refusé au contrôle, en disant quoi écrire.
- Un moteur une fois chargé le reste jusqu'à la fin de la séance.

## Recette: ajouter un système de lieu

1. Copier `src/simulation/noyau/_gabarit-systeme-de-lieu.ts` dans `src/simulation/<systeme>/`.
2. `moteur.ts`: exporte `system`, et ce que les autres lui demandent.
3. `porte.ts`: une ligne, `placeSystem<typeof Engine>('<systeme>', () => import('./moteur'))`.
4. `noyau/systemes-de-lieu.ts`: la porte dans `DOORS`.
5. `noyau/systemes-de-lieu-tous.ts`: `porte.provide(moteur)`.
6. `noyau/systemes.ts`: `porte.system` à son rang dans `SYSTEMS`.
7. Ailleurs, remplacer les imports du moteur par `porte.now()?.`.
8. Chaque lieu qui s'en sert: `"systems": ["<systeme>"]` dans son `lieu.json`.
9. `pnpm vitest run tests/systemes-de-lieu.test.ts`, puis `pnpm build`.
10. `src/main.ts` et le chargeur ne changent pas.
