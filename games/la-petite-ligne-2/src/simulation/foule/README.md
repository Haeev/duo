# Foule d'ambiance (ADR 0026)

Les passants d'une ville: une fonction pure de l'heure, de la graine de la partie et du fichier `donnees/lieux/<lieu>/foule.json`. Rien n'est sauvegardé ni transmis; l'hôte et l'invité calculent les mêmes passants. La simulation ne les lit pas: ils ne bloquent personne.

- `crowdAt(plan, day, minutes, rect, out)`: les passants présents dans `rect`, dans un tableau réutilisé. `prepareCrowd` prépare le lieu une fois par graine.
- `crowdDensity(crowd, zone, minutes)`: la densité d'une zone, la même pour les passants et pour la rumeur sonore.
- Rendu: `src/rendu/foule/` (une seule `InstancedMesh`, pas de côté devant les personnages). Page d'essai: `src/rendu/demo-foule/index.html` (rue de 14 m, 40 passants, `?foule=0` pour comparer).

## Ajouter une foule à un lieu (aucun code)

1. `pnpm nouveau foule foule <lieu>` crée `donnees/lieux/<lieu>/foule.json` depuis `donnees/_gabarits/foule.jsonc`.
2. Une zone de densité par quartier: repères `{ minute, density }`, en boucle sur minuit.
3. Un couloir par trottoir à vivre: des nœuds du graphe du plan (`graph` de `carte.json`), une largeur (2,5 m au moins), des passants par sens, la raison de chaque bout, un `pourquoi`.
4. `pnpm exec vitest run tests/foule.test.ts tests/gabarits.test.ts`, puis `pnpm test`: le validateur nomme un nœud absent, une zone inconnue, un axe à moins de 1 m d'une porte.
