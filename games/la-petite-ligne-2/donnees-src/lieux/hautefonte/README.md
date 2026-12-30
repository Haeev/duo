# Hautefonte: l'histoire en attente du lieu

Le lieu n'est pas livré: ses fichiers de jeu attendent ici, un sous-dossier par type de contenu (`habitants/`, `dialogues/`, `quetes/`, `scenes/`, `commerces/`, `evenements/`, `archives/` pour les dossiers d'enquête), aux mêmes formats et mêmes gabarits que dans `donnees/lieux/<lieu>/` (recettes: `donnees/README.md`).

1. Ajouter un contenu: copier le gabarit de `donnees/_gabarits/` dans le bon sous-dossier, sans ses commentaires; le nom du fichier est l'identifiant.
2. Faits de la suite principale: `hautefonte.acte<n>.<étape>`, « ouvert » puis « fait ».
3. Tester: `pnpm vitest run tests/arrivee-hautefonte.test.ts tests/siege-hautefonte.test.ts`. `tests/aides-hautefonte.ts` assemble le lieu en mémoire (plan fabriqué, histoire, lieu ouvert) et sait jouer le début de la suite: rien à écrire dans `donnees/`.
4. Regarder: `pnpm lieu hautefonte`, puis copier ici vers `donnees/lieux/hautefonte/` les sous-dossiers et `lieu-du-jeu.json` (en `lieu.json`). Effacer ce dossier avant de committer. Le plan, la carte et les pièces entiers (pièces nommées, « pourquoi ») sont dans `.atelier/lieux/hautefonte/`: l'Atelier et `pnpm pourquoi` les y lisent, `donnees/` n'en a que ce que le jeu lit. Le plan change: relancer `pnpm lieu hautefonte`. `lot.json` dit ce qui, hors de ce dossier, ne sert qu'à Hautefonte et se charge à l'arrivée (ADR 0029).
5. Ouvrir le lieu: les mêmes copies, `open` retiré. Parcours à deux navigateurs: `pnpm build`, puis `pnpm exec playwright test tests/e2e/midi-pile.spec.ts tests/e2e/rapprochements.spec.ts --trace off` (coque du faux hôte: `pnpm --dir ../../packages/sdk-dev build`, une fois).

## « Onze portes »: une scène d'ambiance

`scenes/onze-portes.json` se joue la première fois que les deux joueurs sont ensemble sur le palier du cinquième (5 m, un compte chacun: les portes et le plan mural). Aucune étape ne l'attend: seul, on voit Corbière et la suite avance (CA-31). Elle peut donc ne jamais être vue, c'est voulu; elle ne doit jamais être fausse.

- Début: l'étape `escalier` s'est ouverte (avant, le numéro 512 ne dit rien). Après la visite à Corbière elle reste vraie: onze portes, un plan qui s'arrête au 511.
- Fin, à écrire avec l'acte 3: l'étape `fenetre-en-trop` conclut que le 512 existe derrière le 511; compter les portes n'a plus de sens. Ajouter alors au déclencheur `{ "type": "not", "condition": { "type": "remembered", "key": "hautefonte.acte3.fenetre-en-trop", "equals": "fait" } }`. Le contrôle des données refuse un fait que rien n'écrit encore: `tests/tramway-scenes.test.ts` rougit le jour où l'étape arrive sans cette borne.
- 5 m et pas plus: le hall du rez-de-chaussée est à 6 m du palier sur la carte des pièces.

## La caisse 512/D: une suite à part, pour l'instant

`quetes/la-caisse-512-d.json` porte les étapes 13 (`paie`), 14 (`fiche-de-paie`) et 16 (`inventaire`) du dossier 05, avec leurs faits définitifs. Elles s'ouvrent après la visite à Corbière, sans attendre les trois visas pas encore jouables; le jour où l'acte 1 se finit, elles rejoignent les actes 1 et 2 de `le-bureau-512`. Lieux provisoires: la table du bureau 503 remplace celle de l'appartement, et les bureaux 511 et 503, reliés par le tube, remplacent les deux salles des archives du sous-sol (changer `desks` des deux dossiers suffira).

Reste à faire pour ces étapes: refondre la suite dans `le-bureau-512`; écrire l'étape 15 (`convocation`), que remplace un pneumatique lu par Corbière. Meubles manquants: les bouches du tube pneumatique (511 et 503), les deux pupitres de lecture, l'étui de la cote 17.
