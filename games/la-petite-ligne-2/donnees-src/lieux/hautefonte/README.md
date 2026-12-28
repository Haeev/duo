# Hautefonte: l'histoire en attente du lieu

Le lieu n'est pas livré: ses fichiers de jeu attendent ici, un sous-dossier par type de contenu (`habitants/`, `dialogues/`, `quetes/`, `scenes/`, `commerces/`, `evenements/`), aux mêmes formats et mêmes gabarits que dans `donnees/lieux/<lieu>/` (recettes: `donnees/README.md`).

1. Ajouter un contenu: copier le gabarit de `donnees/_gabarits/` dans le bon sous-dossier, sans ses commentaires; le nom du fichier est l'identifiant.
2. Faits de la suite principale: `hautefonte.acte<n>.<étape>`, « ouvert » puis « fait ».
3. Tester: `pnpm vitest run tests/arrivee-hautefonte.test.ts tests/siege-hautefonte.test.ts`. `tests/aides-hautefonte.ts` assemble le lieu en mémoire (plan fabriqué, histoire, lieu ouvert) et sait jouer le début de la suite: rien à écrire dans `donnees/`.
4. Regarder: `pnpm lieu hautefonte`, puis copier ici vers `donnees/lieux/hautefonte/` les sous-dossiers et `lieu-du-jeu.json` (en `lieu.json`). Effacer ce dossier avant de committer. `lot.json` dit ce qui, hors de ce dossier, ne sert qu'à Hautefonte et se charge à l'arrivée (ADR 0029).
5. Ouvrir le lieu: les mêmes copies, `open` retiré. Parcours à deux navigateurs: `pnpm build`, puis `pnpm exec playwright test tests/e2e/midi-pile.spec.ts --trace off` (coque du faux hôte: `pnpm --dir ../../packages/sdk-dev build`, une fois).
